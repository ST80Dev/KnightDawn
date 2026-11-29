// Knight Dawn — Sistema degli incarichi (motore). Script classico senza grafica né DOM: i moduli 3D lo leggono come
// globale `Incarichi`, le prove in Node lo caricano con gli altri script di `js/` (tools/verifica_incarichi.js).
// Il CATALOGO sta in js/data/incarichi.js; il progetto dei contenuti in docs/MISSIONI.md (anticipazioni).
//
// Un incarico è un piccolo grafo di TAPPE. Ogni tappa sta in un posto (`dove`) e ha le sue scelte; una scelta porta a
// un'altra tappa, a una fine ('riuscito' o 'fallito'), oppure resta dov'è (nessun `vai`: «non ora»). Più incarichi
// aperti insieme, nell'ordine che il cavaliere vuole (docs/GDD.md §3, «Missioni»).
//
// Schema (definizione):
//   { id, titolo,                       // titolo nel diario (Propositi)
//     fase: 'veglia' | 'errante',       // nella Veglia o dopo l'investitura (solo Storia)
//     requisiti(ctx) → bool,            // opz.: chi può riceverlo (rango, oro, ore…)
//     ripetibile: false,                // opz.: si può riprendere dopo la fine
//     offerta: { dove, chi, testo, accetta, rifiuta, voce },
//                                       // dove si riceve; `voce`: foglio negli avvisi quando diventa disponibile
//     scadenza: minuti,                 // opz.: tempo di gioco per chiuderlo; scaduto = fallito
//     inizio: 'idTappa',
//     tappe: { id: { dove, ore?, proposito, titolo?, testo, opzioni:[Scelta] } },
//     ricompensa: { oro, onore, oggetto, esperienza }, // alla riuscita
//     fallimento: { oro, onore, esperienza, testo },   // al fallimento e alla scadenza
//   }
// dove:  { porta: 'taverna' }     porta di un edificio del borgo di partenza (ruoli: vedi RUOLI_PORTA)
//        { sito: ['ovile', …], entro } il sito più vicino al borgo di partenza fra i tipi dati, legato all'accettazione
//                                  (il primo tipo che ne ha uno entro `entro` m; altrimenti il più vicino di tutti)
//        { fuori: true, oltre }    ovunque fuori dai luoghi, oltre `oltre` m dal borgo di partenza
//        { qui: true }             subito, nello stesso posto della tappa di prima (seguito di una scelta)
// ore:   opz. 'giorno' (Prima–Nona) | 'notte' (Compieta–Lodi) | 'sera' (Vespri–Lodi): la tappa si apre solo allora
// Scelta = { text, prereq(ctx), prereqLabel, minuti, effects:[Effect di Events], racconto, reply,
//            vai: 'tappa' | 'riuscito' | 'fallito', ricompensa (opz.: al posto di quella dell'incarico, per questa fine),
//            caso: [{ p, vai, reply, ricompensa }],          // in alternativa a vai: esiti a caso (somma p = 1)
//            combat: { enemy, vittoria, sconfitta, fuga, resa, stallo, morte, altrimenti } }
//                                                // in alternativa: uno scontro, la tappa dipende dall'esito
//
// Esperienza (docs/EARLY_GAME.md §2): decisa ma non ancora in codice. La ricompensa la porta già; il motore la passa a
// Knight.aggiungiEsperienza(punti, chiave) se esiste, altrimenti la mette da parte in `espInAttesa` (nel salvataggio),
// così quando arriva si accredita ciò che è stato guadagnato.

