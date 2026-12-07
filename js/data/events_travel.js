// Knight Dawn — Catalogo eventi di viaggio
// Tutti gli eventi che scattano lungo il cammino, filtrati per bioma.
// Target di volumi: ~8 per bioma × 13 biomi (vedi docs/EVENTS.md).
// Schema e linee guida autoriali in docs/EVENTS.md.

Events.register({
  id: 'travel.viandante',
  kind: 'travel',
  title: 'Un viandante sulla strada',
  text: 'Un uomo magro avvolto in un mantello logoro ti viene incontro lungo il sentiero. Si appoggia a un bastone nodoso. «Pellegrino o ladro?» mormora, fissandoti.',
  weight: 2,
  tone: 'neutro',
  portata: 'marginale',
  options: [
    {
      text: 'Offrirgli del pane',
      prereq: ctx => ctx.knight.oro >= 1,
      prereqLabel: '(serve 1 oro)',
      effects: [
        { type: 'oro', delta: -1 },
        { type: 'onore', delta: 1 },
        { type: 'log', text: 'Il viandante ti benedice e prosegue.' },
      ],
      reply: 'Accetta in silenzio e ti benedice con un cenno del capo.',
    },
    {
      text: 'Interrogarlo sulla regione',
      effects: [
        { type: 'tempo', passi: 1 },
        { type: 'news', tipo: 'voce', tag: 'banditi.boschi_est',
          testo: 'Banditi annidati nei boschi a est.', faction: 'banditi' },
        { type: 'log', text: 'Il viandante parla di banditi nei boschi a est.' },
      ],
      reply: 'Parla a lungo, accennando a banditi annidati nei boschi a est.',
    },
    {
      text: 'Tirare oltre senza salutare',
      effects: [
        { type: 'onore', delta: -1 },
      ],
      reply: 'Lo sorpassi. Senti il suo sguardo addosso a lungo.',
    },
  ],
});

Events.register({
  id: 'travel.banditi',
  kind: 'travel',
  where: { biomes: [2, 3, 4, 10] }, // foresta, collina, montagna, roccia
  title: 'Imboscata',
  text: 'Tre figure emergono dai cespugli con coltelli sguainati. «La borsa, cavaliere, e proseguirai.»',
  weight: 1,
  tone: 'drammatico',
  portata: 'notevole',
  cooldown: 40,
  options: [
    {
      text: 'Cedere l\'oro',
      prereq: ctx => ctx.knight.oro >= 3,
      prereqLabel: '(serve 3 oro)',
      effects: [
        { type: 'oro', delta: -3 },
        { type: 'onore', delta: -1 },
        { type: 'volonta', delta: -5 },
      ],
      reply: 'Getti la borsa. I banditi spariscono nella macchia.',
    },
    {
      text: 'Sguainare la spada',
      effects: [
        { type: 'combat', enemy: 'banditi.boscaglia',
          onWin: [
            { type: 'oro', delta: 5 },
            { type: 'reputazione', id: 'banditi', delta: -1 },
            { type: 'log', text: 'Hai respinto i banditi a colpi di lama e raccolto il loro bottino.' },
          ],
          onDefeat: [
            { type: 'oro', delta: -5 },
            { type: 'volonta', delta: -6 },
            { type: 'log', text: 'Ti sopraffanno e ti spogliano della borsa prima di dileguarsi.' },
          ],
          onDeath: [
            { type: 'log', text: 'Cadi sul sentiero, lontano da ogni soccorso.' },
          ],
        },
      ],
      reply: 'Lo scontro è breve e brutale.',
    },
    {
      text: 'Tentare di parlare',
      prereq: ctx => ctx.knight.onore >= 0,
      prereqLabel: '(richiede Onore ≥ 0)',
      effects: [
        { type: 'volonta', delta: -3 },
      ],
      reply: 'La tua compostezza li disorienta. Si scambiano un\'occhiata e arretrano.',
    },
  ],
});

