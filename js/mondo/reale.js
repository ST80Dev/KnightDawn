// Knight Dawn — modalità reale: rilievo vero di una regione (docs/ESPLORAZIONE_3D.md, «Modalità reale»).
// Legge i file preparati da tools/dem/make_regione.py (assets/terrain/<regione>/) e ne fa una Carta: quote a celle
// di 1 km, mare, griglia fine a 62,5 m. Niente Three.js né DOM: gira nella pagina, nel Worker e in Node.
// generaCartaReale: la Carta completa con le fasi del generatore che vengono dopo il rilievo (drenaggio, clima, biomi,
// varietà della copertura); poi, come per il mondo generato, fiumi fini, luoghi, siti e strade (generatore.js,
// lavoratore.js).

import { drenaggio, climaEBiomi, correggiVarieta, DRENAGGIO, ACQUA, NOMI_BIOMI } from './carta.js';
import { codiceControllo, mulberry32, derivaSeme } from './rumore.js';

// Da cambiare quando cambiano i dati di una regione o il modo di farne la Carta: entra nella chiave della cache delle
// Carte (js/mondo/lavoratore.js), con VERSIONE_GENERATORE.
export const VERSIONE_REALE = 'reale-7';

export const REGIONI = {
  nordmarche: { cartella: 'assets/terrain/nordmarche/', luoghi: 'luoghi.json' },   // luoghi veri (Wikidata, make_regione.py --luoghi)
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
  const luoghi = R.luoghi ? JSON.parse(new TextDecoder().decode(await leggi(new URL(R.luoghi, radice)))) : null;
  return { meta, quota: decodificaCarta(bq, n), mare: new Uint8Array(bm), griglia: decodificaGriglia(grezza, G.nx, G.nz), luoghi };
}

// Terra del mondo generato (km²): 120×90 km con il 5–11 % di mare. I conteggi di luoghi e siti sono tarati su questa.
export const TERRA_RIFERIMENTO = 10000;

export const CLIMA_REALE = { nordmarche: { temperaturaMare: 14 } };

