// Knight Dawn — viaggio sulla Carta (G2): percorso e costi, senza grafica né DOM (verificabile in Node).
//
// Il percorso è un A* sulle celle della Carta (1 km), con il costo in TEMPO: lungo le strade la distanza conta per
// quello che è, fuori strada pesa secondo il bioma (VIAGGIO_CARTA.fuoriStrada); la salita conta come strada in più
// (VIAGGIO.METRI_PER_METRO_SALITA, la stessa regola della Scena e di Calendar.avanzaMetri). Mare e laghi non si
// attraversano (traghetti e rotte di mare: passo 4 di G2). Tempo e Forza seguono le regole della Scena (docs/GDD.md §3
// «Viaggio»: la Carta è allineata alla Scena), così andare di persona o sulla Carta costa lo stesso.
//
// Le costanti di config.js (VIAGGIO) arrivano come globali nella pagina; in Node si passano con `opzioni.viaggio`.

import { BIOMA } from './carta.js';
import { NOMI_SITI, raggioSito } from './siti.js';
import { nomeCompleto } from './nomi.js';
import { percorsiStrade } from './strade.js';
import { leggiGriglia, livelloLago } from './scena.js';

export const VIAGGIO_CARTA = {
  // Moltiplicatore del tempo (e della Forza) fuori strada, per bioma della cella in cui si entra [proposta approvata
  // dall'utente, 30/11/2026]. Su strada ×1.
  fuoriStrada: {
    [BIOMA.PIANURA]: 1.3, [BIOMA.PIANURA_N]: 1.3, [BIOMA.PIANURA_S]: 1.3,
    [BIOMA.FORESTA]: 1.6, [BIOMA.COLLINA]: 1.6, [BIOMA.FIUME]: 1.6,
    [BIOMA.PALUDE]: 2.2, [BIOMA.SABBIA]: 2.2,
    [BIOMA.MONTAGNA]: 2.5, [BIOMA.ROCCIA]: 2.5,
    [BIOMA.NEVE]: 3, [BIOMA.GHIACCIO]: 3.5,
  },
  fiumeSenzaPonte: 2,       // in più, fuori strada, per entrare in una cella di fiume (bacino oltre la soglia): un guado
  sconfinato: 1.6,          // biomi non in tabella
  // Mete: i siti minori non sono mete (le capanne sono ~1.500 per mondo, sparse nei pascoli).
  nonMete: new Set(['capanna']),
  // Punto d'arrivo (docs/GDD.md §3 «Scelta della meta»): fuori dal luogo, a qualche decina di metri, sul lato da cui
  // si arriva. Per rocche, città e monasteri il punto fuori dalla porta lo dà la Scena (main.js, partenzaDelSito).
  fuoriDalSito: 40,         // m oltre il raggio d'ingombro del sito
  // Tratte via acqua (G2, passo 4; carta.traghetti) [proposta approvata dall'utente, 30/11/2026]: la barca va a 2,25×
  // il passo a piedi; attesa d'imbarco in ore; prezzi in oro (cavallo +1). Una tratta `isolata` (unica via per un
  // luogo) costa al più 1 oro e, senza soldi, si paga lavorando (`lavoroPassi`). Il barcaiolo va solo di giorno.
  nave: {
    velocita: 2.25,
    attesa: { traghetto: 0.5, barcaiolo: 0.25, mare: 3 },
    prezzo: { traghetto: 1, barcaiolo: 2, mareOgni: 10, mareMinimo: 3, cavallo: 1 },
    isolataMassimo: 1,
    lavoroPassi: 1,
  },
};

