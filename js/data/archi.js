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
  moneta: {
    tipo: 'campagna', nome: 'La moneta leggera', riga: 'quattro capitoli fra mercati, mulini e palazzi: qualcuno batte moneta falsa',
    // «La moneta leggera» (contenuti: docs/MISSIONI.md, G6). Incarichi moneta.1…4 in js/data/incarichi.js.
    capitoli: [
      { id: 'moneta.1', titolo: 'Le monete leggere', apre: { giorni: 3, luogo: 'partenza' }, seFallisce: 'riprova',
        annuncio: { titolo: 'Monete strane', testo: 'Al mercato si lamentano tutti: girano monete che non pesano giusto. Il cambiavalute del borgo vorrebbe parlarne con qualcuno che porti la spada.' } },
      { id: 'moneta.2', titolo: 'Il conio nel mulino', apre: { dopo: 6 }, seFallisce: 'riprova',
        annuncio: { titolo: 'La ruota', testo: 'C\'è un mulino dove, dicono, la ruota gira anche quando non c\'è grano da macinare. E di notte, dal camino, esce fumo di forgia.' } },
      { id: 'moneta.3', titolo: 'L\'uomo del siniscalco', apre: { dopo: 6, luogo: 'partenza' }, seFallisce: 'riprova',
        annuncio: { titolo: 'La lettera', testo: 'La lettera trovata allo stampo nomina un siniscalco. Al palazzo del borgo ce n\'è uno che ha comprato tre cavalli nuovi in un mese.' } },
      { id: 'moneta.4', titolo: 'La fucina nella rocca', apre: { dopo: 8 }, seFallisce: 'riprova',
        annuncio: { titolo: 'Il maestro', testo: 'Il siniscalco è caduto, ma le monete leggere girano ancora. Da una rocca che nessuno usa più, di notte, si sente battere il martello.' } },
    ],
    epilogo: { titolo: 'La campagna è compiuta', testo: 'Le monete leggere sono sparite dai mercati, a poco a poco. I cambiavalute pesano ancora tutto due volte, ma ridono, e qualcuno al banco racconta del cavaliere che seguì una ruota incisa fino a una rocca.' },
  },
  febbre: {
    tipo: 'campagna', nome: 'La febbre dei pozzi', riga: 'quattro capitoli brevi: una febbre nei villaggi, e qualcuno che la vuole',
    // «La febbre dei pozzi» (contenuti: docs/MISSIONI.md, G6). Incarichi febbre.1…4 in js/data/incarichi.js.
    capitoli: [
      { id: 'febbre.1', titolo: 'La febbre', apre: { giorni: 2, luogo: 'partenza' }, seFallisce: 'riprova',
        annuncio: { titolo: 'La febbre', testo: 'Dai villaggi arrivano carri di malati. Il guaritore del borgo non ne ha mai visti tanti, e cerca qualcuno che vada a vedere da dove viene il male.' } },
      { id: 'febbre.2', titolo: 'La sorgente', apre: { dopo: 5 }, seFallisce: 'riprova',
        annuncio: { titolo: 'L\'acqua', testo: 'Il guaritore è sicuro: il male viene dall\'acqua. Tutti i pozzi malati bevono dalla stessa sorgente, su fra le rocce.' } },
      { id: 'febbre.3', titolo: 'Le erbe dell\'eremita', apre: { dopo: 5 }, seFallisce: 'riprova',
        annuncio: { titolo: 'Le erbe', testo: 'La sorgente è pulita, ma i malati restano malati. Si dice che un eremita conosca un\'erba che li rimette in piedi.' } },
      { id: 'febbre.4', titolo: 'Il cordone', apre: { dopo: 5, luogo: 'partenza' }, seFallisce: 'riprova',
        annuncio: { titolo: 'Il fuoco', testo: 'Il signore ha perso la pazienza: ha mandato i soldati intorno al villaggio più malato, con le torce. Domani, si dice, lo brucia.' } },
    ],
    epilogo: { titolo: 'La campagna è compiuta', testo: 'La febbre è passata. Nei villaggi bevono di nuovo dai pozzi, e la conceria che buttava la calce nella sorgente ha cambiato padrone. Nelle osterie, quando qualcuno tossisce, gli dicono di andare a cercare il cavaliere dell\'erba lupina.' },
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
  lupobianco: {
    tipo: 'profezia', nome: 'Il lupo bianco', riga: 'tre atti: quando il lupo bianco ulula tre notti, muore un signore',
    // «Il lupo bianco» (contenuti: docs/MISSIONI.md, G6). Incarichi lupobianco.1…3 in js/data/incarichi.js.
    capitoli: [
      { id: 'lupobianco.1', titolo: 'La vecchia del bosco', apre: { giorni: 4 }, seFallisce: 'fine',
        annuncio: { titolo: 'L\'ululato', testo: 'Da due notti un ululato scende dai monti, più lungo di quello di qualsiasi lupo. I vecchi dicono che è il lupo bianco, e una vecchia del bosco chiede di un cavaliere.' } },
      { id: 'lupobianco.2', titolo: 'La terza notte', apre: { dopo: 8 }, seFallisce: 'fine',
        annuncio: { titolo: 'La terza notte', testo: 'L\'ululato è tornato, e stavolta viene dalla strada del castello. Al castello il signore dorme con la spada accanto al letto.' } },
      { id: 'lupobianco.3', titolo: 'Il figlio del signore', apre: { dopo: 10 }, seFallisce: 'fine',
        annuncio: { titolo: 'La luna piena', testo: 'Stanotte è luna piena. Il figlio del signore non si vede da giorni, e i cani del castello non smettono di abbaiare verso i monti.' } },
    ],
    scadenza: 150,
    epilogo: { titolo: 'La profezia è compiuta', testo: 'Il lupo bianco non ulula più sulle strade del castello. Al castello non se ne parla, e chi ne parla abbassa la voce. Ma ogni tanto qualcuno lascia un pezzo di pane fuori dalla porta, per la vecchia del bosco.' },
    fallimento: { titolo: 'La profezia si è compiuta senza di te', testo: 'Il lupo bianco ha ululato la terza notte. Il signore è morto, il figlio è sparito, e sui monti c\'è un lupo in più.' },
  },
  eclisse: {
    tipo: 'profezia', nome: 'Il giorno senza sole', riga: 'tre atti: a mezzogiorno il sole si spegnerà, e qualcuno lo aspetta',
    // «Il giorno senza sole» (contenuti: docs/MISSIONI.md, G6). Incarichi eclisse.1…3 in js/data/incarichi.js.
    capitoli: [
      { id: 'eclisse.1', titolo: 'Il calendario delle stelle', apre: { giorni: 5, luogo: 'partenza' }, seFallisce: 'fine',
        annuncio: { titolo: 'I conti del cappellano', testo: 'Il cappellano del borgo non dorme più: dai suoi conti, presto il sole si spegnerà a mezzogiorno. E dall\'ospizio della strada vecchia spariscono pellegrini.' } },
      { id: 'eclisse.2', titolo: 'Il cerchio nero', apre: { dopo: 10 }, seFallisce: 'fine',
        annuncio: { titolo: 'Il canto', testo: 'Di notte, dalle pietre vecchie, arriva un canto. I pastori non portano più le pecore da quelle parti.' } },
      { id: 'eclisse.3', titolo: 'Il giorno senza sole', apre: { dopo: 12 }, seFallisce: 'fine',
        annuncio: { titolo: 'Domani', testo: 'Il cappellano ha finito i conti: è domani, a mezzogiorno. Gli uomini in nero si radunano intorno all\'altare grande.' } },
    ],
    scadenza: 150,
    epilogo: { titolo: 'La profezia è compiuta', testo: 'Il sole si è spento e si è riacceso, come diceva il cappellano. Il re antico non è tornato. All\'altare grande, oggi, ci pascolano le capre.' },
    fallimento: { titolo: 'La profezia si è compiuta senza di te', testo: 'Il giorno senza sole è passato. Qualcuno, all\'altare, ha versato il sangue di un cavaliere che non eri tu. Nelle notti senza luna si sente ancora cantare.' },
  },
};
