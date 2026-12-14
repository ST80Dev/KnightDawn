// Knight Dawn — Sistema eventi (motore)
// Trigger di scene narrative durante il viaggio o nei luoghi, con scelte
// stile gamebook. Solo motore: registry, selezione, applicazione effetti,
// scadenze, save/load. Il CATALOGO sta in js/data/events_*.js
// La UI ("Carta del cronista") sta in game.js.
//
// Schema Event (vedi docs/EVENTS.md per dettagli e linee guida autoriali):
//   {
//     id,            // stringa unica
//     kind,          // 'travel' | 'location' | 'poi' | 'dungeon' | 'meteo' | 'stagione' | 'porta' | 'sonno' (casuali, events_loc.js)
//     where,         // filtro contesto: { biomes:[int] } per travel
//                    //                  | { struttura:'castello', area:'salatrono' } per loc area unica
//                    //                  | { edificio:'taverna' } per edificio condiviso L1
//                    //                  | { kind:'cripta' } per POI
//                    //                  | legacy: stringa = structureType (backcompat S3)
//     if,            // opz. prereq di selezione: { repMin, repMax, onoreMin, onoreMax, titolo }
//     once,          // se true, una volta sola per partita
//     oncePerLuce,   // se true, una volta per Luce (anno di vita: 50 giorni col calendario B)
//     cooldown,      // passi minimi prima di poter ripetersi (default 0)
//     weight,        // peso di selezione (default 1)
//     condition(ctx),// opz. funzione → bool. ctx = { knight, world, meta }
//     tone,          // autoriale: 'drammatico'|'contemplativo'|'ironico'|'brutale'|'poetico'|'neutro'
//     portata,       // autoriale: 'marginale'|'notevole'|'svolta'
//     title, text,
//     options: [Option]    // ≥ 2 scelte (linea guida)
//   }
// Option = { text, prereq(ctx), prereqLabel, effects:[Effect], reply }
// Effetto tempo: { type:'tempo', minuti:N } (azioni di persona nelle Scene) o { type:'tempo', passi:N } (Carta).
// Campi facoltativi dell'evento per le porte delle Scene (G1): aperto(ctx) → bool e chiuso (testo se è chiuso);
// text può essere una funzione(ctx) → stringa.
// Effect = function(ctx) | { type:'forza'|'volonta'|'salute'|'onore'|'oro'|
//                                 'tempo'|'log'|'reputazione'|'rivela'|
//                                 'deadlineAdd'|'deadlineDone'|'news'|'combat', ... }
//
// Effetto combat: { type:'combat', enemy, terrain?, onWin:[Effect],
//                   onFlee:[Effect], onSurrender:[Effect], onDefeat:[Effect],
//                   onDeath:[Effect], onStallo?:[Effect] }
//   enemy: id stringa del catalogo (js/data/enemies.js) o oggetto nemico.
//   Rami esito: onWin (vittoria), onFlee (fuga), onSurrender (resa),
//   onDefeat (sconfitta = battuto ma vivo), onDeath (morte = Salute 0),
//   onStallo (default → onFlee). Se il contesto ha combatti(eff, terrain) (il motore
//   3D lo passa in applyEffects, G1 passo 4), l'effetto lo chiama e si ferma lì: il
//   riquadro di combattimento si gioca e il ramo dell'esito si applica al ritorno
//   (Events.ramoCombattimento). Senza (prove in Node) risolve in automatico
//   (Combat.resolveAuto) come prima.

