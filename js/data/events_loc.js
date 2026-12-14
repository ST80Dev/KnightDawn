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
  const f = (ctx) => {
    const r = Math.random() < p ? si : no;
    if (r.testo) ctx.log(typeof r.testo === 'function' ? r.testo(ctx) : r.testo);
    Events.applyEffects(r.effects || []).forEach((m) => ctx.log(m));
  };
  f.rami = [si, no];                      // per Events.oroMassimo (tetto dell'oro trovato vagando)
  return f;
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
  text: 'Un ambulante ti tira per la manica. «Carne secca e mele, signore, a metà prezzo. Devo vuotare la cesta prima di rimettermi in strada.»',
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
    { text: 'Restare ad assisterlo (2 ore)', effects: [{ type: 'tempo', minuti: 120 }, { type: 'volonta', delta: 10 }, { type: 'onore', delta: 1 },
      _ecCaso(0.25, { testo: 'La notte dopo tocca a te tremare: la febbre ti ha preso.', effects: [{ type: 'salute', delta: -10 }] }, { testo: 'Dopo un paio d\'ore la febbre cala.' })],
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
      reply: 'Pietre su pietre, sotto gli occhi di tutti. Alla fine qualcuno ti porta un\'acqua.' },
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
  text: 'Al bivio, una croce di pietra segna il confine fra due terre. Ai piedi, un cesto di uova e pane: un\'offerta fresca, lasciata da poco.',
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

// ─── kind 'scena', terzo giro (07/12/2026, richiesta dell'utente: «il mondo è troppo spoglio»): incontri lungo il
// cammino. Contadini nei campi (il lavoro cambia con la parte della Luce), pastori e greggi, viandanti che chiedono
// qualcosa. ctx.raccontaNotizia(chi) → testo di una notizia vera (main.js), o null: allora una battuta di ripiego.
const _esParte = () => (typeof Calendar !== 'undefined' && Calendar.parte >= 0 && Calendar.parte < 4 ? Calendar.parte : 1);
const _esVoce = (chi, ripiego) => (ctx) => {
  const t = ctx.raccontaNotizia ? ctx.raccontaNotizia(chi) : null;
  ctx.log(t ? `«${t}»` : ripiego);
};
const _esLavoro = [
  { chi: 'Tre contadini spaccano le zolle gelate con la zappa, il fiato che fuma.', aiuto: 'Spaccare zolle con loro' },
  { chi: 'Un contadino e suo figlio arano il campo; il bue si è piantato nel solco e non vuole saperne di andare avanti.', aiuto: 'Tirare il bue con loro' },
  { chi: 'Una fila di mietitori avanza nel grano con le falci; le donne dietro legano i covoni.', aiuto: 'Prendere una falce e mietere un\'ora' },
  { chi: 'Nel campo si raccolgono le ultime fave e si brucia la stoppia; un vecchio carica sacchi su un carretto sfondato.', aiuto: 'Caricare i sacchi sul carretto' },
];

Events.register({
  id: 'scena.campi', kind: 'scena', where: { biomes: [1, 3, 11, 12] }, cooldown: 24,
  condition: (ctx) => _esMomento(ctx, 'giorno'),
  title: 'Gente nei campi',
  text: () => _esLavoro[_esParte()].chi + ' Quando ti vedono si fermano, appoggiati agli attrezzi, e ti guardano passare.',
  options: [
    { text: () => _esLavoro[_esParte()].aiuto, effects: [{ type: 'forza', delta: -10 }, { type: 'tempo', minuti: 60 }, _ecCaso(0.6,
      { testo: 'A lavoro finito ti dividono il pane con te, seduti sul bordo del campo.', effects: [_esDai('Pane e formaggio', 'Una pagnotta e un pezzo di formaggio vanno nello zaino.')] },
      { testo: 'Ti ringraziano con una pacca sulla spalla e una sorsata d\'acqua fresca. Non hanno altro.', effects: [{ type: 'volonta', delta: 6 }] })],
      reply: 'Dopo un po\' le mani si ricordano di essere state di un contadino, una volta.' },
    { text: 'Chiedere che cosa si dice da queste parti', effects: [{ type: 'tempo', minuti: 15 }, _esVoce('un contadino', 'Il più vecchio si gratta la testa. «Qui si parla di pioggia e di grano, cavaliere. Il resto lo sanno al borgo.»')],
      reply: 'Si avvicinano in due, il cappello in mano.' },
    { text: 'Salutare e tirare dritto', effects: [], reply: 'Qualcuno risponde al saluto. Gli altri sono già tornati al lavoro.' },
  ],
});

Events.register({
  id: 'scena.pastore', kind: 'scena', where: { biomes: [1, 3, 4, 11, 12] }, cooldown: 32,
  condition: (ctx) => _esMomento(ctx, 'giorno', 'sera'),
  title: 'Il pastore',
  text: 'Un gregge si sparpaglia sul pendio, i campanacci che suonano tutti insieme. Il pastore, appoggiato al bastone, ti viene incontro col cane alle calcagna. «Cavaliere! Stanotte ho sentito il lupo. Mi manca un agnello, laggiù nel fosso: andrei io, ma non posso lasciare le bestie.»',
  options: [
    { text: 'Scendere nel fosso a cercare l\'agnello', effects: [{ type: 'tempo', minuti: 45 }, _ecCaso(0.6,
      { testo: 'L\'agnello è incastrato fra i rovi, che bela. Lo riporti in braccio: il pastore ti dà una forma di cacio avvolta in una foglia.', effects: [{ type: 'onore', delta: 1 }, _esDai('Pane e formaggio', 'Il cacio va nello zaino.')] },
      { testo: 'Nel fosso c\'è il lupo, chino sull\'agnello. Ringhia, poi davanti alla spada se ne va fra i rovi. Dell\'agnello resta poco; il pastore si fa il segno della croce e ti ringrazia lo stesso.', effects: [{ type: 'forza', delta: -6 }, { type: 'volonta', delta: -3 }] })],
      reply: 'Il pastore ti indica il punto col bastone.' },
    { text: 'Restare un poco a parlare con lui', effects: [{ type: 'tempo', minuti: 20 }, _esVoce('il pastore', '«Quassù non arriva niente, cavaliere: solo il vento e le pecore. E i lupi.»')],
      reply: 'Ti offre un sorso di latte dalla borraccia.' },
    { text: 'Dirgli che non hai tempo', effects: [], reply: 'Annuisce, come chi è abituato a cavarsela da solo.' },
  ],
});

Events.register({
  id: 'scena.gregge', kind: 'scena', cooldown: 40,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'giorno'),
  title: 'Il gregge sulla strada',
  text: 'La strada è un mare di lana: centinaia di pecore scendono verso la pianura, spinte da due ragazzi e da tre cani che abbaiano a tutto. Per passare ci vorrà un bel pezzo.',
  options: [
    { text: 'Aspettare che passino', effects: [{ type: 'tempo', minuti: 30 }, { type: 'volonta', delta: 4 }], reply: 'Ti siedi sul muretto. Uno dei ragazzi ti saluta col bastone.' },
    { text: 'Aiutare i ragazzi a tenerle insieme', effects: [{ type: 'tempo', minuti: 40 }, { type: 'forza', delta: -6 }, _esVoce('un ragazzo del gregge', 'Il più grande ride: «Lo dirò a mio padre, che un cavaliere ci ha fatto da cane!»')],
      reply: 'Fischi, braccia larghe, una pecora testarda da riprendere per la lana.' },
    { text: 'Farti largo in mezzo al gregge', prereq: _esSella, prereqLabel: '(serve essere in sella)', effects: [{ type: 'onore', delta: -1 }],
      reply: 'Le pecore si scansano belando, i ragazzi ti urlano dietro qualcosa che è meglio non capire.' },
  ],
});

Events.register({
  id: 'scena.viandante.strada', kind: 'scena', cooldown: 24,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'giorno', 'sera'),
  title: 'Un viandante',
  text: 'Un uomo con un fagotto in spalla e le scarpe in mano, per non consumarle, ti ferma con un gesto. «Perdonate, cavaliere. Vado a cercare lavoro al borgo: è questa la strada giusta? E che aria tira, da dove venite?»',
  options: [
    { text: 'Indicargli la strada e scambiare due parole', effects: [{ type: 'tempo', minuti: 15 }, _esVoce('il viandante', '«Da dove vengo io? Da nessuna parte, cavaliere. È per questo che cammino.»')],
      reply: 'Ti ringrazia, poi ti racconta anche lui quello che ha sentito per strada.' },
    { text: 'Dargli una moneta per il pane', prereq: (ctx) => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)',
      effects: [{ type: 'oro', delta: -1 }, { type: 'onore', delta: 1 }], reply: '«Che Dio ve ne renda il doppio.» Si rimette le scarpe, quasi per rispetto.' },
    { text: 'Rispondere in fretta e proseguire', effects: [], reply: 'Annuisce e riprende il cammino, scalzo.' },
  ],
});

