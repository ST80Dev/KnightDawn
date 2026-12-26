// Knight Dawn — villaggi e ovili del mondo generato (M8, passo 2). Piano: docs/ESPLORAZIONE_3D.md, «M8 — Luoghi del
// mondo». Usa il kit di edifici di M7 (edifici3d.js: case, edifici nominati, torce, finestre accese), lo stesso dei
// borghi e della campagna: stesso stile, stesse prestazioni (una chiamata per materiale, dettagli a istanze per zone
// spente da lontano).
//
// Pianta (vie, vicoli, piazza, lotti delle case) dal generatore, js/mondo/villaggi.js, che ne spiana anche i terrazzi
// nel terreno finale (segnalato dall'utente: vie e terra battuta stese sul pendio, strada sconnessa, piazza senza nulla
// attorno). Qui si disegna:
//   - le VIE: le strade della rete dentro il paese (nastri di terra più scura sopra il loro ripiano), i vicoli lungo le
//     curve di livello, il sentiero oltre la piazza (villaggio con una sola strada) che si assottiglia nell'erba;
//   - la PIAZZA con il pozzo (selciata nei villaggi grandi, di terra nelle frazioni); pieve e locanda le stanno attorno;
//   - le CASE sui loro lotti, con la porta verso la via o la piazza; TERRA BATTUTA continua tra le case, attorno a quasi
//     tutte e per qualche metro oltre il nucleo (bordo frastagliato).
//   - Ovile: una stalla con il recinto e un pagliaio, terra calpestata attorno (senza pianta, sul terreno com'è).
// Gli alberi non crescono nel villaggio: main.js passa alla vegetazione un piano rotondo per sito (pianoDelSito).
//
// Costruzione a pezzi (blocco che segue il cavaliere, M7 passo 9): createVillaggioAPezzi è un generatore che cede il
// passo ogni ~PEZZO_MS ms e restituisce lo stesso oggetto di createVillaggio.

import { arredaVillaggio } from './cortili3d.js';
import * as THREE from 'three';
import { creaKit, creaPiedeMura, piedeDelMuro, completaPezzi, siToccano, PEZZO_MS, EDIFICI, formaCasale } from './edifici3d.js';
// Geometrie e utilità comuni di M7 (sola lettura: rocca3d.js non si tocca).
import { localeDelLuogo, appoggiaSulTerreno, dentroPoligono, distanzaContorno, prisma, unisci, materialeMuro, tonoDelLuogo, areaPoligono, normaleLato, stendardiNelBlocco,
  distanzaLotto, distanzaScatola } from './rocca3d.js';
import { quotaFinale, livelloLago, tracciatiFiumi, SCENA } from '../mondo/scena.js';
import { distanzaStrada } from '../mondo/strade.js';
import { hash2 } from '../mondo/rumore.js';
import { raggioSito, climaDelLuogo, ambienteDelLuogo } from '../mondo/siti.js';

