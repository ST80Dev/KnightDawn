// Knight Dawn — seguito e covi (G5, docs/COMPANIONS.md). Logica pura, script classico come knight.js: niente grafica né
// DOM, nessuna dipendenza da Three.js. Legge Knight e Items come globali al momento della chiamata.
//
// Stato (tutto JSON, salvato in save.js come `knight.seguito`):
//   apprendista: null | { id, nome, origine, dal, crescita, stadio, lealta, ambizione, salute, dove, inCovoDal }
//   compagni: [{ id, nome, tipo, grado, vittorie, vittorieDiario, indole, indoleNota, fedelta, salute, paga, extra,
//                arretrati, debito, coperto, promessa, dal, dove, inCovoDal, luogo }]
//   ex: [{ id, nome, tipo, grado, indole, paga, extra, come, giorno, diario, debito, luogo, nemico, saldato, onoreTolto }]
//   covi: [{ id, sito: { id, tipo, variante, nome, x, z }, nome, dal, strutture, cassa, nonPagati, custode, ostile,
//            cavalli: [cavallo], deposito: [oggetto] }]
//   persi: [{ id, nome, deposito, giorno }]           covi rioccupati (ciò che restava nel deposito: solo per evento)
//   locande: [{ borgo, nome, x, z, cavallo, pagatoFino, gratis }]
//   presi: [id dei candidati già assoldati o scartati]   ultimoDiario, onoreVisto
//
// Regole a ogni cambio di Diario (25 giorni): `Seguito.regola(oggi, ctx)`, deterministica dal seme, dal Diario e dagli id
// (stessa idea di js/mondo/cronaca.js): ripreso a metà da JSON, lo stesso Diario dà lo stesso esito. Il combattimento
// (js/combat.js) chiama inizioScontro, vigore, ferita, fuga, parlamento, fineScontro. Tutti i numeri in SEGUITO, [DA
// BILANCIARE]. Economia povera di proposito (docs/COMPANIONS.md §8): si ribilancia con G4.

const SEGUITO = {
  giorniDiario: 25,
  // Per livello (Knight.rango): quanti compagni e covi (docs/COMPANIONS.md §1).
  limiti: {
    garzone: { apprendista: 0, compagni: 0, covi: 0 }, scudiero: { apprendista: 0, compagni: 0, covi: 0 },
    errante: { apprendista: 1, compagni: 1, covi: 0 }, esperto: { apprendista: 1, compagni: 2, covi: 1 },
    maestro: { apprendista: 1, compagni: 3, covi: 2 }, veterano: { apprendista: 1, compagni: 3, covi: 3 },
    leggenda: { apprendista: 1, compagni: 3, covi: 3 },
  },
  // Paga a Diario per grado (novizio, provato, veterano) e luoghi dove si trovano.
  paga: { lama: [6, 9, 12], ombra: [5, 8, 11], conoscitore: [7, 10, 13] },
  luoghi: { borgo: ['lama'], soldati: ['lama'], citta: ['ombra', 'conoscitore'], mercanti: ['ombra'],
    monastero: ['conoscitore'], eremo: ['conoscitore'] },
  candidato: { probabilita: 0.6, gradi: [0.6, 0.9], leale: 0.6 },
  gradoVittorie: [5, 15],
  fedelta: { inizio: 60, pagato: 5, tetto: 90, vittoria: 2, vittorieMax: 6, onoreAlto: 2, perOnore: 5,
    breve: 10, lungo: 20, morteAltro: 10, morteApprendista: 5, ripresa: 40 },
  uscita: { arretrati: 3, recuperoDiari: 6, debitoOnoreDiari: 4, nemico: 0.1 },
  // Combattimento (docs/COMPANIONS.md §4): per grado o stadio.
  combattimento: {
    // Vigore piccolo di proposito: +0,25 di vigore vale ~+11 punti di vittorie alla pari (misura del 4/12/2026).
    lama: { vigore: [0.1, 0.125, 0.15], aperto: 0.05, assorbe: 0.1 },
    ombra: { vigore: [0.05, 0.1, 0.1], fuga: [0.15, 0.2, 0.25] },
    conoscitore: { riduci: [0.05, 0.075, 0.1], cura: [2, 3, 4] },
    apprendista: { vigore: [0.05, 0.1, 0.1] },
    colpoAltrui: 0.35,   // probabilità che un membro prenda un colpo pieno quando il cavaliere è ferito
    ferito: 30,          // Salute sotto la quale gli effetti si dimezzano
  },
  terreniAperti: [1, 3, 11, 12],          // pianura, collina, pianure del nord e del sud (World.BIOME)
  apprendista: {
    stadi: [35, 70], posti: [1, 2, 2], crescitaDiario: 4, crescitaVittoria: 2, crescitaIncarico: 1,
    lealtaDiario: 3, lealtaVittoria: 2, lealtaSconfitta: 3, lealtaOnoreAlto: 2, lealtaPerOnore: 5, lealtaCovo: 2,
    minDiari: 4, p: { base: 0.02, perDiario: 0.01, perStadio: 0.04, max: 0.2 }, notte: 15,
  },
  // Covi: luoghi del mondo generato (js/mondo/siti.js) che si possono riprendere. stalla: posti per cavalli; deposito:
  // posti; alloggio: oro per sistemarlo (null: non si può); volieria: rinviata a G4.
  covi: {
    'abbandonato.torre':   { stalla: 1, deposito: 12, alloggio: 20, volieria: true, ripresa: 40 },
    'abbandonato.maniero': { stalla: 3, deposito: 12, alloggio: 20, volieria: true, ripresa: 70 },
    'abbandonato.casale':  { stalla: 2, deposito: 12, alloggio: 20, volieria: false, ripresa: 30 },
    'rovina.torre':        { stalla: 1, deposito: 12, alloggio: 20, volieria: true, ripresa: 50 },
    'rovina.castello':     { stalla: 3, deposito: 12, alloggio: 40, volieria: true, ripresa: 90 },
    'rovina.chiesa':       { stalla: 0, deposito: 12, alloggio: 20, volieria: false, ripresa: 40 },
    'rovina.villaggio':    { stalla: 2, deposito: 12, alloggio: 20, volieria: false, ripresa: 35 },
    'grotta':              { stalla: 0, deposito: 18, alloggio: 20, volieria: false, ripresa: 25 },
  },
  strutture: { stalla: 15, deposito: 10, volieria: 25 },   // l'alloggio costa quanto dice il luogo
  volieriaAttiva: false,                                    // arriva con G4 (notizie che si propagano)
  custode: { base: 3, perCavallo: 1, ostile: 2, anticipoMax: 6, arretratiMax: 3 },
  degrado: { deperisce: 0.15, deperitoMax: 0.45, recupera: 0.225, custodeVia: 4, lasciatiVia: 5, oggetti: 7,
    cavalli: 9, perso: 12 },
  locanda: { giorniPerOro: 3, anticipoMax: 50, vendeDopo: 50 },
  sonnoConoscitore: 1.5, alloggioGuarigione: 50,
  ombra: { forza: 0.9, biomi: [2, 4, 5], sonno: 0.75 }, lamaDeterrenza: 0.3,
};

