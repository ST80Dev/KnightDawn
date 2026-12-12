// Knight Dawn — Catalogo eventi POI
// Scene narrative all'esplorazione delle zone speciali agli estremi del
// mondo (rovine, tempio, monolite, relitto, cripta, faro, santuario,
// voragine). Target volumi: ~5 per kind (vedi docs/EVENTS.md).

Events.register({
  id: 'poi.rovine',
  kind: 'poi',
  where: 'rovine',
  title: 'Tra le pietre cadute',
  text: 'I muri sbriciolati di una costruzione antica emergono dall\'erba. Mussolini di edera coprono lapidi illeggibili.',
  tone: 'contemplativo',
  portata: 'marginale',
  options: [
    {
      text: 'Frugare nei detriti',
      effects: [
        { type: 'tempo', passi: 2 },
        { type: 'forza', delta: -5 },
        { type: 'oro', delta: 3 },
        { type: 'log', text: 'Tra i sassi raccogli qualche moneta antica.' },
      ],
      reply: 'Sotto una pietra crollata luccicano tre monete consunte.',
    },
    {
      text: 'Riflettere sul passato del luogo',
      effects: [
        { type: 'tempo', passi: 1 },
        { type: 'volonta', delta: 4 },
      ],
      reply: 'Resti fermo a lungo. Il silenzio ti ricompone.',
    },
  ],
});

Events.register({
  id: 'poi.cripta',
  kind: 'poi',
  where: 'cripta',
  title: 'Scalini nel buio',
  text: 'Una scala di pietra scende sotto terra. Dal fondo sale un odore di muffa antica.',
  tone: 'drammatico',
  portata: 'notevole',
  options: [
    {
      text: 'Scendere con la lanterna',
      effects: [
        { type: 'tempo', passi: 3 },
        { type: 'salute', delta: -6 },
        { type: 'volonta', delta: -4 },
        { type: 'oro', delta: 6 },
        { type: 'log', text: 'Sotto, nella cripta, hai trovato un piccolo tesoro funebre.' },
      ],
      reply: 'Discendi. Un sarcofago aperto custodisce un anello d\'argento.',
    },
    {
      text: 'Allontanarsi',
      effects: [],
      reply: 'Non oggi. Risali e ti rimetti in cammino.',
    },
  ],
});

Events.register({
  id: 'poi.tempio',
  kind: 'poi',
  where: 'tempio',
  title: 'Tempio dimenticato',
  text: 'Pilastri spezzati delimitano uno spazio sacro. Al centro, una pietra d\'altare ancora intera, segnata da rune incise a mano.',
  tone: 'poetico',
  portata: 'notevole',
  options: [
    {
      text: 'Pregare all\'altare',
      effects: [
        { type: 'tempo', passi: 1 },
        { type: 'volonta', delta: 8 },
        { type: 'onore', delta: 1 },
      ],
      reply: 'Ti inginocchi. Quando ti rialzi, la mente è più chiara.',
    },
    {
      text: 'Studiare le rune',
      effects: [
        { type: 'tempo', passi: 2 },
        { type: 'news', tipo: 'voce', tag: 'giuramento.spezzato',
          testo: 'Antico giuramento spezzato, un re privato del nome.' },
        { type: 'log', text: 'Le rune parlano di un giuramento spezzato secoli fa.' },
      ],
      reply: 'I segni narrano di un giuramento infranto, di un re privato del nome.',
    },
  ],
});

