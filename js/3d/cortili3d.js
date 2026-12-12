// Knight Dawn — cortili dei villaggi (richiesta dell'utente, 12/12/2026: villaggi più rustici).
// Attorno alle case: cataste, botti, sacchi, ceppo con l'ascia, panche, carretto, pagliaio, tettoia degli attrezzi,
// pollaio, letamaio, abbeveratoio, panni stesi; erba alta e ortiche lungo i muri e nei cantoni. Tutto dentro il kit degli
// edifici del villaggio (edifici3d.js: kit.aggiungi e i pezzi che ha già), quindi fuso nelle sue mesh per materiale:
// nessuna chiamata di disegno in più (una sola se il villaggio non aveva già la stoffa). Gli animali (galline, maiale,
// capre, cane) sono istanze, una mesh per specie e per villaggio (≤ 4 chiamate), visibili entro VISTA m, con un
// movimento minimo nello shader (uTempo, aggiornato da aggiornaCortili nel loop di main.js).
// I punti dove mettere le cose (`posti`) li darà villaggio3d.js con i cortili (sessione EDIFICI); finché non ci sono
// si ricavano qui dai lotti delle case (postiDaiLotti).

import * as THREE from 'three';
import { prisma } from './rocca3d.js';

/** Parametri ([Ipotesi] da tarare guardando). */
export const CORTILI = {
  vista: 150,                                   // m: oltre, gli animali non si disegnano
  muro: { passo: 2.6, scosta: [0.5, 0.9] },     // punti lungo retro e fianchi delle case
  // Probabilità per punto lungo il muro e per cortile (somma ≤ 1: il resto vuoto).
  sulMuro: { catasta: 0.1, botte: 0.06, sacchi: 0.06, ceppo: 0.05, panca: 0.04, panni: 0.04 },
  nelCortile: { carretto: 0.22, pagliaio: 0.1, tettoia: 0.1, pollaio: 0.3, letamaio: 0.14, abbeveratoio: 0.08 },
  erba: { muro: 0.55, cantone: 0.9 },           // ciuffi d'erba alta o ortiche
  animali: { galline: [3, 7], maiale: 0.35, capre: 0.3, cane: 0.3 },
};

// ─── Movimento degli animali: un'uniforme del tempo per tutti ───
const uTempo = { value: 0 };
const gruppi = new Set();                        // { object, x, z } per la distanza di vista
/** Dal loop di main.js: tempo (s) e camera (per mostrare gli animali solo entro CORTILI.vista m). */
export function aggiornaCortili(t, camera = null) {
  uTempo.value = t;
  if (!camera) return;
  const V2 = CORTILI.vista * CORTILI.vista;
  for (const g of gruppi) {
    if (!g.object.parent) { gruppi.delete(g); continue; }
    const dx = camera.position.x - g.x, dz = camera.position.z - g.z;
    g.object.visible = dx * dx + dz * dz < V2;
  }
}

/**
 * Punti dei cortili ricavati dai lotti (provvisorio, finché villaggio3d.js non li dà): lungo retro e fianchi di ogni
 * casa ('muro', normale verso fuori), agli angoli del retro ('cantone') e nell'aia dietro le case rurali ('cortile').
 * Coordinate locali del kit; `casa` = indice del lotto.
 */
export function postiDaiLotti(lotti, rurali, rnd) {
  const M = CORTILI.muro, posti = [];
  lotti.forEach((L, casa) => {
    // Retro (normale −f, lungo s) e fianchi (normale ±s, lungo f): la facciata con la porta resta libera.
    const lati = [[[-L.f[0], -L.f[1]], L.s, L.a, L.b], [L.s, L.f, L.b, L.a], [[-L.s[0], -L.s[1]], L.f, L.b, L.a]];
    for (const [n, t, lungo, dist] of lati) {
      const k = Math.max(1, Math.floor((2 * lungo) / M.passo));
      for (let i = 0; i < k; i++) {
        const x = -lungo + (i + 0.5) * (2 * lungo / k), d = dist + M.scosta[0] + rnd() * (M.scosta[1] - M.scosta[0]);
        posti.push({ u: L.c[0] + n[0] * d + t[0] * x, v: L.c[1] + n[1] * d + t[1] * x, fu: n[0], fv: n[1], tipo: 'muro', spazio: 1, casa });
      }
    }
    for (const i of [-1, 1]) {                       // cantoni del retro
      const d = L.b + 0.5, l = L.a + 0.5;
      posti.push({ u: L.c[0] - L.f[0] * d + L.s[0] * l * i, v: L.c[1] - L.f[1] * d + L.s[1] * l * i, fu: -L.f[0], fv: -L.f[1],
        tipo: 'cantone', spazio: 1, casa });
    }
  });
  for (const L of rurali) {                            // aia dietro le case rurali
    const casa = lotti.indexOf(L);
    for (const lat of [-0.55, 0.55]) {
      const d = L.b + 3 + rnd() * 1.5, t = lat * L.a;
      posti.push({ u: L.c[0] - L.f[0] * d + L.s[0] * t, v: L.c[1] - L.f[1] * d + L.s[1] * t, fu: -L.f[0], fv: -L.f[1],
        tipo: 'cortile', spazio: 3, casa });
    }
  }
  return posti;
}

