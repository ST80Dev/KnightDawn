// Knight Dawn — Catalogo eventi di luogo
// Scene narrative all'arrivo in strutture (castle/village/keep) e — in
// futuro — al click su edifici/aree dentro il layout L1 (taverna, fabbro,
// cappella, sala del trono, scriptorium, …).
//
// Schema where:
//   - legacy stringa  ('castle'|'village'|'keep')   — fallback intera struttura
//   - { struttura, area }                            — area unica di una struttura
//   - { edificio }                                   — edificio condiviso L1
// Vedi docs/EVENTS.md per dettagli e linee guida.

Events.register({
  id: 'loc.castello.udienza',
  kind: 'location',
  where: 'castle',
  title: 'Udienza al castello',
  text: 'Un siniscalco severo ti guarda dall\'alto degli scalini. «Il signore concede udienza solo a chi ha qualcosa da dire o da offrire.»',
  tone: 'drammatico',
  portata: 'notevole',
  options: [
    {
      text: 'Chiedere ospitalità',
      prereq: ctx => ctx.knight.onore >= 0,
      prereqLabel: '(serve Onore ≥ 0)',
      effects: [
        { type: 'forza', delta: 30 },
        { type: 'salute', delta: 5 },
        { type: 'tempo', passi: 3 },
      ],
      reply: 'Sei accolto in sala. Una cena calda e un giaciglio asciutto ti restituiscono le forze.',
    },
    {
      text: 'Offrire i propri servigi',
      effects: [
        { type: 'oro', delta: 5 },
        { type: 'reputazione', id: 'vorn', delta: 1 },
        { type: 'tempo', passi: 5 },
      ],
      reply: 'Il signore ti affida una commissione. Al ritorno ti dà 5 monete.',
    },
    {
      text: 'Andarsene in silenzio',
      effects: [],
      reply: 'Volti le spalle alle mura. Forse non era il momento.',
    },
  ],
});

Events.register({
  id: 'loc.castello.mercato',
  kind: 'location',
  where: 'castle',
  // Solo da cavaliere investito: durante la Veglia il mercato si raggiunge
  // dall'hub del garzone (vedi events_veglia.js).
  condition: () => !(typeof Calendar !== 'undefined' && Calendar.inVeglia),
  weight: 2,
  title: 'Il mercato del castello',
  text: 'Sotto i portici, armaioli e rigattieri espongono ferro vecchio e nuovo. Un banco tratta usato d\'ogni sorta: si compra e si vende.',
  tone: 'neutro',
  portata: 'marginale',
  options: [
    {
      text: 'Visitare il mercato',
      effects: [
        () => {
          if (typeof GameScreen !== 'undefined' && GameScreen.openMarket) GameScreen.openMarket();
        },
      ],
    },
    {
      text: 'Tirare dritto',
      effects: [],
      reply: 'Lasci i banchi alle spalle. Avrai altre occasioni.',
    },
  ],
});

Events.register({
  id: 'loc.villaggio.mercante',
  kind: 'location',
  where: 'village',
  title: 'Voci di mercato',
  text: 'Al banco di un mercante itinerante si discute a voce alta. Un anziano ti scruta da dietro una bancarella di tessuti.',
  tone: 'neutro',
  portata: 'marginale',
  options: [
    {
      text: 'Ascoltare le voci',
      effects: [
        { type: 'tempo', passi: 1 },
        { type: 'news', tipo: 'voce', tag: 'lupi.nord',
          testo: 'Lupi scesi a nord, oltre le colline.' },
        { type: 'log', text: 'Si dice che i lupi siano scesi a nord, oltre le colline.' },
      ],
      reply: 'I contadini parlano di lupi numerosi a nord, mai visti così vicini.',
    },
    {
      text: 'Comprare provviste',
      prereq: ctx => ctx.knight.oro >= 2,
      prereqLabel: '(serve 2 oro)',
      effects: [
        { type: 'oro', delta: -2 },
        { type: 'forza', delta: 20 },
      ],
      reply: 'Carico la bisaccia di pane e formaggio. Mangerai a sufficienza per giorni.',
    },
    {
      text: 'Andare oltre',
      effects: [],
      reply: 'Lasci il mercato senza fermarti. Le voci ti seguono per un poco.',
    },
  ],
});

Events.register({
  id: 'loc.keep.guardia',
  kind: 'location',
  where: 'keep',
  title: 'Posto di guardia',
  text: 'Due soldati stanchi presidiano la torre. Ti studiano con sospetto, mani vicine alle else.',
  tone: 'neutro',
  portata: 'marginale',
  options: [
    {
      text: 'Dichiararsi e mostrarsi pacifico',
      effects: [
        { type: 'tempo', passi: 1 },
        { type: 'log', text: 'Le guardie ti lasciano passare borbottando.' },
      ],
      reply: 'Annuiscono di malavoglia. Almeno non ti fermano.',
    },
    {
      text: 'Chiedere notizie della regione',
      effects: [
        { type: 'tempo', passi: 2 },
        { type: 'news', tipo: 'voce', tag: 'disertori.paludi_sud',
          testo: 'Disertori avvistati nelle paludi a sud.' },
        { type: 'log', text: 'Le guardie raccontano di disertori nelle paludi a sud.' },
      ],
      reply: 'Uno dei due si scioglie e parla di disertori visti nelle paludi a sud.',
    },
  ],
});

// ═══ Eventi casuali alle porte e nel sonno (dopo l'investitura) ══════════════════════════════════════════════════════
// Contenuti in docs/MISSIONI.md (anticipazioni: l'utente non li legge). Aggancio in js/3d/main.js
// (eventoCasualeAllaPorta, sonnoCasuale), verifica in tools/verifica_incarichi.js.
//   kind 'porta': where { porte: [ruolo della porta], luoghi?: ['borgo'|'villaggio'|'monastero'] }
//   kind 'sonno': where { dove: ['taverna'|'fienile'] }
// cooldown in Passi (8 al giorno). Un esito a caso: _ecCaso(p, si, no) con { effects, testo }.
const _ecHa = (nome) => (ctx) => ctx.knight.zaino.includes(nome);
const _ecTogli = (nome) => () => { const i = Knight.zaino.indexOf(nome); if (i >= 0) Knight.zaino.splice(i, 1); };
function _ecCaso(p, si, no) {
  return (ctx) => {
    const r = Math.random() < p ? si : no;
    if (r.testo) ctx.log(typeof r.testo === 'function' ? r.testo(ctx) : r.testo);
    Events.applyEffects(r.effects || []).forEach((m) => ctx.log(m));
  };
}
const _ecSera = () => typeof Calendar !== 'undefined' && Calendar.indiceNelGiorno() >= 4;
const _ecGiorno = () => typeof Calendar !== 'undefined' && Calendar.indiceNelGiorno() < 4;
// Quanto prende un ladro: un terzo della borsa, almeno 2 e al più 8 (calcolato quando succede).
const _ecPreda = () => Math.min(8, Math.max(2, Math.floor(Knight.oro / 3)));
const _ecPerdi = (testo) => (ctx) => { const n = Math.min(Knight.oro, _ecPreda()); Knight.oro -= n; ctx.log(`${testo} (−${n} oro)`); };

Events.register({
  id: 'porta.borsaiolo', kind: 'porta', where: { porte: ['taverna', 'mercato'] }, cooldown: 24,
  condition: (ctx) => ctx.knight.oro >= 4,
  title: 'Una mano leggera',
  text: 'Nella calca senti qualcosa sfiorarti la cintura. Ti volti: un ragazzo magro si allontana in fretta, senza correre.',
  options: [
    { text: 'Afferrarlo per il polso',
      effects: [_ecCaso(0.6, { testo: 'Lo prendi. Ti restituisce la borsa con gli occhi bassi.' },
        { effects: [_ecPerdi('Ti scivola via come un\'anguilla, e con lui parte della borsa.')] })],
      reply: 'Allunghi la mano di scatto.' },
    { text: 'Gridare al ladro',
      effects: [{ type: 'tempo', minuti: 15 }, _ecCaso(0.45, { testo: 'Un fabbro gli fa lo sgambetto: la borsa torna a te.' },
        { effects: [_ecPerdi('La folla si apre, ma nessuno lo ferma.')] })],
      reply: 'Il tuo grido rimbalza fra le case.' },
    { text: 'Lasciarlo andare', effects: [_ecPerdi('La borsa è più leggera.')], reply: 'Non vale la pena di inseguire un ragazzo.' },
  ],
});

