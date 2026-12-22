// Knight Dawn — cartelli di legno lungo le strade (richiesta dell'utente, 29/11/2026; stile in docs/ESPLORAZIONE_3D.md,
// «Cartelli»). Pochi e al posto giusto: ai crocevia di maestre e carrarecce un palo con un braccio a freccia per strada
// (la meta vera di quella strada e le miglia lungo la strada, in numeri romani), all'arrivo a città, rocche, monasteri e
// villaggi grandi una tavola con il nome; ai crocevia maggiori, a volte, una maestà di pietra. Legno sbozzato, scritte
// incise scure in Cinzel; si leggono da 6–10 m (lettere di ~12 cm), con E il testo intero.
//
// Due parti: cartelliCarta (dati, una volta per Carta, coordinate del mondo) e creaCartelli (mesh del blocco: una per il
// legno e la pietra, una per le facce scritte, con tutti i testi del blocco in un'unica immagine).

import * as THREE from 'three';
import { trattiStrade } from '../mondo/strade.js';
import { nomeCartello, nomeCompleto } from '../mondo/nomi.js';
import { approdiCarta, pontileScena } from '../mondo/scena.js';
import { SUOLO_PROVA, creaPiedeMura } from './edifici3d.js';

export const CARTELLI = {
  miglio: 1480,                 // m in un miglio (il miglio romano, quello dei cartelli medievali italiani)
  cerca: 26000,                 // m: fin dove si cerca la meta di un braccio, lungo le strade
  // m: fin dove un braccio propone una meta, secondo la classe della sua strada (le mete lontane solo sulle principali;
  // una meta già indicata da un cartello prima resta anche oltre, fino all'arrivo)
  raggio: { maestra: 26000, carrareccia: 14000, mulattiera: 6000 },
  vuoto: 2,                     // × raggio, per la meta più vicina di un palo che altrimenti resterebbe senza
  scosta: 6.5,                  // m dal centro del crocevia al palo (fuori dalla carreggiata)
  // m dalla meta, lungo la strada, alla tavola. Rocche e città: la strada comincia alla porta del borgo, e la tavola sta
  // pochi metri prima, oltre la rampa (richiesta dell'utente, 05/12/2026: prima era a 110–160 m e non si vedeva).
  ingresso: { rocca: 16, citta: 18, monastero: 90, villaggio: 150 },
  lato: 4.6,                    // m dalla mezzeria della strada alla tavola d'ingresso (a lato della carreggiata)
  maesta: 0.45,                 // probabilità di una maestà a un crocevia con almeno due maestre o carrarecce
  bracci: 4,                    // al più tanti bracci per palo
  palo: { alto: 2.35, raggio: [0.075, 0.095] },
  braccio: { lungo: [1.3, 1.6], alto: 0.26, spesso: 0.045, quote: [1.92, 1.64, 1.36, 1.08], punta: 0.2 },
  tavola: { lungo: 1.25, alto: 0.34, quota: 1.45 },
  colori: { legno: [0.42, 0.33, 0.24], legnoScuro: [0.3, 0.23, 0.17], pietra: [0.55, 0.52, 0.47], pietraScura: [0.38, 0.35, 0.31] },
};
const PESO = { citta: 3, rocca: 2.2, monastero: 1.8, villaggio: 1 };
const RANGO = { maestra: 3, carrareccia: 2, mulattiera: 1, sentiero: 0 };

/** Numero romano (1…39). */
export function romano(n) {
  let s = '';
  for (const [v, l] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += l; n -= v; }
  return s;
}
/** Distanza come la scrive un cartello: «MEZZO MIGLIO», «I MIGLIO», «III MIGLIA». */
export function miglia(metri) {
  const m = metri / CARTELLI.miglio;
  if (m < 0.75) return 'MEZZO MIGLIO';
  const n = Math.max(1, Math.min(39, Math.round(m)));
  return `${romano(n)} ${n === 1 ? 'MIGLIO' : 'MIGLIA'}`;
}

function hash(a, b) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// ─── Dati: cartelli della Carta (coordinate del mondo, m) ────────────────
const _cache = new WeakMap();

/**
 * Cartelli della Carta: [{ tipo: 'palo', x, z, bracci: [{ dx, dz, nome, distanza, completo }], maesta: {x, z} | null }
 * | { tipo: 'tavola', x, z, dx, dz (verso cui guarda la faccia), nome, completo }]. Una volta per Carta.
 */