/**
 * Punti dentro i cortili recintati (villaggio3d.js, cortili di EDIFICI): { c, s, f, a, b, varco, casa } in locale, a, b
 * già 0,4 m dentro il recinto; lati 0 −b, 1 +a, 2 +b, 3 −a; `varco` = lato aperto. Lungo i lati chiusi 'muro' (normale
 * verso dentro), i 4 'cantone', e il mezzo 'cortile' (uno o due, se il cortile è lungo).
 */
export function postiDaiCortili(cortili, rnd) {
  const M = CORTILI.muro, posti = [];
  for (const K of cortili) {
    const { c, s, f, a, b, casa } = K;
    const lati = [[[f[0], f[1]], s, a, -b], [[-s[0], -s[1]], f, b, a], [[-f[0], -f[1]], s, a, b], [[s[0], s[1]], f, b, -a]];
    lati.forEach(([n, t, lungo, d], i) => {
      if (i === K.varco) return;
      const base = [c[0] + (i % 2 ? s[0] : f[0]) * d, c[1] + (i % 2 ? s[1] : f[1]) * d];
      const k = Math.max(1, Math.floor((2 * lungo - 1) / M.passo));
      for (let j = 0; j < k; j++) {
        const x = -lungo + 0.5 + (j + 0.5) * ((2 * lungo - 1) / k), dd = 0.3 + rnd() * 0.2;
        posti.push({ u: base[0] + t[0] * x + n[0] * dd, v: base[1] + t[1] * x + n[1] * dd, fu: n[0], fv: n[1], tipo: 'muro', spazio: 0.8, casa });
      }
    });
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const u = c[0] + s[0] * (a - 0.5) * i + f[0] * (b - 0.5) * j, v = c[1] + s[1] * (a - 0.5) * i + f[1] * (b - 0.5) * j;
      const l = Math.hypot(c[0] - u, c[1] - v) || 1;
      posti.push({ u, v, fu: (c[0] - u) / l, fv: (c[1] - v) / l, tipo: 'cantone', spazio: 0.9, casa });
    }
    const lungo = a > b ? s : f, L = Math.max(a, b);
    const n = L > 3.5 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : (i ? 1 : -1) * L * 0.45;
      posti.push({ u: c[0] + lungo[0] * x, v: c[1] + lungo[1] * x, fu: f[0], fv: f[1], tipo: 'cortile', spazio: Math.min(a, b) - 0.6, casa, recintato: true });
    }
  }
  return posti;
}

/**
 * Arreda il villaggio. `kit`: il kit degli edifici (prima di chiudi). `o`: { posti?, lotti, rurali, libero(u, v) → m
 * dall'ingombro più vicino (case, aie, vie, piazza), quota(u, v), ox, oz (centro nel blocco), ovile }. Restituisce
 * { animali: THREE.Object3D | null, conta }.
 */
