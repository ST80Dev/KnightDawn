// Knight Dawn — Catalogo eventi delle porte: la Veglia (garzone di stalla, G1 passo 2) e i lavori a giornata e i servizi
// di borghi, villaggi, ovili e mulini (G1, «Veglia più lunga», docs/EARLY_GAME.md §7). Alla porta di un edificio si apre
// la sua Carta del cronista con questi eventi (aperti per id, non dal pescaggio casuale: vedi vegliaEventoPer). Ogni
// azione costa la sua durata in minuti di gioco (GDD §3, «Azioni di persona»); orari: lavori, mercato e maestro da Prima
// a Nona, taverna fino a Vespri, di notte tutto chiuso tranne la stalla dove si dorme.
//
// Arco della Veglia: lavori per oro, nel borgo e fuori (villaggi, ovili, mulini: «farsi conoscere nel contado») → sala
// d'armi fino a Scudiero → prima battaglia (incontri con gli animali fuori porta) → cappella per l'investitura, che chiude
// la Veglia e promuove a Cavaliere Errante. Dopo l'investitura i lavori a giornata e i servizi (botteghe, taverna,
// guaritore, cappella) restano aperti ovunque; chiudono le lezioni del maestro e il palazzo del borgo di partenza.
// Ogni lavoro si fa una volta al giorno per luogo (Knight.lavoroFatto): per guadagnare bisogna girare.
//
// Il motore 3D passa nel contesto (Events.applyEffects(effetti, extra)): casata (nome della casata della rocca di
// partenza), luogo (la porta aperta: { id, partenza, sito: tipo del sito o null, … }), edificio (tipo dell'edificio),
// dormi({ dove, forza, salute }) → testo, mangia() (il pasto del giorno), notizia(foglio). Senza (prove in Node) gli
// effetti che li usano non fanno nulla. Un'opzione con `apre: 'mercato'` apre la bottega dell'edificio (js/data/items.js,
// NEGOZI) invece di applicare effetti; un'opzione con `mostra(ctx)` falso non compare. `prereqLabel` può essere una
// funzione(ctx): dice solo ciò che manca.

// Soglie e prezzi [DA BILANCIARE] per una Veglia di 4–7 giorni di gioco giocando in modo misto (docs/EARLY_GAME.md §7,
// decisione dell'utente dell'08/12/2026, misurata con tools/simula_economia.js: paghe dei lavori +1, 3 lezioni,
// incarichi della Veglia a 4–8 oro, svenendo si perde metà dell'oro; prima 10–12 giorni, decisi il 30/11/2026).
const VEGLIA_SOGLIA_INVESTITURA = 30;   // oro per farsi armare
const VEGLIA_SOGLIA_ADDESTRAMENTO = 3;  // sessioni col maestro → scudiero (erano 5; 08/12/2026)
const VEGLIA_SOGLIA_CONTADO = 3;        // luoghi diversi fuori dal borgo di partenza dove si è lavorato
const VEGLIA_PREZZO_LEZIONE = 2;        // oro per sessione col maestro d'armi
const VEGLIA_PREZZO_STANZA = 2;         // oro per una notte in taverna
const VEGLIA_PREZZO_FIENILE = 1;        // oro per il fienile fuori dal borgo di partenza (lì è gratis: ti conoscono)
const VEGLIA_PREZZO_CURA = 2;           // oro per farsi medicare
// Forza del pasto (decisione dell'utente, 12/12/2026: «rendere il pasto più utile»; erano 5 e 0): pasto caldo in taverna, e
// quello offerto da certi lavori (ovile, campi, pieve). Il pane dallo zaino: js/data/items.js.
const VEGLIA_FORZA_PASTO = { taverna: 15, offerto: 8 };

const _inVeglia = () => (typeof Calendar !== 'undefined' && Calendar.inVeglia);
// Gli eventi delle porte si aprono solo da una porta (ctx.luogo): mai dal pescaggio casuale.
const _allaPorta = (ctx) => !!(ctx && ctx.luogo);
const _vegliaCond = (ctx) => _allaPorta(ctx) && _inVeglia() && !!ctx.luogo.partenza;
const _partenza = (ctx) => !!(ctx && ctx.luogo && ctx.luogo.partenza);
const _sito = (ctx) => (ctx && ctx.luogo && ctx.luogo.sito) || null;   // 'villaggio', 'ovile', 'mulino', … o null (borgo)
// Ora canonica: 0 Prima, 1 Terza, 2 Sesta, 3 Nona, 4 Vespri, 5 Compieta, 6 Mattutino, 7 Lodi.
const _ora = () => (typeof Calendar !== 'undefined' ? Calendar.indiceNelGiorno() : 0);
const _giornoVg = () => (typeof Calendar !== 'undefined'
  ? Math.floor((Calendar.passiTotali + (Calendar.frazione || 0)) / CALENDAR.PASSI_PER_GIORNO) : 0);
const _diGiorno = () => _ora() <= 3;            // Prima–Nona: lavori, mercato, maestro, guaritore
const _taverna = () => _ora() <= 4;             // fino a Vespri compreso
const _sera = () => _ora() >= 4;                // da Vespri: si va a dormire
// Fasce del giorno per i testi che dicono l'ora (segnalazione dell'utente, 12/12/2026: «stamattina», «al tramonto», «la
// sera» detti a qualunque ora). Indice canonico → fascia: Prima e Terza mattina, Sesta e Nona mezzogiorno e pomeriggio,
// Vespri e Compieta sera, Mattutino e Lodi notte. _alOra({ mattina, mezzogiorno, sera, notte }) è un testo che si legge
// quando serve (main.js frasiDi: racconti e reply dopo gli effetti, cioè all'ora in cui il lavoro finisce); una fascia
// assente prende `altrimenti`. tools/verifica_incarichi.js (oreNeiTesti) controlla che nessun testo dica un'ora fuori posto.
const FASCE_ORA = ['mattina', 'mattina', 'mezzogiorno', 'mezzogiorno', 'sera', 'sera', 'notte', 'notte'];
const _fascia = () => FASCE_ORA[_ora()] || 'mattina';
const _alOra = (v) => () => (v[_fascia()] != null ? v[_fascia()] : v.altrimenti);
const _casata = (ctx) => (ctx && ctx.casata) || 'la casata';

/**
 * Un lavoro a giornata: oro, fatica e tempo; una volta al giorno per luogo. Fuori dal borgo di partenza conta per il
 * contado (requisito dell'investitura). `extra`: effetti in più (mancia, pasto…).
 */
function vegliaLavoro(id, { text, ore, oro, forza, extra = [], racconto, reply, mostra, pesante = false }) {
  // `pesante`: chi è stremato dalla fame non ce la fa (Knight.statoFame).
  const stremato = (ctx) => pesante && ctx.knight.statoFame && ctx.knight.statoFame() === 'stremato';
  return {
    text: text + ' (' + ore + (ore === 1 ? ' ora' : ' ore') + ')',
    mostra,
    prereq: ctx => _diGiorno() && !stremato(ctx) && !(ctx.luogo && ctx.knight.lavoroFatto(ctx.luogo.id, id, _giornoVg())),
    prereqLabel: ctx => (!_diGiorno() ? '(di giorno, fino a Nona)' : stremato(ctx) ? '(sei stremato dalla fame: prima mangia)'
      : '(già fatto oggi qui: torna domani o cerca altrove)'),
    effects: [
      { type: 'oro', delta: oro }, { type: 'forza', delta: -forza }, { type: 'tempo', minuti: ore * 60 },
      ...extra,
      ctx => {
        if (!ctx.luogo) return;
        const nuovo = ctx.knight.segnaLavoro(ctx.luogo.id, id, _giornoVg(), !ctx.luogo.partenza);
        if (nuovo && _inVeglia()) {
          const n = ctx.knight.contado.length;
          ctx.log(n >= VEGLIA_SOGLIA_CONTADO ? 'Nel contado ormai ti conoscono: il tuo nome gira fra i villaggi.'
            : 'Un luogo in più dove sanno chi sei (' + n + ' su ' + VEGLIA_SOGLIA_CONTADO + ').');
        }
      },
    ],
    racconto, reply,
  };
}