const Seguito = {
  apprendista: null, compagni: [], ex: [], covi: [], persi: [], locande: [], presi: [],
  ultimoDiario: null, onoreVisto: null,

  reset() {
    this.apprendista = null; this.compagni = []; this.ex = []; this.covi = []; this.persi = []; this.locande = [];
    this.presi = []; this.ultimoDiario = null; this.onoreVisto = null;
  },

  // ─── Utilità ─────────────────────────────────────────────────────────────
  /** Numero 0–1 deterministico dalle parti (FNV-1a + rimescolamento). */
  _caso(...parti) {
    let h = 2166136261;
    for (const p of parti) {
      const s = String(p);
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      h ^= 124; h = Math.imul(h, 16777619);
    }
    h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  },
  diarioDi(oggi) { return Math.floor(oggi / SEGUITO.giorniDiario); },
  limiti(rango) { return SEGUITO.limiti[rango || (typeof Knight !== 'undefined' ? Knight.rango : 'garzone')] || SEGUITO.limiti.garzone; },
  _dati() { return typeof COMPAGNI_DATI !== 'undefined' ? COMPAGNI_DATI : null; },
  _testo(k, ...a) { const d = this._dati(); const t = d && d.testi[k]; return typeof t === 'function' ? t(...a) : ''; },
  compagno(id) { return this.compagni.find(c => c.id === id) || null; },
  covo(id) { return this.covi.find(c => c.id === id) || null; },
  /** Membri che viaggiano col cavaliere, vivi: [{ chi: 'lama'|'ombra'|'conoscitore'|'apprendista', ref }]. */
  conTe() {
    const out = this.compagni.filter(c => c.dove === 'con' && c.salute > 0).map(c => ({ chi: c.tipo, ref: c }));
    const a = this.apprendista;
    if (a && a.dove === 'con' && a.salute > 0) out.push({ chi: 'apprendista', ref: a });
    return out;
  },
  /** Quanto rende un membro: 1 pieno, 0,5 in ritardo breve o ferito, 0 in ritardo lungo o lontano. */
  fattore(m) {
    if (!m || m.dove !== 'con' || m.salute <= 0) return 0;
    const paga = m.arretrati == null || m.arretrati === 0 ? 1 : m.arretrati === 1 ? 0.5 : 0;
    return paga * (m.salute < SEGUITO.combattimento.ferito ? 0.5 : 1);
  },
  stadioApprendista(crescita) { const s = SEGUITO.apprendista.stadi; return crescita >= s[1] ? 2 : crescita >= s[0] ? 1 : 0; },
  _tipoDi(chi) { return this.compagni.find(c => c.dove === 'con' && c.salute > 0 && c.tipo === chi) || null; },

  // ─── Effetti fuori dal combattimento (agganci per l'interfaccia, G5 passo 3) ─────────────────────────────────────
  /** Posti in più nello zaino: l'apprendista porta qualcosa. */
  postiExtra() {
    const a = this.apprendista;
    return a && a.dove === 'con' && a.salute > 0 ? SEGUITO.apprendista.posti[a.stadio] : 0;
  },
  /** Moltiplicatore della Forza spesa in viaggio sul bioma (Ombra: −10 % in bosco, montagna, palude). */
  fattoreForza(bioma) {
    const o = this._tipoDi('ombra');
    return o && this.fattore(o) > 0 && SEGUITO.ombra.biomi.includes(bioma) ? SEGUITO.ombra.forza : 1;
  },
  /** Moltiplicatore degli incontri nel sonno all'aperto (Ombra di guardia). */
  fattoreIncontriSonno() { const o = this._tipoDi('ombra'); return o && this.fattore(o) > 0 ? SEGUITO.ombra.sonno : 1; },
  /** Moltiplicatore della Salute recuperata dormendo (Conoscitore). */
  fattoreSonno() { const c = this._tipoDi('conoscitore'); return c && this.fattore(c) > 0 ? SEGUITO.sonnoConoscitore : 1; },
  /** Probabilità che un nemico debole eviti lo scontro (Lama). */
  deterrenza() { const l = this._tipoDi('lama'); return l && this.fattore(l) > 0 ? SEGUITO.lamaDeterrenza : 0; },
  /** Il seguito dorme col cavaliere: `salute` = quanta ne recupera lui; doppio con un Conoscitore o in un alloggio. */
  dormi(salute, { alloggio = false } = {}) {
    const k = (this._tipoDi('conoscitore') ? 2 : 1) * (alloggio ? 2 : 1);
    for (const { ref } of this.conTe()) ref.salute = Math.min(100, ref.salute + salute * k);
  },

  /** Chi viaggia col cavaliere, per il riquadro di combattimento: [{ nome, ruolo, salute }]. */
  vista() {
    const d = this._dati();
    return this.conTe().map(({ chi, ref }) => ({ nome: ref.nome, salute: ref.salute,
      ruolo: chi === 'apprendista' ? 'apprendista' : (d ? d.archetipi[chi].nome : chi) }));
  },

  // ─── Combattimento (docs/COMPANIONS.md §4) ───────────────────────────────────────────────────────────────────────
  /** Da Combat.start: chi è presente. Senza nessuno, state.seguito resta null e il combattimento è quello di prima. */
  inizioScontro(state) {
    const presenti = this.conTe();
    state.seguito = presenti.length ? { intercettato: false, cadutiPrima: [] } : null;
  },
  /** Somma al vigore dell'unità (si rilegge a ogni Round: chi cade smette di contare). */
  vigore(state) {
    if (!state.seguito) return 0;
    const C = SEGUITO.combattimento;
    let v = 0;
    for (const { chi, ref } of this.conTe()) {
      const f = this.fattore(ref);
      if (chi === 'lama') v += f * (C.lama.vigore[ref.grado] + (SEGUITO.terreniAperti.includes(state.terrain) ? C.lama.aperto : 0));
      else if (chi === 'ombra') v += f * C.ombra.vigore[ref.grado];
      else if (chi === 'apprendista') v += f * C.apprendista.vigore[ref.stadio];
    }
    return v;
  },
  /** L'Ombra regge l'imboscata: nel primo Round non si perde Slancio. */
  reggeImboscata(state) { const o = state.seguito && this._tipoDi('ombra'); return !!(o && this.fattore(o) > 0); },
  /** Bonus alla riuscita della fuga (Ombra). */
  fuga(state) {
    const o = state.seguito && this._tipoDi('ombra');
    return o ? this.fattore(o) * SEGUITO.combattimento.ombra.fuga[o.grado] : 0;
  },
  /** Onore minimo per chiedere parlamento: 1 col Conoscitore, altrimenti 2. */
  onoreParlamento(state) {
    const c = state && state.seguito && this._tipoDi('conoscitore');
    return c && this.fattore(c) > 0 ? 1 : 2;
  },
  /**
   * Un colpo di `danno` diretto al cavaliere: il Conoscitore lo riduce, la Lama ne prende un quarto, gli altri possono
   * prenderne metà; se ucciderebbe il cavaliere, il primo in piedi (Lama, poi gli altri, poi l'apprendista) si getta
   * davanti, una sola volta per scontro. Ritorna il danno che resta al cavaliere.
   */
  ferita(state, danno) {
    if (!state.seguito || danno <= 0) return danno;
    const C = SEGUITO.combattimento, k = state.knight;
    const presenti = this.conTe();
    if (!presenti.length) return danno;
    const con = this._tipoDi('conoscitore');
    if (con) danno *= 1 - this.fattore(con) * C.conoscitore.riduci[con.grado];
    const lama = this._tipoDi('lama');
    if (lama) { const parte = danno * C.lama.assorbe * this.fattore(lama); lama.salute = Math.max(0, lama.salute - parte); danno -= parte; }
    danno = Math.max(1, Math.round(danno));
    // Colpi che arrivano anche al seguito (non tolgono nulla al cavaliere).
    for (const { ref } of presenti) if (ref.salute > 0 && Math.random() < C.colpoAltrui) ref.salute = Math.max(0, ref.salute - danno);
    // Intercettazione del colpo mortale.
    if (k.salute.cur - danno <= 0 && !state.seguito.intercettato) {
      const ordine = ['lama', 'ombra', 'conoscitore', 'apprendista'];
      const chi = this.conTe().sort((a, b) => ordine.indexOf(a.chi) - ordine.indexOf(b.chi))[0];
      if (chi) {
        state.seguito.intercettato = chi.ref.id;
        chi.ref.salute = Math.max(0, chi.ref.salute - danno);
        state.cronaca.push(this._testo('intercetta', chi.ref.nome));
        const resta = Math.max(0, k.salute.cur - 1);   // il cavaliere resta a 1
        return resta;
      }
    }
    return danno;
  },
  /** Da Combat._chiudi. Cure del Conoscitore, vittorie, crescita, morti. Ritorna { righe: [testo] } per la cronaca. */
  fineScontro(state, esito, oggi = 0) {
    const righe = [];
    if (!state.seguito) return { righe };
    const C = SEGUITO.combattimento, k = state.knight;
    if (esito !== 'morte' && k.salute.cur > 0) {
      const con = this._tipoDi('conoscitore');
      if (con && this.fattore(con) > 0) {
        const cura = Math.round(this.fattore(con) * C.conoscitore.cura[con.grado]);
        k.salute.cur = Math.min(k.salute.max, k.salute.cur + cura);
        righe.push(`${con.nome} ti medica: Salute +${cura}.`);
      }
    }
    for (const c of this.compagni) {
      if (c.dove !== 'con' || c.salute <= 0) continue;
      if (esito === 'vittoria') {
        c.vittorie++; c.vittorieDiario = (c.vittorieDiario || 0) + 1;
        const g = c.vittorie >= SEGUITO.gradoVittorie[1] ? 2 : c.vittorie >= SEGUITO.gradoVittorie[0] ? 1 : 0;
        if (g > c.grado) {
          c.grado = g; c.paga = SEGUITO.paga[c.tipo][g] + (c.extra || 0);
          righe.push(this._testo('grado', c.nome, this._dati()?.gradi[g] || '', c.paga));
        }
      }
    }
    const a = this.apprendista;
    if (a && a.dove === 'con' && a.salute > 0) {
      const A = SEGUITO.apprendista;
      if (esito === 'vittoria') { a.crescita = Math.min(100, a.crescita + A.crescitaVittoria); a.lealta = Math.min(100, a.lealta + A.lealtaVittoria); }
      if (esito === 'sconfitta') a.lealta = Math.max(0, a.lealta - A.lealtaSconfitta);
      this._stadio(a, righe);
    }
    righe.push(...this._morti(oggi));
    return { righe };
  },
  /** Chi è a Salute 0 muore: esce dal seguito, gli altri ne risentono. */
  _morti(oggi) {
    const righe = [], F = SEGUITO.fedelta;
    for (const c of this.compagni.filter(x => x.salute <= 0)) {
      this.compagni = this.compagni.filter(x => x !== c);
      this._exDa(c, 'morte', oggi);
      for (const o of this.compagni) o.fedelta = Math.max(0, o.fedelta - F.morteAltro);
      righe.push(this._testo('morte', c.nome));
    }
    if (this.apprendista && this.apprendista.salute <= 0) {
      righe.push(this._testo('morte', this.apprendista.nome));
      this.apprendista = null;
      for (const o of this.compagni) o.fedelta = Math.max(0, o.fedelta - F.morteApprendista);
    }
    return righe;
  },

  // ─── Apprendista ─────────────────────────────────────────────────────────────────────────────────────────────────
  /** Arriva per evento (docs/MISSIONI.md). `dati`: { nome?, origine, lealta?, ambizione? }. */
  accogliApprendista(dati, oggi, seme = 0) {
    if (this.apprendista) return { ok: false, testo: 'Hai già un apprendista.' };
    if (!this.limiti().apprendista) return { ok: false, testo: 'Un garzone non prende apprendisti.' };
    const d = this._dati(), id = `apprendista.${seme}.${oggi}`;
    const nomi = d ? d.apprendisti : ['Pippo'];
    const nome = (dati && dati.nome) || nomi[Math.floor(this._caso(id, 'nome') * nomi.length)];
    this.apprendista = {
      id, nome, origine: (dati && dati.origine) || '', dal: oggi, crescita: 0, stadio: 0,
      lealta: dati && dati.lealta != null ? dati.lealta : 40 + Math.round(this._caso(id, 'l') * 30),
      ambizione: dati && dati.ambizione != null ? dati.ambizione : 20 + Math.round(this._caso(id, 'a') * 60),
      salute: 100, dove: 'con', inCovoDal: null,
    };
    return { ok: true, testo: `${nome} ti seguirà come apprendista.` };
  },
  /** Un incarico compiuto fa crescere l'apprendista. */
  incaricoCompiuto() {
    const a = this.apprendista;
    if (a && a.dove === 'con') { a.crescita = Math.min(100, a.crescita + SEGUITO.apprendista.crescitaIncarico); this._stadio(a, []); }
  },
  // ─── Anni di quiete (G6, docs/ARCHI.md §3.4; regole approvate dal cardine il 4/12/2026) ─────────────────────────
  /** Quanto costa pagare in anticipo il seguito per `giorni` di quiete (chi è al covo prende mezza paga). */
  costoQuiete(oggi, giorni) {
    const diari = this.diarioDi(oggi + giorni) - this.diarioDi(oggi);
    return this.compagni.reduce((t, c) => t + diari * (c.dove === 'con' ? c.paga : Math.ceil(c.paga / 2)) + (c.debito || 0), 0);
  },
  /**
   * Gli anni di quiete: il seguito resta solo se pagato in anticipo (`paga`, con l'oro che basta), altrimenti se ne va
   * senza colpa (nessun debito d'Onore); l'apprendista cresce; covi, custodi e paghe restano fermi (i Diari della quiete
   * non si regolano). → righe per la pagina della quiete.
   */
  quiete(oggi, giorni, { paga = false } = {}) {
    const righe = [], dFine = this.diarioDi(oggi + giorni), anni = giorni / 50;
    if (this.compagni.length) {
      const costo = this.costoQuiete(oggi, giorni);
      if (paga && Knight.oro >= costo) {
        Knight.oro -= costo;
        for (const c of this.compagni) { c.coperto = dFine; c.debito = 0; c.arretrati = 0; c.promessa = null; }
        righe.push(`Il seguito resta con te: paghe anticipate (−${costo} oro).`);
      } else {
        for (const c of [...this.compagni]) {
          this.compagni = this.compagni.filter(x => x !== c);
          c.debito = 0;
          const e = this._exDa(c, 'quiete', oggi + giorni);
          e.saldato = true;
          righe.push(`${c.nome} prende la sua strada, senza rancore.`);
        }
      }
    }
    const a = this.apprendista;
    if (a) {
      a.crescita = Math.min(100, a.crescita + Math.round(12 * anni));
      this._stadio(a, righe);
      righe.push(`${a.nome} è cresciuto accanto a te.`);
    }
    this.ultimoDiario = dFine;           // covi, custodi e paghe: fermi durante la quiete
    this.onoreVisto = Knight.onore;
    return righe;
  },

  // ─── Per gli incarichi di addestramento e dei covi (sessione Missioni, G6: età del cavaliere) ───────────────────
  /** Fa crescere l'apprendista di `punti` (0–100), anche se è al covo. Ritorna le righe (stadio nuovo), [] senza apprendista. */
  insegna(punti) {
    const a = this.apprendista, righe = [];
    if (!a || !(punti > 0)) return righe;
    a.crescita = Math.min(100, a.crescita + punti);
    this._stadio(a, righe);
    return righe;
  },
  /** I covi del cavaliere come luoghi: [{ id, x, z, nome }]. */
  coviLista() { return this.covi.map(c => ({ id: c.id, x: c.sito.x, z: c.sito.z, nome: c.nome })); },
  /** Un dono al covo: una struttura sistemata gratis e/o oro nella cassa del custode. Ritorna { ok, testo }. */
  donaAlCovo(covoId, { struttura = null, cassa = 0 } = {}) {
    const c = this.covo(covoId);
    if (!c) return { ok: false, testo: 'Non è un tuo covo.' };
    const parti = [];
    if (struttura && !c.strutture[struttura] && this.costoStruttura(c, struttura) != null) {
      c.strutture[struttura] = true;
      parti.push(struttura === 'deposito' ? 'il deposito' : struttura === 'stalla' ? 'la stalla' : struttura === 'alloggio' ? 'l\'alloggio' : 'la volieria');
    }
    if (cassa > 0) { c.cassa += cassa; parti.push(`${cassa} oro per il custode`); }
    return parti.length ? { ok: true, testo: `Al covo: ${parti.join(' e ')}.` } : { ok: false, testo: 'Niente da fare al covo.' };
  },
  _stadio(a, righe) {
    const s = this.stadioApprendista(a.crescita);
    if (s > a.stadio) { a.stadio = s; righe.push(this._testo('apprendistoStadio', a.nome, this._dati()?.stadiApprendista[s] || '')); }
  },

  // ─── Compagni: ingaggio, paga, congedo, recupero ─────────────────────────────────────────────────────────────────
  /**
   * Il candidato del luogo in questo Diario, o null. `luogo`: { id, tipo: borgo|citta|soldati|mercanti|monastero|eremo };
   * `ctx`: { seme, onore, stima } (stima della fazione del luogo; null in terra di nessuno).
   * → { id, nome, tipo, grado, paga, extra, indole, luogo } oppure { rifiuta: testo }.
   */
  candidato(luogo, oggi, ctx = {}) {
    const tipi = luogo && SEGUITO.luoghi[luogo.tipo];
    if (!tipi) return null;
    const d = this.diarioDi(oggi), seme = ctx.seme || 0, id = `${luogo.id}|${d}`;
    if (this._caso(seme, id, 'c') >= SEGUITO.candidato.probabilita) return null;
    if (this.presi.includes(id)) return null;
    if (ctx.stima != null && ctx.stima <= -2) return { rifiuta: 'Qui nessuno si fa assoldare da te.' };
    const tipo = tipi[Math.floor(this._caso(seme, id, 't') * tipi.length)];
    const onore = ctx.onore ?? (typeof Knight !== 'undefined' ? Knight.onore : 0);
    if (tipo === 'conoscitore' && onore <= -2) return { rifiuta: 'L\'uomo di lettere non serve chi ha il tuo nome.' };
    const g = this._caso(seme, id, 'g'), G = SEGUITO.candidato.gradi;
    const grado = g < G[0] ? 0 : g < G[1] ? 1 : 2;
    const extra = tipo === 'ombra' && onore <= -2 ? 2 : 0;
    const dati = this._dati();
    const nomi = dati ? dati.nomi : ['Aldo'], sopr = dati ? dati.soprannomi[tipo] : [''];
    const nome = `${nomi[Math.floor(this._caso(seme, id, 'n') * nomi.length)]} ${sopr[Math.floor(this._caso(seme, id, 's') * sopr.length)]}`.trim();
    return { id, nome, tipo, grado, paga: SEGUITO.paga[tipo][grado] + extra, extra,
      indole: this._caso(seme, id, 'i') < SEGUITO.candidato.leale ? 'leale' : 'venale', luogo: luogo.id };
  },
  /** Perché non si può assoldare `tipo` adesso (null: si può). */
  _postoPer(tipo) {
    if (this.compagni.length >= this.limiti().compagni) return this.limiti().compagni ? 'Il tuo rango non regge altri compagni.' : 'Serve l\'investitura per avere compagni.';
    if (this.compagni.some(c => c.tipo === tipo)) return `Hai già una ${this._dati()?.archetipi[tipo].nome || tipo}.`;
    return null;
  },
  /** Assolda il candidato: un Diario di paga anticipato. */
  assolda(cand, oggi) {
    if (!cand || cand.rifiuta) return { ok: false, testo: cand ? cand.rifiuta : 'Non c\'è nessuno.' };
    const no = this._postoPer(cand.tipo);
    if (no) return { ok: false, testo: no };
    if (Knight.oro < cand.paga) return { ok: false, testo: `Servono ${cand.paga} oro d'ingaggio.` };
    Knight.oro -= cand.paga;
    this.presi.push(cand.id);
    if (this.presi.length > 200) this.presi.splice(0, this.presi.length - 200);
    this.compagni.push({
      id: cand.id, nome: cand.nome, tipo: cand.tipo, grado: cand.grado, vittorie: SEGUITO.gradoVittorie[cand.grado - 1] || 0,
      vittorieDiario: 0, indole: cand.indole, indoleNota: false, fedelta: SEGUITO.fedelta.inizio, salute: 100,
      paga: cand.paga, extra: cand.extra || 0, arretrati: 0, debito: 0, coperto: this.diarioDi(oggi), promessa: null,
      dal: oggi, dove: 'con', inCovoDal: null, luogo: cand.luogo,
    });
    if (this.ultimoDiario == null) { this.ultimoDiario = this.diarioDi(oggi); this.onoreVisto = Knight.onore; }
    return { ok: true, testo: `${cand.nome} si unisce a te (−${cand.paga} oro).` };
  },
  /** Salda gli arretrati di un compagno. */
  salda(id) {
    const c = this.compagno(id);
    if (!c || !c.debito) return { ok: false, testo: 'Non gli devi nulla.' };
    if (Knight.oro < c.debito) return { ok: false, testo: `Servono ${c.debito} oro.` };
    Knight.oro -= c.debito;
    const t = `Paghi a ${c.nome} gli arretrati (−${c.debito} oro).`;
    c.debito = 0; c.arretrati = 0; c.promessa = null;
    return { ok: true, testo: t };
  },
  /** Congeda: in pace se la paga è in regola, altrimenti Onore −1. */
  congeda(id, oggi) {
    const c = this.compagno(id);
    if (!c) return { ok: false, testo: 'Non c\'è.' };
    this.compagni = this.compagni.filter(x => x !== c);
    const conDebito = c.debito > 0;
    if (conDebito) Knight.onore = Math.max(-5, Knight.onore - 1);
    const e = this._exDa(c, 'congedo', oggi);
    e.saldato = true;   // il debito non saldato al congedo si paga in Onore, subito
    return { ok: true, testo: conDebito ? `${c.nome} se ne va senza la paga che gli devi (Onore −1).` : `Congedi ${c.nome}.` };
  },
  _exDa(c, come, oggi) {
    const e = { id: c.id, nome: c.nome, tipo: c.tipo, grado: c.grado, indole: c.indole, paga: c.paga, extra: c.extra || 0,
      come, giorno: oggi, diario: this.diarioDi(oggi), debito: c.debito || 0, luogo: c.luogo, nemico: false,
      saldato: !(c.debito > 0), onoreTolto: false };
    this.ex.push(e);
    if (this.ex.length > 30) this.ex.shift();
    return e;
  },
  /** Ex compagni che si possono riprendere in questo luogo (entro 6 Diari dall'uscita). */
  recuperabili(luogoId, oggi) {
    const d = this.diarioDi(oggi);
    return this.ex.filter(e => e.luogo === luogoId && e.come !== 'morte' && d - e.diario <= SEGUITO.uscita.recuperoDiari
      && !this.compagni.some(c => c.id === e.id));
  },
  /**
   * Aggancio per gli incontri (docs/MISSIONI.md, lotto della sessione Missioni): un ex compagno traditore che torna come
   * nemico, se ce n'è uno pronto (non ripreso e oltre i 6 Diari del recupero), o null. → { id, nome, tipo, grado, giorno }.
   * Dopo l'incontro: `traditoreAffrontato(id, esito)` perché non torni una seconda volta.
   */
  traditoreNemico(oggi) {
    const d = this.diarioDi(oggi);
    const e = this.ex.find(x => x.come === 'tradimento' && x.nemico && !x.affrontato && d - x.diario > SEGUITO.uscita.recuperoDiari);
    return e ? { id: e.id, nome: e.nome, tipo: e.tipo, grado: e.grado, giorno: e.giorno } : null;
  },
  traditoreAffrontato(id, esito = null) {
    const e = this.ex.find(x => x.id === id);
    if (e) { e.affrontato = true; e.esito = esito; }
  },
  /** Costo per riprendere un ex compagno: arretrati (×2 dopo un tradimento) più un Diario anticipato. */
  costoRipresa(e) { return (e.saldato ? 0 : e.debito * (e.come === 'tradimento' ? 2 : 1)) + e.paga; },
  riprendiEx(id, oggi) {
    const e = this.ex.find(x => x.id === id);
    if (!e || e.come === 'morte') return { ok: false, testo: 'Non c\'è.' };
    if (this.diarioDi(oggi) - e.diario > SEGUITO.uscita.recuperoDiari) return { ok: false, testo: `${e.nome} non si trova più.` };
    const no = this._postoPer(e.tipo);
    if (no) return { ok: false, testo: no };
    const costo = this.costoRipresa(e);
    if (Knight.oro < costo) return { ok: false, testo: `Servono ${costo} oro.` };
    Knight.oro -= costo;
    this.ex = this.ex.filter(x => x !== e);
    this.compagni.push({ id: e.id, nome: e.nome, tipo: e.tipo, grado: e.grado, vittorie: SEGUITO.gradoVittorie[e.grado - 1] || 0,
      vittorieDiario: 0, indole: e.indole, indoleNota: true, fedelta: SEGUITO.fedelta.ripresa, salute: 100, paga: e.paga,
      extra: e.extra, arretrati: 0, debito: 0, coperto: this.diarioDi(oggi), promessa: null, dal: oggi, dove: 'con',
      inCovoDal: null, luogo: e.luogo });
    return { ok: true, testo: `${e.nome} torna con te (−${costo} oro).` };
  },
  /** Salda il debito con un ex compagno (evita il debito d'onore). */
  saldaEx(id) {
    const e = this.ex.find(x => x.id === id);
    if (!e || e.saldato) return { ok: false, testo: 'Non gli devi nulla.' };
    if (Knight.oro < e.debito) return { ok: false, testo: `Servono ${e.debito} oro.` };
    Knight.oro -= e.debito; e.saldato = true;
    return { ok: true, testo: `Saldi il debito con ${e.nome} (−${e.debito} oro).` };
  },
  /** Evento di confronto (ritardo lungo): 'salda' (arretrati + un Diario), 'prometti', 'lascia'. */
  confronto(id, scelta, oggi) {
    const c = this.compagno(id);
    if (!c) return { ok: false, testo: 'Non c\'è.' };
    if (scelta === 'salda') {
      const costo = c.debito + c.paga;
      if (Knight.oro < costo) return { ok: false, testo: `Servono ${costo} oro.` };
      Knight.oro -= costo;
      c.debito = 0; c.arretrati = 0; c.promessa = null; c.coperto = this.diarioDi(oggi) + 1;
      c.fedelta = Math.min(SEGUITO.fedelta.tetto, c.fedelta + 10);
      return { ok: true, testo: `Paghi ${c.nome} e un Diario in più (−${costo} oro).` };
    }
    if (scelta === 'prometti') { c.promessa = this.diarioDi(oggi); return { ok: true, testo: `${c.nome} ti crede, per ora.` }; }
    return this.congeda(id, oggi);
  },

  // ─── Regolazione a ogni Diario ───────────────────────────────────────────────────────────────────────────────────
  /**
   * Regola paghe, fedeltà, uscite, apprendista, covi e locande per ogni Diario cominciato dall'ultima volta.
   * `ctx`: { seme, ostile(covo) → bool }. → { avvisi: [testo], cronaca: [testo], eventi: [{ tipo, id }] }.
   */
  regola(oggi, ctx = {}) {
    const out = { avvisi: [], cronaca: [], eventi: [] };
    const d = this.diarioDi(oggi);
    this._locande(oggi, out);
    if (this.ultimoDiario == null) { this.ultimoDiario = d; this.onoreVisto = Knight.onore; return out; }
    const fino = Math.min(d, this.ultimoDiario + 60);
    for (let x = this.ultimoDiario + 1; x <= fino; x++) this._diario(x, ctx, out);
    this.ultimoDiario = d;
    return out;
  },
  _diario(d, ctx, out) {
    const seme = ctx.seme || 0, F = SEGUITO.fedelta, giorno = d * SEGUITO.giorniDiario;
    const calo = Math.max(0, (this.onoreVisto ?? Knight.onore) - Knight.onore);
    this.onoreVisto = Knight.onore;
    // Paghe, nell'ordine d'ingaggio.
    let pagato = 0, quanti = 0;
    for (const c of this.compagni) {
      if (c.coperto >= d) continue;
      const dovuto = c.dove === 'con' ? c.paga : Math.ceil(c.paga / 2);
      if (Knight.oro >= dovuto) { Knight.oro -= dovuto; pagato += dovuto; quanti++; c.coperto = d; c.pagatoOra = true; }
      else { c.arretrati++; c.debito += dovuto; c.coperto = d; c.pagatoOra = false; out.avvisi.push(this._testo('pagaMancata', c.nome)); }
    }
    if (pagato) out.cronaca.push(this._testo('paga', quanti, pagato));
    // Fedeltà e uscite.
    for (const c of [...this.compagni]) {
      if (c.pagatoOra && c.arretrati === 0) c.fedelta = Math.min(F.tetto, c.fedelta + F.pagato);
      c.fedelta = Math.min(100, c.fedelta + Math.min(F.vittorieMax, (c.vittorieDiario || 0) * F.vittoria));
      c.vittorieDiario = 0;
      if (c.indole === 'leale') {
        if (Knight.onore >= 2) c.fedelta = Math.min(100, c.fedelta + F.onoreAlto);
        c.fedelta -= calo * F.perOnore;
      }
      if (c.arretrati === 1) { c.fedelta -= F.breve; out.avvisi.push(this._testo('ritardoBreve', c.nome)); }
      else if (c.arretrati >= 2) {
        c.fedelta -= F.lungo;
        if (c.arretrati === 2 && c.promessa == null) { out.eventi.push({ tipo: 'confronto', id: c.id }); out.avvisi.push(this._testo('ritardoLungo', c.nome)); }
      }
      c.fedelta = Math.max(0, c.fedelta);
      c.indoleNota = true;
      delete c.pagatoOra;
      const promessaRotta = c.promessa != null && c.promessa < d && c.arretrati > 0;
      if (promessaRotta) Knight.onore = Math.max(-5, Knight.onore - 1);
      if (c.arretrati >= SEGUITO.uscita.arretrati || c.fedelta <= 0 || promessaRotta) this._uscita(c, giorno, seme, out);
      else if (c.promessa != null && c.arretrati === 0) c.promessa = null;
    }
    // Debiti d'onore con chi se n'è andato.
    for (const e of this.ex) {
      if (!e.saldato && !e.onoreTolto && e.come === 'abbandono' && d - e.diario >= SEGUITO.uscita.debitoOnoreDiari) {
        e.onoreTolto = true; Knight.onore = Math.max(-5, Knight.onore - 1); out.avvisi.push(this._testo('debitoOnore', e.nome));
      }
    }
    this._apprendistaDiario(d, seme, calo, out);
    this._coviDiario(d, giorno, ctx, out);
  },
  _uscita(c, giorno, seme, out) {
    this.compagni = this.compagni.filter(x => x !== c);
    if (c.indole === 'leale') {
      this._exDa(c, 'abbandono', giorno);
      out.avvisi.push(this._testo('abbandono', c.nome));
      return;
    }
    const porta = Math.min(Math.floor(Knight.oro / 2), Math.ceil(c.debito / 2));
    Knight.oro -= porta;
    const e = this._exDa(c, 'tradimento', giorno);
    e.nemico = this._caso(seme, c.id, 'nemico') < SEGUITO.uscita.nemico;
    out.avvisi.push(this._testo('tradimento', c.nome) + (porta ? ` (−${porta} oro)` : ''));
    if (!porta) out.eventi.push({ tipo: 'tradimento.voce', id: c.id });   // vende la tua posizione: main.js decide a chi
  },
  _apprendistaDiario(d, seme, calo, out) {
    const a = this.apprendista, A = SEGUITO.apprendista;
    if (!a) return;
    if (a.dove === 'con') {
      a.crescita = Math.min(100, a.crescita + A.crescitaDiario);
      a.lealta = Math.min(100, a.lealta + A.lealtaDiario + (Knight.onore >= 2 ? A.lealtaOnoreAlto : 0));
      const r = []; this._stadio(a, r); out.cronaca.push(...r);
    } else if (a.inCovoDal != null && d - this.diarioDi(a.inCovoDal) > 2) a.lealta -= A.lealtaCovo;
    a.lealta = Math.max(0, a.lealta - calo * A.lealtaPerOnore);
    const diari = d - this.diarioDi(a.dal);
    let modo = null;
    if (a.lealta < A.notte) modo = 'notte';
    else if (diari >= A.minDiari) {
      const p = Math.min(A.p.max, A.p.base + A.p.perDiario * (diari - A.minDiari) + A.p.perStadio * (a.stadio + 1));
      if (this._caso(seme, a.id, d, 'uscita') < p) {
        modo = a.lealta >= 60 && a.ambizione >= 60 ? 'compagnia'
          : a.ambizione >= 60 ? (this._caso(seme, a.id, 'via') < 0.5 ? 'reclamato' : 'strada')
          : a.lealta >= 60 ? 'benedizione' : 'strada';
      }
    }
    if (!modo) return;
    const t = this._dati()?.testi.apprendistaUscita[modo];
    out.avvisi.push(t ? t(a.nome) : `${a.nome} se ne va.`);
    out.eventi.push({ tipo: 'apprendista.uscita', id: a.id, modo });
    this.apprendista = null;
  },

  // ─── Covi (docs/COMPANIONS.md §5) ────────────────────────────────────────────────────────────────────────────────
  /** Profilo del luogo come covo, o null se non si può riprendere. `sito`: { tipo, variante } di js/mondo/siti.js. */
  profilo(sito) {
    if (!sito) return null;
    return SEGUITO.covi[sito.tipo === 'grotta' ? 'grotta' : `${sito.tipo}.${sito.variante}`] || null;
  },
  /**
   * Si può riprendere il luogo? `ctx`: { stima (fazione del luogo; null in terra di nessuno), diCasa (terre della propria
   * casata o unione), meta (meta di un incarico aperto) }. → { ok, perche?, costo }.
   */
  puoRiprendere(sito, ctx = {}) {
    const p = this.profilo(sito);
    if (!p) return { ok: false, perche: 'Qui non si può tenere un covo.' };
    if (this.covo(sito.id)) return { ok: false, perche: 'È già un tuo covo.' };
    const lim = this.limiti().covi;
    if (this.covi.length >= lim) return { ok: false, perche: lim ? 'Il tuo rango non regge altri covi.' : 'Un covo spetta a un Cavaliere Esperto.' };
    if (!ctx.diCasa && ctx.stima != null && ctx.stima < 0) return { ok: false, perche: 'In terre che non ti amano non metti radici.' };
    if (ctx.meta) return { ok: false, perche: 'Prima chiudi la faccenda che ti ha portato qui.' };
    return { ok: true, costo: p.ripresa * (this.covi.length + 1) };
  },
  /** Riprende il luogo come covo. Costa oro e un giorno (lo fa passare main.js). */
  riprendi(sito, oggi, ctx = {}) {
    const v = this.puoRiprendere(sito, ctx);
    if (!v.ok) return { ok: false, testo: v.perche };
    if (Knight.oro < v.costo) return { ok: false, testo: `Servono ${v.costo} oro.` };
    Knight.oro -= v.costo;
    this.covi.push({ id: sito.id, sito: { id: sito.id, tipo: sito.tipo, variante: sito.variante || null, nome: sito.nome || '',
      x: sito.x, z: sito.z }, nome: sito.nome || 'il covo', dal: oggi, strutture: {}, cassa: 0, nonPagati: 0, custode: true,
      ostile: false, cavalli: [], deposito: [] });
    if (this.ultimoDiario == null) { this.ultimoDiario = this.diarioDi(oggi); this.onoreVisto = Knight.onore; }
    return { ok: true, testo: `Fai tuo ${sito.nome || 'il luogo'} (−${v.costo} oro).`, giorni: 1 };
  },
  costoStruttura(covo, s) {
    const p = this.profilo(covo.sito);
    if (!p) return null;
    if (s === 'alloggio') return p.alloggio;
    if (s === 'stalla') return p.stalla > 0 ? SEGUITO.strutture.stalla : null;
    if (s === 'volieria') return p.volieria && SEGUITO.volieriaAttiva ? SEGUITO.strutture.volieria : null;
    if (s === 'deposito') return SEGUITO.strutture.deposito;
    return null;
  },
  sistema(covoId, s) {
    const c = this.covo(covoId);
    if (!c) return { ok: false, testo: 'Non è un tuo covo.' };
    if (c.strutture[s]) return { ok: false, testo: 'È già sistemata.' };
    const costo = this.costoStruttura(c, s);
    if (costo == null) return { ok: false, testo: 'Qui non si può.' };
    if (Knight.oro < costo) return { ok: false, testo: `Servono ${costo} oro.` };
    Knight.oro -= costo; c.strutture[s] = true;
    return { ok: true, testo: `Sistemi ${s === 'deposito' ? 'il deposito' : s === 'stalla' ? 'la stalla' : s === 'alloggio' ? 'l\'alloggio' : 'la volieria'} (−${costo} oro).` };
  },
  costoCustode(covo) {
    const C = SEGUITO.custode;
    return (C.base + C.perCavallo * covo.cavalli.length) * (covo.ostile ? C.ostile : 1);
  },
  /** Paga il custode: prima gli arretrati (al più 3 Diari), poi `diari` di anticipo (al più 6 in cassa). */
  pagaCustode(covoId, diari) {
    const c = this.covo(covoId);
    if (!c) return { ok: false, testo: 'Non è un tuo covo.' };
    const C = SEGUITO.custode, costo = this.costoCustode(c);
    const arretrati = Math.min(c.nonPagati, C.arretratiMax) * costo;
    const spazio = Math.max(0, C.anticipoMax * costo - c.cassa);
    const anticipo = Math.min(spazio, Math.max(0, diari) * costo);
    const tot = arretrati + anticipo;
    if (!tot) return { ok: false, testo: 'Il custode è pagato fino a sei Diari.' };
    if (Knight.oro < tot) return { ok: false, testo: `Servono ${tot} oro.` };
    Knight.oro -= tot; c.cassa += anticipo; c.nonPagati = 0; c.custode = true;
    return { ok: true, testo: `Paghi il custode (−${tot} oro).` };
  },
  /** Diari di paga del custode già in cassa. */
  diariPagati(covo) { return Math.floor(covo.cassa / this.costoCustode(covo)); },
  _postiSenzaCavallo() { return Items.ZAINO_POSTI + this.postiExtra(); },
  /** Toglie il cavallo al cavaliere con il contenuto delle bisacce (ciò che non sta nello zaino a piedi). */
  _staccaCavallo() {
    const cav = Knight.cavallo;
    cav.bisacce = Knight.zaino.splice(this._postiSenzaCavallo());
    Knight.cavallo = null; Knight.inSella = false;
    return cav;
  },
  _attaccaCavallo(cav) {
    const bis = cav.bisacce || [];
    delete cav.bisacce;
    Knight.cavallo = cav; Knight.inSella = false;
    Knight.zaino.push(...bis);
  },
  /** Lascia il cavallo nella stalla del covo (con le bisacce piene). */
  lasciaCavallo(covoId) {
    const c = this.covo(covoId), p = c && this.profilo(c.sito);
    if (!c || !c.strutture.stalla) return { ok: false, testo: 'Qui non c\'è una stalla.' };
    if (!Knight.cavallo) return { ok: false, testo: 'Non hai un cavallo con te.' };
    if (c.cavalli.length >= p.stalla) return { ok: false, testo: 'La stalla è piena.' };
    const cav = this._staccaCavallo();
    if (cav.vigoreMaxBase == null) cav.vigoreMaxBase = cav.vigoreMax;
    cav.deperito = cav.deperito || 0;
    c.cavalli.push(cav);
    return { ok: true, testo: `Lasci il ${cav.nome} nella stalla.` };
  },
  /** Riprende il cavallo `i` dalla stalla; se ne hai uno con te, lo lascia al suo posto. */
  riprendiCavallo(covoId, i) {
    const c = this.covo(covoId);
    const cav = c && c.cavalli[i];
    if (!cav) return { ok: false, testo: 'Non c\'è.' };
    c.cavalli.splice(i, 1);
    let scambio = '';
    if (Knight.cavallo) { const v = this._staccaCavallo(); if (v.vigoreMaxBase == null) v.vigoreMaxBase = v.vigoreMax; v.deperito = v.deperito || 0; c.cavalli.push(v); scambio = ` e lasci il ${v.nome}`; }
    cav.vigore = cav.vigoreMax;
    this._attaccaCavallo(cav);
    return { ok: true, testo: `Riprendi il ${cav.nome}${scambio}.` };
  },
  postiDeposito(covo) { const p = this.profilo(covo.sito); return p ? p.deposito : 0; },
  deposita(covoId, i) {
    const c = this.covo(covoId);
    if (!c || !c.strutture.deposito) return { ok: false, testo: 'Qui non c\'è un deposito.' };
    if (c.deposito.length >= this.postiDeposito(c)) return { ok: false, testo: 'Il deposito è pieno.' };
    const n = Knight.zaino[i];
    if (n == null) return { ok: false, testo: 'Non c\'è.' };
    Knight.zaino.splice(i, 1); c.deposito.push(n);
    return { ok: true, testo: `Metti al sicuro: ${n}.` };
  },
  preleva(covoId, j) {
    const c = this.covo(covoId);
    const n = c && c.deposito[j];
    if (n == null) return { ok: false, testo: 'Non c\'è.' };
    if (Knight.zainoPieno()) return { ok: false, testo: 'Lo zaino è pieno.' };
    c.deposito.splice(j, 1); Knight.zaino.push(n);
    return { ok: true, testo: `Prendi: ${n}.` };
  },
  /** Lascia un compagno (o l'apprendista: id 'apprendista') all'alloggio del covo: mezza paga, nessun effetto. */
  lasciaAlCovo(covoId, id, oggi) {
    const c = this.covo(covoId);
    if (!c || !c.strutture.alloggio) return { ok: false, testo: 'Qui non c\'è un alloggio.' };
    const m = id === 'apprendista' ? this.apprendista : this.compagno(id);
    if (!m || m.dove !== 'con') return { ok: false, testo: 'Non è con te.' };
    m.dove = covoId; m.inCovoDal = oggi;
    return { ok: true, testo: `${m.nome} resta al covo.` };
  },
  riprendiDalCovo(covoId, id) {
    const m = id === 'apprendista' ? this.apprendista : this.compagno(id);
    if (!m || m.dove !== covoId) return { ok: false, testo: 'Non è qui.' };
    m.dove = 'con'; m.inCovoDal = null;
    return { ok: true, testo: `${m.nome} riparte con te.` };
  },
  _coviDiario(d, giorno, ctx, out) {
    const D = SEGUITO.degrado;
    for (const c of [...this.covi]) {
      c.ostile = !!(ctx.ostile && ctx.ostile(c));
      // Chi resta all'alloggio guarisce.
      if (c.strutture.alloggio) for (const m of [...this.compagni, this.apprendista].filter(x => x && x.dove === c.id)) m.salute = Math.min(100, m.salute + SEGUITO.alloggioGuarigione);
      const costo = this.costoCustode(c);
      if (c.cassa >= costo) {
        c.cassa -= costo; c.nonPagati = 0;
        for (const h of c.cavalli) this._deperisci(h, -D.recupera);
        continue;
      }
      const n = ++c.nonPagati, luogo = c.nome;
      if (n === 1) out.cronaca.push(this._testo('custodeAttende', luogo));
      if (n >= 2 && c.cavalli.length) { for (const h of c.cavalli) this._deperisci(h, D.deperisce); if (n <= 3) out.avvisi.push(this._testo('cavalloDeperisce', luogo)); }
      if (n === D.custodeVia) { c.custode = false; out.avvisi.push(this._testo('custodeVia', luogo)); }
      if (n === D.lasciatiVia) {
        for (const m of this.compagni.filter(x => x.dove === c.id)) { this.compagni = this.compagni.filter(x => x !== m); this._exDa(m, 'abbandono', giorno); out.avvisi.push(this._testo('lasciatiVia', m.nome, luogo)); }
        if (this.apprendista && this.apprendista.dove === c.id) { out.avvisi.push(this._testo('lasciatiVia', this.apprendista.nome, luogo)); this.apprendista = null; }
      }
      if (n >= D.oggetti && c.deposito.length) {
        const prezzo = (x) => (typeof Items !== 'undefined' && Items.catalog[x] ? Items.catalog[x].prezzo || 0 : 0);
        let j = 0;
        c.deposito.forEach((x, k) => { if (prezzo(x) < prezzo(c.deposito[j])) j = k; });
        out.avvisi.push(this._testo('oggettoPerso', c.deposito[j], luogo));
        c.deposito.splice(j, 1);
      }
      if (n >= D.cavalli && c.cavalli.length) { const h = c.cavalli.shift(); out.avvisi.push(this._testo('cavalloPreso', h.nome, luogo)); }
      if (n >= D.perso) {
        this.covi = this.covi.filter(x => x !== c);
        this.persi.push({ id: c.id, nome: c.nome, deposito: c.deposito, giorno });
        for (const m of this.compagni.filter(x => x.dove === c.id)) m.dove = 'con';
        out.avvisi.push(this._testo('covoPerso', luogo));
      }
    }
  },
  _deperisci(h, delta) {
    const D = SEGUITO.degrado;
    if (h.vigoreMaxBase == null) h.vigoreMaxBase = h.vigoreMax;
    h.deperito = Math.max(0, Math.min(D.deperitoMax, (h.deperito || 0) + delta));
    h.vigoreMax = Math.round(h.vigoreMaxBase * (1 - h.deperito));
    h.vigore = h.vigoreMax;   // in stalla riposa: vigore pieno, ma il massimo cala
  },

  // ─── Stalla delle locande (docs/COMPANIONS.md §5.4) ──────────────────────────────────────────────────────────────
  costoLocanda(giorni) { return Math.ceil(Math.max(0, giorni) / SEGUITO.locanda.giorniPerOro); },
  /** Lascia il cavallo all'oste per `giorni` pagati in anticipo (gratis nei borghi della propria casata). */
  lasciaInLocanda(borgo, giorni, oggi, gratis = false) {
    if (!Knight.cavallo) return { ok: false, testo: 'Non hai un cavallo con te.' };
    const g = Math.min(SEGUITO.locanda.anticipoMax, Math.max(1, giorni | 0));
    const costo = gratis ? 0 : this.costoLocanda(g);
    if (Knight.oro < costo) return { ok: false, testo: `Servono ${costo} oro.` };
    Knight.oro -= costo;
    const cav = this._staccaCavallo();
    this.locande.push({ borgo: borgo.id, nome: borgo.nome || '', x: borgo.x, z: borgo.z, cavallo: cav, pagatoFino: gratis ? null : oggi + g, gratis: !!gratis });
    return { ok: true, testo: gratis ? `Lasci il ${cav.nome} nella stalla della casata.` : `Lasci il ${cav.nome} all'oste per ${g} giorni (−${costo} oro).` };
  },
  /** Cavalli lasciati in questo borgo. */
  inLocanda(borgoId) { return this.locande.filter(l => l.borgo === borgoId); },
  debitoLocanda(l, oggi) { return l.gratis ? 0 : this.costoLocanda(oggi - l.pagatoFino); },
  /** Riprende il cavallo lasciato all'oste, saldando il debito. */
  riprendiDaLocanda(borgoId, i, oggi) {
    const l = this.inLocanda(borgoId)[i];
    if (!l) return { ok: false, testo: 'Non c\'è.' };
    if (Knight.cavallo) return { ok: false, testo: 'Hai già un cavallo con te: lascialo prima.' };
    const debito = this.debitoLocanda(l, oggi);
    if (Knight.oro < debito) return { ok: false, testo: `L'oste vuole ${debito} oro.` };
    Knight.oro -= debito;
    this.locande = this.locande.filter(x => x !== l);
    l.cavallo.vigore = l.cavallo.vigoreMax;
    this._attaccaCavallo(l.cavallo);
    return { ok: true, testo: `Riprendi il ${l.cavallo.nome}${debito ? ` (−${debito} oro)` : ''}.` };
  },
  _locande(oggi, out) {
    for (const l of [...this.locande]) {
      if (l.gratis || oggi - l.pagatoFino < SEGUITO.locanda.vendeDopo) continue;
      this.locande = this.locande.filter(x => x !== l);
      out.avvisi.push(this._testo('locandaVende', l.cavallo.nome, l.nome));
    }
  },

  // ─── Salvataggio ─────────────────────────────────────────────────────────────────────────────────────────────────
  toJSON() {
    return JSON.parse(JSON.stringify({ apprendista: this.apprendista, compagni: this.compagni, ex: this.ex, covi: this.covi,
      persi: this.persi, locande: this.locande, presi: this.presi, ultimoDiario: this.ultimoDiario, onoreVisto: this.onoreVisto }));
  },
  /** Carica; un salvataggio di prima (senza seguito) dà un seguito vuoto. */
  fromJSON(o) {
    this.reset();
    if (!o || typeof o !== 'object') return;
    const arr = (x) => (Array.isArray(x) ? JSON.parse(JSON.stringify(x)) : []);
    this.apprendista = o.apprendista && typeof o.apprendista === 'object' ? { ...o.apprendista } : null;
    this.compagni = arr(o.compagni).filter(c => c && SEGUITO.paga[c.tipo]);
    this.ex = arr(o.ex); this.covi = arr(o.covi); this.persi = arr(o.persi); this.locande = arr(o.locande);
    this.presi = arr(o.presi).filter(x => typeof x === 'string');
    this.ultimoDiario = Number.isFinite(o.ultimoDiario) ? o.ultimoDiario : null;
    this.onoreVisto = Number.isFinite(o.onoreVisto) ? o.onoreVisto : null;
  },
};