export function arredaVillaggio(kit, o) {
  const rnd = kit.rnd, { quota } = o;
  // Punti: dai cortili recintati dove ci sono, per le altre case da retro e fianchi.
  const conCortile = new Set((o.cortili ?? []).map((K) => K.casa));
  const posti = o.posti ?? [...postiDaiCortili(o.cortili ?? [], rnd),
    ...postiDaiLotti(o.lotti, o.rurali ?? [], rnd).filter((p) => !conCortile.has(p.casa))];
  const presi = [];                                 // { u, v, r } già occupati da qui
  // Davanti alle porte niente (segnalato da tools/verifica_edifici.js --paesi: porte murate da sacchi, ceppi, letamai):
  // segmento dalla porta a 2,8 m davanti, nella sua direzione (piante del kit: porta e fp), e il varco dei cortili;
  // libero per 1,5 m più l'oggetto (richiesta del cardine: almeno 1,5 m).
  const porte = (kit.piante ?? []).filter((p) => p.porta && (p.fp || p.f)).map((p) => {
    const n = p.fp ?? p.f, l = Math.hypot(n[0], n[1]) || 1;
    return { a: p.porta, b: [p.porta[0] + n[0] / l * 2.8, p.porta[1] + n[1] / l * 2.8] };
  });
  // Varchi dei cortili recintati: il centro del lato aperto, da 1,5 m fuori a 1,5 m dentro.
  for (const K of o.cortili ?? []) {
    const n = [[K.f[0], K.f[1], -K.b], [-K.s[0], -K.s[1], K.a], [-K.f[0], -K.f[1], K.b], [K.s[0], K.s[1], -K.a]][K.varco];
    if (!n) continue;
    const ax = K.varco % 2 ? K.s : K.f, c = [K.c[0] + ax[0] * n[2], K.c[1] + ax[1] * n[2]];
    porte.push({ a: [c[0] - n[0] * 1.5, c[1] - n[1] * 1.5], b: [c[0] + n[0] * 1.5, c[1] + n[1] * 1.5] });
  }
  const daPorta = (u, v) => {
    let m = Infinity;
    for (const { a, b } of porte) {
      const du = b[0] - a[0], dv = b[1] - a[1], l2 = du * du + dv * dv || 1;
      const t = Math.max(0, Math.min(1, ((u - a[0]) * du + (v - a[1]) * dv) / l2));
      m = Math.min(m, Math.hypot(u - a[0] - du * t, v - a[1] - dv * t));
    }
    return m;
  };
  // Contro il muro basta non toccare altro (la casa è dietro); nel cortile serve lo spazio dell'oggetto.
  const liberoQui = (u, v, r, muro = false) => o.libero(u, v) >= (muro ? 0.35 : r * 0.6) && daPorta(u, v) >= 1.5 + r
    && presi.every((p) => Math.hypot(p.u - u, p.v - v) >= p.r + r);
  const prendi = (u, v, r) => presi.push({ u, v, r });
  const conta = {};
  const segna = (k) => { conta[k] = (conta[k] || 0) + 1; };
  const scegli = (tab) => {
    let x = rnd();
    for (const [k, p] of Object.entries(tab)) { if (x < p) return k; x -= p; }
    return null;
  };
  const cortiliFatti = new Map();                   // casa → { pollaio, u, v } (un pollaio a cortile)
  const animaliQui = [];

  for (const P of posti) {
    const { u, v, fu, fv } = P;
    // Erba alta o ortiche al piede del muro e nei cantoni (anche sotto gli oggetti: si vede attorno).
    if (P.tipo !== 'cortile' && rnd() < CORTILI.erba[P.tipo === 'cantone' ? 'cantone' : 'muro'] && o.libero(u, v) >= 0.2 && daPorta(u, v) >= 1) {
      const ortiche = rnd() < 0.35;
      ciuffi(kit, u - fu * 0.25, v - fv * 0.25, quota(u, v), rnd, ortiche);
      segna(ortiche ? 'ortiche' : 'erba');
    }
    if (P.tipo === 'muro' || P.tipo === 'cantone') {
      const k = scegli(CORTILI.sulMuro);
      if (!k) continue;
      const r = k === 'panni' ? 2.2 : k === 'catasta' ? 1.4 : 0.8;
      const cu = u + fu * 0.2, cv = v + fv * 0.2;
      if (!liberoQui(cu, cv, r, true)) continue;
      const h = quota(cu, cv);
      if (k === 'catasta') kit.catasta(cu, cv, fu, fv, 0.8, h);
      else if (k === 'botte') kit.botte(cu, cv, h);
      else if (k === 'panca') kit.panca(cu, cv, fu, fv, false, h);
      else if (k === 'sacchi') sacchi(kit, cu, cv, h, rnd);
      else if (k === 'ceppo') ceppo(kit, cu, cv, h, fu, fv, rnd);
      else if (k === 'panni') panni(kit, cu + fu * 1.0, cv + fv * 1.0, -fv, fu, quota, rnd);
      prendi(cu, cv, r);
      segna(k);
      continue;
    }
    // Cortile: al più un pollaio per casa; attorno le galline.
    const fatto = cortiliFatti.get(P.casa) || {};
    let k = scegli(CORTILI.nelCortile);
    if (k === 'pollaio' && fatto.pollaio) k = 'letamaio';
    // Tettoie e pagliai restano fuori dai cortili recintati (il kit non li mette sui lotti prenotati).
    if (P.recintato && (k === 'pagliaio' || k === 'tettoia')) k = fatto.pollaio ? 'carretto' : 'pollaio';
    if (!k) continue;
    const r = Math.min(k === 'carretto' ? 2 : k === 'pagliaio' ? 2.2 : k === 'tettoia' ? 2.6 : 1.4, P.recintato ? P.spazio + 0.6 : Infinity);
    if (!(P.recintato ? daPorta(u, v) >= 1.5 + r && presi.every((p) => Math.hypot(p.u - u, p.v - v) >= p.r + r) : liberoQui(u, v, r))) continue;
    const h = quota(u, v);
    if (k === 'carretto') carretto(kit, u, v, h, rnd);
    else if (k === 'pagliaio') kit.pagliaio(u, v, h);
    else if (k === 'tettoia') kit.tettoia([u, v], [fu, fv], 3 + rnd(), 2.2, h + 2.1, h);
    else if (k === 'pollaio') { pollaio(kit, u, v, h, fu, fv); fatto.pollaio = true; fatto.u = u; fatto.v = v; fatto.giro = P.recintato ? Math.max(1, P.spazio) : 4; }
    else if (k === 'letamaio') letamaio(kit, u, v, h, rnd);
    else if (k === 'abbeveratoio') kit.abbeveratoio(u, v, fu, fv, h);
    // Fango attorno (suolo vivo dei villaggi, villaggio3d.js `pozzi`).
    if ((k === 'abbeveratoio' || k === 'letamaio') && o.pozzi) o.pozzi.push([u, v]);
    cortiliFatti.set(P.casa, fatto);
    prendi(u, v, r);
    segna(k);
  }

  // Animali: galline attorno ai pollai (o nei cortili), maiale e capre nell'aia, il cane vicino a una casa.
  const A = CORTILI.animali, cortili = posti.filter((p) => p.tipo === 'cortile');
  const metti = (tipo, u, v, giro = 0, da = 0) => {
    for (let t = 0; t < 8; t++) {
      const a = rnd() * Math.PI * 2, d = da + giro * rnd();
      const pu = u + Math.cos(a) * d, pv = v + Math.sin(a) * d;
      if (o.libero(pu, pv) < 0.4 || !presi.every((p) => Math.hypot(p.u - pu, p.v - pv) >= p.r)) continue;
      animaliQui.push({ tipo, x: o.ox + pu, z: o.oz + pv, y: quota(pu, pv), verso: rnd() * Math.PI * 2, fase: rnd() * 10 });
      return true;
    }
    return false;
  };
  for (const [casa, f] of cortiliFatti) {
    if (!f.pollaio) continue;
    const n = A.galline[0] + Math.floor(rnd() * (A.galline[1] - A.galline[0] + 1));
    for (let i = 0; i < n; i++) metti('gallina', f.u, f.v, f.giro, 1.5);   // fuori dal pollaio (r 1,4)
  }
  for (const P of cortili) {
    const giro = P.recintato ? Math.max(0.8, P.spazio) : 4;
    if (rnd() < A.maiale / 2) metti('maiale', P.u, P.v, Math.min(2.5, giro));
    if (rnd() < A.capre / 2) { const n = 1 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) metti('capra', P.u, P.v, giro); }
  }
  if (rnd() < A.cane * Math.min(3, o.lotti.length / 3)) {
    const P = posti[Math.floor(rnd() * posti.length)];
    if (P) metti('cane', P.u + P.fu * 0.8, P.v + P.fv * 0.8, 1);
  }
  for (const a of animaliQui) segna(a.tipo);
  const animali = animaliQui.length ? creaAnimali(animaliQui, o.ox, o.oz) : null;
  return { animali, conta };
}

