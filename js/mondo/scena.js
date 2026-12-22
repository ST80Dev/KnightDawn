// Knight Dawn — blocco di terreno di una Scena ricavato dalla Carta (M6, passo 3).
// Modulo ES senza grafica né DOM.
//
// La quota di un punto del mondo è una funzione pura delle sue coordinate (e del seme): blocchi vicini
// combaciano senza giunture, e una Scena si rigenera identica senza salvare il terreno.
//   quota = Carta interpolata (B-spline cubica sui centri delle celle da 1 km: liscia, senza pieghe a
//           griglia) + dettaglio su più scale (fBm «eroso»), con ampiezza che cresce con la quota.
//
// Coordinate del mondo: metri; x verso est dal bordo ovest della Carta, z verso sud dal bordo nord.
// La cella (c, r) della Carta copre [c·cella, (c+1)·cella] × [r·cella, (r+1)·cella].
// Il blocco usa coordinate locali centrate sul suo centro (vedi docs/ESPLORAZIONE_3D.md, Coordinate).

import { gradienteD, derivaSeme, smoothstep, ridged, completa, fbm, hash2 } from './rumore.js';
import { ACQUA, BIOMA, profiloMassicci } from './carta.js';
import { tracciaPercorso, lettoMonotono, PERCORSO } from './fiumi.js';
import { spianaStrade, raffinaStrade, raffinaStradeAPezzi, stradeBlocco, attraversamentiBlocco, trattiStrade, distanzaStrada, STRADE } from './strade.js';   // import circolare: usate solo dentro le funzioni
import { spianaVillaggi } from './villaggi.js';   // import circolare: usata solo dentro le funzioni

export const SCENA = { lato: 2000, celle: 256 };   // 2×2 km, 257×257 vertici (come Tavullia)

// Dettaglio: lunghezza d'onda della prima ottava (m), ottave, ampiezza in funzione della quota.
const DETTAGLIO = {
  lunghezza: 1400, ottave: 6, guadagno: 0.5,
  // Ampiezza (m) in funzione della quota h della Carta: bassa in pianura, poi cresce forte dalla fascia
  // collinare (valli e crinali come a Tavullia: ~100 m di fondo valle ogni 500–800 m).
  // Tetto: oltre ~1300 m non cresce più (montagne percorribili a tratti, non pareti ovunque).
  ampiezza: { base: 8, perMetro: 0.05, collina: 0.32, rampa: [120, 420], massimo: 480, fondale: 1.5 },
  // Forma della Carta (passo 6, dopo la prova): l'ampiezza non cresce più con la sola quota oltre `tetto` m
  // (in pedemonte era ~415 m, un labirinto di gobbe uguale ovunque); cresce con il rilievo locale della Carta
  // (dislivello nelle 3×3 celle attorno, × perRilievo) ed è piena sulle creste, ridotta a `valle` nei fondovalle.
  forma: { tetto: 600, perRilievo: 0.3, valle: 0.65, cresta: 0.5 },
  // Montagna: oltre la rampa (quota della Carta) torna a crescere fino a `extra` m in più, piena sulle creste:
  // vette e crinali aspri, fondovalle percorribili.
  montagna: { rampa: [1200, 2200], extra: 220 },
  // Versanti lunghi in montagna (come Alpi e Montagne Rocciose): salendo di quota le ottave fini (350, 175, 88,
  // 44 m) si spengono di questa parte; la forma la fanno le scale grandi (1,4 km e 700 m). Con le ottave fini
  // piene la montagna era un «mare di schiuma» di gobbe e conche ogni 100–200 m.
  versanti: { quota: [600, 1500], spegni: [0, 0, 0.6, 0.88, 0.94, 0.97] },
  // Gruppi montuosi (Carta: massicci): torri con pareti sopra ghiaioni; pareti e cime un po' frastagliate.
  massicci: { frastaglio: 40, lunghezza: 260, ottave: 2, liscio: 0.7, strati: 14 },
  erosione: 1.0,                // quanto la pendenza accumulata smorza le ottave fini
};

// Rotazione tra un'ottava e l'altra (costanti esatte: 0,8 e 0,6), così le griglie non si allineano.
const RC = 0.8, RS = 0.6;

// Laghi in quota: nella B-spline il fondo del lago (anche 200 m sotto il livello) trascinava in basso le rive
// fino a ~1 km, e l'acqua restava sospesa sopra una riva più bassa del livello. Si leviga una quota in cui le
// celle di lago valgono il livello, poi si toglie la profondità del lago interpolata tra le celle: a riva il
// terreno resta quello dei dintorni, al centro del lago torna il fondo.
const _liscia = new WeakMap();
function quoteLisce(carta) {
  let q = _liscia.get(carta);
  if (q) return q;
  const { quota, acque, livelloAcqua } = carta;
  const base = Float32Array.from(quota), fondo = new Float32Array(quota.length);
  if (acque) {
    for (let i = 0; i < quota.length; i++) {
      if (acque[i] === ACQUA.LAGO) { base[i] = livelloAcqua[i]; fondo[i] = livelloAcqua[i] - quota[i]; }
    }
  }
  if (carta.mare) correggiCosta(carta, base);
  q = { base, fondo };
  _liscia.set(carta, q);
  return q;
}

// La B-spline cubica non interpola: al centro di una cella vale 4/9 della cella e il resto delle vicine. Un braccio
// di mare largo 1–2 km (celle a −40 m) fra terre a 100–200 m saliva sopra lo zero: nella Scena era terra, sulla
// Carta mare, e la Carta non lasciava sceglierlo [segnalato dall'utente]. Comanda la Carta: si abbassano i punti di
// controllo del mare (e si alzano quelli della terra) finché al centro di ogni cella il segno è quello della Carta.
const COSTA_SCENA = { mare: 15, terra: 3, giri: 12 };   // m sotto/sopra lo zero al centro della cella

function correggiCosta(carta, base) {
  const { cols, rows, mare } = carta, K = COSTA_SCENA, W = [1 / 6, 4 / 6, 1 / 6];
  const valore = (x, y) => {
    let s = 0;
    for (let b = -1; b <= 1; b++) {
      const j = specchio(y + b, rows);
      for (let a = -1; a <= 1; a++) s += W[a + 1] * W[b + 1] * base[j * cols + specchio(x + a, cols)];
    }
    return s;
  };
  for (let giro = 0; giro < K.giri; giro++) {
    let cambiate = 0;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x, v = valore(x, y);
        // Si corregge di poco più del necessario (le vicine si muovono anch'esse): converge in pochi giri.
        if (mare[i] && v > -K.mare) { base[i] -= 1.2 * (v + K.mare) / (W[1] * W[1]); cambiate++; }
        else if (!mare[i] && v < K.terra) { base[i] += 1.2 * (K.terra - v) / (W[1] * W[1]); cambiate++; }
      }
    }
    if (!cambiate) break;
  }
}

/**
 * Indice di cella riflesso ai bordi della Carta: oltre il confine il terreno prosegue a specchio (terre
 * selvagge, invalicabili), invece di ripetere all'infinito l'ultima cella (con il mondo di 120×90 km e
 * l'orizzonte a 110 km il bordo si vede quasi sempre: ripetuto, era una striscia piatta e innaturale).
 */
export function specchio(i, n) {
  const p = 2 * n, r = ((i % p) + p) % p;
  return r < n ? r : p - 1 - r;
}

/**
 * Modalità reale (js/mondo/reale.js): rilievo vero dalla griglia fine (`carta.rilievoFine`, 62,5 m), interpolato con
 * Catmull-Rom (passa per i punti: le cime restano alla loro quota). Oltre il bordo, a specchio come la Carta.
 */
function quotaFine(R, x, z) {
  const L = (R.nx - 1) * R.passo, A = (R.nz - 1) * R.passo;
  if (x < -OLTRE.specchio || z < -OLTRE.specchio || x > L + OLTRE.specchio || z > A + OLTRE.specchio) return quotaOltre(R, x, z, L, A);
  let h = R.tessere ? quotaTessere(R.tessere, x, z) : NaN;
  if (h !== h) h = quotaGriglia(R, x, z);
  return R.laghi ? fondoLaghi(R.laghi, x, z, h) : h;
}

/**
 * Oltre il bordo della regione reale (richiesta dell'utente, 17/12/2026: niente rilievo a specchio all'orizzonte): un rilievo
 * generico coerente con quello vicino al confine. Nei primi `specchio` m resta lo specchio (le quote che il generatore
 * legge appena fuori non cambiano); poi, fino a `specchio + raccordo`, si passa a quota media ± dislivello dei dintorni
 * del punto di confine più vicino (media e scarto della griglia su `raggio` m), mosso da creste (ridged) lunghe
 * `lunghezza` m. Al mare il dislivello è nullo e il fondale continua; in montagna continuano le creste. Solo orizzonte:
 * il cavaliere non ci arriva.
 */
export const OLTRE = { specchio: 2000, raccordo: 4000, raggio: 8000, cella: 1000, lunghezza: 7000, ottave: 4, ampiezza: 1.3,
  creste: { media: 0.527, scarto: 0.192 }, seme: 0x51a7e, terra: 2 };
const _oltre = new WeakMap();
/** Media e scarto delle quote della griglia attorno a ogni cella da OLTRE.cella m (somma su finestra quadrata). */
function statisticheOltre(R) {
  let S = _oltre.get(R);
  if (S) return S;
  const k = Math.max(1, Math.round(OLTRE.cella / R.passo)), nx = Math.ceil(R.nx / k), nz = Math.ceil(R.nz / k);
  const somma = new Float64Array(nx * nz), quad = new Float64Array(nx * nz), conta = new Float64Array(nx * nz);
  for (let r = 0; r < R.nz; r++) for (let c = 0; c < R.nx; c++) {
    const h = R.h[r * R.nx + c], i = Math.floor(r / k) * nx + Math.floor(c / k);
    somma[i] += h; quad[i] += h * h; conta[i]++;
  }
  const w = Math.round(OLTRE.raggio / OLTRE.cella), media = new Float32Array(nx * nz), scarto = new Float32Array(nx * nz);
  for (let r = 0; r < nz; r++) for (let c = 0; c < nx; c++) {
    let a = 0, b = 0, n = 0;
    for (let j = Math.max(0, r - w); j <= Math.min(nz - 1, r + w); j++) for (let i = Math.max(0, c - w); i <= Math.min(nx - 1, c + w); i++) {
      const o = j * nx + i; a += somma[o]; b += quad[o]; n += conta[o];
    }
    const m = a / n;
    media[r * nx + c] = m; scarto[r * nx + c] = Math.sqrt(Math.max(0, b / n - m * m));
  }
  S = { nx, nz, passo: k * R.passo, media, scarto };
  _oltre.set(R, S);
  return S;
}
function quotaOltre(R, x, z, L, A) {
  const cx = Math.min(L, Math.max(0, x)), cz = Math.min(A, Math.max(0, z));
  const d = Math.hypot(x - cx, z - cz);
  // Lo specchio al bordo del tratto di raccordo (come prima): continuo con quello che il generatore vede appena fuori.
  const t = smoothstep(OLTRE.specchio, OLTRE.specchio + OLTRE.raccordo, d);
  const sx = cx + (x - cx) * Math.min(1, OLTRE.specchio / (d || 1)), sz = cz + (z - cz) * Math.min(1, OLTRE.specchio / (d || 1));
  const hs = t < 1 ? quotaGriglia(R, sx, sz) : 0;
  if (t <= 0) return hs;
  const S = statisticheOltre(R);
  const u = Math.min(S.nx - 1.001, Math.max(0, cx / S.passo - 0.5)), v = Math.min(S.nz - 1.001, Math.max(0, cz / S.passo - 0.5));
  const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, o = j0 * S.nx + i0;
  const bil = (G) => (G[o] * (1 - fu) + G[o + 1] * fu) * (1 - fv) + (G[o + S.nx] * (1 - fu) + G[o + S.nx + 1] * fu) * fv;
  const C = OLTRE.creste, n = (ridged(x, z, OLTRE.seme, OLTRE.lunghezza, OLTRE.ottave) - C.media) / C.scarto;
  // Mare al confine: il fondale continua piatto (le creste darebbero isole davanti alla costa).
  const h0 = quotaGriglia(R, cx, cz);
  // Terra al confine: resta terra (sotto lo zero si leggerebbe mare in mezzo alla pianura).
  const hg = h0 < 0 ? Math.min(h0, bil(S.media)) : Math.max(OLTRE.terra, bil(S.media) + OLTRE.ampiezza * bil(S.scarto) * n);
  return hs * (1 - t) + hg * t;
}

// Laghi fini della modalità reale (Montedoglio, Ridracoli, Mercatale…: più piccoli di una cella della Carta). Il modello
// di superficie dà la superficie dell'acqua: il fondo si scava qui, `pendenza` m per metro dalla riva, fino a `massimo`.
const LAGHI_FINI = { pendenza: 0.15, massimo: 30, riva: 0.5, orlo: 0.3 };
const _dl = { d: 0, lago: null };
/** Distanza dalla riva (m, interpolata; ≤ 0 fuori) e lago nel punto: in _dl. */
// Indice dei laghi per quadrati di `INDICE_LAGHI` m (i laghi veri sono ~150: distanzaLago si chiama a ogni quota).
const INDICE_LAGHI = 2000, _indiceLaghi = new WeakMap(), _nessuno = [];
function laghiVicini(L, x, z) {
  if (L.length < 16) return L;
  let I = _indiceLaghi.get(L);
  if (!I) {
    I = new Map();
    for (const l of L) {
      const i0 = Math.floor(l.x0 / INDICE_LAGHI), i1 = Math.floor((l.x0 + (l.nx - 1) * l.passo) / INDICE_LAGHI);
      const j0 = Math.floor(l.z0 / INDICE_LAGHI), j1 = Math.floor((l.z0 + (l.nz - 1) * l.passo) / INDICE_LAGHI);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = (j + 1000) * 4096 + i + 1000;
        let v = I.get(k); if (!v) I.set(k, v = []); v.push(l);
      }
    }
    _indiceLaghi.set(L, I);
  }
  return I.get((Math.floor(z / INDICE_LAGHI) + 1000) * 4096 + Math.floor(x / INDICE_LAGHI) + 1000) ?? _nessuno;
}
function distanzaLago(L0, x, z) {
  _dl.d = -1; _dl.lago = null;
  const L = laghiVicini(L0, x, z);
  for (let k = 0; k < L.length; k++) {
    const l = L[k], u = (x - l.x0) / l.passo, v = (z - l.z0) / l.passo;
    if (u < 0 || v < 0 || u > l.nx - 1 || v > l.nz - 1) continue;
    const i0 = Math.min(l.nx - 2, Math.floor(u)), j0 = Math.min(l.nz - 2, Math.floor(v)), fu = u - i0, fv = v - j0, D = l.d;
    const o = j0 * l.nx + i0;
    const d = (D[o] * (1 - fu) + D[o + 1] * fu) * (1 - fv) + (D[o + l.nx] * (1 - fu) + D[o + l.nx + 1] * fu) * fv;
    _dl.d = (d - LAGHI_FINI.riva) * l.passo; _dl.lago = l;
    if (_dl.d > 0) return _dl;
  }
  return _dl;
}
function fondoLaghi(L, x, z, h) {
  distanzaLago(L, x, z);
  if (!(_dl.d > 0)) return h;
  const fondo = _dl.lago.livello - Math.min(LAGHI_FINI.massimo, 0.5 + LAGHI_FINI.pendenza * _dl.d);
  return h < fondo ? h : fondo;
}

function quotaGriglia(R, x, z) {
  const u = x / R.passo, v = z / R.passo, i0 = Math.floor(u), j0 = Math.floor(v), tu = u - i0, tv = v - j0;
  const wu = pesiCR(tu, _wu), wv = pesiCR(tv, _wv), H = R.h;
  let somma = 0;
  for (let b = 0; b < 4; b++) {
    const j = specchio(j0 - 1 + b, R.nz) * R.nx;
    let riga = 0;
    for (let a = 0; a < 4; a++) riga += wu[a] * H[j + specchio(i0 - 1 + a, R.nx)];
    somma += wv[b] * riga;
  }
  return somma;
}
const _wu = [0, 0, 0, 0], _wv = [0, 0, 0, 0];

/**
 * Dettaglio delle Scene (31,25 m, tessere da 8 km di js/mondo/reale.js), Catmull-Rom come quotaFine. NaN se manca
 * una delle tessere che servono (non ancora scaricata, o di solo mare): allora vale la griglia da 62,5 m.
 */
function quotaTessere(T, x, z) {
  const u = x / T.passo, v = z / T.passo, i0 = Math.floor(u), j0 = Math.floor(v), tu = u - i0, tv = v - j0;
  const wu = pesiCR(tu, _wu), wv = pesiCR(tv, _wv), k = T.k;
  // Caso comune: i 4×4 punti stanno in una sola tessera (anche sul suo bordo, che è in comune con la vicina).
  const c = Math.min(T.colonne - 1, Math.floor(i0 / k)), r = Math.min(T.righe - 1, Math.floor(j0 / k));
  const t = r * T.colonne + c, G = T.griglie[t];
  if (G && i0 - 1 >= c * k && j0 - 1 >= r * k) {
    const nx = T.nx[t], nz = G.length / nx, li = i0 - 1 - c * k, lj = j0 - 1 - r * k;
    if (li + 3 < nx && lj + 3 < nz) {
      let somma = 0;
      for (let b = 0; b < 4; b++) {
        const o = (lj + b) * nx + li;
        somma += wv[b] * (wu[0] * G[o] + wu[1] * G[o + 1] + wu[2] * G[o + 2] + wu[3] * G[o + 3]);
      }
      return somma;
    }
  }
  let somma = 0;                                  // a cavallo di più tessere o del bordo della Carta
  for (let b = 0; b < 4; b++) {
    const gj = specchio(j0 - 1 + b, T.nZ), rr = Math.min(T.righe - 1, Math.floor(gj / k));
    let riga = 0;
    for (let a = 0; a < 4; a++) {
      const gi = specchio(i0 - 1 + a, T.nX), cc = Math.min(T.colonne - 1, Math.floor(gi / k)), tt = rr * T.colonne + cc;
      const H = T.griglie[tt];
      if (!H) return NaN;
      riga += wu[a] * H[(gj - rr * k) * T.nx[tt] + gi - cc * k];
    }
    somma += wv[b] * riga;
  }
  return somma;
}
function pesiCR(t, w) {
  const t2 = t * t, t3 = t2 * t;
  w[0] = (-t3 + 2 * t2 - t) / 2; w[1] = (3 * t3 - 5 * t2 + 2) / 2; w[2] = (-3 * t3 + 4 * t2 + t) / 2; w[3] = (t3 - t2) / 2;
  return w;
}

/** Quota della Carta interpolata con una B-spline cubica (m), nel punto (x, z) del mondo. */
export function quotaCarta(carta, x, z) {
  if (carta.rilievoFine) return quotaFine(carta.rilievoFine, x, z);
  const { cols, rows, cella } = carta;
  const { base, fondo } = quoteLisce(carta);
  const u = x / cella - 0.5, v = z / cella - 0.5;
  const i0 = Math.floor(u), j0 = Math.floor(v);
  const tu = u - i0, tv = v - j0;
  const wu = pesi(tu), wv = pesi(tv);
  let somma = 0;
  for (let b = 0; b < 4; b++) {
    const j = specchio(j0 - 1 + b, rows);
    let riga = 0;
    for (let a = 0; a < 4; a++) {
      const i = specchio(i0 - 1 + a, cols);
      riga += wu[a] * base[j * cols + i];
    }
    somma += wv[b] * riga;
  }
  // Profondità dei laghi, bilineare tra i centri delle celle (le stesse dell'indicatore «lago»).
  for (let b = 0; b < 2; b++) {
    const j = specchio(j0 + b, rows);
    for (let a = 0; a < 2; a++) {
      const i = specchio(i0 + a, cols);
      const f = fondo[j * cols + i];
      if (f > 0) somma -= f * (a ? tu : 1 - tu) * (b ? tv : 1 - tv);
    }
  }
  return somma;
}

// Forma della Carta per cella: dislivello nelle 3×3 celle attorno e convessità (quota meno la media delle
// 5×5 attorno: > 0 sulle creste, < 0 nei fondovalle). Interpolate bilineari tra i centri delle celle.
const _forma = new WeakMap();
const _f = { rilievo: 0, convesso: 0 };
function formaCarta(carta, x, z) {
  const { cols, rows, cella } = carta;
  let F = _forma.get(carta);
  if (!F) {
    const q = quoteLisce(carta).base;
    const ril = new Float32Array(cols * rows), conv = new Float32Array(cols * rows);
    const Q = (i, j) => q[Math.min(rows - 1, Math.max(0, j)) * cols + Math.min(cols - 1, Math.max(0, i))];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let mn = Infinity, mx = -Infinity, s = 0;
        for (let b = -2; b <= 2; b++) {
          for (let a = -2; a <= 2; a++) {
            const v = Q(i + a, j + b);
            s += v;
            if (a >= -1 && a <= 1 && b >= -1 && b <= 1) { if (v < mn) mn = v; if (v > mx) mx = v; }
          }
        }
        ril[j * cols + i] = Math.max(0, mx - mn);
        conv[j * cols + i] = q[j * cols + i] - s / 25;
      }
    }
    F = { ril, conv };
    _forma.set(carta, F);
  }
  const u = x / cella - 0.5, v = z / cella - 0.5;
  const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
  let r = 0, c = 0;
  for (let b = 0; b < 2; b++) {
    const j = specchio(j0 + b, rows);
    for (let a = 0; a < 2; a++) {
      const i = specchio(i0 + a, cols);
      const w = (a ? fu : 1 - fu) * (b ? fv : 1 - fv);
      r += w * F.ril[j * cols + i]; c += w * F.conv[j * cols + i];
    }
  }
  _f.rilievo = r; _f.convesso = c;
  return _f;
}

function pesi(t) {
  const t2 = t * t, t3 = t2 * t, s = 1 - t;
  return [s * s * s / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6];
}

const _n = [0, 0, 0];

/**
 * fBm «eroso» (alla maniera di I. Quílez): ogni ottava è divisa per (1 + |gradiente accumulato|²),
 * così sui versanti ripidi il dettaglio fine si smorza e il rilievo prende valli lisce e creste nette.
 * Risultato circa in [−1, 1].
 * `pesi` (facoltativo): peso di ogni ottava, 0…1. L'orizzonte spegne le ottave fini con la distanza; senza
 * pesi il calcolo è identico a quello del blocco della Scena (le quote al bordo coincidono).
 */
function fbmEroso(x, z, seed, pesi = null) {
  const D = DETTAGLIO;
  let px = x / D.lunghezza, pz = z / D.lunghezza;
  let somma = 0, amp = 1, norma = 0, dx = 0, dz = 0;
  for (let o = 0; o < D.ottave; o++) {
    const p = pesi ? pesi[o] : 1;
    if (p > 0) {
      gradienteD(px, pz, (seed + Math.imul(o, 0x9e3779b9)) | 0, _n);
      dx += _n[1] * amp; dz += _n[2] * amp;
      const c = amp * _n[0] / (1 + D.erosione * (dx * dx + dz * dz));
      somma += pesi ? c * p : c;
    }
    norma += amp;
    amp *= D.guadagno;
    const qx = (RC * px - RS * pz) * 2, qz = (RS * px + RC * pz) * 2;   // ruota e raddoppia
    px = qx + 1.7; pz = qz - 3.1;
  }
  return (somma / norma) * 1.8;
}

/** Numero di ottave del dettaglio e loro lunghezze d'onda (m), per chi le spegne con la distanza. */
export const OTTAVE_DETTAGLIO = Array.from({ length: DETTAGLIO.ottave }, (_, o) => DETTAGLIO.lunghezza / 2 ** o);

/**
 * Quota (m) del mondo generato nel punto (x, z), in metri del mondo.
 * `pesi`: vedi fbmEroso (solo per l'orizzonte; il blocco della Scena non li passa).
 */
export function quotaMondo(carta, x, z, seedDettaglio = derivaSeme(carta.seme, 101), pesi = null) {
  const h = quotaCarta(carta, x, z);
  if (carta.rilievoFine) return h;           // modalità reale: il rilievo è quello vero (dettaglio sotto i 30 m: passo c)
  const A = DETTAGLIO.ampiezza, Fo = DETTAGLIO.forma;
  // Sulla costa il dettaglio resta pieno: su un pendio così dolce sposta la riva di ~100 m e la rende
  // irregolare (insenature, lingue di terra). Verso il largo si spegne.
  let ampiezza;
  if (h > 0) {
    const hq = Math.min(h, Fo.tetto);
    const { rilievo, convesso } = formaCarta(carta, x, z);
    // Cresta o fondovalle: quanto la Carta sta sopra la media dei dintorni, rispetto al rilievo locale.
    const cresta = smoothstep(-Fo.cresta, Fo.cresta, convesso / (rilievo + 20));
    ampiezza = Math.min(A.massimo, A.base + A.perMetro * hq + A.collina * hq * smoothstep(A.rampa[0], A.rampa[1], hq)
      + Fo.perRilievo * rilievo + DETTAGLIO.montagna.extra * smoothstep(DETTAGLIO.montagna.rampa[0], DETTAGLIO.montagna.rampa[1], h))
      * (Fo.valle + (1 - Fo.valle) * cresta);
  } else if (h > -60) {
    // Sotto lo zero l'ampiezza parte da quella della terra a quota 0 nello stesso punto e cala verso il fondale: prima
    // partiva da `base` e sulla costa grossa della Carta (quota 0) il rilievo fine saltava di colpo, fino a 12 m in un
    // metro (segnalato dall'utente, seme 566987 a 48,78 · 61,32 km: «una fossa scavata sotto l'acqua» parallela alla
    // riva, con il bordo netto, fra la costa grossa e la riva vera).
    const { rilievo, convesso } = formaCarta(carta, x, z);
    const cresta = smoothstep(-Fo.cresta, Fo.cresta, convesso / (rilievo + 20));
    const terra0 = Math.min(A.massimo, A.base + Fo.perRilievo * rilievo) * (Fo.valle + (1 - Fo.valle) * cresta);
    ampiezza = A.fondale + (terra0 - A.fondale) * smoothstep(-60, 0, h);
  } else ampiezza = A.fondale;
  let gruppo = 0, liscio = 1;
  if (carta.massicci && carta.massicci.length && h > 0) {
    const p = profiloMassicci(carta.massicci, x / 1000, z / 1000, _massiccio);
    if (p.a > 0) {
      const K = DETTAGLIO.massicci;
      // Frastaglio solo su pareti e cime (d < 1): i ghiaioni restano lisci e percorribili.
      const roccia = 1 - smoothstep(0.9, 1.05, p.d);
      const filo = K.frastaglio * (ridged(x, z, seedDettaglio ^ 0x6a09e667, K.lunghezza, K.ottave) - 0.3) * roccia
        * (pesi ? pesi[2] : 1);
      gruppo = p.altezza + filo;
      // Strati sulle pareti (passo 3, decisione dell'utente: rilievo duro anche in montagna, solo sulla roccia nuda):
      // gradoni orizzontali di `strati` m, ripiano e scalino, solo dove c'è parete (roccia), non su ghiaioni e forcelle.
      if (roccia > 0 && K.strati) {
        const S = K.strati, k = Math.floor(gruppo / S), f = gruppo / S - k;
        gruppo += roccia * (1 - p.forcella) * 0.6 * (S * (k + smoothstep(0.55, 1, f)) - gruppo);
      }
      // Sui ghiaioni e nelle forcelle il rilievo fine si smorza: piede liscio, sella netta.
      liscio = 1 - K.liscio * Math.max(p.forcella, smoothstep(1.9, 1.2, p.d) * (1 - roccia));
    }
  }
  // Pesi delle ottave: quelli del chiamante (orizzonte) per la distanza, e in montagna i versanti lunghi.
  let p = pesi;
  const V = DETTAGLIO.versanti, m = h > 0 ? smoothstep(V.quota[0], V.quota[1], h) : 0;
  if (m > 0) {
    p = _pesiMonte;
    for (let o = 0; o < V.spegni.length; o++) p[o] = (pesi ? pesi[o] : 1) * (1 - m * V.spegni[o]);
  }
  const hf = h + liscio * ampiezza * fbmEroso(x, z, seedDettaglio, p) + gruppo;
  return alluvione(carta, x, z, h > 0 ? rilievoLanda(carta, x, z, hf) : hf);
}

// ─── Piane alluvionali (ACQUE, passo 2) ──────────────────────────────────────────────────────────────────────────────
// Richiesta dell'utente (foto del fiume Serrano): un'ampia piana lungo i fiumi lenti, da cui i rilievi si alzano con un piede
// netto, senza colline di raccordo. Misurato: piane larghe entro 3 km da un punto 300 m più alto ~1 %, dal bordo della piana
// al +300 m ~4 km in tutti i semi. Due varianti provate in Node (`modo`): «riempi» (il fondovalle si colma di alluvioni fino a
// un livello L: h' = max(h, L), i versanti più alti restano com'erano e il piede è dove entrano nella piana) e «abbassa» (il
// terreno scende al fondovalle dentro una fascia, bordo di `bordo` m). Campo L su una griglia di `passo` m calcolato una volta
// dai fiumi della Carta (bacino ≥ `bacino` km², pendenza < `pendenza`, quota < `quota` m). «riempi»: L = letto + `sopra`
// (bacino), non crescente lungo il corso, piatto entro `piatta`(bacino) km dall'asse, poi scende del `scesa`. «abbassa»: L =
// letto + 1 m entro `piatta`, bordo di `bordo` m, solo fino a `taglio` m sopra il fondo. Scelta (10 semi): «abbassa» con
// taglio 80 m (piane larghe vicino a un rilievo dall'1 % al 12–14 %; «riempi» 2–3 %).
export const ALLUVIONI = {
  modo: 'abbassa', passo: 250, bacino: 150, pendenza: 0.012, quota: 900,
  sopra: { base: 8, perRadice: 0.5, max: 40 },           // m sopra il letto della Carta: ~14 m a 150 km², ~33 m a 2500
  // Piane più strette e più mosse (richiesta dell'utente: «diminuisci l'estensione delle piane piatte e riporta pendenze
  // varie»): prima ~1,2–3 km di fondo piano per lato e spianato fino a 80 m sopra il fondo.
  piatta: { base: 0.3, perRadice: 0.025, max: 1.6 },      // km: ~0,6 km a 150 km², ~1,5 km a 2500
  scesa: 0.06, morbido: 2,                               // pendenza oltre la fascia piatta; m del raccordo (max morbido)
  bordo: 250,                                            // m: bordo della fascia per «abbassa»
  taglio: 45,                                            // m: «abbassa» solo fin qui sopra il fondo (0 = sempre)
  sopraFiume: 1,                                         // m: la piana sopra il fondo del fiume
  // Pendenza trasversale (segnalato dall'utente: fiumi paralleli e dritti per decine di km nelle piane): la piana sale di
  // `laterale` m/m allontanandosi dal fiume, così gli affluenti che vi entrano scendono verso di esso e confluiscono, invece di
  // correre paralleli sul piano inclinato solo lungo l'asse.
  laterale: 0.015, alza: 3,
  mossa: { metri: 4, lunghezza: 1400, varia: 0.6 },      // ondulazione della piana lontano dal fiume; pendenza laterale ±60 %
};

/** Campo delle alluvioni (una volta per Carta, dai fiumi della Carta): carta.alluvioni = { passo, nx, nz, L, w }. */
export function preparaAlluvioni(carta) {
  if (carta.alluvioni !== undefined) return carta.alluvioni;
  carta.alluvioni = null;
  if (carta.rilievoFine || !carta.fiumi || carta.fiumiFini) return null;
  const A = ALLUVIONI, P = A.passo, C = carta.cella;
  const nx = Math.round(carta.cols * C / P) + 1, nz = Math.round(carta.rows * C / P) + 1;
  const L = new Float32Array(nx * nz).fill(-Infinity), W = new Float32Array(nx * nz);
  const D = new Float32Array(nx * nz).fill(Infinity);      // distanza dal punto del fiume che ha dato il livello
  for (const f of carta.fiumi) {
    const m = f.length / 4;
    if (m < 2 || !(f[(m - 1) * 4 + 2] >= A.bacino)) continue;
    // Fondo vero del fiume: il terreno fine lungo il corso (minimo su ±60 m), mai più alto più a valle. Prima si abbassava
    // al letto della Carta, che può stare decine di metri sotto il terreno fine: a valle della piana, dove non si abbassa più,
    // restava una soglia e la piana diventava una conca chiusa (laghi di 443 e 1097 km² nei semi 42424 e 327914, trovati
    // dalla sessione MONDO).
    const ok = new Uint8Array(m), fondo = new Float64Array(m), sk = new Float64Array(m);
    let minimo = Infinity, basso = Infinity, s = 0;
    for (let k = 0; k < m; k++) {
      const x = f[k * 4], y = f[k * 4 + 1], b = f[k * 4 + 2], letto = f[k * 4 + 3];
      if (k) s += Math.hypot(x - f[k * 4 - 4], y - f[k * 4 - 3]);
      sk[k] = s * C;
      fondo[k] = basso;
      if (b < A.bacino || Number.isNaN(letto)) continue;
      let hf = Infinity;
      for (const [ox, oz] of [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]]) hf = Math.min(hf, quotaMondo(carta, x * C + ox, y * C + oz));
      if (hf < basso) basso = hf;
      fondo[k] = basso;
      // pendenza su ~2 km attorno al punto (letto della Carta)
      let j0 = k, j1 = k, d0 = 0, d1 = 0;
      while (j0 > 0 && d0 < 1) { d0 += Math.hypot(f[j0 * 4] - f[j0 * 4 - 4], f[j0 * 4 + 1] - f[j0 * 4 - 3]); j0--; }
      while (j1 < m - 1 && d1 < 1) { d1 += Math.hypot(f[j1 * 4 + 4] - f[j1 * 4], f[j1 * 4 + 5] - f[j1 * 4 + 1]); j1++; }
      const pend = d0 + d1 > 0 ? (f[j0 * 4 + 3] - f[j1 * 4 + 3]) / ((d0 + d1) * C) : 0;
      if (pend < A.pendenza && letto <= A.quota) ok[k] = 1;
    }
    // Piana in pendenza (segnalato dall'utente: «il fiume sta più in alto della piana per tantissimi km»): il fondo, che non
    // risale mai, restava piano a gradini per decine di km, e la discesa minima del letto portava il fiume sopra la piana.
    // In ogni tratto di piana il fondo scende in linea retta (lungo il corso) dal suo capo a monte al suo capo a valle.
    const prof = new Float64Array(m).fill(NaN);
    for (let a = 0; a < m;) {
      if (!ok[a]) { a++; continue; }
      let b = a;
      while (b + 1 < m && ok[b + 1]) b++;
      const L0 = fondo[a], L1 = fondo[b], S0 = sk[a], S1 = sk[b];
      for (let k = a; k <= b; k++) prof[k] = S1 > S0 ? L0 + (L1 - L0) * (sk[k] - S0) / (S1 - S0) : L1;
      a = b + 1;
    }
    for (let k = 0; k < m; k++) {
      if (!ok[k]) continue;
      const x = f[k * 4], y = f[k * 4 + 1], b = f[k * 4 + 2], letto = f[k * 4 + 3];
      const r = Math.sqrt(b);
      const livello = Math.min(minimo, letto + Math.min(A.sopra.max, A.sopra.base + A.sopra.perRadice * r));
      minimo = livello;
      const piatta = Math.min(A.piatta.max, A.piatta.base + A.piatta.perRadice * r) * C;
      const R = A.modo === 'riempi' ? piatta + 1500 : piatta + A.bordo;
      const px = x * C, pz = y * C;
      for (let gz = Math.max(0, Math.floor((pz - R) / P)); gz <= Math.min(nz - 1, Math.ceil((pz + R) / P)); gz++) {
        for (let gx = Math.max(0, Math.floor((px - R) / P)); gx <= Math.min(nx - 1, Math.ceil((px + R) / P)); gx++) {
          const d = Math.hypot(gx * P - px, gz * P - pz);
          if (d > R) continue;
          const i = gz * nx + gx;
          if (A.modo === 'riempi') {
            const v = livello - A.scesa * Math.max(0, d - piatta);
            if (v > L[i]) L[i] = v;
          } else {
            // Il livello del punto del fiume più vicino (prima il più basso della fascia: la piana stava al livello del fiume
            // fino a 4 km più a valle, a gradini).
            const w = 1 - smoothstep(piatta, piatta + A.bordo, d);
            const gxm = gx * P, gzm = gz * P, M = A.mossa;
            const lv = prof[k] + A.sopraFiume + A.laterale * d * (1 + M.varia * fbm(gxm, gzm, carta.seme ^ 0x6a09e6, 3 * M.lunghezza, 2))
              + M.metri * fbm(gxm, gzm, carta.seme ^ 0x3c6ef3, M.lunghezza, 2) * smoothstep(100, 700, d);
            if (w > W[i] + 1e-6 || (w > W[i] - 1e-6 && d < D[i])) { W[i] = Math.max(W[i], w); L[i] = lv; D[i] = d; }
          }
        }
      }
    }
  }
  carta.alluvioni = { passo: P, nx, nz, L, W: A.modo === 'riempi' ? null : W, modo: A.modo };
  return carta.alluvioni;
}