Events.register({
  id: 'porta.dadi', kind: 'porta', where: { porte: ['taverna'] }, cooldown: 16,
  condition: (ctx) => _ecSera() && ctx.knight.oro >= 3,
  title: 'Il tavolo dei dadi',
  text: 'In fondo alla sala tre uomini giocano a dadi su una botte. «Cavaliere! Un tiro, per la fortuna del viaggio?»',
  options: [
    { text: 'Un tiro piccolo (3 oro)', prereq: (ctx) => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
      effects: [{ type: 'tempo', minuti: 30 }, _ecCaso(0.45, { testo: 'Sette! I tre bestemmiano e pagano.', effects: [{ type: 'oro', delta: 3 }] },
        { testo: 'I dadi rotolano storti.', effects: [{ type: 'oro', delta: -3 }] })],
      reply: 'Scuoti i dadi nel pugno.' },
    { text: 'Una posta alta (10 oro)', prereq: (ctx) => ctx.knight.oro >= 10, prereqLabel: '(servono 10 oro)',
      effects: [{ type: 'tempo', minuti: 45 }, _ecCaso(0.38, { testo: 'Vinci, e la sala intera ti guarda.', effects: [{ type: 'oro', delta: 10 }] },
        { testo: 'Perdi. Uno dei tre raccoglie le monete senza alzare gli occhi.', effects: [{ type: 'oro', delta: -10 }] })],
      reply: 'Metti le monete sulla botte.' },
    { text: 'Guardare a lungo le mani di chi tira', prereq: (ctx) => ctx.knight.volonta.cur >= 30, prereqLabel: '(serve Volontà 30)',
      effects: [{ type: 'tempo', minuti: 30 }, { type: 'volonta', delta: -5 }, _ecCaso(0.5,
        { testo: 'Un dado è truccato. Lo dici forte: i tre se ne vanno, e l\'oste ti offre da bere.', effects: [{ type: 'onore', delta: 1 }] },
        { testo: 'Non vedi niente di strano. Forse non c\'era niente da vedere.' })],
      reply: 'Ti siedi in disparte e guardi.' },
    { text: 'Non giocare', effects: [], reply: 'Scuoti la testa e ti siedi altrove.' },
  ],
});

Events.register({
  id: 'porta.attaccabrighe', kind: 'porta', where: { porte: ['taverna'] }, cooldown: 24,
  condition: () => _ecSera(),
  title: 'L\'attaccabrighe',
  text: 'Un uomo grosso, rosso di vino, ti sbarra il passo. «Guarda il cavaliere. Scommetto che quella spada non l\'hai mai tirata fuori.» I suoi compari ridono.',
  options: [
    { text: 'Rispondere con i pugni',
      effects: [{ type: 'combat', enemy: 'popolo.avventori', onWin: [{ type: 'onore', delta: 1 }], onFlee: [{ type: 'volonta', delta: -5 }] }],
      reply: 'Ti togli i guanti.' },
    { text: 'Offrirgli da bere (2 oro)', prereq: (ctx) => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)',
      effects: [{ type: 'oro', delta: -2 }, { type: 'tempo', minuti: 30 }],
      reply: 'Il vino lo addolcisce. Alla terza coppa ti chiama fratello.' },
    { text: 'Uscire senza rispondere', effects: [{ type: 'volonta', delta: -5 }], reply: 'Le risate ti seguono fino alla porta.' },
  ],
});

Events.register({
  id: 'porta.carro', kind: 'porta', where: { porte: ['mercato'] }, cooldown: 24,
  condition: () => _ecGiorno(),
  title: 'Il carro rovesciato',
  text: 'Davanti ai banchi un carro di cavoli si è piegato su una ruota rotta. Il carrettiere, da solo, prova a sollevarlo e impreca.',
  options: [
    { text: 'Mettere la spalla sotto il carro',
      effects: [{ type: 'forza', delta: -8 }, { type: 'tempo', minuti: 40 }, _ecCaso(0.5,
        { testo: 'Il carrettiere ti mette in mano due monete e una mela.', effects: [{ type: 'oro', delta: 2 }] },
        { testo: 'Il carrettiere ti ringrazia con un inchino. Non ha altro.', effects: [{ type: 'onore', delta: 1 }] })],
      reply: 'Al tre il carro si raddrizza, cigolando.' },
    { text: 'Tirare dritto', effects: [], reply: 'Altri lo aiuteranno.' },
  ],
});

Events.register({
  id: 'porta.affare', kind: 'porta', where: { porte: ['mercato'] }, cooldown: 32,
  condition: (ctx) => ctx.knight.oro >= 1 && !ctx.knight.zainoPieno(),
  title: 'A metà prezzo',
  text: 'Un ambulante ti tira per la manica. «Carne secca e mele, signore, a metà prezzo. Devo vuotare la cesta prima di sera.»',
  options: [
    { text: 'Comprare (1 oro)', prereq: (ctx) => ctx.knight.oro >= 1 && !ctx.knight.zainoPieno(), prereqLabel: '(serve 1 oro e posto nello zaino)',
      effects: [{ type: 'oro', delta: -1 }, _ecCaso(0.7, { testo: 'La merce è buona.', effects: [() => Knight.zaino.push('Carne secca e mele')] },
        { testo: 'Sotto le mele buone, quelle marce. Butti tutto.' })],
      reply: 'Paghi e prendi il fagotto.' },
    { text: 'Guardare bene la cesta prima', effects: [{ type: 'tempo', minuti: 10 }, _ecCaso(0.7,
        { testo: 'È tutto buono: compri.', effects: [(ctx) => { if (Knight.oro >= 1 && !Knight.zainoPieno()) { Knight.oro -= 1; Knight.zaino.push('Carne secca e mele'); } }] },
        { testo: 'Sotto le mele buone, quelle marce. Lasci perdere.' })],
      reply: 'Rovesci la cesta sul banco.' },
    { text: 'Non serve', effects: [], reply: 'L\'ambulante cerca un altro cliente.' },
  ],
});

Events.register({
  id: 'porta.mendicante', kind: 'porta', where: { porte: ['cappella'] }, cooldown: 24,
  title: 'Il mendicante',
  text: 'Sui gradini un vecchio senza una gamba tende la ciotola. Non chiede niente: guarda.',
  options: [
    { text: 'Dargli una moneta', prereq: (ctx) => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)',
      effects: [{ type: 'oro', delta: -1 }, { type: 'volonta', delta: 5 }, _ecCaso(0.3, { testo: '«Dio ti renda il doppio, cavaliere.» Qualcuno sulla porta ha visto.', effects: [{ type: 'onore', delta: 1 }] }, {})],
      reply: 'La moneta tintinna nella ciotola.' },
    { text: 'Dargli il tuo pane', prereq: _ecHa('Pane e formaggio'), prereqLabel: '(serve pane nello zaino)',
      effects: [_ecTogli('Pane e formaggio'), { type: 'volonta', delta: 8 }, { type: 'onore', delta: 1 }],
      reply: 'Lo mangia subito, a piccoli morsi, senza parlare.' },
    { text: 'Passare oltre', effects: [], reply: 'Entri senza guardarlo.' },
  ],
});

Events.register({
  id: 'porta.febbre', kind: 'porta', where: { porte: ['cappella', 'guaritore'] }, cooldown: 40,
  title: 'Il pellegrino con la febbre',
  text: 'Accanto alla porta un pellegrino trema sotto il mantello. Ha le labbra secche e gli occhi lucidi. «Un sorso d\'acqua…»',
  options: [
    { text: 'Assisterlo fino a sera', effects: [{ type: 'tempo', minuti: 120 }, { type: 'volonta', delta: 10 }, { type: 'onore', delta: 1 },
      _ecCaso(0.25, { testo: 'La notte dopo tocca a te tremare: la febbre ti ha preso.', effects: [{ type: 'salute', delta: -10 }] }, { testo: 'Verso sera la febbre cala.' })],
      reply: 'Gli bagni la fronte e gli dai da bere, un sorso alla volta.' },
    { text: 'Lasciargli le bende', prereq: _ecHa('Bende di lino'), prereqLabel: '(servono bende nello zaino)',
      effects: [_ecTogli('Bende di lino'), { type: 'onore', delta: 1 }], reply: 'Le stringe come una reliquia.' },
    { text: 'Chiamare qualcuno e andare', effects: [{ type: 'tempo', minuti: 10 }], reply: 'Una suora esce e se ne occupa.' },
  ],
});