// ─── Pezzi nuovi (nel kit: kit.aggiungi(materiale, geometria nel blocco, segni)) ───
const T = (kit, g, u, y, v) => { const p = kit.P(u, v, y); g.translate(p[0], p[1], p[2]); return g; };

/** Ciuffo d'erba alta (o di ortiche, più scure e dritte): coni sottili inclinati, materiale 'verde'. */
function ciuffi(kit, u, v, h0, rnd, ortiche) {
  const n = ortiche ? 5 : 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const alto = (ortiche ? 0.55 : 0.45) + rnd() * 0.45, r = ortiche ? 0.09 : 0.06;
    const g = new THREE.ConeGeometry(r, alto, 4);
    g.translate(0, alto / 2, 0);
    g.rotateZ((rnd() - 0.5) * (ortiche ? 0.3 : 0.9));
    g.rotateX((rnd() - 0.5) * (ortiche ? 0.3 : 0.9));
    const a = rnd() * Math.PI * 2, d = rnd() * 0.35;
    const t = ortiche ? [0.65 + rnd() * 0.15, 0.85 + rnd() * 0.2, 0.6] : [1.05 + rnd() * 0.35, 1.15 + rnd() * 0.25, 0.75 + rnd() * 0.3];
    kit.aggiungi('verde', T(kit, g, u + Math.cos(a) * d, h0 - 0.03, v + Math.sin(a) * d), { tinta: t });
  }
}

