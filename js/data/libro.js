// Knight Dawn — Il Libro delle Cronache: modelli di frase (docs/LIBRO in docs/ARCHI.md §7). Solo dati: il motore è js/libro.js.
// Prosa procedurale: per ogni tipo di fatto molte varianti; il motore sceglie col seme, evita quelle usate di recente,
// lega le frasi con connettivi e rimandi al prima. Niente contenuti di docs/MISSIONI.md: delle trame entrano solo i titoli
// dei capitoli già chiusi e il loro esito.
//
// SEGNAPOSTI (il motore li sostituisce):
//   {A} {B}    casate, sempre al PLURALE e con l'articolo: «i Blackmoor», «gli Eorling». Con preposizione: {A:di} → «dei
//              Blackmoor», {B:a} → «agli Eorling»; anche :da :in :su :con :fra :per :contro. Alla prima comparsa nel libro
//              diventano «i Blackmoor, detti del Corvo,»; più avanti a volte «quelli del Corvo».
//   {V} {P}    vincitori e perdenti (casate, come sopra).       {L} luogo         {S} {S2} persone       {TIT} titolo
//   {K}        il cavaliere («Ser Aldo», poi «il cavaliere», «Aldo»)               {C} compagno           {M} suo mestiere
//   {N}        un numero in lettere                             {NB} nemici («tre lupi», «un orso»)
//   {Q}        quando, rispetto al capitolo («nel Tempo del Fiore», «due Tempi prima», «la Luce passata»)
//   {GG}       giorni in lettere   {U} nome di un'unione   {ALL} alleati («i Durenhall e gli Ryswold»)   {T} un titolo
//   {COME}     come è morto («di malattia», «in battaglia»)    {LIV} livello di stima   {ETA} anni in lettere
// Una variante può essere { t: 'testo', se: 'R' }: si usa solo quando il motore ha un rimando (fatto di prima legato).
// Con se: 'alleati' solo se ci sono alleati; se: 'donna' / 'uomo' per la persona {S}.
// Tutte le frasi sono al passato remoto, come una cronaca scritta dopo.

