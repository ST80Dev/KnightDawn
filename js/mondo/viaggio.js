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
import { fbm } from './rumore.js';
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
const DIREZIONI_4 = DIREZIONI.slice(0, 4);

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

// ─── Tracciato sulle strade vere (richiesta dell'utente, 07/12/2026: il cavaliere sulla Carta tagliava fra le strade) ───
// Il percorso si cerca sulle celle (costi in tempo); poi ogni tratto su strada si ridisegna sulla geometria delle strade
// che la Carta mostra (percorsiStrade: il tracciato fine dove c'è, altrimenti la rete), così linea, animazione e metri
// seguono la strada. Grafo dei tracciati una volta per Carta (rifatto se cambiano i tracciati fini).
const GRAFO = { passo: 20, unisci: 2, cercaEntro: 2, nodiMax: 400000 };
function grafoStrade(carta) {
  const tr = percorsiStrade(carta, -Infinity, -Infinity, Infinity, Infinity);
  const firma = tr.length + ':' + tr.reduce((t, f) => t + f.x.length, 0);
  if (carta._grafoStrade?.firma === firma) return carta._grafoStrade;
  const C = carta.cella, X = [], Z = [], adj = [], id = new Map(), griglia = new Map();
  const U = GRAFO.unisci;
  const vertice = (x, z) => {
    const key = Math.round(x / U) + ',' + Math.round(z / U);
    let i = id.get(key);
    if (i === undefined) {
      i = X.length; id.set(key, i); X.push(x); Z.push(z); adj.push([]);
      const g = Math.floor(x / C) + ',' + Math.floor(z / C);
      (griglia.get(g) || griglia.set(g, []).get(g)).push(i);
    }
    return i;
  };
  const arco = (p, q) => { if (p === q) return; const L = Math.hypot(X[q] - X[p], Z[q] - Z[p]); adj[p].push(q, L); adj[q].push(p, L); };
  // Gli incroci: i punti che più tracciati hanno in comune si tengono sempre (prima un incrocio a T cadeva fra due punti
  // tenuti e la strada che ci arriva restava staccata).
  const quanti = new Map();
  for (const f of tr) {
    const visti = new Set();
    for (let i = 0; i < f.x.length; i++) {
      const key = Math.round(f.x[i] / U) + ',' + Math.round(f.z[i] / U);
      if (!visti.has(key)) { visti.add(key); quanti.set(key, (quanti.get(key) ?? 0) + 1); }
    }
  }
  for (const f of tr) {
    const n = f.x.length;
    if (n < 2) continue;
    let p = vertice(f.x[0], f.z[0]), ux = f.x[0], uz = f.z[0];
    for (let i = 1; i < n; i++) {
      const ultimo = i === n - 1;
      const incrocio = quanti.get(Math.round(f.x[i] / U) + ',' + Math.round(f.z[i] / U)) > 1;
      if (!ultimo && !incrocio && Math.hypot(f.x[i] - ux, f.z[i] - uz) < GRAFO.passo) continue;   // un punto ogni ~20 m
      const q = vertice(f.x[i], f.z[i]);
      arco(p, q); p = q; ux = f.x[i]; uz = f.z[i];
    }
  }
  carta._grafoStrade = { firma, X, Z, adj, griglia };
  return carta._grafoStrade;
}
/** Prepara il grafo delle strade (≈1 s la prima volta per Carta): all'avvio, così il primo viaggio proposto non si ferma. */
export function preparaVie(carta) { if (carta?.strade) grafoStrade(carta); }
/** Il vertice del grafo più vicino a (x, z), entro GRAFO.cercaEntro celle; -1 se non c'è. */
function verticeVicino(G, carta, x, z) {
  const C = carta.cella, c0 = Math.floor(x / C), r0 = Math.floor(z / C);
  let best = -1, bd = Infinity;
  for (let r = 0; r <= GRAFO.cercaEntro && best < 0; r++) {
    for (let dr = -r; dr <= r; dr++) for (let dc = -r; dc <= r; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== r) continue;
      for (const i of G.griglia.get((c0 + dc) + ',' + (r0 + dr)) ?? []) {
        const d = Math.hypot(G.X[i] - x, G.Z[i] - z);
        if (d < bd) { bd = d; best = i; }
      }
    }
  }
  return best;
}
/** Vertici della via più corta sulle strade da a a b (A*), o null. */
function viaSulleStrade(G, a, b) {
  if (a === b) return [a];
  const g = new Map([[a, 0]]), da = new Map(), chiuso = new Set();
  const h = (i) => Math.hypot(G.X[i] - G.X[b], G.Z[i] - G.Z[b]);
  const coda = creaCoda(1 << 16, true);
  coda.metti(a, h(a));
  let passi = 0;
  while (!coda.vuota) {
    const k = coda.togli();
    if (chiuso.has(k)) continue;
    if (k === b) break;
    chiuso.add(k);
    if (++passi > GRAFO.nodiMax) return null;
    const A = G.adj[k], gk = g.get(k);
    for (let t = 0; t < A.length; t += 2) {
      const j = A[t], ng = gk + A[t + 1];
      if (ng < (g.get(j) ?? Infinity)) { g.set(j, ng); da.set(j, k); coda.metti(j, ng + h(j)); }
    }
  }
  if (!g.has(b)) return null;
  const via = [];
  for (let k = b; k !== undefined; k = da.get(k)) via.push(k);
  return via.reverse();
}
/**
 * I tratti su strada di `punti` (centri di cella) rifatti sul tracciato delle strade: da un punto a quello dove la strada
 * finisce, la via sulle strade fra i vertici più vicini. Se la via non c'è, o è molto più lunga del tratto (oltre il
 * doppio + 1 km: la strada fine non torna con la rete), resta il tratto com'è.
 */
