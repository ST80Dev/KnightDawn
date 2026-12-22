// Knight Dawn — veicoli sulle strade (docs/ESPLORAZIONE_3D.md, «Veicoli sulle strade»; budget in docs/PRESTAZIONI.md)
//
// Tre veicoli, decisi con l'utente (28/11/2026), tutti a passo d'uomo e solo sulle strade da carro:
//  - carrozza: il carro coperto da viaggio del Trecento (chariot branlant, whirlicote delle miniature): quattro ruote,
//    cassone di legno dipinto, copertura a botte di tela a bande colorate, 2–4 cavalli in fila con il postiglione in
//    sella all'ultimo, un cavaliere di scorta dietro. Solo sulle strade maestre.
//  - carro: carro da trasporto a quattro ruote, sponde basse e merci leggere, 1–2 cavalli, il carrettiere a piedi.
//  - carretto: due ruote e stanghe, un mulo o un asino, il conducente a piedi alla testa. Soprattutto sulle carrarecce.
//  - buoi (seconda PR): plaustro a due ruote piene carico di tronchi, coppia di buoi aggiogati, il bovaro a piedi davanti.
//    Lentissimo (0,75 m/s), solo sulle strade maestre che toccano un borgo.
//
// Come esistono. Altrove nel mondo c'è solo un ORARIO: per ogni ramo della rete (strade maestre e carrarecce) partenze a
// intervalli regolari dai due capi, ciascuna con tipo, velocità e un tiro di presenza dal seme. Dove sia un veicolo a un
// certo istante è un conto (partenza, velocità), non uno stato: nessun lavoro e nessun disegno fuori dal blocco. Vicino
// al cavaliere (entro `vivi` m) i veicoli dell'orario prendono vita: seguono il tracciato fine della strada (quota e
// curve), a sinistra della carreggiata, rallentano in salita, si fermano se il cavaliere o il cavallo sbarrano la strada,
// e lasciano la vita oltre `vivi` m (il ritardo accumulato resta in memoria per la sessione).
//
// Prestazioni: tutto in poche InstancedMesh condivise (animali, ruote, corde, una per tipo di cassone, una per le
// persone): ~7 chiamate di disegno per tutti i veicoli del blocco, qualunque sia il loro numero, e 0 triangoli per chi
// non si vede (oltre `disegno` m o fuori dall'inquadratura). Gambe degli animali e passo delle persone nel vertex shader.
//
// Coordinate: la posizione vera di un veicolo è (ramo, s, verso) sulla rete del mondo, quindi sopravvive al cambio di
// blocco senza traslazioni; la Scena riceve coordinate locali (mondo − centro del blocco).

import * as THREE from 'three';
import { FORME_CAVALLO as F, MANTELLI as MANTELLI_CAVALLO, geometriaCavalloSemplice } from './cavallo3d.js';
import { creaPersone } from './persone3d.js';
import { _trattiPerProve as trattiStrade } from '../mondo/strade.js';
import { SMALTI, nuovoBlasone } from '../mondo/fazioni.js';
import { dipingiStemma } from './knight3d.js';

export const CARRI = {
  vivi: 1100,          // m dal cavaliere entro cui un veicolo dell'orario esiste davvero
  disegno: 500,        // m dalla camera: oltre non si disegna (docs: «oltre ~500 m forma semplificata o niente»)
  comparsa: 650,       // m: durante il gioco un veicolo prende vita solo oltre questa distanza (fuori vista)
  uscita: 20,          // s: appena partito da una porta compare anche vicino (esce dal borgo)
  massimo: 10,         // veicoli vivi al più
  controllo: 0.5,      // s di gioco tra due letture dell'orario
  saltoTempo: 600,     // s di Scena: un salto del tempo più lungo (riposo, sonno) rimette i veicoli all'orario
  // Intervallo tra due partenze nello stesso verso (s di Scena: 1 s reale = 1 s di Scena, 10 s di gioco). Tarati in Node
  // sul seme 570549: di giorno 1,5 veicoli per blocco con una strada maestra, 0,3 sulle carrarecce.
  intervallo: { maestra: 1800, carrareccia: 5500 },
  vicinoBorgo: 0.4,    // rami che toccano una rocca, un borgo o una città: intervallo × questo (0,5 fino al 29/11)
  // Rami che toccano un villaggio o gli passano entro `raggio` m (richiesta dell'utente, 07/12/2026: «le strade attorno
  // ai villaggi sono quasi vuote»): un secondo orario ogni `intervallo` s, carri da contadini (tabella `villaggio`), i cui
  // veicoli nascono solo entro `raggio` m da un villaggio; poi vanno per la loro strada come gli altri
  vicinoVillaggio: { raggio: 500, intervallo: 1200 },
  esiste: 0.85,        // parte di partenze che esistono
  tipi: {
    maestra: [['carrozza', 0.18], ['carro', 0.52], ['carretto', 0.30]],
    carrareccia: [['carretto', 0.85], ['carro', 0.15]],
    // Maestre che toccano una rocca, un borgo o una città: anche i carri a buoi (carichi pesanti, vicino ai borghi)
    maestraBorgo: [['buoi', 0.22], ['carrozza', 0.15], ['carro', 0.40], ['carretto', 0.23]],
    // Vicino ai villaggi: carri e carretti di contadini, buoi
    villaggio: [['carro', 0.35], ['carretto', 0.40], ['buoi', 0.25]],
  },
  notte: 0.06,         // presenza di notte (chi è in viaggio a notte fonda)
  accelerazione: 0.35, // m/s²
  frenata: 1.6,        // m/s²
  davanti: 4.5,        // m davanti al primo animale: se c'è il cavaliere, il cavallo o un altro veicolo, si ferma
  // Il cavaliere vicino (richiesta dell'utente, 07/12/2026): entro `vicino` m da una sagoma, o sulla strada fino a
  // `davanti` m avanti, il veicolo si ferma e aspetta; riparte quando è oltre di `margine` m in più. Stesse soglie dei
  // viandanti (VIANDANTI.attesa, decisione dell'utente): il comportamento è uguale per tutti.
  attesa: null,
  frenataCavalli: 4,   // m/s²: i cavalieri frenano più dei carri (un messo al galoppo si ferma in ~4 m)
  margine: 0.35,       // m in più attorno alle sagome per decidere che la strada è sbarrata
};

// ─── Cavalieri sulle strade (richiesta dell'utente, 07/12/2026; prima parte: solo aspetto e movimento) ──────────
// Gruppi a cavallo con gli stemmi veri delle casate (fazioni.js, gli stessi del diario), coerenti con la cronaca: chi
// tiene le terre, chi è in guerra, dove passano i confini. Niente orario: come i viandanti, una DENSITÀ per 10 km di
// strada attorno al cavaliere, letta ogni `controllo` s; i gruppi nascono fuori vista e vanno per la loro strada.
// Numeri [da tarare guardando]. `per`: gruppi per 10 km di strada, di giorno; i fattori moltiplicano dove valgono.
export const CAVALIERI = {
  massimo: 4,          // gruppi vivi al più (ognuno fino a 6 cavalli)
  vivi: 1100,          // m dal cavaliere: oltre non esistono (come i veicoli)
  comparsa: 600,       // m: durante il gioco nascono solo oltre
  controllo: 3,        // s tra due letture della densità
  passoCampioni: 120,  // m tra i punti di strada su cui si legge il contesto (rifatti ogni 300 m di cammino)
  confine: 500,        // m: un punto è «vicino al confine» se a questa distanza le terre sono di un altro (o di nessuno)
  fila: 2.7,           // m tra un cavallo e il successivo nella colonna
  sorpasso: { scarto: -2.0, rapido: 1.5 },   // m verso il centro per passare un veicolo lento; m/s di spostamento
  tipi: {
    // Pattuglia della casata che tiene le terre: 2–4, al passo. Più fitta in guerra, ai confini, vicino a borghi e villaggi.
    pattuglia: { per: 0.8, n: [2, 4], vel: 1.7, notte: 0.15, guerra: 2.5, confine: 2, borgo: 1.5, villaggio: 1.3 },
    // Messaggero a cavallo: uno, al trotto (in guerra al galoppo), fra rocche e borghi; anche di notte.
    messo: { per: 0.2, n: [1, 1], vel: 3.4, velGuerra: 5.6, notte: 0.5, guerra: 3, borgo: 1.5, villaggio: 1 },
    // Cavaliere errante: uno, a volte con lo scudiero; stemma minore suo (non di una casata). Ovunque, più vicino ai borghi.
    errante: { per: 0.2, n: [1, 1], scudiero: 0.4, vel: 1.6, notte: 0.05, borgo: 1.5, villaggio: 1 },
    // Squadra della casata nemica nelle terre di una casata in guerra: 3–6, al trotto, rara; di più ai confini.
    nemici: { per: 0.12, n: [3, 6], vel: 3.0, notte: 0.2, confine: 2, assedio: 3, borgo: 1, villaggio: 1 },
    // Il signore col seguito (gualdrappa e 2–3 armati) entro 2,5 km dal suo borgo; raro, a caso (deciso dall'utente)
    signore: { per: 0.1, n: [3, 4], vel: 1.5, notte: 0, borgo: 1, villaggio: 0 },
  },
  stemmiErranti: 8,    // stemmi minori dei cavalieri erranti, fatti una volta per Carta
};

// ─── Viandanti a piedi (terza PR dei veicoli, decisa con l'utente il 29/11/2026) ──────────────────────────────────
// Contadini con la zappa, pellegrini col bordone, venditori ambulanti con la gerla, popolani, bambini vicino ai
// villaggi. Niente orario: altrove c'è solo una DENSITÀ per km di strada (dato astratto, senza stato), vicino al
// cavaliere le persone nascono e muoiono secondo quella densità. Proposta di numeri [da tarare guardando]: di giorno
// in aperta campagna 0,6 per km di maestra e 0,35 di carrareccia; entro 2,5 km da una rocca o un borgo ×4 (città ×5);
// entro 1 km da un villaggio ×3; di notte il 6 %.
export const VIANDANTI = {
  massimo: 20,         // vivi al più
  vivi: 900,           // m dal cavaliere: oltre non esistono
  comparsa: 350,       // m: durante il gioco nascono solo oltre (le persone a 350 m sono pochi pixel)
  disegno: 250,        // m dalla camera: oltre non si disegnano (gli abitanti dei borghi: 110)
  controllo: 1,        // s tra due conti della densità
  densita: { maestra: 1.8, carrareccia: 1.0 },    // per km di strada, di giorno, in aperta campagna
  borgo: { raggio: 2500, fattore: 4, citta: 5 },
  villaggio: { raggio: 1000, fattore: 3 },
  passoCampioni: 50,   // m tra i punti di strada su cui si misura la densità
  centro: 0.3,         // m: il viandante sta questo dentro il limite della parte centrale (CORSIA), a sinistra come i carri
  scansa: 1.3,         // m di lato per scansarsi (sulla banchina)
  davanti: 2.6,        // m davanti: chi sbarra la strada
  attesa: { vicino: 3.5, davanti: 7, margine: 2 },
  // Viandante «importante» (MISSIONI, carri.importante): entro `raggio` m dal cavaliere si ferma, si volta verso di
  // lui e gli va incontro lungo la strada fino a `vicino` m, senza allontanarsi più di `passi` m da dove l'ha notato.
  importante: { raggio: 15, vicino: 2.5, passi: 8, vel: 1.1 },
  // Messaggero (MISSIONI, carri.messaggero): nasce sulla strada da `da` a `a` m di cammino dal punto di strada più
  // vicino al cavaliere (cercato entro `cerca` m), la percorre, poi va dritto al cavaliere e si ferma a `fermo` m
  // (`fermoCavallo` in sella); se il cavaliere si allontana oltre `segue` m gli va di nuovo vicino. Velocità in m/s.
  messaggero: { da: 150, a: 300, cerca: 400, vel: 1.45, velCavallo: 3.2, campo: 1.2, campoCavallo: 1.6, fermo: 2.5,
    fermoCavallo: 3.6, segue: 6, rallenta: 25 },   // il cavaliere vicino: si ferma e lo guarda (vale anche per i carri)
  // Chi s'incontra: [tipo, peso] per luogo
  tipi: {
    // metà dei contadini sono contadine (decisione dell'utente, 21/12/2026)
    borgo: [['contadino', 0.14], ['contadina', 0.14], ['popolano', 0.17], ['popolana', 0.15], ['venditore', 0.15], ['pellegrino', 0.1], ['bambino', 0.15]],
    villaggio: [['contadino', 0.19], ['contadina', 0.19], ['popolana', 0.2], ['popolano', 0.12], ['bambino', 0.25], ['venditore', 0.05]],
    campagna: [['pellegrino', 0.32], ['venditore', 0.25], ['contadino', 0.125], ['contadina', 0.125], ['popolano', 0.18]],
  },
};
CARRI.attesa = VIANDANTI.attesa;
const PERSONE_VIA = {
  contadino: { ruolo: 'popolano', attrezzo: 'zappa', vel: 1.25, n: 3, nome: 'Un contadino',
    riga: '«La terra è dura quest\'anno, ma non mente.» Si rimette la zappa in spalla e tira dritto.' },
  contadina: { ruolo: 'contadina', attrezzo: 'zappa', vel: 1.2, n: 3, nome: 'Una contadina', vesti: ['#6b6a3a', '#7a5a48', '#5a5a34', '#6a6a50'],
    riga: '«Il grano non si semina da solo, signore.» Si rimette la zappa in spalla e tira dritto.' },
  pellegrino: { ruolo: 'popolano', attrezzo: 'pellegrino', vel: 1.15, n: 3, nome: 'Un pellegrino', vesti: ['#4a4038', '#5a5048', '#3e3a36'],
    riga: '«Vado al santuario, a piedi come si deve. Pregate per me, cavaliere, e io per voi.»' },
  venditore: { ruolo: 'popolano', attrezzo: 'gerla', vel: 1.05, n: 3, nome: 'Un venditore ambulante', vesti: ['#6a2c2a', '#2f4a6a', '#5a4a2a'],
    riga: '«Aghi, nastri, coltelli e sale! Per un cavaliere, prezzo da amico.»' },
  popolano: { ruolo: 'popolano', vel: 1.35, n: 3, nome: 'Un viandante', riga: 'Un cenno del capo, e tira dritto per la sua strada.' },
  popolana: { ruolo: 'popolana', vel: 1.25, n: 3, nome: 'Una contadina', vesti: ['#7a5a48', '#6a6a50', '#8a6a5a', '#5a5040'],
    riga: '«Buona giornata, signore. Al mercato si va presto, o non resta niente.»' },
  bambino: { ruolo: 'bambino', vel: 1.1, n: 3, nome: 'Un bambino', riga: 'Vi fissa a bocca aperta, poi scappa via ridendo.' },
};