Events.register({
  id: 'porta.ferro', kind: 'porta', where: { porte: ['stalla'] }, cooldown: 40,
  condition: (ctx) => !!ctx.knight.cavallo,
  title: 'Lo zoccolo',
  text: 'Lo stalliere solleva una zampa del tuo cavallo e fa una smorfia. «Il ferro balla. Ancora qualche lega e lo perde.»',
  options: [
    { text: 'Farlo ferrare (3 oro)', prereq: (ctx) => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
      effects: [{ type: 'oro', delta: -3 }, { type: 'tempo', minuti: 40 }, () => { if (Knight.cavallo) Knight.cavallo.vigore = Knight.cavallo.vigoreMax; }],
      reply: 'Il martello batte, il ferro sfrigola. Il cavallo scalpita, riposato.' },
    { text: 'Lasciar stare', effects: [_ecCaso(0.4,
        { testo: 'Poco dopo il cavallo comincia a zoppicare.', effects: [() => { if (Knight.cavallo) Knight.cavallo.vigore = Math.floor(Knight.cavallo.vigore / 2); }] },
        { testo: 'Per ora il ferro tiene.' })],
      reply: '«Tiene, tiene.»' },
  ],
});

Events.register({
  id: 'porta.braccio', kind: 'porta', where: { porte: ['saladarmi', 'taverna'] }, cooldown: 32,
  condition: (ctx) => ctx.knight.oro >= 3,
  title: 'Braccio di ferro',
  text: 'Un soldato pianta il gomito sul tavolo. «Tre monete a chi mi piega il braccio. Tre a me se non ci riesci.»',
  options: [
    { text: 'Accettare (3 oro)', prereq: (ctx) => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
      effects: [{ type: 'forza', delta: -5 }, (ctx) => {
        const p = 0.25 + 0.5 * (Knight.forza.cur / Knight.forza.max);
        if (Math.random() < p) { Knight.oro += 3; ctx.log('Il suo braccio cede, tremando. (+3 oro)'); }
        else { Knight.oro = Math.max(0, Knight.oro - 3); ctx.log('Il tuo polso tocca il legno. (−3 oro)'); }
      }],
      reply: 'Le mani si stringono. Intorno fanno silenzio.' },
    { text: 'Declinare', effects: [], reply: '«Un\'altra volta.»' },
  ],
});

Events.register({
  id: 'porta.gabella', kind: 'porta', where: { porte: ['palazzo', 'mercato'], luoghi: ['borgo'] }, cooldown: 40,
  condition: (ctx) => ctx.knight.oro >= 2,
  title: 'La gabella',
  text: 'Un gabelliere con un registro sotto il braccio ti ferma. «Chi porta armi nel borgo paga la gabella. Due monete.»',
  options: [
    { text: 'Pagare (2 oro)', effects: [{ type: 'oro', delta: -2 }], reply: 'Scrive il tuo nome nel registro, storto.' },
    { text: 'Ricordargli che i cavalieri non pagano', effects: [_ecCaso(0.6, { testo: 'Borbotta e ti lascia andare.' },
      { testo: 'Chiama due guardie. Alla fine paghi il doppio.', effects: [{ type: 'oro', delta: -4 }] })],
      reply: 'Lo guardi dall\'alto.' },
    { text: 'Tornare indietro', effects: [{ type: 'volonta', delta: -3 }], reply: 'Volti le spalle al registro.' },
  ],
});

Events.register({
  id: 'sonno.furto', kind: 'sonno', where: { dove: ['taverna', 'fienile'] }, cooldown: 40,
  condition: (ctx) => ctx.knight.oro >= 3,
  title: 'La borsa leggera',
  text: 'Al risveglio la borsa è slacciata. Qualcuno, nella notte, ci ha messo le mani.',
  options: [
    { text: 'Cercare il ladro', effects: [_ecPerdi('Te ne mancano parecchie'), { type: 'tempo', minuti: 30 }, _ecCaso(0.35,
      { testo: 'Lo stalliere ha visto un forestiero uscire all\'alba: lo raggiungi alla fontana, e ti rende la metà.', effects: [{ type: 'oro', delta: 2 }] },
      { testo: 'Nessuno ha visto niente.' })],
      reply: 'Fai il giro di tutti, uno per uno.' },
    { text: 'Lasciar perdere', effects: [_ecPerdi('Te ne mancano parecchie')], reply: 'La prossima volta dormirai con la borsa sotto la testa.' },
  ],
});

Events.register({
  id: 'sonno.cena', kind: 'sonno', where: { dove: ['taverna'] }, cooldown: 40,
  title: 'La cena di ieri',
  text: 'Ti svegli con lo stomaco sottosopra. La zuppa di ieri sera non era fresca.',
  options: [
    { text: 'Restare a letto un altro po\'', effects: [{ type: 'tempo', minuti: 120 }, { type: 'salute', delta: -3 }], reply: 'Due ore dopo il mondo smette di girare.' },
    { text: 'Rimettersi in piedi subito', effects: [{ type: 'salute', delta: -6 }, { type: 'forza', delta: -10 }], reply: 'Ti alzi, pallido, e ti appoggi al muro.' },
  ],
});

// ═══ Incontri in terra nemica (lotto 6, con G3 passo 3) ═════════════════════════════════════════════════════════════
// ─── Secondo giro (5/12/2026): porte di mulini e ovili, e la stima della casata del luogo ─────────────────────────
// where.siti: solo nei villaggi di quel sito (ctx.luogo.sito: 'mulino', 'ovile'; filtro in main.js, eventoCasualeAllaPorta).
// where.stima = [min, max]: solo se la stima della casata del luogo (ctx.fazione.casata) è in quell'intervallo
// (condition con _ecStima; il campo serve alla verifica). La prima volta: Guida 'stima.genti'.
const _ecStimaQui = (ctx) => (ctx && ctx.fazione && ctx.fazione.casata && typeof Knight !== 'undefined' ? Knight.repDi(ctx.fazione.casata.id) : null);
const _ecStima = (ctx, min, max) => { const s = _ecStimaQui(ctx); return s != null && s >= min && s <= max; };
const _ecRepQui = (delta) => (ctx) => {
  const c = ctx && ctx.fazione && ctx.fazione.casata;
  if (c && typeof Knight !== 'undefined') Knight.cambiaRep(c.id, delta, c.nome);
};
const _ecDai = (oggetto, testo) => (ctx) => {
  if (!Knight.zainoPieno()) { Knight.zaino.push(oggetto); ctx.log(testo); } else ctx.log('Non hai posto per portarlo via.');
};

// ─── Mulini ──────────────────────────────────────────────────────────────────
Events.register({
  id: 'porta.mulino.sacchi', kind: 'porta', where: { porte: ['mulino'], siti: ['mulino'] }, cooldown: 24,
  condition: () => _ecGiorno(),
  title: 'Il mugnaio senza garzone',
  text: 'Il mugnaio ha la schiena piegata sotto un sacco. «Il garzone è a letto con la febbre, e i carri aspettano. Una mano, cavaliere? Pago in farina o in monete, come volete.»',
  options: [
    { text: 'Caricare i sacchi (2 ore)', effects: [{ type: 'forza', delta: -10 }, { type: 'tempo', minuti: 120 }, { type: 'oro', delta: 3 }],
      reply: 'Sacchi bianchi su sacchi bianchi. Il mugnaio ti conta tre monete in mano.' },
    { text: 'Caricare i sacchi, e farsi pagare in pane', prereq: (ctx) => !ctx.knight.zainoPieno(), prereqLabel: '(zaino pieno)',
      effects: [{ type: 'forza', delta: -10 }, { type: 'tempo', minuti: 120 }, _ecDai('Pane e formaggio', 'La moglie del mugnaio ti incarta pane e formaggio.')],
      reply: 'Sacchi bianchi su sacchi bianchi.' },
    { text: 'Avere altro da fare', effects: [], reply: 'Il mugnaio sospira e si rimette il sacco in spalla.' },
  ],
});