export function cartelliCarta(carta) {
  let out = _cache.get(carta);
  if (out) return out;
  out = [];
  _cache.set(carta, out);
  const S = carta.strade, K = CARTELLI, C = carta.cella;
  if (!S?.rami?.length) return out;
  const chiave = (x, y) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  // Percorso in metri di ogni ramo: il tracciato fine dei suoi tratti, se c'è, altrimenti la rete.
  const perRamo = new Map();
  for (const t of trattiStrade(carta)) {
    if (!perRamo.has(t.ramo)) perRamo.set(t.ramo, { x: [], z: [] });
    const P = perRamo.get(t.ramo), xs = t.fine ? t.fine.x : t.px, zs = t.fine ? t.fine.z : t.pz;
    for (let i = P.x.length ? 1 : 0; i < xs.length; i++) { P.x.push(xs[i]); P.z.push(zs[i]); }
  }
  const lunghezza = (P) => { let l = 0; for (let i = 1; i < P.x.length; i++) l += Math.hypot(P.x[i] - P.x[i - 1], P.z[i] - P.z[i - 1]); return l; };
  // Nodi del grafo (capi dei rami) e mete con un nome.
  const vicini = new Map(), capi = new Map();
  S.rami.forEach((r) => {
    if (r.tolto) return;                                           // ramo tolto (strade.js, togliDoppie)
    const n = r.x.length, a = chiave(r.x[0], r.y[0]), b = chiave(r.x[n - 1], r.y[n - 1]);
    const P = perRamo.get(r.id) ?? { x: Array.from(r.x, (v) => v * C), z: Array.from(r.y, (v) => v * C) };
    const L = lunghezza(P);
    for (const [da, a2, inizio] of [[a, b, true], [b, a, false]]) {
      if (!vicini.has(da)) vicini.set(da, []);
      vicini.get(da).push({ ramo: r, altro: a2, metri: L, P, inizio });
    }
    capi.set(a, { x: r.x[0] * C, z: r.y[0] * C });
    capi.set(b, { x: r.x[n - 1] * C, z: r.y[n - 1] * C });
  });
  const mete = new Map();
  for (const n of S.nodi ?? []) {
    let l = null;
    if (n.tipo === 'rocca' && n.luogo !== undefined) l = carta.luoghi?.[n.luogo];
    else if (n.tipo === 'villaggio' && n.sito !== undefined) l = carta.siti?.[n.sito];
    const nome = nomeCartello(l);
    if (!nome) continue;
    const tipo = l.tipo === 'citta' || l.tipo === 'monastero' ? l.tipo : n.tipo === 'rocca' ? 'rocca' : 'villaggio';
    mete.set(chiave(n.x, n.y), { nome, completo: nomeCompleto(l) ?? l.nome, tipo, peso: PESO[tipo] });
  }
  // Percorsi verso ogni meta (richiesta dell'utente, 21/12/2026: «indicati a svariati km di distanza e poi non più
  // avvicinandosi»): da ogni meta, lungo strade e mulattiere (non i sentieri), l'albero dei cammini più brevi fino a
  // `cerca` m; oltre un'altra rocca, città o monastero non si passa. In ogni nodo: la distanza e il ramo che porta alla
  // meta. Un cartello che indica la meta lungo un ramo la indica per il cammino più breve, e la distanza cala a ogni passo.
  const verso = new Map();                                       // meta → Map(nodo → { d, e })
  for (const [km, m] of mete) {
    const T = new Map([[km, { d: 0, e: null }]]), coda = [[0, km]], fatti = new Set();
    while (coda.length) {
      let k = 0;
      for (let i = 1; i < coda.length; i++) if (coda[i][0] < coda[k][0]) k = i;
      const [d, nodo] = coda.splice(k, 1)[0];
      if (fatti.has(nodo)) continue;
      fatti.add(nodo);
      const mn = mete.get(nodo);
      if (nodo !== km && mn && mn.tipo !== 'villaggio') continue;
      for (const e of vicini.get(nodo) ?? []) {
        if ((RANGO[e.ramo.classe] ?? 0) < 1) continue;
        const nd = d + e.metri;
        if (nd > K.cerca || nd >= (T.get(e.altro)?.d ?? Infinity)) continue;
        // il ramo dal nodo vicino verso questo: lo stesso, visto dall'altro capo
        const ritorno = (vicini.get(e.altro) ?? []).find((f) => f.ramo === e.ramo && f.altro === nodo);
        T.set(e.altro, { d: nd, e: ritorno });
        coda.push([nd, e.altro]);
      }
    }
    verso.set(km, T);
  }
  /** Punto a `s` m dal capo (dal nodo verso l'interno del ramo) e la direzione lì. */
  const lungo = (e, s) => {
    const P = e.P, n = P.x.length, idx = (i) => (e.inizio ? i : n - 1 - i);
    let fatto = 0;
    for (let i = 1; i < n; i++) {
      const ax = P.x[idx(i - 1)], az = P.z[idx(i - 1)], bx = P.x[idx(i)], bz = P.z[idx(i)], l = Math.hypot(bx - ax, bz - az);
      if (fatto + l >= s || i === n - 1) {
        const t = l > 0 ? Math.min(1, (s - fatto) / l) : 0;
        return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: l > 0 ? (bx - ax) / l : 1, dz: l > 0 ? (bz - az) / l : 0, fine: fatto + l < s };
      }
      fatto += l;
    }
    return null;
  };
  // Pali ai crocevia: dove si incontrano tre o più rami e passa almeno una mulattiera (richiesta dell'utente, 21/12/2026:
  // più cartelli, anche agli incroci delle mulattiere), non nelle mete.
  const pali = new Map();
  for (const [k, lista] of vicini) {
    if (lista.length < 3 || mete.has(k)) continue;
    const ranghi = lista.map((e) => RANGO[e.ramo.classe] ?? 0).sort((a, b) => b - a);
    if (ranghi[0] < 1) continue;
    pali.set(k, { lista, ranghi, mete: new Map() });                // meta → { d, e }
  }
  // Mete proposte a ogni palo: per ogni braccio la migliore per distanza / importanza, la più vicina e la rocca (città,
  // monastero) più vicina, entro il raggio
  // della classe del braccio (`raggio`: lontano solo sulle strade principali). Poi, dalla più importante, ognuna si
  // accetta solo se c'è posto (`bracci`) su tutti i pali del suo cammino, e lì si scrive: avvicinandosi la meta resta.
  const proposte = [];
  for (const [k, Pl] of pali) {
    const perBraccio = new Map();
    for (const [km, T] of verso) {
      const v = T.get(k);
      if (!v?.e || v.d > (K.raggio[v.e.ramo.classe] ?? 0)) continue;
      const m = mete.get(km), l = perBraccio.get(v.e) ?? [];
      l.push({ km, m, d: v.d });
      perBraccio.set(v.e, l);
    }
    for (const l of perBraccio.values()) {
      const rocche = l.filter((c) => c.m.tipo !== 'villaggio');
      const scelte = new Set([l.reduce((a, c) => (c.d / c.m.peso < a.d / a.m.peso ? c : a)), l.reduce((a, c) => (c.d < a.d ? c : a)),
        ...(rocche.length ? [rocche.reduce((a, c) => (c.d < a.d ? c : a))] : [])]);
      for (const c of scelte) proposte.push({ k, km: c.km, d: c.d, peso: c.m.peso });
    }
  }
  proposte.sort((a, b) => a.d / a.peso - b.d / b.peso || a.d - b.d);
  // Secondo giro, per i pali rimasti vuoti (nessuna meta nel raggio dei loro bracci): la meta più vicina, fino a `cerca`.
  const vuoti = [];
  for (const [k] of pali) {
    let best = null;
    for (const [km, T] of verso) { const v = T.get(k); if (v?.e && (!best || v.d < best.d)) best = { k, km, d: v.d, peso: mete.get(km).peso }; }
    if (best) vuoti.push({ ...best, vuoto: true });
  }
  for (const p of [...proposte, ...vuoti]) {
    if (p.vuoto && pali.get(p.k).mete.size) continue;
    const T = verso.get(p.km), cammino = [];
    for (let nodo = p.k, passi = 0; nodo !== p.km && passi < 500; passi++) {
      const v = T.get(nodo);
      if (!v?.e) break;
      if (pali.has(nodo)) cammino.push([nodo, v]);
      nodo = v.e.altro;
    }
    // Su ogni palo del cammino: posto libero, e la meta entro il raggio della classe del braccio di lì (più largo, `vuoto`,
    // per i pali che altrimenti resterebbero senza).
    const f = p.vuoto ? K.vuoto : 1;
    if (cammino.some(([nodo, v]) => { const M = pali.get(nodo).mete;
      return (!M.has(p.km) && M.size >= K.bracci) || v.d > f * (K.raggio[v.e.ramo.classe] ?? 0); })) continue;
    for (const [nodo, v] of cammino) pali.get(nodo).mete.set(p.km, v);
  }
  for (const [k, Pl] of pali) {
    if (!Pl.mete.size) continue;
    const { lista, ranghi } = Pl, P = capi.get(k);
    const dirs = lista.map((e) => { const p = lungo(e, 22); return p ? Math.atan2(p.z - P.z, p.x - P.x) : 0; });
    const unici = [...Pl.mete].map(([km, v]) => {
      const m = mete.get(km), i = lista.indexOf(v.e);
      return { dx: Math.cos(dirs[i]), dz: Math.sin(dirs[i]), nome: m.nome, distanza: miglia(v.d), completo: m.completo, metri: v.d,
        peso: m.peso, classe: v.e.ramo.classe };
    });
    unici.sort((a, c) => c.peso - a.peso || a.metri - c.metri);
    // Il palo nel varco più largo fra le strade, a `scosta` m dal centro.
    const ang = [...dirs].sort((a, b) => a - b);
    let largo = -1, mezzo = 0;
    for (let i = 0; i < ang.length; i++) {
      const a = ang[i], b = i + 1 < ang.length ? ang[i + 1] : ang[0] + 2 * Math.PI;
      if (b - a > largo) { largo = b - a; mezzo = (a + b) / 2; }
    }
    const x = P.x + Math.cos(mezzo) * K.scosta, z = P.z + Math.sin(mezzo) * K.scosta;
    // Maestà dall'altra parte del varco, ai crocevia maggiori, per caso.
    let maesta = null;
    if (ranghi[1] >= 2 && hash(Math.round(P.x), Math.round(P.z)) < K.maesta) {
      let secondo = -1, m2 = mezzo + Math.PI;
      for (let i = 0; i < ang.length; i++) {
        const a = ang[i], b = i + 1 < ang.length ? ang[i + 1] : ang[0] + 2 * Math.PI, c = (a + b) / 2;
        if (b - a > secondo && Math.abs(Math.atan2(Math.sin(c - mezzo), Math.cos(c - mezzo))) > 0.9) { secondo = b - a; m2 = c; }
      }
      maesta = { x: P.x + Math.cos(m2) * (K.scosta + 1.5), z: P.z + Math.sin(m2) * (K.scosta + 1.5), verso: m2 + Math.PI };
    }
    out.push({ tipo: 'palo', x, z, bracci: unici.slice(0, K.bracci), maesta });
  }
  // Tavole all'arrivo: sulle due strade più importanti che entrano nella meta.
  for (const [k, m] of mete) {
    const lista = [...(vicini.get(k) ?? [])].filter((e) => (RANGO[e.ramo.classe] ?? 0) >= 1)
      .sort((a, b) => (RANGO[b.ramo.classe] ?? 0) - (RANGO[a.ramo.classe] ?? 0)).slice(0, 2);
    for (const e of lista) {
      const s = K.ingresso[m.tipo] ?? 120;
      if (e.metri < s + 40) continue;
      const p = lungo(e, s);
      if (!p || p.fine) continue;
      const lato = hash(Math.round(p.x), Math.round(p.z)) < 0.5 ? 1 : -1;
      out.push({ tipo: 'tavola', x: p.x - p.dz * K.lato * lato, z: p.z + p.dx * K.lato * lato, dx: p.dx, dz: p.dz, nome: m.nome, completo: m.completo });
    }
  }
  return out;
}

