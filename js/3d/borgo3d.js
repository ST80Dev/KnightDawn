// Knight Dawn — borgo murato (M7, passo 4). Senza edifici: cinta irregolare con torri quadrate e torre-porta sul lato
// col minor dislivello, rete di strade interne di ciottolato.
//
// Il borgo sta in **pendio** (decisione dell'utente: niente terrazze piatte con muri di sostegno né scalinata
// centrale, «troppo moderno», «sembra l'interno di un palazzo»): il terreno dentro le mura è quello naturale
// lisciato (`luogo.piani[1].griglia`, js/mondo/luoghi.js; il primo piano è la rocca, in piano). Le mura seguono il
// pendio a gradoni brevi; le strade (via principale dalla porta alla rampa della rocca, a tornanti se il pendio è
// ripido; via lungo le mura; vicoli lungo le curve di livello) girano per tutto il borgo e ne fanno gli isolati
// dove andranno le case (passo 5).
//
// Contorno (js/mondo/luoghi.js, `piani[1].poligono`): dai due vertici anteriori della rocca gira dall'altra parte con
// una catena irregolare (i primi `nCatena` punti); il resto del contorno sono i lati anteriori della rocca, le cui mura
// chiudono anche il borgo. Coordinate locali: u lungo il verso (dalla rocca verso il borgo), v di traverso. Le geometrie si costruiscono in coordinate del blocco e si uniscono per materiale
// (docs/PRESTAZIONI.md, passo 6: ≤ 8 materiali, ripetuti in InstancedMesh, dettaglio in una texture generata una
// volta): pochi oggetti da disegnare qualunque sia la grandezza del borgo.
// Interfaccia come la rocca (rocca3d.js): object, solidi, spingiFuori, quotaSuolo, dentro, aggiornaLuci.

import * as THREE from 'three';
import { prisma, unisci, appoggiaSulTerreno, dentroPoligono, distanzaContorno, areaPoligono, normaleLato, localeDelLuogo, creaSpinta,
  scatolaLato, geoTorrePorta, geoGhiera, materialeMuro, rifinisci, tonoDelLuogo, stendardiNelBlocco, distanzaLotto, distanzaScatola,
  distanzaSegmento } from './rocca3d.js';
import { creaKit, siToccano, EDIFICI, PEZZO_MS, completaPezzi, creaPiedeMura, piedeDelMuro } from './edifici3d.js';
import { RAMPA_PORTA } from '../mondo/luoghi.js';

/** Misure secondo la classe del luogo. vicoli: quanti vicoli trasversali. */
export const CLASSI_BORGO = {
  minore:   { altezza: 6, spessore: 1.4, torre: 4.2, passoTorri: 32, vicoli: 1,
    case: 36, edifici: ['stalla', 'taverna', 'fabbro'], piazza: 9, banchi: 4, torriCasa: 0 },
  casata:   { altezza: 7, spessore: 1.6, torre: 5, passoTorri: 35, vicoli: 2,
    case: 80, edifici: ['stalla', 'taverna', 'fabbro', 'guaritore'], piazza: 15, loggia: 'loggia', banchi: 12, torriCasa: 0.15 },
  maggiore: { altezza: 8, spessore: 1.8, torre: 5.6, passoTorri: 38, vicoli: 3,
    case: 150, edifici: ['stalla', 'taverna', 'fabbro', 'guaritore'], piazza: 19, loggia: 'loggiaGrande', chiesa: true, banchi: 16, torriCasa: 0.25 },
  // Città (richiesta dell'utente, nov. 2026): il borgo è una volta e mezzo quello della sede maggiore, quindi mura più
  // alte, più vicoli, più case, piazza grande con la loggia e i banchi, chiesa, e più case-torre.
  citta:    { altezza: 9, spessore: 2, torre: 6.2, passoTorri: 40, vicoli: 4,
    case: 260, edifici: ['stalla', 'taverna', 'fabbro', 'guaritore'], piazza: 24, loggia: 'loggiaGrande', chiesa: true, banchi: 22, torriCasa: 0.32 },
};
// Richiesta dell'utente (29/11/2026: «molte più case e una vera piazza su cui si affacciano vari edifici»): `case` è un
// tetto alto (prima 14–110, quasi sempre raggiunto dal posto, non dal numero); dopo le case lungo le strade gli isolati
// si riempiono (case sul retro rivolte alla via più vicina, qualche orto); la piazza è lastricata, con loggia, chiesa e
// taverna e una corona di botteghe affacciate; più banchi (4–22) su tre giri.
const RIEMPI = { passo: 2.6, orto: 0.12, maxVia: 26 };
const MURA_ADDOSSA = 1.5;
const FRONTE = { largo: 2.4, via: 26 };        // m: passaggio libero davanti alla porta, fino alla strada al più a `via` m (libero())
// Fabbro e taverna garantiti: misure ridotte da provare, in ordine, se le intere non entrano (borgo3d.js, dopo le strade).
const RIDOTTI = {
  fabbro: [{ tettoia: 0 }, { largo: 7.5, fondo: 6, tettoia: 0 }, { largo: 6, fondo: 5, tettoia: 0 }],
  taverna: [{ largo: 9, fondo: 8 }, { largo: 7.5, fondo: 7 }, { largo: 6.5, fondo: 6 }],
};
// Luogo di culto garantito (richiesta dell'utente, 05/12/2026: «né chiesa nel borgo né cappella nella rocca per
// l'investitura»): i borghi minori e di casata, senza la chiesa grande, hanno una chiesetta con le misure della pieve dei
// villaggi (VILLAGGI.pieve, villaggio3d.js), sulla piazza o lungo la via; se non entra, più piccola dove c'è posto.
const CHIESETTA = { largo: 9, fondo: 16, piani: 2 };
const CHIESETTA_RIDOTTA = [[1, 1], [0.85, 0.8], [0.7, 0.65]];   // m fra retro della casa e faccia interna della cinta sotto cui il tetto va a una falda   // m fra i tentativi; quota di orti; oltre maxVia m da una strada niente case
// Case e edifici (passo 5, edifici3d.js): `case` al più per classe (8–14, 20–30, 40–60: dove c'è posto), edifici
// nominati lungo la via principale dalla porta, piazza del mercato (raggio m) a metà della via con banchi e loggia,
// chiesa nella sede maggiore; torriCasa: quota di case-torre nella metà del borgo verso la rocca.

const PORTA = { larghezza: 4.5, imposta: 3.4, torreLarghezza: 8.5, torreProfondita: 6, sporgenza: 1, sopraMura: 3.5 };   // varco per carri
// RAMPA_PORTA (fuori dalla porta, fino al terreno; anche la rampa lungo il muro) viene da js/mondo/luoghi.js.
const TRATTO = 6;                          // m: lunghezza dei gradoni delle mura sul pendio
const SCARPA = 0.15;                       // inclinazione della scarpa alla base delle mura (tangente)
// Strade interne: larghezza (m), quota sopra il terreno (m; diverse di 5 mm, così agli incroci non sfarfallano). Il
// cavaliere cammina sul terreno: con 12–14 cm i piedi affondavano nel selciato (segnalazione dell'utente), ora 1–2 cm e
// solo lungo le pieghe del terreno qualche cm in più (appoggiaSulTerreno, rocca3d.js).
const STRADE = {
  via: { larghezza: 4.2, sopra: 0.02 },
  mura: { larghezza: 3.0, sopra: 0.01, rientro: 10 },   // via lungo le mura, a `rientro` m dalla cinta
  vicolo: { larghezza: 2.6, sopra: 0.015 },
  pendenzaVia: 0.1,                        // oltre, la via principale sale a tornanti
  passo: 2,                                // m tra le sezioni del nastro
  tessera: 3.2,                            // m: lato della texture del selciato (512 px)
};

