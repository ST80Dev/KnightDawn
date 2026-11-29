// Knight Dawn — modalità reale: rilievo vero di una regione (docs/ESPLORAZIONE_3D.md, «Modalità reale»).
// Legge i file preparati da tools/dem/make_regione.py (assets/terrain/<regione>/) e ne fa una Carta: quote a celle
// di 1 km, mare, griglia fine a 62,5 m. Niente Three.js né DOM: gira nella pagina, nel Worker e in Node.
// generaCartaReale: la Carta completa con le fasi del generatore che vengono dopo il rilievo (drenaggio, clima, biomi,
// varietà della copertura); poi, come per il mondo generato, fiumi fini, luoghi, siti e strade (generatore.js,
// lavoratore.js).

import { drenaggio, climaEBiomi, correggiVarieta, DRENAGGIO, ACQUA, NOMI_BIOMI } from './carta.js';
import { codiceControllo } from './rumore.js';

// Da cambiare quando cambiano i dati di una regione o il modo di farne la Carta: entra nella chiave della cache delle
// Carte (js/mondo/lavoratore.js), con VERSIONE_GENERATORE.
export const VERSIONE_REALE = 'reale-1';

export const REGIONI = {
  nordmarche: { cartella: 'assets/terrain/nordmarche/' },
};

/** true se i byte cominciano come un file gzip (1f 8b). */
const eGzip = (b) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;

/** Decomprime con il DecompressionStream del browser (o di Node ≥ 18). */
async function gunzip(byte) {
  const flusso = new Blob([byte]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(flusso).arrayBuffer());
}

/**
 * Griglia fine dai byte del file (già decompressi): Int16 LE in decimetri, ogni riga in differenze.
 * @returns {Float32Array} quote in metri, riga per riga da nord (nx × nz)
 */
export function decodificaGriglia(byte, nx, nz) {
  if (byte.length !== nx * nz * 2) throw new Error(`griglia: ${byte.length} byte, attesi ${nx * nz * 2}`);
  const v = new DataView(byte.buffer, byte.byteOffset, byte.byteLength);
  const h = new Float32Array(nx * nz);
  for (let r = 0, k = 0; r < nz; r++) {
    let q = 0;
    for (let c = 0; c < nx; c++, k++) { q += v.getInt16(k * 2, true); h[k] = q / 10; }
  }
  return h;
}

/** Quote della Carta (Int16 LE in decimetri) in metri. */
export function decodificaCarta(byte, n) {
  if (byte.length !== n * 2) throw new Error(`carta: ${byte.length} byte, attesi ${n * 2}`);
  const v = new DataView(byte.buffer, byte.byteOffset, byte.byteLength);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = v.getInt16(i * 2, true) / 10;
  return q;
}

/**
 * Scarica i file di una regione e li decodifica.
 * @param {string} nome  chiave di REGIONI
 * @param {{ base?: string|URL, leggi?: (url: URL) => Promise<Uint8Array> }} opzioni
 *   base: indirizzo della radice del gioco (default: due cartelle sopra questo modulo); leggi: per Node
 */
export async function caricaRegione(nome = 'nordmarche', opzioni = {}) {
  const R = REGIONI[nome];
  if (!R) throw new Error(`regione sconosciuta: ${nome}`);
  const radice = new URL(R.cartella, opzioni.base ?? new URL('../../', import.meta.url));
  const leggi = opzioni.leggi ?? (async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url.pathname}: ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  });
  const meta = JSON.parse(new TextDecoder().decode(await leggi(new URL('regione.json', radice))));
  const C = meta.carta, G = meta.griglia;
  const [bq, bm, bg] = await Promise.all([C.file, C.mare, G.file].map((f) => leggi(new URL(f, radice))));
  // GitHub Pages potrebbe già averlo decompresso (Content-Encoding): si guarda l'intestazione, non il nome.
  const grezza = eGzip(bg) ? await gunzip(bg) : bg;
  const n = C.cols * C.rows;
  if (bm.length !== n) throw new Error(`mare: ${bm.length} byte, attesi ${n}`);
  return { meta, quota: decodificaCarta(bq, n), mare: new Uint8Array(bm), griglia: decodificaGriglia(grezza, G.nx, G.nz) };
}

// Terra del mondo generato (km²): 120×90 km con il 5–11 % di mare. I conteggi di luoghi e siti sono tarati su questa.
export const TERRA_RIFERIMENTO = 10000;

export const CLIMA_REALE = { nordmarche: { temperaturaMare: 14 } };

/**
 * Carta completa sul rilievo vero. Il drenaggio della Carta scava le valli e colma le conche sulla sua copia delle quote
 * (serve a bacini, laghi e tracciati): la Carta tiene invece le quote vere, tranne nei laghi (fondo della conca).
 * @param {{meta, quota, mare, griglia}} dati  da caricaRegione
 * @param {number} seme  luoghi, nomi, boschi: variano con il seme; il rilievo no
 */