// ─── Testi: un'unica immagine per blocco ─────────────────────────────────
const FONT = 'Cinzel';
let fontPronto = false;
const attesaFont = typeof document !== 'undefined' && document.fonts?.load
  ? document.fonts.load(`600 64px ${FONT}`).then(() => { fontPronto = true; }, () => {}) : Promise.resolve();
const SLOT = { w: 512, h: 128 };

function disegnaLegno(g, x, y, w, h, seme) {
  g.fillStyle = '#a5875d';
  g.fillRect(x, y, w, h);
  // venature: righe lunghe e sottili, un poco ondulate
  for (let k = 0; k < 9; k++) {
    const yy = y + h * hash(seme, k * 3 + 1), a = 0.08 + 0.1 * hash(seme, k * 3 + 2);
    g.strokeStyle = `rgba(70, 48, 26, ${a})`;
    g.lineWidth = 1 + 2 * hash(seme, k * 3 + 3);
    g.beginPath(); g.moveTo(x, yy);
    for (let t = 1; t <= 8; t++) g.lineTo(x + w * t / 8, yy + Math.sin(t * 1.3 + k) * 3);
    g.stroke();
  }
  g.strokeStyle = 'rgba(60, 40, 22, 0.45)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
}

function scrivi(g, testo, cx, cy, maxW, px) {
  let size = px;
  g.font = `600 ${size}px ${FONT}, Georgia, serif`;
  while (g.measureText(testo).width > maxW && size > 18) { size -= 2; g.font = `600 ${size}px ${FONT}, Georgia, serif`; }
  // incisa: un filo chiaro sotto, il segno scuro sopra
  g.fillStyle = 'rgba(235, 215, 175, 0.35)'; g.fillText(testo, cx + 1.5, cy + 2);
  g.fillStyle = '#2b1b0e'; g.fillText(testo, cx, cy);
}

