// Knight Dawn — Archi narrativi e titoli emergenti (G6, docs/ARCHI.md). Logica pura, script classico, globale `Archi`.
// Niente grafica né DOM: il motore 3D chiama `controlla(ctx)` una volta al secondo e mostra ciò che ritorna.
//
// - Registro delle gesta: scontri (da Combat._chiudi), luoghi visitati, Onore più basso, Diari con il seguito pieno.
//   Incarichi, giuramenti e servizio si leggono dove stanno già (Incarichi.chiusi, Knight.sciolti, Knight.servizio).
// - Titolo: al più uno attivo, dal catalogo di js/data/titoli.js; si ricalcola a ogni Diario e dopo i fatti grossi
//   (scontro vinto con un mitico, promozione, giuramento sciolto). Cambia solo se il nuovo vale il 25 % in più e il
//   vecchio è durato almeno 2 Diari.
// - Arco: Sandbox (predefinito), Campagna, Profezia. Capitoli dal catalogo di js/data/archi.js (sessione Missioni),
//   avviati con Incarichi.avvia(id, ctx, origine) quando le condizioni `apre` si aprono; esito letto da Incarichi.chiusi.
// - Ritiro volontario (confermato dall'utente, 4/12/2026): in Sandbox o ad arco finito la Storia si chiude con un
//   epilogo e resta in sola lettura (`puoRitirarsi` / `ritira` / `ritirato`).
// - Età (approvata il 4/12/2026, docs/ARCHI.md §3): 14 anni al primo giorno della Veglia, 1 Luce = 1 anno (come i signori
//   della cronaca del mondo); stagioni della vita (giovinezza < 25, maturità 25–40, esperienza > 40) che pesano gli
//   incarichi offerti; dai 55 la fine naturale (epilogo come il ritiro). Nessun calo di abilità.
// - Fama: giudizio finale a parole e con un numero da 0 a 100, confrontabile fra partite (albo nel menu).
//
// ctx di controlla(): { oggi, knight?, luogoQui?: { id, nome } | null, seguito?: n compagni con te,
//   nomeLuogo?(id) → nome, nomeCasata?(id) → nome, stima?(casata: 'signore'|'partenza') → n | null,
//   risolviLuogo?(spec) → { id, x, z, tipo } | null, luogoVicino?() → idem, ctxIncarichi?(origine) → ctx degli incarichi }.