Events.register({
  id: 'scena.viandante.fame', kind: 'scena', cooldown: 32,
  condition: (ctx) => _esMomento(ctx, 'giorno', 'sera'),
  title: 'La donna col bambino',
  text: 'Seduta su una pietra al margine del sentiero, una donna culla un bambino che piange piano. «Non chiedo per me, cavaliere. Il piccolo non mangia da ieri. Andiamo da mia sorella, oltre la collina.»',
  options: [
    { text: 'Darle il tuo pane', prereq: _ecHa('Pane e formaggio'), prereqLabel: '(serve del pane)',
      effects: [_ecTogli('Pane e formaggio'), { type: 'onore', delta: 1 }, { type: 'volonta', delta: 6 }],
      reply: 'Lo spezza in due e ne dà subito un pezzo al bambino, che smette di piangere.' },
    { text: 'Darle qualche moneta', prereq: (ctx) => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)',
      effects: [{ type: 'oro', delta: -2 }, { type: 'onore', delta: 1 }], reply: 'Le stringe nel pugno senza dire niente. Gli occhi dicono abbastanza.' },
    { text: 'Indicarle il villaggio più vicino', effects: [{ type: 'volonta', delta: -3 }], reply: '«Grazie lo stesso», dice. E non si muove dalla pietra.' },
  ],
});

Events.register({
  id: 'scena.viandante.compagnia', kind: 'scena', cooldown: 48,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'sera'),
  title: 'Compagnia per la sera',
  text: 'Un uomo di mezza età, mantello buono e bastone ferrato, accelera per mettersi al tuo passo. «Si fa buio, e da solo questa strada non mi piace. Vi dispiace se faccio un pezzo con voi? Pago in chiacchiere, e in una moneta all\'osteria.»',
  options: [
    { text: 'Accettare la compagnia', effects: [{ type: 'tempo', minuti: 30 }, _ecCaso(0.75,
      { testo: 'È un merciaio che torna da una fiera. Chiacchiera senza sosta e al bivio ti mette in mano due monete. «Per la scorta.»', effects: [{ type: 'oro', delta: 2 }, { type: 'volonta', delta: 4 }] },
      { testo: 'Al bivio ti saluta in fretta e sparisce fra gli alberi. Solo più tardi ti accorgi che la borsa è più leggera.', effects: [_ecPerdi('Mani svelte')] })],
      reply: 'Cammina al tuo fianco, guardandosi intorno a ogni fruscio.' },
    { text: 'Accettare, ma con la mano sulla borsa', effects: [{ type: 'tempo', minuti: 30 }, _esVoce('il compagno di strada', 'Parla poco e guarda molto. Al bivio ti saluta con un cenno.')],
      reply: 'Se ne accorge, e sorride appena.' },
    { text: 'Dirgli di trovarsi un\'altra scorta', effects: [], reply: '«Come volete.» Rallenta, e lo lasci indietro nella sera.' },
  ],
});

Events.register({
  id: 'scena.ambulante', kind: 'scena', cooldown: 40,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'giorno'),
  title: 'Il merciaio ambulante',
  text: 'Un merciaio con la gerla carica fino al cielo si ferma all\'ombra di un albero. «Aghi, spago, acciarini, bende pulite, cavaliere! Roba da strada, a prezzo di strada. Più o meno.»',
  options: [
    { text: 'Comprare delle bende (3 oro)', prereq: (ctx) => ctx.knight.oro >= 3 && !ctx.knight.zainoPieno(), prereqLabel: '(servono 3 oro e posto nello zaino)',
      effects: [{ type: 'oro', delta: -3 }, _esDai('Bende di lino', 'Le bende vanno nello zaino.')], reply: 'Le avvolge in un panno, con cura da farmacista.' },
    { text: 'Comprare un acciarino (3 oro)', prereq: (ctx) => ctx.knight.oro >= 3 && !ctx.knight.zainoPieno(), prereqLabel: '(servono 3 oro e posto nello zaino)',
      effects: [{ type: 'oro', delta: -3 }, _esDai('Acciarino e pietra focaia', 'L\'acciarino va nello zaino.')], reply: '«Accende anche con la legna bagnata. Quasi sempre.»' },
    { text: 'Chiedergli le notizie che porta in giro', effects: [{ type: 'tempo', minuti: 15 }, _esVoce('il merciaio', '«Notizie? Il sale è caro dappertutto e i ladri anche. Il resto non lo so.»')],
      reply: 'Chi gira coi suoi aghi sente tutto: si siede sulla gerla e comincia.' },
    { text: 'Non comprare niente', effects: [], reply: '«Alla prossima, cavaliere. Io passo sempre di qui. Quasi sempre.»' },
  ],
});

Events.register({
  id: 'scena.carretto', kind: 'scena', cooldown: 40,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'giorno', 'sera'),
  title: 'Il carretto nel fango',
  text: 'Un carretto di rape è affondato fino ai mozzi in una pozza, e la contadina che lo guida tira il mulo per la cavezza, imprecando a mezza voce. Il mulo non ci pensa nemmeno.',
  options: [
    { text: 'Spingere il carretto fuori dal fango', effects: [{ type: 'forza', delta: -12 }, { type: 'tempo', minuti: 30 }, _ecCaso(0.8,
      { testo: 'Con un risucchio la ruota esce. La donna ti riempie le mani di rape e ti benedice due volte.', effects: [{ type: 'onore', delta: 1 }] },
      { testo: 'La ruota esce, e tu finisci nel fango fino alle ginocchia. La donna non riesce a non ridere.', effects: [{ type: 'volonta', delta: -3 }] })],
      reply: 'Spalla contro la sponda. Uno, due, tre.' },
    { text: 'Attaccare il tuo cavallo davanti al mulo', prereq: _esSella, prereqLabel: '(serve essere in sella)',
      effects: [{ type: 'tempo', minuti: 20 }, { type: 'onore', delta: 1 }], reply: 'Il cavallo tira, il mulo si vergogna e tira anche lui: il carretto esce al primo strappo.' },
    { text: 'Passare oltre', effects: [], reply: 'Le imprecazioni ti accompagnano per un tratto.' },
  ],
});

// ─── Porte della rocca (dopo #530): caserma, canile, falconiera, segrete, lavatoio, granaio, magazzino, cisterna ───────
// kind 'porta' come gli altri: where.porte = il tipo dell'edificio (main.js: ruolo della porta = tipo, per PORTE_ROCCA).
// ev.guida: l'usanza da spiegare la prima volta che l'evento esce (main.js, eventoCasualeAllaPorta).
// ctx.guerraDi(id) → { id, contro } o null; ctx.raccontaNotizia(chi) → testo di una notizia vera del luogo, o null.
const PORTE_ROCCA = ['caserma', 'granaio', 'magazzino', 'prigione', 'canile', 'falconiera', 'lavatoio', 'cisterna'];
const _erCasata = (ctx) => (ctx && ctx.fazione && ctx.fazione.casata) || null;
const _erNome = (ctx) => (_erCasata(ctx) ? `della ${_erCasata(ctx).nome}` : 'del signore');
const _erGuerra = (ctx) => { const c = _erCasata(ctx); return c && ctx.guerraDi ? ctx.guerraDi(c.id) : null; };
const _erVoce = (chi, ripiego) => (ctx) => {
  const t = ctx.raccontaNotizia ? ctx.raccontaNotizia(chi) : null;
  ctx.log(t ? `«${t}»` : ripiego);
};

// Canile e falconiera: la caccia del signore.
Events.register({
  id: 'porta.canile.caccia', kind: 'porta', where: { porte: ['canile'] }, cooldown: 40, guida: 'rocca.caccia',
  condition: () => _ecGiorno(),
  title: 'La caccia del signore',
  text: (ctx) => `Il canattiere ${_erNome(ctx)} tiene a fatica sei segugi al guinzaglio. «Il signore esce a caccia fra un'ora e gli manca un uomo a cavallo per chiudere la battuta. Un cavaliere farebbe la sua figura.»`,
  options: [
    { text: 'Unirsi alla battuta', prereq: (ctx) => !!ctx.knight.cavallo, prereqLabel: '(serve un cavallo)',
      effects: [{ type: 'tempo', minuti: 300 }, { type: 'forza', delta: -12 },
        _ecCaso(0.5, { testo: 'Il cinghiale sbuca dalla macchia proprio dalla tua parte, e lo volti verso le lance. Il signore ti fa un cenno col capo.', effects: [_ecRepQui(1)] },
          { testo: 'La battuta gira tutto il giorno a vuoto. Il signore torna di cattivo umore, ma ti ha visto in sella.' })],
      reply: 'I corni suonano, i cani tirano. Si parte.' },
    { text: 'Ringraziare e declinare', effects: [], reply: 'Il canattiere alza le spalle e torna ai suoi cani.' },
  ],
});