/**
 * Investitura (G1 passo 6): paga, chiude la Veglia (calendario ufficiale: il motore 3D porta prima l'ora a Prima, così
 * si parte da Passo 1), promuove a Cavaliere Errante, consegna il primo kit e registra la via scelta. `via`: 'giurata'
 * (fedeltà alla casata di partenza, ctx.casataPartenza) o 'ventura'. In G1 la via si registra soltanto: gli effetti
 * arrivano con G3 (docs/FACTIONS.md §3). La reputazione +1 con la casata di partenza vale per entrambe le vie.
 */
function vegliaInvestitura(ctx, via) {
  const k = ctx.knight;
  k.oro = Math.max(0, k.oro - VEGLIA_SOGLIA_INVESTITURA);
  if (typeof Calendar !== 'undefined' && Calendar.fineVeglia) Calendar.fineVeglia();
  k.promuovi('errante');
  k.equip.arma     = k.equip.arma     || 'Spada da arme';
  k.equip.armatura = k.equip.armatura || 'Giaco di cuoio';
  k.equip.viaggio  = k.equip.viaggio  || 'Mantello da viandante';
  k.via = via === 'giurata' ? 'giurata' : 'ventura';
  k.signore = k.via === 'giurata' && ctx.casataPartenza ? ctx.casataPartenza.id : null;
  if (ctx.casataPartenza) k.cambiaRep(ctx.casataPartenza.id, 1, ctx.casataPartenza.nome);
}

/** Cosa manca per l'investitura (testi brevi), dallo stato del cavaliere; vuoto se è pronto. */
function vegliaMancaInvestitura(k) {
  const m = [];
  if (k.rango === 'garzone') m.push('scudiero');
  if (!k.primaSangue) m.push('prima battaglia');
  if ((k.contado || []).length < VEGLIA_SOGLIA_CONTADO) m.push('conosciuto in ' + VEGLIA_SOGLIA_CONTADO + ' luoghi del contado');
  if (k.oro < VEGLIA_SOGLIA_INVESTITURA) m.push(VEGLIA_SOGLIA_INVESTITURA + ' oro');
  return m;
}

// ─── Edifici del borgo di partenza → evento ─────────────────────────────────
// tipo dell'edificio (js/3d/edifici3d.js, EDIFICI) → id dell'evento. Se la rocca non ha la sala d'armi, il maestro sta
// all'armeria; se manca anche quella, nel palazzo del signore.
const VEGLIA_EDIFICI = {
  stalla: 'veglia.stalla', scuderia: 'veglia.stalla',
  taverna: 'veglia.taverna',
  salaArmi: 'veglia.saladarmi',
  armeria: 'veglia.mercato', fabbro: 'veglia.mercato', loggia: 'veglia.mercato', loggiaGrande: 'veglia.mercato', merciaio: 'veglia.mercato',
  pozzo: 'veglia.commissioni', cucina: 'veglia.commissioni', cantina: 'veglia.commissioni',
  cappella: 'veglia.cappella', chiesa: 'veglia.cappella',
  guaritore: 'veglia.guaritore', infermeria: 'veglia.guaritore',
  palazzetto: 'veglia.palazzo', palazzoMinore: 'veglia.palazzo', palazzo: 'veglia.palazzo', palazzoMaggiore: 'veglia.palazzo',
  mulino: 'veglia.mulino', casa: 'veglia.casa', lavatoio: 'veglia.fonte',
  foresteria: 'veglia.foresteria', dormitorio: 'veglia.foresteria', ospizio: 'veglia.foresteria',
  eremo: 'veglia.eremo',                 // la cella dell'eremita (CASE, #631)
  sentinella: 'veglia.valico', corpoGuardia: 'veglia.valico',   // la torre del valico (CASE, #634)
};

/** Id dell'evento della Veglia per un edificio, sapendo quali tipi ha il luogo di partenza (Set), o null. */
function vegliaEventoPer(tipo, presenti) {
  if (!presenti.has('salaArmi')) {
    if (tipo === 'armeria') return 'veglia.saladarmi';
    if (!presenti.has('armeria') && /^palazz/.test(tipo)) return 'veglia.saladarmi';
  }
  return VEGLIA_EDIFICI[tipo] || null;
}

/**
 * Evento da mostrare alla porta, dato l'id del suo ruolo (vegliaEventoPer), il tipo dell'edificio e il contesto (con
 * ctx.luogo): la stalla di un ovile ha il suo evento; se l'evento del ruolo qui non vale (lezioni finite, palazzo di un
 * altro borgo) si ripiega sull'evento proprio dell'edificio (l'armeria che faceva da sala d'armi torna bottega). O null.
 */
function vegliaEventoDaMostrare(id, tipo, ctx) {
  if (tipo === 'stalla' && _sito(ctx) === 'ovile') id = 'veglia.ovile';
  if (tipo === 'cappella' && _sito(ctx) === 'eremo') id = 'veglia.eremo.cappella';   // all'eremo la cappella è senza chierico
  const vale = (ev) => ev && (!ev.condition || ev.condition(ctx));
  const ev = id ? Events.getById(id) : null;
  if (vale(ev)) return ev;
  const proprio = VEGLIA_EDIFICI[tipo];
  const alt = proprio && proprio !== id ? Events.getById(proprio) : null;
  return vale(alt) ? alt : null;
}

// Nome della casata della rocca di partenza, dal seme del mondo: registro anglo-fantasy (docs/GDD.md §2 «Culture e
// nomi»), varianti di casate minori dei romanzi e delle serie di riferimento. Provvisorio: G3 genera tutte le casate
// (con i nomi divisi per area: nord, centro, sud) e riprende questo nome.
const VEGLIA_CASATE = [
  'Ashford', 'Blackmoor', 'Caswold', 'Daynor', 'Dustane', 'Fossway', 'Glovern', 'Hornwold', 'Karstane', 'Mallistor',
  'Manderlane', 'Mormount', 'Redwynne', 'Ryswold', 'Swanmere', 'Tarlow', 'Westerlyn', 'Whentmoor', 'Cargill', 'Strongharrow',
  'Morthane', 'Valdris', 'Amrothe', 'Lossarn', 'Eorling', 'Durenhall', 'Sommerlane', 'Torane', 'Holmgarde', 'Vancel',
];
function vegliaNomeCasata(seme) {
  const n = Math.abs(Math.floor(seme || 0)) % VEGLIA_CASATE.length;
  return 'Casata ' + VEGLIA_CASATE[n];
}

