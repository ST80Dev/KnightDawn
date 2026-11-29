// Knight Dawn — Catalogo degli incarichi (motore in js/incarichi.js, progetto in docs/MISSIONI.md: contiene
// anticipazioni). Ogni incarico è verificato in Node da tools/verifica_incarichi.js: tutte le strade finiscono, ognuno
// si può completare e fallire, le ricompense restano nei limiti (Incarichi.LIMITI).

const _giorno = () => (typeof Calendar === 'undefined' || Calendar.indiceNelGiorno() <= 3);
const _GIORNO = '(di giorno, fino a Nona)';
const NON_ORA = { text: 'Non ora' };

// ─── Veglia: il fagotto per il villaggio ─────────────────────────────────────
Incarichi.registra({
  id: 'veglia.fagotto', fase: 'veglia', titolo: 'Il fagotto della vedova',
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'taverna' }, chi: "L'oste",
    testo: 'L\'oste ti chiama da parte e ti mette in mano un fagotto legato con lo spago. «Va alla vedova del villaggio qui vicino, entro due giorni. Lei paga alla consegna. E non fermarti a chiacchierare per strada.»',
    accetta: 'Prendere il fagotto', rifiuta: 'Non ora',
    voce: { chi: 'Voce di taverna', testo: 'L\'oste cerca qualcuno con le gambe buone per una consegna fuori porta.' },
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
          reply: 'La vedova lo stringe al petto senza aprirlo, e ti mette in mano tre monete.' },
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
        { text: 'Tenere il borsellino e sparire', effects: [{ type: 'oro', delta: 4 }, { type: 'onore', delta: -1 }], vai: 'fallito',
          reply: 'Ti allontani in fretta. Alle tue spalle, nessuno chiama.' },
      ],
    },
  },
  ricompensa: { oro: 3, esperienza: 4 },
  fallimento: { testo: 'Il fagotto non arriverà alla vedova.', esperienza: 1 },
});

// ─── Veglia: la notte all'ovile ──────────────────────────────────────────────
Incarichi.registra({
  id: 'veglia.ovile', fase: 'veglia', titolo: 'Una notte all\'ovile',
  requisiti: ctx => ctx.knight.rango !== 'garzone' && _giorno(),
  offerta: {
    dove: { porta: 'stalla' }, chi: 'Lo stalliere',
    testo: 'Lo stalliere si gratta la barba. «Mio cugino tiene le pecore all\'ovile qui sopra. Qualcosa gliele porta via di notte. Uno scudiero che vegli fino all\'alba lo pagherebbe volentieri. Stanotte, o al più domani.»',
    accetta: 'Accettare', rifiuta: 'Non ora',
    voce: { chi: 'Voce di cortile', testo: 'All\'ovile perdono pecore di notte; cercano qualcuno che sappia tenere una lama.' },
  },
  scadenza: 36 * 60,
  inizio: 'guardia',
  tappe: {
    guardia: {
      dove: { sito: ['ovile'], entro: 5000 }, ore: 'notte', proposito: 'Vegliare sul gregge dell\'ovile, di notte.',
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
        { text: 'Accettare la paga', minuti: 180, vai: 'riuscito', reply: 'Tre monete calde di mano.' },
        { text: 'Rifiutare la paga: è povera gente', minuti: 180, vai: 'riuscito', ricompensa: { onore: 1, esperienza: 5 },
          reply: 'Il pastore ti guarda come si guarda un cavaliere.' },
      ],
    },
    perso: {
      dove: { qui: true }, proposito: 'Vegliare sul gregge dell\'ovile.',
      titolo: 'Un agnello in meno',
      testo: 'All\'alba il pastore conta il gregge. Ne manca uno. Ti guarda, aspetta.',
      opzioni: [
        { text: 'Dire com\'è andata', minuti: 180, vai: 'riuscito', ricompensa: { oro: 1, esperienza: 3 },
          reply: '«Almeno sei rimasto.» Una moneta sola.' },
        { text: 'Giurare che non è mancato nulla e chiedere la paga intera', minuti: 180, vai: 'riuscito',
          ricompensa: { oro: 3, onore: -1, esperienza: 3 }, reply: 'Il pastore paga in silenzio. Non ti guarda più.' },
      ],
    },
  },
  ricompensa: { oro: 3, esperienza: 5 },
  fallimento: { testo: 'Il gregge resta senza guardia.', esperienza: 1 },
});