/** Disegna tutte le scritte nella tela (slot da SLOT.w × SLOT.h, due colonne). */
function disegnaTela(tela, voci) {
  const g = tela.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  voci.forEach((v, i) => {
    const x = (i % 2) * SLOT.w, y = Math.floor(i / 2) * SLOT.h;
    disegnaLegno(g, x, y, SLOT.w, SLOT.h, i * 131 + 7);
    if (v.distanza) {
      scrivi(g, v.nome, x + SLOT.w * 0.47, y + SLOT.h * 0.38, SLOT.w * 0.84, 60);
      scrivi(g, v.distanza, x + SLOT.w * 0.47, y + SLOT.h * 0.78, SLOT.w * 0.8, 34);
    } else scrivi(g, v.nome, x + SLOT.w / 2, y + SLOT.h / 2, SLOT.w * 0.9, 66);
  });
}

// ─── Geometria ───────────────────────────────────────────────────────────
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

/** Raccoglie geometrie non indicizzate con un colore per vertice, poi le unisce in una. */
function raccoglitore() {
  const pos = [], nor = [], col = [];
  return {
    aggiungi(geo, matrice, colore) {
      const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(matrice);
      g.computeVertexNormals();
      const P = g.attributes.position.array, N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
      for (let i = 0; i < P.length / 3; i++) col.push(colore[0], colore[1], colore[2]);
      geo.dispose(); if (g !== geo) g.dispose();
    },
    geometria() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return g;
    },
    vuoto: () => pos.length === 0,
  };
}
const matrice = (x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).clone();
const tinta = (c, v) => [c[0] * v, c[1] * v, c[2] * v];