function alluvione(carta, x, z, h) {
  const Al = carta.alluvioni;
  if (!Al) return h;
  const u = x / Al.passo, v = z / Al.passo;
  if (u < 0 || v < 0 || u >= Al.nx - 1 || v >= Al.nz - 1) return h;
  const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, o = j0 * Al.nx + i0, L = Al.L;
  let a = L[o], b = L[o + 1], c = L[o + Al.nx], d = L[o + Al.nx + 1];
  if (a === -Infinity && b === -Infinity && c === -Infinity && d === -Infinity) return h;
  // Nodi senza campo: come il più basso dei vicini (per «riempi» 50 m più sotto: il campo sfuma prima di finire).
  let lo = Infinity;
  if (a > -Infinity && a < lo) lo = a;
  if (b > -Infinity && b < lo) lo = b;
  if (c > -Infinity && c < lo) lo = c;
  if (d > -Infinity && d < lo) lo = d;
  if (Al.modo === 'riempi') lo -= 50;
  if (a === -Infinity) a = lo;
  if (b === -Infinity) b = lo;
  if (c === -Infinity) c = lo;
  if (d === -Infinity) d = lo;
  const lv = (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv;
  if (Al.modo === 'riempi') {
    const k = ALLUVIONI.morbido, t = lv - h;
    if (t <= -k) return h;
    if (t >= k) return lv;
    return h + (t + k) * (t + k) / (4 * k);              // max morbido
  }
  const W = Al.W, w = (W[o] * (1 - fu) + W[o + 1] * fu) * (1 - fv) + (W[o + Al.nx] * (1 - fu) + W[o + Al.nx + 1] * fu) * fv;
  if (w <= 0) return h;
  // Si abbassa solo dove il terreno sta poco sopra il fondo: oltre `taglio` m il versante resta com'era, e nel passaggio
  // (da taglio a 1,5·taglio) il pendio si fa 3 volte più ripido: il piede del rilievo.
  const T = ALLUVIONI.taglio, sopra = h - lv;
  if (T && sopra > T) return h - sopra * w * (1 - smoothstep(T, 1.5 * T, sopra));
  // Al più `alza` m in su: con la pendenza trasversale (`laterale`) il livello lontano dal fiume può superare di molto il
  // terreno, e alzarlo tutto sbarrava le valli laterali al margine della piana (laghi +10–40 %); colmare le conche basse aiuta
  // invece l'acqua a raggiungere il fiume.
  return h + Math.min(ALLUVIONI.alza, lv - h) * w;
}

// ─── Landa (richiesta dell'utente, novembre 2026; prova in Node con l'utente) ─────────────────────────────────────
// Brughiera d'altura come nella foto del Quiraing: non altopiani, ma un misto di poggi erbosi, affioramenti di roccia
// piccoli e grandi con una parete verticale da un lato e la cima raggiungibile dal lato opposto (coda dolce), selle fra
// due affioramenti, conche (i laghetti verranno in un secondo passo). Solo in zone fredde e umide fra 250 e 1100 m,
// senza bosco, palude, neve e ghiaccio, e solo a chiazze (`macchia`, ~12 km): non tutte le caratteristiche ogni 100 m.
// Pochi gruppi alti (80–150 m) su una griglia larga fanno da punti di riferimento. Vicino a rocche e borghi si spegne.
// Solo operazioni dal risultato esatto (niente seni né potenze non intere) e hash su interi: uguale in ogni browser.
export const LANDA = {
  quota: [250, 1100], temperatura: [-4, 9], umidita: 0.5, maschera: [0.2, 0.8],
  macchia: { lunghezza: 12000, soglia: [0.12, 0.3] },
  poggi: { altezza: 28, lunghezze: [380, 220], mossi: 6000 },
  affioramenti: { cella: 800, prob: 0.85, raggio: [250, 600], altezza: [40, 120], gruppi: 5000, alti: 8000 },
  riferimenti: { griglia: 6000, prob: 0.45, numero: [2, 4], raggio: [350, 650], altezza: [80, 150], entro: 1600 },
  verso: [0.8, 0.6],   // direzione media delle pareti (coseno, seno): tutte guardano più o meno dallo stesso lato
  luoghi: [150, 600],  // m oltre i piani di rocca e borgo: da qui la landa torna piena
  gradone: 6,          // m: salto di un gradone sulla coda degli affioramenti (passo 3)
};
const _landa = new WeakMap();
const u32 = (i, j, s) => hash2(i, j, s) / 4294967296;

/** Maschera della landa per cella della Carta (media 3×3 delle celle adatte). */
function mascheraLanda(carta) {
  let m = _landa.get(carta);
  if (m) return m;
  const { cols, rows, quota, mare, acque, bioma, temperatura, umidita } = carta, L = LANDA, n = cols * rows;
  const adatta = new Float32Array(n);
  m = new Float32Array(n);
  if (temperatura && umidita) for (let i = 0; i < n; i++) {
    const q = quota[i], b = bioma[i];
    if (mare[i] || (acque && acque[i] !== ACQUA.TERRA) || q < L.quota[0] || q > L.quota[1]) continue;
    if (b === BIOMA.FORESTA || b === BIOMA.PALUDE || b === BIOMA.NEVE || b === BIOMA.GHIACCIO) continue;
    if (temperatura[i] > L.temperatura[0] && temperatura[i] < L.temperatura[1] && umidita[i] > L.umidita) adatta[i] = 1;
  }
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let s = 0, k = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
      s += adatta[yy * cols + xx]; k++;
    }
    m[y * cols + x] = s / k;
  }
  _landa.set(carta, m);
  return m;
}

/** Landa senza tener conto dei luoghi (maschera e chiazze). */
function pesoLandaSenzaLuoghi(carta, x, z) {
  if (carta.rilievoFine) return 0;                 // modalità reale: il rilievo è quello vero
  const M = mascheraLanda(carta), { cols, rows, cella } = carta, L = LANDA;
  let fx = x / cella - 0.5, fz = z / cella - 0.5;
  fx = fx < 0 ? 0 : fx > cols - 1.001 ? cols - 1.001 : fx;
  fz = fz < 0 ? 0 : fz > rows - 1.001 ? rows - 1.001 : fz;
  const c = Math.floor(fx), r = Math.floor(fz), u = fx - c, v = fz - r, i = r * cols + c;
  const m = (M[i] * (1 - u) + M[i + 1] * u) * (1 - v) + (M[i + cols] * (1 - u) + M[i + cols + 1] * u) * v;
  let w = smoothstep(L.maschera[0], L.maschera[1], m);
  if (w <= 0) return 0;
  const se = (carta.seme ^ 0x3ac4e1) >>> 0;
  w *= smoothstep(L.macchia.soglia[0], L.macchia.soglia[1], fbm(x, z, se, L.macchia.lunghezza, 2));
  if (w <= 0) return 0;
  return w;
}

/** Quanto è landa il punto (0–1): maschera della Carta interpolata, a chiazze, spenta vicino ai luoghi. */
export function pesoLanda(carta, x, z) {
  let w = pesoLandaSenzaLuoghi(carta, x, z);
  if (w <= 0) return 0;
  const L = LANDA;
  for (const l of carta.luoghi ?? []) {
    const ex = x - l.x, ez = z - l.z, R = (l.raggioPiani ?? 200) + L.luoghi[1];
    if (ex * ex + ez * ez > R * R) continue;
    w *= smoothstep(L.luoghi[0], L.luoghi[1], Math.sqrt(ex * ex + ez * ez) - (l.raggioPiani ?? 200));
    if (w <= 0) return 0;
  }
  return w;
}

/**
 * Profilo di un affioramento a cuesta (passo 3, segnalato dall'utente: «forme da vulcano», «niente pareti nette»): lungo
 * l'asse (u, in raggi) una coda dritta che sale fino all'orlo a gradoni di `gradini` salti (ripiani con un piccolo
 * scalino), poi la parete quasi verticale; di traverso (v) il dorso piatto con fianchi ripidi. Prima: coda curva, cima
 * a cupola, sezione a parabola: da lontano un vulcano.
 */
function profiloAffioramento(u, v, coda, cima, piede, gradini = 0) {
  const muro = cima + (piede - cima) * 0.4;                      // parete larga il 40 % di prima: più ripida
  if (u < coda || u > muro || v > 1 || v < -1) return 0;
  let p;
  if (u <= cima) {
    p = (u - coda) / (cima - coda);                                // coda dritta (il dorso inclinato della cuesta)
    if (gradini > 1) { const k = Math.floor(p * gradini), f = p * gradini - k; p = (k + smoothstep(0.72, 1, f)) / gradini; }
  } else p = 1 - smoothstep(cima, muro, u);
  const larg = 0.5 + 0.3 * (cima - Math.min(u, cima)) / (cima - coda);
  const q = (v < 0 ? -v : v) / larg;
  return q >= 1 ? 0 : p * (1 - smoothstep(0.8, 1, q));           // dorso piatto, fianchi ripidi
}

/** Rilievo della landa sommato al terreno h (m) nel punto: poggi, affioramenti, gruppi alti. */
function rilievoLanda(carta, x, z, h) {
  const w = pesoLanda(carta, x, z);
  if (w <= 0) return h;
  const L = LANDA, se = (carta.seme ^ 0x5b0221) >>> 0;
  // Poggi: cuscini erbosi, forti solo in alcune zone (altrove brughiera quasi piana).
  const P = L.poggi, mosso = smoothstep(-0.3, 0.1, fbm(x, z, se ^ 0x66, P.mossi, 2));
  let dh = P.altezza * mosso * (0.6 * fbm(x, z, se, P.lunghezze[0], 2) + 0.4 * (1 - Math.abs(fbm(x, z, se ^ 0x11, P.lunghezze[1], 2)) * 2));
  // Affioramenti su una griglia sparsa, a gruppi (km vuoti fra un gruppo e l'altro); pareti grandi solo in alcune zone.
  const A = L.affioramenti, C = A.cella, ci = Math.floor(x / C), cj = Math.floor(z / C);
  let roccia = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = ci + di, j = cj + dj;
    const cx = (i + 0.1 + 0.8 * u32(i, j, se + 1)) * C, cz = (j + 0.1 + 0.8 * u32(i, j, se + 2)) * C;
    if (u32(i, j, se) > A.prob * smoothstep(-0.15, 0.15, fbm(cx, cz, se ^ 0x77, A.gruppi, 2))) continue;
    const alti = 0.4 + 0.6 * smoothstep(-0.2, 0.3, fbm(cx, cz, se ^ 0x88, A.alti, 2));
    const R = A.raggio[0] + (A.raggio[1] - A.raggio[0]) * u32(i, j, se + 3), t = u32(i, j, se + 4);
    const H = (A.altezza[0] + (A.altezza[1] - A.altezza[0]) * t * Math.sqrt(t)) * alti;
    const [ux, uz] = verso(u32(i, j, se + 5));
    // Contorno irregolare: coordinate deformate da un rumore di ~R/2.
    const ex = x + 0.35 * R * fbm(x, z, se ^ 0x44, R * 0.6, 2) - cx, ez = z + 0.35 * R * fbm(x, z, se ^ 0x55, R * 0.6, 2) - cz;
    const p = profiloAffioramento((ex * ux + ez * uz) / R, (-ex * uz + ez * ux) / R, -1.2, 0.55, 0.62, gradoni(H));
    if (p > 0) roccia = Math.max(roccia, H * p * (1 + 0.25 * (ridged(x, z, se ^ 0x33, 90, 2) - 0.5)));
  }
  // Punti di riferimento: pochi gruppi alti su una griglia larga, 2–4 affioramenti con selle fra loro.
  const G = L.riferimenti, gi = Math.floor(x / G.griglia), gj = Math.floor(z / G.griglia);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const i = gi + di, j = gj + dj;
    if (u32(i, j, se + 11) > G.prob) continue;
    const gx = (i + 0.25 + 0.5 * u32(i, j, se + 12)) * G.griglia, gz = (j + 0.25 + 0.5 * u32(i, j, se + 13)) * G.griglia;
    if ((x - gx) * (x - gx) + (z - gz) * (z - gz) > G.entro * G.entro) continue;
    const n = G.numero[0] + Math.floor(u32(i, j, se + 14) * (G.numero[1] - G.numero[0] + 1));
    const base = u32(i, j, se + 15);
    for (let k = 0; k < n; k++) {
      // posizione attorno al centro del gruppo: direzione da due hash normalizzati (niente seni)
      let ax = u32(i, j, se + 20 + k) - 0.5, az = u32(i, j, se + 70 + k) - 0.5;
      const la = Math.sqrt(ax * ax + az * az) || 1; ax /= la; az /= la;
      const d = 250 + 550 * u32(i, j, se + 30 + k);
      const cx = gx + ax * d, cz = gz + az * d;
      const R = G.raggio[0] + (G.raggio[1] - G.raggio[0]) * u32(i, j, se + 40 + k);
      const H = G.altezza[0] + (G.altezza[1] - G.altezza[0]) * u32(i, j, se + 50 + k);
      const [ux, uz] = verso(0.5 + (base - 0.5) * 0.5 + (u32(i, j, se + 60 + k) - 0.5) * 0.25);
      const ex = x + 0.3 * R * fbm(x, z, se ^ 0x44, R * 0.6, 2) - cx, ez = z + 0.3 * R * fbm(x, z, se ^ 0x55, R * 0.6, 2) - cz;
      const p = profiloAffioramento((ex * ux + ez * uz) / R, (-ex * uz + ez * ux) / R, -1.3, 0.55, 0.63, gradoni(H));
      if (p > 0) roccia = Math.max(roccia, H * p * (1 + 0.2 * (ridged(x, z, se ^ 0x33, 120, 2) - 0.5)));
    }
  }
  return h + w * (dh + roccia);
}

/** Gradoni della coda di un affioramento alto H m: salti di ~6 m (4–8), da 2 a 12. */
function gradoni(H) {
  const n = Math.round(H / LANDA.gradone);
  return n < 2 ? 0 : n > 12 ? 12 : n;
}

/** Direzione di una parete: attorno a LANDA.verso, ruotata di ±0,6 rad al più (t in 0–1), senza seni. */
function verso(t) {
  const [c0, s0] = LANDA.verso, a = (t - 0.5) * 1.2;              // angolo piccolo: coseno e seno col polinomio
  const a2 = a * a, ca = 1 - a2 / 2 + a2 * a2 / 24, sa = a - a * a2 / 6 + a * a2 * a2 / 120;
  const ux = c0 * ca - s0 * sa, uz = s0 * ca + c0 * sa, l = Math.sqrt(ux * ux + uz * uz);
  return [ux / l, uz / l];
}

const _pesiMonte = new Float64Array(6);
const _massiccio = { a: 0, altezza: 0, d: Infinity, forcella: 0, forma: '', gruppo: -1 };

/** Campo per cella della Carta (Float32Array) interpolato bilineare tra i centri delle celle. */
function campoCarta(carta, campo, x, z) {
  const { cols, rows, cella } = carta;
  const u = x / cella - 0.5, v = z / cella - 0.5;
  const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
  let r = 0;
  for (let b = 0; b < 2; b++) {
    const j = specchio(j0 + b, rows);
    for (let a = 0; a < 2; a++) {
      const i = specchio(i0 + a, cols);
      r += (a ? fu : 1 - fu) * (b ? fv : 1 - fv) * campo[j * cols + i];
    }
  }
  return r;
}

// ─── Fiumi e laghi nelle Scene (passo 6) ────────────────────────────────
// Il letto di ogni fiume si calcola una volta per Carta lungo il tracciato curvo (carta.fiumi), dalla
// sorgente alla foce, sempre in discesa e raccordato alle confluenze: dipende solo dalla posizione nel
// mondo, quindi due Scene vicine (e l'orizzonte) combaciano. Attorno al tracciato: alveo (parabola fino al
// pelo dell'acqua), sponde basse, poi versanti che risalgono fino al terreno, sempre più ripidi con la
// distanza. La fascia dei versanti è larga in proporzione al fiume (FIUMI_SCENA.valle) e il dettaglio del
// rilievo vi torna man mano: la valle segue i rilievi attorno invece di essere un solco liscio e uniforme.

const FIUMI_SCENA = {
  // Larghezza e profondità crescono con il bacino (deciso con l'utente: torrenti piccoli alla sorgente, fiumi
  // grandi alle foci e dopo molti affluenti). Semilarghezza = k · bacino^esponente (km²), come nei fiumi veri
  // (larghezza ∝ portata^0,5–0,6): larghezza ~3,5 m a 20 km², ~12 m a 150, ~35 m a 1000, ~65 m a 2500.
  // min 0,4 (era 1,2): le teste risalite fino a 3 km² (FIUMI_FINI.testa) crescono col bacino invece di restare larghe 2,4 m.
  semilarghezza: { k: 0.3, esponente: 0.6, min: 0.4, max: 70 },
  profondita: { base: 0.3, perRadice: 0.045 },           // m d'acqua: ~0,5 a 20 km², ~0,85 a 150 (si guada), ~1,7 a 1000, ~2,5 a 2500
  sponda: { larghezza: 6, altezza: 0.8 },                // m: sponde basse oltre il pelo dell'acqua
  argine: 0.4,                                          // pendenza oltre le sponde dove il terreno è più basso
  versante: 0.12, curva: 2,                              // pendenza dei versanti: versante + curva·(fuori/R)²
  valle: { base: 120, perSemilarghezza: 8 },             // R (m oltre le sponde): ~240 m a 15 m di semilarghezza
  raggio: 1000,                                          // R massimo (m), per l'indice spaziale
  // Laghi: indicatore oltre cui è lago; riva sopra il livello (m); spiaggia: dentro il lago il fondo sale fino a `bordo` m
  // sotto il pelo alla soglia e scende di `fondo` m entro `fascia` di indicatore (~125–250 m).
  riva: { soglia: 0.25, sopra: 0.3, asciutta: 0.1, spiaggia: { bordo: 0.2, fondo: 30, fascia: 0.1 } },
  // m: discesa minima del letto ogni passo della griglia fine (62,5 m, contato sulla distanza): 0,1 ‰ come i fiumi di pianura.
  // Era 0,02 a punto (0,32 ‰, di più con i meandri): sulle piane quasi piatte il letto saliva sopra la piana (segnalato
  // dall'utente: il fiume scorreva come su un argine per molti km).
  scendi: 0.006,
  cellaIndice: 1000,                                     // m: celle dell'indice spaziale dei tratti
  cellaSegmenti: 250,                                    // m: celle dell'indice dei segmenti di ogni tratto
  // Tratti tra punti fissi (js/mondo/fiumi.js): sorgente, foce e confluenze. Alla confluenza il punto fisso
  // sta nel punto più basso del terreno in una griglia di 7×7 punti a `scosta` m attorno al tracciato.
  tratti: { scosta: 80, zona: 6000, tieni: 6, fondo: 4 },
  // Alla sorgente la valle nasce piano: i versanti scavano in proporzione alla distanza dalla sorgente lungo il
  // corso (pieni da `sorgente` m). Senza, attorno alla sorgente c'era una conca chiusa a ferro di cavallo.
  sorgente: 1500,
  // Il torrente nasce dove il terreno glielo permette: se nei primi `sorgente` m il letto (sempre in discesa) resta
  // più di `secco` m sotto il rilievo, la sorgente scende dopo l'ultimo punto così (prima scavava un canyon stretto
  // attraverso la gobba, con i versanti attenuati vicino alla sorgente; segnalato dall'utente). Più a monte, asciutto.
  secco: 4,
  ripa: 0.6,                                             // pendenza massima del fianco vicino alla sorgente (~31°)
};

/**
 * Fiumi sul rilievo fine (passo G2 del piano «Mondo generato in anticipo», docs/ESPLORAZIONE_3D.md). Sul rilievo
 * `quotaMondo` a FIUMI_FINI.passo m si calcola il deflusso (conche riempite dal mare, dai laghi della Carta e dal bordo;
 * direzioni; bacini); i corsi d'acqua sono le celle con bacino ≥ FIUMI_FINI.bacino km². Rete in tronchi: dalla foce si
 * risale sempre il ramo col bacino maggiore; gli altri sono affluenti che finiscono esattamente su un punto del
 * tronco. Stesso formato di `carta.fiumi` (Float32Array di x, y in km, bacino, letto = NaN), che sostituisce:
 * i fiumi stanno sul fondo delle valli vere invece di essere scavati dopo lungo i tracciati della Carta a 1 km
 * (radice di fiumi rialzati, canyon e strade di traverso segnalati dall'utente). `carta.fiumiFini` = true.
 */
// testa: le teste dei corsi risalgono fino a questo bacino (km²; segnalato dall'utente: «come fa un fiume a nascere nel piano dal
// nulla e non viene già dalle colline qualche km più in là?»). Il corso si disegna da `bacino` km², ma a monte l'acqua che lo
// forma arriva da km di pendii: da ogni testa si risale il ramo col bacino maggiore finché supera `testa` km² (niente rami nuovi).
export const FIUMI_FINI = { passo: 62.5, bacino: 20, testa: 3, minimo: 12, liscia: [2, 2],
  // Foce a imbuto (deciso con l'utente): negli ultimi `lunghezza` m (× larghezza del fiume, entro `tra` m) il letto si
  // allarga fino a `mare`/`lago` volte, di più per i fiumi grandi (da `piccolo` a `grande` m di larghezza): estuario al
  // mare, delta basso al lago; i ruscelli costieri al più raddoppiano. Il quarto valore dei punti di carta.fiumi.
  foce: { mare: [1.8, 4], lago: [1.3, 1.8], piccolo: 6, grande: 40, lunghezza: 40, tra: [400, 3000] } };
export function fiumiFini(carta, avanzamento = null) {
  const t0 = performance.now(), F = FIUMI_FINI, P = F.passo, C = carta.cella;
  preparaAlluvioni(carta);                               // dai fiumi della Carta, prima che fiumiFini li sostituisca
  const nx = Math.round(carta.cols * C / P) + 1, nz = Math.round(carta.rows * C / P) + 1, n = nx * nz;
  const g = new Float32Array(n), seme = derivaSeme(carta.seme, 101);
  for (let r = 0; r < nz; r++) {
    if (avanzamento && r % 64 === 0) avanzamento(0.6 * r / nz);
    for (let q = 0; q < nx; q++) g[r * nx + q] = quotaMondo(carta, q * P, r * P, seme);
  }
  // Foci: dove il terreno fine arriva davvero al livello dell'acqua (≤ 0 per mare e lagune, ≤ livello del lago vicino
  // ai laghi della Carta), e il bordo. Prima valeva la cella di 1 km: il fiume finiva decine di metri sopra il mare dove
  // la cella era già «mare», e attorno ai laghi le conche sotto il livello si colmavano in piani su cui il fiume correva
  // dritto e sopraelevato fino al lago (segnalato dall'utente).
  const vicinoLago = new Uint8Array(carta.cols * carta.rows);
  for (let i = 0; i < vicinoLago.length; i++) {
    if (carta.acque[i] !== ACQUA.LAGO) continue;
    const c0 = i % carta.cols, r0 = (i - c0) / carta.cols;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const cc = c0 + a, rr = r0 + b;
      if (cc >= 0 && rr >= 0 && cc < carta.cols && rr < carta.rows) vicinoLago[rr * carta.cols + cc] = 1;
    }
  }
  // Emissari (segnalato dall'utente: laghi con decine di immissari e nessun corso in uscita): nel mondo generato i laghi
  // della Carta non sono più foci ma celle d'acqua (`inLago`) che il riempimento attraversa; l'acqua esce dallo sfioro più
  // basso del rilievo fine col bacino di tutti gli immissari, e il corso si spezza dentro il lago (spezzaNeiLaghi). Nella
  // modalità reale restano foci.
  const foce = new Uint8Array(n), inLago = new Uint8Array(n);
  for (let r = 0; r < nz; r++) for (let q = 0; q < nx; q++) {
    const i = r * nx + q;
    if (g[i] <= 0 || q === 0 || r === 0 || q === nx - 1 || r === nz - 1) { foce[i] = 1; continue; }
    const c = Math.min(carta.cols - 1, Math.floor(q * P / C)), rr = Math.min(carta.rows - 1, Math.floor(r * P / C));
    if (vicinoLago[rr * carta.cols + c]) {
      const L = livelloLago(carta, q * P, r * P);
      if (!Number.isNaN(L) && g[i] <= L + 0.5) { if (carta.rilievoFine) foce[i] = 1; else inLago[i] = 1; }
    }
  }
  // Riempimento delle conche (priority flood, mucchio binario) e direzioni: ogni cella scende verso chi l'ha raggiunta.
  const fill = new Float32Array(n), fatto = new Uint8Array(n), ric = new Int32Array(n).fill(-1), ordine = new Int32Array(n);
  const hk = new Int32Array(n), hv = new Float32Array(n);
  let hn = 0, no = 0;
  const spingi = (k, v) => { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hv[p] <= v) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const togli = () => {
    const k = hk[0], v = hv[--hn], kk = hk[hn];
    let i = 0;
    for (;;) { let a = 2 * i + 1; if (a >= hn) break; if (a + 1 < hn && hv[a + 1] < hv[a]) a++; if (hv[a] >= v) break; hk[i] = hk[a]; hv[i] = hv[a]; i = a; }
    hk[i] = kk; hv[i] = v; return k;
  };
  for (let i = 0; i < n; i++) if (foce[i]) { fill[i] = g[i]; fatto[i] = 1; spingi(i, g[i]); }
  const DQ = [1, -1, 0, 0, 1, 1, -1, -1], DR = [0, 0, 1, -1, 1, -1, 1, -1];
  while (hn) {
    const k = togli(); ordine[no++] = k;
    const q = k % nx, r = (k - q) / nx;
    for (let d = 0; d < 8; d++) {
      const qq = q + DQ[d], rr = r + DR[d];
      if (qq < 0 || rr < 0 || qq >= nx || rr >= nz) continue;
      const j = rr * nx + qq;
      if (fatto[j]) continue;
      fatto[j] = 1; fill[j] = Math.max(g[j], fill[k] + 1e-3); ric[j] = k; spingi(j, fill[j]);
    }
  }
  if (avanzamento) avanzamento(0.8);
  const bacino = new Float32Array(n).fill(P * P / 1e6);
  for (let a = no - 1; a >= 0; a--) { const k = ordine[a]; if (ric[k] >= 0) bacino[ric[k]] += bacino[k]; }
  // Laghi di sbarramento (richiesta dell'utente: «invece di riempire un laghetto e ripartire, scavano canyon»): le conche
  // del rilievo fine attraversate da un corso d'acqua diventano laghi al livello dello sfioro. Prima si riempivano in
  // silenzio e il letto, che non risale mai, tagliava la soglia fino al fondo: trincee di 30–165 m. Non nella modalità
  // reale (lì i laghi sono quelli veri).
  let lagoDi = null, acquaIn = null;
  carta.laghetti = []; carta.paludi = [];
  if (!carta.rilievoFine) {
    const S = laghiSbarramento(g, fill, bacino, foce, nx, nz, P, inLago);
    lagoDi = S.lagoDi;
    // Fiumi lungo la riva bassa (segnalato dall'utente: un fiume corre per km sul bordo di un lago lungo e stretto, a filo
    // dell'acqua): per tagliare i corsi un lago di sbarramento vale anche sui nodi attorno fino a 0,5 m sopra il pelo (come i
    // laghi della Carta), allargato a onde di 8 vicini.
    {
      let fronte = [];
      for (let i = 0; i < n; i++) if (lagoDi[i] >= 0) fronte.push(i);
      for (let passo = 0; passo < 6 && fronte.length; passo++) {
        const nuovo = [];
        for (const i of fronte) {
          const q = i % nx, r = (i - q) / nx, L = S.laghi[lagoDi[i]].livello + 0.5;
          for (let d = 0; d < 8; d++) {
            const qq = q + DQ[d], rr = r + DR[d];
            if (qq < 0 || rr < 0 || qq >= nx || rr >= nz) continue;
            const j = rr * nx + qq;
            if (lagoDi[j] < 0 && !foce[j] && !inLago[j] && g[j] <= L) { lagoDi[j] = lagoDi[i]; nuovo.push(j); }
          }
        }
        fronte = nuovo;
      }
    }
    for (let i = 0; i < n; i++) if (inLago[i]) lagoDi[i] = S.laghi.length;   // oltre gli indici dei laghetti
    acquaIn = (x, z) => livelloLago(carta, x, z) > quotaMondo(carta, x, z, seme) + 0.05;
    carta.laghetti = S.laghi; carta.paludi = S.colmate;
    paludiSullaCarta(carta, S.colmate);
  }
  // Rete in tronchi: per ogni cella di fiume, il ramo a monte col bacino maggiore.
  const fiume = (i) => !foce[i] && bacino[i] >= F.bacino;
  const su = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (!fiume(i)) continue;
    const r = ric[i];
    if (r >= 0 && fiume(r) && (su[r] < 0 || bacino[i] > bacino[su[r]])) su[r] = i;
  }
  const punto = new Map();                               // cella → [x, y] (km) già lisciati: le confluenze coincidono
  const fiumi = [], coda = [];
  for (let i = 0; i < n; i++) if (fiume(i) && (ric[i] < 0 || !fiume(ric[i]))) coda.push([i, ric[i] >= 0 ? ric[i] : -1]);
  const L = (a, R, passate) => {                         // media mobile con estremi fermi
    for (let it = 0; it < passate; it++) {
      const b = a.slice();
      for (let i = 1; i < a.length - 1; i++) {
        const r = Math.min(R, i, a.length - 1 - i);
        let somma = 0;
        for (let j = i - r; j <= i + r; j++) somma += a[j];
        b[i] = somma / (2 * r + 1);
      }
      a = b;
    }
    return a;
  };
  while (coda.length) {
    const [bocca, valle] = coda.shift();
    const celle = [];
    for (let i = bocca; i >= 0; i = su[i]) celle.push(i);
    celle.reverse();                                     // dalla sorgente alla bocca
    // Testa: si risale dalla prima cella lungo il ramo col bacino maggiore fino a F.testa km² (alberi a monte disgiunti:
    // nessuna cella presa due volte), mai dentro mare, laghi o laghetti.
    const testa = [];
    for (let cur = celle[0]; testa.length < 2000;) {
      const q = cur % nx, r = (cur - q) / nx;
      let meglio = -1;
      for (let d = 0; d < 8; d++) {
        const qq = q + DQ[d], rr = r + DR[d];
        if (qq < 0 || rr < 0 || qq >= nx || rr >= nz) continue;
        const j = rr * nx + qq;
        if (ric[j] !== cur || foce[j] || inLago[j] || (lagoDi && lagoDi[j] >= 0) || bacino[j] < F.testa) continue;
        if (meglio < 0 || bacino[j] > bacino[meglio]) meglio = j;
      }
      if (meglio < 0) break;
      testa.push(meglio); cur = meglio;
    }
    if (testa.length) celle.unshift(...testa.reverse());
    if (celle.length < F.minimo) continue;
    // Punti: le celle, poi (se c'è) il punto a valle: la foce (mare, lago) o il punto del fiume in cui si confluisce.
    let xs = celle.map((i) => (i % nx) * P / C), ys = celle.map((i) => Math.floor(i / nx) * P / C);
    const giu = valle >= 0 ? (punto.get(valle) ?? [(valle % nx) * P / C, Math.floor(valle / nx) * P / C]) : null;
    if (giu) { xs.push(giu[0]); ys.push(giu[1]); }
    xs = L(xs, ...F.liscia); ys = L(ys, ...F.liscia);
    const m = xs.length, f = new Float32Array(m * 4);
    for (let k = 0; k < m; k++) {
      const cell = k < celle.length ? celle[k] : valle;
      f[k * 4] = xs[k]; f[k * 4 + 1] = ys[k]; f[k * 4 + 2] = bacino[cell]; f[k * 4 + 3] = 1;
    }
    // Foce in mare o in lago (non al bordo, non in un altro fiume): imbuto negli ultimi metri.
    const bordo = (i) => { const q = i % nx, r = (i - q) / nx; return q === 0 || r === 0 || q === nx - 1 || r === nz - 1; };
    if (valle >= 0 && foce[valle] && !bordo(valle)) imbuto(f, g[valle] <= 0 ? F.foce.mare : F.foce.lago, C);
    // I punti come Float32 (le chiavi delle confluenze sono quelle dei valori salvati).
    for (let k = 0; k < celle.length; k++) punto.set(celle[k], [f[k * 4], f[k * 4 + 1]]);
    // Laghi di sbarramento: il corso si interrompe dove entra nel lago (delta basso) e riparte dallo sfioro.
    if (lagoDi) for (const pezzo of spezzaNeiLaghi(f, lagoDi, nx, nz, P, C, acquaIn)) fiumi.push(pezzo);
    else fiumi.push(f);
    // Affluenti: le altre celle di fiume che scendono in questo tronco.
    for (const c of celle) {
      const q = c % nx, r = (c - q) / nx;
      for (let d = 0; d < 8; d++) {
        const qq = q + DQ[d], rr = r + DR[d];
        if (qq < 0 || rr < 0 || qq >= nx || rr >= nz) continue;
        const j = rr * nx + qq;
        if (j !== su[c] && ric[j] === c && fiume(j)) coda.push([j, c]);
      }
    }
  }
  carta.bacinoCorsi = F.bacino;                          // sotto: teste dei corsi (luoghi e siti non le contano come fiumi)
  carta.fiumi = carta.rilievoFine ? fiumi : tagliaCappi(confluisci(meandri(carta, fiumi, g, nx, nz, P).map((f) => splineCorso(f, C)), C), C);
  // Ogni lago di sbarramento ha un corso che entra o esce (segnalato dall'utente: niente laghi chiusi senza emissario). Una
  // conca attraversata da un corso troppo corto per essere disegnato (meno di FIUMI_FINI.minimo celle) diventava un lago senza
  // fiumi: resta una palude.
  if (carta.laghetti?.length) {
    const tocca = (l) => {
      const x0 = (l.x0 - 150) / C, z0 = (l.z0 - 150) / C, x1 = (l.x0 + l.nx * l.passo + 150) / C, z1 = (l.z0 + l.nz * l.passo + 150) / C;
      for (const f of carta.fiumi) for (const k of [0, f.length / 4 - 1]) {
        const x = f[k * 4], z = f[k * 4 + 1];
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true;
      }
      return false;
    };
    const chiusi = carta.laghetti.filter((l) => l.fiume && !tocca(l));
    if (chiusi.length) {
      carta.laghetti = carta.laghetti.filter((l) => !chiusi.includes(l));
      carta.paludi = (carta.paludi ?? []).concat(chiusi.map((l) => ({ ...l, fiume: undefined, palude: true })));
      paludiSullaCarta(carta, chiusi);
    }
  }
  carta.fiumiFini = true;
  carta._rilievoFine = { passo: P, nx, nz, g };           // quotaMondo già calcolata: la riusa terrenoBase
  mappaAcqua(carta);                       // distanza dall'acqua, per chi sceglie dove stanno gli insediamenti
  carta.statistiche = { ...(carta.statistiche || {}), fiumiFini: { corsi: fiumi.length, laghi: carta.laghetti.length,
    ms: Math.round(performance.now() - t0) } };
  if (avanzamento) avanzamento(1);
  return carta;
}

/** Foce a imbuto (FIUMI_FINI.foce) negli ultimi metri del pezzo f (punti x, y in km × C m): il quarto valore dei punti. */
function imbuto(f, [a, z], C) {
  const Fo = FIUMI_FINI.foce, SW = FIUMI_SCENA.semilarghezza, m = f.length / 4, b = f[(m - 1) * 4 + 2];
  const largo = 2 * Math.min(SW.max, Math.max(SW.min, SW.k * Math.pow(b, SW.esponente)));
  const massimo = a + (z - a) * smoothstep(Fo.piccolo, Fo.grande, largo);
  const L = Math.min(Fo.tra[1], Math.max(Fo.tra[0], Fo.lunghezza * largo));
  let d = 0;
  for (let k = m - 1; k >= 0; k--) {
    if (k < m - 1) d += Math.hypot(f[k * 4 + 4] - f[k * 4], f[k * 4 + 5] - f[k * 4 + 1]) * C;
    if (d >= L) break;
    const t = 1 - d / L;
    f[k * 4 + 3] = 1 + (massimo - 1) * t * t;
  }
}

/**
 * Laghi di sbarramento (ACQUE, passo 1): le conche chiuse del rilievo fine (`fill` > `g`, priority flood di fiumiFini)
 * attraversate da un corso d'acqua (bacino ≥ FIUMI_FINI.bacino) diventano laghi al livello dello sfioro, tranne i
 * minuscoli (SBARRAMENTI). Formato dei laghi fini (`carta.laghetti`, come quelli della landa). `lagoDi`: per ogni punto
 * della griglia l'indice del lago che lo copre, −1 fuori.
 */
