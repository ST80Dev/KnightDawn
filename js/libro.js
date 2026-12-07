// Knight Dawn — Il Libro delle Cronache (docs/ARCHI.md §7). Script classico, globale `Libro`, senza Three.js né DOM.
// Mentre si gioca, il libro raccoglie APPUNTI compatti (fatti del mondo saputi dal cavaliere, gesta, giuramenti, seguito);
// a ogni fine Tempo chiude un capitolo (o lo fonde col successivo se il Tempo è povero) e ne scrive la prosa con i modelli
// di js/data/libro.js. Nel salvataggio vanno solo gli appunti e le varianti usate (`u`): la prosa si riscrive uguale a
// ogni lettura (stesso seme, stessi appunti). Deterministico, niente rete, niente modelli linguistici.
//
// Appunto (chiavi corte, per il peso del salvataggio):
//   mondo:     { t: tipo del fatto di cronaca, id, g: giorno, p: peso, a, b: casate, l: luogo, x, z: km, c: 1 se voce,
//                r: 1 se saputo tardi, v: vincitori, e: esito, s, s2: persone, f: 1 se donna, tit, come, al: [alleati], u, gg }
//   cavaliere: { t: 'scontro', e: 'vittoria'|'sconfitta'|'fuga'|'parlamento', k: categoria, tp: 'bestia'|'umano'|'mitico', l }
//              { t: 'incarico', n: titolo, e: 'riuscito'|'fallito', l, a? }   { t: 'giura'|'scioglie', a, l }
//              { t: 'titolo', n, l }  { t: 'stima', a, v: ±1, n: parola }  { t: 'fama', n }  { t: 'visita', l }
//              { t: 'compagno', e: 'entra'|'esce'|'muore', n, m, l }  { t: 'covo', e: 'preso'|'perso', l }
//              { t: 'arco', n, e }  { t: 'eta', n }  { t: 'quiete', n }

