// Knight Dawn — Catalogo degli incarichi (motore in js/incarichi.js, progetto in docs/MISSIONI.md: contiene
// anticipazioni). Ogni incarico è verificato in Node da tools/verifica_incarichi.js: tutte le strade finiscono, ognuno
// si può completare e fallire, ricompense e rischio dichiarato restano nei limiti.

const _giorno = () => (typeof Calendar === 'undefined' || Calendar.indiceNelGiorno() <= 3);
const NON_ORA = { text: 'Non ora' };

// ─── Veglia: il fagotto per il villaggio ─────────────────────────────────────
Incarichi.registra({
  id: 'veglia.fagotto', fase: 'veglia', titolo: 'Il fagotto della vedova', rischio: 2,
  oggetto: 'Fagotto della vedova',                       // nello zaino finché l'incarico è aperto (js/incarichi.js, _oggetto)
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'taverna' }, chi: "L'oste",
    testo: 'L\'oste ti chiama da parte e ti mette in mano un fagotto legato con lo spago. «Va alla vedova del villaggio qui vicino, entro due giorni. Lei paga alla consegna. E non fermarti a chiacchierare per strada.»',
    accetta: 'Prendere il fagotto',
    voce: { chi: 'Voce di taverna', testo: 'L\'oste cerca qualcuno con le gambe buone per una consegna fuori porta.',
      varianti: ['{L\'oste|Il taverniere} cerca {qualcuno con le gambe buone|un ragazzo svelto} per una consegna fuori porta{, verso {villaggio}|}.', 'Alla taverna {di {borgo}|} serve chi faccia una consegna fuori dalle mura. {Paga poco, ma paga.|L\'oste non dice per chi.}'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 600 }, proposito: 'Portare il fagotto alla vedova, nel villaggio più vicino.',
      titolo: 'Sulla strada',
      testo: 'Da dietro una siepe sbuca un ragazzo magro, con un coltello in pugno e gli occhi sul tuo fagotto. «Quello lì. Dammelo e nessuno si fa male.»',
      opzioni: [
        { text: 'Affrontarlo', combat: { enemy: 'banditi.ladro', vittoria: 'consegna', fuga: 'consegna', stallo: 'consegna', altrimenti: 'fallito' } },
        { text: 'Stringere il fagotto e correre via',
          caso: [{ p: 0.55, vai: 'consegna', reply: 'Corri a perdifiato; dopo un po\' ti volti e non c\'è più nessuno.' },
                 { p: 0.45, vai: 'fallito', reply: 'Ti raggiunge in dieci passi e ti strappa il fagotto di mano.' }] },
        { text: 'Consegnargli il fagotto', vai: 'fallito', reply: 'Il ragazzo afferra il fagotto e sparisce fra i campi.' },
      ],
    },
    consegna: {
      dove: { sito: ['villaggio'], entro: 6000 }, proposito: 'Portare il fagotto alla vedova, nel villaggio più vicino.',
      titolo: 'Il villaggio',
      testo: 'Una donna vestita di scuro ti aspetta sull\'uscio, le mani strette in grembo. Guarda il fagotto prima ancora di guardare te.',
      opzioni: [
        { text: 'Consegnare il fagotto', minuti: 15, vai: 'riuscito',
          reply: 'La vedova lo stringe al petto senza aprirlo, e ti mette in mano sei monete.' },
        { text: 'Sbirciare prima dentro il fagotto', vai: 'aperto' },
        NON_ORA,
      ],
    },
    aperto: {
      dove: { qui: true }, proposito: 'Portare il fagotto alla vedova.',
      titolo: 'Il fagotto',
      testo: 'Allenti lo spago dietro l\'angolo di un fienile. Dentro: una camicia d\'uomo rammendata, una lettera sigillata e un borsellino che tintinna.',
      opzioni: [
        { text: 'Richiudere tutto e consegnarlo', minuti: 15, vai: 'riuscito',
          reply: 'La vedova non nota lo spago allentato, o fa finta. Ti paga.' },
        { text: 'Tenere il borsellino e sparire', effects: [{ type: 'oro', delta: 8 }, { type: 'onore', delta: -1 }], vai: 'fallito',
          fatto: 'vedova.derubata', reply: 'Ti allontani in fretta. Alle tue spalle, nessuno chiama.' },
      ],
    },
  },
  ricompensa: { oro: 6, esperienza: 4 },
  fallimento: { testo: 'Il fagotto non arriverà alla vedova.', esperienza: 1 },
});

// ─── Veglia: la notte all'ovile ──────────────────────────────────────────────
Incarichi.registra({
  id: 'veglia.ovile', fase: 'veglia', titolo: 'Una notte all\'ovile', rischio: 2, scudiero: true,
  requisiti: ctx => ctx.knight.rango !== 'garzone' && _giorno(),
  offerta: {
    dove: { porta: 'stalla' }, chi: 'Lo stalliere',
    testo: 'Lo stalliere si gratta la barba. «Mio cugino tiene le pecore all\'ovile qui sopra. Qualcosa gliele porta via di notte. Uno scudiero che vegli fino all\'alba lo pagherebbe volentieri. Stanotte, o al più domani.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di cortile', testo: 'All\'ovile perdono pecore di notte; cercano qualcuno che sappia tenere una lama.',
      varianti: ['{All\'ovile|Su ai recinti} {perdono|spariscono} pecore di notte; {cercano|il pastore cerca} qualcuno che sappia tenere una lama.', 'Il pastore {dell\'ovile|delle colline} non dorme più: di notte gli mancano bestie, e cerca {una lama|qualcuno armato} che vegli con lui.'] },
  },
  scadenza: 36 * 60,
  inizio: 'guardia',
  tappe: {
    guardia: {
      // Anche le capanne dei pastori (21/12/2026): l'ovile più vicino al borgo può essere oltre PRIMI.entro (16 km sul 570549).
      dove: { sito: ['ovile', 'capanna'], entro: 5000 }, ore: 'notte', proposito: 'Vegliare sul gregge dell\'ovile.',
      titolo: 'L\'ovile',
      testo: 'Il pastore ti indica il recinto con il mento e si stringe nel mantello. Le pecore si ammassano nel buio; il cane ringhia verso il bosco.',
      opzioni: [
        { text: 'Vegliare il gregge fino all\'alba', minuti: 120,
          caso: [{ p: 0.65, vai: 'lupo' }, { p: 0.35, vai: 'alba', reply: 'Le ore passano lente. Solo il vento, e il cane che sbuffa nel sonno.' }] },
        { text: 'Accendere un fuoco e fare la ronda del recinto', minuti: 120, effects: [{ type: 'forza', delta: -8 }],
          caso: [{ p: 0.4, vai: 'lupo' }, { p: 0.6, vai: 'alba', reply: 'Il fuoco scoppietta; qualcosa gira al limitare della luce, poi se ne va.' }] },
        { text: 'Dormire sotto il carro del pastore', minuti: 300,
          caso: [{ p: 0.5, vai: 'alba', reply: 'Dormi come un sasso. Al risveglio il gregge è intero: fortuna.' },
                 { p: 0.5, vai: 'perso', reply: 'Ti svegliano i belati. Troppo tardi.' }] },
        NON_ORA,
      ],
    },
    lupo: {
      dove: { qui: true }, proposito: 'Vegliare sul gregge dell\'ovile.',
      titolo: 'Occhi nel buio',
      testo: 'Due occhi gialli tra le pecore. Una sagoma bassa scivola lungo il recinto, e il gregge esplode in belati.',
      opzioni: [
        { text: 'Affrontare la bestia', combat: { enemy: 'bestie.lupo', vittoria: 'alba', stallo: 'alba', fuga: 'perso', resa: 'perso', altrimenti: 'fallito' } },
        { text: 'Gridare e agitare un tizzone',
          caso: [{ p: 0.5, vai: 'alba', reply: 'La bestia esita, poi sparisce nel buio.' },
                 { p: 0.5, vai: 'perso', reply: 'La bestia afferra un agnello e fugge prima che tu arrivi.' }] },
      ],
    },
    alba: {
      dove: { qui: true }, proposito: 'Vegliare sul gregge dell\'ovile.',
      titolo: 'L\'alba',
      testo: 'Il cielo schiarisce sulle colline. Il pastore conta le pecore due volte, poi ti cerca con lo sguardo e fruga nella scarsella.',
      opzioni: [
        { text: 'Accettare la paga', minuti: 180, vai: 'riuscito', reply: 'Sei monete calde di mano.' },
        { text: 'Rifiutare la paga: è povera gente', minuti: 180, vai: 'riuscito', ricompensa: { onore: 1, esperienza: 5, fatto: 'pastore.amico' },
          reply: 'Il pastore ti guarda come si guarda un cavaliere.' },
      ],
    },
    perso: {
      dove: { qui: true }, proposito: 'Vegliare sul gregge dell\'ovile.',
      titolo: 'Un agnello in meno',
      testo: 'Il pastore conta il gregge. Ne manca uno. Ti guarda, aspetta.',
      opzioni: [
        { text: 'Dire com\'è andata', minuti: 180, vai: 'riuscito', ricompensa: { oro: 2, esperienza: 3 },
          reply: '«Almeno sei rimasto.» Due monete sole.' },
        { text: 'Giurare che non è mancato nulla e chiedere la paga intera', minuti: 180, vai: 'riuscito',
          ricompensa: { oro: 6, onore: -1, esperienza: 3 }, reply: 'Il pastore paga in silenzio. Non ti guarda più.' },
      ],
    },
  },
  ricompensa: { oro: 6, esperienza: 5 },
  fallimento: { testo: 'Il gregge resta senza guardia.', esperienza: 1 },
});

// ─── Dopo l'investitura: il debito del mugnaio ───────────────────────────────
Incarichi.registra({
  id: 'errante.debito', fase: 'errante', titolo: 'Il debito del mugnaio', rischio: 2,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato', luogo: 'ovunque', entro: 30000 }, chi: 'Un mercante', prob: 0.6, durata: 3,
    testo: 'Il mercante ti squadra il mantello. «Un cavaliere. Bene. Un mugnaio qui attorno mi deve dodici monete da un anno. Riportamele entro tre giorni e cinque sono tue.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di mercato', testo: 'Al mercato c\'è chi cerca un uomo d\'arme per riscuotere un credito.',
      varianti: ['{Al mercato|Sotto la loggia} c\'è chi cerca un uomo d\'arme per riscuotere un credito.', 'Un mercante {di {borgo}|} ha un debitore che non paga, e cerca {una spada|qualcuno con la faccia giusta} che lo convinca.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'mugnaio',
  tappe: {
    mugnaio: {
      dove: { sito: ['mulino', 'villaggio'], entro: 9000 }, ore: 'giorno', proposito: 'Riscuotere il debito del mugnaio.',
      titolo: 'Il mugnaio',
      testo: 'Il mugnaio è infarinato fino ai gomiti. Dietro di lui, su un pagliericcio, un bambino tossisce. «Dodici monete? Le ho spese in medicine. Ditegli che pagherò quando la macina tornerà a girare.»',
      opzioni: [
        { text: 'Pretendere il debito, adesso', minuti: 20, caso: [{ p: 0.7, vai: 'pagato' }, { p: 0.3, vai: 'figli' }] },
        // Il compromesso (segnalazione dell'utente, 20/12/2026): quel che ha in casa, cinque monete, come acconto.
        { text: 'Prendere quel che può darti adesso, e il resto dopo il raccolto', minuti: 15, vai: 'acconto',
          reply: 'Il mugnaio fruga in una ciotola sopra la madia e ti versa in mano cinque monete. «Il resto dopo il raccolto. Ve lo giuro sul mulino.»' },
        { text: 'Lasciarlo stare e tornare dal mercante senza il denaro', minuti: 10, vai: 'ritorno', fatto: 'mugnaio.grato',
          reply: 'Il mugnaio ti benedice sottovoce. «Non me lo scorderò, cavaliere. Né io né questo mulino.»' },
        NON_ORA,
      ],
    },
    figli: {
      dove: { qui: true }, proposito: 'Riscuotere il debito del mugnaio.',
      titolo: 'I figli del mugnaio',
      testo: 'Dalla porta del mulino escono due giovani con i forconi in mano. «Nostro padre non vi deve niente.»',
      opzioni: [
        { text: 'Affrontarli', combat: { enemy: 'banditi.predone', vittoria: 'pagato', fuga: 'ritorno', stallo: 'ritorno', altrimenti: 'fallito' } },
        { text: 'Lasciar perdere e tornare dal mercante senza il denaro', vai: 'ritorno' },
      ],
    },
    acconto: {
      prende: 'Cinque monete del mugnaio',
      dove: { porta: 'mercato' }, ore: 'giorno', proposito: 'Portare l\'acconto al mercante.',
      titolo: 'Il mercante',
      testo: 'Il mercante guarda le cinque monete, poi te. «Cinque. Ne aspettavo dodici.»',
      opzioni: [
        { text: 'Consegnare l\'acconto e farti garante del resto', minuti: 15, vai: 'riuscito', ricompensa: { oro: 2, esperienza: 6 },
          reply: 'Il mercante segna qualcosa su una tavoletta. «Sette dopo il raccolto, allora. Se non pagano, so chi venire a cercare.» Ti passa due monete.' },
        { text: 'Tenere l\'acconto per te', effects: [{ type: 'oro', delta: 5 }, { type: 'onore', delta: -1 }], vai: 'fallito',
          reply: '«Il mugnaio non ha pagato», dici. Il mercante non ti crede, e lo dirà in giro.' },
        NON_ORA,
      ],
    },
    pagato: {
      dove: { qui: true }, proposito: 'Riscuotere il debito del mugnaio.',
      titolo: 'Le monete',
      testo: 'Il mugnaio scava sotto una pietra del focolare e ti mette in mano un sacchetto: dodici monete, contate due volte. Non ti guarda.',
      opzioni: [
        { text: 'Prendere le monete', vai: 'consegna' },
        { text: 'Lasciargliele, dopotutto', vai: 'ritorno', fatto: 'mugnaio.grato', reply: 'Rimetti il sacchetto sul focolare ed esci.' },
      ],
    },
    consegna: {
      prende: 'Dodici monete del mugnaio',
      dove: { porta: 'mercato' }, ore: 'giorno', proposito: 'Portare il denaro al mercante.',
      titolo: 'Il mercante',
      testo: 'Il mercante allunga la mano prima ancora che tu parli.',
      opzioni: [
        { text: 'Consegnare il denaro', minuti: 15, vai: 'riuscito', reply: 'Conta, sorride, ti passa la tua parte.' },
        { text: 'Tenere il denaro per te', effects: [{ type: 'oro', delta: 12 }, { type: 'onore', delta: -1 }], vai: 'fallito',
          reply: '«Il mugnaio non ha pagato», dici. Il mercante non ti crede, e lo dirà in giro.' },
        NON_ORA,
      ],
    },
    ritorno: {
      dove: { porta: 'mercato' }, ore: 'giorno', proposito: 'Tornare dal mercante.',
      titolo: 'Il mercante',
      testo: 'Il mercante guarda le tue mani vuote. «Allora?»',
      opzioni: [
        { text: 'Saldare tu il debito del mugnaio (12 oro)', minuti: 15,
          prereq: ctx => ctx.knight.oro >= 12, prereqLabel: '(servono 12 oro)',
          effects: [{ type: 'oro', delta: -12 }], vai: 'riuscito', ricompensa: { onore: 1, esperienza: 8 },
          reply: 'Il mercante intasca e scuote la testa. «Cavalieri.»' },
        { text: 'Dire la verità e chiedere pietà per lui', minuti: 15,
          caso: [{ p: 0.4, vai: 'riuscito', ricompensa: { onore: 1, esperienza: 6 }, reply: '«Più avanti, allora. Ma ci tornerete voi.»' },
                 // Fallire così non è del tutto perdere (segnalazione dell'utente): chi ha visto la scena se lo ricorda.
                 { p: 0.6, vai: 'fallito', ricompensa: { onore: 1, esperienza: 2, testo: 'Il mercante si tiene il suo credito. Al banco accanto, qualcuno ha sentito come hai parlato per il mugnaio.' },
                   reply: '«La pietà non paga i sacchi.» Ti volta le spalle.' }] },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 5, esperienza: 8 },
  fallimento: { testo: 'Il mercante si tiene il suo credito e cercherà qualcun altro per riscuoterlo.', esperienza: 2 },
});

// ─── Dopo l'investitura: tre erbe per il guaritore (passi in ordine libero) ───
Incarichi.registra({
  id: 'errante.erbe', fase: 'errante', titolo: 'Tre erbe per il guaritore', rischio: 2, perLuogo: true,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'guaritore', luogo: 'ovunque' }, chi: 'Il guaritore', prob: 0.5, durata: 4,
    testo: 'Il guaritore conta i vasetti vuoti con un dito. «Mi mancano tre cose: la radice amara che cresce nei boschi di giorno, il fiore pallido che si apre solo di notte, e il muschio della gora di un mulino. In qualunque ordine, ma entro quattro giorni: la febbre non aspetta.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di bottega', testo: 'Un guaritore cerca chi gli raccolga erbe fuori porta. Paga in monete, e in rimedi.',
      varianti: ['{Il guaritore|Un erborista} cerca chi gli raccolga erbe fuori porta. Paga in monete, e in rimedi.', '{Dal guaritore|Alla bottega delle erbe} servono braccia per la raccolta{ nei boschi attorno a {borgo}|}: paga anche in unguenti.'] },
  },
  scadenza: 4 * 24 * 60,
  inizio: ['radice', 'fiore', 'muschio', 'consegna'],
  tappe: {
    radice: {
      dove: { fuori: true, oltre: 900 }, ore: 'giorno', proposito: 'La radice amara, nei boschi, di giorno.',
      titolo: 'La radice amara',
      testo: 'Fra le felci, dove la terra è scura, spunta il ciuffo di foglie che il guaritore ti ha descritto. Bisogna scavare.',
      opzioni: [
        { text: 'Scavare con pazienza (2 ore)', minuti: 120, effects: [{ type: 'forza', delta: -6 }],
          caso: [{ p: 0.75, vai: 'chiusa', oggetto: 'Erbe per il guaritore', reply: 'La radice viene via intera, lunga come un dito.' },
                 { p: 0.25, vai: 'cinghiale', reply: 'Un grugnito alle tue spalle: non sei l\'unico che scava qui.' }] },
        NON_ORA,
      ],
    },
    cinghiale: {
      dove: { qui: true }, proposito: 'La radice amara, nei boschi, di giorno.',
      titolo: 'Il padrone del bosco',
      testo: 'Un cinghiale abbassa il muso, le zanne gialle, e raspa la terra.',
      opzioni: [
        { text: 'Tenere il terreno', combat: { enemy: 'bestie.cinghiale', vittoria: 'chiusa', stallo: 'chiusa', fuga: 'radice', resa: 'radice', altrimenti: 'fallito' } },
        { text: 'Lasciargli il posto e cercare altrove', minuti: 60, vai: 'radice' },
      ],
    },
    fiore: {
      dove: { fuori: true, oltre: 900 }, ore: 'notte', proposito: 'Il fiore pallido, all\'aperto, di notte.',
      titolo: 'Il fiore pallido',
      testo: 'Al buio, fra l\'erba alta, qualcosa di bianco si apre lentamente. Il fiore. Lì vicino, un fruscio.',
      opzioni: [
        { text: 'Coglierlo in fretta', minuti: 20, caso: [{ p: 0.6, vai: 'chiusa', oggetto: 'Erbe per il guaritore', reply: 'Lo avvolgi in un panno umido, come ti è stato detto.' },
          { p: 0.4, vai: 'lupi', reply: 'Il fruscio diventa un ringhio.' }] },
        { text: 'Aspettare immobile che il fruscio passi (1 ora)', minuti: 60, vai: 'chiusa', oggetto: 'Erbe per il guaritore', reply: 'Passa. Il fiore è tuo.' },
        NON_ORA,
      ],
    },
    lupi: {
      dove: { qui: true }, proposito: 'Il fiore pallido, all\'aperto, di notte.',
      titolo: 'Nel buio',
      testo: 'Un lupo, poi l\'ombra di un secondo dietro di lui.',
      opzioni: [
        { text: 'Difenderti', combat: { enemy: 'bestie.lupo', vittoria: 'chiusa', stallo: 'chiusa', fuga: 'fiore', resa: 'fiore', altrimenti: 'fallito' } },
        { text: 'Ritirarti piano, senza voltare le spalle', vai: 'fiore', reply: 'Ti lasciano andare. Il fiore resta lì.' },
      ],
    },
    muschio: {
      dove: { sito: ['mulino'], max: 12000 }, ore: 'giorno', proposito: 'Il muschio della gora, a un mulino.',
      titolo: 'La gora del mulino',
      testo: 'L\'acqua corre veloce sotto la ruota; sulle pietre del canale cresce un muschio verde scuro. Il mugnaio ti guarda dall\'uscio.',
      opzioni: [
        { text: 'Chiedere il permesso e raccoglierlo (1 ora)', minuti: 60, vai: 'chiusa', oggetto: 'Erbe per il guaritore', reply: 'Il mugnaio fa un cenno. Ti bagni fino alle ginocchia, ma il muschio è tuo.' },
        { text: 'Il mugnaio ti riconosce: lasciarti aiutare', serveFatto: 'mugnaio.grato', minuti: 20, effects: [{ type: 'salute', delta: 10 }],
          vai: 'chiusa', oggetto: 'Erbe per il guaritore', reply: 'Il mugnaio te lo raccoglie lui, e ti mette in mano una scodella di zuppa.' },
        NON_ORA,
      ],
    },
    consegna: {
      dove: { porta: 'guaritore' }, attende: ['radice', 'fiore', 'muschio'], proposito: 'Portare le tre erbe al guaritore.',
      titolo: 'Il guaritore',
      testo: 'Il guaritore annusa la radice, guarda il fiore controluce, spreme il muschio fra le dita. Annuisce.',
      opzioni: [
        { text: 'Consegnare le erbe', minuti: 15, vai: 'riuscito', reply: 'Monete, e un rotolo di bende pulite.' },
        { text: 'Chiedere, invece della paga, di curare chi non può pagare', minuti: 15, vai: 'riuscito',
          ricompensa: { onore: 1, esperienza: 8 }, reply: '«Ce ne sono tanti», dice. E sorride.' },
      ],
    },
  },
  ricompensa: { oro: 6, oggetto: 'Bende di lino', esperienza: 8 },
  fallimento: { testo: 'Le erbe non arriveranno in tempo.', esperienza: 2 },
});