export const VILLAGGI = {
  frazione: { pozzo: 1 },   // il pozzo c'è sempre (segnalazione dell'utente, 07/12/2026: niente da usare in paese)
  villaggio: { pozzo: 1 },
  // Pieve: la chiesa del kit, più piccola (EDIFICI.chiesa è quella del borgo); stesse misure di PIANTA.misure.chiesa.
  pieve: { largo: 9, fondo: 16, piani: 2 },
  // Ovile (la pianta dei villaggi la fa js/mondo/villaggi.js):
  dislivello: 2.6,          // m: dislivello massimo sotto la stalla (lo zoccolo copre il resto)
  strada: { libero: 3.5 },  // m oltre il bordo della banchina della rete
  margine: 2.2,             // m tra due edifici
  // Gente (abitanti3d.js; 07/12/2026): quanti camminano per le vie e il sentiero, e quante case rurali hanno qualcuno
  // al lavoro nell'orto. Densità moderata: le persone del blocco sono tutte in una chiamata (persone3d.js).
  gente: { villaggio: { cammina: 8, orti: 3, campi: 6 }, frazione: { cammina: 4, orti: 2, campi: 4 }, ovile: { cammina: 0, orti: 0, campi: 1 } },
  // Contadini nei campi attorno (richiesta dell'utente, 07/12/2026): fra `campi.da` e `campi.a` m dal centro, lontano
  // dalle strade, in piano e all'asciutto; metà al lavoro con la zappa, metà avanti e indietro su un tratto di `tratto` m.
  campi: { da: 60, a: 300, strada: 6, pendenza: 0.16, tratto: 30, prove: 24 },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Polilinea con un punto ogni `passo` m (i percorsi di chi cammina, abitanti3d.js). */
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

// Varianti degli edifici dei paesi (js/mondo/villaggi.js, PIANTA.misure): l'osteria della frazione è la taverna più
// piccola, a un piano e mezzo; con le stesse porte e le stesse azioni della taverna (tipo 'taverna').
const VARIANTI = {
  osteria: { nome: 'Osteria', largo: 9, fondo: 7.5, piani: 2 },
  osteriaPiccola: { nome: 'Osteria', largo: 7.5, fondo: 6.5, piani: 1, graticcio: false },
  fabbroPiccolo: { tettoia: 0 },                // senza la tettoia accanto
};

/**
 * Piano rotondo per tenere fuori la vegetazione (formato dei piani di luoghi.js, distanzaPiano di scena.js). Dentro il
 * piano niente vegetazione; oltre, per VEGETAZIONE.spianata m, solo erba e sassi: con raggio 0,7 R gli alberi restano
 * fuori da tutto il villaggio, e oltre la terra battuta cresce l'erba.
 */
export function pianoDelSito(s, frazione = 0.7) {
  const r = frazione * raggioSito(s);
  return { cx: s.x, cz: s.z, ux: 1, uz: 0, a: r, b: r, r, s: 4 };
}

// ─── Suolo del villaggio ───────────────────────────────────────────────────
// Terra battuta: una griglia che copre solo dove serve (entro `margine` m da case, aie e strade, con il bordo che
// ondeggia), alpha per vertice e alphaTest: bordo frastagliato, nessuna trasparenza da ordinare. Strade: nastri di
// terra più scura. Piazzetta selciata (villaggi grandi). Al più 3 chiamate, 1–2 cm sopra il terreno (il cavaliere vi
// cammina sul terreno: a 6–8 cm i piedi affondavano); l'ordine fra i pezzi lo dà il polygonOffset (attaccaSuolo).
// La griglia della terra battuta è un terzo della cella del terreno (2,60 m), allineata ai suoi vertici e con la stessa
// diagonale: ogni triangolo sta dentro un triangolo del terreno e lo segue esattamente (geoTerra).
export const SUOLO = { sopra: 0.01, passo: SCENA.lato / SCENA.celle / 3, tessera: 4, margine: [3, 7], aia: 6, sfuma: 14 };
const _tex = {};
/** 0 terra battuta, 1 selciato rustico, 2 carreggiata (solchi delle ruote), 3 orto arato: 512 px = SUOLO.tessera m. */
function texturaSuolo(tipo) {
  if (_tex[tipo]) return _tex[tipo];
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  let sm = [2718, 4711, 1618, 3141][tipo];
  const rnd = () => ((sm = (sm * 1103515245 + 12345) >>> 0) / 4294967296);
  // Terra battuta chiara e polverosa (richiesta dell'utente: la terra scura sembrava fango); carreggiata poco più bruna;
  // l'orto è terra rivoltata, scura e umida.
  g.fillStyle = ['rgb(198,178,142)', 'rgb(158,144,124)', 'rgb(150,126,96)', 'rgb(104,84,58)'][tipo];
  g.fillRect(0, 0, N, N);
  for (let k = 0; k < 6000; k++) {                           // grana, impronte, ghiaia
    const v = 140 + Math.floor(rnd() * 90);
    g.fillStyle = `rgba(${v + 22},${v + 10},${v - 8},0.45)`;
    g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 3, 1 + rnd() * 3);
  }
  if (tipo === 2) {                                          // solchi delle ruote lungo v
    for (const x0 of [0.3, 0.7]) {
      for (let y = 0; y < N; y += 2) {
        const x = x0 * N + 6 * Math.sin(y * 0.03) + (rnd() - 0.5) * 3;
        g.fillStyle = 'rgba(95,78,58,0.3)'; g.fillRect(x - 9, y, 18, 2);
      }
    }
  }
  if (tipo === 3) {                                          // porche dell'orto: solchi regolari lungo v
    for (let k = 0; k < 9; k++) {
      const x = (k + 0.5) / 9 * N;
      for (let y = 0; y < N; y += 2) {
        const w = 10 + 2 * Math.sin(y * 0.05 + k);
        g.fillStyle = 'rgba(72,56,38,0.40)'; g.fillRect(x - w / 2, y, w, 2);
        g.fillStyle = 'rgba(138,114,82,0.30)'; g.fillRect(x + w / 2, y, 7, 2);
      }
    }
  }
  const nP = tipo === 1 ? 520 : tipo === 0 ? 70 : tipo === 3 ? 20 : 40;   // pietre piatte (selciato) o sassi sparsi
  for (let k = 0; k < nP; k++) {
    const x = rnd() * N, y = rnd() * N, r = tipo === 1 ? 10 + rnd() * 14 : 3 + rnd() * 6, v = 120 + Math.floor(rnd() * 70);
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      g.fillStyle = `rgb(${v + 6},${v},${v - 10})`;
      g.beginPath(); g.ellipse(x + dx, y + dy, r * (0.8 + rnd() * 0.4), r * (0.6 + rnd() * 0.3), rnd() * 3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(45,35,25,0.35)'; g.lineWidth = 1.3; g.stroke();
    }
  }
  for (let k = 0; k < 40; k++) {                             // fango, polvere, ciuffi d'erba
    const x = rnd() * N, y = rnd() * N, r = 20 + rnd() * 80, t = rnd();
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      // Orto: chiazze umide e qualche ciuffo verde, mai polvere chiara. Altrove: polvere chiara, poco fango, ciuffi.
      gr.addColorStop(0, tipo === 3 ? (t < 0.6 ? 'rgba(78,60,40,0.30)' : 'rgba(104,126,66,0.30)')
        : t < 0.12 ? 'rgba(105,85,62,0.25)' : t < 0.8 ? `rgba(${222 + Math.floor(rnd() * 20)},${208 + Math.floor(rnd() * 20)},${178 + Math.floor(rnd() * 20)},${0.3 + rnd() * 0.3})` : 'rgba(110,125,70,0.25)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return (_tex[tipo] = t);
}

// ─── Suolo vivo dei villaggi (cardine, 12/12/2026, richiesta dell'utente: «la terra battuta sembra un tappeto») ───
// Al posto della texture da 4 m che si ripeteva, colore calcolato nello shader in coordinate del blocco: macchie a cinque
// scale (16 m, 7 m, 3 m, 70 cm, 17 cm, ruotate fra loro: nessuno schema che si ripete), colori di terra poco saturi.
// Per vertice `aVivo` = (usura, fango, erba) dalla pianta del villaggio: terra più scura e battuta lungo vie, porte e
// piazza; fango e pozzanghere attorno al pozzo; dove non si passa l'erba (il terreno sotto) si riprende il suolo a
// chiazze, con passaggio graduale. Sulle vie (define STRADA) i due solchi delle ruote, pozzanghere nei solchi e bordo
// frastagliato. Stesse chiamate e geometrie di prima; nessuna texture.
const SUOLO_VIVO = {
  // sRGB 0–1: polvere chiara, terra grigia, ocra, battuta, fango, pozza
  polvere: [0.69, 0.63, 0.53], grigia: [0.57, 0.53, 0.47], ocra: [0.66, 0.56, 0.43],
  battuta: [0.47, 0.41, 0.34], fango: [0.33, 0.28, 0.22], pozza: [0.25, 0.27, 0.28],
  solchi: 0.75,               // m dal centro della via ai solchi (carreggiata di ~1,5 m)
};
const vec3s = (c) => `pow(vec3(${c.map((x) => x.toFixed(3)).join(', ')}), vec3(2.2))`;
function materialeSuoloVivo(strada) {
  const k = strada ? 'strada' : 'terra', V = SUOLO_VIVO;
  const m = new THREE.MeshLambertMaterial({ vertexColors: !strada, alphaTest: 0.5 });
  if (strada) m.defines = { STRADA: '' };
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aVivo;
varying vec3 vVivo;
varying vec2 vXZ;
#ifdef STRADA
attribute vec2 aVia;
varying vec2 vVia;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vVivo = aVivo;
vXZ = (modelMatrix * vec4(position, 1.0)).xz;
#ifdef STRADA
vVia = aVia;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vVivo;
varying vec2 vXZ;
#ifdef STRADA
varying vec2 vVia;
#endif
float kdH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float kdN(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(kdH(i), kdH(i + vec2(1.0, 0.0)), f.x), mix(kdH(i + vec2(0.0, 1.0)), kdH(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 p = vXZ;
  float n1 = kdN(p * 0.062 + 3.1);
  float n5 = kdN(mat2(0.6, 0.8, -0.8, 0.6) * p * 0.14 + 11.7);
  float n2 = kdN(mat2(0.8, -0.6, 0.6, 0.8) * p * 0.33 + 7.7);
  float n3 = kdN(mat2(0.6, -0.8, 0.8, 0.6) * p * 1.4 + 1.3);
  float n4 = kdN(p * 5.9 + 5.3);
  vec3 c = mix(${vec3s(V.polvere)}, ${vec3s(V.grigia)}, smoothstep(0.3, 0.75, n1));
  c = mix(c, ${vec3s(V.ocra)}, smoothstep(0.55, 0.85, n5) * 0.5);
  c *= 0.84 + 0.16 * n2 + 0.12 * n3 + 0.1 * n4;
  float usura = vVivo.x;
  float fango = vVivo.y;
#ifdef STRADA
  float t = abs(vVia.x);
  // Bordo frastagliato: la via si sfrangia nella terra attorno.
  if (t > vVia.y - 0.55 * n3 - 0.25 * n2) discard;
  float w = ${V.solchi.toFixed(2)} + 0.1 * (kdN(vec2(vVia.y * 7.0 + 3.0, p.x * 0.11 + p.y * 0.13)) - 0.5);
  float solco = exp(-pow((t - w) / 0.2, 2.0)) * (0.7 + 0.3 * n3);
  c = mix(c, ${vec3s(V.battuta)} * (0.9 + 0.12 * n4), 0.55 * smoothstep(0.0, 1.0, 1.0 - t / max(vVia.y, 0.1)));
  c = mix(c, ${vec3s(V.battuta)} * 0.72, solco * 0.75);
  c *= 1.0 + 0.07 * (1.0 - smoothstep(0.0, 0.35, t));        // la gobba fra i solchi, più asciutta
  fango = max(fango, solco * smoothstep(0.66, 0.8, n2 * 0.7 + n5 * 0.3));
#else
  c = mix(c, ${vec3s(V.battuta)} * (0.9 + 0.14 * n3), clamp(usura * (0.55 + 0.5 * n2), 0.0, 0.85));
#endif
  float fm = smoothstep(0.38, 0.62, fango + 0.3 * (n2 - 0.5) + 0.15 * (n3 - 0.5));
  c = mix(c, ${vec3s(V.fango)} * (0.9 + 0.2 * n4), fm);
  float pz = smoothstep(0.7, 0.76, fango + 0.35 * (n2 - 0.5) + 0.1 * (n3 - 0.5));
  c = mix(c, ${vec3s(V.pozza)}, pz);
  diffuseColor.rgb = c;
#ifndef STRADA
  // Erba che si riprende il suolo: chiazze a più scale, sempre più fitte dove non si passa; si vede il terreno sotto.
  float e = vVivo.z * 1.2 - (n3 * 0.45 + n2 * 0.35 + n4 * 0.2);
  if (e > 0.32) diffuseColor.a = 0.0;
#endif
}`);
  };
  m.customProgramCacheKey = () => 'suolo-vivo-' + k;          // un programma per tipo, per tutti i villaggi
  return m;
}

/** Finisce una geometria del suolo: triangoli verso l'alto, normali, sfera. */
function chiudiGeo(pos, uv, idx, col = null, ox = 0, oz = 0, quota = null, extra = null) {
  if (!idx.length) return null;
  // Appena sopra il terreno, alzato solo dove il terreno spunterebbe (rocca3d.js, appoggiaSulTerreno).
  if (quota) appoggiaSulTerreno(pos, idx, (x, z) => quota(x - ox, z - oz));
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vz = pos[c + 2] - pos[a + 2];
    if (uz * vx - ux * vz < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  if (extra) for (const [nome, dati, n] of extra) geo.setAttribute(nome, new THREE.Float32BufferAttribute(dati, n));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Nastri (polilinee locali con larghezza) appoggiati su quota(u, v): uv lungo la strada (solchi lungo v). */
function geoNastri(nastri, ox, oz, quota, sopra, vivo = null) {
  const pos = [], uv = [], idx = [], T = SUOLO.tessera, aVivo = [], aVia = [];
  for (const { punti: P, largo, sentiero } of nastri) {
    if (P.length < 2) continue;
    const base = pos.length / 3;
    let lung = 0;
    // Il sentiero oltre la piazza si assottiglia negli ultimi `SUOLO.sfuma` m e si perde nell'erba.
    const tot = sentiero ? P.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0) : 0;
    for (let i = 0; i < P.length; i++) {
      if (i) lung += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nu = -(b[1] - a[1]) / tl, nv = (b[0] - a[0]) / tl;
      const L = sentiero ? largo * clamp((tot - lung) / SUOLO.sfuma, 0.15, 1) : largo;
      for (const t of [-0.5, 0, 0.5]) {
        const u = P[i][0] + nu * t * L, v = P[i][1] + nv * t * L;
        pos.push(ox + u, quota(u, v) + sopra, oz + v); uv.push((t + 0.5) * L / T * 0.8, lung / T);
        // Suolo vivo: (usura, fango, —) e (metri dal centro, mezza larghezza); il bordo si sfrangia nello shader.
        if (vivo) { aVivo.push(1, vivo(u, v)[1], 0); aVia.push(t * L, L / 2); }
      }
    }
    for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < 2; j++) {
      const a = base + i * 3 + j, b = a + 1, c = a + 3, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return chiudiGeo(pos, uv, idx, null, ox, oz, quota, vivo ? [['aVivo', aVivo, 3], ['aVia', aVia, 2]] : null);
}

/** Chiazza tonda (centro, raggio) col bordo che ondeggia. */
function geoChiazza(c, r, ox, oz, quota, sopra, rnd) {
  const pos = [], uv = [], idx = [], T = SUOLO.tessera;
  const nA = Math.max(12, Math.round(r * 1.6)), nR = Math.max(2, Math.round(r / 3)), on = [rnd() * 6, rnd() * 6];
  const raggio = (a) => r * (1 + 0.1 * Math.sin(3 * a + on[0]) + 0.06 * Math.sin(7 * a + on[1]));
  const p = (u, v) => { pos.push(ox + u, quota(u, v) + sopra, oz + v); uv.push(u / T, v / T); };
  p(c[0], c[1]);
  for (let k = 1; k <= nR; k++) for (let j = 0; j < nA; j++) {
    const a = j / nA * Math.PI * 2, d = raggio(a) * k / nR;
    p(c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d);
  }
  for (let j = 0; j < nA; j++) idx.push(0, 1 + (j + 1) % nA, 1 + j);
  for (let k = 1; k < nR; k++) for (let j = 0; j < nA; j++) {
    const a = 1 + (k - 1) * nA + j, b = 1 + (k - 1) * nA + (j + 1) % nA, cc = a + nA, d = b + nA;
    idx.push(a, b, cc, b, d, cc);
  }
  return chiudiGeo(pos, uv, idx, null, ox, oz, quota);
}

/**
 * Terra battuta del nucleo: griglia di SUOLO.passo m su [−L, L]², vertici con alpha 1 entro il margine (che ondeggia)
 * dalla forma più vicina, 0 oltre; si tengono solo le celle con almeno un vertice dentro. `dist(u, v)` dà la distanza
 * dalla forma più vicina (case con aia, strade, piazzetta).
 */
/**
 * Copertura della terra battuta in (u, v): l'alpha di geoTerra (1 dentro, 0 fuori, bordo che ondeggia). Serve anche a
 * tagliare la strada della rete dove comincia il suolo del paese (js/3d/acqua.js, ritagliaStradeNeiPaesi).
 */
export function coperturaTerra(dist, seme, M = SUOLO.margine) {
  return (u, v) => {
    const onda = 0.5 + 0.3 * Math.sin(u * 0.21 + v * 0.13 + seme % 7) + 0.2 * Math.sin(u * 0.07 - v * 0.17 + seme % 5);
    const lim = M[0] + (M[1] - M[0]) * clamp(onda, 0, 1);
    return clamp(0.5 + (lim - dist(u, v)) / 2.5, 0, 1);
  };
}

/** Funzione (x, z) del blocco → copertura 0–1 del suolo del luogo, nulla oltre `raggio` m dal centro (ox, oz). */
function copertoDa(ox, oz, raggio, ...coperture) {
  return (x, z) => {
    const u = x - ox, v = z - oz;
    if (u * u + v * v > raggio * raggio) return 0;
    let c = 0;
    for (const f of coperture) { c = Math.max(c, f(u, v)); if (c >= 1) break; }
    return c;
  };
}

export function geoTerra(L, dist, ox, oz, quota, seme, M = SUOLO.margine, vivo = null) {
  // Vertici sulla sotto-griglia del terreno del blocco (x = −lato/2 + i·passo, coordinate del blocco).
  const P = SUOLO.passo, T = SUOLO.tessera, h = SCENA.lato / 2;
  const u0 = -h + P * Math.floor((ox - L + h) / P) - ox, v0 = -h + P * Math.floor((oz - L + h) / P) - oz;
  const nu = Math.ceil((L - u0) / P) + 1, nv = Math.ceil((L - v0) / P) + 1;
  const alfa = new Float32Array(nu * nv), id = new Int32Array(nu * nv).fill(-1), copertura = coperturaTerra(dist, seme, M);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) alfa[j * nu + i] = copertura(u0 + i * P, v0 + j * P);
  const pos = [], uv = [], col = [], idx = [], aVivo = [];
  const vert = (i, j) => {
    const k = j * nu + i;
    if (id[k] < 0) {
      const u = u0 + i * P, v = v0 + j * P;
      id[k] = pos.length / 3;
      pos.push(ox + u, quota(u, v) + SUOLO.sopra, oz + v); uv.push(u / T, v / T); col.push(1, 1, 1, alfa[k]);
      if (vivo) aVivo.push(...vivo(u, v));
    }
    return id[k];
  };
  // Diagonale da (i+1, j) a (i, j+1), come i triangoli del terreno (terrain.js, NE–SO).
  for (let j = 0; j + 1 < nv; j++) for (let i = 0; i + 1 < nu; i++) {
    const k = j * nu + i;
    if (alfa[k] <= 0 && alfa[k + 1] <= 0 && alfa[k + nu] <= 0 && alfa[k + nu + 1] <= 0) continue;
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
    idx.push(a, c, b, b, c, d);
  }
  return chiudiGeo(pos, uv, idx, col, ox, oz, quota, vivo ? [['aVivo', aVivo, 3]] : null);
}

/**
 * Attacca all'oggetto i pezzi di suolo: `[nome, geometria, tipo di textura]`. Le strade e le chiazze stanno sopra la
 * terra battuta (polygonOffset crescente), la terra sola ha l'alpha per vertice.
 */
export function attaccaSuolo(r, pezzi) {
  pezzi.forEach(([nome, geo, tipo], k) => {
    if (!geo) return;
    // Solo i pezzi con l'alpha per vertice (la griglia di geoTerra) hanno il bordo frastagliato: alphaTest.
    const sfumato = !!geo.getAttribute('color');
    let m;
    if (geo.getAttribute('aVivo')) {
      // Suolo vivo (villaggi): colore nello shader; l'ordine fra i pezzi lo danno renderOrder e l'offset.
      m = materialeSuoloVivo(!!geo.getAttribute('aVia'));
    } else m = new THREE.MeshLambertMaterial({ map: texturaSuolo(tipo), vertexColors: sfumato, alphaTest: sfumato ? 0.5 : 0 });
    m.polygonOffset = true; m.polygonOffsetFactor = -2 - k; m.polygonOffsetUnits = -2 - k;
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = `${r.object.name}-suolo-${nome}`;
    mesh.renderOrder = k;
    r.object.add(mesh);
    r.misure.chiamate++;
    r.misure.triangoli += geo.index.count / 3;
  });
}

/**
 * Collisioni dalle scatole orientate locali (u, v) = (x − ox, z − oz), con una griglia di 16 m per cercare solo le
 * vicine. Restituisce `spingiFuori(x, z, raggio, yPiedi, superabile)`: null se non ha spostato nulla.
 */
export function spintaDaScatole(scatole, ox, oz, limite) {
  const griglia = new Map(), G = 16;
  scatole.forEach((s, i) => {
    const e = Math.max(s.hl, s.hw) + 1;
    for (let a = Math.floor((s.cu - e) / G); a <= Math.floor((s.cu + e) / G); a++) {
      for (let b = Math.floor((s.cv - e) / G); b <= Math.floor((s.cv + e) / G); b++) {
        const k = a * 100003 + b;
        if (!griglia.has(k)) griglia.set(k, []);
        griglia.get(k).push(i);
      }
    }
  });
  return function spingiFuori(x, z, raggio, yPiedi = -Infinity, superabile = 0) {
    let u = x - ox, v = z - oz;
    if (Math.abs(u) > limite || Math.abs(v) > limite) return null;
    const L = griglia.get(Math.floor(u / G) * 100003 + Math.floor(v / G));
    if (!L) return null;
    let mosso = false;
    for (let it = 0; it < 4; it++) {
      let qui = false;
      for (const i of L) {
        const s = scatole[i], du = u - s.cu, dv = v - s.cv;
        if (s.cima !== undefined && s.cima <= yPiedi + superabile) continue;   // basso: si supera
        const a = du * s.au + dv * s.av, b = -du * s.av + dv * s.au;
        const qa = clamp(a, -s.hl, s.hl), qb = clamp(b, -s.hw, s.hw), ea = a - qa, eb = b - qb, d2 = ea * ea + eb * eb;
        if (d2 >= raggio * raggio) continue;
        let na = a, nb = b;
        if (d2 > 1e-10) { const d = Math.sqrt(d2); na = qa + ea / d * raggio; nb = qb + eb / d * raggio; } else {
          const vie = [a + s.hl, s.hl - a, b + s.hw, s.hw - b], m = vie.indexOf(Math.min(...vie));
          if (m === 0) na = -s.hl - raggio; else if (m === 1) na = s.hl + raggio; else if (m === 2) nb = -s.hw - raggio; else nb = s.hw + raggio;
        }
        u = s.cu + na * s.au - nb * s.av; v = s.cv + na * s.av + nb * s.au;
        qui = mosso = true;
      }
      if (!qui) break;
    }
    return mosso ? { x: u + ox, z: v + oz } : null;
  };
}

/** Distanza (m) di (u, v) dal rettangolo orientato { c, s, f, a, b } (0 dentro). */
export function distRett(L, u, v) {
  const du = u - L.c[0], dv = v - L.c[1];
  const x = Math.abs(du * L.s[0] + dv * L.s[1]) - L.a, y = Math.abs(du * L.f[0] + dv * L.f[1]) - L.b;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0));
}

/** Punto più vicino di una polilinea: { d, q: [u, v], t: tangente }. */
function vicinoPolilinea(P, u, v) {
  let best = { d: Infinity, q: null, t: null };
  for (let i = 0; i + 1 < P.length; i++) {
    const ax = P[i][0], av = P[i][1], vx = P[i + 1][0] - ax, vz = P[i + 1][1] - av, l2 = vx * vx + vz * vz || 1;
    const t = clamp(((u - ax) * vx + (v - av) * vz) / l2, 0, 1), qx = ax + vx * t, qz = av + vz * t, d = Math.hypot(u - qx, v - qz);
    if (d < best.d) { const l = Math.sqrt(l2); best = { d, q: [qx, qz], t: [vx / l, vz / l] }; }
  }
  return best;
}

/**
 * Villaggio o ovile in coordinate del blocco: centro del sito in (ox, oz). `suolo.getHeight(x, z)` nel blocco (anche
 * fuori, con quotaFinale), `carta` per strade e acqua, (cx, cz) centro del blocco nel mondo.
 */
export function createVillaggio(suolo, sito, ox, oz, carta, cx, cz) {
  return completaPezzi(createVillaggioAPezzi(suolo, sito, ox, oz, carta, cx, cz));
}

export function* createVillaggioAPezzi(suolo, sito, ox, oz, carta, cx, cz) {
  const seme = hash2(Math.floor(sito.x), Math.floor(sito.z), carta.seme ^ 0x7a11a6e) || 1;
  const ovile = sito.tipo === 'ovile';
  const kit = creaKit({ X: (u) => ox + u, Z: (u, v) => oz + v, terreno: (u, v) => suolo.getHeight(ox + u, oz + v),
    seme, nome: ovile ? `ovile-${sito.id}` : `villaggio-${sito.id}`, contesto: 'campagna', zone: 1,
    clima: climaDelLuogo(carta, sito.x, sito.z) });   // stile delle case per clima (kit di M7)   // zone: 1 = dettagli in una zona sola (meno chiamate)
  const rnd = kit.rnd;
  const R = raggioSito(sito);
  const quota = (u, v) => suolo.getHeight(ox + u, oz + v);
  const lotti = [];                                       // rettangoli occupati { c, s, f, a, b }
  const es = { quota: 0, livello: NaN }, st = { d: Infinity, semi: 0, banchina: 0 };
  const W = (u, v) => [sito.x + u, sito.z + v];          // locale → mondo
  const fuoriStrada = (u, v) => {
    const [x, z] = W(u, v);
    distanzaStrada(carta, x, z, st);
    return st.d - st.semi - (st.banchina ?? 0);
  };
  const asciutto = (u, v) => {
    const [x, z] = W(u, v);
    // Il lago conta solo dove l'acqua copre davvero il terreno: `livelloLago` vale anche nella fascia attorno al lago, e
    // un villaggio sulla riva alta (misurati 13–37 m sopra il pelo) restava senza case, con la sola terra battuta.
    const h = quotaFinale(carta, x, z, undefined, es);
    return Number.isNaN(es.livello) && !(livelloLago(carta, x, z) > h);
  };
  const vie = [];                                         // strade del villaggio: { punti, largo }
  const piazze = [];                                      // { c, r }
  const fuoriVie = (u, v) => {
    let m = Infinity;
    for (const s of vie) m = Math.min(m, vicinoPolilinea(s.punti, u, v).d - s.largo / 2);
    for (const p of piazze) m = Math.min(m, Math.hypot(u - p.c[0], v - p.c[1]) - p.r);
    return m;
  };
  /** Il rettangolo (centro c, fronte f, mezze misure a lungo s, b lungo f) si può costruire qui? */
  function libero(c, f, a, b) {
    const s = [-f[1], f[0]], L = { c, s, f, a, b };
    if (!ovile && Math.hypot(c[0], c[1]) + Math.max(a, b) > R) return false;
    if (lotti.some((o) => siToccano(o, L, VILLAGGI.margine))) return false;
    let mn = Infinity, mx = -Infinity;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const u = c[0] + s[0] * a * i + f[0] * b * j, v = c[1] + s[1] * a * i + f[1] * b * j;
      if (fuoriStrada(u, v) < VILLAGGI.strada.libero || fuoriVie(u, v) < 0.8 || !asciutto(u, v)) return false;
      const h = quota(u, v);
      if (h < mn) mn = h;
      if (h > mx) mx = h;
    }
    return mx - mn <= VILLAGGI.dislivello;
  }
  let t0 = performance.now();
  const forse = function* () { if (performance.now() - t0 > PEZZO_MS) { yield; t0 = performance.now(); } };
  const misure = { case: 0, scartate: 0 };
  const forme = [];                                       // per la terra battuta: lotti con l'aia
  const pozzi = [];                                       // per il fango attorno (suolo vivo)
  const rurali = [];                                      // case rurali (l'orto è nell'aia, dietro)
  const cortili = [];                                     // cortili recintati (blocco): spazio libero per VEGETAZIONE
  const cortiliKit = [];                                  // gli stessi in locale, col lato del varco (cortili3d.js)

  /** Costruisce un edificio o una casa sul lotto e lo registra. */
  function costruisci(e, c, f, largo, fondo) {
    if (e.tipo === 'chiesa') kit.edificio('chiesa', { u: c[0], v: c[1], fu: f[0], fv: f[1], misure: VILLAGGI.pieve });
    else if (e.tipo) kit.edificio(e.tipo, { u: c[0], v: c[1], fu: f[0], fv: f[1], ...(e.variante ? { misure: VARIANTI[e.variante] } : {}) });
    else { kit.casa({ u: c[0], v: c[1], fu: f[0], fv: f[1], tipo: e.casa }); misure.case++; }
    const L = { c, s: [-f[1], f[0]], f, a: largo / 2, b: fondo / 2 };
    lotti.push(L);
    if (e.casa === 'rurale') rurali.push(L);
    // Aia: dietro le case rurali (cortile), davanti agli altri edifici; la terra battuta la copre.
    const aia = e.casa === 'rurale' ? SUOLO.aia : 2;
    forme.push({ ...L, c: [c[0] - f[0] * aia / 2, c[1] - f[1] * aia / 2], b: fondo / 2 + aia / 2, orto: e.casa === 'rurale' });
  }

  if (ovile) {
    // Stalla con recinto (EDIFICI.stalla) e un pagliaio: verso a caso, spostata un poco se il punto non va.
    for (let k = 0; k < 12; k++) {
      const a = rnd() * Math.PI * 2, d = k ? 4 + rnd() * 10 : 0, c = [Math.cos(a) * d, Math.sin(a) * d];
      const fa = rnd() * Math.PI * 2, f = [Math.cos(fa), Math.sin(fa)];
      if (!libero(c, f, 7 + 9, 4)) continue;                // stalla 14 m + recinto 8 m
      kit.edificio('stalla', { u: c[0], v: c[1], fu: f[0], fv: f[1] });
      lotti.push({ c, s: [-f[1], f[0]], f, a: 16, b: 4 });
      forme.push({ c: [c[0] + f[0] * 3, c[1] + f[1] * 3], s: [-f[1], f[0]], f, a: 16, b: 8 });
      kit.pagliaio(c[0] - f[0] * 9 + f[1] * 4, c[1] - f[1] * 9 - f[0] * 4);
      misure.case++;
      break;
    }
  } else if (sito.pianta) {
    // Pianta dal generatore (js/mondo/villaggi.js): vie (le strade della rete, i vicoli, il sentiero oltre la piazza),
    // piazza e lotti, già sui loro terrazzi nel terreno finale.
    const P = sito.pianta, V = VILLAGGI[sito.dimensione === 'villaggio' ? 'villaggio' : 'frazione'];
    for (const w of P.vie) vie.push(w);
    piazze.push(P.piazza);
    const cP = P.piazza.c;
    if (rnd() < V.pozzo) {
      const pu = cP[0] + (rnd() - 0.5) * 2, pv = cP[1] + (rnd() - 0.5) * 2;
      kit.pozzo(pu, pv);
      pozzi.push([pu, pv]);
    }
    // Lotti decisi dalla pianta: gli annessi delle altre case (tettoie, pagliai) non ci entrano, né davanti alla facciata.
    for (const L of P.lotti) kit.prenota({ c: L.c, s: [-L.f[1], L.f[0]], f: L.f, a: L.largo / 2 + 0.4, b: L.fondo / 2 + 0.4 });   // + sporto dei piani alti
    // anche i cortili: tettoie e pagliai delle case non ci entrano
    // Varco del cortile (lati: 0 −b, 1 +a, 2 +b, 3 −a): di fianco sul davanti (+b); dietro sul lato +a o −a secondo
    // l'indice del lotto (pari +a), così VEGETAZIONE lo ritrova dalla sola pianta.
    const varcoDi = (L) => (L.cortile.lato === 0 ? (P.lotti.indexOf(L) % 2 ? 3 : 1) : 2);
    for (const L of P.lotti) if (L.cortile) {
      const K = L.cortile, s = [-L.f[1], L.f[0]], f = L.f;
      kit.prenota({ c: K.c, s, f, a: K.a, b: K.b });
      // e 1,8 m davanti al varco, fuori: tettoie e pagliai delle case vicine non lo chiudono (VEGETAZIONE, 12/12/2026)
      const k = varcoDi(L), dir = [[-f[0], -f[1]], s, f, [-s[0], -s[1]]][k], d = (k % 2 ? K.a : K.b) + 0.9;
      kit.prenota({ c: [K.c[0] + dir[0] * d, K.c[1] + dir[1] * d], s, f, a: k % 2 ? 0.9 : 1.0, b: k % 2 ? 1.0 : 0.9 });
    }
    for (const L of P.lotti) {
      costruisci(L.tipo ? { tipo: L.tipo, variante: L.variante } : { casa: L.casa }, L.c, L.f, L.largo, L.fondo);
      if (L.cortile) {
        // Recinto del cortile: dietro la casa la casa è il lato +b; di lato è il fianco verso di lei. Varco: varcoDi.
        const K = L.cortile, s = [-L.f[1], L.f[0]], casa = K.lato === 0 ? 2 : K.lato > 0 ? 3 : 1;
        const varco = varcoDi(L);
        forme.push({ c: K.c, s, f: L.f, a: K.a, b: K.b, cortile: true });   // terra battuta piena nel cortile (spazio libero)
        kit.recintoCortile({ c: K.c, s, f: L.f, a: K.a, b: K.b }, K.recinto, casa, varco);
        cortili.push({ x: ox + K.c[0], z: oz + K.c[1], fx: L.f[0], fz: L.f[1], a: K.a - 0.4, b: K.b - 0.4, recinto: K.recinto, varco });
        cortiliKit.push({ c: K.c, s, f: L.f, a: K.a - 0.4, b: K.b - 0.4, varco, casa: lotti.length - 1 });   // per cortili3d.js
      }
      yield* forse();
    }
  }
  // Cortili (cortili3d.js, sessione VEGETAZIONE): oggetti attorno alle case, erba alta e ortiche, animali.
  const arredi = arredaVillaggio(kit, { lotti, rurali, cortili: cortiliKit, pozzi, quota, ox, oz, ovile, libero: (u, v) => {
    let d = Infinity;
    for (const L of lotti) d = Math.min(d, distanzaLotto(u, v, L));
    for (const L of forme) if (!L.orto && !L.cortile) d = Math.min(d, distanzaLotto(u, v, L));
    for (const w of vie) d = Math.min(d, vicinoPolilinea(w.punti, u, v).d - w.largo / 2);
    for (const p of piazze) d = Math.min(d, Math.hypot(u - p.c[0], v - p.c[1]) - p.r);
    return d;
  } });
  yield;
  const r = yield* kit.chiudiAPezzi();
  Object.assign(r.misure, misure, { cortili: arredi.conta });
  if (arredi.animali) r.object.add(arredi.animali);
  if (!ovile) r.edifici.push(...porteDelleCase(r.misure.piante, (u, v) => [ox + u, oz + v]));
  // ─── Suolo: terra battuta del nucleo, strade, piazzetta ───
  const distForme = (u, v) => {
    let m = Infinity;
    for (const L of forme) m = Math.min(m, distRett(L, u, v));
    // Le strade della rete: la terra battuta le accompagna un metro oltre la carreggiata; il sentiero verso i campi no.
    for (const s of vie) if (!s.sentiero) m = Math.min(m, vicinoPolilinea(s.punti, u, v).d - s.largo / 2 - (s.rete ? -1 : 0));
    for (const p of piazze) m = Math.min(m, Math.hypot(u - p.c[0], v - p.c[1]) - p.r);
    return m;
  };
  // Le vie fuori dal nucleo restano solo carreggiata: la terra battuta le segue fino a R.
  const distNucleo = (u, v) => (Math.hypot(u, v) > R + 4 ? Infinity : distForme(u, v));
  // Suolo vivo: dove si passa (vie, piazza, dalla porta di ogni casa alla via più vicina) e dove c'è acqua (pozzo).
  const passaggi = [];
  if (vie.length) for (const L of lotti) {
    const porta = [L.c[0] + L.f[0] * (L.b + 0.3), L.c[1] + L.f[1] * (L.b + 0.3)];
    let best = null;
    for (const w of vie) { const q = vicinoPolilinea(w.punti, porta[0], porta[1]); if (!best || q.d < best.d) best = q; }
    if (best && best.d < 40) passaggi.push([porta, best.q]);
  }
  const distSegmento = (a, b, u, v) => vicinoPolilinea([a, b], u, v).d;
  const vivo = (u, v) => {
    let d = Infinity;
    for (const w of vie) d = Math.min(d, vicinoPolilinea(w.punti, u, v).d - w.largo / 2);
    for (const [a, b] of passaggi) d = Math.min(d, distSegmento(a, b, u, v) - 0.7);
    for (const pz of piazze) d = Math.min(d, Math.hypot(u - pz.c[0], v - pz.c[1]) - pz.r);
    d = Math.min(d, distForme(u, v) + 3);                 // attorno a case e aie si passa comunque un poco
    let fango = 0;
    for (const [pu, pv] of pozzi) fango = Math.max(fango, 1 - clamp((Math.hypot(u - pu, v - pv) - 1.6) / 4, 0, 1));
    return [1 - clamp(d / 3, 0, 1), fango, clamp((d - 2.5) / 6.5, 0, 1)];
  };
  const pezzi = [
    ['terra', geoTerra(R + 8, distNucleo, ox, oz, quota, seme, SUOLO.margine, vivo), 0],
    ['strade', geoNastri(vie, ox, oz, quota, SUOLO.sopra + 0.005, vivo), 2],
    ['piazza', sito.dimensione === 'villaggio' && piazze[0] ? geoChiazza(piazze[0].c, piazze[0].r, ox, oz, quota, SUOLO.sopra + 0.01, rnd) : null, 1],
  ];
  attaccaSuolo(r, pezzi);
  yield;
  // Suolo del paese (terra, vie, piazza): lì la strada della rete finisce e riprende al limite (acqua.js).
  const Rv = vie.reduce((m, w) => Math.max(m, ...w.punti.map((p) => Math.hypot(p[0], p[1]))), R) + 12;
  const coperto = copertoDa(ox, oz, Rv, coperturaTerra(distNucleo, seme),
    (u, v) => clamp(1 - fuoriVie(u, v) / 1.5, 0, 1));
  // Gente del villaggio (richiesta dell'utente, 07/12/2026: «i villaggi sono quasi vuoti»; abitanti3d.js): chi cammina
  // per le vie e il sentiero, in coordinate del blocco, e chi lavora nell'orto dietro le case rurali. Sulle strade della
  // rete fuori dal paese passano già i viandanti di carri3d.js.
  const G = VILLAGGI.gente[ovile ? 'ovile' : sito.dimensione === 'villaggio' ? 'villaggio' : 'frazione'];
  const percorsi = vie.filter((w) => w.punti.length >= 2)
    .map((w) => ({ punti: ricampiona(w.punti, 2).map(([u, v]) => [ox + u, oz + v]), largo: w.largo }))
    .filter((w) => w.punti.length >= 6);
  // Campi attorno: un punto buono (asciutto, in piano, fuori dalle strade e dalle case) per ciascun contadino.
  const C = VILLAGGI.campi, campi = [], inPiano = (u, v) => Math.abs(quota(u + 2, v) - quota(u - 2, v)) < C.pendenza * 4
    && Math.abs(quota(u, v + 2) - quota(u, v - 2)) < C.pendenza * 4;
  const buono = (u, v) => Math.hypot(u, v) > R + 8 && fuoriStrada(u, v) > C.strada && fuoriVie(u, v) > C.strada && asciutto(u, v) && inPiano(u, v);
  for (let k = 0; k < G.campi; k++) {
    for (let t = 0; t < C.prove; t++) {
      const a = rnd() * Math.PI * 2, d = C.da + rnd() * (C.a - C.da), u = Math.cos(a) * d, v = Math.sin(a) * d;
      if (!buono(u, v)) continue;
      if (k % 2 === 0) { campi.push({ x: ox + u, z: oz + v, dir: rnd() * Math.PI * 2, lavora: true }); break; }
      // Chi cammina: un tratto dritto, avanti e indietro, tutto su terreno buono.
      const b = rnd() * Math.PI, P = [];
      for (let i = 0; i <= C.tratto / 2; i++) {
        const pu = u + Math.cos(b) * (i * 2 - C.tratto / 2), pv = v + Math.sin(b) * (i * 2 - C.tratto / 2);
        if (!buono(pu, pv)) break;
        P.push([ox + pu, oz + pv]);
      }
      if (P.length >= 8) { campi.push({ punti: P, largo: 1.6 }); break; }
    }
  }
  const orti = rurali.slice(0, G.orti).map((L) => {
    const d = L.b + SUOLO.aia * 0.6, lat = (rnd() - 0.5) * L.a;
    return { x: ox + L.c[0] - L.f[0] * d + L.s[0] * lat, z: oz + L.c[1] - L.f[1] * d + L.s[1] * lat, dir: rnd() * Math.PI * 2 };
  });
  /**
   * Spazio per un albero (vegetazione3d.js), coordinate del blocco: metri dall'ingombro più vicino che non deve toccare
   * (case ed edifici coi loro lotti, l'aia davanti agli edifici, collisioni di pozzo, recinti, pagliai e cataste,
   * carreggiate delle vie, piazzetta). L'aia dietro le case rurali (l'orto) è permessa. Solo lettura.
   */
  function liberoAlberi(x, z) {
    const u = x - ox, v = z - oz;
    let d = Infinity;
    for (const L of lotti) d = Math.min(d, distanzaLotto(u, v, L));
    for (const L of forme) if (!L.orto && !L.cortile) d = Math.min(d, distanzaLotto(u, v, L));
    for (const S of r.scatole) d = Math.min(d, distanzaScatola(u, v, S));
    for (const w of vie) d = Math.min(d, vicinoPolilinea(w.punti, u, v).d - w.largo / 2);
    for (const p of piazze) d = Math.min(d, Math.hypot(u - p.c[0], v - p.c[1]) - p.r);
    return d;
  }
  return { tipo: ovile ? 'ovile' : 'villaggio', sito, object: r.object, solidi: r.solidi,
    spingiFuori: spintaDaScatole(r.scatole, ox, oz, R + 20), quotaSuolo: () => null, coperto, liberoAlberi, cortili,
    centro: { x: ox, z: oz },                     // centro del villaggio nel blocco (raggio: R)
    scatole: r.scatole,                           // collisioni locali (attorno al centro; tools/verifica_edifici.js)
    dentro: () => false, aggiornaLuci: r.aggiornaLuci, sorgenti: r.sorgenti, misure: r.misure, edifici: r.edifici, raggio: R,
    percorsi, gente: { cammina: percorsi.length ? G.cammina : 0, orti, campi } };
}

// ─── Monastero ed eremo (M8, passo 3) ──────────────────────────────────────
// Un monastero è una rocca che ha cambiato tipo nel generatore (`luogo.tipo === 'monastero'`, 4–6 per mondo, decisione
// dell'utente: ricavati dalle rocche), quindi ha già il suo terrapieno, il poligono del piano e la porta scelti da
// `luoghi.js`. Al posto delle mura e del mastio: un muro di cinta basso, la chiesa, il chiostro con il portico, le ali
// (dormitorio, biblioteca, refettorio), la foresteria, l'infermeria e gli orti.
//
// Impianto: la chiesa chiude il lato opposto alla porta; il chiostro le sta davanti, quadrato, con il portico sui
// quattro lati e il pozzo nella corte; le ali stanno addossate al portico sui due lati lunghi; foresteria e infermeria
// verso la porta, dove il pellegrino arriva. Il terrazzo che sarebbe stato del borgo (il generatore lo ha già spianato)
// diventa l'orto grande: così non resta una terrazza vuota sotto il monastero.
//
// Un eremo è un sito di `carta.siti` (6–10 per mondo, in alto e isolati): una cappella, una cella, una croce di pietra
// e un orticello.

// Misure tarate sul piano della rocca, che è largo 50–65 m (mezze misure 25–34 m sui semi provati): tutto deve stare
// dentro la cinta, chiesa in fondo, chiostro al centro, foresteria e infermeria verso la porta.
export const MONASTERI = {
  corte: 13,                       // m: lato della corte del chiostro
  portico: 3,                      // m: profondità del portico attorno alla corte
  chiesa: { largo: 9.5, fondo: 17, piani: 3 },
  ala: { fondo: 7.5, piani: 2 },   // ali addossate al portico: dormitorio, biblioteca, refettorio
  foresteria: { largo: 11, fondo: 7.5, piani: 2 },
  infermeria: { largo: 8, fondo: 6.5, piani: 1 },
  muro: { alto: 2.3, spessore: 0.75, dentro: 1.2, porta: 3.4, pilastro: 0.5 },
  // Rampa della porta (21/12/2026, «non si adattano bene tra il terreno e le mura»): dal piano del cortile al terreno
  // davanti al varco, al più `pendenza` (tangente), lunga al più `lunga` m; larga quanto il varco più `fianco` per lato.
  rampa: { pendenza: 0.18, lunga: 16, fianco: 0.5 },
  corridoio: 4,                    // m: il passaggio libero dalla porta al chiostro (più `margine` per lato dagli edifici)
  orto: { lato: [5, 8], quanti: [3, 6], margine: 1.6 },
  terrazzo: { aiuola: [9, 6], passo: 2.2, file: 2 },   // orto grande sul terrazzo: aiuole con i passaggi in mezzo
  margine: 2.2,                    // m tra due edifici
  dislivello: 2.8,
};

export const EREMI = {
  cappella: { largo: 6, fondo: 10, piani: 2 },
  cella: { largo: 5, fondo: 5, piani: 1 },
  raggio: 16,                      // m: entro cui si cerca posto
  orto: 5,
  margine: [1.5, 4],               // m: la terra calpestata attorno, più stretta che in un villaggio
};

/**
 * Suolo pieno dentro un poligono a stella (il piano di una rocca lo è): anelli dal centro al bordo, nessun buco e
 * nessuna sfumatura. Serve dove il contorno è netto perché c'è un muro, invece del bordo frastagliato di `geoTerra`.
 */
/** Distanza dal centro al bordo del poligono lungo la direzione (dx, dz), per poligoni a stella sul centro. */
function raggioPoligono(P, dx, dz) {
  let r = 0;
  for (let i = 0, k = P.length - 1; i < P.length; k = i++) {
    const [u0, v0] = P[k], [u1, v1] = P[i], eu = u1 - u0, ev = v1 - v0;
    const den = dx * ev - dz * eu;
    if (Math.abs(den) < 1e-9) continue;
    const t = (u0 * ev - v0 * eu) / den, s = (dz * u0 - dx * v0) / den;   // t: lungo il raggio, s: lungo il lato
    if (t > r && s >= 0 && s <= 1) r = t;
  }
  return r;
}

function geoPoligono(P, ox, oz, quota, sopra, anelli = 6, nA = 64) {
  const T = SUOLO.tessera;
  const raggi = [];
  for (let j = 0; j < nA; j++) {
    const a = j / nA * Math.PI * 2;
    raggi.push(raggioPoligono(P, Math.cos(a), Math.sin(a)));
  }
  const pos = [], uv = [], idx = [];
  const p = (u, v) => { pos.push(ox + u, quota(u, v) + sopra, oz + v); uv.push(u / T, v / T); };
  p(0, 0);
  for (let k = 1; k <= anelli; k++) for (let j = 0; j < nA; j++) {
    const a = j / nA * Math.PI * 2, d = raggi[j] * k / anelli;
    p(Math.cos(a) * d, Math.sin(a) * d);
  }
  for (let j = 0; j < nA; j++) idx.push(0, 1 + (j + 1) % nA, 1 + j);
  for (let k = 1; k < anelli; k++) for (let j = 0; j < nA; j++) {
    const a = 1 + (k - 1) * nA + j, b = 1 + (k - 1) * nA + (j + 1) % nA, c = a + nA, d = b + nA;
    idx.push(a, b, c, b, d, c);
  }
  return chiudiGeo(pos, uv, idx, null, ox, oz, quota);
}

/** Rettangoli di suolo (orti, spiazzi) appoggiati sul terreno: griglia di ~2 m per lotto. */
function geoRettangoli(lotti, ox, oz, quota, sopra) {
  const pos = [], uv = [], idx = [], T = SUOLO.tessera;
  for (const { c, s, f, a, b } of lotti) {
    const na = Math.max(1, Math.round(2 * a / 2)), nb = Math.max(1, Math.round(2 * b / 2)), base = pos.length / 3;
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const ti = -a + 2 * a * i / na, tj = -b + 2 * b * j / nb;
      const u = c[0] + s[0] * ti + f[0] * tj, v = c[1] + s[1] * ti + f[1] * tj;
      pos.push(ox + u, quota(u, v) + sopra, oz + v);
      uv.push((ti + a) / T, (tj + b) / T);
    }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
      const p = base + j * (na + 1) + i;
      idx.push(p, p + na + 1, p + 1, p + 1, p + na + 1, p + na + 2);
    }
  }
  return chiudiGeo(pos, uv, idx, null, ox, oz, quota);
}

/**
 * Monastero in coordinate del blocco: il luogo (rocca che è diventata monastero) ha il centro in (ox, oz) e il verso in
 * `luogo.verso`, come per la rocca di M7. `suolo.getHeight(x, z)` vale anche fuori dal blocco (quotaFinale).
 */
export function createMonastero(suolo, luogo, ox, oz, carta) {
  return completaPezzi(createMonasteroAPezzi(suolo, luogo, ox, oz, carta));
}

export function* createMonasteroAPezzi(suolo, luogo, ox, oz, carta) {
  const M = MONASTERI;
  const ux = luogo.verso.x, uz = luogo.verso.z;
  const X = (u, v) => ox + ux * u - uz * v, Z = (u, v) => oz + uz * u + ux * v;
  const terrenoVero = (u, v) => suolo.getHeight(X(u, v), Z(u, v));
  const seme = hash2(Math.floor(luogo.x), Math.floor(luogo.z), (carta.seme ?? 1) ^ 0x3b05e21) || 1;
  const P = localeDelLuogo(luogo, luogo.piani[0].poligono);
  const terrazzo = luogo.piani.find((p) => p.tipo === 'borgo' || p.tipo === 'terrazzo') ?? null;
  // Quota del piano del chiostro: il terrapieno del generatore, alzato al punto più alto che tocca.
  let piano = luogo.piani[0].q;
  for (const [u, v] of P) piano = Math.max(piano, terrenoVero(u * 0.6, v * 0.6));
  piano += 0.15;
  // Cortile costruito (segnalazione dell'utente, 21/12/2026): dentro la cinta il suolo è il piano del chiostro. Il
  // monastero eredita i ripiani del borgo che la rocca aveva accanto, più bassi: verso di loro il terreno dentro la cinta
  // scendeva a 25° fino al muro (salti fino a 7 m fra la terrazza e il piede). Ora la cinta fa da muro di contenimento.
  // `rampaIn` (più sotto): la rampa della porta, quando il terreno fuori sta più in alto del cortile.
  let rampaIn = null;
  const terreno = (u, v) => (dentroPoligono(P, u, v) ? (rampaIn?.(u, v) ?? piano) : terrenoVero(u, v));
  const kit = creaKit({ X, Z, ux, uz, terreno, luogo, seme, nome: `monastero-${luogo.id}`, contesto: 'rocca', zone: 1,
    clima: climaDelLuogo(carta, luogo.x, luogo.z) });
  const rnd = kit.rnd;
  const lotti = [], forme = [], orti = [];
  let t0 = performance.now();
  const forse = function* () { if (performance.now() - t0 > PEZZO_MS) { yield; t0 = performance.now(); } };

  // ─── Porta nel muro di cinta: dal lato da cui arriva la strada della rete ───
  // Il punto scelto dal generatore (`portaRocca`) guarda il borgo, che qui non c'è: se lo usassimo, la strada
  // entrerebbe scavalcando il muro da un'altra parte. Si cerca invece il punto del contorno più vicino alla strada,
  // e si apre il varco sul lato che gli corrisponde; senza strade vicine si torna al punto del generatore.
  const Rm = Math.max(...P.map(([u, v]) => Math.hypot(u, v)));
  const mondoX = (u, v) => X(u, v) - ox + luogo.x, mondoZ = (u, v) => Z(u, v) - oz + luogo.z;
  const st = { d: Infinity, semi: 0, banchina: 0 };
  let pu = 0, pv = 0, dStrada = Infinity;
  for (let k = 0; k < 48; k++) {
    const a = k / 48 * Math.PI * 2, u = Math.cos(a) * (Rm + 6), v = Math.sin(a) * (Rm + 6);
    distanzaStrada(carta, mondoX(u, v), mondoZ(u, v), st);
    if (st.d < dStrada) { dStrada = st.d; pu = u; pv = v; }
  }
  if (dStrada > 150) {                                           // nessuna strada vicina: il punto del generatore
    const pr = luogo.portaRocca;
    [pu, pv] = pr ? localeDelLuogo(luogo, [[pr.x, pr.z]])[0] : [P[0][0], P[0][1]];
  }
  let latoPorta = 0, dPorta = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = Math.hypot(m[0] - pu, m[1] - pv);
    if (d < dPorta) { dPorta = d; latoPorta = i; }
  }
  const a0 = P[latoPorta], b0 = P[(latoPorta + 1) % P.length];
  const mPorta = [(a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2];
  const lp = Math.hypot(mPorta[0], mPorta[1]) || 1;
  const dentroDir = [-mPorta[0] / lp, -mPorta[1] / lp];          // dalla porta verso il centro
  const croce = [-dentroDir[1], dentroDir[0]];

  // ─── Rampa della porta: dal piano del cortile al terreno davanti al varco, senza dossi né gradini ───
  // Fuori se il cortile sta più in alto (terrapieno di pietra sotto la rampa), dentro se più in basso (rampa che scende
  // nel cortile). Coordinate rispetto al varco: d verso fuori (0 = filo esterno del muro), l lungo il muro.
  const RA = M.rampa, fuoriDir = [-dentroDir[0], -dentroDir[1]], wR = M.muro.porta / 2 + RA.fianco;
  const hDavanti = terrenoVero(mPorta[0] + fuoriDir[0] * 2, mPorta[1] + fuoriDir[1] * 2);
  const salto = piano - hDavanti, lungaR = Math.min(RA.lunga, Math.abs(salto) / RA.pendenza);
  const nelVarco = (u, v) => {
    const du = u - mPorta[0], dv = v - mPorta[1];
    return { d: du * fuoriDir[0] + dv * fuoriDir[1], l: du * croce[0] + dv * croce[1] };
  };
  let rampaFuori = null;
  const hFine = terrenoVero(mPorta[0] + fuoriDir[0] * lungaR, mPorta[1] + fuoriDir[1] * lungaR);
  const hFuoriD = (d) => piano + (hFine - piano) * d / lungaR;          // quota della rampa di fuori a d m dal muro
  if (lungaR > 0.5 && salto > 0) {
    rampaFuori = (u, v) => {
      const { d, l } = nelVarco(u, v);
      if (Math.abs(l) > wR || d < 0 || d > lungaR) return null;
      return hFuoriD(d);
    };
  } else if (lungaR > 0.5) {
    rampaIn = (u, v) => {
      const { d, l } = nelVarco(u, v);
      if (Math.abs(l) > wR || d > 0 || -d > M.muro.spessore + lungaR) return null;
      const t = Math.max(0, -d - M.muro.spessore) / lungaR;
      return hDavanti + (piano - hDavanti) * t;
    };
    // Gli edifici restano fuori dalla rampa.
    const b = (M.muro.spessore + lungaR) / 2;
    lotti.push({ c: [mPorta[0] + dentroDir[0] * b, mPorta[1] + dentroDir[1] * b], s: croce, f: dentroDir, a: wR + 0.5, b: b + 0.5 });
  }
  const quotaRampa = (u, v) => rampaFuori?.(u, v) ?? (dentroPoligono(P, u, v) ? rampaIn?.(u, v) : null) ?? null;
  // Il passaggio dalla porta al chiostro resta libero (segnalazione dell'utente, 21/12/2026: foresteria e infermeria
  // finivano sull'asse e chiudevano la strada): un corridoio largo `corridoio` m, riservato dopo le ali (che sul lato
  // della porta stanno già di fianco all'asse) e prima di foresteria, infermeria e orti.
  const riservaCorridoio = () => {
    const dP = Math.hypot(mPorta[0], mPorta[1]), lungo = Math.max(1, dP - (M.corte / 2 + M.portico)), mezzo = dP - lungo / 2;
    lotti.push({ c: [-dentroDir[0] * mezzo, -dentroDir[1] * mezzo], s: croce, f: dentroDir, a: M.corridoio / 2, b: lungo / 2 });
  };

  // ─── Muro di cinta basso lungo il poligono, con il varco della porta ───
  const pezziMuro = [];
  const muroScatole = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) continue;
    const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1], t[0]];
    const dentro = dentroPoligono(P, a[0] + t[0] * l / 2 + n[0], a[1] + t[1] * l / 2 + n[1]) ? 1 : -1;
    const nn = [n[0] * dentro, n[1] * dentro];                   // verso l'interno
    // Tratti da costruire lungo il lato (m): tutto il lato, meno il varco della porta, esattamente largo quanto serve.
    const varco = i === latoPorta ? [(l - M.muro.porta) / 2, (l + M.muro.porta) / 2] : null;
    const tratti = varco ? [[0, varco[0]], [varco[1], l]] : [[0, l]];
    const pezzi = [];
    for (const [d0, d1] of tratti) {
      const n = Math.max(1, Math.round((d1 - d0) / 2.5));
      for (let k = 0; k < n; k++) pezzi.push([d0 + (d1 - d0) * k / n, d0 + (d1 - d0) * (k + 1) / n]);
    }
    for (const [d0, d1] of pezzi) {
      const q0 = [a[0] + t[0] * d0, a[1] + t[1] * d0], q1 = [a[0] + t[0] * d1, a[1] + t[1] * d1];
      const R = [q0, q1, [q1[0] + nn[0] * M.muro.spessore, q1[1] + nn[1] * M.muro.spessore],
        [q0[0] + nn[0] * M.muro.spessore, q0[1] + nn[1] * M.muro.spessore]];
      const Q = R.map(([u, v]) => [X(u, v), Z(u, v)]);
      // Il terreno fuori lungo tutto il pezzo (ogni ~0,5 m, a 0,3 m dal filo): il piede sta sotto il più basso, la cima
      // `alto` m sopra il più alto (prima solo ai due estremi: in mezzo il pendio copriva il piede del muro).
      let fMin = Infinity, fMax = -Infinity;
      for (let k = 0, nk = Math.max(2, Math.ceil((d1 - d0) / 0.5)); k <= nk; k++) {
        const w = d0 + (d1 - d0) * k / nk, h = terrenoVero(a[0] + t[0] * w - nn[0] * 0.3, a[1] + t[1] * w - nn[1] * 0.3);
        fMin = Math.min(fMin, h); fMax = Math.max(fMax, h);
      }
      const base = Math.min(fMin, piano) - 0.8;
      const cima = Math.max(fMax, piano - M.muro.dentro) + M.muro.alto;
      pezziMuro.push(prisma(Q, Q, base, cima));
      const cu = (q0[0] + q1[0]) / 2 + nn[0] * M.muro.spessore / 2, cv = (q0[1] + q1[1]) / 2 + nn[1] * M.muro.spessore / 2;
      muroScatole.push({ cu, cv, au: t[0], av: t[1], hl: Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) / 2, hw: M.muro.spessore / 2 });
    }
    if (varco) {                                                 // pilastri ai lati del varco
      for (const s of varco) {
        const q = [a[0] + t[0] * s, a[1] + t[1] * s];
        const c = [q[0] + nn[0] * M.muro.spessore / 2, q[1] + nn[1] * M.muro.spessore / 2];
        const R = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([si, sj]) =>
          [X(c[0] + t[0] * si * M.muro.pilastro + nn[0] * sj * (M.muro.spessore / 2 + 0.12),
            c[1] + t[1] * si * M.muro.pilastro + nn[1] * sj * (M.muro.spessore / 2 + 0.12)),
          Z(c[0] + t[0] * si * M.muro.pilastro + nn[0] * sj * (M.muro.spessore / 2 + 0.12),
            c[1] + t[1] * si * M.muro.pilastro + nn[1] * sj * (M.muro.spessore / 2 + 0.12))]);
        const hq = terrenoVero(q[0] - nn[0] * 0.3, q[1] - nn[1] * 0.3);
        pezziMuro.push(prisma(R, R, Math.min(hq, piano) - 0.8, Math.max(hq, piano) + M.muro.alto + 0.6));
        muroScatole.push({ cu: c[0], cv: c[1], au: t[0], av: t[1], hl: M.muro.pilastro, hw: M.muro.spessore / 2 + 0.12 });
      }
    }
    yield* forse();
  }
  // Terrapieno di pietra sotto la rampa di fuori (a fette di 1 m), nella pietra della cinta: la rampa non resta sospesa.
  if (rampaFuori) {
    const n = Math.max(1, Math.ceil(lungaR));
    for (let k = 0; k < n; k++) {
      const d0 = lungaR * k / n, d1 = lungaR * (k + 1) / n;
      const A = [mPorta[0] + fuoriDir[0] * d0, mPorta[1] + fuoriDir[1] * d0], B = [mPorta[0] + fuoriDir[0] * d1, mPorta[1] + fuoriDir[1] * d1];
      const R = [[A, -1], [B, -1], [B, 1], [A, 1]].map(([q, sg]) => [q[0] + croce[0] * sg * wR, q[1] + croce[1] * sg * wR]);
      const fondo = Math.min(...R.map(([u, v]) => terrenoVero(u, v))) - 0.4;
      const cime = [d0, d1, d1, d0].map(hFuoriD);
      const Q = R.map(([u, v]) => [X(u, v), Z(u, v)]);
      pezziMuro.push(prisma(Q, Q, fondo, cime));
    }
  }
  // Rampa di dentro: un cuneo di pietra sopra il piano del cortile, dal varco in giù.
  if (rampaIn) {
    const n = Math.max(1, Math.ceil(lungaR)), d0m = -M.muro.spessore;
    for (let k = 0; k < n; k++) {
      const da = d0m - lungaR * k / n, db = d0m - lungaR * (k + 1) / n;
      const A = [mPorta[0] + fuoriDir[0] * da, mPorta[1] + fuoriDir[1] * da], B = [mPorta[0] + fuoriDir[0] * db, mPorta[1] + fuoriDir[1] * db];
      const R = [[A, -1], [B, -1], [B, 1], [A, 1]].map(([q, sg]) => [q[0] + croce[0] * sg * wR, q[1] + croce[1] * sg * wR]);
      const cime = [da, db, db, da].map((d) => hDavanti + (piano - hDavanti) * Math.max(0, -d - M.muro.spessore) / lungaR);
      const Q = R.map(([u, v]) => [X(u, v), Z(u, v)]);
      pezziMuro.push(prisma(Q, Q, piano - 0.3, cime));
    }
    const A = [mPorta[0], mPorta[1]], B = [mPorta[0] - fuoriDir[0] * M.muro.spessore, mPorta[1] - fuoriDir[1] * M.muro.spessore];
    const R = [[A, -1], [B, -1], [B, 1], [A, 1]].map(([q, sg]) => [q[0] + croce[0] * sg * wR, q[1] + croce[1] * sg * wR]);
    const Q = R.map(([u, v]) => [X(u, v), Z(u, v)]);
    pezziMuro.push(prisma(Q, Q, piano - 0.3, hDavanti));          // la soglia nel varco, alla quota di fuori
  }
  yield;

  /** Il rettangolo (centro c, fronte f, mezze misure a lungo s, b lungo f) ci sta? */
  function libero(c, f, a, b, dentroMuro = true) {
    const s = [-f[1], f[0]], L = { c, s, f, a, b };
    if (lotti.some((o) => siToccano(o, L, M.margine))) return false;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const u = c[0] + s[0] * a * i + f[0] * b * j, v = c[1] + s[1] * a * i + f[1] * b * j;
      if (dentroMuro && (!dentroPoligono(P, u, v) || distanzaContorno(P, u, v) < M.muro.spessore + 0.6)) return false;
    }
    return true;
  }
  /** Registra il lotto e la fascia di terra battuta attorno. */
  function segnaLotto(c, f, largo, fondo, attorno = 2.5) {
    const L = { c, s: [-f[1], f[0]], f, a: largo / 2, b: fondo / 2 };
    lotti.push(L);
    forme.push({ ...L, a: largo / 2 + attorno, b: fondo / 2 + attorno });
    return L;
  }

  // Monasteri piccoli (21/12/2026, «sì sistema anche i monasteri piccoli»): dove la cinta è corta un edificio non trova
  // il suo posto di regola. Allora si cerca in tutta la cinta, con la facciata verso il chiostro, il più vicino a lui;
  // se non ci sta, un poco più piccolo (fino a 2/3). Fuori dal chiostro e dal corridoio della porta.
  const chiostroL = { c: [0, 0], s: dentroDir, f: croce, a: M.corte / 2 + M.portico, b: M.corte / 2 + M.portico };
  let bbU = [Infinity, -Infinity], bbV = [Infinity, -Infinity];
  for (const [u, v] of P) { bbU = [Math.min(bbU[0], u), Math.max(bbU[1], u)]; bbV = [Math.min(bbV[0], v), Math.max(bbV[1], v)]; }
  function mettiDove(tipo, E, scale = [1, 0.9, 0.8, 0.7]) {
    const assi = [dentroDir, [-dentroDir[0], -dentroDir[1]], croce, [-croce[0], -croce[1]]];
    for (const k of scale) {
      const largo = E.largo * k, fondo = E.fondo * k;
      let meglio = null;
      for (let u = bbU[0]; u <= bbU[1]; u += 1.25) for (let v = bbV[0]; v <= bbV[1]; v += 1.25) {
        const d = Math.hypot(u, v);
        if (meglio && d >= meglio.d) continue;
        for (const f of assi) {
          if (-(f[0] * u + f[1] * v) < 0.5 * d) continue;           // la facciata guarda verso il chiostro
          const L = { c: [u, v], s: [-f[1], f[0]], f, a: largo / 2, b: fondo / 2 };
          if (!lotti.includes(chiostroL) && siToccano(chiostroL, L, M.margine)) continue;
          if (!libero([u, v], f, largo / 2, fondo / 2)) continue;
          meglio = { c: [u, v], f, d };
          break;
        }
      }
      if (!meglio) continue;
      const misure = { ...E, largo, fondo };
      kit.edificio(tipo, { u: meglio.c[0], v: meglio.c[1], fu: meglio.f[0], fv: meglio.f[1], quota: piano, misure });
      return segnaLotto(meglio.c, meglio.f, largo, fondo, 2);
    }
    return null;
  }

  // ─── Chiesa: chiude il lato opposto alla porta, facciata verso il chiostro ───
  // Dove la cinta da quella parte è corta, la chiesa si accorcia (come il palazzo della rocca); se nemmeno accorciata
  // ci sta, si cerca lungo gli altri due assi del chiostro.
  const C = M.chiesa;
  const dCorte = M.corte / 2 + M.portico;
  const fondoQui = (d) => Math.min(C.fondo, raggioPoligono(P, d[0], d[1]) - (dCorte + 0.6) - 1.8);
  let verso = dentroDir, fondo = fondoQui(dentroDir);
  if (fondo < C.fondo) {
    for (const d of [croce, [-croce[0], -croce[1]]]) {
      const f2 = fondoQui(d);
      if (f2 > fondo) { verso = d; fondo = f2; }
    }
  }
  let chiesa = null;
  if (fondo >= 12) {
    const misureC = { ...C, fondo };
    const dC = dCorte + fondo / 2 + 0.6;
    for (let k = 0; k < 10 && !chiesa; k++) {
      // Se non ci sta, prima un poco di sbieco lungo la cinta, poi più vicina al chiostro.
      const sposta = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2.5, arretra = Math.floor(k / 4) * 2;
      const lato = [-verso[1], verso[0]];
      const c = [verso[0] * (dC - arretra) + lato[0] * sposta, verso[1] * (dC - arretra) + lato[1] * sposta];
      const f = [-verso[0], -verso[1]];
      if (!libero(c, f, C.largo / 2, fondo / 2)) continue;
      kit.edificio('chiesa', { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano, misure: misureC });
      chiesa = segnaLotto(c, f, C.largo, fondo, 3);
    }
  }
  yield* forse();

  // ─── Ali addossate al portico sui due lati: dormitorio, biblioteca, refettorio ───
  // Prima del chiostro, perché gli stanno attaccate: il test di sovrapposizione vale solo con la chiesa e fra loro.
  // Edifici nominati del kit (M7): hanno il punto «porta», da cui nascono «Entra» e la riga del cronista.
  const A = M.ala, ALI = ['dormitorio', 'biblioteca', 'refettorio'];
  const largoAla = M.corte * 0.56;
  // Posti attorno al chiostro, in ordine di preferenza: i due lati, poi il lato della porta (la chiesa tiene il quarto).
  const postiAla = [];
  for (const lato of [1, -1]) for (const avanti of [0.5, -0.5, 0]) postiAla.push([lato, avanti, croce]);
  // Sul lato della porta di fianco all'asse, lasciando il corridoio (M.corridoio) fra le due ali.
  const scostaAla = 0.5 + (M.corridoio / 2 + 0.2) / largoAla;
  for (const avanti of [scostaAla, -scostaAla]) postiAla.push([-1, avanti, dentroDir]);
  let nAli = 0;
  for (const [lato, avanti, asse] of postiAla) {
    if (nAli >= ALI.length) break;
    const perp = [-asse[1], asse[0]];
    const c = [asse[0] * lato * (dCorte + A.fondo / 2) + perp[0] * avanti * largoAla,
      asse[1] * lato * (dCorte + A.fondo / 2) + perp[1] * avanti * largoAla];
    const f = [-asse[0] * lato, -asse[1] * lato];
    if (!libero(c, f, largoAla / 2, A.fondo / 2)) continue;
    kit.edificio(ALI[nAli], { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano,
      misure: { largo: largoAla, fondo: A.fondo, piani: A.piani } });
    segnaLotto(c, f, largoAla, A.fondo, 2);
    nAli++;
    yield* forse();
  }

  riservaCorridoio();
  // Ciò che non ha trovato il suo posto: prima la chiesa, poi le ali (foresteria e infermeria più sotto).
  if (!chiesa) chiesa = mettiDove('chiesa', { ...C, fondo: Math.max(12, Math.min(C.fondo, fondo)) });
  while (nAli < ALI.length && mettiDove(ALI[nAli], { largo: largoAla, fondo: A.fondo, piani: A.piani })) nAli++;

  // ─── Chiostro: corte quadrata col portico sui quattro lati, pozzo nel mezzo ───
  for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const d = [dentroDir[0] * du + croce[0] * dv, dentroDir[1] * du + croce[1] * dv];
    const c = [d[0] * (M.corte / 2 + M.portico / 2), d[1] * (M.corte / 2 + M.portico / 2)];
    kit.loggia(c, [-d[0], -d[1]], M.corte + 2 * M.portico, M.portico, piano, { arredi: false });   // niente banco del notaio nel chiostro
    yield* forse();
  }
  lotti.push(chiostroL);
  forme.push({ c: [0, 0], s: dentroDir, f: croce, a: dCorte + 1, b: dCorte + 1 });
  kit.pozzo(croce[0] * 2.5, croce[1] * 2.5, piano);

  // ─── Foresteria e infermeria verso la porta, dove arriva il pellegrino ───
  for (const [tipo, E, lato] of [['foresteria', M.foresteria, 1], ['infermeria', M.infermeria, -1]]) {
    let messo = false;
    // Verso la porta, sul proprio lato; se non ci sta, più in là, più di fianco e infine dall'altro lato.
    for (const l of [lato, -lato]) {
      for (const sposta of [0.55, 0.95, 0.2, 1.35]) {
        for (let k = 0; k < 10 && !messo; k++) {
          const d = dCorte + 3 + k * 1.2;
          const c = [-dentroDir[0] * d + croce[0] * l * (dCorte * sposta), -dentroDir[1] * d + croce[1] * l * (dCorte * sposta)];
          const f = [dentroDir[0], dentroDir[1]];
          if (!libero(c, f, E.largo / 2, E.fondo / 2)) continue;
          kit.edificio(tipo, { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano, misure: E });
          segnaLotto(c, f, E.largo, E.fondo, 2.5);
          messo = true;
        }
        if (messo) break;
      }
      if (messo) break;
    }
    // Se no, di fianco al passaggio con la facciata verso di lui (il lato lungo lungo l'asse).
    for (const l of [lato, -lato]) {
      for (let k = 0; k < 12 && !messo; k++) {
        const d = dCorte + E.largo / 2 + 0.6 + k * 1.2, t = M.corridoio / 2 + M.margine + E.fondo / 2 + 0.1 + (k % 3) * 1.5;
        const c = [-dentroDir[0] * d + croce[0] * l * t, -dentroDir[1] * d + croce[1] * l * t];
        const f = [-croce[0] * l, -croce[1] * l];
        if (!libero(c, f, E.largo / 2, E.fondo / 2)) continue;
        kit.edificio(tipo, { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano, misure: E });
        segnaLotto(c, f, E.largo, E.fondo, 2.5);
        messo = true;
      }
      if (messo) break;
    }
    if (!messo) mettiDove(tipo, E);
    yield* forse();
  }

  // ─── Orti: aiuole dentro la cinta dove è rimasto posto, e l'orto grande sul terrazzo del generatore ───
  const nOrti = M.orto.quanti[0] + Math.floor(rnd() * (M.orto.quanti[1] - M.orto.quanti[0] + 1));
  for (let k = 0; k < 90 && orti.length < nOrti; k++) {
    const lato = M.orto.lato[0] + rnd() * (M.orto.lato[1] - M.orto.lato[0]);
    const a = rnd() * Math.PI * 2, d = (dCorte + 4) + rnd() * 18;
    const c = [Math.cos(a) * d, Math.sin(a) * d], f = [Math.cos(a), Math.sin(a)];
    if (!libero(c, f, lato / 2, lato / 2 * 0.7)) continue;
    const L = { c, s: [-f[1], f[0]], f, a: lato / 2, b: lato / 2 * 0.7 };
    lotti.push(L);
    orti.push(L);
  }
  if (terrazzo) {
    // Il terrazzo che sarebbe stato del borgo (il generatore lo ha già spianato): l'orto grande dell'abbazia, ad
    // aiuole separate dai passaggi, con la stalla e il pagliaio in fondo. Così non resta una terrazza vuota.
    const T = localeDelLuogo(luogo, [[terrazzo.cx, terrazzo.cz]])[0];
    const tf = localeDelLuogo(luogo, [[luogo.x + terrazzo.ux, luogo.z + terrazzo.uz]])[0];
    const f = [tf[0], tf[1]], s = [-f[1], f[0]];             // f: asse lungo del terrazzo
    const [la, lb] = M.terrazzo.aiuola, passo = M.terrazzo.passo;
    const ta = Math.max(4, Math.min(20, terrazzo.a - 3)), tb = Math.max(4, Math.min(14, terrazzo.b - 3));
    const nA = Math.max(1, Math.floor((2 * ta + passo) / (la + passo)));   // aiuole lungo l'asse del terrazzo
    const nB = Math.max(1, Math.min(M.terrazzo.file, Math.floor((2 * tb + passo) / (lb + passo))));
    for (let i = 0; i < nA; i++) for (let j = 0; j < nB; j++) {
      const du = -ta + la / 2 + i * (la + passo), dv = -((nB - 1) * (lb + passo)) / 2 + j * (lb + passo);
      const c = [T[0] + f[0] * du + s[0] * dv, T[1] + f[1] * du + s[1] * dv];
      if (Math.abs(terreno(c[0], c[1]) - terrazzo.q) > 2.5) continue;      // solo sul ripiano, non sulla scarpata
      orti.push({ c, s: f, f: s, a: la / 2, b: lb / 2 });
    }
    const cs = [T[0] + f[0] * (ta + 7), T[1] + f[1] * (ta + 7)];
    if (libero(cs, s, 8, 4, false) && Math.abs(terreno(cs[0], cs[1]) - terrazzo.q) < 2.5) {
      kit.edificio('stalla', { u: cs[0], v: cs[1], fu: s[0], fv: s[1] });
      segnaLotto(cs, s, 14, 7, 3);
      kit.pagliaio(cs[0] - s[0] * 10, cs[1] - s[1] * 10);
    }
  }
  yield;

  const r = yield* kit.chiudiAPezzi();
  // Muro di cinta: una sola chiamata, nella pietra del luogo.
  // Base sporca e fascia di terra con piante al piede, come le mura di rocche e borghi (creaPiedeMura).
  const ambiente = ambienteDelLuogo(carta, luogo.x, luogo.z, luogo.piani?.[0]?.q ?? 0);
  const geoMuro = unisci(pezziMuro, (x, z) => suolo.getHeight(x, z));
  if (geoMuro) {
    const mesh = new THREE.Mesh(geoMuro, materialeMuro(tonoDelLuogo(luogo, 0x9c968a), 0.18, undefined, piedeDelMuro(ambiente)));
    mesh.name = `monastero-${luogo.id}-cinta`;
    r.object.add(mesh);
    r.misure.chiamate++;
    r.misure.triangoli += geoMuro.attributes.position.count / 3;
    const vP = areaPoligono(P);
    const piede = creaPiedeMura({
      linee: [{ punti: P, chiusa: true, normali: P.map((a, i) => normaleLato(a, P[(i + 1) % P.length], vP)), fuori: 0, largo: [0.8, 2] }],
      escludi: (u, v) => {
        if (dentroPoligono(P, u, v)) return true;
        const du = u - mPorta[0], dv = v - mPorta[1], lungo = Math.abs(du * croce[0] + dv * croce[1]), fuori = -(du * dentroDir[0] + dv * dentroDir[1]);
        return lungo < M.muro.porta / 2 + M.muro.pilastro + 0.6 && fuori > -1 && fuori < 8;   // davanti al varco
      },
      quota: (x, z) => suolo.getHeight(x, z), X, Z, ambiente, seme: (Math.floor(luogo.x) * 97) ^ Math.floor(luogo.z) * 131,
      pietra: tonoDelLuogo(luogo, 0x9c968a), nome: `monastero-${luogo.id}-piede`,
    });
    r.object.add(piede.object);
    r.misure.chiamate += piede.chiamate;
    r.misure.triangoli += piede.triangoli;
  }
  // ─── Suolo: terra battuta dentro la cinta, sentiero dalla porta alla chiesa, aiuole degli orti ───
  // Dentro la cinta il suolo è il piano del cortile (e la rampa della porta): `quotaSuolo` lo dà anche al cavaliere,
  // che ci cammina sopra (main.js, componiSuolo). Fuori, il terreno; davanti al varco, la rampa.
  const quotaS = (u, v) => quotaRampa(u, v) ?? terreno(u, v);
  // Cortile (suolo chiaro e calpestabile): il piano o la rampa della porta; dentro la cinta, dove il terreno disegnato sta
  // appena più su (fra i vertici della maglia), il terreno fino a CORTILE_SU m, così non buca la terra battuta.
  const CORTILE_SU = 0.3;
  const quotaCortile = (u, v) => {
    const q = rampaIn?.(u, v) ?? piano;
    if (!dentroPoligono(P, u, v)) return q;
    return Math.min(Math.max(q, terrenoVero(u, v)), q + CORTILE_SU);   // continuo: niente scalini nella quota
  };
  const quotaFuori = (u, v) => (dentroPoligono(P, u, v) ? piano : terrenoVero(u, v));
  const distForme = (u, v) => {
    let m = Infinity;
    for (const L of forme) m = Math.min(m, distRett(L, u, v));
    return m;
  };
  // Sentiero dalla porta alla facciata della chiesa, che esce di 14 m dalla cinta (di là arriva la strada della rete).
  const sentiero = { punti: [], largo: 3 };
  const dPortaC = Math.hypot(mPorta[0], mPorta[1]);
  for (let t = 0; t <= 1.001; t += 0.08) {
    const d = (1 - t) * (dPortaC + 14) + t * (dCorte + 1);
    sentiero.punti.push([-dentroDir[0] * d, -dentroDir[1] * d]);
  }
  const Lm = Math.max(...P.map(([u, v]) => Math.max(Math.abs(u), Math.abs(v)))) + 6;
  // Fuori dalla cinta: solo la fascia attorno al sentiero che esce dalla porta e alle forme che stanno fuori (la
  // stalla sul terrazzo). Gli edifici dentro non devono tirarsi dietro terra oltre il muro, o si vedono striature.
  // Dentro ci pensa `geoPoligono`, che riempie tutto senza buchi fino al muro.
  const formeFuori = forme.filter((L) => !dentroPoligono(P, L.c[0], L.c[1]));
  const fuoriCinta = (u, v) => {
    if (dentroPoligono(P, u, v)) return Infinity;
    let m = vicinoPolilinea(sentiero.punti, u, v).d - sentiero.largo / 2;
    for (const L of formeFuori) m = Math.min(m, distRett(L, u, v));
    return m;
  };
  // I pezzi di suolo (geoPoligono, geoTerra, geoNastri, geoRettangoli) mettono i punti in (ox + x, oz + z), senza la
  // rotazione del luogo (segnalazione dell'utente, 26/12/2026, seme 780205: il cortile chiaro usciva dalle mura a punte,
  // una lingua lungo la strada, creste di terra fra le case: era il cortile girato di `verso` rispetto alla cinta, alzato
  // dove sotto c'era il terreno). Qui gli si danno punti e quote già girati: (x, z) = posizione nel blocco − (ox, oz).
  const giro = ([u, v]) => [ux * u - uz * v, uz * u + ux * v];
  const loc = (f) => (x, z) => f(ux * x + uz * z, -uz * x + ux * z);
  const Pg = P.map(giro), Lg = Math.max(...Pg.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z)))) + 6;
  const lottoG = (L) => ({ ...L, c: giro(L.c), s: giro(L.s), f: giro(L.f) });
  // Il cortile si appoggia sulla sua quota (appoggiaSulTerreno campiona anche i punti del bordo): solo piano e rampa
  // della porta, mai il terreno di fuori, che sul lato a monte sta più in alto e alzava i triangoli di bordo di 4–7 m.
  // (quotaCortile è definita più su, con quotaSuolo.)
  attaccaSuolo(r, [
    // Cortile: terra battuta piena fino al muro (richiesta dell'utente: non a macchie). Fuori, una fascia stretta.
    // Maglia fitta (~2,5 m fra gli anelli): segue le piccole gobbe del terreno senza alzarsi sopra il suolo calpestabile.
    ['terra', geoPoligono(Pg, ox, oz, loc(quotaCortile), SUOLO.sopra, Math.max(6, Math.ceil(Rm / 2.5)), 128), 0],
    ['fuori', geoTerra(Lg, loc(fuoriCinta), ox, oz, loc(quotaFuori), seme, [1.5, 4]), 0],
    ['sentiero', geoNastri([{ ...sentiero, punti: sentiero.punti.map(giro) }], ox, oz, loc(quotaS), SUOLO.sopra + 0.005), 1],
    ['orti', geoRettangoli(orti.map(lottoG), ox, oz, loc(quotaS), SUOLO.sopra + 0.0075), 3],
  ]);
  yield;
  const raggio = Lm;
  // G3: lo stendardo dell'ordine su un'asta accanto alla porta, fuori dalla cinta (creaStendardi in main.js).
  const sa = [mPorta[0] - dentroDir[0] * 2 + croce[0] * (M.muro.porta / 2 + M.muro.pilastro + 1.2),
    mPorta[1] - dentroDir[1] * 2 + croce[1] * (M.muro.porta / 2 + M.muro.pilastro + 1.2)];
  const stendardi = stendardiNelBlocco([{ tipo: 'asta', u: sa[0], v: sa[1], y: terrenoVero(sa[0], sa[1]) - 0.1 }], X, Z, ux, uz);
  // Suolo calpestabile (coordinate del blocco): il cortile e le due rampe; fuori null (il terreno).
  const quotaSuolo = (x, z) => {
    const dx = x - ox, dz = z - oz, u = dx * ux + dz * uz, v = -dx * uz + dz * ux;
    if (dentroPoligono(P, u, v)) return quotaCortile(u, v);
    return rampaFuori?.(u, v) ?? null;
  };
  // La porta (blocco): il filo esterno del varco e la direzione verso fuori; per la verifica del passaggio.
  const portaM = { x: X(...mPorta), z: Z(...mPorta), nx: ux * fuoriDir[0] - uz * fuoriDir[1], nz: uz * fuoriDir[0] + ux * fuoriDir[1],
    centro: { x: X(-dentroDir[0] * (dCorte + 1), -dentroDir[1] * (dCorte + 1)), z: Z(-dentroDir[0] * (dCorte + 1), -dentroDir[1] * (dCorte + 1)) } };
  return { tipo: 'monastero', luogo, object: r.object, solidi: r.solidi, stendardi, piano, porta: portaM,
    // Collisioni nel blocco (segnalazione dell'utente, 21/12/2026: «non riesco nemmeno ad andare avanti da qui»): le
    // scatole del kit e della cinta sono nel sistema del luogo (u, v), ruotato di `verso`; spintaDaScatole le vuole nel
    // blocco attorno a (ox, oz). Prima non si ruotavano: muri ed edifici invisibili stavano altrove nel cortile.
    spingiFuori: spintaDaScatole([...r.scatole, ...muroScatole].map((S) => ({ ...S, cu: ux * S.cu - uz * S.cv, cv: uz * S.cu + ux * S.cv,
      au: ux * S.au - uz * S.av, av: uz * S.au + ux * S.av })), ox, oz, raggio + 20), quotaSuolo,
    dentro: () => false, aggiornaLuci: r.aggiornaLuci, sorgenti: r.sorgenti, misure: r.misure, edifici: r.edifici, raggio,
    // Per tools/verifica_edifici.js (porte raggiungibili): cinta, solidi e porta nel sistema del luogo (u, v).
    locale: { poligono: P, scatole: [...r.scatole, ...muroScatole], porta: { u: mPorta[0], v: mPorta[1], nu: fuoriDir[0], nv: fuoriDir[1] } } };
}

// Cura dell'eremo (12/12/2026, «luoghi molto curati»). La croce di pietra davanti alla cappella (prima c'era una
// catasta al suo posto), con la campanella su un telaio di pali; davanti alla cella una panca, il focolare di pietre col
// treppiede e il paiolo; di fianco le arnie di paglia su un'asse; la legna dietro la cella. L'eremita (`voce: 'eremita'`,
// js/data/voci.js) davanti alla sua porta. Tutto nelle parti del kit; coordinate locali (u, v), persone nel blocco.
function curaEremo(kit, quota, co, f, s, cella, lotti, ox, oz) {
  const rnd = kit.rnd, P = (q, y) => kit.P(q[0], q[1], y);
  const pt = (c, i, j) => [c[0] + s[0] * i + f[0] * j, c[1] + s[1] * i + f[1] * j];
  const pietra = (g, tinta) => kit.aggiungi('pietra', g, tinta ? { tinta } : {});
  const legno = (g, tinta) => kit.aggiungi('legno', g, tinta ? { tinta } : {});
  // Croce di pietra su un gradino.
  {
    const h = quota(...co), g = new THREE.BoxGeometry(1.1, 0.4, 1.1); g.rotateY(Math.atan2(f[0], f[1]));
    g.translate(...P(co, h + 0.05)); pietra(g, [0.95, 0.93, 0.88]);
    pietra(trave(P(co, h + 0.25), P(co, h + 2.6), 0.19, 0.19), [1.0, 0.97, 0.92]);
    pietra(trave(P(pt(co, -0.36, 0), h + 2.15), P(pt(co, 0.36, 0), h + 2.15), 0.16, 0.16), [1.0, 0.97, 0.92]);
    kit.ostacolo({ cu: co[0], cv: co[1], au: s[0], av: s[1], hl: 0.55, hw: 0.55, cima: h + 0.25 });
  }
  // La campanella dell'eremo: due pali, la trave, la campana con la corda.
  {
    const c = pt(co, -2.6, -0.4), h = quota(...c);
    for (const i of [-0.55, 0.55]) legno(trave(P(pt(c, i, 0), h - 0.3), P(pt(c, i, 0), h + 2.5), 0.13, 0.13), [0.8, 0.72, 0.62]);
    legno(trave(P(pt(c, -0.7, 0), h + 2.45), P(pt(c, 0.7, 0), h + 2.45), 0.12, 0.14));
    const cam = new THREE.CylinderGeometry(0.1, 0.21, 0.32, 9); cam.translate(...P(c, h + 2.2)); pietra(cam, [0.62, 0.45, 0.24]);
    legno(trave(P(c, h + 1.05), P(c, h + 2.05), 0.025, 0.025), [1.2, 1.1, 0.9]);
    kit.ostacolo({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: 0.65, hw: 0.15, cima: h + 2.5 });
  }
  if (!cella) return [];
  const cc = cella.c, a = cella.a, b = cella.b;
  // Panca di tavole contro la facciata della cella, dalla parte della cappella.
  kit.panca(...pt(cc, -a + 0.9, b + 0.3), f[0], f[1]);
  // Focolare: un anello di pietre, il treppiede di rami e il paiolo.
  {
    const c = pt(cc, 1.4, b + 2.6), h = quota(...c);
    for (let k = 0; k < 8; k++) {
      const an = k / 8 * Math.PI * 2, q = [c[0] + Math.cos(an) * 0.55, c[1] + Math.sin(an) * 0.55];
      const g = new THREE.IcosahedronGeometry(0.16 + rnd() * 0.05, 0); g.scale(1, 0.7, 1); g.translate(...P(q, h + 0.06)); pietra(g, [0.8, 0.78, 0.74]);
    }
    const g = new THREE.CircleGeometry(0.45, 8); g.rotateX(-Math.PI / 2); g.translate(...P(c, h + 0.03)); legno(g, [0.25, 0.22, 0.2]);
    for (let k = 0; k < 3; k++) {
      const an = k / 3 * Math.PI * 2 + 0.4, q = [c[0] + Math.cos(an) * 0.75, c[1] + Math.sin(an) * 0.75];
      legno(trave(P(q, h - 0.05), P(c, h + 1.45), 0.05, 0.05), [0.7, 0.6, 0.5]);
    }
    legno(trave(P(c, h + 0.75), P(c, h + 1.4), 0.015, 0.015), [0.35, 0.35, 0.38]);
    const pai = new THREE.CylinderGeometry(0.22, 0.17, 0.3, 9); pai.translate(...P(c, h + 0.6)); pietra(pai, [0.3, 0.3, 0.32]);
    kit.ostacolo({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: 0.7, hw: 0.7, cima: h + 0.3 });
  }
  // Arnie di paglia su un'asse, di fianco alla cella dalla parte opposta alla cappella.
  {
    const c = pt(cc, a + 1.4, 0.2), h = quota(...c);
    legno(trave(P(pt(c, 0, -1.3), h + 0.38), P(pt(c, 0, 1.3), h + 0.38), 0.45, 0.07), [1.1, 0.98, 0.85]);
    for (const j of [-1.3, 1.3]) legno(trave(P(pt(c, 0, j * 0.85), h - 0.1), P(pt(c, 0, j * 0.85), h + 0.36), 0.32, 0.08));
    for (const j of [-0.8, 0, 0.8]) {
      const g = new THREE.SphereGeometry(0.3, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 1.45, 1);
      g.translate(...P(pt(c, 0, j), h + 0.42)); kit.aggiungi('paglia', g);
    }
    kit.ostacolo({ cu: c[0], cv: c[1], au: f[0], av: f[1], hl: 1.35, hw: 0.3, cima: h + 0.9 });
  }
  // La legna dietro la cella.
  const ql = pt(cc, 0, -b - 0.7);
  if (!lotti.some((L) => L !== cella && distRett(L, ...ql) < 1)) kit.catasta(ql[0], ql[1], s[0], s[1], 0.8);
  const qe = pt(cc, 0.9, b + 1.0);
  return [{ ruolo: 'frate', veste: '#6e6151', x: ox + qe[0], z: oz + qe[1], dir: Math.atan2(f[0], f[1]), notturno: true,
    voce: 'eremita', nome: "L'eremita" }];
}

/** Eremo: cappella, cella, croce di pietra e orticello, su un sito di `carta.siti`. */
export function createEremo(suolo, sito, ox, oz, carta) {
  return completaPezzi(createEremoAPezzi(suolo, sito, ox, oz, carta));
}

export function* createEremoAPezzi(suolo, sito, ox, oz, carta) {
  const E = EREMI;
  const seme = hash2(Math.floor(sito.x), Math.floor(sito.z), (carta.seme ?? 1) ^ 0x51e3401) || 1;
  const kit = creaKit({ X: (u) => ox + u, Z: (u, v) => oz + v, terreno: (u, v) => suolo.getHeight(ox + u, oz + v),
    seme, nome: `eremo-${sito.id}`, contesto: 'campagna', zone: 1, clima: climaDelLuogo(carta, sito.x, sito.z) });
  const rnd = kit.rnd;
  const quota = (u, v) => suolo.getHeight(ox + u, oz + v);
  const lotti = [], forme = [], orti = [], persone = [];
  const dislivello = (c, f, a, b) => {
    const s = [-f[1], f[0]];
    let mn = Infinity, mx = -Infinity;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const h = quota(c[0] + s[0] * a * i + f[0] * b * j, c[1] + s[1] * a * i + f[1] * b * j);
      if (h < mn) mn = h; if (h > mx) mx = h;
    }
    return mx - mn;
  };
  const libero = (c, f, a, b) => {
    const L = { c, s: [-f[1], f[0]], f, a, b };
    return !lotti.some((o) => siToccano(o, L, 2)) && dislivello(c, f, a, b) <= 2.6;
  };
  // Cappella: al centro, verso a caso (sui monti non c'è una strada da seguire).
  const af = rnd() * Math.PI * 2, f0 = [Math.cos(af), Math.sin(af)];
  let cap = null;
  for (let k = 0; k < 14 && !cap; k++) {
    const a = rnd() * Math.PI * 2, d = k ? 2 + rnd() * (E.raggio - 4) : 0;
    const c = [Math.cos(a) * d, Math.sin(a) * d];
    if (!libero(c, f0, E.cappella.largo / 2, E.cappella.fondo / 2)) continue;
    kit.edificio('cappella', { u: c[0], v: c[1], fu: f0[0], fv: f0[1], misure: E.cappella });
    const L = { c, s: [-f0[1], f0[0]], f: f0, a: E.cappella.largo / 2, b: E.cappella.fondo / 2 };
    lotti.push(L);
    forme.push({ ...L, a: L.a + 1, b: L.b + 1 });
    cap = L;
  }
  if (cap) {
    // Cella dell'eremita, di fianco alla cappella; croce di pietra davanti; orticello dietro.
    const lato = rnd() < 0.5 ? 1 : -1, s = [-f0[1] * lato, f0[0] * lato];
    let cella = null;
    for (let k = 0; k < 8; k++) {
      const c = [cap.c[0] + s[0] * (E.cappella.largo / 2 + 2 + E.cella.largo / 2 + k * 0.8) - f0[0] * 2,
        cap.c[1] + s[1] * (E.cappella.largo / 2 + 2 + E.cella.largo / 2 + k * 0.8) - f0[1] * 2];
      if (!libero(c, f0, E.cella.largo / 2, E.cella.fondo / 2)) continue;
      kit.corpo({ c, f: f0, largo: E.cella.largo, fondo: E.cella.fondo, piani: 1, intonaco: false,
        comignolo: true, legno: false, retro: false });
      const L = { c, s: [-f0[1], f0[0]], f: f0, a: E.cella.largo / 2, b: E.cella.fondo / 2 };
      lotti.push(L);
      cella = L;
      forme.push({ ...L, a: L.a + 1, b: L.b + 1 });
      break;
    }
    const co = [cap.c[0] + f0[0] * (E.cappella.fondo / 2 + 3.5), cap.c[1] + f0[1] * (E.cappella.fondo / 2 + 3.5)];
    persone.push(...curaEremo(kit, quota, co, f0, s, cella, lotti, ox, oz));
    const cOrto = [cap.c[0] - f0[0] * (E.cappella.fondo / 2 + E.orto), cap.c[1] - f0[1] * (E.cappella.fondo / 2 + E.orto)];
    if (dislivello(cOrto, f0, E.orto / 2, E.orto / 2) < 2.2) {
      orti.push({ c: cOrto, s: [-f0[1], f0[0]], f: f0, a: E.orto / 2, b: E.orto / 2 * 0.8 });
    }
  }
  yield;
  const r = yield* kit.chiudiAPezzi();
  const distForme = (u, v) => {
    let m = Infinity;
    for (const L of forme) m = Math.min(m, distRett(L, u, v));
    return m;
  };
  attaccaSuolo(r, [
    ['terra', geoTerra(E.raggio + 6, distForme, ox, oz, quota, seme, EREMI.margine), 0],
    ['orti', geoRettangoli(orti, ox, oz, quota, SUOLO.sopra + 0.0075), 3],
  ]);
  yield;
  // La porta della cella: tipo 'eremo' (gli eventi li scrive MISSIONI), con l'eremita davanti (persone).
  const cellaE = lotti[1];
  if (cellaE) {
    const pu = cellaE.c[0] + cellaE.f[0] * (cellaE.b + 0.6), pv = cellaE.c[1] + cellaE.f[1] * (cellaE.b + 0.6);
    r.edifici.push({ tipo: 'eremo', nome: "Cella dell'eremita", porta: { u: pu, v: pv, fu: cellaE.f[0], fv: cellaE.f[1],
      x: ox + pu, z: oz + pv, nx: cellaE.f[0], nz: cellaE.f[1], sx: -cellaE.f[1], sz: cellaE.f[0] }, largo: E.cella.largo, fondo: E.cella.fondo, piani: 1 });
  }
  return { tipo: 'eremo', sito, object: r.object, solidi: r.solidi, persone,
    spingiFuori: spintaDaScatole(r.scatole, ox, oz, E.raggio + 20), quotaSuolo: () => null,
    coperto: copertoDa(ox, oz, E.raggio + 12, coperturaTerra(distForme, seme, EREMI.margine)),
    dentro: () => false, aggiornaLuci: r.aggiornaLuci, sorgenti: r.sorgenti, misure: r.misure, edifici: r.edifici,
    raggio: E.raggio };
}

/**
 * MULINO AD ACQUA (M8). Un corpo di pietra sulla riva, la ruota a pale dentro la corrente (la muove il fiume, dal
 * basso, come sul torrente vero) e uno sbarramento di sassi di traverso al corso, che alza l'acqua sulle pale. Il sito sta entro 60 m da un corso d'acqua
 * (`SITI.mulinoCorso`), ma non esattamente sulla riva: qui il mulino si **accosta** al corso più vicino, perché un
 * mulino con la ruota a trenta metri dall'acqua non è un mulino.
 *
 * La ruota è un oggetto a sé (una chiamata in più) perché gira: `aggiornaLuci` riceve già il tempo in secondi a ogni
 * fotogramma per le finestre accese, e la ruota si gira lì — senza aggiungere un aggancio nuovo in main.js.
 */
const MULINI = {
  // `nome` serve a `kit.edificio`: EDIFICI non ha la voce `mulino` (edifici3d.js è di un'altra sessione), quindi le
  // misure arrivano tutte da qui. Se un giorno quella voce verrà aggiunta, queste continuano a prevalere.
  casa: { nome: 'Mulino', largo: 7, fondo: 8.5, piani: 2, intonaco: false, copertura: 'coppi' },
  riva: 2.6,                 // m fra il bordo dell'acqua e il muro verso il corso (la ruota sta nel mezzo)
  // Ruota **a spinta dal basso**: è la corrente del fiume che muove le pale, senza canale né salto (scelta
  // dell'utente, ed è il mulino classico sul torrente). `immersa`: quanto il piede della ruota sta sotto il pelo.
  ruota: { raggio: 2.1, largo: 1.15, pale: 12, cerchio: 0.16, mozzo: 0.3, immersa: 0.45 },
  giri: 0.07,                // giri al secondo della ruota (una pala ogni ~1,2 s)
  // Sbarramento: pietre di traverso alla corrente poco a valle della ruota, che alzano l'acqua sulle pale.
  sbarra: { sassi: 7, raggio: [0.4, 0.95], valle: 3.2 },
  raggio: 15,                // m di terra battuta attorno
  margine: [1.3, 3.2],
  cerca: 90,                 // m: entro quanto si cerca il corso d'acqua (il sito ne garantisce 60)
};
// Gli stessi colori delle case (edifici3d.js, COL.legno e COL.pietra, che non sono esportati: concordato con la
// sessione che tiene quel file, la copia sparisce quando `COL` verrà esportato).
const LEGNO_MULINO = '#4a3220';
const PIETRA_MULINO = '#aa9d87';

/** Punto del corso d'acqua più vicino al sito, in coordinate locali del sito: pelo, semilarghezza e direzione. */
function corsoVicino(carta, sito, raggio) {
  const pezzi = tracciatiFiumi(carta, sito.x, sito.z, raggio, true, raggio);
  let b = null;
  for (const p of pezzi) {
    const n = p.length / 4;
    for (let i = 0; i < n; i++) {
      const u = p[i * 4], v = p[i * 4 + 1], d = Math.hypot(u, v);
      if (b && d >= b.d) continue;
      const j = i + 1 < n ? i + 1 : i - 1;                  // tangente: il punto dopo, o quello prima se è l'ultimo
      const tu = j >= 0 ? (j > i ? p[j * 4] - u : u - p[j * 4]) : 1;
      const tv = j >= 0 ? (j > i ? p[j * 4 + 1] - v : v - p[j * 4 + 1]) : 0;
      b = { d, u, v, pelo: p[i * 4 + 2], w: Math.max(0.9, p[i * 4 + 3]), tu, tv };
    }
  }
  if (!b) return null;
  const L = Math.hypot(b.tu, b.tv) || 1;
  b.tu /= L; b.tv /= L;
  return b;
}

/** Scatola orientata come geometria, in coordinate locali della ruota (piano XY, asse Z). */
function scatolaLocale(cx, cy, cz, sx, sy, sz, rot = 0) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  if (rot) g.rotateZ(rot);
  g.translate(cx, cy, cz);
  return g;
}

/** Unisce geometrie non indicizzate in una sola (posizioni e normali): niente BufferGeometryUtils vendorizzato. */
function unisciSemplice(parti) {
  const pezzi = parti.filter(Boolean).map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of pezzi) if (!g.attributes.normal) g.computeVertexNormals();
  const n = pezzi.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of pezzi) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return geo;
}

/** Ruota a pale: due cerchi di legno a segmenti, le pale fra loro, il mozzo. Nel suo piano locale XY, asse Z. */
function geoRuota(R) {
  const parti = [], n = R.pale, r = R.raggio, sp = R.cerchio, mezzo = R.largo / 2;
  const lato = 2 * r * Math.sin(Math.PI / n) * 1.04;        // corda di un segmento, un filo più lunga per non aprirsi
  for (const z of [-mezzo + sp / 2, mezzo - sp / 2]) {
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) * 2 * Math.PI / n, rm = r - sp / 2;
      parti.push(scatolaLocale(Math.cos(a) * rm, Math.sin(a) * rm, z, lato, sp, sp * 1.4, a + Math.PI / 2));
    }
  }
  for (let k = 0; k < n; k++) {                              // pale: inclinate come quelle di una ruota a spinta
    const a = k * 2 * Math.PI / n, rm = r - 0.42;
    parti.push(scatolaLocale(Math.cos(a) * rm, Math.sin(a) * rm, 0, 0.1, 0.84, R.largo - sp * 2, a + Math.PI / 2));
  }
  for (let k = 0; k < 6; k++) {                              // raggi
    const a = k * Math.PI / 3;
    parti.push(scatolaLocale(Math.cos(a) * r / 2, Math.sin(a) * r / 2, 0, r, 0.1, 0.12, a));
  }
  parti.push(scatolaLocale(0, 0, 0, R.mozzo, R.mozzo, R.largo + 0.5, Math.PI / 4));
  return unisciSemplice(parti);
}

export function createMulino(suolo, sito, ox, oz, carta) {
  return completaPezzi(createMulinoAPezzi(suolo, sito, ox, oz, carta));
}

export function* createMulinoAPezzi(suolo, sito, ox, oz, carta) {
  const M = MULINI, C = M.casa;
  const seme = hash2(Math.floor(sito.x), Math.floor(sito.z), (carta.seme ?? 1) ^ 0x3b17a9) || 1;
  const kit = creaKit({ X: (u) => ox + u, Z: (u, v) => oz + v, terreno: (u, v) => suolo.getHeight(ox + u, oz + v),
    seme, nome: `mulino-${sito.id}`, contesto: 'campagna', zone: 1, clima: climaDelLuogo(carta, sito.x, sito.z) });
  const rnd = kit.rnd;
  const quota = (u, v) => suolo.getHeight(ox + u, oz + v);
  const corso = corsoVicino(carta, sito, M.cerca);
  const forme = [], travi = [], sassi = [];
  let ruota = null, gocce = null;

  // Dove va il corpo: accostato alla riva più asciutta del corso, con la facciata (e la porta) verso terra e il muro
  // di dietro verso l'acqua, dove sta la ruota. Senza corso d'acqua — non deve capitare, perché il sito ne garantisce
  // uno entro 60 m, ma la Scena non può rompersi — il mulino resta sul punto del sito, girato a caso e senza ruota.
  let c, f, pelo = NaN;
  if (corso) {
    const nu = -corso.tv, nv = corso.tu;                     // normale al corso
    const altezza = (sg) => quota(corso.u + nu * sg * (corso.w + 6), corso.v + nv * sg * (corso.w + 6));
    const sg = altezza(1) >= altezza(-1) ? 1 : -1;           // la riva più alta: l'altra è il greto
    f = [nu * sg, nv * sg];
    pelo = corso.pelo;
    let d = corso.w + M.riva + C.fondo / 2;
    for (let k = 0; k < 10; k++) {                           // si allontana finché il corpo non sta sull'asciutto
      c = [corso.u + f[0] * d, corso.v + f[1] * d];
      if (quota(c[0], c[1]) >= pelo + 0.25) break;
      d += 1.2;
    }
  } else {
    const a = rnd() * Math.PI * 2;
    f = [Math.cos(a), Math.sin(a)];
    c = [0, 0];
  }
  kit.edificio('mulino', { u: c[0], v: c[1], fu: f[0], fv: f[1], misure: C });
  const lat = [-f[1], f[0]];
  forme.push({ c, s: lat, f, a: C.largo / 2 + 1.2, b: C.fondo / 2 + 1.2 });
  kit.catasta(c[0] + lat[0] * (C.largo / 2 + 1.2), c[1] + lat[1] * (C.largo / 2 + 1.2), f[0], f[1], 0.85);
  kit.botte(c[0] + lat[0] * (C.largo / 2 - 1) + f[0] * (C.fondo / 2 + 1.1),
    c[1] + lat[1] * (C.largo / 2 - 1) + f[1] * (C.fondo / 2 + 1.1));
  // ─── Cura del mulino (richiesta dell'utente, 12/12/2026: «luoghi molto curati») ───
  // Davanti: macine appoggiate al muro e una a terra, la pila dei sacchi di farina, il carro coi sacchi; il mugnaio
  // infarinato sulla porta e un garzone al carro (persone: abitanti3d.js). Tutto nelle parti del kit: niente chiamate.
  const A = (t, d) => [c[0] + lat[0] * t + f[0] * d, c[1] + lat[1] * t + f[1] * d];
  const giraVerso = (g, du, dv) => g.rotateY(Math.atan2(du, dv));
  const fr = C.fondo / 2;
  for (const [t, inc] of [[-2.0, 0.22], [-2.75, 0.3]]) {        // macine ritte contro la facciata
    const q = A(t, fr + 0.32), h0 = quota(...q);
    const g = new THREE.CylinderGeometry(0.62, 0.62, 0.24, 14);
    g.rotateX(Math.PI / 2); g.rotateX(-inc); giraVerso(g, f[0], f[1]);
    g.translate(...kit.P(q[0], q[1], h0 + 0.58));
    kit.aggiungi('pietra', g, { tinta: [1.12, 1.1, 1.05] });
    const foro = new THREE.CylinderGeometry(0.11, 0.11, 0.26, 8);   // l'occhio della macina, scuro
    foro.rotateX(Math.PI / 2); foro.rotateX(-inc); giraVerso(foro, f[0], f[1]);
    foro.translate(...kit.P(q[0], q[1], h0 + 0.58));
    kit.aggiungi('legno', foro, { tinta: [0.4, 0.38, 0.36] });
  }
  kit.ostacolo({ cu: A(-2.4, fr + 0.35)[0], cv: A(-2.4, fr + 0.35)[1], au: lat[0], av: lat[1], hl: 1.1, hw: 0.3, cima: quota(...A(-2.4, fr)) + 1.2 });
  {                                                              // macina consumata, a terra
    const q = A(-3.1, fr + 2.3), h0 = quota(...q);
    const g = new THREE.CylinderGeometry(0.7, 0.72, 0.28, 14); g.translate(...kit.P(q[0], q[1], h0 + 0.1));
    kit.aggiungi('pietra', g, { tinta: [1.0, 0.98, 0.94] });
    kit.ostacolo({ cu: q[0], cv: q[1], au: 1, av: 0, hl: 0.72, hw: 0.72, cima: h0 + 0.25 });
  }
  const sacco = (u, v, y, k, giro) => {                         // sacco di farina: tela chiara, legato in cima
    const g = new THREE.IcosahedronGeometry(0.3, 1); g.scale(1, 1.15 * k, 0.8); g.rotateY(giro);
    g.translate(...kit.P(u, v, y));
    kit.aggiungi('stoffa', g, { tinta: [0.93 + rnd() * 0.05, 0.89 + rnd() * 0.05, 0.8] });
  };
  {                                                              // pila dei sacchi accanto alla porta
    const q0 = A(1.55, fr + 0.55), h0 = quota(...q0);
    const pos = [[0, 0, 0], [0.55, 0.05, 0], [0.27, 0.02, 0.55], [0.82, 0.08, 0.5], [0.27, 0.62, 0.15], [0.62, 0.62, 0.2]];
    for (const [t, y, d] of pos) { const q = A(1.55 + t, fr + 0.55 + d); sacco(q[0], q[1], h0 + 0.3 + y * 1.05, 0.95 + rnd() * 0.15, rnd() * 3); }
    kit.ostacolo({ cu: A(1.95, fr + 0.8)[0], cv: A(1.95, fr + 0.8)[1], au: lat[0], av: lat[1], hl: 0.75, hw: 0.6, cima: h0 + 1.25 });
  }
  const carro = A(-1.2, fr + 5.2), hc = quota(...carro);
  {                                                              // carro a due ruote coi sacchi, stanghe a terra
    const su = lat, cassa = new THREE.BoxGeometry(1.25, 0.32, 1.9);
    cassa.rotateX(-0.1); giraVerso(cassa, su[0], su[1]); cassa.translate(...kit.P(carro[0], carro[1], hc + 0.78));
    kit.aggiungi('legno', cassa, { tinta: [1.15, 1.02, 0.86] });
    for (const i of [-1, 1]) {
      const q = [carro[0] + f[0] * 0.7 * i, carro[1] + f[1] * 0.7 * i];
      const r = new THREE.CylinderGeometry(0.55, 0.55, 0.09, 12); r.rotateZ(Math.PI / 2); giraVerso(r, su[0], su[1]);
      r.translate(...kit.P(q[0], q[1], hc + 0.55)); kit.aggiungi('legno', r, { tinta: [0.85, 0.75, 0.65] });
      const st = new THREE.BoxGeometry(0.07, 0.07, 2.1); st.rotateX(0.3); giraVerso(st, su[0], su[1]);
      const qs = [carro[0] + f[0] * 0.45 * i + su[0] * 1.6, carro[1] + f[1] * 0.45 * i + su[1] * 1.6];
      st.translate(...kit.P(qs[0], qs[1], hc + 0.38)); kit.aggiungi('legno', st);
    }
    for (let k = 0; k < 4; k++) {
      const q = [carro[0] + su[0] * (k % 2 ? 0.35 : -0.4) + f[0] * (k < 2 ? -0.3 : 0.3), carro[1] + su[1] * (k % 2 ? 0.35 : -0.4) + f[1] * (k < 2 ? -0.3 : 0.3)];
      sacco(q[0], q[1], hc + 1.15, 0.85, rnd() * 3);
    }
    kit.ostacolo({ cu: carro[0] + su[0] * 0.6, cv: carro[1] + su[1] * 0.6, au: su[0], av: su[1], hl: 1.9, hw: 0.75, cima: hc + 1.2 });
  }
  const persone = [
    { ruolo: 'popolano', veste: '#d6cfc0', voce: 'mugnaio', nome: 'Il mugnaio', ...(() => { const q = A(-0.95, fr + 0.9); return { x: ox + q[0], z: oz + q[1] }; })(), dir: Math.atan2(f[0], f[1]) },
    { ruolo: 'contadino', ...(() => { const q = A(-1.2, fr + 3.7); return { x: ox + q[0], z: oz + q[1] }; })(), dir: Math.atan2(-f[0], -f[1]) },
  ];
  yield;

  if (corso) {
    const R = M.ruota, SB = M.sbarra;
    // La ruota sta dentro il filo dell'acqua, immersa di `immersa` m: è la corrente che la spinge.
    const dr = Math.max(0.4, corso.w - 0.35);
    const ru = corso.u + f[0] * dr, rv = corso.v + f[1] * dr;
    const yr = pelo - R.immersa + R.raggio;
    ruota = new THREE.Mesh(geoRuota(R), new THREE.MeshLambertMaterial({ color: LEGNO_MULINO, flatShading: true }));
    ruota.name = `mulino-${sito.id}-ruota`;
    ruota.position.set(ox + ru, yr, oz + rv);
    // L'asse della ruota è la normale alla riva (`f`), così il **piano** della ruota contiene la corrente: la ruota
    // sta per il lungo nel corso d'acqua, non di traverso. (Segnalato dall'utente: con +90° era trasversale.)
    // `geoRuota` costruisce la ruota nel piano XY locale con l'asse su Z: ruotando di θ attorno a Y, Z va in
    // (sin θ, 0, cos θ), quindi θ = atan2(f[0], f[1]).
    ruota.rotation.y = Math.atan2(f[0], f[1]);
    // Albero dal mozzo al muro di dietro, e il cavalletto che regge la ruota dalla parte dell'acqua.
    const muro = [c[0] - f[0] * (C.fondo / 2), c[1] - f[1] * (C.fondo / 2)];
    travi.push(trave([ox + ru, yr, oz + rv], [ox + muro[0], yr, oz + muro[1]], 0.24, 0.24));
    for (const k of [-1, 1]) {
      const pu = ru + f[0] * 0.25 + lat[0] * k * (R.largo / 2 + 0.35);
      const pv = rv + f[1] * 0.25 + lat[1] * k * (R.largo / 2 + 0.35);
      const piede = Math.min(quota(pu, pv), pelo) - 0.6;
      travi.push(trave([ox + pu, piede, oz + pv], [ox + pu, yr + 0.2, oz + pv], 0.2, 0.2));
      travi.push(trave([ox + pu, yr + 0.2, oz + pv], [ox + ru - f[0] * 0.2, yr, oz + rv - f[1] * 0.2], 0.16, 0.16));
    }
    // Sbarramento: una fila di pietre di traverso al corso, poco a valle della ruota (valle = il lato dove il
    // terreno scende). Alzano l'acqua sulle pale, ed è il segno che spiega il mulino anche da lontano.
    const giu = quota(corso.u + corso.tu * 8, corso.v + corso.tv * 8)
      <= quota(corso.u - corso.tu * 8, corso.v - corso.tv * 8) ? 1 : -1;
    const tu = corso.tu * giu, tv = corso.tv * giu;
    const bu = corso.u + tu * SB.valle, bv = corso.v + tv * SB.valle;
    for (let k = 0; k < SB.sassi; k++) {
      const t = (k + 0.5) / SB.sassi * 2 - 1;                // da una riva all'altra
      const su = bu - f[0] * t * (corso.w + 0.7) + tu * (rnd() - 0.5) * 0.9;
      const sv = bv - f[1] * t * (corso.w + 0.7) + tv * (rnd() - 0.5) * 0.9;
      const r0 = SB.raggio[0] + rnd() * (SB.raggio[1] - SB.raggio[0]);
      // `geoSasso` lavora in coordinate della Scena, quindi qui si passa già spostato.
      sassi.push({ u: ox + su, v: oz + sv, r: r0, y: Math.min(pelo + 0.25, quota(su, sv) + r0 * 0.5) });
    }
    // Canale di derivazione: a monte della ruota un argine di pietre dentro l'alveo, parallelo alla riva, chiude una
    // gora larga quanto la ruota; all'imbocco la paratoia di tavole fra due pali. La corrente resta quella del fiume.
    const lg = R.largo / 2 + 0.55, monte = [-tu, -tv];
    for (let k = 0; k < 11; k++) {
      const l = 1.2 + k * 0.85;
      const su = ru + monte[0] * l - f[0] * lg, sv = rv + monte[1] * l - f[1] * lg, r0 = 0.32 + rnd() * 0.18;
      sassi.push({ u: ox + su, v: oz + sv, r: r0, y: Math.min(pelo + 0.12, quota(su, sv) + r0 * 0.5) });
    }
    const im = [ru + monte[0] * 10.8, rv + monte[1] * 10.8];
    for (const k of [-1, 1]) {
      const p = [im[0] - f[0] * (lg * (k < 0 ? 1 : 0.05)), im[1] - f[1] * (lg * (k < 0 ? 1 : 0.05))];
      travi.push(trave([ox + p[0], pelo - 0.7, oz + p[1]], [ox + p[0], pelo + 1.3, oz + p[1]], 0.16, 0.16));
    }
    const p0 = [im[0] - f[0] * lg, im[1] - f[1] * lg], p1 = [im[0] - f[0] * lg * 0.05, im[1] - f[1] * lg * 0.05];
    travi.push(trave([ox + p0[0], pelo + 0.35, oz + p0[1]], [ox + p1[0], pelo + 0.35, oz + p1[1]], 0.06, 0.55));   // tavola alzata
    travi.push(trave([ox + p0[0], pelo + 1.2, oz + p0[1]], [ox + p1[0], pelo + 1.2, oz + p1[1]], 0.14, 0.14));     // traversa
    // Acqua che cade: gocce che si staccano dalle pale che escono dall'acqua e schiuma sullo sbarramento (punti
    // animati in aggiornaLuci, una chiamata).
    gocce = { ru, rv, yr, r: R.raggio, f, tu, tv, bu, bv, w: corso.w, pelo };
  }
  yield;
  const r = yield* kit.chiudiAPezzi();
  if (ruota) { r.object.add(ruota); r.misure.chiamate++; r.misure.triangoli += triangoli(ruota.geometry); }
  let spruzzi = null, semi = null;
  if (gocce) {
    const N = 90, G = gocce;
    semi = Float32Array.from({ length: N * 3 }, () => rnd());
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(ox + G.ru, G.pelo + 1, oz + G.rv), 12);
    spruzzi = new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfeef2', size: 0.11, sizeAttenuation: true, transparent: true, opacity: 0.75, depthWrite: false }));
    spruzzi.name = `mulino-${sito.id}-acqua`;
    r.object.add(spruzzi);
    r.misure.chiamate++;
  }
  /** Gocce: 2/3 cadono dal bordo della ruota dalla parte che sale (a valle), 1/3 schiumano sullo sbarramento. */
  const aggiornaAcqua = (t) => {
    if (!spruzzi) return;
    const G = gocce, p = spruzzi.geometry.attributes.position, N = p.count;
    for (let i = 0; i < N; i++) {
      const a = semi[i * 3], b = semi[i * 3 + 1], c2 = semi[i * 3 + 2], e = (t * (0.9 + a * 0.6) + b) % 1;
      if (i % 3) {
        const ang = 0.35 + c2 * 0.9, x0 = Math.cos(ang) * G.r, y0 = Math.sin(ang) * G.r;       // sul cerchio, lato valle
        const lt = (a - 0.5) * 1.0;
        const u = G.ru + G.tu * (x0 + e * 0.5) + G.f[0] * lt, v = G.rv + G.tv * (x0 + e * 0.5) + G.f[1] * lt;
        p.setXYZ(i, ox + u, Math.max(G.pelo, G.yr + y0 - 9.8 * 0.5 * (e * 0.9) ** 2), oz + v);
      } else {
        const l = (a * 2 - 1) * (G.w + 0.3);
        p.setXYZ(i, ox + G.bu + G.f[0] * l + G.tu * (e * 1.2), G.pelo + 0.18 + Math.sin(e * Math.PI) * 0.35 * c2, oz + G.bv + G.f[1] * l + G.tv * (e * 1.2));
      }
    }
    p.needsUpdate = true;
  };
  for (const [parti, colore, nome] of [[travi, LEGNO_MULINO, 'castello'], [sassi.map(geoSasso), PIETRA_MULINO, 'sbarra']]) {
    if (!parti.length) continue;
    const g = unisciSemplice(parti);
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: colore, flatShading: true }));
    mesh.name = `mulino-${sito.id}-${nome}`;
    r.object.add(mesh);
    r.misure.chiamate++; r.misure.triangoli += triangoli(g);
  }
  const distForme = (u, v) => {
    let m = Infinity;
    for (const L of forme) m = Math.min(m, distRett(L, u, v));
    if (corso) {                                             // niente terra battuta dentro l'alveo
      const du = (u - corso.u) * -corso.tv + (v - corso.v) * corso.tu;
      if (Math.abs(du) < corso.w + 0.4) return 99;
    }
    return m;
  };
  attaccaSuolo(r, [['terra', geoTerra(M.raggio, distForme, ox, oz, quota, seme, M.margine), 0]]);
  yield;
  const girata = M.giri * Math.PI * 2;
  return { tipo: 'mulino', sito, object: r.object, solidi: r.solidi,
    spingiFuori: spintaDaScatole(r.scatole, ox, oz, M.raggio + 20), quotaSuolo: () => null,
    coperto: copertoDa(ox, oz, M.raggio + 12, coperturaTerra(distForme, seme, M.margine)),
    dentro: () => false, sorgenti: r.sorgenti, misure: r.misure, edifici: r.edifici, raggio: M.raggio,
    // La ruota gira qui: `aggiornaLuci` è l'unico aggancio per fotogramma che i villaggi hanno già.
    aggiornaLuci: (t, buio, q) => { r.aggiornaLuci(t, buio, q); if (ruota) ruota.rotation.z = -t * girata; aggiornaAcqua(t); },
    persone,
  };
}

/** Sasso dello sbarramento: un icosaedro schiacciato e sbilenco, mezzo fuori dall'acqua. */
function geoSasso({ u, v, r, y }) {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = Math.abs(Math.sin(i * 12.9898 + u) * 43758.5453) % 1;
    p.setXYZ(i, p.getX(i) * (1 + k * 0.3), p.getY(i) * (0.62 + k * 0.2), p.getZ(i) * (1 - k * 0.25));
  }
  g.computeVertexNormals();
  g.translate(u, y, v);
  return g;
}

/** Trave fra due punti del mondo (una scatola orientata): asse maggiore da `a` a `b`, sezione `largo` × `alto`. */
function trave(a, b, largo, alto) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const L = Math.hypot(dx, dy, dz) || 0.01;
  const g = new THREE.BoxGeometry(L, alto, largo);
  const m = new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz) - Math.PI / 2);
  m.multiply(new THREE.Matrix4().makeRotationZ(Math.asin(Math.max(-1, Math.min(1, dy / L)))));
  g.applyMatrix4(m);
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

/** Triangoli di una geometria, per il conto delle misure. */
function triangoli(g) {
  return (g.index ? g.index.count : g.attributes.position.count) / 3;
}

// ─── Capanne dei pastori ────────────────────────────────────────────────────
// Siti `capanna` (js/mondo/siti.js, ~2.000 per mondo, una ogni 2–3 km²): un vano basso con la porta bassa (EDIFICI.capanna)
// e a volte un recinto vuoto per le pecore. Tutte le capanne del blocco in un kit solo per clima (geometrie e materiali
// condivisi: poche chiamate anche con 2–3 capanne nel blocco). Pareti di pietra a secco; di tavole e frasche nella
// campagna temperata bassa (`CAPANNE.legno`). La porta è un edificio nominato: «E: entra» apre l'evento della capanna
// (main.js, AZIONI_TASTO), che riconosce il sito da `edificio.sito`.
/**
 * Porte delle case (segnalazione dell'utente, 07/12/2026: nel villaggio nessuna porta rispondeva): ogni casa del kit con
 * la porta diventa un edificio 'casa' (events_veglia.js, veglia.casa: chi apre, un lavoro nei campi). `aBlocco(u, v)`:
 * locale → blocco.
 */
function porteDelleCase(piante, aBlocco, sito = null) {
  return piante.filter((p) => p.cosa === 'corpo' && p.porta && !EDIFICI[p.chi]).map((p) => {
    const [x, z] = aBlocco(...p.porta);
    return { tipo: 'casa', nome: 'Casa', porta: { x, z, nx: p.fp[0], nz: p.fp[1] }, ...(sito ? { sito } : {}) };
  });
}

// Luoghi sparsi lungo le strade e nel contado (decisione dell'utente, 07/12/2026: «il mondo è troppo spoglio»; i siti
// li mette STRADE-rete in carta.siti: casale, fienile, cappella, fonte, osteria, con `verso` = angolo dal sito alla
// strada). Modelli poveri di pezzi, tutti quelli del blocco in un kit per clima (come le capanne): poche chiamate.
export const TIPI_SOSTA = new Set(['casale', 'fienile', 'cappella', 'fonte', 'osteria']);
// Le capanne dei pastori stanno nello stesso kit delle soste (createSosteAPezzi): i materiali non si ripetono.
const SOSTE = {
  cappella: { largo: 4.6, fondo: 6.4, piani: 1.5, campanile: 0 },    // cappelletta di campagna (EDIFICI.cappella più piccola)
  fonte: { nome: 'Fonte', largo: 4.2, fondo: 3.2 },                  // fonte coperta (EDIFICI.lavatoio più piccolo)
  osteria: { nome: 'Osteria', largo: 10, fondo: 8, piani: 2 },        // osteria di crocevia (tipo 'taverna': stesse azioni)
  stallaOsteria: { nome: 'Stalla dell\'osteria', largo: 8, fondo: 5, recinto: 0 },
  orto: 0.5,                                                          // quota di casali con l'orto dietro
  // Pozzo del casale: se non c'è acqua (fonte, villaggio, borgo) entro `senza` m; posti provati attorno alla casa
  // (di traverso, verso la strada), a `largo` m almeno dai pezzi della casa.
  pozzo: { senza: 300, largo: 2.4, posti: [[7.5, 2.5], [-7.5, 2.5], [8.5, -1.5], [-8.5, -1.5], [6, 5], [-6, 5], [10, 1], [-10, 1], [9, -5], [-9, -5]] },
};
// Cura dell'osteria di crocevia (richiesta dell'utente, 12/12/2026: «luoghi molto curati»). Davanti, dal lato della
// panca col tavolo, una pergola di vite con un secondo tavolo, brocche e boccali; vicino alla strada il palo con la frasca
// (il ramo verde che dice «qui si vende vino», si vede da lontano); botti coricate su un fianco; il carro coperto di un
// mercante davanti alla stalla. Tutto nelle parti del kit: niente chiamate in più. Persone: due avventori alla pergola
// e il carrettiere al carro (l'oste e lo stalliere li mette abitanti3d.js alle porte).
const OSTERIA = { pergola: { s: [-1.5, -5.4], f: [4.05, 7.9], alta: 2.5, foglie: 11 }, frasca: { s: -6.3, f: 9.6, alto: 4.6 } };
function curaOsteria(kit, at, f, sv, lato, terreno) {
  const giraVerso = (g, du, dv) => g.rotateY(Math.atan2(du, dv));
  const rnd = kit.rnd, P = (q, y) => [q[0], y, q[1]];
  const legno = (g, tinta) => kit.aggiungi('legno', g, tinta ? { tinta } : {});
  const G = OSTERIA.pergola, [s0, s1] = G.s, [f0, f1] = G.f;
  const yT = terreno(...at((s0 + s1) / 2, (f0 + f1) / 2)) + G.alta;
  // Pergola: tre pali sul davanti, travi dal muro ai pali, un corrente sui pali e i listelli; sopra le foglie a ciuffi.
  for (const t of [s0, (s0 + s1) / 2, s1]) {
    const q = at(t, f1), h0 = terreno(...q);
    legno(trave(P(q, h0 - 0.2), P(q, yT), 0.15, 0.15), [0.9, 0.82, 0.72]);
    legno(trave(P(at(t, f0), yT + 0.08), P(at(t, f1 + 0.25), yT + 0.08), 0.12, 0.14));
    kit.ostacolo({ cu: q[0], cv: q[1], au: sv[0], av: sv[1], hl: 0.12, hw: 0.12, cima: yT });
  }
  legno(trave(P(at(s0 + 0.2, f1), yT - 0.05), P(at(s1 - 0.2, f1), yT - 0.05), 0.14, 0.16));
  for (let j = f0 + 0.7; j < f1; j += 0.75) legno(trave(P(at(s0 + 0.1, j), yT + 0.19), P(at(s1 - 0.1, j), yT + 0.19), 0.06, 0.05), [1.2, 1.08, 0.92]);
  for (const t of [s0, s1]) {                                    // i ceppi della vite, attorcigliati ai pali d'angolo
    const q = at(t + (t === s0 ? -0.18 : 0.18), f1 + 0.05), h0 = terreno(...q);
    legno(trave(P(q, h0 - 0.1), P(at(t, f1 - 0.1), yT + 0.1), 0.09, 0.09), [0.55, 0.45, 0.38]);
  }
  for (let k = 0; k < G.foglie; k++) {
    const q = at(s0 + (s1 - s0) * (k + 0.5) / G.foglie + (rnd() - 0.5) * 0.4, f0 + 0.5 + rnd() * (f1 - f0 - 0.4));
    const g = new THREE.IcosahedronGeometry(0.62 + rnd() * 0.25, 0); g.scale(1.25, 0.32, 1.05); g.rotateY(rnd() * 3);
    g.translate(...P(q, yT + 0.3 + rnd() * 0.12));
    kit.aggiungi('verde', g, { tinta: [0.85 + rnd() * 0.25, 0.95 + rnd() * 0.2, 0.7] });
  }
  for (let k = 0; k < 5; k++) {                                   // grappoli che pendono dai listelli
    const q = at(s0 + (s1 - s0) * (0.15 + 0.7 * rnd()), f0 + 0.8 + rnd() * (f1 - f0 - 1.2));
    const g = new THREE.ConeGeometry(0.1, 0.24, 5); g.rotateX(Math.PI); g.translate(...P(q, yT + 0.02));
    kit.aggiungi('intonaco', g, { tinta: [0.42, 0.22, 0.4] });
  }
  // Secondo tavolo sotto la pergola (il primo, con la panca al muro, è della taverna) e sopra brocche e boccali.
  const tm = (s0 + s1) / 2 + 0.1;
  kit.panca(...at(tm, f1 - 0.6), -f[0], -f[1], true);
  for (const [t, j] of [[tm, f1 - 1.45], [tm, 5.15]]) {
    const q = at(t, j), h0 = terreno(...q) + 0.76;
    const b = new THREE.CylinderGeometry(0.09, 0.12, 0.3, 8); b.translate(...P(at(t - 0.25, j), h0 + 0.15));
    kit.aggiungi('intonaco', b, { tinta: [1.15, 0.62, 0.42] });
    for (let n = 0; n < 2 + Math.floor(rnd() * 2); n++) {
      const c = new THREE.CylinderGeometry(0.05, 0.045, 0.13, 7); c.translate(...P(at(t + 0.15 + n * 0.28, j + (rnd() - 0.5) * 0.4), h0 + 0.065));
      legno(c, [1.3, 1.15, 0.95]);
    }
  }
  // La frasca: palo con un braccio e il ramo verde appeso, accanto alla strada.
  {
    const F = OSTERIA.frasca, q = at(F.s, F.f), h0 = terreno(...q), yA = h0 + F.alto;
    legno(trave(P(q, h0 - 0.3), P(q, yA + 0.2), 0.16, 0.16), [0.85, 0.78, 0.7]);
    const braccio = at(F.s + 1.1, F.f);
    legno(trave(P(q, yA), P(braccio, yA), 0.1, 0.1));
    legno(trave(P(at(F.s, F.f), yA - 0.7), P(at(F.s + 0.6, F.f), yA - 0.02), 0.07, 0.07));
    const r = new THREE.IcosahedronGeometry(0.42, 1); r.scale(1, 1.35, 1); r.translate(...P(braccio, yA - 0.75));
    kit.aggiungi('verde', r, { tinta: [0.8, 0.95, 0.6] });
    const g = new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4); g.translate(...P(braccio, yA - 0.15)); legno(g);
    kit.ostacolo({ cu: q[0], cv: q[1], au: sv[0], av: sv[1], hl: 0.15, hw: 0.15, cima: yA });
  }
  // Botti coricate su due correnti contro il fianco libero (dalla parte opposta alla stalla): tre sotto e due sopra.
  {
    const t = -lato * 5.65, h0 = Math.min(terreno(...at(t, -2.2)), terreno(...at(t, 0)));
    for (const d of [-0.45, 0.45]) legno(trave(P(at(t + d, -2.6), h0 + 0.08), P(at(t + d, 0.4), h0 + 0.08), 0.12, 0.16), [0.7, 0.62, 0.55]);
    const botte = (j, y) => {
      const g = new THREE.CylinderGeometry(0.4, 0.4, 0.95, 10); g.rotateX(Math.PI / 2); giraVerso(g, sv[0], sv[1]);
      g.translate(...P(at(t, j), y)); legno(g, [1.3, 1.12, 0.95]);
      for (const e of [-0.32, 0.32]) {
        const c = new THREE.CylinderGeometry(0.415, 0.415, 0.05, 10); c.rotateX(Math.PI / 2); giraVerso(c, sv[0], sv[1]);
        c.translate(...P(at(t + e, j), y)); kit.aggiungi('pietra', c, { tinta: [0.4, 0.4, 0.42] });
      }
    };
    for (const j of [-2.1, -1.2, -0.3]) botte(j, h0 + 0.56);
    for (const j of [-1.65, -0.75]) botte(j, h0 + 1.3);
    const q = at(t, -1.2);
    kit.ostacolo({ cu: q[0], cv: q[1], au: f[0], av: f[1], hl: 1.45, hw: 0.55, cima: h0 + 1.7 });
  }
  // Il carro coperto del mercante davanti alla stalla: cassa, quattro ruote, il telone, le stanghe a terra.
  const cq = at(lato * 11.5, 6.6), hc = terreno(...cq);
  {
    const cassa = new THREE.BoxGeometry(1.35, 0.35, 3.0); giraVerso(cassa, sv[0], sv[1]); cassa.translate(...P(cq, hc + 0.85));
    legno(cassa, [1.1, 0.98, 0.84]);
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const q = [cq[0] + sv[0] * i * 1.0 + f[0] * j * 0.75, cq[1] + sv[1] * i * 1.0 + f[1] * j * 0.75];
      const r = new THREE.CylinderGeometry(0.5, 0.5, 0.09, 12); r.rotateX(Math.PI / 2); giraVerso(r, f[0], f[1]);
      r.translate(...P(q, hc + 0.5)); legno(r, [0.8, 0.7, 0.6]);
    }
    const tel = new THREE.CylinderGeometry(0.72, 0.72, 2.7, 10, 1, true, Math.PI / 2, Math.PI);
    tel.rotateX(Math.PI / 2); tel.scale(1, 1.15, 1); giraVerso(tel, sv[0], sv[1]); tel.translate(...P(cq, hc + 1.02));
    kit.aggiungi('intonaco', tel, { tinta: [0.95, 0.9, 0.78] });       // tela grezza (intonaco: niente chiamata in più)
    for (const i of [-1, 1]) {
      const a = [cq[0] + sv[0] * lato * 1.5 + f[0] * i * 0.45, cq[1] + sv[1] * lato * 1.5 + f[1] * i * 0.45];
      const b = [a[0] + sv[0] * lato * 2.0, a[1] + sv[1] * lato * 2.0];
      legno(trave(P(a, hc + 0.75), P(b, terreno(...b) + 0.05), 0.07, 0.07));
    }
    kit.ostacolo({ cu: cq[0], cv: cq[1], au: sv[0], av: sv[1], hl: 1.6, hw: 0.8, cima: hc + 1.9 });
  }
  const dove = (t, j) => { const q = at(t, j); return { x: q[0], z: q[1] }; };
  return [
    { ruolo: 'mercante', ...dove(tm - 1.3, 5.8), dir: Math.atan2(sv[0], sv[1]), notturno: true },          // ai capi dei tavoli
    { ruolo: 'popolano', ...dove(tm + 1.35, 5.8), dir: Math.atan2(-sv[0], -sv[1]), notturno: true },
    { ruolo: 'contadino', ...dove(lato * 11.5, 5.0), dir: Math.atan2(-f[0], -f[1]) },
  ];
}

// Cura della cappella di strada (12/12/2026, «luoghi molto curati»). Il campaniletto a vela con la campana su un
// timpano e la croce di ferro sull'altro; davanti un sagrato chiuso da muretti a secco con il varco verso la strada; la
// croce di pietra su gradini all'angolo del sagrato (si vede dalla strada), coi fiori ai piedi; panca di pietra contro la
// facciata, lumini e vasi di fiori ai lati della porta. Persone: una donna in preghiera alla croce (il chierico alla
// porta lo mette abitanti3d.js). Tutto nelle parti del kit.
function curaCappella(kit, at, f, sv, lato, terreno, E, r) {
  const P = (q, y) => [q[0], y, q[1]], rnd = kit.rnd, a = E.largo / 2, b = E.fondo / 2;
  const pietra = (g, tinta) => kit.aggiungi('pietra', g, tinta ? { tinta } : {});
  // Vela sul timpano dalla parte di +s: due spallette, l'architrave, il cappello, la campana.
  {
    const t = a - 0.18, y0 = r.colmo - 0.35, y1 = y0 + 1.55;
    for (const j of [-0.48, 0.48]) pietra(trave(P(at(t, j), y0), P(at(t, j), y1), 0.24, 0.22));
    pietra(trave(P(at(t, -0.62), y1 + 0.1), P(at(t, 0.62), y1 + 0.1), 0.3, 0.2));
    const cap = new THREE.ConeGeometry(0.6, 0.45, 4); cap.rotateY(Math.PI / 4 + Math.atan2(sv[0], sv[1]));
    cap.translate(...P(at(t, 0), y1 + 0.42)); pietra(cap, [0.95, 0.92, 0.88]);
    const cam = new THREE.CylinderGeometry(0.13, 0.27, 0.42, 9); cam.translate(...P(at(t, 0), y1 - 0.32));
    pietra(cam, [0.62, 0.45, 0.24]);
    pietra(trave(P(at(t, 0), y1 - 0.1), P(at(t, 0), y1 + 0.02), 0.05, 0.05), [0.35, 0.35, 0.38]);
    kit.croce(at(-a + 0.15, 0), r.colmo - 0.12, f, sv);
  }
  // Sagrato: muretti a secco sui fianchi e sul davanti, con il varco di 2,2 m in asse con la porta.
  const muro = (i0, j0, i1, j1) => {
    const L = Math.hypot(i1 - i0, j1 - j0), n = Math.max(1, Math.round(L / 1.1));
    for (let k = 0; k < n; k++) {
      const A = at(i0 + (i1 - i0) * k / n, j0 + (j1 - j0) * k / n), B = at(i0 + (i1 - i0) * (k + 1) / n, j0 + (j1 - j0) * (k + 1) / n);
      const h = Math.min(terreno(...A), terreno(...B)) + 0.28 + rnd() * 0.06;
      pietra(trave(P(A, h), P(B, h), 0.45, 0.72), [0.9 + rnd() * 0.15, 0.88 + rnd() * 0.12, 0.8]);
    }
    const m = at((i0 + i1) / 2, (j0 + j1) / 2), du = (i1 - i0) / (L || 1), dv = (j1 - j0) / (L || 1);
    kit.ostacolo({ cu: m[0], cv: m[1], au: sv[0] * du + f[0] * dv, av: sv[1] * du + f[1] * dv, hl: L / 2, hw: 0.25,
      cima: Math.max(terreno(...at(i0, j0)), terreno(...at(i1, j1))) + 0.65 });
  };
  const fs = b + 3.4, ms = a + 0.45;
  for (const k of [-1, 1]) { muro(k * ms, b - 0.6, k * ms, fs); muro(k * ms, fs, k * 1.1, fs); }
  // Croce di pietra su due gradini, fuori dall'angolo del sagrato verso la strada, coi fiori ai piedi.
  const cq = at(lato * (ms + 1.5), fs + 0.9), hc = terreno(...cq);
  {
    for (const [l, y] of [[1.3, 0.2], [0.85, 0.5]]) {
      const g = new THREE.BoxGeometry(l, 0.3 + (y === 0.2 ? 0.3 : 0), l); g.rotateY(Math.atan2(f[0], f[1]));
      g.translate(...P(cq, hc + y - (y === 0.2 ? 0.15 : 0))); pietra(g, [1.0, 0.97, 0.9]);
    }
    pietra(trave(P(cq, hc + 0.6), P(cq, hc + 2.9), 0.2, 0.2), [1.05, 1.02, 0.95]);
    const br = [cq[0] + sv[0] * 0.38, cq[1] + sv[1] * 0.38], bl = [cq[0] - sv[0] * 0.38, cq[1] - sv[1] * 0.38];
    pietra(trave(P(bl, hc + 2.45), P(br, hc + 2.45), 0.17, 0.17), [1.05, 1.02, 0.95]);
    for (let k = 0; k < 4; k++) {
      const q = [cq[0] + f[0] * 0.48 + sv[0] * (k - 1.5) * 0.18, cq[1] + f[1] * 0.48 + sv[1] * (k - 1.5) * 0.18];
      const g = new THREE.IcosahedronGeometry(0.07, 0); g.translate(...P(q, hc + 0.68));
      kit.aggiungi('intonaco', g, { tinta: [[1.6, 0.5, 0.45], [1.6, 1.4, 0.5], [1.5, 1.5, 1.5], [1.1, 0.6, 1.3]][k] });
    }
    kit.ostacolo({ cu: cq[0], cv: cq[1], au: sv[0], av: sv[1], hl: 0.65, hw: 0.65, cima: hc + 0.65 });
  }
  // Davanti alla facciata: panca di pietra da una parte, lumini e vasi di fiori ai lati della porta.
  {
    const q = at(-lato * 1.55, b + 0.3), h0 = terreno(...q);
    pietra(trave(P(at(-lato * 2.1, b + 0.3), h0 + 0.42), P(at(-lato * 1.0, b + 0.3), h0 + 0.42), 0.42, 0.1));
    for (const t of [1.0, 2.1]) pietra(trave(P(at(-lato * t, b + 0.3), h0 - 0.1), P(at(-lato * t, b + 0.3), h0 + 0.38), 0.32, 0.16));
    kit.ostacolo({ cu: q[0], cv: q[1], au: sv[0], av: sv[1], hl: 0.6, hw: 0.25, cima: h0 + 0.47 });
    for (const k of [-1, 1]) {
      const v0 = at(k * 0.95, b + 0.22), hv = terreno(...v0);
      const vaso = new THREE.CylinderGeometry(0.14, 0.1, 0.26, 8); vaso.translate(...P(v0, hv + 0.13));
      kit.aggiungi('intonaco', vaso, { tinta: [1.15, 0.62, 0.42] });
      const e = new THREE.IcosahedronGeometry(0.17, 0); e.scale(1, 0.8, 1); e.translate(...P(v0, hv + 0.36)); kit.aggiungi('verde', e);
      for (let n = 0; n < 3; n++) {
        const l = at(k * (0.62 - n * 0.09), b + 0.28 + (n % 2) * 0.08), hl = terreno(...l);
        const c = new THREE.CylinderGeometry(0.035, 0.035, 0.1 + rnd() * 0.08, 6); c.translate(...P(l, hl + 0.06));
        kit.aggiungi('intonaco', c, { tinta: [1.5, 1.45, 1.3] });
      }
    }
  }
  const q = at(lato * (ms + 1.5), fs + 1.75);
  return [{ ruolo: 'popolana', x: q[0], z: q[1], dir: Math.atan2(-f[0], -f[1]) }];
}

/** Seme e forma del casale di un sito (formaCasale, edifici3d.js): dalla posizione, come vicino così lontano. */
function formaDelCasale(s, carta, clima = climaDelLuogo(carta, s.x, s.z)) {
  return formaCasale(hash2(Math.floor(s.x), Math.floor(s.z), carta.seme ^ 0xca5a1e) || 1, clima);
}
/**
 * Sagoma del casale per la casa lontana dei poderi (campagna3d.js, MONDO, 18/12/2026): la stessa casa che il kit
 * costruisce da vicino (createSosteAPezzi). Misure in m nel sistema del casale: `verso` = angolo della facciata (f =
 * [cos, sin]), s = [−f.z, f.x] di traverso; altezze dal pavimento (~0,15 m sopra il terreno davanti alla facciata).
 * fienile: tettoia su pali di fianco (centro a `s` m lungo s), largo lungo s, fondo lungo f, alto alla gronda;
 * pagliaio: centro (s, f), raggio r, altezza h con la punta. pendenza = tangente delle falde (0 sulla terrazza).
 */
export function sagomaCasale(s, carta) {
  const h = (k) => hash2(Math.floor(s.x), Math.floor(s.z), carta.seme ^ k) / 4294967296;
  const verso = Number.isFinite(s.verso) ? s.verso : h(0x1d) * Math.PI * 2;
  const F = formaDelCasale(s, carta), a = F.largo / 2, b = F.fondo / 2, lato = F.fienile || 1;
  return {
    largo: F.largo, fondo: F.fondo, piani: F.piani, altoPiano: 3.0, alto: F.gronda, colmo: F.colmo, verso,
    muro: F.muro, copertura: F.copertura, tetto: F.tetto, pendenza: F.falda, sporto: F.sporto, spessore: F.spessore,
    comignolo: F.comignolo,
    fienile: F.fienile ? { s: F.fienile * (a + 2.45), f: 0, largo: 4.5, fondo: F.fondo * 0.9, alto: 3.2 } : null,
    pagliaio: F.pagliaio ? { s: -lato * (a + 3 + F.pagliaioD), f: b + 4, r: 1.65, h: 3.7 } : null,
  };
}

/**
 * Luoghi sparsi del blocco (TIPI_SOSTA), coordinate del blocco (centro cx, cz). Stessa interfaccia dei villaggi;
 * `edifici` porta il suo `sito` (per le azioni della porta: osteria come la taverna, fienile riparo per la notte).
 */
export function* createSosteAPezzi(suolo, siti, cx, cz, carta) {
  const perClima = new Map();
  for (const s of siti) {
    const clima = climaDelLuogo(carta, s.x, s.z);
    if (!perClima.has(clima)) perClima.set(clima, []);
    perClima.get(clima).push(s);
  }
  const object = new THREE.Group(), solidi = [], scatole = [], edifici = [], sorgenti = [], aggiorna = [];
  const misure = { soste: 0, pozzi: 0, chiamate: 0, triangoli: 0 }, persone = [];
  object.name = 'soste';
  const acque = [...(carta.siti ?? []).filter((o) => o.tipo === 'fonte' || o.tipo === 'villaggio'), ...(carta.luoghi ?? [])];
  const acquaVicina = (s) => acque.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < SOSTE.pozzo.senza);
  for (const [clima, gruppo] of perClima) {
    const kit = creaKit({ X: (u) => u, Z: (u, v) => v, terreno: (u, v) => suolo.getHeight(u, v), seme: hash2(cx | 0, cz | 0, carta.seme ^ 0x50573e) || 1,
      nome: `soste-${clima}`, contesto: 'campagna', zone: 1, clima });
    for (const s of gruppo) {
      const h = (k) => hash2(Math.floor(s.x), Math.floor(s.z), carta.seme ^ k) / 4294967296;
      // Facciata verso la strada (verso: dal sito alla strada); senza strada, un verso a caso.
      const a = Number.isFinite(s.verso) ? s.verso : h(0x1d) * Math.PI * 2, f = [Math.cos(a), Math.sin(a)], sv = [-f[1], f[0]];
      const u = s.x - cx, v = s.z - cz, at = (i, j) => [u + sv[0] * i + f[0] * j, v + sv[1] * i + f[1] * j];
      const ed = (tipo, [pu, pv], misureE) => kit.edificio(tipo, { u: pu, v: pv, fu: f[0], fv: f[1], ...(misureE ? { misure: misureE } : {}) });
      if (s.tipo === 'capanna') {                        // capanna dei pastori (come createCapanneAPezzi), nello stesso kit
        const legno = clima === 'temperato' && s.quota < CAPANNE.legno.quota && h(0x2b) < CAPANNE.legno.p;
        const recinto = h(0x3f) < CAPANNE.recinto ? CAPANNE.largoRecinto[0] + h(0x47) * (CAPANNE.largoRecinto[1] - CAPANNE.largoRecinto[0]) : 0;
        ed('capanna', [u, v], { recinto, ...(legno ? { muro: 'legno' } : {}) });
      } else if (s.tipo === 'casale') {
        kit.casa({ u, v, fu: f[0], fv: f[1], tipo: 'rurale', forma: formaDelCasale(s, carta, clima) });   // con fienile, pagliaio e legna
        const orto = h(0x2b) < SOSTE.orto;
        if (orto) kit.orto(at((h(0x31) - 0.5) * 4, -9.5), f, 7, 5);
        // Pozzo del casale isolato (campagna abitata, 17/12/2026): se entro `pozzo.senza` m non c'è una fonte, un
        // villaggio o un borgo. Di fianco o davanti alla casa, lontano dai suoi pezzi (fienile, pagliaio, legna).
        if (!acquaVicina(s)) {
          const giro = Math.floor(h(0x53) * SOSTE.pozzo.posti.length);
          for (let k = 0; k < SOSTE.pozzo.posti.length; k++) {
            const [i, j] = SOSTE.pozzo.posti[(giro + k) % SOSTE.pozzo.posti.length], q = at(i, j);
            if (orto && j < -4) continue;
            if (kit.piante.some((P) => distRett(P, q[0], q[1]) < SOSTE.pozzo.largo)) continue;
            kit.pozzo(q[0], q[1]);
            misure.pozzi++;
            break;
          }
        }
      } else if (s.tipo === 'fienile') {
        ed('fienile', [u, v]);
      } else if (s.tipo === 'cappella') {
        const r = ed('cappella', [u, v], SOSTE.cappella), lato = h(0x47) < 0.5 ? -1 : 1;
        persone.push(...curaCappella(kit, at, f, sv, lato, (pu, pv) => suolo.getHeight(pu, pv), SOSTE.cappella, r));
      } else if (s.tipo === 'fonte') {
        ed('lavatoio', [u, v], SOSTE.fonte);
        kit.abbeveratoio(...at(SOSTE.fonte.largo / 2 + 1.4, 0.4), f[0], f[1]);
      } else if (s.tipo === 'osteria') {
        const lato = h(0x47) < 0.5 ? -1 : 1;
        ed('taverna', [u, v], SOSTE.osteria);
        ed('stalla', at(lato * (SOSTE.osteria.largo / 2 + SOSTE.stallaOsteria.largo / 2 + 2.5), -1), SOSTE.stallaOsteria);
        kit.pozzo(...at(-lato * (SOSTE.osteria.largo / 2 + 2.2), SOSTE.osteria.fondo / 2 + 2));
        kit.abbeveratoio(...at(lato * (SOSTE.osteria.largo / 2 + 2.5), SOSTE.osteria.fondo / 2 + 1.5), f[0], f[1]);
        persone.push(...curaOsteria(kit, at, f, sv, lato, (pu, pv) => suolo.getHeight(pu, pv)));
      }
      misure.soste++;
      yield;
    }
    const r = yield* kit.chiudiAPezzi();
    r.edifici.push(...porteDelleCase(r.misure.piante, (u, v) => [u, v]));            // le porte dei casali
    // Ogni edificio al sito più vicino (kit.edificio non lo sa): per le azioni della porta (main.js, cercaPortaVicina).
    for (const e of r.edifici) {
      let best = null, d = Infinity;
      for (const q of gruppo) { const dq = Math.hypot(e.porta.x - (q.x - cx), e.porta.z - (q.z - cz)); if (dq < d) { d = dq; best = q; } }
      e.sito = best;
    }
    object.add(r.object);
    solidi.push(...r.solidi); scatole.push(...r.scatole); edifici.push(...r.edifici); sorgenti.push(...(r.sorgenti ?? []));
    if (r.aggiornaLuci) aggiorna.push(r.aggiornaLuci);
    misure.chiamate += r.misure.chiamate; misure.triangoli += r.misure.triangoli;
  }
  // Spazio per gli alberi (vegetazione3d.js): lontano dalle collisioni dei modelli, coordinate del blocco.
  function liberoAlberi(x, z) {
    let d = Infinity;
    for (const S of scatole) d = Math.min(d, distanzaScatola(x, z, S) - 1.5);
    return d;
  }
  return { tipo: 'soste', luogo: null, object, solidi, spingiFuori: spintaDaScatole(scatole, 0, 0, Infinity), quotaSuolo: () => null,
    dentro: () => false, aggiornaLuci: (...a) => { for (const f of aggiorna) f(...a); }, sorgenti, misure, edifici, liberoAlberi, persone };
}

// recinto: quota di capanne col recinto (0,45 → 0,7 il 17/12/2026, «campagna abitata»).
export const CAPANNE = { recinto: 0.7, largoRecinto: [6, 8], legno: { p: 0.6, quota: 700 } };

/** Capanne `siti` (coordinate del mondo) nel blocco centrato in (cx, cz): un oggetto con l'interfaccia dei villaggi. */
export function* createCapanneAPezzi(suolo, siti, cx, cz, carta) {
  const perClima = new Map();
  for (const s of siti) {
    const clima = climaDelLuogo(carta, s.x, s.z);
    if (!perClima.has(clima)) perClima.set(clima, []);
    perClima.get(clima).push(s);
  }
  const object = new THREE.Group(), solidi = [], scatole = [], edifici = [], sorgenti = [], aggiorna = [];
  const misure = { case: 0, chiamate: 0, triangoli: 0 };
  object.name = 'capanne';
  for (const [clima, gruppo] of perClima) {
    const kit = creaKit({ X: (u) => u, Z: (u, v) => v, terreno: (u, v) => suolo.getHeight(u, v), seme: hash2(cx | 0, cz | 0, carta.seme ^ 0x6ca9a7e) || 1,
      nome: `capanne-${clima}`, contesto: 'campagna', zone: 1, clima });
    for (const s of gruppo) {
      const h = (k) => hash2(Math.floor(s.x), Math.floor(s.z), carta.seme ^ k) / 4294967296;
      const a = h(0x1d) * Math.PI * 2, f = [Math.cos(a), Math.sin(a)];
      const legno = clima === 'temperato' && s.quota < CAPANNE.legno.quota && h(0x2b) < CAPANNE.legno.p;
      const recinto = h(0x3f) < CAPANNE.recinto
        ? CAPANNE.largoRecinto[0] + h(0x47) * (CAPANNE.largoRecinto[1] - CAPANNE.largoRecinto[0]) : 0;
      kit.edificio('capanna', { u: s.x - cx, v: s.z - cz, fu: f[0], fv: f[1], misure: { recinto, ...(legno ? { muro: 'legno' } : {}) } });
      misure.case++;
      yield;
    }
    const r = yield* kit.chiudiAPezzi();
    // L'ultimo edificio nominato di ogni capanna è la capanna stessa: il sito si lega qui (kit.edificio non lo sa).
    const capanne = r.edifici.filter((e) => e.tipo === 'capanna');
    capanne.forEach((e, k) => { e.sito = gruppo[k]; });
    object.add(r.object);
    solidi.push(...r.solidi); scatole.push(...r.scatole); edifici.push(...capanne); sorgenti.push(...(r.sorgenti ?? []));
    if (r.aggiornaLuci) aggiorna.push(r.aggiornaLuci);
    misure.chiamate += r.misure.chiamate; misure.triangoli += r.misure.triangoli;
  }
  return { tipo: 'capanne', luogo: null, object, solidi, spingiFuori: spintaDaScatole(scatole, 0, 0, Infinity), quotaSuolo: () => null,
    dentro: () => false, aggiornaLuci: (...a) => { for (const f of aggiorna) f(...a); }, sorgenti, misure, edifici };
}