Events.register({
  id: 'travel.scoperta_erbe',
  kind: 'travel',
  title: 'Erbe selvatiche',
  where: { biomes: [2, 5] }, // foresta, palude
  text: 'Tra le radici scorgi un cespo di erbe medicinali, già pronte da cogliere.',
  weight: 1,
  tone: 'contemplativo',
  portata: 'marginale',
  options: [
    {
      text: 'Raccoglierle',
      effects: [
        { type: 'tempo', passi: 1 },
        { type: 'salute', delta: 8 },
        { type: 'log', text: 'Mastichi le erbe lungo il cammino. Ti senti meglio.' },
      ],
      reply: 'Le strappi con cura, mastichi qualche foglia amara.',
    },
    {
      text: 'Lasciarle dove sono',
      effects: [],
      reply: 'Passi oltre. Forse un altro pellegrino ne avrà più bisogno.',
    },
  ],
});

Events.register({
  id: 'travel.tempesta',
  kind: 'travel',
  title: 'Tempesta improvvisa',
  text: 'Il cielo si oscura. Pioggia fitta e vento gelido ti investono. Il sentiero diventa fango.',
  weight: 1,
  tone: 'brutale',
  portata: 'notevole',
  cooldown: 50,
  options: [
    {
      text: 'Cercare riparo e attendere',
      effects: [
        { type: 'tempo', passi: 2 },
        { type: 'forza', delta: 8 },
      ],
      reply: 'Ti accuccii sotto un masso. Quando spiove, sei stanco ma asciutto.',
    },
    {
      text: 'Proseguire nonostante tutto',
      effects: [
        { type: 'forza', delta: -10 },
        { type: 'volonta', delta: -3 },
      ],
      reply: 'Cammini ore tra acqua e vento. Le ossa ti fanno male.',
    },
  ],
});

// ─── Eventi-incontro (combattimento via motore js/combat.js) ───────────────
// La scelta morale resta gamebook (combatti / evita / parla); solo il ramo
// "combatti" entra nel motore via effetto { type:'combat', ... }. Rami esito:
// onWin (bottino), onDefeat (battuto ma vivo: spoglio/ferita), onDeath (morte).

Events.register({
  id: 'travel.ladro',
  kind: 'travel',
  where: { biomes: [1, 3, 11, 12] }, // pianure e collina: strade aperte
  title: 'Il tagliaborse',
  text: 'Un giovane sbuca da dietro un masso, lama corta in pugno. «Solo la borsa. Non voglio farti del male.» La mano gli trema.',
  weight: 2,
  tone: 'ironico',
  portata: 'marginale',
  cooldown: 25,
  options: [
    {
      text: 'Affrontarlo',
      effects: [
        { type: 'combat', enemy: 'banditi.ladro',
          onWin: [
            { type: 'oro', delta: 2 },
            { type: 'log', text: 'Lo disarmi con un gesto. Fugge lasciando cadere due monete.' },
          ],
          onDefeat: [
            { type: 'oro', delta: -3 },
            { type: 'log', text: 'Più svelto di quanto credessi: ti taglia la borsa e sparisce.' },
          ],
          onDeath: [
            { type: 'log', text: 'Un colpo fortunato del ragazzo ti stende. Ironia amara.' },
          ],
        },
      ],
      reply: 'Porti la mano all\'elsa.',
    },
    {
      text: 'Lanciargli una moneta e proseguire',
      prereq: ctx => ctx.knight.oro >= 1,
      prereqLabel: '(serve 1 oro)',
      effects: [
        { type: 'oro', delta: -1 },
        { type: 'onore', delta: 1 },
      ],
      reply: 'Gli getti una moneta. La afferra al volo e scappa, quasi grato.',
    },
    {
      text: 'Intimorirlo con lo sguardo',
      prereq: ctx => ctx.knight.onore >= 1,
      prereqLabel: '(richiede Onore ≥ 1)',
      effects: [
        { type: 'volonta', delta: 2 },
      ],
      reply: 'Non dici nulla. Basta il tuo silenzio: arretra e fugge.',
    },
  ],
});