export const SBARRAMENTI = {
  // Si tengono tutte le conche tranne le minuscole (deciso con l'utente): sotto `area` ha, o sotto `piccola` ha e
  // `bassa` m di profondità insieme. Breccia: come un fiume vero, l'emissario incide la soglia di al più `breccia` m e il
  // lago sta così più in basso; ciò che resta sotto deve essere profondo almeno `minima` m. Senza breccia le conche basse e
  // larghe delle pianure (micro-rilievo di pochi m) diventavano laghi di decine di km² (500–600 laghi, ~4 % della terra).
  // Lago fino alla sella (scelta dell'utente, 18/12/2026: «un lago più grande, che sale fino alla sella più bassa e da lì
  // esce con un emissario»): breccia da 6 a 0,5 m; le soglie di profondità (`bassa`, `minima`, `lago`) salgono degli
  // stessi 5,5 m (anche `palude`), così le conche che diventano laghi o paludi restano le stesse e cambia solo quanto si riempiono.
  area: 1, piccola: 3, bassa: 10.5, breccia: 0.5, minima: 8.5,
  // Paludi (decisione dell'utente con la sessione cardine: nel medioevo paludi e laghi erano molti più di oggi, ma i viaggi
  // non vanno spezzati): sotto `lago` m d'acqua (dopo la breccia) la conca non è un lago ma una palude, fondo colmato
  // quasi piano al livello dello sfioro meno la breccia (h' = max(h, livello)); almeno `palude` m e `area` ha. Sulla
  // Carta la cella coperta per almeno `cella` diventa BIOMA.PALUDE (viaggio lento, non acqua).
  lago: 14.5, palude: 6, cella: 0.35,
  massima: 20,                  // km²: tetto di un lago o di una palude (oltre, solo la parte più bassa)
};
function laghiSbarramento(g, fill, bacino, foce, nx, nz, P, inLago) {
  const S = SBARRAMENTI, n = nx * nz, ha = P * P / 1e4;
  const comp = new Uint8Array(n), lagoDi = new Int32Array(n).fill(-1), laghi = [], colmate = [];
  const sotto = (i) => !foce[i] && !inLago[i] && fill[i] > g[i] + 1e-4;
  const coda = new Int32Array(n), DQ = [1, -1, 0, 0, 1, 1, -1, -1], DR = [0, 0, 1, -1, 1, -1, 1, -1];
  for (let s = 0; s < n; s++) {
    if (comp[s] || !sotto(s)) continue;
    let fine = 0, livello = Infinity, fiume = false, riva = false;
    coda[fine++] = s; comp[s] = 1;
    for (let t = 0; t < fine; t++) {
      const i = coda[t], q = i % nx, r = (i - q) / nx;
      if (fill[i] < livello) livello = fill[i];
      if (bacino[i] >= FIUMI_FINI.bacino) fiume = true;
      for (let d = 0; d < 8; d++) {
        const qq = q + DQ[d], rr = r + DR[d];
        if (qq < 0 || rr < 0 || qq >= nx || rr >= nz) continue;
        const j = rr * nx + qq;
        if (inLago[j]) riva = true;
        if (!comp[j] && sotto(j)) { comp[j] = 1; coda[fine++] = j; }
      }
    }
    if (!fiume || riva) continue;                        // la riva di un lago della Carta: è già lago
    // Livello: lo sfioro (il riempimento sale di 1 mm a cella verso l'interno: il minimo è il bordo), meno la breccia.
    livello -= S.breccia;
    // Tetto (`massima` km²): una conca più grande (un fondovalle intero) tiene solo il lago della parte più bassa.
    {
      const sotto = [];
      for (let t = 0; t < fine; t++) if (g[coda[t]] < livello) sotto.push(g[coda[t]]);
      const max = Math.floor(S.massima * 1e6 / (P * P));
      if (sotto.length > max) { sotto.sort((a, b) => a - b); livello = sotto[max]; }
    }
    const celle = [];
    let fondo = Infinity;
    for (let t = 0; t < fine; t++) { const i = coda[t]; if (g[i] < livello) { celle.push(i); if (g[i] < fondo) fondo = g[i]; } }
    const area = celle.length * ha, prof = livello - fondo;
    if (!(prof >= S.palude) || area < S.area) continue;
    if (prof < S.lago || prof < S.minima || (area < S.piccola && prof < S.bassa)) {
      colmate.push(formatoLago(celle, nx, P, livello, area, { palude: true, profondita: Math.round(prof * 10) / 10 }));
      continue;
    }
    for (const i of celle) lagoDi[i] = laghi.length;
    laghi.push(formatoLago(celle, nx, P, livello, area, { fiume: true, profondita: Math.round(prof * 10) / 10 }));
  }
  return { lagoDi, laghi, colmate };
}

/** Celle della Carta coperte da paludi per almeno SBARRAMENTI.cella: BIOMA.PALUDE (costo di viaggio, colori, eventi). */
const VARIETA_PALUDE = 300;   // m: come VARIETA.paludeQuota (js/mondo/verifica.js)
function paludiSullaCarta(carta, paludi) {
  if (!carta.bioma || !paludi.length) return;
  const { cols, rows, cella } = carta, copre = new Float32Array(cols * rows);
  for (const l of paludi) {
    const a = (l.passo / cella) ** 2;
    for (let j = 0; j < l.nz; j++) for (let i = 0; i < l.nx; i++) {
      if (!l.d[j * l.nx + i]) continue;
      const c = Math.floor((l.x0 + i * l.passo) / cella), r = Math.floor((l.z0 + j * l.passo) / cella);
      if (c >= 0 && r >= 0 && c < cols && r < rows) copre[r * cols + c] += a;
    }
  }
  let celle = 0;
  for (let i = 0; i < copre.length; i++) {
    const b = carta.bioma[i];
    if (copre[i] < SBARRAMENTI.cella || b === BIOMA.NEVE || b === BIOMA.GHIACCIO || carta.mare[i] || carta.acque[i] !== ACQUA.TERRA) continue;
    // Niente palude in quota sulla Carta (VARIETA.paludeQuota): col lago fino alla sella le paludi di sbarramento salgono di
    // qualche metro e toccavano celle sopra il limite (seme 5: 6 celle). Nella Scena la palude resta.
    if (carta.quota && carta.quota[i] > VARIETA_PALUDE) continue;
    carta.bioma[i] = BIOMA.PALUDE; celle++;
  }
  carta.statistiche = { ...(carta.statistiche || {}), celleDiPalude: celle };
}

/**
 * Palude nel punto (x, z): 0 fuori, 1 dentro (raccordo sul bordo di una cella), e il livello in `_palude.livello`.
 * Per chi sceglie la copertura del suolo (niente boschi nelle paludi) e per il terreno (`colma`).
 */
const _palude = { peso: 0, livello: NaN };
export const MARGINE_PALUDE = { ampiezza: 1.6, lunghezza: 70, piega: 45 };
/** Vero se entro `r` m dal punto c'è palude (peso oltre 0,3): per tenere fuori villaggi e mulini (js/mondo/siti.js). */
export function vicinoPalude(carta, x, z, r) {
  if (!carta.paludi?.length) return false;
  const o = { peso: 0, livello: NaN };
  if (pesoPalude(carta, x, z, o).peso > 0.3) return true;
  for (let rr = 75; rr <= r; rr += 75) {
    const n = Math.max(8, Math.round(2 * Math.PI * rr / 60));
    for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n; if (pesoPalude(carta, x + rr * Math.cos(a), z + rr * Math.sin(a), o).peso > 0.3) return true; }
  }
  return false;
}
export function pesoPalude(carta, x, z, out = _palude) {
  out.peso = 0; out.livello = NaN;
  const C = carta.paludi;
  if (!C?.length) return out;
  const ci = Math.floor(x / carta.cella), cj = Math.floor(z / carta.cella);
  const lista = ci >= 0 && cj >= 0 && ci < carta.cols && cj < carta.rows ? indiceLaghetti(carta, C)[cj * carta.cols + ci] : null;
  if (!lista) return out;
  for (const l of lista) {
    const u = (x - l.x0) / l.passo, v = (z - l.z0) / l.passo;
    if (u < 0 || v < 0 || u > l.nx - 1 || v > l.nz - 1) continue;
    const dr0 = distanzaPalude(l, u, v);
    if (dr0 >= 3) { out.peso = 1; out.livello = l.livello; return out; }
    // Margine continuo e irregolare (segnalato dall'utente: contorno a gradini di ~60 m con angoli retti, poi «un bordo dritto
    // lungo un lato intero»): la distanza dalla riva (passi di 62,5 m, interpolata) si legge su coordinate piegate di
    // `piega` m e mediata su 5 punti a mezzo passo (gli angoli della griglia si arrotondano), poi si sposta di un rumore
    // (`ampiezza` passi su `lunghezza` m): il bordo esce ed entra a lingue e baie, anche oltre le celle della palude.
    const M = MARGINE_PALUDE, sm = (carta.seme ^ 0x1f83d9ab) | 0;
    const xw = x + M.piega * fbm(x, z, sm ^ 0x2545f491, M.lunghezza * 1.3, 2), zw = z + M.piega * fbm(x + 517, z - 233, sm ^ 0x68e31da4, M.lunghezza * 1.3, 2);
    const uw = (xw - l.x0) / l.passo, vw = (zw - l.z0) / l.passo, h = 0.5;
    const dr = (2 * distanzaPalude(l, uw, vw) + distanzaPalude(l, uw + h, vw) + distanzaPalude(l, uw - h, vw)
      + distanzaPalude(l, uw, vw + h) + distanzaPalude(l, uw, vw - h)) / 6;
    const e = 1.6 * (dr - 0.45) + M.ampiezza * fbm(x, z, sm, M.lunghezza, 3);
    if (e <= 0) continue;
    out.peso = smoothstep(0, 1, e); out.livello = l.livello; return out;
  }
  return out;
}
/** Distanza dalla riva (passi) del lago fine `l` nel punto di griglia (u, v), interpolata; 0 fuori dal riquadro. */
function distanzaPalude(l, u, v) {
  if (u < 0 || v < 0 || u > l.nx - 1 || v > l.nz - 1) return 0;
  const i0 = Math.min(l.nx - 2, Math.floor(u)), j0 = Math.min(l.nz - 2, Math.floor(v)), fu = u - i0, fv = v - j0, D = l.d, o = j0 * l.nx + i0;
  return (D[o] * (1 - fu) + D[o + 1] * fu) * (1 - fv) + (D[o + l.nx] * (1 - fu) + D[o + l.nx + 1] * fu) * fv;
}

/** Palude (SBARRAMENTI.lago): dentro, il terreno sale al livello del fondo colmato. */
// Chiazze d'acqua nelle paludi (richiesta dell'utente): il fondo colmato non è piano ma ha un micro-rilievo (`scala` m) da
// `sotto` m sotto il livello a `sopra` m sopra: dove resta sotto c'è acqua bassa (la disegna acqua.js), dove sale c'è terra.
// Varianza (richiesta dell'utente: «troppi piccoli specchi tutti grandi uguale, distribuzione troppo regolare»): il micro-rilievo
// somma una scala larga (`larga` m, peso `pesoLargo`: stagni ampi e tratti asciutti) e quella fine, su coordinate piegate da un
// rumore (`piega` m su `scalaPiega` m): forme e grandezze diverse, a parità d'acqua (media del rumore invariata).
export const CHIAZZE = { scala: 32, sotto: 0.45, sopra: 0.4, guadagno: 1.6, larga: 140, pesoLargo: 1.8, piega: 14, scalaPiega: 70 };
function chiazza(seme, x, z) {
  const K = CHIAZZE;
  const xp = x + K.piega * fbm(x, z, seme ^ 0x51ed27, K.scalaPiega, 2), zp = z + K.piega * fbm(x + 913, z - 377, seme ^ 0x7f4a7c, K.scalaPiega, 2);
  return K.pesoLargo * fbm(xp, zp, seme ^ 0x3c6ef3, K.larga, 3) + fbm(xp, zp, seme ^ 0x2c1b3c6d, K.scala, 2);
}
function colma(carta, x, z, h) {
  if (!carta.paludi?.length) return h;
  pesoPalude(carta, x, z, _palude);
  if (_palude.peso <= 0) return h;
  const K = CHIAZZE, m = Math.max(-1, Math.min(1, K.guadagno * chiazza(carta.seme, x, z)));
  const T = _palude.livello + m * (m < 0 ? K.sotto : K.sopra);
  return h < T ? h + (T - h) * _palude.peso : h;
}

/** Livello dell'acqua delle paludi nel punto (dove la palude è piena), o NaN. */
export function livelloPalude(carta, x, z) {
  pesoPalude(carta, x, z, _palude);
  // Fino al margine sottile: con «almeno metà palude» gli specchi d'acqua (quadrati di 15,6 m in acqua.js) finivano a gradini
  // dove il fondo colmato restava sotto il pelo; ora l'acqua arriva dove il terreno la incontra.
  if (_palude.peso > 0.05) return _palude.livello;
  // Anche sulla conca fuori dal margine irregolare (segnalato dall'utente: «terra azzurra» a gradini più alta del terreno
  // intorno): dove la palude si ritira, il fondo resta sotto il pelo; lo specchio ci arriva e la riva è dove il terreno vero
  // sale sopra il pelo (acqua.js disegna piano, e il terreno più alto lo copre).
  const C = carta.paludi, ci = Math.floor(x / carta.cella), cj = Math.floor(z / carta.cella);
  const lista = C?.length && ci >= 0 && cj >= 0 && ci < carta.cols && cj < carta.rows ? indiceLaghetti(carta, C)[cj * carta.cols + ci] : null;
  if (lista) for (const l of lista) if (distanzaPalude(l, (x - l.x0) / l.passo, (z - l.z0) / l.passo) > 0) return l.livello;
  return NaN;
}

/** Lago nel formato dei laghi fini: riquadro con un punto di margine; d = passi dalla riva (1 sul bordo, 0 fuori). */
function formatoLago(celleL, nx, P, livello, area, extra = null) {
  const V4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
  for (const u of celleL) { const c = u % nx, r = (u - c) / nx; if (c < c0) c0 = c; if (c > c1) c1 = c; if (r < r0) r0 = r; if (r > r1) r1 = r; }
  c0--; r0--; c1++; r1++;
  const lx = c1 - c0 + 1, lz = r1 - r0 + 1, d = new Uint8Array(lx * lz), dentro = new Uint8Array(lx * lz);
  for (const u of celleL) { const c = u % nx, r = (u - c) / nx; dentro[(r - r0) * lx + (c - c0)] = 1; }
  let fronte = [];
  for (let q = 0; q < lx * lz; q++) {
    if (!dentro[q]) continue;
    const c = q % lx, r = (q - c) / lx;
    if (V4.some(([dc, dr]) => !dentro[(r + dr) * lx + (c + dc)])) { d[q] = 1; fronte.push(q); }
  }
  for (let passo = 2; fronte.length && passo < 255; passo++) {
    const nuovo = [];
    for (const q of fronte) {
      const c = q % lx, r = (q - c) / lx;
      for (const [dc, dr] of V4) { const j = (r + dr) * lx + (c + dc); if (dentro[j] && !d[j]) { d[j] = passo; nuovo.push(j); } }
    }
    fronte = nuovo;
  }
  return { x0: c0 * P, z0: r0 * P, nx: lx, nz: lz, passo: P, livello, area: Math.round(area * 100) / 100, d, ...extra };
}

/**
 * Pezzi di un corso fuori dai laghi di sbarramento (punto nel lago = il nodo più vicino della griglia è del lago). Il
 * pezzo che entra in un lago finisce con il delta basso (imbuto da lago); quello dopo riparte dallo sfioro. Pezzi di
 * meno di 3 punti si scartano. Punti in unità di cella della Carta (C m).
 */
// ─── Meandri nelle piane (ACQUE, passo 3) ─────────────────────────────────────────────────────────────────────────────
// Richiesta dell'utente (foto del fiume Serrano): fiumi lenti e sinuosi dove la pendenza è bassa. Misurato: sinuosità
// 1,04–1,07 a qualunque pendenza (i fiumi fini seguono la griglia di 62,5 m, lisciata). Nelle piane alluvionali (passo 2) e
// dove il terreno lungo il corso scende meno di `pendenza`, il tracciato segue una curva «sine-generated» (Langbein e
// Leopold): la direzione oscilla attorno all'asse di ω·sin(2π t / λ), con λ ≈ `lambda` × la larghezza dell'alveo (come nei
// fiumi veri) e ω fino a `omega` rad (sinuosità 1/J0(ω): ~1,9 a 1,45). λ e ω variano lentamente (`varia`), la curva si
// raccorda all'asse a ogni confluenza, foce e capo (punti fissi: le chiavi delle confluenze non cambiano).
// Zig-zag (segnalato dall'utente: «anse di pochi metri, regolari, come un'onda stretta», anche sui fiumi piccoli): λ almeno
// `minimo` m e ω proporzionato al fiume (da `piccolo` × omega a bacino `bacini[0]` km² fino a omega a `bacini[1]`); ampiezza
// e lunghezza d'onda variano da un'ansa all'altra (`irregolare`: anse ampie, piccole, tratti quasi dritti).
// Deriva (segnalato dall'utente: «anse regolari dx/sx mantenendo una linea retta»): oltre alle anse, l'asse stesso piega su
// `deriva.lunghezza` × λ con ampiezza fino a `deriva.ampiezza` × λ, e λ e ampiezza cambiano da un'ansa alla successiva
// (`varia`, `irregolare` su `scalaVaria` × λ). Il limite del versante (`sponda`) tiene conto della salita laterale della
// piana (ALLUVIONI.laterale): prima schiacciava tutte le anse a ~200 m.
// Piano B (concordato con il cardine dopo lo zig-zag a omega dei fiumi grandi e gli angoli vivi dei piccoli): ω al più
// `omegaMax` (oltre, le anse a omega si quasi-chiudono in serie), anse a gruppi (`gruppi`: un inviluppo su `lunghezza` m
// lascia tratti quasi dritti fra gruppi di anse), punti a λ/`perOnda` e poi spline (splineCorso).
// Decisione dell'utente (Carta a zoom medio: fondovalle «a riccioli fitti»): anse sinusoidali solo sui fiumi grandi (bacino
// da `anseDa` km²), λ almeno `minimo` m, ampiezza dimezzata (`omega`, `omegaMax`), gruppi più radi; gli altri corsi in piana
// solo deriva lenta e spline. Mai un corso che torna a meno di 3 larghezze da sé stesso (`ritorno`): lì deriva e anse si
// annullano.
export const MEANDRI = { pendenza: [0.005, 0.0015], omega: 0.75, omegaMax: 0.6, lambda: 13, minimo: 600, varia: 0.7, passo: 40, perOnda: 20, sponda: 3,
  anseDa: 1000, gruppi: { lunghezza: 5000, soglia: [0.55, 0.8] }, minLarghezze: 12.5,   // λ mai sotto 12,5 larghezze dell'alveo
  ritorno: { larghezze: 3, minimo: 20, cammino: 150 },
  piccolo: 0.75, bacini: [150, 2500], irregolare: 1, scalaVaria: 1.3, distacco: 30, deriva: { ampiezza: 3, lunghezza: 11 },
  bacino: 150,                  // km²: solo i fiumi (i torrenti restano come sono: costo dei blocchi)
  fitto: 30 };                  // m: punti più vicini di così sono dei meandri (la discesa minima del letto conta la distanza)
const _semiLargo = (b) => { const SW = FIUMI_SCENA.semilarghezza; return Math.min(SW.max, Math.max(SW.min, SW.k * Math.pow(Math.max(1, b), SW.esponente))); };

// Lanche (meandri abbandonati, richiesta dell'utente): attorno ad alcune anse ampie (scostamento oltre `ampia` del massimo del
// tratto, una su `ogni` circa) il ramo dell'ansa specchiato dall'altra parte dell'asse, dove il fiume passava prima: un lago a
// nastro largo `largo` × l'alveo, profondo `profondita` m, al livello del terreno meno `sotto` m. Solo su fondo piano (il
// terreno lungo l'arco non si scosta più di `piano` m) e lontano dal fiume. In `carta.lanche` ({ x, z (m), w, livello }).
// Fiume «doppio» (segnalato dall'utente): sui fiumi stretti l'arco specchiato cadeva fra le anse vicine e sembrava un secondo
// nastro intrecciato. Solo sui fiumi larghi (`semilarga` m), anse alte almeno `alta` m, e lontane `distacco` m da ogni altro
// punto del fiume (oltre all'arco da cui nascono).
export const LANCHE = { ampia: 0.6, ogni: 0.2, largo: 0.8, minimo: 4, profondita: 1.2, sotto: 0.35, piano: 1.5, riva: 6,
  semilarga: 6, alta: 35, distacco: 30 };
function cercaLanche(lanche, px, pz, nxs, nzs, py, r2, pb, H, seme) {
  const L = LANCHE, k = px.length;
  if (k < 20) return;
  let ymax = 0;
  for (let i = 0; i < k; i++) ymax = Math.max(ymax, Math.abs(py[i] * r2[i]));
  if (ymax < L.alta) return;
  for (let i = 1; i < k - 1; i++) {
    const y = py[i] * r2[i];
    if (Math.abs(y) < L.ampia * ymax || Math.abs(y) < Math.abs(py[i - 1] * r2[i - 1]) || Math.abs(y) < Math.abs(py[i + 1] * r2[i + 1])) continue;
    if (hash2(i, k, seme) / 4294967296 > L.ogni) continue;
    // Arco: i punti attorno al picco con scostamento oltre metà del picco, specchiati.
    let a = i, b = i;
    while (a > 0 && Math.abs(py[a - 1] * r2[a - 1]) > 0.5 * Math.abs(y) && Math.sign(py[a - 1]) === Math.sign(y)) a--;
    while (b < k - 1 && Math.abs(py[b + 1] * r2[b + 1]) > 0.5 * Math.abs(y) && Math.sign(py[b + 1]) === Math.sign(y)) b++;
    if (b - a < L.minimo || _semiLargo(pb[i]) < L.semilarga) continue;
    const xs = [], zs = [];
    let lo = Infinity, hi = -Infinity;
    for (let j = a; j <= b; j++) {
      const yj = py[j] * r2[j], qx = px[j] - nxs[j] * yj, qz = pz[j] - nzs[j] * yj, h = H(qx, qz);
      xs.push(qx); zs.push(qz); lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    if (hi - lo > L.piano) continue;
    // Lontana dal fiume: ogni punto dell'arco a più di `distacco` m (+ le due semilarghezze) da ogni punto del corso.
    const w = Math.max(2, L.largo * _semiLargo(pb[i])), lim = L.distacco + w + _semiLargo(pb[i]);
    let vicino = false;
    for (let j = 0; j < xs.length && !vicino; j++) for (let u = Math.max(0, a - 4 * (b - a)); u < Math.min(k, b + 4 * (b - a)); u++) {
      if (Math.hypot(xs[j] - (px[u] + nxs[u] * py[u] * r2[u]), zs[j] - (pz[u] + nzs[u] * py[u] * r2[u])) < lim) { vicino = true; break; }
    }
    if (vicino) continue;
    lanche.push({ x: Float32Array.from(xs), z: Float32Array.from(zs), w, livello: lo - L.sotto });
    i = b;
  }
}

const _indiceLanche = new WeakMap();
/** Indice delle lanche per cella di 250 m (segmenti allargati della riva). */
function indiceLanche(carta) {
  const Ls = carta.lanche;
  let I = _indiceLanche.get(Ls);
  if (I) return I;
  I = new Map();
  Ls.forEach((l, id) => {
    const R = l.w + LANCHE.riva + 1;
    for (let j = 0; j < l.x.length - 1; j++) {
      const x0 = Math.floor((Math.min(l.x[j], l.x[j + 1]) - R) / 250), x1 = Math.floor((Math.max(l.x[j], l.x[j + 1]) + R) / 250);
      const z0 = Math.floor((Math.min(l.z[j], l.z[j + 1]) - R) / 250), z1 = Math.floor((Math.max(l.z[j], l.z[j + 1]) + R) / 250);
      for (let b = z0; b <= z1; b++) for (let a2 = x0; a2 <= x1; a2++) {
        const key = a2 * 1000003 + b;
        let v = I.get(key);
        if (!v) I.set(key, (v = []));
        v.push(id, j);
      }
    }
  });
  _indiceLanche.set(Ls, I);
  return I;
}

/** Fondo delle lanche: dentro il nastro il terreno scende sotto il livello (conca a parabola), sulla riva si raccorda. */
function scavaLanche(carta, x, z, h) {
  if (!carta.lanche?.length) return h;
  const v = indiceLanche(carta).get(Math.floor(x / 250) * 1000003 + Math.floor(z / 250));
  if (!v) return h;
  for (let k = 0; k < v.length; k += 2) {
    const l = carta.lanche[v[k]], j = v[k + 1];
    const ax = l.x[j], az = l.z[j], vx = l.x[j + 1] - ax, vz = l.z[j + 1] - az, l2 = vx * vx + vz * vz;
    let t = l2 > 0 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    // Agli estremi dell'arco la lanca si chiude (fondo che risale): niente tagli netti.
    const pos = (j + t) / (l.x.length - 1), chiusa = Math.min(1, 4 * Math.min(pos, 1 - pos) + 0.15);
    const d = Math.hypot(x - ax - vx * t, z - az - vz * t), w = l.w * chiusa;
    let q;
    if (d < w) q = l.livello - LANCHE.profondita * (1 - (d / w) * (d / w));
    else if (d < w + LANCHE.riva) q = l.livello + (h - l.livello) * smoothstep(w, w + LANCHE.riva, d);
    else continue;
    if (q < h) h = q;
  }
  return h;
}

const _peloLanca = new WeakMap();
function peloLanca(carta, l) {
  let p = _peloLanca.get(l);
  if (p !== undefined) return p;
  p = l.livello;
  const seme = derivaSeme(carta.seme, 101), o = l.w + LANCHE.riva + 3;
  for (let j = 0; j < l.x.length; j += 2) {
    const a = Math.max(0, j - 1), b = Math.min(l.x.length - 1, j + 1);
    let tx = l.x[b] - l.x[a], tz = l.z[b] - l.z[a];
    const n = Math.hypot(tx, tz) || 1; tx /= n; tz /= n;
    for (const s of [-o, o]) p = Math.min(p, quotaFinale(carta, l.x[j] - tz * s, l.z[j] + tx * s, seme) - 0.3);
  }
  _peloLanca.set(l, p);
  return p;
}

/** Lanche nel blocco: tracciati [x, z, pelo, w, …] in coordinate locali (punti entro il blocco allargato di `margine`). */
export function lancheBlocco(carta, cx, cz, half, margine = 0) {
  const out = [];
  for (const l of carta.lanche ?? []) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let j = 0; j < l.x.length; j++) { x0 = Math.min(x0, l.x[j]); x1 = Math.max(x1, l.x[j]); z0 = Math.min(z0, l.z[j]); z1 = Math.max(z1, l.z[j]); }
    if (x1 < cx - half - margine || x0 > cx + half + margine || z1 < cz - half - margine || z0 > cz + half + margine) continue;
    // Pelo: il livello della lanca, ma mai sopra il terreno vero delle rive (dentro la valle del fiume il terreno può stare più
    // in basso della griglia da cui viene il livello): acqua mai sospesa. Se non resta acqua, la lanca è una conca asciutta.
    const pelo = peloLanca(carta, l);
    if (!(pelo > l.livello - LANCHE.profondita + 0.25)) continue;
    let pezzo = [];
    for (let j = 0; j < l.x.length; j++) {
      const x = l.x[j] - cx, z = l.z[j] - cz;
      if (Math.abs(x) > half + margine || Math.abs(z) > half + margine) { if (pezzo.length >= 8) out.push(Float32Array.from(pezzo)); pezzo = []; continue; }
      const pos = j / (l.x.length - 1), chiusa = Math.min(1, 4 * Math.min(pos, 1 - pos) + 0.15);
      pezzo.push(x, z, pelo, l.w * chiusa);
    }
    if (pezzo.length >= 8) out.push(Float32Array.from(pezzo));
  }
  return out;
}

const _paludeM = { peso: 0, livello: NaN };
/** Punti di una polilinea (x, z, cammino s, larghezza w) che tornano a meno di `larghezze`·w (almeno `minimo` m) da un altro
 * punto della stessa, lontano più di max(π·larghezze·w, `cammino` m) lungo il corso: maschera dei punti da raddrizzare. */
function ritorni(X, Z, S, W, R) {
  const n = X.length, mal = new Uint8Array(n), G = new Map(), cs = 40, key = (x, z) => Math.floor(x / cs) * 1048576 + Math.floor(z / cs);
  for (let i = 0; i < n; i++) { const k = key(X[i], Z[i]); let v = G.get(k); if (!v) G.set(k, v = []); v.push(i); }
  for (let i = 0; i < n; i++) {
    const lim = Math.max(R.minimo, R.larghezze * W[i]), lungo = Math.max(Math.PI * R.larghezze * W[i], R.cammino), rr = Math.ceil(lim / cs);
    const a = Math.floor(X[i] / cs), b = Math.floor(Z[i] / cs);
    for (let u = -rr; u <= rr; u++) for (let v = -rr; v <= rr; v++) for (const j of G.get((a + u) * 1048576 + b + v) ?? []) {
      if (j > i && S[j] - S[i] > lungo && Math.hypot(X[j] - X[i], Z[j] - Z[i]) < lim) { mal[i] = 1; mal[j] = 1; }
    }
  }
  return mal;
}

