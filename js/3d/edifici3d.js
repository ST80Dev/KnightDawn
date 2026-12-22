// Knight Dawn — kit degli edifici (M7, passo 5): case e edifici nominati di borgo, rocca e campagna, poi villaggi.
//
// Un solo kit, così borgo, rocca e campagna hanno lo stesso stile, medievale (1200–1400) con un tocco fantasy
// (richiesta dell'utente: niente case «finite» da Ottocento-Novecento): pietra (come le mura) e intonaco, piani alti
// a graticcio che sporgono, tetti ripidi e irregolari in paglia, scandole, lastre di pietra o coppi, con muschio;
// finestre piccole e poche, imposte di legno; pagliai, cataste e botti attorno. Tipi di casa: a schiera, bassa, casa-torre, con
// bottega, rurale (con fienile). Edifici nominati: stalla, taverna, fabbro, guaritore, mercato (banchi e loggia),
// chiesa e loggia grande (sede maggiore); nella rocca cappella, pozzo, sala d'armi, armeria.
//
// Prestazioni (docs/PRESTAZIONI.md, passo 6): i volumi di tutte le case si uniscono per materiale (una chiamata per
// materiale per tutto il kit); finestre, porte e comignoli sono istanze condivise, divise in zone di ~60 m che si
// spengono oltre DETTAGLIO.lontano m (THREE.LOD): da lontano restano i volumi (~50 triangoli a casa). Dettaglio dei
// muri e dei coppi in texture generate una volta. Collisioni: una scatola per edificio. Camera: una sagoma a scatole
// invisibile (il raycast non passa sulle geometrie vere, troppe).
//
// Coordinate: il kit lavora nelle coordinate locali (u, v) di chi lo usa (borgo, rocca: quelle del luogo; campagna:
// quelle del blocco) e porta i punti nel blocco con X(u, v), Z(u, v); le direzioni con la stessa rotazione (ux, uz).

import * as THREE from 'three';
import { prisma, unisci, rifinisci, materialeMuro, tonoDelLuogo, texturaAlone, appoggiaSulTerreno } from './rocca3d.js';
import { ciuffoErba, felce, materialeFili, rocciaSpigolosa } from './vegetazione3d.js';

const COL = {
  pietra: '#aa9d87', intonaco: '#d2c6ad', tetto: '#ffffff', paglia: '#a8946a', legno: '#4a3220', finestra: '#1e1915',
  verde: '#5c7038',
};
/**
 * Giardino murato della corte del signore (hortus conclusus, M7 passo 10c): muro di cinta basso con un varco verso il
 * palazzo, aiuole rialzate in quadri separate da vialetti, vasca al centro, pergolato su un lato, alberi da frutto.
 * Misure in m; aiuola: lato minimo di un quadro; vialetto: passaggio tra i quadri.
 */
const GIARDINO = {
  muro: { alto: 1.35, spessore: 0.4, varco: 2.6, cornice: 0.12 },
  aiuola: { minimo: 2.2, bordo: 0.22, alto: 0.38, terra: 0.06 },
  vialetto: 1.6,
  vasca: { raggio: 1.5, alto: 0.55, acqua: 0.12, minimo: 11 },      // minimo: lato del giardino per avere la vasca
  pergolato: { largo: 2.2, alto: 2.35, palo: 0.16, passo: 2.2, minimo: 9 },
  albero: { tronco: 0.19, alto: [2.2, 3.2], chioma: [1.1, 1.7] },
  // Orto (collaudo dell'utente, 12/12/2026: «parallelepipedi verdi, non sembrano orti»): solchi bassi di terra scura
  // che seguono il terreno (alto, m), larghi e lunghi a caso fra la terra nuda (passo), file di piantine diverse per fila
  // con dei vuoti (pianta: passo m e quota di vuoti), qualche fila spoglia; recinto basso di paletti con una traversa, o
  // niente (senzaRecinto).
  orto: { passo: [0.75, 1.15], solco: [0.28, 0.48], alto: [0.06, 0.14], spoglia: 0.22, pianta: [0.28, 0.42], vuoto: 0.18,
    palo: 0.045, alto_palo: 0.55, traversa: 0.38, senzaRecinto: 0.3 },
};
/**
 * Mercato (richiesta dell'utente, 29/11/2026: banchi e loggia «più affollati di elementi distintivi»). Tinte delle tende
 * e delle stoffe (moltiplicano l'intonaco chiaro), merce per tipo di banco, ingombri a terra. Tutto unito nei materiali
 * del kit: nessuna chiamata in più.
 */
const MERCATO = {
  // Colori 0–1 sul materiale `stoffa` (bianco): sotto ~0,9, perché al sole (intensità 3,4) i chiari saturano.
  tende: [[0.72, 0.16, 0.12], [0.18, 0.3, 0.6], [0.3, 0.5, 0.22], [0.8, 0.58, 0.18], [0.85, 0.82, 0.74], [0.45, 0.2, 0.45]],
  stoffe: [[0.75, 0.15, 0.12], [0.15, 0.25, 0.6], [0.25, 0.48, 0.2], [0.82, 0.62, 0.15], [0.42, 0.18, 0.48], [0.86, 0.83, 0.76]],
  frutta: [[0.75, 0.12, 0.08], [0.85, 0.55, 0.1], [0.4, 0.6, 0.15], [0.7, 0.3, 0.08], [0.35, 0.12, 0.3]],
  bianco: [0.86, 0.83, 0.76], terracotta: [0.66, 0.34, 0.2], sacco: [0.68, 0.6, 0.45], pane: [0.7, 0.48, 0.25], formaggio: [0.85, 0.72, 0.38],
  legume: [[0.75, 0.68, 0.4], [0.42, 0.28, 0.16], [0.7, 0.55, 0.22]], registro: [0.45, 0.12, 0.1], orlo: [0.8, 0.62, 0.18],
  merci: ['frutta', 'stoffe', 'vasi', 'sacchi', 'pane', 'frutta', 'stoffe'],
};
/**
 * Dettagli attorno alle case (richiesta dell'utente, 29/11/2026: case «più vive», «molti più elementi»): probabilità
 * per casa. fumo: comignolo che fuma; travetti: teste delle travi sotto la gronda; panca, vasi, secchio: accanto alla
 * porta; legnaia: catasta con la tettoia contro un fianco (solo in campagna); fieno: mucchio davanti alla capanna.
 */
const DETTAGLI_CASA = { fumo: 0.75, travetti: 0.6, panca: { borgo: 0.25, campagna: 0.4, rocca: 0.15 }, vasi: 0.35, secchio: 0.3,
  legnaia: 0.45, fieno: 0.75 };
/**
 * Coperture: pendenza (tangente) [min, max], spessore (m), tinta (moltiplica il colore per vertice: la texture dei
 * tetti è una sola, a lastre irregolari), muschio (quota di vertici verdi verso la gronda), sporto (m).
 * Per contesto, le probabilità di ciascuna.
 */
const TETTI = {
  coppi:    { falda: [0.42, 0.55], spessore: 0.2, tinta: [1.0, 0.6, 0.46], muschio: 0.35, sporto: 0.45 },
  scandole: { falda: [0.62, 0.9], spessore: 0.18, tinta: [0.5, 0.42, 0.34], muschio: 0.55, sporto: 0.5 },
  lastre:   { falda: [0.45, 0.62], spessore: 0.26, tinta: [0.74, 0.73, 0.7], muschio: 0.5, sporto: 0.35 },
  paglia:   { falda: [0.95, 1.25], spessore: 0.5, tinta: [1, 1, 1], muschio: 0.45, sporto: 0.65, paglia: true },
};
const COPERTURE = {
  borgo:    { coppi: 0.25, scandole: 0.35, lastre: 0.25, paglia: 0.15 },
  // villaggi, frazioni e casali in paglia, qualche tetto di scandole; lastre solo in borghi e rocche (utente, 12/12/2026)
  campagna: { coppi: 0, scandole: 0.12, lastre: 0, paglia: 0.88 },
  rocca:    { coppi: 0.3, scandole: 0.25, lastre: 0.45, paglia: 0 },
};
/**
 * Clima del luogo (M8, scelta dell'utente): case diverse al freddo, al temperato (come prima) e al caldo arido.
 * coperture: probabilità per ogni contesto, al posto di COPERTURE; sostituisci: la copertura data da un edificio (stalla
 * in paglia, chiesa in lastre…) diventa questa (null: una a caso tra le coperture del clima); tetti: modifiche a TETTI;
 * legno: quota di case a 2+ piani coi piani alti in tronchi (al posto del graticcio); graticcio: probabilità al posto di
 * GRATICCIO; intonaco: probabilità per le case (al posto di quella del tipo); tinte: tinte dell'intonaco, una per casa;
 * finestre: probabilità in più di saltarne una, scala, alzata (m), imposte (probabilità); porta: scala dell'altezza;
 * comignolo: probabilità e scala; cataste: catasta in più accanto alla porta; ballatoio: probabilità (case a 2+ piani);
 * forno: forno a cupola accanto alle case basse e rurali; campanile: 'tozzo' | 'vela'; colori: al posto di COL.
 */
const CLIMA = {
  temperato: {},
  freddo: {
    coperture: { lastre: 0.5, scandole: 0.5 }, sostituisci: { paglia: 'scandole', coppi: 'lastre' },
    tetti: { lastre: { falda: [0.26, 0.38], sporto: 0.95 }, scandole: { falda: [0.85, 1.1], sporto: 0.85 } },
    legno: 0.75, intonaco: 0.1, finestre: { salta: 0.2, scala: 0.75, alza: 0 }, comignolo: { p: 0.95, scala: 1.45 },
    cataste: 0.6, ballatoio: 0.35, campanile: 'tozzo',
  },
  caldo: {
    coperture: { terrazza: 0.65, coppi: 0.35 }, sostituisci: { paglia: null, scandole: null, lastre: null },
    tetti: { coppi: { falda: [0.16, 0.26], sporto: 0.3 } },
    graticcio: 0, intonaco: 0.9, tinte: [[1.08, 1.07, 1.04], [1.05, 0.93, 0.75], [1.02, 0.97, 0.88]],
    finestre: { salta: 0.2, scala: 0.6, alza: 0.45, imposte: 0.12 }, porta: 0.86, comignolo: { p: 0, scala: 1 },
    forno: 0.2, campanile: 'vela', colori: { intonaco: '#e4d8bd', pietra: '#b8a688' },
  },
};
// Tetto piatto a terrazza (clima caldo): solaio e parapetto basso nel materiale delle pareti.
const TERRAZZA = { sporto: 0.12, solaio: 0.25, parapetto: [0.5, 0.8], spessore: 0.22 };

/**
 * Forma del casale (casa rurale) da un seme, senza il generatore del kit: misure, piani, intonaco, copertura, fienile e
 * pagliaio, colori. La usano il kit (createSosteAPezzi passa `forma` a kit.casa) e la sagoma lontana dei poderi
 * (campagna3d.js, MONDO, 18/12/2026): vicino e lontano restano la stessa casa. Misure in m, colori '#rrggbb'.
 */
export function formaCasale(seme, clima = 'temperato') {
  let s1 = (seme >>> 0) || 1;
  const r = () => ((s1 = (s1 * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let k = 0; k < 4; k++) r();
  const C = CLIMA[clima] ?? CLIMA.temperato, T = TIPI_CASA.rurale;
  const pesca = (tab) => { let x = r(); for (const [k, p] of Object.entries(tab)) if ((x -= p) < 0) return k; return Object.keys(tab)[0]; };
  const largo = T.largo[0] + r() * (T.largo[1] - T.largo[0]), fondo = T.fondo[0] + r() * (T.fondo[1] - T.fondo[0]);
  const piani = T.piani[0] + Math.floor(r() * (T.piani[1] - T.piani[0] + 1));
  const tinta = C.tinte ? C.tinte[Math.floor(r() * C.tinte.length)] : null;
  const intonaco = r() < (C.intonaco ?? T.intonaco);
  let copertura = pesca(C.coperture ?? COPERTURE.campagna);
  if (C.sostituisci && copertura in C.sostituisci) copertura = C.sostituisci[copertura] ?? pesca(C.coperture);
  const fienile = r() < 0.6 ? (r() < 0.5 ? -1 : 1) : 0;         // lato (s) della tettoia del fienile, 0 = niente
  const pagliaio = r() < 0.7, comignolo = r() < (C.comignolo?.p ?? 0.7), pagliaioD = r() * 3;   // pagliaio: distanza in più
  // Colori e altezze per la sagoma (dal pavimento, ~0,15 m sopra il terreno davanti).
  const col = { ...COL, ...C.colori }, Tt = { ...TETTI[copertura], ...C.tetti?.[copertura] };
  const hex = (c, t) => { const k = new THREE.Color(c); if (t) k.setRGB(Math.min(1, k.r * t[0]), Math.min(1, k.g * t[1]), Math.min(1, k.b * t[2])); return '#' + k.getHexString(); };
  const muro = intonaco ? hex(col.intonaco, tinta) : hex(col.pietra);
  const gronda = piani * PIANO;
  const terrazza = copertura === 'terrazza';
  const falda = terrazza ? 0 : (Tt.falda[0] + Tt.falda[1]) / 2;
  return {
    largo, fondo, piani, intonaco, tinta, copertura, fienile, pagliaio, pagliaioD, comignolo,
    gronda, colmo: terrazza ? gronda + 0.65 : gronda + fondo / 2 * falda + (Tt.paglia ? 0.2 : 0.07), falda,
    sporto: terrazza ? TERRAZZA.sporto : Tt.sporto, spessore: terrazza ? TERRAZZA.solaio : Tt.spessore, muro,
    tetto: terrazza ? muro : copertura === 'paglia' ? hex(col.paglia) : hex(COL.tetto, Tt.tinta),
  };
}
const GRATICCIO = { borgo: 0.5, campagna: 0.2, rocca: 0.15, sporto: 0.45, passo: 1.4 };   // probabilità, m
const LUCE_RIFLESSA = 0.2;
const PIANO = 3.0;                         // m: altezza di un piano
const FALDA = 0.47;                        // tangente della pendenza dei tetti (~25°)
const SPORTO = 0.45;                       // m: sporto del tetto
// Irregolarità (richiesta dell'utente: spigoli non tutti lineari, l'idea delle pietre irregolari): pareti fuori
// squadra di ± fuoriSquadra m; cantonali alti `alto`, lunghi `lungo`, profondi `fondo` (m), sporgenti ~`sporge` m.
const IRREGOLARE = { fuoriSquadra: 0.08, alto: [0.32, 0.6], lungo: [0.45, 0.95], fondo: [0.25, 0.4], sporge: 0.025,
  // Cantonali solo su una parte degli spigoli e a tratti (utente: spigoli tutti pieni sembravano restauri di oggi).
  spigolo: 0.3, tratto: [0.3, 0.8], buco: 0.3 };
export const DETTAGLIO = { lontano: 160, zona: 60 };
// Luci notturne (M7, passo 7): finestre accese (emissive, quota secondo l'ora), torce a muro (fiamme a istanze e
// aloni in un solo oggetto per kit) e sorgenti per le PointLight più vicine al cavaliere (main.js).
export const LUCI = {
  // Finestre accese (collaudo dell'utente, 12/12/2026: «troppo uniformi e chiare, sembrano luci elettriche»): fra un
  // arancio cupo e un ambra calda secondo la finestra, più chiare in basso al centro (il fuoco, la candela) e scure ai
  // bordi, con un tremolio lento; forza più bassa.
  finestra: [1.0, 0.52, 0.18], finestraCupa: [0.78, 0.3, 0.08], forzaFinestra: 0.55,
  torcia: { colore: '#ff9a40', intensita: 18, distanza: 19, alone: 3.0, altezza: 2.4 },
  forgia: { colore: '#ff6a20', intensita: 22, distanza: 12 },
  // Lanterna alla porta di ogni casa (richiesta dell'utente, 12/12/2026: di notte i muri non si vedevano): fiamma e
  // alone come le torce, un chiarore caldo sul muro e a terra (`chiarore`, m), e una sorgente per le luci vicine.
  // fiamma a `fiamma` m dal suolo davanti alla porta, a `scosta` m dallo stipite; tutta (fino a `cima` m sopra la staffa)
  // sotto la gronda di quell'edificio meno `gronda` m, altrimenti su un paletto accanto alla porta (collaudo, 12/12/2026)
  lanterna: { colore: '#ffb060', intensita: 14, distanza: 17, fiamma: 2.0, scosta: 0.6, cima: 0.95, gronda: 0.3 },
  // borgo buio con pozze di luce calda (collaudo, 12/12/2026): chiarore ~1,7× più largo e più forte, muri appena schiariti
  chiarore: { largo: 8.5, sotto: 2.4, sopra: 2.6, terra: 7, forza: 0.8, colore: '#ffa24a' },
  // Di notte nei luoghi abitati i muri prendono un poco di luce propria (× emissiva di giorno, a buio pieno).
  muriNotte: 1.4,
};
/** Quota di finestre accese secondo l'ora (0–24): sera la metà, notte fonda poche, all'alba qualcuna. */
export function quotaFinestre(ora) {
  if (ora >= 17 && ora < 21) return 0.5;
  if (ora >= 21) return 0.3;
  if (ora < 4.5) return 0.08;
  return 0.25;
}
/**
 * Segni d'ingresso (richiesta dell'utente, nov. 2026: «i luoghi in un borgo con cui posso interagire dovrebbero essere
 * più riconoscibili»). Linguaggio comune a tutti gli edifici in cui si entra, che le case anonime non hanno: cornice di
 * pietra attorno alla porta con architrave e gradino, insegna a bandiera su braccio di ferro con la tavola dipinta e il
 * simbolo del mestiere in rilievo, lanterna accanto alla porta. Misure in m.
 */
const SEGNI = {
  // Misure scelte guardando le immagini: a 11 m l'insegna deve leggersi senza fermarsi. Tavola grande come una porta
  // stretta, braccio lungo (si vede anche di taglio camminando lungo la via), appesa ad altezza dello sguardo.
  cornice: { stipite: 0.34, sporto: 0.13, architrave: 0.36, gradino: { fuori: 0.55, alto: 0.15 },
    tinta: [1.14, 1.12, 1.06] },                       // pietra più chiara del muro: lo stipite si stacca
  insegna: { alta: 2.6, braccio: 1.3, tavola: [1.15, 0.88], spessore: 0.08, catena: 0.18, simbolo: 1.15,
    ferro: [0.26, 0.28, 0.31] },
  // Tinte della tavola (moltiplicano l'intonaco): forti, perché in ombra scuriscono, e lontane dal colore del muro
  // (una tavola grigia su pietra grigia non si vede). `chiaro`: simbolo chiaro, per le tavole scure.
  tinte: {
    rosso: { t: [1.5, 0.42, 0.3], chiaro: true },        // taverna: boccale chiaro su rosso
    ocra:  { t: [1.5, 1.05, 0.4] },                      // stalla: ferro scuro su ocra
    ferro: { t: [0.22, 0.24, 0.28], chiaro: true },      // fabbro: martello chiaro su quasi nero
    verde: { t: [0.5, 0.95, 0.45] },                     // guaritore
    chiara: { t: [1.18, 1.16, 1.1] },                    // armeria: spada scura su tavola chiara
  },
  simboloChiaro: [1.3, 1.32, 1.34],
};

// Piede degli edifici (richiesta dell'utente, 29/11/2026: terra piena fino al muro, bordo irregolare, più larga davanti
// alla porta; sassi e massi qua e là, non in fila; poi «fino a un metro di media dal muro», poi «ancora più larga»). largo: larghezza media della fascia (m) per contesto (nel borgo i vicoli sono stretti: oltre ~1 m coprirebbe il selciato da muro a muro); varia: quanto cambia lungo
// il giro (±, quota); sagrato: m in più davanti alla porta, per contesto (nel borgo c'è il selciato), largo `sagratoLargo`
// m lungo la facciata; macchie: allargamenti a caso [quante], di `macchia` m. Sassi: uno ogni ~passoSassi m di giro
// (a volte a gruppetti di 2–3), di `sasso` m, contro il muro con probabilità `controMuro`, se no fino a `lontano` m.
// Massi (solo in campagna, nel borgo e nella rocca i vicoli sono stretti): quanti con probabilità `massi`, di `masso` m,
// contro i fianchi e il retro, mai a meno di `spazio` m da un altro ostacolo alto (si passa sempre). Porta: niente sassi
// entro `porta` m dal suo asse.
// Prova del contatto oggetti–terreno (`?suolo=prova`, con VEGETAZIONE): la stessa costante del terreno. Fasce al piede
// anche di rovine, pontili, maestà dei crocevia e fienili su pali; spenta senza il parametro.
export { SUOLO_PROVA } from './terrain.js';
import { SUOLO_PROVA } from './terrain.js';

const BASE = { largo: { campagna: [1.4, 1.8], borgo: [0.8, 1.1], rocca: [0.8, 1.1] }, varia: 0.45, sagrato: { campagna: [1.1, 1.9], borgo: [0.35, 0.7], rocca: [0.25, 0.5] },
  sagratoLargo: [0.9, 1.4], macchie: [0, 2], macchia: [0.35, 0.8],
  passoSassi: 3, sasso: [0.16, 0.5], gruppo: 0.35, controMuro: 0.6, lontano: 1.5,
  massi: [0.35, 0.45, 0.2], masso: [0.45, 0.9], spazio: 1.5, porta: 1.5 };

/** Tipi di casa: larghezza (lungo la via) e profondità [min, max] in m, piani [min, max], intonaco (probabilità). */
export const TIPI_CASA = {
  schiera: { largo: [5.5, 8], fondo: [7, 9.5], piani: [2, 3], intonaco: 0.45 },
  bassa:   { largo: [5, 7], fondo: [6, 8], piani: [1, 1], intonaco: 0.25 },
  torre:   { largo: [4.5, 5.5], fondo: [4.5, 5.5], piani: [3, 4], intonaco: 0.1 },
  bottega: { largo: [6.5, 9], fondo: [8, 10], piani: [2, 2], intonaco: 0.5 },
  rurale:  { largo: [8, 11], fondo: [6.5, 8], piani: [1, 2], intonaco: 0.35 },
};

/**
 * Palazzo come complesso (rocca3d.js lo chiede con `misure.forma`): ala (fondo, m), quanto sporge in avanti dalla
 * facciata, piani delle ali, torre in testa all'ala (lato, L), profondità del portico (L), fontana (m dal fondo del cortile,
 * U e C), ala davanti con l'androne (C).
 */
export const PALAZZO_COMPLESSO = {
  L: { ala: 7, avanti: 16, piani: 2, torre: 7, portico: 2.6 },
  U: { ala: 7.5, avanti: 18, piani: 3, fontana: 5 },
  // Corte chiusa (città): le ali arrivano fino all'ala davanti (`fronte` m di fondo, `pianiFronte`), divisa dall'androne
  // (`androne` m di luce, arco alto `alto` m) che porta nel cortile d'onore.
  C: { ala: 7.5, avanti: 24, piani: 3, fontana: 5, fronte: 8, pianiFronte: 2, androne: 4.4, alto: 5 },
};

/** Edifici nominati: misure (largo × fondo, m), piani, materiale delle pareti. */
export const EDIFICI = {
  stalla:    { nome: 'Stalla', largo: 14, fondo: 7, piani: 1, intonaco: false, recinto: 8, copertura: 'paglia',
    insegna: { tinta: 'ocra', simbolo: 'ferro' } },
  taverna:   { nome: 'Taverna', largo: 11, fondo: 9, piani: 2, intonaco: true, graticcio: true, copertura: 'scandole',
    insegna: { tinta: 'rosso', simbolo: 'boccale' } },
  fabbro:    { nome: 'Fabbro', largo: 9, fondo: 7, piani: 1, intonaco: false, tettoia: 4,
    insegna: { tinta: 'ferro', simbolo: 'martello' } },
  guaritore: { nome: 'Guaritore', largo: 7, fondo: 7, piani: 2, intonaco: true, graticcio: true,
    insegna: { tinta: 'verde', simbolo: 'mortaio' } },
  // Bottega del merciaio dei paesi (decisione dell'utente, 07/12/2026: servizi nei villaggi): vende come il mercato.
  merciaio:  { nome: 'Bottega del merciaio', largo: 7, fondo: 8, piani: 2, intonaco: true, graticcio: true,
    insegna: { tinta: 'ocra', simbolo: 'bilancia' } },
  loggia:    { nome: 'Loggia del mercato', largo: 10, fondo: 6, loggia: true },
  loggiaGrande: { nome: 'Loggia', largo: 16, fondo: 8, loggia: true },
  chiesa:    { nome: 'Chiesa', largo: 11, fondo: 22, piani: 3, intonaco: false, campanile: 4, copertura: 'lastre' },
  cappella:  { nome: 'Cappella', largo: 6, fondo: 10, piani: 2, intonaco: false, campanile: 1.8, copertura: 'lastre' },
  salaArmi:  { nome: "Sala d'armi", largo: 16, fondo: 9, piani: 2, intonaco: false, copertura: 'lastre' },
  armeria:   { nome: 'Armeria', largo: 8, fondo: 6, piani: 1, intonaco: false,
    insegna: { tinta: 'chiara', simbolo: 'spada' } },
  // Pertinenze della corte del signore (M7, passo 10c).
  cucina:    { nome: 'Cucina', largo: 8, fondo: 6, piani: 1, intonaco: false, copertura: 'coppi', comignolone: 1.8 },
  cantina:   { nome: 'Cantina', largo: 7, fondo: 5.5, piani: 1, intonaco: false, copertura: 'lastre', bassa: true },
  colombaia: { nome: 'Colombaia', largo: 3.6, fondo: 3.6, piani: 4, intonaco: false, torretta: true },
  scuderia:  { nome: 'Scuderia del signore', largo: 9, fondo: 6, piani: 1, intonaco: false, copertura: 'coppi' },
  // Ambienti della rocca (richiesta dell'utente, 06/12/2026: a Wilfield il cortile restava vuoto). Lavatoio (vasca
  // sotto una tettoia) e cisterna (vasca murata con la vera) non sono corpi chiusi: vedi lavatoio() e cisterna().
  granaio:    { nome: 'Granaio', largo: 10, fondo: 6.5, piani: 2, intonaco: false, copertura: 'coppi', senzaComignolo: true },
  caserma:    { nome: 'Alloggio della guarnigione', largo: 14, fondo: 7, piani: 2, intonaco: false, copertura: 'lastre' },
  falconiera: { nome: 'Falconiera', largo: 6, fondo: 4.5, piani: 1, intonaco: false, copertura: 'scandole', senzaComignolo: true },
  canile:     { nome: 'Canile della muta', largo: 7, fondo: 4.5, piani: 1, intonaco: false, copertura: 'paglia', recinto: 5,
    portaBassa: true, senzaComignolo: true },
  prigione:   { nome: 'Segrete', largo: 6, fondo: 5, piani: 1, intonaco: false, copertura: 'lastre', portaBassa: true,
    senzaFinestre: true, senzaComignolo: true },
  magazzino:  { nome: 'Magazzino delle vettovaglie', largo: 10, fondo: 6, piani: 1, intonaco: false, copertura: 'coppi', senzaComignolo: true },
  lavatoio:   { nome: 'Lavatoio', largo: 7, fondo: 4.6, lavatoio: true },
  // Fienile di campagna lungo le strade (STRADE-rete, 07/12/2026): tettoia su pali col fieno ammucchiato dentro; riparo
  // per la notte (la porta è il lato aperto davanti).
  fienile:    { nome: 'Fienile', largo: 8, fondo: 6, fienile: true },
  cisterna:   { nome: 'Cisterna', largo: 4.4, fondo: 4.4, cisterna: true },
  // Monastero ed eremo (M8, passo 3): le misure arrivano da chi li costruisce (`misure`), qui solo nome e materiali.
  foresteria: { nome: 'Foresteria', largo: 11, fondo: 7.5, piani: 2, intonaco: true, copertura: 'lastre' },
  infermeria: { nome: 'Infermeria', largo: 8, fondo: 6.5, piani: 1, intonaco: true },
  dormitorio: { nome: 'Dormitorio', largo: 7.3, fondo: 7.5, piani: 2, intonaco: false, copertura: 'lastre' },
  biblioteca: { nome: 'Biblioteca', largo: 7.3, fondo: 7.5, piani: 2, intonaco: false, copertura: 'lastre' },
  refettorio: { nome: 'Refettorio', largo: 7.3, fondo: 7.5, piani: 2, intonaco: false, copertura: 'lastre' },
  // Dimora dei signori nella corte del signore (M7, passo 10b): piano nobile con bifore, cornici, stemma, scala esterna.
  // Più grandi delle case del borgo, in proporzione alla casata (richiesta dell'utente: «ben più maestoso»).
  palazzetto:      { nome: 'Palazzo del signore', largo: 15, fondo: 10, piani: 2, intonaco: false, palazzo: true, copertura: 'lastre' },
  palazzoMinore:   { nome: 'Palazzo del signore', largo: 20, fondo: 11, piani: 3, intonaco: false, palazzo: true, copertura: 'lastre' },
  palazzo:         { nome: 'Palazzo del signore', largo: 26, fondo: 13, piani: 3, intonaco: false, palazzo: true, copertura: 'lastre' },
  palazzoMaggiore: { nome: 'Palazzo del signore', largo: 32, fondo: 14, piani: 4, intonaco: false, palazzo: true, copertura: 'lastre' },
  // Capanna dei pastori (siti `capanna`, js/mondo/siti.js): un vano basso (0,8 piani), porta bassa, nessuna finestra né
  // comignolo né torcia (un riparo povero: niente luce), tetto di paglia/frasche (il clima freddo lo fa di scandole o
  // lastre). Pareti di pietra a secco; `muro: 'legno'` (scelto da chi la costruisce) per quelle di tavole e frasche.
  // Il recinto vuoto per le pecore lo decide chi la costruisce (`misure.recinto`).
  // Luoghi di passo (js/3d/passi3d.js): torre del valico (la torretta del kit, con feritoie al posto dei fori dei
  // colombi e tetto di lastre), corpo di guardia accanto, ospizio sul passo (pietra, due piani, tetto ripido, tettoia per
  // la legna e recinto per le bestie dei viandanti).
  sentinella:  { nome: 'Torre del valico', largo: 4.4, fondo: 4.4, piani: 3, intonaco: false, torretta: true, guardia: true },
  corpoGuardia: { nome: 'Corpo di guardia', largo: 5.2, fondo: 4.2, piani: 1, intonaco: false, copertura: 'lastre' },
  ospizio:     { nome: 'Ospizio del passo', largo: 14, fondo: 9, piani: 2, intonaco: false, copertura: 'scandole', recinto: 7 },
  capanna:   { nome: 'Capanna di pastori', largo: 4.6, fondo: 3.8, piani: 0.8, intonaco: false, copertura: 'paglia',
    portaBassa: true, senzaFinestre: true, senzaComignolo: true },
};

// ─── Texture (una volta) ──────────────────────────────────────────────────

let _tetto = null, _paglia = null, _intonaco = null;
const rndDa = (seme) => () => ((seme = (seme * 1103515245 + 12345) >>> 0) / 4294967296);
const lim = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/**
 * Tetto (512 px = 6,4 m): file di elementi irregolari sovrapposti (lastre, scandole, coppi: la tinta per vertice fa il
 * resto), di larghezza e altezza diverse, col bordo basso consumato e l'ombra della fila sopra. Scala di grigi.
 */
function texturaTetto() {
  if (_tetto) return _tetto;
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), rnd = rndDa(4242);
  g.fillStyle = 'rgb(60,55,50)';
  g.fillRect(0, 0, N, N);
  for (let y = 0; y < N;) {
    const h = 16 + Math.floor(rnd() * 16);
    let x = -Math.floor(rnd() * 40);
    while (x < N) {
      const w = 14 + Math.floor(rnd() * 34), v = 130 + Math.floor(rnd() * 100);
      for (const dx of [0, -N]) {
        const x0 = x + dx + 1, y0 = y - 4, hh = h + 4 + rnd() * 3;
        g.fillStyle = `rgb(${v},${v - 4},${v - 9})`;
        g.beginPath();
        g.moveTo(x0, y0); g.lineTo(x0 + w - 2, y0); g.lineTo(x0 + w - 2 - rnd() * 3, y0 + hh - 3);
        g.quadraticCurveTo(x0 + w / 2, y0 + hh + 3 * (rnd() - 0.3), x0 + rnd() * 3, y0 + hh - 2);
        g.closePath(); g.fill();
        g.fillStyle = 'rgba(15,10,8,0.35)'; g.fillRect(x0, y0 + hh - 2, w - 2, 2);
        if (rnd() < 0.3) { g.fillStyle = `rgba(30,25,20,${0.1 + rnd() * 0.2})`; g.fillRect(x0 + rnd() * w * 0.6, y0 + 2, 2 + rnd() * 6, hh * 0.7); }
      }
      x += w;
    }
    y += h;
  }
  // Le file in alto si ripetono in basso: la texture resta ripetibile anche in verticale (prima fila riscritta).
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const k = (rnd() - 0.5) * 16; d[i] = lim(d[i] + k); d[i + 1] = lim(d[i + 1] + k); d[i + 2] = lim(d[i + 2] + k); }
  g.putImageData(img, 0, 0);
  _tetto = new THREE.CanvasTexture(c);
  _tetto.colorSpace = THREE.SRGBColorSpace;
  _tetto.wrapS = _tetto.wrapT = THREE.RepeatWrapping;
  _tetto.anisotropy = 4;
  return _tetto;
}

/**
 * Terra al piede degli edifici (256 px = 2,5 m, ripetuta nei due versi; coordinate in metri, così la fascia larga davanti
 * alla porta non stira la trama): terra battuta bruna, ghiaia, chiazze di muschio e d'erba. Nell'alpha un rumore fra
 * 0,5 e 1: moltiplicato per l'alpha dei vertici (1 dentro, poco al bordo) e tagliato a 0,5 (alphaTest) fa il bordo
 * frastagliato e a puntini, senza trasparenze da ordinare. L'ombra contro il muro sta nel colore dei vertici.
 */
let _base = null;
function texturaBase() {
  if (_base) return _base;
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), rnd = rndDa(3131);
  const img = g.createImageData(N, N), d = img.data;
  const P = Math.PI * 2 / N;                                   // onde periodiche sulla tela: si ripete senza giunte
  const fasi = Array.from({ length: 8 }, () => rnd() * 6.283);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = (y * N + x) * 4, rumore = rnd() - 0.5;
      const chiazza = 0.5 * Math.sin(P * (2 * x + y) + fasi[0]) + 0.3 * Math.sin(P * (3 * y - 2 * x) + fasi[1]) + 0.2 * Math.sin(P * (5 * x + 4 * y) + fasi[2]);
      d[k] = lim(94 + chiazza * 12 + rumore * 22); d[k + 1] = lim(84 + chiazza * 10 + rumore * 19); d[k + 2] = lim(63 + chiazza * 7 + rumore * 15);
      const onda = 0.5 + 0.25 * Math.sin(P * (4 * x + y) + fasi[3]) + 0.15 * Math.sin(P * (7 * y - 3 * x) + fasi[4]) + 0.1 * Math.sin(P * (11 * x + 9 * y) + fasi[5]);
      d[k + 3] = lim(128 + 127 * Math.min(1, Math.max(0, 0.65 * onda + 0.35 * rnd())));
    }
  }
  g.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';                // ghiaia e chiazze: il colore cambia, l'alpha resta
  const tondo = (x, y, f) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) f(x + dx, y + dy); };
  for (let k = 0; k < 160; k++) {
    const x = rnd() * N, y = rnd() * N, rr = 1 + rnd() * 2.5, v = 90 + Math.floor(rnd() * 60), a = rnd() * 3;
    g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
    tondo(x, y, (xx, yy) => { g.beginPath(); g.ellipse(xx, yy, rr * 1.3, rr, a, 0, Math.PI * 2); g.fill(); });
  }
  for (let k = 0; k < 26; k++) {
    const x = rnd() * N, y = rnd() * N, rr = 8 + rnd() * 22, muschio = rnd() < 0.5;
    tondo(x, y, (xx, yy) => {
      const gr = g.createRadialGradient(xx, yy, 0, xx, yy, rr);
      gr.addColorStop(0, muschio ? 'rgba(70,88,40,0.55)' : 'rgba(120,105,80,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(xx - rr, yy - rr, 2 * rr, 2 * rr);
    });
  }
  _base = new THREE.CanvasTexture(c);
  _base.colorSpace = THREE.SRGBColorSpace;
  _base.wrapS = _base.wrapT = THREE.RepeatWrapping;
  _base.anisotropy = 4;
  return _base;
}

/** Paglia (512 px = 6,4 m): fili lungo la falda (v), a mazzi in file orizzontali, toni dal dorato al grigio. */
function texturaPaglia() {
  if (_paglia) return _paglia;
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), rnd = rndDa(777);
  g.fillStyle = 'rgb(150,135,100)';
  g.fillRect(0, 0, N, N);
  for (let k = 0; k < 5000; k++) {
    const x = rnd() * N, y = rnd() * N, l = 10 + rnd() * 40, v = 110 + Math.floor(rnd() * 120);
    g.strokeStyle = `rgba(${v + 15},${v + 5},${v - 25},${0.35 + rnd() * 0.4})`;
    g.lineWidth = 0.8 + rnd() * 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y + l); g.stroke();
  }
  for (let y = 0; y < N; y += 40 + Math.floor(rnd() * 20)) {   // bordi dei mazzi
    g.fillStyle = 'rgba(40,30,20,0.25)'; g.fillRect(0, y, N, 3);
  }
  _paglia = new THREE.CanvasTexture(c);
  _paglia.colorSpace = THREE.SRGBColorSpace;
  _paglia.wrapS = _paglia.wrapT = THREE.RepeatWrapping;
  _paglia.anisotropy = 4;
  return _paglia;
}

/** Intonaco (512 px = 6,4 m): chiaro, macchiato, dilavato, con qualche pietra che affiora dove è caduto. */
function texturaIntonaco() {
  if (_intonaco) return _intonaco;
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), rnd = rndDa(9191);
  g.fillStyle = 'rgb(226,220,208)';
  g.fillRect(0, 0, N, N);
  for (let k = 0; k < 90; k++) {                                   // macchie e aloni
    const x = rnd() * N, y = rnd() * N, r = 10 + rnd() * 70, scuro = rnd() < 0.6;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, scuro ? `rgba(110,95,75,${0.06 + rnd() * 0.1})` : `rgba(255,250,240,${0.08 + rnd() * 0.1})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
  for (let k = 0; k < 7; k++) {                                    // intonaco caduto: pietre a vista
    const x0 = rnd() * N, y0 = rnd() * N, w = 30 + rnd() * 60, h = 20 + rnd() * 40;
    for (let s = 0; s < 10; s++) {
      const v = 120 + Math.floor(rnd() * 60);
      g.fillStyle = `rgb(${v + 8},${v},${v - 8})`;
      g.beginPath();
      g.ellipse(x0 + rnd() * w, y0 + rnd() * h, 6 + rnd() * 8, 4 + rnd() * 5, rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (let k = 0; k < 40; k++) {                                   // colature verticali
    const x = rnd() * N, y = rnd() * N, l = 30 + rnd() * 120;
    const gr = g.createLinearGradient(0, y, 0, y + l);
    gr.addColorStop(0, `rgba(90,80,65,${0.08 + rnd() * 0.08})`); gr.addColorStop(1, 'rgba(90,80,65,0)');
    g.fillStyle = gr; g.fillRect(x, y, 2 + rnd() * 4, l);
  }
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const k = (rnd() - 0.5) * 14; d[i] = lim(d[i] + k); d[i + 1] = lim(d[i + 1] + k); d[i + 2] = lim(d[i + 2] + k); }
  g.putImageData(img, 0, 0);
  _intonaco = new THREE.CanvasTexture(c);
  _intonaco.colorSpace = THREE.SRGBColorSpace;
  _intonaco.wrapS = _intonaco.wrapT = THREE.RepeatWrapping;
  _intonaco.anisotropy = 4;
  return _intonaco;
}

// ─── Geometrie ────────────────────────────────────────────────────────────

/** Solido a 6 facce da 4 punti sopra e 4 sotto ([x, y, z], stesso ordine), facce verso l'esterno. */
function esaedro(sopra, sotto) {
  const V = [...sotto, ...sopra];
  const C = [0, 1, 2].map((k) => V.reduce((s, v) => s + v[k], 0) / 8);
  const facce = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  const pos = [];
  for (const f of facce) {
    const [a, b, c, d] = f.map((i) => V[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (Math.hypot(...n) < 1e-9) {                     // primo triangolo degenere (timpani): l'altro
      const w2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      n = [w[1] * w2[2] - w[2] * w2[1], w[2] * w2[0] - w[0] * w2[2], w[0] * w2[1] - w[1] * w2[0]];
    }
    const fc = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4 - C[k]);
    const tri = n[0] * fc[0] + n[1] * fc[1] + n[2] * fc[2] >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of tri) pos.push(...p);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * Masso (piede degli edifici): icosaedro suddiviso una volta (80 facce) e deformato da onde nello spazio, così i vertici
 * doppi si spostano uguali e le facce restano chiuse; base un po' schiacciata. Raggio ~0,5, centro all'origine.
 */
function geoMasso() {
  const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.16 * Math.sin(x * 7.1 + y * 3.3) * Math.cos(z * 5.7 - x * 2.1) + 0.08 * Math.sin(y * 11.3 + z * 9.1);
    p.setXYZ(i, x * k, y < 0 ? y * k * 0.7 : y * k, z * k);
  }
  g.computeVertexNormals();
  return rifinisci(g.index ? g.toNonIndexed() : g, false);
}

/** Costruzione a pezzi (M7 passo 9): un pezzo dura al più ~PEZZO_MS ms prima di cedere il passo (yield). */
export const PEZZO_MS = 3;
/** Porta a termine un generatore «a pezzi» in un colpo e ne restituisce il risultato. */
export function completaPezzi(gen) {
  for (;;) { const r = gen.next(); if (r.done) return r.value; }
}

/**
 * Crea un kit di edifici.
 * @param {object} o
 * @param {(u:number, v:number) => number} o.X  da locale a blocco
 * @param {(u:number, v:number) => number} o.Z
 * @param {number} o.ux  rotazione delle direzioni (verso del luogo; 1, 0 per il blocco)
 * @param {number} o.uz
 * @param {(u:number, v:number) => number} o.terreno  quota del terreno nel punto locale
 * @param {object} [o.luogo]  per il tono di fondo della pietra (tonoDelLuogo)
 * @param {number} [o.seme]
 */
export function creaKit({ X, Z, ux = 1, uz = 0, terreno, luogo = null, seme = 1, nome = 'edifici', contesto = 'borgo', zone: quanteZone = 2, clima = 'temperato', lontano = DETTAGLIO.lontano, abitato = true, curati: usaCurati = true }) {
  let s0 = (seme >>> 0) || 1;
  const rnd = () => ((s0 = (s0 * 1103515245 + 12345) >>> 0) / 4294967296);
  const tono = (c) => (luogo ? tonoDelLuogo(luogo, c) : new THREE.Color(c));
  const CL = CLIMA[clima] ?? CLIMA.temperato, col = { ...COL, ...CL.colori };
  const TT = Object.fromEntries(Object.entries(TETTI).map(([k, t]) => [k, { ...t, ...CL.tetti?.[k] }]));
  const mat = {
    pietra: materialeMuro(tono(col.pietra), LUCE_RIFLESSA),
    intonaco: materialeMuro(tono(col.intonaco), LUCE_RIFLESSA, texturaIntonaco()),
    tetto: materialeMuro(new THREE.Color(COL.tetto), LUCE_RIFLESSA * 0.6, texturaTetto()),
    paglia: materialeMuro(new THREE.Color(COL.paglia), LUCE_RIFLESSA, texturaPaglia()),
    legno: new THREE.MeshLambertMaterial({ color: col.legno, flatShading: true }),
    finestra: new THREE.MeshLambertMaterial({ color: col.finestra }),
    verde: new THREE.MeshLambertMaterial({ color: col.verde, flatShading: true }),
    // Stoffe, merce e tende del mercato: bianco tinto per vertice (colori pieni; l'intonaco con le sue macchie li
    // sbiadiva). Una chiamata in più solo dove c'è un mercato.
    stoffa: new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, flatShading: true }),
  };
  // Finestre accese: colore per istanza r = soglia (0–1); accesa se r < uQuota, quando è buio (uAccese).
  // Il colore per istanza non tinge la finestra (via color_fragment); nel frammento r187 lo segnala USE_COLOR.
  const uLuci = { uAccese: { value: 0 }, uQuota: { value: 0 }, uTempo: { value: 0 } };
  mat.finestra.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uLuci);
    sh.vertexShader = 'varying vec2 vKdP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vKdP = position.xy;');
    const v3 = (a) => `vec3(${a.map((x) => x.toFixed(2)).join(', ')})`;
    sh.fragmentShader = 'uniform float uAccese;\nuniform float uQuota;\nuniform float uTempo;\nvarying vec2 vKdP;\n' + sh.fragmentShader.replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_COLOR
        // vColor: r soglia di accensione · g tono della finestra · b fase del tremolio
        float kdFuoco = 1.0 - smoothstep(0.08, 0.95, length(vKdP * vec2(2.9, 2.0) + vec2(0.0, 0.3)));
        float kdTrem = 0.88 + 0.08 * sin(uTempo * (2.3 + 2.0 * vColor.b) + vColor.b * 40.0) + 0.04 * sin(uTempo * 7.1 + vColor.b * 13.0);
        vec3 kdTono = mix(${v3(LUCI.finestraCupa)}, ${v3(LUCI.finestra)}, vColor.g * 0.7 + kdFuoco * 0.3);
        totalEmissiveRadiance += uAccese * step(vColor.r, uQuota) * kdTono * (0.35 + 0.65 * kdFuoco) * (0.7 + 0.3 * vColor.g) * kdTrem
          * ${LUCI.forzaFinestra.toFixed(2)};
      #endif`);
  };
  mat.finestra.customProgramCacheKey = () => 'finestra-accesa-2';
  const torce = [];                                    // { u, v, y, fu, fv }
  const sorgenti = [];                                 // { x, y, z, colore, intensita, distanza } nel blocco
  mat.legno.emissive.set(col.legno).multiplyScalar(LUCE_RIFLESSA * 0.5);
  // Un materiale usato sia da una mesh normale sia da una InstancedMesh fa ricalcolare a three.js il programma a ogni
  // disegno (instancing sì/no): a ogni fotogramma parametri e chiave del programma per ciascun passaggio, con memoria
  // da liberare. Per porte, travi e imposte (istanze) una copia del legno (docs/PRESTAZIONI.md, «Programmi ricalcolati»).
  mat.legnoIstanze = mat.legno.clone();
  const emissivaGiorno = { pietra: mat.pietra.emissive.clone(), intonaco: mat.intonaco.emissive.clone() };
  const parti = { pietra: [], intonaco: [], tetto: [], paglia: [], legno: [], verde: [], stoffa: [] };
  // Pozzi, bancarelle e fienili curati (CURATI, in fondo al file): istanze { tipo, u, v, y, fu, fv, … }, messe in
  // chiudiAPezzi. Chi li mette fa i tiri a caso e le collisioni di prima; `scarta` toglie le geometrie fatte da allora
  // (e i dettagli a istanze), così il resto del luogo resta com'era.
  const curati = [];
  const segnoParti = () => ({ n: Object.fromEntries(Object.entries(parti).map(([k, l]) => [k, l.length])), d: dettagli.length });
  const scarta = (S) => {
    for (const [k, n] of Object.entries(S.n)) for (const g of parti[k].splice(n)) g.dispose();
    dettagli.length = S.d;
  };
  const scegli = (tabella) => { let x = rnd(); for (const [k, p] of Object.entries(tabella)) { if ((x -= p) < 0) return k; } return Object.keys(tabella)[0]; };
  /** Segna una geometria con tinta (moltiplica il colore), muschio (verde verso il basso) ed edera (verde al piede). */
  const segna = (g, o) => { Object.assign(g.userData, o); return g; };
  const sagome = [];                                   // scatole invisibili per la camera
  const piedi = [];                                    // fasce di terra attorno agli edifici (piede())
  const sassiPiede = [];                               // sassi e massi del piede, sistemati in chiudi()
  const fumi = [];                                     // comignoli che fumano: { u, v, y } (cima)
  const scatole = [];                                  // collisioni (locali)
  // Piante dei volumi (corpi col loro sporto, tettoie, logge, torrette) per la verifica delle sovrapposizioni: `id` è
  // l'edificio o la casa a cui appartengono (i pezzi dello stesso si toccano di proposito).
  const piante = [];
  let idPianta = null, chiPianta = null, contaPiante = 0;
  // Passaggi riservati davanti alle porte (borgo3d.js, riserva()): cataste, botti, panche, pagliai e forni non ci vanno.
  const passaggi = [];
  const riserva = (L) => passaggi.push(L);
  const nelPassaggio = (u, v, r) => passaggi.some((P) => {
    const du = u - P.c[0], dv = v - P.c[1];
    return Math.abs(du * P.s[0] + dv * P.s[1]) < P.a + r && Math.abs(du * P.f[0] + dv * P.f[1]) < P.b + r;
  });
  const pid = () => idPianta ?? ++contaPiante;     // fuori da un edificio o da una casa ogni pezzo fa da sé
  const conId = (fn) => (...a) => {
    const prima = [idPianta, chiPianta]; idPianta = ++contaPiante; chiPianta = typeof a[0] === 'string' ? a[0] : a[0]?.tipo ?? 'casa';
    try { return fn(...a); } finally { [idPianta, chiPianta] = prima; }
  };
  const rampe = [];                                    // suoli in salita (scalinata del palazzo): { c, s, f, a, d0, d1, d2, y0, y1 } locali
  const dettagli = [];                                 // { tipo, u, v, y, fu, fv, sx, sy, sz }
  const edifici = [];                                  // edifici nominati: { tipo, nome, porta: { u, v, fu, fv } }
  const posti = [];                                    // dove stanno le persone del mercato: { tipo: 'banco'|'loggia', u, v, fu, fv, … }
  let case_ = 0;
  // Fianchi vicini alla cinta del borgo (`fianco` di corpo): quanti, e quante gronde laterali accorciate perché toccavano.
  const fianchiMura = { vicini: 0, corretti: 0 };
  /** Sporto laterale A − a del tetto, accorciato se la gronda (quota `basso`) tocca il muro accanto (`fianco`). */
  const fiancoLibero = (A, a, basso, fianco) => {
    if (!fianco) return A;
    fianchiMura.vicini++;
    if (A - a <= fianco.libero - 0.08 || basso > fianco.cima + 1.2) return A;   // passa a lato, o sopra i merli
    fianchiMura.corretti++;
    return a + Math.max(0.04, fianco.libero - 0.08);
  };
  let ultimaPorta = null;
  let senzaMassi = false;                              // mulino: sul fianco c'è la ruota, che il kit non conosce                              // l'ultima porta messa da facciata(): la sua altezza serve alla cornice
  const P = (u, v, y) => [X(u, v), y, Z(u, v)];
  const q4 = (pp) => pp.map(([u, v]) => [X(u, v), Z(u, v)]);

  /** Rettangolo locale: centro c, asse s (lungo la via), fronte f; mezze misure a (lungo s), b (lungo f). */
  const rett = (c, s, f, a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]].map(([i, j]) => [c[0] + s[0] * i + f[0] * j, c[1] + s[1] * i + f[1] * j]);

  /** Quote del terreno sotto un rettangolo (angoli, mezzerie, centro). */
  function quote(c, s, f, a, b) {
    let mn = Infinity, mx = -Infinity;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const h = terreno(c[0] + s[0] * a * i + f[0] * b * j, c[1] + s[1] * a * i + f[1] * b * j);
      if (h < mn) mn = h; if (h > mx) mx = h;
    }
    return { mn, mx };
  }

  /**
   * Tetto a due falde con colmo lungo s, da quota `gronda`, nello stile `stile` (TETTI): pendenza a caso nel suo
   * intervallo, colmo che si incurva un poco a metà, gronde non dritte, muschio; timpani nel materiale delle pareti.
   */
  function tetto(c, s, f, a, b, gronda, materialeTimpano, stile = scegli(CL.coperture ?? COPERTURE[contesto]), { forma = 'due', colmoMax = Infinity, fianco = null } = {}) {
    if (CL.sostituisci && stile in CL.sostituisci) stile = CL.sostituisci[stile] ?? scegli(CL.coperture);
    if (stile === 'terrazza') return terrazza(c, s, f, a, b, gronda, materialeTimpano);
    const T = TT[stile], falda = T.falda[0] + rnd() * (T.falda[1] - T.falda[0]);
    if (forma === 'falda') return tettoUnaFalda(c, s, f, a, b, gronda, materialeTimpano, T, falda, colmoMax, fianco);
    if (forma === 'padiglione') return tettoPadiglione(c, s, f, a, b, gronda, T, falda);
    const SP = T.sporto * (0.8 + rnd() * 0.4), Bf = b + SP;
    // Le gronde scendono a caso (e la paglia di 10 cm in più): senza alzare un poco la falda, sopra la linea del muro la
    // sua faccia restava sotto lo spigolo dei timpani e delle pareti, che bucavano la copertura (segnalazione dell'utente:
    // capanna con un riquadro di pietra sopra la paglia). L'alzata resta minore dello spessore: sotto non si apre nulla.
    const alza = T.paglia ? 0.2 : 0.07;
    const colmo = gronda + b * falda + alza, basso = gronda - SP * falda + alza, cala = (0.05 + rnd() * 0.12) * a;
    const A = fiancoLibero(a + SP * 0.8, a, basso, fianco);
    const n = Math.max(2, Math.round(2 * A / 1.6));
    const yc = (t) => colmo - cala * Math.sin(Math.PI * t) + (rnd() - 0.5) * 0.04;   // colmo che si incurva
    const ridge = Array.from({ length: n + 1 }, (_, k) => yc(k / n));
    ridge[0] = colmo; ridge[n] = colmo;
    for (const lato of [-1, 1]) {
      const gr = Array.from({ length: n + 1 }, () => basso + (rnd() - 0.5) * 0.12 - (T.paglia ? 0.1 : 0));
      for (let k = 0; k < n; k++) {
        const i0 = -A + 2 * A * k / n, i1 = -A + 2 * A * (k + 1) / n;
        const sopra = [[i0, 0, ridge[k]], [i1, 0, ridge[k + 1]], [i1, lato * Bf, gr[k + 1]], [i0, lato * Bf, gr[k]]]
          .map(([i, j, y]) => P(c[0] + s[0] * i + f[0] * j, c[1] + s[1] * i + f[1] * j, y));
        const sotto = sopra.map(([x, y, z]) => [x, y - T.spessore, z]);
        const g = segna(esaedro(sopra, sotto), { tinta: T.tinta, muschio: T.muschio });
        g.userData.asse = [ux * s[0] - uz * s[1], uz * s[0] + ux * s[1]];   // file lungo il colmo, elementi lungo la falda
        (T.paglia ? parti.paglia : parti.tetto).push(g);
      }
    }
    for (const lato of [-1, 1]) {                       // timpani
      const pA = P(c[0] + s[0] * lato * a + f[0] * -b, c[1] + s[1] * lato * a + f[1] * -b, gronda);
      const pB = P(c[0] + s[0] * lato * a + f[0] * b, c[1] + s[1] * lato * a + f[1] * b, gronda);
      const pC = P(c[0] + s[0] * lato * a, c[1] + s[1] * lato * a, colmo - alza - 0.05);
      const dx = (ux * s[0] - uz * s[1]) * -lato * 0.3, dz = (uz * s[0] + ux * s[1]) * -lato * 0.3;
      const sopra = [pA, pB, pC, pC], sotto = [pA, pB, pC, pC].map(([x, y, z]) => [x + dx, y, z + dz]);
      materialeTimpano.push(esaedro(sopra, sotto));
    }
    return { colmo, falda, spessore: T.spessore, alza, paglia: !!T.paglia };
  }

  /**
   * Tetto a una falda (edifici addossati alle mura: richiesta dell'utente, 04/12/2026). Il colmo sta contro il muro, sul
   * retro (−f), e la falda scende verso il cortile (+f) con lo sporto; dietro nessuno sporto, così il tetto non entra nella
   * cinta. Pendenza ridotta se il colmo supererebbe `colmoMax` (sotto il cammino di ronda). Fianchi triangolari e una
   * fascia di muro sul retro, sopra la gronda, nel materiale delle pareti.
   */
  function tettoUnaFalda(c, s, f, a, b, gronda, materiale, T, falda0, colmoMax, fianco = null) {
    const falda = Math.max(0.18, Math.min(falda0 * 0.8, (colmoMax - gronda) / (2 * b)));
    const SP = T.sporto * (0.8 + rnd() * 0.4), alza = T.paglia ? 0.2 : 0.07;
    const colmo = gronda + 2 * b * falda + alza, basso = gronda - SP * falda + alza;
    const A = fiancoLibero(a + SP * 0.6, a, basso, fianco);
    const n = Math.max(2, Math.round(2 * A / 1.6));
    for (let k = 0; k < n; k++) {
      const i0 = -A + 2 * A * k / n, i1 = -A + 2 * A * (k + 1) / n, g0 = basso + (rnd() - 0.5) * 0.1, g1 = basso + (rnd() - 0.5) * 0.1;
      const sopra = [[i0, -b, colmo], [i1, -b, colmo], [i1, b + SP, g1], [i0, b + SP, g0]]
        .map(([i, j, y]) => P(c[0] + s[0] * i + f[0] * j, c[1] + s[1] * i + f[1] * j, y));
      const sotto = sopra.map(([x, y, z]) => [x, y - T.spessore, z]);
      const g = segna(esaedro(sopra, sotto), { tinta: T.tinta, muschio: T.muschio });
      g.userData.asse = [ux * s[0] - uz * s[1], uz * s[0] + ux * s[1]];
      (T.paglia ? parti.paglia : parti.tetto).push(g);
    }
    for (const lato of [-1, 1]) {                       // fianchi: triangoli rettangoli col lato alto contro il muro
      const pA = P(c[0] + s[0] * lato * a + f[0] * -b, c[1] + s[1] * lato * a + f[1] * -b, gronda);
      const pB = P(c[0] + s[0] * lato * a + f[0] * b, c[1] + s[1] * lato * a + f[1] * b, gronda);
      const pC = P(c[0] + s[0] * lato * a + f[0] * -b, c[1] + s[1] * lato * a + f[1] * -b, colmo - alza - 0.05);
      const dx = (ux * s[0] - uz * s[1]) * -lato * 0.3, dz = (uz * s[0] + ux * s[1]) * -lato * 0.3;
      const sopra = [pA, pB, pC, pC], sotto = [pA, pB, pC, pC].map(([x, y, z]) => [x + dx, y, z + dz]);
      materiale.push(esaedro(sopra, sotto));
    }
    const Rr = rett([c[0] - f[0] * (b - 0.15), c[1] - f[1] * (b - 0.15)], s, f, a, 0.15);   // muro del retro sopra la gronda
    materiale.push(prisma(q4(Rr), q4(Rr), gronda - 0.1, colmo - alza - 0.05));
    return { colmo, falda, spessore: T.spessore, alza, paglia: !!T.paglia, unaFalda: true };
  }

  /**
   * Tetto a padiglione (palazzo): quattro falde con la stessa pendenza, colmo corto lungo s, niente timpani.
   */
  function tettoPadiglione(c, s, f, a, b, gronda, T, falda) {
    const SP = T.sporto * (0.9 + rnd() * 0.3), A = a + SP, B = b + SP, alza = 0.07;
    const colmo = gronda + b * falda + alza, basso = gronda - SP * falda + alza, R = Math.max(0.3, A - B);
    const pt = (i, j, y) => P(c[0] + s[0] * i + f[0] * j, c[1] + s[1] * i + f[1] * j, y);
    const falde = [
      [[-R, 0, colmo], [R, 0, colmo], [A, B, basso], [-A, B, basso]],
      [[R, 0, colmo], [-R, 0, colmo], [-A, -B, basso], [A, -B, basso]],
      [[R, 0, colmo], [R, 0, colmo], [A, -B, basso], [A, B, basso]],
      [[-R, 0, colmo], [-R, 0, colmo], [-A, B, basso], [-A, -B, basso]],
    ];
    falde.forEach((q, k) => {
      const sopra = q.map(([i, j, y]) => pt(i, j, y)), sotto = sopra.map(([x, y, z]) => [x, y - T.spessore, z]);
      const g = segna(esaedro(sopra, sotto), { tinta: T.tinta, muschio: T.muschio });
      g.userData.asse = k < 2 ? [ux * s[0] - uz * s[1], uz * s[0] + ux * s[1]] : [ux * f[0] - uz * f[1], uz * f[0] + ux * f[1]];
      parti.tetto.push(g);
    });
    return { colmo, falda, spessore: T.spessore, alza, paglia: false };
  }

  /**
   * Tetto piatto a terrazza (clima caldo): solaio che sporge appena e parapetto basso tutt'attorno, nel materiale delle
   * pareti; su una tettoia (pali di legno) solo il piano di legno, come un pergolato coperto.
   */
  function terrazza(c, s, f, a, b, gronda, materiale) {
    const T = TERRAZZA, A = a + T.sporto, B = b + T.sporto, Rs = rett(c, s, f, A, B), top = gronda + T.solaio;
    materiale.push(segna(prisma(q4(Rs), q4(Rs), gronda - 0.05, top), { muschio: 0.15 }));
    if (materiale === parti.legno) return { colmo: top, falda: 0 };
    const h = T.parapetto[0] + rnd() * (T.parapetto[1] - T.parapetto[0]), w = T.spessore;
    for (const j of [-1, 1]) {
      const Rf = rett([c[0] + f[0] * j * (B - w / 2), c[1] + f[1] * j * (B - w / 2)], s, f, A, w / 2);
      const Rl = rett([c[0] + s[0] * j * (A - w / 2), c[1] + s[1] * j * (A - w / 2)], s, f, w / 2, B - w);
      materiale.push(prisma(q4(Rf), q4(Rf), top, top + h), prisma(q4(Rl), q4(Rl), top, top + h));
    }
    return { colmo: top + h, falda: 0 };
  }

  /** Finestre e porte su una facciata (lungo s, normale `n`), `piani` piani da `pavimento`. */
  function facciata(c, s, n, a, piani, pavimento, { porta = 0, finestre = true, bottega = false, daPiano = 0, posti = null, scalaPorta = 1, quotaPorta = null, quotaVecchia = 0 } = {}) {
    // Finestre piccole e poche, non allineate al millimetro; qualcuna con le imposte di legno aperte.
    const passo = 2.8, k = Math.max(1, Math.floor((2 * a - 1) / passo));
    for (let p = daPiano; p < piani; p++) {
      const slot = posti ?? Array.from({ length: k }, (_, i) => -a + 2 * a * (i + 0.5) / k);
      for (const t0 of slot) {
        const t = t0 + (rnd() - 0.5) * 0.4;
        if (p === 0 && porta && Math.abs(t) < (bottega ? 1.8 : 1.1)) continue;
        const FI = CL.finestre;
        if (!finestre || rnd() < (p === 0 ? 0.6 : 0.4) + (FI?.salta ?? 0)) continue;
        const y = pavimento + p * PIANO + (p === 0 ? 1.5 : 1.55) + (rnd() - 0.5) * 0.25 + (FI?.alza ?? 0);
        const sc = FI?.scala ?? 1;
        dettagli.push({ tipo: 'finestra', u: c[0] + s[0] * t + n[0] * 0.04, v: c[1] + s[1] * t + n[1] * 0.04, y, fu: n[0], fv: n[1],
          sx: (0.85 + rnd() * 0.35) * sc, sy: (0.85 + rnd() * 0.3) * sc });
        if (rnd() < (FI?.imposte ?? 0.45)) {                                // imposte aperte contro il muro
          for (const lato of [-1, 1]) {
            const tt = t + lato * 0.55;
            dettagli.push({ tipo: 'imposta', u: c[0] + s[0] * tt + n[0] * 0.07, v: c[1] + s[1] * tt + n[1] * 0.07, y, fu: n[0], fv: n[1] });
          }
        }
      }
    }
    if (porta) {
      dettagli.push(ultimaPorta = { tipo: 'porta', u: c[0] + n[0] * 0.05, v: c[1] + n[1] * 0.05, y: quotaPorta ?? pavimento, yV: quotaVecchia, fu: n[0], fv: n[1],
        ...(bottega ? { sx: 2.17, sy: 1.18 } : { sx: 0.9 + rnd() * 0.2, sy: (0.92 + rnd() * 0.12) * (CL.porta ?? 1) * scalaPorta }) });   // portone: la stessa porta più grande
    }
  }

  /** Travi del graticcio su una facciata (centro c, lungo s, normale n), larga 2·a, tra y0 e y1. */
  function graticcio(c, s, n, a, y0, y1) {
    const sp = 0.06, h = y1 - y0, bay = Math.max(1.1, (2 * a) / Math.max(2, Math.round(2 * a / GRATICCIO.passo)));
    const nb = Math.round(2 * a / bay);
    const at = (t, y, o) => ({ u: c[0] + s[0] * t + n[0] * sp, v: c[1] + s[1] * t + n[1] * sp, y, fu: n[0], fv: n[1], ...o });
    dettagli.push({ tipo: 'trave', ...at(0, y0 + 0.12, { sx: 2 * a + 0.1, sy: 0.24, sz: 0.16 }) });     // dormiente
    dettagli.push({ tipo: 'trave', ...at(0, y1 - 0.1, { sx: 2 * a + 0.1, sy: 0.2, sz: 0.16 }) });       // corrente
    if (rnd() < 0.6) dettagli.push({ tipo: 'trave', ...at(0, y0 + h * 0.45, { sx: 2 * a, sy: 0.14, sz: 0.12 }) });
    const posti = [];
    for (let k = 0; k <= nb; k++) {
      const t = -a + 2 * a * k / nb + (k > 0 && k < nb ? (rnd() - 0.5) * 0.2 : 0);
      dettagli.push({ tipo: 'trave', ...at(t, (y0 + y1) / 2, { sx: 0.18, sy: h, sz: 0.15 }) });
      if (k < nb) posti.push(-a + 2 * a * (k + 0.5) / nb);
    }
    for (const k of [0, nb - 1]) {                          // controventi nelle campate di testa
      const t = -a + 2 * a * (k + 0.5) / nb, l = Math.hypot(bay, h - 0.3), ang = Math.atan2(h - 0.3, bay) * (k === 0 ? 1 : -1);
      dettagli.push({ tipo: 'trave', ...at(t, (y0 + y1) / 2, { sx: l, sy: 0.14, sz: 0.12, rot: ang }) });
    }
    return posti.slice(1, -1);                              // le finestre stanno nelle campate di mezzo
  }

  /**
   * Una casa (o il corpo di un edificio): zoccolo di pietra fino al terreno più basso, pareti, tetto, finestre.
   * c: centro; f: fronte (verso la via); largo lungo la via, fondo di traverso; quota: pavimento dato (rocca).
   * I piani alti possono essere a graticcio e sporgere (GRATICCIO); muschio ed edera al piede di alcune case.
   */
  function corpo({ c, f, largo, fondo, piani, intonaco, quota = null, porta = true, bottega = false, comignolo = true, finestre = true, retro = true, legno = null, copertura, tinta = null, scalaPorta = 1, muro = null, formaTetto = 'due', colmoMax = Infinity, fianco = null }) {
    if (formaTetto === 'falda') { retro = false; legno = false; }      // addossato alle mura: niente retro, niente graticcio sporgente
    const s = [-f[1], f[0]], a = largo / 2, b = fondo / 2;
    const { mn, mx } = quote(c, s, f, a, b);
    ultimaPorta = null;
    // In pendio il pavimento non sta sul punto più alto della pianta, o sul lato a valle la porta resterebbe sospesa
    // in aria (fino a un paio di metri): segue il terreno davanti alla facciata e la casa si interra a monte, come
    // nei borghi veri. L'interro cresce coi piani: una casa bassa non può sparire nel pendio.
    const qFronte = terreno(c[0] + f[0] * (b + 0.4), c[1] + f[1] * (b + 0.4));
    const interro = Math.min(2.2, 0.5 + (piani - 1) * 1.1);
    const pavimento = quota ?? clamp(qFronte + 0.15, mx + 0.15 - interro, mx + 0.15);
    // Quel che resta del dislivello lo prende la soglia: la porta sta sempre sul terreno, non sopra lo zoccolo.
    // Con la quota data (rocca: il piano del cortile, sopra il terreno naturale del terrapieno) la soglia sta sul piano:
    // seguiva il terreno naturale davanti e la porta restava a metà sotto il cortile (segnalazione dell'utente, 07/12/2026).
    const sogliaPorta = quota !== null ? pavimento + 0.15 : Math.min(pavimento, qFronte + 0.1);
    const R = rett(c, s, f, a, b);
    const umido = rnd() < 0.45 ? 1.2 + rnd() * 1.8 : 0;   // edera e muffa al piede (m)
    parti.pietra.push(segna(prisma(q4(R), q4(R), Math.min(mn, pavimento) - 0.6, pavimento + 0.5), { edera: umido, sporco: 1 }));   // zoccolo
    piede(c, s, f, a, b, porta);
    const H = piani * PIANO, gronda = pavimento + H;
    // Pareti un po' fuori squadra (richiesta dell'utente: niente spigoli tutti lineari): ogni angolo spostato di
    // qualche cm, diverso alla base e in cima; il tetto sporge e copre la differenza.
    const storto = (RR) => RR.map(([u, v]) => [u + (rnd() - 0.5) * 2 * IRREGOLARE.fuoriSquadra, v + (rnd() - 0.5) * 2 * IRREGOLARE.fuoriSquadra]);
    let aGraticcio = legno ?? (piani >= 2 && rnd() < (CL.graticcio ?? GRATICCIO[contesto]));
    // Clima freddo: piani alti in tronchi al posto del graticcio (anche dove l'edificio lo chiede, come la taverna).
    const aTronchi = !!CL.legno && legno !== false && piani >= 2 && (aGraticcio || rnd() < CL.legno);
    if (aTronchi || CL.graticcio === 0) aGraticcio = false;
    let bT = b;                                               // mezza profondità del tetto (sporto del graticcio)
    const fr = [c[0] + f[0] * b, c[1] + f[1] * b], rt = [c[0] - f[0] * b, c[1] - f[1] * b];
    // Lo sporto dei piani alti solo dove c'è posto: non entra nei volumi già posati di altri edifici (segnalazione
    // dell'utente a Wilfield, 07/12/2026: il graticcio di una casa compenetrava la testata della vicina).
    const mio = idPianta;
    const sporge = (aa, bb) => !piante.some((P) => P.id !== mio && !(P.cosa === 'lotto' && Math.hypot(P.c[0] - c[0], P.c[1] - c[1]) < 0.01)
      && siToccano(P, { c, s, f, a: aa, b: bb }, -0.05));
    let aT = a;
    if (aGraticcio) {
      // Piano terra in pietra, piani alti intonacati a graticcio che sporgono davanti e dietro.
      parti.pietra.push(segna(prisma(q4(storto(R)), q4(storto(R)), pavimento + 0.5, pavimento + PIANO), { edera: umido }));
      const j = [GRATICCIO.sporto, GRATICCIO.sporto / 2, 0].find((x) => x === 0 || sporge(a, b + x)), Rj = rett(c, s, f, a, b + j);
      bT = b + j;
      parti.intonaco.push(prisma(q4(storto(Rj)), q4(storto(Rj)), pavimento + PIANO, gronda));
      parti.legno.push(prisma(q4(Rj), q4(Rj), pavimento + PIANO - 0.22, pavimento + PIANO));   // testate dei travetti
      for (let p = 1; p < piani; p++) {
        const y0 = pavimento + p * PIANO, y1 = y0 + PIANO;
        const pf = graticcio([c[0] + f[0] * bT, c[1] + f[1] * bT], s, f, a, y0, y1);
        const pr = graticcio([c[0] - f[0] * bT, c[1] - f[1] * bT], s, [-f[0], -f[1]], a, y0, y1);
        for (const lato of [-1, 1]) graticcio([c[0] + s[0] * lato * a, c[1] + s[1] * lato * a], [f[0], f[1]], [s[0] * lato, s[1] * lato], bT, y0, y1);
        facciata([c[0] + f[0] * bT, c[1] + f[1] * bT], s, f, a, p + 1, pavimento, { finestre, daPiano: p, posti: pf });
        if (retro) facciata([c[0] - f[0] * bT, c[1] - f[1] * bT], s, [-f[0], -f[1]], a, p + 1, pavimento, { finestre, daPiano: p, posti: pr });
      }
      facciata(fr, s, f, a, 1, pavimento, { porta, finestre, bottega, quotaPorta: sogliaPorta, quotaVecchia: mx + 0.15 });
    } else if (aTronchi) {
      // Piano terra in pietra, piani alti in tronchi scuri che sporgono un poco; a volte un ballatoio sul davanti.
      parti.pietra.push(segna(prisma(q4(storto(R)), q4(storto(R)), pavimento + 0.5, pavimento + PIANO), { edera: umido }));
      const j = sporge(a + 0.22, b + 0.22) ? 0.22 : sporge(a + 0.1, b + 0.1) ? 0.1 : 0, Rj = rett(c, s, f, a + j, b + j), tn = 0.85 + rnd() * 0.3;
      bT = b + j; aT = a + j;
      parti.legno.push(segna(prisma(q4(storto(Rj)), q4(storto(Rj)), pavimento + PIANO - 0.1, gronda), { tinta: [tn * 1.75, tn * 1.5, tn * 1.25] }));
      facciata([c[0] + f[0] * bT, c[1] + f[1] * bT], s, f, a, piani, pavimento, { finestre, daPiano: 1 });
      if (retro) facciata([c[0] - f[0] * bT, c[1] - f[1] * bT], s, [-f[0], -f[1]], a, piani, pavimento, { finestre, daPiano: 1 });
      facciata(fr, s, f, a, 1, pavimento, { porta, finestre, bottega, quotaPorta: sogliaPorta, quotaVecchia: mx + 0.15 });
      if (rnd() < (CL.ballatoio ?? 0)) {
        const y = pavimento + PIANO, L = a * (0.55 + rnd() * 0.3), t0 = (rnd() - 0.5) * (a - L), d = 1.0;
        const cb = [c[0] + s[0] * t0 + f[0] * (bT + d / 2), c[1] + s[1] * t0 + f[1] * (bT + d / 2)];
        const Rb = rett(cb, s, f, L, d / 2), Rp = rett([cb[0] + f[0] * (d / 2 - 0.04), cb[1] + f[1] * (d / 2 - 0.04)], s, f, L, 0.04);
        parti.legno.push(prisma(q4(Rb), q4(Rb), y - 0.16, y), prisma(q4(Rp), q4(Rp), y, y + 0.95));
        for (const k of [-1, 1]) {                            // mensole sotto il ballatoio
          const Rm = rett([cb[0] + s[0] * k * (L - 0.2), cb[1] + s[1] * k * (L - 0.2)], s, f, 0.08, d / 2);
          parti.legno.push(prisma(q4(Rm), q4(Rm), y - 0.6, y - 0.16));
        }
      }
    } else {
      // muro 'legno': pareti di tavole (capanna dei pastori), senza cantonali di pietra.
      const tavole = muro === 'legno';
      (tavole ? parti.legno : intonaco ? parti.intonaco : parti.pietra).push(segna(prisma(q4(storto(R)), q4(storto(R)), pavimento + 0.5, gronda),
        tavole ? {} : intonaco ? { edera: 0, tinta } : { edera: umido }));
      if (!tavole) cantonali(c, s, f, a, b, pavimento + 0.5, gronda);
      facciata(fr, s, f, a, piani, pavimento, { porta, finestre, bottega, scalaPorta, quotaPorta: sogliaPorta, quotaVecchia: mx + 0.15 });
      if (retro) facciata(rt, s, [-f[0], -f[1]], a, piani, pavimento, { finestre });
    }
    const tettoFatto = tetto(c, s, f, a, bT, gronda, aTronchi || muro === 'legno' ? parti.legno : aGraticcio || intonaco ? parti.intonaco : parti.pietra, copertura,
      { forma: formaTetto, colmoMax, fianco });
    const T0 = tettoFatto;
    const { colmo, falda } = tettoFatto;
    if (comignolo === 'sì' || (comignolo && rnd() < (CL.comignolo?.p ?? 0.7))) {
      const t = (rnd() - 0.5) * a, dq = -bT * (0.2 + rnd() * 0.4), k = CL.comignolo?.scala ?? 1;
      const d = { tipo: 'comignolo', u: c[0] + s[0] * t + f[0] * dq, v: c[1] + s[1] * t + f[1] * dq,
        y: gronda + (T0.unaFalda ? bT - dq : bT + dq) * falda - 0.3, fu: f[0], fv: f[1], sx: (0.8 + rnd() * 0.5) * k, sy: (0.7 + rnd() * 0.8) * k, sz: (0.8 + rnd() * 0.4) * k };
      dettagli.push(d);
      // Fumo dalle case abitate (richiesta dell'utente): tre su quattro col fuoco acceso.
      if (abitato && rndCasa(c, 7)() < DETTAGLI_CASA.fumo) fumi.push({ u: d.u, v: d.v, y: d.y + 1.4 * d.sy + 0.1 });
    }
    // Travetti sotto la gronda, davanti e dietro (non sotto la paglia, che non li lascia vedere, né sul tetto piatto).
    if (falda > 0 && T0 && !T0.paglia && muro !== 'legno' && rndCasa(c, 11)() < DETTAGLI_CASA.travetti) {
      // Inclinati come la falda e a contatto col suo intradosso (prima orizzontali, sotto il punto più basso: vicino al
      // muro restava un vuoto e da sotto sembravano sospesi, segnalazione del 04/12/2026).
      const L = 0.46, xc = L / 2 - 0.05, y = gronda - T0.spessore + T0.alza - falda * xc - 0.075, n = Math.max(2, Math.round((2 * a - 0.6) / 0.85));
      for (const j of [1, -1]) {
        if (j < 0 && !retro) continue;
        for (let k = 0; k <= n; k++) {
          const t = -a + 0.3 + (2 * a - 0.6) * k / n;
          dettagli.push({ tipo: 'trave', u: c[0] + s[0] * t + f[0] * j * (bT + L / 2 - 0.05), v: c[1] + s[1] * t + f[1] * j * (bT + L / 2 - 0.05), y,
            fu: f[0], fv: f[1], sx: 0.11, sy: 0.13, sz: L, pend: j * Math.atan(falda) });
        }
      }
    }
    // Sagoma per la camera e collisione.
    sagome.push(prisma(q4(R), q4(R), Math.min(mn, pavimento) - 0.5, colmo));
    scatole.push({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: a + 0.05, hw: b + 0.05 });
    // Cima della cornice della porta: sotto la faccia del tetto davanti al muro (sulla capanna, bassa, l'architrave
    // spuntava sopra la paglia), e alta quanto la porta di questa casa.
    const cimaPorta = gronda - falda * (bT - b + SEGNI.cornice.sporto) - 0.1;
    piante.push({ id: pid(), chi: chiPianta, cosa: 'corpo', c, s, f, a: aT, b: Math.max(b, bT),
      ...(ultimaPorta ? { porta: [ultimaPorta.u, ultimaPorta.v], fp: [ultimaPorta.fu, ultimaPorta.fv], yPorta: ultimaPorta.y } : {}) });
    return { pavimento, gronda, colmo, s, a, b, soglia: sogliaPorta, altaPorta: ultimaPorta ? 2.2 * ultimaPorta.sy : null, cimaPorta };
  }

  /**
   * Piede dell'edificio (richieste dell'utente: che sembri appoggiato sul terreno; 29/11/2026: terra piena fino al muro,
   * bordo irregolare, più larga davanti alla porta, sassi e massi qua e là). Una fascia di terra battuta attorno alla
   * pianta, di larghezza che cambia lungo il giro, con un sagrato davanti alla porta e qualche allargamento a caso
   * (la geometria si fa in chiudi()); sassi di misure diverse, a volte a gruppetti, contro il muro o sparsi; in campagna
   * 0–2 massi contro i fianchi o il retro (con collisione). Sassi e massi si sistemano in chiudi(), quando tutti gli
   * ostacoli sono noti: nessuno sopra un altro oggetto, i massi mai dove restringerebbero un passaggio.
   * Un generatore proprio per casa (dal seme e dal centro): il resto del kit tira gli stessi numeri di prima, così le
   * case non cambiano aspetto per questo.
   */
  function piede(c, s, f, a, b, porta = true, { consuma = true } = {}) {
    if (consuma) consumaComePrima(2 * (2 * a + 2 * b));   // senza: i numeri del kit restano quelli di prima
    let s1 = ((Math.round(c[0] * 8) * 73856093) ^ (Math.round(c[1] * 8) * 19349663) ^ (seme * 83492791)) >>> 0 || 1;
    const r = () => ((s1 = (s1 * 1103515245 + 12345) >>> 0) / 4294967296);
    for (let k = 0; k < 4; k++) r();
    const fra = ([x0, x1]) => x0 + r() * (x1 - x0);
    const giro = 2 * (2 * a + 2 * b);
    const macchie = Array.from({ length: Math.floor(fra(BASE.macchie) + r()) }, () => ({ t: r() * giro, amp: fra(BASE.macchia), w: 0.6 + r() * 0.9 }));
    const sg = BASE.sagrato[contesto] ?? BASE.sagrato.borgo;
    piedi.push({ c, s, f, a, b, w: fra(BASE.largo[contesto] ?? BASE.largo.borgo), fasi: [r(), r(), r()].map((x) => x * 6.283),
      sagrato: porta ? fra(sg) : 0, sigma: fra(BASE.sagratoLargo), macchie });
    // Punto del perimetro a distanza t dall'angolo davanti a sinistra (giro: davanti, destra, retro, sinistra).
    const sulGiro = (t) => {
      t = ((t % giro) + giro) % giro;
      if (t < 2 * a) return { i: -a + t, j: b, ni: 0, nj: 1 };
      if ((t -= 2 * a) < 2 * b) return { i: a, j: b - t, ni: 1, nj: 0 };
      if ((t -= 2 * b) < 2 * a) return { i: a - t, j: -b, ni: 0, nj: -1 };
      t -= 2 * a; return { i: -a, j: -b + t, ni: -1, nj: 0 };
    };
    const casa = [c[0], c[1]];
    const posa = (i, j, dim, masso = false) => {
      const u = c[0] + s[0] * i + f[0] * j, v = c[1] + s[1] * i + f[1] * j, ang = r() * Math.PI * 2;
      const sy = dim * (masso ? 0.55 + r() * 0.25 : 0.45 + r() * 0.35);      // mezzi interrati: si vede poco più di metà
      sassiPiede.push({ tipo: masso ? 'masso' : 'sasso', u, v, fu: Math.cos(ang), fv: Math.sin(ang), rot: (r() - 0.5) * 0.5,
        sx: dim * (0.9 + r() * 0.5), sy, sz: dim * (0.75 + r() * 0.45), casa, masso });
    };
    // Sassi: posti a caso sul giro (non a passo fisso), a volte due o tre vicini; niente davanti alla porta.
    const quanti = Math.round(giro / BASE.passoSassi * (0.6 + r() * 0.8));
    for (let k = 0; k < quanti; k++) {
      const p = sulGiro(r() * giro), contro = r() < BASE.controMuro;
      const fuori = contro ? 0.03 + r() * 0.15 : 0.35 + r() * BASE.lontano;
      const n = r() < BASE.gruppo ? 2 + Math.floor(r() * 2) : 1;
      for (let q = 0; q < n; q++) {
        const lungo = q ? (r() - 0.5) * 1.0 : 0, via = Math.max(0.03, fuori + (q ? (r() - 0.5) * 0.5 : 0));
        const dim = BASE.sasso[0] + (BASE.sasso[1] - BASE.sasso[0]) * r() ** 1.4;   // più piccoli che grandi
        const i = p.i + p.nj * lungo + p.ni * (via + dim * 0.35), j = p.j - p.ni * lungo + p.nj * (via + dim * 0.35);
        if (porta && j > b - 0.01 && Math.abs(i) < BASE.porta) continue;
        posa(i, j, dim);
      }
    }
    // Massi: solo in campagna (nel borgo e nella rocca i vicoli sono stretti), contro i fianchi o il retro.
    if (contesto === 'campagna' && !senzaMassi) {
      let x = r(), quantiM = 0;
      for (const p of BASE.massi) { if ((x -= p) < 0) break; quantiM++; }
      for (let k = 0; k < quantiM; k++) {
        const lato = Math.floor(r() * 3), dim = fra(BASE.masso);       // 0 destra, 1 retro, 2 sinistra
        const via = dim * 0.42 + 0.05 + r() * 0.2;
        let i, j;
        if (lato === 1) { i = (r() * 2 - 1) * (a - 0.3); j = -b - via; }
        else { i = (lato === 0 ? 1 : -1) * (a + via); j = -b + 0.3 + r() * 1.2 * b; }   // verso il retro
        posa(i, j, dim, true);
      }
    }
  }

  /**
   * Generatore proprio di una casa (dal seme del kit, dal centro e da un `sale` per ogni uso): i dettagli aggiunti dopo
   * non spostano i numeri del generatore del kit, così tetti, piani e graticci delle case restano quelli di prima.
   */
  function rndCasa(c, sale) {
    let s1 = ((Math.round(c[0] * 8) * 73856093) ^ (Math.round(c[1] * 8) * 19349663) ^ (seme * 83492791) ^ (sale * 2654435761)) >>> 0 || 1;
    const r = () => ((s1 = (s1 * 1103515245 + 12345) >>> 0) / 4294967296);
    for (let k = 0; k < 4; k++) r();
    return r;
  }

  /** Tira dal generatore del kit quanti numeri tirava il piede di prima (un sasso ogni 1,1 m del giro con prob. 0,45). */
  function consumaComePrima(giro) {
    rnd();
    for (let k = 0, n = Math.round(giro / 1.1); k < n; k++) if (rnd() <= 0.45) for (let q = 0; q < 8; q++) rnd();
  }

  /**
   * Cantonali: blocchi di pietra agli spigoli verticali, di misure diverse e alternati una volta lungo un lato e una
   * lungo l'altro, che sporgono di qualche cm (lo spigolo si legge dentellato, come nelle murature vere). Dettagli a
   * istanze: da lontano spariscono con le finestre.
   */
  function cantonali(c, s, f, a, b, y0, y1, tutti = false) {
    const I = IRREGOLARE;
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      if (!tutti && rnd() > I.spigolo) continue;              // solo alcuni spigoli
      let y = y0, k = rnd() < 0.5 ? 0 : 1;
      const fine = tutti ? y1 : y0 + (y1 - y0) * (I.tratto[0] + rnd() * (I.tratto[1] - I.tratto[0]));
      while (y < fine - 0.15) {
        const h = Math.min(fine - y, I.alto[0] + rnd() * (I.alto[1] - I.alto[0]));
        if (rnd() < I.buco) { y += h; k++; continue; }       // a tratti: qua e là la pietra d'angolo manca
        const L = I.lungo[0] + rnd() * (I.lungo[1] - I.lungo[0]), D = I.fondo[0] + rnd() * (I.fondo[1] - I.fondo[0]);
        const sp = I.sporge * (0.5 + rnd());
        const lungoS = (k++ % 2) === 0;                     // il lato lungo del blocco: lungo s o lungo f
        const ls = lungoS ? L : D, lf = lungoS ? D : L;
        const du = i * (a - ls / 2 + sp), dv = j * (b - lf / 2 + sp);
        dettagli.push({ tipo: 'cantonale', u: c[0] + s[0] * du + f[0] * dv, v: c[1] + s[1] * du + f[1] * dv, y: y + h / 2,
          fu: f[0], fv: f[1], sx: ls, sy: h - 0.03, sz: lf });
        y += h;
      }
    }
  }

  /** Casa di un tipo (TIPI_CASA), misure a caso nel tipo salvo quelle date. */
  const casa = conId(casaDentro);
  function casaDentro({ u, v, fu, fv, tipo = 'schiera', largo, fondo, quota = null, addossato = false, colmoMax = Infinity, fianco = null, forma = null }) {
    // `forma` (formaCasale): misure, piani, intonaco, copertura, fienile e pagliaio dati, non dal generatore del kit.
    const T = TIPI_CASA[tipo] ?? TIPI_CASA.schiera, M = forma;
    const L = M?.largo ?? largo ?? T.largo[0] + rnd() * (T.largo[1] - T.largo[0]);
    const F = M?.fondo ?? fondo ?? T.fondo[0] + rnd() * (T.fondo[1] - T.fondo[0]);
    const piani = M?.piani ?? T.piani[0] + Math.floor(rnd() * (T.piani[1] - T.piani[0] + 1));
    const tinte = CL.tinte, tinta = M ? M.tinta : tinte ? tinte[Math.floor(rnd() * tinte.length)] : null;
    const r = corpo({ c: [u, v], f: [fu, fv], largo: L, fondo: F, piani, intonaco: M ? M.intonaco : rnd() < (CL.intonaco ?? T.intonaco), quota, bottega: tipo === 'bottega', tinta,
      formaTetto: addossato ? 'falda' : 'due', colmoMax, fianco, ...(M ? { copertura: M.copertura, comignolo: M.comignolo ? 'sì' : false } : {}) });   // retro contro la cinta del borgo: una falda
    if ((tipo === 'rurale' || tipo === 'bassa') && rnd() < (CL.forno ?? 0)) {   // caldo: forno a cupola accanto alla casa
      const lato = rnd() < 0.5 ? -1 : 1, d = r.a + 1.5;
      r.fianco = lato;
      forno(u + r.s[0] * lato * d + fu * r.b * 0.3, v + r.s[1] * lato * d + fv * r.b * 0.3, tinta);
    }
    if (rnd() < (CL.cataste ?? 0)) {                       // freddo: legna accatastata accanto alla porta
      const lato = rnd() < 0.5 ? -1 : 1, t = r.a * 0.62;
      r.occupato = lato;
      catasta(u + r.s[0] * lato * t + fu * (r.b + 0.45), v + r.s[1] * lato * t + fv * (r.b + 0.45), fu, fv, 0.85);
    }
    if (tipo === 'rurale') {
      const lato = M ? (M.fienile || 1) : rnd() < 0.5 ? -1 : 1;
      if (M ? M.fienile : rnd() < 0.6) {                 // fienile: tettoia su pali accanto alla casa
        // Dal lato libero (o niente): non entra nei volumi di altri edifici (verifica dei paesi, 07/12/2026).
        const w = 4.5, mio = idPianta, cT = (l) => [u + r.s[0] * l * (r.a + w / 2 + 0.2), v + r.s[1] * l * (r.a + w / 2 + 0.2)];
        const proprio = (P) => P.cosa === 'lotto' && Math.hypot(P.c[0] - u, P.c[1] - v) < 0.01;   // il lotto di questa casa
        const libero = (l) => !piante.some((P) => P.id !== mio && !proprio(P) && siToccano(P, { c: cT(l), s: r.s, f: [fu, fv], a: w / 2, b: F * 0.45 }, -0.05));
        const l2 = libero(lato) ? lato : libero(-lato) ? -lato : 0;
        if (l2) {
          const segno = segnoParti(), cc = cT(l2), g = r.pavimento + 3.2;
          tettoia(cc, [fu, fv], w, F * 0.9, g);
          r.fianco = l2;
          if (usaCurati) {                               // il fienile curato, col fieno, scalato alla tettoia
            scarta(segno);
            const y = quote(cc, r.s, [fu, fv], w / 2, F * 0.45).mn;
            curati.push({ tipo: 'fienile', u: cc[0], v: cc[1], y, fu, fv, merce: 1,
              sx: w / CURATI.fienile.largo, sz: F * 0.9 / CURATI.fienile.fondo, sy: (g - y) / CURATI.fienile.gronda });
          }
        }
      }
      if (M ? M.pagliaio : rnd() < 0.7) {                 // pagliaio sull'aia, davanti di lato
        const d = r.a + 3 + (M ? M.pagliaioD : rnd() * 3);
        pagliaio(u - r.s[0] * lato * d + fu * (r.b + 4), v - r.s[1] * lato * d + fv * (r.b + 4));
      }
      if (rnd() < 0.5) catasta(u - fu * (r.b + 0.65), v - fv * (r.b + 0.65), -fu, -fv);   // legna contro il retro
    } else if (rnd() < 0.25) {                            // in borgo: botti o legna accanto alla porta
      const lato = rnd() < 0.5 ? -1 : 1, t = r.a * 0.6;
      r.occupato = lato;
      if (rnd() < 0.5) botte(u + r.s[0] * lato * t + fu * (r.b + 0.5), v + r.s[1] * lato * t + fv * (r.b + 0.5));
      else catasta(u + r.s[0] * lato * t + fu * (r.b + 0.45), v + r.s[1] * lato * t + fv * (r.b + 0.45), fu, fv, 0.7);
    }
    vitaAllaPorta(r, [u, v], [fu, fv], tipo);
    if (r.altaPorta && abitato) {                       // lanterna accanto alla porta, dal lato senza botti e cataste
      const lt = (r.occupato ? -r.occupato : 1) * 0.95;
      lanternaPorta([u, v], r.s, [fu, fv], r.b, r.soglia ?? r.pavimento, r.gronda, (tipo === 'bottega' ? 1.1 : 0.55) * Math.sign(lt), LUCI.lanterna, r.a);
    }
    case_++;
    return r;
  }

  /**
   * Attorno alla porta e ai fianchi di una casa (DETTAGLI_CASA): panca contro il muro, vasi con le erbe, secchio,
   * legnaia con la tettoia contro un fianco in campagna. Ai due lati della porta, se non c'è già botte o catasta (i
   * posti a ±0,6 della facciata li usa casa()): qui si sta a ±0,3 e all'angolo opposto.
   */
  function vitaAllaPorta(r, c, f, tipo) {
    const R = rndCasa(c, 23), s = r.s, a = r.a, b = r.b, D = DETTAGLI_CASA;
    const pt = (i, j) => [c[0] + s[0] * i + f[0] * j, c[1] + s[1] * i + f[1] * j];
    // Il lato della porta libero da botti e cataste di casa(); se uno è preso, panca niente e vasi dall'altro.
    const lato = r.occupato ? r.occupato : R() < 0.5 ? -1 : 1;
    if (!r.occupato && a > 2.4 && R() < (D.panca[contesto] ?? D.panca.borgo)) {       // panca contro il muro, fra porta e spigolo
      const t = lato * Math.min(a - 1.15, 1.1 + 0.95), q = pt(t, b + 0.3);
      panca(q[0], q[1], f[0], f[1]);
    }
    if (R() < D.vasi) {                                                // vasi con le erbe dall'altra parte della porta
      for (let k = 0, n = 2 + Math.floor(R() * 2); k < n; k++) {
        const q = pt(-lato * (0.95 + k * 0.38), b + 0.25 + R() * 0.1), h0 = terreno(...q), h = 0.28 + R() * 0.2;
        const g = new THREE.CylinderGeometry(0.15, 0.11, h, 8); g.translate(...P(...q, h0 + h / 2));
        parti.intonaco.push(segna(g, { tinta: [1.15, 0.62, 0.42] }));        // terracotta (intonaco: niente chiamata in più)
        const e = new THREE.SphereGeometry(0.17, 6, 4); e.scale(1, 0.75, 1); e.translate(...P(...q, h0 + h + 0.06));
        parti.verde.push(e);
      }
      const q = pt(-lato * 1.3, b + 0.3);
      scatole.push({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: 0.65, hw: 0.22, cima: terreno(...q) + 0.6 });
    } else if (R() < D.secchio) {                                      // secchio di legno coi cerchi
      const q = pt(-lato * (1.0 + R() * 0.3), b + 0.3), h0 = terreno(...q);
      const g = new THREE.CylinderGeometry(0.17, 0.14, 0.32, 9); g.translate(...P(...q, h0 + 0.16));
      parti.legno.push(segna(g, { tinta: [1.35, 1.2, 1.0] }));
      const cg = new THREE.CylinderGeometry(0.175, 0.175, 0.03, 9); cg.translate(...P(...q, h0 + 0.26));
      parti.legno.push(segna(cg, { tinta: [0.35, 0.35, 0.38] }));
    }
    if (contesto === 'campagna' && tipo !== 'torre' && R() < D.legnaia) {   // legnaia contro un fianco, verso il retro
      const lf = r.fianco ? -r.fianco : R() < 0.5 ? -1 : 1, L = Math.min(2.6, b * 1.3), j0 = -b * 0.25;
      const q = pt(lf * (a + 0.45), j0), h0 = terreno(...q), H = 1.1 + R() * 0.4;
      const Rc = rett(q, f, s, L / 2, 0.35);
      parti.legno.push(segna(prisma(q4(Rc), q4(Rc), h0 - 0.1, [h0 + H, h0 + H * 0.92, h0 + H * 0.96, h0 + H]), { tinta: [1.35, 1.2, 1.05] }));
      for (const k of [-1, 1]) {                                       // due pali e la tettoia di assi
        const qp = pt(lf * (a + 0.9), j0 + k * (L / 2 + 0.05)), Rp = rett(qp, s, f, 0.06, 0.06);
        parti.legno.push(prisma(q4(Rp), q4(Rp), terreno(...qp) - 0.2, h0 + H + 0.3));
      }
      const Rt = rett(pt(lf * (a + 0.5), j0), f, s, L / 2 + 0.25, 0.55), yt = h0 + H + 0.35;
      const alto = (k) => yt + (k ? 0.25 : 0);                         // più alta contro il muro
      const Q = Rt.map(([pu, pv]) => (((pu - c[0]) * s[0] + (pv - c[1]) * s[1]) * lf < a + 0.5 ? alto(1) : alto(0)));
      parti.legno.push(segna(prisma(q4(Rt), q4(Rt), Math.min(...Q) - 0.06, Q), { tinta: [0.85, 0.8, 0.75] }));
      scatole.push({ cu: q[0], cv: q[1], au: f[0], av: f[1], hl: L / 2, hw: 0.4, cima: h0 + H });
    }
  }

  /** Forno a cupola (clima caldo): base tonda e cupola d'intonaco, una bocca scura. */
  function forno(u, v, tinta = null, quota = null) {
    if (nelPassaggio(u, v, 1.1)) return;
    const h0 = quota ?? terreno(u, v), r0 = 0.85 + rnd() * 0.25;
    const b0 = new THREE.CylinderGeometry(r0, r0 * 1.05, 0.7, 10); b0.translate(X(u, v), h0 + 0.3, Z(u, v));
    const cu = new THREE.SphereGeometry(r0 * 0.95, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2); cu.translate(X(u, v), h0 + 0.65, Z(u, v));
    parti.intonaco.push(segna(b0, { tinta, sporco: 1 }), segna(cu, { tinta }));
    const ang = rnd() * Math.PI * 2, fu = Math.cos(ang), fv = Math.sin(ang);
    dettagli.push({ tipo: 'finestra', u: u + fu * (r0 * 0.9), v: v + fv * (r0 * 0.9), y: h0 + 0.55, fu, fv, sx: 0.7, sy: 0.5 });
    scatole.push({ cu: u, cv: v, au: 1, av: 0, hl: r0, hw: r0, cima: h0 + 0.65 + r0 });
    sagome.push(prisma(q4(rett([u, v], [1, 0], [0, 1], r0, r0)), q4(rett([u, v], [1, 0], [0, 1], r0, r0)), h0, h0 + 0.6 + r0));
  }
  // ─── Segni d'ingresso (SEGNI): quello che distingue un edificio in cui si entra da una casa anonima ───

  /** Porta una geometria piana (XY) nel piano verticale di normale (nx, nz) del blocco, centrata in (u, v, y). */
  function nelPiano(g, u, v, y, nu, nv) {
    const nx = ux * nu - uz * nv, nz = uz * nu + ux * nv;
    g.rotateY(Math.atan2(nx, nz));
    g.translate(X(u, v), y, Z(u, v));
    return g;
  }

  /**
   * Cornice della porta: stipiti e architrave di pietra che sporgono dal muro, e un gradino davanti alla soglia.
   * c: centro dell'edificio; f: fronte; b: mezza profondità; soglia: quota della porta; largo: luce della porta.
   */
  function cornicePorta(c, f, b, soglia, largo, altaPorta = null, cima = Infinity) {
    const C = SEGNI.cornice, s = [-f[1], f[0]], st = C.stipite;
    // Stipiti alti quanto la porta (la capanna l'ha bassa); architrave più sottile se il tetto scende basso.
    let alt = altaPorta ? altaPorta + 0.04 : 2.25, arch = C.architrave;
    if (soglia + alt + arch > cima) { arch = Math.max(0.18, cima - soglia - alt); alt = Math.min(alt, cima - soglia - arch); }
    const fr = [c[0] + f[0] * b, c[1] + f[1] * b];
    for (const lato of [-1, 1]) {                       // stipiti
      const t = lato * (largo / 2 + st / 2);
      const R = rett([fr[0] + s[0] * t + f[0] * C.sporto / 2, fr[1] + s[1] * t + f[1] * C.sporto / 2], s, f, st / 2, C.sporto);
      parti.pietra.push(segna(prisma(q4(R), q4(R), soglia - 0.4, soglia + alt), { sporco: 0.6, tinta: C.tinta }));
    }
    const Ra = rett([fr[0] + f[0] * C.sporto / 2, fr[1] + f[1] * C.sporto / 2], s, f, largo / 2 + st, C.sporto);
    parti.pietra.push(segna(prisma(q4(Ra), q4(Ra), soglia + alt, soglia + alt + arch), { tinta: C.tinta }));
    const Rg = rett([fr[0] + f[0] * (C.gradino.fuori / 2 + 0.05), fr[1] + f[1] * (C.gradino.fuori / 2 + 0.05)], s, f,
      largo / 2 + st, C.gradino.fuori / 2);
    parti.pietra.push(segna(prisma(q4(Rg), q4(Rg), soglia - 0.5, soglia + C.gradino.alto), { sporco: 1 }));
    scatole.push({ cu: Rg[0][0] * 0 + fr[0] + f[0] * 0.3, cv: fr[1] + f[1] * 0.3, au: s[0], av: s[1],
      hl: largo / 2 + st, hw: 0.3, cima: soglia + C.gradino.alto });   // si sale camminando
  }

  /** Simbolo del mestiere in rilievo sulla tavola dell'insegna, nel piano di normale (nu, nv). */
  function simbolo(nome, u, v, y, nu, nv, chiaro = false) {
    const ferro = { tinta: chiaro ? SEGNI.simboloChiaro : SEGNI.insegna.ferro }, g = [], K = SEGNI.insegna.simbolo;
    const box = (lx, ly, lz, du, dy) => { const b = new THREE.BoxGeometry(lx, ly, lz); b.translate(du, dy, 0); return b; };
    if (nome === 'boccale') {                           // boccale con manico e schiuma
      const c = new THREE.CylinderGeometry(0.115, 0.125, 0.26, 10);
      c.translate(-0.03, -0.02, 0);
      g.push(c, box(0.045, 0.16, 0.045, 0.12, -0.02));                       // manico
      const sc = new THREE.CylinderGeometry(0.125, 0.115, 0.06, 10);
      sc.translate(-0.03, 0.14, 0);
      sc.scale(K, K, K);
      parti.intonaco.push(segna(nelPiano(sc, u, v, y, nu, nv), { tinta: [1.1, 1.08, 1.0] }));   // schiuma, chiara
    } else if (nome === 'ferro') {                      // ferro di cavallo
      const t = new THREE.TorusGeometry(0.15, 0.038, 5, 9, Math.PI * 1.45);
      t.rotateZ(-Math.PI * 0.73);
      g.push(t);
      for (const i of [-1, 1]) g.push(box(0.05, 0.05, 0.05, i * 0.12, 0.12));
    } else if (nome === 'martello') {                   // martello sopra l'incudine
      g.push(box(0.05, 0.3, 0.05, 0.08, 0.02));                              // manico
      const te = box(0.2, 0.09, 0.09, -0.02, 0.14); te.rotateZ(0.35); g.push(te);
      g.push(box(0.3, 0.07, 0.1, 0, -0.16), box(0.12, 0.07, 0.1, 0, -0.22));  // incudine
    } else if (nome === 'mortaio') {                    // mortaio e pestello
      const m = new THREE.CylinderGeometry(0.15, 0.1, 0.17, 10);
      m.translate(0, -0.08, 0);
      g.push(m, box(0.26, 0.05, 0.05, 0, 0.03));
      const pe = box(0.05, 0.26, 0.05, 0.06, 0.12); pe.rotateZ(-0.5); g.push(pe);
    } else if (nome === 'bilancia') {                   // bilancia a due piatti (merciaio)
      g.push(box(0.04, 0.34, 0.04, 0, 0.0), box(0.34, 0.035, 0.035, 0, 0.15));          // colonna e giogo
      for (const i of [-1, 1]) {
        const p = new THREE.CylinderGeometry(0.08, 0.05, 0.03, 8);
        p.rotateX(Math.PI / 2); p.translate(i * 0.15, -0.02, 0);
        g.push(p, box(0.015, 0.15, 0.015, i * 0.15, 0.07));                          // piatto e cordicella
      }
    } else {                                            // spada
      g.push(box(0.07, 0.42, 0.045, 0, 0.04), box(0.26, 0.055, 0.055, 0, -0.14), box(0.05, 0.12, 0.05, 0, -0.24));
    }
    for (const b of g) { b.scale(K, K, K); parti.pietra.push(segna(nelPiano(b, u, v, y, nu, nv), ferro)); }
  }

  /**
   * Insegna a bandiera: braccio di ferro con puntone, due catenelle e la tavola dipinta appesa, col simbolo in
   * rilievo sulle due facce. Sporge dalla facciata, sopra la porta.
   */
  function insegna(c, f, b, pav, lato, { tinta, simbolo: sim }, gronda = Infinity) {
    const I = SEGNI.insegna, s = [-f[1], f[0]];
    // Sotto la gronda, o il tetto la nasconde: negli edifici a un piano scende a ~2 m.
    const y = Math.min(pav + I.alta, gronda - 0.9);
    const t0 = lato * (1.95 + rnd() * 0.35);                                  // di fianco alla porta, oltre la pensilina
    const base = [c[0] + f[0] * b + s[0] * t0, c[1] + f[1] * b + s[1] * t0];
    const ferro = { tinta: I.ferro };
    const Rb = rett([base[0] + f[0] * I.braccio / 2, base[1] + f[1] * I.braccio / 2], s, f, 0.035, I.braccio / 2);
    parti.pietra.push(segna(prisma(q4(Rb), q4(Rb), y, y + 0.07), ferro));     // braccio
    const Rs = rett([base[0] + f[0] * 0.03, base[1] + f[1] * 0.03], s, f, 0.05, 0.05);
    parti.pietra.push(segna(prisma(q4(Rs), q4(Rs), y - 0.45, y + 0.16), ferro));   // piastra a muro
    const Rp = rett([base[0] + f[0] * I.braccio * 0.33, base[1] + f[1] * I.braccio * 0.33], s, f, 0.03, I.braccio * 0.3);
    parti.pietra.push(segna(prisma(q4(Rp), q4(Rp), y - 0.34, [y, y - 0.26, y - 0.26, y]), ferro));   // puntone obliquo
    const [tl, tw] = I.tavola, yT = y - I.catena;
    for (const d of [I.braccio - tl / 2 - 0.08, I.braccio - tl / 2 + tl - 0.16]) {   // catenelle
      const Rc = rett([base[0] + f[0] * d, base[1] + f[1] * d], s, f, 0.018, 0.018);
      parti.pietra.push(segna(prisma(q4(Rc), q4(Rc), yT, y), ferro));
    }
    const cT = [base[0] + f[0] * (I.braccio - tl / 2 + 0.02), base[1] + f[1] * (I.braccio - tl / 2 + 0.02)];
    const col = SEGNI.tinte[tinta] ?? SEGNI.tinte.chiara;
    const Rt = rett(cT, s, f, I.spessore / 2, tl / 2);
    parti.intonaco.push(segna(prisma(q4(Rt), q4(Rt), yT - tw, yT), { tinta: col.t }));
    const Rc2 = rett(cT, s, f, I.spessore / 2 + 0.012, tl / 2 + 0.03);       // cornice di legno attorno
    parti.legno.push(prisma(q4(Rc2), q4(Rc2), yT - tw - 0.03, yT - tw + 0.05),
      prisma(q4(Rc2), q4(Rc2), yT - 0.05, yT + 0.03));
    for (const n of [1, -1]) {
      const uu = cT[0] + s[0] * n * (I.spessore / 2 + 0.03), vv = cT[1] + s[1] * n * (I.spessore / 2 + 0.03);
      simbolo(sim, uu, vv, yT - tw / 2, s[0] * n, s[1] * n, col.chiaro);
    }
  }

  /** Panca (e tavolo) di legno addossata alla facciata, verso f. */
  function panca(u, v, fu, fv, conTavolo = false, quota = null) {
    if (nelPassaggio(u, v, 1)) return;
    const f = [fu, fv], s = [-fv, fu], h0 = quota ?? terreno(u, v);
    const R = rett([u, v], s, f, 0.95, 0.22);
    parti.legno.push(segna(prisma(q4(R), q4(R), h0 + 0.38, h0 + 0.46), { tinta: [1.25, 1.1, 0.95] }));
    for (const i of [-1, 1]) {
      const Rp = rett([u + s[0] * i * 0.8, v + s[1] * i * 0.8], s, f, 0.07, 0.18);
      parti.legno.push(prisma(q4(Rp), q4(Rp), h0 - 0.1, h0 + 0.38));
    }
    scatole.push({ cu: u, cv: v, au: s[0], av: s[1], hl: 0.95, hw: 0.25, cima: h0 + 0.46 });
    if (!conTavolo) return;
    const ct = [u + f[0] * 0.85, v + f[1] * 0.85];
    const Rt = rett(ct, s, f, 0.85, 0.42);
    parti.legno.push(segna(prisma(q4(Rt), q4(Rt), h0 + 0.68, h0 + 0.76), { tinta: [1.2, 1.05, 0.9] }));
    for (const i of [-1, 1]) {
      const Rp = rett([ct[0] + s[0] * i * 0.7, ct[1] + s[1] * i * 0.7], s, f, 0.08, 0.35);
      parti.legno.push(prisma(q4(Rp), q4(Rp), h0 - 0.1, h0 + 0.68));
    }
    scatole.push({ cu: ct[0], cv: ct[1], au: s[0], av: s[1], hl: 0.85, hw: 0.45, cima: h0 + 0.76 });
  }

  /** Pensilina di frasche sopra la porta (taverna): due mensole e un piano inclinato di legno con la paglia sopra. */
  function pensilina(c, f, b, pav, largo) {
    const s = [-f[1], f[0]], y = pav + 2.75, sp = 1.15;
    const fr = [c[0] + f[0] * b, c[1] + f[1] * b];
    for (const i of [-1, 1]) {
      const t = i * (largo / 2 + 0.2);
      const Rm = rett([fr[0] + s[0] * t + f[0] * sp * 0.45, fr[1] + s[1] * t + f[1] * sp * 0.45], s, f, 0.06, sp * 0.45);
      parti.legno.push(prisma(q4(Rm), q4(Rm), y - 0.62, [y - 0.08, y - 0.08, y - 0.5, y - 0.5]));   // mensola a cuneo
    }
    const Rp = rett([fr[0] + f[0] * (sp / 2 + 0.05), fr[1] + f[1] * (sp / 2 + 0.05)], s, f, largo / 2 + 0.35, sp / 2);
    parti.paglia.push(segna(prisma(q4(Rp), q4(Rp), y - 0.55, [y + 0.06, y + 0.06, y - 0.34, y - 0.34]), { muschio: 0.3 }));   // falda in pendenza
  }

  /** Abbeveratoio di pietra (stalla): vasca scavata, con l'acqua. */
  function abbeveratoio(u, v, fu, fv, quota = null) {
    const f = [fu, fv], s = [-fv, fu], h0 = quota ?? terreno(u, v), L = 1.9, W = 0.62, H = 0.55;
    const R = rett([u, v], s, f, L / 2, W / 2);
    parti.pietra.push(segna(prisma(q4(R), q4(R), h0 - 0.3, h0 + H), { sporco: 1, edera: 0.4 }));
    const Ri = rett([u, v], s, f, L / 2 - 0.14, W / 2 - 0.13);
    parti.pietra.push(segna(prisma(q4(Ri), q4(Ri), h0 + H - 0.12, h0 + H - 0.06), { tinta: [0.42, 0.5, 0.58] }));   // acqua
    scatole.push({ cu: u, cv: v, au: s[0], av: s[1], hl: L / 2, hw: W / 2, cima: h0 + H });
  }

  /** Incudine su ceppo (fabbro), e il mucchio di carbone accanto. */
  function incudine(u, v, fu, fv, quota = null) {
    const f = [fu, fv], s = [-fv, fu], h0 = quota ?? terreno(u, v);
    const cep = new THREE.CylinderGeometry(0.3, 0.34, 0.6, 9);
    cep.translate(X(u, v), h0 + 0.3, Z(u, v));
    parti.legno.push(segna(cep, { tinta: [0.85, 0.78, 0.7] }));
    const ferro = { tinta: SEGNI.insegna.ferro };
    const R1 = rett([u, v], s, f, 0.42, 0.17);
    parti.pietra.push(segna(prisma(q4(R1), q4(R1), h0 + 0.6, h0 + 0.78), ferro));             // tavola
    const R2 = rett([u, v], s, f, 0.2, 0.12);
    parti.pietra.push(segna(prisma(q4(R2), q4(R2), h0 + 0.52, h0 + 0.6), ferro));             // strozzatura
    const corno = new THREE.ConeGeometry(0.15, 0.4, 8);
    corno.rotateZ(Math.PI / 2);
    parti.pietra.push(segna(nelPiano(corno, u + s[0] * 0.58, v + s[1] * 0.58, h0 + 0.69, f[0], f[1]), ferro));
    scatole.push({ cu: u, cv: v, au: s[0], av: s[1], hl: 0.5, hw: 0.3, cima: h0 + 0.78 });
    const cu = u - f[0] * 1.3, cv2 = v - f[1] * 1.3, hc = quota ?? terreno(cu, cv2);
    const car = new THREE.ConeGeometry(0.55, 0.45, 8);
    car.translate(X(cu, cv2), hc + 0.2, Z(cu, cv2));
    parti.pietra.push(segna(car, { tinta: [0.2, 0.19, 0.18] }));                              // carbone
  }

  /** Mazzi di erbe appesi alla facciata (guaritore), tra la porta e la finestra. */
  function erbeAppese(c, f, b, pav, largo) {
    const s = [-f[1], f[0]], fr = [c[0] + f[0] * b, c[1] + f[1] * b];
    for (let k = 0; k < 5; k++) {
      const t = (k - 2) * 0.46 + (rnd() - 0.5) * 0.12;
      if (Math.abs(t) < largo / 2 + 0.3) continue;
      const y = pav + 2.1 + (rnd() - 0.5) * 0.2, h = 0.45 + rnd() * 0.25;
      const cc = [fr[0] + s[0] * t + f[0] * 0.14, fr[1] + s[1] * t + f[1] * 0.14];
      const Rf = rett(cc, s, f, 0.02, 0.02);
      parti.legno.push(prisma(q4(Rf), q4(Rf), y, y + 0.12));                                  // chiodo
      const Rm = rett(cc, s, f, 0.09, 0.07);
      parti.verde.push(segna(prisma(q4(Rm), q4(Rm), y - h, y), { tinta: [0.8 + rnd() * 0.3, 0.95, 0.65 + rnd() * 0.3] }));
    }
  }

  /** Croce di ferro sul colmo (chiesa, cappella). */
  function croce(c, y, s = [1, 0], f = [0, 1]) {   // braccio lungo s
    const ferro = { tinta: SEGNI.insegna.ferro }, R1 = rett(c, s, f, 0.05, 0.05);
    parti.pietra.push(segna(prisma(q4(R1), q4(R1), y, y + 1.15), ferro));
    const R2 = rett([c[0], c[1]], s, f, 0.3, 0.045);
    parti.pietra.push(segna(prisma(q4(R2), q4(R2), y + 0.72, y + 0.82), ferro));
  }

  /** Porta del fienile al piano alto, con la trave e la carrucola (stalla). */
  function fienile(c, f, b, pav, piani) {
    const s = [-f[1], f[0]], fr = [c[0] + f[0] * b, c[1] + f[1] * b], y = pav + piani * PIANO - 0.2;
    dettagli.push({ tipo: 'porta', u: fr[0] + f[0] * 0.05, v: fr[1] + f[1] * 0.05, y: y - 1.9, fu: f[0], fv: f[1], sx: 1.1, sy: 0.85, alta: true });
    const Rt = rett([fr[0] + f[0] * 0.45, fr[1] + f[1] * 0.45], s, f, 0.08, 0.5);
    parti.legno.push(prisma(q4(Rt), q4(Rt), y, y + 0.16));                                    // trave sporgente
    const Rc = rett([fr[0] + f[0] * 0.82, fr[1] + f[1] * 0.82], s, f, 0.03, 0.03);
    parti.legno.push(prisma(q4(Rc), q4(Rc), y - 0.5, y));                                     // fune
    const ru = new THREE.CylinderGeometry(0.11, 0.11, 0.07, 9);
    ru.rotateZ(Math.PI / 2);
    parti.legno.push(nelPiano(ru, fr[0] + f[0] * 0.82, fr[1] + f[1] * 0.82, y - 0.1, s[0], s[1]));
  }

  /** Pagliaio: covone tondo di paglia attorno a un palo. */
  function pagliaio(u, v, quota = null) {
    if (nelPassaggio(u, v, 2) || suLotto(u, v, 2)) return;
    const h0 = quota ?? terreno(u, v), r0 = 1.4 + rnd() * 0.5, h = 1.2 + rnd() * 0.6;
    const c1 = new THREE.CylinderGeometry(r0, r0 * 0.92, h, 10, 1, false); c1.translate(X(u, v), h0 + h / 2 - 0.1, Z(u, v));
    const c2 = new THREE.ConeGeometry(r0 * 1.06, 1.8 + rnd() * 0.8, 10); c2.translate(X(u, v), h0 + h + 0.8, Z(u, v));
    parti.paglia.push(segna(c1, { muschio: 0.2 }), segna(c2, { muschio: 0.3 }));
    const Rp = rett([u, v], [1, 0], [0, 1], 0.06, 0.06);
    parti.legno.push(prisma(q4(Rp), q4(Rp), h0 + h, h0 + h + 3.2));
    scatole.push({ cu: u, cv: v, au: 1, av: 0, hl: r0, hw: r0 });
    sagome.push(prisma(q4(rett([u, v], [1, 0], [0, 1], r0, r0)), q4(rett([u, v], [1, 0], [0, 1], r0, r0)), h0, h0 + h + 2));
  }
  /** Catasta di legna (contro un muro, facciata verso f). */
  function catasta(u, v, fu, fv, scala = 1, quota = null) {
    if (nelPassaggio(u, v, 1.6 * scala)) return;
    const f = [fu, fv], s = [-fv, fu], h0 = quota ?? terreno(u, v), L = (1.6 + rnd() * 1.2) * scala, H = (0.8 + rnd() * 0.6) * scala;
    const R = rett([u, v], s, f, L / 2, 0.4 * scala);
    parti.legno.push(segna(prisma(q4(R), q4(R), h0 - 0.1, [h0 + H, h0 + H * 0.9, h0 + H * 0.95, h0 + H]), { tinta: [1.35, 1.2, 1.05] }));
    scatole.push({ cu: u, cv: v, au: s[0], av: s[1], hl: L / 2, hw: 0.4 * scala, cima: h0 + H });   // si scavalca se bassa
  }
  /** Botte (o due), di legno. */
  function botte(u, v, quota = null) {
    if (nelPassaggio(u, v, 1.4)) return;
    for (let k = 0; k < 1 + Math.floor(rnd() * 2); k++) {
      const du = (k ? 0.85 : 0), h0 = quota ?? terreno(u + du, v);
      const g = new THREE.CylinderGeometry(0.36, 0.42, 0.95, 9); g.translate(X(u + du, v), h0 + 0.47, Z(u + du, v));
      parti.legno.push(segna(g, { tinta: [1.3, 1.15, 1.0] }));
    }
    scatole.push({ cu: u + 0.4, cv: v, au: 1, av: 0, hl: 0.9, hw: 0.45, cima: (quota ?? Math.max(terreno(u, v), terreno(u + 0.85, v))) + 0.95 });
  }

  /** Tettoia su quattro pali (fienile, fabbro). */
  /**
   * Palazzo dei signori: corpo in pietra senza le finestre del kit; piano terra con finestrelle e portone, piano nobile
   * con bifore (due luci alte affiancate), ultimo piano con finestre medie; cornici di pietra tra i piani, stemma sopra il
   * portone; se è abbastanza largo, scala esterna in pietra con pianerottolo e porta al piano nobile.
   */
  /**
   * Palazzo del signore (richiesta dell'utente, 04/12/2026: «più sfarzoso», scalinata con i gradini di fronte alla porta).
   * Tetto a padiglione; scalinata in asse con la facciata che sale al pianerottolo del piano nobile, col portale in
   * cornice di pietra; loggia a pilastri su metà del piano terra, con la terrazza sopra; torretta tonda su uno spigolo
   * della facciata; bifore al piano nobile, marcapiani, stemma sopra il portale (lo scudo qui; il drappo con le armi
   * della casata lo appende chi costruisce la rocca, in `r.stemma`).
   */
  function palazzo(c, f, E, quota) {
    const s = [-f[1], f[0]], a = E.largo / 2, b = E.fondo / 2;
    const scalinata = 2 * a >= 14 && E.piani >= 3;          // col portale al piano nobile serve un piano sopra per lo stemma
    const r = corpo({ c, f, largo: E.largo, fondo: E.fondo, piani: E.piani, intonaco: false, quota, porta: !scalinata, finestre: false,
      retro: false, legno: false, copertura: E.copertura, formaTetto: 'padiglione' });
    const pav = r.pavimento, fr = [c[0] + f[0] * b, c[1] + f[1] * b], yT = pav + PIANO;
    const su = (t, o = 0.04) => [fr[0] + s[0] * t + f[0] * o, fr[1] + s[1] * t + f[1] * o];
    const pt = (t, d) => [c[0] + s[0] * t + f[0] * d, c[1] + s[1] * t + f[1] * d];
    const latoTorre = E.lato ?? (rnd() < 0.5 ? -1 : 1);      // la torretta (o l'ala della L) da una parte, la loggia dall'altra
    const loggiaDa = -latoTorre * (a - 0.6), loggiaA = -latoTorre * 2.9;   // loggia: metà facciata, fino alla scalinata
    const inLoggia = (t) => scalinata && Math.min(loggiaDa, loggiaA) - 0.5 <= t && t <= Math.max(loggiaDa, loggiaA) + 0.5;
    // Finestre: bifore al piano nobile, finestre piccole al piano terra, quadrate sopra.
    const k = Math.max(2, Math.floor((2 * a - 2) / 3.4));
    for (let p = 0; p < E.piani; p++) {
      for (let i = 0; i < k; i++) {
        const t = -a + 2 * a * (i + 0.5) / k;
        if (p === 0 && Math.abs(t) < (scalinata ? 2.4 : 2)) continue;          // portone o scalinata
        if (scalinata && p === 1 && Math.abs(t) < 1.8) continue;             // portale del piano nobile
        if (scalinata && p === 2 && Math.abs(t) < 1.4) continue;             // stemma
        if (Math.abs(t - latoTorre * a) < 2.2) continue;                     // dietro la torretta
        const nobile = p === 1, y = pav + p * PIANO + (p === 0 ? 1.6 : nobile ? 1.25 : 1.5);
        for (const o of nobile ? [-0.42, 0.42] : [0]) {
          const [u, v] = su(t + o);
          dettagli.push({ tipo: 'finestra', u, v, y, fu: f[0], fv: f[1], sx: p === 0 ? 0.75 : nobile ? 0.66 : 0.95, sy: p === 0 ? 0.8 : nobile ? 2.1 : 1.2 });
        }
        if (nobile) {                                                      // davanzale sotto la bifora
          const [u, v] = su(t, 0.12), R2 = rett([u, v], s, f, 0.9, 0.1);
          parti.pietra.push(prisma(q4(R2), q4(R2), y - 0.12, y - 0.02));
        }
      }
    }
    // Marcapiani tra i piani e cornice sotto la gronda, lungo la facciata e i fianchi.
    for (let p = 1; p <= E.piani; p++) {
      const y = p === E.piani ? r.gronda - 0.05 : pav + p * PIANO, h = p === E.piani ? 0.32 : 0.24;
      const [u, v] = su(0, 0.1), R2 = rett([u, v], s, f, a + 0.12, 0.16);
      parti.pietra.push(prisma(q4(R2), q4(R2), y - h, y + 0.08));
      for (const lato of [-1, 1]) {
        const Rf = rett(pt(lato * (a + 0.08), 0), s, f, 0.1, b + 0.2);
        parti.pietra.push(prisma(q4(Rf), q4(Rf), y - h, y + 0.08));
      }
    }
    // Stemma: scudo di legno in una cornice di pietra, sopra il portale (al piano nobile se c'è la scalinata).
    const yS = scalinata ? pav + 2 * PIANO + 0.25 : pav + 2.75;
    {
      const [u, v] = su(0, 0.1), Rc = rett([u, v], s, f, 0.62, 0.08), [u2, v2] = su(0, 0.17), Rs = rett([u2, v2], s, f, 0.48, 0.06);
      parti.pietra.push(prisma(q4(Rc), q4(Rc), yS, yS + 1.3));
      parti.legno.push(prisma(q4(Rs), q4(Rs), yS + 0.1, yS + 1.2));
    }
    // Drappo con le armi (alto almeno 3 m, creaStendardi): dalla cornice dello scudo in su, sotto la gronda. Appeso a un
    // braccio a 0,5 m dal muro (segnalazione dell'utente, 07/12/2026: addossato, i marcapiani lo tagliavano).
    if (scalinata) r.stemma = { u: su(0, 0.02)[0], v: su(0, 0.02)[1], y: Math.min(yS + 3.3, r.gronda - 0.45), nu: f[0], nv: f[1], alto: 3, stacco: 0.5 };
    if (scalinata) {
      // Scalinata in asse: pianerottolo davanti al portale del piano nobile, rampa di gradini che scende dritta verso il
      // cortile, parapetti pieni sui due lati. I gradini sono pezzi veri (alzata ~0,2 m).
      const W = E.forma === 'U' ? 5 : 2.8, D = 1.8, nG = Math.round(PIANO / 0.2), pedata = 0.32, Ls = nG * pedata;
      const pian = [[-W / 2 - 0.3, b], [W / 2 + 0.3, b], [W / 2 + 0.3, b + D], [-W / 2 - 0.3, b + D]].map(([t, d]) => pt(t, d));
      parti.pietra.push(segna(prisma(q4(pian), q4(pian), pav - 0.5, yT), { sporco: 1 }));
      for (let g = 0; g < nG; g++) {                                     // gradini, dall'alto in basso
        const d0 = b + D + g * pedata, d1 = d0 + pedata, y = yT - (g + 1) * (PIANO / nG);
        const Rg = [[-W / 2, d0], [W / 2, d0], [W / 2, d1], [-W / 2, d1]].map(([t, d]) => pt(t, d));
        parti.pietra.push(prisma(q4(Rg), q4(Rg), pav - 0.5, y + PIANO / nG));
      }
      for (const lato of [-1, 1]) {                                      // parapetti: sul pianerottolo e lungo la rampa
        const t0 = lato * (W / 2 + 0.15), Rp = [[t0 - 0.15, b], [t0 + 0.15, b], [t0 + 0.15, b + D], [t0 - 0.15, b + D]].map(([t, d]) => pt(t, d));
        parti.pietra.push(prisma(q4(Rp), q4(Rp), pav - 0.3, yT + 0.95));
        const Rr = [[t0 - 0.15, b + D], [t0 + 0.15, b + D], [t0 + 0.15, b + D + Ls], [t0 - 0.15, b + D + Ls]].map(([t, d]) => pt(t, d));
        parti.pietra.push(prisma(q4(Rr), q4(Rr), pav - 0.3, [yT + 0.95, yT + 0.95, pav + 0.95, pav + 0.95]));
        const Rb = rett(pt(t0, b + D + Ls - 0.2), s, f, 0.28, 0.28);    // pilastrino in fondo
        parti.pietra.push(prisma(q4(Rb), q4(Rb), pav - 0.3, pav + 1.3));
      }
      // Portale del piano nobile in cornice di pietra.
      const [u, v] = su(0, 0.05);
      dettagli.push({ tipo: 'porta', u, v, y: yT, fu: f[0], fv: f[1], sx: 1.1, sy: 1.2 });
      cornicePorta(c, f, b, yT, 1.5, 2.64, yS - 0.05);
      // Si sale (segnalato dall'utente, 05/12/2026: la scalinata non si saliva): il suolo segue i gradini (rampe, nella
      // quotaSuolo della rocca) e collidono solo i parapetti e i pilastrini in fondo.
      rampe.push({ c, s, f, a: W / 2, d0: b, d1: b + D, d2: b + D + Ls, y0: pav, y1: yT });
      for (const lato of [-1, 1]) {
        const cp = pt(lato * (W / 2 + 0.15), b + (D + Ls) / 2);
        scatole.push({ cu: cp[0], cv: cp[1], au: f[0], av: f[1], hl: (D + Ls) / 2, hw: 0.2 });
      }
      sagome.push(prisma(q4(pian), q4(pian), pav - 0.5, yT));
      r.soglia = undefined;                                              // il portale ha già la sua cornice
      // Loggia: pilastri a ~2,4 m dalla facciata e terrazza sopra, col parapetto (non nel palazzo a U: lì le arcate).
      if (!E.forma || E.forma === 'L') arcata(pt, s, f, b, Math.min(loggiaDa, loggiaA), Math.max(loggiaDa, loggiaA), 2.4, pav, yT);
    }
    if (E.forma) complesso(c, s, f, a, b, E, pav, yT, r, latoTorre, pt, quota);
    // Torretta tonda su uno spigolo della facciata, più alta del tetto, con il tetto a cono (non nei complessi).
    if (!E.forma) {
      const rT = 1.7, q = pt(latoTorre * (a - 0.2), b - 0.2), top = r.colmo + 2.2;
      const cil = new THREE.CylinderGeometry(rT, rT, top - pav + 0.5, 12);
      cil.translate(...P(q[0], q[1], (top + pav - 0.5) / 2));
      parti.pietra.push(segna(cil, { sporco: 1 }));
      const cor = new THREE.CylinderGeometry(rT + 0.18, rT + 0.18, 0.35, 12);
      cor.translate(...P(q[0], q[1], top - 0.1));
      parti.pietra.push(cor);
      const cono = new THREE.ConeGeometry(rT + 0.45, 3.2, 12);
      cono.translate(...P(q[0], q[1], top + 1.6));
      parti.tetto.push(segna(cono, { tinta: TT.lastre.tinta, muschio: 0.3 }));
      for (let p = 1; p < E.piani + 1; p++) {                            // feritoie verso il cortile
        const yy = pav + p * PIANO + 1.0, dir = [f[0] * 0.7 + s[0] * latoTorre * 0.7, f[1] * 0.7 + s[1] * latoTorre * 0.7];
        dettagli.push({ tipo: 'finestra', u: q[0] + dir[0] * (rT + 0.02), v: q[1] + dir[1] * (rT + 0.02), y: yy, fu: dir[0], fv: dir[1], sx: 0.45, sy: 1.0 });
      }
      scatole.push({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: rT, hw: rT });
      sagome.push(prisma(q4(rett(q, s, f, rT, rT)), q4(rett(q, s, f, rT, rT)), pav - 0.5, top + 3));
    }
    return r;
  }

  /**
   * Arcata come la loggia del palazzo: pilastri e archi a tutto sesto lungo t0…t1 (asse s del riferimento `pt(t, d)`), a
   * `prof` m davanti al muro (d = b), da y0 fino al solaio a yT; `parapetto` sul solaio; `collide`: pilastri come ostacoli.
   */
  function arcata(pt, s, f, b, t0, t1, prof, y0, yT, parapetto = true, collide = true) {
    const nP = Math.max(2, Math.round((t1 - t0) / 3));
    for (let i = 0; i <= nP; i++) {
      const t = t0 + (t1 - t0) * i / nP, q = pt(t, b + prof), Rp = rett(q, s, f, 0.28, 0.28);
      parti.pietra.push(prisma(q4(Rp), q4(Rp), y0 - 0.3, yT - 0.35));
      if (collide) scatole.push({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: 0.3, hw: 0.3 });
    }
    // Archi a tutto sesto fra i pilastri: per ogni campata conci dall'arco fino sotto il solaio (arco e pennacchi).
    for (let i = 0; i < nP; i++) {
      const ta = t0 + (t1 - t0) * i / nP + 0.28, tb = t0 + (t1 - t0) * (i + 1) / nP - 0.28, rA = (tb - ta) / 2, tm = (ta + tb) / 2;
      const yI = Math.min(yT - 0.4 - rA, yT - 0.9), NA = 6;
      for (let kk = 0; kk < NA; kk++) {
        const a0 = Math.PI * kk / NA, a1 = Math.PI * (kk + 1) / NA;
        const x0 = tm - Math.cos(a0) * rA, x1 = tm - Math.cos(a1) * rA, yy0 = yI + Math.sin(a0) * rA, yy1 = yI + Math.sin(a1) * rA;
        const Ra = [[x0, b + prof - 0.25], [x1, b + prof - 0.25], [x1, b + prof + 0.25], [x0, b + prof + 0.25]].map(([t, d]) => pt(t, d));
        parti.pietra.push(prisma(q4(Ra), q4(Ra), yT - 0.38, [yy0, yy1, yy1, yy0]));   // intradosso inclinato lungo l'arco
      }
    }
    const Rl = [[t0 - 0.3, b], [t1 + 0.3, b], [t1 + 0.3, b + prof + 0.3], [t0 - 0.3, b + prof + 0.3]].map(([t, d]) => pt(t, d));
    parti.pietra.push(prisma(q4(Rl), q4(Rl), yT - 0.4, yT));
    if (parapetto) {
      const Rq = [[t0 - 0.3, b + prof + 0.05], [t1 + 0.3, b + prof + 0.05], [t1 + 0.3, b + prof + 0.3], [t0 - 0.3, b + prof + 0.3]].map(([t, d]) => pt(t, d));
      parti.pietra.push(prisma(q4(Rq), q4(Rq), yT, yT + 0.9));
    }
    sagome.push(prisma(q4(Rl), q4(Rl), yT - 0.4, yT + (parapetto ? 0.9 : 0)));
  }

  /**
   * Palazzo come complesso (richiesta dell'utente, 06/12/2026: «a volte un vero castello con archi e diversi edifici
   * collegati»; PALAZZO_COMPLESSO). 'L': un'ala che sporge in avanti dal lato `latoTorre`, col portico ad archi sul lato
   * verso il cortile e la torre della scala nell'angolo interno. 'U': due ali, cortile d'onore lastricato con la fontana,
   * arcate sovrapposte (portico e loggia del piano nobile) sulla facciata ai lati della scalinata.
   */
  function complesso(c, s, f, a, b, E, pav, yT, r, latoTorre, pt, quota) {
    const C = PALAZZO_COMPLESSO[E.forma], aW = C.ala, aL = C.avanti;
    const ala = (sg, lungo = aL) => {
      const cA = pt(sg * (a - aW / 2), b + lungo / 2), fA = [-s[0] * sg, -s[1] * sg], sA = [-fA[1], fA[0]];
      corpo({ c: cA, f: fA, largo: lungo, fondo: aW, piani: C.piani, intonaco: false, quota, porta: false, retro: false,
        legno: false, copertura: E.copertura });
      return { ptA: (t, d) => [cA[0] + sA[0] * t + fA[0] * d, cA[1] + sA[1] * t + fA[1] * d], sA, fA };
    };
    if (E.forma === 'L') {
      // L'ala, poi la torre quadra in testa (più alta del palazzo, tetto a padiglione), il portico lungo l'ala e la torre.
      const { ptA, sA, fA } = ala(latoTorre, aL - C.torre);
      const tq = pt(latoTorre * (a - aW / 2), b + aL - C.torre / 2);
      corpo({ c: tq, f: fA, largo: C.torre, fondo: aW, piani: E.piani + 1, intonaco: false, quota, porta: false, retro: false,
        legno: false, copertura: 'lastre', formaTetto: 'padiglione' });
      const L0 = aL - C.torre;                                        // ptA: t lungo f del palazzo, centrato sull'ala
      const verso = Math.sign(sA[0] * f[0] + sA[1] * f[1]) || 1;     // t crescente = lontano dalla facciata
      const ta = verso * (-L0 / 2 + 0.6), tb = verso * (L0 / 2 + C.torre - 0.6);
      arcata(ptA, sA, fA, aW / 2, Math.min(ta, tb), Math.max(ta, tb), C.portico, pav, yT);
    } else {
      ala(-1); ala(1);
      const lib = a - aW;                                             // mezza larghezza del cortile d'onore
      const sc = 5 / 2 + 0.9;                                         // scalinata larga e i suoi parapetti
      for (const sg of [-1, 1]) {
        const t0 = sg > 0 ? sc : -lib + 0.4, t1 = sg > 0 ? lib - 0.4 : -sc;
        arcata(pt, s, f, b, t0, t1, 2.4, pav, yT, false);             // portico
        arcata(pt, s, f, b, t0, t1, 2.4, yT, yT + PIANO, true, false); // loggia del piano nobile
      }
      // Cortile d'onore lastricato e fontana: vasca ottagonale, colonnina e tazza.
      const dC = E.forma === 'C' ? aL - C.fronte : aL;              // profondità del cortile
      const Rc = [[-lib, b], [lib, b], [lib, b + aL], [-lib, b + aL]].map(([t, d]) => pt(t, d));
      parti.pietra.push(segna(prisma(q4(Rc), q4(Rc), pav - 0.1, pav + 0.19), { tinta: [0.86, 0.85, 0.82] }));
      if (E.forma === 'C') androne(pt, s, f, b + aL - C.fronte / 2, lib, C, pav, quota);
      const q = pt(0, b + dC - C.fontana);
      const vasca = new THREE.CylinderGeometry(1.7, 1.8, 0.65, 8); vasca.translate(...P(...q, pav + 0.5));
      const acqua = new THREE.CylinderGeometry(1.5, 1.5, 0.05, 8); acqua.translate(...P(...q, pav + 0.75));
      const col = new THREE.CylinderGeometry(0.22, 0.3, 1.5, 8); col.translate(...P(...q, pav + 1.4));
      const tazza = new THREE.CylinderGeometry(0.7, 0.3, 0.3, 8); tazza.translate(...P(...q, pav + 2.2));
      parti.pietra.push(segna(vasca, { sporco: 1 }), segna(acqua, { tinta: [0.42, 0.5, 0.58] }), col, tazza);
      scatole.push({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: 1.8, hw: 1.8, cima: pav + 0.85 });
    }
  }

  /**
   * Ala davanti della corte chiusa, centrata a `dM` (asse f del palazzo) fra le due ali (mezza luce `lib`): due corpi ai
   * lati dell'androne e, sopra il passaggio, il ponte murato con l'arco a tutto sesto sulle due facce e il suo tetto.
   */
  function androne(pt, s, f, dM, lib, C, pav, quota) {
    const w = C.androne / 2, hw = (lib - w) / 2, b2 = C.fronte / 2, gronda = pav + C.pianiFronte * PIANO;
    for (const sg of [-1, 1]) {
      corpo({ c: pt(sg * (w + hw), dM), f, largo: 2 * hw, fondo: C.fronte, piani: C.pianiFronte, intonaco: false, quota,
        porta: false, legno: false, copertura: 'lastre' });
    }
    const Rb = rett(pt(0, dM), s, f, w + 0.05, b2);
    parti.pietra.push(segna(prisma(q4(Rb), q4(Rb), pav + C.alto, gronda), { sporco: 1 }));
    const rA = w - 0.1, yI = pav + C.alto - rA, NA = 8;               // arco: imposta a yI, chiave a pav + alto
    for (const d of [dM - b2, dM + b2]) {
      for (let kk = 0; kk < NA; kk++) {
        const a0 = Math.PI * kk / NA, a1 = Math.PI * (kk + 1) / NA;
        const x0 = -Math.cos(a0) * rA, x1 = -Math.cos(a1) * rA, y0 = yI + Math.sin(a0) * rA, y1 = yI + Math.sin(a1) * rA;
        const Ra = [[x0, d - 0.3], [x1, d - 0.3], [x1, d + 0.3], [x0, d + 0.3]].map(([t, dd]) => pt(t, dd));
        parti.pietra.push(prisma(q4(Ra), q4(Ra), pav + C.alto, [y0, y1, y1, y0]));
      }
    }
    for (const sg of [-1, 1]) {                                     // stipiti sotto l'imposta
      const R = rett(pt(sg * (w - 0.05), dM), s, f, 0.12, b2 + 0.05);
      parti.pietra.push(prisma(q4(R), q4(R), pav - 0.3, yI));
    }
    const colmo = gronda + b2 * FALDA;                              // tetto a due falde, colmo lungo s come le ali
    for (const sg of [-1, 1]) {
      const R = [[-w - 0.1, dM], [w + 0.1, dM], [w + 0.1, dM + sg * (b2 + 0.3)], [-w - 0.1, dM + sg * (b2 + 0.3)]].map(([t, d]) => pt(t, d));
      parti.tetto.push(segna(prisma(q4(R), q4(R), gronda - 0.15, [colmo, colmo, gronda - 0.05, gronda - 0.05]), { tinta: TT.lastre.tinta }));
    }
    sagome.push(prisma(q4(Rb), q4(Rb), pav + C.alto, colmo));
  }

  function tettoia(c, f, largo, fondo, gronda, quota = null) {
    const s = [-f[1], f[0]], a = largo / 2, b = fondo / 2;
    piante.push({ id: pid(), chi: chiPianta, cosa: 'tettoia', c, s, f, a, b });
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const pu = c[0] + s[0] * (a - 0.2) * i + f[0] * (b - 0.2) * j, pv = c[1] + s[1] * (a - 0.2) * i + f[1] * (b - 0.2) * j;
      const R = rett([pu, pv], s, f, 0.13, 0.13);
      parti.legno.push(prisma(q4(R), q4(R), (quota ?? terreno(pu, pv)) - 0.3, gronda));
    }
    tetto(c, s, f, a, b, gronda, parti.legno, rnd() < 0.6 ? 'scandole' : 'paglia');
    scatole.push({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: a, hw: b });
    sagome.push(prisma(q4(rett(c, s, f, a, b)), q4(rett(c, s, f, a, b)), gronda - 0.5, gronda + b * FALDA));
    if (SUOLO_PROVA) piede(c, s, f, a, b, false, { consuma: false });   // terra calpestata sotto il fienile
  }

  /** Loggia: tetto su pilastri di pietra, aperta. */
  function loggia(c, f, largo, fondo, quota, { arredi = true } = {}) {
    const s = [-f[1], f[0]], a = largo / 2, b = fondo / 2, { mn, mx } = quote(c, s, f, a, b);
    piante.push({ id: pid(), chi: chiPianta, cosa: 'loggia', c, s, f, a, b });
    const pav = (quota ?? mx) + 0.15, gronda = pav + 4.2;
    const R = rett(c, s, f, a, b);
    parti.pietra.push(prisma(q4(R), q4(R), Math.min(mn, pav) - 0.6, pav));                  // pavimento rialzato
    // Ci si cammina sopra (segnalazione dell'utente, 07/12/2026: nella loggia del mercato il cavaliere affondava): il
    // suolo è il pavimento, come sulla scalinata del palazzo (rampe, quotaSuolo di rocca e borgo).
    rampe.push({ c, s, f, a, d0: -b, d1: b, d2: b + 0.01, y0: pav, y1: pav });
    const n = Math.max(2, Math.round(largo / 3.5));
    for (let i = 0; i <= n; i++) for (const j of [-1, 1]) {
      const t = -a + 0.4 + (2 * a - 0.8) * i / n, pu = c[0] + s[0] * t + f[0] * (b - 0.4) * j, pv = c[1] + s[1] * t + f[1] * (b - 0.4) * j;
      const Rp = rett([pu, pv], s, f, 0.3, 0.3);
      parti.pietra.push(prisma(q4(Rp), q4(Rp), pav, gronda));
      scatole.push({ cu: pu, cv: pv, au: s[0], av: s[1], hl: 0.32, hw: 0.32 });
    }
    const Rt = rett(c, s, f, a, b);                                                         // architrave
    parti.pietra.push(prisma(q4(Rt), q4(Rt), gronda - 0.5, gronda));
    const { colmo } = tetto(c, s, f, a, b, gronda, parti.pietra, rnd() < 0.5 ? 'coppi' : 'lastre');
    sagome.push(prisma(q4(Rt), q4(Rt), gronda - 0.5, colmo));
    if (arredi) arredaLoggia(c, s, f, a, b, pav, gronda, n);
    return { pavimento: pav };
  }

  /**
   * Dentro la loggia (richiesta dell'utente: «edificio spoglio con solo le colonne»): il banco del notaio con due
   * sgabelli e un registro, una panca lungo il fondo, botti e sacchi ammucchiati a un capo, stendardi appesi
   * all'architrave davanti fra le colonne. Pavimento a `pav`; n campate.
   */
  function arredaLoggia(c, s, f, a, b, pav, gronda, n) {
    const M = MERCATO, una = (L) => L[Math.floor(rnd() * L.length)];
    const pt = (i, j) => [c[0] + s[0] * i + f[0] * j, c[1] + s[1] * i + f[1] * j];
    const cassa = (i, j, hi, hj, y0, y1, d = {}) => { const R = rett(pt(i, j), s, f, hi, hj); parti.legno.push(segna(prisma(q4(R), q4(R), y0, y1), d)); };
    const lato = rnd() < 0.5 ? -1 : 1;
    // Banco del notaio: tavolo, gambe, registro rosso scuro, calamaio, due sgabelli.
    const tn = [lato * a * 0.42, -b * 0.2];
    cassa(tn[0], tn[1], 0.75, 0.4, pav + 0.72, pav + 0.8, { tinta: [1.2, 1.05, 0.9] });
    for (const i of [-1, 1]) for (const j of [-1, 1]) cassa(tn[0] + i * 0.65, tn[1] + j * 0.32, 0.05, 0.05, pav, pav + 0.72);
    const Rr = rett(pt(tn[0] - 0.2, tn[1]), s, f, 0.22, 0.16);
    parti.stoffa.push(segna(prisma(q4(Rr), q4(Rr), pav + 0.8, pav + 0.86), { tinta: M.registro }));
    const gi = new THREE.CylinderGeometry(0.04, 0.05, 0.08, 6); gi.translate(...P(...pt(tn[0] + 0.3, tn[1] + 0.1), pav + 0.84));
    parti.legno.push(segna(gi, { tinta: [0.4, 0.4, 0.45] }));
    for (const j of [-0.75, 0.75]) cassa(tn[0] + (j < 0 ? -0.2 : 0.3), tn[1] + j, 0.16, 0.16, pav, pav + 0.45);
    scatole.push({ cu: pt(...tn)[0], cv: pt(...tn)[1], au: s[0], av: s[1], hl: 0.8, hw: 0.45, cima: pav + 0.8 });
    // Panca lungo il fondo, dall'altra parte.
    const pc = [-lato * a * 0.3, -b + 0.85];
    cassa(pc[0], pc[1], 1.1, 0.2, pav + 0.38, pav + 0.46, { tinta: [1.25, 1.1, 0.95] });
    for (const i of [-1, 1]) cassa(pc[0] + i * 0.95, pc[1], 0.06, 0.16, pav, pav + 0.38);
    scatole.push({ cu: pt(...pc)[0], cv: pt(...pc)[1], au: s[0], av: s[1], hl: 1.1, hw: 0.22, cima: pav + 0.46 });
    // Botti e sacchi a un capo.
    const bc = [-lato * (a - 1.2), b * 0.15];
    for (let k = 0; k < 3; k++) {
      const g = new THREE.CylinderGeometry(0.34, 0.4, 0.9, 9), q = pt(bc[0], bc[1] - 0.8 + k * 0.8);
      g.translate(...P(...q, pav + 0.45)); parti.legno.push(segna(g, { tinta: [1.3, 1.15, 1.0] }));
    }
    for (let k = 0; k < 4; k++) {
      const g = new THREE.CylinderGeometry(0.18, 0.23, 0.48, 8), q = pt(bc[0] + lato * 0.8, bc[1] - 0.9 + k * 0.55);
      g.translate(...P(...q, pav + 0.24)); parti.stoffa.push(segna(g, { tinta: M.sacco }));
    }
    scatole.push({ cu: pt(bc[0] + lato * 0.4, bc[1])[0], cv: pt(bc[0] + lato * 0.4, bc[1])[1], au: s[0], av: s[1], hl: 0.85, hw: 1.3, cima: pav + 0.9 });
    // Stendardi davanti, fra le colonne (una campata sì e una no), e uno sul retro.
    const passo = (2 * a - 0.8) / n;
    for (let k = 0; k < n; k++) {
      if (k % 2 !== (n > 3 ? 1 : 0) && n > 2) continue;
      const i = -a + 0.4 + passo * (k + 0.5), tinta = una(M.stoffe), h = 1.4 + rnd() * 0.4;
      for (const j of [b + 0.03, -(b + 0.03)]) {
        if (j < 0 && rnd() < 0.6) continue;
        const Rs = rett(pt(i, j), s, f, 0.42, 0.02);
        parti.stoffa.push(segna(prisma(q4(Rs), q4(Rs), gronda - 0.5 - h, gronda - 0.45), { tinta }));
        const Rf = rett(pt(i, j), s, f, 0.44, 0.03);                              // orlo in basso
        parti.stoffa.push(segna(prisma(q4(Rf), q4(Rf), gronda - 0.5 - h - 0.08, gronda - 0.5 - h), { tinta: M.orlo }));
      }
    }
    posti.push({ tipo: 'loggia', u: c[0], v: c[1], fu: f[0], fv: f[1], a, b, y: pav, notaio: pt(tn[0], tn[1] - 0.75) });
  }

  /**
   * Campanile a vela (clima caldo): un muro alto sopra la facciata, largo poco più del campanile, con due luci per le
   * campane e un coronamento; s, f: assi dell'edificio.
   */
  function vela(c, s, f, lato, base, alto) {
    const a = lato * 0.75, R = rett(c, s, f, a, 0.4), Rc = rett(c, s, f, a + 0.15, 0.5);
    parti.pietra.push(prisma(q4(R), q4(R), base, alto), prisma(q4(Rc), q4(Rc), alto, alto + 0.3));
    for (const n of [-1, 1]) for (const t of [-a * 0.45, a * 0.45]) {
      dettagli.push({ tipo: 'finestra', u: c[0] + s[0] * t + f[0] * n * 0.43, v: c[1] + s[1] * t + f[1] * n * 0.43, y: alto - 1.6,
        fu: f[0] * n, fv: f[1] * n, sx: lato * 0.4, sy: 1.7 });
    }
    sagome.push(prisma(q4(R), q4(R), base, alto + 0.3));
    scatole.push({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: a, hw: 0.4 });
  }

  /** Campanile (quadrato, tetto a piramide; tozzo al freddo: la piramide più bassa). */
  // Allineato alla chiesa (s, f): prima stava sugli assi del luogo, storto rispetto ai muri (segnalazione dell'utente).
  function campanile(c, lato, base, alto, tozzo = false, s = [1, 0], f = [0, 1]) {
    const h = lato / 2, R = rett(c, s, f, h, h);
    parti.pietra.push(prisma(q4(R), q4(R), base, alto));
    cantonali(c, s, f, h, h, base, alto, true);
    const cima = P(c[0], c[1], alto + lato * (tozzo ? 0.55 : 0.9)), Rs = rett(c, s, f, h + 0.25, h + 0.25).map(([u, v]) => P(u, v, alto));
    for (let k = 0; k < 4; k++) {
      const A = Rs[k], B = Rs[(k + 1) % 4];
      parti.tetto.push(segna(esaedro([A, B, cima, cima], [A, B, cima, cima].map(([x, y, z]) => [x, y - 0.15, z])), { tinta: TETTI.lastre.tinta, muschio: 0.3 }));
    }
    // Cella campanaria: aperture scure sui quattro lati.
    for (const [nu, nv] of [s, f, [-s[0], -s[1]], [-f[0], -f[1]]]) {
      dettagli.push({ tipo: 'finestra', u: c[0] + nu * (h + 0.03), v: c[1] + nv * (h + 0.03), y: alto - 2.4, fu: nu, fv: nv, sx: lato * 0.72, sy: 1.9 });
    }
    sagome.push(prisma(q4(R), q4(R), base, alto + lato * (tozzo ? 0.55 : 0.9)));
    scatole.push({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: h, hw: h });
  }

  /**
   * Torretta di pietra (colombaia): fusto quadrato con tetto a piramide, fori per i colombi in file sotto la cornice,
   * una porticina e una cornice marcapiano.
   */
  function torretta(c, f, E, quota) {
    const s = [-f[1], f[0]], h = E.largo / 2, { mn, mx } = quote(c, s, f, h, h);
    piante.push({ id: pid(), chi: chiPianta, cosa: 'torretta', c, s, f, a: h, b: h });
    const pav = (quota ?? mx) + 0.15, alto = pav + E.piani * PIANO * 0.8;
    const R = rett(c, s, f, h, h);
    parti.pietra.push(segna(prisma(q4(R), q4(R), Math.min(mn, pav) - 0.6, alto), { sporco: 1 }));
    piede(c, s, f, h, h, false);
    cantonali(c, s, f, h, h, pav, alto, true);
    const Rc = rett(c, s, f, h + 0.18, h + 0.18);                    // cornice sotto il tetto
    parti.pietra.push(prisma(q4(Rc), q4(Rc), alto - 0.3, alto));
    const cima = P(c[0], c[1], alto + E.largo * 0.75);
    const Rs = Rc.map(([u, v]) => P(u, v, alto));
    for (let k = 0; k < 4; k++) {
      const A = Rs[k], B = Rs[(k + 1) % 4];
      parti.tetto.push(segna(esaedro([A, B, cima, cima], [A, B, cima, cima].map(([x, y, z]) => [x, y - 0.14, z])),
        { tinta: E.guardia ? TT.lastre.tinta : TT.coppi.tinta, muschio: 0.3 }));
    }
    // Fori dei colombi: tre file sui quattro lati, sotto la cornice. Torre di guardia: una feritoia alta per lato e
    // una finestrella sotto il tetto.
    for (const [nu, nv] of [[f[0], f[1]], [-f[0], -f[1]], [s[0], s[1]], [-s[0], -s[1]]]) {
      const t = [-nv, nu];
      if (E.guardia) {
        dettagli.push({ tipo: 'finestra', u: c[0] + nu * (h + 0.03), v: c[1] + nv * (h + 0.03), y: alto - 1.2, fu: nu, fv: nv, sx: 0.75, sy: 0.6 });
        dettagli.push({ tipo: 'finestra', u: c[0] + nu * (h + 0.03), v: c[1] + nv * (h + 0.03), y: pav + 3.2, fu: nu, fv: nv, sx: 0.24, sy: 1.2 });
        continue;
      }
      for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) {
        dettagli.push({ tipo: 'finestra', u: c[0] + nu * (h + 0.03) + t[0] * i * 0.9, v: c[1] + nv * (h + 0.03) + t[1] * i * 0.9,
          y: alto - 1.1 - r * 0.6, fu: nu, fv: nv, sx: 0.42, sy: 0.4 });
      }
    }
    dettagli.push({ tipo: 'porta', u: c[0] + f[0] * (h + 0.05), v: c[1] + f[1] * (h + 0.05), y: pav, fu: f[0], fv: f[1], sx: 0.7, sy: 0.82 });
    sagome.push(prisma(q4(R), q4(R), Math.min(mn, pav) - 0.5, alto + E.largo * 0.75));
    scatole.push({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: h + 0.05, hw: h + 0.05 });
    return { pavimento: pav, gronda: alto, colmo: alto + E.largo * 0.75, s, a: h, b: h };
  }

  /**
   * Giardino murato (hortus conclusus) della corte del signore: muro basso con cornice e un varco verso il palazzo
   * (dal lato f), aiuole rialzate in quadri separate da vialetti, vasca di pietra al centro nei giardini grandi,
   * pergolato addossato a un lato lungo e alberi da frutto negli angoli liberi.
   * c: centro; f: lato del varco (verso il palazzo); largo lungo s, fondo lungo f.
   */
  function giardino(c, f, largo, fondo, quota = null) {
    const G = GIARDINO, s = [-f[1], f[0]], a = largo / 2, b = fondo / 2;
    const { mn, mx } = quote(c, s, f, a, b), pav = (quota ?? mx) + 0.05;
    const M = G.muro, sp = M.spessore;
    // Muro di cinta: quattro lati, quello del varco in due tratti.
    const muretto = (ta, tb, da, db) => {
      const t0 = Math.min(ta, tb), t1 = Math.max(ta, tb), d0 = Math.min(da, db), d1 = Math.max(da, db);
      const R = [[t0, d0], [t1, d0], [t1, d1], [t0, d1]].map(([t, d]) => [c[0] + s[0] * t + f[0] * d, c[1] + s[1] * t + f[1] * d]);
      parti.pietra.push(segna(prisma(q4(R), q4(R), Math.min(mn, pav) - 0.6, pav + M.alto), { edera: rnd() < 0.5 ? 1.1 : 0, sporco: 1 }));
      const Rc = [[t0 - M.cornice, d0 - M.cornice], [t1 + M.cornice, d0 - M.cornice], [t1 + M.cornice, d1 + M.cornice], [t0 - M.cornice, d1 + M.cornice]]
        .map(([t, d]) => [c[0] + s[0] * t + f[0] * d, c[1] + s[1] * t + f[1] * d]);
      parti.pietra.push(prisma(q4(Rc), q4(Rc), pav + M.alto, pav + M.alto + M.cornice));
      const cu = (R[0][0] + R[2][0]) / 2, cv = (R[0][1] + R[2][1]) / 2;
      const lt = Math.abs(t1 - t0) / 2, ld = Math.abs(d1 - d0) / 2;
      scatole.push({ cu, cv, au: s[0], av: s[1], hl: lt + M.cornice, hw: ld + M.cornice });
      sagome.push(prisma(q4(R), q4(R), pav - 0.5, pav + M.alto + M.cornice));
    };
    const vv = G.muro.varco / 2;
    muretto(-a, a, -b, -b + sp);                                       // fondo
    for (const lato of [-1, 1]) muretto(lato * (a - sp), lato * a, -b, b);   // lati lunghi
    muretto(-a, -vv, b - sp, b);                                       // lato del varco, due tratti
    muretto(vv, a, b - sp, b);
    // Aiuole in quadri: griglia che riempie l'interno lasciando i vialetti.
    const A = G.aiuola, li = 2 * a - 2 * sp - G.vialetto, lj = 2 * b - 2 * sp - G.vialetto;
    const nq = Math.max(1, Math.floor((li + G.vialetto) / (A.minimo + G.vialetto)));
    const mq = Math.max(1, Math.floor((lj + G.vialetto) / (A.minimo + G.vialetto)));
    const pi = (li - (nq - 1) * G.vialetto) / nq, pj = (lj - (mq - 1) * G.vialetto) / mq;
    const conVasca = Math.min(2 * a, 2 * b) >= G.vasca.minimo && nq >= 2 && mq >= 2;
    for (let i = 0; i < nq; i++) for (let j = 0; j < mq; j++) {
      const t = -li / 2 + pi / 2 + i * (pi + G.vialetto), d = -lj / 2 + pj / 2 + j * (pj + G.vialetto);
      const cq = [c[0] + s[0] * t + f[0] * d, c[1] + s[1] * t + f[1] * d];
      if (conVasca && Math.hypot(t, d) < Math.max(pi, pj) * 0.7) continue;        // al centro c'è la vasca
      // Vialetto d'ingresso: niente aiuole davanti al varco, dal varco al centro (si entra e si arriva alla vasca).
      if (Math.abs(t) < G.muro.varco / 2 + 0.3 + pi / 2 && d > 0) continue;
      const Rq = rett(cq, s, f, pi / 2, pj / 2);
      parti.pietra.push(prisma(q4(Rq), q4(Rq), pav - 0.3, pav + A.alto));          // bordo dell'aiuola
      const Rt = rett(cq, s, f, pi / 2 - A.bordo, pj / 2 - A.bordo);
      parti.verde.push(segna(prisma(q4(Rt), q4(Rt), pav + A.alto - 0.2, pav + A.alto + A.terra), { tinta: [0.85 + rnd() * 0.4, 0.9 + rnd() * 0.3, 0.8 + rnd() * 0.3] }));
      scatole.push({ cu: cq[0], cv: cq[1], au: s[0], av: s[1], hl: pi / 2, hw: pj / 2, cima: pav + A.alto + A.terra });
    }
    if (conVasca) {                                                    // vasca tonda con l'acqua
      const V = G.vasca, x0 = X(c[0], c[1]), z0 = Z(c[0], c[1]);
      const vera = new THREE.CylinderGeometry(V.raggio, V.raggio * 1.05, V.alto, 14);
      vera.translate(x0, pav + V.alto / 2, z0);
      const dentro = new THREE.CylinderGeometry(V.raggio - 0.22, V.raggio - 0.22, 0.1, 14);
      dentro.translate(x0, pav + V.alto - V.acqua, z0);
      parti.pietra.push(vera, segna(dentro, { tinta: [0.42, 0.5, 0.58] }));        // acqua: pietra in ombra
      scatole.push({ cu: c[0], cv: c[1], au: 1, av: 0, hl: V.raggio, hw: V.raggio });
      sagome.push(prisma(q4(rett(c, s, f, V.raggio, V.raggio)), q4(rett(c, s, f, V.raggio, V.raggio)), pav, pav + V.alto));
    }
    // Pergolato addossato a un lato lungo: pali, architravi e traversi, con la vite sopra.
    const PG = G.pergolato;
    if (2 * a >= PG.minimo) {
      const d0 = -(b - sp - PG.largo / 2 - 0.1);     // sul lato opposto al varco: l'ingresso resta libero
      const n = Math.max(2, Math.round((2 * a - 2 * sp - 1) / PG.passo));
      for (let k = 0; k <= n; k++) {
        const t = -a + sp + 0.5 + (2 * a - 2 * sp - 1) * k / n;
        for (const j of [-1, 1]) {
          const pu = c[0] + s[0] * t + f[0] * (d0 + j * PG.largo / 2), pv = c[1] + s[1] * t + f[1] * (d0 + j * PG.largo / 2);
          const Rp = rett([pu, pv], s, f, PG.palo / 2, PG.palo / 2);
          parti.legno.push(prisma(q4(Rp), q4(Rp), pav - 0.3, pav + PG.alto));
          scatole.push({ cu: pu, cv: pv, au: s[0], av: s[1], hl: PG.palo, hw: PG.palo });
        }
        const Rt = rett([c[0] + s[0] * t + f[0] * d0, c[1] + s[1] * t + f[1] * d0], s, f, 0.06, PG.largo / 2 + 0.1);
        parti.legno.push(prisma(q4(Rt), q4(Rt), pav + PG.alto, pav + PG.alto + 0.12));       // traverso
      }
      for (const j of [-1, 1]) {                                                             // architravi
        const Rl = rett([c[0] + f[0] * (d0 + j * PG.largo / 2), c[1] + f[1] * (d0 + j * PG.largo / 2)], s, f, a - sp - 0.4, 0.07);
        parti.legno.push(prisma(q4(Rl), q4(Rl), pav + PG.alto - 0.14, pav + PG.alto));
      }
      const Rv = rett([c[0] + f[0] * d0, c[1] + f[1] * d0], s, f, a - sp - 0.45, PG.largo / 2 + 0.05);
      parti.verde.push(segna(prisma(q4(Rv), q4(Rv), pav + PG.alto + 0.12, pav + PG.alto + 0.38), { tinta: [0.9, 1, 0.85] }));
      sagome.push(prisma(q4(Rv), q4(Rv), pav + PG.alto, pav + PG.alto + 0.4));
    }
    // Alberi da frutto negli angoli dei vialetti.
    const AL = G.albero, ang = [];
    for (const i of [-1, 1]) for (const j of [-1, 1]) ang.push([i * (a - sp - 1.2), j * (b - sp - 1.2)]);
    for (const [t, d] of ang) {
      if (rnd() < 0.35) continue;
      const u = c[0] + s[0] * t + f[0] * d, v = c[1] + s[1] * t + f[1] * d;
      if (Math.abs(d - b) < 1.5 && Math.abs(t) < G.muro.varco) continue;                     // non davanti al varco
      const h = AL.alto[0] + rnd() * (AL.alto[1] - AL.alto[0]), rc = AL.chioma[0] + rnd() * (AL.chioma[1] - AL.chioma[0]);
      const tr = new THREE.CylinderGeometry(AL.tronco * 0.8, AL.tronco, h, 7);
      tr.translate(X(u, v), pav + h / 2, Z(u, v));
      parti.legno.push(tr);
      const ch = new THREE.IcosahedronGeometry(rc, 1);
      ch.scale(1, 0.85, 1);
      ch.translate(X(u, v), pav + h + rc * 0.55, Z(u, v));
      parti.verde.push(segna(ch, { tinta: [0.85 + rnd() * 0.3, 0.95 + rnd() * 0.2, 0.8 + rnd() * 0.25] }));
      scatole.push({ cu: u, cv: v, au: 1, av: 0, hl: AL.tronco * 2, hw: AL.tronco * 2 });
      sagome.push(prisma(q4(rett([u, v], s, f, rc * 0.7, rc * 0.7)), q4(rett([u, v], s, f, rc * 0.7, rc * 0.7)), pav, pav + h + rc));
    }
    return { pavimento: pav, varco: { u: c[0] + f[0] * (b + 0.6), v: c[1] + f[1] * (b + 0.6), fu: f[0], fv: f[1] } };
  }

  /** Orto: filari di verdure su terra smossa e uno steccato basso di pali e frasche attorno. */
  function orto(c, f, largo, fondo, quota = null) {
    const O = GIARDINO.orto, s = [-f[1], f[0]], a = largo / 2, b = fondo / 2;
    const { mx } = quote(c, s, f, a, b), pav = (quota ?? mx) + 0.05;
    const hT = (u, v) => quota ?? terreno(u, v);
    const Q = (t, d) => [c[0] + s[0] * t + f[0] * d, c[1] + s[1] * t + f[1] * d];
    // Piantine: cavoli (tondi, verde azzurro), porri (fusti dritti, verde chiaro), fave (cespi scuri); una specie per fila.
    const SPECIE = [
      { g: () => new THREE.OctahedronGeometry(0.16, 0).scale(1, 0.62, 1), y: 0.07, tinta: [0.62, 0.95, 0.9] },
      { g: () => new THREE.ConeGeometry(0.045, 0.36, 4), y: 0.18, tinta: [1.05, 1.25, 0.7] },
      { g: () => new THREE.OctahedronGeometry(0.13, 0).scale(1, 1.5, 1), y: 0.16, tinta: [0.6, 0.72, 0.55] },
    ];
    for (let d = -b + 0.35; d < b - 0.3;) {
      const w = O.solco[0] + rnd() * (O.solco[1] - O.solco[0]);
      const t0 = -a + 0.3 + rnd() * 0.5, t1 = a - 0.3 - rnd() * 0.5, hS = O.alto[0] + rnd() * (O.alto[1] - O.alto[0]);
      const dc = d + w / 2;
      // solco a tratti di ~1 m che seguono il terreno (quota agli estremi di ogni tratto)
      const nt = Math.max(1, Math.round((t1 - t0) / 1.0));
      for (let k = 0; k < nt; k++) {
        const ta = t0 + (t1 - t0) * k / nt, tb = t0 + (t1 - t0) * (k + 1) / nt;
        const A = Q(ta, dc), B = Q(tb, dc), ha = hT(...A), hb = hT(...B);
        const R = rett(Q((ta + tb) / 2, dc), s, f, (tb - ta) / 2 + 0.01, w / 2);
        parti.legno.push(segna(prisma(q4(R), q4(R), Math.min(ha, hb) - 0.12, [ha + hS, hb + hS, hb + hS, ha + hS]),
          { tinta: [1.25 + rnd() * 0.15, 1.12, 0.95] }));
      }
      if (rnd() >= O.spoglia) {
        const sp = SPECIE[Math.floor(rnd() * SPECIE.length)], tn = 0.85 + rnd() * 0.3;
        const passo = O.pianta[0] + rnd() * (O.pianta[1] - O.pianta[0]);
        for (let t = t0 + 0.15; t < t1 - 0.1; t += passo * (0.85 + rnd() * 0.3)) {
          if (rnd() < O.vuoto) continue;
          const q = Q(t, dc + (rnd() - 0.5) * w * 0.3), k = 0.7 + rnd() * 0.5;
          const g = sp.g(); g.scale(k, k * (0.8 + rnd() * 0.4), k); g.rotateY(rnd() * Math.PI);
          g.translate(...P(q[0], q[1], hT(...q) + hS + sp.y * k));
          parti.verde.push(segna(g, { tinta: sp.tinta.map((x) => x * tn) }));
        }
      }
      d += Math.max(w + 0.22, O.passo[0] + rnd() * (O.passo[1] - O.passo[0]));   // fra un solco e l'altro terra nuda
    }
    if (rnd() >= O.senzaRecinto) {                       // paletti bassi e una traversa sottile che segue il terreno
      const giro = [[-a, -b], [a, -b], [a, b], [-a, b]];
      for (let k = 0; k < 4; k++) {
        const [ta, da] = giro[k], [tb, db] = giro[(k + 1) % 4], L = Math.hypot(tb - ta, db - da), np = Math.max(1, Math.round(L / 2.4));
        for (let i = 0; i < np; i++) {
          const A = Q(ta + (tb - ta) * i / np, da + (db - da) * i / np), B = Q(ta + (tb - ta) * (i + 1) / np, da + (db - da) * (i + 1) / np);
          const ha = hT(...A), hb = hT(...B), Rp = rett(A, s, f, O.palo, O.palo);
          parti.legno.push(prisma(q4(Rp), q4(Rp), ha - 0.2, ha + O.alto_palo * (0.85 + rnd() * 0.3)));
          const du = B[0] - A[0], dv = B[1] - A[1], l = Math.hypot(du, dv), Rt = rett([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], [du / l, dv / l], [-dv / l, du / l], l / 2, 0.02);
          parti.legno.push(prisma(q4(Rt), q4(Rt), Math.min(ha, hb) + O.traversa - 0.025, [ha + O.traversa + 0.025, hb + O.traversa + 0.025, hb + O.traversa + 0.025, ha + O.traversa + 0.025]));
        }
      }
    }
    scatole.push({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: a, hw: b, cima: pav + O.alto_palo });
    return { pavimento: pav };
  }

  /**
   * Recinto del cortile di una casa dei villaggi (js/mondo/villaggi.js, lotti[].cortile): rettangolo { c, s, f, a, b }
   * chiuso su tre lati (il quarto, `casa` 0–3, è il muro della casa) da staccionata, siepe o muretto a secco, con un varco
   * di 1,3 m sul lato `varco`. Lati: 0 = −b, 1 = +a, 2 = +b, 3 = −a. Ogni tratto segue il terreno.
   */
  function recintoCortile({ c, s, f, a, b }, tipo, casa, varco) {
    const giro = [[-a, -b], [a, -b], [a, b], [-a, b]], Q = (t, d) => [c[0] + s[0] * t + f[0] * d, c[1] + s[1] * t + f[1] * d];
    const alto = { staccionata: 1.0, siepe: 1.1, muretto: 0.72 }[tipo] ?? 1;
    for (let k = 0; k < 4; k++) {
      if (k === casa) continue;
      const [t0, d0] = giro[k], [t1, d1] = giro[(k + 1) % 4], L = Math.hypot(t1 - t0, d1 - d0);
      // tratti del lato, saltando il varco al centro
      const pezzi = k === varco && L > 2.4 ? [[0, (L - 1.3) / 2], [(L + 1.3) / 2, L]] : [[0, L]];
      for (const [l0, l1] of pezzi) {
        const A = Q(t0 + (t1 - t0) * l0 / L, d0 + (d1 - d0) * l0 / L), B = Q(t0 + (t1 - t0) * l1 / L, d0 + (d1 - d0) * l1 / L);
        const du = (B[0] - A[0]) / (l1 - l0), dv = (B[1] - A[1]) / (l1 - l0), n = [-dv, du];
        const passo = tipo === 'staccionata' ? 2 : tipo === 'siepe' ? 1.2 : 0.9, np = Math.max(1, Math.round((l1 - l0) / passo));
        for (let i = 0; i < np; i++) {
          const P0 = [A[0] + (B[0] - A[0]) * i / np, A[1] + (B[1] - A[1]) * i / np], P1 = [A[0] + (B[0] - A[0]) * (i + 1) / np, A[1] + (B[1] - A[1]) * (i + 1) / np];
          const h0 = terreno(...P0), h1 = terreno(...P1), m = [(P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2], l = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
          const top = (y) => [h0 + y, h1 + y, h1 + y, h0 + y];
          if (tipo === 'staccionata') {
            const Rp = rett(P0, [du, dv], n, 0.055, 0.055);
            parti.legno.push(prisma(q4(Rp), q4(Rp), h0 - 0.3, h0 + alto * (0.92 + rnd() * 0.12)));
            for (const y of [0.42, 0.82]) {
              const Rt = rett(m, [du, dv], n, l / 2 + 0.05, 0.03);
              parti.legno.push(segna(prisma(q4(Rt), q4(Rt), Math.min(h0, h1) + y - 0.04, top(y + 0.04)), { tinta: [1.25, 1.15, 1.0] }));
            }
            if (i === np - 1) { const Rq = rett(P1, [du, dv], n, 0.055, 0.055); parti.legno.push(prisma(q4(Rq), q4(Rq), h1 - 0.3, h1 + alto)); }
          } else if (tipo === 'siepe') {
            const hh = alto * (0.8 + rnd() * 0.35), Rs = rett([m[0] + n[0] * (rnd() - 0.5) * 0.12, m[1] + n[1] * (rnd() - 0.5) * 0.12], [du, dv], n, l / 2 + 0.12, 0.3 + rnd() * 0.12);
            parti.verde.push(segna(prisma(q4(Rs), q4(Rs), Math.min(h0, h1) - 0.15, top(hh)), { tinta: [0.7 + rnd() * 0.2, 0.85 + rnd() * 0.2, 0.62 + rnd() * 0.15] }));
          } else {
            const hh = alto * (0.82 + rnd() * 0.3), Rm = rett(m, [du, dv], n, l / 2 + 0.03, 0.22 + rnd() * 0.04);
            const Rj = Rm.map(([u, v]) => [u + (rnd() - 0.5) * 0.08, v + (rnd() - 0.5) * 0.08]);
            parti.pietra.push(segna(prisma(q4(Rj), q4(Rj), Math.min(h0, h1) - 0.2, top(hh)), { tinta: [0.92 + rnd() * 0.1, 0.9 + rnd() * 0.1, 0.86 + rnd() * 0.1] }));
          }
        }
        const mm = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], hm = Math.max(terreno(...A), terreno(...B), terreno(...mm));
        scatole.push({ cu: mm[0], cv: mm[1], au: du, av: dv, hl: (l1 - l0) / 2, hw: tipo === 'staccionata' ? 0.1 : 0.32, cima: hm + alto });
      }
    }
  }

  /**
   * Edificio nominato (EDIFICI). Restituisce le misure occupate (largo, fondo con gli annessi) per i lotti.
   */
  const edificio = conId(edificioDentro);
  function edificioDentro(tipo, { u, v, fu, fv, quota = null, misure = null, addossato = false, colmoMax = Infinity, fianco = null }) {
    // `misure` ({ largo, fondo, piani }): al posto di quelle di EDIFICI (il palazzo si restringe dove la cinta è stretta).
    const E = misure ? { ...EDIFICI[tipo], ...misure } : EDIFICI[tipo], f = [fu, fv], s = [-fv, fu], c = [u, v];
    const terrenoVero = terreno;
    let r;
    if (E.loggia) r = loggia(c, f, E.largo, E.fondo, quota);
    else if (E.lavatoio) r = lavatoio(c, f, E, quota);
    else if (E.cisterna) r = cisterna(c, f, E, quota);
    else if (E.fienile) r = fienileAperto(c, f, E, quota);
    else if (E.palazzo) r = palazzo(c, f, E, quota);
    else if (E.torretta) r = torretta(c, f, E, quota);
    else {
      senzaMassi = tipo === 'mulino';
      r = corpo({ c, f, largo: E.largo, fondo: E.fondo, piani: E.piani, intonaco: E.intonaco, quota, bottega: tipo === 'stalla' || tipo === 'fabbro' || tipo === 'scuderia',
        comignolo: tipo !== 'chiesa' && tipo !== 'cappella' && !E.senzaComignolo, legno: E.graticcio ?? false, copertura: E.copertura,
        scalaPorta: E.bassa || E.portaBassa ? 0.78 : 1, finestre: !E.senzaFinestre, muro: E.muro,
        formaTetto: addossato ? 'falda' : 'due', colmoMax, fianco });
      senzaMassi = false;
    }
    // Segni d'ingresso (SEGNI): cornice e gradino su ogni edificio in cui si entra, insegna dove c'è un mestiere.
    const largoPorta = (tipo === 'stalla' || tipo === 'fabbro' || tipo === 'scuderia') ? 2.6 : 1.3;
    if (r.soglia !== undefined) {
      cornicePorta(c, f, E.fondo / 2, r.soglia, largoPorta, r.altaPorta, r.cimaPorta);
      // Dal lato libero: tettoia e recinto stanno a destra (+s), l'insegna va a sinistra.
      const latoInsegna = (E.tettoia || E.recinto) ? -1 : (rnd() < 0.5 ? -1 : 1);
      if (E.insegna) insegna(c, f, E.fondo / 2, r.pavimento, latoInsegna, E.insegna, r.gronda);
    }
    // Carattere proprio del mestiere.
    if (tipo === 'taverna') {
      botte(u + s[0] * (E.largo / 2 - 1.5) + f[0] * (E.fondo / 2 + 0.55), v + s[1] * (E.largo / 2 - 1.5) + f[1] * (E.fondo / 2 + 0.55));
      pensilina(c, f, E.fondo / 2, r.pavimento, largoPorta);
      // Panca contro il muro e tavolo davanti (prima il tavolo entrava per metà nel muro).
      panca(u - s[0] * (E.largo / 2 - 1.6) + f[0] * (E.fondo / 2 + 0.3), v - s[1] * (E.largo / 2 - 1.6) + f[1] * (E.fondo / 2 + 0.3), f[0], f[1], true);
    }
    if (tipo === 'stalla') {
      fienile(c, f, E.fondo / 2, r.pavimento, E.piani);
      abbeveratoio(u - s[0] * (E.largo / 2 - 1.2) + f[0] * (E.fondo / 2 + 1), v - s[1] * (E.largo / 2 - 1.2) + f[1] * (E.fondo / 2 + 1), f[0], f[1]);
      pagliaio(u + s[0] * (E.largo / 2 + 2.2) - f[0] * (E.fondo / 2 - 1), v + s[1] * (E.largo / 2 + 2.2) - f[1] * (E.fondo / 2 - 1));
    }
    if (tipo === 'fabbro') incudine(u + s[0] * (E.largo / 2 + 1.6) + f[0] * (E.fondo / 2 - 1.2), v + s[1] * (E.largo / 2 + 1.6) + f[1] * (E.fondo / 2 - 1.2), f[0], f[1]);
    if (tipo === 'capanna') {                           // fieno davanti alla capanna, di lato alla porta, e un tronco per sedersi
      const R = rndCasa(c, 31);
      if (R() < DETTAGLI_CASA.fieno) {
        const lato = R() < 0.5 ? -1 : 1, q = [u + s[0] * lato * (E.largo / 2 + 0.6) + f[0] * (E.fondo / 2 + 1.1), v + s[1] * lato * (E.largo / 2 + 0.6) + f[1] * (E.fondo / 2 + 1.1)];
        const r0 = 0.75 + R() * 0.35, h = 0.55 + R() * 0.3, h0 = terreno(...q);
        const g = new THREE.SphereGeometry(r0, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1.25, h / r0, 1); g.translate(...P(...q, h0 - 0.05));
        parti.paglia.push(segna(g, { muschio: 0.15 }));
        scatole.push({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: r0 * 1.2, hw: r0 * 0.95, cima: h0 + h });
        const qt = [u - s[0] * lato * 1.3 + f[0] * (E.fondo / 2 + 0.9), v - s[1] * lato * 1.3 + f[1] * (E.fondo / 2 + 0.9)];
        const gt = new THREE.CylinderGeometry(0.22, 0.25, 0.42, 8); gt.translate(...P(...qt, terreno(...qt) + 0.19));
        parti.legno.push(segna(gt, { tinta: [1.3, 1.15, 0.95] }));
      }
    }
    if (tipo === 'guaritore') erbeAppese(c, f, E.fondo / 2, r.pavimento, largoPorta);
    if (tipo === 'falconiera' || tipo === 'caserma' || tipo === 'magazzino' || tipo === 'prigione' || tipo === 'granaio') ambienteRocca(tipo, c, s, f, E, r.pavimento ?? quota ?? terreno(u, v));
    // Croce in cima al timpano dalla parte opposta al campanile (il colmo corre lungo s: davanti, sopra la porta, c'è la
    // gronda, e la croce restava sospesa nel vuoto; segnalazione dell'utente). Braccio di traverso al colmo.
    if (E.campanile) croce([u - s[0] * (E.largo / 2 - 0.15), v - s[1] * (E.largo / 2 - 0.15)], r.colmo - 0.12, f, s);
    if (E.comignolone) {                                // cucina: un comignolo grande sul colmo, e la legna accanto
      dettagli.push({ tipo: 'comignolo', u: c[0] - f[0] * E.fondo * 0.15, v: c[1] - f[1] * E.fondo * 0.15,
        y: r.colmo - 0.6, fu: f[0], fv: f[1], sx: E.comignolone, sy: E.comignolone * 1.1, sz: E.comignolone });
      catasta(u - s[0] * (E.largo / 2 - 1.4) + f[0] * (E.fondo / 2 + 0.5), v - s[1] * (E.largo / 2 - 1.4) + f[1] * (E.fondo / 2 + 0.5), f[0], f[1], 0.9);
    }
    if (E.bassa) {                                      // cantina: botti davanti alla porta bassa
      botte(u + s[0] * (E.largo / 2 - 1.3) + f[0] * (E.fondo / 2 + 0.6), v + s[1] * (E.largo / 2 - 1.3) + f[1] * (E.fondo / 2 + 0.6));
    }
    if (tipo === 'fabbro') catasta(u - s[0] * (E.largo / 2 - 1.6) + f[0] * (E.fondo / 2 + 0.5), v - s[1] * (E.largo / 2 - 1.6) + f[1] * (E.fondo / 2 + 0.5), f[0], f[1], 0.8);
    if (E.campanile) {
      const l = E.campanile, cc = [u + s[0] * (E.largo / 2 - l / 2) + f[0] * (E.fondo / 2 - l / 2), v + s[1] * (E.largo / 2 - l / 2) + f[1] * (E.fondo / 2 - l / 2)];
      const sopra = (tipo === 'chiesa' ? 9 : 2.2) * (CL.campanile === 'tozzo' ? 0.5 : 1);
      if (CL.campanile === 'vela') {                    // sulla facciata, al centro
        const cv = [u + f[0] * (E.fondo / 2 - 0.4), v + f[1] * (E.fondo / 2 - 0.4)];
        vela(cv, s, f, l, r.gronda - 0.5, Math.max(r.colmo, r.gronda) + (tipo === 'chiesa' ? 5 : 2.5));
      } else campanile(cc, l, r.gronda - 0.5, r.colmo + sopra, CL.campanile === 'tozzo', s, f);
    }
    if (E.tettoia) tettoia([u + s[0] * (E.largo / 2 + E.tettoia / 2 + 0.2), v + s[1] * (E.largo / 2 + E.tettoia / 2 + 0.2)], f, E.tettoia, E.fondo * 0.9, r.pavimento + 3);
    if (E.recinto) {                                    // recinto di pali e due traverse, accanto alla stalla
      const w = E.recinto, cc = [u + s[0] * (E.largo / 2 + w / 2 + 0.5), v + s[1] * (E.largo / 2 + w / 2 + 0.5)], b = E.fondo / 2;
      const terreno = (pu, pv) => quota ?? terrenoVero(pu, pv);        // nel cortile della rocca: il piano
      const lati = [[[-w / 2, -b], [w / 2, -b]], [[w / 2, -b], [w / 2, b]], [[w / 2, b], [-w / 2, b]]];
      for (const [[i0, j0], [i1, j1]] of lati) {
        const A = [cc[0] + s[0] * i0 + f[0] * j0, cc[1] + s[1] * i0 + f[1] * j0], B = [cc[0] + s[0] * i1 + f[0] * j1, cc[1] + s[1] * i1 + f[1] * j1];
        const l = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.round(l / 2)), du = (B[0] - A[0]) / l, dv = (B[1] - A[1]) / l;
        for (let k = 0; k <= n; k++) {
          const pu = A[0] + (B[0] - A[0]) * k / n, pv = A[1] + (B[1] - A[1]) * k / n, Rp = rett([pu, pv], [du, dv], [-dv, du], 0.07, 0.07);
          parti.legno.push(prisma(q4(Rp), q4(Rp), terreno(pu, pv) - 0.3, terreno(pu, pv) + 1.3));
        }
        for (const y of [0.55, 1.1]) {
          const segs = Math.max(1, Math.round(l / 3));
          for (let k = 0; k < segs; k++) {
            const a0 = [A[0] + (B[0] - A[0]) * k / segs, A[1] + (B[1] - A[1]) * k / segs], a1 = [A[0] + (B[0] - A[0]) * (k + 1) / segs, A[1] + (B[1] - A[1]) * (k + 1) / segs];
            const m = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2], Rr = rett(m, [du, dv], [-dv, du], l / segs / 2, 0.05);
            const h0 = terreno(...a0), h1 = terreno(...a1);
            parti.legno.push(prisma(q4(Rr), q4(Rr), Math.min(h0, h1) + y - 0.07, [h0 + y + 0.07, h1 + y + 0.07, h1 + y + 0.07, h0 + y + 0.07]));
          }
        }
        // traversa alta a 1,1 m (+ 7 cm): il recinto si scavalca
        scatole.push({ cu: (A[0] + B[0]) / 2, cv: (A[1] + B[1]) / 2, au: du, av: dv, hl: l / 2, hw: 0.12,
          cima: Math.max(terreno(...A), terreno(...B), terreno((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) + 1.17 });
      }
    }
    // Torce alla porta di taverna e stalla; il fabbro ha la forgia (luce bassa e rossa dalla porta).
    if (tipo === 'taverna' || tipo === 'stalla' || tipo === 'cappella' || tipo === 'salaArmi' || tipo === 'caserma') {
      lanternaPorta(c, s, f, E.fondo / 2, r.soglia ?? r.pavimento ?? terreno(u, v), r.gronda, tipo === 'stalla' ? 1.2 : 0.55,
        tipo === 'cappella' || tipo === 'salaArmi' || tipo === 'caserma' ? null : LUCI.torcia, E.largo / 2);
    }
    if (tipo === 'fabbro') sorgenti.push({ u: u + f[0] * (E.fondo / 2 + 0.8), v: v + f[1] * (E.fondo / 2 + 0.8), y: (r.pavimento ?? terreno(u, v)) + 1.2, ...LUCI.forgia });
    if (tipo === 'taverna') {                           // insegna a bandiera sulla facciata
      const t = E.largo / 2 - 1.2, pu = u + s[0] * t + f[0] * (E.fondo / 2 + 0.7), pv = v + s[1] * t + f[1] * (E.fondo / 2 + 0.7);
      const R1 = rett([pu, pv], s, f, 0.04, 0.6), y = r.pavimento + 3.3;
      parti.legno.push(prisma(q4(R1), q4(R1), y - 0.75, y + 0.1));
      const R2 = rett([u + s[0] * t + f[0] * (E.fondo / 2 + 0.5), v + s[1] * t + f[1] * (E.fondo / 2 + 0.5)], s, f, 0.05, 0.55);
      parti.legno.push(prisma(q4(R2), q4(R2), y + 0.1, y + 0.22));
    }
    const porta = { u: u + f[0] * (E.fondo / 2 + 0.6), v: v + f[1] * (E.fondo / 2 + 0.6), fu, fv };
    if (E.lavatoio || E.cisterna) porta.tondo = { u, v, r: Math.max(E.largo, E.fondo) / 2 };   // aperti: da ogni lato
    edifici.push({ tipo, nome: E.nome, porta, largo: E.largo, fondo: E.fondo, piani: E.piani });
    // Il punto davanti alla porta (verifica, e niente sporti o lotti di altri che lo coprano).
    piante.push({ id: pid(), chi: chiPianta, cosa: 'porta', c: [porta.u, porta.v], s, f, a: 0, b: 0, porta: [porta.u, porta.v] });
    const largo = E.largo + (E.recinto ? E.recinto + 1 : 0) * 2 + (E.tettoia ? E.tettoia + 0.4 : 0) * 2;
    return { largo, fondo: E.fondo, pavimento: r.pavimento, gronda: r.gronda, colmo: r.colmo, stemma: r.stemma };
  }

  /**
   * Dettagli fuori dagli ambienti della rocca (EDIFICI granaio … magazzino): posatoi coi falchi davanti alla falconiera,
   * panca e rastrelliera alla caserma, botti e sacchi al magazzino, la grata della finestrella delle segrete, sacchi al
   * granaio. `h0`: quota del piano davanti.
   */
  function ambienteRocca(tipo, c, s, f, E, h0) {
    const a = E.largo / 2, b = E.fondo / 2, ferro = { tinta: SEGNI.insegna.ferro };
    const davanti = (t, d) => [c[0] + s[0] * t + f[0] * (b + d), c[1] + s[1] * t + f[1] * (b + d)];
    const blocco = (q, ss, ff, aa, bb, y0, y1, m, segni = {}) => { const R = rett(q, ss, ff, aa, bb); parti[m].push(segna(prisma(q4(R), q4(R), y0, y1), segni)); };
    if (tipo === 'falconiera') {
      for (const t of [-a + 0.8, a - 0.8]) {                        // posatoi a T, un falco col cappuccio su ognuno
        const q = davanti(t, 1.2);
        blocco(q, s, f, 0.05, 0.05, h0 - 0.2, h0 + 1.25, 'legno');
        blocco(q, s, f, 0.35, 0.04, h0 + 1.25, h0 + 1.32, 'legno');
        const g = new THREE.IcosahedronGeometry(0.13, 0); g.scale(0.8, 1.35, 0.9); g.translate(...P(...q, h0 + 1.5));
        parti.stoffa.push(segna(g, { tinta: [0.36, 0.28, 0.2] }));
        scatole.push({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: 0.4, hw: 0.15, cima: h0 + 1.6 });
      }
    } else if (tipo === 'caserma') {
      panca(...davanti(-a + 2.2, 0.6), f[0], f[1], false, h0);
      const q = davanti(a - 2, 0.35);                              // rastrelliera con le lance contro il muro
      blocco(q, s, f, 0.9, 0.05, h0 + 1.3, h0 + 1.38, 'legno');
      for (let k = 0; k < 5; k++) {
        const t = -0.7 + k * 0.35, g = new THREE.CylinderGeometry(0.025, 0.03, 2.8, 5);
        g.translate(...P(q[0] + s[0] * t, q[1] + s[1] * t, h0 + 1.4));
        parti.legno.push(segna(g, { tinta: [1.25, 1.12, 0.95] }));
      }
      scatole.push({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: 1.0, hw: 0.3, cima: h0 + 2.8 });
    } else if (tipo === 'magazzino' || tipo === 'granaio') {
      if (tipo === 'magazzino') botte(...davanti(a - 1.6, 0.6), h0);
      const q = davanti(tipo === 'granaio' ? a - 1.4 : -a + 1.4, 0.55);   // sacchi ammucchiati
      for (const [i, j, y] of [[-0.3, 0, 0], [0.3, 0, 0], [0, 0.05, 0.36]]) {
        const g = new THREE.SphereGeometry(0.3, 7, 4); g.scale(1, 0.7, 0.75);
        g.translate(...P(q[0] + s[0] * i + f[0] * j, q[1] + s[1] * i + f[1] * j, h0 + 0.2 + y));
        parti.stoffa.push(segna(g, { tinta: [0.78, 0.7, 0.55] }));
      }
      scatole.push({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: 0.65, hw: 0.35, cima: h0 + 0.8 });
    } else if (tipo === 'prigione') {
      const q = davanti(a - 1.3, 0.02);                            // finestrella a filo terra con la grata
      blocco(q, s, f, 0.4, 0.04, h0 + 0.15, h0 + 0.55, 'pietra', { tinta: [0.12, 0.11, 0.1] });
      for (const t of [-0.25, 0, 0.25]) blocco([q[0] + s[0] * t + f[0] * 0.05, q[1] + s[1] * t + f[1] * 0.05], s, f, 0.02, 0.02, h0 + 0.12, h0 + 0.58, 'pietra', ferro);
    }
  }

  /** Lavatoio: vasca di pietra con l'acqua sotto una tettoia su quattro pali, aperta sui lati. */
  function lavatoio(c, f, E, quota) {
    const s = [-f[1], f[0]], a = E.largo / 2, b = E.fondo / 2, { mn, mx } = quote(c, s, f, a, b), pav = quota ?? mx;
    const Rv = rett(c, s, f, a - 0.8, b - 1.05);
    parti.pietra.push(segna(prisma(q4(Rv), q4(Rv), Math.min(mn, pav) - 0.4, pav + 0.72), { sporco: 1, edera: 0.3 }));
    const Ri = rett(c, s, f, a - 1.05, b - 1.3);
    parti.pietra.push(segna(prisma(q4(Ri), q4(Ri), pav + 0.6, pav + 0.66), { tinta: [0.42, 0.5, 0.58] }));   // acqua
    for (const j of [-1, 1]) {                                     // lastre inclinate per battere i panni
      const Rl = rett([c[0] + f[0] * j * (b - 0.95), c[1] + f[1] * j * (b - 0.95)], s, f, a - 0.9, 0.16);
      parti.pietra.push(prisma(q4(Rl), q4(Rl), pav + 0.62, pav + 0.8));
    }
    const gronda = pav + 2.9;
    tettoia(c, f, E.largo, E.fondo, gronda, pav);
    return { pavimento: pav, gronda, colmo: gronda + b * FALDA };
  }

  /** Fienile aperto: tettoia su pali, il fieno ammucchiato nella metà dietro, un pagliaio accanto. */
  function fienileAperto(c, f, E, quota) {
    const s = [-f[1], f[0]], a = E.largo / 2, b = E.fondo / 2, { mn, mx } = quote(c, s, f, a, b), pav = quota ?? mn;
    const gronda = pav + 3.6, segno = segnoParti();
    tettoia(c, f, E.largo, E.fondo, gronda, quota);
    const ch = [c[0] - f[0] * b * 0.35, c[1] - f[1] * b * 0.35], Rf = rett(ch, s, f, a - 0.35, b * 0.6);
    const h = 1.6 + rnd() * 0.6;
    parti.paglia.push(segna(prisma(q4(Rf), q4(Rf), Math.min(mn, pav) - 0.2, [pav + h, pav + h * 0.9, pav + h * 1.05, pav + h * 0.95]), { muschio: 0.25 }));
    if (usaCurati) {
      scarta(segno);
      curati.push({ tipo: 'fienile', u: c[0], v: c[1], y: Math.min(mn, pav), fu: f[0], fv: f[1], merce: 1,
        sx: E.largo / CURATI.fienile.largo, sz: E.fondo / CURATI.fienile.fondo, sy: (gronda - Math.min(mn, pav)) / CURATI.fienile.gronda });
    }
    const lato = rnd() < 0.5 ? -1 : 1;
    pagliaio(c[0] + s[0] * lato * (a + 2.4) - f[0] * b * 0.3, c[1] + s[1] * lato * (a + 2.4) - f[1] * b * 0.3);
    return { pavimento: pav, gronda, colmo: gronda + b * FALDA };
  }

  /** Cisterna: vasca murata quadrata con la vera, due pali e la trave col secchio. */
  function cisterna(c, f, E, quota) {
    const s = [-f[1], f[0]], a = E.largo / 2, b = E.fondo / 2, { mn, mx } = quote(c, s, f, a, b), pav = quota ?? mx;
    const R = rett(c, s, f, a, b);
    parti.pietra.push(segna(prisma(q4(R), q4(R), Math.min(mn, pav) - 0.4, pav + 0.55), { sporco: 1 }));
    const Rc = rett(c, s, f, a - 0.15, b - 0.15);
    parti.pietra.push(prisma(q4(Rc), q4(Rc), pav + 0.55, pav + 0.62));                       // coperchio di lastre
    const vera = new THREE.CylinderGeometry(0.75, 0.8, 0.75, 10); vera.translate(...P(...c, pav + 0.62 + 0.37));
    parti.pietra.push(vera);
    for (const i of [-1, 1]) {
      const Rp = rett([c[0] + s[0] * i * 0.7, c[1] + s[1] * i * 0.7], s, f, 0.1, 0.1);
      parti.legno.push(prisma(q4(Rp), q4(Rp), pav + 1.2, pav + 2.7));
    }
    const Rt = rett(c, s, f, 0.82, 0.07);
    parti.legno.push(prisma(q4(Rt), q4(Rt), pav + 2.55, pav + 2.68));
    scatole.push({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: a, hw: b, cima: pav + 1.4 });
    return { pavimento: pav, gronda: pav + 1, colmo: pav + 2.7 };
  }

  /**
   * Lanterna (o torcia) accanto alla porta al centro della facciata (c centro dell'edificio, s, f, b mezza profondità):
   * `mezza` = mezza luce della porta (con segno: il lato), a LUCI.lanterna.scosta m dallo stipite; fiamma a
   * LUCI.lanterna.fiamma m sopra `base` (la soglia). Se non sta sotto la gronda meno LUCI.lanterna.gronda, su un paletto.
   */
  let lanterneAlte = 0, lanterneSenzaGronda = 0;
  function lanternaPorta(c, s, f, b, base, gronda, mezza, luce, a = null) {
    const LT = LUCI.lanterna, t = Math.sign(mezza || 1) * (Math.abs(mezza) + LT.scosta), y = base + LT.fiamma - 0.75;
    const mu = c[0] + s[0] * t + f[0] * (b + 0.02), mv = c[1] + s[1] * t + f[1] * (b + 0.02);
    // il chiarore sul muro resta dentro la facciata (lungo s, rispetto alla lanterna; s del chiarore = [-fv, fu])
    const sg = s[0] * -f[1] + s[1] * f[0] >= 0 ? 1 : -1, lim = a == null ? null : [sg > 0 ? -a - t : -(a - t), sg > 0 ? a - t : a + t];
    if (gronda == null) lanterneSenzaGronda++;
    if (gronda == null || y + LT.cima <= gronda - LT.gronda) { torcia(mu, mv, y, f[0], f[1], luce, gronda, lim); return; }
    // gronda troppo bassa (tettoie, capanne): paletto davanti alla facciata, accanto alla porta
    const pu = mu + f[0] * 0.75 + s[0] * Math.sign(t) * 0.2, pv = mv + f[1] * 0.75 + s[1] * Math.sign(t) * 0.2, h0 = terreno(pu, pv);
    const Rp = rett([pu, pv], s, f, 0.06, 0.06), cima = base + LT.fiamma - 0.22;
    parti.legno.push(prisma(q4(Rp), q4(Rp), h0 - 0.25, cima));
    const Rb = rett([pu + f[0] * 0.12, pv + f[1] * 0.12], s, f, 0.04, 0.16);
    parti.legno.push(prisma(q4(Rb), q4(Rb), cima - 0.06, cima));
    torce.push({ u: pu + f[0] * 0.25, v: pv + f[1] * 0.25, y: cima + 0.2, mu, mv, fu: f[0], fv: f[1], lim });
    if (luce) sorgenti.push({ u: pu + f[0] * 0.8, v: pv + f[1] * 0.8, y: cima + 0.4, ...luce });
    scatole.push({ cu: pu, cv: pv, au: s[0], av: s[1], hl: 0.12, hw: 0.12 });
  }

  /** Torcia a muro (staffa e manico uniti nel legno; fiamma e alone in chiudi()), rivolta verso f; con `luce` una sorgente. */
  function torcia(u, v, y, fu, fv, luce = LUCI.torcia, gronda = null, lim = null) {
    if (gronda != null && y + LUCI.lanterna.cima > gronda - LUCI.lanterna.gronda) lanterneAlte++;
    const f = [fu, fv], s = [-fv, fu];
    const Rs = rett([u + fu * 0.2, v + fv * 0.2], s, f, 0.05, 0.2);
    parti.legno.push(prisma(q4(Rs), q4(Rs), y - 0.05, y + 0.05));
    const Rm = rett([u + fu * 0.35, v + fv * 0.35], s, f, 0.04, 0.04);
    parti.legno.push(prisma(q4(Rm), q4(Rm), y, y + 0.6));
    const fx = u + fu * 0.38, fz = v + fv * 0.38;
    torce.push({ u: fx, v: fz, y: y + 0.75, mu: u, mv: v, fu, fv, lim });
    if (luce) sorgenti.push({ u: u + fu * 1.2, v: v + fv * 1.2, y: y + 0.9, ...luce });
  }

  /** Pozzo: vera di pietra, due pilastrini, trave e tettuccio. */
  function pozzo(u, v, quota = null) {
    const h0 = quota ?? terreno(u, v);
    if (usaCurati) curati.push({ tipo: 'pozzo', u, v, y: h0, fu: 0, fv: 1 });
    else {
    const vera = new THREE.CylinderGeometry(1.1, 1.2, 1.0, 12);
    vera.translate(X(u, v), h0 + 0.5, Z(u, v));
    parti.pietra.push(vera);
    for (const i of [-1, 1]) {
      const R = rett([u + i * 0.95, v], [1, 0], [0, 1], 0.12, 0.12);
      parti.legno.push(prisma(q4(R), q4(R), h0 + 0.9, h0 + 2.6));
    }
    const Rt = rett([u, v], [1, 0], [0, 1], 1.15, 0.08);
    parti.legno.push(prisma(q4(Rt), q4(Rt), h0 + 2.4, h0 + 2.55));
    }
    scatole.push({ cu: u, cv: v, au: 1, av: 0, hl: 1.25, hw: 1.25 });
    // tondo: si usa da ogni lato (main.js, cercaPortaVicina): centro e raggio della vera.
    edifici.push({ tipo: 'pozzo', nome: 'Pozzo', porta: { u: u, v: v + 1.6, fu: 0, fv: 1, tondo: { u, v, r: 1.2 } } });
  }

  /**
   * Banco del mercato: tavolo, quattro pali e tendone di un colore (a volte a strisce), merce sul tavolo secondo il tipo
   * (frutta in ceste, rotoli di stoffa, vasi, sacchi, pane e forme di formaggio), stoffe appese davanti, casse e sacchi a
   * terra di fianco, uno sgabello dietro per chi vende. f: verso i compratori. Posto del venditore in `posti`.
   */
  function banco(u, v, fu, fv) {
    const f = [fu, fv], s = [-fv, fu], h0 = terreno(u, v), R = rett([u, v], s, f, 1.1, 0.5), M = MERCATO, segno = segnoParti();
    const tra = (a, b) => a + rnd() * (b - a), una = (L) => L[Math.floor(rnd() * L.length)];
    const pt = (i, j) => [u + s[0] * i + f[0] * j, v + s[1] * i + f[1] * j];
    parti.legno.push(prisma(q4(R), q4(R), h0 - 0.2, h0 + 0.9));
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const Rp = rett(pt(1.05 * i, 0.55 * j), s, f, 0.05, 0.05);
      parti.legno.push(prisma(q4(Rp), q4(Rp), h0, h0 + 2.2));
    }
    // Tendone: un colore, o tre strisce alternate col bianco.
    const tinta = una(M.tende), strisce = rnd() < 0.4 ? 5 : 1;
    for (let k = 0; k < strisce; k++) {
      const w = 2.5 / strisce, Rt = rett(pt(-1.25 + w * (k + 0.5), 0.15), s, f, w / 2, 0.85);
      parti.stoffa.push(segna(prisma(q4(Rt), q4(Rt), h0 + 2.15, [h0 + 2.3, h0 + 2.3, h0 + 2.05, h0 + 2.05]), { tinta: k % 2 ? M.bianco : tinta }));
    }
    const Rb = rett(pt(0, 1.0), s, f, 1.25, 0.03);                                      // balza davanti al tendone
    parti.stoffa.push(segna(prisma(q4(Rb), q4(Rb), h0 + 1.85, h0 + 2.08), { tinta }));
    // Merce sul tavolo (piano a h0 + 0.9).
    const top = h0 + 0.9, merce = una(M.merci);
    const pezzo = (g, i, j, y, d) => { g.translate(...P(...pt(i, j), y)); (d.legno ? parti.legno : parti.stoffa).push(segna(g, d)); };
    if (merce === 'frutta') {
      for (let k = 0; k < 3; k++) {                                                      // tre ceste piene
        const i = -0.7 + 0.7 * k + tra(-0.08, 0.08), col = una(M.frutta);
        pezzo(new THREE.CylinderGeometry(0.26, 0.2, 0.16, 8), i, 0.05, top + 0.08, { legno: true, tinta: [1.5, 1.25, 0.9] });
        const g = new THREE.SphereGeometry(0.24, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.55, 1);
        pezzo(g, i, 0.05, top + 0.15, { tinta: col });
      }
    } else if (merce === 'stoffe') {
      for (let k = 0; k < 4; k++) {                                                      // rotoli coricati
        const g = new THREE.CylinderGeometry(0.11, 0.11, 0.85, 8); g.rotateZ(Math.PI / 2);
        g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(ux * f[0] - uz * f[1], uz * f[0] + ux * f[1])));
        pezzo(g, tra(-0.5, 0.5), -0.3 + k * 0.2, top + 0.11 + (k > 2 ? 0.2 : 0), { tinta: una(M.stoffe) });
      }
    } else if (merce === 'vasi') {
      for (let k = 0; k < 6; k++) {
        const h = tra(0.22, 0.42), g = new THREE.CylinderGeometry(0.08, 0.13, h, 8);
        pezzo(g, -0.85 + k * 0.34, tra(-0.25, 0.25), top + h / 2, { tinta: M.terracotta });
      }
    } else if (merce === 'sacchi') {
      for (let k = 0; k < 4; k++) {
        const g = new THREE.CylinderGeometry(0.17, 0.22, 0.42, 8);
        pezzo(g, -0.75 + k * 0.5, tra(-0.15, 0.15), top + 0.21, { tinta: M.sacco });
        const gg = new THREE.SphereGeometry(0.15, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2); gg.scale(1, 0.5, 1);
        pezzo(gg, -0.75 + k * 0.5, tra(-0.15, 0.15), top + 0.42, { tinta: una(M.legume) });
      }
    } else {                                                                            // pane e formaggi
      for (let k = 0; k < 7; k++) {
        const form = k % 2, g = new THREE.CylinderGeometry(form ? 0.17 : 0.13, form ? 0.17 : 0.15, form ? 0.12 : 0.1, 9);
        pezzo(g, -0.85 + k * 0.28, tra(-0.2, 0.2), top + 0.06, { tinta: form ? M.formaggio : M.pane });
      }
    }
    // Stoffe appese alla balza (solo a volte), casse e sacchi di fianco, sgabello dietro.
    if (merce === 'stoffe' || rnd() < 0.3) {
      for (let k = 0; k < 3; k++) {
        const Rs = rett(pt(-0.8 + k * 0.8, 1.0), s, f, 0.22, 0.015);
        parti.stoffa.push(segna(prisma(q4(Rs), q4(Rs), h0 + 1.15 + rnd() * 0.2, h0 + 1.86), { tinta: una(M.stoffe) }));
      }
    }
    const lato = rnd() < 0.5 ? -1 : 1;
    for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n; k++) {
      const c = pt(lato * (1.55 + 0.1 * k), -0.3 + 0.55 * k), Rc = rett(c, s, f, 0.28, 0.24), hh = k === 2 ? 0.95 : 0.5;
      parti.legno.push(segna(prisma(q4(Rc), q4(Rc), terreno(...c) - 0.05, terreno(...c) + hh * 0.5 + (k === 2 ? 0.45 : 0)), { tinta: [1.25, 1.1, 0.95] }));
    }
    const cs = pt(-lato * 1.5, 0.1), gs = new THREE.CylinderGeometry(0.2, 0.24, 0.55, 8);   // sacco a terra
    gs.translate(...P(...cs, terreno(...cs) + 0.25)); parti.stoffa.push(segna(gs, { tinta: M.sacco }));
    const cg = pt(tra(-0.4, 0.4), -1.05), Rg = rett(cg, s, f, 0.17, 0.17);              // sgabello
    parti.legno.push(prisma(q4(Rg), q4(Rg), terreno(...cg) - 0.05, terreno(...cg) + 0.45));
    scatole.push({ cu: u, cv: v, au: s[0], av: s[1], hl: 1.15, hw: 0.6 });
    const latoC = usaCurati ? -1 : lato;                                               // curato: la cassa sta a −s
    scatole.push({ cu: pt(latoC * 1.6, 0.25)[0], cv: pt(latoC * 1.6, 0.25)[1], au: s[0], av: s[1], hl: 0.35, hw: 0.65, cima: h0 + 0.5 });
    posti.push({ tipo: 'banco', u, v, fu, fv, merce });                                 // merce: per il mercante (main.js)
    if (usaCurati) {
      scarta(segno);
      curati.push({ tipo: 'banco', u, v, y: h0, fu, fv, merce: Math.max(0, MERCI_CURATE.indexOf(merce)), lato, strisce: strisce > 1, tinta });
    }
  }


  /**
   * Colori per vertice dei pezzi uniti: tinta (moltiplica), muschio (verde verso il punto più basso del pezzo, a
   * chiazze: gronde dei tetti), edera (verde dal piede fino a `edera` m, a chiazze).
   */
  function tingi(geo, pezzi) {
    const col = geo.attributes.color, pos = geo.attributes.position;
    if (!col) return;
    const verde = [0.5, 0.62, 0.34];
    let o = 0;
    for (const { n, d } of pezzi) {
      if (d.tinta || d.muschio || d.edera || d.sporco) {
        let y0 = Infinity, y1 = -Infinity;
        for (let i = o; i < o + n; i++) { const y = pos.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
        for (let i = o; i < o + n; i++) {
          let r0 = col.getX(i), g0 = col.getY(i), b0 = col.getZ(i);
          if (d.tinta) { r0 *= d.tinta[0]; g0 *= d.tinta[1]; b0 *= d.tinta[2]; }
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          const macchia = 0.5 + 0.5 * Math.sin(x * 1.7 + z * 2.3 + Math.sin(x * 0.6 - z * 0.9) * 3);
          let m = 0;
          if (d.muschio && y1 - y0 > 0.05) m = Math.max(m, d.muschio * Math.pow(1 - (y - y0) / (y1 - y0), 2) * (0.4 + macchia));
          if (d.edera) m = Math.max(m, 0.75 * Math.max(0, 1 - (y - (y0 + 0.6)) / d.edera) * macchia);
          m = Math.min(0.85, m);
          r0 *= 1 - m + m * verde[0]; g0 *= 1 - m + m * verde[1]; b0 *= 1 - m + m * verde[2];
          if (d.sporco && y1 - y0 > 0.05) {                  // terra e polvere salite dal suolo: bruno verso il basso
            const t = Math.pow(1 - (y - y0) / (y1 - y0), 1.4) * d.sporco * (0.75 + 0.25 * macchia);
            r0 *= 1 - t * 0.35; g0 *= 1 - t * 0.42; b0 *= 1 - t * 0.55;
          }
          col.setXYZ(i, Math.min(1, r0), Math.min(1, g0), Math.min(1, b0));
        }
      }
      o += n;
    }
    col.needsUpdate = true;
  }

  /** Chiude il kit: oggetti da disegnare, collisioni, sagome per la camera, misure. */
  /** Chiude il kit: unisce i volumi, crea dettagli, torce e sagome. Generatore: cede il passo tra un pezzo e l'altro. */
  function* chiudiAPezzi() {
    const object = new THREE.Group();
    object.name = nome;
    const solidi = [];
    for (const [k, lista] of Object.entries(parti)) {
      // Tinte, muschio ed edera dei pezzi (userData), dopo l'unione: i pezzi stanno in fila nella geometria unita.
      const pezzi = lista.map((g) => ({ n: g.index ? g.index.count : g.attributes.position.count, d: { ...g.userData } }));
      const geo = unisci(lista);
      if (!geo) continue;
      tingi(geo, pezzi);
      const m = new THREE.Mesh(geo, mat[k]);
      m.name = `${nome}-${k}`;
      object.add(m);
      yield;
    }
    // Sassi e massi del piede (piede()): ora che tutti gli ostacoli sono noti, niente sassi dentro un altro oggetto
    // (catasta, botte, recinto, casa vicina) e niente massi a meno di BASE.spazio m da un altro ostacolo.
    {
      const dentro = (S, u, v, m) => {
        const du = u - S.cu, dv = v - S.cv, a = du * S.au + dv * S.av, b = -du * S.av + dv * S.au;
        return Math.max(Math.abs(a) - S.hl, Math.abs(b) - S.hw) < m;
      };
      const altri = scatole.slice(), massi = [];
      for (const d of sassiPiede) {
        const r = Math.max(d.sx, d.sz) / 2, propria = (S) => Math.abs(S.cu - d.casa[0]) < 1e-6 && Math.abs(S.cv - d.casa[1]) < 1e-6;
        // Con gli ostacoli bassi (gradino, catasta: hanno `cima`) basta non toccarli; con quelli alti resta un passaggio.
        if (altri.some((S) => !propria(S) && dentro(S, d.u, d.v, !d.masso ? r * 0.5 : S.cima !== undefined ? r + 0.3 : r + BASE.spazio))) continue;
        if (d.masso && massi.some((m) => Math.hypot(m.u - d.u, m.v - d.v) < r + m.r + BASE.spazio)) continue;
        // Quota: la più bassa sotto la pietra, così in pendio non resta sospesa a valle.
        let h = Infinity;
        for (const [x, z] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) h = Math.min(h, terreno(d.u + x, d.v + z));
        d.y = h + d.sy * (d.masso ? 0.2 : 0.18);
        dettagli.push(d);
        if (d.masso) {
          massi.push({ u: d.u, v: d.v, r });
          // Sotto il gradino del cavaliere (0,4 m) un ostacolo con la cima si attraverserebbe, coi piedi dentro la pietra:
          // senza cima si gira attorno; più alto si scavalca con Spazio, come i massi della vegetazione.
          const cima = d.y + d.sy * 0.55, S = { cu: d.u, cv: d.v, au: d.fu, av: d.fv, hl: d.sz * 0.42, hw: d.sx * 0.42 };   // sz lungo f
          if (cima - h > 0.45) S.cima = cima;
          scatole.push(S);
        }
      }
    }
    if (piedi.length) {                                  // fasce di terra al piede degli edifici
      // Contorno: lati a passi di ~0,8 m e angoli arrotondati (quattro raggi); quattro file di punti dal muro verso fuori:
      // 6 cm dentro il muro (niente prato fra terra e zoccolo, anche coi muri fuori squadra), fine dell'ombra di contatto,
      // inizio del bordo, bordo. Larghezza: media della casa ± onde (periodiche sul giro: nessuno scalino dove si chiude),
      // sagrato davanti alla porta, macchie a caso. Colore dei vertici: ombra contro il muro; alpha: 1 fino all'inizio
      // del bordo, poco al bordo (texturaBase). 2 cm sopra il terreno, come i selciati (#248).
      const pos = [], uv = [], col = [], idx = [];
      const CHIARO = [0.62, 1, 1, 1], ALFA = [1, 1, 1, 0.3];   // per fila
      for (const { c, s, f, a, b, w, fasi, sagrato, sigma, macchie } of piedi) {
        const giro = 2 * (2 * a + 2 * b), lung = Math.floor(rnd() * 4);
        const m = [0.8, 1.9, 4.1].map((q) => Math.max(1, Math.round(q * giro / 6.283)) * 6.283 / giro);
        const largo = (t, i, j, nj) => {
          let x = w * (1 + BASE.varia * (0.5 * Math.sin(m[0] * t + fasi[0]) + 0.3 * Math.sin(m[1] * t + fasi[1]) + 0.2 * Math.sin(m[2] * t + fasi[2])));
          if (sagrato && nj > 0) x += sagrato * Math.sqrt(nj) * Math.exp(-(i * i + (j - b) * (j - b)) / (sigma * sigma));
          for (const q of macchie) { let d = Math.abs(t - q.t); d = Math.min(d, giro - d); x += q.amp * Math.exp(-(d * d) / (q.w * q.w)); }
          return x;
        };
        const punti = [];                                  // { i, j, ni, nj, t, ii, jj }: sul muro, verso fuori, giro, punto interno
        const lati = [[[-a, b], [a, b], [0, 1]], [[a, b], [a, -b], [1, 0]], [[a, -b], [-a, -b], [0, -1]], [[-a, -b], [-a, b], [-1, 0]]];
        let t0 = 0;
        lati.forEach(([[i0, j0], [i1, j1], [ni, nj]], k) => {
          const L = Math.hypot(i1 - i0, j1 - j0), n = Math.max(2, Math.ceil(L / 0.8));
          for (let q = 1; q < n; q++) {
            const i = i0 + (i1 - i0) * q / n, j = j0 + (j1 - j0) * q / n;
            punti.push({ i, j, ni, nj, t: t0 + L * q / n, ii: i - ni * 0.06, jj: j - nj * 0.06 });
          }
          t0 += L;
          const [mi, mj] = lati[(k + 1) % 4][2];           // angolo: la direzione gira da questo lato al prossimo
          for (let q = 0; q <= 3; q++) {
            const th = (q / 3) * Math.PI / 2, ci = ni * Math.cos(th) + mi * Math.sin(th), cj = nj * Math.cos(th) + mj * Math.sin(th);
            punti.push({ i: i1, j: j1, ni: ci, nj: cj, t: t0, ii: i1 - (ni + mi) * 0.06, jj: j1 - (nj + mj) * 0.06 });
          }
        });
        // u: metri lungo il giro misurati a metà fascia (agli angoli e davanti alla porta la fascia si apre a ventaglio),
        // riportati a un numero intero di ripetizioni; v: metri dal muro.
        let tu = 0, prima = null;
        for (const p of punti) {
          p.W = largo(p.t, p.i, p.j, p.nj);
          const mi = p.i + p.ni * p.W / 2, mj = p.j + p.nj * p.W / 2;
          if (prima) tu += Math.hypot(mi - prima[0], mj - prima[1]);
          p.tu = tu; prima = [mi, mj];
        }
        const p0 = punti[0], fine = tu + Math.hypot(p0.i + p0.ni * p0.W / 2 - prima[0], p0.j + p0.nj * p0.W / 2 - prima[1]);
        punti.push({ ...p0, tu: fine });                   // il primo punto ripetuto in fondo: chiude con u intero
        const scala = Math.max(1, Math.round(fine / 2.5)) / fine;
        const base0 = pos.length / 3, N = punti.length;
        for (const p of punti) {
          const W = p.W, file = [-0.06, Math.min(0.25, W * 0.3), Math.max(0.35, W - 0.45), W];
          for (let r = 0; r < 4; r++) {
            const ii = r ? p.i + p.ni * file[r] : p.ii, jj = r ? p.j + p.nj * file[r] : p.jj;
            const u = c[0] + s[0] * ii + f[0] * jj, v = c[1] + s[1] * ii + f[1] * jj;
            pos.push(X(u, v), terreno(u, v) + 0.02, Z(u, v));
            uv.push(lung + p.tu * scala, file[r] / 2.5);
            col.push(CHIARO[r], CHIARO[r], CHIARO[r], ALFA[r]);
          }
        }
        for (let k = 0; k < N - 1; k++) {
          const A = base0 + 4 * k, B = A + 4;
          for (let r = 0; r < 3; r++) idx.push(A + r, B + r, A + r + 1, A + r + 1, B + r, B + r + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const nrm = geo.attributes.normal;                   // le normali in su (il verso dei lati dipende dagli assi)
      let giu = 0;
      for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) giu++;
      if (giu > nrm.count / 2) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
      const mb = new THREE.MeshLambertMaterial({ map: texturaBase(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
      mb.polygonOffset = true; mb.polygonOffsetFactor = -3; mb.polygonOffsetUnits = -3;
      const m = new THREE.Mesh(geo, mb);
      m.name = `${nome}-piede`;
      object.add(m);
    }
    yield;
    {
      const geo = unisci(sagome);                         // invisibile: solo per il raycast della camera
      if (geo) {
        const m = new THREE.Mesh(geo, mat.finestra);
        m.visible = false;
        m.name = `${nome}-sagome`;
        object.add(m);
        solidi.push(m);
      }
    }
    // Dettagli a istanze, per zone, spenti da lontano.
    const geoD = {
      finestra: (() => { const g = new THREE.BoxGeometry(0.62, 0.85, 0.14); return g; })(),
      porta: (() => { const g = new THREE.BoxGeometry(1.2, 2.2, 0.16); g.translate(0, 1.1, 0); return g; })(),
      comignolo: (() => { const g = new THREE.BoxGeometry(0.6, 1.4, 0.6); g.translate(0, 0.7, 0); return rifinisci(g, false); })(),
      trave: new THREE.BoxGeometry(1, 1, 1),
      imposta: new THREE.BoxGeometry(0.42, 0.95, 0.05),
      cantonale: rifinisci(new THREE.BoxGeometry(1, 1, 1), false),
      sasso: rifinisci(new THREE.IcosahedronGeometry(0.5, 0).toNonIndexed(), false),
      masso: geoMasso(),
    };
    const matD = { finestra: mat.finestra, porta: mat.legnoIstanze, comignolo: mat.pietra, cantonale: mat.pietra,
      trave: mat.legnoIstanze, imposta: mat.legnoIstanze, sasso: mat.pietra, masso: mat.pietra };
    // Zone: al più 2 × 2 qualunque sia la grandezza (le chiamate restano ≤ 4 × tipi di dettaglio), di lato almeno
    // DETTAGLIO.zona m. Con zone = 1 (luoghi piccoli) una zona sola: le chiamate scendono a 1 × tipi di dettaglio.
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const d of dettagli) { u0 = Math.min(u0, d.u); u1 = Math.max(u1, d.u); v0 = Math.min(v0, d.v); v1 = Math.max(v1, d.v); }
    const lato = quanteZone <= 1 ? Infinity : Math.max(DETTAGLIO.zona, (u1 - u0) / 2 + 0.01, (v1 - v0) / 2 + 0.01);
    const zone = new Map();
    for (const d of dettagli) {
      const k = `${Math.floor((d.u - u0) / lato)},${Math.floor((d.v - v0) / lato)}`;
      if (!zone.has(k)) zone.set(k, []);
      zone.get(k).push(d);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qr = new THREE.Quaternion(), yAx = new THREE.Vector3(0, 1, 0), zAx = new THREE.Vector3(0, 0, 1), xAx = new THREE.Vector3(1, 0, 0), sc = new THREE.Vector3(), p3 = new THREE.Vector3();
    let istanze = 0;
    for (const lista of zone.values()) {
      let cu = 0, cv = 0, cy = 0;
      for (const d of lista) { cu += d.u / lista.length; cv += d.v / lista.length; cy += d.y / lista.length; }
      const lod = new THREE.LOD();
      lod.position.set(X(cu, cv), cy, Z(cu, cv));
      const g = new THREE.Group();
      for (const tipo of Object.keys(geoD)) {
        const L = lista.filter((d) => d.tipo === tipo);
        if (!L.length) continue;
        const im = new THREE.InstancedMesh(geoD[tipo], matD[tipo], L.length);
        if (tipo === 'finestra') {                        // soglia di accensione per finestra (le celle mai)
          const cc = new THREE.Color();
          L.forEach((d, i) => im.setColorAt(i, cc.setRGB(d.sy > 1.5 ? 1 : rnd() * 0.999, rnd(), rnd())));   // soglia, tono, tremolio
          im.instanceColor.needsUpdate = true;
        }
        L.forEach((d, i) => {
          const nx = ux * d.fu - uz * d.fv, nz = uz * d.fu + ux * d.fv;
          q.setFromAxisAngle(yAx, Math.atan2(nx, nz));
          if (d.rot) q.multiply(qr.setFromAxisAngle(zAx, d.rot));          // travi oblique del graticcio
          if (d.pend) q.multiply(qr.setFromAxisAngle(xAx, d.pend));         // travetti inclinati come la falda
          sc.set(d.sx ?? 1, d.sy ?? 1, d.sz ?? 1);
          im.setMatrixAt(i, m4.compose(p3.set(X(d.u, d.v) - lod.position.x, d.y - cy, Z(d.u, d.v) - lod.position.z), q, sc));
        });
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.name = `${nome}-${tipo}`;
        g.add(im);
        istanze += L.length;
      }
      lod.addLevel(g, 0);
      if (Number.isFinite(lontano)) lod.addLevel(new THREE.Object3D(), lontano);   // `lontano` Infinity: sempre accesi
      object.add(lod);
      yield;
    }
    // Pozzi, bancarelle e fienili curati: a istanze, curato da vicino e leggero da lontano (istanzeCurate).
    let curatiKit = null;
    if (curati.length) {
      curatiKit = istanzeCurate(curati.map((c) => {
        const nx = ux * c.fu - uz * c.fv, nz = uz * c.fu + ux * c.fv;
        return { ...c, x: X(c.u, c.v), z: Z(c.u, c.v), ry: Math.atan2(nx, nz) };
      }), nome);
      object.add(curatiKit.object);
      yield;
    }
    // Fumo dei comignoli (DETTAGLI_CASA.fumo): sbuffi che salgono e si allargano, una chiamata per il kit (punti).
    let fumo = null, faseFumo = null;
    const SBUFFI = 5;
    if (fumi.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fumi.length * SBUFFI * 3), 3));
      fumo = new THREE.Points(g, new THREE.PointsMaterial({ color: '#aaa59d', size: 2.1, sizeAttenuation: true, map: texturaFumo(),
        transparent: true, opacity: 0.34, depthWrite: false }));
      fumo.name = `${nome}-fumo`;
      faseFumo = Float32Array.from({ length: fumi.length * SBUFFI }, (_, i) => (i % SBUFFI) / SBUFFI + rnd() * 0.15);
      for (const q of fumi) { q.x = X(q.u, q.v); q.z = Z(q.u, q.v); }
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const q of fumi) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 + 3, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0, y1 - y0 + 6) / 2 + 4);
      object.add(fumo);
    }
    // Fiamme (coni a istanze) e aloni (punti) delle torce: due oggetti per tutto il kit.
    let fiamme = null, aloni = null, chiarore = null;
    if (torce.length) {
      const geoF = new THREE.ConeGeometry(0.1, 0.38, 6);
      fiamme = new THREE.InstancedMesh(geoF, new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffcf70', fog: false }), torce.length);
      fiamme.name = `${nome}-fiamme`;
      const pos = [];
      torce.forEach((t, i) => {
        fiamme.setMatrixAt(i, m4.compose(p3.set(X(t.u, t.v), t.y, Z(t.u, t.v)), q.identity(), sc.set(1, 1, 1)));
        pos.push(X(t.u, t.v), t.y, Z(t.u, t.v));
      });
      fiamme.instanceMatrix.needsUpdate = true;
      fiamme.computeBoundingSphere();
      const ga = new THREE.BufferGeometry();
      ga.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      aloni = new THREE.Points(ga, new THREE.PointsMaterial({ toneMapped: false, map: texturaAlone(), size: LUCI.torcia.alone, sizeAttenuation: true,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      aloni.name = `${nome}-aloni`;
      fiamme.visible = aloni.visible = false;
      object.add(fiamme, aloni);
      // Chiarore: un riquadro additivo sul muro attorno a ogni torcia e uno a terra davanti, una chiamata per il kit.
      const CH = LUCI.chiarore, cp = [], cuv = [];
      const quad = (a, b, c, d, u0 = 0, u1 = 1) => { cp.push(...a, ...b, ...c, ...a, ...c, ...d); cuv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1); };
      for (const t of torce) {
        const s2 = [-t.fv, t.fu], w = CH.largo / 2, y0 = t.y - 0.75 - CH.sotto, y1 = t.y - 0.75 + CH.sopra;
        const pt = (i, j, y) => [X(t.mu + s2[0] * i + t.fu * j, t.mv + s2[1] * i + t.fv * j), y, Z(t.mu + s2[0] * i + t.fu * j, t.mv + s2[1] * i + t.fv * j)];
        const w0 = Math.max(-w, t.lim?.[0] ?? -w), w1 = Math.min(w, t.lim?.[1] ?? w);   // dentro la facciata
        if (w1 - w0 > 0.5) quad(pt(w0, 0.07, y0), pt(w1, 0.07, y0), pt(w1, 0.07, y1), pt(w0, 0.07, y1), (w0 + w) / (2 * w), (w1 + w) / (2 * w));
        const gy = (i, j) => terreno(t.mu + s2[0] * i + t.fu * j, t.mv + s2[1] * i + t.fv * j) + 0.06;
        const T = CH.terra;
        quad(pt(-w, 0.1, gy(-w, 0.1)), pt(w, 0.1, gy(w, 0.1)), pt(w, T, gy(w, T)), pt(-w, T, gy(-w, T)));
      }
      const gc = new THREE.BufferGeometry();
      gc.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
      gc.setAttribute('uv', new THREE.Float32BufferAttribute(cuv, 2));
      gc.computeBoundingSphere();
      chiarore = new THREE.Mesh(gc, new THREE.MeshBasicMaterial({ toneMapped: false, map: texturaAlone(), color: CH.colore, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      chiarore.name = `${nome}-chiarore`;
      chiarore.visible = false;
      object.add(chiarore);
    }
    for (const sg of sorgenti) { sg.x = X(sg.u, sg.v); sg.z = Z(sg.u, sg.v); }
    /** Luci della notte: buio 0–1, quota di finestre accese (quotaFinestre), t in s per il tremolio. */
    function aggiornaLuci(t, buio, quota = 0.3) {
      curatiKit?.aggiorna(VISTA_CURATI.x, VISTA_CURATI.z);   // curato entro CURATI.vicino m dal cavaliere
      if (fumo) {
        const p = fumo.geometry.attributes.position;
        for (let k = 0; k < fumi.length; k++) {
          const q = fumi[k];
          for (let i = 0; i < SBUFFI; i++) {
            const n = k * SBUFFI + i, e = (faseFumo[n] + t * 0.07) % 1;
            p.setXYZ(n, q.x + Math.sin(t * 0.5 + n) * 0.3 * e + 1.2 * e * e, q.y + e * 5, q.z + Math.cos(t * 0.4 + n * 1.7) * 0.3 * e + 0.5 * e * e);
          }
        }
        p.needsUpdate = true;
      }
      const f = Math.min(1, Math.max(0, (buio - 0.15) / 0.5));
      uLuci.uAccese.value = f;
      uLuci.uQuota.value = quota;
      uLuci.uTempo.value = t % 1000;
      if (abitato) for (const k of ['pietra', 'intonaco']) mat[k].emissive.copy(emissivaGiorno[k]).multiplyScalar(1 + (LUCI.muriNotte - 1) * f);
      if (!fiamme) return;
      const accese = f > 0;
      fiamme.visible = aloni.visible = chiarore.visible = accese;
      if (!accese) return;
      chiarore.material.opacity = f * LUCI.chiarore.forza;
      torce.forEach((tc, i) => {
        const k = 0.85 + 0.12 * Math.sin(t * 13.1 + i * 2.1) + 0.06 * Math.sin(t * 23.7 + i);
        fiamme.setMatrixAt(i, m4.compose(p3.set(X(tc.u, tc.v), tc.y, Z(tc.u, tc.v)), q.identity(), sc.set(1, k, 1)));
      });
      fiamme.instanceMatrix.needsUpdate = true;
      aloni.material.opacity = f;
      aloni.material.size = LUCI.torcia.alone * (0.92 + 0.08 * Math.sin(t * 11.3));
    }
    object.updateMatrixWorld(true);
    let triangoli = 0, chiamate = 0;
    object.traverse((m) => {
      if (!m.isMesh || !m.visible) return;
      chiamate++;
      triangoli += (m.isInstancedMesh ? m.count : 1) * (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    });
    // Posti del mercato nel blocco (abitanti3d.js): banchi e logge, con la normale (verso i compratori o la piazza).
    for (const p of posti) {
      Object.assign(p, { x: X(p.u, p.v), z: Z(p.u, p.v), nx: ux * p.fu - uz * p.fv, nz: uz * p.fu + ux * p.fv, sx: ux * -p.fv - uz * p.fu, sz: uz * -p.fv + ux * p.fu });
      if (p.notaio) { const [nu, nv] = p.notaio; p.notaio = { x: X(nu, nv), z: Z(nu, nv) }; }
    }
    // Porte degli edifici nominati anche nel blocco (x, z) con la normale verso fuori (nx, nz): per «Entra» (M7, passo 6).
    for (const e of edifici) {
      const p = e.porta;
      Object.assign(p, { x: X(p.u, p.v), z: Z(p.u, p.v), nx: ux * p.fu - uz * p.fv, nz: uz * p.fu + ux * p.fv });
      if (p.tondo) Object.assign(p, { cx: X(p.tondo.u, p.tondo.v), cz: Z(p.tondo.u, p.tondo.v), raggio: p.tondo.r });
    }
    // Diagnostica (prove): porte la cui soglia sta più di 40 cm sopra il terreno davanti, e il distacco massimo.
    let porteAlte = 0, distaccoMax = 0, porteAlteV = 0, distaccoMaxV = 0;
    for (const d of dettagli) {
      if (d.tipo !== 'porta' || d.alta) continue;   // la porta del fienile sta in alto apposta
      const q = terreno(d.u + d.fu * 0.5, d.v + d.fv * 0.5), dist = d.y - q;
      if (dist > 0.4) porteAlte++;
      if (dist > distaccoMax) distaccoMax = dist;
      if (d.yV) { const dv = d.yV - q; if (dv > 0.4) porteAlteV++; if (dv > distaccoMaxV) distaccoMaxV = dv; }
    }
    return { object, solidi, scatole, rampe, edifici, posti, sorgenti, aggiornaLuci, misure: { piante, case: case_, edifici: edifici.length, istanze, zone: zone.size, chiamate, triangoli, porteAlte, lanterneAlte, lanterneSenzaGronda, distacco: +distaccoMax.toFixed(2), porteAlteV, distaccoV: +distaccoMaxV.toFixed(2), fianchiMura } };
  }

  const chiudi = () => completaPezzi(chiudiAPezzi());
  // Per chi costruisce cose proprie col kit (passi3d.js): una geometria in un materiale del kit (coordinate del blocco)
  // con i segni di tingi(), un ostacolo, un dettaglio a istanze (sasso, masso, finestra…), una sagoma per la camera.
  const aggiungi = (materiale, geo, segni = {}) => { parti[materiale].push(segna(geo, segni)); return geo; };
  const ostacolo = (S) => scatole.push(S);
  const dettaglio = (d) => dettagli.push(d);
  const sagoma = (geo) => sagome.push(geo);
  /** Lotto già deciso da chi posa (villaggi): gli annessi delle altre case (tettoie, sporti) non ci entrano. */
  const prenota = (L) => piante.push({ id: 'lotto', cosa: 'lotto', c: L.c, s: L.s, f: L.f, a: L.a, b: L.b });
  /** Il punto (con raggio r) cade su un lotto prenotato o nei 2,5 m davanti alla sua facciata? */
  const suLotto = (u, v, r) => piante.some((P) => {
    if (P.cosa !== 'lotto') return false;
    const du = u - P.c[0], dv = v - P.c[1], df = du * P.f[0] + dv * P.f[1];
    return Math.abs(du * P.s[0] + dv * P.s[1]) < P.a + r && df > -P.b - r && df < P.b + 2.5 + r;
  });
  return { piante, rampe, riserva, prenota, recintoCortile, casa, edificio, pozzo, banco, loggia, corpo, giardino, orto, chiudi, chiudiAPezzi, rnd, rett, pagliaio, catasta, botte, torcia,
    croce, vela, panca, tettoia, aggiungi, ostacolo, dettaglio, sagoma, P, q4, abbeveratoio, incudine, forno };
}

// ─── Lotti ────────────────────────────────────────────────────────────────

/** true se due rettangoli orientati ({ c, s, f, a, b }) si sovrappongono (assi separatori), con margine. */
export function siToccano(A, B, margine = 0) {
  const assi = [A.s, A.f, B.s, B.f];
  const d = [B.c[0] - A.c[0], B.c[1] - A.c[1]];
  for (const ax of assi) {
    const proA = A.a * Math.abs(A.s[0] * ax[0] + A.s[1] * ax[1]) + A.b * Math.abs(A.f[0] * ax[0] + A.f[1] * ax[1]);
    const proB = B.a * Math.abs(B.s[0] * ax[0] + B.s[1] * ax[1]) + B.b * Math.abs(B.f[0] * ax[0] + B.f[1] * ax[1]);
    if (Math.abs(d[0] * ax[0] + d[1] * ax[1]) > proA + proB + margine) return false;
  }
  return true;
}

/**
 * Case di campagna (siti da js/mondo/vegetazione.js, caseCampagna / posizionaVegetazione().case, coordinate del mondo)
 * nel blocco centrato in (cx, cz). Interfaccia come rocca e borgo per le collisioni e la camera.
 * Dettagli (porte, finestre, comignoli) in una zona sola e sempre accesi: le case sono sparse su tutto il blocco, e il
 * LOD della zona sta nel baricentro di tutte; oltre 160 m da lì si spegnevano anche le porte della casa accanto al
 * cavaliere (segnalato dall'utente: «manca completamente la porta d'ingresso»).
 */
export function creaCaseCampagna(suolo, siti, cx, cz, seme = 7, clima = 'temperato') {
  const kit = creaKit({ X: (u) => u, Z: (u, v) => v, terreno: (u, v) => suolo.getHeight(u, v), seme, nome: 'campagna', contesto: 'campagna', zone: 1, lontano: Infinity, clima });
  for (const k of siti) {
    const fu = Math.cos(k.verso), fv = Math.sin(k.verso);
    kit.casa({ u: k.x - cx, v: k.z - cz, fu, fv, tipo: kit.rnd() < 0.75 ? 'rurale' : 'bassa' });
    // Case lungo le strade (CASE_CAMPAGNA.lungoStrade): una su due ha l'orto con lo steccato dietro, verso i campi.
    if (k.orto) kit.orto([k.x - cx - fu * 11, k.z - cz - fv * 11], [fu, fv], 7, 5);
  }
  const r = kit.chiudi();
  const spingiOggetti = r.scatole;
  // Collisioni: le stesse scatole orientate di rocca e borgo, con una griglia di 32 m per cercare solo le vicine.
  const griglia = new Map(), G = 32;
  spingiOggetti.forEach((s, i) => {
    const e = Math.max(s.hl, s.hw) + 1;
    for (let a = Math.floor((s.cu - e) / G); a <= Math.floor((s.cu + e) / G); a++) {
      for (let b = Math.floor((s.cv - e) / G); b <= Math.floor((s.cv + e) / G); b++) {
        const k = a * 100003 + b;
        if (!griglia.has(k)) griglia.set(k, []);
        griglia.get(k).push(i);
      }
    }
  });
  function spingiFuori(x, z, raggio, yPiedi = -Infinity, superabile = 0) {
    const L = griglia.get(Math.floor(x / G) * 100003 + Math.floor(z / G));
    if (!L) return null;
    let u = x, v = z;
    for (let it = 0; it < 4; it++) {
      let mosso = false;
      for (const i of L) {
        const s = spingiOggetti[i], du = u - s.cu, dv = v - s.cv;
        if (s.cima !== undefined && s.cima <= yPiedi + superabile) continue;   // basso: si supera
        const a = du * s.au + dv * s.av, b = -du * s.av + dv * s.au;
        const qa = clamp(a, -s.hl, s.hl), qb = clamp(b, -s.hw, s.hw), ea = a - qa, eb = b - qb, d2 = ea * ea + eb * eb;
        if (d2 >= raggio * raggio) continue;
        let na = a, nb = b;
        if (d2 > 1e-10) { const d = Math.sqrt(d2); na = qa + ea / d * raggio; nb = qb + eb / d * raggio; } else {
          const vie = [a + s.hl, s.hl - a, b + s.hw, s.hw - b], m = vie.indexOf(Math.min(...vie));
          if (m === 0) na = -s.hl - raggio; else if (m === 1) na = s.hl + raggio; else if (m === 2) nb = -s.hw - raggio; else nb = s.hw + raggio;
        }
        u = s.cu + na * s.au - nb * s.av; v = s.cv + na * s.av + nb * s.au;
        mosso = true;
      }
      if (!mosso) break;
    }
    return { x: u, z: v };
  }
  return { tipo: 'campagna', object: r.object, solidi: r.solidi, spingiFuori, quotaSuolo: () => null, dentro: () => false,
    aggiornaLuci: r.aggiornaLuci, sorgenti: r.sorgenti, misure: r.misure, edifici: r.edifici };
}

// ─── Fuoco del campo (viaggio di notte, docs/GDD.md §2) ──────────────────────────────────────────────────────
// Cerchio di pietre, legna a capanna, fiamme che tremolano e un filo di fumo: quattro chiamate di disegno (pietre,
// legna, fiamme, fumo); spento resta la cenere (pietre, legna bruciata, cenere: tre). La luce non è qui: il fuoco è una
// delle luci vicine (main.js, luciVicine). Origine al centro, sul terreno.
export const FUOCO_CAMPO = { colore: '#ff8a3a', intensita: 26, distanza: 16, fumo: 7 };

/** Unisce geometrie (posizioni e normali, senza indici) in una sola. */
function uniscePezzi(parti) {
  const g = parti.map((p) => (p.index ? p.toNonIndexed() : p));
  const n = g.reduce((s, x) => s + x.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const x of g) {
    if (!x.attributes.normal) x.computeVertexNormals();
    pos.set(x.attributes.position.array, o * 3); nor.set(x.attributes.normal.array, o * 3);
    o += x.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

export function creaFuocoCampo(seme = 1) {
  const object = new THREE.Group();
  object.name = 'fuoco-campo';
  let s = seme >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  // Pietre: nove sassi irregolari in cerchio.
  const sassi = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.3, r = 0.52 + rnd() * 0.06;
    const g = new THREE.DodecahedronGeometry(0.11 + rnd() * 0.05, 0);
    g.scale(1.2, 0.7, 1);
    g.rotateY(rnd() * Math.PI);
    g.translate(Math.cos(a) * r, 0.05, Math.sin(a) * r);
    sassi.push(g);
  }
  const pietre = new THREE.Mesh(uniscePezzi(sassi), new THREE.MeshLambertMaterial({ color: '#77736c' }));
  // Legna a capanna (cinque ciocchi inclinati) e due a terra.
  const ciocchi = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd() * 0.4;
    const g = new THREE.CylinderGeometry(0.035, 0.045, 0.62, 5);
    g.translate(0, 0.31, 0);
    g.rotateX(0.55); g.rotateY(a);
    g.translate(-Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22);
    ciocchi.push(g);
  }
  for (const a of [0.4, 2.2]) {
    const g = new THREE.CylinderGeometry(0.05, 0.05, 0.7, 5);
    g.rotateZ(Math.PI / 2); g.rotateY(a); g.translate(0, 0.05, 0);
    ciocchi.push(g);
  }
  const matLegna = new THREE.MeshLambertMaterial({ color: '#5b3c22' });
  const legna = new THREE.Mesh(uniscePezzi(ciocchi), matLegna);
  // Fiamme: tre coni additivi (una chiamata), che tremolano in aggiorna().
  const lingue = [[0, 0, 0.17, 0.62], [0.09, 0.04, 0.11, 0.42], [-0.08, -0.05, 0.12, 0.46]].map(([x, z, r, h]) => {
    const g = new THREE.ConeGeometry(r, h, 7, 1, true);
    g.translate(x, h / 2 + 0.04, z);
    return g;
  });
  const fiamme = new THREE.Mesh(uniscePezzi(lingue), new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffa24a', transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }));
  fiamme.name = 'fiamme-fuoco';
  // Fumo: pochi sbuffi grigi che salgono (punti, una chiamata).
  const N = FUOCO_CAMPO.fumo, fase = Float32Array.from({ length: N }, (_, i) => i / N);
  const gf = new THREE.BufferGeometry();
  gf.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const fumo = new THREE.Points(gf, new THREE.PointsMaterial({ color: '#8c8780', size: 0.9, sizeAttenuation: true, map: texturaFumo(),
    transparent: true, opacity: 0.32, depthWrite: false }));
  fumo.frustumCulled = false;
  fumo.name = 'fumo-fuoco';
  // Cenere: un disco grigio scuro, visibile da spento.
  const gc = new THREE.CircleGeometry(0.42, 12);
  gc.rotateX(-Math.PI / 2); gc.translate(0, 0.02, 0);
  const cenere = new THREE.Mesh(gc, new THREE.MeshLambertMaterial({ color: '#3a3632' }));
  cenere.visible = false;
  object.add(pietre, legna, fiamme, fumo, cenere);
  let acceso = true;
  return {
    object,
    get acceso() { return acceso; },
    /** Fiamme e fumo (t in secondi); da spento niente. */
    aggiorna(t) {
      if (!acceso) return;
      fiamme.scale.set(1 + 0.1 * Math.sin(t * 9.1), 0.85 + 0.2 * Math.sin(t * 6.3) + 0.08 * Math.sin(t * 17.9), 1 + 0.1 * Math.sin(t * 7.7 + 1));
      fiamme.rotation.y = t * 1.3;
      const p = gf.attributes.position;
      for (let i = 0; i < N; i++) {
        const f = (fase[i] + t * 0.12) % 1;
        p.setXYZ(i, Math.sin(t * 0.7 + i * 2.1) * 0.25 * f + 0.4 * f * f, 0.7 + f * 4.5, Math.cos(t * 0.5 + i * 1.3) * 0.2 * f);
      }
      p.needsUpdate = true;
      fumo.material.opacity = 0.32;
    },
    /** Spegne il fuoco: restano pietre, legna bruciata e cenere. */
    spegni() {
      acceso = false;
      fiamme.visible = fumo.visible = false;
      cenere.visible = true;
      matLegna.color.set('#231c17');
      legna.scale.set(1, 0.45, 1);
    },
    libera() { object.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); },
  };
}

let _fumo = null;
/** Sbuffo di fumo: un cerchio morbido grigio. */
function texturaFumo() {
  if (_fumo) return _fumo;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  _fumo = new THREE.CanvasTexture(c);
  return _fumo;
}

// ─── Piede delle mura: raccordo fra mura e terreno (rocche, borghi, monasteri) ───
// Richiesta dell'utente: lo stacco fra muro pulito e prato era netto e innaturale. Tre cose, secondo l'ambiente del
// luogo (ambienteDelLuogo, js/mondo/siti.js):
//   - la pietra si sporca nel primo metro e mezzo, a chiazze (materialeMuro con `piede`: nello shader, niente geometria);
//   - una fascia di terra smossa ed erba più scura larga `largo` m a bordo irregolare (lo stesso principio della terra
//     al piede delle case, texturaBase), che gira attorno alle torri e lungo i fianchi delle rampe;
//   - sulla fascia ciuffi d'erba alta, ortiche, felci e sassi caduti, in una sola geometria (una chiamata).
// muschio/forza: tinta e quantità del muschio sulla pietra; tinta: colore della fascia [vicino al muro, al bordo]
// (terra smossa → erba scura); piante: per m di muro; specie: proporzioni; erba, ortica: [scuro, chiaro].
export const PIEDE_MURA = {
  largo: [1, 3], varia: 0.4, alto: 1.5, passo: 0.8, coda: 1.2,
  ambienti: {
    prato: { muschio: '#4f6e2c', forza: 0.75, tinta: [[1, 0.96, 0.9], [0.72, 0.9, 0.52]], piante: 0.8,
      specie: { erba: 0.55, ortica: 0.3, felce: 0.15 }, sassi: 0.25, erba: ['#43602a', '#a3ae58'], ortica: ['#2d4c1c', '#62873a'] },
    bosco: { muschio: '#3b6024', forza: 1, tinta: [[0.9, 0.88, 0.82], [0.64, 0.82, 0.48]], piante: 1.05,
      specie: { erba: 0.3, ortica: 0.2, felce: 0.5 }, sassi: 0.25, erba: ['#3b5a26', '#8ea24f'], ortica: ['#294619', '#557d33'] },
    monte: { muschio: '#6c6853', forza: 0.6, tinta: [[1, 0.98, 0.95], [0.86, 0.9, 0.74]], piante: 0.5,
      specie: { erba: 0.85, felce: 0.15 }, sassi: 0.75, erba: ['#5a6238', '#a9a46b'], ortica: ['#3e5226', '#6a8040'] },
    freddo: { muschio: '#5a644a', forza: 0.5, tinta: [[0.98, 0.98, 0.96], [0.82, 0.88, 0.74]], piante: 0.5,
      specie: { erba: 0.85, felce: 0.15 }, sassi: 0.5, erba: ['#59613f', '#a5a684'], ortica: ['#3e5226', '#6a8040'] },
    secco: { muschio: '#8e7e5a', forza: 0.12, tinta: [[1.1, 1.04, 0.94], [1.1, 1.05, 0.88]], piante: 0.3,
      specie: { erba: 1 }, sassi: 0.7, erba: ['#7b6f40', '#cdbb7e'], ortica: ['#5a5a30', '#8a8450'] },
  },
};
/** Opzione `piede` di materialeMuro per l'ambiente: tinta e quantità del muschio, altezza della base sporca. */
export function piedeDelMuro(ambiente) {
  const A = PIEDE_MURA.ambienti[ambiente] ?? PIEDE_MURA.ambienti.prato;
  return { muschio: A.muschio, forza: A.forza, alto: PIEDE_MURA.alto };
}

/** Ortica: 3–5 steli dritti con foglie a punta in coppie incrociate. Colori grigi (la tinta è per pianta). */
function ortica(rnd, steli = 4) {
  const pos = [], col = [];
  const sfuma = (t) => { const k = 0.58 + 0.5 * t; col.push(k, k, k * 0.95); };
  for (let s = 0; s < steli; s++) {
    const a = rnd() * 6.283, d = rnd() * 0.13, h = 0.45 + rnd() * 0.45, pende = 0.04 + rnd() * 0.1;
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d, tx = bx + Math.cos(a) * pende, tz = bz + Math.sin(a) * pende;
    const w = 0.014, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, tx + px, h, tz + pz, bx - px, 0, bz - pz, tx + px, h, tz + pz, tx - px, h, tz - pz);
    for (const t of [0, 0, 1, 0, 1, 1]) sfuma(t * 0.5);
    const coppie = 3 + Math.floor(rnd() * 2);
    for (let j = 0; j < coppie; j++) {
      const t = 0.3 + 0.68 * j / coppie, cx = bx + (tx - bx) * t, cy = h * t, cz = bz + (tz - bz) * t;
      const L = 0.15 * (1.15 - t * 0.6), W2 = L * 0.38, giro = a + j * Math.PI / 2 + rnd() * 0.3;
      for (const sg of [-1, 1]) {
        const dx = Math.cos(giro) * sg, dz = Math.sin(giro) * sg, ox = -dz * W2, oz = dx * W2;
        const p0 = [cx, cy, cz], p1 = [cx + dx * L * 0.45 + ox, cy + 0.025, cz + dz * L * 0.45 + oz];
        const p2 = [cx + dx * L, cy - 0.04, cz + dz * L], p3 = [cx + dx * L * 0.45 - ox, cy + 0.025, cz + dz * L * 0.45 - oz];
        pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
        for (let k = 0; k < 6; k++) sfuma(0.35 + 0.6 * t);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const nf = geo.attributes.normal;                  // prendono la luce come il prato
  for (let i = 0; i < nf.count; i++) nf.setXYZ(i, nf.getX(i) * 0.4, 1, nf.getZ(i) * 0.4);
  geo.normalizeNormals();
  return geo;
}

let _modelliPiede = null, _matPiedeMura = null, _matPiante = null;
/** Modelli delle piante e dei sassi del piede (fatti una volta, non indicizzati: posizione, normale, colore). */
function modelliPiede() {
  if (_modelliPiede) return _modelliPiede;
  const rnd = rndDa(5151);
  const piatta = (g) => (g.index ? g.toNonIndexed() : g);
  const erba = [0, 1, 2].map((k) => { const g = piatta(ciuffoErba(rnd, 9 + k)); g.scale(1.2, 2.2 + 0.5 * k, 1.2); return g; });
  const orticaM = [0, 1].map(() => piatta(ortica(rnd, 3 + Math.floor(rnd() * 3))));
  const felceM = [0, 1].map(() => { const g = piatta(felce(rnd, 5 + Math.floor(rnd() * 2))); g.scale(0.8, 0.8, 0.8); return g; });
  const sasso = [0, 1, 2].map(() => { const g = piatta(rocciaSpigolosa(1, rnd, { dettaglio: 0, tagli: 5, sy: 0.6 })); if (!g.attributes.normal) g.computeVertexNormals(); return g; });
  _modelliPiede = { erba, ortica: orticaM, felce: felceM, sasso };
  return _modelliPiede;
}

/**
 * Fascia di terra e piante al piede delle mura. Coordinate locali (u, v) come nei moduli delle mura.
 * linee: [{ punti: [[u, v]…], chiusa, lato (±1: la normale verso fuori è (e.v·lato, −e.u·lato)) o normali (per lato),
 *   fuori: m dal filo del muro al terreno libero (scarpa), per lato o uno solo, largo: [min, max] (facoltativo) }].
 * dischi: [{ u, v, r }] torri: la fascia parte da dove il disco finisce. escludi(u, v): true dove la fascia non va
 * (dentro il borgo, sulle rampe, davanti alle porte): lì la fascia si interrompe e si assottiglia ai capi.
 * quota(x, z): terreno nelle coordinate del blocco. Restituisce { object, triangoli, chiamate }.
 */
export function creaPiedeMura({ linee, dischi = [], escludi = null, quota, X, Z, ambiente = 'prato', seme = 1, pietra = '#aa9d87', nome = 'piede-mura' }) {
  const A = PIEDE_MURA.ambienti[ambiente] ?? PIEDE_MURA.ambienti.prato, M = PIEDE_MURA;
  const rnd = rndDa((seme >>> 0) || 1);
  const terreno = (u, v) => quota(X(u, v), Z(u, v));
  const corse = [];
  for (const L of linee) {
    const P = L.punti, n = P.length, chiusa = !!L.chiusa, nLati = chiusa ? n : n - 1;
    const lati = [];
    for (let i = 0; i < nLati; i++) {
      const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1e-3) continue;
      const e = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const nn = L.normali ? L.normali[i] : [e[1] * L.lato, -e[0] * L.lato];
      lati.push({ a, b, l, e, n: nn, fuori: Array.isArray(L.fuori) ? L.fuori[i] : (L.fuori ?? 0) });
    }
    if (!lati.length) continue;
    const camp = [];
    lati.forEach((s, k) => {
      const m = Math.max(1, Math.ceil(s.l / M.passo));
      for (let q = 0; q < m; q++) {
        const f = q / m;
        camp.push({ u: s.a[0] + (s.b[0] - s.a[0]) * f, v: s.a[1] + (s.b[1] - s.a[1]) * f, du: s.n[0], dv: s.n[1], k: 1, fuori: s.fuori });
      }
      const nx = lati[k + 1] ?? (chiusa ? lati[0] : null);
      if (!nx) { camp.push({ u: s.b[0], v: s.b[1], du: s.n[0], dv: s.n[1], k: 1, fuori: s.fuori }); return; }
      const fuori = Math.max(s.fuori, nx.fuori);
      if (nx.e[0] * s.n[0] + nx.e[1] * s.n[1] > 1e-3) {
        // Angolo rientrante: un campione solo, sulla bisettrice (allungato quanto serve a restare parallelo ai lati).
        let mu = s.n[0] + nx.n[0], mv = s.n[1] + nx.n[1];
        const ml = Math.hypot(mu, mv) || 1; mu /= ml; mv /= ml;
        camp.push({ u: s.b[0], v: s.b[1], du: mu, dv: mv, k: Math.min(2.5, 1 / Math.max(0.4, mu * s.n[0] + mv * s.n[1])), fuori });
      } else {
        // Angolo sporgente: ventaglio dalla normale di un lato a quella dell'altro.
        const a0 = Math.atan2(s.n[1], s.n[0]);
        let da = Math.atan2(nx.n[1], nx.n[0]) - a0;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        const f = Math.max(1, Math.ceil(Math.abs(da) / 0.4));
        for (let q = 0; q <= f; q++) { const an = a0 + da * q / f; camp.push({ u: s.b[0], v: s.b[1], du: Math.cos(an), dv: Math.sin(an), k: 1, fuori }); }
      }
    });
    if (chiusa) camp.push({ ...camp[0] });
    // Piede (dove comincia il terreno libero): scarpa del lato o fine della torre lungo la direzione.
    for (const c of camp) {
      let p = c.fuori * c.k;
      for (const D of dischi) {
        const cu = D.u - c.u, cv = D.v - c.v, b = cu * c.du + cv * c.dv, d2 = cu * cu + cv * cv - D.r * D.r;
        const disc = b * b - d2;
        // Solo le torri su cui il campione sta (o quasi): un raggio che ne incontra una lontana non conta.
        if (d2 < 0.5 && disc > 0) p = Math.max(p, Math.min(b + Math.sqrt(disc), D.r * 2));
      }
      c.piede = p;
    }
    // Lunghezza percorsa a metà fascia (per le onde della larghezza e la texture).
    let t = 0;
    camp.forEach((c, i) => {
      const mu = c.u + c.du * (c.piede + 1), mv = c.v + c.dv * (c.piede + 1);
      if (i) t += Math.hypot(mu - camp[i - 1].mu, mv - camp[i - 1].mv);
      c.mu = mu; c.mv = mv; c.t = t;
    });
    const giro = Math.max(t, 1), largo = L.largo ?? M.largo, w0 = largo[0] + (largo[1] - largo[0]) * (0.35 + 0.3 * rnd());
    const fasi = [rnd(), rnd(), rnd()].map((x) => x * 6.283);
    const fr = [5, 13, 31].map((lam) => (chiusa ? Math.max(1, Math.round(giro / lam)) * 6.283 / giro : 6.283 / lam));   // onde di 5, 13, 31 m (chiuse: intere sul giro)
    for (const c of camp) {
      const o = 0.5 * Math.sin(fr[0] * c.t + fasi[0]) + 0.3 * Math.sin(fr[1] * c.t + fasi[1]) + 0.2 * Math.sin(fr[2] * c.t + fasi[2]);
      c.W = Math.min(largo[1], Math.max(largo[0] * 0.6, w0 * (1 + M.varia * 1.6 * o)));
      c.fuoriZona = escludi ? escludi(c.u + c.du * (c.piede + c.W * 0.5), c.v + c.dv * (c.piede + c.W * 0.5)) || escludi(c.u + c.du * c.piede, c.v + c.dv * c.piede) : false;
    }
    // Corse di campioni contigui fuori dalle zone escluse; ai capi la fascia si assottiglia.
    let corsa = [];
    const chiudi = () => { if (corsa.length >= 2) corse.push({ camp: corsa, intera: chiusa && corsa.length === camp.length }); corsa = []; };
    for (const c of camp) { if (c.fuoriZona) chiudi(); else corsa.push(c); }
    chiudi();
  }

  const pos = [], uv = [], col = [], idx = [];
  const piante = [];                                  // { tipo, u, v, ang, s, tinta }
  const T0 = A.tinta[0], T1 = A.tinta[1];
  const scegli = () => {
    let x = rnd() * Object.values(A.specie).reduce((a, b) => a + b, 0);
    for (const [k, p] of Object.entries(A.specie)) { if ((x -= p) <= 0) return k; }
    return 'erba';
  };
  for (const { camp, intera } of corse) {
    const tA = camp[0].t, tB = camp[camp.length - 1].t;
    const base0 = pos.length / 3;
    for (const c of camp) {
      const coda = intera ? 1 : Math.min(1, (c.t - tA) / M.coda, (tB - c.t) / M.coda);
      const W = c.W * Math.max(0, coda) ** 0.7, k = c.k;
      const file = [-0.4, c.piede + 0.12 * W, c.piede + 0.72 * W, c.piede + W];
      for (let r = 0; r < 4; r++) {
        const d = r ? file[r] : file[0] * k;
        const u = c.u + c.du * d, v = c.v + c.dv * d;
        pos.push(X(u, v), terreno(u, v) + 0.02, Z(u, v));
        uv.push(c.t / 2.5, (file[r] - c.piede) / 2.5);
        const T = r < 2 ? T0 : T1, ch = r === 0 ? 0.62 : 1;
        col.push(T[0] * ch, T[1] * ch, T[2] * ch, r === 3 ? 0.3 : 1);
      }
      c.Wv = W;
    }
    for (let q = 0; q < camp.length - 1; q++) {
      const a = base0 + 4 * q, b = a + 4;
      for (let r = 0; r < 3; r++) idx.push(a + r, b + r, a + r + 1, a + r + 1, b + r, b + r + 1);
    }
    // Piante e sassi: a gruppi (onda lungo il muro), più fitte contro il muro.
    const fase = rnd() * 6.283;
    for (let q = 0; q < camp.length - 1; q++) {
      const c0 = camp[q], c1 = camp[q + 1], dt = c1.t - c0.t;
      if (dt <= 0.05) continue;
      const g = 0.5 + 0.5 * Math.sin(c0.t * 0.7 + fase) * Math.sin(c0.t * 0.23 + fase * 2);
      const quante = A.piante * dt * 2.2 * g * g;
      const metti = (tipo, f, fondo) => {
        const W = c0.Wv + (c1.Wv - c0.Wv) * f;
        if (W < 0.3) return;
        const pu = c0.u + (c1.u - c0.u) * f, pv = c0.v + (c1.v - c0.v) * f;
        const du = c0.du + (c1.du - c0.du) * f, dv = c0.dv + (c1.dv - c0.dv) * f, dl = Math.hypot(du, dv) || 1;
        const pd = c0.piede + (c1.piede - c0.piede) * f + 0.12 + W * 0.85 * fondo;
        const u = pu + du / dl * pd, v = pv + dv / dl * pd;
        if (escludi && escludi(u, v)) return;
        piante.push({ tipo, u, v, ang: rnd() * 6.283, s: 0.75 + rnd() * 0.5, tinta: rnd(), vicino: fondo });
      };
      for (let n = Math.floor(quante + rnd()); n > 0; n--) metti(scegli(), rnd(), rnd() ** 1.6);
      if (rnd() < A.sassi * dt * 0.45) metti('sasso', rnd(), rnd() ** 2);
    }
  }

  const object = new THREE.Group();
  object.name = nome;
  let triangoli = 0, chiamate = 0;
  if (idx.length) {
    const geo = new THREE.BufferGeometry();
    appoggiaSulTerreno(pos, idx, (x, z) => quota(x, z) + 0.02, 0.005);
    // Triangoli girati verso l'alto (il verso dipende dal lato delle linee): con DoubleSide un triangolo visto dal
    // retro ha la normale capovolta, in giù, e la fascia esce nera.
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ny = (pos[c] - pos[a]) * (pos[b + 2] - pos[a + 2]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]);
      if (ny < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    if (!_matPiedeMura) {
      _matPiedeMura = new THREE.MeshLambertMaterial({ map: texturaBase(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
      _matPiedeMura.polygonOffset = true; _matPiedeMura.polygonOffsetFactor = -3; _matPiedeMura.polygonOffsetUnits = -3;
    }
    const m = new THREE.Mesh(geo, _matPiedeMura);
    m.name = `${nome}-fascia`;
    object.add(m);
    triangoli += idx.length / 3; chiamate++;
  }
  if (piante.length) {
    const Mo = modelliPiede();
    let nv = 0;
    const modello = (p) => { const L = Mo[p.tipo]; return L[Math.floor(p.tinta * 997) % L.length]; };
    for (const p of piante) nv += modello(p).attributes.position.count;
    const P3 = new Float32Array(nv * 3), N3 = new Float32Array(nv * 3), C3 = new Float32Array(nv * 3);
    const sc = new THREE.Color(), cc = new THREE.Color();
    const pietraC = new THREE.Color(pietra), lum = (pietraC.r + pietraC.g + pietraC.b) / 3 || 1;
    let o = 0;
    for (const p of piante) {
      const g = modello(p), gp = g.attributes.position, gn = g.attributes.normal, gc = g.attributes.color;
      const x0 = X(p.u, p.v), z0 = Z(p.u, p.v), y0 = quota(x0, z0);
      const co = Math.cos(p.ang), si = Math.sin(p.ang);
      let s = p.s, sy = p.s;
      if (p.tipo === 'sasso') { s = 0.12 + 0.25 * p.s ** 2; sy = s; sc.setRGB(pietraC.r / lum * 0.95, pietraC.g / lum * 0.95, pietraC.b / lum * 0.95); }
      else if (p.tipo === 'felce') sc.setRGB(0.85 + 0.3 * p.tinta, 0.85 + 0.3 * p.tinta, 0.85 + 0.2 * p.tinta);
      else { const T = A[p.tipo] ?? A.erba; sc.set(T[0]).lerp(cc.set(T[1]), 0.15 + 0.6 * p.tinta).multiplyScalar(1.5); }
      if (p.tipo !== 'sasso') sy *= 0.85 + 0.35 * (1 - p.vicino);   // più alte contro il muro
      const giu = p.tipo === 'sasso' ? -0.3 * s : -0.03;
      for (let i = 0; i < gp.count; i++, o++) {
        const lx = gp.getX(i) * s, ly = gp.getY(i) * sy, lz = gp.getZ(i) * s;
        P3[o * 3] = x0 + lx * co - lz * si; P3[o * 3 + 1] = y0 + giu + ly; P3[o * 3 + 2] = z0 + lx * si + lz * co;
        const nx = gn.getX(i), nz = gn.getZ(i);
        N3[o * 3] = nx * co - nz * si; N3[o * 3 + 1] = gn.getY(i); N3[o * 3 + 2] = nx * si + nz * co;
        C3[o * 3] = gc.getX(i) * sc.r; C3[o * 3 + 1] = gc.getY(i) * sc.g; C3[o * 3 + 2] = gc.getZ(i) * sc.b;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P3, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(N3, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(C3, 3));
    geo.computeBoundingSphere();
    _matPiante ??= materialeFili({ vertexColors: true });
    const m = new THREE.Mesh(geo, _matPiante);
    m.name = `${nome}-piante`;
    object.add(m);
    triangoli += nv / 3; chiamate++;
  }
  return { object, triangoli: Math.round(triangoli), chiamate, piante: piante.length };
}

// ─── Pozzi, bancarelle e fienili curati (22/12/2026) ─────────────────────────────────────────────────────────────
// Richiesta dell'utente dopo gli esempi (#756, «Belli così pozzo, fienile, bancarella»): nel gioco, dove compaiono
// (borghi, rocche, villaggi, monasteri, soste, poderi), al posto dei modelli fatti di scatole. Tutto dal codice:
// - pezzi smussati e irregolari (`pezzo`): scatola con lo spigolo tagliato a 45° (44 triangoli), vertici spostati a caso
//   (`storto` m), un'asse che si incurva (`flessione` m); conci di pietra = pezzi smussati molto e storti di più;
// - grana dipinta in canvas (legno, pietra, paglia, tela) in un mosaico 2 × 2 (una texture, un materiale), coordinate
//   dalla posizione del pezzo prima di girarlo: la venatura corre lungo l'asse;
// - ogni pezzo un tono un poco diverso (colore per vertice).
// Prestazioni (docs/PRESTAZIONI.md): ogni tipo è una geometria sola, a istanze (InstancedMesh) nel kit: entro
// CURATI.vicino m dal cavaliere il modello curato, oltre uno leggero (~100 triangoli) con lo stesso materiale. Al più
// 2 chiamate per tipo e per kit. Varianti senza geometrie in più: l'istanza sceglie quale serie di pezzi si vede
// (merce del banco, fieno sì o no; kInsieme/kVar, i pezzi delle altre serie si chiudono in un punto)
// e il colore della tenda (kTinta, strisce kVar.z). Il kit fa gli stessi tiri a caso di prima: il resto del luogo non
// cambia. Collisioni, porte e posti come prima.
export const CURATI = {
  vicino: 30, isteresi: 3,                    // m: dettaglio curato entro `vicino`, cambio con ± `isteresi` (30 m: scelta dell'utente, 22/12/2026)
  pozzo: { raggio: 1.0, corsi: 3, conci: 13, alto: 0.3, fondo: 0.36, copertina: 0.14 },
  banco: { largo: 2.3, fondo: 1.05, piano: 0.9, pali: 2.25, cala: 0.16 },
  fienile: { largo: 8, fondo: 6, gronda: 3.6, falda: 0.42 },   // misure del modello: le tettoie le scala l'istanza
  colori: { legno: '#6a4a2e', pietra: '#b3a68f', paglia: '#b39a62', tela: '#ffffff' },
  riflessa: 0.1,                              // luce propria × colore (le facce in ombra non escono nere)
};
const ESEMPI = CURATI;
/** Segna un pezzo (userData: insieme, tinge). */
const tagga = (g, o) => { Object.assign(g.userData, o); return g; };
const TESSERE = { legno: 0, pietra: 1, paglia: 2, tela: 3 };           // posto nel mosaico (2 × 2)
const MERCI_CURATE = ['frutta', 'stoffe', 'vasi', 'sacchi', 'pane'];

/** Canvas N × N in scala di grigi (moltiplica il colore): `disegna(g, N, rnd)`. */
function telaCurata(N, seme, disegna) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  disegna(c.getContext('2d'), N, rndDa(seme));
  return c;
}
const texturaLegnoCurato = () => telaCurata(256, 41, (g, N, rnd) => {
  g.fillStyle = 'rgb(190,190,190)'; g.fillRect(0, 0, N, N);
  for (let k = 0; k < 70; k++) {                                        // venature: linee lunghe e mosse
    const y0 = rnd() * N, a = 2 + rnd() * 6, f = 1 + Math.floor(rnd() * 3), v = 120 + rnd() * 90;
    g.strokeStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.35})`; g.lineWidth = 0.6 + rnd() * 2.2;
    g.beginPath();
    for (let x = -4; x <= N + 4; x += 8) { const y = y0 + a * Math.sin((x / N) * Math.PI * 2 * f + k); x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
  }
  for (let k = 0; k < 900; k++) {                                       // fibre corte
    const x = rnd() * N, y = rnd() * N, v = 90 + rnd() * 140;
    g.fillStyle = `rgba(${v},${v},${v},0.25)`; g.fillRect(x, y, 4 + rnd() * 14, 0.8);
  }
  for (let k = 0; k < 3; k++) {                                         // nodi: anelli scuri
    const x = rnd() * N, y = rnd() * N;
    for (let r = 9; r > 1; r -= 2) { g.strokeStyle = `rgba(70,70,70,${0.12 + 0.05 * (9 - r)})`; g.beginPath(); g.ellipse(x, y, r * 1.8, r, 0, 0, Math.PI * 2); g.stroke(); }
  }
});
/** Pietra (256 px = 1 m): grana a puntini, macchie più scure e più chiare, qualche vena. */
const texturaPietraCurata = () => telaCurata(256, 57, (g, N, rnd) => {
  g.fillStyle = 'rgb(200,200,200)'; g.fillRect(0, 0, N, N);
  for (let k = 0; k < 60; k++) {
    const v = 150 + rnd() * 90, r = 10 + rnd() * 40;
    g.fillStyle = `rgba(${v},${v},${v},0.25)`; g.beginPath(); g.arc(rnd() * N, rnd() * N, r, 0, Math.PI * 2); g.fill();
  }
  for (let k = 0; k < 9000; k++) {
    const v = rnd() < 0.5 ? 90 + rnd() * 60 : 215 + rnd() * 40;
    g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  for (let k = 0; k < 5; k++) {
    g.strokeStyle = 'rgba(110,110,110,0.35)'; g.lineWidth = 0.8;
    let x = rnd() * N, y = rnd() * N; g.beginPath(); g.moveTo(x, y);
    for (let j = 0; j < 8; j++) { x += (rnd() - 0.5) * 40; y += rnd() * 20; g.lineTo(x, y); }
    g.stroke();
  }
});
/** Paglia (256 px = 1 m): steli lungo v, chiari e scuri, a ciuffi. */
const texturaPagliaCurata = () => telaCurata(256, 63, (g, N, rnd) => {
  g.fillStyle = 'rgb(150,150,150)'; g.fillRect(0, 0, N, N);
  for (let k = 0; k < 4200; k++) {
    const x = rnd() * N, y = rnd() * N, l = 8 + rnd() * 30, v = 110 + rnd() * 140;
    g.strokeStyle = `rgba(${v},${v},${v},${0.4 + rnd() * 0.5})`; g.lineWidth = 0.6 + rnd() * 1.3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 10, y + l); g.stroke();
  }
});
/** Tela (256 px = 0,5 m): trama di fili, chiazze di sporco e di sole, un orlo cucito ogni tanto. */
const texturaTela = () => telaCurata(256, 71, (g, N, rnd) => {
  g.fillStyle = 'rgb(215,215,215)'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < N; i += 2) {
    g.fillStyle = `rgba(150,150,150,${0.12 + rnd() * 0.1})`; g.fillRect(i, 0, 1, N);
    g.fillStyle = `rgba(150,150,150,${0.12 + rnd() * 0.1})`; g.fillRect(0, i, N, 1);
  }
  for (let k = 0; k < 25; k++) {
    const v = 140 + rnd() * 100, r = 12 + rnd() * 45;
    g.fillStyle = `rgba(${v},${v},${v},0.18)`; g.beginPath(); g.arc(rnd() * N, rnd() * N, r, 0, Math.PI * 2); g.fill();
  }
});

/** Mosaico 2 × 2 delle grane (512 px, 256 a tessera), creato una volta. */
let _mosaico = null;
function mosaicoCurati() {
  if (_mosaico) return _mosaico;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  [texturaLegnoCurato(), texturaPietraCurata(), texturaPagliaCurata(), texturaTela()].forEach((t, i) => g.drawImage(t, (i % 2) * 256, Math.floor(i / 2) * 256));
  _mosaico = new THREE.CanvasTexture(c);
  _mosaico.colorSpace = THREE.SRGBColorSpace;
  _mosaico.anisotropy = 4;
  return _mosaico;
}

/**
 * Pezzo smussato e irregolare, lungo x: scatola lx × ly × lz con lo spigolo tagliato a 45° (`smusso`), vertici spostati a
 * caso fino a `storto` m, incurvato al centro di `flessione` m (in y). Coordinate della grana dalla posizione prima di
 * girarlo (1 m = una ripetizione × `scala`); colore per vertice = `tono` (moltiplica). Con smusso 0 una scatola semplice
 * (12 triangoli: i modelli leggeri). Poi `muovi` lo mette al suo posto.
 */
function pezzo(lx, ly, lz, { smusso = 0.02, storto = 0, flessione = 0, tono = [1, 1, 1], rnd = Math.random, scala = 1, segmenti = 1 } = {}) {
  if (smusso <= 0) return conTono(new THREE.BoxGeometry(lx, ly, lz), tono, scala);
  // Scatola smussata: 6 facce, 12 smussi, 8 triangoli agli angoli (44 triangoli); lungo x `segmenti` tratti per la
  // flessione (16 triangoli a tratto in più). Sezione: ottagono (le 4 facce e i 4 smussi).
  const hx = lx / 2, hy = ly / 2, hz = lz / 2, r = Math.min(smusso, hx * 0.45, hy * 0.45, hz * 0.45), S = Math.max(1, segmenti);
  const sez = [[hy, hz - r], [hy - r, hz], [-(hy - r), hz], [-hy, hz - r], [-hy, -(hz - r)], [-(hy - r), -hz], [hy - r, -hz], [hy, -(hz - r)]];
  const ret = [[hy - r, hz - r], [-(hy - r), hz - r], [-(hy - r), -(hz - r)], [hy - r, -(hz - r)]];
  const salti = new Map();
  const vertice = (x, y, z) => {                       // storto: lo stesso spostamento dove i vertici coincidono
    const ch = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    if (!salti.has(ch)) salti.set(ch, [(rnd() - 0.5) * storto * 0.3, (rnd() - 0.5) * storto, (rnd() - 0.5) * storto]);
    const s = salti.get(ch), t = hx > 0 ? x / hx : 0;
    return [x + s[0], y + s[1] + flessione * (1 - t * t), z + s[2]];
  };
  const anelli = [];
  for (let i = 0; i <= S; i++) { const x = -(hx - r) + 2 * (hx - r) * i / S; anelli.push(sez.map(([y, z]) => vertice(x, y, z))); }
  const capi = [-hx, hx].map((x) => ret.map(([y, z]) => vertice(x, y, z)));
  const pos = [];
  const tri = (A, B, C) => {                          // faccia verso fuori rispetto all'asse del pezzo
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const cx = (A[0] + B[0] + C[0]) / 3, tx = hx > 0 ? cx / hx : 0;
    const d = [cx / 2, (A[1] + B[1] + C[1]) / 3 - flessione * (1 - tx * tx), (A[2] + B[2] + C[2]) / 3];
    pos.push(...A, ...(n[0] * d[0] + n[1] * d[1] + n[2] * d[2] >= 0 ? [...B, ...C] : [...C, ...B]));
  };
  const quad = (A, B, C, D) => { tri(A, B, C); tri(A, C, D); };
  for (let i = 0; i < S; i++) for (let j = 0; j < 8; j++) quad(anelli[i][j], anelli[i][(j + 1) % 8], anelli[i + 1][(j + 1) % 8], anelli[i + 1][j]);
  for (const [R, O] of [[capi[0], anelli[0]], [capi[1], anelli[S]]]) {
    quad(R[0], R[1], R[2], R[3]);
    for (let k = 0; k < 4; k++) { tri(R[k], O[2 * k], O[2 * k + 1]); quad(O[2 * k + 1], O[(2 * k + 2) % 8], R[(k + 1) % 4], R[k]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return conTono(g, tono, scala);
}
/** Porta il pezzo al posto: rotazioni (rx, ry, rz, in quest'ordine: z, x, y) poi traslazione. */
function muovi(g, x, y, z, ry = 0, rx = 0, rz = 0) {
  if (rz) g.rotateZ(rz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}
/** Geometria di Three.js (Lathe, Sfera…) con uv dalla posizione e un tono: come `pezzo`. */
function conTono(g0, tono, scala = 1) {
  const g = g0.index ? g0.toNonIndexed() : g0;
  if (g !== g0) g0.dispose();
  g.computeVertexNormals();
  const p = g.attributes.position, nr = g.attributes.normal, n = p.count, uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const [a, b] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y];
    uv[2 * i] = a * scala; uv[2 * i + 1] = b * scala;
    col.set(tono, 3 * i);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** La stessa faccia girata dall'altra parte (teli e stoffe: si vedono dai due lati con un materiale a faccia sola). */
function rovescio(g) {
  const r = g.clone(), p = r.attributes.position.array, n = r.attributes.normal.array;
  for (const A of Object.values(r.attributes)) {                       // scambia il 2° e il 3° vertice di ogni triangolo
    const w = A.itemSize, a = A.array;
    for (let i = 0; i < a.length; i += 3 * w) for (let k = 0; k < w; k++) { const t = a[i + w + k]; a[i + w + k] = a[i + 2 * w + k]; a[i + 2 * w + k] = t; }
  }
  for (let i = 0; i < n.length; i++) n[i] = -n[i];
  for (let i = 1; i < p.length; i += 3) p[i] -= 0.004;                 // un filo sotto: niente sfarfallio
  r.userData = { ...g.userData };
  return r;
}

/**
 * Unisce i pezzi { legno: [...], pietra, paglia, tela } in una geometria sola per il materiale a mosaico: colore della
 * grana nel colore per vertice, kTessera (posto nel mosaico), kInsieme (serie: −1 sempre; userData.insieme), kTinge
 * (0, 1 tenda, 2 striscia; attributo del pezzo o userData.tinge).
 */
function unisciCurato(parti) {
  const lista = [];
  for (const [k, L] of Object.entries(parti)) for (const g of L) lista.push([TESSERE[k], new THREE.Color(CURATI.colori[k]), g]);
  const n = lista.reduce((s, [, , g]) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  const tes = new Float32Array(n), ins = new Float32Array(n), tin = new Float32Array(n);
  let o = 0;
  for (const [t, C, g] of lista) {
    const c = g.attributes.position.count, cc = g.attributes.color.array;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < c; i++) { col[3 * (o + i)] = cc[3 * i] * C.r; col[3 * (o + i) + 1] = cc[3 * i + 1] * C.g; col[3 * (o + i) + 2] = cc[3 * i + 2] * C.b; }
    tes.fill(t, o, o + c);
    ins.fill(g.userData.insieme ?? -1, o, o + c);
    if (g.attributes.kTinge) tin.set(g.attributes.kTinge.array, o); else tin.fill(g.userData.tinge ?? 0, o, o + c);
    o += c;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  for (const [k, a, w] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['kTessera', tes, 1], ['kInsieme', ins, 1], ['kTinge', tin, 1]]) {
    geo.setAttribute(k, new THREE.BufferAttribute(a, w));
  }
  geo.computeBoundingSphere();
  return geo;
}

// Il vertice delle serie che l'istanza non mostra va nel punto dell'origine (triangolo nullo); la tenda prende il colore
// dell'istanza. Lo stesso nel materiale delle ombre.
const SERIE_GLSL = `
  #ifdef USE_INSTANCING
    if (kInsieme > -0.5) { float kSel = kInsieme > 9.5 ? kVar.y + 10.0 : kVar.x; if (abs(kInsieme - kSel) > 0.5) transformed = vec3(0.0); }
  #endif`;
const TESTA_GLSL = 'attribute float kInsieme;\n#ifdef USE_INSTANCING\nattribute vec3 kVar;\n#endif\n';
/** Materiale dei curati (uno per tutti) e quello delle ombre, creati una volta. */
let _matCurati = null;
function materialiCurati() {
  if (_matCurati) return _matCurati;
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', map: mosaicoCurati(), vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.kRiflessa = { value: CURATI.riflessa };
    sh.vertexShader = TESTA_GLSL + 'attribute float kTessera;\nattribute float kTinge;\nvarying float vKTessera;\n#ifdef USE_INSTANCING\nattribute vec3 kTinta;\n#endif\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vKTessera = kTessera;' + SERIE_GLSL)
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING
          if (kTinge > 0.5) vColor.rgb *= (kTinge > 1.5 && kVar.z > 0.5) ? vec3(${MERCATO.bianco.join(', ')}) : kTinta;
        #endif`);
    sh.fragmentShader = 'uniform float kRiflessa;\nvarying float vKTessera;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#ifdef USE_MAP
          vec2 kT = vec2(mod(vKTessera + 0.01, 2.0) < 1.0 ? 0.0 : 0.5, vKTessera > 1.5 ? 0.5 : 0.0);
          vec4 sampledDiffuseColor = textureGrad(map, kT + 0.004 + fract(vMapUv) * 0.492, dFdx(vMapUv) * 0.492, dFdy(vMapUv) * 0.492);
          diffuseColor *= sampledDiffuseColor;
        #endif`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * kRiflessa;');
  };
  m.customProgramCacheKey = () => 'curati-1';
  const ombra = new THREE.MeshDepthMaterial();
  ombra.onBeforeCompile = (sh) => { sh.vertexShader = TESTA_GLSL + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + SERIE_GLSL); };
  ombra.customProgramCacheKey = () => 'curati-ombra-1';
  _matCurati = { m, ombra };
  return _matCurati;
}

/** Pozzo curato: vera di conci a corsi sfalsati, copertina di lastre, acqua scura, due pali con la trave, il rullo, la
 * fune e il secchio a doghe, un tettuccio di assi; lastre di pietra attorno. Coordinate locali, terreno a quota 0. */
function partiPozzo(seme) {
  const E = CURATI.pozzo, rnd = rndDa(seme), parti = { legno: [], pietra: [], paglia: [], tela: [] };
  const tono = (a, b) => { const t = a + rnd() * (b - a); return [t, t * (0.97 + rnd() * 0.05), t * (0.93 + rnd() * 0.07)]; };
  for (let k = 0; k < E.corsi; k++) {
    const sfasa = (k % 2) * Math.PI / E.conci;
    for (let i = 0; i < E.conci; i++) {
      const a = sfasa + (i / E.conci) * Math.PI * 2, l = (2 * Math.PI * E.raggio / E.conci) * (0.9 + rnd() * 0.06);
      const h = E.alto * (0.9 + rnd() * 0.15), g = pezzo(l, h, E.fondo * (0.9 + rnd() * 0.2), { smusso: 0.05, storto: 0.035, tono: tono(0.78, 1.05), rnd });
      parti.pietra.push(muovi(g, Math.cos(a) * E.raggio, -0.1 + k * E.alto + h / 2, Math.sin(a) * E.raggio, -a + Math.PI / 2, 0, (rnd() - 0.5) * 0.05));
    }
  }
  const yTop = -0.1 + E.corsi * E.alto;
  for (let i = 0; i < 9; i++) {                                          // copertina: lastre larghe che sporgono
    const a = (i / 9) * Math.PI * 2 + 0.2, l = (2 * Math.PI * (E.raggio + 0.04) / 9) * 0.97;
    const g = pezzo(l, E.copertina, E.fondo + 0.14, { smusso: 0.035, storto: 0.02, tono: tono(0.85, 1.05), rnd });
    parti.pietra.push(muovi(g, Math.cos(a) * (E.raggio + 0.04), yTop + E.copertina / 2, Math.sin(a) * (E.raggio + 0.04), -a + Math.PI / 2, (rnd() - 0.5) * 0.05));
  }
  const acqua = new THREE.CircleGeometry(E.raggio - E.fondo / 2 + 0.03, 16); acqua.rotateX(-Math.PI / 2); acqua.translate(0, yTop - 0.45, 0);
  parti.pietra.push(conTono(acqua, [0.12, 0.14, 0.16]));
  for (let i = 0; i < 11; i++) {                                         // lastre a terra attorno
    const a = (i / 11) * Math.PI * 2 + rnd() * 0.2, d = E.raggio + 0.55 + rnd() * 0.25;
    const g = pezzo(0.5 + rnd() * 0.25, 0.08, 0.4 + rnd() * 0.2, { smusso: 0.025, storto: 0.03, tono: tono(0.7, 0.92), rnd });
    parti.pietra.push(muovi(g, Math.cos(a) * d, 0.0, Math.sin(a) * d, -a + rnd() * 0.3));
  }
  // Pali, trave, rullo con la manovella, fune, secchio.
  const lt = () => ({ smusso: 0.025, storto: 0.02, tono: tono(0.8, 1.05), rnd });
  for (const s of [-1, 1]) {
    parti.legno.push(muovi(pezzo(2.75, 0.2, 0.2, { ...lt(), segmenti: 3 }), s * (E.raggio + 0.1), yTop + 1.2, 0, 0, 0, Math.PI / 2 + s * 0.03));
    parti.legno.push(muovi(pezzo(0.7, 0.12, 0.12, lt()), s * (E.raggio + 0.1) - s * 0.25, yTop + 0.4, 0, 0, 0, s * 0.8));   // saetta
  }
  parti.legno.push(muovi(pezzo(2.6, 0.16, 0.16, { ...lt(), segmenti: 3, flessione: -0.02 }), 0, yTop + 2.35, 0));
  const rullo = new THREE.CylinderGeometry(0.09, 0.09, 2.0, 10); rullo.rotateZ(Math.PI / 2); rullo.translate(0, yTop + 1.75, 0);
  parti.legno.push(conTono(rullo, tono(0.75, 0.95)));
  parti.legno.push(muovi(pezzo(0.35, 0.05, 0.05, lt()), E.raggio + 0.32, yTop + 1.75, 0.15, 0, Math.PI / 2, 0));
  const fune = new THREE.CylinderGeometry(0.015, 0.015, 1.05, 5); fune.translate(0.15, yTop + 1.2, 0);
  parti.paglia.push(conTono(fune, [0.7, 0.65, 0.5]));
  const secchio = new THREE.LatheGeometry([[0.0, 0], [0.13, 0], [0.13, 0.01], [0.16, 0.26], [0.15, 0.27]].map(([x, y]) => new THREE.Vector2(x, y)), 10);
  secchio.translate(0.15, yTop + 0.45, 0);
  parti.legno.push(conTono(secchio, tono(0.85, 1.0), 2));
  // Tettuccio: due falde di assi sulla trave.
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const g = pezzo(1.05, 0.03, 0.34, { smusso: 0.01, storto: 0.015, tono: tono(0.6, 0.95), rnd });
    g.rotateY(Math.PI / 2); g.rotateX(s * 0.6);
    g.translate(-1.3 + (i + 0.5) * 2.6 / 8, yTop + 2.43 + 0.03 + 0.42 * 0.68 - 0.08, s * 0.43);
    parti.legno.push(g);
  }
  parti.legno.push(muovi(pezzo(2.75, 0.08, 0.1, lt()), 0, yTop + 2.43 + 0.36, 0));   // colmo del tettuccio
  return parti;
}

/** Bancarella curata: piano di assi con le fessure, gambe e traverse, quattro pali, tenda che cala nel mezzo con la balza
 * a smerli, la merce (una serie per tipo), la cassa di assi coi cavoli e i sacchi legati a terra, lo sgabello. */
function partiBanco(seme) {
  const E = CURATI.banco, M = MERCATO, rnd = rndDa(seme), parti = { legno: [], pietra: [], paglia: [], tela: [] };
  const tono = (a, b) => { const t = a + rnd() * (b - a); return [t, t * (0.96 + rnd() * 0.06), t * (0.9 + rnd() * 0.1)]; };
  const lt = (o = {}) => ({ smusso: 0.012, storto: 0.012, tono: tono(0.75, 1.1), rnd, ...o });
  const a = E.largo / 2, b = E.fondo / 2;
  for (let i = 0; i < 5; i++) parti.legno.push(muovi(pezzo(E.largo + 0.1, 0.045, E.fondo / 5 - 0.02, lt({ segmenti: 2, flessione: -0.006 })), (rnd() - 0.5) * 0.06, E.piano, -b + (i + 0.5) * E.fondo / 5));
  parti.legno.push(muovi(pezzo(E.largo, 0.2, 0.03, lt()), 0, E.piano - 0.13, b - 0.02));        // fascia davanti
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    parti.legno.push(muovi(pezzo(E.pali, 0.09, 0.09, lt({ segmenti: 1, storto: 0.02 })), i * (a - 0.04), E.pali / 2, j * (b - 0.04), 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.03));
  }
  for (const j of [-1, 1]) parti.legno.push(muovi(pezzo(E.largo - 0.1, 0.06, 0.05, lt()), 0, 0.25, j * (b - 0.04)));       // traverse basse
  for (const j of [-1, 1]) parti.legno.push(muovi(pezzo(E.largo + 0.15, 0.06, 0.06, lt()), 0, E.pali - 0.03, j * (b - 0.04)));
  // Tenda: telo 14 × 6 che cala nel mezzo (catenaria approssimata), più alto dietro. Colore dall'istanza (kTinge 1),
  // le strisce alterne bianche se l'istanza le vuole (kTinge 2). Doppia faccia: si vede anche da sotto.
  const telo = new THREE.PlaneGeometry(E.largo + 0.3, E.fondo + 0.5, 14, 3).toNonIndexed();
  telo.rotateX(-Math.PI / 2);
  const p = telo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), tx = x / (a + 0.15), tz = z / (b + 0.25);
    p.setY(i, E.pali + 0.12 - 0.15 * tz - E.cala * (1 - tx * tx) * (1 - 0.6 * tz * tz) + 0.02 * Math.sin(x * 9 + z * 4));
  }
  const gTelo = conTono(telo, [1, 1, 1], 2), pT = gTelo.attributes.position, tT = new Float32Array(pT.count);
  for (let i = 0; i < pT.count; i += 3) {
    const xm = (pT.getX(i) + pT.getX(i + 1) + pT.getX(i + 2)) / 3, banda = Math.floor((xm + a + 0.15) / ((E.largo + 0.3) / 7));
    tT[i] = tT[i + 1] = tT[i + 2] = banda % 2 ? 2 : 1;
  }
  gTelo.setAttribute('kTinge', new THREE.BufferAttribute(tT, 1));
  parti.tela.push(gTelo, rovescio(gTelo));
  // Balza davanti a smerli: striscia verticale col bordo basso a onde.
  const balza = new THREE.PlaneGeometry(E.largo + 0.3, 0.28, 16, 1).toNonIndexed();
  const pb = balza.attributes.position;
  for (let i = 0; i < pb.count; i++) {
    const x = pb.getX(i), y = pb.getY(i), tx = x / (a + 0.15);
    const basso = y < 0 ? -0.06 * Math.abs(Math.sin((x + a) * Math.PI * 4)) : 0;
    pb.setXYZ(i, x, E.pali + 0.12 + 0.15 - E.cala * 0.4 * (1 - tx * tx) - 0.14 + y + basso, b + 0.25 + 0.01);
  }
  const gBalza = tagga(conTono(balza, [1, 1, 1], 2), { tinge: 1 });
  parti.tela.push(gBalza, rovescio(gBalza));
  // Merce, una serie per tipo (kInsieme = indice in MERCI_CURATE; l'istanza ne mostra una): frutta in ceste di vimini,
  // rotoli di stoffa e stoffe appese, vasi di terracotta, sacchi aperti col legume in cima, pane e forme di formaggio.
  const serie = (k, g) => tagga(g, { insieme: k });
  const pianoY = E.piano + 0.023;
  for (let k = 0; k < 2; k++) {
    const cx = -0.45 + k * 0.9 + (rnd() - 0.5) * 0.08, cz = -0.05 + (rnd() - 0.5) * 0.1;
    const cesta = new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.27, 0.16], [0.29, 0.17], [0.27, 0.18]].map(([x, y]) => new THREE.Vector2(x, y)), 9);
    cesta.translate(cx, pianoY, cz);
    parti.paglia.push(serie(0, conTono(cesta, tono(0.7, 0.9), 3)));
    const col = M.frutta[Math.floor(rnd() * M.frutta.length)];
    for (let j = 0; j < 9; j++) {
      const r = 0.06 + rnd() * 0.02, ang = rnd() * Math.PI * 2, dd = Math.sqrt(rnd()) * 0.19, alt = j < 6 ? 0 : 0.07;
      const fr = new THREE.IcosahedronGeometry(r, 0); fr.rotateY(rnd() * 3); fr.scale(1, 0.9, 1);
      fr.translate(cx + Math.cos(ang) * dd * (alt ? 0.6 : 1), E.piano + 0.17 + alt + r * 0.5, cz + Math.sin(ang) * dd * (alt ? 0.6 : 1));
      parti.tela.push(serie(0, conTono(fr, col.map((c) => c * (0.85 + rnd() * 0.25)))));
    }
  }
  for (let k = 0; k < 5; k++) {                                         // stoffe: rotoli coricati, due a cavallo
    const g = new THREE.CylinderGeometry(0.1, 0.1, 0.8, 8); g.rotateZ(Math.PI / 2); g.rotateY((rnd() - 0.5) * 0.3);
    g.translate(-0.7 + (k % 3) * 0.7 + (rnd() - 0.5) * 0.1, pianoY + 0.1 + (k > 2 ? 0.19 : 0), -0.2 + (k % 2) * 0.22 + (k > 2 ? 0.1 : 0));
    parti.tela.push(serie(1, conTono(g, M.stoffe[k % M.stoffe.length], 2)));
  }
  for (let k = 0; k < 3; k++) {                                         // stoffe appese alla balza, che cadono
    const s = new THREE.PlaneGeometry(0.42, 0.65, 2, 4).toNonIndexed(), ps = s.attributes.position;
    for (let i = 0; i < ps.count; i++) ps.setZ(i, 0.02 * Math.sin(ps.getY(i) * 9 + k));
    s.translate(-0.8 + k * 0.8, E.pali - 0.45 - rnd() * 0.12, b + 0.24);
    const g = conTono(s, M.stoffe[(k + 2) % M.stoffe.length], 2);
    parti.tela.push(serie(1, g), serie(1, rovescio(g)));
  }
  for (let k = 0; k < 4; k++) {                                         // vasi e brocche al tornio
    const h = 0.22 + rnd() * 0.22, r = 0.08 + rnd() * 0.05;
    const prof = [[0, 0], [r * 0.8, 0], [r, h * 0.15], [r * 1.15, h * 0.45], [r * 0.7, h * 0.85], [r * 0.55, h * 0.92], [r * 0.7, h]];
    const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 7);
    g.translate(-0.75 + k * 0.5, pianoY, (rnd() - 0.5) * 0.4);
    parti.tela.push(serie(2, conTono(g, M.terracotta.map((c) => c * (0.85 + rnd() * 0.25)), 3)));
  }
  for (let k = 0; k < 3; k++) {                                         // sacchi aperti col legume in cima
    const g = new THREE.LatheGeometry([[0, 0], [0.17, 0], [0.21, 0.12], [0.2, 0.34], [0.22, 0.38], [0.2, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 9);
    const cx = -0.65 + k * 0.65, cz = (rnd() - 0.5) * 0.3;
    g.translate(cx, pianoY, cz);
    parti.tela.push(serie(3, conTono(g, M.sacco.map((c) => c * (0.9 + rnd() * 0.15)), 2)));
    const gg = new THREE.SphereGeometry(0.18, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2); gg.scale(1, 0.45, 1); gg.translate(cx, pianoY + 0.36, cz);
    parti.tela.push(serie(3, conTono(gg, M.legume[k % M.legume.length])));
  }
  for (let k = 0; k < 7; k++) {                                         // pane (pagnotte) e forme di formaggio
    const forma = k % 3 === 0, cx = -0.85 + k * 0.28, cz = (rnd() - 0.5) * 0.35;
    const g = forma ? new THREE.CylinderGeometry(0.17, 0.17, 0.11, 12) : new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
    if (forma) g.translate(cx, pianoY + 0.055, cz); else { g.scale(1, 0.6, 0.8); g.translate(cx, pianoY, cz); }
    parti.tela.push(serie(4, conTono(g, (forma ? M.formaggio : M.pane).map((c) => c * (0.9 + rnd() * 0.15)))));
  }
  // A terra di fianco: la cassa di assi con i cavoli a destra (+x), i sacchi legati a sinistra.
  for (const L of [1]) {
    const sl = (g) => g;
    for (let k = 0; k < 2; k++) {
      const sacco = new THREE.LatheGeometry([[0, 0], [0.2, 0.01], [0.24, 0.15], [0.22, 0.38], [0.12, 0.5], [0.06, 0.54], [0.08, 0.6], [0.03, 0.63]].map(([x, y]) => new THREE.Vector2(x, y)), 8);
      const sp = sacco.attributes.position;
      for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), z = sp.getZ(i); const w = 1 + 0.08 * Math.sin(Math.atan2(z, x) * 3 + k); sp.setX(i, x * w); sp.setZ(i, z * w); }
      sacco.rotateY(rnd() * 3); sacco.translate(-L * (a + 0.4 + k * 0.42), 0, -0.2 + k * 0.35);
      parti.tela.push(sl(conTono(sacco, M.sacco.map((c) => c * (0.9 + rnd() * 0.15)), 2)));
    }
    const cassa = { x: L * (a + 0.45), z: 0.1 };                         // cassa di assi: quattro sponde a doghe
    for (let i = 0; i < 2; i++) for (const j of [-1, 1]) {
      parti.legno.push(sl(muovi(pezzo(0.6, 0.15, 0.025, lt()), cassa.x, 0.09 + i * 0.18, cassa.z + j * 0.22)));
      parti.legno.push(sl(muovi(pezzo(0.44, 0.15, 0.025, lt()), cassa.x + j * 0.29, 0.09 + i * 0.18, cassa.z, Math.PI / 2)));
    }
    for (let j = 0; j < 4; j++) {                                         // cavoli nella cassa
      const cv = new THREE.IcosahedronGeometry(0.11, 0); cv.rotateY(j); cv.translate(cassa.x - 0.18 + j * 0.12, 0.4, cassa.z + (j % 2 ? 0.08 : -0.08));
      parti.tela.push(sl(conTono(cv, [0.35 + rnd() * 0.1, 0.55 + rnd() * 0.1, 0.22])));
    }
  }
  for (const i of [-1, 1]) for (const j of [-1, 1]) parti.legno.push(muovi(pezzo(0.42, 0.05, 0.05, lt()), 0.2 + i * 0.13, 0.21, -b - 0.55 + j * 0.13, 0, 0, Math.PI / 2));
  parti.legno.push(muovi(pezzo(0.36, 0.05, 0.34, lt()), 0.2, 0.44, -b - 0.55));                // sgabello
  return parti;
}

/** Fienile curato (tettoia 8 × 6, gronda 3,6 m; le tettoie più piccole le scala l'istanza): sei pali squadrati a mano su
 * plinti con le saette, travi e puntoni, il tetto di assi sovrapposte; il fieno a blocco col cimale mosso e i ciuffi a
 * terra (serie 1). Il pagliaio accanto resta quello del kit. */
function partiFienile(seme) {
  const E = CURATI.fienile, rnd = rndDa(seme), parti = { legno: [], pietra: [], paglia: [], tela: [] };
  const tono = (a, b) => { const t = a + rnd() * (b - a); return [t, t * (0.96 + rnd() * 0.06), t * (0.9 + rnd() * 0.1)]; };
  const lt = (o = {}) => ({ smusso: 0.03, storto: 0.03, tono: tono(0.72, 1.05), rnd, ...o });
  const a = E.largo / 2, b = E.fondo / 2, G = E.gronda, colmo = G + b * E.falda;
  for (const i of [-1, 0, 1]) for (const j of [-1, 1]) {
    const x = i * (a - 0.25), z = j * (b - 0.25), h = G + 0.1;
    parti.legno.push(muovi(pezzo(h + 0.3, 0.24, 0.24, lt({ segmenti: 4, storto: 0.05 })), x, h / 2 - 0.15, z, 0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.025));
    parti.pietra.push(muovi(pezzo(0.45, 0.22, 0.45, { smusso: 0.06, storto: 0.06, tono: tono(0.75, 0.95), rnd }), x, 0.06, z, rnd()));   // plinto
    for (const s of i === 0 ? [-1, 1] : [-i]) {                         // saette verso la trave lunga
      parti.legno.push(muovi(pezzo(1.1, 0.12, 0.12, lt()), x + s * 0.42, G - 0.45, z, 0, 0, s * 0.78));
    }
  }
  for (const j of [-1, 1]) parti.legno.push(muovi(pezzo(E.largo + 0.4, 0.26, 0.22, lt({ segmenti: 5, flessione: -0.04 })), 0, G + 0.08, j * (b - 0.25)));
  for (const i of [-1, 0, 1]) parti.legno.push(muovi(pezzo(E.fondo, 0.2, 0.18, lt({ segmenti: 3 })), i * (a - 0.25), G + 0.3, 0, Math.PI / 2));
  // Puntoni e colmo, poi le assi del tetto (sporto 0,45 m) sovrapposte come scandole lunghe.
  const lF = Math.hypot(b + 0.45, (b + 0.45) * E.falda), ang = Math.atan(E.falda);
  for (let i = 0; i < 6; i++) for (const j of [-1, 1]) {
    const x = -a + 0.1 + i * (E.largo - 0.2) / 5, g = pezzo(lF, 0.14, 0.1, lt());
    g.rotateZ(-ang); g.rotateY(j > 0 ? -Math.PI / 2 : Math.PI / 2);
    g.translate(x, (G + 0.35 + colmo + 0.35) / 2 - 0.1, j * (b + 0.45) / 2);
    parti.legno.push(g);
  }
  parti.legno.push(muovi(pezzo(E.largo + 0.9, 0.18, 0.14, lt({ segmenti: 5, flessione: -0.05 })), 0, colmo + 0.32, 0));
  const file = Math.ceil(lF / 0.55);
  for (const j of [-1, 1]) for (let k = 0; k < file; k++) {
    let x = -a - 0.45;
    while (x < a + 0.45) {
      const l = Math.min(3 + rnd() * 2, a + 0.45 - x);
      if (l < 0.3) break;
      const g = pezzo(l, 0.035, 0.6, { smusso: 0.01, storto: 0.025, tono: tono(0.55, 0.95), rnd, segmenti: 1 });
      const t = (k + 0.5) / file, d = (b + 0.45) * (1 - t);
      g.rotateX(j * ang + j * 0.04);
      g.translate(x + l / 2, colmo + 0.42 - d * E.falda + (k % 2) * 0.02, j * d);
      parti.legno.push(g);
      x += l + 0.01;
    }
  }
  // Fieno a blocco sotto il tetto, dietro (kInsieme 1: l'istanza «con fieno»): griglia col cimale mosso, i lati che sbuffano; ciuffi a terra.
  const hF = 1.8 + rnd() * 0.5, fieno = new THREE.BoxGeometry(E.largo - 0.8, hF, b * 1.1, 10, 4, 6).toNonIndexed();
  const pf = fieno.attributes.position;
  for (let i = 0; i < pf.count; i++) {
    const x = pf.getX(i), y = pf.getY(i), z = pf.getZ(i), su = (y + hF / 2) / hF;
    const n = Math.sin(x * 2.3 + z * 1.7) * 0.5 + Math.sin(x * 5.1 - z * 3.3) * 0.3 + Math.sin(x * 11 + z * 7) * 0.2;
    const fuori = 1 + 0.05 * su + 0.04 * n;
    pf.setXYZ(i, x * (1 + 0.02 * n), y + (su > 0.99 ? 0.2 * n : 0.05 * n) + hF / 2, z * fuori);
  }
  fieno.translate(0, 0, -b * 0.4);
  parti.paglia.push(tagga(conTono(fieno, tono(0.85, 1.0), 1), { insieme: 1 }));
  for (let k = 0; k < 14; k++) {
    const c = new THREE.ConeGeometry(0.25 + rnd() * 0.3, 0.12 + rnd() * 0.1, 7);
    c.translate((rnd() - 0.5) * E.largo, 0.05, b * 0.1 + rnd() * b * 0.8);
    parti.paglia.push(tagga(conTono(c, tono(0.8, 1.0)), { insieme: 1 }));
  }
  return parti;
}

/** Modelli leggeri (oltre CURATI.vicino m): stesse misure e stesse serie, scatole semplici, ~100 triangoli. */
function partiLeggere(tipo) {
  const parti = { legno: [], pietra: [], paglia: [], tela: [] }, M = MERCATO, sc = { smusso: 0 };
  const box = (k, lx, ly, lz, x, y, z, o = {}) => { const g = muovi(pezzo(lx, ly, lz, { ...sc, tono: o.tono ?? [0.9, 0.9, 0.9] }), x, y, z, o.ry ?? 0, 0, o.rz ?? 0); parti[k].push(tagga(g, o.d ?? {})); return g; };
  if (tipo === 'pozzo') {
    const E = CURATI.pozzo, yT = -0.1 + E.corsi * E.alto;
    const vera = new THREE.CylinderGeometry(E.raggio + E.fondo / 2 + 0.04, E.raggio + E.fondo / 2 + 0.06, yT + 0.2 + E.copertina, 12);
    vera.translate(0, (yT + E.copertina - 0.2) / 2, 0);
    parti.pietra.push(conTono(vera, [0.9, 0.9, 0.88]));
    const acqua = new THREE.CircleGeometry(E.raggio - E.fondo / 2, 10); acqua.rotateX(-Math.PI / 2); acqua.translate(0, yT + E.copertina + 0.005, 0);
    parti.pietra.push(conTono(acqua, [0.12, 0.14, 0.16]));
    for (const s of [-1, 1]) box('legno', 0.2, 2.75, 0.2, s * (E.raggio + 0.1), yT + 1.2, 0);
    box('legno', 2.6, 0.16, 0.16, 0, yT + 2.35, 0);
    for (const s of [-1, 1]) { const g = pezzo(2.6, 0.05, 1.05, { ...sc, tono: [0.75, 0.75, 0.75] }); g.rotateX(s * 0.6); g.translate(0, yT + 2.68, s * 0.43); parti.legno.push(g); }
  } else if (tipo === 'banco') {
    const E = CURATI.banco, a = E.largo / 2, b = E.fondo / 2;
    box('legno', E.largo + 0.1, 0.06, E.fondo, 0, E.piano, 0);
    box('legno', E.largo, 0.2, 0.03, 0, E.piano - 0.13, b - 0.02);
    for (const i of [-1, 1]) for (const j of [-1, 1]) box('legno', 0.09, E.pali, 0.09, i * (a - 0.04), E.pali / 2, j * (b - 0.04));
    const telo = new THREE.PlaneGeometry(E.largo + 0.3, E.fondo + 0.5, 7, 1).toNonIndexed();
    telo.rotateX(-Math.PI / 2);
    const p = telo.attributes.position;
    for (let i = 0; i < p.count; i++) { const tx = p.getX(i) / (a + 0.15), tz = p.getZ(i) / (b + 0.25); p.setY(i, E.pali + 0.12 - 0.15 * tz - E.cala * (1 - tx * tx)); }
    const gT = conTono(telo, [1, 1, 1], 2), pT = gT.attributes.position, tT = new Float32Array(pT.count);
    for (let i = 0; i < pT.count; i += 3) { const xm = (pT.getX(i) + pT.getX(i + 1) + pT.getX(i + 2)) / 3; tT[i] = tT[i + 1] = tT[i + 2] = Math.floor((xm + a + 0.15) / ((E.largo + 0.3) / 7)) % 2 ? 2 : 1; }
    gT.setAttribute('kTinge', new THREE.BufferAttribute(tT, 1));
    parti.tela.push(gT, rovescio(gT));
    const colori = [M.frutta[0], M.stoffe[1], M.terracotta, M.sacco, M.pane];
    colori.forEach((c, k) => box('tela', E.largo - 0.4, 0.16, 0.55, 0, E.piano + 0.11, -0.05, { tono: c, d: { insieme: k } }));
    box('legno', 0.6, 0.42, 0.46, a + 0.45, 0.21, 0.1, { tono: [0.8, 0.8, 0.8] });
    box('tela', 0.42, 0.6, 0.42, -(a + 0.5), 0.3, 0, { tono: M.sacco });
  } else {
    const E = CURATI.fienile, a = E.largo / 2, b = E.fondo / 2, G = E.gronda, colmo = G + b * E.falda;
    for (const i of [-1, 0, 1]) for (const j of [-1, 1]) box('legno', 0.24, G + 0.4, 0.24, i * (a - 0.25), (G + 0.4) / 2 - 0.3, j * (b - 0.25));
    const lF = Math.hypot(b + 0.45, (b + 0.45) * E.falda), ang = Math.atan(E.falda);
    for (const j of [-1, 1]) { const g = pezzo(E.largo + 0.9, 0.08, lF, { ...sc, tono: [0.72, 0.72, 0.72] }); g.rotateX(j * ang); g.translate(0, (G + 0.3 + colmo + 0.4) / 2, j * (b + 0.45) / 2); parti.legno.push(g); }
    box('paglia', E.largo - 0.8, 2.0, b * 1.1, 0, 1.0, -b * 0.4, { d: { insieme: 1 } });
  }
  return parti;
}

/** Geometrie dei curati (vicino, lontano) per tipo, costruite una volta. */
const _geoCurati = new Map();
function geometriaCurata(tipo, vicino) {
  const k = `${tipo}-${vicino ? 'v' : 'l'}`;
  if (!_geoCurati.has(k)) {
    const parti = !vicino ? partiLeggere(tipo) : tipo === 'pozzo' ? partiPozzo(7) : tipo === 'banco' ? partiBanco(11) : partiFienile(13);
    _geoCurati.set(k, unisciCurato(parti));
  }
  return _geoCurati.get(k);
}

/** Dove guarda chi gioca (coordinate della Scena): main.js lo aggiorna a ogni fotogramma (il cavaliere). */
const VISTA_CURATI = { x: NaN, z: NaN };
export function vistaCurati(x, z) { VISTA_CURATI.x = x; VISTA_CURATI.z = z; }

/**
 * Istanze dei curati di un kit: `lista` = [{ tipo, x, y, z, ry, sx, sy, sz, merce, lato, strisce, tinta }] nelle coordinate
 * dell'oggetto. Per tipo due InstancedMesh (vicino, lontano); `aggiorna(px, pz)` (Scena) sposta le istanze fra le due
 * quando cambia chi sta entro CURATI.vicino m. `sempreVicino`: solo il modello curato (gli esempi).
 */
function istanzeCurate(lista, nome, { sempreVicino = false } = {}) {
  const object = new THREE.Group();
  object.name = `${nome}-curati`;
  const { m, ombra } = materialiCurati(), gruppi = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), yAx = new THREE.Vector3(0, 1, 0), p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  for (const tipo of ['pozzo', 'banco', 'fienile']) {
    const L = lista.filter((c) => c.tipo === tipo);
    if (!L.length) continue;
    const sfera = new THREE.Sphere();
    { const b = new THREE.Box3(); for (const c of L) b.expandByPoint(p3.set(c.x, c.y, c.z)); b.getBoundingSphere(sfera); sfera.radius += tipo === 'fienile' ? 9 : 4; }
    const mesh = (vicino) => {
      const base = geometriaCurata(tipo, vicino), g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);   // attributi condivisi fra i kit
      g.setAttribute('kTinta', new THREE.InstancedBufferAttribute(new Float32Array(L.length * 3), 3));
      g.setAttribute('kVar', new THREE.InstancedBufferAttribute(new Float32Array(L.length * 3), 3));
      g.boundingSphere = base.boundingSphere;
      const im = new THREE.InstancedMesh(g, m, L.length);
      im.name = `${nome}-${tipo}-${vicino ? 'curato' : 'leggero'}`;
      im.customDepthMaterial = ombra;
      im.boundingSphere = sfera;
      im.count = 0;
      im.visible = false;
      object.add(im);
      return im;
    };
    gruppi.push({ L, vicino: mesh(true), lontano: mesh(false), stato: L.map(() => null), tri: [geometriaCurata(tipo, true), geometriaCurata(tipo, false)].map((g) => g.attributes.position.count / 3) });
  }
  const scrivi = (im, L) => {
    const T = im.geometry.attributes.kTinta, V = im.geometry.attributes.kVar;
    L.forEach((c, i) => {
      q.setFromAxisAngle(yAx, c.ry);
      im.setMatrixAt(i, m4.compose(p3.set(c.x, c.y, c.z), q, s3.set(c.sx ?? 1, c.sy ?? 1, c.sz ?? 1)));
      const t = c.tinta ?? [1, 1, 1];
      T.setXYZ(i, t[0], t[1], t[2]);
      V.setXYZ(i, c.merce ?? 0, (c.lato ?? 1) > 0 ? 1 : 0, c.strisce ? 1 : 0);
    });
    im.count = L.length;
    im.visible = L.length > 0;
    im.instanceMatrix.needsUpdate = T.needsUpdate = V.needsUpdate = true;
  };
  const iw = new THREE.Matrix4();
  /** px, pz nella Scena (NaN: tutti lontani). */
  function aggiorna(px, pz) {
    let lx = NaN, lz = NaN;
    if (Number.isFinite(px)) {
      object.updateWorldMatrix(true, false);
      p3.set(px, 0, pz).applyMatrix4(iw.copy(object.matrixWorld).invert());
      lx = p3.x; lz = p3.z;
    }
    for (const G of gruppi) {
      let cambia = false;
      const stato = G.L.map((c, i) => {
        const d = Math.hypot(c.x - lx, c.z - lz), prima = G.stato[i];
        const v = sempreVicino || (prima ? d < CURATI.vicino + CURATI.isteresi : d < CURATI.vicino - CURATI.isteresi);
        if (v !== prima) cambia = true;
        return v;
      });
      if (!cambia) continue;
      G.stato = stato;
      scrivi(G.vicino, G.L.filter((c, i) => stato[i]));
      scrivi(G.lontano, G.L.filter((c, i) => !stato[i]));
    }
  }
  aggiorna(NaN, NaN);
  const misure = () => {
    let chiamate = 0, triangoli = 0;
    for (const G of gruppi) for (const [im, t] of [[G.vicino, G.tri[0]], [G.lontano, G.tri[1]]]) if (im.visible) { chiamate++; triangoli += im.count * t; }
    return { chiamate, triangoli: Math.round(triangoli) };
  };
  return { object, aggiorna, misure, gruppi };
}

/**
 * Esempi affiancati (main.js, `&esempi=case`): in fila lungo x, per ogni tipo il modello fatto di scatole (kit senza
 * curati) a sinistra e il curato a destra; il fronte verso +z. `terreno(u, v)`: quota relativa al centro della fila.
 */
export function creaEsempiCase({ terreno = () => 0, seme = 7 } = {}) {
  const object = new THREE.Group();
  object.name = 'esempi-case';
  const fila = [
    { tipo: 'pozzo', x: -15, nuovo: -10.5 },
    { tipo: 'banco', x: -4, nuovo: 0 },
    { tipo: 'fienile', x: 7, nuovo: 19 },
  ];
  const misure = [];
  for (const F of fila) {
    const kit = creaKit({ X: (u) => u, Z: (u, v) => v, terreno: (u, v) => terreno(u + F.x, v), seme, nome: `esempio-${F.tipo}-vecchio`, contesto: 'borgo', curati: false });
    if (F.tipo === 'pozzo') kit.pozzo(0, 0);
    else if (F.tipo === 'banco') kit.banco(0, 0, 0, 1);
    else kit.edificio('fienile', { u: 0, v: 0, fu: 0, fv: 1 });
    const r = kit.chiudi();
    r.object.position.x = F.x;
    object.add(r.object);
    const n = istanzeCurate([{ tipo: F.tipo, x: F.nuovo, y: terreno(F.nuovo, 0), z: 0, ry: 0, merce: 0, lato: 1, strisce: true, tinta: MERCATO.tende[0] }],
      `esempio-${F.tipo}`, { sempreVicino: true });
    object.add(n.object);
    misure.push({ tipo: F.tipo, vecchio: { chiamate: r.misure.chiamate, triangoli: Math.round(r.misure.triangoli) }, nuovo: n.misure() });
  }
  return { object, misure };
}