export function generaCartaReale(dati, seme, opzioni = {}) {
  const t0 = performance.now();
  const { meta } = dati, C = meta.carta, G = meta.griglia;
  const cols = C.cols, rows = C.rows, n = cols * rows;
  seme >>>= 0;
  opzioni.avanzamento?.('Fiumi e laghi', 0.3);
  const vera = Float32Array.from(dati.quota), mare = Uint8Array.from(dati.mare);
  const scavata = Float32Array.from(vera);
  const dren = drenaggio(cols, rows, scavata, mare, seme);
  const quota = Float32Array.from(vera);
  for (let i = 0; i < n; i++) if (dren.acque[i] === ACQUA.LAGO) quota[i] = Math.min(scavata[i], dren.livello[i]);
  // Letto dei corsi d'acqua mai in salita: seguendo il flusso dalle sorgenti alle foci (ordine topologico: ogni cella
  // dopo tutte quelle che le portano acqua), la cella a valle non sta più in alto di quella a monte. Corregge i metri
  // dove il modello di superficie ha alberi, case o una diga sul fondovalle.
  const R = dren.ricevente, entranti = new Int32Array(n), coda = new Int32Array(n);
  for (let i = 0; i < n; i++) if (R[i] >= 0) entranti[R[i]]++;
  let fine = 0;
  for (let i = 0; i < n; i++) if (!entranti[i]) coda[fine++] = i;
  for (let t = 0; t < fine; t++) {
    const i = coda[t], j = R[i];
    if (j < 0) continue;
    if (!mare[i] && dren.bacino[i] >= DRENAGGIO.fiume && dren.acque[i] !== ACQUA.LAGO && dren.acque[j] === ACQUA.TERRA
      && quota[j] > quota[i]) quota[j] = quota[i];
    if (--entranti[j] === 0) coda[fine++] = j;
  }
  opzioni.avanzamento?.('Clima e biomi', 0.7);
  const clima = climaEBiomi(seme, cols, rows, quota, mare, dren.acque, CLIMA_REALE[meta.nome]);
  const correzioni = correggiVarieta(seme, cols, rows, quota, mare, dren, clima);

  const contaBiomi = new Array(NOMI_BIOMI.length).fill(0), fasce = [0, 0, 0, 0];
  let terraB = 0, celleMare = 0, cima = 0;
  for (let i = 0; i < n; i++) {
    if (mare[i]) { celleMare++; continue; }
    if (dren.acque[i] === ACQUA.TERRA) { contaBiomi[clima.bioma[i]]++; terraB++; }
    if (dren.acque[i] === ACQUA.LAGO) continue;
    fasce[quota[i] < 200 ? 0 : quota[i] < 700 ? 1 : quota[i] < 1500 ? 2 : 3]++;
  }
  for (let i = 0; i < dati.griglia.length; i++) if (dati.griglia[i] > cima) cima = dati.griglia[i];
  const tf = fasce[0] + fasce[1] + fasce[2] + fasce[3] || 1;
  const terraKm2 = (n - celleMare) * (C.cella / 1000) ** 2;
  const carta = {
    seme, cols, rows, cella: C.cella,
    // Densità dei luoghi come nel mondo generato (deciso con l'utente): i conteggi di luoghi e siti scalano con la terra.
    densita: terraKm2 / TERRA_RIFERIMENTO,
    quota, mare, catena: new Float32Array(n), poggi: 0, carattere: { reale: meta.nome },
    acque: dren.acque, livelloAcqua: dren.livello, ricevente: dren.ricevente, bacino: dren.bacino,
    sogliaFiume: DRENAGGIO.fiume, sogliaTorrente: DRENAGGIO.torrente,
    temperaturaMare: clima.temperaturaMare, temperatura: clima.temperatura, umidita: clima.umidita, bioma: clima.bioma,
    // Niente gruppi montuosi né forcelle (costruzioni del generatore); i valichi li cerca luoghi.js tra le selle vere.
    massicci: [], asprezza: new Float32Array(n), valico: new Uint8Array(n),
    rilievoFine: { passo: G.passo, nx: G.nx, nz: G.nz, h: dati.griglia },
    reale: { nome: meta.nome, titolo: meta.titolo, fonte: meta.fonte, attribuzione: meta.attribuzione,
      centro: meta.centro, proiezione: meta.proiezione },
    statistiche: {
      frazioneMare: celleMare / n, cima: Math.round(cima), laghi: dren.laghi,
      biomi: Object.fromEntries(NOMI_BIOMI.map((nome, b) => [nome, contaBiomi[b] / (terraB || 1)])),
      copertura: clima.copertura, correzioni, valichi: 0, celleAspre: 0,
      fasce: { pianura: fasce[0] / tf, collina: fasce[1] / tf, pedemonte: fasce[2] / tf, montagna: fasce[3] / tf },
    },
    controllo: codiceControllo(quota),
  };
  carta.fiumi = dren.fiumi;
  carta.statistiche.ms = performance.now() - t0;
  return carta;
}