/** Freccia (sagoma piatta) lunga L, alta H, spessa D, lungo +X dall'origine, centrata in Y e Z. */
function geoFreccia(L, H, D, punta) {
  const s = new THREE.Shape();
  s.moveTo(0, -H / 2); s.lineTo(L - punta, -H / 2); s.lineTo(L, 0); s.lineTo(L - punta, H / 2); s.lineTo(0, H / 2); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false });
  g.translate(0, 0, -D / 2);
  return g;
}

// ─── «Al traghetto» (richiesta dell'utente) ───────────────────────────────
// Agli approdi (js/mondo/scena.js, approdiCarta; tratte di carta.traghetti): una tavola dove il pontile tocca terra,
// «AL TRAGHETTO» e sotto «PER <luogo dall'altra parte>», e più indietro un palo a un braccio che punta al pontile. Per
// le rotte di mare «AL PORTO», per i barcaioli «AL BARCAIOLO». Si calcolano per blocco (il pontile vuole il rilievo fine).
export const CARTELLI_APPRODO = { tavola: 7, palo: 45, lato: 2.6 };

function cartelliApprodi(carta, cx, cz, half) {
  const out = [], K = CARTELLI_APPRODO, tratte = carta.traghetti ?? [];
  const altroLato = (a) => {
    for (const t of tratte) {
      const b = t.a === a ? t.b : t.b === a ? t.a : null;
      if (!b) continue;
      const l = b.sorta === 'rocca' ? carta.luoghi?.[b.sito] : b.sorta === 'villaggio' ? carta.siti?.[b.sito] : null;
      return { t, nome: nomeCartello(l), completo: nomeCompleto(l) ?? l?.nome ?? null };
    }
    return { t: null, nome: null, completo: null };
  };
  for (const ap of approdiCarta(carta)) {
    const a = ap.a;
    if (Math.abs(a.px - cx) > half + 60 || Math.abs(a.pz - cz) > half + 60) continue;
    const S = ap.tipo === 'pontile' ? pontileScena(carta, ap) : null;
    const x0 = S ? S.x : a.px, z0 = S ? S.z : a.pz, vx = S ? S.vx : a.vx, vz = S ? S.vz : a.vz;
    if (!Number.isFinite(x0) || !Number.isFinite(vx)) continue;
    const { t, nome, completo } = altroLato(a);
    const cosa = t?.tipo === 'mare' ? 'AL PORTO' : t?.tipo === 'barcaiolo' || ap.tipo !== 'pontile' ? 'AL BARCAIOLO' : 'AL TRAGHETTO';
    const per = nome ? `PER ${nome}` : null;
    const testo = `${cosa[0]}${cosa.slice(1).toLowerCase()}${completo ? ` per ${completo}` : ''}`;
    // tavola a terra, accanto all'attacco del pontile, la faccia verso terra (verso chi arriva)
    out.push({ tipo: 'tavola', x: x0 - vx * K.tavola - vz * K.lato, z: z0 - vz * K.tavola + vx * K.lato, dx: -vx, dz: -vz,
      nome: cosa, riga2: per, completo: testo, approdo: true });
    // palo più indietro, con il braccio verso il pontile
    out.push({ tipo: 'palo', x: x0 - vx * K.palo + vz * K.lato, z: z0 - vz * K.palo - vx * K.lato, approdo: true,
      bracci: [{ dx: vx, dz: vz, nome: cosa, distanza: per ?? '', completo: testo, metri: K.palo, peso: 1 }], maesta: null });
  }
  return out;
}

/**
 * Cartelli del blocco (centro cx, cz del mondo; lato 2·half), appoggiati su `altezza(x, z)` (coordinate locali).
 * @returns {{ oggetto: THREE.Group, voci: {x, z, testo}[], misure: object, libera(): void }}
 */
