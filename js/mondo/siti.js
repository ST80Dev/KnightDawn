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
import { quotaMondo, quotaFinale, distanzaPiano, distanzaAcqua, scavaFiumi, livelloLago, spianaLuoghi, aggiornaTerrenoBase, vicinoPalude } from './scena.js';
import { derivaSeme, hash2 } from './rumore.js';
import { distanzaDa } from './verifica.js';
import { ripianificaLuogo, dentroPoligono } from './luoghi.js';
import { trattiStrade, distanzaStrada, STRADE } from './strade.js';   // import circolare: usate solo dentro le funzioni
import { caseCampagna } from './vegetazione.js';                     // import circolare: usata solo dentro aggiungiPoderi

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
    casale: { proprio: 0.7, altri: 0.45, rocche: 0.7, quota: [0, 1600] },
  },
  // Contado (richiesta dell'utente: «dalla rocca al primo villaggio 3 ore di cammino, e in mezzo nulla»): attorno a ogni
  // rocca, città e monastero un villaggio fra `villaggio[0]` e `villaggio[1]` km in linea d'aria (circa un'ora di strada;
  // se non c'è posto, fino a `largo` km), `casali` casali e un mulino entro `mulino` km se c'è un corso d'acqua. Prima di
  // tutti gli altri siti: i villaggi del contado diventano nodi della rete come gli altri.
  // Lungo le strade (richiesta dell'utente: «ogni 1–2 km un luogo minore»), dopo il tracciato fine: dove un punto di
  // strada sta a più di `meta` km (di strada) dal luogo più vicino, un luogo minore accanto alla strada. Contano come
  // luoghi le rocche e i siti entro `vicino` m dalla strada. Osterie ai crocevia delle strade da carro lontani `osteria.da`
  // km da ogni luogo, a `osteria.fra` km l'una dall'altra. Il centro a `margine` m dal bordo della banchina più il raggio;
  // pendenza al più `pendenza`; se il punto non va, si scorre lungo la strada fino a `scorri` m.
  lungo: { meta: 0.8, vicino: 150, passo: 50, margine: 4, scorri: 300, scosta: [0, 12],
    // la fonte (abbeveratoio scavato nel pendio, segnalato dalla strada) sta anche dove il versante è ripido
    pendenza: { fonte: 0.5, cappella: 0.3, capanna: 0.3, altro: 0.2 }, ripiego: ['cappella', 'fonte'],
    osteria: { da: 1.5, fra: 7 },
    // tipi per fascia (probabilità cumulate); in alto e sui sentieri la capanna del pastore al posto di casale e fienile
    basso: [['casale', 0.4], ['fienile', 0.65], ['cappella', 0.8], ['fonte', 1]],
    alto: [['capanna', 0.55], ['fonte', 0.8], ['cappella', 1]], quotaAlta: 1400,
    // Fonte solo dove l'acqua c'è (difetto segnalato dall'utente, 18/12/2026: fonti a 2.800 m sulle creste delle Dolomiti):
    // entro `acqua` m da un corso d'acqua o da un lago, sotto `quota` m e sotto la neve perenne della regione.
    fonte: { acqua: 400, quota: 2000 },
    alpeggio: 0.5 },                                   // pendenza ammessa per la capanna in cima alle vie verso le cime
  // Luoghi naturali (piano di MISSIONI, approvato dall'utente il 17/12/2026): qualcosa da trovare fuori dalle strade, uno
  // ogni `perKmq` km² di terra, fra `strada[0]` e `strada[1]` m dalla strada fine più vicina, a `fra` m l'uno dall'altro,
  // almeno uno entro `villaggio` m da ogni villaggio; `prove` punti a caso per cella di 1 km; `pendenza` massima (la
  // cascata sul ripido per natura: `pendenzaCascata`); `altri` m dall'ingombro degli altri siti.
  // Pesi per bioma (contratto con MISSIONI, 17/12): P pianura, F foresta, C collina, M montagna, Pal palude, R roccia.
  // Cascata solo su un tratto ripido del torrente (`cascata`, sul pelo dell'acqua delle Scene); sperone solo in cima a
  // un dosso (più alto di tutto entro `sperone` m), in collina o montagna. Pendenza massima nell'ingombro: `pendenza`,
  // polla e stagno `pendenzaPiana` (forme di VEGETAZIONE, js/3d/naturali3d.js).
  naturali: { perKmq: 3, strada: [120, 1500], fra: 400, villaggio: 2000, prove: 4, pendenza: 0.22, pendenzaPiana: 0.15,
    pendenzaCascata: 0.35, forati: 0.25, stradaCascata: 40, pozza: 6, riva: [6, 11], sperone: 150, altri: 25, mirati: 0.04,
    // Cascate (strada B, scelta dell'utente 17/12/2026): tratti del torrente dove il pelo dell'acqua delle Scene scende di
    // almeno `ripido` (rapporto) su `tratto` m; la Scena (ACQUE) vi scava un gradino vero di `salto` m al ciglio.
    // `passo`: m fra i campioni del pelo; `fra`: m lungo lo stesso corso fra due candidati.
    cascata: { ripido: 0.15, tratto: 30, passo: 5, fra: 150 },
    varianti: ['albero', 'masso', 'polla', 'cascata', 'sperone', 'radura', 'alveare', 'stagno', 'tana', 'pietraIncisa'],
    pesi: { albero: { F: 3, P: 2, C: 1 }, masso: { C: 3, M: 2, P: 1, R: 1 }, polla: { C: 2, M: 2, F: 1 },
      radura: { F: 3, C: 1 }, alveare: { F: 2, C: 2, P: 1 }, stagno: { Pal: 3, P: 2 }, tana: { F: 2, C: 2, M: 1 },
      pietraIncisa: { P: 1, C: 2, F: 1 } } },
  contado: { salto: 3, villaggio: [1.6, 2.5], largo: 4, casali: [1, 3], entro: [0.8, 3], mulino: 3 },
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
  palude: { entro: 300, tipi: ['villaggio', 'ovile', 'mulino', 'casale'] },   // m dalle paludi fini (scena.js, vicinoPalude)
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
  copertura: { entro: 8, pesi: { casale: 0, villaggio: 1.5, rovina: 2.5, abbandonato: 1, grotta: 1.2, eremo: 1, fantastico: 2,
    ovile: 0.6, accampamento: 1, mulino: 0.4 } },
  villaggio: { grande: 0.4 },       // frazione dei villaggi grandi (12–20 case, pieve e locanda)
  // Sito all'asciutto sul terreno delle Scene (fuoriAcqua): sotto `mare` m è mare; `prove` candidati al più per cella;
  // cerchi dell'ingombro per tipo come [raggio m, punti, punti bagnati ammessi]. Il villaggio può toccare l'acqua al
  // margine (le case lì si scartano da sole, villaggio3d.js), non nel nucleo; i raggi sono quelli di RAGGI_SITI.
  asciutto: { mare: 0.3, prove: 12, cerchi: {
    villaggio: [[40, 8, 0], [85, 16, 3]], mulino: [], ovile: [[22, 8, 0]], capanna: [[10, 6, 0]], casale: [[18, 8, 0]],
    fienile: [[10, 6, 0]], cappella: [[8, 6, 0]], fonte: [[6, 6, 0]], osteria: [[20, 8, 0]], naturale: [[8, 6, 0]],
    altro: [[30, 8, 0]] } },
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
function punteggio(tipo, carta, i, F, pozzo = false) {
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
      if (!pozzo && carta.acquaVicina && distanzaAcqua(carta, cx, cz, true) > acquaDelVillaggio(h) + 400) return -Infinity;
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
    case 'casale':
      // casolare di campagna: terreno dolce e coltivabile, meglio vicino all'acqua
      if (!abitabile || a > 0.3) return -Infinity;
      return 0.8 * (1 - rampa(a, 0, 0.3)) + 0.5 * (1 - rampa(F.acqua[i], 0.5, 3)) + (b === B.FORESTA ? -0.3 : 0.2);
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
      else if (modo === 'alto' && PENDIO_ROVINE.tipi.includes(tipo)) {
        // Rovine e luoghi abbandonati (segnalato dall'utente, 13/12/2026: una chiesa in rovina su un pendio del 166 %,
        // «non percorribile e non raggiungibile»): la pendenza a 25 m non vede il rilievo fine delle Scene. Si guarda
        // anche il dislivello nell'ingombro (`raggio` m attorno, 8 direzioni) e si scarta il punto oltre `massima`; fra
        // quelli buoni vince ancora il più alto, con un poco di preferenza per il più piano.
        let pf = 0;
        for (let q = 0; q < 8; q++) {
          const a = q / 8 * Math.PI * 2, R = PENDIO_ROVINE.raggio;
          pf = Math.max(pf, Math.abs(quotaMondo(carta, x + Math.cos(a) * R, z + Math.sin(a) * R, seed) - h) / R);
        }
        v = h - PENDIO_ROVINE.peso * pf - (p > 0.4 ? 1e4 : 0);
        if (pf > PENDIO_ROVINE.massima) continue;
      } else if (modo === 'alto') v = h - (p > 0.4 ? 1e4 : 0);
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
/** Rovine e abbandonati: dislivello massimo nell'ingombro (m per m, a `raggio` m dal centro) e peso della pendenza. */
export const PENDIO_ROVINE = { tipi: ['rovina', 'abbandonato'], raggio: 12, massima: 0.22, peso: 300 };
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
  eremo: 'piano', fantastico: 'alto', ovile: 'piano', capanna: 'piano', accampamento: 'piano', sentinella: 'alto', ospizio: 'piano',
  casale: 'piano' };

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
    for (let k = 0; k < f.length / 4; k++) {
      if (f[k * 4 + 2] < (carta.bacinoCorsi ?? 0)) continue;     // teste dei corsi: un rigagnolo non muove una ruota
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
    if (!p || !insieme.libero(p.x / C, p.z / C, 'villaggio', 1.2, 0.6)) continue;   // controllo sul punto affinato
    insieme.aggiungi({ tipo: 'villaggio', ...p, nome: o.nome, vero: o.id || o.nome, dimensione: 'villaggio' });
    fatti.villaggio++;
  }
  for (const o of carta.rovineVere ?? []) {
    const c = Math.floor(o.x / C), r = Math.floor(o.z / C), i = r * carta.cols + c;
    if (c < 0 || r < 0 || c >= carta.cols || r >= carta.rows || !F.terra(i) || !lontanoDaiLuoghi(o, 1)) continue;
    if (!insieme.libero(o.x / C, o.z / C, 'rovina', 1.2, 0.5)) continue;
    // Il punto affinato è il più alto della cella: se il villaggio vero della stessa cella c'è già, cadeva sopra di lui
    // (segnalato dall'utente: una rovina attraversata dalle strade del villaggio). Il controllo si rifà lì.
    const p = affinaPunto(carta, c, r, 'alto', seed, 'rovina');
    if (!p || !insieme.libero(p.x / C, p.z / C, 'rovina', 1.2, 0.5)) continue;
    insieme.aggiungi({ tipo: 'rovina', ...p, nome: o.nome, variante: /torre/i.test(o.nome) ? 'torre' : 'castello' });
    fatti.rovina++;
  }
  return fatti;
}

