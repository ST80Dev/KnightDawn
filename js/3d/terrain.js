// Knight Dawn — terreno 3D (milestone M1)
// Carica la heightmap reale (assets/terrain/<nome>.bin + .json) oppure, se manca, genera un
// terreno collinare procedurale con la stessa griglia. Costruisce una mesh low-poly a facce
// piatte, colorata per faccia in base ad altitudine e pendenza, ed espone le query di quota.
//
// Coordinate: 1 unità = 1 m, Y in alto = quota reale s.l.m., origine al centro dell'area.
// Colonna 0 = ovest (x = -size/2), riga 0 = nord (z = -size/2): il nord è verso -Z.
//
// Ogni cella è divisa in due triangoli lungo la diagonale NE–SO. getHeight() interpola sul
// triangolo effettivamente disegnato (non in bilineare), così ciò che sta sul terreno
// combacia esattamente con la superficie visibile.
//
// Mondo generato (M6, passo 7): colori per vertice dal bioma delle celle della Carta (sfumati, bordi
// irregolari), dalla pendenza e dal limite delle nevi della stagione; normali lisce. Niente più chiazze a
// triangoli: la stessa funzione colora il blocco e l'orizzonte (coloreMondo). Tavullia resta com'era.

import * as THREE from 'three';
import { BIOMA, CLIMA } from '../mondo/carta.js';
import { smoothstep, completa } from '../mondo/rumore.js';
import { COPERTURA, coperturaMondo, nuovaCopertura, campagnaMondo, PARCELLE, PERM_CAMPI, CASE_CAMPAGNA, LATO_FONDI } from '../mondo/vegetazione.js';
import { quotaMaglia, perimetroCella } from '../mondo/scena.js';

const PAL = (typeof PALETTE !== 'undefined') ? PALETTE : {};

// Colori del terreno (adattati alla luce 3D, ispirati alla PALETTE di config.js)
const COL = {
  fondovalle: new THREE.Color('#76a043'),          // campi di fondovalle, più verdi
  prato:      new THREE.Color(PAL.verdePrato || '#9ec060').lerp(new THREE.Color(PAL.pianuraSud || '#d4bc84'), 0.3).multiplyScalar(0.87),
  pratoAlto:  new THREE.Color('#ab9c55'),          // crinali, stoppie e grano: più ocra
  bosco:      new THREE.Color('#3f6428'),
  roccia:     new THREE.Color(PAL.grigioPietra || '#8a7a5a').lerp(new THREE.Color('#b0a080'), 0.3),
  bordo:      new THREE.Color(PAL.inkLeggero || '#7a5a2a'),
};

// Soglie di pendenza (gradi) per il passaggio prato → bosco → roccia
const PENDENZA_BOSCO = [13, 24];
const PENDENZA_ROCCIA = [30, 40];
// Terra nuda e sassosa sui pendii del prato (materialeSuolo): da `da`° a chiazze, piena da `a`°; colori lineari della terra
// (scura, chiara) e dei sassi. Prima 16–30, poi 20–40: i pendii ripidi sotto i 2000 m sembravano tutti di pietra (utente,
// 18 e 19/12/2026).
const PENDII_NUDI = { da: 26, a: 46, terra: [['0.160', '0.120', '0.085'], ['0.260', '0.210', '0.150']], sassi: ['0.360', '0.340', '0.300'] };
const VARIAZIONE_FACCIA = 0.05;   // ± luminosità casuale per faccia (look low-poly)
const RIGHE_PEZZO = 8;            // righe di vertici per pezzo di createTerrainAPezzi (M7, passo 9)
const PROFONDITA_BORDO = 25;      // m sotto la quota minima a cui scendono i lati del blocco

// Griglia del fallback (uguale a quella prevista per i dati reali)
const FALLBACK_META = {
  name: 'procedurale', cols: 257, rows: 257, cellSize: 2000 / 256, sizeMeters: 2000,
  source: 'procedurale (dati reali non trovati)',
};

// ─── Caricamento ────────────────────────────────────────────────────────

/**
 * Carica il terreno e restituisce l'oggetto Terrain (vedi createTerrain).
 * Se i file mancano o non sono validi usa il terreno procedurale (isFallback = true).
 */
export async function loadTerrain(name = 'tavullia', basePath = 'assets/terrain/') {
  try {
    const [metaRes, binRes] = await Promise.all([
      fetch(`${basePath}${name}.json`),
      fetch(`${basePath}${name}.bin`),
    ]);
    if (!metaRes.ok || !binRes.ok) throw new Error(`HTTP ${metaRes.status}/${binRes.status}`);
    const meta = await metaRes.json();
    const buf = await binRes.arrayBuffer();
    const n = meta.cols * meta.rows;
    if (buf.byteLength !== n * 2) throw new Error(`dimensione .bin errata: ${buf.byteLength} byte, attesi ${n * 2}`);

    const view = new DataView(buf);
    const heights = new Float32Array(n);
    for (let i = 0; i < n; i++) heights[i] = view.getUint16(i * 2, true) / 10;   // decimetri → metri
    return createTerrain(meta, heights, false);
  } catch (err) {
    console.warn(`[terreno] heightmap "${name}" non disponibile (${err.message}): uso il terreno procedurale.`);
    const meta = { ...FALLBACK_META };
    return createTerrain(meta, proceduralHeights(meta), true);
  }
}

// ─── Terreno ────────────────────────────────────────────────────────────

/**
 * Costruisce il terreno da una griglia di quote in memoria (riga per riga da nord, metri), con gli
 * stessi metadati del formato su file (cols, rows, cellSize, …): così lo usano sia la heightmap reale
 * sia il generatore del mondo (js/mondo/scena.js).
 * @returns {{
 *   mesh: THREE.Group, meta: object, isFallback: boolean,
 *   size: number, half: number, minElev: number, maxElev: number,
 *   getHeight: (x:number, z:number) => number,
 *   getSlope:  (x:number, z:number) => number,
 *   contains:  (x:number, z:number) => boolean,
 * }}
 */
export function createTerrain(meta, heights, isFallback = false, colore = null) {
  return completa(createTerrainAPezzi(meta, heights, isFallback, colore));
}

/** Come createTerrain, a pezzi (M7, passo 9): generatore con yield ogni poche righe di vertici; stesso risultato. */
export function* createTerrainAPezzi(meta, heights, isFallback = false, colore = null) {
  const { cols, rows } = meta;
  const cell = meta.cellSize;
  const size = cell * (cols - 1);
  const half = size / 2;

  let minElev = Infinity, maxElev = -Infinity;
  for (const h of heights) { if (h < minElev) minElev = h; if (h > maxElev) maxElev = h; }
  meta.minElev = minElev;
  meta.maxElev = maxElev;

  const H = (c, r) => heights[r * cols + c];

  // Trova cella e coordinate locali (u verso est, v verso sud), con clamp ai bordi.
  function locate(x, z) {
    let fx = (x + half) / cell, fz = (z + half) / cell;
    fx = Math.min(Math.max(fx, 0), cols - 1);
    fz = Math.min(Math.max(fz, 0), rows - 1);
    const c = Math.min(Math.floor(fx), cols - 2);
    const r = Math.min(Math.floor(fz), rows - 2);
    return { c, r, u: fx - c, v: fz - r };
  }

  // Celle fini lungo le strade sui pendii (meta.fine, js/mondo/scena.js MAGLIA_FINE): quota e pendenza sulla maglia
  // disegnata, celle fini e ventagli compresi.
  const maglia = meta.fine ? { heights, n: cols, cell, half, fine: meta.fine } : null;

  /** Quota del terreno (m) nel punto (x, z), interpolata sul triangolo disegnato. */
  function getHeight(x, z) {
    if (maglia) return quotaMaglia(maglia, x, z);
    const { c, r, u, v } = locate(x, z);
    const a = H(c, r), b = H(c + 1, r), d = H(c, r + 1), e = H(c + 1, r + 1);
    if (u + v <= 1) return a + (b - a) * u + (d - a) * v;            // triangolo NO: a, d, b
    return e + (d - e) * (1 - u) + (b - e) * (1 - v);                // triangolo SE: b, d, e
  }

  /** Pendenza del terreno (gradi, 0 = piano) nel punto (x, z). */
  function getSlope(x, z) {
    if (maglia) {
      const { c, r } = locate(x, z), m = cols - 1;
      if (meta.fine.mappa[r * m + c] >= 0 || (c > 0 && meta.fine.mappa[r * m + c - 1] >= 0) || (c < m - 1 && meta.fine.mappa[r * m + c + 1] >= 0)
        || (r > 0 && meta.fine.mappa[(r - 1) * m + c] >= 0) || (r < m - 1 && meta.fine.mappa[(r + 1) * m + c] >= 0)) {
        const e = 0.25;
        const gx = (getHeight(x + e, z) - getHeight(x - e, z)) / (2 * e), gz = (getHeight(x, z + e) - getHeight(x, z - e)) / (2 * e);
        return Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
      }
    }
    const { c, r, u, v } = locate(x, z);
    const a = H(c, r), b = H(c + 1, r), d = H(c, r + 1), e = H(c + 1, r + 1);
    const gx = (u + v <= 1) ? (b - a) / cell : (e - d) / cell;
    const gz = (u + v <= 1) ? (d - a) / cell : (e - b) / cell;
    return Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
  }

  /** true se (x, z) è dentro l'area del terreno. */
  function contains(x, z) {
    return x >= -half && x <= half && z >= -half && z <= half;
  }

  const mesh = new THREE.Group();
  mesh.name = 'terreno';
  const superficie = colore
    ? yield* buildSurfaceMondo(heights, cols, rows, cell, half, colore, meta.centroMondo, maglia)
    : buildSurface(heights, cols, rows, cell, half, minElev, maxElev);
  mesh.add(superficie);
  mesh.add(buildSkirt(heights, cols, rows, cell, half, minElev - PROFONDITA_BORDO));

  // Attributi per vertice fatti da altri sulla griglia grossa (suolo e campi della vegetazione): estesi ai vertici delle
  // celle fini, interpolati dalla cella grossa che li contiene.
  const extra = superficie.userData.extra;
  function estendiVertici(arr, k) {
    if (!extra) return arr;
    const n0 = cols * rows, out = new Float32Array((n0 + extra.c.length) * k);
    out.set(arr.subarray(0, n0 * k));
    for (let j = 0; j < extra.c.length; j++) {
      const i = extra.r[j] * cols + extra.c[j], u = extra.u[j], v = extra.v[j];
      for (let q = 0; q < k; q++) {
        out[(n0 + j) * k + q] = (arr[i * k + q] * (1 - u) + arr[(i + 1) * k + q] * u) * (1 - v)
          + (arr[(i + cols) * k + q] * (1 - u) + arr[(i + cols + 1) * k + q] * u) * v;
      }
    }
    return out;
  }

  return { mesh, meta, heights, isFallback, size, half, minElev, maxElev, getHeight, getSlope, contains, estendiVertici };
}

// ─── Colori del mondo generato (passo 7) ────────────────────────────────

// Colori dei biomi nelle Scene (tarati sulla luce 3D; più tenui della Carta).
const COLORI_SCENA = [];
COLORI_SCENA[BIOMA.ACQUA] = new THREE.Color('#7d8a55');          // rive e fondali bassi (sotto l'acqua)
COLORI_SCENA[BIOMA.PIANURA] = new THREE.Color('#8fae55');
COLORI_SCENA[BIOMA.PIANURA_N] = new THREE.Color('#9a9566');      // steppa, prati radi del nord
COLORI_SCENA[BIOMA.PIANURA_S] = new THREE.Color('#b5a868');      // prati secchi del sud
COLORI_SCENA[BIOMA.COLLINA] = new THREE.Color('#9aa65a');
COLORI_SCENA[BIOMA.FORESTA] = new THREE.Color('#41652c');
COLORI_SCENA[BIOMA.MONTAGNA] = new THREE.Color('#87975a');       // pascoli d'alta quota
COLORI_SCENA[BIOMA.ROCCIA] = new THREE.Color('#8e8678');
COLORI_SCENA[BIOMA.NEVE] = new THREE.Color('#dde3ea');
COLORI_SCENA[BIOMA.GHIACCIO] = new THREE.Color('#c3d3df');
COLORI_SCENA[BIOMA.SABBIA] = new THREE.Color('#d6bf8a');
COLORI_SCENA[BIOMA.PALUDE] = new THREE.Color('#5f7048');
COLORI_SCENA[BIOMA.FIUME] = COLORI_SCENA[BIOMA.PIANURA];
const COLORE_ROCCIA = new THREE.Color('#8f877a');
const COLORE_ROCCIA_SCURA = new THREE.Color('#6c665e');
const COLORE_GHIAIONE = new THREE.Color('#9d978b');
// Neve (docs/GRAFICA_3D.md): un bianco freddo che al sole pieno NON satura. Con '#f1f3f6' ogni faccia rivolta al sole
// usciva a 255 (misurato): salita e discesa avevano lo stesso colore, e la luce calda la rendeva color crema.
// Nel materiale per pixel (materialeSuolo) la neve vira all'azzurro-grigio delle ombre sui versanti (pendenza della
// normale del pixel) e, vicino alla camera, cumuli e onde del vento inclinano la normale: il rilievo si legge
// anche vicino al cavaliere, dove la griglia da 7,8 m è liscia. Solo luce: geometria e getHeight non cambiano.
const COLORE_NEVE = new THREE.Color('#dde3ea');
const COLORE_NEVE_VERSANTE = new THREE.Color('#9fadc2');
const NEVE_VERSANTE = [2, 24, 0.85];       // gradi di pendenza (inizio, pieno) e quanto vira al massimo
const DETTAGLIO_NEVE = [1.4, 50, 150];     // forza; pieno fino a (m dalla camera); spento a (m)
const COLORE_RADURA = new THREE.Color('#7f9f4c');
const COLORE_ALPEGGIO = new THREE.Color('#8a985c');
const COLORE_PAGLIA = new THREE.Color('#c2a85c');     // prati secchi (giallo paglia)

// Parametri del colore: sono quelli della copertura (js/mondo/vegetazione.js), condivisi con la vegetazione.
export const COLORI_MONDO = COPERTURA;

