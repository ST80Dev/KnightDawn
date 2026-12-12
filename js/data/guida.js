// Knight Dawn — Usanze del regno: le spiegazioni della prima volta (deciso dall'utente il 4/12/2026).
// Dopo la Veglia, quando qualcosa di nuovo si presenta al cavaliere per la prima volta, il cronista dice in poche righe
// che cosa rappresenta e che cosa apre (possibilità e doveri), senza numeri, senza dire come risolvere le cose né che
// cosa convenga fare. Ogni nota esce una volta sola per partita (nel salvataggio) e resta nel diario, «Usanze».
// In Storia sono accese; in Libera spente, ma si accendono dal menu (nuova partita) o dal diario.
// NIENTE contenuti degli incarichi qui (docs/MISSIONI.md è nascosto all'utente).
// Script classico, senza grafica né DOM: main.js lo legge come globale (Guida) e mostra le note (avvisi e diario).
//
// Agganci (chi chiama Guida.spiegaUnaVolta(id)):
//   cavaliere, via.giurata, via.ventura   main.js, investitura (mostraGiuramento)
//   luogo.borgo, luogo.citta, luogo.villaggio, luogo.monastero   main.js, entrando da cavaliere (controllaUsanze)
//   notte                                 main.js, sera o notte fuori dai luoghi abitati (controllaUsanze)
//   notizie, mondo                        main.js, la prima notizia saputa; il primo fatto di guerra o di signori (riceviNotizia)
//   incarichi                             main.js, il primo incarico accettato
//   attesa                                main.js, la prima volta che si attende (T in Storia)
//   terre.nemiche                         main.js, il primo borgo nemico (controllaBorghiNemici)
//   cronaca.guerra, cronaca.assedio, cronaca.signore   main.js, effetti visibili della cronaca (primaVoltaCronaca, fazioni)
//   carta.politica                        cartaVista.js, la prima volta che si accende la Carta politica
//   seguito.compagno, seguito.apprendista, seguito.covo, seguito.stalla   G5 (interfaccia del seguito)
//   stima.genti                           main.js, il primo evento alla porta legato alla stima della casata del luogo
//   rocca.caccia, rocca.riscatto          main.js, il primo evento alla porta con ev.guida (canile, falconiera, segrete)