const LIBRO_DATI = {
  nome: 'Il Libro delle Cronache',
  frontespizio: 'Cronache di Ser {nome}',

  // Quando un capitolo si chiude e quanto ci entra [DA BILANCIARE con tools/verifica_libro.js].
  regole: {
    pesoMinimo: 9,          // sotto questo peso (fatti saputi + gesta) il Tempo si fonde col successivo
    tempiMassimi: 4,        // mai più di una Luce in un capitolo
    guerreMassime: 3,       // contese raccontate per esteso; le altre in una riga
    frasiGuerra: 5,         // frasi per ogni contesa
    frasiCasate: 5,         // frasi sulle casate (morti, nozze, alleanze)
    frasiCavaliere: 5,      // voci (imprese, giuramenti, titoli…) sulla vita del cavaliere      // frasi sulle gesta del cavaliere
    frasiSeguito: 2,
    memoria: 3,             // le varianti usate negli ultimi N capitoli si evitano
    memoriaCornice: 32,     // per le frasi di cornice (stagioni, chiuse): finché ce ne sono di non usate
    noteMassime: 24,        // appunti tenuti per capitolo nel salvataggio
    sogliaIncarico: 4,      // importanza minima di un incarico per entrare nel libro (Libro.pesoIncarico: rischio, committente
                            //   nobile, genere; il catalogo può fissarla con `libro.peso`). Sotto: lavori e commissioni, non entrano
    impreseMassime: 3,      // incarichi raccontati per esteso (2–3 frasi ciascuno) in un capitolo
  },

  // Bestie e nemici: [uno, plurale, genere] (per «uccise tre lupi», «un'aquila»).
  nemici: {
    lupo: ['un lupo', 'lupi'], orso: ['un orso', 'orsi'], cinghiale: ['un cinghiale', 'cinghiali'], vipera: ['una vipera', 'vipere'],
    aquila: ['un\'aquila', 'aquile'], cani: ['un branco di cani randagi', 'branchi di cani randagi'], cervo: ['un cervo infuriato', 'cervi'],
    ragno: ['un ragno grande come un vitello', 'ragni giganti'], gelo: ['uno spettro del gelo', 'spettri del gelo'],
    bandito: ['un brigante', 'briganti'], ladro: ['un ladro di strada', 'ladri di strada'], rissa: ['una banda di ubriachi', 'risse da osteria'],
    soldato: ['un soldato di casata', 'soldati di casata'], cavaliere: ['un cavaliere avversario', 'cavalieri avversari'],
    battaglia: ['una schiera nemica', 'schiere nemiche'], orda: ['un\'orda', 'orde'],
    nonmorto: ['i morti che camminano', 'i morti che camminano'], wraith: ['uno spettro', 'spettri'], drago: ['un drago', 'draghi'],
    gigante: ['un troll delle pietre', 'troll'], mutaforma: ['un licantropo', 'licantropi'], orchi: ['una banda di orchi', 'bande di orchi'],
    bestiamitica: ['una bestia di leggenda', 'bestie di leggenda'],
  },
  mestieri: { lama: 'uomo d\'arme', ombra: 'esploratore', conoscitore: 'cerusico e uomo di lettere', apprendista: 'ragazzo a bottega' },

  // ─── Aperture di capitolo, per parte della Luce (0 Ghiaccio, 1 Fiore, 2 Sole, 3 Foglia) ───
  stagioni: [
    [ 'Venne il Tempo del Ghiaccio, e le strade si fecero dure sotto gli zoccoli.',
      'Il Tempo del Ghiaccio portò giornate corte e notti lunghe accanto al fuoco.',
      'Col Ghiaccio i fiumi si strinsero fra le rive, e i viandanti si fecero radi.',
      'Fu un Ghiaccio aspro, di quelli che i vecchi contano sulle dita.',
      'Quando tornò il Ghiaccio, nelle stalle si contavano le bestie e nei granai i sacchi.',
      'Il Tempo del Ghiaccio scese sulla regione come un mantello grigio.',
      'Nel Ghiaccio le campane suonavano più presto, e i borghi chiudevano le porte al tramonto.',
      'Il Ghiaccio arrivò senza fretta, e senza fretta se ne andò.' ],
    [ 'Venne il Tempo del Fiore, e i campi tornarono verdi.',
      'Col Fiore le strade si riempirono di mercanti, di pellegrini e di uomini in cerca di guai.',
      'Il Tempo del Fiore sciolse il fango dei sentieri e la lingua delle osterie.',
      'Fu un Fiore piovoso, e i mulini girarono giorno e notte.',
      'Quando sbocciò il Fiore, nei villaggi si arava e nelle rocche si facevano i conti.',
      'Il Fiore portò le prime fiere e le prime contese.',
      'Nel Tempo del Fiore le greggi salirono ai pascoli alti.',
      'Il Fiore venne presto, quell\'anno, e i vecchi dissero che era un cattivo segno.' ],
    [ 'Venne il Tempo del Sole, e la polvere si alzò dalle strade.',
      'Il Tempo del Sole fu caldo e lungo, buono per la mietitura e per la guerra.',
      'Col Sole i fiumi calarono, e i guadi tornarono a essere strade.',
      'Fu un Sole avaro di pioggia, e nei pozzi l\'acqua scese.',
      'Quando arrivò il Sole, i signori contarono i loro uomini.',
      'Il Sole maturò il grano e accorciò la pazienza di molti.',
      'Nel Tempo del Sole i giorni non finivano mai, e le notti erano piene di grilli.',
      'Il Sole di quell\'anno lo ricordano in molti, e non per il raccolto.' ],
    [ 'Venne il Tempo della Foglia, e i boschi si fecero rossi.',
      'Col Tempo della Foglia tornarono le nebbie sui fondovalle.',
      'La Foglia portò la vendemmia e le prime piogge fredde.',
      'Fu una Foglia lunga e mite, di quelle che fanno dimenticare il Ghiaccio che viene.',
      'Quando cadde la Foglia, nei villaggi si salavano le carni e si rammendavano i mantelli.',
      'Il Tempo della Foglia spogliò gli alberi e riempì le cantine.',
      'Nella Foglia i viandanti si affrettavano, per non farsi cogliere dal freddo lontano da casa.',
      'La Foglia di quell\'anno fu breve, e il vento la portò via presto.' ],
  ],
  // Più Tempi in un capitolo (fusi perché poveri di fatti): apertura al posto della stagione.
  piuTempi: [
    'Passarono {N} Tempi senza grandi rivolgimenti, dal {T} in avanti.',
    'Dal {T} in poi, per {N} Tempi, il cronista ebbe poco da annotare: ma qualcosa accadde.',
    'I {N} Tempi a partire dal {T} furono quieti, almeno in apparenza.',
    'Per {N} Tempi, a partire dal {T}, la regione sembrò trattenere il fiato.',
  ],
  // Capitolo senza nulla di notevole.
  vuoto: [
    'Di quel tempo il cronista ha poco da raccontare: le strade, le osterie, il cielo che cambiava.',
    'Nulla, in quei giorni, meritò l\'inchiostro: e anche questo, a suo modo, fu una grazia.',
    'Furono giorni senza storia, di quelli che nessuno ricorda e che tutti, dopo, rimpiangono.',
  ],
  chiuse: [
    'Così finì il {T}.',
    'E il {T} se ne andò, come se ne vanno tutti.',
    'Questo fu il {T}; ciò che venne dopo, lo dirà la pagina seguente.',
    'Del {T} non c\'è altro da dire.',
    'Il {T} finì così, e nessuno lo rimpianse.',
    'Così passò il {T}, e la ruota girò ancora.',
  ],
  compleanno: [
    'In quel Tempo {K} compì {ETA} anni.',
    'Fu allora che {K} compì {ETA} anni, quasi senza accorgersene.',
    '{K} compì {ETA} anni lontano da casa, come ormai gli accadeva sempre.',
    'Per i suoi {ETA} anni nessuno gli fece festa, ma un oste gli offrì da bere.',
  ],

  // ─── Notizie incerte e notizie arrivate tardi ───
  voce: {
    prima: [ 'A sentire i viandanti, ', 'Stando alle voci, ', 'Si raccontava che ', 'Dicono che ', 'Nelle osterie si disse che ',
      'Di bocca in bocca arrivò la voce che ' ],
    dopo: [ ', o almeno così si disse', ': ma era una voce, e non tutti ci credettero', ', se è vero quello che si raccontava',
      ', ma la notizia arrivò confusa', ', a quanto dicevano i mercanti' ],
  },
  tardi: [ 'Solo più tardi si seppe che ', 'Arrivò in ritardo, in quel Tempo, la notizia che ', 'Con molto ritardo si venne a sapere che ',
    'Fu allora che si seppe, a cose fatte, che ' ],

  // ─── Connettivi fra le frasi ───
  connettivi: {
    stesso: [ 'Poco dopo, ', 'Di lì a poco, ', 'Non molto tempo dopo, ', 'Fu allora che ', 'Come se non bastasse, ', 'Intanto ', 'Poi ' ],
    giorni: [ '{GG} dopo, ', 'Passarono {GG}, e ', 'Dopo {GG}, ' ],
    altrove: [ 'Altrove, ', 'Nello stesso Tempo, ', 'Lontano da lì, ', 'In quegli stessi giorni, ', 'Più a {DIR}, ', 'Dalla parte di {L}, ' ],
    paragrafo: [ 'Intanto, ', 'Nello stesso Tempo, ', 'Mentre accadeva tutto questo, ', 'Come se non bastasse, ', '', '', '', { t: 'Più a {DIR}, ', se: 'DIR' } ],
    cavaliere: [ 'Poi ', 'Qualche giorno dopo, ', 'Più tardi, ', 'Prima della fine del Tempo, ', 'Non molto dopo, ', 'Fra un viaggio e l\'altro, ' ],
    leadCavaliere: [ 'Intanto ', 'In quello stesso Tempo ', { t: 'Lontano da queste contese, ', se: 'guerra' }, { t: 'Lontano da quelle guerre, ', se: 'guerra' } ],
  },
  direzioni: ['nord', 'sud', 'est', 'ovest'],

  // ─── Fatti del mondo ───
  fatti: {
    'guerra.dichiarata': [
      '{A} dichiararono guerra {B:a}.',
      '{A} mandarono a dire {B:a} che fra loro c\'era ormai la guerra.',
      'Fu guerra fra {A} e {B}: la vollero {A}, e da {L} partirono i primi armati.',
      'Le insegne {A:di} si mossero contro {B}: era la guerra.',
      '{A} ruppero ogni indugio e portarono la guerra nelle terre {B:di}.',
      'Da {L} {A} lanciarono la sfida: da quel giorno furono in guerra con {B}.',
      'Si seppe presto, ovunque, che {A} avevano dichiarato guerra {B:a}.',
      'Nelle rocche {A:di} si affilavano le spade: la guerra {B:contro} era cominciata.',
      { t: 'Le scaramucce di confine, cominciate {Q}, non si spensero da sole: {A} dichiararono guerra {B:a}.', se: 'R' },
      { t: 'Già {Q} fra {A} e {B} si erano incrociate le spade; ora {A} dichiararono guerra aperta.', se: 'R' },
      { t: 'Il vecchio rancore fra {A} e {B}, che già {Q} aveva fatto scorrere sangue, divenne guerra.', se: 'R' },
      { t: '{A} dichiararono guerra {B:a}, e con loro si schierarono {ALL}.', se: 'alleati' },
      { t: 'Contro {B} non si mossero soltanto {A}: con loro scesero in campo {ALL}.', se: 'alleati' },
    ],
    'guerra.finita.resa': [
      '{P} si arresero, e la guerra con {V} finì.',
      '{P} chiesero pace {V:a}, e la pagarono cara.',
      'Stremati, {P} deposero le armi davanti {V:a}.',
      'La guerra finì con la resa {P:di}: {V} avevano vinto.',
      '{V} ebbero la loro vittoria: {P} si piegarono.',
      { t: 'Finì così, con la resa {P:di}, la guerra {V:contro} cominciata {Q}.', se: 'R' },
      { t: 'Dopo {GG} di guerra, {P} si arresero {V:a}.', se: 'R' },
      { t: 'La guerra che {Q} aveva messo l\'uno contro l\'altro {V} e {P} finì: {P} si arresero.', se: 'R' },
    ],
    'guerra.finita.pace': [
      '{A} e {B} fecero pace, stanchi l\'uno dell\'altro.',
      'Fra {A} e {B} tornò la pace, senza vincitori né vinti.',
      'La guerra fra {A} e {B} si spense da sola, come un fuoco senza legna.',
      '{A} e {B} si scambiarono i prigionieri e giurarono la pace.',
      { t: 'La guerra fra {A} e {B}, cominciata {Q}, finì senza vincitori.', se: 'R' },
      { t: 'Dopo {GG} di guerra, {A} e {B} firmarono la pace: nessuno aveva vinto.', se: 'R' },
    ],
    battaglia: [
      'Presso {L} {V} e {P} si scontrarono in campo aperto: vinsero {V}.',
      '{V} sconfissero {P} in battaglia, presso {L}.',
      'A {L} si combatté dall\'alba al tramonto; alla fine {P} lasciarono il campo {V:a}.',
      'La battaglia di {L} fu {V:di}: {P} si ritirarono contando i morti.',
      'Sotto {L} {P} cercarono battaglia, e la persero.',
      '{V} ebbero la meglio {P:su}, in uno scontro presso {L} che molti ricordano ancora.',
      'Fu a {L} che {V} piegarono {P}, in una battaglia lunga e sanguinosa.',
      { t: 'La guerra cominciata {Q} arrivò allo scontro in campo aperto presso {L}, e vinsero {V}.', se: 'R' },
    ],
    battaglie: [
      '{V} e {P} si scontrarono {N} volte, e quasi sempre vinsero {V}.',
      'Ci furono {N} battaglie fra {V} e {P}; la più dura fu presso {L}.',
    ],
    'assedio.iniziato': [
      '{A} posero l\'assedio a {L}, rocca {B:di}.',
      'Le tende {A:di} si alzarono attorno a {L}: era l\'assedio.',
      '{L}, che era {B:di}, si trovò cinta d\'assedio dagli uomini {A:di}.',
      '{A} strinsero {L} d\'assedio, e dentro le mura {B:di} si cominciò a contare il grano.',
      'Sotto le mura di {L} arrivarono {A}, e non se ne andarono.',
      { t: 'Fu allora che {A} portarono la guerra sotto le mura di {L}.', se: 'R' },
    ],
    'assedio.finito.respinto': [
      'L\'assedio di {L} finì: la rocca resistette, e {B} se ne andarono.',
      '{L} tenne duro, e {B} tolsero l\'assedio a mani vuote.',
      'Le mura di {L} non cedettero: {B} levarono le tende.',
      { t: 'L\'assedio di {L}, cominciato {Q}, finì con la ritirata {B:di}.', se: 'R' },
    ],
    'assedio.finito': [
      'L\'assedio di {L} finì.',
      'Sotto le mura di {L} le armi tacquero.',
    ],
    'borgo.preso': [
      '{L} cadde: ora era {A:di}, tolta {B:a}.',
      '{A} presero {L}, che fino ad allora era stata {B:di}.',
      'Le porte di {L} si aprirono {A:a}: {B} avevano perso la rocca.',
      'Sulle torri di {L} salirono le insegne {A:di}.',
      '{B} persero {L}: la presero {A}, e la tennero.',
      { t: 'L\'assedio di {L}, cominciato {Q}, finì nel peggiore dei modi per {B}: la rocca cadde {A:a}.', se: 'R' },
      { t: '{L}, assediata {Q}, cadde infine nelle mani {A:di}.', se: 'R' },
    ],
    razzia: [
      'Uomini {A:di} razziarono {L}, villaggio {B:di}.',
      'A {L} arrivarono i razziatori {A:di}, e ai contadini restò poco più delle mura delle case.',
      '{L} fu messa a sacco da una banda {A:di}.',
      'Nei campi di {L} bruciarono i covoni: erano passati {A}.',
      'Da {L} si videro alzarsi colonne di fumo: {A} razziavano le terre {B:di}.',
    ],
    razzie: [
      '{L} fu razziata {N} volte dagli uomini {A:di}.',
      'Per {N} volte i razziatori {A:di} tornarono a {L}, e ogni volta portarono via qualcosa.',
      'Le terre {B:di} attorno a {L} furono razziate {N} volte.',
    ],
    scaramuccia: [
      'Sul confine fra {A} e {B}, presso {L}, si incrociarono le spade.',
      'Ci fu una scaramuccia presso {L}, fra uomini {A:di} e {B:di}.',
      'Presso {L} {A} e {B} vennero alle mani, ma nessuno parlò ancora di guerra.',
      'Al confine di {L} morì qualche uomo, in uno scontro fra {A} e {B}.',
    ],
    scaramucce: [
      'Sul confine fra {A} e {B} si combatté {N} volte, in scaramucce senza gloria.',
      'Presso {L} {A} e {B} si scontrarono {N} volte: piccole cose, ma il sangue era vero.',
    ],
    ribellione: [
      '{L} si ribellò {B:a} e tornò {A:a}.',
      'La gente di {L} cacciò gli uomini {B:di} e riaprì le porte {A:a}.',
      'A {L} si alzò la rivolta: la rocca tornò {A:di}.',
      { t: '{L}, presa {Q}, si ribellò {B:a} e tornò {A:a}.', se: 'R' },
    ],
    carestia: [
      'Nelle terre {A:di} mancò il grano, e la fame arrivò prima del Ghiaccio.',
      'La carestia colpì le terre {A:di}: nei mercati di {L} il pane costava come la carne.',
      'Fu un tempo di fame per {A}: i granai di {L} si vuotarono.',
      'Nelle terre {A:di} la gente mangiò radici e ghiande.',
    ],
    morte: [
      'Morì {COME} {TIT} {S}, a capo {A:di}.',
      { t: '{A} piansero {TIT} {S}, morto {COME}.', se: 'uomo' },
      { t: '{A} piansero {TIT} {S}, morta {COME}.', se: 'donna' },
      { t: 'A {L} suonarono le campane a morto: {TIT} {S} {A:di} se n\'era andato {COME}.', se: 'uomo' },
      { t: 'A {L} suonarono le campane a morto: {TIT} {S} {A:di} se n\'era andata {COME}.', se: 'donna' },
      'Morì {COME} {S}, che aveva guidato {A} per molti anni.',
      { t: 'Le insegne {A:di} si listarono a lutto: {S} era morto {COME}.', se: 'uomo' },
      'A {L} si listarono a lutto le insegne {A:di}: {TIT} {S} non c\'era più.',
    ],
    erede: [
      'Il governo {A:di} passò a {S}.',
      '{A} ebbero un nuovo capo: {S}.',
      'A {L} si giurò fedeltà a {S}, nuovo capo {A:di}.',
      'Venne il tempo di {S}, e {A} si strinsero attorno al nuovo capo.',
    ],
    'erede.cugino': [
      'Il nuovo capo {A:di} fu {S}, soltanto un cugino del morto: a {L} nessuno sapeva ancora dire che tipo fosse.',
      'Non c\'erano figli: {A} dovettero accontentarsi di un cugino, {S}.',
      'A guidare {A} fu chiamato {S}, un cugino che pochi conoscevano.',
    ],
    'erede.reggenza': [
      'Il nuovo capo {A:di} era {S}, ancora bambino: governava per lui un reggente.',
      '{A} ebbero per capo {S}, troppo giovane per governare: a {L} comandava un reggente.',
      'L\'erede {A:di}, {S}, era ancora un bambino, e a {L} si temeva per il futuro.',
    ],
    nascita: [
      '{A:a} nacque un erede: {S}.',
      'A {L} si fece festa: era nato {S}, erede {A:di}.',
      'Nella rocca di {L} nacque {S}, e {A} ebbero il loro erede.',
      { t: 'A {L} nacque {S}, figlia ed erede {A:di}.', se: 'donna' },
    ],
    matrimonio: [
      '{S} sposò {S2}, e {A} e {B} divennero parenti.',
      'A {L} si celebrarono le nozze fra {S} e {S2}: un patto fra {A} e {B}, più che un amore.',
      'Le campane di {L} suonarono per le nozze di {S} e {S2}, che legavano {A} {B:a}.',
      '{A} e {B} si unirono con un matrimonio: {S} sposò {S2}.',
      'Per le nozze fra {S} e {S2} si fece festa per tre giorni, e {A} e {B} brindarono insieme.',
    ],
    'alleanza.fatta': [
      '{A} e {B} strinsero alleanza.',
      '{A} e {B} giurarono di combattere dalla stessa parte.',
      'Fra {A} e {B} si firmò un patto d\'alleanza.',
      'A {L} {A} e {B} si strinsero la mano: da allora furono alleati.',
      { t: '{A} e {B}, che {Q} si erano uniti con le nozze, strinsero anche alleanza.', se: 'R' },
    ],
    'alleanza.rotta': [
      '{A} e {B} ruppero la loro alleanza.',
      'L\'alleanza fra {A} e {B} si sciolse, fra accuse e silenzi.',
      'Fra {A} e {B} finì l\'amicizia: il patto fu stracciato.',
      { t: 'L\'alleanza che {A} e {B} avevano stretto {Q} non durò: la ruppero.', se: 'R' },
      { t: 'Non durò il patto fra {A} e {B}, giurato {Q}: lo ruppero.', se: 'R' },
    ],
    'unione.sciolta': [
      '{U} si sciolse.',
      '{U} si sciolse, e non ne restò che il nome.',
      '{U}, che aveva tenuto insieme più casate, si sciolse.',
    ],
    'casata.estinta': [
      '{A} non ci furono più: le loro terre passarono {B:a}.',
      'Si spense la stirpe {A:di}, e {B} ne presero le terre.',
      'Con l\'ultimo {A:di} finì una casata: {B} ne ereditarono le rocche.',
      'Di {A} rimase solo il nome, scolpito su qualche pietra; le loro terre andarono {B:a}.',
      { t: '{A}, che {Q} avevano perso il loro capo, si estinsero: le terre andarono {B:a}.', se: 'R' },
    ],
  },
  // Conseguenze: una frase dopo il fatto (chi guadagna, chi perde, che cosa cambia). Per i fatti importanti.
  conseguenze: {
    'guerra.dichiarata': [
      '{B} chiusero le porte delle rocche e richiamarono gli uomini dai campi.',
      'Sulle strade fra le terre {A:di} e quelle {B:di} si cominciò a viaggiare armati, o a non viaggiare affatto.',
      'Chi aveva parenti oltre il confine smise di andarli a trovare.',
      'Nei mercati di {L} il prezzo del ferro salì in una settimana.',
      'Per {B} cominciava un tempo di veglie sulle mura.',
    ],
    'guerra.finita.resa': [
      '{V} uscivano dalla guerra più ricchi di terre, e di nemici.',
      'Per {P} fu una pace amara, pagata con terre e con orgoglio.',
      'Nelle rocche {P:di} si contarono i vivi; in quelle {V:di} si brindò.',
    ],
    'guerra.finita.pace': [
      'Nessuno aveva vinto, ma i campi tornarono a essere arati.',
      'Le due casate tornarono a commerciare, guardandosi ancora di traverso.',
    ],
    battaglia: [
      '{V} ne uscirono più forti; {P} dovettero contare i morti.',
      'Dopo quella giornata {P} non osarono più uscire in campo aperto.',
      'Si disse che {P} avessero lasciato sul campo i loro uomini migliori.',
      'Per {V} fu una giornata da ricordare; per {P}, una da dimenticare in fretta.',
    ],
    'borgo.preso': [
      'Con {L}, {A} si allargavano verso le terre {B:di}; per {B} era una ferita difficile da rimarginare.',
      'A {L} cambiarono le insegne sulle porte, e con le insegne i gabellieri.',
      'Per {B} era una perdita grave: {L} non era una rocca qualunque.',
      'Chi viveva a {L} imparò in fretta a chi pagare le decime.',
    ],
    'assedio.iniziato': [
      'Dentro le mura di {L} si cominciò a razionare il pane.',
      'Dai villaggi attorno a {L} la gente fuggì verso i boschi.',
      'Per {B} ogni giorno di assedio era un giorno di grano in meno.',
    ],
    'assedio.finito.respinto': [
      'Per {B} fu uno smacco; a {L} si suonarono le campane a festa.',
      'Le mura di {L} ne uscirono annerite, ma in piedi.',
    ],
    ribellione: [
      'Per {B} fu uno smacco: la rocca era stata loro per poco.',
      'A {L} si fece festa per tre giorni; nelle rocche {B:di} no.',
    ],
    morte: [
      'Per {A} si apriva un tempo incerto.',
      'Con la sua morte, i vicini {A:di} cominciarono a fare i conti.',
    ],
    matrimonio: [
      'Da quel giorno fra {A} e {B} non si parlò più di confini.',
      'I vicini di entrambe le casate presero nota di quel legame.',
    ],
    'alleanza.fatta': [
      'Chi confinava con loro cominciò a guardarsi le spalle.',
      'Insieme, {A} e {B} erano una forza con cui tutti dovevano fare i conti.',
    ],
    'alleanza.rotta': [
      'I mercanti che andavano e venivano fra le due terre furono i primi ad accorgersene.',
      'Da alleati a estranei, il passo fu breve; da estranei a nemici, si vedrà.',
    ],
    'casata.estinta': [
      '{B} ne uscivano più grandi, e nessuno osò contestarlo.',
      'Le rocche che erano state {A:di} cambiarono padrone senza che si sguainasse una spada.',
    ],
    carestia: [
      'Il prezzo del grano salì anche nelle terre vicine.',
      'Per {A} non c\'erano uomini da mandare in guerra: c\'erano bocche da sfamare.',
    ],
    'unione.sciolta': [
      'Ogni casata che ne faceva parte tornò a fare da sé.',
    ],
  },
  // Il bilancio di una guerra che dura da capitoli prima (punti: battaglie vinte, rocche prese, assedi respinti).
  bilancio: {
    pende: [
      'Da quando era cominciata, {Q}, la guerra aveva dato più {V:a} che {P:a}.',
      'A conti fatti, dopo tutto ciò che era successo da {Q}, la bilancia pendeva dalla parte {V:di}.',
      'Chi teneva il conto, da {Q} in poi, dava ormai per vincitori {V}.',
    ],
    pari: [
      'Da quando era cominciata, {Q}, nessuna delle due parti era riuscita a prevalere.',
      'Dopo tutto ciò che era successo da {Q}, la guerra non aveva ancora un vincitore.',
    ],
  },
  // A fine capitolo: com'era cambiata la situazione (guerre aperte, rocche passate di mano).
  situazione: {
    guerre: [
      'Alla fine del {T}, si combatteva ancora: {ELENCO}.',
      'Quando il {T} finì, restavano aperte {N} guerre: {ELENCO}.',
      'Così, alla fine del {T}, la regione era ancora in armi: {ELENCO}.',
    ],
    guerra: [
      'Alla fine del {T}, restava aperta la guerra fra {A} e {B}.',
      'Quando il {T} finì, {A} e {B} erano ancora in guerra.',
    ],
    pace: [
      'Alla fine del {T}, per la prima volta da molto tempo, nella regione non si combatteva.',
      'Quando il {T} finì, le spade erano nei foderi: nessuna guerra era aperta.',
    ],
    prese: [
      '{A} ne uscivano con {N} rocche in più.',
      'Di quel Tempo, {A} guadagnarono {N} rocche.',
    ],
    presa: [
      '{A} ne uscivano con una rocca in più, e {B} con una in meno.',
      'Di quel Tempo, a guadagnare terre furono {A}, a perderle {B}.',
    ],
  },
  // Una guerra di cui, in questo capitolo, non giunsero notizie.
  silenzio: [
    'Della guerra fra {A} e {B}, cominciata {Q}, non giunsero notizie: forse si combatteva ancora, forse no.',
    'Fra {A} e {B} la guerra cominciata {Q} continuava, ma lontano dagli occhi del cronista.',
    'Nessuna notizia, in quel Tempo, della guerra fra {A} e {B}.',
  ],
  // Il cavaliere che serve due casate in guerra fra loro.
  doppio: [
    'Non tutti, a {L}, gradirono che {K} servisse {A} e insieme {B}, che erano in guerra fra loro: c\'era chi lo chiamava prudente, e chi voltagabbana.',
    'Servire {A} e {B}, che si facevano la guerra, era un gioco pericoloso; {K} lo giocò, e qualcuno se lo segnò.',
    'Nelle osterie si notò che {K} prendeva soldi da {A} e da {B}, che pure si combattevano.',
  ],
  // Le altre contese, in una riga sola.
  altreGuerre: [
    'Altre guerre, più lontane, continuavano: {ELENCO}.',
    'Di altre contese giunse appena l\'eco: {ELENCO}.',
    'Si combatteva anche altrove: {ELENCO}.',
  ],
  // Guerre in corso (per l'elenco e l'apertura).
  guerraCorta: [ 'quella fra {A} e {B}', '{A} contro {B}' ],

  // ─── Il cavaliere ───
  cavaliere: {
    'vittoria.bestia': [
      '{K} uccise {NB} presso {L}.',
      'Nei boschi di {L} {K} diede la caccia a {NB}, e non tornò a mani vuote.',
      'A {L} si parlò a lungo di {K}, che aveva ucciso {NB}.',
      'I pastori di {L} ringraziarono {K}: aveva ucciso {NB}.',
      '{K} affrontò {NB} nei dintorni di {L}, e ne uscì vincitore.',
    ],
    'vittoria.umano': [
      '{K} mise in fuga {NB} presso {L}.',
      'Sulla strada di {L} {K} incontrò {NB}, e dopo di allora quella strada fu più sicura.',
      'A {L} {K} si batté contro {NB}, e vinse.',
      '{K} ebbe ragione di {NB}, nei pressi di {L}.',
      'Presso {L} {K} incrociò la spada con {NB}, e fu lui a restare in piedi.',
    ],
    'vittoria.mitico': [
      '{K} affrontò {NB} presso {L}, e ne uscì vivo: da allora i cantastorie hanno un verso in più.',
      'Presso {L} {K} si trovò davanti {NB}. Lo raccontano ancora, e ogni volta la storia è più lunga.',
      'Quello che {K} fece presso {L}, contro {NB}, lo si racconta sottovoce, come si raccontano le cose vere.',
    ],
    sconfitta: [
      '{K} fu battuto da {NB} presso {L}, e ne portò i segni per giorni.',
      'Presso {L} {K} ebbe la peggio contro {NB}, e se la cavò per poco.',
      'Non tutti gli scontri andarono bene: a {L} {K} finì a terra, battuto da {NB}.',
    ],
    fuga: [
      { t: 'Più d\'una volta {K} dovette voltare il cavallo e fuggire.', se: 'molte' },
      'Presso {L} {K} scelse la fuga davanti a {NB}: un cavaliere morto non serve a nessuno.',
      'A {L} {K} si ritirò davanti a {NB}, e non se ne vergognò.',
    ],
    parlamento: [
      '{K} convinse {NB} a deporre le armi senza colpo ferire, presso {L}.',
      'A {L} {K} parlò invece di combattere, e la cosa finì senza sangue.',
    ],
    vittorie: [
      'In tutto, in quel Tempo, {K} vinse {N} scontri.',
      'Fra un viaggio e l\'altro, {K} si batté {N} volte, e vinse sempre.',
    ],
    'incarico.riuscito': [
      'A {L} {K} portò a termine «{T}».',
      'La faccenda che a {L} chiamavano «{T}» la risolse {K}.',
      'A {L} si ricordano ancora di {K} per «{T}».',
      '{K} tornò a {L} a cose fatte: la faccenda di «{T}» era sistemata.',
      'Per «{T}», a {L}, {K} ebbe la sua paga e qualche parola buona.',
    ],
    'incarico.committente': [
      'Per conto {A:di}, a {L}, {K} portò a termine «{T}».',
      '{A} affidarono a {K} «{T}», e non ebbero a pentirsene.',
    ],
    'incarico.fallito': [
      'Non tutto andò bene: a {L} «{T}» finì male, e se ne ricordarono.',
      'A {L} {K} fallì «{T}», e la cosa gli bruciò a lungo.',
      'La faccenda di «{T}», a {L}, andò storta: {K} non riuscì a sistemare le cose.',
    ],
    incarichi: [
      'In quel Tempo {K} portò a termine {N} incarichi, il più noto a {L}: «{T}».',
      '{K} lavorò molto, quel Tempo: {N} incarichi riusciti, e fra tutti «{T}», a {L}.',
    ],
    giura: [
      '{K} piegò il ginocchio davanti {A:a} e giurò di servirli.',
      'A {L} {K} giurò fedeltà {A:a}: da cavaliere di ventura divenne uomo loro.',
      'Fu in quel Tempo che {K} prese servizio presso {A}, con giuramento solenne.',
    ],
    scioglie: [
      '{K} sciolse il giuramento che lo legava {A:a}.',
      'Fra {K} e {A} finì il servizio: il giuramento fu sciolto.',
      { t: '{K} lasciò il servizio {A:di}, a cui aveva giurato {Q}.', se: 'R' },
    ],
    titolo: [
      'Fu in quel Tempo che la gente cominciò a chiamarlo {T}.',
      'Nelle osterie, ormai, per dire {K} si diceva {T}.',
      'Da allora, per molti, {K} fu {T}.',
      'Qualcuno, a {L}, lo chiamò per primo {T}; il nome gli restò addosso.',
    ],
    'stima.su': [
      'Presso {A} il suo nome salì: ora lo tenevano per {LIV}.',
      '{A} cominciarono a guardarlo con altri occhi: per loro era {LIV}.',
      'Nelle terre {A:di} lo si teneva ormai per {LIV}.',
    ],
    'stima.giu': [
      'Presso {A} il suo nome scese: ora lo tenevano per {LIV}.',
      '{A} non lo vedevano più di buon occhio: per loro era {LIV}.',
      'Nelle terre {A:di} si parlava di lui con fastidio: per loro era {LIV}.',
    ],
    fama: [
      'Il suo nome correva ormai {LIV}.',
      'Di {K} si parlava ormai {LIV}.',
      'A quel tempo il nome di {K} era noto {LIV}.',
    ],
    viaggio: [
      '{K} viaggiò molto, e vide per la prima volta {ELENCO}.',
      'Le strade lo portarono lontano: a {ELENCO}, dove nessuno lo conosceva.',
      'Fu un Tempo di strade: {K} conobbe {ELENCO}.',
    ],
    arco: [
      'Fu in quei giorni che si compì «{T}».',
      'E fu allora che {K} visse ciò che i cantastorie chiamano «{T}».',
    ],
    'arco.fallito': [
      'Ciò che i cantastorie chiamano «{T}» andò male per {K}.',
    ],
    quiete: [
      'Poi {K} si fermò, per {N} anni. Lasciò la spada al chiodo e il cavallo al pascolo.',
      'Per {N} anni {K} non prese più la strada: visse quieto, mentre il mondo andava avanti senza di lui.',
    ],
  },
  // ─── Imprese: gli incarichi importanti, in 2–3 frasi (contesto, riassunto, conseguenza) ───
  // Il riassunto viene dal catalogo (js/data/incarichi.js, campo `libro: { riuscito, fallito }`, sessione Missioni); se
  // manca, una di queste frasi generiche. Segnaposti: {K} {L} {A} (la casata committente).
  impresa: {
    'contesto.guerra': [
      'Erano giorni di guerra per {A}, contro {B}, e a {L} servivano uomini fidati.',
      'Con la guerra {B:contro} che non dava tregua, {A} cercavano spade di cui fidarsi.',
      'Mentre {A} combattevano {B}, a {L} qualcuno pensò a {K}.',
      'La guerra {B:contro} chiedeva uomini, e {A} pensarono a {K}.',
    ],
    'contesto.casata': [
      'A {L} lo mandarono a chiamare gli uomini {A:di}.',
      'Fu a {L} che {A} posero gli occhi su {K}.',
      'A {L} un messo {A:di} lo cercò per tutte le locande.',
      '{A} avevano bisogno di qualcuno che sapesse tacere, e a {L} trovarono {K}.',
      'Gli uomini {A:di} avevano sentito parlare di {K}, e vennero a cercarlo.',
      'Fu un messo {A:di} a portargli la proposta.',
    ],
    'contesto.popolo': [
      'A {L} la gente non sapeva più a chi rivolgersi.',
      'A {L} qualcuno chiese aiuto a {K}, e lui non si tirò indietro.',
      'Fu a {L} che {K} si trovò in mezzo a una faccenda più grande di quanto sembrasse.',
      'Qualcuno chiese aiuto a {K}, e lui non si tirò indietro.',
      'Non era cosa che lo riguardasse, ma {K} non volle voltarsi dall\'altra parte.',
    ],
    'casata.riuscito': [
      '{A} gli affidarono un compito delicato, di quelli che non si danno al primo venuto, e {K} lo portò a termine.',
      'Il compito era delicato e il silenzio d\'obbligo: {K} fece ciò che {A} chiedevano, e lo fece bene.',
      '{K} servì {A} in una faccenda che a corte si preferiva non nominare, e ne uscì con onore.',
      'Per conto {A:di} {K} si occupò di una questione che richiedeva prudenza più che spada, e la risolse.',
      '{A} misero nelle sue mani una cosa che contava, e lui non li deluse.',
      'Ciò che {A} gli chiesero non fu facile, né senza pericolo; ma {K} tornò con quello che volevano.',
    ],
    'casata.fallito': [
      '{A} gli affidarono un compito delicato, ma le cose andarono storte, e {K} tornò a mani vuote.',
      'Il compito che {A} gli avevano affidato fallì, e la colpa, giusta o no, ricadde su di lui.',
      'Per conto {A:di} {K} si mise in una faccenda delicata, e ne uscì peggio di come ci era entrato.',
    ],
    'popolo.riuscito': [
      '{K} se ne prese carico e, non senza rischio, ne venne a capo.',
      'Ci volle del coraggio, e anche un po\' di fortuna: {K} ne venne a capo.',
      'Non era cosa da poco, e c\'era chi ci aveva già rimesso la pelle; {K} la portò a termine.',
    ],
    'popolo.fallito': [
      '{K} ci provò, ma la faccenda gli sfuggì di mano.',
      'Non bastò il coraggio: le cose finirono male, e {K} lo seppe per primo.',
    ],
    'dopo.su': [
      'Da allora, presso {A}, il suo nome valeva qualcosa.',
      '{A} se ne ricordarono, e non per poco.',
      'Da quel giorno, alla corte {A:di}, il suo nome si pronunciava con rispetto.',
      'A {L} ne parlarono per molte sere, e {A} non lo dimenticarono.',
    ],
    'dopo.giu': [
      '{A} non lo dimenticarono, e non in bene.',
      'Presso {A}, da allora, lo si guardò con sospetto.',
    ],
    'dopo.popolo': [
      'A {L} se ne parlò per molte sere.',
      'A {L} c\'è ancora chi lo ricorda.',
      'Era il genere di cosa che la gente non dimentica.',
      'Se ne parlò a lungo, nelle sere d\'inverno.',
    ],
  },
  // Battaglie e assedi a cui il cavaliere prese parte.
  campo: {
    'battaglia.vinta': [
      'Presso {L} {K} combatté nelle file {A:di} contro {B}, e quella sera vide i nemici voltare le spalle.',
      'Quando {A} e {B} si scontrarono presso {L}, {K} era fra i cavalieri {A:di}; e fu una vittoria.',
    ],
    'battaglia.persa': [
      'Presso {L} {K} combatté per {A} contro {B}; la giornata fu persa, e lui tornò vivo per miracolo.',
      'Fra le file {A:di}, presso {L}, {K} vide la sconfitta da vicino, e non la dimenticò.',
    ],
    'assedio.vinta': [
      'Sotto le mura di {L} {K} era con {A}, e vide la rocca aprire le porte.',
      '{K} passò l\'assedio di {L} nel campo {A:di}, fra il fango e le scale, fino alla resa.',
    ],
    'assedio.persa': [
      'All\'assedio di {L} {K} era con {A}; le mura tennero, e dovettero levare le tende.',
      '{K} passò molti giorni sotto le mura di {L} con {A}, e se ne andò senza averle viste cadere.',
    ],
  },
  // Gli scontri che cambiano la storia (gli altri non entrano).
  svolta: {
    prima: [
      'A {L} {K} vinse il suo primo scontro da cavaliere, contro {NB}: non era più soltanto un ragazzo con una spada.',
      'Il primo nemico che {K} vinse da cavaliere fu {NB}, presso {L}; non lo avrebbe dimenticato.',
    ],
    ferita: [
      'Presso {L} {K} fu ferito gravemente da {NB}, e per giorni non si seppe se ne sarebbe uscito.',
      'A {L} {NB} lasciò su {K} una ferita che porta ancora; per molti giorni non poté reggere la spada.',
    ],
    cavallo: [
      'Presso {L} {K} perse il suo cavallo, e dovette proseguire a piedi, come un pellegrino.',
      'A {L} il cavallo di {K} cadde, e non si rialzò più.',
    ],
  },
  seguito: {
    entra: [
      'A {L} si unì a lui {C}, {M}.',
      '{K} prese con sé {C}, {M}, che aveva conosciuto a {L}.',
      'Da {L} {K} non ripartì da solo: con lui veniva {C}, {M}.',
    ],
    esce: [
      '{C} lo lasciò, e prese la sua strada.',
      'Le strade di {K} e di {C} si divisero.',
      '{C} se ne andò, senza rancore e senza addii.',
    ],
    muore: [
      '{C} cadde al suo fianco, e {K} lo seppellì a {L}.',
      'A {L} {K} perse {C}: lo seppellì dove era caduto.',
    ],
    covo: [
      'Presso {L} {K} fece suo un covo, e ci lasciò qualcuno a guardia.',
      '{K} prese possesso di un covo vicino a {L}.',
    ],
    'covo.perso': [
      'Il covo di {L} andò perduto.',
      '{K} perse il covo presso {L}.',
    ],
  },

  // ─── Rubriche («Nel quale si narra …») ───
  rubriche: {
    'guerra.dichiarata': [ 'come {A} portarono guerra {B:a}', 'della guerra fra {A} e {B}' ],
    'guerra.finita.resa': [ 'della resa {P:di}', 'di come finì la guerra fra {V} e {P}' ],
    'guerra.finita.pace': [ 'della pace fra {A} e {B}' ],
    battaglia: [ 'della battaglia di {L}', 'di come {V} vinsero presso {L}' ],
    'assedio.iniziato': [ 'dell\'assedio di {L}' ],
    'assedio.finito.respinto': [ 'di come {L} resistette' ],
    'borgo.preso': [ 'della caduta di {L}', 'di come {A} presero {L}' ],
    ribellione: [ 'della rivolta di {L}' ],
    carestia: [ 'della fame nelle terre {A:di}' ],
    morte: [ 'della morte di {S}', 'di come {A} rimasero senza {TIT}' ],
    matrimonio: [ 'delle nozze di {S} e {S2}' ],
    'alleanza.fatta': [ 'dell\'alleanza fra {A} e {B}' ],
    'alleanza.rotta': [ 'di come si ruppe il patto fra {A} e {B}' ],
    'unione.sciolta': [ 'della fine {U:di}' ],
    'casata.estinta': [ 'della fine {A:di}' ],
    // cavaliere
    'vittoria.bestia': [ 'di come {K} uccise {NB}', 'della caccia di {L}' ],
    'vittoria.umano': [ 'di come {K} vinse presso {L}' ],
    'vittoria.mitico': [ 'di ciò che {K} affrontò presso {L}' ],
    'incarico.riuscito': [ 'della faccenda detta «{T}»', 'di come {K} risolse «{T}»' ],
    'incarico.committente': [ 'di come {K} servì {A}' ],
    incarichi: [ 'dei lavori di {K}' ],
    giura: [ 'del giuramento di {K}' ],
    scioglie: [ 'di come {K} lasciò {A}' ],
    titolo: [ 'di come {K} divenne {T}' ],
    entra: [ 'di come {C} si unì a {K}' ],
    arco: [ 'di ciò che si chiamò «{T}»' ],
    quiete: [ 'degli anni quieti' ],
    sconfitta: [ 'della sconfitta di {K} presso {L}' ],
    impresa: [ 'di come {K} servì {A}', 'di ciò che {K} fece a {L}' ],
    'impresa.popolo': [ 'di ciò che {K} fece a {L}' ],
    campo: [ 'della giornata di {L}', 'di come {K} combatté per {A}' ],
    'svolta.prima': [ 'della prima vittoria di {K}' ],
    'svolta.ferita': [ 'della ferita di {K}' ],
    'svolta.cavallo': [ 'di come {K} perse il cavallo' ],
    muore: [ 'della morte di {C}' ],
  },

  // ─── Capitolo d'apertura ───
  apertura: {
    titolo: 'Come stavano le cose',
    regno: [
      'Quando comincia questa cronaca, la regione era divisa fra {N} casate.',
      'Al principio di queste pagine, {N} casate si dividevano la regione, e nessuna si fidava delle altre.',
      'In quel tempo la regione apparteneva a {N} casate, grandi e piccole.',
    ],
    potente: [
      'I più potenti erano {A}, che da {L} tenevano {N} rocche sotto {TIT} {S}.',
      'Su tutti spiccavano {A}: da {L}, {TIT} {S} comandava su {N} rocche.',
    ],
    altra: [
      '{A} avevano la loro sede a {L}, e li guidava {S}.',
      'A {L} sedevano {A}, sotto {TIT} {S}.',
      '{A}, a {L}, obbedivano a {S}.',
    ],
    piccole: [ 'Le altre casate erano piccole, e contavano poco: {ELENCO}.', 'Contavano meno {ELENCO}.' ],
    guerre: [ 'Si combatteva già: {ELENCO}.', 'C\'erano guerre in corso: {ELENCO}.' ],
    pace: [ 'Per il momento, nessuna guerra aperta: ma i confini erano pieni di rancori.', 'Non c\'erano guerre, quell\'anno, ma nessuno ci contava.' ],
    alleanze: [ 'Erano alleati {ELENCO}.', 'Si sapeva di alcune alleanze: {ELENCO}.' ],
    nemici: [ 'Fra {A} e {B} correva vecchio rancore.', '{A} e {B} non si potevano vedere.' ],
    unione: [ '{U} legava più casate sotto un solo capo.' ],
    cavaliere: [
      'In quel tempo finì la sua Veglia {K}, un giovane di {ETA} anni, a {L}.',
      'Fu allora che, a {L}, {K} vegliò l\'ultima notte e si alzò cavaliere: aveva {ETA} anni.',
      { t: 'A {L}, terre {A:di}, un ragazzo di {ETA} anni finì la sua Veglia: era {K}, e questa è la sua cronaca.', se: 'A' },
    ],
    signore: [ 'Giurò fedeltà {A:a}, i signori di quelle terre.', 'Scelse di servire {A}, e di questo giuramento si dirà.' ],
    ventura: [ 'Non giurò a nessuno: scelse la ventura, e la strada.', 'Scelse la ventura: nessun signore, nessun padrone, solo la strada.' ],
  },
  // ─── Proemio: la prima pagina del libro, solo nelle Storie nuove (chiesto dall'utente, 7/12/2026) ───
  // Si apre da sola all'inizio della Storia; poi resta nel libro. A metà fra cronaca e invito al lettore. Nessuna
  // istruzione esplicita: ciò che serve sapere detto come saggezza da cronista. Segnaposti: {NOME} {ETA} {BORGO}
  // {A} (la casata del borgo, con il soprannome alla prima comparsa) {QUANDO} («al primo giorno del Tempo del Ghiaccio…»).
  proemio: {
    titolo: 'Proemio',
    sottotitolo: 'Al lettore',
    paragrafi: [
      [ 'Questa è la cronaca di {NOME}, garzone di {ETA} anni, nato a {BORGO}, borgo murato ai piedi della rocca {A:di}. La storia comincia lì, {QUANDO}, con un ragazzo che vorrebbe gli speroni e non ha che poche monete in tasca.',
        'Qui si narra di {NOME}, che a {ETA} anni era soltanto un garzone a {BORGO}, il borgo murato che sta all\'ombra della rocca {A:di}. Tutto cominciò {QUANDO}: un ragazzo, pochi soldi, e la voglia di cingere un giorno gli speroni.' ],
      [ 'Il regno attorno è vasto, e non aspetta nessuno: borghi e città fra le mura, rocche di casate che oggi si alleano e domani si fanno guerra; e poi villaggi, mulini, monasteri, rovine, e luoghi di cui si parla a bassa voce. Lo si attraversa a piedi o a cavallo, oppure sulla Carta, quando la strada è lunga.',
        'Il regno che lo circonda è grande, e non si ferma ad aspettare: borghi e città dietro le mura, casate che si stringono la mano e poi si fanno guerra; villaggi, mulini, monasteri, rovine, e certi luoghi che i vecchi nominano sottovoce. Lo si percorre a piedi, a cavallo, o sulla Carta, se il cammino è lungo.' ],
      [ 'Sulla Carta la strada corre veloce. Ma chi la percorre di persona trova ciò che dalla Carta non si vede: incontri, imprevisti, e a volte la fortuna. Per questo i viaggiatori accorti, sulle lunghe distanze, fanno un tratto sulla Carta e uno di persona.',
        'Sulla Carta i giorni di cammino passano in un soffio; ma la strada fatta di persona riserva incontri, imprevisti e qualche fortuna che dalla Carta non si vedono. Sulle lunghe distanze, chi ha esperienza alterna la Carta e la strada.' ],
      [ 'In ogni luogo si può entrare. Alle porte e fra la gente c\'è sempre qualcuno con cui parlare: chi offre un lavoro, chi chiede aiuto, chi vende, chi sa qualcosa che gli altri ignorano.',
        'Ogni porta può aprirsi. Sulle soglie e fra la gente c\'è sempre qualcuno con cui parlare: chi cerca braccia, chi cerca aiuto, chi ha qualcosa da vendere, chi conosce un segreto.' ],
      [ 'Per andare avanti servono due cose. La forza, che cala con la fatica e torna mangiando e riposando; e per riposare davvero ci vuole un tetto amico: una taverna, la foresteria dei frati, un fienile, la casa di chi ti accoglie. E l\'oro, che nel mondo si trova in molti modi: quali, sta a chi legge scoprirlo.',
        'Due cose servono, a chi vuole andare lontano. La forza, che la fatica consuma e che il cibo e il sonno restituiscono; e il sonno buono si trova sotto un tetto amico, in una taverna, presso i frati, in un fienile. E l\'oro, che si guadagna in tanti modi; scoprire quali è parte del cammino.' ],
      [ 'Il tempo scorre anche quando il cavaliere sta fermo. Le stagioni passano, i signori invecchiano, le guerre cominciano e finiscono senza chiedere permesso. Questo libro le annoterà, Tempo dopo Tempo, insieme a ciò che {NOME} farà, e a ciò che non farà.',
        'E il tempo non si ferma, nemmeno quando il cavaliere riposa. Le stagioni girano, i signori invecchiano, le guerre si accendono e si spengono senza chiedere permesso. Queste pagine le seguiranno, Tempo dopo Tempo, accanto a ciò che {NOME} saprà fare, e a ciò che lascerà a metà.' ],
    ],
    chiusa: [ 'Che la cronaca cominci.', 'Si volti la pagina.' ],
  },
  // Capitolo per i salvataggi di prima del Libro: ciò che si sapeva già.
  prima: {
    titolo: 'Prima di queste pagine',
    inizio: [ 'Di ciò che accadde prima che il cronista prendesse la penna si sa poco, e lo si dice in breve.' ],
    regno: [ 'Quando il cronista prese la penna, la regione era divisa fra {N} casate.', 'Quando cominciano queste pagine, {N} casate si dividevano la regione.' ],
  },
  // Anni di quiete: un capitolo solo.
  quiete: {
    titolo: 'Gli anni quieti',
    mondo: [ 'Il regno, intanto, non si fermò ad aspettarlo.', 'Senza di lui, il mondo andò avanti.', 'Ma il regno non conobbe quiete.' ],
  },
};