// Voci raccolte servendo in taverna: i modelli stanno in js/data/voci.js (VOCI.taverna), composti con i luoghi veri vicini
// (ctx.valoriVoci, main.js) e pescati dal seme senza ripetere. Senza (prove in Node) i modelli che non nominano luoghi.
function vegliaVoceTaverna(v = {}) {
  if (typeof VOCI === 'undefined' || typeof Voci === 'undefined') return 'Si dice che a oriente, tra le rovine, qualcosa si muova di notte.';
  const lista = VOCI.taverna.filter((t) => Voci.puo(t, v));
  const t = Voci.pesca('taverna.' + lista.length, lista);
  // La voce che promette qualcosa in una grotta vera lascia lo spunto lì (Incarichi.spunto, js/incarichi.js).
  if (t && t.includes('{grotta}') && v._grotta && typeof Incarichi !== 'undefined' && Incarichi.spunto) Incarichi.spunto(v._grotta, 'grotta.voce', v._giorno ?? 0);
  return Voci.componi(t, v);
}

// ─── Consigli per la striscia degli avvisi (js/3d/avvisi.js) ──────────────────
// Suggerimenti non espliciti, scritti dentro il mondo, calcolati dallo stato del garzone. Dal più urgente; la striscia ne
// mostra al più tre a turno. Solo durante la Veglia (dopo l'investitura arriveranno quelli delle missioni, G4).
// ctx: { knight, ora (indice canonico 0–7, vedi _ora), mangiato (oggi), pastoNelloZaino, presenti }.
// presenti: Map tipo → 'borgo' | 'rocca' degli edifici del luogo di partenza (main.js), o null se non si sa ancora: i consigli
// nominano solo edifici che ci sono, con dove stanno. Ogni consiglio porta `edifici` (i tipi nominati) per la verifica.
const VEGLIA_STALLE = ['stalla', 'scuderia'];
const VEGLIA_COMMISSIONI = ['pozzo', 'cucina', 'cantina'];
/** Il primo tipo di `tipi` presente nel luogo di partenza (o il primo, se non si sa), o null. */
function vegliaPresente(presenti, tipi) {
  if (!presenti) return tipi[0];
  return tipi.find((t) => presenti.has(t)) ?? null;
}
/** «alla stalla del borgo», «al pozzo del castello»: l'edificio col suo luogo, con la preposizione. */
function vegliaDove(presenti, tipo) {
  const nomi = { stalla: 'alla stalla', scuderia: 'alla scuderia', pozzo: 'al pozzo', cucina: 'in cucina', cantina: 'in cantina',
    guaritore: 'dal guaritore', infermeria: 'all\'infermeria', taverna: 'alla taverna', loggia: 'alla loggia del mercato',
    loggiaGrande: 'alla loggia del mercato', cappella: 'alla cappella', chiesa: 'alla chiesa' };
  const dove = presenti && presenti.get(tipo);
  const nome = dove && (tipo === 'cucina' || tipo === 'cantina') ? 'nella ' + tipo : (nomi[tipo] || tipo);
  return nome + (dove === 'borgo' ? ' del borgo' : dove === 'rocca' ? ' del castello' : '');
}
/** Il bando d'inizio della Veglia: dove cercano braccia, solo fra gli edifici che ci sono. → { testo, edifici }. */
function vegliaBando(presenti, v = {}) {
  const lavori = [vegliaPresente(presenti, VEGLIA_STALLE), vegliaPresente(presenti, VEGLIA_COMMISSIONI)].filter(Boolean);
  const dove = lavori.map((t) => vegliaDove(presenti, t));
  const elenco = dove.length ? dove.join(' e ') : 'nel borgo';
  const lista = typeof VOCI !== 'undefined' ? VOCI.bando : ['Il castellano fa sapere: {lavori} cercano braccia. Si paga a sera.'];
  const t = typeof Voci === 'undefined' ? lista[0].replace('{lavori}', elenco) : Voci.fissaComposta(lista, { ...v, lavori: elenco }, 'bando');
  return { testo: t.charAt(0).toUpperCase() + t.slice(1), edifici: lavori };
}
// ─── Lavoro nel contado: i luoghi vicini dove si lavora davvero ───────────────────────────────────────────────────
// Segnalazione dell'utente (07/12/2026): i consigli mandavano «nei villaggi qui intorno», e nelle frazioni non c'è
// niente da fare. Porte con un lavoro a giornata (vegliaLavoro): stalla (ovile), mulino, locanda, fabbro, pieve.
const VEGLIA_PORTE_LAVORO = ['stalla', 'mulino', 'taverna', 'mercato', 'cappella', 'casa'];   // casa: lavoro nei campi (veglia.casa, CASE)
/**
 * I siti più vicini a `da` con una porta di lavoro (Incarichi.serviziSito), non ancora nel contado (`conosciuti`: id
 * 's<n>'), raggiungibili (`va`), entro `entro` m: al più `quanti`, dal più vicino. → [{ id, tipo, x, z, d, sito }].
 */
function vegliaLavoriVicini(siti, da, conosciuti = [], va = null, quanti = 2, entro = 8000) {
  if (!siti || !da || typeof Incarichi === 'undefined') return [];
  const out = [];
  for (const s of siti) {
    if (s.tipo !== 'villaggio' && s.tipo !== 'ovile' && s.tipo !== 'mulino') continue;
    const d = Math.hypot(s.x - da.x, s.z - da.z);
    if (d > entro || d < 300 || conosciuti.includes('s' + s.id)) continue;
    const serv = Incarichi.serviziSito(s) || [];
    if (!serv.some((r) => VEGLIA_PORTE_LAVORO.includes(r)) || (va && !va(s))) continue;
    out.push({ id: 's' + s.id, tipo: s.tipo, x: s.x, z: s.z, d, sito: s });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, quanti);
}
/** «al mulino di Fontebassa, a nord-est, a un'ora di cammino»: l = { tipo, nome, dove }. */
function vegliaLavoroDove(l) {
  const cosa = l.tipo === 'mulino' ? 'al mulino' : l.tipo === 'ovile' ? 'all\'ovile' : 'al villaggio';
  return cosa + (l.nome ? ' di ' + l.nome : '') + (l.dove ? ', ' + l.dove : '');
}
/**
 * Un consiglio con le sue parole del giorno (js/data/voci.js, VOCI.consigli): stesso senso, frase diversa fra un giorno e
 * l'altro e fra un mondo e l'altro, ma la stessa per tutto il giorno. Senza Voci (prove vecchie) la prima variante.
 */