Events.register({
  id: 'porta.mulino.ruota', kind: 'porta', where: { porte: ['mulino'], siti: ['mulino'] }, cooldown: 32,
  title: 'La ruota ferma',
  text: 'La ruota del mulino non gira: un tronco portato dalla piena si è incastrato fra le pale. Il mugnaio guarda l\'acqua fredda e non si decide.',
  options: [
    { text: 'Entrare nell\'acqua e liberarla',
      effects: [{ type: 'forza', delta: -10 }, { type: 'salute', delta: -4 }, { type: 'tempo', minuti: 60 }, _ecCaso(0.5,
        { testo: 'Il tronco si stacca e la ruota riparte con uno scroscio. Il mugnaio ti mette in mano quattro monete.', effects: [{ type: 'oro', delta: 4 }] },
        { testo: 'Il tronco si stacca. Il mugnaio non ha monete, ma lo racconterà a tutti.', effects: [{ type: 'onore', delta: 1 }] })],
      reply: 'L\'acqua ti toglie il fiato.' },
    { text: 'Legare una corda al cavallo e tirare', prereq: (ctx) => ctx.knight.inSella || !!ctx.knight.cavallo, prereqLabel: '(serve un cavallo)',
      effects: [{ type: 'tempo', minuti: 45 }, _ecCaso(0.7, { testo: 'Il cavallo punta gli zoccoli e il tronco viene via.', effects: [{ type: 'oro', delta: 2 }] },
        { testo: 'La corda si spezza. Il mugnaio ringrazia lo stesso.' })],
      reply: 'Fai un nodo da barcaiolo.' },
    { text: 'Lasciarlo al mugnaio', effects: [], reply: '«Aspetterò mio cognato», dice, senza convinzione.' },
  ],
});

Events.register({
  id: 'porta.mulino.gesso', kind: 'porta', where: { porte: ['mulino'], siti: ['mulino'] }, cooldown: 48,
  title: 'Farina bianca, troppo bianca',
  text: 'Dietro la macina, un sacco di gesso macinato fine, e una paletta sporca di farina. Il mugnaio ti vede guardare e diventa rosso.',
  options: [
    { text: 'Dirgli in faccia che lo sai', effects: [{ type: 'onore', delta: 1 }, { type: 'volonta', delta: -5 }],
      reply: '«Il grano è poco e il signore vuole la sua parte», borbotta. Ma il sacco di gesso finisce nel fiume.' },
    { text: 'Far finta di niente', effects: [], reply: 'Esci. Il pane del villaggio, da oggi, ha un sapore diverso.' },
    { text: 'Accettare un sacco di farina buona per tacere', prereq: (ctx) => !ctx.knight.zainoPieno(), prereqLabel: '(zaino pieno)',
      effects: [{ type: 'onore', delta: -1 }, _ecDai('Pane e formaggio', 'Farina buona e un formaggio, in un fagotto.')],
      reply: 'Il mugnaio ti chiama fratello, e non ti guarda negli occhi.' },
  ],
});

// ─── Ovili ───────────────────────────────────────────────────────────────────
Events.register({
  id: 'porta.ovile.agnello', kind: 'porta', where: { porte: ['stalla'], siti: ['ovile'] }, cooldown: 24,
  condition: () => _ecGiorno(),
  title: 'L\'agnello nel crepaccio',
  text: 'Il pastore è chino su un crepaccio dietro l\'ovile. Laggiù, un agnello bela. «Io non ci arrivo, ho le ginocchia di un vecchio.»',
  options: [
    { text: 'Calarsi nel crepaccio',
      effects: [{ type: 'forza', delta: -8 }, { type: 'tempo', minuti: 40 }, _ecCaso(0.75,
        { testo: 'Risali con l\'agnello sotto il braccio. Il pastore ti dà un formaggio intero.', effects: [_ecDai('Pane e formaggio', 'Il formaggio va nello zaino.')] },
        { testo: 'Un sasso cede: l\'agnello lo salvi, ma ti graffi tutto.', effects: [{ type: 'salute', delta: -6 }, { type: 'onore', delta: 1 }] })],
      reply: 'Ti tieni alle radici.' },
    { text: 'Calarsi con una corda dal cavallo', prereq: (ctx) => !!ctx.knight.cavallo, prereqLabel: '(serve un cavallo)',
      effects: [{ type: 'tempo', minuti: 30 }, { type: 'oro', delta: 1 }],
      reply: 'Il cavallo tiene. L\'agnello torna alla madre, il pastore ti dà la moneta che ha.' },
    { text: 'Augurargli buona fortuna', effects: [], reply: 'Il pastore non risponde. Guarda giù.' },
  ],
});

Events.register({
  id: 'porta.ovile.lupi', kind: 'porta', where: { porte: ['stalla'], siti: ['ovile'] }, cooldown: 40,
  condition: () => _ecSera(),
  title: 'Orme intorno al recinto',
  text: 'Il pastore ti mostra le orme nel fango, intorno al recinto. «Tornano stanotte. Due notti fa mi hanno preso un montone. Se restate di guardia, vi do quello che ho.»',
  options: [
    { text: 'Fare la guardia al recinto',
      effects: [{ type: 'tempo', minuti: 180 }, { type: 'combat', enemy: 'bestie.lupo', onWin: [{ type: 'oro', delta: 4 }], onFlee: [{ type: 'volonta', delta: -5 }] }],
      reply: 'Ti siedi con la schiena al recinto. A mezzanotte, due occhi gialli.' },
    { text: 'Accendere fuochi intorno al recinto', effects: [{ type: 'forza', delta: -6 }, { type: 'tempo', minuti: 90 }, { type: 'oro', delta: 1 }],
      reply: 'I lupi girano al largo fino all\'alba. Il pastore ti dà una moneta e molte grazie.' },
    { text: 'Avere altra strada da fare', effects: [], reply: 'Il pastore chiude il cancello con un fil di ferro.' },
  ],
});

Events.register({
  id: 'porta.ovile.tosatura', kind: 'porta', where: { porte: ['stalla'], siti: ['ovile'] }, cooldown: 48,
  condition: () => _ecGiorno(),
  title: 'La tosatura',
  text: 'Nel cortile dell\'ovile si tosa: pecore a terra, forbici, risate. «Cavaliere, se tenete ferme le bestie andiamo il doppio più svelti.»',
  options: [
    { text: 'Tenere ferme le pecore (2 ore)', effects: [{ type: 'forza', delta: -8 }, { type: 'tempo', minuti: 120 }, { type: 'oro', delta: 2 }],
      reply: 'Alla fine hai lana dappertutto, e due monete.' },
    { text: 'Comprare una coperta di lana (3 oro)', prereq: (ctx) => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
      effects: [{ type: 'oro', delta: -3 }, { type: 'volonta', delta: 8 }],
      reply: 'Lana grezza, calda. Stanotte dormirai meglio.' },
    { text: 'Salutare e andare', effects: [], reply: 'Qualcuno ti lancia un fiocco di lana, ridendo.' },
  ],
});

// ─── La stima della casata del luogo ─────────────────────────────────────────
Events.register({
  id: 'porta.stima.ospite', kind: 'porta', where: { porte: ['taverna'], stima: [3, 5] }, cooldown: 40,
  condition: (ctx) => _ecStima(ctx, 3, 5),
  title: 'Offre la casa',
  text: 'L\'oste ti riconosce e alza la voce perché lo sentano tutti. «Il cavaliere che ha servito il nostro signore! Qui non paga.» Ti mette davanti una scodella fumante.',
  options: [
    { text: 'Accettare', effects: [{ type: 'forza', delta: 12 }, { type: 'tempo', minuti: 40 }], reply: 'Mangi in silenzio, con mezza sala che ti guarda.' },
    { text: 'Pagare lo stesso (2 oro)', prereq: (ctx) => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)',
      effects: [{ type: 'oro', delta: -2 }, { type: 'forza', delta: 12 }, { type: 'onore', delta: 1 }, { type: 'tempo', minuti: 40 }],
      reply: 'L\'oste prende le monete come si prende un regalo.' },
  ],
});