/** Ore e prezzo di una tratta: { passi (attesa compresa), attesa (Passi), oro, lavoro (Passi in più se si paga lavorando) }. */
export function tariffaNave(t, { cavallo = false, oro = Infinity, viaggio } = {}) {
  const N = VIAGGIO_CARTA.nave, V = costanti({ viaggio });
  const attesa = N.attesa[t.tipo] / 3;                       // ore → Passi (3 ore)
  const kmPerPasso = V.METRI_PER_PASSO / 1000 * N.velocita;
  const passi = attesa + t.km / kmPerPasso;
  let prezzo = t.tipo === 'mare' ? Math.max(N.prezzo.mareMinimo, Math.ceil(t.km / N.prezzo.mareOgni)) : N.prezzo[t.tipo];
  if (cavallo) prezzo += N.prezzo.cavallo;
  if (t.isolata) prezzo = Math.min(prezzo, N.isolataMassimo);
  const lavoro = t.isolata && oro < prezzo ? N.lavoroPassi : 0;
  return { passi, attesa, oro: lavoro ? 0 : prezzo, lavoro };
}
/** Il nome del capo di una tratta (villaggio o rocca con il nome), o null. */
export function nomeCapo(carta, capo) {
  const l = capo.sorta === 'rocca' ? carta.luoghi?.[capo.sito] : capo.sorta === 'villaggio' ? carta.siti?.[capo.sito] : null;
  if (!l) return null;
  return capo.sorta === 'villaggio' ? (l.nome ? `Villaggio di ${l.nome}` : null) : nomeCompleto({ ...l, tipo: l.tipo ?? 'rocca' });
}

const DIREZIONI = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Costanti di viaggio: quelle passate, oppure il globale VIAGGIO di config.js. */
function costanti(opzioni) {
  const v = opzioni?.viaggio ?? (typeof VIAGGIO !== 'undefined' ? VIAGGIO : null);   // eslint-disable-line no-undef
  if (!v) throw new Error('viaggio.js: mancano le costanti VIAGGIO (config.js)');
  return v;
}

/**
 * Rete per il percorso, una volta per Carta (in `carta._reteViaggio`): le coppie di celle vicine unite da una strada o
 * da un sentiero (archi della rete, carta.strade.archi) e le celle che non si attraversano (mare, laghi).
 */
export function reteViaggio(carta) {
  if (carta._reteViaggio) return carta._reteViaggio;
  const { cols, rows } = carta, n = cols * rows;
  const passi = new Set();                         // i * n + j, in entrambi i versi
  const suStrada = new Uint8Array(n);
  for (const a of carta.strade?.archi ?? []) {
    // Gli archi sono semplificati (punti anche a più celle di distanza): si percorre ogni tratto a passi di 1/4 di cella
    // e si uniscono le celle toccate una dopo l'altra (vicine anche in diagonale).
    let prima = -1;
    const tocca = (x, y) => {
      const c = Math.min(cols - 1, Math.max(0, Math.floor(x))), r = Math.min(rows - 1, Math.max(0, Math.floor(y)));
      const k = r * cols + c;
      if (k === prima) return;
      suStrada[k] = 1;
      if (prima >= 0) { passi.add(prima * n + k); passi.add(k * n + prima); }
      prima = k;
    };
    for (let s = 0; s < a.x.length; s++) {
      if (s === 0) { tocca(a.x[0], a.y[0]); continue; }
      const x0 = a.x[s - 1], y0 = a.y[s - 1], L = Math.hypot(a.x[s] - x0, a.y[s] - y0), m = Math.max(1, Math.ceil(L * 4));
      for (let t = 1; t <= m; t++) tocca(x0 + (a.x[s] - x0) * t / m, y0 + (a.y[s] - y0) * t / m);
    }
  }
  const acqua = new Uint8Array(n);
  for (let i = 0; i < n; i++) acqua[i] = carta.mare[i] || (carta.acque && carta.acque[i] !== 0) ? 1 : 0;
  // Laghi fini (di sbarramento lungo i fiumi, della landa): acqua anche la cella col centro nel lago, se non ci passa una
  // strada (la strada che costeggia il lago resta percorribile).
  if (carta.laghetti?.length) {
    for (let i = 0; i < n; i++) {
      if (acqua[i] || suStrada[i]) continue;
      const c = i % carta.cols, r = (i - c) / carta.cols;
      if (!Number.isNaN(livelloLago(carta, (c + 0.5) * carta.cella, (r + 0.5) * carta.cella))) acqua[i] = 1;
    }
  }
  // Tratte via acqua: dalla cella di terra di un capo a quella dell'altro, nei due versi (cella → [{ j, t, da, a }]).
  const navi = new Map();
  const rete = { passi, suStrada, acqua, navi };
  for (const t of carta.traghetti ?? []) {
    const ka = cellaDiTerra(carta, rete, t.a.px ?? t.a.x * carta.cella, t.a.pz ?? t.a.y * carta.cella);
    const kb = cellaDiTerra(carta, rete, t.b.px ?? t.b.x * carta.cella, t.b.pz ?? t.b.y * carta.cella);
    if (ka < 0 || kb < 0 || ka === kb) continue;
    (navi.get(ka) || navi.set(ka, []).get(ka)).push({ j: kb, t, da: t.a, a: t.b });
    (navi.get(kb) || navi.set(kb, []).get(kb)).push({ j: ka, t, da: t.b, a: t.a });
  }
  carta._reteViaggio = rete;
  return rete;
}

