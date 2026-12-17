// Knight Dawn — posti naturali singolari: le forme 3D del sito 'naturale' (generatore di MONDO in js/mondo/siti.js;
// che cosa ci si trova e che cosa succede sta in js/data/naturali.js di MISSIONI). Richiesta dell'utente, 17/12/2026:
// luoghi che si notano da lontano, curati come grotta e rovina, nel budget di docs/PRESTAZIONI.md.
//
// Ogni posto è una sola mesh a facce piatte e colore per vertice (come la roccia di grotte e luoghi del fantastico,
// rovine3d.js), con un THREE.LOD alla quota del sito: entro NATURALI.vicino m la forma intera, oltre una più semplice
// (chiome meno suddivise, niente pezzi piccoli). Un materiale solo per tutti i posti, creato al primo uso.
//
// Contratto con MISSIONI e MONDO (17/12/2026): sito { id, tipo: 'naturale', variante, x, z }; varianti 'albero',
// 'masso', 'polla', 'cascata', 'sperone', 'radura', 'alveare', 'stagno', 'tana', 'pietraIncisa'. Il centro del sito è
// il punto dove si preme E: nessuna collisione entro 3 m (la forma sta a monte, `NATURALI.spostamento`). Ogni forma si
// deve notare da 100–200 m (alta, o di un colore che stacca). `sito.forma` facoltativa, altrimenti dal seme: masso
// 'erratico' | 'forato', tana 'volpe' | 'tasso' | 'orso'. Fatte: albero, masso, sperone, pietraIncisa, tana; in arrivo
// polla, cascata, stagno, radura, alveare.
//
// Le geometrie stanno in coordinate del sito (attorno a 0, 0; terreno(u, v) legge a ox + u, oz + v); il LOD sta in
// (ox, quota del sito, oz) e le geometrie scendono della sola quota.

import * as THREE from 'three';
import { completaPezzi, PEZZO_MS } from './edifici3d.js';
import { prisma, dentroPoligono } from './rocca3d.js';
import { hash2 } from '../mondo/rumore.js';
import { spintaDaScatole } from './villaggio3d.js';
import { rocciaSpigolosa } from './vegetazione3d.js';
import { coloreMondo } from './terrain.js';
import { unisciTinte } from './rovine3d.js';

/** Colore esadecimale (sRGB) → [r, g, b] lineari, come i colori per vertice che il materiale moltiplica. */
const lin = (hex) => new THREE.Color(hex).toArray();

export const NATURALI = {
  raggio: 16,                      // m: ingombro (collisioni cercate entro raggio + 20)
  libero: 3,                       // m attorno al centro del sito senza collisioni (lì si preme E)
  vicino: 90,                      // m: oltre, la forma semplice
  // Albero monumentale: tronco enorme a solco, contrafforti delle radici, pochi rami grossi, chioma a lobi larga ~22 m.
  albero: { tronco: [1.35, 1.75], fusto: [5.5, 7], radici: [6, 8], rami: [4, 6], ramo: [6, 9], lobi: [3, 4], lobo: [2.4, 3.8] },
  // Masso erratico: un blocco di granito chiaro, tondeggiante, estraneo al posto; o una pietra forata in piedi.
  masso: { alto: [4.4, 5.4], largo: [6, 7.4], spesso: [3.4, 4.4], foro: [1.25, 1.45], satelliti: [3, 5] },
  // Sperone: un ripiano di roccia che sporge verso valle (ci si sale: quotaSuolo), rocce sotto, un ometto di sassi in
  // punta, un pino piegato dal vento alla radice.
  sperone: { lungo: [7, 10], largo: [3.6, 4.8], china: 0.03, sotto: [3, 5] },
  // Pietra incisa (testi di MISSIONI): lastra ritta alta quanto un uomo, sola nell'erba; segni generici (cerchi, linee,
  // coppelle) e una mano aperta incisa ben visibile (`mano`: altezza in m, al centro della faccia).
  incisa: { alta: [1.85, 2.1], larga: [0.85, 1.05], spessa: [0.3, 0.4], inclina: [0.03, 0.09], mano: 0.44 },
  // Tana: un albero caduto con la ceppaia rivoltata in piedi (si vede da lontano), sotto la tana; terra smossa, ossa.
  // Tana (testi di MISSIONI: ci vive un lupo): una buca sola, larga, sotto le radici; terra smossa e ossa.
  tana: { lungo: [9, 12], fusto: [0.42, 0.6], ceppaia: [1.7, 2.3], buca: [0.5, 0.6], ossa: [6, 9] },
  colori: {
    corteccia: lin('#4a3f33'), cortecciaScura: lin('#2e261f'), chioma: [lin('#2f4b1e'), lin('#3d5a24'), lin('#294419')],
    granito: lin('#a49c90'), menhir: lin('#8d887d'), lichene: lin('#a59a5a'), muschio: lin('#4f5f2a'),
    segno: lin('#2a2622'), buio: [0.012, 0.01, 0.009], terra: lin('#5a4630'), terraScura: lin('#3b2c1e'),
    osso: lin('#cfc6b0'), pino: [lin('#2b4024'), lin('#33492a')], radice: lin('#4b3a2a'),
  },
};
export const VARIANTI_NATURALI = ['albero', 'masso', 'sperone', 'pietraIncisa', 'tana'];
/**
 * Cerchio senza vegetazione attorno al sito, in frazioni di raggioSito (12 m; main.js, pianoDelSito): la quercia è
 * isolata (largo), la pietra sola nell'erba; gli altri quanto basta a non avere alberi dentro la forma.
 */
export const PIANO_NATURALI = { albero: 2, masso: 1.1, sperone: 1.2, pietraIncisa: 0.9, tana: 1.1, altro: 1 };

