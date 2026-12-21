// Knight Dawn — minimappa delle Scene (richiesta dell'utente, novembre 2026).
// In basso a destra, durante il gioco di persona: il mondo visto dall'alto attorno al cavaliere, nord in alto.
// Disegnata su una tela 2D (nessun costo per la scena 3D): sotto la Carta del mondo (1 pixel per km, colori
// «naturali»), sopra il rilievo fine della zona calcolato con la stessa funzione del terreno delle Scene (quotaFinale),
// a pezzi (1,5 ms per fotogramma, 3 allargata) e solo quando serve; poi fiumi, strade, luoghi e siti come nella vista della Carta.
// Zoom: rotella sopra la minimappa, + e − (tastiera o pulsanti). N fa il giro icona → piccola → allargata → icona
// (⤢ alterna piccola e allargata); allargata, un clic porta il cavaliere lì (SOLO per le prove, finché non c'è il
// viaggio vero).
// Prestazioni [regola decisa con l'utente, novembre 2026; docs/ESPLORAZIONE_3D.md, «Minimappa»]: la minimappa
// rappresenta il mondo, non lo riproduce alla definizione della Carta a tutto schermo (M). Il dettaglio dipende dallo
// zoom (MINIMAPPA.dettaglio) e tutto ciò che non si muove col cavaliere (terreno, acque, strade, segni, nebbia) sta in
// un fondo in cache, rifatto solo quando lo spostamento esce dal suo margine o cambia ciò che contiene: girandosi si
// ridisegnano solo il fondo spostato, il cavallo e la freccia. Ridotta a icona non fa nessun lavoro.

import { quotaFinale, livelloLago, percorsiFiumi } from '../mondo/scena.js';
import { percorsiStrade, STRADE } from '../mondo/strade.js';
import { derivaSeme } from '../mondo/rumore.js';
import { SITI_MINORI } from '../mondo/siti.js';
import { ACQUA } from '../mondo/carta.js';
import { SEGNI, segnoDiEdificio } from './interfaccia.js';
import {
  disegnaRilievo, coloreNaturale, segnoSito, tinta, LUCE, LAGO, MARE_BASSO, MARE_FONDO, COLORE_FIUME,
  COLORE_STRADA, COLORE_SENTIERO, STILE_STRADE, STRADE_ZOOM, COLORE_CAVALIERE, CLASSI_ROCCA, TIPI_LUOGO,
  mascheraNebbia, disegnaNebbia, disegnaScorto, piantaLuogo, disegnaPercorso, disegnaPercorsoAlt, disegnaAggancio, disegnaTappe, metaVicina, AGGANCIO_PX, acquaNelPunto,
} from './cartaVista.js';

export const MINIMAPPA = {
  lato: 210,                                   // px (CSS) della minimappa piccola
  grande: { altezza: 0.7, larghezza: 0.45 },   // allargata: lato = min(70 % dell'altezza, 45 % della larghezza)
  nastro: 26,                                  // px: il nastro del diario sporge sotto il riquadro
  // Trascinamento: oltre `sogliaPx` px è uno spostamento, non un clic; la vista torna sul cavaliere dopo `ritornoMs` ms senza
  // trascinare; al più `massimo` m (o 4 viste) dal cavaliere.
  trascina: { sogliaPx: 5, ritornoMs: 5000, massimo: 5000 },
  // Metri per pixel (CSS): un livello di zoom per valore. Piccola a 4 m/px = ~840 m di lato.
  zoom: [0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256],
  zoomIniziale: 3,
  // Livelli di dettaglio per lato della vista (m): fino a `vicino` rilievo fine, tutte le strade e i siti; fino a
  // `medio` rilievo fine, strade senza sentieri, siti; oltre solo colore dei biomi della Carta (senza ombreggiatura),
  // acque, strade maestre semplificate e luoghi principali (rocche, città, monasteri).
  dettaglio: { vicino: 3000, medio: 15000 },
  // Rilievo fine: un campione ogni `pixel` px (CSS); la finestra calcolata è `margine` volte la vista, così si cammina
  // a lungo prima di ricalcolare. Lavoro per fotogramma: `budget` ms (allargata: `budgetGrande`).
  fine: { pixel: 2, pixelGrande: 3, margine: 1.6, margineGrande: 1.3, passoMin: 3, budget: 1.5, budgetGrande: 3,
    esagerazione: 2 },
  ridisegnoMs: 40, ridisegnoMsGrande: 80,      // al massimo ~25 ridisegni al secondo (allargata ~12)
  // Fondo in cache: sborda di `margine` volte il lato per parte; mentre il rilievo fine si calcola si rifà al più ogni
  // `progressoMs`. Linee: punti più vicini di `semplifica` pixel si saltano.
  // `nebbiaMs`: la nebbia della conoscenza (Storia) cambia camminando; il fondo si rifà per lei al più ogni tanto.
  fondo: { margine: 0.25, progressoMs: 250, nebbiaMs: 1000 },
  semplifica: 1.5,
};
const STATI = ['icona', 'piccola', 'grande'];

const COLORE_CAVALLO = '#6b4a2a';