function vegliaFrase(chiave, v = {}, giorno = null) {
  const lista = typeof VOCI !== 'undefined' ? VOCI.consigli[chiave] : null;
  if (!lista) return '';
  const g = giorno ?? (typeof Calendar !== 'undefined' ? Calendar.giornoVeglia : 0);
  return typeof Voci === 'undefined' ? lista[0] : Voci.fissaComposta(lista, v, 'consiglio', chiave, g);
}
function vegliaConsigli(ctx) {
  if (!_inVeglia()) return [];
  const k = ctx.knight, out = [], P = ctx.presenti || null, g = ctx.giorno ?? null;
  const add = (peso, chi, chiave, v = {}, edifici = []) => out.push({ peso, chi, testo: vegliaFrase(chiave, { signore: ctx.signore, ...v }, g), edifici });
  const lezioni = k.addestramento || 0, contado = (k.contado || []).length;
  const stalla = vegliaPresente(P, VEGLIA_STALLE), taverna = vegliaPresente(P, ['taverna']);
  const guaritore = vegliaPresente(P, ['guaritore', 'infermeria']), loggia = vegliaPresente(P, ['loggia', 'loggiaGrande']);
  const cappella = vegliaPresente(P, ['cappella', 'chiesa']);
  const della = (t) => vegliaDove(P, t).replace(/^alla /, 'della ').replace(/^al /, 'del ');
  if (k.salute.cur < k.salute.max * 0.3) {
    if (guaritore) add(90, 'Voce di popolo', 'feritoCura', { dove: vegliaDove(P, guaritore) }, [guaritore]);
    else add(90, 'Voce di popolo', 'feritoRiposo');
  }
  if (!ctx.mangiato && !ctx.pastoNelloZaino && ctx.ora >= 2 && ctx.ora <= 4) {
    if (taverna) add(80, "L'oste", 'fameOste', {}, [taverna]);
    else if (loggia) add(80, 'Voce di popolo', 'fameLoggia', { dove: vegliaDove(P, loggia) }, [loggia]);
  }
  if (ctx.ora >= 4) {
    if (taverna && stalla) add(70, 'Voce di popolo', 'seraTavernaStalla', { della: della(stalla) }, [taverna, stalla]);
    else if (stalla) add(70, 'Voce di popolo', 'seraStalla', { della: della(stalla) }, [stalla]);
    else if (taverna) add(70, 'Voce di popolo', 'seraTaverna', {}, [taverna]);
  }
  if (k.forza.cur < 25) add(60, 'Detto del maestro', 'stanco');
  if (k.rango === 'garzone') {
    if (lezioni === 0 && k.oro < VEGLIA_PREZZO_LEZIONE) {
      if (stalla) add(40, 'Voce di cortile', 'maestroLavoro', { dove: vegliaDove(P, stalla) }, [stalla]);
      else add(40, 'Voce di cortile', 'maestroLavoroNessuno');
    } else if (lezioni === 0) add(40, 'Detto del maestro', 'maestroPaga');
    else add(40, 'Voce di cortile', 'maestroLezioni');
  } else if (!k.primaSangue) {
    add(40, 'Bando del signore', 'signoreBestie');
  } else if (contado < VEGLIA_SOGLIA_CONTADO) {
    add(40, 'Il cappellano', 'cappellanoContado');
  } else if (k.oro < VEGLIA_SOGLIA_INVESTITURA) {
    add(40, 'Il cappellano', 'cappellanoOro', { oro: VEGLIA_SOGLIA_INVESTITURA });
  } else {
    const casa = cappella === 'chiesa' ? 'chiesa' : 'cappella';
    add(40, 'Il cappellano', 'cappellanoCandele', { casa: 'della ' + casa, casanome: casa }, cappella ? [cappella] : []);
  }
  // Il contado: solo luoghi veri, vicini, dove c'è davvero un lavoro (ctx.lavoro, vegliaLavoriVicini); senza, niente consiglio.
  const lavoro = ctx.lavoro || [];
  if (contado < VEGLIA_SOGLIA_CONTADO && (lezioni >= 1 || k.oro >= 6) && lavoro.length) {
    out.push({ peso: 30, chi: 'Voce di popolo', edifici: [], luoghi: lavoro.map((l) => l.id),
      testo: vegliaFrase('contado', { lavori: lavoro.map(vegliaLavoroDove).join(' e ') }, g) });
  }
  if (k.rango === 'garzone' && k.oro >= VEGLIA_PREZZO_LEZIONE + 2 && lezioni < VEGLIA_SOGLIA_ADDESTRAMENTO && loggia) {
    add(20, 'Voce di cortile', 'paneLoggia', { dove: vegliaDove(P, loggia) }, [loggia]);
  }
  return out.sort((a, b) => b.peso - a.peso);
}

// ─── Fienile: gratis nel borgo di partenza (ti conoscono), una moneta altrove ─────
// Riposo notturno (richiesta dell'utente, 07/12/2026: «non ho mai trovato dove dormire»): ogni scelta per la notte è in
// elenco anche di giorno, con «(da Vespri)», e anche a porta chiusa (anchiChiuso: main.js, mostraEvento). Qualità:
// letto in taverna > ospitalità dei frati > un tetto in un villaggio > fienile > all'aperto (R). Prezzi dal luogo
// (ctx.prezzoNotte, main.js: classe del luogo e carestia); senza (prove in Node) quelli della Veglia.
const _prezzoNotte = (ctx, q, base) => (ctx && ctx.prezzoNotte ? ctx.prezzoNotte(q) : base);
const _fienileGratis = (ctx) => _partenza(ctx);
// Quanto ristora la notte (ctx.stimaSonno: main.js, testoSonno), solo da Vespri: «+34 Forza, +5 Salute». Senza (Node): ''.
const _sonno = (ctx, o, prima = ' (') => (ctx && ctx.stimaSonno && _sera() ? prima + ctx.stimaSonno(o) + (prima === ' (' ? ')' : '') : '');
const _fienile = {
  anchiChiuso: true,
  text: ctx => (_fienileGratis(ctx) ? 'Dormire nel fienile' + _sonno(ctx, { salute: 5 })
    : 'Dormire nel fienile (' + _prezzoNotte(ctx, 'fienile', VEGLIA_PREZZO_FIENILE) + ' oro' + _sonno(ctx, { salute: 5 }, '; ') + ')'),
  prereq: ctx => _sera() && (_fienileGratis(ctx) || ctx.knight.oro >= _prezzoNotte(ctx, 'fienile', VEGLIA_PREZZO_FIENILE)),
  prereqLabel: ctx => (!_sera() ? '(da Vespri)' : '(servono ' + _prezzoNotte(ctx, 'fienile', VEGLIA_PREZZO_FIENILE) + ' oro)'),
  effects: [ ctx => {
    if (!_fienileGratis(ctx)) ctx.knight.oro = Math.max(0, ctx.knight.oro - _prezzoNotte(ctx, 'fienile', VEGLIA_PREZZO_FIENILE));
    if (ctx.dormi) ctx.log(ctx.dormi({ dove: 'nel fienile', salute: 5 }));
  } ],
  racconto: ['Ti scavi un giaciglio nel fieno, sopra le poste.', 'Le bestie sbuffano nel buio; da qualche parte un topo rosicchia.',
    'Il sonno arriva pesante.', 'Il gallo ti sveglia prima dell\'alba.'],
  reply: 'La paglia punge, le bestie sbuffano nel buio. Ma è caldo.',
};

