// Knight Dawn — dettagli della campagna (richiesta dell'utente, 17/12/2026: «uscendo dal borgo il mondo è spoglio, fra
// le mete non c'è nulla di umano da vedere»; piano nel messaggio del cardine, punto (b) dell'analisi delle densità).
// Le cose minute del paesaggio, fra un luogo e l'altro, che la Carta non conosce: pagliai e covoni nei campi, croci ed
// edicole ai bivi delle strade minori, carbonaie nel bosco con la catasta accanto, fornaci di mattoni lungo i fiumi,
// recinti di pascolo vicino a capanne e ovili. Niente dati salvati: tutto si ricava dal punto del mondo (hash su celle
// fisse, carta.seme), quindi è lo stesso da qualunque blocco e ogni cosa appartiene a un solo blocco (il suo centro).
// Ciò che c'è già non si ripete: campi, siepi e muretti (vegetazione.js), case di campagna (edifici3d.js), casali con
// fienile, pagliaio e orto, fonti, cappelle (villaggio3d.js, soste), cartelli e maestà ai crocevia delle strade da carro
// (cartelli3d.js), cortili dei villaggi (cortili3d.js).
// Disegno: un modello per tipo e una InstancedMesh per tipo nel blocco (≤ 9 chiamate, qualunque sia il numero), un solo
// materiale opaco con i colori per vertice. Stessa interfaccia dei villaggi (main.js, costruisciVillaggi): collisioni a
// scatole; alberi, arbusti e sassi tolti solo nel cerchio di ogni oggetto (liberaVegetazione), non con i piani dei
// luoghi, che spegnerebbero per 20 m anche la tinta dei campi e la lettiera.

import * as THREE from 'three';
import { hash2, derivaSeme } from '../mondo/rumore.js';
import { BIOMA } from '../mondo/carta.js';
import { distanzaAcqua, distanzaPiano } from '../mondo/scena.js';
import { trattiStrade, distanzaStrada } from '../mondo/strade.js';
import { sottAcqua, raggioSito } from '../mondo/siti.js';
import { campagnaMondo, caseCampagna } from '../mondo/vegetazione.js';
import { STRIDE } from '../mondo/vegetazione.js';
import { spintaDaScatole, createSosteAPezzi } from './villaggio3d.js';
import * as VILLAGGIO from './villaggio3d.js';   // sagomaCasale (CASE), se c'è

/** Parametri ([Ipotesi] da tarare guardando). Celle in m, probabilità per cella, pendenze come rapporto. */
export const DETTAGLI = {
  strada: 4,                       // m liberi oltre la banchina della strada più vicina
  pagliai: { cella: 45, p: 0.1, campagna: 0.55, pendenza: 0.12, covoni: 0.35 },
  croci: { p: 0.7, edicola: 0.3, scosta: [4.5, 6.5], lungo: { cella: 400, p: 0.3, oltre: 1 } },
  carbonaie: { cella: 260, p: 0.35, strada: [20, 260], pendenza: 0.15 },
  fornaci: { cella: 650, p: 0.4, acqua: [35, 220], strada: 450, pendenza: 0.1 },
  recinti: { cella: 300, p: 0.04, vicino: { p: 0.55, entro: 450 }, lato: [10, 18], campata: 2.4, pendenza: 0.2, varco: 1 },
  case: 22,                        // m dalle case di campagna
  siti: 6,                         // m oltre l'ingombro dei siti
  piani: 12,                       // m oltre il piano di rocche e borghi
};

// ─── Modelli ───────────────────────────────────────────────────────────────
const _c = new THREE.Color();
const tinta = (hex, k = 1) => { _c.set(hex).convertSRGBToLinear(); return [_c.r * k, _c.g * k, _c.b * k]; };
/** Unisce [geometria, colore] in una geometria con i colori per vertice; le normali restano quelle dei pezzi (lisce). */
function unisci(parti) {
  const gs = parti.map(([g, c]) => { const q = g.index ? g.toNonIndexed() : g; if (!q.attributes.normal) q.computeVertexNormals(); return [q, c]; });
  const n = gs.reduce((s, [q]) => s + q.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const [q, c] of gs) {
    const k = q.attributes.position.count;
    pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3);
    for (let i = 0; i < k; i++) { col[(o + i) * 3] = c[0]; col[(o + i) * 3 + 1] = c[1]; col[(o + i) * 3 + 2] = c[2]; }
    o += k; q.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}