function meandri(carta, fiumi, g, nx, nz, P) {
  const Al = carta.alluvioni;
  if (!Al || Al.modo !== 'abbassa' || !Al.W) return fiumi;
  const C = carta.cella, M = MEANDRI, seme = derivaSeme(carta.seme, 61), lanche = [];
  // Punti fissi: estremi di ogni corso (le confluenze sono l'ultimo punto dell'affluente, che è anche un punto del ricevente).
  const ancore = new Set();
  for (const f of fiumi) { const m = f.length / 4; ancore.add(f[0] + ',' + f[1]); ancore.add(f[(m - 1) * 4] + ',' + f[(m - 1) * 4 + 1]); }
  const W = (x, z) => {
    const u = x / Al.passo, v = z / Al.passo;
    if (u < 0 || v < 0 || u >= Al.nx - 1 || v >= Al.nz - 1) return 0;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, o = j * Al.nx + i, A = Al.W;
    return (A[o] * (1 - fu) + A[o + 1] * fu) * (1 - fv) + (A[o + Al.nx] * (1 - fu) + A[o + Al.nx + 1] * fu) * fv;
  };
  const H = (x, z) => g[Math.max(0, Math.min(nz - 1, Math.round(z / P))) * nx + Math.max(0, Math.min(nx - 1, Math.round(x / P)))];
  // Altri corsi (segnalato dall'utente: «doppio il fiume»): le anse non passano a meno di `distacco` m da un altro corso
  // (un affluente che scorre accanto nella stessa piana), lontano dalle confluenze. Punti dei corsi ogni ~30 m, a celle di 60 m.
  const altri = new Map(), cellaA = 60, chiaveA = (x, z) => Math.floor(x / cellaA) * 65536 + Math.floor(z / cellaA);
  fiumi.forEach((f, id) => {
    const m = f.length / 4;
    for (let i = 0; i < m; i++) for (let u = 0; u < (i < m - 1 ? 2 : 1); u++) {
      const x = (f[i * 4] + (i < m - 1 ? (f[i * 4 + 4] - f[i * 4]) * u / 2 : 0)) * C, z = (f[i * 4 + 1] + (i < m - 1 ? (f[i * 4 + 5] - f[i * 4 + 1]) * u / 2 : 0)) * C;
      const k = chiaveA(x, z); let v = altri.get(k); if (!v) altri.set(k, v = []); v.push(x, z, id);
    }
  });
  const vicinoAltro = (x, z, id, r) => {
    const a = Math.floor(x / cellaA), b = Math.floor(z / cellaA), rc = Math.ceil(r / cellaA);
    for (let u = -rc; u <= rc; u++) for (let v = -rc; v <= rc; v++) {
      const L = altri.get((a + u) * 65536 + b + v);
      if (L) for (let j = 0; j < L.length; j += 3) if (L[j + 2] !== id && Math.hypot(L[j] - x, L[j + 1] - z) < r) return true;
    }
    return false;
  };
  // Mai dentro un lago (segnalato dall'utente: un fiume corre per km sull'acqua lungo la riva di un lago lungo e stretto): la
  // deriva e le anse spostavano il corso di lato fin dentro un lago di sbarramento vicino (misurato: 5,7 km nel seme 570549).
  const inLagoM = (x, z) => !Number.isNaN(livelloLago(carta, x, z));
  const out = [];
  let n = 0;
  for (let id = 0; id < fiumi.length; id++) {
    const f = fiumi[id];
    const m = f.length / 4;
    const x = new Float64Array(m), z = new Float64Array(m), s = new Float64Array(m);
    for (let i = 0; i < m; i++) { x[i] = f[i * 4] * C; z[i] = f[i * 4 + 1] * C; if (i) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); }
    // Quanto è piana ogni punto: dentro la piana alluvionale e con il terreno lungo il corso che scende poco (su ±500 m).
    const q = new Float64Array(m);
    let qMax = 0;
    for (let i = 0, a = 0, b = 0; i < m; i++) {
      while (s[i] - s[a] > 500) a++;
      while (b < m - 1 && s[b + 1] - s[i] <= 500) b++;
      const pend = s[b] > s[a] ? Math.abs(H(x[a], z[a]) - H(x[b], z[b])) / (s[b] - s[a]) : 1;
      q[i] = Math.min(1, W(x[i], z[i])) * smoothstep(M.pendenza[0], M.pendenza[1], pend);
      // Nelle paludi (richiesta dell'utente: «non dovrebbe mantenere una traiettoria così rettilinea») come nelle piane.
      const p = pesoPalude(carta, x[i], z[i], _paludeM).peso;
      if (p > q[i]) q[i] = p;
      if (q[i] > qMax) qMax = q[i];
    }
    if (qMax < 0.2 || f[(m - 1) * 4 + 2] < M.bacino) { out.push(f); continue; }   // i corsi minori restano come sono
    // Segmenti tra punti fissi.
    const tagli = [0];
    for (let i = 1; i < m - 1; i++) if (ancore.has(f[i * 4] + ',' + f[i * 4 + 1])) tagli.push(i);
    tagli.push(m - 1);
    const nuovi = [];
    const punto = (i) => { for (let v = 0; v < 4; v++) nuovi.push(f[i * 4 + v]); };
    punto(0);
    for (let t = 0; t < tagli.length - 1; t++) {
      const a = tagli[t], b = tagli[t + 1], n0 = b - a + 1;
      // Asse del segmento (indici 0..n0-1); la deriva lo sposta prima delle anse.
      let AX = x.subarray(a, b + 1), AZ = z.subarray(a, b + 1), AS = s.subarray(a, b + 1);
      let L = AS[n0 - 1] - AS[0];
      const lungo = (sv, out3) => {                    // punto dell'asse a distanza sv dall'inizio del segmento, e interpolati
        let k = 0;
        while (k < n0 - 2 && AS[k + 1] - AS[0] < sv) k++;
        const d = AS[k + 1] - AS[k], u = d > 0 ? Math.min(1, Math.max(0, (sv - (AS[k] - AS[0])) / d)) : 0, g = a + k;
        out3.x = AX[k] + (AX[k + 1] - AX[k]) * u; out3.z = AZ[k] + (AZ[k + 1] - AZ[k]) * u;
        out3.b = f[g * 4 + 2] + (f[g * 4 + 6] - f[g * 4 + 2]) * u; out3.e = f[g * 4 + 3] + (f[g * 4 + 7] - f[g * 4 + 3]) * u;
        out3.q = q[g] + (q[g + 1] - q[g]) * u;
      };
      let qSeg = 0;
      for (let i = a; i <= b; i++) qSeg = Math.max(qSeg, q[i]);
      if (qSeg < 0.2 || L < 4 * M.minimo) { for (let i = a + 1; i <= b; i++) punto(i); continue; }
      // Deriva (segnalato dall'utente: anse regolari attorno a una linea dritta): l'asse stesso piega su LD (~16 onde) di al più
      // `deriva.ampiezza` onde, lungo la normale dell'asse lisciato su ±LD/4 (con la normale locale gli scatti della griglia da
      // 62,5 m, moltiplicati per centinaia di metri, facevano pieghe secche); nulla ai capi, ridotta dove salirebbe sul
      // versante o andrebbe vicino a un altro corso. Le anse si costruiscono poi attorno all'asse spostato.
      if (M.deriva.ampiezza > 0) {
        const Pm = {};
        lungo(L / 2, Pm);
        const lamD = Math.max(M.minimo, M.lambda * 2 * _semiLargo(Pm.b)), LD = M.deriva.lunghezza * lamD;
        const off = new Float64Array(n0), ox = new Float64Array(n0), oz = new Float64Array(n0), Q1 = {}, Q2 = {};
        for (let k = 1; k < n0 - 1; k++) {
          const sv = AS[k] - AS[0];
          lungo(Math.max(0, sv - LD / 4), Q1); lungo(Math.min(L, sv + LD / 4), Q2);
          let wx = Q2.x - Q1.x, wz = Q2.z - Q1.z;
          const lw = Math.hypot(wx, wz) || 1; wx /= lw; wz /= lw;
          const fineD = smoothstep(0, LD / 2, sv) * smoothstep(0, LD / 2, L - sv);
          const nd = Math.max(-1, Math.min(1, 1.8 * fbm(sv, (n * 7919 + t * 104729) % 1e6, seme ^ 0x27d4eb2f, LD, 2)));
          let yd = M.deriva.ampiezza * lamD * Math.sqrt(qSeg) * fineD * nd;
          const h0 = H(AX[k], AZ[k]), dis = M.distacco + 2 * _semiLargo(f[(a + k) * 4 + 2]);
          let r = 1;
          while (r > 0 && (H(AX[k] - wz * yd * r, AZ[k] + wx * yd * r) > h0 + M.sponda + ALLUVIONI.laterale * 1.6 * Math.abs(yd * r)
            || vicinoAltro(AX[k] - wz * yd * r, AZ[k] + wx * yd * r, id, 2 * dis + Math.abs(yd) * 0.3) || inLagoM(AX[k] - wz * yd * r, AZ[k] + wx * yd * r))) r -= 0.125;
          off[k] = yd * r; ox[k] = -wz; oz[k] = wx;
        }
        // Riduzione dolce (media su ±LD/6 di cammino) e nuovo asse.
        const o2 = new Float64Array(n0);
        for (let k = 1; k < n0 - 1; k++) {
          let somma = 0, c = 0;
          for (let j = k; j >= 0 && AS[k] - AS[j] <= LD / 6; j--) { somma += off[j]; c++; }
          for (let j = k + 1; j < n0 && AS[j] - AS[k] <= LD / 6; j++) { somma += off[j]; c++; }
          o2[k] = somma / c;
        }
        // Dopo la media i vincoli si ricontrollano: fattore per punto, poi minimo e media sulla stessa finestra.
        const rD = new Float64Array(n0).fill(1), rM = new Float64Array(n0);
        for (let k = 1; k < n0 - 1; k++) {
          const h0 = H(AX[k], AZ[k]), dis = M.distacco + 2 * _semiLargo(f[(a + k) * 4 + 2]);
          let r = 1;
          while (r > 0 && (H(AX[k] + ox[k] * o2[k] * r, AZ[k] + oz[k] * o2[k] * r) > h0 + M.sponda + ALLUVIONI.laterale * 1.6 * Math.abs(o2[k] * r)
            || vicinoAltro(AX[k] + ox[k] * o2[k] * r, AZ[k] + oz[k] * o2[k] * r, id, 2 * dis + Math.abs(o2[k]) * 0.3) || inLagoM(AX[k] + ox[k] * o2[k] * r, AZ[k] + oz[k] * o2[k] * r))) r -= 0.125;
          rD[k] = r;
        }
        for (let k = 0; k < n0; k++) {
          let v = 1;
          for (let j = k; j >= 0 && AS[k] - AS[j] <= LD / 6; j--) v = Math.min(v, rD[j]);
          for (let j = k + 1; j < n0 && AS[j] - AS[k] <= LD / 6; j++) v = Math.min(v, rD[j]);
          rM[k] = v;
        }
        for (let k = 1; k < n0 - 1; k++) {
          let somma = 0, c = 0;
          for (let j = k; j >= 0 && AS[k] - AS[j] <= LD / 6; j--) { somma += rM[j]; c++; }
          for (let j = k + 1; j < n0 && AS[j] - AS[k] <= LD / 6; j++) { somma += rM[j]; c++; }
          o2[k] *= Math.min(rM[k], somma / c);
        }
        // Mai un ritorno su sé stesso: dove l'asse spostato tornerebbe a meno di 3 larghezze da sé, lì la deriva si annulla.
        for (let it = 0; it < 3; it++) {
          const TX = new Float64Array(n0), TZ = new Float64Array(n0), TS = new Float64Array(n0), TW = new Float64Array(n0);
          for (let k = 0; k < n0; k++) { TX[k] = AX[k] + ox[k] * o2[k]; TZ[k] = AZ[k] + oz[k] * o2[k]; if (k) TS[k] = TS[k - 1] + Math.hypot(TX[k] - TX[k - 1], TZ[k] - TZ[k - 1]); TW[k] = 2 * _semiLargo(f[(a + k) * 4 + 2]); }
          const mal = ritorni(TX, TZ, TS, TW, M.ritorno);
          if (!mal.some((v) => v)) break;
          for (let k = 0; k < n0; k++) if (mal[k]) for (let j = 0; j < n0; j++) if (Math.abs(AS[j] - AS[k]) < LD / 3) o2[j] *= 0.3 + 0.7 * smoothstep(0, LD / 3, Math.abs(AS[j] - AS[k]));
        }
        const NX = new Float64Array(n0), NZ = new Float64Array(n0), NS = new Float64Array(n0);
        for (let k = 0; k < n0; k++) { NX[k] = AX[k] + ox[k] * o2[k]; NZ[k] = AZ[k] + oz[k] * o2[k]; if (k) NS[k] = NS[k - 1] + Math.hypot(NX[k] - NX[k - 1], NZ[k] - NZ[k - 1]); }
        AX = NX; AZ = NZ; AS = NS; L = AS[n0 - 1];
      }
      // Curva nel riferimento dell'asse: t lungo la curva, (xa, ya) avanzamento e scostamento.
      const P0 = {}, xs = [], ys = [], bs = [], es = [];
      let xa = 0, ya = 0, fase = 2 * Math.PI * hash2(n, t, seme), tt = 0;
      while (xa < L && xs.length < 200000) {
        lungo(xa, P0);
        const lam0 = Math.max(M.minimo, M.lambda * 2 * _semiLargo(P0.b));
        const lam = Math.max(M.minLarghezze * 2 * _semiLargo(P0.b), lam0 * Math.max(0.45, 1 + M.varia * fbm(P0.x, P0.z, seme, M.scalaVaria * lam0, 1)));
        const dt = Math.min(M.passo, lam / M.perOnda);
        // Ampiezza: dal fiume (i piccoli serpeggiano poco) e irregolare da un'ansa all'altra (rumore su ~1,5 onde).
        const taglia = M.piccolo + (1 - M.piccolo) * smoothstep(Math.log(M.bacini[0]), Math.log(M.bacini[1]), Math.log(Math.max(1, P0.b)));
        const irr = Math.max(0.1, 1 + M.irregolare * fbm(P0.x, P0.z, seme ^ 0x5bd1e995, 2 * M.scalaVaria * lam0, 1));
        const gruppo = smoothstep(M.gruppi.soglia[0], M.gruppi.soglia[1], 0.5 + 0.5 * fbm(P0.x, P0.z, seme ^ 0x1b873593, M.gruppi.lunghezza, 2));
        const grande = smoothstep(Math.log(0.8 * M.anseDa), Math.log(1.2 * M.anseDa), Math.log(Math.max(1, P0.b)));
        const om = Math.min(M.omegaMax, M.omega * Math.sqrt(P0.q) * taglia * irr) * gruppo * grande;   // √q: la piana a metà peso dava anse basse
        const th = om * Math.sin(fase);
        xs.push(xa); ys.push(ya); bs.push(lam);
        xa += Math.cos(th) * dt; ya += Math.sin(th) * dt; fase += 2 * Math.PI * dt / lam; tt += dt;
      }
      // Niente deriva: si toglie la media mobile su due onde; agli estremi lo scostamento torna a zero.
      const k = xs.length, yy = new Float64Array(k);
      for (let i = 0, lo = 0, hi = 0, somma = 0; i < k; i++) {
        const R = bs[i];
        while (hi < k && xs[hi] - xs[i] <= R) somma += ys[hi++];
        while (xs[i] - xs[lo] > R) somma -= ys[lo++];
        yy[i] = ys[i] - somma / (hi - lo);
      }
      // Punti sull'asse, normale e scostamento; poi lo scostamento si riduce dove uscirebbe dal fondo piano (il terreno a
      // lato sale più di `sponda` m sopra quello dell'asse): niente meandri che tagliano i versanti.
      const px = [], pz = [], nxs = [], nzs = [], pb = [], pe = [], py = [], rr = [];
      for (let i = 0; i < k; i++) {
        const xi = xs[i];
        if (xi <= 0 || xi >= L) continue;
        const fine = smoothstep(0, bs[i], xi) * smoothstep(0, bs[i], L - xi);
        lungo(xi, P0);
        const P1 = {}, P2 = {};
        lungo(Math.max(0, xi - bs[i] / 4), P1); lungo(Math.min(L, xi + bs[i] / 4), P2);
        let tx = P2.x - P1.x, tz = P2.z - P1.z;
        const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        const y = yy[i] * fine, h0 = H(P0.x, P0.z), vx = -tz, vz = tx;
        let r = 1;
        while (r > 0 && H(P0.x + vx * y * r, P0.z + vz * y * r) > h0 + M.sponda + ALLUVIONI.laterale * 1.6 * Math.abs(y * r)) r -= 0.125;
        const lontano = xi > 300 && L - xi > 300, dis = M.distacco + 2 * _semiLargo(P0.b);
        while (lontano && r > 0 && vicinoAltro(P0.x + vx * y * r, P0.z + vz * y * r, id, dis)) r -= 0.125;
        while (r > 0 && inLagoM(P0.x + vx * y * r, P0.z + vz * y * r)) r -= 0.125;
        px.push(P0.x); pz.push(P0.z); nxs.push(vx); nzs.push(vz); pb.push(P0.b); pe.push(P0.e); py.push(y); rr.push(r);
      }
      // Riduzione dolce: minimo e poi media su ~10 punti (mezza onda).
      const kk = px.length, r1 = new Float64Array(kk), r2 = new Float64Array(kk), Wn = 12;
      for (let i = 0; i < kk; i++) { let v = 1; for (let j = Math.max(0, i - Wn); j <= Math.min(kk - 1, i + Wn); j++) v = Math.min(v, rr[j]); r1[i] = v; }
      for (let i = 0; i < kk; i++) { let v = 0, c = 0; for (let j = Math.max(0, i - Wn); j <= Math.min(kk - 1, i + Wn); j++) { v += r1[j]; c++; } r2[i] = Math.min(rr[i], v / c); }
      // Anse: dove il corso tornerebbe a meno di 3 larghezze da sé, lì le anse si annullano (fino a 3 tentativi).
      for (let it = 0; it < 3; it++) {
        const TX = new Float64Array(kk), TZ = new Float64Array(kk), TS = new Float64Array(kk), TW = new Float64Array(kk);
        for (let i = 0; i < kk; i++) { TX[i] = px[i] + nxs[i] * py[i] * r2[i]; TZ[i] = pz[i] + nzs[i] * py[i] * r2[i]; if (i) TS[i] = TS[i - 1] + Math.hypot(TX[i] - TX[i - 1], TZ[i] - TZ[i - 1]); TW[i] = 2 * _semiLargo(pb[i]); }
        const mal = ritorni(TX, TZ, TS, TW, M.ritorno);
        if (!mal.some((v) => v)) break;
        for (let i = 0; i < kk; i++) if (mal[i]) for (let j = Math.max(0, i - 3 * Wn); j <= Math.min(kk - 1, i + 3 * Wn); j++) rr[j] = 0;
        for (let i = 0; i < kk; i++) { let v = 1; for (let j = Math.max(0, i - Wn); j <= Math.min(kk - 1, i + Wn); j++) v = Math.min(v, rr[j]); r1[i] = v; }
        for (let i = 0; i < kk; i++) { let v = 0, c = 0; for (let j = Math.max(0, i - Wn); j <= Math.min(kk - 1, i + Wn); j++) { v += r1[j]; c++; } r2[i] = Math.min(rr[i], v / c); }
      }
      for (let i = 0; i < kk; i++) nuovi.push((px[i] + nxs[i] * py[i] * r2[i]) / C, (pz[i] + nzs[i] * py[i] * r2[i]) / C, pb[i], pe[i]);
      cercaLanche(lanche, px, pz, nxs, nzs, py, r2, pb, H, seme ^ (n * 131 + t));
      punto(b);
    }
    out.push(Float32Array.from(nuovi));
    // I corsi già piegati entrano fra gli «altri» (con la deriva due fiumi vicini potrebbero piegare l'uno verso l'altro).
    for (let i = 0; i < nuovi.length; i += 4) {
      const x = nuovi[i] * C, z = nuovi[i + 1] * C, k = chiaveA(x, z);
      let v = altri.get(k); if (!v) altri.set(k, v = []); v.push(x, z, id);
    }
    n++;
  }
  carta.lanche = lanche;
  carta.statistiche = { ...(carta.statistiche || {}), meandri: { corsi: n, lanche: lanche.length } };
  return out;
}

/**
 * Corso come spline (Catmull-Rom centripeta) campionata ogni `passo` m al più: niente angoli vivi fra i segmenti (il
 * nastro d'acqua e l'alveo seguivano la polilinea: zig-zag a ~120° e «tagli» nel terreno dove la curva cambiava). La
 * spline passa per tutti i punti: capi e confluenze restano dove sono. Bacino e quarto valore interpolati lineari.
 */
export const SPLINE_CORSI = { passo: 20 };
function splineCorso(f, C) {
  const m = f.length / 4;
  if (m < 3) return f;
  const X = (i) => f[Math.max(0, Math.min(m - 1, i)) * 4] * C, Z = (i) => f[Math.max(0, Math.min(m - 1, i)) * 4 + 1] * C;
  const out = [];
  for (let i = 0; i < m - 1; i++) {
    const p0x = i > 0 ? X(i - 1) : 2 * X(i) - X(i + 1), p0z = i > 0 ? Z(i - 1) : 2 * Z(i) - Z(i + 1);
    const p1x = X(i), p1z = Z(i), p2x = X(i + 1), p2z = Z(i + 1);
    const p3x = i < m - 2 ? X(i + 2) : 2 * X(i + 1) - X(i), p3z = i < m - 2 ? Z(i + 2) : 2 * Z(i + 1) - Z(i);
    const d12 = Math.hypot(p2x - p1x, p2z - p1z), n = Math.max(1, Math.ceil(d12 / SPLINE_CORSI.passo));
    out.push(f[i * 4], f[i * 4 + 1], f[i * 4 + 2], f[i * 4 + 3]);
    if (n === 1) continue;
    // Centripeta (α = 0,5): niente cappi né cuspidi anche con punti a distanze molto diverse.
    const t0 = 0, t1 = t0 + Math.sqrt(Math.hypot(p1x - p0x, p1z - p0z)) + 1e-6, t2 = t1 + Math.sqrt(d12) + 1e-6, t3 = t2 + Math.sqrt(Math.hypot(p3x - p2x, p3z - p2z)) + 1e-6;
    for (let k = 1; k < n; k++) {
      const t = t1 + (t2 - t1) * k / n;
      const a1x = (t1 - t) / (t1 - t0) * p0x + (t - t0) / (t1 - t0) * p1x, a1z = (t1 - t) / (t1 - t0) * p0z + (t - t0) / (t1 - t0) * p1z;
      const a2x = (t2 - t) / (t2 - t1) * p1x + (t - t1) / (t2 - t1) * p2x, a2z = (t2 - t) / (t2 - t1) * p1z + (t - t1) / (t2 - t1) * p2z;
      const a3x = (t3 - t) / (t3 - t2) * p2x + (t - t2) / (t3 - t2) * p3x, a3z = (t3 - t) / (t3 - t2) * p2z + (t - t2) / (t3 - t2) * p3z;
      const b1x = (t2 - t) / (t2 - t0) * a1x + (t - t0) / (t2 - t0) * a2x, b1z = (t2 - t) / (t2 - t0) * a1z + (t - t0) / (t2 - t0) * a2z;
      const b2x = (t3 - t) / (t3 - t1) * a2x + (t - t1) / (t3 - t1) * a3x, b2z = (t3 - t) / (t3 - t1) * a2z + (t - t1) / (t3 - t1) * a3z;
      const cx = (t2 - t) / (t2 - t1) * b1x + (t - t1) / (t2 - t1) * b2x, cz = (t2 - t) / (t2 - t1) * b1z + (t - t1) / (t2 - t1) * b2z;
      const u = k / n;
      out.push(cx / C, cz / C, f[i * 4 + 2] + (f[i * 4 + 6] - f[i * 4 + 2]) * u, f[i * 4 + 3] + (f[i * 4 + 7] - f[i * 4 + 3]) * u);
    }
  }
  out.push(f[(m - 1) * 4], f[(m - 1) * 4 + 1], f[(m - 1) * 4 + 2], f[(m - 1) * 4 + 3]);
  return Float32Array.from(out);
}

/**
 * Affluenti che corrono accanto al ricevente (segnalato dall'utente: un torrente parallelo al fiume a 50–100 m): se la coda
 * resta entro `entro` m dal ricevente e parallela (entro `angolo` rad) per più di `oltre` m, l'affluente entra subito,
 * all'inizio di quel tratto: curva di Bézier dal punto di distacco (nella sua direzione) al punto del ricevente più vicino,
 * che diventa la confluenza (un punto del ricevente: la chiave delle confluenze resta esatta).
 */
export const CONFLUENZE = { entro: 150, angolo: 0.44, oltre: 300, passo: 20 };
function confluisci(fiumi, C) {
  const K = CONFLUENZE, chi = new Map();
  fiumi.forEach((f, id) => { for (let i = 0; i < f.length / 4 - 1; i++) chi.set(f[i * 4] + ',' + f[i * 4 + 1], id); });   // non i capi a valle
  return fiumi.map((f, id) => {
    const m = f.length / 4;
    const r = chi.get(f[(m - 1) * 4] + ',' + f[(m - 1) * 4 + 1]);
    if (r === undefined || r === id) return f;
    const g = fiumi[r], n = g.length / 4;
    const vicino = (x, z) => { let best = Infinity, bj = -1; for (let j = 0; j < n; j++) { const d = Math.hypot(g[j * 4] * C - x, g[j * 4 + 1] * C - z); if (d < best) { best = d; bj = j; } } return [best, bj]; };
    let L = 0, k = m - 1;
    for (let i = m - 2; i >= 0; i--) {
      const x = f[i * 4] * C, z = f[i * 4 + 1] * C, dx = f[i * 4 + 4] - f[i * 4], dz = f[i * 4 + 5] - f[i * 4 + 1], ld = Math.hypot(dx, dz) || 1;
      const [d, bj] = vicino(x, z);
      const j1 = Math.max(0, bj - 1), j2 = Math.min(n - 1, bj + 1), gx = g[j2 * 4] - g[j1 * 4], gz = g[j2 * 4 + 1] - g[j1 * 4 + 1], lg = Math.hypot(gx, gz) || 1;
      const parallelo = Math.abs((dx * gx + dz * gz) / (ld * lg)) > Math.cos(K.angolo);
      if (d > K.entro || !(parallelo || L < 100)) break;
      L += ld * C; k = i;
    }
    if (L <= K.oltre || k < 1) return f;
    // Distacco in k, confluenza nel punto del ricevente più vicino a k (non più a valle della confluenza vecchia).
    const kx = f[k * 4] * C, kz = f[k * 4 + 1] * C, [, bj] = vicino(kx, kz);
    const ex = g[bj * 4] * C, ez = g[bj * 4 + 1] * C, D = Math.hypot(ex - kx, ez - kz);
    let tx = f[k * 4] - f[(k - 1) * 4], tz = f[k * 4 + 1] - f[(k - 1) * 4 + 1];
    const lt = Math.hypot(tx, tz) || 1; tx /= lt; tz /= lt;
    const cx = kx + tx * D * 0.5, cz = kz + tz * D * 0.5, ns = Math.max(1, Math.ceil(D / K.passo));
    const out = Array.from(f.subarray(0, (k + 1) * 4)), b = f[(m - 1) * 4 + 2], e = f[(m - 1) * 4 + 3];
    for (let s2 = 1; s2 < ns; s2++) {
      const u = s2 / ns, a0 = (1 - u) * (1 - u), a1 = 2 * u * (1 - u), a2 = u * u;
      out.push((a0 * kx + a1 * cx + a2 * ex) / C, (a0 * kz + a1 * cz + a2 * ez) / C, b, e);
    }
    out.push(g[bj * 4], g[bj * 4 + 1], b, e);
    return Float32Array.from(out);
  });
}

export const RIVA_CORSI = { passo: 10, punti: 6, oltre: 15 };
/**
 * Cappi (verifica «nessun corso torna su sé stesso»): dove un corso torna a meno di `MEANDRI.ritorno` larghezze da sé stesso
 * (anche un tracciato senza anse: forcine del riempimento sulle zone piatte vicino ai laghi), il tratto in mezzo si taglia
 * come un meandro abbandonato: il corso va dritto fra i due punti vicini. Mai se in mezzo c'è un capo di un altro corso.
 */
function tagliaCappi(fiumi, C) {
  const capi = new Set();
  for (const f of fiumi) { const m = f.length / 4; capi.add(f[0] + ',' + f[1]); capi.add(f[(m - 1) * 4] + ',' + f[(m - 1) * 4 + 1]); }
  return fiumi.map((f) => {
    for (let giro = 0; giro < 4; giro++) {
      const m = f.length / 4, X = new Float64Array(m), Z = new Float64Array(m), S = new Float64Array(m), W = new Float64Array(m);
      for (let i = 0; i < m; i++) { X[i] = f[i * 4] * C; Z[i] = f[i * 4 + 1] * C; if (i) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); W[i] = 2 * _semiLargo(f[i * 4 + 2]); }
      const mal = ritorni(X, Z, S, W, MEANDRI.ritorno);
      let i0 = -1;
      for (let i = 0; i < m; i++) if (mal[i]) { i0 = i; break; }
      if (i0 < 0) return f;
      // il punto più lontano lungo il corso ancora vicino a i0
      const lim = Math.max(MEANDRI.ritorno.minimo, MEANDRI.ritorno.larghezze * W[i0]);
      let j0 = -1;
      for (let j = m - 1; j > i0; j--) if (Math.hypot(X[j] - X[i0], Z[j] - Z[i0]) < lim) { j0 = j; break; }
      if (j0 <= i0 + 1) return f;
      let anche = false;
      for (let k = i0 + 1; k < j0; k++) if (capi.has(f[k * 4] + ',' + f[k * 4 + 1])) { anche = true; break; }
      if (anche) return f;
      const out = Array.from(f.subarray(0, (i0 + 1) * 4)).concat(Array.from(f.subarray(j0 * 4)));
      f = Float32Array.from(out);
    }
    return f;
  });
}

let _ripartenze = null;
/** Solo per le prove in Node: raccoglie in `arr` (x, z in m) i capi dei corsi che ripartono dopo un lago. */
export function registraRipartenze(arr) { _ripartenze = arr; }
function spezzaNeiLaghi(f, lagoDi, nx, nz, P, C, acquaIn) {
  const k = P / C, m = f.length / 4, dentro = new Uint8Array(m);
  let quanti = 0;
  for (let i = 0; i < m; i++) {
    const q = Math.round(f[i * 4] / k), r = Math.round(f[i * 4 + 1] / k);
    if (q >= 0 && r >= 0 && q < nx && r < nz && lagoDi[r * nx + q] >= 0) { dentro[i] = 1; quanti++; }
  }
  if (!quanti) return [f];
  // Capo sulla riva (segnalato dall'utente: corsi a decine di metri dalla riva, poi linee dentro il lago sulla Carta): dal
  // punto fuori si cammina nel lago ogni `RIVA_CORSI.passo` m (al più `RIVA_CORSI.punti` punti) fino al primo punto con
  // il pelo del lago sopra il terreno, e il capo va `RIVA_CORSI.oltre` m più in là: tocca l'acqua senza entrarci per km.
  const R = RIVA_CORSI;
  const cammina = (da, verso) => {        // da: indice del punto fuori; verso: +1 (arrivo) o −1 (partenza)
    const fuori = [];
    for (let a = da, n = 0; n < R.punti; n++, a += verso) {
      const b = a + verso;
      if (b < 0 || b >= m || !dentro[b]) break;
      const x0 = f[a * 4] * C, z0 = f[a * 4 + 1] * C, x1 = f[b * 4] * C, z1 = f[b * 4 + 1] * C, L = Math.hypot(x1 - x0, z1 - z0);
      const ns = Math.max(1, Math.ceil(L / R.passo));
      for (let u = 1; u <= ns; u++) {
        const t = u / ns, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        if (acquaIn(x, z)) {
          const t2 = Math.min(1, t + R.oltre / Math.max(1, L));
          const p = (v) => f[a * 4 + v] + (f[b * 4 + v] - f[a * 4 + v]) * t2;
          return { punti: fuori, capo: [p(0), p(1), p(2), p(3)] };
        }
      }
      fuori.push(b);                         // nodo del lago ancora asciutto: fa parte della riva
    }
    // Nessuna acqua entro i punti cercati: si resta all'ultimo punto del lago visitato (o al punto fuori).
    const u = fuori.length ? fuori[fuori.length - 1] : da;
    return { punti: fuori.slice(0, -1), capo: [f[u * 4], f[u * 4 + 1], f[u * 4 + 2], f[u * 4 + 3]] };
  };
  const pezzi = [];
  for (let i = 0; i < m;) {
    if (dentro[i]) { i++; continue; }
    let j = i;
    while (j < m && !dentro[j]) j++;
    const p = [];
    if (i > 0) {                               // partenza dopo un lago
      const c = cammina(i, -1);
      p.push(...c.capo);
      for (let u = c.punti.length - 1; u >= 0; u--) { const w = c.punti[u]; p.push(f[w * 4], f[w * 4 + 1], f[w * 4 + 2], f[w * 4 + 3]); }
      if (_ripartenze) _ripartenze.push(c.capo[0] * C, c.capo[1] * C);
    }
    for (let u = i; u < j; u++) p.push(f[u * 4], f[u * 4 + 1], f[u * 4 + 2], f[u * 4 + 3]);
    if (j < m) {                               // arrivo in un lago
      const c = cammina(j - 1, +1);
      for (const w of c.punti) p.push(f[w * 4], f[w * 4 + 1], f[w * 4 + 2], f[w * 4 + 3]);
      p.push(...c.capo);
    }
    if (p.length >= 8) {
      const pf = Float32Array.from(p);
      if (j < m) imbuto(pf, FIUMI_FINI.foce.lago, C);
      pezzi.push(pf);
    }
    i = j;
  }
  return pezzi;
}

const _fiumi = new WeakMap();

/** Fiumi della Carta pronti per le Scene: punti in metri, letto, semilarghezza, profondità, indice. */
export function fiumiScena(carta) {
  let pronto = _fiumi.get(carta);
  if (pronto) return pronto;
  const F = FIUMI_SCENA, C = carta.cella;
  const curve = [];
  const lettoDi = new Map();                             // punto (chiave esatta) → letto, per le confluenze
  const chiave = (x, y) => `${x},${y}`;
  for (const f of carta.fiumi || []) {
    const m = f.length / 4;
    if (m < 2) continue;
    const x = new Float64Array(m), z = new Float64Array(m), letto = new Float64Array(m);
    const w = new Float64Array(m), prof = new Float64Array(m), passi = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      x[i] = f[i * 4] * C; z[i] = f[i * 4 + 1] * C;
      // Passi per la discesa minima (`scendi` a passo): uno per punto della griglia fine; i punti fitti dei meandri contano
      // per la loro distanza (con un passo a punto il letto scendeva di 0,02 m ogni 15–25 m: decine di metri sotto la piana).
      if (i) { const d = Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); passi[i] = passi[i - 1] + d / FIUMI_FINI.passo; }
      const b = Math.max(1, f[i * 4 + 2]), r = Math.sqrt(b), SW = F.semilarghezza;
      // Foce a imbuto (fiumi fini, FIUMI_FINI.foce): più larga e più bassa (stessa portata su più larghezza).
      const imbuto = carta.fiumiFini && f[i * 4 + 3] > 1 ? f[i * 4 + 3] : 1;
      w[i] = Math.min(SW.max, Math.max(SW.min, SW.k * Math.pow(b, SW.esponente))) * imbuto;
      prof[i] = (F.profondita.base + F.profondita.perRadice * r) / Math.sqrt(imbuto);
      // Letto sotto la superficie liscia della Carta: pelo dell'acqua F.sponda.altezza sotto il terreno.
      // Vicino ai laghi conta la riva rialzata come nella Scena (scavaFiumi), dentro il livello del lago.
      const suolo = conRiva(carta, x[i], z[i], carta.fiumiFini ? quotaMondo(carta, x[i], z[i]) : quotaCarta(carta, x[i], z[i]));
      const grezzo = suolo - prof[i] - F.sponda.altezza;
      letto[i] = i === 0 ? grezzo : Math.min(grezzo, letto[i - 1] - F.scendi * (passi[i] - passi[i - 1]));
    }
    // Confluenza: l'ultimo punto è un punto di un fiume più grande (già calcolato): stesso letto, e a monte
    // il letto non scende sotto di esso (resta sempre in discesa verso valle).
    const valle = lettoDi.get(chiave(f[(m - 1) * 4], f[(m - 1) * 4 + 1]));
    if (valle !== undefined) {
      letto[m - 1] = valle;
      for (let i = m - 2; i >= 0; i--) if (letto[i] < letto[i + 1]) letto[i] = letto[i + 1];
    }
    // Immissario di un lago: arriva al livello del lago (la Carta levigata ne abbassa il fondovalle vicino
    // al fondo del lago, e il fiume taglierebbe la riva in una gola). A monte risale quanto serve.
    pesoLago(carta, x[m - 1], z[m - 1], _lago);
    if (_lago.peso > 0) {
      const minimo = _lago.livello - prof[m - 1] - F.sponda.altezza;
      if (letto[m - 1] < minimo) {
        letto[m - 1] = minimo;
        for (let i = m - 2; i >= 0 && letto[i] < letto[i + 1] + F.scendi * (passi[i + 1] - passi[i]); i--) letto[i] = letto[i + 1] + F.scendi * (passi[i + 1] - passi[i]);
      }
    }
    for (let i = 0; i < m; i++) {
      const k = chiave(f[i * 4], f[i * 4 + 1]);
      if (!lettoDi.has(k)) lettoDi.set(k, letto[i]);
    }
    const chiavi = [];
    for (let i = 0; i < m; i++) chiavi.push(chiave(f[i * 4], f[i * 4 + 1]));
    curve.push({ x, z, letto, w, prof, chiavi, passi });
  }
  const { tratti, trattiDi } = puntiFissi(carta, curve);
  // Indice: celle di F.cellaIndice m → tratti il cui riquadro, allargato del raggio dei versanti e del
  // corridoio del percorso, le tocca.
  const indice = new Map();
  const R = F.raggio + PERCORSO.corridoio, L = F.cellaIndice;
  tratti.forEach((tr, id) => {
    const [bx0, bz0, bx1, bz1] = tr.riquadro;
    for (let gz = Math.floor((bz0 - R) / L); gz <= Math.floor((bz1 + R) / L); gz++) {
      for (let gx = Math.floor((bx0 - R) / L); gx <= Math.floor((bx1 + R) / L); gx++) {
        const k = gx * 1000003 + gz;
        let lista = indice.get(k);
        if (!lista) indice.set(k, (lista = []));
        lista.push(id);
      }
    }
  });
  pronto = { curve, indice, tratti, trattiDi, raffinati: new Map() };
  _fiumi.set(carta, pronto);
  return pronto;
}

/**
 * Punti fissi e tratti dei fiumi. Ogni fiume si divide in tratti tra punti fissi: sorgente, foce e i punti dove
 * confluisce un affluente (lo stesso punto fisso per i due fiumi, nel punto più basso del terreno lì attorno).
 * Il letto dei punti fissi scende sempre lungo il fiume. Tra due punti fissi il percorso si cerca sul terreno
 * (raffina), altrimenti è il tracciato della Carta.
 */
function puntiFissi(carta, curve) {
  const F = FIUMI_SCENA, T = F.tratti, seme = derivaSeme(carta.seme, 101);
  const quota = (x, z) => conRiva(carta, x, z, quotaMondo(carta, x, z, seme), false);
  const dove = new Map();                                // chiave del punto → [curva, indice] (prima occorrenza)
  curve.forEach((cv, ci) => cv.chiavi.forEach((k, i) => { if (!dove.has(k)) dove.set(k, [ci, i]); }));
  const extra = curve.map(() => new Set());
  const foce = curve.map(() => null);
  curve.forEach((cv, ci) => {
    const d = dove.get(cv.chiavi[cv.chiavi.length - 1]);
    if (d && d[0] !== ci) { extra[d[0]].add(d[1]); foce[ci] = d; }
  });
  const tratti = [], trattiDi = [];
  const fissi = curve.map(() => new Map());              // indice → { x, z, L }
  curve.forEach((cv, ci) => {
    const m = cv.x.length;
    const idx = new Set([0, m - 1, ...extra[ci]]);
    const ord = [...idx].sort((a, b) => a - b);
    let prev = Infinity, kPrev = 0;
    for (const k of ord) {
      let x = cv.x[k], z = cv.z[k], L = cv.letto[k];
      // Sorgente: sul terreno vero della Scena (appena sotto). Prima valeva anche il letto della Carta, che può stare
      // decine di metri sotto il terreno: il torrente nasceva in fondo a una conca chiusa (segnalato dall'utente).
      if (k === 0) L = quota(x, z) - cv.prof[k] - F.sponda.altezza;
      // Emissario di un lago (segnalato dall'utente: laghi chiusi, il fiume ricompare oltre un dosso): parte dal pelo del
      // lago, non dal fondo vicino alla riva; il letto non risale, quindi incide la soglia (emissarioDaLago).
      if (k === 0) { const lv = lagoAlCapo(carta, x, z); if (Number.isFinite(lv)) L = Math.max(L, lv - cv.prof[k] - F.sponda.altezza); }
      if (k === m - 1 && foce[ci]) {
        const f = fissi[foce[ci][0]].get(foce[ci][1]);
        if (f) { x = f.x; z = f.z; L = f.L; }
      } else if (k > 0 && k < m - 1 && !carta.fiumiFini) {   // fiumi fini: la confluenza è già sul fondo
        // Confluenza: il punto più basso attorno al tracciato (a parità, il più vicino).
        let hMin = Infinity;
        for (let b = -3; b <= 3; b++) {
          for (let a = -3; a <= 3; a++) {
            const qx = cv.x[k] + a * T.scosta, qz = cv.z[k] + b * T.scosta;
            const h = quota(qx, qz) + Math.hypot(a, b) * T.scosta * 0.02;
            if (h < hMin) { hMin = h; x = qx; z = qz; }
          }
        }
        L = Math.min(L, hMin - cv.prof[k] - F.sponda.altezza);
      }
      if (k > 0) L = Math.min(L, prev - F.scendi * (cv.passi[k] - cv.passi[kPrev]));
      fissi[ci].set(k, { x, z, L });
      prev = L; kPrev = k;
    }
    // Alla foce in un fiume più grande vale il suo letto: a monte il letto non scende sotto di esso.
    if (foce[ci]) {
      const f = fissi[foce[ci][0]].get(foce[ci][1]);
      if (f) {
        fissi[ci].get(m - 1).L = f.L;
        for (let j = ord.length - 2; j >= 0; j--) {
          const a = fissi[ci].get(ord[j]), b = fissi[ci].get(ord[j + 1]);
          const sc = F.scendi * (cv.passi[ord[j + 1]] - cv.passi[ord[j]]);
          if (a.L < b.L + sc) a.L = b.L + sc;
        }
      }
    }
    const lista = [];
    for (let j = 0; j < ord.length - 1; j++) {
      const ka = ord[j], kb = ord[j + 1], A = fissi[ci].get(ka), B = fissi[ci].get(kb);
      let x0 = Math.min(A.x, B.x), x1 = Math.max(A.x, B.x), z0 = Math.min(A.z, B.z), z1 = Math.max(A.z, B.z);
      for (let i = ka; i <= kb; i++) {
        x0 = Math.min(x0, cv.x[i]); x1 = Math.max(x1, cv.x[i]); z0 = Math.min(z0, cv.z[i]); z1 = Math.max(z1, cv.z[i]);
      }
      lista.push(tratti.length);
      tratti.push({ ci, ka, kb, A, B, riquadro: [x0, z0, x1, z1], grezzo: null });
    }
    trattiDi.push(lista);
  });
  return { tratti, trattiDi };
}

