// Knight Dawn — rovine e luoghi abbandonati del mondo generato (M8, passo 4). Piano: docs/ESPLORAZIONE_3D.md,
// «M8 — Luoghi del mondo». I siti arrivano da `carta.siti` (js/mondo/siti.js): `rovina` con le varianti castello,
// torre, chiesa e villaggio; `abbandonato` con torre, maniero e casale.
//
// Differenza fra i due, che guida tutto il modulo:
//   - una ROVINA non ha più tetti né solai: restano muri spezzati, monconi di torre e macerie, e il bosco se la
//     riprende. Niente terra battuta: l'erba ha coperto tutto. Si costruisce con geometria propria (prismi di
//     rocca3d.js uniti in una sola chiamata), non con il kit degli edifici, che fa case intere;
//   - un luogo ABBANDONATO sta ancora in piedi: la casa o la torre c'è, col suo tetto, ma è vuota, il muro di cinta
//     è crollato a tratti, l'aia è sbiadita e tutt'intorno cresce il campo. Qui il kit serve, e si aggiungono i
//     muri rotti e le macerie.
//
// Invecchiamento: dopo l'unione, il colore per vertice vira al verde al piede (edera) e sulle rotture in piano
// (muschio). Costa nulla e si vede: una rovina pulita sembra un cantiere.
//
// Costruzione a pezzi (blocco che segue il cavaliere, M7 passo 9): il generatore cede il passo ogni ~PEZZO_MS ms.

import * as THREE from 'three';
import { creaKit, completaPezzi, PEZZO_MS, SUOLO_PROVA, creaPiedeMura } from './edifici3d.js';
import { prisma, unisci, materialeMuro } from './rocca3d.js';
import { hash2 } from '../mondo/rumore.js';
import { climaDelLuogo, ambienteDelLuogo } from '../mondo/siti.js';
import { SUOLO, geoTerra, distRett, attaccaSuolo, spintaDaScatole } from './villaggio3d.js';
import { rocciaSpigolosa } from './vegetazione3d.js';
import { coloreMondo } from './terrain.js';

export const ROVINE = {
  raggio: 26,                      // m: ingombro entro cui si costruisce
  muro: { spessore: 0.85, passo: 1.8, soglia: 0.18, affondo: 0.9 },
  torre: { lato: 6.4, alto: [4, 9.5], spessore: 1.0 },
  castello: { raggio: [11, 17], lati: [5, 7], torri: [2, 3], alto: [1.6, 4.2] },
  chiesa: { largo: 9, fondo: 18, alto: [2.2, 5], abside: 4.2 },
  villaggio: { case: [4, 8], largo: [5, 9], fondo: [4.5, 7], alto: [0.7, 2], sparse: 17 },
  macerie: { quante: [16, 34], lato: [0.3, 1.1], entro: 1.8 },
  // Luoghi abbandonati: ancora in piedi, ma vuoti.
  abbandonato: {
    torre: { lato: 6, alto: 11, spessore: 1.0 },
    maniero: { largo: 15, fondo: 9.5, piani: 2 },
    casale: { largo: 15.5, fondo: 8 },
    cinta: { raggio: [10, 15], lati: [4, 6], alto: [0.9, 2.2] },
    crollo: { largo: 7.5, fondo: 5.5, alto: [0.6, 1.6] },   // corpo di fabbrica crollato accanto alla casa
    aia: 9,
  },
  colore: 0x8e897e,                // pietra grigia, più fredda di quella dei luoghi vivi
  verde: { piede: 2.2, forza: 0.38 },   // oltre, la pietra sembra dipinta di verde
  // Rovine curate (richiesta dell'utente, 13/12/2026: muri crollati a strati, archi, conci caduti, vegetazione che
  // invade, un dettaglio riconoscibile). Muri: la cima va a gradini di corsi (`corso` m) su pezzi di `pezzo` m;
  // conci caduti al piede dove il muro è crollato (`conci`: lato, alto, probabilità per pezzo crollato); edera a
  // colonne sulle facce (`edera`); archi a conci (`arco`); entro `vicino` m i dettagli piccoli (THREE.LOD).
  strati: { corso: 0.36, pezzo: 0.6, sbecca: 0.06 },
  conci: { lato: [0.42, 0.7], alto: [0.26, 0.38], crollo: 0.55, gradino: 0.3, fuori: [0.4, 2.2] },
  // Colori dell'edera lineari (quelli del vertice): più scuri della pietra, altrimenti sembrano lastre verde chiaro.
  edera: { prob: 0.3, colonne: [3, 6], alta: [0.35, 0.9], colori: [[0.035, 0.065, 0.02], [0.055, 0.09, 0.028]] },
  arco: { conci: 11, spessore: 0.55, pilastro: 0.35 },
  dettagli: { bronzo: [0.36, 0.42, 0.3], buio: [0.05, 0.045, 0.04], legno: [0.3, 0.24, 0.17] },
  vicino: 80,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * Edera al piede e muschio sulle rotture in piano: il colore per vertice vira al verde. L'altezza si misura dal
 * terreno sotto OGNI vertice, non da un piano unico: in pendenza un piano solo tingeva di verde tutta la parte a
 * valle della rovina.
 */
function invecchia(geo, terreno, ox, oz) {
  const col = geo.attributes.color, pos = geo.attributes.position, nor = geo.attributes.normal;
  if (!col) return;
  const V = ROVINE.verde;
  for (let i = 0; i < col.count; i++) {
    const h = pos.getY(i) - terreno(pos.getX(i) - ox, pos.getZ(i) - oz), su = nor ? nor.getY(i) : 0;
    // Quadrato: il verde resta nel primo metro e sfuma in fretta, invece di tingere tutto il muro.
    const t = h < V.piede ? 1 - h / V.piede : 0;
    let verde = V.forza * t * t;
    if (su > 0.6) verde = Math.max(verde, V.forza * 0.7);
    if (verde <= 0) continue;
    col.setXYZ(i, col.getX(i) * (1 - verde * 0.55), col.getY(i) * (1 - verde * 0.12), col.getZ(i) * (1 - verde * 0.72));
  }
  col.needsUpdate = true;
}

/** Solido da 8 vertici [x, y, z] (0–3 sotto, 4–7 sopra, nello stesso giro): come `prisma`, ma i vertici possono stare dove
 * si vuole (conci dell'arco, conci caduti inclinati). Facce verso fuori dal centro. */
function solido(V) {
  const C = [0, 1, 2].map((k) => V.reduce((s, v) => s + v[k], 0) / 8);
  const pos = [];
  for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
    const [a, b, c, d] = f.map((i) => V[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const fc = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4 - C[k]);
    for (const q of (n[0] * fc[0] + n[1] * fc[1] + n[2] * fc[2] >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c])) pos.push(...q);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Concio squadrato caduto in (u, v): ruotato, inclinato, mezzo affondato. In `pezzi` (pietra). */
function concio(u, v, terreno, rnd, pezzi, scala = 1) {
  const K = ROVINE.conci, lx = (K.lato[0] + rnd() * (K.lato[1] - K.lato[0])) * scala, lz = lx * (0.55 + rnd() * 0.25);
  const ly = (K.alto[0] + rnd() * (K.alto[1] - K.alto[0])) * scala, r = rnd() * Math.PI, cs = Math.cos(r), sn = Math.sin(r);
  const R = [[-lx, -lz], [lx, -lz], [lx, lz], [-lx, lz]].map(([i, j]) => [u + (i * cs - j * sn) / 2, v + (i * sn + j * cs) / 2]);
  const h = terreno(u, v), inc = (rnd() - 0.5) * 0.35 * ly, inc2 = (rnd() - 0.5) * 0.25 * ly;
  pezzi.push(prisma(R, R, h - ly * 0.35, [h + ly * 0.65 + inc, h + ly * 0.65 - inc + inc2, h + ly * 0.65 - inc, h + ly * 0.65 + inc - inc2]));
}

/**
 * Muro spezzato lungo la polilinea P (locale), appoggiato al terreno: tratti di ~passo m, altezza da un profilo che
 * ondeggia lungo il muro, con i tratti crollati dove il profilo scende sotto la soglia. Ogni tratto è fatto di pezzi
 * di `strati.pezzo` m con la cima a un numero intero di corsi (gradini, come un muro a conci che si sgretola); i pezzi
 * vicini con la stessa cima diventano uno solo. `varchi`: tratti [da, a] in m lungo la polilinea lasciati aperti (porte,
 * archi). Con `pezzi.fini` (dettagli da vicino) i conci caduti al piede dei crolli; con `pezzi.edera` l'edera.
 */
function muroRotto(P, chiuso, { alto, spessore = ROVINE.muro.spessore, fase = 0, varchi = [] }, terreno, rnd, pezzi, scatole) {
  const M = ROVINE.muro, S = ROVINE.strati, K = ROVINE.conci, E = ROVINE.edera;
  const punti = chiuso ? [...P, P[0]] : P;
  if (pezzi.linee) {
    // Fascia al piede (?suolo=prova): sui due lati, la faccia sulla linea P e quella a `spessore` verso la normale.
    const lati = [];
    for (let i = 0; i + 1 < punti.length; i++) {
      const a = punti[i], b = punti[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      lati.push([-(b[1] - a[1]) / l, (b[0] - a[0]) / l]);
    }
    pezzi.linee.push({ punti: P, chiusa: chiuso, normali: lati.map(([x, z]) => [-x, -z]), fuori: 0 },
      { punti: P, chiusa: chiuso, normali: lati, fuori: spessore });
  }
  let s = 0;
  const profilo = (t) => clamp(0.55 + 0.45 * Math.sin(t * 0.23 + fase) + 0.3 * Math.sin(t * 0.61 + fase * 2.3), 0, 1);
  const aperto = (x) => varchi.some(([x0, x1]) => x > x0 && x < x1);
  const corsi = (p) => Math.max(1, Math.round(alto * Math.max(p, M.soglia) / S.corso));
  for (let i = 0; i + 1 < punti.length; i++) {
    const a = punti[i], b = punti[i + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.3) continue;
    const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1], t[0]];
    const nSeg = Math.max(1, Math.round(l / M.passo));
    const P0 = (d) => [a[0] + t[0] * d, a[1] + t[1] * d];
    // Pezzi del lato: [da, a, corsi] (0 = crollato), poi uniti quando hanno la stessa cima.
    const pz = [];
    for (let k = 0; k < nSeg; k++) {
      const d0 = l * k / nSeg, d1 = l * (k + 1) / nSeg;
      const p0 = profilo(s + d0), p1 = profilo(s + d1);
      const m = Math.max(1, Math.round((d1 - d0) / S.pezzo));
      for (let j = 0; j < m; j++) {
        const e0 = d0 + (d1 - d0) * j / m, e1 = d0 + (d1 - d0) * (j + 1) / m, pm = profilo(s + (e0 + e1) / 2);
        const giu = (p0 < M.soglia && p1 < M.soglia) || pm < M.soglia * 0.8;
        pz.push([e0, e1, giu || aperto(s + (e0 + e1) / 2) ? 0 : corsi(pm), aperto(s + (e0 + e1) / 2)]);
      }
      const q0 = P0(d0), q1 = P0(d1), h0 = terreno(q0[0], q0[1]), h1 = terreno(q1[0], q1[1]);
      const y = [h0 + alto * Math.max(p0, M.soglia), h1 + alto * Math.max(p1, M.soglia)];
      if (!(p0 < M.soglia && p1 < M.soglia) && !aperto(s + (d0 + d1) / 2) && Math.max(y[0], y[1]) - Math.max(h0, h1) > 0.6) {
        scatole.push({ cu: (q0[0] + q1[0]) / 2 + n[0] * spessore / 2, cv: (q0[1] + q1[1]) / 2 + n[1] * spessore / 2,
          au: t[0], av: t[1], hl: (d1 - d0) / 2, hw: spessore / 2 });
      }
    }
    for (let j = 0; j < pz.length;) {
      let k = j + 1;
      while (k < pz.length && pz[k][2] === pz[j][2] && pz[k][2] > 0) k++;
      const e0 = pz[j][0], e1 = pz[k - 1][1], c = pz[j][2];
      const q0 = P0(e0), q1 = P0(e1), h0 = terreno(q0[0], q0[1]), h1 = terreno(q1[0], q1[1]);
      const prima = j > 0 ? pz[j - 1][2] : c, dopo = k < pz.length ? pz[k][2] : c;
      if (c > 0) {
        const R = [q0, q1, [q1[0] + n[0] * spessore, q1[1] + n[1] * spessore], [q0[0] + n[0] * spessore, q0[1] + n[1] * spessore]];
        const hm = Math.min(h0, h1), base = hm - M.affondo, top = Math.max(h0, h1) + c * S.corso;
        const sb = () => (rnd() - 0.5) * 2 * S.sbecca;
        pezzi.push(prisma(R, R, base, [top + sb(), top + sb(), top + sb(), top + sb()]));
        // Edera a colonne su una faccia, dal piede fin sotto la cima.
        if (pezzi.edera && c * S.corso > 1 && rnd() < E.prob) {
          const lato = rnd() < 0.5 ? -0.05 : spessore + 0.05, nc = Math.round(E.colonne[0] + rnd() * (E.colonne[1] - E.colonne[0]));
          const L = e1 - e0, col = E.colori[rnd() < 0.5 ? 0 : 1];
          for (let q = 0; q < nc; q++) {
            const f0 = e0 + L * (q / nc), f1 = e0 + L * ((q + 1) / nc) + 0.05, hq = (E.alta[0] + rnd() * (E.alta[1] - E.alta[0])) * c * S.corso;
            const A0 = P0(f0), A1 = P0(f1), w = lato < 0 ? -0.07 : 0.07;
            const Rr = [[A0[0] + n[0] * lato, A0[1] + n[1] * lato], [A1[0] + n[0] * lato, A1[1] + n[1] * lato],
              [A1[0] + n[0] * (lato + w), A1[1] + n[1] * (lato + w)], [A0[0] + n[0] * (lato + w), A0[1] + n[1] * (lato + w)]];
            pezzi.edera.push({ g: prisma(Rr, Rr, hm - 0.1, hm + hq), c: col.map((v) => v * (0.8 + rnd() * 0.4)) });
          }
        }
      }
      // Conci caduti: dove il muro è crollato o scende di più corsi, al piede, dalle due parti.
      if (pezzi.fini && !pz[j][3] && (c === 0 ? rnd() < K.crollo : (prima - c) * S.corso > 0.7 || (dopo - c) * S.corso > 0.7 ? rnd() < K.crollo : rnd() < K.gradino * 0.3)) {
        for (let q = 0, nq = 1 + Math.floor(rnd() * 3); q < nq; q++) {
          const e = e0 + rnd() * (e1 - e0), lato = rnd() < 0.5 ? -1 : 1, f = K.fuori[0] + rnd() * (K.fuori[1] - K.fuori[0]);
          const o = lato < 0 ? -f : spessore + f, Q = P0(e);
          concio(Q[0] + n[0] * o, Q[1] + n[1] * o, terreno, rnd, pezzi.fini);
        }
      }
      j = k;
    }
    s += l;
  }
}

/**
 * Arco a conci su due pilastri, centrato in c (locale) sulla linea di un muro: `t` lungo il muro, `n` attraverso (il
 * muro sta da c a c + n · spessore), luce `largo`, chiave a `alto` m dal suolo. `rotto`: quanti conci mancano da una
 * parte (cadono a terra). In `pezzi` (pietra); i pilastri sono ostacoli.
 */
function arco(c, t, n, { largo, alto, spessore, rotto = 0, base = null }, terreno, rnd, pezzi, scatole, fini = pezzi) {
  const A = ROVINE.arco, ri = largo / 2, ro = ri + A.spessore, pl = A.pilastro;
  const m = [c[0] + n[0] * spessore / 2, c[1] + n[1] * spessore / 2];
  const hb = base ?? Math.min(terreno(m[0] - t[0] * ro, m[1] - t[1] * ro), terreno(m[0] + t[0] * ro, m[1] + t[1] * ro));
  const hs = hb + alto - ri, sp = spessore / 2 + 0.04;
  // Il passaggio sotto l'arco, 4 m di qua e di là: niente alberi (liberoAlberi della rovina).
  if (pezzi.passaggi) pezzi.passaggi.push({ a: [m[0] - n[0] * 4, m[1] - n[1] * 4], b: [m[0] + n[0] * 4, m[1] + n[1] * 4], r: ri + 0.6 });
  for (const lato of [-1, 1]) {
    const pc = [m[0] + t[0] * lato * (ri + pl), m[1] + t[1] * lato * (ri + pl)];
    const R = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [pc[0] + t[0] * i * pl + n[0] * j * sp, pc[1] + t[1] * i * pl + n[1] * j * sp]);
    pezzi.push(prisma(R, R, hb - 0.6, hs));
    scatole.push({ cu: pc[0], cv: pc[1], au: t[0], av: t[1], hl: pl, hw: sp });
  }
  const N = A.conci, lato = rnd() < 0.5 ? -1 : 1;
  for (let k = 0; k < N; k++) {
    // `rotto` conci mancanti da una parte: l'arco si interrompe, e quei conci stanno a terra lì sotto.
    if (rotto && (lato < 0 ? k < rotto : k >= N - rotto)) {
      const a = Math.PI * (k + 0.5) / N, x = Math.cos(a) * ri * 1.3;
      concio(m[0] + t[0] * x + n[0] * (rnd() - 0.5) * 2.4, m[1] + t[1] * x + n[1] * (rnd() - 0.5) * 2.4, terreno, rnd, fini, 1.2);
      continue;
    }
    const a0 = Math.PI * k / N, a1 = Math.PI * (k + 1) / N, V = [];
    for (const j of [-1, 1]) {
      for (const [r, a] of [[ri, a0], [ri, a1], [ro, a1], [ro, a0]]) {
        V.push([m[0] + t[0] * Math.cos(a) * r + n[0] * j * sp, hs + Math.sin(a) * r, m[1] + t[1] * Math.cos(a) * r + n[1] * j * sp]);
      }
    }
    pezzi.push(solido([V[0], V[1], V[2], V[3], V[4], V[5], V[6], V[7]]));
  }
}

