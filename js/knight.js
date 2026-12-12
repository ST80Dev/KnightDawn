// Knight Dawn — stato del cavaliere
// Dati puri, niente UI. Acceduto da game.js per display, da travel.js (futuro)
// per costi di viaggio.
//
// Attributi:
//   Forza   (0-100) — energia di viaggio; si consuma con la distanza (Scene 3D:
//                     consumaForzaMetri; Carta: consumaForza per bioma)
//   Volontà (0-100) — forza mentale; cala con eventi oscuri e paura
//   Salute  (0-100) — integrità corporea; cala in combattimento (0 = morte)
//   Onore   (-5/+5) — statura morale; apre e chiude porte con fazioni e NPC

// Costo Forza per tile percorso, indicizzato per bioma (World.BIOME).
// Terreni normali: frazioni di 1. Terreni ostili: interi o più.
// null = impassabile (acqua aperta).
const TRAVEL_COST = [
  null,   // 0  ACQUA       — impassabile
  0.25,   // 1  PIANURA
  0.375,  // 2  FORESTA
  0.5,    // 3  COLLINA
  2.0,    // 4  MONTAGNA
  1.0,    // 5  PALUDE
  1.0,    // 6  SABBIA
  1.5,    // 7  NEVE
  2.5,    // 8  GHIACCIO
  0.5,    // 9  FIUME
  1.0,    // 10 ROCCIA
  0.25,   // 11 PIANURA_N
  0.25,   // 12 PIANURA_S
];

// Scala dei ranghi del cavaliere (progressione sociale, non livelli RPG).
// Vedi docs/EARLY_GAME.md §2. Il rango sblocca accesso e opportunità; i bonus
// passivi restano modesti. La partita inizia da 'garzone' (Età della Veglia).
// Sette ranghi, nomi decisi con l'utente il 2/12/2026 (i ruoli delle vie, docs/FACTIONS.md §3, sono un'altra cosa).
const RANGHI = [
  { id: 'garzone',  nome: 'Garzone' },
  { id: 'scudiero', nome: 'Scudiero' },
  { id: 'errante',  nome: 'Cavaliere Errante' },
  { id: 'esperto',  nome: 'Cavaliere Esperto' },
  { id: 'maestro',  nome: 'Cavaliere Maestro' },
  { id: 'veterano', nome: 'Cavaliere Veterano' },
  { id: 'leggenda', nome: 'Cavaliere Leggenda' },
];
// Ranghi dei salvataggi di prima (scala a cinque): «Cavaliere di Ventura» era il gradino dopo l'Errante, «Campione» l'ultimo.
const RANGHI_VECCHI = { ventura: 'esperto', campione: 'veterano' };

// Recupero Forza e Salute per tipo di sosta.
const RECOVERY = {
  accampamento: { forza: 30 },
  villaggio:    { forza: 50, salute: 10 },
  locanda:      { forza: 100, salute: 25 },  // forza = piena
  chirurgo:     { salute: 60 },
};

// Il pasto del giorno: la regola del sonno detta in chiaro (decisione dell'utente, 12/12/2026; main.js e zaino).
const TESTO_PASTO = 'Il pasto del giorno è fatto: stanotte il sonno ti ristorerà.';