/**
 * Componente della rete di viaggio del punto (x, z) m: due punti con lo stesso numero si raggiungono (per terra, per strada
 * o fuori strada, e con le tratte via acqua, anche a pagamento: le stesse mosse di cercaPercorso). -1 se il punto non ha
 * una cella di terra entro 3 celle. Le componenti si calcolano una volta per Carta (carta._componentiViaggio).
 * Lo usano gli incarichi per non offrire mete irraggiungibili (js/incarichi.js, js/3d/main.js).
 */
export function componenteViaggio(carta, x, z) {
  const rete = reteViaggio(carta);
  if (!carta._componentiViaggio) {
    const { cols, rows } = carta, n = cols * rows, comp = new Int32Array(n).fill(-1), coda = new Int32Array(n);
    let k = 0;
    for (let s0 = 0; s0 < n; s0++) {
      if (rete.acqua[s0] || comp[s0] >= 0) continue;
      let t = 0, f = 0; coda[f++] = s0; comp[s0] = k;
      while (t < f) {
        const i = coda[t++], c = i % cols, r = (i - c) / cols;
        for (const [dc, dr] of DIREZIONI) {
          const cc = c + dc, rr = r + dr;
          if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
          const j = rr * cols + cc;
          if (comp[j] >= 0 || rete.acqua[j]) continue;
          if (dc && dr && rete.acqua[r * cols + cc] && rete.acqua[rr * cols + c]) continue;
          comp[j] = k; coda[f++] = j;
        }
        for (const e of rete.navi.get(i) ?? []) if (comp[e.j] < 0) { comp[e.j] = k; coda[f++] = e.j; }
      }
      k++;
    }
    carta._componentiViaggio = comp;
  }
  const c = cellaDiTerra(carta, rete, x, z);
  return c < 0 ? -1 : carta._componentiViaggio[c];
}

/** Fattore fuori strada per entrare nella cella k. */
function fattoreFuori(carta, k) {
  const V = VIAGGIO_CARTA;
  let f = V.fuoriStrada[carta.bioma?.[k]] ?? V.sconfinato;
  if (carta.bacino && carta.bacino[k] >= carta.sogliaFiume) f += V.fiumeSenzaPonte;
  return f;
}

