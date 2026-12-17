// Knight Dawn — save/load
// Tutto in localStorage del browser (prima su Supabase: abbandonato con M5).
// Ogni slot è una chiave 'knightdawn.slot.N' con { slot, player_name, label, updated_at, data }.
//
// Convenzione slot:
//   0       → autosave della modalità Libera (ogni AUTOSAVE_INTERVAL e quando si lascia la pagina);
//             i salvataggi di prima del menu d'avvio (G1) stanno qui e diventano partite Libere
//   6       → autosave della modalità Storia (G1, docs/EARLY_GAME.md §7)
//   7, 8    → autosave di Libera e Storia sul mondo reale delle Marche (modalità reale, docs/ESPLORAZIONE_3D.md)
//   9, 10   → autosave di Libera e Storia sulle Dolomiti (seconda regione reale, 17/12/2026); AUTOSAVE_REALE
//   1..5    → slot manuali del giocatore
//
// Il "save blob" è un oggetto JSON con tutto lo stato di gioco. La posizione nella Scena 3D la
// fornisce il motore 3D tramite Save.statoScena (funzione): questo file non dipende da Three.js.

const AUTOSAVE_SLOT = 0;
const AUTOSAVE_STORIA = 6;
// Modalità reale: due slot per regione (js/mondo/reale.js, REGIONI). Una regione nuova prende i suoi: le partite di una
// regione non sostituiscono mai quelle di un'altra.
const AUTOSAVE_REALE = { nordmarche: { libera: 7, storia: 8 }, dolomiti: { libera: 9, storia: 10 } };
const MANUAL_SLOTS = [1, 2, 3, 4, 5];
const ALL_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const AUTOSAVE_INTERVAL = 60_000; // 1 minuto
const SAVE_PREFIX = 'knightdawn.slot.';
const SAVE_VERSION = 2;
// Copia di riserva in fase di prova (EARLY_GAME.md §6): alla morte in Storia si conserva l'ultimo salvataggio, che si
// può riprendere UNA volta come «ripresa di prova». Gioco definitivo: false (nessuna copia, la morte chiude e basta).
const RISERVA_DI_PROVA = true;
const RISERVA_PREFIX = 'knightdawn.riserva.';           // 2: localStorage + Scena 3D (la 1 era il 2D su Supabase)