/** Sacchi di tela (2–3), appoggiati al muro. */
function sacchi(kit, u, v, h0, rnd) {
  const n = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const g = new THREE.IcosahedronGeometry(0.28, 1);
    g.scale(1, 1.25 + rnd() * 0.3, 0.85);
    const a = rnd() * Math.PI * 2;
    kit.aggiungi('stoffa', T(kit, g, u + Math.cos(a) * 0.35 * i, h0 + 0.3, v + Math.sin(a) * 0.35 * i),
      { tinta: [0.72 + rnd() * 0.1, 0.62 + rnd() * 0.08, 0.45] });
  }
  kit.ostacolo({ cu: u, cv: v, au: 1, av: 0, hl: 0.55, hw: 0.45, cima: h0 + 0.7 });
}

/** Ceppo per spaccare la legna con l'ascia piantata. */
function ceppo(kit, u, v, h0, fu, fv, rnd) {
  const c = new THREE.CylinderGeometry(0.3, 0.34, 0.5, 9);
  kit.aggiungi('legno', T(kit, c, u, h0 + 0.2, v), { tinta: [1.25, 1.1, 0.95] });
  const m = new THREE.BoxGeometry(0.05, 0.75, 0.05);
  m.translate(0, 0.32, 0); m.rotateZ(0.5); m.rotateY(rnd() * Math.PI * 2);
  kit.aggiungi('legno', T(kit, m, u, h0 + 0.45, v), { tinta: [1.4, 1.25, 1.05] });
  const l = new THREE.BoxGeometry(0.2, 0.14, 0.03);
  kit.aggiungi('pietra', T(kit, l, u, h0 + 0.47, v), { tinta: [0.45, 0.45, 0.48] });
  for (let i = 0; i < 3; i++) {                     // ciocchi spaccati attorno
    const g = new THREE.CylinderGeometry(0.12, 0.12, 0.38, 5, 1, false, 0, Math.PI);
    g.rotateZ(Math.PI / 2); g.rotateY(rnd() * Math.PI);
    const a = rnd() * Math.PI * 2;
    kit.aggiungi('legno', T(kit, g, u + Math.cos(a) * 0.6, h0 + 0.06, v + Math.sin(a) * 0.6), { tinta: [1.3, 1.15, 0.95] });
  }
  kit.ostacolo({ cu: u, cv: v, au: fu, av: fv, hl: 0.35, hw: 0.35, cima: h0 + 0.5 });
}