function sulleStrade(carta, punti) {
  if (!carta.strade) return punti;
  const G = grafoStrade(carta);
  const { cols, rows, cella } = carta;
  const cellaDi = (x, z) => Math.min(rows - 1, Math.max(0, Math.floor(z / cella))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(x / cella)));
  const out = [punti[0]];
  let i = 1;
  while (i < punti.length) {
    if (!punti[i].strada || punti[i].nave) { out.push(punti[i]); i++; continue; }
    let j = i;
    while (j + 1 < punti.length && punti[j + 1].strada && !punti[j + 1].nave) j++;
    const p0 = punti[i - 1], p1 = punti[j];
    let lungo = 0;
    for (let s = i; s <= j; s++) lungo += Math.hypot(punti[s].x - punti[s - 1].x, punti[s].z - punti[s - 1].z);
    const va = verticeVicino(G, carta, p0.x, p0.z), vb = verticeVicino(G, carta, p1.x, p1.z);
    const via = va >= 0 && vb >= 0 ? viaSulleStrade(G, va, vb) : null;
    let L = 0;
    if (via) for (let s = 1; s < via.length; s++) L += Math.hypot(G.X[via[s]] - G.X[via[s - 1]], G.Z[via[s]] - G.Z[via[s - 1]]);
    if (!via || L > 2 * lungo + 1000) { for (let s = i; s <= j; s++) out.push(punti[s]); i = j + 1; continue; }
    // Il centro di cella da cui si sale sulla strada (non il punto di partenza né un molo) si salta: ci si va dritti al
    // primo vertice, fuori strada come prima. Poi la strada; dall'ultimo vertice si prosegue verso il punto dopo
    // (l'arrivo, se il tratto finisce lì).
    const salta = out.length > 1 && !out[out.length - 1].nave && i - 1 > 0;
    const prima = out[out.length - 1];
    if (salta) out.pop();
    via.forEach((v, s) => out.push({ x: G.X[v], z: G.Z[v], strada: s > 0 || !salta ? true : prima.strada, k: cellaDi(G.X[v], G.Z[v]) }));
    if (j === punti.length - 1) out.push({ ...p1, strada: true });
    i = j + 1;
  }
  return out;
}

// ─── Due vie a scelta (richiesta dell'utente, 12/12/2026) ─────────────────────────────────────────────────────────
// «Per le strade» (opzioni.modo 'strade', ridefinita con l'utente il 18/12/2026): il giro largo che si tiene alle strade
// il più possibile, anche per un passo. Un A* sul grafo dei tracciati delle strade (viaPerLeStrade): salire sulla strada
// dalla partenza e scenderne verso la meta costano `fuori`× e `fuoriArrivo`× la distanza. Si sale fra i vertici entro
// max(`attorno` m, `partenzaFrazione` × distanza) dalla partenza (la strada vicina) e si scende fra quelli entro
// max(`attorno` m, `arrivoFrazione` × distanza) dalla meta (dal 19/12/2026; prima il 40 % anche qui: una meta in mezzo a
// un massiccio, con le strade a 3 km, risultava «senza strade attorno»; segnalato dall'utente al Pelmo). I tratti fuori strada per i campi (dritti fino a `accessoDritto` m,
// se non ripidi); un accesso impraticabile esclude quel vertice e si riprova (`tentativi`). Oltre `giro`× la distanza +
// `giroPiu` m (tetto chiesto dall'utente): «troppo lunga». Senza strade attorno: null. In entrambi i casi il riquadro
// mostra la riga spenta (fino al 18/12/2026 si ripiegava sul percorso misto, che nella modalità reale
// tirava rette su per le pareti).
// «Per i campi» (opzioni.modo 'campi'): la scorciatoia, che azzarda salite e forcelle (pendenza meno pesante dal
// 18/12/2026: `pendenzaScala` 0,25 → 0,4). A* su una griglia fine (`passo` m, più larga nei viaggi lunghi per restare sotto
// `nodiMax`) attorno a partenza e meta. Costo = lunghezza × bioma (diviso per `pianura`: campi aperti e strade pari;
// paludi e boschi pesano di più) × (1 + (pendenza /
// `pendenzaScala`)²) + salita; oltre `pendenzaMax` non si passa (sulle strade sì), né fra un nodo e l'altro né nel
// posto (ripidità a ±`ripido` m), così anche il rilievo più fine della griglia resta sotto la soglia. Acqua più profonda di `guado` m solo
// dove passa una strada (ponti); i guadi costano `guadoCosto` m in più; il mare no. Poi la linea si raddrizza dove il
// tratto dritto non costa più del giro (`raddrizza`) e la retta vera resta sotto `pendenzaMax` (campionata ogni `ripido` m,
// come ogni passo fra due nodi). La partenza e il nodo d'arrivo possono stare su un pendio. Senza via si ripiega sul
// percorso misto solo se prende una barca (isole, laghi); altrimenti null.
export const VIE = {
  fuori: 3, fuoriArrivo: 6, attorno: 2000, partenzaFrazione: 0.4, arrivoFrazione: 1, tentativi: 4, giro: 3, giroPiu: 2000, accessoDritto: 150,
  campi: { passo: 125, nodiMax: 500000, margine: 3000, margineFrazione: 0.3, pendenzaMax: 0.6, pendenzaScala: 0.3,
    guado: 0.9, guadoCosto: 400, raddrizza: 1.01, drittoMax: 300, smussa: 2, ripido: 25, ruvido: 0.35, ruvidoOnda: 900,
    serpe: 90, serpeOnda: 700, serpePasso: 100, serpeCapi: 250 },
};
const _lgV = { quota: 0, acqua: NaN };
/** Quota e profondità dell'acqua in (x, z) m: dalla griglia fine se c'è, altrimenti dalla Carta (mare e laghi: 99 m). */
function terrenoIn(carta, rete, x, z, out) {
  if (carta.griglia) {
    leggiGriglia(carta.griglia, x, z, _lgV);
    out.h = _lgV.quota;
    out.prof = !Number.isNaN(_lgV.acqua) ? Math.max(0, _lgV.acqua - _lgV.quota) : _lgV.quota < 0 ? 99 : 0;
  } else {
    const c = Math.min(carta.cols - 1, Math.max(0, Math.floor(x / carta.cella))), r = Math.min(carta.rows - 1, Math.max(0, Math.floor(z / carta.cella)));
    const k = r * carta.cols + c;
    out.h = Math.max(0, carta.quota[k]); out.prof = rete.acqua[k] ? 99 : 0;
  }
  return out;
}
const cellaDiCarta = (carta, x, z) => Math.min(carta.rows - 1, Math.max(0, Math.floor(z / carta.cella))) * carta.cols
  + Math.min(carta.cols - 1, Math.max(0, Math.floor(x / carta.cella)));