Events.register({
  id: 'porta.canile.cucciolo', kind: 'porta', where: { porte: ['canile'] }, cooldown: 48,
  title: 'Il cucciolo testardo',
  text: 'Nel recinto un cucciolo di levriero rifiuta il richiamo e morde la corda. Il canattiere sbuffa. «Ha la testa dura. Se mi date una mano a tenerlo, finché impara, vi pago la giornata.»',
  options: [
    { text: 'Aiutare ad addestrarlo', effects: [{ type: 'tempo', minuti: 240 }, { type: 'forza', delta: -10 }, { type: 'oro', delta: 2 }],
      reply: 'Corde, richiami, pazienza. Alla fine il cucciolo torna al fischio, almeno una volta su due.' },
    { text: 'Grattargli le orecchie e andare', effects: [{ type: 'volonta', delta: 4 }], reply: 'Il cucciolo ti segue fino al cancello.' },
  ],
});

Events.register({
  id: 'porta.canile.perduto', kind: 'porta', where: { porte: ['canile'] }, cooldown: 48,
  title: 'Il segugio che non è tornato',
  text: (ctx) => `Il canattiere ${_erNome(ctx)} ha gli occhi rossi. «Il migliore della muta. Ieri ha preso una pista nel bosco e non è più tornato. Se il signore lo viene a sapere, la colpa è mia.»`,
  options: [
    { text: 'Andare a cercarlo nel bosco', effects: [{ type: 'tempo', minuti: 240 }, { type: 'forza', delta: -10 },
      _ecCaso(0.6, { testo: 'Lo trovi con una zampa presa in un laccio da bracconiere. Lo liberi e lo riporti in braccio.', effects: [{ type: 'oro', delta: 3 }, { type: 'onore', delta: 1 }] },
        { testo: 'Solo orme e un po\' di pelo su un rovo. Al tramonto torni a mani vuote, graffiato.', effects: [{ type: 'salute', delta: -4 }] })],
      reply: 'Ti fai indicare la pista e ti metti in cammino.' },
    { text: 'Dirgli che i cani tornano da soli', effects: [], reply: '«Questo no», mormora.' },
  ],
});

Events.register({
  id: 'porta.falconiera.falco', kind: 'porta', where: { porte: ['falconiera'] }, cooldown: 48, guida: 'rocca.caccia',
  condition: () => _ecGiorno(),
  title: 'Il falco volato via',
  text: 'Il falconiere guarda il cielo con una mano sugli occhi e il logoro nell\'altra. «La femmina pellegrina del signore. Ha rotto il geto e se n\'è andata verso la collina. Se la perdo, perdo il posto.»',
  options: [
    { text: 'Seguirla verso la collina', effects: [{ type: 'tempo', minuti: 180 }, { type: 'forza', delta: -8 },
      _ecCaso(0.5, { testo: 'La trovi posata su un albero secco, col geto impigliato. Il falconiere la richiama col logoro e lei scende.', effects: [{ type: 'oro', delta: 3 }, _ecRepQui(1)] },
        { testo: 'La vedi girare alta, poi sparire oltre la cresta. Il falconiere non dice più niente.' })],
      reply: 'Ti metti a correre col naso all\'insù.' },
    { text: 'Augurargli buona fortuna', effects: [], reply: 'Il falconiere non ti sente nemmeno.' },
  ],
});

Events.register({
  id: 'porta.falconiera.guanto', kind: 'porta', where: { porte: ['falconiera'] }, cooldown: 40,
  title: 'Il guanto del falconiere',
  text: 'Nella penombra i falchi incappucciati stanno immobili sui posatoi. Il falconiere ti porge un guanto di cuoio spesso. «Volete sentire quanto pesa un astore? Tenete il braccio fermo e non guardatelo negli occhi.»',
  options: [
    { text: 'Infilare il guanto', effects: [_ecCaso(0.75, { testo: 'L\'astore si stringe sul guanto e resta lì, leggero e terribile. Per un momento capisci perché i signori ci spendono una fortuna.', effects: [{ type: 'volonta', delta: 8 }] },
      { testo: 'L\'astore sbatte le ali e ti pianta un artiglio sopra il guanto. Il falconiere ride, e ti fascia.', effects: [{ type: 'salute', delta: -3 }] })],
      reply: 'Tendi il braccio.' },
    { text: 'Guardare da lontano', effects: [{ type: 'volonta', delta: 3 }], reply: 'Il falconiere annuisce: anche questa è prudenza.' },
  ],
});

// Caserma: la guarnigione.
Events.register({
  id: 'porta.caserma.reclute', kind: 'porta', where: { porte: ['caserma'] }, cooldown: 40,
  condition: () => _ecGiorno(),
  title: 'Le reclute',
  text: (ctx) => `Nel cortile della caserma un sergente ${_erNome(ctx)} urla contro una fila di ragazzi con le lance storte. Ti vede e si ferma. «Un cavaliere. Mi fate vedere a questi come si tiene uno scudo? Il castellano paga la giornata.»`,
  options: [
    { text: 'Addestrare le reclute (6 ore)', effects: [{ type: 'tempo', minuti: 360 }, { type: 'forza', delta: -14 }, { type: 'oro', delta: 4 }, _ecRepQui(1)],
      reply: 'Alla fine le lance sono un po\' meno storte. Il sergente ti batte una mano sulla spalla.' },
    { text: 'Un\'ora soltanto', effects: [{ type: 'tempo', minuti: 60 }, { type: 'forza', delta: -5 }, { type: 'oro', delta: 1 }],
      reply: 'Quanto basta perché due o tre capiscano dove si mettono i piedi.' },
    { text: 'Non oggi', effects: [], reply: 'Il sergente torna a urlare.' },
  ],
});

Events.register({
  id: 'porta.caserma.sfida', kind: 'porta', where: { porte: ['caserma'] }, cooldown: 32,
  title: 'Una sfida fra le brande',
  text: 'Un soldato grosso come un armadio si alza da una branda. «Dicono che i cavalieri non sanno cosa sia un colpo vero. Spade di legno, al primo che va a terra. Tre monete a chi vince.» I compagni battono i pugni sul tavolo.',
  options: [
    { text: 'Accettare (posta 3 oro)', prereq: (ctx) => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
      effects: [{ type: 'forza', delta: -8 }, _ecCaso(0.55, { testo: 'Lo mandi a terra al terzo assalto. Ti paga ridendo, e ti offre da bere.', effects: [{ type: 'oro', delta: 3 }, { type: 'volonta', delta: 6 }] },
        { testo: 'Ti coglie sul fianco e vai giù come un sacco. I soldati applaudono lui.', effects: [{ type: 'oro', delta: -3 }, { type: 'salute', delta: -3 }] })],
      reply: 'Prendi la spada di legno che ti lanciano.' },
    { text: 'Rifiutare con un sorriso', effects: [{ type: 'volonta', delta: -2 }], reply: '«Lo sapevo», dice qualcuno. Le risate ti seguono fino alla porta.' },
  ],
});

Events.register({
  id: 'porta.caserma.fronte', kind: 'porta', where: { porte: ['caserma'] }, cooldown: 24,
  condition: (ctx) => !!_erGuerra(ctx),
  title: 'Dal fronte',
  text: (ctx) => {
    const g = _erGuerra(ctx), nemico = g && ctx.nomeCasata ? ctx.nomeCasata(g.contro) : 'il nemico';
    return `Alla caserma sono appena rientrati uomini infangati, uno col braccio al collo. La ${_erCasata(ctx).nome} è in guerra con la ${nemico}, e loro vengono da laggiù.`;
  },
  options: [
    { text: 'Sedersi ad ascoltarli', effects: [{ type: 'tempo', minuti: 60 }, _erVoce('i soldati della guarnigione', 'Parlano di marce, di fango e di paghe in ritardo. Niente che tu non sappia già.')],
      reply: 'Parlano a voce bassa, poi sempre più forte.' },
    { text: 'Offrire da bere (2 oro)', prereq: (ctx) => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)',
      effects: [{ type: 'oro', delta: -2 }, { type: 'tempo', minuti: 90 }, _erVoce('i soldati della guarnigione', 'Col vino vengono fuori i nomi dei morti, non quelli dei luoghi.'), { type: 'volonta', delta: 5 }],
      reply: 'Il vino scioglie le lingue e le facce.' },
    { text: 'Lasciarli riposare', effects: [], reply: 'Nessuno ti trattiene.' },
  ],
});

