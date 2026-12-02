// Knight Dawn — siti di villaggi e luoghi speciali del mondo generato (M8, passo 1: «Siti sulla Carta»).
// Modulo ES senza grafica né DOM (regola 9): gira nel Worker dopo le rocche (luoghi.js) e scrive nella Carta, che
// finisce nella cache con VERSIONE_GENERATORE. Piano: docs/ESPLORAZIONE_3D.md, «M8 — Luoghi del mondo».
//
// Due fasi:
//   1. `aggiungiSiti` (prima delle strade): una parte delle rocche diventa monastero o città (`luogo.tipo`, mai la
//      partenza); villaggi, rovine, luoghi abbandonati, grotte, eremi, luoghi del fantastico, sentinelle e ospizi
//      dei valichi, ovili. I villaggi diventano nodi della rete delle strade (strade.js).
//   2. `completaSiti` (dopo le strade): accampamenti di mercanti e soldati lungo le strade, di briganti nei boschi.
//
// Scelta di un tipo: ogni cella della Carta (1 km) ha un punteggio dalle regole del tipo (quota, bioma, asprezza,
// acqua, distanza dalle rocche); un poco di rumore (hash) evita che vincano sempre le stesse celle; poi si prendono
// le migliori rispettando le distanze minime (dal proprio tipo e da tutti i siti già scelti). Dentro la cella il
// punto si affina sul rilievo delle Scene (quotaMondo): il più piano per villaggi ed eremi, il più alto per rovine
// e luoghi del fantastico, il più ripido (non parete) per le grotte.
// Solo operazioni dal risultato esatto (+ − × ÷, sqrt, floor) e hash su interi: uguale in ogni browser.

import { ACQUA, BIOMA } from './carta.js';
import { quotaMondo, distanzaAcqua, scavaFiumi, livelloLago, spianaLuoghi, aggiornaTerrenoBase, vicinoPalude } from './scena.js';
import { derivaSeme, hash2 } from './rumore.js';
import { distanzaDa } from './verifica.js';
import { ripianificaLuogo, dentroPoligono } from './luoghi.js';

const B = BIOMA;
const ABITABILI = [B.PIANURA, B.PIANURA_N, B.PIANURA_S, B.FORESTA, B.COLLINA];

export const SITI = {
  bordo: 4,                         // km dal bordo della Carta
  // Rocche che cambiano tipo (decisione dell'utente: monasteri e città ricavati dalle rocche, i luoghi maggiori
  // restano 30–40). Monasteri isolati e in alto; città in basso, sull'acqua (fiume, lago, costa).
  monasteri: { numero: [4, 6], distanza: 20 },
  // `classi`: solo le rocche abbastanza grandi da reggere una città (una minore in pianura sull'acqua batteva una
  // maggiore nell'interno, perché la classe pesava 1 punto su 4). `tetto`: quota oltre la quale una città non si
  // sceglie più, ma con ripiego — scelta dell'utente: «possiamo permettere anche formazione di città arroccate
  // magari fino ai 1000 m», e una città in meno si nota più di una città in alto.
  citta: { numero: [2, 4], distanza: 30, quota: 500, classi: ['casata', 'maggiore'], tetto: 1000 },
  // Tipi (quantità [min, max] per mondo; distanze minime in km dal proprio tipo, da tutti i siti, dalle rocche).
  tipi: {
    // Quantità alzate su richiesta dell'utente (M6 aveva misurato un villaggio ogni 126 km², mediana 4,9 km fra
    // l'uno e l'altro): il mondo sembrava spoglio. Con `proprio` a 4,5 km non ci stavano 300 villaggi, qualunque
    // numero si chiedesse: la distanza minima fra due villaggi è il vero limite, non il numero.
    villaggio: { numero: [250, 300], proprio: 1.8, altri: 1, rocche: 1.6, quota: [0, 1700], inQuota: 0.25 },
    mulino: { numero: [30, 50], proprio: 3, altri: 0.7, rocche: 1.2, quota: [0, 1100] },
    rovina: { numero: [15, 20], proprio: 7, altri: 2, rocche: 3, quota: [0, 2200],
      varianti: ['castello', 'torre', 'chiesa', 'villaggio'] },
    abbandonato: { numero: [10, 15], proprio: 8, altri: 2, rocche: 3, quota: [0, 1600],
      varianti: ['torre', 'maniero', 'casale'] },
    grotta: { numero: [10, 15], proprio: 7, altri: 1.5, rocche: 2, quota: [200, 2600] },
    eremo: { numero: [6, 10], proprio: 10, altri: 2, rocche: 3, quota: [300, 2000] },
    fantastico: { numero: [8, 12], proprio: 9, altri: 2, rocche: 4, quota: [0, 2400],
      varianti: ['cerchio di pietre', 'tumulo', 'albero sacro', 'rovine antiche'] },
    ovile: { perRocca: [1, 2], entro: [2, 4], sparsi: [34, 48], proprio: 1.8, altri: 1, rocche: 1.2, quota: [0, 1900] },
    accampamento: { numero: [8, 12], proprio: 8, altri: 2, rocche: 6, quota: [0, 1600],
      varianti: ['briganti', 'mercanti', 'soldati'] },
  },
  // Capanne dei pastori (decisione dell'utente: densità media, ~una ogni 2–3 km², ~1.500–2.000 per mondo; più fitte nei
  // pascoli, in collina e in montagna, rade in pianura coltivata e nel bosco fitto). Un riparo povero che si trova lungo
  // il cammino, non un luogo: niente strada, niente nodo della rete, nessun peso nelle distanze degli altri siti (si
  // mettono per ultime). `proprio`: km fra due capanne; `altri`: km dagli altri siti; `rocche`: km dalle rocche (la
  // loro campagna è coltivata). `peso`: probabilità della cella per bioma; `coltivato`: km dalla rocca entro cui la
  // pianura è campi (peso ×`campi`). Quota massima `quota` (sopra c'è solo roccia e neve).
  capanne: { proprio: 1.05, altri: 0.4, rocche: 1.5, quota: 2300, asprezza: 0.4, sposta: 90,
    peso: { collina: 0.9, montagna: 0.9, roccia: 0.35, pianura: 0.6, foresta: 0.12, sabbia: 0.2 },
    coltivato: [2, 6], campi: 0.3, sentieri: { entro: 1, per: 1.3 } },
  // Acqua del villaggio: in pianura deve essere vicinissima, in quota si allarga. I fiumi del generatore nascono dove
  // il bacino è grande, cioè in basso: sopra i 600 m solo 29 celle su 1875 hanno acqua dolce entro 400 m, e con il
  // limite di pianura la montagna restava vuota (misurato sul seme 570549). Un paese di montagna vive di sorgenti e
  // di pozzi, che la Carta non disegna, quindi il limite cresce con la quota.
  palude: { entro: 300, tipi: ['villaggio', 'ovile', 'mulino'] },   // m dalle paludi fini (scena.js, vicinoPalude)
  villaggioAcqua: 650,              // m in pianura
  villaggioAcquaMonte: 2200,        // m sopra `villaggioQuota`
  villaggioQuota: [250, 900],       // m: fra queste due quote il limite passa dall'uno all'altro
  villaggioMonti: 600,              // m: sopra, anche montagna e roccia ospitano villaggi (alpeggi), e c'è la riserva
  mulinoAcqua: 140,                 // m: oltre questa distanza dall'acqua dolce la cella non è da mulino
  // Il mulino ad acqua ha bisogno di un **corso** d'acqua, non di uno specchio: la ruota sta sulla corrente.
  // `mulinoCorso` si misura sulle polilinee dei fiumi, non sulla mappa a 125 m, perché nel 3D la ruota va messa
  // sulla riva vera. Misurato su 4 semi: con 60 m restano ~32 mulini per mondo (dentro `numero`), e spariscono
  // i mulini di solo lago (4 su 178) e quelli fino a 145 m dal corso d'acqua.
  mulinoCorso: 60,
  riempi: 5,                        // km: vuoti da riempire con i luoghi speciali avanzati
  ospizio: 0.6,                     // probabilità di un ospizio a un valico (oltre alla sentinella, se presidiato)
  rumore: 0.35,                     // peso del caso nel punteggio delle celle (0 = sempre le stesse)
  // Copertura: punteggio in più alle celle lontane dai luoghi già scelti (fino a `entro` km), per non lasciare vuoti
  // larghi (piano: nessun vuoto oltre ~10 km). Peso per tipo: i villaggi riempiono le terre abitabili, rovine e
  // luoghi del fantastico anche deserti, paludi e alture.
  copertura: { entro: 8, pesi: { villaggio: 1.5, rovina: 2.5, abbandonato: 1, grotta: 1.2, eremo: 1, fantastico: 2,
    ovile: 0.6, accampamento: 1, mulino: 0.4 } },
  villaggio: { grande: 0.4 },       // frazione dei villaggi grandi (12–20 case, pieve e locanda)
  // Sito all'asciutto sul terreno delle Scene (fuoriAcqua): sotto `mare` m è mare; `prove` candidati al più per cella;
  // cerchi dell'ingombro per tipo come [raggio m, punti, punti bagnati ammessi]. Il villaggio può toccare l'acqua al
  // margine (le case lì si scartano da sole, villaggio3d.js), non nel nucleo; i raggi sono quelli di RAGGI_SITI.
  asciutto: { mare: 0.3, prove: 12, cerchi: {
    villaggio: [[40, 8, 0], [85, 16, 3]], mulino: [], ovile: [[22, 8, 0]], capanna: [[10, 6, 0]], altro: [[30, 8, 0]] } },
};