Events.register({
  id: 'travel.lupo',
  kind: 'travel',
  where: { biomes: [2, 7] }, // foresta, neve — terreno favorevole al lupo
  title: 'Occhi tra gli alberi',
  text: 'Un ringhio basso. Un lupo magro esce dall\'ombra, il pelo irto, la fame negli occhi. Ti studia.',
  weight: 1,
  tone: 'drammatico',
  portata: 'notevole',
  cooldown: 35,
  options: [
    {
      text: 'Tenergli testa con la lama',
      effects: [
        { type: 'combat', enemy: 'bestie.lupo',
          onWin: [
            { type: 'forza', delta: -6 },
            { type: 'log', text: 'La bestia cede e si ritira zoppicando nel folto.' },
          ],
          onDefeat: [
            { type: 'salute', delta: -8 },
            { type: 'volonta', delta: -4 },
            { type: 'log', text: 'I denti trovano la carne prima che riesca a respingerlo.' },
          ],
          onDeath: [
            { type: 'log', text: 'La foresta si richiude in silenzio sopra di te.' },
          ],
        },
      ],
      reply: 'Pianti i piedi e sollevi la lama.',
    },
    {
      text: 'Indietreggiare lentamente',
      effects: [
        { type: 'tempo', passi: 2 },
        { type: 'volonta', delta: -3 },
      ],
      reply: 'Passo dopo passo, senza voltarti. Il lupo non ti segue oltre il limitare.',
    },
  ],
});

Events.register({
  id: 'travel.cavaliere_rivale',
  kind: 'travel',
  where: { biomes: [1, 3, 11, 12] }, // campo aperto: terreno da duello
  title: 'Sfida sul cammino',
  text: 'Un cavaliere in arme ti sbarra la strada, lancia abbassata. «Nessuno passa senza misurarsi con me. Il tuo nome, o il tuo ferro.»',
  weight: 1,
  tone: 'drammatico',
  portata: 'svolta',
  cooldown: 60,
  options: [
    {
      text: 'Accettare il duello',
      effects: [
        { type: 'combat', enemy: 'casata.cavaliere',
          onWin: [
            { type: 'onore', delta: 2 },
            { type: 'oro', delta: 8 },
            { type: 'news', tipo: 'voce', tag: 'duello.vinto',
              testo: 'Un cavaliere errante ha abbattuto un campione in duello.' },
            { type: 'log', text: 'Lo disarcioni. Si arrende con onore e ti lascia le sue monete.' },
          ],
          onDefeat: [
            { type: 'onore', delta: -1 },
            { type: 'salute', delta: -10 },
            { type: 'log', text: 'Ti atterra ma ti risparmia. «Allenati, e torna.»' },
          ],
          onDeath: [
            { type: 'log', text: 'L\'ultima cosa che vedi è il cielo, e una lancia che cala.' },
          ],
        },
      ],
      reply: 'Abbassi la visiera e sguaini.',
    },
    {
      text: 'Declinare con cortesia',
      prereq: ctx => ctx.knight.onore >= 2,
      prereqLabel: '(richiede Onore ≥ 2)',
      effects: [
        { type: 'onore', delta: -1 },
        { type: 'volonta', delta: -2 },
      ],
      reply: 'Pronunci parole misurate. Lui esita, poi ti concede il passo a malincuore.',
    },
  ],
});

Events.register({
  id: 'travel.orso',
  kind: 'travel',
  where: { biomes: [2, 3, 4] }, // foresta, collina, montagna
  title: 'Il padrone del bosco',
  text: 'Un orso enorme si erge sulle zampe posteriori a pochi passi da te, le fauci aperte in un ruggito che fa tremare i rami.',
  weight: 1,
  tone: 'brutale',
  portata: 'notevole',
  cooldown: 70,
  options: [
    {
      text: 'Affrontare la bestia',
      effects: [
        { type: 'combat', enemy: 'bestie.orso',
          onWin: [
            { type: 'forza', delta: -10 },
            { type: 'onore', delta: 1 },
            { type: 'log', text: 'Cade con un ultimo lamento. Pochi possono dire di aver vinto un orso.' },
          ],
          onDefeat: [
            { type: 'salute', delta: -15 },
            { type: 'forza', delta: -10 },
            { type: 'log', text: 'Una zampata ti scaraventa lontano. Ti trascini via a fatica.' },
          ],
          onDeath: [
            { type: 'log', text: 'La forza della bestia è troppa. Il bosco reclama il suo.' },
          ],
        },
      ],
      reply: 'Non c\'è spazio per la paura. Sollevi lo scudo.',
    },
    {
      text: 'Restare immobile e arretrare',
      effects: [
        { type: 'tempo', passi: 1 },
        { type: 'volonta', delta: -5 },
      ],
      reply: 'Trattieni il respiro. Dopo un\'eternità, l\'orso si volta e si allontana.',
    },
  ],
});

