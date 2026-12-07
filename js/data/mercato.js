// Knight Dawn — Il mercato vivo (richiesta dell'utente, 07/12/2026: «la gente del mercato dice quasi tutta la stessa frase
// e non c'è interazione»). Solo dati: frasi di chi sta ai banchi, di chi compra e di chi gira per la piazza; gli spunti
// (una battuta su quattro: notizie vere, incarichi, luoghi, covi, compagni, fiere e prezzi altrove); le merci dei banchi
// (E davanti al banco: il mercante, js/3d/main.js parlaAlMercato e mostraMercato) e quelle rare del giorno di fiera; i
// prezzi che cambiano con carestie e guerre. Le richieste dei mercanti sono eventi kind 'porta' con porte ['banco']
// (js/data/events_loc.js). Segnaposti nelle frasi: {nemico}, {luogo}, {dove}, {quanto}, {giorni}, {merce}.

const MERCATO = {
  spunto: 0.25,              // una battuta su quattro è uno spunto vero (se ce n'è uno da dare)
  memoria: 10,               // le ultime N frasi dette in un luogo non tornano
  richiesta: 0.3,            // probabilità che il mercante di un banco abbia una richiesta (una volta al giorno per banco)
  // Giorno di fiera: un giorno ogni `ogni` per luogo (sfasato col suo id). Prezzi più bassi, merci rare ai banchi, più voci.
  fiera: { ogni: 6, sconto: 0.85, spunto: 0.4,
    rare: { stoffe: ['Cotta di maglia', 'Giaco di cuoio'], vasi: ['Scudo da campo', 'Scudo di legno'], sacchi: ['Lancia da fante'],
      frutta: ['Carne secca e mele'], pane: ['Carne secca e mele'] } },
  // Prezzi del luogo (fattore per categoria, js/knight.js prezzo(base, slot)): carestia vicina (fatto 'carestia' certo
  // o voce, entro `entro` m e `giorni` giorni) e guerra della casata del luogo.
  carestia: { entro: 20000, giorni: 30, fattori: { provviste: 1.6 } },
  guerra: { fattori: { arma: 1.3, armatura: 1.3, scudo: 1.3, cavalli: 1.25, provviste: 1.15 } },

  // Merci dei banchi (tipo di merce in edifici3d.js, M.merci): chi li tiene e che cosa vende (nomi di js/data/items.js).
  banchi: {
    frutta: { nome: 'Il fruttivendolo', voci: ['Pane e formaggio', 'Carne secca e mele'] },
    pane:   { nome: 'Il fornaio', voci: ['Pane e formaggio'] },
    sacchi: { nome: 'Il mercante di granaglie', voci: ['Pane e formaggio', 'Carne secca e mele', 'Torcia'] },
    stoffe: { nome: 'Il mercante di stoffe', voci: ['Mantello da viandante', 'Mantello scuro', 'Bende di lino'] },
    vasi:   { nome: 'Il vasaio', voci: ['Acciarino e pietra focaia', 'Torcia'] },
  },

  frasi: {
    // Chi sta dietro al banco, per merce.
    banco: {
      frutta: ['«Mele dolci, pere sode! Assaggiate, cavaliere: chi assaggia compra.»',
        '«Le mele di quest\'anno tengono fino a primavera, se le mettete nella paglia.»',
        '«Frutta del contado, raccolta stamattina. Quella del forestiero viene da lontano e sa di carro.»',
        '«Per la strada una mela vale più di una moneta: non pesa e non si ruba.»',
        '«Se andate lontano, prendete la carne secca: la frutta fresca dura tre giorni.»'],
      pane: ['«Pane di stamattina! Quello di ieri lo do ai frati.»',
        '«Il forno del signore costa caro, ma è l\'unico che cuoce bene.»',
        '«Il formaggio è di malga: duro fuori, morbido dentro, come certi cavalieri.»',
        '«Una pagnotta e un pezzo di formaggio: un giorno di cammino senza fame.»',
        '«Chi ha fame paga, chi non ha fame contratta. Voi avete l\'aria di chi ha fame.»'],
      sacchi: ['«Farro, orzo, fave: roba che non marcisce e riempie la pancia.»',
        '«Il grano lo compro dai mulini qui intorno. Se il mulino si ferma, si ferma anche il prezzo… all\'insù.»',
        '«Torce di pece, le migliori: una notte intera, e non fanno fumo negli occhi.»',
        '«Un sacco di fave vale più di una spada, quando non c\'è niente da mangiare.»',
        '«I carri arrivano il primo giorno della settimana: dopo, si vende quel che resta.»'],
      stoffe: ['«Lana tinta col guado, lino delle valli: toccate, toccate.»',
        '«Un mantello buono vi salva più notti di una buona spada.»',
        '«Il mantello scuro non si vede di notte. Non chiedo a cosa vi serve.»',
        '«Bende di lino pulito: meglio averle e non usarle.»',
        '«Le stoffe di fuori arrivano coi mercanti di passaggio. Quando c\'è fiera, ne vedete di colori che qui non hanno nome.»'],
      vasi: ['«Pentole, ciotole, lucerne. E acciarini, per chi dorme fuori.»',
        '«Un acciarino buono accende anche con la legna umida. Quelli dei venditori ambulanti, no.»',
        '«La creta di questa terra è buona: i miei vasi non sudano.»',
        '«Chi dorme sotto le stelle senza fuoco, dorme coi lupi.»',
        '«Rompete, pagate. Guardare è gratis.»'],
    },
    // Chi compra ai banchi (popolani e popolane, fermi davanti).
    cliente: ['«Tre monete per due mele? Al mercato di là le davano per una.»',
      '«Aspetto che il fornaio cali il prezzo. A Nona lo cala sempre.»',
      '«Compro per tutta la settimana: con sei bocche in casa, si fa presto a finire.»',
      '«Il vasaio è onesto, il fruttivendolo meno. Contate il resto.»',
      '«Mio marito è al campo e io qui a contrattare. Chi lavora di più, secondo voi?»',
      '«Non toccate la merce se non comprate: qui si offendono.»',
      '«Ho venduto le uova e compro il sale. Così si campa.»',
      '«Una volta c\'era più gente, il giorno di mercato.»',
      '«Le stoffe belle le porta il forestiero, ma costano quanto un vitello.»',
      '«Siete di passaggio? Allora vi faranno pagare il doppio.»'],
    // Chi gira per la piazza e chi sta sotto la loggia.
    giro: ['«Gran confusione, oggi. Tenete la borsa davanti, non dietro.»',
      '«Il banditore passa a Terza: se c\'è da sapere qualcosa, lo dice lui.»',
      '«Sotto la loggia il notaio fa i contratti. Se fate affari grossi, passate da lui.»',
      '«I ragazzini qui hanno le mani svelte. Lo dico per voi.»',
      '«Al mercato si sente tutto: basta stare zitti e avere orecchie.»',
      '«Chi vende poco parla molto. Chi vende molto non ha tempo.»',
      '«Le guardie passano due volte al giorno, a contare i banchi e prendere la gabella.»',
      '«Il signore vuole la sua parte su ogni sacco che entra dalla porta.»'],
    loggia: ['«Qui si fanno i patti, cavaliere: una stretta di mano davanti al notaio vale più di un giuramento in taverna.»',
      '«I mercanti di fuori pagano la loggia e la gabella. Poi ce la fanno pagare a noi.»',
      '«Compro e vendo quel che manca altrove. È tutto il mestiere.»',
      '«Le carte del notaio dicono chi deve a chi. In questo borgo, tutti devono a qualcuno.»'],
    // Per ora del giorno (indice canonico: 0–1 mattina, 2–3 mezzogiorno, 4 sera).
    ora: {
      mattina: ['«Presto, cavaliere: la roba buona va via con la prima luce.»', '«A quest\'ora i prezzi sono alti: la gente ha ancora i soldi.»'],
      mezzogiorno: ['«Il sole picchia e la frutta si sciupa: adesso si tratta.»', '«A mezzogiorno metà dei banchi mangia, l\'altra metà ruba ai clienti.»'],
      sera: ['«Si chiude, si chiude! Quel che resta, a metà prezzo.»', '«A Vespri si smonta il banco: domani si ricomincia.»'],
    },
    // Per parte della Luce (Ghiaccio, Fiore, Sole, Foglia: Calendar.parte).
    parte: {
      0: ['«Col ghiaccio sulle strade arrivano pochi carri. Si vende quel che c\'è.»', '«Legna e lana, in questi giorni: il resto non lo vuole nessuno.»'],
      1: ['«I primi fiori, i primi carri. Il mercato si sveglia.»', '«Le capre hanno figliato: il formaggio fresco costa meno.»'],
      2: ['«Col caldo, la roba fresca si vende o si butta.»', '«È tempo di fiere: i mercanti di fuori girano tutti i borghi.»'],
      3: ['«Si mette da parte per il Ghiaccio: grano, fave, carne salata.»', '«Il vino nuovo arriva coi carri della Foglia. Il vecchio si svende.»'],
    },
    guerra: ['«Con la guerra contro la {nemico}, il ferro costa il doppio: le armi se le prende tutte il signore.»',
      '«I carri della {nemico} non passano più. Il sale scarseggia.»',
      '«Mio figlio è partito con la leva. Contro la {nemico}, dicono. Io vendo le sue cose.»',
      '«Il signore ha comprato tutti i cavalli buoni del contado. Per la guerra.»',
      '«Le spade? Andate dall\'armaiolo, se ne ha ancora: in tempo di guerra spariscono.»'],
    carestia: ['«Il pane costa quanto la carne, e la carne non c\'è.»',
      '«Con la carestia che c\'è, chi ha grano lo nasconde. Chi non ne ha, prega.»',
      '«Ieri due donne si sono prese a schiaffi per l\'ultimo sacco di farina.»',
      '«I frati danno la minestra, ma solo a chi arriva prima di Terza.»'],
    fiera: ['«Giorno di fiera! Mercanti da tre valli: guardate, ma tenete stretta la borsa.»',
      '«Oggi si trova quel che il resto dell\'anno non si vede: maglia di ferro, scudi buoni, stoffe di fuori.»',
      '«Alla fiera i prezzi calano: c\'è troppa gente che vende.»',
      '«Giocolieri, mercanti e borsaioli: alla fiera c\'è tutto.»',
      '«I mercanti di fuori portano le notizie insieme alla merce. Chiedete.»'],
  },

  // Spunti: le frasi che danno qualcosa (il testo vero lo mette main.js; qui le cornici).
  spunti: {
    notizia: ['«Sentite questa: {notizia}»', '«Al mercato si sa tutto prima che altrove. {notizia}»', '«Un carrettiere l\'ha detto stamattina: {notizia}»'],
    luogo: ['«C\'è chi dice che {dove}, a {quanto}, ci sia {cosa}. Io non ci vado.»', '«Mio cugino ha visto {cosa}, {dove}, a {quanto} di cammino.»'],
    covo: ['«{Dove}, a {quanto}, c\'è una casa abbandonata. Quattro muri e un tetto: per chi non ha dove stare, non è poco.»',
      '«Una torre vuota, {dove}, a {quanto}. Il padrone è morto senza eredi, e nessuno la reclama.»'],
    compagno: ['«In taverna, la sera, ci sono uomini d\'arme senza padrone. Si vendono per poco, e qualcuno vale anche qualcosa.»',
      '«Un soldato senza paga mi ha chiesto lavoro. Gli ho detto di andare in taverna a cercare un cavaliere.»'],
    fiera: ['«A {luogo}, {dove}, fra {giorni} c\'è la fiera. Dicono che porteranno {merce}.»',
      '«Se vi serve {merce}, aspettate la fiera di {luogo}: fra {giorni}, {dove} di qui.»'],
    prezzo: ['«Qui il pane costa caro. A {luogo}, {dove}, non c\'è carestia: lì la roba si trova ancora a buon prezzo.»',
      '«Le armi, qui, con la guerra, costano il doppio. A {luogo}, {dove}, la guerra non c\'è e i fabbri vendono.»'],
  },
  // Merce rara annunciata dalle voci sulla fiera di un altro luogo.
  merciFiera: ['maglia di ferro', 'scudi buoni', 'stoffe di fuori', 'lance da fante', 'cavalli da sella'],
};