/** Laghi fini da regione.json (tools/dem/make_regione.py): distanza dalla riva in punti, livello, riquadro. */
function laghiFini(meta) {
  const L = meta.laghi;
  if (!L?.elenco?.length) return null;
  return L.elenco.map((l) => {
    const bin = atob(l.distanza), d = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) d[i] = bin.charCodeAt(i);
    return { x0: l.x0, z0: l.z0, nx: l.nx, nz: l.nz, passo: L.passo, livello: l.livello, area: l.area, d };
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
  const RF = { passo: G.passo, nx: G.nx, nz: G.nz, h: dati.griglia, laghi: laghiFini(meta) ?? [], sbarramenti: [] };
  const inventati = inventaLaghi(seme, cols, rows, C.cella, quota, mare, dren, RF);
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
    rilievoFine: RF,
    reale: { nome: meta.nome, titolo: meta.titolo, fonte: meta.fonte, attribuzione: meta.attribuzione,
      centro: meta.centro, proiezione: meta.proiezione, tessere: meta.tessere, luoghiVeri: dati.luoghi },
    statistiche: {
      frazioneMare: celleMare / n, cima: Math.round(cima), laghi: dren.laghi + inventati.length,
      laghiInventati: inventati,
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

// ─── Laghi inventati (deciso con l'utente: varietà fra una partita e l'altra) ───────────────────
// Il rilievo vero non ha conche chiuse (i fiumi le hanno svuotate) e il generatore non vi forma laghi. Con il seme si
// sbarrano alcune valli strette su fiumi medi, come una frana: uno sbarramento a cresta alzato nel rilievo fine
// (rilievoFine.sbarramenti, letto da quotaCarta in scena.js) e a monte un lago fine (maschera a 62,5 m, come i laghi
// veri) fino alla cresta; sulla Carta le celle per lo più allagate diventano lago (luoghi e biomi ne tengono conto).
export const LAGHI_INVENTATI = {
  numero: [2, 4],               // per partita
  bacino: [40, 600],            // km² drenati allo sbarramento: fiumi medi
  quota: [150, 950],            // m del fondovalle
  altezza: [18, 40],            // m dello sbarramento sopra il fondovalle
  area: [0.3, 6],               // km² del lago
  bordo: 6,                     // km dal bordo della Carta
  distanza: 14,                 // km tra due sbarramenti
  fianchi: 3000,                // m: entro tanto, ai due lati, i versanti devono superare la cresta
  spessore: 0.22,               // pendenza dei fianchi dello sbarramento lungo la valle (m per m)
  sopra: 2,                     // m di cresta sopra il lago
  tentativi: 80,
};

/** Quota dello sbarramento nel punto, o −∞ fuori. */
export function quotaSbarramento(s, x, z) {
  const dx = x - s.x, dz = z - s.z, lungo = dx * s.ux + dz * s.uz, trav = -dx * s.uz + dz * s.ux;
  if (trav < -s.sinistra || trav > s.destra) return -Infinity;
  return s.cresta - s.spessore * Math.abs(lungo);
}

function inventaLaghi(seme, cols, rows, cella, quota, mare, dren, R) {
  const K = LAGHI_INVENTATI, rng = mulberry32(derivaSeme(seme, 980)), n = cols * rows;
  const H = (x, z) => {                                   // rilievo fine con gli sbarramenti già fatti
    const c = Math.min(R.nx - 1, Math.max(0, Math.round(x / R.passo))), r = Math.min(R.nz - 1, Math.max(0, Math.round(z / R.passo)));
    let h = R.h[r * R.nx + c];
    for (const s of R.sbarramenti) { const q = quotaSbarramento(s, x, z); if (q > h) h = q; }
    return h;
  };
  const candidati = [];
  for (let r = K.bordo; r < rows - K.bordo; r++) for (let c = K.bordo; c < cols - K.bordo; c++) {
    const i = r * cols + c, j = dren.ricevente[i];
    if (j < 0 || mare[i] || dren.acque[i] !== ACQUA.TERRA || dren.bacino[i] < K.bacino[0] || dren.bacino[i] > K.bacino[1]) continue;
    if (quota[i] < K.quota[0] || quota[i] > K.quota[1]) continue;
    candidati.push(i);
  }
  const quanti = K.numero[0] + Math.floor(rng() * (K.numero[1] - K.numero[0] + 1));
  const fatti = [];
  for (let t = 0; t < K.tentativi && fatti.length < quanti && candidati.length; t++) {
    const i = candidati.splice(Math.floor(rng() * candidati.length), 1)[0];
    const c = i % cols, r = (i - c) / cols, j = dren.ricevente[i], cj = j % cols, rj = (j - cj) / cols;
    if (fatti.some((f) => Math.hypot(f.x / cella - c - 0.5, f.z / cella - r - 0.5) < K.distanza)) continue;
    // Punto dello sbarramento: il più basso del rilievo fine nella cella; direzione della valle verso la cella a valle.
    let x0 = 0, z0 = 0, fondo = Infinity;
    for (let z = r * cella; z <= (r + 1) * cella; z += R.passo) for (let x = c * cella; x <= (c + 1) * cella; x += R.passo) {
      const h = H(x, z); if (h < fondo) { fondo = h; x0 = x; z0 = z; }
    }
    let ux = cj - c, uz = rj - r;
    const l = Math.hypot(ux, uz); ux /= l; uz /= l;
    const altezza = K.altezza[0] + rng() * (K.altezza[1] - K.altezza[0]);
    const cresta = fondo + altezza + K.sopra, livello = fondo + altezza;
    // Fianchi: di traverso, da una parte e dall'altra, fin dove il versante supera la cresta (valle stretta).
    const lato = (verso) => {
      for (let d = R.passo; d <= K.fianchi; d += R.passo) if (H(x0 - uz * d * verso, z0 + ux * d * verso) > cresta + 3) return d + 2 * R.passo;
      return NaN;
    };
    const destra = lato(1), sinistra = lato(-1);
    if (!(destra > 0) || !(sinistra > 0)) continue;
    const sb = { x: x0, z: z0, ux, uz, cresta, spessore: K.spessore, destra, sinistra };
    // Lago: punti del rilievo fine a monte (dalla parte opposta alla valle) sotto il livello, collegati.
    R.sbarramenti.push(sb);
    const lago = riempi(R, H, x0 - ux * 4 * R.passo, z0 - uz * 4 * R.passo, livello, K.area[1] * 1.5);
    const area = lago ? lago.punti * R.passo * R.passo / 1e6 : 0;
    if (!lago || area < K.area[0] || area > K.area[1]) { R.sbarramenti.pop(); continue; }
    R.laghi.push({ x0: lago.x0, z0: lago.z0, nx: lago.nx, nz: lago.nz, passo: R.passo, livello, area: +area.toFixed(2), d: lago.d,
      inventato: true });
    // Sulla Carta: celle per lo più allagate.
    const conta = new Map();
    for (let q = 0; q < lago.nz; q++) for (let p = 0; p < lago.nx; p++) {
      if (!lago.d[q * lago.nx + p]) continue;
      const k = Math.floor((lago.z0 + q * R.passo) / cella) * cols + Math.floor((lago.x0 + p * R.passo) / cella);
      conta.set(k, (conta.get(k) ?? 0) + 1);
    }
    const pieni = (cella / R.passo) ** 2;
    for (const [k, v] of conta) if (k >= 0 && k < n && v / pieni > 0.4 && !mare[k]) { dren.acque[k] = ACQUA.LAGO; dren.livello[k] = livello; }
    fatti.push({ x: x0, z: z0, livello: Math.round(livello), altezza: Math.round(altezza), area: +area.toFixed(2) });
  }
  return fatti;
}

/**
 * Riempimento dal punto (x, z) dei punti della griglia sotto `livello`, collegati (8 vicini). null se esce dal bordo o
 * supera `massimo` km². Restituisce il riquadro con la distanza dalla riva in punti (0 = fuori), come i laghi veri.
 */
function riempi(R, H, x, z, livello, massimo) {
  const nx = R.nx, nz = R.nz, c0 = Math.round(x / R.passo), r0 = Math.round(z / R.passo);
  if (H(c0 * R.passo, r0 * R.passo) >= livello) return null;
  const limite = Math.ceil(massimo * 1e6 / (R.passo * R.passo));
  const visti = new Set([r0 * nx + c0]), coda = [r0 * nx + c0];
  let cMin = c0, cMax = c0, rMin = r0, rMax = r0;
  for (let t = 0; t < coda.length; t++) {
    const i = coda[t], c = i % nx, r = (i - c) / nx;
    if (c === 0 || r === 0 || c === nx - 1 || r === nz - 1 || coda.length > limite) return null;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const k = (r + dr) * nx + c + dc;
      if (visti.has(k)) continue;
      visti.add(k);
      if (H((c + dc) * R.passo, (r + dr) * R.passo) < livello) {
        coda.push(k);
        if (c + dc < cMin) cMin = c + dc; if (c + dc > cMax) cMax = c + dc; if (r + dr < rMin) rMin = r + dr; if (r + dr > rMax) rMax = r + dr;
      }
    }
  }
  const m = 2, x0 = cMin - m, z0 = rMin - m, w = cMax - cMin + 1 + 2 * m, h = rMax - rMin + 1 + 2 * m;
  const d = new Uint8Array(w * h);
  for (const i of coda) { const c = i % nx, r = (i - c) / nx; d[(r - z0) * w + c - x0] = 255; }
  // Distanza dalla riva in punti (4 passate di erosione bastano per il fondo; oltre, 255 → tetto di LAGHI_FINI).
  for (let passo = 1; passo < 255; passo++) {
    let cambiati = 0;
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      const k = r * w + c;
      if (d[k] !== 255) continue;
      const bordo = c === 0 || r === 0 || c === w - 1 || r === h - 1
        || d[k - 1] < passo || d[k + 1] < passo || d[k - w] < passo || d[k + w] < passo;
      if (bordo) { d[k] = passo; cambiati++; }
    }
    if (!cambiati) break;
  }
  return { x0: x0 * R.passo, z0: z0 * R.passo, nx: w, nz: h, d, punti: coda.length };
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
  })).then(() => undefined);
}
