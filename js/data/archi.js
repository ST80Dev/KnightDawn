// Knight Dawn — Catalogo degli archi narrativi (G6, docs/ARCHI.md §2). Solo dati: la macchina è in js/archi.js.
// I CONTENUTI (capitoli, atti, annunci, epiloghi) sono della sessione Missioni e sono descritti in docs/MISSIONI.md:
// qui c'è la forma dei dati. Finché `capitoli` di un arco è vuoto, nel menu l'arco si vede ma non si sceglie
// («in preparazione»). La Sandbox non ha capitoli: è sempre sotto.
//
// PIÙ TRAME (deciso dall'utente, 4/12/2026): ogni chiave oltre a `sandbox` è una trama, di tipo 'campagna' o 'profezia';
// nel menu ogni trama con capitoli è una voce; un tipo senza trame pronte si vede una volta, «in preparazione».
// Finita una trama si continua in sandbox (con l'età che corre: docs/ARCHI.md §3).
// Trama: { tipo: 'campagna' | 'profezia', nome, riga (una riga per il menu), capitoli: [Capitolo], scadenza?: giorni
//   dall'inizio (solo Profezia: se passano, la profezia si compie senza il cavaliere), epilogo: { titolo, testo },
//   fallimento?: { titolo, testo } }
// Capitolo: {
//   id,                 // id dell'incarico (catalogo di js/data/incarichi.js, con `arco: 'campagna'|'profezia'` al posto
//                       //   di `offerta`): si avvia con Incarichi.avvia(id, ctx, origine), non scade, non si rinuncia
//   titolo,             // per il diario (parte «Arco» dei Propositi) e per la pagina di fine partita
//   apre: {             // condizioni di apertura, tutte facoltative
//     giorni,           //   giorni dall'investitura
//     dopo,             //   giorni dalla chiusura del capitolo precedente
//     rango,            //   rango minimo del cavaliere (id di RANGHI: 'errante', 'esperto', …)
//     fatto,            //   un fatto saputo (Incarichi.sa)
//     luogo,            //   origine: 'partenza' | 'signore' | 'l<n>' | 's<n>' (senza: il luogo abitato più vicino)
//     stima,            //   { casata: 'signore' | 'partenza', min }
//   },
//   annuncio: { titolo, testo },   // foglio negli avvisi quando si apre (testo della sessione Missioni)
//   seFallisce: 'riprova' | 'fine', // fallito il capitolo: si riapre più avanti (Campagna) o l'arco finisce (Profezia)
// }