const Archi = {
  // Valori [DA BILANCIARE].
  REGOLE: {
    meglio: 1.25,          // un titolo nuovo vince se vale almeno il 25 % in più
    permanenza: 50,        // giorni minimi di un titolo (2 Diari)
    minScontri: 5,         // gesta minime per avere un titolo (o minIncarichi incarichi riusciti)
    minIncarichi: 3,
    giorniDiario: 25,
    seguitoPieno: 2,       // compagni con te a fine Diario perché il Diario conti come «seguito pieno»
    maxVisitati: 400,
    maxStoria: 12,
  },

  arco: 'sandbox',
  capitolo: 0,             // indice del capitolo/atto in corso (o il numero dei compiuti)
  stato: 'attesa',         // 'attesa' | 'aperto' | 'compiuto' | 'fallito'
  dal: 0,                  // giorno da cui è in questo stato
  inizio: 0,               // giorno di inizio dell'arco
  scadeIl: null,           // giorno assoluto della scadenza della Profezia (fissato all'inizio: non cambia coi dati)
  apertura: null,          // minuti (Incarichi.minutiOra) dell'avvio del capitolo aperto
  gesta: null,
  titolo: null,            // { id, testo, dal, punteggio }
  storiaTitoli: [],        // [{ testo, dal, al }]
  ritirato: null,          // { giorno, causa: 'scelta'|'vecchiaia' } dopo il ritiro
  semeVita: 1,             // seme della fine naturale (scelto alla nuova partita, nel salvataggio)
  dove: null,              // dal motore 3D: () => nome del luogo delle gesta (borgo o sito vicino, o la regione), o null
  _diario: -1, _rango: null, _sciolti: -1, _ricalcola: false, _anni: null, _stagione: null, _diarioVita: null,

  vuote() {
    return { esiti: {}, tipi: {}, categorie: {}, parlamenti: 0, luoghi: {}, onoreMin: 0, investitura: null,
      visitati: [], diariPieni: 0 };
  },
  /** Nuova partita (o salvataggio senza archi): `arco` scelto al menu. */
  reset(arco = 'sandbox', oggi = 0) {
    this.arco = this.ARCO(arco) ? arco : 'sandbox';
    this.capitolo = 0; this.stato = 'attesa'; this.dal = oggi; this.inizio = oggi; this.apertura = null;
    const T = this.ARCO(this.arco);
    this.scadeIl = T && T.scadenza ? oggi + T.scadenza : null;
    this.gesta = this.vuote(); this.titolo = null; this.storiaTitoli = []; this.ritirato = null;
    this._diario = -1; this._rango = null; this._sciolti = -1; this._ricalcola = false;
    this._anni = null; this._stagione = null; this._diarioVita = null;
    this.semeVita = 1 + Math.floor(Math.random() * 2147483646);
  },
  ARCO(id) { return typeof ARCHI_DATI !== 'undefined' ? ARCHI_DATI[id] || null : null; },

  /** Per il menu: gli archi, con `pronto` false se non hanno ancora capitoli («in preparazione»). */
  scelte() {
    if (typeof ARCHI_DATI === 'undefined') return [{ id: 'sandbox', nome: 'Sandbox', riga: '', pronto: true }];
    // Più trame per tipo (Campagna, Profezia): ognuna è una voce; un tipo senza trame pronte si vede una volta, grigio.
    const tutte = Object.entries(ARCHI_DATI).filter(([, a]) => !a.nascosto)
      .map(([id, a]) => ({ id, tipo: a.tipo || id, nome: a.nome, riga: a.riga || '', pronto: id === 'sandbox' || a.capitoli.length > 0 }));
    return tutte.filter(a => a.pronto || !tutte.some(b => b.pronto && b.tipo === a.tipo) && tutte.findIndex(b => b.tipo === a.tipo) === tutte.indexOf(a));
  },

  // ─── Registro delle gesta ──────────────────────────────────────────────────
  /** Fine di uno scontro (Combat._chiudi). `luogo`: nome del luogo, se no lo chiede a `dove`. */
  registraScontro(state, esito, luogo) {
    if (!this.gesta) this.gesta = this.vuote();
    if (esito === 'morte') return;
    const g = this.gesta, e = (state && state.enemy) || {};
    const tipo = e.tipo || 'umano', cat = e.categoria || tipo;
    const dove = luogo !== undefined ? luogo : (typeof this.dove === 'function' ? this.dove() : null);
    g.esiti[esito] = (g.esiti[esito] || 0) + 1;
    g.ultimo = cat;   // G6: l'ultimo avversario, per il Libro delle Cronache (svolte)
    const t = g.tipi[tipo] || (g.tipi[tipo] = { vinti: 0, fughe: 0, persi: 0 });
    const c = g.categorie[cat] || (g.categorie[cat] = { tipo, vinti: 0, fughe: 0, persi: 0 });
    const chiave = esito === 'vittoria' ? 'vinti' : esito === 'fuga' ? 'fughe' : esito === 'sconfitta' ? 'persi' : null;
    if (chiave) { t[chiave]++; c[chiave]++; }
    if (esito === 'vittoria' && state && state.usate && state.usate.has && state.usate.has('parlamento')) g.parlamenti++;
    const posto = esito === 'vittoria' ? tipo : esito === 'fuga' ? 'fuga' : null;
    if (posto && dove) {
      const L = g.luoghi[posto] || (g.luoghi[posto] = {});
      L[dove] = (L[dove] || 0) + 1;
    }
    if (esito === 'vittoria' && tipo === 'mitico') this._ricalcola = true;   // un fatto grosso
  },
  /** Le gesta lette per i titoli (vedi js/data/titoli.js). */
  sintesi(ctx = {}) {
    const g = this.gesta || this.vuote(), k = ctx.knight || (typeof Knight !== 'undefined' ? Knight : {});
    const n = (o, c) => (o[c] || 0);
    const chiusi = typeof Incarichi !== 'undefined' ? Incarichi.chiusi : [];
    const categorie = {};
    let top = { id: null, n: 0 };
    for (const [id, c] of Object.entries(g.categorie)) {
      if (c.tipo !== 'bestia' || !c.vinti) continue;
      categorie[id] = c.vinti;
      if (c.vinti > top.n) top = { id, n: c.vinti };
    }
    const sciolti = Array.isArray(k.sciolti) ? k.sciolti : [];
    const oggi = ctx.oggi || 0;
    const servizio = k.via === 'giurata' && k.servizio && Number.isFinite(k.servizio.dal) ? Math.max(0, oggi - k.servizio.dal) : 0;
    return {
      vittorie: n(g.esiti, 'vittoria'), sconfitte: n(g.esiti, 'sconfitta'), fughe: n(g.esiti, 'fuga'), rese: n(g.esiti, 'resa'),
      stalli: n(g.esiti, 'stallo'),
      scontri: Object.values(g.esiti).reduce((a, b) => a + b, 0),
      umani: (g.tipi.umano || {}).vinti || 0, bestie: (g.tipi.bestia || {}).vinti || 0, mitici: (g.tipi.mitico || {}).vinti || 0,
      categorie, categoriaTop: top, parlamenti: g.parlamenti,
      onore: Math.round(k.onore || 0), onoreMin: Math.min(g.onoreMin, Math.round(k.onore || 0)),
      visitati: g.visitati.length,
      riusciti: chiusi.filter(c => c.esito === 'riuscito').length,
      falliti: chiusi.filter(c => c.esito === 'fallito' || c.esito === 'scaduto').length,
      via: k.via || null, giorniServizio: servizio,
      sciolti: sciolti.length, tradimenti: sciolti.filter(s => s.tradimento).length,
      diariPieni: g.diariPieni,
      casata: k.via === 'giurata' && k.signore && ctx.nomeCasata ? ctx.nomeCasata(k.signore) : null,
    };
  },

  // ─── Titoli ────────────────────────────────────────────────────────────────
  /** Il luogo con più gesta per questa chiave del registro (o per gli incarichi riusciti), o null. */
  luogoDi(chiave, ctx = {}) {
    let conti = {};
    if (chiave === 'incarichi') {
      const chiusi = typeof Incarichi !== 'undefined' ? Incarichi.chiusi : [];
      for (const c of chiusi) {
        if (c.esito !== 'riuscito' || c.luogo == null) continue;
        const nome = ctx.nomeLuogo ? ctx.nomeLuogo(c.luogo) : null;
        if (nome) conti[nome] = (conti[nome] || 0) + 1;
      }
    } else conti = (this.gesta && this.gesta.luoghi[chiave]) || {};
    let meglio = null, max = 0;
    for (const [nome, v] of Object.entries(conti)) if (v > max) { max = v; meglio = nome; }
    return meglio;
  },
  /** Il testo di un titolo per queste gesta: «il Macellaro di Vorn», o la forma senza luogo. */
  testoDi(t, s, ctx = {}) {
    let f = t.forma;
    if (f.includes('{luogo}')) {
      const l = t.luogo ? this.luogoDi(t.luogo, ctx) : null;
      if (!l) return t.senza || f.replace(/ di \{luogo\}/, '');
      f = f.replace('{luogo}', l);
    }
    if (f.includes('{casata}')) {
      if (!s.casata) return t.senza || f;
      f = f.replace('{casata}', s.casata);
    }
    if (f.includes('{bestie}')) f = f.replace('{bestie}', (typeof TITOLI_BESTIE !== 'undefined' && TITOLI_BESTIE[s.categoriaTop.id]) || 'delle Bestie');
    return f;
  },
  /** I titoli meritati adesso, dal più alto: [{ t, punti }]. */
  candidati(ctx = {}) {
    if (typeof TITOLI === 'undefined') return [];
    const s = this.sintesi(ctx);
    return TITOLI.map(t => ({ t, punti: Math.max(0, +t.vale(s) || 0) })).filter(c => c.punti > 0).sort((a, b) => b.punti - a.punti);
  },
  /** Ha fatto abbastanza per avere un nome? Solo dopo l'investitura e un minimo di gesta. */
  meritaTitolo(ctx = {}) {
    const k = ctx.knight || (typeof Knight !== 'undefined' ? Knight : {});
    if (!k.via) return false;
    const s = this.sintesi(ctx);
    return s.scontri >= this.REGOLE.minScontri || s.riusciti >= this.REGOLE.minIncarichi;
  },
  /** Ricalcola il titolo; ritorna { testo, prima } se nasce o cambia, altrimenti null. */
  aggiornaTitolo(ctx = {}) {
    if (!this.meritaTitolo(ctx)) return null;
    const oggi = ctx.oggi || 0, cs = this.candidati(ctx), primo = cs[0];
    if (!primo) return null;
    const att = this.titolo, s = this.sintesi(ctx);
    if (att && primo.t.id === att.id) { att.punteggio = primo.punti; return null; }
    if (att) {
      const ora = (cs.find(c => c.t.id === att.id) || { punti: 0 }).punti;
      if (oggi - att.dal < this.REGOLE.permanenza) return null;
      if (primo.punti < ora * this.REGOLE.meglio) { att.punteggio = ora; return null; }
      this.storiaTitoli.push({ testo: att.testo, dal: att.dal, al: oggi });
      if (this.storiaTitoli.length > this.REGOLE.maxStoria) this.storiaTitoli.shift();
    }
    const testo = this.testoDi(primo.t, s, ctx);
    this.titolo = { id: primo.t.id, testo, dal: oggi, punteggio: primo.punti };
    return { testo, prima: att ? att.testo : null };
  },
  /** Il titolo attuale (testo) o null. */
  nome() { return this.titolo ? this.titolo.testo : null; },
  /** Come lo ricorderanno: dal titolo, o dall'Onore. */
  ricordo(k) {
    const t = this.titolo && typeof TITOLI !== 'undefined' ? TITOLI.find(x => x.id === this.titolo.id) : null;
    if (t && t.ricordo) return t.ricordo;
    const o = (k || (typeof Knight !== 'undefined' ? Knight : {})).onore || 0;
    return o >= 5 ? 'Lo ricordano come un uomo di parola.' : o <= -3 ? 'Di lui si parla poco, e a bassa voce.'
      : 'Il suo nome resta in qualche riga di cronaca, come quello di tanti.';
  },

  // ─── Arco ──────────────────────────────────────────────────────────────────
  capitoli() { const a = this.ARCO(this.arco); return a ? a.capitoli : []; },
  capitoloAttuale() { return this.capitoli()[this.capitolo] || null; },
  finito() { return this.stato === 'compiuto' || this.stato === 'fallito'; },
  _rangoIdx(id) { return typeof RANGHI !== 'undefined' ? RANGHI.findIndex(r => r.id === id) : 0; },
  /** Le condizioni `apre` del capitolo sono soddisfatte adesso? */
  puoAprire(cap, ctx = {}) {
    const a = cap.apre || {}, k = ctx.knight || (typeof Knight !== 'undefined' ? Knight : {}), oggi = ctx.oggi || 0;
    const g = this.gesta || this.vuote();
    if (!k.via) return false;                                                   // dopo l'investitura
    if (a.giorni != null && (g.investitura == null || oggi - g.investitura < a.giorni)) return false;
    if (a.dopo != null && oggi - this.dal < a.dopo) return false;
    if (a.rango && this._rangoIdx(k.rango) < this._rangoIdx(a.rango)) return false;
    if (a.fatto && !(typeof Incarichi !== 'undefined' && Incarichi.sa(a.fatto))) return false;
    if (a.stima) {
      const v = ctx.stima ? ctx.stima(a.stima.casata) : null;
      if (v == null || v < (a.stima.min || 0)) return false;
    }
    return true;
  },
  /** Dove nasce il capitolo: apre.luogo risolto dal motore, altrimenti il luogo abitato più vicino. */
  origine(cap, ctx = {}) {
    const spec = cap.apre && cap.apre.luogo;
    if (spec) return ctx.risolviLuogo ? ctx.risolviLuogo(spec) : null;
    return ctx.luogoVicino ? ctx.luogoVicino() : null;
  },
  _ultimoChiuso(id) {
    const chiusi = typeof Incarichi !== 'undefined' ? Incarichi.chiusi : [];
    for (let i = chiusi.length - 1; i >= 0; i--) {
      const c = chiusi[i];
      if (c.id === id && (this.apertura == null || c.quando >= this.apertura)) return c;
    }
    return null;
  },
  /** La macchina dei capitoli: apre, segue e chiude; scrive in `out` annunci, righe di cronaca ed epilogo. */
  _passoArco(ctx, out) {
    const A = this.ARCO(this.arco), oggi = ctx.oggi || 0;
    if (!A || !A.capitoli.length || this.finito() || typeof Incarichi === 'undefined') return;
    // Profezia: il tempo scorre. Scaduto, la profezia si compie senza il cavaliere (fine dell'arco, non della partita).
    if (this.scadeIl != null && oggi > this.scadeIl) {
      const cap = this.capitoloAttuale(), ist = cap && Incarichi.aperto(cap.id);
      if (ist) Incarichi.annulla(ist, 'profezia');
      this.stato = 'fallito'; this.dal = oggi;
      out.epilogo = { esito: 'fallito', ...(A.fallimento || {}) };
      return;
    }
    const cap = this.capitoloAttuale();
    if (!cap) return;
    if (this.stato === 'attesa') {
      if (typeof Incarichi.avvia !== 'function' || !this.puoAprire(cap, ctx)) return;
      const origine = this.origine(cap, ctx);
      if (!origine) return;
      const ic = ctx.ctxIncarichi ? ctx.ctxIncarichi(origine) : {};
      const def = Incarichi.def(cap.id);
      if (!def) return;
      if (ic.rivaleDi && Incarichi.conflitti(def, ic).length) return;          // aspetta: niente capitoli contro chi servi ora
      const ist = Incarichi.avvia(cap.id, ic, origine);
      if (!ist) return;
      this.stato = 'aperto'; this.dal = oggi; this.apertura = Incarichi.minutiOra();
      out.annunci.push({ titolo: (cap.annuncio && cap.annuncio.titolo) || cap.titolo, testo: (cap.annuncio && cap.annuncio.testo) || '' });
      out.cronaca.push(`${A.nome}: comincia «${cap.titolo}».`);
      return;
    }
    if (this.stato !== 'aperto' || Incarichi.aperto(cap.id)) return;
    const c = this._ultimoChiuso(cap.id);
    const fallito = c && (c.esito === 'fallito' || c.esito === 'scaduto');
    if (c && c.esito === 'riuscito') {
      this.capitolo++; this.dal = oggi; this.apertura = null;
      out.cronaca.push(`${A.nome}: compiuto «${cap.titolo}».`);
      if (this.capitolo >= A.capitoli.length) {
        this.stato = 'compiuto';
        out.epilogo = { esito: 'compiuto', ...(A.epilogo || {}) };
      } else this.stato = 'attesa';
      return;
    }
    const fine = fallito && (cap.seFallisce || (A.tipo === 'profezia' ? 'fine' : 'riprova')) === 'fine';
    this.dal = oggi; this.apertura = null;
    if (fine) {
      this.stato = 'fallito';
      out.cronaca.push(`${A.nome}: fallito «${cap.titolo}».`);
      out.epilogo = { esito: 'fallito', ...(A.fallimento || {}) };
    } else this.stato = 'attesa';          // fallito da riprovare, annullato (mondo cambiato) o perso: si riapre più avanti
  },
  /** Fin dove è arrivato, detto per la fine partita: «Campagna a episodi: al terzo capitolo di sei», o null in Sandbox. */
  arcoTesto() {
    const A = this.ARCO(this.arco);
    if (!A || this.arco === 'sandbox') return null;
    const N = ['primo', 'secondo', 'terzo', 'quarto', 'quinto', 'sesto', 'settimo', 'ottavo'];
    const tot = A.capitoli.length, parola = A.tipo === 'profezia' ? 'atto' : 'capitolo';
    if (this.stato === 'compiuto') return `${A.nome}: compiuta`;
    if (this.stato === 'fallito') return `${A.nome}: fallita al ${N[this.capitolo] || this.capitolo + 1 + 'º'} ${parola}`;
    return `${A.nome}: al ${N[this.capitolo] || this.capitolo + 1 + 'º'} ${parola} di ${tot}`;
  },
  /** Righe per i Propositi del diario (parte «Arco»): [{ nome, info, destra }], vuoto in Sandbox. */
  propositi() {
    const A = this.ARCO(this.arco);
    if (!A || this.arco === 'sandbox' || !A.capitoli.length) return [];
    return A.capitoli.map((c, i) => ({
      segno: i < this.capitolo ? 'fatto' : i === this.capitolo && this.stato === 'aperto' ? 'mezzo' : i === this.capitolo && this.stato === 'fallito' ? 'da fare' : 'ignoto',
      nome: i <= this.capitolo ? c.titolo : '…',
      info: i < this.capitolo ? 'compiuto' : i === this.capitolo ? (this.stato === 'aperto' ? 'in corso' : this.stato === 'fallito' ? 'fallito' : 'arriverà a suo tempo') : '',
    }));
  },

  // ─── Ritiro volontario ─────────────────────────────────────────────────────
  puoRitirarsi(k) {
    k = k || (typeof Knight !== 'undefined' ? Knight : {});
    return !this.ritirato && !!k.via && (this.arco === 'sandbox' || this.finito());
  },
  ritira(oggi, causa = 'scelta') { this.ritirato = { giorno: oggi || 0, causa }; },

  // ─── Età e stagioni della vita ─────────────────────────────────────────────
  // Valori [DA BILANCIARE]. `fine`: dai 55 anni, a ogni Diario, la probabilità che la vita d'armi finisca (annua:
  // base + perAnno × anni oltre i 55, a 62 certa); avvisi a 50 e a 54.
  ETA: {
    // giorniAnno: 1 Luce = 1 anno (calendario B, 4/12/2026: Luce di 50 giorni; prima 300).
    inizio: 14, giorniAnno: 50, giovinezza: 25, maturita: 40, fine: 55, certa: 62,
    fineAnnua: { base: 0.12, perAnno: 0.06 },
    avvisi: { 50: 'Hai cinquant\'anni: la spada pesa come sempre, ma ti accorgi di contare gli inverni.',
      54: 'Il cerusico ti guarda le mani e non dice niente. Gli anni d\'armi stanno per finire: decidi tu come chiuderli.' },
    // Moltiplicatore delle offerte d'incarico per genere (accordo con la sessione Missioni): azione, consiglio,
    // mediazione, addestramento, covo.
    pesi: {
      giovinezza: { azione: 1, consiglio: 0.3, mediazione: 0.3, addestramento: 0.2, covo: 0.6 },
      maturita: { azione: 1, consiglio: 0.8, mediazione: 0.8, addestramento: 0.6, covo: 1 },
      esperienza: { azione: 0.45, consiglio: 1.3, mediazione: 1.3, addestramento: 1.4, covo: 1.2 },
    },
  },
  STAGIONI_VITA: { giovinezza: 'giovinezza', maturita: 'maturità', esperienza: 'età dell\'esperienza' },
  /** Età in anni (con i decimali) al giorno di gioco `oggi` (0 = primo giorno della Veglia). */
  eta(oggi) { return this.ETA.inizio + Math.max(0, oggi || 0) / this.ETA.giorniAnno; },
  anni(oggi) { return Math.floor(this.eta(oggi)); },
  stagione(oggi) {
    const a = this.eta(oggi);
    return a < this.ETA.giovinezza ? 'giovinezza' : a < this.ETA.maturita ? 'maturita' : 'esperienza';
  },
  /** Peso di un incarico offerto per il suo genere nella stagione della vita (1 senza dati o in Node senza giorno). */
  pesoIncarico(genere, oggi) {
    const g = typeof oggi === 'number' ? oggi : (typeof Calendar !== 'undefined' ? Math.floor(Calendar.passiTotali / 8) : 0);
    const p = this.ETA.pesi[this.stagione(g)];
    return (p && p[genere || 'azione']) || 1;
  },
  _casoVita(diario) {
    let h = (this.semeVita || 1) >>> 0;
    h = Math.imul(h ^ (diario + 0x9e3779b9), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  },
  /** Fine della vita d'armi in questo Diario? Deterministica dal seme della vita (niente salvataggi da rigiocare). */
  fineNaturale(oggi) {
    const a = this.eta(oggi), E = this.ETA;
    if (a < E.fine) return false;
    if (a >= E.certa) return true;
    const annua = Math.min(1, E.fineAnnua.base + E.fineAnnua.perAnno * (a - E.fine));
    const perDiario = 1 - Math.pow(1 - annua, 25 / E.giorniAnno);
    return this._casoVita(Math.floor(oggi / 25)) < perDiario;
  },
  /** Ogni nuovo Diario: compleanni, stagioni della vita, fine naturale. Scrive in out. */
  _passoEta(oggi, out) {
    const anni = this.anni(oggi);
    if (this._anni == null) { this._anni = anni; this._stagione = this.stagione(oggi); }
    if (anni > this._anni) {
      for (let a = this._anni + 1; a <= anni; a++) {
        out.cronaca.push(`Compi ${a} anni.`);
        if (this.ETA.avvisi[a]) out.avvisi.push(this.ETA.avvisi[a]);
      }
      this._anni = anni;
    }
    const st = this.stagione(oggi);
    if (st !== this._stagione) {
      this._stagione = st;
      out.avvisi.push(st === 'maturita'
        ? 'Hai venticinque anni: nei borghi non ti guardano più come un ragazzo. Ti chiedono consiglio, ogni tanto.'
        : 'Hai passato i quaranta: meno chiamate alle armi, più gente che cerca il tuo consiglio e chi ti chiede di insegnare.');
    }
    const diario = Math.floor(oggi / 25);
    if (diario !== this._diarioVita) {
      this._diarioVita = diario;
      if (this.fineNaturale(oggi)) out.fine = { causa: 'vecchiaia', anni };
    }
  },

  // ─── Anni di quiete (G6, docs/ARCHI.md §3.4) ────────────────────────────────────────────────────────────────────
  QUIETE: { anni: [0.5, 1, 2, 3, 5] },   // da un Diario (mezzo anno) a cinque Luci (decisione dell'utente, 4/12/2026)
  /** Si può lasciar passare gli anni? Dopo l'investitura, non ritirato, e non con un capitolo di una trama aperto. */
  puoQuiete(k) {
    k = k || (typeof Knight !== 'undefined' ? Knight : {});
    return !this.ritirato && !!k.via && this.stato !== 'aperto';
  },
  /** La fine naturale durante la quiete: il primo giorno (inizio di un Diario) in cui arriva, fra `da` e `a`, o null. */
  fineDurante(da, a) {
    for (let d = Math.floor(da / 25) + 1; d * 25 <= a; d++) if (this.fineNaturale(d * 25)) return d * 25;
    return null;
  },

  // ─── Fama ──────────────────────────────────────────────────────────────────
  // Giudizio finale: un intero da 0 a 100 e le parole, dalle gesta (rango, incarichi, scontri, mitici, trama compiuta,
  // titolo, Onore, seguito). Confrontabile fra partite: lo stesso calcolo per tutti. Curva (richiesta dell'utente,
  // 4/12/2026: distinguere fini simili, niente schiacciamento in alto): fama = 100 · x² / (1 + x²), x = punti / K.
  // Lenta all'inizio, quasi lineare in mezzo, lenta in cima: appena investito ~3, buona carriera 40–60, veterano 65–80,
  // leggenda 85–97; 100 solo con ~14 volte K (quasi irraggiungibile: si tronca, non si arrotonda). [DA BILANCIARE]
  FAMA_K: 68,
  FAMA: [
    [85, 'una leggenda: il suo nome lo cantano in tutto il regno'],
    [65, 'celebrato dai cantori, ricordato in molte rocche'],
    [40, 'un nome che il regno conosce'],
    [20, 'ricordato nel contado, dimenticato oltre'],
    [0, 'un cavaliere come tanti, presto dimenticato'],
  ],
  puntiFama(ctx = {}) {
    const k = ctx.knight || (typeof Knight !== 'undefined' ? Knight : {}), s = this.sintesi(ctx);
    const rango = Math.max(0, this._rangoIdx(k.rango));
    const arco = this.arco !== 'sandbox' && this.stato === 'compiuto' ? 1 : 0;
    return rango * 6 + s.riusciti * 1.5 + s.vittorie * 0.4 + s.mitici * 4 + arco * 15
      + (this.titolo ? 4 : 0) + Math.max(0, s.onore) * 0.6 + s.diariPieni * 2;
  },
  /** Dai punti al numero da 0 a 100 (intero, troncato). */
  scalaFama(punti) {
    const x2 = Math.pow(Math.max(0, punti) / this.FAMA_K, 2);
    return Math.max(0, Math.min(100, Math.floor(100 * x2 / (1 + x2))));
  },
  fama(ctx = {}) {
    const s = this.sintesi(ctx), punti = this.puntiFama(ctx), voto = this.scalaFama(punti);
    let parole = this.FAMA.find(([min]) => voto >= min)[1];
    if (s.tradimenti || s.onore <= -5) parole += voto >= 40 ? '; temuto più che amato' : '; e chi lo ricorda non ne parla bene';
    return { voto, parole, punti: Math.round(punti) };
  },
  /** Le voci dell'albo salvate con la scala di prima (1–10, senza `scala`): ×10, segnate come stimate. */
  convertiAlbo(albo) {
    return (Array.isArray(albo) ? albo : []).filter(v => v && typeof v === 'object').map(v =>
      v.scala === 100 ? v : { ...v, fama: Math.min(100, Math.round((+v.fama || 0) * 10)), scala: 100, stimata: true });
  },
  /** La riga per l'albo dei cavalieri (menu): confrontabile fra partite. */
  voceAlbo(ctx = {}, causa = 'morte') {
    const k = ctx.knight || (typeof Knight !== 'undefined' ? Knight : {}), f = this.fama(ctx);
    return { nome: k.nome || '', titolo: this.nome(), rango: typeof k.rangoNome === 'function' ? k.rangoNome() : k.rango,
      anni: this.anni(ctx.oggi || 0), fama: f.voto, scala: 100, parole: f.parole, causa, arco: this.arcoTesto(), quando: ctx.data || null };
  },

  // ─── Controllo di ogni secondo ─────────────────────────────────────────────
  /** Ritorna { avvisi, cronaca, annunci: [{ titolo, testo }], epilogo: null | { esito, titolo, testo }, fine: null | { causa, anni } }. */
  controlla(ctx = {}) {
    const out = { avvisi: [], cronaca: [], annunci: [], epilogo: null, fine: null };
    if (this.ritirato) return out;
    if (!this.gesta) this.gesta = this.vuote();
    const g = this.gesta, k = ctx.knight || (typeof Knight !== 'undefined' ? Knight : {}), oggi = ctx.oggi || 0;
    if (k.via && g.investitura == null) g.investitura = oggi;
    g.onoreMin = Math.min(g.onoreMin, Math.round(k.onore || 0));
    const qui = ctx.luogoQui;
    if (qui && qui.id != null && !g.visitati.includes(qui.id)) {
      g.visitati.push(qui.id);
      if (g.visitati.length > this.REGOLE.maxVisitati) g.visitati.shift();
    }
    const diario = Math.floor(oggi / this.REGOLE.giorniDiario);
    if (diario !== this._diario) {
      if (this._diario >= 0 && (ctx.seguito || 0) >= this.REGOLE.seguitoPieno) g.diariPieni++;
      this._diario = diario; this._ricalcola = true;
    }
    if (k.rango !== this._rango) { if (this._rango !== null) this._ricalcola = true; this._rango = k.rango; }
    const sc = Array.isArray(k.sciolti) ? k.sciolti.length : 0;
    if (sc !== this._sciolti) { if (this._sciolti >= 0) this._ricalcola = true; this._sciolti = sc; }
    if (this._ricalcola) {
      this._ricalcola = false;
      const r = this.aggiornaTitolo(ctx);
      if (r) {
        out.avvisi.push(r.prima ? `Nelle taverne non ti chiamano più ${r.prima}: ora sei ${r.testo}.`
          : `Nelle taverne ormai ti chiamano ${r.testo}.`);
      }
    }
    if (ctx.storia !== false) this._passoEta(oggi, out);   // l'età conta in Storia (in Libera: ctx.storia = false)
    this._passoArco(ctx, out);
    return out;
  },

  // ─── Salvataggio ───────────────────────────────────────────────────────────
  toJSON() {
    return { arco: this.arco, capitolo: this.capitolo, stato: this.stato, dal: this.dal, inizio: this.inizio,
      apertura: this.apertura, scadeIl: this.scadeIl, gesta: this.gesta, titolo: this.titolo, storiaTitoli: this.storiaTitoli, ritirato: this.ritirato,
      semeVita: this.semeVita };
  },
  /** I salvataggi di prima (senza archi): Sandbox, gesta vuote (gli scontri passati non si ricostruiscono). */
  fromJSON(d, oggi = 0) {
    this.reset(d && d.arco, oggi);
    if (!d || typeof d !== 'object') return;
    this.capitolo = Number.isInteger(d.capitolo) && d.capitolo >= 0 ? d.capitolo : 0;
    this.stato = ['attesa', 'aperto', 'compiuto', 'fallito'].includes(d.stato) ? d.stato : 'attesa';
    this.dal = Number.isFinite(d.dal) ? d.dal : oggi;
    this.inizio = Number.isFinite(d.inizio) ? d.inizio : 0;
    this.apertura = Number.isFinite(d.apertura) ? d.apertura : null;
    // Salvataggi di prima: la scadenza era inizio + scadenza dei dati di allora.
    if (Number.isFinite(d.scadeIl)) this.scadeIl = d.scadeIl;
    else { const T = this.ARCO(this.arco); this.scadeIl = T && T.scadenza ? this.inizio + T.scadenza : null; }
    const g = d.gesta && typeof d.gesta === 'object' ? d.gesta : {}, v = this.vuote();
    for (const c of Object.keys(v)) if (g[c] != null && typeof g[c] === typeof v[c]) v[c] = g[c];
    if (g.investitura != null && Number.isFinite(g.investitura)) v.investitura = g.investitura;
    if (!Array.isArray(v.visitati)) v.visitati = [];
    this.gesta = v;
    this.titolo = d.titolo && typeof d.titolo.testo === 'string' ? { ...d.titolo } : null;
    this.storiaTitoli = Array.isArray(d.storiaTitoli) ? d.storiaTitoli.filter(t => t && typeof t.testo === 'string') : [];
    this.ritirato = d.ritirato && typeof d.ritirato === 'object' ? { giorno: d.ritirato.giorno || 0, causa: d.ritirato.causa || 'scelta' } : null;
    if (Number.isInteger(d.semeVita) && d.semeVita > 0) this.semeVita = d.semeVita;
  },
};