// Segrete: prigionieri e riscatti.
Events.register({
  id: 'porta.prigione.grata', kind: 'porta', where: { porte: ['prigione'] }, cooldown: 40,
  title: 'La voce dalla grata',
  text: 'Dalla finestrella a filo del selciato due mani si aggrappano alla grata. «Cavaliere! Mia moglie sta al villaggio qui sotto e non sa dove sono. Ditele solo che sono vivo. Solo questo.»',
  options: [
    { text: 'Promettere di avvisarla', effects: [{ type: 'tempo', minuti: 90 }, _ecCaso(0.75, { testo: 'La donna ti ascolta in silenzio, poi ti stringe le mani. Nessuno ti ha visto parlare alla grata.', effects: [{ type: 'onore', delta: 1 }] },
      { testo: 'Una guardia ti ha visto chinato sulla grata. La voce arriva al castellano prima che tu arrivi al villaggio.', effects: [{ type: 'onore', delta: 1 }, _ecRepQui(-1)] })],
      reply: 'Gli chiedi il nome. Te lo dice due volte.' },
    { text: 'Chiamare la guardia', effects: [{ type: 'onore', delta: -1 }, { type: 'oro', delta: 1 }], reply: 'La guardia ti mette in mano una moneta. Dalla grata non viene più niente.' },
    { text: 'Fingere di non sentire', effects: [{ type: 'volonta', delta: -3 }], reply: 'Le mani restano lì finché non giri l\'angolo.' },
  ],
});

Events.register({
  id: 'porta.prigione.riscatto', kind: 'porta', where: { porte: ['prigione'] }, cooldown: 64, guida: 'rocca.riscatto',
  title: 'Il riscatto che non arriva',
  text: (ctx) => `Il carceriere ${_erNome(ctx)} gioca coi dadi sul tavolo. «Laggiù c'è un cavaliere preso in battaglia. La sua famiglia non manda il riscatto: o sono poveri, o non lo vogliono indietro. Fra un mese lo mandano alla cava, e dalla cava non torna nessuno.»`,
  options: [
    { text: 'Pagare una parte del riscatto (8 oro)', prereq: (ctx) => ctx.knight.oro >= 8, prereqLabel: '(servono 8 oro)',
      effects: [{ type: 'oro', delta: -8 }, { type: 'onore', delta: 1 }],
      reply: 'Il carceriere conta le monete due volte. «Con questo e la parola di un cavaliere, il castellano lo lascia andare.» Il prigioniero ti guarda come si guarda un santo.' },
    { text: 'Intercedere col castellano', effects: [{ type: 'tempo', minuti: 120 },
      _ecCaso(0.4, { testo: 'Il castellano ti ascolta e cede: il prigioniero partirà sulla parola, e la parola è la tua.', effects: [{ type: 'onore', delta: 1 }] },
        { testo: 'Il castellano ti ascolta e non cede. «Le regole del riscatto valgono per tutti. Anche per voi, se un giorno vi prendono.»' })],
      reply: 'Ti fai annunciare.' },
    { text: 'Non è affar tuo', effects: [], reply: 'Il carceriere tira i dadi.' },
  ],
});

Events.register({
  id: 'porta.prigione.pane', kind: 'porta', where: { porte: ['prigione'] }, cooldown: 32,
  title: 'La razione',
  text: 'Il carceriere ti mostra il paiolo: acqua e qualche fava. «Il castellano dice che chi sta in catene mangia quando ha pagato i debiti. Qualcuno di questi i debiti non li paga più.»',
  options: [
    { text: 'Lasciare del pane per i prigionieri', prereq: _ecHa('Pane e formaggio'), prereqLabel: '(serve Pane e formaggio)',
      effects: [_ecTogli('Pane e formaggio'), { type: 'onore', delta: 1 }], reply: 'Il carceriere lo spezza in parti uguali. Almeno questo.' },
    { text: 'Pagare un pasto caldo (2 oro)', prereq: (ctx) => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)',
      effects: [{ type: 'oro', delta: -2 }, { type: 'onore', delta: 1 }], reply: 'Dalla cucina arriva una pentola fumante. Laggiù qualcuno ride.' },
    { text: 'Andarsene', effects: [], reply: 'L\'odore delle segrete ti resta addosso fino al cortile.' },
  ],
});

// Lavatoio: voci e pettegolezzi (una notizia vera del luogo, se ce n'è).
Events.register({
  id: 'porta.lavatoio.voci', kind: 'porta', where: { porte: ['lavatoio'] }, cooldown: 16,
  condition: () => _ecGiorno(),
  title: 'Le lavandaie',
  text: 'Sotto la tettoia del lavatoio le donne sbattono i panni sulla pietra e parlano tutte insieme. Quando ti avvicini abbassano la voce, ma non troppo.',
  options: [
    { text: 'Fermarsi ad ascoltare', effects: [{ type: 'tempo', minuti: 30 }, _erVoce('le lavandaie del lavatoio', 'Si parla della figlia del fornaio e di un mulo che ha morso il prete. Niente che serva a un cavaliere.')],
      reply: 'Ti appoggi al pilastro e fai finta di guardare il cielo.' },
    { text: 'Aiutare a strizzare un lenzuolo', effects: [{ type: 'tempo', minuti: 30 }, { type: 'forza', delta: -4 },
      _erVoce('le lavandaie del lavatoio', 'Ridono di te, ma con simpatia. Ti raccontano tutto quello che sanno: cioè chi si sposa e chi no.')],
      reply: 'Due donne ti mettono in mano un capo del lenzuolo. «Girate di là, cavaliere!»' },
    { text: 'Passare oltre', effects: [], reply: 'Alle tue spalle riprende il chiacchiericcio.' },
  ],
});

Events.register({
  id: 'porta.lavatoio.di.te', kind: 'porta', where: { porte: ['lavatoio'] }, cooldown: 40,
  title: 'Si parla di te',
  text: 'Una lavandaia ti indica con il mento alla vicina. Le senti benissimo: parlano di un cavaliere forestiero, delle sue scarpe infangate e di quanto paga all\'osteria. Parlano di te.',
  options: [
    { text: 'Salutarle con un inchino', effects: [{ type: 'volonta', delta: 5 }], reply: 'Ridono, si danno di gomito, e una ti restituisce l\'inchino col bastone del bucato.' },
    { text: 'Far finta di niente', effects: [{ type: 'volonta', delta: -3 }], reply: 'Le risate ti seguono per tutto il vicolo.' },
  ],
});

// Granaio, magazzino, cisterna: ambiente e lavori minori.
Events.register({
  id: 'porta.granaio.carro', kind: 'porta', where: { porte: ['granaio'] }, cooldown: 24,
  condition: () => _ecGiorno(),
  title: 'Il carro della decima',
  text: 'Davanti al granaio un carro carico di sacchi aspetta da ore. Lo scrivano tiene il conto su una tavoletta, i garzoni sono spariti. «Due monete a chi mi aiuta a scaricarlo prima che piova.»',
  options: [
    { text: 'Scaricare i sacchi', effects: [{ type: 'tempo', minuti: 120 }, { type: 'forza', delta: -10 }, { type: 'oro', delta: 2 }],
      reply: 'Sacco dopo sacco, finché il carro è vuoto. Lo scrivano segna una croce accanto al tuo nome.' },
    { text: 'Non è lavoro da cavaliere', effects: [], reply: 'Lo scrivano guarda il cielo grigio e sospira.' },
  ],
});

Events.register({
  id: 'porta.granaio.gatti', kind: 'porta', where: { porte: ['granaio'] }, cooldown: 40,
  title: 'I gatti del granaio',
  text: 'Nella penombra del granaio, fra i sacchi, tre gatti magri ti guardano senza paura. Il custode li indica con orgoglio: «Valgono più delle guardie. Da quando ci sono loro, i topi mangiano altrove.»',
  options: [
    { text: 'Riposare un poco all\'ombra dei sacchi', effects: [{ type: 'tempo', minuti: 30 }, { type: 'forza', delta: 4 }], reply: 'Odore di grano e di polvere. Un gatto ti si addormenta sui piedi.' },
    { text: 'Uscire', effects: [], reply: 'Il custode chiude la porta dietro di te.' },
  ],
});

Events.register({
  id: 'porta.magazzino.conti', kind: 'porta', where: { porte: ['magazzino'] }, cooldown: 32,
  title: 'I conti del dispensiere',
  text: 'Il dispensiere conta le botti per la terza volta e ogni volta gliene esce una diversa. «Sapete far di conto, cavaliere? Il castellano vuole il registro entro domani, e io ho gli occhi stanchi.»',
  options: [
    { text: 'Contare con lui', effects: [{ type: 'tempo', minuti: 90 }, { type: 'volonta', delta: -4 }, { type: 'oro', delta: 2 }],
      reply: 'Botti, sacchi, forme di formaggio, corde. Alla fine il conto torna, e il dispensiere ti dà due monete e una mela.' },
    { text: 'Augurargli buona fortuna', effects: [], reply: 'Il dispensiere ricomincia da capo.' },
  ],
});

Events.register({
  id: 'porta.cisterna.acqua', kind: 'porta', where: { porte: ['cisterna'] }, cooldown: 16,
  title: 'La cisterna',
  text: 'Una vasca murata, la vera di pietra consumata dalle corde. La serva che attinge ti porge il secchio senza che tu lo chieda. L\'acqua è fredda e sa di pietra.',
  options: [
    { text: 'Bere e bagnarsi il viso', effects: [{ type: 'forza', delta: 5 }, { type: 'volonta', delta: 2 }], reply: 'Per un momento il mondo è solo acqua fredda.' },
    { text: 'Ringraziare e proseguire', effects: [], reply: 'La serva riprende a tirare su la corda.' },
  ],
});