// ─── Capanna dei pastori (riparo, docs/GDD.md §2; sito e 3D in js/mondo/siti.js e js/3d/villaggio3d.js) ───────────
// Entrando, a caso: vuota (riparo), il pastore (una riga, pane e formaggio per poco oro, a volte ospitalità per la
// notte) o, di rado, un animale rifugiato dentro. Dormire dentro vale come al coperto: niente gelo, ristoro buono anche
// senza fuoco, niente incontri del sonno all'aperto; ma di rado, mentre si dorme, un furto (un oggetto dello zaino o un
// po' d'oro, mai ciò che si indossa) o un assalto (un brigante affamato o un animale). Solo logica, niente DOM: la carta
// la apre main.js (apriCapanna). [Probabilità decise da Claude, DA TARARE con l'utente; misure in Node nel documento.]
const Capanna = {
  ID: 'capanna.pastore',
  P: {
    pastore: { giorno: 0.5, notte: 0.3 },      // c'è il pastore
    animale: 0.04,                              // un animale rifugiato dentro (all'ingresso)
    ospitalita: 0.7,                            // il pastore ti tiene per la notte
    notte: { furto: 0.07, brigante: 0.03, animale: 0.02 },   // una notte dentro: ~12 % di guai
    oro: [1, 5],                                // oro rubato (al più metà di quello che hai)
    ristoro: { forza: 5, salute: 3 },           // oltre al sonno (al fuoco: +10 e +5; l'ospitalità aggiunge un pasto)
    prezzoPasto: 1,
  },
  ANIMALI: ['bestie.lupo', 'bestie.cinghiale', 'bestie.cani'],

  /** Chi c'è entrando: 'animale' | 'pastore' | 'vuota'. */
  entra(notte, rnd = Math.random) {
    const P = this.P;
    if (rnd() < P.animale) return 'animale';
    return rnd() < (notte ? P.pastore.notte : P.pastore.giorno) ? 'pastore' : 'vuota';
  },

  /** Com'è andata una notte dentro: 'quieta' | 'furto' | 'brigante' | 'animale'. */
  notteDentro(rnd = Math.random) {
    const N = this.P.notte, r = rnd();
    return r < N.furto ? 'furto' : r < N.furto + N.brigante ? 'brigante' : r < N.furto + N.brigante + N.animale ? 'animale' : 'quieta';
  },

  /** Il furto, sul cavaliere `k` ({ oro, zaino }): un oggetto dello zaino o un po' d'oro. Ritorna la riga, o null. */
  ruba(k, rnd = Math.random) {
    const P = this.P, puoOro = k.oro > 0, puoZaino = k.zaino.length > 0;
    if (!puoOro && !puoZaino) return 'Al risveglio qualcuno ha frugato tra le tue cose, ma non c\'era niente da prendere.';
    if (puoOro && (!puoZaino || rnd() < 0.5)) {
      const quanto = Math.min(Math.max(1, Math.floor(k.oro / 2)), P.oro[0] + Math.floor(rnd() * (P.oro[1] - P.oro[0] + 1)));
      k.oro -= quanto;
      return `Al risveglio la borsa è più leggera: qualcuno ti ha preso ${quanto} oro mentre dormivi.`;
    }
    const nome = k.zaino.splice(Math.floor(rnd() * k.zaino.length), 1)[0];
    return `Al risveglio manca qualcosa dallo zaino: ${nome}. Chi è passato nella notte non ha lasciato tracce.`;
  },

  /** L'animale (all'ingresso o nella notte), pescato fra quelli che possono rifugiarsi in una capanna. */
  animale(rnd = Math.random) { return this.ANIMALI[Math.floor(rnd() * this.ANIMALI.length)]; },

  /** Una riga del pastore. */
  RIGHE: [
    'Il pastore alza gli occhi dal fuoco: «Le pecore sono su al pascolo alto; scendo solo quando nevica.»',
    'Un vecchio con il bastone ti fa posto sulla panca: «Di notte i lupi girano qui attorno. Chiudi bene l\'uscio.»',
    'Il pastore rimesta il paiolo: «Da qui alla valle sono due ore buone, se il sentiero non è franato.»',
    'Una pastora con un cane accucciato ai piedi ti squadra: «Cavaliere? Qui di cavalieri ne passano pochi, e di briganti troppi.»',
  ],
  riga(rnd = Math.random) { return this.RIGHE[Math.floor(rnd() * this.RIGHE.length)]; },
};

// ─── Ripari lungo le strade: fienile e grotta (richiesta dell'utente, 07/12/2026: «il mondo è troppo spoglio») ──────
// Siti 'fienile' (nuovi, lungo le strade: js/mondo/siti.js, RIPARI) e 'grotta'; la capanna ha già il suo (Capanna).
// Si dorme gratis, al coperto (niente gelo, niente incontri del sonno all'aperto), ma si riposa meno che in taverna e
// meno che nella capanna; di rado una brutta sorpresa nella notte (furto, un brigante, un animale). La carta la apre
// main.js (apriRiparo: E alla porta del fienile, R di sera vicino a un riparo). [Valori decisi da Claude, DA TARARE.]
const Riparo = {
  TIPI: {
    fienile: {
      nome: 'Il fienile', dove: 'nel fienile', ristoro: { forza: 4, salute: 2 },
      notte: { furto: 0.06, brigante: 0.03, animale: 0.02 }, animali: ['bestie.cani', 'bestie.lupo'],
      testo: 'Un fienile di travi lungo la strada, aperto su un lato: balle di fieno fino al tetto, l\'odore dolce dell\'erba secca. Nessuno a guardia.',
      sera: ['Ti scavi una buca nel fieno e ti ci infili col mantello addosso.', 'Il fieno punge e fruscia a ogni movimento; fuori il vento batte sulle tavole.'],
      bene: 'All\'alba ti svegli con il fieno nei capelli, intorpidito ma al caldo.',
    },
    grotta: {
      nome: 'La grotta', dove: 'nella grotta', ristoro: { forza: 2, salute: 1 },
      notte: { furto: 0.01, brigante: 0.03, animale: 0.07 }, animali: ['bestie.lupo', 'bestie.orso', 'bestie.cinghiale'],
      testo: 'L\'imboccatura di una grotta, bassa e asciutta. Dentro, la cenere di un fuoco vecchio: qualcun altro ci ha già passato la notte.',
      sera: ['Ti stendi sulla roccia, il mantello sotto la testa, lontano dall\'imboccatura.', 'Dal fondo arriva lo stillicidio dell\'acqua; fuori, i versi della notte.'],
      bene: 'All\'alba esci dalla grotta indolenzito: la roccia è un letto duro, ma asciutto.',
    },
  },
  /** Com'è andata una notte nel riparo `tipo`: 'quieta' | 'furto' | 'brigante' | 'animale'. */
  notte(tipo, rnd = Math.random) {
    const N = this.TIPI[tipo].notte, r = rnd();
    return r < N.furto ? 'furto' : r < N.furto + N.brigante ? 'brigante' : r < N.furto + N.brigante + N.animale ? 'animale' : 'quieta';
  },
  /** L'animale che arriva di notte nel riparo `tipo`. */
  animale(tipo, rnd = Math.random) { const A = this.TIPI[tipo].animali; return A[Math.floor(rnd() * A.length)]; },
};