// ─── Eremo (CASE, #631): la cella dell'eremita e la sua cappella ─────────────────────────────────────────────
// L'eremita cura chi arriva ferito, una volta al giorno (ristoro 'giorno': Events.tipoRistoro), e non chiede nulla;
// un'offerta si lascia nella cappella. [Valori decisi da Claude, DA TARARE.]
const VEGLIA_EREMO = { cura: 20, minuti: 90 };
Events.register({
  id: 'veglia.eremo', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: 'La cella dell\'eremita',
  text: ctx => (ctx.knight.salute.cur < ctx.knight.salute.max
    ? 'L\'eremita alza gli occhi dal libro e guarda come ti muovi, prima ancora di guardarti in faccia. «Siediti. Il sangue si vede anche sotto la polvere.»'
    : 'Una stanza di pietra, un pagliericcio, erbe appese a seccare. L\'eremita alza gli occhi dal libro. «Pace a te. Qui non c\'è niente da prendere, ma c\'è da sedersi.»'),
  tone: 'neutro', portata: 'marginale',
  options: [
    { text: 'Farti medicare le ferite', ristoro: 'giorno',
      prereq: ctx => ctx.knight.salute.cur < ctx.knight.salute.max, prereqLabel: '(non sei ferito)',
      effects: [ { type: 'salute', delta: VEGLIA_EREMO.cura }, { type: 'tempo', minuti: VEGLIA_EREMO.minuti } ],
      racconto: ['L\'eremita lava le ferite con acqua e aceto, senza fretta.', 'Un impiastro di erbe amare, una fascia di lino pulito.',
        '«Non ringraziare me. Ringrazia chi ha fatto crescere le erbe.»'],
      reply: 'Le ferite tirano meno. L\'eremita torna al suo libro come se tu non ci fossi più.' },
    { text: 'Sederti a parlare con lui', effects: [ { type: 'volonta', delta: 3 }, { type: 'tempo', minuti: 40 } ],
      reply: 'Parla poco, e di cose lontane: le stagioni, i lupi, la gente che passa e quella che non torna. Quando ti alzi, la strada sembra più corta.' },
    { text: 'Andartene', effects: [] },
  ],
});
Events.register({
  id: 'veglia.eremo.cappella', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: 'La cappella dell\'eremo',
  text: 'Una cappella piccola come una stalla, imbiancata a calce. Un lume acceso davanti a un\'immagine consumata dai baci; nessuno a guardia.',
  tone: 'neutro', portata: 'marginale',
  options: [
    { text: 'Pregare un poco', effects: [ { type: 'volonta', delta: 2 }, { type: 'tempo', minuti: 20 } ],
      reply: 'Il silenzio qui pesa meno che altrove.' },
    { text: 'Lasciare un\'offerta per il lume (1 oro)', prereq: ctx => ctx.knight.oro >= 1, prereqLabel: '(serve 1 oro)',
      effects: [ { type: 'oro', delta: -1 }, { type: 'tempo', minuti: 10 } ],
      reply: 'La moneta tintinna nella cassetta di legno. Fuori, l\'eremita fa un cenno col capo.' },
    { text: 'Andartene', effects: [] },
  ],
});

// ─── Torre del valico (CASE, #634): le guardie del passo ─────────────────────────────────────────────────────────
// Notizie della strada e, da Vespri, una branda nel corpo di guardia per poco (meno della taverna). [DA TARARE]
Events.register({
  id: 'veglia.valico', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: 'La torre del valico',
  text: 'Un fuoco basso, lance appoggiate al muro, un registro aperto sul tavolo. La guardia di turno ti squadra dalla testa ai piedi, poi torna a guardare la strada.',
  tone: 'neutro', portata: 'marginale',
  options: [
    { text: 'Chiedere com\'è la strada oltre il passo', effects: [ { type: 'tempo', minuti: 15 } ],
      reply: ctx => _alOra({ mattina: '«Stamattina è salito solo un carro di sale. ', mezzogiorno: '«A quest\'ora passa poca gente. ', altrimenti: '«Col buio non sale nessuno, se ha giudizio. ' })()
        + '«Di là la strada scende per boschi fitti: chi viaggia solo, viaggi di giorno. E se vedi fumo fra gli alberi, giraci largo.»' },
    {
      anchiChiuso: true,
      text: ctx => 'Una branda nel corpo di guardia (1 oro' + _sonno(ctx, { forza: 6, salute: 3 }, '; ') + ')',
      prereq: ctx => _sera() && ctx.knight.oro >= 1,
      prereqLabel: ctx => (!_sera() ? '(da Vespri)' : '(serve 1 oro)'),
      effects: [
        ctx => { ctx.knight.oro = Math.max(0, ctx.knight.oro - 1); },
        ctx => { if (ctx.dormi) ctx.log(ctx.dormi({ dove: 'nel corpo di guardia', forza: 6, salute: 3 })); },
      ],
      racconto: ['Una branda dura sotto la finestra, una coperta che sa di fumo.', 'A ogni cambio della guardia, passi pesanti sulla scala.',
        'All\'alba qualcuno ti scuote: «In piedi, viandante. La strada è libera.»'],
      reply: 'Hai dormito poco, ma al coperto e con le lance a fare la guardia.',
    },
    { text: 'Andartene', effects: [] },
  ],
});

// ─── Stalla: lavoro e letto ──────────────────────────────────────────────────
Events.register({
  id: 'veglia.stalla', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: 'La stalla',
  text: 'Odore di paglia e di cavallo. I box vanno puliti, le bestie strigliate e nutrite. Lavoro di braccia, paga onesta — e un posto nel fienile per dormire.',
  tone: 'contemplativo', portata: 'marginale',
  options: [
    vegliaLavoro('stalla', {
      text: 'Strigliare e accudire i cavalli', ore: 3, oro: 3, forza: 12,
      racconto: ['Riempi le mangiatoie di biada e cambi la paglia nei box.', 'Strigli il baio, poi il grigio, poi la giumenta che morde.',
        _alOra({ mattina: 'Spali il letame finché le braccia non bruciano; il sole intanto scavalca le mura.',
          mezzogiorno: 'Spali il letame finché le braccia non bruciano; il sole picchia sul cortile.',
          altrimenti: 'Spali il letame finché le braccia non bruciano; il sole intanto cala dietro le mura.' })],
      reply: 'Passi ore tra criniere e zoccoli. Impari a leggere un cavallo con uno sguardo — ti servirà. Tre monete nella scarsella.',
    }),
    {
      text: 'Comprare o vendere un cavallo',
      prereq: () => _diGiorno(), prereqLabel: '(di giorno, fino a Nona)',
      apre: 'mercato',
    },
    _fienile,
    { text: 'Uscire', effects: [] },
  ],
});

// ─── Ovile: badare al gregge ─────────────────────────────────────────────────
Events.register({
  id: 'veglia.ovile', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: 'L\'ovile',
  text: 'Belati, lana sporca e un cane che ti annusa le caviglie. Il pastore ha più pecore che braccia, e un pezzo di formaggio per chi lo aiuta.',
  tone: 'contemplativo', portata: 'marginale',
  options: [
    vegliaLavoro('gregge', {
      text: 'Badare al gregge al pascolo', ore: 4, oro: 3, forza: 8,
      extra: [ ctx => { if (ctx.mangia && Math.random() < 0.5) ctx.log('Il pastore divide con te pane e formaggio. ' + ctx.mangia(VEGLIA_FORZA_PASTO.offerto)); } ],
      racconto: ['Porti il gregge sul pascolo alto, col cane che corre avanti.', 'Conti le pecore, le perdi, le riconti.',
        _alOra({ mattina: 'A metà mattina le riporti giù, tutte, con la polvere fino alle ginocchia.',
          mezzogiorno: 'Nel pomeriggio le riporti giù, tutte, con la polvere fino alle ginocchia.',
          altrimenti: 'Al tramonto le riporti giù, tutte, con la polvere fino alle ginocchia.' })],
      reply: 'Una giornata di fischi e di sassi lanciati al momento giusto. Il pastore ti paga senza contare due volte.',
    }),
    _fienile,
    { text: 'Andartene', effects: [] },
  ],
});

// ─── Fonte lungo la strada (il fienile, riparo per la notte, lo apre MISSIONI in apriCronista) ───
Events.register({
  id: 'veglia.fonte', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: 'La fonte',
  text: 'L\'acqua scende fredda da una cannella di pietra nella vasca; muschio sui bordi, un mestolo appeso a un chiodo.',
  tone: 'contemplativo', portata: 'marginale',
  options: [
    { text: 'Bere e rinfrescarti', effects: [ { type: 'forza', delta: 3 }, { type: 'tempo', minuti: 10 } ],
      reply: 'Bevi a lungo, ti bagni il viso e la nuca. La strada pesa un po\' meno.' },
    { text: 'Andartene', effects: [] },
  ],
});