// ─── Pianta del luogo (deciso dall'utente, 07/12/2026) ───
// Fra le mura di un borgo, di una rocca o di un monastero la minimappa passa da sola alla pianta del luogo e torna al
// mondo uscendo. Mura con torri e porte, tutte le vie (vicoli più sottili, e le strade del mondo dentro le mura) e piazza (niente case), gli edifici con cui si parla come segni,
// solo dopo averli scoperti; la meta dell'incarico; il cavaliere. La pianta (dati in m del mondo) la prepara main.js.
// Disegno in cache su una tela a parte, rifatto solo a ogni cambio (scoperta, meta, zoom, misura): a ogni ridisegno
// solo il blocco della tela, freccia e cavallo. Allargata: ogni segno con la sua etichetta, senza sovrapposizioni.
export const PIANTA = {
  margine: 0.08,                 // dell'inquadratura, per parte
  zoom: [1, 2, 3],               // ingrandimenti sull'inquadratura intera (+ e −), attorno al cavaliere
  latoMax: 3000,                 // px: oltre, l'ingrandimento si ferma (tela in cache)
  colori: { fondo: '#e9dcbc', dentro: '#d9c8a0', cortile: '#cfc6b4', mura: '#5a4630', porta: '#a3402a', via: '#c09a5a',
    viaBordo: '#8a6a3a', piazza: '#efd9a4', rampa: '#7a6040', segno: '#fbf4e2', bordoSegno: '#5a4630', glifo: '#3c2a18',
    meta: '#d8a828', testo: '#3c2a18' },
};
// Segni degli edifici: il vocabolario unico del gioco (interfaccia.js, SEGNI e segnoDiEdificio; tracciati 24×24).
const _tracciati = new Map();                 // nome → [Path2D del tratto, Path2D pieno] (fatti una volta)
function tracciati(nome) {
  if (!_tracciati.has(nome)) {
    const [t, p] = SEGNI[nome] ?? SEGNI.porta;
    _tracciati.set(nome, [t ? new Path2D(t) : null, p ? new Path2D(p) : null]);
  }
  return _tracciati.get(nome);
}
/** Il segno di un edificio: dischetto chiaro bordato con il segno del gioco (SEGNI), raggio m px. */
export function segnoEdificio(g, glifo, x, y, m, dpr = 1) {
  const C = PIANTA.colori;
  g.save();
  g.fillStyle = C.segno; g.strokeStyle = C.bordoSegno; g.lineWidth = 1.2 * dpr;
  g.beginPath(); g.arc(x, y, m, 0, Math.PI * 2); g.fill(); g.stroke();
  const [tratto, pieno] = tracciati(glifo), k = m * 1.45 / 24;   // il riquadro 24×24 dentro il dischetto
  g.translate(x - 12 * k, y - 12 * k); g.scale(k, k);
  g.strokeStyle = g.fillStyle = C.glifo; g.lineCap = 'round'; g.lineJoin = 'round';
  g.lineWidth = Math.max(1.75, 1.1 * dpr / k);
  if (pieno) g.fill(pieno);
  if (tratto) g.stroke(tratto);
  g.restore();
}
// Etichette della pianta: per ogni segno si prova una posizione attorno (destra, sinistra, sopra, sotto, diagonali),
// poi più lontano con un filo verso il segno; vale la prima che non tocca segni, etichette già messe e bordo della tela.
const ETICHETTE = { passi: 4, scarto: 3, filo: 2 };   // anelli di prova, px CSS di aria attorno al testo, da quale anello il filo
/** Scrive le etichette di `voci` ({a, c, r, y0, y1, testo, meta}: segno in (a, c) di raggio r, ingombro da y0 a y1) in px della tela larga L × A, senza sovrapposizioni. */
function etichette(g, voci, L, A, dpr) {
  const aria = ETICHETTE.scarto * dpr, h = 14 * dpr;
  g.save();
  g.font = `${Math.round(11 * dpr)}px Georgia, serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
  const ostacoli = voci.map((v) => ({ x0: v.a - v.r, y0: v.y0, x1: v.a + v.r, y1: v.y1 }));
  const tocca = (q) => q.x0 < 0 || q.y0 < 0 || q.x1 > L || q.y1 > A
    || ostacoli.some((o) => q.x0 < o.x1 + aria && q.x1 > o.x0 - aria && q.y0 < o.y1 + aria && q.y1 > o.y0 - aria);
  const ordine = voci.map((v, i) => i).sort((i, j) => (voci[j].meta ? 1 : 0) - (voci[i].meta ? 1 : 0));
  for (const i of ordine) {
    const v = voci[i], w = g.measureText(v.testo).width, d0 = v.r + 4 * dpr;
    let preso = null;
    for (let k = 1; k <= ETICHETTE.passi && !preso; k++) {
      const d = d0 + (k - 1) * (h + aria);
      // centro del riquadro rispetto al segno: destra, sinistra, sopra, sotto, poi le diagonali
      const prove = [[d + w / 2, 0], [-d - w / 2, 0], [0, -d - h / 2], [0, d + h / 2],
        [d + w / 2, -d * 0.8], [-d - w / 2, -d * 0.8], [d + w / 2, d * 0.8], [-d - w / 2, d * 0.8]];
      for (const [dx, dy] of prove) {
        const cx = v.a + dx, cy = v.c + dy, q = { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 };
        if (!tocca(q)) { preso = { q, cx, cy, filo: k >= ETICHETTE.filo }; break; }
      }
    }
    if (!preso) continue;                     // nessun posto libero: meglio senza etichetta che sovrapposta
    ostacoli.push(preso.q);
    const { q } = preso;
    if (preso.filo) {
      const fx = Math.max(q.x0, Math.min(q.x1, v.a)), fy = Math.max(q.y0, Math.min(q.y1, v.c));
      const L2 = Math.hypot(fx - v.a, fy - v.c) || 1;
      g.strokeStyle = PIANTA.colori.bordoSegno; g.lineWidth = 0.8 * dpr;
      g.beginPath(); g.moveTo(v.a + (fx - v.a) / L2 * v.r, v.c + (fy - v.c) / L2 * v.r); g.lineTo(fx, fy); g.stroke();
    }
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(233, 220, 188, 0.85)'; g.strokeText(v.testo, q.x0, preso.cy);
    g.fillStyle = PIANTA.colori.testo; g.fillText(v.testo, q.x0, preso.cy);
  }
  g.restore();
}
/** Rombo dorato della meta dell'incarico, centrato in (x, y). */
function segnoMeta(g, x, y, m, dpr) {
  g.save();
  g.fillStyle = PIANTA.colori.meta; g.strokeStyle = '#3c2a18'; g.lineWidth = 1.3 * dpr;
  g.beginPath(); g.moveTo(x, y - m); g.lineTo(x + m * 0.7, y); g.lineTo(x, y + m); g.lineTo(x - m * 0.7, y); g.closePath();
  g.fill(); g.stroke();
  g.restore();
}

/**
 * Crea la minimappa (nascosta finché non c'è una posizione nel mondo generato) e la aggiunge a `contenitore`.
 * @param {HTMLElement} contenitore
 * @param {{
 *   carta: () => (object|null),                                   // Carta del mondo della partita
 *   posizione: () => ({x:number, z:number, direzione:number}|null), // cavaliere in m del mondo (null: niente minimappa)
 *   cavallo?: () => ({x:number, z:number}|null),                  // il cavallo, se è lontano dal cavaliere
 *   blocco?: () => ({x:number, z:number, half:number}|null),      // blocco disegnato in 3D (m del mondo)
 *   onVai?: (x: number, z: number) => void,                       // clic sulla minimappa grande (prova)
 *   conoscenza?: () => (object|null),   // Conoscenza (js/news.js) se attiva (Storia): ignoto coperto, intravisto sbiadito
 *   prove?: () => boolean,              // true se il clic che porta lì è permesso (Libera): cambia la riga in basso
 *   mete?: () => object[],              // viaggio (G2): le mete conosciute (meteDellaCarta), agganciate col puntatore
 *   onMeta?: (meta: object) => void,   // clic su una meta agganciata (minimappa grande)
 *   percorso?: () => (object[]|null),   // il percorso proposto (punti in m del mondo), da disegnare
 *   tappe?: () => object[],             // le tappe scelte (l'ultima è la meta)
 *   incarichi?: () => object[],         // le mete degli incarichi in corso: { x, z, nome } (rombo dorato)
 *   onPunto?: (x: number, z: number, tappa: boolean) => boolean,   // clic su un punto libero (true: gestito)
 * }} opzioni
 */
export function creaMinimappa(contenitore, opzioni) {
  const el = document.createElement('div');
  el.id = 'minimappa';
  el.hidden = true;
  el.innerHTML = `
    <canvas></canvas>
    <div class="nord" title="Nord">N</div>
    <div class="titolo" hidden></div>
    <div class="scala"><i></i><span></span></div>
    <div class="comandi">
      <button type="button" class="meno" title="Allontana (−)">−</button>
      <button type="button" class="piu" title="Avvicina (+)">+</button>
      <button type="button" class="grande" title="Allarga / riduci">⤢</button>
      <button type="button" class="chiudi" title="Riduci a icona (N)">▾</button>
    </div>
    <button type="button" class="apri" title="Minimappa (N)">Mappa</button>
    <div class="piede"></div>`;
  contenitore.appendChild(el);
  const canvas = el.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const elScala = el.querySelector('.scala i'), elScalaTesto = el.querySelector('.scala span');
  const elPiede = el.querySelector('.piede');
  const elTitolo = el.querySelector('.titolo');

  // Preferenze di chi gioca (lo zoom): comodità del browser, si può perdere senza danno.
  let livello = MINIMAPPA.zoomIniziale, stato = 'piccola';
  try {
    const p = JSON.parse(localStorage.getItem('kd.minimappa') || 'null');
    if (p && Number.isInteger(p.livello) && p.livello >= 0 && p.livello < MINIMAPPA.zoom.length) livello = p.livello;
    // Lo stato non si riprende (deciso dall'utente, 13/12/2026): all'avvio la minimappa è sempre aperta, piccola.
  } catch { /* niente preferenze */ }
  let grande = stato === 'grande';
  const ricorda = () => {
    try { localStorage.setItem('kd.minimappa', JSON.stringify({ livello, stato })); } catch { /* pazienza */ }
  };

  let nascosta = false;                        // nascosta da fuori (Carta aperta, percorso di prova)
  let lato = 1, dpr = 1;                       // lato in px CSS, rapporto dei pixel
  let sporca = true, tUltimo = -Infinity;
  // Fondo in cache (vedi in testa): `fondoSporco` quando cambia ciò che contiene, `progresso` quando il rilievo fine
  // in calcolo ha righe nuove.
  const fondo = document.createElement('canvas'), fctx = fondo.getContext('2d');
  let fondoSporco = true, progresso = false, nebbiaNuova = false, fondoInfo = null, tFondo = -Infinity, chiaveBlocco = '';
  const misure = { fondi: 0, msFondo: 0, msRidisegno: 0, maxRidisegno: 0 };
  const ultimo = { x: NaN, z: NaN, d: NaN };
  let pos = null;
  // Trascinamento (richiesta dell'utente, 21/12/2026): la vista si sposta di `scosta` m dal cavaliere; `centro` è il punto
  // al centro della vista. Torna sul cavaliere dopo MINIMAPPA.trascina.ritornoMs senza trascinare.
  let centro = null;
  const scosta = { x: 0, z: 0 };
  let tTrascina = -Infinity, trascina = null, appenaTrascinato = false;
  let aggancio = null;                         // viaggio (G2): la meta sotto il puntatore, o null
  let percorsoVisto = null;                    // l'ultimo percorso disegnato (per ridisegnare quando cambia)
  // Pianta del luogo (vedi in testa): quella data da opzioni.pianta(), la sua tela in cache e l'ingrandimento.
  let pianta = null, zoomPianta = 0, versionePianta = -1, piantaFatta = null;
  const telaPianta = document.createElement('canvas'), pctx = telaPianta.getContext('2d');
  let infoPianta = null;                       // { s, x0, z0 } della tela in cache (s: pixel del dispositivo per metro)

  // ─── Carta del mondo, 1 pixel per km (una volta per Carta e stagione) ───
  let cartaFatta = null, stagioneFatta = -1, rilievo = null, piatta = null, colore = null;
  function preparaCarta(c) {
    const stagione = typeof Calendar !== 'undefined' ? Calendar.stagione : 0;
    if (c === cartaFatta && stagione === stagioneFatta) return;
    cartaFatta = c; stagioneFatta = stagione;
    rilievo = document.createElement('canvas');
    rilievo.width = c.cols; rilievo.height = c.rows;
    const g = rilievo.getContext('2d'), img = g.createImageData(c.cols, c.rows);
    disegnaRilievo(c, img.data, c.bioma ? 'naturale' : 'rilievo');
    g.putImageData(img, 0, 0);
    colore = c.bioma ? coloreNaturale(c) : null;
    piatta = null;                             // si fa la prima volta che serve (zoom lontano)
    corrente = null; lavoro = null;
    sporca = fondoSporco = true;
  }
  /** Carta a 1 km senza ombreggiatura (zoom lontano): colore dei biomi, laghi e mare. Una volta per Carta e stagione. */
  function cartaPiatta() {
    if (piatta) return piatta;
    const c = cartaFatta, { cols, rows, quota, mare, acque } = c;
    piatta = document.createElement('canvas');
    piatta.width = cols; piatta.height = rows;
    const g = piatta.getContext('2d'), img = g.createImageData(cols, rows), px = img.data;
    const q = (x, y) => quota[Math.min(rows - 1, Math.max(0, y)) * cols + Math.min(cols - 1, Math.max(0, x))];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        let col;
        if (mare[i]) col = tinta([[0, MARE_BASSO], [1, MARE_FONDO]], Math.sqrt(Math.min(1, -quota[i] / 2500)));
        else if (acque && acque[i] === ACQUA.LAGO) col = LAGO;
        else if (colore) {
          const d = Math.hypot(q(x + 1, y) - q(x - 1, y), q(x, y + 1) - q(x, y - 1)) * 0.5 / c.cella;
          col = colore((x + 0.5) * c.cella, (y + 0.5) * c.cella, quota[i], Math.atan(d) * 180 / Math.PI);
        } else col = [200, 190, 160];
        const p = i * 4;
        px[p] = col[0]; px[p + 1] = col[1]; px[p + 2] = col[2]; px[p + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return piatta;
  }

  // ─── Nebbia della conoscenza (Storia): maschera comune con la Carta (cartaVista.js, mascheraNebbia), una cella
  // (100 m) per pixel; si rifà solo il rettangolo cambiato. La pergamena si disegna nel fondo (disegnaNebbia).
  const statoMaschera = {};
  let maschera = null, mVer = -1, mGen = -1, scortoVisto = -1, naturaliVisti = -1;
  let nebbiaZona = null;                       // celle scoperte dall'ultimo fondo ({x0,y0,x1,y1}), null = tutto
  function preparaMaschera(k) {
    if (maschera && mGen === k.generazione && mVer === k.versione) return;
    const nuova = !maschera || mGen !== k.generazione;
    mVer = k.versione; mGen = k.generazione;
    const r = k.prendiSporco();
    if (!nuova && !r) return;
    maschera = mascheraNebbia(k, statoMaschera, nuova ? null : r);
    if (nuova) fondoSporco = true;
    else if (r) nebbiaZona = nebbiaZona ? { x0: Math.min(nebbiaZona.x0, r.x0), y0: Math.min(nebbiaZona.y0, r.y0),
      x1: Math.max(nebbiaZona.x1, r.x1), y1: Math.max(nebbiaZona.y1, r.y1) } : { ...r };
    sporca = nebbiaNuova = true;
  }

  // ─── Rilievo fine della zona: un lavoro alla volta, a pezzi ───
  let corrente = null;                         // ultimo finito: { img, x0, z0, w, passo, fiumi, strade, ... }
  let lavoro = null;                           // in corso (stessi campi + gen)
  const mpp = () => MINIMAPPA.zoom[livello];
  // Segni più grandi da vicino (come sulla Carta): ×1 a 8 m/px e oltre, ×1,35 a 4, ×1,7 a 2, fino a ×2,2.
  const crescita = () => Math.min(2.2, Math.max(1, 1 + 0.35 * Math.log2(8 / mpp())));
  /** Livello di dettaglio dal lato della vista: 'vicino' | 'medio' | 'lontano' (MINIMAPPA.dettaglio). */
  function dettaglio() {
    const L = lato * mpp(), D = MINIMAPPA.dettaglio;
    return L <= D.vicino ? 'vicino' : L <= D.medio ? 'medio' : 'lontano';
  }
  /** Fiumi e strade di una finestra, con il riquadro di ogni linea (per scartare quelle fuori vista). */
  function vettori(x0, z0, w, det) {
    const conRiquadro = (f) => {
      let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
      for (let i = 0; i < f.x.length; i++) {
        const x = f.x[i], z = f.z[i];
        if (x < a0) a0 = x; if (x > a1) a1 = x; if (z < b0) b0 = z; if (z > b1) b1 = z;
      }
      f.riquadro = [a0, b0, a1, b1];
      return f;
    };
    const classi = det === 'lontano' ? ['maestra'] : det === 'medio' ? ['maestra', 'carrareccia', 'mulattiera'] : null;
    const strade = percorsiStrade(cartaFatta, x0, z0, x0 + w, z0 + w).filter((f) => !classi || classi.includes(f.classe));
    return { fiumi: percorsiFiumi(cartaFatta, x0, z0, x0 + w, z0 + w).map(conRiquadro), strade: strade.map(conRiquadro) };
  }
  function passoVoluto() {
    return Math.max(MINIMAPPA.fine.passoMin, mpp() * (grande ? MINIMAPPA.fine.pixelGrande : MINIMAPPA.fine.pixel));
  }
  /** Serve un nuovo rilievo fine? (nessuno, zoom cambiato, o il cavaliere si avvicina al bordo di quello che c'è). */
  function daRifare(r) {
    if (!r || r.carta !== cartaFatta || r.stagione !== stagioneFatta || r.passo !== passoVoluto() || r.det !== dettaglio()) return true;
    const vista = lato * mpp() / 2, cx = r.x0 + r.w / 2, cz = r.z0 + r.w / 2;
    return Math.max(Math.abs(centro.x - cx), Math.abs(centro.z - cz)) + vista > r.w / 2;
  }
  function nuovoLavoro() {
    const F = MINIMAPPA.fine, passo = passoVoluto(), det = dettaglio();
    const n = Math.max(16, Math.ceil(lato * mpp() * (grande ? F.margineGrande : F.margine) / passo));
    const w = n * passo, x0 = centro.x - w / 2, z0 = centro.z - w / 2;
    // Fiumi e strade già pronti (il tracciato fine dove le Scene l'hanno cercato, altrimenti quello della Carta).
    const { fiumi, strade } = vettori(x0, z0, w, det);
    const base = { carta: cartaFatta, stagione: stagioneFatta, det, passo, w, x0, z0, fiumi, strade };
    fondoSporco = true;
    if (det === 'lontano') {                  // lontano: niente rilievo fine, la Carta a 1 km basta
      corrente = { ...base, n: 0, righe: 0, img: null, ms: 0 };
      lavoro = null;
      return;
    }
    const img = document.createElement('canvas');
    img.width = n; img.height = n;
    const g = img.getContext('2d'), dati = g.createImageData(n, n);
    lavoro = { ...base, n, img, g, dati, righe: 0 };
    lavoro.gen = calcola(lavoro);
  }
  function* calcola(L) {
    const { n, passo, x0, z0, dati } = L, c = L.carta, px = dati.data;
    const seme = derivaSeme(c.seme, 101), esito = { quota: 0, livello: NaN };
    const h = new Float32Array(n * (n + 1)), acqua = new Float32Array(n * (n + 1));
    const riga = (r) => {                       // quote della riga r (una in più in fondo per l'ombreggiatura)
      const Z = z0 + (r + 0.5) * passo;
      for (let k = 0; k < n; k++) {
        const X = x0 + (k + 0.5) * passo, i = r * n + k;
        h[i] = quotaFinale(c, X, Z, seme, esito);
        let w = esito.livello;
        if (Number.isNaN(w)) { const l = livelloLago(c, X, Z); if (l > h[i]) w = l; }
        acqua[i] = w;
      }
    };
    const H = (k, r) => h[Math.min(n, Math.max(0, r)) * n + Math.min(n - 1, Math.max(0, k))];
    const passoM = 2 * passo / MINIMAPPA.fine.esagerazione, piatto = LUCE[2];
    riga(0);
    for (let r = 0; r < n; r++) {
      riga(r + 1);
      const Z = z0 + (r + 0.5) * passo;
      for (let k = 0; k < n; k++) {
        const i = r * n + k, v = h[i];
        let col;
        if (!Number.isNaN(acqua[i])) col = LAGO;
        else if (v < 0) col = tinta([[0, MARE_BASSO], [1, MARE_FONDO]], Math.sqrt(Math.min(1, -v / 2500)));
        else {
          const dx = (H(k + 1, r) - H(k - 1, r)) / passoM, dy = (H(k, r + 1) - H(k, r - 1)) / passoM;
          const l = Math.sqrt(dx * dx + dy * dy + 1);
          const luce = (-dx * LUCE[0] - dy * LUCE[1] + LUCE[2]) / l / piatto;
          const f = 0.55 + 0.45 * Math.min(1.5, Math.max(0, luce));
          const base = colore
            ? colore(x0 + (k + 0.5) * passo, Z, v, Math.atan(Math.hypot(dx, dy) / MINIMAPPA.fine.esagerazione) * 180 / Math.PI)
            : [200, 190, 160];
          col = [base[0] * f, base[1] * f, base[2] * f];
        }
        const p = i * 4;
        px[p] = col[0]; px[p + 1] = col[1]; px[p + 2] = col[2]; px[p + 3] = 255;
      }
      L.righe = r + 1;
      yield;
    }
  }
  /** Qualche ms di lavoro sul rilievo fine; la parte pronta si vede subito. */
  function avanzaLavoro() {
    if (!lavoro) return;
    const t0 = performance.now(), fine = t0 + (grande ? MINIMAPPA.fine.budgetGrande : MINIMAPPA.fine.budget);
    const da = lavoro.righe;
    let r;
    do r = lavoro.gen.next(); while (!r.done && performance.now() < fine);
    if (lavoro.righe > da) lavoro.g.putImageData(lavoro.dati, 0, 0, 0, da, lavoro.n, lavoro.righe - da);
    lavoro.ms = (lavoro.ms || 0) + performance.now() - t0;
    sporca = progresso = true;
    if (r.done) { lavoro.gen = null; lavoro.dati = null; corrente = lavoro; lavoro = null; fondoSporco = true; }
  }

  // ─── Dimensioni ───
  // Allargata: non sale oltre il diario in alto a destra (coprirebbe ⤢ e ▾), nastro compreso (sporge sotto di
  // MINIMAPPA.nastro px); spazio per bordo, margini e piede. Il diario cambia altezza giocando: aggiorna() lo ricontrolla.
  const bassoDiario = () => {
    const d = document.querySelector('.diario:not([hidden]):not(.nascosto)');
    return d ? Math.round(d.getBoundingClientRect().bottom) + MINIMAPPA.nastro : 0;
  };
  let diarioVisto = 0, tDiario = 0;
  function latoGrande() {
    const voluto = Math.min(window.innerHeight * MINIMAPPA.grande.altezza, window.innerWidth * MINIMAPPA.grande.larghezza);
    diarioVisto = bassoDiario();
    const sopra = diarioVisto + 8;
    const libero = window.innerHeight - sopra - 8 - 34;
    return Math.round(Math.max(MINIMAPPA.lato, Math.min(voluto, libero)));
  }
  function adatta() {
    dpr = window.devicePixelRatio || 1;
    lato = grande ? latoGrande() : MINIMAPPA.lato;
    const W = Math.round(lato * dpr);
    if (canvas.width !== W) {
      canvas.style.width = canvas.style.height = lato + 'px';
      canvas.width = canvas.height = W;
    }
    el.classList.toggle('allargata', grande);
    el.classList.toggle('icona', stato === 'icona');
    piede();
    document.documentElement.style.setProperty('--minimappa', el.hidden ? '0px' : `${el.offsetHeight + 8}px`);
    sporca = fondoSporco = true;
  }
  function piede() {
    if (pianta) { elPiede.textContent = grande ? 'pianta del luogo · rotella o +/−: zoom · N: a icona' : ''; return; }
    elPiede.textContent = !grande ? ''
      : (opzioni.prove?.() ?? true) ? 'clic: viaggio (Shift: tappa) · rotella o +/−: zoom · N: a icona'
        : 'clic: viaggio (Shift: tappa) · rotella o +/−: zoom · N: a icona · M: Carta';
  }
  window.addEventListener('resize', () => { if (!el.hidden) adatta(); });

  // ─── Disegno ───
  /**
   * Il fondo: tutto ciò che non si muove col cavaliere, attorno a (pos), con `margine` di lato in più per parte, in
   * pixel del dispositivo alla scala attuale. Linee fuori dal fondo scartate dal loro riquadro, punti semplificati.
   */
  function rifaiFondo(W, s, zona = null) {
    const t0 = performance.now();
    const M = Math.round(W * MINIMAPPA.fondo.margine), F = W + 2 * M;
    if (fondo.width !== F) { fondo.width = fondo.height = F; }
    const g = fctx, c = cartaFatta, C = c.cella, Wm = c.cols * C, Hm = c.rows * C;
    // Con `zona` (pixel del fondo) si rifà solo quel rettangolo, con il fondo dove sta (nebbia scoperta camminando).
    const fx = zona ? fondoInfo.x : centro.x, fz = zona ? fondoInfo.z : centro.z, tx = F / 2 - fx * s, ty = F / 2 - fz * s;
    g.save();
    if (zona) { g.beginPath(); g.rect(zona.x, zona.y, zona.w, zona.h); g.clip(); }
    const v = lavoro ?? corrente, det = v?.det ?? dettaglio();
    // Rettangolo del fondo in metri (per scartare)
    const r0x = -tx / s, r0z = -ty / s, r1x = (F - tx) / s, r1z = (F - ty) / s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#1a0e04';
    g.fillRect(0, 0, F, F);
    g.imageSmoothingEnabled = true;
    g.setTransform(s * C, 0, 0, s * C, tx, ty);              // celle della Carta (km)
    g.drawImage(det === 'lontano' ? cartaPiatta() : rilievo, 0, 0);
    g.setTransform(s, 0, 0, s, tx, ty);                      // da qui: metri del mondo
    if (det !== 'lontano') {
      for (const r of [corrente, lavoro]) {
        if (!r || r.carta !== c || !r.righe || !r.img) continue;
        const k = r.righe / r.n;
        g.drawImage(r.img, 0, 0, r.n, r.righe, r.x0, r.z0, r.w, r.w * k);
      }
    }
    // Fiumi e strade della finestra più recente (quella in corso, se c'è, copre la vista attuale).
    if (v && v.carta === c) {
      const px = dpr / s;                                     // un pixel del dispositivo, in metri
      const tol = MINIMAPPA.semplifica * px;
      const dentro = (f) => {
        const [a0, b0, a1, b1] = f.riquadro;
        return !(a1 < r0x || a0 > r1x || b1 < r0z || b0 > r1z);
      };
      const fiumi = v.fiumi.filter(dentro), strade = v.strade.filter(dentro);
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = COLORE_FIUME;
      for (const f of fiumi) {
        g.lineWidth = Math.max(1.2 * px, 2 * f.w[0]);
        linea(g, f, tol);
      }
      const minimo = grande ? 1 : 0.7;
      const larga = (classe) => Math.max(STRADE_ZOOM.minimo[classe] * minimo * px, 2 * STRADE.classi[classe].semi);
      g.strokeStyle = STRADE_ZOOM.coloreBordo;
      for (const f of strade) { g.lineWidth = larga(f.classe) + 2 * STRADE_ZOOM.bordo * minimo * px; linea(g, f, tol); }
      for (const [classe, , trattino] of STILE_STRADE) {
        g.strokeStyle = classe === 'sentiero' ? COLORE_SENTIERO : COLORE_STRADA;
        g.lineWidth = larga(classe);
        g.setLineDash(trattino.map((t) => t * larga(classe) * 1.5));
        for (const f of strade) if (f.classe === classe) linea(g, f, tol);
      }
      g.setLineDash([]);
    }
    // Nebbia della conoscenza (Storia): pergamena sopra rilievo, fiumi e strade, sotto i segni; continua uguale oltre
    // il confine del mondo, che non si vede (richiesta dell'utente).
    const k = opzioni.conoscenza?.() ?? null;
    if (k && maschera) {
      disegnaNebbia(g, F, F, s, tx, ty, maschera, k.CELLA, zona);
      g.setTransform(s, 0, 0, s, tx, ty);
      // Scorto dalle alture (G2, passo 5): solo nel rettangolo rifatto (fuori è già disegnato).
      g.save();
      if (zona) { g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(zona.x, zona.y, zona.w, zona.h); g.clip(); g.setTransform(s, 0, 0, s, tx, ty); }
      disegnaScorto(g, cartaFatta, k, 1);
      g.restore();
    } else {
      // Libera: oltre il confine niente terreno «a specchio», fondo scuro e una linea sul confine (per lo sviluppo).
      const m = F / s + Math.max(Wm, Hm);
      g.fillStyle = '#1a0e04';
      g.beginPath();                                          // un solo tracciato pari-dispari: niente giunture
      g.rect(-m, -m, Wm + 2 * m, Hm + 2 * m);
      g.rect(0, 0, Wm, Hm);
      g.fill('evenodd');
      g.strokeStyle = 'rgba(216, 178, 90, 0.7)';
      g.lineWidth = 1.5 * dpr / s;
      g.strokeRect(0, 0, Wm, Hm);
    }
    const noto = (x, z) => !k || k.livello(x, z) >= 1;
    // Blocco disegnato in 3D (solo allargata: dentro, il clic sposta senza ricaricare).
    const b = grande && !k ? opzioni.blocco?.() : null;
    if (b) {
      g.strokeStyle = 'rgba(255, 246, 224, 0.55)';
      g.lineWidth = 1.2 * dpr / s;
      g.setLineDash([6 * dpr / s, 5 * dpr / s]);
      g.strokeRect(b.x - b.half, b.z - b.half, 2 * b.half, 2 * b.half);
      g.setLineDash([]);
    }
    // Segni in pixel (del fondo).
    g.setTransform(1, 0, 0, 1, 0, 0);
    const P = (x, z) => [x * s + tx, z * s + ty];
    const fuori = (x, y, m) => x < -m || y < -m || x > F + m || y > F + m;
    if (c.siti && det !== 'lontano') {
      const m = (grande ? 3.2 : 2.6) * crescita() * dpr;
      g.lineWidth = 1.3 * dpr;
      for (const st of c.siti) {
        const [x, y] = P(st.x, st.z);
        if (SITI_MINORI.has(st.tipo) && det !== 'vicino') continue;     // capanne e luoghi minori: solo da vicino
        // I posti naturali solo se trovati (Conoscenza.naturaleVisto), non dalla nebbia.
        const visto = st.tipo === 'naturale' && k?.naturaleVisto ? k.naturaleVisto(st.id) : noto(st.x, st.z);
        if (!fuori(x, y, m + 4) && visto) segnoSito(g, st, x, y, m);
      }
    }
    if (c.luoghi) {
      g.font = `${Math.round(11 * dpr)}px Georgia, serif`;
      g.textAlign = 'left'; g.textBaseline = 'middle';
      for (const l of c.luoghi) {
        const [x, y] = P(l.x, l.z), m = CLASSI_ROCCA[l.classe][1] * dpr * (grande ? 1 : 0.8) * Math.min(1.6, crescita());
        if (fuori(x, y, 40 + (l.raggioPiani ?? 0) * s) || !noto(l.x, l.z)) continue;
        // Da vicino la pianta vera di rocca e borgo sotto il segno, come sulla Carta.
        if ((l.raggioPiani ?? 0) * s > 1.5 * m) piantaLuogo(g, l, P, 1.5 * dpr);
        const [col, lettera] = TIPI_LUOGO[l.tipo ?? 'rocca'];
        g.fillStyle = col; g.strokeStyle = '#f4ead0'; g.lineWidth = 1.2 * dpr;
        g.beginPath();                                        // torre con due merli, come sulla Carta
        g.moveTo(x - m, y + m); g.lineTo(x - m, y - m * 0.6); g.lineTo(x - m * 0.45, y - m * 0.6);
        g.lineTo(x - m * 0.45, y - m * 0.15); g.lineTo(x + m * 0.45, y - m * 0.15); g.lineTo(x + m * 0.45, y - m * 0.6);
        g.lineTo(x + m, y - m * 0.6); g.lineTo(x + m, y + m); g.closePath();
        g.fill(); g.stroke();
        if (grande) { g.fillStyle = '#f4ead0'; g.fillText(`${lettera}${l.id + 1}`, x + m + 3 * dpr, y); }
      }
    }
    g.restore();
    fondoInfo = { x: fx, z: fz, s, F, M };
    fondoSporco = progresso = nebbiaNuova = false;
    nebbiaZona = null;
    misure.fondi++;
    misure.msFondo = performance.now() - t0;
  }

  /** Il fondo spostato (rifatto se serve), poi cavallo, cavaliere e scala. */
  function ridisegna(now) {
    const t0 = performance.now();
    const W = canvas.width, s = dpr / mpp();                 // pixel del dispositivo per metro
    const fi = fondoInfo;
    const fuoriMargine = !fi || fi.s !== s || fi.F !== W + 2 * Math.round(W * MINIMAPPA.fondo.margine)
      || Math.max(Math.abs(centro.x - fi.x), Math.abs(centro.z - fi.z)) * s > fi.M;
    const passato = now - tFondo;
    if (fuoriMargine || fondoSporco || (progresso && passato >= MINIMAPPA.fondo.progressoMs)) {
      rifaiFondo(W, s);
      tFondo = now;
    } else if (nebbiaNuova && passato >= MINIMAPPA.fondo.nebbiaMs) {
      // Solo la nebbia è cambiata: si rifà il rettangolo scoperto (celle → pixel del fondo, con un pixel di bordo).
      const k = opzioni.conoscenza?.(), z = nebbiaZona, fi2 = fondoInfo;
      if (k && z) {
        const ox = fi2.F / 2 - fi2.x * s, oz = fi2.F / 2 - fi2.z * s;
        const x0 = Math.floor(z.x0 * k.CELLA * s + ox) - 2, y0 = Math.floor(z.y0 * k.CELLA * s + oz) - 2;
        const x1 = Math.ceil((z.x1 + 1) * k.CELLA * s + ox) + 2, y1 = Math.ceil((z.y1 + 1) * k.CELLA * s + oz) + 2;
        const zx = Math.max(0, x0), zy = Math.max(0, y0), zw = Math.min(fi2.F, x1) - zx, zh = Math.min(fi2.F, y1) - zy;
        if (zw > 0 && zh > 0) rifaiFondo(W, s, { x: zx, y: zy, w: zw, h: zh });
        else { nebbiaNuova = false; nebbiaZona = null; }
      } else rifaiFondo(W, s);
      tFondo = now;
    }
    const { x: fx, z: fz, F } = fondoInfo;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fondo, W / 2 - F / 2 + (fx - centro.x) * s, W / 2 - F / 2 + (fz - centro.z) * s);
    const tx = W / 2 - centro.x * s, ty = W / 2 - centro.z * s;
    const P = (x, z) => [x * s + tx, z * s + ty];
    const fuori = (x, y, m) => x < -m || y < -m || x > W + m || y > W + m;
    const cv = opzioni.cavallo?.();
    if (cv && Math.hypot(cv.x - pos.x, cv.z - pos.z) > 3) {
      let [x, y] = P(cv.x, cv.z);
      const bordo = 7 * dpr, fuoriVista = fuori(x, y, -bordo);
      if (fuoriVista) {                                       // il cavallo fuori vista: sul bordo, nella sua direzione
        const dx = x - W / 2, dy = y - W / 2, k = (W / 2 - bordo) / Math.max(Math.abs(dx), Math.abs(dy));
        x = W / 2 + dx * k; y = W / 2 + dy * k;
      }
      ctx.fillStyle = COLORE_CAVALLO; ctx.strokeStyle = '#f4ead0'; ctx.lineWidth = 1.2 * dpr;
      ctx.beginPath(); ctx.arc(x, y, (fuoriVista ? 3.5 : 4.5) * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Viaggio (G2): il percorso proposto e la meta agganciata.
    percorsoVisto = opzioni.percorso?.() ?? null;
    disegnaPercorsoAlt(ctx, opzioni.percorsoAlt?.(), P, dpr);   // l'altra via, sotto
    disegnaPercorso(ctx, percorsoVisto, P, dpr);
    disegnaTappe(ctx, opzioni.tappe?.(), P, dpr);
    // Le mete degli incarichi in corso (segnalazione dell'utente, 12/12/2026): il rombo dorato della pianta; fuori dalla
    // vista sul bordo, verso la meta; allargata, col nome.
    for (const m of opzioni.incarichi?.() ?? []) {
      let [x, y] = P(m.x, m.z);
      const bordo = 9 * dpr, fuori = x < bordo || y < bordo || x > W - bordo || y > W - bordo;
      if (fuori) { const dx = x - W / 2, dy = y - W / 2, k = (W / 2 - bordo) / Math.max(Math.abs(dx), Math.abs(dy)); x = W / 2 + dx * k; y = W / 2 + dy * k; }
      segnoMeta(ctx, x, y, (fuori ? 5 : 7) * dpr, dpr);
      if (!fuori && m.nome) disegnaAggancio(ctx, x, y, m.nome, dpr);   // il nome della meta anche sulla piccola
    }
    if (aggancio && grande) { const [ax, ay] = P(aggancio.x, aggancio.z); disegnaAggancio(ctx, ax, ay, aggancio.nome, dpr); }
    // Il cavaliere (al centro, se la vista non è trascinata), con la direzione in cui guarda; fuori vista sul bordo.
    {
      let [x, y] = P(pos.x, pos.z);
      const bordo = 8 * dpr;
      if (fuori(x, y, -bordo)) { const dx = x - W / 2, dy = y - W / 2, k = (W / 2 - bordo) / Math.max(Math.abs(dx), Math.abs(dy)); x = W / 2 + dx * k; y = W / 2 + dy * k; }
      freccia(x, y, pos.direzione);
    }
    scala(mpp());
    misure.msRidisegno = performance.now() - t0;
    misure.maxRidisegno = Math.max(misure.maxRidisegno, misure.msRidisegno);
  }
  // ─── Pianta del luogo ───
  const latoPianta = () => { const b = pianta.bbox; return Math.max(b.x1 - b.x0, b.z1 - b.z0, 20); };
  /** Pixel del dispositivo per metro: l'inquadratura intera (col margine) per l'ingrandimento attuale. */
  const scalaPianta = (z = zoomPianta) => canvas.width * (1 - 2 * PIANTA.margine) / latoPianta() * PIANTA.zoom[z];
  /** La pianta in cache (tutto il luogo col margine) alla scala s: fondo, cinte, vie, mura, porte, torri, segni. */
  function rifaiPianta(s) {
    const C = PIANTA.colori, b = pianta.bbox, mg = latoPianta() * PIANTA.margine;
    const x0 = b.x0 - mg, z0 = b.z0 - mg;
    telaPianta.width = Math.min(PIANTA.latoMax, Math.ceil((b.x1 - b.x0 + 2 * mg) * s));
    telaPianta.height = Math.min(PIANTA.latoMax, Math.ceil((b.z1 - b.z0 + 2 * mg) * s));
    const g = pctx, P = (x, z) => [(x - x0) * s, (z - z0) * s];
    const tracciato = (punti, chiuso) => {
      g.beginPath();
      punti.forEach(([x, z], i) => { const [a, c] = P(x, z); if (i) g.lineTo(a, c); else g.moveTo(a, c); });
      if (chiuso) g.closePath();
    };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = C.fondo; g.fillRect(0, 0, telaPianta.width, telaPianta.height);
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const c of pianta.cinte) { tracciato(c.punti, true); g.fillStyle = c.rocca ? C.cortile : C.dentro; g.fill(); }
    if (pianta.piazza) {
      const [a, c] = P(pianta.piazza.x, pianta.piazza.z);
      g.fillStyle = C.piazza; g.strokeStyle = C.viaBordo; g.lineWidth = 0.8 * dpr;
      g.beginPath(); g.arc(a, c, Math.max(3 * dpr, pianta.piazza.r * s), 0, Math.PI * 2); g.fill(); g.stroke();
    }
    const larga = Math.max(1.6 * dpr, Math.min(4 * dpr, 4 * s));         // ~4 m di carreggiata, tra 1,6 e 4 px
    const stretta = Math.max(1.2 * dpr, larga * 0.6);                    // vicoli: più sottili
    g.strokeStyle = C.viaBordo;
    g.lineWidth = stretta + 1.2 * dpr;
    for (const v of pianta.vicoli ?? []) { tracciato(v, false); g.stroke(); }
    g.lineWidth = larga + 1.4 * dpr;
    for (const v of pianta.vie) { tracciato(v, false); g.stroke(); }
    g.strokeStyle = C.via;
    g.lineWidth = stretta;
    for (const v of pianta.vicoli ?? []) { tracciato(v, false); g.stroke(); }
    g.lineWidth = larga;
    for (const v of pianta.vie) { tracciato(v, false); g.stroke(); }
    g.strokeStyle = C.rampa; g.lineWidth = 1.6 * dpr; g.setLineDash([4 * dpr, 3 * dpr]);
    for (const r of pianta.rampe) { tracciato(r, false); g.stroke(); }
    g.setLineDash([]);
    g.strokeStyle = C.mura;
    for (const c of pianta.cinte) { g.lineWidth = (c.rocca ? 4 : 3) * dpr; tracciato(c.punti, true); g.stroke(); }
    // Porte: varco nella linea e un piccolo arco rosso mattone verso fuori.
    for (const p of pianta.porte) {
      const [a, c] = P(p.x, p.z), tu = -p.nz, tv = p.nx, h = (p.rocca ? 5 : 4.5) * dpr;
      g.strokeStyle = C.dentro; g.lineWidth = (p.rocca ? 5 : 4) * dpr; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(a - tu * h, c - tv * h); g.lineTo(a + tu * h, c + tv * h); g.stroke();
      g.strokeStyle = C.porta; g.lineWidth = 2 * dpr; g.lineCap = 'round';
      const ang = Math.atan2(p.nz, p.nx);
      g.beginPath(); g.arc(a, c, h, ang - Math.PI / 2, ang + Math.PI / 2); g.stroke();
    }
    for (const t of pianta.torri) {
      const [a, c] = P(t.x, t.z), m = (t.rocca ? 3.2 : 2.6) * dpr;
      g.fillStyle = C.mura; g.beginPath();
      if (t.tonda) g.arc(a, c, m * 1.1, 0, Math.PI * 2); else g.rect(a - m, c - m, 2 * m, 2 * m);
      g.fill();
    }
    // Edifici scoperti e meta dell'incarico (questa anche se l'edificio non è ancora scoperto).
    const m = (grande ? 7 : 5.5) * dpr, mm = 5 * dpr, voci = [];
    for (const e of pianta.edifici) {
      if (!e.noto && !e.meta) continue;
      const [a, c] = P(e.x, e.z);
      if (e.noto) segnoEdificio(g, segnoDiEdificio(e.tipo), a, c, m, dpr);
      if (e.meta) segnoMeta(g, a, c - m - mm, mm, dpr);
      const cm = c - m - mm;                  // centro del rombo della meta
      voci.push(e.noto ? { a, c, r: m, testo: e.nome, meta: e.meta, y0: e.meta ? cm - mm : c - m, y1: c + m }
        : { a, c: cm, r: mm, testo: 'Meta dell\'incarico', meta: true, y0: cm - mm, y1: cm + mm });
    }
    if (grande) etichette(g, voci, telaPianta.width, telaPianta.height, dpr);
    infoPianta = { s, x0, z0 };
    piantaFatta = pianta; versionePianta = pianta.versione;
    misure.fondi++;
  }
  /** La freccia del cavaliere in (x, y) px, verso `dir` (x verso est, z verso sud: in avanti è (sin, cos)). */
  function freccia(x, y, dir) {
    const dx = Math.sin(dir), dy = Math.cos(dir), L = 9 * dpr, w = 5.5 * dpr;
    ctx.fillStyle = COLORE_CAVALIERE; ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 1.4 * dpr;
    ctx.beginPath();
    ctx.moveTo(x + dx * L, y + dy * L);
    ctx.lineTo(x - dx * L * 0.6 - dy * w, y - dy * L * 0.6 + dx * w);
    ctx.lineTo(x - dx * L * 0.25, y - dy * L * 0.25);
    ctx.lineTo(x - dx * L * 0.6 + dy * w, y - dy * L * 0.6 - dx * w);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  /** Scala: un valore tondo lungo ~1/4 del lato; `m` metri per pixel CSS. */
  function scala(m) {
    const voluto = lato * m / 4;
    const tondo = [1, 2, 5].flatMap((a) => [1, 10, 100, 1000, 10000].map((b) => a * b)).sort((a, b) => a - b)
      .filter((v) => v <= voluto).pop() ?? 1;
    elScala.style.width = `${tondo / m}px`;
    elScalaTesto.textContent = tondo >= 1000 ? `${tondo / 1000} km` : `${tondo} m`;
  }
  /** Pianta: la tela in cache (rifatta se cambia), poi cavallo, cavaliere e scala. */
  function ridisegnaPianta() {
    const t0 = performance.now();
    const W = canvas.width, s = scalaPianta();
    if (!infoPianta || infoPianta.s !== s || piantaFatta !== pianta || versionePianta !== pianta.versione) rifaiPianta(s);
    const b = pianta.bbox, cx = zoomPianta ? pos.x : (b.x0 + b.x1) / 2, cz = zoomPianta ? pos.z : (b.z0 + b.z1) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PIANTA.colori.fondo; ctx.fillRect(0, 0, W, W);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(telaPianta, Math.round(W / 2 + (infoPianta.x0 - cx) * s), Math.round(W / 2 + (infoPianta.z0 - cz) * s));
    const P = (x, z) => [W / 2 + (x - cx) * s, W / 2 + (z - cz) * s];
    const cv = opzioni.cavallo?.();
    if (cv && Math.hypot(cv.x - pos.x, cv.z - pos.z) > 3) {
      const [x, y] = P(cv.x, cv.z);
      if (x > 0 && y > 0 && x < W && y < W) {
        ctx.fillStyle = COLORE_CAVALLO; ctx.strokeStyle = '#f4ead0'; ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath(); ctx.arc(x, y, 4.5 * dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    const [kx, ky] = P(pos.x, pos.z);
    freccia(kx, ky, pos.direzione);
    scala(dpr / s);
    misure.msRidisegno = performance.now() - t0;
    misure.maxRidisegno = Math.max(misure.maxRidisegno, misure.msRidisegno);
  }
  /** Una linea in metri del mondo; i punti più vicini di `tol` m all'ultimo disegnato si saltano (non l'ultimo). */
  function linea(g, f, tol) {
    const X = f.x, Z = f.z, n = X.length;
    g.beginPath();
    let ax = X[0], az = Z[0];
    g.moveTo(ax, az);
    for (let i = 1; i < n; i++) {
      const x = X[i], z = Z[i];
      if (i < n - 1 && Math.abs(x - ax) + Math.abs(z - az) < tol) continue;
      g.lineTo(x, z); ax = x; az = z;
    }
    g.stroke();
  }

  // ─── Comandi ───
  function zoom(d) {
    if (stato === 'icona') return;
    if (pianta) {                              // nella pianta: ingrandimento sull'inquadratura intera, non lo zoom del mondo
      const n = Math.min(PIANTA.zoom.length - 1, Math.max(0, zoomPianta - d));
      if (n === zoomPianta) return;
      const b = pianta.bbox, mg = 1 + 2 * PIANTA.margine;
      if (Math.max(b.x1 - b.x0, b.z1 - b.z0) * mg * scalaPianta(n) > PIANTA.latoMax) return;   // tela troppo grande
      zoomPianta = n; sporca = true;
      return;
    }
    const n = Math.min(MINIMAPPA.zoom.length - 1, Math.max(0, livello + d));
    if (n === livello) return;
    livello = n; lavoro = null; sporca = fondoSporco = true; ricorda();
  }
  /** Icona, piccola o allargata. */
  function imposta(nuovo) {
    if (nuovo === stato) return;
    stato = nuovo; grande = stato === 'grande'; lavoro = null; ricorda();
    if (!el.hidden) adatta();
  }
  /** N: icona → piccola → allargata → icona. */
  function alterna() { imposta(STATI[(STATI.indexOf(stato) + 1) % STATI.length]); }
  el.querySelector('.meno').addEventListener('click', () => zoom(1));
  el.querySelector('.piu').addEventListener('click', () => zoom(-1));
  el.querySelector('.grande').addEventListener('click', () => imposta(grande ? 'piccola' : 'grande'));
  el.querySelector('.chiudi').addEventListener('click', () => imposta('icona'));
  el.querySelector('.apri').addEventListener('click', () => imposta('piccola'));
  el.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); zoom(e.deltaY > 0 ? 1 : -1); }, { passive: false });
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  /** Punto del mondo (m) sotto il puntatore. */
  function nelMondo(e) {
    const r = canvas.getBoundingClientRect();
    const c = pianta ? pos : centro;
    return { x: c.x + (e.clientX - r.left - lato / 2) * mpp(), z: c.z + (e.clientY - r.top - lato / 2) * mpp() };
  }
  // Trascinare (oltre MINIMAPPA.trascina.sogliaPx) sposta la vista; un clic senza trascinare resta un clic.
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !pos || pianta) return;
    trascina = { x: e.clientX, y: e.clientY, sx: scosta.x, sz: scosta.z, mosso: false, id: e.pointerId };
  });
  canvas.addEventListener('pointerup', () => { if (trascina?.mosso) appenaTrascinato = true; trascina = null; canvas.style.cursor = ''; });
  canvas.addEventListener('click', (e) => {
    if (appenaTrascinato) { appenaTrascinato = false; return; }
    if (!pos) return;
    if (!grande) { imposta('grande'); return; }
    if (pianta) return;                        // nella pianta il clic non porta in viaggio
    if (aggancio && opzioni.onMeta) { opzioni.onMeta(aggancio, e.shiftKey); return; }
    const p = nelMondo(e);
    // Punto libero (G2): meta o tappa, solo dove non c'è nebbia e non è acqua.
    if (opzioni.onPunto) {
      const k = opzioni.conoscenza?.(), c = cartaFatta;
      const fuoriMondo = !c || p.x < 0 || p.z < 0 || p.x > c.cols * c.cella || p.z > c.rows * c.cella;
      if (fuoriMondo || (k && k.livello(p.x, p.z) < 1)) { elPiede.textContent = 'Terre ignote: di là si va di persona.'; return; }
      if (acquaNelPunto(c, p.x / c.cella, p.z / c.cella)) { elPiede.textContent = 'È acqua: scegli un punto di terra.'; return; }
      if (opzioni.onPunto(p.x, p.z, e.shiftKey)) return;
    }
    opzioni.onVai?.(p.x, p.z);
  });
  const PUNTI = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  canvas.addEventListener('pointermove', (e) => {
    if (trascina && (e.buttons & 1)) {
      const dx = e.clientX - trascina.x, dy = e.clientY - trascina.y;
      if (!trascina.mosso && Math.hypot(dx, dy) > MINIMAPPA.trascina.sogliaPx) {
        trascina.mosso = true; canvas.setPointerCapture?.(trascina.id); canvas.style.cursor = 'grabbing';
      }
      if (trascina.mosso) {
        const m = mpp(), max = Math.max(MINIMAPPA.trascina.massimo, lato * m * 4);
        scosta.x = Math.max(-max, Math.min(max, trascina.sx - dx * m));
        scosta.z = Math.max(-max, Math.min(max, trascina.sz - dy * m));
        tTrascina = performance.now(); sporca = true;
        return;
      }
    } else if (trascina) trascina = null;
    if (!grande || !pos || !cartaFatta || pianta) return;
    // Viaggio (G2): la meta conosciuta più vicina entro AGGANCIO_PX si aggancia.
    const prima = aggancio;
    aggancio = null;
    if (opzioni.onMeta) {
      const r = canvas.getBoundingClientRect(), m = mpp();
      aggancio = metaVicina(opzioni.mete?.() ?? [], (x, z) => [lato / 2 + (x - centro.x) / m, lato / 2 + (z - centro.z) / m],
        e.clientX - r.left, e.clientY - r.top, AGGANCIO_PX);
    }
    if (aggancio !== prima) { canvas.style.cursor = aggancio ? 'pointer' : ''; sporca = true; }
    if (aggancio) { elPiede.textContent = `${aggancio.nome} · clic: viaggia fin lì · Shift+clic: tappa`; return; }
    const p = nelMondo(e), dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz);
    const k = opzioni.conoscenza?.();
    const fuoriMondo = p.x < 0 || p.z < 0 || p.x > cartaFatta.cols * cartaFatta.cella || p.z > cartaFatta.rows * cartaFatta.cella;
    // In Storia il confine del mondo non si rivela: oltre è «terre ignote» come l'ignoto.
    if (k && (fuoriMondo || k.livello(p.x, p.z) < 1)) { elPiede.textContent = 'terre ignote · rotella o +/−: zoom'; return; }
    if (fuoriMondo) { elPiede.textContent = 'oltre il confine del mondo'; return; }
    const verso = PUNTI[Math.round(((Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360) / 45) % 8];
    const q = quotaFinale(cartaFatta, p.x, p.z);
    elPiede.textContent = `${d >= 1000 ? `${(d / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} km` : `${Math.round(d)} m`}`
      + ` a ${verso} · quota ${Math.round(q)} m${opzioni.onPunto ? ' · clic: viaggio (Shift: tappa)' : ''}`;
  });
  canvas.addEventListener('pointerleave', () => {
    piede();
    if (aggancio) { aggancio = null; canvas.style.cursor = ''; sporca = true; }
  });

  return {
    get grande() { return grande; },
    /** Per la console (kd.minimappa.info). */
    get info() {
      const d = (r) => r && { det: r.det, passo: r.passo, n: r.n, righe: r.righe, ms: Math.round(r.ms), x0: r.x0, z0: r.z0, w: r.w, fiumi: r.fiumi.length, strade: r.strade.length };
      return { stato, livello, mpp: mpp(), lato, scosta: { ...scosta }, dettaglio: dettaglio(), corrente: d(corrente), lavoro: d(lavoro),
        fondi: misure.fondi, msFondo: +misure.msFondo.toFixed(2), msRidisegno: +misure.msRidisegno.toFixed(2),
        maxRidisegno: +misure.maxRidisegno.toFixed(2), pianta: pianta && { titolo: pianta.titolo, zoom: PIANTA.zoom[zoomPianta], vie: pianta.vie.length, vicoli: pianta.vicoli?.length ?? 0,
          edifici: pianta.edifici.length, noti: pianta.edifici.filter((e) => e.noto).length, mete: pianta.edifici.filter((e) => e.meta).length } };
    },
    get stato() { return stato; },
    /** Per le misure dalla console: il prossimo ridisegno rifà anche il fondo. */
    rifai() { sporca = fondoSporco = true; },
    zoom, alterna, imposta,
    /** Nasconde (Carta aperta, percorso di prova) o lascia mostrare la minimappa. */
    nascondi(si) { nascosta = si; if (si) { el.hidden = true; adatta(); } },
    /** Ogni fotogramma: segue il cavaliere, avanza il rilievo fine, ridisegna se serve. */
    aggiorna(now) {
      const c = opzioni.carta();
      pos = nascosta || !c ? null : opzioni.posizione();
      if (pos && (scosta.x || scosta.z) && !trascina && now - tTrascina > MINIMAPPA.trascina.ritornoMs) { scosta.x = scosta.z = 0; sporca = true; }
      centro = pos && { x: pos.x + scosta.x, z: pos.z + scosta.z, direzione: pos.direzione };
      if (!pos) {
        if (!el.hidden) { el.hidden = true; adatta(); }
        return;
      }
      if (el.hidden) { el.hidden = false; adatta(); }
      if (stato === 'icona') return;           // ridotta a icona: nessun lavoro
      if (grande && now - tDiario > 500) {     // allargata: se il diario è cresciuto (o calato), si riadatta
        tDiario = now;
        if (bassoDiario() !== diarioVisto) adatta();
      }
      // Pianta del luogo: fra le mura sostituisce il mondo; uscendo si torna al mondo con lo zoom di prima.
      const pt = opzioni.pianta?.() ?? null;
      if (pt !== pianta) {
        if (!pt || !pianta || pt.chiave !== pianta.chiave) zoomPianta = 0;
        pianta = pt; infoPianta = null; sporca = fondoSporco = true;
        elTitolo.hidden = !pianta; elTitolo.textContent = pianta?.titolo ?? '';
        piede();
      }
      if (pianta) {
        if (pianta.versione !== versionePianta) { sporca = true; elTitolo.textContent = pianta.titolo ?? ''; }
        const spost = Math.hypot(pos.x - ultimo.x, pos.z - ultimo.z) * scalaPianta() / dpr;
        if (!sporca && !(spost > 0.3) && !(Math.abs(pos.direzione - ultimo.d) > 0.03)) return;
        if (now - tUltimo < (grande ? MINIMAPPA.ridisegnoMsGrande : MINIMAPPA.ridisegnoMs)) return;
        ridisegnaPianta();
        tUltimo = now; sporca = false;
        ultimo.x = pos.x; ultimo.z = pos.z; ultimo.d = pos.direzione;
        return;
      }
      preparaCarta(c);
      const k = opzioni.conoscenza?.();
      if (k && k.dati) preparaMaschera(k);
      if (k && k.versioneScorto !== scortoVisto) { scortoVisto = k.versioneScorto; sporca = fondoSporco = true; }   // G2, passo 5
      if (k && k.versioneNaturali !== naturaliVisti) { naturaliVisti = k.versioneNaturali; sporca = fondoSporco = true; }   // posti naturali trovati
      if (grande && !k) {                      // riquadro del blocco (nel fondo): si rifà quando il blocco cambia
        const b = opzioni.blocco?.(), chiave = b ? `${b.x},${b.z},${b.half}` : '';
        if (chiave !== chiaveBlocco) { chiaveBlocco = chiave; sporca = fondoSporco = true; }
      }
      if ((opzioni.percorso?.() ?? null) !== percorsoVisto) sporca = true;   // percorso proposto o tolto
      if (!lavoro && daRifare(corrente)) nuovoLavoro();
      if (lavoro) avanzaLavoro();
      const spost = Math.hypot(pos.x - ultimo.x, pos.z - ultimo.z) / mpp();
      if (!sporca && !(spost > 0.3) && !(Math.abs(pos.direzione - ultimo.d) > 0.03)) return;
      if (now - tUltimo < (grande ? MINIMAPPA.ridisegnoMsGrande : MINIMAPPA.ridisegnoMs)) return;
      ridisegna(now);
      tUltimo = now; sporca = nebbiaNuova;         // nebbia nuova ancora fuori dal fondo: si riprova
      ultimo.x = pos.x; ultimo.z = pos.z; ultimo.d = pos.direzione;
    },
  };
}