// ─── Battute per strada (richiesta dell'utente, 29/11/2026): colore per mestiere e stagione, la meta, una voce ───
// I testi stanno qui; main.js li compone con la meta vera (rotta) e una voce sui luoghi vicini non ancora visti.
// Il Passo (ora canonica) in corso: chi ci ha già parlato in questo Passo non si fa più notare (carri.parlato).
const passoDiOra = () => (typeof Calendar !== 'undefined' ? Calendar.passiTotali : 0);
// Stagioni: 0 primavera · 1 estate · 2 autunno · 3 inverno (Calendar.stagione); `tutte` vale sempre.
export const BATTUTE = {
  // Modelli (js/data/voci.js, Voci.componi): {a|b} una scelta, {villaggio} un villaggio vicino, {borgo} il borgo più
  // vicino, {signore} chi comanda, {casata} la casata di queste terre. Pescati dal seme senza ripetere finché la lista
  // non è finita. La prima battuta di carrettiere, bovaro, postiglione e scorta resta senza scelte: è anche la riga di
  // riserva quando la Carta non c'è.
  colore: {
    contadino: { tutte: ['«La terra è dura, ma {non mente|ripaga chi la lavora}.»', '«Dio ci mandi pioggia quando serve, e non {il giorno del raccolto|il giorno della fiera}.»',
      '«Il padrone vuole la sua parte, il prete la sua. Al contadino {resta la zappa|restano i calli}.»',
      '«{Il bue è vecchio|L\'aratro è rotto}, e il fabbro {di {villaggio}|del borgo} vuole tre monete. {Tre!|Come se crescessero nei campi.}»',
      '«{Mio figlio vuole fare il soldato|Mio figlio è scappato al borgo}. Chi zappa, quando io non ce la farò più?»',
      '«{Le talpe|I cinghiali} mi hanno rovinato {il campo di rape|mezzo orto}. {Fate qualcosa voi, cavaliere?|Il signore non caccia mai da queste parti.}»',
      '«{Al signore {signore}|Al castello} portiamo {un pollo a Natale e le uova a Pasqua|la decima, e il resto se lo prende il tempo}.»'],
      0: ['«Si semina adesso, o a luglio si piange.»', '«{Il gelo ha spaccato|La brina ha bruciato} {i germogli|le viti}: {si ricomincia|pazienza}.»'],
      1: ['«Col caldo che fa, si lavora all\'alba e si dorme a mezzogiorno.»'],
      2: ['«Vendemmia magra, ma il vino sarà buono.»'], 3: ['«D\'inverno si ripara, si fila e si prega.»'] },
    pellegrino: { tutte: ['«Pace a voi, {cavaliere|figliolo|signore}.»', '«Porto un voto, e non mi fermo finché non l\'ho sciolto.»',
      '«La strada è lunga, ma ogni passo conta {per l\'anima|davanti a Dio}.»',
      '«Vengo {da lontano|da oltre i monti|da {borgo}}{, e vado ancora più lontano|}. {I piedi lo sanno|Le scarpe no, non lo sanno più}.»',
      '«{Ho dormito dai frati|Mi ha ospitato un pastore} {ieri notte|l\'altra notte}: {Dio gliene renda merito|pane nero e un tetto, che altro serve}.»',
      '«Sapete se {la strada per {borgo}|il ponte più avanti} è {sicura|in piedi}? {Ho sentito brutte storie|Non mi fido più di nessuno}.»',
      '«{Porto una reliquia|Porto una lettera del mio parroco}: {non chiedetemi cosa c\'è dentro|la tengo sul cuore}.»'],
      3: ['«Il freddo è penitenza anche lui.»'] },
    venditore: { tutte: ['«Aghi, nastri, coltelli e sale! Per un cavaliere, {prezzo da amico|prezzo da fratello}.»',
      '«Compro dove costa poco e vendo dove manca. {Così si campa|Questo è il mestiere}.»', '«Al mercato {del borgo|di {borgo}} pagano bene {la pece e il sale|gli aghi e il filo}.»',
      '«{Il dazio al ponte|La gabella della porta} mi mangia {metà del guadagno|un terzo della merce}. {E poi dicono che i mercanti sono ricchi|Il resto lo mangia la strada}.»',
      '«{Pettini d\'osso|Fibbie di ottone|Specchietti di stagno}{, roba fine|}: {per la vostra dama|per voi o per chi volete}, cavaliere?»',
      '«{A {villaggio}|Nei villaggi} non vendo niente: {pagano in uova|non hanno monete}. {Le uova non si portano lontano|E le uova si rompono}.»'],
      2: ['«Prima della neve bisogna aver venduto tutto.»'] },
    popolano: { tutte: ['Un cenno del capo: «Buona strada.»', '«Si va, si va: {chi sta fermo non mangia|chi si ferma è perduto}.»', '«Brutti tempi per chi viaggia {solo|di notte}.»',
      '«{Vado a giornata|Cerco lavoro} {al mulino|da un fabbro|dove capita}. {Non sapete di qualcuno che paga?|Le braccia ci sono, il lavoro no.}»',
      '«{Torno da {borgo}|Vengo dal mercato}: {ho venduto tutto|non ho venduto niente}. {Per una volta si mangia|Si stringe la cinghia}.»',
      '«{Buongiorno|Salute}, {cavaliere|signore}. {Bella bestia, il vostro cavallo|Bella spada}{: costa più di casa mia|}.»'] },
    popolana: { tutte: ['«Buona giornata, signore. Al mercato si va presto, o non resta niente.»', '«Porto le uova al borgo: {chi le compra, le paga|chi le rompe, le paga}.»',
      '«{Mio marito|Mio fratello} lavora {al mulino|nei campi di {villaggio}}{, da mattina a sera|}: {non lo vedo mai|torna sempre stanco morto}.»',
      '«{Ho lavato i panni al fiume|Vengo dal lavatoio}: {l\'acqua è fredda come la morte|le mani non le sento più}.»',
      '«{Le erbe|I funghi} del bosco {li conosco tutti|li raccolgo da bambina}. {Quelli col cappello rosso no, mai|Chi non li conosce, li lasci stare}.»'],
      0: ['«I prati sono pieni di fiori: le capre ingrassano.»'] },
    bambino: { tutte: ['Vi fissa a bocca aperta. «È vero che i cavalieri non hanno paura di niente?»', '«Il vostro cavallo {morde|scalcia|ha un nome}?»',
      'Ride e scappa, poi si volta: «Mia {nonna|madre} dice che i cavalieri portano guai!»',
      '«{Da grande|Quando sarò grande} {farò il cavaliere|avrò una spada vera} anch\'io. {Mio padre dice di no|Ho già un bastone}.»',
      '«{Mi fate toccare la spada?|Posso salire sul cavallo?} {Solo un poco|Non lo dico a nessuno}!»',
      '«{Ho visto un lupo|Ho trovato un nido di falco} {ieri|nel bosco}! {Davvero|Lo giuro}!»'] },
    carrettiere: { tutte: ['«Fate largo alle ruote, cavaliere, che il carico pesa.»', '«Questa strada la conosco a memoria: {ogni buca ha un nome|so dove si rompono le ruote}.»',
      '«{Porto grano|Porto vino|Porto sale} {a {borgo}|al mercato}. {Se arriva intero|Se non piove}, mi pagano.»',
      '«{Il mulo|Il cavallo} {è vecchio|è testardo}, ma {conosce la strada meglio di me|non mi ha mai lasciato a piedi}.»',
      '«{Ruote nuove|Un asse nuovo}: il carradore {di {villaggio}|del borgo} {ci ha messo una settimana|mi ha spellato vivo}.»'] },
    bovaro: { tutte: ['«Piano, piano: i buoi non hanno fretta, e io nemmeno.»', '«Legna per il borgo. {Tre giorni di strada per due di fuoco|Il bosco è lontano e l\'inverno vicino}.»',
      '«{Questi due|Questi buoi} {tirano più di quattro cavalli|valgono più di casa mia}. {E mangiano meno|E non si lamentano}.»',
      '«{Al signore|Al castello} serve {pietra per le mura|legna per le cucine}. {Noi portiamo|Noi tiriamo}, lui paga. {Quando paga|Ogni tanto}.»'] },
    postiglione: { tutte: ['«Il mio signore non ama fermarsi. Dite in fretta.»', '«Cavalli buoni, ma la carrozza è {un forno|una tortura}.»',
      '«{Cambiamo i cavalli|Ci fermiamo} {a {borgo}|alla prossima stazione}. {Poi via di nuovo|Il mio signore ha fretta}.»',
      '«{Il mio padrone|La dama} {va a nozze|va a un funerale|va dal suo signore}{, e non mi ha detto altro|. Io guido e basta}.»'] },
    scorta: { tutte: ['«Siamo di scorta. Passate oltre, cavaliere, e senza mano alla spada.»', '«Per strada ci sono più briganti che {pietre miliari|alberi}.»',
      '«{Il mio signore|Chi scortiamo} {paga bene|paga poco} e parla meno. {Va bene così|Meglio così}.»',
      '«{Non vi conosco|Non portate colori che conosco}, cavaliere. {Tenete la distanza|Restate dove siete}{, per cortesia|}.»'] },
  },
  // Meta del viaggio: {meta} il nome, {dove} la direzione, {quanto} il tempo di cammino
  meta: ['«Vado {meta}, {quanto}.»', '«Sono diretto {meta}: {quanto}, se {le gambe tengono|il tempo regge}.»', '«{Meta}, {dove}: {se le gambe reggono, ci arrivo presto|ci arrivo, prima o poi}.»',
    '«{Torno|Vado} {meta}, {dove}. {Sono {quanto}|È {quanto}}{, a passo d\'uomo|}.»', '«{Meta}. {Quanto}{, dicono|, se non mi fermo}.»',
    '«Ho da fare {meta}{, {dove}|}: {quanto}. {Mi aspettano|Non posso tardare}.»'],
  metaIncerta: ['«Fino al crocevia, poi si vedrà.»', '«Dove mi porta la strada: {oggi qui, domani là|dove c\'è lavoro}.»', '«{Non lo so ancora|Dipende dal tempo}{, cavaliere|}. {Si va|Si cammina}.»'],
  bambinoMeta: ['«Torno a casa, è laggiù!» Indica {dove}.', '«{Mia madre mi aspetta|Devo portare il pane a casa}!» E corre via, {dove}.'],
  // Voci sui luoghi: {dove} direzione, {quanto} tempo di cammino, {nome} il nome se c'è; una per tipo di sito
  voci: {
    rovina: ['Dicono che {dove}, {quanto}, ci siano rovine antiche: {chi fossero i padroni, non se lo ricorda nessuno|i vecchi ne raccontano di ogni colore}.',
      '{Mio nonno|Mio padre} diceva che {dove}, {quanto}, c\'era un castello. Ora ci sono solo {pietre e serpi|pietre e rovi}.',
      '{Le rovine di {nome}|Delle rovine}, {dove}, {quanto}: {i muri stanno ancora in piedi, chissà come|ci pascolano le capre, e non vogliono entrare}.'],
    abbandonato: ['{Dove}, {quanto}, c\'è un villaggio vuoto. Nessuno sa perché se ne siano andati {tutti|in una notte}.',
      '{Case vuote|Un borgo morto}, {dove}, {quanto}. {La peste, dicono|Una lite col signore, dicono}{. Io non ci passo|}.'],
    grotta: ['C\'è una grotta {dove}, {quanto}: {asciutta, dicono, e c\'è chi ci ha passato la notte|un riparo, se la pioggia vi coglie per strada}.',
      'C\'è una grotta {dove}, {quanto}. {Mia nonna diceva che ci stavano i draghi|Da bambini ci raccontavano che ci abitasse un orco}{, ma mia nonna ne diceva tante|. Storie da bambini}.',
      '{Una grotta|Un buco nella roccia}, {dove}, {quanto}. {Chi ci si è riparato dice che è asciutta|Un tetto di pietra, per chi non trova di meglio}.'],
    eremo: ['{Dove}, {quanto}, vive un eremita, lassù da solo. {Parla poco|Non scende mai al villaggio}, dicono.',
      'L\'eremita {dove}, {quanto}: {c\'è chi dice che sia un santo e chi un matto|chi fosse prima, nessuno lo sa}. {Storie|Io non l\'ho mai visto}.',
      // L'eremo cura davvero (#640, alla porta della cella): la promessa si può dire.
      '{Dove}, {quanto}, c\'è un eremita che {cura chi è ferito|medica le ferite con le erbe}{, e non chiede niente|, a chi bussa alla cella|}.'],
    fantastico: ['{Dove}, {quanto}, c\'è un posto di cui i vecchi raccontano storie strane. {Io non ci credo|Chi ci crede, chi no}.',
      '{Dove}, {quanto}, c\'è un posto che la gente evita. {Perché, nessuno lo sa dire|Dicono che porti male}.',
      '{Mia nonna|Il vecchio pastore} diceva che {dove}, {quanto}, {ci ballavano le fate|ci si perde anche di giorno}. {Storie da veglia|Ma ne diceva tante}.'],
    accampamento: ['Dicono che {dove}, {quanto}, si accampi a volte gente di passaggio. {Chi siano, nessuno lo sa|Io giro al largo}.',
      '{Dove}, {quanto}, c\'è un posto dove {si fermano i viandanti|qualcuno ha acceso fuochi, tempo fa}. {Oggi chissà|Io non ci passo volentieri}.'],
    capanna: ['{Dove}, {quanto}, stanno i pastori: se chiedete con garbo, {latte e formaggio non mancano|un posto vicino al fuoco c\'è}.',
      'Una capanna di pastori {dove}, {quanto}: {d\'estate c\'è sempre qualcuno|ci si ripara dalla pioggia}.'],
    monastero: ['I frati del monastero {dove}, {quanto}, non chiudono la porta a nessuno.',
      '{Il monastero di {nome}|Il monastero}, {dove}, {quanto}: {i frati fanno un formaggio che non ha pari|le campane si sentono fin qui, col vento giusto}.'],
    mulino: ['C\'è un mulino {dove}, {quanto}: il mugnaio {sa tutto di tutti|parla più di quanto macina}.',
      'Il mulino {dove}, {quanto}, {macina anche di notte|ha la ruota nuova}: {il mugnaio è un uomo onesto, per essere un mugnaio|si paga in farina}.'],
    ospizio: ['Se passate il valico, l\'ospizio {dove}, {quanto}, vi salva la pelle quando nevica.',
      '{L\'ospizio|La casa dei frati} {dove}, {quanto}: {pane, fuoco e una coperta|un tetto per chi passa il valico}.'],
    villaggio: ['{Dove}, {quanto}, c\'è un villaggio: gente povera, ma ospitale.',
      '{{Nome}|Un villaggio}, {dove}, {quanto}: {lì il pozzo ha l\'acqua più buona della valle|lì fanno il pane più buono}, {dicono loro|a sentir loro}.',
      '{A {nome}|Al villaggio}, {dove}, {quanto}, {la gente è chiusa ma onesta|si litiga da sempre coi vicini}{, dicono|}.'],
  },
  // Voci con una promessa piccola su un posto vero (main.js: lo spunto si registra solo quando si dice una di queste;
  // Incarichi.spunto, chiave 'grotta.voce': frugando la grotta si trova qualche moneta, una volta sola).
  promesse: {
    grotta: ['C\'è una grotta {dove}, {quanto}: {c\'è chi ci ha trovato qualche moneta|qualcuno ci ha nascosto qualcosa, dicono}{, ma non è roba da far ricco nessuno|. Poca cosa, credo|}.',
      '{Mio cugino|Un pastore} giura che nella grotta {dove}, {quanto}, {qualcuno ha lasciato un sacchetto|c\'è un buco nella roccia con dentro qualche moneta}. {Poca roba, ma è vero|Io non ci sono andato}.'],
  },
  // Posti naturali (MISSIONI, Vagare PR 5): voci per variante (Naturali.chiave: il masso erratico ha le sue). «La polla» si
  // dice «sorgente» (decisione dell'utente, 17/12/2026).
  vociNaturali: {
    albero: ['C\'è una quercia {dove}, {quanto}, {così vecchia che c\'era prima del castello|che non l\'abbracciano tre uomini}{, dicono|}.'],
    masso: ['{Dove}, {quanto}, c\'è un masso col buco: {chi ci passa attraverso, dicono, ha fortuna|i ragazzi ci passano in mezzo per scommessa}.'],
    erratico: ['C\'è un masso grande come una casa {dove}, {quanto}, {solo in mezzo all\'erba|che nessuno sa chi ce l\'abbia messo}{. Il diavolo, dice mia nonna|}.'],
    polla: ['{Dove}, {quanto}, c\'è una sorgente {che non gela mai|con l\'acqua più fredda della valle}{: i pastori ci portano le bestie|}.'],
    cascata: ['{Dove}, {quanto}, il torrente fa un salto {alto come una torre|con una pozza verde sotto}{. D\'estate ci si bagna|}.'],
    sperone: ['C\'è uno sperone di roccia {dove}, {quanto}: {da lassù si vede mezza valle|ci salgono i cacciatori a guardare}.'],
    radura: ['{Dove}, {quanto}, nel bosco c\'è una radura {piena di more, a stagione|dove crescono i funghi buoni}{, ma non dite che ve l\'ho detto io|}.'],
    alveare: ['C\'è un albero cavo {dove}, {quanto}, {pieno di api|con dentro il miele selvatico}{. Chi ci mette le mani, però, se le ricorda|}.'],
    stagno: ['{Dove}, {quanto}, c\'è uno stagno {nero come l\'inchiostro|pieno di canne}{: di notte ci gracidano le rane come dannate|}.'],
    tana: ['{Dove}, {quanto}, sotto un albero caduto, c\'è una tana di lupo{. Io lì non ci passo|. State attento al cavallo}.'],
    pietraIncisa: ['C\'è una pietra ritta {dove}, {quanto}, con una mano scolpita sopra{. Dicono che indichi qualcosa|. Roba dei vecchi}.'],
  },
  // Con la promessa (Incarichi.spunto, chiave 'naturale.voce'): lì si trova quel che la voce dice (Naturali.PROMESSE).
  promesseNaturali: {
    albero: ['{Mio nonno|Un vecchio del villaggio} diceva che fra le radici della quercia {dove}, {quanto}, {qualcuno ha sepolto un borsellino|c\'è un sacchetto nascosto}{. Poca cosa, ma vera|}.'],
    masso: ['Sotto il masso col buco, {dove}, {quanto}, {un mulattiere ha nascosto qualche moneta|c\'è una fessura con dentro qualcosa}{, giura chi l\'ha visto|}.'],
    erratico: ['Sotto il grande masso {dove}, {quanto}, {un ladro ha nascosto la sua parte|qualcuno ha lasciato un sacchetto}{, e non è più tornato a prenderla|}.'],
    pietraIncisa: ['Ai piedi della pietra con la mano, {dove}, {quanto}, {c\'è una buca coperta da una lastra|qualcuno ha seppellito qualcosa}{. Dicono|}.'],
  },
  // Voci vaghe, senza un posto (le voci «false» di main.js, VOCI_STRADA.falsa): dicerie che non promettono nulla di preciso.
  vociVaghe: ['Dicono che da queste parti ci siano {grotte|rovine|torri vuote} piene di storie. {Io non ci sono mai stato|Chi ci crede, chi no}.',
    '{Mio nonno|Un vecchio del villaggio} raccontava di {un tesoro sepolto|un castello sparito|una strega} {da qualche parte, qui intorno|nei boschi di queste parti}. {Dove, non l\'ha mai detto|Storie da veglia}.',
    '{Si dice|Dicono} che {nei boschi|sulle colline} {si accampi gente strana|si sentano corni di notte}. {Io non ho visto niente|Ma chi lo dice non c\'è mai stato}.',
    '{Ogni tanto|A volte} {qualcuno giura|si sente dire} di {luci nei boschi|canti sotto terra}. {Vino, dico io|Chiacchiere da taverna}.'],
  finito: ['«Altro non so, cavaliere.»', '«Vi ho detto quel che so. Buona strada.»', '«{Altro non saprei|Di più non so}{, signore|}. {Che Dio vi accompagni|Buon viaggio}.»',
    '«{Ho già chiacchierato troppo|Devo andare}{, cavaliere|}. {Buona strada|Statemi bene}.»'],
  // Chiacchiere senza informazioni utili (richiesta dell'utente, 30/11): mescolate a meta e voci in ordine casuale, così
  // non si sa quando una persona ha finito di dire cose che servono.
  chiacchiere: {
    tempo: ['«Stanotte ha tirato un vento che pareva {la fine del mondo|il diavolo in persona|un esercito}.»', '«Il cielo dice pioggia per {domani|i prossimi giorni}. Il cielo {mente spesso|non ci prende mai|fa quel che vuole}.»',
      '«Che caldo, eh? O che freddo. Qui non c\'è mai {una via di mezzo|una stagione giusta}.»', '«Le rondini volano basse: {brutto segno|domani piove|lo dice anche mia nonna}.»',
      '«{La nebbia|La brina} {dell\'altro giorno|di ieri} {non lasciava vedere la punta del naso|copriva tutto}. {Poi il sole se l\'è mangiata|Roba da perdersi}.»',
      '«{Il fiume è grosso|Il torrente è in piena} {da tre giorni|dopo la pioggia}: {i mulini girano|i guadi sono chiusi}.»',
      '«{Mio nonno|Il prete} dice che {sarà un inverno lungo|sarà un anno di grandine}. {Lui lo sente nelle ossa|Speriamo che sbagli}.»',
      '«{Sulle colline|Verso {villaggio}} {è caduta la grandine|ha nevicato} {l\'altra notte|ieri}. {Qui niente, grazie a Dio|Qui solo vento}.»',
      '«{Il vento viene dal mare|Tira vento da nord}: {domani cambia il tempo|stanotte gela|porterà pioggia}.»'],
    prezzi: ['«Il sale costa come {l\'argento|il pepe|l\'oro}, quest\'anno.»', '«Al mercato il pane è salito di nuovo. Il fornaio dice che è colpa {del mulino|del signore|della pioggia}.»',
      '«{Una gallina|Due uova e una gallina} per un paio di scarpe! {Dove andremo a finire|Roba da matti}.»', '«I mercanti di fuori comprano tutto e {rivendono caro|ci lasciano le briciole|fanno i prezzi loro}.»',
      '«{Una vacca|Un bue} {a {borgo}|al mercato} costa {quanto una casa|tre anni di raccolto}. {Chi se la può permettere?|Io mi tengo il mio}.»',
      '«{Il ferro|Il vino} è caro {da quando c\'è quella gabella|da due anni}. {Chi lo vende ride|Noi no}.»',
      '«{A {villaggio}|In campagna} la farina costa meno, ma {il mugnaio ruba sul peso|bisogna portarsela a spalle}.»',
      '«{Un paio di stivali|Un mantello buono} {mi è costato|costa} {quanto un maiale|un mese di lavoro}. {E dura meno|E già perde le cuciture}.»'],
    pettegolezzi: ['«La figlia del mugnaio si sposa col fabbro. Ma lei guardava {il garzone|il pastore|un soldato}, si dice.»',
      '«Il prete {beve|gioca a dadi|russa durante i vespri}, ma la messa la dice bene.»', '«Mio cognato giura di aver visto un lupo grande come un vitello. Mio cognato {beve|ci vede doppio|racconta storie}.»',
      '«{Al borgo|A {villaggio}} si litiga per un pozzo. {Da tre generazioni|Da prima che io nascessi}.»',
      '«{Il castellano|Il fattore del signore} {ha una amante a {villaggio}|non paga mai il fabbro}. {Lo sanno tutti|Ma non l\'ho detto io}.»',
      '«{La vedova del calzolaio|La moglie dell\'oste} {si risposa|ha cacciato il marito}{, e fa bene|}. {Il borgo non parla d\'altro|Che storia}.»',
      '«{Il figlio del signore|Il nipote del castellano} {va a caccia tutti i giorni|non sa tenere la spada}. {Bella speranza per queste terre|Dio ci aiuti}.»',
      '«{Il fabbro di {villaggio}|Il mugnaio} {ha vinto una vacca ai dadi|ha perso la mula ai dadi}. {Sua moglie non gli parla più|Sua moglie lo cerca col mattarello}.»',
      '«{Due fratelli|Due vicini} {di {villaggio}|del borgo} {non si parlano da vent\'anni|si sono presi a bastonate} per {un confine|un albero di noci}.»'],
    domande: ['«E voi, {cavaliere|signore}, da dove venite?»', '«Avete mai visto il mare? {Io mai|Dicono che è salato tutto|Mio zio sì, dice}.»', '«È vero che i cavalieri giurano {su una spada|sul Vangelo e sulla spada}?»',
      '«Quanto costa un cavallo come il vostro? {No, non ditemelo|Lasciate stare, non voglio saperlo|Più di me, scommetto}.»',
      '«{Avete mai ucciso un uomo|Avete mai visto una battaglia}, cavaliere? {Non dite niente, si vede|Scusate, non sono affari miei}.»',
      '«{Servite il signore {signore}|Siete della {casata}}? {Non si capisce dai colori|Chiedo per sapere chi salutare}.»',
      '«{Sapete leggere|Sapete scrivere}, cavaliere? {Io no, ma conto meglio del fattore|Mio figlio vorrebbe imparare}.»',
      '«{Avete fame|Avete sete}? {C\'è una fonte qui vicino|Ho del pane, se volete}{, ma poco|}.»'],
    proverbi: ['«Chi va piano va sano, e chi va forte trova {i briganti|il fosso|il guaio}.»', '«{Strada lunga, borsa corta|Borsa corta, strada lunga|Lunga la strada, corti i soldi}.»',
      '«A ogni santo la sua candela, a ogni oste {il suo vino annacquato|il suo conto sbagliato}.»', '«Chi semina vento raccoglie tempesta, e chi semina grano raccoglie {tasse|la gabella|i debiti}.»',
      '«{Cavallo che non mangia|Bue che non ara}, padrone che non dorme.»', '«{Chi ha la spada|Chi comanda} ha sempre ragione, finché {non incontra una spada più lunga|non trova chi comanda più di lui}.»',
      '«{Acqua passata|Grano mietuto} non torna{ al mulino| nel campo}.»', '«{Chi dorme non piglia pesci|Chi dorme non miete}{, e chi veglia non piglia sonno|}.»',
      '«{Casa mia, casa mia|Il pane di casa}, {per piccina che tu sia|sa sempre di buono}.»', '«{Il lupo perde il pelo|La volpe perde il pelo}, ma non il vizio{, cavaliere|}.»',
      '«{Meglio un asino vivo che un dottore morto|Meglio un uovo oggi che una gallina domani}{, dico io|}.»'],
    strada: ['«Più avanti la strada è tutta buche: {badate al cavallo|andate piano|tenete la destra}.»', '«Ai guadi, dopo la pioggia, l\'acqua arriva {alla pancia dei cavalli|alle ginocchia|al petto}.»',
      '«Di notte non andate da soli: {non per i lupi, per gli uomini|i lupi si sentono, gli uomini no}.»', '«I ponti vecchi passateli a piedi, cavaliere: {non si sa mai|ne ho visto cadere uno}.»',
      '«Ai crocevia guardate {i cartelli|le maestà}: {chi non sa leggere conta le croci|meglio chiedere che sbagliare strada}.»',
      '«{Dopo la pioggia|Col disgelo} {le strade di campagna|i sentieri del bosco} {diventano fango|si mangiano gli stivali}: {meglio le strade grandi|chi ha fretta, giri largo}.»',
      '«{I gabellieri del ponte|Le guardie alla porta} {vogliono una moneta|chiedono chi siete}{, anche ai cavalieri|, sempre|}.»'],
    lavoro: ['«{Ho lavorato|Sono stato a giornata} {al mulino di {villaggio}|nei campi del signore} {tutta la settimana|da lunedì}: {due monete e la minestra|la schiena rotta e tre monete}.»',
      '«{Il raccolto|La mietitura} {comincia fra poco|è stata buona}: {servono braccia|il fattore cerca gente|si mangerà, quest\'anno}.»',
      '«{Faccio il carbonaio|Taglio legna} {nel bosco sopra {villaggio}|sulle colline}: {il fumo non va più via dai vestiti|mia moglie dice che puzzo di bosco}.»',
      '«{Il fabbro|Il carradore} {cerca un garzone|vuole un ragazzo forte}{ a {borgo}|}. {Mio figlio no, è troppo pigro|Peccato che io sia vecchio}.»',
      '«{Le pecore|Le capre} {di {villaggio}|del signore} {vanno all\'alpeggio|scendono dai pascoli} {fra una settimana|domani}: {ci vuole gente coi cani|un lavoraccio}.»',
      '«Ho riparato {il tetto|il muro} {della pieve|del mulino} {per niente|per un sacco di farina}. {Dio me ne renderà merito|Il prete dice che è per l\'anima}.»'],
    signori: ['«{Il signore {signore}|Il nostro signore} {va a caccia ogni settimana|non si vede mai al borgo}{, dicono|}. {Beato lui|Meglio così}.»',
      '«{La {casata}|Il castello} {chiede più grano quest\'anno|ha messo guardie nuove alla porta}. {Chissà perché|Qualcosa bolle in pentola}.»',
      '«{Il signore {signore}|Il castellano} {è giusto|è duro}, ma {non ruba|mantiene la parola}. {Ce ne sono di peggio|Si poteva stare peggio}.»',
      '«{Quelli della {rivale}|I vicini} {guardano le nostre terre|vorrebbero i nostri pascoli} {da sempre|da anni}. {Che ci provino|Speriamo di no}.»',
      '«{Alla rocca|Al palazzo} {hanno fatto festa|hanno suonato le trombe} {ieri sera|tutta la notte}: {nozze, o un erede|chissà cosa festeggiano i signori}.»'],
    bestie: ['«{Una volpe|Una faina} mi ha {mangiato tre galline|svuotato il pollaio} {la settimana scorsa|l\'altra notte}. {La prossima volta la aspetto col forcone|Maledetta}.»',
      '«{I cinghiali|I cervi} {scendono a {villaggio}|entrano negli orti} {di notte|col buio}: {nessuno può cacciarli, sono del signore|e guai a toccarli}.»',
      '«{Il mio cane|Il cane del pastore} {sente i lupi da un miglio|abbaia alla luna}{, e non sbaglia mai|, e io non dormo}.»',
      '«{Ho visto un falco|Un\'aquila} {portarsi via un agnello|girare sopra il gregge}: {roba da non credere|a momenti lo prendeva}.»',
      '«{Il mio asino|La mia mula} {è più furbo di me|sa la strada da sola}: {se si ferma, c\'è un motivo|lo ascolto sempre}.»'],
  },
};
BATTUTE.colore.contadina = BATTUTE.colore.contadino;   // le stesse battute dei contadini

// Per tipo: velocità in piano (m/s), semilarghezza (m), animali, ruote (raggio, interasse, carreggiata), lunghezze.
/**
 * Parte centrale della carreggiata (richiesta dell'utente, 05/12/2026: «sembrano nell'erba»): la ruota esterna di un
 * veicolo e il viandante stanno entro il 35 % della larghezza dal centro, ciascuno sul suo lato (a sinistra). Semi-
 * larghezze come js/mondo/strade.js (maestra 3,5 m, carrareccia 2,25): limite 2,45 m e 1,58 m; sulle carrarecce i carri
 * stanno quasi al centro. Stessa regola delle persone di borghi e villaggi.
 */
export const CORSIA = 0.35;
const limiteCorsia = (r) => CORSIA * 2 * (r.classe === 'maestra' ? 3.5 : 2.25);

const TIPI = {
  // buoi: plaustro a due ruote piene, coppia aggiogata (`coppia`: m dall'asse della strada a ciascun bue)
  buoi: { vel: 0.75, mezza: 0.95, animali: [2, 2], ruota: 0.7, interasse: 0, carreggiata: 0.86, passo: 0, stacco: 3.6, coppia: 0.55 },
  carrozza: { vel: 1.35, mezza: 1.0, animali: [2, 4], ruota: 0.62, interasse: 3.0, carreggiata: 0.9, passo: 2.7, stacco: 2.7 },
  carro: { vel: 1.2, mezza: 0.8, animali: [1, 2], ruota: 0.5, interasse: 2.2, carreggiata: 0.74, passo: 2.6, stacco: 2.35 },
  carretto: { vel: 1.05, mezza: 0.75, animali: [1, 1], ruota: 0.6, interasse: 0, carreggiata: 0.7, passo: 0, stacco: 2.45 },
  // cavalieri sulle strade: solo cavalli in fila (CAVALIERI), niente cassa né ruote
  cavalcata: { vel: 1.7, mezza: 0.45, animali: [1, 6], ruota: 1, interasse: 0, carreggiata: 0, passo: 2.7, stacco: 0 },
};

// Mantelli: [mantello, crini e gambe]. Cavalli da tiro e da viaggio; muli e asini per i carretti.
const MANTELLI = {
  // i manti naturali e smorzati del cavallo del cavaliere (cavallo3d.js, MANTELLI, 22/12/2026): [mantello, crini e gambe]
  cavallo: MANTELLI_CAVALLO.map((m) => [m[1], m[3]]),
  mulo: [['#5a4030', '#2e2219'], ['#6b5644', '#3a2c20'], ['#3e3029', '#1d1612']],
  asino: [['#7d7468', '#3f3a34'], ['#5e4a3a', '#2e241c'], ['#8a8072', '#4a443c']],
  // Buoi: grigio chiaro delle razze da lavoro dell'Appennino, fromentino, rosso bruno; [mantello, muso, coda e unghioni]
  bue: [['#b3ab9e', '#3a322c'], ['#a89c8a', '#3a322c'], ['#9a7a56', '#2e241c'], ['#7a4a2e', '#2a1e16']],
};
const LIVREE = ['#8a1010', '#2a3f6e', '#2f5a34', '#6a2c5a', '#7a5a14'];
const VESTI = ['#6b5a44', '#7a6a50', '#5a4a3a', '#8a7458', '#5a5040', '#6a6a50'];
const PELLE = ['#d9b08c', '#c99872', '#b07d5a', '#e0bd9a'];

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

// ─── Orario e rete (senza grafica: si prova in Node) ─────────────────────────────────────────────────────────────

