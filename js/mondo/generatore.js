// Knight Dawn — generazione della Carta dalla pagina (M6): la chiede al Web Worker (lavoratore.js), che
// lavora fuori dal filo della pagina e tiene una cache in IndexedDB. Se il Worker non parte (browser senza
// Worker in moduli ES), genera qui, dopo aver lasciato disegnare la schermata di caricamento.

import { generaCarta, VERSIONE_GENERATORE } from './carta.js';
import { verificaFiumi, verificaPanorami, verificaVarieta, verificaLuoghi, verificaAccessi } from './verifica.js';
import { aggiungiLuoghi } from './luoghi.js';
import { aggiungiStrade, precalcolaStrade, aggiungiTraghetti } from './strade.js';
import { grigliaMondo, fiumiFini, terrenoBase, verificaPonti, verificaStrade } from './scena.js';
import { aggiungiSiti, completaSiti, verificaSiti, luoghiLungoStrade, aggiungiNaturali, aggiungiPoderi } from './siti.js';
import { pianteVillaggi } from './villaggi.js';
import { caricaRegione, generaCartaReale, VERSIONE_REALE } from './reale.js';
import { aggiungiNomi } from './nomi.js';

let lavoratore = null;
let senzaWorker = false;
let prossimoId = 1;
const attese = new Map();               // id → { risolvi, rifiuta, avanzamento }

function avviaLavoratore() {
  if (lavoratore || senzaWorker) return lavoratore;
  try {
    lavoratore = new Worker(new URL('./lavoratore.js', import.meta.url), { type: 'module' });
    lavoratore.onmessage = (e) => {
      const m = e.data, a = attese.get(m.id);
      if (!a) return;
      if (m.tipo === 'avanzamento') a.avanzamento?.(m.testo, m.frazione);
      else if (m.tipo === 'carta') { attese.delete(m.id); a.risolvi(m.carta); }
      else if (m.tipo === 'semi') { attese.delete(m.id); a.risolvi(m.esiti); }
      else if (m.tipo === 'mondi') { attese.delete(m.id); a.risolvi(m.esito); }
      else if (m.tipo === 'mondo') { attese.delete(m.id); a.risolvi(m.record); }
      else { attese.delete(m.id); a.rifiuta(new Error(m.messaggio)); }
    };
    lavoratore.onerror = (e) => {                     // il Worker non è partito: si genera nella pagina
      console.warn('[generatore] Web Worker non disponibile, genero nella pagina:', e.message);
      e.preventDefault?.();
      senzaWorker = true;
      lavoratore = null;
      for (const [id, a] of attese) { attese.delete(id); generaQui(a.seme, a.avanzamento, a.regione).then(a.risolvi, a.rifiuta); }
    };
  } catch (err) {
    console.warn('[generatore] Web Worker non disponibile:', err);
    senzaWorker = true;
    lavoratore = null;
  }
  return lavoratore;
}

async function generaQui(seme, avanzamento, regione = null) {
  avanzamento?.('Generazione del mondo', 0);
  await new Promise((r) => setTimeout(r, 30));      // lascia disegnare la schermata
  const carta = fiumiFini(regione ? generaCartaReale(await caricaRegione(regione), seme, { avanzamento })
    : generaCarta(seme, { avanzamento }));
  aggiungiLuoghi(carta);
  terrenoBase(carta);
  aggiungiNomi(completaSiti(aggiungiStrade(aggiungiSiti(carta))));
  aggiungiTraghetti(carta);                         // tratte via acqua fra approdi dello stesso lago
  precalcolaStrade(carta);                          // tracciato fine di tutte le strade (G6), come nel Worker
  luoghiLungoStrade(carta);                         // casali, fienili, cappelle, fonti, osterie accanto alle strade fini
  aggiungiNaturali(carta);        // luoghi naturali fuori dalle strade (MISSIONI)
  aggiungiPoderi(carta);         // case sparse salvate con il mondo (poderi)
  pianteVillaggi(carta);                            // vie, piazza e case dei villaggi coi terrazzi, come nel Worker
  carta.griglia = grigliaMondo(carta);              // griglia fine (G1), come nel Worker
  carta.statistiche.msTerrenoBase = carta.terrenoBase.ms;   // prima di liberarlo: serve al conto delle fasi
  carta.terrenoBase = null;                         // servito a strade e griglia: 25 MB da liberare
  carta.verifiche = { fiumi: verificaFiumi(carta), panorami: verificaPanorami(carta), varieta: verificaVarieta(carta),
    luoghi: verificaLuoghi(carta), siti: verificaSiti(carta), accessi: verificaAccessi(carta), ponti: verificaPonti(carta), strade: verificaStrade(carta) };
  carta.daCache = false;
  return carta;
}