export function creaCartelli(carta, cx, cz, half, altezza) {
  const K = CARTELLI, gruppo = new THREE.Group();
  gruppo.name = 'cartelli';
  const lista = [...cartelliCarta(carta), ...cartelliApprodi(carta, cx, cz, half)]
    .filter((c) => Math.abs(c.x - cx) < half - 2 && Math.abs(c.z - cz) < half - 2);
  const legno = raccoglitore(), facce = { pos: [], nor: [], uv: [] }, voci = [], scritte = [];
  const lineePiede = [];                                // maestà: fascia al piede (?suolo=prova)
  const faccia = (L, H, mat, slot, dorso) => {
    // quad sulla faccia (+Z, o −Z per il dorso) che copre la parte rettangolare della tavola
    const g = new THREE.PlaneGeometry(L, H).toNonIndexed();
    if (dorso) g.rotateY(Math.PI);
    g.applyMatrix4(mat);
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array;
    const u0 = (slot % 2) * 0.5, righe = Math.max(1, Math.ceil(scritte.length / 2));   // corretto dopo (v)
    for (let i = 0; i < P.length; i++) { facce.pos.push(P[i]); facce.nor.push(N[i]); }
    for (let i = 0; i < U.length; i += 2) facce.uv.push(u0 + U[i] * 0.5, slot, U[i + 1]);   // v provvisorio: slot e t
    g.dispose();
    return righe;
  };
  for (const c of lista) {
    const x = c.x - cx, z = c.z - cz, y0 = altezza(x, z);
    const h1 = hash(Math.round(c.x), Math.round(c.z)), h2 = hash(Math.round(c.z), Math.round(c.x) + 7);
    const scuro = tinta(K.colori.legno, 0.85 + 0.25 * h1);
    if (c.tipo === 'palo') {
      const P = K.palo, inc = (h2 - 0.5) * 0.05;
      legno.aggiungi(new THREE.CylinderGeometry(P.raggio[0], P.raggio[1], P.alto, 6), matrice(x, y0 + P.alto / 2 - 0.15, z, h1 * 6, inc, inc * 0.6), scuro);
      for (let k = 0; k < 4; k++) {                                // pietre alla base
        const a = k * 1.7 + h1 * 6, r = 0.22 + 0.06 * k;
        legno.aggiungi(new THREE.DodecahedronGeometry(0.13 + 0.05 * hash(k, Math.round(c.x)), 0),
          matrice(x + Math.cos(a) * r * 0.7, y0 + 0.02, z + Math.sin(a) * r * 0.7, a, a * 0.7, 0, 1, 0.65, 1), tinta(K.colori.pietra, 0.8 + 0.3 * hash(k, 3)));
      }
      c.bracci.forEach((b, k) => {
        const B = K.braccio, L = B.lungo[0] + (B.lungo[1] - B.lungo[0]) * hash(k, Math.round(c.x) + 11);
        const ry = Math.atan2(-b.dz, b.dx), rz = (hash(k, Math.round(c.z)) - 0.5) * 0.06;
        const base = matrice(x, y0 + B.quote[k] - 0.15, z, ry, 0, rz);
        const sp = new THREE.Matrix4().makeTranslation(P.raggio[0] * 0.6, 0, 0);
        legno.aggiungi(geoFreccia(L, B.alto, B.spesso, B.punta), base.clone().multiply(sp), tinta(scuro, 0.95));
        const slot = scritte.length;
        scritte.push({ nome: b.nome, distanza: b.distanza });
        const Lq = L - B.punta - 0.04;
        for (const dorso of [false, true]) {
          const m = base.clone().multiply(sp).multiply(new THREE.Matrix4().makeTranslation(0.02 + Lq / 2, 0, (dorso ? -1 : 1) * (B.spesso / 2 + 0.002)));
          faccia(Lq, B.alto * 0.92, m, slot, dorso);
        }
      });
      voci.push({ x, z, tipo: 'palo', bracci: c.bracci, testo: c.bracci.map((b) => `${b.completo} — ${b.distanza.replace(/ (MIGLIA|MIGLIO)$/, (m) => m.toLowerCase())
        .replace(/^MEZZO MIGLIO$/, 'mezzo miglio')}`).join('\n') });
      if (c.maesta) {
        const mx = c.maesta.x - cx, mz = c.maesta.z - cz, my = altezza(mx, mz), ry = -c.maesta.verso + Math.PI / 2;
        if (SUOLO_PROVA) {
          const cs = Math.cos(ry), sn = Math.sin(ry), h = 0.31;   // base 0,62 m ruotata come la BoxGeometry
          const Q = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([i, j]) => [mx + cs * i + sn * j, mz - sn * i + cs * j]);
          const N = Q.map((a, k) => { const b = Q[(k + 1) % 4], u = (a[0] + b[0]) / 2 - mx, v = (a[1] + b[1]) / 2 - mz, l = Math.hypot(u, v) || 1; return [u / l, v / l]; });
          lineePiede.push({ punti: Q, chiusa: true, normali: N, fuori: 0, largo: [0.5, 0.9] });
        }
        legno.aggiungi(new THREE.BoxGeometry(0.62, 0.35, 0.62), matrice(mx, my + 0.1, mz, ry), tinta(K.colori.pietraScura, 1));
        legno.aggiungi(new THREE.BoxGeometry(0.5, 1.45, 0.5), matrice(mx, my + 0.95, mz, ry), K.colori.pietra);
        legno.aggiungi(new THREE.BoxGeometry(0.3, 0.42, 0.06), matrice(mx + Math.sin(ry) * 0.24, my + 1.3, mz + Math.cos(ry) * 0.24, ry), tinta(K.colori.pietraScura, 0.6));
        legno.aggiungi(new THREE.ConeGeometry(0.5, 0.36, 4), matrice(mx, my + 1.86, mz, ry + Math.PI / 4), tinta(K.colori.pietraScura, 0.9));
        legno.aggiungi(new THREE.BoxGeometry(0.035, 0.26, 0.035), matrice(mx, my + 2.14, mz, ry), K.colori.legnoScuro);
        legno.aggiungi(new THREE.BoxGeometry(0.16, 0.035, 0.035), matrice(mx, my + 2.18, mz, ry), K.colori.legnoScuro);
      }
    } else {
      // Tavola d'ingresso: un palo e un'asse inchiodata, la faccia verso chi arriva.
      const T = K.tavola, ry = Math.atan2(c.dx, c.dz);
      legno.aggiungi(new THREE.CylinderGeometry(0.07, 0.09, T.quota + 0.35, 6), matrice(x, y0 + (T.quota + 0.35) / 2 - 0.15, z, h1 * 6), scuro);
      const m = matrice(x, y0 + T.quota, z, ry, 0, (h2 - 0.5) * 0.05);
      legno.aggiungi(new THREE.BoxGeometry(T.lungo, T.alto, 0.045), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.07)), tinta(scuro, 0.95));
      const slot = scritte.length;
      scritte.push(c.riga2 ? { nome: c.nome, distanza: c.riga2 } : { nome: c.nome });
      for (const dorso of [false, true]) {
        faccia(T.lungo - 0.04, T.alto - 0.04, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.07 + (dorso ? -1 : 1) * 0.0245)), slot, dorso);
      }
      voci.push({ x, z, tipo: 'tavola', nome: c.nome, riga2: c.riga2, testo: c.completo });
    }
  }
  let piedeMisure = null;
  if (lineePiede.length) {
    const piede = creaPiedeMura({ linee: lineePiede, quota: altezza, X: (u) => u, Z: (u, v) => v,
      seme: (Math.floor(cx) * 97) ^ Math.floor(cz) * 131, pietra: '#9a9384', nome: 'cartelli-piede' });
    gruppo.add(piede.object);
    piedeMisure = piede;
  }
  const misure = { pali: lista.filter((c) => c.tipo === 'palo').length, tavole: lista.filter((c) => c.tipo === 'tavola').length,
    maesta: lista.filter((c) => c.maesta).length, scritte: scritte.length, triangoli: piedeMisure?.triangoli ?? 0, chiamate: piedeMisure?.chiamate ?? 0 };
  const libere = [];
  if (!legno.vuoto()) {
    const g = legno.geometria();
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.name = 'cartelli-legno'; mesh.castShadow = false; mesh.receiveShadow = false;
    gruppo.add(mesh); libere.push(g, mesh.material);
    misure.triangoli += g.attributes.position.count / 3; misure.chiamate++;
  }
  let tela = null, tex = null;
  if (scritte.length) {
    const righe = Math.ceil(scritte.length / 2);
    tela = document.createElement('canvas');
    tela.width = SLOT.w * 2; tela.height = SLOT.h * righe;
    disegnaTela(tela, scritte);
    // v finale: dalla riga dello slot (in alto nella tela = v alto)
    const uv = facce.uv, v = [];
    for (let i = 0; i < uv.length; i += 3) {
      const slot = uv[i + 1], t = uv[i + 2], riga = Math.floor(slot / 2);
      v.push(uv[i], 1 - (riga + 1 - t) / righe);
    }
    tex = new THREE.CanvasTexture(tela);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(facce.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(facce.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(v, 2));
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex }));
    mesh.material.userData.mappaPropria = true;            // main.js, libera(): la texture è solo di questo blocco
    mesh.name = 'cartelli-scritte';
    gruppo.add(mesh); libere.push(g, mesh.material, tex);
    misure.triangoli += g.attributes.position.count / 3; misure.chiamate++;
    // Il font dell'interfaccia può arrivare dopo il primo blocco: allora si riscrive la tela.
    if (!fontPronto) attesaFont.then(() => { if (tex.image) { disegnaTela(tela, scritte); tex.needsUpdate = true; } });
  }
  return {
    oggetto: gruppo, voci, misure,
    /** Cartello entro `raggio` m da (x, z) locali, o null. */
    vicino(x, z, raggio = 2.6) {
      let m = null, d = raggio;
      for (const v of voci) { const dd = Math.hypot(v.x - x, v.z - z); if (dd < d) { d = dd; m = v; } }
      return m;
    },
    libera() { for (const o of libere) o.dispose(); if (tex) tex.image = null; },
  };
}