// I testi hanno scelte {a|b} (js/data/voci.js, Voci.componi): stesso contenuto, parole diverse da una partita all'altra;
// dentro la stessa partita la nota resta sempre uguale (Guida.voce: filo fisso per id).
const GUIDA_VOCI = [
  { id: 'cavaliere', titolo: 'Il nome del cavaliere',
    testo: '{Gli speroni sono solo il primo gradino|Con gli speroni comincia tutto, non finisce}. Da qui il tuo nome cresce con ciò che vivi: '
      + '{scontri, incarichi, luoghi nuovi, imprese di cui si parla|imprese di cui si parla, incarichi, scontri, luoghi mai visti}; '
      + '{la stessa fatica, ripetuta, insegna sempre meno|chi rifà sempre la stessa cosa impara sempre meno}. Accanto al rango contano l\'Onore, '
      + 'che è la parola data e mantenuta, e la stima di ciascuna casata, che si {guadagna e si perde|conquista e si perde} con i fatti. '
      + '{Il diario tiene il conto di entrambi|Di entrambi tiene il conto il diario}.' },
  { id: 'via.giurata', titolo: 'Il giuramento',
    testo: 'Hai un signore. {I suoi castelli ti devono un letto e le sue terre protezione|Nei suoi castelli c\'è un letto per te, e le sue terre ti proteggono}; '
      + 'tu gli devi la spada quando chiama alle armi, e i suoi nemici sono i tuoi. Porti i suoi colori: {chi li vede sa chi servi|chiunque li veda sa a chi hai giurato}, nel bene e nel male. '
      + 'Un giuramento si può sciogliere, al palazzo del signore; ma passare a un suo rivale è tradimento, e il tradimento '
      + '{si paga in Onore e non si dimentica|costa Onore, e nessuno lo dimentica}.' },
  { id: 'via.ventura', titolo: 'La ventura',
    testo: 'Non servi nessuno: lavori a contratto, {per chi paga e finché dura il patto|finché il patto dura e chi paga paga}. Nessuno ti chiama alle armi, ma '
      + '{nessun castello ti deve un letto e nessuno ti protegge|nessuno ti deve un letto né ti copre le spalle}. Porti i tuoi colori. {Un giorno|Quando vorrai} potrai giurare fedeltà '
      + 'a una casata che ti accetti, al palazzo del suo signore; e da lì lasciarla, in pace o tradendo, con quel che ne segue.' },
  { id: 'luogo.borgo', titolo: 'Borghi e rocche',
    testo: '{Un borgo vive all\'ombra della sua rocca|Ogni borgo vive sotto la sua rocca}. Al palazzo siede il signore: lì si chiede udienza, si giura o ci si '
      + 'congeda. Al mercato si compra e si vende; all\'osteria si mangia, si dorme e si ascolta, {perché l\'oste sa sempre qualcosa|e l\'oste qualcosa sa sempre}. '
      + '{Alle porte c\'è chi cerca un braccio armato, e chi ti guarda i colori prima di farti entrare|Alle porte c\'è chi cerca braccia armate, e chi guarda i tuoi colori prima di aprire}.' },
  { id: 'luogo.citta', titolo: 'Le città',
    testo: 'Una città non ha un signore solo: la governa il comune, {con i suoi registri e i suoi notai|fra registri, notai e consigli}. Se ne può diventare '
      + 'cittadini senza giurare a una casata, e chi è dei loro trova un letto e le cure. Ma il comune ha i suoi nemici, e '
      + '{chi ne serve uno non resta a lungo nei suoi registri|chi serve uno di loro non resta a lungo fra i cittadini}.' },
  { id: 'luogo.villaggio', titolo: 'I villaggi',
    testo: 'Nei villaggi non ci sono palazzi: c\'è gente che lavora la terra e {sa quel che succede nei dintorni|conosce ogni sentiero dei dintorni}. Dove ci '
      + 'sono la pieve, la locanda o il fabbro si trova lavoro a giornata e qualche richiesta d\'aiuto; nelle frazioni solo '
      + 'case e campi. Dappertutto, notizie di prima mano, {a volte già vecchie, a volte sbagliate|non sempre fresche, non sempre giuste}.' },
  { id: 'luogo.monastero', titolo: 'I monasteri',
    testo: '{Dietro queste mura vive un ordine, non una casata|Qui comanda un ordine, non una casata}: ha la sua regola, la sua stima per te, i suoi amici e i suoi '
      + 'nemici. Si può entrare fra i confratelli laici senza lasciare il proprio signore, e chi è dei loro trova {un letto e le cure dei frati|le cure dei frati e un letto}.' },
  { id: 'notte', titolo: 'La notte fuori dalle mura',
    testo: '{Fuori dalle mura il buio è vero|Lontano dalle mura, la notte è nera davvero}. Una torcia fa strada fino all\'alba (L); chi ha l\'acciarino può accendere un '
      + 'fuoco dove trova legna (R), e il fuoco tiene {lontani il freddo e le bestie|lontane le bestie e il freddo}. Le capanne dei pastori danno un tetto, '
      + 'a volte un ospite. {All\'addiaccio si dorme lo stesso, ma non sempre tranquilli|Si dorme anche all\'addiaccio, ma non sempre in pace}.' },
  { id: 'attesa', titolo: 'Attendere',
    testo: 'Fermo, a piedi o in sella, puoi lasciar passare il tempo (T): il mondo va avanti come se camminassi, con la '
      + 'fame, le paghe e le notizie. Si riprende un poco di fiato, meno che dormendo. {Al riparo nessuno ti disturba|Sotto un tetto nessuno viene a cercarti}; '
      + 'all\'aperto chi aspetta può essere trovato, e un fuoco tiene lontane le bestie. Se arriva qualcosa, l\'attesa finisce.' },
  { id: 'notizie', titolo: 'Le notizie',
    testo: 'Quel che accade nel mondo non arriva subito, né tutto insieme: viaggia con {mercanti, corrieri e pellegrini|pellegrini, mercanti e corrieri}. '
      + '{Prima del fatto certo corre la voce, e la voce può sbagliare|La voce arriva prima del fatto certo, e non sempre dice il vero}. Le notizie si sentono entrando nei borghi e nei '
      + 'villaggi, e le raccontano i passanti, i pastori, gli osti. Nel diario resta quel che sai, quando e dove l\'hai saputo.' },
  { id: 'mondo', titolo: 'Il mondo si muove',
    testo: 'Le casate non stanno ferme ad aspettarti: {si fanno guerra, assediano rocche, si alleano e si voltano le spalle|si alleano, si tradiscono, si fanno guerra e assediano rocche}; '
      + 'i signori muoiono e altri prendono il loro posto. Un borgo può cambiare padrone, e con lui chi ti apre la porta. '
      + '{Ciò che sapevi ieri oggi può essere vecchio|Quel che era vero ieri, oggi può non esserlo più}.' },
  { id: 'cronaca.guerra', titolo: 'Terre in guerra',
    testo: 'Qui si combatte. Sulle strade di una guerra passano {soldati, razziatori e gente in fuga|gente in fuga, soldati e razziatori}; chi porta i colori '
      + 'di una parte è un bersaglio per l\'altra, e chi serve una delle due casate può essere chiamato alle armi. '
      + '{Anche chi non c\'entra rischia di trovarsi in mezzo|Anche chi non c\'entra può trovarsi in mezzo}.' },
  { id: 'cronaca.assedio', titolo: 'L\'assedio',
    testo: '{Un borgo assediato non apre le porte a nessuno|Le porte di un borgo assediato restano chiuse per tutti}: dentro si contano le scorte, fuori si aspetta. Finché dura, '
      + 'quel che c\'era dentro le mura resta fuori dalla tua portata; {quando finisce, qualcuno avrà vinto|alla fine, qualcuno avrà vinto}.' },
  { id: 'cronaca.signore', titolo: 'Un nuovo signore',
    testo: 'Questa rocca è passata di mano. Con il signore cambiano {i colori sulle mura, gli amici e i nemici|gli amici, i nemici e i colori sulle mura}, e il modo '
      + 'in cui ti accolgono alla porta. {Quel che sapevi di questo luogo va rivisto|Ciò che sapevi di questo posto non vale più del tutto}.' },
  { id: 'carta.politica', titolo: 'La Carta politica',
    testo: 'Mostra chi comanda dove: le terre di ogni casata, le unioni e le alleanze, le città e gli ordini. Ma è la carta '
      + 'di ciò che sai: le terre di cui non hai notizia restano velate, e {quel che sai può essere già cambiato|quel che vedi può essere già vecchio}.' },
  { id: 'incarichi', titolo: 'Gli incarichi',
    testo: 'Un incarico è una parola data, {a chi lo affida e a te stesso|a te stesso e a chi te lo affida}. Se ne può portare più d\'uno insieme, ma il tempo '
      + 'corre per tutti. {Non sempre si compie per intero|Non sempre lo si porta a termine del tutto}: anche un risultato a metà conta qualcosa, e anche un fallimento '
      + 'si viene a sapere. I Propositi del diario tengono il conto.' },
  { id: 'terre.nemiche', titolo: 'Terre nemiche',
    testo: 'Sei fra le mura di chi è nemico di chi servi. {Qui i colori parlano per te|Qui sono i tuoi colori a parlare}: con le insegne addosso certe porte '
      + 'restano chiuse; senza, si passa, ma qualcuno può riconoscerti, e allora tocca a te decidere. Le insegne si tolgono '
      + 'e si rimettono dallo Zaino del diario.' },
  { id: 'stima.genti', titolo: 'La gente ricorda',
    testo: 'Nelle terre di una casata non è solo il signore a sapere come stai con lui: lo sanno {l\'oste, il mercante, il '
      + 'cappellano e le guardie alla porta|le guardie alla porta, il cappellano, l\'oste e il mercante}. Chi è stimato trova porte aperte e chi gli chiede qualcosa; chi è malvisto '
      + 'trova sguardi, conti più cari, e a volte qualcuno che glielo fa pagare. {Le voci viaggiano nei due sensi|Le voci corrono in tutte e due le direzioni}.' },
  { id: 'rocca.caccia', titolo: 'La caccia del signore',
    testo: 'La selvaggina dei boschi di una casata è del signore: cacciarla senza permesso è furto, e {i guardacaccia lo '
      + 'sanno bene|i guardacaccia non perdonano}. Cani e falchi costano quanto un cavallo e valgono di più per chi li possiede. Essere chiamati a una '
      + 'battuta è un onore: {il signore guarda chi cavalca con lui|il signore si ricorda di chi cavalca al suo fianco}.' },
  { id: 'rocca.riscatto', titolo: 'Il riscatto',
    testo: 'Chi è preso in battaglia, se ha un nome, non si uccide: si tiene finché la famiglia o il suo signore pagano il '
      + 'riscatto, e intanto si tratta secondo il suo rango. Chi non ha nessuno che paghi {resta nelle segrete, o finisce a '
      + 'lavorare per chi lo tiene|finisce a lavorare per chi lo tiene, o resta nelle segrete}. {La parola di un cavaliere può valere come pegno|Anche la parola di un cavaliere può fare da pegno}.' },
  { id: 'seguito.compagno', titolo: 'Uomini d\'arme',
    testo: '{Un cavaliere non è obbligato a viaggiare solo|Nessun cavaliere è costretto a viaggiare da solo}. Ci sono uomini d\'arme che si legano a chi li paga: combattono '
      + 'al tuo fianco, ma vogliono la paga a tempo debito e misurano la fedeltà su come li tratti e su come ti comporti. '
      + 'Quanti puoi tenerne dipende dal tuo nome.' },
  { id: 'seguito.apprendista', titolo: 'L\'apprendista',
    testo: 'Qualcuno ha scelto di seguirti per imparare. Un apprendista non chiede oro: mangia e dorme con te, ti porta '
      + 'qualcosa e cresce con quel che vede. La sua lealtà si costruisce col tempo e si perde con le azioni disonorevoli. '
      + '{Un giorno, comunque vada, prenderà la sua strada|Comunque vada, un giorno se ne andrà per la sua strada}.' },
  { id: 'seguito.covo', titolo: 'Un covo',
    testo: 'Un luogo abbandonato può diventare tuo: un rifugio dove lasciare il cavallo, mettere al sicuro quel che non '
      + 'porti, dormire al coperto e lasciare chi ti segue. Ma un covo vuole un custode, e il custode vuole la paga: senza, '
      + '{il covo va in malora poco a poco|poco a poco il covo cade in rovina}.' },
  { id: 'seguito.stalla', titolo: 'La stalla della locanda',
    testo: 'Nelle locande dei borghi e delle città si può lasciare il cavallo all\'oste, che {lo tiene e lo rimette in forze|lo nutre e lo rimette in forze}. '
      + 'Si paga prima; chi torna tardi trova un debito, e chi non torna affatto {può non trovare più il cavallo|rischia di non ritrovare il cavallo}.' },
];