// ─── Dopo l'investitura, lontano: la razzia (committente e rivale) ───────────
Incarichi.registra({
  id: 'errante.razzia', fase: 'errante', titolo: 'La razzia', rischio: 4, committente: 'casata',
  libro: { riuscito: 'Quando i razziatori di una casata nemica battevano le terre {A:di} attorno a {L}, fu {K} a cacciarli.',
    fallito: '{K} non riuscì a fermare le razzie nelle terre {A:di}, presso {L}.' },
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo', oltre: 8000 }, chi: 'Il castellano', prob: 0.5, durata: 3,
    testo: 'Il castellano della {casata} batte il pugno sul tavolo. «Uomini della {rivale} razziano le nostre terre. Ieri un villaggio qui attorno, domani chissà. Cacciali, e la {casata} saprà essere grata. Due giorni.»',
    accetta: 'Accettare', rifiuta: 'Non è la mia guerra',
    voce: { chi: 'Voce di guarnigione', testo: 'In un castello lontano cercano spade per cacciare i razziatori di una casata nemica.',
      varianti: ['In un castello {lontano|oltre i confini} cercano spade per cacciare i razziatori di una casata nemica.', '{Si dice che|Pare che} {un castellano|un signore} lontano paghi chi lo aiuta a ricacciare i razziatori {dai suoi villaggi|dalle sue terre}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'villaggio',
  tappe: {
    villaggio: {
      dove: { sito: ['villaggio', 'ovile'], entro: 9000 }, proposito: 'Cacciare i razziatori della {rivale} dal villaggio.',
      titolo: 'I razziatori',
      testo: 'Fumo da un fienile. Tre uomini con i colori della {rivale} caricano sacchi di grano su un carro, mentre gli abitanti guardano da lontano.',
      opzioni: [
        { text: 'Attaccarli', combat: { enemy: 'casata.soldato', vittoria: 'bottino', stallo: 'scappati', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Intimare in nome della {casata} di andarsene',
          caso: [{ p: 0.45, vai: 'scappati', reply: 'Si guardano, sputano per terra, e lasciano il carro.' },
                 { p: 0.55, vai: 'scontro', reply: '«E chi sei tu?» Uno sguaina la spada.' }] },
        { text: 'Aiutare gli abitanti a mettersi in salvo nel bosco', minuti: 90, vai: 'salvati',
          reply: 'Porti via vecchi e bambini mentre i razziatori finiscono il loro lavoro.' },
        NON_ORA,
      ],
    },
    scontro: {
      dove: { qui: true }, proposito: 'Cacciare i razziatori della {rivale}.',
      titolo: 'Lo scontro', testo: 'Gli altri due si fanno da parte: chi viene avanti porta speroni e una cotta lucida. Il loro capo è un cavaliere.',
      opzioni: [{ text: 'Battersi', combat: { enemy: 'casata.cavaliere', vittoria: 'bottino', stallo: 'scappati', fuga: 'fallito', altrimenti: 'fallito' } }],
    },
    bottino: {
      dove: { qui: true }, proposito: 'Cacciare i razziatori della {rivale}.',
      titolo: 'Il carro', testo: 'I razziatori fuggono a piedi. Sul carro: il grano del villaggio, e una cassetta chiusa con dentro monete.',
      opzioni: [
        { text: 'Rendere tutto agli abitanti', vai: 'ritorno', fatto: 'razzia.villaggio.grato', reply: 'Il capo del villaggio ti stringe le mani.' },
        { text: 'Rendere il grano e tenere la cassetta', effects: [{ type: 'oro', delta: 8 }, { type: 'onore', delta: -1 }], vai: 'ritorno' },
      ],
    },
    scappati: {
      dove: { qui: true }, proposito: 'Cacciare i razziatori della {rivale}.',
      titolo: 'Via', testo: 'I razziatori se ne vanno col carro mezzo vuoto. Il villaggio è salvo, il grano in parte perso.',
      opzioni: [{ text: 'Tornare dal castellano', vai: 'ritorno' }],
    },
    salvati: {
      dove: { qui: true }, proposito: 'Riferire al castellano.',
      titolo: 'Al sicuro', testo: 'Dal bosco guardate il fumo salire. Nessuno è morto; il grano è perso.',
      opzioni: [{ text: 'Tornare dal castellano', vai: 'riferire' }],
    },
    ritorno: {
      dove: { porta: 'palazzo' }, proposito: 'Riferire al castellano della {casata}.',
      titolo: 'Il castellano', testo: 'Il castellano ascolta in piedi. «Bene. La {rivale} imparerà.»',
      opzioni: [{ text: 'Ricevere la paga', minuti: 15, vai: 'riuscito' }, NON_ORA],
    },
    riferire: {
      dove: { porta: 'palazzo' }, proposito: 'Riferire al castellano della {casata}.',
      titolo: 'Il castellano', testo: '«Li hai lasciati fare?» Il castellano ti squadra. «Almeno la gente è viva.»',
      opzioni: [{ text: 'Accettare quello che offre', minuti: 15, vai: 'riuscito',
        ricompensa: { oro: 4, onore: 1, esperienza: 12, rep: { committente: 1 } } }, NON_ORA],
    },
  },
  ricompensa: { oro: 16, esperienza: 18, rep: { committente: 2, rivale: -2 } },
  fallimento: { testo: 'La {casata} non dimenticherà chi non ha mantenuto la parola.', esperienza: 4, rep: { committente: -1 } },
});

// ═══ Lotto 2: Veglia (docs/MISSIONI.md §3) ═════════════════════════════════════════════════════════════════════════
const _incSera = () => (typeof Calendar === 'undefined' || Calendar.indiceNelGiorno() >= 4);
const _incHaPane = ctx => ctx.knight.zaino.includes('Pane e formaggio');
const _incTogliPane = () => { const i = Knight.zaino.indexOf('Pane e formaggio'); if (i >= 0) Knight.zaino.splice(i, 1); };
const _incHaCarne = ctx => ctx.knight.zaino.includes('Carne secca e mele');
const _incTogliCarne = () => { const i = Knight.zaino.indexOf('Carne secca e mele'); if (i >= 0) Knight.zaino.splice(i, 1); };

// ─── La capra della contadina (bestia smarrita) ──────────────────────────────
Incarichi.registra({
  id: 'veglia.capra', fase: 'veglia', titolo: 'La capra scappata', rischio: 2,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato' }, chi: 'Una contadina',
    testo: 'Una contadina col fazzoletto in testa ti tira per la manica. «La mia capra, la bianca con la macchia nera: ha rotto la corda stamattina ed è scappata verso i campi. Me la riporti prima di domani sera? Ti do quello che ho.»',
    accetta: 'Andare a cercarla',
    voce: { chi: 'Voce di mercato', testo: 'Al mercato una contadina chiede a tutti della sua capra scappata.',
      varianti: ['{Al mercato|Fra i banchi} una contadina chiede a tutti della sua capra scappata.', 'Una contadina {di {villaggio}|del contado} va su e giù per il mercato: ha perso la capra, e {piange|impreca} a ogni banco.'] },
  },
  scadenza: 36 * 60,
  inizio: 'tracce',
  tappe: {
    tracce: {
      dove: { fuori: true, oltre: 500 }, ore: 'giorno', proposito: 'Ritrovare la capra bianca, nei campi fuori porta.',
      titolo: 'Le tracce',
      testo: 'Nel fango del fosso, impronte piccole e fitte. Più avanti, un ciuffo di pelo bianco impigliato nei rovi.',
      opzioni: [
        { text: 'Seguire le tracce (1 ora)', minuti: 60,
          caso: [{ p: 0.55, vai: 'trovata', reply: 'La trovi che bruca tranquilla dietro una siepe.' },
                 { p: 0.3, vai: 'rupe', reply: 'Le tracce salgono verso le rocce. Un belato, in alto.' },
                 { p: 0.15, vai: 'lupo', reply: 'Accanto alle impronte della capra, impronte più grandi.' }] },
        NON_ORA,
      ],
    },
    rupe: {
      dove: { qui: true }, proposito: 'Ritrovare la capra bianca.',
      titolo: 'Sulla cengia',
      testo: 'La capra è su una cengia di roccia, tre volte la tua altezza, e non sa più scendere. Bela, e guarda giù.',
      opzioni: [
        { text: 'Arrampicarti fino a lei',
          caso: [{ p: 0.7, vai: 'trovata', reply: 'Ti sbucci le mani, ma la porti giù in braccio.' },
                 { p: 0.3, vai: 'tracce', reply: 'Un appiglio cede. Cadi nei rovi, e la capra salta via da sola.' }],
          effects: [{ type: 'salute', delta: -6 }, { type: 'forza', delta: -8 }] },
        { text: 'Attirarla giù con un pezzo di pane', prereq: _incHaPane, prereqLabel: '(serve pane nello zaino)',
          effects: [_incTogliPane], vai: 'trovata', reply: 'La capra scende a salti, golosa, e si lascia prendere.' },
      ],
    },
    lupo: {
      dove: { qui: true }, proposito: 'Ritrovare la capra bianca.',
      titolo: 'Non sei il solo a cercarla',
      testo: 'Al margine del bosco un lupo magro ti fissa. La capra, dietro di lui, è immobile per la paura.',
      opzioni: [
        { text: 'Mettere in fuga il lupo', combat: { enemy: 'bestie.lupo', vittoria: 'trovata', stallo: 'trovata', fuga: 'tracce', resa: 'tracce', altrimenti: 'fallito' } },
        { text: 'Lasciar perdere: la capra è persa', vai: 'fallito', reply: 'Ti allontani piano. Alle tue spalle, un belato che si spegne.' },
      ],
    },
    trovata: {
      dove: { qui: true }, proposito: 'Riportare la capra alla contadina.',
      titolo: 'La capra', testo: 'La capra ti segue legata a una cinghia, docile ora che ha mangiato.',
      opzioni: [
        { text: 'Riportarla al borgo', vai: 'ritorno' },
        { text: 'Venderla al primo pastore che passa', effects: [{ type: 'oro', delta: 5 }, { type: 'onore', delta: -1 }], vai: 'fallito',
          fatto: 'capra.venduta', reply: 'Il pastore paga senza fare domande. La contadina non la rivedrà.' },
      ],
    },
    ritorno: {
      dove: { porta: 'mercato' }, ore: 'giorno', proposito: 'Riportare la capra alla contadina, al mercato.',
      titolo: 'La contadina', testo: 'La contadina abbraccia la capra prima di te.',
      opzioni: [
        { text: 'Restituirla', minuti: 15, vai: 'riuscito', reply: 'Quattro monete e una forma di formaggio, avvolta in una foglia.' },
        { text: 'Restituirla senza volere niente', minuti: 15, vai: 'riuscito', ricompensa: { onore: 1, esperienza: 3, oggetto: 'Pane e formaggio' },
          reply: 'Insiste almeno col formaggio, e non puoi dirle di no.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 4, oggetto: 'Pane e formaggio', esperienza: 3 },
  fallimento: { testo: 'La capra non tornerà a casa.', esperienza: 1 },
});

// ─── La lettera del cappellano (messaggio, con un guado) ────────────────────
/** Il corso d'acqua di un guado (ist.acqua.luce, m): fosso, torrente o fiume. */
const _corsoDAcqua = (ist) => { const l = ist && ist.acqua ? ist.acqua.luce : 0; return l > 25 ? 'fiume' : l > 8 ? 'torrente' : 'fosso'; };
Incarichi.registra({
  id: 'veglia.lettera', fase: 'veglia', titolo: 'La lettera del cappellano', rischio: 1,
  oggetto: 'Lettera del cappellano',                       // nello zaino finché l'incarico è aperto (js/incarichi.js, _oggetto)
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'cappella' }, chi: 'Il cappellano',
    testo: 'Il cappellano ti porge una lettera chiusa con la cera. «Per il prete del villaggio più vicino, o per i fratelli dell\'ospizio sul passo, se ti viene più comodo. Attendi la risposta e riportamela. Non aprirla: è roba di Dio, e di chi la scrive.»',
    accetta: 'Prendere la lettera',
    voce: { chi: 'Voce di sagrestia', testo: 'Il cappellano cerca un ragazzo fidato per portare una lettera fuori dal borgo.',
      varianti: ['{In sagrestia|Alla cappella} {serve|cercano} qualcuno {di fiducia|che non chiacchieri} per una lettera da portare fuori {da {borgo}|dalle mura}.'] },
  },
  scadenza: 2 * 24 * 60,
  // Segnalazione dell'utente (12/12/2026): andato alla pieve del villaggio, non succedeva nulla. Il guado era un passo
  // obbligato e, dopo #576, solo vicino a un fiume (se la strada non ne passa nessuno la consegna non si apriva più); la
  // meta era una sola (l'ospizio, se c'era entro 6 km, anche quando il testo lasciava scegliere la pieve). Ora: il guado
  // è un ostacolo che può capitare per strada (nascosto nei Propositi); le mete sono due, a scelta, e una chiude l'altra:
  // l'ospizio sul passo (se c'è e non è lontano) e la pieve del villaggio più vicino che ne ha una (servizio 'cappella').
  inizio: ['guado', 'ospizio', 'pieve'],
  // Salvataggi di prima: la vecchia tappa 'destinatario' (con la sua meta) diventa la pieve; dal vecchio guado si apre la
  // consegna (alla pieve, e all'ospizio se c'è la sua meta).
  rinominate: { destinatario: { tappa: 'pieve' }, guado: { tappa: 'guado', apre: ['pieve', 'ospizio'] } },
  tappe: {
    guado: {
      dove: { fuori: true, oltre: 900, fiume: true }, nascosta: true, proposito: 'Portare la lettera del cappellano.',
      // Si apre solo sulla strada, davanti all'acqua da attraversare verso la meta (Incarichi.guadoDavanti): ist.acqua dice
      // se lì la strada ha un ponte o un guado e quanto è largo il corso (fosso, torrente, fiume).
      titolo: (ist) => (ist && ist.acqua && ist.acqua.ponte ? 'Il ponte sul ' : 'Il guado sul ') + _corsoDAcqua(ist),
      testo: (ist) => (ist && ist.acqua && ist.acqua.ponte
        ? 'La piena della notte ha portato via le assi di mezzo del ponte sul ' + _corsoDAcqua(ist) + ': restano le travi, e sotto l\'acqua torbida corre veloce.'
        : 'Il guado sul ' + _corsoDAcqua(ist) + ' è gonfio per la piena: l\'acqua è torbida e corre veloce, alta fino alla vita.'),
      opzioni: [
        { text: 'Attraversare tenendo la lettera sopra la testa', effects: [{ type: 'forza', delta: -10 }, { type: 'attraversa' }],
          caso: [{ p: 0.75, vai: 'chiusa', reply: 'L\'acqua gelida ti toglie il fiato, ma la lettera resta asciutta.' },
                 { p: 0.25, vai: 'chiusa', reply: 'Scivoli e finisci sotto. Ti rialzi tossendo: la cera ha retto.' }] },
        { text: 'Risalire la riva fino a un passaggio sicuro (2 ore)', minuti: 120, effects: [{ type: 'attraversa' }], vai: 'chiusa', reply: 'Un tronco di traverso, più a monte. Lungo, ma asciutto.' },
        NON_ORA,
      ],
    },
    ospizio: {
      dove: { sito: ['ospizio'], entro: 8000, max: 8000, facoltativa: true, alternativa: true }, chiude: ['pieve', 'guado'],
      proposito: 'Consegnare la lettera ai fratelli dell\'ospizio sul passo, e attendere la risposta.',
      titolo: 'La lettera arriva',
      testo: 'Un frate dell\'ospizio rompe il sigillo, legge due volte, si fa pensieroso. «Aspetta qui. Scrivo la risposta.»',
      opzioni: [
        { text: 'Aspettare la risposta (1 ora)', minuti: 60, vai: 'risposta' },
        NON_ORA,
      ],
    },
    pieve: {
      dove: { sito: ['villaggio'], servizio: 'cappella', preferito: true, entro: 8000, max: 8000, facoltativa: true, alternativa: true }, chiude: ['ospizio', 'guado'],
      proposito: 'Consegnare la lettera al prete del villaggio, e attendere la risposta.',
      titolo: 'La lettera arriva',
      // Villaggio senza cappella (legame.senzaServizio): il prete c'è, ma gira le case; nessuna chiesa nominata.
      testo: (ist) => (ist && ist.legami && ist.legami.pieve && ist.legami.pieve.senzaServizio
        ? 'Il prete qui non ha una chiesa: dice messa nelle case e gira i casolari. Lo trovi seduto davanti alla casa più grande, il breviario sulle ginocchia. Rompe il sigillo, legge due volte. «Aspetta qui. Scrivo la risposta.»'
        : 'Il prete della pieve rompe il sigillo, legge due volte, si fa pensieroso. «Aspetta qui. Scrivo la risposta.»'),
      opzioni: [
        { text: 'Aspettare la risposta (1 ora)', minuti: 60, vai: 'risposta' },
        NON_ORA,
      ],
    },
    risposta: {
      prende: 'Risposta per il cappellano',
      dove: { qui: true }, proposito: 'Riportare la risposta al cappellano.',
      titolo: 'La risposta', testo: 'Ti consegna un foglio piegato e sigillato in fretta. La cera è ancora tiepida, e cede appena la tocchi.',
      opzioni: [
        { text: 'Rimetterla nella camicia e ripartire', vai: 'ritorno' },
        { text: 'Leggerla, già che il sigillo cede', vai: 'ritorno', fatto: 'lettera.letta',
          reply: 'Parla di un debito della casata con il monastero, e di un nome che non conosci. Richiudi come puoi.' },
      ],
    },
    ritorno: {
      dove: { porta: 'cappella' }, proposito: 'Riportare la risposta al cappellano.',
      titolo: 'Il cappellano', testo: 'Il cappellano prende il foglio e guarda il sigillo a lungo, prima di aprirlo.',
      opzioni: [
        { text: 'Consegnare la risposta', minuti: 15, vai: 'riuscito', reply: 'Annuisce. Otto monete dalla cassetta delle offerte.' },
        { text: 'Confessare di averla letta', serveFatto: 'lettera.letta', minuti: 30, vai: 'riuscito',
          ricompensa: { oro: 4, onore: 1, esperienza: 5 }, reply: 'Il cappellano sospira. «Almeno sei onesto. Tieni la bocca chiusa, e quattro monete.»' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 8, esperienza: 4 },
  fallimento: { testo: 'La lettera non avrà risposta.', esperienza: 1 },
});

// ─── La rissa in taverna (guai di sera) ─────────────────────────────────────
Incarichi.registra({
  id: 'veglia.rissa', fase: 'veglia', titolo: 'Una sera agitata', rischio: 2,
  requisiti: () => _incSera(),
  offerta: {
    dove: { porta: 'taverna' }, chi: "L'oste",
    testo: 'L\'oste ti fa cenno dal bancone, preoccupato. «Due carrettieri hanno bevuto troppo e si guardano storto. Se scoppia una rissa mi rompono mezza taverna. Resta qui stasera e tieni d\'occhio la sala: ti pago la serata.»',
    accetta: 'Restare a sorvegliare',
  },
  scadenza: 8 * 60,
  inizio: 'sala',
  tappe: {
    sala: {
      dove: { porta: 'taverna' }, ore: 'sera', proposito: 'Tenere la pace in taverna, stasera.',
      titolo: 'La sala', testo: 'Un boccale vola, una panca si rovescia. I due carrettieri sono in piedi, pugni stretti, e la sala fa cerchio.',
      opzioni: [
        { text: 'Mettersi in mezzo a mani nude', combat: { enemy: 'popolo.avventori', vittoria: 'calma', stallo: 'calma', fuga: 'fallito', resa: 'fallito', altrimenti: 'fallito' } },
        { text: 'Parlare forte e calmare gli animi',
          caso: [{ p: 0.5, vai: 'calma', reply: 'Una battuta al momento giusto, e la sala ride. I pugni si aprono.' },
                 { p: 0.5, vai: 'scontro', reply: 'Uno dei due ti spinge: «E tu chi sei?»' }] },
        { text: 'Offrire un giro a tutti (2 oro)', prereq: ctx => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)',
          effects: [{ type: 'oro', delta: -2 }], vai: 'calma', reply: 'Il vino nuovo mette d\'accordo tutti, almeno per ora.' },
      ],
    },
    scontro: {
      dove: { qui: true }, proposito: 'Tenere la pace in taverna, stasera.',
      titolo: 'Pugni', testo: 'Adesso ce l\'hanno con te, tutti e due.',
      opzioni: [{ text: 'Difenderti', combat: { enemy: 'popolo.avventori', vittoria: 'calma', stallo: 'calma', fuga: 'fallito', resa: 'fallito', altrimenti: 'fallito' } }],
    },
    calma: {
      dove: { qui: true }, proposito: 'Tenere la pace in taverna, stasera.',
      titolo: 'La quiete', testo: 'I carrettieri dormono sul tavolo, la sala si svuota. L\'oste conta i boccali: non ne manca nessuno.',
      opzioni: [
        { text: 'Prendere la paga', minuti: 120, vai: 'riuscito', reply: 'Sei monete e una scodella di zuppa avanzata.' },
        { text: 'Chiedere invece un posto per la notte', minuti: 60, vai: 'riuscito', ricompensa: { oro: 2, esperienza: 3 },
          effects: [ctx => { if (ctx.dormi) ctx.log(ctx.dormi({ dove: 'in taverna', forza: 15, salute: 10 })); }],
          reply: 'L\'oste ti dà il pagliericcio buono, quello vicino al camino.' },
      ],
    },
  },
  ricompensa: { oro: 6, esperienza: 3 },
  fallimento: { testo: 'La taverna è a soqquadro, e l\'oste non è contento.', esperienza: 1 },
});

// ─── Il borsellino del mercante (ricerca fra le porte, passi in ordine libero) ──
Incarichi.registra({
  id: 'veglia.borsellino', fase: 'veglia', titolo: 'Il borsellino sparito', rischio: 2,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato' }, chi: 'Un mercante',
    testo: 'Un mercante di stoffe si batte le tasche per la terza volta. «Il borsellino! Era qui un\'ora fa. Tu conosci il borgo, ragazzo: chiedi in giro, alla stalla, alla taverna, alla cappella. Chi l\'ha preso è ancora qui, ne sono sicuro.»',
    accetta: 'Chiedere in giro',
  },
  scadenza: 24 * 60,
  inizio: ['stalla', 'taverna', 'cappella', 'accusa'],
  tappe: {
    stalla: {
      dove: { porta: 'stalla' }, ore: 'giorno', proposito: 'Chiedere alla stalla.',
      titolo: 'Lo stalliere', testo: 'Lo stalliere si gratta la testa. «Poco fa un uomo col mantello grigio da pellegrino è uscito di corsa dal mercato. Non aveva l\'aria di uno che prega.»',
      opzioni: [{ text: 'Ringraziare e andare', minuti: 15, vai: 'chiusa' }, NON_ORA],
    },
    taverna: {
      dove: { porta: 'taverna' }, proposito: 'Chiedere alla taverna.',
      titolo: "L'oste", testo: 'L\'oste ride. «Il garzone di stalla ha pagato in monete? Sì: gliele ho date io ieri sera, per il fieno. Non è lui il tuo uomo.»',
      opzioni: [{ text: 'Ringraziare e andare', minuti: 15, vai: 'chiusa' }, NON_ORA],
    },
    cappella: {
      dove: { porta: 'cappella' }, proposito: 'Chiedere alla cappella.',
      titolo: 'Il cappellano', testo: 'Il cappellano abbassa la voce. «Un pellegrino ha dormito qui stanotte, senza lasciare offerta. Ha detto che partirà domattina. È ancora in fondo alla navata.»',
      opzioni: [{ text: 'Ringraziare e andare', minuti: 15, vai: 'chiusa' }, NON_ORA],
    },
    accusa: {
      dove: { porta: 'mercato' }, attende: ['stalla', 'taverna', 'cappella'], ore: 'giorno', proposito: 'Dire al mercante chi ha preso il borsellino.',
      titolo: 'Il mercante', testo: 'Il mercante ti aspetta a braccia conserte. «Allora? Chi è stato?»',
      opzioni: [
        { text: 'Il garzone della stalla, che ha speso monete', vai: 'fallito', effects: [{ type: 'onore', delta: -1 }],
          reply: 'Il mercante va a prendersela con un ragazzo innocente. Te ne accorgi troppo tardi.' },
        { text: 'Il pellegrino che dorme in cappella', vai: 'pellegrino' },
        { text: 'Non lo so', vai: 'fallito', reply: 'Il mercante sbuffa e torna alle sue stoffe.' },
      ],
    },
    pellegrino: {
      dove: { porta: 'cappella' }, proposito: 'Trovare il pellegrino in cappella.',
      titolo: 'Il pellegrino', testo: 'In fondo alla navata un uomo magro col mantello grigio stringe qualcosa sotto la tonaca. Quando ti vede, impallidisce.',
      opzioni: [
        { text: 'Pretendere il borsellino',
          caso: [{ p: 0.65, vai: 'restituito', reply: 'Te lo porge con le mani che tremano.' },
                 { p: 0.35, vai: 'fuga', reply: 'Ti spinge e corre verso la porta.' }] },
        { text: 'Chiedergli perché l\'ha fatto', minuti: 20, vai: 'pieta' },
        NON_ORA,
      ],
    },
    fuga: {
      dove: { qui: true }, proposito: 'Fermare il pellegrino.',
      titolo: 'Sulla soglia', testo: 'Lo raggiungi sulla soglia. Ha un coltellino in mano, e paura negli occhi.',
      opzioni: [{ text: 'Fermarlo', combat: { enemy: 'banditi.ladro', vittoria: 'restituito', stallo: 'fallito', fuga: 'fallito', resa: 'fallito', altrimenti: 'fallito' } }],
    },
    pieta: {
      dove: { qui: true }, proposito: 'Decidere del pellegrino.',
      titolo: 'Il pellegrino', testo: '«Ho una figlia malata a tre giorni di cammino. Il mercante ne ha tanti, di borsellini.» Te lo porge lo stesso.',
      opzioni: [
        { text: 'Riportare il borsellino al mercante', vai: 'restituito' },
        { text: 'Lasciargli qualche moneta del borsellino, e riportare il resto', vai: 'restituito', fatto: 'pellegrino.aiutato',
          reply: 'Il pellegrino ti benedice. Il mercante non conterà mai le monete, spera.' },
      ],
    },
    restituito: {
      prende: 'Borsellino del mercante',
      dove: { porta: 'mercato' }, proposito: 'Riportare il borsellino al mercante.',
      titolo: 'Il mercante', testo: 'Il mercante soppesa il borsellino e lo apre.',
      opzioni: [
        { text: 'Consegnarlo', minuti: 15, vai: 'riuscito', reply: 'Conta, sorride, ti lancia sei monete.' },
        { text: 'Consegnarlo e chiedere clemenza per il pellegrino', serveFatto: 'pellegrino.aiutato', minuti: 15, vai: 'riuscito',
          ricompensa: { oro: 2, onore: 1, esperienza: 5 }, reply: '«Manca qualcosa», borbotta. Poi guarda te, e lascia perdere.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 6, esperienza: 4 },
  fallimento: { testo: 'Il borsellino non tornerà al mercante.', esperienza: 1 },
});

// ─── I fuochi sulla collina (guai di notte, da scudiero) ────────────────────
Incarichi.registra({
  id: 'veglia.fuochi', fase: 'veglia', titolo: 'Fuochi sulla collina', rischio: 3, scudiero: true,
  requisiti: ctx => ctx.knight.rango !== 'garzone' && _giorno(),
  offerta: {
    dove: { porta: 'saladarmi' }, chi: "Il maestro d'armi",
    testo: 'Il maestro d\'armi ti prende da parte. «Da due notti le sentinelle vedono fuochi sulla collina. Briganti, carbonai o peggio. Va\' a vedere stanotte, scudiero, e torna a dirmelo domattina. Se sono briganti, non fare l\'eroe da solo.»',
    accetta: 'Andare a vedere',
    voce: { chi: 'Voce di cortile', testo: 'Le sentinelle parlano di fuochi notturni sulle colline attorno al borgo.',
      varianti: ['{Di notte|Dalle mura} {le sentinelle|le guardie} vedono fuochi sulle colline{ attorno a {borgo}|}, e nessuno sa chi li accende.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'fuochi',
  tappe: {
    fuochi: {
      dove: { fuori: true, oltre: 1500 }, ore: 'notte', proposito: 'Scoprire chi accende i fuochi sulla collina, di notte.',
      titolo: 'La luce fra gli alberi', testo: 'Una luce rossastra tremola fra i tronchi. Odore di fumo e di carne arrostita. Voci basse.',
      opzioni: [
        { text: 'Avvicinarti strisciando', minuti: 30,
          caso: [{ p: 0.5, vai: 'briganti', reply: 'Armi appoggiate agli alberi, un sacco di refurtiva: briganti.' },
                 { p: 0.5, vai: 'carbonai', reply: 'Facce nere di fuliggine e una carbonaia che fuma: carbonai.' }] },
        { text: 'Guardare da lontano e tornare a riferire', minuti: 30, vai: 'riferire', reply: 'Conti le ombre: tre, forse quattro. Non sai di più.' },
        NON_ORA,
      ],
    },
    briganti: {
      dove: { qui: true }, proposito: 'Scoprire chi accende i fuochi sulla collina.',
      titolo: 'Briganti', testo: 'Uno di loro si alza a pisciare e viene proprio verso di te, la scure in mano.',
      opzioni: [
        { text: 'Colpirlo per primo', combat: { enemy: 'banditi.predone', vittoria: 'vinto', stallo: 'riferire', fuga: 'riferire', altrimenti: 'fallito' } },
        { text: 'Ritirarti senza farti vedere',
          caso: [{ p: 0.7, vai: 'riferire', reply: 'Non ti ha visto. Torni indietro col cuore in gola.' },
                 { p: 0.3, vai: 'inseguito', reply: 'Un ramo si spezza sotto il tuo piede. «Chi va là?»' }] },
      ],
    },
    inseguito: {
      dove: { qui: true }, proposito: 'Tornare vivo al borgo.',
      titolo: 'Inseguito', testo: 'Uno ti corre dietro nel buio, imprecando.',
      opzioni: [{ text: 'Voltarti e affrontarlo', combat: { enemy: 'banditi.predone', vittoria: 'vinto', stallo: 'riferire', fuga: 'riferire', altrimenti: 'fallito' } }],
    },
    carbonai: {
      dove: { qui: true }, proposito: 'Scoprire chi accende i fuochi sulla collina.',
      titolo: 'Carbonai', testo: 'Il più vecchio ti fa segno di avvicinarti al fuoco. «Lavoriamo di notte perché la carbonaia non dorme. Siediti, ragazzo.»',
      opzioni: [
        { text: 'Scaldarti al loro fuoco e mangiare con loro (1 ora)', minuti: 60, effects: [{ type: 'forza', delta: 10 }], vai: 'riferire',
          fatto: 'carbonai.amici', reply: 'Pane duro, salsiccia, e storie di lupi grandi come vitelli.' },
        { text: 'Ringraziare e tornare indietro', vai: 'riferire' },
      ],
    },
    vinto: {
      dove: { qui: true }, proposito: 'Riferire al maestro d\'armi.',
      titolo: 'Dopo lo scontro', testo: 'Il brigante scappa urlando verso i suoi. Nel buio senti il campo che si sveglia, poi che fugge.',
      opzioni: [{ text: 'Tornare al borgo prima che ci ripensino', vai: 'riferireVinto' }],
    },
    riferire: {
      dove: { porta: 'saladarmi' }, ore: 'giorno', proposito: 'Riferire al maestro d\'armi.',
      titolo: "Il maestro d'armi", testo: 'Il maestro ascolta senza interromperti.',
      opzioni: [{ text: 'Raccontare ciò che hai visto', minuti: 20, vai: 'riuscito', reply: '«Bene. Occhi buoni valgono quanto una buona lama.»' }, NON_ORA],
    },
    riferireVinto: {
      dove: { porta: 'saladarmi' }, ore: 'giorno', proposito: 'Riferire al maestro d\'armi.',
      titolo: "Il maestro d'armi", testo: 'Il maestro guarda le tue nocche sbucciate, poi te.',
      opzioni: [{ text: 'Raccontare lo scontro', minuti: 20, vai: 'riuscito', ricompensa: { oro: 8, onore: 1, esperienza: 8 },
        reply: '«Ti avevo detto di non fare l\'eroe.» Ma sorride, e ti mette in mano otto monete.' }, NON_ORA],
    },
  },
  ricompensa: { oro: 5, esperienza: 5 },
  fallimento: { testo: 'Dei fuochi sulla collina non saprai altro.', esperienza: 1 },
});

// ─── Veglia, il paniere allargato (cardine, 21/12/2026: «sempre gli stessi incarichi»; docs/MISSIONI.md) ─────────
// Altri dodici incarichi del borgo di partenza, 4–5 per porta: a ogni Storia se ne pescano 1–2 per porta dal seme del
// mondo (Incarichi.nelPaniere). `scudiero: true`: solo da scudiero (anche requisiti), e mai l'unico della sua porta.

// Mercato: la bilancia truccata (piccolo mistero, senza scontri)
Incarichi.registra({
  id: 'veglia.bilancia', fase: 'veglia', titolo: 'La bilancia del sale', rischio: 1,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato' }, chi: 'Il venditore di sale',
    testo: "Il venditore di sale ti parla senza alzare gli occhi dal banco. «Da una settimana i clienti mi dicono che il mio sale pesa meno di quello del banco in fondo. Io peso giusto. Qualcuno mi fa il gioco sporco. Scopri chi, e ti pago.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di mercato', testo: 'Al mercato c\'è chi giura che una bilancia pesa storto.',
      varianti: ['{Al mercato|Fra i banchi} c\'è chi giura che {una bilancia|un piatto} pesa storto{, e non si sa di chi|}.', 'Il venditore di sale {di {borgo}|} perde clienti e non sa perché.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'banchi',
  tappe: {
    banchi: {
      dove: { porta: 'mercato' }, ore: 'giorno', proposito: 'Scoprire chi trucca il peso del sale.',
      titolo: 'Fra i banchi',
      testo: 'Il mercato è pieno di gente e di voci. Due banchi di sale, uno vicino all\'altro; un garzone va e viene fra i due con un sacchetto sotto il braccio.',
      opzioni: [
        { text: 'Restare a guardare il garzone (1 ora)', minuti: 60,
          caso: [{ p: 0.7, vai: 'garzone', reply: 'Alla terza volta lo vedi: passando dietro il banco del tuo uomo, sfiora il piatto della bilancia.' },
                 { p: 0.3, vai: 'nulla', reply: 'Il garzone si accorge di te e non si fa più vedere.' }] },
        { text: 'Comprare un pugno di sale ai due banchi e pesarlo dal fabbro', minuti: 40, effects: [{ type: 'oro', delta: -1 }], vai: 'peso',
          reply: 'Il fabbro mette i due sacchetti sulla sua stadera e fischia.' },
        { text: 'Accusare subito il banco in fondo, davanti a tutti', vai: 'fallito',
          reply: 'Il venditore del banco in fondo ti ride in faccia, e la gente ride con lui.' },
        NON_ORA,
      ],
    },
    peso: {
      dove: { qui: true }, proposito: 'Scoprire chi trucca il peso del sale.',
      titolo: 'La stadera', testo: '«Il sale del tuo uomo pesa giusto», dice il fabbro. «È la sua bilancia che mente: sotto il piatto c\'è un grumo di cera.»',
      opzioni: [
        { text: 'Tornare dal venditore di sale con la prova', vai: 'garzone' },
      ],
    },
    nulla: {
      dove: { qui: true }, proposito: 'Scoprire chi trucca il peso del sale.',
      titolo: 'Nessuna prova', testo: 'Senza il garzone, non hai niente in mano. Il venditore di sale ti guarda, speranzoso.',
      opzioni: [
        { text: 'Raccontare quel poco che hai visto', vai: 'fallito', reply: '«Un garzone? Ce ne sono cento.» Sospira.' },
        { text: 'Pesare il sale dal fabbro, almeno', minuti: 40, effects: [{ type: 'oro', delta: -1 }], vai: 'peso' },
      ],
    },
    garzone: {
      dove: { porta: 'mercato' }, ore: 'giorno', proposito: 'Dire al venditore di sale chi gli trucca la bilancia.',
      titolo: 'Il venditore di sale', testo: 'Il venditore di sale ascolta, poi raschia la cera da sotto il piatto con l\'unghia. Il garzone, al banco in fondo, è sparito.',
      opzioni: [
        { text: 'Lasciare che se la sbrighi lui con il vicino', minuti: 15, vai: 'riuscito', reply: 'Quattro monete, e una manciata di sale «per la minestra».' },
        { text: 'Andare insieme dal banco in fondo e farlo restituire', minuti: 30, vai: 'riuscito', ricompensa: { oro: 5, esperienza: 5 },
          reply: 'Il vicino restituisce il dovuto a denti stretti. Il venditore ti dà cinque monete.' },
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 4 },
  fallimento: { testo: 'Il venditore di sale continua a perdere clienti.', esperienza: 1 },
});

// Mercato: il cesto di mele per il casale (consegna)
Incarichi.registra({
  id: 'veglia.mele', fase: 'veglia', titolo: 'Il cesto di mele', rischio: 1,
  oggetto: 'Cesto di mele',
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato' }, chi: 'La fruttivendola',
    testo: "La fruttivendola ti mette davanti un cesto colmo. «Le ha ordinate la padrona del casale qui fuori, per la festa di sua figlia. Io non posso lasciare il banco. Portagliele oggi, e intere: le conta, quella.»",
    accetta: 'Prendere il cesto',
    voce: { chi: 'Voce di mercato', testo: 'La fruttivendola cerca qualcuno che porti un cesto fuori porta.',
      varianti: ['La fruttivendola {cerca|ha bisogno di} {qualcuno|un paio di braccia} per portare un cesto fuori porta.'] },
  },
  scadenza: 24 * 60,
  inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 400 }, proposito: 'Portare il cesto di mele al casale.',
      titolo: 'Sulla strada', testo: 'Tre ragazzini ti seguono da un po\', a distanza. Il più grande si fa avanti e allunga la mano verso il cesto. «Una sola, cavaliere. Per uno.»',
      opzioni: [
        { text: 'Dargliene una a testa', vai: 'casale', fatto: 'ragazzi.mele', reply: 'Spariscono nei campi ridendo. Il cesto è un po\' meno colmo.' },
        { text: 'Mandarli via e tirare dritto', vai: 'casale' },
        { text: 'Posare il cesto e rincorrerli', caso: [{ p: 0.6, vai: 'casale', reply: 'Scappano senza toccare niente. Torni al cesto col fiatone.' },
          { p: 0.4, vai: 'fallito', reply: 'Mentre corri dietro a due, il terzo si porta via il cesto.' }] },
      ],
    },
    casale: {
      dove: { sito: ['casale', 'villaggio'], entro: 4000 }, ore: 'giorno', proposito: 'Portare il cesto di mele al casale.',
      titolo: 'Il casale', testo: 'Nel cortile del casale appendono ghirlande. La padrona ti vede col cesto e si asciuga le mani nel grembiule.',
      opzioni: [
        { text: 'Consegnare il cesto', minuti: 15, vai: 'riuscito', reply: 'Conta le mele una per una, poi ti paga e ti dà un pezzo di focaccia.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 3, esperienza: 3 },
  fallimento: { testo: 'La festa del casale sarà senza mele.', esperienza: 1 },
});

// Mercato: la notte sotto la loggia (guai notturni)
Incarichi.registra({
  id: 'veglia.loggia', fase: 'veglia', titolo: 'Il carro sotto la loggia', rischio: 2,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato' }, chi: 'Un mercante di panni',
    testo: "Un mercante di panni, forestiero, tiene d'occhio il suo carro come una chioccia. «Riparto domattina presto. Stanotte il carro dorme sotto la loggia, e io non mi fido di questo borgo. Veglialo tu fino al mattino.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di mercato', testo: 'Un mercante forestiero cerca chi gli vegli il carro di notte.',
      varianti: ['Un mercante {forestiero|di passaggio} cerca chi gli vegli il carro {di notte|fino all\'alba}.'] },
  },
  scadenza: 24 * 60,
  inizio: 'notte',
  tappe: {
    notte: {
      dove: { porta: 'mercato' }, ore: 'notte', proposito: 'Vegliare il carro del mercante sotto la loggia.',
      titolo: 'Sotto la loggia', testo: 'La piazza è vuota. Il carro è coperto da un telo legato stretto; il mercante russa nella locanda di fronte.',
      opzioni: [
        { text: 'Sedersi sul timone e vegliare', minuti: 180,
          caso: [{ p: 0.5, vai: 'ladro' }, { p: 0.5, vai: 'alba', reply: 'Un gatto, una ronda che passa, il vento nel telo. Nient\'altro.' }] },
        { text: 'Nascondersi nell\'ombra di una colonna', minuti: 180,
          caso: [{ p: 0.6, vai: 'sorpresa' }, { p: 0.4, vai: 'alba', reply: 'Nessuno si avvicina al carro. Le gambe ti fanno male.' }] },
        { text: 'Dormire sotto il carro', minuti: 300,
          caso: [{ p: 0.5, vai: 'alba', reply: 'Al mattino il telo è intatto. Fortuna.' }, { p: 0.5, vai: 'fallito', reply: 'Al risveglio il telo è tagliato e manca una pezza di panno buono.' }] },
        NON_ORA,
      ],
    },
    ladro: {
      dove: { qui: true }, proposito: 'Vegliare il carro del mercante.',
      titolo: 'Un coltello nel telo', testo: 'Una figura sbuca dal vicolo e taglia la corda del telo, senza fretta, come se sapesse che sei lì.',
      opzioni: [
        { text: 'Affrontarlo', combat: { enemy: 'banditi.ladro', vittoria: 'alba', stallo: 'alba', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Gridare per svegliare la locanda', caso: [{ p: 0.6, vai: 'alba', reply: 'Si accendono due finestre. Il ladro sparisce.' },
          { p: 0.4, vai: 'fallito', reply: 'Prima che qualcuno si affacci, è già lontano con una pezza sotto il braccio.' }] },
      ],
    },
    sorpresa: {
      dove: { qui: true }, proposito: 'Vegliare il carro del mercante.',
      titolo: 'Dall\'ombra', testo: 'Il ladro non ti ha visto. È a un passo dal carro, di schiena, col coltello in mano.',
      opzioni: [
        { text: 'Saltargli addosso', caso: [{ p: 0.75, vai: 'alba', reply: 'Lo butti a terra; il coltello rotola via e lui scappa scalzo.' },
          { p: 0.25, vai: 'ladro', reply: 'Si gira all\'ultimo momento.' }] },
        { text: 'Lasciarlo fare e seguirlo fino al suo covo', minuti: 60, vai: 'fallito', reply: 'Lo perdi fra i vicoli, e con lui la pezza di panno.' },
      ],
    },
    alba: {
      dove: { qui: true }, proposito: 'Vegliare il carro del mercante.',
      titolo: 'L\'alba', testo: 'Il mercante esce dalla locanda stiracchiandosi, conta le pezze e annuisce.',
      opzioni: [{ text: 'Prendere la paga', minuti: 30, vai: 'riuscito', reply: 'Sei monete, e la promessa di salutarti se ripassa.' }],
    },
  },
  ricompensa: { oro: 6, esperienza: 6 },
  fallimento: { testo: 'Il mercante riparte con un carro più leggero, e una pessima idea del borgo.', esperienza: 2 },
});

// Taverna: il forestiero che non parla (piccolo mistero)
Incarichi.registra({
  id: 'veglia.forestiero', fase: 'veglia', titolo: 'Il forestiero muto', rischio: 1,
  requisiti: () => _incSera(),
  offerta: {
    dove: { porta: 'taverna' }, chi: "L'oste",
    testo: "L'oste indica con il mento l'angolo della sala. «Quello è qui da tre giorni. Paga, mangia, non dice una parola. Né il nome, né da dove viene. Mi fa paura. Scopri chi è, prima che lo scopra il castellano.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di taverna', testo: 'Alla taverna c\'è un forestiero che non ha detto una parola in tre giorni.',
      varianti: ['{Alla taverna|Dall\'oste} c\'è un forestiero che non {apre bocca|ha detto il suo nome} da tre giorni.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'sala',
  tappe: {
    sala: {
      dove: { porta: 'taverna' }, ore: 'sera', proposito: 'Scoprire chi è il forestiero della taverna.',
      titolo: 'L\'angolo della sala', testo: 'Il forestiero ha le mani di chi lavora la pietra, un mantello buono ma consumato, e una ciotola vuota davanti.',
      opzioni: [
        { text: 'Sedersi al suo tavolo e offrirgli da bere', minuti: 30, effects: [{ type: 'oro', delta: -1 }],
          caso: [{ p: 0.6, vai: 'segni', reply: 'Beve, e per la prima volta ti guarda. Poi traccia un segno sul tavolo con il dito bagnato.' },
                 { p: 0.4, vai: 'sguardo', reply: 'Spinge via il boccale e si alza.' }] },
        { text: 'Frugare nella sua bisaccia mentre esce', vai: 'bisaccia' },
        NON_ORA,
      ],
    },
    sguardo: {
      dove: { qui: true }, proposito: 'Scoprire chi è il forestiero della taverna.',
      titolo: 'Sulla soglia', testo: 'Il forestiero si ferma sulla soglia, ti fissa, e si tocca la gola con due dita.',
      opzioni: [
        { text: 'Capire: non può parlare. Chiedere al cappellano, che sa leggere', vai: 'cappella' },
        { text: 'Lasciar perdere e dire all\'oste che è un tipo strano', vai: 'fallito', reply: '«Lo sapevo già», brontola l\'oste.' },
      ],
    },
    segni: {
      dove: { qui: true }, proposito: 'Scoprire chi è il forestiero della taverna.',
      titolo: 'Un segno sul tavolo', testo: 'È una croce dentro un cerchio, come quelle incise sulle pietre di confine. Il forestiero si tocca la gola: non ha voce.',
      opzioni: [
        { text: 'Portarlo dal cappellano, che sa leggere e scrivere', vai: 'cappella' },
      ],
    },
    bisaccia: {
      dove: { qui: true }, proposito: 'Scoprire chi è il forestiero della taverna.',
      titolo: 'La bisaccia', testo: 'Uno scalpello, un martello, un pane secco. E una tavoletta di cera con dei segni che non sai leggere. Il forestiero si volta.',
      opzioni: [
        { text: 'Restituirgliela e chiedere scusa', vai: 'cappella', reply: 'Ti fissa a lungo. Poi indica la tavoletta, e la cappella oltre la piazza.' },
        { text: 'Tenere la tavoletta e portarla all\'oste', effects: [{ type: 'onore', delta: -1 }], vai: 'fallito',
          reply: 'Il forestiero se ne va nella notte senza la sua tavoletta. L\'oste non ci capisce niente nemmeno lui.' },
      ],
    },
    cappella: {
      dove: { porta: 'cappella' }, proposito: 'Far leggere al cappellano quel che scrive il forestiero.',
      titolo: 'La cappella', testo: 'Il cappellano mette la candela vicino alla tavoletta. Il forestiero scrive, lento, e il cappellano legge ad alta voce.',
      opzioni: [
        { text: 'Ascoltare', minuti: 30, vai: 'riuscito',
          reply: '«È uno scalpellino. Ha perso la voce per una febbre. Cerca lavoro alla pieve, e aveva paura di essere cacciato come un mendicante.» L\'oste, saputolo, ti paga e gli offre la minestra.' },
      ],
    },
  },
  ricompensa: { oro: 3, esperienza: 5 },
  fallimento: { testo: 'Del forestiero muto non si saprà niente.', esperienza: 1 },
});

// Taverna: la botte del casale (lavoro di fatica)
Incarichi.registra({
  id: 'veglia.botte', fase: 'veglia', titolo: 'La botte del casale', rischio: 1,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'taverna' }, chi: "L'oste",
    testo: "L'oste si asciuga la fronte. «Al casale qui fuori mi tengono una botte di vino nuovo, già pagata. Il mio carrettiere ha la febbre. Hai le spalle buone: prendi il mio mulo e riportamela entro domani. Intera.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di taverna', testo: 'L\'oste ha una botte da far portare in città, e nessuno che la porti.',
      varianti: ['L\'oste {ha|aspetta} una botte {da un casale|di vino nuovo} e {nessuno che gliela porti|il carrettiere malato}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'casale',
  tappe: {
    casale: {
      dove: { sito: ['casale', 'villaggio'], entro: 4000 }, ore: 'giorno', proposito: 'Caricare la botte dell\'oste al casale.',
      titolo: 'Il casale', testo: 'La botte è in fondo alla cantina, giù per tre gradini sconnessi. Il contadino ti guarda e ride. «Da solo? Auguri.»',
      opzioni: [
        { text: 'Farla rotolare su per i gradini, piano', minuti: 60, effects: [{ type: 'forza', delta: -12 }],
          caso: [{ p: 0.8, vai: 'ritorno', reply: 'Su, un gradino alla volta. Il mulo non è contento, ma la botte è sul basto.' },
                 { p: 0.2, vai: 'crepata', reply: 'All\'ultimo gradino la botte ti sfugge e batte sul sasso.' }] },
        { text: 'Pagare il contadino perché ti dia una mano', minuti: 30, effects: [{ type: 'oro', delta: -1 }], vai: 'ritorno',
          reply: 'In due è un attimo. Il contadino intasca e ti saluta col cappello.' },
        NON_ORA,
      ],
    },
    crepata: {
      dove: { qui: true }, proposito: 'Riportare la botte all\'oste.',
      titolo: 'Una doga crepata', testo: 'Da una doga esce un filo di vino. Non tanto, ma esce.',
      opzioni: [
        { text: 'Tappare la crepa con la pece del contadino e partire', minuti: 30, vai: 'ritorno', reply: 'Tiene. Più o meno.' },
        { text: 'Lasciare la botte al casale e tornare a dirlo', vai: 'fallito' },
      ],
    },
    ritorno: {
      dove: { porta: 'taverna' }, proposito: 'Riportare la botte all\'oste.',
      titolo: 'La taverna', testo: 'L\'oste esce sulla soglia, batte la mano sulla botte e ascolta il suono.',
      opzioni: [
        { text: 'Scaricarla in cantina', minuti: 20, vai: 'riuscito', reply: 'Quattro monete, e il primo boccale del vino nuovo.' },
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 4 },
  fallimento: { testo: 'L\'oste resterà senza vino nuovo.', esperienza: 1 },
});

// Stalla: il ferro del corriere (lavoro, nel borgo)
Incarichi.registra({
  id: 'veglia.ferro', fase: 'veglia', titolo: 'Il ferro perso', rischio: 1,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'stalla' }, chi: 'Lo stalliere',
    testo: "Lo stalliere tiene sollevato lo zoccolo di un sauro. «È del corriere, riparte stasera. Ha perso un ferro per strada e il fabbro non ha tempo per noi. Convincilo tu, o almeno fatti dare un ferro della misura giusta.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di cortile', testo: 'Alla stalla c\'è un cavallo da ferrare in fretta.',
      varianti: ['{Alla stalla|Dallo stalliere} c\'è un cavallo da ferrare {in fretta|prima di sera}, e il fabbro non ha tempo.'] },
  },
  scadenza: 24 * 60,
  inizio: 'fabbro',
  tappe: {
    fabbro: {
      dove: { porta: 'mercato' }, ore: 'giorno', proposito: 'Convincere il fabbro a ferrare il cavallo del corriere.',
      titolo: 'La fucina', testo: 'Il fabbro batte su una vanga e non si ferma. «Ho tre aratri prima del tuo cavallo, ragazzo.»',
      opzioni: [
        { text: 'Offrirti di tirare il mantice per lui (2 ore)', minuti: 120, effects: [{ type: 'forza', delta: -10 }], vai: 'ferrato',
          reply: 'Due ore di fumo e scintille. Poi il fabbro si pulisce le mani. «Portami il sauro.»' },
        { text: 'Chiedergli solo un ferro e i chiodi, e ferrare con lo stalliere', minuti: 30,
          caso: [{ p: 0.6, vai: 'ferrato', reply: 'Lo stalliere tiene lo zoccolo, tu batti. Storto, ma tiene.' },
                 { p: 0.4, vai: 'zoppo', reply: 'Un chiodo entra male. Il sauro scalcia.' }] },
        NON_ORA,
      ],
    },
    zoppo: {
      dove: { qui: true }, proposito: 'Rimediare al ferro messo male.',
      titolo: 'Il sauro zoppica', testo: 'Il cavallo tiene lo zoccolo sollevato. Lo stalliere impallidisce.',
      opzioni: [
        { text: 'Tornare dal fabbro e pregarlo di rimediare', minuti: 60, effects: [{ type: 'oro', delta: -1 }], vai: 'ferrato',
          reply: 'Il fabbro bestemmia, toglie il chiodo e rifà tutto in un quarto d\'ora.' },
        { text: 'Lasciare che sia lo stalliere a spiegarlo al corriere', vai: 'fallito' },
      ],
    },
    ferrato: {
      dove: { porta: 'stalla' }, proposito: 'Riportare il sauro ferrato allo stalliere.',
      titolo: 'La stalla', testo: 'Il corriere è già lì con la sella in spalla. Guarda lo zoccolo, poi te.',
      opzioni: [{ text: 'Consegnargli il cavallo', minuti: 15, vai: 'riuscito', reply: 'Il corriere ti lancia tre monete; lo stalliere una pacca sulla spalla.' }],
    },
  },
  ricompensa: { oro: 3, esperienza: 5 },
  fallimento: { testo: 'Il corriere ripartirà a piedi, o non ripartirà.', esperienza: 1 },
});

// Stalla: il puledro nel fosso (ricerca e fatica)
Incarichi.registra({
  id: 'veglia.puledro', fase: 'veglia', titolo: 'Il puledro', rischio: 2,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'stalla' }, chi: 'Lo stalliere',
    testo: "Lo stalliere ha gli occhi rossi. «Il puledro della baia ha saltato lo steccato. È andato verso le capanne dei pastori. Se me lo perdo, il padrone mi caccia. Trovalo prima di sera.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di cortile', testo: 'Alla stalla è scappato un puledro, e lo stalliere non si dà pace.',
      varianti: ['{Alla stalla|Allo stalliere} è scappato un puledro{ verso i pascoli|}.'] },
  },
  scadenza: 24 * 60,
  inizio: 'pascolo',
  tappe: {
    pascolo: {
      dove: { sito: ['capanna', 'ovile'], entro: 5000 }, ore: 'giorno', proposito: 'Ritrovare il puledro scappato, verso le capanne dei pastori.',
      titolo: 'Il pascolo', testo: 'Il pastore ti indica un canalone. Laggiù, in fondo a un fosso pieno di rovi, un puledro nitrisce e scalcia senza riuscire a uscire.',
      opzioni: [
        { text: 'Scendere nel fosso e tirarlo su a forza', minuti: 60, effects: [{ type: 'forza', delta: -12 }],
          caso: [{ p: 0.6, vai: 'ritorno', reply: 'Spine dappertutto, ma alla fine il puledro è sull\'erba e trema.' },
                 { p: 0.4, vai: 'calcio', reply: 'Il puledro ti scalcia nel petto.' }] },
        { text: 'Tagliare i rovi e fargli una rampa, con la corda del pastore', minuti: 120, vai: 'ritorno',
          reply: 'Ci vuole tempo. Il puledro sale da solo, piano, come se l\'avesse pensato lui.' },
        NON_ORA,
      ],
    },
    calcio: {
      dove: { qui: true }, proposito: 'Ritrovare il puledro scappato.',
      titolo: 'Un calcio', testo: 'Sei seduto fra i rovi, senza fiato. Il puledro ti guarda con gli occhi bianchi.',
      opzioni: [
        { text: 'Riprovare con calma', minuti: 60, effects: [{ type: 'salute', delta: -6 }],
          caso: [{ p: 0.7, vai: 'ritorno', reply: 'Gli parli piano, lo prendi per la cavezza. Esce.' }, { p: 0.3, vai: 'fallito', reply: 'Si spaventa di nuovo e sparisce nel bosco.' }] },
        { text: 'Lasciarlo lì e andare a chiamare lo stalliere', vai: 'fallito', reply: 'Quando tornate, nel fosso non c\'è più niente.' },
      ],
    },
    ritorno: {
      dove: { porta: 'stalla' }, proposito: 'Riportare il puledro alla stalla.',
      titolo: 'La stalla', testo: 'Lo stalliere corre incontro al puledro e gli passa le mani sulle gambe, una per una.',
      opzioni: [{ text: 'Rimetterlo nel recinto', minuti: 15, vai: 'riuscito', reply: '«Nessuno lo saprà mai», ti dice, e ti mette in mano cinque monete.' }],
    },
  },
  ricompensa: { oro: 5, esperienza: 5 },
  fallimento: { testo: 'Il puledro è perso.', esperienza: 1 },
});

// Stalla, da scudiero: il cavallo da riportare (consegna, con una tentazione)
Incarichi.registra({
  id: 'veglia.morello', fase: 'veglia', titolo: 'Il morello del fattore', rischio: 2, scudiero: true,
  requisiti: ctx => ctx.knight.rango !== 'garzone' && _giorno(),
  offerta: {
    dove: { porta: 'stalla' }, chi: 'Lo stalliere',
    testo: "Lo stalliere ti porge le redini di un morello. «Il fattore del villaggio qui vicino ce l'ha lasciato da curare. Ora sta bene. Riportaglielo tu, scudiero: a me non danno retta per strada, a te sì.»",
    accetta: 'Prendere le redini',
    voce: { chi: 'Voce di cortile', testo: 'Lo stalliere cerca chi riporti un cavallo al suo padrone.',
      varianti: ['Lo stalliere {cerca|vuole} {qualcuno di fiducia|uno scudiero} per riportare un cavallo{ al villaggio|}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 700 }, proposito: 'Riportare il morello al fattore del villaggio.',
      titolo: 'Un compratore', testo: 'Un uomo ben vestito ti affianca a cavallo e guarda il morello con occhio esperto. «Bella bestia. Ti do dieci monete, qui e subito. Il fattore se ne compra un altro.»',
      opzioni: [
        { text: 'Rifiutare e tirare dritto', vai: 'villaggio' },
        { text: 'Vendere il morello', effects: [{ type: 'oro', delta: 8 }, { type: 'onore', delta: -1 }], vai: 'fallito',
          reply: 'Conta le monete e se ne va col morello. Non ti volti a guardarlo.' },
        { text: 'Chiedergli chi è, a voce alta', caso: [{ p: 0.5, vai: 'villaggio', reply: 'Sprona il cavallo e se ne va senza rispondere.' },
          { p: 0.5, vai: 'agguato', reply: 'Smette di sorridere e fischia. Dal fosso si alza un altro uomo.' }] },
      ],
    },
    agguato: {
      dove: { qui: true }, proposito: 'Riportare il morello al fattore del villaggio.',
      titolo: 'Ladri di cavalli', testo: 'L\'uomo del fosso afferra le redini del morello. Il compratore resta a guardare, a distanza.',
      opzioni: [
        { text: 'Difendere il cavallo', combat: { enemy: 'banditi.affamato', vittoria: 'villaggio', stallo: 'villaggio', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Lasciare le redini', vai: 'fallito', reply: 'Spariscono al trotto. Il fattore non rivedrà il suo morello.' },
      ],
    },
    villaggio: {
      dove: { sito: ['villaggio'], entro: 6000 }, proposito: 'Riportare il morello al fattore del villaggio.',
      titolo: 'Il villaggio', testo: 'Il fattore esce dalla stalla e il morello nitrisce. Il fattore, un omone, ride come un bambino.',
      opzioni: [
        { text: 'Consegnargli il cavallo', minuti: 15, vai: 'riuscito', reply: 'Ti dà cinque monete e un fiasco per lo stalliere.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 5, esperienza: 6 },
  fallimento: { testo: 'Il morello del fattore non torna a casa.', esperienza: 1 },
});

// Cappella: la campana che suona di notte (piccolo mistero, guai notturni)
Incarichi.registra({
  id: 'veglia.campana', fase: 'veglia', titolo: 'La campana di notte', rischio: 1,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'cappella' }, chi: 'Il cappellano',
    testo: "Il cappellano abbassa la voce. «Da tre notti la campana batte un colpo solo, dopo Compieta. Le vecchie dicono che è un'anima. Io dico che è qualcuno. Resta sveglio stanotte, e dimmi chi.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di sagrato', testo: 'Di notte la campana della cappella batte un colpo, e nessuno sa chi la tocchi.',
      varianti: ['{Di notte|Dopo Compieta} la campana {della cappella|del borgo} batte un colpo solo, e {le vecchie parlano di anime|nessuno sa chi la tocchi}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'notte',
  tappe: {
    notte: {
      dove: { porta: 'cappella' }, ore: 'notte', proposito: 'Scoprire chi suona la campana di notte.',
      titolo: 'Il campanile', testo: 'La corda della campana pende nel buio, ferma. Dalla finestrella entra il freddo.',
      opzioni: [
        { text: 'Aspettare ai piedi della corda', minuti: 120,
          caso: [{ p: 0.6, vai: 'ragazzo', reply: 'Passi leggeri sulla scala. Qualcuno scende dall\'alto, non sale.' },
                 { p: 0.4, vai: 'gufo', reply: 'Un colpo, sopra la tua testa. Ma la corda non si è mossa.' }] },
        { text: 'Salire in cima al campanile', minuti: 60, effects: [{ type: 'forza', delta: -4 }], vai: 'gufo' },
        { text: 'Dire al cappellano che è un\'anima, e andare a dormire', vai: 'fallito', reply: 'Il cappellano non ci crede. Tu nemmeno.' },
      ],
    },
    ragazzo: {
      dove: { qui: true }, proposito: 'Scoprire chi suona la campana di notte.',
      titolo: 'Un ragazzo', testo: 'È il figlio del sagrestano, col mantello sulla testa. Dorme nel campanile da tre notti perché il padre beve e lo picchia, e a volte urta la corda col piede.',
      opzioni: [
        { text: 'Portarlo dal cappellano, e dirgli tutto', minuti: 30, vai: 'riuscito', ricompensa: { oro: 3, onore: 1, esperienza: 5 },
          reply: 'Il cappellano lo prende con sé. Il sagrestano, la domenica, ha una faccia nuova.' },
        { text: 'Dire al cappellano solo che era il vento', minuti: 15, vai: 'riuscito', reply: 'Il cappellano ti guarda a lungo, ma paga.' },
      ],
    },
    gufo: {
      dove: { qui: true }, proposito: 'Scoprire chi suona la campana di notte.',
      titolo: 'In cima', testo: 'Fra le travi, due occhi gialli: un barbagianni. Ogni volta che si posa sul ceppo della campana, il battaglio dà un colpo.',
      opzioni: [
        { text: 'Raccontarlo al cappellano, al mattino', minuti: 15, vai: 'riuscito', reply: '«Un uccello!» Ride, sollevato, e paga.' },
      ],
    },
  },
  ricompensa: { oro: 3, esperienza: 4 },
  fallimento: { testo: 'La campana continuerà a battere di notte.', esperienza: 1 },
});

// Cappella: la vecchia del casale (lavoro di carità)
Incarichi.registra({
  id: 'veglia.vecchia', fase: 'veglia', titolo: 'La vecchia del casale', rischio: 1,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'cappella' }, chi: 'Il cappellano',
    testo: "Il cappellano ti dà un sacchetto di farina e un'ampolla d'olio. «Una vecchia vive sola in un casale qui fuori. Non scende più al borgo. Portale questo, e guarda se le serve altro. La pieve paga poco, ma paga.»",
    accetta: 'Prendere il sacchetto',
    voce: { chi: 'Voce di sagrato', testo: 'Il cappellano cerca qualcuno che porti qualcosa a una vecchia sola.',
      varianti: ['Il cappellano cerca {qualcuno|un ragazzo di buon cuore} che porti {farina e olio|qualcosa} a una vecchia {sola|che non scende più al borgo}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'casale',
  tappe: {
    casale: {
      dove: { sito: ['casale', 'capanna', 'villaggio'], entro: 4000 }, ore: 'giorno', proposito: 'Portare farina e olio alla vecchia del casale.',
      titolo: 'Il casale', testo: 'La vecchia apre la porta di uno spiraglio, poi tutta. Il focolare è spento, la catasta vuota, il tetto gocciola in un angolo.',
      opzioni: [
        { text: 'Consegnare il sacchetto e tornare', minuti: 15, vai: 'ritorno', reply: 'Ti ringrazia tre volte, e ti guarda andare via dalla soglia.' },
        { text: 'Spaccarle la legna e accendere il fuoco (2 ore)', minuti: 120, effects: [{ type: 'forza', delta: -10 }], vai: 'ritorno', fatto: 'vecchia.casale',
          reply: 'Quando il fuoco prende, la vecchia ti racconta di quando il borgo aveva ancora le mura di legno.' },
        { text: 'Lasciare il sacchetto sulla soglia senza bussare', vai: 'fallito', reply: 'Torni indietro. Chissà se l\'ha trovato.' },
        NON_ORA,
      ],
    },
    ritorno: {
      dove: { porta: 'cappella' }, proposito: 'Tornare dal cappellano.',
      titolo: 'La cappella', testo: 'Il cappellano ti aspetta sui gradini. «Allora? Come sta?»',
      opzioni: [
        { text: 'Raccontare com\'è il casale', minuti: 15, vai: 'riuscito', reply: 'Il cappellano annuisce, segna qualcosa, e ti mette in mano tre monete.' },
      ],
    },
  },
  ricompensa: { oro: 3, esperienza: 4 },
  fallimento: { testo: 'Il cappellano non saprà come sta la vecchia.', esperienza: 1 },
});

// Cappella, da scudiero: il pellegrino da accompagnare (protezione)
Incarichi.registra({
  id: 'veglia.pellegrino', fase: 'veglia', titolo: 'Il pellegrino', rischio: 2, scudiero: true,
  requisiti: ctx => ctx.knight.rango !== 'garzone' && _giorno(),
  offerta: {
    dove: { porta: 'cappella' }, chi: 'Il cappellano',
    testo: "Il cappellano ti presenta un uomo magro con il bastone e la conchiglia. «Va alla cappella qui vicino, per un voto. Ha paura della strada, e fa bene. Accompagnalo, scudiero.»",
    accetta: 'Accompagnarlo',
    voce: { chi: 'Voce di sagrato', testo: 'Un pellegrino cerca una scorta fino a una cappella vicina.',
      varianti: ['Un pellegrino {col bastone|con la conchiglia} cerca {una scorta|qualcuno armato} fino alla cappella{ più vicina|}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 600 }, proposito: 'Accompagnare il pellegrino alla cappella.',
      titolo: 'Al crocicchio', testo: 'Due uomini seduti sul muretto si alzano quando vi vedono. Uno ha un bastone, l\'altro le mani vuote e la faccia scavata. «La borsa del pellegrino, e passate.»',
      opzioni: [
        { text: 'Mettersi davanti al pellegrino', combat: { enemy: 'banditi.affamato', vittoria: 'pieve', stallo: 'pieve', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Dare loro il tuo pane', prereq: _incHaPane, prereqLabel: '(serve pane nello zaino)', effects: [_incTogliPane], vai: 'pieve',
          reply: 'Lo spezzano in due senza una parola, e vi lasciano passare.' },
        { text: 'Tornare indietro col pellegrino', vai: 'fallito', reply: 'Il pellegrino piange in silenzio per tutta la strada.' },
      ],
    },
    pieve: {
      // Una cappella di strada, o la chiesa di un villaggio (non tutti i borghi hanno una pieve vicina).
      dove: { sito: ['cappella', 'villaggio'], entro: 6000 }, proposito: 'Accompagnare il pellegrino alla cappella.',
      titolo: 'La cappella', testo: 'Il pellegrino si inginocchia sulla soglia della cappella. Quando si rialza, sembra più leggero.',
      opzioni: [
        { text: 'Salutarlo', minuti: 30, vai: 'riuscito', reply: 'Ti dà quattro monete e una conchiglia forata. «Per la strada.»' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 6 },
  fallimento: { testo: 'Il pellegrino non scioglierà il suo voto.', esperienza: 1 },
});

// Sala d'armi, da scudiero: la ronda sulle mura (guai notturni)
Incarichi.registra({
  id: 'veglia.ronda', fase: 'veglia', titolo: 'La ronda', rischio: 2, scudiero: true,
  requisiti: ctx => ctx.knight.rango !== 'garzone' && _giorno(),
  offerta: {
    dove: { porta: 'saladarmi' }, chi: "Il maestro d'armi",
    testo: "Il maestro d'armi ti squadra. «Una sentinella è malata. Stanotte fai la ronda tu, dal portone alla postierla e ritorno, fino al cambio. Se vedi qualcosa, non fare niente da solo: suona il corno.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di cortile', testo: 'Manca una sentinella, e il maestro d\'armi cerca chi faccia la ronda stanotte.',
      varianti: ['{Manca una sentinella|Una guardia è malata}, e il maestro d\'armi cerca chi faccia la ronda {stanotte|sulle mura}.'] },
  },
  scadenza: 24 * 60,
  inizio: 'mura',
  tappe: {
    mura: {
      dove: { porta: 'saladarmi' }, ore: 'notte', proposito: 'Fare la ronda sulle mura fino al cambio.',
      titolo: 'Sulle mura', testo: 'Il cammino di ronda è stretto e bagnato. Sotto, il fossato; sopra, poche stelle. Alla postierla, una corda pende dal merlo.',
      opzioni: [
        { text: 'Suonare il corno', minuti: 60, vai: 'guardie', reply: 'Arrivano due guardie con le torce.' },
        { text: 'Sporgerti a guardare giù', minuti: 10,
          caso: [{ p: 0.5, vai: 'innamorato', reply: 'Qualcuno sta salendo.' }, { p: 0.5, vai: 'ladro', reply: 'Qualcuno sta scendendo, con un sacco in spalla.' }] },
        { text: 'Far finta di niente e finire il giro', minuti: 180, vai: 'fallito', reply: 'Al mattino manca un sacco di grano dal magazzino.' },
      ],
    },
    guardie: {
      dove: { qui: true }, proposito: 'Fare la ronda sulle mura fino al cambio.',
      titolo: 'Le torce', testo: 'Le torce illuminano la corda e il fossato. Le guardie scendono alla postierla e ti fanno segno di restare al tuo posto.',
      opzioni: [
        { text: 'Lasciare che le guardie se ne occupino, e finire la ronda', minuti: 120, vai: 'riuscito',
          reply: 'Il maestro d\'armi, al cambio, annuisce. «Il corno. Bene. Non tutti lo suonano.»' },
      ],
    },
    innamorato: {
      dove: { qui: true }, proposito: 'Fare la ronda sulle mura fino al cambio.',
      titolo: 'Sulla corda', testo: 'È un ragazzo del borgo, con un mazzo di fiori di campo fra i denti. Si ferma a metà corda e ti guarda, terrorizzato.',
      opzioni: [
        { text: 'Tirarlo su e mandarlo a casa con una ramanzina', minuti: 120, vai: 'riuscito', ricompensa: { oro: 4, esperienza: 6 },
          reply: 'Al cambio non ne parli. Il maestro d\'armi non chiede.' },
        { text: 'Tirarlo su e consegnarlo al maestro d\'armi', minuti: 120, vai: 'riuscito', reply: '«La corda la toglierai tu, domani.»' },
      ],
    },
    ladro: {
      dove: { qui: true }, proposito: 'Fare la ronda sulle mura fino al cambio.',
      titolo: 'Il sacco', testo: 'L\'uomo tocca terra e si carica il sacco in spalla. Fra poco sarà nel bosco.',
      opzioni: [
        { text: 'Calarti giù per la corda e fermarlo', combat: { enemy: 'banditi.ladro', vittoria: 'riuscito', stallo: 'guardie', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Suonare il corno, adesso', vai: 'guardie', reply: 'Il ladro lascia il sacco e corre. Arrivano le guardie con le torce.' },
      ],
    },
  },
  ricompensa: { oro: 5, esperienza: 7 },
  fallimento: { testo: 'Il maestro d\'armi non ti darà un\'altra ronda tanto presto.', esperienza: 2 },
});

// ═══ Lotto 3: dopo l'investitura (docs/MISSIONI.md §3) ═════════════════════════════════════════════════════════════

// ─── Il pellegrino (accompagnare: onore, niente paga) ───────────────────────
Incarichi.registra({
  id: 'errante.pellegrino', fase: 'errante', titolo: 'Il pellegrino cieco', rischio: 3,
  libro: { peso: 4,
    riuscito: 'A {L} un pellegrino cieco chiese a {K} di fargli da occhi, e {K} lo condusse fino alla meta.',
    fallito: 'Un pellegrino cieco partì da {L} al fianco di {K}, ma non arrivò dove voleva.' },
  offerta: {
    dove: { porta: 'cappella', luogo: 'ovunque' }, chi: 'Un pellegrino', prob: 0.5, durata: 4,
    testo: 'Un vecchio con gli occhi bianchi e un bastone di nocciolo ti sente entrare. «Un cavaliere, dal passo. Devo arrivare all\'eremo, o all\'ospizio del passo, prima di morire. Non ho niente da darti, se non una preghiera.»',
    accetta: 'Accompagnarlo', rifiuta: 'Non posso',
    voce: { chi: 'Voce di sagrestia', testo: 'Un vecchio pellegrino cieco cerca chi lo accompagni a un eremo lontano.',
      varianti: ['{Alla cappella|Sui gradini della chiesa} c\'è un pellegrino cieco che chiede una guida fino a un eremo {lontano|fuori mano}.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 2000 }, proposito: 'Accompagnare il pellegrino fino all\'eremo o all\'ospizio.',
      titolo: 'Sulla strada', testo: 'Il vecchio cammina piano, la mano sulla tua spalla. In una forra stretta, due uomini si alzano dai cespugli.',
      opzioni: [
        { text: 'Mettere il vecchio dietro di te e affrontarli', combat: { enemy: 'banditi.predone', vittoria: 'meta', stallo: 'meta', fuga: 'fuggiti', altrimenti: 'fallito' } },
        { text: 'Dare loro qualche moneta perché vi lascino passare (5 oro)', prereq: ctx => ctx.knight.oro >= 5, prereqLabel: '(servono 5 oro)',
          effects: [{ type: 'oro', delta: -5 }], vai: 'meta', reply: 'Contano le monete e si fanno da parte, ridendo.' },
        { text: 'I carbonai ti hanno detto di un sentiero che gira attorno alla forra', serveFatto: 'carbonai.amici', minuti: 90, vai: 'meta',
          reply: 'Un sentiero di carbonai, nero di fuliggine. Nessuno vi aspetta lì.' },
      ],
    },
    fuggiti: {
      dove: { qui: true }, proposito: 'Accompagnare il pellegrino.',
      titolo: 'In fuga', testo: 'Corri trascinando il vecchio per il braccio. I briganti si fermano a frugare la sua bisaccia caduta.',
      opzioni: [{ text: 'Proseguire senza voltarti', vai: 'meta', reply: 'Il vecchio piange la sua bisaccia, ma è vivo.' }],
    },
    meta: {
      dove: { sito: ['eremo', 'ospizio'], entro: 9000, max: 14000 }, proposito: 'Accompagnare il pellegrino fino all\'eremo o all\'ospizio.',
      titolo: 'La meta', testo: 'Il vecchio tocca la pietra della soglia e si inginocchia. Per un po\' non dice niente.',
      opzioni: [
        { text: 'Lasciarlo alla sua preghiera', minuti: 30, vai: 'riuscito', reply: '«Che Dio cammini con te, come tu hai camminato con me.»' },
        { text: 'Lasciargli anche qualche moneta per il ritorno (3 oro)', prereq: ctx => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
          minuti: 30, effects: [{ type: 'oro', delta: -3 }], vai: 'riuscito', ricompensa: { onore: 2, esperienza: 12, fatto: 'pellegrino.benedizione' },
          reply: 'Non vuole prenderle. Poi le prende, e ti stringe la mano a lungo.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { onore: 1, esperienza: 12, fatto: 'pellegrino.benedizione' },
  fallimento: { testo: 'Il vecchio non arriverà alla sua meta.', esperienza: 3 },
});

// ─── La reliquia delle rovine (paga ricca, notte, tombaroli) ────────────────
Incarichi.registra({
  id: 'errante.reliquia', fase: 'errante', titolo: 'La reliquia sepolta', rischio: 3,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'cappella', luogo: 'borgo', oltre: 5000 }, chi: 'Un monaco', prob: 0.4, durata: 3,
    testo: 'Un monaco dal saio consunto ti mostra un disegno: un reliquiario d\'argento grande come una mano. «Era nella cappella delle rovine qui vicino, prima che crollasse. Dicono che di notte ci scavino dei tombaroli. Riportalo prima di loro, e il monastero pagherà bene.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di sagrestia', testo: 'Un monaco paga bene chi recupera un reliquiario dalle rovine, prima dei tombaroli.',
      varianti: ['{Un monaco|Un frate} {ha fretta|non dorme}: c\'è un reliquiario fra le rovine, e i tombaroli {lo cercano già|sono più svelti di lui}.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'rovine',
  tappe: {
    rovine: {
      dove: { sito: ['rovina'], max: 14000 }, ore: 'notte', proposito: 'Cercare il reliquiario fra le rovine, di notte.',
      titolo: 'Le rovine', testo: 'Muri senza tetto, la luna fra gli archi. Dalla cripta sale una luce di lanterna e il rumore di pale.',
      opzioni: [
        { text: 'Scendere nella cripta a spada sguainata', combat: { enemy: 'banditi.boscaglia', vittoria: 'cripta', stallo: 'cripta', fuga: 'rovine2', altrimenti: 'fallito' } },
        { text: 'Aspettare nascosto che se ne vadano (3 ore)', minuti: 180,
          caso: [{ p: 0.5, vai: 'cripta', reply: 'All\'alba se ne vanno a mani vuote, imprecando. Tocca a te.' },
                 { p: 0.5, vai: 'perso', reply: 'All\'alba se ne vanno cantando, con un sacco pesante.' }] },
        NON_ORA,
      ],
    },
    rovine2: {
      dove: { sito: ['rovina'], max: 14000 }, ore: 'notte', proposito: 'Tornare alle rovine, di notte.',
      titolo: 'Di nuovo le rovine', testo: 'La lanterna è ancora laggiù. Ti hanno visto, la volta scorsa: ora tengono una vedetta.',
      opzioni: [
        { text: 'Attaccare di sorpresa la vedetta, poi gli altri', combat: { enemy: 'banditi.predone', vittoria: 'cripta', stallo: 'perso', fuga: 'perso', altrimenti: 'fallito' } },
        { text: 'Lasciar perdere', vai: 'fallito', reply: 'Il reliquiario resterà a loro.' },
      ],
    },
    cripta: {
      dove: { qui: true }, proposito: 'Riportare il reliquiario al monaco.',
      titolo: 'La cripta', testo: 'Fra le ossa e la terra smossa, un luccichio. Il reliquiario, annerito, pesante come una pietra.',
      opzioni: [{ text: 'Prenderlo', vai: 'scelta' }],
    },
    perso: {
      dove: { qui: true }, proposito: 'Il reliquiario.',
      titolo: 'Troppo tardi', testo: 'La cripta è vuota. Solo impronte di stivali, verso la strada.',
      opzioni: [
        { text: 'Seguire le impronte', combat: { enemy: 'banditi.predone', vittoria: 'scelta', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Tornare dal monaco a mani vuote', vai: 'fallito' },
      ],
    },
    scelta: {
      prende: 'Reliquiario d\'argento',
      dove: { porta: 'cappella' }, proposito: 'Portare il reliquiario al monaco.',
      titolo: 'Il monaco', testo: 'Il monaco allunga le mani tremanti. Dietro di lui, nella penombra, un mercante ti fa un cenno: ha visto cosa porti.',
      opzioni: [
        { text: 'Consegnarlo al monaco', minuti: 15, vai: 'riuscito', reply: 'Il monaco lo bacia, piangendo, e ti conta le monete del monastero.' },
        { text: 'Venderlo al mercante, che paga il doppio', minuti: 30, vai: 'riuscito', ricompensa: { oro: 24, onore: -2, esperienza: 10, fatto: 'reliquia.venduta' },
          reply: 'Il mercante paga in oro buono. Il monaco ti guarda uscire e non dice niente.' },
        { text: 'Consegnarlo e dire al monaco che sai del debito della casata col monastero', serveFatto: 'lettera.letta', minuti: 30,
          vai: 'riuscito', ricompensa: { oro: 12, onore: 1, esperienza: 16 }, reply: 'Il monaco impallidisce, poi ti prende per il braccio. «Allora sai perché ci serve. Grazie.»' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 12, esperienza: 14 },
  fallimento: { testo: 'Il reliquiario è perduto.', esperienza: 4 },
});

// ─── La sfida (duello per l'onore della casata) ──────────────────────────────
Incarichi.registra({
  id: 'errante.sfida', fase: 'errante', titolo: 'Il guanto della sfida', rischio: 5, committente: 'casata',
  libro: { riuscito: 'A {L} un cavaliere nemico gettò il guanto a {K}, accusando {A} di pagare vagabondi; {K} lo raccolse, e l\'onore {A:di} fu salvo.',
    fallito: 'A {L} {K} raccolse il guanto di un cavaliere nemico, ma l\'onore {A:di} ne uscì ferito.' },
  offerta: {
    dove: { porta: 'taverna', luogo: 'borgo', oltre: 4000 }, chi: 'Un cavaliere', prob: 0.35, durata: 3,
    testo: 'Un cavaliere con i colori della {rivale} getta un guanto sul tuo tavolo. «Dicono che la {casata} paghi i vagabondi per farsi difendere. Domani all\'alba, sul prato fuori porta. Se hai sangue, vieni.» La sala tace e guarda te.',
    accetta: 'Raccogliere il guanto', rifiuta: 'Lasciarlo dov\'è',
    voce: { chi: 'Voce di taverna', testo: 'In una taverna lontana un cavaliere va cercando qualcuno da sfidare.',
      varianti: ['{Si racconta|Dicono} di un cavaliere che gira le taverne {in cerca di|a caccia di} qualcuno da sfidare.'] },
  },
  scadenza: 30 * 60,
  inizio: 'prato',
  rinuncia: { onore: -1, rep: { committente: -1 }, testo: 'Non ti presenti. La voce gira in fretta.' },
  tappe: {
    prato: {
      dove: { fuori: true, oltre: 300 }, ore: 'giorno', proposito: 'Presentarti al duello, all\'alba, fuori porta.',
      titolo: 'Il prato', testo: 'Il cavaliere ti aspetta già, l\'elmo sotto il braccio. Qualche curioso dal borgo, un prete, un ragazzo che regge i cavalli.',
      opzioni: [
        { text: 'Battersi fino alla resa', combat: { enemy: 'casata.cavaliere', vittoria: 'vinto', stallo: 'pari', altrimenti: 'perso' } },
        { text: 'Proporre di battersi al primo sangue', caso: [{ p: 0.6, vai: 'primoSangue', reply: 'Il cavaliere sorride, sprezzante, ma accetta.' },
          { p: 0.4, vai: 'insistito', reply: '«Al primo sangue? Si batte così chi ha paura.»' }] },
      ],
    },
    primoSangue: {
      dove: { qui: true }, proposito: 'Battersi al primo sangue.',
      titolo: 'Al primo sangue', testo: 'Vi misurate in cerchio. Basta un graffio, e il più lesto vince.',
      opzioni: [{ text: 'Battersi', combat: { enemy: 'casata.soldato', vittoria: 'vintoSangue', stallo: 'pari', altrimenti: 'perso' } }],
    },
    insistito: {
      dove: { qui: true }, proposito: 'Il duello.',
      titolo: 'Fino alla resa', testo: 'Non c\'è altro modo. Il cavaliere abbassa la visiera.',
      opzioni: [
        { text: 'Battersi fino alla resa', combat: { enemy: 'casata.cavaliere', vittoria: 'vinto', stallo: 'pari', altrimenti: 'perso' } },
        { text: 'Ritirarti davanti a tutti', vai: 'fallito', effects: [{ type: 'onore', delta: -1 }], reply: 'Le risate ti seguono fino al borgo.' },
      ],
    },
    vinto: {
      dove: { qui: true }, proposito: 'Il duello.',
      titolo: 'In ginocchio', testo: 'Il cavaliere della {rivale} è in ginocchio, la tua lama alla gola.',
      opzioni: [
        { text: 'Risparmiarlo e restituirgli la spada', vai: 'riuscito', ricompensa: { oro: 8, onore: 2, esperienza: 20, rep: { committente: 2, rivale: -1 } },
          reply: 'Si rialza in silenzio e ti fa un inchino rigido. La {casata} saprà.' },
        { text: 'Pretendere il suo cavallo e la borsa, come d\'uso', vai: 'riuscito', ricompensa: { oro: 22, onore: 1, esperienza: 18, rep: { committente: 2, rivale: -2 } },
          reply: 'È d\'uso. Ma la {rivale} non lo dimenticherà.' },
      ],
    },
    vintoSangue: {
      dove: { qui: true }, proposito: 'Il duello.',
      titolo: 'Il primo sangue', testo: 'Un filo rosso sul suo braccio. Il prete alza la mano: è finita.',
      opzioni: [{ text: 'Salutarlo e andartene', vai: 'riuscito', ricompensa: { oro: 6, onore: 1, esperienza: 14, rep: { committente: 1 } } }],
    },
    pari: {
      dove: { qui: true }, proposito: 'Il duello.',
      titolo: 'Senza vincitore', testo: 'Ansimate tutti e due, appoggiati alle spade. Nessuno cede, nessuno vince.',
      opzioni: [{ text: 'Proporre di finirla qui, da pari', vai: 'riuscito', ricompensa: { onore: 1, esperienza: 12, rep: { committente: 1 } },
        reply: 'Il cavaliere annuisce a fatica. Il borgo parlerà di voi tutti e due.' }],
    },
    perso: {
      dove: { qui: true }, proposito: 'Il duello.',
      titolo: 'A terra', testo: 'Sei a terra, e la sua lama ti tocca il collo.',
      opzioni: [{ text: 'Cedere', vai: 'fallito', reply: '«La {casata} si scelga difensori migliori.» Se ne va con la tua dignità.' }],
    },
  },
  ricompensa: { oro: 8, onore: 1, esperienza: 18, rep: { committente: 2, rivale: -1 } },
  fallimento: { testo: 'Hai perso la sfida, davanti a tutti.', esperienza: 6, rep: { committente: -1 } },
});

// ─── I lupi del villaggio (paga magra, onore; offerta nei villaggi) ─────────
Incarichi.registra({
  id: 'errante.lupi', fase: 'errante', titolo: 'Il branco del bosco nero', rischio: 2, perLuogo: true,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'cappella', luogo: 'villaggio' }, chi: 'Il prete del villaggio', prob: 0.4, durata: 5,
    testo: 'Il prete della pieve ha le mani nodose di un contadino. «Un branco di lupi scende di notte dal bosco e ci porta via le bestie. Siamo poveri, cavaliere: possiamo darti poco. Ma ce n\'è bisogno.»',
    accetta: 'Accettare', rifiuta: 'Non ora',
    voce: { chi: 'Voce di campagna', testo: 'Un villaggio perde le bestie per un branco di lupi; chiedono aiuto a chi passa.',
      varianti: ['{A {villaggio}|In un villaggio qui attorno} un branco di lupi {fa strage di|si porta via} bestie, e chiedono aiuto a chi passa.'] },
  },
  scadenza: 4 * 24 * 60,
  inizio: ['tracce', 'notte'],
  tappe: {
    tracce: {
      dove: { fuori: true, oltre: 800 }, ore: 'giorno', proposito: 'Trovare la tana del branco, di giorno.',
      titolo: 'Le tracce', testo: 'Impronte larghe nel fango di un ruscello, ossa rosicchiate. Il branco passa di qui.',
      opzioni: [
        { text: 'Seguirle fino alla tana (2 ore)', minuti: 120, vai: 'chiusa', fatto: 'lupi.tana', reply: 'Una grotta bassa sotto le radici di un faggio. Ora sai dove aspettarli.' },
        NON_ORA,
      ],
    },
    notte: {
      dove: { fuori: true, oltre: 800 }, ore: 'notte', attende: ['tracce'], proposito: 'Affrontare il branco, di notte, alla tana.',
      titolo: 'Alla tana', testo: 'Occhi nel buio, uno, tre, cinque. Il branco esce dalla tana e si allarga a ventaglio.',
      opzioni: [
        { text: 'Affrontare il branco', combat: { enemy: 'bestie.branco', vittoria: 'ritorno', stallo: 'notte', fuga: 'notte', resa: 'notte', altrimenti: 'fallito' } },
        { text: 'Accendere un fuoco davanti alla tana e tenerli dentro fino all\'alba', minuti: 300, effects: [{ type: 'forza', delta: -15 }],
          caso: [{ p: 0.6, vai: 'ritorno', reply: 'All\'alba il branco fugge verso le montagne, e non torna.' },
                 { p: 0.4, vai: 'notte', reply: 'Il fuoco si spegne prima dell\'alba. I lupi escono da un\'altra parte.' }] },
        NON_ORA,
      ],
    },
    ritorno: {
      dove: { porta: 'cappella' }, proposito: 'Tornare dal prete del villaggio.',
      titolo: 'Il prete', testo: 'Il prete ti ascolta e suona la campana. La gente esce dalle case.',
      opzioni: [
        { text: 'Accettare quel poco che offrono', minuti: 30, vai: 'riuscito', reply: 'Una manciata di monete, pane, e tutti che ti toccano il mantello.' },
        { text: 'Non volere niente', minuti: 30, vai: 'riuscito', ricompensa: { onore: 2, esperienza: 10, oggetto: 'Pane e formaggio', fatto: 'villaggio.lupi.grato' },
          reply: 'Il prete ti benedice davanti a tutti.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 4, onore: 1, esperienza: 10, oggetto: 'Carne secca e mele' },
  fallimento: { testo: 'Il branco tornerà a scendere dal bosco.', esperienza: 3 },
});

// ─── Il dispaccio per il valico (stima o tradimento) ────────────────────────
Incarichi.registra({
  id: 'errante.dispaccio', fase: 'errante', titolo: 'Il dispaccio sigillato', rischio: 3, committente: 'casata',
  oggetto: 'Dispaccio sigillato',                       // nello zaino finché l'incarico è aperto (js/incarichi.js, _oggetto)
  libro: { riuscito: '{K} portò un dispaccio sigillato {A:di} da {L} fino al valico, su strade sorvegliate dai nemici.',
    fallito: 'Un dispaccio {A:di}, affidato a {K} a {L}, non arrivò al valico come doveva.' },
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'palazzo', luogo: 'ovunque' }, chi: 'Il castellano', prob: 0.4, durata: 3,
    testo: 'Il castellano della {casata} ti consegna un rotolo col sigillo rosso. «Alla torre di guardia del valico. Lo aspettano. La {rivale} ha occhi su quella strada: non fermarti, e non darlo a nessuno.»',
    accetta: 'Prendere il dispaccio',
    voce: { chi: 'Voce di guarnigione', testo: 'Un castellano cerca un cavaliere fidato per un messaggio al valico.',
      varianti: ['{Al castello|A palazzo} serve un cavaliere {fidato|che tenga la bocca chiusa} per portare un messaggio fino al valico.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 2500 }, proposito: 'Portare il dispaccio alla torre del valico.',
      titolo: 'Un uomo sulla strada', testo: 'Un uomo ben vestito ti aspetta seduto su un sasso, il cavallo che bruca. «Porti qualcosa della {casata}, vero? La {rivale} lo pagherebbe bene. Molto bene.» Mostra una borsa gonfia.',
      opzioni: [
        { text: 'Rifiutare e proseguire', caso: [{ p: 0.6, vai: 'torre', reply: 'Alza le spalle e ti lascia passare. Per ora.' },
          { p: 0.4, vai: 'agguato', reply: 'Fischia. Dagli alberi escono due uomini armati.' }] },
        { text: 'Vendere il dispaccio alla {rivale}', vai: 'venduto' },
        { text: 'Fingere di trattare e colpirlo', combat: { enemy: 'casata.soldato', vittoria: 'torre', stallo: 'torre', fuga: 'torre', altrimenti: 'fallito' } },
      ],
    },
    agguato: {
      dove: { qui: true }, proposito: 'Portare il dispaccio alla torre del valico.',
      titolo: 'Agguato', testo: 'Ti circondano. Il dispaccio pesa nella camicia.',
      opzioni: [{ text: 'Aprirti la strada', combat: { enemy: 'casata.soldato', vittoria: 'torre', stallo: 'torre', fuga: 'torre', altrimenti: 'fallito' } }],
    },
    venduto: {
      prende: null,
      dove: { qui: true }, proposito: 'Il dispaccio.',
      titolo: 'Il prezzo', testo: 'L\'uomo spezza il sigillo, legge, sorride. Ti lancia la borsa. «La {rivale} si ricorderà di te.»',
      opzioni: [{ text: 'Prendere la borsa', vai: 'riuscito', ricompensa: { oro: 20, onore: -2, esperienza: 6, rep: { committente: -3, rivale: 2 }, fatto: 'dispaccio.venduto' },
        reply: 'Pesa, la borsa. Anche qualcos\'altro, dentro di te.' }],
    },
    torre: {
      prende: null,
      dove: { sito: ['sentinella', 'ospizio'], entro: 10000, max: 14000 }, proposito: 'Consegnare il dispaccio alla torre del valico.',
      titolo: 'La torre', testo: 'Il capoposto rompe il sigillo davanti a te e si fa scuro in volto. «Lo temevamo. Torna dal castellano e digli che terremo il passo.»',
      opzioni: [{ text: 'Ripartire con la risposta', minuti: 30, vai: 'ritorno' }, NON_ORA],
    },
    ritorno: {
      dove: { porta: 'palazzo' }, proposito: 'Riferire al castellano della {casata}.',
      titolo: 'Il castellano', testo: 'Il castellano ascolta la risposta e batte il pugno sul tavolo, soddisfatto.',
      opzioni: [{ text: 'Ricevere la paga', minuti: 15, vai: 'riuscito' }, NON_ORA],
    },
  },
  ricompensa: { oro: 10, esperienza: 12, rep: { committente: 1, rivale: -1 } },
  fallimento: { testo: 'Il dispaccio non è arrivato. La {casata} lo saprà.', esperienza: 3, rep: { committente: -1 } },
});

// ═══ Lotto 4: dopo l'investitura, sulle strade (docs/MISSIONI.md §3) ═══════════════════════════════════════════════

// ─── La scorta al carro (carri3d.js: carri.vicini, trattieni, esito) ─────────
Incarichi.registra({
  id: 'errante.scorta', fase: 'errante', titolo: 'Il carro del mercante', rischio: 3,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato', luogo: 'ovunque' }, chi: 'Un mercante', prob: 0.5, durata: 3,
    testo: 'Un mercante di panni ti trattiene per la manica. «I miei carri escono da qui ogni giorno, e ogni giorno ne manca un pezzo all\'arrivo. Mettiti al fianco del primo carro che vedi uscire sulla strada e non lasciarlo finché non arriva. Il carrettiere ti paga alla meta.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di mercato', testo: 'Un mercante cerca una spada che accompagni i suoi carri sulla strada.',
      varianti: ['{I mercanti|Un mercante di passaggio} {non si fida|non si fidano} delle strade: cerca chi scorti i carri{ fuori da {borgo}|}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'incontro',
  tappe: {
    incontro: {
      dove: { carro: { min: 1200, max: 9000 } }, proposito: 'Trovare un carro sulla strada, vicino al borgo, e mettersi al suo fianco.',
      titolo: 'Il carro', testo: 'Il carrettiere ti squadra dall\'alto della cassetta. «Sei tu quello del mercante? Allora cammina vicino, e tieni gli occhi aperti.»',
      opzioni: [
        { text: 'Mettersi al fianco del carro', vai: 'viaggio', reply: 'Il carro riparte cigolando. Tu al suo fianco.' },
        NON_ORA,
      ],
    },
    viaggio: {
      dove: { scorta: true, lontano: 600 }, proposito: 'Scortare il carro fino alla sua meta, senza allontanarti.',
      titolo: 'In viaggio', testo: 'Il carro avanza sulla strada.', opzioni: [],
      agguato: 0.6,
      esiti: { arrivato: 'arrivo', sparito: 'fallito', abbandonato: 'perso', agguato: 'agguato', ricomincia: 'incontro' },
    },
    agguato: {
      dove: { qui: true }, proposito: 'Difendere il carro.',
      titolo: 'Agguato', testo: 'A una curva della strada, tronchi di traverso. Dai cespugli escono uomini armati di bastoni e coltelli. «Il carro resta qui. Voi potete andare.»',
      opzioni: [
        { text: 'Difendere il carro', combat: { enemy: 'banditi.boscaglia', vittoria: 'viaggio', stallo: 'viaggio', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Pagare il passaggio (8 oro)', prereq: ctx => ctx.knight.oro >= 8, prereqLabel: '(servono 8 oro)',
          effects: [{ type: 'oro', delta: -8 }], vai: 'viaggio', reply: 'Contano le monete, spostano i tronchi. Il carrettiere non dice una parola.' },
        { text: 'Lasciare il carro ai briganti', vai: 'fallito', effects: [{ type: 'onore', delta: -1 }], reply: 'Il carrettiere ti guarda andare via.' },
      ],
    },
    perso: {
      dove: { qui: true }, proposito: 'Il carro.',
      titolo: 'Il carro è lontano', testo: 'Ti volti: il carro non si vede più. Era il tuo compito restargli vicino.',
      opzioni: [{ text: 'Lasciar perdere', vai: 'fallito' }],
    },
    arrivo: {
      dove: { qui: true }, proposito: 'Riscuotere la paga.',
      titolo: 'Alla meta', testo: 'Il carro si ferma. Il carrettiere scende, si stira la schiena e fruga nella borsa.',
      opzioni: [
        { text: 'Prendere la paga', vai: 'riuscito', reply: 'Monete del mercante, contate due volte.' },
        { text: 'Lasciare al carrettiere la sua parte della paga', vai: 'riuscito', ricompensa: { oro: 9, onore: 1, esperienza: 12 },
          reply: 'Il carrettiere ti batte una mano sulla spalla.' },
      ],
    },
  },
  ricompensa: { oro: 14, esperienza: 12 },
  fallimento: { testo: 'Il mercante saprà che il carro non è arrivato con te.', esperienza: 3 },
});

// ═══ Lotto 5 (30/11/2026): carro rubato, voci intrecciate, confine conteso, chiusa del mulino ═══════════════════════

// ─── Il carro rubato (inseguire un carro sulla strada) ───────────────────────
Incarichi.registra({
  id: 'errante.carroRubato', fase: 'errante', titolo: 'Il carro rubato', rischio: 3,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato', luogo: 'ovunque', oltre: 3000 }, chi: 'Un mercante di sale', prob: 0.35, durata: 2,
    testo: 'Un mercante di sale si strappa la barba. «Stanotte mi hanno preso il carro, coi sacchi e la mula. L\'hanno visto andar via sulla strada maestra, a passo d\'uomo: non hanno fretta, i cani. Riportamelo e avrai la tua parte.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di mercato', testo: 'A un mercante hanno rubato un carro di sale; paga chi glielo riporta.',
      varianti: ['Un carro di sale {è sparito|se l\'è preso qualcuno} sulla strada: il mercante {paga bene|promette una ricompensa} a chi glielo riporta.'] },
  },
  scadenza: 30 * 60,
  inizio: 'cerca',
  tappe: {
    cerca: {
      dove: { carro: { min: 1500, max: 12000, entro: 500 } }, proposito: 'Trovare il carro rubato sulla strada, vicino al borgo.',
      titolo: 'Laggiù, sulla strada', testo: 'Un carro avanza lento davanti a te. Sacchi bianchi, una mula grigia: è quello. Chi guida non si è ancora voltato.',
      opzioni: [
        { text: 'Inseguirlo', vai: 'insegui', reply: 'Affretti il passo. Non devi perderlo di vista.' },
        NON_ORA,
      ],
    },
    insegui: {
      dove: { scorta: true, insegui: true, vicino: 30, lontano: 2500 }, proposito: 'Raggiungere il carro rubato prima che arrivi alla meta.',
      titolo: 'L\'inseguimento', testo: 'Il carro avanza sulla strada.', opzioni: [],
      esiti: { raggiunto: 'raggiunto', arrivato: 'scappato', sparito: 'scappato', abbandonato: 'scappato', ricomincia: 'cerca' },
    },
    raggiunto: {
      dove: { qui: true }, proposito: 'Riprendere il carro.',
      titolo: 'I ladri', testo: 'Ti affianchi alla mula. Sulla cassetta due uomini con i coltelli alla cintura; uno ha ancora la paglia del fienile nei capelli. «Che vuoi, cavaliere?»',
      opzioni: [
        { text: 'Ordinare di scendere e lasciare il carro',
          caso: [{ p: 0.4, vai: 'ripreso', reply: 'Si guardano, poi saltano giù e spariscono fra i campi.' },
                 { p: 0.6, vai: 'lotta', reply: 'Il più grosso ride e scende col coltello in mano.' }] },
        { text: 'Tirarli giù dalla cassetta', combat: { enemy: 'banditi.ladro', vittoria: 'ripreso', stallo: 'ripreso', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Lasciarli andare: due contro uno', vai: 'fallito', reply: 'Li guardi allontanarsi.' },
      ],
    },
    lotta: {
      dove: { qui: true }, proposito: 'Riprendere il carro.',
      titolo: 'Il coltello', testo: 'Il ladro avanza piegato, il coltello basso.',
      opzioni: [{ text: 'Affrontarlo', combat: { enemy: 'banditi.ladro', vittoria: 'ripreso', stallo: 'ripreso', fuga: 'fallito', altrimenti: 'fallito' } }],
    },
    ripreso: {
      dove: { porta: 'mercato' }, proposito: 'Riportare il carro al mercante.',
      titolo: 'Il mercante di sale', testo: 'Il mercante corre incontro alla mula e le abbraccia il collo, prima ancora di guardare i sacchi.',
      opzioni: [
        { text: 'Riscuotere la parte promessa', minuti: 15, vai: 'riuscito', reply: 'Conta le monete due volte, e te ne dà una in più.' },
        { text: 'Tenere per te un sacco di sale, come parte', minuti: 15, vai: 'riuscito', ricompensa: { oro: 20, onore: -1, esperienza: 12 },
          reply: 'Il mercante stringe le labbra, ma non osa dire niente.' },
        NON_ORA,
      ],
    },
    scappato: {
      dove: { qui: true }, proposito: 'Il carro.',
      titolo: 'Sparito', testo: 'Il carro non si vede più. Le ruote hanno lasciato il solco, poi il selciato le ha cancellate.',
      opzioni: [{ text: 'Tornare dal mercante a mani vuote', vai: 'fallito' }],
    },
  },
  ricompensa: { oro: 14, esperienza: 14 },
  fallimento: { testo: 'Il sale del mercante non tornerà.', esperienza: 3 },
});

// ─── La paga del capitano (una voce che porta a un'altra voce) ───────────────
Incarichi.registra({
  id: 'errante.capitano', fase: 'errante', titolo: 'La paga del capitano', rischio: 3,
  libro: { peso: 4,
    riuscito: 'A {L} un vecchio soldato affidò a {K} la ricerca della paga perduta della sua compagnia, e {K} la ritrovò.',
    fallito: 'La paga perduta di una vecchia compagnia, cercata da {K} per un soldato di {L}, restò dov\'era.' },
  offerta: {
    dove: { porta: 'taverna', luogo: 'borgo', oltre: 2000 }, chi: 'Un vecchio soldato', prob: 0.35, durata: 4,
    testo: 'Un vecchio soldato senza due dita ti fa sedere. «Il mio capitano morì con la paga della compagnia addosso. Prima di morire la nascose, e lo disse solo all\'eremita che lo confessò. L\'eremita vive ancora, qui vicino. Io sono troppo vecchio per andarci. Dividiamo?»',
    accetta: 'Accettare', rifiuta: 'Non credergli',
    voce: { chi: 'Voce di taverna', testo: 'Un vecchio soldato racconta di una paga nascosta da un capitano morto. Cerca qualcuno che vada a vedere.',
      varianti: ['{In un angolo della taverna|Al bancone} un vecchio soldato parla di una paga mai riscossa, nascosta da un capitano {morto|che non è più tornato}.'] },
  },
  scadenza: 4 * 24 * 60,
  inizio: 'eremita',
  tappe: {
    eremita: {
      dove: { sito: ['eremo', 'ospizio'], max: 15000 }, ore: 'giorno', proposito: 'Chiedere all\'eremita del capitano.',
      titolo: 'L\'eremita', testo: 'Il vecchio eremita ti ascolta senza alzare gli occhi dal suo orto. «Il capitano. Sì. Non mi disse dove, mi disse da chi: da chi tiene le chiavi di un posto che nessuno apre.»',
      opzioni: [
        { text: 'Lasciargli un\'offerta per la sua cella (3 oro)', prereq: ctx => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
          effects: [{ type: 'oro', delta: -3 }], minuti: 30, vai: 'grotta', fatto: 'capitano.grotta',
          reply: '«Allora ascolta. C\'è una grotta, non lontano. Il capitano ci teneva il suo cane, e il cane è ancora lì: il figlio di quel cane, almeno.»' },
        { text: 'Aiutarlo a vangare l\'orto (2 ore)', minuti: 120, effects: [{ type: 'forza', delta: -10 }], vai: 'grotta', fatto: 'capitano.grotta',
          reply: 'Alla fine si asciuga la fronte. «La grotta, non lontano. Fai attenzione a ciò che ci vive.»' },
        { text: 'Dire che la reliquia delle rovine è stata venduta, e da chi', serveFatto: 'reliquia.venduta', minuti: 15, vai: 'grotta', fatto: 'capitano.grotta',
          effects: [{ type: 'onore', delta: -1 }], reply: 'L\'eremita ti guarda a lungo. «Allora sei uno che sa tacere poco. Va\' alla grotta, e non tornare.»' },
        NON_ORA,
      ],
    },
    grotta: {
      dove: { sito: ['grotta', 'rovina', 'abbandonato'], max: 14000 }, attende: ['eremita'], proposito: 'Cercare la paga del capitano nel posto indicato dall\'eremita.',
      titolo: 'Il nascondiglio', testo: 'All\'imbocco, ossa rosicchiate. Dal buio un ringhio basso.',
      opzioni: [
        { text: 'Entrare con la spada in mano', combat: { enemy: 'bestie.lupo', vittoria: 'cassa', stallo: 'cassa', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Gettare dentro della carne per ammansirlo', prereq: _incHaCarne, prereqLabel: '(serve carne secca nello zaino)',
          effects: [_incTogliCarne], vai: 'cassa', reply: 'Mastica, ti guarda, si sdraia. Ti lascia passare.' },
        NON_ORA,
      ],
    },
    cassa: {
      prende: 'Cassetta del capitano',
      dove: { qui: true }, proposito: 'Decidere della paga del capitano.',
      titolo: 'La cassetta', testo: 'Sotto una pietra smossa, una cassetta di ferro arrugginita. Dentro, monete di una casata che non esiste più, e una lista di nomi: la compagnia.',
      opzioni: [
        { text: 'Portare la metà al vecchio soldato, come promesso', vai: 'soldato' },
        { text: 'Tenere tutto e non tornare in taverna', vai: 'riuscito', ricompensa: { oro: 22, onore: -1, esperienza: 12 }, reply: 'Il vecchio aspetterà.' },
      ],
    },
    soldato: {
      dove: { porta: 'taverna' }, proposito: 'Portare la metà al vecchio soldato.',
      titolo: 'Il vecchio soldato', testo: 'Il vecchio legge la lista dei nomi muovendo le labbra. A ogni nome un ricordo.',
      opzioni: [
        { text: 'Dividere a metà', minuti: 30, vai: 'riuscito', reply: '«Il capitano sarebbe contento. Era un uomo giusto. Come te.»' },
        { text: 'Lasciargli tutto', minuti: 30, vai: 'riuscito', ricompensa: { oro: 0, onore: 2, esperienza: 16 }, reply: 'Gli tremano le mani. Non dice niente: ti stringe il braccio.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 13, onore: 1, esperienza: 14 },
  fallimento: { testo: 'La paga del capitano resta dov\'è.', esperienza: 4 },
});

// ─── La pietra di confine (casata contro rivale) ─────────────────────────────
Incarichi.registra({
  id: 'errante.confine', fase: 'errante', titolo: 'La pietra di confine', rischio: 3, committente: 'casata',
  libro: { riuscito: 'Per conto {A:di}, {K} vegliò di notte su una pietra di confine contesa presso {L}, e il pascolo restò {A:a}.',
    fallito: 'La pietra di confine contesa presso {L} non tornò al suo posto, e {A} persero il pascolo nonostante {K}.' },
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo', oltre: 3000 }, chi: 'Il fattore della casata', prob: 0.35, durata: 3,
    testo: 'Il fattore della {casata} batte il dito su una mappa. «La {rivale} ha spostato una pietra di confine di notte, e ora pretende il pascolo. Va\' a rimetterla al suo posto, di notte come loro. Senza far rumore, se puoi.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di palazzo', testo: 'Due casate litigano per una pietra di confine spostata di notte.',
      varianti: ['{A palazzo|Fra i servitori della {casata}} non si parla d\'altro: una pietra di confine {spostata|sparita} di notte, e due casate ai ferri corti.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'pietra',
  tappe: {
    pietra: {
      dove: { fuori: true, oltre: 2500 }, ore: 'notte', proposito: 'Rimettere la pietra di confine al suo posto, di notte.',
      titolo: 'La pietra', testo: 'Nel pascolo, la pietra con lo stemma scalpellato è piantata dove non dovrebbe. Più in là, un fuoco: due uomini della {rivale} la sorvegliano.',
      opzioni: [
        { text: 'Spostarla in silenzio, al buio (2 ore)', minuti: 120, effects: [{ type: 'forza', delta: -15 }],
          caso: [{ p: 0.6, vai: 'riferire', reply: 'La pietra scivola sul fango, un palmo alla volta. Le guardie non si accorgono di niente.' },
                 { p: 0.4, vai: 'scoperto', reply: 'Un sasso rotola. «Chi va là?»' }] },
        { text: 'Cacciare le guardie', combat: { enemy: 'casata.soldato', vittoria: 'riferire', stallo: 'scoperto', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Pagare le guardie perché guardino altrove (6 oro)', prereq: ctx => ctx.knight.oro >= 6, prereqLabel: '(servono 6 oro)',
          effects: [{ type: 'oro', delta: -6 }], minuti: 60, vai: 'riferire', reply: 'Intascano, si voltano verso il fuoco. Ti danno anche una mano.' },
        NON_ORA,
      ],
    },
    scoperto: {
      dove: { qui: true }, proposito: 'Le guardie.',
      titolo: 'Scoperto', testo: 'Le guardie della {rivale} ti puntano la lancia. «Il cavaliere della {casata}. Lo sapevamo.»',
      opzioni: [
        { text: 'Combattere', combat: { enemy: 'casata.soldato', vittoria: 'riferire', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Andarsene', vai: 'fallito', reply: 'Ti lasciano andare, ridendo.' },
      ],
    },
    riferire: {
      dove: { porta: 'palazzo' }, proposito: 'Riferire al fattore.',
      titolo: 'Il fattore', testo: 'Il fattore ascolta e si sfrega le mani. «Domani manderò i pastori. E vedremo chi pretende cosa.»',
      opzioni: [{ text: 'Riscuotere', minuti: 15, vai: 'riuscito', reply: 'Ti paga, e ti versa da bere.' }, NON_ORA],
    },
  },
  ricompensa: { oro: 12, esperienza: 14, rep: { committente: 1, rivale: -1 } },
  fallimento: { testo: 'La pietra resta dove l\'hanno messa.', esperienza: 3, rep: { committente: -1 } },
});

// ─── La chiusa del mulino (villaggio, di notte) ──────────────────────────────
Incarichi.registra({
  id: 'errante.chiusa', fase: 'errante', titolo: 'La chiusa del mulino', rischio: 2, perLuogo: true,
  offerta: {
    dove: { porta: 'cappella', luogo: 'villaggio' }, chi: 'Il mugnaio', prob: 0.35, durata: 4,
    testo: 'Il mugnaio ha la farina fin nelle sopracciglia. «Qualcuno di notte apre la chiusa e mi lascia la ruota all\'asciutto. Tre notti di fila. Se lo prendi, ti pago in pane e in monete.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di campagna', testo: 'Un mugnaio cerca chi gli apre la chiusa di notte.',
      varianti: ['{Un mugnaio|Il mugnaio di un mulino qui attorno} {giura|dice} che qualcuno gli apre la chiusa di notte, e cerca chi faccia la guardia.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'chiusa',
  tappe: {
    chiusa: {
      dove: { sito: ['mulino'], max: 6000 }, ore: 'notte', proposito: 'Vegliare la chiusa del mulino, di notte.',
      titolo: 'La chiusa', testo: 'L\'acqua gorgoglia nel canale. Verso mezzanotte un\'ombra scende lungo l\'argine, con un palo in spalla.',
      opzioni: [
        { text: 'Aspettare che apra, poi prenderlo', minuti: 60,
          caso: [{ p: 0.6, vai: 'preso', reply: 'Lo afferri per il colletto mentre fa leva. È un ragazzo.' },
                 { p: 0.4, vai: 'fuga', reply: 'Ti sente, lascia il palo e scappa nei campi.' }] },
        { text: 'Gridare per spaventarlo', vai: 'fuga', reply: 'L\'ombra scappa. Stanotte non tornerà, ma domani sì.' },
        NON_ORA,
      ],
    },
    fuga: {
      dove: { sito: ['mulino'], max: 6000 }, ore: 'notte', proposito: 'Tornare alla chiusa un\'altra notte.',
      titolo: 'Di nuovo la chiusa', testo: 'Stessa ora, stessa ombra. Stavolta ti sei nascosto meglio.',
      opzioni: [{ text: 'Prenderlo', minuti: 60, vai: 'preso', reply: 'Stavolta non scappa.' }, NON_ORA],
    },
    preso: {
      dove: { qui: true }, proposito: 'Decidere del ragazzo.',
      titolo: 'Il ragazzo', testo: '«Mi manda il padrone del mulino a valle! Se la ruota di sopra gira, la sua no. Mi dà un soldo a notte…»',
      opzioni: [
        { text: 'Portarlo dal mugnaio', vai: 'riuscito', reply: 'Il mugnaio gli tira le orecchie e ti paga. «Col mulino di sotto parlerò io.»' },
        { text: 'Lasciarlo andare e dire al mugnaio chi lo manda', vai: 'riuscito', ricompensa: { oro: 4, onore: 1, esperienza: 10, fatto: 'mulino.valle' },
          reply: 'Il ragazzo corre via. Il mugnaio ascolta, e annuisce: «Meglio così. Le liti fra mulini durano più dei mugnai.»' },
      ],
    },
  },
  ricompensa: { oro: 6, esperienza: 10 },
  fallimento: { testo: 'La ruota del mulino resta all\'asciutto.', esperienza: 2 },
});

// ─── Il mulo del mercante (all'osteria di crocevia; CASE, #627: il mercante col carro fermo) ─────────────────────
Incarichi.registra({
  id: 'errante.mulo', fase: 'errante', titolo: 'Il mulo del mercante', rischio: 1, perLuogo: true,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'taverna', luogo: 'villaggio', sito: ['osteria'] }, chi: 'Un mercante', prob: 0.5, durata: 3,
    testo: 'Un mercante dal naso rosso ti fa posto alla pergola. «Il mio mulo, stanotte. Un cane, un lampo, chissà: ha strappato la cavezza ed è sparito nei campi, e il carro resta qui a fare la muffa. Ha una campanella al collo, lo senti prima di vederlo. Riportamelo e non te ne pentirai.»',
    accetta: 'Andare a cercarlo',
    voce: { chi: 'Voce di strada', testo: 'All\'osteria del crocevia un mercante ha perso il mulo e non può ripartire.',
      varianti: ['{All\'osteria del crocevia|Giù all\'osteria} c\'è un mercante {fermo col carro|che bestemmia}: gli è scappato il mulo{ nella notte|}.'] },
  },
  scadenza: 24 * 60,
  inizio: 'mulo',
  tappe: {
    mulo: {
      dove: { fuori: true, oltre: 600 }, ore: 'giorno', proposito: 'Ritrovare il mulo del mercante, nei campi attorno all\'osteria.',
      titolo: 'La campanella',
      testo: 'Un tintinnio fra le stoppie. Il mulo bruca tranquillo, la cavezza spezzata che gli pende dal muso. Alza un orecchio verso di te, poi l\'altro.',
      opzioni: [
        { text: 'Avvicinarti piano, parlandogli', minuti: 40,
          caso: [{ p: 0.75, vai: 'ritorno', reply: 'Si lascia prendere la cavezza con un sospiro, come se ti aspettasse.' },
                 { p: 0.25, vai: 'calcio', reply: 'All\'ultimo passo scarta di lato.' }] },
        { text: 'Afferrare la cavezza di slancio', minuti: 10,
          caso: [{ p: 0.5, vai: 'ritorno', reply: 'La stringi al primo colpo. Il mulo sbuffa, offeso.' },
                 { p: 0.5, vai: 'calcio', reply: 'Il mulo è più svelto di te.' }] },
        NON_ORA,
      ],
    },
    calcio: {
      dove: { qui: true }, proposito: 'Ritrovare il mulo del mercante.',
      titolo: 'Il calcio',
      testo: 'Uno zoccolo ti sfiora il fianco; il mulo trotta via di venti passi e si rimette a brucare, come se niente fosse.',
      opzioni: [
        { text: 'Riprovare con pazienza', minuti: 60, effects: [{ type: 'forza', delta: -5 }], vai: 'ritorno',
          reply: 'Ci vuole un\'ora e tutto il fiato, ma alla fine la cavezza è tua.' },
        { text: 'Lasciarlo ai campi', vai: 'fallito', reply: 'Il mulo resta a brucare. Il mercante dovrà comprarne un altro.' },
      ],
    },
    ritorno: {
      dove: { porta: 'taverna' }, proposito: 'Riportare il mulo al mercante, all\'osteria.',
      titolo: 'Il mercante',
      testo: 'Il mercante corre fuori dalla pergola e abbraccia il mulo per il collo, che non gradisce. «Benedetto! Il carro riparte domattina.»',
      opzioni: [
        { text: 'Accettare la paga', vai: 'riuscito', reply: 'Quattro monete, e un boccale offerto alla pergola.' },
        { text: 'Lasciargli la paga: ha già perso un giorno', vai: 'riuscito', ricompensa: { onore: 1, esperienza: 5 },
          reply: 'Il mercante ti guarda come si guarda un santo, o un matto. «Lungo la mia strada si saprà.»' },
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 4 },
  fallimento: { testo: 'Il mulo non è tornato. Il carro del mercante resta all\'osteria.', esperienza: 0 },
});

// ─── L'acqua della sorgente (Vagare, PR 5: i posti naturali come mete; dove.variante, Naturali.chiave) ──────────
Incarichi.registra({
  id: 'errante.sorgente', fase: 'errante', titolo: 'L\'acqua della sorgente', rischio: 1, perLuogo: true,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'guaritore', luogo: 'ovunque' }, chi: 'Il guaritore', prob: 0.35, durata: 4,
    testo: 'Il guaritore pesta qualcosa nel mortaio senza alzare gli occhi. «Ho un bambino con la febbre che non scende. Mi serve acqua viva, fredda, presa dove esce dalla roccia: quella dei pozzi qui è buona per le bestie. C\'è una sorgente, fuori. Riempimi questa fiasca e portamela entro domani.»',
    accetta: 'Prendere la fiasca',
    voce: { chi: 'Voce di strada', testo: 'Il guaritore cerca qualcuno che gli porti acqua di sorgente per un bambino malato.',
      varianti: ['{Il guaritore|Quello delle erbe} {cerca|vuole} {qualcuno con le gambe buone|un uomo a cavallo}: gli serve acqua di sorgente{ per un bambino|, e in fretta}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'sorgente',
  tappe: {
    sorgente: {
      persona: { ruolo: 'contadino', nome: 'Un pastore' },
      dove: { sito: ['naturale'], variante: ['polla'], entro: 9000 }, ore: 'giorno', proposito: 'Riempire la fiasca alla sorgente.',
      titolo: 'La sorgente',
      testo: 'L\'acqua esce fredda fra i sassi. Ma un pastore ci ha portato le pecore a bere, e le bestie pestano la conca: l\'acqua è torbida di fango.',
      opzioni: [
        { text: 'Aspettare che il gregge se ne vada', minuti: 90, vai: 'ritorno',
          reply: 'Le pecore si allontanano belando. Il fango si posa piano; riempi la fiasca dove l\'acqua esce dal sasso.' },
        { text: 'Chiedere al pastore di spostare le bestie', minuti: 20,
          caso: [{ p: 0.7, vai: 'ritorno', reply: 'Il pastore fischia al cane e il gregge si sposta. «Per un bambino, sì.»' },
                 { p: 0.3, vai: 'pastore', reply: 'Il pastore sputa per terra. «L\'acqua è di tutti, cavaliere. Anche delle mie pecore.»' }] },
        NON_ORA,
      ],
    },
    pastore: {
      dove: { qui: true }, proposito: 'Riempire la fiasca alla sorgente.',
      titolo: 'Il pastore',
      testo: 'Il pastore si appoggia al bastone e non si muove. Il cane ti guarda, il gregge continua a bere.',
      opzioni: [
        { text: 'Dargli una moneta perché sposti le pecore (1 oro)', minuti: 15,
          prereq: ctx => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)',
          effects: [{ type: 'oro', delta: -1 }], vai: 'ritorno', reply: 'La moneta sparisce nella bisaccia. Un fischio, e il gregge se ne va.' },
        { text: 'Aspettare, testardo quanto lui', minuti: 150, effects: [{ type: 'forza', delta: -4 }], vai: 'ritorno',
          reply: 'Alla fine è lui a stancarsi. L\'acqua torna chiara, e la fiasca si riempie.' },
      ],
    },
    ritorno: {
      dove: { porta: 'guaritore' }, proposito: 'Portare l\'acqua della sorgente al guaritore.',
      titolo: 'Il guaritore',
      testo: 'Il guaritore stappa la fiasca, annusa, ne versa un dito in una tazza. Annuisce. «Fredda come deve essere.»',
      opzioni: [
        { text: 'Consegnare la fiasca', vai: 'riuscito', reply: 'Il guaritore ti paga e torna al mortaio. «Domani il bambino starà meglio. Forse.»' },
      ],
    },
  },
  ricompensa: { oro: 3, esperienza: 4 },
  fallimento: { testo: 'L\'acqua della sorgente non è arrivata. Il guaritore si è arrangiato con quella del pozzo.', esperienza: 0 },
});

// ─── La tana del lupo (Vagare, PR 5: i posti naturali come mete) ─────────────────────────────────────────────────
Incarichi.registra({
  id: 'errante.tana', fase: 'errante', titolo: 'La tana del lupo', rischio: 2, perLuogo: true,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'taverna', luogo: 'villaggio' }, chi: 'Un pastore', prob: 0.3, durata: 4,
    testo: 'Un pastore con la barba bruciata dal sole beve da solo. «Un lupo. Uno solo, vecchio e furbo: tre agnelli in un mese. So dov\'è la tana, sotto un albero caduto, ma io ho un bastone e lui ha i denti. Voi avete una spada.»',
    accetta: 'Andare alla tana',
    voce: { chi: 'Voce di strada', testo: 'Un pastore del villaggio cerca qualcuno che lo liberi di un lupo.',
      varianti: ['{Un lupo|Un lupo vecchio} {si porta via gli agnelli|fa strage di agnelli}{ da un mese|}, e {il pastore|i pastori} {sa dov\'è la tana|cercano un uomo armato}.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'tana',
  tappe: {
    tana: {
      dove: { sito: ['naturale'], variante: ['tana'], entro: 9000 }, ore: 'giorno', proposito: 'Trovare il lupo, alla tana sotto l\'albero caduto.',
      titolo: 'La tana',
      testo: 'Sotto la ceppaia rivoltata la terra è smossa, e fuori dalla buca ci sono ossa piccole, ancora con la lana. Dall\'ombra arriva un odore forte, selvatico.',
      opzioni: [
        { text: 'Aspettare che esca, nascosto sottovento', minuti: 120, effects: [{ type: 'forza', delta: -3 }],
          caso: [{ p: 0.6, vai: 'lupo', reply: 'Dopo due ore un muso grigio annusa l\'aria all\'imbocco. Esce.' },
                 { p: 0.4, vai: 'vuota', reply: 'Le ore passano. Il lupo non esce.' }] },
        { text: 'Fare fumo con le frasche all\'imbocco', minuti: 40,
          caso: [{ p: 0.75, vai: 'lupo', reply: 'Il fumo entra nella buca. Un ringhio, poi il lupo salta fuori dritto verso di te.' },
                 { p: 0.25, vai: 'vuota', reply: 'Il fumo esce da un\'altra parte, fra le radici: la tana ha due bocche.' }] },
        NON_ORA,
      ],
    },
    vuota: {
      dove: { qui: true }, proposito: 'Trovare il lupo.',
      titolo: 'La tana vuota',
      testo: 'Le orme fresche se ne vanno dalla seconda bocca, verso il bosco. Il lupo sa che sei qui.',
      opzioni: [
        { text: 'Seguire le orme', minuti: 60, effects: [{ type: 'forza', delta: -4 }],
          caso: [{ p: 0.6, vai: 'lupo', reply: 'Lo trovi in una forra, a muso basso. Non scappa più.' },
                 { p: 0.4, vai: 'fallito', reply: 'Le orme si perdono sui sassi. Il lupo tornerà, e lo sai.' }] },
        { text: 'Lasciar perdere', vai: 'fallito', reply: 'Torni indietro. Il pastore dovrà badare da sé ai suoi agnelli.' },
      ],
    },
    lupo: {
      dove: { qui: true }, proposito: 'Il lupo.',
      titolo: 'Il lupo', testo: 'Un lupo grigio, magro, col muso segnato di cicatrici. Ti gira attorno a distanza, poi si ferma.',
      opzioni: [
        { text: 'Affrontarlo', combat: { enemy: 'bestie.lupo', vittoria: 'ritorno', stallo: 'ritorno', fuga: 'fallito', resa: 'fallito', altrimenti: 'fallito' } },
      ],
    },
    ritorno: {
      dove: { porta: 'taverna' }, proposito: 'Dire al pastore che il lupo non tornerà.',
      titolo: 'Il pastore',
      testo: 'Il pastore ti ascolta, poi beve d\'un fiato. «Tre agnelli. Ma da domani le pecore dormono tranquille.»',
      opzioni: [
        { text: 'Accettare la paga', vai: 'riuscito', reply: 'Quattro monete, contate due volte, e un formaggio avvolto in una foglia.' },
        { text: 'Lasciargli la paga: tre agnelli bastano', vai: 'riuscito', ricompensa: { onore: 1, esperienza: 5, fatto: 'pastore.amico' },
          reply: 'Il pastore ti stringe la mano con tutte e due le sue. «Se passate dai pascoli, c\'è sempre latte per voi.»' },
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 6 },
  fallimento: { testo: 'Il lupo è ancora vivo, e gli agnelli continuano a sparire.', esperienza: 1 },
});

// ─── La farina del mugnaio (alla porta del mulino; CASE, 13/12/2026: un motivo per fermarsi) ───────────────────
Incarichi.registra({
  id: 'errante.farina', fase: 'errante', titolo: 'La farina del mugnaio', rischio: 1, perLuogo: true,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mulino', luogo: 'villaggio', sito: ['mulino'] }, chi: 'Il mugnaio', prob: 0.5, durata: 3,
    testo: 'Il mugnaio batte le mani sul grembiule e alza una nuvola bianca. «Il mio garzone si è storto una caviglia, e al villaggio aspettano la farina da ieri. Due sacchi, non di più. Hai le spalle buone: te li pago io, e là ti danno il resto.»',
    accetta: 'Caricarsi i sacchi',
    voce: { chi: 'Voce di campagna', testo: 'Un mugnaio qui attorno cerca spalle buone per portare la farina al villaggio.',
      varianti: ['{Il mugnaio|Al mulino} {cerca|cercano} qualcuno che porti {due sacchi|la farina} al villaggio: il garzone si è fatto male.'] },
  },
  scadenza: 24 * 60,
  inizio: 'consegna',
  tappe: {
    consegna: {
      persona: { ruolo: 'popolana', nome: 'Una donna infarinata' },
      dove: { sito: ['villaggio'], entro: 5000, max: 10000 }, ore: 'giorno', proposito: 'Portare i sacchi di farina al villaggio.',
      titolo: 'La farina',
      testo: 'Una donna con le maniche rimboccate ti viene incontro, il viso già sporco di crusca: è lei che fa il pane per tutti. Tasta i sacchi uno per uno, poi si ferma sull\'ultimo. «Questo è bagnato sul fondo. Il mugnaio lo sapeva?»',
      opzioni: [
        { text: 'Consegnare tutto e farsi pagare il dovuto', minuti: 20, effects: [{ type: 'forza', delta: -6 }], vai: 'riuscito',
          reply: 'Brontola, ma paga. «Digli che la prossima volta il sacco bagnato se lo tiene lui.»' },
        { text: 'Lasciarle il sacco bagnato a metà prezzo, e rimetterci del tuo', minuti: 20, effects: [{ type: 'forza', delta: -6 }], vai: 'riuscito',
          ricompensa: { oro: 2, onore: 1, esperienza: 4 },
          reply: 'Ti guarda sorpresa, poi ride. «Un cavaliere che fa i conti per la povera gente. Torna quando vuoi: per te il pane c\'è.»' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 4 },
  fallimento: { testo: 'La farina non è arrivata al villaggio. Il mugnaio se ne ricorderà.', esperienza: 0 },
});

// ═══ Lotto 7 (2/12/2026): servizio del signore, due seguiti ═════════════════════════════════════════════════════════

// ─── Il tributo del villaggio (servizio per il signore giurato) ──────────────
Incarichi.registra({
  id: 'errante.tributo', fase: 'errante', titolo: 'Il tributo', rischio: 2, committente: 'casata', giurata: true,
  libro: { riuscito: '{K}, giurato {A:a}, riscosse il tributo di un villaggio presso {L} che da tempo non pagava.',
    fallito: 'Il tributo che {A} attendevano da un villaggio presso {L} non arrivò, e {K} ne portò il peso.' },
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo' }, chi: 'Il siniscalco', prob: 0.5, durata: 3,
    testo: 'Il siniscalco della {casata} ti porge un rotolo col sigillo. «Il villaggio qui vicino non ha pagato il tributo di san Michele. Tu servi la casata: va\' a riscuoterlo. Con le buone, se basta.»',
    accetta: 'Obbedire',
    voce: { chi: 'Voce di palazzo', testo: 'Il siniscalco cerca un cavaliere giurato per riscuotere un tributo arretrato.',
      varianti: ['{Il siniscalco|A palazzo} {si lamenta|tiene il conto}: un tributo arretrato, e serve un cavaliere giurato{ alla {casata}|} che lo vada a prendere.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'villaggio',
  tappe: {
    villaggio: {
      persona: { ruolo: 'popolano', nome: 'Il capovilla' },
      dove: { sito: ['villaggio'], max: 12000 }, ore: 'giorno', proposito: 'Riscuotere il tributo al villaggio.',
      titolo: 'Il villaggio', testo: 'Il capovilla ti riceve sulla soglia, il cappello in mano. Dietro di lui granai mezzi vuoti. «La grandine, signore. Non abbiamo niente. Se prendete il grano, la fame ci ammazza.»',
      opzioni: [
        { text: 'Pretendere il tributo intero', minuti: 60, caso: [
          { p: 0.7, vai: 'riscosso', reply: 'Pagano, in silenzio. Le donne guardano dalla porta.' },
          { p: 0.3, vai: 'rivolta', reply: 'Un giovane afferra un forcone. «Questo no!»' }] },
        { text: 'Prendere la metà e garantire tu per il resto', minuti: 45, vai: 'meta', reply: 'Il capovilla ti stringe la mano tra le sue.' },
        { text: 'Pagare tu il tributo (10 oro)', prereq: ctx => ctx.knight.oro >= 10, prereqLabel: '(servono 10 oro)',
          effects: [{ type: 'oro', delta: -10 }], vai: 'riscosso', reply: 'Conti le monete sul tavolo del capovilla. Lui non sa cosa dire.' },
        NON_ORA,
      ],
    },
    rivolta: {
      dove: { qui: true }, proposito: 'Il villaggio.',
      titolo: 'I forconi', testo: 'Cinque, sei contadini con forconi e bastoni. Hanno paura, ma non si spostano.',
      opzioni: [
        { text: 'Disperderli con la spada', combat: { enemy: 'popolo.avventori', vittoria: 'riscosso', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Lasciar perdere e tornare a mani vuote', vai: 'fallito', reply: 'Ti guardano andare via senza gioia.' },
      ],
    },
    riscosso: {
      prende: 'Tributo del villaggio',
      dove: { porta: 'palazzo' }, proposito: 'Consegnare il tributo al siniscalco.',
      titolo: 'Il siniscalco', testo: 'Il siniscalco pesa il sacchetto e annota sul registro.',
      opzioni: [{ text: 'Consegnare', minuti: 15, vai: 'riuscito', reply: '«La casata non dimentica chi la serve.»' }, NON_ORA],
    },
    meta: {
      prende: 'Tributo del villaggio',
      dove: { porta: 'palazzo' }, proposito: 'Portare la metà del tributo e la tua parola per il resto.',
      titolo: 'Il siniscalco', testo: 'Il siniscalco guarda il sacchetto mezzo vuoto, poi te.',
      opzioni: [{ text: 'Dare la tua parola per il resto', minuti: 15, vai: 'riuscito', ricompensa: { oro: 2, onore: 1, esperienza: 10, rep: { committente: 0 } },
        reply: '«La tua parola. Bene. Che valga quanto il grano.»' }, NON_ORA],
    },
  },
  ricompensa: { oro: 6, esperienza: 10, rep: { committente: 1 } },
  fallimento: { testo: 'Il tributo non arriva. Il siniscalco lo annota accanto al tuo nome.', esperienza: 2, rep: { committente: -1 } },
});

// ─── I nomi della compagnia (seguito della paga del capitano) ────────────────
Incarichi.registra({
  id: 'errante.compagnia', fase: 'errante', titolo: 'I nomi della compagnia', rischio: 1, serveFatti: ['capitano.grotta'],
  libro: { peso: 4,
    riuscito: 'A {L} una vedova chiese a {K} se il nome del marito fosse fra quelli di una compagnia caduta, e {K} le portò una risposta.',
    fallito: 'Una vedova di {L} aspettò invano da {K} notizie del marito.' },
  offerta: {
    dove: { porta: 'cappella', luogo: 'ovunque' }, chi: 'Una vedova', prob: 0.5, durata: 5,
    testo: 'Una donna vestita di nero ti ferma sulla soglia della cappella. «Siete voi che avete trovato la cassetta del capitano? Mio marito era nella compagnia. Dicono che ci fosse una lista. Ditemi solo se il suo nome c\'era, e se qualcuno ha detto una messa per loro.»',
    accetta: 'Promettere di aiutarla',
    voce: { chi: 'Voce di sagrestia', testo: 'Una vedova chiede notizie della compagnia di un capitano morto anni fa.',
      varianti: ['{Alla cappella|In chiesa} una vedova chiede a tutti della compagnia di un capitano {caduto|morto} anni fa.'] },
  },
  scadenza: 5 * 24 * 60,
  inizio: 'eremo',
  tappe: {
    eremo: {
      dove: { sito: ['eremo', 'ospizio'], max: 15000 }, ore: 'giorno', proposito: 'Chiedere all\'eremita una messa per la compagnia.',
      titolo: 'L\'eremita', testo: 'L\'eremita ti riconosce. «La compagnia. Sì, ricordo i nomi: li ho scritti anch\'io, quella notte.»',
      opzioni: [
        { text: 'Chiedere una messa per i morti della compagnia (2 oro)', prereq: ctx => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)',
          effects: [{ type: 'oro', delta: -2 }], minuti: 60, vai: 'vedova', reply: 'La campana dell\'eremo suona per un\'ora. Il nome c\'è.' },
        { text: 'Chiedere solo il nome', minuti: 20, vai: 'vedova', reply: 'L\'eremita scorre la pergamena col dito. Il nome c\'è.' },
        NON_ORA,
      ],
    },
    vedova: {
      dove: { porta: 'cappella' }, proposito: 'Tornare dalla vedova.',
      titolo: 'La vedova', testo: 'La donna ti aspetta sui gradini, come se non se ne fosse mai andata.',
      opzioni: [
        { text: 'Dirle che il nome c\'era', minuti: 15, vai: 'riuscito', reply: 'Chiude gli occhi. «Allora non è sparito. Grazie, cavaliere.»' },
        { text: 'Dirle anche della messa', serveFatto: 'capitano.grotta', minuti: 15, vai: 'riuscito', ricompensa: { onore: 2, esperienza: 6 },
          reply: 'Ti bacia la mano prima che tu possa ritrarla.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { onore: 1, esperienza: 6 },
  fallimento: { testo: 'La vedova continuerà ad aspettare.', esperienza: 1 },
});

// ─── La lite dei mulini (seguito della chiusa del mulino) ────────────────────
Incarichi.registra({
  id: 'errante.mulini', fase: 'errante', titolo: 'La lite dei mulini', rischio: 2, serveFatti: ['mulino.valle'], perLuogo: true,
  libro: { peso: 4,
    riuscito: 'A {L} due mugnai non si rivolgevano più la parola; fu {K} a rimetterli allo stesso tavolo.',
    fallito: '{K} provò a mettere pace fra i mugnai di {L}, ma la lite restò aperta.' },
  offerta: {
    dove: { porta: 'cappella', luogo: 'villaggio' }, chi: 'Il prete del villaggio', prob: 0.5, durata: 5,
    testo: 'Il prete ti prende in disparte. «Sappiamo che sei stato tu a scoprire chi apriva la chiusa. Ora i due mugnai non si parlano, e le famiglie si guardano storto. Tu sei estraneo a tutti e due: se li metti d\'accordo, ti ascolteranno.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di campagna', testo: 'Due mugnai litigano per l\'acqua; il prete cerca qualcuno di fuori che li metta d\'accordo.',
      varianti: ['{Lungo il fiume|Ai mulini} due mugnai {si contendono|si rubano} l\'acqua, e il prete cerca uno di fuori che li metta d\'accordo.'] },
  },
  scadenza: 4 * 24 * 60,
  inizio: ['sopra', 'sotto'],
  tappe: {
    sopra: {
      dove: { sito: ['mulino'], max: 8000 }, ore: 'giorno', proposito: 'Parlare col mugnaio di sopra.',
      titolo: 'Il mugnaio di sopra', testo: '«L\'acqua passa prima da me. È sempre stato così, e così resta.»',
      opzioni: [
        { text: 'Proporre i turni: tre giorni a te, due a lui', minuti: 45, vai: 'prete', reply: 'Brontola, ma non dice di no.' },
        { text: 'Minacciarlo di riferire al signore', minuti: 20, vai: 'prete', effects: [{ type: 'onore', delta: -1 }], reply: 'Impallidisce. «Va bene, va bene.»' },
        NON_ORA,
      ],
    },
    sotto: {
      dove: { fuori: true, oltre: 1500 }, ore: 'giorno', proposito: 'Trovare il mugnaio di valle, lungo il fiume.',
      titolo: 'Il mugnaio di valle', testo: 'Lo trovi sulla riva a pulire le pale della ruota. «Il ragazzo? Era un errore. Ma l\'acqua mi serve.»',
      opzioni: [
        { text: 'Chiedergli di scusarsi davanti al prete', minuti: 30, vai: 'prete', reply: 'Si gratta la testa. «Se serve…»' },
        { text: 'Lasciargli 3 oro per riparare la ruota, che perde acqua', prereq: ctx => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)',
          effects: [{ type: 'oro', delta: -3 }], minuti: 60, vai: 'prete', reply: 'Con la ruota riparata gli basta meno acqua. Sorride per la prima volta.' },
        NON_ORA,
      ],
    },
    prete: {
      dove: { porta: 'cappella' }, attende: ['sopra', 'sotto'], proposito: 'Riferire al prete.',
      titolo: 'Il prete', testo: 'Il prete ascolta, annuisce, e manda a chiamare i due mugnai per domenica.',
      opzioni: [{ text: 'Assistere alla stretta di mano', minuti: 60, vai: 'riuscito', reply: 'Si stringono la mano davanti a tutti. Il villaggio applaude.' }, NON_ORA],
    },
  },
  ricompensa: { oro: 4, onore: 1, esperienza: 10 },
  fallimento: { testo: 'I due mugnai continuano a non parlarsi.', esperienza: 2 },
});

// ═══ G4: incarichi legati ai fatti del mondo (offerta.notizia: si offrono solo dove il fatto si sa per certo) ═══════
// Il luogo del fatto è una tappa ({ notizia: true }); {luogoNotizia} nei testi è il suo nome.

// ─── I razziati (villaggio, dopo una razzia vicina) ──────────────────────────
Incarichi.registra({
  id: 'errante.razziati', fase: 'errante', titolo: 'Dopo la razzia', rischio: 2,
  libro: { peso: 4,
    riuscito: 'Dopo una razzia, un contadino ferito mandò {K} da {L} a cercare la sorella fra le case bruciate, e {K} gli riportò sue notizie.',
    fallito: 'Un contadino di {L} chiese a {K} di cercare la sorella fra le case razziate, ma {K} non tornò con notizie.' },
  offerta: {
    dove: { porta: 'taverna', luogo: 'villaggio' }, chi: 'Un contadino con la testa fasciata', prob: 0.6, durata: 3,
    notizia: { tipi: ['razzia'], entro: 10000, eta: 80 },
    testo: 'Un contadino con la testa fasciata ti si siede davanti senza chiedere. «Hanno razziato {luogoNotizia}. Mia sorella sta là, e nessuno sa dirmi se è viva. Io con questa testa non arrivo in fondo al campo. Va\' a vedere, cavaliere. Portale questo pane.»',
    accetta: 'Prendere il pane',
    voce: { chi: 'Voce di locanda', testo: 'Un contadino ferito cerca qualcuno che vada a vedere un paese razziato.',
      varianti: ['{Alla locanda|Al bancone} un contadino con la testa fasciata racconta di un paese razziato{ vicino a {borgo}|}, e cerca chi vada a vedere.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'macerie',
  tappe: {
    macerie: {
      dove: { notizia: true }, ore: 'giorno', proposito: 'Cercare la sorella del contadino a {luogoNotizia}, dove hanno razziato.',
      titolo: 'Le case bruciate', testo: 'Travi annerite, un pozzo pieno di cenere, un cane che non smette di abbaiare. Chi è rimasto ti guarda dalle porte senza uscire.',
      opzioni: [
        { text: 'Cercarla casa per casa (1 ora)', minuti: 60,
          caso: [{ p: 0.6, vai: 'trovata', reply: 'Una vecchia ti indica un fienile con il mento.' },
                 { p: 0.4, vai: 'sciacalli', reply: 'Dietro l\'ultima casa senti frugare e ridere.' }] },
        NON_ORA,
      ],
    },
    sciacalli: {
      dove: { qui: true }, proposito: 'Gli sciacalli.',
      titolo: 'Sciacalli', testo: 'Un uomo smilzo rovista fra le macerie con un sacco già pieno. Ti vede e mette mano al coltello.',
      opzioni: [
        { text: 'Cacciarlo', combat: { enemy: 'banditi.ladro', vittoria: 'trovata', stallo: 'trovata', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Lasciarlo fare e cercare altrove (1 ora)', minuti: 60, vai: 'trovata', effects: [{ type: 'onore', delta: -1 }],
          reply: 'Lo lasci al suo bottino. Più in là, un fienile con la porta sbarrata da dentro.' },
      ],
    },
    trovata: {
      dove: { qui: true }, proposito: 'La sorella del contadino.',
      titolo: 'Nel fienile', testo: 'Una donna con due bambini stretti addosso. Quando senti il nome del fratello, scoppia a piangere.',
      opzioni: [
        { text: 'Darle il pane e promettere che il fratello saprà', minuti: 20, vai: 'ritorno', reply: 'Spezza il pane per i bambini prima ancora di ringraziarti.' },
        { text: 'Aiutarla a rimettere un tetto sul fienile (3 ore)', minuti: 180, effects: [{ type: 'forza', delta: -15 }], vai: 'ritorno',
          ricompensa: { oro: 4, onore: 2, esperienza: 12 }, reply: 'Alla fine il fienile ha di nuovo un tetto, storto ma asciutto.' },
      ],
    },
    ritorno: {
      dove: { porta: 'taverna' }, proposito: 'Tornare dal contadino, alla locanda.',
      titolo: 'Il contadino', testo: 'Il contadino ti aspetta con le mani strette intorno a una scodella vuota.',
      opzioni: [{ text: 'Dirgli che è viva', minuti: 15, vai: 'riuscito', reply: 'Chiude gli occhi. Ti mette in mano tutto quello che ha.' }, NON_ORA],
    },
  },
  ricompensa: { oro: 4, onore: 1, esperienza: 10 },
  fallimento: { testo: 'Il contadino non saprà niente della sorella, non da te.', esperienza: 2 },
});

// ─── Il grano dei frati (monastero, durante una carestia) ────────────────────
Incarichi.registra({
  id: 'errante.carestia', fase: 'errante', titolo: 'Il grano dei frati', rischio: 2,
  libro: { peso: 4,
    riuscito: 'Negli anni della fame, {K} portò il grano dei frati di {L} a chi non ne aveva più.',
    fallito: 'Il grano dei frati di {L}, affidato a {K}, non arrivò a chi aveva fame.' },
  offerta: {
    dove: { porta: 'cappella', luogo: 'monastero' }, chi: 'Il cellerario', prob: 0.6, durata: 3,
    notizia: { tipi: ['carestia'], entro: 15000, eta: 240 },
    testo: 'Il cellerario conta i sacchi su una tavoletta di cera. «A {luogoNotizia} manca il grano e la gente mangia le ghiande. Abbiamo grano pagato al mulino qui vicino, ma nessuno che lo porti: per strada gli affamati fermano i muli. Tu non ti fermerai.»',
    accetta: 'Portare il grano',
    voce: { chi: 'Voce di chiostro', testo: 'I frati cercano qualcuno che porti grano dove manca.',
      varianti: ['{Al chiostro|Dai frati} c\'è grano da portare dove {non ce n\'è|la gente ha fame}, e mancano braccia per la strada.'] },
  },
  scadenza: 4 * 24 * 60,
  inizio: 'mulino',
  tappe: {
    mulino: {
      dove: { sito: ['mulino'], entro: 8000, max: 12000 }, ore: 'giorno', proposito: 'Caricare il grano dei frati al mulino.',
      titolo: 'Il mulino', testo: 'Il mugnaio ha già i sacchi pronti e un mulo che non ha voglia di partire.',
      opzioni: [
        { text: 'Caricare i sacchi (1 ora)', minuti: 60, effects: [{ type: 'forza', delta: -10 }], vai: 'strada', reply: 'Quattro sacchi, legati stretti. Il mulo sbuffa.' },
        NON_ORA,
      ],
    },
    strada: {
      prende: 'Sacchi di grano dei frati',
      dove: { fuori: true, oltre: 1500 }, proposito: 'Portare il grano a {luogoNotizia}.',
      titolo: 'Gli affamati', testo: 'Una decina di uomini e donne sbarra la strada. Hanno bastoni, e occhi che guardano solo i sacchi.',
      opzioni: [
        { text: 'Lasciargli un sacco', minuti: 20, vai: 'consegna', reply: 'Lo squarciano lì, sulla strada. Nessuno ti segue.' },
        { text: 'Farti largo', combat: { enemy: 'popolo.avventori', vittoria: 'consegna', stallo: 'consegna', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Tornare indietro e girare al largo (2 ore)', minuti: 120, effects: [{ type: 'forza', delta: -10 }], vai: 'consegna',
          reply: 'Per sentieri di capre, tirando il mulo per la cavezza.' },
      ],
    },
    consegna: {
      dove: { notizia: true }, proposito: 'Portare il grano a {luogoNotizia}.',
      titolo: 'Il grano', testo: 'Appena vedono il mulo, la piazza si riempie. Un uomo del signore si fa avanti: «Lo prendo io in custodia. Lo spartiremo noi.»',
      opzioni: [
        { text: 'Spartirlo tu, casa per casa (2 ore)', minuti: 120, vai: 'riuscito', reply: 'Una scodella a testa, i bambini prima. Nessuno litiga.' },
        { text: 'Consegnarlo all\'uomo del signore', minuti: 15, vai: 'riuscito', ricompensa: { oro: 6, esperienza: 8 },
          reply: 'Ti allunga qualche moneta «per il disturbo». I sacchi spariscono in un magazzino.' },
        { text: 'Venderne una parte a chi può pagare', minuti: 60, vai: 'riuscito', ricompensa: { oro: 12, onore: -2, esperienza: 6 },
          reply: 'Chi ha monete mangia. Chi non ne ha guarda.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 3, onore: 2, esperienza: 12 },
  fallimento: { testo: 'Il grano dei frati non arriverà.', esperienza: 3 },
});

// ─── Dentro le mura (borgo, durante un assedio che tocca la casata) ──────────
Incarichi.registra({
  id: 'errante.assedio', fase: 'errante', titolo: 'Oltre le linee', rischio: 4, committente: 'casata',
  libro: { riuscito: 'Durante un assedio, {A} mandarono {K} oltre le linee nemiche, e {K} tornò a {L} con quanto gli era stato chiesto.',
    fallito: '{K} provò a passare oltre le linee dell\'assedio per conto {A:di}, senza riuscirci.' },
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo' }, chi: 'Il castellano', prob: 0.5, durata: 3,
    notizia: { tipi: ['assedio.iniziato'], entro: 30000, eta: 160, casata: 'qui' },
    testo: 'Il castellano della {casata} ha gli occhi rossi di chi non dorme. «A {luogoNotizia} c\'è l\'assedio. Questa lettera deve arrivare al nostro capitano, là, di notte, passando fra i fuochi. Se ti prendono, mangiala.»',
    accetta: 'Prendere la lettera',
    voce: { chi: 'Voce di palazzo', testo: 'Al palazzo cercano qualcuno che passi fra le linee di un assedio.',
      varianti: ['{A palazzo|Fra gli uomini {della {casata}|del signore}} si cerca chi abbia il coraggio di passare fra le linee di un assedio.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'linee',
  tappe: {
    linee: {
      dove: { notizia: true }, ore: 'notte', proposito: 'Portare la lettera al capitano della {casata}, a {luogoNotizia}, di notte.',
      titolo: 'I fuochi', testo: 'Fuochi di bivacco tutto intorno, voci, un cane. Fra due tende c\'è un buio largo quanto un uomo.',
      opzioni: [
        { text: 'Strisciare fra le tende', effects: [{ type: 'forza', delta: -15 }],
          caso: [{ p: 0.55, vai: 'capitano', reply: 'Fango fino ai gomiti. Nessuno si volta.' },
                 { p: 0.45, vai: 'sentinella', reply: 'Una mano ti afferra la caviglia.' }] },
        { text: 'Passare con la spada in pugno', combat: { enemy: 'casata.soldato', vittoria: 'capitano', stallo: 'sentinella', fuga: 'fallito', altrimenti: 'fallito' } },
        NON_ORA,
      ],
    },
    sentinella: {
      dove: { qui: true }, proposito: 'La sentinella.',
      titolo: 'La sentinella', testo: 'La sentinella urla. Altri si svegliano.',
      opzioni: [
        { text: 'Combattere', combat: { enemy: 'casata.soldato', vittoria: 'capitano', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Mangiare la lettera e arrenderti', vai: 'fallito', reply: 'Dopo una notte in catene ti lasciano andare senza armi né lettera.' },
      ],
    },
    capitano: {
      dove: { qui: true }, proposito: 'Il capitano.',
      titolo: 'Il capitano', testo: 'Il capitano legge alla luce di una lanterna coperta, poi scrive la risposta sul retro con un tizzone.',
      opzioni: [{ text: 'Prendere la risposta', minuti: 30, vai: 'ritorno', reply: '«Di\' al castellano che teniamo. Ancora per poco.»' }],
    },
    ritorno: {
      dove: { porta: 'palazzo' }, proposito: 'Portare la risposta al castellano.',
      titolo: 'Il castellano', testo: 'Il castellano legge due volte la risposta, poi la brucia.',
      opzioni: [{ text: 'Riscuotere', minuti: 15, vai: 'riuscito', reply: '«La {casata} non dimentica chi passa fra i fuochi.»' }, NON_ORA],
    },
  },
  ricompensa: { oro: 20, esperienza: 20, rep: { committente: 2, rivale: -1 } },
  fallimento: { testo: 'La lettera non è arrivata.', esperienza: 5, rep: { committente: -1 } },
});

// ─── Dopo la battaglia (ovunque, quando la battaglia è recente e vicina) ─────
Incarichi.registra({
  id: 'errante.battaglia', fase: 'errante', titolo: 'L\'anello del figlio', rischio: 3,
  libro: { peso: 4,
    riuscito: 'A {L} una madre chiese a {K} di cercare il figlio sul campo di battaglia, e {K} le portò notizie certe.',
    fallito: 'Una madre di {L} aspettò invano che {K} tornasse dal campo di battaglia con notizie del figlio.' },
  offerta: {
    dove: { porta: 'taverna', luogo: 'abitato' }, chi: 'Una donna vestita di nero', prob: 0.5, durata: 3,
    notizia: { tipi: ['battaglia'], entro: 12000, eta: 48 },
    testo: 'Una donna vestita di nero ti aspetta accanto alla porta. «Mio figlio era alla battaglia di {luogoNotizia}. Non è tornato. Trovalo, vivo o morto. Se è morto, riportami il suo anello: ha un giglio inciso.»',
    accetta: 'Promettere',
    voce: { chi: 'Voce di taverna', testo: 'Una madre cerca chi vada a cercare suo figlio dove si è combattuto.',
      varianti: ['{Una donna|Una madre} {chiede a ogni tavolo|ferma chiunque entri}: suo figlio non è tornato dalla battaglia, e cerca chi vada a vedere.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'campo',
  tappe: {
    campo: {
      dove: { notizia: true }, ore: 'giorno', proposito: 'Cercare il figlio della donna sul campo di battaglia, a {luogoNotizia}.',
      titolo: 'Il campo', testo: 'Corvi, carri rovesciati, lance spezzate piantate nel fango. Qualcuno è già passato a spogliare i morti.',
      opzioni: [
        { text: 'Cercare fra i caduti (2 ore)', minuti: 120, effects: [{ type: 'volonta', delta: -10 }],
          caso: [{ p: 0.5, vai: 'trovato', reply: 'Un giglio inciso su un anello, a una mano che si muove ancora.' },
                 { p: 0.5, vai: 'spogliatori', reply: 'Dietro un carro, voci basse e il tintinnio di un sacco.' }] },
        NON_ORA,
      ],
    },
    spogliatori: {
      dove: { qui: true }, proposito: 'Gli spogliatori di cadaveri.',
      titolo: 'Spogliatori', testo: 'Tre uomini con un sacco di anelli, fibbie e denti d\'oro. Uno di loro ha in mano un anello con un giglio.',
      opzioni: [
        { text: 'Riprenderti l\'anello con la spada', combat: { enemy: 'banditi.boscaglia', vittoria: 'trovato', stallo: 'trovato', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Comprarlo (5 oro)', prereq: ctx => ctx.knight.oro >= 5, prereqLabel: '(servono 5 oro)', effects: [{ type: 'oro', delta: -5 }], vai: 'trovato',
          reply: 'Lo mordono per vedere se le monete sono buone. L\'anello te lo lanciano. «Era ancora caldo, quello.»' },
        { text: 'Andartene', vai: 'fallito', reply: 'Li lasci al loro lavoro.' },
      ],
    },
    trovato: {
      prende: 'Anello col giglio',
      dove: { qui: true }, proposito: 'Il figlio della donna.',
      titolo: 'Il giglio', testo: 'È lui: un ragazzo con una gamba spezzata sotto un carro, la bocca secca. Respira.',
      opzioni: [
        { text: 'Caricarlo in spalla e riportarlo alla madre', effects: [{ type: 'forza', delta: -20 }], vai: 'ritorno', reply: 'Pesa poco, ma la strada è lunga.' },
        { text: 'Lasciargli l\'acqua e prendere solo l\'anello', effects: [{ type: 'onore', delta: -1 }], vai: 'ritorno',
          reply: 'Ti guarda andare via. Non dice niente.' },
      ],
    },
    ritorno: {
      dove: { porta: 'taverna' }, proposito: 'Tornare dalla donna vestita di nero.',
      titolo: 'La madre', testo: 'La donna ti vede da lontano e si alza.',
      opzioni: [{ text: 'Raccontarle', minuti: 20, vai: 'riuscito', reply: 'Ti prende le mani fra le sue. Non le lascia per un pezzo.' }, NON_ORA],
    },
  },
  ricompensa: { oro: 6, onore: 1, esperienza: 16 },
  fallimento: { testo: 'La donna aspetterà ancora, alla porta.', esperienza: 4 },
});

// ═══ G4: incarichi delle fasi della guerra (offerta.guerra: la casata del luogo è in guerra; {rivale} è il nemico) ═══
// ricompensa.guerra = punti d'aiuto alla casata nella sua guerra (aiutaInGuerra in main.js: la stima la dà la guerra).

// ─── La chiamata alle armi (borgo di una casata in guerra) ───────────────────
Incarichi.registra({
  id: 'errante.leva', fase: 'errante', titolo: 'Il villaggio di confine', rischio: 4, committente: 'casata',
  libro: { riuscito: 'In tempo di guerra, {A} mandarono {K} a difendere un villaggio di confine senza difesa, e il villaggio non cadde.',
    fallito: 'Un villaggio di confine {A:di}, affidato a {K}, cadde in mano ai nemici.' },
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo' }, chi: 'Il capitano della guarnigione', prob: 0.6, durata: 3, guerra: true,
    testo: 'Il capitano della {casata} ha una mappa piena di segni. «Siamo in guerra con la {rivale}, e i loro razziatori battono i villaggi sul confine. Uno è senza difesa. Va\' tu: tieni lontani quei cani finché non arrivano i miei.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di palazzo', testo: 'La guarnigione cerca spade per difendere i villaggi di confine.',
      varianti: ['{Il signore {signore}|Il signore} {cerca|paga} spade per i villaggi di confine{, verso {villaggio}|}: la guarnigione non basta.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'villaggio',
  tappe: {
    villaggio: {
      dove: { sito: ['villaggio'], entro: 8000, max: 12000 }, ore: 'giorno', proposito: 'Difendere un villaggio di confine dai razziatori della {rivale}.',
      titolo: 'Il villaggio', testo: 'Le donne hanno già nascosto il grano nel bosco. Dalla collina scende un drappello con i colori della {rivale}, torce in mano.',
      opzioni: [
        { text: 'Sbarrare la strada', combat: { enemy: 'casata.soldato', vittoria: 'riferire', stallo: 'riferire', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Portare via la gente nel bosco (2 ore)', minuti: 120, effects: [{ type: 'forza', delta: -15 }], vai: 'salvati',
          reply: 'Bruciano due fienili, trovano case vuote. Nessuno muore.' },
        NON_ORA,
      ],
    },
    riferire: {
      dove: { porta: 'palazzo' }, proposito: 'Riferire al capitano.',
      titolo: 'Il capitano', testo: 'Il capitano ascolta, e per la prima volta sorride. «La {rivale} ci penserà due volte, prima di tornare.»',
      opzioni: [{ text: 'Riscuotere', minuti: 15, vai: 'riuscito', reply: 'Ti paga davanti ai suoi uomini.' }, NON_ORA],
    },
    salvati: {
      dove: { porta: 'palazzo' }, proposito: 'Riferire al capitano.',
      titolo: 'Il capitano', testo: 'Il capitano storce la bocca. «Due fienili. Poteva andare peggio. Ma i razziatori sono ancora là fuori.»',
      opzioni: [{ text: 'Riscuotere', minuti: 15, vai: 'riuscito', ricompensa: { oro: 8, onore: 1, esperienza: 14 }, reply: 'Paga meno, ma paga.' }, NON_ORA],
    },
  },
  ricompensa: { oro: 18, esperienza: 20, guerra: 1 },
  fallimento: { testo: 'Il villaggio di confine è bruciato.', esperienza: 5, rep: { committente: -1 } },
});

// ─── I reduci (villaggio, dopo la fine di una guerra) ────────────────────────
Incarichi.registra({
  id: 'errante.reduci', fase: 'errante', titolo: 'I reduci', rischio: 3,
  offerta: {
    dove: { porta: 'taverna', luogo: 'villaggio' }, chi: 'Il mugnaio', prob: 0.6, durata: 3,
    notizia: { tipi: ['guerra.finita'], entro: 20000, eta: 200 },
    testo: 'Il mugnaio parla piano, guardando la porta. «La guerra è finita e i soldati sono tornati, ma senza paga. Tre di loro si sono presi il mio mulino: macinano per chi paga loro, e chi non paga resta senza farina.»',
    accetta: 'Accettare',
    voce: { chi: 'Voce di locanda', testo: 'Un mugnaio cerca chi gli liberi il mulino da certi soldati senza paga.',
      varianti: ['{Al mulino|Giù al fiume} si sono piazzati soldati senza paga, e il mugnaio cerca {chi li mandi via|una spada che li faccia sloggiare}.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'mulino',
  tappe: {
    mulino: {
      dove: { sito: ['mulino'], entro: 6000, max: 10000 }, ore: 'giorno', proposito: 'Liberare il mulino dai soldati senza paga.',
      titolo: 'Il mulino', testo: 'Tre uomini con le giubbe sbiadite di una guerra finita giocano a dadi sulla soglia. Il più vecchio ha una gamba di legno.',
      opzioni: [
        { text: 'Cacciarli', combat: { enemy: 'banditi.predone', vittoria: 'mugnaio', stallo: 'mugnaio', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Parlare con il vecchio', minuti: 30,
          caso: [{ p: 0.5, vai: 'mugnaio', reply: '«Siamo stati soldati, non ladri.» Raccolgono le loro cose e se ne vanno.' },
                 { p: 0.5, vai: 'rissa', reply: 'Il più giovane si alza di scatto. «E chi sei tu per dircelo?»' }] },
        { text: 'Pagarli perché se ne vadano (6 oro)', prereq: ctx => ctx.knight.oro >= 6, prereqLabel: '(servono 6 oro)', effects: [{ type: 'oro', delta: -6 }],
          minuti: 20, vai: 'mugnaio', reply: 'Contano le monete due volte, poi se ne vanno senza voltarsi.' },
        NON_ORA,
      ],
    },
    rissa: {
      dove: { qui: true }, proposito: 'I soldati.',
      titolo: 'La rissa', testo: 'Il giovane ha già il coltello in mano. Gli altri due si guardano.',
      opzioni: [
        { text: 'Combattere', combat: { enemy: 'banditi.predone', vittoria: 'mugnaio', stallo: 'mugnaio', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Andartene', vai: 'fallito', reply: 'Ridono alle tue spalle.' },
      ],
    },
    mugnaio: {
      dove: { porta: 'taverna' }, proposito: 'Tornare dal mugnaio, alla locanda.',
      titolo: 'Il mugnaio', testo: 'Il mugnaio ha già saputo, e ti aspetta con un sacco di farina e una borsa.',
      opzioni: [{ text: 'Riscuotere', minuti: 15, vai: 'riuscito', reply: '«Domani si macina per tutti.»' }, NON_ORA],
    },
  },
  ricompensa: { oro: 8, onore: 1, esperienza: 14 },
  fallimento: { testo: 'Il mulino resta in mano ai reduci.', esperienza: 3 },
});

// ═══ G6: incarichi di consiglio e mediazione (genere: con l'età si offrono di più, docs/ARCHI.md) ═════════════════

// ─── Il consiglio del signore (borgo, casata) ────────────────────────────────
Incarichi.registra({
  id: 'errante.consiglio', fase: 'errante', titolo: 'Il consiglio del signore', rischio: 1, committente: 'casata', genere: 'consiglio',
  libro: { riuscito: 'In un anno di raccolto cattivo, il signore {A:di} volle a {L} il consiglio di {K}, e lo ascoltò.',
    fallito: 'Il signore {A:di} chiese consiglio a {K}, a {L}, ma non ne trasse nulla di buono.' },
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo' }, chi: 'Il ciambellano', prob: 0.3, durata: 4,
    testo: 'Il ciambellano della {casata} ti accompagna in una stanza piccola, piena di carte. «Il signore deve decidere una cosa, e chi gli sta intorno dice solo quello che vuole sentirsi dire. Ha chiesto di qualcuno che abbia visto il mondo.»',
    accetta: 'Andare dal signore',
    voce: { chi: 'Voce di palazzo', testo: 'Al palazzo il signore cerca un consiglio da qualcuno che non sia dei suoi.',
      varianti: ['{Il signore {signore}|Il signore} {vuole un parere|cerca un consiglio} da qualcuno di fuori, che non sia dei suoi.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'udienza',
  tappe: {
    udienza: {
      dove: { porta: 'palazzo' }, proposito: 'Dare il tuo consiglio al signore della {casata}.',
      titolo: 'Il signore', testo: 'Il signore della {casata} non alza gli occhi dalle carte. «I villaggi non pagano le decime: il raccolto è andato male. I miei capitani dicono di prendere con la forza. Il mio tesoriere dice di aspettare. Tu?»',
      opzioni: [
        { text: 'Consigliare di aspettare che i villaggi si rimettano', minuti: 60, vai: 'riuscito', ricompensa: { oro: 4, onore: 1, esperienza: 6, rep: { committente: 1 } },
          reply: 'Il signore annuisce lentamente. «Un signore che affama i suoi non resta signore a lungo.»' },
        { text: 'Consigliare di dimezzare le decime, ma riscuoterle', minuti: 60, vai: 'riuscito',
          reply: '«Né il bastone né la carota: tutti e due a metà.» Sembra contento.' },
        { text: 'Consigliare la forza', minuti: 30, vai: 'riuscito', ricompensa: { oro: 6, onore: -1, esperienza: 4, rep: { committente: 1 } },
          reply: 'I capitani sorridono. Nei villaggi, tra qualche giorno, non sorriderà nessuno.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 5, esperienza: 6, rep: { committente: 1 } },
  fallimento: { testo: 'Il signore ha deciso senza di te.', esperienza: 1, rep: { committente: -1 } },
});

// ─── La lite dei due pozzi (villaggio, mediazione) ───────────────────────────
Incarichi.registra({
  id: 'errante.pozzi', fase: 'errante', titolo: 'La lite del pozzo', rischio: 1, genere: 'mediazione', perLuogo: true,
  libro: { peso: 4,
    riuscito: 'A {L} due famiglie si contendevano un pozzo, e {K} trovò il modo di accontentarle entrambe.',
    fallito: 'La lite del pozzo, a {L}, finì peggio di come era cominciata, e qualcuno ne diede la colpa a {K}.' },
  offerta: {
    dove: { porta: 'taverna', luogo: 'villaggio' }, chi: 'L\'oste', prob: 0.35, durata: 4,
    testo: 'L\'oste sospira. «Due famiglie, un pozzo solo, e da un mese non si parlano. Ieri sono volati i bastoni. A me serve qualcuno che li ascolti tutti e due e che nessuno dei due possa dire di parte.»',
    accetta: 'Ascoltarli',
    voce: { chi: 'Voce di locanda', testo: 'In un villaggio due famiglie litigano per un pozzo, e cercano qualcuno che metta pace.',
      varianti: ['{A {villaggio}|In un villaggio qui attorno} due famiglie {si azzuffano|non si parlano più} per un pozzo: cercano chi metta pace.'] },
  },
  scadenza: 3 * 24 * 60,
  inizio: ['prima', 'seconda'],
  tappe: {
    prima: {
      dove: { porta: 'taverna' }, proposito: 'Ascoltare la prima famiglia.',
      titolo: 'La prima famiglia', testo: 'Il capofamiglia batte il pugno sul tavolo. «Il pozzo l\'ha scavato mio padre. Gli altri sono arrivati dopo.»',
      opzioni: [{ text: 'Ascoltare fino in fondo (1 ora)', minuti: 60, vai: 'accordo', reply: 'Parla a lungo. Alla fine è più stanco che arrabbiato. «Va bene. Sentiamo cosa dicono quegli altri.»' }, NON_ORA],
    },
    seconda: {
      dove: { porta: 'mercato' }, proposito: 'Ascoltare la seconda famiglia, al mercato del villaggio.',
      titolo: 'La seconda famiglia', testo: 'La vedova che guida l\'altra famiglia ha sette figli e un orto che senz\'acqua secca. «Il pozzo è sul terreno di tutti. Lo dice il prete.»',
      opzioni: [{ text: 'Ascoltare fino in fondo (1 ora)', minuti: 60, vai: 'accordo', reply: 'Alla fine piange, ma di rabbia. «Se lui accetta, accetto anch\'io. Ma non ci credo.»' }, NON_ORA],
    },
    accordo: {
      dove: { porta: 'taverna' }, attende: ['prima', 'seconda'], proposito: 'Proporre un accordo alle due famiglie, alla locanda.',
      titolo: 'L\'accordo', testo: 'Le due famiglie, ai due lati della sala. L\'oste ha messo il vino buono sul tavolo.',
      opzioni: [
        { text: 'Turni: mattina agli uni, sera agli altri', minuti: 60, vai: 'riuscito', reply: 'Brontolano, ma si stringono la mano.' },
        { text: 'Scavare insieme un secondo pozzo (un giorno di lavoro)', minuti: 480, effects: [{ type: 'forza', delta: -25 }], vai: 'riuscito',
          ricompensa: { oro: 3, onore: 2, esperienza: 6 }, reply: 'Dopo ore di lavoro c\'è acqua nel secondo pozzo, e i figli delle due famiglie ci giocano attorno.' },
        { text: 'Dare ragione a chi ha scavato il pozzo', minuti: 30, vai: 'fallito', reply: 'La vedova esce sbattendo la porta. La lite non è finita.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 3, onore: 1, esperienza: 6 },
  fallimento: { testo: 'Al pozzo si litiga ancora.', esperienza: 1 },
});

// ─── La testimonianza (borgo, consiglio) ─────────────────────────────────────
Incarichi.registra({
  id: 'errante.testimone', fase: 'errante', titolo: 'La parola di un cavaliere', rischio: 1, genere: 'consiglio',
  libro: { peso: 4,
    riuscito: 'A {L} un notaio chiamò {K} a testimoniare in una causa fra un mercante e un orfano, e la sua parola fece giustizia.',
    fallito: 'Nella causa del mercante e dell\'orfano, a {L}, la parola di {K} non bastò a fare giustizia.' },
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo' }, chi: 'Un notaio', prob: 0.3, durata: 4,
    testo: 'Un notaio con le dita macchiate d\'inchiostro ti ferma. «Al tribunale del borgo si giudica un mercante accusato di aver ingannato un orfano. Nessuno dei testimoni è al di sopra delle parti. La parola di un cavaliere, invece, conta. Vuoi ascoltare le carte e dire cosa ne pensi?»',
    accetta: 'Ascoltare le carte',
    voce: { chi: 'Voce di palazzo', testo: 'Al tribunale del borgo cercano un testimone che non sia di nessuna delle due parti.',
      varianti: ['{Al tribunale|Davanti ai giudici}{ di {borgo}|} serve un testimone che non stia con nessuna delle due parti.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'carte',
  tappe: {
    carte: {
      dove: { porta: 'palazzo' }, proposito: 'Leggere le carte del processo al palazzo.',
      titolo: 'Le carte', testo: 'Il contratto dice una cosa, i conti un\'altra. Il mercante ha comprato la bottega del padre dell\'orfano per un quarto del suo valore, il giorno dopo il funerale.',
      opzioni: [
        { text: 'Leggere tutto con attenzione (2 ore)', minuti: 120, vai: 'aula', fatto: 'testimone.letto', reply: 'Una cifra non torna: qualcuno ha raschiato e riscritto.' },
        { text: 'Dare un\'occhiata e andare in aula', minuti: 20, vai: 'aula' },
        NON_ORA,
      ],
    },
    aula: {
      dove: { qui: true }, proposito: 'Il tribunale.',
      titolo: 'In aula', testo: 'Il giudice ti chiede cosa ne pensi. Il mercante ti guarda; l\'orfano guarda per terra.',
      opzioni: [
        { text: 'Mostrare la cifra raschiata', serveFatto: 'testimone.letto', vai: 'riuscito', ricompensa: { oro: 4, onore: 2, esperienza: 6 },
          reply: 'Il mercante impallidisce. La bottega torna all\'orfano.' },
        { text: 'Dire che il contratto ti sembra ingiusto', vai: 'riuscito', reply: 'Il giudice prende nota. Il mercante dovrà pagare la differenza.' },
        { text: 'Dire che non ci sono prove', vai: 'riuscito', ricompensa: { oro: 2, onore: -1, esperienza: 4 },
          reply: 'Il mercante ti sorride all\'uscita, e ti mette qualcosa in mano.' },
      ],
    },
  },
  ricompensa: { oro: 3, onore: 1, esperienza: 6 },
  fallimento: { testo: 'Il processo si è fatto senza di te.', esperienza: 1 },
});

// ═══ G6: addestramento dell'apprendista e cura dei covi (genere; agganci del seguito di G5 in js/seguito.js) ═════
// serveApprendista: solo con un apprendista vivo. Tappa dove: { covo: true }: il covo del cavaliere più vicino.
// ricompensa.insegna: punti di crescita all'apprendista; ricompensa.covo: struttura e/o oro per il custode.

// ─── La lezione del maestro d'armi (borgo, sala d'armi) ─────────────────────
Incarichi.registra({
  id: 'errante.lezione', fase: 'errante', titolo: 'La lezione del maestro d\'armi', rischio: 1, genere: 'addestramento', serveApprendista: true,
  offerta: {
    dove: { porta: 'saladarmi', luogo: 'borgo' }, chi: 'Il maestro d\'armi', prob: 0.4, durata: 5,
    testo: 'Il maestro d\'armi guarda il tuo apprendista dalla testa ai piedi. «Tiene la spada come una zappa. Dammelo per un giorno, e tu resta a guardare: certe cose si imparano meglio se il cavaliere le rifà davanti a lui.»',
    accetta: 'Restare per la lezione',
  },
  scadenza: 2 * 24 * 60,
  inizio: 'cortile',
  tappe: {
    cortile: {
      dove: { porta: 'saladarmi' }, ore: 'giorno', proposito: 'Tornare in sala d\'armi per la lezione dell\'apprendista.',
      titolo: 'Nel cortile', testo: 'Il maestro mette in mano al ragazzo una spada di legno, e a te una vera. «Tu attacchi piano. Lui para. Poi si cambia.»',
      opzioni: [
        { text: 'Fare la lezione fino a sera (8 ore)', minuti: 480, effects: [{ type: 'forza', delta: -15 }], vai: 'riuscito',
          reply: 'Alla fine il ragazzo ha le mani piene di vesciche, ma para dritto.' },
        { text: 'Lasciarlo al maestro e pagare la giornata (4 oro)', prereq: ctx => ctx.knight.oro >= 4, prereqLabel: '(servono 4 oro)', minuti: 60,
          effects: [{ type: 'oro', delta: -4 }], vai: 'riuscito', ricompensa: { esperienza: 2, insegna: 6 }, reply: 'Il maestro intasca e si rimbocca le maniche.' },
        NON_ORA,
      ],
    },
  },
  ricompensa: { esperienza: 4, insegna: 10 },
  fallimento: { testo: 'La lezione è saltata.', esperienza: 0 },
});

// ─── Il cinghiale dei campi (villaggio, locanda) ─────────────────────────────
Incarichi.registra({
  id: 'errante.caccia', fase: 'errante', titolo: 'Il cinghiale dei campi', rischio: 2, genere: 'addestramento', serveApprendista: true, perLuogo: true,
  offerta: {
    dove: { porta: 'taverna', luogo: 'villaggio' }, chi: 'L\'oste', prob: 0.35, durata: 4,
    testo: 'L\'oste indica il tuo apprendista con il mento. «Un cinghiale ci rovina i campi da una settimana. Il ragazzo è giovane, ma una caccia insegna più di dieci lezioni. Se lo prendete, la carne è vostra e qualcosa ve lo diamo.»',
    accetta: 'Andare a caccia',
  },
  scadenza: 3 * 24 * 60,
  inizio: 'campi',
  tappe: {
    campi: {
      dove: { fuori: true, oltre: 600 }, ore: 'giorno', proposito: 'Cercare il cinghiale nei campi, con l\'apprendista.',
      titolo: 'Le orme', testo: 'Fango smosso, spighe a terra, orme profonde. Il ragazzo stringe la lancia e ti guarda: tocca a lui o a te?',
      opzioni: [
        { text: 'Lasciare che guidi lui la caccia', minuti: 90,
          caso: [{ p: 0.6, vai: 'cinghiale', reply: 'Il ragazzo legge le orme meglio di quanto credessi. Il cinghiale è nel canneto.' },
                 { p: 0.4, vai: 'perso', reply: 'Il ragazzo segue le orme sbagliate per un\'ora.' }] },
        { text: 'Guidare tu, e fargli vedere come si fa', minuti: 60, vai: 'cinghiale', ricompensa: { oro: 4, esperienza: 6, insegna: 5 } },
      ],
    },
    perso: {
      dove: { qui: true }, proposito: 'La pista persa.',
      titolo: 'La pista persa', testo: 'Il ragazzo è rosso in faccia. «Erano queste, giuro.» Il sole cala.',
      opzioni: [
        { text: 'Insegnargli a ritrovare la pista (1 ora)', minuti: 60, vai: 'cinghiale', reply: 'Ritornate sui vostri passi, piano. Ecco le orme giuste.' },
        { text: 'Lasciar perdere la caccia', vai: 'fallito' },
      ],
    },
    cinghiale: {
      dove: { qui: true }, proposito: 'Il cinghiale.',
      titolo: 'Il cinghiale', testo: 'Il cinghiale esce dal canneto a testa bassa. Il ragazzo è un passo dietro di te.',
      opzioni: [
        { text: 'Affrontarlo', combat: { enemy: 'bestie.cinghiale', vittoria: 'riuscito', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 8, insegna: 12 },
  fallimento: { testo: 'Il cinghiale è ancora nei campi. Il ragazzo, almeno, ha visto com\'è.', esperienza: 2, insegna: 3 },
});

// ─── I lupi intorno al covo (locanda di un luogo abitato vicino a un covo) ───
Incarichi.registra({
  id: 'errante.covolupi', fase: 'errante', titolo: 'I lupi intorno al covo', rischio: 2, genere: 'covo',
  offerta: {
    dove: { porta: 'taverna', luogo: 'abitato' }, chi: 'Un garzone', prob: 0.35, durata: 5,
    testo: 'Un garzone infangato ti ferma sulla porta. «Mi manda il custode del vostro covo. Ci sono lupi, di notte: hanno già sbranato una capra, e i cavalli non dormono più.»',
    accetta: 'Andare al covo',
  },
  scadenza: 4 * 24 * 60,
  inizio: 'covo',
  tappe: {
    covo: {
      dove: { covo: true, entro: 15000 }, ore: 'notte', proposito: 'Andare al covo di notte, quando arrivano i lupi.',
      titolo: 'Al covo', testo: 'Il custode ti aspetta con una lanterna. «Vengono da quella parte, dopo mezzanotte.» Dal bosco, un ululato.',
      opzioni: [
        { text: 'Aspettarli fuori, con la spada', combat: { enemy: 'bestie.branco', vittoria: 'riuscito', stallo: 'recinto', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Rinforzare il recinto e accendere fuochi (Forza −20)', minuti: 180, effects: [{ type: 'forza', delta: -20 }], vai: 'recinto' },
      ],
    },
    recinto: {
      dove: { qui: true }, proposito: 'Il recinto.',
      titolo: 'Il recinto', testo: 'I lupi girano intorno ai fuochi fino all\'alba, poi se ne vanno. Torneranno, ma il recinto adesso tiene.',
      opzioni: [{ text: 'Lasciare al custode di che comprare legna (5 oro)', prereq: ctx => ctx.knight.oro >= 5, prereqLabel: '(servono 5 oro)',
        effects: [{ type: 'oro', delta: -5 }], vai: 'riuscito', ricompensa: { esperienza: 6, covo: { struttura: 'stalla', cassa: 5 } } },
        { text: 'Andartene quando i lupi si allontanano', vai: 'riuscito', ricompensa: { esperienza: 4 } }],
    },
  },
  ricompensa: { esperienza: 10, onore: 1, covo: { struttura: 'stalla' } },
  fallimento: { testo: 'I lupi hanno sbranato un cavallo del covo. Il custode non dice niente, ma ti guarda.', esperienza: 2 },
});

// ─── Il tetto del covo (locanda di un luogo abitato vicino a un covo) ────────
Incarichi.registra({
  id: 'errante.covotetto', fase: 'errante', titolo: 'Il tetto del covo', rischio: 1, genere: 'covo',
  offerta: {
    dove: { porta: 'taverna', luogo: 'abitato' }, chi: 'Il carrettiere', prob: 0.35, durata: 5,
    testo: '«Siete voi quello del covo?» Il carrettiere si toglie il cappello. «Il vostro custode dice che il temporale ha scoperchiato mezzo tetto. Servono travi, e al mulino ne hanno.»',
    accetta: 'Pensarci tu',
  },
  scadenza: 5 * 24 * 60,
  inizio: 'mulino',
  tappe: {
    mulino: {
      dove: { sito: ['mulino', 'villaggio'], entro: 12000 }, ore: 'giorno', proposito: 'Procurarsi le travi per il tetto del covo.',
      titolo: 'Le travi', testo: 'Il mugnaio ha travi buone, accatastate dietro la macina. «Quattro oro, e ve le porta mio figlio col carro. O le caricate voi.»',
      opzioni: [
        { text: 'Pagare il carro (4 oro)', prereq: ctx => ctx.knight.oro >= 4, prereqLabel: '(servono 4 oro)', effects: [{ type: 'oro', delta: -4 }], minuti: 30, vai: 'covo' },
        { text: 'Caricarle tu (Forza −25)', minuti: 120, effects: [{ type: 'forza', delta: -25 }], vai: 'covo' },
        NON_ORA,
      ],
    },
    covo: {
      dove: { covo: true, entro: 15000 }, ore: 'giorno', proposito: 'Portare le travi al covo e rifare il tetto.',
      titolo: 'Il tetto', testo: 'Il custode ha già tolto le tegole rotte. Con le travi, in due, il tetto si rifà in un giorno.',
      opzioni: [
        { text: 'Lavorare con lui fino a sera (6 ore)', minuti: 360, effects: [{ type: 'forza', delta: -15 }], vai: 'riuscito' },
        { text: 'Lasciare le travi e pagargli un aiuto (3 oro)', prereq: ctx => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)', effects: [{ type: 'oro', delta: -3 }],
          minuti: 30, vai: 'riuscito', ricompensa: { esperienza: 3, covo: { struttura: 'alloggio' } } },
      ],
    },
  },
  ricompensa: { esperienza: 6, covo: { struttura: 'alloggio', cassa: 2 } },
  fallimento: { testo: 'Il tetto del covo è rimasto aperto. La pioggia ha bagnato il deposito.', esperienza: 1 },
});

// ═══ Lotto 8: incarichi fra alleati (offerta.alleato: la casata del luogo ha un'alleata con la sede raggiungibile) ═══

// ─── La lettera sigillata (palazzo di un borgo, casata) ──────────────────────
Incarichi.registra({
  id: 'errante.lettera', fase: 'errante', titolo: 'La lettera sigillata', rischio: 2, committente: 'casata',
  oggetto: 'Lettera sigillata',                       // nello zaino finché l'incarico è aperto (js/incarichi.js, _oggetto)
  libro: { riuscito: '{A} affidarono a {K}, a {L}, una lettera per i loro alleati, e {K} la mise nelle mani giuste.',
    fallito: 'Una lettera {A:di} per i loro alleati, affidata a {K}, non arrivò come doveva.' },
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo' }, chi: 'Il signore', prob: 0.35, durata: 4, alleato: { entro: 40000 },
    testo: 'Il signore della {casata} ti porge una lettera chiusa con la cera. «Per il signore della {alleato}, nelle sue mani e in quelle di nessun altro. La {rivale} pagherebbe bene per leggerla.»',
    accetta: 'Prendere la lettera',
  },
  scadenza: 6 * 24 * 60,
  inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 1500 }, proposito: 'Portare la lettera alla {alleato}: la strada è lunga.',
      titolo: 'Ti seguono', testo: 'Da un\'ora un cavaliere senza insegne ti viene dietro, sempre alla stessa distanza. Al guado sprona il cavallo e ti raggiunge. «La lettera. Non serve che nessuno si faccia male.»',
      opzioni: [
        { text: 'Rispondere con la spada', combat: { enemy: 'casata.soldato', vittoria: 'consegna', stallo: 'consegna', fuga: 'consegna', altrimenti: 'fallito' } },
        { text: 'Spronare e lasciarlo indietro', effects: [{ type: 'forza', delta: -15 }],
          caso: [{ p: 0.6, vai: 'consegna', reply: 'Al trotto, poi al galoppo, fra gli alberi: quando ti volti non c\'è più.' },
                 { p: 0.4, vai: 'raggiunto', reply: 'Il suo cavallo è più fresco del tuo.' }] },
      ],
    },
    raggiunto: {
      dove: { qui: true }, proposito: 'L\'inseguitore.',
      titolo: 'Raggiunto', testo: 'Ti taglia la strada. Ha già la spada in mano.',
      opzioni: [
        { text: 'Combattere', combat: { enemy: 'casata.soldato', vittoria: 'consegna', stallo: 'consegna', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Consegnargli la lettera', vai: 'fallito', effects: [{ type: 'onore', delta: -1 }], reply: 'Se la infila nel giaco e se ne va senza una parola.' },
      ],
    },
    consegna: {
      prende: null,
      dove: { porta: 'palazzo', luogo: 'alleato' }, proposito: 'Consegnare la lettera al signore della {alleato}, nel suo palazzo.',
      titolo: 'Al palazzo della {alleato}', testo: 'Il signore della {alleato} guarda il sigillo intatto prima di romperlo. Legge due volte. «Dite al vostro signore che avrà la sua risposta. E che manda gente fidata.»',
      opzioni: [{ text: 'Inchinarti e congedarti', minuti: 30, vai: 'riuscito' }, NON_ORA],
    },
  },
  ricompensa: { oro: 8, esperienza: 10, rep: { committente: 1 } },
  fallimento: { testo: 'La lettera non è arrivata. Il signore della {casata} lo saprà presto.', esperienza: 2, rep: { committente: -1 } },
});

// ─── La parola data (palazzo di un borgo, casata) ────────────────────────────
Incarichi.registra({
  id: 'errante.parola', fase: 'errante', titolo: 'La parola data', rischio: 1, committente: 'casata', genere: 'mediazione',
  libro: { riuscito: 'Fra {A} e i loro alleati c\'era una lite per un pedaggio; {K} portò la parola {A:di}, e la cosa si chiuse con onore.',
    fallito: 'La lite del pedaggio fra {A} e i loro alleati, affidata alla parola di {K}, restò aperta.' },
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo' }, chi: 'Il siniscalco', prob: 0.3, durata: 5, alleato: { entro: 40000 },
    testo: 'Il siniscalco della {casata} abbassa la voce. «Con la {alleato} c\'è un\'alleanza, ma da un po\' i loro mercanti pagano il pedaggio al nostro ponte come fossero stranieri. Il signore vuole che qualcuno vada a parlarne, senza offendere nessuno. E che torni con una risposta.»',
    accetta: 'Andare a parlarne',
  },
  scadenza: 8 * 24 * 60,
  inizio: 'andata',
  tappe: {
    andata: {
      dove: { porta: 'palazzo', luogo: 'alleato' }, proposito: 'Parlare del pedaggio con il signore della {alleato}.',
      titolo: 'Dalla {alleato}', testo: 'Il signore della {alleato} ascolta con le braccia incrociate. «Il ponte. Già. E il bosco che i vostri tagliano dalla nostra parte del fiume, di quello non si parla?»',
      opzioni: [
        { text: 'Proporre: niente pedaggio, e il bosco si divide', minuti: 90, vai: 'ritorno', fatto: 'parola.patto',
          reply: '«Si può fare.» Chiama uno scrivano.' },
        { text: 'Difendere le ragioni del tuo committente', minuti: 60, effects: [{ type: 'volonta', delta: -10 }],
          caso: [{ p: 0.5, vai: 'ritorno', reply: 'Alla fine cede, ma ti guarda storto.' }, { p: 0.5, vai: 'fallito', reply: '«Allora non abbiamo niente da dirci.»' }] },
        NON_ORA,
      ],
    },
    ritorno: {
      dove: { porta: 'palazzo' }, proposito: 'Riportare la risposta alla {casata}.',
      titolo: 'La risposta', testo: 'Il siniscalco ascolta, annuisce, prende nota. «Bene. Se ne parlerà a cena, ma bene.»',
      opzioni: [{ text: 'Riferire', minuti: 30, vai: 'riuscito' }, NON_ORA],
    },
  },
  ricompensa: { oro: 6, esperienza: 6, rep: { committente: 1 } },
  fallimento: { testo: 'Fra la {casata} e la {alleato} il ponte resta una questione aperta.', esperienza: 2 },
});

// ─── La carrozza del signore (palazzo di un borgo, casata; corteo di carri3d.js: carri.parti) ─────────────────────
Incarichi.registra({
  id: 'errante.corteo', fase: 'errante', titolo: 'La carrozza del signore', rischio: 3, committente: 'casata',
  libro: { riuscito: '{K} scortò la carrozza della signora {A:di} da {L} all\'altro castello della casata.',
    fallito: 'Il viaggio della signora {A:di}, che {K} doveva scortare da {L}, finì male.' },
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'palazzo', luogo: 'borgo' }, chi: 'Il ciambellano', prob: 0.3, durata: 4, corteo: { entro: 30000 },
    testo: 'Il ciambellano della {casata} ha fretta. «La signora parte oggi per {metaCorteo}, in carrozza. La scorta è già a cavallo, ma il signore vuole un cavaliere al suo fianco: le strade non sono più quelle di una volta, e la {rivale} lo sa che lei viaggia.»',
    accetta: 'Mettersi al fianco della carrozza',
  },
  scadenza: 2 * 24 * 60,
  inizio: 'viaggio',
  tappe: {
    viaggio: {
      dove: { scorta: true, corteo: true, lontano: 900 }, proposito: 'Restare al fianco della carrozza della {casata} per il primo tratto di strada, il più esposto.',
      titolo: 'In viaggio', testo: 'La carrozza avanza sulla strada, la scorta ai lati.', opzioni: [],
      agguato: 0.6, tratto: 3000,
      esiti: { arrivato: 'arrivo', tratto: 'congedo', sparito: 'fallito', abbandonato: 'perso', agguato: 'agguato' },
    },
    agguato: {
      dove: { qui: true }, proposito: 'Difendere la carrozza.',
      titolo: 'Agguato', testo: 'Un albero di traverso sulla strada, e dal bosco escono uomini senza insegne, ma con armi buone. Il capo punta la spada verso la carrozza. «Non vogliamo voi. Vogliamo lei.»',
      opzioni: [
        { text: 'Difendere la carrozza', combat: { enemy: 'casata.soldato', vittoria: 'viaggio', stallo: 'viaggio', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Sfidare il loro capo, da solo a solo', effects: [{ type: 'volonta', delta: -10 }],
          combat: { enemy: 'casata.cavaliere', vittoria: 'viaggio', stallo: 'viaggio', fuga: 'fallito', altrimenti: 'fallito' } },
      ],
    },
    congedo: {
      dove: { qui: true }, proposito: 'La signora.',
      titolo: 'Il tratto peggiore è passato', testo: 'Al bivio la signora fa fermare la carrozza. «Da qui la strada è dei nostri. Andate avanti e fate sapere che arrivo: ci rivedremo a {metaCorteo}.»',
      opzioni: [{ text: 'Spronare il cavallo verso {metaCorteo}', vai: 'meta' }],
    },
    meta: {
      dove: { porta: 'palazzo', luogo: 'corteo' }, proposito: 'Annunciare la signora al palazzo di {metaCorteo} e aspettare la carrozza.',
      titolo: 'A {metaCorteo}', testo: 'Al palazzo ti fanno aspettare in cortile. Dopo una lunga attesa entra la carrozza, impolverata. La signora scende, ti guarda un momento. «Mio marito saprà che non mi avete lasciata quando contava.»',
      opzioni: [
        { text: 'Inchinarti', vai: 'riuscito' },
        { text: 'Rifiutare la borsa che ti porge: «Era un dovere»', vai: 'riuscito', ricompensa: { onore: 1, esperienza: 14, rep: { committente: 1 } },
          reply: 'Sorride appena, e ritira la borsa.' },
        NON_ORA,
      ],
    },
    perso: {
      dove: { qui: true }, proposito: 'La carrozza.',
      titolo: 'La carrozza è lontana', testo: 'Ti volti: della carrozza nessuna traccia. Eri lì per restarle accanto.',
      opzioni: [{ text: 'Lasciar perdere', vai: 'fallito' }],
    },
    arrivo: {
      dove: { qui: true }, proposito: 'L\'arrivo.',
      titolo: 'All\'arrivo', testo: 'La carrozza si ferma davanti alla porta. La signora scende, ti guarda un momento. «Mio marito saprà che non mi avete lasciata un passo.»',
      opzioni: [
        { text: 'Inchinarti', vai: 'riuscito' },
        { text: 'Rifiutare la borsa che ti porge: «Era un dovere»', vai: 'riuscito', ricompensa: { onore: 1, esperienza: 14, rep: { committente: 1 } },
          reply: 'Sorride appena, e ritira la borsa.' },
      ],
    },
  },
  ricompensa: { oro: 16, esperienza: 14, rep: { committente: 1 } },
  fallimento: { testo: 'La carrozza della {casata} non è arrivata con te. Al castello lo sapranno presto.', esperienza: 3, rep: { committente: -1 } },
});

// ═══ Lotto 8: incarichi all'approdo (tappa dove: { approdo }: i capi delle tratte d'acqua di carta.traghetti) ══════

// ─── Il passaggio (locanda di un luogo vicino a un approdo) ──────────────────
Incarichi.registra({
  id: 'errante.passaggio', fase: 'errante', titolo: 'Il passaggio', rischio: 1, perLuogo: true,
  offerta: {
    dove: { porta: 'taverna', luogo: 'ovunque' }, chi: 'Una vecchia', prob: 0.3, durata: 4,
    testo: 'Una vecchia con un fagotto ti tira per la manica. «Mio figlio sta dall\'altra parte dell\'acqua e non lo vedo da due anni. Da sola sulla barca non ci salgo: i barcaioli fanno quello che vogliono con chi è solo. Con un cavaliere accanto, è un\'altra cosa.»',
    accetta: 'Accompagnarla',
  },
  scadenza: 4 * 24 * 60,
  inizio: 'molo',
  tappe: {
    molo: {
      dove: { approdo: true, entro: 6000 }, ore: 'giorno', proposito: 'Accompagnare la vecchia all\'approdo.',
      titolo: 'All\'approdo', testo: 'Il barcaiolo guarda la vecchia, poi te. «Per lei il doppio: è carico in più.» La vecchia stringe il fagotto.',
      opzioni: [
        { text: 'Pagare il doppio senza discutere (3 oro)', prereq: ctx => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)', effects: [{ type: 'oro', delta: -3 }], vai: 'riva' },
        { text: 'Ricordargli quanto vale la sua parola', effects: [{ type: 'volonta', delta: -8 }],
          caso: [{ p: 0.6, vai: 'riva', reply: '«E va bene, va bene. Prezzo giusto.»' }, { p: 0.4, vai: 'riva', reply: 'Brontola, ma non chiede più niente: la vecchia sale gratis.' }] },
        NON_ORA,
      ],
    },
    riva: {
      dove: { approdo: 'altra' }, proposito: 'Passare l\'acqua con la vecchia e portarla all\'altra riva («Imbarcati» al molo).',
      titolo: 'L\'altra riva', testo: 'Sul pontile un uomo con le mani da fabbro aspetta senza sapere chi. Quando vede la vecchia lascia cadere il sacco e corre.',
      opzioni: [{ text: 'Lasciarli soli', minuti: 20, vai: 'riuscito', reply: 'La vecchia ti cerca con gli occhi, sopra la spalla del figlio. Ti fa un cenno.' }],
    },
  },
  ricompensa: { oro: 2, onore: 1, esperienza: 6 },
  fallimento: { testo: 'La vecchia è tornata a casa da sola.', esperienza: 1 },
});

// ─── Il barcaiolo sparito (locanda di un luogo vicino a un approdo) ──────────
Incarichi.registra({
  id: 'errante.barcaiolo', fase: 'errante', titolo: 'Il barcaiolo sparito', rischio: 2, perLuogo: true,
  offerta: {
    dove: { porta: 'taverna', luogo: 'ovunque' }, chi: 'L\'oste', prob: 0.3, durata: 4,
    testo: 'L\'oste asciuga lo stesso boccale da un pezzo. «Il barcaiolo ieri sera non è tornato. La barca è legata al pontile, ma lui non c\'è. Qualcuno dice di aver visto delle luci lungo la riva.»',
    accetta: 'Andare a vedere',
  },
  scadenza: 3 * 24 * 60,
  inizio: 'pontile',
  tappe: {
    pontile: {
      dove: { approdo: true, entro: 6000 }, proposito: 'Cercare il barcaiolo all\'approdo.',
      titolo: 'Il pontile', testo: 'La barca è legata male, con un nodo da terraiolo. Sul fango della riva, orme di stivali e qualcosa trascinato.',
      opzioni: [
        { text: 'Seguire le orme lungo la riva (1 ora)', minuti: 60,
          caso: [{ p: 0.7, vai: 'contrabbandieri', reply: 'Dietro un canneto, un fuoco e tre uomini con delle casse.' },
                 { p: 0.3, vai: 'canneto', reply: 'Le orme entrano nell\'acqua e spariscono.' }] },
        NON_ORA,
      ],
    },
    canneto: {
      dove: { qui: true }, proposito: 'La riva.',
      titolo: 'Il canneto', testo: 'Cerchi fino al buio, con l\'acqua alle ginocchia. Poi senti una voce soffocata.',
      opzioni: [{ text: 'Andare verso la voce', effects: [{ type: 'forza', delta: -12 }], vai: 'contrabbandieri' }],
    },
    contrabbandieri: {
      dove: { qui: true }, proposito: 'I contrabbandieri.',
      titolo: 'I contrabbandieri', testo: 'Il barcaiolo è legato a un palo, la faccia gonfia. «Non voleva portarci di là senza dogana», ride uno. «Adesso ci porta gratis.»',
      opzioni: [
        { text: 'Liberarlo con la spada', combat: { enemy: 'banditi.predone', vittoria: 'riuscito', stallo: 'riuscito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Comprarne la libertà (6 oro)', prereq: ctx => ctx.knight.oro >= 6, prereqLabel: '(servono 6 oro)', effects: [{ type: 'oro', delta: -6 }],
          vai: 'riuscito', ricompensa: { esperienza: 6 }, reply: 'Contano le monete, sciolgono le corde e spariscono nel buio con le casse.' },
      ],
    },
  },
  ricompensa: { oro: 5, onore: 1, esperienza: 10 },
  fallimento: { testo: 'Del barcaiolo non si sa più niente. Per un po\' la barca resterà ferma.', esperienza: 2 },
});

// ═══ G6: capitoli d'arco (arco al posto di offerta: li avvia la macchina degli archi, js/archi.js e js/data/archi.js) ═══
// Non si offrono, non scadono, non si rinunciano. Origine: il luogo del capitolo (apre.luogo in archi.js).

// ─── Campagna «Il sigillo spezzato» ──────────────────────────────────────────
Incarichi.registra({
  id: 'campagna.1', fase: 'errante', titolo: 'L\'eremita e la lettera', rischio: 2, arco: 'campagna', inizio: 'eremo',
  tappe: {
    eremo: {
      dove: { sito: ['eremo', 'rovina'], entro: 12000 }, ore: 'giorno', proposito: 'Trovare l\'eremita che ha mandato a chiamarti.',
      titolo: 'L\'eremita', testo: 'L\'eremita è disteso sul suo giaciglio, pallido. «Sono venuti di notte, cercavano questa.» Ti mostra mezza lettera, con un sigillo spezzato. «L\'altra metà l\'hanno presa. Seguili: sono andati verso il bosco.»',
      opzioni: [
        { text: 'Seguire le tracce (1 ora)', minuti: 60,
          caso: [{ p: 0.6, vai: 'ladri', reply: 'Due uomini, accampati sotto una quercia, contano qualcosa al fuoco.' },
                 { p: 0.4, vai: 'tracce', reply: 'Le tracce si perdono in un ruscello. Ti tocca girare a lungo.' }] },
        NON_ORA,
      ],
    },
    tracce: {
      dove: { qui: true }, proposito: 'Le tracce.',
      titolo: 'Il ruscello', testo: 'Risali il ruscello per ore. Quando fa buio, un fuoco tra gli alberi.',
      opzioni: [{ text: 'Avvicinarti al fuoco', effects: [{ type: 'forza', delta: -10 }], vai: 'ladri' }],
    },
    ladri: {
      dove: { qui: true }, proposito: 'I ladri della lettera.',
      titolo: 'Al fuoco', testo: 'Due ladri, la metà della lettera fra le dita del più giovane. Ti vedono.',
      opzioni: [
        { text: 'Riprenderti la lettera', combat: { enemy: 'banditi.ladro', vittoria: 'ritorno', stallo: 'ritorno', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Comprarla (5 oro)', prereq: ctx => ctx.knight.oro >= 5, prereqLabel: '(servono 5 oro)', effects: [{ type: 'oro', delta: -5 }],
          vai: 'ritorno', reply: '«Tanto non sappiamo leggere.» Te la lanciano.' },
      ],
    },
    ritorno: {
      dove: { porta: 'cappella' }, proposito: 'Portare le due metà della lettera al cappellano, che sa leggere i sigilli.',
      titolo: 'Il cappellano', testo: 'Il cappellano accosta le due metà. Il sigillo è quello di una casata che non esiste più. «Qualcuno sta cercando di farla tornare. E per farlo, servono altre cose.»',
      opzioni: [{ text: 'Ascoltare', minuti: 30, vai: 'riuscito', reply: 'Parla fino a tardi, a bassa voce.' }, NON_ORA],
    },
  },
  ricompensa: { oro: 6, esperienza: 12, fatto: 'campagna.lettera' },
  fallimento: { testo: 'La metà della lettera è perduta. Ma chi l\'ha presa si farà vivo di nuovo.', esperienza: 3 },
});

Incarichi.registra({
  id: 'campagna.2', fase: 'errante', titolo: 'Le pietre del giuramento', rischio: 3, arco: 'campagna', inizio: 'rovina',
  tappe: {
    rovina: {
      dove: { sito: ['rovina', 'abbandonato'], entro: 15000 }, proposito: 'Cercare nelle rovine la pietra con il sigillo della casata estinta.',
      titolo: 'Le rovine', testo: 'Fra le pietre crollate qualcuno ha scavato da poco. In fondo alla buca, una lastra con lo stesso sigillo della lettera. E passi, alle tue spalle.',
      opzioni: [
        { text: 'Voltarti con la spada in pugno', combat: { enemy: 'banditi.predone', vittoria: 'lastra', stallo: 'lastra', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Nasconderti e aspettare', minuti: 60,
          caso: [{ p: 0.5, vai: 'lastra', reply: 'Due scavatori arrivano, frugano, se ne vanno a mani vuote: la lastra l\'hai coperta tu.' },
                 { p: 0.5, vai: 'scoperto', reply: 'Un cane ti fiuta. «Chi c\'è là?»' }] },
        NON_ORA,
      ],
    },
    scoperto: {
      dove: { qui: true }, proposito: 'Gli scavatori.',
      titolo: 'Scoperto', testo: 'Gli scavatori sono tre, e hanno picconi.',
      opzioni: [
        { text: 'Combattere', combat: { enemy: 'banditi.predone', vittoria: 'lastra', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Andartene', vai: 'fallito', reply: 'Ti guardano andare, picconi in spalla.' },
      ],
    },
    lastra: {
      dove: { qui: true }, proposito: 'La lastra.',
      titolo: 'La lastra', testo: 'Sotto il sigillo, inciso: un nome, e una data di molti anni fa. Il nome di chi giurò l\'ultima volta per quella casata.',
      opzioni: [
        { text: 'Ricopiare l\'iscrizione e rompere la lastra', minuti: 30, vai: 'riuscito', reply: 'Nessun altro la leggerà.' },
        { text: 'Ricopiare l\'iscrizione e lasciarla com\'è', minuti: 20, vai: 'riuscito', ricompensa: { oro: 6, onore: 1, esperienza: 14, fatto: 'campagna.lastra' },
          reply: 'Non spetta a te cancellare la storia.' },
      ],
    },
  },
  ricompensa: { oro: 8, esperienza: 16, fatto: 'campagna.lastra' },
  fallimento: { testo: 'La lastra è nelle mani di altri.', esperienza: 4 },
});

Incarichi.registra({
  id: 'campagna.3', fase: 'errante', titolo: 'Il nome sulla pietra', rischio: 3, arco: 'campagna', inizio: 'villaggio',
  tappe: {
    villaggio: {
      persona: { ruolo: 'popolano', nome: 'Un vecchio' },
      dove: { sito: ['villaggio'], entro: 10000 }, ore: 'giorno', proposito: 'Trovare nei villaggi i discendenti del nome inciso sulla pietra.',
      titolo: 'Il vecchio', testo: 'Un vecchio porta lo stesso nome della pietra. «Mio nonno giurò per quella casata. Da allora la mia famiglia ha solo guai.» Abbassa la voce. «Sono venuti anche qui. Volevano il suo anello.»',
      opzioni: [
        { text: 'Chiedergli dell\'anello', minuti: 30, vai: 'anello' },
        { text: 'Offrirgli protezione per la notte', minuti: 60, vai: 'notte' },
        NON_ORA,
      ],
    },
    anello: {
      dove: { qui: true }, proposito: 'L\'anello.',
      titolo: 'L\'anello', testo: 'Lo tiene in una scatola sotto il pavimento. «Prendilo tu. Io non lo voglio più vedere.»',
      opzioni: [{ text: 'Prenderlo', vai: 'ritorno', reply: 'È freddo, pesante, con lo stesso sigillo.' }],
    },
    notte: {
      dove: { qui: true }, proposito: 'La notte al villaggio.',
      titolo: 'La notte', testo: 'A notte fonda bussano alla porta. Non aspettano risposta: la sfondano.',
      opzioni: [
        { text: 'Difendere il vecchio', combat: { enemy: 'casata.soldato', vittoria: 'anello', stallo: 'anello', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Farlo fuggire dal retro e trattenerli', effects: [{ type: 'salute', delta: -15 }], vai: 'anello',
          reply: 'Il vecchio scappa nei campi. Tu ne esci con un taglio sul braccio, ma loro se ne vanno.' },
      ],
    },
    ritorno: {
      dove: { porta: 'cappella' }, proposito: 'Portare l\'anello al cappellano.',
      titolo: 'Il cappellano', testo: '«La lettera, la pietra, l\'anello. Manca solo chi dovrebbe portarlo. E io credo di sapere chi lo vuole.»',
      opzioni: [{ text: 'Ascoltare', minuti: 20, vai: 'riuscito' }, NON_ORA],
    },
  },
  ricompensa: { oro: 8, onore: 1, esperienza: 16, fatto: 'campagna.anello' },
  fallimento: { testo: 'L\'anello è sparito con chi l\'ha preso.', esperienza: 4 },
});

Incarichi.registra({
  id: 'campagna.4', fase: 'errante', titolo: 'Il cavaliere senza stemma', rischio: 4, arco: 'campagna', inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 2000 }, ore: 'sera', proposito: 'Aspettare sulla strada il cavaliere che cerca l\'anello.',
      titolo: 'Sulla strada', testo: 'All\'improvviso un cavaliere con lo scudo coperto da un telo ti sbarra la strada. «Hai qualcosa che è mio. Il sigillo di mio nonno.»',
      opzioni: [
        { text: 'Rispondere con la spada', combat: { enemy: 'casata.cavaliere', vittoria: 'vinto', stallo: 'pari', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Chiedergli chi è', minuti: 20, vai: 'parole' },
      ],
    },
    parole: {
      dove: { qui: true }, proposito: 'Il cavaliere.',
      titolo: 'Il cavaliere', testo: '«Sono l\'ultimo di una casata che le altre hanno cancellato. Voglio solo ciò che mi spetta.» Ma i suoi uomini hanno bruciato un eremo e minacciato un vecchio.',
      opzioni: [
        { text: 'Sfidarlo, per l\'eremita e il vecchio', combat: { enemy: 'casata.cavaliere', vittoria: 'vinto', stallo: 'pari', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Dargli l\'anello', vai: 'fallito', effects: [{ type: 'onore', delta: -1 }], reply: 'Lo prende senza ringraziare, e sparisce nel buio.' },
      ],
    },
    pari: {
      dove: { qui: true }, proposito: 'Il cavaliere.',
      titolo: 'Pari', testo: 'Vi fermate, ansimando. Lui abbassa la spada. «Non stanotte. Ci rivedremo dove tutto è cominciato.»',
      opzioni: [{ text: 'Lasciarlo andare', vai: 'riuscito', ricompensa: { oro: 10, onore: 1, esperienza: 18, fatto: 'campagna.cavaliere' } }],
    },
    vinto: {
      dove: { qui: true }, proposito: 'Il cavaliere.',
      titolo: 'Vinto', testo: 'Il cavaliere è a terra. Sotto il telo, lo scudo ha il sigillo della casata estinta. «Uccidimi, o lasciami andare. Ma altri verranno. Hanno una rocca.»',
      opzioni: [
        { text: 'Risparmiarlo', vai: 'riuscito', ricompensa: { oro: 10, onore: 2, esperienza: 20, fatto: 'campagna.cavaliere' }, reply: 'Si rialza, ti guarda a lungo, se ne va a piedi.' },
        { text: 'Farlo prigioniero e consegnarlo', minuti: 120, vai: 'riuscito', reply: 'Lo porti legato fino al borgo. Prima di entrare, ti sussurra dov\'è la rocca.' },
      ],
    },
  },
  ricompensa: { oro: 18, esperienza: 22, fatto: 'campagna.cavaliere' },
  fallimento: { testo: 'Il cavaliere senza stemma ha avuto ciò che voleva.', esperienza: 5 },
});

Incarichi.registra({
  id: 'campagna.5', fase: 'errante', titolo: 'La rocca dimenticata', rischio: 5, arco: 'campagna', inizio: 'rocca',
  tappe: {
    rocca: {
      dove: { sito: ['abbandonato', 'rovina'], entro: 20000 }, ore: 'notte', proposito: 'Entrare nella rocca abbandonata dove si radunano quelli del sigillo.',
      titolo: 'La rocca', testo: 'Un castello in rovina, ma le finestre sono accese. Dentro, uomini armati e uno stendardo con il sigillo spezzato, ricucito.',
      opzioni: [
        { text: 'Entrare dalla porta, a viso aperto', combat: { enemy: 'casata.soldato', vittoria: 'sala', stallo: 'sala', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Salire dalle mura crollate', effects: [{ type: 'forza', delta: -20 }],
          caso: [{ p: 0.6, vai: 'sala', reply: 'Arrivi in alto senza che nessuno ti veda.' }, { p: 0.4, vai: 'guardie', reply: 'Una pietra cede. Le guardie alzano le torce.' }] },
        NON_ORA,
      ],
    },
    guardie: {
      dove: { qui: true }, proposito: 'Le guardie.',
      titolo: 'Le guardie', testo: 'Sono in tre, e ti hanno visto.',
      opzioni: [{ text: 'Combattere', combat: { enemy: 'banditi.boscaglia', vittoria: 'sala', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } }],
    },
    sala: {
      dove: { qui: true }, proposito: 'La sala dello stendardo.',
      titolo: 'Lo stendardo', testo: 'Nella sala, il capo di quelli del sigillo: un vecchio cavaliere, il padre del cavaliere senza stemma. «Ci hanno tolto tutto. Ce lo riprenderemo.»',
      opzioni: [
        { text: 'Batterti con lui', combat: { enemy: 'casata.cavaliere', vittoria: 'fine', stallo: 'fine', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Parlare ai suoi uomini, non a lui', minuti: 30,
          caso: [{ p: 0.45, vai: 'fine', reply: '«Per un nome morto volete morire anche voi?» Qualcuno abbassa l\'arma, poi un altro.' },
                 { p: 0.55, vai: 'duello', reply: 'Il vecchio ride. «Le parole le lascio ai preti.» Snuda la spada.' }] },
        { text: 'Bruciare lo stendardo davanti ai suoi uomini', serveFatto: 'campagna.cavaliere', minuti: 10, vai: 'fine',
          reply: 'Gli uomini guardano il fuoco, poi il loro capo. Uno a uno, se ne vanno.' },
      ],
    },
    duello: {
      dove: { qui: true }, proposito: 'Il duello.',
      titolo: 'Il duello', testo: 'I suoi uomini fanno cerchio. Il vecchio cavaliere ti aspetta al centro della sala.',
      opzioni: [{ text: 'Combattere', combat: { enemy: 'casata.cavaliere', vittoria: 'fine', stallo: 'fine', fuga: 'fallito', altrimenti: 'fallito' } }],
    },
    fine: {
      dove: { qui: true }, proposito: 'La fine del sigillo.',
      titolo: 'Il sigillo', testo: 'Il vecchio si siede su una pietra. «Era solo un nome.» Ti porge l\'ultimo pezzo del sigillo.',
      opzioni: [{ text: 'Prenderlo', vai: 'riuscito', reply: 'Di quella casata resta un racconto, e il racconto è tuo.' }],
    },
  },
  ricompensa: { oro: 30, onore: 2, esperienza: 28, fatto: 'campagna.compiuta' },
  fallimento: { testo: 'Quelli del sigillo resistono ancora nella rocca dimenticata.', esperienza: 6 },
});

// ─── Profezia «La stella di cenere» ──────────────────────────────────────────
Incarichi.registra({
  id: 'profezia.1', fase: 'errante', titolo: 'La veggente della grotta', rischio: 3, arco: 'profezia', inizio: 'grotta',
  tappe: {
    grotta: {
      persona: { ruolo: 'popolana', nome: 'Una donna cieca' },
      dove: { sito: ['grotta', 'eremo'], entro: 15000 }, proposito: 'Trovare la veggente di cui parlano tutti.',
      titolo: 'La veggente', testo: 'Una donna cieca siede davanti a un fuoco di ossa. «Ti aspettavo. Una stella è caduta di notte, e dove cade la cenere, cade una corona. Prima che passino tre Luci, qualcuno la raccoglierà. Meglio che sia tu.»',
      opzioni: [
        { text: 'Chiederle dove è caduta', minuti: 60, vai: 'prova' },
        { text: 'Lasciarle un\'offerta (3 oro)', prereq: ctx => ctx.knight.oro >= 3, prereqLabel: '(servono 3 oro)', effects: [{ type: 'oro', delta: -3 }],
          minuti: 30, vai: 'prova', reply: 'Sorride. «Generoso. Ti dirò di più.»' },
        NON_ORA,
      ],
    },
    prova: {
      dove: { qui: true }, proposito: 'La prova della veggente.',
      titolo: 'La prova', testo: '«Ma prima devo sapere se sei degno.» Dal fondo della grotta, qualcosa si muove.',
      opzioni: [
        { text: 'Affrontarlo', combat: { enemy: 'bestie.orso', vittoria: 'riuscito', stallo: 'riuscito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Restare immobile', effects: [{ type: 'volonta', delta: -15 }],
          caso: [{ p: 0.6, vai: 'riuscito', reply: 'La bestia ti annusa e torna nel buio. La veggente annuisce.' },
                 { p: 0.4, vai: 'fallito', reply: 'La paura ti tradisce: scappi. La veggente non ti chiama indietro.' }] },
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 16, fatto: 'profezia.atto1' },
  fallimento: { testo: 'La veggente non parlerà più con te.', esperienza: 4 },
});

Incarichi.registra({
  id: 'profezia.2', fase: 'errante', titolo: 'La cenere della stella', rischio: 4, arco: 'profezia', inizio: 'cratere',
  tappe: {
    cratere: {
      dove: { sito: ['fantastico', 'rovina'], entro: 20000 }, proposito: 'Trovare il luogo dove è caduta la stella.',
      titolo: 'La cenere', testo: 'La terra è bruciata in cerchio. Al centro, una pietra nera ancora tiepida. E attorno, altri che la cercano: uomini con i colori di una casata.',
      opzioni: [
        { text: 'Arrivare per primo alla pietra', combat: { enemy: 'casata.soldato', vittoria: 'pietra', stallo: 'pietra', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Aspettare la notte (4 ore)', minuti: 240,
          caso: [{ p: 0.5, vai: 'pietra', reply: 'Di notte se ne vanno: hanno paura della cenere.' }, { p: 0.5, vai: 'custode', reply: 'Di notte, dalla cenere esce qualcosa.' }] },
        NON_ORA,
      ],
    },
    custode: {
      dove: { qui: true }, proposito: 'Il custode della cenere.',
      titolo: 'Il custode', testo: 'Una figura fatta di fumo e di brace si alza dal cerchio.',
      opzioni: [{ text: 'Combattere', combat: { enemy: 'mitici.spettro', vittoria: 'pietra', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } }],
    },
    pietra: {
      dove: { qui: true }, proposito: 'La pietra della stella.',
      titolo: 'La pietra', testo: 'La pietra pulsa, come un cuore. Dentro, si vede la forma di una corona.',
      opzioni: [{ text: 'Avvolgerla nel mantello e portarla via', vai: 'riuscito', reply: 'Pesa più di quanto dovrebbe.' }],
    },
  },
  ricompensa: { oro: 10, esperienza: 22, fatto: 'profezia.atto2' },
  fallimento: { testo: 'La pietra della stella è nelle mani di una casata.', esperienza: 5 },
});

Incarichi.registra({
  id: 'profezia.3', fase: 'errante', titolo: 'La corona di cenere', rischio: 5, arco: 'profezia', inizio: 'altare',
  tappe: {
    altare: {
      dove: { sito: ['eremo', 'rovina', 'fantastico'], entro: 20000 }, ore: 'notte', proposito: 'Portare la pietra della stella all\'altare antico, prima che passino le tre Luci.',
      titolo: 'L\'altare', testo: 'Sull\'altare antico la pietra si apre. La corona è lì, fatta di cenere che non cade. Una voce dietro di te: il signore della casata che cercava la pietra, con la spada sguainata. «Dammela.»',
      opzioni: [
        { text: 'Combattere per la corona', combat: { enemy: 'casata.cavaliere', vittoria: 'corona', stallo: 'corona', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Spezzare la corona prima che la prenda', effects: [{ type: 'salute', delta: -20 }], vai: 'spezzata',
          reply: 'La cenere ti brucia le mani, ma la corona si sbriciola.' },
        NON_ORA,
      ],
    },
    corona: {
      dove: { qui: true }, proposito: 'La corona.',
      titolo: 'La corona', testo: 'Il signore è a terra. La corona aspetta.',
      opzioni: [
        { text: 'Lasciarla sull\'altare: nessuno la porterà', vai: 'riuscito', ricompensa: { oro: 20, onore: 2, esperienza: 30, fatto: 'profezia.compiuta' },
          reply: 'La corona si spegne lentamente. Dopo qualche ora è solo cenere.' },
        { text: 'Prenderla', vai: 'riuscito', ricompensa: { oro: 40, onore: -2, esperienza: 30, fatto: 'profezia.compiuta' },
          reply: 'È leggera come la cenere. Qualcuno, un giorno, verrà a chiedertela.' },
      ],
    },
    spezzata: {
      dove: { qui: true }, proposito: 'La corona spezzata.',
      titolo: 'La cenere', testo: 'Il signore guarda la cenere sull\'altare, poi te. Rinfodera la spada e se ne va senza una parola.',
      opzioni: [{ text: 'Restare fino all\'alba', minuti: 240, vai: 'riuscito', ricompensa: { oro: 10, onore: 2, esperienza: 28, fatto: 'profezia.compiuta' } }],
    },
  },
  ricompensa: { oro: 30, onore: 1, esperienza: 30, fatto: 'profezia.compiuta' },
  fallimento: { testo: 'Un altro ha raccolto la corona di cenere.', esperienza: 6 },
});

// ─── Campagna «I lupi del passo» ─────────────────────────────────────────────
Incarichi.registra({
  id: 'lupi.1', fase: 'errante', titolo: 'Il villaggio taglieggiato', rischio: 2, arco: 'campagna', inizio: 'villaggio',
  tappe: {
    villaggio: {
      persona: { ruolo: 'popolano', nome: 'Un vecchio' },
      dove: { sito: ['villaggio', 'ovile', 'mulino'], entro: 12000 }, ore: 'giorno', proposito: 'Sentire che cosa è successo al villaggio che ha mandato a chiamare un cavaliere.',
      titolo: 'Il villaggio', testo: 'Il granaio è vuoto, le porte sfondate. Il più vecchio ti parla sottovoce: «Si fanno chiamare i Lupi. Scendono dal passo ogni luna nuova, e stanotte tornano per il resto.»',
      opzioni: [
        { text: 'Aspettarli al granaio, stanotte (3 ore)', minuti: 180, vai: 'notte' },
        { text: 'Pagare la loro parte e seguirli (6 oro)', prereq: ctx => ctx.knight.oro >= 6, prereqLabel: '(servono 6 oro)', effects: [{ type: 'oro', delta: -6 }], minuti: 120,
          caso: [{ p: 0.7, vai: 'campo', reply: 'Prendono l\'oro e salgono verso il passo. Tu dietro, a distanza.' },
                 { p: 0.3, vai: 'notte', reply: 'Contano l\'oro, ridono, e vogliono anche il grano. Allora è la spada.' }] },
        NON_ORA,
      ],
    },
    notte: {
      dove: { qui: true }, proposito: 'I Lupi.',
      titolo: 'Al granaio', testo: 'Arrivano in quattro, senza torce. Si muovono come soldati, non come briganti.',
      opzioni: [
        { text: 'Sbarrargli la strada', combat: { enemy: 'banditi.predone', vittoria: 'campo', stallo: 'campo', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Lasciarli passare e seguirne uno', effects: [{ type: 'forza', delta: -12 }], vai: 'campo', reply: 'Uno resta indietro col sacco. Lo segui su per il sentiero.' },
      ],
    },
    campo: {
      dove: { qui: true }, proposito: 'Il campo sul passo.',
      titolo: 'Sul passo', testo: 'Dall\'alto vedi il loro campo: tende in fila, un fuoco per ogni dieci uomini, una sentinella al cambio. Sono soldati, o lo sono stati.',
      opzioni: [{ text: 'Tornare al villaggio a dirlo', minuti: 90, vai: 'riuscito', reply: '«Soldati?» Il vecchio scuote la testa. «Allora non smetteranno.»' }],
    },
  },
  ricompensa: { oro: 6, esperienza: 12, fatto: 'lupi.campo' },
  fallimento: { testo: 'I Lupi hanno preso il resto del grano. Il villaggio passerà mesi magri.', esperienza: 3 },
});

Incarichi.registra({
  id: 'lupi.2', fase: 'errante', titolo: 'Le insegne strappate', rischio: 3, arco: 'campagna', inizio: 'sentiero',
  tappe: {
    sentiero: {
      dove: { fuori: true, oltre: 1500 }, ore: 'giorno', proposito: 'Salire verso il passo dove sono accampati i Lupi.',
      titolo: 'Il sentiero', testo: 'Sul sentiero, ossa spolpate e orme grandi. Non tutti i lupi del passo sono uomini.',
      opzioni: [
        { text: 'Proseguire con la spada in mano', combat: { enemy: 'bestie.lupo', vittoria: 'accampamento', stallo: 'accampamento', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Girare largo per le rocce', effects: [{ type: 'forza', delta: -18 }], minuti: 90, vai: 'accampamento', reply: 'Mani e ginocchia graffiate, ma nessuno ti ha sentito.' },
      ],
    },
    accampamento: {
      dove: { sito: ['grotta', 'rovina', 'abbandonato'], entro: 15000 }, ore: 'notte', proposito: 'Entrare nel campo dei Lupi e capire chi sono.',
      titolo: 'Il campo', testo: 'Il campo dorme. Nella tenda più grande, una cassa. Davanti, una sentinella che sbadiglia.',
      opzioni: [
        { text: 'Mettere a tacere la sentinella', combat: { enemy: 'banditi.boscaglia', vittoria: 'cassa', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Strisciare fino alla tenda', minuti: 40,
          caso: [{ p: 0.55, vai: 'cassa', reply: 'La sentinella guarda il fuoco. Tu passi alle sue spalle.' },
                 { p: 0.45, vai: 'scoperto', reply: 'Un cane abbaia. Il campo si sveglia.' }] },
      ],
    },
    scoperto: {
      dove: { qui: true }, proposito: 'Il campo è sveglio.',
      titolo: 'Scoperto', testo: 'Torce, voci, uomini che cercano le armi al buio.',
      opzioni: [
        { text: 'Aprirti la strada', combat: { enemy: 'banditi.predone', vittoria: 'cassa', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Scappare giù per il ghiaione', effects: [{ type: 'salute', delta: -10 }], vai: 'fallito', reply: 'Rotoli fino al bosco. Del campo non hai visto niente.' },
      ],
    },
    cassa: {
      dove: { qui: true }, proposito: 'La cassa.',
      titolo: 'La cassa', testo: 'Dentro, avvolte in un mantello, insegne di una compagnia d\'armi, strappate a metà. E una lettera di congedo, senza paga, con il sigillo di una casata della regione.',
      opzioni: [
        { text: 'Prendere la lettera e andartene', minuti: 20, vai: 'riuscito', reply: 'Nessuno ti vede scendere.' },
        { text: 'Lasciare la lettera e prendere l\'oro della cassa', effects: [{ type: 'oro', delta: 12 }, { type: 'onore', delta: -1 }], vai: 'fallito',
          reply: 'Oro buono. Ma chi siano i Lupi, non lo saprai.' },
      ],
    },
  },
  ricompensa: { oro: 6, esperienza: 16, fatto: 'lupi.lettera' },
  fallimento: { testo: 'Dei Lupi sai ancora poco. Torneranno a scendere.', esperienza: 4 },
});

Incarichi.registra({
  id: 'lupi.3', fase: 'errante', titolo: 'Il capitano', rischio: 4, arco: 'campagna', inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 1500 }, ore: 'sera', proposito: 'Aspettare il capitano dei Lupi, che ha chiesto di parlarti.',
      titolo: 'Il capitano', testo: 'Sulla strada un uomo smonta da cavallo a dieci passi da te. Mantello logoro, armatura buona. «Sono il capitano dei Lupi. Hai qualcosa di mio, o hai ammazzato qualcuno dei miei. In tutti e due i casi, parliamo.»',
      opzioni: [
        { text: 'Mostrargli la lettera di congedo', serveFatto: 'lupi.lettera', minuti: 40, vai: 'patto' },
        { text: 'Ascoltarlo', minuti: 30, vai: 'parole' },
        { text: 'Sfidarlo subito', combat: { enemy: 'casata.cavaliere', vittoria: 'vinto', stallo: 'parole', fuga: 'fallito', altrimenti: 'fallito' } },
      ],
    },
    parole: {
      dove: { qui: true }, proposito: 'Il capitano.',
      titolo: 'Le sue ragioni', testo: '«Abbiamo combattuto tre anni per una casata. Poi ci hanno mandati via senza paga, e chi chiedeva è finito impiccato. Il grano dei villaggi è la nostra paga.»',
      opzioni: [
        { text: '«Il grano non era loro da dare»: sfidarlo', combat: { enemy: 'casata.cavaliere', vittoria: 'vinto', stallo: 'pari', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Promettergli di portare le sue ragioni a un tribunale', effects: [{ type: 'volonta', delta: -10 }], vai: 'riuscito',
          ricompensa: { oro: 8, onore: 1, esperienza: 20, fatto: 'lupi.patto' }, reply: '«Un cavaliere che promette. Vedremo.» Ti lascia una tregua di un mese.' },
      ],
    },
    patto: {
      dove: { qui: true }, proposito: 'Il capitano.',
      titolo: 'La lettera', testo: 'Il capitano legge la lettera e per un momento non parla. «Ce l\'hai tu. Con questa, un tribunale ci deve ascoltare.»',
      opzioni: [
        { text: 'Proporgli un patto: niente più razzie, e la lettera arriva al tribunale', vai: 'riuscito',
          ricompensa: { oro: 10, onore: 2, esperienza: 22, fatto: 'lupi.patto' }, reply: 'Vi stringete la mano. Dietro di lui, i suoi uomini abbassano le armi.' },
        { text: 'Tenerti la lettera e sfidarlo', combat: { enemy: 'casata.cavaliere', vittoria: 'vinto', stallo: 'pari', fuga: 'fallito', altrimenti: 'fallito' } },
      ],
    },
    pari: {
      dove: { qui: true }, proposito: 'Il capitano.',
      titolo: 'Pari', testo: 'Nessuno dei due cede. Il capitano rinfodera per primo. «Sai combattere. Peccato che stai dalla parte sbagliata.»',
      opzioni: [{ text: 'Lasciarlo andare', vai: 'riuscito', ricompensa: { oro: 8, esperienza: 18, fatto: 'lupi.capitano' } }],
    },
    vinto: {
      dove: { qui: true }, proposito: 'Il capitano.',
      titolo: 'A terra', testo: 'Il capitano è a terra, la spada lontana. «Se muoio io, i miei scendono a valle tutti insieme. Pensaci.»',
      opzioni: [
        { text: 'Risparmiarlo', vai: 'riuscito', ricompensa: { oro: 10, onore: 1, esperienza: 20, fatto: 'lupi.capitano' }, reply: 'Si rialza, raccoglie la spada, se ne va senza voltarsi.' },
        { text: 'Legarlo e portarlo al borgo', minuti: 120, vai: 'riuscito', reply: 'Il signore ringrazia, e lo fa gettare in cella.' },
      ],
    },
  },
  ricompensa: { oro: 14, esperienza: 22, fatto: 'lupi.capitano' },
  fallimento: { testo: 'Il capitano dei Lupi è tornato sul passo, più forte di prima.', esperienza: 5 },
});

Incarichi.registra({
  id: 'lupi.4', fase: 'errante', titolo: 'La neve sul passo', rischio: 5, arco: 'campagna', inizio: 'passo',
  tappe: {
    passo: {
      dove: { sito: ['abbandonato', 'rovina', 'grotta'], entro: 20000 }, ore: 'giorno', proposito: 'Arrivare al passo prima dei soldati mandati a finire i Lupi.',
      titolo: 'Il passo', testo: 'Nevica. Dal basso sale una colonna con le insegne della casata che ha congedato i Lupi: vengono a chiudere i conti. Sul passo, i Lupi; fra loro e la colonna, le donne del villaggio salite a riprendersi il grano.',
      opzioni: [
        { text: 'Mettere in salvo le donne del villaggio', minuti: 90, effects: [{ type: 'forza', delta: -20 }],
          caso: [{ p: 0.6, vai: 'scontro', reply: 'Le porti giù per un canalone. Quando torni, i due schieramenti sono già a tiro.' },
                 { p: 0.4, vai: 'pattuglia', reply: 'Una pattuglia vi taglia la strada.' }] },
        { text: 'Correre dai Lupi', vai: 'scontro' },
      ],
    },
    pattuglia: {
      dove: { qui: true }, proposito: 'La pattuglia.',
      titolo: 'La pattuglia', testo: '«Gente del passo: aiutano i briganti.» Il sergente alza la lancia.',
      opzioni: [
        { text: 'Mettersi davanti alle donne', combat: { enemy: 'casata.soldato', vittoria: 'scontro', stallo: 'scontro', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Dire chi sei e chi sono', effects: [{ type: 'volonta', delta: -12 }],
          caso: [{ p: 0.5, vai: 'scontro', reply: 'Il sergente esita, poi vi lascia passare.' }, { p: 0.5, vai: 'fallito', reply: 'Il sergente non ti crede. Vi riportano tutti a valle, legati.' }] },
      ],
    },
    scontro: {
      dove: { qui: true }, proposito: 'Il passo.',
      titolo: 'Fra due schiere', testo: 'Da una parte i soldati, dall\'altra i Lupi. In mezzo, tu e la neve.',
      opzioni: [
        { text: 'Portare la lettera del congedo al comandante', serveFatto: 'lupi.patto', minuti: 60, vai: 'tregua' },
        { text: 'Combattere con i Lupi', combat: { enemy: 'casata.soldato', vittoria: 'riuscito', stallo: 'ultimo', fuga: 'fallito', altrimenti: 'fallito' },
          reply: 'I soldati ripiegano a valle. I Lupi hanno vinto, per stavolta.' },
        { text: 'Sfidare il capitano dei Lupi davanti a tutti', serveFatto: 'lupi.capitano', combat: { enemy: 'casata.cavaliere', vittoria: 'resa', stallo: 'ultimo', fuga: 'fallito', altrimenti: 'fallito' } },
      ],
    },
    tregua: {
      dove: { qui: true }, proposito: 'Il comandante.',
      titolo: 'La lettera', testo: 'Il comandante legge, si gratta la barba, guarda la neve. «Se lo sapesse il tribunale, la casata ci perderebbe la faccia. Non spetta a me.» Fa suonare la ritirata.',
      opzioni: [{ text: 'Scendere a valle con i Lupi disarmati', minuti: 180, vai: 'riuscito', ricompensa: { oro: 20, onore: 2, esperienza: 30, fatto: 'lupi.compiuta' },
        reply: 'I Lupi consegnano le armi al tribunale. Qualcuno, l\'anno dopo, ara i campi sotto il passo.' }],
    },
    resa: {
      dove: { qui: true }, proposito: 'Il capitano.',
      titolo: 'La resa', testo: 'Il capitano è in ginocchio nella neve. I suoi uomini guardano lui, poi te. Gettano le armi.',
      opzioni: [{ text: 'Consegnarli ai soldati, con la promessa della vita', minuti: 60, vai: 'riuscito', reply: 'Il comandante promette. Speri che la tenga.' }],
    },
    ultimo: {
      dove: { qui: true }, proposito: 'Il passo.',
      titolo: 'La bufera', testo: 'La bufera copre tutto. Quando passa, i due schieramenti si sono ritirati, ognuno dalla sua parte. Nessuno ha vinto.',
      opzioni: [{ text: 'Scendere a valle', minuti: 120, vai: 'fallito' }],
    },
  },
  ricompensa: { oro: 25, onore: 2, esperienza: 28, fatto: 'lupi.compiuta' },
  fallimento: { testo: 'Il passo resta conteso. I Lupi e la casata si faranno la guerra ancora a lungo.', esperienza: 6 },
});

// ─── Profezia «Il re sotto la collina» ───────────────────────────────────────
Incarichi.registra({
  id: 'collina.1', fase: 'errante', titolo: 'Le campane', rischio: 3, arco: 'profezia', inizio: 'cappella',
  tappe: {
    cappella: {
      dove: { porta: 'cappella' }, proposito: 'Chiedere al cappellano delle campane che suonano da sole.',
      titolo: 'Le campane', testo: 'Il cappellano è pallido. «Tre notti di fila, a mezzanotte, la campana ha suonato. Nessuno la tocca. Nei libri vecchi c\'è scritto che succede quando il re sotto la collina si gira nel sonno.» Ti dà una pergamena con un colle disegnato.',
      opzioni: [{ text: 'Prendere la pergamena', minuti: 30, vai: 'colle' }, NON_ORA],
    },
    colle: {
      dove: { sito: ['fantastico', 'rovina', 'grotta'], entro: 15000 }, ore: 'notte', proposito: 'Salire di notte sul colle disegnato nella pergamena.',
      titolo: 'Il colle', testo: 'Sul colle, pietre in cerchio, e dentro il cerchio il terreno è caldo come pane. Intorno, occhi gialli fra i cespugli.',
      opzioni: [
        { text: 'Difendere il cerchio', combat: { enemy: 'bestie.branco', vittoria: 'ascolto', stallo: 'ascolto', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Restare immobile al centro del cerchio', effects: [{ type: 'volonta', delta: -15 }],
          caso: [{ p: 0.6, vai: 'ascolto', reply: 'I lupi girano, annusano, non entrano. Poi spariscono nel buio.' },
                 { p: 0.4, vai: 'fallito', reply: 'Un lupo salta dentro il cerchio. Te la cavi, ma il colle non ti parla più.' }] },
      ],
    },
    ascolto: {
      dove: { qui: true }, proposito: 'Il cerchio.',
      titolo: 'Sotto la terra', testo: 'Appoggi l\'orecchio a terra. Laggiù, lontano, qualcosa respira, lento come la terra. Una voce senza parole ti dice: «Non ancora.»',
      opzioni: [{ text: 'Segnare il posto e scendere', minuti: 60, vai: 'riuscito' }],
    },
  },
  ricompensa: { oro: 4, esperienza: 14, fatto: 'collina.atto1' },
  fallimento: { testo: 'Il colle tace. La campana ha smesso di suonare: per ora.', esperienza: 3 },
});

Incarichi.registra({
  id: 'collina.2', fase: 'errante', titolo: 'Il guardiano di pietra', rischio: 4, arco: 'profezia', inizio: 'porta',
  tappe: {
    porta: {
      dove: { sito: ['grotta', 'rovina', 'fantastico'], entro: 18000 }, ore: 'giorno', proposito: 'Trovare l\'ingresso della collina.',
      titolo: 'La porta nella roccia', testo: 'Una porta di pietra, senza maniglia, mezza coperta dall\'edera. Davanti, una statua di guerriero, alta il doppio di un uomo. Quando ti avvicini, la statua gira la testa.',
      opzioni: [
        { text: 'Combattere il guardiano', combat: { enemy: 'mitici.troll', vittoria: 'dentro', stallo: 'enigma', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Inchinarti e chiedere il passo', minuti: 20, vai: 'enigma' },
      ],
    },
    enigma: {
      dove: { qui: true }, proposito: 'Il guardiano.',
      titolo: 'La domanda', testo: 'La statua parla con una voce di sassi che rotolano. «Che cosa vuoi dal re? La sua spada, il suo oro, o il suo sonno?»',
      opzioni: [
        { text: '«Il suo sonno»', vai: 'dentro', reply: 'La statua si scosta. La porta si apre senza rumore.' },
        { text: '«La sua spada»', caso: [{ p: 0.4, vai: 'dentro', reply: 'La statua ride, e si scosta.' }, { p: 0.6, vai: 'fallito', reply: 'La statua torna pietra. La porta resta chiusa.' }] },
        { text: '«Il suo oro»', effects: [{ type: 'oro', delta: 15 }, { type: 'onore', delta: -1 }], vai: 'fallito', reply: 'Ai tuoi piedi cadono monete antiche. La porta non si aprirà più per te.' },
      ],
    },
    dentro: {
      dove: { qui: true }, proposito: 'Nella collina.',
      titolo: 'La sala', testo: 'Una sala lunga, colonne di radici. In fondo, un trono, e sul trono un uomo che dorme, con la corona e la barba fino ai piedi. Fra le mani, una campana piccola, d\'oro.',
      opzioni: [
        { text: 'Prendere la campana', minuti: 20, vai: 'riuscito', reply: 'Il re non si muove. La campana è tiepida.' },
        { text: 'Non toccare nulla e uscire', minuti: 20, vai: 'riuscito', ricompensa: { oro: 0, onore: 1, esperienza: 20, fatto: 'collina.atto2' }, reply: 'Esci a ritroso, un passo alla volta.' },
      ],
    },
  },
  ricompensa: { oro: 0, esperienza: 22, fatto: 'collina.campana' },
  fallimento: { testo: 'La porta della collina si è chiusa.', esperienza: 5 },
});

Incarichi.registra({
  id: 'collina.3', fase: 'errante', titolo: 'Il risveglio', rischio: 5, arco: 'profezia', inizio: 'collina',
  tappe: {
    collina: {
      dove: { sito: ['fantastico', 'rovina', 'grotta'], entro: 20000 }, ore: 'notte', proposito: 'Tornare alla collina: la terra trema, il re si sveglia.',
      titolo: 'La collina si apre', testo: 'La collina è spaccata in due. Dalla fenditura esce il re, armato, e dietro di lui un\'ombra di guerrieri. «Mille anni. Di chi è ora questa terra?»',
      opzioni: [
        { text: 'Suonare la campana d\'oro', serveFatto: 'collina.campana', minuti: 10, vai: 'sonno' },
        { text: 'Rispondergli: «Di chi la lavora»', effects: [{ type: 'volonta', delta: -15 }],
          caso: [{ p: 0.5, vai: 'ascolta', reply: 'Il re ti guarda a lungo. Abbassa la spada.' }, { p: 0.5, vai: 'duello', reply: '«Parole da servo.» Alza la spada.' }] },
        { text: 'Sfidarlo', vai: 'duello' },
      ],
    },
    duello: {
      dove: { qui: true }, proposito: 'Il re.',
      titolo: 'Il re', testo: 'Il re combatte come nei racconti: lento, terribile, senza fatica.',
      opzioni: [
        { text: 'Combattere', combat: { enemy: 'mitici.cavaliere_nero', vittoria: 'vinto', stallo: 'ascolta', fuga: 'fallito', altrimenti: 'fallito' } },
      ],
    },
    sonno: {
      dove: { qui: true }, proposito: 'La campana.',
      titolo: 'La campana', testo: 'Il suono è piccolo, ma lo sentono tutti. Il re vacilla, si siede sulla pietra, chiude gli occhi. «Non ancora», dice. Le ombre si sciolgono nella nebbia.',
      opzioni: [
        { text: 'Seppellire la campana nella fenditura', minuti: 120, vai: 'riuscito', ricompensa: { oro: 10, onore: 2, esperienza: 30, fatto: 'collina.compiuta' },
          reply: 'Quando ti svegli, la collina è chiusa. Nessuno potrà più svegliarlo.' },
        { text: 'Tenere la campana', minuti: 60, vai: 'riuscito', reply: 'La collina si richiude. La campana, nella tua bisaccia, è tiepida.' },
      ],
    },
    ascolta: {
      dove: { qui: true }, proposito: 'Il re.',
      titolo: 'Il patto', testo: '«Allora dormirò ancora», dice il re, «finché chi la lavora non la tradisce. Tu sarai il mio testimone.» Ti tocca la spalla con la spada. Il colpo ti lascia senza fiato.',
      opzioni: [{ text: 'Restare fino all\'alba', minuti: 240, effects: [{ type: 'salute', delta: -15 }], vai: 'riuscito', ricompensa: { oro: 10, onore: 2, esperienza: 28, fatto: 'collina.compiuta' } }],
    },
    vinto: {
      dove: { qui: true }, proposito: 'Il re.',
      titolo: 'La corona', testo: 'Il re cade in ginocchio e diventa polvere. Resta la corona, nella cenere.',
      opzioni: [
        { text: 'Lasciarla nella collina', minuti: 60, vai: 'riuscito', ricompensa: { oro: 10, onore: 2, esperienza: 30, fatto: 'collina.compiuta' } },
        { text: 'Prenderla', minuti: 30, vai: 'riuscito', effects: [{ type: 'onore', delta: -2 }], ricompensa: { oro: 40, esperienza: 30, fatto: 'collina.compiuta' } },
      ],
    },
  },
  ricompensa: { oro: 25, onore: 1, esperienza: 30, fatto: 'collina.compiuta' },
  fallimento: { testo: 'Il re sotto la collina è sveglio, e la sua ombra cammina per la regione.', esperienza: 6 },
});

// ─── Campagna «La moneta leggera» ────────────────────────────────────────────
Incarichi.registra({
  id: 'moneta.1', fase: 'errante', titolo: 'Le monete leggere', rischio: 2, arco: 'campagna', inizio: 'mercato',
  tappe: {
    mercato: {
      dove: { porta: 'mercato' }, proposito: 'Sentire dal mercante delle monete che non pesano giusto.',
      titolo: 'Al banco del cambiavalute', testo: 'Il cambiavalute ti mette in mano due monete identiche. «Pesale.» Una è più leggera. «Ne girano a centinaia, da un mese. Chi le spende viene sempre dallo stesso villaggio.»',
      opzioni: [{ text: 'Farsi dire quale villaggio', minuti: 20, vai: 'villaggio' }, NON_ORA],
    },
    villaggio: {
      persona: { ruolo: 'popolana', nome: 'Una contadina' },
      dove: { sito: ['villaggio', 'ovile', 'mulino'], entro: 12000 }, ore: 'giorno', proposito: 'Chiedere al villaggio chi paga con monete leggere.',
      titolo: 'Il villaggio', testo: 'I contadini si guardano fra loro. Alla fine una donna parla: «Viene uno a comprare il grano, e paga più del giusto. Sempre di sera, sempre con un sacco di monete nuove.»',
      opzioni: [
        { text: 'Aspettarlo stasera (3 ore)', minuti: 180,
          caso: [{ p: 0.5, vai: 'compratore', reply: 'Dopo ore di attesa arriva un carretto. L\'uomo scende con un sacco che tintinna.' },
                 { p: 0.5, vai: 'tracce', reply: 'Non viene nessuno. Ma qualcuno ha visto un carretto prendere la strada del mulino.' }] },
        NON_ORA,
      ],
    },
    tracce: {
      dove: { qui: true }, proposito: 'Le ruote del carretto.',
      titolo: 'Le ruote', testo: 'Solchi freschi nel fango, verso il fiume. Li segui finché c\'è luce.',
      opzioni: [{ text: 'Continuare al buio', effects: [{ type: 'forza', delta: -12 }],
        caso: [{ p: 0.6, vai: 'compratore', reply: 'Un fuoco, un carretto, un uomo che conta monete.' }, { p: 0.4, vai: 'fallito', reply: 'I solchi finiscono nel fiume. Di là, niente.' }] }],
    },
    compratore: {
      dove: { qui: true }, proposito: 'Il compratore.',
      titolo: 'Il compratore', testo: 'L\'uomo del carretto ti vede e mette mano al coltello. «Il grano è pagato. Non sono affari tuoi.»',
      opzioni: [
        { text: 'Disarmarlo', combat: { enemy: 'banditi.predone', vittoria: 'riuscito', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Comprargli una moneta (2 oro buoni)', prereq: ctx => ctx.knight.oro >= 2, prereqLabel: '(servono 2 oro)', effects: [{ type: 'oro', delta: -2 }],
          caso: [{ p: 0.55, vai: 'riuscito', reply: 'Ride, ti dà una moneta leggera e se ne va. Sul conio, sotto la testa del re, un segno che non dovrebbe esserci: una ruota.' },
                 { p: 0.45, vai: 'fallito', reply: 'Prende l\'oro, sputa per terra e frusta il mulo. Il carretto sparisce nel buio.' }] },
      ],
    },
  },
  ricompensa: { oro: 6, esperienza: 12, fatto: 'moneta.segno' },
  fallimento: { testo: 'Il compratore è sparito, e le monete leggere continuano a girare.', esperienza: 3 },
});

Incarichi.registra({
  id: 'moneta.2', fase: 'errante', titolo: 'Il conio nel mulino', rischio: 3, arco: 'campagna', inizio: 'mulino',
  tappe: {
    mulino: {
      dove: { sito: ['mulino', 'abbandonato', 'rovina'], entro: 15000 }, ore: 'notte', proposito: 'Entrare di notte nel mulino dove, dicono, la ruota gira anche senza grano.',
      titolo: 'Il mulino', testo: 'La ruota gira, ma la macina è ferma. Dentro, una forgia accesa e due uomini che battono metallo su uno stampo. Un terzo fa la guardia alla porta.',
      opzioni: [
        { text: 'Entrare dalla porta', combat: { enemy: 'banditi.boscaglia', vittoria: 'stampo', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Bloccare la ruota e aspettare che escano', minuti: 60, effects: [{ type: 'forza', delta: -15 }],
          caso: [{ p: 0.4, vai: 'stampo', reply: 'Escono a vedere la ruota, uno alla volta. Il primo lo fermi tu, gli altri scappano nel buio.' },
                 { p: 0.6, vai: 'tutti', reply: 'Escono tutti e tre insieme, con i martelli.' }] },
      ],
    },
    tutti: {
      dove: { qui: true }, proposito: 'I falsari.',
      titolo: 'I martelli', testo: 'Tre uomini con i martelli da forgia. Nessuno di loro sembra un soldato, ma tutti e tre sanno colpire.',
      opzioni: [{ text: 'Combattere', combat: { enemy: 'banditi.boscaglia', vittoria: 'stampo', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } }],
    },
    stampo: {
      dove: { qui: true }, proposito: 'Lo stampo.',
      titolo: 'Lo stampo', testo: 'Lo stampo è d\'acciaio buono, lavoro di un maestro. Sul fianco, inciso piccolo, lo stesso segno della ruota. E una lettera: «Il siniscalco vuole il doppio per la prossima luna.»',
      opzioni: [
        { text: 'Prendere stampo e lettera', minuti: 20, vai: 'riuscito' },
        { text: 'Spaccare lo stampo sull\'incudine', minuti: 20, vai: 'riuscito', ricompensa: { oro: 6, onore: 1, esperienza: 16, fatto: 'moneta.stampo' },
          reply: 'Che nessuno lo usi più. La lettera la tieni.' },
      ],
    },
  },
  ricompensa: { oro: 8, esperienza: 16, fatto: 'moneta.stampo' },
  fallimento: { testo: 'Il mulino è vuoto quando torni. Lo stampo è altrove.', esperienza: 4 },
});

Incarichi.registra({
  id: 'moneta.3', fase: 'errante', titolo: 'L\'uomo del siniscalco', rischio: 3, arco: 'campagna', inizio: 'palazzo',
  tappe: {
    palazzo: {
      dove: { porta: 'palazzo' }, proposito: 'Portare la lettera al palazzo: c\'è un siniscalco di mezzo.',
      titolo: 'Il palazzo', testo: 'Il siniscalco ti riceve con un sorriso largo. Legge la lettera, la piega, la mette in tasca. «Una calunnia. Ma vi ringrazio di avermela portata: me ne occupo io.»',
      opzioni: [
        { text: 'Accusarlo davanti alla corte', effects: [{ type: 'volonta', delta: -12 }],
          caso: [{ p: 0.3, vai: 'riuscito', ricompensa: { oro: 4, onore: 2, esperienza: 18, fatto: 'moneta.siniscalco' }, reply: 'Il signore ascolta, poi fa chiamare le guardie. Il siniscalco impallidisce.' },
                 { p: 0.7, vai: 'notte', reply: 'Nessuno ti crede, ma il siniscalco ti ha guardato in un modo che non ti piace.' }] },
        { text: 'Fingere di credergli, e seguirlo stanotte', minuti: 30, vai: 'notte' },
        NON_ORA,
      ],
    },
    notte: {
      dove: { fuori: true, oltre: 800 }, ore: 'notte', proposito: 'Seguire di notte l\'uomo del siniscalco fuori dal borgo.',
      titolo: 'Fuori dal borgo', testo: 'Un uomo incappucciato esce da una porticina del palazzo e prende la strada dei campi. A un incrocio lo aspetta un altro, a cavallo, con le insegne della casata.',
      opzioni: [
        { text: 'Fermarli tutti e due', combat: { enemy: 'casata.soldato', vittoria: 'prova', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Ascoltare da dietro la siepe', minuti: 30,
          caso: [{ p: 0.45, vai: 'prova', reply: 'Parlano di monete, di una rocca, di un maestro che vuole più oro. Basta.' }, { p: 0.55, vai: 'fallito', reply: 'Un cane abbaia. Spronano e spariscono.' }] },
      ],
    },
    prova: {
      dove: { qui: true }, proposito: 'La prova.',
      titolo: 'La prova', testo: 'Adesso sai: il siniscalco vende le monete, e il maestro che le batte lavora in una rocca che nessuno usa più.',
      opzioni: [{ text: 'Tornare al palazzo e parlare al signore', minuti: 120, vai: 'riuscito', reply: 'Il signore ascolta in silenzio. Il siniscalco, la sera stessa, non c\'è più.' }],
    },
  },
  ricompensa: { oro: 8, onore: 1, esperienza: 16, fatto: 'moneta.siniscalco' },
  fallimento: { testo: 'Il siniscalco ha bruciato ogni prova. Ma il maestro dei falsari è ancora al lavoro.', esperienza: 4 },
});

Incarichi.registra({
  id: 'moneta.4', fase: 'errante', titolo: 'La fucina nella rocca', rischio: 4, arco: 'campagna', inizio: 'rocca',
  tappe: {
    rocca: {
      dove: { sito: ['abbandonato', 'rovina'], entro: 20000 }, ore: 'notte', proposito: 'Entrare nella rocca abbandonata dove il maestro batte le monete false.',
      titolo: 'La rocca', testo: 'Dal camino della rocca esce fumo. Nel cortile, guardie pagate bene; dentro, il ritmo regolare di un martello.',
      opzioni: [
        { text: 'Aprirti la strada nel cortile', combat: { enemy: 'casata.cavaliere', vittoria: 'fucina', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Entrare dalla cantina', effects: [{ type: 'forza', delta: -18 }],
          caso: [{ p: 0.4, vai: 'fucina', reply: 'Una grata arrugginita, un cunicolo, e sei dentro.' }, { p: 0.6, vai: 'guardie', reply: 'La grata cede con un fracasso.' }] },
      ],
    },
    guardie: {
      dove: { qui: true }, proposito: 'Le guardie.',
      titolo: 'Le guardie', testo: 'Due guardie scendono con le torce.',
      opzioni: [{ text: 'Combattere', combat: { enemy: 'casata.soldato', vittoria: 'fucina', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } }],
    },
    fucina: {
      dove: { qui: true }, proposito: 'Il maestro.',
      titolo: 'Il maestro', testo: 'Un vecchio con le braccia di un fabbro, gli occhiali sul naso. Non smette di battere. «Il siniscalco è caduto, lo so. Io faccio monete: belle, quasi giuste. Ti propongo un affare.»',
      opzioni: [
        { text: 'Arrestarlo e portarlo al signore', minuti: 180, vai: 'riuscito', reply: 'Viene senza resistere. Si porta solo gli occhiali.' },
        { text: 'Spegnere la forgia e distruggere tutto', minuti: 60, vai: 'riuscito', ricompensa: { oro: 12, onore: 2, esperienza: 24, fatto: 'moneta.compiuta' },
          reply: 'Il vecchio guarda gli stampi spezzati come si guarda un figlio morto.' },
        { text: 'Accettare l\'affare: un sacco di monete buone per lasciarlo andare', vai: 'riuscito', ricompensa: { oro: 30, onore: -2, esperienza: 20, fatto: 'moneta.compiuta' },
          reply: 'Il sacco pesa giusto. Il vecchio è già sparito.' },
      ],
    },
  },
  ricompensa: { oro: 20, onore: 1, esperienza: 24, fatto: 'moneta.compiuta' },
  fallimento: { testo: 'Il maestro è scappato con gli stampi. Le monete leggere torneranno.', esperienza: 5 },
});

// ─── Campagna «La febbre dei pozzi» ──────────────────────────────────────────
Incarichi.registra({
  id: 'febbre.1', fase: 'errante', titolo: 'La febbre', rischio: 1, arco: 'campagna', inizio: 'guaritore',
  tappe: {
    guaritore: {
      dove: { porta: 'guaritore' }, proposito: 'Sentire dal guaritore della febbre che viene dai villaggi.',
      titolo: 'Il guaritore', testo: 'Il guaritore ha le mani gialle d\'erbe. «Tre villaggi, la stessa febbre. Non passa da uomo a uomo: viene dall\'acqua. Qualcuno deve andare a vedere, e portare queste.» Ti dà un sacchetto di radici.',
      opzioni: [{ text: 'Prendere le radici', minuti: 20, vai: 'villaggio' }, NON_ORA],
    },
    villaggio: {
      persona: { ruolo: 'bambino', nome: 'Un bambino' },
      dove: { sito: ['villaggio', 'ovile', 'mulino'], entro: 12000 }, ore: 'giorno', proposito: 'Portare le radici del guaritore al villaggio malato.',
      titolo: 'Il villaggio malato', testo: 'Gente sdraiata davanti alle case, al sole. Il pozzo ha un odore dolciastro. Un bambino ti guarda senza forza di parlare.',
      opzioni: [
        { text: 'Far bollire l\'acqua e dare le radici, casa per casa (Forza −20)', minuti: 240, effects: [{ type: 'forza', delta: -20 }], vai: 'riuscito',
          ricompensa: { onore: 1, esperienza: 6, fatto: 'febbre.pozzo' }, reply: 'Qualche ora dopo il bambino beve da solo.' },
        { text: 'Lasciare le radici al capovilla', minuti: 30, vai: 'riuscito' },
        { text: 'Andartene prima che la febbre prenda anche te', vai: 'fallito', effects: [{ type: 'onore', delta: -1 }], reply: 'Il capovilla ti guarda andare senza dire niente.' },
      ],
    },
  },
  ricompensa: { oro: 2, esperienza: 6, fatto: 'febbre.pozzo' },
  fallimento: { testo: 'La febbre ha preso un altro villaggio.', esperienza: 1 },
});

Incarichi.registra({
  id: 'febbre.2', fase: 'errante', titolo: 'La sorgente', rischio: 2, arco: 'campagna', inizio: 'sorgente',
  tappe: {
    sorgente: {
      dove: { sito: ['grotta', 'rovina', 'eremo'], entro: 15000 }, ore: 'giorno', proposito: 'Risalire l\'acqua fino alla sorgente che avvelena i pozzi.',
      titolo: 'La sorgente', testo: 'La sorgente esce da una roccia. Nell\'acqua, una carcassa di cervo gonfia, e intorno lupi magri che non hanno voglia di lasciarla.',
      opzioni: [
        { text: 'Scacciarli con la spada', combat: { enemy: 'bestie.branco', vittoria: 'carcassa', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Accendere un fuoco e aspettare che se ne vadano (2 ore)', minuti: 120,
          caso: [{ p: 0.25, vai: 'carcassa', reply: 'Il fumo li innervosisce. Uno alla volta, se ne vanno.' }, { p: 0.75, vai: 'branco', reply: 'Il fuoco li tiene lontani, ma non abbastanza: il capobranco viene avanti.' }] },
      ],
    },
    branco: {
      dove: { qui: true }, proposito: 'Il capobranco.',
      titolo: 'Il capobranco', testo: 'Il lupo più grosso ringhia, le orecchie basse.',
      opzioni: [
        { text: 'Affrontarlo', combat: { enemy: 'bestie.branco', vittoria: 'carcassa', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Ritirarti e lasciare la sorgente ai lupi', vai: 'fallito' },
      ],
    },
    carcassa: {
      dove: { qui: true }, proposito: 'La carcassa.',
      titolo: 'La carcassa', testo: 'Tiri fuori la carcassa dall\'acqua. Ma sotto, sulle pietre, c\'è altro: sacchi di calce rotti, gettati lì di proposito. Qualcuno voleva i pozzi avvelenati.',
      opzioni: [{ text: 'Pulire la sorgente e prendere un sacco come prova (Forza −15)', minuti: 120, effects: [{ type: 'forza', delta: -15 }],
        caso: [{ p: 0.75, vai: 'riuscito', reply: 'Dopo qualche ora l\'acqua corre chiara.' },
               { p: 0.25, vai: 'fallito', reply: 'La calce ti brucia le mani e gli occhi. Devi lasciare tutto e scendere a valle.' }] }],
    },
  },
  ricompensa: { oro: 5, esperienza: 10, fatto: 'febbre.sacchi' },
  fallimento: { testo: 'La sorgente resta avvelenata.', esperienza: 2 },
});

Incarichi.registra({
  id: 'febbre.3', fase: 'errante', titolo: 'Le erbe dell\'eremita', rischio: 2, arco: 'campagna', inizio: 'eremo',
  tappe: {
    eremo: {
      dove: { sito: ['eremo', 'ospizio'], entro: 15000 }, ore: 'giorno', proposito: 'Chiedere all\'eremita l\'erba che guarisce la febbre.',
      titolo: 'L\'eremita', testo: 'L\'eremita annusa il sacco di calce e sputa. «Calce da conceria. Chi l\'ha buttata sapeva cosa faceva.» Poi indica le colline. «Per i malati serve l\'erba lupina: cresce solo fra le pietre vecchie, dove nessuno va.»',
      opzioni: [{ text: 'Andare a cercarla', minuti: 20, vai: 'erba' }, NON_ORA],
    },
    erba: {
      dove: { sito: ['rovina', 'fantastico', 'grotta'], entro: 12000 }, ore: 'giorno', proposito: 'Cogliere l\'erba lupina fra le pietre vecchie.',
      titolo: 'Fra le pietre', testo: 'L\'erba c\'è, fitta, fra le crepe. E fra le crepe c\'è anche una vipera grossa come un braccio.',
      opzioni: [
        { text: 'Ucciderla', combat: { enemy: 'bestie.vipera', vittoria: 'riuscito', stallo: 'morso', fuga: 'fallito', altrimenti: 'morso' } },
        { text: 'Coglierla piano, un ciuffo alla volta (Volontà −10)', effects: [{ type: 'volonta', delta: -10 }],
          caso: [{ p: 0.4, vai: 'riuscito', reply: 'La vipera non si muove. Esci con le mani piene.' }, { p: 0.6, vai: 'morso', reply: 'Un dolore secco alla mano.' }] },
      ],
    },
    morso: {
      dove: { qui: true }, proposito: 'Il morso.',
      titolo: 'Il morso', testo: 'La mano si gonfia. L\'erba ce l\'hai, ma la testa gira.',
      opzioni: [{ text: 'Tornare dall\'eremita, finché ce la fai', effects: [{ type: 'salute', delta: -15 }], minuti: 120,
        caso: [{ p: 0.35, vai: 'riuscito', reply: 'L\'eremita incide, succhia, sputa. «Vivrai. E anche loro.»' },
               { p: 0.65, vai: 'fallito', reply: 'Cadi al guado. Quando ti rialzi, l\'erba se l\'è presa il fiume.' }] }],
    },
  },
  ricompensa: { oro: 4, esperienza: 10, fatto: 'febbre.erba' },
  fallimento: { testo: 'L\'erba lupina è rimasta fra le pietre.', esperienza: 2 },
});

Incarichi.registra({
  id: 'febbre.4', fase: 'errante', titolo: 'Il cordone', rischio: 3, arco: 'campagna', inizio: 'palazzo',
  tappe: {
    palazzo: {
      dove: { porta: 'palazzo' }, proposito: 'Il signore vuole bruciare il villaggio malato: portargli l\'erba e la prova.',
      titolo: 'Il signore', testo: 'Il signore ascolta, la mano sulla fronte. «Ho già mandato i soldati. Nessuno esce da quel villaggio, e domani si brucia tutto, case e febbre.» Sul tavolo, un rotolo di pergamena con il sigillo di una conceria.',
      opzioni: [
        { text: 'Mostrargli il sacco di calce e il sigillo della conceria', serveFatto: 'febbre.sacchi', minuti: 60, vai: 'villaggio', fatto: 'febbre.ordine',
          reply: 'Il signore impallidisce, poi scrive un ordine. «Portalo tu. Corri.»' },
        { text: 'Correre al villaggio con l\'erba, ordine o no', minuti: 10, vai: 'cordone' },
        NON_ORA,
      ],
    },
    cordone: {
      persona: { ruolo: 'soldato', nome: 'Il sergente' },
      dove: { sito: ['villaggio', 'ovile', 'mulino'], entro: 12000 }, proposito: 'Passare il cordone dei soldati e portare l\'erba ai malati.',
      titolo: 'Il cordone', testo: 'Soldati con le torce intorno al villaggio. Il sergente ti sbarra la strada. «Nessuno entra. Domani brucia.»',
      opzioni: [
        { text: 'Passare con la forza', combat: { enemy: 'casata.soldato', vittoria: 'cura', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Convincere il sergente (Volontà −12)', effects: [{ type: 'volonta', delta: -12 }],
          caso: [{ p: 0.35, vai: 'cura', reply: '«Ho una figlia là dentro», dice piano. Si scosta.' }, { p: 0.65, vai: 'fallito', reply: '«Ordini.» Non si muove.' }] },
      ],
    },
    villaggio: {
      dove: { sito: ['villaggio', 'ovile', 'mulino'], entro: 12000 }, proposito: 'Portare l\'ordine del signore al cordone e l\'erba ai malati.',
      titolo: 'L\'ordine', testo: 'Il sergente legge l\'ordine, lo rilegge, poi fa abbassare le torce.',
      opzioni: [{ text: 'Entrare con l\'erba', minuti: 30, vai: 'cura' }],
    },
    cura: {
      dove: { qui: true }, proposito: 'I malati.',
      titolo: 'L\'erba lupina', testo: 'Il guaritore arriva con una pentola grande. Per una notte intera si bolle e si porta. Il mattino dopo, la prima donna si alza in piedi.',
      opzioni: [{ text: 'Restare fino al mattino', minuti: 240, vai: 'riuscito' }],
    },
  },
  ricompensa: { oro: 10, onore: 2, esperienza: 18, fatto: 'febbre.compiuta' },
  fallimento: { testo: 'Il villaggio è bruciato. Della febbre non si parla più, e neanche del villaggio.', esperienza: 4 },
});

// ─── Profezia «Il lupo bianco» ───────────────────────────────────────────────
Incarichi.registra({
  id: 'lupobianco.1', fase: 'errante', titolo: 'La vecchia del bosco', rischio: 3, arco: 'profezia', inizio: 'capanna',
  tappe: {
    capanna: {
      persona: { ruolo: 'popolana', nome: 'La vecchia' },
      dove: { sito: ['eremo', 'capanna', 'rovina'], entro: 12000 }, ore: 'sera', proposito: 'Andare dalla vecchia del bosco che ha visto il lupo bianco.',
      titolo: 'La vecchia', testo: 'La vecchia rimesta una pentola senza guardarti. «Il lupo bianco è sceso dai monti. Quando il lupo bianco ulula tre notti, muore un signore. Due notti sono già passate.» Fuori, un ululato lungo.',
      opzioni: [
        { text: 'Uscire a vedere', vai: 'radura' },
        { text: 'Chiederle come si ferma', minuti: 30, vai: 'radura', fatto: 'lupobianco.parole', reply: '«Non si ferma. Si guarda negli occhi, e si vede chi è.»' },
      ],
    },
    radura: {
      dove: { qui: true }, proposito: 'La radura.',
      titolo: 'La radura', testo: 'Nella radura, lupi grigi, tanti. Del bianco, nessuna traccia: solo orme più grandi delle altre.',
      opzioni: [
        { text: 'Farti largo fra i lupi', combat: { enemy: 'bestie.branco', vittoria: 'riuscito', stallo: 'riuscito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Restare immobile e lasciarli passare (Volontà −15)', effects: [{ type: 'volonta', delta: -15 }],
          caso: [{ p: 0.6, vai: 'riuscito', reply: 'Ti girano intorno e se ne vanno, verso il castello.' }, { p: 0.4, vai: 'fallito', reply: 'Uno ti salta addosso. Te la cavi, ma le orme le perdi.' }] },
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 14, fatto: 'lupobianco.atto1' },
  fallimento: { testo: 'Il lupo bianco è passato senza che tu lo vedessi.', esperienza: 3 },
});

Incarichi.registra({
  id: 'lupobianco.2', fase: 'errante', titolo: 'La terza notte', rischio: 4, arco: 'profezia', inizio: 'strada',
  tappe: {
    strada: {
      dove: { fuori: true, oltre: 1500 }, ore: 'notte', proposito: 'Aspettare il lupo bianco sulla strada del castello, la terza notte.',
      titolo: 'Il lupo bianco', testo: 'Sulla strada, alla luna, un lupo bianco grande come un vitello. Si ferma a guardarti. Ha gli occhi di un uomo.',
      opzioni: [
        { text: 'Guardarlo negli occhi, come ha detto la vecchia', serveFatto: 'lupobianco.parole', minuti: 10, vai: 'occhi' },
        { text: 'Seguirlo', minuti: 90,
          caso: [{ p: 0.55, vai: 'tana', reply: 'Lo segui fino all\'alba, fino a una grotta.' }, { p: 0.45, vai: 'fallito', reply: 'All\'alba non c\'è più. Dal castello, una campana a morto.' }] },
        { text: 'Attaccarlo', combat: { enemy: 'mitici.mannaro', vittoria: 'ferito', stallo: 'tana', fuga: 'fallito', altrimenti: 'fallito' } },
      ],
    },
    occhi: {
      dove: { qui: true }, proposito: 'Gli occhi.',
      titolo: 'Gli occhi', testo: 'Lo guardi, e lui non scappa. Sono gli occhi del figlio del signore: lo hai visto una volta, a una festa. Il lupo abbassa la testa e se ne va verso i monti.',
      opzioni: [{ text: 'Lasciarlo andare, e ricordare la strada', vai: 'riuscito', ricompensa: { oro: 0, onore: 1, esperienza: 22, fatto: 'lupobianco.figlio' } }],
    },
    ferito: {
      dove: { qui: true }, proposito: 'Il lupo ferito.',
      titolo: 'Ferito', testo: 'Il lupo fugge zoppicando, lasciando sangue sull\'erba dei campi. Lo segui facilmente.',
      opzioni: [{ text: 'Seguire il sangue', minuti: 60, vai: 'tana' }],
    },
    tana: {
      dove: { qui: true }, proposito: 'La tana.',
      titolo: 'La tana', testo: 'All\'ingresso della grotta, vestiti da nobile, strappati, e un anello con lo stemma del signore.',
      opzioni: [{ text: 'Prendere l\'anello e segnare il posto', minuti: 30, vai: 'riuscito' }],
    },
  },
  ricompensa: { oro: 8, esperienza: 20, fatto: 'lupobianco.tana' },
  fallimento: { testo: 'La terza notte è passata. Il signore è morto nel sonno.', esperienza: 5 },
});

Incarichi.registra({
  id: 'lupobianco.3', fase: 'errante', titolo: 'Il figlio del signore', rischio: 5, arco: 'profezia', inizio: 'grotta',
  tappe: {
    grotta: {
      dove: { sito: ['grotta', 'rovina', 'fantastico'], entro: 20000 }, ore: 'notte', proposito: 'Tornare alla tana del lupo bianco: stanotte è luna piena.',
      titolo: 'La tana', testo: 'Dentro, un giovane nudo trema contro la roccia. «Non volevo. Ogni luna peggio. Stanotte sarà mio padre, lo so.» I suoi occhi diventano gialli.',
      opzioni: [
        { text: 'Legarlo con le catene e tenerlo fino all\'alba (Forza −25)', serveFatto: 'lupobianco.figlio', effects: [{ type: 'forza', delta: -25 }], minuti: 360, vai: 'alba' },
        { text: 'Parlargli di suo padre, tenerlo uomo finché si può (Volontà −20)', effects: [{ type: 'volonta', delta: -20 }],
          caso: [{ p: 0.45, vai: 'alba', reply: 'Parli tutta la notte. Ogni volta che gli occhi diventano gialli, torni a dire il nome di suo padre.' },
                 { p: 0.55, vai: 'lupo', reply: 'A metà della notte smette di ascoltarti.' }] },
        { text: 'Combattere ciò che sta diventando', combat: { enemy: 'mitici.mannaro', vittoria: 'vinto', stallo: 'alba', fuga: 'fallito', altrimenti: 'fallito' } },
      ],
    },
    lupo: {
      dove: { qui: true }, proposito: 'Il lupo bianco.',
      titolo: 'Il lupo bianco', testo: 'Il giovane non c\'è più: c\'è il lupo bianco, fra te e l\'uscita della grotta.',
      opzioni: [
        { text: 'Combattere', combat: { enemy: 'mitici.mannaro', vittoria: 'vinto', stallo: 'alba', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Sbarrare l\'uscita e resistere fino all\'alba', effects: [{ type: 'salute', delta: -25 }],
          caso: [{ p: 0.5, vai: 'alba', reply: 'Ti graffia, ti morde, ma alla fine si accascia, uomo.' }, { p: 0.5, vai: 'fallito', reply: 'Ti travolge. Quando ti rialzi, la grotta è vuota.' }] },
      ],
    },
    alba: {
      dove: { qui: true }, proposito: 'L\'alba.',
      titolo: 'L\'alba', testo: 'Quando la luna cala, il giovane dorme, uomo. La maledizione non è passata, ma ha resistito una notte: la vecchia del bosco dice che ne basta una, la prima, per spezzarla.',
      opzioni: [{ text: 'Riportarlo al castello', minuti: 180, vai: 'riuscito', ricompensa: { oro: 20, onore: 2, esperienza: 30, fatto: 'lupobianco.compiuta' },
        reply: 'Il signore abbraccia il figlio senza dire niente. Poi ti guarda, e annuisce.' }],
    },
    vinto: {
      dove: { qui: true }, proposito: 'Il lupo bianco.',
      titolo: 'Il lupo bianco', testo: 'Il lupo bianco è a terra. Mentre muore torna giovane, e ti guarda senza odio.',
      opzioni: [{ text: 'Portare il corpo al castello', minuti: 240, vai: 'riuscito', reply: 'Il signore vive. Il figlio no. Nessuno, al castello, ti ringrazia ad alta voce.' }],
    },
  },
  ricompensa: { oro: 25, esperienza: 28, fatto: 'lupobianco.compiuta' },
  fallimento: { testo: 'Il lupo bianco ha ululato la terza notte. Il signore è morto, e il figlio è sparito sui monti.', esperienza: 6 },
});

// ─── Profezia «Il giorno senza sole» ─────────────────────────────────────────
Incarichi.registra({
  id: 'eclisse.1', fase: 'errante', titolo: 'Il calendario delle stelle', rischio: 3, arco: 'profezia', inizio: 'cappella',
  tappe: {
    cappella: {
      dove: { porta: 'cappella' }, proposito: 'Sentire dal cappellano del calendario delle stelle.',
      titolo: 'Il calendario', testo: 'Il cappellano srotola un calendario vecchio, coperto di cerchi. «Fra poco il sole si spegnerà a mezzogiorno, per il tempo di un Pater. Io lo so dai conti. Ma c\'è chi lo sa da una profezia, e prepara qualcosa. Dei pellegrini spariscono, all\'ospizio della strada vecchia.»',
      opzioni: [{ text: 'Andare all\'ospizio', minuti: 20, vai: 'ospizio' }, NON_ORA],
    },
    ospizio: {
      dove: { sito: ['ospizio', 'eremo', 'villaggio'], entro: 15000 }, proposito: 'Cercare all\'ospizio i pellegrini spariti.',
      titolo: 'L\'ospizio', testo: 'L\'ospite è nervoso. «Sono partiti di notte, con degli uomini in nero che dicevano di portarli a un santuario.» Nel cortile, uno di quegli uomini sta ancora caricando un mulo.',
      opzioni: [
        { text: 'Fermarlo', combat: { enemy: 'banditi.boscaglia', vittoria: 'riuscito', stallo: 'riuscito', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Seguirlo a distanza (2 ore)', minuti: 120,
          caso: [{ p: 0.6, vai: 'riuscito', reply: 'Il mulo va verso le pietre vecchie, dove la strada finisce.' }, { p: 0.4, vai: 'fallito', reply: 'Si accorge di te e taglia per il bosco.' }] },
      ],
    },
  },
  ricompensa: { oro: 4, esperienza: 14, fatto: 'eclisse.atto1' },
  fallimento: { testo: 'Gli uomini in nero e i pellegrini sono spariti.', esperienza: 3 },
});

Incarichi.registra({
  id: 'eclisse.2', fase: 'errante', titolo: 'Il cerchio nero', rischio: 4, arco: 'profezia', inizio: 'cerchio',
  tappe: {
    cerchio: {
      dove: { sito: ['rovina', 'fantastico', 'grotta'], entro: 18000 }, ore: 'notte', proposito: 'Entrare nel cerchio di pietre dove gli uomini in nero tengono i pellegrini.',
      titolo: 'Il cerchio', testo: 'Pietre in cerchio, una pietra piatta nel mezzo. I pellegrini sono legati a un palo. Gli uomini in nero cantano, e qualcosa, fra le pietre, risponde.',
      opzioni: [
        { text: 'Liberare i pellegrini con la spada', combat: { enemy: 'banditi.predone', vittoria: 'liberi', stallo: 'liberi', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Rovesciare la pietra piatta mentre cantano (Forza −20)', effects: [{ type: 'forza', delta: -20 }],
          caso: [{ p: 0.5, vai: 'liberi', reply: 'La pietra si rovescia. Il canto si spezza, e gli uomini in nero scappano urlando.' }, { p: 0.5, vai: 'ombre', reply: 'La pietra non si muove. Le ombre fra le pietre sì.' }] },
      ],
    },
    ombre: {
      dove: { qui: true }, proposito: 'Le ombre.',
      titolo: 'Le ombre', testo: 'Dalle pietre si staccano figure fatte di buio, con le armi di guerrieri morti da secoli.',
      opzioni: [{ text: 'Combattere', combat: { enemy: 'mitici.spettro', vittoria: 'liberi', stallo: 'fallito', fuga: 'fallito', altrimenti: 'fallito' } }],
    },
    liberi: {
      dove: { qui: true }, proposito: 'I pellegrini.',
      titolo: 'I pellegrini', testo: 'I pellegrini piangono e ringraziano. Uno di loro ha sentito il capo dei neri: «Al giorno senza sole, all\'altare grande, il sangue di un cavaliere farà tornare il re antico.»',
      opzioni: [{ text: 'Riportarli all\'ospizio', minuti: 180, vai: 'riuscito' }],
    },
  },
  ricompensa: { oro: 8, esperienza: 22, fatto: 'eclisse.atto2' },
  fallimento: { testo: 'Il cerchio è vuoto all\'alba. Dei pellegrini, nessuna traccia.', esperienza: 5 },
});

Incarichi.registra({
  id: 'eclisse.3', fase: 'errante', titolo: 'Il giorno senza sole', rischio: 5, arco: 'profezia', inizio: 'altare',
  tappe: {
    altare: {
      dove: { sito: ['fantastico', 'rovina', 'abbandonato'], entro: 20000 }, ore: 'mezzogiorno', proposito: 'Arrivare all\'altare grande a mezzogiorno, quando il sole si spegnerà.',
      titolo: 'Il sole nero', testo: 'Il sole si mangia da un lato. Sull\'altare, il capo degli uomini in nero, in armatura antica, ti aspetta. «Sei venuto da solo. Meglio.» Il buio arriva come un\'ondata.',
      opzioni: [
        { text: 'Combatterlo nel buio', combat: { enemy: 'mitici.cavaliere_nero', vittoria: 'luce', stallo: 'buio', fuga: 'fallito', altrimenti: 'fallito' } },
        { text: 'Tenere la posizione e aspettare la luce (Volontà −20)', effects: [{ type: 'volonta', delta: -20 }],
          caso: [{ p: 0.5, vai: 'luce', reply: 'Il buio dura il tempo di un Pater. Quando torna il sole, i suoi uomini sono già scappati.' }, { p: 0.5, vai: 'buio', reply: 'Nel buio, una lama ti cerca.' }] },
      ],
    },
    buio: {
      dove: { qui: true }, proposito: 'Il buio.',
      titolo: 'Nel buio', testo: 'Non vedi niente. Senti solo il respiro dell\'altro, e il ferro.',
      opzioni: [{ text: 'Colpire verso il respiro', effects: [{ type: 'salute', delta: -20 }],
        caso: [{ p: 0.5, vai: 'luce', reply: 'Il colpo va a segno. Quando torna il sole, è in ginocchio.' }, { p: 0.5, vai: 'fallito', reply: 'Quando torna il sole, l\'altare è sporco di sangue: il tuo.' }] }],
    },
    luce: {
      dove: { qui: true }, proposito: 'La luce.',
      titolo: 'La luce', testo: 'Il sole torna. L\'uomo in armatura antica è solo un vecchio, ora, con gli occhi bianchi. «Il re non tornerà», mormora.',
      opzioni: [
        { text: 'Rompere l\'altare', minuti: 120, vai: 'riuscito', ricompensa: { oro: 10, onore: 2, esperienza: 30, fatto: 'eclisse.compiuta' } },
        { text: 'Prendere l\'armatura antica', minuti: 30, vai: 'riuscito', ricompensa: { oro: 40, onore: -2, esperienza: 30, fatto: 'eclisse.compiuta' } },
      ],
    },
  },
  ricompensa: { oro: 25, onore: 1, esperienza: 30, fatto: 'eclisse.compiuta' },
  fallimento: { testo: 'Il giorno senza sole è passato, e all\'altare qualcuno ha versato il sangue di un cavaliere.', esperienza: 6 },
});

// Sala d'armi: il fantoccio nuovo (lavoro, anche da garzone)
Incarichi.registra({
  id: 'veglia.fantoccio', fase: 'veglia', titolo: 'Il fantoccio', rischio: 1,
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'saladarmi' }, chi: "Il maestro d'armi",
    testo: "Il maestro d'armi prende a calci quel che resta del fantoccio di paglia. «Me l'hanno sfondato i ragazzi del capitano. Ne voglio uno nuovo per domani: paglia buona, un palo dritto, e che regga un colpo vero. Trovale fuori, al casale.»",
    accetta: 'Accettare',
    voce: { chi: 'Voce di cortile', testo: 'Il maestro d\'armi cerca chi gli rifaccia il fantoccio per gli esercizi.',
      varianti: ['Il maestro d\'armi {cerca|vuole} {qualcuno|un ragazzo con le mani buone} che gli rifaccia il fantoccio{ di paglia|}.'] },
  },
  scadenza: 2 * 24 * 60,
  inizio: 'paglia',
  tappe: {
    paglia: {
      dove: { sito: ['casale', 'villaggio'], entro: 4000 }, ore: 'giorno', proposito: 'Procurarsi paglia e un palo per il fantoccio del maestro d\'armi.',
      titolo: 'Il fienile del casale', testo: 'Il fienile è pieno fino al tetto. Il contadino sta riparando una staccionata e ti guarda arrivare senza smettere di battere.',
      opzioni: [
        { text: 'Chiedergli paglia e un palo in cambio di una mano alla staccionata (1 ora)', minuti: 60, effects: [{ type: 'forza', delta: -8 }], vai: 'cortile',
          reply: 'Lavorate in silenzio. Alla fine ti carica sulle spalle una balla di paglia e un palo di castagno.' },
        { text: 'Comprare paglia e palo', minuti: 15, effects: [{ type: 'oro', delta: -1 }], vai: 'cortile', reply: 'Una moneta, e il contadino ti aiuta pure a legare la balla.' },
        { text: 'Prendere la paglia dal retro del fienile senza chiedere', caso: [{ p: 0.6, vai: 'cortile', reply: 'Nessuno ti vede. Il palo lo stacchi da una siepe.' },
          { p: 0.4, vai: 'fallito', reply: 'Il contadino ti vede, e ti rincorre col martello fino alla strada.' }] },
        NON_ORA,
      ],
    },
    cortile: {
      dove: { porta: 'saladarmi' }, proposito: 'Fare il fantoccio nuovo per il maestro d\'armi.',
      titolo: 'Il cortile d\'armi', testo: 'Paglia, palo, corda. Il maestro d\'armi incrocia le braccia e aspetta.',
      opzioni: [
        { text: 'Fare il fantoccio con calma, legando stretto (1 ora)', minuti: 60, vai: 'riuscito',
          reply: 'Il maestro d\'armi gli tira un fendente. Il fantoccio oscilla e torna su. «Questo sì.» Tre monete.' },
        { text: 'Farlo in fretta', minuti: 20, caso: [{ p: 0.5, vai: 'riuscito', reply: 'Regge. Per ora.' },
          { p: 0.5, vai: 'fallito', reply: 'Al primo colpo la testa di paglia vola in mezzo al cortile. Ridono tutti.' }] },
      ],
    },
  },
  ricompensa: { oro: 3, esperienza: 4 },
  fallimento: { testo: 'Il cortile d\'armi resta senza fantoccio.', esperienza: 1 },
});
