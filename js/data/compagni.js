// Knight Dawn — dati del seguito (G5, docs/COMPANIONS.md): nomi, archetipi, testi brevi delle regole.
// Solo dati, niente logica: le regole e i numeri stanno in js/seguito.js (SEGUITO). I testi degli eventi che danno o tolgono
// apprendista e compagni (catalogo) sono descritti in docs/MISSIONI.md.

const COMPAGNI_DATI = {
  // Nomi per il seguito (scelti col seme: stesso mondo, stesso luogo, stesso Diario → stesso nome).
  nomi: [
    'Aldo', 'Bruno', 'Corrado', 'Dario', 'Ettore', 'Fulco', 'Guido', 'Ilario', 'Lando', 'Marco', 'Nello', 'Oddone',
    'Piero', 'Rinaldo', 'Sandro', 'Tebaldo', 'Ugo', 'Vanni', 'Zeno', 'Arnolfo', 'Bertoldo', 'Cecco', 'Dino', 'Folco',
    'Gherardo', 'Lapo', 'Manfredi', 'Neri', 'Ottone', 'Pagano', 'Ruggero', 'Simone', 'Taddeo', 'Ubaldo', 'Vieri',
    'Alda', 'Bice', 'Costanza', 'Ermellina', 'Gemma', 'Lisa', 'Mona', 'Nuccia', 'Orsola', 'Pia', 'Tessa', 'Vanna',
  ],
  // Soprannomi per archetipo (aggiunti al nome: «Corrado detto il Falco»).
  soprannomi: {
    lama: ['il Rosso', 'Mezzaspada', 'il Muto', 'Spaccaferro', 'il Lungo', 'Testadura', 'il Mancino'],
    ombra: ['il Gatto', 'Passolieve', 'la Volpe', 'il Falco', 'Senzanome', 'Mezzanotte', 'il Biondo'],
    conoscitore: ['il Dotto', 'Erbadolce', 'il Cerusico', 'Bianca Barba', 'il Chierico', 'Lettera', 'il Mite'],
  },
  apprendisti: ['Pippo', 'Nino', 'Berto', 'Tonio', 'Meo', 'Ghino', 'Lillo', 'Tano', 'Nuto', 'Bindo', 'Cola', 'Vanna', 'Mea'],

  archetipi: {
    lama: { nome: 'Lama', descr: 'Uomo d\'arme: spinge nello scontro e prende su di sé una parte dei colpi.' },
    ombra: { nome: 'Ombra', descr: 'Esploratore: apre le vie di fuga, legge le imboscate, trova strade e voci.' },
    conoscitore: { nome: 'Conoscitore', descr: 'Cerusico e uomo di lettere: medica le ferite, parla con le corti.' },
  },
  gradi: ['novizio', 'provato', 'veterano'],
  stadiApprendista: ['ragazzo', 'garzone d\'armi', 'scudiero'],

  // Fedeltà detta a parole (il numero non si mostra).
  fedeltaParole(f) {
    return f >= 75 ? 'fedele' : f >= 50 ? 'contento' : f >= 30 ? 'scontento' : f > 0 ? 'sul punto di andarsene' : 'perduto';
  },

  // Righe per il diario e il riquadro avvisi (regole, non eventi da scoprire).
  testi: {
    paga: (n, oro) => `Paga del seguito: ${oro} oro${n > 1 ? ` a ${n} compagni` : ''}.`,
    pagaMancata: (nome) => `Non c'è oro per la paga di ${nome}: resta in arretrato.`,
    ritardoBreve: (nome) => `${nome} aspetta la paga e combatte di malavoglia.`,
    ritardoLungo: (nome) => `${nome} chiede di parlarti della paga.`,
    abbandono: (nome) => `${nome} se n'è andato in silenzio, senza la paga che gli spettava.`,
    tradimento: (nome) => `${nome} se n'è andato di notte, portandosi via quello che riteneva suo.`,
    grado: (nome, grado, paga) => `${nome} è ormai ${grado}: da ora chiede ${paga} oro a Diario.`,
    morte: (nome) => `${nome} è caduto in combattimento.`,
    intercetta: (nome) => `${nome} si getta davanti al colpo che ti avrebbe ucciso.`,
    debitoOnore: (nome) => `Il debito con ${nome} non è mai stato saldato: la voce corre (Onore −1).`,
    apprendistoStadio: (nome, stadio) => `${nome} è cresciuto: ora è ${stadio}.`,
    apprendistaUscita: {
      compagnia: (nome) => `${nome} ti saluta: ha raccolto uomini suoi e fonda una compagnia.`,
      reclamato: (nome) => `${nome} è stato preso al servizio di una casata.`,
      strada: (nome) => `${nome} se ne va per la sua strada.`,
      benedizione: (nome) => `${nome} ti chiede la benedizione e parte.`,
      notte: (nome) => `${nome} se n'è andato di notte.`,
    },
    custodeAttende: (luogo) => `Il custode del covo di ${luogo} aspetta la paga.`,
    cavalloDeperisce: (luogo) => `Al covo di ${luogo} il cavallo deperisce: nessuno paga la biada.`,
    custodeVia: (luogo) => `Il custode del covo di ${luogo} se n'è andato.`,
    lasciatiVia: (nome, luogo) => `${nome}, lasciato al covo di ${luogo}, se n'è andato.`,
    oggettoPerso: (nome, luogo) => `Dal deposito di ${luogo} è sparito: ${nome}.`,
    cavalloPreso: (nome, luogo) => `Dal covo di ${luogo} qualcuno si è preso il ${nome}.`,
    covoPerso: (luogo) => `Il covo di ${luogo} è stato rioccupato: è perduto.`,
    locandaVende: (nome, borgo) => `L'oste di ${borgo} ha venduto il ${nome} per il debito della stalla.`,
  },
};
