// Knight Dawn — Sistema degli incarichi (motore). Script classico senza grafica né DOM: i moduli 3D lo leggono come
// globale `Incarichi`, le prove in Node lo caricano con gli altri script di `js/` (tools/verifica_incarichi.js).
// Il CATALOGO sta in js/data/incarichi.js; il progetto dei contenuti in docs/MISSIONI.md (anticipazioni).
//
// Principi [decisi con l'utente, 29/11/2026]: più incarichi aperti insieme, scelti dal cavaliere; offerte che cambiano
// nel tempo e da luogo a luogo, più ricche e più rischiose lontano dal borgo di partenza; rischio e profilo della
// ricompensa visibili prima di accettare; passi in ordine libero e fatti che un incarico lascia nel mondo e un altro
// usa; rinuncia con un costo; committenti rivali. Nella Veglia incarichi più semplici, tutti nel borgo di partenza.
//
// Definizione:
//   { id, fase: 'veglia'|'errante', titolo, rischio: 1–5,
//     committente: 'casata' | null,      // 'casata': la casata del luogo dell'offerta (reputazione e rivali)
//     offerta: { dove: { porta, luogo, oltre, entro }, chi, testo, accetta, rifiuta, voce, durata, prob },
//        porta: ruolo della porta (RUOLI_PORTA); luogo: 'partenza' (predefinito) | 'borgo' | 'villaggio' | 'ovunque';
//        oltre / entro: m dal borgo di partenza; durata: giorni di una finestra d'offerta (predefinito 3);
//        prob: probabilità che l'offerta ci sia in una finestra, per luogo (predefinito 1)
//     perLuogo: false,                   // true: si può avere una volta per luogo (altrimenti una volta per partita)
//     esclude: [id],                     // non si offre mentre uno di questi è aperto
//     requisiti(ctx) → bool,
//     scadenza: minuti,                  // dall'accettazione; scaduto = fallito
//     inizio: 'tappa' | ['tappa', …],    // tappe aperte all'accettazione
//     tappe: { id: { dove, ore, attende: [tappa], proposito, titolo, testo, opzioni: [Scelta] } },
//     ricompensa, fallimento, rinuncia: { oro, onore, esperienza, oggetto, rep: { committente, rivale }, fatto, testo },
//   }
// dove:  { porta: ruolo, luogo: 'origine' (predefinito) | 'partenza' }   porta del luogo dell'offerta (o di partenza)
//        { sito: [tipi], entro, max } il sito più vicino al luogo dell'offerta fra i tipi (il primo che ne ha uno entro
//                                   `entro` m), legato all'accettazione; oltre `max` m l'incarico lì non si offre
//        { sito, …, servizio: ruolo } solo i siti con quella porta (Incarichi.serviziSito); con `preferito: true` se
//                                   non ce n'è va bene un sito qualsiasi (legame.senzaServizio: i testi lo dicono)
//        { sito, …, facoltativa: true, alternativa: true }: una di più mete alternative; l'incarico si offre se ce n'è
//                                   almeno una (offribile)
//        { sito, …, facoltativa: true }
//                                   se non c'è (o è oltre max, o lontana per i primi incarichi) la tappa non si apre
//                                   e l'incarico si offre lo stesso (una delle mete alternative)
// tappa.chiude: [tid]: giocando questa tappa le altre elencate si chiudono; tappa.nascosta: non compare nei Propositi
//        { fuori: true, oltre }     ovunque fuori dai luoghi abitati, oltre `oltre` m dal luogo dell'offerta;
//                                   con `fiume: true` solo con un fiume da guadare a pochi passi (pos.fiume)
//        { qui: true }              subito dopo la scelta che la apre, nello stesso posto
//        { carro: { min, max, entro } } un carro sulla strada entro `entro` m dal cavaliere (predefinito CARRO_VICINO),
//                                   con una meta fra min e max m di strada (carri3d.js, carri.vicini): la tappa lega
//                                   quel carro (ist.carro)
//        { scorta: true }           accompagnare il carro legato: nessuna carta; il motore 3D segnala gli esiti
//                                   (Incarichi.segnala / scortaTick) e la tappa va a `esiti[nome]`: arrivato, sparito,
//                                   abbandonato (il cavaliere si è allontanato), agguato (una volta, a metà strada,
//                                   con probabilità `agguato`), ricomincia (il carro non c'è più dopo un salvataggio)
//        { scorta: true, insegui: true, vicino } inseguire il carro legato: esiti raggiunto (entro `vicino` m, 30),
//                                   arrivato e sparito (è scappato), abbandonato (oltre `lontano` m), ricomincia
//        { covo: true, entro }      il covo del cavaliere più vicino (Seguito.coviLista, G5), entro `entro` m: senza
//                                   covi l'incarico non si offre; si arriva come a un sito
//        { approdo: true, entro }   il capo di una tratta d'acqua più vicino (carta.traghetti, ctx.trovaApprodo): senza
//                                   approdi entro `entro` m l'incarico non si offre; si arriva come a un sito
//        { approdo: 'altra' }       l'altra riva della stessa tratta (ci si va con «Imbarcati», il passaggio di G2)
//        { scorta: true, corteo: true, lontano } scortare il corteo del committente (offerta.corteo): nessun carro da
//                                   cercare, il motore 3D lo fa partire (carri.parti, chiave ist.carro); esiti come la
//                                   scorta, senza «ricomincia» (il corteo rinasce da sé dopo un caricamento); con
//                                   `tratto` (m) sulla tappa: esito 'tratto' dopo quei metri, l'agguato a metà
// ore:   'giorno' (Prima–Nona) | 'mezzogiorno' (Sesta e Nona) | 'sera' (da Vespri) | 'notte' (da Compieta): la tappa si apre solo allora
// attende: la tappa è aperta ma si gioca solo quando le tappe elencate sono fatte (passi in ordine libero)
// persona: { ruolo, nome, veste? } (solo con dove.sito): alla meta c'è qualcuno che aspetta (decisione dell'utente, 18/12/2026).
//          Nella Scena la tappa non si apre da sola arrivando: compare la persona (main.js, personeTappe) e si apre
//          parlandole. Sulla Carta (viaggio, eventoDiViaggio: pos senza `persone`) si apre arrivando, come le altre.
// Scelta = { text, prereq(ctx), prereqLabel, serveFatto, minuti, effects, racconto, reply, fatto,
//            vai: 'tappa' | ['tappa', …] | 'chiusa' (tappa fatta, nessuna nuova) | 'riuscito' | 'fallito',
//            ricompensa (per questa fine; oltre a oro, onore, esperienza, fatto, rep, oggetto: insegna = punti di
//              crescita all'apprendista (Seguito.insegna), covo = { struttura?, cassa? } al covo della tappa covo
//              (Seguito.donaAlCovo)),
//            caso: [{ p, vai, reply, ricompensa }] | combat: { enemy, vittoria, sconfitta, fuga, resa, stallo, morte, altrimenti } }
//   serveFatto: la scelta compare solo se il fatto è noto (lasciato da un altro incarico o evento); fatto: lo lascia.
// Testi: {casata} e {rivale} diventano i nomi della casata committente e della sua rivale; {alleato} quello dell'alleata.
// Lotto 8, offerta.corteo = { entro } (committente 'casata'): il corteo del signore va dal luogo a un altro luogo della
//   stessa casata entro `entro` m, collegato da strade da carro (ctx.luoghiDi(id) → [{ id: 'l<n>', x, z }],
//   ctx.corteoPossibile(da, a) → bool); senza, l'incarico non si offre. {metaCorteo} = nome della meta (ctx.nomeLuogo).
// Lotto 8, offerta.alleato = { entro } (committente 'casata'; sede dell'alleata entro `entro` m): l'incarico si offre solo se la casata del luogo ha un'alleata con la
//   sede raggiungibile (ctx.alleatiDi(id) → [id], ctx.sedeDi(id) → { id: 'l<n>', x, z }; la più vicina); una tappa
//   dove: { porta, luogo: 'alleato' } si gioca a quella porta della sede dell'alleata.
//
// Esperienza (docs/EARLY_GAME.md §2): decisa ma non ancora in codice. Le ricompense la portano già; il motore la passa a
// Knight.aggiungiEsperienza(punti, chiave) se esiste, altrimenti la mette da parte in `espInAttesa` (nel salvataggio).
//
// Contesto (ctx, dal motore 3D o dalla verifica): knight, storia, luogo { id, x, z, tipo: 'borgo'|'villaggio',
// partenza, dalPartenza } (il luogo della porta), trovaSito(tipi, entro, da) → { x, z, tipo } | null,
// casataDi(x, z) → { id, nome } | null, rivaleDi(id) → { id, nome } | null, nomeCasata(id) → stringa, log(testo).

