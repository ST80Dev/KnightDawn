// Knight Dawn — Sistema news (stub S3; G4: fatti che si propagano, sotto «Fatti che si propagano»)
//
// In S3 questo modulo offre solo l'API che il sistema eventi userà per
// produrre e leggere news. Niente propagazione a onde, niente rumor,
// niente clima generale: tutto questo è S6 (docs/NEWS_SYSTEM.md).
//
// Quando S6 implementerà davvero le news, gli eventi non cambiano: cambia
// solo cosa "knownNow" significa (oggi: sempre noto al cavaliere; in S6:
// deciso dall'onda di propagazione).
//
// NewsToken (schema stabile):
//   {
//     id,         // stringa unica auto-generata
//     tipo,       // 'voce' | 'evento' | 'rumor' | 'clima' (futuro)
//     tag,        // identificatore semantico per query (es. 'lupi.nord')
//     testo,      // frase breve, mostrata al giocatore
//     x, y,       // coordinate sorgente (opzionali)
//     faction,    // fazione coinvolta (opzionale)
//     turno,      // Calendar.passiTotali al momento dell'emissione
//   }

const News = {
  tokens: [],
  noteAlCavaliere: new Set(),   // id dei token che il cavaliere conosce
  _counter: 0,

  reset() {
    this.tokens = [];
    this.noteAlCavaliere = new Set();
    this._counter = 0;
    this.fatti = [];
    this.vociAlCavaliere = new Set();
    this.certiAlCavaliere = new Set();
    this.doveVoce = {};
    this._arrivi = new Map();
  },

  // Pubblica un token. Se knownNow è true (default), il cavaliere lo sa
  // immediatamente — in S3 è sempre così perché manca la propagazione.
  emit(payload, knownNow) {
    if (knownNow == null) knownNow = true;
    const turno = (typeof Calendar !== 'undefined') ? Calendar.passiTotali : 0;
    const token = {
      id: 'n' + (++this._counter),
      tipo:    payload.tipo    || 'voce',
      tag:     payload.tag     || '',
      testo:   payload.testo   || '',
      x:       (payload.x != null) ? payload.x : null,
      y:       (payload.y != null) ? payload.y : null,
      faction: payload.faction || null,
      doc:     payload.doc     || null,   // foglio da mostrare nello scrittoio (G1: { tipo, testo, fonte, quando… })
      turno,
    };
    this.tokens.push(token);
    if (knownNow) this.noteAlCavaliere.add(token.id);
    // G4: un token con un fatto lo pubblica anche come fatto che si propaga (noto subito solo con knownNow).
    if (payload.fatto) {
      const f = this.fatto(payload.fatto, token.id);
      if (f) { token.fatto = f.id; if (knownNow) this.certiAlCavaliere.add(f.id); }
    }
    return token;
  },

  // True se il cavaliere ha sentito una news con quel tag.
  sa(tag) {
    if (!tag) return false;
    for (const t of this.tokens) {
      if (t.tag === tag && this.noteAlCavaliere.has(t.id)) return true;
    }
    return false;
  },

  // True se ha sentito news di un certo tipo, eventualmente di una fazione.
  saSu(tipo, faction) {
    for (const t of this.tokens) {
      if (!this.noteAlCavaliere.has(t.id)) continue;
      if (tipo && t.tipo !== tipo) continue;
      if (faction && t.faction !== faction) continue;
      return true;
    }
    return false;
  },

  // Ultime N news note al cavaliere, in ordine cronologico inverso.
  ultime(n) {
    const out = [];
    for (let i = this.tokens.length - 1; i >= 0 && out.length < (n || 5); i--) {
      const t = this.tokens[i];
      if (this.noteAlCavaliere.has(t.id)) out.push(t);
    }
    return out;
  },

  // ─── Hook del 2D: le onde ora si calcolano per fatto (sotto), al bisogno ──────────────────────────────────
  propaga(_passi)      { /* niente da fare: lo stato di un fatto in un luogo si legge dal suo Passo d'arrivo */ },
  rumorAt(_x, _y, _tag){ return null; },

  // ─── Fatti che si propagano (G4, docs/NEWS_SYSTEM.md) ──────────────────────────────────────────────────────
  // Un fatto nasce in un punto della Carta a un certo giorno; un'onda lo porta ai luoghi abitati lungo strade e
  // terreno (js/mondo/notizie.js). In ogni luogo arriva prima la voce distorta, poi la notizia certa; il cavaliere
  // la sente quando ci passa (ascolta) o la vede di persona (sulPosto). Il clima dei fatti grandi è ovunque, vago.
  //
  // Fatto (formato concordato con il «mondo che si muove», docs/NEWS_SYSTEM.md): { id, tipo, giorno (o passo),
  //   luogo: { id, nome, x, z } (o x, z e luogo 'l<id>'|'s<id>'), casate: [id…] (la prima agisce), peso 1|2|3,
  //   esito (codice), dati, testo (la verità; facoltativi i segnaposto {c0} {c1}… {luogo} {n:chiave}),
  //   testoEsito (frase dell'esito, a parte: nelle voci diventa incerta), numeri, clima }.
  // Si pubblica con News.fatto(f) o con News.emit({ …, fatto: f }, false) (il token resta legato al fatto).
  // Il calcolo dei tempi lo dà chi gioca (main.js) o la verifica: News.collega({ arrivi(f), nomeCasata(id),
  //   casate(), nomeLuogo(id), voce }). Gli arrivi non si salvano: si ricalcolano al bisogno.
  REGOLE: {
    // [DA BILANCIARE] Per quanti Passi un fatto resta notizia (poi si dimentica), per peso.
    durata: { 1: 200, 2: 400, 3: 800 },
    sulPosto: 1500,          // m: entro questa distanza dal fatto il cavaliere lo vede di persona
    climaDopo: 8,            // Passi: il clima di un fatto grande si sente ovunque dopo un giorno
    gonfia: [1.5, 3],        // le voci gonfiano i numeri fra questi fattori
    // Per tipo, o per la parte prima del punto («assedio.iniziato» → «assedio»).
    climaPerTipo: {
      guerra: 'Si parla di guerra fra casate.',
      'guerra.finita': 'Si dice che una guerra sia finita.',
      battaglia: 'Si parla di una battaglia, da qualche parte.',
      scaramuccia: 'Si sentono storie di scontri ai confini.',
      assedio: 'Si dice che da qualche parte ci sia un assedio.',
      borgo: 'Si dice che un borgo abbia cambiato padrone.',
      ribellione: 'Si parla di una rivolta.',
      morte: 'Corre voce che sia morto qualcuno di importante.',
      erede: 'Si dice che in una casata sia cambiato il signore.',
      matrimonio: 'Si parla di nozze fra casate.',
      alleanza: 'Si dice che fra le casate siano cambiate le alleanze.',
      unione: 'Si dice che fra le casate siano cambiate le alleanze.',
      casata: 'Si dice che una casata non ci sia più.',
      tradimento: 'Si parla di un tradimento.',
      razzia: 'Si sentono storie di razzie.',
      carestia: 'Si dice che da qualche parte manchi il grano.',
    },
    climaGenerico: 'Arrivano notizie confuse da lontano.',
    incerto: ['Chi dice in un modo, chi nell\u2019altro.', 'Come sia finita, nessuno lo sa di sicuro.', 'Sull\u2019esito ognuno ha la sua.'],
  },
  fatti: [],
  vociAlCavaliere: new Set(),     // id dei fatti di cui il cavaliere ha sentito la voce
  certiAlCavaliere: new Set(),    // id dei fatti che il cavaliere sa per certo
  doveVoce: {},                   // id del fatto → luogo in cui il cavaliere ne ha sentito la voce (anche dopo la certezza)
  _arrivi: new Map(),
  _collegamento: null,

  collega(c) { this._collegamento = c || null; this._arrivi = new Map(); },

  /** Pubblica un fatto (uno per id: la seconda volta lo ignora). → il fatto, o null se non è valido. */
  fatto(f, token) {
    if (!f || !f.id || !f.tipo) return null;
    const L = f.luogo && typeof f.luogo === 'object' ? f.luogo : null;
    const x = Number.isFinite(f.x) ? f.x : L && L.x, z = Number.isFinite(f.z) ? f.z : L && L.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    if (this.fatti.some((q) => q.id === String(f.id))) return null;
    const ppg = typeof CALENDAR !== 'undefined' ? CALENDAR.PASSI_PER_GIORNO : 8;
    const passo = Number.isFinite(f.passo) ? f.passo : Number.isFinite(f.giorno) ? f.giorno * ppg
      : (typeof Calendar !== 'undefined' ? Calendar.passiTotali : 0);
    const peso = f.peso === 2 || f.peso === 3 ? f.peso : 1;
    // luogo.id: già nella forma di luogoInfo ('l<id>', 's<id>'), oppure l'id della Carta con luogo.tipo
    // ('villaggio' → carta.siti, il resto → carta.luoghi).
    const idL = !L || L.id == null ? null : !L.tipo || /^[ls]\d/.test(String(L.id)) ? String(L.id) : (L.tipo === 'villaggio' ? 's' : 'l') + L.id;
    const g = { id: String(f.id), tipo: String(f.tipo), passo, x, z, luogo: L ? idL : f.luogo || null,
      nomeLuogo: L ? L.nome || null : null, casate: Array.isArray(f.casate) ? f.casate.slice() : [], testo: f.testo || '',
      testoEsito: f.testoEsito || null, esito: f.esito || null, numeri: f.numeri || null, dati: f.dati || null, peso,
      clima: f.clima || null, token: token || null };
    this.fatti.push(g);
    return g;
  },

  /** Passi dopo il fatto in cui la certezza arriva a ogni luogo: { idLuogo: Passi }, calcolati una volta. */
  arrivi(f) {
    if (!this._arrivi.has(f.id)) {
      const c = this._collegamento;
      this._arrivi.set(f.id, c && c.arrivi ? c.arrivi(f) || {} : {});
    }
    return this._arrivi.get(f.id);
  },
  /** Che cosa si sa del fatto nel luogo al Passo: null | 'voce' | 'certa'. */
  statoA(f, idLuogo, passo) {
    if (passo < f.passo) return null;
    const eta = passo - f.passo;
    if (eta > this.REGOLE.durata[f.peso]) return null;
    if (f.luogo && f.luogo === idLuogo) return 'certa';
    const t = this.arrivi(f)[idLuogo];
    if (t == null) return null;
    if (eta >= t) return 'certa';
    return eta >= t * this._voce() ? 'voce' : null;
  },
  _voce() { return this._collegamento && this._collegamento.voce != null ? this._collegamento.voce : 0.5; },

  /** Le notizie di un luogo al Passo, le più recenti prima: [{ fatto, certezza: 'certa'|'voce', testo }]. */
  notizieA(idLuogo, passo) {
    const out = [];
    for (let i = this.fatti.length - 1; i >= 0; i--) {
      const f = this.fatti[i], st = this.statoA(f, idLuogo, passo);
      if (st) out.push({ fatto: f, certezza: st, testo: st === 'certa' ? this.testoVero(f) : this.testoVoce(f, idLuogo) });
    }
    return out;
  },
  /** Il cavaliere ascolta in un luogo: impara quel che vi si sa. → le notizie nuove per lui. */
  ascolta(idLuogo, passo) {
    const nuove = [];
    for (const n of this.notizieA(idLuogo, passo)) {
      const id = n.fatto.id;
      if (this.certiAlCavaliere.has(id)) continue;
      if (n.certezza === 'certa') { this._sapereCerto(n.fatto); nuove.push(n); }
      else if (!this.vociAlCavaliere.has(id)) { this.vociAlCavaliere.add(id); this.doveVoce[id] = idLuogo; nuove.push(n); }
    }
    return nuove;
  },
  /** Il cavaliere sente da qualcuno (un passante, un oste) la notizia più recente che si sa in `idLuogo` e lui non
   *  sa ancora (o sa solo come voce, se lì è certa). → la notizia, o null. */
  racconta(idLuogo, passo) {
    for (const n of this.notizieA(idLuogo, passo)) {
      const id = n.fatto.id;
      if (this.certiAlCavaliere.has(id) || (n.certezza === 'voce' && this.vociAlCavaliere.has(id))) continue;
      if (n.certezza === 'certa') this._sapereCerto(n.fatto);
      else { this.vociAlCavaliere.add(id); this.doveVoce[id] = idLuogo; }
      return n;
    }
    return null;
  },
  /** Ciò che il cavaliere sa dei fatti, i più recenti prima: [{ fatto, certezza, testo, corretta }] (`corretta`: ne
   *  aveva sentito prima una voce, poi è arrivata la certezza). */
  notizieDelCavaliere() {
    const out = [];
    for (let i = this.fatti.length - 1; i >= 0; i--) {
      const f = this.fatti[i], st = this.saFatto(f.id);
      if (!st) continue;
      const dove = this.doveVoce[f.id];
      out.push({ fatto: f, certezza: st, testo: st === 'certa' ? this.testoVero(f) : this.testoVoce(f, dove),
        corretta: st === 'certa' && dove !== undefined });
    }
    return out;
  },
  /** Calcola in anticipo gli arrivi di al più `n` fatti ancora vivi (fuori dai momenti di gioco). → quanti. */
  preparaArrivi(passo, n = 1) {
    let k = 0;
    for (let i = this.fatti.length - 1; i >= 0 && k < n; i--) {
      const f = this.fatti[i];
      if (this._arrivi.has(f.id) || passo - f.passo > this.REGOLE.durata[f.peso]) continue;
      this.arrivi(f); k++;
    }
    return k;
  },
  /** Di persona: i fatti accaduti vicino a (x, z) fino al Passo diventano certi. → quelli nuovi. */
  sulPosto(x, z, passo) {
    const out = [];
    for (const f of this.fatti) {
      if (f.passo > passo || this.certiAlCavaliere.has(f.id)) continue;
      if (Math.hypot(f.x - x, f.z - z) > this.REGOLE.sulPosto) continue;
      this._sapereCerto(f);
      out.push({ fatto: f, certezza: 'certa', testo: this.testoVero(f) });
    }
    return out;
  },
  _sapereCerto(f) {
    this.certiAlCavaliere.add(f.id);
    this.vociAlCavaliere.delete(f.id);
    // Anche come token: il suo, se è arrivato con News.emit; se no uno nuovo, 'fatto.<id>' (News.sa, News.ultime).
    if (f.token && this.tokens.some((t) => t.id === f.token)) this.noteAlCavaliere.add(f.token);
    else this.emit({ tipo: 'evento', tag: 'fatto.' + f.id, testo: this.testoVero(f), x: f.x, y: f.z, faction: f.casate[0] || null }, true);
  },
  /** Il cavaliere viene a sapere per certo il fatto `id` (glielo racconta chi gli offre un incarico). → il fatto, o null. */
  sappi(id) {
    const f = this.fatti.find((q) => q.id === id);
    if (!f || this.certiAlCavaliere.has(id)) return null;
    this._sapereCerto(f);
    return f;
  },
  /** Che cosa sa il cavaliere del fatto: null | 'voce' | 'certa'. */
  saFatto(id) { return this.certiAlCavaliere.has(id) ? 'certa' : this.vociAlCavaliere.has(id) ? 'voce' : null; },

  /** Il clima: frasi vaghe dei fatti grandi che lì non sono ancora arrivati nemmeno come voce. */
  climaA(idLuogo, passo) {
    const out = [];
    for (const f of this.fatti) {
      if (f.peso < 3 || passo < f.passo + this.REGOLE.climaDopo || passo - f.passo > this.REGOLE.durata[f.peso]) continue;
      if (idLuogo && this.statoA(f, idLuogo, passo)) continue;
      const T = this.REGOLE.climaPerTipo;
      const frase = f.clima || T[f.tipo] || T[f.tipo.split('.')[0]] || this.REGOLE.climaGenerico;
      if (!out.includes(frase)) out.push(frase);
    }
    return out;
  },

  // Testi. Il testo è la verità; i segnaposto, se ci sono: {c0} {c1}… nomi delle casate, {luogo}, {n:chiave}.
  _nome(id) { const c = this._collegamento; return (c && c.nomeCasata && c.nomeCasata(id)) || id; },
  _riempi(testo, f) {
    const c = this._collegamento || {};
    return String(testo || '')
      .replace(/\{c(\d+)\}/g, (m, i) => (f.casate[i] ? this._nome(f.casate[i]) : 'una casata'))
      .replace(/\{luogo\}/g, () => f.nomeLuogo || (f.luogo && c.nomeLuogo ? c.nomeLuogo(f.luogo) : null) || 'un luogo lontano')
      .replace(/\{n:(\w+)\}/g, (m, k) => (f.numeri && f.numeri[k] != null ? String(f.numeri[k]) : 'molti'));
  },
  testoVero(f) { return (this._riempi(f.testo, f) + (f.testoEsito ? ' ' + this._riempi(f.testoEsito, f) : '')).trim(); },
  /**
   * La voce: sempre almeno una distorsione, la stessa nello stesso luogo: il nome di una casata scambiato con un'altra,
   * i numeri gonfiati, l'esito incerto (o «chi lo racconta non c'era»).
   */
  testoVoce(f, idLuogo) {
    const R = this.REGOLE, c = this._collegamento || {};
    let h = 2166136261;
    for (const ch of f.id + '@' + (idLuogo || '')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const caso = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^= h >>> 16) >>> 0) / 4294967296; };
    let t = this._riempi(f.testo, f).trim();
    const nomiIn = f.casate.map((id) => this._nome(id)).filter((n) => n && t.includes(n));
    const altre = (c.casate ? c.casate() : []).filter((id) => !f.casate.includes(id)).map((id) => this._nome(id));
    const scelte = [];
    if (nomiIn.length && altre.length) scelte.push('nome');
    if (/\d/.test(t)) scelte.push('numeri');
    if (f.testoEsito || !scelte.length) scelte.push('esito');
    const fa = new Set([scelte[Math.floor(caso() * scelte.length)]]);
    for (const q of scelte) if (caso() < 0.35) fa.add(q);
    if (fa.has('nome')) t = t.split(nomiIn[Math.floor(caso() * nomiIn.length)]).join(altre[Math.floor(caso() * altre.length)]);
    if (fa.has('numeri')) t = t.replace(/\d+/g, (m) => String(Math.max(+m + 1, Math.round(+m * (R.gonfia[0] + caso() * (R.gonfia[1] - R.gonfia[0]))))));
    // «La battaglia…» → «la battaglia…»; un nome proprio in testa resta com'è.
    const propri = [...altre, ...f.casate.map((id) => this._nome(id)), f.nomeLuogo].filter(Boolean);
    if (!propri.some((n) => t.startsWith(n))) t = t.charAt(0).toLowerCase() + t.slice(1);
    let out = 'Si dice che ' + t;
    if (f.testoEsito) out += ' ' + (fa.has('esito') ? R.incerto[Math.floor(caso() * R.incerto.length)] : this._riempi(f.testoEsito, f));
    else if (fa.has('esito')) out += ' Ma chi lo racconta non c’era.';
    return out;
  },

  // ─── Save / load ─────────────────────────────────────────────────────────
  toJSON() {
    return {
      tokens: this.tokens,
      note: [...this.noteAlCavaliere],
      counter: this._counter,
      fatti: this.fatti,
      voci: [...this.vociAlCavaliere],
      certi: [...this.certiAlCavaliere],
      doveVoce: this.doveVoce,
    };
  },
  fromJSON(data) {
    if (!data) { this.reset(); return; }
    this.tokens          = Array.isArray(data.tokens) ? data.tokens : [];
    this.noteAlCavaliere = new Set(Array.isArray(data.note) ? data.note : []);
    this._counter        = data.counter | 0;
    // G4: nei salvataggi di prima non ci sono fatti.
    this.fatti           = Array.isArray(data.fatti) ? data.fatti : [];
    this.vociAlCavaliere = new Set(Array.isArray(data.voci) ? data.voci : []);
    this.certiAlCavaliere = new Set(Array.isArray(data.certi) ? data.certi : []);
    this.doveVoce = data.doveVoce && typeof data.doveVoce === 'object' ? data.doveVoce : {};
    this._arrivi = new Map();
  },
};

