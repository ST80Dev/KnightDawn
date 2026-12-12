// Knight Dawn — pianta dei villaggi del mondo generato: vie, vicoli, piazza, lotti delle case, e i terrazzi che il
// terreno finale ne ricava. Modulo ES senza grafica né DOM (regola 9): gira nel Worker dopo il tracciato fine delle
// strade (precalcolaStrade) e scrive `sito.pianta` nella Carta, che finisce nella cache con VERSIONE_GENERATORE.
// villaggio3d.js disegna la pianta così com'è. Piano: docs/ESPLORAZIONE_3D.md, «Villaggi in pendio».
//
// Segnalato dall'utente (villaggio su un pendio irregolare): strada che finisce sconnessa da quella del paese, vie e
// terra battuta stese sul terreno senza alcun ripiano (pendenze di traverso, strappi brevi), piazza senza nulla
// attorno su terreno non piano, buco nel terreno all'angolo di una casa. Prima la pianta nasceva nel modulo 3D, dopo il
// terreno: non poteva spianare nulla. Ora:
//   - la VIA PRINCIPALE è la strada della rete (il suo tracciato e il suo ripiano): ogni strada che entra nel paese è
//     una sua via, nessuna lo attraversa per conto suo; un villaggio con una sola strada d'accesso la vede finire
//     sulla piazza, e oltre la piazza un sentiero verso i campi che si perde nell'erba (decisione dell'utente);
//   - la PIAZZA sta accanto alla via nel punto più piano vicino al centro, spianata alla quota della strada, con la
//     pieve, la locanda e qualche casa affacciate;
//   - i VICOLI si staccano dalla via e seguono le curve di livello (pendenza lungo il vicolo al più `vicolo.pendenza`),
//     ciascuno sul suo ripiano;
//   - ogni CASA sta su un terrazzo piano poco più largo di lei (scavo o riporto al più `terrazzo.scavo` m), le scarpate
//     a `scarpata` (31°) raccordano terrazzi e terreno.
// Solo operazioni dal risultato esatto e hash su interi: uguale in ogni browser.

import { quotaFinale, livelloLago } from './scena.js';
import { distanzaStrada, STRADE } from './strade.js';   // import circolare (scena → villaggi → strade): usate nelle funzioni
import { hash2, mulberry32 } from './rumore.js';
import { raggioSito } from './siti.js';

export const PIANTA = {
  // Villaggi più fitti (richiesta dell'utente, 12/12/2026: «case a 15–20 m l'una dall'altra, terra battuta vuota»): più
  // case, nel nucleo (× Rin), a 1,4 m di margine fra i lotti (cortili compresi), girate a caso fino a `torsione` rad.
  frazione: { case: [9, 14], piazza: 7, vicoli: [0, 1], attorno: [1, 3] },
  villaggio: { case: [16, 26], piazza: 11, vicoli: [1, 2], attorno: [2, 4] },
  nucleo: 0.55,
  torsione: 0.45,
  // Cortile di ogni casa (quota `p`): dietro o di fianco, profondo `fondo` m, chiuso da staccionata, siepe o muretto a
  // secco (pesi in `recinto`); dentro resta libero per gli oggetti e gli animali di VEGETAZIONE (lotti[].cortile).
  cortile: { p: 0.9, fondo: [3.5, 6], dietro: 0.55, recinto: { staccionata: 0.45, siepe: 0.3, muretto: 0.25 } },
  // Misure [largo, fondo] (m) degli edifici del kit (edifici3d.js; la pieve è la chiesa più piccola, villaggio3d.js).
  misure: { chiesa: [9, 16], taverna: [11, 9], fabbro: [17.8, 7], rurale: [15.5, 8], schiera: [7, 8.5], bassa: [6.5, 8.5],
    guaritore: [7, 7], merciaio: [7, 8], osteria: [9, 7.5], osteriaPiccola: [7.5, 6.5], fabbroPiccolo: [9, 7] },
  tipi: { frazione: { rurale: 0.6, bassa: 0.4 }, villaggio: { rurale: 0.4, bassa: 0.35, schiera: 0.25 } },
  libero: 0.5,              // m tra la casa e il bordo della banchina della strada (la banchina è già piana)
  arretra: [1, 3],          // m tra il bordo della via e la facciata
  margine: 1.4,             // m tra due lotti (case coi loro cortili)
  tentativi: 600,
  vuoto: 14,                // m: un vicolo senza centri di casa entro questa distanza dall'asse si toglie
  interno: 0.85,            // × R: vie e case stanno dentro
  vicolo: { largo: 3.4, lungo: [22, 45], pendenza: 0.08, passo: 2, svolta: 0.15, ripiano: 1.5, minimo: 12 },
  sentiero: { largo: 1.2, lungo: [25, 40], campi: false },
  terrazzo: { scavo: 2.5, ripiego: 4, bordo: 1.5 },   // m al più tra terreno e terrazzo; m di terrazzo attorno alla casa
  piazza: { bordo: 1 },     // m di ripiano oltre il cerchio della piazza
  scarpata: 0.6,            // pendenza delle scarpate fra terrazzi e terreno (come quelle delle strade)
  cella: 256,               // m: indice dei villaggi per spianaVillaggi
};