// ─── Case dei paesi: chi apre, un sorso d'acqua, un lavoro nei campi ─────────
// Segnalazione dell'utente (07/12/2026): nel villaggio nessuna porta rispondeva. Ogni casa ora apre.
const _VEGLIA_CASE = [
  'Una contadina socchiude l\'uscio e ti squadra: «Cercate qualcuno? Qui siamo gente da campi.»',
  'Un vecchio seduto sulla soglia sbuccia castagne; alza gli occhi e aspetta che parli tu.',
  'Odore di fumo e di zuppa. Un bambino scappa dentro a chiamare il padre.',
  'Un uomo dalle mani nere di terra si asciuga la fronte: «Se cercate braccia, il campo non aspetta.»',
  'Una donna stende i panni sul davanzale; risponde senza smettere: «Dite pure, che il sole non dura.»',
];
Events.register({
  id: 'veglia.casa', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: 'Una casa del paese',
  text: ctx => _VEGLIA_CASE[Math.abs(Math.floor((ctx.luogo && ctx.luogo.x) || 0) + _giornoVg()) % _VEGLIA_CASE.length],
  tone: 'neutro', portata: 'marginale',
  options: [
    vegliaLavoro('campi', {
      text: 'Dare una mano nei campi', ore: 3, oro: 2, forza: 10,
      extra: [ ctx => { if (ctx.mangia && Math.random() < 0.4) ctx.log(_alOra({ mattina: 'Prima di lasciarti andare ti fanno sedere con loro: ', mezzogiorno: 'A mezzogiorno ti fanno sedere con loro: ', altrimenti: 'A cena ti fanno sedere con loro: ' })() + ctx.mangia(VEGLIA_FORZA_PASTO.offerto)); } ],
      racconto: ['Zappi fra i filari finché la schiena non protesta.', 'Porti fascine e sacchi dal campo all\'aia.',
        'Al ritorno la padrona di casa ti allunga due monete e un tozzo di pane.'],
      reply: 'Terra sotto le unghie e due monete in tasca: il lavoro dei campi non ha bisogno di presentazioni.',
    }),
    { text: 'Chiedere un sorso d\'acqua', effects: [ { type: 'forza', delta: 2 }, { type: 'tempo', minuti: 5 } ],
      reply: 'Ti porgono un mestolo d\'acqua fresca dal secchio. Nessuno chiede niente in cambio.' },
    { text: 'Salutare e andartene', effects: [] },
  ],
});

// ─── Mulino: sacchi ──────────────────────────────────────────────────────────
Events.register({
  id: 'veglia.mulino', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: 'Il mulino',
  text: 'La ruota batte l\'acqua, le macine brontolano. Farina nell\'aria, sui capelli, nei polmoni. Il mugnaio cerca schiene buone.',
  tone: 'neutro', portata: 'marginale',
  options: [
    vegliaLavoro('sacchi', {
      text: 'Portare sacchi di grano e di farina', ore: 3, oro: 4, forza: 18, pesante: true,
      racconto: ['Scarichi i carri dei contadini, un sacco di grano dopo l\'altro.', 'Su per la scala stretta, fino alla tramoggia.',
        'Poi giù, con la farina calda che ti scivola sulla schiena.'],
      reply: 'Lavoro da mulo, e il mugnaio lo paga da mulo: quattro monete, e la farina te la porti addosso gratis.',
    }),
    // Un motivo per fermarsi (CASE, 13/12/2026): il pane del mugnaio per il viaggio, al prezzo del mercato (Knight.compra).
    {
      text: ctx => 'Comprare pane per il viaggio (' + ctx.knight.prezzo(Items.catalog['Pane e formaggio'].prezzo, 'provviste') + ' oro)',
      prereq: ctx => !ctx.knight.zainoPieno() && ctx.knight.oro >= ctx.knight.prezzo(Items.catalog['Pane e formaggio'].prezzo, 'provviste'),
      prereqLabel: ctx => (ctx.knight.zainoPieno() ? '(zaino pieno)' : '(servono ' + ctx.knight.prezzo(Items.catalog['Pane e formaggio'].prezzo, 'provviste') + ' oro)'),
      effects: [ ctx => { const r = ctx.knight.compra('Pane e formaggio'); ctx.log(r.testo); }, { type: 'tempo', minuti: 10 } ],
      reply: 'La moglie del mugnaio ti incarta una pagnotta ancora tiepida e un pezzo di formaggio. «Per la strada. Il pane di mulino non si sbriciola.»',
    },
    { text: 'Andartene', effects: [] },
  ],
});

// ─── Commissioni (pozzo, cucina, cantina) ─────────────────────────────────────
Events.register({
  id: 'veglia.commissioni', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  aperto: () => _diGiorno(), chiuso: 'A quest\'ora nessuno ha commissioni da affidare. Torna di giorno.',
  title: 'Commissioni',
  text: 'Secchi d\'acqua da portare, carri da scaricare, messaggi da recapitare nel borgo. Nessuno ringrazia, ma qualche moneta gira.',
  tone: 'neutro', portata: 'marginale',
  options: [
    vegliaLavoro('commissioni', {
      text: 'Sbrigare commissioni', ore: 2, oro: 2, forza: 6,
      racconto: ['Porti secchi d\'acqua dal pozzo alla cucina, avanti e indietro.', 'Aiuti a scaricare un carro di sacchi di farina.',
        'Corri a portare un messaggio in fondo al borgo, e torni con un altro.'],
      reply: 'Acqua, sacchi, messaggi. Lavoro umile, due monete sicure.',
    }),
    { text: 'Lasciar perdere', effects: [] },
  ],
});