const hashU = (a, b, seme) => hash2(a, b, seme) / 4294967296;
// k: densità della Carta (carta.densita, modalità reale: terra della regione / terra del mondo generato), così la
// densità dei siti resta quella del mondo generato anche su una regione più piccola (deciso con l'utente).
const conta = ([a, b], seme, sale, k = 1) => {
  if (k !== 1) { a = Math.round(a * k); b = Math.max(a, Math.round(b * k)); }
  return a + Math.floor(hashU(sale, 7, seme) * (b - a + 1));
};
const rampa = (v, a, b) => (v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a));     // 0 fino ad a, 1 da b
/** Quanto può stare lontano dall'acqua dolce un villaggio a quota h: poco in pianura, molto in montagna. */
export function acquaDelVillaggio(h) {
  const [q0, q1] = SITI.villaggioQuota;
  return SITI.villaggioAcqua + (SITI.villaggioAcquaMonte - SITI.villaggioAcqua) * rampa(h, q0, q1);
}
const campana = (v, a, b, c, d) => Math.min(rampa(v, a, b), 1 - rampa(v, c, d));   // 1 tra b e c

/** Campi della Carta che servono a tutti i tipi (distanze in km a celle). */
function campi(carta) {
  const { cols, rows, mare, acque, bacino, sogliaTorrente, sogliaFiume } = carta;
  const lago = (i) => acque && (acque[i] === ACQUA.LAGO || acque[i] === ACQUA.LAGO_COSTIERO);
  return {
    acqua: distanzaDa(cols, rows, (i) => !mare[i] && (bacino[i] >= sogliaTorrente || lago(i))),
    fiume: distanzaDa(cols, rows, (i) => !mare[i] && bacino[i] >= sogliaFiume),
    costa: distanzaDa(cols, rows, (i) => mare[i] || lago(i)),
    terra: (i) => !mare[i] && (!acque || acque[i] === ACQUA.TERRA) && bacino[i] < sogliaFiume,
  };
}

/** Punteggio di una cella per un tipo (−Infinity = non ammessa). Coordinate della cella e campi. */
function punteggio(tipo, carta, i, F) {
  const { quota, bioma, asprezza, temperatura, umidita } = carta;
  const h = quota[i], b = bioma[i], a = asprezza ? asprezza[i] : 0, T = SITI.tipi[tipo];
  if (h < T.quota[0] || h > T.quota[1]) return -Infinity;
  if (a > 0.5 && tipo !== 'grotta') return -Infinity;                      // pareti dei gruppi montuosi
  const abitabile = ABITABILI.includes(b);
  switch (tipo) {
    case 'villaggio': {
      // Anche nel deserto, ma solo all'acqua (oasi); in montagna e sulla roccia solo in quota (alpeggi, richiesta
      // dell'utente: «in montagna non ci sarà sempre quasi nulla»).
      const montano = (b === B.MONTAGNA || b === B.ROCCIA) && h > SITI.villaggioMonti;
      if ((!abitabile && !montano && !(b === B.SABBIA && F.acqua[i] < 1.5)) || a > 0.33) return -Infinity;
      // L'acqua si misura sulla mappa fine, al centro della cella, col limite che cresce con la quota.
      const cx = (i % carta.cols + 0.5) * carta.cella, cz = (Math.floor(i / carta.cols) + 0.5) * carta.cella;
      if (carta.acquaVicina && distanzaAcqua(carta, cx, cz, true) > acquaDelVillaggio(h) + 400) return -Infinity;
      // Vicino all'acqua, in basso, su terreno dolce. L'utente: «villaggi e borghi stavano per necessità vicino a un
      // fiume». La cella è larga 1 km, quindi qui l'acqua pesa solo per scegliere la cella: il punto dentro la cella
      // lo sceglie affinaPunto col modo 'villaggio', sulla mappa fine dell'acqua dolce.
      // La quota pesa poco, e solo in alta montagna: con la penalità che partiva da 300 m i villaggi stavano tutti
      // in pianura (mediana 160 m, il 3 % sopra i 600 m, contro il 25 % della terra abitabile) e il giocatore in
      // montagna non trovava nulla. Scelta dell'utente: giocabilità prima del realismo.
      return 1.2 * campana(F.acqua[i], 0, 0.3, 1.5, 4) + 0.35 * (1 - rampa(h, 900, 1800)) + 0.5 * (1 - rampa(a, 0, 0.33))
        + (b === B.FORESTA ? 0 : 0.3) + (montano ? -0.25 : 0)
        + 0.2 * campana(umidita ? umidita[i] : 0.5, 0.15, 0.3, 0.8, 0.95);
    }
    case 'mulino': {
      // Mulino ad acqua: sul torrente o sul fiume, mai sul mare; in basso, dove c'è gente da servire.
      if (!abitabile || a > 0.3 || F.acqua[i] > 1) return -Infinity;
      return 1.6 * (1 - rampa(F.acqua[i], 0, 1)) + 0.7 * (1 - rampa(h, 200, 1100)) + 0.4 * (1 - rampa(a, 0, 0.3));
    }
    case 'rovina':
      // ovunque, meglio in alto e lontano dalle rocche (dove nessuno le ha ricostruite)
      return 0.8 * rampa(h, 100, 1200) + 0.6 * rampa(F.rocca[i], 3, 10) + 0.3 * rampa(a, 0, 0.3);
    case 'abbandonato':
      if (!abitabile && b !== B.PALUDE) return -Infinity;
      // ai margini: colline, lontano dalle rocche ma non troppo (candidati covo, GDD §3)
      return 1.0 * campana(F.rocca[i], 3, 6, 12, 20) + 0.6 * campana(h, 100, 300, 900, 1400) + (b === B.COLLINA ? 0.4 : 0);
    case 'grotta':
      if (a > 0.7 || b === B.NEVE || b === B.GHIACCIO) return -Infinity;
      // monti e rocce, valli strette: asprezza alta (non le pareti vere), rilievo
      return 1.2 * rampa(a, 0.05, 0.45) + 0.6 * rampa(h, 300, 1500) + (b === B.ROCCIA || b === B.MONTAGNA ? 0.5 : 0);
    case 'eremo':
      if (b !== B.FORESTA && b !== B.MONTAGNA && b !== B.COLLINA && b !== B.ROCCIA) return -Infinity;
      // in alto o nel bosco, lontano da tutti
      return 0.8 * rampa(h, 400, 1400) + (b === B.FORESTA ? 0.5 : 0) + 0.8 * rampa(F.rocca[i], 4, 12);
    case 'fantastico':
      if (b === B.GHIACCIO) return -Infinity;
      // alture, brughiere (pianure fredde e umide), boschi, paludi
      return 0.7 * rampa(h, 200, 1500) + (b === B.FORESTA || b === B.PALUDE ? 0.6 : 0)
        + 0.4 * (1 - rampa(temperatura ? temperatura[i] : 10, 4, 14)) + 0.5 * rampa(F.rocca[i], 4, 12);
    case 'ovile':
      if (b !== B.PIANURA && b !== B.PIANURA_N && b !== B.PIANURA_S && b !== B.COLLINA && b !== B.MONTAGNA) return -Infinity;
      if (a > 0.3) return -Infinity;
      // pascoli: colline e alpeggi, terreno dolce
      return 0.8 * campana(h, 100, 300, 1400, 1900) + 0.5 * (1 - rampa(a, 0, 0.3)) + (b === B.COLLINA ? 0.3 : 0);
    case 'accampamento':
      if (!abitabile) return -Infinity;
      return 1;                                                            // il punteggio lo danno strade e boschi
  }
  return -Infinity;
}