// Servizi dei paesi (decisione dell'utente, 07/12/2026): probabilità del fabbro e di ciascun servizio, e quanti
// servizi almeno. L'osteria c'è sempre (nella frazione più piccola: PIANTA.misure.osteria).
export const SERVIZI = {
  frazione: { fabbro: 0.6, servizi: { guaritore: 0.25, merciaio: 0.25 }, minimo: 0 },   // fabbro: ~1 su 2 posati
  villaggio: { fabbro: 1, servizi: { guaritore: 0.6, merciaio: 0.6 }, minimo: 1 },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lungh = (P) => P.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0);

/** Rettangoli orientati { c, s, f, a, b } che si toccano (con margine): assi separatori. */
function siToccano(A, B, m) {
  const d0 = B.c[0] - A.c[0], d1 = B.c[1] - A.c[1];
  for (const ax of [A.s, A.f, B.s, B.f]) {
    const pa = A.a * Math.abs(A.s[0] * ax[0] + A.s[1] * ax[1]) + A.b * Math.abs(A.f[0] * ax[0] + A.f[1] * ax[1]);
    const pb = B.a * Math.abs(B.s[0] * ax[0] + B.s[1] * ax[1]) + B.b * Math.abs(B.f[0] * ax[0] + B.f[1] * ax[1]);
    if (Math.abs(d0 * ax[0] + d1 * ax[1]) > pa + pb + m) return false;
  }
  return true;
}

/** Punto più vicino di una polilinea: { d, q, t (tangente), i, k (frazione nel segmento i) }. */
function vicino(P, u, v) {
  let best = { d: Infinity, q: null, t: null, i: 0, k: 0 };
  for (let i = 0; i + 1 < P.length; i++) {
    const ax = P[i][0], az = P[i][1], vx = P[i + 1][0] - ax, vz = P[i + 1][1] - az, l2 = vx * vx + vz * vz || 1;
    const k = clamp(((u - ax) * vx + (v - az) * vz) / l2, 0, 1), qx = ax + vx * k, qz = az + vz * k, d = Math.hypot(u - qx, v - qz);
    if (d < best.d) { const l = Math.sqrt(l2); best = { d, q: [qx, qz], t: [vx / l, vz / l], i, k }; }
  }
  return best;
}

/** Punto, tangente e quota (se la via ne ha) al parametro di lunghezza s0 lungo la via; null oltre la fine. */
function lungoA(w, s0) {
  const P = w.punti;
  let acc = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
    if (acc + l >= s0 && l > 0) {
      const k = (s0 - acc) / l, t = [(P[i + 1][0] - P[i][0]) / l, (P[i + 1][1] - P[i][1]) / l];
      return { p: [P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k], t,
        h: w.h ? w.h[i] + (w.h[i + 1] - w.h[i]) * k : NaN };
    }
    acc += l;
  }
  return null;
}

/** Pianta di tutti i villaggi della Carta (dopo precalcolaStrade). */
export function pianteVillaggi(carta, avanzamento = null) {
  if (!carta.siti) return carta;
  const t0 = performance.now();
  _indice.delete(carta);
  const piante = [], villaggi = carta.siti.filter((s) => s.tipo === 'villaggio');
  villaggi.forEach((s, i) => {
    piante.push([s, piantaVillaggio(carta, s)]);
    if (avanzamento && i % 20 === 19) avanzamento((i + 1) / villaggi.length);   // barra di caricamento
  });
  for (const [s, p] of piante) s.pianta = p;
  _indice.delete(carta);                              // l'indice si rifà con le piante alla prima richiesta
  if (carta.statistiche) carta.statistiche.msVillaggi = Math.round(performance.now() - t0);
  return carta;
}