/** Cella di terra più vicina a (x, z) m (la cella stessa se è terra), entro 3 km; -1 se non c'è. */
function cellaDiTerra(carta, rete, x, z) {
  const { cols, rows, cella } = carta;
  const c0 = Math.floor(x / cella), r0 = Math.floor(z / cella);
  let best = -1, bd = Infinity;
  for (let dr = -3; dr <= 3; dr++) {
    for (let dc = -3; dc <= 3; dc++) {
      const c = c0 + dc, r = r0 + dr;
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const k = r * cols + c;
      if (rete.acqua[k]) continue;
      const d = Math.hypot((c + 0.5) * cella - x, (r + 0.5) * cella - z);
      if (d < bd) { bd = d; best = k; }
    }
  }
  return best;
}

/** Coda con priorità (heap binario) di indici di cella per costo. */
function creaCoda(n) {
  const h = new Int32Array(n * 4), pr = new Float64Array(n * 4);
  let len = 0;
  return {
    get vuota() { return len === 0; },
    metti(k, p) {
      let i = len++;
      h[i] = k; pr[i] = p;
      while (i > 0) {
        const s = (i - 1) >> 1;
        if (pr[s] <= pr[i]) break;
        [h[s], h[i]] = [h[i], h[s]]; [pr[s], pr[i]] = [pr[i], pr[s]];
        i = s;
      }
    },
    togli() {
      const k = h[0];
      len--;
      h[0] = h[len]; pr[0] = pr[len];
      let i = 0;
      for (;;) {
        const a = 2 * i + 1, b = a + 1;
        let m = i;
        if (a < len && pr[a] < pr[m]) m = a;
        if (b < len && pr[b] < pr[m]) m = b;
        if (m === i) break;
        [h[m], h[i]] = [h[i], h[m]]; [pr[m], pr[i]] = [pr[i], pr[m]];
        i = m;
      }
      return k;
    },
  };
}

/**
 * Percorso da (da.x, da.z) a (a.x, a.z), in metri del mondo.
 * @param {object} carta
 * @param {{x:number,z:number}} da
 * @param {{x:number,z:number}} a
 * @param {{ cavallo?: boolean, forzaMax?: number, viaggio?: object }} [opzioni]
 *   cavallo: in sella (velocità del cavallo, sconto di Forza e vigore consumato)
 * @returns {null | { punti: {x:number,z:number,strada:boolean,c:number,m:number}[], metri: number, metriStrada: number, salita: number,
 *   equivalenti: number, passi: number, forza: number, vigore: number }}
 *   punti: la linea del percorso (m), `strada` dice se il tratto che arriva al punto è su strada, `c` e `m` i metri
 *   equivalenti e orizzontali fatti fin lì; passi: tempo di gioco
 *   (Passi, con la frazione); forza: Forza consumata (per forzaMax, 100 se non dato); vigore: vigore del cavallo.
 *   null se non c'è un percorso per terra.
 */