/** Prima delle strade: classi delle rocche, villaggi e luoghi speciali. Scrive `carta.siti`. */
export function aggiungiSiti(carta) {
  const t0 = performance.now();
  const seme = derivaSeme(carta.seme, 1801);
  const F = campi(carta);
  F.rocca = distanzaRocche(carta);
  const classi = classiRocche(carta, F, seme);
  const insieme = nuovoInsieme(carta, F.rocca);     // le rocche contano per la copertura, non sono siti
  const T = SITI.tipi;
  const seed = derivaSeme(carta.seme, 101);
  const contado = aggiungiContado(carta, insieme, F, seme, seed);
  // Ovili vicino ai castelli (la Veglia: «scacciare i lupi dall'ovile»), prima di tutto il resto.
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
  // (i mulini del contado contano nel numero del mondo)
  scegliTipo(carta, insieme, F, 'mulino', conta(T.mulino.numero, seme, 23, carta.densita) - contado.mulini, seme, null, null,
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
  if (carta.statistiche) carta.statistiche.siti = { classi, contado, ms };
  return carta;
}

/**
 * Contado di rocche, città e monasteri (SITI.contado), prima di tutti gli altri siti: un villaggio a un'ora di strada, i
 * casali attorno, un mulino se c'è un corso d'acqua vicino. Le celle di un anello attorno al luogo, dalla migliore per il
 * tipo (punteggio + un poco di caso); il punto nella cella come in scegliTipo. Ritorna i conti.
 */
function aggiungiContado(carta, insieme, F, seme, seed) {
  const K = SITI.contado, T = SITI.tipi, { cols, rows, cella } = carta, bordo = SITI.bordo;
  const corso = corsiDacqua(carta);
  const conti = { villaggi: 0, largo: 0, pozzo: 0, senza: 0, casali: 0, mulini: 0 };
  // celle dell'anello [d0, d1] km, dalla migliore; i villaggi preferiscono una quota vicina a quella del luogo (una rocca
  // in cima a un monte con il villaggio 800 m più in basso: la strada fra i due faceva 6 km di tornanti)
  const anello = (l, d0, d1, tipo, sale, pozzo = false) => {
    const lx = l.x / cella, ly = l.z / cella, out = [], hl = quotaMondo(carta, l.x, l.z, seed);
    for (let r = Math.max(bordo, Math.floor(ly - d1)); r <= Math.min(rows - 1 - bordo, Math.floor(ly + d1)); r++) {
      for (let c = Math.max(bordo, Math.floor(lx - d1)); c <= Math.min(cols - 1 - bordo, Math.floor(lx + d1)); c++) {
        const dx = c + 0.5 - lx, dy = r + 0.5 - ly, d = Math.sqrt(dx * dx + dy * dy), i = r * cols + c;
        if (d < d0 || d > d1 || !F.terra(i) || F.rocca[i] < T[tipo].rocche) continue;
        const p = punteggio(tipo, carta, i, F, pozzo);
        if (p === -Infinity) continue;
        const salto = tipo === 'villaggio' ? K.salto * rampa(Math.abs(carta.quota[i] - hl), 60, 400) : 0;
        out.push({ c, r, s: p - salto + SITI.rumore * 3 * hashU(c, r, sale) });
      }
    }
    return out.sort((a, b) => b.s - a.s || a.r - b.r || a.c - b.c);
  };
  const prova = (celle, tipo, accetta, extra) => {
    for (const st of celle) {
      if (!insieme.libero(st.c + 0.5, st.r + 0.5, tipo, T[tipo].proprio, T[tipo].altri)) continue;
      const p = affinaPunto(carta, st.c, st.r, MODO[tipo], seed, tipo);
      if (!p || (accetta && !accetta(p))) continue;
      if (!insieme.libero(p.x / cella, p.z / cella, tipo, T[tipo].proprio, T[tipo].altri)) continue;
      return insieme.aggiungi({ tipo, ...p, ...extra });
    }
    return null;
  };
  const acquaOk = (p) => distanzaAcqua(carta, p.x, p.z, true) <= acquaDelVillaggio(p.quota);
  for (const l of carta.luoghi ?? []) {
    const sale = derivaSeme(seme, 3301 + l.id);
    let v = prova(anello(l, K.villaggio[0], K.villaggio[1], 'villaggio', sale), 'villaggio', acquaOk, { contado: l.id });
    if (!v) { v = prova(anello(l, K.villaggio[1], K.largo, 'villaggio', sale), 'villaggio', acquaOk, { contado: l.id }); if (v) conti.largo++; }
    // Ultimo ripiego: nessun villaggio con acqua dolce a portata (rocca fra rocce e mare: la partenza del seme 570549
    // restava a 21 km di strada dal primo villaggio). Un villaggio del pozzo, senza la regola dell'acqua: giocabilità
    // prima del realismo (scelta dell'utente).
    if (!v) { v = prova(anello(l, K.villaggio[0], K.largo, 'villaggio', sale, true), 'villaggio', null, { contado: l.id, pozzo: true }); if (v) conti.pozzo++; }
    if (v) conti.villaggi++; else conti.senza++;
    const quanti = conta(K.casali, seme, 3400 + l.id);
    const celle = anello(l, K.entro[0], K.entro[1], 'casale', sale ^ 0x2c1b);
    for (let k = 0; k < quanti; k++) if (prova(celle, 'casale', null, { contado: l.id })) conti.casali++;
    if (prova(anello(l, 0.8, K.mulino, 'mulino', sale ^ 0x6a09), 'mulino',
      (p) => distanzaAcqua(carta, p.x, p.z, true) <= SITI.mulinoAcqua && corso(p.x, p.z) <= SITI.mulinoCorso, { contado: l.id })) conti.mulini++;
  }
  return conti;
}

/** Dopo le strade: accampamenti (mercanti e soldati lungo le strade, briganti nei boschi lontani). */
export function completaSiti(carta) {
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
 * Luoghi minori lungo le strade (SITI.lungo), dopo il tracciato fine (precalcolaStrade): osterie ai crocevia lontani dai
 * luoghi, poi casali, fienili, capanne, cappelle e fonti dove la strada resta più di `meta` km senza nulla. Grafo dei punti
 * delle strade fini ogni `passo` m (gli estremi dei tratti che coincidono sono lo stesso punto); per ogni punto i km di
 * strada dal luogo più vicino (Dijkstra da tutti i luoghi); il punto più lontano riceve un luogo, e si ripete. Il sito ha
 * `strada: true`, `verso` (radianti, dal sito verso la strada) e `distanza` (m dal centro della strada).
 */
export function luoghiLungoStrade(carta) {
  const t0 = performance.now(), K = SITI.lungo, seed = derivaSeme(carta.seme, 101), sale = derivaSeme(carta.seme, 5101);
  const tratti = trattiStrade(carta).filter((t) => t.fine && t.fine.x.length >= 2);
  if (!tratti.length) return carta;
  // Punti del grafo: [x, z, tratto, indice nel tracciato fine]
  const P = [], lati = [], unico = new Map();
  const punto = (t, i, estremo) => {
    const f = tratti[t].fine, x = f.x[i], z = f.z[i];
    if (estremo) {
      const k = Math.round(x / 5) + ',' + Math.round(z / 5);
      if (unico.has(k)) return unico.get(k);
      unico.set(k, P.length);
    }
    P.push([x, z, t, i]); lati.push([]);
    return P.length - 1;
  };
  tratti.forEach((tr, t) => {
    const f = tr.fine, m = f.x.length;
    let prec = punto(t, 0, true), acc = 0;
    for (let i = 1; i < m; i++) {
      acc += Math.hypot(f.x[i] - f.x[i - 1], f.z[i] - f.z[i - 1]);
      if (i < m - 1 && acc < K.passo) continue;
      const q = punto(t, i, i === m - 1);
      if (q !== prec) { lati[prec].push(q, acc / 1000); lati[q].push(prec, acc / 1000); }
      prec = q; acc = 0;
    }
  });
  // Griglia di 250 m dei punti
  const G = new Map(), gk = (x, z) => Math.floor(x / 250) * 1e6 + Math.floor(z / 250);
  P.forEach((p, k) => { const g = gk(p[0], p[1]); if (!G.has(g)) G.set(g, []); G.get(g).push(k); });
  const vicini = (x, z, r, fn) => {
    for (let a = Math.floor((x - r) / 250); a <= Math.floor((x + r) / 250); a++) {
      for (let b = Math.floor((z - r) / 250); b <= Math.floor((z + r) / 250); b++) for (const k of G.get(a * 1e6 + b) ?? []) fn(k);
    }
  };
  // Innesti a T: un estremo che non coincide con altri tratti si lega al punto più vicino di un altro tratto entro 60 m.
  for (const k of unico.values()) {
    if (lati[k].length > 2) continue;
    let b = -1, db = 60;
    vicini(P[k][0], P[k][1], 60, (q) => {
      if (q === k || P[q][2] === P[k][2]) return;
      const d = Math.hypot(P[q][0] - P[k][0], P[q][1] - P[k][1]);
      if (d < db) { db = d; b = q; }
    });
    if (b >= 0) { lati[k].push(b, db / 1000); lati[b].push(k, db / 1000); }
  }
  const D = new Float64Array(P.length).fill(Infinity);
  const coda = [];                                   // heap binario di [d, punto]
  const metti = (d, k) => { coda.push([d, k]); let i = coda.length - 1; while (i) { const q = (i - 1) >> 1; if (coda[q][0] <= coda[i][0]) break; [coda[q], coda[i]] = [coda[i], coda[q]]; i = q; } };
  const togli = () => {
    const top = coda[0], u = coda.pop();
    if (coda.length) { coda[0] = u; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < coda.length && coda[a][0] < coda[m][0]) m = a; if (b < coda.length && coda[b][0] < coda[m][0]) m = b; if (m === i) break; [coda[m], coda[i]] = [coda[i], coda[m]]; i = m; } }
    return top;
  };
  const sorgente = (x, z) => {                       // un luogo in (x, z): i punti di strada entro `vicino` m partono da 0
    let ok = false;
    vicini(x, z, K.vicino, (k) => { if (Math.hypot(P[k][0] - x, P[k][1] - z) <= K.vicino && D[k] > 0) { D[k] = 0; metti(0, k); ok = true; } });
    while (coda.length) {
      const [d, u] = togli();
      if (d > D[u]) continue;
      const L = lati[u];
      for (let j = 0; j < L.length; j += 2) { const v = L[j], nd = d + L[j + 1]; if (nd < D[v]) { D[v] = nd; metti(nd, v); } }
    }
    return ok;
  };
  for (const l of carta.luoghi ?? []) sorgente(l.porta?.x ?? l.x, l.porta?.z ?? l.z);
  for (const s of carta.siti ?? []) sorgente(s.x, s.z);
  // Ingombri già presi (siti e luoghi), per non sovrapporsi.
  const presi = [];
  for (const s of carta.siti ?? []) presi.push([s.x, s.z, raggioSito(s)]);
  for (const l of carta.luoghi ?? []) presi.push([l.x, l.z, (l.raggioPiani ?? 300) + 30]);
  const libero = (x, z, r) => presi.every(([a, b, q]) => (a - x) * (a - x) + (b - z) * (b - z) > (q + r + 10) * (q + r + 10));
  const _o = { d: Infinity };
  // anche la cella della Carta dev'essere terra (verificaSiti, e la Carta che disegna laghi e mare a celle di 1 km)
  const terraCarta = (x, z) => {
    const c = Math.floor(x / carta.cella), r = Math.floor(z / carta.cella);
    if (c < 0 || r < 0 || c >= carta.cols || r >= carta.rows) return false;
    const i = r * carta.cols + c;
    return !carta.mare[i] && (!carta.acque || carta.acque[i] === ACQUA.TERRA);
  };
  const lontanoDaStrade = (x, z, r) => {             // nessuna carreggiata (con banchina) entro r + margine dal centro né dai bordi
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      distanzaStrada(carta, x + dx, z + dz, _o);
      if (_o.d !== Infinity && _o.d - _o.semi - (_o.banchina ?? 0) < (dx || dz ? K.margine / 2 : K.margine / 2 + r)) return false;
    }
    return true;
  };
  const prova = (k, tipo) => {                       // un posto per `tipo` accanto al punto k, scorrendo lungo la strada
    const [, , t, i0] = P[k], f = tratti[t].fine, m = f.x.length, r = RAGGI_SITI[tipo] ?? RAGGI_SITI.altro;
    const C = STRADE.classi[tratti[t].classe], off = r + C.semi + C.banchina + K.margine;
    const lato0 = hash2(i0, t, sale) & 1 ? 1 : -1;
    for (let s = 0; s <= K.scorri; s += 25) {
      for (const verso of s ? [1, -1] : [1]) {
        // indice a ~s m lungo il tracciato
        let i = i0, acc = 0;
        while (acc < s && i + verso >= 0 && i + verso < m) { acc += Math.hypot(f.x[i + verso] - f.x[i], f.z[i + verso] - f.z[i]); i += verso; }
        const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1);
        const tx = f.x[b] - f.x[a], tz = f.z[b] - f.z[a], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
        for (const lato of [lato0, -lato0]) for (const piu of K.scosta) {
          const x = f.x[i] + nx * lato * (off + piu), z = f.z[i] + nz * lato * (off + piu);
          if (!terraCarta(x, z) || !libero(x, z, r) || !lontanoDaStrade(x, z, r)) continue;
          const d = 8, h = quotaMondo(carta, x, z, seed);
          const gx = (quotaMondo(carta, x + d, z, seed) - quotaMondo(carta, x - d, z, seed)) / (2 * d);
          const gz = (quotaMondo(carta, x, z + d, seed) - quotaMondo(carta, x, z - d, seed)) / (2 * d);
          const pend = Math.sqrt(gx * gx + gz * gz);
          if (pend > (K.pendenza[tipo] ?? K.pendenza.altro) || !fuoriAcqua(carta, x, z, tipo, seed)) continue;
          if (tipo === 'fonte' && (h > Math.min(K.fonte.quota, carta.reale?.neve ?? Infinity)
            || distanzaAcqua(carta, x, z, true) > K.fonte.acqua)) continue;
          const sito = { tipo, x, z, quota: h, pendenza: pend, strada: true,
            verso: Math.round(Math.atan2(f.z[i] - z, f.x[i] - x) * 1000) / 1000, distanza: Math.round((off + piu) * 10) / 10 };
          sito.id = carta.siti.length; carta.siti.push(sito); presi.push([x, z, r]);
          sorgente(x, z);
          return sito;
        }
      }
    }
    return null;
  };
  const conti = {}, conta1 = (t) => { conti[t] = (conti[t] ?? 0) + 1; };
  // Alpeggi: in cima alle vie verso le cime (strade.js, nodi 'alpeggio', tagliate a STRADE.carta.quotaCime) una capanna
  // dei pastori, così la via finisce in un posto e non nel nulla; se non c'è posto, una cappella.
  for (const nd of carta.strade?.nodi ?? []) {
    if (nd.tipo !== 'alpeggio') continue;
    const ax = nd.x * carta.cella, az = nd.z !== undefined ? nd.z : nd.y * carta.cella;
    let kb = -1, db = 400 * 400;
    for (let k = 0; k < P.length; k++) { const d2 = (P[k][0] - ax) ** 2 + (P[k][1] - az) ** 2; if (d2 < db) { db = d2; kb = k; } }
    if (kb < 0) continue;
    const pc = K.pendenza.capanna;
    K.pendenza.capanna = K.alpeggio;                // in quota il pascolo è più ripido: la capanna d'alpeggio ci sta
    const s2 = prova(kb, 'capanna') ?? prova(kb, 'cappella');
    K.pendenza.capanna = pc;
    if (s2) { s2.alpeggio = true; conta1('alpeggio'); }
  }
  // Osterie ai crocevia delle strade da carro: punti con almeno tre lati, lontani dai luoghi.
  const osterie = [];
  const crocevia = [];
  P.forEach((p, k) => { if (lati[k].length >= 6 && STRADE.classi[tratti[p[2]].classe] && (tratti[p[2]].classe === 'maestra' || tratti[p[2]].classe === 'carrareccia')) crocevia.push(k); });
  crocevia.sort((a, b) => D[b] - D[a] || a - b);
  for (const k of crocevia) {
    if (D[k] < K.osteria.da) continue;
    if (osterie.some((o) => Math.hypot(o.x - P[k][0], o.z - P[k][1]) < K.osteria.fra * 1000)) continue;
    const o = prova(k, 'osteria');
    if (o) { osterie.push(o); conta1('osteria'); }
  }
  // Riempimento: il punto di strada più lontano dai luoghi, finché supera `meta` km.
  const falliti = new Uint8Array(P.length);
  const ordine = () => { const o = []; for (let k = 0; k < P.length; k++) if (!falliti[k] && D[k] > K.meta && D[k] < Infinity) o.push(k); return o.sort((a, b) => D[b] - D[a] || a - b); };
  let lista = ordine(), giri = 0;
  while (lista.length && giri++ < 20) {
    for (const k of lista) {
      if (falliti[k] || D[k] <= K.meta) continue;
      const [x, z, t] = P[k], h = quotaMondo(carta, x, z, seed);
      const fascia = h > K.quotaAlta || tratti[t].classe === 'sentiero' ? K.alto : K.basso;
      const u = hash2(Math.floor(x / 50), Math.floor(z / 50), sale) / 4294967296;
      const tipo = fascia.find(([, c]) => u < c)[0];
      let s = null;
      for (const t of [tipo, ...K.ripiego.filter((q) => q !== tipo)]) if ((s = prova(k, t))) break;
      if (s) conta1(s.tipo);
      else vicini(x, z, 120, (q) => { if (Math.hypot(P[q][0] - x, P[q][1] - z) < 120) falliti[q] = 1; });
    }
    lista = ordine();
  }
  if (carta.statistiche?.siti) carta.statistiche.siti.lungo = { ...conti, ms: Math.round(performance.now() - t0) };
  return carta;
}