/** Panni stesi: due pali, la corda, 3–5 panni di colori smorti. (su, sv) lungo la corda. */
function panni(kit, u, v, su, sv, quota, rnd) {
  const L = 1.8 + rnd() * 0.8, Hc = 1.65;
  const A = [u - su * L / 2, v - sv * L / 2], B = [u + su * L / 2, v + sv * L / 2];
  const hA = quota(...A), hB = quota(...B);
  for (const [p, h] of [[A, hA], [B, hB]]) {
    const g = new THREE.CylinderGeometry(0.04, 0.05, Hc + 0.3, 5);
    kit.aggiungi('legno', T(kit, g, p[0], h + (Hc + 0.3) / 2 - 0.3, p[1]));
  }
  const ang = Math.atan2(su, sv);
  const corda = new THREE.BoxGeometry(0.015, 0.015, L);
  corda.rotateY(ang);
  kit.aggiungi('legno', T(kit, corda, u, (hA + hB) / 2 + Hc - 0.05, v), { tinta: [1.6, 1.5, 1.3] });
  const n = 3 + Math.floor(rnd() * 3), tinte = [[0.95, 0.92, 0.85], [0.75, 0.68, 0.55], [0.6, 0.65, 0.75], [0.8, 0.55, 0.45], [0.85, 0.82, 0.7]];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5, w = 0.3 + rnd() * 0.25, hh = 0.4 + rnd() * 0.35;
    const g = new THREE.BoxGeometry(w, hh, 0.02);
    g.translate(0, -hh / 2, 0);
    g.rotateY(ang + Math.PI / 2);
    kit.aggiungi('stoffa', T(kit, g, u + su * t * L * 0.9, (hA + hB) / 2 + Hc - 0.05, v + sv * t * L * 0.9),
      { tinta: tinte[Math.floor(rnd() * tinte.length)] });
  }
}

/** Carretto a due ruote con le stanghe a terra. */
function carretto(kit, u, v, h0, rnd) {
  const a = rnd() * Math.PI * 2, cu = Math.cos(a), cv = Math.sin(a);
  const cassa = new THREE.BoxGeometry(1.1, 0.35, 1.5);
  cassa.rotateX(-0.12); cassa.rotateY(Math.atan2(cu, cv));
  kit.aggiungi('legno', T(kit, cassa, u, h0 + 0.72, v), { tinta: [1.15, 1.0, 0.85] });
  for (const i of [-1, 1]) {
    const r = new THREE.CylinderGeometry(0.5, 0.5, 0.08, 10);
    r.rotateZ(Math.PI / 2); r.rotateY(Math.atan2(cu, cv));
    kit.aggiungi('legno', T(kit, r, u + cv * 0.62 * i, h0 + 0.5, v - cu * 0.62 * i), { tinta: [0.9, 0.8, 0.7] });
    const s = new THREE.BoxGeometry(0.07, 0.07, 1.9);
    s.rotateX(0.32); s.rotateY(Math.atan2(cu, cv));
    kit.aggiungi('legno', T(kit, s, u + cv * 0.42 * i + cu * 1.45, h0 + 0.35, v - cu * 0.42 * i + cv * 1.45));
  }
  kit.ostacolo({ cu: u + cu * 0.5, cv: v + cv * 0.5, au: cu, av: cv, hl: 1.6, hw: 0.7, cima: h0 + 0.95 });
}

/** Pollaio: casotto di tavole col tetto a una falda di paglia e la scaletta. */
function pollaio(kit, u, v, h0, fu, fv) {
  const f = [fu, fv], s = [-fv, fu], R = kit.rett([u, v], s, f, 0.8, 0.6);
  kit.aggiungi('legno', prisma(kit.q4(R), kit.q4(R), h0 - 0.1, h0 + 0.95), { tinta: [1.05, 0.92, 0.78] });
  const Rt = kit.rett([u, v], s, f, 0.95, 0.78);
  kit.aggiungi('paglia', prisma(kit.q4(Rt), kit.q4(Rt), h0 + 0.9, [h0 + 1.15, h0 + 1.15, h0 + 1.38, h0 + 1.38]), { muschio: 0.3 });
  const sc = new THREE.BoxGeometry(0.3, 0.04, 0.9);
  sc.rotateX(0.55); sc.rotateY(Math.atan2(fu, fv));
  kit.aggiungi('legno', T(kit, sc, u + fu * 0.95, h0 + 0.25, v + fv * 0.95));
  kit.ostacolo({ cu: u, cv: v, au: s[0], av: s[1], hl: 0.85, hw: 0.65, cima: h0 + 1.3 });
}

/** Letamaio: mucchio basso e scuro dentro un recinto di tavole su tre lati. */
function letamaio(kit, u, v, h0, rnd) {
  const g = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1.1 + rnd() * 0.3, 0.5, 0.9 + rnd() * 0.3);
  kit.aggiungi('legno', T(kit, g, u, h0 - 0.12, v), { tinta: [0.55, 0.42, 0.3] });
  const a = rnd() * Math.PI * 2;
  for (let i = 0; i < 3; i++) {
    const b = a + i * Math.PI / 2, t = new THREE.BoxGeometry(2.4, 0.4, 0.06);
    t.rotateY(b);
    kit.aggiungi('legno', T(kit, t, u + Math.sin(b) * 1.3, h0 + 0.15, v + Math.cos(b) * 1.3));
  }
  kit.ostacolo({ cu: u, cv: v, au: 1, av: 0, hl: 1.3, hw: 1.3, cima: h0 + 0.45 });
}