export function cercaPercorso(carta, da, a, opzioni = {}) {
  const V = costanti(opzioni);
  const rete = reteViaggio(carta);
  const { cols, rows, cella, quota } = carta, n = cols * rows;
  const k0 = cellaDiTerra(carta, rete, da.x, da.z), k1 = cellaDiTerra(carta, rete, a.x, a.z);
  if (k0 < 0 || k1 < 0) return null;
  const sal = V.METRI_PER_METRO_SALITA;
  const g = new Float64Array(n).fill(Infinity), da_ = new Int32Array(n).fill(-1), chiuso = new Uint8Array(n);
  const viaNave = new Map();                         // cella → tratta con cui ci si è arrivati
  const oro = opzioni.oro ?? Infinity, cavallo = !!opzioni.cavallo;
  const c1 = k1 % cols, r1 = (k1 / cols) | 0;
  const h = (k) => Math.hypot((k % cols) - c1, ((k / cols) | 0) - r1) * cella;   // ammissibile: ×1, senza salita
  const coda = creaCoda(n);
  g[k0] = 0;
  coda.metti(k0, h(k0));
  while (!coda.vuota) {
    const k = coda.togli();
    if (chiuso[k]) continue;
    chiuso[k] = 1;
    if (k === k1) break;
    const c = k % cols, r = (k / cols) | 0;
    for (const [dc, dr] of DIREZIONI) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      if (chiuso[j] || rete.acqua[j]) continue;
      // In diagonale non si passa fra due celle d'acqua (si taglierebbe una riva).
      if (dc && dr && rete.acqua[r * cols + cc] && rete.acqua[rr * cols + c]) continue;
      const L = (dc && dr ? Math.SQRT2 : 1) * cella;
      const f = rete.passi.has(k * n + j) ? 1 : fattoreFuori(carta, j);
      const costo = L * f + Math.max(0, quota[j] - quota[k]) * sal;
      const ng = g[k] + costo;
      if (ng < g[j]) { g[j] = ng; da_[j] = k; viaNave.delete(j); coda.metti(j, ng + h(j)); }
    }
    // Tratte via acqua (passo 4): il costo è il loro tempo, in metri a piedi; senza i soldi solo le tratte isolate.
    for (const e of opzioni.senzaNavi ? [] : rete.navi.get(k) ?? []) {
      if (chiuso[e.j]) continue;
      const tf = tariffaNave(e.t, { cavallo, oro, viaggio: V });
      if (!e.t.isolata && tf.oro > oro) continue;
      const ng = g[k] + (tf.passi + tf.lavoro) * V.METRI_PER_PASSO;
      if (ng < g[e.j]) { g[e.j] = ng; da_[e.j] = k; viaNave.set(e.j, { ...e, tariffa: tf }); coda.metti(e.j, ng + h(e.j)); }
    }
  }
  if (!Number.isFinite(g[k1])) return null;
  const celle = [];
  for (let k = k1; k >= 0; k = da_[k]) celle.push(k);
  celle.reverse();
  // Linea: il punto di partenza, i centri delle celle di mezzo, il punto d'arrivo.
  const centro = (k) => ({ x: ((k % cols) + 0.5) * cella, z: (((k / cols) | 0) + 0.5) * cella });
  const punti = [{ x: da.x, z: da.z, strada: false, k: k0 }];
  const navi = [];
  for (let s = 1; s < celle.length; s++) {
    const k = celle[s], ultimo = s === celle.length - 1, e = viaNave.get(k);
    if (e) {
      // La rotta della tratta (celle della Carta), dal molo di partenza a quello d'arrivo: ogni punto porta `nave`.
      const R = e.t.rotta, avanti = e.da === e.t.a;
      const xs = [], zs = [];
      for (let i = 0; i < R.x.length; i++) { const ii = avanti ? i : R.x.length - 1 - i; xs.push(R.x[ii] * cella); zs.push(R.y[ii] * cella); }
      const nave = { t: e.t, da: e.da, a: e.a, tariffa: e.tariffa };
      navi.push(nave);
      punti.push({ x: e.da.px, z: e.da.pz, strada: false, k: celle[s - 1] });
      for (let i = 1; i < xs.length - 1; i++) punti.push({ x: xs[i], z: zs[i], strada: false, k, nave });
      punti.push({ x: e.a.px, z: e.a.pz, strada: false, k, nave });
      if (ultimo) punti.push({ x: a.x, z: a.z, strada: false, k });
      continue;
    }
    punti.push(ultimo ? { x: a.x, z: a.z, strada: rete.passi.has(celle[s - 1] * n + k), k }
      : { ...centro(k), strada: rete.passi.has(celle[s - 1] * n + k), k });
  }
  if (celle.length === 1) punti.push({ x: a.x, z: a.z, strada: false, k: k1 });
  // Costi sui tratti veri (il primo e l'ultimo partono e arrivano nei punti esatti, non nei centri delle celle).
  let metri = 0, metriStrada = 0, salita = 0, equivalenti = 0, equivalentiTerra = 0, metriNave = 0, passiNave = 0;
  // In barca: il tempo della tratta si distribuisce sui suoi tratti in proporzione alla lunghezza.
  const lungoNave = new Map();
  for (let s = 1; s < punti.length; s++) if (punti[s].nave) lungoNave.set(punti[s].nave, (lungoNave.get(punti[s].nave) ?? 0) + Math.hypot(punti[s].x - punti[s - 1].x, punti[s].z - punti[s - 1].z));
  punti[0].c = 0; punti[0].m = 0;
  for (let s = 1; s < punti.length; s++) {
    const p = punti[s - 1], q = punti[s];
    const L = Math.hypot(q.x - p.x, q.z - p.z);
    if (q.nave) {
      const tf = q.nave.tariffa, quota_ = L / (lungoNave.get(q.nave) || 1);
      const pn = (tf.passi + tf.lavoro) * quota_;
      passiNave += pn; metriNave += L; metri += L;
      equivalenti += pn * V.METRI_PER_PASSO;
      q.c = equivalenti; q.m = metri;
      continue;
    }
    const f = q.strada ? 1 : fattoreFuori(carta, q.k);
    const su = Math.max(0, quota[q.k] - quota[p.k]);
    metri += L; if (q.strada) metriStrada += L;
    salita += su;
    equivalenti += L * f + su * sal;
    equivalentiTerra += L * f + su * sal;
    q.c = equivalenti; q.m = metri;      // progressivi: per il viaggio animato (passo 2), il punto dopo N m equivalenti
  }
  const passi = equivalentiTerra / (cavallo ? V.METRI_PER_PASSO_CAVALLO : V.METRI_PER_PASSO) + passiNave;
  // Forza: come la corsetta nella Scena (Knight.consumaForzaMetri, moltiplicatore 1), in sella con lo sconto del cavallo.
  // In barca niente Forza né vigore.
  const forza = equivalentiTerra * (cavallo ? 0.7 : 1) * (opzioni.forzaMax ?? 100) / V.METRI_PER_FORZA_PIENA;
  // Vigore: al passo (VIAGGIO.METRI_PER_VIGORE.passo), sulla distanza fatta a terra.
  const vigore = cavallo ? (metri - metriNave) / V.METRI_PER_VIGORE.passo : 0;
  const oroNavi = navi.reduce((t, e) => t + e.tariffa.oro, 0);
  return { punti: punti.map(({ x, z, strada, c, m, nave }) => ({ x, z, strada, c, m, ...(nave ? { nave } : {}) })),
    navi, oroNavi, metriNave, passiNave, equivalentiTerra, metri, metriStrada, salita, equivalenti, passi, forza, vigore };
}