Events.register({
  id: 'travel.predone',
  kind: 'travel',
  where: { biomes: [5, 6, 10] }, // palude, sabbia, roccia: terre desolate
  title: 'Il predone solitario',
  text: 'Un uomo dal volto coperto ti aspetta su un masso, ascia in grembo. «Brutte terre per viaggiare soli. Lascia qualcosa, e vivrai per raccontarlo.»',
  weight: 1,
  tone: 'drammatico',
  portata: 'notevole',
  cooldown: 40,
  options: [
    {
      text: 'Rifiutare e combattere',
      effects: [
        { type: 'combat', enemy: 'banditi.predone',
          onWin: [
            { type: 'oro', delta: 4 },
            { type: 'reputazione', id: 'banditi', delta: -1 },
            { type: 'log', text: 'Cade nella polvere. Frughi nelle sue tasche.' },
          ],
          onDefeat: [
            { type: 'oro', delta: -4 },
            { type: 'salute', delta: -6 },
            { type: 'log', text: 'L\'ascia è più rapida di te. Ti lascia spoglio ma vivo.' },
          ],
          onDeath: [
            { type: 'log', text: 'Le terre desolate inghiottono un altro viandante.' },
          ],
        },
      ],
      reply: 'Stringi l\'elsa. Niente tributi, oggi.',
    },
    {
      text: 'Pagare il pedaggio',
      prereq: ctx => ctx.knight.oro >= 2,
      prereqLabel: '(serve 2 oro)',
      effects: [
        { type: 'oro', delta: -2 },
        { type: 'onore', delta: -1 },
      ],
      reply: 'Lasci cadere due monete. Lui annuisce e ti lascia passare.',
    },
  ],
});

// ─── Eventi di strada per il viaggio sulla Carta (G2, passo 3; 30/11/2026) ─────────────────────────────────────────
// Brevi, per tutti i biomi salvo dove detto; i tempi in minuti (ciò che si fa lì per lì), cooldown in Passi.

Events.register({
  id: 'travel.carro_rotto',
  kind: 'travel',
  where: { biomes: [1, 3, 11, 12] },
  title: 'Un carro di traverso',
  text: 'Un carro sta di traverso sulla strada, una ruota affondata nel fosso. Il carrettiere, un vecchio dalle mani nodose, spinge invano mentre il mulo sbuffa.',
  weight: 2, tone: 'neutro', portata: 'marginale', cooldown: 24,
  options: [
    {
      text: 'Dargli una mano',
      effects: [
        { type: 'tempo', minuti: 60 },
        { type: 'forza', delta: -6 },
        { type: 'onore', delta: 1 },
        { type: 'oro', delta: 1 },
      ],
      reply: 'Con la spalla sotto il pianale e il vecchio alle redini, la ruota esce dal fango. Ti mette in mano una moneta e non accetta un no.',
    },
    {
      text: 'Passare oltre',
      effects: [],
      reply: 'Giri attorno al carro. Il vecchio non alza nemmeno lo sguardo.',
    },
  ],
});

Events.register({
  id: 'travel.fonte',
  kind: 'travel',
  title: 'Una fonte lungo la via',
  text: 'Dall\'erba alta esce un filo d\'acqua che riempie una vasca di pietra muschiosa. Qualcuno, chissà quando, ci ha inciso sopra una croce.',
  weight: 2, tone: 'contemplativo', portata: 'marginale', cooldown: 16,
  options: [
    {
      text: 'Fermarti a bere e a riprendere fiato',
      effects: [
        { type: 'tempo', minuti: 30 },
        { type: 'forza', delta: 6 },
      ],
      reply: 'L\'acqua è fredda e sa di ferro. Ti siedi sul bordo della vasca finché il fiato non torna.',
    },
    {
      text: 'Riempire la borraccia e proseguire',
      effects: [{ type: 'forza', delta: 2 }],
      reply: 'Due sorsi, la borraccia piena, e sei di nuovo in cammino.',
    },
  ],
});