/**
 * Carta per un seme, con le verifiche.
 * @param {number} seme
 * @param {{ avanzamento?: (testo:string, frazione:number) => void, cache?: boolean, regione?: string, partita?: string,
 *   versioneNata?: string }} opzioni
 *   regione: modalità reale (js/mondo/reale.js, REGIONI): il rilievo vero della regione al posto di quello generato
 *   partita: identità della partita salvata: il suo mondo si legge (e la prima volta si scrive) nell'archivio «mondi»
 *   versioneNata: versione del generatore scritta nel salvataggio (firmaMondo), per adottare la Carta della cache
 * @returns {Promise<object>}
 */
export function generaCartaAsincrona(seme, opzioni = {}) {
  const w = avviaLavoratore();
  const regione = opzioni.regione ?? null;
  if (!w) return generaQui(seme, opzioni.avanzamento, regione);
  return new Promise((risolvi, rifiuta) => {
    const id = prossimoId++;
    attese.set(id, { risolvi, rifiuta, avanzamento: opzioni.avanzamento, seme, regione });
    w.postMessage({ id, seme, cache: opzioni.cache !== false, regione, partita: opzioni.partita ?? null,
      versioneNata: opzioni.versioneNata ?? null });
  });
}

function chiediAlLavoratore(messaggio) {
  const w = avviaLavoratore();
  if (!w) return Promise.resolve(null);
  return new Promise((risolvi, rifiuta) => {
    const id = prossimoId++;
    attese.set(id, { risolvi, rifiuta });
    w.postMessage({ id, ...messaggio });
  });
}

// File «col mondo» (partite sicure, passo 2b): il salvataggio (la riga dello slot, JSON) e il mondo della partita (il
// record dell'archivio «mondi», con il pacco gzip) in un file solo: 'KDP1', lunghezza (uint32), JSON { riga, mondo }
// senza il pacco, poi il pacco. ~24 MB. Il file piccolo (solo JSON) resta quello di sempre.
const FILE_COL_MONDO = 'KDP1';

/** Il file col mondo di una partita (Blob), o null se il suo mondo non è nell'archivio. `testo`: la riga, JSON. */
export async function fileColMondo(testo, partita) {
  const record = partita ? await chiediAlLavoratore({ leggiMondo: partita }) : null;
  if (!record?.pacco) return null;
  const { pacco, ...mondo } = record;
  const testa = new TextEncoder().encode(JSON.stringify({ riga: JSON.parse(testo), mondo }));
  const lunghezza = new Uint8Array(4);
  new DataView(lunghezza.buffer).setUint32(0, testa.length, true);
  return new Blob([FILE_COL_MONDO, lunghezza, testa, pacco], { type: 'application/octet-stream' });
}

/** È un file col mondo? (i primi byte) */
export function eFileColMondo(bytes) {
  return bytes.byteLength > 8 && new TextDecoder().decode(new Uint8Array(bytes, 0, 4)) === FILE_COL_MONDO;
}

/**
 * Legge un file col mondo: → { testo (la riga, JSON, per Save.leggiFile), conserva() → Promise<boolean> } . conserva
 * scrive il mondo nell'archivio sotto l'identità della partita (da chiamare quando la partita è accettata).
 */
export function leggiFileColMondo(bytes) {
  const u = new Uint8Array(bytes), lt = new DataView(bytes).getUint32(4, true);
  const { riga, mondo } = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + lt)));
  const pacco = u.slice(8 + lt);
  const partita = riga?.data?.partita;
  return { testo: JSON.stringify(riga), conserva: () => (partita && mondo
    ? chiediAlLavoratore({ scriviMondo: partita, record: { ...mondo, pacco } }).then((ok) => !!ok) : Promise.resolve(false)) };
}

/** Toglie dall'archivio «mondi» i mondi delle partite che non sono in `partite` (le salvate e quella in corso). */
export function tieniMondi(partite) {
  return chiediAlLavoratore({ tieniMondi: partite.filter((p) => typeof p === 'string') });
}

/**
 * Verifica automatica su più semi (passo 8), nel Worker: per ogni seme l'esito di ogni regola.
 * @param {number[]} semi
 * @param {(testo:string, frazione:number) => void} [avanzamento]
 * @returns {Promise<{seme:number, ms:number, regole:{nome:string, ok:boolean, testo:string}[]}[]>}
 */
