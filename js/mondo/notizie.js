// Knight Dawn — propagazione delle notizie sulla Carta (G4, docs/NEWS_SYSTEM.md), senza grafica né DOM (verificabile
// in Node).
//
// Una notizia viaggia con chi va per le strade (mercanti, pellegrini, soldati): un'onda che parte dal luogo del fatto e
// si allarga sulla rete di viaggio della Carta con le regole del cammino (viaggio.js: fuori strada secondo il bioma,
// salita, guadi; mare e laghi fermano, i traghetti e le rotte no), ma più piano di un viaggiatore che va dritto
// (NOTIZIE.lentezza) e più svelta sulle strade, dove passano mercanti e corrieri (NOTIZIE.strada). I corvi delle casate (NOTIZIE.corvo) volano dritti fra le rocche amiche della
// casata protagonista appena l'onda arriva alla prima di loro; da lì la notizia riparte a piedi.
//
// Il calcolo è uno per fatto (due ricerche sulla griglia di 1 km: ~10 000 celle, pochi ms) e dà il Passo d'arrivo per
// ogni luogo abitato (rocche, città, monasteri: 'l<id>'; villaggi: 's<id>', come luogoInfo in js/3d/main.js). La voce
// distorta arriva prima della certezza (NOTIZIE.voce): è la fascia fra la sorgente e il fronte certo.

import { reteViaggio, tariffaNave, VIAGGIO_CARTA } from './viaggio.js';

export const NOTIZIE = {
  // [DA BILANCIARE] Una notizia impiega `lentezza` volte il tempo di un viaggiatore a piedi (VIAGGIO.METRI_PER_PASSO
  // equivalenti a Passo).
  lentezza: 2,
  // [DA BILANCIARE] Sulle strade e sui sentieri passano mercanti e corrieri: lì la notizia corre di più (moltiplica il
  // tempo del tratto). Per strada in piano ~32 km al giorno, fuori strada in pianura ~15, in montagna ~8.
  strada: 0.6,
  // [DA BILANCIARE] La voce (distorta) arriva dopo questa frazione del tempo della certezza.
  voce: 0.5,
  // [DA BILANCIARE] Corvi: km in linea d'aria per Passo (~120 km al giorno); partono dalla prima rocca amica raggiunta
  // dall'onda dopo `corvoAttesa` Passi.
  corvo: 15,
  corvoAttesa: 1,
};

const DIREZIONI = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** I luoghi abitati della Carta che sanno le notizie: [{ id, x, z, k (cella di terra) }], una volta per Carta. */
export function nodiNotizie(carta) {
  if (carta._nodiNotizie) return carta._nodiNotizie;
  const rete = reteViaggio(carta);
  const out = [];
  for (const l of carta.luoghi ?? []) out.push({ id: 'l' + l.id, x: l.x, z: l.z, luogo: l });
  for (const s of carta.siti ?? []) if (s.tipo === 'villaggio') out.push({ id: 's' + s.id, x: s.x, z: s.z, sito: s });
  for (const n of out) n.k = cellaTerra(carta, rete, n.x, n.z);
  carta._nodiNotizie = out;
  return out;
}

function cellaTerra(carta, rete, x, z) {
  const { cols, rows, cella } = carta;
  const c0 = Math.floor(x / cella), r0 = Math.floor(z / cella);
  let best = -1, bd = Infinity;
  for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) {
    const c = c0 + dc, r = r0 + dr;
    if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
    const k = r * cols + c;
    if (rete.acqua[k]) continue;
    const d = Math.hypot((c + 0.5) * cella - x, (r + 0.5) * cella - z);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

function fattoreFuori(carta, k) {
  const V = VIAGGIO_CARTA;
  let f = V.fuoriStrada[carta.bioma?.[k]] ?? V.sconfinato;
  if (carta.bacino && carta.bacino[k] >= carta.sogliaFiume) f += V.fiumeSenzaPonte;
  return f;
}

/** Heap binario minimo su (cella, priorità). */
function heap() {
  const k = [], p = [];
  return {
    get n() { return k.length; },
    metti(a, b) {
      k.push(a); p.push(b);
      let i = k.length - 1;
      while (i > 0) {
        const s = (i - 1) >> 1;
        if (p[s] <= p[i]) break;
        [k[s], k[i]] = [k[i], k[s]]; [p[s], p[i]] = [p[i], p[s]]; i = s;
      }
    },
    togli() {
      const a = k[0], ka = k.pop(), pa = p.pop();
      if (k.length) {
        k[0] = ka; p[0] = pa;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < k.length && p[l] < p[m]) m = l;
          if (r < k.length && p[r] < p[m]) m = r;
          if (m === i) break;
          [k[m], k[i]] = [k[i], k[m]]; [p[m], p[i]] = [p[i], p[m]]; i = m;
        }
      }
      return a;
    },
  };
}