Events.register({
  id: 'porta.stima.supplica', kind: 'porta', where: { porte: ['mercato', 'cappella'], stima: [3, 5] }, cooldown: 48,
  condition: (ctx) => _ecStima(ctx, 3, 5),
  title: 'Una supplica',
  text: (ctx) => `Una donna ti ferma, le mani giunte. «Voi il signore vi ascolta. Mio figlio è in cella per una rissa da niente: una parola vostra, e la ${ctx.fazione.casata.nome} lo lascia andare.»`,
  options: [
    { text: 'Andare a parlare al castellano (1 ora)', effects: [{ type: 'tempo', minuti: 60 }, _ecCaso(0.6,
      { testo: 'Il castellano sbuffa, ma firma. La donna ti bacia le mani.', effects: [{ type: 'onore', delta: 1 }] },
      { testo: 'Il castellano non vuole sentire ragioni. «Il ragazzo ha rotto una testa. Resta dov\'è.»' })],
      reply: 'La donna ti segue fino alla porta del castello.' },
    { text: 'Spenderci la tua parola e un po\' d\'oro (4 oro)', prereq: (ctx) => ctx.knight.oro >= 4, prereqLabel: '(servono 4 oro)',
      effects: [{ type: 'oro', delta: -4 }, { type: 'onore', delta: 1 }, { type: 'tempo', minuti: 60 }],
      reply: 'Il carceriere conta le monete. Il ragazzo esce a testa bassa.' },
    { text: 'Dire che non è affare tuo', effects: [{ type: 'volonta', delta: -4 }], reply: 'La donna abbassa le mani e se ne va.' },
  ],
});

Events.register({
  id: 'porta.stima.malvisto', kind: 'porta', where: { porte: ['taverna', 'mercato'], stima: [-2, -1] }, cooldown: 32,
  condition: (ctx) => _ecStima(ctx, -2, -1),
  title: 'Sguardi storti',
  text: (ctx) => `Al tuo passaggio la gente si zittisce. Qualcuno sputa per terra. Si sa, da queste parti, che con la ${ctx.fazione.casata.nome} non sei in buoni rapporti.`,
  options: [
    { text: 'Fare finta di niente', effects: [{ type: 'volonta', delta: -6 }], reply: 'Le voci riprendono alle tue spalle.' },
    { text: 'Offrire da bere a chi ti guarda storto (3 oro)', prereq: (ctx) => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
      effects: [{ type: 'oro', delta: -3 }, { type: 'tempo', minuti: 40 }, _ecCaso(0.4,
        { testo: 'Alla seconda coppa qualcuno ride con te. Le voci girano anche in meglio.', effects: [_ecRepQui(1)] },
        { testo: 'Bevono il tuo vino e continuano a guardarti storto.' })],
      reply: 'Batti le monete sul banco.' },
    { text: 'Chiedere a voce alta chi ha qualcosa da dirti', effects: [{ type: 'combat', enemy: 'popolo.avventori', onWin: [{ type: 'volonta', delta: 5 }], onFlee: [{ type: 'volonta', delta: -8 }] }],
      reply: 'Un uomo grosso si alza dal fondo della sala.' },
  ],
});

Events.register({
  id: 'porta.stima.guardie', kind: 'porta', where: { porte: ['taverna', 'mercato'], luoghi: ['borgo'], stima: [-5, -3] }, cooldown: 32,
  condition: (ctx) => _ecStima(ctx, -5, -3),
  title: 'Le guardie',
  text: (ctx) => `Due guardie con i colori della ${ctx.fazione.casata.nome} ti si piantano davanti. «Il signore ha una lista. Tu ci sei sopra. Vieni con noi, o paghi la multa qui.»`,
  options: [
    { text: 'Pagare la multa (8 oro)', prereq: (ctx) => ctx.knight.oro >= 8, prereqLabel: '(servono 8 oro)',
      effects: [{ type: 'oro', delta: -8 }], reply: 'Contano, si guardano, ti lasciano andare. «Non farti rivedere.»' },
    { text: 'Rispondere con la spada', effects: [{ type: 'combat', enemy: 'casata.soldato', onWin: [_ecRepQui(-1)], onFlee: [{ type: 'forza', delta: -8 }] }],
      reply: 'Le guardie abbassano le lance.' },
    { text: 'Scappare fra la folla', effects: [{ type: 'forza', delta: -12 }, _ecCaso(0.6, { testo: 'Ti perdono nei vicoli.' },
      { testo: 'Ti raggiungono alla porta del borgo. Ti svuotano la borsa e ti spingono fuori.', effects: [_ecPerdi('La multa la prendono da sé.')] })],
      reply: 'Ti butti fra i banchi.' },
  ],
});

Events.register({
  id: 'porta.stima.rimedio', kind: 'porta', where: { porte: ['palazzo', 'cappella'], stima: [-2, -1] }, cooldown: 64,
  condition: (ctx) => _ecStima(ctx, -2, -1),
  title: 'Un modo per rimediare',
  text: (ctx) => `Il cappellano ti prende da parte. «Alla ${ctx.fazione.casata.nome} non ti vogliono bene, lo sai. Ma il signore è più pratico di quanto sembri: un dono al castello, o un lavoro onesto per la comunità, e le cose cambiano.»`,
  options: [
    { text: 'Lasciare un dono per il castello (6 oro)', prereq: (ctx) => ctx.knight.oro >= 6, prereqLabel: '(servono 6 oro)',
      effects: [{ type: 'oro', delta: -6 }, _ecRepQui(1)], reply: 'Il cappellano annota il dono su un registro.' },
    { text: 'Lavorare un giorno al muro del borgo', effects: [{ type: 'forza', delta: -14 }, { type: 'tempo', minuti: 360 }, _ecRepQui(1)],
      reply: 'Pietre su pietre, sotto gli occhi di tutti. A sera qualcuno ti porta un\'acqua.' },
    { text: 'Rifiutare: non hai niente da farti perdonare', effects: [], reply: 'Il cappellano allarga le braccia.' },
  ],
});

// kind 'nemica': solo dove ctx.fazione.terraNemica (territorio di una rivale del signore). where.riconosciuto: true =
// solo se il cavaliere è riconosciuto (tiro con ctx.fazione.riconoscimento), false = solo se non lo è; where.insegne:
// con o senza i colori. Frequenza in js/3d/main.js (EVENTI_NEMICI × moltiplicatoreOstili), per strada nella Scena e sulla
// Carta. Contenuti in docs/MISSIONI.md.
const _enNemica = (ctx) => ctx.fazione && ctx.fazione.casata;
// Il nome della casata del luogo solo se il cavaliere ne ha notizia (Conoscenza, G3); se no resta anonima.
const _enDella = (ctx) => {
  const c = _enNemica(ctx);
  if (!c) return 'della casata nemica';
  return typeof Conoscenza !== 'undefined' && !Conoscenza.conosciuta(c.id) ? 'di una casata che non conosci' : `della ${c.nome}`;
};
// Per chi si combatte: il signore (giurata) o, di ventura, la casata committente del contratto aperto.
const _enPadrone = (ctx) => ctx.fazione && (ctx.fazione.signore || ctx.fazione.committente) || null;
const _enChi = (ctx) => (ctx.fazione && ctx.fazione.signore ? 'tuo signore' : 'tuo committente');
const _enRep = (chi, delta) => (ctx) => {
  const f = ctx.fazione || {};
  const id = chi === 'nemica' ? f.casata && f.casata.id : (f.signore || f.committente);
  if (id) Knight.cambiaRep(id, delta);
};

Events.register({
  id: 'nemica.pattuglia', kind: 'nemica', where: { riconosciuto: true }, cooldown: 8,
  title: 'La pattuglia',
  text: (ctx) => `Quattro uomini con i colori ${_enDella(ctx)} escono da dietro una siepe e ti sbarrano la strada. Il caporale ti guarda le insegne e sputa. «Lo sapevo. Uno dei loro.»`,
  options: [
    { text: 'Combattere',
      effects: [{ type: 'combat', enemy: 'casata.soldato', onWin: [_enRep('nemica', -1), _enRep('signore', 1)], onFlee: [{ type: 'volonta', delta: -5 }] }],
      reply: 'Sguaini la spada.' },
    { text: 'Fuggire per i campi', effects: [{ type: 'forza', delta: -12 }, { type: 'tempo', minuti: 30 }],
      reply: 'Corri fra i solchi finché le loro voci si perdono.' },
    { text: 'Pagare il pedaggio che chiedono (6 oro)', prereq: (ctx) => ctx.knight.oro >= 6, prereqLabel: '(servono 6 oro)',
      effects: [{ type: 'oro', delta: -6 }, { type: 'volonta', delta: -5 }], reply: 'Il caporale intasca e ride. Ti lasciano passare.' },
  ],
});