// ─── Taverna: servire, voci, una stanza ───────────────────────────────────────
Events.register({
  id: 'veglia.taverna', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  aperto: () => _taverna(), chiuso: 'Le imposte sono sbarrate: l\'oste ha chiuso. Riapre a Prima.',
  title: 'La taverna',
  text: 'Fumo, boccali e lingue sciolte. Chi serve ai tavoli raccoglie mance — e, a volte, voci che valgono più delle mance.',
  tone: 'ironico', portata: 'marginale',
  options: [
    vegliaLavoro('taverna', {
      text: 'Servire ai tavoli e origliare', ore: 3, oro: 2, forza: 8,
      extra: [
        ctx => {
          if (Math.random() < 0.5) { Knight.oro += 1; ctx.log('Un avventore generoso ti lascia una moneta in più.'); }
          const voce = vegliaVoceTaverna(ctx.valoriVoci ? ctx.valoriVoci() : {});
          // Con il motore 3D la voce diventa un ritaglio nello scrittoio (J); senza, resta una riga di cronaca.
          const fonte = typeof Voci !== 'undefined' && typeof VOCI !== 'undefined' ? Voci.pesca('taverna.fonte', VOCI.tavernaFonte) : 'sentito in taverna';
          if (ctx.notizia) ctx.notizia({ tipo: 'voce', testo: voce, fonte });
          ctx.log('«' + voce + '»');
        },
      ],
      racconto: ['Porti boccali e scodelle fra i tavoli affollati.', 'Le voci si fanno alte col vino; tu ascolti senza parere.',
        _alOra({ mattina: 'A fine mattina hai le mani appiccicose di sidro e qualche moneta in tasca.',
          mezzogiorno: 'Nel pomeriggio hai le mani appiccicose di sidro e qualche moneta in tasca.',
          altrimenti: 'A sera hai le mani appiccicose di sidro e qualche moneta in tasca.' })],
      reply: 'Tra un boccale e l\'altro raccogli mance e dicerie.',
    }),
    {
      text: 'Mangiare un pasto caldo (1 oro, mezz\'ora)',
      prereq: ctx => ctx.knight.oro >= 1, prereqLabel: '(servono 1 oro)',
      effects: [ { type: 'oro', delta: -1 }, { type: 'tempo', minuti: 30 }, ctx => { if (ctx.mangia) ctx.log(ctx.mangia(VEGLIA_FORZA_PASTO.taverna)); } ],
      racconto: ['Ti siedi in un angolo vicino al fuoco.', 'L\'oste ti mette davanti una scodella fumante e un tozzo di pane nero.'],
      reply: 'Zuppa di fave, pane nero e un boccale di sidro. Ti senti rinascere.',
    },
    { text: 'Comprare provviste per lo zaino', apre: 'mercato' },
    {
      anchiChiuso: true,                // l'oste apre la porta di servizio a chi ha preso un letto
      text: ctx => 'Un letto per la notte (' + _prezzoNotte(ctx, 'letto', VEGLIA_PREZZO_STANZA) + ' oro' + _sonno(ctx, { forza: 15, salute: 10 }, '; ') + ')',
      prereq: ctx => _sera() && ctx.knight.oro >= _prezzoNotte(ctx, 'letto', VEGLIA_PREZZO_STANZA),
      prereqLabel: ctx => (!_sera() ? '(da Vespri)' : '(servono ' + _prezzoNotte(ctx, 'letto', VEGLIA_PREZZO_STANZA) + ' oro)'),
      effects: [
        ctx => { ctx.knight.oro = Math.max(0, ctx.knight.oro - _prezzoNotte(ctx, 'letto', VEGLIA_PREZZO_STANZA)); },
        ctx => { if (ctx.dormi) ctx.log(ctx.dormi({ dove: 'in taverna', forza: 15, salute: 10 })); },
      ],
      racconto: ['Sali la scala stretta fino al sottotetto.', 'Un pagliericcio vero, una coperta che sa di fumo.',
        'Di sotto gli ultimi avventori cantano piano, poi tace tutto.', 'Ti svegli riposato, con la luce che filtra fra le tegole.'],
      reply: 'Un pagliericcio vero, una coperta, il fuoco che brontola di sotto. Ti svegli come nuovo.',
    },
    { text: 'Uscire', effects: [] },
  ],
});

// ─── Sala d'armi (maestro → scudiero): solo nella Veglia, nel borgo di partenza ─────
Events.register({
  id: 'veglia.saladarmi', kind: 'location', where: 'castle', condition: _vegliaCond, cooldown: 0,
  aperto: () => _diGiorno(), chiuso: 'Il maestro d\'armi non c\'è: allena solo con la luce. Torna con la luce.',
  title: "Il maestro d'armi",
  text: 'Il vecchio maestro d\'armi squadra i garzoni con disprezzo paziente. Chi paga e ha fegato impara a reggere una lama di legno — e forse, un giorno, una vera.',
  tone: 'drammatico', portata: 'notevole',
  options: [
    {
      text: 'Allenarti col maestro (3 ore, ' + VEGLIA_PREZZO_LEZIONE + ' oro)',
      prereq: ctx => ctx.knight.oro >= VEGLIA_PREZZO_LEZIONE && ctx.knight.forza.cur >= 15,
      prereqLabel: ctx => (ctx.knight.oro < VEGLIA_PREZZO_LEZIONE ? '(servono ' + VEGLIA_PREZZO_LEZIONE + ' oro)' : '(troppo stanco: Forza 15)'),
      effects: [
        { type: 'oro', delta: -VEGLIA_PREZZO_LEZIONE },
        { type: 'volonta', delta: 4 }, { type: 'forza', delta: -15 }, { type: 'tempo', minuti: 180 },
        ctx => {
          Knight.addestramento = (Knight.addestramento || 0) + 1;
          if (Knight.rango === 'garzone' && Knight.addestramento >= VEGLIA_SOGLIA_ADDESTRAMENTO) {
            Knight.promuovi('scudiero');
            ctx.log('Il maestro d\'armi ti riconosce: da oggi sei uno scudiero.');
          } else if (Knight.rango === 'garzone') {
            ctx.log('Addestramento ' + Knight.addestramento + '/' + VEGLIA_SOGLIA_ADDESTRAMENTO + '.');
          }
        },
      ],
      racconto: ['Il maestro ti mette in mano una spada di legno e ti corregge la guardia con un colpo secco.',
        'Parate, affondi, ancora parate; il sudore ti brucia gli occhi.', '«Di nuovo», dice. E poi ancora.'],
      reply: 'Ore di legno e sudore. Le mani imparano, lo spirito si tempra.',
    },
    { text: 'Andartene', effects: [] },
  ],
});

// ─── Mercato (armeria, fabbro, loggia) e fucina ──────────────────────────────
Events.register({
  id: 'veglia.mercato', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  aperto: () => _diGiorno(), chiuso: 'Banchi coperti e porte sbarrate: si vende di giorno.',
  title: ctx => (ctx.edificio === 'merciaio' ? 'La bottega' : 'Il mercato'),
  text: ctx => (ctx.edificio === 'fabbro'
    ? 'Il martello sull\'incudine, il fuoco della forgia, ferro da vendere e ferro da battere. Il fabbro ha sempre bisogno di qualcuno al mantice.'
    : ctx.edificio === 'merciaio'
      ? 'Stoffe, corde, candele, sale e pane secco sugli scaffali: il merciaio del paese ha un po\' di tutto, e un prezzo per tutto.'
      : 'Ferro vecchio e nuovo, cuoio, qualche cavallo da vendere. Si compra e si vende — se hai di che pagare.'),
  tone: 'neutro', portata: 'marginale',
  options: [
    { text: 'Sfogliare le mercanzie', apre: 'mercato' },
    vegliaLavoro('mantice', {
      text: 'Tirare il mantice e portare carbone', ore: 3, oro: 3, forza: 14,
      mostra: ctx => ctx.edificio === 'fabbro',
      racconto: ['Tiri la catena del mantice e la forgia ruggisce.', 'Porti ceste di carbone, poi tieni il ferro mentre il fabbro batte.',
        'Esci nero di fuliggine fino ai gomiti.'],
      reply: 'Fuoco, fuliggine e il martello nelle orecchie. Il fabbro ti allunga tre monete senza smettere di battere.',
    }),
    { text: 'Solo dare un\'occhiata', effects: [] },
  ],
});

// ─── Guaritore e infermeria: cure a pagamento ────────────────────────────────
Events.register({
  id: 'veglia.guaritore', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  aperto: () => _diGiorno(), chiuso: 'Bussi a lungo; nessuno apre. Il guaritore riceve di giorno.',
  title: 'Il guaritore',
  text: 'Erbe appese ad asciugare, ampolle e un odore amaro di decotti. Le ferite si curano; la fretta no.',
  tone: 'contemplativo', portata: 'marginale',
  options: [
    {
      text: 'Farti medicare (1 ora e mezza, ' + VEGLIA_PREZZO_CURA + ' oro)',
      prereq: ctx => ctx.knight.salute.cur < ctx.knight.salute.max && ctx.knight.oro >= VEGLIA_PREZZO_CURA,
      prereqLabel: ctx => (ctx.knight.salute.cur >= ctx.knight.salute.max ? '(non sei ferito)' : '(servono ' + VEGLIA_PREZZO_CURA + ' oro)'),
      effects: [ { type: 'oro', delta: -VEGLIA_PREZZO_CURA }, { type: 'salute', delta: 30 }, { type: 'tempo', minuti: 90 } ],
      racconto: ['Il guaritore ti lava le ferite con acqua e aceto.', 'Un impiastro d\'erbe che brucia, bende strette, un decotto amarissimo.'],
      reply: 'Bende, un impiastro che brucia e un decotto amarissimo. Ti senti meglio.',
    },
    { text: 'Uscire', effects: [] },
  ],
});

