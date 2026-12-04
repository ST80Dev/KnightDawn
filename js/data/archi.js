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
  // Segnaposto dei due tipi (vuoti): le trame vere della sessione Missioni si aggiungono con chiavi proprie.
  campagna: {
    tipo: 'campagna', nome: 'Campagna a episodi', riga: 'capitoli brevi, uno dopo l\'altro; fra un capitolo e l\'altro il mondo aperto',
    capitoli: [],
    epilogo: { titolo: 'La campagna è compiuta', testo: '' },
  },
  profezia: {
    tipo: 'profezia', nome: 'Profezia', riga: 'tre atti, rivelazioni e un tempo che scorre: il mondo non aspetta',
    capitoli: [],
    scadenza: null,
    epilogo: { titolo: 'La profezia è compiuta', testo: '' },
    fallimento: { titolo: 'La profezia si è compiuta senza di te', testo: '' },
  },
};