/** Punti { x, z, strada, k, h } per i campi da `da` ad `a`, o null. */
function viaPerICampi(carta, da, a, V) {
  const C = VIE.campi, rete = reteViaggio(carta), dist = Math.hypot(a.x - da.x, a.z - da.z);
  const m = Math.max(C.margine, dist * C.margineFrazione);
  const X0 = Math.min(da.x, a.x) - m, Z0 = Math.min(da.z, a.z) - m, X1 = Math.max(da.x, a.x) + m, Z1 = Math.max(da.z, a.z) + m;
  const s = Math.max(C.passo, Math.sqrt((X1 - X0) * (Z1 - Z0) / C.nodiMax));
  const nx = Math.ceil((X1 - X0) / s) + 1, nz = Math.ceil((Z1 - Z0) / s) + 1, n = nx * nz;
  const H = new Float32Array(n), P = new Float32Array(n), F = new Float32Array(n), R_ = new Float32Array(n), strada = new Uint8Array(n);
  const t = { h: 0, prof: 0 };
  for (let r = 0; r < nz; r++) for (let c = 0; c < nx; c++) {
    const i = r * nx + c, x = X0 + c * s, z = Z0 + r * s;
    terrenoIn(carta, rete, x, z, t); H[i] = t.h; P[i] = t.prof;
    // Ripidità del posto (a ±`ripido` m nelle quattro direzioni): oltre pendenzaMax il nodo non si attraversa.
    let rip = 0;
    for (const [ox, oz] of DIREZIONI_4) rip = Math.max(rip, Math.abs(terrenoIn(carta, rete, x + ox * C.ripido, z + oz * C.ripido, t).h - H[i]) / C.ripido);
    R_[i] = rip;
    const k = cellaDiCarta(carta, x, z);
    // Per scegliere: la strada costa meno di ogni campo (dal 19/12/2026: prima pianura e strada pari, e la via correva
    // accanto alle strade senza prenderle), così una strada incontrata si segue e la si lascia per una scorciatoia vera.
    // Gli stessi fattori del tempo e della Forza (costiDelPercorso), per un terreno «ruvido» che la Carta non mostra
    // (macchie, sassi, gobbe: rumore fisso per mondo, ±`ruvido`, onde di `ruvidoOnda` m): su un terreno liscio la via più
    // economica era una retta di km (segnalato dall'utente, 21/12/2026); così piega come un sentiero.
    F[i] = fattoreFuori(carta, k) * (1 + C.ruvido * Math.max(-1, Math.min(1, fbm(x, z, (carta.seme ?? 0) ^ 0x5e17, C.ruvidoOnda, 3))));
  }
  // Le strade nella griglia (ponti compresi): i nodi toccati dai tratti del grafo.
  if (carta.strade) {
    const G = grafoStrade(carta);
    for (let p = 0; p < G.X.length; p++) {
      const A = G.adj[p];
      for (let e = 0; e < A.length; e += 2) {
        const q = A[e];
        if (q < p) continue;
        const ax = G.X[p], az = G.Z[p], bx = G.X[q], bz = G.Z[q];
        if (Math.max(ax, bx) < X0 || Math.min(ax, bx) > X1 || Math.max(az, bz) < Z0 || Math.min(az, bz) > Z1) continue;
        const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(L / (s / 2)));
        for (let u = 0; u <= k; u++) {
          const c = Math.round((ax + (bx - ax) * u / k - X0) / s), r = Math.round((az + (bz - az) * u / k - Z0) / s);
          if (c >= 0 && r >= 0 && c < nx && r < nz) strada[r * nx + c] = 1;
        }
      }
    }
  }
  const nodo = (x, z) => Math.min(nz - 1, Math.max(0, Math.round((z - Z0) / s))) * nx + Math.min(nx - 1, Math.max(0, Math.round((x - X0) / s)));
  const i0 = nodo(da.x, da.z), i1 = nodo(a.x, a.z);
  const sal = V.METRI_PER_METRO_SALITA;
  const passa = (i) => strada[i] || (P[i] <= C.guado && H[i] > -0.5) || P[i] === 0;
  const passo = (i, j, L) => {
    if (!passa(j)) return Infinity;
    const su = H[j] - H[i], pend = Math.abs(su) / L;
    // La partenza e il nodo d'arrivo possono stare su un pendio (il cavaliere è lì; una meta cliccata su un versante): conta
    // solo la pendenza del passo.
    if (!(strada[i] && strada[j])) {
      if (pend > C.pendenzaMax || (R_[j] > C.pendenzaMax && j !== i1 && i !== i0)) return Infinity;
      // Lungo il passo, ogni ~C.ripido m (177 m in diagonale nella modalità reale): una parete fra due nodi non si vede dai capi.
      const k = Math.ceil(L / C.ripido), xi = X0 + (i % nx) * s, zi = Z0 + ((i / nx) | 0) * s, dx = (j % nx) - (i % nx), dz = ((j / nx) | 0) - ((i / nx) | 0);
      let h0 = H[i];
      for (let u = 1; u <= k; u++) {
        const h1 = u === k ? H[j] : terrenoIn(carta, rete, xi + dx * s * u / k, zi + dz * s * u / k, t).h;
        if (Math.abs(h1 - h0) * k / L > C.pendenzaMax) return Infinity;
        h0 = h1;
      }
    }
    const f = strada[j] ? 1 : F[j];
    return L * f * (1 + (pend / C.pendenzaScala) ** 2) + Math.max(0, su) * sal + (P[j] > 0 && !strada[j] ? C.guadoCosto : 0);
  };
  const g = new Float64Array(n).fill(Infinity), da_ = new Int32Array(n).fill(-1), chiuso = new Uint8Array(n);
  const c1 = i1 % nx, r1 = (i1 / nx) | 0;
  const h = (i) => Math.hypot((i % nx) - c1, ((i / nx) | 0) - r1) * s;
  const coda = creaCoda(1 << 15, true);
  g[i0] = 0; coda.metti(i0, h(i0));
  while (!coda.vuota) {
    const i = coda.togli();
    if (chiuso[i]) continue;
    chiuso[i] = 1;
    if (i === i1) break;
    const c = i % nx, r = (i / nx) | 0;
    for (const [dc, dr] of DIREZIONI) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= nx || rr >= nz) continue;
      const j = rr * nx + cc;
      if (chiuso[j]) continue;
      const ng = g[i] + passo(i, j, (dc && dr ? Math.SQRT2 : 1) * s);
      if (ng < g[j]) { g[j] = ng; da_[j] = i; coda.metti(j, ng + h(j)); }
    }
  }
  if (!Number.isFinite(g[i1])) return null;
  const nodi = [];
  for (let i = i1; i >= 0; i = da_[i]) nodi.push(i);
  nodi.reverse();
  // Raddrizza: da ogni punto tenuto, il più lontano raggiungibile in linea retta senza costare più del giro.
  const xy = (i) => [X0 + (i % nx) * s, Z0 + ((i / nx) | 0) * s];
  const dritto = (a_, b_) => {
    const [ax, az] = xy(nodi[a_]), [bx, bz] = xy(nodi[b_]);
    const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(L / (s / 2)));
    if (L > C.drittoMax) return false;     // niente rettilinei lunghi: un sentiero segue il terreno
    let costo = 0, prima = nodi[a_];
    for (let u = 1; u <= k; u++) {
      const j = nodo(ax + (bx - ax) * u / k, az + (bz - az) * u / k);
      if (j === prima) continue;
      const pj = xy(prima), qj = xy(j), l = Math.hypot(qj[0] - pj[0], qj[1] - pj[1]);
      costo += passo(prima, j, l); prima = j;
      if (!Number.isFinite(costo)) return false;
    }
    if (costo > (g[nodi[b_]] - g[nodi[a_]]) * C.raddrizza) return false;
    // La retta vera passa fra i nodi: la sua pendenza, ogni ~C.ripido m (fuori dalle strade).
    const kr = Math.ceil(L / C.ripido);
    let h0 = H[nodi[a_]];
    for (let u = 1; u <= kr; u++) {
      const x = ax + (bx - ax) * u / kr, z = az + (bz - az) * u / kr, h1 = u === kr ? H[nodi[b_]] : terrenoIn(carta, rete, x, z, t).h;
      if (Math.abs(h1 - h0) * kr / L > C.pendenzaMax && !strada[nodo(x, z)]) return false;
      h0 = h1;
    }
    return true;
  };
  const tenuti = [0];
  let ia = 0;
  while (ia < nodi.length - 1) {
    let ib = ia + 1;
    for (let prova = Math.min(nodi.length - 1, ia + 60); prova > ia + 1; prova--) if (dritto(ia, prova)) { ib = prova; break; }
    tenuti.push(ib); ia = ib;
  }
  let punti = tenuti.map((ti, q) => {
    const i = nodi[ti], [x, z] = q === 0 ? [da.x, da.z] : ti === nodi.length - 1 ? [a.x, a.z] : xy(i);
    const sopra = q > 0 && strada[i] && strada[nodi[tenuti[q - 1]]];
    return { x, z, strada: !!sopra, k: cellaDiCarta(carta, x, z), h: 0 };
  });
  const ripidoFra = (p, q) => {
    const L = Math.hypot(q.x - p.x, q.z - p.z), k = Math.max(1, Math.ceil(L / C.ripido));
    let h0 = terrenoIn(carta, rete, p.x, p.z, t).h;
    for (let u = 1; u <= k; u++) {
      const h1 = terrenoIn(carta, rete, p.x + (q.x - p.x) * u / k, p.z + (q.z - p.z) * u / k, t).h;
      if (Math.abs(h1 - h0) / (L / k || 1) > C.pendenzaMax) return true;
      h0 = h1;
    }
    return false;
  };
  // Serpeggiare (segnalato dall'utente, 21/12/2026: «per i campi» tirava rettilinei di km anche sulle colline). La griglia
  // va in 8 direzioni e il raddrizzamento mette in fila pezzi con la stessa direzione: fuori strada la linea si ricampiona
  // ogni `serpePasso` m e ogni punto si scosta di lato fino a `serpe` m (rumore fisso per mondo, onde di `serpeOnda` m),
  // meno ai capi dei tratti; lo scostamento si tiene solo se i due pezzi restano sotto la soglia di pendenza e fuori
  // dall'acqua profonda, altrimenti il punto resta dov'era.
  {
    const out = [], semeS = (carta.seme ?? 0) ^ 0x7a11;
    // Una corsa: punti consecutivi fuori strada (da un capo o un punto di strada al successivo), ricampionata lungo tutta
    // la sua lunghezza.
    const corsa = (A) => {
      const lung = [0];
      for (let i = 1; i < A.length; i++) lung.push(lung[i - 1] + Math.hypot(A[i].x - A[i - 1].x, A[i].z - A[i - 1].z));
      const L = lung[lung.length - 1], n = Math.round(L / C.serpePasso);
      if (n < 2) { for (let i = 1; i < A.length; i++) out.push(A[i]); return; }
      let j = 1;
      for (let u = 1; u < n; u++) {
        const d = L * u / n;
        while (j < A.length - 1 && lung[j] < d) j++;
        const a = A[j - 1], b = A[j], seg = lung[j] - lung[j - 1] || 1, f = (d - lung[j - 1]) / seg;
        const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, ux = (b.x - a.x) / seg, uz = (b.z - a.z) / seg;
        const capi = Math.min(1, Math.min(d, L - d) / C.serpeCapi);   // ai capi della corsa lo scostamento si spegne
        const o = C.serpe * capi * Math.max(-1, Math.min(1, fbm(x, z, semeS, C.serpeOnda, 2)));
        const r = { x: x - uz * o, z: z + ux * o, strada: false, ox: x, oz: z };
        terrenoIn(carta, rete, r.x, r.z, t);
        const ok = o !== 0 && t.prof <= C.guado && !ripidoFra(out[out.length - 1], r);
        out.push(ok ? r : { x, z, strada: false });
      }
      out.push(A[A.length - 1]);
    };
    out.push(punti[0]);
    let run = [punti[0]];
    for (let i = 1; i < punti.length; i++) {
      const q = punti[i];
      if (q.strada) { if (run.length > 1) corsa(run); else if (out[out.length - 1] !== run[0]) out.push(run[0]); out.push(q); run = [q]; continue; }
      run.push(q);
    }
    if (run.length > 1) corsa(run);
    // Controllo finale: un punto scostato accanto a un pezzo troppo ripido (anche verso il punto dopo) torna sulla linea.
    for (let giro = 0; giro < 3; giro++) {
      let cambiati = 0;
      for (let i = 1; i < out.length; i++) {
        const a = out[i - 1], b = out[i];
        if (!ripidoFra(a, b)) continue;
        for (const p of [b, a]) if (p.ox !== undefined) { p.x = p.ox; p.z = p.oz; delete p.ox; delete p.oz; cambiati++; break; }
      }
      if (!cambiati) break;
    }
    for (const p of out) { delete p.ox; delete p.oz; }
    punti = out;
  }
  // Fuori strada gli angoli si smussano (Chaikin, `smussa` giri): un sentiero curva, non spezza. I tratti su strada e i
  // capi restano dove sono; poi i tratti su strada si rifanno sul tracciato vero (sulleStrade).
  for (let giro = 0; giro < C.smussa; giro++) {
    const out = [punti[0]];
    for (let i = 1; i < punti.length; i++) {
      const p = punti[i - 1], q = punti[i];
      if (q.strada || (i > 1 && p.strada) || Math.hypot(q.x - p.x, q.z - p.z) < 2 * C.ripido) { out.push(q); continue; }
      const m = (u) => ({ x: p.x + (q.x - p.x) * u, z: p.z + (q.z - p.z) * u, strada: false });
      const a1 = i > 1 ? m(0.25) : null, b1 = i < punti.length - 1 && !punti[i + 1].strada ? m(0.75) : null;
      if (a1) out.push(a1);
      // L'angolo tagliato (da b1 al punto a 0,25 del tratto dopo) non deve salire oltre la soglia: altrimenti l'angolo resta.
      const r = punti[i + 1], c1 = b1 && r ? { x: q.x + (r.x - q.x) * 0.25, z: q.z + (r.z - q.z) * 0.25 } : null;
      if (b1 && !ripidoFra(b1, c1)) out.push(b1); else out.push(q);
    }
    if (out[out.length - 1] !== punti[punti.length - 1]) out.push(punti[punti.length - 1]);
    punti = out;
  }
  punti = sulleStrade(carta, punti);
  // Pulizia finale: un pezzo fuori strada troppo ripido (resto di smussature e scostamenti) perde uno dei suoi punti, se
  // il pezzo che ne risulta resta sotto la soglia. I capi (il cavaliere e la meta) restano.
  for (let i = 1; i < punti.length; i++) {
    const a = punti[i - 1], b = punti[i];
    if (b.strada || !ripidoFra(a, b)) continue;
    if (i < punti.length - 1 && !punti[i + 1].strada && !ripidoFra(a, punti[i + 1])) { punti.splice(i, 1); i--; continue; }
    if (i > 1 && !a.strada && !ripidoFra(punti[i - 2], b)) { punti.splice(i - 1, 1); i -= 2; }
  }
  for (const p of punti) { p.k = cellaDiCarta(carta, p.x, p.z); p.h = terrenoIn(carta, rete, p.x, p.z, t).h; }
  return punti;
}
/** I vertici del grafo entro `R` m da (x, z), con la distanza. */
function verticiEntro(G, carta, x, z, R) {
  const C = carta.cella, c0 = Math.floor(x / C), r0 = Math.floor(z / C), n = Math.ceil(R / C), out = [];
  for (let dr = -n; dr <= n; dr++) for (let dc = -n; dc <= n; dc++) {
    for (const i of G.griglia.get((c0 + dc) + ',' + (r0 + dr)) ?? []) {
      const d = Math.hypot(G.X[i] - x, G.Z[i] - z);
      if (d <= R) out.push([i, d]);
    }
  }
  return out;
}
/**
 * Punti per le strade da `da` ad `a`, o null se di strade attorno non ce ne sono (o non si va fuori strada fin lì).
 * Le strade il più possibile [deciso con l'utente, 18/12/2026]: un solo A* sul grafo, dove entrare dalla partenza e
 * uscire verso la meta costano `VIE.fuori`× la distanza in linea d'aria; così si sale sulla strada più vicina verso la
 * meta e la si lascia dove conviene. I tratti fuori strada (accessi) per i campi, con le loro regole di pendenza.
 */