/** Polilinea di un tratto con letto, semilarghezza e profondità: il percorso sul terreno se già cercato. */
function polilinea(carta, pronto, id) {
  const tr = pronto.tratti[id];
  const r = pronto.raffinati.get(id);
  if (r) return r;
  if (!tr.grezzo) {
    // Tracciato della Carta con gli estremi nei punti fissi; il letto segue il terreno vero della Scena (sempre in
    // discesa tra i due punti fissi). Con il letto della Carta il fiume restava sopra il fondo e l'argine lo
    // reggeva su un terrapieno (segnalato dall'utente).
    const cv = pronto.curve[tr.ci], n = tr.kb - tr.ka + 1;
    const p = { x: new Float64Array(n), z: new Float64Array(n), letto: new Float64Array(n), w: new Float64Array(n), prof: new Float64Array(n) };
    const seme = derivaSeme(carta.seme, 101), y = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      const i = tr.ka + j;
      p.x[j] = cv.x[i]; p.z[j] = cv.z[i]; p.w[j] = cv.w[i]; p.prof[j] = cv.prof[i];
    }
    p.x[0] = tr.A.x; p.z[0] = tr.A.z; p.x[n - 1] = tr.B.x; p.z[n - 1] = tr.B.z;
    for (let j = 0; j < n; j++) {
      y[j] = conRiva(carta, p.x[j], p.z[j], quotaMondo(carta, p.x[j], p.z[j], seme), false) - p.prof[j] - FIUMI_SCENA.sponda.altezza;
    }
    alPeloPalude(carta, p, y);
    emissarioDaLago(carta, p, y, tr);
    p.letto = lettoMonotono(y, carta.rilievoFine ? Math.max(tr.A.L, y[0]) : tr.A.L, tr.B.L);
    tr.grezzo = conRiquadro(rastrema(carta, inizioSorgente(carta, p, y, tr), tr), carta);
  }
  return tr.grezzo;
}

/**
 * Emissario di un lago (segnalato dall'utente, 18/12/2026: «la cascata finisce in un lago chiuso; il fiume ricompare più
 * in basso, oltre un dosso»). Il primo tratto di un corso che parte da un lago: dentro il lago il letto grezzo sta al pelo
 * del lago (non sul fondo vicino alla riva, che lo portava metri sotto lo specchio), quindi lettoMonotono, che non risale,
 * tiene il letto a quella quota attraverso la soglia della conca: il fiume la incide e l'acqua esce dal lago.
 */
function emissarioDaLago(carta, p, y, tr) {
  // Modalità reale (segnalato dall'utente, 19/12/2026: il Lago di Braies «sospeso» sopra una gola): i laghi veri non sono
  // sulla Carta, e il fiume che li attraversa aveva il letto del fondovalle, decine di metri sotto lo specchio; all'uscita
  // scavava una gola sotto il bordo dell'acqua. Anche nei tratti che non partono dal lago, dentro il lago il letto sta al
  // pelo: lettoMonotono lo porta attraverso la soglia, e il fiume esce dal lago alla sua quota.
  if (carta.rilievoFine) {
    // Vicino al lago (entro EMISSARI_VERI.raggio m dalla riva) il letto scende dal pelo al più di `pendenza` m per metro.
    const E = EMISSARI_VERI;
    for (let j = 0; j < y.length; j++) {
      const v = lagoVicino(carta, p.x[j], p.z[j], E.raggio);
      if (v) y[j] = Math.max(y[j], v.livello - p.prof[j] - FIUMI_SCENA.sponda.altezza - E.pendenza * v.distanza);
    }
    if (tr.ka !== 0) return;
  }
  const capo = lagoAlCapo(carta, p.x[0], p.z[0]);
  if (!Number.isFinite(capo)) return;
  // Il capo (anche appena fuori dalla riva) e i punti dentro il lago: al pelo del lago.
  y[0] = Math.max(y[0], capo - p.prof[0] - FIUMI_SCENA.sponda.altezza);
  for (let j = 1; j < y.length; j++) {
    const lv = livelloLago(carta, p.x[j], p.z[j]);
    if (!Number.isFinite(lv)) break;
    y[j] = Math.max(y[j], lv - p.prof[j] - FIUMI_SCENA.sponda.altezza);
  }
}

/** Emissari e immissari dei laghi veri (modalità reale): entro `raggio` m dalla riva, letto al più `pendenza` m/m sotto il pelo. */
export const EMISSARI_VERI = { raggio: 400, pendenza: 0.08 };
const _vicino = { livello: 0, distanza: 0 };
/** Lago vero più vicino entro `raggio` m dalla riva (distanza approssimata dal riquadro del lago fuori da esso), o null. */
function lagoVicino(carta, x, z, raggio) {
  const L = carta.rilievoFine?.laghi;
  if (!L?.length) return null;
  let meglio = Infinity, livello = NaN;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    for (const l of laghiVicini(L, x + dx * INDICE_LAGHI, z + dz * INDICE_LAGHI)) {
      const x1 = l.x0 + (l.nx - 1) * l.passo, z1 = l.z0 + (l.nz - 1) * l.passo;
      let d;
      if (x >= l.x0 && x <= x1 && z >= l.z0 && z <= z1) {
        distanzaLago([l], x, z);
        d = _dl.lago ? Math.max(0, -_dl.d) : Infinity;
      } else d = Math.hypot(Math.max(l.x0 - x, 0, x - x1), Math.max(l.z0 - z, 0, z - z1));
      if (d < meglio) { meglio = d; livello = l.livello; }
    }
  }
  if (meglio > raggio) return null;
  _vicino.livello = livello; _vicino.distanza = meglio;
  return _vicino;
}

/** Fiume coperto dalla palude: pelo del fiume entro `pelo` m sotto quello della palude; il nastro finisce `sotto` m sotto lo specchio. */
export const FIUME_PALUDE = { pelo: 0.15, sotto: 0.3 };

/**
 * Letto «grezzo» `y` di un tratto attraverso una palude: il pelo è quello della palude (segnalato dall'utente: il fondo
 * colmato teneva il fiume 1–1,5 m sotto lo specchio, con orli d'acqua sospesi lungo le rive), anche sui dossi delle chiazze.
 * A monte del punto d'ingresso, dove il margine più basso fermerebbe il letto (lettoMonotono non risale), y sale fino a
 * quel pelo: lì il terreno sta comunque sopra il livello della palude, l'acqua resta sotto le sponde.
 */
function alPeloPalude(carta, p, y) {
  const n = y.length;
  let dentro = false;
  for (let j = 0; j < n; j++) {
    const lp = livelloPalude(carta, p.x[j], p.z[j]);
    if (!Number.isNaN(lp)) { y[j] = lp - p.prof[j]; dentro = true; }
  }
  if (!dentro) return;
  let pelo = -Infinity;                                  // pelo della palude più vicina a valle
  for (let j = n - 1; j >= 0; j--) {
    const lp = livelloPalude(carta, p.x[j], p.z[j]);
    if (!Number.isNaN(lp)) { pelo = lp; continue; }
    if (y[j] + p.prof[j] < pelo) y[j] = pelo - p.prof[j];
    else pelo = -Infinity;
  }
}

/**
 * Sorgenti affusolate (segnalato dall'utente: «l'inizio dei fiumi e dei torrenti deve essere molto più affusolato fino a un
 * rigagnolo, non può iniziare il fiume largo 3 m»): nei primi `lunghezza` m dalla sorgente vera (non dall'emissario di un
 * lago, entro `lago` m) la semilarghezza parte da `minimo` volte la sua e la profondità da `profondita` volte; il letto
 * sale di quanto cala la profondità (pelo invariato, sempre in discesa). `p.sorgente`: il tratto nasce qui (rocce, acqua.js).
 */
export const SORGENTI = { lunghezza: 300, minimo: 0.35, profondita: 0.5, lago: 40 };   // con le teste (FIUMI_FINI.testa) il corso nasce già stretto
/** Livello del lago nel punto o entro SORGENTI.lago m (8 direzioni), NaN se nessuno: il capo di un emissario sta sulla riva. */
function lagoAlCapo(carta, x, z) {
  const lv = livelloLago(carta, x, z);
  if (Number.isFinite(lv)) return lv;
  const S = SORGENTI;
  for (let a = 0; a < 8; a++) {
    const v = livelloLago(carta, x + S.lago * Math.cos(a * Math.PI / 4), z + S.lago * Math.sin(a * Math.PI / 4));
    if (Number.isFinite(v)) return v;
  }
  return NaN;
}
function rastrema(carta, p, tr) {
  if (tr.ka !== 0) return p;
  const S = SORGENTI, i0 = p.inizio ?? 0, x0 = p.x[i0], z0 = p.z[i0];
  if (!Number.isNaN(livelloLago(carta, x0, z0))) return p;
  for (let a = 0; a < 8; a++) if (!Number.isNaN(livelloLago(carta, x0 + S.lago * Math.cos(a * Math.PI / 4), z0 + S.lago * Math.sin(a * Math.PI / 4)))) return p;
  p.sorgente = true;
  let d = 0;
  for (let i = i0; i < p.x.length; i++) {
    if (i > i0) d += Math.hypot(p.x[i] - p.x[i - 1], p.z[i] - p.z[i - 1]);
    if (d >= S.lunghezza) break;
    const u = smoothstep(0, S.lunghezza, d), nuova = p.prof[i] * (S.profondita + (1 - S.profondita) * u);
    p.w[i] *= S.minimo + (1 - S.minimo) * u;
    p.letto[i] += p.prof[i] - nuova;
    p.prof[i] = nuova;
  }
  return p;
}

/** Sorgenti nel blocco (coordinate locali): [x, z, pelo, dx, dz, w] con la direzione della corrente; per le rocce. */
export function sorgentiBlocco(carta, cx, cz, half) {
  const pronto = fiumiScena(carta), out = [];
  for (const lista of pronto.trattiDi) {
    if (!lista.length) continue;
    const cv = polilinea(carta, pronto, lista[0]);
    if (!cv.sorgente) continue;
    const i = cv.inizio ?? 0, j = Math.min(cv.x.length - 1, i + 2);
    const x = cv.x[i] - cx, z = cv.z[i] - cz;
    if (Math.abs(x) > half - 4 || Math.abs(z) > half - 4) continue;
    const dx = cv.x[j] - cv.x[i], dz = cv.z[j] - cv.z[i], l = Math.hypot(dx, dz) || 1;
    out.push([x, z, cv.letto[i] + cv.prof[i], dx / l, dz / l, cv.w[i]]);
  }
  return out;
}

/** Primo punto bagnato di un tratto che parte da una sorgente (FIUMI_SCENA.secco): `p.inizio`. L'emissario di un lago
 *  non è una sorgente: bagnato da subito (prima il primo tratto, sulla soglia della conca, restava asciutto fino a 1,5 km). */
function inizioSorgente(carta, p, y, tr) {
  p.inizio = 0;
  if (tr.ka !== 0) return p;
  if (Number.isFinite(lagoAlCapo(carta, p.x[0], p.z[0]))) return p;
  const F = FIUMI_SCENA;
  let d = 0, ultimo = -1;
  for (let i = 0; i < p.x.length; i++) {
    if (i > 0) d += Math.hypot(p.x[i] - p.x[i - 1], p.z[i] - p.z[i - 1]);
    if (d > F.sorgente) break;
    if (y[i] - p.letto[i] > F.secco) ultimo = i;
  }
  if (ultimo >= 0 && ultimo < p.x.length - 4) p.inizio = ultimo + 1;
  return p;
}

/**
 * Riquadro della polilinea e indice dei suoi segmenti per cella (F.cellaSegmenti), ciascuno allargato della sua portata
 * (alveo, sponde e versanti: oltre, scavaFiumi non lo usa). Celle piccole e portata vera: con i meandri (punti fitti) le celle
 * da 1 km allargate di 1 km davano a ogni punto centinaia di segmenti da provare (blocco in piana 3× più lento).
 */
function conRiquadro(p, carta) {
  const F = FIUMI_SCENA, L = F.cellaSegmenti;
  if (carta) p.gole = parametriGole(carta, p);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const celle = new Map();
  for (let i = 0; i < p.x.length; i++) {
    x0 = Math.min(x0, p.x[i]); x1 = Math.max(x1, p.x[i]); z0 = Math.min(z0, p.z[i]); z1 = Math.max(z1, p.z[i]);
    if (i === p.x.length - 1) break;
    const w = Math.max(p.w[i], p.w[i + 1]), R = Math.min(F.raggio, w + F.sponda.larghezza + Math.min(F.raggio, (F.valle.base + F.valle.perSemilarghezza * w) * GOLE.massimo)) + 1;
    const a0 = Math.floor((Math.min(p.x[i], p.x[i + 1]) - R) / L), a1 = Math.floor((Math.max(p.x[i], p.x[i + 1]) + R) / L);
    const b0 = Math.floor((Math.min(p.z[i], p.z[i + 1]) - R) / L), b1 = Math.floor((Math.max(p.z[i], p.z[i + 1]) + R) / L);
    for (let b = b0; b <= b1; b++) {
      for (let a = a0; a <= a1; a++) {
        const k = a * 1000003 + b;
        let l = celle.get(k);
        if (!l) celle.set(k, (l = []));
        l.push(i);
      }
    }
  }
  p.riquadro = [x0, z0, x1, z1];
  p.celle = celle;
  return p;
}

/** Il tracciato corre sul fondo: a ogni punto, il terreno a 80 m ai lati non sta più di `metri` m sotto. */
function sulFondo(quota, px, pz, metri) {
  for (let j = 1; j < px.length - 1; j++) {
    const vx = px[j + 1] - px[j - 1], vz = pz[j + 1] - pz[j - 1], l = Math.hypot(vx, vz) || 1, h = quota(px[j], pz[j]);
    for (const s of [-80, 80]) if (quota(px[j] - vz / l * s, pz[j] + vx / l * s) < h - metri) return false;
  }
  return true;
}

/** Cerca sul terreno il percorso di un tratto (una volta per Carta). */
function raffina(carta, pronto, id) {
  if (pronto.raffinati.has(id)) return;
  // Fiumi calcolati sul rilievo fine (G2): il tracciato è già sul fondo, niente ricerca.
  if (carta.fiumiFini) { pronto.raffinati.set(id, polilinea(carta, pronto, id)); return; }
  const F = FIUMI_SCENA, tr = pronto.tratti[id], cv = pronto.curve[tr.ci];
  const seme = derivaSeme(carta.seme, 101);
  const quota = (x, z) => conRiva(carta, x, z, quotaMondo(carta, x, z, seme), false);
  const n = tr.kb - tr.ka + 1, px = new Float64Array(n), pz = new Float64Array(n);
  for (let j = 0; j < n; j++) { px[j] = cv.x[tr.ka + j]; pz[j] = cv.z[tr.ka + j]; }
  px[0] = tr.A.x; pz[0] = tr.A.z; px[n - 1] = tr.B.x; pz[n - 1] = tr.B.z;
  // Quota attesa del terreno accanto all'acqua: il letto della Carta, tra quelli dei due punti fissi.
  const pref = new Float64Array(n);
  for (let j = 0; j < n; j++) pref[j] = Math.min(tr.A.L, Math.max(tr.B.L, cv.letto[tr.ka + j])) + cv.prof[tr.ka + j] + F.sponda.altezza;
  // Se il tracciato della Carta passa già in basso (mai più di F.tratti.tieni m sopra il livello atteso), lo si
  // tiene com'è: in pianura il terreno non decide, e il percorso cercato perdeva le anse.
  let peggio = -Infinity;
  for (let j = 0; j < n; j++) peggio = Math.max(peggio, quota(px[j], pz[j]) - pref[j]);
  if (peggio <= F.tratti.tieni && sulFondo(quota, px, pz, F.tratti.fondo)) { pronto.raffinati.set(id, polilinea(carta, pronto, id)); return; }
  const via = tracciaPercorso(px, pz, pref, tr.A, tr.B, quota);
  if (!via) { pronto.raffinati.set(id, polilinea(carta, pronto, id)); return; }
  const m = via.x.length;
  const p = { x: via.x, z: via.z, letto: new Float64Array(m), w: new Float64Array(m), prof: new Float64Array(m) };
  // Letto: sempre in discesa tra i letti dei due punti fissi, il più vicino al terreno incontrato.
  const y = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const f = via.t[i] * (n - 1), j = Math.min(n - 2, Math.floor(f)), u = f - j;
    p.w[i] = cv.w[tr.ka + j] + (cv.w[tr.ka + j + 1] - cv.w[tr.ka + j]) * u;
    p.prof[i] = cv.prof[tr.ka + j] + (cv.prof[tr.ka + j + 1] - cv.prof[tr.ka + j]) * u;
    y[i] = via.h[i] - p.prof[i] - F.sponda.altezza;
  }
  alPeloPalude(carta, p, y);
  emissarioDaLago(carta, p, y, tr);
  p.letto = lettoMonotono(y, carta.rilievoFine ? Math.max(tr.A.L, y[0]) : tr.A.L, tr.B.L);
  pronto.raffinati.set(id, conRiquadro(rastrema(carta, inizioSorgente(carta, p, y, tr), tr), carta));
}

/**
 * Cerca il percorso sul terreno dei tratti di fiume entro `raggio` m (in quadrato) da (cx, cz). Fuori da
 * questa zona i fiumi seguono il tracciato della Carta (solo nell'orizzonte lontano). Restituisce i ms.
 */
export function raffinaZona(carta, cx, cz, raggio) { return completa(raffinaZonaAPezzi(carta, cx, cz, raggio)); }

/** raffinaZona a pezzi (blocco che segue il cavaliere): yield dopo ogni tratto cercato (un tratto resta intero). */
export function* raffinaZonaAPezzi(carta, cx, cz, raggio = FIUMI_SCENA.tratti.zona) {
  const t0 = performance.now();
  const pronto = fiumiScena(carta);
  for (let id = 0; id < pronto.tratti.length; id++) {
    const [x0, z0, x1, z1] = pronto.tratti[id].riquadro;
    if (x1 < cx - raggio || x0 > cx + raggio || z1 < cz - raggio || z0 > cz + raggio) continue;
    if (pronto.raffinati.has(id)) continue;
    raffina(carta, pronto, id);
    yield;
  }
  return performance.now() - t0;
}

/**
 * Percorsi dei fiumi (m del mondo) nel riquadro: per ogni tratto che lo tocca, la polilinea con semilarghezza
 * (il percorso sul terreno se già cercato, altrimenti il tracciato della Carta). Per la vista della Carta.
 */
export function percorsiFiumi(carta, x0, z0, x1, z1) {
  const pronto = fiumiScena(carta), out = [];
  pronto.tratti.forEach((tr, id) => {
    const [a0, b0, a1, b1] = tr.riquadro;
    if (a1 < x0 || a0 > x1 || b1 < z0 || b0 > z1) return;
    const p = polilinea(carta, pronto, id), i0 = p.inizio ?? 0;
    out.push({ x: p.x.slice(i0), z: p.z.slice(i0), w: p.w.slice(i0) });
  });
  return out;
}

const _esito = { quota: 0, livello: NaN };

// ─── Gradino delle cascate (scelta dell'utente, 17/12/2026: «gradino vero» nei torrenti) ───
// I dati vengono da MONDO (siti.js): per ogni sito `naturale/cascata` il ciglio sull'asse del torrente, `dir` a valle, una
// finestra di `tratto` m centrata sul ciglio con il pelo ai capi (`peloMonte`, `peloValle`) e la `pozza` a valle. Oggi
// quella caduta (4,5–12,6 m su 30 m) è una rampa; qui si concentra in un salto al ciglio, solo dove c'è acqua:
// - a valle (0 ≤ s ≤ tratto/2): il pelo scende piano a `peloValle` e il letto con lui (scavare non fa traboccare); attorno
//   alla pozza il fondo scende ancora di `fondo` m (raggio `pozza`);
// - a monte: il pelo sale verso `peloMonte`, e il letto con lui (la soglia di roccia), ma solo fin dove le sponde lo
//   tengono (`sponda` m sotto la riva più bassa misurata a monte del ciglio); dove le sponde sono basse resta la rapida;
// - al ciglio il pelo cade in `salto` m di strada.
// Fuori dall'acqua il terreno non cambia. Mondi salvati senza `peloValle` (prima di questi dati): nessun gradino.
export const GRADINO = { pozza: 4, fondo: 1.2, sponda: 0.5, salto: 0.4, lati: 30, cella: 512 };
// Pozza e gola d'uscita (segnalato dall'utente: «lago chiuso» sotto le cascate; scelta dell'utente, 18/12/2026): il torrente
// è largo 1–4 m e la pozza scavata nel solo alveo restava più stretta delle celle fini (2,6 m), quindi il terreno disegnato la
// copriva fino a 4,4 m (13 cascate su 24). Ora sotto il salto una pozza tonda di `raggio` m attorno a `sito.pozza` e una gola
// larga almeno 2·`gola` m dal ciglio a fine tratto, anche fuori dall'alveo: dentro, acqua al pelo della pozza e fondo `fondo`
// m sotto (più `GRADINO.fondo` al centro della pozza); fuori, pareti che salgono di `parete` m per metro fino al terreno,
// entro `fascia` m. Celle fini forzate sulla pozza e sulla gola (celleFini), nastro largo quanto la gola e la pozza.
export const POZZA_CASCATA = { raggio: 4.5, gola: 1.6, fondo: 0.6, parete: 1.4, fascia: 8 };
const _cascate = new WeakMap();
const _esGradino = { quota: 0, livello: NaN };

/** Cascate col gradino, indicizzate per celle di GRADINO.cella m (di nuovo se cambia il numero dei siti: durante la
 *  generazione la quota si chiede anche prima che i luoghi naturali esistano). */
function cascateDi(carta) {
  const n = carta.siti?.length ?? 0, prima = _cascate.get(carta);
  if (prima && prima.n === n) return prima.ind;
  const ind = new Map();
  const G = GRADINO;
  for (const s of carta.siti ?? []) {
    if (s.tipo !== 'naturale' || s.variante !== 'cascata' || !Array.isArray(s.ciglio) || !Array.isArray(s.dir)) continue;
    if (!Number.isFinite(s.peloMonte) || !Number.isFinite(s.peloValle) || !(s.peloMonte > s.peloValle)) continue;
    const l = Math.hypot(s.dir[0], s.dir[1]);
    if (!(l > 0)) continue;
    const c = { x: s.ciglio[0], z: s.ciglio[1], ux: s.dir[0] / l, uz: s.dir[1] / l, meta: (s.tratto ?? 30) / 2,
      pm: s.peloMonte, pv: s.peloValle, px: s.pozza?.[0] ?? NaN, pz: s.pozza?.[1] ?? NaN, monte: NaN };
    const r = c.meta + G.lati;
    for (let gz = Math.floor((c.z - r) / G.cella); gz <= Math.floor((c.z + r) / G.cella); gz++) {
      for (let gx = Math.floor((c.x - r) / G.cella); gx <= Math.floor((c.x + r) / G.cella); gx++) {
        const k = gx * 100003 + gz;
        if (!ind.has(k)) ind.set(k, []);
        ind.get(k).push(c);
      }
    }
  }
  _cascate.set(carta, { n, ind });
  return ind;
}

/** La cascata il cui tratto contiene il punto, con le coordinate s (lungo dir dal ciglio) e t (di lato), o null. */
function cascataIn(carta, x, z) {
  const ind = cascateDi(carta);
  if (!ind.size) return null;
  const lista = ind.get(Math.floor(x / GRADINO.cella) * 100003 + Math.floor(z / GRADINO.cella));
  if (!lista) return null;
  for (const c of lista) {
    const dx = x - c.x, dz = z - c.z, s = dx * c.ux + dz * c.uz, t = -dx * c.uz + dz * c.ux;
    if (s >= -c.meta && s <= c.meta && Math.abs(t) <= GRADINO.lati) return { c, s, t };
  }
  return null;
}

/** Cascate col gradino entro il quadrato di mezzo lato `half` attorno a (cx, cz), coordinate del mondo. */
function cascateNelRiquadro(carta, cx, cz, half) {
  if (!carta.siti) return [];
  const out = new Set();
  for (const lista of cascateDi(carta).values()) for (const c of lista) if (Math.abs(c.x - cx) <= half && Math.abs(c.z - cz) <= half) out.add(c);
  return [...out];
}

/** Pelo massimo a monte del ciglio: la riva più bassa (terreno all'asciutto ai lati del torrente) meno `sponda`. */
function peloMonteTenuto(carta, c) {
  if (!Number.isNaN(c.monte)) return c.monte;
  const seme = derivaSeme(carta.seme, 101), e = _esGradino;
  let riva = Infinity;
  for (let s = -c.meta + 1; s <= 0; s += 2) {
    const ax = c.x + c.ux * s, az = c.z + c.uz * s;
    for (const lato of [-1, 1]) {
      for (let t = 1; t <= GRADINO.lati; t += 1) {
        const x = ax - c.uz * t * lato, z = az + c.ux * t * lato;
        const h = scavaFiumi(carta, x, z, quotaMondo(carta, x, z, seme), e);
        if (Number.isNaN(e.livello)) { riva = Math.min(riva, h); break; }
      }
    }
  }
  c.monte = Math.min(c.pm, riva - GRADINO.sponda);
  return c.monte;
}

/** Pelo col gradino nel punto (s dal ciglio) dato il pelo di prima. */
function peloGradino(carta, c, s, pelo) {
  if (s >= 0) return Math.min(pelo, c.pv);
  const su = Math.max(pelo, peloMonteTenuto(carta, c));
  const f = Math.min(1, -s / GRADINO.salto);          // negli ultimi `salto` m prima del ciglio il pelo cade
  return c.pv + (su - c.pv) * f;
}

/** Il pelo del nastro col gradino (tracciatiFiumi): uguale fuori dai tratti delle cascate. */
export function peloCascata(carta, x, z, pelo) {
  if (!carta.siti) return pelo;
  const q = cascataIn(carta, x, z);
  return q ? peloGradino(carta, q.c, q.s, pelo) : pelo;
}

/**
 * Quote della cascata del sito per la sua forma (naturali3d.js, VEGETAZIONE): `labbro` (pelo al ciglio, sopra il salto),
 * `pozza` (pelo della pozza), `salto` (m) e `fondo` (letto al centro della pozza). Null se il sito non ha il gradino
 * (mondo salvato prima dei dati, pagina di prova).
 */
export function quoteCascata(carta, sito) {
  if (!carta?.siti || !Array.isArray(sito?.ciglio)) return null;
  const q = cascataIn(carta, sito.ciglio[0], sito.ciglio[1]);
  if (!q) return null;
  const c = q.c, e = _esGradino, x = c.x - c.ux * GRADINO.salto, z = c.z - c.uz * GRADINO.salto;
  scavaFiumi(carta, x, z, quotaMondo(carta, x, z, derivaSeme(carta.seme, 101)), e);
  const labbro = Number.isFinite(e.livello) ? peloGradino(carta, c, -GRADINO.salto, e.livello) : peloMonteTenuto(carta, c);
  let fondo = NaN;
  if (Number.isFinite(c.px)) { const ef = { quota: 0, livello: NaN }; fondo = quotaFinale(carta, c.px, c.pz, undefined, ef); }
  return { labbro, pozza: c.pv, salto: labbro - c.pv, fondo };
}

/** Pozza e gola della cascata nel punto: { dentro, fuori (m oltre il bordo), fondo (m sotto il pelo) }. */
function formaPozza(c, s, t, x, z) {
  const P = POZZA_CASCATA;
  const dp = Number.isFinite(c.px) ? Math.hypot(x - c.px, z - c.pz) : Infinity;
  const inGola = s >= 0 && s <= c.meta;
  const fuoriGola = inGola ? Math.abs(t) - P.gola : Infinity, fuoriPozza = dp - P.raggio;
  const fuori = Math.min(fuoriGola, fuoriPozza);
  const u = dp / P.raggio;
  return { dentro: fuori <= 0, fuori: Math.max(0, fuori), fondo: P.fondo + (u < 1 ? GRADINO.fondo * (1 - u * u) : 0) };
}

/** Quota col gradino: in acqua pelo e letto si spostano insieme; sotto il salto la pozza e la gola (POZZA_CASCATA). */
function gradinoCascate(carta, x, z, h, esito) {
  const q = cascataIn(carta, x, z);
  if (!q) return h;
  const { c, s, t } = q, bagnato = Number.isFinite(esito.livello);
  let out = h;
  if (bagnato) {
    const prima = esito.livello, dopo = peloGradino(carta, c, s, prima);
    esito.livello = dopo;
    out = h + (dopo - prima);
  }
  if (s < 0) return out;
  const f = formaPozza(c, s, t, x, z);
  if (f.dentro) {                                  // pozza e gola: acqua al pelo della pozza
    esito.livello = bagnato ? Math.min(esito.livello, c.pv) : c.pv;
    return Math.min(out, c.pv - f.fondo);
  }
  if (bagnato || f.fuori > POZZA_CASCATA.fascia) return out;
  return Math.min(out, c.pv + GRADINO.sponda + f.fuori * POZZA_CASCATA.parete);   // pareti della gola
}

/**
 * Quota (m) nel punto (x, z) del mondo con fiumi scavati, a partire dalla quota senza fiumi h0. Scrive in
 * `esito.livello` il pelo dell'acqua del fiume se il punto è nell'alveo (altrimenti NaN).
 */
export function scavaFiumi(carta, x, z, h0, esito = _esito) {
  const h = scavaFiumiAlveo(carta, x, z, h0, esito);
  // Alla foce in un lago i versanti della valle scavano la riva sotto il pelo del lago, fuori dall'alveo: conche
  // asciutte sotto il livello a ridosso dell'acqua (segnalato dall'utente: «la foce [...] ha scavato tantissimo la costa
  // che finisce per degradare fin sotto il reale livello del lago»). Nella fascia di riva, fuori dall'acqua del fiume,
  // il terreno resta sopra il pelo del lago.
  if (!Number.isNaN(esito.livello)) return h;
  pesoLago(carta, x, z, _lago);
  if (_lago.peso <= 0 || _lago.peso >= FIUMI_SCENA.riva.soglia) return h;
  const minimo = _lago.livello + FIUMI_SCENA.riva.asciutta;
  return h < minimo ? minimo : h;
}

/**
 * Gole (segnalato dall'utente: valle incisa che «sembra uno scavo per un'autostrada»: curva liscia, larghezza costante,
 * pareti parallele alte uguali, fondo piatto). Il profilo dei versanti (FIUMI_SCENA.versante, curva) era lo stesso lungo
 * tutto il corso. Ora, dove il versante entra nel terreno:
 * - `larghezza`: la valle (Rv) si allarga e si stringe lungo il corso, diversa sui due lati (rumore sull'asse, ~`lunghezza`
 *   m; il rumore vale in pratica ±0,3, da qui il guadagno), fra `minimo` e `massimo` volte;
 * - `gradoni`: a tratti (forza da un rumore lento) le pareti salgono a gradini alti `alto` m (pedata piana, alzata ripida);
 * - `conoidi`: al piede delle pareti, a chiazze, coni di detrito alti fino a `alto` m;
 * - `fondo`: il fondovalle ondula di ± `fondo` m (rumore a ~`scala` m), lontano dalle sponde.
 * Solo la forma dove il versante sta sotto il terreno (il terreno vero resta il tetto): pianure e argini invariati.
 */
export const GOLE = { lunghezza: 260, larghezza: 1.1, minimo: 0.55, massimo: 1.2,
  gradoni: { lunghezza: 420, forza: 0.85, soglia: [-0.2, 0.15], alto: [6, 14], alzata: 0.5 },
  conoidi: { lunghezza: 110, alto: 7, guadagno: 3, da: 0.25, a: 0.75 },
  fondo: 3, scala: 60, fondoSale: 0.35 };

/** Parametri delle gole per punto del tratto (GOLE): fattori di larghezza a sinistra e a destra, forza e altezza dei gradoni,
 * altezza dei conoidi. Coordinate del mondo: uguali fra blocchi e orizzonte. */
function parametriGole(carta, p) {
  const G = GOLE, n = p.x.length, s = carta.seme, out = new Float32Array(n * 5);
  const sL = derivaSeme(s, 2201), sR = derivaSeme(s, 2202), sT = derivaSeme(s, 2203), sA = derivaSeme(s, 2204), sC = derivaSeme(s, 2205);
  const lim = (v) => Math.min(G.massimo, Math.max(G.minimo, v));
  for (let i = 0; i < n; i++) {
    const x = p.x[i], z = p.z[i];
    out[i * 5] = lim(1 + G.larghezza * fbm(x, z, sL, G.lunghezza, 2));
    out[i * 5 + 1] = lim(1 + G.larghezza * fbm(x, z, sR, G.lunghezza, 2));
    out[i * 5 + 2] = G.gradoni.forza * smoothstep(G.gradoni.soglia[0], G.gradoni.soglia[1], fbm(x, z, sT, G.gradoni.lunghezza, 2));
    out[i * 5 + 3] = G.gradoni.alto[0] + (G.gradoni.alto[1] - G.gradoni.alto[0]) * (0.5 + 0.5 * Math.max(-1, Math.min(1, 3 * fbm(x, z, sA, G.gradoni.lunghezza, 2))));
    out[i * 5 + 4] = G.conoidi.alto * Math.min(1, Math.max(0, G.conoidi.guadagno * fbm(x, z, sC, G.conoidi.lunghezza, 2)));
  }
  return out;
}