/**
 * Luoghi naturali (SITI.naturali), dopo i luoghi lungo le strade: `tipo: 'naturale'` con `variante` fra le dieci di
 * SITI.naturali.varianti, scelta coi pesi del bioma (contratto con MISSIONI); cascata solo su un tratto ripido del torrente
 * (`ciglio`, `dir`, `tratto`, `peloMonte`, `peloValle`, `salto`, `pozza`: vedi i candidati; il sito sulla riva della pozza), sperone solo in cima a un dosso (`vista` [dx, dz] verso valle). Prima un luogo entro
 * `villaggio` m da ogni villaggio, poi gli altri fino a uno ogni `perKmq` km² di terra, in ordine dal caso (hash), ognuno
 * fra `strada[0]` e `strada[1]` m dalla strada fine più vicina e a `fra` m dagli altri. Campi in più: `bioma`, `strada`
 * (m dalla strada fine), `villaggio` (id del villaggio più vicino entro `villaggio` m, o assente).
 */
export function aggiungiNaturali(carta) {
  const t0 = performance.now(), K = SITI.naturali, { cols, rows, cella, quota, bioma, mare, acque } = carta;
  const seed = derivaSeme(carta.seme, 101), sale = derivaSeme(carta.seme, 6203), bordo = SITI.bordo;
  // Punti delle strade fini ogni ~25 m, in secchi di 250 m: distanza dalla strada più vicina (fino a strada[1]).
  const S = 250, G = new Map();
  for (const t of trattiStrade(carta)) {
    const f = t.fine;
    if (!f) continue;
    for (let i = 0; i < f.x.length; i += 5) {
      const k = Math.floor(f.x[i] / S) * 100003 + Math.floor(f.z[i] / S);
      let a = G.get(k); if (!a) G.set(k, (a = [])); a.push(f.x[i], f.z[i]);
    }
  }
  const dStrada = (x, z) => {
    const R = Math.ceil(K.strada[1] / S) + 1, cx = Math.floor(x / S), cz = Math.floor(z / S);
    let m = Infinity;
    for (let r = 0; r <= R; r++) {                   // anelli di secchi: ci si ferma quando il prossimo anello è più lontano
      if (m < (r - 1) * S) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const a = G.get((cx + i) * 100003 + (cz + j));
        if (!a) continue;
        for (let k = 0; k < a.length; k += 2) { const d = Math.hypot(a[k] - x, a[k + 1] - z); if (d < m) m = d; }
      }
    }
    return m;
  };
  const corso = corsiDacqua(carta);
  const terra = (i) => !mare[i] && (!acque || acque[i] === ACQUA.TERRA);
  // Ingombri presi: altri siti e luoghi; i naturali fra loro a `fra` m (secchi di 500 m).
  const presi = [];
  for (const s of carta.siti ?? []) presi.push([s.x, s.z, raggioSito(s)]);
  for (const l of carta.luoghi ?? []) presi.push([l.x, l.z, (l.raggioPiani ?? 300) + 50]);
  const PG = new Map(), pk = (x, z) => Math.floor(x / 500) * 100003 + Math.floor(z / 500);
  for (const p of presi) { const k = pk(p[0], p[1]); let a = PG.get(k); if (!a) PG.set(k, (a = [])); a.push(p); }
  const liberoDa = (x, z) => {
    const cx = Math.floor(x / 500), cz = Math.floor(z / 500);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const [a, b, r] of PG.get((cx + i) * 100003 + (cz + j)) ?? []) if (Math.hypot(a - x, b - z) < r + RAGGI_SITI.naturale + K.altri) return false;
    }
    return true;
  };
  const NG = new Map(), nk = (x, z) => Math.floor(x / K.fra) * 100003 + Math.floor(z / K.fra);
  const lontanoDaNaturali = (x, z) => {
    const cx = Math.floor(x / K.fra), cz = Math.floor(z / K.fra);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const n of NG.get((cx + i) * 100003 + (cz + j)) ?? []) if (Math.hypot(n.x - x, n.z - z) < K.fra) return false;
    }
    return true;
  };
  // Variante del punto: pesi dal bioma e dal terreno; null se il punto non va per nessuna.
  const variante = (x, z, u, forza = null, ripiego = false) => {
    const i = Math.min(rows - 1, Math.floor(z / cella)) * cols + Math.min(cols - 1, Math.floor(x / cella));
    const b = bioma[i], h = quotaMondo(carta, x, z, seed), d = 10;
    const gx = (quotaMondo(carta, x + d, z, seed) - quotaMondo(carta, x - d, z, seed)) / (2 * d);
    const gz = (quotaMondo(carta, x, z + d, seed) - quotaMondo(carta, x, z - d, seed)) / (2 * d);
    const pend = Math.sqrt(gx * gx + gz * gz);
    if (h < SITI.asciutto.mare || b === B.NEVE || b === B.GHIACCIO) return null;
    // quanto il punto sta sopra i dintorni (sperone: più alto di tutto entro K.sperone m) e da che parte scende di più
    let sopra = Infinity, giu = 0, hGiu = Infinity;
    for (const r of [K.sperone / 2, K.sperone]) for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, q = quotaMondo(carta, x + r * Math.cos(a), z + r * Math.sin(a), seed);
      sopra = Math.min(sopra, h - q);
      if (r === K.sperone && q < hGiu) { hGiu = q; giu = a; }
    }
    const lettera = b === B.FORESTA ? 'F' : b === B.COLLINA ? 'C' : b === B.MONTAGNA ? 'M' : b === B.ROCCIA ? 'R' : b === B.PALUDE ? 'Pal'
      : b === B.PIANURA || b === B.PIANURA_N || b === B.PIANURA_S ? 'P' : '';
    const w = {};
    for (const v of K.varianti) w[v] = K.pesi[v]?.[lettera] ?? 0;
    // la cascata solo dai candidati sul torrente (forza), lo sperone solo in cima a un dosso di collina o montagna
    w.cascata = forza === 'cascata' ? 1 : 0;
    w.sperone = (lettera === 'C' || lettera === 'M') && sopra > 0 ? 2 : 0;
    // ripiego (un villaggio altrimenti senza un luogo naturale vicino): albero, masso o pietra incisa anche fuori bioma
    if (ripiego) for (const v of ['albero', 'masso', 'pietraIncisa']) w[v] = Math.max(w[v], 0.5);
    if (forza && !(w[forza] > 0)) return null;
    if (forza) for (const v of K.varianti) if (v !== forza) w[v] = 0;
    let tot = 0;
    for (const v of K.varianti) tot += w[v];
    if (tot <= 0) return null;
    let c = u * tot, scelta = K.varianti[0];
    for (const v of K.varianti) { if (w[v] > 0 && (c -= w[v]) <= 0) { scelta = v; break; } }
    if (pend > (scelta === 'cascata' ? K.pendenzaCascata : scelta === 'polla' || scelta === 'stagno' ? K.pendenzaPiana : K.pendenza)) return null;
    const out = { variante: scelta, quota: h, pendenza: Math.round(pend * 1000) / 1000, bioma: b };
    // masso: 1 su 4 forato (testi di MISSIONI per le due forme), gli altri erratici (richiesta dell'utente, 17/12/2026)
    if (scelta === 'masso') out.forma = hashU(Math.floor(x), Math.floor(z), sale ^ 0x6d617373) < K.forati ? 'forato' : 'erratico';
    if (scelta === 'sperone') out.vista = [Math.round(Math.cos(giu) * 1000) / 1000, Math.round(Math.sin(giu) * 1000) / 1000];
    return out;
  };
  const villaggi = (carta.siti ?? []).filter((s) => s.tipo === 'villaggio');
  const fatti = [];
  const prova = (x, z, u, forza = null, extra = null, ripiego = false) => {
    const c = Math.floor(x / cella), r = Math.floor(z / cella);
    if (c < bordo || r < bordo || c >= cols - bordo || r >= rows - bordo || !terra(r * cols + c)) return null;
    if (!lontanoDaNaturali(x, z) || !liberoDa(x, z)) return null;
    const ds = dStrada(x, z);
    if (ds < (forza === 'cascata' ? K.stradaCascata : K.strada[0]) || ds > K.strada[1]) return null;
    const v = variante(x, z, u, forza, ripiego);
    if (!v || !fuoriAcqua(carta, x, z, 'naturale', seed)) return null;
    let vic = null, dv = K.villaggio;
    for (const q of villaggi) { const d = Math.hypot(q.x - x, q.z - z); if (d < dv) { dv = d; vic = q; } }
    const sito = { tipo: 'naturale', x, z, ...v, ...extra, strada: Math.round(ds), ...(vic ? { villaggio: vic.id } : {}) };
    sito.id = carta.siti.length; carta.siti.push(sito); fatti.push(sito);
    const k = nk(x, z); let a = NG.get(k); if (!a) NG.set(k, (a = [])); a.push(sito);
    return sito;
  };
  // 1. Uno vicino a ogni villaggio (se non c'è già), a 0,4–2 km.
  let vicini = 0;
  for (const q of villaggi) {
    if (fatti.some((n) => Math.hypot(n.x - q.x, n.z - q.z) <= K.villaggio)) continue;
    let ok = false;
    for (let k = 0; k < 240 && !ok; k++) {
      const a = hashU(q.id, k, sale) * Math.PI * 2, d = 250 + hashU(q.id, k, sale ^ 0x9e3779b9) * (K.villaggio - 300);
      ok = !!prova(q.x + d * Math.cos(a), q.z + d * Math.sin(a), hashU(q.id, k, sale ^ 0x85ebca6b), null, null, k >= 120);
    }
    if (ok) vicini++;
  }
  // 2. Cascate e speroni: a caso non capitano quasi mai (un punto a caso sta di rado sul torrente in pendio o in cima a
  //    un dosso). Candidati mirati, al più `mirati` del numero ciascuno: punti dei corsi d'acqua, spostati di 15–25 m a lato;
  //    per gli speroni un punto a caso per cella sopra i 250 m, portato in salita fino al dosso più vicino.
  let kmq = 0;
  for (let i = 0; i < cols * rows; i++) if (terra(i)) kmq++;
  const numero = Math.round(kmq * (cella / 1000) ** 2 / K.perKmq), mirati = Math.round(numero * K.mirati);
  const cand = { cascata: [], sperone: [] };
  // Cascate sul pelo dell'acqua delle Scene (quotaFinale, come il terreno disegnato). Prima si cercava un salto
  // nell'alveo di scavaFiumi sulla quota della Carta e il ciglio cadeva sul pendio asciutto accanto al torrente (seme
  // 570549: 0 cascate su 38 con l'acqua al ciglio); il pelo delle Scene è invece quasi sempre una rampa liscia (caduta
  // ≥ 2,5 m in 10 m nell'1,5 % dei punti). Strada B (scelta dell'utente): qui i tratti ripidi con l'acqua, la Scena
  // (ACQUE, scavaFiumi) vi scava il gradino. Ogni corso campionato ogni `passo` m; una finestra di `tratto` m con acqua
  // a tutti i campioni e caduta ≥ `ripido`·`tratto` è un candidato; il ciglio al suo centro. Dati nel sito:
  // ciglio [x, z], dir [dx, dz] (a valle), tratto (m, centrato sul ciglio), peloMonte e peloValle (pelo ai capi della
  // finestra, m), salto (peloMonte − peloValle), pozza [x, z] (`pozza` m a valle del ciglio). Il sito sulla riva della
  // pozza, `riva` m di lato, all'asciutto.
  const KC = K.cascata, _e = { quota: 0, livello: NaN };
  const pelo = (x, z) => { quotaFinale(carta, x, z, undefined, _e); return _e.livello; };
  const nFin = Math.round(KC.tratto / KC.passo);
  (carta.fiumi ?? []).forEach((f, q) => {
    const m = f.length / 4;
    // campioni ogni `passo` m lungo il corso (solo dove il bacino fa un torrente vero)
    const X = [], Z = [], Lv = [];
    let resto = 0;
    for (let k = 0; k < m - 1; k++) {
      if (f[k * 4 + 2] < (carta.bacinoCorsi ?? 0)) { resto = 0; X.push(NaN); Z.push(NaN); Lv.push(NaN); continue; }
      const x0 = f[k * 4] * cella, z0 = f[k * 4 + 1] * cella, x1 = f[k * 4 + 4] * cella, z1 = f[k * 4 + 5] * cella;
      const L = Math.hypot(x1 - x0, z1 - z0);
      for (let t = resto; t < L; t += KC.passo) {
        const x = x0 + (x1 - x0) * t / L, z = z0 + (z1 - z0) * t / L;
        X.push(x); Z.push(z); Lv.push(pelo(x, z));
      }
      resto = (resto - L) % KC.passo; if (resto < 0) resto += KC.passo;
    }
    let ultimo = -Infinity;
    for (let a = 0; a + nFin < Lv.length; a++) {
      if ((a - ultimo) * KC.passo < KC.fra) continue;
      const b = a + nFin, caduta = Lv[a] - Lv[b];
      if (!(caduta >= KC.ripido * KC.tratto)) continue;
      let asciutto = false;
      for (let i = a; i <= b && !asciutto; i++) asciutto = !Number.isFinite(Lv[i]);
      if (asciutto) continue;
      // centro della finestra: il ciglio; dir dalla corda della finestra (i meandri fitti non la storcono)
      const c = (a + b) >> 1, dx = X[b] - X[a], dz = Z[b] - Z[a], dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
      const px = X[c] + ux * K.pozza, pz = Z[c] + uz * K.pozza;
      const lato = hashU(q, a, sale) < 0.5 ? 1 : -1, d = K.riva[0] + (K.riva[1] - K.riva[0]) * hashU(q, a, sale ^ 0x51ed27);
      const riva = [];                                   // le due rive della pozza, all'asciutto: prima quella scelta dal caso
      for (const l2 of [lato, -lato]) {
        for (const dd of [d, d + 4]) {
          const rx = px - uz * dd * l2, rz = pz + ux * dd * l2;
          if (Number.isNaN(pelo(rx, rz))) { riva.push({ x: rx, z: rz }); break; }
        }
      }
      if (!riva.length) continue;
      ultimo = a;
      const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
      const extra = { ciglio: [r1(X[c]), r1(Z[c])], dir: [r3(ux), r3(uz)], tratto: KC.tratto, peloMonte: r1(Lv[a]), peloValle: r1(Lv[b]),
        salto: r1(caduta), pozza: [r1(px), r1(pz)] };
      cand.cascata.push({ x: riva[0].x, z: riva[0].z, o: hashU(q, a, sale ^ 0x2545f491), extra, altra: riva[1] });
    }
  });
  for (let r = bordo; r < rows - bordo; r++) for (let c = bordo; c < cols - bordo; c++) {
    if (!terra(r * cols + c) || quota[r * cols + c] < 250) continue;
    cand.sperone.push({ x: (c + hashU(c, r, sale ^ 0x7f4a7c15)) * cella, z: (r + hashU(c, r, sale ^ 0x94d049bb)) * cella, o: hashU(c, r, sale ^ 0x68e31da4), sali: true });
  }
  for (const [v, lista] of Object.entries(cand)) {
    lista.sort((a, b) => a.o - b.o);
    let n = 0;
    for (const p of lista) {
      if (n >= mirati) break;
      let x = p.x, z = p.z;
      if (p.sali) {                                   // in salita fino al dosso più vicino (passi di 40 m, al più 25)
        let h = quotaMondo(carta, x, z, seed);
        for (let k = 0; k < 25; k++) {
          let bx = x, bz = z, bh = h;
          for (let a = 0; a < 8; a++) {
            const px = x + 40 * Math.cos(a * Math.PI / 4), pz = z + 40 * Math.sin(a * Math.PI / 4), ph = quotaMondo(carta, px, pz, seed);
            if (ph > bh) { bh = ph; bx = px; bz = pz; }
          }
          if (bh === h) break;
          x = bx; z = bz; h = bh;
        }
      }
      if (prova(x, z, p.o, v, p.extra ?? null) || (p.altra && prova(p.altra.x, p.altra.z, p.o, v, p.extra))) n++;
    }
  }
  // 3. Gli altri: punti a caso nelle celle di terra, in ordine dal caso, fino al numero.
  const punti = [];
  for (let r = bordo; r < rows - bordo; r++) for (let c = bordo; c < cols - bordo; c++) {
    if (!terra(r * cols + c)) continue;
    for (let k = 0; k < K.prove; k++) punti.push({ c, r, k, o: hashU(c * 8 + k, r, sale ^ 0x27d4eb2f) });
  }
  punti.sort((a, b) => a.o - b.o || a.r - b.r || a.c - b.c || a.k - b.k);
  for (const p of punti) {
    if (fatti.length >= numero) break;
    prova((p.c + hashU(p.c * 8 + p.k, p.r, sale ^ 0x165667b1)) * cella, (p.r + hashU(p.c * 8 + p.k, p.r, sale ^ 0xd3a2646c)) * cella,
      hashU(p.c * 8 + p.k, p.r, sale ^ 0xfd7046c5));
  }
  const conti = {};
  for (const n of fatti) conti[n.variante] = (conti[n.variante] ?? 0) + 1;
  if (carta.statistiche?.siti) carta.statistiche.siti.naturali = { numero: fatti.length, obiettivo: numero, vicini, conti, ms: Math.round(performance.now() - t0) };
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
 * Poderi (richiesta dell'utente, via cardine, 18/12/2026): case sparse vere, salvate con il mondo, `perKmq` per km² di
 * terra secondo il bioma (P pianura, C collina, F foresta, M montagna; il resto nessuna). Non sono siti (niente nome,
 * porta, incarichi, Carta): `carta.poderi`, Float32Array [x, z, verso, quota] per podere, così i molti punti del gioco
 * che scorrono `carta.siti` non li vedono. In Scena una casa rurale come il casale (createSosteAPezzi) con i suoi campi
 * (vegetazione.js, CAMPAGNA.raggi.casale). Fuori da strade (`strada` m oltre la carreggiata), acqua, piani dei luoghi
 * (`piani` m), ingombro dei siti (`siti` m in più), case di campagna (`case` m) e altri poderi (`fra` m); pendenza ≤
 * `pendenza`, quota ≤ `quota`. Facciata verso la strada più vicina entro `verso` m, altrimenti a caso.
 */
export const PODERI = { perKmq: { P: 4, C: 3, F: 0.5, M: 0.3 }, prove: 4, fra: 220, strada: 20, piani: 150, siti: 80, case: 120,
  pendenza: 0.15, quota: 1400, verso: 300 };
export function aggiungiPoderi(carta) {
  const K = PODERI, B = BIOMA, { cols, rows, cella, bioma, quota } = carta, sale = derivaSeme(carta.seme, 0x50de);
  const seed = derivaSeme(carta.seme, 101), es = { quota: 0, livello: NaN }, st = { d: Infinity };
  const lettera = (b) => b === B.PIANURA || b === B.PIANURA_N || b === B.PIANURA_S ? 'P' : b === B.COLLINA ? 'C'
    : b === B.FORESTA ? 'F' : b === B.MONTAGNA ? 'M' : '';
  // griglie da 500 m: siti, case di campagna, piani dei luoghi, poderi già messi
  const G = 500, chiave = (x, z) => Math.floor(x / G) * 100003 + Math.floor(z / G);
  const griglia = () => new Map();
  const metti = (m, x, z, o) => { const k = chiave(x, z); let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(o); };
  const vicini = function* (m, x, z) {
    const i = Math.floor(x / G), j = Math.floor(z / G);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const l = m.get(a * 100003 + b); if (l) yield* l; }
  };
  const S = griglia(), C = griglia(), P = griglia(), PIANI = griglia();
  for (const s of carta.siti ?? []) metti(S, s.x, s.z, s);
  for (const c of caseCampagna(carta)) metti(C, c.x, c.z, c);
  for (const l of carta.luoghi ?? []) for (const p of l.piani ?? []) metti(PIANI, l.x, l.z, p);
  const pianiVicini = (x, z) => { const out = [];
    const i = Math.floor(x / G), j = Math.floor(z / G);
    for (let a = i - 4; a <= i + 4; a++) for (let b = j - 4; b <= j + 4; b++) { const l = PIANI.get(a * 100003 + b); if (l) out.push(...l); }
    return out; };
  const out = [];
  const t0 = Date.now();
  let prove = 0;
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) {
    const i = r * cols + c, L = lettera(bioma[i]);
    if (!L || quota[i] > K.quota) continue;
    // quanti in questa cella: la media del bioma, con la parte frazionaria a caso
    const media = K.perKmq[L] * (cella / 1000) ** 2, voluti = Math.floor(media + hashU(c, r, sale));
    let messi = 0;
    for (let k = 0; k < voluti * K.prove && messi < voluti; k++) {
      prove++;
      const x = (c + hashU(c * 31 + k, r, sale ^ 0x9e3779b9)) * cella, z = (r + hashU(c, r * 31 + k, sale ^ 0x85ebca6b)) * cella;
      let ok = true;
      for (const q of vicini(P, x, z)) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < K.fra * K.fra) { ok = false; break; }
      if (!ok) continue;
      for (const s of vicini(S, x, z)) { const R = raggioSito(s) + K.siti; if ((s.x - x) ** 2 + (s.z - z) ** 2 < R * R) { ok = false; break; } }
      if (!ok) continue;
      for (const h of vicini(C, x, z)) if ((h.x - x) ** 2 + (h.z - z) ** 2 < K.case * K.case) { ok = false; break; }
      if (!ok) continue;
      for (const p of pianiVicini(x, z)) if (distanzaPiano(p, x, z) - (p.s ?? 0) < K.piani) { ok = false; break; }
      if (!ok) continue;
      distanzaStrada(carta, x, z, st);
      if (st.d !== Infinity && st.d - st.semi - (st.banchina ?? 0) < K.strada) continue;
      const h = quotaFinale(carta, x, z, seed, es);
      if (!Number.isNaN(es.livello) || h < SITI.asciutto.mare || livelloLago(carta, x, z) > h) continue;
      const d = 8, gx = (quotaFinale(carta, x + d, z, seed, es) - quotaFinale(carta, x - d, z, seed, es)) / (2 * d);
      const gz = (quotaFinale(carta, x, z + d, seed, es) - quotaFinale(carta, x, z - d, seed, es)) / (2 * d);
      if (Math.hypot(gx, gz) > K.pendenza || !fuoriAcqua(carta, x, z, 'casale', seed)) continue;
      out.push([x, z, h]); metti(P, x, z, out[out.length - 1]); messi++;
    }
  }
  // facciata: verso il punto più vicino delle strade fini entro `verso` m (campioni ogni ~4 punti), altrimenti a caso
  const T = new Map(), GT = 250;
  for (const t of trattiStrade(carta)) {
    const f = t.fine; if (!f) continue;
    for (let k = 0; k < f.x.length; k += 4) { const g = Math.floor(f.x[k] / GT) * 100003 + Math.floor(f.z[k] / GT); let a = T.get(g); if (!a) T.set(g, (a = [])); a.push(f.x[k], f.z[k]); }
  }
  const arr = new Float32Array(out.length * 4);
  out.forEach(([x, z, h], n) => {
    let best = K.verso * K.verso, vx = NaN, vz = NaN;
    const gi = Math.floor(x / GT), gj = Math.floor(z / GT);
    for (let a = gi - 2; a <= gi + 2; a++) for (let b = gj - 2; b <= gj + 2; b++) {
      const l = T.get(a * 100003 + b); if (!l) continue;
      for (let k = 0; k < l.length; k += 2) { const d2 = (l[k] - x) ** 2 + (l[k + 1] - z) ** 2; if (d2 < best) { best = d2; vx = l[k]; vz = l[k + 1]; } }
    }
    const verso = Number.isFinite(vx) ? Math.atan2(vz - z, vx - x) : hashU(Math.floor(x), Math.floor(z), sale ^ 0x51ed27) * Math.PI * 2;
    arr.set([x, z, verso, h], n * 4);
  });
  carta.poderi = arr;
  carta.statistiche = carta.statistiche ?? {};
  carta.statistiche.poderi = { numero: out.length, prove, ms: Date.now() - t0 };
  return carta;
}