// ─── Animali: una mesh istanziata per specie e per villaggio, colori per vertice e per istanza ───
// Attributo per vertice `aMuove` (0–1): quanto la parte segue il movimento (testa che becca, coda che scodinzola).
const _geo = {};
function parte(geo, colore, muove = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count, c = new Float32Array(n * 3), m = new Float32Array(n).fill(muove);
  const col = new THREE.Color(colore);
  for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aMuove', new THREE.BufferAttribute(m, 1));
  return g;
}
function fondi(parti) {
  const pos = [], col = [], mv = [];
  for (const g of parti) {
    pos.push(...g.attributes.position.array); col.push(...g.attributes.color.array); mv.push(...g.attributes.aMuove.array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aMuove', new THREE.Float32BufferAttribute(mv, 1));
  g.computeVertexNormals();
  return g;
}
const at = (g, x, y, z, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
const zampe = (dx, dz, h, r, colore) => [-1, 1].flatMap((i) => [-1, 1].map((j) =>
  parte(at(new THREE.BoxGeometry(r, h, r), dx * i, h / 2, dz * j), colore)));

/** Geometrie degli animali (origine a terra, muso verso +z). Colori chiari: il colore vero è per istanza. */
function geoAnimale(tipo) {
  if (_geo[tipo]) return _geo[tipo];
  let p;
  if (tipo === 'gallina') {
    p = [parte(at(new THREE.IcosahedronGeometry(0.13, 0), 0, 0.2, 0, 1, 0.95, 1.35), '#ffffff'),
      parte(at(new THREE.IcosahedronGeometry(0.07, 0), 0, 0.33, 0.15), '#ffffff', 1),
      parte(at(new THREE.ConeGeometry(0.025, 0.06, 4).rotateX(Math.PI / 2), 0, 0.32, 0.23), '#d8a020', 1),
      parte(at(new THREE.BoxGeometry(0.02, 0.05, 0.07), 0, 0.41, 0.15), '#c02818', 1),
      parte(at(new THREE.ConeGeometry(0.08, 0.16, 4).rotateX(-0.6), 0, 0.3, -0.16), '#ffffff'),
      ...[-1, 1].map((i) => parte(at(new THREE.BoxGeometry(0.02, 0.12, 0.02), i * 0.05, 0.06, 0), '#d8a020'))];
  } else if (tipo === 'maiale') {
    p = [parte(at(new THREE.IcosahedronGeometry(0.3, 1), 0, 0.42, 0, 1, 0.9, 1.6), '#ffffff'),
      parte(at(new THREE.IcosahedronGeometry(0.2, 0), 0, 0.45, 0.48), '#ffffff', 1),
      parte(at(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 6).rotateX(Math.PI / 2), 0, 0.42, 0.66), '#f0c0b0', 1),
      ...[-1, 1].map((i) => parte(at(new THREE.ConeGeometry(0.06, 0.12, 3), i * 0.11, 0.62, 0.46), '#ffffff', 1)),
      ...zampe(0.15, 0.28, 0.24, 0.08, '#ffffff')];
  } else if (tipo === 'capra') {
    p = [parte(at(new THREE.IcosahedronGeometry(0.25, 1), 0, 0.62, 0, 0.9, 0.95, 1.6), '#ffffff'),
      parte(at(new THREE.BoxGeometry(0.12, 0.3, 0.12).rotateX(0.5), 0, 0.85, 0.36), '#ffffff', 0.6),
      parte(at(new THREE.IcosahedronGeometry(0.11, 0), 0, 1.0, 0.48, 0.9, 1, 1.5), '#ffffff', 1),
      ...[-1, 1].map((i) => parte(at(new THREE.ConeGeometry(0.025, 0.2, 4).rotateX(-0.6), i * 0.05, 1.12, 0.42), '#9a8a70', 1)),
      parte(at(new THREE.ConeGeometry(0.03, 0.1, 4).rotateX(Math.PI), 0, 0.9, 0.58), '#d8d0c0', 1),
      ...zampe(0.12, 0.25, 0.45, 0.06, '#ffffff')];
  } else {                                       // cane
    p = [parte(at(new THREE.IcosahedronGeometry(0.2, 1), 0, 0.45, 0, 0.85, 0.85, 1.7), '#ffffff'),
      parte(at(new THREE.IcosahedronGeometry(0.13, 0), 0, 0.62, 0.36), '#ffffff', 0.4),
      parte(at(new THREE.BoxGeometry(0.08, 0.08, 0.14), 0, 0.58, 0.5), '#ffffff', 0.4),
      ...[-1, 1].map((i) => parte(at(new THREE.ConeGeometry(0.04, 0.1, 3), i * 0.07, 0.75, 0.34), '#ffffff', 0.4)),
      parte(at(new THREE.BoxGeometry(0.04, 0.04, 0.3).rotateX(-0.7), 0, 0.58, -0.4), '#ffffff', -1),
      ...zampe(0.1, 0.22, 0.33, 0.06, '#ffffff')];
  }
  return (_geo[tipo] = fondi(p));
}
/** Colori per istanza (lineari), per specie. */
const MANTI = {
  gallina: [[0.9, 0.86, 0.78], [0.5, 0.28, 0.12], [0.62, 0.4, 0.2], [0.12, 0.11, 0.1]],
  maiale: [[0.85, 0.6, 0.55], [0.75, 0.52, 0.48], [0.35, 0.28, 0.26]],
  capra: [[0.85, 0.83, 0.78], [0.45, 0.33, 0.22], [0.3, 0.28, 0.26], [0.65, 0.55, 0.42]],
  cane: [[0.45, 0.3, 0.16], [0.2, 0.17, 0.14], [0.7, 0.58, 0.4]],
};
/** Movimento per specie: x = ampiezza del becchettare / abbassare la testa (m), y = scodinzolo (rad), z = frequenza. */
const MOTO = { gallina: [0.09, 0, 1.6], maiale: [0.05, 0, 0.5], capra: [0.12, 0, 0.35], cane: [0.02, 0.5, 2.5] };
function materialeAnimali(tipo) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const uMoto = { value: new THREE.Vector3(...MOTO[tipo]) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTempo = uTempo;
    sh.uniforms.uMoto = uMoto;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMuove;\nuniform float uTempo;\nuniform vec3 uMoto;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
    {
      // Fase per animale dalla sua posizione; a scatti: fermo, poi abbassa la testa (o scodinzola) per un po'.
      float kdF = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 40.0;
      float kdC = uTempo * uMoto.z + kdF;
      float kdS = smoothstep(0.55, 0.8, fract(kdC * 0.25)) * (0.5 + 0.5 * sin(kdC * 6.2832));
      if (aMuove > 0.0) transformed.y -= uMoto.x * aMuove * kdS * (1.0 + 0.8 * max(transformed.z, 0.0));
      if (aMuove < 0.0) transformed.x += sin(uTempo * 12.0 + kdF) * uMoto.y * 0.3 * transformed.z;
    }`);
  };
  m.customProgramCacheKey = () => 'kd-animali-1';
  return m;
}

/** Animali di un villaggio: un gruppo con una InstancedMesh per specie presente. */
function creaAnimali(lista, ox, oz) {
  const g = new THREE.Group();
  g.name = 'cortili-animali';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const asse = new THREE.Vector3(0, 1, 0);
  for (const tipo of ['gallina', 'maiale', 'capra', 'cane']) {
    const qui = lista.filter((a) => a.tipo === tipo);
    if (!qui.length) continue;
    const mesh = new THREE.InstancedMesh(geoAnimale(tipo), materialeAnimali(tipo), qui.length);
    mesh.name = `cortili-${tipo}`;
    qui.forEach((a, i) => {
      const k = 0.85 + 0.3 * ((a.fase * 7.3) % 1);
      m4.compose(p.set(a.x, a.y, a.z), q.setFromAxisAngle(asse, a.verso), s.set(k, k, k));
      mesh.setMatrixAt(i, m4);
      const M = MANTI[tipo][Math.floor(((a.fase * 3.1) % 1) * MANTI[tipo].length)];
      mesh.setColorAt(i, c.setRGB(M[0], M[1], M[2]));
    });
    mesh.computeBoundingSphere();
    g.add(mesh);
  }
  gruppi.add({ object: g, x: ox, z: oz });
  return g;
}