function piantaVillaggio(carta, s) {
  const rnd = mulberry32(hash2(Math.floor(s.x), Math.floor(s.z), carta.seme ^ 0x51a77a) || 1);
  const R = raggioSito(s), grande = s.dimensione === 'villaggio', V = PIANTA[grande ? 'villaggio' : 'frazione'];
  const Rin = R * PIANTA.interno;
  const es = { quota: 0, livello: NaN }, st = { d: Infinity, semi: 0, banchina: 0, h: 0 };
  const quota = (u, v) => quotaFinale(carta, s.x + u, s.z + v);
  const asciutto = (u, v) => {
    const h = quotaFinale(carta, s.x + u, s.z + v, undefined, es);
    return Number.isNaN(es.livello) && !(livelloLago(carta, s.x + u, s.z + v) > h);
  };
  const fuoriStrada = (u, v) => { distanzaStrada(carta, s.x + u, s.z + v, st); return st.d - st.semi - (st.banchina ?? 0); };

  // ─── Strade della rete dentro il villaggio: sono le sue vie principali ───
  const strade = [];
  let accessi = 0, capo = null;
  const R2 = (R + 10) * (R + 10);
  for (const f of carta.stradeFini ?? []) {
    if (!f || f.x.length < 2) continue;
    const K = Object.values(STRADE.classi).find((k) => k.semi === f.semi);
    let cur = null;
    const chiudi = (iFine) => {
      if (cur.punti.length >= 2) {
        strade.push(cur);
        // Capi: un estremo del tratto dentro il villaggio è un capo; un estremo della corsa che non lo è, un accesso.
        for (const [i, j] of [[cur.i0, 0], [iFine, cur.punti.length - 1]]) {
          if (i === 0 || i === f.x.length - 1) {
            const p = cur.punti[j], q = cur.punti[j ? j - 1 : 1];
            if (Math.hypot(p[0], p[1]) < 0.6 * R && !capo) capo = { p, d: [p[0] - q[0], p[1] - q[1]], h: cur.h[j], semi: cur.semi };
          } else accessi++;
        }
      }
      cur = null;
    };
    for (let i = 0; i < f.x.length; i++) {
      const u = f.x[i] - s.x, v = f.z[i] - s.z;
      if (u * u + v * v <= R2) {
        if (!cur) cur = { punti: [], h: [], semi: f.semi, banchina: K ? K.banchina : 0, largo: 2 * f.semi, rete: true, i0: i };
        cur.punti.push([u, v]); cur.h.push(f.h[i]);
      } else if (cur) chiudi(i - 1);
    }
    if (cur) chiudi(f.x.length - 1);
  }
  if (capo) { const l = Math.hypot(capo.d[0], capo.d[1]) || 1; capo.d = [capo.d[0] / l, capo.d[1] / l]; }

  const vie = [...strade];                             // { punti, largo, h?, rete?, sentiero? }
  const lotti = [];
  const rP = V.piazza;
  let piazza = null;

  // ─── Piazza ───
  const valutaPiazza = (c, q) => {
    if (Math.hypot(c[0], c[1]) + rP > R * 0.95) return Infinity;
    let somma = 0, n = 0;
    for (const [k, rr] of [[0, 0], ...Array.from({ length: 8 }, (_, j) => [j, rP]), ...Array.from({ length: 6 }, (_, j) => [j + 0.5, rP * 0.5])]) {
      const a = k / (rr === rP ? 8 : 6) * Math.PI * 2, u = c[0] + Math.cos(a) * rr, v = c[1] + Math.sin(a) * rr;
      if (!asciutto(u, v)) return Infinity;
      somma += Math.abs(quota(u, v) - q); n++;
    }
    return somma / n;
  };
  if (capo && accessi <= 1) {
    // Una sola strada d'accesso: finisce sulla piazza; oltre, un sentiero verso i campi.
    const c = [capo.p[0] + capo.d[0] * rP * 0.4, capo.p[1] + capo.d[1] * rP * 0.4];
    piazza = { c, r: rP, q: capo.h, verso: capo.d };
  } else if (strade.length) {
    let best = Infinity;
    for (const w of strade) {
      const L = lungh(w.punti);
      for (let s0 = 0; s0 <= L; s0 += 4) {
        const a = lungoA(w, s0);
        if (!a || Math.hypot(a.p[0], a.p[1]) > 0.5 * R) continue;
        for (const lato of [-1, 1]) {
          const n = [-a.t[1] * lato, a.t[0] * lato], d = w.semi + w.banchina * 0.5 + rP;
          const c = [a.p[0] + n[0] * d, a.p[1] + n[1] * d];
          // La piazza non deve stare su un'altra strada (lato lontano dalla via).
          let ok = true;
          for (let j = 0; j < 8 && ok; j++) {
            const an = j / 8 * Math.PI * 2, du = Math.cos(an), dv = Math.sin(an);
            if (du * -n[0] + dv * -n[1] > 0.2) continue;
            if (fuoriStrada(c[0] + du * rP, c[1] + dv * rP) < 0) ok = false;
          }
          if (!ok) continue;
          const v = valutaPiazza(c, a.h) + 0.02 * Math.hypot(c[0], c[1]);
          if (v < best) { best = v; piazza = { c, r: rP, q: a.h, verso: n }; }
        }
      }
    }
  }
  if (!piazza) {
    // Senza strade (o nessun posto buono lungo la via): al centro, alla quota del terreno.
    piazza = { c: [0, 0], r: rP, q: quota(0, 0), verso: [1, 0] };
  }

  // Sentiero oltre la piazza (villaggio con una sola strada): verso i campi, senza ripiano, si assottiglia. Spento
  // (segnalato dall'utente: «dopo il villaggio continua una strada più stretta che non porta da nessuna parte»).
  if (PIANTA.sentiero.campi && capo && accessi <= 1) {
    const S = PIANTA.sentiero, lun = S.lungo[0] + rnd() * (S.lungo[1] - S.lungo[0]);
    let d = [...piazza.verso], p = [piazza.c[0] + d[0] * piazza.r * 0.8, piazza.c[1] + d[1] * piazza.r * 0.8];
    const P = [p], piega = (rnd() - 0.5) * 0.04;
    for (let l = 0; l < lun; l += 2) {
      const a = piega * 2, nd = [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a)];
      d = nd; p = [p[0] + d[0] * 2, p[1] + d[1] * 2];
      if (!asciutto(p[0], p[1]) || (l > 6 && fuoriStrada(p[0], p[1]) < 1)) break;
      P.push(p);
    }
    if (P.length > 4) vie.push({ punti: P, largo: S.largo, sentiero: true });
  }

  // ─── Vicoli: dalla via lungo le curve di livello, ciascuno sul suo ripiano ───
  const fuoriVie = (u, v, salta = null) => {
    let m = Infinity;
    for (const w of vie) if (!w.rete && w !== salta) m = Math.min(m, vicino(w.punti, u, v).d - w.largo / 2);
    m = Math.min(m, Math.hypot(u - piazza.c[0], v - piazza.c[1]) - piazza.r);
    return m;
  };
  const nV = strade.length ? V.vicoli[0] + Math.floor(rnd() * (V.vicoli[1] - V.vicoli[0] + 1)) : 0;
  const VC = PIANTA.vicolo;
  for (let k = 0, fatti = 0; k < 12 && fatti < nV; k++) {
    const w = strade[Math.floor(rnd() * strade.length)], L = lungh(w.punti);
    const a = lungoA(w, rnd() * L);
    if (!a || Math.hypot(a.p[0], a.p[1]) > 0.6 * R) continue;
    if (Math.hypot(a.p[0] - piazza.c[0], a.p[1] - piazza.c[1]) < piazza.r + 8) continue;
    const lato = rnd() < 0.5 ? -1 : 1, h0 = [-a.t[1] * lato, a.t[0] * lato];
    const lun = VC.lungo[0] + rnd() * (VC.lungo[1] - VC.lungo[0]), uscita = w.semi + w.banchina + 2;
    let d = [...h0], p = [...a.p], q = a.h;
    const P = [[...p]], Q = [q];
    for (let l = VC.passo; l <= lun; l += VC.passo) {
      if (l > uscita) {
        // Direzione voluta: la curva di livello dal lato in cui si va (in piano: dritto).
        const e = 2, gx = (quota(p[0] + e, p[1]) - quota(p[0] - e, p[1])) / (2 * e), gz = (quota(p[0], p[1] + e) - quota(p[0], p[1] - e)) / (2 * e);
        const g = Math.hypot(gx, gz);
        if (g > 0.03) {
          let c = [-gz / g, gx / g];
          if (c[0] * d[0] + c[1] * d[1] < 0) c = [-c[0], -c[1]];
          const ang = Math.atan2(d[0] * c[1] - d[1] * c[0], d[0] * c[0] + d[1] * c[1]) * clamp(g / 0.08, 0, 1);
          const r = clamp(ang, -VC.svolta, VC.svolta);
          d = [d[0] * Math.cos(r) - d[1] * Math.sin(r), d[0] * Math.sin(r) + d[1] * Math.cos(r)];
        }
      }
      const np = [p[0] + d[0] * VC.passo, p[1] + d[1] * VC.passo];
      if (Math.hypot(np[0], np[1]) > Rin || !asciutto(np[0], np[1])) break;
      if (l > uscita && fuoriStrada(np[0], np[1]) < 1) break;
      if (Math.hypot(np[0] - piazza.c[0], np[1] - piazza.c[1]) < piazza.r + VC.largo) break;
      // Sul ripiano della strada (e sulla sua scarpata) il vicolo resta alla quota della strada, poi segue il terreno.
      const t = quota(np[0], np[1]), nq = l <= uscita ? a.h : clamp(t, q - VC.pendenza * VC.passo, q + VC.pendenza * VC.passo);
      if (Math.abs(t - nq) > PIANTA.terrazzo.scavo) break;
      p = np; q = nq; P.push([...p]); Q.push(q);
    }
    if (lungh(P) < VC.minimo) continue;
    const vic = { punti: P, largo: VC.largo, h: Q };
    if (fuoriVie(P.at(-1)[0], P.at(-1)[1]) < VC.largo) continue;   // non sopra un altro vicolo
    vie.push(vic); fatti++;
  }

  // ─── Lotti delle case ───
  const T = PIANTA.terrazzo;
  let scavo = T.scavo;   // frazioni in forte pendio: per l'osteria e le prime case si scava di più (T.ripiego)
  /** Il lotto (centro c, fronte f, mezze misure a lungo s, b lungo f) si può costruire? Restituisce la quota del terrazzo o null. */
  function libero(c, f, a, b, est = null) {
    const sv = [-f[1], f[0]], L = { c, s: sv, f, a, b };
    if (Math.hypot(c[0], c[1]) + Math.max(a, b) > R) return null;
    // ingombro col cortile (est): non tocca gli altri lotti né i loro cortili
    if (lotti.some((o) => siToccano(o.est ?? o, est ?? L, PIANTA.margine))) return null;
    let somma = 0, n = 0;
    const qq = [];
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const u = c[0] + sv[0] * a * i + f[0] * b * j, v = c[1] + sv[1] * a * i + f[1] * b * j;
      if (fuoriStrada(u, v) < PIANTA.libero || fuoriVie(u, v) < 0.8 || !asciutto(u, v)) return null;
      const ue = c[0] + sv[0] * (a + T.bordo) * i + f[0] * (b + T.bordo) * j, ve = c[1] + sv[1] * (a + T.bordo) * i + f[1] * (b + T.bordo) * j;
      const h = quota(ue, ve);
      qq.push(h); somma += h; n++;
    }
    const q = somma / n;
    for (const h of qq) if (Math.abs(h - q) > scavo) return null;
    return q;
  }
  const misura = (e) => PIANTA.misure[e.variante ?? e.tipo ?? e.casa];
  function costruisci(e, c, f, q, k = null) {
    const [largo, fondo] = misura(e);
    const L = { ...e, c, s: [-f[1], f[0]], f, a: largo / 2, b: fondo / 2, largo, fondo, q, ...(k ? { cortile: k.cortile, est: k.est } : {}) };
    lotti.push(L);
  }
  /** Cortile a caso per una casa in (c, f): { cortile, est } (est = ingombro casa + cortile), null se non c'è o non va. */
  function cortileDi(e, c, f) {
    const K = PIANTA.cortile;
    if (!e.casa || rnd() >= K.p) return null;
    const [largo, fondo] = misura(e), sv = [-f[1], f[0]], p = K.fondo[0] + rnd() * (K.fondo[1] - K.fondo[0]);
    let x = rnd(), recinto = 'staccionata';
    for (const [t, w] of Object.entries(K.recinto)) { recinto = t; if ((x -= w) < 0) break; }
    let cortile, est;
    if (rnd() < K.dietro) {
      cortile = { c: [c[0] - f[0] * (fondo + p) / 2, c[1] - f[1] * (fondo + p) / 2], f, a: largo / 2, b: p / 2, lato: 0, recinto };
      est = { c: [c[0] - f[0] * p / 2, c[1] - f[1] * p / 2], s: sv, f, a: largo / 2, b: fondo / 2 + p / 2 };
    } else {
      const l = rnd() < 0.5 ? -1 : 1;
      cortile = { c: [c[0] + sv[0] * l * (largo + p) / 2, c[1] + sv[1] * l * (largo + p) / 2], f, a: p / 2, b: fondo / 2, lato: l, recinto };
      est = { c: [c[0] + sv[0] * l * p / 2, c[1] + sv[1] * l * p / 2], s: sv, f, a: largo / 2 + p / 2, b: fondo / 2 };
    }
    // dentro il paese, fuori da strade e vie, all'asciutto
    const cs = [-cortile.f[1], cortile.f[0]];
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const u = cortile.c[0] + cs[0] * cortile.a * i + f[0] * cortile.b * j, v = cortile.c[1] + cs[1] * cortile.a * i + f[1] * cortile.b * j;
      if (Math.hypot(u, v) > R || fuoriStrada(u, v) < PIANTA.libero || fuoriVie(u, v) < 0.6 || !asciutto(u, v)) return null;
    }
    return { cortile, est };
  }
  /** `e` affacciato sulla via `w` al parametro s0, dal lato `lato`. */
  function lungoVia(e, w, s0, lato) {
    const a = lungoA(w, s0);
    if (!a) return false;
    const [, fondo] = misura(e), n = [-a.t[1] * lato, a.t[0] * lato];
    const bordo = w.rete ? w.semi + w.banchina + PIANTA.libero : w.largo / 2 + VC.ripiano;
    const ar = PIANTA.arretra[0] + rnd() * (PIANTA.arretra[1] - PIANTA.arretra[0]);
    const d = bordo + ar + fondo / 2, c = [a.p[0] + n[0] * d, a.p[1] + n[1] * d];
    const tw = (rnd() - 0.5) * (e.casa ? 2 * PIANTA.torsione : 0.15), f0 = [-n[0], -n[1]], f = [f0[0] * Math.cos(tw) - f0[1] * Math.sin(tw), f0[0] * Math.sin(tw) + f0[1] * Math.cos(tw)];
    return posaCasa(e, c, f);
  }
  /** Posa `e` in (c, f) col suo cortile se c'è posto, altrimenti senza; vero se posato. */
  function posaCasa(e, c, f) {
    const [largo, fondo] = misura(e), k = cortileDi(e, c, f);
    let q = k ? libero(c, f, largo / 2, fondo / 2, k.est) : null;
    if (q !== null) { costruisci(e, c, f, q, k); return true; }
    q = libero(c, f, largo / 2, fondo / 2);
    if (q === null) return false;
    costruisci(e, c, f, q);
    return true;
  }
  /** `e` affacciato sulla piazza, nella direzione `dir` dal centro. */
  function sullaPiazza(e, dir) {
    const [largo, fondo] = misura(e), ar = e.tipo === 'chiesa' ? 1 : PIANTA.arretra[0] + rnd() * 1.5;
    const d = piazza.r + PIANTA.piazza.bordo + ar + fondo / 2, c = [piazza.c[0] + dir[0] * d, piazza.c[1] + dir[1] * d];
    return posaCasa(e, c, [-dir[0], -dir[1]]);
  }
  const ruota = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
  const lontano = piazza.verso;                         // dalla via verso la piazza: il lato opposto alla strada
  const vieCase = vie.filter((w) => !w.sentiero);
  const viaCaso = () => vieCase[Math.floor(rnd() * vieCase.length)];
  /** Parametro lungo la via, più fitto vicino al centro. */
  const vicinoCentro = (w) => {
    const L = lungh(w.punti);
    for (let k = 0; k < 8; k++) { const s0 = rnd() * L, a = lungoA(w, s0); if (a && Math.hypot(a.p[0], a.p[1]) <= Rin * PIANTA.nucleo * Math.sqrt(rnd())) return s0; }
    return rnd() * L;
  };
  // Edifici del paese (decisione dell'utente, 07/12/2026: «il mondo è troppo spoglio»): l'osteria sempre (nella
  // frazione più piccola), il fabbro sempre nei villaggi e in una frazione su due, e qualche servizio secondo la
  // grandezza (SERVIZI), diverso da paese a paese. Pieve solo nei villaggi.
  /** Sulla piazza nelle direzioni `angoli` (attorno a `lontano`), poi lungo le vie; vero se posato. */
  const posa = (e, angoli, prove = 40) => {
    for (const a of angoli) if (sullaPiazza(e, ruota(lontano, a))) return true;
    for (let k = 0; k < prove && vieCase.length; k++) { const w = viaCaso(); if (lungoVia(e, w, vicinoCentro(w), rnd() < 0.5 ? -1 : 1)) return true; }
    return false;
  };
  /** All'ingresso del paese, lungo una strada della rete; poi dove c'è posto. */
  const allIngresso = (e) => {
    for (let k = 0; k < 40 && strade.length; k++) {
      const w = strade[Math.floor(rnd() * strade.length)], L = lungh(w.punti);
      const s0 = Math.hypot(w.punti[0][0], w.punti[0][1]) > Math.hypot(w.punti.at(-1)[0], w.punti.at(-1)[1]) ? rnd() * L * 0.4 : L * (0.6 + rnd() * 0.4);
      if (lungoVia(e, w, s0, rnd() < 0.5 ? -1 : 1)) return true;
    }
    return posa(e, [], 60);
  };
  const S = SERVIZI[grande ? 'villaggio' : 'frazione'];
  // Pieve in fondo alla piazza, di fronte alla via; l'osteria sulla piazza di fianco o sulla via; il fabbro all'ingresso.
  if (grande) posa({ tipo: 'chiesa' }, [0, 0.5, -0.5, 1, -1], 30);
  const oste = grande ? { tipo: 'taverna' } : { tipo: 'taverna', variante: 'osteria' };
  // Frazioni strette (pendio, acqua): l'osteria piccola tutt'intorno alla piazza, poi lungo la strada che arriva.
  const giro = Array.from({ length: 16 }, (_, k) => (k + 0.5) * Math.PI / 8 - Math.PI);
  const piccola = { tipo: 'taverna', variante: 'osteriaPiccola' };
  if (!posa(oste, [1.4, -1.4, 2, -2, 0.8, -0.8], 80) && !posa(piccola, [1.4, -1.4, 2, -2, 0.8, -0.8, 0, 2.6, -2.6, ...giro], 120) && !allIngresso(piccola)) {
    scavo = T.ripiego;
    if (!posa(piccola, giro, 120)) allIngresso(piccola);
    scavo = T.scavo;
  }
  if (rnd() < S.fabbro && !allIngresso({ tipo: 'fabbro' }) && grande) posa({ tipo: 'fabbro', variante: 'fabbroPiccolo' }, [2.4, -2.4, 0.9, -0.9], 80);
  // Servizi: ognuno con la sua probabilità, almeno `minimo` (a caso fra quelli non usciti).
  const servizi = Object.keys(S.servizi).filter((t) => rnd() < S.servizi[t]);
  const resto = Object.keys(S.servizi).filter((t) => !servizi.includes(t));
  while (servizi.length < S.minimo && resto.length) servizi.push(resto.splice(Math.floor(rnd() * resto.length), 1)[0]);
  for (const t of servizi) posa({ tipo: t }, [2.4, -2.4, 0.9, -0.9, 2.9, -2.9], 40);
  const nCase = V.case[0] + Math.floor(rnd() * (V.case[1] - V.case[0] + 1));
  const tipoCasa = () => { let x = rnd(), t = 'bassa'; for (const [k, p] of Object.entries(PIANTA.tipi[grande ? 'villaggio' : 'frazione'])) { t = k; if ((x -= p) < 0) break; } return t; };
  let nc = 0;
  // Case attorno alla piazza.
  const nA = V.attorno[0] + Math.floor(rnd() * (V.attorno[1] - V.attorno[0] + 1));
  for (let k = 0, f = 0; k < 10 && f < nA; k++) {
    const a = (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 1.9);
    if (sullaPiazza({ casa: rnd() < 0.5 ? 'bassa' : grande ? 'schiera' : 'bassa' }, ruota(lontano, a))) { f++; nc++; }
  }
  for (let k = 0; k < PIANTA.tentativi && nc < nCase && vieCase.length; k++) {
    const e = { casa: tipoCasa() };
    if (k < PIANTA.tentativi * 0.7) {
      const w = viaCaso();
      if (lungoVia(e, w, vicinoCentro(w), rnd() < 0.5 ? -1 : 1)) nc++;
    } else {
      // Seconda fila: punto a caso nel nucleo, fronte verso la via più vicina (l'aia dietro).
      const a = rnd() * Math.PI * 2, d = R * PIANTA.nucleo * Math.sqrt(rnd()), c = [Math.cos(a) * d, Math.sin(a) * d];
      let best = null;
      for (const w of vieCase) { const b = vicino(w.punti, c[0], c[1]); if (!best || b.d < best.d) best = b; }
      if (!best || best.d > 35) continue;
      const n = Math.hypot(best.q[0] - c[0], best.q[1] - c[1]) || 1, tw = (rnd() - 0.5) * 2 * PIANTA.torsione;
      const f0 = [(best.q[0] - c[0]) / n, (best.q[1] - c[1]) / n], f = [f0[0] * Math.cos(tw) - f0[1] * Math.sin(tw), f0[0] * Math.sin(tw) + f0[1] * Math.cos(tw)];
      if (posaCasa(e, c, f)) nc++;
    }
  }

  // Almeno due case con la porta anche nella frazione più stretta: lungo la strada che arriva.
  for (let k = 0; k < 4 && nc < 2; k++) if (allIngresso({ casa: 'bassa' })) nc++;
  scavo = T.ripiego;
  for (let k = 0; k < 6 && nc < 2; k++) if (allIngresso({ casa: 'bassa' })) nc++;
  scavo = T.scavo;

  // Nella Carta (cache e pagina) quote e coordinate al centimetro; i terrazzi si ricavano da vie, piazza e lotti
  // (terrazziPianta), così la Carta non li porta due volte.
  // Vicoli senza case (segnalato dall'utente: «una via a U con lo spiazzo intorno resta vuota»): si tolgono, con i loro
  // terrazzi. Una casa sta su un vicolo se il suo centro è entro `PIANTA.vuoto` m dall'asse.
  const tieni = vie.filter((w) => w.rete || w.sentiero || lotti.some((L) => vicino(w.punti, L.c[0], L.c[1]).d < PIANTA.vuoto));
  vie.length = 0; vie.push(...tieni);
  const r2 = (x) => Math.round(x * 100) / 100, pt = (p) => [r2(p[0]), r2(p[1])];
  const pianta = {
    piazza: { c: pt(piazza.c), r: piazza.r, q: r2(piazza.q) },
    vie: vie.map((w) => ({ punti: w.punti.map(pt), largo: w.largo, ...(w.rete ? { rete: true } : {}), ...(w.sentiero ? { sentiero: true } : {}),
      ...(!w.rete && w.h ? { h: w.h.map(r2) } : {}) })),
    lotti: lotti.map((L) => ({ ...(L.tipo ? { tipo: L.tipo } : { casa: L.casa }), ...(L.variante ? { variante: L.variante } : {}), c: pt(L.c), f: [Math.round(L.f[0] * 1e4) / 1e4, Math.round(L.f[1] * 1e4) / 1e4], largo: L.largo, fondo: L.fondo, q: r2(L.q),
      ...(L.cortile ? { cortile: { c: pt(L.cortile.c), a: r2(L.cortile.a), b: r2(L.cortile.b), lato: L.cortile.lato, recinto: L.cortile.recinto } } : {}) })),
  };
  // Raggio entro cui i terrazzi toccano il terreno (scarpate comprese).
  let raggio = R;
  for (const t of terrazziPianta(pianta)) {
    const c = t.t === 1 ? t.b : t.c, e = t.t === 0 ? t.r : t.t === 1 ? t.w : Math.hypot(t.a, t.b);
    raggio = Math.max(raggio, Math.hypot(c[0], c[1]) + e + T.ripiego / PIANTA.scarpata + 2);
  }
  pianta.raggio = Math.ceil(raggio);
  return pianta;
}