// ─── Dopo l'investitura: il debito del mugnaio ───────────────────────────────
Incarichi.registra({
  id: 'errante.debito', fase: 'errante', titolo: 'Il debito del mugnaio',
  requisiti: () => _giorno(),
  offerta: {
    dove: { porta: 'mercato' }, chi: 'Il mercante',
    testo: 'Il mercante ti squadra il mantello nuovo. «Un cavaliere. Bene. Un mugnaio qui attorno mi deve dodici monete da un anno. Riportamele entro tre giorni e cinque sono tue.»',
    accetta: 'Accettare', rifiuta: 'Non ora',
    voce: { chi: 'Voce di mercato', testo: 'Al mercato c\'è chi cerca un uomo d\'arme per riscuotere un credito.' },
  },
  scadenza: 3 * 24 * 60,
  inizio: 'mugnaio',
  tappe: {
    mugnaio: {
      dove: { sito: ['mulino', 'villaggio'], entro: 9000 }, ore: 'giorno', proposito: 'Riscuotere il debito del mugnaio.',
      titolo: 'Il mugnaio',
      testo: 'Il mugnaio è infarinato fino ai gomiti. Dietro di lui, su un pagliericcio, un bambino tossisce. «Dodici monete? Le ho spese in medicine. Ditegli che pagherò al raccolto.»',
      opzioni: [
        { text: 'Pretendere il debito, adesso', minuti: 20,
          caso: [{ p: 0.7, vai: 'pagato' }, { p: 0.3, vai: 'figli' }] },
        { text: 'Concedergli tempo fino al raccolto', minuti: 10, vai: 'ritorno', reply: 'Il mugnaio ti benedice sottovoce.' },
        NON_ORA,
      ],
    },
    figli: {
      dove: { qui: true }, proposito: 'Riscuotere il debito del mugnaio.',
      titolo: 'I figli del mugnaio',
      testo: 'Dalla porta del mulino escono due giovani con i forconi in mano. «Nostro padre non vi deve niente.»',
      opzioni: [
        { text: 'Affrontarli', combat: { enemy: 'banditi.predone', vittoria: 'pagato', fuga: 'ritorno', stallo: 'ritorno', altrimenti: 'fallito' } },
        { text: 'Lasciar perdere e andartene', vai: 'ritorno' },
      ],
    },
    pagato: {
      dove: { qui: true }, proposito: 'Riscuotere il debito del mugnaio.',
      titolo: 'Le monete',
      testo: 'Il mugnaio scava sotto una pietra del focolare e ti mette in mano un sacchetto: dodici monete, contate due volte. Non ti guarda.',
      opzioni: [
        { text: 'Prendere le monete', vai: 'consegna' },
        { text: 'Lasciargliele, dopotutto', vai: 'ritorno', reply: 'Rimetti il sacchetto sul focolare ed esci.' },
      ],
    },
    consegna: {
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
          caso: [{ p: 0.4, vai: 'riuscito', ricompensa: { onore: 1, esperienza: 6 }, reply: '«Al raccolto, allora. Ma ci tornerete voi.»' },
                 { p: 0.6, vai: 'fallito', reply: '«La pietà non paga i sacchi.» Ti volta le spalle.' }] },
        NON_ORA,
      ],
    },
  },
  ricompensa: { oro: 5, esperienza: 8 },
  fallimento: { testo: 'Il mercante non ti affiderà altro.', esperienza: 2 },
});
