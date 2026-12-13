// Knight Dawn — Varietà di voci, consigli e bandi (segnalazione dell'utente, 12/12/2026: «in quattro Storie di prova sempre
// le stesse notizie, voci e consigli»). Due parti:
//  1. Voci: il pescaggio dal seme del mondo, senza ripetere una frase finché la sua lista non è finita (borse), e la
//     composizione dei modelli: {a|b|c} è una scelta fra pezzi, {nome} un valore del mondo (borgo, villaggio, signore,
//     casata, direzione, cammino…). Un modello con un pezzo vuoto ({, di sera|}) può anche non dire nulla.
//  2. VOCI: i testi. Voci di taverna fatte di pezzi (chi le dice, che cosa, dove, con i luoghi veri vicini), i bandi, il
//     mercato del giorno, la sera e la fame, e le varianti dei consigli della Veglia (events_veglia.js, vegliaConsigli).
// I consigli e i bandi cambiano parole fra un giorno e l'altro ma restano gli stessi per tutto il giorno (Voci.fissa).
// Le battute del mercato stanno in js/data/mercato.js, quelle per strada in js/3d/carri3d.js (BATTUTE), le spiegazioni
// della prima volta in js/data/guida.js: usano tutte questo pescaggio. Misura: tools/verifica_voci.js.
// NIENTE contenuti degli incarichi qui (docs/MISSIONI.md è nascosto all'utente).
// Script classico, senza grafica né DOM: main.js lo legge come globale (Voci).

const Voci = {
  seme: 0,
  n: 0,                 // quante scelte libere si sono fatte (il filo del caso)
  borse: {},            // chiave → { giro, i, len }: dove si è arrivati in ogni lista

  /** Nuovo mondo (o partita caricata senza stato): il seme del mondo. */
  reset(seme) { this.seme = (seme >>> 0) || 1; this.n = 0; this.borse = {}; this.chi = null; },

  _h(...xs) {
    let h = 2166136261 ^ this.seme;
    for (const c of xs.join('\u0001')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  },
  /** Il prossimo numero del filo (in [0, 1)). */
  caso() { return this._h('caso', ++this.n); },
  /** Un filo a parte, sempre uguale per la stessa chiave (per le frasi che restano tutto il giorno). */
  filo(...chiave) { let i = 0; return () => this._h('filo', ...chiave, ++i); },

  /**
   * Una voce di `lista` per `chiave`: tutte una volta, in un ordine che dipende dal seme, poi da capo in un altro ordine
   * (e mai la stessa due volte di fila). La lista può cambiare lunghezza: si ricomincia.
   */
  pesca(chiave, lista) {
    if (!lista?.length) return null;
    if (lista.length === 1) return lista[0];
    let b = this.borse[chiave];
    if (!b || b.len !== lista.length) b = this.borse[chiave] = { giro: 0, i: 0, len: lista.length };
    if (b.i >= b.len) { b.giro++; b.i = 0; }
    const ordine = this._ordine(chiave, b.giro, b.len);
    if (b.i === 0 && b.giro > 0 && ordine[0] === this._ordine(chiave, b.giro - 1, b.len)[b.len - 1]) [ordine[0], ordine[1]] = [ordine[1], ordine[0]];
    return lista[ordine[b.i++]];
  },
  _ordine(chiave, giro, n) {
    const o = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const k = Math.floor(this._h('ordine', chiave, giro, i) * (i + 1)); [o[i], o[k]] = [o[k], o[i]]; }
    return o;
  },
  /** Una voce di `lista` fissa per la chiave (stesso giorno, stessa frase). */
  fissa(lista, ...chiave) { return lista?.length ? lista[Math.floor(this._h('fissa', ...chiave) * lista.length)] : null; },

  /**
   * Il modello `t` con i valori `v` ({nome}; con la maiuscola, {Nome}, il valore comincia maiuscolo) e le scelte {a|b}
   * prese dal filo `r` (di solito quello libero). Un valore che manca toglie la scelta che lo contiene, se ce n'è un'altra.
   */
  componi(t, v = {}, r = () => this.caso()) {
    if (!t) return t;
    let s = t.replace(/\{(\w+)\}/g, (m, k) => {
      const x = v[k.toLowerCase()];
      if (x == null || x === '') return '\u0000';
      return k[0] === k[0].toUpperCase() && k[0] !== k[0].toLowerCase() ? String(x).charAt(0).toUpperCase() + String(x).slice(1) : String(x);
    });
    for (let giri = 0; giri < 4 && /\{[^{}]*\|[^{}]*\}/.test(s); giri++) {
      s = s.replace(/\{([^{}]*\|[^{}]*)\}/g, (m, alt) => {
        const tutte = alt.split('|'), buone = tutte.filter((a) => !a.includes('\u0000'));
        const l = buone.length ? buone : tutte;
        return l[Math.floor(r() * l.length)];
      });
    }
    return s.replace(/\u0000/g, '').replace(/ {2,}/g, ' ').replace(/ ([,.:;!?»])/g, '$1').replace(/«\s+/g, '«');
  },
  /** Il modello si può dire con questi valori? (ogni {nome} fuori dalle scelte {a|b} deve esserci). */
  puo(t, v = {}) {
    let s = t.replace(/\{(\w+)\}/g, '\u0001$1\u0002');
    for (let i = 0; i < 4; i++) s = s.replace(/\{[^{}]*\}/g, '');
    return [...s.matchAll(/\u0001(\w+)\u0002/g)].every((m) => { const x = v[m[1].toLowerCase()]; return x != null && x !== ''; });
  },
  /** pesca + componi. */
  di(chiave, lista, v) { return this.componi(this.pesca(chiave, lista), v); },
  /** fissa + componi con un filo fisso: la stessa frase per la stessa chiave. */
  fissaComposta(lista, v, ...chiave) { return this.componi(this.fissa(lista, ...chiave), v, this.filo(...chiave)); },

  chi: null,            // di quale mondo e partita è questo stato (main.js, assicuraVoci)
  toJSON() { return { seme: this.seme, n: this.n, borse: this.borse, chi: this.chi }; },
  /** Stato salvato; senza (salvataggi di prima) si ricomincia al primo uso (main.js, assicuraVoci). */
  fromJSON(o) {
    if (o && typeof o === 'object' && o.borse && typeof o.borse === 'object') {
      this.seme = o.seme >>> 0 || 1; this.n = +o.n || 0; this.borse = o.borse; this.chi = typeof o.chi === 'string' ? o.chi : null;
    } else { this.reset(1); this.chi = null; }
  },
};