/**
 * Percorso con tappe: da `punti[0]` attraverso le tappe fino all'ultimo, un tratto dopo l'altro (cercaPercorso), con i
 * costi sommati. null se un tratto non ha via per terra; `rotto` dice quale (indice del punto d'arrivo del tratto).
 */
export function cercaPercorsoTappe(carta, punti, opzioni = {}) {
  const tot = { punti: [], metri: 0, metriStrada: 0, salita: 0, equivalenti: 0, passi: 0, forza: 0, vigore: 0, tratti: [],
    navi: [], oroNavi: 0, metriNave: 0, passiNave: 0, equivalentiTerra: 0 };
  for (let s = 1; s < punti.length; s++) {
    const p = cercaPercorso(carta, punti[s - 1], punti[s], opzioni);
    if (!p) return { rotto: s };
    const c0 = tot.equivalenti, m0 = tot.metri;    // i progressivi continuano da un tratto all'altro
    tot.punti.push(...(s > 1 ? p.punti.slice(1) : p.punti).map((q) => ({ ...q, c: q.c + c0, m: q.m + m0 })));
    for (const k of ['metri', 'metriStrada', 'salita', 'equivalenti', 'passi', 'forza', 'vigore', 'oroNavi', 'metriNave', 'passiNave', 'equivalentiTerra']) tot[k] += p[k];
    tot.navi.push(...p.navi);
    tot.tratti.push(p);
  }
  return tot;
}