/** Numero pseudo-casuale in [0, 1) da interi (stesso risultato a ogni avvio). */
export function tiro(a, b = 0, c = 0, d = 0) {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d) ^ Math.imul(d | 0, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Quanti viaggiano a quell'ora (0–24): pieno di giorno, crepuscoli graduali, quasi nessuno di notte. */
export function presenzaDelGiorno(ora, notte = CARRI.notte) {
  if (ora >= 7 && ora <= 17) return 1;
  if (ora > 17 && ora < 20) return lerp(1, notte, (ora - 17) / 3);
  if (ora > 5 && ora < 7) return lerp(notte, 1, (ora - 5) / 2);
  return notte;
}

function lunghezza(xs, zs) {
  let l = 0;
  for (let i = 1; i < xs.length; i++) l += Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  return l;
}

/**
 * Rotte dei veicoli: una per ramo della rete di classe maestra o carrareccia, con i tratti fini in fila (coordinate del
 * mondo, m). La posizione s sulla rotta si misura sul percorso della rete (punti della Carta: un conto stabile); dentro
 * ogni tratto si passa al tracciato fine in proporzione (k = m di rete per m di tracciato).
 * @returns {{ rotte: Map<number, object>, lista: object[] }}
 */
export function reteCarri(carta, tratti = trattiStrade(carta)) {
  const C = carta.cella, perRamo = new Map();
  for (const t of tratti) {
    if (t.classe !== 'maestra' && t.classe !== 'carrareccia') continue;
    if (!perRamo.has(t.ramo)) perRamo.set(t.ramo, []);
    perRamo.get(t.ramo).push(t);
  }
  const nodi = carta.strade?.nodi ?? [];
  const nodoIn = (x, z) => nodi.find((n) => Math.hypot(n.x * C - x, n.y * C - z) < 3) ?? null;
  const rotte = new Map(), lista = [];
  // Un tratto tolto perché sull'acqua (js/mondo/strade.js, togliSullAcqua: tracciato fine vuoto) spezza il ramo in due
  // rotte: il carro non salta da una riva all'altra.
  const gruppi = [];
  for (const [ramo, ts] of perRamo) {
    let g = [], k = 0;
    for (const t of ts) {
      if (t.fine && t.fine.x.length < 2) { if (g.length) gruppi.push([ramo + 1e6 * k, g]); g = []; k++; continue; }
      g.push(t);
    }
    if (g.length) gruppi.push([ramo + 1e6 * k, g]);
  }
  for (const [ramo, ts] of gruppi) {
    const pezzi = [];
    for (const t of ts) {
      const lc = lunghezza(t.px, t.pz);
      if (!(lc > 1)) continue;
      let x, z, h;
      if (t.fine) {
        x = Array.from(t.fine.x); z = Array.from(t.fine.z); h = Array.from(t.fine.h);
        // Il tracciato fine va dall'inizio alla fine del tratto della rete: se è al contrario, si gira.
        const n = x.length - 1;
        const dritto = Math.hypot(x[0] - t.px[0], z[0] - t.pz[0]) + Math.hypot(x[n] - t.px[t.px.length - 1], z[n] - t.pz[t.pz.length - 1]);
        const rovescio = Math.hypot(x[n] - t.px[0], z[n] - t.pz[0]) + Math.hypot(x[0] - t.px[t.px.length - 1], z[0] - t.pz[t.pz.length - 1]);
        if (rovescio < dritto) { x.reverse(); z.reverse(); h.reverse(); }
      } else {
        x = Array.from(t.px); z = Array.from(t.pz); h = x.map(() => NaN);
      }
      const cum = new Float64Array(x.length);
      for (let i = 1; i < x.length; i++) cum[i] = cum[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
      const lf = cum[x.length - 1];
      if (!(lf > 1)) continue;
      pezzi.push({ lc, lf, k: lc / lf, x: Float64Array.from(x), z: Float64Array.from(z), h: Float64Array.from(h), cum });
    }
    if (!pezzi.length) continue;
    const inizio = new Float64Array(pezzi.length + 1);
    pezzi.forEach((p, i) => { inizio[i + 1] = inizio[i] + p.lc; });
    const p0 = pezzi[0], p1 = pezzi[pezzi.length - 1];
    const capi = [{ x: p0.x[0], z: p0.z[0] }, { x: p1.x[p1.x.length - 1], z: p1.z[p1.z.length - 1] }];
    const meta = capi.map((c) => { const n = nodoIn(c.x, c.z); return n && (n.tipo === 'rocca' || n.tipo === 'villaggio') ? n.tipo : null; });
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of pezzi) for (let i = 0; i < p.x.length; i++) {
      x0 = Math.min(x0, p.x[i]); x1 = Math.max(x1, p.x[i]); z0 = Math.min(z0, p.z[i]); z1 = Math.max(z1, p.z[i]);
    }
    const rotta = { id: ramo, classe: ts[0].classe, pezzi, inizio, L: inizio[pezzi.length], capi, meta,
      borgo: meta.includes('rocca'), riquadro: [x0, z0, x1, z1], vicini: [[], []] };
    rotte.set(ramo, rotta);
    lista.push(rotta);
  }
  // Vicino a un villaggio: un capo nel villaggio o un punto del tracciato entro il raggio (griglia di 1 km dei villaggi)
  const RV = CARRI.vicinoVillaggio.raggio, griglia = new Map();
  for (const n of nodi) {
    if (n.tipo !== 'villaggio') continue;
    const x = n.x * C, z = n.y * C, k = `${Math.floor(x / 1000)},${Math.floor(z / 1000)}`;
    if (!griglia.has(k)) griglia.set(k, []);
    griglia.get(k).push({ x, z });
  }
  const villaggioVicino = (x, z) => {
    const gx = Math.floor(x / 1000), gz = Math.floor(z / 1000);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const v of griglia.get(`${gx + i},${gz + j}`) ?? []) if (Math.hypot(v.x - x, v.z - z) < RV) return true;
    }
    return false;
  };
  for (const r of lista) {
    r.villaggio = r.meta.includes('villaggio');
    for (const p of r.pezzi) {
      if (r.villaggio) break;
      for (let i = 0; i < p.x.length; i += 4) if (villaggioVicino(p.x[i], p.z[i])) { r.villaggio = true; break; }
    }
  }
  // Incroci: per ogni capo, i capi delle altre rotte che toccano lo stesso punto (per proseguire oltre l'incrocio).
  for (const a of lista) {
    for (let e = 0; e < 2; e++) {
      for (const b of lista) {
        if (b === a) continue;
        for (let f = 0; f < 2; f++) {
          if (Math.hypot(a.capi[e].x - b.capi[f].x, a.capi[e].z - b.capi[f].z) < 25) a.vicini[e].push({ rotta: b, capo: f });
        }
      }
    }
  }
  // Innesti a T [strade convergenti, js/mondo/strade.js `fondiConvergenti`]: una strada che si fonde con un'altra finisce
  // sul suo fianco, non su un capo. Senza questo il carro arrivava all'innesto e spariva in mezzo alla strada: si
  // prosegue invece sulla rotta toccata, dal punto più vicino, in una delle due direzioni.
  for (const a of lista) {
    for (let e = 0; e < 2; e++) {
      if (a.vicini[e].length || a.meta[e]) continue;
      const cx = a.capi[e].x, cz = a.capi[e].z;
      let migliore = null;
      for (const b of lista) {
        if (b === a) continue;
        const [x0, z0, x1, z1] = b.riquadro;
        if (cx < x0 - 25 || cx > x1 + 25 || cz < z0 - 25 || cz > z1 + 25) continue;
        b.pezzi.forEach((p, i) => {
          for (let j = 0; j < p.x.length; j++) {
            const d = Math.hypot(p.x[j] - cx, p.z[j] - cz);
            if (d < 25 && (!migliore || d < migliore.d)) migliore = { d, rotta: b, s: b.inizio[i] + p.cum[j] * p.k };
          }
        });
      }
      if (migliore) a.vicini[e].push({ rotta: migliore.rotta, fianco: true, s: migliore.s });
    }
  }
  return { rotte, lista, villaggioVicino };
}

/**
 * Punto della rotta a distanza s (m di rete dall'inizio): x, z, h (quota della strada), tangente unitaria (tx, tz)
 * verso la fine della rotta e k (m di rete per m di tracciato in quel tratto).
 */
export function puntoRotta(r, s, out = { x: 0, z: 0, h: 0, tx: 0, tz: 1, k: 1 }) {
  s = clamp(s, 0, r.L);
  let i = 0, j = r.pezzi.length - 1;
  while (i < j) { const m = (i + j + 1) >> 1; if (r.inizio[m] <= s) i = m; else j = m - 1; }
  const p = r.pezzi[i];
  const sf = ((s - r.inizio[i]) / p.lc) * p.lf;
  let a = 0, b = p.cum.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (p.cum[m] <= sf) a = m; else b = m; }
  const d = p.cum[b] - p.cum[a], t = d > 1e-9 ? clamp((sf - p.cum[a]) / d, 0, 1) : 0;
  out.x = p.x[a] + (p.x[b] - p.x[a]) * t;
  out.z = p.z[a] + (p.z[b] - p.z[a]) * t;
  out.h = p.h[a] + (p.h[b] - p.h[a]) * t;
  const dx = p.x[b] - p.x[a], dz = p.z[b] - p.z[a], l = Math.hypot(dx, dz) || 1;
  out.tx = dx / l; out.tz = dz / l;
  out.k = p.k;
  return out;
}

/** Tabella dei tipi per una rotta: le maestre che toccano un borgo hanno anche i carri a buoi. */
const tabellaTipi = (rotta, flusso = 0) => CARRI.tipi[flusso ? 'villaggio'
  : rotta.classe === 'maestra' && rotta.borgo ? 'maestraBorgo' : rotta.classe];

/** Tipo, velocità e colori di una partenza dell'orario (dal seme): sempre gli stessi per lo stesso id. */
function datiPartenza(seme, rotta, verso, n, flusso = 0) {
  const r = (i) => tiro(seme, rotta.id * 2 + verso, n, 101 + i + 50 * flusso);
  let tipo = null, acc = 0;
  const u = r(1);
  const tabella = tabellaTipi(rotta, flusso);
  for (const [t, p] of tabella) { acc += p; if (u < acc) { tipo = t; break; } }
  tipo ??= tabella.at(-1)[0];
  const T = TIPI[tipo];
  return { tipo, vel: T.vel * (0.9 + 0.2 * r(2)), presenza: r(3), esiste: r(0) < CARRI.esiste, seme: Math.floor(r(4) * 1e9) };
}

/**
 * Veicoli dell'orario su una rotta all'istante t (s di Scena): [{ id, rotta, verso, s, ...datiPartenza }].
 * verso +1 parte dall'inizio della rotta, −1 dalla fine; s in m di rete dall'inizio. `ritardi`: id → s di ritardo.
 */
export function orarioRotta(seme, rotta, t, ritardi = null, out = [], flusso = 0) {
  // Flusso 1: i carri dei villaggi, un orario in più sulle rotte che li toccano (si accettano solo vicino a un villaggio)
  const H = flusso ? CARRI.vicinoVillaggio.intervallo : CARRI.intervallo[rotta.classe] * (rotta.borgo ? CARRI.vicinoBorgo : 1);
  const vMin = Math.min(...tabellaTipi(rotta, flusso).map(([tp]) => TIPI[tp].vel)) * 0.9;
  for (const [verso, v] of [[1, 0], [-1, 1]]) {
    const fase = tiro(seme, rotta.id, v, 7 + 50 * flusso) * H;
    const n0 = Math.floor((t - rotta.L / vMin - fase) / H), n1 = Math.floor((t - fase) / H);
    for (let n = Math.max(n0, -1e9); n <= n1; n++) {
      const d = datiPartenza(seme, rotta, v, n, flusso);
      if (!d.esiste) continue;
      const id = `${rotta.id}:${v}:${n}${flusso ? ':v' : ''}`;
      const ritardo = ritardi?.get(id) ?? 0;
      const tPartenza = fase + n * H;
      const percorso = (t - tPartenza - ritardo) * d.vel;
      if (percorso < 0 || percorso > rotta.L) continue;
      out.push({ id, rotta, verso, s: verso > 0 ? percorso : rotta.L - percorso, tPartenza, partito: t - tPartenza - ritardo, ...d });
    }
  }
  return out;
}

/**
 * Luoghi che addensano i viandanti: rocche, borghi e città (raggio 2,5 km), villaggi (1 km). m del mondo.
 * @returns {{ x:number, z:number, r:number, f:number, tipo:'borgo'|'villaggio' }[]}
 */
export function centriViandanti(carta) {
  const V = VIANDANTI, out = [];
  for (const l of carta.luoghi ?? []) out.push({ x: l.x, z: l.z, r: V.borgo.raggio, f: l.classe === 'citta' ? V.borgo.citta : V.borgo.fattore, tipo: 'borgo', id: l.id });
  for (const s of carta.siti ?? []) {
    if (s.tipo === 'villaggio') out.push({ x: s.x, z: s.z, r: V.villaggio.raggio, f: V.villaggio.fattore, tipo: 'villaggio' });
  }
  return out;
}

/** Viandanti per km di strada nel punto (m del mondo), di giorno, e il luogo che conta di più lì. */
export function densitaViandanti(centri, classe, x, z) {
  let f = 1, dove = 'campagna';
  for (const c of centri) {
    if (Math.abs(c.x - x) > c.r || Math.abs(c.z - z) > c.r) continue;
    if (Math.hypot(c.x - x, c.z - z) > c.r) continue;
    if (c.f > f) { f = c.f; dove = c.tipo; }
  }
  return { per: VIANDANTI.densita[classe] * f, dove };
}

/** Fattore della velocità per la pendenza g lungo la marcia (+ salita): più lenti in salita, prudenti nelle discese ripide. */
export function fattorePendenza(g) {
  if (g >= 0) return Math.max(0.45, 1 / (1 + 6 * g));
  const d = -g;
  return d <= 0.06 ? 1 : Math.max(0.6, 1 - 2.5 * (d - 0.06));
}

// ─── Modelli: geometrie condivise, colori nei vertici ────────────────────────────────────────────────────────────

/** Unisce pezzi { geo, colore } in una geometria non indicizzata con colore nei vertici; le facce in basso più scure. */
function unisciColori(pezzi) {
  const gs = pezzi.map(({ geo, colore, ombra = true }) => ({ g: geo.index ? geo.toNonIndexed() : geo, c: new THREE.Color(colore), ombra }));
  for (const { g } of gs) if (!g.attributes.normal) g.computeVertexNormals();
  const n = gs.reduce((s, x) => s + x.g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const { g, c, ombra } of gs) {
    const k = g.attributes.position.count, na = g.attributes.normal;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(na.array, o * 3);
    for (let i = 0; i < k; i++) {
      const f = ombra ? 0.72 + 0.28 * (0.5 + 0.5 * na.getY(i)) : 1;
      col[(o + i) * 3] = c.r * f; col[(o + i) * 3 + 1] = c.g * f; col[(o + i) * 3 + 2] = c.b * f;
    }
    o += k;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

// Punta del timone (m davanti all'asse anteriore): lì il bilancino a cui si attaccano le tirelle dell'ultimo cavallo.
const TIMONE = { carrozza: 1.4, carro: 1.0 };
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const LEGNO = '#6b5236', LEGNO_SCURO = '#4a3826', FERRO = '#3e3a36', TELA = '#b8a682', CUOIO = '#3a2a1c';

/** Ruota di raggio 1 nel piano YZ (asse X): cerchione cerchiato di ferro, sei raggi, mozzo. ~135 triangoli. */
function geometriaRuota() {
  const p = [];
  p.push({ geo: new THREE.TorusGeometry(0.92, 0.075, 3, 11).rotateY(Math.PI / 2), colore: FERRO });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.CylinderGeometry(0.035, 0.045, 0.8, 4, 1, true).translate(0, 0.48, 0).rotateX((i / 6) * Math.PI * 2);
    p.push({ geo: g, colore: LEGNO });
  }
  p.push({ geo: new THREE.CylinderGeometry(0.13, 0.13, 0.24, 5).rotateZ(Math.PI / 2), colore: LEGNO_SCURO });
  return unisciColori(p);
}

/** Corda o tirella: scatola unitaria lungo +Z da 0 a 1 (la matrice dell'istanza le dà lunghezza e spessore). */
function geometriaCorda() {
  return unisciColori([{ geo: new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), colore: CUOIO, ombra: false }]);
}

/**
 * Carrozza (chariot branlant): origine a terra a metà tra gli assi, avanti +Z. Cassone lungo e basso con le sponde
 * dipinte, copertura a botte di tela a bande colorate (rosso, ocra, azzurro), timone corto per le tirelle. ~230 triangoli.
 */