// ─── Banchi del mercato: le richieste dei mercanti (js/data/mercato.js; main.js parlaAlMercato) ──────────────────────
// kind 'porta' con porte ['banco'] (tutti i banchi) o ['banco.<merce>'] (frutta, pane, sacchi, stoffe, vasi): escono
// parlando al mercante di un banco, al più una volta al giorno per banco (MERCATO.richiesta), solo dopo la Veglia.
Events.register({
  id: 'porta.banco.ladruncolo', kind: 'porta', where: { porte: ['banco'] }, cooldown: 24,
  title: 'Al ladro!',
  text: 'Mentre il mercante ti parla, un ragazzino magro allunga la mano sul banco, afferra qualcosa e scatta fra la folla. «Al ladro! Fermatelo, cavaliere!»',
  options: [
    { text: 'Corrergli dietro', effects: [{ type: 'forza', delta: -8 },
      _ecCaso(0.55, { testo: 'Lo acciuffi per il colletto in fondo al vicolo. Il mercante riprende la sua roba e ti mette in mano due monete.', effects: [{ type: 'oro', delta: 2 }] },
        { testo: 'Sparisce fra due carri. Torni a mani vuote, col fiato corto.' })],
      reply: 'Ti butti fra la gente.' },
    { text: 'Lasciarlo andare: ha fame', effects: [{ type: 'volonta', delta: 3 }], reply: 'Il mercante ti guarda male. «La fame ce l\'ho anch\'io.»' },
  ],
});

Events.register({
  id: 'porta.banco.consegna', kind: 'porta', where: { porte: ['banco'] }, cooldown: 32,
  title: 'Una consegna',
  text: '«Siete diretto fuori dal borgo? La locanda del villaggio qui vicino aspetta la sua merce da due giorni, e io non posso lasciare il banco. Vi pago la strada.»',
  options: [
    { text: 'Portare la merce (un\'ora di cammino)', effects: [{ type: 'tempo', minuti: 60 }, { type: 'forza', delta: -6 }, { type: 'oro', delta: 2 }],
      reply: 'Il locandiere conta i pezzi, borbotta, e ti offre un bicchiere. Il mercante ti aveva già pagato.' },
    { text: 'Non è la vostra strada', effects: [], reply: '«Pazienza. Aspetterà ancora.»' },
  ],
});

Events.register({
  id: 'porta.banco.bilancia', kind: 'porta', where: { porte: ['banco'] }, cooldown: 48,
  title: 'La bilancia del vicino',
  text: 'Il mercante abbassa la voce. «Il mio vicino di banco ha la bilancia truccata: pesa una libbra e ne dà tre quarti. A me nessuno crede. A un cavaliere sì.»',
  options: [
    { text: 'Pesare davanti a tutti la merce del vicino', effects: [_ecCaso(0.7, { testo: 'La bilancia mente, e lo vedono tutti. Il vicino paga la multa alla guardia e ti maledice a mezza voce.', effects: [{ type: 'onore', delta: 1 }] },
      { testo: 'La bilancia è giusta. Il vicino ride, la gente ride. Il mercante si fa piccolo dietro il banco.', effects: [{ type: 'volonta', delta: -4 }] })],
      reply: 'Prendi una libbra di fave dal banco del vicino e chiedi la bilancia della guardia.' },
    { text: 'Non immischiarsi', effects: [], reply: '«Lo sapevo», mormora il mercante.' },
  ],
});

Events.register({
  id: 'porta.banco.debitore', kind: 'porta', where: { porte: ['banco'] }, cooldown: 40,
  title: 'Il cliente che non paga',
  text: 'Un uomo grosso ha preso la merce e se ne va senza pagare, ridendo. Il mercante allarga le braccia. «Tutte le settimane così. Nessuno gli dice niente.»',
  options: [
    { text: 'Fermarlo e farlo pagare', effects: [_ecCaso(0.6, { testo: 'Gli sbarri la strada. Ti guarda, guarda la spada, e lascia due monete sul banco.', effects: [{ type: 'onore', delta: 1 }, { type: 'oro', delta: 1 }] },
      { testo: 'Ti spinge di lato e vuole la rissa.', effects: [{ type: 'combat', enemy: 'banditi.ladro', onWin: [{ type: 'oro', delta: 2 }], onFlee: [{ type: 'volonta', delta: -4 }] }] })],
      reply: 'Gli vai dietro.' },
    { text: 'Pagare voi il conto (2 oro)', prereq: (ctx) => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)',
      effects: [{ type: 'oro', delta: -2 }, { type: 'volonta', delta: 3 }], reply: 'Il mercante non sa se ringraziarvi o vergognarsi.' },
    { text: 'Fare finta di niente', effects: [], reply: 'L\'uomo grosso sparisce dietro l\'angolo.' },
  ],
});

Events.register({
  id: 'porta.banco.stoffa', kind: 'porta', where: { porte: ['banco.stoffe'] }, cooldown: 48,
  title: 'La pezza macchiata',
  text: 'Il mercante di stoffe ti mostra una pezza di lana con una macchia scura nel mezzo. «Il tintore me l\'ha rovinata, e non me la ripaga. Se la portate al guaritore, ne fa bende. Vi pago la fatica in bende.»',
  options: [
    { text: 'Portarla al guaritore', effects: [{ type: 'tempo', minuti: 40 }, _ecDai('Bende di lino', 'Il guaritore la taglia in strisce e te ne lascia un rotolo.')],
      reply: 'Ti metti la pezza sotto il braccio.' },
    { text: 'Non avete tempo', effects: [], reply: 'Il mercante ripiega la pezza con un sospiro.' },
  ],
});

// ═══ Vagare (cardine, 14/12/2026: «essere incentivati a vagare, trovare imprevisti positivi e negativi») ═══════════════
// Due famiglie. (1) Imprevisti di Scena accanto ai piccoli luoghi lungo le strade: where.vicino = tipi di sito entro
// 150 m (ctx.scena.vicino, main.js sitoMinoreVicino). (2) Lo stato del giorno dei piccoli luoghi (kind 'sosta',
// where.siti): alla porta di un casale, fienile, cappella, fonte, capanna o osteria, un giorno su tre circa c'è qualcuno
// o qualcosa (main.js, situazioneDelGiorno); si vede una volta al giorno per sito. L'oro che si trova vagando ha un tetto
// al giorno (Events.TETTO_VAGARE): ogni evento qui ne dà al più 2, così vale anche nella Veglia. [DA TARARE]
const _vgCompra = (nome) => (ctx) => { const r = ctx.knight.compra(nome); ctx.log(r.testo); };
const _vgPrezzo = (ctx, nome) => ctx.knight.prezzo(Items.catalog[nome].prezzo, Items.catalog[nome].slot);
const _vgPuoComprare = (nome) => (ctx) => !ctx.knight.zainoPieno() && ctx.knight.oro >= _vgPrezzo(ctx, nome);
const _vgNonPuo = (nome) => (ctx) => (ctx.knight.zainoPieno() ? '(zaino pieno)' : '(servono ' + _vgPrezzo(ctx, nome) + ' oro)');
const _vgHa = (nome) => (ctx) => ctx.knight.zaino.includes(nome);

// ─── (1) Imprevisti accanto ai piccoli luoghi, e qualcuno in più per la campagna ─────────────────────────────────────
Events.register({
  id: 'scena.carroRovesciato', kind: 'scena', cooldown: 40,
  condition: (ctx) => _esStrada(ctx) && _esMomento(ctx, 'giorno', 'sera'),
  title: 'Il carro nel fosso',
  text: 'Un carro di fieno è finito con una ruota nel fosso. Il contadino tira il mulo per la cavezza, il mulo punta gli zoccoli, il fieno scivola.',
  options: [
    { text: 'Dare una spalla alla ruota', effects: [{ type: 'forza', delta: -10 }, { type: 'tempo', minuti: 40 }, _ecCaso(0.5,
      { testo: 'La ruota esce dal fosso con uno schiocco. Il contadino ti mette in mano una moneta, l\'unica che ha.', effects: [{ type: 'oro', delta: 1 }] },
      { testo: 'Il carro torna in strada. Il contadino non ha niente da darti, ma ti stringe la mano due volte.', effects: [{ type: 'volonta', delta: 4 }] })],
      reply: 'Fango fino alle ginocchia.' },
    { text: 'Tirare dritto', effects: [], reply: 'Alle tue spalle il mulo raglia, offeso.' },
  ],
});