Events.register({
  id: 'nemica.cavaliere', kind: 'nemica', where: { riconosciuto: true, insegne: true }, cooldown: 24,
  condition: (ctx) => !!_enPadrone(ctx),
  title: 'Il cavaliere nemico',
  text: (ctx) => `Un cavaliere ${_enDella(ctx)} ferma il cavallo in mezzo alla strada e abbassa la visiera. «Porti quei colori sulla mia terra. O li togli, o li difendi.»`,
  options: [
    { text: 'Difenderli',
      effects: [{ type: 'combat', enemy: 'casata.cavaliere', onWin: [{ type: 'onore', delta: 1 }, _enRep('signore', 1), _enRep('nemica', -1)],
        onFlee: [{ type: 'onore', delta: -1 }], onSurrender: [{ type: 'onore', delta: -1 }] }],
      reply: 'Abbassi la visiera anche tu.' },
    { text: 'Rifiutare il duello e passare oltre', effects: [{ type: 'onore', delta: -1 }],
      reply: '«Lo racconterò al mio signore», ti grida dietro.' },
  ],
});

Events.register({
  id: 'nemica.domande', kind: 'nemica', where: { riconosciuto: false }, cooldown: 16,
  title: 'Chi sei?',
  text: (ctx) => `Due armigeri ${_enDella(ctx)} ti fermano. «Forestiero. Da dove vieni, e per chi porti la spada?»`,
  options: [
    { text: 'Dire che sei un cavaliere di ventura in cerca di lavoro',
      effects: [_ecCaso(0.65, { testo: 'Si guardano, poi alzano le spalle. «Va\' pure.»' },
        { testo: 'Uno dei due ti ha già visto: «Bugiardo! È uno dei loro!» Ti tolgono la borsa e ti cacciano a calci.',
          effects: [_enRep('nemica', -1), (ctx) => { const n = Math.min(Knight.oro, 5); Knight.oro -= n; ctx.log(`(−${n} oro)`); }] })],
      reply: 'Rispondi senza fretta.' },
    { text: 'Pagare da bere e non rispondere (3 oro)', prereq: (ctx) => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
      effects: [{ type: 'oro', delta: -3 }], reply: 'Le monete fanno sparire le domande.' },
    { text: 'Dire il vero', effects: [_enRep('nemica', -1), { type: 'tempo', minuti: 60 }],
      reply: 'Ti scortano fino al confine, senza una parola. Il tuo nome adesso lo sanno.' },
  ],
});

Events.register({
  id: 'nemica.disertore', kind: 'nemica', where: { riconosciuto: false }, cooldown: 32,
  condition: (ctx) => !!_enPadrone(ctx),
  title: 'Il disertore',
  text: (ctx) => `Un uomo magro, con la giubba ${_enDella(ctx)} rivoltata, ti si avvicina sottovoce. «So dove tengono i cavalli e quanti sono alla torre. Al ${_enChi(ctx)} interesserebbe. Quattro monete, e me ne vado lontano.»`,
  options: [
    { text: (ctx) => `Pagare (4 oro) e portare la notizia al ${_enChi(ctx)}`, prereq: (ctx) => ctx.knight.oro >= 4, prereqLabel: '(servono 4 oro)',
      effects: [{ type: 'oro', delta: -4 }, _enRep('signore', 1)], reply: 'Parla in fretta, poi sparisce fra gli alberi.' },
    { text: 'Consegnarlo alla sua casata', effects: [{ type: 'onore', delta: -1 }, _enRep('nemica', 1), { type: 'oro', delta: 3 }],
      reply: 'Lo trascinano via. Il capitano ti dà tre monete e non ti guarda in faccia.' },
    { text: 'Mandarlo via', effects: [], reply: '«Allora non mi hai visto.»' },
  ],
});

Events.register({
  id: 'nemica.vedetta', kind: 'nemica', where: { riconosciuto: true, insegne: false }, cooldown: 24,
  title: 'Riconosciuto',
  text: 'Un ragazzo che pascola le capre ti fissa, poi lascia il gregge e corre verso il villaggio. Ti ha riconosciuto, anche senza colori.',
  options: [
    { text: 'Raggiungerlo prima che dia l\'allarme', effects: [{ type: 'forza', delta: -8 }, _ecCaso(0.5,
      { testo: 'Lo prendi per la collottola. Una moneta e una paura bastano a farlo tacere.', effects: [{ type: 'oro', delta: -1 }] },
      { testo: 'È più svelto di te. Dal villaggio suona la campana.', effects: [_enRep('nemica', -1)] })],
      reply: 'Ti lanci di corsa.' },
    { text: 'Lasciarlo andare e cambiare strada', effects: [{ type: 'tempo', minuti: 60 }, _enRep('nemica', -1)],
      reply: 'Allunghi il cammino per i boschi. Domani lo sapranno tutti.' },
  ],
});

Events.register({
  id: 'nemica.saccheggio', kind: 'nemica', cooldown: 40,
  condition: (ctx) => !!_enPadrone(ctx),
  title: 'Il granaio',
  text: (ctx) => `Un granaio isolato ${_enDella(ctx)}, la porta socchiusa. Nessuno in vista. Dentro, sacchi di grano e una cassetta.`,
  options: [
    { text: 'Prendere la cassetta', effects: [{ type: 'onore', delta: -1 }, _ecCaso(0.7,
      { testo: 'Dentro, monete della decima.', effects: [{ type: 'oro', delta: 8 }] },
      { testo: 'Il fattore ti sorprende con il forcone e grida aiuto. Scappi a mani vuote.', effects: [_enRep('nemica', -1)] })],
      reply: 'Entri piano.' },
    { text: (ctx) => `Dare fuoco al granaio, per il ${_enChi(ctx)}`, effects: [{ type: 'onore', delta: -1 }, _enRep('signore', 1), _enRep('nemica', -1), { type: 'tempo', minuti: 20 }],
      reply: 'Il fumo si vede da lontano. Te ne vai prima che arrivi qualcuno.' },
    { text: 'Tirare dritto', effects: [], reply: 'Non sei un ladro di grano.' },
  ],
});

// ─── G5: il compagno traditore che torna nemico (Seguito.traditoreNemico, aggancio in main.js) ──────────────────────
// Un solo incontro per traditore: ogni scelta lo chiude (Seguito.traditoreAffrontato). Il nemico dipende dal mestiere.
// Il nemico secondo il mestiere e il grado a cui era arrivato (0 novizio, 1 provato, 2 veterano): chi hai fatto crescere
// torna più pericoloso. Il grado lo fissa la scelta (funzione prima dello scontro); lo scontro lo legge quando comincia.
const _NEMICI_TRADITORE = { lama: ['banditi.predone', 'casata.soldato', 'casata.cavaliere'],
  ombra: ['banditi.ladro', 'banditi.boscaglia', 'banditi.predone'], conoscitore: ['banditi.boscaglia', 'banditi.predone', 'casata.soldato'] };
let _gradoTraditore = 1;
const _tradito = (esito) => (ctx) => { if (ctx.traditore && typeof Seguito !== 'undefined') Seguito.traditoreAffrontato(ctx.traditore.id, esito); };
const _traditoreScontro = (tipo) => [(ctx) => { _gradoTraditore = Math.max(0, Math.min(2, ctx.traditore?.grado ?? 1)); }, { type: 'combat',
  get enemy() { return _NEMICI_TRADITORE[tipo][_gradoTraditore]; },
  onWin: [_tradito('vinto'), { type: 'onore', delta: 1 }], onFlee: [_tradito('fuggito')], onSurrender: [_tradito('resa'), { type: 'oro', delta: -5 }],
  onDefeat: [_tradito('sconfitto')], onDeath: [_tradito('morto')] }];
const _nomeTraditore = (ctx) => (ctx.traditore && ctx.traditore.nome) || 'il tuo vecchio compagno';

