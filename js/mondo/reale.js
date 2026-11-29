// Knight Dawn — modalità reale: rilievo vero di una regione (docs/ESPLORAZIONE_3D.md, «Modalità reale»).
// Legge i file preparati da tools/dem/make_regione.py (assets/terrain/<regione>/) e ne fa una Carta: quote a celle
// di 1 km, mare, griglia fine a 62,5 m. Niente Three.js né DOM: gira nella pagina, nel Worker e in Node.
// Passo (a): solo il rilievo. Fiumi, clima, biomi e luoghi arrivano con il passo (b), dalle fasi del generatore.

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

/**
 * Carta del solo rilievo (passo a), per la vista della Carta: stessi campi di base della Carta generata
 * (cols, rows, cella, quota, mare, griglia) più `reale` con i metadati. Le verifiche del generatore non si fanno.
 */
export function cartaDelRilievo(dati) {
  const { meta, quota, mare, griglia } = dati;
  const C = meta.carta, G = meta.griglia, n = C.cols * C.rows;
  const fasce = { pianura: 0, collina: 0, pedemonte: 0, montagna: 0 };
  let terra = 0, cima = -Infinity;
  for (let i = 0; i < n; i++) {
    if (mare[i]) continue;
    terra++;
    const q = quota[i];
    fasce[q < 200 ? 'pianura' : q < 700 ? 'collina' : q < 1500 ? 'pedemonte' : 'montagna']++;
  }
  for (const k in fasce) fasce[k] /= terra || 1;
  const acqua = new Float32Array(G.nx * G.nz).fill(NaN);   // fiumi e laghi: passo (b)
  for (let i = 0; i < griglia.length; i++) if (griglia[i] > cima) cima = griglia[i];
  return {
    seme: 0, cols: C.cols, rows: C.rows, cella: C.cella, quota, mare,
    catena: new Float32Array(n), poggi: 0,
    griglia: { passo: G.passo, nx: G.nx, nz: G.nz, h: griglia, acqua },
    statistiche: { fasce, cima: Math.round(cima) },
    // Verifiche del generatore: non si applicano al solo rilievo (false: la vista non le ricalcola).
    verifiche: { fiumi: false, panorami: false, varieta: false },
    reale: { nome: meta.nome, titolo: meta.titolo, fonte: meta.fonte, attribuzione: meta.attribuzione,
      centro: meta.centro, proiezione: meta.proiezione },
  };
}