// I fatti del mondo che si muove (js/mondo/cronaca.js) che spiegano «il mondo si muove» la prima volta che se ne sa.
const GUIDA_FATTI_DEL_MONDO = /^(guerra|razzia|assedio|battaglia|borgo\.preso|ribellione|alleanza|unione|morte|erede|casata\.estinta)/;

const Guida = {
  attiva: false,
  viste: [],          // id delle note già uscite, nell'ordine
  nonLette: [],       // id delle note uscite e non ancora lette (nel diario)
  onNuova: null,      // (voce) => void: main.js mostra la nota (avvisi)

  /** La nota `id` con le parole di questa partita (sempre le stesse per la stessa partita: filo fisso, js/data/voci.js). */
  voce(id) {
    const v = GUIDA_VOCI.find((q) => q.id === id);
    if (!v) return null;
    const testo = typeof Voci !== 'undefined' ? Voci.componi(v.testo, {}, Voci.filo('guida', id))
      : v.testo.replace(/\{([^{}|]*)\|[^{}]*\}/g, '$1');
    return { ...v, testo };
  },
  _inVeglia() { return typeof Calendar !== 'undefined' && Calendar.inVeglia; },

  /** Nuova partita: accese o spente (Storia accese di regola, Libera spente). */
  reset(attiva) { this.attiva = !!attiva; this.viste = []; this.nonLette = []; },

  /** La nota `id` se è la prima volta (e le usanze sono accese, fuori dalla Veglia): la segna e la mostra. → voce o null. */
  spiegaUnaVolta(id) {
    if (!this.attiva || this._inVeglia() || this.viste.includes(id)) return null;
    const v = this.voce(id);
    if (!v) return null;
    this.viste.push(id);
    this.nonLette.push(id);
    if (this.onNuova) this.onNuova(v);
    return v;
  },
  /** Una notizia saputa (tipo del fatto, da News): «notizie» la prima volta, «mondo» al primo fatto di guerre e signori. */
  dopoNotizia(tipoFatto) {
    this.spiegaUnaVolta('notizie');
    if (tipoFatto && GUIDA_FATTI_DEL_MONDO.test(tipoFatto)) this.spiegaUnaVolta('mondo');
  },

  /** Le note già uscite, dalla più recente; `nuova`: non ancora letta. */
  lette() { return this.viste.slice().reverse().map((id) => ({ ...this.voce(id), nuova: this.nonLette.includes(id) })).filter((v) => v.id); },
  primaNonLetta() { return this.nonLette.length ? this.voce(this.nonLette[0]) : null; },
  segnaLette() { this.nonLette = []; },
  /** La sezione «Usanze del regno» del diario (solo dati): `riga` è quella per accenderle o spegnerle (main.js). */
  sezioneDiario(riga) {
    const note = this.lette();
    return { sottotitolo: 'Quel che il cronista ti ha spiegato la prima volta', blocchi: [
      { righe: [riga] },
      ...(note.length ? note.map((v) => ({ titolo: v.nuova ? `${v.titolo} (nuova)` : v.titolo, testo: v.testo }))
        : [{ testo: this.attiva ? 'Ancora niente. Quando qualcosa di nuovo ti si presenterà per la prima volta, il cronista lo spiegherà qui.'
          : 'Le spiegazioni della prima volta sono spente per questa partita.' }]),
    ] };
  },
  accendi(b) { this.attiva = !!b; },

  toJSON() { return { attiva: this.attiva, viste: this.viste.slice(), nonLette: this.nonLette.slice() }; },
  /** `perDifetto`: i salvataggi di prima non hanno le usanze (Storia accese, Libera spente). */
  fromJSON(o, perDifetto) {
    const ids = (a) => (Array.isArray(a) ? a.filter((id) => typeof id === 'string' && GUIDA_VOCI.some((v) => v.id === id)) : []);
    this.attiva = o && typeof o.attiva === 'boolean' ? o.attiva : !!perDifetto;
    this.viste = ids(o?.viste);
    this.nonLette = ids(o?.nonLette).filter((id) => this.viste.includes(id));
  },
};

if (typeof module !== 'undefined') module.exports = { Guida, GUIDA_VOCI };