function scavaFiumiAlveo(carta, x, z, h0, esito) {
  const F = FIUMI_SCENA, R = F.raggio;
  const pronto = fiumiScena(carta), { indice } = pronto;
  // Rive dei laghi in quota: la Carta levigata mescola la soglia del lago con il fondo e la riva scende sotto
  // il livello (l'acqua resterebbe sospesa). Nella fascia attorno al lago il terreno sale fino al livello.
  h0 = conRiva(carta, x, z, h0, false);
  esito.quota = h0; esito.livello = NaN;
  const chiaveCella = Math.floor(x / F.cellaIndice) * 1000003 + Math.floor(z / F.cellaIndice);
  const lista = indice.get(chiaveCella);
  if (!lista) return h0;
  let migliore = Infinity, mL = 0, mW = 0, mB = 0, mProf = 0, mD = 0;   // tratto con l'alveo più vicino
  let cap = Infinity;                       // versanti: il più basso tra i tratti
  let fuoriMin = Infinity, peloArgine = 0, Rargine = 1;   // tratto più vicino fuori dalle sponde (argine)
  let dettaglio = NaN;                      // h0 − quota liscia della Carta: il rilievo fine del punto
  let fondo = NaN;                          // GOLE: ondulazione del fondovalle nel punto
  for (let k = 0; k < lista.length; k++) {
    const cv = polilinea(carta, pronto, lista[k]);
    const [rx0, rz0, rx1, rz1] = cv.riquadro;
    if (x < rx0 - R || x > rx1 + R || z < rz0 - R || z > rz1 + R) continue;
    const segmenti = cv.celle.get(Math.floor(x / F.cellaSegmenti) * 1000003 + Math.floor(z / F.cellaSegmenti));
    if (!segmenti) continue;
    // Primo tratto di un corso d'acqua: distanza dalla sorgente lungo il percorso (per la valle che nasce piano).
    const i0 = cv.inizio ?? 0;                     // prima della sorgente vera: asciutto
    if (pronto.tratti[lista[k]].ka === 0 && !cv.daSorgente) {
      cv.daSorgente = new Float64Array(cv.x.length);
      for (let i = i0 + 1; i < cv.x.length; i++) cv.daSorgente[i] = cv.daSorgente[i - 1] + Math.hypot(cv.x[i] - cv.x[i - 1], cv.z[i] - cv.z[i - 1]);
    }
    const sorgente = pronto.tratti[lista[k]].ka === 0;
    for (const i of segmenti) {
    if (i < i0) continue;
    const ax = cv.x[i], az = cv.z[i], bx = cv.x[i + 1], bz = cv.z[i + 1];
    if ((ax < x - R && bx < x - R) || (ax > x + R && bx > x + R) || (az < z - R && bz < z - R) || (az > z + R && bz > z + R)) continue;
    const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
    let t = l2 > 0 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0;
    // Punto a monte dell'inizio del segmento: lo copre il segmento prima (o il tratto a monte). Contato anche lui
    // per i versanti, un torrente più ripido dei versanti scavava accanto a sé una fossa alla quota del letto più a
    // valle, e l'alveo restava in cima a un muro (segnalato dall'utente). Resta solo all'inizio di una sorgente.
    const aMonte = t < 0 && !(i === i0 && sorgente);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - ax - vx * t, dz = z - az - vz * t;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= R) continue;
    const w = cv.w[i] + (cv.w[i + 1] - cv.w[i]) * t;
    // Gole (GOLE): larghezza della valle diversa sui due lati e lungo il corso.
    const g = cv.gole, sx = vx * dz - vz * dx >= 0 ? 0 : 1;
    const fg = g ? g[i * 5 + sx] + (g[(i + 1) * 5 + sx] - g[i * 5 + sx]) * t : 1;
    const Rv = Math.min(R, (F.valle.base + F.valle.perSemilarghezza * w) * fg);
    if (d - w - F.sponda.larghezza >= Rv) continue;
    const prof = cv.prof[i] + (cv.prof[i + 1] - cv.prof[i]) * t;
    const letto = cv.letto[i] + (cv.letto[i + 1] - cv.letto[i]) * t;
    const pelo = letto + prof;
    const fuori = d - w - F.sponda.larghezza;
    if (fuori <= 0) {
      if (d - w < migliore) { migliore = d - w; mL = pelo; mW = w; mB = letto; mProf = prof; mD = d; }
    } else if (!aMonte) {
      if (Number.isNaN(dettaglio)) dettaglio = h0 - quotaCarta(carta, x, z);
      // Il rilievo fine si somma al versante ma non lo porta sotto la sponda: dove era più basso della Carta
      // levigata (anche 40 m) scavava accanto all'alveo una fossa e il fiume restava in cima a un muro.
      // Fondo che sale (GOLE.fondoSale): dove il rilievo fine sta decine di metri sotto la Carta levigata (dettaglio molto
      // negativo) il versante finiva sotto la sponda e il tetto «non sotto la sponda» lo spianava in una lastra larga fino a
      // 160 m, con la parete tutta in fondo (la «trincea»). Ora il fianco sale almeno di `fondoSale` del suo profilo.
      const salita = fuori * (F.versante + F.curva * (fuori / Rv) * (fuori / Rv));
      let c = pelo + F.sponda.altezza + Math.max(GOLE.fondoSale * salita, salita + dettaglio * smoothstep(0, 0.6 * Rv, fuori));
      // Gole (GOLE): dove il versante entra nel terreno, fondo mosso, conoidi al piede e pareti a gradoni.
      if (g && c < h0) {
        const G = GOLE, base = pelo + F.sponda.altezza, u = fuori / Rv;
        let alto = c - base;
        if (Number.isNaN(fondo)) fondo = G.fondo * fbm(x, z, derivaSeme(carta.seme, 2206), G.scala, 2);
        alto += fondo * smoothstep(0, 0.3 * Rv, fuori);
        const A = g[i * 5 + 4] + (g[(i + 1) * 5 + 4] - g[i * 5 + 4]) * t;
        if (A > 0 && u > G.conoidi.da && u < G.conoidi.a) alto += A * Math.sin(Math.PI * (u - G.conoidi.da) / (G.conoidi.a - G.conoidi.da));
        const forza = g[i * 5 + 2] + (g[(i + 1) * 5 + 2] - g[i * 5 + 2]) * t;
        if (forza > 0 && alto > 0) {
          const T = g[i * 5 + 3] + (g[(i + 1) * 5 + 3] - g[i * 5 + 3]) * t, q = alto / T, k = Math.floor(q);
          alto += ((k + smoothstep(G.gradoni.alzata, 1, q - k)) * T - alto) * forza;
        }
        c = base + Math.max(0, alto);
      }
      if (cv.daSorgente && c < h0) {
        const ds = cv.daSorgente[i] + (cv.daSorgente[i + 1] - cv.daSorgente[i]) * t;
        if (ds < F.sorgente) c = h0 - (h0 - c) * smoothstep(0, F.sorgente, ds);
        // Mai pareti: anche vicino alla sorgente il fianco sale al più di `ripa` m per metro dalla sponda (prima, con
        // l'alveo profondo e i versanti attenuati, restava un canyon con pareti verticali; segnalato dall'utente).
        c = Math.min(c, pelo + F.sponda.altezza + fuori * F.ripa);
      }
      if (c < cap) cap = c;
      if (fuori < fuoriMin) { fuoriMin = fuori; peloArgine = pelo; Rargine = Rv; }
    }
    }
  }
  // Fiume al pelo di una palude (alPeloPalude): sponde e argini non salgono sopra il fondo della palude (segnalato
  // dall'utente: con il fiume portato al pelo, sponde e argini 0,8 m sopra lo specchio facevano strisce di terra lungo il
  // fiume dentro la palude, «pezzi di terreno costruiti sotto il fiume»). Il fondo della palude arriva fino all'alveo.
  const inPalude = (pelo) => { const lp = livelloPalude(carta, x, z); return lp >= pelo - FIUME_PALUDE.pelo; };
  if (migliore !== Infinity) {                       // nell'alveo o sulle sponde: forma imposta
    if (mD < mW) {
      esito.livello = mL;
      esito.quota = mB + mProf * (mD / mW) * (mD / mW);
    } else {
      esito.quota = mL + F.sponda.altezza * smoothstep(0, 1, (mD - mW) / F.sponda.larghezza);
      if (esito.quota > h0 && inPalude(mL)) esito.quota = Math.max(h0, mL - mProf * 0.5);
    }
    return esito.quota;
  }
  if (cap === Infinity) return h0;
  if (h0 < peloArgine + F.sponda.altezza && inPalude(peloArgine)) { esito.quota = Math.max(Math.min(h0, cap), peloArgine - 2); return esito.quota; }
  // Versanti: mai sopra il terreno. Dove il terreno è più basso del fiume, un argine che scende piano dalla
  // sponda (il fiume non resta sospeso sopra una conca), che si raccorda al terreno entro la fascia dei versanti.
  let argine = Math.min(peloArgine + F.sponda.altezza - F.argine * fuoriMin, cap);
  if (argine > h0) argine = h0 + (argine - h0) * (1 - smoothstep(0.5 * Rargine, Rargine, fuoriMin));
  const h = Math.max(h0 < cap ? h0 : cap, argine);
  esito.quota = h;
  return h;
}

// ─── Terrapieni di rocche e borghi (M7, passo 2) ──────────────────────────
// I piani stanno in carta.luoghi[].piani (calcolati una volta nel Worker, js/mondo/luoghi.js): rettangoli
// arrotondati con una quota, raccordati al terreno da una scarpata larga s. Funzione pura delle coordinate:
// blocchi vicini, orizzonte e Carta zoomata combaciano. I piani stanno fuori dalla fascia dei fiumi, quindi
// l'ordine con scavaFiumi non conta. Solo operazioni esatte (decidono la forma del mondo).

/**
 * Nastro di una rampa lungo le mura (luoghi.js, parte 'nastro'): punto dell'asse più vicino a (x, z). Restituisce la
 * distanza dall'asse e la quota lì (interpolata fra i punti, ogni metro). Fuori dal riquadro del pezzo (più `lontano` m)
 * solo una stima per difetto della distanza, senza cercare il segmento.
 */
const _nastro = { d: 0, q: 0 };
function vicinoNastro(p, x, z, lontano = 80) {
  const ex = Math.abs(x - p.cx) - p.a, ez = Math.abs(z - p.cz) - p.b;
  if (ex > lontano || ez > lontano) { _nastro.d = Math.max(ex, ez) + p.mezza; _nastro.q = p.q; return _nastro; }
  const P = p.nastro;
  let best = Infinity, q = P[0][2];
  for (let i = 0; i + 1 < P.length; i++) {
    const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, l2 = dx * dx + dz * dz || 1;
    let t = ((x - ax) * dx + (z - az) * dz) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const fx = x - ax - dx * t, fz = z - az - dz * t, d2 = fx * fx + fz * fz;
    if (d2 < best) { best = d2; q = P[i][2] + (P[i + 1][2] - P[i][2]) * t; }
  }
  _nastro.d = Math.sqrt(best); _nastro.q = q;
  return _nastro;
}

/**
 * Quota di un piano nel punto (x, z): costante (`p.q`, la rocca) oppure, se il piano ha una `griglia` (il borgo,
 * M7: pendio naturale lisciato, decisione dell'utente), interpolata bilineare sulla griglia nel punto del contorno
 * più vicino (fuori dal piano vale quella del bordo: la scarpata parte da lì).
 * griglia = { nu, nv, h }: nu × nv quote lungo u (da −a ad a) e v (da −b a b), h[j·nu + i].
 */
export function quotaPiano(p, x, z) {
  if (p.nastro) return vicinoNastro(p, x, z, Infinity).q;
  const G = p.griglia;
  if (!G) return p.q;
  const dx = x - p.cx, dz = z - p.cz;
  let lu = dx * p.ux + dz * p.uz, lv = -dx * p.uz + dz * p.ux;
  lu = lu < -p.a ? -p.a : lu > p.a ? p.a : lu;
  lv = lv < -p.b ? -p.b : lv > p.b ? p.b : lv;
  const fu = (lu + p.a) / (2 * p.a) * (G.nu - 1), fv = (lv + p.b) / (2 * p.b) * (G.nv - 1);
  let i = Math.floor(fu), j = Math.floor(fv);
  if (i > G.nu - 2) i = G.nu - 2;
  if (j > G.nv - 2) j = G.nv - 2;
  const tu = fu - i, tv = fv - j, h = G.h, n = G.nu;
  const a = h[j * n + i] + (h[j * n + i + 1] - h[j * n + i]) * tu;
  const b = h[(j + 1) * n + i] + (h[(j + 1) * n + i + 1] - h[(j + 1) * n + i]) * tu;
  return a + (b - a) * tv;
}

/** Distanza con segno (m) dal contorno di un piano: negativa dentro. */
export function distanzaPiano(p, x, z) {
  if (p.nastro) return vicinoNastro(p, x, z).d - p.mezza;
  const dx = x - p.cx, dz = z - p.cz;
  const lu = dx * p.ux + dz * p.uz, lv = -dx * p.uz + dz * p.ux;
  const qx = (lu < 0 ? -lu : lu) - (p.a - p.r), qy = (lv < 0 ? -lv : lv) - (p.b - p.r);
  const ex = qx > 0 ? qx : 0, ey = qy > 0 ? qy : 0;
  const m = qx > qy ? qx : qy;
  const dr = Math.sqrt(ex * ex + ey * ey) + (m < 0 ? m : 0) - p.r;
  const P = p.poligono;
  // Contorno poligonale (rocche e borghi irregolari, M7): distanza con segno dal poligono. L'ingombro rettangolare
  // lo contiene, quindi fuori dalla portata del terrapieno basta la sua distanza (più piccola o uguale).
  if (!P || dr > p.s + TERRAPIENO.ritorno) return dr;
  let d2 = Infinity, dentro = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const xi = P[i][0], zi = P[i][1], xj = P[j][0], zj = P[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) dentro = !dentro;
    const ex2 = xj - xi, ez2 = zj - zi, l2 = ex2 * ex2 + ez2 * ez2;
    let t = l2 > 0 ? ((x - xi) * ex2 + (z - zi) * ez2) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const fx = x - xi - ex2 * t, fz = z - zi - ez2 * t, q2 = fx * fx + fz * fz;
    if (q2 < d2) d2 = q2;
  }
  const d = Math.sqrt(d2);
  return dentro ? -d : d;
}

// Terrapieno come quelli veri: dal contorno di ogni piano il terreno può scostarsi dal piano al più di
// TERRAPIENO.pendenza (tangente di 25°) per metro: riporto dove il terreno è più basso, sterro dove è più alto
// (h dentro [q − d·T, q + d·T] per ogni piano). Tra due piani vicini i vincoli si contraddicono vicino al
// contorno comune: vince il piano più basso (resta piatto fino al bordo) e nel più alto il terreno scende a 25°
// verso il bordo. Lì il piano più alto avrà il suo pavimento costruito (`quotaSuolo`, come il cortile di M4) e il
// muro di contenimento (passi 3–4): il terreno resta sotto il pavimento e dietro il muro, mai sopra. Su un versante più ripido di 25° il cono non raggiunge mai il terreno: oltre la larghezza
// della scarpata del piano (p.s) si torna al terreno naturale in TERRAPIENO.ritorno m.
export const TERRAPIENO = { pendenza: 0.4663076581549986, ritorno: 30 };

/** Quota h del punto con i terrapieni dei luoghi: dentro un piano la sua quota, fuori scarpate a 25° al più. */
export function spianaLuoghi(carta, x, z, h) {
  const L = carta.luoghi;
  if (!L) return h;
  for (let k = 0; k < L.length; k++) {
    const l = L[k], P = l.piani;
    if (!P) continue;
    const ex = x - l.x, ez = z - l.z;
    if (ex * ex + ez * ez > l.raggioPiani * l.raggioPiani) continue;
    const r = spianaPiani(P, x, z, h);
    if (r !== null) return r;                         // i siti distano chilometri: al più uno tocca il punto
  }
  return h;
}

/**
 * Quota h del punto coi terrapieni di un solo luogo (i suoi piani), o null se nessun piano lo tocca. La usa anche il
 * generatore dei luoghi (luoghi.js) per conoscere il terreno finale attorno al borgo mentre ne disegna la rampa.
 */
export function spianaPiani(P, x, z, h) {
  const T = TERRAPIENO.pendenza;
  let lo = -Infinity, hi = Infinity, ritorno = 0;
  // Rampe d'accesso lungo le mura (luoghi.js, tipo 'rampa'): dentro la loro impronta il terreno è la rampa, prima di
  // combinare gli altri piani (un tratto più basso a pochi metri, o il pianoro del borgo, la tirerebbero su o giù).
  // Dove un tratto in pendenza entra in un pezzo piano (pianerottolo, ripiano d'angolo) vale il tratto, come per il
  // lastricato (js/3d/borgo3d.js, quotaIn): prima valeva il primo pezzo trovato, quasi sempre quello piano, e il terreno
  // usciva fino a 0,8 m sopra il lastricato del tratto già in discesa (segnalato dall'utente a Wilfield).
  // Fra due pezzi piani sovrapposti (ripiani d'angolo di due tornanti) vale il più alto: il suo lastricato copre l'altro.
  let piatto = -Infinity;
  for (let j = 0; j < P.length; j++) {
    const p = P[j];
    if (p.tipo !== 'rampa' || distanzaPiano(p, x, z) > 0) continue;
    const q = p.griglia || p.nastro ? quotaPiano(p, x, z) : p.q;
    if (p.parte === 'tratto' || p.parte === 'nastro') return q;
    if (q > piatto) piatto = q;
  }
  if (piatto > -Infinity) return piatto;
  for (let j = 0; j < P.length; j++) {
    const p = P[j];
    let d = distanzaPiano(p, x, z);
    // Peso del piano: 1 fino alla sua scarpata, poi scende fino a zero in TERRAPIENO.ritorno m.
    const f = 1 - smoothstep(p.s, p.s + TERRAPIENO.ritorno, d);
    if (f > ritorno) ritorno = f;
    if (f <= 0) continue;
    if (d < 0) d = 0;
    const q = p.griglia || p.nastro ? quotaPiano(p, x, z) : p.q;
    const a = q - d * T, b = q + d * T;
    if (a > lo) lo = a;
    if (b < hi) hi = b;
  }
  if (ritorno <= 0) return null;
  const c = lo <= hi ? (h < lo ? lo : h > hi ? hi : h) : hi;
  return h + ritorno * (c - h);
}

/**
 * Laghetti della landa (richiesta dell'utente: «laghetti nelle conche»; decisione: solo nella landa, nessun ruscello):
 * conche chiuse del terreno base dentro la landa (priority flood con uscite al bordo della zona, sull'acqua e sul
 * mare), di LAGHETTI.area ettari e al più LAGHETTI.profondita m. Ogni laghetto ha il formato dei laghi fini della
 * modalità reale ({ x0, z0, nx, nz, passo, livello, d }: d = celle dalla riva, 0 fuori): livello dove la conca trabocca.
 */
export const LAGHETTI = { zona: 0.5, minima: 0.5, area: [0.4, 25], profondita: 6 };
function trovaLaghetti(carta, P, nx, nz, h, acqua, flag) {
  const n = nx * nz, Z = new Uint8Array(n);
  let celle = 0;
  for (let r = 0; r < nz; r++) for (let c = 0; c < nx; c++) {
    const x = c * P, z = r * P;
    if (pesoLanda(carta, x, z) > LAGHETTI.zona) { Z[r * nx + c] = 1; celle++; }
  }
  if (!celle) return [];
  // Priority flood nella zona: uscite al bordo della zona, sull'acqua (fiumi, laghi) e vicino al mare.
  const F = new Float32Array(n).fill(Infinity), fatto = new Uint8Array(n), heap = [];
  const spingi = (k, v) => {
    heap.push(k, v);
    let i = heap.length / 2 - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p * 2 + 1] <= heap[i * 2 + 1]) break;
      [heap[p * 2], heap[i * 2]] = [heap[i * 2], heap[p * 2]]; [heap[p * 2 + 1], heap[i * 2 + 1]] = [heap[i * 2 + 1], heap[p * 2 + 1]]; i = p; }
  };
  const togli = () => {
    const k = heap[0], v = heap[1], lk = heap[heap.length - 2], lv = heap[heap.length - 1];
    heap.length -= 2;
    if (heap.length) {
      heap[0] = lk; heap[1] = lv;
      let i = 0;
      for (;;) { const a = 2 * i + 1, b = a + 1, m0 = heap.length / 2; let m = i;
        if (a < m0 && heap[a * 2 + 1] < heap[m * 2 + 1]) m = a;
        if (b < m0 && heap[b * 2 + 1] < heap[m * 2 + 1]) m = b;
        if (m === i) break;
        [heap[m * 2], heap[i * 2]] = [heap[i * 2], heap[m * 2]]; [heap[m * 2 + 1], heap[i * 2 + 1]] = [heap[i * 2 + 1], heap[m * 2 + 1]]; i = m; }
    }
    return [k, v];
  };
  const V4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let r = 0; r < nz; r++) for (let c = 0; c < nx; c++) {
    const k = r * nx + c;
    if (!Z[k]) continue;
    let bordo = c === 0 || r === 0 || c === nx - 1 || r === nz - 1;
    for (const [dc, dr] of V4) { const cc = c + dc, rr = r + dr; if (cc >= 0 && rr >= 0 && cc < nx && rr < nz && !Z[rr * nx + cc]) bordo = true; }
    if (bordo || h[k] < 0.3 || (flag[k] & LAGO) || !Number.isNaN(acqua[k])) { F[k] = h[k]; fatto[k] = 1; spingi(k, h[k]); }
  }
  while (heap.length) {
    const [k, v] = togli(), c = k % nx, r = (k - c) / nx;
    for (const [dc, dr] of V4) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= nx || rr >= nz) continue;
      const j = rr * nx + cc;
      if (!Z[j] || fatto[j]) continue;
      fatto[j] = 1; F[j] = h[j] > v ? h[j] : v; spingi(j, F[j]);
    }
  }
  // Conche: celle sotto il pelo dello stesso livello, unite; si tengono quelle della misura giusta.
  const comp = new Int32Array(n).fill(-1), out = [], ha = P * P / 1e4;
  for (let k = 0; k < n; k++) {
    if (!Z[k] || comp[k] >= 0 || !(F[k] - h[k] >= LAGHETTI.minima)) continue;
    const lv = F[k], id = out.length + 1e6, pila = [k], celleL = [];
    comp[k] = id;
    let prof = 0;
    while (pila.length) {
      const u = pila.pop(), c = u % nx, r = (u - c) / nx;
      celleL.push(u); prof = Math.max(prof, F[u] - h[u]);
      for (const [dc, dr] of V4) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= nx || rr >= nz) continue;
        const j = rr * nx + cc;
        if (!Z[j] || comp[j] >= 0 || F[j] - h[j] < 0.05 || Math.abs(F[j] - lv) > 0.01) continue;
        comp[j] = id; pila.push(j);
      }
    }
    const area = celleL.length * ha;
    if (area < LAGHETTI.area[0] || area > LAGHETTI.area[1] || prof > LAGHETTI.profondita) continue;
    out.push(formatoLago(celleL, nx, P, lv, area));
  }
  return out;
}

/**
 * Terreno «senza strade» su tutta la Carta, a `passo` m: rilievo, fiumi e terrapieni dei luoghi, cioè `quotaFinale`
 * meno lo spianamento delle strade. Si calcola dopo i luoghi, riusando la griglia di `quotaMondo` che `fiumiFini` ha
 * già fatto. Serve a due cose: la ricerca dei tracciati delle strade lo legge invece di ricalcolare il terreno cella per
 * cella (era il 58 % del tempo del precalcolo), e la griglia del mondo (G1) parte da qui e vi aggiunge solo le strade.
 */
export function terrenoBase(carta, avanzamento = null) {
  const R = carta._rilievoFine;
  if (!R) return null;
  // Prima i percorsi definitivi dei fiumi su tutta la mappa: finché un tratto non è cercato, `scavaFiumi` usa il
  // tracciato grezzo della Carta. Misurando, oggi le due strade danno la stessa quota (dopo G2 i fiumi seguono già il
  // rilievo fine e alla raffinatura resta poco da correggere), ma il terreno base è la base di tutto il resto e non
  // deve dipendere da quel caso: il lavoro lo pagherebbero comunque le strade e la griglia un attimo dopo.
  raffinaZona(carta, carta.cols * carta.cella / 2, carta.rows * carta.cella / 2, Math.max(carta.cols, carta.rows) * carta.cella);
  const t0 = performance.now(), { passo: P, nx, nz, g } = R, n = nx * nz;
  // La landa si spegne vicino a rocche e borghi, che quando fiumiFini ha fatto la griglia non c'erano ancora: lì la
  // quota si rifà (pochi punti attorno a ogni luogo).
  for (const l of carta.luoghi ?? []) {
    const Rl = (l.raggioPiani ?? 200) + LANDA.luoghi[1];
    for (let r = Math.max(0, Math.floor((l.z - Rl) / P)); r <= Math.min(nz - 1, Math.ceil((l.z + Rl) / P)); r++) {
      for (let c = Math.max(0, Math.floor((l.x - Rl) / P)); c <= Math.min(nx - 1, Math.ceil((l.x + Rl) / P)); c++) {
        const x = c * P, z = r * P;
        if ((x - l.x) * (x - l.x) + (z - l.z) * (z - l.z) <= Rl * Rl && pesoLandaSenzaLuoghi(carta, x, z) > 0) g[r * nx + c] = quotaMondo(carta, x, z);
      }
    }
  }
  const h = new Float32Array(n), acqua = new Float32Array(n), flag = new Uint8Array(n);
  const esito = { quota: 0, livello: NaN };
  for (let r = 0; r < nz; r++) {
    if (avanzamento && r % 64 === 0) avanzamento(r / nz);
    for (let c = 0; c < nx; c++) {
      const i = r * nx + c, x = c * P, z = r * P;
      const q = spianaLuoghi(carta, x, z, scavaFiumi(carta, x, z, g[i], esito));
      let w = esito.livello;
      if (Number.isNaN(w)) { const l = livelloLago(carta, x, z); if (l > q) { w = l; flag[i] = LAGO; } }
      h[i] = q; acqua[i] = w;
    }
  }
  // Laghetti nelle conche della landa (passo 2): dal terreno base appena fatto; poi le celle attorno si rifanno con
  // l'acqua e la riva dei laghetti (scavaFiumi → conRiva, livelloLago).
  const landa = trovaLaghetti(carta, P, nx, nz, h, acqua, flag);
  carta.laghetti = (carta.laghetti ?? []).filter((l) => l.fiume).concat(landa);
  for (const l of landa) {
    const c0 = Math.max(0, Math.round(l.x0 / P) - 1), r0 = Math.max(0, Math.round(l.z0 / P) - 1);
    for (let r = r0; r <= Math.min(nz - 1, r0 + l.nz + 1); r++) for (let c = c0; c <= Math.min(nx - 1, c0 + l.nx + 1); c++) {
      const i = r * nx + c, x = c * P, z = r * P;
      esito.livello = NaN;
      const q = spianaLuoghi(carta, x, z, scavaFiumi(carta, x, z, g[i], esito));
      let w = esito.livello;
      if (Number.isNaN(w)) { const lv = livelloLago(carta, x, z); if (lv > q) { w = lv; flag[i] |= LAGO; } }
      h[i] = q; acqua[i] = w;
    }
  }
  // Dove il terreno è ripido la griglia appiattisce dossi e incisioni, e chi la legge per cercare un percorso ci
  // finisce dentro: il secondo bit di `flag` dice quali celle non sono affidabili, così la ricerca ricalcola solo lì.
  for (let r = 0; r < nz; r++) {
    for (let c = 0; c < nx; c++) {
      const i = r * nx + c, q = h[i];
      let d = 0;
      if (c > 0) d = Math.max(d, Math.abs(q - h[i - 1]));
      if (c < nx - 1) d = Math.max(d, Math.abs(q - h[i + 1]));
      if (r > 0) d = Math.max(d, Math.abs(q - h[i - nx]));
      if (r < nz - 1) d = Math.max(d, Math.abs(q - h[i + nx]));
      if (d > RIPIDO_BASE * P) flag[i] |= RIPIDO;
    }
  }
  carta.terrenoBase = { passo: P, nx, nz, h, acqua, flag, ms: Math.round(performance.now() - t0) };
  carta._rilievoFine = null;                               // la griglia di quotaMondo non serve più
  return carta.terrenoBase;
}

/**
 * Rifà il terreno base entro R m da (x0, z0) (quando un luogo cambia i suoi piani dopo terrenoBase: la porta e la rampa
 * dei monasteri, js/mondo/siti.js). Stessa quota di terrenoBase; i bit RIPIDO si ricalcolano sulla zona.
 */
export function aggiornaTerrenoBase(carta, x0, z0, R) {
  const B = carta.terrenoBase;
  if (!B) return;
  const { passo: P, nx, nz, h, acqua, flag } = B, esito = { quota: 0, livello: NaN };
  const c0 = Math.max(0, Math.floor((x0 - R) / P)), c1 = Math.min(nx - 1, Math.ceil((x0 + R) / P));
  const r0 = Math.max(0, Math.floor((z0 - R) / P)), r1 = Math.min(nz - 1, Math.ceil((z0 + R) / P));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const i = r * nx + c, x = c * P, z = r * P;
    esito.livello = NaN;
    const q = spianaLuoghi(carta, x, z, scavaFiumi(carta, x, z, quotaMondo(carta, x, z), esito));
    let w = esito.livello;
    flag[i] &= ~LAGO;
    if (Number.isNaN(w)) { const l = livelloLago(carta, x, z); if (l > q) { w = l; flag[i] |= LAGO; } }
    h[i] = q; acqua[i] = w;
  }
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const i = r * nx + c, q = h[i];
    let d = 0;
    if (c > 0) d = Math.max(d, Math.abs(q - h[i - 1]));
    if (c < nx - 1) d = Math.max(d, Math.abs(q - h[i + 1]));
    if (r > 0) d = Math.max(d, Math.abs(q - h[i - nx]));
    if (r < nz - 1) d = Math.max(d, Math.abs(q - h[i + nx]));
    flag[i] = d > RIPIDO_BASE * P ? flag[i] | RIPIDO : flag[i] & ~RIPIDO;
  }
}

/** Pendenza oltre la quale la griglia del terreno base non è affidabile e la quota va ricalcolata esatta. */
export const RIPIDO_BASE = 0.12;
const LAGO = 1;        // flag del terreno base: l'acqua della cella è un lago, non l'alveo di un fiume
const RIPIDO = 2;      // flag del terreno base: versante ripido, la quota interpolata non basta

/** True se il punto sta su un versante ripido, dove `quotaBase` non basta (mappa calcolata con la griglia). */
export function terrenoRipido(carta, x, z) {
  const B = carta.terrenoBase;
  if (!B) return true;
  const c = Math.round(x / B.passo), r = Math.round(z / B.passo);
  if (c < 0 || r < 0 || c >= B.nx || r >= B.nz) return true;
  return (B.flag[r * B.nx + c] & RIPIDO) !== 0;
}

/** Quota (m) del terreno senza strade nel punto (x, z), dalla griglia (bilineare); NaN se la Carta non ce l'ha. */
export function quotaBase(carta, x, z) {
  const B = carta.terrenoBase;
  if (!B) return NaN;
  let fx = x / B.passo, fz = z / B.passo;
  fx = fx < 0 ? 0 : fx > B.nx - 1.001 ? B.nx - 1.001 : fx;
  fz = fz < 0 ? 0 : fz > B.nz - 1.001 ? B.nz - 1.001 : fz;
  const c = Math.floor(fx), r = Math.floor(fz), u = fx - c, v = fz - r, i = r * B.nx + c, H = B.h;
  return (H[i] * (1 - u) + H[i + 1] * u) * (1 - v) + (H[i + B.nx] * (1 - u) + H[i + B.nx + 1] * u) * v;
}

/**
 * Distanza dall'acqua corrente (m) su tutta la Carta, a `passo` m: fiumi, torrenti, laghi e mare. Calcolata una volta
 * con i fiumi fini (onda su griglia, 8 direzioni) e salvata nella Carta: serve a chi sceglie dove stanno insediamenti e
 * campi [richiesta dell'utente, novembre 2026: «villaggi e borghi stavano per necessità vicino a un fiume»], senza
 * ricalcolare niente. `distanzaAcqua(carta, x, z)` la legge (bilineare).
 */
export const ACQUA_VICINA = { passo: 125, massimo: 20000 };
export function mappaAcqua(carta) {
  const P = ACQUA_VICINA.passo, C = carta.cella;
  const nx = Math.round(carta.cols * C / P) + 1, nz = Math.round(carta.rows * C / P) + 1, n = nx * nz;
  // Due mappe: `d` da qualsiasi acqua, `dolce` solo da fiumi, torrenti e laghi interni [chiesto dalla sessione M8:
  // un villaggio a 500 m da un fiume è normale, uno a 500 m dal mare su una costa a picco no, e un mulino sul mare
  // non esiste].
  const d = new Float32Array(n).fill(Infinity), dolce = new Float32Array(n).fill(Infinity);
  const metti = (A, q, r) => { if (q >= 0 && r >= 0 && q < nx && r < nz) A[r * nx + q] = 0; };
  for (const f of carta.fiumi ?? []) {                      // punti dei corsi d'acqua (x, y in km)
    const m = f.length / 4;
    for (let k = 0; k < m; k++) {
      const q = Math.round(f[k * 4] * C / P), r = Math.round(f[k * 4 + 1] * C / P);
      metti(d, q, r); metti(dolce, q, r);
    }
  }
  for (let r = 0; r < nz; r++) for (let q = 0; q < nx; q++) {   // laghi e mare, dalle celle della Carta
    const c = Math.min(carta.cols - 1, Math.floor(q * P / C)), rr = Math.min(carta.rows - 1, Math.floor(r * P / C));
    const a = carta.acque[rr * carta.cols + c];
    if (a === ACQUA.TERRA) continue;
    metti(d, q, r);
    if (a === ACQUA.LAGO) metti(dolce, q, r);                 // il lago costiero è salmastro, il mare no di certo
  }
  for (const l of carta.laghetti ?? []) {                    // laghi fini (sbarramento, landa): acqua dolce
    for (let j = 0; j < l.nz; j++) for (let i = 0; i < l.nx; i++) {
      if (!l.d[j * l.nx + i]) continue;
      const q = Math.round((l.x0 + i * l.passo) / P), r = Math.round((l.z0 + j * l.passo) / P);
      metti(d, q, r); metti(dolce, q, r);
    }
  }
  // Trasformata di distanza a due passate (chamfer 3×3, pesi 1 e √2): errore di qualche per cento, basta per scegliere
  // dove sta un insediamento, e costa una sola scansione avanti e una indietro.
  const Dr = P, Dd = P * Math.SQRT2;
  for (const A of [d, dolce]) {
    const tocca = (i, j, w) => { const v = A[j] + w; if (v < A[i]) A[i] = v; };
    for (let r = 0; r < nz; r++) {
      for (let q = 0; q < nx; q++) {
        const i = r * nx + q;
        if (A[i] === 0) continue;
        if (q > 0) tocca(i, i - 1, Dr);
        if (r > 0) {
          tocca(i, i - nx, Dr);
          if (q > 0) tocca(i, i - nx - 1, Dd);
          if (q < nx - 1) tocca(i, i - nx + 1, Dd);
        }
      }
    }
    for (let r = nz - 1; r >= 0; r--) {
      for (let q = nx - 1; q >= 0; q--) {
        const i = r * nx + q;
        if (A[i] === 0) continue;
        if (q < nx - 1) tocca(i, i + 1, Dr);
        if (r < nz - 1) {
          tocca(i, i + nx, Dr);
          if (q > 0) tocca(i, i + nx - 1, Dd);
          if (q < nx - 1) tocca(i, i + nx + 1, Dd);
        }
      }
    }
    for (let i = 0; i < n; i++) if (A[i] > ACQUA_VICINA.massimo) A[i] = ACQUA_VICINA.massimo;
  }
  carta.acquaVicina = { passo: P, nx, nz, d, dolce };
  return carta.acquaVicina;
}

/**
 * Distanza (m) dall'acqua nel punto (x, z) del mondo, dalla mappa della Carta (bilineare). Con `dolce` vale solo per
 * fiumi, torrenti e laghi interni: mare e laghi costieri non contano.
 */
export function distanzaAcqua(carta, x, z, dolce = false) {
  const A = carta.acquaVicina;
  if (!A) return NaN;
  let fx = x / A.passo, fz = z / A.passo;
  fx = fx < 0 ? 0 : fx > A.nx - 1.001 ? A.nx - 1.001 : fx;
  fz = fz < 0 ? 0 : fz > A.nz - 1.001 ? A.nz - 1.001 : fz;
  const c = Math.floor(fx), r = Math.floor(fz), u = fx - c, v = fz - r, i = r * A.nx + c, D = dolce ? A.dolce : A.d;
  return (D[i] * (1 - u) + D[i + 1] * u) * (1 - v) + (D[i + A.nx] * (1 - u) + D[i + A.nx + 1] * u) * v;
}

/**
 * Griglia del mondo generato (passo G1 del piano «Mondo generato in anticipo», docs/ESPLORAZIONE_3D.md): quota finale
 * (`quotaFinale`, con i percorsi di tutti i fiumi già cercati) e livello dell'acqua (fiumi e laghi; NaN asciutto) su tutta
 * la Carta, a `passo` m. Calcolata una volta nel Worker e salvata con la Carta: la Carta zoomata la legge invece di
 * ricalcolare il rilievo a ogni zoom.
 */
export const GRIGLIA = { passo: 62.5 };
export function grigliaMondo(carta, avanzamento = null, passo = GRIGLIA.passo) {
  const t0 = performance.now();
  raffinaZona(carta, carta.cols * carta.cella / 2, carta.rows * carta.cella / 2, Math.max(carta.cols, carta.rows) * carta.cella);
  const nx = Math.round(carta.cols * carta.cella / passo) + 1, nz = Math.round(carta.rows * carta.cella / passo) + 1;
  const h = new Float32Array(nx * nz), acqua = new Float32Array(nx * nz);
  const seme = derivaSeme(carta.seme, 101), esito = { quota: 0, livello: NaN };
  const B = carta.terrenoBase && carta.terrenoBase.passo === passo
    && carta.terrenoBase.nx === nx && carta.terrenoBase.nz === nz ? carta.terrenoBase : null;
  for (let r = 0; r < nz; r++) {
    if (avanzamento && r % 64 === 0) avanzamento(r / nz);
    for (let c = 0; c < nx; c++) {
      const x = c * passo, z = r * passo, i = r * nx + c;
      // Con il terreno base (rilievo, fiumi e terrapieni già calcolati sulla stessa griglia) resta solo lo
      // spianamento delle strade: il rilievo non si ricalcola. Sui piani dei luoghi no, perché là l'ordine è
      // invertito (quotaFinale): quelle celle, poche, si rifanno esatte dopo il giro.
      if (B) {
        // `spianaStrade` guarda l'alveo dei fiumi (sotto un ponte il fiume resta), non i laghi: il livello di un lago
        // non va passato come se fosse acqua corrente, o la strada non scaverebbe il suo ripiano.
        const inLago = (B.flag[i] & LAGO) !== 0;
        esito.livello = inLago ? NaN : B.acqua[i];
        h[i] = spianaStrade(carta, x, z, spianaVillaggi(carta, x, z, B.h[i]), esito);
        acqua[i] = inLago && !(B.acqua[i] > h[i]) ? NaN : B.acqua[i];
        continue;
      }
      const q = quotaFinale(carta, x, z, seme, esito);
      let w = esito.livello;
      if (Number.isNaN(w)) { const l = livelloLago(carta, x, z); if (l > q) w = l; }
      h[i] = q; acqua[i] = w;
    }
  }
  if (B) for (const l of carta.luoghi ?? []) {        // celle dentro i terrapieni: quota finale esatta
    const R = l.raggioPiani ?? 300;
    const c0 = Math.max(0, Math.floor((l.x - R) / passo)), c1 = Math.min(nx - 1, Math.ceil((l.x + R) / passo));
    const r0 = Math.max(0, Math.floor((l.z - R) / passo)), r1 = Math.min(nz - 1, Math.ceil((l.z + R) / passo));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = c * passo, z = r * passo, i = r * nx + c;
      if (!dentroPiano(carta, x, z)) continue;
      const q = quotaFinale(carta, x, z, seme, esito);
      let w = esito.livello;
      if (Number.isNaN(w)) { const lg = livelloLago(carta, x, z); if (lg > q) w = lg; }
      h[i] = q; acqua[i] = w;
    }
  }
  return { passo, nx, nz, h, acqua, ms: performance.now() - t0 };
}