/**
 * Le mete possibili: rocche, città e monasteri (carta.luoghi) e i siti (carta.siti) tranne quelli minori.
 * `conosciuto(x, z)` (m) filtra quelli che il cavaliere conosce (nebbia della conoscenza); senza, tutti.
 * @returns {{ x: number, z: number, tipo: string, nome: string, luogo?: object, sito?: object }[]}
 */
export function meteDellaCarta(carta, conosciuto = null) {
  const out = [];
  for (const l of carta.luoghi ?? []) {
    if (conosciuto && !conosciuto(l.x, l.z)) continue;
    const tipo = l.tipo ?? 'rocca';
    out.push({ x: l.x, z: l.z, tipo, nome: nomeCompleto({ ...l, tipo }) ?? NOMI_SITI[tipo], luogo: l });
  }
  for (const s of carta.siti ?? []) {
    if (VIAGGIO_CARTA.nonMete.has(s.tipo) || (conosciuto && !conosciuto(s.x, s.z))) continue;
    const tipo = s.tipo === 'villaggio' && s.dimensione !== 'villaggio' ? 'frazione' : s.tipo;
    const nome = nomeCompleto(s) ?? (tipo === 'frazione' ? 'frazione' : NOMI_SITI[s.tipo]);
    out.push({ x: s.x, z: s.z, tipo, nome: s.tipo === 'villaggio' && s.nome ? `Villaggio di ${s.nome}` : nome, sito: s });
  }
  for (const m of out) m.nome = m.nome.charAt(0).toUpperCase() + m.nome.slice(1);   // «Torre di sentinella»
  return out;
}

/**
 * Punto d'arrivo presso un sito (non rocche, città e monasteri: per quelli la porta, nella Scena), rivolto verso il sito.
 * Sulla strada d'accesso [deciso con l'utente, 30/11/2026]: fra le strade e i sentieri attorno, il punto a
 * raggio d'ingombro + 25…70 m dal centro che sta più dalla parte da cui si arriva (`verso`, m), e a parità il più vicino
 * a raggio + 40 m. Senza strade attorno: fuori dall'ingombro + 40 m, dal lato da cui si arriva.
 * @returns {{ x: number, z: number, direzione: number, suStrada: boolean }} m del mondo; direzione come knight.stato.direzione
 */
export function arrivoPressoSito(carta, sito, verso) {
  let dx = verso.x - sito.x, dz = verso.z - sito.z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d; dz /= d;
  const R = raggioSito(sito), r = R + VIAGGIO_CARTA.fuoriDalSito;
  const guarda = (x, z) => Math.atan2(sito.x - x, sito.z - z);   // in avanti è (sin, cos) di direzione
  let best = null, bv = -Infinity;
  const r0 = R + 25, r1 = R + 70, m = r1 + 10;
  for (const tr of carta.strade ? percorsiStrade(carta, sito.x - m, sito.z - m, sito.x + m, sito.z + m) : []) {
    for (let i = 1; i < tr.x.length; i++) {
      const ax = tr.x[i - 1], az = tr.z[i - 1], L = Math.hypot(tr.x[i] - ax, tr.z[i] - az), n = Math.max(1, Math.ceil(L / 4));
      for (let t = 0; t <= n; t++) {
        const x = ax + (tr.x[i] - ax) * t / n, z = az + (tr.z[i] - az) * t / n;
        const e = Math.hypot(x - sito.x, z - sito.z);
        if (e < r0 || e > r1) continue;
        const v = ((x - sito.x) * dx + (z - sito.z) * dz) / e - Math.abs(e - r) / 200;
        if (v > bv) { bv = v; best = { x, z }; }
      }
    }
  }
  if (best) return { ...best, direzione: guarda(best.x, best.z), suStrada: true };
  const x = sito.x + dx * r, z = sito.z + dz * r;
  return { x, z, direzione: guarda(x, z), suStrada: false };
}

