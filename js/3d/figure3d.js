// Esempi di figure più modellate (richiesta dell'utente, 22/12/2026, via cardine): un popolano e un cavallo rifatti con
// superfici continue invece di pezzi staccati, accanto a quelli del gioco, per confrontarli. Solo con `&esempi=figure`:
// main.js carica questo modulo solo allora, il gioco normale non cambia (né persone3d.js né cavallo3d.js sono toccati).
//
// Come sono fatti (docs/GRAFICA_3D.md, «Esempi di figure»):
// - ogni parte è una griglia di anelli (sezioni lungo un asse) con la forma data da funzioni: sezioni non ovali, muscoli e
//   ossa che affiorano come spostamenti lungo la normale, pieghe nelle vesti;
// - un'unica mesh con lo scheletro (SkinnedMesh): alle giunture i vertici seguono due ossa con pesi sfumati, così ginocchi,
//   gomiti, spalle e collo si piegano senza fessure;
// - il cavallo usa gli snodi del cavallo del gioco come ossa: stesse andature, stessa posa sul terreno, stesso codice;
// - la grana (stoffa, pelle, pelo, capelli e crini) è disegnata dal codice in un atlante in scala di grigi, usato come
//   colore e come rilievo; i colori stanno nei vertici. Un materiale e una chiamata di disegno per figura.

import * as THREE from 'three';
import { createCavallo, FORME_CAVALLO } from './cavallo3d.js';
import { creaPersone } from './persone3d.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const liscio = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (q) => Math.exp(-q);