// Pietra grigio-bruna come la rocca, un poco più calda (pietra più comune, meno squadrata).
const COL = { mattone: '#aaa090', scuro: '#8f8578', pietra: '#c4bcab', legno: '#5b3b20' };
const LUCE_RIFLESSA = 0.2;                 // come la rocca: i lati in ombra non escono neri

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ─── Ciottolato: texture generata una volta (docs/PRESTAZIONI.md: dettaglio in texture, non in geometria) ───
let _ciottolato = null;
function texturaCiottolato() {
  // Sanpietrini grossi e irregolari (richiesta dell'utente: niente «mosaico»): 512 px = STRADE.tessera m, pietre di
  // ~15–25 cm in file approssimative di traverso alla strada, consumate, coi bordi storti; terra bruna tra le pietre,
  // qualche pietra mancante (resta la terra), erba nelle fughe, polvere e fango a chiazze larghe.
  if (_ciottolato) return _ciottolato;
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  let s = 12345;
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const lim = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  g.fillStyle = 'rgb(112,96,76)';                          // terra tra le pietre
  g.fillRect(0, 0, N, N);
  for (let k = 0; k < 4000; k++) {                          // grana della terra
    const v = 80 + Math.floor(rnd() * 70);
    g.fillStyle = `rgba(${v + 20},${v + 8},${v - 10},0.5)`;
    g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const pietra = (x, y, w, h) => {
    const v = 120 + Math.floor(rnd() * 80), cal = Math.floor(rnd() * 16) - 4;
    const pts = [];
    for (let k = 0; k < 7; k++) {                           // contorno storto, angoli smussati
      const a = k / 7 * Math.PI * 2 + rnd() * 0.5;
      const rx = w / 2 * (0.78 + rnd() * 0.22), ry = h / 2 * (0.78 + rnd() * 0.22);
      const cs = Math.cos(a), sn = Math.sin(a), q = Math.pow(Math.abs(cs) ** 3 + Math.abs(sn) ** 3, -1 / 3);   // quasi quadrata
      pts.push([x + cs * rx * q, y + sn * ry * q]);
    }
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      if (x + dx < -60 || x + dx > N + 60 || y + dy < -60 || y + dy > N + 60) continue;
      const gr = g.createLinearGradient(x + dx, y + dy - h / 2, x + dx, y + dy + h / 2);
      gr.addColorStop(0, `rgb(${lim(v + 22 + cal)},${lim(v + 18)},${lim(v + 10)})`);
      gr.addColorStop(1, `rgb(${lim(v - 30 + cal)},${lim(v - 34)},${lim(v - 40)})`);
      g.fillStyle = gr;
      g.beginPath();
      pts.forEach(([px, py], k) => (k ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy)));
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(40,30,20,0.35)'; g.lineWidth = 1.5; g.stroke();
    }
  };
  for (let y = 0; y < N;) {
    const h = 26 + Math.floor(rnd() * 14);
    let x = -Math.floor(rnd() * 30);
    while (x < N) {
      const w = 26 + Math.floor(rnd() * 22);
      if (rnd() > 0.08) pietra(x + w / 2 + (rnd() - 0.5) * 4, y + h / 2 + (rnd() - 0.5) * 5, w - 4, h - 4);   // l'8 % manca
      x += w;
    }
    y += h;
  }
  for (let k = 0; k < 120; k++) {                           // erba nelle fughe
    const x = rnd() * N, y = rnd() * N;
    g.strokeStyle = `rgba(${70 + rnd() * 30},${95 + rnd() * 30},${40 + rnd() * 20},0.7)`;
    g.lineWidth = 1;
    for (let f = 0; f < 4; f++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 8, y - 3 - rnd() * 6); g.stroke(); }
  }
  for (let k = 0; k < 28; k++) {                            // polvere e fango a chiazze larghe
    const x = rnd() * N, y = rnd() * N, r = 30 + rnd() * 90, fango = rnd() < 0.3;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, fango ? `rgba(70,55,40,${0.25 + rnd() * 0.2})` : `rgba(165,145,115,${0.3 + rnd() * 0.25})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  _ciottolato = tex;
  return tex;
}

/** Polilinea più morbida (Chaikin), estremi fermi. */
function chaikin(p, volte) {
  for (let k = 0; k < volte; k++) {
    const q = [p[0]];
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

/** Punti ogni `passo` m lungo una polilinea (u, v). */
function ricampiona(p, passo) {
  const out = [p[0]];
  let resto = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i], p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = passo - resto;
    while (t <= l) { out.push([a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]); t += passo; }
    resto = l - (t - passo);
  }
  const ult = p[p.length - 1];
  if (Math.hypot(ult[0] - out[out.length - 1][0], ult[1] - out[out.length - 1][1]) > passo * 0.3) out.push(ult);
  return out;
}

// ─── Borgo ──────────────────────────────────────────────────────────────

/** Versione sincrona: costruisce il borgo in un colpo (stesso risultato di createBorgoAPezzi). */
export function createBorgo(suolo, luogo, ox, oz, rocca, clima = 'temperato', ambiente = 'prato') {
  return completaPezzi(createBorgoAPezzi(suolo, luogo, ox, oz, rocca, clima, ambiente));
}

/**
 * Costruisce il borgo murato di un luogo.
 * @param {{getHeight:(x:number, z:number) => number}} suolo  quota del terreno in coordinate del blocco
 * @param {object} luogo  da carta.luoghi (piani con `poligono`, porta, verso, classe)
 * @param {number} ox  centro del sito (rocca) in coordinate del blocco
 * @param {number} oz
 * @param {{ piede:number[], poligono:number[][] }} rocca  la rocca (rocca3d.js): piede della sua rampa, contorno (locali)
 */
export function* createBorgoAPezzi(suolo, luogo, ox, oz, rocca, clima = 'temperato', ambiente = 'prato') {
  const K = CLASSI_BORGO[luogo.classe] ?? CLASSI_BORGO.casata;
  const ux = luogo.verso.x, uz = luogo.verso.z;
  const B = luogo.piani[1];
  const SP = K.spessore, H = K.altezza;
  const fase = (luogo.id + 1) * 1.7 + luogo.x * 1e-3;      // varia le curve da un borgo all'altro
  // Locale (u, v) → blocco (x, z) e quota del terreno.
  const X = (u, v) => ox + ux * u - uz * v, Z = (u, v) => oz + uz * u + ux * v;
  const xz = (u, v) => [X(u, v), Z(u, v)];
  const terreno = (u, v) => suolo.getHeight(X(u, v), Z(u, v));
  const inLocale = (x, z) => { const dx = x - ox, dz = z - oz; return [dx * ux + dz * uz, -dx * uz + dz * ux]; };
  const BL = localeDelLuogo(luogo, B.poligono);
  const nC = B.nCatena ?? BL.length;
  const verso = areaPoligono(BL);
  const q4 = (pp) => pp.map(([u, v]) => xz(u, v));
  /** Quota minima del terreno lungo un segmento locale (campioni ogni ~1,5 m), anche spostato di (fu, fv). */
  function minimoLungo(a, b, fu = 0, fv = 0) {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
    let mn = Infinity;
    for (let i = 0; i <= n; i++) {
      const u = a[0] + (b[0] - a[0]) * i / n, v = a[1] + (b[1] - a[1]) * i / n;
      mn = Math.min(mn, terreno(u, v), terreno(u + fu, v + fv));
    }
    return mn;
  }

  const mat = {};
  for (const [k, c] of Object.entries(COL)) {
    mat[k] = k === 'legno' ? new THREE.MeshLambertMaterial({ color: c, flatShading: true }) : materialeMuro(tonoDelLuogo(luogo, c), LUCE_RIFLESSA);
    if (k === 'legno') mat[k].emissive.set(c).multiplyScalar(LUCE_RIFLESSA);
  }
  // Le stesse pietre con la base sporca (materialeMuro, `piede`) per le parti unite con la quota del terreno.
  const matPiede = {};
  for (const k of ['mattone', 'scuro', 'pietra']) matPiede[k] = materialeMuro(tonoDelLuogo(luogo, COL[k]), LUCE_RIFLESSA, undefined, piedeDelMuro(ambiente));
  mat.strada = new THREE.MeshLambertMaterial({ map: texturaCiottolato(), color: '#ffffff' });
  mat.strada.polygonOffset = true;
  mat.strada.polygonOffsetFactor = -2;
  mat.strada.polygonOffsetUnits = -2;
  const parti = { mattone: [], scuro: [], pietra: [], legno: [] };
  const scatole = [];                              // collisioni in locale (rocca3d.js, creaSpinta)

  yield;
  // ─── Porta: sul lato della catena più vicino al punto scelto dal generatore ───
  const [pu, pv] = luogo.porta ? localeDelLuogo(luogo, [[luogo.porta.x, luogo.porta.z]])[0] : BL[1];
  let latoPorta = 1, dP = Infinity;
  for (let i = 0; i + 1 < nC; i++) {
    const a = BL[i], b = BL[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = clamp(((pu - a[0]) * (b[0] - a[0]) + (pv - a[1]) * (b[1] - a[1])) / (l * l), 0, 1);
    const d = Math.hypot(a[0] + (b[0] - a[0]) * t - pu, a[1] + (b[1] - a[1]) * t - pv);
    if (d < dP) { dP = d; latoPorta = i; }
  }
  const gA = BL[latoPorta], gB = BL[latoPorta + 1], gL = Math.hypot(gB[0] - gA[0], gB[1] - gA[1]);
  const ge = [(gB[0] - gA[0]) / gL, (gB[1] - gA[1]) / gL], gn = normaleLato(gA, gB, verso);
  const gw = PORTA.torreLarghezza, pw = PORTA.larghezza, SPOR = PORTA.sporgenza, prof = PORTA.torreProfondita;
  // Centro della porta: il punto del generatore, tenuto lontano dagli estremi del lato.
  const tP = clamp(((pu - gA[0]) * ge[0] + (pv - gA[1]) * ge[1]), Math.min(gL / 2, gw / 2 + 3), Math.max(gL / 2, gL - gw / 2 - 3));
  const gm = [gA[0] + ge[0] * tP, gA[1] + ge[1] * tP];
  const loc = (e, d) => [gm[0] + ge[0] * e + gn[0] * d, gm[1] + ge[1] * e + gn[1] * d];

  yield;
  // ─── Cinta, a gradoni sul pendio ───
  // Ogni lato della catena in tratti di ~TRATTO m: base sotto il terreno esterno, cima H sopra il terreno interno più
  // alto del tratto; scarpa all'esterno. n = normale esterna; il muro sta tra il bordo e SP verso l'interno.
  const merli = [];                               // { u, v, y, nu, nv }
  const stendardiL = [];                       // G3 passo 2 (rocca3d.js, creaStendardi)
  function lato(A0, B0, n) {
    const [nu, nv] = n;
    const len = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]);
    const k = Math.max(1, Math.round(len / TRATTO));
    let fuori = 0;                                 // scarpa oltre il filo, al terreno (fascia del piede)
    for (let j = 0; j < k; j++) {
      const a = [A0[0] + (B0[0] - A0[0]) * j / k, A0[1] + (B0[1] - A0[1]) * j / k];
      const b = [A0[0] + (B0[0] - A0[0]) * (j + 1) / k, A0[1] + (B0[1] - A0[1]) * (j + 1) / k];
      const dentroA = [a[0] - nu * (SP + 1), a[1] - nv * (SP + 1)], dentroB = [b[0] - nu * (SP + 1), b[1] - nv * (SP + 1)];
      const qDentro = Math.max(terreno(...dentroA), terreno(...dentroB), terreno((dentroA[0] + dentroB[0]) / 2, (dentroA[1] + dentroB[1]) / 2));
      const i0 = [a[0] - nu * SP, a[1] - nv * SP], i1 = [b[0] - nu * SP, b[1] - nv * SP];   // filo interno
      const base = minimoLungo(a, b, nu * 2, nv * 2) - 1;
      const cima = qDentro + H;
      // Il tratto si allunga di 0,05 m per lato: i gradoni non lasciano fessure.
      const l = Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]));
      const eu = (b[0] - a[0]) / l * 0.05, ev = (b[1] - a[1]) / l * 0.05;
      const P = [[i0[0] - eu, i0[1] - ev], [i1[0] + eu, i1[1] + ev], [b[0] + eu, b[1] + ev], [a[0] - eu, a[1] - ev]];
      parti.mattone.push(prisma(q4(P), q4(P), base, cima));
      const yS = Math.max(base + 0.5, qDentro + 1.5), off = (yS - base) * SCARPA;
      const Ps = [P[0], P[1], [P[2][0] + nu * off, P[2][1] + nv * off], [P[3][0] + nu * off, P[3][1] + nv * off]];
      parti.scuro.push(prisma(q4(Ps), q4(P), base, yS));
      const terra = Math.min(terreno(a[0] + nu, a[1] + nv), terreno(b[0] + nu, b[1] + nv));
      scatole.push(scatolaLato(a, b, n, -SP, Math.max(0.2, (yS - terra) * SCARPA)));
      fuori = Math.max(fuori, clamp((yS - terra) * SCARPA, 0, 2.5));
      // Vessilli (richiesta dell'utente, 05/12/2026): un drappo a metà di ogni lato lungo, sulla faccia esterna.
      if (len > 16 && j === Math.floor(k / 2) && cima - 0.6 - yS >= 3) {
        stendardiL.push({ tipo: 'drappo', u: (a[0] + b[0]) / 2 + nu * 0.08, v: (a[1] + b[1]) / 2 + nv * 0.08, y: cima - 0.3,
          nu, nv, alto: Math.min(4.5, cima - 0.6 - yS) });
      }
      const m = Math.max(1, Math.floor(l / 1.9));
      for (let i = 0; i < m; i++) {
        const t = (i + 0.5) / m;
        merli.push({ u: a[0] + (b[0] - a[0]) * t - nu * 0.3, v: a[1] + (b[1] - a[1]) * t - nv * 0.3, y: cima, nu, nv });
      }
    }
    return fuori;
  }
  const fuoriLato = [];
  for (let i = 0; i + 1 < nC; i++) {
    const a = BL[i], b = BL[i + 1], n = normaleLato(a, b, verso);
    if (i === latoPorta) fuoriLato[i] = Math.max(lato(a, loc(-gw / 2, 0), n), lato(loc(gw / 2, 0), b, n));
    else fuoriLato[i] = lato(a, b, n);
  }

  yield;
  // ─── Torri quadrate: sui vertici della catena (non quelli della rocca) e lungo i lati ogni ~passoTorri ───
  const lt = K.torre / 2;
  const posti = [];                                // { u, v, au, av }: centro e asse
  for (let i = 0; i + 1 < nC; i++) {
    const a = BL[i], b = BL[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const au = (b[0] - a[0]) / l, av = (b[1] - a[1]) / l;
    if (i > 0) {
      const n1 = normaleLato(BL[i - 1], a, verso), n2 = normaleLato(a, b, verso);
      const bu = n1[0] + n2[0], bv = n1[1] + n2[1], bl = Math.hypot(bu, bv) || 1;
      posti.push({ u: a[0], v: a[1], au: bv / bl, av: -bu / bl });
    }
    const nt = Math.floor(l / K.passoTorri);
    for (let k = 1; k <= nt; k++) posti.push({ u: a[0] + (b[0] - a[0]) * k / (nt + 1), v: a[1] + (b[1] - a[1]) * k / (nt + 1), au, av });
  }
  let torri = 0;
  const torriFatte = [];
  for (const t of posti) {
    if (Math.hypot(t.u - gm[0], t.v - gm[1]) < gw / 2 + lt + 2) continue;          // non addosso alla porta
    torriFatte.push([t.u, t.v]);
    const { u, v, au, av } = t;
    const sq = (h) => [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => [u + au * a - av * b, v + av * a + au * b]);
    let qMin = Infinity, qD = -Infinity;
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const h = terreno(u + a * (lt + 1), v + b * (lt + 1));
      qMin = Math.min(qMin, h); qD = Math.max(qD, h);
    }
    const base = qMin - 1, cima = qD + H + 2.5, e = 0.35;
    if (torriFatte.length % 2 === 1) stendardiL.push({ tipo: 'asta', u, v, y: cima - 1.2, su: 'torre' });   // una torre sì e una no
    parti.mattone.push(prisma(q4(sq(lt)), q4(sq(lt)), base, cima));
    parti.mattone.push(prisma(q4(sq(lt + e)), q4(sq(lt + e)), cima - 1.2, cima));    // parapetto sporgente
    scatole.push({ cu: u, cv: v, au, av, hl: lt + e, hw: lt + e });
    for (const [n0, n1] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nu = au * n0 - av * n1, nv = av * n0 + au * n1, tu = -nv, tv = nu;
      for (const o of [-lt + 0.7, 0, lt - 0.7]) {
        merli.push({ u: u + nu * (lt + e - 0.3) + tu * o, v: v + nv * (lt + e - 0.3) + tv * o, y: cima, nu, nv });
      }
    }
    torri++;
  }

  yield;
  // ─── Torre-porta del borgo: il passaggio segue il terreno ───
  let gMin = Infinity, gMax = -Infinity;
  for (let d = SPOR - prof + 1; d <= SPOR + 1e-6; d += 0.5) {
    const h = terreno(...loc(0, d));
    gMin = Math.min(gMin, h); gMax = Math.max(gMax, h);
  }
  {
    const base = Math.min(minimoLungo(loc(-gw / 2, SPOR), loc(gw / 2, SPOR), gn[0] * 2, gn[1] * 2), gMin) - 1.5;
    const imposta = gMax + PORTA.imposta;
    const tp = { m: gm, e: ge, n: gn, gw, pw, sporgenza: SPOR, profondita: prof, base,
      cima: gMax + H + PORTA.sopraMura, soglia: gMin - 0.6, imposta };
    parti.mattone.push(geoTorrePorta(tp, X, Z));
    parti.pietra.push(...geoGhiera(tp, X, Z));
    const dIn = SPOR - prof;                              // faccia interna
    for (const s of [-1, 1]) {                            // battenti aperti, contro la faccia interna
      const a = loc(s * pw / 2, dIn), b = loc(s * pw, dIn);
      const fb = [a, b, [b[0] - gn[0] * 0.14, b[1] - gn[1] * 0.14], [a[0] - gn[0] * 0.14, a[1] - gn[1] * 0.14]];
      parti.legno.push(prisma(q4(fb), q4(fb), gMin - 0.3, imposta + 0.6));
      const c0 = s * (pw / 2 + gw / 2) / 2, cd = (SPOR + dIn) / 2;
      scatole.push({ cu: gm[0] + ge[0] * c0 + gn[0] * cd, cv: gm[1] + ge[1] * c0 + gn[1] * cd, au: ge[0], av: ge[1],
        hl: (gw / 2 - pw / 2) / 2, hw: prof / 2 + 0.15 });
    }
    const cima = gMax + H + PORTA.sopraMura;
    // G3 passo 2: drappo della casata sopra l'arco, sulla faccia esterna.
    // Due aste fuori dalla porta, ai lati della rampa (richiesta dell'utente, 05/12/2026: vessilli anche fuori le mura).
    for (const sgn of [-1, 1]) {
      const [u, v] = loc(sgn * (gw / 2 + 2.6), SPOR + 2.2);
      stendardiL.push({ tipo: 'asta', u, v, y: terreno(u, v) - 0.2 });
    }
    stendardiL.push({ tipo: 'drappo', u: gm[0] + gn[0] * (SPOR + 0.06), v: gm[1] + gn[1] * (SPOR + 0.06), y: cima - 0.5,
      nu: gn[0], nv: gn[1], alto: cima - 0.5 - (imposta + pw / 2 + 0.5) });
    for (let k = 0; k < 4; k++) {
      const o = -gw / 2 + 0.6 + (gw - 1.2) * k / 3, [a1, b1] = loc(o, SPOR - 0.3), [a2, b2] = loc(o, dIn + 0.3);
      merli.push({ u: a1, v: b1, y: cima, nu: gn[0], nv: gn[1] });
      merli.push({ u: a2, v: b2, y: cima, nu: -gn[0], nv: -gn[1] });
    }
  }

  yield;
  // ─── Rampa fuori dalla porta: dal passaggio al terreno (il terrapieno a 25° scende sotto) ───
  const qSoglia = terreno(...loc(0, SPOR));
  let lungaPorta = RAMPA_PORTA.minima;
  {
    let migliore = Infinity;
    for (let l = RAMPA_PORTA.minima; l <= RAMPA_PORTA.massima; l += 0.5) {
      const g = Math.abs(qSoglia - terreno(...loc(0, SPOR + l))) / l;
      if (g < migliore) { migliore = g; lungaPorta = l; }
      if (g <= RAMPA_PORTA.pendenza) break;
    }
  }
  const quotaRampaPorta = (d, e) => qSoglia + (terreno(...loc(e, SPOR + lungaPorta)) - qSoglia) * clamp((d - SPOR) / lungaPorta, 0, 1);
  // La rampa serve solo dove il terreno davanti alla porta scende sotto la soglia: se gli resta vicino (entro
  // RAMPA_PORTA.sopra m) non c'è (prima i fianchi uscivano comunque, come due panche di pietra ai lati della strada).
  let rampaVera = false;
  {
    const w = RAMPA_PORTA.larghezza / 2, n = Math.max(2, Math.ceil(lungaPorta / 1.5));
    // Un tratto di rampa ha i fianchi su entrambi i lati se da una parte il terreno scende sotto (mai uno solo).
    // Conta il terreno sotto la rampa, non quello accanto (la strada che arriva rialzata ha le sue scarpe di terra).
    const sopraTratto = (da, db) => Math.max(...[-1, 0, 1].flatMap((se) => [
      quotaRampaPorta(da, se * w) - terreno(...loc(se * w, da)), quotaRampaPorta(db, se * w) - terreno(...loc(se * w, db))]));
    const alti = [];
    for (let i = 0; i < n; i++) alti.push(sopraTratto(SPOR + lungaPorta * i / n, SPOR + lungaPorta * (i + 1) / n) >= RAMPA_PORTA.sopra);
    rampaVera = alti.some(Boolean) && !luogo.porta?.rampaMuro;   // con la rampa lungo il muro niente rampa dritta
    for (let i = 0; i < n && rampaVera; i++) {
      // Piano della rampa: un corpo pieno in pietra fino sotto il terreno, la cima in pendenza.
      const da = SPOR + lungaPorta * i / n, db = SPOR + lungaPorta * (i + 1) / n;
      const pl = [loc(-w, da), loc(w, da), loc(w, db), loc(-w, db)];
      const ya = quotaRampaPorta(da, 0), yb2 = quotaRampaPorta(db, 0);
      const yB = Math.min(...pl.map(([u, v]) => terreno(u, v))) - 0.4;
      parti.pietra.push(prisma(q4(pl), q4(pl), Math.min(yB, ya - 0.3, yb2 - 0.3), [ya, ya, yb2, yb2]));
      if (!alti[i]) continue;
      for (const se of [-1, 1]) {                         // fianchi in muratura fino sotto il terreno
        const e0 = se * w, e1 = se * (w + 0.5);
        // Cima in pendenza con la rampa (niente gradini).
        const ya = quotaRampaPorta(da, e0) + 0.3, yb = quotaRampaPorta(db, e0) + 0.3;
        const yBase = Math.min(terreno(...loc(e0, da)), terreno(...loc(e0, db)), terreno(...loc(e1, da)), terreno(...loc(e1, db))) - 0.5;
        const pp = [loc(e0, da), loc(e1, da), loc(e1, db), loc(e0, db)];
        parti.pietra.push(prisma(q4(pp), q4(pp), yBase, [ya, ya, yb, yb]));
      }
    }
  }

  // ─── Rampa d'accesso lungo il muro (luoghi.js, piani di tipo 'rampa'): pianerottolo, tratti, tornante ───
  // Il terreno la segue già (è un piano del terrapieno); qui il lastricato, i parapetti sul lato esterno e il suolo.
  const rampeMuro = [];                            // { tipo, c, au, av, A, B, q0, q1 } locali
  let quotaRampaMuro = null;                       // (pezzo, a) → quota del lastricato (sotto, quotaIn)
  const TOLL = 0.2;                                // m: margine dei pezzi come suolo (il lato esterno dei tratti: 0,6)
  /** Poligono convesso tagliato dove f ≤ 0 (Sutherland–Hodgman su una retta). */
  const taglia = (poly, f) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length], fa = f(A), fb = f(B);
      if (fa >= 0) out.push(A);
      if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
    }
    return out;
  };
  const accesso = [];                              // dall'arrivo alla porta (locali): per le prove e la vista
  if (luogo.porta?.rampaMuro) {
    const lux = luogo.verso.x, luz = luogo.verso.z;
    for (const p of luogo.piani) {
      if (p.tipo !== 'rampa') continue;
      if (p.nastro) {
        // Nastro continuo (luoghi.js): un pezzo per metro dell'asse, in pendenza da capo a capo, e i due fianchi raccordati
        // a ogni giunto sulla bisettrice (lastricato e parapetti senza fessure né salti nella curva).
        const L = localeDelLuogo(luogo, p.nastro.map(([x, z]) => [x, z])), Q = p.nastro.map((n) => n[2]), B = p.lastricato;
        const fianchi = L.map((P, i) => {
          const A0 = L[Math.max(i - 1, 0)], A1 = L[Math.min(i + 1, L.length - 1)];
          const t0 = [P[0] - A0[0], P[1] - A0[1]], t1 = [A1[0] - P[0], A1[1] - P[1]];
          const n0 = Math.hypot(...t0) || 1, n1 = Math.hypot(...t1) || 1;
          const tu = (i > 0 ? t0[0] / n0 : 0) + (i < L.length - 1 ? t1[0] / n1 : 0), tv = (i > 0 ? t0[1] / n0 : 0) + (i < L.length - 1 ? t1[1] / n1 : 0);
          const nt = Math.hypot(tu, tv) || 1, cosm = i > 0 && i < L.length - 1 ? Math.max(0.5, (t0[0] * t1[0] + t1[1] * t0[1]) / (n0 * n1) * 0.5 + 0.5) : 1;
          const k = 1 / Math.sqrt(cosm);                // miter: la larghezza resta B anche nel giunto
          return [-tv / nt * k, tu / nt * k];          // normale a sinistra, già allungata
        });
        const nastro = { P: L, Q, N: fianchi, B };
        for (let i = 0; i + 1 < L.length; i++) {
          const [u0, v0] = L[i], [u1, v1] = L[i + 1], l = Math.hypot(u1 - u0, v1 - v0) || 1;
          rampeMuro.push({ parte: 'nastro', nastro, i, c: [(u0 + u1) / 2, (v0 + v1) / 2], au: (u1 - u0) / l, av: (v1 - v0) / l,
            A: l / 2, B, q0: Q[i], q1: Q[i + 1] });
        }
        continue;
      }
      const [c] = localeDelLuogo(luogo, [[p.cx, p.cz]]);
      const au = p.ux * lux + p.uz * luz, av = -p.ux * luz + p.uz * lux;
      const q0 = p.griglia ? p.griglia.h[0] : p.q, q1 = p.griglia ? p.griglia.h[1] : p.q;
      rampeMuro.push({ parte: p.parte, c, au, av, A: p.a, B: p.parte === 'tratto' ? p.b - 0.5 : p.b, q0, q1 });
    }
    const tratti = rampeMuro.filter((r) => r.parte === 'tratto');
    if (tratti.length) tratti.reduce((m2, r) => (r.q1 < m2.q1 ? r : m2)).ultimo = true;
    const punto = (r, a, b) => [r.c[0] + r.au * a - r.av * b, r.c[1] + r.av * a + r.au * b];
    // Quota di un pezzo: i tratti in pendenza da capo a capo, pianerottolo e ripiani d'angolo piani. I tratti partono
    // dentro i pezzi piani (fino a metà del ripiano d'angolo): come suolo vale il tratto dove c'è, i pezzi piani solo
    // fuori, e le lastre piane si disegnano ritagliate attorno ai tratti. Prima valeva il primo pezzo trovato, quasi
    // sempre il pianerottolo o il ripiano piano sopra il tratto già in discesa: gradino di ~22 cm su tutte le rampe e
    // lastricato fino a 58 cm sopra il suolo calpestabile (segnalato dall'utente: «scalini quasi inesistenti, nel
    // borgo devono entrare carri e cavalli», «il cavaliere ci affonda con i piedi»).
    const quotaIn = (r, a) => r.parte !== 'tratto' && r.parte !== 'nastro' ? r.q0 : r.q0 + (r.q1 - r.q0) * clamp((a + r.A) / (2 * r.A), 0, 1);
    quotaRampaMuro = quotaIn;
    const parapetto = (r, a0, b0, a1, b1) => {
      const P0 = punto(r, a0, b0), P1 = punto(r, a1, b1), l = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
      if (l < 0.3) return;
      const tu = (P1[0] - P0[0]) / l, tv = (P1[1] - P0[1]) / l, h = 0.22;
      const pp = [[P0[0] - tv * h, P0[1] + tu * h], [P1[0] - tv * h, P1[1] + tu * h], [P1[0] + tv * h, P1[1] - tu * h], [P0[0] + tv * h, P0[1] - tu * h]];
      const y0 = quotaIn(r, a0), y1 = quotaIn(r, a1);
      const yb = Math.min(terreno(...P0), terreno(...P1), y0, y1) - 0.6;
      parti.pietra.push(prisma(q4(pp), q4(pp), yb, [y0 + 0.95, y1 + 0.95, y1 + 0.95, y0 + 0.95]));
      scatole.push({ cu: (P0[0] + P1[0]) / 2, cv: (P0[1] + P1[1]) / 2, au: tu, av: tv, hl: l / 2, hw: h + 0.05 });
    };
    // Dentro il pianerottolo, che ha i suoi parapetti, quello del tratto no
    // (due muretti paralleli a mezzo metro).
    const piatti = rampeMuro.filter((r) => r.parte === 'pianerottolo');
    const dentroPiatto = ([u, v]) => piatti.some((f) => {
      const du = u - f.c[0], dv = v - f.c[1];
      return Math.abs(du * f.au + dv * f.av) <= f.A && Math.abs(-du * f.av + dv * f.au) <= f.B + 0.3;
    });
    // Nastro: lastricato a strisce trasversali tra i fianchi raccordati e parapetti continui a filo del lastricato.
    for (const ns of new Set(rampeMuro.filter((r) => r.parte === 'nastro').map((r) => r.nastro))) {
      const { P, Q, N, B } = ns, n = P.length;
      const fianco = (i, b) => [P[i][0] + N[i][0] * b, P[i][1] + N[i][1] * b];
      for (let i = 0; i + 1 < n; i++) {
        const cc = [fianco(i, -B), fianco(i + 1, -B), fianco(i + 1, B), fianco(i, B)];
        const yb = Math.min(Q[i], Q[i + 1], ...cc.map((p) => terreno(...p))) - 0.6;
        // Facce trasversali solo ai due capi (dentro il nastro sarebbero righe tra una striscia e l'altra).
        const salta = [...(i + 1 < n - 1 ? [3] : []), ...(i > 0 ? [5] : [])];
        parti.pietra.push(prisma(q4(cc), q4(cc), yb, [Q[i] + 0.06, Q[i + 1] + 0.06, Q[i + 1] + 0.06, Q[i] + 0.06], salta));
      }
      // Parapetti: pezzi di ~2 m (tre punti dell'asse), stessi giunti del lastricato; spessore 0,44 m attorno a B + 0,25.
      const h = 0.22, passo = 2;
      for (const lato of [-1, 1]) for (let i = 0; i + 1 < n; i += passo) {
        const j = Math.min(i + passo, n - 1), b = lato * (B + 0.25);
        const pp = [];
        for (let k = i; k <= j; k++) pp.push(k);
        for (let k = 0; k + 1 < pp.length; k++) {
          const a = pp[k], c = pp[k + 1];
          const qd = [fianco(a, b - h), fianco(c, b - h), fianco(c, b + h), fianco(a, b + h)];
          const yb = Math.min(Q[a], Q[c], terreno(...fianco(a, b)), terreno(...fianco(c, b))) - 0.6;
          const salta = [...(c < n - 1 ? [3] : []), ...(a > 0 ? [5] : [])];
          parti.pietra.push(prisma(q4(qd), q4(qd), yb, [Q[a] + 0.95, Q[c] + 0.95, Q[c] + 0.95, Q[a] + 0.95], salta));
        }
        const P0 = fianco(i, b), P1 = fianco(j, b), l = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
        scatole.push({ cu: (P0[0] + P1[0]) / 2, cv: (P0[1] + P1[1]) / 2, au: (P1[0] - P0[0]) / l, av: (P1[1] - P0[1]) / l, hl: l / 2 + 0.1, hw: h + 0.05 });
      }
    }
    for (const r of rampeMuro) {
      if (r.parte === 'nastro') continue;
      // Lastricato: lastre su tutto il rettangolo, alla quota della rampa (il terrapieno sta subito sotto).
      const yb = Math.min(r.q0, r.q1) - 0.6;
      const cc = [punto(r, -r.A, -r.B), punto(r, r.A, -r.B), punto(r, r.A, r.B), punto(r, -r.A, r.B)];
      if (r.parte === 'tratto') parti.pietra.push(prisma(q4(cc), q4(cc), yb, [r.q0 + 0.06, r.q1 + 0.06, r.q1 + 0.06, r.q0 + 0.06]));
      else {
        // Lastra piana meno i tratti (pezzi convessi, a ventaglio in quadrilateri).
        let pezzi = [cc];
        for (const t of tratti) {
          const fuori = [];
          for (const poly of pezzi) {
            let resto = poly;
            for (const [su, sv, lim] of [[t.au, t.av, t.A + TOLL], [-t.au, -t.av, t.A + TOLL], [-t.av, t.au, t.B + TOLL], [t.av, -t.au, t.B + TOLL]]) {
              // f > 0 fuori dal tratto oltre questo lato
              const f = ([u, v]) => (u - t.c[0]) * su + (v - t.c[1]) * sv - lim;
              const out = taglia(resto, f);
              if (out.length >= 3) fuori.push(out);
              resto = taglia(resto, (p) => -f(p));
              if (resto.length < 3) break;
            }
          }
          pezzi = fuori;
        }
        for (const poly of pezzi) for (let k = 1; k < poly.length - 1; k++) {
          const qd = [poly[0], poly[k], poly[k + 1], poly[k + 1]];
          parti.pietra.push(prisma(q4(qd), q4(qd), yb, r.q0 + 0.06));
        }
      }
      if (r.parte === 'tratto') {
        // Parapetti sui due fianchi per tutta la rampa (richiesta dell'utente: prima solo sul lato lontano dal muro, come
        // per la vecchia rampa lungo le mura; la rampa in asse con la porta, #316, ha il vuoto da entrambe le parti).
        for (const lato of [-1, 1]) {
          const b = lato * (r.B + 0.25);
          let a0 = null;
          for (let a = -r.A; a <= r.A + 1e-6; a += 0.25) {
            const fuori = !dentroPiatto(punto(r, a, b));
            if (fuori && a0 === null) a0 = a;
            if ((!fuori || a + 0.25 > r.A + 1e-6) && a0 !== null) { parapetto(r, a0, b, fuori ? r.A : a - 0.25, b); a0 = null; }
          }
        }
      } else if (r.parte === 'pianerottolo') {
        // La rampa prosegue in asse dal lato lontano dalla porta: parapetti sui due fianchi.
        for (const lato of [-1, 1]) parapetto(r, -r.A + 1.2, lato * (r.B + 0.25), r.A, lato * (r.B + 0.25));
      }
      // Ripiano d'angolo (r.parte === 'angolo'): solo il lastricato, raccorda due tratti allo spigolo della cinta.
    }
    // Percorso d'accesso: dall'arrivo (6 m oltre) a ritroso lungo la rampa fino al pianerottolo.
    const RMW = luogo.porta.rampaMuro, ar = RMW.arrivo, [arU, arV] = localeDelLuogo(luogo, [[ar.x, ar.z]])[0];
    const dau = ar.nx * lux + ar.nz * luz, dav = -ar.nx * luz + ar.nz * lux;
    accesso.push([arU + dau * 6, arV + dav * 6]);
    accesso.push(...localeDelLuogo(luogo, RMW.percorso.slice().reverse()));
    const pian = rampeMuro.find((r) => r.parte === 'pianerottolo');
    if (pian) accesso.push(pian.c);
  }

  yield;
  // ─── Strade interne ───
  // Polilinee in (u, v). Via principale: dalla porta (fuori, sulla rampa) al piede della rampa della rocca; se il
  // pendio supera STRADE.pendenzaVia sale a tornanti. Via lungo le mura: anello a `rientro` m dalla cinta (lascia posto
  // alle case addossate alle mura). Vicoli: di traverso alla via, da un lato all'altro dell'anello. Curve morbide e un
  // leggero serpeggiare: niente righe a squadra.
  const rientro = STRADE.mura.rientro;
  const NB = BL.length;
  // Contorno rientrato: ogni vertice spostato verso l'interno lungo la bisettrice (spigolo vivo, al più 2,5 × rientro).
  const BI = BL.map((p, i) => {
    const n1 = normaleLato(BL[(i + NB - 1) % NB], p, verso), n2 = normaleLato(p, BL[(i + 1) % NB], verso);
    const su = n1[0] + n2[0], sv = n1[1] + n2[1], c = Math.hypot(su, sv) / 2;
    const k = Math.min(rientro / Math.max(c, 0.4), 2.5 * rientro) / (2 * Math.max(c, 1e-3));
    return [p[0] - su * k, p[1] - sv * k];
  });
  const serpeggia = (p, ampiezza, onda, sfasa) => {
    let s = 0;
    return p.map((q, i) => {
      if (i > 0) s += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]);
      if (i === 0 || i === p.length - 1) return q;
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
      const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nu = -(b[1] - a[1]) / tl, nv = (b[0] - a[0]) / tl;
      const o = ampiezza * (Math.sin(s / onda + sfasa) * 0.7 + Math.sin(s / (onda * 0.43) + sfasa * 2.3) * 0.3);
      return [q[0] + nu * o, q[1] + nv * o];
    });
  };
  /** Quanto si può andare da `c` lungo ±p restando dentro il contorno rientrato. */
  const estensione = (c, p, s) => {
    let d = 0;
    while (d < 400 && dentroPoligono(BI, c[0] + p[0] * s * (d + 1), c[1] + p[1] * s * (d + 1))) d += 1;
    return d;
  };
  const strade = [];                               // { punti: [[u, v]...], tipo }
  {
    // Tratto dritto attraverso la porta e per qualche metro dopo: Chaikin smussa gli angoli, e con un solo punto subito
    // dentro l'arco la via curvava già nel passaggio (chi la seguiva strisciava contro il fianco della torre-porta).
    // Il selciato finisce sulla soglia esterna (d = SPOR): lì comincia la strada di fuori (strade.js, stradeBlocco). Prima
    // usciva fino a 6 m oltre la porta e si sovrapponeva alla strada (segnalato dall'utente: chiazze davanti alla porta).
    const G0 = loc(0, SPOR), Gm = loc(0, SPOR - prof / 2), G1 = loc(0, SPOR - prof - 3);
    const G2 = loc(0, SPOR - prof - 8);
    // Arrivo al piede della rampa della rocca da davanti, nel suo verso (di fianco si urterebbe pianerottolo e parapetti).
    // Prima un punto più lontano dal muro della rocca: la via non taglia sopra la rampa che corre lungo il muro.
    const piede = rocca.piede, rd = rocca.rampa?.dir ?? [0, 0], rn = rocca.porta ? [rocca.porta.nu, rocca.porta.nv] : [0, 0];
    let E = [piede[0] + rd[0] * 6, piede[1] + rd[1] * 6];
    if (!dentroPoligono(BL, E[0], E[1])) E = piede;
    const Efuori = [E[0] + rn[0] * 10, E[1] + rn[1] * 10];
    const avvio = dentroPoligono(BI, Efuori[0], Efuori[1]) ? [Efuori] : [];
    const lungo = Math.hypot(E[0] - G1[0], E[1] - G1[1]) || 1;
    const d = [(E[0] - G1[0]) / lungo, (E[1] - G1[1]) / lungo], p = [-d[1], d[0]];
    const salto = Math.abs(terreno(...G1) - terreno(...E));
    let pts;
    if (salto / lungo <= STRADE.pendenzaVia) {
      pts = [G0, Gm, G1, G2, [(G1[0] + E[0]) / 2, (G1[1] + E[1]) / 2], ...avvio, E, piede];
    } else {
      // Tornanti: n tratti da un lato all'altro, quanto lo consente il contorno, abbastanza lunghi per la pendenza.
      const serve = salto / STRADE.pendenzaVia;
      let n = 2, zig = [];
      for (; n <= 8; n++) {
        zig = [];
        let tot = 0, prec = G1;
        for (let k = 0; k < n; k++) {
          const c = [G1[0] + d[0] * lungo * (k + 0.5) / n, G1[1] + d[1] * lungo * (k + 0.5) / n];
          const s = k % 2 ? -1 : 1, A = estensione(c, p, s) * 0.8;
          const q = [c[0] + p[0] * s * A, c[1] + p[1] * s * A];
          zig.push(q);
          tot += Math.hypot(q[0] - prec[0], q[1] - prec[1]);
          prec = q;
        }
        tot += Math.hypot(E[0] - prec[0], E[1] - prec[1]);
        if (tot >= serve) break;
      }
      pts = [G0, Gm, G1, G2, ...zig, ...avvio, E, piede];
    }
    strade.push({ tipo: 'via', punti: serpeggia(ricampiona(chaikin(pts, 3), STRADE.passo), 0.7, 9, fase) });
    // Anello lungo le mura (chiuso), angoli arrotondati: lati suddivisi ogni 4 m prima di arrotondare, così Chaikin
    // smussa solo gli angoli. Si parte e si chiude a metà di un lato (l'estremo fermo di Chaikin non fa spigolo).
    const k0 = Math.max(0, Math.floor(nC / 2) - 1);
    const mezzo = [(BI[k0][0] + BI[k0 + 1][0]) / 2, (BI[k0][1] + BI[k0 + 1][1]) / 2];
    const giro = [mezzo];
    for (let k = 1; k <= NB; k++) giro.push(BI[(k0 + k) % NB]);
    giro.push(mezzo);
    strade.push({ tipo: 'mura', punti: serpeggia(ricampiona(chaikin(ricampiona(giro, 4), 2), STRADE.passo), 0.8, 11, fase + 1) });
    // Vicoli di traverso alla via, da un lato all'altro dell'anello.
    for (let k = 1; k <= K.vicoli; k++) {
      const c = [E[0] + (G1[0] - E[0]) * k / (K.vicoli + 1), E[1] + (G1[1] - E[1]) * k / (K.vicoli + 1)];
      if (!dentroPoligono(BI, c[0], c[1])) continue;
      const s0 = estensione(c, p, -1), s1 = estensione(c, p, 1);
      if (s0 + s1 < 16) continue;
      const w = Math.sin(fase + k) * 4;
      const pv = [[c[0] - p[0] * s0, c[1] - p[1] * s0], [c[0] - p[0] * s0 * 0.35 + d[0] * w, c[1] - p[1] * s0 * 0.35 + d[1] * w],
        [c[0] + p[0] * s1 * 0.4 - d[0] * w, c[1] + p[1] * s1 * 0.4 - d[1] * w], [c[0] + p[0] * s1, c[1] + p[1] * s1]];
      strade.push({ tipo: 'vicolo', punti: serpeggia(ricampiona(chaikin(pv, 3), STRADE.passo), 0.6, 7, fase + k * 2) });
    }
  }
  // Nastri di ciottolato: 5 vertici per sezione (bordi un po' irregolari), 1–2 cm sopra il suolo su cui si cammina: il
  // terreno o, sotto la porta e sulle rampe, il pavimento di quotaSuolo (lo stesso che il cavaliere usa per i piedi).
  let triStrade = 0;
  const suoloCammino = (x, z) => quotaSuolo(x, z) ?? suolo.getHeight(x, z);
  const faiStrade = (piazza) => {
    const pos = [], uv = [], idx = [];
    for (const s of strade) {
      const S = STRADE[s.tipo], P = s.punti, base = pos.length / 3;
      let lung = 0;
      for (let i = 0; i < P.length; i++) {
        if (i > 0) lung += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
        const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nu = -(b[1] - a[1]) / tl, nv = (b[0] - a[0]) / tl;
        for (let j = 0; j < 5; j++) {
          const t = j / 4 - 0.5;
          const bordo = (j === 0 || j === 4) ? 1 + 0.18 * Math.sin(lung * 0.9 + j * 2.1 + fase) * Math.sin(lung * 0.37 + fase) : 1;
          const u = P[i][0] + nu * t * S.larghezza * bordo, v = P[i][1] + nv * t * S.larghezza * bordo;
          pos.push(X(u, v), suoloCammino(X(u, v), Z(u, v)) + S.sopra, Z(u, v));
          uv.push(t * S.larghezza / STRADE.tessera, lung / STRADE.tessera);
        }
      }
      for (let i = 0; i + 1 < P.length; i++) {
        for (let j = 0; j < 4; j++) {
          const a = base + i * 5 + j, b = a + 1, c = a + 5, d = c + 1;
          idx.push(a, c, b, b, c, d);
          triStrade += 2;
        }
      }
    }
    // Piazza lastricata: disco dal bordo un po' irregolare, a anelli (segue il pendio), 5 mm sopra la via.
    if (piazza) {
      const N = 36, anelli = [0.3, 0.6, 0.82, 1], base = pos.length / 3;
      const raggio = (th) => (piazza.r + 1.2) * (1 + 0.05 * Math.sin(3 * th + fase) + 0.03 * Math.sin(7 * th + 2 * fase));
      const metti = (u, v) => { pos.push(X(u, v), suoloCammino(X(u, v), Z(u, v)) + 0.025, Z(u, v)); uv.push(u / STRADE.tessera, v / STRADE.tessera); };
      metti(piazza.c[0], piazza.c[1]);
      for (const a of anelli) for (let k = 0; k < N; k++) {
        const th = k / N * Math.PI * 2, R = raggio(th) * a;
        metti(piazza.c[0] + Math.cos(th) * R, piazza.c[1] + Math.sin(th) * R);
      }
      for (let k = 0; k < N; k++) { idx.push(base, base + 1 + k, base + 1 + (k + 1) % N); triStrade++; }
      for (let r = 0; r + 1 < anelli.length; r++) for (let k = 0; k < N; k++) {
        const a = base + 1 + r * N + k, b = base + 1 + r * N + (k + 1) % N, c = a + N, d = b + N;
        idx.push(a, c, b, b, c, d); triStrade += 2;
      }
    }
    appoggiaSulTerreno(pos, idx, suoloCammino);
    // Ogni triangolo con la faccia in su (nastri e piazza sono girati in versi diversi secondo gli assi locali).
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ny = (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]);
      if (ny < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // Le normali devono guardare in su (l'ordine dei vertici dipende dal verso degli assi locali).
    const nrm = geo.attributes.normal;
    let giu = 0;
    for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) giu++;
    if (giu > nrm.count / 2) {
      for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      geo.setIndex(idx);
      geo.computeVertexNormals();
    }
    geo.computeBoundingSphere();
    return geo;
  };

  yield;
  // ─── Edifici e case (passo 5) ───
  // Lotti rettangolari lungo le strade (facciata sulla via, colmo parallelo), anche col retro contro le mura nella
  // fascia lasciata dall'anello. Prima gli edifici nominati lungo la via principale dalla porta, poi la piazza, poi
  // le case finché c'è posto. Un lotto è libero se sta nel borgo, fuori dalle strade, dalle torri, dalla porta, dalla
  // rampa della rocca, dalla piazza e dagli altri lotti.
  const kit = creaKit({ X, Z, ux, uz, terreno, luogo, seme: (Math.floor(luogo.x) * 73856093) ^ (Math.floor(luogo.z) * 19349663), nome: 'borgo-edifici', clima });
  // Torce ai lati della porta del borgo (passo 7), sulla faccia esterna; una sola sorgente di luce tra le due.
  {
    const yT = terreno(...loc(0, SPOR)) + 2.7;
    for (const lato of [-1, 1]) {
      const [tu, tv] = loc(lato * (pw / 2 + 1.15), SPOR);
      kit.torcia(tu, tv, yT, gn[0], gn[1], lato < 0 ? undefined : null);
    }
  }
  yield;
  const lotti = [];
  // Indice a celle di lotti e volumi del kit (kit.piante): libero() li interroga migliaia di volte, scorrerli tutti
  // rendeva la posa del borgo di una città quattro volte più lenta.
  const CI = 8, celle = new Map();
  let giro = 0, nLotti = 0, nPiante = 0;
  const metti = (R, cosa) => {
    const r = Math.abs(R.a) + Math.abs(R.b);
    for (let i = Math.floor((R.c[0] - r) / CI); i <= Math.floor((R.c[0] + r) / CI); i++)
      for (let j = Math.floor((R.c[1] - r) / CI); j <= Math.floor((R.c[1] + r) / CI); j++) {
        const k = i * 100003 + j;
        let L = celle.get(k);
        if (!L) celle.set(k, L = []);
        L.push({ R, cosa });
      }
  };
  /** Lotti (cosa 0) e volumi del kit (cosa 1) che possono toccare R entro m metri. */
  const vicini = (R, m) => {
    while (nLotti < lotti.length) metti(lotti[nLotti++], 0);
    while (nPiante < kit.piante.length) metti(kit.piante[nPiante++], 1);
    const r = Math.abs(R.a) + Math.abs(R.b) + Math.max(0, m), out = [];
    giro++;
    for (let i = Math.floor((R.c[0] - r) / CI); i <= Math.floor((R.c[0] + r) / CI); i++)
      for (let j = Math.floor((R.c[1] - r) / CI); j <= Math.floor((R.c[1] + r) / CI); j++) {
        for (const e of celle.get(i * 100003 + j) ?? []) if (e.giro !== giro) { e.giro = giro; out.push(e); }
      }
    return out;
  };
  const tocca = (R, m, filtro = () => true) => vicini(R, m).some((e) => filtro(e) && siToccano(e.R, R, m));
  const segmenti = [], CS = 8, gSeg = new Map();
  for (const st of strade) {
    const w = STRADE[st.tipo].larghezza / 2 + 0.3;
    for (let i = 0; i + 1 < st.punti.length; i++) {
      const a = st.punti[i], b = st.punti[i + 1], k = segmenti.length;
      segmenti.push([a, b, w]);
      for (let gu = Math.floor((Math.min(a[0], b[0]) - 3) / CS); gu <= Math.floor((Math.max(a[0], b[0]) + 3) / CS); gu++) {
        for (let gv = Math.floor((Math.min(a[1], b[1]) - 3) / CS); gv <= Math.floor((Math.max(a[1], b[1]) + 3) / CS); gv++) {
          const key = gu * 100003 + gv;
          if (!gSeg.has(key)) gSeg.set(key, []);
          gSeg.get(key).push(k);
        }
      }
    }
  }
  const suStrada = (u, v, margine = 0.4) => {
    const L = gSeg.get(Math.floor(u / CS) * 100003 + Math.floor(v / CS));
    if (!L) return false;
    for (const k of L) {
      const [a, b, w] = segmenti[k], du = b[0] - a[0], dv = b[1] - a[1], l2 = du * du + dv * dv;
      const t = l2 > 0 ? clamp(((u - a[0]) * du + (v - a[1]) * dv) / l2, 0, 1) : 0;
      if (Math.hypot(u - a[0] - du * t, v - a[1] - dv * t) < w + margine) return true;
    }
    return false;
  };
  const rp = rocca.porta, rr = rocca.rampa;
  const pianerottolo = rp ? [rp.u + rp.nu * (rp.sporgenza + 4), rp.v + rp.nv * (rp.sporgenza + 4)] : null;
  let piazza = null;
  // Niente case dentro la rocca né rasenti alla sua cinta (segnalazione dell'utente, 07/12/2026: case del borgo dentro
  // la rocca, sotto il piano del cortile, con la porta a metà): prima contavano solo i vertici, cioè le torri.
  const RP = rocca.poligono, RSP = (rocca.ostacoli?.spessore ?? 2) + 2;
  const fuoriRocca = (u, v) => !dentroPoligono(RP, u, v) && distanzaContorno(RP, u, v) > RSP;
  const lontanoDa = (u, v) => {
    if (!fuoriRocca(u, v)) return false;
    if (Math.hypot(u - gm[0], v - gm[1]) < prof + 5) return false;
    for (const [tu, tv] of rocca.poligono) if (Math.hypot(u - tu, v - tv) < (rocca.torre ?? 3.6) + 3) return false;
    for (const [tu, tv] of torriFatte) if (Math.hypot(u - tu, v - tv) < lt + 1.5) return false;
    if (pianerottolo && Math.hypot(u - pianerottolo[0], v - pianerottolo[1]) < 7) return false;
    if (rr) {
      const a = rr.inizio, b = [rocca.piede[0], rocca.piede[1]], du = b[0] - a[0], dv = b[1] - a[1], l2 = du * du + dv * dv;
      const t = l2 > 0 ? clamp(((u - a[0]) * du + (v - a[1]) * dv) / l2, 0, 1) : 0;
      if (Math.hypot(u - a[0] - du * t, v - a[1] - dv * t) < 4.5) return false;
    }
    if (piazza && Math.hypot(u - piazza.c[0], v - piazza.c[1]) < piazza.r) return false;
    return true;
  };
  const libero = (L, { piazzaOk = false, porta = true, versoVia = FRONTE.via } = {}) => {
    if (tocca(L, -0.15)) return false;                  // prima il controllo che costa meno (indice a celle)
    const pz = piazza;
    if (piazzaOk) piazza = null;
    let ok = true;
    // Campioni ogni ~2 m su tutto il lotto (bordi compresi): una strada in curva non passa tra un campione e l'altro.
    const ni = Math.max(2, Math.ceil(2 * L.a / 2)), nj = Math.max(2, Math.ceil(2 * L.b / 2));
    for (let ii = 0; ii <= ni; ii++) {
      for (let jj = 0; jj <= nj; jj++) {
        const i = -1 + 2 * ii / ni, j = -1 + 2 * jj / nj;
        const u = L.c[0] + L.s[0] * L.a * i + L.f[0] * L.b * j, v = L.c[1] + L.s[1] * L.a * i + L.f[1] * L.b * j;
        if (!dentroPoligono(BL, u, v) || distanzaContorno(BL, u, v) < SP + 0.3 || suStrada(u, v) || !lontanoDa(u, v)) { ok = false; break; }
      }
      if (!ok) break;
    }
    piazza = pz;
    // Anche contro i volumi già posati dal kit (sporti dei piani a graticcio, tettoie): i lotti hanno la sola pianta.
    // E la facciata deve avere davanti la sua fascia libera (FRONTE), come quelle già posate (segnalazione dell'utente
    // a Wilfield, 07/12/2026: case murate dal retro di un'altra, la porta a 30 cm da un muro).
    if (!ok) return false;
    if (!porta) return true;
    const libera = (F) => !tocca(F, -0.05, (e) => e.cosa === 1 || !e.R.fronte);
    const via = passaggi(L, versoVia).find((Fs) => Fs.every(libera));
    if (!via) return false;
    L.passaggio = via;
    return true;
  };
  /**
   * Passaggio davanti alla porta (al centro della facciata) fino a una strada, alla piazza o al passaggio di un'altra
   * porta, largo FRONTE.largo: resta libero, così ogni porta si raggiunge (segnalazione dell'utente a Wilfield,
   * 07/12/2026: case murate dal retro di un'altra, porte su cortili chiusi). Le prove: dritto; oppure un tratto davanti
   * alla porta e poi di lato, lungo la facciata (la casa di seconda fila che guarda il retro di quella sulla strada).
   * Ognuna è una lista di rettangoli; al più `versoVia` m.
   */
  const passaggi = (L, versoVia) => {
    const W = FRONTE.largo / 2, fr = [L.c[0] + L.f[0] * L.b, L.c[1] + L.f[1] * L.b];
    const arriva = (u, v, s, f) => suStrada(u, v, 0) || (piazza && Math.hypot(u - piazza.c[0], v - piazza.c[1]) < piazza.r)
      || tocca({ c: [u, v], s, f, a: 0.3, b: 0.2 }, 0, (e) => e.cosa === 0 && e.R.fronte);
    // Da `da` verso `d`: il rettangolo fino al primo punto che arriva (null se esce dal borgo o non arriva).
    const tratto = (da, d, t0) => {
      const n = [-d[1], d[0]];
      let k = 0;
      for (let t = t0; t <= versoVia; t += 0.4) {
        const u = da[0] + d[0] * t, v = da[1] + d[1] * t;
        if (!dentroPoligono(BL, u, v) || (k++ % 3 === 0 && (distanzaContorno(BL, u, v) < SP + W || !fuoriRocca(u, v)))) return null;   // non rasente le mura (ogni 1,2 m)
        if (arriva(u, v, n, d)) return { c: [da[0] + d[0] * t / 2, da[1] + d[1] * t / 2], s: n, f: d, a: W, b: t / 2, fronte: true };
      }
      return null;
    };
    const prove = [];
    const dritto = tratto(fr, L.f, 0.6);
    if (dritto) prove.push([dritto]);
    const m = [fr[0] + L.f[0] * W, fr[1] + L.f[1] * W], S = { c: m, s: L.s, f: L.f, a: W, b: W, fronte: true };
    for (const k of [1, -1]) {
      const lato = tratto(m, [L.s[0] * k, L.s[1] * k], W + 0.4);
      if (lato) prove.push([S, lato]);
    }
    return prove;
  };
  /** Prende il lotto (e il passaggio davanti alla porta che libero() gli ha trovato). */
  const occupa = (L) => { lotti.push(L, ...(L.passaggio ?? [])); for (const P of L.passaggio ?? []) kit.riserva(P); };
  const lotto = (c, f, largo, fondo) => ({ c, f, s: [-f[1], f[0]], a: largo / 2, b: fondo / 2 });
  /** Cammina lungo una strada su un lato e prova i lotti; `prossimo()` dà le misure (null: basta). */
  // Generatore: cede il passo (yield) quando il pezzo supera PEZZO_MS, senza cambiare l'ordine delle scelte casuali.
  function* lungo(st, lato, prossimo, posa, { da = 0, passoVuoto = 1 } = {}) {
    const P = st.punti, w = STRADE[st.tipo].larghezza / 2;
    let i = da;
    while (i < P.length - 2) {
      const spec = prossimo();
      if (!spec) return;
      const a = P[Math.max(0, i - 2)], b = P[Math.min(P.length - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1] * lato, t[0] * lato];
      const off = w + 0.9 + spec.fondo / 2, c = [P[i][0] + t[0] * spec.largo / 2 + n[0] * off, P[i][1] + t[1] * spec.largo / 2 + n[1] * off];
      let L = lotto(c, [-n[0], -n[1]], spec.largo, spec.fondo), sp = spec;
      // Non entra (mura dietro, un'altra strada, una curva): una casa più piccola e meno profonda nello stesso posto.
      if (!libero(L) && !spec.nome) {
        sp = { ...spec, largo: spec.largo * 0.85, fondo: Math.max(5, spec.fondo * 0.65) };
        const off2 = w + 0.9 + sp.fondo / 2;
        L = lotto([P[i][0] + t[0] * sp.largo / 2 + n[0] * off2, P[i][1] + t[1] * sp.largo / 2 + n[1] * off2], [-n[0], -n[1]], sp.largo, sp.fondo);
      }
      if (libero(L)) {
        occupa(L);
        posa(L, sp);
        i += Math.max(1, Math.ceil((sp.largo + (kit.rnd() < 0.12 ? 1.5 + kit.rnd() * 2.5 : 0)) / STRADE.passo));
        if (performance.now() - inizioPezzo > PEZZO_MS) { yield; inizioPezzo = performance.now(); }
      } else i += passoVuoto;
    }
  }
  const via = strade.find((st) => st.tipo === 'via');
  // Piazza del mercato a metà della via, dove la via è più larga di posto.
  if (K.piazza && via) {
    const P = via.punti;
    for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.45, 0.55, 0.35, 0.65]) {
      const c = P[Math.floor(P.length * f)];
      if (dentroPoligono(BL, c[0], c[1]) && distanzaContorno(BL, c[0], c[1]) > K.piazza + 4 && lontanoDa(c[0], c[1])) { piazza = { c, r: K.piazza }; break; }
    }
    // Borgo stretto: piazza più piccola piuttosto che nessuna.
    for (let r = K.piazza - 3; !piazza && r >= 8; r -= 3) {
      for (const f of [0.5, 0.4, 0.6, 0.3, 0.7]) {
        const c = P[Math.floor(P.length * f)];
        if (dentroPoligono(BL, c[0], c[1]) && distanzaContorno(BL, c[0], c[1]) > r + 4 && lontanoDa(c[0], c[1])) { piazza = { c, r }; break; }
      }
    }
  }
  const geoStrade = faiStrade(piazza);
  // Edifici nominati lungo la via principale, dalla porta (la taverna, se c'è la piazza, sulla piazza).
  const daFare = [...K.edifici];
  const tipoChiesa = K.chiesa ? 'chiesa' : 'chiesetta';   // ogni borgo ha la sua chiesa (la Veglia)
  // Lotto del prossimo edificio da posare: largo quanto l'edificio più recinto e tettoia ai lati (tutti e tre i giri:
  // prima il terzo usava la sola larghezza dell'edificio, e la tettoia del fabbro poteva finire sulla via).
  const misureDi = (tipo) => (tipo === 'chiesetta' ? { ...EDIFICI.chiesa, ...CHIESETTA, nome: 'Chiesa' } : EDIFICI[tipo]);
  /** Edificio nominato sul lotto L ('chiesetta': la chiesa del kit con le misure della pieve). */
  const posaEdificio = (tipo, L, misure = null) => {
    const chiesa = tipo === 'chiesa' || tipo === 'chiesetta';
    kit.edificio(chiesa ? 'chiesa' : tipo, { u: L.c[0], v: L.c[1], fu: L.f[0], fv: L.f[1],
      ...(misure || tipo === 'chiesetta' ? { misure: misure ?? CHIESETTA } : {}), ...(chiesa ? {} : controMura(L)) });
  };
  const ingombroDi = (tipo) => {
    const E = misureDi(tipo);
    return { ...E, largo: E.largo + (E.recinto ? 2 * E.recinto + 2 : 0) + (E.tettoia ? 2 * E.tettoia + 1 : 0) };
  };
  const prossimoEdificio = () => (daFare.length ? ingombroDi(daFare[0]) : null);
  let inizioPezzo = performance.now();
  let caseFatte = 0;
  /**
   * Retro contro la cinta (segnalato dall'utente alla rocca di Wilfield, 04/12/2026: la gronda dietro entrava nel muro):
   * se il retro sta entro MURA_ADDOSSA m dalla faccia interna, tetto a una falda verso la strada, col colmo sotto il
   * cammino di ronda (come gli edifici addossati della rocca). Conta le case vicine al muro per le misure.
   */
  const caseMura = { retro: 0, fianco: 0 };
  const controMura = (L) => {
    const lato = (pu, pv, qu, qv) => {
      let m = Infinity, qMax = -Infinity;
      for (let k = 0; k <= 4; k++) {
        const u = pu + (qu - pu) * k / 4, v = pv + (qv - pv) * k / 4;
        m = Math.min(m, distanzaContorno(BL, u, v) - SP); qMax = Math.max(qMax, terreno(u, v));
      }
      return [m, qMax];
    };
    const P = (i, j) => [L.c[0] + L.s[0] * L.a * i + L.f[0] * L.b * j, L.c[1] + L.s[1] * L.a * i + L.f[1] * L.b * j];
    const [dr, qr] = lato(...P(-1, -1), ...P(1, -1));
    const [d1, q1] = lato(...P(-1, -1), ...P(-1, 1)), [d2, q2] = lato(...P(1, -1), ...P(1, 1));
    const df = Math.min(d1, d2);
    const out = {};
    // Fianco vicino alla cinta (case d'angolo dell'anello): il kit accorcia la gronda laterale se tocca il muro.
    if (df < MURA_ADDOSSA) { caseMura.fianco++; out.fianco = { libero: df, cima: (d1 <= d2 ? q1 : q2) + H }; }
    if (dr >= MURA_ADDOSSA) return out;
    caseMura.retro++;
    return { ...out, addossato: true, colmoMax: qr + H - 0.6 };
  };
  // Piazza: loggia, chiesa e taverna sul bordo, rivolte al centro; poi una corona di botteghe e case affacciate; banchi
  // dentro, fuori dalla via, su due giri.
  if (piazza) {
    // Sul bordo: il primo posto libero girando attorno alla piazza; per le case anche un poco più indietro e più piccole
    // (fra la piazza e le strade che ci arrivano resta poco), così la corona si chiude.
    const sulBordo = (tipo, { largo, fondo, casa } = {}) => {
      const E = tipo ? misureDi(tipo) : { largo, fondo };
      const giro0 = kit.rnd() * Math.PI * 2;
      const prove = casa ? [[E.largo, E.fondo, 0.4], [E.largo, E.fondo, 1.6], [5.4, 6.4, 0.4], [5.4, 6.4, 1.8]] : [[E.largo, E.fondo, 0.4], [E.largo, E.fondo, 1.8]];
      for (const [la, fo, dietro] of prove) {
        for (let k = 0; k < 48; k++) {
          const ang = giro0 + k / 48 * Math.PI * 2, d = [Math.cos(ang), Math.sin(ang)];
          const c = [piazza.c[0] + d[0] * (piazza.r + fo / 2 + dietro), piazza.c[1] + d[1] * (piazza.r + fo / 2 + dietro)];
          const L = lotto(c, [-d[0], -d[1]], la, fo);
          if (libero(L, { piazzaOk: true })) {
            occupa(L);
            if (casa) kit.casa({ u: c[0], v: c[1], fu: -d[0], fv: -d[1], tipo: casa, largo: la, fondo: fo });
            else posaEdificio(tipo, L);
            return true;
          }
        }
      }
      return false;
    };
    if (K.loggia) sulBordo(K.loggia);
    if (!sulBordo(tipoChiesa)) daFare.push(tipoChiesa);   // se sulla piazza non c'è posto, lungo le strade
    if (daFare.includes('taverna') && sulBordo('taverna')) daFare.splice(daFare.indexOf('taverna'), 1);
    for (let k = 0; k < 40 && caseFatte < K.case; k++) {
      const bottega = kit.rnd() < 0.6;
      if (sulBordo(null, { largo: (bottega ? 7 : 6) + kit.rnd() * 1.6, fondo: bottega ? 8.5 : 8, casa: bottega ? 'bottega' : 'schiera' })) caseFatte++;
      if (performance.now() - inizioPezzo > PEZZO_MS) { yield; inizioPezzo = performance.now(); }
    }
    let fatti = 0;
    for (const [giro, nGiro, rr] of [[0, 9, 0.3], [1, 14, 0.55], [2, 20, 0.78]]) {
      for (let k = 0; k < nGiro && fatti < K.banchi; k++) {
        const ang = k / nGiro * Math.PI * 2 + 0.2 + giro * 0.3, d = [Math.cos(ang), Math.sin(ang)], rr2 = piazza.r * rr;
        const u = piazza.c[0] + d[0] * rr2, v = piazza.c[1] + d[1] * rr2;
        if (suStrada(u, v, 1.4) || !dentroPoligono(BL, u, v)) continue;
        const L = lotto([u, v], [-d[0], -d[1]], 4.4, 3.2);         // banco con casse, sacchi e il posto di chi vende
        if (tocca(L, 0.4, (e) => e.cosa === 0)) continue;
        lotti.push(L);
        kit.banco(u, v, -d[0], -d[1]);
        fatti++;
      }
    }
    // Vessilli attorno alla piazza: aste sul bordo, fuori dalle strade e dai lotti.
    for (let k = 0, messi = 0; k < 12 && messi < (K.chiesa ? 6 : 4); k++) {
      const ang = k / 12 * Math.PI * 2 + 0.13, u = piazza.c[0] + Math.cos(ang) * (piazza.r - 0.9), v = piazza.c[1] + Math.sin(ang) * (piazza.r - 0.9);
      if (suStrada(u, v, 1.2) || !dentroPoligono(BL, u, v) || tocca(lotto([u, v], [1, 0], 0.6, 0.6), 0.3, (e) => e.cosa === 0)) continue;
      stendardiL.push({ tipo: 'asta', u, v, y: terreno(u, v) - 0.2 });
      messi++; k += 2;
    }
  }
  if (!piazza) daFare.push(tipoChiesa);                 // senza piazza: lungo la via principale
  if (via) {
    for (const lato of [1, -1]) {
      yield* lungo(via, lato, prossimoEdificio,
        (L) => posaEdificio(daFare.shift(), L), { da: 3 });
    }
  }
  for (const st of strade) {                            // quelli rimasti (e la chiesa senza posto in piazza), sulle altre strade
    if (!daFare.length) break;
    if (st === via) continue;
    for (const lato of [1, -1]) {
      yield* lungo(st, lato, prossimoEdificio,
        (L) => posaEdificio(daFare.shift(), L));
    }
  }
  // La chiesa e gli edifici nominati che non sono entrati lungo le strade: dove c'è posto nel borgo, rivolti alla strada
  // più vicina; la chiesa se serve più piccola (CHIESETTA_RIDOTTA). Prima delle case, che altrimenti prendono tutto. Gli
  // edifici della Veglia (stalla, taverna, fabbro, guaritore) ci devono essere (verifica degli Incarichi, 07/12/2026:
  // guaritore e taverna mancavano in qualche borgo di partenza).
  if (daFare.length) {
    let U0 = Infinity, U1 = -Infinity, V0 = Infinity, V1 = -Infinity;
    for (const [u, v] of BL) { U0 = Math.min(U0, u); U1 = Math.max(U1, u); V0 = Math.min(V0, v); V1 = Math.max(V1, v); }
    // La chiesa, poi quelli garantiti: fabbro, taverna e la stalla dove il luogo non ha altro posto per i cavalli (la
    // Veglia: richiesta del cardine, 07/12/2026).
    const cavalliAltrove = (rocca.edifici ?? []).some((e) => e.tipo === 'stalla' || e.tipo === 'scuderia');
    const prima = (t) => (t === tipoChiesa ? 3 : t in RIDOTTI || (t === 'stalla' && !cavalliAltrove) ? 2 : 0);
    for (const tipo of [...daFare].sort((x, y) => prima(y) - prima(x))) {
      const chiesa = tipo === tipoChiesa, E0 = chiesa ? misureDi(tipo) : null;
      const prove = chiesa ? CHIESETTA_RIDOTTA.map(([kl, kf]) => [E0.largo * kl, E0.fondo * kf])
        : [[ingombroDi(tipo).largo, ingombroDi(tipo).fondo]];
      // Stalla senza recinto (scelta del cardine, 07/12/2026): solo se il luogo non ha altrove dove lasciare il cavallo.
      const senzaRecinto = tipo === 'stalla' && !cavalliAltrove;
      if (senzaRecinto) {
        prove.push([EDIFICI.stalla.largo, EDIFICI.stalla.fondo, { recinto: 0 }]);
        prove.push([10, 6, { largo: 10, fondo: 6, recinto: 0 }]);   // più piccola, per pochi cavalli
        prove.push([8, 5, { largo: 8, fondo: 5, recinto: 0 }], [6, 4.5, { largo: 6, fondo: 4.5, recinto: 0 }]);   // un ricovero
      }
      // Fabbro e taverna ci sono sempre, in ogni borgo (decisione dell'utente, 07/12/2026): se non entrano, senza tettoia
      // e poi più piccoli (RIDOTTI).
      for (const m of RIDOTTI[tipo] ?? []) prove.push([m.largo ?? EDIFICI[tipo].largo, m.fondo ?? EDIFICI[tipo].fondo, m]);
      fuori: for (const [largo, fondo, misure = null] of prove) {
        for (let u = U0 + 4; u < U1 - 4; u += 2) for (let v = V0 + 4; v < V1 - 4; v += 2) {
          if (!dentroPoligono(BL, u, v)) continue;
          let best = Infinity, q = null;
          for (const [a, b] of segmenti) {
            const du = b[0] - a[0], dv = b[1] - a[1], l2 = du * du + dv * dv;
            const t = l2 > 0 ? clamp(((u - a[0]) * du + (v - a[1]) * dv) / l2, 0, 1) : 0;
            const d = Math.hypot(u - a[0] - du * t, v - a[1] - dv * t);
            if (d < best) { best = d; q = [a[0] + du * t, a[1] + dv * t]; }
          }
          if (!q || best < 0.5) continue;
          const f = [(q[0] - u) / best, (q[1] - v) / best];
          for (const ff of [f, [-f[1], f[0]], [f[1], -f[0]]]) {
            const L = lotto([u, v], ff, largo, fondo);
            if (!libero(L, { versoVia: 80 })) continue;
            occupa(L);
            if (chiesa) posaEdificio(tipo, L, { ...(tipo === 'chiesetta' ? CHIESETTA : {}), largo, fondo });
            else posaEdificio(tipo, L, misure);
            daFare.splice(daFare.indexOf(tipo), 1);
            break fuori;
          }
        }
      }
      if (daFare.includes(tipo) && prima(tipo)) console.warn('[borgo] edificio non collocato', tipo, luogo.classe, luogo.id);   // solo i garantiti
    }
  }
  // Case: via (botteghe e schiere), poi anello lungo le mura, poi vicoli.
  const vicinoRocca = (c) => Math.hypot(c[0], c[1]) < Math.hypot(gm[0], gm[1]) * 0.5;
  let caseVia = 0;
  const posaCasa = (L, tipo, spec, sullaVia = false) => {
    const t = K.torriCasa && vicinoRocca(L.c) && kit.rnd() < K.torriCasa ? 'torre' : tipo;
    const largo = t === 'torre' ? Math.min(spec.largo, 5.5) : spec.largo, fondo = t === 'torre' ? Math.min(spec.fondo, 5.5) : spec.fondo;
    const r = kit.casa({ u: L.c[0], v: L.c[1], fu: L.f[0], fv: L.f[1], tipo: t, largo, fondo, ...controMura(lotto(L.c, L.f, largo, fondo)) });
    caseFatte++;
    // Vessilli lungo la via principale: un drappo appeso sotto la gronda di una casa ogni tre, di lato alla porta.
    if (sullaVia && caseVia++ % 3 === 1 && r?.gronda - r?.pavimento >= 5.8) {
      const s0 = [-L.f[1], L.f[0]], o = largo * 0.27, d = fondo / 2 + 0.02;   // su un braccio, oltre davanzali e cornici
      stendardiL.push({ tipo: 'drappo', u: L.c[0] + L.f[0] * d + s0[0] * o, v: L.c[1] + L.f[1] * d + s0[1] * o, y: r.gronda - 0.35,
        nu: L.f[0], nv: L.f[1], alto: Math.min(4, r.gronda - r.pavimento - 2.8), stacco: 0.35 });
    }
  };
  for (const st of [via, ...strade.filter((x) => x.tipo === 'mura'), ...strade.filter((x) => x.tipo === 'vicolo')]) {
    if (!st) continue;
    for (const lato of [1, -1]) {
      let tipo = 'schiera';
      yield* lungo(st, lato, () => {
        if (caseFatte >= K.case) return null;
        const r0 = kit.rnd();
        tipo = st.tipo === 'via' ? (r0 < 0.4 ? 'bottega' : 'schiera') : st.tipo === 'mura' ? (r0 < 0.55 ? 'schiera' : 'bassa') : (r0 < 0.5 ? 'bassa' : 'schiera');
        const T = { bottega: [7.5, 9], schiera: [6.5, 8.5], bassa: [6, 7], torre: [5, 5] }[tipo];
        return { largo: T[0] + kit.rnd() * 1.5, fondo: T[1] };
      }, (L, spec) => posaCasa(L, tipo, spec, st.tipo === 'via'));
    }
  }
  // Isolati (RIEMPI): dove resta posto fra le strade, case sul retro rivolte alla via più vicina e qualche orto. I
  // tentativi in ordine sparso (niente file regolari), un poco spostati dalla griglia.
  {
    let U0 = Infinity, U1 = -Infinity, V0 = Infinity, V1 = -Infinity;
    for (const [u, v] of BL) { U0 = Math.min(U0, u); U1 = Math.max(U1, u); V0 = Math.min(V0, v); V1 = Math.max(V1, v); }
    const prove = [];
    for (let u = U0 + 4; u < U1 - 4; u += RIEMPI.passo) for (let v = V0 + 4; v < V1 - 4; v += RIEMPI.passo) prove.push([u, v]);
    for (let k = prove.length - 1; k > 0; k--) { const j = Math.floor(kit.rnd() * (k + 1)); [prove[k], prove[j]] = [prove[j], prove[k]]; }
    for (const [u0, v0] of prove) {
      if (caseFatte >= K.case) break;
      const u = u0 + (kit.rnd() - 0.5) * 1.6, v = v0 + (kit.rnd() - 0.5) * 1.6;
      if (!dentroPoligono(BL, u, v)) continue;
      // Via più vicina: la facciata la guarda; se il lotto ci finirebbe sopra, arretra fino a stare a filo.
      let best = Infinity, q = null, wq = 0;
      for (const [a, b, w] of segmenti) {
        const du = b[0] - a[0], dv = b[1] - a[1], l2 = du * du + dv * dv;
        const t = l2 > 0 ? clamp(((u - a[0]) * du + (v - a[1]) * dv) / l2, 0, 1) : 0;
        const pu = a[0] + du * t, pv = a[1] + dv * t, d = Math.hypot(u - pu, v - pv);
        if (d < best) { best = d; q = [pu, pv]; wq = w; }
      }
      if (!q || best < 0.5 || best > RIEMPI.maxVia) continue;
      const f = [(q[0] - u) / best, (q[1] - v) / best];
      const orto = kit.rnd() < RIEMPI.orto, tipo = kit.rnd() < 0.55 ? 'bassa' : 'schiera';
      const misure = orto ? [[6 + kit.rnd() * 2, 4.5 + kit.rnd() * 1.5]]
        : [[(tipo === 'bassa' ? 5.8 : 6.3) + kit.rnd() * 1.6, tipo === 'bassa' ? 6.2 : 7.6], [5.2, 5.6]];
      let fatto = false;
      for (const [largo, fondo] of misure) {
        const dc = wq + 0.6 + fondo / 2, sposta = Math.max(0, dc - best);
        const c = [u - f[0] * sposta, v - f[1] * sposta];
        // Facciata verso la via; se non entra, di fianco (la casa d'angolo guarda il vicolo laterale).
        for (const ff of [f, [-f[1], f[0]], [f[1], -f[0]]]) {
          const L = lotto(c, ff, largo, fondo);
          if (!libero(L, { porta: !orto })) continue;
          occupa(L);
          if (orto) kit.orto(L.c, L.f, 2 * L.a, 2 * L.b);
          else posaCasa(L, tipo, { largo, fondo });
          fatto = true;
          break;
        }
        if (fatto) break;
      }
      if (performance.now() - inizioPezzo > PEZZO_MS) { yield; inizioPezzo = performance.now(); }
    }
  }
  yield;
  const edificiBorgo = yield* kit.chiudiAPezzi();
  yield;
  scatole.push(...edificiBorgo.scatole);

  yield;
  // ─── Oggetti: uno per materiale, merli a istanze ───
  const object = new THREE.Group();
  object.name = 'borgo';
  const solidi = [];
  for (const [k, lista] of Object.entries(parti)) {
    const sporca = k in matPiede;
    const geo = unisci(lista, sporca ? (x, z) => suolo.getHeight(x, z) : null);
    if (!geo) continue;
    const m = new THREE.Mesh(geo, sporca ? matPiede[k] : mat[k]);
    m.name = `borgo-${k}`;
    object.add(m);
    if (k === 'mattone' || k === 'scuro') solidi.push(m);   // la camera non passa attraverso le mura
  }
  {
    const m = new THREE.Mesh(geoStrade, mat.strada);
    m.name = 'borgo-strade';
    object.add(m);
  }
  {
    const geo = rifinisci(new THREE.BoxGeometry(0.85, 1.1, 0.5), false);
    geo.translate(0, 0.55, 0);
    const im = new THREE.InstancedMesh(geo, mat.mattone, merli.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), y = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1);
    merli.forEach((m, i) => {
      const nx = ux * m.nu - uz * m.nv, nz = uz * m.nu + ux * m.nv;   // normale esterna nel blocco
      q4.setFromAxisAngle(y, Math.atan2(nx, nz));
      im.setMatrixAt(i, m4.compose(new THREE.Vector3(X(m.u, m.v), m.y, Z(m.u, m.v)), q4, s1));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.name = 'borgo-merli';
    object.add(im);
  }
  const triMura = object.children.reduce((t, m) => t + (m.isInstancedMesh ? m.geometry.index.count / 3 * m.count
    : (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3), 0);
  const oggettiMura = object.children.length;
  object.add(edificiBorgo.object);
  yield;
  // ─── Piede delle mura: fascia di terra, piante e sassi (creaPiedeMura) ───
  // Fuori dalla cinta, attorno alle torri, ai fianchi della torre-porta e della rampa dritta. Mai davanti alla porta
  // (la strada), sulle rampe, dentro il borgo o la rocca.
  const piedeMura = (() => {
    const catena = BL.slice(0, nC);
    const linee = [{ punti: catena, normali: catena.slice(0, -1).map((a, i) => normaleLato(a, catena[i + 1], verso)), fuori: fuoriLato }];
    for (const sg of [-1, 1]) {
      const e = [ge[0] * sg, ge[1] * sg];
      linee.push({ punti: [loc(sg * gw / 2, 0), loc(sg * gw / 2, SPOR), loc(sg * (pw / 2 + 0.5), SPOR)], normali: [e, gn], fuori: 0.1, largo: [0.8, 1.8] });
    }
    const wr = RAMPA_PORTA.larghezza / 2 + 0.5;
    if (rampaVera) for (const sg of [-1, 1]) {
      linee.push({ punti: [loc(sg * wr, SPOR), loc(sg * wr, SPOR + lungaPorta)], normali: [[ge[0] * sg, ge[1] * sg]], fuori: 0, largo: [0.8, 2] });
    }
    const PR = rocca?.poligono, RT = rocca?.torre ?? 0;
    const escludi = (u, v) => {
      if (dentroPoligono(BL, u, v)) return true;
      const du = u - gm[0], dv = v - gm[1], e = du * ge[0] + dv * ge[1], d = du * gn[0] + dv * gn[1];
      if (Math.abs(e) < gw / 2 - 0.05 && d > -0.5 && d < SPOR - 0.05) return true;                  // sotto la torre-porta
      if (Math.abs(e) < (rampaVera ? wr - 0.05 : pw / 2 + 1.2) && d > -1 && d < SPOR + lungaPorta + 4) return true;   // via e rampa
      for (const [tu, tv] of torriFatte) if (Math.abs(u - tu) < lt - 0.05 && Math.abs(v - tv) < lt - 0.05 && Math.hypot(u - tu, v - tv) < lt) return true;
      if (PR && (dentroPoligono(PR, u, v) || PR.some(([pu2, pv2]) => Math.hypot(u - pu2, v - pv2) < RT + 1.5))) return true;
      for (const r of rampeMuro) {
        const du2 = u - r.c[0], dv2 = v - r.c[1];
        if (Math.abs(du2 * r.au + dv2 * r.av) <= r.A + 0.8 && Math.abs(-du2 * r.av + dv2 * r.au) <= r.B + 0.8) return true;
      }
      return false;
    };
    return creaPiedeMura({ linee, dischi: torriFatte.map(([u, v]) => ({ u, v, r: lt * 1.25 })), escludi,
      quota: (x, z) => suolo.getHeight(x, z), X, Z, ambiente, seme: (Math.floor(luogo.x) * 40503) ^ (Math.floor(luogo.z) * 2246822519),
      pietra: tonoDelLuogo(luogo, COL.scuro), nome: 'borgo-piede' });
  })();
  object.add(piedeMura.object);
  solidi.push(...edificiBorgo.solidi);
  object.updateMatrixWorld(true);

  yield;
  // ─── Collisioni e suolo ───
  let U0 = Infinity, U1 = -Infinity, V0 = Infinity, V1 = -Infinity;
  for (const [u, v] of BL) { U0 = Math.min(U0, u); U1 = Math.max(U1, u); V0 = Math.min(V0, v); V1 = Math.max(V1, v); }
  // Anche la rampa davanti alla porta, che arriva a decine di metri dalla cinta: prima le collisioni finivano 8 m oltre
  // le mura e i parapetti più in là non fermavano il cavaliere.
  for (const r of rampeMuro) {
    const e = Math.hypot(r.A, r.B) + 1;
    U0 = Math.min(U0, r.c[0] - e); U1 = Math.max(U1, r.c[0] + e); V0 = Math.min(V0, r.c[1] - e); V1 = Math.max(V1, r.c[1] + e);
  }
  const M = 8 + lungaPorta;
  const spingi = creaSpinta(scatole, []);
  function spingiFuori(x, z, raggio, yPiedi, superabile) {
    const [u, v] = inLocale(x, z);
    if (u < U0 - M - raggio || u > U1 + M + raggio || v < V0 - M - raggio || v > V1 + M + raggio) return null;
    const [u2, v2] = spingi(u, v, raggio, yPiedi, superabile);
    return { x: X(u2, v2), z: Z(u2, v2) };
  }

  /** Quota della rampa lungo il muro nel punto locale (u, v), o −∞ fuori dai suoi pezzi. */
  function quotaRampe(u, v) {
    let qt = -Infinity, qp = -Infinity, qm = -Infinity;
    for (const r of rampeMuro) {
      const du = u - r.c[0], dv = v - r.c[1], a = du * r.au + dv * r.av, b = Math.abs(-du * r.av + dv * r.au);
      if (Math.abs(a) > r.A + TOLL) continue;
      const q = quotaRampaMuro(r, clamp(a, -r.A, r.A));
      if (r.parte !== 'tratto' && r.parte !== 'nastro') { if (b <= r.B + TOLL) qp = Math.max(qp, q); }
      else if (b <= r.B + TOLL) qt = Math.max(qt, q);
      else if (b <= r.B + 0.6) qm = Math.max(qm, q);
    }
    return qt > -Infinity ? qt : qp > -Infinity ? qp : qm;
  }
  /** Quota del suolo costruito: solo la rampa fuori dalla porta (dentro il borgo si cammina sul pendio). */
  function quotaSuolo(x, z) {
    const [u, v] = inLocale(x, z);
    // Rampa lungo il muro: la sua quota esatta, la più alta dei pezzi che si sovrappongono (quella del lastricato che
    // si vede: prima valeva il primo pezzo trovato e il cavaliere affondava nella lastra più alta). Mai sotto il
    // terreno: all'arrivo la griglia del blocco ammorbidisce il bordo e resterebbe un gradino. Niente più raccordo in
    // discesa negli ultimi 3 m: il suolo scendeva sotto il lastricato, che restava alla quota della rampa.
    // Prima i tratti (entro TOLL dal bordo, come le lastre piane ritagliate), poi i pezzi piani, poi il margine esterno
    // dei tratti (0,6 m: sotto il parapetto, mai sotto il terreno).
    // Pavimenti calpestabili del kit (loggia del mercato): il suolo è il pavimento.
    for (const R of kit.rampe) {
      const du = u - R.c[0], dv = v - R.c[1], t = du * R.s[0] + dv * R.s[1], d = du * R.f[0] + dv * R.f[1];
      if (Math.abs(t) > R.a + 0.05 || d < R.d0 - 0.05 || d > R.d2) continue;
      return d <= R.d1 ? R.y1 : R.y1 - (d - R.d1) / (R.d2 - R.d1) * (R.y1 - R.y0);
    }
    const qr = quotaRampe(u, v);
    if (qr > -Infinity) return Math.max(qr, terreno(u, v));
    const du = u - gm[0], dv = v - gm[1], e = du * ge[0] + dv * ge[1], d = du * gn[0] + dv * gn[1];
    // Mai sotto il terreno (dove la rampa vi resta vicina il terreno può sporgere di poco).
    if (rampaVera && d > SPOR && d <= SPOR + lungaPorta && Math.abs(e) <= RAMPA_PORTA.larghezza / 2) return Math.max(quotaRampaPorta(d, 0), terreno(u, v));
    // Passaggio sotto la torre-porta: pavimento in pendenza uniforme dalla soglia esterna alla faccia interna (il
    // terreno lì è il bordo del terrapieno e saliva di colpo di qualche decimetro: il cavaliere si fermava sulla soglia).
    // Raccordo sul terreno, punto per punto, fino a 2,5 m oltre la faccia interna (niente gradini ai lati).
    const dFine = SPOR - prof - 2.5;
    if (d > dFine && d <= SPOR && Math.abs(e) <= pw / 2 + 0.3) {
      // Con la rampa davanti il pavimento parte dalla sua quota, non dal terreno disegnato alla soglia (segnalato
      // dall'utente, seme 570549, rocca 15: in cima alla rampa il selciato sotto l'arco stava 0,7 m più in basso e
      // uscendo il cavaliere si fermava sulla soglia: la griglia del blocco da 7,8 m mescola rampa e scarpata).
      const uS = loc(e, SPOR), qrS = Math.max(quotaRampe(...uS), quotaRampe(...loc(e, SPOR + 0.5)));
      const qa = Math.max(terreno(...uS), qrS), qb = terreno(...loc(e, dFine));
      return qa + (qb - qa) * clamp((SPOR - d) / (SPOR - dFine), 0, 1);
    }
    return null;
  }

  /** true se il punto è dentro la cinta del borgo. */
  function dentro(x, z) {
    const [u, v] = inLocale(x, z);
    return dentroPoligono(BL, u, v) && distanzaContorno(BL, u, v) > SP;
  }
  /**
   * Spazio per un albero (vegetazione3d.js), coordinate del blocco: metri dall'ingombro più vicino che non deve toccare
   * (lotti di case, edifici e orti, collisioni con banchi e logge, carreggiate delle strade, piazza, passaggio della porta,
   * faccia interna delle mura). ≤ 0 fuori dalla cinta. Solo lettura.
   */
  function liberoAlberi(x, z) {
    const [u, v] = inLocale(x, z);
    if (!dentroPoligono(BL, u, v)) return -distanzaContorno(BL, u, v);
    let d = distanzaContorno(BL, u, v) - SP;
    if (dentroPoligono(RP, u, v)) return -distanzaContorno(RP, u, v);   // la rocca ha il suo liberoAlberi
    d = Math.min(d, distanzaContorno(RP, u, v) - RSP);
    for (const L of lotti) d = Math.min(d, distanzaLotto(u, v, L));
    for (const S of scatole) d = Math.min(d, distanzaScatola(u, v, S));
    for (const st of strade) {
      const m = (STRADE[st.tipo]?.larghezza ?? 3) / 2;
      for (let i = 1; i < st.punti.length; i++) d = Math.min(d, distanzaSegmento(u, v, st.punti[i - 1], st.punti[i]) - m);
    }
    if (piazza) d = Math.min(d, Math.hypot(u - piazza.c[0], v - piazza.c[1]) - piazza.r);
    d = Math.min(d, distanzaSegmento(u, v, gm, loc(0, SPOR - prof - 6)) - pw / 2 - 1);   // passaggio della porta
    // Approccio alla rocca (richiesta di VEGETAZIONE, 07/12/2026: un albero davanti alla porta della rocca): dal
    // pianerottolo alla porta e lungo la rampa.
    if (pianerottolo) d = Math.min(d, distanzaSegmento(u, v, [rp.u, rp.v], pianerottolo) - 4);
    if (rr) d = Math.min(d, distanzaSegmento(u, v, rr.inizio, [rocca.piede[0], rocca.piede[1]]) - 3);
    return d;
  }

  return {
    tipo: 'borgo', luogo, object, solidi, scatole, spingiFuori, quotaSuolo, dentro, liberoAlberi, inLocale,
    inBlocco: (u, v) => [X(u, v), Z(u, v)],      // locale → blocco (abitanti3d.js)
    strade,                                       // polilinee locali (u, v): per gli edifici del passo 5
    poligono: BL,
    torri: torriFatte,                            // centri delle torri (locali): per la pianta della minimappa
    porta: { u: gm[0], v: gm[1], nu: gn[0], nv: gn[1], rampa: rampaVera ? lungaPorta : 0 },
    accesso,                                      // rampa lungo il muro: punti locali dall'arrivo al pianerottolo ([] se non c'è)
    aggiornaLuci: edificiBorgo.aggiornaLuci,     // finestre e torce (t, buio, quota di finestre accese)
    sorgenti: edificiBorgo.sorgenti,              // per le PointLight più vicine (main.js)
    edifici: edificiBorgo.edifici,                // nominati: { tipo, nome, porta } (passo 6)
    mercato: edificiBorgo.posti,                  // banchi e logge nel blocco: { tipo, x, z, nx, nz, sx, sz, … } (abitanti3d.js)
    stendardi: stendardiNelBlocco(stendardiL, X, Z, ux, uz),
    piazza: piazza ? { ...(([x, z]) => ({ x, z }))([X(...piazza.c), Z(...piazza.c)]), r: piazza.r } : null,
    misure: {
      piante: edificiBorgo.misure.piante, strade: strade.length, torri, merli: merli.length, oggetti: oggettiMura + edificiBorgo.misure.chiamate + piedeMura.chiamate,
      triangoli: triMura + edificiBorgo.misure.triangoli + piedeMura.triangoli, piede: piedeMura.piante, case: edificiBorgo.misure.case,
      edifici: edificiBorgo.edifici.length, zone: edificiBorgo.misure.zone,
      porteAlte: edificiBorgo.misure.porteAlte, lanterneAlte: edificiBorgo.misure.lanterneAlte, lanterneSenzaGronda: edificiBorgo.misure.lanterneSenzaGronda, distacco: edificiBorgo.misure.distacco,
      porteAlteV: edificiBorgo.misure.porteAlteV, distaccoV: edificiBorgo.misure.distaccoV,
      caseMura, fianchiMura: edificiBorgo.misure.fianchiMura,   // case col retro (addossate, a una falda) o un fianco entro MURA_ADDOSSA m dal muro
    },
  };
}