/**
 * Il punto del percorso dopo `c` metri equivalenti (punti con `c` progressivo): { x, z, m, direzione, k } con k l'indice
 * del tratto (fra punti[k-1] e punti[k]); direzione come knight.stato.direzione (in avanti lungo il tratto).
 */
export function puntoAlProgresso(punti, c) {
  let k = 1;
  while (k < punti.length - 1 && punti[k].c < c) k++;
  const a = punti[k - 1], b = punti[k], d = b.c - a.c;
  const t = d > 0 ? Math.min(1, Math.max(0, (c - a.c) / d)) : 1;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, m: a.m + (b.m - a.m) * t,
    direzione: Math.atan2(b.x - a.x, b.z - a.z), k };
}

// ─── Vista dalle alture (G2, passo 5) ────────────────────────────────────────────────────────────────────────────
// Dall'alto si «scorge» il paesaggio lontano [deciso con l'utente, 30/11/2026: «mistero quasi reale di esplorazione»]:
// sulla Carta resta a grandi linee (niente strade, rilievo preciso né luoghi), e non vale per scegliere le mete. Raggio:
// 3 km + 1 km ogni 50 m sopra i dintorni, al più 15 km (e non oltre la visibilità del giorno); linea di vista sul
// rilievo fine (carta.griglia), raggi ogni 2°, campioni ogni 100 m.
export const VISTA = { base: 3000, perMetro: 20, massimo: 15000, raggi: 180, passo: 100, occhio: 1.8, chiome: 6,
  dintorni: 2000, minimo: 1500 };

const _lgv = { quota: 0, acqua: NaN };
function quotaVista(carta, x, z) {
  if (carta.griglia) { leggiGriglia(carta.griglia, x, z, _lgv); return Math.max(0, _lgv.quota); }
  const c = Math.min(carta.cols - 1, Math.max(0, Math.floor(x / carta.cella))), r = Math.min(carta.rows - 1, Math.max(0, Math.floor(z / carta.cella)));
  return Math.max(0, carta.quota[r * carta.cols + c]);
}
/** Raggio della vista da (x, z): quanto si sta sopra la media dei dintorni (anello a VISTA.dintorni m). */
export function raggioVista(carta, x, z, massimo = Infinity) {
  const V = VISTA, h0 = quotaVista(carta, x, z);
  let somma = 0;
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; somma += quotaVista(carta, x + Math.cos(a) * V.dintorni, z + Math.sin(a) * V.dintorni); }
  const sopra = Math.max(0, h0 - somma / 16);
  return Math.min(V.massimo, massimo, V.base + sopra * V.perMetro);
}
/**
 * Linea di vista da (x, z): a pezzi (generatore, un gruppo di raggi per volta), chiama `scorgi(x, z)` (m del mondo) per
 * ogni campione visibile. Chiome e case sui campioni lontani: `VISTA.chiome` m in più a chi copre.
 */
export function* vistaDallAltura(carta, x, z, raggio, scorgi, raggiPerPezzo = 30) {
  const V = VISTA, h0 = quotaVista(carta, x, z) + V.occhio;
  for (let r0 = 0; r0 < V.raggi; r0 += raggiPerPezzo) {
    for (let r = r0; r < Math.min(V.raggi, r0 + raggiPerPezzo); r++) {
      const a = r / V.raggi * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      let massima = -Infinity;
      for (let d = V.passo; d <= raggio; d += V.passo) {
        const px = x + dx * d, pz = z + dz * d, h = quotaVista(carta, px, pz);
        const t = (h - h0) / d;
        if (t >= massima) scorgi(px, pz);
        massima = Math.max(massima, (h + V.chiome - h0) / d);
      }
    }
    yield;
  }
}