// ─── Atlante della grana: 4 riquadri ripetibili (0 stoffa · 1 pelle e cuoio · 2 pelo · 3 capelli e crini) ───
const Q = { stoffa: 0, pelle: 1, pelo: 2, capelli: 3 };
let _atlante = null;
function atlante() {
  if (_atlante) return _atlante;
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = 2 * N;
  const g = c.getContext('2d'), img = g.createImageData(2 * N, 2 * N);
  // Rumore ripetibile: somma di onde con frequenze intere (il riquadro si ripete senza cuciture)
  const onde = (seme, n, fu, fv) => {
    let s = seme * 9301 + 49297;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: n }, () => [Math.round((r() - 0.5) * 2 * fu) || 1, Math.round((r() - 0.5) * 2 * fv), r() * TAU, 0.5 + r()]);
  };
  const somma = (W, u, v) => { let t = 0, a = 0; for (const [p, q, f, k] of W) { t += k * Math.sin(TAU * (p * u + q * v) + f); a += k; } return t / a; };
  const lento = onde(1, 10, 3, 3), fibra = onde(2, 18, 2, 40), pelo = onde(3, 26, 4, 70), crini = onde(4, 22, 1, 90);
  const macchie = onde(5, 14, 7, 7);
  const tono = [
    (u, v) => {            // stoffa: trama e ordito, un filo sopra e uno sotto, con qualche grumo
      const F = 48, iu = Math.floor(u * F), iv = Math.floor(v * F), sopra = (iu + iv) % 2;
      const fu = u * F - iu, fv = v * F - iv;
      const filo = sopra ? Math.sin(Math.PI * fv) : Math.sin(Math.PI * fu);
      return 0.80 + 0.12 * filo + 0.05 * somma(fibra, u, v) + 0.03 * somma(lento, u, v);
    },
    (u, v) => 0.90 + 0.05 * somma(macchie, u, v) + 0.03 * somma(lento, u, v),           // pelle, cuoio, zoccolo
    (u, v) => 0.86 + 0.09 * somma(pelo, u, v) + 0.04 * somma(lento, u, v),              // pelo corto lungo u
    (u, v) => 0.78 + 0.18 * somma(crini, u, v) + 0.04 * somma(lento, u, v),             // capelli e crini lungo u
  ];
  for (let q = 0; q < 4; q++) {
    const x0 = (q % 2) * N, y0 = q < 2 ? N : 0;          // la v della texture sale verso l'alto della tela
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = 1 - (j + 1) / N;
      const t = clamp(tono[q](u, v), 0, 1) * 255;
      const k = ((y0 + j) * 2 * N + x0 + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = t; img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _atlante = tex;
  return tex;
}

// Ogni vertice porta il suo riquadro (aQuad): il campionamento ripete la uv dentro il riquadro, con le derivate della uv
// intera (textureGrad) perché la mipmap non salti alle cuciture.
function materialeFigure() {
  const tex = atlante();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, bumpMap: tex, bumpScale: 1.2, roughness: 0.86, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aQuad;\nvarying float vQuad;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvQuad = aQuad;');
    const kd = `
      varying float vQuad;
      vec4 kdAtlante(sampler2D t, vec2 uv) {
        vec2 o = vec2(mod(vQuad, 2.0), floor(vQuad * 0.5 + 0.01)) * 0.5;
        return textureGrad(t, o + fract(uv) * 0.5, dFdx(uv) * 0.5, dFdy(uv) * 0.5);
      }`;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${kd}`)
      .replace('#include <map_fragment>', 'diffuseColor *= kdAtlante(map, vMapUv);')
      .replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment.replaceAll('texture2D( bumpMap,', 'kdAtlante( bumpMap,'));
  };
  m.customProgramCacheKey = () => 'kd-figure';
  return m;
}

// ─── Griglia: anelli (s) × giro (a), da una funzione punto(s, a) → Vector3 ───
// Restituisce posizioni, normali lisce (cucitura del giro e punte saldate), uv (u lungo s in m / scalaU, v intera sul
// giro) e la lista dei vertici con (s, a) per colori, riquadro e pesi.
function griglia(ns, na, punto, { scalaU = 0.25, giri = null, sposta = null, anelli = (s) => s, angolo = (a) => a } = {}) {
  const P = [], S = [];
  for (let i = 0; i <= ns; i++) for (let j = 0; j <= na; j++) {
    const s = anelli(i / ns), a = angolo((j / na) * TAU);
    P.push(j === na ? P[i * (na + 1)].clone() : punto(s, a));
    S.push([s, a]);
  }
  const idx = [];
  for (let i = 0; i < ns; i++) for (let j = 0; j < na; j++) {
    const a = i * (na + 1) + j, b = a + 1, c = a + na + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // verso delle facce: fuori dall'asse (centro dell'anello di mezzo)
  const im = Math.floor(ns / 2) * (na + 1);
  const centro = new THREE.Vector3();
  for (let j = 0; j < na; j++) centro.add(P[im + j]);
  centro.multiplyScalar(1 / na);
  const k0 = Math.floor(ns / 2) * na * 6;
  const A = P[idx[k0]], B = P[idx[k0 + 1]], C = P[idx[k0 + 2]];
  const n0 = B.clone().sub(A).cross(C.clone().sub(A));
  if (n0.dot(A.clone().sub(centro)) < 0) for (let k = 0; k < idx.length; k += 3) { const q = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = q; }
  const normali = () => {
    const N = P.map(() => new THREE.Vector3());
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), f = new THREE.Vector3();
    for (let k = 0; k < idx.length; k += 3) {
      const [a, b, c] = [idx[k], idx[k + 1], idx[k + 2]];
      f.crossVectors(e1.subVectors(P[b], P[a]), e2.subVectors(P[c], P[a]));
      N[a].add(f); N[b].add(f); N[c].add(f);
    }
    for (let i = 0; i <= ns; i++) {                      // cucitura del giro
      const a = i * (na + 1), b = a + na;
      N[a].add(N[b]); N[b].copy(N[a]);
    }
    for (const i of [0, ns]) {                           // anello chiuso in un punto: una normale sola
      const r0 = i * (na + 1);
      if (P[r0].distanceTo(P[r0 + Math.floor(na / 2)]) > 1e-4) continue;
      const m = new THREE.Vector3();
      for (let j = 0; j <= na; j++) m.add(N[r0 + j]);
      for (let j = 0; j <= na; j++) N[r0 + j].copy(m);
    }
    for (const n of N) n.normalize();
    return N;
  };
  let N = normali();
  if (sposta) {
    for (let k = 0; k < P.length; k++) P[k].addScaledVector(N[k], sposta(P[k], N[k], S[k][0], S[k][1]));
    N = normali();
  }
  // uv: u = lunghezza lungo s / scalaU; v intera sul giro (circonferenza dell'anello di mezzo / scalaU)
  let lung = 0;
  const L = [0];
  for (let i = 1; i <= ns; i++) {
    let d = 0;
    for (let j = 0; j < na; j += Math.max(1, Math.floor(na / 4))) d += P[i * (na + 1) + j].distanceTo(P[(i - 1) * (na + 1) + j]);
    lung += d / Math.ceil(na / Math.max(1, Math.floor(na / 4)));
    L.push(lung);
  }
  let circ = 0;
  for (let j = 0; j < na; j++) circ += P[im + j].distanceTo(P[im + j + 1]);
  const kv = giri ?? Math.max(1, Math.round(circ / scalaU));
  const UV = S.map(([, a], k) => [L[Math.floor(k / (na + 1))] / scalaU, (a / TAU) * kv]);
  return { P, N, S, UV, idx };
}

// ─── Raccolta delle parti in una sola geometria con pesi delle ossa ───
function raccolta() {
  const parti = [];
  return {
    /** colore(p, n, s, a) → THREE.Color · pesi(p, s, a) → [[osso, peso], ...] (al più 4) */
    add(g, { quad, colore, pesi }) { parti.push({ g, quad, colore, pesi }); },
    geometria() {
      const n = parti.reduce((t, x) => t + x.g.P.length, 0);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
      const quad = new Float32Array(n), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      const idx = [];
      let o = 0;
      const c = new THREE.Color();
      for (const { g, quad: q, colore, pesi } of parti) {
        for (let k = 0; k < g.P.length; k++) {
          const p = g.P[k], nn = g.N[k], [s, a] = g.S[k], v = o + k;
          pos.set([p.x, p.y, p.z], v * 3); nor.set([nn.x, nn.y, nn.z], v * 3); uv.set(g.UV[k], v * 2);
          const cc = typeof colore === 'function' ? colore(p, nn, s, a) : c.set(colore);
          col.set([cc.r, cc.g, cc.b], v * 3);
          quad[v] = q;
          const w = (typeof pesi === 'function' ? pesi(p, s, a) : pesi).filter(([, x]) => x > 1e-3).slice(0, 4);
          const tot = w.reduce((t, [, x]) => t + x, 0) || 1;
          w.forEach(([b, x], i) => { si[v * 4 + i] = b; sw[v * 4 + i] = x / tot; });
        }
        for (const i of g.idx) idx.push(i + o);
        o += g.P.length;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aQuad', new THREE.BufferAttribute(quad, 1));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      geo.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      return geo;
    },
  };
}

/** Pesi sfumati fra due ossa: `a` sopra `y1`, `b` sotto `y0` (o il contrario), in mezzo una curva liscia. */
const sfuma = (a, b, x, da, fino) => { const t = liscio(da, fino, x); return [[a, 1 - t], [b, t]]; };
/** Superellisse: esponente > 2 più squadrata. */
const se = (c, e) => Math.sign(c) * Math.abs(c) ** (2 / e);

// Tabelle interpolate (Catmull-Rom sui valori, lineare se due righe)
function tabella(righe) {
  righe = [...righe].sort((p, q) => p[0] - q[0]);
  const xs = righe.map((r) => r[0]);
  return (x) => {
    let i = 0;
    while (i < righe.length - 2 && xs[i + 1] < x) i++;
    const r0 = righe[Math.max(0, i - 1)], r1 = righe[i], r2 = righe[i + 1], r3 = righe[Math.min(righe.length - 1, i + 2)];
    const t = clamp((x - r1[0]) / (r2[0] - r1[0] || 1), 0, 1), t2 = t * t, t3 = t2 * t;
    return r1.map((_, k) => 0.5 * ((2 * r1[k]) + (-r0[k] + r2[k]) * t + (2 * r0[k] - 5 * r1[k] + 4 * r2[k] - r3[k]) * t2
      + (-r0[k] + 3 * r1[k] - 3 * r2[k] + r3[k]) * t3));
  };
}

// ════════════════════════════════════════════ POPOLANO ════════════════════════════════════════════
// Misure come persone3d.js (adulto di ~1,72 m: anca 0,90, spalla 1,40, centro della testa 1,60), così le due figure si
// confrontano alla pari; l'andatura è la stessa (appoggio, ciclo, ampiezze), qui fatta con le ossa.
const PH = { anca: 0.90, ginocchio: 0.47, caviglia: 0.085, spalla: 1.40, gomito: 1.11, polso: 0.87, collo: 1.47, testa: 1.60 };
const ANCA_X = 0.088, SPALLA_X = 0.185, APRE = 0.12;          // braccia appena staccate dal corpo (rad)
const CICLO = 1.45, APPOGGIO = 0.6, GAMBA = PH.anca;
const OSSA_P = ['radice', 'bacino', 'busto', 'petto', 'collo', 'testa', 'bracS', 'bracD', 'avamS', 'avamD', 'manoS', 'manoD',
  'cosciaS', 'cosciaD', 'stincoS', 'stincoD', 'piedeS', 'piedeD'];
const OP = Object.fromEntries(OSSA_P.map((n, i) => [n, i]));

// Tronco, collo e testa: [y, mezza larghezza, davanti, dietro, spostamento in avanti del centro, squadratura]
const BUSTO = tabella([
  [0.47, 0.205, 0.155, 0.16, 0.0, 2.0], [0.62, 0.195, 0.145, 0.15, 0.0, 2.0], [0.78, 0.183, 0.125, 0.135, -0.005, 2.1],
  [0.90, 0.176, 0.11, 0.125, -0.008, 2.3], [0.99, 0.152, 0.098, 0.098, 0.0, 2.3], [1.05, 0.158, 0.108, 0.098, 0.004, 2.3],
  [1.16, 0.166, 0.118, 0.103, 0.006, 2.4], [1.27, 0.178, 0.12, 0.112, 0.006, 2.5], [1.35, 0.192, 0.105, 0.108, 0.0, 2.6],
  [1.405, 0.188, 0.085, 0.092, -0.006, 2.4], [1.435, 0.12, 0.07, 0.075, -0.004, 2.1], [1.46, 0.062, 0.056, 0.058, 0.0, 2.0],
  [1.50, 0.056, 0.055, 0.055, 0.006, 2.0], [1.525, 0.064, 0.072, 0.052, 0.014, 2.1], [1.56, 0.074, 0.092, 0.078, 0.014, 2.2],
  [1.60, 0.079, 0.1, 0.094, 0.012, 2.2], [1.64, 0.08, 0.098, 0.1, 0.01, 2.2], [1.68, 0.077, 0.09, 0.098, 0.008, 2.1],
  [1.715, 0.062, 0.07, 0.078, 0.006, 2.0], [1.74, 0.032, 0.036, 0.04, 0.005, 2.0], [1.75, 0.004, 0.004, 0.004, 0.005, 2.0],
]);
const Y_BUSTO = [0.47, 1.75];
/** Punto della superficie nuda di tronco e testa all'altezza y e all'angolo a (0 = davanti, π/2 = sinistra). */
function superficieBusto(y, a) {
  const [, w, f, d, cz, e] = BUSTO(y);
  const sa = Math.sin(a), ca = Math.cos(a);
  return new THREE.Vector3(w * se(sa, e), y, cz + (ca >= 0 ? f : d) * se(ca, e));
}
// Volto e corpo: spostamenti lungo la normale (m). a: 0 davanti, ±π/2 di lato.
function rilievoBusto(p, y, a) {
  const da = (a0, ra) => { let x = a - a0; x = Math.atan2(Math.sin(x), Math.cos(x)); return (x / ra) ** 2; };
  let d = 0;
  // volto
  d += 0.026 * gauss(da(0, 0.13) + ((y - 1.597) / 0.022) ** 2) * (y < 1.64 ? 1 : 0.2);      // naso, punta in basso
  d += 0.010 * gauss(da(0, 0.10) + ((y - 1.625) / 0.03) ** 2);                              // dorso del naso
  d += 0.007 * gauss(da(0.2, 0.09) + ((y - 1.59) / 0.009) ** 2) + 0.007 * gauss(da(-0.2, 0.09) + ((y - 1.59) / 0.009) ** 2); // ali del naso
  d += 0.008 * gauss(da(0, 0.65) + ((y - 1.645) / 0.008) ** 2);                             // arcata sopracciliare
  for (const s of [1, -1]) {
    d -= 0.011 * gauss(da(0.36 * s, 0.17) + ((y - 1.625) / 0.012) ** 2);                    // orbita
    d += 0.004 * gauss(da(0.36 * s, 0.09) + ((y - 1.625) / 0.006) ** 2);                    // occhio
    d += 0.006 * gauss(da(0.62 * s, 0.2) + ((y - 1.605) / 0.014) ** 2);                     // zigomo
    d += 0.017 * gauss(da(1.57 * s, 0.13) + ((y - 1.615) / 0.024) ** 2);                    // orecchio
    d -= 0.004 * gauss(da(1.0 * s, 0.25) + ((y - 1.565) / 0.02) ** 2);                      // guancia sotto lo zigomo
    d += 0.006 * gauss(da(1.0 * s, 0.35) + ((y - 1.54) / 0.01) ** 2);                       // angolo della mascella
    d += 0.012 * gauss(da(0.42 * s, 0.32) + ((y - 1.30) / 0.06) ** 2);                      // pettorali sotto la veste
    d += 0.014 * gauss(da((Math.PI - 0.55) * s, 0.35) + ((y - 1.31) / 0.07) ** 2);          // scapole
    d += 0.010 * gauss(da(1.3 * s, 0.3) + ((y - 1.40) / 0.03) ** 2);                        // trapezio verso la spalla
    d += 0.014 * gauss(da((Math.PI - 0.5) * s, 0.4) + ((y - 0.86) / 0.06) ** 2);            // glutei
  }
  d -= 0.004 * gauss(da(0, 0.35) + ((y - 1.567) / 0.004) ** 2);                             // bocca
  d += 0.003 * gauss(da(0, 0.3) + ((y - 1.574) / 0.005) ** 2);                              // labbro di sopra
  d += 0.008 * gauss(da(0, 0.35) + ((y - 1.537) / 0.012) ** 2);                             // mento
  d -= 0.006 * gauss(da(Math.PI, 0.3) + ((y - 1.52) / 0.03) ** 2);                          // incavo della nuca
  d += 0.010 * gauss(da(0, 0.5) + ((y - 1.12) / 0.06) ** 2);                                // ventre
  // Pieghe della tunica: sotto la cintura cadono e si aprono verso l'orlo; sopra, la stoffa fa un poco di sbuffo
  if (y < 0.99) {
    const k = liscio(0.99, 0.55, y);
    d += k * (0.010 * Math.sin(11 * a + 0.6) + 0.006 * Math.sin(17 * a + 2.1 + y * 4) + 0.004 * Math.sin(5 * a + 1.3));
  } else if (y < 1.4) {
    const k = gauss(((y - 1.06) / 0.04) ** 2);
    d += k * (0.012 + 0.004 * Math.sin(13 * a + 0.3)) + 0.0025 * Math.sin(9 * a + y * 30) * liscio(1.0, 1.1, y) * liscio(1.4, 1.3, y);
  }
  void p;
  return d;
}
/** Quota della scollatura: a V davanti, alta dietro. */
const scollo = (a) => 1.432 - 0.04 * gauss((Math.atan2(Math.sin(a), Math.cos(a)) / 0.35) ** 2) + 0.025 * (1 - Math.cos(a)) / 2;
/** Attaccatura dei capelli: fronte alta, sopra l'orecchio ai lati, nuca dietro; un poco mossa. */
const attaccatura = (a) => {
  const c = Math.cos(a);
  return (c > 0 ? 1.603 + 0.064 * c ** 1.4 : 1.603 + 0.1 * c) + 0.006 * Math.sin(7 * a + 1) + 0.004 * Math.sin(13 * a);
};

function geometriaPopolano(colori) {
  const C = (h) => new THREE.Color(h);
  const veste = C(colori.veste), calze = C(colori.calze), pelle = C(colori.pelle), capelli = C(colori.capelli);
  const cuoio = C(colori.cuoio), occhi = C('#2a1d16'), labbra = C('#9a5a4a');
  const R = raccolta();
  const _c = new THREE.Color();
  // ombra finta: le facce in basso e i solchi più scuri (stoffa piegata, sotto il mento, fra le gambe)
  const luce = (n, base) => _c.copy(base).multiplyScalar(0.72 + 0.28 * (0.5 + 0.5 * n.y));

  // 1. Tunica, collo e testa: un solo solido dall'orlo alla cima del capo
  // più anelli sulla testa (metà dal collo in su) e più colonne sul davanti (volto)
  const yDi = (s) => (s < 0.5 ? 0.47 + (s / 0.5) * (1.44 - 0.47) : 1.44 + ((s - 0.5) / 0.5) * (1.75 - 1.44));
  const busto = griglia(44, 30, (s, a) => superficieBusto(yDi(s), a), {
    scalaU: 0.12, angolo: (t) => t - 0.45 * Math.sin(t),
    sposta: (p, n, s, a) => rilievoBusto(p, p.y, a),
  });
  R.add(busto, {
    quad: Q.stoffa,
    colore: (p, n, s, a) => {
      if (p.y < scollo(a)) {
        const piega = p.y < 0.99 ? Math.sin(11 * a + 0.6) * liscio(0.99, 0.55, p.y) : 0;
        return luce(n, veste).multiplyScalar(0.93 + 0.07 * piega);
      }
      const da = (a0, ra) => { let x = a - a0; x = Math.atan2(Math.sin(x), Math.cos(x)); return (x / ra) ** 2; };
      let c = luce(n, pelle);
      for (const sg of [1, -1]) {
        const o = gauss(da(0.36 * sg, 0.075) + ((p.y - 1.625) / 0.0065) ** 2);
        c = c.lerp(occhi, clamp(o * 1.6, 0, 1));
        const ciglio = gauss(da(0.36 * sg, 0.16) + ((p.y - 1.646) / 0.0045) ** 2);
        c = c.lerp(capelli, clamp(ciglio * 1.2, 0, 0.85));
      }
      const b = gauss(da(0, 0.22) + ((p.y - 1.568) / 0.0045) ** 2);
      return c.lerp(labbra, clamp(b, 0, 0.7));
    },
    pesi: (p) => {
      const y = p.y;
      if (y < 0.93) return [[OP.bacino, 1]];
      if (y < 1.10) return sfuma(OP.bacino, OP.busto, y, 0.93, 1.08);
      if (y < 1.30) return sfuma(OP.busto, OP.petto, y, 1.12, 1.28);
      if (y < 1.50) return sfuma(OP.petto, OP.collo, y, 1.43, 1.49);
      return sfuma(OP.collo, OP.testa, y, 1.50, 1.55);
    },
  });
  // la pelle sopra la scollatura usa il riquadro della pelle: una seconda passata cambia il riquadro per quei vertici
  busto.quadDi = (p, a) => (p.y < scollo(a) ? Q.stoffa : Q.pelle);

  // 2. Capigliatura: guscio sul cranio dalla cima all'attaccatura, rientra al bordo
  const chioma = griglia(10, 28, (s, a) => {
    const y0 = 1.752, y1 = attaccatura(a), y = y0 + (y1 - y0) * s ** 0.85;
    if (s < 1e-6) return new THREE.Vector3(0, 1.767, BUSTO(1.75)[4]);
    const q = superficieBusto(Math.min(y, 1.749), a);
    const c = new THREE.Vector3(0, y, BUSTO(y)[4]);
    const fuori = q.clone().sub(c).setY(0).normalize();
    const vol = 0.013 * (1 - liscio(0.75, 1, s)) + 0.002 + 0.004 * Math.sin(9 * a + s * 5) * (1 - s);
    return q.addScaledVector(fuori, vol).add(new THREE.Vector3(0, s < 0.02 ? 0.006 : 0, 0));
  }, { scalaU: 0.08 });
  R.add(chioma, { quad: Q.capelli, colore: (p, n) => luce(n, capelli).multiplyScalar(1.05), pesi: [[OP.testa, 1]] });

  // 3. Cintura
  const cintura = griglia(2, 28, (s, a) => {
    const y = 0.975 + s * 0.04, q = superficieBusto(y, a), c = new THREE.Vector3(0, y, BUSTO(y)[4]);
    return q.add(q.clone().sub(c).setY(0).normalize().multiplyScalar(0.006 + 0.004 * Math.sin(Math.PI * s)));
  }, { scalaU: 0.1 });
  R.add(cintura, { quad: Q.pelle, colore: (p, n) => luce(n, cuoio), pesi: [[OP.bacino, 0.6], [OP.busto, 0.4]] });

  // 4. Gambe nelle calze: dalla tunica alla caviglia, coscia, ginocchio, polpaccio
  const GAMBA_T = tabella([   // [y, mezza larghezza, davanti, dietro]
    [1.00, 0.078, 0.078, 0.08], [0.86, 0.074, 0.074, 0.082], [0.70, 0.064, 0.064, 0.066], [0.56, 0.052, 0.052, 0.05],
    [0.47, 0.048, 0.054, 0.044], [0.40, 0.046, 0.044, 0.056], [0.32, 0.045, 0.04, 0.058], [0.22, 0.037, 0.035, 0.042],
    [0.13, 0.032, 0.033, 0.034], [0.075, 0.033, 0.036, 0.036],
  ]);
  for (const lato of [1, -1]) {
    const g = griglia(22, 12, (s, a) => {
      const y = 1.0 - s * 0.925, [, w, f, d] = GAMBA_T(y);
      const cx = lato * (ANCA_X + 0.004 * (1 - y));
      return new THREE.Vector3(cx + w * Math.sin(a), y, (Math.cos(a) >= 0 ? f : d) * Math.cos(a));
    }, {
      scalaU: 0.12,
      sposta: (p, n, s, a) => 0.006 * gauss(((p.y - 0.475) / 0.02) ** 2 + ((Math.atan2(Math.sin(a), Math.cos(a))) / 0.5) ** 2)   // rotula
        + 0.007 * gauss(((p.y - 0.36) / 0.05) ** 2) * Math.max(0, -Math.cos(a)) * (1 + 0.3 * Math.sin(a) * lato),           // polpaccio
    });
    const [co, st, pi] = lato > 0 ? [OP.cosciaS, OP.stincoS, OP.piedeS] : [OP.cosciaD, OP.stincoD, OP.piedeD];
    R.add(g, {
      quad: Q.stoffa, colore: (p, n) => luce(n, calze),
      pesi: (p) => p.y > 0.86 ? sfuma(OP.bacino, co, p.y, 0.96, 0.86) : p.y > 0.3 ? sfuma(co, st, p.y, 0.52, 0.43) : sfuma(st, pi, p.y, 0.13, 0.08),
    });
    // 5. Scarpe di cuoio: dal tallone alla punta, suola piatta
    const SCARPA = tabella([[0, 0.034, 0.045, 0.004], [0.15, 0.04, 0.085, 0.0], [0.45, 0.044, 0.07, 0.0], [0.75, 0.043, 0.045, 0.0],
      [0.95, 0.03, 0.032, 0.0], [1, 0.006, 0.012, 0.0]]);   // [s, mezza larghezza, altezza, -]
    const sc = griglia(10, 10, (s, a) => {
      const [, w, h] = SCARPA(s), z = -0.06 + s * 0.24, cy = 0.002 + h * 0.5;
      const y = Math.max(0.0, cy + 0.5 * h * Math.cos(a));
      return new THREE.Vector3(lato * (ANCA_X + 0.008) + w * Math.sin(a) * Math.sqrt(Math.min(1, s / 0.12)), y, z);
    }, { scalaU: 0.1 });
    R.add(sc, { quad: Q.pelle, colore: (p, n) => luce(n, cuoio).multiplyScalar(0.8), pesi: (p) => p.y > 0.07 ? sfuma(st, pi, p.y, 0.09, 0.06) : [[pi, 1]] });

    // 6. Braccia nelle maniche: dalla spalla (dentro il tronco) al polso, poco staccate dal corpo
    const BRAC = tabella([[1.44, 0.05, 0.05, 0.05], [1.37, 0.054, 0.056, 0.054], [1.27, 0.046, 0.048, 0.046], [1.15, 0.04, 0.042, 0.04],
      [1.10, 0.039, 0.04, 0.042], [1.0, 0.04, 0.045, 0.038], [0.92, 0.036, 0.037, 0.034], [0.885, 0.04, 0.041, 0.04], [0.872, 0.027, 0.027, 0.027]]);
    const xBraccio = (y) => lato * (SPALLA_X + Math.sin(APRE) * (PH.spalla - y));
    const br = griglia(18, 12, (s, a) => {
      const y = 1.44 - s * 0.568, [, w, f, d] = BRAC(y);
      return new THREE.Vector3(xBraccio(y) + w * Math.sin(a), y, 0.004 + (Math.cos(a) >= 0 ? f : d) * Math.cos(a));
    }, {
      scalaU: 0.12,
      sposta: (p, n, s, a) => 0.004 * Math.sin(7 * a + p.y * 40) * liscio(1.25, 1.0, p.y) + 0.004 * gauss(((p.y - 0.895) / 0.008) ** 2),
    });
    const [b1, b2, m] = lato > 0 ? [OP.bracS, OP.avamS, OP.manoS] : [OP.bracD, OP.avamD, OP.manoD];
    R.add(br, {
      quad: Q.stoffa, colore: (p, n) => luce(n, veste),
      pesi: (p) => p.y > 1.3 ? sfuma(OP.petto, b1, p.y, 1.41, 1.33) : p.y > 0.95 ? sfuma(b1, b2, p.y, 1.15, 1.07) : sfuma(b2, m, p.y, 0.9, 0.86),
    });
    // 7. Mani: palmo verso la coscia, dita unite, pollice in avanti
    const MANO = tabella([[0.0, 0.026, 0.026], [0.12, 0.017, 0.036], [0.4, 0.016, 0.044], [0.62, 0.014, 0.04], [0.85, 0.012, 0.032], [1, 0.002, 0.004]]);
    const xm = xBraccio(0.87);
    const mano = griglia(10, 8, (s, a) => {
      const [, w, d] = MANO(s), y = 0.895 - s * 0.185;
      return new THREE.Vector3(xm + w * Math.sin(a) + lato * 0.004 * s, y, 0.006 + 0.008 * s + d * Math.cos(a));
    }, { scalaU: 0.08 });
    R.add(mano, { quad: Q.pelle, colore: (p, n) => luce(n, pelle), pesi: (p) => sfuma(b2, m, p.y, 0.9, 0.865) });
    const pollice = griglia(5, 6, (s, a) => {
      const r = 0.012 * (1 - 0.85 * s ** 2) + 0.0005, y = 0.86 - s * 0.06;
      return new THREE.Vector3(xm - lato * 0.004 + r * Math.sin(a), y, 0.034 + 0.006 * s + r * 0.8 * Math.cos(a));
    }, { scalaU: 0.08 });
    R.add(pollice, { quad: Q.pelle, colore: (p, n) => luce(n, pelle), pesi: [[m, 1]] });
  }
  const geo = R.geometria();
  // riquadro della pelle per collo e volto (dopo la raccolta: la prima parte è il busto)
  const qa = geo.attributes.aQuad;
  for (let k = 0; k < busto.P.length; k++) qa.array[k] = busto.quadDi(busto.P[k], busto.S[k][1]);
  return geo;
}

function ossaPopolano() {
  const B = OSSA_P.map((n) => { const b = new THREE.Bone(); b.name = n; return b; });
  const metti = (n, padre, x, y, z) => { B[OP[n]].position.set(x, y, z); if (padre) B[OP[padre]].add(B[OP[n]]); };
  const xb = (y) => SPALLA_X + Math.sin(APRE) * (PH.spalla - y);
  metti('radice', null, 0, 0, 0);
  metti('bacino', 'radice', 0, PH.anca, 0);
  metti('busto', 'bacino', 0, 1.12 - PH.anca, 0);
  metti('petto', 'busto', 0, 1.30 - 1.12, 0);
  metti('collo', 'petto', 0, PH.collo - 1.30, 0);
  metti('testa', 'collo', 0, 1.53 - PH.collo, 0.006);
  for (const [l, s] of [['S', 1], ['D', -1]]) {
    metti('brac' + l, 'petto', s * SPALLA_X, PH.spalla - 1.30, 0);
    metti('avam' + l, 'brac' + l, s * (xb(PH.gomito) - SPALLA_X), PH.gomito - PH.spalla, 0);
    metti('mano' + l, 'avam' + l, s * (xb(PH.polso) - xb(PH.gomito)), PH.polso - PH.gomito, 0);
    metti('coscia' + l, 'bacino', s * ANCA_X, 0, 0);
    metti('stinco' + l, 'coscia' + l, 0, PH.ginocchio - PH.anca, 0);
    metti('piede' + l, 'stinco' + l, 0, PH.caviglia - PH.ginocchio, 0);
  }
  return B;
}

/** Anca alla fase p della gamba (come lo shader di persone3d.js): angolo, piega del ginocchio in volo, peso a terra. */
function anca(p, zs) {
  let z, piega, terra;
  if (p < APPOGGIO) {
    z = zs * (1 - 2 * p / APPOGGIO); piega = 0; terra = Math.min(1, p * 10) * Math.min(1, (APPOGGIO - p) * 10);
  } else {
    const u = (p - APPOGGIO) / (1 - APPOGGIO);
    z = zs * (2 * u * u * (3 - 2 * u) - 1); piega = Math.sin(Math.PI * u); terra = 0;
  }
  return { a: Math.asin(clamp(-z / GAMBA, -0.9, 0.9)), piega, terra };
}

export { geometriaPopolano, geometriaCavallo };

/** Il popolano nuovo: { object, update(dt, { modo, velocita }) }, come le persone di persone3d.js. */
export function creaPopolano(colori) {
  const geo = geometriaPopolano(colori);
  const ossa = ossaPopolano();
  const object = new THREE.Group();
  object.name = 'esempio-popolano';
  const mesh = new THREE.SkinnedMesh(geo, materialeFigure());
  mesh.name = 'esempio-popolano-corpo';
  mesh.frustumCulled = false;
  object.add(ossa[0], mesh);
  object.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(ossa));
  const O = (n) => ossa[OP[n]];
  const dato = { fase: 0, amp: 0, t: 0 };
  return {
    object, mesh,
    update(dt, stato) {
      const cammina = stato.modo === 'cammina';
      const v = cammina ? Math.max(0.2, stato.velocita || 0) : 0;
      const voluta = cammina ? clamp(Math.sqrt(v / 1.25), 0.35, 1.15) : 0.055;
      dato.amp += (voluta - dato.amp) * Math.min(1, dt * 7);
      dato.fase += dt * (cammina ? (TAU * v) / (CICLO * Math.max(0.3, dato.amp)) : 0.9);
      if (dato.fase > TAU * 2) dato.fase -= TAU * 2;
      dato.t += dt;
      const zs = 0.5 * APPOGGIO * CICLO * dato.amp, p = dato.fase / TAU;
      const S = anca(((p % 1) + 1) % 1, zs), D = anca((((p + 0.5) % 1) + 1) % 1, zs);
      const ginocchio = (g) => (0.15 + 0.6 * dato.amp) * g.piega;
      for (const [l, g] of [['S', S], ['D', D]]) {
        const k = ginocchio(g);
        O('coscia' + l).rotation.x = g.a;
        O('stinco' + l).rotation.x = k;
        // il piede resta piatto a terra in appoggio; in volo la punta scende appena
        O('piede' + l).rotation.x = -(g.a + k) * (g.terra > 0 ? 1 : 0.6);
        O('brac' + l).rotation.x = -0.55 * g.a;
        O('brac' + l).rotation.z = (l === 'S' ? 1 : -1) * 0.02;
        O('avam' + l).rotation.x = -(0.12 + 0.25 * dato.amp * (0.5 + 0.5 * Math.sin(dato.fase + (l === 'S' ? 0 : Math.PI))));
      }
      // il corpo scende a gambe aperte (l'anca resta a una gamba di distanza dal piede a terra), il busto ruota un poco
      O('radice').position.y = -GAMBA * (1 - (S.terra * Math.cos(S.a) + D.terra * Math.cos(D.a)) / Math.max(1e-3, S.terra + D.terra));
      O('bacino').rotation.y = 0.07 * dato.amp * Math.sin(dato.fase);
      O('petto').rotation.y = -0.12 * dato.amp * Math.sin(dato.fase);
      O('petto').rotation.x = 0.03 * dato.amp + 0.006 * Math.sin(dato.t * 1.6);      // respiro e un poco avanti in marcia
      O('testa').rotation.y = 0.15 * Math.sin(dato.t * 0.31) * (1 - dato.amp);
      O('testa').rotation.x = 0.04 * Math.sin(dato.t * 0.23);
    },
  };
}

// ════════════════════════════════════════════ CAVALLO ════════════════════════════════════════════
// Le ossa sono gli snodi del cavallo del gioco (createCavallo): corpo, collo, testa, coda, e per ogni gamba la parte alta
// (dal gomito o dalla grassella) e la bassa (dal ginocchio o dal garretto). Le misure sono quelle di FORME_CAVALLO.
const F = FORME_CAVALLO;
const COLC = F.COL;
const OC = { corpo: 0, collo: 1, testa: 2, coda: 3 };   // gambe: alta 4 + 2i, bassa 5 + 2i (anteriori S, D, posteriori S, D)

// Tronco: [z, y del centro, mezza larghezza, sopra, sotto] dalla tabella del gioco, con le forme aggiunte qui.
const TRONCO_T = tabella(F.TRONCO.map((r) => [...r]));
/** Rilievi anatomici: [x, y, z, rx, ry, rz, ampiezza] (x > 0 a sinistra, ripetuti a destra un poco diversi). */
const RILIEVI = [
  [0.0, 1.43, 0.36, 0.035, 0.05, 0.12, 0.022],     // garrese
  [0.15, 1.30, 0.40, 0.05, 0.07, 0.05, 0.016],     // margine della scapola, in alto
  [0.17, 1.17, 0.48, 0.06, 0.09, 0.07, 0.022],     // spalla
  [0.175, 1.04, 0.57, 0.05, 0.07, 0.05, 0.02],     // punta della spalla
  [0.19, 0.98, 0.44, 0.05, 0.07, 0.07, 0.024],     // tricipite
  [0.06, 0.93, 0.70, 0.045, 0.08, 0.05, 0.02],     // pettorale
  [0.0, 0.95, 0.73, 0.012, 0.1, 0.04, -0.01],      // solco fra i pettorali
  [0.20, 0.92, 0.31, 0.04, 0.06, 0.04, -0.014],    // incavo dietro il gomito
  [0.205, 1.05, 0.05, 0.03, 0.12, 0.3, 0.004],     // costato
  [0.19, 1.18, -0.20, 0.06, 0.06, 0.07, -0.016],   // fossa del fianco
  [0.185, 1.31, -0.36, 0.035, 0.035, 0.04, 0.02],  // punta dell'anca
  [0.13, 1.33, -0.60, 0.08, 0.06, 0.12, 0.02],     // groppa
  [0.0, 1.39, -0.55, 0.018, 0.05, 0.2, -0.007],    // solco della groppa
  [0.17, 1.12, -0.62, 0.06, 0.09, 0.08, 0.022],    // coscia
  [0.12, 1.12, -0.86, 0.03, 0.1, 0.04, 0.012],     // punta della natica
  [0.10, 1.0, -0.82, 0.012, 0.12, 0.03, -0.008],   // solco dei muscoli dietro la coscia
  [0.17, 0.96, -0.40, 0.04, 0.05, 0.05, 0.016],    // grassella
  [0.0, 0.84, -0.05, 0.12, 0.04, 0.25, 0.01],      // ventre
];
function rilievi(p, lista, lati = [1, 0.85]) {
  let d = 0;
  for (const [rx, ry, rz, ax, ay, az, amp] of lista) {
    for (const [sx, k] of [[1, lati[0]], [-1, lati[1]]]) {
      if (rx === 0 && sx < 0) continue;
      const q = ((p.x - rx * sx) / ax) ** 2 + ((p.y - ry) / ay) ** 2 + ((p.z - rz) / az) ** 2;
      if (q < 9) d += amp * k * Math.exp(-q);
    }
  }
  return d;
}
/** Superficie del tronco alla z, all'angolo a (0 = fianco sinistro, π/2 = schiena, -π/2 = ventre). */
function superficieTronco(z, a) {
  const [, y, w, hs, hi] = TRONCO_T(z);
  const sa = Math.sin(a), ca = Math.cos(a);
  const groppa = liscio(-0.3, -0.6, z), botte = liscio(-0.45, -0.2, z) * liscio(0.45, 0.2, z);
  const e = sa > 0 ? 2.25 + 0.3 * groppa : 2.0;                               // schiena larga, ventre tondo
  const k = 0.09 * groppa - 0.06 * botte;                                     // dove sta la larghezza massima
  return new THREE.Vector3(w * se(ca, e) * (1 + k * sa), y + (sa > 0 ? hs : hi) * se(sa, e), z);
}
const Z_TRONCO = [-0.88, 0.77];

function geometriaCavallo() {
  const R = raccolta();
  const C = (h) => new THREE.Color(h);
  const mantello = C(COLC.mantello), nero = C(COLC.nero), zoccolo = C(COLC.zoccolo), muso = C(COLC.muso);
  const occhio = C(COLC.occhio), cuoio = C(COLC.cuoio), gualdrappa = C(COLC.gualdrappa), orlo = C(COLC.orlo), ferro = C(COLC.ferro);
  const _c = new THREE.Color();
  // Mantello: facce in basso più scure, la schiena appena più scura (come un baio vero), qualche macchia larga
  const pelo = (p, n, base) => {
    const f = (0.66 + 0.34 * (0.5 + 0.5 * n.y)) * (1 - 0.06 * liscio(1.25, 1.45, p.y))
      * (1 + 0.05 * Math.sin(p.x * 13 + p.z * 7) * Math.sin(p.y * 11 - p.z * 5));
    return _c.copy(base).multiplyScalar(f);
  };

  // 1. Tronco
  const polo = (s, q, c) => (s < 1e-6 || s > 1 - 1e-6 ? c : q);       // estremità chiuse in un punto
  const tronco = griglia(48, 36, (s, a) => {
    const z = Z_TRONCO[0] + s * (Z_TRONCO[1] - Z_TRONCO[0]);
    return polo(s, superficieTronco(z, a), new THREE.Vector3(0, TRONCO_T(z)[1], z));
  }, {
    scalaU: 0.3,
    sposta: (p) => {
      let d = rilievi(p, RILIEVI);
      if (p.z > -0.15 && p.z < 0.3 && p.y > 0.85 && p.y < 1.15 && Math.abs(p.x) > 0.15) d += 0.003 * Math.sin(p.z * 42) * Math.min(1, (0.3 - p.z) * 6, (p.z + 0.15) * 6);
      return d;
    },
  });
  R.add(tronco, { quad: Q.pelo, colore: (p, n) => pelo(p, n, mantello), pesi: [[OC.corpo, 1]] });

  // 2. Collo: dalla base dentro il garrese alla nuca, un poco dentro la testa (pesi sfumati: niente fessura alla nuca)
  const assiCollo = [[0.36, 1.12], [0.52, 1.24], [0.62, 1.33], [0.75, 1.45], [0.87, 1.59], [0.95, 1.71], [1.0, 1.79], [1.03, 1.83]];
  const curvaCollo = new THREE.CatmullRomCurve3(assiCollo.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const COLLO_T = tabella([[0, 0.17, 0.12, 0.2], [0.18, 0.15, 0.13, 0.205], [0.35, 0.128, 0.14, 0.18], [0.55, 0.103, 0.12, 0.145],
    [0.72, 0.088, 0.1, 0.12], [0.85, 0.086, 0.087, 0.115], [0.94, 0.084, 0.078, 0.11], [1, 0.05, 0.045, 0.06]]);   // [s, w, cresta, gola]
  const X = new THREE.Vector3(1, 0, 0);
  const sCollo = (() => {     // parametro della curva più vicino alla nuca
    let best = 0, dm = Infinity;
    for (let i = 0; i <= 200; i++) { const d = curvaCollo.getPoint(i / 200).distanceTo(F.PERNO_TESTA); if (d < dm) { dm = d; best = i / 200; } }
    return best;
  })();
  const collo = griglia(28, 24, (s, a) => {
    const c = curvaCollo.getPoint(s), t = curvaCollo.getTangent(s), alto = new THREE.Vector3().crossVectors(t, X).normalize();
    const [, w, hs, hi] = COLLO_T(s), sa = Math.sin(a), ca = Math.cos(a);
    const e = sa > 0 ? 2.3 : 2.0;
    return c.clone().addScaledVector(X, w * se(ca, e)).addScaledVector(alto, (sa > 0 ? hs : hi) * se(sa, e));
  }, {
    scalaU: 0.3,
    sposta: (p, n, s, a) => {
      const sa = Math.sin(a);
      return 0.012 * gauss(((s - 0.3) / 0.15) ** 2) * Math.max(0, Math.cos(a)) ** 2 * (sa < 0 ? 1 : 0.4)   // muscolo del collo
        - 0.006 * gauss(((sa + 0.45) / 0.18) ** 2) * liscio(0.15, 0.4, s) * liscio(0.95, 0.75, s)                 // solco della giugulare
        + 0.008 * gauss(((sa - 1) / 0.25) ** 2) * liscio(0.2, 0.5, s);                                          // cresta
    },
  });
  R.add(collo, {
    quad: Q.pelo, colore: (p, n) => pelo(p, n, mantello),
    pesi: (p, s) => s < sCollo - 0.1 ? sfuma(OC.corpo, OC.collo, s, 0.05, 0.22) : sfuma(OC.collo, OC.testa, s, sCollo - 0.07, sCollo + 0.02),
  });

  // 3. Testa: dalla nuca al muso lungo DIR_TESTA; fronte piatta, ganasce tonde, canna, narici, mento
  const TESTA_T = tabella(F.TESTA.map((r) => [...r]));
  const alto = new THREE.Vector3().crossVectors(F.DIR_TESTA, X).normalize();
  const puntoT = (t) => F.PERNO_TESTA.clone().addScaledVector(F.DIR_TESTA, t);
  const T0 = -0.11, T1 = 0.67;
  const testa = griglia(30, 26, (s, a) => {
    const t = T0 + s * (T1 - T0), [, w, hs, hi] = TESTA_T(t), sa = Math.sin(a), ca = Math.cos(a);
    const ganascia = gauss(((t - 0.1) / 0.09) ** 2) * Math.max(0, -sa);
    const e = sa > 0 ? 2.8 : 2.1;                       // fronte e canna piatte, ganasce tonde
    if (s < 1e-6 || s > 1 - 1e-6) return puntoT(t);
    return puntoT(t).addScaledVector(X, (w + 0.022 * ganascia) * se(ca, e)).addScaledVector(alto, (sa > 0 ? hs : hi) * se(sa, e));
  }, {
    scalaU: 0.25,
    sposta: (p, n, s, a) => {
      const t = T0 + s * (T1 - T0), sa = Math.sin(a), ca = Math.cos(a);
      const lato = (a0, ra) => { let x = a - a0; x = Math.atan2(Math.sin(x), Math.cos(x)); return (x / ra) ** 2; };
      let d = 0;
      for (const sg of [1, -1]) {
        const ao = sg > 0 ? 0.55 : Math.PI - 0.55;      // occhio: di lato, in alto
        d += 0.012 * gauss(lato(ao + 0.12 * sg, 0.22) + ((t - 0.13) / 0.035) ** 2);         // arcata sopra l'occhio
        d += 0.006 * gauss(lato(ao, 0.14) + ((t - 0.165) / 0.02) ** 2);                    // occhio
        d -= 0.007 * gauss(lato(ao - 0.05 * sg, 0.3) + ((t - 0.06) / 0.03) ** 2);           // fossa sopra l'occhio
        d += 0.006 * gauss(lato(sg > 0 ? 0.1 : Math.PI - 0.1, 0.12) + ((t - 0.3) / 0.08) ** 2);    // cresta facciale
        const an = sg > 0 ? 1.0 : Math.PI - 1.0;        // narici: davanti ai lati del muso
        d -= 0.014 * gauss(lato(an, 0.16) + ((t - 0.62) / 0.018) ** 2);
        d += 0.006 * gauss(lato(an + 0.15 * sg, 0.25) + ((t - 0.6) / 0.03) ** 2);           // ala della narice
      }
      d -= 0.004 * gauss(((sa + 0.05) / 0.12) ** 2 + ((t - 0.64) / 0.012) ** 2) * Math.abs(ca);   // linea della bocca
      d += 0.008 * gauss(((sa + 1) / 0.4) ** 2 + ((t - 0.6) / 0.025) ** 2);                       // mento
      return d;
    },
  });
  R.add(testa, {
    quad: Q.pelo,
    colore: (p, n, s, a) => {
      const t = T0 + s * (T1 - T0), lato = (a0, ra) => { let x = a - a0; x = Math.atan2(Math.sin(x), Math.cos(x)); return (x / ra) ** 2; };
      const c = pelo(p, n, mantello).lerp(muso, liscio(0.5, 0.6, t));
      for (const ao of [0.55, Math.PI - 0.55]) c.lerp(occhio, clamp(1.5 * gauss(lato(ao, 0.09) + ((t - 0.165) / 0.012) ** 2), 0, 1));
      for (const an of [1.0, Math.PI - 1.0]) c.lerp(occhio, clamp(1.4 * gauss(lato(an, 0.1) + ((t - 0.62) / 0.011) ** 2), 0, 0.9));
      return c;
    },
    pesi: [[OC.testa, 1]],
  });
  // Orecchie: foglie incavate davanti, ritte sulla nuca
  for (const sx of [-1, 1]) {
    const base = new THREE.Vector3(0.052 * sx, F.PERNO_TESTA.y + 0.05, F.PERNO_TESTA.z + 0.035);
    const dir = new THREE.Vector3(0.25 * sx, 1, sx > 0 ? 0.22 : -0.05).normalize();
    const lat = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 0, 1)).normalize();
    const av = new THREE.Vector3().crossVectors(lat, dir).normalize();
    const orecchio = griglia(8, 8, (s, a) => {
      const larg = 0.03 * Math.sin(Math.PI * Math.min(1, 0.15 + s * 0.9)) * (1 - 0.25 * s) + 0.0015;
      const ca = Math.cos(a), sa = Math.sin(a);
      const spess = 0.011 * (1 - s) + 0.002, conca = sa > 0 ? -0.6 * larg * (1 - ca * ca) : 0;     // incavo davanti
      return base.clone().addScaledVector(dir, s * 0.12).addScaledVector(lat, larg * ca).addScaledVector(av, sa * spess + conca * 0.5);
    }, { scalaU: 0.1 });
    R.add(orecchio, { quad: Q.pelo, colore: (p, n) => pelo(p, n, mantello).multiplyScalar(0.9), pesi: [[OC.testa, 1]] });
  }
  // Finimenti: frontale e capezzina attorno alla testa, guance lungo i lati
  for (const [t0, t1] of [[0.035, 0.06], [0.42, 0.445]]) {
    const fascia = griglia(1, 24, (s, a) => {
      const t = t0 + s * (t1 - t0), [, w, hs, hi] = TESTA_T(t), sa = Math.sin(a), ca = Math.cos(a), e = sa > 0 ? 2.8 : 2.1;
      const g = gauss(((t - 0.1) / 0.09) ** 2) * Math.max(0, -sa);
      return puntoT(t).addScaledVector(X, (w + 0.022 * g + 0.007) * se(ca, e)).addScaledVector(alto, ((sa > 0 ? hs : hi) + 0.007) * se(sa, e));
    }, { scalaU: 0.1 });
    R.add(fascia, { quad: Q.pelle, colore: (p, n) => _c.copy(cuoio).multiplyScalar(0.8 + 0.2 * n.y), pesi: [[OC.testa, 1]] });
  }
  for (const sx of [-1, 1]) {
    const guancia = griglia(6, 4, (s, a) => {
      const t = 0.05 + s * 0.38, [, w] = TESTA_T(t);
      const g = gauss(((t - 0.1) / 0.09) ** 2) * 0.5;
      const c = puntoT(t).addScaledVector(X, sx * (w + 0.022 * g * 0.3 + 0.006)).addScaledVector(alto, -0.01 - 0.03 * s);
      return c.addScaledVector(X, sx * 0.004 * Math.cos(a)).addScaledVector(F.DIR_TESTA.clone().cross(X).normalize(), 0.009 * Math.sin(a));
    }, { scalaU: 0.1 });
    R.add(guancia, { quad: Q.pelle, colore: cuoio, pesi: [[OC.testa, 1]] });
    // anello del morso
    const anello = griglia(8, 4, (s, a) => {
      const q = puntoT(0.53).addScaledVector(alto, -0.035), u = s * TAU;
      const c = q.clone().addScaledVector(F.DIR_TESTA, 0.022 * Math.cos(u)).addScaledVector(alto, 0.022 * Math.sin(u));
      const [, w] = TESTA_T(0.53);
      return c.addScaledVector(X, sx * (w + 0.01) + 0.004 * Math.cos(a) * sx).addScaledVector(F.DIR_TESTA, 0.004 * Math.sin(a));
    }, { scalaU: 0.1 });
    R.add(anello, { quad: Q.pelle, colore: ferro, pesi: [[OC.testa, 1]] });
  }

  // 4. Criniera: crini dalla cresta, ricadenti a destra, a ciocche
  const criniera = griglia(24, 8, (s, a) => {
    const sc = 0.08 + s * (sCollo - 0.06);
    const c = curvaCollo.getPoint(sc), t = curvaCollo.getTangent(sc), up = new THREE.Vector3().crossVectors(t, X).normalize();
    const [, , hs] = COLLO_T(sc);
    const radice = c.clone().addScaledVector(up, hs * 0.97);
    const ciocca = 1 + 0.35 * Math.sin(s * 37) * Math.sin(s * 13 + 1);
    const fine = 1 - liscio(0.9, 1, s);
    const cade = (0.09 + 0.03 * Math.sin(s * 3)) * ciocca * (s < 0.08 ? s / 0.08 : 1) * fine;
    const ca = Math.cos(a), sa = Math.sin(a);
    // sezione: dalla radice cade sul lato destro (-X) seguendo il collo, spessa ~2 cm
    const u = 0.5 + 0.5 * ca;                                   // 0 radice → 1 punta
    return radice.clone().addScaledVector(up, 0.012 - u * cade * 0.55).addScaledVector(X, -0.012 - u * 0.06 * (0.6 + 0.4 * ciocca) + 0.012 * sa * (1 - 0.6 * u) * fine);
  }, { scalaU: 0.15, giri: 1 });
  R.add(criniera, { quad: Q.capelli, colore: (p, n) => _c.copy(nero).multiplyScalar(0.8 + 0.4 * (0.5 + 0.5 * n.y)),
    pesi: (p, s) => sfuma(OC.corpo, OC.collo, s, 0.0, 0.15) });
  // ciuffo sulla fronte
  const ciuffo = griglia(6, 8, (s, a) => {
    const q = puntoT(-0.06 + s * 0.16).addScaledVector(alto, 0.075 + 0.02 * (1 - s));
    const fine = 1 - liscio(0.75, 1, s);
    return q.addScaledVector(X, 0.04 * (1 - 0.5 * s) * fine * Math.cos(a)).addScaledVector(alto, 0.012 * Math.sin(a) * (1 - s * 0.7) * fine);
  }, { scalaU: 0.1 });
  R.add(ciuffo, { quad: Q.capelli, colore: nero, pesi: [[OC.testa, 1]] });

  // 5. Coda: attaccatura col pelo del mantello, poi crini che si aprono e si assottigliano
  const assiCoda = F.CODA.map(([z, y], i) => new THREE.Vector3(0.025 * Math.sin(i * 0.9) + 0.01 * i, y, z));
  assiCoda.unshift(new THREE.Vector3(0, 1.36, -0.72));
  const curvaCoda = new THREE.CatmullRomCurve3(assiCoda, false, 'centripetal');
  const coda = griglia(22, 10, (s, a) => {
    const c = curvaCoda.getPoint(s), t = curvaCoda.getTangent(s), up = new THREE.Vector3().crossVectors(t, X).normalize();
    const r = s < 0.18 ? 0.05 + 0.02 * s : (0.055 + 0.06 * Math.sin(Math.PI * clamp((s - 0.15) / 0.85, 0, 1)) ** 0.7) * (1 - liscio(0.85, 1, s));
    const fiocco = 1 + 0.12 * Math.sin(a * 5 + s * 20) * liscio(0.2, 0.5, s);
    return c.addScaledVector(X, r * 0.8 * Math.cos(a) * fiocco).addScaledVector(up, r * Math.sin(a) * fiocco);
  }, { scalaU: 0.15 });
  R.add(coda, {
    quad: Q.capelli, colore: (p, n, s) => (s < 0.14 ? pelo(p, n, mantello) : _c.copy(nero).multiplyScalar(0.8 + 0.4 * (0.5 + 0.5 * n.y))),
    pesi: (p, s) => sfuma(OC.corpo, OC.coda, s, 0.02, 0.1),
  });

  // 6. Gambe: una superficie dal dentro del corpo allo zoccolo, piegata al ginocchio (o garretto) dai pesi
  const gambe = [[F.ANTERIORE, false, 1], [F.ANTERIORE, false, -1], [F.POSTERIORE, true, 1], [F.POSTERIORE, true, -1]];
  gambe.forEach(([G, post, lato], i) => {
    const ginocchio = G.y - G.L1;
    // [y relativa, dz, w, davanti, dietro]: sopra dal perno, sotto dal ginocchio (o garretto)
    const alta = post
      ? [[0.24, 0, 0.12, 0.14, 0.15], [0.08, 0, 0.12, 0.14, 0.18], [-0.06, 0, 0.112, 0.115, 0.17], [-0.18, 0, 0.09, 0.085, 0.13],
        [-0.30, 0, 0.066, 0.058, 0.09], [-0.40, 0, 0.054, 0.05, 0.07]]
      : [[0.18, 0, 0.11, 0.13, 0.12], [0.03, 0, 0.105, 0.125, 0.115], [-0.08, 0, 0.096, 0.118, 0.1], [-0.2, 0, 0.076, 0.086, 0.07],
        [-0.32, 0, 0.056, 0.056, 0.05], [-0.40, 0, 0.05, 0.05, 0.045]];
    const sotto = [
      ...(post ? [[0.05, 0, 0.052, 0.05, 0.07], [0.0, 0, 0.055, 0.05, 0.1], [-0.05, 0, 0.048, 0.046, 0.062]]
        : [[0.03, 0, 0.05, 0.05, 0.045], [0.0, 0, 0.056, 0.054, 0.05], [-0.04, 0, 0.047, 0.044, 0.048]]),
      [-0.11, 0, 0.034, 0.03, 0.05], [-0.22, 0, 0.033, 0.03, 0.052], [-0.30, 0.004, 0.037, 0.035, 0.054],
      [-0.345, 0.012, 0.046, 0.045, 0.06], [-0.385, 0.022, 0.036, 0.036, 0.037], [-0.425, 0.032, 0.041, 0.041, 0.041],
      [-0.45, 0.036, 0.043, 0.043, 0.043],
    ];
    const righe = [...alta.map(([dy, ...r]) => [G.y + dy, ...r]), ...sotto.map(([dy, ...r]) => [ginocchio + dy, ...r])].reverse();
    const T = tabella(righe);
    const y0 = righe[righe.length - 1][0], y1 = righe[0][0];
    const gamba = griglia(36, 16, (s, a) => {
      const y = y0 + (y1 - y0) * s, [, dz, w, f, d] = T(y), ca = Math.cos(a), sa = Math.sin(a);
      const osso = y < ginocchio + 0.05 ? 2.4 : 2.0;            // stinco e nodello più squadrati
      return new THREE.Vector3(G.x * lato + w * se(sa, osso), y, G.z + dz + (ca >= 0 ? f : d) * se(ca, osso));
    }, {
      scalaU: 0.25,
      sposta: (p, n, s, a) => {
        const ca = Math.cos(a), sa = Math.sin(a) * lato;     // sa > 0: fuori
        let d = 0;
        if (!post) d += 0.012 * gauss(((p.y - (G.y - 0.12)) / 0.07) ** 2) * Math.max(0, ca) * (0.6 + 0.4 * sa);   // muscoli dell'avambraccio
        else d += 0.014 * gauss(((p.y - (G.y - 0.1)) / 0.08) ** 2) * (0.5 + 0.5 * sa);                          // gamba (tibia)
        d += 0.004 * gauss(((p.y - ginocchio) / 0.02) ** 2) * Math.max(0, ca);                                    // ginocchio, garretto
        d += 0.004 * gauss(((p.y - (ginocchio - 0.2)) / 0.1) ** 2) * Math.max(0, -ca);                            // tendine
        return d;
      },
    });
    const ia = 4 + 2 * i, ib = 5 + 2 * i;
    R.add(gamba, {
      quad: Q.pelo,
      colore: (p, n) => {
        const c = pelo(p, n, mantello).lerp(nero, liscio(ginocchio + 0.08, ginocchio - 0.06, p.y));
        return c.lerp(zoccolo, liscio(ginocchio - 0.41, ginocchio - 0.43, p.y));
      },
      pesi: (p) => p.y > G.y - 0.1 ? sfuma(OC.corpo, ia, p.y, G.y + 0.07, G.y - 0.06) : sfuma(ia, ib, p.y, ginocchio + 0.04, ginocchio - 0.04),
    });
    // Zoccolo: parete che si allarga verso terra, più bassa dietro
    const zz = griglia(6, 14, (s, a) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      const top = ginocchio - 0.425 - 0.02 * (1 - ca) / 2, fondo = ginocchio - G.L2 + 0.002;
      const y = s < 0.88 ? top + (fondo - top) * (s / 0.88) : fondo;
      const r = s < 0.88 ? 0.044 + 0.022 * (s / 0.88) : 0.066 * (1 - (s - 0.88) / 0.12);
      return new THREE.Vector3(G.x * lato + r * sa * 0.92, y, G.z + 0.04 + 0.012 * (s < 0.88 ? s : 0.88) + r * ca);
    }, { scalaU: 0.1 });
    R.add(zz, { quad: Q.pelle, colore: (p, n) => _c.copy(zoccolo).multiplyScalar(0.8 + 0.2 * n.y), pesi: [[ib, 1]] });
  });

  // 7. Gualdrappa, sella, sottopancia (sul tronco, appena sopra la superficie)
  const sopraTronco = (z, a, off) => {
    const q = superficieTronco(z, a), [, y] = TRONCO_T(z);
    q.addScaledVector(q.clone().sub(new THREE.Vector3(0, y, z)).setZ(0).normalize(), off + rilievi(q, RILIEVI));
    return q;
  };
  const panno = griglia(12, 24, (s, a) => {
    // giro chiuso: metà di sopra (fuori) e ritorno di sotto (dentro, 6 mm): un lembo con spessore
    const z = -0.28 + s * 0.62, u = a / TAU, fuori = u < 0.5, k = fuori ? u * 2 : (1 - u) * 2;
    const ang = Math.PI / 2 + 1.25 * (k * 2 - 1);
    return sopraTronco(z, ang, 0.009 + (fuori ? 0.007 * Math.min(1, s * 30, (1 - s) * 30) : 0));
  }, { scalaU: 0.15, giri: 2 });
  R.add(panno, {
    quad: Q.stoffa,
    colore: (p, n, s, a) => {
      const u = a / TAU, k = u < 0.5 ? u * 2 : (1 - u) * 2, bordo = Math.min(k, 1 - k, s, 1 - s);
      return _c.copy(bordo < 0.05 ? orlo : gualdrappa).multiplyScalar(0.75 + 0.25 * (0.5 + 0.5 * n.y));
    },
    pesi: [[OC.corpo, 1]],
  });
  const seggio = griglia(10, 16, (s, a) => {
    const z = -0.2 + s * 0.5, ang = Math.PI / 2 + 0.95 * Math.cos(a);
    const alza = 0.03 * Math.sin(a) ** 2 + 0.05 * liscio(0.75, 1, s) + 0.035 * liscio(0.25, 0, s);
    return sopraTronco(z, ang, 0.026 + alza * Math.max(0, Math.sin(a)) * Math.min(1, s * 20, (1 - s) * 20));
  }, { scalaU: 0.12 });
  R.add(seggio, { quad: Q.pelle, colore: (p, n) => _c.copy(cuoio).multiplyScalar(0.75 + 0.3 * (0.5 + 0.5 * n.y)), pesi: [[OC.corpo, 1]] });
  const cinghia = griglia(2, 32, (s, a) => sopraTronco(0.24 + s * 0.06, a, 0.012), { scalaU: 0.1 });
  R.add(cinghia, { quad: Q.pelle, colore: cuoio, pesi: [[OC.corpo, 1]] });
  for (const sx of [-1, 1]) {
    const xs = superficieTronco(0.08, sx > 0 ? 0.2 : Math.PI - 0.2).x + 0.02 * sx;
    const staffile = griglia(4, 4, (s, a) => new THREE.Vector3(xs + 0.006 * Math.cos(a) * sx, 1.36 - s * 0.38, 0.08 + 0.018 * Math.sin(a)), { scalaU: 0.1 });
    R.add(staffile, { quad: Q.pelle, colore: cuoio, pesi: [[OC.corpo, 1]] });
    const staffa = griglia(10, 4, (s, a) => {
      const u = s * TAU;
      return new THREE.Vector3(xs + 0.012 * sx + 0.008 * Math.cos(a), 0.95 + 0.06 * Math.cos(u), 0.08 + 0.055 * Math.sin(u) + 0.008 * Math.sin(a));
    }, { scalaU: 0.1 });
    R.add(staffa, { quad: Q.pelle, colore: ferro, pesi: [[OC.corpo, 1]] });
  }
  return R.geometria();
}

/** Il cavallo nuovo: il cavallo del gioco (createCavallo) con il corpo nuovo legato ai suoi snodi; i pezzi vecchi spariscono. */
export function creaCavalloNuovo(terreno) {
  const cav = createCavallo(terreno, []);
  const nomi = ['cavallo-corpo', 'cavallo-collo', 'cavallo-testa', 'cavallo-coda'];
  const ossa = nomi.map((n) => cav.object.getObjectByName(n).parent);
  const gambe = [];
  cav.object.traverse((o) => { if (o.name === 'cavallo-gamba') gambe.push(o); });
  // le gambe: [alta, bassa] in ordine di costruzione (anteriore S, D, posteriore S, D); la bassa sta dentro l'alta
  const alte = gambe.filter((m) => m.parent.parent === ossa[0]).map((m) => m.parent);
  for (const a of alte) ossa.push(a, a.children.find((c) => c.isGroup));
  const geo = geometriaCavallo();
  cav.object.updateMatrixWorld(true);
  const mesh = new THREE.SkinnedMesh(geo, materialeFigure());
  mesh.name = 'esempio-cavallo-corpo';
  mesh.frustumCulled = false;
  cav.object.add(mesh);
  cav.object.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(ossa), new THREE.Matrix4());
  for (const n of nomi) cav.object.getObjectByName(n).visible = false;
  for (const g of gambe) g.visible = false;
  cav.esempio = mesh;
  return cav;
}

// ════════════════════════════════════════════ LA SCENA DEGLI ESEMPI ════════════════════════════════════════════
const COLORI_POPOLANO = { veste: '#6b5034', calze: '#4b4034', pelle: '#c49a7a', capelli: '#4a3222', cuoio: '#4a3020' };

/**
 * Davanti al cavaliere: a sinistra i vecchi, a destra i nuovi. In prima fila fermi (popolani girati verso il cavaliere,
 * cavalli di fianco), più in là in movimento (i popolani camminano in tondo, i cavalli girano al passo).
 * @returns {{ update(dt), conta(): object }}
 */
export function creaEsempiFigure(scene, terreno, cavaliere) {
  const d = cavaliere.direzione, sd = Math.sin(d), cd = Math.cos(d);
  // (lx a sinistra del cavaliere, lz avanti) → mondo; il cavaliere guarda lungo (sin d, cos d)
  const mondo = (lx, lz) => ({ x: cavaliere.x + lz * sd + lx * cd, z: cavaliere.z + lz * cd - lx * sd });
  const radice = new THREE.Group();
  radice.name = 'esempi-figure';
  scene.add(radice);
  const vecchie = creaPersone();
  const figure = [];
  const metti = (o, lx, lz, dir) => { const p = mondo(lx, lz); o.position.set(p.x, terreno.getHeight(p.x, p.z), p.z); o.rotation.y = dir; return p; };
  // popolani fermi: vecchio a sinistra, nuovo a destra, girati verso il cavaliere
  const v1 = vecchie.creaPersona({ ruolo: 'popolano', colori: { veste: COLORI_POPOLANO.veste, pelle: COLORI_POPOLANO.pelle }, seme: 11 });
  const n1 = creaPopolano(COLORI_POPOLANO);
  metti(v1.object, 1.0, 5, d + Math.PI); metti(n1.object, -0.2, 5, d + Math.PI);
  // popolani che camminano in tondo (raggio 2,2 m), uno accanto all'altro
  const v2 = vecchie.creaPersona({ ruolo: 'popolano', colori: { veste: COLORI_POPOLANO.veste, pelle: COLORI_POPOLANO.pelle }, seme: 11 });
  const n2 = creaPopolano(COLORI_POPOLANO);
  radice.add(v1.object, n1.object, v2.object, n2.object);
  const tondi = [{ fig: v2, lx: 2.6, r: 2.2 }, { fig: n2, lx: -2.6, r: 2.2 }].map((q) => ({ ...q, ang: 0, c: mondo(q.lx, 12) }));
  const gruppoVecchie = vecchie.finisci();
  radice.add(gruppoVecchie);
  // cavalli fermi di fianco (in fila a 8 m) e cavalli al passo in tondo (raggio ~9 m, da 30 m), vecchio a sinistra e nuovo a destra
  const cv1 = createCavallo(terreno, []), cn1 = creaCavalloNuovo(terreno);
  const cv2 = createCavallo(terreno, []), cn2 = creaCavalloNuovo(terreno);
  for (const c of [cv1, cn1, cv2, cn2]) radice.add(c.object);
  const p1 = mondo(2.2, 8.5), p2 = mondo(-1.8, 8.5);
  cv1.posiziona(p1.x, p1.z, d + Math.PI / 2); cn1.posiziona(p2.x, p2.z, d + Math.PI / 2);
  const p3 = mondo(9.5, 30), p4 = mondo(-9.5, 30);
  cv2.posiziona(p3.x, p3.z, d + Math.PI / 2); cn2.posiziona(p4.x, p4.z, d + Math.PI / 2);
  const guida = { avanti: 1, camminata: true, corsa: false, gira: 0.2, giroMouse: 0, senzaGaloppo: true };
  figure.push(v1, n1, v2, n2);

  function conta() {
    const tri = (o) => { let t = 0, c = 0; o.traverse((m) => { if (m.isMesh && m.visible) { const g = m.geometry; const k = (g.index ? g.index.count : g.attributes.position.count) / 3; const gr = Array.isArray(m.material) ? Math.max(1, g.groups.length) : 1; t += k; c += gr; } }); return { triangoli: Math.round(t), chiamate: c }; };
    const pv = gruppoVecchie.children[0];
    const triP = (pv.geometry.index ? pv.geometry.index.count : pv.geometry.attributes.position.count) / 3;
    return {
      popolanoVecchio: { triangoli: triP, chiamate: 'una per tutte le persone del blocco (istanze)' },
      popolanoNuovo: tri(n1.object),
      cavalloVecchio: tri(cv1.object),
      cavalloNuovo: tri(cn1.object),
    };
  }
  return {
    radice, conta,
    update(dt) {
      v1.update(dt, { modo: 'fermo', velocita: 0 }); n1.update(dt, { modo: 'fermo', velocita: 0 });
      for (const q of tondi) {
        const v = 1.2;
        q.ang += (v / q.r) * dt;
        const x = q.c.x + q.r * Math.sin(q.ang), z = q.c.z + q.r * Math.cos(q.ang);
        q.fig.object.position.set(x, terreno.getHeight(x, z), z);
        q.fig.object.rotation.y = q.ang + Math.PI / 2;
        q.fig.update(dt, { modo: 'cammina', velocita: v });
      }
      cv1.update(dt, null, null); cn1.update(dt, null, null);
      cv2.update(dt, null, guida); cn2.update(dt, null, guida);
    },
  };
}