const Incarichi = {
  catalogo: {},
  attivi: [],      // [{ id, aperte, fatte, origine, committente, rivale, inizio, scade, legami, dentro }]
  chiusi: [],      // [{ id, esito: 'riuscito'|'fallito'|'scaduto'|'rinunciato', luogo, quando }]
  annunciati: [],  // chiavi «id@luogo» delle offerte già annunciate negli avvisi
  fatti: [],       // fatti del mondo lasciati dagli incarichi
  espInAttesa: 0,

  ESITI_SCONTRO: ['vittoria', 'sconfitta', 'fuga', 'resa', 'stallo', 'morte'],
  RUOLI_PORTA: ['stalla', 'taverna', 'mercato', 'saladarmi', 'commissioni', 'cappella', 'guaritore', 'palazzo', 'mulino'],
  // Limiti per un incarico intero, su qualunque strada (verificati in Node). Dopo l'investitura oro ed Esperienza
  // crescono col rischio: più rischio, più paga.
  LIMITI: {
    veglia: () => ({ oro: 8, onore: 1, esperienza: 10, rep: 1 }),   // oro 8: incarichi della Veglia a 4–8 (08/12/2026; era 5)
    errante: (rischio) => ({ oro: 8 * rischio, onore: 2, esperienza: 6 * rischio, rep: 3 }),
  },
  RINUNCIA: { rep: { committente: -1 } },
  GENERI: ['azione', 'consiglio', 'mediazione', 'addestramento', 'covo'],   // def.genere (assente: azione), per l'età (G6)
  STIMA_GUERRA: 2,        // REPUTAZIONE.azioni.difesa (fazioni.js): combattere per una casata nella sua guerra  // costo predefinito della rinuncia (in più: Onore −1 dal rischio 3)
  OFFERTE_PER_LUOGO: 3,
  RAGGIO_ARRIVO: 70,
  MARGINE_ARRIVO: 30,     // m oltre il raggio del sito (legame.raggio): entrando nel luogo la tappa si apre
  RAGGIO_USCITA: 140,
  PERSONA_VICINO: 220,    // m: entro questa distanza dalla meta la persona della tappa compare nella Scena
  RIPRESA_FUORI: 500,
  CARRO_VICINO: 80,       // m: un carro più vicino di così si lega a una tappa «carro» (salvo `entro`)     // m: una tappa «fuori» lasciata con «Non ora» si ripropone dopo questo cammino
  MINUTI_GIORNO: 24 * 60,
  // I primi incarichi di una Storia (richiesta dell'utente, 07/12/2026: «il primo incarico mandava a 3 ore di cammino»):
  // tutti quelli della Veglia e i primi `errante` dopo l'investitura mandano a mete entro `entro` m in linea d'aria dal
  // luogo dell'offerta (main.js cammino(): 8000 m ≈ «2 ore di cammino»). Senza una meta così vicina l'incarico non si
  // offre; un carro da seguire non va oltre `entro` m di strada.
  PRIMI: { errante: 3, entro: 8000 },
  PANIERE_GARZONE: 3,     // incarichi della Veglia per il garzone (senza `scudiero`) in ogni paniere, almeno
  PANIERE_DUE: 0.25,       // probabilità che una porta della Veglia (con più di 2 incarichi) ne abbia 2 nel paniere [DA TARARE]

  rng: Math.random,

  registra(def) { this.catalogo[def.id] = def; },
  def(id) { return this.catalogo[id] || null; },
  // Seme del paniere della Veglia (cardine, 21/12/2026): pescato a caso alla nascita di ogni partita e salvato con lei, così
  // due Storie sullo stesso mondo hanno panieri diversi; nei salvataggi di prima manca e vale il seme del mondo.
  semePaniere: null,
  reset() { this.attivi = []; this.chiusi = []; this.annunciati = []; this.fatti = []; this.espInAttesa = 0; this.spunti = [];
    this.semePaniere = Math.floor(Math.random() * 2147483647); },
  /** Il seme del paniere di questa partita: il suo, o (salvataggi di prima) quello del mondo `semeMondo`. */
  semeDelPaniere(semeMondo) { return this.semePaniere != null ? this.semePaniere : semeMondo; },
  sa(fatto) { return this.fatti.includes(fatto); },
  impara(fatto) { if (fatto && !this.sa(fatto)) this.fatti.push(fatto); },

  // ─── Tempo e fase ──────────────────────────────────────────────────────────
  minutiOra() {
    if (typeof Calendar === 'undefined') return 0;
    return (Calendar.passiTotali + Calendar.frazione) * CALENDAR.SECONDI_PER_PASSO / 60;
  },
  fase(ctx) {
    if (ctx && ctx.storia === false) return null;
    return (typeof Calendar !== 'undefined' && Calendar.inVeglia) ? 'veglia' : 'errante';
  },
  oraVa(ore) {
    if (!ore || typeof Calendar === 'undefined') return true;
    const i = Calendar.indiceNelGiorno();
    return ore === 'giorno' ? i <= 3 : ore === 'mezzogiorno' ? i === 2 || i === 3 : ore === 'sera' ? i >= 4 : ore === 'notte' ? i >= 5 : true;
  },
  _caso(chiave) {
    let h = 2166136261;
    for (let i = 0; i < chiave.length; i++) { h ^= chiave.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 1000003) / 1000003;
  },

  // ─── Testi ─────────────────────────────────────────────────────────────────
  /** Sostituisce {casata} e {rivale}. `chi` = { committente, rivale } (istanza o offerta). */
  testo(s, chi) {
    if (typeof s === 'function') s = s(chi);             // un testo che segue il posto (ist.acqua: il guado davanti)
    if (typeof s !== 'string') return s;
    const n = chi && chi.notizia;
    return s.replace(/\{casata\}/g, (chi && chi.committente && chi.committente.nome) || 'il signore')
      .replace(/\{rivale\}/g, (chi && chi.rivale && chi.rivale.nome) || 'i loro nemici')
      .replace(/\{alleato\}/g, (chi && chi.alleato && chi.alleato.nome) || 'gli alleati')
      .replace(/\{metaCorteo\}/g, (chi && chi.corteo && chi.corteo.a && chi.corteo.a.nome) || 'l\'altro castello')
      .replace(/\{luogoNotizia\}/g, (n && n.nomeLuogo) || 'laggiù');
  },
  /** Committente e rivale per un'offerta in questo luogo. */
  chiPer(def, ctx) {
    const notizia = def.offerta && def.offerta.notizia ? this._notiziaPer(def, ctx) : null;
    if (def.committente !== 'casata' || !ctx || !ctx.luogo || !ctx.casataDi) return { committente: null, rivale: null, notizia };
    const c = ctx.casataDi(ctx.luogo.x, ctx.luogo.z);
    // G4, offerta.guerra: la casata del luogo dev'essere in guerra (ctx.guerraDi(id) → { id, contro } o null); la
    // rivale dell'incarico è il nemico di quella guerra.
    if (def.offerta && def.offerta.guerra) {
      const g = c && ctx.guerraDi ? ctx.guerraDi(c.id) : null;
      const nemico = g ? { id: g.contro, nome: ctx.nomeCasata ? ctx.nomeCasata(g.contro) : g.contro } : null;
      return { committente: g ? c : null, rivale: nemico, notizia, guerra: g ? g.id : null };
    }
    const rivale = (c && ctx.rivaleDi && ctx.rivaleDi(c.id)) || null;
    if (def.offerta && def.offerta.alleato) return { committente: c || null, rivale, notizia, alleato: c ? this._alleatoPer(c, ctx, def.offerta.alleato.entro) : null };
    if (def.offerta && def.offerta.corteo) return { committente: c || null, rivale, notizia, corteo: c ? this._cortePer(c, ctx, def.offerta.corteo.entro) : null };
    return { committente: c || null, rivale, notizia };
  },
  /** Lotto 8: il corteo della casata `c` dal luogo al suo luogo più vicino entro `entro` m su strade da carro, o null. */
  _cortePer(c, ctx, entro) {
    const luogo = ctx.luogo;
    if (!ctx.luoghiDi || !ctx.corteoPossibile || !luogo) return null;
    const cand = (ctx.luoghiDi(c.id) || []).filter(l => l.id !== luogo.id)
      .map(l => ({ l, d: Math.hypot(l.x - luogo.x, l.z - luogo.z) })).filter(q => entro == null || q.d <= entro)
      .sort((a, b) => a.d - b.d);
    for (const { l } of cand) {
      if (!ctx.corteoPossibile(luogo, l)) continue;
      return { da: { id: luogo.id, x: luogo.x, z: luogo.z },
        a: { id: l.id, x: l.x, z: l.z, nome: (ctx.nomeLuogo && ctx.nomeLuogo(l.id)) || null }, casata: c.id };
    }
    return null;
  },
  /** Lotto 8: l'alleata della casata `c` con la sede raggiungibile più vicina al luogo → { id, nome, sede } o null. */
  _alleatoPer(c, ctx, entro) {
    if (!ctx.alleatiDi || !ctx.sedeDi) return null;
    const luogo = ctx.luogo;
    let meglio = null, dm = Infinity;
    for (const id of ctx.alleatiDi(c.id) || []) {
      const sede = ctx.sedeDi(id);
      if (!sede || sede.id === luogo.id) continue;
      if (ctx.raggiungibile && !ctx.raggiungibile(luogo, sede)) continue;
      const d = Math.hypot(sede.x - luogo.x, sede.z - luogo.z);
      if (entro != null && d > entro) continue;
      if (d < dm) { dm = d; meglio = { id, nome: ctx.nomeCasata ? ctx.nomeCasata(id) : id, sede: { id: sede.id, x: sede.x, z: sede.z } }; }
    }
    return meglio;
  },
  /**
   * G4: la notizia a cui si lega un'offerta (offerta.notizia = { tipi, entro, eta, casata: 'qui', voce }): il fatto più
   * recente fra quelli che si sanno nel luogo (ctx.notizie(idLuogo) → [{ fatto, certezza }], le più recenti prima), dei
   * tipi voluti («assedio» vale anche per «assedio.iniziato»), certo (o anche voce), entro `entro` m dal luogo, accaduto
   * da al più `eta` Passi, con la casata del luogo fra i protagonisti (casata: 'qui'), raggiungibile. → il fatto, o null.
   */
  _notiziaPer(def, ctx) {
    const n = def.offerta.notizia, luogo = ctx && ctx.luogo;
    if (!n || !luogo || !ctx.notizie) return null;
    const ora = this.minutiOra() * 60 / (typeof CALENDAR !== 'undefined' ? CALENDAR.SECONDI_PER_PASSO : 10800);
    const qui = n.casata === 'qui' && ctx.casataDi ? ctx.casataDi(luogo.x, luogo.z) : null;
    if (n.casata === 'qui' && !qui) return null;
    for (const q of ctx.notizie(luogo.id) || []) {
      const f = q.fatto;
      if (!f || (q.certezza !== 'certa' && !n.voce)) continue;
      if (!n.tipi.some(t => f.tipo === t || f.tipo.startsWith(t + '.'))) continue;
      if (n.eta != null && ora - f.passo > n.eta) continue;
      if (n.entro != null && Math.hypot(f.x - luogo.x, f.z - luogo.z) > n.entro) continue;
      if (qui && !(f.casate || []).includes(qui.id)) continue;
      if (ctx.raggiungibile && !ctx.raggiungibile(luogo, f)) continue;
      return f;
    }
    return null;
  },
  /** Profilo dell'offerta, scritto per la carta: rischio, paga, Onore, stima, tempo. */
  profilo(def, chi) {
    const r = def.ricompensa || {}, rischio = def.rischio || 1;
    const parti = ['Rischio ' + '●'.repeat(rischio) + '○'.repeat(5 - rischio)];
    const oro = r.oro || 0, base = def.fase === 'veglia' ? 3 : 4 * rischio;
    parti.push(oro <= 0 ? 'nessuna paga' : oro < base * 0.6 ? 'paga magra' : oro > base * 1.3 ? 'paga ricca' : 'paga onesta');
    if (r.onore > 0) parti.push('onore');
    if (r.rep && r.rep.committente > 0 && chi && chi.committente) parti.push('stima della ' + chi.committente.nome);
    if (r.rep && r.rep.rivale < 0 && chi && chi.rivale) parti.push('rancore della ' + chi.rivale.nome);
    return parti.join(' · ');
  },

  /** Il sito più vicino a `da` (escluso quello dove si è, entro 300 m) fra i tipi dati: il primo tipo che ne ha uno entro `entro` m, altrimenti il più vicino. */
  sitoVicino(siti, tipi, entro, da, va) {
    if (!da || !siti) return null;
    let riserva = null;
    for (const t of tipi) {
      let s = null, d = Infinity;
      for (const x of siti) if (x.tipo === t && (!va || va(x))) { const dx = Math.hypot(x.x - da.x, x.z - da.z); if (dx > 300 && dx < d) { d = dx; s = x; } }
      if (s && d <= (entro == null ? Infinity : entro)) return s;
      if (s && (!riserva || d < riserva.d)) riserva = { s, d };
    }
    return riserva ? riserva.s : null;
  },
  /**
   * Lotto 8: il capo d'approdo più vicino a `da` entro `entro` m (carta.traghetti: tratte { tipo, a, b } con i capi
   * { px, pz } sulla riva; `va(capo)` → raggiungibile). → { x, z, tipo: 'approdo', id: '<tratta>.<a|b>', passaggio,
   * altra: { x, z, tipo: 'approdo', id } } o null. I capi senza punto di riva (px) non contano.
   */
  approdoVicino(traghetti, entro, da, va) {
    if (!da || !traghetti) return null;
    let meglio = null, dm = Infinity;
    traghetti.forEach((t, i) => {
      for (const [k, capo, altro] of [['a', t.a, t.b], ['b', t.b, t.a]]) {
        if (!capo || capo.px == null || !altro || altro.px == null) continue;
        const d = Math.hypot(capo.px - da.x, capo.pz - da.z);
        if (d > (entro == null ? Infinity : entro) || d >= dm || (va && !va({ x: capo.px, z: capo.pz }))) continue;
        dm = d;
        meglio = { x: capo.px, z: capo.pz, tipo: 'approdo', id: i + '.' + k, passaggio: t.tipo,
          altra: { x: altro.px, z: altro.pz, tipo: 'approdo', id: i + '.' + (k === 'a' ? 'b' : 'a') } };
      }
    });
    return meglio;
  },
  _approdo(ctx, entro, da) { return ctx && ctx.trovaApprodo ? ctx.trovaApprodo(entro, da) : null; },

  // ─── Offerte ───────────────────────────────────────────────────────────────
  aperto(id) { return this.attivi.find(a => a.id === id) || null; },
  _finito(def, luogoId) {
    return this.chiusi.some(c => c.id === def.id && c.esito !== 'annullato' && (!def.perLuogo || c.luogo === luogoId));
  },
  // G6 (seguito di G5): i covi del cavaliere e l'apprendista. ctx.seguito per la verifica, se no il globale Seguito.
  _seguito(ctx) { return (ctx && ctx.seguito) || (typeof Seguito !== 'undefined' ? Seguito : null); },
  /** Il covo del cavaliere più vicino a `da`, entro `entro` m: { x, z, tipo, id, covo: true } o null. */
  covoVicino(ctx, entro, da) {
    const S = this._seguito(ctx);
    if (!S || typeof S.coviLista !== 'function' || !da) return null;
    let meglio = null, dm = Infinity;
    for (const c of S.coviLista()) {
      const d = Math.hypot(c.x - da.x, c.z - da.z);
      if (d <= (entro || Infinity) && d < dm) { dm = d; meglio = c; }
    }
    if (!meglio) return null;
    const covo = typeof S.covo === 'function' ? S.covo(meglio.id) : null;
    return { x: meglio.x, z: meglio.z, tipo: (covo && covo.sito && covo.sito.tipo) || 'covo', id: meglio.id, covo: true };
  },
  /** L'apprendista c'è, vivo (con il cavaliere o al covo)? */
  _apprendista(ctx) { const S = this._seguito(ctx), a = S && S.apprendista; return !!(a && !(a.salute <= 0)); },
  /**
   * Le porte che un sito ha davvero (segnalazione dell'utente, 07/12/2026: «mi mandavano al villaggio vicino e lì non c'era
   * nulla»): i ruoli delle porte (RUOLI_PORTA e gli altri di VEGLIA_EDIFICI) degli edifici nominati della sua pianta
   * (js/mondo/villaggi.js, sito.pianta.lotti[].tipo: pieve, locanda, fabbro… e quelli che verranno), la stalla
   * dell'ovile, il mulino. Senza pianta (Carte di prima): i villaggi grandi hanno pieve, locanda e fabbro, le frazioni
   * niente. Altri siti: null (non si sa, nessun filtro).
   */
  serviziSito(s) {
    if (!s) return null;
    const mappa = typeof VEGLIA_EDIFICI !== 'undefined' ? VEGLIA_EDIFICI : {};
    const ruolo = (t) => (mappa[t] ? mappa[t].replace(/^veglia\./, '') : t);
    if (s.tipo === 'ovile') return ['stalla'];
    if (s.tipo === 'mulino') return ['mulino'];
    if (s.tipo === 'osteria') return ['taverna', 'stalla'];   // osteria di crocevia (CASE, #627): senza pianta, due porte
    if (s.tipo === 'cappella') return ['cappella'];            // cappella di strada (CASE, #630): il chierico alla porta
    if (s.tipo === 'eremo') return ['cappella', 'eremo'];      // eremo (CASE, #631): cappella e cella dell'eremita
    if (s.tipo !== 'villaggio') return null;
    const tipi = s.pianta ? (s.pianta.lotti || []).filter(l => l.tipo).map(l => l.tipo)
      : s.dimensione === 'villaggio' ? ['chiesa', 'taverna', 'fabbro'] : [];
    // Le case dei paesi (lotti con `casa`) hanno la porta 'casa' quando c'è il suo evento (VEGLIA_EDIFICI.casa, CASE).
    if (mappa.casa && s.pianta && (s.pianta.lotti || []).some(l => l.casa)) tipi.push('casa');
    return [...new Set(tipi.map(ruolo))];
  },
  /**
   * Il sito di una tappa `d` ({ sito, entro, servizio }) dal luogo `da` (ctx.trovaSito, con il filtro): con `servizio` solo i
   * siti che hanno quella porta (serviziSito: la pieve di un villaggio vero, non una frazione).
   */
  _sito(ctx, d, da) {
    if (!ctx || !ctx.trovaSito) return null;
    // variante: un posto naturale preciso (la sorgente, la tana…), con la forma del masso (Naturali.chiave).
    const fv = d.variante ? (s) => d.variante.includes(typeof Naturali !== 'undefined' ? Naturali.chiave(s) : s.variante) : null;
    const fs = d.servizio ? (s) => { const sv = this.serviziSito(s); return !sv || sv.includes(d.servizio); } : null;
    const f = fs && fv ? (s) => fs(s) && fv(s) : fs || fv;
    // servizio + preferito: meglio un sito con quella porta; se non ce n'è, uno qualsiasi (legame.senzaServizio).
    const s = ctx.trovaSito(d.sito, d.entro, da, f);
    if (!d.preferito) return s;
    // trovaSito dà anche un sito oltre `entro` (il più vicino, di riserva): uno senza la porta ma entro va meglio.
    const dentro = (q) => q && (d.entro == null || Math.hypot(q.x - da.x, q.z - da.z) <= d.entro);
    if (dentro(s)) return s;
    const q = ctx.trovaSito(d.sito, d.entro, da, fv);
    return dentro(q) ? q : s || q;
  },
  /** Il luogo va bene per questa offerta? */
  _luogoVa(def, luogo) {
    const d = def.offerta.dove, quale = d.luogo || 'partenza';
    if (!luogo) return false;
    // Le porte dell'offerta e delle tappe che si giocano nello stesso luogo devono esserci (luogo.servizi, dai siti).
    if (luogo.servizi && [d, ...Object.values(def.tappe).map(t => t.dove)]
      .some(x => x.porta && (x === d || !x.luogo || x.luogo === 'origine') && !luogo.servizi.includes(x.porta))) return false;
    if (quale === 'partenza' && !luogo.partenza) return false;
    if (quale === 'borgo' && (luogo.tipo !== 'borgo' || luogo.partenza)) return false;
    if (quale === 'villaggio' && luogo.tipo !== 'villaggio') return false;
    // Mulini, osterie, cappelle di strada contano come villaggi (luogoInfo), ma vi si offre solo ciò che li nomina (d.sito):
    // il «prete del villaggio» non sta alla cappella di strada.
    if (quale === 'villaggio' && !d.sito && luogo.sito && luogo.sito !== 'villaggio') return false;
    if (quale === 'monastero' && luogo.tipo !== 'monastero') return false;
    if (quale === 'abitato' && luogo.partenza) return false;          // borghi, villaggi e monasteri, fuori dal borgo di partenza
    if (d.sito && !d.sito.includes(luogo.sito || luogo.tipo)) return false;   // villaggio, ovile, mulino… (luogoInfo.sito)
    const dp = luogo.dalPartenza || 0;
    if (d.oltre != null && dp < d.oltre) return false;
    if (d.entro != null && dp > d.entro) return false;
    return true;
  },
  /** L'offerta c'è in questa finestra di giorni, in questo luogo? (stabile: non cambia riaprendo la porta) */
  _inFinestra(def, luogoId) {
    // Età del cavaliere (G6): Archi.pesoIncarico(genere) moltiplica la probabilità (in vecchiaia meno azione, più consiglio).
    const peso = typeof Archi !== 'undefined' && typeof Archi.pesoIncarico === 'function' ? Archi.pesoIncarico(def.genere || 'azione') : 1;
    const p = Math.min(1, (def.offerta.prob == null ? 1 : def.offerta.prob) * (peso == null ? 1 : peso));
    if (p >= 1) return true;
    const giorno = Math.floor(this.minutiOra() / this.MINUTI_GIORNO);
    const finestra = Math.floor(giorno / (def.offerta.durata || 3));
    return this._caso(`${def.id}@${luogoId}#${finestra}`) < p;
  },
  /** Siamo ancora ai primi incarichi della Storia (Veglia, o i primi PRIMI.errante chiusi dopo l'investitura)? */
  primi(ctx) {
    if (this.fase(ctx) === 'veglia') return true;
    const fatti = this.chiusi.filter(c => c.esito !== 'annullato' && (this.def(c.id) || {}).fase === 'errante').length;
    return fatti + this.attivi.filter(a => a.vicino && (this.def(a.id) || {}).fase === 'errante').length < this.PRIMI.errante;
  },
  /** Per i primi incarichi: tutte le mete dell'incarico (siti, covi, approdi, sedi, notizie) entro PRIMI.entro dal luogo. */
  _meteVicine(def, ctx, luogo) {
    const E = this.PRIMI.entro, vicino = (p) => !!p && Math.hypot(p.x - luogo.x, p.z - luogo.z) <= E;
    for (const t of Object.values(def.tappe)) {
      const d = t.dove;
      if (d.sito && !d.facoltativa && !vicino(this._sito(ctx, d, luogo))) return false;   // una facoltativa lontana si lascia
      if (d.covo && !vicino(this.covoVicino(ctx, d.entro, luogo))) return false;
      if (d.approdo === true && !vicino(this._approdo(ctx, d.entro, luogo))) return false;
      if (d.notizia && !vicino(this._notiziaPer(def, ctx))) return false;
      if (d.porta && d.luogo === 'alleato') { const a = this.chiPer(def, ctx).alleato; if (!a || !vicino(a.sede)) return false; }
      if (d.porta && d.luogo === 'corteo') { const c = this.chiPer(def, ctx).corteo; if (!c || !vicino(c.a)) return false; }
      if (d.porta && d.luogo === 'partenza' && ctx.partenza && !vicino(ctx.partenza)) return false;
      if (d.carro && (d.carro.min || 0) > E) return false;
    }
    return true;
  },
  /** L'incarico si può offrire adesso in ctx.luogo? */
  offribile(def, ctx) {
    if (def.arco || !def.offerta) return false;          // i capitoli d'arco non si offrono alle porte (avvia)
    if (this.fase(ctx) !== def.fase) return false;
    if (this.aperto(def.id)) return false;
    const luogo = ctx && ctx.luogo;
    if (!this._luogoVa(def, luogo)) return false;
    if (!this.nelPaniere(def, ctx.seme)) return false;
    if (this._finito(def, luogo.id)) return false;
    if ((def.esclude || []).some(id => this.aperto(id))) return false;
    if (!this._inFinestra(def, luogo.id)) return false;
    if (def.requisiti && !def.requisiti(ctx)) return false;
    if (def.serveApprendista && !this._apprendista(ctx)) return false;
    if (Object.values(def.tappe).some(t => t.dove.covo && !this.covoVicino(ctx, t.dove.entro, luogo))) return false;
    if (Object.values(def.tappe).some(t => t.dove.approdo === true && !this._approdo(ctx, t.dove.entro, luogo))) return false;
    if (def.committente === 'casata' && !this.chiPer(def, ctx).committente) return false;
    if (def.offerta.notizia && !this._notiziaPer(def, ctx)) return false;
    if (def.offerta.alleato && !this.chiPer(def, ctx).alleato) return false;
    if (def.offerta.corteo && !this.chiPer(def, ctx).corteo) return false;
    // G4: una casata affida incarichi fino al rischio che la sua stima permette (ctx.contratti(id) → rischio massimo,
    // gradoDi(stima).contratti in fazioni.js; 0 = nessuno).
    if (def.committente === 'casata' && ctx.contratti) {
      const c = this.chiPer(def, ctx).committente;
      if (c && (def.rischio || 1) > ctx.contratti(c.id)) return false;
    }
    // serveFatti: solo se il cavaliere sa già questi fatti (seguiti di altri incarichi). giurata: solo per chi ha giurato
    // alla casata del luogo (incarichi di servizio per il signore).
    if ((def.serveFatti || []).some(f => !this.sa(f))) return false;
    if (def.giurata) {
      const k = ctx.knight || (typeof Knight !== 'undefined' ? Knight : null), c = this.chiPer(def, ctx).committente;
      if (!k || k.via !== 'giurata' || !c || c.id !== k.signore) return false;
    }
    // Mete raggiungibili (ctx.raggiungibile, la rete di viaggio della Carta): la porta del borgo di partenza; i siti li
    // sceglie già raggiungibili ctx.trovaSito.
    if (ctx.raggiungibile && ctx.partenza && Object.values(def.tappe).some(t => t.dove.porta && t.dove.luogo === 'partenza')
      && !ctx.raggiungibile(luogo, ctx.partenza)) return false;
    for (const t of Object.values(def.tappe)) {
      if (!t.dove.sito) continue;
      if (t.dove.facoltativa) continue;                    // c'è o non c'è: l'istanza la apre solo se c'è (_istanza)
      const sito = this._sito(ctx, t.dove, luogo);
      if (!sito) return false;
      if (t.dove.max && Math.hypot(sito.x - luogo.x, sito.z - luogo.z) > t.dove.max) return false;
    }
    // Mete alternative (dove.alternativa, tutte facoltative): basta che ce ne sia una, entro il suo max.
    const alt = Object.values(def.tappe).filter(t => t.dove.alternativa);
    if (alt.length && !alt.some(t => { const s = this._sito(ctx, t.dove, luogo);
      return s && !(t.dove.max && Math.hypot(s.x - luogo.x, s.z - luogo.z) > t.dove.max); })) return false;
    if (this.primi(ctx) && !this._meteVicine(def, ctx, luogo)) return false;
    return true;
  },
  /**
   * Il paniere della Veglia (cardine, 21/12/2026: «sempre gli stessi incarichi»): a ogni Storia, dal seme del paniere
   * (ctx.seme: semeDelPaniere, della partita), per ogni porta 1 o 2 degli incarichi di fase 'veglia' che vi si offrono; gli altri non ci sono in quella
   * partita; almeno PANIERE_GARZONE non sono da scudiero (def.scudiero), per chi non lo è ancora. Senza seme (verifica
   * delle singole strade): tutti. Le altre fasi: sempre.
   */
  nelPaniere(def, seme) {
    if (def.fase !== 'veglia' || seme == null) return true;
    return this.paniere(seme).has(def.id);
  },
  /** Gli id degli incarichi della Veglia pescati per il seme `seme` (Set, in cache per seme e catalogo). */
  paniere(seme) {
    const n = Object.keys(this.catalogo).length;
    if (this._paniere && this._paniere.seme === seme && this._paniere.n === n) return this._paniere.ids;
    const porte = {};
    for (const d of Object.values(this.catalogo)) {
      if (d.fase !== 'veglia' || d.arco || !d.offerta) continue;
      (porte[d.offerta.dove.porta] = porte[d.offerta.dove.porta] || []).push(d);
    }
    const ids = new Set();
    for (const [porta, lista] of Object.entries(porte)) {
      const ordine = lista.slice().sort((a, b) => this._caso(`${a.id}#${seme}`) - this._caso(`${b.id}#${seme}`));
      const quanti = lista.length <= 2 ? 1 : this._caso(`${porta}#${seme}`) < this.PANIERE_DUE ? 2 : 1;
      for (const d of ordine.slice(0, quanti)) ids.add(d.id);
    }
    // Per il garzone (prima dello scudierato): almeno PANIERE_GARZONE incarichi senza `scudiero`, i primi degli esclusi.
    const garzone = () => [...ids].filter(id => !this.catalogo[id].scudiero).length;
    const altri = Object.values(porte).flat().filter(d => !d.scudiero && !ids.has(d.id))
      .sort((a, b) => this._caso(`${a.id}#${seme}#g`) - this._caso(`${b.id}#${seme}#g`));
    while (garzone() < this.PANIERE_GARZONE && altri.length) ids.add(altri.shift().id);
    this._paniere = { seme, n, ids };
    return ids;
  },
  /** Offerte a questa porta (ruolo) del luogo in ctx.luogo: al più OFFERTE_PER_LUOGO, le stesse per tutta la finestra. */
  offerteAllaPorta(ruolo, ctx) {
    const tutte = Object.values(this.catalogo).filter(d => this.offribile(d, ctx));
    const scelte = tutte.sort((a, b) => this._caso(a.id + '@' + ctx.luogo.id) - this._caso(b.id + '@' + ctx.luogo.id))
      .slice(0, this.OFFERTE_PER_LUOGO);
    return scelte.filter(d => d.offerta.dove.porta === ruolo);
  },
  /** Offerte nuove da annunciare negli avvisi (una volta per incarico e luogo). */
  daAnnunciare(ctx) {
    const out = [];
    for (const d of Object.values(this.catalogo)) {
      const k = d.id + '@' + (ctx.luogo && ctx.luogo.id);
      if (d.arco || !d.offerta || !d.offerta.voce || this.annunciati.includes(k) || !this.offribile(d, ctx)) continue;
      this.annunciati.push(k);
      if (this.annunciati.length > 300) this.annunciati.splice(0, this.annunciati.length - 300);
      out.push(d);
    }
    return out;
  },
  /** Incarichi aperti per la casata rivale di chi offre (accettando, quella lo saprà). */
  conflitti(def, ctx) {
    const chi = this.chiPer(def, ctx);
    if (!chi.committente || !ctx.rivaleDi) return [];
    return this.attivi.filter(a => a.committente && this._rivali(a.committente.id, chi.committente.id, ctx));
  },
  _rivali(a, b, ctx) {
    const r = ctx.rivaleDi && ctx.rivaleDi(a);
    if (r && r.id === b) return true;
    return !!(ctx.rivaliDi && ctx.rivaliDi(a).includes(b));
  },
  accetta(id, ctx) {
    const def = this.def(id);
    if (!def || !this.offribile(def, ctx)) return null;
    return this._istanza(def, ctx, ctx.luogo);
  },
  /**
   * G6: un capitolo d'arco (def.arco) comincia da sé, senza offerta: l'istanza nasce in `origine` (il luogo del capitolo,
   * { id, x, z, tipo, partenza, dalPartenza }; ctx.luogo = origine). Non scade e non si rinuncia. → l'istanza, o null
   * (già aperto, oppure un sito delle tappe che non si trova).
   */
  avvia(id, ctx, origine) {
    const def = this.def(id);
    if (!def || !def.arco || !origine || this.aperto(id)) return null;
    ctx = Object.assign({}, ctx, { luogo: origine });
    for (const t of Object.values(def.tappe)) if (t.dove.sito && !t.dove.facoltativa && !this._sito(ctx, t.dove, origine)) return null;
    if (Object.values(def.tappe).some(t => t.dove.covo && !this.covoVicino(ctx, t.dove.entro, origine))) return null;
    if (Object.values(def.tappe).some(t => t.dove.approdo === true && !this._approdo(ctx, t.dove.entro, origine))) return null;
    return this._istanza(def, ctx, origine);
  },
  _istanza(def, ctx, luogo) {
    const id = def.id, ora = this.minutiOra(), chi = this.chiPer(def, ctx);
    const ist = { id, aperte: [].concat(def.inizio), fatte: [], origine: { id: luogo.id, x: luogo.x, z: luogo.z },
      committente: chi.committente && { id: chi.committente.id, nome: chi.committente.nome },
      rivale: chi.rivale && { id: chi.rivale.id, nome: chi.rivale.nome },
      alleato: chi.alleato ? { id: chi.alleato.id, nome: chi.alleato.nome } : null,
      corteo: chi.corteo || null,
      notizia: chi.notizia && { id: chi.notizia.id, tipo: chi.notizia.tipo, x: chi.notizia.x, z: chi.notizia.z,
        nomeLuogo: chi.notizia.nomeLuogo || null },
      inizio: ora, scade: def.scadenza && !def.arco ? ora + def.scadenza : null, legami: {}, dentro: {} };
    if (!def.arco && this.primi(ctx)) ist.vicino = true;     // uno dei primi: mete vicine, carri entro PRIMI.entro
    for (const [tid, t] of Object.entries(def.tappe)) {
      if (t.dove.sito) {
        const s = this._sito(ctx, t.dove, luogo), d = s ? Math.hypot(s.x - luogo.x, s.z - luogo.z) : Infinity;
        // Una meta facoltativa che non c'è, o troppo lontana (max, primi incarichi): la tappa non si apre.
        if (!s || (t.dove.max && d > t.dove.max) || (ist.vicino && d > this.PRIMI.entro)) { ist.aperte = ist.aperte.filter(x => x !== tid); continue; }
        ist.legami[tid] = { x: s.x, z: s.z, tipo: s.tipo, id: s.id, nome: s.nome || null, raggio: s.raggio || null };
        const sv = t.dove.servizio && this.serviziSito(s);
        if (sv && !sv.includes(t.dove.servizio)) ist.legami[tid].senzaServizio = true;
      }
      if (t.dove.covo) ist.legami[tid] = this.covoVicino(ctx, t.dove.entro, luogo);
      // Lotto 8: l'approdo (una riva sola per incarico) e l'altra riva della stessa tratta.
      if (t.dove.approdo === true) {
        const ap = this._approdo(ctx, t.dove.entro, luogo);
        ist.legami[tid] = { x: ap.x, z: ap.z, tipo: 'approdo', id: ap.id, passaggio: ap.passaggio };
        for (const [k, u] of Object.entries(def.tappe)) if (u.dove.approdo === 'altra') ist.legami[k] = { ...ap.altra, passaggio: ap.passaggio };
      }
      // Lotto 8: la porta della sede dell'alleata (si gioca lì, la meta sulla Carta è quella).
      if (t.dove.porta && t.dove.luogo === 'alleato' && chi.alleato) ist.legami[tid] = { ...chi.alleato.sede, tipo: 'porta' };
      // Lotto 8: la porta del luogo dove va il corteo.
      if (t.dove.porta && t.dove.luogo === 'corteo' && chi.corteo) ist.legami[tid] = { id: chi.corteo.a.id, x: chi.corteo.a.x, z: chi.corteo.a.z, tipo: 'porta' };
      // G4: dove è accaduto il fatto della notizia (tappa dove: { notizia: true }); si arriva come a un sito.
      if (t.dove.notizia && ist.notizia) ist.legami[tid] = { x: ist.notizia.x, z: ist.notizia.z, tipo: 'notizia', id: ist.notizia.id };
    }
    if (ist.notizia && ctx.saNotizia) ctx.saNotizia(ist.notizia.id);
    // Lotto 8: la chiave del corteo (carri.parti / vicini / esito / perdi la usano come id del veicolo).
    if (ist.corteo) ist.carro = 'corteo.' + id + '.' + ora;   // chi offre te lo racconta: ora lo sai per certo
    // Lavorare per la rivale di un committente: quello lo viene a sapere.
    for (const a of this.conflitti(def, ctx)) {
      this._rep(a.committente.id, -1, ctx);
      if (ctx.log) ctx.log('La ' + a.committente.nome + ' verrà a sapere per chi lavori.');
    }
    this.attivi.push(ist);
    if (def.oggetto) this._oggetto(ist, def.oggetto);
    return ist;
  },

  // ─── Oggetti dell'incarico (fagotti, lettere, dispacci…): nello zaino mentre l'incarico è aperto ──────────────
  // def.oggetto = 'Nome' entra all'accettazione; tappa.prende = 'Nome' (o null) arrivando alla tappa; una scelta (o un ramo di `caso`) con `oggetto: 'Altro'` lo sostituisce,
  // con `oggetto: null` lo toglie (consegnato a metà strada). Esce sempre alla chiusura. Non è in Items.catalog: non si
  // vende né si usa; il diario lo segna «per l'incarico …» (oggettoDi).
  _oggetto(ist, nome) {
    const K = typeof Knight !== 'undefined' ? Knight : null;
    if (K && ist.oggetto) { const i = K.zaino.indexOf(ist.oggetto); if (i >= 0) K.zaino.splice(i, 1); }
    ist.oggetto = nome || null;
    if (K && ist.oggetto) K.zaino.push(ist.oggetto);
  },
  /** L'incarico aperto che fa portare l'oggetto `nome`, o null. */
  oggettoDi(nome) {
    const ist = this.attivi.find(a => a.oggetto === nome);
    return ist ? this.def(ist.id) : null;
  },

  // ─── Tappe ─────────────────────────────────────────────────────────────────
  /** Tappe giocabili ora: aperte e con le tappe attese già fatte. */
  tappeAttive(ist) {
    const d = this.def(ist.id);
    return ist.aperte.filter(t => d.tappe[t] && (d.tappe[t].attende || []).every(x => ist.fatte.includes(x)));
  },
  tappa(ist, tid) { const d = this.def(ist.id); return d ? d.tappe[tid] : null; },
  /** Dove va il cavaliere per la tappa: { x, z, tipo } del sito legato; per una tappa «fuori», il sito che viene dopo. */
  metaDi(ist, tid) {
    const t = this.tappa(ist, tid);
    if (!t) return null;
    if (ist.legami[tid]) return ist.legami[tid];
    if (t.dove.porta) return t.dove.luogo === 'partenza' ? null : ist.origine;
    if (t.dove.fuori) { const k = Object.keys(ist.legami).find(x => !ist.fatte.includes(x)); return k ? ist.legami[k] : null; }
    return null;
  },
  /** Tappe che si aprono alla porta `ruolo` del luogo (ctx.luogo): [{ ist, tid }]. */
  tappeAllaPorta(ruolo, luogo) {
    const out = [];
    for (const a of this.attivi) for (const tid of this.tappeAttive(a)) {
      const t = this.tappa(a, tid);
      if (t.dove.porta !== ruolo || !this.oraVa(t.ore)) continue;
      const qui = t.dove.luogo === 'partenza' ? luogo && luogo.partenza
        : t.dove.luogo === 'alleato' || t.dove.luogo === 'corteo' ? luogo && a.legami[tid] && luogo.id === a.legami[tid].id
        : luogo && luogo.id === a.origine.id;
      if (qui) out.push({ ist: a, tid });
    }
    return out;
  },
  /** Tappa da aprire per posizione (ogni secondo reale): pos { x, z, neiLuoghi }. Ritorna { ist, tid } o null. */
  /**
   * Le persone delle tappe da far comparire nella Scena: tappe attive con `persona`, giocabili adesso (ore, attese), con
   * la meta entro PERSONA_VICINO m da pos. → [{ ist, tid, persona, x, z, raggio, chiave }].
   */
  personeTappe(pos) {
    const out = [];
    for (const a of this.attivi) for (const tid of this.tappeAttive(a)) {
      const t = this.tappa(a, tid), m = a.legami[tid];
      if (!t.persona || !t.dove.sito || !m || !this.oraVa(t.ore)) continue;
      if ((t.attende || []).some(x => !a.fatte.includes(x))) continue;
      if (Math.hypot(m.x - pos.x, m.z - pos.z) > this.PERSONA_VICINO) continue;
      out.push({ ist: a, tid, persona: t.persona, x: m.x, z: m.z, raggio: m.raggio || 0, chiave: `${a.id}@${a.origine.id}|${tid}` });
    }
    return out;
  },
  tappaQui(pos) {
    // Una tappa «qui» rimasta aperta (carta chiusa con Esc) si ripropone subito, ovunque.
    for (const a of this.attivi) { const q = this.segueSubito(a); if (q) return { ist: a, tid: q }; }
    for (const a of this.attivi) for (const tid of this.tappeAttive(a)) {
      const t = this.tappa(a, tid);
      let dentro;
      if (t.dove.carro) {
        // Un carro adatto vicino al cavaliere (pos.carri: carri.vicini); fra due carte, almeno RIPRESA_FUORI m di cammino.
        // Anche un carro diretto a un incrocio (meta null): lì può cambiare strada, e la scorta finisce dove arriva.
        const c = (pos.carri || []).find(v => !v.trattenuto && v.verso
          && (v.distanza == null || v.distanza <= (t.dove.carro.entro || this.CARRO_VICINO))
          && v.verso.metri >= (t.dove.carro.min || 0)
          && v.verso.metri <= Math.min(t.dove.carro.max || Infinity, a.vicino ? this.PRIMI.entro : Infinity));
        if (a.dentro[tid] === true) a.dentro[tid] = { x: pos.x, z: pos.z };
        const qui = a.dentro[tid];
        if (qui && Math.hypot(qui.x - pos.x, qui.z - pos.z) > this.RIPRESA_FUORI) a.dentro[tid] = false;
        if (c && !a.dentro[tid] && this.oraVa(t.ore)) {
          a.dentro[tid] = { x: pos.x, z: pos.z };
          a.carro = c.id; a.metri0 = c.verso.metri;
          return { ist: a, tid };
        }
        continue;
      } else if (t.dove.sito || t.dove.notizia || t.dove.covo || t.dove.approdo) {
        if (t.persona && pos.persone) continue;          // nella Scena: si apre parlando alla persona (personeTappe)
        const m = a.legami[tid], d = m ? Math.hypot(m.x - pos.x, m.z - pos.z) : Infinity;
        // Il raggio d'arrivo: RAGGIO_ARRIVO, o il luogo intero (raggio del sito + un margine: si arriva entrando in paese,
        // anche dal bordo, segnalazione dell'utente 12/12/2026); sulla Carta (eventoDiViaggio) il passo è più lungo.
        const ra = Math.max(pos.raggio || this.RAGGIO_ARRIVO, m && m.raggio ? m.raggio + this.MARGINE_ARRIVO : 0);
        if (a.dentro[tid] && d > Math.max(this.RAGGIO_USCITA, 2 * ra)) a.dentro[tid] = false;
        dentro = d < ra;
      } else if (t.dove.fuori) {
        // Fuori dai luoghi: dopo una carta si riapre quando si è tornati in un luogo o fatti 300 m.
        // dove.fiume: solo con un corso d'acqua da guadare vicino (pos.fiume(), dal motore 3D: entro qualche decina di m).
        const lontano = !pos.neiLuoghi && Math.hypot(a.origine.x - pos.x, a.origine.z - pos.z) > (t.dove.oltre || 400);
        // dove.fiume: solo mentre si sta per attraversare davvero l'acqua sulla strada, verso una meta oltre l'acqua
        // (pos.fiume(mete) → { ponte, luce, classe } o null: Incarichi.guadoDavanti dal motore 3D).
        const acqua = lontano && t.dove.fiume ? (typeof pos.fiume === 'function' ? pos.fiume(this.mete(a)) : pos.fiume) : null;
        const ok = lontano && (!t.dove.fiume || !!acqua);
        if (ok && t.dove.fiume) a.acqua = typeof acqua === 'object' ? acqua : null;
        if (a.dentro[tid] === true) a.dentro[tid] = { x: pos.x, z: pos.z };
        const qui = a.dentro[tid];
        if (qui && (!ok || Math.hypot(qui.x - pos.x, qui.z - pos.z) > this.RIPRESA_FUORI)) a.dentro[tid] = false;
        dentro = ok;
      } else continue;
      if (dentro && !a.dentro[tid] && this.oraVa(t.ore)) { a.dentro[tid] = t.dove.fuori ? { x: pos.x, z: pos.z } : true; return { ist: a, tid }; }
    }
    return null;
  },
  /**
   * Il guado davanti al cavaliere (segnalazione dell'utente, 12/12/2026: «il fosso in piena» compariva vicino a un fiume
   * senza attraversarlo). `pos` { x, z } e `verso` (radianti: direzione del moto, x = sin, z = cos) nel mondo; `lista`
   * gli attraversamenti delle strade vicine (strade.js attraversamentiBlocco attorno a pos: punti relativi a pos, `ponte`,
   * `luce` in m, `classe`); `mete` [{ x, z }]: almeno una oltre l'acqua, nella direzione del moto. → l'attraversamento
   * ({ ponte, luce, classe }) o null. Condizioni (GUADO): in cammino (`vel` m/s), l'acqua della strada entro `entro` m
   * davanti, il cavaliere lungo la strada (si muove come il tratto bagnato), la meta di là.
   */
  GUADO: { entro: 25, davanti: 0.6, lungo: 0.6, meta: 0.3, vel: 0.3 },
  guadoDavanti(pos, verso, vel, lista, mete) {
    const G = this.GUADO;
    if (!(vel >= G.vel) || !lista || !lista.length || !mete || !mete.length) return null;
    const hx = Math.sin(verso), hz = Math.cos(verso);
    for (const at of lista) {
      const mx = (at.x0 + at.x1) / 2, mz = (at.z0 + at.z1) / 2, d = Math.hypot(mx, mz);
      if (d > G.entro || d < 0.5) continue;
      if ((mx * hx + mz * hz) / d < G.davanti) continue;                       // l'acqua è davanti
      const sx = at.x1 - at.x0, sz = at.z1 - at.z0, sl = Math.hypot(sx, sz) || 1;
      if (Math.abs((sx * hx + sz * hz) / sl) < G.lungo) continue;               // si va lungo la strada che la attraversa
      const oltre = mete.some(m => {
        const vx = m.x - pos.x, vz = m.z - pos.z, dm = Math.hypot(vx, vz);
        return dm > d + 5 && (vx * hx + vz * hz) / dm > G.meta;
      });
      if (oltre) return { ponte: !!at.ponte, luce: at.luce || 0, classe: at.classe || null };
    }
    return null;
  },
  /** La tappa di scorta in corso di un incarico, o null. */
  /**
   * Viaggio sulla Carta (G2): a ogni Passo, prima del tiro degli eventi di viaggio. pos = { x, z, neiLuoghi, raggio? }
   * in coordinate del mondo; raggio = metri entro cui un sito conta come raggiunto (circa mezzo Passo). Ritorna
   * { ist, tid } (tappa da mostrare con Incarichi.mostra, viaggio in pausa, niente evento di viaggio in quel Passo) o null.
   * Le tappe col carro e la scorta non si giocano sulla Carta.
   */
  eventoDiViaggio(pos) {
    return this.tappaQui({ x: pos.x, z: pos.z, neiLuoghi: !!pos.neiLuoghi, raggio: pos.raggio, carri: [], fiume: pos.fiume });
  },
  // Incarichi.mostra(ist, tid, alChiudere): registrata da js/3d/main.js (carta della tappa; alChiudere quando la carta
  // e gli scontri che ne seguono sono finiti).

  scortaDi(ist) {
    if (!this.attivi.includes(ist)) return null;
    return this.tappeAttive(ist).find(t => this.tappa(ist, t).dove.scorta) || null;
  },
  /** Un esito della scorta (dal motore 3D): la tappa va a esiti[nome]. */
  segnala(ist, tid, nome, ctx) {
    const t = this.tappa(ist, tid);
    if (!t || !t.esiti || !t.esiti[nome] || !this.attivi.includes(ist)) return false;
    if (nome === 'agguato' && ist.agguatoFatto) return false;      // un agguato solo per scorta
    if (nome === 'agguato') ist.agguatoFatto = true;
    if (nome === 'ricomincia') { ist.carro = null; ist.trattenuto = false; }
    this._vai(ist, tid, t.esiti[nome], ctx || {});
    return true;
  },
  /**
   * Ogni secondo, per una scorta in corso: stato = { esito: carri.esito, metri: strada che manca, distanza: cavaliere-carro }.
   * Ritorna il nome dell'esito segnalato, o null.
   */
  scortaTick(ist, stato, ctx) {
    const tid = this.scortaDi(ist);
    if (!tid) return null;
    const t = this.tappa(ist, tid);
    let nome = null;
    // Lotto 8: il corteo lo fa (ri)partire il motore 3D; finché non c'è si aspetta. 'perduto' = sparito.
    if (ist.corteo && (stato.esito == null || ist.carro == null)) return null;
    if (ist.corteo && !ist.metri0 && Number.isFinite(stato.metri)) ist.metri0 = stato.metri;
    if (stato.esito === 'perduto') nome = 'sparito';
    else if (ist.carro == null || stato.esito == null) nome = 'ricomincia';
    else if (stato.esito === 'arrivato') nome = 'arrivato';
    else if (stato.esito === 'sparito') nome = 'sparito';
    else if (t.dove.insegui && stato.distanza < (t.dove.vicino || 30)) nome = 'raggiunto';
    else if (stato.distanza > (t.dove.lontano || 600)) nome = 'abbandonato';
    else if (!ist.agguatoFatto && t.esiti.agguato && ist.metri0
      && (t.tratto ? ist.metri0 - stato.metri >= t.tratto / 2 : stato.metri < ist.metri0 * 0.6)) {
      if (ist.agguatoPrevisto == null) ist.agguatoPrevisto = this.rng() < (t.agguato == null ? 0.5 : t.agguato);
      if (ist.agguatoPrevisto) nome = 'agguato'; else ist.agguatoFatto = true;
    }
    // Lotto 8: `tratto` (m): fatti tanti metri di strada al fianco del corteo, esito 'tratto' (il resto sulla Carta);
    // l'agguato, se c'è, a metà del tratto.
    if (!nome && t.tratto && t.esiti.tratto && ist.metri0 && ist.metri0 - stato.metri >= t.tratto && stato.esito === 'in viaggio'
      && !(stato.distanza > (t.dove.lontano || 600))) nome = 'tratto';
    if (nome && this.segnala(ist, tid, nome, ctx)) return nome;
    return null;
  },
  /** La tappa «qui» da giocare subito dopo una scelta, o null. */
  segueSubito(ist) {
    if (!this.attivi.includes(ist)) return null;
    return this.tappeAttive(ist).find(t => this.tappa(ist, t).dove.qui) || null;
  },
  /** Scelte di una tappa: [{ scelta, disponibile, etichetta }]; quelle con un fatto non noto non compaiono. */
  scelte(ist, tid, ctx) {
    const t = this.tappa(ist, tid);
    return (t ? t.opzioni : []).filter(s => !s.serveFatto || this.sa(s.serveFatto)).map(s => ({
      scelta: s,
      disponibile: !s.prereq || !!s.prereq(ctx),
      etichetta: typeof s.prereqLabel === 'function' ? s.prereqLabel(ctx) : s.prereqLabel,
    }));
  },
  /** La scelta resta ferma («Non ora»)? */
  ferma(s) { return !s.vai && !s.caso && !s.combat && !(s.effects && s.effects.length) && !s.minuti; },
  /**
   * Effetti (formato di Events.applyEffects) di una scelta: i suoi effetti, il tempo, il fatto, lo spostamento di
   * tappa (o lo scontro, con lo spostamento in ogni ramo d'esito). La fine dell'incarico la applica lo spostamento.
   */
  effettiDi(ist, tid, s) {
    const out = [...(s.effects || [])];
    if ('oggetto' in s) out.push(() => this._oggetto(ist, s.oggetto));
    if (s.minuti) out.push({ type: 'tempo', minuti: s.minuti });
    if (s.fatto) out.push(() => this.impara(s.fatto));
    if (s.combat) {
      const c = s.combat, dest = e => c[e] || c.altrimenti || 'fallito';
      const ramo = e => [ctx => this._vai(ist, tid, dest(e), ctx)];
      out.push({ type: 'combat', enemy: c.enemy, terrain: c.terrain,
        onWin: ramo('vittoria'), onDefeat: ramo('sconfitta'), onFlee: ramo('fuga'), onSurrender: ramo('resa'),
        onStallo: ramo('stallo'), onDeath: ramo('morte') });
    } else if (s.caso) {
      out.push(ctx => {
        const c = s.caso[this._pescaCaso(s.caso)];
        if (c.reply) ctx.log(this.testo(c.reply, ist));
        if ('oggetto' in c) this._oggetto(ist, c.oggetto);
        this._vai(ist, tid, c.vai, ctx, c.ricompensa);
      });
    } else if (s.vai) {
      out.push(ctx => this._vai(ist, tid, s.vai, ctx, s.ricompensa));
    }
    return out;
  },
  _pescaCaso(caso) {
    let r = this.rng();
    for (let k = 0; k < caso.length; k++) { r -= caso[k].p; if (r <= 0) return k; }
    return caso.length - 1;
  },
  _vai(ist, da, dest, ctx, ricompensa) {
    if (!this.attivi.includes(ist)) return;
    if (dest === 'riuscito' || dest === 'fallito') { this.chiudi(ist, dest, ctx, ricompensa); return; }
    ist.aperte = ist.aperte.filter(t => t !== da);
    if (!ist.fatte.includes(da)) ist.fatte.push(da);
    // tappa.chiude: le altre strade che giocando questa tappa non servono più (due mete alternative, un ostacolo per via).
    const tpDa = this.tappa(ist, da);
    if (tpDa && tpDa.chiude) ist.aperte = ist.aperte.filter(t => !tpDa.chiude.includes(t));
    // 'chiusa': la tappa è fatta e non ne apre altre (un passo fra quelli in ordine libero). Una tappa già fatta si
    // può riaprire (la radice da cercare altrove).
    for (const t of [].concat(dest)) {
      if (t === 'chiusa') continue;
      ist.fatte = ist.fatte.filter(x => x !== t);
      if (!ist.aperte.includes(t)) ist.aperte.push(t);
      ist.dentro[t] = true;            // ci si è già: un sito o «fuori» non si riapre finché non ci si allontana
      const tp = this.tappa(ist, t);   // tappa.prende: l'oggetto che si ha in mano arrivando qui (null: consegnato)
      if (tp && 'prende' in tp) this._oggetto(ist, tp.prende);
    }
  },

  // ─── Fine ──────────────────────────────────────────────────────────────────
  _rep(id, delta, ctx) {
    if (!id || !delta || typeof Knight === 'undefined') return;
    if (Knight.cambiaRep) Knight.cambiaRep(id, delta, ctx && ctx.nomeCasata ? ctx.nomeCasata(id) : id);
  },
  /** Lotto 8: chiavi dei cortei da far sparire (incarico fallito, rinunciato o annullato): le svuota il motore 3D. */
  corteiPerduti: [],
  chiudi(ist, esito, ctx, ricompensa) {
    const def = this.def(ist.id);
    if (ist.corteo && ist.carro != null && esito !== 'riuscito') this.corteiPerduti.push(ist.carro);
    this.attivi = this.attivi.filter(a => a !== ist);
    if (ist.oggetto) this._oggetto(ist, null);           // l'oggetto dell'incarico esce dallo zaino (consegnato o perso)
    this.chiusi.push({ id: ist.id, esito, luogo: ist.origine.id, quando: this.minutiOra(),
      ...(ist.committente ? { committente: ist.committente.id } : {}) });   // G6: per il Libro delle Cronache
    if (this.chiusi.length > 300) this.chiusi.splice(0, this.chiusi.length - 300);
    const log = (ctx && ctx.log) || (() => {});
    let r = ricompensa || (esito === 'riuscito' ? def.ricompensa : esito === 'rinunciato' ? this._costoRinuncia(def) : def.fallimento);
    if (!r) return;
    if (r.testo) log(this.testo(r.testo, ist));
    this.impara(r.fatto);
    if (r.esperienza) this.esperienza(r.esperienza, 'incarico.' + ist.id);
    // G4: aver combattuto per il committente nella sua guerra (ricompensa.guerra = punti: 1 uno scontro, 2 un'impresa).
    // La stima la dà la guerra (ctx.aiutaInGuerra in main.js: +2 al committente, −1 al nemico); senza, solo i +2.
    if (r.guerra && ist.committente) {
      // Se nel frattempo la guerra è finita (aiutaInGuerra → null), resta la stima per il lavoro fatto.
      const aiuto = ctx && ctx.aiutaInGuerra ? ctx.aiutaInGuerra(ist.committente.id, r.guerra) : null;
      if (!aiuto) this._rep(ist.committente.id, this.STIMA_GUERRA, ctx);
    }
    if (r.rep) {
      if (r.rep.committente && ist.committente) this._rep(ist.committente.id, r.rep.committente, ctx);
      if (r.rep.rivale && ist.rivale) this._rep(ist.rivale.id, r.rep.rivale, ctx);
    }
    // G6: l'apprendista cresce (insegna = punti); il covo della tappa covo riceve una struttura o oro per il custode.
    const S = this._seguito(ctx);
    if (r.insegna && S && typeof S.insegna === 'function') for (const riga of S.insegna(r.insegna)) log(riga);
    if (r.covo && S && typeof S.donaAlCovo === 'function') {
      const l = Object.values(ist.legami || {}).find(x => x && x.covo);
      if (l) { const d = S.donaAlCovo(l.id, r.covo); if (d && d.ok) log(d.testo); }
    }
    if (typeof Knight === 'undefined') return;
    if (r.oro) Knight.oro = Math.max(0, Knight.oro + r.oro);
    if (r.onore) Knight.modificaOnore(r.onore);
    if (r.oggetto && typeof Items !== 'undefined' && Items.catalog[r.oggetto]) {
      const slot = Items.catalog[r.oggetto].slot;
      if (slot === 'provviste') { if (Knight.zaino.length < Items.ZAINO_POSTI) Knight.zaino.push(r.oggetto); }
      else if (Knight.equip && !Knight.equip[slot]) Knight.equip[slot] = r.oggetto;
    }
  },
  _costoRinuncia(def) {
    if (def.rinuncia) return def.rinuncia;
    const r = { rep: { ...this.RINUNCIA.rep }, testo: 'Hai lasciato perdere.' };
    if (def.committente !== 'casata') delete r.rep;
    if ((def.rischio || 1) >= 3) r.onore = -1;
    return r;
  },
  /** Rinunciare a un incarico aperto (dal diario): costa stima del committente e, dal rischio 3, Onore. */
  rinuncia(ist, ctx) {
    const d = this.def(ist.id);
    if (d && d.arco) return;                              // un capitolo d'arco non si rinuncia
    if (this.attivi.includes(ist)) this.chiudi(ist, 'rinunciato', ctx);
  },
  /**
   * Annulla senza costi né ricompense (esito 'annullato'): la meta è diventata irraggiungibile o non esiste più (mondo
   * cambiato fra un salvataggio e l'altro). `motivo` resta nei chiusi per il diario.
   */
  annulla(ist, motivo) {
    if (!this.attivi.includes(ist)) return;
    if (ist.corteo && ist.carro != null) this.corteiPerduti.push(ist.carro);
    this.attivi = this.attivi.filter(a => a !== ist);
    if (ist.oggetto) this._oggetto(ist, null);
    this.chiusi.push({ id: ist.id, esito: 'annullato', motivo: motivo || null, luogo: ist.origine.id, quando: this.minutiOra() });
  },
  /** Le mete delle tappe aperte: [{ tid, x, z, tipo, id }] (siti legati; la porta del luogo d'origine o di partenza). */
  mete(ist, partenza) {
    const d = this.def(ist.id), out = [];
    if (!d) return out;
    for (const tid of ist.aperte) {
      const t = d.tappe[tid];
      if (!t) continue;
      if (ist.legami[tid]) out.push({ tid, ...ist.legami[tid] });
      else if (t.dove.porta) {
        const l = t.dove.luogo === 'partenza' ? partenza : ist.origine;
        if (l) out.push({ tid, x: l.x, z: l.z, tipo: 'porta', id: l.id });
      }
    }
    return out;
  },
  /**
   * Al caricamento: ogni incarico aperto i cui posti non esistono più nel mondo (`esiste({ id, x, z, tipo })` → bool, dal
   * motore 3D) si annulla senza costi. Ritorna le definizioni annullate.
   */
  controllaMondo(esiste) {
    const via = [];
    for (const a of [...this.attivi]) {
      const posti = [{ ...a.origine, tipo: 'origine' }, ...Object.values(a.legami || {})];
      if (posti.every(p => esiste(p))) continue;
      this.annulla(a, 'cambiato');
      via.push(this.def(a.id));
    }
    return via;
  },
  /**
   * G6: gli incarichi con una tappa al covo il cui covo non è più del cavaliere (Seguito.covo(id) → null: rioccupato,
   * lasciato) si annullano senza costi né ricompense (motivo 'covo'). Ritorna le definizioni annullate.
   */
  coviPersi(ctx) {
    const S = this._seguito(ctx), via = [];
    if (!S || typeof S.covo !== 'function') return via;
    for (const a of [...this.attivi]) {
      if (!Object.values(a.legami || {}).some(l => l && l.covo && !S.covo(l.id))) continue;
      this.annulla(a, 'covo');
      via.push(this.def(a.id));
    }
    return via;
  },
  /** Cosa costa rinunciare, scritto per il diario. */
  costoRinunciaTesto(ist) {
    const r = this._costoRinuncia(this.def(ist.id)), parti = [];
    if (r.onore) parti.push('Onore ' + r.onore);
    if (r.rep && r.rep.committente && ist.committente) parti.push('stima della ' + ist.committente.nome);
    return parti.length ? 'costa: ' + parti.join(', ') : 'non costa nulla';
  },
  esperienza(punti, chiave) {
    if (typeof Knight !== 'undefined' && typeof Knight.aggiungiEsperienza === 'function') Knight.aggiungiEsperienza(punti, chiave);
    else this.espInAttesa += punti;
  },
  /** Scadenze (chiamato quando passa il tempo): ritorna le definizioni degli incarichi appena scaduti. */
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
  /** Righe per i Propositi del diario: un incarico per riga, con le sue tappe giocabili. */
  propositi() {
    const ora = this.minutiOra();
    return this.attivi.map(a => {
      const d = this.def(a.id), attive = this.tappeAttive(a);
      const mete = attive.filter(t => !this.tappa(a, t).nascosta).map(t => ({ tid: t, proposito: this.testo(this.tappa(a, t).proposito || '', a), meta: this.metaDi(a, t), ore: this.tappa(a, t).ore }));
      return { ist: a, id: a.id, titolo: d.titolo, committente: a.committente, mete,
        resta: a.scade != null ? Math.max(0, a.scade - ora) : null, rinuncia: this.costoRinunciaTesto(a) };
    });
  },

  // ─── Spunti legati a un posto (richiesta del cardine, 12/12/2026) ─────────────────────────────────────────────
  // Una voce vera che promette qualcosa in un posto preciso lascia uno spunto su quel sito: arrivandoci, chi gestisce
  // il posto (main.js: la grotta, apriGrotta) lo risolve una volta sola. { sito: id, chiave, giorno }.
  spunti: [],
  SPUNTI_CHIAVI: { 'grotta.voce': ['grotta'], 'naturale.voce': ['naturale'] },          // chiave → tipi di sito che la sanno risolvere
  /** Lega uno spunto al sito `s` (uno per sito e chiave). Ritorna true se nuovo. */
  spunto(s, chiave, giorno = 0) {
    if (!s || s.id == null || !this.SPUNTI_CHIAVI[chiave] || !this.SPUNTI_CHIAVI[chiave].includes(s.tipo)) return false;
    if (this.spunti.some(x => x.sito === s.id && x.chiave === chiave)) return false;
    this.spunti.push({ sito: s.id, chiave, giorno });
    return true;
  },
  /** Lo spunto `chiave` sul sito `id`, se c'è; con `risolvi` lo toglie. */
  spuntoDi(id, chiave, risolvi = false) {
    const i = this.spunti.findIndex(x => x.sito === id && x.chiave === chiave);
    if (i < 0) return null;
    const x = this.spunti[i];
    if (risolvi) this.spunti.splice(i, 1);
    return x;
  },

  // ─── Salvataggio ───────────────────────────────────────────────────────────
  toJSON() {
    return { attivi: this.attivi, chiusi: this.chiusi, annunciati: this.annunciati, fatti: this.fatti, espInAttesa: this.espInAttesa,
      spunti: this.spunti, semePaniere: this.semePaniere };
  },
  fromJSON(d) {
    d = d || {};
    this.attivi = (Array.isArray(d.attivi) ? d.attivi : []).filter(a => this.def(a.id) && Array.isArray(a.aperte));
    for (const a of this.attivi) {
      a.fatte = a.fatte || []; a.dentro = a.dentro || {}; a.legami = a.legami || {};
      const def = this.def(a.id);
      // Tappe rinominate nel catalogo (12/12/2026, la lettera: 'destinatario' → 'pieve' o 'ospizio', il guado non più
      // obbligatorio): il salvataggio riprende con le tappe nuove, sulla meta che aveva già.
      for (const [vecchia, nuova] of Object.entries(def.rinominate || {})) {
        if (!def.tappe[vecchia]) {                        // la tappa non c'è più: la sua meta e il suo posto alla nuova
          if (a.legami[vecchia] && !a.legami[nuova.tappa]) a.legami[nuova.tappa] = a.legami[vecchia];
          delete a.legami[vecchia];
          const k = a.aperte.indexOf(vecchia);
          if (k >= 0) a.aperte.splice(k, 1, ...(a.aperte.includes(nuova.tappa) ? [] : [nuova.tappa]));
        }
        // Tappe che nel salvataggio di prima non si erano ancora aperte (nessuna di `apre` aperta o fatta): si aprono
        // quelle con la loro meta.
        const apre = nuova.apre || [];
        if (apre.length && a.aperte.includes(vecchia) && !apre.some(t => a.aperte.includes(t) || a.fatte.includes(t)))
          for (const t of apre) if (def.tappe[t] && (!def.tappe[t].dove.sito || a.legami[t])) a.aperte.push(t);
      }
      // Tappe che il catalogo non ha più: via (un incarico senza tappe aperte resta per la scadenza o la rinuncia).
      a.aperte = a.aperte.filter(t => def.tappe[t]);
    }
    this.chiusi = Array.isArray(d.chiusi) ? d.chiusi : [];
    this.annunciati = Array.isArray(d.annunciati) ? d.annunciati : [];
    this.fatti = Array.isArray(d.fatti) ? d.fatti : [];
    this.espInAttesa = +d.espInAttesa || 0;
    this.spunti = Array.isArray(d.spunti) ? d.spunti : [];
    this.semePaniere = Number.isFinite(d.semePaniere) ? d.semePaniere : null;   // salvataggi di prima: il seme del mondo
  },
};