/**
 * Colore del terreno del mondo generato in un punto del mondo (x, z in metri, quota h, pendenza in gradi).
 * La copertura (bosco, radure, roccia, neve…) viene da coperturaMondo, la stessa da cui la vegetazione decide dove
 * stanno alberi, cespugli e rocce: alberi e colore dicono la stessa cosa.
 * @param {object} carta  @param {number} stagione  indice del calendario (0 primavera … 3 inverno)
 * @returns {(out: THREE.Color, x: number, z: number, h: number, pendenza: number) => THREE.Color}
 */
export function coloreMondo(carta, stagione = 0) {
  const K = COLORI_MONDO;
  const copertura = coperturaMondo(carta, stagione), cp = nuovaCopertura();
  const campagna = campagnaMondo(carta);
  const c = new THREE.Color();
  // `strati` (facoltativo): per il materiale a colore per pixel (materialeSuolo) scrive il colore prima di roccia e
  // neve (base, già con la variazione di luminosità), i pesi di roccia e neve, la variazione e il tono della roccia.
  // `scala`: metri per campione (anelli lontani, Carta): oltre COPERTURA.mosaico.medio il mosaico è medio.
  return (out, x, z, h, pendenza, strati = null, scala = 0) => {
    copertura(cp, x, z, h, pendenza, scala);
    out.setRGB(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      // Il bioma foresta dà il prato delle radure: il verde cupo del bosco lo mettono le macchie del mosaico.
      const col = cp.bi[k] === BIOMA.FORESTA ? COLORE_RADURA : COLORI_SCENA[cp.bi[k]] || COLORI_SCENA[BIOMA.PIANURA], w = cp.w[k];
      out.r += col.r * w; out.g += col.g * w; out.b += col.b * w;
    }
    // Palude: dove la dice pesoPalude (con le paludi fini la cella della Carta vale come pianura: niente bordi dritti).
    if (carta.paludi?.length && cp.palude > 0) out.lerp(COLORI_SCENA[BIOMA.PALUDE], cp.palude);
    const { bosco, neveFissa, selva } = cp;
    // Sopra il limite degli alberi il bosco della Carta lascia il posto agli alpeggi.
    if (bosco > 0 && cp.T < CLIMA.bosco + 1) out.lerp(COLORE_ALPEGGIO, bosco * cp.alpeggio);
    // Prati secchi (paglia) dove il suolo è asciutto; toni ampi più verdi altrove.
    if (cp.giallo > 0) out.lerp(COLORE_PAGLIA, cp.giallo * K.prati.quanto * (1 - neveFissa));
    if (cp.tono > 0) out.lerp(COLORE_RADURA, cp.tono * (1 - cp.giallo) * 0.6);
    // Macchie di bosco del mosaico; nella campagna attorno a rocche e borghi il bosco è disboscato (vegetazione.js).
    if (selva > 0) {
      const coltivato = campagna(x, z);
      out.lerp(COLORI_SCENA[BIOMA.FORESTA], selva * (1 - cp.alpeggio) * (1 - 0.85 * coltivato));
    }
    // Macchia più scura sui pendii: il rilievo si legge anche da lontano.
    out.lerp(COLORI_SCENA[BIOMA.FORESTA], K.macchia[2] * (1 - selva) * (1 - neveFissa) * cp.macchia);
    // Roccia, affioramenti e ghiaioni.
    if (cp.ghiaia > 0) out.lerp(COLORE_GHIAIONE, cp.ghiaia);
    if (strati) {
      strati.base.copy(out).multiplyScalar(cp.variazione);
      strati.roccia = cp.roccia; strati.neve = cp.neve; strati.variazione = cp.variazione; strati.tono = cp.tonoRoccia;
    }
    if (cp.roccia > 0) {
      c.copy(COLORE_ROCCIA).lerp(COLORE_ROCCIA_SCURA, cp.tonoRoccia);
      out.lerp(c, cp.roccia);
    }
    // Variazione lenta di luminosità (niente distese piatte, niente chiazze a triangoli).
    out.multiplyScalar(cp.variazione);
    // Neve: sopra il limite della stagione, non sui pendii più ripidi; sempre sulla neve perenne.
    if (cp.neve > 0) out.lerp(COLORE_NEVE, cp.neve);
    return out;
  };
}

// ─── Colore per pixel del mondo generato ────────────────────────────────
//
// Richiesto dall'utente: «i colori si sfumano nei bordi», «più vicino più definito, più lontano meno». Il colore
// per vertice (7,8 m nel blocco, 62,5–2000 m negli anelli) sfumava ogni passaggio su un triangolo intero. Ora i
// vertici portano gli strati di coloreMondo (base, roccia, neve) e il fragment shader decide pixel per pixel:
// - roccia e neve con una soglia sul peso interpolato più un rumore del mondo a più scale: bordi netti e
//   frastagliati; la soglia si allarga con fwidth (anti-alias), quindi lontano il bordo torna morbido da solo;
// - dettaglio del prato e venature della roccia: rumori da 2 m a 128 m che si spengono quando la loro
//   lunghezza d'onda scende sotto ~3 pixel (vicino definito, lontano liscio, niente sfarfallio).
// Il rumore è in coordinate del mondo e periodico su 8192 m (scale potenze di 2): blocchi diversi danno lo
// stesso disegno nello stesso punto. La copertura (coperturaMondo) resta l'unica fonte: la vegetazione la legge
// uguale; la roccia dipinta piena è dove il peso di roccia supera ~0,5 (± il rumore).
/**
 * Colore della terra battuta nel punto (x, z, quota h), dal clima del luogo [deciso con l'utente, novembre 2026: polvere
 * nel secco, più scura fino al fango nell'umido, fango chiaro al freddo come neve sciolta su terra; nessuna stagione,
 * «i biomi le rappresentano già»]. Temperatura e umidità vengono da `coperturaMondo`, interpolate: il colore cambia con
 * continuità, senza stacchi tra una cella e l'altra della Carta.
 */
export const STRADA_CLIMA = {
  polvereCalda: '#cdb98f', polvere: '#bba376', umida: '#8a7250', fango: '#9d9179',
  caldo: [12, 25], umidita: [0.32, 0.68], freddo: [8, -2], quantoFango: 0.6,
  // Leggibilità (richiesta dell'utente: «vorrei notarle da lontano», steppa secca dove la strada spariva): dove la
  // terra battuta differisce dal prato sotto di lei meno di `minimo` (ΔE, Lab) la luminanza si allontana da quella del
  // prato, dalla parte in cui già sta, a passi, finché la differenza arriva a `minimo`: al più ×`scurisci` o ×`schiarisci`. Misurato: nella sabbia la strada era già più scura (67 % del prato), quindi
  // schiarirla l'avrebbe nascosta di più. Le strade già leggibili (bosco, pianura: ΔE ~30) non cambiano.
  leggibile: { minimo: 20, scurisci: 0.5, schiarisci: 1.4, vicino: 4 },
};
const _lab = (c, o) => {
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f((0.4124 * c.r + 0.3576 * c.g + 0.1805 * c.b) / 0.9505), fy = f(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
  const fz = f((0.0193 * c.r + 0.1192 * c.g + 0.9505 * c.b) / 1.089);
  o[0] = 116 * fy - 16; o[1] = 500 * (fx - fy); o[2] = 200 * (fy - fz);
  return o;
};
const _prova = new THREE.Color();
const _luminanza = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/** Colore della terra battuta (x, z, h) → out: dal clima, poi staccato dal prato dove si confonderebbe (`leggibile`). */
export function coloreStrada(carta, stagione = 0) {
  const K = STRADA_CLIMA, L = K.leggibile;
  const copertura = coperturaMondo(carta), cp = nuovaCopertura();
  const calda = new THREE.Color(K.polvereCalda), asciutta = new THREE.Color(K.polvere);
  const umida = new THREE.Color(K.umida), fango = new THREE.Color(K.fango);
  const secca = new THREE.Color(), prato = new THREE.Color(), prato0 = coloreMondo(carta, stagione);
  const la = [0, 0, 0], lb = [0, 0, 0];
  // Un fattore per sezione della strada: i 5 vertici di una sezione stanno entro pochi metri (`vicino`).
  let ux = Infinity, uz = Infinity, fattore = 1;
  return (out, x, z, h) => {
    copertura(cp, x, z, h, 0);
    secca.copy(asciutta).lerp(calda, smoothstep(K.caldo[0], K.caldo[1], cp.T));
    out.copy(secca).lerp(umida, smoothstep(K.umidita[0], K.umidita[1], cp.umidita));
    const gelo = smoothstep(K.freddo[0], K.freddo[1], cp.T);
    if (gelo > 0) out.lerp(fango, gelo * K.quantoFango);
    if (Math.abs(x - ux) > L.vicino || Math.abs(z - uz) > L.vicino) {
      ux = x; uz = z; fattore = 1;
      prato0(prato, x, z, h, 0);
      _lab(out, la); _lab(prato, lb);
      if (Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]) < L.minimo) {
        // A passi, dalla parte in cui la strada già sta, finché la differenza arriva a `minimo` o al limite.
        const scura = _luminanza(out) <= _luminanza(prato), passo = scura ? 0.92 : 1.06, limite = scura ? L.scurisci : L.schiarisci;
        _prova.copy(out);
        while (scura ? fattore * passo >= limite : fattore * passo <= limite) {
          fattore *= passo;
          _lab(_prova.copy(out).multiplyScalar(fattore), la);
          if (Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]) >= L.minimo) break;
        }
      }
    }
    if (fattore !== 1) out.multiplyScalar(fattore);
    return out;
  };
}

// Pareti nette (passo 3 della landa): fra questi coseni della pendenza della faccia (≈ 50° e 40°) la luce passa dalla
// normale per vertice a quella della faccia.
const PARETI = { coseno: [0.643, 0.766] };
// Pareti lisce (segnalato dall'utente nelle gole: «triangoli alternati chiaro/scuro, colonne verticali a fette»). Dentro
// la parete (normale per vertice oltre ~30–40°: `dentro`, coseni) la luce resta quella per vertice, liscia; la luce della
// faccia vale solo all'orlo, dove la parete stacca dal ripiano. Normali per vertice sul ripido da ±2 celle (`larga`,
// tangenti della pendenza fine fra cui si passa da ±1 a ±2 celle). Roccia a strati con la quota: spessori `strati` m
// (due rumori), piegati di ±`piega` m dal rumore largo, contrasto `contrasto`; solo dove la normale scende sotto `dove`.
const PARETI_LISCE = { dentro: [0.766, 0.866], larga: [0.84, 1.43], strati: [2.5, 9], piega: 6, contrasto: 0.32, dove: [0.82, 0.6] };
// Le stesse bande sulle pareti dell'orizzonte vicino della modalità reale (define PARETI_LONTANE, js/3d/orizzonte.js;
// richiesta dell'utente, 18/12/2026: la Tofana a 5 km era uniforme accanto all'Averau a strati). Bande più spesse (i grandi
// strati delle Dolomiti), piegate su scala larga; ogni banda si spegne quando sullo schermo è più sottile di ~3 pixel.
const PARETI_LONTANE = { strati: [24, 60], piega: 40, contrasto: 0.3, pixel: [3, 6] };

export const SUOLO = {
  periodo: 8192,
  // Bordo di roccia e neve: [scala (m), ampiezza]. Somma delle ampiezze ~0,6: con peso 0,2–0,8 decide il rumore.
  bordo: [[512, 0.2], [128, 0.18], [32, 0.16], [8, 0.12], [2, 0.06]],
  dettaglio: [[2, 0.16], [8, 0.13], [32, 0.09], [128, 0.06]],   // variazione di luminosità del prato
  venature: [[2, 0.35], [8, 0.4]],                             // tono della roccia (chiara/scura)
  spegni: [60, 200],     // la scala s si spegne tra 60·s e 200·s m dalla camera (~8 → ~3 pixel per onda)
};

// Ogni ottava si calcola solo dove non è già spenta: lontano il rumore fine valeva zero ma costava lo stesso
// (misurato: lo shader del suolo era circa metà del tempo di un frame). Il risultato visivo non cambia.
const ottaveGLSL = (lista, varNome) => lista.map(([s, a]) =>
  `  if (dist < ${(s * SUOLO.spegni[1]).toFixed(1)}) ${varNome} += (rumoreSuolo(p, ${s.toFixed(1)}) - 0.5) * ${a.toFixed(3)}`
  + ` * spegniSuolo(${s.toFixed(1)}, dist);`).join('\n');

/** Texture nera 1×1: ombre spente (anelli dell'orizzonte, prima che la vegetazione le disegni). */
const TEXTURE_NERA = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
TEXTURE_NERA.needsUpdate = true;
const TEXTURE_PERM_CAMPI = new THREE.DataTexture(PERM_CAMPI, 256, 1, THREE.RedFormat, THREE.UnsignedByteType);
TEXTURE_PERM_CAMPI.magFilter = TEXTURE_PERM_CAMPI.minFilter = THREE.NearestFilter;
TEXTURE_PERM_CAMPI.needsUpdate = true;

/**
 * Materiale del terreno del mondo generato a colore per pixel. La geometria deve avere gli attributi `base` (vec3)
 * e `strati` (vec4: roccia, neve, variazione, tono della roccia), oltre a `color` (colore per vertice completo, per
 * chi lo legge). (cx, cz): coordinate del mondo dell'origine della mesh.
 * Vegetazione: se la geometria ha anche `aSuolo` (vec4 per vertice: bosco sopra, vicinanza dell'acqua, campi, 1 − ghiaia; lo aggiunge
 * vegetazione3d.js al blocco) sul prato compaiono lettiera sotto il bosco (marrone chiaro e scuro, quasi nero,
 * muschio) e fango vicino all'acqua; la terra nuda a chiazze nei prati c'è ovunque (anche negli anelli). `mezzo`:
 * metà lato del blocco, negli ultimi 120 m lettiera e fango sfumano (l'orizzonte non li ha).
 */