/** Quota e acqua dalla griglia, interpolate (bilineare) nel punto (x, z) del mondo; out = { quota, acqua }. */
export function leggiGriglia(G, x, z, out = { quota: 0, acqua: NaN }) {
  let fx = x / G.passo, fz = z / G.passo;
  fx = fx < 0 ? 0 : fx > G.nx - 1.001 ? G.nx - 1.001 : fx;
  fz = fz < 0 ? 0 : fz > G.nz - 1.001 ? G.nz - 1.001 : fz;
  const c = Math.floor(fx), r = Math.floor(fz), u = fx - c, v = fz - r, i = r * G.nx + c, n = G.nx;
  const H = G.h;
  out.quota = (H[i] * (1 - u) + H[i + 1] * u) * (1 - v) + (H[i + n] * (1 - u) + H[i + n + 1] * u) * v;
  // Acqua: la più vicina (i bordi di fiumi e laghi restano netti come nelle Scene).
  const k = (v < 0.5 ? i : i + n) + (u < 0.5 ? 0 : 1);
  out.acqua = G.acqua[k];
  return out;
}

/**
 * Quota finale del mondo nel punto (x, z): rilievo (quotaMondo), fiumi e laghi (scavaFiumi), strade (spianaStrade,
 * solo dove il tracciato fine è già stato cercato), terrapieni dei luoghi (spianaLuoghi), terrazzi dei villaggi
 * (spianaVillaggi). Unico punto usato da blocco, orizzonte e Carta zoomata.
 */
export function quotaFinale(carta, x, z, seedDettaglio = derivaSeme(carta.seme, 101), esito = _esito, pesi = null) {
  const q = quotaSenzaApprodi(carta, x, z, seedDettaglio, esito, pesi);
  // Sulla soglia di un guado lo scavo della discesa a un approdo non scende (seme 11: 1,8 m d'acqua sulla strada).
  return carta.traghetti?.length && !esito.guado ? scavaApprodi(carta, x, z, q) : q;
}

function quotaSenzaApprodi(carta, x, z, seedDettaglio, esito, pesi) {
  const h0 = quotaMondo(carta, x, z, seedDettaglio, pesi);
  const h1 = scavaFiumi(carta, x, z, h0, esito);
  const h = carta.siti ? gradinoCascate(carta, x, z, h1, esito) : h1;
  esito.strada = 0; esito.guado = false;
  // Sui piani dei luoghi vince il terrapieno; fuori, la strada scava il suo ripiano anche nelle scarpate dei terrapieni
  // (prima la scarpata passava sopra la strada e verso la rocca restavano tratti a 30–45°, segnalato dall'utente). La
  // quota della strada tiene già conto dei terrapieni (js/mondo/strade.js, terrenoLuoghi).
  if (dentroPiano(carta, x, z)) return spianaLuoghi(carta, x, z, spianaStrade(carta, x, z, h, esito));
  // Terrazzi dei villaggi (js/mondo/villaggi.js) sotto le strade: la via principale è la strada col suo ripiano.
  const base = spianaVillaggi(carta, x, z, spianaLuoghi(carta, x, z, h));
  const r = spianaStrade(carta, x, z, base, esito);
  return Number.isNaN(esito.livello) ? r : alveoStrade(carta, x, z, h0, base, r, esito);
}

/**
 * Alveo e strade (segnalato dall'utente: su un pendio, dove una strada attraversa un ruscello, «l'acqua sborda e forma onde
 * in rilievo, più alte del terreno a fianco»). Lo sterro della strada abbassava il pendio ai lati del torrente fino a 12 m,
 * ma l'alveo restava al suo pelo: il torrente correva su un muretto sopra il terreno. Al guado il letto sale alla soglia
 * della strada anche sopra il pelo: una diga, e il nastro d'acqua la scavalcava a gobba. Ora l'alveo scende con lo
 * sterro (letto e pelo di quanto la strada abbassa il terreno senza il fiume in quel punto) e, dove la soglia del guado
 * sta sopra il pelo, l'acqua le scorre sopra in un velo di `velo` m: a valle un salto. In `esito.strada` lo spostamento
 * del pelo (per il nastro, tracciatiFiumi). `h0`: terreno senza fiume; `base`: l'alveo prima della strada; `r`: dopo.
 */
export const ALVEO_STRADE = { velo: 0.05, guado: 0.01, passo: 1, pozza: 1.5, sotto: 0.6, sfuma: 1, acquaGuado: 0.35, fasciaGuado: 1 };
const _asciutto = { quota: 0, livello: NaN };
function alveoStrade(carta, x, z, h0, base, r, esito) {
  _asciutto.livello = NaN;
  const nat = spianaVillaggi(carta, x, z, spianaLuoghi(carta, x, z, h0));
  const asciutto = spianaStrade(carta, x, z, nat, _asciutto), liv0 = esito.livello;
  // Solo dove lo sterro porta la riva sotto il pelo (oltre `sotto` m, pieno da `sotto` + `sfuma`): ai guadi in pianura la
  // strada scende nel letto apposta (soglia 0,35 m sotto il pelo) e lì il pelo non va abbassato (segnalato dall'utente:
  // cavaliere sommerso al guado).
  const taglio = (nat - asciutto) * smoothstep(ALVEO_STRADE.sotto, ALVEO_STRADE.sotto + ALVEO_STRADE.sfuma, liv0 - asciutto);
  let letto = r, liv = liv0;
  // Sulla carreggiata di un guado (segnalato dall'utente: cavaliere sommerso): il fondo resta alla soglia della strada e
  // l'acqua le sta al più `acquaGuado` m sopra; dove la strada passa più in basso del pelo il pelo scende lì (uno
  // scalino d'acqua sulla soglia), invece di abbassare fondo e acqua insieme con lo sterro.
  distanzaStrada(carta, x, z, _dGuado);
  if (_dGuado.tipo === 2 && _dGuado.d <= _dGuado.semi + (_dGuado.banchina ?? 0) + ALVEO_STRADE.fasciaGuado) {
    liv = Math.min(liv, letto + ALVEO_STRADE.acquaGuado);
    esito.guado = true;
  } else if (taglio > 0) { letto -= taglio; liv -= taglio; }
  if (r > base + ALVEO_STRADE.guado && letto > liv - ALVEO_STRADE.velo) liv = letto + ALVEO_STRADE.velo;
  esito.livello = liv; esito.strada = liv - liv0;
  return letto;
}
const _dGuado = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' };

/**
 * Approdi con il pontile (traghetti di lago e rotte per mare; il barcaiolo ha la barca in secca): punto di partenza del
 * pontile sulla terra asciutta, verso l'acqua, pelo dell'acqua e quota dell'impalcato; e la discesa scavata nella riva.
 * Segnalato dall'utente: tra la riva alta e il pontile c'era un gradino che il cavallo non scendeva («uno scavo nel
 * terrapieno che porta dolcemente al pontile»), e alla foce di un fiume il pontile stava in mezzo all'acqua: il punto di
 * riva della Carta guarda solo il mare e i laghi, non l'acqua del fiume, che nelle Scene alla foce è più larga.
 * Calcolati alla prima richiesta e tenuti con la Carta (come i tracciati fini delle strade): la Carta salvata non cambia.
 * pendenza: tangente della discesa (12°: il cavallo ci trotta, js/3d/cavallo3d.js); sponda: tangente delle pareti dello
 * scavo; piazzale: larghezza e profondità (m) dello spiazzo dietro l'impalcato; lungo: m al più della discesa; aTerra: m al più dell'impalcato sulla terra; cerca: m entro cui cercare la terra asciutta se il punto di riva è in acqua.
 */
export const APPRODO_SCENA = { sopra: 0.75, largo: 4.5, piazzale: [12, 12], pianoPiazzale: 0.03, pendenza: Math.tan(12 * Math.PI / 180), sponda: Math.tan(35 * Math.PI / 180),
  lungo: 60, passoProfilo: 0.5, aTerra: 6, cerca: 80, asciutto: 0.15, doppioni: 30, cella: 128 };

/** Tutti gli approdi della Carta (doppioni uniti, prima i pontili), con `tipo` 'pontile' | 'secca' | 'palo'. */
export function approdiCarta(carta) {
  if (carta._approdi) return carta._approdi;
  const tutti = [];
  for (const t of carta.traghetti ?? []) {
    for (const [a, lato] of [[t.a, 'a'], [t.b, 'b']]) {
      if (!a.riva) continue;
      const tipo = t.tipo === 'barcaiolo' ? (lato === 'a' ? 'secca' : 'palo') : 'pontile';
      tutti.push({ a, tipo, lago: t.tipo !== 'mare' });
    }
  }
  // Prima i pontili: dove c'è già un pontile, la barca del barcaiolo sta ormeggiata lì e non serve altro.
  const peso = { pontile: 0, secca: 1, palo: 2 };
  tutti.sort((u, v) => peso[u.tipo] - peso[v.tipo]);
  const out = [], A = APPRODO_SCENA;
  for (const q of tutti) {
    if (out.some((o) => Math.hypot(o.a.px - q.a.px, o.a.pz - q.a.pz) < A.doppioni)) continue;
    out.push({ ...q, id: out.length });
  }
  // Indice per celle dei pontili (lo scavo tocca al più ~cella m attorno al punto di riva).
  const indice = new Map();
  for (const ap of out) {
    if (ap.tipo !== 'pontile') continue;
    const c = Math.floor(ap.a.px / A.cella), r = Math.floor(ap.a.pz / A.cella);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const k = (c + i) * 100003 + r + j;
      (indice.get(k) || indice.set(k, []).get(k)).push(ap);
    }
  }
  carta._approdi = out;
  carta._approdiIndice = indice;
  return out;
}

const _esA = { quota: 0, livello: NaN };
/** Pontile di un approdo nella Scena: { x, z, vx, vz, pelo, y } (m del mondo), calcolato una volta. */
export function pontileScena(carta, ap) {
  if (ap.scena) return ap.scena;
  const A = APPRODO_SCENA, a = ap.a, seme = derivaSeme(carta.seme, 101);
  raffinaZona(carta, a.px, a.pz, A.cerca + 60);
  // Pelo dell'acqua: il mare è a zero; un lago ha il suo livello (cercato verso il largo, dove c'è di sicuro).
  let pelo = 0;
  if (ap.lago) {
    for (const d of [10, 20, 35, 5]) {
      const l = livelloLago(carta, a.px + a.vx * d, a.pz + a.vz * d);
      if (!Number.isNaN(l)) { pelo = l; break; }
    }
  }
  // Asciutto: sopra il mare, il lago e l'acqua dei fiumi (alla foce il fiume allarga l'acqua oltre la riva della Carta).
  const asciutto = (x, z) => {
    const h = quotaNaturale(carta, x, z, seme, _esA, null);
    const w = Math.max(pelo, Number.isNaN(_esA.livello) ? -Infinity : _esA.livello);
    return h > w + A.asciutto;
  };
  let x = a.px, z = a.pz, vx = a.vx, vz = a.vz;
  if (!asciutto(x, z)) {
    // Prima indietro, lungo il verso dell'acqua; poi la terra asciutta più vicina, e il verso da lì al punto di riva.
    let trovato = false;
    for (let d = 1; d <= A.cerca && !trovato; d += 1) {
      if (asciutto(a.px - a.vx * d, a.pz - a.vz * d)) { x = a.px - a.vx * d; z = a.pz - a.vz * d; trovato = true; }
    }
    for (let r = 2; r <= A.cerca && !trovato; r += 2) {
      for (let k = 0; k < 48; k++) {
        const t = k / 48 * Math.PI * 2, qx = a.px + Math.cos(t) * r, qz = a.pz + Math.sin(t) * r;
        if (!asciutto(qx, qz)) continue;
        const l = Math.hypot(a.px - qx, a.pz - qz);
        x = qx; z = qz; vx = (a.px - qx) / l; vz = (a.pz - qz) / l; trovato = true; break;
      }
    }
  }
  // Alla foce l'acqua accanto al pontile è quella del fiume, più alta del mare: l'impalcato sta sopra di lei.
  quotaNaturale(carta, x + vx * 3, z + vz * 3, seme, _esA, null);
  if (!Number.isNaN(_esA.livello)) pelo = Math.max(pelo, _esA.livello);
  const y = pelo + A.sopra;
  // Dove finisce l'impalcato a terra (come js/3d/approdi3d.js: finché il terreno non arriva all'impalcato, al più
  // `aTerra` m): la discesa parte da lì, così una scarpata ripida subito dietro la riva non resta come gradino.
  let u0 = A.aTerra;
  for (let u = 0; u <= A.aTerra; u += 0.25) {
    if (quotaNaturale(carta, x - vx * u, z - vz * u, seme, _esA, null) >= y - 0.12) { u0 = u; break; }
  }
  // Profilo della discesa lungo l'asse, ogni `passoProfilo` m: segue il terreno dove è più basso e non sale mai più
  // di `pendenza` (dall'impalcato verso terra). Una retta sola lasciava le scarpate dove il terreno, più basso della
  // retta, poi risaliva di colpo.
  const dp = A.passoProfilo, n = Math.ceil(A.lungo / dp) + 1, profilo = new Float32Array(n);
  let prec = y;
  for (let i = 0; i < n; i++) {
    const u = i * dp;
    const h = u <= u0 ? y : quotaNaturale(carta, x - vx * u, z - vz * u, seme, _esA, null);
    prec = i === 0 ? y : Math.min(h, prec + dp * (u <= u0 + A.piazzale[1] ? A.pianoPiazzale : A.pendenza));
    profilo[i] = prec;
  }
  ap.scena = { x, z, vx, vz, pelo, y, u0, profilo };
  return ap.scena;
}

/** Terreno senza strade (rilievo, fiumi, terrapieni): il pontile non dipende dall'ordine in cui si cercano le strade. */
function quotaNaturale(carta, x, z, seme, esito) {
  return spianaLuoghi(carta, x, z, scavaFiumi(carta, x, z, quotaMondo(carta, x, z, seme), esito));
}

/** Discesa scavata nella riva dietro ogni pontile: dall'impalcato verso terra a `pendenza`, pareti a `sponda`. */
export function scavaApprodi(carta, x, z, h) {
  if (!carta.traghetti?.length) return h;
  approdiCarta(carta);
  const A = APPRODO_SCENA, l = carta._approdiIndice.get(Math.floor(x / A.cella) * 100003 + Math.floor(z / A.cella));
  if (!l) return h;
  for (const ap of l) {
    const S = pontileScena(carta, ap);
    const ex = x - S.x, ez = z - S.z, u = -(ex * S.vx + ez * S.vz), t = Math.abs(ex * S.vz - ez * S.vx);
    if (u < -1.5) continue;
    // Oltre `lungo` m (riva molto alta) la discesa finisce con una parete: lo scavo resta dentro l'indice.
    const f = Math.max(0, u) / A.passoProfilo, i = Math.min(S.profilo.length - 2, Math.floor(f)), k = Math.min(1, f - i);
    const asse = S.profilo[i] + (S.profilo[i + 1] - S.profilo[i]) * k;
    // Piazzale (largo × lungo) dietro l'impalcato, dove arriva la strada e un carro gira; poi la discesa.
    const mezza = u <= S.u0 + A.piazzale[1] ? A.piazzale[0] / 2 : A.largo / 2;
    let s = asse + (Math.max(0, t - mezza) + Math.max(0, u - A.lungo)) * A.sponda;
    // Fuori dalla discesa e dal piazzale le pareti dello scavo non tagliano le strade che passano (segnalato da
    // STRADE-TERRENO: seme 23, terreno 3 m sotto la maestra sulla testata di un ponte): al più la scarpata della strada.
    if (h > s && !suAccesso(carta, S, x, z)) {
      distanzaStrada(carta, x, z, _dApprodo);
      if (_dApprodo.d !== Infinity && _dApprodo.tipo !== 1) {
        const e = Math.max(0, _dApprodo.d - _dApprodo.semi - (_dApprodo.banchina ?? 0));
        s = Math.max(s, Math.min(h, _dApprodo.h - e * STRADE.scena.scarpata));
      }
    }
    if (h > s) h = s;
  }
  return h;
}
const _dApprodo = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' };
/**
 * Il punto sta sulla strada d'accesso del pontile (una strada fine che finisce entro `ACCESSO_APPRODO.capo` m dal pontile,
 * più `fascia` m oltre la carreggiata)? Quella scende con lo scavo; le altre strade no.
 */
export const ACCESSO_APPRODO = { capo: 30, fascia: 3 };
function suAccesso(carta, S, x, z) {
  if (!S.accessi) {
    S.accessi = [];
    for (const tr of trattiStrade(carta)) {
      const f = tr.fine, n = f?.x?.length ?? 0;
      if (n < 2) continue;
      if (Math.hypot(f.x[0] - S.x, f.z[0] - S.z) < ACCESSO_APPRODO.capo || Math.hypot(f.x[n - 1] - S.x, f.z[n - 1] - S.z) < ACCESSO_APPRODO.capo) S.accessi.push(f);
    }
  }
  for (const f of S.accessi) {
    const m = ACCESSO_APPRODO.fascia + f.semi + 2;
    for (let i = 0; i + 1 < f.x.length; i++) {
      const ax = f.x[i], az = f.z[i], vx = f.x[i + 1] - ax, vz = f.z[i + 1] - az, l2 = vx * vx + vz * vz;
      if (Math.abs(x - ax) > 40 || Math.abs(z - az) > 40) continue;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)) : 0;
      if (Math.hypot(x - ax - vx * t, z - az - vz * t) < m) return true;
    }
  }
  return false;
}

/** true se (x, z) sta su uno dei piani (terrapieni) di un luogo. */
function dentroPiano(carta, x, z) {
  const L = carta.luoghi;
  if (!L) return false;
  for (let k = 0; k < L.length; k++) {
    const l = L[k], P = l.piani;
    if (!P) continue;
    const ex = x - l.x, ez = z - l.z;
    if (ex * ex + ez * ez > l.raggioPiani * l.raggioPiani) continue;
    for (let j = 0; j < P.length; j++) if (distanzaPiano(P[j], x, z) < 0) return true;
    return false;
  }
  return false;
}

const _lago = { peso: 0, livello: NaN };

/**
 * Quota h con la riva dei laghi in quota: nella fascia attorno al lago (indicatore tra 0 e la soglia) sale
 * fino al livello + riva.sopra; dentro il lago, se `dentro`, vale il livello (per il letto dei fiumi).
 */
function conRiva(carta, x, z, h, dentro = true) {
  const R = FIUMI_SCENA.riva;
  h = colma(carta, x, z, h);
  h = scavaLanche(carta, x, z, h);
  pesoLago(carta, x, z, _lago);
  if (_lago.peso <= 0) return h;
  if (_lago.peso >= R.soglia) {
    if (dentro) return _lago.livello;
    if (carta.rilievoFine) return h;               // modalità reale: i laghetti fini hanno le rive del rilievo vero
    // Spiaggia (segnalato dall'utente: «un gradino enorme nel lago», riva a scalini e dirupo scuro): il fondo naturale
    // restava fino a 22 m sotto il pelo proprio sulla soglia, dove fuori la riva sta sopra il pelo, una parete lungo
    // tutto il bordo dell'acqua (seme 570549 a 116,06 · 8,55 km). Ora vicino alla soglia il fondo sale verso il pelo.
    const S = R.spiaggia, fondo = _lago.livello - S.bordo - S.fondo * smoothstep(R.soglia, R.soglia + S.fascia, _lago.peso);
    return h < fondo ? fondo : h;
  }
  const riva = _lago.livello + R.sopra;
  // Nella fascia il terreno non resta mai sotto il pelo del lago (`asciutta` m sopra): con il solo raccordo, verso il
  // bordo esterno della fascia (indicatore vicino a 0) le conche del rilievo restavano sotto il livello e senz'acqua,
  // un gradino a ridosso della riva (segnalato dall'utente: «sembra che intorno alle isole ci sia terreno diverso
  // altimetricamente dal livello del lago»; misurato: 187 punti della griglia fino a 16 m sotto il pelo, seme 570549).
  const base = h < _lago.livello + R.asciutta ? _lago.livello + R.asciutta : h;
  return base < riva ? base + (riva - base) * smoothstep(0, R.soglia, _lago.peso) : base;
}

/** Livello dei laghi in quota (m) nel punto del mondo, o NaN: indicatore «lago» interpolato tra le celle. */
export function livelloLago(carta, x, z) {
  pesoLago(carta, x, z, _lago);
  return _lago.peso >= FIUMI_SCENA.riva.soglia ? _lago.livello : NaN;
}

/** Indicatore «lago» interpolato (0–1) e livello della cella di lago più vicina: in out.peso, out.livello. */
function pesoLago(carta, x, z, out) {
  const { cols, rows, acque, livelloAcqua, cella } = carta;
  out.peso = 0; out.livello = NaN;
  if (carta.rilievoFine) {                       // modalità reale: solo i laghi fini (indicatore 1 a mezzo passo dentro la riva)
    const LF = carta.rilievoFine.laghi;
    if (LF && distanzaLago(LF, x, z).lago) {
      const p = Math.min(1, Math.max(0, 0.5 + _dl.d / _dl.lago.passo));
      if (p > 0) { out.peso = p; out.livello = _dl.lago.livello; }
    }
    return out;
  }
  if (!acque) return out;
  const u = x / cella - 0.5, v = z / cella - 0.5;
  const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
  let somma = 0, livello = NaN, peso = -1;
  for (let b = 0; b < 2; b++) {
    for (let a = 0; a < 2; a++) {
      const i = Math.min(cols - 1, Math.max(0, i0 + a)), j = Math.min(rows - 1, Math.max(0, j0 + b));
      const w = (a ? fu : 1 - fu) * (b ? fv : 1 - fv);
      const c = j * cols + i;
      if (acque[c] === ACQUA.LAGO) { somma += w; if (w > peso) { peso = w; livello = livelloAcqua[c]; } }
    }
  }
  out.peso = somma; out.livello = livello;
  // Laghetti delle conche della landa (carta.laghetti, stesso formato dei laghi fini della modalità reale).
  if (somma < 1 && carta.laghetti?.length) {
    const ci = Math.floor(x / cella), cj = Math.floor(z / cella);
    const lista = ci >= 0 && cj >= 0 && ci < cols && cj < rows ? indiceLaghetti(carta)[cj * cols + ci] : null;
    if (lista && distanzaLago(lista, x, z).lago) {
      const p = Math.min(1, Math.max(0, 0.5 + _dl.d / _dl.lago.passo));
      if (p > somma) { out.peso = p; out.livello = _dl.lago.livello; }
    }
  }
  return out;
}

const _indiceLaghetti = new WeakMap();
/** Indice dei laghetti per cella della Carta (pesoLago si chiama a ogni quota: niente giro su tutti). */
function indiceLaghetti(carta, L = carta.laghetti) {
  let I = _indiceLaghetti.get(L);
  if (I) return I;
  const { cols, rows, cella } = carta;
  I = new Array(cols * rows).fill(null);
  for (const l of L) {
    for (let i = Math.max(0, Math.floor(l.x0 / cella)); i <= Math.min(cols - 1, Math.floor((l.x0 + (l.nx - 1) * l.passo) / cella)); i++) {
      for (let j = Math.max(0, Math.floor(l.z0 / cella)); j <= Math.min(rows - 1, Math.floor((l.z0 + (l.nz - 1) * l.passo) / cella)); j++) {
        (I[j * cols + i] ??= []).push(l);
      }
    }
  }
  _indiceLaghetti.set(L, I);
  return I;
}

/**
 * Pezzi dei tracciati dei fiumi attorno a (cx, cz), in coordinate locali: Float32Array [lx, lz, pelo, w, …].
 * `dentro` true: solo dentro il quadrato di metà lato `half` (il blocco); false: solo fuori, entro `raggio`
 * (in quadrato) e, per ogni punto, entro `vista(w)` (i fiumi stretti si perdono prima). Sul bordo del quadrato
 * i pezzi finiscono esattamente nel punto d'incrocio, lo stesso per il blocco e per l'orizzonte.
 */
const _esTracciati = { quota: 0, livello: NaN, strada: 0 };
export function tracciatiFiumi(carta, cx, cz, half, dentro, raggio = Infinity, vista = null, palude = false) {
  const pronto = fiumiScena(carta);
  const pezzi = [];
  const dist = (p) => Math.max(Math.abs(p[0]), Math.abs(p[1]));
  const lato = (p) => (dist(p) <= half) === dentro;
  const visibile = (p) => { const d = dist(p); return d <= raggio && (!vista || d <= vista(p[3])); };
  const mescola = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  let pezzo = null;
  const chiudi = () => { if (pezzo && pezzo.length >= 8) pezzi.push(Float32Array.from(pezzo)); pezzo = null; };
  for (const lista of pronto.trattiDi) {
    let prima = null;
    // Il fiume intero: i suoi tratti uno dopo l'altro (il punto fisso in comune una volta sola).
    const punti = [];
    // Nel blocco il pelo segue lo sterro e i guadi delle strade (alveoStrade), come il terreno; dove cambia, punti in più
    // ogni ALVEO_STRADE.passo m (fra due punti del corso lo sterro non è una retta: il nastro staccava fino a 5 m).
    const strade = palude && carta.strade;
    const scarto = (x, z) => {
      if (!strade || Math.abs(x - cx) >= half + 20 || Math.abs(z - cz) >= half + 20) return 0;
      quotaFinale(carta, x, z, undefined, _esTracciati);
      return Number.isNaN(_esTracciati.livello) ? 0 : _esTracciati.strada;
    };
    const tocca = [];
    const metti = (x, z, pelo, w, s = 0) => {
      // Gradino delle cascate: il nastro si interrompe sul salto (l'acqua che cade la disegna la cascata di VEGETAZIONE,
      // dal labbro della lastra alla pozza); a monte e a valle segue il pelo col gradino.
      const g = carta.siti ? cascataIn(carta, x, z) : null;
      if (g && g.s > -GRADINO.salto && g.s < 0) { punti.push(null); tocca.push(false); return; }
      if (g) pelo = peloGradino(carta, g.c, g.s, pelo);
      if (g && g.s >= 0) {                        // nella gola e nella pozza il nastro si allarga (POZZA_CASCATA)
        const dp = Number.isFinite(g.c.px) ? Math.hypot(x - g.c.px, z - g.c.pz) : Infinity;
        w = Math.max(w, POZZA_CASCATA.gola, POZZA_CASCATA.raggio - dp);
      }
      const lago = livelloLago(carta, x, z);   // dentro un lago in quota il nastro non serve (resterebbe sotto la superficie)
      punti.push(lago >= pelo ? null : [x - cx, z - cz, pelo, w]);
      tocca.push(s !== 0);
    };
    let px = NaN, pz = NaN, pp = 0, pw = 0, ps = 0;
    lista.forEach((id, j) => {
      const cv = polilinea(carta, pronto, id);
      for (let i = j === 0 ? (cv.inizio ?? 0) : 1; i < cv.x.length; i++) {
        const x = cv.x[i], z = cv.z[i], pelo = cv.letto[i] + cv.prof[i], w = cv.w[i], s = scarto(x, z);
        // Nel tratto di una cascata punti ogni GRADINO.salto m: il salto al ciglio resta netto.
        const cascata = carta.siti && !Number.isNaN(px) && (cascataIn(carta, x, z) || cascataIn(carta, px, pz));
        if (!Number.isNaN(px) && (s || ps || cascata)) {
          const n = Math.ceil(Math.hypot(x - px, z - pz) / (cascata ? GRADINO.salto : ALVEO_STRADE.passo));
          for (let k = 1; k < n; k++) {
            const f = k / n, qx = px + (x - px) * f, qz = pz + (z - pz) * f;
            const sq = scarto(qx, qz);
            metti(qx, qz, pp + (pelo - pp) * f + sq, pw + (w - pw) * f, sq);
          }
        }
        metti(x, z, pelo + s, w, s);
        px = x; pz = z; pp = pelo; pw = w; ps = s;
      }
    });
    // Pozza davanti alla soglia (i punti vanno a valle): dove lo sterro porta il pelo sotto la soglia del guado che viene
    // dopo, l'acqua non risale (una gobba) ma ristagna alla quota della soglia, al più `pozza` m sopra il suo pelo.
    for (let i = punti.length - 2; i >= 0; i--) {
      const a = punti[i], b = punti[i + 1];
      if (a && b && (tocca[i] || tocca[i + 1]) && b[2] > a[2] && b[2] - a[2] <= ALVEO_STRADE.pozza) { a[2] = b[2]; tocca[i] = true; }
    }
    // Nel blocco (`palude`): dove il fiume scorre al pelo di una palude lo copre l'acqua della palude (generaScena) e il
    // nastro si ferma (segnalato dall'utente: il nastro di un altro colore disegnava il fiume a scalini nella palude). Il
    // primo e l'ultimo punto coperti restano, appena sotto lo specchio, perché il nastro finisca sotto l'acqua della palude.
    if (palude) {
      const coperto = punti.map((p) => {
        if (!p) return false;
        const lp = livelloPalude(carta, p[0] + cx, p[1] + cz);
        return lp >= p[2] - FIUME_PALUDE.pelo ? lp : false;
      });
      for (let k = 0; k < punti.length; k++) {
        if (coperto[k] === false) continue;
        const bordo = (k > 0 && punti[k - 1] && coperto[k - 1] === false) || (k + 1 < punti.length && punti[k + 1] && coperto[k + 1] === false);
        punti[k] = bordo ? [punti[k][0], punti[k][1], Math.min(punti[k][2], coperto[k]) - FIUME_PALUDE.sotto, punti[k][3]] : null;
      }
    }
    for (const p of punti) {
      if (!p) { chiudi(); prima = null; continue; }
      if (prima && lato(prima) !== lato(p)) {
        let t0 = 0, t1 = 1;                      // incrocio con il bordo del quadrato (bisezione)
        for (let k = 0; k < 40; k++) {
          const t = (t0 + t1) / 2;
          if (lato(mescola(prima, p, t)) === lato(prima)) t0 = t; else t1 = t;
        }
        const X = mescola(prima, p, (t0 + t1) / 2);
        if (pezzo) { pezzo.push(...X); chiudi(); }
        else if (visibile(X)) pezzo = [...X];
      }
      if (lato(p) && visibile(p)) (pezzo ??= []).push(...p);
      else chiudi();
      prima = p;
    }
    chiudi();
  }
  return pezzi;
}

/**
 * Coordinata (m) del centro di un blocco sulla griglia fissa del mondo (multiplo del passo dei vertici, 7,8125 m):
 * i vertici di blocchi diversi cadono sugli stessi punti del mondo, quindi hanno le stesse quote e la vegetazione
 * (js/mondo/vegetazione.js) che legge i vertici dà gli stessi oggetti. Sposta il centro al più di 3,9 m.
 */
export function centroBlocco(v) {
  const passo = SCENA.lato / SCENA.celle;
  return Math.round(v / passo) * passo;
}

/**
 * Blocco di terreno di una Scena, nello stesso formato del terreno reale (griglia di quote + metadati):
 * terrain.js lo usa senza sapere da dove viene.
 * @param {object} carta  dalla generaCarta
 * @param {number} cx  centro del blocco, x del mondo (m); si allinea alla griglia del mondo (centroBlocco)
 * @param {number} cz  centro del blocco, z del mondo (m)
 * @returns {{ meta: object, heights: Float32Array }}
 */
export function generaScena(carta, cx, cz) { return completa(generaScenaAPezzi(carta, cx, cz)); }

/** generaScena a pezzi (blocco che segue il cavaliere, js/3d/blocchi.js): yield tra i tratti e ogni 4 righe. */
/**
 * Ripiano della strada sul terreno disegnato (segnalato dall'utente: carreggiata inclinata di traverso sui pendii). La
 * quota vera ha già carreggiata e banchina piane (spianaStrade), ma il blocco la disegna con un vertice ogni 7,8 m: i
 * triangoli sotto la carreggiata andavano da un vertice sul ripiano a uno sulla scarpata ed erano inclinati. Qui i
 * vertici delle celle che la carreggiata tocca prendono la quota della strada nel punto più vicino: un ripiano di una
 * cella sotto la strada, la scarpata nelle celle accanto. Non si toccano: il bordo del blocco (giunture con i vicini e
 * l'orizzonte), l'acqua, i terrapieni dei luoghi, i vertici che si sposterebbero più di `salto` m (l'altro lato di un
 * tornante), i dintorni delle porte di rocche e borghi (le rampe).
 * I sentieri (0,6 m per lato) prima restavano fuori (`semiMinima` era 1 m) e si appoggiavano al pendio [segnalato
 * dall'utente: «il pezzo dritto era un su e giù continuo ravvicinato, con la strada che si vedeva a pezzi, a gobbe e
 * conche»]. Misurato sul terreno disegnato: 32–48 inversioni di pendenza per km lungo i sentieri contro 1–1,5 delle altre
 * strade; con il ripiano anche sotto i sentieri, 0,1 per km.
 */
// porta: striscia lasciata alla rampa fuori dalla porta (m lungo la normale della porta, dietro, di lato).
export const SOTTO_STRADA = { semiMinima: 0.5, passoLato: 1, salto: 5, porta: { lungo: 32, dietro: 8, lato: 11 } };
function spianaSottoStrade(carta, cx, cz, heights, fiume, lago, n, cell, half, strade, quote) {
  const S = SOTTO_STRADA, meglio = new Float32Array(n * n).fill(Infinity), val = new Float32Array(n * n);
  strade.forEach((t, s) => {
    const q = quote[s], m = t.length / 3;
    for (let k = 0; k < m; k++) {
      const x = t[k * 3], z = t[k * 3 + 1], w = t[k * 3 + 2];
      if (w < S.semiMinima) continue;
      const a = Math.max(0, k - 1), b = Math.min(m - 1, k + 1);
      let dx = t[b * 3] - t[a * 3], dz = t[b * 3 + 1] - t[a * 3 + 1];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      for (let o = -w; o <= w + 1e-6; o += Math.min(S.passoLato, w)) {
        const px = x - dz * o, pz = z + dx * o;
        const c0 = Math.floor((px + half) / cell), r0 = Math.floor((pz + half) / cell);
        for (let dr = 0; dr <= 1; dr++) for (let dc = 0; dc <= 1; dc++) {
          const c = c0 + dc, r = r0 + dr;
          if (c < 1 || r < 1 || c > n - 2 || r > n - 2) continue;           // il bordo resta com'è
          const i = r * n + c, d = Math.hypot(-half + c * cell - x, -half + r * cell - z);
          if (d < meglio[i]) { meglio[i] = d; val[i] = q[k]; }
        }
      }
    }
  });
  const vicini = (carta.luoghi || []).filter((l) => Math.abs(l.x - cx) < half + 2000 && Math.abs(l.z - cz) < half + 2000);
  const piani = vicini.flatMap((l) => l.piani || []);
  // Davanti alle porte la rampa di pietra (js/3d/borgo3d.js) scende fino al terreno: abbassarlo la lascerebbe sospesa.
  // Con la rampa lungo le mura (porta.arrivo) la rampa è un piano del luogo: niente striscia davanti alla porta.
  const porte = vicini.flatMap((l) => [l.porta?.arrivo ? null : l.porta, l.portaRocca]).filter(Boolean);
  for (let i = 0; i < n * n; i++) {
    if (meglio[i] === Infinity || !Number.isNaN(fiume[i]) || !Number.isNaN(lago[i])) continue;
    if (Math.abs(val[i] - heights[i]) > S.salto) continue;
    const x = cx - half + (i % n) * cell, z = cz - half + Math.floor(i / n) * cell;
    if (piani.some((p) => distanzaPiano(p, x, z) < 1)) continue;
    if (porte.some((q) => {
      const ox = x - q.x, oz = z - q.z, lungo = ox * (q.nx ?? 0) + oz * (q.nz ?? 0), lato = Math.abs(-ox * (q.nz ?? 0) + oz * (q.nx ?? 0));
      return q.nx === undefined ? Math.hypot(ox, oz) < S.porta.lungo : lungo > -S.porta.dietro && lungo < S.porta.lungo && lato < S.porta.lato;
    })) continue;
    heights[i] = val[i];
  }
  return meglio;
}

/**
 * Maglia più fitta lungo le strade sui pendii ripidi (segnalato dall'utente: il fianco della strada che taglia di
 * traverso un pendio oltre i 30° si vedeva a dente di sega; lo spigolo della scarpata è più stretto della maglia da
 * 7,8 m). Le celle toccate dalla fascia della strada (carreggiata, banchina e `fascia` m di scarpata) dove il pendio
 * trasversale supera `pendenza` si dividono in `N`×`N` celle fini, con la quota vera (quotaFinale) in ogni vertice; le
 * celle grosse accanto si chiudono a ventaglio sui vertici fini del lato comune (niente crepe). Mai a meno di `bordo`
 * celle dal bordo del blocco (giunture con i blocchi vicini e l'orizzonte) né nelle celle con l'acqua.
 * `lato`: per il pendio trasversale, quota della maglia a carreggiata + banchina + `lato` m da ciascuna parte.
 * `scarto`: la cella si divide solo se la cella grossa sbaglia di più (m) in qualche vertice fine.
 */