const tornio = (punti, seg) => new THREE.LatheGeometry(punti.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const scatola = (lx, ly, lz, x, y, z, ry = 0) => { const g = new THREE.BoxGeometry(lx, ly, lz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const calotta = (r, sx, sy, sz, x, y, z, seg = 12) => {
  const g = new THREE.SphereGeometry(r, seg, Math.max(3, seg >> 1), 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(sx, sy, sz); g.translate(x, y, z); return g;
};
const tronco = (r, l, x, y, z, ry = 0) => { const g = new THREE.CylinderGeometry(r, r * 0.92, l, 7); g.rotateZ(Math.PI / 2); g.rotateY(ry); g.translate(x, y, z); return g; };

const COLORI = { paglia: '#b39a58', pagliaScura: '#8f7a44', legno: '#5c4734', legnoChiaro: '#7a6248', pietra: '#958c7c',
  pietraChiara: '#aca290', tegola: '#8a5a42', terraBruciata: '#2e2923', mattone: '#9a5c3e', argilla: '#8c6c4c', buio: '#221c16' };

let _modelli = null;
function modelli() {
  if (_modelli) return _modelli;
  const C = (k, f = 1) => tinta(COLORI[k], f);
  _modelli = {
    // Pagliaio col palo al centro (il «pagliaio» dei campi dell'Italia centrale), la cima un poco più scura.
    pagliaio: unisci([
      [tornio([[0, -0.15], [1.75, -0.15], [1.95, 0.5], [1.92, 1.3], [1.65, 2.05], [1.15, 2.65], [0.55, 3.05], [0.14, 3.28], [0, 3.32]], 12), C('paglia')],
      [tornio([[0.16, 3.2], [0.42, 3.05], [0.12, 3.42], [0, 3.45]], 8), C('pagliaScura')],
      [new THREE.CylinderGeometry(0.055, 0.07, 1.4, 6).translate(0, 3.65, 0), C('legno')],
    ]),
    // Covoni: tre fasci di spighe appoggiati, a gruppo.
    covoni: unisci([[0, 0], [0.55, 0.25], [0.1, 0.62]].flatMap(([x, z], i) => [
      [tornio([[0, 0], [0.32, 0], [0.26, 0.45], [0.16, 0.7], [0.3, 1.0], [0.12, 1.18], [0, 1.2]], 8).translate(x, -0.05, z), C('paglia', 1.05 - i * 0.06)],
    ])),
    // Croce di legno su un basamento di pietra.
    croce: unisci([
      [scatola(0.62, 0.36, 0.62, 0, 0.1, 0), C('pietra')],
      [scatola(0.13, 2.5, 0.13, 0, 1.45, 0), C('legno')],
      [scatola(1.05, 0.11, 0.11, 0, 2.15, 0), C('legno')],
    ]),
    // Edicola: pilastrino di pietra con la nicchia e il tettuccio (la nicchia guarda +z).
    edicola: unisci([
      [scatola(0.6, 0.25, 0.55, 0, 0.05, 0), C('pietra', 0.9)],
      [scatola(0.48, 1.5, 0.42, 0, 0.9, 0), C('pietraChiara')],
      [scatola(0.66, 0.72, 0.56, 0, 1.98, 0), C('pietraChiara')],
      [scatola(0.34, 0.44, 0.04, 0, 1.98, 0.27), C('buio')],
      [new THREE.ConeGeometry(0.56, 0.36, 4).rotateY(Math.PI / 4).translate(0, 2.52, 0), C('tegola')],
    ]),
    // Carbonaia: cupola di terra annerita; un anello di zolle alla base.
    carbonaia: unisci([
      [calotta(1, 2.5, 1.45, 2.5, 0, -0.1, 0, 14), C('terraBruciata')],
      [tornio([[2.35, -0.1], [2.75, 0.05], [2.95, 0.18], [3.1, -0.1]], 14), C('terraBruciata', 1.35)],
      [new THREE.CylinderGeometry(0.1, 0.12, 0.35, 6).translate(0, 1.42, 0), C('legno', 0.6)],
    ]),
    // Catasta di legna da carbone: tronchetti in due file.
    catasta: unisci([
      ...[-0.5, -0.17, 0.17, 0.5].map((x) => [tronco(0.13, 1.7, 0, 0.13, x, Math.PI / 2), C('legnoChiaro')]),
      ...[-0.33, 0, 0.33].map((x) => [tronco(0.13, 1.7, 0, 0.36, x, Math.PI / 2), C('legnoChiaro', 0.92)]),
      ...[-0.17, 0.17].map((x) => [tronco(0.12, 1.7, 0, 0.58, x, Math.PI / 2), C('legnoChiaro', 0.86)]),
    ]),
    // Fornace di mattoni: corpo a cupola e camino, bocca scura sul davanti (+z), mucchio d'argilla e pila di coppi.
    fornace: unisci([
      [tornio([[0, -0.2], [2.25, -0.2], [2.2, 1.7], [1.85, 2.55], [1.05, 3.15], [0.62, 3.45], [0.6, 4.1], [0.45, 4.15], [0, 4.15]], 14), C('mattone')],
      [scatola(0.95, 1.0, 0.12, 0, 0.5, 2.16), C('buio')],
      [calotta(1, 1.4, 0.65, 1.3, 3.5, -0.05, 1.0, 10), C('argilla')],
      [scatola(1.25, 0.8, 0.85, -3.1, 0.35, 0.9, 0.3), C('tegola')],
    ]),
    // Recinto: palo e traversa (la campata è un palo + due traverse da `campata` m lungo +x, dal palo in 0).
    palo: unisci([[new THREE.CylinderGeometry(0.065, 0.08, 1.5, 6).translate(0, 0.5, 0), C('legno')]]),
    traverse: unisci([
      [scatola(DETTAGLI.recinti.campata + 0.15, 0.08, 0.06, DETTAGLI.recinti.campata / 2, 0.45, 0), C('legnoChiaro')],
      [scatola(DETTAGLI.recinti.campata + 0.15, 0.08, 0.06, DETTAGLI.recinti.campata / 2, 0.92, 0), C('legnoChiaro')],
    ]),
  };
  return _modelli;
}
let _materiale = null;
const materiale = () => (_materiale ??= new THREE.MeshLambertMaterial({ vertexColors: true }));

// ─── Posizionamento ────────────────────────────────────────────────────────
const RANGO = { maestra: 3, carrareccia: 2, mulattiera: 1, sentiero: 0 };

/**
 * Dettagli della campagna nel blocco (centro cx, cz, mezzo lato half), coordinate del blocco per il disegno. `suolo`
 * come per i villaggi (getHeight in coordinate del blocco). A pezzi: cede il fotogramma fra un tipo e l'altro.
 */
export function* createDettagliAPezzi(suolo, carta, cx, cz, half) {
  const K = DETTAGLI, seme = derivaSeme(carta.seme, 9071), { cols, rows, cella, bioma } = carta;
  const h = (a, b, k) => hash2(a, b, seme ^ k) / 4294967296;
  const dentroBlocco = (x, z) => Math.abs(x - cx) <= half && Math.abs(z - cz) <= half;
  const quota = (x, z) => suolo.getHeight(x - cx, z - cz);
  const pendenza = (x, z) => {
    const d = 2, gx = (quota(x + d, z) - quota(x - d, z)) / (2 * d), gz = (quota(x, z + d) - quota(x, z - d)) / (2 * d);
    return Math.sqrt(gx * gx + gz * gz);
  };
  const biomaIn = (x, z) => bioma[Math.min(rows - 1, Math.max(0, Math.floor(z / cella))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(x / cella)))];
  // Ingombri da evitare: siti, piani dei luoghi, case di campagna (con un margine), e le cose già messe qui.
  const M = 400;
  const siti = (carta.siti ?? []).filter((s) => Math.abs(s.x - cx) < half + M && Math.abs(s.z - cz) < half + M);
  // i poderi (siti.js, aggiungiPoderi) contano come casali: la casa rurale col suo ingombro
  for (let P = carta.poderi ?? [], k = 0; k < P.length; k += 4) {
    if (Math.abs(P[k] - cx) < half + M && Math.abs(P[k + 1] - cz) < half + M) siti.push({ tipo: 'casale', x: P[k], z: P[k + 1] });
  }
  const piani = (carta.luoghi ?? []).filter((l) => Math.abs(l.x - cx) < half + 1500 && Math.abs(l.z - cz) < half + 1500).flatMap((l) => l.piani ?? []);
  const caseVicine = caseCampagna(carta).filter((c) => Math.abs(c.x - cx) < half + M && Math.abs(c.z - cz) < half + M);
  const messi = [];                                  // [x, z, r]
  const _o = { d: Infinity };
  const libero = (x, z, r) => {
    for (const s of siti) { const q = raggioSito(s) + K.siti + r; if ((s.x - x) ** 2 + (s.z - z) ** 2 < q * q) return false; }
    for (const c of caseVicine) if ((c.x - x) ** 2 + (c.z - z) ** 2 < (K.case + r) ** 2) return false;
    for (const [a, b, q] of messi) if ((a - x) ** 2 + (b - z) ** 2 < (q + r + 2) ** 2) return false;
    for (const p of piani) if (distanzaPiano(p, x, z) - p.s < K.piani + r) return false;
    // carreggiata e banchina: al centro e sui quattro lati dell'ingombro
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      distanzaStrada(carta, x + dx, z + dz, _o);
      if (_o.d !== Infinity && _o.d - _o.semi - (_o.banchina ?? 0) < K.strada) return false;
    }
    return !sottAcqua(carta, x, z) && !sottAcqua(carta, x + r, z) && !sottAcqua(carta, x - r, z) && !sottAcqua(carta, x, z + r) && !sottAcqua(carta, x, z - r);
  };
  const ist = { pagliaio: [], covoni: [], croce: [], edicola: [], carbonaia: [], catasta: [], fornace: [], palo: [], traverse: [] };
  const scatole = [], liberi = [];                    // liberi: [x, z, r] del blocco, niente vegetazione dentro
  const metti = (tipo, x, z, rot, r, opz = {}) => {
    const y = opz.y ?? quota(x, z), sc = opz.s ?? 1;
    ist[tipo].push({ x, z, y, rot, s: sc, pitch: opz.pitch ?? 0 });
    // cima: quota assoluta sopra la quale si passa (spintaDaScatole); senza, l'oggetto non si scavalca
    if (opz.solido !== false) scatole.push({ cu: x - cx, cv: z - cz, au: Math.cos(rot), av: Math.sin(rot), hl: (opz.hl ?? r) * sc, hw: (opz.hw ?? r) * sc, ...(opz.cima !== undefined ? { cima: y + opz.cima * sc } : {}) });
    liberi.push([x - cx, z - cz, r + 1.5]);
    messi.push([x, z, r]);
  };
  const celle = (passo, fn) => {                       // celle di `passo` m che toccano il blocco; un punto per cella
    for (let j = Math.floor((cz - half) / passo); j <= Math.floor((cz + half) / passo); j++) {
      for (let i = Math.floor((cx - half) / passo); i <= Math.floor((cx + half) / passo); i++) fn(i, j, passo);
    }
  };
  const punto = (i, j, passo, k) => [(i + 0.15 + 0.7 * h(i, j, k)) * passo, (j + 0.15 + 0.7 * h(i, j, k ^ 0x5bd1e995)) * passo];

  // 1. Pagliai e covoni nei campi coltivati (la campagna dei luoghi), in piano.
  const campagna = campagnaMondo(carta);
  celle(K.pagliai.cella, (i, j, passo) => {
    if (h(i, j, 0x11) >= K.pagliai.p) return;
    const [x, z] = punto(i, j, passo, 0x12);
    if (!dentroBlocco(x, z) || campagna(x, z) < K.pagliai.campagna || pendenza(x, z) > K.pagliai.pendenza) return;
    const cov = h(i, j, 0x13) < K.pagliai.covoni, r = cov ? 0.9 : 2.1;
    if (!libero(x, z, r)) return;
    metti(cov ? 'covoni' : 'pagliaio', x, z, h(i, j, 0x14) * Math.PI * 2, r, { s: 0.85 + 0.3 * h(i, j, 0x15), cima: cov ? 1.1 : 3.3 });
  });
  yield;

  // Strade del blocco (tracciati fini): punti ogni ~20 m per le distanze, estremi per i bivi.
  const tratti = trattiStrade(carta).filter((t) => t.fine && t.fine.x.length > 1 && t.riquadro[2] > cx - half - 600 && t.riquadro[0] < cx + half + 600
    && t.riquadro[3] > cz - half - 600 && t.riquadro[1] < cz + half + 600);
  const G = new Map(), S = 100;
  for (const t of tratti) {
    const f = t.fine;
    for (let k = 0; k < f.x.length; k += 4) { const g = Math.floor(f.x[k] / S) * 100003 + Math.floor(f.z[k] / S); let a = G.get(g); if (!a) G.set(g, (a = [])); a.push(f.x[k], f.z[k]); }
  }
  const dStrada = (x, z, max) => {
    const R = Math.ceil(max / S), gi = Math.floor(x / S), gj = Math.floor(z / S);
    let m = Infinity;
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
      for (const p of [G.get((gi + a) * 100003 + (gj + b))]) if (p) for (let k = 0; k < p.length; k += 2) { const d = Math.hypot(p[k] - x, p[k + 1] - z); if (d < m) m = d; }
    }
    return m;
  };

  // 2. Croci ed edicole ai bivi delle strade minori: estremi di tre o più tratti, non tutti da carro (quelli li segna già
  //    cartelli3d.js), o il capo di una mulattiera o di un sentiero che si innesta su un'altra strada.
  const capi = new Map();
  for (const t of tratti) {
    const f = t.fine, m = f.x.length;
    for (const k of [0, m - 1]) {
      const chiave = Math.round(f.x[k] / 4) * 100003 + Math.round(f.z[k] / 4);
      let c = capi.get(chiave); if (!c) capi.set(chiave, (c = { x: f.x[k], z: f.z[k], n: 0, carro: 0, dirs: [] }));
      c.n++; if (RANGO[t.classe] >= 2) c.carro++;
      const q = k === 0 ? Math.min(m - 1, 3) : Math.max(0, m - 4);
      c.dirs.push(Math.atan2(f.z[q] - f.z[k], f.x[q] - f.x[k]));
    }
  }
  for (const c of capi.values()) {
    if (!dentroBlocco(c.x, c.z) || c.n < 3 || c.carro >= 2) continue;
    const ix = Math.round(c.x), iz = Math.round(c.z);
    if (h(ix, iz, 0x21) >= K.croci.p) continue;
    // nel settore più largo fra le strade che partono dal bivio
    const d = [...c.dirs].sort((a, b) => a - b);
    let best = 0, ampio = -1;
    for (let k = 0; k < d.length; k++) { const a = d[k], b = k + 1 < d.length ? d[k + 1] : d[0] + Math.PI * 2; if (b - a > ampio) { ampio = b - a; best = (a + b) / 2; } }
    const ed = h(ix, iz, 0x22) < K.croci.edicola, r = ed ? 0.5 : 0.45;
    const L = K.croci.scosta[0] + (K.croci.scosta[1] - K.croci.scosta[0]) * h(ix, iz, 0x23);
    const x = c.x + Math.cos(best) * L, z = c.z + Math.sin(best) * L;
    if (!libero(x, z, r)) continue;
    // la croce e la nicchia dell'edicola (+z del modello) guardano il bivio
    metti(ed ? 'edicola' : 'croce', x, z, Math.atan2(x - c.x, c.z - z), r);
  }
  // …e lungo le strade, sul ciglio: una candidata per cella di `lungo.cella` m (il primo punto del tracciato che vi
  // cade), di qua o di là, rivolta alla strada.
  const LG = K.croci.lungo, viste = new Set(), _s = { d: Infinity };
  for (const t of tratti) {
    const f = t.fine;
    for (let k = 1; k < f.x.length - 1; k += 2) {
      const x0 = f.x[k], z0 = f.z[k];
      if (!dentroBlocco(x0, z0) || (f.tipo && f.tipo[k])) continue;          // non su ponti e guadi
      const i = Math.floor(x0 / LG.cella), j = Math.floor(z0 / LG.cella), chiave = i * 100003 + j;
      if (viste.has(chiave)) continue;
      viste.add(chiave);
      if (h(i, j, 0x24) >= LG.p) continue;
      const dx = f.x[k + 1] - f.x[k - 1], dz = f.z[k + 1] - f.z[k - 1], L = Math.hypot(dx, dz) || 1;
      const lato = h(i, j, 0x25) < 0.5 ? 1 : -1, nx = -dz / L * lato, nz = dx / L * lato;
      distanzaStrada(carta, x0, z0, _s);
      const off = (_s.d === Infinity ? 3 : _s.semi + (_s.banchina ?? 0)) + K.strada + LG.oltre;
      const x = x0 + nx * off, z = z0 + nz * off, ed = h(i, j, 0x26) < K.croci.edicola, r = ed ? 0.5 : 0.45;
      if (!libero(x, z, r)) continue;
      metti(ed ? 'edicola' : 'croce', x, z, Math.atan2(nx, -nz), r);   // +z del modello verso la strada
    }
  }
  yield;

  // 3. Carbonaie nel bosco, non lontano da una strada o da un sentiero (il carbone si portava via a dorso di mulo).
  celle(K.carbonaie.cella, (i, j, passo) => {
    if (h(i, j, 0x31) >= K.carbonaie.p) return;
    const [x, z] = punto(i, j, passo, 0x32);
    if (!dentroBlocco(x, z) || biomaIn(x, z) !== BIOMA.FORESTA || pendenza(x, z) > K.carbonaie.pendenza) return;
    const ds = dStrada(x, z, K.carbonaie.strada[1]);
    if (ds < K.carbonaie.strada[0] || ds > K.carbonaie.strada[1] || !libero(x, z, 3.3)) return;
    const a = h(i, j, 0x33) * Math.PI * 2;
    metti('carbonaia', x, z, a, 3.0, { cima: 1.4 });
    const xc = x + Math.cos(a) * 5.2, zc = z + Math.sin(a) * 5.2;
    if (libero(xc, zc, 1)) metti('catasta', xc, zc, a + Math.PI / 2, 0.9, { hl: 0.9, hw: 0.65, cima: 0.8 });
  });
  yield;

  // 4. Fornaci di mattoni lungo i fiumi (l'argilla delle rive), in piano, vicino a una strada.
  celle(K.fornaci.cella, (i, j, passo) => {
    if (h(i, j, 0x41) >= K.fornaci.p) return;
    const [x, z] = punto(i, j, passo, 0x42);
    const b = biomaIn(x, z);
    if (!dentroBlocco(x, z) || !(b === BIOMA.PIANURA || b === BIOMA.PIANURA_N || b === BIOMA.PIANURA_S || b === BIOMA.COLLINA)) return;
    const da = distanzaAcqua(carta, x, z, true);
    if (da < K.fornaci.acqua[0] || da > K.fornaci.acqua[1] || pendenza(x, z) > K.fornaci.pendenza || dStrada(x, z, K.fornaci.strada) > K.fornaci.strada) return;
    if (!libero(x, z, 4.2)) return;
    metti('fornace', x, z, h(i, j, 0x43) * Math.PI * 2, 4.2, { hl: 2.3, hw: 2.3 });
  });
  yield;

  // 5. Recinti di pascolo: prati di collina e montagna, più probabili vicino a capanne e ovili.
  const pastori = siti.filter((s) => s.tipo === 'capanna' || s.tipo === 'ovile');
  const R = K.recinti, mod = modelli();
  celle(R.cella, (i, j, passo) => {
    const [x, z] = punto(i, j, passo, 0x52);
    if (!dentroBlocco(x, z)) return;
    const b = biomaIn(x, z);
    if (!(b === BIOMA.COLLINA || b === BIOMA.MONTAGNA || b === BIOMA.PIANURA || b === BIOMA.PIANURA_N || b === BIOMA.PIANURA_S)) return;
    const vicino = pastori.some((s) => Math.hypot(s.x - x, s.z - z) < R.vicino.entro);
    if (h(i, j, 0x51) >= (vicino ? R.vicino.p : R.p) || campagna(x, z) > 0.2) return;
    const lx = R.lato[0] + (R.lato[1] - R.lato[0]) * h(i, j, 0x53), lz = R.lato[0] + (R.lato[1] - R.lato[0]) * h(i, j, 0x54);
    const a = h(i, j, 0x55) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
    const angoli = [[-lx / 2, -lz / 2], [lx / 2, -lz / 2], [lx / 2, lz / 2], [-lx / 2, lz / 2]].map(([p, q]) => [x + ux * p - uz * q, z + uz * p + ux * q]);
    const raggio = Math.hypot(lx, lz) / 2;
    if (angoli.some(([px, pz]) => pendenza(px, pz) > R.pendenza) || !libero(x, z, raggio)) return;
    messi.push([x, z, raggio]);
    liberi.push([x - cx, z - cz, raggio + 1]);
    const varco = Math.floor(h(i, j, 0x56) * 4);   // il lato del cancello: una campata aperta a metà
    for (let lato = 0; lato < 4; lato++) {
      const [ax, az] = angoli[lato], [bx, bz] = angoli[(lato + 1) % 4], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / R.campata));
      const rot = Math.atan2(bz - az, bx - ax), passoL = L / n;
      for (let k = 0; k < n; k++) {
        const px = ax + (bx - ax) * k / n, pz = az + (bz - az) * k / n, qx = ax + (bx - ax) * (k + 1) / n, qz = az + (bz - az) * (k + 1) / n;
        const y0 = quota(px, pz), y1 = quota(qx, qz);
        ist.palo.push({ x: px, z: pz, y: y0, rot: 0, s: 1, pitch: 0 });
        if (lato === varco && k === n >> 1) continue;
        ist.traverse.push({ x: px, z: pz, y: y0, rot, s: Math.hypot(passoL, y1 - y0) / R.campata, pitch: Math.atan2(y1 - y0, passoL) });
        scatole.push({ cu: (px + qx) / 2 - cx, cv: (pz + qz) / 2 - cz, au: Math.cos(rot), av: Math.sin(rot), hl: passoL / 2, hw: 0.12, cima: Math.min(y0, y1) + 1.0 });
      }
    }
  });
  yield;

  // ─── Mesh a istanze ───
  const object = new THREE.Group();
  object.name = 'dettagli';
  const misure = { chiamate: 0, triangoli: 0, oggetti: 0 };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YZX'), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const [tipo, lista] of Object.entries(ist)) {
    if (!lista.length) continue;
    const geo = mod[tipo], mesh = new THREE.InstancedMesh(geo, materiale(), lista.length);
    mesh.name = `dettagli-${tipo}`;
    lista.forEach((o, k) => {
      // rot: angolo dell'asse +x del modello nel piano (x, z) del mondo; pitch: inclinazione lungo quell'asse (traverse)
      e.set(0, -o.rot, o.pitch); q.setFromEuler(e);
      p.set(o.x - cx, o.y, o.z - cz); s.set(o.s, tipo === 'traverse' ? 1 : o.s, tipo === 'traverse' ? 1 : o.s);
      mesh.setMatrixAt(k, m4.compose(p, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    object.add(mesh);
    misure.chiamate++; misure.oggetti += lista.length;
    misure.triangoli += lista.length * geo.attributes.position.count / 3;
  }
  const spingiFuori = spintaDaScatole(scatole, 0, 0, Infinity);
  return { tipo: 'dettagli', luogo: null, object, solidi: [], spingiFuori, quotaSuolo: () => null, dentro: () => false,
    aggiornaLuci: () => {}, sorgenti: [], misure, edifici: [], persone: [], liberi };
}

/** Gruppi della vegetazione che lasciano il posto ai dettagli (muretti, siepi e canne restano: sono confini e rive). */
const VIA = new Set(['alberi', 'arbusti', 'bosco', 'rocce']);
/**
 * Toglie dalla vegetazione posizionata del blocco (posizionaVegetazioneAPezzi, coordinate del blocco) ciò che cade nei
 * cerchi `liberi` ([x, z, r]) dei dettagli. Le rupi e le guglie restano (sono parete, i dettagli stanno in piano).
 */
export function liberaVegetazione(pos, liberi) {
  if (!liberi.length) return pos;
  const S = 32, G = new Map();
  for (const c of liberi) {
    for (let i = Math.floor((c[0] - c[2]) / S); i <= Math.floor((c[0] + c[2]) / S); i++) {
      for (let j = Math.floor((c[1] - c[2]) / S); j <= Math.floor((c[1] + c[2]) / S); j++) {
        const k = i * 65537 + j; let a = G.get(k); if (!a) G.set(k, (a = [])); a.push(c);
      }
    }
  }
  // Quarto valore facoltativo (posti naturali, naturali3d.js): 'tutto' = anche niente erba (pos.liberaErba).
  pos.liberaErba?.(liberi.filter((c) => c[3] === 'tutto'));
  for (const [nome, t] of Object.entries(pos.tipi)) {
    if (!VIA.has(t.gruppo) || nome === 'rupe' || nome === 'guglia' || !t.n) continue;
    const d = t.dati;
    let w = 0;
    for (let k = 0; k < t.n; k++) {
      const x = d[k * STRIDE], z = d[k * STRIDE + 2], cel = G.get(Math.floor(x / S) * 65537 + Math.floor(z / S));
      if (cel && cel.some((c) => (c[0] - x) ** 2 + (c[1] - z) ** 2 < c[2] * c[2])) continue;
      if (w !== k) d.copyWithin(w * STRIDE, k * STRIDE, (k + 1) * STRIDE);
      w++;
    }
    t.n = w;
  }
  return pos;
}

// ─── Poderi (siti.js, aggiungiPoderi) ──────────────────────────────────────
// Scelta dell'utente (18/12/2026): oltre `PODERI_3D.vicino` m dal cavaliere una casa semplice in istanze (corpo, tetto e
// tettoia del fienile, comignolo, pagliaio: ≤ 4 chiamate per tutti i poderi del blocco), il casale completo
// (createSosteAPezzi, uno per podere, costruito col blocco) solo da vicino, con isteresi. La casa lontana ricalca quella
// vera: sagomaCasale di villaggio3d.js (CASE), dallo stesso seme del sito; senza, una stima.
export const PODERI_3D = { vicino: 250, isteresi: 20 };
const SAGOMA_STIMATA = { largo: 9, fondo: 7, alto: 6, colmo: 8.5, sporto: 0.6, piani: 2, copertura: 'paglia', muro: '#aa9d87',
  tetto: '#a8946a', comignolo: true, pagliaio: true, fienile: null };
let _lontani = null;
function modelliLontani() {
  if (_lontani) return _lontani;
  // corpo e comignolo: scatola unitaria con la base a 0; tetto: prisma a capanna unitario, colmo lungo x
  const corpo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const t = new THREE.BufferGeometry();
  t.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, 0.5], 3));
  t.setIndex([0, 2, 1, 0, 3, 2, 4, 5, 2, 4, 2, 3, 0, 4, 3, 1, 2, 5]);
  const tetto = t.toNonIndexed(); tetto.computeVertexNormals();
  _lontani = { corpo, tetto };
  return _lontani;
}
let _matLontano = null;
const materialeLontano = () => (_matLontano ??= new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));