const ARCHI_DATI = {
  sandbox: {
    nome: 'Sandbox', riga: 'il mondo aperto, nessuna trama imposta: la cronaca la scrivi tu',
    capitoli: [],
  },
  // Prime trame (sessione Missioni). Altre trame: chiavi proprie con il loro `tipo`.
  campagna: {
    tipo: 'campagna', nome: 'Il sigillo spezzato', riga: 'capitoli brevi, uno dopo l\'altro; fra un capitolo e l\'altro il mondo aperto',
    // «Il sigillo spezzato» (contenuti: docs/MISSIONI.md, G6). Incarichi campagna.1…5 in js/data/incarichi.js.
    capitoli: [
      { id: 'campagna.1', titolo: 'L\'eremita e la lettera', apre: { giorni: 3, luogo: 'partenza' }, seFallisce: 'riprova',
        annuncio: { titolo: 'Un messaggio per te', testo: 'Un ragazzo trafelato ti cerca al borgo: un eremita, ferito, ha chiesto di te per nome. Il cappellano sa dove trovarlo.' } },
      { id: 'campagna.2', titolo: 'Le pietre del giuramento', apre: { dopo: 6 }, seFallisce: 'riprova',
        annuncio: { titolo: 'Il sigillo', testo: 'Il cappellano ti manda a dire: lo stesso sigillo della lettera è inciso su una lastra, fra certe rovine. Qualcuno ci sta già scavando.' } },
      { id: 'campagna.3', titolo: 'Il nome sulla pietra', apre: { dopo: 6, luogo: 'partenza' }, seFallisce: 'riprova',
        annuncio: { titolo: 'Un nome', testo: 'Il nome inciso sulla lastra lo porta ancora qualcuno, in un villaggio dei dintorni. E altri lo stanno cercando.' } },
      { id: 'campagna.4', titolo: 'Il cavaliere senza stemma', apre: { dopo: 8 }, seFallisce: 'riprova',
        annuncio: { titolo: 'Ti cercano', testo: 'Per strada si dice che un cavaliere con lo scudo coperto chieda di te in ogni locanda. Dicono che aspetti al tramonto, fuori dai paesi.' } },
      { id: 'campagna.5', titolo: 'La rocca dimenticata', apre: { dopo: 10 }, seFallisce: 'riprova',
        annuncio: { titolo: 'La rocca', testo: 'Si vedono luci, di notte, in una rocca abbandonata da generazioni. Uomini armati vanno e vengono. Il sigillo è di nuovo sulle loro bandiere.' } },
    ],
    epilogo: { titolo: 'La campagna è compiuta', testo: 'Il sigillo spezzato non tornerà più sulle bandiere. Di quella casata resta un racconto, e nelle locande lo raccontano con il tuo nome dentro. La strada, intanto, continua.' },
  },
  lupi: {
    tipo: 'campagna', nome: 'I lupi del passo', riga: 'quattro capitoli fra i villaggi e un passo di montagna; fra un capitolo e l\'altro il mondo aperto',
    // «I lupi del passo» (contenuti: docs/MISSIONI.md, G6). Incarichi lupi.1…4 in js/data/incarichi.js.
    capitoli: [
      { id: 'lupi.1', titolo: 'Il villaggio taglieggiato', apre: { giorni: 3 }, seFallisce: 'riprova',
        annuncio: { titolo: 'Un villaggio chiede aiuto', testo: 'Un contadino ti ferma per strada, il cappello in mano: al suo villaggio hanno portato via il grano, e chi l\'ha preso tornerà. Cercano un cavaliere.' } },
      { id: 'lupi.2', titolo: 'Le insegne strappate', apre: { dopo: 6 }, seFallisce: 'riprova',
        annuncio: { titolo: 'Il passo', testo: 'Dal passo scendono di nuovo. Chi sono quegli uomini che marciano come soldati? Qualcuno dovrebbe salire a vedere.' } },
      { id: 'lupi.3', titolo: 'Il capitano', apre: { dopo: 7 }, seFallisce: 'riprova',
        annuncio: { titolo: 'Un messaggio', testo: 'Un ragazzo ti porta un messaggio a voce: il capitano dei Lupi vuole parlarti, da solo, sulla strada, al tramonto.' } },
      { id: 'lupi.4', titolo: 'La neve sul passo', apre: { dopo: 10 }, seFallisce: 'riprova',
        annuncio: { titolo: 'La colonna', testo: 'Una colonna di soldati è partita verso il passo. Dicono che vada a chiudere i conti con i Lupi, e che non farà prigionieri. Sul passo comincia a nevicare.' } },
    ],
    epilogo: { titolo: 'La campagna è compiuta', testo: 'Sul passo è tornato il silenzio. Nei villaggi sotto la montagna, il grano resta nei granai, e la sera, accanto al fuoco, si racconta del cavaliere che salì fra i Lupi.' },
  },
  profezia: {
    tipo: 'profezia', nome: 'La stella di cenere', riga: 'tre atti, rivelazioni e un tempo che scorre: il mondo non aspetta',
    // «La stella di cenere» (contenuti: docs/MISSIONI.md, G6). Incarichi profezia.1…3 in js/data/incarichi.js.
    capitoli: [
      { id: 'profezia.1', titolo: 'La veggente della grotta', apre: { giorni: 5 }, seFallisce: 'fine',
        annuncio: { titolo: 'Una stella caduta', testo: 'Stanotte una stella è caduta oltre i colli: l\'hanno vista tutti. Una veggente, dicono, sapeva che sarebbe successo, e ora chiede di un cavaliere.' } },
      { id: 'profezia.2', titolo: 'La cenere della stella', apre: { dopo: 10 }, seFallisce: 'fine',
        annuncio: { titolo: 'La cenere', testo: 'Dove è caduta la stella la terra è nera, e le casate ci mandano già i loro uomini. La veggente ha detto: chi trova la pietra, trova la corona.' } },
      { id: 'profezia.3', titolo: 'La corona di cenere', apre: { dopo: 10 }, seFallisce: 'fine',
        annuncio: { titolo: 'L\'altare', testo: 'La pietra ti scalda il mantello anche di notte. Sogni un altare antico, e un uomo con la spada sguainata che ti aspetta. Il tempo della profezia stringe.' } },
    ],
    scadenza: 150,
    epilogo: { titolo: 'La profezia è compiuta', testo: 'La corona di cenere ha trovato chi decideva di lei: tu. Di quella notte all\'altare si parlerà a lungo, e ognuno la racconterà a modo suo.' },
    fallimento: { titolo: 'La profezia si è compiuta senza di te', testo: 'Altri hanno raccolto la corona di cenere. Il mondo va avanti, e tu con lui: ma per strada, ogni tanto, qualcuno ti guarda come chi è arrivato tardi.' },
  },
  collina: {
    tipo: 'profezia', nome: 'Il re sotto la collina', riga: 'tre atti: un re dorme da mille anni, e si sta svegliando',
    // «Il re sotto la collina» (contenuti: docs/MISSIONI.md, G6). Incarichi collina.1…3 in js/data/incarichi.js.
    capitoli: [
      { id: 'collina.1', titolo: 'Le campane', apre: { giorni: 4, luogo: 'partenza' }, seFallisce: 'fine',
        annuncio: { titolo: 'La campana', testo: 'Stanotte, a mezzanotte, la campana della cappella ha suonato da sola. È la terza notte. Il cappellano chiede di te.' } },
      { id: 'collina.2', titolo: 'Il guardiano di pietra', apre: { dopo: 10 }, seFallisce: 'fine',
        annuncio: { titolo: 'Il colle', testo: 'Le pecore non vogliono più pascolare sul colle delle pietre in cerchio. Un pastore giura di aver visto una porta, nella roccia, che prima non c\'era.' } },
      { id: 'collina.3', titolo: 'Il risveglio', apre: { dopo: 12 }, seFallisce: 'fine',
        annuncio: { titolo: 'La terra trema', testo: 'Stanotte la terra ha tremato, e dalla parte del colle si è alzata una nebbia che non se ne va. Le campane suonano tutte insieme. Il re si sveglia.' } },
    ],
    scadenza: 150,
    epilogo: { titolo: 'La profezia è compiuta', testo: 'La collina tace. Il re dorme, o non c\'è più: lo sai solo tu. Nelle sere lunghe qualcuno racconta di una campana d\'oro, e di un cavaliere che salì sul colle quando tutti scappavano.' },
    fallimento: { titolo: 'La profezia si è compiuta senza di te', testo: 'Il re sotto la collina si è svegliato, e nessuno gli ha risposto. La sua ombra cammina per la regione, e i signori hanno paura. Tu eri altrove.' },
  },
};