// ─── Conoscenza del mondo (nebbia della conoscenza, versione base: G1, docs/EARLY_GAME.md §7) ───────────────────
// Ciò che il cavaliere sa della geografia: una griglia del mondo a celle di CELLA m con tre stati per cella:
// 0 ignoto, 1 intravisto (visto da lontano: rilievo sbiadito, nessun dettaglio), 2 percorso (passato vicino).
// Solo dati: la minimappa ne ricava lo strato da disegnare. Attiva in Storia; in Libera si vede tutto.
// Con G2 la rivelazione passerà per la linea di vista dalle alture e per le voci (luoghi «sentiti dire").
const Conoscenza = {
  CELLA: 100,           // m per cella
  attiva: false,
  w: 0, h: 0,
  dati: null,           // Uint8Array w*h
  versione: 0,          // cresce a ogni cambiamento (chi disegna sa quando rifare)
  generazione: 0,       // cresce a ogni init/fromJSON (chi disegna rifà tutto)
  _sporco: null,        // { x0, y0, x1, y1 } in celle, o null
  // «Scorto» (G2, passo 5): visto da un'altura, lontano. Griglia a sé, più larga (CELLA_SCORTO m), perché non è un
  // livello di conoscenza: sulla Carta mostra il paesaggio a grandi linee, ma non strade né luoghi, e non vale per le
  // mete (livello() resta quello di prima). 1 = scorto.
  CELLA_SCORTO: 500,
  ws: 0, hs: 0,
  scorto: null,         // Uint8Array ws*hs
  versioneScorto: 0,
  vista: 0,             // versione della vista dalle alture con cui è fatto lo scorto (main.js la rifà se è vecchia)
  // Conoscenza politica (G3, deciso dall'utente dopo il collaudo di G3): di chi sono le terre non si vede da lontano, si viene a
  // sapere (entrando in un borgo, parlando con chi ci vive, da un assalto). Griglia a celle della Carta (CELLA_POLITICA
  // m), 1 = si sa di chi è; `casate`: gli id di casate, città e ordini di cui il cavaliere ha notizia (il nome).
  CELLA_POLITICA: 1000,
  wp: 0, hp: 0,
  politica: null,       // Uint8Array wp*hp
  casate: new Set(),
  politicaIniziata: false,
  versionePolitica: 0,
  // Regola di ciò che il garzone sa all'inizio (main.js iniziaPolitica): 2 = dal 12/12/2026, solo la propria casata.
  // Le partite salvate con una regola più vecchia tornano a questa al caricamento.
  REGOLA_CASATE: 2,
  regolaCasate: 2,
  // Edifici scoperti nei luoghi murati (pianta del luogo nella minimappa): { [id del luogo]: [chiavi] }; la chiave è
  // tipo@x,z della porta (m del mondo, arrotondati). Si scoprono passando vicino alla porta.
  edifici: {},
  versioneEdifici: 0,
  // Posti naturali singolari (cardine, 20/12/2026: non si vedono prima di averli trovati). `visti`: gli id dei siti
  // 'naturale' passati entro ~40 m o esaminati, che la Carta segna; `zone`: quelli di cui si è sentito dire, che la Carta
  // segna solo come una zona larga attorno (Naturali.zona) finché non si trovano. `daRicostruire`: salvataggio di prima,
  // main.js rifà il registro dai ristori e dalle celle percorse (preparaConoscenza).
  naturali: { visti: new Set(), zone: new Set() },
  // Zone delle voci sugli altri posti (richiesta dell'utente, 21/12/2026: una voce non scopre più la Carta attorno al posto):
  // [{ x, z, r, id, tipo }] m del mondo; `id` del sito (null per una voce sbagliata: lì non c'è niente). main.js le toglie
  // quando il posto si vede o, per le sbagliate, quando si passa nel mezzo della zona.
  zoneVoci: [],
  versioneNaturali: 0,
  naturaliDaRicostruire: false,

  /** Griglia vuota per un mondo largo larghezzaM × altezzaM metri. */
  init(larghezzaM, altezzaM) {
    this.w = Math.max(1, Math.ceil(larghezzaM / this.CELLA));
    this.h = Math.max(1, Math.ceil(altezzaM / this.CELLA));
    this.dati = new Uint8Array(this.w * this.h);
    this.ws = Math.max(1, Math.ceil(larghezzaM / this.CELLA_SCORTO));
    this.hs = Math.max(1, Math.ceil(altezzaM / this.CELLA_SCORTO));
    this.scorto = new Uint8Array(this.ws * this.hs);
    this.versioneScorto++; this.vista = 0;
    this._initPolitica(larghezzaM, altezzaM);
    this.edifici = {}; this.versioneEdifici++;
    this._initNaturali();
    this.generazione++; this.versione++;
    this._sporco = { x0: 0, y0: 0, x1: this.w - 1, y1: this.h - 1 };
  },
  _initNaturali(daRicostruire = false) {
    this.naturali = { visti: new Set(), zone: new Set() };
    this.zoneVoci = [];
    this.naturaliDaRicostruire = daRicostruire;
    this.versioneNaturali++;
  },
  /** Il posto naturale `id` è stato trovato (la Carta lo segna)? Fuori dalla Storia sempre. */
  naturaleVisto(id) { return !this.attiva || this.naturali.visti.has(id); },
  /** Del posto naturale `id` si è sentito dire (la Carta ne segna la zona) e non lo si è ancora trovato? */
  naturaleInZona(id) { return this.attiva && this.naturali.zone.has(id) && !this.naturali.visti.has(id); },
  /** Il posto naturale `id` è trovato; la sua zona non serve più. true se è nuovo. */
  vediNaturale(id) {
    if (this.naturali.visti.has(id)) return false;
    this.naturali.visti.add(id); this.naturali.zone.delete(id); this.versioneNaturali++;
    return true;
  },
  /** La zona di una voce su un altro posto (o su niente, se sbagliata): true se è nuova. Una sola zona per sito. */
  zonaVoce(z) {
    if (!z || !Number.isFinite(z.x) || !Number.isFinite(z.z)) return false;
    if (z.id != null ? this.zoneVoci.some((q) => q.id === z.id) : this.zoneVoci.some((q) => Math.hypot(q.x - z.x, q.z - z.z) < 100)) return false;
    this.zoneVoci.push({ x: Math.round(z.x), z: Math.round(z.z), r: Math.round(z.r || 600), id: z.id ?? null, tipo: z.tipo || null });
    if (this.zoneVoci.length > 300) this.zoneVoci.shift();
    this.versioneNaturali++;
    return true;
  },
  /** Toglie le zone delle voci per cui `via(zona)` è vero. */
  togliZoneVoci(via) {
    const n = this.zoneVoci.length;
    this.zoneVoci = this.zoneVoci.filter((q) => !via(q));
    if (this.zoneVoci.length !== n) this.versioneNaturali++;
  },
  /** Si è sentito dire del posto naturale `id`: la sua zona. true se è nuova (non per i posti già trovati). */
  zonaNaturale(id) {
    if (this.naturali.visti.has(id) || this.naturali.zone.has(id)) return false;
    this.naturali.zone.add(id); this.versioneNaturali++;
    return true;
  },
  _initPolitica(larghezzaM, altezzaM) {
    this.wp = Math.max(1, Math.ceil(larghezzaM / this.CELLA_POLITICA));
    this.hp = Math.max(1, Math.ceil(altezzaM / this.CELLA_POLITICA));
    this.politica = new Uint8Array(this.wp * this.hp);
    this.casate = new Set();
    this.politicaIniziata = false;
    this.regolaCasate = this.REGOLA_CASATE;
    this.versionePolitica++;
  },

  /** Si sa di chi sono le terre in (x, z)? Fuori dalla Storia sempre. */
  politicaNota(x, z) {
    if (!this.attiva || !this.politica) return true;
    const i = Math.floor(x / this.CELLA_POLITICA), j = Math.floor(z / this.CELLA_POLITICA);
    return i >= 0 && j >= 0 && i < this.wp && j < this.hp && this.politica[j * this.wp + i] === 1;
  },
  /** Come politicaNota, per la cella `k` della griglia politica (= cella della Carta). */
  politicaNotaCella(k) { return !this.attiva || !this.politica || this.politica[k] === 1; },
  /** Si viene a sapere di chi sono le terre entro `raggio` m da (x, z); `filtro(k)`: solo le celle per cui è vero. */
  notaPolitica(x, z, raggio, filtro = null) {
    if (!this.politica) return 0;
    const C = this.CELLA_POLITICA, r = raggio / C, ci = x / C, cj = z / C;
    const i0 = Math.max(0, Math.floor(ci - r)), i1 = Math.min(this.wp - 1, Math.floor(ci + r));
    const j0 = Math.max(0, Math.floor(cj - r)), j1 = Math.min(this.hp - 1, Math.floor(cj + r));
    let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i + 0.5 - ci, dy = j + 0.5 - cj, k = j * this.wp + i;
      if (dx * dx + dy * dy > r * r || this.politica[k] || (filtro && !filtro(k))) continue;
      this.politica[k] = 1; n++;
    }
    if (n) this.versionePolitica++;
    return n;
  },
  /** Segna note le celle `k` per cui `filtro(k)` è vero (tutto un territorio). */
  notaCelle(filtro) {
    if (!this.politica) return 0;
    let n = 0;
    for (let k = 0; k < this.politica.length; k++) if (!this.politica[k] && filtro(k)) { this.politica[k] = 1; n++; }
    if (n) this.versionePolitica++;
    return n;
  },
  /** Si ha notizia della casata (città, ordine) `id`? Fuori dalla Storia sempre. */
  conosciuta(id) { return !this.attiva || this.casate.has(id); },
  /** Si viene a sapere della casata `id` (o di più). true se è una notizia nuova. */
  conosci(...ids) {
    let nuova = false;
    for (const id of ids) if (id && !this.casate.has(id)) { this.casate.add(id); nuova = true; }
    if (nuova) this.versionePolitica++;
    return nuova;
  },

  reset() {
    this.attiva = false; this.w = this.h = 0; this.dati = null; this.generazione++; this.versione++; this._sporco = null;
    this.ws = this.hs = 0; this.scorto = null; this.versioneScorto++; this.vista = 0;
    this.wp = this.hp = 0; this.politica = null; this.casate = new Set(); this.politicaIniziata = false; this.regolaCasate = this.REGOLA_CASATE; this.versionePolitica++;
    this.edifici = {}; this.versioneEdifici++;
    this._initNaturali();
  },
  /** L'edificio `chiave` del luogo `id` è scoperto? */
  edificioNoto(id, chiave) { return !!this.edifici[id]?.includes(chiave); },
  /** Segna scoperto l'edificio; true se è nuovo. */
  scopriEdificio(id, chiave) {
    const l = this.edifici[id] ?? (this.edifici[id] = []);
    if (l.includes(chiave)) return false;
    l.push(chiave); this.versioneEdifici++;
    return true;
  },

  /**
   * Segna come scorta la cella (larga) che contiene (x, z). true se è cambiata. La versione cresce solo con
   * chiudiScorto(), a vista finita: chi disegna rifà una volta sola.
   */
  scorgi(x, z) {
    if (!this.scorto) return false;
    const i = Math.floor(x / this.CELLA_SCORTO), j = Math.floor(z / this.CELLA_SCORTO);
    if (i < 0 || j < 0 || i >= this.ws || j >= this.hs) return false;
    const k = j * this.ws + i;
    if (this.scorto[k]) return false;
    this.scorto[k] = 1;
    this._scortoNuovo = true;
    return true;
  },
  /** Fine di una vista dalle alture: se qualcosa è stato scorto, la versione cresce. */
  chiudiScorto() { if (this._scortoNuovo) { this._scortoNuovo = false; this.versioneScorto++; } },
  /** La cella (larga) che contiene (x, z) è stata scorta da un'altura? */
  eScorto(x, z) {
    if (!this.scorto) return false;
    const i = Math.floor(x / this.CELLA_SCORTO), j = Math.floor(z / this.CELLA_SCORTO);
    return i >= 0 && j >= 0 && i < this.ws && j < this.hs && this.scorto[j * this.ws + i] === 1;
  },

  /** Livello della cella che contiene (x, z) in metri del mondo (fuori dalla griglia: 0). */
  livello(x, z) {
    if (!this.dati) return 0;
    const i = Math.floor(x / this.CELLA), j = Math.floor(z / this.CELLA);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return 0;
    return this.dati[j * this.w + i];
  },

  /** Porta almeno a `livello` le celle entro `raggio` m da (x, z). Ritorna quante celle sono cambiate. */
  rivela(x, z, raggio, livello) {
    if (!this.dati) return 0;
    const C = this.CELLA, r = raggio / C, ci = x / C, cj = z / C;
    const i0 = Math.max(0, Math.floor(ci - r)), i1 = Math.min(this.w - 1, Math.floor(ci + r));
    const j0 = Math.max(0, Math.floor(cj - r)), j1 = Math.min(this.h - 1, Math.floor(cj + r));
    let n = 0;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = i + 0.5 - ci, dy = j + 0.5 - cj;
        if (dx * dx + dy * dy > r * r) continue;
        const k = j * this.w + i;
        if (this.dati[k] < livello) { this.dati[k] = livello; n++; }
      }
    }
    if (n) {
      this.versione++;
      const s = this._sporco;
      this._sporco = s ? { x0: Math.min(s.x0, i0), y0: Math.min(s.y0, j0), x1: Math.max(s.x1, i1), y1: Math.max(s.y1, j1) }
        : { x0: i0, y0: j0, x1: i1, y1: j1 };
    }
    return n;
  },

  /** Il rettangolo (celle) cambiato dall'ultima chiamata, o null; lo azzera. */
  prendiSporco() { const s = this._sporco; this._sporco = null; return s; },

  /** Quota di celle conosciute (≥ 1), per F3 e per le prove. */
  quota() {
    if (!this.dati) return 0;
    let n = 0;
    for (let k = 0; k < this.dati.length; k++) if (this.dati[k]) n++;
    return n / this.dati.length;
  },

  // Salvataggio: corse di valori uguali [valore, lunghezza, …] (la griglia è quasi tutta 0).
  _corse(a) {
    const corse = [];
    let v = a[0], n = 0;
    for (let k = 0; k < a.length; k++) {
      if (a[k] === v) { n++; continue; }
      corse.push(v, n); v = a[k]; n = 1;
    }
    corse.push(v, n);
    return corse;
  },
  toJSON() {
    if (!this.dati) return null;
    return { cella: this.CELLA, w: this.w, h: this.h, corse: this._corse(this.dati),
      ...(this.scorto ? { scorto: { cella: this.CELLA_SCORTO, w: this.ws, h: this.hs, corse: this._corse(this.scorto) }, vista: this.vista } : {}),
      ...(this.politica && this.politicaIniziata ? { politica: { cella: this.CELLA_POLITICA, w: this.wp, h: this.hp,
        corse: this._corse(this.politica), casate: [...this.casate], regola: this.regolaCasate } } : {}),
      ...(Object.keys(this.edifici).length ? { edifici: this.edifici } : {}),
      naturali: { visti: [...this.naturali.visti], zone: [...this.naturali.zone] }, zoneVoci: this.zoneVoci };
  },
  /** Ripristina; false se i dati mancano o non tornano (allora la griglia resta da preparare). */
  fromJSON(d) {
    if (!d || d.cella !== this.CELLA || !Array.isArray(d.corse) || !(d.w > 0) || !(d.h > 0)) { this.reset(); return false; }
    const dati = new Uint8Array(d.w * d.h);
    let k = 0;
    for (let c = 0; c < d.corse.length; c += 2) {
      const v = d.corse[c] | 0, n = d.corse[c + 1] | 0;
      if (k + n > dati.length) { this.reset(); return false; }
      dati.fill(v, k, k + n); k += n;
    }
    this.w = d.w; this.h = d.h; this.dati = dati;
    // Lo scorto (G2, passo 5): nei salvataggi di prima non c'è e parte vuoto.
    this.ws = Math.max(1, Math.ceil(d.w * this.CELLA / this.CELLA_SCORTO));
    this.hs = Math.max(1, Math.ceil(d.h * this.CELLA / this.CELLA_SCORTO));
    this.scorto = new Uint8Array(this.ws * this.hs);
    const S = d.scorto;
    if (S && S.cella === this.CELLA_SCORTO && S.w === this.ws && S.h === this.hs && Array.isArray(S.corse)) {
      let q = 0;
      for (let c = 0; c < S.corse.length; c += 2) {
        const v = S.corse[c] | 0, n = S.corse[c + 1] | 0;
        if (q + n > this.scorto.length) break;
        this.scorto.fill(v, q, q + n); q += n;
      }
    }
    this.versioneScorto++;
    this.vista = d.vista | 0;              // salvataggi di prima: 0, lo scorto si rifà dal percorso
    // La conoscenza politica (G3): nei salvataggi di prima non c'è e si riparte da ciò che il garzone sa (main.js).
    this._initPolitica(d.w * this.CELLA, d.h * this.CELLA);
    const P = d.politica;
    if (P && P.cella === this.CELLA_POLITICA && P.w === this.wp && P.h === this.hp && Array.isArray(P.corse)) {
      let q = 0;
      for (let c = 0; c < P.corse.length; c += 2) {
        const v = P.corse[c] | 0, n = P.corse[c + 1] | 0;
        if (q + n > this.politica.length) break;
        this.politica.fill(v, q, q + n); q += n;
      }
      this.casate = new Set(Array.isArray(P.casate) ? P.casate : []);
      this.politicaIniziata = true;
      this.regolaCasate = Number.isFinite(P.regola) ? P.regola : 1;
    }
    // Edifici scoperti (pianta del luogo): nei salvataggi di prima non ci sono.
    this.edifici = {};
    if (d.edifici && typeof d.edifici === 'object') {
      for (const [id, l] of Object.entries(d.edifici)) if (Array.isArray(l)) this.edifici[id] = l.filter((c) => typeof c === 'string');
    }
    this.versioneEdifici++;
    // Posti naturali trovati e sentiti: nei salvataggi di prima non ci sono (si ricostruiscono, main.js).
    const N = d.naturali, ids = (a) => (Array.isArray(a) ? a.filter(Number.isFinite) : []);
    this._initNaturali(!N);
    if (N) { this.naturali.visti = new Set(ids(N.visti)); this.naturali.zone = new Set(ids(N.zone).filter((id) => !this.naturali.visti.has(id))); }
    this.zoneVoci = Array.isArray(d.zoneVoci) ? d.zoneVoci.filter((q) => q && Number.isFinite(q.x) && Number.isFinite(q.z) && Number.isFinite(q.r)) : [];
    this.generazione++; this.versione++;
    this._sporco = { x0: 0, y0: 0, x1: this.w - 1, y1: this.h - 1 };
    return true;
  },
};