const Incarichi = {
  catalogo: {},          // id → definizione
  attivi: [],            // [{ id, tappa, inizio, scade, legami: { idTappa: { x, z, tipo } }, dentro }]
  chiusi: [],            // [{ id, esito: 'riuscito'|'fallito'|'scaduto'|'rifiutato', quando }]
  annunciati: [],        // id delle offerte già annunciate negli avvisi
  espInAttesa: 0,

  ESITI_SCONTRO: ['vittoria', 'sconfitta', 'fuga', 'resa', 'stallo', 'morte'],
  // Ruolo di una porta del borgo di partenza: lo stesso raggruppamento degli eventi della Veglia (vegliaEventoPer).
  RUOLI_PORTA: ['stalla', 'taverna', 'mercato', 'saladarmi', 'commissioni', 'cappella', 'guaritore', 'palazzo'],
  // Limiti per un incarico intero, su qualunque strada (verificati in Node).
  LIMITI: { veglia: { oro: 5, onore: 1, esperienza: 10 }, errante: { oro: 30, onore: 2, esperienza: 25 } },
  RAGGIO_ARRIVO: 70,     // m dal centro del sito: la tappa si apre
  RAGGIO_USCITA: 140,    // m: allontanandosi la tappa si può riaprire

  rng: Math.random,

  registra(def) { this.catalogo[def.id] = def; },
  def(id) { return this.catalogo[id] || null; },

  reset() { this.attivi = []; this.chiusi = []; this.annunciati = []; this.espInAttesa = 0; },

  // ─── Tempo ─────────────────────────────────────────────────────────────────
  minutiOra() {
    if (typeof Calendar === 'undefined') return 0;
    return (Calendar.passiTotali + Calendar.frazione) * CALENDAR.SECONDI_PER_PASSO / 60;
  },
  /** Fase della partita: 'veglia', 'errante' o null (modalità Libera: niente incarichi). */
  fase(ctx) {
    if (ctx && ctx.storia === false) return null;
    return (typeof Calendar !== 'undefined' && Calendar.inVeglia) ? 'veglia' : 'errante';
  },
  oraVa(ore) {
    if (!ore || typeof Calendar === 'undefined') return true;
    const i = Calendar.indiceNelGiorno();
    if (ore === 'giorno') return i <= 3;
    if (ore === 'sera') return i >= 4;
    if (ore === 'notte') return i >= 5;
    return true;
  },

  // ─── Offerte ───────────────────────────────────────────────────────────────
  aperto(id) { return this.attivi.find(a => a.id === id) || null; },
  finito(id) { return this.chiusi.some(c => c.id === id && c.esito !== 'rifiutato'); },
  /** L'incarico si può offrire adesso? ctx: contesto degli eventi, con trovaSito(tipi, entro) del motore 3D. */
  offribile(def, ctx) {
    if (this.fase(ctx) !== def.fase) return false;
    if (this.aperto(def.id)) return false;
    if (!def.ripetibile && this.finito(def.id)) return false;
    if (def.requisiti && !def.requisiti(ctx)) return false;
    for (const t of Object.values(def.tappe)) {
      if (t.dove && t.dove.sito && !(ctx && ctx.trovaSito && ctx.trovaSito(t.dove.sito, t.dove.entro))) return false;
    }
    return true;
  },
  /** Offerte a questa porta del borgo di partenza (ruolo, vedi RUOLI_PORTA). */
  offerteAllaPorta(ruolo, ctx) {
    return Object.values(this.catalogo).filter(d => d.offerta.dove.porta === ruolo && this.offribile(d, ctx));
  },
  /** Offerte nuove da annunciare negli avvisi (una volta per incarico). */
  daAnnunciare(ctx) {
    const out = [];
    for (const d of Object.values(this.catalogo)) {
      if (!d.offerta.voce || this.annunciati.includes(d.id) || !this.offribile(d, ctx)) continue;
      this.annunciati.push(d.id);
      out.push(d);
    }
    return out;
  },
  accetta(id, ctx) {
    const def = this.def(id);
    if (!def || !this.offribile(def, ctx)) return null;
    const ora = this.minutiOra();
    const ist = { id, tappa: def.inizio, inizio: ora, scade: def.scadenza ? ora + def.scadenza : null, legami: {}, dentro: false };
    for (const [tid, t] of Object.entries(def.tappe)) {
      if (t.dove && t.dove.sito) {
        const s = ctx.trovaSito(t.dove.sito, t.dove.entro);
        ist.legami[tid] = { x: s.x, z: s.z, tipo: s.tipo };
      }
    }
    this.attivi.push(ist);
    return ist;
  },
  rifiuta(id) { this.chiusi.push({ id, esito: 'rifiutato', quando: this.minutiOra() }); },

  // ─── Tappe ─────────────────────────────────────────────────────────────────
  tappaDi(ist) { const d = this.def(ist.id); return d ? d.tappe[ist.tappa] : null; },
  /** Dove si trova la tappa corrente: { x, z, tipo } del sito legato; per una tappa «fuori», la meta che viene dopo. */
  metaDi(ist) {
    const t = this.tappaDi(ist);
    return ist.legami[ist.tappa] || (t && t.dove.fuori && Object.values(ist.legami)[0]) || null;
  },
  /** Tappe che si aprono alla porta di questo ruolo (borgo di partenza). */
  tappeAllaPorta(ruolo) {
    return this.attivi.filter(a => { const t = this.tappaDi(a); return t && t.dove.porta === ruolo && this.oraVa(t.ore); });
  },
  /**
   * Tappa da aprire per posizione (chiamato dal motore 3D ogni secondo): siti legati e «fuori».
   * pos: { x, z, dalBorgo (m dal borgo di partenza), neiLuoghi (dentro un luogo abitato) }. Ritorna un'istanza o null.
   */
  tappaQui(pos) {
    for (const a of this.attivi) {
      const t = this.tappaDi(a);
      if (!t) continue;
      let dentro = false;
      if (t.dove.sito) {
        const m = this.metaDi(a);
        const d = m ? Math.hypot(m.x - pos.x, m.z - pos.z) : Infinity;
        if (a.dentro && d > this.RAGGIO_USCITA) a.dentro = false;
        dentro = d < this.RAGGIO_ARRIVO;
      } else if (t.dove.fuori) {
        const ok = !pos.neiLuoghi && pos.dalBorgo > (t.dove.oltre || 400);
        if (a.dentro && !ok) a.dentro = false;
        dentro = ok;
      } else continue;
      if (dentro && !a.dentro && this.oraVa(t.ore)) { a.dentro = true; return a; }
    }
    return null;
  },
  /** Scelte della tappa corrente: [{ scelta, disponibile, etichetta }]. */
  scelte(ist, ctx) {
    const t = this.tappaDi(ist);
    return (t ? t.opzioni : []).map(s => ({
      scelta: s,
      disponibile: !s.prereq || !!s.prereq(ctx),
      etichetta: typeof s.prereqLabel === 'function' ? s.prereqLabel(ctx) : s.prereqLabel,
    }));
  },
  /**
   * Effetti (nel formato di Events.applyEffects) di una scelta: i suoi effetti, il tempo, e lo spostamento di tappa
   * (o lo scontro, con lo spostamento in ogni ramo d'esito). Il chiamante li applica (nel 3D con il riquadro di
   * combattimento); la fine dell'incarico, con ricompensa o conseguenze, la applica lo spostamento.
   */
  effettiDi(ist, s) {
    const out = [...(s.effects || [])];
    if (s.minuti) out.push({ type: 'tempo', minuti: s.minuti });
    if (s.combat) {
      const c = s.combat, dest = e => c[e] || c.altrimenti || 'fallito';
      const ramo = e => [ctx => this._vai(ist, dest(e), ctx)];
      out.push({ type: 'combat', enemy: c.enemy, terrain: c.terrain,
        onWin: ramo('vittoria'), onDefeat: ramo('sconfitta'), onFlee: ramo('fuga'), onSurrender: ramo('resa'),
        onStallo: ramo('stallo'), onDeath: ramo('morte') });
    } else if (s.caso) {
      out.push(ctx => {
        const k = this._pescaCaso(s.caso);
        const c = s.caso[k];
        if (c.reply) ctx.log(c.reply);
        this._vai(ist, c.vai, ctx, c.ricompensa);
      });
    } else if (s.vai) {
      out.push(ctx => this._vai(ist, s.vai, ctx, s.ricompensa));
    }
    return out;
  },
  _pescaCaso(caso) {
    let r = this.rng();
    for (let k = 0; k < caso.length; k++) { r -= caso[k].p; if (r <= 0) return k; }
    return caso.length - 1;
  },
  _vai(ist, dest, ctx, ricompensa) {
    if (!this.attivi.includes(ist)) return;
    if (dest === 'riuscito' || dest === 'fallito') { this.chiudi(ist, dest, ctx, ricompensa); return; }
    ist.tappa = dest;
    ist.dentro = true;                       // ci si è già: non si riapre finché non ci si allontana
  },
  /** La tappa corrente segue subito, nello stesso posto (dove.qui)? */
  segueSubito(ist) { const t = this.tappaDi(ist); return !!(t && t.dove.qui); },

  // ─── Fine ──────────────────────────────────────────────────────────────────
  /** Chiude l'incarico; `ricompensa` (della scelta) sostituisce quella della definizione per questo esito. */
  chiudi(ist, esito, ctx, ricompensa) {
    const def = this.def(ist.id);
    this.attivi = this.attivi.filter(a => a !== ist);
    this.chiusi.push({ id: ist.id, esito, quando: this.minutiOra() });
    if (this.chiusi.length > 200) this.chiusi.splice(0, this.chiusi.length - 200);
    const log = (ctx && ctx.log) || (() => {});
    const r = ricompensa || (esito === 'riuscito' ? def.ricompensa : def.fallimento);
    if (!r) return;
    if (r.testo) log(r.testo);
    if (typeof Knight === 'undefined') return;
    if (r.oro) Knight.oro = Math.max(0, Knight.oro + r.oro);
    if (r.onore) Knight.modificaOnore(r.onore);
    if (r.oggetto && typeof Items !== 'undefined' && Items.catalog[r.oggetto]) {
      const slot = Items.catalog[r.oggetto].slot;
      if (slot === 'provviste') { if (Knight.zaino.length < Items.ZAINO_POSTI) Knight.zaino.push(r.oggetto); }
      else if (Knight.equip && !Knight.equip[slot]) Knight.equip[slot] = r.oggetto;
    }
    if (r.esperienza) this.esperienza(r.esperienza, 'incarico.' + ist.id);
  },
  /** Aggancio dell'Esperienza (docs/EARLY_GAME.md §2): accredita se il sistema c'è, altrimenti mette da parte. */
  esperienza(punti, chiave) {
    if (typeof Knight !== 'undefined' && typeof Knight.aggiungiEsperienza === 'function') Knight.aggiungiEsperienza(punti, chiave);
    else this.espInAttesa += punti;
  },
  /** Scadenze: chiamato quando passa il tempo. Ritorna le definizioni degli incarichi appena scaduti. */
  tick(ctx) {
    const ora = this.minutiOra(), scaduti = [];
    for (const a of [...this.attivi]) {
      if (a.scade == null || ora < a.scade) continue;
      scaduti.push(this.def(a.id));
      this.chiudi(a, 'fallito', ctx);
      this.chiusi[this.chiusi.length - 1].esito = 'scaduto';
    }
    return scaduti;
  },
  /** Righe per i Propositi del diario: { titolo, proposito, resta (minuti o null), meta ({x,z} o null), ore }. */
  propositi() {
    const ora = this.minutiOra();
    return this.attivi.map(a => {
      const d = this.def(a.id), t = this.tappaDi(a);
      return { id: a.id, titolo: d.titolo, proposito: (t && t.proposito) || d.proposito || '',
        resta: a.scade != null ? Math.max(0, a.scade - ora) : null, meta: this.metaDi(a), ore: t && t.ore };
    });
  },

  // ─── Salvataggio ───────────────────────────────────────────────────────────
  toJSON() {
    return { attivi: this.attivi, chiusi: this.chiusi, annunciati: this.annunciati, espInAttesa: this.espInAttesa };
  },
  fromJSON(d) {
    d = d || {};
    this.attivi = (Array.isArray(d.attivi) ? d.attivi : []).filter(a => this.def(a.id) && this.def(a.id).tappe[a.tappa]);
    this.chiusi = Array.isArray(d.chiusi) ? d.chiusi : [];
    this.annunciati = Array.isArray(d.annunciati) ? d.annunciati : [];
    this.espInAttesa = +d.espInAttesa || 0;
  },
};