function geometriaCarrozza() {
  const T = TIPI.carrozza, y0 = T.ruota + 0.22, L = 4.6;
  const p = [
    { geo: box(0.12, 0.18, 4.9, 0.7, y0 - 0.02, 0), colore: LEGNO_SCURO },
    { geo: box(0.12, 0.18, 4.9, -0.7, y0 - 0.02, 0), colore: LEGNO_SCURO },
    { geo: box(1.5, 0.08, L, 0, y0 + 0.08, 0), colore: LEGNO },
    { geo: box(0.07, 0.46, L, 0.76, y0 + 0.34, 0), colore: '#7a3b22' },
    { geo: box(0.07, 0.46, L, -0.76, y0 + 0.34, 0), colore: '#7a3b22' },
    { geo: box(0.1, 0.06, L + 0.04, 0.77, y0 + 0.6, 0), colore: '#b08a3a', ombra: false },   // filetto d'ocra sulle sponde
    { geo: box(0.1, 0.06, L + 0.04, -0.77, y0 + 0.6, 0), colore: '#b08a3a', ombra: false },
    { geo: box(1.6, 0.46, 0.07, 0, y0 + 0.34, L / 2), colore: '#7a3b22' },
    { geo: box(1.6, 0.46, 0.07, 0, y0 + 0.34, -L / 2), colore: '#7a3b22' },
    { geo: box(0.1, 0.1, 1.0, 0, T.ruota - 0.05, T.interasse / 2 + 0.9), colore: LEGNO_SCURO },   // timone
    { geo: box(0.8, 0.07, 0.07, 0, T.ruota - 0.05, T.interasse / 2 + TIMONE.carrozza), colore: LEGNO_SCURO },   // bilancino
  ];
  // Copertura a botte: cinque bande di tela dipinta, aperte sotto; testate a mezzo disco (dietro scura: l'apertura).
  const R = 0.82, yC = y0 + 0.58, bande = ['#8c2a20', '#c9a24a', '#2e4a7a', '#c9a24a', '#8c2a20'], lb = (L - 0.1) / bande.length;
  bande.forEach((c, i) => {
    const g = new THREE.CylinderGeometry(R, R, lb, 10, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
    p.push({ geo: g.translate(0, yC, -(L - 0.1) / 2 + lb * (i + 0.5)), colore: c, ombra: false });
  });
  p.push({ geo: new THREE.CircleGeometry(R, 10, 0, Math.PI).translate(0, yC, (L - 0.1) / 2), colore: '#b8a060', ombra: false });
  p.push({ geo: new THREE.CircleGeometry(R, 10, 0, Math.PI).rotateY(Math.PI).translate(0, yC, -(L - 0.1) / 2), colore: '#2a2018', ombra: false });
  return unisciColori(p);
}

/** Carro da trasporto: pianale con sponde basse a stecche, sacchi, due botti e una balla sotto un telo. ~300 triangoli. */
function geometriaCarro() {
  const T = TIPI.carro, y0 = T.ruota + 0.2, L = 3.3;
  const p = [
    { geo: box(0.1, 0.14, 3.5, 0.6, y0 - 0.04, 0), colore: LEGNO_SCURO },
    { geo: box(0.1, 0.14, 3.5, -0.6, y0 - 0.04, 0), colore: LEGNO_SCURO },
    { geo: box(1.34, 0.07, L, 0, y0 + 0.06, 0), colore: LEGNO },
    { geo: box(0.1, 0.1, 1.0, 0, T.ruota - 0.08, T.interasse / 2 + 0.5), colore: LEGNO_SCURO },   // timone
    { geo: box(0.8, 0.07, 0.07, 0, T.ruota - 0.08, T.interasse / 2 + TIMONE.carro), colore: LEGNO_SCURO },   // bilancino
  ];
  for (const sx of [-1, 1]) {
    for (const y of [0.2, 0.4]) p.push({ geo: box(0.05, 0.08, L, 0.65 * sx, y0 + y, 0), colore: LEGNO });
    for (const z of [-1.5, -0.5, 0.5, 1.5]) p.push({ geo: box(0.06, 0.44, 0.06, 0.65 * sx, y0 + 0.28, z), colore: LEGNO_SCURO });
  }
  for (const z of [-L / 2, L / 2]) p.push({ geo: box(1.34, 0.36, 0.05, 0, y0 + 0.26, z), colore: LEGNO });
  const sacco = (x, z, r) => new THREE.SphereGeometry(1, 6, 4).scale(0.3, 0.2, 0.42).rotateY(r).translate(x, y0 + 0.28, z);
  p.push({ geo: sacco(-0.3, -1.1, 0.2), colore: '#a89068' }, { geo: sacco(0.28, -1.0, -0.15), colore: '#9a8460' },
    { geo: sacco(0.0, -0.45, 1.4), colore: '#b09a70' });
  for (const [x, z] of [[-0.3, 0.45], [0.3, 0.55]]) {
    p.push({ geo: new THREE.CylinderGeometry(0.24, 0.24, 0.6, 7).translate(x, y0 + 0.4, z), colore: '#6a4a2c' });
    p.push({ geo: new THREE.CylinderGeometry(0.255, 0.255, 0.05, 7, 1, true).translate(x, y0 + 0.4, z), colore: FERRO, ombra: false });
  }
  p.push({ geo: box(1.1, 0.5, 0.75, 0, y0 + 0.33, 1.2), colore: TELA });
  return unisciColori(p);
}

/** Carretto a due ruote: origine a terra sotto l'asse, avanti +Z; cassetta, stanghe fino al mulo, fascina e un sacco. */
function geometriaCarretto() {
  const T = TIPI.carretto, y0 = T.ruota + 0.12, ys = y0 + 0.08;
  const p = [
    { geo: box(1.1, 0.06, 1.7, 0, y0 + 0.04, 0.1), colore: LEGNO },
    { geo: box(0.08, 0.05, 1.4, 0, T.ruota, -0.4), colore: LEGNO_SCURO },                        // sotto l'asse
    { geo: box(0.12, 0.12, 1.5, 0, T.ruota - 0.02, 0).rotateY(Math.PI / 2), colore: LEGNO_SCURO },   // asse
  ];
  for (const sx of [-1, 1]) {
    p.push({ geo: box(0.05, 0.3, 1.7, 0.55 * sx, y0 + 0.2, 0.1), colore: LEGNO });
    // Stanghe: dal fondo della cassetta fino ai fianchi del mulo (lo stacco del tipo, 2,45 m davanti all'asse)
    p.push({ geo: box(0.07, 0.07, 3.3, 0.38 * sx, ys, 0.95), colore: LEGNO_SCURO });
  }
  p.push({ geo: box(1.1, 0.3, 0.05, 0, y0 + 0.2, -0.75), colore: LEGNO }, { geo: box(1.1, 0.3, 0.05, 0, y0 + 0.2, 0.95), colore: LEGNO });
  p.push({ geo: box(0.06, 0.55, 0.06, 0, (y0 + 0.08) / 2, -0.7).rotateX(0.15), colore: LEGNO_SCURO });   // puntello
  // Fascina di legna e un sacco
  for (let i = 0; i < 5; i++) {
    p.push({ geo: new THREE.CylinderGeometry(0.07, 0.07, 1.5, 5).rotateX(Math.PI / 2).translate(-0.3 + i * 0.15, y0 + 0.17 + (i % 2) * 0.1, 0.0), colore: '#7a6040' });
  }
  p.push({ geo: new THREE.SphereGeometry(1, 6, 4).scale(0.28, 0.2, 0.36).translate(0.18, y0 + 0.42, 0.55), colore: '#a89068' });
  return unisciColori(p);
}

// ─── Animali da tiro: cavallo e mulo dalle forme del cavallo (cavallo3d.js), istanziati, gambe nel vertex shader ──

// Pesi del colore: (mantello, crini, stoffa, fisso: 1 zoccolo · 2 cuoio · 3 ferro)
const A_MANTELLO = [1, 0, 0, 0], A_CRINI = [0, 1, 0, 0], A_STOFFA = [0, 0, 1, 0];
const A_ZOCCOLO = [0, 0, 0, 1], A_CUOIO = [0, 0, 0, 2], A_FERRO = [0, 0, 0, 3];
// Parti che si chiudono in un punto per chi non le porta: 1 collare (tiro), 2 sella e gualdrappa, 3 orecchie da cavallo,
// 4 orecchie da mulo (lo stesso modo dell'elmo delle guardie in persone3d.js: zero chiamate di disegno in più).
const P_SEMPRE = 0, P_COLLARE = 1, P_SELLA = 2, P_ORECCHIE = 3, P_ORECCHIE_MULO = 4;

/**
 * Geometria comune di cavalli e muli (22/12/2026, richiesta dell'utente: «troppo semplici, la testa come un cilindro»): il
 * corpo è quello del cavallo del cavaliere (cavallo3d.js, geometriaCavalloSemplice) a dettaglio più basso, una superficie
 * continua: testa vera, collo arcuato, gambe con ginocchio, garretto e nodello, colore delle gambe che sfuma. ~1.700
 * triangoli. I pesi delle ossa diventano aSnodo: la parte decimale della gamba (o del collo) dice quanto il vertice segue
 * l'oscillazione (raccordi col corpo senza fessure), aSnodo.y quanto si piega al ginocchio. Poi orecchie da mulo e collare.
 */
function geometriaAnimale() {
  const corpo = geometriaCavalloSemplice(0.45);
  const n = corpo.attributes.position.count, col = corpo.attributes.color, si = corpo.attributes.skinIndex, sw = corpo.attributes.skinWeight;
  const sn = new Float32Array(n * 4), ti = new Float32Array(n * 4), pa = new Float32Array(n);
  const tag = new Uint8Array(n);                     // 1 zoccolo · 2 cuoio · 3 ferro · 8 sella · 16 orecchie
  const segna = (nome, bit) => { for (const [o, k] of corpo.userData.parti[nome] ?? []) for (let i = o; i < o + k; i++) tag[i] |= bit; };
  segna('cuoio', 2); segna('ferro', 4); segna('zoccolo', 1); segna('sella', 8); segna('orecchie', 16);
  const G = [F.ANTERIORE, F.ANTERIORE, F.POSTERIORE, F.POSTERIORE];
  for (let v = 0; v < n; v++) {
    const w = {};
    for (let j = 0; j < 4; j++) { const b = si.getComponent(v, j), x = sw.getComponent(v, j); if (x > 0) w[b] = (w[b] ?? 0) + x; }
    let fatto = false;
    for (let i = 0; i < 4 && !fatto; i++) {
      const wa = w[4 + 2 * i] ?? 0, wb = w[5 + 2 * i] ?? 0, w1 = wa + wb;
      if (w1 > 0.01) { sn.set([i + 1 - 0.45 * (1 - Math.min(1, w1)), wb / w1, G[i].y, G[i].y - G[i].L1], v * 4); fatto = true; }
    }
    const wn = (w[1] ?? 0) + (w[2] ?? 0);
    if (!fatto && wn > 0.01) sn.set([5 - 0.45 * (1 - Math.min(1, wn)), 0, 0, 0], v * 4);
    const t = tag[v];
    if (t & 1) ti.set(A_ZOCCOLO, v * 4); else if (t & 4) ti.set(A_FERRO, v * 4); else if (t & 2) ti.set(A_CUOIO, v * 4);
    else ti.set([col.getX(v), col.getY(v), col.getZ(v), 0], v * 4);
    pa[v] = t & 8 ? P_SELLA : t & 16 ? P_ORECCHIE : P_SEMPRE;
  }
  const pezzi = [{ pos: corpo.attributes.position.array, nor: corpo.attributes.normal.array, idx: corpo.index.array, sn, ti, pa }];
  const metti = (geo, snodo, tinta, parte = P_SEMPRE) => {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const k = geo.attributes.position.count, na = geo.attributes.normal;
    const s4 = new Float32Array(k * 4), t4 = new Float32Array(k * 4), p1 = new Float32Array(k).fill(parte);
    for (let i = 0; i < k; i++) {
      s4.set(snodo, i * 4);
      const f = tinta[3] > 0 ? 1 : 0.66 + 0.34 * (0.5 + 0.5 * na.getY(i));
      t4.set([tinta[0] * f, tinta[1] * f, tinta[2] * f, tinta[3]], i * 4);
    }
    pezzi.push({ pos: geo.attributes.position.array, nor: na.array, idx: geo.index ? geo.index.array : Array.from({ length: k }, (_, i) => i), sn: s4, ti: t4, pa: p1 });
  };
  const COLLO = [5, 0, 0, 0], FERMO = [0, 0, 0, 0];
  const { PERNO_TESTA } = F;
  for (const sx of [-1, 1]) {                         // orecchie lunghe da mulo
    const o = new THREE.ConeGeometry(0.042, 0.24, 3, 1);
    o.scale(1, 1, 0.55).translate(0, 0.12, 0).rotateX(0.2).rotateZ(-0.3 * sx);
    metti(o.translate(PERNO_TESTA.x + 0.045 * sx, PERNO_TESTA.y + 0.03, PERNO_TESTA.z + 0.03), COLLO, A_MANTELLO, P_ORECCHIE_MULO);
  }
  // Collare imbottito (il collare rigido da tiro del Trecento) alla base del collo, con le tirelle ai lati
  const collare = new THREE.TorusGeometry(0.17, 0.05, 3, 8);
  collare.scale(0.95, 1.25, 1).rotateX(-0.75).translate(0, 1.36, 0.6);
  metti(collare, FERMO, A_CUOIO, P_COLLARE);
  metti(box(0.5, 0.05, 0.08, 0, 1.36, 0.08), FERMO, A_CUOIO, P_COLLARE);         // sellino del tiro sulla schiena
  // unione indicizzata
  const nv = pezzi.reduce((t, q) => t + q.pos.length / 3, 0);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), s4 = new Float32Array(nv * 4), t4 = new Float32Array(nv * 4), p1 = new Float32Array(nv);
  const idx = [];
  let o = 0;
  for (const q of pezzi) {
    const k = q.pos.length / 3;
    pos.set(q.pos, o * 3); nor.set(q.nor, o * 3); s4.set(q.sn, o * 4); t4.set(q.ti, o * 4); p1.set(q.pa, o);
    for (const i of q.idx) idx.push(i + o);
    o += k;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('aSnodo', new THREE.BufferAttribute(s4, 4));
  geo.setAttribute('aTinta', new THREE.BufferAttribute(t4, 4));
  geo.setAttribute('aParte', new THREE.BufferAttribute(p1, 1));
  geo.setIndex(new THREE.Uint16BufferAttribute(idx, 1));
  corpo.dispose();
  return geo;
}

/** Unione dei pezzi di un animale: non indicizzata, con aSnodo, aTinta e aParte; le facce in basso un poco più scure. */
function unisciAnimale(pezzi) {
  const parti = pezzi.map((p) => ({ ...p, geo: p.geo.index ? p.geo.toNonIndexed() : p.geo }));
  let n = 0;
  for (const p of parti) { if (!p.geo.attributes.normal) p.geo.computeVertexNormals(); n += p.geo.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), sn = new Float32Array(n * 4), ti = new Float32Array(n * 4), pa = new Float32Array(n);
  let i = 0;
  for (const p of parti) {
    const c = p.geo.attributes.position.count, na = p.geo.attributes.normal;
    pos.set(p.geo.attributes.position.array, i * 3);
    nor.set(na.array, i * 3);
    for (let k = 0; k < c; k++) {
      sn.set(p.snodo, (i + k) * 4);
      const f = p.tinta[3] > 0 ? 1 : 0.66 + 0.34 * (0.5 + 0.5 * na.getY(k));
      ti.set([p.tinta[0] * f, p.tinta[1] * f, p.tinta[2] * f, p.tinta[3]], (i + k) * 4);
      pa[i + k] = p.parte;
    }
    i += c;
    p.geo.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('aSnodo', new THREE.BufferAttribute(sn, 4));
  geo.setAttribute('aTinta', new THREE.BufferAttribute(ti, 4));
  geo.setAttribute('aParte', new THREE.BufferAttribute(pa, 1));
  return geo;
}

// ─── Bue (seconda PR dei veicoli): animale nuovo con le forme proprie, stessi attributi e stesso shader del cavallo ──

// Misure (m) di un bue da lavoro: ~1,45 m al garrese, tronco lungo e profondo, gambe corte e grosse, collo corto con la
// giogaia, testa portata bassa, corna a lira. Stesse convenzioni del cavallo: origine a terra sotto il centro, avanti +Z.
const BUE = {
  ant: { x: 0.17, y: 0.86, z: 0.55, L1: 0.38, L2: 0.48 },     // gomito → ginocchio → suolo
  post: { x: 0.17, y: 0.92, z: -0.68, L1: 0.42, L2: 0.5 },    // grassella → garretto → suolo
  collo: { y: 1.12, z: 0.55 },                                // perno del collo (annuisce camminando)
  testa: new THREE.Vector3(0, 1.14, 1.04),                    // nuca
  dirTesta: new THREE.Vector3(0, -Math.sin(1.1), Math.cos(1.1)),
  giogo: { y: 1.37, z: 0.8 },                                 // dove il giogo poggia sul collo
};
const TRONCO_BUE = [
  [-1.0, 1.08, 0.05, 0.05, 0.05], [-0.94, 1.12, 0.22, 0.2, 0.32], [-0.75, 1.15, 0.31, 0.25, 0.44],
  [-0.4, 1.12, 0.33, 0.25, 0.5], [0.0, 1.1, 0.34, 0.27, 0.52], [0.35, 1.13, 0.32, 0.32, 0.5],
  [0.6, 1.12, 0.27, 0.3, 0.46], [0.8, 1.02, 0.18, 0.18, 0.32], [0.86, 0.98, 0.05, 0.05, 0.05],
];
// Collo con la giogaia: la semialtezza in basso (hi) grande è la pelle che pende sotto la gola
const COLLO_BUE = [[0.55, 1.15, 0.22, 0.22, 0.36], [0.78, 1.12, 0.18, 0.18, 0.34], [0.95, 1.1, 0.14, 0.15, 0.22], [1.05, 1.1, 0.11, 0.12, 0.13]];
const TESTA_BUE = [[-0.04, 0.06, 0.06, 0.06], [0.04, 0.12, 0.11, 0.12], [0.2, 0.11, 0.09, 0.11], [0.36, 0.095, 0.075, 0.085],
  [0.46, 0.09, 0.07, 0.075], [0.5, 0.05, 0.04, 0.04]];
const GAMBA_BUE = {
  altaAnt: [[0.12, 0, 0.1, 0.11, 0.11], [0, 0, 0.095, 0.1, 0.1], [-0.2, 0, 0.07, 0.07, 0.07], [-0.38, 0, 0.06, 0.06, 0.06]],
  altaPost: [[0.16, 0, 0.12, 0.13, 0.15], [0, 0, 0.11, 0.11, 0.13], [-0.22, 0, 0.075, 0.07, 0.08], [-0.42, 0, 0.06, 0.055, 0.06]],
  bassa: [[0.03, 0, 0.06, 0.06, 0.06], [0, 0, 0.062, 0.06, 0.06], [-0.25, 0, 0.045, 0.045, 0.05], [-0.36, 0.01, 0.05, 0.05, 0.05],
    [-0.41, 0.02, 0.046, 0.046, 0.046]],
};
const A_CORNO = [0, 0, 0, 4];

/** Geometria del bue, ~640 triangoli; attributi come geometriaAnimale (aParte sempre 0: niente finimenti da chiudere). */
function geometriaBue() {
  const pezzi = [];
  const metti = (geo, snodo, tinta) => pezzi.push({ geo, snodo, tinta, parte: P_SEMPRE });
  const FERMO = [0, 0, 0, 0], COLLO = [5, 0, 0, 0];
  const puntoTesta = (t) => BUE.testa.clone().addScaledVector(BUE.dirTesta, t);
  metti(F.tubo(F.chiaviZY(TRONCO_BUE), { n: 9, seg: 8 }).geo, FERMO, A_MANTELLO);
  metti(F.tubo(F.chiaviZY(COLLO_BUE), { n: 4, seg: 7, tappi: false }).geo, COLLO, A_MANTELLO);
  const testa = TESTA_BUE.map(([t, w, hs, hi]) => { const c = puntoTesta(t); return { x: 0, y: c.y, z: c.z, w, hs, hi }; });
  metti(F.tubo(testa, { n: 5, seg: 6 }).geo, COLLO, A_MANTELLO);
  // Muso scuro: l'ultimo tratto della testa, appena più largo
  metti(F.tubo(testa.slice(-3), { n: 3, seg: 6, gonfia: 0.005 }).geo, COLLO, A_CRINI);
  for (const sx of [-1, 1]) {
    // Corna a lira: in fuori, in su e un poco in avanti
    const c = new THREE.ConeGeometry(0.038, 0.3, 5, 1).translate(0, 0.15, 0).rotateZ(-0.85 * sx).rotateX(0.35);
    metti(c.translate(0.09 * sx, BUE.testa.y + 0.05, BUE.testa.z - 0.02), COLLO, A_CORNO);
    // Orecchie di traverso, sotto le corna
    const o = new THREE.ConeGeometry(0.045, 0.15, 4, 1).translate(0, 0.075, 0).rotateZ(-1.55 * sx);
    metti(o.translate(0.1 * sx, BUE.testa.y - 0.04, BUE.testa.z - 0.05), COLLO, A_MANTELLO);
  }
  // Coda sottile del colore del mantello, con il fiocco scuro
  metti(F.tubo(F.chiaviZY([[-0.98, 1.14, 0.035, 0.035, 0.035], [-1.04, 1.02, 0.025, 0.025, 0.025], [-1.06, 0.62, 0.02, 0.02, 0.02]]),
    { n: 3, seg: 4 }).geo, FERMO, A_MANTELLO);
  metti(F.tubo(F.chiaviZY([[-1.06, 0.64, 0.02, 0.02, 0.02], [-1.06, 0.52, 0.05, 0.05, 0.05], [-1.06, 0.42, 0.012, 0.012, 0.012]]),
    { n: 3, seg: 4 }).geo, FERMO, A_CRINI);
  [[BUE.ant, false], [BUE.post, true]].forEach(([G, post], gi) => {
    for (const lato of [1, -1]) {
      const codice = gi * 2 + (lato > 0 ? 1 : 2);
      const yG = G.y - G.L1;
      metti(F.tubo(F.chiaviGamba(post ? GAMBA_BUE.altaPost : GAMBA_BUE.altaAnt, G, lato), { n: 3, seg: 5, tappi: false }).geo,
        [codice, 0, G.y, yG], A_MANTELLO);
      metti(F.tubo(F.chiaviGamba(GAMBA_BUE.bassa, { ...G, y: yG }, lato), { n: 4, seg: 5, tappi: false }).geo,
        [codice, 1, G.y, yG], A_MANTELLO);
      const u = F.tornio([[0.05, -0.4], [0.062, -G.L2 + 0.005], [0, -G.L2]], { seg: 5 }).translate(G.x * lato, yG, G.z + 0.02);
      metti(u, [codice, 1, G.y, yG], A_CRINI);                // unghioni
    }
  });
  return unisciAnimale(pezzi);
}

/**
 * Plaustro: carro da buoi a due ruote piene, pianale con gli stanti, timone lungo fino al giogo sul collo della coppia,
 * carico di tronchi. Origine a terra sotto l'asse, avanti +Z; la punta del timone è a PLAUSTRO.giogo. ~440 triangoli.
 */
const PLAUSTRO = { giogo: { y: BUE.giogo.y, z: TIPI.buoi.stacco + BUE.giogo.z } };
function geometriaPlaustro() {
  const R = TIPI.buoi.ruota, y0 = R + 0.12, G = PLAUSTRO.giogo;
  const p = [
    { geo: box(1.4, 0.1, 2.8, 0, y0, 0), colore: LEGNO },
    { geo: box(0.12, 0.14, 2.9, 0.45, y0 - 0.11, 0), colore: LEGNO_SCURO },
    { geo: box(0.12, 0.14, 2.9, -0.45, y0 - 0.11, 0), colore: LEGNO_SCURO },
    { geo: box(1.9, 0.14, 0.14, 0, R, 0), colore: LEGNO_SCURO },                               // asse
  ];
  for (const sx of [-1, 1]) {
    for (const z of [-1.2, -0.4, 0.4, 1.2]) p.push({ geo: box(0.07, 0.6, 0.07, 0.7 * sx, y0 + 0.3, z), colore: LEGNO_SCURO });
    p.push({ geo: box(0.05, 0.06, 2.8, 0.7 * sx, y0 + 0.55, 0), colore: LEGNO });
  }
  // Timone: dal fronte del pianale alla punta, sotto il giogo
  const t0 = { y: y0 - 0.05, z: 1.3 }, dy = G.y - 0.08 - t0.y, dz = G.z - t0.z, l = Math.hypot(dy, dz);
  p.push({ geo: new THREE.BoxGeometry(0.12, 0.12, l).rotateX(-Math.atan2(dy, dz)).translate(0, t0.y + dy / 2, t0.z + dz / 2), colore: LEGNO_SCURO });
  // Giogo sulle due nuche, con gli archetti attorno ai colli
  p.push({ geo: box(1.9, 0.13, 0.16, 0, G.y, G.z), colore: LEGNO });
  for (const bx of [-TIPI.buoi.coppia, TIPI.buoi.coppia]) {
    for (const k of [-0.17, 0.17]) p.push({ geo: box(0.04, 0.36, 0.04, bx + k, G.y - 0.2, G.z), colore: LEGNO_SCURO });
  }
  // Tronchi: quattro sotto, tre sopra
  const tronco = (x, y) => new THREE.CylinderGeometry(0.17, 0.17, 3.0, 7).rotateX(Math.PI / 2).translate(x, y, -0.05);
  for (const x of [-0.51, -0.17, 0.17, 0.51]) p.push({ geo: tronco(x, y0 + 0.22), colore: '#6a5038' });
  for (const x of [-0.34, 0, 0.34]) p.push({ geo: tronco(x, y0 + 0.51), colore: '#5e4630' });
  return unisciColori(p);
}

/** Ruota piena di raggio 1 (asse X): disco di tavole con due traverse sulle facce e il mozzo. ~120 triangoli. */
function geometriaRuotaPiena() {
  const p = [
    { geo: new THREE.CylinderGeometry(1, 1, 0.14, 12).rotateZ(Math.PI / 2), colore: LEGNO },
    { geo: new THREE.CylinderGeometry(0.18, 0.18, 0.3, 6).rotateZ(Math.PI / 2), colore: LEGNO_SCURO },
  ];
  for (const sx of [-1, 1]) for (const z of [-0.45, 0.45]) p.push({ geo: box(0.03, 1.6, 0.14, 0.085 * sx, 0, z), colore: LEGNO_SCURO });
  return unisciColori(p);
}

const vec = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

/**
 * Andatura al passo nel vertex shader (sfasamenti di ANDATURE.passo in cavallo3d.js: laterale a quattro tempi): la gamba
 * alta oscilla attorno al gomito o alla grassella, la bassa si piega quando lo zoccolo è in volo; collo e testa annuiscono.
 * Una funzione per specie (INNESTI), creata una volta; customProgramCacheKey del materiale le distingue nella cache dei
 * programmi (stesso testo, costanti diverse): un programma per specie per tutta la partita.
 */
function innestoAnimali({ zA, zP, yC, zC, amp }) {
  return (shader) => { shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec4 aSnodo;    // gamba (0 nessuna · 1–4 · 5 collo e testa), parte bassa, quota del perno, quota del ginocchio
      attribute vec4 aTinta;    // pesi di mantello, crini, stoffa; w: colore fisso (1 zoccolo · 2 cuoio · 3 ferro)
      attribute float aParte;   // 0 sempre · 1 collare · 2 sella · 3 orecchie da cavallo · 4 orecchie da mulo
      attribute vec3 iMantello;
      attribute vec3 iCrini;
      attribute vec3 iStoffa;
      attribute vec4 iMoto;     // fase del passo (cicli), moto 0–1, mulo 0/1 + 2 × andatura (0 passo · 1 trotto · 2 galoppo), finimenti (0 tiro · 1 sella · 2 entrambi)
      void kdRuotaX(inout vec3 p, float y0, float z0, float a) {
        float c = cos(a), s = sin(a), dy = p.y - y0, dz = p.z - z0;
        p.y = y0 + dy * c - dz * s;
        p.z = z0 + dy * s + dz * c;
      }`)
    .replace('#include <color_vertex>', `
      vec3 kdT = aTinta.x * iMantello + aTinta.y * iCrini + aTinta.z * iStoffa;
      if (aTinta.w > 0.5) kdT = aTinta.w < 1.5 ? ${vec('#2b2520')} : aTinta.w < 2.5 ? ${vec('#4e2c14')}
        : aTinta.w < 3.5 ? ${vec('#8e949b')} : ${vec('#c2b494')};   // 4: corno
      vColor = vec4(kdT, 1.0);`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      float kdA1 = 0.0, kdA2 = 0.0, kdZ = 0.0, kdY = aSnodo.z;
      int kdG = int(aSnodo.x + 0.5);
      // quanto il vertice segue la gamba o il collo (la parte decimale: raccordi col corpo, cavallo3d.js)
      float kdPesoS = clamp(1.0 - (float(kdG) - aSnodo.x) / 0.45, 0.0, 1.0);
      float kdMulo = mod(iMoto.z, 2.0), kdAnd = floor(iMoto.z * 0.5 + 0.01);
      if (kdG >= 1 && kdG <= 4) {
        // Passo a quattro tempi; trotto a bipedi diagonali (AS con PD, AD con PS); galoppo: posteriori poi anteriori
        float sf = kdAnd < 0.5 ? (kdG == 1 ? 0.25 : kdG == 2 ? 0.75 : kdG == 3 ? 0.0 : 0.5)
          : kdAnd < 1.5 ? ((kdG == 1 || kdG == 4) ? 0.0 : 0.5)
          : (kdG == 3 ? 0.0 : kdG == 4 ? 0.12 : kdG == 1 ? 0.42 : 0.54);
        float p = fract(iMoto.x + sf), amp = ${amp.toFixed(3)} * iMoto.y * (1.0 + 0.3 * kdAnd);
        float APP = kdAnd < 0.5 ? 0.62 : kdAnd < 1.5 ? 0.42 : 0.36;
        if (p < APP) kdA1 = mix(-amp, amp, p / APP);              // a terra: lo zoccolo va indietro
        else {
          float u = (p - APP) / (1.0 - APP), e = u * u * (3.0 - 2.0 * u);
          kdA1 = mix(amp, -amp, e);                               // in volo: torna avanti
          kdA2 = aSnodo.y * sin(3.14159 * u) * 0.85 * iMoto.y;    // e si piega al ginocchio
        }
        kdZ = kdG <= 2 ? ${zA.toFixed(3)} : ${zP.toFixed(3)};
      } else if (kdG == 5) {                                       // collo e testa: annuiscono a ogni passo
        kdA1 = 0.05 * iMoto.y * sin(12.566 * iMoto.x) + 0.04 * iMoto.y;
        kdY = ${yC.toFixed(3)}; kdZ = ${zC.toFixed(3)};
      }
      if (kdG >= 1) kdA1 *= kdPesoS;
      vec3 kdN = objectNormal;
      kdRuotaX(kdN, 0.0, 0.0, kdA2);
      kdRuotaX(kdN, 0.0, 0.0, kdA1);
      objectNormal = kdN;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      kdRuotaX(transformed, aSnodo.w, kdZ, kdA2);
      kdRuotaX(transformed, kdY, kdZ, kdA1);
      float kdVedi = 1.0;
      if (aParte > 0.5 && aParte < 1.5) kdVedi = (iMoto.w < 0.5 || iMoto.w > 1.5) ? 1.0 : 0.0;
      else if (aParte > 1.5 && aParte < 2.5) kdVedi = iMoto.w > 0.5 ? 1.0 : 0.0;
      else if (aParte > 2.5 && aParte < 3.5) kdVedi = 1.0 - kdMulo;
      else if (aParte > 3.5) kdVedi = kdMulo;
      transformed = mix(vec3(0.0, 1.0, 0.0), transformed, kdVedi);`);
  };
}
// Una funzione per specie, creata una volta: perni delle gambe e del collo, ampiezza del passo
const INNESTI = {
  cavallo: innestoAnimali({ zA: F.ANTERIORE.z, zP: F.POSTERIORE.z, yC: F.PERNO_COLLO.y, zC: F.PERNO_COLLO.z, amp: 0.4 }),
  bue: innestoAnimali({ zA: BUE.ant.z, zP: BUE.post.z, yC: BUE.collo.y, zC: BUE.collo.z, amp: 0.3 }),
};

// Materiali: uno per tutta la partita (userData.condivisa: libera() di main.js non li cancella, niente ricompilazioni).
const _matLegno = [null, null];
const _matAnimali = {};
// `tinta`: per le istanze con instanceColor (casse dei carri). Le stesse istanze con e senza colore sullo stesso materiale
// fanno ricalcolare a three.js il programma a ogni disegno (docs/PRESTAZIONI.md, «Programmi ricalcolati»).
function materialeLegno(tinta = false) {
  const k = tinta ? 1 : 0;
  if (!_matLegno[k]) { _matLegno[k] = new THREE.MeshLambertMaterial({ vertexColors: true }); _matLegno[k].userData.condivisa = true; }
  return _matLegno[k];
}
function materialeAnimali(specie = 'cavallo') {
  if (!_matAnimali[specie]) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = INNESTI[specie];
    // Le funzioni hanno lo stesso testo e costanti diverse: la chiave della cache dei programmi deve distinguerle
    m.customProgramCacheKey = () => `carri-animali-${specie}`;
    m.userData.condivisa = true;
    _matAnimali[specie] = m;
  }
  return _matAnimali[specie];
}

/**
 * Cavalli fermi (recinto della rocca, rocca3d.js): una InstancedMesh con la geometria e il materiale dei cavalli dei
 * veicoli (stesso programma: nessuna compilazione in più), una chiamata di disegno. `lista`: { x, y, z, dir, seme } nelle
 * coordinate del blocco (dir: angolo attorno a y, 0 = verso +z). Fermi (moto 0), con sella e gualdrappa `stoffa`.
 */
export function cavalliFermi(lista, stoffa = '#6a2a22') {
  const n = lista.length, geo = geometriaAnimale();
  const mesh = new THREE.InstancedMesh(geo, materialeAnimali('cavallo'), n);
  const iMant = new Float32Array(n * 3), iCrin = new Float32Array(n * 3), iStof = new Float32Array(n * 3), iMoto = new Float32Array(n * 4);
  const st = new THREE.Color(stoffa), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), y = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3(), sc = new THREE.Vector3();
  lista.forEach((a, i) => {
    const m = MANTELLI.cavallo[Math.floor(tiro(a.seme, i, 7) * MANTELLI.cavallo.length)];
    new THREE.Color(m[0]).toArray(iMant, i * 3);
    new THREE.Color(m[1]).toArray(iCrin, i * 3);
    st.toArray(iStof, i * 3);
    iMoto.set([tiro(a.seme, i, 9), 0, 0, 1], i * 4);
    const k = 1.0 + 0.06 * tiro(a.seme, i, 11);
    mesh.setMatrixAt(i, m4.compose(p.set(a.x, a.y, a.z), q.setFromAxisAngle(y, a.dir), sc.set(k, k, k)));
  });
  geo.setAttribute('iMantello', new THREE.InstancedBufferAttribute(iMant, 3));
  geo.setAttribute('iCrini', new THREE.InstancedBufferAttribute(iCrin, 3));
  geo.setAttribute('iStoffa', new THREE.InstancedBufferAttribute(iStof, 3));
  geo.setAttribute('iMoto', new THREE.InstancedBufferAttribute(iMoto, 4));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.name = 'rocca-cavalli';
  return mesh;
}