/**
 * Punto del sito dentro la cella (m): griglia di quotaMondo con la pendenza ai vicini (passo 25 m).
 * modo: 'piano' (pendenza minima), 'alto' (quota massima, pendenza moderata), 'piede' (le grotte: suolo dolce davanti
 * all'imbocco e roccia ripida subito a monte), 'villaggio' (dolce e vicino all'acqua dolce), 'acqua' (il più vicino
 * possibile all'acqua dolce: i mulini).
 *
 * I due modi dell'acqua usano la mappa fine dell'acqua dolce (125 m, `distanzaAcqua` di scena.js, chiesta a M6): la cella
 * è larga 1 km, quindi sceglierla «vicino all'acqua» non bastava — il punto finiva lo stesso a mezzo chilometro dal
 * fiume. Il mare e i laghi costieri non contano: un mulino sul mare non esiste, e un villaggio sulla scogliera non ha
 * acqua da bere.
 *
 * Il punto scelto deve stare **all'asciutto sul terreno delle Scene**, con tutto il suo ingombro (`fuoriAcqua`): i
 * candidati si provano dal migliore in giù. Se nessuno va, `null` e la cella si scarta. [Segnalato dall'utente, misurato
 * su 30 semi: 155 villaggi su 8370 avevano almeno un quarto dell'area in acqua, 69 anche il centro, in tutti i semi.
 * Il controllo guardava solo la cella di 1 km della Carta, ma il lago delle Scene ne esce, e la mappa dell'acqua a
 * 125 m non conosce né la larghezza del fiume né l'ingombro del villaggio.]
 */
function affinaPunto(carta, c, r, modo, seed, tipo = '') {
  const C = carta.cella, d = 25;
  // I modi che inseguono l'acqua cercano su una griglia più fitta: con 200 m di passo il punto migliore restava
  // lontano dal fiume anche quando il fiume attraversava la cella.
  // …e cercano anche un poco FUORI dalla cella: se il fiume scorre nella cella accanto, il punto migliore dentro la
  // cella resta comunque lontano dall'acqua, e il villaggio nasce in mezzo ai campi invece che sulla riva.
  // Il piede di una parete è una fascia stretta: con 200 m di passo non la si trova quasi mai, quindi anche le grotte
  // cercano sulla griglia fitta.
  const acquoso = modo === 'villaggio' || modo === 'acqua';
  const n = acquoso || modo === 'piede' ? 9 : 5, oltre = acquoso ? 0.2 : 0;
  const p0 = -oltre + 0.5 * (1 + 2 * oltre) / n, pd = (1 + 2 * oltre) / n;
  const candidati = [];
  for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const x = (c + p0 + pd * k) * C, z = (r + p0 + pd * j) * C;
    // Cercando fuori dalla cella si finisce in mare o in un lago: la cella di partenza è terra, quella accanto no.
    // (Trovato dalla verifica: cinque semi su otto avevano un villaggio o un mulino «in acqua».)
    if (oltre) {
      const cc = Math.floor(x / C), rr = Math.floor(z / C);
      if (cc < 0 || rr < 0 || cc >= carta.cols || rr >= carta.rows) continue;
      const ci = rr * carta.cols + cc;
      if (carta.mare[ci] || (carta.acque && carta.acque[ci] !== ACQUA.TERRA)) continue;
    }
    const h = quotaMondo(carta, x, z, seed);
    let v, p;
    if (modo === 'piede') {
      // Grotta [segnalato dall'utente: imbocchi sospesi su pendii irraggiungibili]. Prima si prendeva il punto più
      // ripido della cella fino a 45°, oltre i 40° che il cavaliere sale: su 30 semi il 19 % delle grotte era oltre.
      // Ora si parte da un punto ripido e si scende lungo la massima pendenza fino al primo suolo dolce (pendenza a 6 m
      // entro `GROTTE.davanti`): lì sta l'imbocco, al piede del pendio, con la roccia alle spalle se a monte, entro
      // `GROTTE.distanza` m, il terreno sale almeno di `GROTTE.monte`.
      const piede = piedeDelPendio(carta, x, z, seed);
      if (!piede) continue;
      candidati.push({ ...piede, k: candidati.length });
      continue;
    } else {
      const gx = (quotaMondo(carta, x + d, z, seed) - quotaMondo(carta, x - d, z, seed)) / (2 * d);
      const gz = (quotaMondo(carta, x, z + d, seed) - quotaMondo(carta, x, z - d, seed)) / (2 * d);
      p = Math.sqrt(gx * gx + gz * gz);
      if (modo === 'piano') v = -p;
      else if (modo === 'alto') v = h - (p > 0.4 ? 1e4 : 0);
      else if (modo === 'villaggio') {
        const dA = distanzaAcqua(carta, x, z, true);
        v = -3 * p - 1.2 * rampa(dA, 120, 900) - (p > 0.3 || dA < 40 ? 1e4 : 0);   // sulla riva, non nel fiume
      } else if (modo === 'acqua') {
        const dA = distanzaAcqua(carta, x, z, true);
        v = -rampa(dA, 0, 300) - 0.5 * p - (p > 0.35 || dA < 12 ? 1e4 : 0);        // sulla riva, non in mezzo
      } else v = (p > 1 ? -1e4 : p);
    }
    candidati.push({ v, x, z, h, p, k: candidati.length });
  }
  candidati.sort((a, b) => b.v - a.v || a.k - b.k);
  // Le grotte senza un vero piede di parete non si mettono: meglio un'altra cella che un imbocco irraggiungibile.
  const prove = Math.min(candidati.length, SITI.asciutto.prove);
  for (let q = 0; q < prove; q++) {
    const m = candidati[q];
    if (fuoriAcqua(carta, m.x, m.z, tipo, seed)) return { x: m.x, z: m.z, quota: m.h, pendenza: m.p };
  }
  return null;
}

/**
 * Grotte (modo 'piede' di affinaPunto): pendenze come tangenti, distanze in m. `ripido`: pendenza (a 25 m) da cui si
 * parte a cercare il piede; `passo` e `passi`: discesa lungo la massima pendenza.
 */
export const GROTTE = { davanti: 0.45, monte: 0.55, distanza: 14, ripido: 0.5, passo: 4, passi: 20 };

/** Gradiente locale (differenze a ±e m) di quotaMondo. */
function gradiente(carta, x, z, seed, e) {
  return [(quotaMondo(carta, x + e, z, seed) - quotaMondo(carta, x - e, z, seed)) / (2 * e),
    (quotaMondo(carta, x, z + e, seed) - quotaMondo(carta, x, z - e, seed)) / (2 * e)];
}

/** Piede del pendio sotto il punto (x, z), se il punto è ripido e il piede ha la roccia a monte: { v, x, z, h, p }. */
function piedeDelPendio(carta, x, z, seed) {
  const G = GROTTE;
  let [gx, gz] = gradiente(carta, x, z, seed, 25);
  const p0 = Math.sqrt(gx * gx + gz * gz);
  if (p0 < G.ripido) return null;
  let ux = gx / p0, uz = gz / p0;                   // verso di monte
  for (let k = 0; k < G.passi; k++) {
    [gx, gz] = gradiente(carta, x, z, seed, 6);
    const p = Math.sqrt(gx * gx + gz * gz);
    if (p <= G.davanti) {
      // a monte: nella direzione da cui si è scesi (l'ultimo gradiente ripido), non in quella del suolo dolce
      const h = quotaMondo(carta, x, z, seed);
      const monte = (quotaMondo(carta, x + ux * G.distanza, z + uz * G.distanza, seed) - h) / G.distanza;
      return monte < G.monte ? null : { v: monte - 2 * p, x, z, h, p };
    }
    ux = gx / p; uz = gz / p;
    x -= ux * G.passo; z -= uz * G.passo;
  }
  return null;
}

const _es = { quota: 0, livello: NaN };
/** Vero se il punto del mondo è sott'acqua nelle Scene: mare (quota sotto lo zero), alveo di un fiume, lago. */
export function sottAcqua(carta, x, z, seed = derivaSeme(carta.seme, 101)) {
  const h = scavaFiumi(carta, x, z, quotaMondo(carta, x, z, seed), _es);
  if (h < SITI.asciutto.mare || !Number.isNaN(_es.livello)) return true;
  const l = livelloLago(carta, x, z);
  return l > h;                                      // NaN (nessun lago vicino) → falso
}

/**
 * Vero se il sito di tipo `tipo` con centro (x, z) sta all'asciutto: il centro e i cerchi dell'ingombro
 * (`SITI.asciutto.cerchi`, raggio e quanti punti bagnati sono ammessi). I mulini guardano solo il centro: la ruota sta
 * nella corrente per costruzione.
 */