/** Terrazzi di una pianta: piazza (t 0, cerchio), pezzi di vicolo (t 1, segmento con quote ai capi), lotti (t 2). */
export function terrazziPianta(p) {
  const T = [{ t: 0, c: p.piazza.c, r: p.piazza.r + PIANTA.piazza.bordo, q: p.piazza.q }];
  const VC = PIANTA.vicolo, B = PIANTA.terrazzo.bordo;
  for (const w of p.vie) {
    if (w.rete || w.sentiero || !w.h) continue;
    for (let i = 1; i < w.punti.length; i++) T.push({ t: 1, a: w.punti[i - 1], b: w.punti[i], qa: w.h[i - 1], qb: w.h[i], w: w.largo / 2 + VC.ripiano });
  }
  for (const L of p.lotti) T.push({ t: 2, c: L.c, s: [-L.f[1], L.f[0]], f: L.f, a: L.largo / 2 + B, b: L.fondo / 2 + B, q: L.q });
  return T;
}

// ─── Terrazzi nel terreno ───────────────────────────────────────────────────
const _indice = new WeakMap(), _terrazzi = new WeakMap();

function indiceVillaggi(carta) {
  const I = new Map(), C = PIANTA.cella;
  for (const s of carta.siti ?? []) {
    const p = s.pianta;
    if (!p) continue;
    _terrazzi.set(p, terrazziPianta(p));
    for (let i = Math.floor((s.x - p.raggio) / C); i <= Math.floor((s.x + p.raggio) / C); i++) {
      for (let j = Math.floor((s.z - p.raggio) / C); j <= Math.floor((s.z + p.raggio) / C); j++) {
        const k = i * 100003 + j;
        if (!I.has(k)) I.set(k, []);
        I.get(k).push(s);
      }
    }
  }
  return I;
}