Events.register({
  id: 'traditore.lama', kind: 'traditore', cooldown: 1, condition: (ctx) => ctx.traditore?.tipo === 'lama',
  title: 'Una vecchia conoscenza',
  text: (ctx) => `In mezzo alla strada, con la spada già sguainata, c'è ${_nomeTraditore(ctx)}. Ha un mantello nuovo e colori che non sono i tuoi. «Ti avevo detto che ci saremmo rivisti.»`,
  options: [
    { text: 'Batterti', effects: _traditoreScontro('lama'), reply: 'Non serve dire altro.' },
    { text: 'Ricordargli quello che avete passato insieme', effects: [_tradito('parlato'), { type: 'volonta', delta: -5 }],
      reply: 'Abbassa la punta, poi la rinfodera. Se ne va senza voltarsi. Non lo rivedrai.' },
  ],
});

Events.register({
  id: 'traditore.ombra', kind: 'traditore', cooldown: 1, condition: (ctx) => ctx.traditore?.tipo === 'ombra',
  title: 'Una vecchia conoscenza',
  text: (ctx) => `Una voce che conosci, alle tue spalle: ${_nomeTraditore(ctx)}. Non è solo: dagli alberi escono altri due, coltelli in pugno. «La tua borsa, e siamo pari.»`,
  options: [
    { text: 'Combattere', effects: _traditoreScontro('ombra'), reply: 'Ti giri di scatto.' },
    { text: 'Dargli quello che chiede (8 oro)', prereq: (ctx) => ctx.knight.oro >= 8, prereqLabel: '(servono 8 oro)',
      effects: [{ type: 'oro', delta: -8 }, { type: 'volonta', delta: -8 }, _tradito('pagato')],
      reply: 'Conta le monete con il sorriso di sempre. «Non cercarmi più.» Sparisce fra gli alberi.' },
    { text: 'Scappare', effects: [{ type: 'forza', delta: -12 }, { type: 'tempo', minuti: 30 }, _tradito('fuggito')],
      reply: 'Corri finché le loro risate si perdono nel bosco.' },
  ],
});

Events.register({
  id: 'traditore.conoscitore', kind: 'traditore', cooldown: 1, condition: (ctx) => ctx.traditore?.tipo === 'conoscitore',
  title: 'Una vecchia conoscenza',
  text: (ctx) => `Ti aspettavano: ${_nomeTraditore(ctx)} conosceva la strada che avresti preso, come conosceva tutte le altre. Con lui, uomini che non hanno l'aria di pellegrini.`,
  options: [
    { text: 'Combattere', effects: _traditoreScontro('conoscitore'), reply: 'Sono più di quanti pensavi.' },
    { text: 'Offrirgli di dividere la strada, come una volta', effects: [{ type: 'tempo', minuti: 60 }, _tradito('parlato')],
      reply: 'Ride, ma ascolta. Alla fine fa cenno ai suoi di lasciarti passare. «Per l\'ultima volta.»' },
  ],
});

// ─── kind 'scena': eventi a piedi o a cavallo nella Scena, fuori dai luoghi (secondo giro, 5/12/2026) ───────────────
// Il tiro e la carta li fa G2 in main.js (sui metri percorsi, con le pause degli incontri). ctx.scena = { bioma,
// momento: 'giorno' | 'sera' | 'notte', vicinoStrada, strada: { d, classe }, inSella, x, z }. where.biomes: codici
// World.BIOME (1 pianura, 2 foresta, 3 collina, 4 montagna, 5 palude, 10 roccia…). inSella: false = non in sella.
const _esMomento = (ctx, ...m) => !!(ctx.scena && m.includes(ctx.scena.momento));
const _esStrada = (ctx) => !!(ctx.scena && ctx.scena.vicinoStrada);
const _esSella = (ctx) => !!(ctx.scena ? ctx.scena.inSella : ctx.knight && ctx.knight.inSella);
const _esDai = (oggetto, testo) => (ctx) => {
  if (!Knight.zainoPieno()) { Knight.zaino.push(oggetto); ctx.log(testo); } else ctx.log('Non hai posto per portarlo via.');
};

Events.register({
  id: 'scena.ferito', kind: 'scena', cooldown: 24,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'giorno', 'sera'),
  title: 'Sul ciglio della strada',
  text: 'Un uomo è seduto sul ciglio, la gamba fasciata alla meglio con uno straccio sporco di sangue. «Briganti. Mi hanno preso il mulo e tutto. Non chiedo niente, solo un sorso d\'acqua.»',
  options: [
    { text: 'Fasciarlo con le tue bende', prereq: _ecHa('Bende di lino'), prereqLabel: '(servono bende)',
      effects: [_ecTogli('Bende di lino'), { type: 'onore', delta: 1 }, { type: 'tempo', minuti: 20 }],
      reply: 'Stringi bene. L\'uomo ti stringe la mano con tutte e due le sue.' },
    { text: 'Dargli da bere e aiutarlo fino al primo villaggio', effects: [{ type: 'forza', delta: -8 }, { type: 'tempo', minuti: 60 }, _ecCaso(0.5,
      { testo: 'Al villaggio lo riconoscono: è il fratello del fabbro, che ti mette in mano due monete.', effects: [{ type: 'oro', delta: 2 }] },
      { testo: 'Al villaggio lo affidano alla vedova del pozzo. Ti ringraziano come possono.', effects: [{ type: 'onore', delta: 1 }] })],
      reply: 'Si appoggia alla tua spalla, zoppicando.' },
    { text: 'Tirare dritto', effects: [], reply: 'Senti il suo sguardo sulla schiena per un pezzo di strada.' },
  ],
});

Events.register({
  id: 'scena.pozzo', kind: 'scena', where: { biomes: [2, 3] }, cooldown: 48,
  condition: (ctx) => !_esStrada(ctx) && _esMomento(ctx, 'giorno', 'sera'),
  title: 'Il pozzo nel bosco',
  text: 'Fra gli alberi, un pozzo di pietra che nessuno usa più, coperto di muschio. In fondo, alla luce, qualcosa luccica: monete gettate da chi passava ed esprimeva un desiderio.',
  options: [
    { text: 'Calarsi a prenderle', effects: [{ type: 'forza', delta: -10 }, { type: 'tempo', minuti: 40 }, _ecCaso(0.55,
      { testo: 'Monete vecchie, verdi di muffa, ma buone.', effects: [{ type: 'oro', delta: 4 }] },
      { testo: 'Una pietra cede sotto il piede. Risali senza niente, con un ginocchio sbucciato.', effects: [{ type: 'salute', delta: -6 }] })],
      reply: 'Le pietre sono viscide.' },
    { text: 'Gettarci una moneta anche tu', prereq: (ctx) => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)',
      effects: [{ type: 'oro', delta: -1 }, { type: 'volonta', delta: 8 }], reply: 'Il tonfo arriva dopo un po\'. Chissà.' },
    { text: 'Lasciare il pozzo ai desideri degli altri', effects: [], reply: 'Riprendi il cammino.' },
  ],
});

Events.register({
  id: 'scena.cervo', kind: 'scena', where: { biomes: [2, 3, 11, 12] }, cooldown: 32,
  condition: (ctx) => _esMomento(ctx, 'giorno'),
  title: 'Il cervo',
  text: 'Un cervo con un palco enorme attraversa il sentiero davanti a te, si ferma, ti guarda. Le terre di un signore, probabilmente: la caccia qui è sua.',
  options: [
    { text: 'Inseguirlo a cavallo', prereq: _esSella, prereqLabel: '(serve essere in sella)',
      effects: [{ type: 'forza', delta: -8 }, { type: 'tempo', minuti: 60 }, _ecCaso(0.4,
        { testo: 'Lo raggiungi in una radura. Carne per giorni, e nessuno ti ha visto.', effects: [_esDai('Carne secca e mele', 'Ne affumichi un pezzo per il viaggio.')] },
        { testo: 'Il cervo sparisce nel fitto. Il cavallo è sfiancato.' })],
      reply: 'Sproni.' },
    { text: 'Restare a guardarlo', effects: [{ type: 'volonta', delta: 6 }], reply: 'Se ne va senza fretta. Ti resta addosso una calma strana.' },
  ],
});

