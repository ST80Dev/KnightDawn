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
// deve notare da 100–200 m (alta, o di un colore che stacca). `sito.forma` del masso: 'erratico' | 'forato' (dal
// generatore, 1 su 4 forato; senza, forato: i mondi salvati prima e i testi di allora).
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
import * as SCENA_MONDO from '../mondo/scena.js';   // quoteCascata (ACQUE, #687), se c'è
import { unisciTinte } from './rovine3d.js';
import { materialeAcqua as materialeFiumi, FIUME_SCENA, CASCATE, creaSbuffi } from './acqua.js';

/** Colore esadecimale (sRGB) → [r, g, b] lineari, come i colori per vertice che il materiale moltiplica. */
const lin = (hex) => new THREE.Color(hex).toArray();

export const NATURALI = {
  raggio: 16,                      // m: ingombro (collisioni cercate entro raggio + 20)
  libero: 3,                       // m attorno al centro del sito senza collisioni (lì si preme E)
  vicino: 90,                      // m: oltre, la forma semplice
  // Albero monumentale: tronco enorme a solco, contrafforti delle radici, pochi rami grossi, chioma a lobi larga ~22 m.
  // Chioma (segnalazione dell'utente, 17/12: «tre chiome staccate e sospese»): una massa unica attorno alle punte dei
  // rami (`massa`: alta in m), con i lobi sopra che la gonfiano; nodi sul tronco (`nodi`).
  albero: { tronco: [1.35, 1.75], fusto: [5.5, 7], radici: [6, 8], rami: [4, 6], ramo: [6, 9], lobi: [2, 3], lobo: [2.4, 3.6],
    massa: [3.4, 4.2], nodi: [4, 6] },
  // Masso (`sito.forma`, dal generatore; i mondi di prima senza: forato): 'erratico' un blocco solo di granito chiaro,
  // grande come una casa, arrotondato e spaccato da piani di frattura (`tagli`); 'forato' una lastra a cuscino con una
  // galleria tonda al piede. `satelliti`: sassi caduti attorno.
  masso: { alto: [4.4, 5.4], largo: [6, 7.4], spesso: [3.4, 4.4], foro: [1.25, 1.45], satelliti: [3, 5],
    erratico: { alto: [5.4, 6.4], largo: [7, 8.6], spesso: [5, 6.2], tagli: [3, 5], satelliti: [1, 3] } },
  // Sperone: un ripiano di roccia che sporge verso valle (ci si sale: quotaSuolo), rocce sotto, un ometto di sassi in
  // punta, un pino piegato dal vento alla radice.
  sperone: { lungo: [7, 10], largo: [3.6, 4.8], china: 0.03, sotto: [3, 5] },
  // Pietra incisa (testi di MISSIONI): lastra ritta alta quanto un uomo, sola nell'erba; segni generici (cerchi, linee,
  // coppelle) e una mano aperta incisa ben visibile (`mano`: altezza in m, al centro della faccia).
  incisa: { alta: [1.85, 2.1], larga: [0.85, 1.05], spessa: [0.3, 0.4], inclina: [0.03, 0.09], mano: 0.44, calpesto: [1.9, 2.4] },
  // Tana (testi di MISSIONI: ci vive un lupo): una scarpata di terra erbosa (`largo`, `alto`, `fondo` m) con l'imbocco
  // scuro sotto le radici (`buca`: raggio), terra smossa con impronte e ossa davanti, un tronco caduto di fianco.
  tana: { largo: [5, 6.5], alto: [1.7, 2.2], fondo: [4.5, 5.5], buca: [0.5, 0.6], lungo: [4.5, 6], fusto: [0.32, 0.42], ossa: [6, 9] },
  // Acque (polla, cascata, stagno): una seconda mesh per posto, trasparente, colore e trasparenza per vertice; la
  // corrente della cascata (schiuma che scorre) nello shader con il tempo di aggiornaNaturali (main.js).
  // Polla (segnalazione dell'utente: «intendevi pozza?»): una SORGENTE: l'acqua esce da una fessura fra le rocce, cade
  // nella conca, ribolle dal fondo (anelli che si allargano) e se ne va in un rivolo lungo.
  polla: { raggio: [1.1, 1.4], sassi: [9, 12], rivolo: [6, 9], felci: [6, 9] },
  // Cascata: la lastra del ciglio sta almeno `salto` m sopra la pozza; il blocco di roccia sotto la lastra risale a monte
  // finché incontra il terreno (`monte`: m, al più), l'acqua ci scorre sopra e cade; nebbia di spruzzi al piede.
  cascata: { largo: [2, 2.6], salto: 2.6, sporge: 2, monte: [2.6, 7], pozza: [3, 3.6], massi: [9, 13], lato: 8, nebbia: 8 },
  // Stagno: il livello poco sopra il terreno al centro; l'acqua arriva fin dove il terreno sale (riva), a valle un argine
  // d'erba (specchio, sotto); le canne solo nell'acqua bassa e sulla riva bagnata.
  stagno: { raggio: [5, 6.5], sopra: 0.08, canneti: [6, 9], canne: [9, 15], ninfee: [6, 10] },
  // Radura (testi: in mezzo al bosco, rovi carichi di more E funghi, insieme): un anello di alberi a 12–14,5 m (il
  // margine), i rovi davanti agli alberi, erba alta, al centro il cerchio di funghi, un ceppo coi porcini, fiori.
  radura: { alberi: [11, 14], anello: [12, 14.5], rovi: [6, 8], margine: [9, 10.5], lobi: [3, 4], more: [10, 16], erba: [60, 80],
    funghi: [8, 12], cerchio: [11, 15], fiori: [16, 24] },
  // Alveare (testi: un tronco cavo con una spaccatura e le api; un filo di miele sulla corteccia): un vecchio tronco
  // morto e chiaro (si nota), spezzato in cima, la fessura scura con i favi, le api che volano (shader), il miele.
  alveare: { alto: [6, 8.5], raggio: [0.85, 1.15], api: 26 },
  colori: {
    corteccia: lin('#4a3f33'), cortecciaScura: lin('#2e261f'), chioma: [lin('#2f4b1e'), lin('#3d5a24'), lin('#294419')],
    granito: lin('#a49c90'), menhir: lin('#cbc3b0'), licheneChiaro: lin('#d2a64a'), calpesto: lin('#a08d62'), lichene: lin('#a59a5a'), muschio: lin('#4f5f2a'),
    segno: lin('#2a2622'), buio: [0.012, 0.01, 0.009], terra: lin('#5a4630'), terraScura: lin('#3b2c1e'),
    osso: lin('#cfc6b0'), pino: [lin('#2b4024'), lin('#33492a')], radice: lin('#4b3a2a'),
    // acque: [r, g, b, alfa] lineari
    polla: [...lin('#5f9c9a'), 0.5], rivolo: [...lin('#6ea7a4'), 0.62], ciottoli: lin('#8c8676'), sabbia: lin('#a69a7c'),
    pozza: [...lin('#2e6a52'), 0.86], getto: [...lin('#cfe3e6'), 0.82], schiuma: [...lin('#e8f0f0'), 0.9],
    stagno: [...lin('#1d2a20'), 0.95], fango: lin('#3e3324'), canna: [lin('#6f7a3a'), lin('#8a8a48'), lin('#5d6a30')],
    pannocchia: lin('#4a3020'), ninfea: lin('#3f6a2a'), felce: lin('#4e7d2c'), crescione: lin('#6a9a32'),
    rovo: [lin('#2c4220'), lin('#34502a'), lin('#273b1c')], mora: lin('#1e0f1c'), moraAcerba: lin('#a3302a'),
    gambo: lin('#e6dcc4'), cappello: [lin('#7a4a26'), lin('#8e5a2e'), lin('#6a3e20')], funghetto: lin('#e8e0cc'),
    fiori: [lin('#e8d860'), lin('#f2f2ec'), lin('#b88ad8')], morto: lin('#9c948a'), mortoScuro: lin('#6a635a'),
    favo: lin('#c99a3a'), miele: lin('#d08a18'), bagnata: lin('#4a463e'),
    erbaBagnata: (erba) => erba.map((v) => v * 0.6),   // riva bagnata: l'erba del posto più scura, non fango marrone
  },
};
export const VARIANTI_NATURALI = ['albero', 'masso', 'sperone', 'pietraIncisa', 'tana', 'polla', 'cascata', 'stagno', 'radura', 'alveare'];
/**
 * Ingombro del posto per la vegetazione del mondo (richiesta dell'utente, 18/12/2026: radure troppo grandi, i posti
 * vanno integrati nella natura e un po' nascosti): niente più cerchio largo (il piano dei terrapieni aggiungeva 20 m
 * di spianata: fino a 48 m senza alberi). Il posto restituisce `liberi` [x, z, r, cosa] del blocco, l'ingombro della
 * sua forma: le scatole delle collisioni (cerchio che le contiene + `margine`) e, per variante, la chioma della quercia,
 * l'acqua, lo spiazzo della radura. `cosa`: assente = niente alberi, arbusti, rocce e legna (l'erba sì, fino al posto);
 * 'tutto' = anche niente erba (l'acqua); liberaVegetazione in campagna3d.js.
 */
export const INGOMBRO_NATURALI = { margine: 0.6, chioma: 1.5, acqua: 0.8, radura: [8.5, 10] };