const Knight = {
  nome:   '',
  titolo: '',
  rango:  'garzone',   // id in RANGHI; sale per imprese/reputazione (vedi EARLY_GAME.md)

  forza:   { cur: 100, max: 100 },
  volonta: { cur: 100, max: 100 },
  salute:  { cur: 100, max: 100 },
  onore:   0,

  equip: {
    arma:     null,
    armatura: null,
    scudo:    null,
    cintura:  null,   // acciarino (non occupa posti nello zaino)
    speciale: null,
    viaggio:  null,
  },

  reputazione: [],
  oro: 0,
  cavallo: null,   // null = a piedi; altrimenti { id, nome, vigore, vigoreMax }
  inSella: false,  // in sella (milestone Cavallo, passo 3): finché non si monta, avere un cavallo non dà lo sconto
  zaino: [],       // nomi degli oggetti nello zaino (Items, slot 'provviste'), al più postiZaino()
  torcia: null,    // torcia in mano: { nome, finoA (Passi assoluti: la Prima che la consuma), accesa }
  ultimoPasto: -1, // giorno di gioco (Calendar) dell'ultimo pasto
  giornoControllato: 0, // ultimo giorno di cui si è controllato il pasto (G1 passo 3)
  addestramento: 0, // sessioni col maestro d'armi (Veglia → promozione a scudiero)
  primaSangue: false, // true dopo la prima vera battaglia (gate investitura)
  lavori: {},     // lavori a giornata fatti oggi: 'luogo|lavoro' → giorno di gioco (uno al giorno per luogo)
  via: null,      // 'giurata' | 'ventura' dall'investitura (docs/FACTIONS.md §3), null nella Veglia
  signore: null,  // id della casata a cui si è giurato fedeltà, o null
  stemma: null,   // stemma proprio del cavaliere di ventura { campo, pezza, figura } (G3 passo 2), o null
  insegne: true,  // porta i colori (del signore o propri); false: vestito senza insegne (G3 passo 3)
  servizio: null, // via giurata: { dal, prova (giorno in cui finisce), paga (ultimo giorno pagato) } (G3 passo 3)
  sciolti: [],    // giuramenti sciolti: [{ id, giorno, tradimento }] (fama di incostante, casate tradite)
  affiliazioni: [], // città libere e ordini a cui è affiliato: [id] (G3 passo 4)
  contado: [],    // id dei luoghi fuori dal borgo di partenza dove si è lavorato (requisito dell'investitura)
  // Seguito e covi: stato in js/seguito.js (globale Seguito, G5), salvato con il cavaliere.
  cronaca: [],    // diario: le ultime azioni, dalla più vecchia { quando, testo } (al più 60)

  // Azzera e re-inizializza per una nuova partita.
  // Stato iniziale = garzone di stalla durante l'Età della Veglia (GDD §3,
  // docs/EARLY_GAME.md): nessun equipaggiamento, nessun cavallo, pochi spiccioli.
  // L'investitura (fine Veglia) promuove a 'errante' e consegna il primo kit.
  init(nome) {
    this.nome   = nome || 'Aldric';
    this.titolo = 'Garzone';
    this.rango  = 'garzone';

    this.forza   = { cur: 100, max: 100 };
    this.volonta = { cur: 100, max: 100 };
    this.salute  = { cur: 100, max: 100 };
    this.onore   = 0;

    this.equip = {
      arma:     null,
      armatura: null,
      scudo:    null,
      cintura:  null,
      speciale: null,
      viaggio:  null,
    };

    // Reputazione per casata (js/mondo/fazioni.js): le voci si creano alla prima occasione (cambiaRep).
    this.reputazione = [];

    this.oro          = 3;
    this.cavallo      = null;   // il garzone parte a piedi: compra un ronzino al mercato
    this.inSella      = false;
    this.zaino        = ['Pane e formaggio'];   // un pasto per il primo giorno
    this.torcia       = null;
    this.ultimoPasto  = -1;
    this.giornoControllato = 0;
    this.addestramento = 0;
    this.primaSangue   = false;
    this.lavori       = {};
    this.digiunoGiorni = 0;
    this.via          = null;   // dall'investitura: 'giurata' | 'ventura' (docs/FACTIONS.md §3; effetti con G3)
    this.signore      = null;   // id della casata giurata (via giurata), o null
    this.stemma       = null;   // stemma proprio di ventura, scelto all'investitura (js/mondo/fazioni.js stemmiDiVentura)
    this.insegne      = true;
    this.servizio     = null;
    this.sciolti      = [];
    this.affiliazioni = [];
    this.contado      = [];
    if (typeof Seguito !== 'undefined') Seguito.reset();
    if (typeof Archi !== 'undefined') Archi.reset();   // G6: arco Sandbox (il menu lo cambia), gesta e titolo vuoti
    this.cronaca      = [];
  },

  /** Una riga nella cronaca del diario (`quando`: già scritto, es. «G2 · Nona»). Tiene solo le più recenti. */
  annota(testo, quando) {
    if (!testo) return;
    this.cronaca.push({ quando: quando || '', testo });
    if (this.cronaca.length > 60) this.cronaca.splice(0, this.cronaca.length - 60);
  },

  /** Il lavoro `lavoro` è già stato fatto oggi (`giorno`) nel luogo `luogo` (id)? */
  lavoroFatto(luogo, lavoro, giorno) {
    return this.lavori[luogo + '|' + lavoro] === giorno;
  },

  /**
   * Segna un lavoro a giornata fatto oggi; `fuori` (fuori dal borgo di partenza) lo conta per il contado. Tiene solo i
   * lavori di oggi. Ritorna true se il luogo è nuovo per il contado.
   */
  segnaLavoro(luogo, lavoro, giorno, fuori) {
    for (const k of Object.keys(this.lavori)) if (this.lavori[k] !== giorno) delete this.lavori[k];
    this.lavori[luogo + '|' + lavoro] = giorno;
    if (!fuori || this.contado.includes(luogo)) return false;
    this.contado.push(luogo);
    return true;
  },

  // Promozione di rango: imposta rango/titolo e applica un bonus modesto a un
  // cap (EARLY_GAME.md §2). Ritorna true se la promozione è avvenuta.
  /** Rango letto da un salvataggio (anche di prima della scala a sette): id valido, e titolo coerente. */
  normalizzaRango(rango) {
    const id = RANGHI_VECCHI[rango] ?? rango;
    const r = RANGHI.find(x => x.id === id) ?? RANGHI[0];
    this.rango = r.id;
    this.titolo = r.nome;
  },

  promuovi(rango) {
    const r = RANGHI.find(x => x.id === rango);
    if (!r) return false;
    this.rango  = rango;
    this.titolo = r.nome;
    if (rango === 'scudiero') this.forza.max   += 5;
    if (rango === 'errante')  this.volonta.max += 5;
    return true;
  },

  // ─── Cavallo (montatura) — vedi js/data/items.js e docs/EARLY_GAME.md ──────
  // A cavallo (con vigore) il viaggio costa meno Forza al cavaliere; il cavallo
  // però consuma Vigore tile per tile e, a Vigore 0, è stremato: bisogna
  // abbeverarlo a un fiume o riposare (accampa). Il sistema riguarda SOLO il
  // cavaliere: la compagnia viaggia con lui in astratto (GDD §2 Seguito).
  isMounted()    { return !!(this.cavallo && this.inSella && this.cavallo.vigore > 0); },
  isHorseTired() { return !!(this.cavallo && this.cavallo.vigore <= 0); },

  // ─── Mercato e zaino (G1 passo 3) — prezzi e regole in js/data/items.js ─────
  // Ritornano { ok, testo } con una riga per la cronaca. Niente DOM.

  /** Compra un oggetto: si indossa (permutando quello che c'era, al prezzo di rivendita) o va nello zaino. */
  /** Posti dello zaino: quelli a piedi, più le bisacce quando il cavallo è con te. */
  postiZaino() {
    return Items.ZAINO_POSTI + (this.cavallo ? Items.BISACCE_POSTI : 0) + (typeof Seguito !== 'undefined' ? Seguito.postiExtra() : 0);
  },
  zainoPieno() { return this.zaino.length >= this.postiZaino(); },
  /** Ha di che accendere un fuoco (acciarino alla cintura). */
  haAcciarino() { return !!(this.equip.cintura && Items.catalog[this.equip.cintura]?.fuoco); },

  // G4: prezzi secondo la stima della fazione del luogo (REPUTAZIONE.prezzi, js/mondo/fazioni.js): lo imposta chi apre
  // la bottega (non si salva). Chi ti stima ti vende per meno e ti paga di più; chi diffida il contrario.
  fattorePrezzi: 1,
  // Mercato vivo: fattori del luogo per categoria (carestia, guerra, fiera: js/data/mercato.js), impostati con la bottega.
  fattoriSlot: {},
  prezzo(base, slot) { return Math.max(1, Math.round(base * this.fattorePrezzi * ((slot && this.fattoriSlot[slot]) ?? 1))); },
  ricavo(base, slot) { return Math.max(0, Math.round(base * (2 - this.fattorePrezzi) * Math.max(1, (slot && this.fattoriSlot[slot]) ?? 1))); },

  compra(nome) {
    const it = Items.catalog[nome];
    if (!it) return { ok: false, testo: 'Questo non è in vendita.' };
    const prezzo = this.prezzo(it.prezzo, it.slot);
    if (it.slot === 'provviste') {
      if (this.zainoPieno()) return { ok: false, testo: this.cavallo ? 'Zaino e bisacce sono pieni.' : 'Lo zaino è pieno.' };
      if (this.oro < prezzo) return { ok: false, testo: `Servono ${prezzo} oro.` };
      this.oro -= prezzo;
      this.zaino.push(nome);
      return { ok: true, testo: `Metti nello zaino: ${nome} (−${prezzo} oro).` };
    }
    const vecchio = this.equip[it.slot];
    const permuta = vecchio ? Items.rivendita(vecchio) : 0;
    if (this.oro + permuta < prezzo) return { ok: false, testo: `Servono ${prezzo} oro.` };
    this.oro += permuta - prezzo;
    this.equip[it.slot] = nome;
    return { ok: true, testo: vecchio
      ? `Prendi ${nome} e lasci ${vecchio} in permuta (−${prezzo - permuta} oro).`
      : `Prendi ${nome} (−${prezzo} oro).` };
  },

  /** Vende ciò che si indossa in uno slot, o l'oggetto `i` dello zaino (slot = 'zaino'). */
  vendi(slot, i) {
    const nome = slot === 'zaino' ? this.zaino[i] : this.equip[slot];
    if (!nome || !Items.catalog[nome]) return { ok: false, testo: 'Nessuno lo compra.' };
    const v = this.ricavo(Items.rivendita(nome), Items.slotOf(nome));
    if (slot === 'zaino') this.zaino.splice(i, 1); else this.equip[slot] = null;
    this.oro += v;
    return { ok: true, testo: `Vendi ${nome} (+${v} oro).` };
  },

  /** Compra un cavallo (permuta del precedente). */
  compraCavallo(id) {
    const m = Items.MOUNTS[id];
    if (!m) return { ok: false, testo: 'Non c\'è un cavallo così.' };
    const permuta = this.cavallo ? Items.mountResale(this.cavallo.id) : 0, prezzo = this.prezzo(m.prezzo, 'cavalli');
    if (this.oro + permuta < prezzo) return { ok: false, testo: `Servono ${prezzo} oro.` };
    const vecchio = this.cavallo;
    this.oro += permuta - prezzo;
    this.cavallo = Items.makeMount(id);
    return { ok: true, testo: vecchio ? `Prendi un ${m.nome} e lasci il ${vecchio.nome} in permuta.` : `Prendi un ${m.nome} (−${prezzo} oro).` };
  },

  /** Vende il cavallo. */
  vendiCavallo() {
    if (!this.cavallo) return { ok: false, testo: 'Non hai un cavallo.' };
    const troppe = this.zaino.length - Items.ZAINO_POSTI - (typeof Seguito !== 'undefined' ? Seguito.postiExtra() : 0);
    if (troppe > 0) return { ok: false, testo: `Le bisacce non sono vuote: nello zaino non ci stanno ${troppe === 1 ? 'una cosa' : troppe + ' cose'}. Usa o vendi prima qualcosa.` };
    const v = this.ricavo(Items.mountResale(this.cavallo.id), 'cavalli'), nome = this.cavallo.nome;
    this.cavallo = null; this.inSella = false;
    this.oro += v;
    return { ok: true, testo: `Vendi il ${nome} (+${v} oro).` };
  },

  /** Usa l'oggetto `i` dello zaino (mangiare un pasto, bendarsi). `giorno`: giorno di gioco di oggi. */
  usa(i, giorno) {
    const nome = this.zaino[i], it = nome && Items.catalog[nome];
    if (!it) return { ok: false, testo: 'Non c\'è niente lì.' };
    if (!it.pasto && !it.salute && !it.forza) return { ok: false, testo: `${nome} non si usa così.` };
    if (it.salute && !it.pasto && this.salute.cur >= this.salute.max) return { ok: false, testo: 'Non sei ferito.' };
    this.zaino.splice(i, 1);
    if (it.pasto) { this.ultimoPasto = Math.max(this.ultimoPasto, giorno); this.digiunoGiorni = 0; }
    if (it.forza) this.forza.cur = Math.min(this.forza.max, this.forza.cur + it.forza);
    if (it.salute) this.salute.cur = Math.min(this.salute.max, this.salute.cur + it.salute);
    // Il pasto spiega la regola del sonno (decisione dell'utente, 12/12/2026).
    return { ok: true, testo: it.pasto ? `Mangi: ${nome}${it.forza ? ` (Forza +${it.forza})` : ''}. ${TESTO_PASTO}` : `Usi: ${nome}.` };
  },

  // ─── Torcia (viaggio di notte, docs/GDD.md §2 «Pasti e zaino») ──────────────
  // Una torcia accesa illumina fino a Prima, poi è consumata; spegnerla prima non la salva (si può riaccendere la
  // stessa fino a Prima). Tempi in Passi assoluti (Calendar.passiTotali + frazione), passati da main.js.

  /** Vero se in mano c'è una torcia accesa che non si è ancora consumata. */
  torciaAccesa(adesso) { return !!(this.torcia && this.torcia.accesa && adesso < this.torcia.finoA); },

  /**
   * L: accende o spegne. `adesso`: Passi assoluti; `finoA`: Passi assoluti della prossima Prima; `notte`: da Vespri a
   * Lodi (di giorno una torcia nuova non si accende: si consumerebbe senza servire).
   */
  luceTorcia(adesso, finoA, notte) {
    this.controllaTorcia(adesso);
    if (this.torcia) {
      this.torcia.accesa = !this.torcia.accesa;
      return { ok: true, testo: this.torcia.accesa ? `Riaccendi ${this.torcia.nome === 'Torcia' ? 'la torcia' : 'il tizzone'}.`
        : `Spegni ${this.torcia.nome === 'Torcia' ? 'la torcia' : 'il tizzone'}: si consuma comunque a Prima.` };
    }
    if (!notte) return { ok: false, testo: 'È giorno: la torcia non serve.' };
    const i = this.zaino.findIndex((n) => Items.catalog[n] && Items.catalog[n].luce);
    if (i < 0) return { ok: false, testo: 'Non hai torce nello zaino.' };
    const nome = this.zaino.splice(i, 1)[0];
    this.torcia = { nome, finoA, accesa: true };
    return { ok: true, testo: 'Accendi una torcia: farà luce fino a Prima.' };
  },

  /** Dal fuoco del campo: un tizzone acceso che vale una torcia fino a Prima (stessa regola). */
  prendiTizzone(adesso, finoA) {
    this.controllaTorcia(adesso);
    if (this.torcia) return { ok: false, testo: 'Hai già una luce in mano.' };
    this.torcia = { nome: 'Tizzone', finoA, accesa: true };
    return { ok: true, testo: 'Prendi un tizzone dal fuoco: farà luce fino a Prima.' };
  },

  // ─── Notte all'aperto (fuoco del campo, docs/GDD.md §2) ─────────────────────
  // Dormire accanto al fuoco ristora più dell'addiaccio; senza fuoco, nei biomi freddi, il gelo toglie Salute.
  // [Decisi con l'utente il 28/11: −5 al freddo senza fuoco; il resto DA BILANCIARE.]
  NOTTE_APERTO: { fuocoForza: 10, fuocoSalute: 5, gelo: 5 },

  /** Dopo il sonno fino a Prima: { fuoco, freddo } → righe da raccontare. */
  notteAllAperto({ fuoco = false, freddo = false } = {}) {
    const N = this.NOTTE_APERTO, testi = [];
    if (fuoco) {
      this.forza.cur = Math.min(this.forza.max, this.forza.cur + N.fuocoForza);
      this.salute.cur = Math.min(this.salute.max, this.salute.cur + N.fuocoSalute);
      testi.push('Il fuoco ti ha tenuto caldo: dormi meglio che all\'addiaccio.');
    } else if (freddo) {
      this.salute.cur = Math.max(1, this.salute.cur - N.gelo);
      testi.push(`Il gelo della notte ti è entrato nelle ossa (Salute −${N.gelo}).`);
    }
    return testi;
  },

  /** A Prima la torcia è consumata. Ritorna la riga da dire, o null. */
  controllaTorcia(adesso) {
    if (!this.torcia || adesso < this.torcia.finoA) return null;
    const nome = this.torcia.nome;
    this.torcia = null;
    return nome === 'Torcia' ? 'La torcia si è consumata.' : 'Il tizzone si è spento.';
  },

  // ─── Fame (deciso con l'utente il 30/11/2026, docs/GDD.md §2 «Pasti e zaino») ───────────────────────────────
  // Giorni di fila senza pasto: 1–2 digiuno (Salute −3, il sonno non ridà Forza); 3 affamato (−6, Forza massima −20 %);
  // dal 4 stremato (−15, poi 5 in più ogni giorno; Forza massima dimezzata, niente lavori pesanti, in combattimento si
  // parte svantaggiati). A Salute 0 per fame: nella Veglia si sviene, dopo l'investitura si muore (main.js). Un pasto
  // azzera il conteggio e toglie il limite alla Forza; la Salute persa va recuperata.
  digiunoGiorni: 0,

  /** Salute persa nel giorno n-esimo di fila senza pasto. */
  fameDanno(n) { return n <= 2 ? 3 : n === 3 ? 6 : 15 + 5 * (n - 4); },
  /** 'digiuno' | 'affamato' | 'stremato' | null. */
  statoFame() { const n = this.digiunoGiorni; return n >= 4 ? 'stremato' : n === 3 ? 'affamato' : n >= 1 ? 'digiuno' : null; },
  /** Forza massima utilizzabile con la fame di oggi. */
  limiteForza() {
    const f = { affamato: 0.8, stremato: 0.5 }[this.statoFame()] ?? 1;
    return Math.round(this.forza.max * f);
  },
  /** Riporta la Forza sotto il limite della fame. */
  rispettaFame() { this.forza.cur = Math.min(this.forza.cur, this.limiteForza()); },

  /**
   * Pasti (docs/GDD.md §2 «Pasti e zaino»): per ogni giorno finito prima di `giorno` senza pasto, il cavaliere mangia
   * da sé un pasto dello zaino; se non ne ha, salta il pasto e la fame cresce (vedi sopra). Ritorna { testi, digiuno }
   * (digiuno: almeno un pasto saltato: chi dorme non recupera Forza).
   */
  controllaPasti(giorno) {
    const testi = [];
    let digiuno = false;
    while (this.giornoControllato < giorno) {
      const d = this.giornoControllato;
      if (this.ultimoPasto < d) {
        const i = this.zaino.findIndex((n) => Items.catalog[n] && Items.catalog[n].pasto);
        if (i >= 0) { const nome = this.zaino[i]; this.usa(i, d); testi.push(`Mangi dallo zaino: ${nome}.`); }
        else {
          this.digiunoGiorni++;
          const danno = this.fameDanno(this.digiunoGiorni);
          this.salute.cur = Math.max(0, this.salute.cur - danno);
          digiuno = true;
          const stato = this.statoFame();
          testi.push(stato === 'stremato' ? `Altro giorno senza mangiare: sei stremato dalla fame (Salute −${danno}, Forza dimezzata).`
            : stato === 'affamato' ? `Tre giorni senza un pasto: sei affamato (Salute −${danno}, meno Forza).`
            : `Hai saltato il pasto: la fame si fa sentire (Salute −${danno}).`);
        }
      } else this.digiunoGiorni = 0;
      this.giornoControllato++;
    }
    this.rispettaFame();
    return { testi, digiuno };
  },

  // Nome leggibile del rango corrente (per UI/log).
  rangoNome() {
    const r = RANGHI.find(x => x.id === this.rango);
    return r ? r.nome : this.titolo;
  },

  // Consuma Forza per il bioma del tile percorso.
  // Ritorna false se il tile è impassabile, true altrimenti.
  consumaForza(biome) {
    const base = TRAVEL_COST[biome];
    if (base == null) return false;

    // A cavallo (con vigore) il cavaliere fatica meno: sconto sulla Forza.
    const mounted = this.isMounted();
    const cost = base * (mounted ? 0.7 : 1.0);
    this.forza.cur = Math.max(0, +(this.forza.cur - cost).toFixed(3));

    if (this.cavallo) {
      if (mounted) {
        // Vigore: terreni duri (montagna/palude/neve/ghiaccio) stancano il doppio.
        const dura = (biome === 4 || biome === 5 || biome === 7 || biome === 8);
        this.cavallo.vigore = Math.max(0, this.cavallo.vigore - (dura ? 2 : 1));
      }
      // Abbeverata: attraversare un fiume ridà fiato al cavallo.
      if (biome === 9) {
        this.cavallo.vigore = Math.min(this.cavallo.vigoreMax, this.cavallo.vigore + 8);
      }
    }
    return true;
  },

  // Consumo di Forza per distanza nelle Scene 3D (docs/ESPLORAZIONE_3D.md, M5).
  // metri: distanza orizzontale; salita: dislivello positivo in metri; andatura: chiave di
  // VIAGGIO.FORZA_ANDATURA ('camminata' | 'corsetta' | 'scatto'). Niente arrotondamenti: arriva
  // un pezzetto per fotogramma.
  consumaForzaMetri(metri, salita, andatura) {
    const molt = VIAGGIO.FORZA_ANDATURA[andatura] ?? 1;
    // La salita pesa almeno ×1 anche al passo (camminata ×0 in piano): le montagne restano faticose.
    const equivalenti = metri * molt + Math.max(0, salita || 0) * VIAGGIO.METRI_PER_METRO_SALITA * Math.max(1, molt);
    const cavallo = this.isMounted() ? 0.7 : 1;
    const costo = equivalenti * cavallo * this.forza.max / VIAGGIO.METRI_PER_FORZA_PIENA;
    this.forza.cur = Math.max(0, this.forza.cur - costo);
  },

  // Vigore del cavallo nelle Scene 3D (milestone Cavallo): ogni andatura in sella lo consuma (VIAGGIO.METRI_PER_VIGORE);
  // a vigore 0 solo il passo e niente sconto di Forza (isMounted). andatura: 'passo' | 'trotto' | 'galoppo'.
  consumaVigoreMetri(metri, andatura) {
    const m = VIAGGIO.METRI_PER_VIGORE[andatura];
    if (!this.cavallo || !m || !(metri > 0)) return;
    this.cavallo.vigore = Math.max(0, this.cavallo.vigore - metri / m);
  },
  /** Metri che il cavallo fa ancora all'andatura data, col vigore che ha. */
  metriCavallo(andatura) {
    return this.cavallo ? this.cavallo.vigore * (VIAGGIO.METRI_PER_VIGORE[andatura] ?? 0) : 0;
  },
  // Recupero del vigore per il tempo di gioco (frazione di Passo): solo da fermo.
  riposaCavallo(passi, fermo) {
    if (!this.cavallo || !(passi > 0) || !fermo) return;
    this.cavallo.vigore = Math.min(this.cavallo.vigoreMax, this.cavallo.vigore + VIAGGIO.VIGORE_RIPOSO_PER_PASSO * passi);
  },

  // Recupero da fermi nelle Scene 3D, proporzionale al tempo di gioco trascorso (frazione di Passo):
  // stesso ritmo che si aspetti davvero, si usi Avanza o si riposi (docs/ESPLORAZIONE_3D.md, M5).
  riposaPassi(passi) {
    if (!(passi > 0)) return;
    this.forza.cur = Math.min(this.limiteForza(), this.forza.cur + VIAGGIO.FORZA_RIPOSO_PER_PASSO * passi);
  },

  // Applica recupero da sosta.  tipo: chiave di RECOVERY.
  recupera(tipo) {
    const r = RECOVERY[tipo];
    if (!r) return;
    if (r.forza)  this.forza.cur  = Math.min(this.forza.max,  this.forza.cur  + r.forza);
    if (r.salute) this.salute.cur = Math.min(this.salute.max, this.salute.cur + r.salute);
  },

  // Applica danno.  tipo: 'salute' | 'volonta' | 'forza'
  danneggia(danno, tipo) {
    tipo = tipo || 'salute';
    this[tipo].cur = Math.max(0, this[tipo].cur - danno);
  },

  // Reputazione presso una casata (−5…+5): la voce si crea alla prima occasione (casate generate, js/mondo/fazioni.js).
  repDi(id) { const r = this.reputazione.find(x => x.id === id); return r ? r.val : 0; },
  // G4: ogni cambio ricorda il giorno e il valore da cui la stima torna piano verso 0 (stimaNelTempo, in main.js).
  // `giornoRep`: lo imposta il motore (giorno di gioco); senza, il ritorno parte al primo controllo.
  giornoRep: null,
  cambiaRep(id, delta, nome) {
    let r = this.reputazione.find(x => x.id === id);
    if (!r) { r = { id, nome: nome || id, val: 0 }; this.reputazione.push(r); }
    r.val = Math.max(-5, Math.min(5, r.val + delta));
    r.base = r.val;
    r.giorno = typeof this.giornoRep === 'function' ? this.giornoRep() : null;
    return r.val;
  },

  // Modifica Onore (clampa a -5/+5).
  modificaOnore(delta) {
    this.onore = Math.max(-5, Math.min(5, this.onore + delta));
  },

  isDead()      { return this.salute.cur  <= 0; },
  isExhausted() { return this.forza.cur   <= 0; },
  isBroken()    { return this.volonta.cur <= 0; },
};