/**
 * Poderi del blocco (lista di siti finti { tipo: 'casale', podere: true, x, z, verso, quota }, coordinate del mondo).
 * Interfaccia dei villaggi più `aggiornaVicino(kx, kz)` (coordinate del blocco), da chiamare a ogni fotogramma.
 */
export function* createPoderiAPezzi(suolo, poderi, cx, cz, carta) {
  const object = new THREE.Group();
  object.name = 'poderi';
  const vicini = [], solidi = [], edifici = [], sorgenti = [], spinte = [];
  const misure = { poderi: poderi.length, chiamate: 0, triangoli: 0 };
  for (const p of poderi) {
    const o = yield* createSosteAPezzi(suolo, [p], cx, cz, carta);
    // Visibile finché il blocco non è in scena: preparaScheda (main.js) compila solo ciò che si vede e la scheda riceve le
    // geometrie al primo disegno. Nascosti dal secondo fotogramma (aggiornaVicino): altrimenti la prima comparsa a
    // 250 m caricava tutto il casale in un fotogramma (scatto di ~80 ms nel percorso di prova).
    object.add(o.object);
    vicini.push({ o, x: p.x - cx, z: p.z - cz, vicino: false });
    solidi.push(...o.solidi); edifici.push(...o.edifici.filter((e) => e.tipo === 'pozzo')); sorgenti.push(...(o.sorgenti ?? []));
    spinte.push(o.spingiFuori);
    misure.chiamate += o.misure.chiamate; misure.triangoli += o.misure.triangoli;
    yield;
  }
  // la casa lontana: ogni parte una InstancedMesh
  const M = modelliLontani(), mat = materialeLontano(), n = poderi.length;
  const parti = {
    corpo: new THREE.InstancedMesh(M.corpo, mat, n), tetto: new THREE.InstancedMesh(M.tetto, mat, 2 * n),
    comignolo: new THREE.InstancedMesh(M.corpo, mat, n), pagliaio: new THREE.InstancedMesh(modelli().pagliaio, materiale(), n),
  };
  const usati = { corpo: 0, tetto: 0, comignolo: 0, pagliaio: 0 }, diPodere = poderi.map(() => []);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), asse = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  poderi.forEach((p, k) => {
    const S = VILLAGGIO.sagomaCasale?.(p, carta) ?? { ...SAGOMA_STIMATA, verso: p.verso };
    const a = Number.isFinite(S.verso) ? S.verso : 0, f = [Math.cos(a), Math.sin(a)], sv = [-f[1], f[0]];
    const u0 = p.x - cx, w0 = p.z - cz, at = (i, j) => [u0 + sv[0] * i + f[0] * j, w0 + sv[1] * i + f[1] * j];
    const y0 = suolo.getHeight(...at(0, S.fondo / 2 + 1)) + 0.15;        // pavimento: sopra il terreno davanti alla facciata
    // x del modello lungo s, z lungo f: rotazione attorno a y che porta (0, 0, 1) su f
    q.setFromAxisAngle(asse, Math.atan2(f[0], f[1]));
    const metti = (parte, [u, w], y, lx, ly, lz, tinta) => {
      pos.set(u, y, w); sc.set(lx, ly, lz);
      const i = usati[parte]++, m = m4.compose(pos, q, sc).clone();
      parti[parte].setMatrixAt(i, m);
      if (tinta) parti[parte].setColorAt(i, col.set(tinta).convertSRGBToLinear());
      diPodere[k].push([parte, i, m]);
    };
    const piatto = S.copertura === 'terrazza';
    metti('corpo', at(0, 0), y0 - 0.8, S.largo, (piatto ? S.colmo : S.alto) + 0.8, S.fondo, S.muro);
    if (!piatto) metti('tetto', at(0, 0), y0 + S.alto, S.largo + 2 * S.sporto, S.colmo - S.alto, S.fondo + 2 * S.sporto, S.tetto);
    if (S.fienile) {
      const F = S.fienile;
      metti('tetto', at(F.s ?? F.du, F.f ?? F.dv ?? 0), y0 + F.alto - 0.7, F.largo, 0.9, F.fondo, S.copertura === 'paglia' ? S.tetto : '#7a6248');
    }
    if (S.comignolo && !piatto) metti('comignolo', at(S.largo * 0.22, 0), y0 + S.colmo - 0.6, 0.6, 1.5, 0.6, '#8f8574');
    if (S.pagliaio) {                                   // il pagliaio del modello è alto 3,35 m, largo 1,95 di raggio
      const G = S.pagliaio, [u, w] = at(G.s, G.f), k2 = (G.r ?? 1.95) / 1.95;
      metti('pagliaio', [u, w], suolo.getHeight(u, w), k2, (G.h ?? 3.35) / 3.35, k2, null);
    }
  });
  for (const [nome, m] of Object.entries(parti)) {
    m.count = usati[nome];
    m.name = `poderi-lontani-${nome}`;
    if (!m.count) continue;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    object.add(m);
  }
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), P = PODERI_3D;
  let primi = 1;                                         // il primo fotogramma in scena li disegna tutti (vedi sopra)
  for (const v of vicini) v.vicino = null;
  function aggiornaVicino(kx, kz) {
    if (primi-- > 0) return;
    const toccate = new Set();
    vicini.forEach((v, k) => {
      const d = Math.hypot(v.x - kx, v.z - kz), ora = v.vicino ? d < P.vicino + P.isteresi : d < P.vicino;
      if (ora === v.vicino) return;
      v.vicino = ora; v.o.object.visible = ora;
      for (const [parte, i, m] of diPodere[k]) { parti[parte].setMatrixAt(i, ora ? zero : m); toccate.add(parte); }
    });
    for (const parte of toccate) parti[parte].instanceMatrix.needsUpdate = true;
  }
  misure.chiamateLontane = Object.values(usati).filter((c) => c > 0).length;
  const spingiFuori = (x, z, r, y, sup) => {
    let px = x, pz = z, mosso = null;
    for (const fn of spinte) { const q2 = fn(px, pz, r, y, sup); if (q2) { px = q2.x; pz = q2.z; mosso = q2; } }
    return mosso;
  };
  return { tipo: 'poderi', luogo: null, object, solidi, spingiFuori, quotaSuolo: () => null, dentro: () => false,
    aggiornaLuci: (t, nn, qf) => { for (const v of vicini) if (v.vicino) v.o.aggiornaLuci?.(t, nn, qf); },
    aggiornaVicino, sorgenti, misure, edifici, persone: [] };
}