function viaPerLeStrade(carta, da, a, V) {
  if (!carta.strade) return null;
  const G = grafoStrade(carta), rete = reteViaggio(carta), t = { h: 0, prof: 0 };
  const dist = Math.hypot(a.x - da.x, a.z - da.z);
  const RA = Math.max(VIE.attorno, dist * VIE.partenzaFrazione), RB = Math.max(VIE.attorno, dist * VIE.arrivoFrazione);
  const esclusi = new Set();
  for (let prova = 0; prova < VIE.tentativi; prova++) {
    const SA = verticiEntro(G, carta, da.x, da.z, RA).filter(([i]) => !esclusi.has(i));
    const uscita = new Map(verticiEntro(G, carta, a.x, a.z, RB).filter(([i]) => !esclusi.has(i)));
    if (!SA.length || !uscita.size) return null;
    // A*: g = fuori × (partenza → vertice d'ingresso) + strada; arrivo = g + fuoriArrivo × (vertice → meta). h = distanza
    // dalla meta (ammissibile finché fuoriArrivo ≥ 1).
    const g = new Map(), dove = new Map(), chiuso = new Set(), coda = creaCoda(1 << 16, true);
    const h = (i) => Math.hypot(G.X[i] - a.x, G.Z[i] - a.z);
    for (const [i, d] of SA) { g.set(i, VIE.fuori * d); coda.metti(i, VIE.fuori * d + h(i)); }
    let meglio = Infinity, fine = -1, passi = 0;
    while (!coda.vuota) {
      const k = coda.togli();
      if (chiuso.has(k)) continue;
      const gk = g.get(k);
      if (gk + h(k) >= meglio) break;
      chiuso.add(k);
      if (++passi > GRAFO.nodiMax) break;
      const du = uscita.get(k);
      if (du !== undefined && gk + VIE.fuoriArrivo * du < meglio) { meglio = gk + VIE.fuoriArrivo * du; fine = k; }
      const A = G.adj[k];
      for (let e = 0; e < A.length; e += 2) {
        const j = A[e], ng = gk + A[e + 1];
        if (esclusi.has(j) || ng >= (g.get(j) ?? Infinity)) continue;
        g.set(j, ng); dove.set(j, k); coda.metti(j, ng + h(j));
      }
    }
    if (fine < 0) return null;
    const via = [];
    for (let k = fine; k !== undefined; k = dove.get(k)) via.push(k);
    via.reverse();
    const va = via[0], vb = via[via.length - 1];
    const vA = { x: G.X[va], z: G.Z[va] }, vB = { x: G.X[vb], z: G.Z[vb] };
    const primo = accessoPerICampi(carta, rete, t, da, vA, V), ultimo = accessoPerICampi(carta, rete, t, vB, a, V);
    // Un accesso impraticabile (pareti): quel vertice d'ingresso o d'uscita non si usa e si riprova.
    if (!primo || !ultimo) { if (!primo) esclusi.add(va); if (!ultimo) esclusi.add(vb); continue; }
    const punti = primo.map((p, i) => ({ x: p.x, z: p.z, strada: i > 0 && !!p.strada, k: cellaDiCarta(carta, p.x, p.z) }));
    for (let s = 1; s < via.length; s++) {
      const x = G.X[via[s]], z = G.Z[via[s]];
      punti.push({ x, z, strada: true, grafo: true, k: cellaDiCarta(carta, x, z) });   // grafo: sul tracciato vero
    }
    for (let i = 1; i < ultimo.length; i++) punti.push({ x: ultimo[i].x, z: ultimo[i].z, strada: !!ultimo[i].strada, k: cellaDiCarta(carta, ultimo[i].x, ultimo[i].z) });
    // Tetto al giro [deciso con l'utente, 18/12/2026]: oltre `giro`× la distanza + `giroPiu` m la strada c'è ma è troppo lunga.
    let L = 0;
    for (let s = 1; s < punti.length; s++) L += Math.hypot(punti[s].x - punti[s - 1].x, punti[s].z - punti[s - 1].z);
    if (L > VIE.giro * dist + VIE.giroPiu) return { giro: L };
    for (const p of punti) p.h = terrenoIn(carta, rete, p.x, p.z, t).h;
    return punti;
  }
  return null;
}
/** Tratto fuori strada fra p e q: dritto se corto e non ripido (campionato ogni VIE.campi.ripido m), altrimenti per i campi. */
function accessoPerICampi(carta, rete, t, p, q, V) {
  const L = Math.hypot(q.x - p.x, q.z - p.z);
  if (L < 1) return [{ ...p }, { ...q }];
  if (L <= VIE.accessoDritto) {
    const k = Math.max(1, Math.ceil(L / VIE.campi.ripido));
    let h0 = terrenoIn(carta, rete, p.x, p.z, t).h, ok = true;
    for (let u = 1; u <= k && ok; u++) {
      const h1 = terrenoIn(carta, rete, p.x + (q.x - p.x) * u / k, p.z + (q.z - p.z) * u / k, t).h;
      ok = Math.abs(h1 - h0) / (L / k) <= VIE.campi.pendenzaMax;
      h0 = h1;
    }
    if (ok) return [{ ...p }, { ...q }];
  }
  return viaPerICampi(carta, p, q, V);
}