// ─── Grotte da esplorare (richiesta del cardine, 12/12/2026: «la grotta come un edificio») ────────────────────────────
// All'imboccatura (E, o R di sera) la carta della grotta: Esplorare, Ripararsi per la notte, Andarsene. Esplorare costa
// tempo e fiato e rende poco: il più delle volte niente, a volte qualche moneta o una cosa dimenticata, di rado un
// animale nella tana o una brutta caduta. Una grotta frugata non rende più per `attesa` giorni. Uno spunto legato al
// posto (Incarichi.spunto: una voce vera che parlava di questa grotta) rende una volta il ritrovamento migliore.
// La carta la apre main.js (apriGrotta). [Valori decisi da Claude, DA TARARE.]
const Grotta = {
  P: { minuti: 120, forza: 8, attesa: 10, monete: [1, 3], resti: [2, 5], spunto: [4, 8], caduta: [4, 8] },
  ESITI: [['vuota', 0.36], ['monete', 0.22], ['resti', 0.12], ['oggetto', 0.1], ['bestia', 0.12], ['caduta', 0.08]],
  OGGETTI: ['Torcia', 'Bende di lino', 'Carne secca e mele'],
  ANIMALI: ['bestie.lupo', 'bestie.orso', 'bestie.cinghiale'],
  ENTRA: ['Ti chini sotto la volta e avanzi tastando la roccia; la luce dell\'imboccatura si fa piccola alle spalle.',
    'Ti infili nella grotta. L\'aria è fredda e sa di terra bagnata; ogni passo rimbomba lontano.'],
  TESTI: {
    vuota: ['Cunicoli che si stringono, una pozza d\'acqua ferma, ossa di topo. Nient\'altro: la grotta non ha niente da darti.',
      'Il cunicolo finisce contro una parete umida. Torni indietro a mani vuote, con le ginocchia sporche di fango.'],
    monete: ['In una fessura, dietro un sasso messo lì apposta, qualche moneta annerita: il gruzzolo dimenticato di qualcuno.',
      'Sul fondo, fra la cenere di un vecchio fuoco, luccica qualcosa: monete perse da chi ci ha dormito prima di te.'],
    resti: ['In fondo, rannicchiato contro la roccia, quel che resta di un viandante. La borsa è ancora alla cintura.',
      'Ossa, stracci, un bastone spezzato: qualcuno è entrato e non è più uscito. Nella bisaccia marcita, qualche moneta.'],
    oggetto: ['Su una sporgenza, avvolto in una tela cerata, qualcosa che qualcuno contava di riprendere.'],
    pieno: 'Lo lasci dov\'è: lo zaino è pieno.',
    bestia: ['Un odore forte, di pelo e di carne. Dal buio, un ringhio basso: la grotta è la tana di qualcuno.'],
    caduta: ['Il sasso su cui appoggi il piede cede. Scivoli lungo la roccia bagnata e sbatti forte.'],
    spunto: ['Dietro una lastra smossa, dove nessuno guarderebbe, un sacchetto di cuoio marcito: monete, e non poche. Forse chi ne parlava non inventava tutto.'],
  },
  /** Si può frugare la grotta `id` il giorno `giorno`? (frugate: { id: giorno }) */
  puo(frugate, id, giorno) { const g = frugate && frugate[id]; return g == null || giorno - g >= this.P.attesa; },
  /** L'esito di un'esplorazione: { esito, oro, salute, oggetto, animale, testo }. Con `spunto` il ritrovamento migliore. */
  esplora({ spunto = false, rnd = Math.random } = {}) {
    const P = this.P, fra = ([a, b]) => a + Math.floor(rnd() * (b - a + 1)), una = (l) => l[Math.floor(rnd() * l.length)];
    if (spunto) return { esito: 'spunto', oro: fra(P.spunto), testo: una(this.TESTI.spunto) };
    let r = rnd(), esito = this.ESITI[0][0];
    for (const [id, p] of this.ESITI) { if (r < p) { esito = id; break; } r -= p; }
    const out = { esito, testo: una(this.TESTI[esito]) };
    if (esito === 'monete') out.oro = fra(P.monete);
    if (esito === 'resti') out.oro = fra(P.resti);
    if (esito === 'oggetto') out.oggetto = una(this.OGGETTI);
    if (esito === 'bestia') out.animale = una(this.ANIMALI);
    if (esito === 'caduta') out.salute = -fra(P.caduta);
    return out;
  },
};