Events.register({
  id: 'scena.borsaFonte', kind: 'scena', where: { vicino: ['fonte'] }, cooldown: 64,
  condition: (ctx) => _esMomento(ctx, 'giorno', 'sera'),
  title: 'La borsa sulla vasca',
  text: 'Sul bordo della vasca della fonte qualcuno ha dimenticato una borsa di cuoio. Dentro tintinna qualcosa. Sulla strada, lontano, un uomo cammina in fretta.',
  options: [
    { text: 'Corrergli dietro e restituirla', effects: [{ type: 'forza', delta: -5 }, { type: 'tempo', minuti: 20 }, { type: 'onore', delta: 1 }, _ecCaso(0.5,
      { testo: 'Era un fattore. Ti guarda come se avessi fatto un miracolo, e ti lascia una moneta.', effects: [{ type: 'oro', delta: 1 }] },
      { testo: 'Era un frate cercatore: la borsa è delle elemosine. Ti benedice, e basta.', effects: [{ type: 'volonta', delta: 4 }] })],
      reply: 'Lo raggiungi col fiato corto.' },
    { text: 'Tenerla', effects: [{ type: 'onore', delta: -1 }, { type: 'oro', delta: 2 }], reply: 'Due monete e un pettine d\'osso. Il pettine lo butti.' },
    { text: 'Lasciarla dov\'è', effects: [], reply: 'Tornerà a cercarla. Forse.' },
  ],
});

Events.register({
  id: 'scena.mendicanteCappella', kind: 'scena', where: { vicino: ['cappella'] }, cooldown: 48,
  title: 'Sui gradini della cappella',
  text: 'Sui gradini della cappella di strada siede un vecchio con una ciotola di legno. Non chiede niente: aspetta.',
  options: [
    { text: 'Lasciargli una moneta', prereq: (ctx) => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)',
      effects: [{ type: 'oro', delta: -1 }, { type: 'volonta', delta: 6 }], reply: '«Che la strada ti sia corta.»' },
    { text: 'Dividere con lui il pane', prereq: _vgHa('Pane e formaggio'), prereqLabel: '(non hai pane)',
      effects: [_ecTogli('Pane e formaggio'), { type: 'onore', delta: 1 }, { type: 'volonta', delta: 4 }], reply: 'Mangia piano, e ti racconta di quando anche lui aveva un cavallo.' },
    { text: 'Passare', effects: [], reply: 'Il vecchio non alza gli occhi.' },
  ],
});

Events.register({
  id: 'scena.lupiCapanna', kind: 'scena', where: { vicino: ['capanna'] }, cooldown: 64,
  condition: (ctx) => _esMomento(ctx, 'sera', 'notte'),
  title: 'Grida alla capanna',
  text: 'Dalla capanna del pastore, latrati e grida. Un\'ombra bassa scivola fra le pecore; il pastore agita un bastone e chiama aiuto.',
  options: [
    { text: 'Correre in aiuto', effects: [{ type: 'combat', enemy: 'bestie.lupo', onWin: [{ type: 'oro', delta: 1 }, { type: 'onore', delta: 1 }], onFlee: [{ type: 'volonta', delta: -4 }] }],
      reply: 'Il pastore ti ringrazia con quel che ha.' },
    { text: 'Gridare anche tu, da lontano', effects: [{ type: 'tempo', minuti: 10 }, _ecCaso(0.5,
      { testo: 'Il lupo si spaventa e sparisce nel buio.', effects: [{ type: 'volonta', delta: 3 }] },
      { testo: 'Il lupo se ne va con un agnello in bocca.', effects: [{ type: 'volonta', delta: -3 }] })], reply: 'Le grida si perdono nel vento.' },
  ],
});

Events.register({
  id: 'scena.fumoCasale', kind: 'scena', where: { vicino: ['casale', 'fienile'] }, cooldown: 72,
  condition: (ctx) => _esMomento(ctx, 'giorno', 'sera'),
  title: 'Fumo dal fienile',
  text: 'Dal tetto di paglia esce un filo di fumo che diventa una colonna. Una donna corre al pozzo con due secchi, un bambino strilla.',
  options: [
    { text: 'Fare catena coi secchi', effects: [{ type: 'forza', delta: -12 }, { type: 'tempo', minuti: 60 }, { type: 'onore', delta: 1 }, _ecCaso(0.6,
      { testo: 'Il fuoco muore prima del tetto. Ti fanno sedere e ti danno pane e formaggio per la strada.', effects: [_esDai('Pane e formaggio', 'Il pane va nello zaino.')] },
      { testo: 'Il fienile brucia lo stesso, ma la casa è salva. Ti tossisci il fumo per un\'ora.', effects: [{ type: 'salute', delta: -3 }] })],
      reply: 'Acqua, fumo, grida.' },
    { text: 'Non è affar tuo', effects: [{ type: 'volonta', delta: -4 }], reply: 'Il fumo ti segue a lungo, alle spalle.' },
  ],
});

Events.register({
  id: 'scena.bambinoSmarrito', kind: 'scena', where: { vicino: ['casale', 'capanna', 'fonte'] }, cooldown: 64,
  condition: (ctx) => _esMomento(ctx, 'giorno', 'sera'),
  title: 'Il bambino nel campo',
  text: 'In mezzo al campo, un bambino piange seduto per terra. Si è perso inseguendo un cane; indica una direzione, poi un\'altra.',
  options: [
    { text: 'Riportarlo a casa', effects: [{ type: 'tempo', minuti: 40 }, { type: 'onore', delta: 1 }, _ecCaso(0.5,
      { testo: 'La madre lo stringe da togliergli il fiato. A te tocca una scodella di zuppa e un pezzo di pane.', effects: [{ type: 'forza', delta: 6 }] },
      { testo: 'Il padre lo prende per un orecchio e ti ringrazia con un cenno.', effects: [{ type: 'volonta', delta: 3 }] })],
      reply: 'Il bambino ti dà la mano senza chiedere.' },
    { text: 'Indicargli la strada e proseguire', effects: [], reply: 'Corre via. Speri che sia la direzione giusta.' },
  ],
});

Events.register({
  id: 'scena.funghi', kind: 'scena', where: { biomes: [2, 3] }, cooldown: 48, inSella: false,
  condition: (ctx) => !_esStrada(ctx) && _esMomento(ctx, 'giorno'),
  title: 'I funghi',
  text: 'Ai piedi di un castagno, un cerchio di funghi carnosi, ancora umidi di rugiada. Alcuni hanno il cappello rosso, altri bruno.',
  options: [
    { text: 'Raccogliere i bruni', effects: [{ type: 'tempo', minuti: 30 }, _ecCaso(0.7,
      { testo: 'Arrostiti su un sasso caldo, sanno di bosco.', effects: [{ type: 'forza', delta: 8 }] },
      { testo: 'Qualcuno non era bruno abbastanza. Passi un\'ora piegato in due dietro un cespuglio.', effects: [{ type: 'salute', delta: -6 }, { type: 'tempo', minuti: 60 }] })],
      reply: 'Ne riempi il cappello.' },
    { text: 'Lasciarli stare', effects: [], reply: 'Meglio un pasto in meno che un viaggio in meno.' },
  ],
});

Events.register({
  id: 'scena.vipera', kind: 'scena', where: { biomes: [1, 3, 10] }, cooldown: 48, inSella: false,
  condition: (ctx) => _esMomento(ctx, 'giorno'),
  title: 'Sul sasso caldo',
  text: 'Sul sasso dove stai per poggiare il piede, una vipera si scalda al sole. Alza la testa.',
  options: [
    { text: 'Scacciarla col bastone', effects: [_ecCaso(0.75,
      { testo: 'Scivola via fra l\'erba, offesa.', effects: [] },
      { testo: 'È più svelta del bastone: il morso brucia come fuoco.', effects: [{ type: 'salute', delta: -8 }] })], reply: 'Il cuore batte forte.' },
    { text: 'Girarle largo', effects: [{ type: 'tempo', minuti: 10 }], reply: 'Un giro lungo fra i rovi, ma intero.' },
  ],
});

Events.register({
  id: 'scena.asseRotta', kind: 'scena', cooldown: 48,
  condition: (ctx) => _esStrada(ctx) && !_esMomento(ctx, 'notte'),
  title: 'Il ponticello',
  text: 'Sul fosso, il ponticello di assi ha un buco nel mezzo: un\'asse è marcita e caduta in acqua. Chi passa col carro ci lascia una ruota.',
  options: [
    { text: 'Rimediare con un tronco del bosco', effects: [{ type: 'forza', delta: -8 }, { type: 'tempo', minuti: 40 }, { type: 'volonta', delta: 5 }],
      reply: 'Non è un lavoro da maestro, ma regge. Il prossimo carro passerà.' },
    { text: 'Saltare il buco', prereq: (ctx) => !_esSella(ctx), prereqLabel: '(non in sella)', effects: [_ecCaso(0.8,
      { testo: 'Atterri dall\'altra parte con un mezzo inchino a nessuno.', effects: [] },
      { testo: 'L\'asse dall\'altra parte cede: un piede nel fosso, una caviglia storta.', effects: [{ type: 'salute', delta: -4 }] })], reply: 'Un passo, un salto.' },
    { text: 'Cercare un guado più in là', effects: [{ type: 'tempo', minuti: 30 }], reply: 'Mezz\'ora di sponda, ma i piedi asciutti.' },
  ],
});