/** Pozzo in rovina: anello di pietre a 10 lati, la bocca nera, un concio caduto accanto. */
function pozzo(c, terreno, rnd, pezzi, colorati, scatole) {
  const h = terreno(c[0], c[1]), N = 10, r0 = 0.62, r1 = 0.98, alto = 0.55 + rnd() * 0.35;
  for (let k = 0; k < N; k++) {
    if (rnd() < 0.15) continue;                                     // una pietra che manca
    const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2;
    const R = [[r0, a0], [r1, a0], [r1, a1], [r0, a1]].map(([r, a]) => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]);
    pezzi.push(prisma(R, R, h - 0.5, h + alto * (0.8 + rnd() * 0.3)));
  }
  const g = new THREE.CircleGeometry(r0 + 0.02, 10);
  g.rotateX(-Math.PI / 2); g.translate(c[0], h + 0.05, c[1]);
  colorati.push({ g, c: ROVINE.dettagli.buio });
  scatole.push({ cu: c[0], cv: c[1], au: 1, av: 0, hl: r1, hw: r1 });
}

/** Moncone di torre: quattro muri con le cime a quote diverse, uno spigolo più alto degli altri. `porta`: indice del
 * muro con la porta ad arco (luce 1,3 m, chiave a 2,5 m), o -1. */
function monconeTorre(c, lato, alti, spessore, terreno, rnd, pezzi, scatole, porta = -1) {
  const a = lato / 2;
  const ang = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [c[0] + i * a, c[1] + j * a]);
  if (pezzi.linee) {                                     // fascia al piede (?suolo=prova): fuori e dentro il moncone
    const nn = ang.map((p0, i) => { const p1 = ang[(i + 1) % 4], l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); return [(p1[1] - p0[1]) / l, -(p1[0] - p0[0]) / l]; });
    pezzi.linee.push({ punti: ang, chiusa: true, normali: nn.map(([x, z]) => [-x, -z]), fuori: 0 },
      { punti: ang, chiusa: true, normali: nn, fuori: spessore });
  }
  for (let i = 0; i < 4; i++) {
    const p0 = ang[i], p1 = ang[(i + 1) % 4];
    const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const t = [(p1[0] - p0[0]) / l, (p1[1] - p0[1]) / l], n = [t[1], -t[0]];   // verso l'interno
    const R = [p0, p1, [p1[0] + n[0] * spessore, p1[1] + n[1] * spessore], [p0[0] + n[0] * spessore, p0[1] + n[1] * spessore]];
    const h = terreno(p0[0], p0[1]);
    const y0 = h + alti[i], y1 = h + alti[(i + 1) % 4];
    if (i !== porta) {
      pezzi.push(prisma(R, R, h - 1.2, [y0, y1, y1 - 0.2, y0 - 0.2]));
      scatole.push({ cu: (p0[0] + p1[0]) / 2 + n[0] * spessore / 2, cv: (p0[1] + p1[1]) / 2 + n[1] * spessore / 2,
        au: t[0], av: t[1], hl: l / 2, hw: spessore / 2 });
      continue;
    }
    // Muro con la porta: due spalle, l'arco (con i suoi pilastri) e sopra il muro che lo chiude, a tre fasce che
    // seguono la curva dell'estradosso (niente fessure fra arco e muro).
    const ri = 0.65, pl = ROVINE.arco.pilastro, ro = ri + ROVINE.arco.spessore, hs = h + 2.5 - ri, mz = l / 2;
    const yA = (x) => y0 + (y1 - y0) * x / l;                       // cima del muro a x m da p0
    const Q = (x) => [p0[0] + t[0] * x, p0[1] + t[1] * x];
    const fetta = (x0, x1, yb) => {
      const A0 = Q(x0), A1 = Q(x1), Rr = [A0, A1, [A1[0] + n[0] * spessore, A1[1] + n[1] * spessore], [A0[0] + n[0] * spessore, A0[1] + n[1] * spessore]];
      pezzi.push(prisma(Rr, Rr, yb, [yA(x0), yA(x1), yA(x1) - 0.2, yA(x0) - 0.2]));
    };
    fetta(0, mz - ri - 2 * pl, h - 1.2);
    fetta(mz + ri + 2 * pl, l, h - 1.2);
    for (const sg of [-1, 1]) {
      fetta(...(sg < 0 ? [mz - ri - 2 * pl, mz - 0.8 * ro] : [mz + 0.8 * ro, mz + ri + 2 * pl]), hs);
      fetta(...(sg < 0 ? [mz - 0.8 * ro, mz - 0.45 * ro] : [mz + 0.45 * ro, mz + 0.8 * ro]), hs + 0.6 * ro);
    }
    fetta(mz - 0.45 * ro, mz + 0.45 * ro, hs + 0.88 * ro);
    arco(Q(mz), t, n, { largo: 2 * ri, alto: 2.5, spessore, base: h }, terreno, rnd, pezzi, scatole);
    for (const [x0, x1] of [[0, mz - ri], [mz + ri, l]]) {
      const A0 = Q(x0), A1 = Q(x1);
      scatole.push({ cu: (A0[0] + A1[0]) / 2 + n[0] * spessore / 2, cv: (A0[1] + A1[1]) / 2 + n[1] * spessore / 2, au: t[0], av: t[1], hl: (x1 - x0) / 2, hw: spessore / 2 });
    }
  }
}

/** Macerie: sassi squadrati sparsi, inclinati, mezzi affondati nell'erba. */
function macerie(c, raggio, quante, terreno, rnd, pezzi) {
  const L = ROVINE.macerie.lato;
  for (let k = 0; k < quante; k++) {
    const a = rnd() * Math.PI * 2, d = raggio * (0.3 + 0.7 * Math.sqrt(rnd()));
    const u = c[0] + Math.cos(a) * d, v = c[1] + Math.sin(a) * d;
    const lx = L[0] + rnd() * (L[1] - L[0]), lz = L[0] + rnd() * (L[1] - L[0]), ly = 0.2 + rnd() * 0.5;
    const r = rnd() * Math.PI, cs = Math.cos(r), sn = Math.sin(r);
    const R = [[-lx, -lz], [lx, -lz], [lx, lz], [-lx, lz]].map(([i, j]) => [u + (i * cs - j * sn) / 2, v + (i * sn + j * cs) / 2]);
    const h = terreno(u, v);
    // Cima inclinata: un sasso appoggiato male.
    const inc = (rnd() - 0.5) * 0.3;
    pezzi.push(prisma(R, R, h - 0.3, [h + ly + inc, h + ly - inc, h + ly - inc * 0.4, h + ly + inc * 0.4]));
  }
}