// ─── Foresteria (monasteri) e ospizi del passo: ospitalità per un'offerta ─────────────────────────────────
Events.register({
  id: 'veglia.foresteria', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  title: ctx => (ctx.edificio === 'ospizio' ? 'L\'ospizio' : ctx.edificio === 'dormitorio' ? 'Il dormitorio' : 'La foresteria'),
  text: ctx => (ctx.edificio === 'ospizio'
    ? 'Un frate ti apre senza domande: pane, una zuppa calda e un pagliericcio per chi attraversa il passo. Si lascia un\'offerta, se si può.'
    : 'Celle spoglie, un crocifisso, una brocca d\'acqua. Il frate portinaio annota i nomi degli ospiti su un registro: chi lascia un\'offerta dorme qui.'),
  tone: 'contemplativo', portata: 'marginale',
  options: [
    {
      anchiChiuso: true,
      text: ctx => 'Chiedere ospitalità per la notte (offerta di ' + _prezzoNotte(ctx, 'frati', 1) + ' oro' + _sonno(ctx, { forza: 12, salute: 8 }, '; ') + ')',
      prereq: ctx => _sera() && ctx.knight.oro >= _prezzoNotte(ctx, 'frati', 1),
      prereqLabel: ctx => (!_sera() ? '(da Vespri)' : '(servono ' + _prezzoNotte(ctx, 'frati', 1) + ' oro)'),
      effects: [
        ctx => { ctx.knight.oro = Math.max(0, ctx.knight.oro - _prezzoNotte(ctx, 'frati', 1)); },
        ctx => { if (ctx.dormi) ctx.log(ctx.dormi({ dove: ctx.edificio === 'ospizio' ? 'all\'ospizio' : 'in foresteria', forza: 12, salute: 8 })); },
      ],
      racconto: ['Il frate ti indica una cella e ti lascia una candela.', 'A Compieta si sentono i canti dalla chiesa, poi il silenzio.',
        'All\'alba la campana ti sveglia prima della luce.'],
      reply: 'Una cella pulita e il silenzio dei frati. Ti svegli riposato.',
    },
    { text: 'Andartene', effects: [] },
  ],
});

// ─── Palazzo del signore (borgo di partenza, Veglia) ────────────────────────
Events.register({
  id: 'veglia.palazzo', kind: 'location', where: 'castle', condition: _vegliaCond, cooldown: 0,
  title: 'Il palazzo del signore',
  text: ctx => 'Una guardia ti sbarra la soglia con l\'asta. «La ' + _casata(ctx) + ' non riceve garzoni di stalla. Torna quando avrai un nome.»',
  tone: 'drammatico', portata: 'marginale',
  options: [
    { text: 'Chiedere udienza al signore', prereq: ctx => ctx.knight.rango === 'errante', prereqLabel: '(da cavaliere)', effects: [] },
    { text: 'Andartene', effects: [] },
  ],
});

// ─── Cappella e chiesa: investitura (borgo di partenza, Veglia), preghiera, campi della pieve ─────
Events.register({
  id: 'veglia.cappella', kind: 'location', where: 'castle', condition: _allaPorta, cooldown: 0,
  aperto: () => _taverna(), chiuso: 'Il portale è chiuso per la notte.',
  title: ctx => (ctx.edificio === 'chiesa' ? 'La chiesa' : 'La cappella'),
  text: ctx => (_vegliaCond(ctx)
    ? 'Candele, pietra fredda e il silenzio dei voti. È qui che gli scudieri degni vengono fatti cavalieri — quando sono pronti, e quando possono armarsi.'
    : _sito(ctx) === 'villaggio'
      ? 'Una pieve di campagna: muri grossi, un affresco scolorito, il prete che è anche fattore. Intorno, i campi della chiesa aspettano braccia.'
      : 'Candele, pietra fredda e il silenzio dei voti.'),
  tone: 'poetico', portata: 'svolta',
  options: [
    {
      // I riquadri dell'investitura (L'investitura, Il giuramento, Cavaliere Errante) li apre il motore 3D (main.js,
      // apriInvestitura); gli effetti sono in vegliaInvestitura qui sotto.
      text: 'Presentarti per l\'investitura',
      mostra: ctx => _vegliaCond(ctx),
      prereq: ctx => vegliaMancaInvestitura(ctx.knight).length === 0,
      prereqLabel: ctx => '(manca: ' + vegliaMancaInvestitura(ctx.knight).join(' · ') + ')',
      apre: 'investitura',
    },
    {
      anchiChiuso: true, mostra: ctx => _sito(ctx) === 'villaggio',
      text: ctx => 'Chiedere al prete un tetto per la notte (' + _prezzoNotte(ctx, 'casa', 1) + ' oro' + _sonno(ctx, { forza: 8, salute: 5 }, '; ') + ')',
      prereq: ctx => _sera() && ctx.knight.oro >= _prezzoNotte(ctx, 'casa', 1),
      prereqLabel: ctx => (!_sera() ? '(da Vespri)' : '(servono ' + _prezzoNotte(ctx, 'casa', 1) + ' oro)'),
      effects: [
        ctx => { ctx.knight.oro = Math.max(0, ctx.knight.oro - _prezzoNotte(ctx, 'casa', 1)); },
        ctx => { if (ctx.dormi) ctx.log(ctx.dormi({ dove: 'in una casa del villaggio', forza: 8, salute: 5 })); },
      ],
      racconto: ['Il prete ti accompagna da una vedova che ha una stanza vuota.', 'Una zuppa, una panca accanto al focolare, una coperta.',
        'Fuori abbaia un cane, poi più niente.'],
      reply: 'Non è un letto da locanda, ma è asciutto e caldo.',
    },
    vegliaLavoro('pieve', {
      text: 'Lavorare nei campi della pieve', ore: 4, oro: 3, forza: 15, pesante: true,
      mostra: ctx => _sito(ctx) === 'villaggio',
      extra: [ ctx => { if (ctx.mangia) ctx.log('Il prete ti dà da mangiare con i braccianti. ' + ctx.mangia(VEGLIA_FORZA_PASTO.offerto)); } ],
      racconto: ['Zappi fra i filari della vigna della pieve, con gli altri braccianti.', 'A metà lavoro pane, cipolle e vino annacquato all\'ombra del noce.',
        'Poi legna da spaccare e da accatastare.'],
      reply: 'Una giornata di terra e di legna. Il prete paga poco, ma a tavola nessuno resta a bocca asciutta.',
    }),
    { text: 'Inginocchiarti soltanto a pregare (mezz\'ora)', effects: [ { type: 'volonta', delta: 3 }, { type: 'tempo', minuti: 30 } ],
      racconto: ['Ti inginocchi sulla pietra fredda, davanti alla lampada.', 'Il silenzio ti entra dentro e i pensieri si fanno quieti.'],
      reply: 'Il silenzio della pietra ti calma i pensieri.' },
    { text: 'Uscire', effects: [] },
  ],
});