/**
 * Distanza (m) del punto dal centro del villaggio in cui cade, in unità del suo raggio di pianta: { d, r } scritto in
 * `out`, d = Infinity fuori da ogni villaggio. Per la rampa fra le strade (strade.js, spianaStrade), che nei villaggi
 * lascia i terrazzi come sono.
 */
export function villaggioIn(carta, x, z, out = { d: Infinity, r: 0 }) {
  out.d = Infinity;
  let I = _indice.get(carta);
  if (!I) { I = indiceVillaggi(carta); _indice.set(carta, I); }
  const l = I.size ? I.get(Math.floor(x / PIANTA.cella) * 100003 + Math.floor(z / PIANTA.cella)) : null;
  if (!l) return out;
  for (const s of l) {
    const u = x - s.x, v = z - s.z, r = s.pianta.raggio;
    if (u * u + v * v > r * r) continue;
    out.d = Math.sqrt(u * u + v * v); out.r = r;
    return out;
  }
  return out;
}

/**
 * Quota h del punto (x, z) del mondo con i terrazzi dei villaggi: dentro un terrazzo (piazza, vicolo, lotto) la sua
 * quota, attorno scarpate a PIANTA.scarpata; fuori dai villaggi h. In quotaFinale prima delle strade, che restano
 * sopra (la via principale è la strada della rete, col suo ripiano).
 */