export function fuoriAcqua(carta, x, z, tipo, seed = derivaSeme(carta.seme, 101)) {
  if (sottAcqua(carta, x, z, seed)) return false;
  // Niente villaggi, ovili e mulini dentro le paludi e sui loro margini (segnalato dall'utente).
  if (SITI.palude.tipi.includes(tipo) && vicinoPalude(carta, x, z, SITI.palude.entro)) return false;
  for (const [r, n, ammessi] of SITI.asciutto.cerchi[tipo] ?? SITI.asciutto.cerchi.altro) {
    let bagnati = 0;
    for (let k = 0; k < n; k++) {
      const a = 2 * Math.PI * k / n;
      if (sottAcqua(carta, x + r * Math.cos(a), z + r * Math.sin(a), seed) && ++bagnati > ammessi) return false;
    }
  }
  return true;
}

const MODO = { villaggio: 'villaggio', mulino: 'acqua', rovina: 'alto', abbandonato: 'alto', grotta: 'piede',
  eremo: 'piano', fantastico: 'alto', ovile: 'piano', capanna: 'piano', accampamento: 'piano', sentinella: 'alto', ospizio: 'piano' };

/** Stato della scelta: siti già presi e una griglia di secchi (5 km) per le distanze. */
function nuovoInsieme(carta, dRocche) {
  const lato = 5, gc = Math.ceil(carta.cols / lato), gr = Math.ceil(carta.rows / lato);
  const secchi = Array.from({ length: gc * gr }, () => []);
  const siti = [];
  const secchio = (x, y) => Math.min(gr - 1, Math.max(0, Math.floor(y / lato))) * gc + Math.min(gc - 1, Math.max(0, Math.floor(x / lato)));
  const { cols, rows } = carta, E = SITI.copertura.entro;
  const vuoto = Float32Array.from(dRocche, (d) => Math.min(d, E));    // km dal luogo più vicino, al più E
  return {
    siti, vuoto,
    aggiungi(s) {
      s.id = siti.length; siti.push(s);
      const x = s.x / carta.cella, y = s.z / carta.cella;
      secchi[secchio(x, y)].push(s);
      for (let r = Math.max(0, Math.floor(y - E)); r <= Math.min(rows - 1, Math.floor(y + E)); r++) {
        for (let c = Math.max(0, Math.floor(x - E)); c <= Math.min(cols - 1, Math.floor(x + E)); c++) {
          const dx = c + 0.5 - x, dy = r + 0.5 - y, d = Math.sqrt(dx * dx + dy * dy), i = r * cols + c;
          if (d < vuoto[i]) vuoto[i] = d;
        }
      }
      return s;
    },
    /** Vero se nessun sito entro `altri` km, né dello stesso tipo entro `proprio` km. */
    libero(x, y, tipo, proprio, altri) {
      const R = Math.max(proprio, altri), g0 = Math.floor((x - R) / lato), g1 = Math.floor((x + R) / lato);
      const h0 = Math.floor((y - R) / lato), h1 = Math.floor((y + R) / lato);
      for (let gy = Math.max(0, h0); gy <= Math.min(gr - 1, h1); gy++) {
        for (let gx = Math.max(0, g0); gx <= Math.min(gc - 1, g1); gx++) {
          for (const s of secchi[gy * gc + gx]) {
            const dx = s.x / carta.cella - x, dy = s.z / carta.cella - y, d2 = dx * dx + dy * dy;
            const m = s.tipo === tipo ? proprio : altri;
            if (d2 < m * m) return false;
          }
        }
      }
      return true;
    },
  };
}

/**
 * Sceglie `numero` siti di un tipo: a ogni passo la cella ammessa col punteggio più alto (regole del tipo, un poco di
 * caso, copertura dei vuoti) che rispetta le distanze. `extra(i)` aggiunge al punteggio (es. vicinanza alle strade).
 */
function scegliTipo(carta, insieme, F, tipo, numero, seme, extra = null, varianti = null, accetta = null) {
  const { cols, rows } = carta, T = SITI.tipi[tipo], bordo = SITI.bordo, sale = derivaSeme(seme, tipo.length * 131 + tipo.charCodeAt(0));
  const celle = [];
  for (let r = bordo; r < rows - bordo; r++) for (let c = bordo; c < cols - bordo; c++) {
    const i = r * cols + c;
    if (!F.terra(i) || F.rocca[i] < T.rocche) continue;
    let s = punteggio(tipo, carta, i, F);
    if (s === -Infinity) continue;
    if (extra) { const e = extra(i); if (e === -Infinity) continue; s += e; }
    celle.push({ c, r, s: s + SITI.rumore * 3 * hashU(c, r, sale) });
  }
  const presi = [], scartate = new Uint8Array(celle.length);
  const seed = derivaSeme(carta.seme, 101), w = SITI.copertura.pesi[tipo] / SITI.copertura.entro, V = insieme.vuoto;
  while (presi.length < numero) {
    let k = -1, mk = -Infinity;
    for (let q = 0; q < celle.length; q++) {
      if (scartate[q]) continue;
      const st = celle[q], v = st.s + w * V[st.r * cols + st.c];
      if (v > mk || (v === mk && (st.r < celle[k].r || (st.r === celle[k].r && st.c < celle[k].c)))) { mk = v; k = q; }
    }
    if (k < 0) break;
    scartate[k] = 1;
    const st = celle[k];
    if (!insieme.libero(st.c + 0.5, st.r + 0.5, tipo, T.proprio, T.altri)) continue;
    const p = affinaPunto(carta, st.c, st.r, MODO[tipo], seed, tipo);
    if (!p || (accetta && !accetta(p))) continue;            // il punto non va bene comunque (un mulino lontano dall'acqua)
    if (!insieme.libero(p.x / carta.cella, p.z / carta.cella, tipo, T.proprio, T.altri)) continue;
    const sito = { tipo, ...p };
    const v = varianti ?? T.varianti;
    if (v) sito.variante = v[Math.floor(hashU(st.c, st.r, sale ^ 0x9e37) * v.length)];
    presi.push(insieme.aggiungi(sito));
  }
  return presi;
}

/**
 * Distanza esatta (m) dal corso d'acqua più vicino, sui punti delle polilinee di `carta.fiumi` (celle → metri).
 * Griglia a 200 m costruita una volta: i mulini sono poche decine e il controllo guarda nove celle.
 */
function corsiDacqua(carta) {
  const P = 200, g = new Map(), C = carta.cella;
  for (const f of carta.fiumi ?? []) {
    if (f[2] < (carta.bacinoCorsi ?? 0)) continue;     // testa di un corso: un rigagnolo non muove una ruota
    for (let k = 0; k < f.length / 4; k++) {
      const x = f[k * 4] * C, z = f[k * 4 + 1] * C;
      const chiave = Math.floor(x / P) * 100003 + Math.floor(z / P);
      let a = g.get(chiave);
      if (!a) g.set(chiave, (a = []));
      a.push(x, z);
    }
  }
  return (x, z) => {
    let m = Infinity;
    const cx = Math.floor(x / P), cz = Math.floor(z / P);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = g.get((cx + i) * 100003 + (cz + j));
      if (!a) continue;
      for (let k = 0; k < a.length; k += 2) {
        const d = Math.hypot(a[k] - x, a[k + 1] - z);
        if (d < m) m = d;
      }
    }
    return m;
  };
}

/** Distanza (km) dalla rocca più vicina, per cella (le rocche di ogni tipo). */
function distanzaRocche(carta) {
  const { cols, rows, cella } = carta, celle = new Set();
  for (const l of carta.luoghi ?? []) celle.add(Math.floor(l.z / cella) * cols + Math.floor(l.x / cella));
  return distanzaDa(cols, rows, (i) => celle.has(i));
}