export function verificaSemi(semi, avanzamento) {
  const w = avviaLavoratore();
  if (!w) return Promise.reject(new Error('serve il Web Worker'));
  return new Promise((risolvi, rifiuta) => {
    const id = prossimoId++;
    attese.set(id, { risolvi, rifiuta, avanzamento });
    w.postMessage({ id, semi });
  });
}

// Partite sicure, passo 1 (4/12/2026): il salvataggio scrive con quale generatore è nato il suo mondo e dove stanno i luoghi
// a cui può riferirsi (gli id sono posizioni negli elenchi della Carta e slittano quando il generatore cambia: misura in
// docs/ESPLORAZIONE_3D.md, «Partite sicure»). Luoghi (rocche, borghi, monasteri): [id, tipo, x, z, nome, classe];
// siti tranne le capanne: [id, tipo, x, z].
const _firme = new WeakMap();
/**
 * Firma del mondo di una Carta, per il salvataggio: versione del generatore e posizione dei luoghi (m, arrotondati).
 * @param {object} carta
 * @param {string|null} regione  modalità reale: nome della regione (entra nella versione), null per il mondo generato
 * @returns {{ versione: string, seme: number, luoghi: Array, siti: Array }}
 */
export function firmaMondo(carta, regione = null) {
  let f = _firme.get(carta);
  if (!f || f.regione !== regione) {
    f = { regione, firma: {
      // la versione con cui è nato il mondo che si gioca (archivio «mondi»), o quella di oggi
      versione: carta.versioneMondo ?? (regione ? `${VERSIONE_GENERATORE}|${regione}-${VERSIONE_REALE}` : VERSIONE_GENERATORE),
      seme: carta.seme >>> 0,
      luoghi: (carta.luoghi ?? []).map((l) => [l.id, l.tipo, Math.round(l.x), Math.round(l.z), l.nome ?? null, l.classe ?? null]),
      siti: (carta.siti ?? []).filter((s) => s.tipo !== 'capanna').map((s) => [s.id, s.tipo, Math.round(s.x), Math.round(s.z)]),
    } };
    _firme.set(carta, f);
  }
  return f.firma;
}

// ─── Partite sicure, passo 2: la Carta della partita in un pacco compresso (archivio «mondi», file «col mondo») ──────────
// La Carta non è JSON: ~10.000 array tipizzati, molti viste su buffer condivisi, oggetti citati in due posti, una Map,
// Infinity e undefined. Il pacco tiene tutto com'è: struttura in JSON (con segni sotto la chiave '\0'), buffer in fondo,
// ciascuno una volta sola; poi gzip (CompressionStream, nel browser e in Node). Verificato in Node: la Carta riletta è
// identica (isDeepStrictEqual) e le viste condividono gli stessi buffer di prima. Misure: 47 MB → ~24 MB.
const PACCO = { firma: 'KDM1', segno: '\0' };
const TIPI_ARRAY = { Float32Array, Float64Array, Int8Array, Int16Array, Int32Array, Uint8Array, Uint16Array, Uint32Array,
  Uint8ClampedArray };

async function flusso(bytes, trasforma) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(trasforma)).arrayBuffer());
}