/** Poligono irregolare di `n` lati attorno all'origine, raggio medio r. */
function poligono(n, r, rnd) {
  const P = [], fase = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = fase + i / n * Math.PI * 2 + (rnd() - 0.5) * 0.25, d = r * (0.82 + rnd() * 0.36);
    P.push([Math.cos(a) * d, Math.sin(a) * d]);
  }
  return P;
}

/**
 * Rovina o luogo abbandonato in coordinate del blocco: centro del sito in (ox, oz). `suolo.getHeight(x, z)` vale
 * anche fuori dal blocco (quotaFinale), `carta` per il clima delle case ancora in piedi.
 */
export function createRovina(suolo, sito, ox, oz, carta) {
  return completaPezzi(createRovinaAPezzi(suolo, sito, ox, oz, carta));
}

export function* createRovinaAPezzi(suolo, sito, ox, oz, carta) {
  const seme = hash2(Math.floor(sito.x), Math.floor(sito.z), (carta.seme ?? 1) ^ 0x20b1e5) || 1;
  let s0 = seme >>> 0 || 1;
  const rnd = () => ((s0 = (s0 * 1103515245 + 12345) >>> 0) / 4294967296);
  const terreno = (u, v) => suolo.getHeight(ox + u, oz + v);
  const abbandonato = sito.tipo === 'abbandonato';
  const A = ROVINE.abbandonato;
  const pezzi = [], scatole = [], forme = [];
  if (SUOLO_PROVA) pezzi.linee = [];                    // linee dei muri per la fascia al piede (creaPiedeMura)
  // Dettagli da vicino (ROVINE.vicino, THREE.LOD): conci caduti e pietre piccole (`fini`, pietra) ed edera, bronzo,
  // bocche nere dei pozzi (`edera`: colore per vertice, una chiamata in più solo da vicino).
  pezzi.fini = []; pezzi.edera = []; pezzi.passaggi = [];
  const fini = pezzi.fini, colorati = pezzi.edera, DT = ROVINE.dettagli;
  let t0 = performance.now();
  const forse = function* () { if (performance.now() - t0 > PEZZO_MS) { yield; t0 = performance.now(); } };
  const fra = ([a, b]) => a + rnd() * (b - a);
  const quante = () => Math.round(fra(ROVINE.macerie.quante));

  // Il kit serve solo ai luoghi ancora in piedi: una rovina non ha né tetti né infissi.
  const kit = abbandonato ? creaKit({ X: (u) => ox + u, Z: (u, v) => oz + v, terreno, seme,
    nome: `abbandonato-${sito.id}`, contesto: 'campagna', zone: 1, clima: climaDelLuogo(carta, sito.x, sito.z), abitato: false }) : null;

  if (!abbandonato) {
    // ─── Rovine ──────────────────────────────────────────────────────────
    const V = sito.variante;
    if (V === 'castello') {
      const R = fra(ROVINE.castello.raggio), n = Math.round(fra(ROVINE.castello.lati));
      const P = poligono(n, R, rnd);
      // Porta ad arco sul primo lato (il muro lascia il varco), a volte con qualche concio caduto.
      const L0 = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), tP = [(P[1][0] - P[0][0]) / L0, (P[1][1] - P[0][1]) / L0];
      muroRotto(P, true, { alto: fra(ROVINE.castello.alto) + 1.4, fase: rnd() * 6, varchi: [[L0 / 2 - 1.75, L0 / 2 + 1.75]] }, terreno, rnd, pezzi, scatole);
      arco([P[0][0] + tP[0] * L0 / 2, P[0][1] + tP[1] * L0 / 2], tP, [-tP[1], tP[0]],
        { largo: 2.6, alto: 3.9, spessore: ROVINE.muro.spessore, rotto: rnd() < 0.4 ? 2 : 0 }, terreno, rnd, pezzi, scatole, fini);
      // Il pozzo nel cortile.
      { const a = rnd() * 6.283, d = R * (0.15 + rnd() * 0.25); pozzo([Math.cos(a) * d, Math.sin(a) * d], terreno, rnd, pezzi, colorati, scatole); }
      yield* forse();
      const nT = Math.round(fra(ROVINE.castello.torri));
      for (let k = 0; k < nT; k++) {
        const c = P[Math.floor(rnd() * P.length)];
        const alto = fra(ROVINE.torre.alto);
        monconeTorre(c, ROVINE.torre.lato * 0.8, [alto, alto * 0.7, alto * 0.45, alto * 0.85],
          ROVINE.torre.spessore, terreno, rnd, pezzi, scatole);
        yield* forse();
      }
      macerie([0, 0], R * 0.9, quante() + 10, terreno, rnd, pezzi);
      forme.push({ c: [0, 0], s: [1, 0], f: [0, 1], a: R, b: R });
    } else if (V === 'torre') {
      const alto = fra(ROVINE.torre.alto), T = ROVINE.torre;
      // Porta ad arco nel muro più alto (il primo: fra gli spigoli 0 e 1), scala a gradini dentro, lungo il muro opposto.
      monconeTorre([0, 0], T.lato, [alto, alto * 0.8, alto * 0.35, alto * 0.55], T.spessore, terreno, rnd, pezzi, scatole, 0);
      {
        // I muri stanno fuori dal quadrato di lato T.lato: dentro, da −a a +a; la porta è sul lato z = +a.
        const a = T.lato / 2, h = terreno(0, 0), nG = 6 + Math.floor(rnd() * 4);
        for (let k = 0; k < nG; k++) {
          const x = -a + 0.3 + k * 0.5, R = [[x, -a], [x + 0.5, -a], [x + 0.5, -a + 0.95], [x, -a + 0.95]];
          pezzi.push(prisma(R, R, h - 0.4, h + 0.32 * (k + 1) + (k === nG - 1 ? -0.1 : 0)));
        }
        for (let k = 0; k < 3; k++) concio(-a + 0.6 + nG * 0.5 + rnd(), -a + 1.6 + rnd(), terreno, rnd, fini);
      }
      // Un pezzo di muro che se ne va, dove c'era il recinto.
      const a = rnd() * Math.PI * 2, l = 6 + rnd() * 10;
      muroRotto([[Math.cos(a) * 4, Math.sin(a) * 4], [Math.cos(a) * (4 + l), Math.sin(a) * (4 + l)]], false,
        { alto: 1.6, fase: rnd() * 6 }, terreno, rnd, pezzi, scatole);
      macerie([0, 0], 8, quante(), terreno, rnd, pezzi);
      forme.push({ c: [0, 0], s: [1, 0], f: [0, 1], a: 8, b: 8 });
    } else if (V === 'chiesa') {
      const C = ROVINE.chiesa, a = rnd() * Math.PI * 2;
      const dir = [Math.cos(a), Math.sin(a)], nrm = [-dir[1], dir[0]];
      const pt = (du, dv) => [dir[0] * du + nrm[0] * dv, dir[1] * du + nrm[1] * dv];
      const la = C.largo / 2, fo = C.fondo / 2;
      // Navata: i due muri lunghi e la facciata; l'abside in fondo, a semicerchio.
      muroRotto([pt(-fo, -la), pt(fo * 0.7, -la)], false, { alto: fra(C.alto) + 1, fase: rnd() * 6 }, terreno, rnd, pezzi, scatole);
      muroRotto([pt(-fo, la), pt(fo * 0.7, la)], false, { alto: fra(C.alto) + 1, fase: rnd() * 6 }, terreno, rnd, pezzi, scatole);
      // Facciata con il portale ad arco al centro.
      muroRotto([pt(-fo, -la), pt(-fo, la)], false, { alto: fra(C.alto) + 2.4, fase: rnd() * 6, varchi: [[la - 1.45, la + 1.45]] }, terreno, rnd, pezzi, scatole);
      arco(pt(-fo, 0), nrm, [-nrm[1], nrm[0]], { largo: 2.2, alto: 3.9, spessore: ROVINE.muro.spessore, rotto: rnd() < 0.3 ? 2 : 0 }, terreno, rnd, pezzi, scatole, fini);
      // Arco trionfale davanti all'abside (a volte), l'altare in fondo, la campana caduta fuori dalla facciata.
      if (rnd() < 0.65) {
        const c = pt(fo * 0.7 - 0.45, 0);
        arco(c, nrm, [-nrm[1], nrm[0]], { largo: 4.2, alto: 5.6, spessore: 0.9, rotto: rnd() < 0.5 ? 3 : 0 }, terreno, rnd, pezzi, scatole, fini);
      }
      {
        const c = pt(fo * 0.7 + C.abside * 0.55, 0), h = terreno(...c);
        const R = (a, b) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [c[0] + dir[0] * i * a + nrm[0] * j * b, c[1] + dir[1] * i * a + nrm[1] * j * b]);
        pezzi.push(prisma(R(0.45, 0.85), R(0.45, 0.85), h - 0.3, h + 0.92));
        pezzi.push(prisma(R(0.58, 1.05), R(0.58, 1.05), h + 0.92, h + 1.08 + (rnd() - 0.5) * 0.06));     // la mensa
        scatole.push({ cu: c[0], cv: c[1], au: dir[0], av: dir[1], hl: 0.58, hw: 1.05 });
      }
      {
        const c = pt(-fo - 2.5 - rnd() * 2, (rnd() - 0.5) * la), h = terreno(...c), pr = [];
        for (const [r, y] of [[0.02, 1.05], [0.28, 1.02], [0.36, 0.85], [0.4, 0.45], [0.5, 0.12], [0.6, 0], [0.55, 0]]) pr.push(new THREE.Vector2(r, y));
        const g = new THREE.LatheGeometry(pr, 12);
        g.rotateZ(Math.PI / 2 - 0.25); g.rotateY(rnd() * 6.283); g.translate(c[0], h + 0.42, c[1]);
        colorati.push({ g, c: DT.bronzo });
        scatole.push({ cu: c[0], cv: c[1], au: 1, av: 0, hl: 0.6, hw: 0.6 });
      }
      yield* forse();
      const abside = [];
      for (let k = 0; k <= 8; k++) {
        const t = -Math.PI / 2 + k / 8 * Math.PI;
        abside.push(pt(fo * 0.7 + Math.cos(t) * C.abside, Math.sin(t) * C.abside));
      }
      muroRotto(abside, false, { alto: fra(C.alto) + 1.8, fase: rnd() * 6 }, terreno, rnd, pezzi, scatole);
      macerie([0, 0], fo * 0.8, quante(), terreno, rnd, pezzi);
      forme.push({ c: [0, 0], s: dir, f: nrm, a: fo + 2, b: la + 2 });
    } else {
      // Villaggio in rovina: muri bassi di quattro-otto case sparse, qualche focolare di macerie.
      const n = Math.round(fra(ROVINE.villaggio.case));
      for (let k = 0; k < n; k++) {
        const a = rnd() * Math.PI * 2, d = ROVINE.villaggio.sparse * Math.sqrt(rnd());
        const c = [Math.cos(a) * d, Math.sin(a) * d];
        const av = rnd() * Math.PI * 2, dir = [Math.cos(av), Math.sin(av)], nrm = [-dir[1], dir[0]];
        const la = fra(ROVINE.villaggio.largo) / 2, fo = fra(ROVINE.villaggio.fondo) / 2;
        const P = [[-la, -fo], [la, -fo], [la, fo], [-la, fo]]
          .map(([i, j]) => [c[0] + dir[0] * i + nrm[0] * j, c[1] + dir[1] * i + nrm[1] * j]);
        // La prima casa ha ancora la porta ad arco (lato 0, lungo 2·la).
        muroRotto(P, true, { alto: fra(ROVINE.villaggio.alto) + 0.8, spessore: 0.6, fase: rnd() * 6, varchi: k ? [] : [[la - 0.95, la + 0.95]] }, terreno, rnd, pezzi, scatole);
        if (!k) arco([c[0] + nrm[0] * -fo, c[1] + nrm[1] * -fo], dir, nrm, { largo: 1.2, alto: 2.3, spessore: 0.6 }, terreno, rnd, pezzi, scatole, fini);
        // Una macina appoggiata a un muro, in una casa su tre.
        if (rnd() < 0.35) {
          const g = new THREE.CylinderGeometry(0.5, 0.5, 0.18, 12), q = [c[0] + dir[0] * (la - 0.6) + nrm[0] * (fo - 0.9), c[1] + dir[1] * (la - 0.6) + nrm[1] * (fo - 0.9)];
          g.rotateX(Math.PI / 2 - 0.35); g.rotateY(Math.atan2(nrm[0], nrm[1])); g.translate(q[0], terreno(...q) + 0.45, q[1]);
          fini.push(g);
        }
        macerie(c, Math.max(la, fo), 6 + Math.floor(rnd() * 8), terreno, rnd, pezzi);
        forme.push({ c, s: dir, f: nrm, a: la, b: fo });
        yield* forse();
      }
      // Il pozzo del villaggio, fuori dalle case.
      for (let k = 0; k < 12; k++) {
        const a = rnd() * 6.283, d = 2 + rnd() * 9, c = [Math.cos(a) * d, Math.sin(a) * d];
        if (forme.every((L) => distRett(L, c[0], c[1]) > 1.8)) { pozzo(c, terreno, rnd, pezzi, colorati, scatole); break; }
      }
    }
  } else {
    // ─── Luoghi abbandonati: ancora in piedi, ma vuoti ───────────────────
    const V = sito.variante;
    const av = rnd() * Math.PI * 2, dir = [Math.cos(av), Math.sin(av)];
    if (V === 'torre') {
      const T = A.torre, h = T.alto * (0.85 + rnd() * 0.3);
      monconeTorre([0, 0], T.lato, [h, h - 0.6, h - 1.1, h - 0.3], T.spessore, terreno, rnd, pezzi, scatole);
      macerie([0, 0], 7, Math.round(quante() * 0.6), terreno, rnd, pezzi);
      forme.push({ c: [0, 0], s: [1, 0], f: [0, 1], a: T.lato / 2 + 1, b: T.lato / 2 + 1 });
    } else {
      const E = V === 'maniero' ? A.maniero : A.casale;
      if (V === 'maniero') {
        kit.corpo({ c: [0, 0], f: dir, largo: E.largo, fondo: E.fondo, piani: E.piani, intonaco: false,
          comignolo: false, legno: false, copertura: 'lastre' });
      } else kit.casa({ u: 0, v: 0, fu: dir[0], fv: dir[1], tipo: 'rurale' });
      forme.push({ c: [0, 0], s: [-dir[1], dir[0]], f: dir, a: E.largo / 2 + 1.5, b: E.fondo / 2 + 1.5 });
      // Corpo crollato di fianco: senza, una casa vuota sembra solo una casa. Muri bassi e il tetto a terra.
      const lato = rnd() < 0.5 ? 1 : -1, nrm = [-dir[1] * lato, dir[0] * lato];
      const cc = [nrm[0] * (E.fondo / 2 + A.crollo.fondo / 2 + 0.4), nrm[1] * (E.fondo / 2 + A.crollo.fondo / 2 + 0.4)];
      const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
        .map(([i, j]) => [cc[0] + dir[0] * i * A.crollo.largo / 2 + nrm[0] * j * A.crollo.fondo / 2,
          cc[1] + dir[1] * i * A.crollo.largo / 2 + nrm[1] * j * A.crollo.fondo / 2]);
      muroRotto(P, true, { alto: fra(A.crollo.alto), spessore: 0.55, fase: rnd() * 6 }, terreno, rnd, pezzi, scatole);
      macerie(cc, A.crollo.largo / 2, Math.round(quante() * 0.7), terreno, rnd, pezzi);
      forme.push({ c: cc, s: dir, f: nrm, a: A.crollo.largo / 2, b: A.crollo.fondo / 2 });
    }
    yield* forse();
    // Cinta crollata attorno, e le macerie di quello che è caduto.
    const R = fra(A.cinta.raggio), P = poligono(Math.round(fra(A.cinta.lati)), R, rnd);
    muroRotto(P, true, { alto: fra(A.cinta.alto) + 0.6, spessore: 0.6, fase: rnd() * 6 }, terreno, rnd, pezzi, scatole);
    macerie([Math.cos(av) * R * 0.7, Math.sin(av) * R * 0.7], 5, Math.round(quante() * 0.5), terreno, rnd, pezzi);
  }
  yield;

  // ─── Una sola chiamata per tutta la pietra, poi l'invecchiamento ───
  const r = kit ? yield* kit.chiudiAPezzi()
    : { object: new THREE.Group(), solidi: [], scatole: [], edifici: [], sorgenti: [],
      aggiornaLuci: () => {}, misure: { case: 0, edifici: 0, chiamate: 0, triangoli: 0 } };
  if (!kit) r.object.name = `rovina-${sito.id}`;
  // I pezzi sono in coordinate del sito (attorno a 0, 0; terreno(u, v) legge a ox + u, oz + v), il gruppo no (il kit
  // dei luoghi abbandonati scrive in coordinate del blocco): si portano sul sito. Prima restavano attorno all'origine
  // del blocco, cioè la rovina si disegnava al centro del blocco, lontano dal suo posto (le collisioni erano giuste).
  // Da vicino (entro ROVINE.vicino m, THREE.LOD alla quota del sito) anche conci caduti e pietre piccole (`fini`) e i
  // pezzi colorati (edera, bronzo, bocche dei pozzi); da lontano la sola pietra dei muri e degli archi.
  const pietra = (parti) => {
    const g = unisci(parti);
    if (!g) return null;
    g.translate(ox, 0, oz);
    invecchia(g, terreno, ox, oz);
    return g;
  };
  const geoV = fini.length ? pietra([...pezzi, ...fini]) : null;
  const geo = pietra(pezzi);
  if (geo) {
    const mat = materialeMuro(new THREE.Color(ROVINE.colore), 0.16);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `${r.object.name}-pietra`;
    const geoC = colorati.length ? unisciTinte(colorati) : null;
    if (geoV || geoC) {
      const hC = terreno(0, 0), lod = new THREE.LOD(), vicino = new THREE.Group();
      lod.name = `${r.object.name}-lod`;
      lod.position.set(ox, hC, oz);
      geo.translate(-ox, -hC, -oz);
      if (geoV) { geoV.translate(-ox, -hC, -oz); vicino.add(new THREE.Mesh(geoV, mat)); }
      else vicino.add(new THREE.Mesh(geo, mat));
      if (geoC) {
        geoC.translate(0, -hC, 0);                   // i pezzi colorati sono in coordinate del sito (non passano da `pietra`)
        vicino.add(new THREE.Mesh(geoC, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
        r.misure.chiamateVicino = 1;
      }
      lod.addLevel(vicino, 0);
      lod.addLevel(mesh, ROVINE.vicino);
      r.object.add(lod);
      r.misure.triangoliLontano = (r.misure.triangoli ?? 0) + geo.attributes.position.count / 3;
      r.misure.triangoli += ((geoV ?? geo).attributes.position.count + (geoC ? geoC.attributes.position.count : 0)) / 3;
    } else {
      r.object.add(mesh);
      r.misure.triangoli += geo.attributes.position.count / 3;
    }
    r.solidi.push(mesh);
    r.misure.chiamate++;
  }
  yield;
  if (pezzi.linee?.length) {
    // Fascia al piede dei muri rotti e dei monconi (?suolo=prova): erba alta, ortiche e sassi, come le mura dei borghi.
    const piede = creaPiedeMura({ linee: pezzi.linee, quota: (x, z) => suolo.getHeight(x, z), X: (u) => ox + u, Z: (u, v) => oz + v,
      ambiente: ambienteDelLuogo(carta, sito.x, sito.z, suolo.getHeight(ox, oz)), seme: (seme ^ 0x91ed) >>> 0,
      pietra: '#' + new THREE.Color(ROVINE.colore).getHexString(), nome: `${r.object.name}-piede` });
    r.object.add(piede.object);
    r.misure.chiamate += piede.chiamate;
    r.misure.triangoli += piede.triangoli;
  }
  // Suolo: solo i luoghi abbandonati tengono un'aia sbiadita; su una rovina è cresciuta l'erba.
  if (abbandonato) {
    const distForme = (u, v) => {
      let m = Infinity;
      for (const L of forme) m = Math.min(m, distRett(L, u, v));
      return m;
    };
    attaccaSuolo(r, [['terra', geoTerra(ROVINE.raggio, distForme, ox, oz, terreno, seme, [1, 3]), 0]]);
  }
  const tutte = [...(r.scatole ?? []), ...scatole];
  // Il bosco se la riprende (vegetazione.js, ALBERI_MURA.rovina): alberi giovani fra i muri. `liberoAlberi` in
  // coordinate del blocco: m dalla scatola più vicina (muri, pilastri, pozzo, altare); 0 fuori dal raggio.
  const liberoAlberi = abbandonato ? undefined : (X, Z) => {
    const u = X - ox, v = Z - oz;
    if (u * u + v * v > (ROVINE.raggio * 0.9) ** 2) return 0;
    let m = Infinity;
    for (const S of scatole) {
      const du = u - S.cu, dv = v - S.cv, l = Math.hypot(S.au, S.av) || 1, au = S.au / l, av = S.av / l;
      const x = Math.abs(du * au + dv * av) - S.hl, y = Math.abs(-du * av + dv * au) - S.hw;
      m = Math.min(m, Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(0, Math.max(x, y)));
    }
    for (const c of pezzi.passaggi) {
      const du = c.b[0] - c.a[0], dv = c.b[1] - c.a[1], l2 = du * du + dv * dv || 1;
      const t = Math.max(0, Math.min(1, ((u - c.a[0]) * du + (v - c.a[1]) * dv) / l2));
      m = Math.min(m, Math.hypot(u - c.a[0] - du * t, v - c.a[1] - dv * t) - c.r);
    }
    return m;
  };
  return { tipo: sito.tipo, sito, object: r.object, solidi: r.solidi,
    spingiFuori: spintaDaScatole(tutte, ox, oz, ROVINE.raggio + 20), quotaSuolo: () => null,
    dentro: () => false, aggiornaLuci: r.aggiornaLuci, sorgenti: r.sorgenti, misure: r.misure, edifici: r.edifici,
    raggio: ROVINE.raggio, centro: { x: ox, z: oz }, liberoAlberi };
}

// ─── Grotte e luoghi del fantastico (M8, passo 5) ──────────────────────────
// Qui la pietra non è muratura: una grotta e un cerchio di pietre sono roccia viva, senza corsi né malta. Perciò
// accanto alla mesh di muratura (materialeMuro, texture a corsi) ce n'è una seconda, a facce piatte e colore per
// vertice, che tiene roccia, terra del tumulo e legno. Il buio dentro la grotta è lo stesso materiale con il colore
// quasi nero: non costa una chiamata in più.
//
// I siti: `grotta` (10–15 per mondo, sul terreno più ripido della cella) e `fantastico` (8–12, in alto) con le
// varianti cerchio di pietre, tumulo, albero sacro e rovine antiche.

export const MISTERI = {
  raggio: 24,
  // Grotta (richiesta dell'utente, 1/12/2026: «un blocco liscio a forma di casetta»): antro ad arco irregolare che
  // entra nel pendio e sfuma nel buio (fasce a `fasce` m, ciascuna più stretta di `stringe`), imboccatura di massi e
  // terra smossa: `stipiti` grandi ai lati, `architrave` sopra l'arco, `mucchio` di massi e `zolle` di terra sopra e
  // ai lati verso monte, `sfasciume` di sassi a ventaglio verso valle. Misure in m.
  // Antro più fondo e buio più graduale (12/12/2026): prima era nero già a 2,7 m e non dava profondità.
  grotta: { imbocco: [3.4, 4.6], alto: [2.6, 3.4], arco: 9, fasce: [0, 0.8, 1.7, 2.7, 3.8, 5, 6.4, 8, 9.8], stringe: 0.94,
    buio: [0, 0.35, 0.6, 0.78, 0.9, 0.96, 1, 1, 1], stipite: [1.3, 1.8], architrave: 0.5, mucchio: [6, 10], masso: [0.6, 1.4],
    zolle: [5, 8], zolla: [0.8, 1.5], sfasciume: [12, 18],
    // Cumulo di terra sulla volta: `sopra` m sopra il guscio, scende di `scarpa` m per m, ± `rumore`; griglia a `passo`
    // m fino a `oltre` m dall'antro.
    cumulo: { sopra: 0.6, scarpa: 0.85, rumore: 0.25, passo: 0.8, oltre: 5, fuori: 2.6, cala: 0.75 },
    // Da vicino (richiesta dell'utente, 12/12/2026: luoghi curati; entro `vicino` m, oltre resta la forma di prima):
    // roccia a strati attorno all'imboccatura (`strati`: spessore, lastre per lato e quanto escono), detriti nel
    // primo tratto dell'antro, radici che pendono dal ciglio, muschio sulle facce in alto delle rocce (`muschio`:
    // quota della normale e parte delle facce), una traccia: fuoco spento (`fuoco`, probabilità) o ossa d'animale.
    vicino: 70,
    strati: { spesso: [0.32, 0.55], sopra: 1.7, lastra: [1.1, 2], lastre: [2, 3], esce: [0, 0.4], toni: [0.86, 1.08] },
    detriti: [7, 12], radici: [5, 9], radice: [0.5, 1.5], ciuffi: [4, 8],
    muschio: { su: 0.55, parte: 0.6, colore: [0.3, 0.36, 0.17] }, fuoco: 0.6 },
  cerchio: { raggio: [5, 9], pietre: [7, 12], alta: [1.8, 3.2], larga: [0.7, 1.3], spessa: [0.4, 0.7], cadute: [1, 2] },
  tumulo: { raggio: [7, 11], alto: [2, 3.2], anelli: 5, cordolo: [10, 16], porta: { largo: 1.5, alto: 1.6 } },
  albero: { tronco: { base: 1.5, cima: 1, alto: 5.5 }, chiome: [7, 10], chioma: [1.7, 2.7], pali: [2, 4], sassi: [8, 14] },
  antiche: { piano: [12, 9], gradino: 0.35, colonne: [6, 9], colonna: 0.85, alta: [1, 4.5], cadute: [1, 2], rocchi: 4 },
  colori: {
    roccia: [0.63, 0.59, 0.52], rocciaViva: [0.56, 0.53, 0.48], terraSmossa: [0.2, 0.15, 0.09], scuro: [0.045, 0.042, 0.04], terra: [0.36, 0.33, 0.24],
    erba: [0.33, 0.38, 0.22], fronde: [0.19, 0.32, 0.14], legno: [0.3, 0.23, 0.16], panno: [0.5, 0.18, 0.16], pietraChiara: 0xa8a295,
  },
};

/** Unisce geometrie dando a ciascuna un colore per vertice: una sola chiamata per roccia, terra e legno. */
export function unisciTinte(parti) {
  if (!parti.length) return null;
  const geos = parti.map(({ g }) => (g.index ? g.toNonIndexed() : g));
  const n = geos.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  geos.forEach((g, i) => {
    // Colore del pezzo; se la geometria ha già i suoi colori per vertice (antro che sfuma, rocce spigolose), si
    // moltiplicano per quello (c assente: restano com'erano).
    const p = g.attributes.position, [cr, cv, cb] = parti[i].c ?? [1, 1, 1], gc = g.attributes.color;
    pos.set(p.array, o * 3);
    for (let k = 0; k < p.count; k++) {
      const m = gc ? [gc.getX(k), gc.getY(k), gc.getZ(k)] : [1, 1, 1];
      col[3 * (o + k)] = cr * m[0]; col[3 * (o + k) + 1] = cv * m[1]; col[3 * (o + k) + 2] = cb * m[2];
    }
    o += p.count;
    g.dispose();
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();                      // non indicizzata: normali per faccia, facce piatte
  geo.computeBoundingSphere();
  return geo;
}

/** Blocco squadrato e storto, appoggiato al terreno: il mattone di tutto quello che è roccia. */
function blocco(c, ax, az, alto, rot, terreno, rnd, { affonda = 0.6, inclina = 0.25 } = {}) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const R = [[-ax, -az], [ax, -az], [ax, az], [-ax, az]]
    .map(([i, j]) => [c[0] + i * cs - j * sn, c[1] + i * sn + j * cs]);
  const h = terreno(c[0], c[1]);
  const y = R.map(() => h + alto + (rnd() - 0.5) * 2 * inclina * alto);
  return prisma(R, R, h - affonda, y);
}

/**
 * Masso: un icosaedro con i vertici tirati a caso, mezzo affondato nel terreno. Le scatole squadrate di `blocco` vanno
 * per le lastre e i rocchi di colonna, ma per la roccia viva sembrano casse: qui serve una forma irregolare.
 */
function masso(c, rx, ry, rz, terreno, rnd, affonda = 0.35) {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.72 + rnd() * 0.56;
    p.setXYZ(i, p.getX(i) * rx * k, p.getY(i) * ry * k, p.getZ(i) * rz * k);
  }
  g.translate(c[0], terreno(c[0], c[1]) + ry * (1 - affonda), c[1]);
  return g;
}

/** Cupola a facce piatte (tumulo): anelli dal centro al bordo, altezza a campana. */
function cupola(c, raggio, alto, anelli, nA, terreno) {
  const pos = [], idx = [];
  const p = (u, v, y) => { pos.push(u, y, v); return pos.length / 3 - 1; };
  const q = (d) => alto * Math.cos(Math.min(1, d / raggio) * Math.PI / 2);
  const centro = p(c[0], c[1], terreno(c[0], c[1]) + alto);
  const anello = [];
  for (let k = 1; k <= anelli; k++) {
    const d = raggio * k / anelli, fila = [];
    for (let j = 0; j < nA; j++) {
      const a = j / nA * Math.PI * 2, u = c[0] + Math.cos(a) * d, v = c[1] + Math.sin(a) * d;
      fila.push(p(u, v, terreno(u, v) + (k === anelli ? 0 : q(d))));
    }
    anello.push(fila);
  }
  for (let j = 0; j < nA; j++) idx.push(centro, anello[0][(j + 1) % nA], anello[0][j]);
  for (let k = 1; k < anelli; k++) for (let j = 0; j < nA; j++) {
    const a = anello[k - 1][j], b = anello[k - 1][(j + 1) % nA], cc = anello[k][j], d = anello[k][(j + 1) % nA];
    idx.push(a, b, cc, b, d, cc);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}

/**
 * Grotta o luogo del fantastico. Stessa forma di ritorno degli altri luoghi di M8.
 */
export function createMistero(suolo, sito, ox, oz, carta) {
  return completaPezzi(createMisteroAPezzi(suolo, sito, ox, oz, carta));
}

export function* createMisteroAPezzi(suolo, sito, ox, oz, carta) {
  const M = MISTERI, C = M.colori;
  const seme = hash2(Math.floor(sito.x), Math.floor(sito.z), (carta.seme ?? 1) ^ 0x6a17ec) || 1;
  let s0 = seme >>> 0 || 1;
  const rnd = () => ((s0 = (s0 * 1103515245 + 12345) >>> 0) / 4294967296);
  const terreno = (u, v) => suolo.getHeight(ox + u, oz + v);
  const fra = ([a, b]) => a + rnd() * (b - a);
  const quanti = (r) => Math.round(fra(r));
  const tinte = [], muratura = [], scatole = [];
  const fini = [];                                   // solo da vicino (THREE.LOD): dettagli piccoli
  let t0 = performance.now();
  const forse = function* () { if (performance.now() - t0 > PEZZO_MS) { yield; t0 = performance.now(); } };
  /** Colore con una variazione per pezzo, così la roccia non è tutta uguale. */
  const varia = (c, f = 0.1) => { const k = 1 + (rnd() - 0.5) * 2 * f; return [c[0] * k, c[1] * k, c[2] * k]; };
  const roccia = (g) => tinte.push({ g, c: varia(C.roccia) });

  // Direzione di monte: dove il terreno sale di più (la grotta sta su terreno ripido, l'imbocco guarda a valle).
  let su = [0, 1], dMax = -Infinity;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, d = terreno(Math.cos(a) * 7, Math.sin(a) * 7) - terreno(0, 0);
    if (d > dMax) { dMax = d; su = [Math.cos(a), Math.sin(a)]; }
  }
  const giu = [-su[0], -su[1]], lat = [-su[1], su[0]];

  if (sito.tipo === 'grotta') {
    // ─── Grotta: antro ad arco che entra nel pendio, imboccatura di massi e terra smossa ───
    // Prima: due stipiti e un architrave squadrati e un blocco nero, «una casetta appoggiata al pendio» (utente). Ora
    // il vano è un antro: fasce ad arco irregolare che entrano nel monte stringendosi, con le facce rivolte dentro
    // (da fuori non si vedono: dove il pendio le copre restano invisibili) e il colore che va dalla roccia al nero. Il
    // pavimento di ogni fascia non scende sotto il terreno, così dentro non spunta il prato. Attorno, rocce spigolose
    // (le stesse della vegetazione) e zolle di terra ammucchiate fanno l'imboccatura parte della montagna.
    const G = M.grotta, largo = fra(G.imbocco), alto = fra(G.alto), N = G.arco;
    // Colore della roccia: quello del terreno nel punto, come se fosse parete (pendenza 40°), così massi e antro sono
    // della stessa pietra del monte (prima: un grigio fisso, azzurrino su un terreno bruno).
    const cT = new THREE.Color();
    try { coloreMondo(carta)(cT, sito.x, sito.z, terreno(0, 0), 40); } catch { cT.setRGB(...C.rocciaViva); }
    const pietra = [cT.r, cT.g, cT.b], tonoSpig = 0.27;               // tonoSpig: grigio medio delle rocce spigolose
    const h0 = terreno(giu[0] * 1.2, giu[1] * 1.2);                        // soglia: il suolo appena davanti
    const rumore = Array.from({ length: N }, (_, j) => (j === 0 || j === N - 1 ? 0 : (rnd() - 0.5) * 0.24));
    const colAntro = (t) => pietra.map((v, k) => v * 0.8 + (C.scuro[k] - v * 0.8) * t);
    // Fasce dell'antro: la volta resta orizzontale (entra nel monte), il fondo sale col terreno (dentro non spunta il
    // prato) finché la grotta si chiude; fasce ad arco da destra (lat+) a sinistra. Ogni fascia ha anche un guscio
    // esterno 0,3 m più largo, con le facce verso fuori e il colore della roccia: dove l'antro sporge dal pendio (su
    // 30° un vano di 3 m entra davvero solo dopo ~5 m) da fuori si vede roccia, non il vuoto.
    const fasce = [];
    for (let r = 0; r < G.fasce.length; r++) {
      const d = G.fasce[r], sc = Math.pow(G.stringe, r), c = [su[0] * d, su[1] * d];
      const pav = Math.max(h0, ...[-1, 0, 1].map((k) => terreno(c[0] + lat[0] * k * largo / 2 * sc, c[1] + lat[1] * k * largo / 2 * sc) + 0.05));
      if (r > 1 && pav > h0 + alto * sc * 0.72) break;
      const pt = [], fuori = [];
      for (let j = 0; j < N; j++) {
        const th = Math.PI * j / (N - 1), k = 1 + rumore[j] * (r ? 0.6 : 1);
        const x = Math.cos(th) * largo / 2 * sc * k, y = Math.max(pav, h0 + Math.pow(Math.sin(th), 0.75) * alto * sc * k);
        pt.push([c[0] + lat[0] * x, y, c[1] + lat[1] * x]);
        const xo = Math.cos(th) * (largo / 2 * sc * k + 0.3), yo = Math.max(pav, h0 + Math.pow(Math.sin(th), 0.75) * (alto * sc * k + 0.3));
        fuori.push([c[0] + lat[0] * xo, yo - (j === 0 || j === N - 1 ? 0.4 : 0), c[1] + lat[1] * xo]);
      }
      fasce.push({ pt, fuori, pav, c, col: colAntro(G.buio[Math.min(r, G.buio.length - 1)]) });
    }
    fasce[fasce.length - 1].col = C.scuro;                         // il fondo è sempre nero
    {
      const pos = [], col = [];
      const tri = (a, b, cc, ca, cb, ccc, centro, versoDentro = true) => {   // faccia verso `centro` (o via da lui)
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const m = [centro[0] - a[0], centro[1] - a[1], centro[2] - a[2]];
        const giusto = (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0) === versoDentro;
        const [P, Q] = giusto ? [b, cc] : [cc, b], [cP, cQ] = giusto ? [cb, ccc] : [ccc, cb];
        pos.push(...a, ...P, ...Q); col.push(...ca, ...cP, ...cQ);
      };
      const esterno = pietra.map((v) => v * 0.85);
      for (let r = 0; r + 1 < fasce.length; r++) {
        const A = fasce[r], B = fasce[r + 1];
        const centro = [(A.c[0] + B.c[0]) / 2, (A.pav + B.pav) / 2 + alto * 0.3, (A.c[1] + B.c[1]) / 2];
        for (let j = 0; j + 1 < N; j++) {                          // volta (dentro) e guscio (fuori)
          tri(A.pt[j], A.pt[j + 1], B.pt[j + 1], A.col, A.col, B.col, centro);
          tri(A.pt[j], B.pt[j + 1], B.pt[j], A.col, B.col, B.col, centro);
          tri(A.fuori[j], A.fuori[j + 1], B.fuori[j + 1], esterno, esterno, esterno, centro, false);
          tri(A.fuori[j], B.fuori[j + 1], B.fuori[j], esterno, esterno, esterno, centro, false);
        }
        tri(A.pt[0], A.pt[N - 1], B.pt[N - 1], A.col, A.col, B.col, centro);   // pavimento
        tri(A.pt[0], B.pt[N - 1], B.pt[0], A.col, B.col, B.col, centro);
      }
      {
        // Fronte del guscio: l'anello fra la volta e il guscio, sulla prima fascia. Prima era aperto e da davanti, fra
        // i massi dell'imboccatura, si vedeva attraverso (riscontro dell'utente, 02/12: «sembra coperta da un telo»).
        const A = fasce[0], dietroA = [A.c[0] + su[0] * 1.5, A.pav + alto * 0.4, A.c[1] + su[1] * 1.5];
        for (let j = 0; j + 1 < N; j++) {
          tri(A.pt[j], A.pt[j + 1], A.fuori[j + 1], esterno, esterno, esterno, dietroA, false);
          tri(A.pt[j], A.fuori[j + 1], A.fuori[j], esterno, esterno, esterno, dietroA, false);
        }
      }
      const Z = fasce[fasce.length - 1], dietro = [Z.c[0] - su[0] * 2, Z.pav + alto * 0.2, Z.c[1] - su[1] * 2];
      const mezzo = [Z.c[0], Z.pav, Z.c[1]];
      for (let j = 0; j + 1 < N; j++) {
        tri(mezzo, Z.pt[j], Z.pt[j + 1], Z.col, Z.col, Z.col, dietro);                               // fondo, dentro
        tri([Z.c[0] + su[0] * 0.3, Z.pav, Z.c[1] + su[1] * 0.3], Z.fuori[j], Z.fuori[j + 1], esterno, esterno, esterno, dietro, false);   // e fuori
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      tinte.push({ g, c: null });
    }
    yield* forse();
    // ─── Cumulo di terra sopra e attorno all'antro (segnalazione dell'utente, 02/12: «dietro non è connessa con il
    // pendio e le rocce stanno sospese») ───
    // La volta resta orizzontale mentre il pendio sale: da monte e di lato si vedevano il guscio grigio e i massi
    // appoggiati sopra, staccati dal terreno. Un cumulo copre la volta (`G.cumulo.sopra` m sopra il guscio) e scende a
    // scarpata (`G.cumulo.scarpa`) fino al terreno, ai lati e verso valle; davanti all'imboccatura non c'è. Griglia
    // lungo gli assi della grotta, solo dove sta sopra il terreno; colore del terreno del punto (coloreMondo) con un po'
    // di terra smossa. Massi e zolle del mucchio si posano sul cumulo (suoloG).
    const K = G.cumulo, dFine = G.fasce[fasce.length - 1], hw = largo / 2 + 0.6, cima = h0 + alto + 0.3 + K.sopra;
    const onda = [rnd(), rnd(), rnd()].map((x) => x * 6.283);
    const copertura = (u, v) => {
      const d = u * su[0] + v * su[1], t = u * lat[0] + v * lat[1];
      if (Math.abs(t) < largo / 2 + 0.35 && d < 0.35) {
        // Davanti all'imboccatura niente; sulla prima fila (d = 0) il cumulo si posa sul bordo del guscio, lungo l'arco.
        if (d < -0.01) return -Infinity;
        const ct = Math.min(1, Math.abs(t) / (largo / 2 + 0.3));
        return h0 + Math.pow(Math.sqrt(1 - ct * ct), 0.75) * (alto + 0.3);
      }
      const e = Math.hypot(Math.max(0, Math.abs(t) - hw), Math.max(0, d - dFine - 0.5), Math.max(0, -d) * 2);
      const c = cima - e * K.scarpa + K.rumore * (Math.sin(d * 1.7 + onda[0]) * Math.sin(t * 1.3 + onda[1]) + 0.5 * Math.sin((d + t) * 3.1 + onda[2]));
      // Fuori dall'antro al massimo `fuori` m sopra il terreno, sempre meno allontanandosi: sui pendii ripidi la
      // scarpata non scende per decine di metri verso valle.
      return e > 0 ? Math.min(c, terreno(u, v) + Math.max(-1, K.fuori - e * K.cala)) : c;
    };
    const suoloG = (u, v) => Math.max(terreno(u, v), copertura(u, v));
    {
      // Una fila della griglia cade esattamente su d = 0 (il fronte del guscio).
      const passo = K.passo, d0g = -Math.ceil(K.oltre / passo) * passo, d1g = dFine + K.oltre, t1g = hw + K.oltre;
      const nd = Math.ceil((d1g - d0g) / passo), nt = Math.ceil(2 * t1g / passo);
      const P = [];
      for (let i = 0; i <= nd; i++) for (let j = 0; j <= nt; j++) {
        const d = d0g + passo * i, t = -t1g + 2 * t1g * j / nt;
        const u = su[0] * d + lat[0] * t, v = su[1] * d + lat[1] * t, h = terreno(u, v), c = copertura(u, v);
        P.push({ u, v, y: c > h ? c : h - 0.04, sopra: c > h + 0.03, buco: c === -Infinity, arco: Math.abs(d) < 0.01 && Math.abs(t) < largo / 2 + 0.35 });
      }
      const pos = [], col = [], cc = new THREE.Color();
      // Colore del terreno nel punto, con la pendenza del terreno (non del cumulo: sulla scarpata diventava roccia
      // bruna), un po' scurito perché le facce del cumulo sono piatte e prendono più luce del suolo liscio.
      const colMondo = (() => { try { return coloreMondo(carta); } catch { return null; } })();
      const colore = (q) => {
        const gu = terreno(q.u + 1, q.v) - terreno(q.u - 1, q.v), gv = terreno(q.u, q.v + 1) - terreno(q.u, q.v - 1);
        const pend = Math.atan(Math.hypot(gu, gv) / 2) * 57.3;
        if (colMondo) { try { colMondo(cc, sito.x + q.u, sito.z + q.v, terreno(q.u, q.v), pend); } catch { cc.setRGB(...C.terra); } }
        else cc.setRGB(...C.terra);
        return [cc.r * 0.72, cc.g * 0.72, cc.b * 0.72];
      };
      const colori = new Map();
      const colDi = (q) => { if (!colori.has(q)) colori.set(q, colore(q)); return colori.get(q); };
      const lati = new Map();                              // spigolo → quante facce lo usano (per i bordi)
      const tri = (ia, ib, ic) => {
        const a = P[ia], b = P[ib], c = P[ic];
        if (a.buco || b.buco || c.buco || !(a.sopra || b.sopra || c.sopra)) return;
        for (const [x, y] of [[ia, ib], [ib, ic], [ic, ia]]) { const k = x < y ? `${x},${y}` : `${y},${x}`; lati.set(k, (lati.get(k) ?? 0) + 1); }
        // Faccia in su (il verso della griglia dipende dagli assi della grotta).
        const ny = (c.u - a.u) * (b.v - a.v) - (b.u - a.u) * (c.v - a.v);
        const [B, Cq] = ny >= 0 ? [b, c] : [c, b];
        for (const q of [a, B, Cq]) { pos.push(q.u, q.y, q.v); col.push(...colDi(q)); }
      };
      for (let i = 0; i < nd; i++) for (let j = 0; j < nt; j++) {
        const a = i * (nt + 1) + j, b = a + 1, c = a + nt + 1, d = c + 1;
        tri(a, b, d); tri(a, d, c);
      }
      // Bordi chiusi: dove il cumulo finisce sopra il terreno (ai fianchi dell'imboccatura, ai margini) una parete scende
      // fin sotto il terreno, vista dai due lati; prima erano facce sottili viste di taglio, e da sotto si vedeva fuori.
      // Non sull'arco: lì sotto c'è l'imboccatura.
      for (const [k, n] of lati) {
        if (n !== 1) continue;
        const [ia, ib] = k.split(',').map(Number), a = P[ia], b = P[ib];
        if ((a.arco && b.arco) || !(a.sopra || b.sopra)) continue;
        const ga = { u: a.u, v: a.v, y: terreno(a.u, a.v) - 0.3 }, gb = { u: b.u, v: b.v, y: terreno(b.u, b.v) - 0.3 };
        for (const [x, y2, z] of [[a, b, gb], [a, gb, ga], [a, gb, b], [a, ga, gb]]) for (const q of [x, y2, z]) { pos.push(q.u, q.y, q.v); col.push(...colDi(q.y === undefined ? a : (q === ga ? a : q === gb ? b : q))); }
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        tinte.push({ g, c: null });
      }
    }
    yield* forse();
    // Rocce spigolose: posate col centro a quota y, ruotate di `ang`, colore del terreno di roccia.
    // `dove`: tinte (sempre) o fini (solo da vicino); `muschio`: parte delle facce in alto verdi di muschio.
    const MU = G.muschio;
    const rocciaIn = (c, y, r, o, ang, tinta = pietra, dove = tinte, muschio = 0) => {
      const g = rocciaSpigolosa(r, rnd, { dettaglio: r > 1 ? 1 : 0, tagli: 8, ...o });
      g.rotateY(ang); g.translate(c[0], y, c[1]);
      const k = varia(tinta.map((v) => v / tonoSpig), 0.08);           // le rocce spigolose hanno già il loro grigio
      if (muschio > 0) muschia(g, k, muschio);
      dove.push({ g, c: k });
    };
    // Muschio: sulle facce rivolte in su (normale oltre MU.su), a caso per `parte`; il colore del vertice si divide per
    // la tinta del pezzo, così dopo la moltiplicazione di unisciTinte resta il verde del muschio con un po' di scuro.
    const muschia = (g, k, parte) => {
      const p = g.attributes.position, col = g.attributes.color;
      if (!col || g.index) return;
      for (let i = 0; i + 2 < p.count; i += 3) {
        const ax = p.getX(i + 1) - p.getX(i), ay = p.getY(i + 1) - p.getY(i), az = p.getZ(i + 1) - p.getZ(i);
        const bx = p.getX(i + 2) - p.getX(i), by = p.getY(i + 2) - p.getY(i), bz = p.getZ(i + 2) - p.getZ(i);
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1;
        if (Math.abs(ny) / l < MU.su || rnd() > parte) continue;
        const s = 0.75 + rnd() * 0.4;
        for (let j = i; j < i + 3; j++) col.setXYZ(j, MU.colore[0] * s / k[0], MU.colore[1] * s / k[1], MU.colore[2] * s / k[2]);
      }
      col.needsUpdate = true;
    };
    const angLat = Math.atan2(-lat[1], lat[0]);
    const d0 = 0.35;
    for (const lato of [1, -1]) {                                   // stipiti: massi grandi ai lati dell'arco
      const r = fra(G.stipite), t = lato * (largo / 2 + r * 0.55), c = [su[0] * d0 + lat[0] * t, su[1] * d0 + lat[1] * t];
      rocciaIn(c, h0 + r * 0.45, r, { sx: 0.75, sy: 1.15, sz: 0.9 }, angLat + (rnd() - 0.5) * 0.6, pietra, tinte, MU.parte * 0.6);
      scatole.push({ cu: c[0], cv: c[1], au: lat[0], av: lat[1], hl: r * 0.7, hw: r * 0.8 });
    }
    {                                                              // architrave: un masso lungo sull'arco, e a volte un secondo
      const r = largo / 2 + 0.5, c = [su[0] * (d0 + 0.45), su[1] * (d0 + 0.45)];
      rocciaIn(c, h0 + alto - 0.15 + r * G.architrave * 0.75, r, { sx: 1, sy: G.architrave, sz: 0.55 }, angLat + (rnd() - 0.5) * 0.25);
      if (rnd() < 0.6) {
        const c2 = [su[0] * (d0 + 1.2) + lat[0] * (rnd() - 0.5) * largo * 0.6, su[1] * (d0 + 1.2) + lat[1] * (rnd() - 0.5) * largo * 0.6];
        rocciaIn(c2, Math.max(h0 + alto + 0.8, suoloG(...c2) + r * 0.15), r * 0.7, { sx: 0.9, sy: 0.6, sz: 0.8 }, rnd() * 6.28);
      }
    }
    yield* forse();
    // Mucchio di massi sopra e ai lati, verso monte; zolle di terra smossa fra i massi.
    const mucchio = (n, rr, tinta, sy, muschio = 0) => {
      for (let k = 0; k < n; k++) {
        const t = (rnd() - 0.5) * 2 * (largo / 2 + 3), d = d0 + 0.6 + rnd() * 3.6, c = [su[0] * d + lat[0] * t, su[1] * d + lat[1] * t];
        const r = fra(rr), sopraArco = Math.abs(t) < largo / 2 + 0.5 ? h0 + alto + 0.3 + r * sy * 0.8 : -Infinity;   // non dentro la volta
        // Posati sul cumulo (o sul terreno), affondati per un terzo: niente massi sospesi.
        rocciaIn(c, Math.max(suoloG(...c) + r * sy * 0.3, sopraArco), r, { sx: 1, sy, sz: 0.9 }, rnd() * 6.28, tinta, tinte, muschio);
      }
    };
    mucchio(quanti(G.mucchio), G.masso, pietra, 0.7, MU.parte);
    mucchio(quanti(G.zolle), G.zolla, pietra.map((v, k) => v * 0.45 + C.terraSmossa[k] * 0.55), 0.32);   // terra smossa: bruna, del colore del posto
    // Ghiaione: sassi davanti, a ventaglio verso valle.
    for (let k = 0, n = quanti(G.sfasciume); k < n; k++) {
      const a = (rnd() - 0.5) * 2.2, d = 1.5 + rnd() * 7, dir = [giu[0] * Math.cos(a) - giu[1] * Math.sin(a), giu[1] * Math.cos(a) + giu[0] * Math.sin(a)];
      const c = [dir[0] * d + lat[0] * (rnd() - 0.5) * 2, dir[1] * d + lat[1] * (rnd() - 0.5) * 2], l = 0.18 + rnd() * 0.5 * (1 - d / 10);
      rocciaIn(c, terreno(...c) + l * 0.15, l, { sx: 1, sy: 0.55, sz: 0.85 }, rnd() * 6.28);
    }
    yield* forse();
    // ─── Da vicino (MISTERI.grotta.vicino): roccia a strati, detriti, radici, ciuffi, muschio, una traccia ───
    {
      const S = G.strati, MG = [...C.legno].map((v) => v * 0.55);
      // Pavimento dell'antro a d m dentro (le fasce), per posare detriti e traccia.
      const pavA = (d) => {
        for (let r = 0; r + 1 < fasce.length; r++) {
          const a = G.fasce[r], b = G.fasce[r + 1];
          if (d <= b) return fasce[r].pav + (fasce[r + 1].pav - fasce[r].pav) * Math.max(0, (d - a) / (b - a));
        }
        return fasce[fasce.length - 1].pav;
      };
      // Mezza larghezza dell'arco alla quota y (stessa curva delle fasce: y = h0 + sin(th)^0.75 · alto).
      const aperto = (y) => {
        const q = (y - h0) / alto;
        if (q >= 1) return 0;
        const sn = Math.pow(Math.max(0, q), 4 / 3);
        return largo / 2 * Math.sqrt(1 - sn * sn) * 1.12 + 0.12;           // con il rumore dell'arco e un margine
      };
      // Roccia a strati: corsi di lastre orizzontali sul fronte, ai lati dell'arco e sopra; ogni corso esce un po' di
      // più o di meno (cengie) e ha il suo tono, così si leggono gli strati della montagna.
      let y = h0 - 0.25, corso = 0;
      while (y < h0 + alto + S.sopra) {
        const sp = fra(S.spesso), ym = y + sp / 2, tono = corso % 2 ? S.toni[0] : S.toni[1];
        const tinta = pietra.map((v, k) => v * tono * (k === 0 ? 1.02 : 1));
        const w = y > h0 + alto + 0.25 ? 0 : aperto(y);
        const esce = fra(S.esce), lati = w > 0 ? [1, -1] : [0];
        for (const lato of lati) {
          let t = lato ? w : -(largo / 2 + 1.2 + rnd());
          const fine = lato ? w + 1.6 + rnd() * 1.4 - corso * 0.08 : -t;
          for (let k = 0, n = lato ? quanti(S.lastre) : 9; k < n && t < fine; k++) {
            const L = fra(S.lastra), tc = t + L / 2, d = d0 - 0.05 + esce + (rnd() - 0.5) * 0.2;
            const c = [su[0] * d + lat[0] * (lato || 1) * tc, su[1] * d + lat[1] * (lato || 1) * tc];
            rocciaIn(c, ym, L / 2, { sx: 1, sy: sp / L * 1.1, sz: 0.7 + rnd() * 0.3, profondita: [0.7, 0.92] },
              angLat + (rnd() - 0.5) * 0.12, tinta, fini, corso > 0 ? G.muschio.parte * 0.5 : 0);
            t += L * (0.82 + rnd() * 0.12);
          }
        }
        y += sp * 0.92;
        corso++;
        yield* forse();
      }
      // Detriti: sassi e scaglie nel primo tratto dell'antro e sulla soglia.
      for (let k = 0, n = quanti(G.detriti); k < n; k++) {
        const d = -1 + rnd() * 4, t = (rnd() - 0.5) * largo * 0.75, c = [su[0] * d + lat[0] * t, su[1] * d + lat[1] * t];
        const l = 0.1 + rnd() * 0.28, base = d > 0.2 ? pavA(d) : terreno(...c);
        rocciaIn(c, base + l * 0.2, l, { sx: 1, sy: 0.5, sz: 0.8 }, rnd() * 6.28, pietra, fini, d < 0.5 ? 0.4 : 0);
      }
      // Radici che pendono dal ciglio sopra l'arco: tubi sottili storti, scuri.
      const ciglio = h0 + alto + 0.35;
      for (let k = 0, n = quanti(G.radici); k < n; k++) {
        const t = (rnd() - 0.5) * (largo + 1.4), L = fra(G.radice), g = new THREE.CylinderGeometry(0.035, 0.008, L, 4, 3, true);
        const p = g.attributes.position, fase = rnd() * 6.28, curva = 0.08 + rnd() * 0.12;
        for (let i = 0; i < p.count; i++) {
          const q = 0.5 - p.getY(i) / L;                                          // 0 in cima, 1 in fondo
          p.setX(i, p.getX(i) + Math.sin(q * 3 + fase) * curva * q);
          p.setZ(i, p.getZ(i) - q * q * 0.15);
        }
        g.rotateY(Math.atan2(su[0], su[1]));
        const yc = Math.max(ciglio, aperto(ciglio) > Math.abs(t) ? ciglio : h0 + alto * 0.85);
        g.translate(su[0] * (d0 - 0.2) + lat[0] * t, yc - L / 2 + 0.1, su[1] * (d0 - 0.2) + lat[1] * t);
        fini.push({ g, c: varia(MG, 0.2) });
      }
      // Ciuffi d'erba e felci sulle cengie in alto e sul ciglio.
      for (let k = 0, n = quanti(G.ciuffi); k < n; k++) {
        const t = (rnd() - 0.5) * (largo + 3), d = d0 + 0.2 + rnd() * 0.5, c = [su[0] * d + lat[0] * t, su[1] * d + lat[1] * t];
        const yc = Math.max(suoloG(...c), Math.abs(t) < largo / 2 + 0.3 ? ciglio + 0.25 : h0) ;
        for (let f = 0; f < 4; f++) {
          const g = new THREE.ConeGeometry(0.05, 0.35 + rnd() * 0.3, 3, 1, true), a = f * 1.6 + rnd();
          g.translate(0, 0.2, 0); g.rotateZ(0.35 + rnd() * 0.3); g.rotateY(a);
          g.translate(c[0], yc, c[1]);
          fini.push({ g, c: varia(C.erba, 0.15) });
        }
      }
      // Una traccia: fuoco spento sotto la volta (cerchio di sassi, cenere, tizzoni) o ossa d'animale.
      const dT = 0.8 + rnd() * 0.6, tT = (rnd() - 0.5) * largo * 0.25, cT0 = [su[0] * dT + lat[0] * tT, su[1] * dT + lat[1] * tT], hT = pavA(dT);
      if (rnd() < G.fuoco) {
        const cen = new THREE.CylinderGeometry(0.38, 0.42, 0.04, 9);
        cen.translate(cT0[0], hT + 0.01, cT0[1]);
        fini.push({ g: cen, c: [0.16, 0.15, 0.14] });
        for (let k = 0; k < 9; k++) {
          const a = k / 9 * 6.283 + rnd() * 0.3, c = [cT0[0] + Math.cos(a) * 0.5, cT0[1] + Math.sin(a) * 0.5];
          rocciaIn(c, hT + 0.05, 0.11 + rnd() * 0.05, { sx: 1, sy: 0.7, sz: 0.9 }, rnd() * 6.28, pietra.map((v) => v * 0.7), fini);
        }
        for (let k = 0; k < 3; k++) {
          const g = new THREE.BoxGeometry(0.07, 0.07, 0.6 + rnd() * 0.25);
          g.rotateX((rnd() - 0.5) * 0.3); g.rotateY(k * 2.1 + rnd() * 0.5);
          g.translate(cT0[0], hT + 0.06 + k * 0.03, cT0[1]);
          fini.push({ g, c: [0.07, 0.06, 0.05] });
        }
      } else {
        const osso = [0.74, 0.7, 0.6];
        for (let k = 0; k < 5; k++) {
          const L = 0.18 + rnd() * 0.25, g = new THREE.CylinderGeometry(0.018, 0.022, L, 4);
          g.rotateZ(Math.PI / 2); g.rotateY(rnd() * 6.28);
          g.translate(cT0[0] + (rnd() - 0.5) * 0.9, hT + 0.03, cT0[1] + (rnd() - 0.5) * 0.9);
          fini.push({ g, c: varia(osso, 0.08) });
        }
        const cr = new THREE.IcosahedronGeometry(0.09, 0);
        cr.scale(1, 0.75, 1.35); cr.rotateY(rnd() * 6.28);
        cr.translate(cT0[0] + (rnd() - 0.5) * 0.5, hT + 0.06, cT0[1] + (rnd() - 0.5) * 0.5);
        fini.push({ g: cr, c: osso });
        const tana = new THREE.CylinderGeometry(0.55, 0.65, 0.03, 8);          // terra raspata, un giaciglio
        tana.scale(1, 1, 0.75); tana.translate(cT0[0], hT + 0.005, cT0[1]);
        fini.push({ g: tana, c: C.terraSmossa.map((v) => v * 0.9) });
      }
    }
    // Ostacoli: il mucchio e i fianchi; nell'antro si entra di un metro.
    { // il mucchio e il cumulo sopra la volta, fino al fondo dell'antro
      const a0 = d0 + 0.9, a1 = Math.max(d0 + 5.4, G.fasce[fasce.length - 1] + 1.5);
      scatole.push({ cu: su[0] * (a0 + a1) / 2, cv: su[1] * (a0 + a1) / 2, au: lat[0], av: lat[1], hl: largo / 2 + 3, hw: (a1 - a0) / 2 });
    }
    for (const lato of [1, -1]) {
      const t = lato * (largo / 2 + 2.4);
      scatole.push({ cu: su[0] * (d0 + 1.2) + lat[0] * t, cv: su[1] * (d0 + 1.2) + lat[1] * t, au: lat[0], av: lat[1], hl: 1.4, hw: 1.6 });
    }
  } else if (sito.variante === 'cerchio di pietre') {
    // ─── Cerchio di pietre: lastre infisse, un po' storte; una o due cadute ───
    const R = fra(M.cerchio.raggio), n = quanti(M.cerchio.pietre), cad = quanti(M.cerchio.cadute);
    const fase = rnd() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = fase + k / n * Math.PI * 2 + (rnd() - 0.5) * 0.14, d = R * (0.94 + rnd() * 0.12);
      const c = [Math.cos(a) * d, Math.sin(a) * d];
      const la = fra(M.cerchio.larga), sp = fra(M.cerchio.spessa), al = fra(M.cerchio.alta);
      if (k < cad) {                                   // caduta: lunga a terra, verso l'esterno
        roccia(blocco(c, al / 2, la / 2, sp, a, terreno, rnd, { affonda: 0.2, inclina: 0.05 }));
      } else {
        roccia(blocco(c, sp / 2, la / 2, al, a + Math.PI / 2, terreno, rnd, { affonda: 0.7, inclina: 0.1 }));
        scatole.push({ cu: c[0], cv: c[1], au: Math.cos(a), av: Math.sin(a), hl: sp / 2, hw: la / 2 });
      }
      yield* forse();
    }
  } else if (sito.variante === 'tumulo') {
    // ─── Tumulo: cupola d'erba, cordolo di pietre, porta di tre lastre a valle ───
    const R = fra(M.tumulo.raggio), H = fra(M.tumulo.alto);
    tinte.push({ g: cupola([0, 0], R, H, M.tumulo.anelli, 24, terreno), c: varia(C.erba, 0.06) });
    const nC = quanti(M.tumulo.cordolo);
    for (let k = 0; k < nC; k++) {
      const a = k / nC * Math.PI * 2, c = [Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02];
      roccia(masso(c, 0.55, 0.45 + rnd() * 0.25, 0.4, terreno, rnd, 0.4));
    }
    yield* forse();
    const P = M.tumulo.porta;
    const cP = [giu[0] * (R * 0.92), giu[1] * (R * 0.92)];
    for (const lato of [1, -1]) {                      // stipiti
      const c = [cP[0] + lat[0] * lato * (P.largo / 2 + 0.3), cP[1] + lat[1] * lato * (P.largo / 2 + 0.3)];
      roccia(blocco(c, 0.3, 0.45, P.alto, Math.atan2(lat[1], lat[0]), terreno, rnd, { affonda: 0.5, inclina: 0.04 }));
    }
    roccia(blocco(cP, P.largo / 2 + 0.9, 0.45, P.alto + 0.45, Math.atan2(lat[1], lat[0]), terreno, rnd, { affonda: 0, inclina: 0.03 }));
    const cB = [cP[0] + su[0] * 0.9, cP[1] + su[1] * 0.9];
    tinte.push({ g: blocco(cB, P.largo / 2 - 0.1, 0.6, P.alto - 0.15, Math.atan2(lat[1], lat[0]), terreno, rnd, { affonda: 0.2, inclina: 0 }), c: C.scuro });
    scatole.push({ cu: 0, cv: 0, au: 1, av: 0, hl: R * 0.8, hw: R * 0.8 });
  } else if (sito.variante === 'albero sacro') {
    // ─── Albero sacro: tronco grosso, chioma a blocchi, sassi e pali con i panni ───
    const T = M.albero.tronco, h = terreno(0, 0);
    const R0 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [i * T.base / 2, j * T.base / 2]);
    const R1 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [i * T.cima / 2, j * T.cima / 2]);
    tinte.push({ g: prisma(R0, R1, h - 0.8, h + T.alto), c: varia(C.legno, 0.08) });
    scatole.push({ cu: 0, cv: 0, au: 1, av: 0, hl: T.base / 2, hw: T.base / 2 });
    const nC = quanti(M.albero.chiome);
    for (let k = 0; k < nC; k++) {
      const a = rnd() * Math.PI * 2, d = k ? 1.2 + rnd() * 2.2 : 0, r = fra(M.albero.chioma);
      const g = new THREE.IcosahedronGeometry(r, 0);
      g.translate(Math.cos(a) * d, h + T.alto + (k ? 0.4 + rnd() * 2.6 : 1.6), Math.sin(a) * d);
      tinte.push({ g, c: varia(C.fronde, 0.16) });
      yield* forse();
    }
    for (let k = 0, n = quanti(M.albero.sassi); k < n; k++) {
      const a = rnd() * Math.PI * 2, d = 2.2 + rnd() * 2.4, l = 0.3 + rnd() * 0.5;
      roccia(masso([Math.cos(a) * d, Math.sin(a) * d], l / 2, l / 2 * 0.6, l / 2 * 0.8, terreno, rnd, 0.4));
    }
    for (let k = 0, n = quanti(M.albero.pali); k < n; k++) {
      const a = rnd() * Math.PI * 2, d = 3.5 + rnd() * 2.5, c = [Math.cos(a) * d, Math.sin(a) * d];
      tinte.push({ g: blocco(c, 0.09, 0.09, 1.7 + rnd() * 0.6, rnd(), terreno, rnd, { affonda: 0.5, inclina: 0.06 }), c: varia(C.legno) });
      const hp = terreno(c[0], c[1]) + 1.5;
      tinte.push({ g: blocco([c[0] + 0.12, c[1]], 0.02, 0.22, 0, rnd(), () => hp, rnd, { affonda: -0.7, inclina: 0 }), c: varia(C.panno, 0.18) });
    }
  } else {
    // ─── Rovine antiche: basamento a gradini, colonne spezzate, due colonne a terra in rocchi ───
    const A = M.antiche, [pl, pf] = A.piano, av = rnd() * Math.PI * 2;
    const dir = [Math.cos(av), Math.sin(av)], nrm = [-dir[1], dir[0]];
    const pt = (du, dv) => [dir[0] * du + nrm[0] * dv, dir[1] * du + nrm[1] * dv];
    const hP = terreno(0, 0);
    for (const [k, g] of [[0, 0], [1, 1]]) {
      const a = pl / 2 + (1 - g) * 0.8, b = pf / 2 + (1 - g) * 0.8;
      const R = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => pt(i * a, j * b));
      muratura.push(prisma(R, R, hP - 1 + g * A.gradino, hP + g * A.gradino + A.gradino));
    }
    const base = hP + 2 * A.gradino;
    const n = quanti(A.colonne), cad = quanti(A.cadute);
    for (let k = 0; k < n; k++) {
      // Lungo i due lati lunghi del basamento, alternate.
      const lato = k % 2 ? 1 : -1, t = (Math.floor(k / 2) + 0.5) / Math.ceil(n / 2);
      const c = pt(-pl / 2 + 1.2 + t * (pl - 2.4), lato * (pf / 2 - 1.2));
      const al = fra(A.alta);
      const R0 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [c[0] + i * A.colonna / 2, c[1] + j * A.colonna / 2]);
      const R1 = R0.map(([u, v]) => [c[0] + (u - c[0]) * 0.86, c[1] + (v - c[1]) * 0.86]);
      muratura.push(prisma(R0, R1, base - 0.2, [base + al, base + al - 0.12, base + al - 0.2, base + al - 0.08]));
      scatole.push({ cu: c[0], cv: c[1], au: 1, av: 0, hl: A.colonna / 2, hw: A.colonna / 2 });
      yield* forse();
    }
    for (let k = 0; k < cad; k++) {                    // colonne a terra, in rocchi staccati
      const a = av + Math.PI / 2 + (rnd() - 0.5) * 1.2, d = pf / 2 + 2 + rnd() * 4;
      const c0 = [Math.cos(a) * d, Math.sin(a) * d], dd = [Math.cos(a + Math.PI / 2), Math.sin(a + Math.PI / 2)];
      for (let j = 0; j < A.rocchi; j++) {
        const c = [c0[0] + dd[0] * j * (A.colonna + 0.25), c0[1] + dd[1] * j * (A.colonna + 0.25)];
        muratura.push(blocco(c, A.colonna / 2, A.colonna / 2, A.colonna, a, terreno, rnd, { affonda: 0.35, inclina: 0.05 }));
      }
    }
  }
  yield;

  const object = new THREE.Group();
  object.name = `${sito.tipo}-${sito.id}`;
  // Le geometrie stanno in coordinate del sito (le quote le legge terreno(u, v) a ox + u, oz + v): l'oggetto va
  // portato sul sito. Prima restava all'origine del blocco, e grotte e luoghi del fantastico si disegnavano spostati
  // di quanto il sito dista dal centro del blocco (le collisioni invece erano al posto giusto).
  object.position.set(ox, 0, oz);
  object.updateMatrixWorld(true);
  const solidi = [];
  const misure = { case: 0, edifici: 0, chiamate: 0, triangoli: 0 };
  // Con i dettagli da vicino (grotta): THREE.LOD con la forma intera entro MISTERI.grotta.vicino m e quella di prima
  // oltre; stessa chiamata, un solo livello visibile. Il LOD sta alla quota del luogo (la distanza è dal suo punto).
  const geoV = fini.length ? unisciTinte([...tinte, ...fini]) : null;
  const geoT = unisciTinte(tinte);
  if (geoT) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const mesh = new THREE.Mesh(geoT, m);
    mesh.name = `${object.name}-roccia`;
    if (geoV) {
      const hC = terreno(0, 0), lod = new THREE.LOD();
      lod.name = `${object.name}-lod`;
      lod.position.y = hC;
      geoV.translate(0, -hC, 0); geoT.translate(0, -hC, 0);
      const vicina = new THREE.Mesh(geoV, m);
      vicina.name = `${object.name}-roccia-vicina`;
      lod.addLevel(vicina, 0);
      lod.addLevel(mesh, M.grotta.vicino);
      object.add(lod);
      misure.triangoliLontano = geoT.attributes.position.count / 3;
      misure.triangoli += geoV.attributes.position.count / 3;
    } else {
      object.add(mesh);
      misure.triangoli += geoT.attributes.position.count / 3;
    }
    solidi.push(mesh);                               // per la camera basta la forma semplice
    misure.chiamate++;
  }
  const geoM = unisci(muratura);
  if (geoM) {
    invecchia(geoM, terreno, 0, 0);                  // coordinate del sito (terreno le sposta già di ox, oz)
    const mesh = new THREE.Mesh(geoM, materialeMuro(new THREE.Color(C.pietraChiara), 0.16));
    mesh.name = `${object.name}-pietra`;
    object.add(mesh);
    solidi.push(mesh);
    misure.chiamate++;
    misure.triangoli += geoM.attributes.position.count / 3;
  }
  yield;
  return { tipo: sito.tipo, sito, object, solidi,
    spingiFuori: spintaDaScatole(scatole, ox, oz, M.raggio + 20), quotaSuolo: () => null,
    dentro: () => false, aggiornaLuci: () => {}, sorgenti: [], misure, raggio: M.raggio,
    // La grotta si apre come un edificio (main.js, apriGrotta): la «porta» è l'imboccatura, rivolta a valle.
    edifici: sito.tipo === 'grotta'
      ? [{ tipo: 'grotta', nome: 'La grotta', sito, porta: { x: ox + giu[0] * 0.5, z: oz + giu[1] * 0.5, nx: giu[0], nz: giu[1] } }] : [] };
}