/** Monasteri e città dalle rocche (mai la partenza): cambia `luogo.tipo`. */
function classiRocche(carta, F, seme) {
  const L = carta.luoghi ?? [], { cols, cella, quota } = carta;
  for (const l of L) l.tipo = 'rocca';
  if (carta.reale?.luoghiVeri) return classiVere(carta, L);
  const altri = L.filter((l) => !l.partenza);
  const km = (a, b) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z)) / cella;
  const cellaDi = (l) => Math.floor(l.z / cella) * cols + Math.floor(l.x / cella);
  // Città: in basso, sull'acqua (fiume o costa), le classi grandi prima (il borgo è già il più largo).
  // `citta: 1` tiene in piedi la riga se un giorno `pesoClasse` viene letto su un luogo già promosso: chi ricalcola le
  // misure di una città può scriverle `classe = 'citta'`, e un `undefined` qui diventerebbe un NaN silenzioso.
  const pesoClasse = { maggiore: 1, casata: 0.5, minore: 0, citta: 1 };
  const C = SITI.citta;
  const perCitta = altri.filter((l) => C.classi.includes(l.classe)).map((l) => {
    const i = cellaDi(l);
    return { l, q: l.quota ?? quota[i],
      s: 1.5 * (1 - rampa(quota[i], 100, C.quota)) + 1.2 * (1 - rampa(Math.min(F.fiume[i], F.costa[i]), 1, 6))
        + pesoClasse[l.classe] + 0.3 * hashU(l.id, 3, seme) };
  }).sort((a, b) => b.s - a.s || a.l.id - b.l.id);
  const nC = conta(C.numero, seme, 11, carta.densita), citta = [];
  let cittaScartate = 0;                            // candidati saltati perché il terreno non regge il borgo grande
  // Due passate: prima i candidati sotto il tetto, poi — solo se non bastano — quelli sopra, nello stesso ordine di
  // punteggio. Così il tetto non costa città: le riduce soltanto quando c'è di meglio in basso.
  for (const alti of [false, true]) {
    for (const { l, q } of perCitta) {
      if (citta.length >= nC) break;
      if ((q > C.tetto) !== alti) continue;
      if (!citta.every((c) => km(c, l) >= C.distanza)) continue;
      // Una città è più grande di qualunque rocca (richiesta dell'utente): si rifanno i piani con la classe `citta`
      // (js/mondo/luoghi.js). Dove il terreno non regge il borgo più grande si salta il candidato e si prova il
      // successivo, così non esistono città piccole.
      if (!ripianificaLuogo(carta, l, 'citta')) { cittaScartate++; continue; }
      l.tipo = 'citta';
      citta.push(l);
    }
  }
  // Monasteri: isolati e in alto (dominanza, quota, lontano dalle altre rocche), le classi piccole prima.
  const nM = conta(SITI.monasteri.numero, seme, 13, carta.densita), monasteri = [];
  const isolamento = (l) => Math.min(...L.filter((o) => o !== l).map((o) => km(o, l)));
  const perMonastero = altri.filter((l) => l.tipo === 'rocca').map((l) => ({ l,
    s: rampa(l.quota, 200, 1200) + 0.5 * rampa(l.dominanza ?? 0, 15, 150) + 0.6 * rampa(isolamento(l), 10, 20)
      + (1 - pesoClasse[l.classe]) * 0.5 + (l.carattere === 'altura' ? 0.3 : 0) + 0.3 * hashU(l.id, 5, seme),
  })).sort((a, b) => b.s - a.s || a.l.id - b.l.id);
  for (const { l } of perMonastero) {
    if (monasteri.length >= nM) break;
    if (monasteri.every((m) => km(m, l) >= SITI.monasteri.distanza)) { l.tipo = 'monastero'; portaMonastero(carta, l); monasteri.push(l); }
  }
  return { citta: citta.length, cittaScartate, monasteri: monasteri.length };
}

/**
 * Porta del monastero (segnalato dall'utente: la strada si fermava molto prima delle mura e l'ingresso restava sospeso
 * sul pendio). Il monastero sta sul piano della rocca (js/3d/villaggio3d.js) e il borgo non c'è: la porta del borgo, dove
 * arrivava la strada, stava 40–150 m più in là e più in basso. Qui la porta passa sul contorno del piano della rocca, sul
 * lato con il terreno fuori più vicino alla quota del piano e il più dolce (mai verso il terrazzo del borgo, che è l'orto
 * grande, 4–17 m più in basso): la rete delle strade ci arriva e la strada fa rampa e spianata come alle porte dei
 * borghi (js/mondo/strade.js, rampaPorta). `luogo.portaBorgo` conserva quella di prima.
 */
export const PORTA_MONASTERO = { lato: 10, fuori: [6, 12, 20, 30], peso: 2,
  rampa: { sporgenza: 1, minima: 4, massima: 30, pendenza: 0.1, ripida: 0.14, larghezza: 7, scarpa: 15 } };
function portaMonastero(carta, l) {
  const R = l.piani?.[0], B = l.piani?.[1], P = R?.poligono;
  if (!P || P.length < 3) return;
  const es = { quota: 0, livello: NaN };
  const terra = (x, z) => spianaLuoghi(carta, x, z, scavaFiumi(carta, x, z, quotaMondo(carta, x, z), es));
  let cx = 0, cz = 0;
  for (const [x, z] of P) { cx += x; cz += z; }
  cx /= P.length; cz /= P.length;
  const K = PORTA_MONASTERO;
  let best = null;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], lx = b[0] - a[0], lz = b[1] - a[1], ll = Math.hypot(lx, lz);
    if (ll < K.lato) continue;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    let nx = lz / ll, nz = -lx / ll;
    if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
    if (B?.poligono && dentroPoligono(B.poligono, mx + nx * 12, mz + nz * 12)) continue;   // verso il terrazzo del borgo
    if (!Number.isNaN(livelloLago(carta, mx + nx * 12, mz + nz * 12))) continue;
    // Salto fra il piano e il terreno davanti, a più distanze (la rampa deve arrivare a terra presto e dolce).
    let costo = 0;
    for (const d of K.fuori) costo += Math.abs(R.q - terra(mx + nx * d, mz + nz * d)) / d;
    costo = Math.abs(R.q - terra(mx + nx * K.fuori[0], mz + nz * K.fuori[0])) + K.peso * costo;
    if (!best || costo < best.costo) best = { costo, x: mx, z: mz, nx, nz, salto: Math.abs(R.q - terra(mx + nx * 10, mz + nz * 10)) };
  }
  if (!best) return;
  l.portaBorgo = l.porta;
  l.porta = { x: best.x, z: best.z, nx: best.nx, nz: best.nz, salto: best.salto, monastero: true };
  // Rampa d'ingresso in asse (come le rampe dei borghi, luoghi.js: un pezzo di piano 'rampa', che vince su scarpate e
  // terrazzi vicini): dalla soglia al terreno al più al 10 % (14 % se non arriva entro la lunghezza massima).
  const A = K.rampa, x0 = best.x + best.nx * A.sporgenza, z0 = best.z + best.nz * A.sporgenza;
  let Lr = A.massima, qf = terra(x0 + best.nx * Lr, z0 + best.nz * Lr);
  for (let L = A.minima; L <= A.massima; L += 1) {
    const qt = terra(x0 + best.nx * L, z0 + best.nz * L);
    if (Math.abs(R.q - qt) / L <= A.pendenza) { Lr = L; qf = qt; break; }
  }
  if (Math.abs(R.q - qf) / Lr > A.ripida) qf = R.q + Math.sign(qf - R.q) * A.ripida * Lr;
  const cxr = x0 + best.nx * Lr / 2, czr = z0 + best.nz * Lr / 2;
  l.piani.push({ tipo: 'rampa', parte: 'tratto', cx: cxr, cz: czr, ux: best.nx, uz: best.nz, a: Lr / 2 + A.sporgenza / 2, b: A.larghezza / 2 + 0.5,
    r: 0, q: (R.q + qf) / 2, s: A.scarpa, griglia: { nu: 2, nv: 2, h: [R.q, qf, R.q, qf] }, monastero: true });
  l.porta.rampa = { lunghezza: Lr, quota: qf };
  l.raggioPiani = Math.max(l.raggioPiani ?? 0, Math.hypot(cxr - l.x, czr - l.z) + Lr / 2 + A.scarpa + A.larghezza);
  aggiornaTerrenoBase(carta, cxr, czr, Lr / 2 + A.scarpa + 40);
}

/**
 * Modalità reale: città e monasteri sono i luoghi veri che lo erano (luoghi.js, scegliLuoghiVeri: `destinazione`). Una
 * città il cui terreno non regge il borgo più grande resta una rocca, con il suo nome.
 */
function classiVere(carta, L) {
  let citta = 0, cittaScartate = 0, monasteri = 0;
  for (const l of L) {
    if (l.destinazione === 'citta' && !l.partenza) {
      if (ripianificaLuogo(carta, l, 'citta')) { l.tipo = 'citta'; citta++; } else cittaScartate++;
    } else if (l.destinazione === 'monastero' && !l.partenza) { l.tipo = 'monastero'; monasteri++; }
  }
  return { citta, cittaScartate, monasteri };
}

/**
 * Modalità reale: prima di quelli del generatore, i villaggi nei comuni veri (sul colle, come i borghi del Montefeltro:
 * deciso con l'utente) e le rovine dei castelli veri rimasti fuori dai luoghi (luoghi.js: carta.rovineVere). Ritorna
 * quanti ne ha messi per tipo, da togliere ai conteggi del generatore.
 */