let MATERIALE = null;
const materiale = () => (MATERIALE ??= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

// Acqua: lo STESSO materiale dei fiumi e dei torrenti della Scena (regola dell'utente, 17/12/2026: niente materiali
// d'acqua nuovi), acqua.js: materialeAcqua(FIUME_SCENA.tinta, true), riflesso del cielo, luccichii, trasparenza per vertice,
// increspature che scorrono con l'attributo `flusso`; la schiuma come quella delle rapide (verso CASCATE.schiuma nel colore
// per vertice) e gli sbuffi d'acqua nebulizzata dei salti (creaSbuffi). Creato una volta: stesso programma dei fiumi.
let ACQUA = null;
const materialeAcqua = () => (ACQUA ??= materialeFiumi(FIUME_SCENA.tinta, true));
let TINTE = null;
/** Fattori per canale (luce lineare) dal colore dei fiumi a quello dei torrenti e alla schiuma, come in creaNastro. */
function tinteAcqua() {
  if (TINTE) return TINTE;
  const da = new THREE.Color(FIUME_SCENA.tinta), t = new THREE.Color(FIUME_SCENA.torrente.colore), b = new THREE.Color(CASCATE.schiuma);
  return (TINTE = { chiaro: [t.r / da.r, t.g / da.g, t.b / da.b], schiuma: [b.r / da.r, b.g / da.g, b.b / da.b] });
}
const uTempo = { value: 0 };                      // tempo del volo delle api (aggiornaNaturali, main.js)
// Api: tetraedri scuri che girano attorno al loro punto (aFase: fase e raggio), una mesh per alveare, solo da vicino.
let API = null;
function materialeApi() {
  if (API) return API;
  API = new THREE.MeshBasicMaterial({ color: 0x2a2008 });
  API.onBeforeCompile = (sh) => {
    sh.uniforms.uTempo = uTempo;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTempo;\nattribute vec3 aFase;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      float tt = uTempo * (1.4 + aFase.z * 0.6) + aFase.x;
      transformed += vec3(sin(tt) * aFase.y, sin(tt * 1.7 + aFase.x) * aFase.y * 0.5, cos(tt * 1.13) * aFase.y);`);
  };
  return API;
}
/** Tempo della corrente delle cascate (main.js, nel giro di ogni fotogramma). */
export function aggiornaNaturali(t) { uTempo.value = t; }

/**
 * Pezzo d'acqua (geometria resa non indicizzata) con i colori e la corrente dei fiumi: `alfa` (numero o fn(x, y, z, i)),
 * `chiaro` 0–1 verso il colore dei torrenti, `schiuma` (numero o fn) 0–1 verso la schiuma delle rapide, `flusso`
 * fn(x, y, z, i) → [dx·v, dz·v] (corrente, per l'attributo `flusso` dello shader dei fiumi; senza: acqua ferma).
 */
function pezzoAcqua(g0, { alfa = 0.76, chiaro = 0, schiuma = 0, flusso = null } = {}) {
  const g = g0.index ? g0.toNonIndexed() : g0;
  if (g !== g0) g0.dispose();
  const T = tinteAcqua(), p = g.attributes.position, n = p.count, col = new Float32Array(n * 4), fl = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), sch = typeof schiuma === 'function' ? schiuma(x, y, z, i) : schiuma;
    for (let c = 0; c < 3; c++) {
      const v = 1 + (T.chiaro[c] - 1) * chiaro;
      col[i * 4 + c] = v + (T.schiuma[c] - v) * sch;
    }
    col[i * 4 + 3] = Math.min(1, (typeof alfa === 'function' ? alfa(x, y, z, i) : alfa) + 0.2 * sch);
    if (flusso) fl.set(flusso(x, y, z, i), i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('flusso', new THREE.BufferAttribute(fl, 2));
  return g;
}
/** Unisce i pezzi d'acqua (pezzoAcqua) in una geometria. */
function unisciAcqua(parti) {
  if (!parti.length) return null;
  const n = parti.reduce((a, g) => a + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
  for (const [nome, k] of [['position', 3], ['color', 4], ['flusso', 2]]) {
    const a = new Float32Array(n * k);
    let o = 0;
    for (const g of parti) { a.set(g.attributes[nome].array, o); o += g.attributes[nome].array.length; }
    out.setAttribute(nome, new THREE.BufferAttribute(a, k));
  }
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

/** Disco irregolare piano (n lati, raggi `raggi[k]`) alla quota y, centro c: per specchi d'acqua. */
function discoPiano(c, raggi, y) {
  const n = raggi.length, pos = [];
  for (let k = 0; k < n; k++) {
    const a0 = k / n * Math.PI * 2, a1 = (k + 1) / n * Math.PI * 2, r0 = raggi[k], r1 = raggi[(k + 1) % n];
    pos.push(c[0], y, c[1], c[0] + Math.cos(a1) * r1, y, c[1] + Math.sin(a1) * r1, c[0] + Math.cos(a0) * r0, y, c[1] + Math.sin(a0) * r0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/**
 * Siti di prova (`?visita&centro=x,z&naturali=prova`, main.js): tutte le varianti, il masso nelle due forme, in fila
 * attorno al punto, a 40 m l'una dall'altra, su due file di sei a nord e a sud del cavaliere.
 */
export function sitiDiProva(cx, cz) {
  const elenco = VARIANTI_NATURALI.flatMap((v) => (v === 'masso' ? [[v, 'erratico'], [v, 'forato']] : [[v]]));
  return elenco.map(([variante, forma], k) => ({
    tipo: 'naturale', id: 990000 + k, variante, forma, prova: true,
    x: cx + (k % 6 - 2.5) * 40, z: cz + (k < 6 ? -32 : 32),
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
  const sempre = [], vicino = [], lontano = [], scatole = [], acque = [], api = [], sbuffi = [], ingombri = [];   // ingombri: [u, v, r, cosa] in più delle scatole   // sbuffi: [base, punti, scala]   // api: [x, y, z] centri dei voli   // acque: pezzoAcqua, in tutte e due le forme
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
  // Erba del posto (colore del terreno a 4°): per gli argini, che devono sembrare prato e non una vasca.
  try { coloreMondo(carta)(cT, sito.x, sito.z, terreno(0, 0), 4); } catch { cT.set('#5d7a34'); }
  const erbaLocale = [cT.r, cT.g, cT.b];
  /** Triangolo con la faccia verso l'alto (per i pezzi piani: acque, rive). */
  const suTri = (pos, a, b, c) => {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    pos.push(...a, ...(ny >= 0 ? b : c), ...(ny >= 0 ? c : b));
  };
  /**
   * Blocco di roccia: la `pianta` ([u, v] in giro) con la cima a `cima(u, v)` e il fondo a `fondo(u, v)`, fianchi e
   * fondo chiusi, facce girate verso fuori; `colore(x, y, z, ny)` → [r, g, b]. Restituisce la geometria colorata.
   */
  const blocco = (pianta, cima, fondo, colore) => {
    const pos = [], n = pianta.length, cima3 = pianta.map(([u, v]) => [u, cima(u, v), v]), fondo3 = pianta.map(([u, v]) => [u, fondo(u, v), v]);
    const media = (L) => L.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n, a[2] + q[2] / n], [0, 0, 0]);
    const c0 = media(cima3), f0 = media(fondo3);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      pos.push(...c0, ...cima3[j], ...cima3[i]);
      pos.push(...cima3[i], ...cima3[j], ...fondo3[j], ...cima3[i], ...fondo3[j], ...fondo3[i]);
      pos.push(...f0, ...fondo3[i], ...fondo3[j]);
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g = coloraFacce(g, colore);
    // Verso delle facce: fuori dal baricentro (la pianta può girare in un senso o nell'altro).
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
    return g;
  };
  /**
   * Specchio d'acqua ferma attorno a `c` al `livello` (segnalazione dell'utente, 17/12: l'acqua era un piano che spariva
   * nel pendio). Raggio per raggio l'acqua arriva fin dove il terreno sale sopra il livello (riva) o al raggio nominale
   * `nom[k]`: la forma segue il terreno. Attorno una striscia di fango bagnato; dove il terreno sta sotto il livello (a
   * valle) un argine d'erba largo e basso fino al prato (`argine` false: solo il fango, per chi ha già una corona di
   * sassi). Restituisce { rk (raggi dell'acqua), acqua, fango, erba } (posizioni: triangoli).
   */
  const specchio = (c, nom, livello, argine = true) => {
    const n = nom.length, rk = [], acqua = [], alfa = [], fango = [], erba = [];
    // acqua: alfa per vertice come i fiumi (FIUME_SCENA.alfa: al centro piena, verso la riva l'acqua bassa lascia il fondo)
    const A = FIUME_SCENA.alfa, aC = A[A.length >> 1], aM = A[1], aR = A[0];
    const triA = (p, q, r, ap, aq, ar) => {
      const ny = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
      if (ny >= 0) { acqua.push(...p, ...q, ...r); alfa.push(ap, aq, ar); } else { acqua.push(...p, ...r, ...q); alfa.push(ap, ar, aq); }
    };
    const dir = (k) => { const a = (k % n) / n * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; };
    for (let k = 0; k < n; k++) {
      const d = dir(k);
      let r = 0.3;
      for (let s = 0.3; s <= nom[k] + 1e-6; s += 0.2) { if (terreno(c[0] + d[0] * s, c[1] + d[1] * s) > livello - 0.03) break; r = s; }
      rk.push(r);
    }
    const P = (k, r, y) => { const d = dir(k); return [c[0] + d[0] * r, y, c[1] + d[1] * r]; };
    const anello = [];                                // per raggio: [dentro, riva, fuori]
    for (let k = 0; k < n; k++) {
      const r = rk[k], d = dir(k), tR = terreno(c[0] + d[0] * (r + 0.35), c[1] + d[1] * (r + 0.35)), cala = livello - tR;
      const w = argine && cala > 0.05 ? Math.max(1.5, cala * 3.5) : 0.35, tO = terreno(c[0] + d[0] * (r + 0.35 + w), c[1] + d[1] * (r + 0.35 + w));
      anello.push([P(k, Math.max(0.1, r - 0.15), livello + 0.02), P(k, r + 0.35, argine ? Math.max(tR + 0.02, livello + 0.03) : tR + 0.02),
        P(k, r + 0.35 + w, tO - (cala > 0.05 ? 0.04 : 0.1))]);
    }
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n, a0 = P(k, rk[k] * 0.5, livello), a1 = P(j, rk[j] * 0.5, livello), b0 = P(k, rk[k], livello), b1 = P(j, rk[j], livello);
      triA([c[0], livello, c[1]], a0, a1, aC, aM, aM); triA(a0, b0, b1, aM, aR, aR); triA(a0, b1, a1, aM, aR, aM);
      const [i0, m0, o0] = anello[k], [i1, m1, o1] = anello[j];
      suTri(fango, i0, m0, m1); suTri(fango, i0, m1, i1);
      suTri(erba, m0, o0, o1); suTri(erba, m0, o1, m1);
    }
    return { rk, acqua, alfa, fango, erba };
  };
  /** Corrente che si allarga dal punto c (acqua che sale dal fondo o schiuma che si apre), velocità v. */
  const radiale = (c, v) => (x, y, z) => { const dx = x - c[0], dz = z - c[1], l = Math.hypot(dx, dz) || 1; return [dx / l * v, dz / l * v]; };
  const geo = (pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g; };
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
    // Nodi del tronco: bozzi scuri sulla corteccia.
    for (let k = 0, n = quanti(A.nodi); k < n; k++) {
      const a = rnd() * 6.28, y = 1.2 + rnd() * (H * 0.8 - 1.2), rr = R * (y < 2 ? 1 : 0.9), g = new THREE.SphereGeometry(1, 7, 5);
      g.scale(0.25 + rnd() * 0.15, 0.35 + rnd() * 0.25, 0.4 + rnd() * 0.2); g.rotateY(-a);
      g.translate(Math.cos(a) * rr * 0.97, h0 + y, Math.sin(a) * rr * 0.97);
      sempre.push({ g: coloraFacce(g, () => varia(C.cortecciaScura, 0.12)), c: null });
    }
    // Rami grossi fino dentro la chioma; la chioma è una massa sola attorno alle loro punte, gonfiata da lobi.
    const nR = quanti(A.rami), fase = rnd() * Math.PI * 2, punte = [], rami = [];
    for (let k = 0; k < nR; k++) {
      const a = fase + (k + (rnd() - 0.5) * 0.5) / nR * Math.PI * 2, L = fra(A.ramo), su0 = 0.5 + rnd() * 0.3;
      const p0 = [Math.cos(a) * R * 0.3, h0 + H * (0.8 + rnd() * 0.15), Math.sin(a) * R * 0.3];
      const p2 = [Math.cos(a) * L, p0[1] + L * su0, Math.sin(a) * L];
      const p1 = [Math.cos(a) * L * 0.45, p0[1] + L * su0 * 0.3, Math.sin(a) * L * 0.45];
      sempre.push({ g: tubo(curva(p0, p1, p2, 5), [R * 0.55, R * 0.42, R * 0.3, R * 0.2, R * 0.12], 6), c: varia(C.corteccia, 0.1) });
      punte.push(p2); rami.push([a, L, p2]);
    }
    // La massa: un ellissoide deformato che passa per le punte dei rami (raggio ~ il ramo più lungo), sotto più piatto.
    const Lmax = Math.max(...rami.map((q) => q[1])), yM = rami.reduce((t, q) => t + q[2][1], 0) / nR + 0.4, hM = fra(A.massa);
    ingombri.push([0, 0, Lmax * 0.92 + INGOMBRO_NATURALI.chioma]);   // la chioma: nessun albero la attraversa
    const tintaM = C.chioma[Math.floor(rnd() * C.chioma.length)], fM = rnd() * 9;
    const chioma = (g, tinta) => coloraFacce(g, (x, y, z, ny) => tinta.map((v) => v * (0.62 + 0.38 * (ny * 0.5 + 0.5)) * (0.9 + rnd() * 0.2)));
    for (const [det, dove] of [[5, vicino], [2, lontano]]) {
      const g = new THREE.IcosahedronGeometry(1, det), pp = g.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), k = 1 + 0.13 * onda(x * 2.2, y * 2.2, z * 2.2, 1 + fM * 0.01);
        pp.setXYZ(i, x * k * (Lmax * 0.92), (y < 0 ? y * 0.7 : y) * k * hM, z * k * (Lmax * 0.92));
      }
      g.translate(0, yM, 0);
      dove.push({ g: chioma(g, tintaM), c: null });
    }
    // Rami minori dalle punte, appena fuori dalla massa: lì i lobi.
    for (const [a, , p2] of rami) for (const s of [-1, 1]) {
      const b = a + s * (0.5 + rnd() * 0.4), l = 1.2 + rnd() * 0.8;
      const q2 = [p2[0] + Math.cos(b) * l, p2[1] + l * 0.5, p2[2] + Math.sin(b) * l];
      vicino.push({ g: tubo([p2, q2], [R * 0.12, 0.05], 4), c: C.corteccia });
      punte.push(q2);
    }
    punte.push([0, yM + hM * 0.8, 0], [rnd() - 0.5, yM + hM * 1.1, rnd() - 0.5]);
    yield* forse();
    for (const p of punte) {
      for (let j = 0, n = quanti(A.lobi); j < n; j++) {
        const r = fra(A.lobo), c = [p[0] + (rnd() - 0.5) * 1.6, p[1] + 0.3 + rnd() * 1.2, p[2] + (rnd() - 0.5) * 1.6];
        const tinta = C.chioma[Math.floor(rnd() * C.chioma.length)];
        const lobo = (det) => {
          const g = new THREE.IcosahedronGeometry(r, det);
          const pp = g.attributes.position, f = rnd() * 9;
          for (let i = 0; i < pp.count; i++) {
            const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), k = 1 + 0.12 * onda(x, y, z, 1.1 + f * 0.01);
            pp.setXYZ(i, x * k, y * k * 0.82, z * k);
          }
          g.translate(...c);
          return chioma(g, tinta);                   // sotto più scuro (ombra propria della chioma), sopra più chiaro
        };
        vicino.push({ g: lobo(1), c: null });
        lontano.push({ g: lobo(0), c: null });
      }
      yield* forse();
    }
  } else if (V === 'masso' && (sito.forma ?? 'forato') === 'erratico') {
    // ─── Masso erratico (segnalazione dell'utente, 17/12: si vedeva solo il forato): un blocco unico di granito chiaro
    // grande come una casa, arrotondato dal ghiaccio e spaccato da piani di frattura netti; sotto quasi piatto, affondato
    // nel prato; la faccia lunga verso il centro del sito; pochi sassi staccati attorno ───
    const M = N.masso.erratico, H = fra(M.alto), W = fra(M.largo), D = fra(M.spesso);
    sposta(D / 2 + N.libero + 0.7);
    const h0 = basso(0, 0, W / 2);
    // Piani di frattura (normale, distanza dal centro sulla sfera unitaria): tagliano la cupola in facce piane.
    const tagli = Array.from({ length: quanti(M.tagli) }, () => {
      const a = rnd() * 6.28, e = -0.1 + rnd() * 0.8;
      return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), 0.72 + rnd() * 0.14];
    });
    const ang = Math.atan2(su[0], su[1]), fase = rnd() * 9;
    for (const [det, dove] of [[7, vicino], [4, lontano]]) {   // IcosahedronGeometry: 20·(det+1)² triangoli
      let g = new THREE.IcosahedronGeometry(1, det);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        for (const [nx, ny, nz, d] of tagli) {
          const s2 = x * nx + y * ny + z * nz;
          if (s2 > d) { x -= nx * (s2 - d); y -= ny * (s2 - d); z -= nz * (s2 - d); }
        }
        const k = 1 + 0.06 * onda(x * 2.5 + fase, y * 2.5, z * 2.5, 1) + 0.025 * onda(x * 7, y * 7, z * 7, 1.3);
        y = Math.max(y, -0.62);                      // sotto quasi piatto: poggia
        p.setXYZ(i, x * k * W / 2, (y * k + 0.62) * H / 1.62 - 0.45, z * k * D / 2);
      }
      g.rotateY(ang);                                // la faccia lunga (asse x) di traverso a `su`
      g.translate(0, h0, 0);
      g = coloraFacce(g, (x, y, z, ny) => {
        const m = ny > 0.6 && onda(x * 2, y, z * 2, 1.3) > 0.1 ? C.muschio : onda(x * 0.8, y * 0.8, z * 0.8, 0.7) > 0.7 ? C.lichene : C.granito;
        return m.map((v) => v * (0.88 + 0.12 * onda(x * 4, y * 4, z * 4, 1)) * (y - h0 < 0.5 ? 0.78 : 1));
      });
      dove.push({ g, c: null });
      yield* forse();
    }
    scatole.push({ cu: 0, cv: 0, au: lat[0], av: lat[1], hl: W / 2 * 0.95, hw: D / 2 * 0.95 });
    for (let k = 0, n = quanti(M.satelliti); k < n; k++) {
      const a = rnd() * 6.28, d = W * 0.55 + 0.6 + rnd() * 2, l = 0.45 + rnd() * 0.5, c = [Math.cos(a) * d, Math.sin(a) * d];
      if (Math.hypot(c[0] + o[0], c[1] + o[1]) < N.libero + l) continue;   // non sul centro del sito
      roccia(c, terreno(...c) + l * 0.2, l, { sx: 1, sy: 0.6, sz: 0.9 }, rnd() * 6.28, C.granito, sempre, 0.3);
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
    { const m = P(L / 2, 0); ingombri.push([m[0], m[1], (L + 1) / 2 + 1.2]); }   // il ripiano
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
      // Chioma (segnalazione dell'utente, 17/12: «tronco sottile con tre dischi piatti staccati»): masse schiacciate e
      // irregolari che si toccano, piegate dal vento verso valle, con i rami che le raggiungono dal fusto.
      const cima = fusto[4];
      for (let k = 0; k < 4; k++) {
        const t = k / 3, r = 1.9 - k * 0.2 + rnd() * 0.3;
        const c = [cima[0] + dir[0] * (t * 2.2 - 0.4) + (rnd() - 0.5) * 0.8, cima[1] - 0.3 - t * 1.1 + rnd() * 0.3, cima[2] + dir[1] * (t * 2.2 - 0.4) + (rnd() - 0.5) * 0.8];
        if (k) sempre.push({ g: tubo([fusto[3], [(fusto[3][0] + c[0]) / 2, c[1] - 0.2, (fusto[3][2] + c[2]) / 2], c], [0.12, 0.08, 0.05], 4), c: C.corteccia });
        for (const [det, dove] of [[1, vicino], [0, lontano]]) {
          const g = new THREE.IcosahedronGeometry(r, det), pp = g.attributes.position, f = rnd() * 5;
          for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), m = 1 + 0.16 * onda(x * 1.4 + f, y * 1.4, z * 1.4, 1); pp.setXYZ(i, x * m, y * m * 0.5, z * m); }
          g.translate(...c);
          dove.push({ g: coloraFacce(g, (x, y, z, ny) => C.pino[k % 2].map((v) => v * (0.62 + 0.38 * (ny * 0.5 + 0.5)) * (0.9 + rnd() * 0.2))), c: null });
        }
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
      // Pietra chiara (richiesta dell'utente, 18/12/2026: «più visibile da lontano»): calcare pallido che stacca sul verde,
      // chiazze di lichene giallo-arancio, poco muschio solo in cima.
      const m = ny > 0.7 && onda(x * 2, y, z * 2, 1.2) > 0.5 ? C.muschio : onda(x * 1.3, y, z, 1.1) > 0.6 ? C.licheneChiaro : C.menhir;
      return m.map((v) => v * (0.9 + rnd() * 0.16) * (y < 0.3 ? 0.85 : 1));
    });
    const ang = Math.atan2(giu[0], giu[1]), inc = fra(I.inclina) * (rnd() < 0.5 ? -1 : 1);
    for (const q of [g, gs]) { q.translate(0, 0, -S / 2); q.rotateZ(inc); q.rotateY(ang); q.translate(0, h0, 0); }
    sempre.push({ g, c: null });
    vicino.push({ g: gs, c: C.segno });
    scatole.push({ cu: 0, cv: 0, au: Math.cos(ang), av: -Math.sin(ang), hl: W / 2 + 0.1, hw: S / 2 + 0.15 });
    // Attorno al piede l'erba calpestata e rada, più chiara del prato (chi passa ci gira attorno): un cerchio irregolare
    // di ~2 m che si vede da lontano; qualche sasso piatto affondato.
    {
      const n = 16, pos = [], c0 = [0, terreno(0, 0) + 0.03, 0], rr = Array.from({ length: n }, () => fra(I.calpesto) * (0.85 + rnd() * 0.3));
      const P = (k) => { const a = (k % n) / n * Math.PI * 2, x = Math.cos(a) * rr[k % n], z = Math.sin(a) * rr[k % n]; return [x, terreno(x, z) + 0.03, z]; };
      for (let k = 0; k < n; k++) suTri(pos, [0, c0[1], 0], P(k), P(k + 1));
      ingombri.push([0, 0, Math.max(...rr)]);
      sempre.push({ g: coloraFacce(geo(pos), (x, y, z) => C.calpesto.map((v) => v * (0.88 + 0.12 * onda(x * 3, 0, z * 3, 1)))), c: null });
      for (let k = 0; k < 4; k++) {
        const a = rnd() * 6.28, d = 0.7 + rnd() * 0.9, q = [Math.cos(a) * d, Math.sin(a) * d], l = 0.18 + rnd() * 0.12;
        roccia(q, terreno(...q) - l * 0.15, l, { sx: 1, sy: 0.4, sz: 0.9 }, rnd() * 6.28, C.menhir, vicino, 0);
      }
    }
  } else if (V === 'tana') {
    // ─── Tana di lupo (segnalazione dell'utente, 17/12: «un triangolo scuro alla base di un albero caduto», non si
    // capiva): una scarpata di terra con l'erba sopra, la faccia ripida verso il centro del sito; nella faccia l'imbocco
    // scuro arrotondato sotto un orlo di terra e le radici che pendono; davanti la terra smossa con le impronte e le ossa;
    // di fianco un tronco caduto (corteccia, la sezione chiara del legno ai capi) ───
    const T = N.tana, Lx = fra(T.largo), Hh = fra(T.alto), Lz = fra(T.fondo), rB = fra(T.buca);
    sposta(Lz * 0.45 + N.libero + 2.2);
    const h0 = basso(0, 0, Lx * 0.6), ang = Math.atan2(giu[0], giu[1]);   // locale +z = verso il centro (giu)
    const zF = Lz * 0.42;                                                   // la faccia ripida, in coordinate locali
    // La scarpata: mezza ellisse deformata, il davanti tagliato quasi dritto; erba sopra, terra sulla faccia.
    {
      const g0 = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), pp = g0.attributes.position, f = rnd() * 7;
      for (let i = 0; i < pp.count; i++) {
        let x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
        const m = 1 + 0.1 * onda(x * 2 + f, y * 2, z * 2, 1);
        x *= Lx / 2 * m; y *= Hh * m; z *= Lz / 2 * m;
        if (z > zF) z = zF + (z - zF) * 0.18;                              // faccia ripida
        pp.setXYZ(i, x, y - 0.25, z);
      }
      const g = coloraFacce(g0, (x, y, z, ny) => varia(z > zF - 0.15 && ny < 0.75 ? (y < Hh * 0.5 ? C.terraScura : C.terra)
        : ny > 0.5 ? (rnd() < 0.15 ? C.muschio : erbaLocale) : C.terra, 0.1));
      g.rotateY(ang); g.translate(0, h0, 0);
      sempre.push({ g, c: null });
      scatole.push({ cu: 0, cv: 0, au: lat[0], av: lat[1], hl: Lx / 2 * 0.9, hw: Lz / 2 * 0.9 });
    }
    // L'imbocco: un arco scuro (mezza ellisse) nella faccia, l'ombra che entra a terra, l'orlo di terra sopra, le radici.
    const loc = (x, y, z) => [x * Math.cos(ang) + z * Math.sin(ang), y + h0, -x * Math.sin(ang) + z * Math.cos(ang)];
    const parti = (g) => { g.rotateY(ang); g.translate(0, h0, 0); return g; };
    {
      const g = new THREE.CircleGeometry(1, 16, 0, Math.PI);
      g.scale(rB * 1.15, rB, 1); g.translate(0, -0.12, zF + 0.04);
      sempre.push({ g: parti(g), c: C.buio });
      const o2 = new THREE.CircleGeometry(1, 12, Math.PI, Math.PI);         // l'ombra sul suolo davanti all'imbocco
      o2.rotateX(-Math.PI / 2); o2.scale(rB * 1.1, 1, rB * 0.9); o2.translate(0, -0.2, zF + 0.05);
      { const p = o2.attributes.position; for (let i = 0; i < p.count; i++) { const [u, , v] = loc(p.getX(i), 0, p.getZ(i)); p.setY(i, terreno(u, v) - h0 + 0.03); } }
      vicino.push({ g: parti(o2), c: C.buio.map((v) => v * 3) });
      const orlo = new THREE.TorusGeometry(rB * 1.12, 0.13, 5, 12, Math.PI);
      orlo.scale(1.05, 0.95, 0.8); orlo.translate(0, -0.12, zF + 0.06);
      sempre.push({ g: parti(coloraFacce(orlo, () => varia(C.terraScura, 0.1))), c: null });
      for (let k = 0; k < 6; k++) {                                           // radici che pendono sull'imbocco
        const x = (k / 5 - 0.5) * rB * 2.2, y0 = rB * 1.05 + 0.05 + rnd() * 0.15, l = 0.3 + rnd() * 0.45;
        const P = [[x, y0, zF + 0.1], [x + (rnd() - 0.5) * 0.2, y0 - l * 0.5, zF + 0.18], [x + (rnd() - 0.5) * 0.25, y0 - l, zF + 0.12]];
        vicino.push({ g: parti(tubo(P, [0.045, 0.03, 0.012], 4)), c: varia(C.radice, 0.15) });
      }
    }
    // Terra smossa a ventaglio davanti, con le impronte (coppie di macchie scure) e le ossa.
    {
      const fan = new THREE.CircleGeometry(1, 14, -1, 2);
      fan.rotateX(-Math.PI / 2); fan.rotateY(-Math.PI / 2); fan.scale(rB * 4.5, 1, rB * 3.6); fan.translate(0, 0, zF);
      const p = fan.attributes.position;
      for (let i = 0; i < p.count; i++) { const [u, , v] = loc(p.getX(i), 0, p.getZ(i)); p.setY(i, terreno(u, v) - h0 + 0.025); }
      sempre.push({ g: parti(fan), c: C.terra });
      for (let k = 0; k < 7; k++) {
        const z = zF + 0.6 + k * 0.38, x = Math.sin(k * 1.7) * 0.35 + (k % 2 ? 0.12 : -0.12);
        const g = new THREE.CircleGeometry(0.06, 6); g.rotateX(-Math.PI / 2); g.scale(1, 1, 1.3);
        const [u, , v] = loc(x, 0, z); g.translate(x, terreno(u, v) - h0 + 0.035, z);
        vicino.push({ g: parti(g), c: C.terraScura });
      }
      for (let k = 0, n = quanti(T.ossa); k < n; k++) {
        const z = zF + 0.4 + rnd() * rB * 3, x = (rnd() - 0.5) * rB * 5, l = 0.16 + rnd() * 0.22, g = new THREE.CylinderGeometry(0.02, 0.026, l, 4);
        const [u, , v] = loc(x, 0, z);
        g.rotateZ(Math.PI / 2 - 0.1); g.rotateY(rnd() * 6.28); g.translate(x, terreno(u, v) - h0 + 0.03, z);
        vicino.push({ g: parti(g), c: varia(C.osso, 0.08) });
      }
    }
    // Il tronco caduto di fianco alla scarpata: corteccia, i capi chiari del legno tagliato dal tempo.
    {
      const sg = rnd() < 0.5 ? -1 : 1, Lt = fra(T.lungo), Rt = fra(T.fusto), a0 = [sg * (Lx / 2 + Rt + 0.3), zF - 0.4], d = [0.25 * sg, -1];
      const l = Math.hypot(...d), dd = [d[0] / l, d[1] / l], pts = [];
      for (let i = 0; i <= 4; i++) {
        const x = a0[0] + dd[0] * Lt * (i / 4 - 0.5), z = a0[1] + dd[1] * Lt * (i / 4 - 0.5), [u, , v] = loc(x, 0, z);
        pts.push([x, terreno(u, v) - h0 + Rt * 0.8, z]);
      }
      sempre.push({ g: parti(tubo(pts, [Rt, Rt * 0.97, Rt * 0.92, Rt * 0.86, Rt * 0.8], 8)), c: varia(C.corteccia, 0.1) });
      for (const [q, r] of [[pts[0], Rt], [pts[4], Rt * 0.8]]) {
        const g = new THREE.CircleGeometry(r * 0.95, 8), dir3 = new THREE.Vector3(pts[4][0] - pts[0][0], pts[4][1] - pts[0][1], pts[4][2] - pts[0][2]).normalize();
        g.lookAt(q === pts[0] ? dir3.clone().negate() : dir3); g.translate(q[0] - (q === pts[0] ? dir3.x : -dir3.x) * 0.01, q[1], q[2] - (q === pts[0] ? dir3.z : -dir3.z) * 0.01);
        sempre.push({ g: parti(g), c: lin('#a88a62') });
      }
      const m = loc((pts[0][0] + pts[4][0]) / 2, 0, (pts[0][2] + pts[4][2]) / 2);
      const ax = loc(dd[0], 0, dd[1]);
      scatole.push({ cu: m[0], cv: m[2], au: ax[0], av: ax[2], hl: Lt / 2, hw: Rt + 0.1 });
    }
  } else if (V === 'polla') {
    // ─── Polla: una SORGENTE (segnalazione dell'utente, 17/12: «intendevi pozza?»). Dai testi di MISSIONI: acqua
    // limpida e fredda che sgorga fra i sassi, fa una piccola conca e si perde nell'erba; niente vapore. L'acqua esce da
    // una fessura fra due rocce muschiose a monte e cade schiumando nella conca; sul fondo ribolle (anelli che si
    // allargano dal punto dove sale); la conca ha una corona di sassi e se ne va a valle in un rivolo lungo, fra
    // crescione e felci (il verde vivo la fa notare) ───
    const P = N.polla, R = fra(P.raggio);
    sposta(R + 2.2);
    const nom = Array.from({ length: 14 }, () => R * (0.85 + rnd() * 0.3));
    const livello = terreno(0, 0) + 0.1, sp = specchio([0, 0], nom, livello, false), rk = sp.rk;
    const rDi = (a) => rk[Math.round(((a / (Math.PI * 2)) % 1 + 1) % 1 * 14) % 14];
    acque.push(pezzoAcqua(geo(sp.acqua), { alfa: (x, y, z, i) => sp.alfa[i], chiaro: 1 }));
    ingombri.push([0, 0, Math.max(...rk) + INGOMBRO_NATURALI.acqua, 'tutto']);
    vicino.push({ g: geo(sp.fango), c: C.fango });
    // Fondo di ciottoli e sabbia sotto l'acqua chiara.
    {
      const g = new THREE.CircleGeometry(R * 1.02, 16, 0, Math.PI * 2);
      g.rotateX(-Math.PI / 2);
      const pp = g.attributes.position;
      for (let i = 0; i < pp.count; i++) pp.setY(i, Math.min(livello - 0.05, terreno(pp.getX(i), pp.getZ(i)) + 0.03) - 0.12 * (1 - Math.hypot(pp.getX(i), pp.getZ(i)) / R));
      vicino.push({ g: coloraFacce(g, (x, y, z) => (onda(x * 4, 0, z * 4, 1) > 0.3 ? C.ciottoli : C.sabbia).map((v) => v * (0.75 + 0.25 * onda(x * 9, 1, z * 9, 1)))), c: null });
    }
    // Il punto dove l'acqua sale dal fondo: anelli chiari che si allargano (schiuma radiale dello shader).
    {
      const c = [giu[0] * R * 0.15, giu[1] * R * 0.15];
      const g = discoPiano(c, Array.from({ length: 10 }, () => 0.42 + rnd() * 0.12), livello + 0.008);
      acque.push(pezzoAcqua(g, { alfa: 0.5, chiaro: 1, schiuma: 0.3, flusso: radiale(c, 1.2) }));
    }
    // Corona di sassi, più grossi a valle (tengono l'acqua), un varco verso valle per il rivolo, nessuno davanti alla fessura.
    const varco = Math.atan2(giu[1], giu[0]), fessura = Math.atan2(su[1], su[0]);
    for (let k = 0, n = quanti(P.sassi); k < n; k++) {
      const a = k / n * Math.PI * 2 + rnd() * 0.2, dA = Math.abs(Math.atan2(Math.sin(a - varco), Math.cos(a - varco)));
      if (dA < 0.32 || Math.abs(Math.atan2(Math.sin(a - fessura), Math.cos(a - fessura))) < 0.5) continue;
      const r0 = rDi(a), c = [Math.cos(a) * (r0 + 0.15), Math.sin(a) * (r0 + 0.15)];
      const valle = Math.max(0, Math.cos(a - varco)), l = 0.3 + rnd() * 0.25 + valle * 0.25;
      roccia(c, Math.max(terreno(...c), livello - 0.2) + l * 0.15, l, { sx: 1, sy: 0.65, sz: 0.9 }, rnd() * 6.28, C.ciottoli, l > 0.45 ? sempre : vicino, 0.55);
    }
    // La sorgente: due rocce muschiose a monte con la fessura fra loro, una terza sopra dietro; dalla fessura l'acqua
    // esce a 0,5 m e cade in un nastro schiumoso nella conca, con la schiuma dove tocca.
    {
      const r0 = rDi(fessura), f = [su[0] * (r0 + 0.55), su[1] * (r0 + 0.55)], hF = Math.max(terreno(...f), livello);
      for (const sgn of [-1, 1]) {
        const c = [f[0] + lat[0] * sgn * 0.62 + su[0] * 0.15, f[1] + lat[1] * sgn * 0.62 + su[1] * 0.15];
        roccia(c, hF + 0.2, 0.72 + rnd() * 0.12, { sx: 0.8, sy: 1, sz: 1 }, rnd() * 6.28, pietraLocale, sempre, 0.6);
      }
      const cT2 = [su[0] * (r0 + 1.35), su[1] * (r0 + 1.35)];
      roccia(cT2, Math.max(terreno(...cT2), hF) + 0.55, 1.05, { sx: 1.2, sy: 0.85, sz: 1 }, rnd() * 6.28, pietraLocale, sempre, 0.6);
      scatole.push({ cu: su[0] * (r0 + 0.9), cv: su[1] * (r0 + 0.9), au: lat[0], av: lat[1], hl: 1.4, hw: 0.9 });
      // Il getto: nastro largo 30 cm che esce dalla fessura e cade a parabola nella conca (v cresce verso valle).
      const pos = [], uv = [], w = 0.15, yA = hF + 0.5;
      const Pq = (t, s2) => { const d = 0.75 - t * 0.85, y = yA - (yA - livello) * t * t; return [su[0] * (r0 + d) + lat[0] * s2 * w * (1 + t * 0.4), y, su[1] * (r0 + d) + lat[1] * s2 * w * (1 + t * 0.4), t * 1.2]; };
      for (let i = 0; i < 6; i++) {
        const a0 = Pq(i / 6, -1), a1 = Pq(i / 6, 1), b0 = Pq((i + 1) / 6, -1), b1 = Pq((i + 1) / 6, 1);
        for (const [q, s2] of [[a0, -1], [b0, -1], [b1, 1], [a0, -1], [b1, 1], [a1, 1]]) { pos.push(q[0], q[1], q[2]); uv.push(s2 * w, q[3]); }
      }
      acque.push(pezzoAcqua(geo(pos), { alfa: 0.85, chiaro: 1, schiuma: 0.6, flusso: () => [-su[0] * 2, -su[1] * 2] }));
      sbuffi.push([[su[0] * (r0 - 0.1), livello + 0.05, su[1] * (r0 - 0.1)], 4, 0.45]);
      const cS = [su[0] * (r0 - 0.15), su[1] * (r0 - 0.15)];
      acque.push(pezzoAcqua(discoPiano(cS, Array.from({ length: 8 }, () => 0.3 + rnd() * 0.1), livello + 0.012), { alfa: 0.6, chiaro: 1, schiuma: 0.8, flusso: radiale(cS, 1.5) }));
    }
    // Rivolo a valle dal varco: nastro d'acqua che corre (schiuma verso valle) seguendo il terreno, sassolini ai lati,
    // l'erba bagnata e il crescione.
    {
      const L = fra(P.rivolo), pts = [], r0 = rDi(varco);
      let y = livello;
      for (let i = 0; i <= 10; i++) {
        const t = r0 - 0.25 + L * i / 10, w = i ? Math.sin(i * 1.1 + rnd()) * 0.3 : 0, c = [giu[0] * t + lat[0] * w, giu[1] * t + lat[1] * w];
        y = Math.min(y, terreno(...c) + 0.04);
        pts.push([c[0], i ? y : livello + 0.004, c[1]]);
      }
      const pos = [], fango = [], sc = [];
      let lungo = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const [a, b] = [pts[i], pts[i + 1]], w0 = 0.17 + 0.04 * Math.sin(i), w1 = 0.17 + 0.04 * Math.sin(i + 1), l = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const A0 = [a[0] - lat[0] * w0, a[1], a[2] - lat[1] * w0], A1 = [a[0] + lat[0] * w0, a[1], a[2] + lat[1] * w0];
        const B0 = [b[0] - lat[0] * w1, b[1], b[2] - lat[1] * w1], B1 = [b[0] + lat[0] * w1, b[1], b[2] + lat[1] * w1];
        pos.push(...A0, ...B0, ...B1, ...A0, ...B1, ...A1);
        sc.push(-w0, lungo, -w1, lungo + l, w1, lungo + l, -w0, lungo, w1, lungo + l, w0, lungo);
        lungo += l;
        const F = (q, k) => [q[0] - lat[0] * k, terreno(q[0] - lat[0] * k, q[2] - lat[1] * k) + 0.015, q[2] - lat[1] * k];
        if (i) fango.push(...F(a, 0.5), ...F(b, 0.5), ...F(b, -0.5), ...F(a, 0.5), ...F(b, -0.5), ...F(a, -0.5));
        if (i && rnd() < 0.7) {                          // sassolini sul bordo
          const sg = rnd() < 0.5 ? -1 : 1, q = [b[0] + lat[0] * sg * (w1 + 0.08), b[2] + lat[1] * sg * (w1 + 0.08)];
          roccia(q, terreno(...q) + 0.03, 0.12 + rnd() * 0.08, { sx: 1, sy: 0.6, sz: 0.9 }, rnd() * 6.28, C.ciottoli, vicino, 0.4);
        }
      }
      acque.push(pezzoAcqua(geo(pos), { alfa: 0.7, chiaro: 1, schiuma: 0.08, flusso: () => [giu[0] * 1.3, giu[1] * 1.3] }));
      vicino.push({ g: geo(fango), c: C.fango });
      for (let i = 1; i < pts.length; i += 2) {           // crescione: cuscinetti verde vivo ai lati
        for (const sgn of [-1, 1]) {
          if (rnd() < 0.35) continue;
          const q = [pts[i][0] + lat[0] * sgn * (0.35 + rnd() * 0.2), pts[i][2] + lat[1] * sgn * (0.35 + rnd() * 0.2)];
          const g2 = new THREE.SphereGeometry(0.28 + rnd() * 0.15, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2);
          g2.scale(1, 0.45, 1); g2.translate(q[0], terreno(...q) - 0.02, q[1]);
          vicino.push({ g: g2, c: varia(C.crescione, 0.12) });
        }
      }
    }
    // Felci attorno alla corona (verde vivo, si nota), non sul rivolo.
    for (let k = 0, n = quanti(P.felci); k < n; k++) {
      const a = rnd() * 6.28, d = R + 0.8 + rnd() * 1.4, c = [Math.cos(a) * d, Math.sin(a) * d], h = terreno(...c);
      if (Math.cos(a - varco) > 0.8) continue;
      for (let f = 0; f < 6; f++) {
        const g = new THREE.ConeGeometry(0.11, 0.75 + rnd() * 0.35, 3, 1, true), b = f / 6 * 6.28 + rnd() * 0.4;
        g.translate(0, 0.38, 0); g.rotateZ(0.75 + rnd() * 0.25); g.rotateY(b); g.scale(1, 1, 0.45); g.translate(c[0], h, c[1]);
        (f < 3 ? sempre : vicino).push({ g, c: varia(C.felce, 0.12) });
      }
    }
  } else if (V === 'cascata') {
    // ─── Cascata (testi: «l'acqua salta da una lastra di roccia in una pozza verde»): dal ciglio del torrente
    // (sito.ciglio, sito.dir, generatore di MONDO) un blocco di roccia piano in cima, che sporge di 25 cm sopra la pozza
    // e risale a monte finché incontra il terreno; l'acqua ci scorre sopra, si stacca dal labbro e cade (v cresce verso
    // valle: la schiuma scende), schiuma e nebbia di spruzzi al piede, pareti di massi ai lati che toccano il blocco. Il
    // centro del sito sta sulla riva della pozza: lì niente collisioni. Sul piano (prova) il blocco alza da sé il salto ───
    const K = N.cascata, W = fra(K.largo);
    const dir = Array.isArray(sito.dir) && Math.hypot(...sito.dir) > 0 ? sito.dir.map((v) => v / Math.hypot(...sito.dir)) : giu;
    // Senza ciglio (pagina di prova) come il generatore: il centro 7 m a valle del ciglio e `lato` m di fianco.
    const cg = Array.isArray(sito.ciglio) ? [sito.ciglio[0] - sito.x, sito.ciglio[1] - sito.z]
      : [lat[0] * K.lato - dir[0] * 7, lat[1] * K.lato - dir[1] * 7];
    const tr = [-dir[1], dir[0]], Q = (d, t) => [cg[0] + dir[0] * d + tr[0] * t, cg[1] + dir[1] * d + tr[1] * t];
    const dDi = (u, v) => (u - cg[0]) * dir[0] + (v - cg[1]) * dir[1];
    // La pozza tocca il piede del salto (segnalazione dell'utente: «scollegata dal punto di caduta»): il centro a Rp·0,75
    // dal labbro e il livello sopra il terreno sia lì sia al piede del getto, così l'acqua copre il punto di caduta.
    // Gradino vero nel torrente (scelta dell'utente; ACQUE #687, scena.js): `quoteCascata(carta, sito)` → { labbro,
    // pozza, salto, fondo } in quote assolute: il pelo cade tutto al ciglio, la pozza è l'acqua del torrente (qui non si
    // disegna), la lastra sporge `K.sporge` m oltre il ciglio e copre la parete del letto (larga una cella del terreno);
    // il blocco è corto (il torrente arriva da sé, il velo d'acqua sulla lastra fa da ponte). Senza (mondi vecchi, pagina
    // di prova): il salto fisso, il pelo poco sopra il terreno, il blocco che risale a monte.
    let q = null;
    try { q = carta && typeof SCENA_MONDO.quoteCascata === 'function' ? SCENA_MONDO.quoteCascata(carta, sito) : null; } catch { q = null; }
    const vero = !!q && Number.isFinite(q.labbro) && Number.isFinite(q.pozza) && q.labbro > q.pozza;
    const fronte = vero ? K.sporge : 0.25, Rp = fra(K.pozza), cP = Q(fronte + Rp * 0.75, 0);
    const yPozza = vero ? q.pozza : Math.max(terreno(...cP), terreno(...Q(0.8, 0))) + 0.08;
    const yLabbro = vero ? q.labbro : Math.max(terreno(...Q(-0.8, 0)) + 0.1, yPozza + K.salto), H = yLabbro - yPozza;
    // A monte il blocco arriva fin dove il terreno raggiunge la sua cima (fra K.monte m); col gradino vero solo la lastra.
    let Lb = vero ? 1.2 : K.monte[0];
    while (!vero && Lb < K.monte[1] && terreno(...Q(-Lb, 0)) < yLabbro - 0.2) Lb += 0.5;
    const cima = (d) => (vero ? yLabbro + 0.02 : yLabbro + 0.05 * Math.max(0, -d)), larga = W / 2 + 0.8;
    {
      const pianta = [];
      for (let i = 0; i <= 6; i++) pianta.push(Q(-Lb + (Lb + fronte) * i / 6, larga * (i < 6 ? 0.9 + rnd() * 0.2 : 1)));
      for (let i = 1; i < 6; i++) { const t = larga - 2 * larga * i / 6; pianta.push(Q(fronte + (Math.abs(t) > W / 2 + 0.1 ? (rnd() - 0.5) * 0.3 : 0), t)); }
      for (let i = 6; i >= 0; i--) pianta.push(Q(-Lb + (Lb + fronte) * i / 6, -larga * (i < 6 ? 0.9 + rnd() * 0.2 : 1)));
      for (let i = 1; i < 4; i++) pianta.push(Q(-Lb - 0.3 - rnd() * 0.4, -larga + 2 * larga * i / 4));
      const g = blocco(pianta, (u, v) => cima(dDi(u, v)), (u, v) => Math.min(terreno(u, v), yPozza) - 0.7, (x, y, z, ny) => {
        const strato = 0.82 + 0.18 * Math.sin(y * 3.1 + onda(x, 0, z, 0.5));
        const m = ny > 0.7 ? (Math.abs((x - cg[0]) * tr[0] + (z - cg[1]) * tr[1]) < W / 2 + 0.1 ? C.bagnata : rnd() < 0.4 ? C.muschio : pietraLocale)
          : dDi(x, z) > fronte - 0.05 && y < yLabbro - 0.2 ? pietraLocale.map((v) => v * 0.62) : pietraLocale;
        return m.map((v) => v * strato * (0.9 + rnd() * 0.15));
      });
      sempre.push({ g, c: null });
      const m = Q(-Lb / 2 + fronte / 2, 0);
      scatole.push({ cu: m[0], cv: m[1], au: dir[0], av: dir[1], hl: (Lb + fronte) / 2, hw: larga });
    }
    // Il torrente arriva da monte fra i sassi: due o tre rocce in fondo al blocco.
    for (let k = 0; k < 3; k++) {
      const c = Q(-Lb - 0.2 - rnd() * 0.6, (k - 1) * (W / 2 + 0.3)), r = 0.7 + rnd() * 0.35;
      roccia(c, Math.max(terreno(...c), cima(-Lb) - 0.2) + r * 0.25, r, { sx: 1, sy: 0.7, sz: 1 }, rnd() * 6.28, pietraLocale, sempre, 0.5);
    }
    // Pareti ai lati: massi grandi a gradoni, muschiosi, addosso al blocco (a monte alti fino sopra la lastra).
    for (const sgn of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const d = -Lb * 0.8 + k * (Lb * 0.8 + 1.4) / 3, c = Q(d, sgn * (larga + 0.35 + rnd() * 0.3)), r = 1.1 + rnd() * 0.4;
        const y = k < 3 ? cima(d) + 0.35 - r * 0.45 : Math.max(terreno(...c), yPozza) + r * 0.35;
        roccia(c, y, r, { sx: 1, sy: 0.85, sz: 1 }, rnd() * 6.28, pietraLocale, sempre, 0.5);
        // Sotto, altri massi fino al suolo o al pelo della pozza (il salto vero arriva a 9 m).
        for (let yy = y - r * 0.95, j = 0; j < 8 && yy + r * 0.2 > Math.max(terreno(...c), yPozza - 0.6); yy -= r * 0.95, j++) {
          roccia(c, yy, r * (0.9 + rnd() * 0.15), { sx: 1, sy: 0.85, sz: 1 }, rnd() * 6.28, pietraLocale, sempre, 0.3);
        }
        scatole.push({ cu: c[0], cv: c[1], au: dir[0], av: dir[1], hl: r * 0.8, hw: r * 0.8 });
      }
    }
    yield* forse();
    // L'acqua: il velo sulla lastra da monte al labbro, poi il getto che si stacca e cade a parabola, più largo in basso,
    // bombato al centro. `v` (aScorre) cresce sempre verso valle: la schiuma dello shader scende.
    {
      const nx = 7, pos = [], uv = [];
      for (let i = 0; i + 1 < nx; i++) {
        const s0 = (i / (nx - 1) - 0.5) * W, s1 = ((i + 1) / (nx - 1) - 0.5) * W;
        for (let j = 0; j < 4; j++) {
          const d0 = -Lb + 0.3 + (Lb - 0.3 + fronte) * j / 4, d1 = -Lb + 0.3 + (Lb - 0.3 + fronte) * (j + 1) / 4;
          const q = (d, t) => { const p = Q(d, t); return [p[0], cima(d) + 0.03, p[1], t, d + Lb]; };
          for (const v of [q(d0, s0), q(d1, s0), q(d1, s1), q(d0, s0), q(d1, s1), q(d0, s1)]) { pos.push(v[0], v[1], v[2]); uv.push(v[3], v[4]); }
        }
      }
      const g = geo(pos);
      acque.push(pezzoAcqua(g, { alfa: 0.8, chiaro: 1, schiuma: 0.2, flusso: () => [dir[0] * 1.8, dir[1] * 1.8] }));
      const ny = 10, gp = [], gu = [], v0 = Lb + fronte;
      const P3 = (i, j) => {
        const s2 = i / (nx - 1) - 0.5, t = j / (ny - 1), w = W * (1 + 0.15 * t);
        const d = fronte + 0.75 * Math.sqrt(t) * (1 + 0.2 * (1 - 4 * s2 * s2)), y = yLabbro + 0.03 - (H + 0.08) * (t * t * 0.35 + t * 0.65);
        const q = Q(d, s2 * w);
        return [q[0], y, q[1], s2 * w, v0 + t * H];
      };
      for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
        const a = P3(i, j), b = P3(i + 1, j), c = P3(i + 1, j + 1), d = P3(i, j + 1);
        for (const v of [a, b, c, a, c, d]) { gp.push(v[0], v[1], v[2]); gu.push(v[3], v[4]); }
      }
      acque.push(pezzoAcqua(geo(gp), { alfa: 0.9, chiaro: 1, schiuma: (x, y, z, i) => 0.5 + 0.45 * Math.min(1, (gu[i * 2 + 1] - v0) / H), flusso: () => [dir[0] * 2.5, dir[1] * 2.5] }));
    }
    // La pozza verde (specchio: segue il terreno), la schiuma dove il getto la tocca, la nebbia di spruzzi al piede.
    const nomP = Array.from({ length: 14 }, () => Rp * (0.85 + rnd() * 0.3)), sp = specchio(cP, nomP, yPozza);
    // Col gradino vero la pozza è l'acqua del torrente (ACQUE): qui solo la schiuma e gli sbuffi.
    if (!vero) {
      acque.push(pezzoAcqua(geo(sp.acqua), { alfa: (x, y, z, i) => sp.alfa[i], chiaro: 0.6 }));
      ingombri.push([cP[0], cP[1], Math.max(...sp.rk) + INGOMBRO_NATURALI.acqua, 'tutto']);
      sempre.push({ g: geo(sp.fango), c: C.erbaBagnata(erbaLocale) }, { g: geo(sp.erba), c: erbaLocale });
    }
    {
      const c = Q(fronte + 0.75, 0), g = discoPiano(c, Array.from({ length: 10 }, () => W * 0.55 + rnd() * 0.3), yPozza + 0.02);
      acque.push(pezzoAcqua(g, { alfa: 0.7, chiaro: 1, schiuma: 0.85, flusso: radiale(c, 1.8) }));
      // Nebbia di spruzzi al piede: gli sbuffi dei salti dei fiumi (acqua.js, creaSbuffi), tre gruppi lungo la larghezza.
      for (const t of [-W * 0.3, 0, W * 0.3]) { const q = Q(fronte + 0.6, t); sbuffi.push([[q[0], yPozza + 0.25, q[1]], CASCATE.sbuffi, 0.9 + 0.35 * W / 2 + 0.12 * H]); }
    }
    // Massi muschiosi attorno alla pozza, felci.
    for (let k = 0, n = quanti(K.massi); k < n; k++) {
      const a = k / n * Math.PI * 2 + rnd() * 0.3, r0 = sp.rk[Math.round(k / n * 14) % 14] + 0.6, c = [cP[0] + Math.cos(a) * r0, cP[1] + Math.sin(a) * r0], l = 0.35 + rnd() * 0.55;
      if (dDi(...c) < fronte + 0.3) continue;              // non sotto il getto né dentro il blocco
      if (Math.hypot(c[0], c[1]) < N.libero + l) continue; // non sul centro del sito
      roccia(c, Math.max(terreno(...c), yPozza) + l * 0.2, l, { sx: 1, sy: 0.6, sz: 0.9 }, rnd() * 6.28, pietraLocale, l > 0.6 ? sempre : vicino, 0.6);
    }
    for (let k = 0; k < 5; k++) {
      const sgn = k % 2 ? 1 : -1, c = Q(-0.5 + rnd() * 4, sgn * (larga + 2.2 + rnd())), h = terreno(...c);
      for (let f = 0; f < 5; f++) {
        const g = new THREE.ConeGeometry(0.11, 0.8 + rnd() * 0.4, 3, 1, true), b = f / 5 * 6.28 + rnd() * 0.4;
        g.translate(0, 0.4, 0); g.rotateZ(0.75 + rnd() * 0.25); g.rotateY(b); g.scale(1, 1, 0.45); g.translate(c[0], h, c[1]);
        vicino.push({ g, c: varia(C.felce, 0.12) });
      }
    }
  } else if (V === 'stagno') {
    // ─── Stagno (testi: «acqua scura e ferma, orlata di canne»): specchio scuro che segue il terreno (specchio: riva
    // dove il terreno sale, argine d'erba a valle), canneti a ciuffi nell'acqua bassa, alti 1,4–2,3 m (si vedono da
    // lontano), ninfee sull'acqua ───
    const S = N.stagno, R = fra(S.raggio);
    sposta(R + 2);
    const n = 20, nom = Array.from({ length: n }, (_, k) => R * (0.8 + 0.25 * Math.sin(k * 0.9 + rnd() * 2) + rnd() * 0.15));
    const livello = terreno(0, 0) + S.sopra, sp = specchio([0, 0], nom, livello);
    acque.push(pezzoAcqua(geo(sp.acqua), { alfa: (x, y, z, i) => sp.alfa[i] }));
    ingombri.push([0, 0, Math.max(...sp.rk) + INGOMBRO_NATURALI.acqua, 'tutto'], [0, 0, R * 1.05 + 3]);   // acqua e argine
    sempre.push({ g: geo(sp.fango), c: C.erbaBagnata(erbaLocale) }, { g: geo(sp.erba), c: erbaLocale });
    // Dove sta l'acqua (per canne e ninfee): raggio dell'acqua nella direzione dell'angolo a.
    const rDi = (a) => sp.rk[Math.round(((a / (Math.PI * 2)) % 1 + 1) % 1 * n) % n];
    // Canneti: ciuffi nell'acqua bassa vicino alla riva (fra il 60 e il 95% del raggio) e sulla riva bagnata (40 cm).
    for (let k = 0, nc = quanti(S.canneti); k < nc; k++) {
      const a = (k + rnd() * 0.6) / nc * Math.PI * 2, r0 = rDi(a);
      if (r0 < 1.2) continue;
      const cc = [Math.cos(a) * r0 * 0.85, Math.sin(a) * r0 * 0.85];
      if (Math.hypot(cc[0] + o[0], cc[1] + o[1]) < N.libero + 0.5) continue;   // non sul centro del sito
      for (let j = 0, m = quanti(S.canne); j < m; j++) {
        const b = a + (rnd() - 0.5) * 0.9 / r0, rb = rDi(b), rr = rnd() < 0.25 ? rb + 0.05 + rnd() * 0.35 : rb * (0.6 + rnd() * 0.35);
        const q = [Math.cos(b) * rr, Math.sin(b) * rr], alt = 1.4 + rnd() * 0.9, h = Math.min(livello, terreno(...q)) - 0.1;
        const g = new THREE.ConeGeometry(0.025, alt, 3, 1, true);
        g.translate(0, alt / 2, 0); g.rotateX((rnd() - 0.5) * 0.25); g.rotateZ((rnd() - 0.5) * 0.25); g.translate(q[0], h, q[1]);
        sempre.push({ g, c: varia(C.canna[j % 3], 0.1) });
        if (rnd() < 0.3) {
          const p = new THREE.CylinderGeometry(0.045, 0.045, 0.22, 5);
          p.translate(q[0], h + alt * 0.8, q[1]);
          vicino.push({ g: p, c: C.pannocchia });
        }
      }
    }
    // Ninfee: dischi verdi con lo spicchio tagliato, appena sopra l'acqua, dentro la riva.
    for (let k = 0, nn = quanti(S.ninfee); k < nn; k++) {
      const a = rnd() * 6.28, d = rnd() * rDi(a) * 0.7, r = 0.22 + rnd() * 0.15;
      if (rDi(a) - d < r + 0.2) continue;
      const g = new THREE.CircleGeometry(r, 9, 0.3, Math.PI * 2 - 0.6);
      g.rotateX(-Math.PI / 2); g.rotateY(rnd() * 6.28); g.translate(Math.cos(a) * d, livello + 0.015, Math.sin(a) * d);
      vicino.push({ g, c: varia(C.ninfea, 0.15) });
    }
  } else if (V === 'radura') {
    // ─── Radura (segnalazione dell'utente, 17/12: «rovi e funghi sembrano elementi sconnessi buttati sul prato»): uno
    // spiazzo chiuso da un anello di alberi (il margine del bosco, anche dove il bosco non c'è), erba alta fra gli alberi
    // e verso il bordo, rovi carichi di more lungo il margine, al centro un cerchio di funghi chiari e un ceppo coi porcini,
    // fiori. Si legge da dentro come una stanza nel bosco ───
    const D = N.radura, fase = rnd() * 6.28;
    // Lo spiazzo: un cerchio e tre lobi a caso (bordo irregolare); oltre, il bosco del mondo si mescola all'anello.
    ingombri.push([0, 0, fra(INGOMBRO_NATURALI.radura)]);
    for (let k = 0; k < 3; k++) { const a = fase + k * 2.1 + rnd(), d = 4 + rnd() * 2; ingombri.push([Math.cos(a) * d, Math.sin(a) * d, 4.5 + rnd() * 2]); }
    // Anello di alberi: tronco e chioma a tre masse che si toccano; un varco verso valle (da lì si entra).
    const varco = Math.atan2(giu[1], giu[0]), nA = quanti(D.alberi);
    for (let k = 0; k < nA; k++) {
      const a = fase + (k + rnd() * 0.5) / nA * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - varco), Math.cos(a - varco))) < 0.35) continue;
      const d = fra(D.anello), c = [Math.cos(a) * d, Math.sin(a) * d], h = basso(c[0], c[1], 0.5), Ht = 4 + rnd() * 2.5, Rt = 0.22 + rnd() * 0.12;
      const cima = [c[0] + (rnd() - 0.5) * 0.6, h + Ht, c[1] + (rnd() - 0.5) * 0.6];
      sempre.push({ g: tubo([[c[0], h - 0.3, c[1]], [c[0], h + Ht * 0.5, c[1]], cima], [Rt * 1.2, Rt * 0.9, Rt * 0.55], 6), c: varia(C.corteccia, 0.12) });
      scatole.push({ cu: c[0], cv: c[1], au: 1, av: 0, hl: Rt + 0.1, hw: Rt + 0.1 });
      const tinta = C.chioma[k % 3];
      for (let j = 0; j < 3; j++) {
        const r = 1.7 + rnd() * 0.8, q = [cima[0] + (j ? Math.cos(j * 2.1 + a) * 1.2 : 0), cima[1] + (j ? -0.6 : 0.8) + rnd() * 0.4, cima[2] + (j ? Math.sin(j * 2.1 + a) * 1.2 : 0)];
        for (const [det, dove] of [[1, vicino], [0, lontano]]) {
          const g = new THREE.IcosahedronGeometry(r, det), pp = g.attributes.position, f = rnd() * 6;
          for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), m = 1 + 0.13 * onda(x * 1.3 + f, y * 1.3, z * 1.3, 1); pp.setXYZ(i, x * m, y * m * 0.85, z * m); }
          g.translate(...q);
          dove.push({ g: coloraFacce(g, (x, y, z, ny) => tinta.map((v) => v * (0.62 + 0.38 * (ny * 0.5 + 0.5)) * (0.9 + rnd() * 0.2))), c: null });
        }
      }
      yield* forse();
    }
    // Rovi lungo il margine, davanti agli alberi: macchie basse scure con le more nere (qualcuna rossa).
    for (let k = 0, nR = quanti(D.rovi); k < nR; k++) {
      const a = fase + (k + 0.5 + rnd() * 0.4) / nR * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - varco), Math.cos(a - varco))) < 0.4) continue;
      const d = fra(D.margine), c = [Math.cos(a) * d, Math.sin(a) * d], h = basso(c[0], c[1], 1), lobi = [];
      for (let j = 0, nl = quanti(D.lobi); j < nl; j++) {
        const s2 = (j / Math.max(1, nl - 1) - 0.5) * 3.2, q = [c[0] - Math.sin(a) * s2 + (rnd() - 0.5) * 0.6, c[1] + Math.cos(a) * s2 + (rnd() - 0.5) * 0.6];
        const r = 0.65 + rnd() * 0.4, y = h + r * 0.3;
        lobi.push([q[0], y, q[1], r]);
        const g = new THREE.IcosahedronGeometry(r, 1), tinta = C.rovo[j % 3], pp = g.attributes.position;
        for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), yy = pp.getY(i), z = pp.getZ(i), f = 1 + 0.18 * onda(x * 2, yy * 2, z * 2, 1.3); pp.setXYZ(i, x * f, yy * f * 0.7, z * f); }
        g.translate(q[0], y, q[1]);
        sempre.push({ g: coloraFacce(g, (x, yy, z, ny) => tinta.map((v) => v * (0.7 + 0.3 * (ny * 0.5 + 0.5)) * (0.9 + rnd() * 0.2))), c: null });
      }
      scatole.push({ cu: c[0], cv: c[1], au: -Math.sin(a), av: Math.cos(a), hl: 1.9, hw: 0.8 });
      for (let m = 0, nm = quanti(D.more); m < nm; m++) {
        const L = lobi[Math.floor(rnd() * lobi.length)], th = a + Math.PI + (rnd() - 0.5) * 2.2, ph = 0.3 + rnd() * 1;   // dal lato della radura
        const pt = [L[0] + Math.cos(th) * Math.sin(ph) * L[3] * 1.02, L[1] + Math.cos(ph) * L[3] * 0.72, L[2] + Math.sin(th) * Math.sin(ph) * L[3] * 1.02];
        const g = new THREE.OctahedronGeometry(0.055 + rnd() * 0.015, 0);
        g.translate(...pt);
        vicino.push({ g, c: rnd() < 0.8 ? C.mora : C.moraAcerba });
      }
      yield* forse();
    }
    // Erba alta: ciuffi di fili (triangoli sottili) fra il centro e il margine, più fitti verso il bordo; non sul centro.
    {
      const pos = [];
      for (let k = 0, n = quanti(D.erba); k < n; k++) {
        const a = rnd() * 6.28, d = 3.5 + Math.sqrt(rnd()) * 7.5, c = [Math.cos(a) * d, Math.sin(a) * d], h = terreno(...c) - 0.03;
        for (let f = 0; f < 5; f++) {
          const b = rnd() * 6.28, alt = 0.5 + rnd() * 0.45, pie = 0.035, cl = 0.12 + rnd() * 0.15;
          const p0 = [c[0] + Math.cos(b + 1.57) * pie, h, c[1] + Math.sin(b + 1.57) * pie], p1 = [c[0] - Math.cos(b + 1.57) * pie, h, c[1] - Math.sin(b + 1.57) * pie];
          pos.push(...p0, ...p1, c[0] + Math.cos(b) * cl, h + alt, c[1] + Math.sin(b) * cl);
          pos.push(...p1, ...p0, c[0] + Math.cos(b) * cl, h + alt, c[1] + Math.sin(b) * cl);    // tutte e due le facce
        }
      }
      vicino.push({ g: coloraFacce(geo(pos), (x, y, z) => erbaLocale.map((v, i) => v * (1.05 + 0.25 * onda(x * 3, 0, z * 3, 1)) * (i === 2 ? 0.8 : 1))), c: null });
    }
    // Ceppo con i porcini, a mezza via fra il centro e il margine.
    const fungo = (x, y, z, s2, colCap, dove = vicino) => {
      const st = new THREE.CylinderGeometry(0.05 * s2, 0.07 * s2, 0.14 * s2, 6);
      st.translate(x, y + 0.07 * s2, z);
      dove.push({ g: st, c: C.gambo });
      const cap = new THREE.SphereGeometry(0.11 * s2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
      cap.scale(1, 0.6, 1); cap.translate(x, y + 0.13 * s2, z);
      dove.push({ g: cap, c: varia(colCap, 0.1) });
    };
    {
      const a = fase + 0.9, c = [Math.cos(a) * 5, Math.sin(a) * 5], h = terreno(...c), R = 0.45 + rnd() * 0.15;
      const prof = [[R * 1.25, -0.2], [R * 1.1, 0.1], [R, 0.45], [R * 0.95, 0.62]].map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(prof, 10);
      g.translate(c[0], h, c[1]);
      sempre.push({ g: coloraFacce(g, () => varia(C.corteccia, 0.12)), c: null });
      const top = new THREE.CircleGeometry(R * 0.95, 10); top.rotateX(-Math.PI / 2); top.translate(c[0], h + 0.62, c[1]);
      sempre.push({ g: top, c: lin('#8a6a44') });
      scatole.push({ cu: c[0], cv: c[1], au: 1, av: 0, hl: R + 0.1, hw: R + 0.1 });
      for (let k = 0, n = quanti(D.funghi); k < n; k++) {
        const b = rnd() * 6.28, rr = R * 1.15 + rnd() * 0.5, s2 = 1.1 + rnd() * 0.9;
        fungo(c[0] + Math.cos(b) * rr, terreno(c[0] + Math.cos(b) * rr, c[1] + Math.sin(b) * rr), c[1] + Math.sin(b) * rr, s2, C.cappello[k % 3]);
      }
    }
    // Cerchio di funghi chiari al centro della radura (il cuore dello spiazzo; si vede bene, chiari sul verde).
    {
      const cc = [giu[0] * 0.5, giu[1] * 0.5], r = 1.3 + rnd() * 0.4;
      for (let k = 0, n = quanti(D.cerchio); k < n; k++) {
        const b = k / n * 6.28 + rnd() * 0.2, x = cc[0] + Math.cos(b) * r, z = cc[1] + Math.sin(b) * r;
        fungo(x, terreno(x, z), z, 0.8 + rnd() * 0.4, C.funghetto);
      }
    }
    // Fiori sparsi nell'erba della radura.
    for (let k = 0, n = quanti(D.fiori); k < n; k++) {
      const a = rnd() * 6.28, d = 1 + rnd() * 8, x = Math.cos(a) * d, z = Math.sin(a) * d, g = new THREE.IcosahedronGeometry(0.06, 0);
      g.scale(1, 0.5, 1); g.translate(x, terreno(x, z) + 0.28 + rnd() * 0.12, z);
      vicino.push({ g, c: C.fiori[k % 3] });
    }
  } else if (V === 'alveare') {
    // ─── Alveare: tronco morto chiaro e cavo, spezzato in cima, la spaccatura scura con i favi, le api, il miele ───
    const A = N.alveare, H = fra(A.alto), R = fra(A.raggio);
    sposta(R * 1.3 + N.libero + 0.6);
    const h0 = basso(0, 0, R) + 0.05;
    // Tronco: profilo che si stringe poco; la cima spezzata a punte (vertici dell'ultimo anello a quote diverse).
    const prof = [[R * 1.3, -0.6], [R * 1.15, 0.2], [R, 1.2], [R * 0.93, H * 0.6], [R * 0.86, H]].map(([r, y]) => new THREE.Vector2(r, y));
    const tr = new THREE.LatheGeometry(prof, 14);
    {
      const p = tr.attributes.position, f = rnd() * 6;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
        const k = 1 + 0.07 * Math.sin(a * 6 + y * 0.5 + f);
        const punta = y > H - 0.01 ? (Math.sin(a * 3 + f) * 0.5 + 0.5) * 1.6 - 0.8 + (rnd() - 0.5) * 0.4 : 0;
        p.setXYZ(i, x * k, y + h0 + punta, z * k);
      }
    }
    const fess = Math.atan2(giu[1], giu[0]);                    // la spaccatura guarda il centro del sito
    sempre.push({ g: coloraFacce(tr, (x, y, z) => {
      const a = Math.atan2(z, x), vic = Math.abs(Math.atan2(Math.sin(a - fess), Math.cos(a - fess)));
      return varia(y - h0 < 0.8 ? C.mortoScuro : vic < 0.25 && y - h0 > 2 && y - h0 < 3.1 ? C.mortoScuro : C.morto, 0.08);
    }), c: null });
    // Dentro cavo: un disco nero sotto la cima spezzata.
    { const g = new THREE.CircleGeometry(R * 0.78, 12); g.rotateX(-Math.PI / 2); g.translate(0, h0 + H - 0.5, 0); sempre.push({ g, c: C.buio }); }
    scatole.push({ cu: 0, cv: 0, au: su[0], av: su[1], hl: R * 1.25, hw: R * 1.25 });
    // La spaccatura e i favi (segnalazione dell'utente, 17/12: «un pannello enorme di 2 m dentro la corteccia»): una
    // fessura scura stretta (60 cm) verso il centro e, appena sotto, un grappolo di favi FUORI dal tronco, ~50 cm: lastre
    // a lente dorate appese in parallelo, di taglio rispetto alla corteccia, come i favi scoperti; il miele che cola, le api.
    {
      const y0 = h0 + 2.3, d = [Math.cos(fess), Math.sin(fess)], t = [-d[1], d[0]], rr = R * 0.93;
      const P = (s2, y, w) => [d[0] * (rr + 0.03) + t[0] * s2 * w, y, d[1] * (rr + 0.03) + t[1] * s2 * w];
      const pos = [];
      for (let i = 0; i < 4; i++) {
        const ya = y0 + 0.6 * i / 4, yb = y0 + 0.6 * (i + 1) / 4, wa = 0.07 * Math.sin(Math.PI * i / 4) + 0.015, wb = 0.07 * Math.sin(Math.PI * (i + 1) / 4) + 0.015;
        pos.push(...P(-1, ya, wa), ...P(1, ya, wa), ...P(1, yb, wb), ...P(-1, ya, wa), ...P(1, yb, wb), ...P(-1, yb, wb));
      }
      sempre.push({ g: geo(pos), c: C.buio });
      const n = 6, rot = Math.atan2(d[0], d[1]);
      for (let k = 0; k < n; k++) {
        const s2 = (k - (n - 1) / 2) * 0.075, h = 0.2 + 0.1 * Math.sin(Math.PI * (k + 0.5) / n) + rnd() * 0.04, sp2 = 0.13 + 0.05 * Math.sin(Math.PI * (k + 0.5) / n);
        const fv = new THREE.SphereGeometry(1, 8, 6);
        fv.scale(0.032, h, sp2); fv.rotateY(rot);
        fv.translate(d[0] * (rr + sp2 * 0.8) + t[0] * s2, y0 - 0.05 - h * 0.95, d[1] * (rr + sp2 * 0.8) + t[1] * s2);
        vicino.push({ g: coloraFacce(fv, () => varia(C.favo, 0.1)), c: null });
      }
      const yM = y0 - 0.45, mi = tubo([[d[0] * (rr + 0.12), yM, d[1] * (rr + 0.12)], [d[0] * (rr + 0.1), yM - 0.35, d[1] * (rr + 0.1)], [d[0] * (rr + 0.06), yM - 0.7, d[1] * (rr + 0.06)]], [0.025, 0.02, 0.01], 4);
      vicino.push({ g: mi, c: C.miele });
      api.push([d[0] * (rr + 0.45), y0 - 0.2, d[1] * (rr + 0.45)]);
    }
    // Un ramo morto spezzato e funghi a mensola sul tronco.
    {
      const a = fess + Math.PI * 0.7, b = [Math.cos(a), Math.sin(a)], y = h0 + H * 0.6;
      sempre.push({ g: tubo([[b[0] * R * 0.8, y, b[1] * R * 0.8], [b[0] * (R + 1.6), y + 1.1, b[1] * (R + 1.6)]], [0.22, 0.08], 5), c: C.morto });
      for (let k = 0; k < 4; k++) {
        const aa = fess + 1.4 + k * 0.35, g = new THREE.CylinderGeometry(0.22, 0.2, 0.06, 8, 1, false, 0, Math.PI);
        g.rotateY(-aa + Math.PI / 2); g.translate(Math.cos(aa) * R * 0.95, h0 + 0.7 + k * 0.32, Math.sin(aa) * R * 0.95);
        vicino.push({ g, c: lin('#b89a6a') });
      }
    }
  }
  yield;
  // La forma costruita attorno a `o` si porta al suo posto rispetto al centro del sito.
  if (o[0] || o[1]) {
    const fatte = new Set();
    for (const q of [...sempre, ...vicino, ...lontano]) if (!fatte.has(q.g)) { q.g.translate(o[0], 0, o[1]); fatte.add(q.g); }
    for (const b of scatole) { b.cu += o[0]; b.cv += o[1]; }
    for (const q of ingombri) { q[0] += o[0]; q[1] += o[1]; }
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
    if (api.length) {
      // Api: NATURALI.alveare.api tetraedri per sciame, ognuno col suo volo (aFase: fase, raggio, velocità).
      const pos = [], fase = [], n = N.alveare.api;
      for (const c of api) for (let k = 0; k < n; k++) {
        const g = new THREE.TetrahedronGeometry(0.035), p = g.attributes.position;
        const cx = c[0] + o[0] + (rnd() - 0.5) * 0.8, cy = c[1] - hC + (rnd() - 0.5) * 1.2, cz = c[2] + o[1] + (rnd() - 0.5) * 0.8;
        const f = [rnd() * 6.28, 0.25 + rnd() * 0.6, rnd()];
        for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) + cx, p.getY(i) + cy, p.getZ(i) + cz); fase.push(...f); }
        g.dispose();
      }
      const ga = new THREE.BufferGeometry();
      ga.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      ga.setAttribute('aFase', new THREE.Float32BufferAttribute(fase, 3));
      ga.boundingSphere = new THREE.Sphere(new THREE.Vector3(api[0][0] + o[0], api[0][1] - hC, api[0][2] + o[1]), 3);
      const gruppo = new THREE.Group();
      gruppo.add(mV, new THREE.Mesh(ga, materialeApi()));
      lod.addLevel(gruppo, 0);
      misure.chiamateVicino = 1;
    } else lod.addLevel(mV, 0);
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
  // Acque: una mesh sola, uguale da vicino e da lontano (fuori dal LOD), alla quota del sito come il resto.
  if (acque.length) {
    if (o[0] || o[1]) for (const g of acque) g.translate(o[0], 0, o[1]);
    const hC = terreno(0, 0), geoA = unisciAcqua(acque);
    geoA.translate(0, -hC, 0);
    const mA = new THREE.Mesh(geoA, materialeAcqua());
    mA.name = `${object.name}-acqua`;
    mA.position.set(ox, hC, oz);
    mA.renderOrder = 1;                              // dopo i solidi (trasparente)
    object.add(mA);
    misure.chiamate++;
    misure.triangoli += geoA.attributes.position.count / 3;
    misure.triangoliLontano += geoA.attributes.position.count / 3;
    for (const g of acque) g.dispose();
  }
  // Sbuffi d'acqua nebulizzata (cascata, sorgente): gli stessi dei salti dei fiumi (acqua.js), animati nello shader.
  if (sbuffi.length) {
    const hC = terreno(0, 0), base = [], fase = [], dir = [], scala = [];
    for (const [[x, y, z], n, sc] of sbuffi) for (let k = 0; k < n; k++) {
      const a = k * 2.39996 + x, r = 0.4 + 0.6 * (((k * 7 + n) % 11) / 11);
      base.push(x + o[0], y - hC, z + o[1]); fase.push((k * 0.618034 + rnd() * 0.3) % 1);
      dir.push(Math.cos(a) * r, 0.2 + 0.4 * r, Math.sin(a) * r); scala.push(sc);
    }
    misure.chiamate++;
    if (typeof document !== 'undefined') {              // la tessitura dello spruzzo è una tela (non in Node)
      const p = creaSbuffi(base, fase, dir, scala);
      p.position.set(ox, hC, oz);
      p.renderOrder = 2;
      object.add(p);
    }
  }
  // Niente «porte»: il punto dove si preme E è il centro del sito (MISSIONI, js/data/naturali.js).
  // Ingombro per la vegetazione del mondo (liberaVegetazione): le scatole e gli ingombri della variante, nel blocco.
  const liberi = [...scatole.map((b) => [ox + b.cu, oz + b.cv, Math.hypot(b.hl, b.hw) + INGOMBRO_NATURALI.margine]),
    ...ingombri.map(([u, v, r, cosa]) => (cosa ? [ox + u, oz + v, r, cosa] : [ox + u, oz + v, r]))];
  return { tipo: 'naturale', sito, object, solidi,
    spingiFuori: spintaDaScatole(scatole, ox, oz, N.raggio + 20), quotaSuolo, liberi,
    dentro: () => false, aggiornaLuci: () => {}, sorgenti: [], misure, raggio: N.raggio, edifici: [] };
}