Events.register({
  id: 'scena.croce', kind: 'scena', cooldown: 32,
  condition: (ctx) => _esStrada(ctx),
  title: 'La croce di confine',
  text: 'Al bivio, una croce di pietra segna il confine fra due terre. Ai piedi, un cesto di uova e pane: un\'offerta fresca di stamattina.',
  options: [
    { text: 'Fermarti a pregare', effects: [{ type: 'tempo', minuti: 20 }, { type: 'volonta', delta: 8 }], reply: 'Il vento muove l\'erba. Per un poco, niente fretta.' },
    { text: 'Prendere il pane dell\'offerta', prereq: (ctx) => !ctx.knight.zainoPieno(), prereqLabel: '(zaino pieno)',
      effects: [{ type: 'onore', delta: -1 }, _esDai('Pane e formaggio', 'Il pane va nello zaino.')], reply: 'Nessuno ti ha visto. Quasi nessuno.' },
    { text: 'Proseguire', effects: [], reply: 'La croce resta alle tue spalle.' },
  ],
});

Events.register({
  id: 'scena.impiccato', kind: 'scena', cooldown: 64,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'sera', 'notte'),
  title: 'All\'incrocio',
  text: 'All\'incrocio pende un impiccato, con un cartello al collo: «LADRO». I corvi sono già passati. Ai piedi, stivali buoni che nessuno ha ancora preso.',
  options: [
    { text: 'Tirarlo giù e seppellirlo', effects: [{ type: 'forza', delta: -10 }, { type: 'tempo', minuti: 90 }, { type: 'onore', delta: 1 }],
      reply: 'Nessuno dovrebbe restare appeso ai corvi. Neanche un ladro.' },
    { text: 'Prendere gli stivali e venderli al primo villaggio', effects: [{ type: 'onore', delta: -1 }, { type: 'oro', delta: 2 }],
      reply: 'Il calzolaio non fa domande.' },
    { text: 'Passare oltre in fretta', effects: [{ type: 'volonta', delta: -4 }], reply: 'La corda scricchiola dietro di te.' },
  ],
});

Events.register({
  id: 'scena.fuochi', kind: 'scena', where: { biomes: [5] }, cooldown: 48, inSella: false,
  condition: (ctx) => _esMomento(ctx, 'notte'),
  title: 'Luci nella palude',
  text: 'Sull\'acqua della palude danzano luci azzurre, a filo dell\'erba. Si allontanano quando ti avvicini, poi si fermano, come ad aspettarti.',
  options: [
    { text: 'Seguirle', prereq: (ctx) => !_esSella(ctx), prereqLabel: '(non a cavallo, nella palude)', effects: [{ type: 'tempo', minuti: 60 }, _ecCaso(0.35,
      { testo: 'Ti portano a un tronco cavo. Dentro, il gruzzolo di qualcuno che non è mai tornato a prenderlo.', effects: [{ type: 'oro', delta: 5 }] },
      { testo: 'Spariscono. Sei nel fango fino alle ginocchia, e ci metti un\'ora a uscirne.', effects: [{ type: 'salute', delta: -8 }, { type: 'forza', delta: -10 }] })],
      reply: 'L\'acqua è fredda.' },
    { text: 'Fare il segno della croce e tornare alla strada', effects: [{ type: 'volonta', delta: -4 }], reply: 'Le luci si spengono una alla volta.' },
  ],
});

Events.register({
  id: 'scena.pentito', kind: 'scena', cooldown: 48,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'sera'),
  title: 'Il brigante pentito',
  text: 'Un ragazzo esce dagli alberi con le mani alzate. Ha un coltello alla cintura e la faccia di chi non mangia da giorni. «Ero con quelli del bosco. Non ce la faccio più. Portatemi dove volete, ma non uccidetemi.»',
  options: [
    { text: 'Lasciarlo andare con un consiglio e del pane', prereq: _ecHa('Pane e formaggio'), prereqLabel: '(serve del pane)',
      effects: [_ecTogli('Pane e formaggio'), { type: 'onore', delta: 1 }], reply: '«Va\' a un monastero, e di\' che ti manda un cavaliere.»' },
    { text: 'Consegnarlo alla giustizia del primo borgo', effects: [{ type: 'tempo', minuti: 120 }, { type: 'oro', delta: 3 }],
      reply: 'Il castellano paga la taglia. Il ragazzo non ti guarda mentre lo portano via.' },
    { text: 'Non fidarti: disarmarlo con la forza', effects: [{ type: 'combat', enemy: 'banditi.affamato', onWin: [{ type: 'oro', delta: 1 }], onFlee: [{ type: 'volonta', delta: -4 }] }],
      reply: 'Il ragazzo tira fuori il coltello, più per paura che per altro.' },
  ],
});

Events.register({
  id: 'scena.frana', kind: 'scena', where: { biomes: [4, 10] }, cooldown: 40,
  condition: (ctx) => _esMomento(ctx, 'giorno', 'sera'),
  title: 'La frana',
  text: 'Il sentiero è sparito sotto una frana fresca: sassi, terra, un albero sradicato. Di là si vede dove riprende.',
  options: [
    { text: 'Arrampicarti sopra la frana', prereq: (ctx) => !_esSella(ctx), prereqLabel: '(non a cavallo)', effects: [{ type: 'forza', delta: -12 }, _ecCaso(0.8, { testo: 'Dall\'altra parte, sudato ma intero.' },
      { testo: 'Un sasso rotola: ti prende la caviglia.', effects: [{ type: 'salute', delta: -8 }] })], reply: 'Mani e piedi.' },
    { text: 'Fare il giro largo (2 ore)', effects: [{ type: 'tempo', minuti: 120 }, { type: 'forza', delta: -5 }], reply: 'Più lungo, ma sicuro.' },
    { text: 'Condurre il cavallo a mano per il pendio', prereq: _esSella, prereqLabel: '(serve essere in sella)',
      effects: [{ type: 'tempo', minuti: 60 }, { type: 'forza', delta: -8 }], reply: 'Il cavallo sbuffa a ogni passo, ma passa.' },
  ],
});

Events.register({
  id: 'scena.carbonaio', kind: 'scena', where: { biomes: [2] }, cooldown: 48,
  condition: (ctx) => _esMomento(ctx, 'giorno'),
  title: 'La carbonaia',
  text: 'Fumo azzurro fra gli alberi: una carbonaia, e un uomo nero dalla testa ai piedi che corre intorno al cumulo. «Si è aperta una crepa! Se prende aria brucia tutto: una mano, per carità!»',
  options: [
    { text: 'Spalare terra sulla crepa', effects: [{ type: 'forza', delta: -10 }, { type: 'tempo', minuti: 45 }, _ecCaso(0.7,
      { testo: 'La crepa si chiude. Il carbonaio ti dà quel che ha: due monete e una risata nera.', effects: [{ type: 'oro', delta: 2 }] },
      { testo: 'Il fuoco esce lo stesso. Salvate metà della legna, e tu ti sei bruciato le mani.', effects: [{ type: 'salute', delta: -5 }] })],
      reply: 'Il calore ti brucia la faccia.' },
    { text: 'Avere fretta', effects: [], reply: 'Le sue imprecazioni ti seguono per un pezzo.' },
  ],
});

Events.register({
  id: 'scena.cane', kind: 'scena', cooldown: 64,
  title: 'Il cane',
  text: 'Da un po\' un cane magro ti segue a dieci passi. Quando ti fermi, si ferma. Ha un collare di cuoio con un nome inciso.',
  options: [
    { text: 'Dargli da mangiare', prereq: _ecHa('Pane e formaggio'), prereqLabel: '(serve del pane)',
      effects: [_ecTogli('Pane e formaggio'), { type: 'volonta', delta: 8 }], reply: 'Mangia, scodinzola, e per un pezzo di strada ti tiene compagnia. Poi sparisce.' },
    { text: 'Leggere il nome e cercare il padrone', effects: [{ type: 'tempo', minuti: 60 }, _ecCaso(0.5,
      { testo: 'Al casale vicino una bambina corre incontro al cane, urlando. Il padre ti mette in mano una moneta.', effects: [{ type: 'oro', delta: 1 }, { type: 'onore', delta: 1 }] },
      { testo: 'Nessuno lo conosce. Il cane, alla fine, se ne va da solo.' })],
      reply: '«Fido», dice il collare. Naturalmente.' },
    { text: 'Scacciarlo', effects: [], reply: 'Il cane abbassa la coda e resta indietro.' },
  ],
});