// Rumore del suolo da texture (prestazioni, docs/GRAFICA_3D.md): una griglia 256×256 di valori casuali generata qui,
// letta con un solo campionamento bilineare spostato con la curva smoothstep (i + u + 0.5) / 256. È lo stesso rumore
// a valori di prima (valori diversi, stessa statistica) ma costa una lettura invece di 4 hash e 4 mod. Vale per le
// scale finché 256 celle dividono il periodo di 8192 m (scale ≤ 32 m): oltre, la
// texture si ripeterebbe prima del periodo e i blocchi non combacerebbero, quindi lì resta il calcolo con l'hash.
const LATO_RUMORE = 256;
let _texRumore = null;
function textureRumore(lato = LATO_RUMORE, seme = 0x9e3779b9) {
  if (lato === LATO_RUMORE && _texRumore) return _texRumore;
  const dati = new Uint8Array(lato * lato);
  let x = seme;                                         // xorshift32 con seme fisso: stesso disegno a ogni avvio
  for (let i = 0; i < dati.length; i++) {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    dati[i] = (x >>> 24) & 255;
  }
  const t = new THREE.DataTexture(dati, lato, lato, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  if (lato === LATO_RUMORE) _texRumore = t;
  return t;
}
// Scale grandi (128 e 512 m): una texture con esattamente periodo/scala celle (64 e 16), così anche lì una lettura
// invece di 4 hash e il periodo resta 8192 m (prestazioni: servivano soprattutto agli anelli dell'orizzonte).
let _texRumore128 = null, _texRumore512 = null;
const textureRumore128 = () => _texRumore128 || (_texRumore128 = textureRumore(SUOLO.periodo / 128, 0x2545f491));
const textureRumore512 = () => _texRumore512 || (_texRumore512 = textureRumore(SUOLO.periodo / 512, 0x6c078965));

/**
 * Prova del terreno vicino (&suolo=prova nell'indirizzo, per il confronto prima/dopo): variazione fine del suolo entro
 * GRANA.fine m (SUOLO_GRANA). Senza parametro il gioco è com'era.
 */
export const SUOLO_PROVA = typeof location !== 'undefined' && new URLSearchParams(location.search).get('suolo') === 'prova';
export const suoloProva = () => SUOLO_PROVA;
// Variazione leggera sopra il colore cotto (rumori 0,5–4 m, nessun motivo ripetuto): colore fino a `fine` m (sfuma da
// `sfuma`), rilievo della luce fino a `rilievo`.
const GRANA = { sfuma: 16, fine: 30, rilievo: [5, 14] };
// Stessa prova, da lontano (richiesta dell'utente: «troppe macchie più scure nel chiaro e nel verde; meglio ombreggiature
// coerenti col terreno, più nette»): `macchie` scala le variazioni di colore cotte (ottave del dettaglio, terra nuda,
// chiazze ocra e cupe, luminosità a 4 m); `esposizione`: quanto la luce del sole sul pendio rispetto al piano scurisce o
// schiarisce il colore (in più dell'illuminazione normale). Lo scurimento dei fondovalle, prima solo in prova, è ora per
// tutti in OMBRE_RILIEVO.
const MACCHIE = { macchie: 0.4, esposizione: 0.55 };
// Ombre del rilievo nel colore del blocco (buildSurfaceMondo): occlusione finta dalla quota rispetto alla media dei dintorni
// a due raggi (m, peso), scurimento `conca` da `sotto` m sotto la media, schiarimento `cresta` da `sopra` m sopra; pareti più
// scure di `parete` fra `pareti` gradi di pendenza fine.
const OMBRE_RILIEVO = { raggi: [[16, 0.5], [40, 0.5]], conca: 0.32, sotto: [1, 10], cresta: 0.1, sopra: [1, 10], parete: 0.35, pareti: [25, 55] };

export function materialeSuolo(cx, cz, mezzo = 1e9) {
  const P = SUOLO.periodo;
  const mat = new THREE.MeshLambertMaterial();
  // Anelli dell'orizzonte (chiamati senza `mezzo`, da orizzonte.js): oltre 1 km i rumori sotto i 32 m, la lettiera, la
  // terra nuda e il bordo frastagliato della neve non si vedono ma costavano quanto nel blocco (misura: gli anelli
  // pesavano più del blocco). Modalità ridotta SUOLO_LONTANO.
  if (mezzo >= 1e8) mat.defines = SUOLO_PROVA ? { SUOLO_LONTANO: '', SUOLO_GRANA: '' } : { SUOLO_LONTANO: '' };
  else if (SUOLO_PROVA) mat.defines = { SUOLO_GRANA: '' };
  const uniformi = {
    uOrigine: { value: new THREE.Vector2(((cx % P) + P) % P, ((cz % P) + P) % P) },
    uRoccia: { value: COLORE_ROCCIA.clone() },
    uRocciaScura: { value: COLORE_ROCCIA_SCURA.clone() },
    uNeve: { value: COLORE_NEVE.clone() },
    uNeveVersante: { value: COLORE_NEVE_VERSANTE.clone() },
    uNeveV: { value: new THREE.Vector3(...NEVE_VERSANTE) },
    uDettaglioNeve: { value: new THREE.Vector3(...DETTAGLIO_NEVE) },
    uCentro: { value: new THREE.Vector2(((cx % P) + P) % P, ((cz % P) + P) % P) },
    uMezzo: { value: mezzo },
    uRumore: { value: textureRumore() },
    uRumore128: { value: textureRumore128() },
    uRumore512: { value: textureRumore512() },
    // Vegetazione: ombre finte degli oggetti (r: ombra del sole, ridisegnata quando il sole si sposta) e piede scuro
    // attorno al punto di contatto (r, fisso), in coordinate del blocco; forza (sole, piede). Le imposta
    // vegetazione3d.js tramite mat.userData.uniformi; negli anelli restano spente.
    uOmbre: { value: TEXTURE_NERA },
    uPiede: { value: TEXTURE_NERA },
    // Contatto oggetti–terreno (prova, `&suolo=prova`): lettiera (r) e terra scura (g) ai piedi degli oggetti; con il
    // define SUOLO_CONTATTO, che mette vegetazione3d.js. Letta solo nel colore (quindi nella cottura).
    uContatto: { value: TEXTURE_NERA },
    uOmbreForza: { value: new THREE.Vector2(0, 0) },
    // Ombre vere del sole (main.js, OMBRE_SOLE): centro (x, z locali del blocco) e raggio (m) dell'area con la shadow
    // map; lì le ombre finte della vegetazione sfumano via (le fanno gli alberi veri). Raggio 0: ombre vere spente.
    uOmbraVera: { value: new THREE.Vector4(0, 0, 0, 0) },   // centro x, z e raggio delle ombre vere; w = loro forza (main.js)
    // Prestazioni (docs/PRESTAZIONI.md, passo 3): colore del blocco «cotto» in una texture al caricamento (cuociSuolo).
    uCotto: { value: TEXTURE_NERA },
    // Campi coltivati (vegetazione.js, PARCELLE): permutazione condivisa. La maschera è la terza componente di aSuolo,
    // le coordinate dei campi l'attributo aCampi (li aggiunge vegetazione3d.js).
    uPermCampi: { value: TEXTURE_PERM_CAMPI },
    uOrti: { value: 0 },          // raggio degli orti del luogo dei campi (m; 0 = niente orti): PARCELLE.orti
    // Fondi coltivati del blocco (vegetazione.js, fondoColtivato): tabella LATO_FONDI², dal fondo (i0, j0).
    uFondi: { value: TEXTURE_NERA },
    uFondi0: { value: new THREE.Vector2(0, 0) },
  };
  mat.userData.uniformi = uniformi;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniformi);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 base;
attribute vec4 strati;
attribute vec4 aSuolo;
varying vec4 vSuolo;
attribute vec4 aCampi;
varying vec4 vCampi;
uniform vec2 uOrigine;
varying vec3 vBase;
varying vec4 vStrati;
varying vec2 vMondo;
varying vec2 vLocCotto;
varying float vPareti;
varying float vQuota;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  vPareti = clamp(2.0 - length(normal), 0.0, 1.0);   // normale lunga 2: raccordo della maglia fine, niente luce di faccia
  vBase = base;
  vStrati = strati;
  vSuolo = aSuolo;
  vCampi = aCampi;
  vMondo = (modelMatrix * vec4(transformed, 1.0)).xz + uOrigine;
  vLocCotto = transformed.xz;
  vQuota = (modelMatrix * vec4(transformed, 1.0)).y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uRoccia;
uniform vec3 uRocciaScura;
uniform vec3 uNeve;
uniform vec3 uNeveVersante;
uniform vec3 uNeveV;
uniform vec3 uDettaglioNeve;
float kdNeve = 0.0;   // quanta neve c'è in questo pixel (la usa il dettaglio della normale)
float kdPrato = 0.0;  // quanto prato o sottobosco (vegetazione: micro-rilievo della normale)
float kdGrana = 0.0;  // altezza della grana fine (m, SUOLO_GRANA), per il rilievo della luce
uniform vec2 uCentro;
uniform float uMezzo;
uniform sampler2D uOmbre;
uniform sampler2D uPiede;
uniform sampler2D uContatto;
uniform vec2 uOmbreForza;
uniform vec4 uOmbraVera;
uniform sampler2D uCotto;
varying vec3 vBase;
varying vec4 vStrati;
varying vec2 vMondo;
varying float vQuota;
varying vec2 vLocCotto;
varying vec4 vSuolo;
varying vec4 vCampi;
varying float vPareti;
uniform sampler2D uPermCampi;
uniform float uOrti;
uniform sampler2D uFondi;
uniform vec2 uFondi0;
float fondoC(float i, float jb) {
  vec2 t = vec2(i, jb) - uFondi0;
  if (t.x < 0.0 || t.y < 0.0 || t.x >= ${LATO_FONDI.toFixed(1)} || t.y >= ${LATO_FONDI.toFixed(1)}) return 0.0;
  return texture2D(uFondi, (t + 0.5) / ${LATO_FONDI.toFixed(1)}).r > 0.5 ? 1.0 : 0.0;
}
// Permutazione dei campi (PERM_CAMPI): interi esatti, uguali a quelli di vegetazione.js.
float permC(float x) { return floor(texture2D(uPermCampi, vec2((mod(x, 256.0) + 0.5) / 256.0, 0.5)).r * 255.0 + 0.5); }
float hashC(float a, float b) { return permC(permC(b) + a); }
// Aperture naturali delle siepi (come aperturaSiepe in vegetazione.js).
float aperturaC(float i, float j, float lato, float lungo) {
  float c = floor(lungo / ${PARCELLE.siepi.aperture.cella.toFixed(1)}), b = hashC(i, j + 141.0 + 7.0 * lato);
  if (hashC(c, b) >= ${(PARCELLE.siepi.aperture.quota * 256).toFixed(1)}) return 0.0;
  float centro = (c + 0.2 + 0.6 * hashC(c, b + 1.0) / 255.0) * ${PARCELLE.siepi.aperture.cella.toFixed(1)};
  return abs(lungo - centro) < ${PARCELLE.siepi.aperture.larghezza[0].toFixed(2)} + ${(PARCELLE.siepi.aperture.larghezza[1] - PARCELLE.siepi.aperture.larghezza[0]).toFixed(2)} * hashC(c, b + 2.0) / 255.0 ? 1.0 : 0.0;
}
// Carrareccia sul bordo basso della banda jb (come carrareccia in vegetazione.js).
float carrC(float jb) { return hashC(jb, 9.0) < ${(PARCELLE.carrareccia.quota * 256).toFixed(1)} ? 1.0 : 0.0; }
// Tipo del fondo (come tipoFondo in vegetazione.js): 0 campo, 1 orto, 2 incolto.
float tipoFondoC(float i, float jb, float L, float u0) {
  if (uOrti <= 0.0) return 0.0;
  float d = length(vec2(u0 + 0.5 * L, (jb + 0.5) * ${PARCELLE.banda.toFixed(1)})) / uOrti;
  if (hashC(i, jb + 151.0) < ${(PARCELLE.orti.quota * 256).toFixed(2)} * (1.0 - smoothstep(${PARCELLE.orti.vicino[0].toFixed(2)}, ${PARCELLE.orti.vicino[1].toFixed(2)}, d))) return 1.0;
  float p = (${PARCELLE.incolti.quota[0].toFixed(3)} + ${(PARCELLE.incolti.quota[1] - PARCELLE.incolti.quota[0]).toFixed(3)} * smoothstep(${PARCELLE.incolti.vicino[0].toFixed(2)}, ${PARCELLE.incolti.vicino[1].toFixed(2)}, d)) * 256.0;
  if (hashC(i, jb + 171.0) < p * ${(1 - PARCELLE.incolti.gruppi).toFixed(3)} || hashC(floor(i / 2.0) + 61.0, floor(jb / 2.0) + 173.0) < p * ${PARCELLE.incolti.gruppi.toFixed(3)}) return 2.0;
  return 0.0;
}
float hashSuolo(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
uniform sampler2D uRumore;
uniform sampler2D uRumore128;
uniform sampler2D uRumore512;
// Rumore a valori, periodico su ${P} m (la scala è una potenza di 2). Fino a ${P / LATO_RUMORE} m di scala: una lettura
// della texture (vedi textureRumore); oltre, hash.
float rumoreSuolo(vec2 p, float scala) {
  float per = ${P.toFixed(1)} / scala;
  vec2 q = p / scala, i = floor(q), f = fract(q), u = f * f * (3.0 - 2.0 * f);
  if (scala <= ${(P / LATO_RUMORE).toFixed(1)}) return texture2D(uRumore, (i + u + 0.5) / ${LATO_RUMORE.toFixed(1)}).r;
  if (scala == 128.0) return texture2D(uRumore128, (i + u + 0.5) / ${(P / 128).toFixed(1)}).r;
  if (scala == 512.0) return texture2D(uRumore512, (i + u + 0.5) / ${(P / 512).toFixed(1)}).r;
  float a = hashSuolo(mod(i, per)), b = hashSuolo(mod(i + vec2(1.0, 0.0), per));
  float c = hashSuolo(mod(i + vec2(0.0, 1.0), per)), d = hashSuolo(mod(i + vec2(1.0, 1.0), per));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float spegniSuolo(float scala, float dist) {
  return 1.0 - smoothstep(scala * ${SUOLO.spegni[0].toFixed(1)}, scala * ${SUOLO.spegni[1].toFixed(1)}, dist);
}
float sogliaSuolo(float x) {
  float e = max(fwidth(x) * 0.75, 0.02);
  return smoothstep(0.5 - e, 0.5 + e, x);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef SUOLO_COTTO
  {
    // Colore cotto (cuociSuolo): una lettura. Alfa = 0,5 + 0,5·neve − 0,5·prato (servono al dettaglio della normale).
    // Coordinate dell'oggetto (non vMondo, che si avvolge ogni ${P} m: gli anelli dell'orizzonte sono più larghi).
    vec4 cotto = texture2D(uCotto, vec2(vLocCotto.x / (2.0 * uMezzo) + 0.5, 0.5 - vLocCotto.y / (2.0 * uMezzo)));
    vec2 dB = vMondo - uCentro;
    dB -= ${P.toFixed(1)} * floor(dB / ${P.toFixed(1)} + 0.5);
    vec3 c = pow(cotto.rgb, vec3(2.2));
    kdNeve = clamp((cotto.a - 0.5) * 2.0, 0.0, 1.0);
    kdPrato = clamp((0.5 - cotto.a) * 2.0, 0.0, 1.0);
#ifndef SUOLO_LONTANO
    {
      // Roccia a strati con la quota (PARETI_LISCE): il colore cotto è visto dall'alto e su una parete quasi verticale si
      // stira in colonne; qui, solo dove il pendio è ripido e c'è roccia, bande orizzontali irregolari (spessori di
      // ${PARETI_LISCE.strati[0]} e ${PARETI_LISCE.strati[1]} m, piegate dal rumore largo), calcolate al momento.
      float nY = (vec4(normalize(vNormal), 0.0) * viewMatrix).y;
      float wS = smoothstep(${PARETI_LISCE.dove[0].toFixed(2)}, ${PARETI_LISCE.dove[1].toFixed(2)}, nY) * smoothstep(0.3, 0.6, vStrati.x) * (1.0 - kdNeve);
      if (wS > 0.01) {
        float q = vQuota + (rumoreSuolo(vMondo + 71.0, 32.0) - 0.5) * ${(2 * PARETI_LISCE.piega).toFixed(1)};
        float st = rumoreSuolo(vec2(q, 13.7 + dot(vMondo, vec2(0.013, 0.009))), ${PARETI_LISCE.strati[0].toFixed(1)}) * 0.6 + rumoreSuolo(vec2(q, 41.3 + dot(vMondo, vec2(-0.007, 0.011))), ${PARETI_LISCE.strati[1].toFixed(1)}) * 0.4;
        c *= 1.0 + ${PARETI_LISCE.contrasto.toFixed(2)} * (st - 0.5) * 2.0 * wS;
      }
    }
#endif
#if defined(SUOLO_LONTANO) && defined(PARETI_LONTANE)
    {
      float nY = (vec4(normalize(vNormal), 0.0) * viewMatrix).y;
      float wS = smoothstep(${PARETI_LISCE.dove[0].toFixed(2)}, ${PARETI_LISCE.dove[1].toFixed(2)}, nY) * smoothstep(0.3, 0.6, vStrati.x) * (1.0 - kdNeve);
      if (wS > 0.01) {
        float q = vQuota + (rumoreSuolo(vMondo + 71.0, 256.0) - 0.5) * ${(2 * PARETI_LONTANE.piega).toFixed(1)};
        float fq = max(fwidth(q), 0.001);                     // metri di quota per pixel
        float a1 = 1.0 - smoothstep(${(PARETI_LONTANE.strati[0] / PARETI_LONTANE.pixel[1]).toFixed(2)}, ${(PARETI_LONTANE.strati[0] / PARETI_LONTANE.pixel[0]).toFixed(2)}, fq);
        float a2 = 1.0 - smoothstep(${(PARETI_LONTANE.strati[1] / PARETI_LONTANE.pixel[1]).toFixed(2)}, ${(PARETI_LONTANE.strati[1] / PARETI_LONTANE.pixel[0]).toFixed(2)}, fq);
        float st = 0.5;
        if (a2 > 0.0) st = 0.5 + (rumoreSuolo(vec2(q, 13.7 + dot(vMondo, vec2(0.0013, 0.0009))), ${PARETI_LONTANE.strati[0].toFixed(1)}) - 0.5) * 0.6 * a1
          + (rumoreSuolo(vec2(q, 41.3 + dot(vMondo, vec2(-0.0007, 0.0011))), ${PARETI_LONTANE.strati[1].toFixed(1)}) - 0.5) * 0.4 * a2;
        c *= 1.0 + ${PARETI_LONTANE.contrasto.toFixed(2)} * (st - 0.5) * 2.0 * wS;
      }
    }
#endif
#if defined(SUOLO_GRANA) && !defined(SENZA_RILIEVO)
    {
      // Terreno vicino (&suolo=prova): il colore cotto è a ~1 m per pixel e sotto i piedi sembrava una superficie liscia.
      // Solo variazione leggera in coordinate del mondo (rumori da 0,5 a 4 m: nessuna forma né tessera che si ripete),
      // modulata da suolo, pendenza, macchie larghe e vicinanza agli oggetti. Solo entro ${GRANA.fine} m (ramo per
      // distanza: il resto dello schermo non paga nulla).
      float dG = length(vViewPosition);
      if (dG < ${GRANA.fine.toFixed(1)}) {
        float vic = 1.0 - smoothstep(${GRANA.sfuma.toFixed(1)}, ${GRANA.fine.toFixed(1)}, dG);
        vec2 p = vMondo;
        float n1 = rumoreSuolo(p, 0.5), n2 = rumoreSuolo(p + 3.7, 1.0), n3 = rumoreSuolo(p + 11.3, 4.0);
        float ny = (vec4(normalize(vNormal), 0.0) * viewMatrix).y;
        float pend = smoothstep(0.97, 0.8, ny);                        // ~15°–37°
        float roc = smoothstep(0.3, 0.7, vStrati.x);
        float orlo = (1.0 - abs(clamp(vStrati.x, 0.0, 1.0) - 0.5) * 4.0);  // fascia al bordo della roccia
        float lett = clamp(vSuolo.x, 0.0, 1.0);
        float umido = clamp(vSuolo.y, 0.0, 1.0) * (1.0 - pend);
        float piede = 0.0;
        {
          vec2 uvP = dB / (2.0 * uMezzo) + 0.5;
          if (uvP.x > 0.0 && uvP.y > 0.0 && uvP.x < 1.0 && uvP.y < 1.0) piede = texture2D(uPiede, uvP).r;
        }
        float erba = kdPrato * (1.0 - kdNeve) * (1.0 - roc);
        // Fondo: luminosità che varia di poco su 0,5–1 m dappertutto (media 1).
        vec3 m = vec3(0.94 + 0.12 * (n1 * 0.6 + n2 * 0.4));
        // Terra nuda a chiazze nel prato: più sul ripido, attorno agli oggetti e nelle macchie larghe.
        float nuda = smoothstep(0.66, 0.84, n2 * 0.45 + n3 * 0.35 + n1 * 0.2 + 0.18 * pend + 0.3 * piede) * erba;
        m = mix(m, vec3(1.0, 0.84, 0.66) * (0.86 + 0.12 * n1), nuda * 0.55);
        // Erba più folta (più scura e verde) dove la macchia larga è bassa e il terreno è piano.
        float folta = smoothstep(0.45, 0.25, n3 * 0.7 + n1 * 0.3) * (1.0 - pend) * erba;
        m *= mix(vec3(1.0), vec3(0.86, 0.95, 0.82), folta * 0.8);
        // Umido in basso (vicino all'acqua, dove è piano): più scuro.
        m *= 1.0 - 0.14 * umido * (0.6 + 0.4 * n2);
        // Lettiera: chiazze più chiare e più scure su 0,5–1 m.
        m *= mix(vec3(1.0), vec3(0.86) + vec3(0.3, 0.26, 0.2) * n1 * n2 * 1.6, lett * (1.0 - roc) * 0.7);
        // Orlo della roccia: terra più scura dove il suolo si assottiglia sulla pietra.
        m *= 1.0 - 0.12 * clamp(orlo, 0.0, 1.0) * (0.5 + 0.5 * n1);
        c *= mix(vec3(1.0), m, vic);
        kdGrana = ((n1 - 0.5) * 0.03 + (n2 - 0.5) * 0.04 - nuda * 0.02) * vic;
      }
    }
#endif
    if (uOmbreForza.x + uOmbreForza.y > 0.0) {
      vec2 uvO = dB / (2.0 * uMezzo) + 0.5;
      if (uvO.x > 0.0 && uvO.y > 0.0 && uvO.x < 1.0 && uvO.y < 1.0) {
        float om = texture2D(uOmbre, uvO).r * uOmbreForza.x;
        if (uOmbraVera.w > 0.0) om *= mix(1.0, smoothstep(0.8 * uOmbraVera.z, uOmbraVera.z, length(dB - uOmbraVera.xy)), uOmbraVera.w);
        float pi = texture2D(uPiede, uvO).r * uOmbreForza.y;
        c *= 1.0 - max(om, pi);
      }
    }
#if defined(SUOLO_GRANA) && NUM_DIR_LIGHTS > 0
    {
      // Prova (MACCHIE.esposizione): ombreggiatura legata alla forma del terreno. Il pendio al sole schiarisce e quello in
      // ombra scurisce rispetto al piano (il piano resta com'era, a ogni ora): luce più netta sui versanti.
      vec3 dirL = vec3(0.0);
      for (int i = 0; i < NUM_DIR_LIGHTS; i++) dirL += directionalLights[i].direction * dot(directionalLights[i].color, vec3(0.333));
      float fL = length(dirL);
      if (fL > 1e-4) {
        dirL /= fL;
        float dN = dot(normalize(vNormal), dirL) - dot(viewMatrix[1].xyz, dirL);
        c *= clamp(1.0 + ${MACCHIE.esposizione.toFixed(2)} * dN, 0.6, 1.3);
      }
    }
#endif
    diffuseColor.rgb = c;
  }
#else
  {
#ifdef SUOLO_CUOCI
    float dist = 0.0;   // cottura: dettaglio pieno; da lontano lo filtrano le mipmap
#else
    float dist = length(vViewPosition);
#endif
    vec2 p = vMondo;
    float bordo = 0.0, dettaglio = 0.0, venature = 0.0;
#ifdef SUOLO_LONTANO
${ottaveGLSL(SUOLO.bordo.filter(([sc]) => sc >= 32), 'bordo')}
${ottaveGLSL(SUOLO.dettaglio.filter(([sc]) => sc >= 32), 'dettaglio')}
#else
${ottaveGLSL(SUOLO.bordo, 'bordo')}
${ottaveGLSL(SUOLO.dettaglio, 'dettaglio')}
${ottaveGLSL(SUOLO.venature, 'venature')}
#endif
#ifdef SUOLO_GRANA
    const float MACCHIE = ${MACCHIE.macchie.toFixed(2)};                // prova: macchie di colore ridotte (MACCHIE)
    dettaglio *= MACCHIE;
#else
    const float MACCHIE = 1.0;
#endif
    float roccia = sogliaSuolo(vStrati.x + bordo);
    vec3 cRoccia = mix(uRoccia, uRocciaScura, clamp(vStrati.w + venature, 0.0, 1.0)) * vStrati.z;
    vec3 cPrato = vBase * (1.0 + dettaglio);
    {
      // Vegetazione: terra nuda a chiazze nei prati; lettiera sotto il bosco e fango vicino all'acqua (solo nel blocco).
      float prato = smoothstep(0.3, 0.6, (vBase.g - vBase.b) / max(vBase.g, 0.001));
      vec2 loc = abs(vMondo - uCentro);
      loc = min(loc, ${P.toFixed(1)} - loc);
      float blocco = 1.0 - smoothstep(uMezzo - 120.0, uMezzo, max(loc.x, loc.y));
      // Prestazioni: niente rumori dove non servono. Terra nuda solo sul prato entro 3 km; lettiera e fango solo dove
      // il blocco li porta (aSuolo, 0 negli anelli); la grana di 2 m solo vicino.
      float ghiaiaV = 1.0 - vSuolo.w;                // aSuolo.w = 1 − ghiaia (assente: 1, niente ghiaia)
      float suoloV = max(max(vSuolo.x, vSuolo.y), max(vSuolo.z, ghiaiaV)) * blocco;
#ifdef SUOLO_LONTANO
      if (false) {
#else
      if (prato > 0.01 && dist < 3000.0 || suoloV > 0.01) {
#endif
        float r1 = rumoreSuolo(p, 32.0), r2 = rumoreSuolo(p, 8.0);
        float r3 = dist < 400.0 ? rumoreSuolo(p, 2.0) : 0.5, r4 = 1.0 - r1;
        float terra = smoothstep(0.62, 0.78, r1 * 0.6 + r2 * 0.4) * prato;
        cPrato = mix(cPrato, vec3(0.19, 0.125, 0.06) * (0.8 + 0.4 * r3), terra * 0.5 * MACCHIE);
        if (suoloV > 0.01) {
          // Lettiera un po' meno cupa e con le chiazze chiare più marcate (richiesta dell'utente: nel bosco a Prima
          // il suolo era una massa nera unica): chiaro da 0,06 a 0,085, chiazze scure da 0,003 a 0,006 e meno estese.
          // Secondo giro (28/11/2026): alzato solo l'estremo scuro (0,011 → 0,018 e 0,006 → 0,0095), perché nelle ore
          // scure quei valori finivano a 15 su 255 e il sottobosco diventava una macchia nera; il chiaro non cambia.
          vec3 lett = mix(vec3(0.018, 0.011, 0.005), vec3(0.085, 0.055, 0.026), smoothstep(0.3, 0.8, r2));
          lett = mix(lett, vec3(0.0095, 0.008, 0.005), smoothstep(0.55, 0.8, r3 * 0.5 + r2 * 0.5) * 0.7);
          lett = mix(lett, vec3(0.012, 0.03, 0.007), smoothstep(0.62, 0.8, r4) * 0.6);
          lett *= 0.6 + 0.8 * r3;
          cPrato = mix(cPrato, lett, vSuolo.x * 0.95 * prato * blocco);
          cPrato = mix(cPrato, vec3(0.07, 0.055, 0.035) * (0.8 + 0.4 * r2), smoothstep(0.3, 1.0, vSuolo.y) * 0.6 * blocco);
          // Ghiaia a chiazze sulle rive dei fiumi: grigio-beige a grana fine (sassolini) e qualche ciottolo più chiaro.
          if (ghiaiaV > 0.01) {
            float g1 = rumoreSuolo(p + 91.0, 2.0);
            vec3 ghiaia = mix(vec3(0.20, 0.18, 0.15), vec3(0.36, 0.33, 0.28), g1) * (0.75 + 0.5 * r3);
            ghiaia = mix(ghiaia, vec3(0.45, 0.43, 0.38), smoothstep(0.72, 0.85, r3) * 0.6);
            cPrato = mix(cPrato, ghiaia, smoothstep(0.15, 0.6, ghiaiaV + 0.25 * (r2 - 0.5)) * blocco);
          }
        }
#ifdef SUOLO_CONTATTO
        {
          // Contatto oggetti–terreno (prova, vegetazione3d.js CONTATTO): r = lettiera ai piedi degli alberi, g = terra
          // scura attorno ai massi. Dalla texture uContatto del blocco, letta qui (finisce nel colore cotto).
          vec2 dC = vMondo - uCentro;
          dC -= ${P.toFixed(1)} * floor(dC / ${P.toFixed(1)} + 0.5);
          vec2 uvC = dC / (2.0 * uMezzo) + 0.5;
          vec2 kc = (uvC.x > 0.0 && uvC.y > 0.0 && uvC.x < 1.0 && uvC.y < 1.0) ? texture2D(uContatto, uvC).rg : vec2(0.0);
          float lettC = smoothstep(0.2, 0.55, kc.r + 0.35 * (r2 - 0.5) + 0.25 * (r3 - 0.5));
          vec3 lettK = mix(vec3(0.03, 0.02, 0.01), vec3(0.085, 0.058, 0.03), smoothstep(0.3, 0.8, r2)) * (0.7 + 0.6 * r3);
          lettK = mix(lettK, vec3(0.014, 0.03, 0.008), smoothstep(0.62, 0.8, r4) * 0.5);    // muschio
          cPrato = mix(cPrato, lettK, lettC * 0.85 * blocco);
          float terC = smoothstep(0.2, 0.6, kc.g + 0.3 * (r3 - 0.5));
          vec3 terK = mix(vec3(0.035, 0.026, 0.015), cPrato * 0.5, 0.35 + 0.3 * r2);
          cPrato = mix(cPrato, terK, terC * 0.8 * blocco);
        }
#endif
        if (vSuolo.z > 0.01) {
          // Campi coltivati attorno ai luoghi (niente stagioni; disegno in PARCELLE, js/mondo/vegetazione.js, che lo
          // calcola uguale per mettere siepi e muretti). Fondi larghi una banda e lunghi 130–220 m, divisi per il lungo
          // in 2–4 strisce di colture diverse (arato, seminato, grano, fieno, maggese) separate solo da un solco; in
          // testa al fondo una capezzagna erbosa; su una parte dei bordi di banda una carrareccia di terra. Ogni fondo è
          // campo, orto (aiuole con vialetti, chiuso da muretti) o incolto (pascolo). Dove la campagna finisce si
          // fermano fondi interi, netti; alla strada i campi finiscono al margine, con erba.
          float B = ${PARCELLE.banda.toFixed(1)}, MEZZA = ${PARCELLE.carrareccia.mezza.toFixed(2)};
          vec2 q = vCampi.xy;
          float margineS = vCampi.w;
          float jb = floor(q.y / B), fb = q.y - jb * B;
          float nS = ${PARCELLE.strisce[0].toFixed(1)} + floor(hashC(jb, 7.0) * ${(PARCELLE.strisce[1] - PARCELLE.strisce[0] + 1).toFixed(1)} / 256.0), W = B / nS;
          float hb = hashC(jb, 3.0) / 255.0, L = ${PARCELLE.fondo[0].toFixed(1)} + ${(PARCELLE.fondo[1] - PARCELLE.fondo[0]).toFixed(1)} * hb;
          float off = hb * ${PARCELLE.spostamento.toFixed(1)};
          float i = floor((q.x + off) / L), u0 = i * L - off, fu = q.x - u0;
          float s = min(nS - 1.0, floor(fb / W)), fv = fb - s * W, j = jb * 8.0 + s;
          float tipo = tipoFondoC(i, jb, L, u0);
          float dCm = length(vec2(u0 + 0.5 * L, (jb + 0.5) * B));
          float c0 = carrC(jb), c1 = carrC(jb + 1.0);
          float y0 = c0 * MEZZA, y1 = B - c1 * MEZZA;                      // il fondo tra le carrarecce (in fb)
          // Erba: capezzagne in testa, bordi di banda senza carrareccia, margine della strada.
          float erbaB = min(min(min(fu, L - fu), min(c0 > 0.5 ? 1e4 : fb, c1 > 0.5 ? 1e4 : B - fb)),
            margineS);                                     // margineS: m oltre la banchina erbosa (negativi dentro)
          vec3 cC;
          if (tipo > 1.5) {
            cC = cPrato * vec3(1.05, 1.02, 0.88);                              // incolto: pascolo
          } else if (tipo > 0.5) {
            // Orto: aiuole di ~${PARCELLE.orti.aiuola[0]} × ${PARCELLE.orti.aiuola[1]} m con vialetti di terra battuta.
            float Lu = L - ${(2 * PARCELLE.capezzagna).toFixed(2)}, Lv = y1 - y0;
            float pu = Lu / max(2.0, floor(Lu / ${PARCELLE.orti.aiuola[0].toFixed(1)} + 0.5)), pv = Lv / max(2.0, floor(Lv / ${PARCELLE.orti.aiuola[1].toFixed(1)} + 0.5));
            float iu = fu - ${PARCELLE.capezzagna.toFixed(2)}, iv = fb - y0;
            float su = floor(iu / pu), sv = floor(iv / pv), au = iu - su * pu, av = iv - sv * pv;
            float ho = hashC(i + su * 37.0, jb + sv * 53.0 + 19.0) / 255.0;
            float so = 0.5 + 0.5 * sin(av * 6.2832 / 1.3);
            if (ho < 0.3) cC = vec3(0.15, 0.095, 0.05) * (0.85 + 0.2 * so);                                  // vangato
            else if (ho < 0.62) cC = mix(vec3(0.12, 0.08, 0.04), vec3(0.05, 0.12, 0.03), 0.35 + 0.4 * smoothstep(0.3, 0.7, so));
            else if (ho < 0.8) cC = vec3(0.04, 0.09, 0.025) * (0.85 + 0.3 * so);                             // foglie
            else cC = cPrato * 0.95;                                                                          // prato
            cC *= 0.9 + 0.2 * r2;
            float vial = min(min(au, pu - au), min(av, pv - av));
            cC = mix(vec3(0.26, 0.20, 0.12) * (0.9 + 0.2 * r3), cC, smoothstep(${(PARCELLE.orti.vialetto - 0.2).toFixed(2)}, ${(PARCELLE.orti.vialetto + 0.2).toFixed(2)}, vial));
          } else {
            // Grano, seminato e fieno meno chiari e meno saturi il 13/12/2026 (a mezzogiorno «lucidi»): prima grano
            // (0,42, 0,32, 0,11), seminato (0,10, 0,20, 0,03)–(0,15, 0,26, 0,05), fieno (0,24, 0,27, 0,09).
            float h = hashC(i, j + 17.0) / 255.0;
            float solchi = 0.5 + 0.5 * sin(fv * 6.2832 / 2.4);
            if (h < 0.24) cC = vec3(0.15, 0.095, 0.05) * (0.78 + 0.32 * solchi);                    // arato
            else if (h < 0.46) cC = mix(vec3(0.11, 0.19, 0.045), vec3(0.16, 0.24, 0.07), solchi * 0.6);  // seminato
            else if (h < 0.7) cC = vec3(0.34, 0.27, 0.11) * (0.9 + 0.15 * solchi);                    // grano
            else if (h < 0.88) cC = vec3(0.23, 0.25, 0.10) * (0.9 + 0.12 * solchi);                  // fieno, prato da sfalcio
            else cC = mix(cPrato, vec3(0.2, 0.14, 0.07), 0.45);                                          // maggese
            cC *= 0.9 + 0.2 * r2;
            // Solco tra le strisce (non sui bordi di banda): niente erba, solo una riga più scura.
            float dS = min(s > 0.5 ? fv : 1e4, s < nS - 1.5 ? W - fv : 1e4);
            cC *= mix(0.7, 1.0, smoothstep(${(PARCELLE.solco * 0.4).toFixed(2)}, ${PARCELLE.solco.toFixed(2)}, dS));
          }
          if (tipo < 1.5) cC = mix(cC, cPrato * 0.85, 1.0 - smoothstep(${(PARCELLE.capezzagna - 0.3).toFixed(2)}, ${(PARCELLE.capezzagna + 0.3).toFixed(2)}, erbaB));
          {
            // Siepi (non i filari d'alberi: quelli hanno le loro ombre finte) e muretti a secco sui bordi del fondo, come
            // in posizionaVegetazione: lato 0 basso, 1 in testa; gli orti chiusi su tutti e quattro.
            float zona = dCm < uOrti + ${PARCELLE.muretti.oltreOrti.toFixed(1)} || vCampi.z > ${(CASE_CAMPAGNA.vicino - CASE_CAMPAGNA.muretti).toFixed(1)} ? 1.0 : 0.0;
            float orto = tipo > 0.5 && tipo < 1.5 ? 1.0 : 0.0;
            float VARCO = ${PARCELLE.muretti.varco.toFixed(2)}, MD = ${PARCELLE.muretti.dentro.toFixed(2)}, SD = ${PARCELLE.siepi.dentro.toFixed(2)};
            float dSiepe = 1e4, dMuro = 1e4;
            bool has0 = orto > 0.5 || hashC(i, jb + 59.0) < ${(PARCELLE.siepi.lungo * 256).toFixed(1)};
            bool has1 = orto > 0.5 || hashC(i, jb + 83.0) < ${(PARCELLE.siepi.traverso * 256).toFixed(1)};
            bool m0 = orto > 0.5 || zona > 0.5 && hashC(i, jb + 113.0) < ${(PARCELLE.muretti.quota * 256).toFixed(1)};
            bool m1 = orto > 0.5 || zona > 0.5 && hashC(i, jb + 114.0) < ${(PARCELLE.muretti.quota * 256).toFixed(1)};
            if (has0) {
              if (m0) { if (abs(fu - L * (0.15 + 0.7 * hashC(i, jb + 127.0) / 255.0)) >= VARCO) dMuro = min(dMuro, abs(fb - y0 - MD)); }
              else if (hashC(i, jb + 97.0) >= ${(PARCELLE.siepi.filari * 256).toFixed(1)} && aperturaC(i, jb, 0.0, fu) < 0.5) dSiepe = min(dSiepe, abs(fb - y0 - SD));
            }
            if (has1 && fb > y0 + 1.0 && fb < y1 - 1.0) {
              if (m1) { if (abs(fb - B * (0.15 + 0.7 * hashC(i, jb + 131.0) / 255.0)) >= VARCO) dMuro = min(dMuro, abs(fu - MD)); }
              else if (hashC(i, jb + 98.0) >= ${(PARCELLE.siepi.filari * 256).toFixed(1)} && aperturaC(i, jb, 1.0, fb) < 0.5) dSiepe = min(dSiepe, abs(fu - SD));
            }
            if (orto > 0.5) {
              if (abs(fu - L * (0.15 + 0.7 * hashC(i, jb + 135.0) / 255.0)) >= VARCO) dMuro = min(dMuro, abs(fb - y1 + MD));
              if (fb > y0 + 1.0 && fb < y1 - 1.0 && abs(fb - B * (0.15 + 0.7 * hashC(i, jb + 139.0) / 255.0)) >= VARCO) dMuro = min(dMuro, abs(fu - L + MD));
            }
            cC = mix(cC, vec3(0.035, 0.055, 0.02) * (0.7 + 0.6 * r2), 1.0 - smoothstep(${PARCELLE.siepi.striscia[0].toFixed(1)}, ${PARCELLE.siepi.striscia[1].toFixed(1)}, dSiepe));
            cC = mix(cC, vec3(0.13, 0.125, 0.115) * (0.75 + 0.5 * r3), 1.0 - smoothstep(${PARCELLE.muretti.striscia[0].toFixed(1)}, ${PARCELLE.muretti.striscia[1].toFixed(1)}, dMuro));
          }
          // Carrareccia: due carreggiate di terra con l'erba nel mezzo, fino al margine della strada.
          float dL = min(c0 > 0.5 ? fb : 1e4, c1 > 0.5 ? B - fb : 1e4);
          float carr = (1.0 - smoothstep(MEZZA - 0.3, MEZZA + 0.1, dL)) * step(0.0, margineS);
          vec3 cTerra = mix(vec3(0.25, 0.19, 0.115), vec3(0.18, 0.135, 0.08), r2) * (0.85 + 0.3 * r3);
          cC = mix(cC, mix(cTerra, cPrato * 0.8, (1.0 - smoothstep(0.25, 0.5, dL)) * 0.85), carr);
          // Fondo coltivato per intero (tabella del blocco); il campo per vertice toglie solo acqua, rive e terrapieni.
          float dentro = fondoC(i, jb) * smoothstep(0.06, 0.1, vSuolo.z) * step(0.0, margineS);
          cPrato = mix(cPrato, cC, dentro * blocco);
        }
        if (vCampi.z > 0.01) {
          // Case isolate (CASE_CAMPAGNA; richiesta dell'utente: «l'intorno dovrebbe essere terra battuta chiara o scura,
          // qualche orto solo un po' nelle vicinanze»): un orto compatto (gruppi di 2 × 2 aiuole di 12 × 9 m, ~un terzo
          // dei gruppi) a ridosso dell'aia, poi l'aia di terra battuta a chiazze. vCampi.z = vicino − distanza.
          float dK = ${CASE_CAMPAGNA.vicino.toFixed(1)} - vCampi.z + 5.0 * (r2 - 0.5);
          if (dK < ${(CASE_CAMPAGNA.aia[1] + CASE_CAMPAGNA.orti).toFixed(1)}) {
            vec2 qo = vCampi.xy;
            float oi = floor(qo.x / 12.0), oj = floor(qo.y / 9.0), ou = qo.x - oi * 12.0, ov = qo.y - oj * 9.0;
            // A gruppi di 2 × 2 aiuole (un orto compatto accanto all'aia, non quadratini sparsi).
            float ho = hashC(floor(oi / 2.0), floor(oj / 2.0) + 201.0) < 90.0 ? hashC(oi, oj + 205.0) / 255.0 * 0.45 : 1.0;
            if (ho < 0.45) {
              float so = 0.5 + 0.5 * sin(ov * 6.2832 / 1.3);
              vec3 cO = ho < 0.18 ? vec3(0.15, 0.095, 0.05) * (0.85 + 0.2 * so)
                : mix(vec3(0.12, 0.08, 0.04), vec3(0.05, 0.12, 0.03), 0.35 + 0.4 * smoothstep(0.3, 0.7, so));
              cO = mix(cO, cPrato * 0.85, 1.0 - smoothstep(0.5, 1.2, min(min(ou, 12.0 - ou), min(ov, 9.0 - ov))));
              cPrato = mix(cPrato, cO, blocco);
            }
          }
          vec3 cT = mix(vec3(0.27, 0.20, 0.12), vec3(0.15, 0.10, 0.06), smoothstep(0.3, 0.7, r2)) * (0.88 + 0.24 * r3);
          cPrato = mix(cPrato, cT, (1.0 - smoothstep(${CASE_CAMPAGNA.aia[0].toFixed(1)}, ${(CASE_CAMPAGNA.aia[1] - 2).toFixed(1)}, dK)) * blocco);
        }
        // Colori vari e chiaroscuri da vicino (richiesta dell'utente: «colorazione varia e chiaroscuri marcati nel
        // breve anche senza pendenze, senza sprecare FPS in oggetti»): chiazze secche (ocra) e cupe (verde scuro) su
        // 4–16 m, luminosità che oscilla di ±25 % su 4 m entro ~150 m. Il rilievo finto è in normal_fragment_maps.
        float vicinoP = 1.0 - smoothstep(60.0, 180.0, dist);
        if (vicinoP > 0.0 && prato > 0.01) {
          float r5 = rumoreSuolo(p, 4.0), r6 = rumoreSuolo(p + 37.0, 16.0);
          float aperto = (1.0 - vSuolo.x) * (1.0 - vSuolo.z);
          cPrato = mix(cPrato, vec3(0.30, 0.23, 0.07), smoothstep(0.58, 0.82, r6) * 0.4 * prato * aperto * vicinoP * MACCHIE);
          cPrato = mix(cPrato, vec3(0.035, 0.08, 0.02), smoothstep(0.55, 0.8, r5 * 0.6 + r2 * 0.4) * 0.35 * prato * aperto * vicinoP * MACCHIE);
          cPrato *= mix(1.0, 0.62 + 0.76 * r5, prato * vicinoP * MACCHIE);
        }

      }
    }
    // Terra nuda e sassosa sui pendii (cardine, seguito di #625 «meno erba, a macchie»): sul prato dai ${PENDII_NUDI.da}° la
    // terra si apre a chiazze, piena dai ${PENDII_NUDI.a}° (oltre comincia la roccia, PENDENZA_ROCCIA); bordo graduale con
    // rumori di 32 e 8 m, sassi chiari a 2 m. Pendenza dalla normale del pixel. Nel blocco finisce nel colore cotto
    // (cuociSuolo): nessun costo per fotogramma; negli anelli lontani solo il rumore largo.
    float nudaP = 0.0;
    {
      float nYp = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz).y;
      float pendP = smoothstep(${Math.cos(PENDII_NUDI.da * Math.PI / 180).toFixed(4)}, ${Math.cos(PENDII_NUDI.a * Math.PI / 180).toFixed(4)}, nYp);
      float pratoP = smoothstep(0.3, 0.6, (vBase.g - vBase.b) / max(vBase.g, 0.001)) * (1.0 - vSuolo.x * 0.8);
      if (pendP > 0.0 && pratoP > 0.01) {
        float s1 = rumoreSuolo(p + 211.0, 32.0);
#ifdef SUOLO_LONTANO
        float s2 = 0.5, s3 = 0.5;
#else
        float s2 = rumoreSuolo(p + 223.0, 8.0), s3 = dist < 400.0 ? rumoreSuolo(p + 229.0, 2.0) : 0.5;
#endif
        nudaP = smoothstep(0.3, 0.7, pendP + 0.45 * (s1 - 0.5) + 0.3 * (s2 - 0.5)) * pratoP;
        vec3 terraP = mix(vec3(${PENDII_NUDI.terra[0].join(', ')}), vec3(${PENDII_NUDI.terra[1].join(', ')}), s2) * (0.85 + 0.3 * s3);
        terraP = mix(terraP, vec3(${PENDII_NUDI.sassi.join(', ')}) * (0.85 + 0.3 * s2), smoothstep(0.62, 0.78, s3) * 0.7);
        cPrato = mix(cPrato, terraP * vStrati.z, nudaP);
      }
    }
    kdPrato = smoothstep(0.3, 0.6, (vBase.g - vBase.b) / max(vBase.g, 0.001)) * (1.0 - roccia) * (1.0 - nudaP);
    vec3 c = mix(cPrato, cRoccia * (1.0 + 0.5 * dettaglio), roccia);
    // Le strade sono un nastro a parte (js/3d/acqua.js, creaNastroStrada): il suolo non le disegna.
    // La neve ha un bordo suo (rumore spostato), non quello della roccia.
    // Rumore del bordo della neve solo dove la neve può esserci e non è già spento. fwidth (in sogliaSuolo)
    // resta fuori dai rami: le derivate dentro un ramo non uniforme non sono definite.
    float bordoNeve = 0.0;
#ifndef SUOLO_LONTANO
    if (vStrati.y > 0.05 && dist < ${(16 * SUOLO.spegni[1]).toFixed(1)})
#else
    if (false)
#endif
      bordoNeve = (rumoreSuolo(p + 517.0, 16.0) - 0.5) * 0.12 * spegniSuolo(16.0, dist);
    float neve = sogliaSuolo(vStrati.y + 0.8 * bordo + bordoNeve);
    // Sui versanti la neve vira all'azzurro-grigio: pendenza dalla normale del pixel (vista → mondo).
    vec3 nMondo = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz);
    float pendNeve = degrees(acos(clamp(nMondo.y, -1.0, 1.0)));
    vec3 cNeve = mix(uNeve, uNeveVersante, smoothstep(uNeveV.x, uNeveV.y, pendNeve) * uNeveV.z);
    c = mix(c, cNeve * (1.0 + 0.3 * dettaglio), neve);
    kdNeve = neve;
    kdPrato *= 1.0 - neve;
    // Vegetazione: ombre finte di alberi, cespugli e rocce, e piede scuro attorno al punto di contatto (solo nel blocco).
#ifndef SUOLO_CUOCI
    if (uOmbreForza.x + uOmbreForza.y > 0.0) {
      vec2 dB = vMondo - uCentro;
      dB -= ${P.toFixed(1)} * floor(dB / ${P.toFixed(1)} + 0.5);
      vec2 uvO = dB / (2.0 * uMezzo) + 0.5;
      if (uvO.x > 0.0 && uvO.y > 0.0 && uvO.x < 1.0 && uvO.y < 1.0) {
        float om = texture2D(uOmbre, uvO).r * uOmbreForza.x;
        if (uOmbraVera.w > 0.0) om *= mix(1.0, smoothstep(0.8 * uOmbraVera.z, uOmbraVera.z, length(dB - uOmbraVera.xy)), uOmbraVera.w);
        float pi = texture2D(uPiede, uvO).r * uOmbreForza.y;
        c *= 1.0 - max(om, pi);
      }
    }
#endif
    diffuseColor.rgb = c;
  }
#endif`)
      .replace('#include <opaque_fragment>', `#ifdef SUOLO_CUOCI
  gl_FragColor = vec4(pow(max(diffuseColor.rgb, 0.0), vec3(1.0 / 2.2)), 0.5 + 0.5 * kdNeve - 0.5 * kdPrato);
#else
#include <opaque_fragment>
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifndef SUOLO_CUOCI
  {
    // Pareti nette (passo 3 della landa, segnalato dall'utente: «niente pareti nette»): la normale per vertice è la
    // media delle facce vicine e arrotonda gli spigoli; sopra ~45° si passa alla normale della faccia (derivate della
    // posizione), così una parete prende la luce tutta insieme e l'orlo stacca dal ripiano. Costo: qualche operazione.
    vec3 nF = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    if (dot(nF, normal) < 0.0) nF = -nF;
    float wF = vPareti - vPareti * smoothstep(${PARETI.coseno[0].toFixed(3)}, ${PARETI.coseno[1].toFixed(3)}, (vec4(nF, 0.0) * viewMatrix).y);
    // Pareti lisce (PARETI_LISCE.dentro): dentro la parete niente luce della faccia, solo all'orlo.
    wF *= smoothstep(${PARETI_LISCE.dentro[0].toFixed(3)}, ${PARETI_LISCE.dentro[1].toFixed(3)}, (vec4(normal, 0.0) * viewMatrix).y);
    normal = normalize(mix(normal, nF, wF));
  }
#endif
  {
    // Cumuli larghi (~8 m), onde del vento allungate, grana fine (~1 m): inclinano la normale dove c'è neve.
    // SENZA_RILIEVO: qualità «bassa» (prestazioni.js): niente micro-rilievo di neve e prato.
#ifdef SENZA_RILIEVO
    float wNeve = 0.0;
#else
    float wNeve = kdNeve * uDettaglioNeve.x
      * (1.0 - smoothstep(uDettaglioNeve.y, uDettaglioNeve.z, length(vViewPosition)));
#endif
    if (wNeve > 0.001) {
      const float e = 0.12;
      vec2 p = vMondo;
      #define KD_NEVE(q) (rumoreSuolo(q, 8.0) * 0.8 + rumoreSuolo(vec2((q).x, (q).y * 2.0), 4.0) * 0.3 + rumoreSuolo(q, 1.0) * 0.06)
      float gx = (KD_NEVE(p + vec2(e, 0.0)) - KD_NEVE(p - vec2(e, 0.0))) / (2.0 * e);
      float gz = (KD_NEVE(p + vec2(0.0, e)) - KD_NEVE(p - vec2(0.0, e))) / (2.0 * e);
      #undef KD_NEVE
      normal = normalize(normal - (viewMatrix * vec4(gx, 0.0, gz, 0.0)).xyz * wNeve);
    }
    // Vegetazione: micro-rilievo del prato e del sottobosco (gobbe ~4 m, zolle ~2 m, ciuffi ~1 m) entro ~150 m. La luce
    // del sole fa da sé il chiaroscuro anche dove il terreno è piano; al tramonto e di notte cambia con lei.
    // Prestazioni (dopo il CONTEXT_LOST segnalato): solo entro 80 m, differenze in avanti (3 valutazioni, non 4).
    float wPrato = kdPrato * 1.1 * (1.0 - smoothstep(40.0, 80.0, length(vViewPosition)));
#ifdef SENZA_RILIEVO
    wPrato = 0.0;
#endif
    if (wPrato > 0.001) {
      const float e = 0.15;
      vec2 p = vMondo;
      #define KD_PRATO(q) (rumoreSuolo(q, 4.0) * 0.55 + rumoreSuolo(q + 13.0, 2.0) * 0.3 + rumoreSuolo(q + 29.0, 1.0) * 0.12)
      float h0 = KD_PRATO(p);
      float gx = (KD_PRATO(p + vec2(e, 0.0)) - h0) / e;
      float gz = (KD_PRATO(p + vec2(0.0, e)) - h0) / e;
      #undef KD_PRATO
      normal = normalize(normal - (viewMatrix * vec4(gx, 0.0, gz, 0.0)).xyz * wPrato);
    }
  }
#if defined(SUOLO_GRANA) && defined(SUOLO_COTTO) && !defined(SENZA_RILIEVO)
  {
    // Rilievo della grana fine (&suolo=prova): pendenza dell'altezza kdGrana dalle derivate dello schermo (come una bump
    // map, senza texture). Derivate fuori da ogni ramo; spento oltre ${GRANA.rilievo[1]} m, dove la grana è più fine di un pixel.
    vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
    float dhx = dFdx(kdGrana), dhy = dFdy(kdGrana);
    float wG = 1.0 - smoothstep(${GRANA.rilievo[0].toFixed(1)}, ${GRANA.rilievo[1].toFixed(1)}, length(vViewPosition));
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dhx * r1 + dhy * r2) * wG;
    normal = normalize(abs(det) * normal - grad);
  }
#endif`);
  };
  mat.customProgramCacheKey = () => 'suolo-mondo';
  return mat;
}

// ─── Colore del blocco cotto in una texture (prestazioni, docs/PRESTAZIONI.md passo 3) ───────────────────
// Misura sulla scheda di riferimento (Intel UHD 730): lo shader del suolo costava 16,7 ms su 24,7 per fotogramma, con
// 20–30 letture di rumore per pixel. Al caricamento della Scena il blocco si disegna una volta dall'alto, senza luce,
// in una texture di LATO_COTTO² (circa 1 m per pixel su 2 km) con tutto il colore (rumori, roccia, neve, lettiera,
// chiazze); poi il materiale del blocco passa alla modalità SUOLO_COTTO: una lettura per pixel. Restano calcolati al
// momento le ombre finte della vegetazione (si spostano col sole) e il micro-rilievo della normale vicino alla camera.
// Da lontano le mipmap fanno il lavoro che faceva lo spegnimento delle ottave.
const LATO_COTTO = 2048;

/**
 * Cuoce il colore del blocco e passa il suo materiale alla modalità cotta. Da chiamare dopo createTerrain del mondo
 * generato (serve il renderer). Restituisce i ms impiegati, o null se il terreno non ha il materiale del suolo.
 */
export function cuociSuolo(renderer, terrain) {
  const sup = terrain?.mesh?.getObjectByName('terreno-superficie');
  return sup ? cuociMesh(renderer, sup, terrain.half, LATO_COTTO) : null;
}

/**
 * Cuoce il colore di una mesh con materialeSuolo (blocco o anello dell'orizzonte) in una texture quadrata di `lato` px
 * che copre ±half (coordinate dell'oggetto), poi il materiale passa a SUOLO_COTTO. Restituisce i ms.
 */
function cuociMesh(renderer, sup, half, lato, dentro = []) {
  const mat = sup?.material;
  if (!mat?.userData?.uniformi?.uCotto) return null;
  const t0 = performance.now();
  const rt = new THREE.WebGLRenderTarget(lato, lato, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  rt.texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  // Materiale di cottura: lo stesso shader con SUOLO_CUOCI (dettaglio pieno, colore senza luce, niente nebbia).
  // (un materiale nuovo, non mat.clone(): clone copierebbe userData via JSON, texture comprese)
  const materialeCottura = (m) => {
    const c = new THREE.MeshLambertMaterial();
    c.onBeforeCompile = m.onBeforeCompile;     // stesse uniformi (chiusura di materialeSuolo)
    c.customProgramCacheKey = () => 'suolo-mondo-cuoci';
    c.defines = { ...(m.defines || {}), SUOLO_CUOCI: '' };
    c.fog = false;
    c.depthTest = false;
    c.depthWrite = false;
    return c;
  };
  const scena = new THREE.Scene(), usati = [];
  // Stessa matrice del mondo (vMondo come nel gioco); la camera inquadra ±half attorno all'origine dell'oggetto, che è
  // quella delle coordinate di vLocCotto. `dentro`: le mesh nel foro (anelli interni, blocco), disegnate prima, così
  // al bordo interno dell'anello le mipmap non mescolano il nero del foro (linee scure lungo le giunture).
  for (const m of [...dentro, sup]) {
    if (!m?.material?.onBeforeCompile) continue;
    const c = materialeCottura(m.material);
    usati.push(c);
    m.updateWorldMatrix(true, false);
    const copia = new THREE.Mesh(m.geometry, c);
    copia.matrixAutoUpdate = false;
    copia.matrix.copy(m.matrixWorld);
    scena.add(copia);
  }
  const ox = sup.matrixWorld.elements[12], oz = sup.matrixWorld.elements[14];
  // Vista dall'alto: destra = +x, alto = −z (quindi v = 0,5 − z / lato, come legge SUOLO_COTTO).
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 2e6);
  cam.position.set(ox, 1e6, oz);
  cam.up.set(0, 0, -1);
  cam.lookAt(ox, 0, oz);
  const prima = renderer.getRenderTarget(), autoClear = renderer.autoClear;
  renderer.autoClear = true;
  renderer.setRenderTarget(rt);
  renderer.render(scena, cam);
  renderer.setRenderTarget(prima);
  renderer.autoClear = autoClear;
  tieniCottura(usati);
  // La texture appartiene al materiale del suo blocco: si libera con lui (dispose del materiale) o se lo stesso blocco
  // si ricuoce. Non al blocco successivo: con il blocco che segue il cavaliere (M7 passo 9) il nuovo si cuoce mentre
  // il vecchio è ancora in vista.
  if (mat.userData.rtCotto) mat.userData.rtCotto.dispose();
  else mat.addEventListener('dispose', () => mat.userData.rtCotto?.dispose());
  mat.userData.rtCotto = rt;
  mat.userData.uniformi.uCotto.value = rt.texture;
  mat.userData.uniformi.uMezzo.value = half;
  mat.defines = { ...(mat.defines || {}), SUOLO_COTTO: '' };
  mat.needsUpdate = true;
  return performance.now() - t0;
}

/**
 * Scatti al cambio di blocco (docs/PRESTAZIONI.md, «Programmi della cottura»): three.js butta un programma quando nessun
 * materiale lo usa più. Liberando ogni materiale di cottura subito dopo il disegno, la cottura seguente ricompilava tutto,
 * in modo sincrono, nei fotogrammi della preparazione del blocco (12–15 programmi a cambio). Si tiene vivo l'ultimo
 * materiale di ogni variante (combinazione di define, al più 4–5) e si libera quello di prima solo dopo il disegno con il
 * nuovo: i programmi restano in cache.
 */
const cotturaTenuti = new Map();
function tieniCottura(usati) {
  for (const c of usati) {
    const chiave = Object.keys(c.defines).sort().join(',');
    const prima = cotturaTenuti.get(chiave);
    cotturaTenuti.set(chiave, c);
    if (prima && prima !== c) prima.dispose();
  }
}

/**
 * Prestazioni (misura dell'utente alla partenza in montagna: anelli 4,3 ms di GPU, terreno in tutto 8,0 su 4,5): il
 * colore degli anelli dell'orizzonte si cuoce come quello del blocco, una texture per anello (mesh con
 * userData.raggio, ciascuna col suo materiale). Un anello per passo (generatore). Restituisce i ms totali.
 */
export function* cuociOrizzonteAPezzi(renderer, orizzonte, terrain = null) {
  let ms = 0;
  const dentro = [terrain?.mesh?.getObjectByName('terreno-superficie')].filter(Boolean);
  const anelli = (orizzonte?.oggetto?.children ?? []).filter((m) => m.userData?.raggio)
    .sort((a, b) => a.userData.raggio - b.userData.raggio);
  for (const m of anelli) {
    ms += cuociMesh(renderer, m, m.userData.raggio, m.userData.raggio <= 6000 ? LATO_COTTO : LATO_COTTO / 2, dentro) || 0;
    dentro.push(m);
    yield 'cottura orizzonte';
  }
  return ms;
}

/** Contenitore degli strati di coloreMondo (da riusare). */
export function nuoviStrati() {
  return { base: new THREE.Color(), roccia: 0, neve: 0, variazione: 1, tono: 0 };
}

/**
 * Superficie del mondo generato: colori e normali per vertice (lisce), triangoli come buildSurface (diagonale
 * NE–SO), quindi getHeight combacia. `colore` lavora in coordinate del mondo: centro del blocco + locali.
 */
function* buildSurfaceMondo(heights, cols, rows, cell, half, colore, centro, maglia = null) {
  const n = cols * rows;
  const H = (c, r) => heights[Math.min(Math.max(r, 0), rows - 1) * cols + Math.min(Math.max(c, 0), cols - 1)];
  const nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const bas = new Float32Array(n * 3), str = new Float32Array(n * 4), S = nuoviStrati();
  const tmp = new THREE.Color();
  const cx = centro ? centro.x : 0, cz = centro ? centro.z : 0;
  // Il colore usa la pendenza su ~60 m (come l'orizzonte vicino): con quella fine il blocco veniva più roccioso
  // dei dintorni e si vedeva il riquadro. La luce usa le normali fini.
  const k = Math.max(1, Math.round(COLORI_MONDO.scalaPendenza / (2 * cell)));
  const kOmbre = OMBRE_RILIEVO.raggi.map(([m, peso]) => [Math.max(1, Math.round(m / cell)), peso]);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const sx = (H(c + k, r) - H(c - k, r)) / (2 * k * cell), sz = (H(c, r + k) - H(c, r - k)) / (2 * k * cell);
      // Luce: normali fini, che verso il bordo del blocco passano a quelle su ~60 m dell'orizzonte (niente riquadro).
      const bordo = smoothstep(half - 600, half, Math.max(Math.abs(c * cell - half), Math.abs(r * cell - half)));
      let fx = (H(c + 1, r) - H(c - 1, r)) / (2 * cell), fz = (H(c, r + 1) - H(c, r - 1)) / (2 * cell);
      // Pareti lisce: sul ripido la normale da ±2 celle (le pareti a gradoni di una cella davano luce a fette).
      const wL = smoothstep(PARETI_LISCE.larga[0], PARETI_LISCE.larga[1], Math.hypot(fx, fz));
      if (wL > 0) {
        fx += ((H(c + 2, r) - H(c - 2, r)) / (4 * cell) - fx) * wL;
        fz += ((H(c, r + 2) - H(c, r - 2)) / (4 * cell) - fz) * wL;
      }
      const gx = fx * (1 - bordo) + sx * bordo;
      const gz = fz * (1 - bordo) + sz * bordo;
      const l = Math.hypot(gx, 1, gz);
      nor[i * 3] = -gx / l; nor[i * 3 + 1] = 1 / l; nor[i * 3 + 2] = -gz / l;
      const pend = Math.atan(Math.hypot(sx, sz)) * 180 / Math.PI;
      colore(tmp, cx - half + c * cell, cz - half + r * cell, heights[i], pend, S);
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
      bas[i * 3] = S.base.r; bas[i * 3 + 1] = S.base.g; bas[i * 3 + 2] = S.base.b;
      str[i * 4] = S.roccia; str[i * 4 + 1] = S.neve; str[i * 4 + 2] = S.variazione; str[i * 4 + 3] = S.tono;
      {
        // Ombre del rilievo (riscontro dell'utente: «nei dirupi non esistono ombre», a mezzogiorno pareti e prati chiari
        // uguali). Senza ombre portate, nel colore (quindi cotto: nessun costo per fotogramma):
        // - occlusione finta: quanto il punto sta sotto (fondi di valle, gole, piedi delle pareti: più scuri) o sopra
        //   (creste: più chiare) la media dei dintorni, a due scale (OMBRE_RILIEVO.raggi);
        // - pareti: più scure con la pendenza fine, da `pareti[0]` a `pareti[1]` gradi.
        // Sfuma verso il bordo del blocco (gli anelli non lo hanno: niente riquadro).
        const O = OMBRE_RILIEVO, h0 = heights[i];
        let dz = 0;
        for (const [kv, peso] of kOmbre) {
          const media = (H(c + kv, r) + H(c - kv, r) + H(c, r + kv) + H(c, r - kv)
            + H(c + kv, r + kv) + H(c - kv, r - kv) + H(c + kv, r - kv) + H(c - kv, r + kv)) / 8;
          dz += peso * (media - h0);
        }
        const pFine = Math.atan(Math.hypot(fx, fz)) * 180 / Math.PI;
        let f = 1 - O.conca * smoothstep(O.sotto[0], O.sotto[1], dz) + O.cresta * smoothstep(O.sopra[0], O.sopra[1], -dz);
        f *= 1 - O.parete * smoothstep(O.pareti[0], O.pareti[1], pFine);
        f = 1 + (f - 1) * (1 - bordo);
        for (let q = 0; q < 3; q++) { col[i * 3 + q] *= f; bas[i * 3 + q] *= f; }
        str[i * 4 + 2] *= f;
      }
    }
    if (r % RIGHE_PEZZO === RIGHE_PEZZO - 1) yield;
  }
  const pos = new Float32Array(n * 3);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      pos[i * 3] = -half + c * cell; pos[i * 3 + 1] = heights[i]; pos[i * 3 + 2] = -half + r * cell;
    }
  }
  if (maglia) {
    const fini = magliaFine(maglia, pos, nor, col, bas, str, cols, cell, half);
    yield;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fini.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(fini.nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(fini.col, 3));
    geo.setAttribute('base', new THREE.BufferAttribute(fini.bas, 3));
    geo.setAttribute('strati', new THREE.BufferAttribute(fini.str, 4));
    geo.setIndex(new THREE.BufferAttribute(fini.indici, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const m = new THREE.Mesh(geo, materialeSuolo(cx, cz, half));
    m.name = 'terreno-superficie';
    m.userData.extra = fini.extra;
    return m;
  }
  const indici = new Uint32Array((cols - 1) * (rows - 1) * 6);
  let o = 0;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      indici[o++] = a; indici[o++] = d; indici[o++] = b;      // NO: a, d, b
      indici[o++] = b; indici[o++] = d; indici[o++] = e;      // SE: b, d, e
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('base', new THREE.BufferAttribute(bas, 3));
  geo.setAttribute('strati', new THREE.BufferAttribute(str, 4));
  geo.setIndex(new THREE.BufferAttribute(indici, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  const m = new THREE.Mesh(geo, materialeSuolo(cx, cz, half));
  m.name = 'terreno-superficie';
  return m;
}

/**
 * Maglia con le celle fini (js/mondo/scena.js, MAGLIA_FINE): i vertici della griglia grossa restano i primi (stessi
 * indici: suolo e campi della vegetazione li leggono così), poi i vertici fini e i centri dei ventagli. Celle fini:
 * N×N celle piccole con la stessa diagonale; celle grosse accanto a una fine: ventaglio dal centro (sulla diagonale) ai
 * vertici del contorno, compresi quelli fini del lato comune. Colori e strati dei vertici nuovi interpolati dalla cella
 * grossa; normali dalla maglia disegnata (anche agli angoli delle celle fini). `extra`: cella e (u, v) di ogni vertice
 * nuovo, per estendere gli altri attributi (estendiVertici).
 */
function magliaFine(M, pos0, nor0, col0, bas0, str0, cols, cell, half) {
  const F = M.fine, N = F.N, V = N + 1, m = cols - 1, n0 = cols * cols, fp = cell / N, fl = m * N + 1;
  const P = [], C = [], U = [], W = [], idx = new Map();
  const aggiungi = (c, r, u, v, y) => { P.push(-half + (c + u) * cell, y, -half + (r + v) * cell); C.push(c); U.push(u); W.push(v); return n0 + C.length - 1; };
  C.r = [];
  const vertice = (gx, gz, y) => {
    if (gx % N === 0 && gz % N === 0) return (gz / N) * cols + gx / N;
    const k = gz * fl + gx;
    let j = idx.get(k);
    if (j === undefined) {
      const c = Math.min(Math.floor(gx / N), m - 1), r = Math.min(Math.floor(gz / N), m - 1);
      j = aggiungi(c, r, gx / N - c, gz / N - r, y); C.r.push(r);
      idx.set(k, j);
    }
    return j;
  };
  const indici = [];
  const tri = (a, b, c) => {                         // stesso verso dei triangoli grossi (a, d, b)
    const ax = a < n0 ? pos0[a * 3] : P[(a - n0) * 3], az = a < n0 ? pos0[a * 3 + 2] : P[(a - n0) * 3 + 2];
    const bx = b < n0 ? pos0[b * 3] : P[(b - n0) * 3], bz = b < n0 ? pos0[b * 3 + 2] : P[(b - n0) * 3 + 2];
    const cx = c < n0 ? pos0[c * 3] : P[(c - n0) * 3], cz = c < n0 ? pos0[c * 3 + 2] : P[(c - n0) * 3 + 2];
    if ((bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0) indici.push(a, c, b); else indici.push(a, b, c);
  };
  const H = M.heights, Pc = { n: 0, t: new Float64Array(24), u: new Float64Array(24), v: new Float64Array(24), h: new Float64Array(24) };
  const angoli = new Set(), ventagli = new Set();
  for (let r = 0; r < m; r++) {
    for (let c = 0; c < m; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1, q = F.mappa[r * m + c];
      if (q >= 0) {                                    // cella fine
        angoli.add(a); angoli.add(b); angoli.add(d); angoli.add(e);
        const o = q * V * V, iv = new Int32Array(V * V);
        for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) iv[y * V + x] = vertice(c * N + x, r * N + y, F.h[o + y * V + x]);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const A = iv[y * V + x], B = iv[y * V + x + 1], D = iv[(y + 1) * V + x], E = iv[(y + 1) * V + x + 1];
          indici.push(A, D, B, B, D, E);
        }
        continue;
      }
      if (perimetroCella(F, m, r, c, H[a], H[b], H[d], H[e], Pc)) {      // ventaglio
        const centro = aggiungi(c, r, 0.5, 0.5, (H[b] + H[d]) / 2); C.r.push(r);
        ventagli.add(a); ventagli.add(b); ventagli.add(d); ventagli.add(e);
        const iv = [];
        for (let k = 0; k < Pc.n; k++) {
          const u = Pc.u[k], v = Pc.v[k];
          iv.push((u === 0 || u === 1) && (v === 0 || v === 1) ? (r + v) * cols + c + u : vertice(Math.round((c + u) * N), Math.round((r + v) * N), Pc.h[k]));
        }
        for (let k = 0; k < iv.length; k++) tri(centro, iv[k], iv[(k + 1) % iv.length]);
        continue;
      }
      indici.push(a, d, b, b, d, e);
    }
  }
  const nx = C.length, tot = n0 + nx;
  const pos = new Float32Array(tot * 3), nor = new Float32Array(tot * 3), col = new Float32Array(tot * 3), bas = new Float32Array(tot * 3), str = new Float32Array(tot * 4);
  pos.set(pos0); nor.set(nor0); col.set(col0); bas.set(bas0); str.set(str0);
  pos.set(P, n0 * 3);
  const extra = { c: Int32Array.from(C), r: Int32Array.from(C.r), u: Float32Array.from(U), v: Float32Array.from(W) };
  const bil = (A, k, j, q) => {
    const i = extra.r[j] * cols + extra.c[j], u = extra.u[j], v = extra.v[j];
    return (A[i * k + q] * (1 - u) + A[(i + 1) * k + q] * u) * (1 - v) + (A[(i + cols) * k + q] * (1 - u) + A[(i + cols + 1) * k + q] * u) * v;
  };
  const normale = (i, x, z) => {
    const gx = (quotaMaglia(M, x + fp, z) - quotaMaglia(M, x - fp, z)) / (2 * fp);
    const gz = (quotaMaglia(M, x, z + fp) - quotaMaglia(M, x, z - fp)) / (2 * fp);
    const l = Math.hypot(gx, 1, gz);
    nor[i * 3] = -gx / l; nor[i * 3 + 1] = 1 / l; nor[i * 3 + 2] = -gz / l;
  };
  for (let j = 0; j < nx; j++) {
    const i = n0 + j;
    for (let q = 0; q < 3; q++) { col[i * 3 + q] = bil(col0, 3, j, q); bas[i * 3 + q] = bil(bas0, 3, j, q); }
    for (let q = 0; q < 4; q++) str[i * 4 + q] = bil(str0, 4, j, q);
    normale(i, P[j * 3], P[j * 3 + 2]);
  }
  for (const i of angoli) normale(i, pos[i * 3], pos[i * 3 + 2]);
  // Raccordo (segnalato dall'utente: «blocchi a triangolo o a cuneo di chiaroscuro, scuri e netti» lungo le strade):
  // i triangoli fini e del ventaglio sopra ~40° prendevano la luce della faccia (PARETI), uno sì e il vicino no. Nei
  // vertici del raccordo (nuovi e angoli delle celle fini e dei ventagli) la normale è la media per area delle facce
  // che li toccano, e la sua lunghezza 2 dice allo shader di non usare la faccia (vPareti 0, sfuma sulla cella accanto).
  const racc = new Uint8Array(tot);
  for (let i = n0; i < tot; i++) racc[i] = 1;
  for (const i of angoli) racc[i] = 1;
  for (const i of ventagli) racc[i] = 1;
  const somma = new Float64Array(tot * 3);
  for (let t = 0; t < indici.length; t += 3) {
    const a = indici[t], b = indici[t + 1], c = indici[t + 2];
    if (!(racc[a] || racc[b] || racc[c])) continue;
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    if (y < 0) { x = -x; y = -y; z = -z; }
    somma[a * 3] += x; somma[a * 3 + 1] += y; somma[a * 3 + 2] += z;
    somma[b * 3] += x; somma[b * 3 + 1] += y; somma[b * 3 + 2] += z;
    somma[c * 3] += x; somma[c * 3 + 1] += y; somma[c * 3 + 2] += z;
  }
  for (let i = 0; i < tot; i++) {
    if (!racc[i]) continue;
    const l = Math.hypot(somma[i * 3], somma[i * 3 + 1], somma[i * 3 + 2]) / 2;
    if (l > 0) for (let q = 0; q < 3; q++) nor[i * 3 + q] = somma[i * 3 + q] / l;
  }
  return { pos, nor, col, bas, str, indici: Uint32Array.from(indici), extra };
}

// ─── Mesh della superficie ──────────────────────────────────────────────

function buildSurface(heights, cols, rows, cell, half, minElev, maxElev) {
  const triCount = (cols - 1) * (rows - 1) * 2;
  const pos = new Float32Array(triCount * 9);
  const nor = new Float32Array(triCount * 9);
  const col = new Float32Array(triCount * 9);
  const range = Math.max(maxElev - minElev, 1);
  const tmp = new THREE.Color();
  let o = 0;

  // Pendenza "di zona" per vertice (differenze centrali su 2 celle): il colore segue i versanti
  // e non il rumore della singola faccia, che darebbe macchie a quadretti.
  const H = (c, r) => heights[Math.min(Math.max(r, 0), rows - 1) * cols + Math.min(Math.max(c, 0), cols - 1)];
  const zona = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const gx = (H(c + 1, r) - H(c - 1, r)) / (2 * cell);
      const gz = (H(c, r + 1) - H(c, r - 1)) / (2 * cell);
      zona[r * cols + c] = Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
    }
  }

  // Scrive un triangolo (vertici in senso antiorario visti dall'alto) con normale e colore della faccia.
  function tri(x0, y0, z0, x1, y1, z1, x2, y2, z2, slope, seed) {
    const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
    const vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const t = ((y0 + y1 + y2) / 3 - minElev) / range;
    faceColor(tmp, t, slope, seed);

    pos.set([x0, y0, z0, x1, y1, z1, x2, y2, z2], o);
    for (let k = 0; k < 9; k += 3) {
      nor[o + k] = nx; nor[o + k + 1] = ny; nor[o + k + 2] = nz;
      col[o + k] = tmp.r; col[o + k + 1] = tmp.g; col[o + k + 2] = tmp.b;
    }
    o += 9;
  }

  for (let r = 0; r < rows - 1; r++) {
    const z0 = -half + r * cell, z1 = z0 + cell;
    for (let c = 0; c < cols - 1; c++) {
      const x0 = -half + c * cell, x1 = x0 + cell;
      const a = heights[r * cols + c], b = heights[r * cols + c + 1];
      const d = heights[(r + 1) * cols + c], e = heights[(r + 1) * cols + c + 1];
      const za = zona[r * cols + c], zb = zona[r * cols + c + 1];
      const zd = zona[(r + 1) * cols + c], ze = zona[(r + 1) * cols + c + 1];
      tri(x0, a, z0, x0, d, z1, x1, b, z0, (za + zd + zb) / 3, hash2(c, r * 2, 7));       // NO: a, d, b
      tri(x1, b, z0, x0, d, z1, x1, e, z1, (zb + zd + ze) / 3, hash2(c, r * 2 + 1, 7));   // SE: b, d, e
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'terreno-superficie';
  return m;
}

const smooth = (e0, e1, x) => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
};

// Colore di una faccia: altitudine relativa t (0 = punto più basso, 1 = più alto) e pendenza di zona in gradi.
function faceColor(out, t, slope, rnd) {
  // prato: dal fondovalle ai crinali
  if (t < 0.5) out.copy(COL.fondovalle).lerp(COL.prato, smooth(0, 0.5, t));
  else out.copy(COL.prato).lerp(COL.pratoAlto, smooth(0.5, 1, t));
  // versanti ripidi → bosco; ripidissimi → roccia/argilla (calanchi)
  out.lerp(COL.bosco, smooth(PENDENZA_BOSCO[0], PENDENZA_BOSCO[1], slope));
  out.lerp(COL.roccia, smooth(PENDENZA_ROCCIA[0], PENDENZA_ROCCIA[1], slope));
  out.multiplyScalar(1 + (rnd * 2 - 1) * VARIAZIONE_FACCIA);
}

/**
 * Colore di una faccia di terreno anche fuori dal blocco (es. l'orizzonte, orizzonte.js), con la stessa
 * scala del blocco: quota relativa al suo minimo e massimo (limitata a 0…1) e pendenza in gradi.
 */
export function coloreTerreno(out, quota, pendenza, rnd, minElev, maxElev) {
  const t = Math.min(Math.max((quota - minElev) / Math.max(maxElev - minElev, 1), 0), 1);
  faceColor(out, t, pendenza, rnd);
  return out;
}

// ─── Lati del blocco di terreno ─────────────────────────────────────────
// Pareti verticali dal bordo della superficie fino a una base comune: viste da lontano,
// l'area sembra un plastico invece di un foglio sottile sospeso.

function buildSkirt(heights, cols, rows, cell, half, baseY) {
  const edges = [
    { n: cols, p: (i) => [-half + i * cell, heights[i], -half] },                                   // nord
    { n: cols, p: (i) => [-half + i * cell, heights[(rows - 1) * cols + i], half] },                // sud
    { n: rows, p: (i) => [-half, heights[i * cols], -half + i * cell] },                            // ovest
    { n: rows, p: (i) => [half, heights[i * cols + cols - 1], -half + i * cell] },                  // est
  ];
  const pos = [];
  for (const { n, p } of edges) {
    for (let i = 0; i < n - 1; i++) {
      const [x0, y0, z0] = p(i), [x1, y1, z1] = p(i + 1);
      pos.push(x0, y0, z0, x0, baseY, z0, x1, y1, z1);
      pos.push(x1, y1, z1, x0, baseY, z0, x1, baseY, z1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: COL.bordo, side: THREE.DoubleSide, flatShading: true });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'terreno-bordo';
  return m;
}

// ─── Fallback procedurale ───────────────────────────────────────────────

// Hash deterministico 2D → [0, 1)
function hash2(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Value noise 2D con interpolazione smoothstep, in [0, 1)
function valueNoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// Colline simili all'entroterra marchigiano: quote ~40–230 m.
function proceduralHeights(meta) {
  const { cols, rows, cellSize } = meta;
  const ottave = [[900, 75], [420, 32], [190, 12], [80, 4]];   // [lunghezza d'onda m, ampiezza m]
  const h = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellSize, z = r * cellSize;
      let y = 130;
      ottave.forEach(([w, amp], i) => { y += (valueNoise(x / w, z / w, 11 + i) * 2 - 1) * amp; });
      h[r * cols + c] = Math.max(y, 20);
    }
  }
  return h;
}

// ─── Suolo: terreno + strutture ─────────────────────────────────────────

/**
 * Suolo calpestabile: il terreno naturale, sostituito dove serve da superfici costruite
 * (terrapieno del cortile, rampe, più avanti pavimenti). Stessa interfaccia del terreno,
 * così cavaliere e camera non distinguono tra i due.
 * @param {object} terrain  oggetto restituito da loadTerrain
 * @param {Array<{quotaSuolo:(x:number, z:number) => (number|null)}>} strutture
 * @param {Array<{quotaOstacoli:(x:number, z:number) => (number|null)}>} [sopra] oggetti bassi su cui si sale
 *   (rocce sotto il mezzo metro: gradini): la loro sommità vale come suolo se è più alta.
 */
export function componiSuolo(terrain, strutture, sopra = []) {
  function costruita(x, z) {
    for (const s of strutture) {
      const h = s.quotaSuolo(x, z);
      if (h !== null) return h;
    }
    return null;
  }
  function getHeight(x, z) {
    const c = costruita(x, z);
    let h = c !== null ? c : terrain.getHeight(x, z);
    for (const o of sopra) {
      const t = o.quotaOstacoli(x, z);
      if (t !== null && t > h) h = t;
    }
    return h;
  }
  /** Pendenza del solo terreno naturale (0 sulle superfici costruite): per le pareti, che i gradini non sono. */
  function getSlopeNaturale(x, z) {
    return costruita(x, z) === null ? terrain.getSlope(x, z) : 0;
  }
  function getSlope(x, z) {
    if (costruita(x, z) === null && !sopra.some((o) => o.quotaOstacoli(x, z) !== null)) return terrain.getSlope(x, z);
    const e = 0.3;
    const gx = (getHeight(x + e, z) - getHeight(x - e, z)) / (2 * e);
    const gz = (getHeight(x, z + e) - getHeight(x, z - e)) / (2 * e);
    return Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
  }
  return { ...terrain, terreno: terrain, getHeight, getSlope, getSlopeNaturale };
}