Events.register({
  id: 'travel.pellegrini',
  kind: 'travel',
  title: 'Pellegrini in cammino',
  text: 'Un gruppo di pellegrini avanza cantando a mezza voce, i bastoni che battono il tempo. Il più anziano ti fa cenno di unirti a loro per un tratto.',
  weight: 2, tone: 'poetico', portata: 'marginale', cooldown: 30,
  options: [
    {
      text: 'Camminare con loro per un tratto',
      effects: [
        { type: 'volonta', delta: 4 },
        { type: 'news', tipo: 'voce', tag: 'pellegrini.strada', testo: 'I pellegrini dicono che le strade del nord sono più sicure di un tempo.' },
      ],
      reply: 'Le loro canzoni accorciano la strada. Al bivio ti salutano, e uno di loro ti augura buona sorte con le mani giunte.',
    },
    {
      text: 'Offrire una moneta per le loro preghiere',
      prereq: ctx => ctx.knight.oro >= 1,
      prereqLabel: '(serve 1 oro)',
      effects: [
        { type: 'oro', delta: -1 },
        { type: 'onore', delta: 1 },
        { type: 'volonta', delta: 2 },
      ],
      reply: 'Il vecchio prende la moneta con un inchino. «Pregheremo per il cavaliere che ci ha fatto la carità.»',
    },
    {
      text: 'Salutarli e affrettare il passo',
      effects: [],
      reply: 'Li lasci indietro. Il loro canto ti segue per un poco, poi lo copre il vento.',
    },
  ],
});

Events.register({
  id: 'travel.mercante_ambulante',
  kind: 'travel',
  title: 'Il mercante ambulante',
  text: 'Un ometto con una gerla più grande di lui ti sbarra la strada con un sorriso. «Pane, cacio, lacci, aghi, e una medaglia di san Giorgio che porta fortuna ai cavalieri!»',
  weight: 2, tone: 'ironico', portata: 'marginale', cooldown: 30,
  options: [
    {
      text: 'Comprare pane e cacio',
      prereq: ctx => ctx.knight.oro >= 1,
      prereqLabel: '(serve 1 oro)',
      effects: [
        { type: 'oro', delta: -1 },
        { type: 'forza', delta: 8 },
      ],
      reply: 'Mangi sul ciglio della strada. Il cacio è duro, il pane di ieri, ma la fame non guarda.',
    },
    {
      text: 'Comprare la medaglia',
      prereq: ctx => ctx.knight.oro >= 2,
      prereqLabel: '(serve 2 oro)',
      effects: [
        { type: 'oro', delta: -2 },
        { type: 'volonta', delta: 5 },
      ],
      reply: 'È di stagno, e il santo ha la faccia del mercante. Eppure appesa al collo ti dà coraggio.',
    },
    {
      text: 'Chiedergli notizie e salutarlo',
      effects: [
        { type: 'tempo', minuti: 20 },
        { type: 'news', tipo: 'voce', tag: 'mercante.strade', testo: 'Un mercante dice che ai valichi chiedono pedaggi sempre più alti.' },
      ],
      reply: 'Parla più di quanto venda. Tra mille chiacchiere, una notizia utile: ai valichi i pedaggi crescono.',
    },
  ],
});