export function spianaVillaggi(carta, x, z, h) {
  let I = _indice.get(carta);
  if (!I) { I = indiceVillaggi(carta); _indice.set(carta, I); }
  if (!I.size) return h;
  const l = I.get(Math.floor(x / PIANTA.cella) * 100003 + Math.floor(z / PIANTA.cella));
  if (!l) return h;
  for (const s of l) {
    const u = x - s.x, v = z - s.z, r = s.pianta.raggio;
    if (u * u + v * v > r * r) continue;
    return spianaPianta(_terrazzi.get(s.pianta), u, v, h);  // i villaggi distano più di un chilometro: al più uno
  }
  return h;
}

/** Quota con i terrazzi di una pianta, in coordinate locali (u, v). */
export function spianaPianta(T, u, v, h) {
  const S = PIANTA.scarpata;
  let lo = -Infinity, hi = Infinity;
  for (let k = 0; k < T.length; k++) {
    const e = T[k];
    let d, q = e.q;
    if (e.t === 0) d = Math.hypot(u - e.c[0], v - e.c[1]) - e.r;
    else if (e.t === 1) {
      const ax = e.a[0], az = e.a[1], vx = e.b[0] - ax, vz = e.b[1] - az, l2 = vx * vx + vz * vz || 1;
      const t = clamp(((u - ax) * vx + (v - az) * vz) / l2, 0, 1);
      d = Math.hypot(u - ax - vx * t, v - az - vz * t) - e.w;
      q = e.qa + (e.qb - e.qa) * t;
    } else {
      const du = u - e.c[0], dv = v - e.c[1];
      const x = Math.abs(du * e.s[0] + dv * e.s[1]) - e.a, y = Math.abs(du * e.f[0] + dv * e.f[1]) - e.b;
      d = x > 0 || y > 0 ? Math.hypot(Math.max(x, 0), Math.max(y, 0)) : Math.max(x, y);
    }
    if (d <= 0) return q;
    const a = q - d * S, b = q + d * S;
    if (a > lo) lo = a;
    if (b < hi) hi = b;
  }
  if (lo > hi) return (lo + hi) / 2;
  return h < lo ? lo : h > hi ? hi : h;
}