function sitiVeri(carta, insieme, F, seed) {
  const V = carta.reale.luoghiVeri, C = carta.cella, fatti = { villaggio: 0, rovina: 0 };
  const lontanoDaiLuoghi = (o, km) => (carta.luoghi ?? []).every((l) => Math.hypot(l.x - o.x, l.z - o.z) / C >= km);
  for (const o of V.villaggi) {
    const c = Math.floor(o.x / C), r = Math.floor(o.z / C), i = r * carta.cols + c;
    if (c < 0 || r < 0 || c >= carta.cols || r >= carta.rows || !F.terra(i) || !lontanoDaiLuoghi(o, 1.5)) continue;
    if (!insieme.libero(o.x / C, o.z / C, 'villaggio', 1.2, 0.6)) continue;
    const p = affinaPunto(carta, c, r, 'alto', seed, 'villaggio');
    if (!p) continue;
    insieme.aggiungi({ tipo: 'villaggio', ...p, nome: o.nome, vero: o.id || o.nome, dimensione: 'villaggio' });
    fatti.villaggio++;
  }
  for (const o of carta.rovineVere ?? []) {
    const c = Math.floor(o.x / C), r = Math.floor(o.z / C), i = r * carta.cols + c;
    if (c < 0 || r < 0 || c >= carta.cols || r >= carta.rows || !F.terra(i) || !lontanoDaiLuoghi(o, 1)) continue;
    if (!insieme.libero(o.x / C, o.z / C, 'rovina', 1.2, 0.5)) continue;
    const p = affinaPunto(carta, c, r, 'alto', seed, 'rovina');
    if (!p) continue;
    insieme.aggiungi({ tipo: 'rovina', ...p, nome: o.nome, variante: /torre/i.test(o.nome) ? 'torre' : 'castello' });
    fatti.rovina++;
  }
  return fatti;
}

/** Prima delle strade: classi delle rocche, villaggi e luoghi speciali. Scrive `carta.siti`. */
export function aggiungiSiti(carta) {
  // Teste dei corsi (scena.js, TESTE_SITI): mentre si scelgono i siti non esistono, così i siti restano quelli di prima.
  carta.senzaTeste = true;
  try { return _aggiungiSiti(carta); } finally { delete carta.senzaTeste; }
}
function _aggiungiSiti(carta) {
  const t0 = performance.now();
  const seme = derivaSeme(carta.seme, 1801);
  const F = campi(carta);
  F.rocca = distanzaRocche(carta);
  const classi = classiRocche(carta, F, seme);
  const insieme = nuovoInsieme(carta, F.rocca);     // le rocche contano per la copertura, non sono siti
  const T = SITI.tipi;
  // Ovili vicino ai castelli (la Veglia: «scacciare i lupi dall'ovile»), prima di tutto il resto.
  const seed = derivaSeme(carta.seme, 101);
  for (const l of carta.luoghi ?? []) {
    if (l.tipo !== 'rocca') continue;
    const quanti = conta(T.ovile.perRocca, seme, 100 + l.id);
    let fatti = 0;
    for (let k = 0; k < 16 && fatti < quanti; k++) {
      // direzioni da un hash (niente trigonometria): punto su un quadrato e normalizzato
      const ux = hashU(l.id, k, seme ^ 0x51) * 2 - 1, uz = hashU(l.id, k, seme ^ 0x93) * 2 - 1, n = Math.sqrt(ux * ux + uz * uz);
      if (n < 0.2 || n > 1) continue;
      const d = (T.ovile.entro[0] + hashU(l.id, k, seme ^ 0x77) * (T.ovile.entro[1] - T.ovile.entro[0])) * carta.cella;
      const x = l.x + ux / n * d, z = l.z + uz / n * d, c = Math.floor(x / carta.cella), r = Math.floor(z / carta.cella);
      if (c < SITI.bordo || r < SITI.bordo || c >= carta.cols - SITI.bordo || r >= carta.rows - SITI.bordo) continue;
      const i = r * carta.cols + c;
      if (!F.terra(i) || punteggio('ovile', carta, i, F) === -Infinity) continue;
      if (!insieme.libero(c + 0.5, r + 0.5, 'ovile', T.ovile.proprio, T.ovile.altri)) continue;
      const p = affinaPunto(carta, c, r, 'piano', seed, 'ovile');
      if (!p) continue;
      insieme.aggiungi({ tipo: 'ovile', ...p, rocca: l.id });
      fatti++;
    }
  }
  const veri = carta.reale?.luoghiVeri ? sitiVeri(carta, insieme, F, seed) : { villaggio: 0, rovina: 0 };
  // Un villaggio senza acqua dolce a portata non si scarta subito: la cella si scarta e se ne prova un'altra. Senza
  // questo filtro un villaggio su tre restava oltre 600 m dall'acqua (richiesta dell'utente: «stavano per necessità
  // vicino a un fiume»).
  // Una parte dei villaggi è riservata alla terra alta e si sceglie PRIMA. Senza la riserva la montagna restava
  // vuota comunque: le celle di pianura vincono sempre il punteggio, e i 250–300 posti finivano tutti là (misurato:
  // il 3 % dei villaggi sopra i 600 m, contro il 25 % della terra). Richiesta dell'utente: giocabilità prima del
  // realismo, «in montagna non ci sarà sempre quasi nulla».
  const nVil = Math.max(0, conta(T.villaggio.numero, seme, 21, carta.densita) - veri.villaggio);
  const nAlti = Math.round(nVil * T.villaggio.inQuota);
  const acquaOk = (p) => distanzaAcqua(carta, p.x, p.z, true) <= acquaDelVillaggio(p.quota);
  scegliTipo(carta, insieme, F, 'villaggio', nAlti, seme,
    (i) => (carta.quota[i] > SITI.villaggioMonti ? 0 : -Infinity), null, acquaOk);
  const fatti = insieme.siti.filter((s) => s.tipo === 'villaggio').length - veri.villaggio;
  scegliTipo(carta, insieme, F, 'villaggio', nVil - fatti, seme, null, null, acquaOk);
  // Un mulino lontano dall'acqua non è un mulino: se il punto migliore della cella non ce l'ha, la cella si scarta.
  // Due controlli: la mappa a 125 m (grossolana, scarta subito) e poi il corso d'acqua vero, perché la ruota deve
  // stare sulla corrente e non sulla riva di un lago.
  const corso = corsiDacqua(carta);
  scegliTipo(carta, insieme, F, 'mulino', conta(T.mulino.numero, seme, 23, carta.densita), seme, null, null,
    (p) => distanzaAcqua(carta, p.x, p.z, true) <= SITI.mulinoAcqua && corso(p.x, p.z) <= SITI.mulinoCorso);
  // Valichi: sentinella dove c'è il presidio, a volte un ospizio sul passo.
  for (const v of carta.valichi ?? []) {
    const c = Math.floor(v.x), r = Math.floor(v.y);
    const pS = v.presidio ? affinaPunto(carta, c, r, 'alto', seed, 'sentinella') : null;
    if (pS) insieme.aggiungi({ tipo: 'sentinella', ...pS, valico: v.id });
    const pO = hashU(v.id, 17, seme) < SITI.ospizio ? affinaPunto(carta, c, r, 'piano', seed, 'ospizio') : null;
    if (pO) insieme.aggiungi({ tipo: 'ospizio', ...pO, valico: v.id });
  }
  for (const tipo of ['rovina', 'grotta', 'eremo', 'fantastico', 'abbandonato']) {
    scegliTipo(carta, insieme, F, tipo, conta(T[tipo].numero, seme, 30 + tipo.length, carta.densita) - (veri[tipo] ?? 0), seme);
  }
  scegliTipo(carta, insieme, F, 'ovile', conta(T.ovile.sparsi, seme, 41, carta.densita), seme);
  // Riempimento: dove resta un vuoto (oltre `SITI.riempi` km dal luogo più vicino) i luoghi speciali salgono fino al
  // massimo della loro quantità.
  for (const tipo of ['rovina', 'fantastico', 'abbandonato', 'grotta', 'eremo']) {
    const ora = insieme.siti.filter((s) => s.tipo === tipo).length;
    scegliTipo(carta, insieme, F, tipo, Math.round(T[tipo].numero[1] * (carta.densita ?? 1)) - ora, seme ^ 0x7f4a, (i) => (insieme.vuoto[i] > SITI.riempi ? 0 : -Infinity));
  }
  // Villaggi grandi (pieve e locanda): i più vicini all'acqua e in basso, per punteggio.
  const villaggi = insieme.siti.filter((s) => s.tipo === 'villaggio');
  const nG = Math.round(villaggi.length * SITI.villaggio.grande);
  // (nei comuni veri il villaggio è sempre grande: lo resta, e conta fra i grandi)
  const veriGrandi = villaggi.filter((s) => s.vero).length;
  [...villaggi].filter((s) => !s.vero).sort((a, b) => a.quota - b.quota || a.id - b.id)
    .forEach((s, k) => { s.dimensione = k < nG - veriGrandi ? 'villaggio' : 'frazione'; });
  carta.siti = insieme.siti;
  carta._insiemeSiti = insieme;                      // per completaSiti (non va in cache: lo toglie completaSiti)
  carta._campiSiti = F;
  const ms = performance.now() - t0;
  if (carta.statistiche) carta.statistiche.siti = { classi, ms };
  return carta;
}