/** Coda con priorità (heap binario) di indici di cella per costo. */
function creaCoda(n, cresce = false) {
  let h = new Int32Array(n * 4), pr = new Float64Array(n * 4);
  let len = 0;
  return {
    get vuota() { return len === 0; },
    metti(k, p) {
      if (cresce && len >= h.length) {
        const h2 = new Int32Array(h.length * 2), p2 = new Float64Array(h.length * 2);
        h2.set(h); p2.set(pr); h = h2; pr = p2;
      }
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
 *   null se non c'è un percorso per terra. Per le strade, `{ rotto: 'giro', metri }` se la via c'è ma è oltre il tetto
 *   (VIE.giro, VIE.giroPiu).
 */
export function cercaPercorso(carta, da, a, opzioni = {}) {
  const V = costanti(opzioni);
  const rete = reteViaggio(carta);
  // Due vie a scelta (VIE): 'strade' o 'campi'. Per le strade, senza via: null (nessun ripiego: il misto qui sotto va
  // per le celle della Carta, 1 km nel reale, e tirava rette su per le pareti; segnalato dall'utente il 18/12/2026).
  // Per i campi, senza via: il percorso misto qui sotto (ripiego) se attraversa l'acqua in barca, altrimenti null.
  if (opzioni.modo === 'strade' || opzioni.modo === 'campi') {
    const vp = opzioni.modo === 'strade' ? viaPerLeStrade(carta, da, a, V) : viaPerICampi(carta, da, a, V);
    if (vp?.giro) return { rotto: 'giro', metri: vp.giro };   // per le strade: la via c'è ma supera il tetto
    if (vp) return { ...costiDelPercorso(carta, vp, [], V, opzioni), modo: opzioni.modo };
    if (opzioni.modo === 'strade') return null;
    // Per i campi il misto serve solo se prende una barca (l'acqua): senza, sarebbe la stessa retta su per le pareti.
    const misto = cercaPercorso(carta, da, a, { ...opzioni, modo: null });
    return misto?.navi.length ? { ...misto, modo: opzioni.modo, ripiego: true } : null;
  }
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
  if (!opzioni.soloCelle) {
    const fatti = sulleStrade(carta, punti);
    punti.length = 0; punti.push(...fatti);
  }
  return costiDelPercorso(carta, punti, navi, V, opzioni);
}

/** Costi di una linea di punti ({ x, z, strada, k, h?, nave? }): metri, salita, tempo (Passi), Forza, vigore. */
function costiDelPercorso(carta, punti, navi, V, opzioni) {
  const { quota } = carta, sal = V.METRI_PER_METRO_SALITA, cavallo = !!opzioni.cavallo;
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
    const su = Math.max(0, (q.h ?? quota[q.k]) - (p.h ?? quota[p.k]));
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
  return { punti: punti.map(({ x, z, strada, c, m, nave, grafo }) => ({ x, z, strada, c, m, ...(nave ? { nave } : {}), ...(grafo ? { grafo } : {}) })),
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
    if (!p || p.rotto) return { rotto: s, perche: p?.rotto ?? null, metri: p?.metri ?? 0 };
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
 * `conosciuto(x, z, sito?)` (m) filtra quelli che il cavaliere conosce (nebbia della conoscenza); senza, tutti.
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
    if (VIAGGIO_CARTA.nonMete.has(s.tipo) || (conosciuto && !conosciuto(s.x, s.z, s))) continue;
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
// 4 km + 1 km ogni 25 m sopra i dintorni, al più 30 km (e non oltre la visibilità del giorno); linea di vista sul
// rilievo fine (carta.griglia), raggi ogni 2°, campioni ogni 100 m.
// Rifatta il 12/12/2026 (segnalato dall'utente: dopo km di strada restava scoperta solo una striscia): copre solo il
// rilievo; il punto guardato conta con le sue chiome o case (`chiome` m), così in pianura si vede lontano e una cresta
// copre ciò che le sta dietro. Oltre il raggio si vedono ancora i rilievi che si alzano abbastanza: 1 km in più ogni
// `perMetro` m sopra l'occhio, fino a `lontano` (la foschia del giorno, al più `massimo`). VERSIONE cresce quando la vista
// cambia: le Storie già iniziate rifanno lo scorto dal percorso salvato (js/3d/main.js, rifaiVistaDalPercorso).
// 12/12/2026, seconda volta (segnalato dall'utente: da una vetta innevata vedeva pianura, fiumi e lago a molti km, la
// Carta no): al più 30 km (prima 15), 1 km ogni 25 m sopra i dintorni, misurati su tre anelli (2, 5 e 10 km: una vetta
// domina anche la pianura lontana, non solo i suoi pendii); raggi più fitti nelle viste lunghe (uno ogni `arco` m al
// bordo), così a 30 km non restano spicchi vuoti fra un raggio e l'altro.
export const VISTA = { base: 4000, perMetro: 25, massimo: 30000, raggi: 180, arco: 400, passo: 100, occhio: 1.8, chiome: 6,
  dintorni: [2000, 5000, 10000], minimo: 1500, VERSIONE: 3 };

const _lgv = { quota: 0, acqua: NaN };
function quotaVista(carta, x, z) {
  if (carta.griglia) { leggiGriglia(carta.griglia, x, z, _lgv); return Math.max(0, _lgv.quota); }
  const c = Math.min(carta.cols - 1, Math.max(0, Math.floor(x / carta.cella))), r = Math.min(carta.rows - 1, Math.max(0, Math.floor(z / carta.cella)));
  return Math.max(0, carta.quota[r * carta.cols + c]);
}
/** Raggio della vista da (x, z): quanto si sta sopra la media dei dintorni (anello a VISTA.dintorni m). */
export function raggioVista(carta, x, z, massimo = Infinity) {
  const V = VISTA, h0 = quotaVista(carta, x, z);
  let sopra = 0;
  for (const d of V.dintorni) {
    let somma = 0;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; somma += quotaVista(carta, x + Math.cos(a) * d, z + Math.sin(a) * d); }
    sopra = Math.max(sopra, h0 - somma / 16);
  }
  return Math.min(V.massimo, massimo, V.base + sopra * V.perMetro);
}
/**
 * Linea di vista da (x, z): a pezzi (generatore, un gruppo di raggi per volta), chiama `scorgi(x, z)` (m del mondo) per
 * ogni campione visibile: il rilievo copre, il punto guardato conta con `VISTA.chiome` m di chiome o case. `lontano`:
 * fin dove si guarda oltre il raggio (rilievi alti).
 */
export function* vistaDallAltura(carta, x, z, raggio, scorgi, raggiPerPezzo = 30, lontano = VISTA.massimo) {
  const V = VISTA, h0 = quotaVista(carta, x, z) + V.occhio, fine = Math.max(raggio, Math.min(V.massimo, lontano));
  const nr = Math.max(V.raggi, Math.ceil(2 * Math.PI * fine / V.arco));
  for (let r0 = 0; r0 < nr; r0 += raggiPerPezzo) {
    for (let r = r0; r < Math.min(nr, r0 + raggiPerPezzo); r++) {
      const a = r / nr * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      let massima = -Infinity;
      for (let d = V.passo; d <= fine; d += V.passo) {
        const px = x + dx * d, pz = z + dz * d, h = quotaVista(carta, px, pz);
        // oltre il raggio solo ciò che si alza abbastanza sopra l'occhio (le montagne alte da più lontano)
        if ((h + V.chiome - h0) / d >= massima && (d <= raggio || (h - h0) * V.perMetro >= d - raggio)) scorgi(px, pz);
        massima = Math.max(massima, (h - h0) / d);
      }
    }
    yield;
  }
}