const Libro = {
  VERSIONE: 1,
  GIORNI_TEMPO: 12.5,
  seme: 0,
  nome: '',
  casate: {},      // id → { c: cognome, s: soprannome («dei Tre Tridenti») }
  appunti: [],
  capitoli: [],    // { n, tipo: 'apertura'|'prima'|'tempo'|'quiete'|'fine', da, a, ti, t0, lu, er, note, u, snap?, ep? }
  aperto: null,    // il capitolo in corso: { da, t0, tempi }

  oss: null,       // ciò che il gioco ha già visto (per annotare solo i cambiamenti: js/3d/main.js, libroControlla)
  ti: 0,           // il Tempo in corso (indice dall'inizio del conto)
  daConvertire: false,   // caricato da un salvataggio di prima del Libro: al primo controllo, «Prima di queste pagine»

  reset(seme = 0, nome = '') {
    this.seme = seme >>> 0; this.nome = nome; this.casate = {}; this.appunti = []; this.capitoli = []; this.aperto = null;
    this.oss = null; this.ti = 0; this.daConvertire = false;
  },
  get dati() { return typeof LIBRO_DATI !== 'undefined' ? LIBRO_DATI : null; },

  /** Nome e soprannome di una casata (una volta: il cognome non cambia). */
  registraCasata(id, cognome, soprannome) {
    if (!id || !cognome) return;
    this.casate[id] = { c: cognome, ...(soprannome ? { s: soprannome } : {}) };
  },

  /** Un appunto per il capitolo in corso. */
  annota(n) {
    if (!n || !n.t) return;
    if (n.id && this.appunti.some((q) => q.id === n.id)) return;
    this.appunti.push(n);
  },

  /** Un fatto della cronaca del mondo (js/mondo/cronaca.js) → appunto. `voce`: saputo solo per voce; `tardi`: accaduto
   *  prima del capitolo in corso; `unione`: il nome dell'unione (unione.sciolta). */
  daFatto(fx, { voce = false, tardi = false, unione = null, g = null } = {}) {
    if (!fx?.tipo) return null;
    const d = fx.dati ?? {}, [a, b] = fx.casate ?? [];
    // Il fatto come lo dà la cronaca (luogo: { nome, x, z }, giorno) o come lo tiene News (nomeLuogo, x, z, passo).
    const L = fx.luogo && typeof fx.luogo === 'object' ? fx.luogo : null;
    const n = { t: fx.tipo, id: String(fx.id), g: Math.round(g ?? fx.giorno ?? 0), p: fx.peso ?? 1, a, b, l: L?.nome ?? fx.nomeLuogo ?? null };
    const x = L?.x ?? fx.x, z = L?.z ?? fx.z;
    if (Number.isFinite(x) && Number.isFinite(z)) { n.x = Math.round(x / 1000); n.z = Math.round(z / 1000); }
    if (voce) n.c = 1;
    if (tardi) n.r = 1;
    if (fx.esito) n.e = fx.esito;
    switch (fx.tipo) {
      case 'battaglia': n.v = d.vincitore ?? a; break;
      case 'guerra.dichiarata':
        if (d.attaccanti?.length && d.difensori?.length) {
          n.a = d.attaccanti[0]; n.b = d.difensori[0];
          const al = [...d.attaccanti.slice(1)];
          if (al.length) n.al = al.slice(0, 3);
        }
        n.w = d.guerra; break;
      case 'guerra.finita': n.w = d.guerra; if (d.vinto) n.v = d.vinto; if (d.giorni) n.gg = d.giorni; break;
      case 'assedio.iniziato': case 'assedio.finito': case 'borgo.preso': n.w = d.guerra; break;
      case 'morte': {
        n.s = d.signore; n.come = d.come;
        const m = /^È mort([oa]) .*? (\S+) \S+ della /.exec(fx.testo ?? '');
        if (m) { n.f = m[1] === 'a' ? 1 : 0; n.tit = m[2]; }
        if (!n.f) delete n.f;
        break;
      }
      case 'erede':
        if (fx.esito === 'nascita') { n.s = d.erede; if (/nata una figlia/.test(fx.testo ?? '')) n.f = 1; }
        else { n.s = d.signore; if (/la nuova signora/.test(fx.testo ?? '')) n.f = 1; }
        break;
      case 'matrimonio': [n.s, n.s2] = d.sposi ?? []; break;
      case 'casata.estinta': n.b = d.a ?? b; break;
      case 'unione.sciolta': n.u = unione ?? 'un\'unione di casate'; break;
      default: break;
    }
    for (const k of Object.keys(n)) if (n[k] == null) delete n[k];
    return n;
  },

  // ─── Capitoli ──────────────────────────────────────────────────────────────────────────────────────────────────

  /** Il capitolo d'apertura (a fine Veglia, o ricostruito per un salvataggio di prima). `snap`: lo stato del regno.
   *  snap = { casate: [{ id, r, l, s, tit, f }], guerre: [[a, b]], alleanze: [[a, b]], nemici: [[a, b]], unioni: [nome],
   *           cav: { eta, l, a, via, sig } }   `tempo`: { giorno, ti, lu, er } */
  apri(snap, tempo, tipo = 'apertura') {
    const t = tempo ?? { giorno: 0, ti: 0, lu: 1, er: 1 };
    const cap = { n: this.capitoli.length, tipo, da: t.giorno, a: t.giorno, ti: t.ti, t0: t.ti, lu: t.lu, er: t.er, note: [], snap };
    if (tipo === 'prima') { cap.note = this._scegli(this.appunti); this.appunti = []; }
    cap.u = this._scrivi(cap).u;
    this.capitoli.push(cap);
    this.aperto = { da: t.giorno, t0: t.ti + (tipo === 'prima' ? 0 : 0), tempi: 0 };
    return cap;
  },

  /** Il proemio: la prima pagina, solo nelle Storie nuove (all'inizio della Veglia). Non apre il conto dei capitoli.
   *  dati = { nome, eta, borgo, a: casata del borgo, tempo: 'Tempo del Ghiaccio', luce: 'Prima Luce', era: 'Prima', giorno }. */
  proemio(dati, tempo = { giorno: 0, ti: 0, lu: 1, er: 1 }) {
    if (this.capitoli.length) return null;
    const cap = { n: 0, tipo: 'proemio', da: tempo.giorno, a: tempo.giorno, ti: tempo.ti, t0: tempo.ti, lu: tempo.lu, er: tempo.er, note: [], snap: dati };
    cap.u = this._scrivi(cap).u;
    this.capitoli.push(cap);
    return cap;
  },
  /** Fine di un Tempo: chiude il capitolo, o lo lascia aperto se il Tempo è stato povero (al più una Luce).
   *  tempo = { giorno, ti (indice assoluto del Tempo che finisce), lu, er, forza? } → il capitolo chiuso, o null. */
  fineTempo(tempo) {
    if (!this.capitoli.length) return null;
    const R = this.dati?.regole ?? {};
    const ap = this.aperto ?? (this.aperto = { da: tempo.giorno, t0: tempo.ti, tempi: 0 });
    if (!ap.tempi) ap.t0 = tempo.ti;
    ap.tempi++;
    const peso = this.appunti.reduce((s, n) => s + this._peso(n), 0);
    if (!tempo.forza && peso < (R.pesoMinimo ?? 5) && ap.tempi < (R.tempiMassimi ?? 4)) return null;
    return this._chiudi('tempo', tempo);
  },

  /** Chiude subito (anni di quiete, ritiro, morte). tipo: 'quiete' | 'fine'; ep: { titolo, testo } per la fine.
   *  Per la quiete: prima `primaDellaQuiete` (chiude ciò che era successo prima), poi i fatti degli anni quieti, poi questo. */
  chiudi(tipo, tempo, ep = null) {
    if (!this.capitoli.length) return null;
    if (!this.aperto) this.aperto = { da: tempo.giorno, t0: tempo.ti, tempi: 0 };
    if (!this.aperto.tempi) this.aperto.t0 = tempo.ti;
    return this._chiudi(tipo, tempo, ep);
  },

  /** Prima del salto degli anni di quiete: chiude il capitolo in corso (se ha qualcosa) e ricorda da quando si parte. */
  primaDellaQuiete(tempo) {
    if (!this.capitoli.length) return null;
    const cap = this.appunti.length ? this._chiudi('tempo', tempo) : null;
    this.aperto = { da: tempo.giorno, t0: tempo.ti, tempi: 0, lu0: tempo.lu, er0: tempo.er };
    return cap;
  },
  _chiudi(tipo, tempo, ep = null) {
    const ap = this.aperto;
    const cap = { n: this.capitoli.length, tipo, da: ap.da, a: tempo.giorno, ti: tempo.ti, t0: ap.t0 ?? tempo.ti, lu: tempo.lu, er: tempo.er,
      note: this._scegli(this.appunti) };
    if (ep) cap.ep = ep;
    if (tipo === 'quiete' && ap.lu0) { cap.lu0 = ap.lu0; cap.er0 = ap.er0; }
    cap.u = this._scrivi(cap).u;
    this.capitoli.push(cap);
    this.appunti = [];
    this.aperto = { da: tempo.giorno, t0: tempo.ti + 1, tempi: 0 };
    return cap;
  },

  /** Peso di un appunto (per chiudere il capitolo e per scegliere che cosa raccontare). */
  _peso(n) {
    switch (n.t) {
      case 'incarico': return this._contaIncarico(n) ? 2 + (n.w ?? 4) / 4 : 0;
      case 'svolta': return 2.5;
      case 'campo': return 3;
      case 'giura': case 'scioglie': case 'titolo': case 'arco': return 3;
      case 'compagno': return n.e === 'muore' ? 3 : n.e === 'entra' ? 2 : 1;
      case 'covo': return 1.5;
      case 'fama': return 2;
      case 'stima': return 1.5;
      case 'eta': return 0;
      case 'quiete': return 5;
      case 'scontro': case 'visita': return 0;      // imprese minori: non entrano (deciso dall'utente, 6/12/2026)
      default: return (n.p ?? 1) * (n.c ? 0.6 : 1) * (n.r ? 0.8 : 1);
    }
  },
  /** Un incarico entra nel libro solo se è importante (n.w ≥ sogliaIncarico). */
  _contaIncarico(n) { return (n.w ?? 0) >= (this.dati?.regole?.sogliaIncarico ?? 4); },
  /** Importanza di un incarico dal catalogo: `libro.peso` se c'è; altrimenti rischio + 2 se il committente è una casata
   *  + 1 per consiglio e mediazione (le faccende delicate). Le trame (archi) non passano di qui. */
  pesoIncarico(def) {
    if (!def) return 0;
    if (def.libro?.peso != null) return def.libro.peso;
    return (def.rischio ?? 1) + (def.committente === 'casata' ? 2 : 0) + (/^(consiglio|mediazione)$/.test(def.genere ?? '') ? 1 : 0);
  },
  /** Il riassunto di un incarico per il libro (catalogo: def.libro.riuscito / .fallito), o null. Sostituibile (verifiche). */
  riassunto(id, esito) {
    const def = typeof Incarichi !== 'undefined' ? Incarichi.def?.(id) : null;
    return def?.libro?.[esito] ?? null;
  },
  /** Gli appunti da tenere nel salvataggio (i più pesanti; tutti quelli del cavaliere fino al tetto). */
  _scegli(ap) {
    const max = this.dati?.regole?.noteMassime ?? 24;
    if (ap.length <= max) return ap.slice();
    const ord = ap.map((n, i) => ({ n, i, w: this._peso(n) + (Libro._delMondo(n) ? 0 : 0.5) })).sort((x, y) => y.w - x.w).slice(0, max);
    return ord.sort((x, y) => x.i - y.i).map((o) => o.n);
  },
  _delMondo(n) { return !/^(scontro|incarico|giura|scioglie|titolo|stima|fama|visita|compagno|covo|arco|eta|quiete|svolta|campo)$/.test(n.t); },

  // ─── Lettura ───────────────────────────────────────────────────────────────────────────────────────────────────

  /** Il testo di un capitolo: { titolo, sottotitolo, rubrica, paragrafi: [testo] }. */
  testo(i) {
    const cap = typeof i === 'number' ? this.capitoli[i] : i;
    if (!cap) return null;
    const { u, ...t } = this._scrivi(cap);
    return t;
  },
  /** Il frontespizio. */
  frontespizio() {
    const D = this.dati;
    return { titolo: D?.nome ?? 'Il Libro delle Cronache', sotto: (D?.frontespizio ?? 'Cronache di Ser {nome}').replace('{nome}', this.nome || '…') };
  },
  /** Indice: [{ n, titolo, sottotitolo }]. */
  indice() {
    return this.capitoli.map((c) => ({ n: c.n, titolo: this._titolo(c), sottotitolo: this._sottotitolo(c) }));
  },

  // ─── Scrittura ─────────────────────────────────────────────────────────────────────────────────────────────────

  _h(str) {   // hash FNV-1a → [0, 1)
    let h = 2166136261 ^ this.seme;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  },
  _romano(n) {
    const R = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let s = ''; for (const [v, c] of R) while (n >= v) { s += c; n -= v; }
    return s;
  },
  _numero(n) {
    const U = ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici',
      'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
    if (n < 20) return U[n];
    const D = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];
    if (n < 100) {
      const d = D[Math.floor(n / 10)], u = n % 10;
      if (!u) return d;
      const uu = U[u];
      return (u === 1 || u === 8 ? d.slice(0, -1) : d) + (u === 3 ? 'tré' : uu);
    }
    return String(n);
  },
  _giorni(g) {
    const n = Math.max(1, Math.round(g));
    if (n === 1) return 'un giorno';
    if (n < 20) return `${this._numero(n)} giorni`;
    if (n < 45) return 'molti giorni';
    return n < 90 ? 'più di un mese' : 'mesi';
  },
  _ordinale(n) { return ['Prima', 'Seconda', 'Terza', 'Quarta', 'Quinta', 'Sesta', 'Settima', 'Ottava', 'Nona', 'Decima'][n - 1] ?? `${n}ª`; },
  _nomeTempo(ti) {
    const p = ((ti % 4) + 4) % 4;
    return ['Tempo del Ghiaccio', 'Tempo del Fiore', 'Tempo del Sole', 'Tempo della Foglia'][p];
  },
  _titolo(c) {
    const D = this.dati;
    if (c.tipo === 'apertura') return D?.apertura?.titolo ?? 'Come stavano le cose';
    if (c.tipo === 'prima') return D?.prima?.titolo ?? 'Prima di queste pagine';
    if (c.tipo === 'proemio') return D?.proemio?.titolo ?? 'Proemio';
    // I capitoli si contano dal primo racconto: proemio, apertura e «prima di queste pagine» non hanno numero.
    const numero = 1 + this.capitoli.slice(0, c.n).filter((x) => !/^(proemio|apertura|prima)$/.test(x.tipo)).length;
    const base = `Capitolo ${this._romano(numero)}`;
    if (c.tipo === 'quiete') return `${base} · ${D?.quiete?.titolo ?? 'Gli anni quieti'}`;
    if (c.tipo === 'fine' && c.ep?.titolo) return `${base} · ${c.ep.titolo}`;
    return base;
  },
  _sottotitolo(c) {
    const luce = `${this._ordinale(c.lu ?? 1)} Luce dell'Era ${this._ordinale(c.er ?? 1)}`;
    if (c.tipo === 'proemio') return this.dati?.proemio?.sottotitolo ?? 'Al lettore';
    if (c.tipo === 'apertura' || c.tipo === 'prima') return luce;
    if (c.tipo === 'quiete' && c.lu0) return `Dalla ${this._ordinale(c.lu0)} Luce${c.er0 !== c.er ? ` dell'Era ${this._ordinale(c.er0)}` : ''} alla ${luce}`;
    if ((c.ti ?? 0) <= (c.t0 ?? 0)) return `Il ${this._nomeTempo(c.ti ?? 0)}, ${luce}`;
    return `Dal ${this._nomeTempo(c.t0)} al ${this._nomeTempo(c.ti)}, ${luce}`;
  },

  /** Scrive un capitolo → { titolo, sottotitolo, rubrica, paragrafi, u (varianti usate) }. */
  _scrivi(cap) {
    const D = this.dati;
    const S = this._stato(cap);
    let paragrafi = [], rubrica = null;
    if (!D) return { titolo: this._titolo(cap), sottotitolo: this._sottotitolo(cap), rubrica, paragrafi, u: [] };
    if (cap.tipo === 'proemio') {
      paragrafi = this._proemio(cap, S);
    } else if (cap.tipo === 'apertura' || cap.tipo === 'prima') {
      paragrafi = this._apertura(cap, S);
      if (cap.tipo === 'prima') {
        paragrafi.unshift(this._scegliVar(S, 'prima.inizio', D.prima.inizio, {}));
        paragrafi.push(...this._corpo(cap, S).paragrafi);
      }
    } else {
      const corpo = this._corpo(cap, S);
      paragrafi = corpo.paragrafi; rubrica = corpo.rubrica;
      if (cap.tipo === 'fine' && cap.ep?.testo) paragrafi.push(cap.ep.testo);
    }
    paragrafi = paragrafi.filter(Boolean).map((p) => this._pulisci(p));
    return { titolo: this._titolo(cap), sottotitolo: this._sottotitolo(cap), rubrica, paragrafi, u: [...S.usate] };
  },

  /** Stato di scrittura di un capitolo: varianti recenti da evitare, casate già presentate, menzioni. */
  _stato(cap) {
    const R = this.dati?.regole ?? {};
    const recenti = new Set();
    for (let k = Math.max(0, cap.n - (R.memoria ?? 3)); k < cap.n; k++) for (const u of this.capitoli[k]?.u ?? []) recenti.add(u);
    // Le frasi di cornice (stagioni, chiuse, compleanni) tornano a ogni capitolo: memoria lunga, finché ce ne sono di libere.
    for (let k = Math.max(0, cap.n - (R.memoriaCornice ?? 32)); k < cap.n; k++)
      for (const u of this.capitoli[k]?.u ?? []) if (/^(stagione|piuTempi|chiuse|compleanno|vuoto|paragrafo|leadCavaliere)/.test(u)) recenti.add(u);
    const presentate = new Set();
    for (let k = 0; k < cap.n; k++) {
      const c = this.capitoli[k];
      for (const n of c.note ?? []) for (const id of [n.a, n.b, n.v, ...(n.al ?? [])]) if (id) presentate.add(id);
      if (c.snap) for (const id of this._presentateIn(c.snap)) presentate.add(id);
    }
    return { cap, recenti, usate: new Set(), presentate, menz: {}, k: 0, slot: 0 };
  },

  /** Le casate nominate nel capitolo d'apertura (stesso ordine di _apertura). */
  _presentateIn(sn) {
    if (sn.tipoProemio || (sn.borgo !== undefined && !sn.casate)) return sn.a ? [sn.a] : [];
    const cs = (sn.casate ?? []).slice().sort((a, b) => (b.r ?? 0) - (a.r ?? 0)).slice(0, 9).map((c) => c.id);
    for (const xs of [...(sn.guerre ?? []).slice(0, 3), ...(sn.alleanze ?? []).slice(0, 3), ...(sn.nemici ?? []).slice(0, 1)]) cs.push(...xs);
    if (sn.cav?.a) cs.push(sn.cav.a);
    if (sn.cav?.sig) cs.push(sn.cav.sig);
    return cs;
  },
  /** Sceglie una variante (deterministica, evita le recenti e quelle già usate nel capitolo). */
  _scegliVar(S, chiave, lista, v, cond = () => true) {
    if (!lista?.length) return '';
    let cand = lista.map((x, i) => ({ i, t: typeof x === 'string' ? x : x.t, se: typeof x === 'string' ? null : x.se }))
      .filter((x) => cond(x.se, x.t));
    if (!cand.length) return '';
    // Con un rimando disponibile, si preferisce una variante che lo usa.
    if (cand.some((x) => x.se === 'R') && this._h(`${S.cap.n}|${chiave}|R|${S.slot}`) < 0.65) cand = cand.filter((x) => x.se === 'R');
    else if (cand.some((x) => x.se === 'alleati')) cand = cand.filter((x) => x.se === 'alleati');
    const libere = cand.filter((x) => !S.recenti.has(`${chiave}.${x.i}`) && !S.usate.has(`${chiave}.${x.i}`));
    const pool = libere.length ? libere : cand.filter((x) => !S.usate.has(`${chiave}.${x.i}`)).length ? cand.filter((x) => !S.usate.has(`${chiave}.${x.i}`)) : cand;
    const x = pool[Math.floor(this._h(`${S.cap.n}|${chiave}|${S.slot++}`) * pool.length)];
    S.usate.add(`${chiave}.${x.i}`);
    return this._riempi(x.t, v, S);
  },

  // Articoli e preposizioni articolate per i cognomi al plurale.
  _art(cog) { return /^([aeiouAEIOU]|[sS][^aeiouAEIOU]|[zZxXyY]|[gG]n|[pP]s)/.test(cog) ? 'gli' : 'i'; },
  _prep(prep, art) {
    const T = { di: ['dei', 'degli'], a: ['ai', 'agli'], da: ['dai', 'dagli'], in: ['nei', 'negli'], su: ['sui', 'sugli'] };
    if (T[prep]) return T[prep][art === 'i' ? 0 : 1];
    return prep ? `${prep} ${art}` : art;
  },
  _casata(id, prep, S) {
    const c = this.casate[id];
    if (!c) return prep ? `${prep === 'di' ? 'di' : prep} una casata` : 'una casata';
    const m = S.menz[id] = (S.menz[id] ?? 0) + 1;
    const art = this._art(c.c);
    if (!S.presentate.has(id)) {
      S.presentate.add(id);
      return c.s ? `${this._prep(prep, art)} ${c.c}, detti ${c.s},` : `${this._prep(prep, art)} ${c.c}`;
    }
    S.alt = S.alt ?? {};
    if (m > 1 && c.s && !S.alt[id] && this._h(`${S.cap.n}|q|${id}|${m}`) < 0.3) { S.alt[id] = true; return prep ? `${prep} quelli ${c.s}` : `quelli ${c.s}`; }
    S.alt[id] = false;
    return `${this._prep(prep, art)} ${c.c}`;
  },
  /** Il nome di un'unione con l'articolo: «il Ducato di Frostmere», «della Contea di …». */
  _unione(nome, prep) {
    if (!nome) return prep ? `${prep} un'unione di casate` : 'un\'unione di casate';
    const f = /^(Contea|Signoria|Lega|Marca|Repubblica|Confederazione)\b/.test(nome);
    const A = f ? { '': 'la', di: 'della', a: 'alla', da: 'dalla', su: 'sulla', in: 'nella' } : { '': 'il', di: 'del', a: 'al', da: 'dal', su: 'sul', in: 'nel' };
    return `${A[prep ?? ''] ?? `${prep} ${A['']}`} ${nome}`;
  },
  _cavaliere(S) {
    const nome = this.nome || 'il cavaliere';
    S.k++;
    if (S.k === 1) return `Ser ${nome}`;
    const r = this._h(`${S.cap.n}|k|${S.k}`);
    return r < 0.45 ? 'il cavaliere' : r < 0.75 ? `Ser ${nome}` : nome;
  },
  _elencoCasate(ids, S) {
    const xs = ids.map((id) => this._casata(id, null, S));
    return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] ?? '';
  },
  _elenco(xs) { return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] ?? ''; },

  /** Riempie un modello. v: { A, B, V, P, L, S, S2, TIT, COME, T, C, M, N, NB, Q, GG, U, LIV, ETA, ELENCO, DIR, ALL } */
  _riempi(t, v, S) {
    return t.replace(/\{([A-Z0-9]+)(?::([a-z]+))?\}/g, (_, k, prep) => {
      switch (k) {
        case 'A': case 'B': case 'V': case 'P': return this._casata(v[k], prep, S);
        case 'K': return this._cavaliere(S);
        case 'ALL': return this._elencoCasate(v.ALL ?? [], S);
        case 'N': return typeof v.N === 'number' ? this._numero(v.N) : (v.N ?? '');
        case 'GG': return this._giorni(v.GG ?? 1);
        case 'U': return this._unione(v.U, prep);
        case 'ETA': return typeof v.ETA === 'number' ? this._numero(v.ETA) : (v.ETA ?? '');
        default: return v[k] ?? '';
      }
    });
  },
  _pulisci(p) {
    const art = { di: 'del', a: 'al', da: 'dal', su: 'sul', in: 'nel' };
    p = p.replace(/\u0000(.*)$/s, (m, resto) => this._minuscola(resto));
    return p.replace(/,\s*([.:;!?])/g, '$1').replace(/,\s*,/g, ',').replace(/\s+([,.:;])/g, '$1').replace(/\s{2,}/g, ' ')
      .replace(/\b([Dd]i|[Aa]|[Dd]a|[Ss]u|[Ii]n) il\b/g, (m, x) => { const r = art[x.toLowerCase()]; return x[0] === x[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r; }).replace(/\b([Aa]) (A[a-zà-ù])/g, '$1d $2').replace(/\b([Ee]) (E[a-zà-ù])/g, '$1d $2')
      .replace(/(^|[.!?]\s+)([a-zà-ù])/g, (m, a, b) => a + b.toUpperCase()).trim();
  },
  /** Minuscola la prima lettera di una frase che segue un connettivo (non i nomi propri: solo se la parola è comune). */
  _minuscola(f) {
    const w = /^[A-ZÀ-Ù][a-zà-ù]*'?/.exec(f)?.[0] ?? '';
    if (w && w !== 'Ser' && (this._comuni().has(w) || /'$/.test(w))) return f[0].toLowerCase() + f.slice(1);
    return f;
  },
  /** Le parole comuni che aprono le frasi dei modelli (la prima parola di ogni modello che non comincia con un nome):
   *  dopo un connettivo vanno in minuscola; i nomi propri (luoghi, persone, «Ser») restano come sono. */
  _comuni() {
    if (this._comuniCache) return this._comuniCache;
    const c = new Set(['Il', 'Lo', 'La', 'Le', 'I', 'Gli', 'Un', 'Una', 'Uno', 'E', 'Ma', 'Poi', 'Quelli', 'Quello']);
    const visita = (x) => {
      if (typeof x === 'string') { const m = /^([A-ZÀ-Ù][a-zà-ù]*'?)/.exec(x); if (m && m[1] !== 'Ser') c.add(m[1]); }
      else if (Array.isArray(x)) x.forEach(visita);
      else if (x && typeof x === 'object') (x.t ? visita(x.t) : Object.values(x).forEach(visita));
    };
    visita(this.dati ?? {});
    for (const k of ['frontespizio', 'nome']) c.delete(this.dati?.[k]?.split(' ')[0]);
    return (this._comuniCache = c);
  },
  // ─── Rimandi al prima ───
  /** Un appunto legato a `n`, in un capitolo precedente o prima nello stesso: → { nota, cap } o null. */
  _rimando(n, S) {
    const pari = (x) => (x.a === n.a && x.b === n.b) || (x.a === n.b && x.b === n.a);
    let pred = null, soloPrima = false;
    switch (n.t) {
      case 'guerra.dichiarata': pred = (x) => /^(scaramuccia|razzia)$/.test(x.t) && pari(x); break;
      case 'guerra.finita': pred = (x) => x.t === 'guerra.dichiarata' && (n.w ? x.w === n.w : pari(x)); soloPrima = true; break;
      case 'battaglia': pred = (x) => x.t === 'guerra.dichiarata' && pari(x); soloPrima = true; break;
      case 'assedio.iniziato': pred = (x) => x.t === 'guerra.dichiarata' && pari(x); break;
      case 'assedio.finito': case 'borgo.preso': pred = (x) => x.t === 'assedio.iniziato' && x.l === n.l; soloPrima = true; break;
      case 'ribellione': pred = (x) => x.t === 'borgo.preso' && x.l === n.l; soloPrima = true; break;
      case 'alleanza.fatta': pred = (x) => x.t === 'matrimonio' && pari(x); soloPrima = true; break;
      case 'alleanza.rotta': pred = (x) => x.t === 'alleanza.fatta' && pari(x); soloPrima = true; break;
      case 'casata.estinta': pred = (x) => x.t === 'morte' && x.a === n.a; soloPrima = true; break;
      case 'scioglie': pred = (x) => x.t === 'giura' && x.a === n.a; soloPrima = true; break;
      default: return null;
    }
    for (let k = S.cap.n - 1; k >= Math.max(0, S.cap.n - 16); k--) {
      const c = this.capitoli[k];
      const x = [...(c?.note ?? [])].reverse().find((q) => q !== n && pred(q));
      if (x) return { nota: x, cap: c };
    }
    if (!soloPrima) {
      const x = (S.cap.note ?? []).find((q) => q !== n && q.g < n.g && pred(q));
      if (x) return { nota: x, cap: S.cap };
    }
    return null;
  },
  /** Quando, rispetto al capitolo che si scrive: «nel Tempo del Fiore», «due Tempi prima», «la Luce passata». */
  _quando(capPrima, S) {
    if (capPrima === S.cap) return 'poco prima';
    const d = (S.cap.t0 ?? S.cap.ti) - (capPrima.ti ?? 0);
    if (d <= 1) return `nel ${this._nomeTempo(capPrima.ti)}`;
    if (d < 4) return `${this._numero(d)} Tempi prima`;
    const l = Math.round(d / 4);
    if (l <= 1) return this._h(`${S.cap.n}|ql`) < 0.5 ? 'la Luce passata' : 'un anno prima';
    return this._h(`${S.cap.n}|ql${l}`) < 0.5 ? `${this._numero(l)} Luci prima` : `${this._numero(l)} anni prima`;
  },
  _dir(dx, dz) {
    const D = this.dati.direzioni;
    return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? D[2] : D[3]) : (dz > 0 ? D[1] : D[0]);
  },

  /** Una frase per un appunto del mondo (o un gruppo: n.cnt), con voce/tardi. */
  _fraseMondo(n, S) {
    const D = this.dati, F = D.fatti;
    let chiave = n.t;
    if (n.t === 'guerra.finita') chiave = n.e === 'resa' && n.v ? 'guerra.finita.resa' : 'guerra.finita.pace';
    if (n.t === 'assedio.finito') chiave = n.e === 'respinto' ? 'assedio.finito.respinto' : 'assedio.finito';
    if (n.t === 'erede') chiave = n.e === 'nascita' ? 'nascita' : n.e === 'cugino' ? 'erede.cugino' : n.e === 'reggenza' ? 'erede.reggenza' : 'erede';
    if (n.cnt > 1) chiave = { razzia: 'razzie', scaramuccia: 'scaramucce', battaglia: 'battaglie' }[n.t] ?? chiave;
    const v = { A: n.a, B: n.b, L: n.l ?? 'un luogo senza nome', S: n.s, S2: n.s2, TIT: n.tit ?? (n.f ? 'signora' : 'signore'),
      COME: n.come ?? 'di malattia', U: n.u, N: n.cnt, ALL: n.al };
    if (chiave === 'battaglia' || chiave === 'battaglie') { v.V = n.v ?? n.a; v.P = v.V === n.a ? n.b : n.a; }
    if (chiave === 'guerra.finita.resa') { v.P = n.v; v.V = n.v === n.a ? n.b : n.a; }
    // assedio.finito: la casata che assediava è quella che se ne va (la rocca è di casate[0]).
    if (n.t === 'assedio.finito') v.B = n.b;
    const R = this._rimando(n, S);
    if (R) { v.Q = this._quando(R.cap, S); v.GG = n.gg ?? Math.max(1, n.g - R.nota.g); }
    if (n.t === 'razzia' && !n.l) return '';
    const genere = (se) => (se === 'donna' ? !!n.f : se === 'uomo' ? !n.f : true);
    const f = this._scegliVar(S, chiave, F[chiave] ?? [], v, (se) => (se === 'R' ? !!R : se === 'alleati' ? !!n.al?.length : genere(se)));
    if (!f) return '';
    // Una conseguenza (chi guadagna, chi perde): per i fatti importanti, non per le voci minori né per i gruppi.
    const C = this.dati.conseguenze?.[chiave];
    const pc = (n.p ?? 1) >= 3 ? 0.9 : (n.p ?? 1) >= 2 ? 0.65 : 0;
    const cons = C && !(n.cnt > 1) && (!n.c || (n.p ?? 1) >= 3) && this._h(`${S.cap.n}|cons|${n.id ?? n.g}`) < pc
      ? this._scegliVar(S, `cons.${chiave}`, C, v) : '';
    return this._incerto(f, n, S) + (cons ? ` ${cons}` : '');
  },
  /** Voce o notizia arrivata tardi: la frase si avvolge. */
  _incerto(f, n, S) {
    const D = this.dati;
    if (n.c || n.r) f = f.replace(/^Fu allora che /, '');
    if (n.c) {
      const senza = f.replace(/[.]$/, '');
      if (/[:;]/.test(senza) || this._h(`${S.cap.n}|vc|${n.id ?? n.g}`) < 0.55) {
        const pre = this._scegliVar(S, 'voce.prima', D.voce.prima, {});
        return `${pre}${this._minuscola(senza)}.`;
      }
      return `${senza}${this._scegliVar(S, 'voce.dopo', D.voce.dopo, {})}.`;
    }
    if (n.r) return `${this._scegliVar(S, 'tardi', D.tardi, {})}${this._minuscola(f.replace(/[.]$/, ''))}.`;
    return f;
  },

  /** Raggruppa le razzie di uno stesso villaggio, le scaramucce di una stessa coppia, le battaglie fra gli stessi. */
  _raggruppa(note) {
    const out = [], per = new Map();
    for (const n of note) {
      const k = n.t === 'razzia' ? `r|${n.a}|${n.l}` : n.t === 'scaramuccia' ? `s|${[n.a, n.b].sort()}` : null;
      if (k && !n.c && !n.r) {
        const g = per.get(k);
        if (g) { g.cnt = (g.cnt ?? 1) + 1; g.p += 0.5; continue; }
        const c = { ...n, cnt: 1 };
        per.set(k, c); out.push(c);
      } else out.push(n);
    }
    return out;
  },

  /** Il corpo di un capitolo: paragrafi di guerra, casate, cavaliere, seguito. → { paragrafi, rubrica } */
  _corpo(cap, S) {
    const D = this.dati, R = D.regole;
    const note = cap.note ?? [];
    const mondo = this._raggruppa(note.filter((n) => this._delMondo(n)));
    const cav = note.filter((n) => !this._delMondo(n));
    const paragrafi = [];
    const rub = { mondo: null, cav: null };

    // 1. Le contese: per coppia di casate.
    const GUERRA = /^(guerra\.dichiarata|guerra\.finita|battaglia|assedio\.iniziato|assedio\.finito|borgo\.preso|razzia|scaramuccia|ribellione)$/;
    const contese = new Map();
    for (const n of mondo.filter((x) => GUERRA.test(x.t))) {
      const k = [n.a, n.b].sort().join('|');
      if (!contese.has(k)) contese.set(k, { k, note: [], w: 0, grande: false, a: n.a, b: n.b });
      const c = contese.get(k);
      c.note.push(n); c.w += this._peso(n); if ((n.p ?? 1) >= 2 || n.cnt > 1) c.grande = true;
    }
    const ordC = [...contese.values()].sort((x, y) => y.w - x.w);
    const grandi = ordC.filter((c) => c.grande).slice(0, R.guerreMassime);
    const altre = ordC.filter((c) => c.grande && !grandi.includes(c));
    let dove = null;
    // Apertura del capitolo: la stagione (o i più Tempi).
    const qn = cav.find((n) => n.t === 'quiete');
    const apertura = (cap.tipo === 'quiete') ? (qn ? `${this._scegliVar(S, 'quiete', D.cavaliere.quiete, { N: qn.n })} ${this._scegliVar(S, 'quiete.mondo', D.quiete.mondo, {})}` : null) : (cap.ti > cap.t0)
      ? this._scegliVar(S, 'piuTempi', D.piuTempi, { N: cap.ti - cap.t0 + 1, T: this._nomeTempo(cap.t0) })
      : this._scegliVar(S, `stagione${((cap.ti % 4) + 4) % 4}`, D.stagioni[((cap.ti % 4) + 4) % 4], {});
    for (const c of grandi) {
      const ord = (t) => ({ 'guerra.dichiarata': 0, 'assedio.iniziato': 1, battaglia: 2, 'borgo.preso': 3, 'assedio.finito': 4, ribellione: 5, 'guerra.finita': 6 }[t] ?? 2);
      const scelte = c.note.slice().sort((x, y) => this._peso(y) - this._peso(x)).slice(0, R.frasiGuerra).sort((x, y) => x.g - y.g || ord(x.t) - ord(y.t));
      const frasi = [];
      let prima = null;
      for (const n of scelte) {
        let f = this._fraseMondo(n, S);
        if (!f) continue;
        if (prima && !n.c && !n.r) f = this._lega(f, n, prima, S);
        frasi.push(f); prima = n;
        if (!rub.mondo || this._peso(n) > rub.mondo.w) rub.mondo = { n, w: this._peso(n) };
      }
      if (!frasi.length) continue;
      const bil = this._bilancio(c, S);
      if (bil) frasi.push(bil);
      const centro = this._centro(scelte);
      if (paragrafi.length && !scelte[0].c && !scelte[0].r) frasi[0] = this._conPar(S, centro, dove, 'g') + frasi[0];
      if (centro) dove = centro;
      paragrafi.push(frasi.join(' '));
    }
    const sil = this._silenzio(contese, S);
    if (sil) { if (paragrafi.length) paragrafi[paragrafi.length - 1] += ' ' + sil; else paragrafi.push(sil); }
    const sit = grandi.length || mondo.length >= 3 ? this._situazione(S, mondo) : '';
    if (altre.length) {
      const el = altre.slice(0, 3).map((c) => this._scegliVar(S, 'guerraCorta', D.guerraCorta, { A: c.a, B: c.b }));
      const riga = this._scegliVar(S, 'altreGuerre', D.altreGuerre, { ELENCO: this._elenco(el) });
      if (paragrafi.length) paragrafi[paragrafi.length - 1] += ' ' + riga; else paragrafi.push(riga);
    }

    // 2. Le casate: morti ed eredi, nozze, nascite, alleanze, estinzioni, carestie.
    const casate = mondo.filter((x) => !GUERRA.test(x.t));
    if (casate.length) {
      const scelte = casate.slice().sort((x, y) => this._peso(y) - this._peso(x)).slice(0, R.frasiCasate);
      // Una morte si porta dietro il suo erede (stesso giorno, stessa casata).
      for (const n of scelte.filter((x) => x.t === 'morte')) {
        const e = casate.find((x) => x.t === 'erede' && x.a === n.a && x.g === n.g && x.e !== 'nascita');
        if (e && !scelte.includes(e)) scelte.push(e);
      }
      scelte.sort((x, y) => x.g - y.g || (x.t === 'morte' ? -1 : 1));
      const frasi = [];
      let prima = null;
      for (const n0 of scelte) {
        const dopoMorte = prima?.t === 'morte' && n0.t === 'erede' && n0.a === prima.a;
        const n = dopoMorte ? { ...n0, c: undefined, r: undefined } : n0;
        let f = this._fraseMondo(n, S);
        if (!f) continue;
        if (prima && !dopoMorte && !n.c && !n.r) f = this._lega(f, n, prima, S);
        frasi.push(f); prima = n;
        if (!rub.mondo || this._peso(n) > rub.mondo.w) rub.mondo = { n, w: this._peso(n) };
      }
      if (frasi.length) {
        const centro = this._centro(scelte);
        if (paragrafi.length && !scelte[0].c && !scelte[0].r) frasi[0] = this._conPar(S, centro, dove, 'c') + frasi[0];
        paragrafi.push(frasi.join(' '));
      }
    }

    // La stagione apre il primo paragrafo (o sta da sola).
    if (apertura) {
      if (paragrafi.length) paragrafi[0] = `${apertura} ${paragrafi[0].replace(/\u0000/, '')}`; else paragrafi.push(apertura);
    }
    if (sit) paragrafi.push(sit);
    // 3. Il cavaliere.
    const { frasi: fc, rub: rc } = this._fraseCavaliere(cav, S, grandi.length + casate.length > 0, grandi.length > 0);
    if (fc.length) { paragrafi.push(...fc.join(' ').split(/\s*¶\s*/).filter(Boolean)); rub.cav = rc; }
    // 4. Il seguito.
    const fs = this._fraseSeguito(cav, S);
    if (fs.length) paragrafi.push(fs.join(' '));
    // Chiusa: un compleanno, o una riga.
    const eta = cav.find((n) => n.t === 'eta');
    if (eta) paragrafi[paragrafi.length - 1] = `${paragrafi[paragrafi.length - 1] ?? ''} ${this._scegliVar(S, 'compleanno', D.compleanno, { ETA: eta.n })}`.trim();
    else if (paragrafi.length && cap.tipo === 'tempo' && this._h(`${cap.n}|chiusa`) < 0.35)
      paragrafi[paragrafi.length - 1] += ' ' + this._scegliVar(S, 'chiuse', D.chiuse, { T: this._nomeTempo(cap.ti) });
    if (!paragrafi.length || (paragrafi.length === 1 && apertura && paragrafi[0] === apertura))
      paragrafi.push(this._scegliVar(S, 'vuoto', D.vuoto, {}));

    // Rubrica: «Nel quale si narra …».
    const parti = [];
    if (rub.mondo) parti.push(this._rubrica(rub.mondo.n, S));
    if (rub.cav) parti.push(this._rubrica(rub.cav, S));
    const rubrica = parti.filter(Boolean).length ? `Nel quale si narra ${parti.filter(Boolean).join(', e ')}.` : null;
    return { paragrafi, rubrica };
  },
  /** Connettivo all'inizio di un paragrafo del mondo («Più a nord, », «Intanto, », o niente). Restituisce il prefisso;
   *  la frase che segue va messa in minuscola dal chiamante (lo fa _pulisci solo dopo il punto). */
  _conPar(S, centro, dove, k) {
    if (this._h(`${S.cap.n}|cp|${k}|${S.slot}`) > 0.6) return '';
    const dir = centro && dove && Math.hypot(centro.x - dove.x, centro.z - dove.z) > 15 ? this._dir(centro.x - dove.x, centro.z - dove.z) : null;
    const con = this._scegliVar(S, 'paragrafo', this.dati.connettivi.paragrafo, { DIR: dir }, (se) => se !== 'DIR' || !!dir);
    return con ? `${con}\u0000` : '';
  },
  /** Le note di guerra fra due casate dal capitolo `da` a questo (per il bilancio e i silenzi). */
  _notePari(a, b, da, S) {
    const pari = (x) => (x.a === a && x.b === b) || (x.a === b && x.b === a);
    const out = [];
    for (let k = da; k < S.cap.n; k++) out.push(...(this.capitoli[k]?.note ?? []).filter(pari));
    out.push(...(S.cap.note ?? []).filter(pari));
    return out;
  },
  /** La guerra fra le casate di una contesa, se è stata dichiarata in un capitolo precedente: → { nota, cap } o null. */
  _dichiarata(a, b, S) {
    for (let k = S.cap.n - 1; k >= Math.max(0, S.cap.n - 16); k--) {
      const c = this.capitoli[k];
      const fine = (c?.note ?? []).find((x) => x.t === 'guerra.finita' && ((x.a === a && x.b === b) || (x.a === b && x.b === a)));
      if (fine) return null;
      const x = (c?.note ?? []).find((q) => q.t === 'guerra.dichiarata' && ((q.a === a && q.b === b) || (q.a === b && q.b === a)));
      if (x) return { nota: x, cap: c };
    }
    return null;
  },
  /** Il bilancio di una guerra che dura da capitoli prima, quando in questo capitolo è successo qualcosa. */
  _bilancio(c, S) {
    if (c.note.some((x) => x.t === 'guerra.finita') || !c.note.some((x) => /^(battaglia|borgo\.preso|assedio\.finito|ribellione)$/.test(x.t))) return '';
    const D = this._dichiarata(c.a, c.b, S);
    if (!D || this._h(`${S.cap.n}|bil|${c.k}`) > 0.7) return '';
    const punti = { [c.a]: 0, [c.b]: 0 };
    for (const x of this._notePari(c.a, c.b, D.cap.n, S)) {
      if (x.t === 'battaglia') punti[x.v ?? x.a] = (punti[x.v ?? x.a] ?? 0) + 1;
      if (x.t === 'borgo.preso' || x.t === 'ribellione') punti[x.a] = (punti[x.a] ?? 0) + 2;
      if (x.t === 'assedio.finito' && x.e === 'respinto') punti[x.a] = (punti[x.a] ?? 0) + 1;
    }
    const [V, P] = (punti[c.a] ?? 0) >= (punti[c.b] ?? 0) ? [c.a, c.b] : [c.b, c.a];
    const Q = `${this._quando(D.cap, S)}`.replace(/^nel /, 'il ').replace(/ prima$/, ' fa');
    const k = Math.abs((punti[c.a] ?? 0) - (punti[c.b] ?? 0)) >= 2 ? 'pende' : 'pari';
    return this._scegliVar(S, `bilancio.${k}`, this.dati.bilancio[k], { V, P, Q });
  },
  /** Una guerra dichiarata nei capitoli prima, non finita, di cui in questo capitolo non si è saputo nulla. */
  _silenzio(contese, S) {
    if (S.cap.tipo === 'quiete' || this._h(`${S.cap.n}|sil`) > 0.6) return '';
    const viste = new Set([...contese.keys()]);
    for (let k = S.cap.n - 1; k >= Math.max(0, S.cap.n - 8); k--) {
      for (const x of this.capitoli[k]?.note ?? []) {
        if (x.t !== 'guerra.dichiarata') continue;
        const key = [x.a, x.b].sort().join('|');
        if (viste.has(key) || !this._dichiarata(x.a, x.b, S)) continue;
        return this._scegliVar(S, 'silenzio', this.dati.silenzio, { A: x.a, B: x.b, Q: this._quando(this.capitoli[k], S) });
      }
    }
    return '';
  },
  /** Com'era la situazione alla fine del capitolo: le guerre ancora aperte (dalla memoria del libro), le rocche prese. */
  _situazione(S, mondo) {
    if (S.cap.tipo === 'quiete' || this._h(`${S.cap.n}|sit`) > 0.75) return '';
    const D = this.dati.situazione, T = this._nomeTempo(S.cap.ti);
    const aperte = new Map();
    const note = [];
    for (let k = Math.max(0, S.cap.n - 16); k < S.cap.n; k++) note.push(...(this.capitoli[k]?.note ?? []));
    note.push(...(S.cap.note ?? []));
    for (const x of note) {
      const key = [x.a, x.b].sort().join('|');
      if (x.t === 'guerra.dichiarata') aperte.set(key, [x.a, x.b]);
      if (x.t === 'guerra.finita') aperte.delete(key);
    }
    const frasi = [];
    const el = [...aperte.values()].slice(-3);
    if (el.length > 1) frasi.push(this._scegliVar(S, 'sit.guerre', D.guerre, { T, N: aperte.size,
      ELENCO: this._elenco(el.map(([a, b]) => this._riempi('{A} contro {B}', { A: a, B: b }, S))) }));
    else if (el.length === 1) frasi.push(this._scegliVar(S, 'sit.guerra', D.guerra, { T, A: el[0][0], B: el[0][1] }));
    else if (note.some((x) => x.t === 'guerra.finita' && S.cap.note.includes(x))) frasi.push(this._scegliVar(S, 'sit.pace', D.pace, { T }));
    // Le rocche passate di mano in questo capitolo.
    const prese = {};
    for (const x of mondo.filter((q) => q.t === 'borgo.preso' || q.t === 'ribellione')) prese[x.a] = (prese[x.a] ?? 0) + 1;
    const top = Object.entries(prese).sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const perde = mondo.find((q) => (q.t === 'borgo.preso' || q.t === 'ribellione') && q.a === top[0])?.b;
      frasi.push(top[1] > 1 ? this._scegliVar(S, 'sit.prese', D.prese, { A: top[0], N: top[1] }) : this._scegliVar(S, 'sit.presa', D.presa, { A: top[0], B: perde }));
    }
    return frasi.join(' ');
  },
  _centro(note) {
    const xs = note.filter((n) => n.x != null);
    if (!xs.length) return null;
    return { x: xs.reduce((s, n) => s + n.x, 0) / xs.length, z: xs.reduce((s, n) => s + n.z, 0) / xs.length };
  },
  /** Un connettivo fra due frasi della stessa contesa o dello stesso paragrafo. */
  _lega(f, n, prima, S) {
    const D = this.dati;
    const r = this._h(`${S.cap.n}|lega|${n.id ?? n.g}|${S.slot}`);
    if (r > 0.6) return f;
    if (/^(Fu allora|Già|Le scaramucce|Finì|Dopo|Il vecchio|La guerra che|L'assedio|Non durò)/.test(f)) return f;
    const stessa = prima && (prima.a === n.a || prima.a === n.b || prima.b === n.a);
    const dg = n.g - (prima?.g ?? n.g);
    let con;
    if (stessa && dg >= 3 && r < 0.25) con = this._scegliVar(S, 'giorni', D.connettivi.giorni, { GG: dg });
    else if (stessa) con = this._scegliVar(S, 'stesso', D.connettivi.stesso, {});
    else {
      const dir = prima?.x != null && n.x != null && Math.hypot(n.x - prima.x, n.z - prima.z) > 15 ? this._dir(n.x - prima.x, n.z - prima.z) : null;
      con = this._scegliVar(S, 'altrove', D.connettivi.altrove.filter((x) => dir || !x.includes('{DIR}')), { DIR: dir, L: n.l });
    }
    if (!con) return f;
    // «Passarono dieci giorni, e …» vuole la frase intera dopo; «Fu allora che …» anche.
    return con + this._minuscola(f);
  },
  _rubrica(n, S) {
    const D = this.dati;
    let chiave = n.t;
    if (n.t === 'guerra.finita') chiave = n.e === 'resa' && n.v ? 'guerra.finita.resa' : 'guerra.finita.pace';
    if (n.t === 'assedio.finito') chiave = n.e === 'respinto' ? 'assedio.finito.respinto' : null;
    if (n.t === 'scontro') chiave = null;
    if (n.t === 'incarico') chiave = n.a ? 'impresa' : 'impresa.popolo';
    if (n.t === 'campo') chiave = 'campo';
    if (n.t === 'svolta') chiave = n.e === 'mitico' ? 'vittoria.mitico' : `svolta.${n.e}`;
    if (n.t === 'compagno') chiave = n.e === 'entra' ? 'entra' : n.e === 'muore' ? 'muore' : null;
    if (n.t === 'arco') chiave = n.e === 'riuscito' ? 'arco' : null;
    const lista = chiave && D.rubriche[chiave];
    if (!lista) return null;
    // Nella rubrica i nomi non contano come menzioni del capitolo (né presentazioni).
    const S2 = { ...S, menz: {}, presentate: new Set([...S.presentate, ...Object.keys(this.casate)]), k: 1, usate: new Set(), recenti: new Set() };
    const nb = n.k && D.nemici[n.k] ? (n.cnt > 1 ? `${this._numero(n.cnt)} ${D.nemici[n.k][1]}` : D.nemici[n.k][0]) : 'un nemico';
    const v = { A: n.a, B: n.b, L: n.l, S: n.s, S2: n.s2, TIT: n.tit ?? (n.f ? 'signora' : 'signore'), U: n.u, T: n.n, C: n.n, NB: nb };
    if (n.t === 'battaglia') { v.V = n.v ?? n.a; v.P = v.V === n.a ? n.b : n.a; }
    if (chiave === 'guerra.finita.resa') { v.P = n.v; v.V = n.v === n.a ? n.b : n.a; }
    const t = lista[Math.floor(this._h(`${S.cap.n}|rub|${chiave}`) * lista.length)];
    S2.k = 0;
    return this._riempi(t, v, S2).replace(/Ser (\S+)/, `Ser $1`);
  },

  /** La guerra in corso di una casata (dai capitoli recenti e da questo): → l'altra casata, o null. */
  _guerraDi(a, S, g) {
    if (!a) return null;
    const note = [];
    for (let k = Math.max(0, S.cap.n - 12); k < S.cap.n; k++) note.push(...(this.capitoli[k]?.note ?? []));
    note.push(...(S.cap.note ?? []).filter((x) => x.g <= g));
    let nemico = null;
    for (const x of note) {
      if (x.t === 'guerra.dichiarata' && (x.a === a || x.b === a || x.al?.includes(a))) nemico = x.a === a || x.al?.includes(a) ? x.b : x.a;
      if (x.t === 'guerra.finita' && nemico && ((x.a === a && x.b === nemico) || (x.b === a && x.a === nemico))) nemico = null;
    }
    return nemico;
  },
  /** Un'impresa (incarico importante) in 2–3 frasi: contesto (la casata, la guerra), riassunto, conseguenza. */
  _impresa(n, cav, S, usati) {
    const D = this.dati.impresa, v = { A: n.a, L: n.l ?? 'un borgo' };
    const frasi = [];
    const esito = n.e === 'riuscito' ? 'riuscito' : 'fallito';
    const r = n.i ? this.riassunto(n.i, esito) : null;
    // Il luogo una volta sola: se il riassunto lo nomina, contesto e conseguenza senza {L}.
    const senzaL = (se, t) => !(r && r.includes('{L}')) || !t.includes('{L}');
    const nemico = this._guerraDi(n.a, S, n.g);
    if (n.a && nemico) frasi.push(this._scegliVar(S, 'impresa.contesto.guerra', D['contesto.guerra'], { ...v, B: nemico }, senzaL));
    else if (this._h(`${S.cap.n}|ctx|${n.g}`) < 0.6) frasi.push(this._scegliVar(S, n.a ? 'impresa.contesto.casata' : 'impresa.contesto.popolo', D[n.a ? 'contesto.casata' : 'contesto.popolo'], v, senzaL));
    if (r) frasi.push(this._riempi(r, v, S));
    else frasi.push(this._scegliVar(S, `impresa.${n.a ? 'casata' : 'popolo'}.${esito}`, D[`${n.a ? 'casata' : 'popolo'}.${esito}`], v));
    // Conseguenza: un cambio di stima della stessa casata a pochi giorni, o una riga.
    const st = cav.find((x) => x.t === 'stima' && x.a && x.a === n.a && Math.abs(x.g - n.g) <= 3 && !usati.has(x));
    if (st) {
      usati.add(st);
      frasi.push(this._scegliVar(S, st.v > 0 ? 'stima.su' : 'stima.giu', this.dati.cavaliere[st.v > 0 ? 'stima.su' : 'stima.giu'], { A: st.a, LIV: st.n }));
    } else if (this._h(`${S.cap.n}|dopo|${n.g}`) < 0.5) {
      const k = !n.a ? 'dopo.popolo' : esito === 'riuscito' ? 'dopo.su' : 'dopo.giu';
      frasi.push(this._scegliVar(S, `impresa.${k}`, D[k], v, senzaL));
    }
    return frasi.filter(Boolean).join(' ');
  },

  /** Le frasi sulla vita del cavaliere → { frasi, rub } (l'appunto per la rubrica). Solo ciò che conta: imprese
   *  importanti, battaglie e assedi, svolte, giuramenti, titoli, trame, stima forte, fama. */
  _fraseCavaliere(cav, S, dopoMondo, dopoGuerra) {
    const D = this.dati, C = D.cavaliere, R = D.regole;
    const cand = [];   // { n, w, f: () => testo }
    const usati = new Set();
    const nemici = (k) => (D.nemici[k] ?? ['un nemico'])[0];
    const imprese = cav.filter((x) => x.t === 'incarico' && this._contaIncarico(x))
      .sort((x, y) => (y.w ?? 0) - (x.w ?? 0)).slice(0, R.impreseMassime ?? 3);
    // Chi ha servito il cavaliere in questo capitolo e nei precedenti (per notare chi serve due casate in guerra).
    const serviti = [];
    for (let k = Math.max(0, S.cap.n - 8); k < S.cap.n; k++) serviti.push(...(this.capitoli[k]?.note ?? []).filter((x) => x.t === 'incarico' && x.a && this._contaIncarico(x)));
    let doppio = false;
    for (const n of imprese) cand.push({ n, w: 3 + (n.w ?? 4) / 4, f: () => {
      let t = this._impresa(n, cav, S, usati);
      const nemico = !doppio && n.a ? this._guerraDi(n.a, S, n.g) : null;
      if (nemico && [...serviti, ...imprese.filter((x) => x !== n && x.g <= n.g)].some((x) => x.a === nemico)) {
        doppio = true;
        t += ' ' + this._scegliVar(S, 'doppio', D.doppio, { A: n.a, B: nemico, L: n.l ?? 'un borgo' });
      }
      return t;
    } });
    for (const n of cav.filter((x) => x.t === 'campo')) {
      const k = `${n.e === 'assedio' ? 'assedio' : 'battaglia'}.${n.v ? 'vinta' : 'persa'}`;
      cand.push({ n, w: 3.5, f: () => this._scegliVar(S, `campo.${k}`, D.campo[k], { A: n.a, B: n.b, L: n.l }) });
    }
    for (const n of cav.filter((x) => x.t === 'svolta')) {
      if (n.e === 'mitico') cand.push({ n, w: 3.5, f: () => this._scegliVar(S, 'vittoria.mitico', C['vittoria.mitico'], { L: n.l, NB: nemici(n.k) }) });
      else if (D.svolta[n.e]) cand.push({ n, w: n.e === 'prima' ? 2.6 : 2.8, f: () => this._scegliVar(S, `svolta.${n.e}`, D.svolta[n.e], { L: n.l, NB: nemici(n.k) }) });
    }
    for (const n of cav.filter((x) => x.t === 'giura')) cand.push({ n, w: 3, f: () => this._scegliVar(S, 'giura', C.giura, { A: n.a, L: n.l }) });
    for (const n of cav.filter((x) => x.t === 'scioglie')) {
      const R0 = this._rimando(n, S);
      cand.push({ n, w: 3, f: () => this._scegliVar(S, 'scioglie', C.scioglie, { A: n.a, Q: R0 ? this._quando(R0.cap, S) : null }, (se) => se !== 'R' || !!R0) });
    }
    for (const n of cav.filter((x) => x.t === 'titolo')) cand.push({ n, w: 3.2, f: () => this._scegliVar(S, 'titolo', C.titolo, { T: n.n, L: n.l ?? 'una locanda' }) });
    for (const n of cav.filter((x) => x.t === 'arco')) cand.push({ n, w: 3.4, f: () => this._scegliVar(S, n.e === 'riuscito' ? 'arco' : 'arco.fallito', C[n.e === 'riuscito' ? 'arco' : 'arco.fallito'], { T: n.n }) });
    for (const n of cav.filter((x) => x.t === 'stima').slice(-2))
      cand.push({ n, w: 1.5, f: () => (usati.has(n) ? '' : this._scegliVar(S, n.v > 0 ? 'stima.su' : 'stima.giu', C[n.v > 0 ? 'stima.su' : 'stima.giu'], { A: n.a, LIV: n.n })) });
    for (const n of cav.filter((x) => x.t === 'fama').slice(-1)) cand.push({ n, w: 2, f: () => this._scegliVar(S, 'fama', C.fama, { LIV: n.n }) });

    const scelte = cand.sort((x, y) => y.w - x.w).slice(0, R.frasiCavaliere)
      .sort((x, y) => (x.n.t === 'quiete' ? -1 : y.n.t === 'quiete' ? 1 : (x.n.g ?? 0) - (y.n.g ?? 0)));
    const frasi = [];
    for (const c of scelte) {
      let f = c.f();
      if (!f) continue;
      if (frasi.length && /^(incarico|campo)$/.test(c.n.t)) { frasi.push('¶'); frasi.push(f); continue; }
      if (frasi.length && frasi[frasi.length - 1] !== '¶' && c.n.t !== 'quiete' && this._h(`${S.cap.n}|cc|${S.slot}`) < 0.4 && !/^(Fu |Poi |Più d'una|Non tutt|Fra un viaggio|In tutto|Erano|Con la|Mentre)/.test(f))
        f = this._scegliVar(S, 'cavaliere', D.connettivi.cavaliere, {}) + this._minuscola(f);
      frasi.push(f);
    }
    if (frasi.length && dopoMondo && this._h(`${S.cap.n}|cavlead`) < 0.5 && !/^(Poi|Fu |Erano|Con la|Mentre)/.test(frasi[0]))
      frasi[0] = this._scegliVar(S, 'leadCavaliere', D.connettivi.leadCavaliere, {}, (se) => se !== 'guerra' || dopoGuerra) + this._minuscola(frasi[0]);
    const top = scelte.slice().sort((x, y) => y.w - x.w)[0]?.n;
    return { frasi, rub: top && top.t !== 'stima' && top.t !== 'fama' ? top : null };
  },
  _fraseSeguito(cav, S) {
    const D = this.dati, F = D.seguito, R = D.regole;
    const frasi = [];
    for (const n of cav.filter((x) => x.t === 'compagno' || x.t === 'covo').slice(0, R.frasiSeguito)) {
      const ch = n.t === 'covo' ? (n.e === 'perso' ? 'covo.perso' : 'covo') : n.e;
      const f = this._scegliVar(S, `seguito.${ch}`, F[ch], { C: n.n, M: n.m ? (D.mestieri[n.m] ?? n.m) : 'compagno di strada', L: n.l ?? 'una locanda' });
      if (f) frasi.push(f);
    }
    return frasi;
  },

  /** Il proemio: sei paragrafi, ciascuno in una delle sue varianti (col seme), più la chiusa. → paragrafi */
  _proemio(cap, S) {
    const D = this.dati.proemio, sn = cap.snap ?? {};
    const quando = sn.giorno > 1
      ? `al giorno ${this._numero(sn.giorno)} del ${sn.tempo ?? 'Tempo del Ghiaccio'}, ${sn.luce ?? 'Prima Luce'} dell'Era ${sn.era ?? 'Prima'}`
      : `al primo giorno del ${sn.tempo ?? 'Tempo del Ghiaccio'}, ${sn.luce ?? 'Prima Luce'} dell'Era ${sn.era ?? 'Prima'}`;
    const v = { NOME: sn.nome || 'un ragazzo senza nome', ETA: this._numero(sn.eta ?? 14), BORGO: sn.borgo ?? 'un borgo', A: sn.a, QUANDO: quando };
    const P = D.paragrafi.map((varianti, i) => this._scegliVar(S, `proemio.${i}`, varianti, v));
    P[P.length - 1] += ' ' + this._scegliVar(S, 'proemio.chiusa', D.chiusa, v);
    return P;
  },
  /** Il capitolo d'apertura: il regno, le contese, il cavaliere. → paragrafi */
  _apertura(cap, S) {
    const D = this.dati.apertura, sn = cap.snap ?? {};
    const P = [];
    const cs = (sn.casate ?? []).slice().sort((a, b) => (b.r ?? 0) - (a.r ?? 0));
    if (cs.length) {
      const f = [cap.tipo === 'prima' ? this._scegliVar(S, 'prima.regno', this.dati.prima.regno, { N: cs.length }) : this._scegliVar(S, 'ap.regno', D.regno, { N: cs.length })];
      const [top, ...resto] = cs;
      f.push(this._scegliVar(S, 'ap.potente', D.potente, { A: top.id, L: top.l, N: top.r, S: top.s, TIT: top.tit ?? 'signore' }));
      for (const c of resto.slice(0, 3)) f.push(this._scegliVar(S, 'ap.altra', D.altra, { A: c.id, L: c.l, S: c.s, TIT: c.tit ?? 'signore' }));
      const piccole = resto.slice(3, 8);
      if (piccole.length) f.push(this._scegliVar(S, 'ap.piccole', D.piccole, { ELENCO: this._elencoCasate(piccole.map((c) => c.id), S) }));
      P.push(f.join(' '));
    }
    const f2 = [];
    if (sn.guerre?.length) {
      const el = sn.guerre.slice(0, 3).map(([a, b]) => this._scegliVar(S, 'guerraCorta', this.dati.guerraCorta, { A: a, B: b }));
      f2.push(this._scegliVar(S, 'ap.guerre', D.guerre, { ELENCO: this._elenco(el) }));
    } else f2.push(this._scegliVar(S, 'ap.pace', D.pace, {}));
    if (sn.alleanze?.length) {
      const el = sn.alleanze.slice(0, 3).map(([a, b]) => `${this._casata(a, null, S)} con ${this._casata(b, null, S)}`);
      f2.push(this._scegliVar(S, 'ap.alleanze', D.alleanze, { ELENCO: this._elenco(el) }));
    }
    for (const [a, b] of (sn.nemici ?? []).slice(0, 1)) f2.push(this._scegliVar(S, 'ap.nemici', D.nemici, { A: a, B: b }));
    for (const u of (sn.unioni ?? []).slice(0, 1)) f2.push(this._scegliVar(S, 'ap.unione', D.unione, { U: u }));
    P.push(f2.join(' '));
    const cv = sn.cav;
    if (cv) {
      const f3 = [this._scegliVar(S, 'ap.cavaliere', D.cavaliere, { ETA: cv.eta ?? 14, L: cv.l ?? 'un borgo', A: cv.a }, (se) => se !== 'A' || !!cv.a)];
      if (cv.via === 'giurata' && cv.sig) f3.push(this._scegliVar(S, 'ap.signore', D.signore, { A: cv.sig }));
      else f3.push(this._scegliVar(S, 'ap.ventura', D.ventura, {}));
      P.push(f3.join(' '));
    }
    return P;
  },

  // ─── Salvataggio ───────────────────────────────────────────────────────────────────────────────────────────────
  toJSON() {
    return { v: this.VERSIONE, seme: this.seme, nome: this.nome, casate: this.casate, appunti: this.appunti, capitoli: this.capitoli,
      aperto: this.aperto, oss: this.oss, ti: this.ti };
  },
  /** Da un salvataggio. Senza libro (salvataggio di prima): vuoto, e da convertire quando il mondo è pronto. */
  fromJSON(o) {
    this.reset(o?.seme ?? 0, o?.nome ?? '');
    if (!o || o.v !== this.VERSIONE) { this.daConvertire = true; return false; }
    this.casate = o.casate ?? {}; this.appunti = o.appunti ?? []; this.capitoli = o.capitoli ?? []; this.aperto = o.aperto ?? null;
    this.oss = o.oss ?? null; this.ti = o.ti | 0;
    return true;
  },
};