/** Dopo le strade: accampamenti (mercanti e soldati lungo le strade, briganti nei boschi lontani). */
export function completaSiti(carta) {
  // Teste dei corsi (scena.js, TESTE_SITI): mentre si scelgono i siti non esistono, così i siti restano quelli di prima.
  carta.senzaTeste = true;
  try { return _completaSiti(carta); } finally { delete carta.senzaTeste; }
}
function _completaSiti(carta) {
  const t0 = performance.now();
  const insieme = carta._insiemeSiti, F = carta._campiSiti;
  delete carta._insiemeSiti; delete carta._campiSiti;
  if (!insieme) return carta;
  const seme = derivaSeme(carta.seme, 1801), { cols, rows } = carta;
  const strada = new Uint8Array(cols * rows);
  for (const a of carta.strade?.archi ?? []) {
    for (let s = 0; s < a.x.length; s++) strada[Math.floor(a.y[s]) * cols + Math.floor(a.x[s])] = 1;
  }
  const dStrada = distanzaDa(cols, rows, (i) => strada[i] === 1);
  const n = conta(SITI.tipi.accampamento.numero, seme, 51, carta.densita);
  const nBriganti = Math.round(n * 0.4);
  scegliTipo(carta, insieme, F, 'accampamento', nBriganti, seme, (i) => (carta.bioma[i] === B.FORESTA && dStrada[i] >= 2 ? 1 + rampa(F.rocca[i], 6, 14) : -Infinity), ['briganti']);
  scegliTipo(carta, insieme, F, 'accampamento', n - nBriganti, seme ^ 0x2545, (i) => (dStrada[i] < 0.5 ? 1 : -Infinity), ['mercanti', 'soldati']);
  aggiungiCapanne(carta, insieme, F, seme);
  if (carta.statistiche?.siti) {
    const conti = {};
    for (const s of carta.siti) conti[s.tipo] = (conti[s.tipo] ?? 0) + 1;
    carta.statistiche.siti.conti = conti;
    carta.statistiche.siti.ms += performance.now() - t0;
  }
  return carta;
}

/**
 * Capanne dei pastori (SITI.capanne), dopo tutti gli altri siti: le celle in un ordine dal caso (hash), ognuna presa
 * con la probabilità del suo bioma se nessuna capanna sta entro `proprio` km e nessun altro sito entro `altri`; il punto
 * nella cella è il più piano all'asciutto (affinaPunto). Lineare nelle celle: niente ricerca del massimo a ogni passo
 * come in scegliTipo, che con ~2.000 siti costerebbe decine di milioni di confronti.
 */
function aggiungiCapanne(carta, insieme, F, seme) {
  const K = SITI.capanne, { cols, rows, quota, bioma, asprezza } = carta, bordo = SITI.bordo;
  const sale = derivaSeme(seme, 7717), seed = derivaSeme(carta.seme, 101);
  const pesoBioma = (b) => (b === B.COLLINA ? K.peso.collina : b === B.MONTAGNA ? K.peso.montagna : b === B.ROCCIA ? K.peso.roccia
    : b === B.PIANURA || b === B.PIANURA_N || b === B.PIANURA_S ? K.peso.pianura : b === B.FORESTA ? K.peso.foresta
      : b === B.SABBIA ? K.peso.sabbia : 0);
  // Vicino ai sentieri e alle mulattiere (le vie dei pastori) un poco più fitte: ×`sentieri.per` entro `sentieri.entro` km.
  const sentiero = new Uint8Array(cols * rows);
  for (const a of carta.strade?.archi ?? []) {
    if (a.classe !== 'sentiero' && a.classe !== 'mulattiera') continue;
    for (let s = 0; s < a.x.length; s++) sentiero[Math.floor(a.y[s]) * cols + Math.floor(a.x[s])] = 1;
  }
  const dSentiero = distanzaDa(cols, rows, (i) => sentiero[i] === 1);
  const celle = [];
  for (let r = bordo; r < rows - bordo; r++) for (let c = bordo; c < cols - bordo; c++) {
    const i = r * cols + c;
    if (!F.terra(i) || F.rocca[i] < K.rocche || quota[i] > K.quota || (asprezza && asprezza[i] > K.asprezza)) continue;
    let p = pesoBioma(bioma[i]) * (dSentiero[i] <= K.sentieri.entro ? K.sentieri.per : 1);
    if (p > 0 && (bioma[i] === B.PIANURA || bioma[i] === B.PIANURA_N || bioma[i] === B.PIANURA_S)) {
      p *= K.campi + (1 - K.campi) * rampa(F.rocca[i], K.coltivato[0], K.coltivato[1]);    // campagna coltivata: poche
    }
    if (p > 0 && hashU(c, r, sale) < p) celle.push({ c, r, o: hashU(c, r, sale ^ 0x5bd1e995) });
  }
  celle.sort((a, b) => a.o - b.o || a.r - b.r || a.c - b.c);
  // Distanze: fra capanne `proprio`, dagli altri siti `altri` (libero usa `proprio` per il proprio tipo).
  for (const { c, r } of celle) {
    if (!insieme.libero(c + 0.5, r + 0.5, 'capanna', K.proprio * 0.7, K.altri)) continue;     // scarto rapido
    let p = affinaPunto(carta, c, r, 'piano', seed, 'capanna');
    if (!p || p.pendenza > 0.25) continue;
    // affinaPunto prova i punti di una griglia di 200 m: un poco di caso (±`sposta` m) toglie il reticolo, se il punto
    // spostato resta all'asciutto e dolce.
    const x = p.x + (hashU(c, r, sale ^ 0x27d4eb2f) * 2 - 1) * K.sposta, z = p.z + (hashU(c, r, sale ^ 0x165667b1) * 2 - 1) * K.sposta;
    const d = 10, h = quotaMondo(carta, x, z, seed);
    const gx = (quotaMondo(carta, x + d, z, seed) - quotaMondo(carta, x - d, z, seed)) / (2 * d);
    const gz = (quotaMondo(carta, x, z + d, seed) - quotaMondo(carta, x, z - d, seed)) / (2 * d);
    const pend = Math.sqrt(gx * gx + gz * gz);
    if (pend <= 0.25 && fuoriAcqua(carta, x, z, 'capanna', seed)) p = { x, z, quota: h, pendenza: pend };
    if (!insieme.libero(p.x / carta.cella, p.z / carta.cella, 'capanna', K.proprio, K.altri)) continue;
    insieme.aggiungi({ tipo: 'capanna', ...p });
  }
}

/**
 * Raggio d'ingombro (m) di un sito attorno al suo centro: quanto spazio occupano le sue costruzioni (M8, passo 2). Serve
 * per decidere in quale blocco costruirlo (main.js) e per tenere fuori gli alberi (villaggio3d.js, pianoDelSito).
 */
export const RAGGI_SITI = { frazione: 55, villaggio: 85, ovile: 22, capanna: 14, altro: 30 };
export function raggioSito(s) {
  if (s.tipo === 'villaggio') return s.dimensione === 'villaggio' ? RAGGI_SITI.villaggio : RAGGI_SITI.frazione;
  return RAGGI_SITI[s.tipo] ?? RAGGI_SITI.altro;
}

/**
 * Clima di un luogo per lo stile delle case (richiesta dell'utente: villaggi, case isolate e borghi diversi secondo il
 * clima): 'freddo', 'temperato' o 'caldo', dalla temperatura media annua (°C), dall'umidità e dal bioma della cella.
 *
 * Il tetto piatto a terrazza e l'intonaco chiaro vogliono un clima SECCO, non soltanto caldo: con la sola temperatura
 * un borgo in piena foresta a 15 °C prendeva le case da zona arida. Perciò «caldo» chiede poca umidità, e la foresta e
 * la palude (dove piove) non lo sono mai. Misure sui luoghi di cinque semi: sabbia U 0,22–0,31 e T 14–18,5 °C; foresta
 * U 0,36–0,62 anche calda; pianura meridionale T ≈ 17 °C, U 0,33–0,41. Risultato: ~30 % freddo, ~10 % caldo.
 */