// ─── Scudi dei cavalieri sulle strade: una InstancedMesh, gli stemmi in un atlante dipinto al caricamento ───────
// Dipinti con dipingiStemma di knight3d.js (gli strati di fazioni.js stratiBlasone, come il diario e lo scudo del cavaliere).
const ATLANTE = { colonne: 8, righe: 4, w: 64, h: 80 };

/** Sagoma dello scudo (SCUDO_SVG: 100 × 120, punta in basso), alta 0,62 m, nel piano XY con l'origine in alto al centro. */
function geometriaScudo() {
  const k = 0.0052, P = (x, y) => new THREE.Vector2((x - 50) * k, -y * k);
  const forma = new THREE.Shape([P(4, 4), P(96, 4), P(96, 58)]);
  // Le due curve di SCUDO_SVG verso la punta (50, 116), a tratti
  const curva = (a, b, c, d, n = 6) => {
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      forma.lineTo(...P(u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
        u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]).toArray());
    }
  };
  curva([96, 58], [96, 88], [74, 106], [50, 116]);
  curva([50, 116], [26, 106], [4, 88], [4, 58]);
  const geo = new THREE.ShapeGeometry(forma, 1);
  // UV dalla sagoma: u = x/100, v = 1 − y/120 (la tela ha l'alto in alto)
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / (100 * k) + 0.5, 1 + pos.getY(i) / (120 * k));
    pos.setZ(i, -0.04 * (pos.getX(i) / (50 * k)) ** 2);        // un poco bombato
  }
  geo.computeVertexNormals();
  return geo;
}