// ─── I testi ──────────────────────────────────────────────────────────────────────────────────────────────────────
// Valori che main.js passa (quando ci sono): borgo (il nome del borgo di partenza o del luogo), villaggio (un villaggio
// vicino col nome), luogo (un altro borgo), dove e quanto (direzione e cammino di quel luogo), casata, soprannome,
// signore, rivale. Un modello che nomina un valore che non c'è non si usa (VOCI_TAVERNA) o perde quel pezzo.
const VOCI = {
  // Voci raccolte servendo in taverna (Veglia): sostituiscono le sei frasi fisse di prima. «sito»: un luogo curioso vicino
  // (rovine, grotte, eremi…) con nome o senza; «dove» e «quanto» sono i suoi.
  taverna: [
    '{Un mercante di passaggio|Un carrettiere|Un venditore di sale} giura di aver visto {lupi grossi come vitelli|un branco di lupi|tracce di orso} {sulle colline|lungo la strada|vicino al bosco}{, la settimana scorsa| l\'inverno passato|}.',
    'I pastori {di {villaggio}|delle colline|dell\'altopiano} lamentano capi spariti; {nessuno ha trovato le carcasse|del sangue sì, delle carcasse niente|il cane non ha abbaiato}.',
    '{Si dice|Dicono|Ha detto un frate} che {dove}, {quanto}, ci sia {sito}: {i vecchi ne raccontano di ogni colore|ognuno ne dice una diversa|nessuno ci va volentieri}.',
    'Al guado {verso {villaggio}|sotto il borgo|grande} chiedono un pedaggio nuovo, e nessuno sa {a nome di chi|chi lo abbia deciso|dove finiscano le monete}.',
    '{Si dice che|Pare che} il {signore|castellano} {voglia più lance|conti gli uomini d\'arme}{, e {signore} non dorme tranquillo|, chissà perché|}.',
    '{Dicono|Le donne del lavatoio dicono} che l\'eremita {del bosco|della valle|che vive {dove}} sappia curare le ferite con le erbe{, e che non chieda niente|, a chi bussa alla sua cella|}.',
    'Il mugnaio {di {villaggio}|del fiume} ha {visto|sentito} {uomini armati passare di notte|carri senza lumi sulla strada|qualcuno rubare la farina}{, e non ha detto niente al signore|. Giura sulla mola|}.',
    '{La figlia|La nipote|La serva} del {fabbro|fornaio|castellano} {si sposa|ha promesso la mano} a {un soldato di passaggio|un mercante forestiero|un ragazzo di {villaggio}}. {Nessuno è contento|Il padre non lo sa ancora|Tutto il borgo ne parla}.',
    'A {luogo} {il grano costa il doppio|non vendono più ferro ai forestieri|hanno chiuso le porte di notte}{, dice chi ci è stato|, da una settimana|}.',
    '{Un soldato ubriaco|Un fante senza paga|Un vecchio arciere} racconta che {la {rivale}|il signore di {luogo}} {compra cavalli|conta le lance|manda spie} {da settimane|sui confini|più del solito}.',
    'Sulla strada per {luogo} {hanno trovato un carro rovesciato|è sparito un mercante con tutto il carico|i briganti fermano chi viaggia solo}{, {quanto} da qui|}.',
    '{Si racconta|Si dice|Un pellegrino giura} che {nelle rovine|in una grotta|in una torre vuota} {di queste parti|dei dintorni} {un tempo fosse sepolto un tesoro, ma l\'hanno cercato in tanti e nessuno l\'ha trovato|si nascondessero i briganti del vecchio signore|abitasse una strega, al tempo dei nonni}.',
    'Il {signore|castellano} {di {borgo}|} vuole {rifare le mura|una torre nuova|il ponte di pietra}, e {cerca muratori|alza la gabella|manda a chiamare scalpellini da lontano}.',
    '{I frati|Il priore} {di un monastero {dove}|del monastero vicino} {hanno un orto che è una meraviglia|fanno un liquore d\'erbe che resuscita i morti|copiano libri tutto il giorno}{, si dice|, a sentire loro|}.',
    'Un {cacciatore|carbonaio|boscaiolo} {di {villaggio}|} giura che {nei boschi di queste parti|una volta, nel bosco,} {qualcosa ha spezzato i rami fino all\'altezza di un uomo a cavallo|le trappole si trovavano vuote e aperte|si sentivano corni che non erano di nessuno}{. Ma beve|. Nessuno gli crede|}.',
    '{Hanno impiccato|Hanno messo alla gogna|Hanno frustato} {un ladro di cavalli|un falsario|un bracconiere} {a {luogo}|sulla piazza del borgo}{, e la folla rideva|, e lui giurava di essere innocente|}.',
    'Dicono che {la {casata}|il signore {signore}} {abbia debiti con i mercanti di {luogo}|cerchi moglie per il figlio|non dorma più tranquillo}{. Ma sono cose di palazzo|, e chi lo dice non lo ripete due volte|}.',
    '{Al mulino|Al pozzo|Al forno} {si dice|si giura} che {l\'acqua del fiume sia calata come mai|la neve tarderà|il raccolto sarà scarso}{, e i vecchi scuotono la testa|. Si vedrà|}.',
    'Un {menestrello|giullare|cantastorie} {passato di qui|arrivato da {luogo}} canta di {un cavaliere senza nome|una dama rapita|un drago che nessuno ha visto} {e si fa pagare in vino|, e la gente ci crede|, e la storia cambia ogni sera}.',
    '{Una vedova|Un mercante di stoffe|Un contadino} {di {villaggio}|} {ha perso una vacca e l\'ha ritrovata nel campo del vicino|ha vinto una lite col fattore|si è fatto scrivere una lettera dal notaio}{. Mezzo borgo ne ride|. Che storia|}.',
    '{Si dice|Dicono} che {quest\'anno|da qualche tempo} {i pastori scendano prima dai monti|i lupi si facciano vedere più spesso|le strade siano più sicure di un tempo}{, ma chi lo sa|}.',
    // Con la promessa (una grotta vera vicina, {grotta}): chi la fruga trova qualche moneta (Incarichi.spunto, 'grotta.voce').
    '{Un pastore|Un vecchio carbonaio} giura che {nella|in fondo alla} {grotta}, qualcuno {ha nascosto qualche moneta|ha lasciato un sacchetto}{. Poca roba, dice|, e nessuno è andato a guardare|}.',
    '{I gabellieri|Le guardie della porta} {contano ogni sacco|vogliono una moneta in più|frugano i carri dei forestieri}{, per ordine del signore|, da quando c\'è stata quella rissa|}.',
  ],
  // Chi ha battute sue nei luoghi curati (main.js, vocePersona; la persona porta `voce` da villaggio3d.js e simili):
  // `battute` (modelli con i valori di valoriVoci), `notizie` (cornici per un fatto del mondo, {notizia}; facoltative).
  persone: {
    mugnaio: {
      battute: ['«{La ruota gira|La mola gira} {ogni giorno, finché c\'è acqua|da quando c\'è acqua}, e io con lei. {Chi macina non dorme|Il grano non aspetta}.»',
        '«Qui passano tutti{, prima o poi|}: {chi porta il grano, chi viene a prendere la farina|contadini, carrettieri, frati}. E tutti parlano{, mentre aspettano|}.»',
        '«Mi dicono ladro, perché tengo la mia parte di farina. {Una manciata ogni sacco|La molenda}: {è la legge|lo dice anche il signore}{, cavaliere|}.»',
        '«{La gente di {villaggio}|Quelli di {villaggio}} porta il grano qui {da sempre|da tre generazioni}. {Ogni sacco ha la sua storia|E io so di chi è ogni sacco}.»',
        '«{Il signore {signore}|Il signore} vuole la sua parte anche sulla farina{, e la manda a prendere col carro|. Il mulino è suo, la fatica è mia}.»',
        '«Se l\'acqua cala, la ruota si ferma, e {mezzo contado resta senza pane|a {borgo} il pane sale di prezzo}. {Pregate per la pioggia|Il fiume comanda più del signore}.»',
        '«{Chi va per strada|Chi parte} fa bene a portarsi il pane. {Alla porta ne vendo, se ne volete|Ne ho di quello buono, alla porta}{: dura giorni|}.»',
        '«{Il garzone|Mio nipote} è svelto coi sacchi, ma {ha la testa fra le nuvole|guarda più le ragazze che la mola}. {Come me alla sua età|Crescerà}.»',
        '«{Una volta|L\'inverno di qualche anno fa} il fiume {si è portato via la paratoia|ha gelato fino alle pale}. {Abbiamo rifatto tutto a mano|Un mese senza macinare}.»',
        '«{Farina bianca|Farina di grano} per chi può, {segale e orzo|crusca e orzo} per tutti gli altri. {Così va il mondo|La mola non fa differenze, la gente sì}.»',
        '«{Ho sentito dire|Dicono, quelli che passano,} che a {luogo} {cercano grano|pagano bene la farina}. {Ma io il mio lo vendo qui|Chi ha voglia di portarlo fin là?}»',
        '«{Il fabbro di {villaggio}|Il carradore} mi deve ancora {tre sacchi|una mola nuova}. {Se lo vedete, ricordateglielo|Ma è un brav\'uomo}.»',
        '«{Cavaliere|Signore}, {un cavallo come il vostro non l\'ho mai visto|armi come le vostre non le ho mai viste} da queste parti. Da dove venite?»',
        '«{Il grano buono|Il grano migliore} {viene dalle colline|arriva dopo la mietitura}: {asciutto e pesante|la mola lo canta}.»'],
      notizie: ['«Chi porta il grano porta anche le chiacchiere. {notizia}»', '«{L\'ha detto un carrettiere|Me l\'hanno detto} mentre aspettava la farina. {notizia}»',
        '«{Qui si sa tutto|Al mulino si sente di tutto}. {notizia}»'],
    },
    // L'eremita (eremo curato, #631): parla poco, di silenzio, del bosco, di chi sale fin lassù; consigli e presagi vaghi; cura
    // chi è ferito (alla porta della cella, #640). Niente notizie: lassù il mondo arriva tardi.
    eremita: {
      battute: ['«{Pace a te|La pace sia con te}{, viandante|, cavaliere|}. {Qui non c\'è niente da prendere|Qui c\'è solo silenzio}, ma {siediti, se vuoi|il silenzio è di tutti}.»',
        '«{Sono salito quassù|Sono venuto qui} {tanti inverni fa|da giovane} per dimenticare. {Non ho dimenticato niente|Non ci sono ancora riuscito}.»',
        '«{Il bosco parla|Il vento parla}, se uno sta zitto abbastanza. {Giù al borgo|Giù a valle} {non stanno mai zitti|parlano tutti insieme}.»',
        '«{Chi fossi prima|Il mio nome di prima} {non conta più|l\'ho lasciato a valle}. {Qui sono solo uno che prega|Dio lo sa, e basta}.»',
        '«{Le spade|Le armi} {pesano più all\'anima che alla mano|si portano facilmente, si posano a fatica}, {cavaliere|figliolo}. {Ricordatelo|Ma questo lo scoprirai da solo}.»',
        '«{Quelli di {villaggio}|I pastori} {mi lasciano un pane, ogni tanto|salgono a chiedere una preghiera}. {Io prego per loro|Io do quel che ho: parole}.»',
        '«{Le erbe|Le radici del bosco} le conosco {una per una|da anni}. {Ma il male vero non si cura con le erbe|Non tutto guarisce, però}.»',
        '«{Se sei ferito|Se porti una ferita}, {bussa alla cella|vieni alla porta}: {le erbe e un po\' di pazienza|un impiastro e una preghiera} {fanno il resto|aiutano più di quanto credi}.»',
        '«{Chi sale ferito|Chi arriva con una ferita} {riparte medicato|riparte un po\' meglio}. {Non chiedo niente|È tutto quel che so fare}{, figliolo|}.»',
        '«{Il signore {signore}|Il signore di queste terre} {non è mai salito fin qui|si ricorda di Dio solo quando c\'è guerra}. {Meglio così|Lo ricordo nelle preghiere lo stesso}.»',
        '«Mi chiedi {se sono solo|se non ho paura}? {Le bestie non fanno paura|Chi è in pace non è mai solo}. {Gli uomini, a volte|Le notti lunghe, a volte}.»',
        '«{Tutti cercano qualcosa|Chi sale fin qui cerca qualcosa}, {cavaliere|figliolo}. {Tu che cosa cerchi?|Spesso è quello che ha lasciato a valle.}»',
        '«{La fama|La gloria} {è fumo|passa come la neve di marzo}. {Quel che fai quando nessuno guarda|Quel che fai per chi non può ripagarti}, quello resta.»',
        '«{Una volta|Anni fa} {salì fin qui un cavaliere ferito|venne un soldato in fuga}. {Non mi disse mai il suo nome|Ripartì all\'alba senza una parola}. {Ci penso ancora|Chissà che ne è stato}.»',
        // Consigli e presagi: vaghi, senza promettere niente di preciso.
        '«{Un consiglio, se lo vuoi|Ascolta un vecchio}: {non fidarti di chi ti loda troppo|chi ti offre molto, vuole di più}. {Vale per i mercanti e per i signori|Vale anche per i re}.»',
        '«{Ho visto un corvo|Ho sognato un lupo} {sulla tua strada|alle tue spalle}, {qualche notte fa|l\'altra notte}. {Non so cosa voglia dire|I sogni non mentono, ma non parlano chiaro}. {Sta\' attento|Guardati le spalle}.»',
        '«{Il cielo era rosso|La luna aveva un cerchio} {qualche sera fa|l\'altra notte}. {I vecchi dicono che porta guerra|Porta mutamenti, dicevano i miei padri}. {Io prego e basta|Vedremo}.»',
        '«{Prima di giurare a qualcuno|Prima di servire un signore}, guardagli {le mani|chi ha intorno}, non {la bandiera|le parole}.»',
        '«{Bevi l\'acqua che corre|Dormi lontano dall\'acqua ferma}, mangia {il pane di chi te lo offre|quel che hai}, e {non litigare con chi ha più fame di te|non contare i soldi davanti agli altri}.»',
        '«{Chi ha fretta|Chi corre} {arriva stanco|arriva per primo alla fossa}. {Va\' piano|Cammina col passo di chi deve tornare}{, cavaliere|, figliolo|}.»'],
    },
    // L'oste dell'osteria di crocevia (#634): chi passa, chi beve, chi paga e chi no; sente tutto, come il mugnaio.
    oste: {
      battute: ['«{Qui passa mezzo mondo|Al crocevia passa di tutto}: {mercanti, pellegrini, soldati|chi va a {luogo} e chi ne torna}. {E tutti hanno sete|E nessuno paga volentieri}.»',
        '«{Il vino è del colle|Il vino viene da {villaggio}}{, e non lo annacquo|, e chi dice che lo annacquo mente}. {Quasi mai|Non troppo, almeno}.»',
        '«{Un letto|Una panca vicino al fuoco} c\'è sempre, {per chi paga|per chi ha la moneta}. {Chi non paga dorme nella stalla|Per gli altri c\'è la paglia}{, coi muli|}.»',
        '«{I soldati del signore {signore}|Gli uomini della {casata}} bevono e {non pagano mai|pagano con le promesse}. {Ma chi glielo dice?|Io segno tutto sul muro.}»',
        '«{Una rissa|Due carrettieri} {la settimana scorsa|l\'altro giorno}: {tre panche rotte e un dente in meno|il boccale più bello, in pezzi}. {Le panche le ho fatte pagare|Il conto l\'hanno pagato tutti e due}.»',
        '«{Mia moglie|La serva} fa {la zuppa di fave migliore del crocevia|un pane che chi lo assaggia ritorna}. {L\'unica, del resto|Non che ci sia concorrenza}.»',
        '«{Chi viaggia|Chi passa di qui} {porta storie|lascia una storia}, e io le tengo tutte. {Il vino scioglie la lingua|Basta ascoltare}{, cavaliere|}.»',
        '«{I pellegrini|I frati di passaggio} {chiedono la carità|pagano in preghiere}. {Le preghiere non riempiono la cantina|Dio me ne renda merito, che loro no}.»',
        '«{Un cavaliere al mio banco|Un uomo d\'arme}! {Bevete, che la strada è lunga|Sedetevi, che in piedi si beve male}{, signore|}.»',
        '«{Il dazio del ponte|La gabella del signore} {mi mangia il guadagno|sale ogni anno}. {Mi rifaccio sui forestieri|Così il vino costa quel che costa}.»',
        '«{Tre strade|Quattro strade} {e una sola osteria|si incontrano qui}: {non è fortuna, è mestiere|chi ha costruito qui sapeva il fatto suo}.»'],
      notizie: ['«{Qui al crocevia|All\'osteria} si sente di tutto. {notizia}»', '«{Un mercante|Un carrettiere} l\'ha detto davanti a un boccale. {notizia}»',
        '«{Ve lo dico io, che ascolto tutti|Chi passa porta notizie}. {notizia}»'],
    },
    // Il chierico della cappella di strada (#634): preghiere, viandanti, strade; nessuna promessa di servizi.
    chierico: {
      battute: ['«{Pace a voi|Dio vi guardi}{, cavaliere|, viandante|}. {La cappella è aperta a tutti|Qui si prega per chi viaggia}.»',
        '«{Accendo una candela|Dico una preghiera} per ogni viandante che passa{, e Dio non fa i conti|, che lo conosca o no|}.»',
        '«{Questa cappella|La maestà qui accanto} l\'ha fatta costruire {un mercante scampato ai briganti|una vedova, per il marito morto in viaggio}. {Così si racconta|Il nome è scritto sulla pietra, ma la pioggia l\'ha mangiato}.»',
        '«{I pellegrini|Quelli che vanno al santuario} si fermano qui {a riposare le gambe|a dire una preghiera}. {Pochi lasciano un\'offerta|Molti lasciano solo la polvere}.»',
        '«{Il vescovo|Il priore} {non sale mai fin qui|si ricorda di me una volta l\'anno}. {Meglio così: qui comanda solo Dio|Ma la cappella sta in piedi lo stesso}.»',
        '«{Pregate prima di partire|Una preghiera prima della strada}{, cavaliere|}: {non costa niente|male non fa}, e {la strada è lunga|chi sa cosa c\'è dopo la curva}.»',
        '«{Il signore {signore}|Il signore di queste terre} {ha promesso un tetto nuovo alla cappella|ha promesso olio per la lampada}{, tempo fa|}. {Aspetto ancora|Dio glielo renda, quando arriverà}.»',
        '«{Ho visto passare|Passano di qui} {soldati, mercanti e ladri|santi e peccatori}. {Pregano tutti allo stesso modo|Davanti alla croce sono tutti uguali}.»',
        '«{Sapete leggere le lettere|Conoscete le lettere}, cavaliere? {Pochi le conoscono|Io le ho imparate dai frati}, e {non mi hanno reso ricco|mi bastano per il salterio}.»',
        '«{La gente di {villaggio}|I contadini qui intorno} {vengono a farsi benedire le sementi|portano fiori alla maestà}. {Fede semplice|Così si è sempre fatto}.»'],
    },
    // Il guardiano della torre del valico (#634): chi sale e chi scende, il tempo del passo, la noia della guardia.
    guardiano: {
      battute: ['«{Da quassù|Dal ballatoio} vedo la strada {fino a valle|per mezza giornata di cammino}. {Chi sale, lo vedo prima che arrivi|Nessuno passa senza che io lo sappia}.»',
        '«{Il vento del passo|La neve del valico} {non perdona|non avvisa}: {chi sale col tempo brutto|chi parte tardi} {rischia la pelle|torna indietro, se gli va bene}.»',
        '«{Contare i muli|Contare chi passa}: ecco il mio mestiere. {Non è gloria|Non è da cavalieri}, ma {la paga arriva|il signore lo vuole}.»',
        '«{La {casata}|La casata di queste terre} {tiene il valico|vuole sapere chi passa} {da quando c\'è memoria|da sempre}. {Chi tiene il passo tiene la valle|Così si dice}.»',
        '«{D\'inverno|Con la neve} qui sopra {non sale nessuno|si parla solo col vento}. {Lunghe giornate|Lunghe notti}, cavaliere.»',
        '«{Una volta|Anni fa} {ho visto passare un esercito intero|è salita una dama con venti cavalieri}. {Non lo dimentico più|Da allora, solo muli e mercanti}.»',
        '«{Chi va verso {luogo}|Chi scende dall\'altra parte} {fa bene a portarsi pane|fa bene a non viaggiare solo}. {La strada è lunga|Il passo non regala niente}.»',
        '«{Siete armato|Portate colori che non conosco}{, cavaliere|}. {Non è un problema, finché passate in pace|Qui si passa in pace, o non si passa}.»',
        '«{Il mio compagno|L\'altra guardia} {dorme|gioca a dadi} {nella torre|dentro}. {Io faccio la guardia per due|Uno dei due deve pur guardare}.»',
        '«{Il fuoco sulla torre|Il segnale} {si accende se arrivano armati|serve ad avvisare la valle}. {L\'ho acceso una volta sola|Speriamo di non accenderlo mai}.»'],
      notizie: ['«{Chi passa il valico|I mercanti che salgono} portano notizie dall\'altra parte. {notizia}»', '«{Da quassù si vede lontano, e si sente lontano|Al valico arriva tutto}. {notizia}»'],
    },
  },
  // Come si chiama un luogo curioso nelle voci ({sito}): per tipo, con il nome se l'ha ({nome}).
  siti: {
    rovina: ['delle rovine antiche', 'le rovine di {nome}', 'quel che resta di un castello'], grotta: ['una grotta', 'una grotta profonda'],
    eremo: ['un eremo', 'la cella di un eremita'], fantastico: ['un posto dove non va nessuno', 'un posto che la gente evita'],
    accampamento: ['un posto dove si fermano i viandanti', 'un vecchio bivacco'], abbandonato: ['un villaggio vuoto', 'case abbandonate'],
    monastero: ['il monastero di {nome}', 'un monastero'], ospizio: ['un ospizio', 'l\'ospizio del valico'], mulino: ['un mulino', 'un vecchio mulino'],
    capanna: ['una capanna di pastori'], villaggio: ['il villaggio di {nome}', 'un villaggio'],
  },
  // Chi era seduto vicino quando la voce è girata (la fonte del foglio).
  tavernaFonte: ['sentito in taverna', 'detto a un tavolo della taverna', 'sentito servendo ai tavoli', 'detto davanti al fuoco della taverna'],

  // Il bando d'inizio della Veglia: {lavori} i luoghi che cercano braccia (vegliaBando), {borgo} il nome del borgo.
  bando: [
    'Il castellano fa sapere: {lavori} cercano braccia. Si paga a sera.',
    'Bando del castellano{ di {borgo}|}: {lavori} cercano braccia{ giovani| buone|}. La paga è a sera, a lavoro finito.',
    'Si fa sapere a chi cerca lavoro: {lavori} {hanno bisogno di braccia|cercano chi non ha paura di faticare}. Si paga a sera{, in monete sonanti|}.',
    '{Per ordine del castellano|Dal castellano}: {lavori} cercano {garzoni|braccia}. {Paga a sera|Chi lavora mangia, e la sera si paga}.',
    'Alla porta è appeso il bando{ del castellano| di {borgo}}: {lavori} cercano braccia. A sera, la paga.',
  ],
  // Il cappellano chiama all'investitura ({dove}: alla cappella del castello, alla chiesa del borgo…).
  pronto: [
    'Il cappellano ti manda a dire: hai tutto ciò che serve. Presentati {dove} per l\'investitura.',
    'Un chierico ti cerca{ per il borgo|}: il cappellano ti aspetta {dove}. {È tempo della veglia d\'armi|Hai quanto serve per gli speroni}.',
    'Il cappellano ha saputo{ dal maestro d\'armi|}: sei pronto. {Vai|Presentati} {dove}, per la veglia d\'armi e l\'investitura.',
    '{Ti mandano a dire|Arriva un messo} dal cappellano: le candele sono pronte {dove}. {Si aspetta solo te|Manca solo il cavaliere}.',
  ],
  // I prezzi del mercato del borgo (main.js, avvisaPrezzi): solo quello che cambia (i prezzi di base si leggono al mercato).
  // {pane} e {bende} i prezzi di oggi, {borgo} il nome.
  prezzi: {
    fiera: ['Giorno di fiera{ a {borgo}|}: i prezzi calano, e ai banchi c\'è merce che di solito non si trova. Pane e formaggio a {pane} oro.',
      '{È arrivata la fiera|Fiera}{ a {borgo}|}: mercanti di fuori, prezzi più bassi e merce rara. Il pane scende a {pane} oro.'],
    fieraFinita: ['La fiera{ di {borgo}|} è finita: i prezzi tornano quelli di sempre. Pane e formaggio a {pane} oro.',
      '{I mercanti di fuori se ne sono andati|Finita la fiera}: al mercato{ di {borgo}|} si torna ai prezzi soliti, il pane a {pane} oro.'],
    carestia: ['Con la carestia{, a {borgo}|} le provviste costano care: pane e formaggio a {pane} oro.',
      'Il grano manca{ a {borgo}|}: il pane sale a {pane} oro{, e chi ne ha lo tiene stretto|}.'],
    carestiaFinita: ['La carestia è passata{: a {borgo}|:} il pane torna a {pane} oro.',
      '{Il grano è tornato|Arriva di nuovo il grano}{ a {borgo}|}: pane e formaggio a {pane} oro.'],
    guerra: ['Con la guerra{, a {borgo}|} armi, armature e cavalli costano di più{, e il pane sale a {pane} oro|}.',
      '{La guerra si fa sentire|Tempo di guerra} al mercato{ di {borgo}|}: il ferro costa caro, il pane va a {pane} oro.'],
    guerraFinita: ['Finita la guerra, al mercato{ di {borgo}|} armi e cavalli tornano ai prezzi di prima.',
      'La pace si sente anche ai banchi{ di {borgo}|}: il ferro costa meno, il pane torna a {pane} oro.'],
    cambiati: ['Al mercato{ di {borgo}|} i prezzi sono cambiati: pane e formaggio a {pane} oro, bende di lino a {bende}.'],
  },

  // Si fa sera, fuori dalla Veglia: {posto} il posto migliore del luogo (main.js, consiglioNotte).
  // Per fascia (regola di MISSIONI, 12/12/2026: un momento detto come presente deve essere vero all'ora in cui si legge):
  // pomeriggio (Nona), sera (Vespri, Compieta), notte (Mattutino, Lodi).
  notte: {
    pomeriggio: ['Si cerca un tetto per la notte. {posto}: da Vespri.', '{Meglio pensarci per tempo|Prima che sia tardi}: dove si dorme? {posto}, da Vespri.',
      '{Per la notte|Per dormire}{, a {borgo}|}: {posto}. Da Vespri.'],
    sera: ['Si cerca un tetto per la notte. {posto}: da Vespri.', 'Il sole cala{ su {borgo}|}. {posto}: da Vespri.',
      '{Viene sera|Le ombre si allungano}: meglio pensare a dove dormire. {posto}, da Vespri.',
      'Fra poco sarà buio{, cavaliere|}. {posto}: da Vespri{, e conviene non arrivare tardi|}.'],
    notte: ['Si cerca un tetto per la notte. {posto}: da Vespri.', '{È notte fonda|È buio pesto}{ su {borgo}|}: {posto}, se c\'è ancora posto.',
      '{A quest\'ora|Col buio} {si dorme|si cerca un giaciglio}. {posto}{, se bussi|}.'],
  },

  fame: {
    stremato: ['Sei stremato dalla fame: la Forza è dimezzata e i lavori pesanti non li reggi. Mangia, subito.',
      'La fame ti piega: la Forza è dimezzata e un lavoro pesante non lo reggi. {Mangia, subito|Prima di tutto, mangiare}.'],
    affamato: ['Tre giorni senza un pasto: le forze calano. Domani sarà peggio.',
      'Sono tre giorni che non mangi{ come si deve|}: le forze calano, e domani sarà peggio.'],
    digiuno: ['Ieri non hai mangiato. Un giorno o due si reggono; il terzo no.',
      'Ieri niente pasto. {Un giorno o due si reggono|Si regge, per un giorno o due}; il terzo no.'],
  },

  // Consigli della Veglia (events_veglia.js, vegliaConsigli): stesso senso, parole diverse; uno al giorno per chiave.
  // Valori: dove (l'edificio con la preposizione: «alla stalla del borgo»), della (la stalla: «della stalla del borgo»),
  // casa (cappella o chiesa), oro (la somma per l'investitura), lavori (i luoghi del contado).
  consigli: {
    feritoCura: ['Chi è ferito va {dove}: là si cuciono ferite fino a Nona.',
      '{Con quelle ferite|Ferito così|Con quel sangue addosso} si va {dove}{, senza aspettare|}: si cuciono ferite fino a Nona.',
      'Le ferite vanno {cucite|pulite e cucite}, e {dove} lo fanno fino a Nona. {Dopo, si aspetta domani|Non aspettare|Non fare il coraggioso}.',
      '«Sanguini come {un vitello|un maiale al macello}{, ragazzo|, garzone|}.» {Dove}, fino a Nona, c\'è chi ti cuce.',
      '{Una ferita aperta|Un taglio non curato} {fa più danni di una spada|si gonfia in una notte}: {dove} {si cuce fino a Nona|ti curano fino a Nona}.'],
    feritoRiposo: ['Chi è ferito si riposa: una notte di sonno cura più del vino.',
      'Ferito{ così| come sei|}, si dorme: {una notte di sonno|un buon sonno|il sonno} cura più {del vino|delle erbe|di ogni unguento}.',
      '«Le ferite si chiudono dormendo{, non bevendo|, non lavorando|}.» {Stanotte, un tetto|Stanotte, riposo|Prima di tutto, dormire}.',
      '{Con quelle ferite|Ferito}, {la cosa migliore è un giaciglio|serve un giaciglio} e {una notte intera|tante ore} di sonno.'],
    fameOste: ['«Stomaco vuoto non regge la lancia. Una minestra, una moneta.»',
      '«{Hai la faccia|Hai l\'aria|Hai gli occhi} di chi non ha mangiato. {Una minestra calda|Una scodella di zuppa}, una moneta{, e torni uomo|, e torni in piedi|}.»',
      '«Una scodella di minestra costa una moneta{, ragazzo|, garzone|}. {La fame costa di più|Il digiuno costa di più|Svenire costa di più}.»',
      '«{Siediti|Fermati|Entra}, garzone: {pane e minestra|minestra e pane|zuppa di fave}, una moneta. {A pancia vuota non si lavora|Chi non mangia non lavora|A pancia vuota non si regge}.»',
      'L\'oste {ti chiama dalla porta|ti fa cenno|ti guarda passare}: «{Fumante|Calda|Appena fatta}, la minestra. Una moneta{, e ti siedi|}.»'],
    fameLoggia: ['Stomaco vuoto non regge la lancia: {dove} il pane costa una moneta.',
      '{Una pagnotta|Un pezzo di pane|Pane e cacio} {dove} costa una moneta, e {a pancia vuota non si lavora|riempie lo stomaco|toglie la fame}.',
      '{Hai fame|Lo stomaco brontola|Non hai mangiato}: {dove} il pane costa una moneta{, e c\'è anche il formaggio|}.',
      '{A pancia vuota|Senza mangiare} {le braccia non reggono|non si va lontano}: {dove} il pane costa una moneta.'],
    seraTavernaStalla: ['La taverna chiude a Vespri; il fienile {della} non chiede moneta.',
      'A Vespri la taverna chiude. Per dormire, il fienile {della}{ è caldo e| è asciutto e|} non chiede moneta.',
      '{Per la notte|Per dormire|Quanto al dormire}: la taverna chiude a Vespri, e il fienile {della} non costa niente.',
      '{Per la notte|Per dormire}: {un letto in taverna, finché è aperta, fino a Vespri|la taverna, che chiude a Vespri}, o {la paglia|il fieno} {della}, {gratis|che non costa niente}.',
      '{La taverna sbarra la porta a Vespri|A Vespri l\'oste chiude}. {Il fienile {della}|La paglia {della}} {è sempre aperto|non si paga}{, per chi è del borgo|}.'],
    seraStalla: ['Il fienile {della} non chiede moneta, per dormire.',
      'Per la notte c\'è il fienile {della}: {paglia e niente moneta|caldo, e gratis|un tetto, e non si paga}.',
      '{Per la notte|Per dormire|Quanto al dormire}: nel fienile {della} si dorme senza pagare.',
      '{Un giaciglio di paglia|Un posto nel fieno} {della}: {non chiede moneta|chi è del borgo non paga}{, e le bestie scaldano|}.'],
    seraTaverna: ['La taverna chiude a Vespri: chi dorme fuori, dorme al freddo.',
      'A Vespri la taverna sbarra la porta: {chi resta fuori dorme al freddo|fuori, la notte è fredda|chi arriva tardi resta fuori}.',
      'La taverna chiude a Vespri{, e fuori fa freddo|, e la notte è lunga|}: {meglio pensarci prima|chi resta fuori, resta fuori}.',
      '{Un letto|Una stanza} in taverna, {finché è aperta|prima di Vespri}: {dopo, si dorme al freddo|chi tarda dorme fuori}.'],
    stanco: ['«Braccio stanco, lama storta. Prima il fieno, poi la spada.»',
      '«{Braccio stanco, lama storta|Con le braccia molli non si para niente|Chi è stanco sbaglia il colpo}. {Prima il fieno, poi la spada|Riposa, poi torna|Prima dormi, poi combatti}.»',
      '«Stanco come sei, {la spada ti cade di mano|non pari nemmeno un bastone}. {Dormi|Riposati|Siediti un poco}, poi ne riparliamo.»',
      'Il maestro ti guarda le braccia: «{Tremano|Non reggono più}. {Oggi basta|Basta fatica, per oggi}{, garzone|}.»'],
    maestroLavoro: ['Il maestro d\'armi non insegna gratis, ma {dove} cercano braccia.',
      'Le lezioni del maestro d\'armi si pagano{, e tu hai le tasche vuote|, e tu non hai un soldo|}. {Dove} cercano braccia.',
      '{Per pagare il maestro|Senza monete il maestro non insegna|Il maestro vuole monete}: {dove} si lavora e si paga a sera.',
      '«Prima le monete, poi la spada{, ragazzo|, garzone|}», dice il maestro. {Dove} cercano braccia.',
      '{Tasche vuote|Niente monete}, niente lezioni. {Dove} {c\'è lavoro|cercano chi fatica}{, e si paga a sera|}.'],
    maestroLavoroNessuno: ['Il maestro d\'armi non insegna gratis: prima si lavora, poi si impara.',
      '{Prima si lavora, poi si impara|Prima la fatica, poi la scherma|Prima le monete, poi la spada}: il maestro d\'armi non insegna gratis.',
      '«Le lezioni si pagano», dice il maestro. {Trova lavoro|Lavora|Va\' a guadagnarti qualcosa}, poi torna.',
      'Il maestro d\'armi {non fa credito|non insegna per amore}: {nel borgo si trova lavoro|chi cerca lavoro lo trova}{, a giornata|}.'],
    maestroPaga: ['«Chi paga impara; chi non paga guarda.» Si comincia con la luce.',
      '«{Hai le monete? Allora si comincia|Chi paga impara|Monete in mano, spada in mano}», dice il maestro{ d\'armi|}. {Si comincia con la luce|Di mattina, in sala|All\'alba, in cortile}.',
      'Il maestro d\'armi {ti ha visto le monete|sa che puoi pagare|ha sentito le tue monete}: {«Domattina, in sala.»|si comincia con la luce|ti aspetta in sala}.',
      '{La sala d\'armi|Il cortile del maestro} {ti aspetta|è aperta}{ di mattina|}: {chi paga impara|una lezione, due monete}.'],
    maestroLezioni: ['Il maestro conta le lezioni su una mano, e le vuole tutte e tre.',
      'Il maestro {vuole tre lezioni|conta fino a tre|non ne fa grazia}{, non una di meno|, e non fa sconti|}{: tre, per uno scudiero|}.',
      '«Tre lezioni{, garzone|, ragazzo|}. Poi vedremo se sei uno scudiero.» {Il maestro non ne fa grazia|Lo dice senza sorridere|E torna a lucidare la spada}.',
      '{Una lezione non fa uno scudiero|Mezza scherma non serve a niente}: il maestro {le vuole tutte e tre|ne vuole tre}.'],
    signoreBestie: ['Il signore cerca scudieri che tengano testa alle bestie delle colline.',
      'Il signore{ {signore}|} vuole scudieri che {tengano testa alle bestie delle colline|sappiano battersi con lupi e cinghiali|abbiano già visto il sangue}.',
      '{Bando del signore|Dal palazzo|Si dice al castello}: servono scudieri che abbiano già affrontato {le bestie delle colline|una bestia fuori dalle mura}.',
      '«{Uno scudiero che non ha mai combattuto|Chi non ha mai visto una bestia da vicino} non {vale niente|serve al signore}.» {Fuori dalle mura|Sulle colline} non mancano.'],
    cappellanoContado: ['«Chi chiede gli speroni deve avere un nome anche fuori dalle mura. Chi ti conosce, nei villaggi?»',
      '«Gli speroni si danno a chi è conosciuto anche {nel contado|fuori dalle mura}{, ragazzo|, figliolo|}. {Nei villaggi, chi sa il tuo nome?|Chi ti conosce, nei villaggi?}»',
      '«{Nel borgo ti conoscono|Qui sanno chi sei|Al borgo hai un nome}. Ma nei villaggi? {Un cavaliere ha un nome anche fuori dalle mura|Un cavaliere si conosce anche lontano}.»',
      'Il cappellano {scuote la testa|ti trattiene}: «{Fatti conoscere nel contado|Lavora nei villaggi}{, prima|}. {Poi parleremo di speroni|Gli speroni aspettano}.»'],
    cappellanoOro: ['«La veglia d\'armi si paga in cera e in monete: {oro}, non una di meno.»',
      '«{Cera, olio e la benedizione|Candele e benedizione|L\'olio santo e la cera}{ non sono gratis| costano|}: {oro} monete, non una di meno.»',
      '«Per la veglia d\'armi servono {oro} monete{, figliolo|, ragazzo|}. {La cera costa|Le candele non crescono sugli alberi}.»',
      'Il cappellano {conta sulle dita|ti ricorda}: {«{oro} monete per la veglia.»|{oro} monete, per la cera e la benedizione}{ Non una di meno|}.'],
    cappellanoCandele: ['Le candele {casa} sono accese. Si aspetta qualcuno.',
      '{Nella|Dentro la} {casaNome} le candele sono accese{ da ieri| da ore|}. {Si aspetta qualcuno|Manca solo chi deve vegliare}.',
      'Le candele {casa} {bruciano|sono accese|aspettano}: {il cappellano aspetta|tutto è pronto|manca il cavaliere}.',
      '{Odore di cera|Luce di candele} {dalla porta {casa}|dalla {casaNome}}: {qualcuno deve vegliare stanotte|la veglia è pronta}.'],
    contado: ['Cercano braccia a giornata {lavori}: pagano meglio del borgo.',
      '{Fuori dalle mura|Nel contado} cercano braccia: {lavori}. {Pagano meglio del borgo|Si paga più che in borgo}{, e ti conosceranno|, e si fa un nome|}.',
      '{Chi vuole un nome nel contado|Per farsi conoscere fuori} va {lavori}: {cercano braccia a giornata|c\'è lavoro a giornata}.',
      '{Lavoro a giornata|Braccia cercate} {lavori}{: là ti vedranno lavorare|, e la gente si ricorderà di te|}{, e la paga è buona|}.'],
    paneLoggia: ['{Dove} il pane costa una moneta, e dura più di una promessa.',
      '{Dove} {una pagnotta|il pane|pane e formaggio} costa una moneta{, e riempie lo stomaco|, e dura più di una promessa|}.',
      '{Una moneta|Poco}, {dove}, per {una pagnotta|il pane del giorno}: {la fame non aspetta|meglio averla nella bisaccia}.'],
  },
};

if (typeof module !== 'undefined') module.exports = { Voci, VOCI };
