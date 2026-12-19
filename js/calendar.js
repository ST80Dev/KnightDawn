// Knight Dawn — calendario del mondo
// Gerarchia: Era → Luce → Diario → Passo (calendario B, deciso dall'utente il 4/12/2026)
//
// 1 Passo    = ~3 ore in-fiction (unità di tempo; nelle Scene 3D la distanza si
//              converte in frazioni di Passo, vedi VIAGGIO in config.js)
// 1 giorno   = 8 Passi, uno per ora canonica (Prima, Terza, … Lodi)
// 1 Diario   = 200 Passi  (25 giorni, "un mese")
// 1 Luce     = 2 Diari = 400 Passi  (50 giorni) = un anno di vita (età del cavaliere e dei signori)
// 1 Era      = 5 Luci = 2.000 Passi
// La Luce ha quattro parti di ~12,5 giorni (100 Passi), i «tempi» del Ghiaccio, del Fiore, del Sole e della Foglia, con un
// nome e nessun effetto: niente clima, grafica o eventi
// di stagione (il mondo resta in Primavera: `stagione` vale sempre 0, la leggono solo grafica e carri).
// Calendario di prima (fino al 4/12/2026): Luce = 12 Diari = 2.400 Passi; i salvataggi si convertono al caricamento
// (fromJSON: il tempo assoluto resta, la data si ricalcola; `riformato` per la riga del cronista).
//
// Velocità di scorrimento regolabile dal giocatore: 4–30 sec/passo.

const CALENDAR = {
  VERSIONE:            2,     // 1: Luce di 12 Diari; 2: calendario B
  PASSI_PER_DIARIO:    200,
  DIARI_PER_LUCE:      2,
  PARTI_PER_LUCE:      4,
  LUCI_PER_ERA:        5,
  // Le quattro parti della Luce, dall'inizio (scelti dall'utente il 4/12/2026): solo nomi, nessun effetto sul clima.
  NOMI_PARTI: ['Ghiaccio', 'Fiore', 'Sole', 'Foglia'],
  ARTICOLI_PARTI: ['del', 'del', 'del', 'della'],      // «Tempo del Ghiaccio», «Tempo della Foglia»

  PASSI_PER_PARTE:     100,   // 400 / 4
  PASSI_PER_LUCE:      400,   // 200 × 2
  PASSI_PER_ERA:       2000,  // 400 × 5
  PASSI_PER_GIORNO:    8,
  SECONDI_PER_PASSO:   10800,  // 3 ore
  INDICE_NOTTE:        5,      // da Compieta (indice 5) a Lodi (7) è notte

  // Un Passo per ogni ora canonica; il giorno di gioco comincia a Prima (~6:00).
  ORE_CANONICHE: ['Prima', 'Terza', 'Sesta', 'Nona', 'Vespri', 'Compieta', 'Mattutino', 'Lodi'],
  ORA_INIZIO_GIORNO: 6,

  // Stagioni climatiche: spente (calendario B). La grafica resta in Primavera.
  NOMI_STAGIONI: ['Primavera', 'Estate', 'Autunno', 'Inverno'],

  SPEED_MIN: 4,    // sec per passo (massima velocità)
  SPEED_MAX: 30,   // sec per passo (minima velocità)
  SPEED_DEFAULT: 10,
};