const Save = {
  _autoTimer: null,
  AUTOSAVE_SLOT, AUTOSAVE_STORIA, MANUAL_SLOTS, ALL_SLOTS,

  // Modalità della partita in corso ('storia' | 'libera'), scritta nel blob. La imposta il motore 3D.
  modalita: 'libera',
  // Mondo della partita: 'generato' o il nome di una regione della modalità reale ('nordmarche'). Ogni mondo ha le sue
  // partite (slot a parte), così una partita sul mondo reale non sostituisce quella sul mondo generato.
  mondo: 'generato',
  // Identità della partita (una per storia, scritta nel blob): serve a riconoscere i cavalieri morti (cimitero).
  partita: null,
  // La partita è già stata ripresa una volta dalla copia di riserva: alla prossima morte nessuna copia.
  ripresaDiProva: false,
  RISERVA_DI_PROVA,

  /** Slot dell'autosave di una modalità, nel mondo dato (di default quello della partita in corso). */
  slotAutosave(modalita, mondo = this.mondo) {
    if (mondo && mondo !== 'generato') {
      let S = AUTOSAVE_REALE[mondo];
      if (!S) { console.warn(`Salvataggi: nessuno slot per la regione «${mondo}», uso quelli di nordmarche`); S = AUTOSAVE_REALE.nordmarche; }
      return S[modalita === 'storia' ? 'storia' : 'libera'];
    }
    return modalita === 'storia' ? AUTOSAVE_STORIA : AUTOSAVE_SLOT;
  },

  /** Riassunto della partita salvata di una modalità (per il menu d'avvio), o null. Non tocca lo stato. */
  infoPartita(modalita, mondo = 'generato') {
    const row = this._leggi(this.slotAutosave(modalita, mondo));
    if (!row || !row.data || row.data.version !== SAVE_VERSION) return null;
    if ((row.data.modalita || 'libera') !== modalita) return null;
    if ((row.data.mondo || 'generato') !== mondo) return null;
    const sc = row.data.scena || {};
    return { label: row.label, updated_at: row.updated_at, seme: sc.seme, terreno: sc.terreno, mondo,
      nome: row.data.knight?.nome || row.player_name || null };
  },

  /**
   * Nome (senza estensione) del file scaricato di una partita: il cavaliere e il tempo trascorso nel calendario,
   * `<Nome>_E<era>_L<luce>_S<tempo 1–4>_G<giorno>`, es. «Arondel_E2_L3_S1_G04»; null se la partita non c'è.
   */
  nomeFile(modalita, mondo = 'generato') {
    const row = this._leggi(this.slotAutosave(modalita, mondo));
    if (!row || !row.data) return null;
    const nome = String(row.data.knight?.nome || row.player_name || '').normalize('NFC')
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, '-').replace(/^\.+/, '').slice(0, 40) || 'Cavaliere';
    const c = (typeof Calendar !== 'undefined' && Calendar.codiceDi(row.data.calendar)) || { era: 1, luce: 1, tempo: 1, giorno: 1 };
    return `${nome}_E${c.era}_L${c.luce}_S${c.tempo}_G${String(c.giorno).padStart(2, '0')}`;
  },

  // Impostata dal motore 3D: () => ({ terreno, x, z, direzione }). null = nessuna scena attiva.
  statoScena: null,
  // Dopo un caricamento: la scena salvata (o null), letta dal motore 3D per riposizionare il cavaliere.
  scenaSalvata: null,
  // G4: il mondo che si muove. Impostata dal motore 3D: () => { seme, passo0, stato } | null; dopo un caricamento, quella letta.
  statoCronaca: null,
  cronacaSalvata: null,
  // Partite sicure (docs/ESPLORAZIONE_3D.md, «Partite sicure»): firma del mondo in cui la partita è nata (versione del
  // generatore, seme, posizione dei luoghi; firmaMondo in js/mondo/generatore.js). statoMondo la dà il motore 3D per la
  // Carta in uso; firmaSalvata è quella letta dal salvataggio e si riscrive com'era anche se il gioco nel frattempo ha
  // cambiato generatore (in `ultima` la versione con cui si gioca ora): servirà a riagganciare i luoghi.
  statoMondo: null,
  firmaSalvata: null,

  // ─── Costruzione blob ────────────────────────────────────────────────

  buildBlob() {
    return {
      version: SAVE_VERSION,
      timestamp: Date.now(),
      modalita: this.modalita,
      mondo: this.mondo,
      partita: this.partita,
      ripresaDiProva: this.ripresaDiProva || undefined,
      knight: this._snapshotKnight(),
      calendar: Calendar.toJSON(),
      events: (typeof Events !== 'undefined' && Events.toJSON) ? Events.toJSON() : null,
      news: (typeof News !== 'undefined' && News.toJSON) ? News.toJSON() : null,
      incarichi: (typeof Incarichi !== 'undefined') ? Incarichi.toJSON() : null,
      conoscenza: (typeof Conoscenza !== 'undefined') ? Conoscenza.toJSON() : null,
      guida: (typeof Guida !== 'undefined') ? Guida.toJSON() : null,        // usanze del regno: note già spiegate
      voci: (typeof Voci !== 'undefined') ? Voci.toJSON() : null,           // varietà: dove si è arrivati nelle liste di frasi
      scena: (typeof this.statoScena === 'function') ? this.statoScena() : null,
      cronaca: (typeof this.statoCronaca === 'function') ? this.statoCronaca() : null,
      generatore: this._firmaDaScrivere(),
    };
  },

  /** La firma del mondo da scrivere: quella di nascita se c'è (e il seme è lo stesso), altrimenti quella della Carta in uso. */
  _firmaDaScrivere() {
    const ora = (typeof this.statoMondo === 'function') ? this.statoMondo() : null;
    const nata = this.firmaSalvata;
    if (!nata || (ora && ora.seme !== nata.seme)) return ora;
    if (!ora || ora.versione === nata.versione) return nata;
    return { ...nata, ultima: ora.versione };
  },

  _snapshotKnight() {
    return {
      nome: Knight.nome,
      titolo: Knight.titolo,
      rango: Knight.rango,
      forza: { ...Knight.forza },
      volonta: { ...Knight.volonta },
      salute: { ...Knight.salute },
      onore: Knight.onore,
      equip: { ...Knight.equip },
      reputazione: Knight.reputazione.map(r => ({ ...r })),
      oro: Knight.oro,
      cavallo: Knight.cavallo ? { ...Knight.cavallo } : null,
      inSella: Knight.inSella,
      cronaca: Knight.cronaca.slice(-60),
      zaino: [...Knight.zaino],
      torcia: Knight.torcia ? { ...Knight.torcia } : null,
      ultimoPasto: Knight.ultimoPasto,
      giornoControllato: Knight.giornoControllato,
      addestramento: Knight.addestramento,
      primaSangue: Knight.primaSangue,
      lavori: Knight.lavori,
      contado: Knight.contado,
      digiunoGiorni: Knight.digiunoGiorni,
      via: Knight.via,
      signore: Knight.signore,
      stemma: Knight.stemma,
      insegne: Knight.insegne,
      servizio: Knight.servizio,
      sciolti: Knight.sciolti.map(x => ({ ...x })),
      affiliazioni: [...Knight.affiliazioni],
      seguito: (typeof Seguito !== 'undefined') ? Seguito.toJSON() : null,   // G5: apprendista, compagni, covi, stalle
      archi: (typeof Archi !== 'undefined') ? Archi.toJSON() : null,         // G6: arco, gesta, titolo, ritiro
      libro: (typeof Libro !== 'undefined') ? Libro.toJSON() : null,         // G6: il Libro delle Cronache
    };
  },

  // ─── Ripristino blob ─────────────────────────────────────────────────

  applyBlob(blob) {
    if (!blob || blob.version !== SAVE_VERSION) return false;

    // I salvataggi di prima non hanno l'identità: ne ricevono una adesso (i file scaricati prima non si riconoscono).
    this.partita = blob.partita || this.nuovaIdentita();
    this.ripresaDiProva = !!blob.ripresaDiProva;
    const k = blob.knight;
    Knight.nome     = k.nome;
    Knight.titolo   = k.titolo;
    Knight.normalizzaRango(k.rango || 'garzone');   // anche i ranghi della scala di prima (ventura, campione)
    Knight.forza    = k.forza;
    Knight.volonta  = k.volonta;
    Knight.salute   = k.salute;
    Knight.onore    = k.onore;
    Knight.equip    = k.equip;
    Knight.reputazione = Array.isArray(k.reputazione) ? k.reputazione : [];
    Knight.oro         = k.oro;
    Knight.cavallo     = k.cavallo || null;
    Knight.inSella     = !!k.inSella;
    Knight.zaino       = Array.isArray(k.zaino) ? k.zaino : [];
    Knight.torcia      = k.torcia && Number.isFinite(k.torcia.finoA) ? k.torcia : null;
    Knight.cronaca     = Array.isArray(k.cronaca) ? k.cronaca : [];
    // Salvataggi di prima del passo 3: si considera mangiato fino a oggi (niente fame retroattiva).
    const oggi = Math.floor(((blob.calendar && blob.calendar.passiTotali) || 0) / 8);
    Knight.ultimoPasto = Number.isFinite(k.ultimoPasto) ? k.ultimoPasto : oggi;
    Knight.giornoControllato = Number.isFinite(k.giornoControllato) ? k.giornoControllato : oggi;
    Knight.addestramento = k.addestramento || 0;
    Knight.primaSangue   = !!k.primaSangue;
    Knight.lavori        = k.lavori && typeof k.lavori === 'object' ? { ...k.lavori } : {};
    Knight.contado       = Array.isArray(k.contado) ? [...k.contado] : [];
    Knight.digiunoGiorni = k.digiunoGiorni | 0;
    Knight.via           = k.via === 'giurata' || k.via === 'ventura' ? k.via : null;
    Knight.signore       = k.signore ?? null;
    Knight.stemma        = k.stemma && typeof k.stemma === 'object' && k.stemma.figura ? { ...k.stemma } : null;
    Knight.insegne       = k.insegne !== false;
    Knight.servizio      = k.servizio && typeof k.servizio === 'object' ? { ...k.servizio } : null;
    Knight.sciolti       = Array.isArray(k.sciolti) ? k.sciolti.map(x => ({ ...x })) : [];
    Knight.affiliazioni  = Array.isArray(k.affiliazioni) ? k.affiliazioni.filter(x => typeof x === 'string') : [];
    if (typeof Seguito !== 'undefined') Seguito.fromJSON(k.seguito);   // i salvataggi di prima: seguito vuoto
    if (typeof Archi !== 'undefined') Archi.fromJSON(k.archi, oggi);   // i salvataggi di prima: Sandbox, gesta vuote
    if (typeof Libro !== 'undefined') Libro.fromJSON(k.libro);       // i salvataggi di prima: «Prima di queste pagine»

    Calendar.fromJSON(blob.calendar);
    if (typeof Events !== 'undefined' && Events.fromJSON) Events.fromJSON(blob.events);
    if (typeof News   !== 'undefined' && News.fromJSON)   News.fromJSON(blob.news);
    if (typeof Incarichi !== 'undefined') Incarichi.fromJSON(blob.incarichi);
    if (typeof Conoscenza !== 'undefined') Conoscenza.fromJSON(blob.conoscenza);
    if (typeof Guida !== 'undefined') Guida.fromJSON(blob.guida, blob.modalita === 'storia');
    if (typeof Voci !== 'undefined') Voci.fromJSON(blob.voci);         // i salvataggi di prima: da capo al primo uso

    this.modalita = blob.modalita || 'libera';
    this.mondo = blob.mondo || 'generato';
    this.scenaSalvata = blob.scena || null;
    this.cronacaSalvata = blob.cronaca || null;
    this.firmaSalvata = blob.generatore && typeof blob.generatore.versione === 'string' ? blob.generatore : null;
    return true;
  },

  // ─── localStorage ────────────────────────────────────────────────────
  // Le funzioni restano async come ai tempi di Supabase: chi le chiama può continuare a usare await.
  // In finestre private o con i dati del sito bloccati localStorage può lanciare: si segnala e basta.

  _key(slot) { return SAVE_PREFIX + slot; },

  _leggi(slot) {
    try {
      const raw = localStorage.getItem(this._key(slot));
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error('Lettura salvataggio fallita (slot ' + slot + '):', e);
      return null;
    }
  },

  async save(slot) {
    if (slot == null) return false;
    const row = {
      slot,
      player_name: Knight.nome,
      label: (typeof Archi !== 'undefined' && Archi.ritirato ? 'ritirato · ' : '') + Calendar.formatCompatto(),   // G6: Storia chiusa col ritiro
      updated_at: new Date().toISOString(),
      data: this.buildBlob(),
    };
    try {
      localStorage.setItem(this._key(slot), JSON.stringify(row));
      return true;
    } catch (e) {
      console.error('Save fallito (slot ' + slot + '):', e);
      return false;
    }
  },

  async load(slot) {
    if (slot == null) return false;
    const row = this._leggi(slot);
    return row ? this.applyBlob(row.data) : false;
  },

  // ─── File JSON (G1: il giocatore scarica e ricarica le partite dal menu d'avvio) ─────────────────
  // Il file è la riga dello slot così com'è ({ slot, player_name, label, updated_at, data }).

  /** Testo JSON della partita salvata di una modalità, per scaricarla; null se non c'è. */
  esporta(modalita, mondo = 'generato') {
    const row = this._leggi(this.slotAutosave(modalita, mondo));
    return row ? JSON.stringify(row, null, 1) : null;
  },

  /**
   * Legge il testo di un file di salvataggio. Ritorna { modalita, mondo, row }; lancia un Error con un messaggio per il
   * giocatore se il file non è un salvataggio di questa versione del gioco.
   */
  leggiFile(testo) {
    let row;
    try { row = JSON.parse(testo); } catch (e) { throw new Error('Il file non è un JSON valido.'); }
    const d = row && row.data;
    if (!d || !d.knight || !d.calendar) throw new Error('Il file non è un salvataggio di Knight Dawn.');
    if (d.version !== SAVE_VERSION) throw new Error(`Salvataggio di un'altra versione (${d.version}, serve ${SAVE_VERSION}).`);
    if (d.modalita === 'storia' && this.morta(d.partita)) {
      throw new Error(`${d.knight.nome || 'Questo cavaliere'} è morto: la sua storia è chiusa e non si riprende.`);
    }
    return { modalita: d.modalita === 'storia' ? 'storia' : 'libera', mondo: d.mondo || 'generato', row };
  },

  /** Scrive una partita letta da file nello slot della sua modalità (sostituisce quella salvata). */
  importa(modalita, row, mondo = 'generato') {
    const slot = this.slotAutosave(modalita, mondo);
    try {
      localStorage.setItem(this._key(slot), JSON.stringify({ ...row, slot }));
      return true;
    } catch (e) {
      console.error('Importazione fallita:', e);
      return false;
    }
  },

  // ─── Fine partita (EARLY_GAME.md §6): una storia finita con la morte non si riprende ─────────────

  /** Le identità delle partite salvate in questo browser (slot e copie di riserva): i loro mondi restano in «mondi». */
  partiteSalvate() {
    const out = new Set();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !(k.startsWith(SAVE_PREFIX) || k.startsWith(RISERVA_PREFIX))) continue;
        const p = JSON.parse(localStorage.getItem(k))?.data?.partita;
        if (typeof p === 'string') out.add(p);
      }
    } catch (e) {
      return null;                                        // non si sa: nessun mondo va tolto
    }
    return [...out];
  },

  /** Identità nuova per una partita (all'inizio di una storia). */
  nuovaIdentita() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },

  /** Le identità delle partite Storia finite con la morte (in questo browser). */
  _cimitero() {
    try { const v = JSON.parse(localStorage.getItem('knightdawn.cimitero') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  },
  morta(id) { return !!id && this._cimitero().includes(id); },

  /** Chiude la partita Storia in corso: cancella il salvataggio e ne segna l'identità, così i file scaricati non la riaprono. */
  chiudiPartita(mondo = this.mondo) {
    this.stopAutosave();
    const ultima = this._leggi(this.slotAutosave('storia', mondo));
    try {
      if (RISERVA_DI_PROVA && ultima && !this.ripresaDiProva) localStorage.setItem(RISERVA_PREFIX + mondo, JSON.stringify(ultima));
      else localStorage.removeItem(RISERVA_PREFIX + mondo);
    } catch (e) { console.error('Copia di riserva:', e); }
    this.cancella('storia', mondo);
    if (!this.partita) return;
    try {
      const c = this._cimitero().filter((x) => x !== this.partita);
      c.push(this.partita);
      localStorage.setItem('knightdawn.cimitero', JSON.stringify(c.slice(-200)));
    } catch (e) { console.error('Cimitero:', e); }
  },

  /** La copia di riserva della Storia morta in un mondo ({ nome, label, updated_at }), o null. */
  infoRiserva(mondo = 'generato') {
    if (!RISERVA_DI_PROVA) return null;
    try {
      const row = JSON.parse(localStorage.getItem(RISERVA_PREFIX + mondo) || 'null');
      if (!row || !row.data || row.data.version !== SAVE_VERSION) return null;
      return { nome: row.data.knight?.nome ?? '', label: row.label, updated_at: row.updated_at };
    } catch (e) { return null; }
  },

  /**
   * Riprende la copia di riserva (una volta): torna nello slot della Storia, segnata come ripresa di prova (alla
   * prossima morte nessuna copia), con almeno 30 di Salute; la copia sparisce e la partita esce dal cimitero.
   */
  riprendiRiserva(mondo = 'generato') {
    if (!this.infoRiserva(mondo)) return false;
    try {
      const row = JSON.parse(localStorage.getItem(RISERVA_PREFIX + mondo));
      const d = row.data;
      d.ripresaDiProva = true;
      if (d.knight?.salute) d.knight.salute.cur = Math.max(d.knight.salute.cur || 0, Math.min(30, d.knight.salute.max || 30));
      const slot = this.slotAutosave('storia', mondo);
      localStorage.setItem(this._key(slot), JSON.stringify({ ...row, slot }));
      localStorage.removeItem(RISERVA_PREFIX + mondo);
      if (d.partita) localStorage.setItem('knightdawn.cimitero', JSON.stringify(this._cimitero().filter((x) => x !== d.partita)));
      return true;
    } catch (e) {
      console.error('Ripresa di prova:', e);
      return false;
    }
  },

  /** Cancella la partita salvata di una modalità (G1 passo 4: la morte dopo l'investitura chiude la Storia). */
  cancella(modalita, mondo = this.mondo) { return this.delete(this.slotAutosave(modalita, mondo)); },

  async delete(slot) {
    if (slot == null) return false;
    try {
      localStorage.removeItem(this._key(slot));
      return true;
    } catch (e) {
      console.error('Cancellazione fallita (slot ' + slot + '):', e);
      return false;
    }
  },

  // Metadata di tutti gli slot: { 0: {...} | null, 1: {...} | null, ... }
  async listSlots() {
    const out = {};
    for (const s of ALL_SLOTS) {
      const row = this._leggi(s);
      out[s] = row ? { slot: s, player_name: row.player_name, label: row.label, updated_at: row.updated_at } : null;
    }
    return out;
  },

  async hasSave(slot) {
    if (slot == null) return null;
    const row = this._leggi(slot);
    return row ? { slot, player_name: row.player_name, label: row.label, updated_at: row.updated_at } : null;
  },

  // ─── Autosave periodico (slot della modalità in corso) ───────────────

  startAutosave() {
    this.stopAutosave();
    this._autoTimer = setInterval(() => {
      this.save(this.slotAutosave(this.modalita)).catch(e => console.error('Autosave:', e));
    }, AUTOSAVE_INTERVAL);
  },

  stopAutosave() {
    if (this._autoTimer) {
      clearInterval(this._autoTimer);
      this._autoTimer = null;
    }
  },
};