export const CLIMI = { freddo: 0.5, caldo: 12, secco: 0.34 };
export function climaDelLuogo(carta, x, z) {
  const c = Math.min(carta.cols - 1, Math.max(0, Math.floor(x / carta.cella)));
  const r = Math.min(carta.rows - 1, Math.max(0, Math.floor(z / carta.cella)));
  const i = r * carta.cols + c, b = carta.bioma?.[i], t = carta.temperatura?.[i] ?? 8;
  const u = carta.umidita?.[i] ?? 0.5;
  if (b === BIOMA.NEVE || b === BIOMA.GHIACCIO || b === BIOMA.PIANURA_N || t <= CLIMI.freddo) return 'freddo';
  if (b === BIOMA.FORESTA || b === BIOMA.PALUDE) return 'temperato';
  if (b === BIOMA.SABBIA || b === BIOMA.PIANURA_S) return 'caldo';
  return t >= CLIMI.caldo && u <= CLIMI.secco ? 'caldo' : 'temperato';
}

/**
 * Ambiente del luogo per il piede delle mura (muschio, fascia di terra, piante: PIEDE_MURA in js/3d/edifici3d.js):
 * 'bosco' (foresta, palude), 'monte' (montagna, roccia, o sopra `ALTO_MONTE` m), 'freddo' (neve, ghiaccio, pianura
 * settentrionale, sotto zero), 'secco' (sabbia, pianura meridionale, caldo e asciutto), altrimenti 'prato'.
 */
const ALTO_MONTE = 1100;
export function ambienteDelLuogo(carta, x, z, quota = 0) {
  const c = Math.min(carta.cols - 1, Math.max(0, Math.floor(x / carta.cella)));
  const r = Math.min(carta.rows - 1, Math.max(0, Math.floor(z / carta.cella)));
  const i = r * carta.cols + c, b = carta.bioma?.[i], t = carta.temperatura?.[i] ?? 8, u = carta.umidita?.[i] ?? 0.5;
  if (b === BIOMA.MONTAGNA || b === BIOMA.ROCCIA || quota >= ALTO_MONTE) return 'monte';
  if (b === BIOMA.NEVE || b === BIOMA.GHIACCIO || b === BIOMA.PIANURA_N || t <= 0) return 'freddo';
  if (b === BIOMA.SABBIA || b === BIOMA.PIANURA_S || (t >= CLIMI.caldo && u <= CLIMI.secco)) return 'secco';
  if (b === BIOMA.FORESTA || b === BIOMA.PALUDE) return 'bosco';
  return 'prato';
}

/** Nome leggibile per la Carta e per F3. */
export const NOMI_SITI = {
  villaggio: 'villaggio', rovina: 'rovine', abbandonato: 'luogo abbandonato', grotta: 'grotta', eremo: 'eremo',
  fantastico: 'luogo del fantastico', ovile: 'ovile', accampamento: 'accampamento', sentinella: 'torre di sentinella',
  ospizio: 'ospizio', monastero: 'monastero', citta: 'città', rocca: 'rocca', mulino: 'mulino', capanna: 'capanna di pastori',
};

/**
 * Verifica dei siti (automatica, su più semi): quantità per tipo, nessun sito in acqua, vuoti. Per ogni cella di
 * terra percorribile la distanza dal luogo più vicino (rocche e siti); il vuoto è il doppio. Le celle sopra
 * `quotaVuoto` m e le pareti non contano (lassù il mondo è vuoto per natura).
 * Limiti [misurati su 10 semi, novembre 2026]: il piano chiedeva nessun vuoto oltre ~10 km, ma con ~230 luoghi su
 * ~10.000 km² (uno ogni ~6,5 km) restano sempre poche celle più lontane: si chiede che quelle oltre `oltre` km
 * siano al più `frazione` e che nessuna superi `vuoto` km (vuoto di 2 × `vuoto` km).
 */
export function verificaSiti(carta, limiti = { vuoto: 9, oltre: 6, frazione: 0.01, quotaVuoto: 1800 }) {
  const S = carta.siti, errori = [];
  if (!S) return { ok: false, testo: 'Carta senza siti', errori: ['Carta senza siti'] };
  const { cols, rows, cella, mare, acque, quota, asprezza } = carta;
  const conti = {};
  for (const s of S) {
    conti[s.tipo] = (conti[s.tipo] ?? 0) + 1;
    const i = Math.floor(s.z / cella) * cols + Math.floor(s.x / cella);
    if (mare[i] || (acque && acque[i] !== ACQUA.TERRA)) errori.push(`${NOMI_SITI[s.tipo]} ${s.id} in acqua`);
  }
  for (const [tipo, T] of Object.entries(SITI.tipi)) {
    if (!T.numero) continue;
    const n = conti[tipo] ?? 0;
    const k = carta.densita ?? 1, a = Math.round(T.numero[0] * k), b = Math.round(T.numero[1] * k);
    if (n < a * 0.75) errori.push(`${NOMI_SITI[tipo]}: ${n} (attesi ${a}–${b})`);
  }
  const celle = new Set();
  // I vuoti si misurano sui luoghi veri: le capanne (una ogni 2–3 km²) li nasconderebbero tutti.
  for (const s of [...S.filter((s) => s.tipo !== 'capanna'), ...(carta.luoghi ?? [])]) celle.add(Math.floor(s.z / cella) * cols + Math.floor(s.x / cella));
  const d = distanzaDa(cols, rows, (i) => celle.has(i));
  let vuoto = 0, oltre = 0, contate = 0;
  const bordo = SITI.bordo;
  for (let r = bordo; r < rows - bordo; r++) for (let c = bordo; c < cols - bordo; c++) {
    const i = r * cols + c;
    if (mare[i] || (acque && acque[i] !== ACQUA.TERRA) || quota[i] > limiti.quotaVuoto || (asprezza && asprezza[i] > 0.5)) continue;
    contate++;
    if (d[i] > vuoto) vuoto = d[i];
    if (d[i] > limiti.oltre) oltre++;
  }
  const frazione = oltre / Math.max(1, contate);
  if (vuoto > limiti.vuoto || frazione > limiti.frazione) {
    errori.push(`vuoto di ${(2 * vuoto).toFixed(0)} km (${(100 * frazione).toFixed(1)} % delle celle oltre ${limiti.oltre} km)`);
  }
  // Villaggi e mulini devono stare sull'acqua dolce (richiesta dell'utente). Si misura sul punto, non sulla cella.
  let lontani = 0, vill = 0, mulLontani = 0;
  const corso = corsiDacqua(carta);
  if (carta.acquaVicina) {
    for (const s of S) {
      // (i villaggi nei comuni veri stanno dove sono, spesso sul colle: non contano)
      if (s.tipo === 'villaggio' && !s.vero) { vill++; if (distanzaAcqua(carta, s.x, s.z, true) > acquaDelVillaggio(s.quota) + 200) lontani++; }
      else if (s.tipo === 'mulino' && corso(s.x, s.z) > SITI.mulinoCorso + 10) mulLontani++;
    }
    if (vill && lontani / vill > 0.12) errori.push(`villaggi lontani dall'acqua: ${(100 * lontani / vill).toFixed(0)} %`);
    if (mulLontani) errori.push(`mulini lontani dall'acqua: ${mulLontani}`);
  }
  // Ingombro all'asciutto sul terreno delle Scene (la regola di affinaPunto), e grotte con l'imbocco raggiungibile.
  const seed = derivaSeme(carta.seme, 101);
  const bagnati = S.filter((s) => !fuoriAcqua(carta, s.x, s.z, s.tipo, seed));
  if (bagnati.length) errori.push(`${bagnati.length} siti in acqua sul terreno delle Scene (primo: ${NOMI_SITI[bagnati[0].tipo]} ${bagnati[0].id})`);
  const ripide = S.filter((s) => s.tipo === 'grotta' && s.pendenza > GROTTE.davanti + 1e-9);
  if (ripide.length) errori.push(`${ripide.length} grotte con l'imbocco ripido`);
  const L = carta.luoghi ?? [];
  const nT = (t) => L.filter((l) => l.tipo === t).length;
  return {
    ok: errori.length === 0, errori, conti, vuoto: 2 * vuoto, frazione,
    testo: (errori.length ? errori[0] + ' · ' : '') + `siti ${S.length}: villaggi ${conti.villaggio ?? 0}, monasteri ${nT('monastero')}, città ${nT('citta')}, `
      + `mulini ${conti.mulino ?? 0}, speciali ${S.length - (conti.villaggio ?? 0) - (conti.ovile ?? 0) - (conti.mulino ?? 0)}, `
      + `ovili ${conti.ovile ?? 0}; lontani dall'acqua ${vill ? (100 * lontani / vill).toFixed(0) : '-'} %; vuoto massimo ${(2 * vuoto).toFixed(0)} km`
      + ` (${(100 * frazione).toFixed(1)} % oltre ${limiti.oltre} km)`,
  };
}