const Calendar = {
  passiTotali: 0,  // passi totali dalla creazione
  frazione: 0,     // parte del Passo corrente già trascorsa (0–1): la accumulano le Scene 3D
  era: 1,
  luce: 1,
  stagione: 0,   // sempre 0 (Primavera): stagioni climatiche spente, la legge solo la grafica
  parte: 0,      // 0-3: parte della Luce (CALENDAR.NOMI_PARTI), solo un nome
  diario: 1,     // 1-based dentro la Luce (1–2)
  passo: 1,      // 1-based dentro il diario corrente
  inizio: 0,     // passiTotali all'inizio del conto (fine della Veglia, all'ora di Prima): la data si ricava da qui
  riformato: false, // true se il salvataggio aveva il calendario di prima (main.js scrive una riga e lo rimette a false)

  inVeglia: true, // true fino all'evento di soglia
  giornoVeglia: 1, // ricavato dai Passi: 8 Passi = 1 giorno

  velocita: CALENDAR.SPEED_DEFAULT, // sec per passo corrente

  init() {
    this.passiTotali  = 0;
    this.frazione     = 0;
    this.era          = 1;
    this.luce         = 1;
    this.stagione     = 0;
    this.parte        = 0;
    this.diario       = 1;
    this.passo        = 1;
    this.inizio       = 0;
    this.riformato    = false;
    this.inVeglia     = true;
    this.giornoVeglia = 1;
    this.velocita     = CALENDAR.SPEED_DEFAULT;
  },

  // Avanza di una frazione di Passo (anche minuscola, ogni fotogramma): i Passi interi scattano
  // quando la frazione accumulata supera 1.
  avanzaFrazione(f) {
    if (!(f > 0)) return;
    this.frazione += f;
    while (this.frazione >= 1) {
      this.frazione -= 1;
      this._tick();
    }
  },

  // Tempo nelle Scene 3D: secondi reali compressi (TEMPO_SCENA), più in fretta di notte.
  // Ritorna la frazione di Passo trascorsa.
  avanzaTempoReale(secondi) {
    const r = this.eNotte() ? TEMPO_SCENA.RAPPORTO_NOTTE : TEMPO_SCENA.RAPPORTO_GIORNO;
    const f = secondi * r / CALENDAR.SECONDI_PER_PASSO;
    this.avanzaFrazione(f);
    return f;
  },

  // Azioni con una durata plausibile in minuti di gioco (parlare ~10, contrattare 60–120…).
  avanzaMinuti(minuti) {
    const passi = minuti * 60 / CALENDAR.SECONDI_PER_PASSO;
    this.avanzaFrazione(passi);
    this._riposoCavallo(passi);
  },

  // Salti di tempo (pasti, lavori, soste, notti, attese, Avanza): il cavallo, fermo, riposa per i Passi passati
  // (segnalazione dell'utente, 19/12/2026: dopo un pasto in taverna o ore di lavoro il vigore non era salito). Un solo
  // punto per tutti i salti: il cammino e il viaggio sulla Carta passano da avanzaFrazione, avanzaTempoReale e
  // avanzaMetri e non riposano (la Scena fa da sé, main.js); `cavalloInMoto` lo esclude quando il cavallo lavora
  // (il combattimento in sella, combat.js).
  cavalloInMoto: false,
  _riposoCavallo(passi) {
    if (this.cavalloInMoto || !(passi > 0) || typeof Knight === 'undefined' || !Knight.cavallo) return;
    Knight.riposaCavallo(passi, true);
  },

  // Salto atomico fino all'inizio dell'ora canonica indicata (0 = Prima: dormire).
  // Ritorna il tempo trascorso in Passi (con la frazione). Almeno un'ora: da Prima si arriva alla
  // Prima seguente.
  avanzaFinoA(indice) {
    const prima = this.frazione;
    this.frazione = 0;
    let n = 0;
    do { this._tick(); n++; } while (this.indiceNelGiorno() !== indice);
    this._riposoCavallo(n - prima);
    return n - prima;
  },

  // Salto atomico all'inizio della prossima ora canonica (Avanza): passa solo ciò che manca del Passo
  // corrente. Ritorna la frazione di Passo trascorsa.
  avanzaAllaProssimaOra() {
    const mancante = 1 - this.frazione;
    this.frazione = 0;
    this._tick();
    this._riposoCavallo(mancante);
    return mancante;
  },

  eNotte() {
    return this.indiceNelGiorno() >= CALENDAR.INDICE_NOTTE;
  },

  // Tempo per distanza (viaggio sulla Carta): metri orizzontali + sovrappiù per la salita.
  // L'andatura non conta: correndo si copre la stessa distanza prima, non si "spende" più tempo.
  avanzaMetri(metri, salita) {
    const equivalenti = metri + Math.max(0, salita || 0) * VIAGGIO.METRI_PER_METRO_SALITA;
    this.avanzaFrazione(equivalenti / VIAGGIO.METRI_PER_PASSO);
  },

  // Indice del Passo nel giorno (0 = Prima … 7 = Lodi).
  indiceNelGiorno() {
    const n = this.inVeglia ? this.passiTotali : this.passo - 1;
    return ((n % CALENDAR.PASSI_PER_GIORNO) + CALENDAR.PASSI_PER_GIORNO) % CALENDAR.PASSI_PER_GIORNO;
  },

  oraCanonica() {
    return CALENDAR.ORE_CANONICHE[this.indiceNelGiorno()];
  },

  // Ora approssimativa (0–24, con decimali) per il pannello F3 e, più avanti, la luce del giorno.
  oraDelGiorno() {
    const ore = 24 / CALENDAR.PASSI_PER_GIORNO;
    return (CALENDAR.ORA_INIZIO_GIORNO + (this.indiceNelGiorno() + this.frazione) * ore) % 24;
  },

  avanza(n) {
    n = n || 1;
    for (let i = 0; i < n; i++) this._tick();
    this._riposoCavallo(n);
  },

  _tick() {
    this.passiTotali++;

    if (this.inVeglia) {
      this.giornoVeglia = 1 + Math.floor(this.passiTotali / CALENDAR.PASSI_PER_GIORNO);
      return;
    }

    this._data();
  },

  /** Era, Luce, parte, Diario e Passo ricavati dai Passi dall'inizio del conto (un'unica regola per tick e caricamento). */
  _data() {
    const n = Math.max(0, this.passiTotali - this.inizio);
    this.era    = 1 + Math.floor(n / CALENDAR.PASSI_PER_ERA);
    this.luce   = 1 + Math.floor((n % CALENDAR.PASSI_PER_ERA) / CALENDAR.PASSI_PER_LUCE);
    this.parte  = Math.floor((n % CALENDAR.PASSI_PER_LUCE) / CALENDAR.PASSI_PER_PARTE);
    this.diario = 1 + Math.floor((n % CALENDAR.PASSI_PER_LUCE) / CALENDAR.PASSI_PER_DIARIO);
    this.passo  = 1 + (n % CALENDAR.PASSI_PER_DIARIO);
    this.stagione = 0;
  },

  fineVeglia() {
    this.inVeglia = false;
    // L'ora del giorno resta quella di prima (prima ripartiva da Prima, qualunque ora fosse): il conto comincia dalla
    // Prima di oggi, così il Passo nel Diario corrisponde all'ora canonica corrente.
    this.inizio   = this.passiTotali - (this.passiTotali % CALENDAR.PASSI_PER_GIORNO);
    this._data();
  },

  /** «Tempo del Ghiaccio», «Tempo della Foglia». */
  nomeParte() {
    const i = this.parte >= 0 && this.parte < 4 ? this.parte : 0;
    return 'Tempo ' + CALENDAR.ARTICOLI_PARTI[i] + ' ' + CALENDAR.NOMI_PARTI[i];
  },
  /** Giorno dentro il tempo (1–13: un tempo dura dodici giorni e mezzo). */
  giornoNelTempo() {
    const n = Math.max(0, this.passiTotali - this.inizio);
    return 1 + Math.floor((n % CALENDAR.PASSI_PER_PARTE) / CALENDAR.PASSI_PER_GIORNO);
  },

  nomeStagione() {
    return CALENDAR.NOMI_STAGIONI[this.stagione];
  },

  // "Prima Era", "Seconda Era", ...
  nomeEra() {
    const ord = ['Prima','Seconda','Terza','Quarta','Quinta',
                 'Sesta','Settima','Ottava','Nona','Decima'];
    return (ord[this.era - 1] || this.era + 'ª') + ' Era';
  },

  nomeLuce() {
    const ord = ['Prima','Seconda','Terza','Quarta','Quinta'];
    return (ord[this.luce - 1] || this.luce + 'ª') + ' Luce';
  },

  // Forma estesa: "giorno 4 del Tempo del Ghiaccio, Terza Luce dell'Era Seconda" (si legge dopo «al», «è il», «Oggi:»)
  formatEsteso() {
    if (this.inVeglia) return 'Veglia · giorno ' + this.giornoVeglia;
    const ord = ['Prima', 'Seconda', 'Terza', 'Quarta', 'Quinta', 'Sesta', 'Settima', 'Ottava', 'Nona', 'Decima'];
    return 'giorno ' + this.giornoNelTempo() + ' del ' + this.nomeParte() + ', ' + this.nomeLuce() +
           ' dell\'Era ' + (ord[this.era - 1] || this.era + 'ª');
  },

  // Forma compatta HUD: "I · I · 2.5" (era · luce · diario.passo)
  formatCompatto() {
    if (this.inVeglia) return 'Veglia · g' + this.giornoVeglia;
    return this._romano(this.era) + ' · ' + this._romano(this.luce) + ' · ' + this.diario + '.' + this.passo;
  },

  _romano(n) {
    const rom = ['','I','II','III','IV','V','VI','VII','VIII','IX','X'];
    return rom[n] || '' + n;
  },

  setVelocita(sec) {
    this.velocita = Math.max(CALENDAR.SPEED_MIN,
                   Math.min(CALENDAR.SPEED_MAX, sec));
  },

  /**
   * Era, Luce, tempo (1–4: Ghiaccio, Fiore, Sole, Foglia) e giorno nel tempo di un calendario salvato (toJSON), senza
   * toccare quello in corso: per il nome dei salvataggi scaricati. In Veglia: Era 1, Luce 1, tempo 1, giorno della Veglia.
   */
  codiceDi(data) {
    if (!data) return null;
    if (data.inVeglia !== false) return { era: 1, luce: 1, tempo: 1, giorno: data.giornoVeglia || 1 };
    const tot = data.passiTotali || 0;
    const inizio = data.versione === CALENDAR.VERSIONE && Number.isFinite(data.inizio) ? data.inizio
      : Math.max(0, tot - (((data.era || 1) - 1) * 12000 + ((data.luce || 1) - 1) * 2400 + ((data.diario || 1) - 1) * 200 + ((data.passo || 1) - 1)));
    const n = Math.max(0, tot - inizio);
    return { era: 1 + Math.floor(n / CALENDAR.PASSI_PER_ERA), luce: 1 + Math.floor((n % CALENDAR.PASSI_PER_ERA) / CALENDAR.PASSI_PER_LUCE),
      tempo: 1 + Math.floor((n % CALENDAR.PASSI_PER_LUCE) / CALENDAR.PASSI_PER_PARTE),
      giorno: 1 + Math.floor((n % CALENDAR.PASSI_PER_PARTE) / CALENDAR.PASSI_PER_GIORNO) };
  },

  // Serializzazione per save/load.
  toJSON() {
    return {
      versione:     CALENDAR.VERSIONE,
      passiTotali:  this.passiTotali,
      frazione:     this.frazione,
      inizio:       this.inizio,
      era:          this.era,
      luce:         this.luce,
      diario:       this.diario,
      passo:        this.passo,
      inVeglia:     this.inVeglia,
      giornoVeglia: this.giornoVeglia,
      velocita:     this.velocita,
    };
  },

  /**
   * Caricamento. La data si ricava sempre dai Passi (`inizio`); i salvataggi del calendario di prima (Luce di 12 Diari,
   * senza `versione`) ricavano `inizio` dalla loro data e alzano `riformato`: il tempo vissuto non cambia, cambia solo
   * come si conta.
   */
  fromJSON(data) {
    if (!data) return;
    this.passiTotali  = data.passiTotali  || 0;
    this.frazione     = data.frazione     || 0;
    this.inVeglia     = data.inVeglia !== undefined ? data.inVeglia : true;
    this.giornoVeglia = data.giornoVeglia || 1;
    this.velocita     = data.velocita     || CALENDAR.SPEED_DEFAULT;
    this.riformato    = false;
    if (data.versione === CALENDAR.VERSIONE && Number.isFinite(data.inizio)) this.inizio = data.inizio;
    else if (!this.inVeglia) {
      // Calendario 1: Era di 12.000 Passi, Luce di 2.400, Diario di 200 (stagioni ferme, Diari 1–12 nella Luce).
      const n = ((data.era || 1) - 1) * 12000 + ((data.luce || 1) - 1) * 2400 + ((data.diario || 1) - 1) * 200 + ((data.passo || 1) - 1);
      this.inizio = Math.max(0, this.passiTotali - n);
      this.riformato = true;
    } else this.inizio = 0;
    if (this.inVeglia) {
      this.era = 1; this.luce = 1; this.parte = 0; this.diario = 1; this.passo = 1; this.stagione = 0;
    } else this._data();
  },
};