Events.register({
  id: 'travel.ponte_rotto',
  kind: 'travel',
  where: { biomes: [2, 3, 5, 9] },
  // Solo vicino a un fiume (ctx.fiumeVicino, main.js: la mappa dell'acqua sulla Carta, le sponde nella Scena).
  condition: (ctx) => !ctx.fiumeVicino || !!ctx.fiumeVicino(),
  title: 'Il ponticello è crollato',
  text: 'Del ponticello di legno sul fosso restano due travi marce. L\'acqua non è profonda, ma corre fangosa e svelta.',
  weight: 1, tone: 'neutro', portata: 'marginale', cooldown: 40,
  options: [
    {
      text: 'Guadare con cautela',
      effects: [
        { type: 'tempo', minuti: 20 },
        { type: 'forza', delta: -5 },
        { type: 'attraversa' },
      ],
      reply: 'L\'acqua ti arriva alle ginocchia e il fango tira gli stivali. Sull\'altra riva ti scrolli come un cane.',
    },
    {
      text: 'Cercare un passaggio più a monte',
      effects: [{ type: 'tempo', minuti: 75 }, { type: 'attraversa' }],
      reply: 'Risali il fosso finché due massi non fanno da guado. Asciutto, ma più tardi.',
    },
  ],
});

Events.register({
  id: 'travel.corvi',
  kind: 'travel',
  title: 'Corvi sul crocevia',
  text: 'Al crocevia una forca vuota cigola al vento. Sopra, tre corvi ti guardano passare e non volano via.',
  weight: 1, tone: 'drammatico', portata: 'marginale', cooldown: 60,
  options: [
    {
      text: 'Farti il segno della croce e proseguire',
      effects: [{ type: 'volonta', delta: -1 }],
      reply: 'Non ti volti. Il gracchiare ti accompagna fino alla curva.',
    },
    {
      text: 'Scacciarli con un sasso',
      effects: [{ type: 'volonta', delta: 2 }],
      reply: 'Il sasso sfiora la trave e i corvi si alzano, gracchiando offesi. Ti senti un po\' sciocco, e un po\' meglio.',
    },
  ],
});

Events.register({
  id: 'travel.pastore',
  kind: 'travel',
  where: { biomes: [1, 3, 4, 11, 12] },
  title: 'Il gregge sulla strada',
  text: 'Un fiume di pecore occupa la strada da un fosso all\'altro. Dietro, un ragazzo con il bastone fischia ai cani senza nessuna fretta.',
  weight: 2, tone: 'ironico', portata: 'marginale', cooldown: 24,
  options: [
    {
      text: 'Aspettare che passino',
      effects: [{ type: 'tempo', minuti: 30 }],
      reply: 'Ti siedi su un paracarro. Le pecore passano, belano, si fermano, ripartono. Alla fine la strada è tua.',
    },
    {
      text: 'Chiedere al pastore della zona',
      effects: [
        { type: 'tempo', minuti: 20 },
        { type: 'news', tipo: 'voce', tag: 'pastore.lupi', testo: 'Un pastore dice che i lupi scendono più in basso del solito, quest\'anno.' },
      ],
      reply: 'Il ragazzo parla poco, ma di lupi sa tutto: quest\'anno scendono più in basso del solito.',
    },
  ],
});

Events.register({
  id: 'travel.fuoco_lontano',
  kind: 'travel',
  title: 'Un fuoco tra gli alberi',
  text: 'Poco lontano dalla strada, tra i tronchi, brilla un fuoco. Si sentono voci basse e il tintinnio di una pentola.',
  weight: 1, tone: 'neutro', portata: 'marginale', cooldown: 30,
  condition: () => typeof Calendar !== 'undefined' && Calendar.indiceNelGiorno() >= 4,
  options: [
    {
      text: 'Avvicinarti e chiedere ospitalità',
      effects: [
        { type: 'tempo', minuti: 45 },
        { type: 'forza', delta: 6 },
        { type: 'news', tipo: 'voce', tag: 'carbonai.bosco', testo: 'Dei carbonai raccontano di rovine nel bosco dove nessuno osa entrare.' },
      ],
      reply: 'Sono carbonai, neri di fuliggine e di poche parole. Ti offrono una ciotola di zuppa e una storia di rovine dove nessuno osa entrare.',
    },
    {
      text: 'Tenerti alla larga',
      effects: [],
      reply: 'Non sai chi siano e non vuoi saperlo. Prosegui nell\'ombra, la mano sull\'elsa.',
    },
  ],
});