const Events = {
  registry: [],
  seenIds: new Set(),
  lastSeenAtPasso: {},      // id → passiTotali ultima volta visto (per cooldown)
  seenInLuceKey: {},        // id → "era.luce" ultima volta visto (per oncePerLuce)
  deadlines: [],            // [{ id, scadePasso, onExpire, label }]

  // Probabilità per Passo che un evento viaggio si attivi.
  TRAVEL_PROB_PER_STEP: 0.04,

  register(ev) { this.registry.push(ev); },

  // Ritorna un evento del catalogo per id (o null). Usato per aprire eventi
  // specifici fuori dal pescaggio pesato (es. hub del garzone in Veglia).
  getById(id) { return this.registry.find(ev => ev.id === id) || null; },

  reset() {
    this.seenIds = new Set();
    this.lastSeenAtPasso = {};
    this.seenInLuceKey = {};
    this.deadlines = [];
    this.ristori = {};
    this.bottino = { giorno: -1, oro: 0 };
    if (typeof News !== 'undefined' && News.reset) News.reset();
  },

  // ─── Ristori gratuiti (decisione dell'utente, 12/12/2026: niente Forza o Salute gratis a raffica) ─────────────────
  // Una scelta gratuita che ridà Forza o Salute (bere alla fonte, un sorso d'acqua alle case…) si usa al massimo una
  // volta per ora canonica in tutto il luogo (non per porta: non si gira di porta in porta); l'ospitalità con un pasto o
  // un letto in una casa (opzione con `ristoro: 'giorno'`) una volta al giorno per casa; altri limiti a giorni (la
  // grotta frugata) con un numero di giorni. Registro unico: chiave → istante (Passi assoluti) dell'ultimo uso; si salva.
  // Le scelte: `ristoro: 'ora' | 'giorno' | false` le dichiara; senza, è 'ora' ogni scelta con effetti scritti che danno
  // Forza o Salute senza costare oro e senza essere un lavoro (`ore`). Lo applica main.js alle porte (mostraEvento).
  ristori: {},
  tipoRistoro(o) {
    if (!o) return null;
    if (o.ristoro !== undefined) return o.ristoro || null;
    if (o.ore || !Array.isArray(o.effects)) return null;
    const dati = o.effects.filter(e => e && typeof e === 'object');
    const da = dati.some(e => (e.type === 'forza' || e.type === 'salute') && e.delta > 0);
    const costa = dati.some(e => e.type === 'oro' && e.delta < 0);
    return da && !costa ? 'ora' : null;
  },
  _finestra(periodo, t) {
    const n = (typeof CALENDAR !== 'undefined' && CALENDAR.PASSI_PER_GIORNO) || 8;
    return periodo === 'ora' ? Math.floor(t + 1e-9) : Math.floor((t + 1e-9) / n);
  },
  /** Il ristoro `chiave` è già stato usato nel `periodo` ('ora', 'giorno', o un numero di giorni) che contiene `adesso`? */
  ristoroUsato(chiave, periodo, adesso) {
    const t = this.ristori[chiave];
    if (t == null) return false;
    if (typeof periodo === 'number') {
      const n = (typeof CALENDAR !== 'undefined' && CALENDAR.PASSI_PER_GIORNO) || 8;
      return adesso - t < periodo * n;
    }
    return this._finestra(periodo, t) === this._finestra(periodo, adesso);
  },
  /** Segna l'uso del ristoro `chiave` adesso; toglie le voci vecchie di oltre 30 giorni. */
  segnaRistoro(chiave, adesso) {
    const n = (typeof CALENDAR !== 'undefined' && CALENDAR.PASSI_PER_GIORNO) || 8;
    for (const k of Object.keys(this.ristori)) if (adesso - this.ristori[k] > 30 * n) delete this.ristori[k];
    this.ristori[chiave] = adesso;
  },
  // ─── Oro trovato vagando (cardine, 14/12/2026): tetto per giorno, 2 nella Veglia e 6 dopo l'investitura ──────────
  // Gli eventi fuori dai luoghi (scena) e lo stato del giorno dei piccoli luoghi (sosta) si pescano solo se l'oro che
  // possono dare (oroMassimo: effetti scritti, rami di _ecCaso, esiti degli scontri) sta nel tetto di oggi; mostrato
  // un evento, il suo massimo si segna nel bottino del giorno. Così i testi restano veri e l'investitura non accelera.
  TETTO_VAGARE: { veglia: 2, dopo: 6 },
  bottino: { giorno: -1, oro: 0 },
  oroMassimo(ev) {
    let m = 0;
    const effetti = (lista) => {
      let t = 0, rami = 0;
      for (const e of lista || []) {
        if (!e) continue;
        if (typeof e === 'function') { if (e.rami) rami = Math.max(rami, ...e.rami.map(r => effetti(r && r.effects))); continue; }
        if (e.type === 'oro' && e.delta > 0) t += e.delta;
        if (e.type === 'combat') rami = Math.max(rami, ...['onWin', 'onFlee', 'onSurrender', 'onDefeat', 'onStallo'].map(k => effetti(e[k])));
      }
      return t + rami;
    };
    for (const o of (ev && ev.options) || []) m = Math.max(m, effetti(o.effects));
    return m;
  },
  /** Si può mostrare `ev` oggi (giorno di gioco) col tetto `tetto`? */
  puoTrovare(ev, giorno, tetto) {
    const usato = this.bottino.giorno === giorno ? this.bottino.oro : 0;
    return usato + this.oroMassimo(ev) <= tetto;
  },
  segnaBottino(ev, giorno) {
    if (this.bottino.giorno !== giorno) this.bottino = { giorno, oro: 0 };
    this.bottino.oro += this.oroMassimo(ev);
  },
  ETICHETTE_RISTORO: { ora: '(già fatto in quest\'ora)', giorno: '(già fatto oggi)' },

  _ctx(extra) {
    return Object.assign({
      knight: Knight,
      world:  (typeof World !== 'undefined') ? World : null,          // World 2D rimosso in M0
      meta:   (typeof GameScreen !== 'undefined') ? GameScreen.meta : null,
    }, extra || {});
  },

  // ─── Helper di check (esposti per uso nei prereq) ────────────────────────
  rep(ctx, id) {
    const r = ctx.knight.reputazione.find(x => x.id === id);
    return r ? r.val : 0;
  },
  repCheck(ctx, id, op, val) {
    const v = this.rep(ctx, id);
    switch (op) {
      case '>=': return v >= val; case '<=': return v <= val;
      case '>':  return v >  val; case '<':  return v <  val;
      case '==': return v === val;
    }
    return false;
  },
  onoreCheck(ctx, op, val) {
    const v = ctx.knight.onore;
    switch (op) {
      case '>=': return v >= val; case '<=': return v <= val;
      case '>':  return v >  val; case '<':  return v <  val;
      case '==': return v === val;
    }
    return false;
  },
  tieneEquip(ctx, slot, name) {
    return ctx.knight.equip && ctx.knight.equip[slot] === name;
  },

  // ─── Filtri di selezione ─────────────────────────────────────────────────
  _passesIf(ev, ctx) {
    const cond = ev.if;
    if (!cond) return true;
    if (cond.repMin && this.rep(ctx, cond.repMin.id) <  cond.repMin.val) return false;
    if (cond.repMax && this.rep(ctx, cond.repMax.id) >  cond.repMax.val) return false;
    if (cond.onoreMin != null && ctx.knight.onore <  cond.onoreMin) return false;
    if (cond.onoreMax != null && ctx.knight.onore >  cond.onoreMax) return false;
    if (cond.titolo && ctx.knight.titolo !== cond.titolo) return false;
    return true;
  },

  _passesRepeat(ev) {
    if (ev.once && this.seenIds.has(ev.id)) return false;
    if (ev.oncePerLuce && typeof Calendar !== 'undefined') {
      const key = Calendar.era + '.' + Calendar.luce;
      if (this.seenInLuceKey[ev.id] === key) return false;
    }
    if (ev.cooldown && typeof Calendar !== 'undefined') {
      const last = this.lastSeenAtPasso[ev.id];
      if (last != null && (Calendar.passiTotali - last) < ev.cooldown) return false;
    }
    return true;
  },

  _pick(filterFn, extra) {
    const ctx = this._ctx(extra);
    const pool = [];
    let total = 0;
    for (const ev of this.registry) {
      if (!filterFn(ev)) continue;
      if (!this._passesRepeat(ev)) continue;
      if (!this._passesIf(ev, ctx)) continue;
      if (ev.condition && !ev.condition(ctx)) continue;
      const w = ev.weight || 1;
      pool.push({ ev, w });
      total += w;
    }
    if (!pool.length) return null;
    let r = Math.random() * total;
    for (const p of pool) { r -= p.w; if (r <= 0) return p.ev; }
    return pool[pool.length - 1].ev;
  },

  // ─── Trigger pubblici ────────────────────────────────────────────────────
  rollTravel(biome) {
    if (Math.random() >= this.TRAVEL_PROB_PER_STEP) return null;
    return this._pick(ev =>
      ev.kind === 'travel' &&
      (!ev.where || !ev.where.biomes || ev.where.biomes.includes(biome))
    );
  },

  // Compat S3 + nuovo: pickLocation può ricevere structureType solo (vecchio
  // catalogo con where=string) oppure essere chiamato come pickArea via il
  // wrapper sotto.
  pickLocation(structureType, structure) {
    return this._pick(ev =>
      ev.kind === 'location' &&
      (ev.where === structureType ||
       (ev.where && ev.where.struttura === structureType && !ev.where.area)),
      { structure });
  },

  // Layout L1 (futuro): pesca eventi per AREA specifica di una struttura.
  // Cerca prima namespace per-area (struttura+area), poi cade su namespace
  // per-edificio condiviso se l'area è etichettata come edificio.
  pickArea(structureType, areaKey, structure) {
    const byArea = this._pick(ev =>
      ev.kind === 'location' && ev.where &&
      ev.where.struttura === structureType && ev.where.area === areaKey,
      { structure, area: areaKey });
    if (byArea) return byArea;
    return this._pick(ev =>
      ev.kind === 'location' && ev.where && ev.where.edificio === areaKey,
      { structure, area: areaKey });
  },

  pickPOI(special) {
    return this._pick(ev =>
      ev.kind === 'poi' &&
      (ev.where === special.kind ||
       (ev.where && ev.where.kind === special.kind)),
      { poi: special });
  },

  // Marca evento visto al momento di chiusura della Carta.
  markSeen(ev) {
    if (!ev) return;
    if (ev.once) this.seenIds.add(ev.id);
    if (typeof Calendar !== 'undefined') {
      this.lastSeenAtPasso[ev.id] = Calendar.passiTotali;
      if (ev.oncePerLuce) {
        this.seenInLuceKey[ev.id] = Calendar.era + '.' + Calendar.luce;
      }
    }
  },

  // ─── Applicazione effetti ────────────────────────────────────────────────
  applyEffects(effects, ctxExtra) {
    const ctx = this._ctx(ctxExtra);
    const logs = [];
    ctx.log = (m) => logs.push(m);
    for (const eff of (effects || [])) {
      if (typeof eff === 'function') { eff(ctx); continue; }
      this._applyDescEffect(eff, ctx);
    }
    return logs;
  },

  _applyDescEffect(eff, ctx) {
    switch (eff.type) {
      case 'forza':   Knight.forza.cur   = clamp(Knight.forza.cur   + eff.delta, 0, Knight.forza.max);   break;
      case 'volonta': Knight.volonta.cur = clamp(Knight.volonta.cur + eff.delta, 0, Knight.volonta.max); break;
      case 'salute':  Knight.salute.cur  = clamp(Knight.salute.cur  + eff.delta, 0, Knight.salute.max);  break;
      case 'onore':   Knight.modificaOnore(eff.delta); break;
      case 'oro':     Knight.oro = Math.max(0, Knight.oro + eff.delta); break;
      case 'tempo':
        // { minuti } nelle Scene 3D (azioni di persona, GDD §3); { passi } per il viaggio sulla Carta.
        if (typeof Calendar !== 'undefined') {
          if (eff.minuti != null) Calendar.avanzaMinuti(eff.minuti);
          else Calendar.avanza(eff.passi || 1);
          this.tickDeadlines();
        }
        break;
      case 'log':     ctx.log(eff.text); break;
      // Passare un corso d'acqua: nella Scena il cavaliere va sulla sponda opposta (js/3d/main.js); altrove nulla.
      case 'attraversa': if (typeof ctx.attraversa === 'function') ctx.attraversa(eff); break;
      case 'reputazione':
        Knight.cambiaRep(eff.id, eff.delta, eff.nome);
        break;
      case 'rivela': {
        if (typeof World !== 'undefined' && World.revealArea) {
          const lvl = (eff.livello != null) ? eff.livello
            : (World.FOG ? World.FOG.INTRAVISTO : 1);
          World.revealArea(eff.x | 0, eff.y | 0, eff.raggio | 0 || 2, lvl);
        }
        break;
      }
      case 'deadlineAdd':
        this.addDeadline(eff.id, eff.passi || 60, eff.onExpire || [], eff.label || eff.id);
        break;
      case 'deadlineDone':
        this.completeDeadline(eff.id);
        break;
      case 'news':
        if (typeof News !== 'undefined' && News.emit) {
          News.emit(eff, (eff.knownNow !== false));
        }
        break;
      case 'combat': {
        if (typeof Combat === 'undefined' || !eff.enemy) break;
        // Nel gioco: il riquadro di combattimento (il chiamante applica il ramo al ritorno).
        if (typeof ctx.combatti === 'function') { ctx.combatti(eff, eff.terrain); break; }
        // Senza riquadro (prove in Node): risoluzione automatica.
        // Terreno: esplicito nell'effetto, altrimenti il bioma del tile corrente
        // (così le affinità di terreno del nemico si attivano da sole).
        let terrain = eff.terrain;
        if (terrain == null && typeof World !== 'undefined' && World.biomeAt
            && typeof GameScreen !== 'undefined' && GameScreen.knightPos) {
          terrain = World.biomeAt(GameScreen.knightPos.x, GameScreen.knightPos.y);
        }
        const res = Combat.resolveAuto({
          enemy:   eff.enemy,
          terrain: terrain,
          knight:  Knight,
        });
        for (const line of res.cronaca) ctx.log(line);
        ctx.log(`Esito scontro: ${res.esito}.`);
        const ramo = this.ramoCombattimento(eff, res.esito);
        if (ramo) this.applyEffects(ramo).forEach(m => ctx.log(m));
        break;
      }
    }
  },

  /** Effetti del ramo di un effetto combat per un esito (vittoria, fuga, resa, sconfitta, morte, stallo). */
  ramoCombattimento(eff, esito) {
    return ({
      vittoria:  eff.onWin,
      fuga:      eff.onFlee,
      resa:      eff.onSurrender,
      sconfitta: eff.onDefeat,        // battuto ma vivo: conseguenza scelta dall'evento
      morte:     eff.onDeath,         // Salute a 0: game over (nella Veglia: svenimento, vedi main.js)
      stallo:    eff.onStallo || eff.onFlee,
    })[esito] || null;
  },

  // ─── Scadenze ────────────────────────────────────────────────────────────
  addDeadline(id, passi, onExpire, label) {
    if (typeof Calendar === 'undefined') return;
    const scadePasso = Calendar.passiTotali + (passi | 0);
    const idx = this.deadlines.findIndex(d => d.id === id);
    const entry = { id, scadePasso, onExpire, label };
    if (idx >= 0) this.deadlines[idx] = entry; else this.deadlines.push(entry);
  },
  completeDeadline(id) {
    this.deadlines = this.deadlines.filter(d => d.id !== id);
  },
  tickDeadlines() {
    if (typeof Calendar === 'undefined' || !this.deadlines.length) return;
    const now = Calendar.passiTotali;
    const stillActive = [];
    for (const d of this.deadlines) {
      if (now >= d.scadePasso) {
        this.applyEffects(d.onExpire);
      } else {
        stillActive.push(d);
      }
    }
    this.deadlines = stillActive;
  },

  // ─── Validazione catalogo (debug) ────────────────────────────────────────
  // Chiamabile a mano da console: Events.validate(). Logga warning, non blocca.
  validate() {
    const seen = new Set();
    const warns = [];
    const validTypes = new Set([
      'forza','volonta','salute','onore','oro','tempo','log',
      'reputazione','rivela','deadlineAdd','deadlineDone','news','combat',
    ]);
    const enemyIds = (typeof Enemies !== 'undefined' && Enemies.catalog)
      ? new Set(Object.keys(Enemies.catalog)) : null;
    // Valida ricorsivamente una lista di effetti (entra nei rami combat).
    const checkEffects = (effects, evId) => {
      for (const eff of (effects || [])) {
        if (typeof eff === 'function') continue;
        if (!validTypes.has(eff.type)) warns.push(`${evId}: effetto type sconosciuto "${eff.type}"`);
        if (eff.type === 'reputazione' && !/^casata\./.test(eff.id)) warns.push(`${evId}: reputazione di una fazione che non esiste più "${eff.id}"`);
        if (eff.type === 'combat') {
          if (enemyIds && typeof eff.enemy === 'string' && !enemyIds.has(eff.enemy)) {
            warns.push(`${evId}: nemico sconosciuto "${eff.enemy}"`);
          }
          for (const ramo of ['onWin','onFlee','onSurrender','onDefeat','onDeath','onStallo']) {
            checkEffects(eff[ramo], evId);
          }
        }
      }
    };
    for (const ev of this.registry) {
      if (!ev.id) { warns.push('evento senza id'); continue; }
      if (seen.has(ev.id)) warns.push(`id duplicato: ${ev.id}`);
      seen.add(ev.id);
      if (!ev.options || ev.options.length < 2) warns.push(`${ev.id}: opzioni < 2`);
      for (const opt of (ev.options || [])) {
        checkEffects(opt.effects, ev.id);
      }
    }
    if (warns.length) console.warn('Events.validate:', warns);
    else console.info('Events.validate: catalogo ok (' + this.registry.length + ' eventi)');
    return warns;
  },

  // ─── Save / load ─────────────────────────────────────────────────────────
  toJSON() {
    return {
      seen: [...this.seenIds],
      lastSeen: this.lastSeenAtPasso,
      seenInLuce: this.seenInLuceKey,
      deadlines: this.deadlines,
      ristori: this.ristori,
      bottino: this.bottino,
    };
  },
  fromJSON(data) {
    if (!data) data = {};
    this.seenIds = new Set(Array.isArray(data.seen) ? data.seen : []);
    this.lastSeenAtPasso = data.lastSeen || {};
    this.seenInLuceKey   = data.seenInLuce || {};
    this.deadlines       = Array.isArray(data.deadlines) ? data.deadlines : [];
    this.ristori         = data.ristori && typeof data.ristori === 'object' ? data.ristori : {};
    this.bottino         = data.bottino && typeof data.bottino === 'object' ? data.bottino : { giorno: -1, oro: 0 };
  },
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