/** Tela dell'atlante (null fuori dal browser) e materiale con la cella per istanza (attributo iCella: colonna, riga). */
function materialeScudi(tela) {
  const tex = tela ? new THREE.CanvasTexture(tela) : null;
  if (tex) tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshLambertMaterial({ map: tex, color: tex ? 0xffffff : 0x8a6a40, side: THREE.DoubleSide });
  if (tex) {
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 iCella;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vMapUv = (vMapUv + iCella) / vec2(${ATLANTE.colonne.toFixed(1)}, ${ATLANTE.righe.toFixed(1)});`);
    };
    m.customProgramCacheKey = () => 'carri-scudi';
  }
  return m;
}

/** Dipinge lo stemma `b` nella cella `i` dell'atlante: dentro la sagoma dello scudo, con l'orlo scuro. */
function dipingiCella(tela, i, b) {
  const g = tela.getContext('2d'), { colonne, w, h } = ATLANTE;
  const x0 = (i % colonne) * w, y0 = Math.floor(i / colonne) * h;
  g.save();
  g.translate(x0, y0);
  dipingiStemma(g, w, h, b, true);                             // una fonte sola con scudo, vessilli e Carta (knight3d.js)
  g.restore();
}

/** InstancedMesh con capacità fissa, `count` rifatto a ogni fotogramma (solo le istanze visibili). */
function istanze(geo, mat, n, nome) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.name = nome;
  m.frustumCulled = false;               // le istanze stanno sparse: la scelta la fa `count`
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.count = 0;
  return m;
}

// ─── Sistema dei veicoli ─────────────────────────────────────────────────────────────────────────────────────────

/**
 * Veicoli sulle strade del mondo di una Carta. Si crea una volta per Carta; a ogni Scena (anche al cambio di blocco)
 * `blocco()` dà il suolo e il centro, `update()` a ogni fotogramma.
 * @returns {{ object:THREE.Group, carta:object, blocco:Function, update:Function, spingiFuori:Function, info:Function }}
 */
export function creaCarri(carta) {
  const seme = carta.seme | 0;
  const rete = reteCarri(carta);
  const object = new THREE.Group();
  object.name = 'carri';
  const M = CARRI.massimo;

  // Pool di istanze (capacità fissa per tutta la partita)
  /** Animali di una specie: una InstancedMesh con mantello, crini, stoffa e passo per istanza. */
  function branco(geo, mat, cap, nome) {
    const mesh = istanze(geo, mat, cap, nome);
    const b = { mesh, n: 0,
      iMant: new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3),
      iCrin: new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3),
      iStof: new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3),
      iMoto: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4) };
    for (const [k, a] of [['iMantello', b.iMant], ['iCrini', b.iCrin], ['iStoffa', b.iStof], ['iMoto', b.iMoto]]) {
      a.setUsage(THREE.DynamicDrawUsage);
      mesh.geometry.setAttribute(k, a);
    }
    return b;
  }
  const branchi = {
    cavallo: branco(geometriaAnimale(), materialeAnimali('cavallo'), M * 5 + CAVALIERI.massimo * 6, 'carri-animali'),
    bue: branco(geometriaBue(), materialeAnimali('bue'), M * 2, 'carri-buoi'),
  };
  const mRuote = istanze(geometriaRuota(), materialeLegno(), M * 4, 'carri-ruote');
  const mRuotePiene = istanze(geometriaRuotaPiena(), materialeLegno(), M * 2, 'carri-ruote-piene');
  const mCorde = istanze(geometriaCorda(), materialeLegno(), M * 8, 'carri-corde');
  const mCasse = {
    carrozza: istanze(geometriaCarrozza(), materialeLegno(true), M, 'carri-carrozze'),
    carro: istanze(geometriaCarro(), materialeLegno(true), M, 'carri-carri'),
    carretto: istanze(geometriaCarretto(), materialeLegno(true), M, 'carri-carretti'),
    buoi: istanze(geometriaPlaustro(), materialeLegno(true), M, 'carri-plaustri'),
  };
  // Scudi dei cavalieri sulle strade: atlante degli stemmi (casate e cavalieri erranti), una chiamata di disegno
  const tela = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (tela) { tela.width = ATLANTE.colonne * ATLANTE.w; tela.height = ATLANTE.righe * ATLANTE.h; }
  const nScudi = CAVALIERI.massimo * 6;
  const mScudi = istanze(geometriaScudo(), materialeScudi(tela), nScudi, 'carri-scudi');
  const iCella = new THREE.InstancedBufferAttribute(new Float32Array(nScudi * 2), 2);
  iCella.setUsage(THREE.DynamicDrawUsage);
  mScudi.geometry.setAttribute('iCella', iCella);
  object.add(...Object.values(branchi).map((b) => b.mesh), mRuote, mRuotePiene, mCorde, ...Object.values(mCasse), mScudi);
  for (const m of Object.values(mCasse)) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(M * 3).fill(1), 3);

  // Persone: carrettieri a piedi, postiglioni e scorte in sella (persone3d.js, una InstancedMesh per tutte)
  const fabbrica = creaPersone();
  const libere = { piedi: [], sella: [] };
  for (let i = 0; i < M; i++) {
    const g = tiro(seme, i, 3, 77);
    const colori = { veste: VESTI[Math.floor(g * VESTI.length)], pelle: PELLE[Math.floor(tiro(seme, i, 4) * PELLE.length)] };
    libere.piedi.push(fabbrica.creaPersona({ ruolo: 'popolano', colori, seme: seme + i * 31 + 1 }));
    libere.sella.push(fabbrica.creaPersona({ ruolo: 'popolano', colori, seme: seme + i * 31 + 2, posa: [0.62, 0.42] }));
    libere.sella.push(fabbrica.creaPersona({ ruolo: 'guardia', colori: { ...colori, veste: LIVREE[i % LIVREE.length] }, seme: seme + i * 31 + 3, posa: [0.62, 0.42] }));
  }
  // Cavalieri sulle strade: armati in sella (elmo e lancia delle guardie), e senza elmo per il signore e lo scudiero
  const libereCav = { armati: [], capo: [] };
  for (let i = 0; i < CAVALIERI.massimo * 6; i++) {
    const colori = { veste: LIVREE[0], pelle: PELLE[Math.floor(tiro(seme, i, 4, 5) * PELLE.length)] };
    libereCav.armati.push(fabbrica.creaPersona({ ruolo: 'guardia', colori, seme: seme + 7000 + i * 13, posa: [0.62, 0.42] }));
    if (i < CAVALIERI.massimo * 2) libereCav.capo.push(fabbrica.creaPersona({ ruolo: 'popolano', colori, seme: seme + 7500 + i * 13, posa: [0.62, 0.42] }));
  }
  // Viandanti: un gruppo di persone per tipo (ruolo, veste e attrezzo si fissano alla creazione, come gli abitanti)
  const liberiVia = [];
  let iv = 0;
  for (const [tipo, P] of Object.entries(PERSONE_VIA)) {
    for (let k = 0; k < P.n; k++, iv++) {
      const vesti = P.vesti ?? VESTI;
      const colori = { veste: vesti[Math.floor(tiro(seme, iv, 11, 1) * vesti.length)], pelle: PELLE[Math.floor(tiro(seme, iv, 11, 2) * PELLE.length)] };
      const persona = fabbrica.creaPersona({ ruolo: P.ruolo, colori, seme: seme + 9000 + iv * 17, attrezzo: P.attrezzo });
      persona.tipoVia = tipo;
      liberiVia.push(persona);
    }
  }
  const tutte = [...libere.piedi, ...libere.sella, ...liberiVia, ...libereCav.armati, ...libereCav.capo];
  for (const p of tutte) { p.object.visible = false; object.add(p.object); }
  const gruppoPersone = fabbrica.finisci();
  if (gruppoPersone) object.add(gruppoPersone);

  const vivi = [];                       // veicoli vivi
  const ritardi = new Map();             // id dell'orario → s di ritardo accumulato (fermi, salite), per la sessione
  const arrivati = new Set();            // id arrivati a destinazione (non tornano dall'orario)
  const esiti = new Map();               // incarichi di scorta: numero del veicolo trattenuto → 'arrivato' | 'sparito'
  let ctx = null;                        // { centro, altezza(x, z), coperto(x, z) } dell'ultima Scena
  let tControllo = 0, tPrec = null, iniziale = true, contatore = 0;
  const cortei = new Map();              // cortei degli incarichi (parti): chiave dell'incarico → { v, esito }
  let ultimoK = null;
  const collegamenti = new Map();         // collegati(da, a): coppia → sì/no                    // ultima posizione del cavaliere (m del mondo), per riprendere un corteo
  const stat = { vivi: 0, disegnati: 0, animali: 0, persone: 0, fermi: 0, orario: 0, viandanti: 0, viandantiVisti: 0, attesi: 0 };

  /** Rotte vicine al punto (m del mondo). */
  const rotteVicine = (x, z, r) => rete.lista.filter((q) => x > q.riquadro[0] - r && x < q.riquadro[2] + r && z > q.riquadro[1] - r && z < q.riquadro[3] + r);

  /** Crea un veicolo vivo da una partenza dell'orario (o da un veicolo che prosegue oltre un incrocio). */
  function nasce(d) {
    const T = TIPI[d.tipo];
    const r = (i) => tiro(d.seme, i, 5);
    const nAnimali = d.n ?? T.animali[0] + Math.floor(r(1) * (T.animali[1] - T.animali[0] + 1));
    const specie = d.tipo === 'buoi' ? 'bue' : d.tipo === 'carretto' ? (r(2) < 0.6 ? 'mulo' : 'asino') : 'cavallo';
    const mant = MANTELLI[specie][Math.floor(r(3) * MANTELLI[specie].length)];
    const livrea = d.livrea ?? LIVREE[Math.floor(r(4) * LIVREE.length)];
    const animali = [];
    for (let i = 0; i < nAnimali; i++) {
      // Cavalli della stessa muta di solito dello stesso mantello; ogni tanto uno diverso (nelle cavalcate ognuno il suo)
      const m = r(10 + i) < (d.tipo === 'cavalcata' ? 0 : 0.7) ? mant : MANTELLI[specie][Math.floor(r(20 + i) * MANTELLI[specie].length)];
      const sc = specie === 'cavallo' ? 1.02 + 0.06 * r(30 + i) : specie === 'mulo' ? 0.9 : specie === 'bue' ? 0.97 + 0.06 * r(30 + i) : 0.74;
      // I buoi vanno in coppia sotto il giogo, fianco a fianco (lato: m a sinistra della corsia); gli altri in fila
      const coppia = T.coppia ? (i === 0 ? T.coppia : -T.coppia) : 0;
      animali.push({ off: (T.coppia ? 1.4 : 1.25) + (T.coppia ? 0 : i * T.passo), lato: coppia, specie, scala: sc,
        mantello: new THREE.Color(m[0]), crini: new THREE.Color(m[1]),
        finimenti: d.tipo === 'carrozza' && i === nAnimali - 1 ? 2 : d.tipo === 'cavalcata' ? 1 : 0, fase: r(40 + i) });
    }
    const ultimo = animali[nAnimali - 1].off;
    const v = {
      id: d.id, n: ++contatore, tipo: d.tipo, T, rotta: d.rotta, s: d.s, verso: d.verso, vNom: d.vel, v: d.vel * 0.8,
      libero: !!d.libero, partenza: d.tPartenza, prec: null, animali, ruote: 0, fermo: 0, nascosto: false,
      asse: ultimo + T.stacco,              // m di tracciato dal primo animale all'asse (anteriore per i carri a 4 ruote)
      tinta: new THREE.Color().setHSL(0, 0, 0.88 + 0.2 * r(5)),
      livrea: new THREE.Color(livrea), persone: [], scorta: null, cerchi: [],
    };
    if (d.tipo === 'carrozza') {
      v.scorta = { off: v.asse + T.interasse + 3.2, scala: 1.04, mantello: new THREE.Color(MANTELLI.cavallo[Math.floor(r(6) * 6)][0]),
        crini: new THREE.Color('#17110d'), finimenti: 1, fase: r(7) };
      v.persone.push({ p: libere.sella.find((q, i) => i % 2 === 0 && !q.usata), su: animali[nAnimali - 1] });
      v.persone.push({ p: libere.sella.find((q, i) => i % 2 === 1 && !q.usata), su: v.scorta });
    } else if (d.tipo !== 'cavalcata') {
      // A piedi alla testa del primo animale; il bovaro un poco davanti alla coppia, dal lato sinistro
      const a = d.tipo === 'buoi' ? { avanti: 1.5, lato: 0.6 } : { avanti: 0.85, lato: d.tipo === 'carretto' ? 0.7 : 0.8 };
      v.persone.push({ p: libere.piedi.find((q) => !q.usata), a });
    }
    for (const q of v.persone) if (q.p) { q.p.usata = true; q.p.object.visible = false; }
    v.persone = v.persone.filter((q) => q.p);
    vivi.push(v);
    return v;
  }

  function muore(v, arrivato = false) {
    const i = vivi.indexOf(v);
    if (i >= 0) vivi.splice(i, 1);
    if (v.trattenuto) esiti.set(v.n, arrivato ? 'arrivato' : 'sparito');
    if (v.chiave != null && cortei.get(v.chiave)?.v === v) {
      const c = cortei.get(v.chiave);
      c.v = null; c.esito = arrivato ? 'arrivato' : 'perduto';
    }
    for (const q of v.persone) { q.p.usata = false; q.p.object.visible = false; }
    if (v.libero) return;
    if (arrivato) { arrivati.add(v.id); ritardi.delete(v.id); return; }
    // Ritardo accumulato rispetto all'orario: la prossima volta che il blocco lo vede, è dove deve essere
    const percorso = v.verso > 0 ? v.s : v.rotta.L - v.s;
    ritardi.set(v.id, Math.max(0, v.partito - percorso / v.vNom));
  }

  const _p = { x: 0, z: 0, h: 0, tx: 0, tz: 1, k: 1 }, _q = { x: 0, z: 0, h: 0, tx: 0, tz: 1, k: 1 };

  /**
   * Punto della strada `dietro` m di tracciato alle spalle del primo animale (negativo: davanti), con lo spostamento
   * sulla corsia: out.x, out.z (mondo), out.h, out.fx, out.fz (verso di marcia).
   */
  function puntoDi(v, dietro, out, lato = 0) {
    puntoRotta(v.rotta, v.s, _q);
    let r = v.rotta, s = v.s - v.verso * dietro * _q.k, verso = v.verso;
    // Ancora sulla rotta di prima (il primo animale ha appena passato un incrocio)
    if ((s < 0 || s > r.L) && v.prec) {
      const oltre = s < 0 ? -s : s - r.L;
      r = v.prec.rotta; verso = v.prec.verso;
      s = v.prec.s - verso * oltre;
    }
    puntoRotta(r, s, out);
    out.fx = out.tx * verso; out.fz = out.tz * verso;
    const corsia = Math.max(0, limiteCorsia(r) - v.T.mezza) + (v.scarto ?? 0) + lato;
    // A sinistra della carreggiata: sinistra di (fx, fz) è (fz, −fx), come in cavallo3d.js
    out.x += out.fz * corsia; out.z -= out.fx * corsia;
    if (ctx) {
      const hh = ctx.altezza(out.x, out.z);
      if (Number.isFinite(hh)) out.h = hh;
    }
    if (!Number.isFinite(out.h)) out.h = 0;
    return out;
  }

  /** Il primo animale è arrivato al capo della rotta: entra nel borgo, prosegue oltre l'incrocio o sparisce. */
  function capolinea(v) {
    const capo = v.verso > 0 ? 1 : 0;
    if (v.rotta.meta[capo]) { muore(v, true); return; }
    const scelte = v.rotta.vicini[capo].filter((c) => c.rotta.classe === v.rotta.classe || v.tipo !== 'carrozza');
    if (!scelte.length) { muore(v, true); return; }
    const c = scelte[Math.floor(tiro(v.n, seme, 9) * scelte.length) % scelte.length];
    if (c.fianco) {                        // innesto a T: si prende la rotta toccata, verso a caso
      v.prec = { rotta: v.rotta, s: v.verso > 0 ? v.rotta.L : 0, verso: v.verso };
      v.rotta = c.rotta;
      v.verso = tiro(v.n, seme, 13) < 0.5 ? 1 : -1;
      v.s = c.s;
      v.ingresso = c.s;
      v.libero = true;
      return;
    }
    const oltre = v.verso > 0 ? v.s - v.rotta.L : -v.s;
    v.prec = { rotta: v.rotta, s: v.verso > 0 ? v.rotta.L : 0, verso: v.verso };
    v.rotta = c.rotta;
    v.verso = c.capo === 0 ? 1 : -1;
    v.s = c.capo === 0 ? oltre : c.rotta.L - oltre;
    v.ingresso = c.capo === 0 ? 0 : c.rotta.L;
    v.libero = true;                       // fuori dall'orario: quando lascia la vita, non lascia ritardi
  }

  // ─── Cortei degli incarichi: un veicolo da un luogo a un altro scelto, lungo la rete (carri.parti) ───────────────
  // Innesti a T visti dall'altra parte: per ogni rotta, i capi di altre rotte che finiscono sul suo fianco.
  let fianchi = null;
  function fianchiDi(r) {
    if (!fianchi) {
      fianchi = new Map();
      for (const a of rete.lista) for (let e = 0; e < 2; e++) for (const c of a.vicini[e]) {
        if (!c.fianco) continue;
        if (!fianchi.has(c.rotta.id)) fianchi.set(c.rotta.id, []);
        fianchi.get(c.rotta.id).push({ s: c.s, rotta: a, capo: e });
      }
    }
    return fianchi.get(r.id) ?? [];
  }

  /** Punto di un luogo per il percorso: la porta sulla rete (nodo della rocca) da un id di carta.luoghi, o {x, z}. */
  function puntoLuogo(q) {
    const C = carta.cella, nodi = carta.strade?.nodi ?? [];
    if (typeof q === 'number' || typeof q === 'string') {
      const id = Number(String(q).replace(/^l/, ''));
      const n = nodi.find((m) => m.tipo === 'rocca' && m.luogo === id);
      if (n) return { x: n.x * C, z: n.y * C };
      const l = carta.luoghi?.find((m) => m.id === id);
      return l ? { x: l.x, z: l.z } : null;
    }
    if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.z)) return null;
    // Coordinate: il nodo di rocca più vicino entro 1,5 km (il centro del luogo non è la porta), se no il punto stesso
    let migliore = null, dm = 1500;
    for (const m of nodi) {
      if (m.tipo !== 'rocca') continue;
      const d = Math.hypot(m.x * C - q.x, m.y * C - q.z);
      if (d < dm) { dm = d; migliore = { x: m.x * C, z: m.y * C }; }
    }
    return migliore ?? { x: q.x, z: q.z };
  }

  /**
   * Il percorso più breve sulla rete da A a B (punti del mondo): tappe [{ rotta, s0, s1 }] in m di rete, o null.
   * Stati: «al capo e della rotta r»; si passa percorrendo r, agli incroci, agli innesti a T (in entrambi i sensi).
   * Le carrarecce costano un poco di più: il corteo preferisce le maestre.
   */
  function itinerario(A, B) {
    // Le strade da carro finiscono alla porta o poco fuori (fino a ~200 m): capi entro 300 m dal luogo
    const VICINO = 300, chiave = (r, e) => r.id * 2 + e, capo = (r, e) => (e ? r.L : 0);
    const peso = (r) => (r.classe === 'maestra' ? 1 : 1.4);
    const dist = new Map(), prec = new Map(), fatti = new Set(), aperti = [];
    const metti = (r, e, d, da, tappe) => {
      const k = chiave(r, e);
      if (d >= (dist.get(k) ?? Infinity)) return;
      dist.set(k, d); prec.set(k, { da, tappe, r, e }); aperti.push(k);
    };
    for (const r of rete.lista) for (let e = 0; e < 2; e++) {
      if (Math.hypot(r.capi[e].x - A.x, r.capi[e].z - A.z) < VICINO) metti(r, e, 0, null, []);
    }
    let arrivo = null;
    while (aperti.length) {
      let im = 0;
      for (let i = 1; i < aperti.length; i++) if (dist.get(aperti[i]) < dist.get(aperti[im])) im = i;
      const k = aperti[im]; aperti[im] = aperti[aperti.length - 1]; aperti.pop();
      if (fatti.has(k)) continue;
      fatti.add(k);
      const { r, e } = prec.get(k), d = dist.get(k);
      if (prec.get(k).da !== null && Math.hypot(r.capi[e].x - B.x, r.capi[e].z - B.z) < VICINO) { arrivo = k; break; }
      // Lungo la rotta fino all'altro capo
      metti(r, 1 - e, d + r.L * peso(r), k, [{ rotta: r, s0: capo(r, e), s1: capo(r, 1 - e) }]);
      // Lungo la rotta fino a un innesto a T, poi la rotta che parte da lì
      for (const f of fianchiDi(r)) {
        metti(f.rotta, 1 - f.capo, d + Math.abs(f.s - capo(r, e)) * peso(r) + f.rotta.L * peso(f.rotta), k,
          [{ rotta: r, s0: capo(r, e), s1: f.s }, { rotta: f.rotta, s0: capo(f.rotta, f.capo), s1: capo(f.rotta, 1 - f.capo) }]);
      }
      // All'incrocio: un'altra rotta dallo stesso punto, o il fianco di una rotta (innesto a T)
      for (const c of r.vicini[e]) {
        if (!c.fianco) { metti(c.rotta, c.capo, d, k, []); continue; }
        metti(c.rotta, 0, d + c.s * peso(c.rotta), k, [{ rotta: c.rotta, s0: c.s, s1: 0 }]);
        metti(c.rotta, 1, d + (c.rotta.L - c.s) * peso(c.rotta), k, [{ rotta: c.rotta, s0: c.s, s1: c.rotta.L }]);
      }
    }
    if (arrivo == null) return null;
    const tappe = [];
    for (let k = arrivo; k != null; k = prec.get(k).da) tappe.unshift(...prec.get(k).tappe);
    return tappe.filter((t) => Math.abs(t.s1 - t.s0) > 0.5);
  }

  /** Il corteo ha passato la fine della tappa: la successiva (oltre l'incrocio), o l'arrivo. true se è arrivato. */
  function avanzaTappa(v) {
    for (;;) {
      const t = v.itinerario[v.tappa];
      const oltre = v.verso > 0 ? v.s - t.s1 : t.s1 - v.s;
      if (oltre < 0) return false;
      if (v.tappa === v.itinerario.length - 1) { muore(v, true); return true; }
      v.prec = { rotta: v.rotta, s: t.s1, verso: v.verso };
      const n = v.itinerario[++v.tappa];
      v.rotta = n.rotta; v.verso = n.s1 > n.s0 ? 1 : -1;
      v.s = n.s0 + v.verso * oltre; v.ingresso = n.s0;
    }
  }

  /** Strada che manca al corteo (m di rete). */
  const mancaCorteo = (v) => {
    let m = Math.abs(v.itinerario[v.tappa].s1 - v.s);
    for (let i = v.tappa + 1; i < v.itinerario.length; i++) m += Math.abs(v.itinerario[i].s1 - v.itinerario[i].s0);
    return m;
  };

  /** Porta il corteo al punto del suo percorso più vicino a (x, z) (m del mondo), saltando le tappe prima. */
  function riponiCorteo(v, x, z) {
    let best = null;
    v.itinerario.forEach((t, i) => {
      const passo = 20 * Math.sign(t.s1 - t.s0), n = Math.ceil(Math.abs(t.s1 - t.s0) / 20);
      for (let j = 0; j <= n; j++) {
        const s = j === n ? t.s1 : t.s0 + j * passo;
        puntoRotta(t.rotta, s, _p);
        const d = Math.hypot(_p.x - x, _p.z - z);
        if (!best || d < best.d) best = { d, i, s };
      }
    });
    if (!best) return;
    const t = v.itinerario[best.i];
    v.tappa = best.i; v.rotta = t.rotta; v.verso = t.s1 > t.s0 ? 1 : -1; v.s = best.s; v.ingresso = best.s; v.prec = null;
    // Il cavaliere non deve trovarselo addosso: una ventina di metri più avanti, se c'è strada
    if (best.d < 15) { v.s += v.verso * 20 * (puntoRotta(v.rotta, v.s, _q).k); avanzaTappa(v); }
  }

  /** Le sagome (cerchi nel piano, m del mondo) di un veicolo, per le collisioni e per chi sbarra la strada. */
  function sagome(v) {
    v.cerchi.length = 0;
    for (const a of v.animali) {
      const bue = a.specie === 'bue';
      v.cerchi.push({ x: a.x, z: a.z, r: (bue ? 0.42 : 0.5) * a.scala, fx: a.fx, fz: a.fz, lungo: (bue ? 0.75 : 0.6) * a.scala });
    }
    if (v.scorta) v.cerchi.push({ x: v.scorta.x, z: v.scorta.z, r: 0.5, fx: v.scorta.fx, fz: v.scorta.fz, lungo: 0.6 });
    const c = v.cassa;
    if (c) {
      const lungo = v.tipo === 'carretto' ? 0.9 : v.tipo === 'carrozza' ? 2.35 : v.tipo === 'buoi' ? 1.4 : 1.7;
      v.cerchi.push({ x: c.x, z: c.z, r: v.tipo === 'buoi' ? 0.85 : v.T.mezza, fx: c.fx, fz: c.fz, lungo });
      // Il timone del plaustro, tra il pianale e la coppia
      if (v.tipo === 'buoi') v.cerchi.push({ x: c.x + c.fx * 2.4, z: c.z + c.fz * 2.4, r: 0.15, fx: c.fx, fz: c.fz, lungo: 1.0 });
    }
    for (const q of v.persone) if (q.a) v.cerchi.push({ x: q.x, z: q.z, r: 0.3, fx: 1, fz: 0, lungo: 0 });
  }

  /** Distanza (m) del punto dalla sagoma: capsula di raggio r lungo (fx, fz), mezza lunghezza `lungo`. */
  function distanzaSagoma(c, x, z) {
    const dx = x - c.x, dz = z - c.z;
    const t = clamp(dx * c.fx + dz * c.fz, -c.lungo, c.lungo);
    return Math.hypot(dx - c.fx * t, dz - c.fz * t) - c.r;
  }

  /** Il cavaliere, il cavallo o un altro veicolo nello stesso verso sbarrano la strada davanti? */
  function sbarrato(v, mobili) {
    const lato = v.T.mezza + CARRI.margine;
    const P = _p;
    for (let d = -0.6; d >= -CARRI.davanti; d -= 1) {
      puntoDi(v, d, P);
      for (const o of mobili) if (Math.hypot(o.x - P.x, o.z - P.z) < lato + o.r) return 'mobile';
      for (const w of vivi) {
        if (w === v || w.nascosto || !w.cerchi.length) continue;
        if (w.fx0 * v.fx0 + w.fz0 * v.fz0 < 0.3) continue;   // in senso opposto: corre sull'altra corsia
        for (const c of w.cerchi) if (distanzaSagoma(c, P.x, P.z) < lato - 0.2) return 'veicolo';
      }
    }
    // Qualcuno a ridosso dei fianchi (girando in curva il carro lo toccherebbe)
    for (const c of v.cerchi) for (const o of mobili) if (distanzaSagoma(c, o.x, o.z) < o.r + 0.15) return 'mobile';
    return false;
  }

  const _r = { x: 0, z: 0, h: 0, tx: 0, tz: 1, k: 1 };
  /**
   * Il cavaliere è accanto al veicolo (entro CARRI.attesa.vicino m da una sagoma) o sulla sua strada poco più avanti?
   * Chi già aspetta riparte solo quando il cavaliere è oltre di `margine` m in più (niente avvia-e-ferma al limite).
   */
  function cavaliereAccanto(v, kx, kz) {
    const A = CARRI.attesa, piu = v.attende ? A.margine : 0;
    for (const c of v.cerchi) if (distanzaSagoma(c, kx, kz) < A.vicino + piu) return true;
    const lato = v.T.mezza + 1 + piu * 0.5;
    for (let d = -0.6; d >= -(A.davanti + piu); d -= 1.5) {
      puntoDi(v, d, _r);
      if (Math.hypot(_r.x - kx, _r.z - kz) < lato) return true;
    }
    return false;
  }

  /** Legge l'orario: fa nascere i veicoli che entrano nel raggio della vita, nei limiti decisi. */
  function leggiOrario(t, ora, kx, kz) {
    const presenza = presenzaDelGiorno(ora);
    const giaVivi = new Set(vivi.map((v) => v.id));
    const candidati = [];
    for (const r of rotteVicine(kx, kz, CARRI.vivi)) {
      const orario = orarioRotta(seme, r, t, ritardi);
      if (r.villaggio) {
        for (const d of orarioRotta(seme, r, t, ritardi, [], 1)) {
          puntoRotta(r, d.s, _p);
          if (rete.villaggioVicino(_p.x, _p.z)) orario.push(d);
        }
      }
      for (const d of orario) {
        if (giaVivi.has(d.id) || arrivati.has(d.id) || d.presenza >= presenza) continue;
        puntoRotta(r, d.s, _p);
        const dist = Math.hypot(_p.x - kx, _p.z - kz);
        if (dist > CARRI.vivi) continue;
        // Durante il gioco nasce solo fuori vista, salvo chi esce appena da una porta
        const appenaUscito = d.partito < CARRI.uscita && r.meta[d.verso > 0 ? 0 : 1];
        if (!iniziale && dist < CARRI.comparsa && !appenaUscito) continue;
        candidati.push({ d, dist });
      }
    }
    stat.orario = candidati.length + vivi.filter((v) => v.tipo !== 'cavalcata').length;
    candidati.sort((a, b) => a.dist - b.dist);
    let carri = vivi.filter((v) => v.tipo !== 'cavalcata').length;
    for (const { d } of candidati) {
      if (carri++ >= M) break;
      nasce(d);
    }
    iniziale = false;
  }

  // ─── Viandanti ───────────────────────────────────────────────────────────────────────────────────────────────
  const centri = centriViandanti(carta);
  const viandanti = [];
  let tVia = 0, campioni = null, inizialeVia = true;
  const rndVia = (() => { let x = (seme ^ 0x5bd1e995) >>> 0 || 1; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; })();

  /** Punti di strada entro il raggio dal cavaliere con il loro peso (viandanti attesi lì), rifatti ogni 150 m. */
  function campionaStrade(kx, kz) {
    if (campioni && Math.hypot(campioni.x - kx, campioni.z - kz) < 150) return campioni;
    const R = VIANDANTI.vivi, P = VIANDANTI.passoCampioni, punti = [];
    const vicini = centri.filter((c) => Math.hypot(c.x - kx, c.z - kz) < R + c.r);   // ~300 → pochi
    let atteso = 0;
    for (const r of rotteVicine(kx, kz, R)) {
      for (let s = 0; s <= r.L;) {
        puntoRotta(r, s, _p);
        const d = Math.hypot(_p.x - kx, _p.z - kz);
        if (d > R) { s += Math.max(P, (d - R) * 0.8); continue; }        // lontano: si salta avanti
        const { per, dove } = densitaViandanti(vicini, r.classe, _p.x, _p.z);
        const w = per * (P / _p.k) / 1000;                              // passo di rete → m di tracciato → km
        punti.push({ rotta: r, s, x: _p.x, z: _p.z, w, dove, d });
        atteso += w;
        s += P;
      }
    }
    campioni = { x: kx, z: kz, punti, atteso };
    return campioni;
  }

  function nasceViandante(q) {
    const tabella = VIANDANTI.tipi[q.dove];
    let u = rndVia(), tipo = tabella.at(-1)[0];
    for (const [t, w] of tabella) { u -= w; if (u <= 0) { tipo = t; break; } }
    const persona = liberiVia.find((p) => !p.usata && p.tipoVia === tipo) ?? liberiVia.find((p) => !p.usata);
    if (!persona) return null;
    persona.usata = true;
    const P = PERSONE_VIA[persona.tipoVia];
    const w = { tipo: persona.tipoVia, P, persona, rotta: q.rotta, s: q.s, verso: rndVia() < 0.5 ? 1 : -1,
      vNom: P.vel * (0.9 + 0.2 * rndVia()), v: 0, lato: 0, fermo: 0, x: q.x, z: q.z, h: 0, fx: 0, fz: 1, nascosto: false };
    viandanti.push(w);
    return w;
  }

  function muoreViandante(w) {
    const i = viandanti.indexOf(w);
    if (i >= 0) viandanti.splice(i, 1);
    w.persona.usata = false;
    w.persona.object.visible = false;
    if (w.vesteDiPrima) w.persona.veste.copy(w.vesteDiPrima);   // il messaggero aveva la sua veste
  }

  /** Nascite e morti secondo la densità attesa attorno al cavaliere (ogni `controllo` s). */
  function leggiDensita(ora, kx, kz) {
    for (const w of [...viandanti]) if (!w.messaggero && Math.hypot(w.x - kx, w.z - kz) > VIANDANTI.vivi + 100) muoreViandante(w);
    const C = campionaStrade(kx, kz);
    const obiettivo = Math.min(VIANDANTI.massimo, C.atteso * presenzaDelGiorno(ora));
    stat.attesi = obiettivo;
    // In media tanti quanti la densità vuole: sotto l'obiettivo si nasce con probabilità pari a quanto manca
    for (let prova = 0; prova < (inizialeVia ? 40 : 4) && viandanti.length < obiettivo; prova++) {
      if (!inizialeVia && rndVia() > obiettivo - viandanti.length) break;
      let u = rndVia() * C.atteso, q = null;
      for (const pt of C.punti) { u -= pt.w; if (u <= 0) { q = pt; break; } }
      if (!q || (!inizialeVia && q.d < VIANDANTI.comparsa)) continue;
      nasceViandante(q);
    }
    // A sera (obiettivo che cala) chi è fuori vista va per la sua strada
    if (viandanti.length > obiettivo + 1) {
      const w = viandanti.find((x) => Math.hypot(x.x - kx, x.z - kz) > VIANDANTI.comparsa);
      if (w) muoreViandante(w);
    }
    inizialeVia = false;
  }

  /** Punto (mondo) della strada di un viandante, `avanti` m di tracciato davanti, a `lato` m a sinistra dell'asse. */
  function puntoVia(w, avanti, lato, out) {
    puntoRotta(w.rotta, w.s, _q);
    puntoRotta(w.rotta, w.s + w.verso * avanti * _q.k, out);
    const fx = out.tx * w.verso, fz = out.tz * w.verso;
    out.x += fz * lato; out.z -= fx * lato; out.fx = fx; out.fz = fz;
    return out;
  }

  const _w = { x: 0, z: 0, h: 0, tx: 0, tz: 1, k: 1 };
  /** Nessuno (cavaliere, cavallo, veicoli) lungo il passo del viandante a quel lato, da poco dietro a poco davanti. */
  function viaLibera(w, lato, mobili) {
    for (const d of [-1.2, 0, 0.8, 1.6, VIANDANTI.davanti]) {
      puntoVia(w, d, lato, _w);
      if (d >= 0) for (const o of mobili) if (Math.hypot(o.x - _w.x, o.z - _w.z) < o.r + 0.35) return false;
      for (const v of vivi) {
        if (v.nascosto || v.lontano) continue;
        for (const c of v.cerchi) if (distanzaSagoma(c, _w.x, _w.z) < 0.4) return false;
      }
    }
    return true;
  }

  /**
   * Un viandante importante col cavaliere entro VIANDANTI.importante.raggio m: lo guarda e gli va incontro lungo la
   * strada (al più `passi` m da dove l'ha notato). Restituisce false se il cavaliere è lontano (cammino normale).
   */
  function muoviImportante(w, dt, K) {
    const I = VIANDANTI.importante, d = Math.hypot(K.x - w.x, K.z - w.z);
    if (d > I.raggio + (w.notato ? 2 : 0)) { w.notato = null; return false; }
    if (!w.notato) w.notato = { s: w.s };
    w.attende = true; w.guarda = K;
    puntoRotta(w.rotta, w.s, _q);
    const avanti = (K.x - w.x) * _q.tx + (K.z - w.z) * _q.tz;          // m verso s crescente
    const v = d > I.vicino && Math.abs(avanti) > 1 ? I.vel : 0;
    const ns = clamp(w.s + Math.sign(avanti) * v * dt * _q.k, 0, w.rotta.L);
    const dentro = Math.abs(ns - w.notato.s) / _q.k <= I.passi;
    if (dentro) w.s = ns;
    w.v = dentro ? v : 0;
    w.fermo = w.v < 0.05 ? w.fermo + dt : 0;
    w.persona.update(dt, { modo: w.v > 0.1 ? 'cammina' : 'fermo', velocita: w.v });
    return true;
  }

  /** Un viandante: si scansa sulla banchina se qualcuno è sul suo passo, se non può aspetta; poi torna sul ciglio. */
  function muoviViandante(w, dt, mobili) {
    if (w.messaggero) { muoviMessaggero(w, dt, mobili[0]); return; }
    if (w.importante && w.parlato !== passoDiOra() && muoviImportante(w, dt, mobili[0])) return;
    const base = limiteCorsia(w.rotta) - VIANDANTI.centro;
    let voluta = w.vNom, latVoluto = w.lato;
    // Il cavaliere vicino o sul suo passo poco avanti: si ferma e lo guarda; riparte quando si è allontanato
    const K = mobili[0], A = VIANDANTI.attesa, piu = w.attende ? A.margine : 0;
    let attende = Math.hypot(K.x - w.x, K.z - w.z) < A.vicino + piu;
    for (let d = 1; !attende && d <= A.davanti + piu; d += 1.5) {
      puntoVia(w, d, base + w.lato, _w);
      if (Math.hypot(_w.x - K.x, _w.z - K.z) < 1.2 + piu * 0.3) attende = true;
    }
    w.attende = attende;
    w.guarda = attende ? K : null;
    if (attende) voluta = 0;
    else if (!viaLibera(w, base + w.lato, mobili)) {
      if (viaLibera(w, base + VIANDANTI.scansa, mobili)) latVoluto = VIANDANTI.scansa;
      else if (viaLibera(w, base - VIANDANTI.scansa, mobili)) latVoluto = -VIANDANTI.scansa;
      else latVoluto = w.lato;
      // Finché non si è spostato abbastanza quasi non avanza; senza varco si ferma e aspetta
      voluta = latVoluto === w.lato ? 0 : Math.abs(latVoluto - w.lato) < 0.25 ? 0.5 * w.vNom : 0.12;
    } else if (w.lato !== 0 && viaLibera(w, base, mobili)) {
      latVoluto = 0;
      voluta *= 0.7;                                     // torna sul ciglio rallentando
    }
    w.lato += clamp(latVoluto - w.lato, -0.9 * dt, 0.9 * dt);
    puntoRotta(w.rotta, w.s, _q);
    const h0 = _q.h, h1 = puntoRotta(w.rotta, w.s + w.verso * 3 * _q.k, _w).h;
    voluta *= Number.isFinite(h1 - h0) ? Math.max(0.6, fattorePendenza((h1 - h0) / 3)) : 1;
    w.v += clamp(voluta - w.v, -2 * dt, 1.2 * dt);
    if (w.v < 0.02 && voluta === 0) w.v = 0;
    w.fermo = w.v < 0.05 ? w.fermo + dt : 0;
    w.s += w.verso * w.v * dt * _q.k;
    if (w.s < 0 || w.s > w.rotta.L) {
      // Capo della strada: entra nel borgo o nel villaggio, prosegue oltre l'incrocio, o torna indietro
      const capo = w.verso > 0 ? 1 : 0;
      if (w.rotta.meta[capo]) { muoreViandante(w); return; }
      const scelte = w.rotta.vicini[capo];
      if (!scelte.length) { w.verso = -w.verso; w.s = clamp(w.s, 0, w.rotta.L); return; }
      const c = scelte[Math.floor(rndVia() * scelte.length)];
      const oltre = w.verso > 0 ? w.s - w.rotta.L : -w.s;
      w.rotta = c.rotta;
      if (c.fianco) { w.s = c.s; w.verso = rndVia() < 0.5 ? 1 : -1; }
      else { w.verso = c.capo === 0 ? 1 : -1; w.s = c.capo === 0 ? oltre : c.rotta.L - oltre; }
    }
    w.persona.update(dt, { modo: w.v > 0.1 ? 'cammina' : 'fermo', velocita: w.v });
  }

  /** Posa del viandante: posizione sul ciglio (o sulla banchina), quota del suolo, verso di marcia. */
  function poniViandante(w) {
    const x0 = w.x, z0 = w.z;
    if (!w.fuori) {                                      // fuori strada (il messaggero): x, z li dà il suo moto
      puntoVia(w, 0, limiteCorsia(w.rotta) - VIANDANTI.centro + w.lato, _w);
      w.x = _w.x; w.z = _w.z; w.fx = _w.fx; w.fz = _w.fz;
    }
    const hh = ctx.altezza(w.x, w.z);
    w.h = Number.isFinite(hh) ? hh : (Number.isFinite(_w.h) ? _w.h : w.h ?? 0);
    const a = w.cavallo;                                 // il cavallo del messaggero: posa e passo dal cammino fatto
    if (a) {
      const passo = Math.hypot(w.x - x0, w.z - z0);
      if (passo < 20) a.fase += passo / (1.5 * a.scala);
      a.x = w.x; a.z = w.z; a.h = w.h; a.beccheggio = 0;
      a.dir = w.guarda ? Math.atan2(w.guarda.x - w.x, w.guarda.z - w.z) : Math.atan2(w.fx, w.fz);
    }
  }

  /**
   * Strada che porta al punto T ({ rotta, s }) lunga ~`lung` m: tappe [{ rotta, s0, s1 }] che finiscono in T, risalendo
   * per gli incroci (al più 5 rotte); null se in nessun verso c'è abbastanza strada.
   */
  function stradaVerso(T, lung) {
    const capo = (r, e) => (e ? r.L : 0);
    for (const e0 of rndVia() < 0.5 ? [0, 1] : [1, 0]) {
      let r = T.rotta, fine = T.s, e = e0, manca = lung;
      const tappe = [];
      for (let passi = 0; passi < 5; passi++) {
        puntoRotta(r, fine, _q);
        const metri = Math.abs(fine - capo(r, e)) / _q.k;
        if (metri >= manca) {
          tappe.unshift({ rotta: r, s0: fine + (e ? 1 : -1) * manca * _q.k, s1: fine });
          return tappe;
        }
        tappe.unshift({ rotta: r, s0: capo(r, e), s1: fine });
        manca -= metri;
        const scelte = r.vicini[e].filter((c) => !c.fianco);
        if (!scelte.length) break;
        const c = scelte[Math.floor(rndVia() * scelte.length)];
        r = c.rotta; fine = capo(r, c.capo); e = 1 - c.capo;
      }
    }
    return null;
  }

  /**
   * Il messaggero: percorre le sue tappe sulla strada; vicino al cavaliere (o alla fine) va dritto da lui e si ferma
   * a VIANDANTI.messaggero.fermo m, voltato verso di lui; se il cavaliere si allontana lo raggiunge. Congedato, torna
   * al punto di strada da cui è sceso e da lì è un viandante come gli altri.
   */
  function muoviMessaggero(w, dt, K) {
    const M = w.messaggero, Vm = VIANDANTI.messaggero, sella = !!w.cavallo;
    const dK = Math.hypot(K.x - w.x, K.z - w.z), fermo = sella ? Vm.fermoCavallo : Vm.fermo;
    let v = 0;
    if (M.fase === 'strada') {
      const t = M.tappe[M.i], verso = t.s1 > t.s0 ? 1 : -1;
      w.rotta = t.rotta; w.verso = verso;
      v = sella && dK > Vm.rallenta ? Vm.velCavallo : Vm.vel;
      puntoRotta(t.rotta, w.s, _q);
      w.s += verso * v * dt * _q.k;
      if ((w.s - t.s1) * verso >= 0) {
        if (M.i < M.tappe.length - 1) { const n = M.tappe[++M.i]; w.s = n.s0; }
        else { w.s = t.s1; M.fase = 'campo'; }
      }
      if (dK < 15) M.fase = 'campo';                      // il cavaliere è già lì: gli va incontro dritto
      if (M.fase === 'campo') { M.discesa = { x: w.x, z: w.z, rotta: w.rotta, s: w.s }; w.fuori = true; }
    } else if (M.fase === 'campo' || M.fase === 'attesa') {
      w.guarda = K;
      if (dK > (M.fase === 'attesa' ? Vm.segue : fermo + 0.1)) {
        M.fase = 'campo';
        v = sella ? Vm.campoCavallo : Vm.campo;
        const k = Math.min(v * dt, dK - fermo) / dK;
        w.x += (K.x - w.x) * k; w.z += (K.z - w.z) * k;
      } else M.fase = 'attesa';
    } else if (M.fase === 'ritorno') {
      w.guarda = null;
      const D = M.discesa, dx = D.x - w.x, dz = D.z - w.z, d = Math.hypot(dx, dz);
      v = sella ? Vm.campoCavallo : Vm.campo;
      if (d < 0.5) {                                     // di nuovo sulla strada: un viandante come gli altri
        w.fuori = false; w.messaggero = null; w.rotta = D.rotta; w.s = D.s; w.verso = rndVia() < 0.5 ? 1 : -1;
        w.lato = 0; w.importante = false;
      } else {
        const k = Math.min(1, v * dt / d);
        w.x += dx * k; w.z += dz * k; w.fx = dx / d; w.fz = dz / d;
      }
    }
    w.v = v; w.attende = M?.fase === 'attesa';
    w.fermo = v < 0.05 ? w.fermo + dt : 0;
    w.persona.update(dt, { modo: !sella && v > 0.1 ? 'cammina' : 'fermo', velocita: v });
  }

  /** Il messaggero: nasce sulla strada a 150–300 m di cammino dal cavaliere (vedi carri.messaggero). */
  function nasceMessaggero({ x, z, aCavallo = false, nome = 'Un messaggero', veste = null }) {
    if (!ctx?.centro) return null;
    const c = ctx.centro, Vm = VIANDANTI.messaggero, kx = x + c.x, kz = z + c.z;
    // Il punto di strada più vicino al cavaliere
    let T = null;
    for (const r of rotteVicine(kx, kz, Vm.cerca)) {
      for (let s = 0; s <= r.L; s += 10) {
        puntoRotta(r, s, _p);
        const d = Math.hypot(_p.x - kx, _p.z - kz);
        if (d < Vm.cerca && (!T || d < T.d)) T = { rotta: r, s, d };
      }
    }
    if (!T) return null;
    const tappe = stradaVerso(T, Vm.da + rndVia() * (Vm.a - Vm.da));
    if (!tappe) return null;
    // Una persona libera (in sella: una di quelle sedute dei cavalieri); se non ce n'è, il viandante più lontano lascia
    const pool = aCavallo ? libereCav.capo : liberiVia;
    let persona = pool.find((p) => !p.usata);
    if (!persona && !aCavallo) {
      const via = viandanti.filter((q) => !q.messaggero && !q.importante)
        .sort((a, b) => Math.hypot(b.x - kx, b.z - kz) - Math.hypot(a.x - kx, a.z - kz))[0];
      if (via) { muoreViandante(via); persona = via.persona; }
    }
    if (!persona) return null;
    persona.usata = true;
    const t0 = tappe[0];
    puntoRotta(t0.rotta, t0.s0, _p);
    const w = { tipo: 'messaggero', P: { nome, riga: '…', vel: Vm.vel }, persona, rotta: t0.rotta, s: t0.s0,
      verso: t0.s1 > t0.s0 ? 1 : -1, vNom: Vm.vel, v: 0, lato: 0, fermo: 0, x: _p.x, z: _p.z, h: 0, fx: 0, fz: 1,
      nascosto: false, importante: true, messaggero: { fase: 'strada', tappe, i: 0, aCavallo: !!aCavallo } };
    if (veste) { w.vesteDiPrima = persona.veste.clone(); persona.veste.set(veste); }
    if (aCavallo) {
      const m = MANTELLI.cavallo[Math.floor(rndVia() * MANTELLI.cavallo.length)];
      w.cavallo = { specie: 'cavallo', scala: 1.05, mantello: new THREE.Color(m[0]), crini: new THREE.Color(m[1]),
        stoffa: new THREE.Color(veste ?? '#6a2a22'), finimenti: 1, fase: 0, x: _p.x, z: _p.z, h: 0, dir: 0, beccheggio: 0 };
    }
    viandanti.push(w);
    return 'v' + persona.object.id;
  }

  // ─── Cavalieri sulle strade ──────────────────────────────────────────────────────────────────────────────────
  // Politica letta da main.js (le casate di oggi: vistaCronaca), solo quando si campionano le strade o nasce un gruppo.
  let politica = () => null, giornoDi = () => 0;
  const celle = new Map();               // chiave dello stemma → cella dell'atlante
  let erranti = null;                    // stemmi minori dei cavalieri erranti (nuovoBlasone, diversi da quelli delle casate)
  let campiCav = null, tCav = 0, inizialeCav = true, contaCav = 0, provaCav = null;
  const rndCav = (() => { let x = (seme ^ 0x2c1b3c6d) >>> 0 || 1; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; })();

  /** Cella dell'atlante per lo stemma `b` (dipinta la prima volta; al caricamento ci sono già tutte). */
  function cellaDi(b) {
    if (!b || !tela) return 0;
    if (!celle.has(b.chiave)) {
      const i = celle.size % (ATLANTE.colonne * ATLANTE.righe);
      celle.set(b.chiave, i);
      dipingiCella(tela, i, b);
      mScudi.material.map.needsUpdate = true;
    }
    return celle.get(b.chiave);
  }

  // Knight è un globale degli script classici (non sta su globalThis): si legge per nome, se c'è
  const stemmaGiocatore = () => (typeof Knight !== 'undefined' ? Knight.stemma?.chiave ?? null : null);

  /** Al caricamento: gli stemmi delle casate e dei cavalieri erranti nell'atlante (nessuna tela dipinta durante il gioco). */
  function preparaStemmi() {
    const P = politica();
    if (!P) return;
    // Diversi da casate, città, ordini e dallo stemma del giocatore (consiglio di G3)
    const usati = new Set([...P.casate, ...(P.citta ?? []), ...(P.ordini ?? [])].map((x) => x.blasone?.chiave)
      .concat(stemmaGiocatore()).filter(Boolean));
    if (!erranti) {
      erranti = [];
      for (let i = 0; i < CAVALIERI.stemmiErranti; i++) erranti.push(nuovoBlasone(`${seme}:errante:${i}`, { usati }));
    }
    for (const c of P.casate) if (c.blasone) cellaDi(c.blasone);
    for (const b of erranti) cellaDi(b);
  }

  /** Il borgo (rocca, borgo o città) più vicino al punto entro 2,5 km, o null. */
  const borgoVicino = (x, z) => {
    let best = null, d0 = VIANDANTI.borgo.raggio;
    for (const c of centri) {
      if (c.tipo !== 'borgo' || Math.abs(c.x - x) > d0 || Math.abs(c.z - z) > d0) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < d0) { d0 = d; best = c; }
    }
    return best;
  };

  /**
   * Punti di strada entro `vivi` m dal cavaliere con i gruppi attesi lì per genere (CAVALIERI.tipi), rifatti ogni 300 m
   * o quando cambia il giorno della cronaca. Il contesto di ogni punto: casata delle terre, guerre, confine, borgo vicino.
   */
  function campionaCavalieri(kx, kz) {
    const P = politica();
    const giorno = giornoDi() | 0;
    // La vista delle casate si rifà dopo ogni giro della cronaca: con una vista nuova si ricampiona (niente dati vecchi)
    if (campiCav && campiCav.giorno === giorno && campiCav.vista === P && Math.hypot(campiCav.x - kx, campiCav.z - kz) < 300) return campiCav;
    const R = CAVALIERI.vivi, passo = CAVALIERI.passoCampioni, K = CAVALIERI.tipi, punti = [];
    const atteso = Object.fromEntries(Object.keys(K).map((g) => [g, 0]));
    const D = CAVALIERI.confine;
    for (const r of rotteVicine(kx, kz, R)) {
      for (let s = 0; s <= r.L;) {
        puntoRotta(r, s, _p);
        const d = Math.hypot(_p.x - kx, _p.z - kz);
        if (d > R) { s += Math.max(passo, (d - R) * 0.8); continue; }
        const km = passo / _p.k / 1000, x = _p.x, z = _p.z;
        const casata = P?.casataDi?.(x, z) ?? null;
        const guerre = casata ? P.inGuerra?.(casata.id) ?? [] : [];
        const id = casata?.id ?? null;
        const confine = !!P && [[D, 0], [-D, 0], [0, D], [0, -D]].some(([dx, dz]) => (P.casataDi(x + dx, z + dz)?.id ?? null) !== id);
        const { dove } = densitaViandanti(centri, r.classe, x, z);
        const borgo = dove === 'borgo' ? borgoVicino(x, z) : null;
        const w = {};
        for (const [g, T] of Object.entries(K)) {
          let f = T.per / 10 * km * (T[dove] ?? 1);
          if (g === 'pattuglia' || g === 'messo') f *= casata ? (guerre.length ? T.guerra : 1) * (confine ? T.confine ?? 1 : 1) : 0;
          else if (g === 'nemici') {
            f *= guerre.length ? (confine ? T.confine : 1) : 0;
            const assedio = guerre.find((q) => q.assedio && P.luogoRocca?.(q.assedio.rocca));
            const ra = assedio ? P.luogoRocca(assedio.assedio.rocca) : null;
            if (ra && Math.hypot(ra.x - x, ra.z - z) < 2500) f *= T.assedio;
          } else if (g === 'signore') {
            // Vicino al suo borgo: il borgo è della casata che tiene queste terre
            const sua = borgo && casata && (P.perLuogo?.(borgo.id)?.id ?? casata.id) === casata.id;
            f *= sua ? 1 : 0;
          }
          w[g] = f;
          atteso[g] += f;
        }
        punti.push({ rotta: r, s, x, z, d, w, casata, guerre, borgo });
        s += passo;
      }
    }
    campiCav = { x: kx, z: kz, giorno, vista: P, punti, atteso };
    return campiCav;
  }

  /** Un gruppo nasce nel punto `q`: composizione, stemmi e colori dal genere e dalla politica del punto. */
  function nasceCavalcata(q, genere, t) {
    const T = CAVALIERI.tipi[genere], P = politica();
    let casata = q.casata, nemica = null;
    if (genere === 'nemici') {
      const w = q.guerre[Math.floor(rndCav() * q.guerre.length)];
      // Il nemico è il lato opposto; il blasone è quello del capo (w.a[0] o w.b[0]); niente casate estinte
      const contro = w ? (w.a.includes(casata.id) ? w.b : w.a) : [];
      nemica = P?.perId?.get(contro[0]) ?? null;
      if (!nemica || nemica.viva === false) return null;
      casata = nemica;
    }
    if (genere === 'signore' && q.borgo) casata = P?.perLuogo?.(q.borgo.id) ?? casata;
    // Un errante non porta mai lo stemma che il giocatore ha scelto dopo il caricamento
    const liberi = (erranti ?? []).filter((b) => b.chiave !== stemmaGiocatore());
    const blasone = genere === 'errante' ? liberi[Math.floor(rndCav() * liberi.length)] ?? null : casata?.blasone ?? null;
    let n = T.n[0] + Math.floor(rndCav() * (T.n[1] - T.n[0] + 1));
    const scudiero = genere === 'errante' && rndCav() < T.scudiero;
    if (scudiero) n = 2;
    const inGuerra = genere === 'messo' && q.guerre.length > 0;
    const vel = (inGuerra ? T.velGuerra : T.vel) * (0.94 + 0.12 * rndCav());
    const v = nasce({ id: `k${++contaCav}`, tipo: 'cavalcata', rotta: q.rotta, s: q.s, verso: rndCav() < 0.5 ? 1 : -1, vel, n,
      tPartenza: t, seme: (rndCav() * 2 ** 31) | 0, libero: true, livrea: blasone ? SMALTI[blasone.campo] : LIVREE[0] });
    v.genere = genere; v.casata = genere === 'errante' ? null : casata?.id ?? null; v.blasone = blasone; v.v = vel;
    v.andatura = vel > 4.3 ? 2 : vel > 2.4 ? 1 : 0;
    const cella = cellaDi(blasone);
    const campo = blasone ? SMALTI[blasone.campo] : '#6e5a40';
    v.animali.forEach((a, i) => {
      a.off = 1.25 + i * CAVALIERI.fila;
      // Il signore, lo scudiero e il messo senza elmo né lancia; l'errante e gli armati con elmo, lancia e scudo
      const capo = (genere === 'signore' && i === 0) || (scudiero && i === 1) || genere === 'messo';
      const p = (capo ? libereCav.capo : libereCav.armati).find((x) => !x.usata);
      if (!p) return;
      p.usata = true; p.object.visible = false;
      p.veste.set(scudiero && i === 1 ? VESTI[Math.floor(rndCav() * VESTI.length)] : campo);
      if (scudiero && i === 1) a.stoffa = new THREE.Color(TELA);
      v.persone.push({ p, su: a, scudo: genere !== 'messo' && !(scudiero && i === 1) ? cella : -1 });
    });
    v.asse = v.animali.at(-1).off;
    return v;
  }

  /** Nascite dei gruppi secondo la densità attesa (ogni `controllo` s): in media, vivi quanti la densità vuole. */
  function leggiCavalieri(t, ora, kx, kz) {
    if (!politica()) return;
    const C = campionaCavalieri(kx, kz);
    const quanti = () => vivi.filter((v) => v.tipo === 'cavalcata').length;
    const nasceGenere = (g) => {
      let u = rndCav() * C.atteso[g], q = null;
      for (const pt of C.punti) { u -= pt.w[g]; if (u <= 0) { q = pt; break; } }
      if (!q || (!inizialeCav && q.d < CAVALIERI.comparsa)) return null;
      return nasceCavalcata(q, g, t);
    };
    if (provaCav) {                        // prova dalla barra degli indirizzi: un gruppo di quel genere vicino al cavaliere
      const g = provaCav; provaCav = null;
      if (C.punti.length) {
        const q = C.punti.filter((p) => p.d > 60).sort((a, b) => a.d - b.d)[0];
        const P = politica();
        if (q && g === 'nemici' && !q.guerre.length) q.guerre = (P?.casate ?? []).filter((c) => c.id !== q.casata?.id).slice(0, 1).map((c) => ({ a: [q.casata?.id], b: [c.id] }));
        if (q && (q.casata || g === 'errante')) nasceCavalcata(q, g, t);
      }
    }
    for (const [g, T] of Object.entries(CAVALIERI.tipi)) {
      const presenza = presenzaDelGiorno(ora, T.notte);
      const atteso = C.atteso[g] * presenza;
      if (atteso <= 0 || quanti() >= CAVALIERI.massimo) continue;
      if (inizialeCav) {                   // al caricamento: già per strada, quanti ne vuole la densità
        let k = Math.floor(atteso) + (rndCav() < atteso % 1 ? 1 : 0);
        while (k-- > 0 && quanti() < CAVALIERI.massimo) nasceGenere(g);
        continue;
      }
      // Durante il gioco: nascite a ritmo tale che in media ne siano vivi `atteso` (vita ≈ 1,4 × raggio / velocità)
      const vita = 1.4 * CAVALIERI.vivi / T.vel;
      if (rndCav() < atteso * CAVALIERI.controllo / vita) nasceGenere(g);
    }
    inizialeCav = false;
  }

  const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4(), _qt = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const _v = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const frustum = new THREE.Frustum(), _sfera = new THREE.Sphere(), _pm = new THREE.Matrix4();

  /** Pone un animale nel suo punto: direzione della strada, beccheggio dalla quota davanti e dietro. */
  function poniAnimale(v, a, dietro) {
    const lato = a.lato ?? 0;
    puntoDi(v, dietro, _p, lato);
    a.x = _p.x; a.z = _p.z; a.h = _p.h; a.fx = _p.fx; a.fz = _p.fz;
    const hA = puntoDi(v, dietro - 0.6 * a.scala, _q, lato).h;
    const hP = puntoDi(v, dietro + 0.6 * a.scala, _q, lato).h;
    a.beccheggio = Math.atan2(hA - hP, 1.2 * a.scala);
    a.dir = Math.atan2(a.fx, a.fz);
  }

  function matriceAnimale(a, c) {
    _e.set(-a.beccheggio, a.dir, 0);
    _qt.setFromEuler(_e);
    const mulo = a.specie === 'mulo' || a.specie === 'asino';
    _s.set(a.scala * (mulo ? 0.9 : 1), a.scala, a.scala * (mulo ? 0.95 : 1));
    _m.compose(_v.set(a.x - c.x, a.h, a.z - c.z), _qt, _s);
    return _m;
  }

  /**
   * Un fotogramma: movimento, fermate, nascite e morti, poi le istanze delle mesh.
   * @param {number} dt s (0 in pausa o nel percorso di prova: tutto fermo)
   * @param {{ tempo:number, ora:number, cavaliere:{x,z}, cavallo?:{x,z}|null, camera:THREE.Camera, centro:{x,z} }} s
   *   cavaliere e cavallo in coordinate locali del blocco; tempo in s di Scena (calendario / rapporto del tempo)
   */
  function update(dt, s) {
    if (!ctx) return;
    const c = s.centro;
    ctx.centro = c;
    const kx = s.cavaliere.x + c.x, kz = s.cavaliere.z + c.z;
    // Salto del tempo (riposo, sonno): i veicoli vivi tornano all'orario, che li rimette dove devono essere. I salti brevi
    // (parlare, contrattare: pochi minuti di gioco) no: i veicoli restano dove sono, con un po' di ritardo in più.
    if (tPrec != null && Math.abs(s.tempo - tPrec - dt) > CARRI.saltoTempo) {
      for (const v of [...vivi]) if (!v.trattenuto) muore(v);   // il veicolo scortato resta dov'è
      for (const w of [...viandanti]) if (!w.messaggero) muoreViandante(w);   // il messaggero aspetta il cavaliere
      iniziale = true; inizialeVia = true; inizialeCav = true;
    }
    tPrec = s.tempo;
    ultimoK = { x: kx, z: kz };
    for (const v of vivi) if (v.riponi) { v.riponi = false; riponiCorteo(v, kx, kz); }
    if ((tControllo -= dt) <= 0 || iniziale) {
      tControllo = CARRI.controllo;
      for (const v of [...vivi]) {
        puntoDi(v, 0, _p);
        if (!v.trattenuto && Math.hypot(_p.x - kx, _p.z - kz) > CARRI.vivi + 100) muore(v);
      }
      leggiOrario(s.tempo, s.ora, kx, kz);
    }
    if ((tCav -= dt) <= 0 || inizialeCav || provaCav) {
      tCav = CAVALIERI.controllo;
      const t0 = performance.now();
      leggiCavalieri(s.tempo, s.ora, kx, kz);
      stat.msCav = Math.max(stat.msCav ?? 0, performance.now() - t0);
    }
    const mobili = [{ x: kx, z: kz, r: 0.45 }];
    if (s.cavallo) mobili.push({ x: s.cavallo.x + c.x, z: s.cavallo.z + c.z, r: 1.05 });

    stat.fermi = 0;
    for (const v of [...vivi]) {
      v.partito = s.tempo - v.partenza;
      puntoDi(v, 0, _p);
      v.fx0 = _p.fx; v.fz0 = _p.fz;
      // Lontano dal cavaliere: solo il movimento lungo la strada (niente pose, sagome né fermate)
      const lontano = Math.hypot(_p.x - kx, _p.z - kz) > CARRI.disegno + 150;
      if (dt > 0) {
        // Velocità: pendenza sotto il primo animale, fermata se la strada è sbarrata
        const h0 = _p.h, h1 = puntoDi(v, -3, _q).h, g = (h1 - h0) / 3;
        const blocco = !lontano && !v.nascosto ? sbarrato(v, mobili) : false;
        // I cavalieri passano i veicoli lenti verso il centro della strada (CAVALIERI.sorpasso); fermi solo davanti al
        // cavaliere, o se anche spostati la strada resta chiusa
        // (il veicolo di una scorta no: il cavaliere gli sta accanto apposta; lo ferma solo se gli sbarra la strada)
        v.attende = !lontano && !v.nascosto && !v.trattenuto && cavaliereAccanto(v, kx, kz);
        let ferma = !!blocco || v.attende;
        if (v.tipo === 'cavalcata' && blocco === 'veicolo' && !v.attende) {
          if (!(v.sorpasso > 0)) v.sorpasso = 6;
          ferma = Math.abs((v.scarto ?? 0) - CAVALIERI.sorpasso.scarto) < 0.1;
        }
        const voluta = ferma ? 0 : v.vNom * 1.08 * fattorePendenza(g) * (v.sorpasso > 0 && blocco ? 0.5 : 1);
        const acc = voluta > v.v ? CARRI.accelerazione : v.tipo === 'cavalcata' ? CARRI.frenataCavalli : CARRI.frenata;
        v.v += clamp(voluta - v.v, -acc * dt, acc * dt);
        if (v.v < 0.01 && voluta === 0) v.v = 0;
        v.fermo = v.v < 0.05 ? v.fermo + dt : 0;
        if (v.fermo > 0) stat.fermi++;
        const ds = v.v * dt;
        puntoRotta(v.rotta, v.s, _q);
        v.s += v.verso * ds * _q.k;
        if (v.prec && Math.abs(v.s - (v.ingresso ?? (v.verso > 0 ? 0 : v.rotta.L))) > 40) v.prec = null;   // il treno ha passato l'incrocio
        if (v.itinerario) { if (avanzaTappa(v)) continue; }
        else if (v.s < 0 || v.s > v.rotta.L) { capolinea(v); if (!vivi.includes(v)) continue; }
        v.ruote += ds / v.T.ruota;
        // Andatura dei cavalieri dalla velocità (con un margine, per non cambiare a ogni passo): falcata del ciclo in m
        if (v.tipo === 'cavalcata') v.andatura = v.v > (v.andatura === 2 ? 3.9 : 4.3) ? 2 : v.v > (v.andatura >= 1 ? 2.1 : 2.4) ? 1 : 0;
        const falcata = v.tipo === 'cavalcata' ? [1.5, 2.6, 3.4][v.andatura] : 1.5;
        for (const a of v.animali) a.fase += ds / ((a.specie === 'bue' ? 1.2 : falcata) * a.scala);
        if (v.scorta) v.scorta.fase += ds / 1.5;
        for (const q of v.persone) q.p.update(dt, { modo: q.a && v.v > 0.1 ? 'cammina' : 'fermo', velocita: v.v });
      }
      if (lontano) {
        puntoDi(v, 0, _p);
        v.cassa = { x: _p.x, z: _p.z, h: _p.h, fx: _p.fx, fz: _p.fz, beccheggio: 0, dir: 0 };
        v.cerchi.length = 0;
        v.lontano = true;
        continue;
      }
      v.lontano = false;
      // Incrocio su una carrareccia (stretta: i carri vanno quasi al centro): chi incrocia un veicolo in senso opposto
      // entro 25 m si sposta verso il bordo finché non è passato, poi torna. Sulla maestra c'è posto per tutti e due.
      if (dt > 0) {
        let voluto = 0, rapido = 0.6;
        if (v.sorpasso > 0) {
          v.sorpasso -= dt;
          voluto = CAVALIERI.sorpasso.scarto; rapido = CAVALIERI.sorpasso.rapido;
        } else if (v.rotta.classe !== 'maestra') {
          for (const w of vivi) {
            if (w === v || w.lontano || w.fx0 * v.fx0 + w.fz0 * v.fz0 > -0.3) continue;
            if (!(Math.hypot(w.animali[0].x - v.animali[0].x, w.animali[0].z - v.animali[0].z) <= 25)) continue;
            voluto = Math.max(0, 2.25 - v.T.mezza - 0.05 - Math.max(0, limiteCorsia(v.rotta) - v.T.mezza));
            break;
          }
        }
        v.scarto = (v.scarto ?? 0) + clamp(voluto - (v.scarto ?? 0), -rapido * dt, rapido * dt);
      }
      // Pose (anche da fermi: il blocco cambia, la quota del suolo con lui)
      for (const a of v.animali) poniAnimale(v, a, a.off);
      if (v.scorta) poniAnimale(v, v.scorta, v.scorta.off);
      if (v.tipo === 'cavalcata') {
        // Nessuna cassa: il riferimento (inquadratura, vicini) è il cavallo a metà della colonna
        const a = v.animali[v.animali.length >> 1];
        v.cassa = { x: a.x, z: a.z, h: a.h, fx: a.fx, fz: a.fz, beccheggio: 0, dir: a.dir };
        v.nascosto = !!ctx.coperto && ctx.coperto(a.x - c.x, a.z - c.z) > 0.5;
        v.cerchi.length = 0;
        for (const b of v.animali) v.cerchi.push({ x: b.x, z: b.z, r: 0.5 * b.scala, fx: b.fx, fz: b.fz, lungo: 0.6 * b.scala });
        continue;
      }
      const anteriore = puntoDi(v, v.asse, { x: 0, z: 0, h: 0 });
      if (v.tipo === 'buoi') {
        // Due ruote: il pianale poggia sull'asse, il timone va al giogo sui colli della coppia
        const [a, b] = v.animali, sc = (a.scala + b.scala) / 2;
        const gx = (a.x + b.x) / 2 + a.fx * BUE.giogo.z * sc, gz = (a.z + b.z) / 2 + a.fz * BUE.giogo.z * sc;
        const yAtt = (a.h + b.h) / 2 + BUE.giogo.y * sc;
        const dx = gx - anteriore.x, dz = gz - anteriore.z, dist = Math.hypot(dx, dz) || 1;
        v.cassa = { x: anteriore.x, z: anteriore.z, h: anteriore.h, fx: dx / dist, fz: dz / dist,
          beccheggio: Math.atan2(yAtt - anteriore.h, dist) - Math.atan2(PLAUSTRO.giogo.y, PLAUSTRO.giogo.z), dir: Math.atan2(dx, dz) };
      } else if (v.tipo === 'carretto') {
        // Due ruote: la cassa poggia sull'asse e le stanghe sul mulo
        const a = v.animali[0];
        const yAtt = a.h + 0.95 * a.scala, yAsse = anteriore.h + v.T.ruota;
        const dx = a.x - anteriore.x, dz = a.z - anteriore.z, dist = Math.hypot(dx, dz) || 1;
        v.cassa = { x: anteriore.x, z: anteriore.z, h: anteriore.h,
          fx: dx / dist, fz: dz / dist, beccheggio: Math.atan2(yAtt - yAsse - 0.2, dist), dir: Math.atan2(dx, dz) };
      } else {
        const post = puntoDi(v, v.asse + v.T.interasse, { x: 0, z: 0, h: 0 });
        const dx = anteriore.x - post.x, dz = anteriore.z - post.z, dist = Math.hypot(dx, dz) || 1;
        v.cassa = { x: (anteriore.x + post.x) / 2, z: (anteriore.z + post.z) / 2, h: (anteriore.h + post.h) / 2,
          fx: dx / dist, fz: dz / dist, beccheggio: Math.atan2(anteriore.h - post.h, dist), dir: Math.atan2(dx, dz) };
      }
      // Persone a piedi accanto alla testa del primo animale
      for (const q of v.persone) {
        if (!q.a) continue;
        const a = v.animali[0];
        q.x = a.x + a.fx * q.a.avanti + a.fz * q.a.lato;
        q.z = a.z + a.fz * q.a.avanti - a.fx * q.a.lato;
      }
      // Dentro un villaggio la strada è tagliata dalle case: il veicolo passa tra le vie, non si vede
      v.nascosto = !!ctx.coperto && ctx.coperto(v.cassa.x - c.x, v.cassa.z - c.z) > 0.5;
      sagome(v);
    }
    // Viandanti: densità ogni `controllo` s, poi passo e posa di ciascuno
    if ((tVia -= dt) <= 0 || inizialeVia) { tVia = VIANDANTI.controllo; leggiDensita(s.ora, kx, kz); }
    for (const w of [...viandanti]) {
      if (dt > 0) muoviViandante(w, dt, mobili);
      if (!viandanti.includes(w)) continue;
      poniViandante(w);
      w.nascosto = !!ctx.coperto && ctx.coperto(w.x - c.x, w.z - c.z) > 0.5;
    }
    disegna(s);
    stat.vivi = vivi.length;
    stat.viandanti = viandanti.length;
  }

  /** Riempie le istanze con i veicoli visibili (entro `disegno` m dalla camera e nell'inquadratura). */
  function disegna(s) {
    const c = s.centro, cam = s.camera;
    _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(_pm);
    let nr = 0, np = 0, nc = 0, ns = 0;
    for (const k in branchi) branchi[k].n = 0;
    const nCasse = { carrozza: 0, carro: 0, carretto: 0, buoi: 0 };
    stat.disegnati = 0; stat.persone = 0;
    for (const p of tutte) p.object.visible = false;
    for (const v of vivi) {
      const cx = v.cassa.x - c.x, cz = v.cassa.z - c.z;
      const vicino = Math.hypot(cx - cam.position.x, cz - cam.position.z) < CARRI.disegno;
      _sfera.center.set(cx, v.cassa.h + 1, cz); _sfera.radius = 6 + v.animali.length * 2.7;
      if (v.lontano || v.nascosto || !vicino || !frustum.intersectsSphere(_sfera)) continue;
      stat.disegnati++;
      // Animali
      for (const a of [...v.animali, ...(v.scorta ? [v.scorta] : [])]) {
        const B = branchi[a.specie === 'bue' ? 'bue' : 'cavallo'], k = B.n;
        if (k >= B.mesh.instanceMatrix.count) continue;
        matriceAnimale(a, c).toArray(B.mesh.instanceMatrix.array, k * 16);
        a.mantello.toArray(B.iMant.array, k * 3);
        a.crini.toArray(B.iCrin.array, k * 3);
        (a.stoffa ?? v.livrea).toArray(B.iStof.array, k * 3);
        B.iMoto.array[k * 4] = a.fase;
        B.iMoto.array[k * 4 + 1] = clamp(v.v / 0.5, 0, 1);
        B.iMoto.array[k * 4 + 2] = (a.specie === 'mulo' || a.specie === 'asino' ? 1 : 0) + 2 * (v.andatura ?? 0);
        B.iMoto.array[k * 4 + 3] = a.finimenti;
        B.n++;
      }
      if (v.tipo === 'cavalcata') { ns = cavalieriInSella(v, c, ns); continue; }
      // Cassa
      const K = v.cassa, mC = mCasse[v.tipo];
      _e.set(-K.beccheggio, K.dir, 0);
      _qt.setFromEuler(_e);
      _m2.compose(_v.set(K.x - c.x, K.h, K.z - c.z), _qt, _s.set(1, 1, 1));
      _m2.toArray(mC.instanceMatrix.array, nCasse[v.tipo] * 16);
      v.tinta.toArray(mC.instanceColor.array, nCasse[v.tipo] * 3);
      nCasse[v.tipo]++;
      // Ruote nel sistema della cassa
      const T = v.T, R = T.ruota;
      const assi = v.tipo === 'carretto' || v.tipo === 'buoi' ? [0] : [T.interasse / 2, -T.interasse / 2];
      const piene = v.tipo === 'buoi', mR = piene ? mRuotePiene : mRuote;
      for (const zA of assi) {
        for (const sx of [-1, 1]) {
          _m.multiplyMatrices(_m2, _m3.makeTranslation(T.carreggiata * sx, R, zA));
          _m.multiply(_m3.makeRotationX(v.ruote));
          _m.scale(_s.set(R, R, R));
          _m.toArray(mR.instanceMatrix.array, (piene ? np++ : nr++) * 16);
        }
      }
      // Tirelle: dal collare di ogni animale a quello dell'animale dietro, dall'ultimo al bilancino in punta al timone
      // (il carretto ha le stanghe, nella sua geometria)
      const A = v.tipo === 'buoi' ? [] : v.animali;   // i buoi tirano col giogo, nella geometria del plaustro
      for (let i = 0; i < A.length; i++) {
        if (i + 1 === A.length && v.tipo === 'carretto') break;
        for (const sx of [-1, 1]) {
          if (nc >= mCorde.instanceMatrix.count) break;
          puntoCollare(A[i], sx, c, _a);
          if (i + 1 < A.length) puntoCollare(A[i + 1], sx, c, _b);
          else _b.set(0.36 * sx, R - 0.05, T.interasse / 2 + TIMONE[v.tipo]).applyMatrix4(_m2);
          corda(_a, _b, mCorde, nc++);
        }
      }
      // Persone
      for (const q of v.persone) {
        const o = q.p.object;
        o.visible = true;
        stat.persone++;
        if (q.a) {
          o.position.set(q.x - c.x, ctx.altezza(q.x, q.z), q.z - c.z);
          if (!Number.isFinite(o.position.y)) o.position.y = v.animali[0].h;
          o.rotation.set(0, v.animali[0].dir, 0);
        } else {
          const a = q.su;
          // In sella: l'anca ~8 cm sopra il seggio della sella (come il cavaliere in cavallo3d.js)
          const Ma = matriceAnimale(a, c);              // prima la matrice: usa _v al suo interno
          _v.set(0, 1.44, 0.02).applyMatrix4(Ma);
          o.position.set(_v.x, _v.y - 0.9 * q.p.altezza, _v.z);
          o.rotation.set(0, a.dir, 0);
        }
      }
    }
    // Viandanti (nella stessa mesh delle persone: nessuna chiamata in più)
    stat.viandantiVisti = 0;
    for (const w of viandanti) {
      const lx = w.x - c.x, lz = w.z - c.z;
      if (w.nascosto || Math.hypot(lx - cam.position.x, lz - cam.position.z) > VIANDANTI.disegno) continue;
      _sfera.center.set(lx, w.h + 1, lz); _sfera.radius = 1.2;
      if (!frustum.intersectsSphere(_sfera)) continue;
      const o = w.persona.object;
      o.visible = true;
      o.position.set(lx, w.h, lz);
      o.rotation.set(0, w.guarda ? Math.atan2(w.guarda.x - w.x, w.guarda.z - w.z) : Math.atan2(w.fx, w.fz), 0);
      const a = w.cavallo;
      if (a) {                                           // il messaggero a cavallo: cavallo e persona in sella
        const B = branchi.cavallo, k = B.n;
        if (k < B.mesh.instanceMatrix.count) {
          const Ma = matriceAnimale(a, c);
          Ma.toArray(B.mesh.instanceMatrix.array, k * 16);
          _v.set(0, 1.44, 0.02).applyMatrix4(Ma);
          o.position.set(_v.x, _v.y - 0.9 * w.persona.altezza, _v.z);
          o.rotation.set(0, a.dir, 0);
          a.mantello.toArray(B.iMant.array, k * 3); a.crini.toArray(B.iCrin.array, k * 3); a.stoffa.toArray(B.iStof.array, k * 3);
          B.iMoto.array.set([a.fase, clamp(w.v / 0.5, 0, 1), 2 * (w.v > 2.4 ? 1 : 0), 1], k * 4);
          B.n++;
        }
      }
      stat.viandantiVisti++;
    }
    mRuote.count = nr; mRuotePiene.count = np; mCorde.count = nc;
    mScudi.count = ns; mScudi.visible = ns > 0; mScudi.instanceMatrix.needsUpdate = true; iCella.needsUpdate = true;
    for (const t in mCasse) { mCasse[t].count = nCasse[t]; mCasse[t].instanceMatrix.needsUpdate = true; mCasse[t].instanceColor.needsUpdate = true; }
    for (const m of [mRuote, mRuotePiene, mCorde]) m.instanceMatrix.needsUpdate = true;
    stat.animali = 0;
    for (const k in branchi) {
      const B = branchi[k];
      B.mesh.count = B.n;
      B.mesh.instanceMatrix.needsUpdate = true;
      for (const a of [B.iMant, B.iCrin, B.iStof, B.iMoto]) a.needsUpdate = true;
      stat.animali += B.n;
    }
  }

  /**
   * Cavalieri di un gruppo in sella, con lo scudo sul fianco sinistro (lo stemma verso fuori). Al trotto e al galoppo la
   * persona sobbalza appena. Restituisce il numero di scudi riempiti.
   */
  function cavalieriInSella(v, c, ns) {
    for (const q of v.persone) {
      const a = q.su, o = q.p.object;
      o.visible = true;
      stat.persone++;
      const Ma = matriceAnimale(a, c);
      _v.set(0, 1.44, 0.02).applyMatrix4(Ma);
      const salto = v.andatura ? 0.035 * Math.abs(Math.sin(Math.PI * 2 * a.fase)) : 0;
      o.position.set(_v.x, _v.y - 0.9 * q.p.altezza + salto, _v.z);
      o.rotation.set(0, a.dir, 0);
      if (q.scudo < 0 || ns >= nScudi) continue;
      // Scudo: al braccio sinistro (+X del cavallo), un poco inclinato in avanti, punta in basso
      _m.copy(Ma).multiply(_m3.makeTranslation(0.34, 1.86 + salto, 0.05));
      _m.multiply(_m3.makeRotationY(Math.PI / 2 - 0.12)).multiply(_m2.makeRotationX(-0.1));
      _m.toArray(mScudi.instanceMatrix.array, ns * 16);
      const i = q.scudo, { colonne, righe } = ATLANTE;
      iCella.array[ns * 2] = i % colonne;
      iCella.array[ns * 2 + 1] = righe - 1 - Math.floor(i / colonne);
      ns++;
    }
    return ns;
  }

  /** Attacco della tirella al collare di un animale, lato sx (in coordinate locali del blocco). */
  function puntoCollare(a, sx, c, out) {
    return out.set(0.3 * sx, 1.18, 0.5).applyMatrix4(matriceAnimale(a, c));
  }

  const _z = new THREE.Vector3(0, 0, 1);
  function corda(A, B, mesh, i) {
    _v.subVectors(B, A);
    const l = _v.length();
    _qt.setFromUnitVectors(_z, _v.divideScalar(l || 1));
    _m.compose(A, _qt, _s.set(0.03, 0.03, l));
    _m.toArray(mesh.instanceMatrix.array, i * 16);
  }

  return {
    object, carta,
    /**
     * Nuova Scena o cambio di blocco. `altezza(x, z)`: quota del suolo in m del MONDO (NaN fuori dal blocco: si usa la
     * quota della strada); `coperto(x, z)`: copertura dei villaggi in coordinate LOCALI. `iniziale`: la Scena non si
     * vede ancora (caricamento), i veicoli dell'orario possono nascere anche vicino.
     */
    blocco({ altezza, coperto = null, iniziale: ini = false }) {
      ctx = { altezza, coperto };
      if (ini) { iniziale = true; inizialeVia = true; inizialeCav = true; }
      preparaStemmi();
    },
    /**
     * Cavalieri sulle strade: `fn()` dà le casate di oggi (main.js: vistaCronaca, o quelle generate), `giorno()` il giorno
     * di gioco (mercati); letti solo quando nasce un gruppo o si campionano le strade. Senza, non nasce nessun gruppo.
     */
    fazioni(fn, giorno = null) {
      politica = typeof fn === 'function' ? fn : () => null;
      giornoDi = typeof giorno === 'function' ? giorno : () => 0;
      campiCav = null; preparaStemmi();
    },
    /** Prova: alla prossima lettura nasce un gruppo di quel genere (CAVALIERI.tipi) sulla strada più vicina al cavaliere. */
    provaCavalieri(genere) { if (CAVALIERI.tipi[genere]) provaCav = genere; },
    /**
     * Gruppi di cavalieri vivi (per MISSIONI e le prove), coordinate LOCALI del blocco: [{ id, genere ('pattuglia' |
     * 'messo' | 'errante' | 'nemici' | 'signore'), casata (id, null per l'errante), stemma (chiave del blasone), n,
     * x, z, fx, fz (verso di marcia), distanza (dal punto dato, se c'è), velocita, fermo, visto (disegnato) }]. `id` è
     * stabile per la sessione.
     */
    cavalieri(x = null, z = null) {
      const c = ctx?.centro;
      if (!c) return [];
      return vivi.filter((v) => v.tipo === 'cavalcata' && v.cassa).map((v) => {
        const lx = v.cassa.x - c.x, lz = v.cassa.z - c.z;
        return { id: v.id, genere: v.genere, casata: v.casata, stemma: v.blasone?.chiave ?? null, n: v.animali.length,
          x: lx, z: lz, fx: v.cassa.fx, fz: v.cassa.fz, distanza: x == null ? null : Math.hypot(lx - x, lz - z), velocita: v.v, fermo: v.fermo > 0,
          visto: !v.lontano && !v.nascosto };
      }).sort((a, b) => (a.distanza ?? 0) - (b.distanza ?? 0));
    },
    update,
    /** Collisioni semplici con il cavaliere e il cavallo (coordinate locali del blocco). */
    spingiFuori(x, z, raggio) {
      if (!ctx || !vivi.length) return null;
      const c = ctx.centro;
      if (!c) return null;
      let mosso = false;
      for (const v of vivi) {
        if (v.nascosto) continue;
        for (const s of v.cerchi) {
          const lx = s.x - c.x, lz = s.z - c.z;
          if (Math.abs(lx - x) > s.lungo + s.r + raggio || Math.abs(lz - z) > s.lungo + s.r + raggio) continue;
          const d = distanzaSagoma({ ...s, x: lx, z: lz }, x, z);
          if (d >= raggio) continue;
          // Spinto fuori lungo la normale della capsula
          const t = clamp((x - lx) * s.fx + (z - lz) * s.fz, -s.lungo, s.lungo);
          const px = lx + s.fx * t, pz = lz + s.fz * t;
          let nx = x - px, nz = z - pz;
          const l = Math.hypot(nx, nz);
          if (l < 1e-6) { nx = s.fz; nz = -s.fx; } else { nx /= l; nz /= l; }
          x = px + nx * (s.r + raggio); z = pz + nz * (s.r + raggio);
          mosso = true;
        }
      }
      for (const w of viandanti) {                       // viandanti: un cerchio a persona
        if (w.nascosto) continue;
        const lx = w.x - c.x, lz = w.z - c.z, dx = x - lx, dz = z - lz, d = Math.hypot(dx, dz), min = raggio + (w.cavallo ? 1.0 : 0.3);
        if (d >= min) continue;
        const k = d > 1e-6 ? min / d : 0;
        x = d > 1e-6 ? lx + dx * k : lx + min; z = d > 1e-6 ? lz + dz * k : z;
        mosso = true;
      }
      return mosso ? { x, z } : null;
    },
    /**
     * Il viandante più vicino davanti al cavaliere, per «E: parla» (coordinate locali), o null: { nome, riga }.
     * Come gli abitanti dei borghi (abitanti3d.js: 2,6 m, ~45°), un poco più lontano perché camminano: entro 3 m.
     */
    personaVicina(x, z, direzione) {
      if (!ctx?.centro) return null;
      const c = ctx.centro, fx = Math.sin(direzione), fz = Math.cos(direzione);
      let migliore = 3, trovato = null;
      const prova = (px, pz, dato) => {
        const dx = px - c.x - x, dz = pz - c.z - z, d = Math.hypot(dx, dz);
        if (d > migliore || d < 1e-6 || (dx * fx + dz * fz) / d < 0.7) return;
        migliore = d; trovato = dato;
      };
      for (const w of viandanti) if (!w.nascosto) prova(w.x, w.z, { w, rotta: w.rotta, verso: w.verso, s: w.s, chi: w.tipo, nome: w.P.nome, riga: w.P.riga, id: 'v' + w.persona.object.id });
      for (const v of vivi) {
        if (v.nascosto || v.lontano || v.tipo === 'cavalcata') continue;   // i cavalieri: le battute verranno con MISSIONI
        for (const q of v.persone) {
          const a = q.a ? null : q.su;
          const chi = q.a ? (v.tipo === 'buoi' ? 'bovaro' : 'carrettiere') : a === v.scorta ? 'scorta' : 'postiglione';
          const nome = { bovaro: 'Il bovaro', carrettiere: 'Il carrettiere', scorta: 'Il cavaliere di scorta', postiglione: 'Il postiglione' }[chi];
          prova(q.a ? q.x : a.x, q.a ? q.z : a.z, { rotta: v.rotta, verso: v.verso, s: v.s, chi, nome, riga: BATTUTE.colore[chi].tutte[0], id: 'c' + v.n + chi });
        }
      }
      if (!trovato) return null;
      // Il viaggio: il capo della strada verso cui va (mondo), che cosa c'è lì e quanta strada manca (m di rete)
      const r = trovato.rotta, capo = trovato.verso > 0 ? 1 : 0;
      return { nome: trovato.nome, riga: trovato.riga, chi: trovato.chi, id: trovato.id, viandante: true,
        viaggio: { x: r.capi[capo].x, z: r.capi[capo].z, meta: r.meta[capo], metri: trovato.verso > 0 ? r.L - trovato.s : trovato.s } };
    },
    /**
     * Un gesto del viandante `id` (l'id di `personaVicina`, 'v…'): 'cenno' (saluto col braccio) o 'capo' (persone3d.js,
     * persona.gesto). false se non c'è o ne sta già facendo uno.
     */
    /**
     * Viandante `id` (l'id di `personaVicina`, 'v…') importante per un incarico (sì = true): col cavaliere entro 15 m si
     * ferma, si volta verso di lui e gli va incontro lungo la strada per qualche metro (VIANDANTI.importante); con false
     * torna normale. Il gesto si chiama a parte (`gesto`). false se il viandante non c'è più.
     */
    /**
     * Il cavaliere ha parlato col viandante `id` ('v…'): se è importante, per il resto del Passo non si ferma più e non
     * gli va incontro (cammina come gli altri); al Passo dopo torna a farsi notare. false se il viandante non c'è più.
     */
    parlato(id) {
      const w = viandanti.find((x) => 'v' + x.persona.object.id === id);
      if (!w) return false;
      w.parlato = passoDiOra(); w.notato = null;
      return true;
    },
    importante(id, si = true) {
      const w = viandanti.find((x) => 'v' + x.persona.object.id === id);
      if (!w) return false;
      w.importante = !!si;
      if (!si) w.notato = null;
      return true;
    },
    /**
     * Un messaggero per il cavaliere (MISSIONI): nasce sulla strada a 150–300 m di cammino dal punto di strada più vicino
     * a (x, z) LOCALI, la percorre, poi va dritto dal cavaliere e si ferma a ~2,5 m (3,6 in sella) voltato verso di lui;
     * se il cavaliere si allontana lo raggiunge. `aCavallo`: in sella; `nome`: per personaVicina; `veste`: colore.
     * Restituisce l'id ('v…', come personaVicina, gesto, importante) o null (nessuna strada entro 400 m).
     */
    messaggero(opz) { return nasceMessaggero(opz ?? {}); },
    /** Congeda il messaggero `id`: torna alla strada e da lì è un viandante come gli altri. false se non c'è. */
    congeda(id) {
      const w = viandanti.find((x) => 'v' + x.persona.object.id === id && x.messaggero);
      if (!w) return false;
      if (w.messaggero.fase === 'strada') { w.messaggero = null; w.importante = false; return true; }
      w.messaggero.fase = 'ritorno';
      return true;
    },
    gesto(id, tipo = 'cenno') {
      const w = viandanti.find((x) => 'v' + x.persona.object.id === id);
      return w ? w.persona.gesto(tipo) : false;
    },
    /**
     * MISSIONI (persone importanti): i viandanti entro `raggio` m dal punto (x, z) LOCALE, dal più vicino:
     * [{ id, x, z, distanza }] (id come in personaVicina, 'v…'; x, z locali). Solo lettura.
     */
    viandantiVicini(x, z, raggio) {
      if (!ctx?.centro) return [];
      const c = ctx.centro;
      return viandanti.filter((w) => !w.nascosto).map((w) => ({ id: 'v' + w.persona.object.id, x: w.x - c.x, z: w.z - c.z,
        distanza: Math.hypot(w.x - c.x - x, w.z - c.z - z) }))
        .filter((o) => o.distanza < raggio).sort((a, b) => a.distanza - b.distanza);
    },
    /** Numeri per il pannello F3 e le prove. */
    info: () => ({ ...stat, rotte: rete.lista.length, ritardi: ritardi.size, arrivati: arrivati.size,
      tipi: vivi.map((v) => `${v.genere ?? v.tipo}${v.animali.length}${v.fermo > 0 ? ' fermo' : ''}`),
      cavalieri: vivi.filter((v) => v.tipo === 'cavalcata').length, attesiCav: campiCav ? Object.fromEntries(Object.entries(campiCav.atteso).map(([g, a]) => [g, +a.toFixed(2)])) : null }),
    /** Veicoli vivi (per le prove: posizione nel mondo del primo animale, tipo, rotta). */
    get vivi() { return vivi; },
    // ─── Per gli incarichi (scorta su strada): lettura dei veicoli vicini e un veicolo tenuto in vita ─────────────
    /**
     * Veicoli vivi entro `raggio` m dal punto (x, z) in coordinate LOCALI del blocco, dal più vicino:
     * [{ id, tipo, x, z, distanza, velocita, fermo, trattenuto, verso: { x, z, meta, metri } }].
     * `id` è stabile per la sessione (lo stesso in `trattieni` ed `esito`); `verso` è il capo della strada verso cui va
     * (coordinate locali), `meta` 'rocca' | 'villaggio' | null (un incrocio: lì può prendere un'altra strada), `metri` la
     * strada che manca, misurata sulla rete (approssimata).
     */
    vicini(x, z, raggio = 300) {
      const c = ctx?.centro;
      if (!c) return [];
      const out = [];
      for (const v of vivi) {
        if (!v.cassa || v.tipo === 'cavalcata') continue;      // i cavalieri: `cavalieri()`
        const lx = v.cassa.x - c.x, lz = v.cassa.z - c.z, d = Math.hypot(lx - x, lz - z);
        if (d > raggio) continue;
        const capo = v.verso > 0 ? 1 : 0, punto = v.meta ?? v.rotta.capi[capo];
        out.push({ id: v.chiave ?? v.n, tipo: v.tipo, x: lx, z: lz, distanza: d, velocita: v.v, fermo: v.fermo > 0, trattenuto: !!v.trattenuto,
          corteo: v.chiave != null,
          verso: { x: punto.x - c.x, z: punto.z - c.z, meta: v.meta ? 'rocca' : v.rotta.meta[capo],
            metri: v.itinerario ? mancaCorteo(v) : v.verso > 0 ? v.rotta.L - v.s : v.s } });
      }
      return out.sort((a, b) => a.distanza - b.distanza);
    },
    /**
     * Tiene in vita il veicolo `id` (sì = true) finché dura l'incarico: non muore per la distanza dal cavaliere né al
     * riposo, e continua per la sua strada anche lontano. Con false torna normale. Restituisce false se il veicolo non
     * c'è più (vedi `esito`). L'arrivo a una rocca o a un villaggio lo toglie comunque: è la fine della scorta.
     */
    trattieni(id, si = true) {
      const v = vivi.find((w) => w.n === id || (w.chiave != null && w.chiave === id));
      if (!v) return false;
      v.trattenuto = !!si;
      if (si) esiti.delete(id);
      return true;
    },
    /** Esito di un veicolo trattenuto: 'in viaggio' (vivo), 'arrivato' (a destinazione) o 'sparito'; null se mai trattenuto. */
    esito(id) {
      if (cortei.has(id)) return cortei.get(id).v ? 'in viaggio' : cortei.get(id).esito;
      if (vivi.some((w) => w.n === id && w.trattenuto)) return 'in viaggio';
      return esiti.get(id) ?? null;
    },
    /**
     * Corteo di un incarico: un veicolo da `da` ad `a` (id di carta.luoghi, anche 'l<n>', o { x, z } del mondo), lungo il
     * percorso più breve sulle strade da carro. `id` è la chiave dell'incarico: con un id già vivo non fa nulla (lo
     * restituisce); con uno nuovo, o dopo un caricamento, il corteo nasce nel punto del percorso più vicino al cavaliere
     * (alla partenza, se il cavaliere è là). Trattenuto: non muore per la distanza né al riposo, e non aspetta nessuno.
     * `blasone` (casate.perId.get(id).blasone): la livrea prende campo e pezza. Restituisce id, o null se A e B non sono
     * collegati da strade da carro. Poi vicini / esito / perdi con lo stesso id.
     */
    parti({ id, da, a, tipo = 'carrozza', blasone = null }) {
      if (id == null || !TIPI[tipo]) return null;
      if (cortei.get(id)?.v) return id;
      const A = puntoLuogo(da), B = puntoLuogo(a);
      if (!A || !B) return null;
      const tappe = itinerario(A, B);
      if (!tappe?.length) return null;
      const t0 = tappe[0], verso = t0.s1 > t0.s0 ? 1 : -1;
      const sm = (k) => (blasone && SMALTI[blasone[k]]) || null;
      let h = 2166136261;
      for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
      const v = nasce({ id: 'corteo:' + id, rotta: t0.rotta, verso, s: t0.s0 + verso * 6, tipo,
        vel: TIPI[tipo].vel * (tipo === 'carrozza' ? 0.9 : 1), tPartenza: tPrec ?? 0, seme: h >>> 0, libero: true,
        livrea: sm('campo') ?? undefined });
      v.chiave = id; v.itinerario = tappe; v.tappa = 0; v.ingresso = t0.s0; v.trattenuto = true; v.meta = B;
      if (sm('pezza') && v.scorta) v.scorta.crini = new THREE.Color(sm('pezza'));
      cortei.set(id, { v, esito: 'in viaggio' });
      if (ultimoK) riponiCorteo(v, ultimoK.x, ultimoK.z); else v.riponi = true;
      return id;
    },
    /**
     * A e B (come in `parti`) sono collegati da strade da carro? Solo il calcolo del percorso, senza veicoli; tenuto in
     * memoria per coppia (la rete non cambia con la Carta).
     */
    collegati(da, a) {
      const k = `${typeof da === 'object' ? `${da?.x},${da?.z}` : da}>${typeof a === 'object' ? `${a?.x},${a?.z}` : a}`;
      if (!collegamenti.has(k)) {
        const A = puntoLuogo(da), B = puntoLuogo(a);
        collegamenti.set(k, !!(A && B && itinerario(A, B)?.length));
      }
      return collegamenti.get(k);
    },
    /** Il corteo `id` è perduto (agguato perso): sparisce, ed esito torna 'perduto'. false se non c'era. */
    perdi(id) {
      const c = cortei.get(id);
      if (!c?.v) return false;
      muore(c.v, false);
      return true;
    },
    /** Cortei vivi (per le prove): chiave, tipo, tappa, strada che manca (m). */
    get cortei() { return [...cortei].filter(([, c]) => c.v).map(([k, c]) => ({ id: k, tipo: c.v.tipo, tappa: c.v.tappa, tappe: c.v.itinerario.length, manca: Math.round(mancaCorteo(c.v)) })); },
    get viandanti() { return viandanti; },
  };
}