let MATERIALE = null;
const materiale = () => (MATERIALE ??= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

/**
 * Siti di prova (`?visita&centro=x,z&naturali=prova`, main.js): tutte le varianti fatte, in fila attorno al punto,
 * a 42 m l'una dall'altra, su due file di cinque a nord e a sud del cavaliere.
 */
export function sitiDiProva(cx, cz) {
  const elenco = VARIANTI_NATURALI.map((v) => [v]);
  return elenco.map(([variante, forma], k) => ({
    tipo: 'naturale', id: 990000 + k, variante, forma, prova: true,
    x: cx + (k % 5 - 2) * 42, z: cz + (k < 5 ? -32 : 32),
  }));
}

// ─── Pezzi ────────────────────────────────────────────────────────────────

/** Tubo lungo la polilinea `punti` ([x, y, z]) con i raggi `raggi` (uno per punto), `lati` lati, chiuso in fondo. */
function tubo(punti, raggi, lati = 6) {
  const pos = [], idx = [], n = punti.length;
  let prima = null;
  for (let i = 0; i < n; i++) {
    const a = punti[Math.max(0, i - 1)], b = punti[Math.min(n - 1, i + 1)];
    const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    // Riferimento che gira poco lungo il tubo (niente torsioni): il precedente proiettato.
    let u = prima ? prima.clone().sub(t.clone().multiplyScalar(prima.dot(t))) : new THREE.Vector3(Math.abs(t.y) < 0.9 ? 0 : 1, Math.abs(t.y) < 0.9 ? 1 : 0, 0).cross(t);
    if (u.lengthSq() < 1e-6) u = new THREE.Vector3(1, 0, 0).cross(t);
    u.normalize(); prima = u;
    const w = new THREE.Vector3().crossVectors(t, u);
    for (let k = 0; k < lati; k++) {
      const g = k / lati * Math.PI * 2, r = raggi[i];
      pos.push(punti[i][0] + (u.x * Math.cos(g) + w.x * Math.sin(g)) * r, punti[i][1] + (u.y * Math.cos(g) + w.y * Math.sin(g)) * r,
        punti[i][2] + (u.z * Math.cos(g) + w.z * Math.sin(g)) * r);
    }
  }
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < lati; k++) {
    const a = i * lati + k, b = i * lati + (k + 1) % lati, c = a + lati, d = b + lati;
    idx.push(a, c, b, b, c, d);
  }
  const fine = pos.length / 3;                      // tappo in punta
  pos.push(...punti[n - 1]);
  for (let k = 0; k < lati; k++) idx.push((n - 1) * lati + k, fine, (n - 1) * lati + (k + 1) % lati);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Curva di Bézier quadratica da a a b con il controllo c, in `n` punti. */
function curva(a, c, b, n) {
  const P = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), s = 1 - t;
    P.push([0, 1, 2].map((k) => s * s * a[k] + 2 * s * t * c[k] + t * t * b[k]));
  }
  return P;
}

/**
 * Colore per vertice di una geometria non indicizzata, faccia per faccia: `fn(cx, cy, cz, ny)` (centro e normale
 * verticale della faccia) → [r, g, b]. Restituisce la geometria (indicizzata: resa non indicizzata).
 */
