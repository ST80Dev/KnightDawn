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
export const VERSIONE_REALE = 'reale-12';   // reale-12: Dolomiti con i laghi veri e senza i bacini artificiali

// Regioni della modalità reale: l'unico elenco (menu, indirizzo, salvataggi, clima, valichi). cartella e luoghi: i file di
// tools/dem/make_regione.py (luoghi veri da Wikidata, --luoghi); url: valore di ?mondo= che la apre senza menu (scorciatoia
// di sviluppo); clima: temperatura media annua al livello del mare (°C, carta.js climaEBiomi); valichi: quote (m) entro cui
// si cercano i valichi fra le selle vere (luoghi.js). Gli slot dei salvataggi stanno in js/save.js (AUTOSAVE_REALE).
export const REGIONI = {
  nordmarche: { cartella: 'assets/terrain/nordmarche/', luoghi: 'luoghi.json', url: 'reale',
    nome: 'Nord Marche e Romagna', riga: 'rilievo vero, 148×82 km fino ad Ancona; luoghi e nomi dal seme',
    clima: { temperaturaMare: 14 }, valichi: [0, 1500] },
  // Dolomiti (deciso con l'utente il 17/12/2026): neve perenne sopra 2100 m (i fondovalle senza, alcuni passi dentro),
  // valichi veri fino a 2500 m; le cime oltre 3000 m compresse sotto 3270 m (tools/dem/make_regione.py).
  dolomiti: { cartella: 'assets/terrain/dolomiti/', luoghi: 'luoghi.json', url: 'dolomiti',
    nome: 'Dolomiti', riga: 'rilievo vero, 150×91 km da Trento e dal Brenta a Sappada; luoghi e nomi dal seme',
    // umidita: in più sull'umidità della Carta (carta.js climaEBiomi), che misura la distanza dal mare: a 100 km dalla
    // costa le Dolomiti venivano secche (media 0,34, prato giallo sul 90 % dei punti); con +0,27 media 0,61, giallo 20 %.
    clima: { temperaturaMare: 14, neve: 2100, umidita: 0.27 }, valichi: [0, 2500],
    // m entro cui un luogo vero sale sul punto più alto (Marche: 350, LUOGHI_VERI.raggio): fra le pareti 350 m portavano
    // le rocche in cima alle rupi, fino a 450 m sopra il castello vero (Castel Wolkenstein a 2107 m invece di ~1600).
    raggioLuoghi: 200,
    credito: 'Dolomiti: TINITALY 1.1, Tarquini S. et al. (2023), INGV, doi 10.13127/tinitaly/1.1, CC BY 4.0' },
};

/** Regione dal valore di ?mondo= (la chiave dell'elenco o il suo `url`), o null. */
export function regioneDaUrl(valore) {
  if (!valore) return null;
  for (const [k, R] of Object.entries(REGIONI)) if (k === valore || R.url === valore) return k;
  return null;
}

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
  const luoghi = R.luoghi ? JSON.parse(new TextDecoder().decode(await leggi(new URL(R.luoghi, radice)))) : null;
  return { meta, quota: decodificaCarta(bq, n), mare: new Uint8Array(bm), griglia: decodificaGriglia(grezza, G.nx, G.nz), luoghi };
}

// Terra del mondo generato (km²): 120×90 km con il 5–11 % di mare. I conteggi di luoghi e siti sono tarati su questa.
export const TERRA_RIFERIMENTO = 10000;


