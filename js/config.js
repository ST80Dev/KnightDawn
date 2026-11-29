// Knight Dawn — configurazione globale
// Palette e costanti derivate da docs/GRAFICA.md

const PALETTE = {
  // Pergamena (mappa top-down)
  pergChiara:    '#d8c8a0',
  pergMedia:     '#c8aa6a',
  pergScura:     '#b09050',
  pergMacchia:   '#9a7a3a',
  inkLeggero:    '#7a5a2a',
  inkMedio:      '#5a3a18',
  inkScuro:      '#3a2010',
  inkNero:       '#1a0e04',

  verdeBosco:    '#2a5a18',
  verdeBoscoSc:  '#1a3a10',
  verdePalude:   '#3a5a2a',
  verdePrato:    '#9ec060',  // pianura temperata (verde chiaro brillante)
  sabbia:        '#c8a870',
  pianuraNord:   '#b09a78',  // pianura settentrionale (marrone chiaro/tundra)
  pianuraSud:    '#d4bc84',  // pianura meridionale (chiaro/secco)

  bluFiume:      '#3a6a9a',
  bluFiumeCh:    '#4a80b4',
  bluMareSc:     '#2a5078',  // righe d'onda sottili sul mare

  marrMontagna:  '#6a5a3a',
  marrMontCh:    '#7a6a48',
  neveCime:      '#e8e0d0',
  ghiaccio:      '#bcd0d8',

  rossoBandiera: '#8a1010',
  rossoBandCh:   '#aa1818',

  grigioPietra:  '#8a7a5a',
  grigioPietraSc:'#6a5a40',
  marrTetto:     '#6a3a18',

  cavMarker:     '#cc2020',

  // HUD
  hudSfondo:     '#1e1008',
  hudSfondoAlt:  '#120c04',
  hudBordo:      '#5a3a18',
  hudBordoLuce:  '#8a6030',
  hudTitolo:     '#c8a030',
  hudEvento:     '#c87020',
  hudNormale:    '#8a5a20',
  hudDim:        '#5a3a18',
  hudMorto:      '#3a2210',
};

// Tile e zoom
const TILE_BASE = 16;
const ZOOM_LEVELS = [4, 8, 16, 32]; // livelli semantici di riferimento (GRAFICA.md)

// Dimensioni del mondo (griglia di tile)
const WORLD_W = 240;
const WORLD_H = 180;

// Zoom mappa: passi discreti ravvicinati (px per tile), NON i 4 livelli
// semantici regione/zona/locale. Lo zoom è centrato sul centro camera, che
// l'utente sposta liberamente col pan.
const MAP_ZOOM_STEPS = [3, 4, 5, 6, 8, 10, 13, 16, 20, 26, 32];
const MAP_ZOOM_DEFAULT = 5; // indice → 10 px/tile

// Rendering pixel-art:
// Il canvas viene disegnato DIRETTAMENTE alle dimensioni dell'area utile del
// browser (vedi main.js) — nessun upscale/downscale che possa rovinare il
// testo. La "chunkiness" della grafica e affidata a PIXEL: tutti i primitivi
// grafici (cerchi, linee, triangoli, bordi, dithering) disegnano in blocchi
// PIXEL x PIXEL → curve e contorni "a quadrettini" visibili.
// Le dimensioni di font, pannelli, margini ecc. nelle scene passano da
// S(...) (vedi main.js) per restare proporzionate al canvas attuale.
const PIXEL = 2;

// Viaggio e fatica (docs/ESPLORAZIONE_3D.md, M5). Valori provvisori.
// Il Passo è un'unità di tempo (~3 ore). Sulla Carta la distanza si converte in Passi; nelle Scene
// la distanza consuma solo Forza, mentre il tempo segue il tempo reale (TEMPO_SCENA).
const VIAGGIO = {
  // Carta allineata alla Scena (deciso con l'utente, novembre 2026): 1 km costa lo stesso tempo di gioco di
  // persona e sulla Carta. Un Passo (3 h) è quanto si corre di persona in 18 minuti reali (corsetta 4,5 m/s,
  // TEMPO_SCENA ×10): ~4,9 km, ~37 minuti di gioco per km, ~14 km in una giornata di marcia.
  METRI_PER_PASSO:        4860,   // 4,5 m/s × 10 800 s / 10 (velCorsetta in knight3d.js: cambiarli insieme)
  METRI_PER_PASSO_CAVALLO: 9700,  // a cavallo ~2× a piedi (~20 km al giorno; il galoppo consuma il vigore)
  METRI_PER_METRO_SALITA: 6.7,    // regola tipo Naismith: 600 m di salita ≈ 1 ora ≈ 4 km in piano
  METRI_PER_FORZA_PIENA:  30000,  // 100 di Forza ≈ 30 km in piano camminando
  // Moltiplicatori di Forza al metro in piano (deciso con l'utente, 28/11/2026: un cavaliere allenato non si stanca
  // camminando; la corsetta è l'andatura di viaggio: ~9 ore di gioco di corsa continua, 14 km, costano ~47; lo scatto è la scelta cara).
  // Prima 1 / 1,5 / 3.
  // La salita pesa almeno ×1 a qualunque andatura (camminata compresa): le montagne restano faticose.
  FORZA_ANDATURA: { camminata: 0, corsetta: 1, scatto: 3 },
  RECUPERO_CAMMINATA: 1 / 3,      // camminando si recupera un terzo del riposo da fermi (~+3 Forza ogni 18 min reali)
  PASSI_SOSTA:            1,      // riposo di giorno con R: ~3 ore
  FORZA_RIPOSO_PER_PASSO: 10,     // Forza recuperata da fermi ogni Passo (3 ore) di gioco: ~3,3 l'ora
  // Vigore del cavallo nelle Scene (milestone Cavallo; deciso con l'utente il 28/11/2026: ogni andatura in sella lo
  // consuma, così nei viaggi si gestisce la resistenza del cavallo oltre alla propria). Metri per un punto di vigore:
  // il ronzino (vigore 20) va ~40 km al passo (~4,6 ore reali a 2,4 m/s), ~16 km al trotto (~33 minuti), ~5 km al galoppo (~4,6
  // minuti). Recupera solo da fermo (anche col cavaliere a terra): pieno in un Passo, 18 minuti reali. Senza cavaliere
  // in sella non si stanca. A vigore 0 solo il passo.
  METRI_PER_VIGORE: { passo: 2000, trotto: 800, galoppo: 250 },
  VIGORE_RIPOSO_PER_PASSO: 20,
};

// Tempo nelle Scene 3D: scorre col tempo reale, compresso, anche da fermi (si ferma con la pausa).
// Un solo rapporto, da fermi come in movimento, di giorno come di notte (deciso con l'utente, novembre 2026):
// dal castello al valico (~5 km, ~900 m di salita, ~20 minuti reali) passano ~3,5 ore, come per un
// escursionista vero e quasi come sulla Carta (che conta la salita: METRI_PER_METRO_SALITA). Le ore lunghe
// (riposo, notte) le decide il giocatore: R, T o la Carta.
const TEMPO_SCENA = {
  RAPPORTO_GIORNO: 10,   // 1 s reale = 10 s di gioco: un'ora canonica (3 h) ogni 18 minuti reali
  RAPPORTO_NOTTE:  10,   // uguale: di notte il tempo non corre più in fretta
};

// Seed RNG semplice (mulberry32) per texture procedurali
function mulberry32(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