/**
 * Raggio d'ingombro (m) di un sito attorno al suo centro: quanto spazio occupano le sue costruzioni (M8, passo 2). Serve
 * per decidere in quale blocco costruirlo (main.js) e per tenere fuori gli alberi (villaggio3d.js, pianoDelSito).
 */
export const RAGGI_SITI = { frazione: 55, villaggio: 85, ovile: 22, capanna: 14, casale: 18, fienile: 10, cappella: 8,
  fonte: 6, osteria: 20, naturale: 12, cascata: 18, altro: 30 };
/** Ripari per la notte (MISSIONI): chi dorme fuori dai villaggi trova un tetto qui. */
export const RIPARI = new Set(['fienile', 'capanna', 'grotta']);
export function raggioSito(s) {
  if (s.tipo === 'villaggio') return s.dimensione === 'villaggio' ? RAGGI_SITI.villaggio : RAGGI_SITI.frazione;
  if (s.tipo === 'naturale' && s.variante === 'cascata') return RAGGI_SITI.cascata;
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
  casale: 'casale', fienile: 'fienile', cappella: 'cappella', fonte: 'fonte', osteria: 'osteria', naturale: 'luogo naturale',
};
/** Luoghi minori (contado e lungo le strade, ~2.000 per mondo): sulla Carta solo da vicino, come le capanne. */
export const SITI_MINORI = new Set(['capanna', 'casale', 'fienile', 'cappella', 'fonte', 'naturale']);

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