// `acqua` (segnalato dall'utente: su un torrente in pendenza «l'acqua sborda e forma onde in rilievo, più alte del terreno a
// fianco»): sui torrenti ripidi la maglia da 7,8 m sbagliava fino a 10 m rispetto al pelo; il nastro d'acqua, al pelo o
// appoggiato al terreno disegnato, galleggiava sopra la riva o ne seguiva le gobbe. Celle fini anche lungo i corsi dove la
// maglia grossa si scosta dal pelo più di `scarto` m, su `largo` × semilarghezza + `fascia` m per lato.
export const MAGLIA_FINE = { rampa: 3, N: 3, pendenza: Math.tan(30 * Math.PI / 180), fascia: 6, lato: 15, bordo: 2, scarto: 0.3,
  scarpata: Math.tan(35 * Math.PI / 180), acqua: { scarto: 1, largo: 1.4, fascia: 4 }, ponte: 4, cinta: [6, 8], strada: 0.2, giri: 3 };

/** Banchina (m) di una strada del blocco dalla sua semilarghezza (stradeBlocco dà solo quella). */
function banchinaDi(semi) {
  let b = 0, d = Infinity;
  for (const K of Object.values(STRADE.classi)) if (Math.abs(K.semi - semi) < d) { d = Math.abs(K.semi - semi); b = K.banchina; }
  return b;
}

/**
 * Celle fini del blocco (MAGLIA_FINE). Scrive in `heights` la quota vera degli angoli delle celle fini (le stesse dei
 * loro vertici fini). Restituisce null o { N, celle: Int32Array (indice r·(n−1)+c), mappa: Int32Array per cella (posto
 * in `celle`, −1 = grossa), h: Float32Array ((N+1)² quote per cella fine, riga per riga da nord) }.
 */
function* celleFini(carta, cx, cz, heights, fiume, lago, n, cell, half, strade, seed, esito, fiumi = [], ponti = [], quote = null) {
  const F = MAGLIA_FINE, N = F.N, m = n - 1;
  const segna = new Uint8Array(m * m);
  const hq = (x, z) => {                               // quota della maglia grossa (triangoli come getHeight)
    let fx = (x + half) / cell, fz = (z + half) / cell;
    fx = Math.min(Math.max(fx, 0), m); fz = Math.min(Math.max(fz, 0), m);
    const c = Math.min(Math.floor(fx), m - 1), r = Math.min(Math.floor(fz), m - 1), u = fx - c, v = fz - r;
    const a = heights[r * n + c], b = heights[r * n + c + 1], d = heights[(r + 1) * n + c], e = heights[(r + 1) * n + c + 1];
    return u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
  };
  let quante = 0;
  strade.forEach((t, s) => {
    const k = t.length / 3, q = quote?.[s];
    for (let j = 0; j < k; j++) {
      const x = t[j * 3], z = t[j * 3 + 1], w = t[j * 3 + 2];
      const a = Math.max(0, j - 1), b = Math.min(k - 1, j + 1);
      let dx = t[b * 3] - t[a * 3], dz = t[b * 3 + 1] - t[a * 3 + 1];
      const l = Math.hypot(dx, dz);
      if (!l) continue;
      dx /= l; dz /= l;
      const ripiano = w + banchinaDi(w), L = ripiano + F.lato;
      // Pendio trasversale: il più ripido dei due lati, dal bordo del ripiano a `lato` m oltre (prima la media dei due
      // lati: fra due strade affiancate a quote diverse la scarpata ripida fra loro restava fuori, segnalato dall'utente:
      // «cunei a dente di sega» fra le due strade).
      const hl = hq(x - dz * L, z + dx * L), hr = hq(x + dz * L, z - dx * L), hc = hq(x - dz * ripiano, z + dx * ripiano), hd = hq(x + dz * ripiano, z - dx * ripiano);
      const media = Math.abs(hl - hr) / (2 * L), lato = Math.max(Math.abs(hl - hc), Math.abs(hr - hd)) / F.lato;
      // Maglia grossa staccata dalla strada (segnalato dall'utente, 21/12/2026: sentiero in salita a pezzi, con gradini
      // e pezzi di nastro isolati sul pendio, il cavallo non passava): fra le gambe ravvicinate dei tornanti la maglia da
      // 7,8 m non segue il ripiano; dove sulla mezzeria si scosta di più di `strada` m, celle fini.
      const staccata = q && Math.abs(hq(x, z) - q[j]) > F.strada;
      if (media <= F.pendenza && lato <= F.scarpata && !staccata) continue;
      const segno = media <= F.pendenza && lato <= F.scarpata ? 3 : 1;    // 3: solo per la strada staccata
      const W = ripiano + F.fascia;
      const c0 = Math.max(F.bordo, Math.floor((x - W + half) / cell)), c1 = Math.min(m - 1 - F.bordo, Math.floor((x + W + half) / cell));
      const r0 = Math.max(F.bordo, Math.floor((z - W + half) / cell)), r1 = Math.min(m - 1 - F.bordo, Math.floor((z + W + half) / cell));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        if (segna[r * m + c]) continue;
        const ex = Math.max(-half + c * cell - x, 0, x - (-half + (c + 1) * cell));
        const ez = Math.max(-half + r * cell - z, 0, z - (-half + (r + 1) * cell));
        if (ex * ex + ez * ez > W * W) continue;
        const i = r * n + c;
        if (!Number.isNaN(fiume[i]) || !Number.isNaN(fiume[i + 1]) || !Number.isNaN(fiume[i + n]) || !Number.isNaN(fiume[i + n + 1])
          || !Number.isNaN(lago[i]) || !Number.isNaN(lago[i + 1]) || !Number.isNaN(lago[i + n]) || !Number.isNaN(lago[i + n + 1])) continue;
        segna[r * m + c] = segno; quante++;
      }
    }
  });
  // Torrenti dove la maglia grossa si scosta dal pelo (MAGLIA_FINE.acqua): qui le celle con l'acqua si dividono.
  const FA = F.acqua;
  for (const t of fiumi) {
    for (let j = 0; j < t.length / 4; j++) {
      const x = t[j * 4], z = t[j * 4 + 1], pelo = t[j * 4 + 2];
      if (Math.abs(hq(x, z) - pelo) <= FA.scarto) continue;
      const W = t[j * 4 + 3] * FA.largo + FA.fascia;
      const c0 = Math.max(F.bordo, Math.floor((x - W + half) / cell)), c1 = Math.min(m - 1 - F.bordo, Math.floor((x + W + half) / cell));
      const r0 = Math.max(F.bordo, Math.floor((z - W + half) / cell)), r1 = Math.min(m - 1 - F.bordo, Math.floor((z + W + half) / cell));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        if (segna[r * m + c]) continue;
        const i = r * n + c;
        if (!Number.isNaN(lago[i]) || !Number.isNaN(lago[i + 1]) || !Number.isNaN(lago[i + n]) || !Number.isNaN(lago[i + n + 1])) continue;
        segna[r * m + c] = 1; quante++;
      }
    }
  }
  // Sotto i ponti (segnalato dall'utente: acqua fino all'impalcato): la maglia da 7,8 m portava il terrapieno della testata
  // fin dentro la campata e il nastro d'acqua ci saliva sopra. Celle fini sempre su campata e testate (`ponte` m oltre).
  for (const at of ponti) {
    if (!at.ponte) continue;
    const L = Math.hypot(at.x1 - at.x0, at.z1 - at.z0);
    if (L < 1) continue;
    const ux = (at.x1 - at.x0) / L, uz = (at.z1 - at.z0) / L, W = at.semi + F.ponte, passo = cell / 2;
    for (let u = -F.ponte; u <= L + F.ponte; u += passo) for (let v = -W; v <= W; v += passo) {
      const x = at.x0 + ux * u - uz * v, z = at.z0 + uz * u + ux * v;
      const c = Math.floor((x + half) / cell), r = Math.floor((z + half) / cell);
      if (c < F.bordo || r < F.bordo || c > m - 1 - F.bordo || r > m - 1 - F.bordo) continue;
      const i = r * n + c;
      if (!Number.isNaN(lago[i]) || !Number.isNaN(lago[i + 1]) || !Number.isNaN(lago[i + n]) || !Number.isNaN(lago[i + n + 1])) continue;
      if (segna[r * m + c] !== 2) { if (!segna[r * m + c]) quante++; segna[r * m + c] = 2; }
    }
  }
  // Pozze e gole delle cascate (POZZA_CASCATA): celle fini sempre, dal ciglio a fine tratto e attorno alla pozza.
  for (const c of cascateNelRiquadro(carta, cx, cz, half + 40)) {
    const P = POZZA_CASCATA, W = P.gola + P.fascia, passo = cell / 2;
    const segnaPunto = (x, z) => {
      const cc = Math.floor((x - cx + half) / cell), r = Math.floor((z - cz + half) / cell);
      if (cc < F.bordo || r < F.bordo || cc > m - 1 - F.bordo || r > m - 1 - F.bordo) return;
      const i = r * n + cc;
      if (!Number.isNaN(lago[i]) || !Number.isNaN(lago[i + 1]) || !Number.isNaN(lago[i + n]) || !Number.isNaN(lago[i + n + 1])) return;
      if (segna[r * m + cc] !== 2) { if (!segna[r * m + cc]) quante++; segna[r * m + cc] = 2; }
    };
    for (let u = -3; u <= c.meta + 2; u += passo) for (let v = -W; v <= W; v += passo) segnaPunto(c.x + c.ux * u - c.uz * v, c.z + c.uz * u + c.ux * v);
    if (Number.isFinite(c.px)) { const Rp = P.raggio + P.fascia; for (let u = -Rp; u <= Rp; u += passo) for (let v = -Rp; v <= Rp; v += passo) segnaPunto(c.px + u, c.pz + v); }
  }
  // Rampe d'accesso lungo le mura (luoghi.js, piani 'rampa'; segnalato dall'utente a Wilfield: «terreno che spunta in
  // mezzo alla rampa»): il terreno vero è la rampa, ma la maglia da 7,8 m la tagliava fino a 0,8 m sopra il lastricato.
  // Celle fini sempre (2 = senza la prova dello scarto) su tutta l'impronta più `rampa` m.
  for (const l of carta.luoghi ?? []) {
    if (!l.porta?.rampaMuro || Math.abs(l.x - cx) > half + 200 || Math.abs(l.z - cz) > half + 200) continue;
    for (const p of l.piani) {
      if (p.tipo !== 'rampa') continue;
      if (p.nastro) {
        const R = p.mezza + F.rampa, k = Math.ceil(R / (cell / 2));
        for (const [px, pz] of p.nastro) for (let ia = -k; ia <= k; ia++) for (let ib = -k; ib <= k; ib++) {
          const x = px - cx + R * ia / k, z = pz - cz + R * ib / k;
          const c = Math.floor((x + half) / cell), r = Math.floor((z + half) / cell);
          if (c < F.bordo || r < F.bordo || c > m - 1 - F.bordo || r > m - 1 - F.bordo) continue;
          if (segna[r * m + c] !== 2) { if (!segna[r * m + c]) quante++; segna[r * m + c] = 2; }
        }
        continue;
      }
      const A = p.a + F.rampa, B = p.b + F.rampa, pa = Math.ceil(2 * A / (cell / 2)), pb = Math.ceil(2 * B / (cell / 2));
      for (let ia = 0; ia <= pa; ia++) for (let ib = 0; ib <= pb; ib++) {
        const a = -A + 2 * A * ia / pa, b = -B + 2 * B * ib / pb;
        const x = p.cx - cx + p.ux * a - p.uz * b, z = p.cz - cz + p.uz * a + p.ux * b;
        const c = Math.floor((x + half) / cell), r = Math.floor((z + half) / cell);
        if (c < F.bordo || r < F.bordo || c > m - 1 - F.bordo || r > m - 1 - F.bordo) continue;
        if (segna[r * m + c] !== 2) { if (!segna[r * m + c]) quante++; segna[r * m + c] = 2; }
      }
    }
  }
  // Cinta dei monasteri (segnalazione dell'utente, 21/12/2026: «non si adattano bene tra il terreno e le mura»): la maglia
  // da 7,8 m portava la scarpata del terrapieno sopra il piede del muro e dentro il cortile. Celle fini sempre (2) in una
  // fascia di `cinta` m [dentro, fuori] attorno al contorno del piano.
  for (const l of carta.luoghi ?? []) {
    if (l.tipo !== 'monastero' || !l.piani?.[0]?.poligono || Math.abs(l.x - cx) > half + 300 || Math.abs(l.z - cz) > half + 300) continue;
    const Pm = l.piani[0].poligono, [dIn, dOut] = F.cinta, passo = cell / 2;
    let area = 0;
    for (let i = 0, j = Pm.length - 1; i < Pm.length; j = i++) area += Pm[j][0] * Pm[i][1] - Pm[i][0] * Pm[j][1];
    for (let i = 0; i < Pm.length; i++) {
      const [ax, az] = Pm[i], [bx, bz] = Pm[(i + 1) % Pm.length], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.1) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L, nx = area > 0 ? tz : -tz, nz = area > 0 ? -tx : tx;   // normale esterna
      for (let a = -dOut; a <= L + dOut; a += passo) for (let b = -dIn; b <= dOut; b += passo) {
        const x = ax + tx * a + nx * b - cx, z = az + tz * a + nz * b - cz;
        const c = Math.floor((x + half) / cell), r = Math.floor((z + half) / cell);
        if (c < F.bordo || r < F.bordo || c > m - 1 - F.bordo || r > m - 1 - F.bordo) continue;
        const ii = r * n + c;
        if (!Number.isNaN(lago[ii]) || !Number.isNaN(lago[ii + 1]) || !Number.isNaN(lago[ii + n]) || !Number.isNaN(lago[ii + n + 1])) continue;
        if (segna[r * m + c] !== 2) { if (!segna[r * m + c]) quante++; segna[r * m + c] = 2; }
      }
    }
  }
  if (!quante) return null;
  const V = N + 1, celle = [], mappa = new Int32Array(m * m).fill(-1), h = new Float32Array(quante * V * V);
  const fatti = new Map(), fl = m * N + 1, passo = cell / N;
  // Ripiano anche sulla maglia fine (come spianaSottoStrade sulla grossa): i vertici fini toccati dalla carreggiata
  // prendono la quota della strada nel punto più vicino, se non si spostano più di SOTTO_STRADA.salto m. Con le celle fini
  // da 2,6 m un sentiero (ripiano di 2,2 m) sul pendio a 40° restava fra un vertice sul ripiano e uno sulla scarpata.
  const ripiani = new Map(), vicino = new Map();
  if (quote) strade.forEach((t, s) => {
    const qs = quote[s], k = t.length / 3;
    for (let j = 0; j < k; j++) {
      const x = t[j * 3], z = t[j * 3 + 1], w = t[j * 3 + 2];
      if (w < SOTTO_STRADA.semiMinima) continue;
      const a = Math.max(0, j - 1), b = Math.min(k - 1, j + 1);
      let dx = t[b * 3] - t[a * 3], dz = t[b * 3 + 1] - t[a * 3 + 1];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const Wr = w + banchinaDi(w) + 0.75 * passo;     // ripiano e mezza cella fine: il nastro poggia su vertici al piano
      for (let o = -Wr; o <= Wr + 1e-6; o += Math.min(SOTTO_STRADA.passoLato, w)) {
        const px = x - dz * o, pz = z + dx * o, g0 = Math.floor((px + half) / passo), h0 = Math.floor((pz + half) / passo);
        for (let db = 0; db <= 1; db++) for (let da = 0; da <= 1; da++) {
          const gx = g0 + da, gz = h0 + db, chiave = gz * fl + gx, d = Math.hypot(-half + gx * passo - x, -half + gz * passo - z);
          if (d < (vicino.get(chiave) ?? Infinity)) { vicino.set(chiave, d); ripiani.set(chiave, qs[j]); }
        }
      }
    }
  });
  let q = 0, k = 0, hh = h;
  const fai = function* (lista) {
    for (const i of lista) {
      if (mappa[i] >= 0) continue;
      if (++k % 32 === 0) yield;
      if ((q + 1) * V * V > hh.length) { const g = new Float32Array(Math.max(hh.length * 2, (q + 1) * V * V)); g.set(hh); hh = g; }
      const r = Math.floor(i / m), c = i % m, o = q * V * V;
      for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) {
        const gx = c * N + a, gz = r * N + b, chiave = gz * fl + gx;
        let y = fatti.get(chiave);
        if (y === undefined) {
          y = quotaFinale(carta, cx - half + gx * passo, cz - half + gz * passo, seed, esito);
          const yr = ripiani.get(chiave);
          if (yr !== undefined && Math.abs(yr - y) <= SOTTO_STRADA.salto) y = yr;
          fatti.set(chiave, y);
        }
        hh[o + b * V + a] = y;
      }
      // Solo se la cella grossa (con gli angoli veri) sbaglia più di `scarto` m in qualche vertice fine.
      const A = hh[o], B = hh[o + N], D = hh[o + N * V], E = hh[o + N * V + N];
      let err = 0;
      for (let b = 0; b <= N && err <= F.scarto; b++) for (let a = 0; a <= N; a++) {
        const u = a / N, v = b / N, g = u + v <= 1 ? A + (B - A) * u + (D - A) * v : E + (D - E) * (1 - u) + (B - E) * (1 - v);
        const d = Math.abs(hh[o + b * V + a] - g);
        if (d > err) err = d;
      }
      const angoli = () => { heights[r * n + c] = A; heights[r * n + c + 1] = B; heights[(r + 1) * n + c] = D; heights[(r + 1) * n + c + 1] = E; };
      if (err <= F.scarto && segna[i] !== 2) {
        // Cella segnata solo per la strada staccata (3) e che con gli angoli veri basta: si tengono gli angoli veri (il
        // ripiano della maglia grossa li aveva presi da un'altra gamba del tornante).
        if (segna[i] === 3) angoli();
        mappa[i] = -2; continue;
      }
      angoli();
      celle.push(i); mappa[i] = q;
      q++;
    }
  };
  const prime = [];
  for (let i = 0; i < m * m; i++) if (segna[i]) prime.push(i);
  yield* fai(prime);
  // Gli angoli veri delle celle fini cambiano anche le celle grosse accanto: dove ora la strada si stacca di più di
  // `strada` m, si rifiniscono anche quelle (al più `giri` volte).
  if (quote) for (let giro = 0; giro < F.giri; giro++) {
    const nuove = new Set();
    strade.forEach((t, s) => {
      const qs = quote[s], kk = t.length / 3;
      for (let j = 0; j < kk; j++) {
        const x = t[j * 3], z = t[j * 3 + 1];
        const c = Math.floor((x + half) / cell), r = Math.floor((z + half) / cell);
        if (c < F.bordo || r < F.bordo || c > m - 1 - F.bordo || r > m - 1 - F.bordo) continue;
        const i = r * m + c;
        if (mappa[i] >= 0 || nuove.has(i)) continue;
        const ii = r * n + c;
        if (!Number.isNaN(fiume[ii]) || !Number.isNaN(fiume[ii + 1]) || !Number.isNaN(fiume[ii + n]) || !Number.isNaN(fiume[ii + n + 1])
          || !Number.isNaN(lago[ii]) || !Number.isNaN(lago[ii + 1]) || !Number.isNaN(lago[ii + n]) || !Number.isNaN(lago[ii + n + 1])) continue;
        if (Math.abs(hq(x, z) - qs[j]) > F.strada) { nuove.add(i); if (mappa[i] === -2) mappa[i] = -1; segna[i] = 2; }
      }
    });
    if (!nuove.size) break;
    yield* fai(nuove);
  }
  mappa.forEach((v, i) => { if (v === -2) mappa[i] = -1; });
  if (!q) return null;
  return { N, celle: Int32Array.from(celle), mappa, h: hh.slice(0, q * V * V) };
}

/**
 * Quota del terreno DISEGNATO del blocco nel punto (x, z) locale: maglia grossa (triangoli NO–SE), celle fini
 * (MAGLIA_FINE, stessi triangoli in piccolo) e celle grosse accanto a una fine (ventaglio dal centro della cella: il
 * centro sta sulla diagonale, quindi sui lati non divisi la superficie è quella di prima). La usano terrain.getHeight,
 * la vegetazione e il nastro delle strade. `M` = { heights, n, cell, half, fine }.
 */
export function quotaMaglia(M, x, z) {
  const { heights, n, cell, half, fine } = M, m = n - 1;
  let fx = (x + half) / cell, fz = (z + half) / cell;
  fx = fx < 0 ? 0 : fx > m ? m : fx; fz = fz < 0 ? 0 : fz > m ? m : fz;
  const c = Math.min(Math.floor(fx), m - 1), r = Math.min(Math.floor(fz), m - 1);
  let u = fx - c, v = fz - r;
  const i = r * n + c, a = heights[i], b = heights[i + 1], d = heights[i + n], e = heights[i + n + 1];
  if (fine) {
    const k = fine.mappa[r * m + c], N = fine.N, V = N + 1;
    if (k >= 0) {                                       // cella fine
      const su = Math.min(Math.floor(u * N), N - 1), sv = Math.min(Math.floor(v * N), N - 1), o = k * V * V + sv * V + su, H = fine.h;
      u = u * N - su; v = v * N - sv;
      const A = H[o], B = H[o + 1], D = H[o + V], E = H[o + V + 1];
      return u + v <= 1 ? A + (B - A) * u + (D - A) * v : E + (D - E) * (1 - u) + (B - E) * (1 - v);
    }
    const P = _perimetro;
    if (perimetroCella(fine, m, r, c, a, b, d, e, P)) {
      // Ventaglio: il raggio dal centro verso il punto incontra il contorno in un tratto (P[j], P[j+1]).
      const du = u - 0.5, dv = v - 0.5, hc = (b + d) / 2;
      if (du === 0 && dv === 0) return hc;
      const s = 0.5 / Math.max(Math.abs(du), Math.abs(dv)), bu = 0.5 + du * s, bv = 0.5 + dv * s;
      // posizione sul contorno (0..4, senso NO → NE → SE → SO): lato N, E, S, O
      const t = bv <= 1e-9 ? bu : bu >= 1 - 1e-9 ? 1 + bv : bv >= 1 - 1e-9 ? 3 - bu : 4 - bv;
      let j = 0;
      while (j < P.n - 1 && P.t[j + 1] <= t) j++;
      const j2 = j + 1 < P.n ? j + 1 : 0;
      const x1 = P.u[j] - 0.5, z1 = P.v[j] - 0.5, x2 = P.u[j2] - 0.5, z2 = P.v[j2] - 0.5;
      const det = x1 * z2 - x2 * z1;
      if (Math.abs(det) < 1e-12) return hc;
      const l1 = (du * z2 - x2 * dv) / det, l2 = (x1 * dv - du * z1) / det;
      return hc + l1 * (P.h[j] - hc) + l2 * (P.h[j2] - hc);
    }
  }
  return u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
}

/**
 * Contorno di una cella grossa con i vertici fini dei lati in comune con celle fini: in `P` (t: posizione sul contorno
 * 0..4 da NO in senso orario, u, v nella cella, h quota), P.n punti. Falso se nessun vicino è fine.
 */
export function perimetroCella(fine, m, r, c, a, b, d, e, P) {
  const nord = r > 0 ? fine.mappa[(r - 1) * m + c] : -1, est = c < m - 1 ? fine.mappa[r * m + c + 1] : -1;
  const sud = r < m - 1 ? fine.mappa[(r + 1) * m + c] : -1, ovest = c > 0 ? fine.mappa[r * m + c - 1] : -1;
  if (nord < 0 && est < 0 && sud < 0 && ovest < 0) return false;
  const N = fine.N, V = N + 1, H = fine.h;
  P.n = 0;
  const metti = (t, u, v, h) => { P.t[P.n] = t; P.u[P.n] = u; P.v[P.n] = v; P.h[P.n] = h; P.n++; };
  metti(0, 0, 0, a);
  if (nord >= 0) for (let k = 1; k < N; k++) metti(k / N, k / N, 0, H[nord * V * V + N * V + k]);
  metti(1, 1, 0, b);
  if (est >= 0) for (let k = 1; k < N; k++) metti(1 + k / N, 1, k / N, H[est * V * V + k * V]);
  metti(2, 1, 1, e);
  if (sud >= 0) for (let k = N - 1; k >= 1; k--) metti(3 - k / N, k / N, 1, H[sud * V * V + k]);
  metti(3, 0, 1, d);
  if (ovest >= 0) for (let k = N - 1; k >= 1; k--) metti(4 - k / N, 0, k / N, H[ovest * V * V + k * V + N]);
  return true;
}
const _perimetro = { n: 0, t: new Float64Array(24), u: new Float64Array(24), v: new Float64Array(24), h: new Float64Array(24) };

export function* generaScenaAPezzi(carta, cx, cz) {
  const t0 = performance.now();
  cx = centroBlocco(cx); cz = centroBlocco(cz);
  const msFiumi = yield* raffinaZonaAPezzi(carta, cx, cz);
  const msStrade = yield* raffinaStradeAPezzi(carta, cx, cz);
  const n = SCENA.celle + 1, cell = SCENA.lato / SCENA.celle, half = SCENA.lato / 2;
  const heights = new Float32Array(n * n);
  const fiume = new Float32Array(n * n).fill(NaN);      // pelo dell'acqua dei fiumi (NaN = asciutto)
  const lago = new Float32Array(n * n).fill(NaN);       // livello dei laghi in quota
  const seed = derivaSeme(carta.seme, 101);
  const esito = { quota: 0, livello: NaN };
  for (let r = 0; r < n; r++) {
    if (r % 4 === 0) yield;
    const z = cz - half + r * cell;
    for (let c = 0; c < n; c++) {
      const x = cx - half + c * cell, i = r * n + c;
      heights[i] = quotaFinale(carta, x, z, seed, esito);
      fiume[i] = esito.livello;
      lago[i] = livelloLago(carta, x, z);
    }
  }
  // Modalità reale: orlo dei laghi (segnalato dall'utente, 19/12/2026: il Lago di Braies «sospeso», senza riva). I vertici
  // asciutti accanto all'acqua (sotto i quadrati del lago, js/3d/acqua.js) stanno almeno `orlo` m sopra lo specchio: dove il
  // terreno vero scende (sbarramenti, superfici interpolate) o è alla pari, l'acqua finiva sospesa o sfarfallava. Non sui fiumi.
  if (carta.rilievoFine) {
    const o = LAGHI_FINI.orlo;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c;
      if (!Number.isNaN(lago[i]) || !Number.isNaN(fiume[i])) continue;
      let lv = -Infinity;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && cc >= 0 && rr < n && cc < n && lago[rr * n + cc] > lv) lv = lago[rr * n + cc];
      }
      if (lv > -Infinity && heights[i] < lv + o) heights[i] = lv + o;
    }
  }
  // Strade nel blocco (nastro della carreggiata, js/3d/acqua.js) e ripiano sotto la carreggiata sul terreno disegnato.
  const quoteStrade = [], capiStrade = [];
  const strade = stradeBlocco(carta, cx, cz, half, 2, quoteStrade, capiStrade);
  const vicinoStrada = spianaSottoStrade(carta, cx, cz, heights, fiume, lago, n, cell, half, strade, quoteStrade);
  // Maglia fitta lungo le strade sui pendii ripidi (dopo il ripiano: gli angoli delle celle fini prendono la quota vera).
  // Tracciati dei fiumi nel blocco (coordinate locali, tagliati sul bordo): per il nastro d'acqua e le celle fini.
  const tracciati = tracciatiFiumi(carta, cx, cz, half, true, Infinity, null, true);
  const attraversamenti = attraversamentiBlocco(carta, cx, cz, half);
  const fine = yield* celleFini(carta, cx, cz, heights, fiume, lago, n, cell, half, strade, seed, esito, tracciati, attraversamenti, quoteStrade);
  // Acqua delle paludi (chiazze): il livello dove c'è palude, NaN fuori e vicino alle strade (niente strade allagate).
  const palude = new Float32Array(n * n).fill(NaN);
  if (carta.paludi?.length) {
    for (let i = 0; i < n * n; i++) {
      if (!Number.isNaN(lago[i]) || vicinoStrada[i] < 6) continue;
      const lp = livelloPalude(carta, cx - half + (i % n) * cell, cz - half + Math.floor(i / n) * cell);
      if (!Number.isNaN(fiume[i])) {
        // Fiume al pelo della palude (alPeloPalude): l'alveo è palude, l'acqua della palude lo copre senza buchi.
        if (!(lp >= fiume[i] - FIUME_PALUDE.pelo)) continue;
        fiume[i] = NaN;
      }
      palude[i] = lp;
    }
  }
  yield;
  const meta = {
    name: `mondo-${carta.seme}`, cols: n, rows: n, cellSize: cell, sizeMeters: SCENA.lato,
    source: `${carta.reale ? `reale (${carta.reale.titolo}${carta.rilievoFine?.tessere ? `, dettaglio ${String(carta.rilievoFine.tessere.passo).replace('.', ',')} m` : ''})` : 'generato'}`
      + ` · seme ${carta.seme} · centro ${(cx / 1000).toFixed(2)}, ${(cz / 1000).toFixed(2)} km`,
    seme: carta.seme, centroMondo: { x: cx, z: cz },
    ms: performance.now() - t0, msFiumi, msStrade,
  };
  // Quota del terreno disegnato (come terrain.getHeight, celle fini comprese) per appoggiarci il nastro della strada.
  const maglia = { heights, n, cell, half, fine };
  const altezza = (x, z) => quotaMaglia(maglia, x, z);
  if (fine) meta.fine = fine;
  const lanche = lancheBlocco(carta, cx, cz, half);
  const sorgenti = sorgentiBlocco(carta, cx, cz, half);
  // Modalità reale: l'acqua dei laghi a quadrati di una cella (js/3d/acqua.js), non di 4: sulle rive vere i quadrati da 31 m
  // sporgevano oltre la riva, sospesi dove il terreno scende (segnalato dall'utente, 19/12/2026, Lago di Braies).
  const passoLaghi = carta.rilievoFine ? 1 : undefined;
  return { meta, heights, acqua: { fiume, lago, palude, lanche, tracciati, sorgenti, strade, quoteStrade, capiStrade, altezza, attraversamenti, passoLaghi } };
}

/**
 * Strade sospese (cardine, 12/12/2026: «una strada sospesa di 0,5–2 m sul terreno si vede»). Ogni `passo` punti del
 * tracciato fine, sull'asse e alternati sui due bordi della carreggiata (a `bordo` della semilarghezza), fuori dall'acqua
 * e dai ponti: il terreno finale (quotaFinale) non deve stare più di `sotto` m sotto la strada. Errore se i punti sotto
 * superano `quota` (frazione) o se uno sta più di `massimo` m sotto (soglie sui casi rimasti, 30 semi).
 */
export const VERIFICA_STRADE = { passo: 4, bordo: 0.8, sotto: 0.5, quota: 0.0005, massimo: 3 };
export function verificaStrade(carta) {
  if (!carta.strade) return { ok: true, testo: 'strade non calcolate', errori: [] };
  const V = VERIFICA_STRADE, es = { quota: 0, livello: NaN, strada: 0 };
  let n = 0, sotto = 0, peggio = 0, dove = '', lato = 1;
  for (const tr of trattiStrade(carta)) {
    const f = tr.fine;
    if (!f || f.x.length < 2) continue;
    // Non ai capi (porte, incroci): alla porta il bordo della carreggiata cade già sul muro e sul terrazzo accanto
    // (monastero di Grevcross, 570549: 2,5 m sotto, solo lì).
    for (let i = 2; i + 3 < f.x.length; i += V.passo) {
      if (f.tipo && (f.tipo[i] || f.tipo[i + 1])) continue;          // ponti e guadi: verificaPonti
      const dx = f.x[i + 1] - f.x[i], dz = f.z[i + 1] - f.z[i], l = Math.hypot(dx, dz) || 1;
      lato = -lato;
      const o = (n % 3 === 0 ? 0 : lato * V.bordo * f.semi) / l, x = f.x[i] - dz * o, z = f.z[i] + dx * o;
      const h = quotaFinale(carta, x, z, undefined, es);
      if (!Number.isNaN(es.livello)) continue;
      n++;
      const d = f.h[i] - h;
      if (d > V.sotto) { sotto++; if (d > peggio) { peggio = d; dove = `${Math.round(x)},${Math.round(z)}`; } }
    }
  }
  const errori = [];
  if (sotto > V.quota * n) errori.push(`${sotto} punti su ${n} con il terreno oltre ${V.sotto} m sotto la strada`);
  if (peggio > V.massimo) errori.push(`terreno ${peggio.toFixed(1)} m sotto la strada a ${dove}`);
  return { ok: !errori.length, errori, n, sotto, peggio: +peggio.toFixed(2), dove,
    testo: errori.length ? errori.join('; ') : `${n} punti delle strade: ${sotto} con il terreno oltre ${V.sotto} m sotto (peggio ${peggio.toFixed(1)} m)` };
}

/**
 * Verifica dei ponti (segnalato dall'utente: acqua fino all'impalcato, ponte «appoggiato sull'acqua», raccordo a gradino).
 * Per ogni ponte del tracciato fine: sotto la campata (fra `campata` della luce) il terreno e l'acqua stanno almeno `luce` m
 * sotto l'impalcato; a `fuori` m oltre ciascuna testata il terreno sta entro `raccordo` m dalla strada. Per ogni guado:
 * al più `guado` m d'acqua sopra il fondo lungo la strada (cavaliere sommerso, segnalato dall'utente). Con le quote vere
 * (quotaFinale), una dozzina per ponte: nessun blocco da generare.
 */
export const VERIFICA_PONTI = { luce: 1.5, campata: [0.3, 0.7], passi: 5, fuori: 3, raccordo: 0.5, guado: 0.5 };
const _dPonte = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' };
export function verificaPonti(carta) {
  if (!carta.strade) return { ok: true, testo: 'strade non calcolate', errori: [] };
  const V = VERIFICA_PONTI, es = { quota: 0, livello: NaN, strada: 0 }, errori = [];
  let n = 0, ng = 0;
  for (const tr of trattiStrade(carta)) {
    const f = tr.fine;
    if (!f?.attraversamenti) continue;
    for (const at of f.attraversamenti) {
      if (!at.ponte) {
        // Guado: acqua al più `guado` m sopra il fondo dove passa la strada.
        ng++;
        let prof = 0, dove = '';
        for (let k = at.a; k <= at.b; k++) {
          const h = quotaFinale(carta, f.x[k], f.z[k], undefined, es);
          if (!Number.isNaN(es.livello) && es.livello - h > prof) { prof = es.livello - h; dove = `${Math.round(f.x[k])},${Math.round(f.z[k])}`; }
        }
        if (prof > V.guado) errori.push(`guado a ${dove}: ${prof.toFixed(2)} m d'acqua sulla strada`);
        continue;
      }
      n++;
      const x0 = f.x[at.a], z0 = f.z[at.a], x1 = f.x[at.b], z1 = f.z[at.b], L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 2) continue;
      const ux = (x1 - x0) / L, uz = (z1 - z0) / L, dove = `${Math.round((x0 + x1) / 2)},${Math.round((z0 + z1) / 2)}`;
      let alto = -Infinity;
      for (let k = 0; k <= V.passi; k++) {
        const u = L * (V.campata[0] + (V.campata[1] - V.campata[0]) * k / V.passi);
        const h = quotaFinale(carta, x0 + ux * u, z0 + uz * u, undefined, es);
        alto = Math.max(alto, h, Number.isNaN(es.livello) ? -Infinity : es.livello);
      }
      if (at.quota - alto < V.luce) errori.push(`ponte a ${dove}: terreno o acqua a ${(at.quota - alto).toFixed(1)} m sotto l'impalcato`);
      // Fuori da ciascuna testata lungo la strada (direzione dell'ultimo segmento: i ponti lunghi possono curvare).
      const fuori = (h, k) => { const dx = f.x[h] - f.x[k], dz = f.z[h] - f.z[k], l = Math.hypot(dx, dz) || 1; return [f.x[h] + dx / l * V.fuori, f.z[h] + dz / l * V.fuori]; };
      for (const [x, z] of [fuori(at.a, Math.min(at.a + 1, at.b)), fuori(at.b, Math.max(at.b - 1, at.a))]) {
        distanzaStrada(carta, x, z, _dPonte);       // la rampa d'accesso: il terreno deve stare alla quota della strada
        const q = quotaFinale(carta, x, z, undefined, es);
        if (_dPonte.tipo === 1 || !Number.isNaN(es.livello)) continue;   // campate in fila: la testata finisce in acqua
        const d = q - _dPonte.h;
        if (Math.abs(d) > V.raccordo) errori.push(`ponte a ${dove}: testata a ${d.toFixed(1)} m dalla strada (${Math.round(x)},${Math.round(z)})`);
      }
    }
  }
  return { ok: !errori.length, errori, testo: errori.length ? `${errori.length} difetti: ${errori[0]}` : `${n} ponti con luce libera e testate raccordate, ${ng} guadi al più ${V.guado} m d'acqua` };
}