Events.register({
  id: 'scena.ubriaco', kind: 'scena', where: { vicino: ['osteria'] }, cooldown: 48,
  condition: (ctx) => _esMomento(ctx, 'sera', 'notte'),
  title: 'Fuori dall\'osteria',
  text: 'Un omone esce barcollando dall\'osteria, ti vede e decide che sei tu il motivo di tutti i suoi guai. «Tu! Sì, tu, col ferro addosso!»',
  options: [
    { text: 'Calmarlo con le buone', effects: [{ type: 'tempo', minuti: 20 }, _ecCaso(0.6,
      { testo: 'Finisce a piangere sulla tua spalla per una donna di un altro villaggio.', effects: [{ type: 'volonta', delta: -2 }] },
      { testo: 'Ti molla un pugno prima di crollare a dormire nel fango.', effects: [{ type: 'salute', delta: -4 }] })], reply: 'Puzza di vino fino alle stelle.' },
    { text: 'Fargli passare la voglia', effects: [{ type: 'combat', enemy: 'banditi.affamato', onWin: [{ type: 'volonta', delta: 3 }], onFlee: [{ type: 'volonta', delta: -3 }] }],
      reply: 'L\'oste guarda dalla porta, e non interviene.' },
    { text: 'Andartene', effects: [], reply: 'Le sue grida ti seguono fino alla curva.' },
  ],
});

// ─── (2) Lo stato del giorno dei piccoli luoghi (kind 'sosta', where.siti: tipi di sito) ─────────────────────────────
Events.register({
  id: 'sosta.lavandaie', kind: 'sosta', where: { siti: ['fonte'] }, cooldown: 24,
  title: 'Alla fonte',
  text: 'Tre donne sbattono i panni sulla pietra della vasca e si raccontano il paese. Quando arrivi tacciono; poi una ride.',
  options: [
    { text: 'Aiutarle a strizzare le lenzuola', effects: [{ type: 'forza', delta: -3 }, { type: 'tempo', minuti: 30 }, { type: 'volonta', delta: 4 }, _ecCaso(0.4,
      { testo: 'Ti regalano una pagnotta, «per le braccia».', effects: [_esDai('Pane e formaggio', 'La pagnotta va nello zaino.')] },
      { testo: 'Ti mandano via ridendo, con le maniche fradice.', effects: [] })],
      reply: 'Le loro chiacchiere ti tengono compagnia per mezz\'ora.' },
    { text: 'Bere e salutare', effects: [{ type: 'tempo', minuti: 5 }], reply: 'Riprendono a parlare appena volti le spalle.' },
  ],
});

Events.register({
  id: 'sosta.mulattiere', kind: 'sosta', where: { siti: ['fonte', 'osteria'] }, cooldown: 24,
  title: 'Il mulattiere',
  text: 'Un mulattiere abbevera tre muli carichi di sacchi. Porta in giro sale e carne secca, e ne vende a chi passa.',
  options: [
    { text: ctx => 'Comprare carne secca e mele (' + _vgPrezzo(ctx, 'Carne secca e mele') + ' oro)', prereq: _vgPuoComprare('Carne secca e mele'),
      prereqLabel: _vgNonPuo('Carne secca e mele'), effects: [_vgCompra('Carne secca e mele')], reply: '«Dura tre giorni, e non ti tradisce.»' },
    { text: 'Chiedergli della strada', effects: [{ type: 'tempo', minuti: 15 }],
      reply: '«Più avanti la strada è buona fino al ponte. Dopo, se vedi un carro fermo, non fermarti: aspettano proprio quelli come te.»' },
    { text: 'Salutare', effects: [], reply: 'I muli non ti degnano di uno sguardo.' },
  ],
});

Events.register({
  id: 'sosta.vascaSporca', kind: 'sosta', where: { siti: ['fonte'] }, cooldown: 48,
  title: 'L\'acqua torbida',
  text: 'Nella vasca della fonte galleggia una volpe morta. L\'acqua è torbida; più in là, una donna con le brocche guarda e scuote la testa.',
  options: [
    { text: 'Tirarla fuori e pulire la vasca', effects: [{ type: 'forza', delta: -6 }, { type: 'tempo', minuti: 40 }, { type: 'volonta', delta: 5 }],
      reply: 'Lavoro sporco. Quando l\'acqua torna chiara, la donna ti fa un cenno e riempie le brocche.' },
    { text: 'Lasciar perdere', effects: [], reply: 'Qualcun altro ci penserà. Forse.' },
  ],
});

Events.register({
  id: 'sosta.pellegrino', kind: 'sosta', where: { siti: ['cappella', 'fonte'] }, cooldown: 24,
  title: 'Il pellegrino',
  text: 'Un pellegrino col bastone e la conchiglia al cappello riposa all\'ombra. Ha i piedi fasciati di stracci e la bisaccia vuota.',
  options: [
    { text: 'Dargli il tuo pane', prereq: _vgHa('Pane e formaggio'), prereqLabel: '(non hai pane)',
      effects: [_ecTogli('Pane e formaggio'), { type: 'onore', delta: 1 }, { type: 'volonta', delta: 4 }],
      reply: '«Pregherò per te a ogni santuario fino al mare.» Lo dice come una promessa.' },
    { text: 'Fasciargli i piedi con le tue bende', prereq: _vgHa('Bende di lino'), prereqLabel: '(non hai bende)',
      effects: [_ecTogli('Bende di lino'), { type: 'onore', delta: 1 }, { type: 'volonta', delta: 6 }], reply: 'Ti racconta di città che non hai mai sentito nominare.' },
    { text: 'Augurargli buon cammino', effects: [], reply: '«Anche a te, cavaliere.»' },
  ],
});

Events.register({
  id: 'sosta.candela', kind: 'sosta', where: { siti: ['cappella'] }, cooldown: 24,
  title: 'Le candele',
  text: 'Davanti all\'immagine della cappella brucia una fila di candele. Una vecchia ne accende un\'altra e ti guarda: c\'è posto anche per la tua.',
  options: [
    { text: 'Accenderne una (1 oro)', prereq: (ctx) => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)',
      effects: [{ type: 'oro', delta: -1 }, { type: 'volonta', delta: 6 }, { type: 'tempo', minuti: 10 }], reply: 'La fiamma trema, poi si fa dritta.' },
    { text: 'Pregare un momento', effects: [{ type: 'tempo', minuti: 10 }, { type: 'volonta', delta: 2 }], reply: 'La vecchia ti fa posto sulla panca.' },
  ],
});

Events.register({
  id: 'sosta.cassetta', kind: 'sosta', where: { siti: ['cappella'] }, cooldown: 72,
  title: 'La cassetta forzata',
  text: 'La cassetta delle offerte è aperta, il lucchetto per terra. Un ragazzo scalzo esce di corsa dalla porta laterale con qualcosa stretto al petto.',
  options: [
    { text: 'Inseguirlo', effects: [{ type: 'forza', delta: -6 }, _ecCaso(0.6,
      { testo: 'Lo prendi dopo cento passi. Restituisce le monete, piangendo; le rimetti nella cassetta.', effects: [{ type: 'onore', delta: 1 }] },
      { testo: 'Conosce i campi meglio di te. Sparisce dietro una siepe.', effects: [{ type: 'volonta', delta: -2 }] })],
      reply: 'Corri.' },
    { text: 'Lasciarlo andare: avrà fame', effects: [{ type: 'volonta', delta: 2 }], reply: 'Raccogli il lucchetto e lo rimetti com\'era, per quel che serve.' },
  ],
});

Events.register({
  id: 'sosta.raccolto', kind: 'sosta', where: { siti: ['casale'] }, cooldown: 24,
  condition: () => _ecGiorno(),
  title: 'Il raccolto',
  text: 'Al casale stanno caricando il raccolto prima della pioggia. Il padrone ti vede passare e ti chiama: «Un paio di braccia, per un\'ora! Pago.»',
  options: [
    { text: 'Dare una mano per un\'ora', effects: [{ type: 'forza', delta: -8 }, { type: 'tempo', minuti: 60 }, { type: 'oro', delta: 1 }, _ecCaso(0.4,
      { testo: 'Alla fine ti fanno sedere al tavolo con gli altri.', effects: [{ type: 'forza', delta: 6 }] },
      { testo: 'La pioggia arriva lo stesso, ma il grano è al coperto.', effects: [] })],
      reply: 'Una moneta e la schiena rotta.' },
    { text: 'Hai fretta', effects: [], reply: '«Allora fila!» Ma ride.' },
  ],
});