function coloraFacce(g0, fn) {
  const g = g0.index ? g0.toNonIndexed() : g0;
  if (g !== g0) g0.dispose();
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i + 2 < p.count; i += 3) {
    const ax = p.getX(i + 1) - p.getX(i), ay = p.getY(i + 1) - p.getY(i), az = p.getZ(i + 1) - p.getZ(i);
    const bx = p.getX(i + 2) - p.getX(i), by = p.getY(i + 2) - p.getY(i), bz = p.getZ(i + 2) - p.getZ(i);
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1;
    const c = fn((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3,
      (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, ny / l);
    for (let j = 0; j < 3; j++) col.set(c, (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/**
 * Suddivide una geometria (resa non indicizzata) finché nessun lato supera `L` m: ogni lato più lungo si spezza a metà,
 * dalle due facce che lo condividono allo stesso modo (niente vertici a T), così uno spostamento che dipende solo dalla
 * posizione non apre fessure. Serve dove le facce grandi di una ExtrudeGeometry non hanno vertici dentro.
 */
function suddividi(g0, L) {
  const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, out = [], L2 = L * L;
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const mezzo = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const pila = [];
  for (let i = 0; i + 2 < p.count; i += 3) pila.push([[p.getX(i), p.getY(i), p.getZ(i)], [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)], [p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)]]);
  while (pila.length) {
    const [a, b, c] = pila.pop(), sAB = d2(a, b) > L2, sBC = d2(b, c) > L2, sCA = d2(c, a) > L2;
    const n = sAB + sBC + sCA;
    if (!n) { out.push(...a, ...b, ...c); continue; }
    const ab = mezzo(a, b), bc = mezzo(b, c), ca = mezzo(c, a);
    if (n === 3) pila.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    else if (n === 1) {
      if (sAB) pila.push([a, ab, c], [ab, b, c]);
      else if (sBC) pila.push([a, b, bc], [a, bc, c]);
      else pila.push([a, b, ca], [ca, b, c]);
    } else if (!sAB) pila.push([a, b, bc], [a, bc, ca], [ca, bc, c]);
    else if (!sBC) pila.push([a, ab, ca], [ab, b, c], [ab, c, ca]);
    else pila.push([a, ab, bc], [a, bc, c], [ab, b, bc]);
  }
  if (g !== g0) g.dispose();
  g0.dispose();
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return r;
}

/** Rumore liscio e deterministico nello spazio (somme di seni): per spostare vertici senza aprire fessure. */
const onda = (x, y, z, f) => Math.sin(x * f * 1.3 + 1.7) * Math.sin(y * f * 0.9 + 0.4) + 0.5 * Math.sin((x + z) * f * 2.1 + y * f * 1.7 + 2.3)
  + 0.5 * Math.sin(z * f * 1.6 - y * f * 0.7 + 0.9);

/**
 * Posto naturale singolare. Stessa forma di ritorno degli altri luoghi (rovine3d.js): object, solidi, spingiFuori,
 * quotaSuolo, dentro, aggiornaLuci, sorgenti, misure, raggio, edifici.
 */
export function createNaturale(suolo, sito, ox, oz, carta) {
  return completaPezzi(createNaturaleAPezzi(suolo, sito, ox, oz, carta));
}

export function* createNaturaleAPezzi(suolo, sito, ox, oz, carta) {
  const N = NATURALI, C = N.colori;
  const seme = hash2(Math.floor(sito.x), Math.floor(sito.z), (carta?.seme ?? 1) ^ 0x4e417475) || 1;
  let s0 = seme >>> 0 || 1;
  const rnd = () => ((s0 = (s0 * 1103515245 + 12345) >>> 0) / 4294967296);
  const terrenoSito = (u, v) => suolo.getHeight(ox + u, oz + v);
  // La forma si costruisce attorno al suo punto `o` (a monte del centro, vedi sotto): `terreno` legge già spostato.
  let o = [0, 0], terreno = terrenoSito;
  const fra = ([a, b]) => a + rnd() * (b - a);
  const quanti = (r) => Math.round(fra(r));
  let t0 = performance.now();
  const forse = function* () { if (performance.now() - t0 > PEZZO_MS) { yield; t0 = performance.now(); } };
  // Pezzi: `sempre` in tutte e due le forme, `vicino` solo da vicino, `lontano` solo da lontano. { g, c } come in
  // unisciTinte: c moltiplica il colore per vertice della geometria (se c'è).
  const sempre = [], vicino = [], lontano = [], scatole = [];
  let quotaSuolo = () => null;
  const varia = (c, f = 0.08) => { const k = 1 + (rnd() - 0.5) * 2 * f; return c.map((v) => v * k); };
  // Quota più bassa attorno a un punto (raggio r): i pezzi non restano sospesi sui pendii.
  const basso = (u, v, r) => Math.min(terreno(u, v), ...[0, 1, 2, 3, 4, 5].map((k) => terreno(u + Math.cos(k * 1.047) * r, v + Math.sin(k * 1.047) * r)));
  // Direzione di monte (come le grotte): dove il terreno sale di più a 7 m.
  let su = [0, 1], dMax = -Infinity;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, d = terreno(Math.cos(a) * 7, Math.sin(a) * 7) - terreno(0, 0);
    if (d > dMax) { dMax = d; su = [Math.cos(a), Math.sin(a)]; }
  }
  const giu = [-su[0], -su[1]], lat = [-su[1], su[0]];
  /** Roccia spigolosa (vegetazione3d.js) col colore `tinta` (le rocce hanno già il loro grigio ~0,27), muschio in alto. */
  const roccia = (c, y, r, o, ang, tinta, dove = sempre, muschio = 0.35) => {
    const g = rocciaSpigolosa(r, rnd, { dettaglio: r > 1.2 ? 1 : 0, tagli: 8, ...o });
    g.rotateY(ang); g.translate(c[0], y, c[1]);
    const k = varia(tinta.map((v) => v / 0.27));
    muschia(g, k, muschio);
    dove.push({ g, c: k });
    return g;
  };
  const muschia = (g, k, parte) => {
    const p = g.attributes.position, col = g.attributes.color;
    if (!col || g.index || parte <= 0) return;
    for (let i = 0; i + 2 < p.count; i += 3) {
      const ay = p.getY(i + 1) - p.getY(i), by = p.getY(i + 2) - p.getY(i);
      const ax = p.getX(i + 1) - p.getX(i), az = p.getZ(i + 1) - p.getZ(i), bx = p.getX(i + 2) - p.getX(i), bz = p.getZ(i + 2) - p.getZ(i);
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      if (ny / (Math.hypot(nx, ny, nz) || 1) < 0.55 || rnd() > parte) continue;
      const m = rnd() < 0.3 ? C.lichene : C.muschio, s = 0.8 + rnd() * 0.35;
      for (let j = i; j < i + 3; j++) col.setXYZ(j, m[0] * s / k[0], m[1] * s / k[1], m[2] * s / k[2]);
    }
    col.needsUpdate = true;
  };
  // Pietra del posto (colore del terreno a 40°, come le grotte): per sperone e rocce sotto.
  const cT = new THREE.Color();
  try { coloreMondo(carta)(cT, sito.x, sito.z, terreno(0, 0), 40); } catch { cT.set('#8a8478'); }
  const pietraLocale = [cT.r, cT.g, cT.b];
  const V = sito.variante;
  const forma = (elenco) => (elenco.includes(sito.forma) ? sito.forma : elenco[Math.floor(rnd() * elenco.length)]);
  // Centro libero (NATURALI.libero): albero, masso, pietra e tana stanno a monte del centro, di quanto basta perché la
  // loro collisione resti oltre 3 m; lo sperone parte dal centro (ci si sale, niente collisioni sul ripiano).
  const sposta = (d) => { o = [su[0] * d, su[1] * d]; terreno = (u, v) => terrenoSito(u + o[0], v + o[1]); };

  if (V === 'albero') {
    // ─── Albero monumentale ───
    const A = N.albero, R = fra(A.tronco), H = fra(A.fusto);
    sposta(R * 1.15 + N.libero + 0.6);
    const h0 = basso(0, 0, R * 1.3) + 0.1;
    // Tronco: profilo che si allarga al piede, solchi verticali della corteccia che girano piano.
    const prof = [[R * 1.4, -0.8], [R * 1.32, 0], [R * 1.05, 0.7], [R * 0.95, 2], [R * 0.86, H * 0.6], [R * 0.8, H], [R * 0.55, H + 0.8]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const tr = new THREE.LatheGeometry(prof, 18);
    {
      const p = tr.attributes.position, f = rnd() * 6;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
        const k = 1 + 0.09 * Math.sin(a * 7 + y * 0.35 + f) + 0.05 * Math.sin(a * 13 - y * 0.8);
        p.setXYZ(i, x * k, y + h0, z * k);
      }
    }
    // Piede del tronco più scuro, con chiazze di muschio fin verso 1,5 m sul lato in ombra (nord).
    sempre.push({ g: coloraFacce(tr, (x, y, z) => varia(y - h0 < 1.5 && z < -R * 0.2 && rnd() < 0.7 ? C.muschio : y - h0 < 1.2 ? C.cortecciaScura : C.corteccia, 0.1)), c: null });
    scatole.push({ cu: 0, cv: 0, au: su[0], av: su[1], hl: R * 1.15, hw: R * 1.15 });   // un lato verso il centro
    // Cavità alla base, verso valle: un ovale buio sul tronco.
    {
      const g = new THREE.SphereGeometry(1, 10, 6);
      g.scale(0.45, 0.85, 0.25);
      const a = Math.atan2(giu[1], giu[0]);
      g.rotateY(-a + Math.PI / 2);
      g.translate(giu[0] * R * 1.12, h0 + 0.9, giu[1] * R * 1.12);
      vicino.push({ g, c: C.buio });
    }
    // Radici a contrafforte: dal tronco al suolo, seguono il terreno.
    for (let k = 0, n = quanti(A.radici); k < n; k++) {
      const a = (k + rnd() * 0.5) / n * Math.PI * 2, L = R * (2.4 + rnd() * 1.6), d = [Math.cos(a), Math.sin(a)];
      const q = (t) => [d[0] * t, d[1] * t];
      const P = [[...q(R * 0.55), h0 + 1.3], [...q(R * 1.3), h0 + 0.35], [...q(L * 0.7), terreno(...q(L * 0.7)) + 0.05], [...q(L), terreno(...q(L)) - 0.15]]
        .map(([x, z, y]) => [x, y, z]);
      // Radici muschiose (testi di MISSIONI): il muschio sulle facce in alto.
      sempre.push({ g: coloraFacce(tubo(P, [R * 0.42, R * 0.3, R * 0.16, 0.06], 6), (x, y, z, ny) => varia(ny > 0.35 ? C.muschio : C.corteccia, 0.12)), c: null });
    }
    yield* forse();
    // Rami grossi e chioma a lobi attorno alle punte; al centro in alto altri lobi.
    const nR = quanti(A.rami), fase = rnd() * Math.PI * 2, punte = [];
    for (let k = 0; k < nR; k++) {
      const a = fase + (k + (rnd() - 0.5) * 0.5) / nR * Math.PI * 2, L = fra(A.ramo), su0 = 0.55 + rnd() * 0.35;
      const p0 = [Math.cos(a) * R * 0.3, h0 + H * (0.8 + rnd() * 0.15), Math.sin(a) * R * 0.3];
      const p2 = [Math.cos(a) * L, p0[1] + L * su0, Math.sin(a) * L];
      const p1 = [Math.cos(a) * L * 0.45, p0[1] + L * su0 * 0.3, Math.sin(a) * L * 0.45];
      sempre.push({ g: tubo(curva(p0, p1, p2, 5), [R * 0.55, R * 0.42, R * 0.3, R * 0.2, R * 0.12], 6), c: varia(C.corteccia, 0.1) });
      punte.push(p2);
      // Due rami minori dalla punta.
      for (const s of [-1, 1]) {
        const b = a + s * (0.5 + rnd() * 0.4), l = 2 + rnd() * 1.5;
        const q2 = [p2[0] + Math.cos(b) * l, p2[1] + l * 0.5, p2[2] + Math.sin(b) * l];
        vicino.push({ g: tubo([p2, q2], [R * 0.12, 0.05], 4), c: C.corteccia });
        punte.push(q2);
      }
    }
    punte.push([0, h0 + H + 4.5, 0], [rnd() - 0.5, h0 + H + 7, rnd() - 0.5]);
    yield* forse();
    for (const p of punte) {
      for (let j = 0, n = quanti(A.lobi) - (p[1] > h0 + H + 6 ? 1 : 0); j < n; j++) {
        const r = fra(A.lobo), c = [p[0] + (rnd() - 0.5) * 2.4, p[1] + 0.6 + rnd() * 1.6, p[2] + (rnd() - 0.5) * 2.4];
        const tinta = C.chioma[Math.floor(rnd() * C.chioma.length)];
        const lobo = (det) => {
          const g = new THREE.IcosahedronGeometry(r, det);
          const pp = g.attributes.position, f = rnd() * 9;
          for (let i = 0; i < pp.count; i++) {
            const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), k = 1 + 0.12 * onda(x, y, z, 1.1 + f * 0.01);
            pp.setXYZ(i, x * k, y * k * 0.82, z * k);
          }
          g.translate(...c);
          // Sotto più scuro (ombra propria della chioma), sopra più chiaro.
          return coloraFacce(g, (x, y, z, ny) => tinta.map((v) => v * (0.62 + 0.38 * (ny * 0.5 + 0.5)) * (0.9 + rnd() * 0.2)));
        };
        vicino.push({ g: lobo(1), c: null });
        lontano.push({ g: lobo(0), c: null });
      }
      yield* forse();
    }
  } else if (V === 'masso') {
    // ─── Masso forato (testi di MISSIONI: «grande come una casa, con un foro passante in basso»): un blocco di granito
    // chiaro largo 6–7 m, alto ~5, a cuscino (gli spigoli si arrotondano verso i bordi), con una galleria tonda al piede
    // che lo attraversa da parte a parte, girata verso il centro del sito; sassi caduti attorno ───
    const M = N.masso, H = fra(M.alto), W = fra(M.largo), D = fra(M.spesso), rh = fra(M.foro);
    sposta(D / 2 + 0.6 + N.libero + 0.8);
    const h0 = basso(0, 0, W / 2);
    const sh = new THREE.Shape();
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * Math.PI * 2, rr = 1 + (rnd() - 0.5) * 0.14, sn = Math.sin(a);
      // Sotto quasi piatto (poggia), sopra a cupola un po' sbilenca.
      const x = Math.cos(a) * W / 2 * rr, y = sn < 0 ? Math.max(-0.35, H * 0.5 + sn * H * 0.62) : H * 0.5 + sn * H * 0.5 * rr;
      k ? sh.lineTo(x, y) : sh.moveTo(x, y);
    }
    const foro = new THREE.Path(), xf = (rnd() - 0.5) * W * 0.25, yf = rh + 0.1;
    for (let k = 0; k < 16; k++) {
      const a = -k / 16 * Math.PI * 2, rr = rh * (1 + (rnd() - 0.5) * 0.1);
      const x = xf + Math.cos(a) * rr * 1.1, y = Math.max(-0.05, yf + Math.sin(a) * rr);
      k ? foro.lineTo(x, y) : foro.moveTo(x, y);
    }
    sh.holes.push(foro);
    // Da vicino lati di 0,8 m al più, da lontano 1,7 m: stessa forma (lo spostamento dipende solo dalla posizione).
    const base = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.55, bevelSegments: 3, curveSegments: 4 });
    for (const [Lmax, dove] of [[0.8, vicino], [1.7, lontano]]) {
      let g = suddividi(base.clone(), Lmax);
      // A cuscino: lo spessore cala verso il contorno (e), non attorno al foro; poi rugosità della roccia.
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i) - D / 2;
        const e = Math.min(1, (x / (W / 2)) ** 2 + ((y - H * 0.5) / (H * 0.55)) ** 2), vicinoForo = Math.hypot(x - xf, y - yf) < rh * 1.6;
        z *= vicinoForo ? 1 : 1 - 0.42 * e * e;
        const k = 0.16 * onda(x, y, z, 0.9) + 0.05 * onda(x * 2.7, y * 2.3, z * 2.5, 1.7);
        p.setXYZ(i, x + k * 0.7, y + (y > 0.3 ? k * 0.5 : 0), z + k);
      }
      g.rotateY(Math.atan2(giu[0], giu[1]));          // galleria girata verso il centro del sito
      g.translate(0, h0 - 0.35, 0);
      g = coloraFacce(g, (x, y, z, ny) => {
        const m = ny > 0.55 && onda(x * 3, y, z * 3, 1.3) > 0.2 ? C.muschio : onda(x, y, z, 0.7) > 0.75 ? C.lichene : C.granito;
        return m.map((v) => v * (0.9 + 0.1 * onda(x * 5, y * 5, z * 5, 1)) * (y - h0 < 0.4 ? 0.8 : 1));
      });
      dove.push({ g, c: null });
      yield* forse();
    }
    base.dispose();
    scatole.push({ cu: 0, cv: 0, au: lat[0], av: lat[1], hl: W / 2 + 0.3, hw: D / 2 + 0.6 });
    for (let k = 0, n = quanti(M.satelliti); k < n; k++) {
      const a = rnd() * 6.28, d = W * 0.6 + rnd() * 2.5, l = 0.35 + rnd() * 0.6, c = [Math.cos(a) * d, Math.sin(a) * d];
      if (Math.hypot(c[0] + o[0], c[1] + o[1]) < N.libero + l) continue;   // non sul centro del sito
      roccia(c, terreno(...c) + l * 0.25, l, { sx: 1, sy: 0.6, sz: 0.9 }, rnd() * 6.28, C.granito, l > 0.6 ? sempre : vicino, 0.3);
    }
  } else if (V === 'sperone') {
    // ─── Sperone: ripiano di roccia che sporge verso valle, piano in cima (ci si sale), rocce sotto ───
    const S = N.sperone, L = fra(S.lungo), W = fra(S.largo);
    const dir = Array.isArray(sito.vista) && Math.hypot(...sito.vista) > 0
      ? sito.vista.map((v) => v / Math.hypot(...sito.vista)) : giu;
    const nrm = [-dir[1], dir[0]], P = (d, t) => [dir[0] * d + nrm[0] * t, dir[1] * d + nrm[1] * t];
    const yTop = terreno(0, 0) + 0.15, cima = (d) => yTop - S.china * Math.max(0, d);
    // Pianta: si stringe verso la punta, con il bordo frastagliato.
    const pianta = [];
    const nP = 9;
    for (let i = 0; i <= nP; i++) { const d = -1 + (L + 1) * i / nP; pianta.push(P(d, (W / 2) * (1 - 0.5 * i / nP) * (0.88 + rnd() * 0.24))); }
    pianta.push(P(L + 0.6, (rnd() - 0.5) * 0.6));
    for (let i = nP; i >= 0; i--) { const d = -1 + (L + 1) * i / nP; pianta.push(P(d, -(W / 2) * (1 - 0.5 * i / nP) * (0.88 + rnd() * 0.24))); }
    // Corpo: la pianta estrusa in giù; il fondo sotto la punta sale (sporge), sotto la radice entra nel terreno.
    {
      const pos = [], cima3 = [], fondo3 = [];
      for (const [u, v] of pianta) {
        const d = u * dir[0] + v * dir[1];
        cima3.push([u, cima(d), v]);
        fondo3.push([u, Math.min(terreno(u, v) - 0.6, cima(d) - 1.3 - 0.25 * Math.max(0, d)), v]);
      }
      const n = pianta.length, c0 = [0, 0, 0];
      for (const q of cima3) for (let k = 0; k < 3; k++) c0[k] += q[k] / n;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        pos.push(...c0, ...cima3[j], ...cima3[i]);                           // cima (ventaglio, verso l'alto)
        pos.push(...cima3[i], ...cima3[j], ...fondo3[j], ...cima3[i], ...fondo3[j], ...fondo3[i]);   // fianco
      }
      const f0 = [0, 0, 0];
      for (const q of fondo3) for (let k = 0; k < 3; k++) f0[k] += q[k] / n;
      for (let i = 0; i < n; i++) pos.push(...f0, ...fondo3[i], ...fondo3[(i + 1) % n]);
      // Fianchi a strati: i vertici dei fianchi si spostano un poco con l'altezza (cengie), la cima resta piana.
      let g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g = coloraFacce(g, (x, y, z, ny) => {
        const strato = 0.82 + 0.18 * Math.sin(y * 3.1 + onda(x, 0, z, 0.5));
        const m = ny > 0.7 ? (rnd() < 0.25 ? C.muschio : pietraLocale) : pietraLocale;
        return m.map((v) => v * strato * (0.9 + rnd() * 0.15));
      });
      // Verso delle facce: quelle del fianco devono guardare fuori; la cima in su (giro della pianta a orario o no).
      {
        const p = g.attributes.position, c = [0, 0, 0];
        for (let i = 0; i < p.count; i++) { c[0] += p.getX(i) / p.count; c[1] += p.getY(i) / p.count; c[2] += p.getZ(i) / p.count; }
        for (let i = 0; i + 2 < p.count; i += 3) {
          const ax = p.getX(i + 1) - p.getX(i), ay = p.getY(i + 1) - p.getY(i), az = p.getZ(i + 1) - p.getZ(i);
          const bx = p.getX(i + 2) - p.getX(i), by = p.getY(i + 2) - p.getY(i), bz = p.getZ(i + 2) - p.getZ(i);
          const n3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
          const m = [(p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 - c[0], (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 - c[1], (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3 - c[2]];
          if (n3[0] * m[0] + n3[1] * m[1] + n3[2] * m[2] < 0) {
            const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1);
            p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, x, y, z);
          }
        }
      }
      sempre.push({ g, c: null });
    }
    // Ci si sale: dentro la pianta il suolo è la cima del ripiano (componiSuolo, main.js).
    const piantaB = pianta.map(([u, v]) => [ox + u, oz + v]);
    quotaSuolo = (x, z) => (dentroPoligono(piantaB, x, z) ? cima((x - ox) * dir[0] + (z - oz) * dir[1]) : null);
    yield* forse();
    // Rocce sotto la punta e ai fianchi, poggiate sul terreno: la parete che regge il ripiano.
    for (let k = 0, n = quanti(S.sotto); k < n; k++) {
      const d = L * (0.35 + rnd() * 0.6), t = (rnd() - 0.5) * W * 0.8, c = P(d, t), r = 1 + rnd() * 1.1;
      const y = Math.min(terreno(...c) + r * 0.35, cima(d) - r * 0.6);
      roccia(c, y, r, { sx: 1, sy: 0.85, sz: 0.9 }, rnd() * 6.28, pietraLocale, sempre, 0.2);
    }
    // Ometto di sassi in punta: sassi piatti uno sull'altro, sempre più piccoli.
    {
      const c = P(L - 0.9, 0);
      let y = cima(L - 0.9);
      for (let k = 0; k < 6; k++) {
        const l = 0.42 - k * 0.055, g = rocciaSpigolosa(l, rnd, { dettaglio: 0, tagli: 6, sx: 1, sy: 0.45, sz: 0.9 });
        g.rotateY(rnd() * 6.28); g.translate(c[0] + (rnd() - 0.5) * 0.06, y + l * 0.32, c[1] + (rnd() - 0.5) * 0.06);
        vicino.push({ g, c: varia(C.granito.map((v) => v / 0.27), 0.12) });
        y += l * 0.62;
      }
      lontano.push({ g: prisma([[c[0] - 0.3, c[1] - 0.3], [c[0] + 0.3, c[1] - 0.3], [c[0] + 0.3, c[1] + 0.3], [c[0] - 0.3, c[1] + 0.3]],
        [[c[0] - 0.1, c[1] - 0.1], [c[0] + 0.1, c[1] - 0.1], [c[0] + 0.1, c[1] + 0.1], [c[0] - 0.1, c[1] + 0.1]], cima(L - 0.9), y), c: C.granito });
      scatole.push({ cu: c[0], cv: c[1], au: dir[0], av: dir[1], hl: 0.45, hw: 0.45 });
    }
    // Pino piegato dal vento alla radice dello sperone, verso valle.
    {
      const c = P(-3.6, (rnd() < 0.5 ? -1 : 1) * W * 0.4), h = terreno(...c), Hp = 6 + rnd() * 2;
      const fusto = curva([c[0], h - 0.3, c[1]], [c[0] + dir[0] * 0.6, h + Hp * 0.5, c[1] + dir[1] * 0.6], [c[0] + dir[0] * 2.4, h + Hp, c[1] + dir[1] * 2.4], 5);
      sempre.push({ g: tubo(fusto, [0.3, 0.24, 0.18, 0.12, 0.06], 6), c: C.corteccia });
      for (let k = 0; k < 4; k++) {
        const p = fusto[2 + Math.min(2, k)] ?? fusto[4], r = 1.6 + rnd() * 0.9 - k * 0.2;
        const g = new THREE.CylinderGeometry(r, r * 1.15, 0.7, 7);
        g.scale(1, 1, 0.8); g.translate(p[0] + dir[0] * (0.4 + k * 0.4), p[1] + 0.3 + k * 0.35, p[2] + dir[1] * (0.4 + k * 0.4));
        sempre.push({ g, c: varia(C.pino[k % 2], 0.1) });
      }
      scatole.push({ cu: c[0], cv: c[1], au: 1, av: 0, hl: 0.35, hw: 0.35 });
    }
  } else if (V === 'pietraIncisa') {
    // ─── Pietra incisa: lastra ritta alta quanto un uomo, sola nell'erba; mano aperta e segni sulla faccia verso il centro ───
    const I = N.incisa, H = fra(I.alta), W = fra(I.larga), S = fra(I.spessa);
    sposta(S / 2 + 0.15 + N.libero + 0.8);
    const h0 = basso(0, 0, W);
    const sh = new THREE.Shape();
    sh.moveTo(-W / 2, -0.6);
    sh.lineTo(W / 2 * (0.95 + rnd() * 0.1), -0.6);
    sh.lineTo(W / 2 * (0.9 + rnd() * 0.1), H * 0.55);
    sh.quadraticCurveTo(W / 2 * 0.8, H * 0.95, (rnd() - 0.3) * W * 0.2, H);
    sh.quadraticCurveTo(-W / 2 * 0.9, H * 0.9, -W / 2 * (0.9 + rnd() * 0.1), H * 0.5);
    sh.lineTo(-W / 2, -0.6);
    let g = new THREE.ExtrudeGeometry(sh, { depth: S, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 2, curveSegments: 6 });
    // Faccia davanti (z = S + bevel) piana per i segni; dietro e fianchi un po' irregolari.
    {
      const p = g.attributes.position, zF = S + 0.1;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (z > zF - 0.01) continue;
        const k = 0.07 * onda(x, y, z, 1.6);
        p.setXYZ(i, x * (1 + k), y, z + k * 0.8 - 0.05);
      }
    }
    // Segni scuri, 1 cm sopra la faccia.
    const segni = [], zS = S + 0.1 + 0.012;
    // Triangolo pieno sulla faccia (verso +z: ordine antiorario visto da davanti).
    const tri = (a, b, c) => segni.push(a[0], a[1], zS, b[0], b[1], zS, c[0], c[1], zS);
    const disco = (cx, cy, r, n = 10) => { for (let j = 0; j < n; j++) tri([cx, cy], [cx + Math.cos(j / n * 6.283) * r, cy + Math.sin(j / n * 6.283) * r], [cx + Math.cos((j + 1) / n * 6.283) * r, cy + Math.sin((j + 1) / n * 6.283) * r]); };
    // Mano aperta, piena, al centro della faccia: palmo a ventaglio, quattro dita e il pollice di lato (capsule).
    {
      const m = I.mano, cx = (rnd() - 0.5) * W * 0.08, cy = H * 0.52, pw = m * 0.42, ph = m * 0.42;
      const palmo = [];
      for (let j = 0; j <= 12; j++) {                 // palmo: ovale un po' squadrato, base stretta (polso)
        const a = j / 12 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        palmo.push([cx + c * pw / 2 * (sn < 0 ? 0.82 : 1), cy + sn * ph / 2]);
      }
      for (let j = 0; j < 12; j++) tri([cx, cy], palmo[j], palmo[j + 1]);
      const capsula = (x0, y0, ang, L, r) => {        // dito: rettangolo + punta tonda
        const d = [Math.cos(ang), Math.sin(ang)], n = [-d[1] * r, d[0] * r], x1 = x0 + d[0] * L, y1 = y0 + d[1] * L;
        tri([x0 - n[0], y0 - n[1]], [x1 - n[0], y1 - n[1]], [x1 + n[0], y1 + n[1]]);
        tri([x0 - n[0], y0 - n[1]], [x1 + n[0], y1 + n[1]], [x0 + n[0], y0 + n[1]]);
        disco(x1, y1, r, 6);
      };
      const dita = [[-0.36, 0.78, 1.78], [-0.12, 0.95, 1.66], [0.12, 0.9, 1.52], [0.35, 0.68, 1.4]];
      for (const [fx, fl, a] of dita) capsula(cx + fx * pw, cy + ph * 0.42, a, fl * m * 0.42, m * 0.042);
      capsula(cx - pw * 0.48, cy - ph * 0.05, 2.55, m * 0.3, m * 0.045);   // pollice, aperto di lato
      tri([cx - pw * 0.25, cy - ph * 0.5], [cx + pw * 0.22, cy - ph * 0.5], [cx + pw * 0.18, cy - ph * 0.72]);   // polso
      tri([cx - pw * 0.25, cy - ph * 0.5], [cx + pw * 0.18, cy - ph * 0.72], [cx - pw * 0.2, cy - ph * 0.72]);
    }
    // Segni generici: un cerchio (anello) in alto, coppelle in fila sotto la mano, tratti verticali di lato.
    {
      const cx = W * (rnd() < 0.5 ? -0.24 : 0.24), cy = H * 0.84, r = W * 0.1;
      for (let j = 0; j < 14; j++) {
        const a0 = j / 14 * 6.283, a1 = (j + 1) / 14 * 6.283, w = 0.016;
        const P = (a, rr) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
        tri(P(a0, r - w), P(a1, r - w), P(a1, r + w)); tri(P(a0, r - w), P(a1, r + w), P(a0, r + w));
      }
    }
    for (let k = 0; k < 4; k++) disco(-W * 0.2 + k * W * 0.13, H * 0.22 + (rnd() - 0.5) * 0.05, 0.03 + rnd() * 0.012, 8);
    for (let k = 0; k < 3; k++) {
      const x = W * (rnd() < 0.5 ? -0.36 : 0.32) + k * 0.05, y = H * 0.66;
      const w = 0.012;
      tri([x - w, y], [x + w, y], [x + w + 0.01, y - 0.24]); tri([x - w, y], [x + w + 0.01, y - 0.24], [x - w + 0.01, y - 0.24]);
    }
    let gs = new THREE.BufferGeometry();
    gs.setAttribute('position', new THREE.Float32BufferAttribute(segni, 3));
    g = coloraFacce(g, (x, y, z, ny) => {
      const m = ny > 0.45 ? C.muschio : onda(x * 1.3, y, z, 1.1) > 0.85 ? C.lichene : C.menhir;
      return m.map((v) => v * (0.9 + rnd() * 0.16) * (y < 0.3 ? 0.85 : 1));
    });
    const ang = Math.atan2(giu[0], giu[1]), inc = fra(I.inclina) * (rnd() < 0.5 ? -1 : 1);
    for (const q of [g, gs]) { q.translate(0, 0, -S / 2); q.rotateZ(inc); q.rotateY(ang); q.translate(0, h0, 0); }
    sempre.push({ g, c: null });
    vicino.push({ g: gs, c: C.segno });
    scatole.push({ cu: 0, cv: 0, au: Math.cos(ang), av: -Math.sin(ang), hl: W / 2 + 0.1, hw: S / 2 + 0.15 });
  } else if (V === 'tana') {
    // ─── Tana: albero caduto con la ceppaia rivoltata in piedi; la tana sotto, terra smossa, ossa ───
    const T = N.tana, L = fra(T.lungo), Rf = fra(T.fusto), Rc = fra(T.ceppaia);
    sposta(4.8);
    // Il fusto giace di traverso al pendio; la ceppaia a monte, la tana scavata sotto di lei, verso valle.
    const dir = lat, cC = [su[0] * 1.2, su[1] * 1.2], hC = basso(cC[0], cC[1], Rc * 0.6);
    const ceppaiaG = new THREE.CylinderGeometry(Rc, Rc * 0.92, 0.65, 12, 1);
    {
      const p = ceppaiaG.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), k = 1 + 0.18 * onda(x, y, z, 2.2);
        p.setXYZ(i, x * k, y, z * k * (r > Rc * 0.5 ? 1 : 1));
      }
    }
    // In piedi: l'asse del cilindro lungo `dir` (la faccia di terra guarda lungo il fusto e dall'altra parte).
    const angDir = Math.atan2(dir[0], dir[1]);
    ceppaiaG.rotateX(Math.PI / 2); ceppaiaG.rotateY(angDir); ceppaiaG.translate(cC[0], hC + Rc * 0.75, cC[1]);
    sempre.push({ g: coloraFacce(ceppaiaG, (x, y, z, ny) => varia(Math.abs(ny) > 0.6 || rnd() < 0.55 ? C.terraScura : C.radice, 0.15)), c: null });
    scatole.push({ cu: cC[0], cv: cC[1], au: dir[0], av: dir[1], hl: 0.45, hw: Rc });
    // Radici che escono dalla ceppaia.
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2 + rnd() * 0.4, l = Rc * (0.35 + rnd() * 0.5), s = rnd() < 0.5 ? -1 : 1;
      const o = [cC[0] + dir[0] * s * 0.3, hC + Rc * 0.75, cC[1] + dir[1] * s * 0.3];
      const e = [su[0], 0, su[1]];                     // la ceppaia sta nel piano verticale di `su`
      const p0 = [o[0] + (e[0] * Math.cos(a)) * Rc * 0.85 + su[0] * 0, o[1] + Math.sin(a) * Rc * 0.85, o[2] + e[2] * Math.cos(a) * Rc * 0.85];
      const p1 = [p0[0] + e[0] * Math.cos(a) * l + dir[0] * s * l * 0.4, p0[1] + Math.sin(a) * l, p0[2] + e[2] * Math.cos(a) * l + dir[1] * s * l * 0.4];
      vicino.push({ g: tubo([p0, p1], [0.07, 0.015], 4), c: varia(C.radice, 0.15) });
    }
    // Fusto a terra, dalla ceppaia lungo `dir`, con un paio di rami spezzati.
    {
      const pts = [];
      for (let i = 0; i <= 5; i++) {
        const t = 0.3 + L * i / 5, c = [cC[0] + dir[0] * t, cC[1] + dir[1] * t];
        pts.push([c[0], Math.max(terreno(...c) + Rf * 0.75, hC + Rc * 0.75 - i * 0.5), c[1]]);
      }
      sempre.push({ g: tubo(pts, [Rf, Rf * 0.95, Rf * 0.88, Rf * 0.78, Rf * 0.66, Rf * 0.5], 7), c: varia(C.corteccia, 0.1) });
      for (let i = 1; i < 5; i++) {
        const q = pts[i], s = i % 2 ? 1 : -1, l = 0.8 + rnd() * 1.2;
        vicino.push({ g: tubo([q, [q[0] + su[0] * s * l, q[1] + l * 0.6, q[2] + su[1] * s * l]], [Rf * 0.3, 0.04], 4), c: C.corteccia });
        scatole.push({ cu: q[0], cv: q[2], au: dir[0], av: dir[1], hl: L / 10 + 0.2, hw: Rf });
      }
    }
    yield* forse();
    // Tana: buche scure sotto la ceppaia, verso valle; terra smossa a ventaglio davanti.
    const buche = 1, rB = fra(T.buca);
    for (let b = 0; b < buche; b++) {
      const t = (b - (buche - 1) / 2) * 1.2, c = [cC[0] + giu[0] * 0.4 + dir[0] * t, cC[1] + giu[1] * 0.4 + dir[1] * t];
      // Cumulo di terra (mezza ellisse orientata verso valle) e la bocca nera sul suo fronte; terra smossa a ventaglio.
      const Rx = rB * 2.2, Rz = rB * 1.9, Hc = rB * 1.5 + 0.15, h = basso(c[0], c[1], Rz);
      const cum = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      cum.scale(Rx, Hc, Rz); cum.rotateY(Math.atan2(giu[0], giu[1])); cum.translate(c[0], h - 0.1, c[1]);
      sempre.push({ g: coloraFacce(cum, () => varia(C.terra, 0.12)), c: null });
      const pB = [c[0] + giu[0] * Rz * 0.84, c[1] + giu[1] * Rz * 0.84], hB = Math.min(terreno(...pB), h);
      const bocca = new THREE.CircleGeometry(rB, 12, 0, Math.PI);
      bocca.scale(1, 0.85, 1); bocca.rotateY(Math.atan2(giu[0], giu[1])); bocca.translate(pB[0], hB - 0.05, pB[1]);
      vicino.push({ g: bocca, c: C.buio });
      lontano.push({ g: bocca.clone(), c: C.buio });
      const ventaglio = new THREE.CircleGeometry(1, 10, -0.9, 1.8);
      ventaglio.rotateX(-Math.PI / 2); ventaglio.scale(rB * 4, 1, rB * 3.2); ventaglio.rotateY(-Math.atan2(giu[1], giu[0]));
      ventaglio.translate(pB[0], 0, pB[1]);
      { const p = ventaglio.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, terreno(p.getX(i), p.getZ(i)) + 0.025); }
      vicino.push({ g: ventaglio, c: C.terraScura });
    }
    // Ossa attorno alla bocca (verso il centro del sito, ma non sul suo cerchio libero: non hanno collisione).
    for (let k = 0, n = quanti(T.ossa); k < n; k++) {
      const a = rnd() * 6.28, d = 1.4 + rnd() * 2.2, c = [cC[0] + giu[0] * 2 + Math.cos(a) * d, cC[1] + giu[1] * 2 + Math.sin(a) * d];
      const l = 0.16 + rnd() * 0.22, g = new THREE.CylinderGeometry(0.018, 0.024, l, 4);
      g.rotateZ(Math.PI / 2 - 0.1); g.rotateY(rnd() * 6.28); g.translate(c[0], terreno(...c) + 0.03, c[1]);
      vicino.push({ g, c: varia(C.osso, 0.08) });
    }
  }
  // Le varianti non ancora fatte (polla, cascata, stagno, radura, alveare): nessuna forma, oggetto vuoto.
  yield;
  // La forma costruita attorno a `o` si porta al suo posto rispetto al centro del sito.
  if (o[0] || o[1]) {
    const fatte = new Set();
    for (const q of [...sempre, ...vicino, ...lontano]) if (!fatte.has(q.g)) { q.g.translate(o[0], 0, o[1]); fatte.add(q.g); }
    for (const b of scatole) { b.cu += o[0]; b.cv += o[1]; }
    terreno = terrenoSito;
  }

  // ─── Una mesh: forma intera entro NATURALI.vicino m, semplice oltre (THREE.LOD alla quota del sito) ───
  const object = new THREE.Group();
  object.name = `naturale-${sito.id}`;
  const misure = { case: 0, edifici: 0, chiamate: 0, triangoli: 0, triangoliLontano: 0 };
  const solidi = [];
  const geoV = unisciTinte([...sempre, ...vicino]);
  const geoL = unisciTinte([...sempre, ...lontano]);
  if (geoV) {
    const hC = terreno(0, 0), lod = new THREE.LOD(), mat = materiale();
    lod.name = `${object.name}-lod`;
    lod.position.set(ox, hC, oz);
    geoV.translate(0, -hC, 0);
    const mV = new THREE.Mesh(geoV, mat);
    mV.name = `${object.name}-vicino`;
    lod.addLevel(mV, 0);
    misure.triangoli = geoV.attributes.position.count / 3;
    if (geoL) {
      geoL.translate(0, -hC, 0);
      const mL = new THREE.Mesh(geoL, mat);
      mL.name = `${object.name}-lontano`;
      lod.addLevel(mL, N.vicino);
      solidi.push(mL);                               // per la camera basta la forma semplice
      misure.triangoliLontano = geoL.attributes.position.count / 3;
    } else solidi.push(mV);
    object.add(lod);
    misure.chiamate = 1;
  }
  // Niente «porte»: il punto dove si preme E è il centro del sito (MISSIONI, js/data/naturali.js).
  return { tipo: 'naturale', sito, object, solidi,
    spingiFuori: spintaDaScatole(scatole, ox, oz, N.raggio + 20), quotaSuolo,
    dentro: () => false, aggiornaLuci: () => {}, sorgenti: [], misure, raggio: N.raggio, edifici: [] };
}