// ─── Il cartello visto da vicino (pannello in alto, richiesta dell'utente) ───────────────────────
// Avvicinandosi a un cartello, in alto compare il cartello come lo si vedrebbe da vicino: stesso legno e stesse scritte,
// le frecce girate a sinistra o a destra rispetto a dove si guarda, e accanto «dritto», «a destra», «a sinistra», «alle
// spalle». Disegnato in una tela (nessun asset), ridisegnato solo quando cambiano il cartello o la direzione.
const PANNELLO = { largo: 760, braccio: 74, passo: 84, tavola: 110, margine: 18, bracci: 0.34 };

/** Direzione di un braccio rispetto alla vista (fx, fz: avanti della camera sul piano): angolo in gradi, + a destra. */
export function angoloBraccio(b, fx, fz) {
  return Math.atan2(b.dx * -fz + b.dz * fx, b.dx * fx + b.dz * fz) * 180 / Math.PI;
}
const versoDi = (a) => (Math.abs(a) <= 30 ? 'dritto' : Math.abs(a) >= 150 ? 'alle spalle' : a > 0 ? 'a destra' : 'a sinistra');

/** Disegna il cartello `voce` (da creaCartelli().voci) visto da vicino nella tela, guardando verso (fx, fz). */
export function disegnaPannello(tela, voce, fx, fz) {
  const P = PANNELLO, g = tela.getContext('2d');
  const bracci = voce.tipo === 'palo' ? voce.bracci : null;
  const alto = bracci ? P.margine * 2 + bracci.length * P.passo + 40 : P.tavola + P.margine * 2 + 50;
  tela.width = P.largo; tela.height = alto;
  g.clearRect(0, 0, P.largo, alto);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const cx = P.largo / 2;
  // palo
  g.fillStyle = '#5e4a35';
  g.fillRect(cx - 9, 6, 18, alto - 6);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(cx + 3, 6, 6, alto - 6);
  const sagoma = (x0, x1, y, h, punta, aDestra) => {
    g.beginPath();
    if (aDestra) { g.moveTo(x0, y); g.lineTo(x1 - punta, y); g.lineTo(x1, y + h / 2); g.lineTo(x1 - punta, y + h); g.lineTo(x0, y + h); }
    else { g.moveTo(x1, y); g.lineTo(x0 + punta, y); g.lineTo(x0, y + h / 2); g.lineTo(x0 + punta, y + h); g.lineTo(x1, y + h); }
    g.closePath();
  };
  if (bracci) {
    bracci.forEach((b, k) => {
      const a = angoloBraccio(b, fx, fz), destra = Math.abs(a) <= 30 || a > 0;   // dritto: freccia a destra
      const y = P.margine + k * P.passo, w = P.largo * P.bracci, x0 = destra ? cx - 14 : cx + 14 - w, x1 = x0 + w;
      g.save();
      sagoma(x0, x1, y, P.braccio, 26, destra);
      g.clip();
      disegnaLegno(g, x0, y, w, P.braccio, k * 131 + 7);
      g.restore();
      g.save(); sagoma(x0, x1, y, P.braccio, 26, destra); g.strokeStyle = 'rgba(50,32,16,0.7)'; g.lineWidth = 2.5; g.stroke(); g.restore();
      const tx = (destra ? x0 + (w - 26) / 2 : x0 + 26 + (w - 26) / 2);
      scrivi(g, b.nome, tx, y + P.braccio * 0.38, w - 46, 30);
      scrivi(g, b.distanza, tx, y + P.braccio * 0.76, w - 60, 18);
      // verso, fuori dal legno, in chiaro
      g.font = 'italic 17px "EB Garamond", Georgia, serif';
      g.fillStyle = '#f3e6c4';
      g.textAlign = destra ? 'left' : 'right';
      g.fillText(versoDi(a), destra ? x1 + 8 : x0 - 8, y + P.braccio / 2);
      g.textAlign = 'center';
    });
  } else {
    const w = P.largo * 0.46, x0 = cx - w / 2, y = P.margine + 6;
    disegnaLegno(g, x0, y, w, P.tavola, 99);
    g.strokeStyle = 'rgba(50,32,16,0.7)'; g.lineWidth = 2.5; g.strokeRect(x0, y, w, P.tavola);
    for (const xx of [x0 + 14, x0 + w - 14]) { g.fillStyle = '#3a2a1a'; g.beginPath(); g.arc(xx, y + 14, 3, 0, 7); g.fill(); }
    if (voce.riga2) {
      scrivi(g, voce.nome, cx, y + P.tavola * 0.38, w - 40, 40);
      scrivi(g, voce.riga2, cx, y + P.tavola * 0.74, w - 50, 24);
    } else scrivi(g, voce.nome, cx, y + P.tavola / 2, w - 40, 44);
  }
  return alto;
}