Events.register({
  id: 'sosta.gallina', kind: 'sosta', where: { siti: ['casale', 'capanna'] }, cooldown: 48,
  title: 'La gallina',
  text: 'Una vecchia scalza corre intorno all\'aia agitando il grembiule. «La rossa! È scappata la rossa! Si è infilata nei rovi.»',
  options: [
    { text: 'Infilarti nei rovi a prenderla', effects: [{ type: 'tempo', minuti: 30 }, _ecCaso(0.65,
      { testo: 'La rossa è tua, e te ne vengono due uova calde in regalo. Le mangi crude, al modo dei soldati.', effects: [{ type: 'forza', delta: 5 }] },
      { testo: 'La gallina esce dall\'altra parte. Tu esci coi graffi.', effects: [{ type: 'salute', delta: -2 }] })], reply: 'Spine dappertutto.' },
    { text: 'Augurarle buona caccia', effects: [], reply: 'La vecchia non ti sente nemmeno.' },
  ],
});

Events.register({
  id: 'sosta.confine', kind: 'sosta', where: { siti: ['casale'] }, cooldown: 72,
  title: 'La pietra di confine',
  text: 'Due fratelli si spingono davanti al casale, rossi in faccia. Fra loro, per terra, una pietra di confine che uno dei due ha spostato di notte.',
  options: [
    { text: 'Fare da paciere', effects: [{ type: 'tempo', minuti: 30 }, _ecCaso(0.55,
      { testo: 'Rimettete insieme la pietra dov\'era. Si stringono la mano, e ti offrono da bere.', effects: [{ type: 'onore', delta: 1 }, { type: 'volonta', delta: 3 }] },
      { testo: 'Finiscono per prendersela con te, tutti e due.', effects: [{ type: 'volonta', delta: -4 }] })], reply: 'Alzi le mani fra loro.' },
    { text: 'Non immischiarti', effects: [], reply: 'Le grida ti seguono per un pezzo.' },
  ],
});

Events.register({
  id: 'sosta.dormiente', kind: 'sosta', where: { siti: ['fienile'] }, cooldown: 48,
  title: 'Qualcuno nel fieno',
  text: 'Nel fieno russa un uomo coi piedi nudi, un bastone accanto e una bisaccia sotto la testa. Un vagabondo, o uno che non vuole farsi trovare.',
  options: [
    { text: 'Svegliarlo e chiedergli chi è', effects: [{ type: 'tempo', minuti: 15 }, _ecCaso(0.6,
      { testo: 'È un calderaio senza lavoro. Ti racconta dove ha dormito le ultime notti, e chi lo ha cacciato.', effects: [{ type: 'volonta', delta: 2 }] },
      { testo: 'Salta su col bastone in mano, ti guarda, e scappa nei campi senza una parola.', effects: [] })], reply: 'Si stropiccia gli occhi.' },
    { text: 'Lasciarlo dormire', effects: [], reply: 'Esci piano, come da una chiesa.' },
  ],
});

Events.register({
  id: 'sosta.covoni', kind: 'sosta', where: { siti: ['fienile'] }, cooldown: 24,
  condition: () => _ecGiorno(),
  title: 'I covoni',
  text: 'Un ragazzo carica da solo i covoni su un carro, e non ce la fa. Il padrone gli ha detto che se non finisce entro sera non mangia.',
  options: [
    { text: 'Aiutarlo', effects: [{ type: 'forza', delta: -8 }, { type: 'tempo', minuti: 45 }, { type: 'volonta', delta: 4 }, _ecCaso(0.3,
      { testo: 'Il padrone arriva a lavoro finito e, per la vergogna, paga anche te.', effects: [{ type: 'oro', delta: 1 }] },
      { testo: 'Il ragazzo divide con te il suo pezzo di pane nero.', effects: [] })], reply: 'Il carro è pieno prima del tramonto.' },
    { text: 'Passare', effects: [], reply: 'Il ragazzo non ti chiede niente: non osa.' },
  ],
});

Events.register({
  id: 'sosta.pecora', kind: 'sosta', where: { siti: ['capanna'] }, cooldown: 48,
  title: 'La pecora nei rovi',
  text: 'Belati disperati dietro la capanna: una pecora è rimasta impigliata nei rovi per la lana, e più tira più si stringe.',
  options: [
    { text: 'Liberarla col coltello', effects: [{ type: 'tempo', minuti: 20 }, _ecCaso(0.7,
      { testo: 'La pecora corre via zoppicando. Il pastore arriva e ti lascia un pezzo di formaggio.', effects: [_esDai('Pane e formaggio', 'Il formaggio va nello zaino.')] },
      { testo: 'La pecora si libera e ti rifila una cornata.', effects: [{ type: 'salute', delta: -3 }] })], reply: 'Lana dappertutto.' },
    { text: 'Lasciarla al pastore', effects: [], reply: 'I belati ti seguono fino alla strada.' },
  ],
});

Events.register({
  id: 'sosta.dadi', kind: 'sosta', where: { siti: ['osteria'] }, cooldown: 24,
  title: 'I dadi sotto la pergola',
  text: 'Sotto la pergola, tre carrettieri giocano a dadi su una botte rovesciata. Uno ti fa posto con il gomito: «Una moneta, cavaliere. Chi fa più punti prende tutto.»',
  options: [
    { text: 'Puntare una moneta', prereq: (ctx) => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)', effects: [{ type: 'oro', delta: -1 }, { type: 'tempo', minuti: 20 }, _ecCaso(0.4,
      { testo: 'Due sei. Ridono, bestemmiano, pagano.', effects: [{ type: 'oro', delta: 2 }] },
      { testo: 'Un due e un uno. «La prossima volta, cavaliere.»', effects: [] })], reply: 'I dadi rotolano sulla botte.' },
    { text: 'Guardare e basta', effects: [{ type: 'tempo', minuti: 10 }], reply: 'Uno bara, e nemmeno bene.' },
  ],
});

Events.register({
  id: 'sosta.cantastorie', kind: 'sosta', where: { siti: ['osteria'] }, cooldown: 24,
  title: 'Il cantastorie',
  text: 'Un cantastorie con un liuto scordato canta di un cavaliere che sconfisse un drago con un cucchiaio. La gente ride, e qualcuno gli getta una moneta.',
  options: [
    { text: 'Gettargli una moneta', prereq: (ctx) => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)',
      effects: [{ type: 'oro', delta: -1 }, { type: 'volonta', delta: 8 }, { type: 'tempo', minuti: 30 }], reply: 'Ti dedica la strofa dopo. Non è più bella, ma è tua.' },
    { text: 'Ascoltare un poco', effects: [{ type: 'tempo', minuti: 20 }, { type: 'volonta', delta: 3 }], reply: 'Il drago, alla fine, sposa la figlia del re.' },
  ],
});

Events.register({
  id: 'sosta.merciaio', kind: 'sosta', where: { siti: ['fonte', 'cappella', 'casale', 'osteria'] }, cooldown: 24,
  title: 'Il merciaio',
  text: 'Un merciaio ambulante ha steso una coperta per terra: aghi, nastri, una torcia, un rotolo di bende, qualche coltello da poco.',
  options: [
    { text: ctx => 'Comprare una torcia (' + _vgPrezzo(ctx, 'Torcia') + ' oro)', prereq: _vgPuoComprare('Torcia'), prereqLabel: _vgNonPuo('Torcia'),
      effects: [_vgCompra('Torcia')], reply: '«Brucia fino all\'alba, parola mia.»' },
    { text: ctx => 'Comprare bende di lino (' + _vgPrezzo(ctx, 'Bende di lino') + ' oro)', prereq: _vgPuoComprare('Bende di lino'), prereqLabel: _vgNonPuo('Bende di lino'),
      effects: [_vgCompra('Bende di lino')], reply: '«Lino buono, di monastero.»' },
    { text: 'Guardare e proseguire', effects: [], reply: 'Il merciaio ricomincia a fischiettare.' },
  ],
});

Events.register({
  id: 'sosta.ferito', kind: 'sosta', where: { siti: ['fonte', 'cappella', 'fienile', 'capanna'] }, cooldown: 48,
  title: 'Il viandante ferito',
  text: 'Un viandante siede a terra con la schiena al muro, una gamba fasciata male e il sangue che passa la fascia. «Briganti, sulla strada di sopra. Mi hanno preso tutto.»',
  options: [
    { text: 'Rifargli la fasciatura con le tue bende', prereq: _vgHa('Bende di lino'), prereqLabel: '(non hai bende)',
      effects: [_ecTogli('Bende di lino'), { type: 'tempo', minuti: 20 }, { type: 'onore', delta: 1 }, { type: 'volonta', delta: 5 }],
      reply: '«Dio te ne renda merito. E sta\' attento, lassù.»' },
    { text: 'Ascoltare cosa è successo', effects: [{ type: 'tempo', minuti: 15 }],
      reply: '«Erano tre, uno col cappuccio verde. Aspettano dove la strada entra nel bosco.» Per oggi, meglio un\'altra strada.' },
    { text: 'Non puoi fare niente per lui', effects: [{ type: 'volonta', delta: -3 }], reply: 'Ti guarda andare via.' },
  ],
});