/** Laghi fini da regione.json (tools/dem/make_regione.py): distanza dalla riva in punti, livello, riquadro. */
function laghiFini(meta) {
  const L = meta.laghi;
  if (!L?.elenco?.length) return null;
  return L.elenco.map((l) => {
    const bin = atob(l.distanza), d = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) d[i] = bin.charCodeAt(i);
    // Laghi veri (dal 19/12/2026): passo e nome propri (tools/dem/make_regione.py, LAGHI_VERI); i laghetti delle conche
    // hanno il passo dell'elenco e niente nome.
    const lago = { x0: l.x0, z0: l.z0, nx: l.nx, nz: l.nz, passo: l.passo ?? L.passo, livello: l.livello, area: l.area, d };
    if (l.nome) { lago.nome = l.nome; lago.cx = l.cx; lago.cz = l.cz; }
    return lago;
  });
}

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
  const RF = { passo: G.passo, nx: G.nx, nz: G.nz, h: dati.griglia, laghi: laghiFini(meta) ?? [] };
  laghettiSullaCarta(cols, rows, C.cella, mare, dren, RF.laghi);
  opzioni.avanzamento?.('Clima e biomi', 0.7);
  const clima = climaEBiomi(seme, cols, rows, quota, mare, dren.acque, REGIONI[meta.nome]?.clima);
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
    rilievoFine: RF,
    reale: { nome: meta.nome, titolo: meta.titolo, fonte: meta.fonte, attribuzione: meta.attribuzione,
      centro: meta.centro, proiezione: meta.proiezione, tessere: meta.tessere, luoghiVeri: dati.luoghi,
      valichi: REGIONI[meta.nome]?.valichi, neve: REGIONI[meta.nome]?.clima?.neve, raggioLuoghi: REGIONI[meta.nome]?.raggioLuoghi },
    statistiche: {
      frazioneMare: celleMare / n, cima: Math.round(cima), laghi: dren.laghi + RF.laghi.length,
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

// ─── Laghetti nelle conche (deciso con l'utente, 30/11/2026) ─────────────────────────────────────
// Niente laghi veri né inventati dietro sbarramenti (l'acqua restava sospesa sopra la valle scavata dai fiumi): solo i
// laghetti delle conche chiuse del rilievo fine, lontane dai fiumi (tools/dem/make_regione.py, CONCHE; regione.json,
// laghi). Il bordo è dove la conca trabocca, quindi l'acqua non resta mai sospesa. Sulla Carta le celle per lo più
// allagate sono lago (luoghi e biomi ne tengono conto).
function laghettiSullaCarta(cols, rows, cella, mare, dren, laghi) {
  const n = cols * rows, conta = new Map();
  for (const l of laghi) {
    conta.clear();
    for (let q = 0; q < l.nz; q++) for (let p = 0; p < l.nx; p++) {
      if (!l.d[q * l.nx + p]) continue;
      const k = Math.floor((l.z0 + q * l.passo) / cella) * cols + Math.floor((l.x0 + p * l.passo) / cella);
      conta.set(k, (conta.get(k) ?? 0) + 1);
    }
    const pieni = (cella / l.passo) ** 2;
    for (const [k, v] of conta) if (k >= 0 && k < n && v / pieni > 0.4 && !mare[k]) { dren.acque[k] = ACQUA.LAGO; dren.livello[k] = l.livello; }
  }
}

// ─── Tessere del dettaglio delle Scene (passo c) ─────────────────────────
// 31,25 m in tessere da 8 km (tools/dem/make_regione.py), scaricate solo attorno al cavaliere e tenute in memoria con
// la Carta (`carta.rilievoFine.tessere`: mai nel Worker né nella cache delle Carte). Si leggono da quotaCarta
// (js/mondo/scena.js): dove una tessera manca vale la griglia da 62,5 m. Prima di costruire un blocco si aspettano
// le tessere attorno (attesaTessere), così tutto ciò che legge la quota lì vede gli stessi dati.

/** Stato delle tessere della Carta (creato la prima volta). */
function statoTessere(carta) {
  const R = carta.rilievoFine, M = carta.reale?.tessere;
  if (!R || !M) return null;
  if (!R.tessere) {
    const griglie = new Array(M.colonne * M.righe).fill(null);   // null: di solo mare (non c'è il file)
    const presenti = new Map();
    for (const [c, r, nx, nz] of M.presenti) { griglie[r * M.colonne + c] = undefined; presenti.set(r * M.colonne + c, { c, r, nx, nz }); }
    const nX = Math.round(R.passo * (R.nx - 1) / M.passo) + 1, nZ = Math.round(R.passo * (R.nz - 1) / M.passo) + 1;   // punti su tutta la Carta
    R.tessere = { passo: M.passo, k: M.punti - 1, colonne: M.colonne, righe: M.righe, nX, nZ, griglie, nx: new Int32Array(griglie.length),
      presenti, inCorso: new Map() };
  }
  return R.tessere;
}

/** Indici delle tessere che toccano il quadrato di lato 2·raggio attorno a (x, z) (m del mondo). */
function tessereAttorno(T, x, z, raggio) {
  const L = T.k * T.passo, out = [];
  const c0 = Math.max(0, Math.floor((x - raggio) / L)), c1 = Math.min(T.colonne - 1, Math.floor((x + raggio) / L));
  const r0 = Math.max(0, Math.floor((z - raggio) / L)), r1 = Math.min(T.righe - 1, Math.floor((z + raggio) / L));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push(r * T.colonne + c);
  return out;
}

/**
 * Promessa che si risolve quando le tessere attorno a (x, z) sono in memoria; null se lo sono già (o la Carta non è
 * reale). Un errore di rete non blocca: la tessera resta assente e lì vale la griglia da 62,5 m.
 */
export function attesaTessere(carta, x, z, raggio = 2500, opzioni = {}) {
  const T = statoTessere(carta);
  if (!T) return null;
  const mancanti = tessereAttorno(T, x, z, raggio).filter((i) => T.griglie[i] === undefined);
  if (!mancanti.length) return null;
  const radice = new URL(REGIONI[carta.reale.nome].cartella + carta.reale.tessere.cartella,
    opzioni.base ?? new URL('../../', import.meta.url));
  const leggi = opzioni.leggi ?? (async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url.pathname}: ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  });
  return Promise.all(mancanti.map((i) => {
    if (!T.inCorso.has(i)) {
      const { c, r, nx, nz } = T.presenti.get(i);
      T.inCorso.set(i, leggi(new URL(`${c}_${r}.bin.gz`, radice))
        .then(async (b) => { T.griglie[i] = decodificaGriglia(eGzip(b) ? await gunzip(b) : b, nx, nz); T.nx[i] = nx; })
        .catch((err) => { console.warn('[reale] tessera non caricata, resta la griglia:', err.message); T.griglie[i] = null; })
        .finally(() => T.inCorso.delete(i)));
    }
    return T.inCorso.get(i);
  })).then(() => { liberaLontane(T, x, z); });
}

// Tessere tenute in memoria al più (Dolomiti a 15,625 m: ~1 MB l'una; senza tetto un lungo viaggio le accumulava tutte).
// Oltre il tetto si liberano le più lontane dal punto chiesto: tornano a scaricarsi se servono (cache del browser).
export const TESSERE_MAX = 48;   // 25 servono all'orizzonte fine fino a 12,5 km (js/3d/orizzonte.js), il resto per viaggiare
function liberaLontane(T, x, z) {
  const L = T.k * T.passo, caricate = [];
  for (let i = 0; i < T.griglie.length; i++) if (T.griglie[i]) caricate.push(i);
  if (caricate.length <= TESSERE_MAX) return;
  const d = (i) => Math.hypot((i % T.colonne + 0.5) * L - x, (Math.floor(i / T.colonne) + 0.5) * L - z);
  caricate.sort((a, b) => d(a) - d(b));
  for (const i of caricate.slice(TESSERE_MAX)) T.griglie[i] = undefined;
}