/**
 * Tempo (Passi) dell'onda da più sorgenti [{ k, t }] a ogni cella della Carta: Float64Array (Infinity dove non arriva).
 * Le stesse mosse di cercaPercorso (viaggio.js), tratte via acqua comprese (senza guardare ai soldi).
 */
function onda(carta, sorgenti, V) {
  const rete = reteViaggio(carta);
  const { cols, rows, cella, quota } = carta, n = cols * rows;
  const perPasso = V.METRI_PER_PASSO / NOTIZIE.lentezza, sal = V.METRI_PER_METRO_SALITA;
  const t = new Float64Array(n).fill(Infinity), chiuso = new Uint8Array(n);
  const h = heap();
  for (const s of sorgenti) if (s.k >= 0 && s.t < t[s.k]) { t[s.k] = s.t; h.metti(s.k, s.t); }
  while (h.n) {
    const k = h.togli();
    if (chiuso[k]) continue;
    chiuso[k] = 1;
    const c = k % cols, r = (k - c) / cols;
    for (const [dc, dr] of DIREZIONI) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      if (chiuso[j] || rete.acqua[j]) continue;
      if (dc && dr && rete.acqua[r * cols + cc] && rete.acqua[rr * cols + c]) continue;
      const L = (dc && dr ? Math.SQRT2 : 1) * cella;
      const f = rete.passi.has(k * n + j) ? NOTIZIE.strada : fattoreFuori(carta, j);
      const nt = t[k] + (L * f + Math.max(0, quota[j] - quota[k]) * sal) / perPasso;
      if (nt < t[j]) { t[j] = nt; h.metti(j, nt); }
    }
    for (const e of rete.navi.get(k) ?? []) {
      if (chiuso[e.j]) continue;
      const nt = t[k] + tariffaNave(e.t, { viaggio: V }).passi * NOTIZIE.lentezza;
      if (nt < t[e.j]) { t[e.j] = nt; h.metti(e.j, nt); }
    }
  }
  return t;
}

/**
 * Arrivo di una notizia nata in (x, z) m: { [idLuogo]: Passi dopo il fatto } (i luoghi che non raggiunge mancano).
 * @param {{ amiche?: string[] }} [opzioni] amiche: id dei luoghi (carta.luoghi, senza prefisso) con i corvi della casata
 *   protagonista e delle sue amiche; il corvo parte dalla prima raggiunta dall'onda.
 */
export function arriviNotizia(carta, x, z, { amiche = [], viaggio } = {}) {
  const V = viaggio ?? (typeof VIAGGIO !== 'undefined' ? VIAGGIO : null);   // eslint-disable-line no-undef
  if (!V) throw new Error('notizie.js: mancano le costanti VIAGGIO (config.js)');
  const rete = reteViaggio(carta), nodi = nodiNotizie(carta);
  const k0 = cellaTerra(carta, rete, x, z);
  if (k0 < 0) return {};
  let t = onda(carta, [{ k: k0, t: 0 }], V);
  // Corvi: dalla prima rocca amica toccata dall'onda (o in cui è accaduto) a tutte le altre, in linea d'aria.
  const rocche = nodi.filter((q) => q.luogo && amiche.includes(q.luogo.id) && q.k >= 0);
  if (rocche.length > 1) {
    const prima = rocche.reduce((m, q) => (t[q.k] < t[m.k] ? q : m));
    if (Number.isFinite(t[prima.k])) {
      const t0 = t[prima.k] + NOTIZIE.corvoAttesa;
      const sorgenti = [{ k: k0, t: 0 }];
      for (const q of rocche) {
        if (q === prima) continue;
        const tc = t0 + Math.hypot(q.x - prima.x, q.z - prima.z) / 1000 / NOTIZIE.corvo;
        if (tc < t[q.k]) sorgenti.push({ k: q.k, t: tc });
      }
      if (sorgenti.length > 1) t = onda(carta, sorgenti, V);
    }
  }
  const out = {};
  for (const q of nodi) if (q.k >= 0 && Number.isFinite(t[q.k])) out[q.id] = Math.round(t[q.k] * 10) / 10;
  return out;
}