/** La Carta in un pacco gzip (Uint8Array). Lancia se trova qualcosa che non sa tenere (funzioni, classi diverse). */
export async function impacchettaCarta(carta) {
  const S = PACCO.segno, visti = new Map(), buffer = [], indiceBuffer = new Map();
  let n = 0;
  const giro = (v) => {
    if (v === undefined) return { [S]: 'u' };
    if (typeof v === 'number') return Number.isFinite(v) ? (Object.is(v, -0) ? { [S]: 'n', v: '-0' } : v) : { [S]: 'n', v: String(v) };
    if (v === null || typeof v !== 'object') {
      if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') throw new Error(`pacco: ${typeof v} non si tiene`);
      return v;
    }
    if (visti.has(v)) return { [S]: 'r', i: visti.get(v) };
    visti.set(v, n++);
    if (ArrayBuffer.isView(v)) {
      const tipo = v.constructor.name;
      if (!TIPI_ARRAY[tipo]) throw new Error(`pacco: ${tipo} non si tiene`);
      let b = indiceBuffer.get(v.buffer);
      if (b === undefined) { b = buffer.length; indiceBuffer.set(v.buffer, b); buffer.push({ b: v.buffer, viste: [] }); }
      const segno = { [S]: 'a', t: tipo, b, o: v.byteOffset, l: v.length };
      buffer[b].viste.push(segno);
      return segno;
    }
    if (v instanceof Map) return { [S]: 'm', e: [...v].map(([k, x]) => [giro(k), giro(x)]) };
    if (v instanceof Set) return { [S]: 's', e: [...v].map(giro) };
    if (Array.isArray(v)) { const a = new Array(v.length); for (let i = 0; i < v.length; i++) a[i] = giro(v[i]); return a; }
    const p = Object.getPrototypeOf(v);
    if (p !== Object.prototype && p !== null) throw new Error(`pacco: ${v.constructor?.name} non si tiene`);
    const o = {};
    for (const k of Object.keys(v)) { if (k === S) throw new Error('pacco: chiave riservata'); o[k] = giro(v[k]); }
    return o;
  };
  const albero = giro(carta);
  // Di ogni buffer si tengono solo i tratti che le viste usano: le viste che si sovrappongono restano sullo stesso buffer,
  // quelle staccate ne hanno uno ciascuna (inizio allineato a 8: gli offset restano multipli del tipo).
  const tratti = [];
  for (const x of buffer) {
    const viste = x.viste.map((v) => ({ v, da: v.o & ~7, a: v.o + v.l * TIPI_ARRAY[v.t].BYTES_PER_ELEMENT }))
      .sort((p, q) => p.da - q.da);
    let corrente = null;
    for (const w of viste) {
      if (!corrente || w.da >= corrente.a) { corrente = { da: w.da, a: w.a, viste: [] }; tratti.push(corrente); corrente.buf = x.b; }
      corrente.a = Math.max(corrente.a, w.a);
      corrente.viste.push(w.v);
    }
  }
  tratti.forEach((t, k) => { for (const v of t.viste) { v.b = k; v.o -= t.da; } t.byte = new Uint8Array(t.buf, t.da, t.a - t.da); });
  const testa = new TextEncoder().encode(JSON.stringify({ albero, buffer: tratti.map((t) => t.byte.length) }));
  const allinea = (x) => (x + 7) & ~7;
  let totale = allinea(8 + testa.length);
  const posti = tratti.map((t) => { const p = totale; totale = allinea(totale + t.byte.length); return p; });
  const tutto = new Uint8Array(totale);
  tutto.set(new TextEncoder().encode(PACCO.firma), 0);
  new DataView(tutto.buffer).setUint32(4, testa.length, true);
  tutto.set(testa, 8);
  tratti.forEach((t, k) => tutto.set(t.byte, posti[k]));
  return flusso(tutto, new CompressionStream('gzip'));
}

/** La Carta da un pacco di impacchettaCarta (ogni buffer di nuovo a sé, come prima: si può trasferire). */
export async function spacchettaCarta(gz) {
  const S = PACCO.segno, tutto = await flusso(gz, new DecompressionStream('gzip'));
  if (new TextDecoder().decode(tutto.subarray(0, 4)) !== PACCO.firma) throw new Error('pacco: non è una Carta');
  const lt = new DataView(tutto.buffer, tutto.byteOffset).getUint32(4, true);
  const { albero, buffer: lunghezze } = JSON.parse(new TextDecoder().decode(tutto.subarray(8, 8 + lt)));
  const allinea = (x) => (x + 7) & ~7;
  let pos = allinea(8 + lt);
  const buffer = lunghezze.map((l) => { const b = tutto.slice(pos, pos + l).buffer; pos = allinea(pos + l); return b; });
  const oggetti = [];
  const giro = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) { const a = new Array(v.length); oggetti.push(a); for (let i = 0; i < v.length; i++) a[i] = giro(v[i]); return a; }
    const s = v[S];
    if (s === undefined) { const o = {}; oggetti.push(o); for (const k of Object.keys(v)) o[k] = giro(v[k]); return o; }
    if (s === 'u') return undefined;
    if (s === 'n') return v.v === '-0' ? -0 : Number(v.v);
    if (s === 'r') return oggetti[v.i];
    if (s === 'a') { const a = new TIPI_ARRAY[v.t](buffer[v.b], v.o, v.l); oggetti.push(a); return a; }
    if (s === 'm') { const m = new Map(); oggetti.push(m); for (const [k, x] of v.e) m.set(giro(k), giro(x)); return m; }
    if (s === 's') { const st = new Set(); oggetti.push(st); for (const x of v.e) st.add(giro(x)); return st; }
    throw new Error(`pacco: segno sconosciuto ${s}`);
  };
  return giro(albero);
}
