#!/usr/bin/env node
// Knight Dawn — simulatore dell'economia della Veglia (dal primo giorno all'investitura), in Node, senza browser.
// Usa la logica vera del gioco: gli script classici di index.html caricati in un contesto vm (Knight, Calendar, Events con
// gli eventi delle porte di js/data/events_veglia.js, Incarichi col catalogo della Veglia, Combat ed Enemies, Items) e il
// generatore del mondo (js/mondo/) per le distanze e i tempi di cammino veri fra il borgo di partenza e i luoghi del contado.
// Ciò che nel gioco fa il motore 3D (js/3d/main.js: dormire, mangiare sul posto, scontri, svenimento) è ricopiato qui con
// le stesse regole, citando le righe; le scelte del giocatore le fanno quattro profili di gioco (vedi PROFILI).
//
//   node tools/simula_economia.js                        5 semi, 20 partite per profilo e seme, 15 giorni
//   node tools/simula_economia.js --semi 570549,7 --partite 30 --giorni 15
//   node tools/simula_economia.js --profili misto,prudente
//   node tools/simula_economia.js --leve                 confronto delle leve (stessi semi e stesse partite)
//   node tools/simula_economia.js --paga 1 --letto 1     una variante: le leve si passano come opzioni (sotto)
//   node tools/simula_economia.js --traccia misto        racconta una partita di quel profilo, passo per passo
//   node tools/simula_economia.js --json uscita.json     scrive anche i numeri grezzi
// Leve (cambiano i valori solo nel contesto della simulazione, mai i file del gioco):
//   --paga N (oro in più per ogni lavoro a giornata)  --fatica F (moltiplica la Forza dei lavori)  --pasto N (pasto caldo
//   e pane)  --letto N (letto in taverna)  --letto-forza N  --riposo N (Forza per Passo da fermi e dormendo)  --lezioni N
//   --prezzo-lezione N  --soglia-oro N  --contado N  --oro-iniziale N  --vagare N (oro trovato vagando, al giorno)
// Il mondo (rotte e porte dei luoghi vicini) si calcola una volta per seme (~1 minuto con le piante dei villaggi) e si
// tiene in una cache (--cache <cartella>, predefinita nella cartella temporanea del sistema; --senza-cache per rifarlo).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const SCRIPT = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
const argv = process.argv.slice(2);
const arg = (n, d = null) => { const i = argv.indexOf(n); return i < 0 ? d : (argv[i + 1] ?? d); };
const num = (n) => { const v = arg(n); return v == null ? undefined : Number(v); };
const SEMI = (arg('--semi') || '570549,1,2,3,4').split(',').map(Number);
const PARTITE = Number(arg('--partite', 20));        // per profilo e per seme
const GIORNI = Number(arg('--giorni', 15));
const CACHE = arg('--cache', path.join(os.tmpdir(), 'knightdawn-simula'));
const SENZA_CACHE = argv.includes('--senza-cache');
const TRACCIA = arg('--traccia');

// ─── Leve: valori del gioco che la simulazione può cambiare ──────────────────────────────────────────────────────────
// Le costanti `const VEGLIA_*` (js/data/events_veglia.js:22-28) si riscrivono nel testo caricato; paga, fatica, pasto e
// letto toccano un'espressione precisa dello stesso file (controllata: se il codice cambia, la simulazione si ferma).
function leveDaOpzioni() {
  const L = {};
  for (const [k, n] of [['paga', '--paga'], ['fatica', '--fatica'], ['pasto', '--pasto'], ['letto', '--letto'], ['lettoForza', '--letto-forza'],
    ['riposo', '--riposo'], ['lezioni', '--lezioni'], ['prezzoLezione', '--prezzo-lezione'], ['sogliaOro', '--soglia-oro'],
    ['contado', '--contado'], ['oroIniziale', '--oro-iniziale'], ['vagare', '--vagare']]) { const v = num(n); if (v !== undefined) L[k] = v; }
  return L;
}
function sostituisci(src, da, a, file) {
  if (src.split(da).length !== 2) throw new Error(`${file}: non trovo una sola volta «${da}» (il codice è cambiato: aggiornare il simulatore)`);
  return src.replace(da, a);
}
function caricaGioco(leve, rngRef) {
  // Math con random sostituibile: ogni partita ha il suo seme (rngRef.f), anche per il caso dentro il codice del gioco.
  const M = Object.create(Math);
  M.random = () => rngRef.f();
  const SIM = { paga: leve.paga ?? 0, fatica: leve.fatica ?? 1, pasto: leve.pasto ?? 1, lettoForza: leve.lettoForza ?? 15 };
  const ctx = vm.createContext({ console, Math: M, JSON, Date, Set, Map, Object, Array, __SIM: SIM });
  for (const f of SCRIPT) {
    let src = fs.readFileSync(path.join(RADICE, f), 'utf8');
    if (f === 'js/data/events_veglia.js') {
      const C = { VEGLIA_SOGLIA_INVESTITURA: leve.sogliaOro, VEGLIA_SOGLIA_ADDESTRAMENTO: leve.lezioni, VEGLIA_SOGLIA_CONTADO: leve.contado,
        VEGLIA_PREZZO_LEZIONE: leve.prezzoLezione, VEGLIA_PREZZO_STANZA: leve.letto };
      for (const [k, v] of Object.entries(C)) if (v !== undefined) src = src.replace(new RegExp(`const ${k} = \\d+;`), `const ${k} = ${v};`);
      src = sostituisci(src, "{ type: 'oro', delta: oro }", "{ type: 'oro', delta: oro + __SIM.paga }", f);                       // :59
      src = sostituisci(src, "{ type: 'forza', delta: -forza }", "{ type: 'forza', delta: -Math.round(forza * __SIM.fatica) }", f);  // :59
      src = sostituisci(src, "{ type: 'oro', delta: -1 }, { type: 'tempo', minuti: 30 }", "{ type: 'oro', delta: -__SIM.pasto }, { type: 'tempo', minuti: 30 }", f); // :437
      src = sostituisci(src, "prereq: ctx => ctx.knight.oro >= 1, prereqLabel: '(servono 1 oro)'", "prereq: ctx => ctx.knight.oro >= __SIM.pasto, prereqLabel: '(servono oro)'", f); // :436
      src = sostituisci(src, "dove: 'in taverna', forza: 15, salute: 10", "dove: 'in taverna', forza: __SIM.lettoForza, salute: 10", f); // :449
    }
    vm.runInContext(src, ctx, { filename: f });
  }
  const G = (e) => vm.runInContext(e, ctx);
  const g = { G, Knight: G('Knight'), Calendar: G('Calendar'), CALENDAR: G('CALENDAR'), Events: G('Events'), Incarichi: G('Incarichi'),
    Combat: G('Combat'), Items: G('Items'), VIAGGIO: G('VIAGGIO'),
    V: { soglia: G('VEGLIA_SOGLIA_INVESTITURA'), lezioni: G('VEGLIA_SOGLIA_ADDESTRAMENTO'), contado: G('VEGLIA_SOGLIA_CONTADO'),
      prezzoLezione: G('VEGLIA_PREZZO_LEZIONE') },
    vegliaMancaInvestitura: G('vegliaMancaInvestitura') };
  if (leve.riposo !== undefined) g.VIAGGIO.FORZA_RIPOSO_PER_PASSO = leve.riposo;     // config.js:89
  if (leve.pasto !== undefined) g.Items.catalog['Pane e formaggio'].prezzo = leve.pasto;   // items.js:51
  return g;
}

// ─── Il mondo vicino al borgo di partenza ────────────────────────────────────────────────────────────────────────────
// Edifici del borgo di partenza: il motore 3D li costruisce (non c'è in Node). Il borgo di una rocca «di casata» ha
// stalla, taverna, fabbro, guaritore e loggia (js/3d/borgo3d.js:29-30, CLASSI_BORGO.casata); la rocca aggiunge sala d'armi,
// cucina, cantina e scuderia (js/3d/rocca3d.js:1979). La cappella c'è [Probabile: l'investitura vi si fa]. Ogni altra
// rocca o città entro il raggio ha gli edifici della sua classe (borgo3d.js:27-36) più cucina e cantina.
const EDIFICI_CLASSE = { minore: ['stalla', 'taverna', 'fabbro'], casata: ['stalla', 'taverna', 'fabbro', 'guaritore', 'loggia'],
  maggiore: ['stalla', 'taverna', 'fabbro', 'guaritore', 'loggiaGrande', 'chiesa'], citta: ['stalla', 'taverna', 'fabbro', 'guaritore', 'loggiaGrande', 'chiesa'] };
const EDIFICI_ROCCA = ['salaArmi', 'cucina', 'cantina', 'scuderia', 'cappella'];
const RAGGIO_MONDO = 12000;  // m in linea d'aria (i consigli del contado guardano entro 8 km, events_veglia.js:205)
const VERSIONE_SIM = 2;
const RAGGIO_CONTADO = 480;  // [Ipotesi] minuti di cammino che chiunque accetta per farsi conoscere nel contado      // cambia la chiave della cache quando cambia ciò che il simulatore legge dal mondo

async function costruisciMondo(seme, g) {
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const { VERSIONE_GENERATORE } = await imp('carta.js');
  const chiave = Buffer.from(VERSIONE_GENERATORE).toString('base64').replace(/[^a-z0-9]/gi, '').slice(-24);
  const file = path.join(CACHE, `mondo-${seme}-${chiave}-v${VERSIONE_SIM}.json`);
  if (!SENZA_CACHE && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  globalThis.VIAGGIO ??= g.VIAGGIO;
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade, aggiungiTraghetti, precalcolaStrade }, { fiumiFini }, { aggiungiSiti, completaSiti, luoghiLungoStrade },
    { componenteViaggio, cercaPercorso }, { pianteVillaggi }] =
    await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'viaggio.js', 'villaggi.js'].map(imp));
  const t0 = Date.now();
  // Come tools/verifica_incarichi.js (mondi) e il Worker: carta, luoghi, siti, strade, traghetti, piante dei villaggi.
  const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
  aggiungiTraghetti(carta);
  precalcolaStrade(carta);
  luoghiLungoStrade(carta);          // come il Worker (lavoratore.js:303): casali, fienili, osterie lungo le strade
  pianteVillaggi(carta);
  const P = carta.luoghi.find((l) => l.partenza);
  const comp = (q) => componenteViaggio(carta, q.x, q.z), cP = comp(P);
  const va = (q) => cP >= 0 && comp(q) === cP;
  const biomaIn = (x, z) => { const c = Math.floor(x / carta.cella), r = Math.floor(z / carta.cella);
    return carta.bioma ? carta.bioma[Math.max(0, Math.min(carta.rows - 1, r)) * carta.cols + Math.max(0, Math.min(carta.cols - 1, c))] : 1; };
  const nodi = [{ id: 'l' + P.id, x: P.x, z: P.z, partenza: true, sito: null, classe: P.classe,
    edifici: [...EDIFICI_CLASSE[P.classe] ?? EDIFICI_CLASSE.casata, ...EDIFICI_ROCCA] }];
  const dist = (q) => Math.hypot(q.x - P.x, q.z - P.z);
  const conLavoro = (ed) => ed.some((t) => LAVORI.some((L) => L.tipi.includes(t)));
  for (const s of carta.siti) {
    if (!['villaggio', 'ovile', 'mulino'].includes(s.tipo) || dist(s) > RAGGIO_MONDO || !va(s)) continue;
    // Porte dei siti come Incarichi.serviziSito (js/incarichi.js:288): ovile → stalla, mulino → mulino, villaggio → lotti.
    const ed = s.tipo === 'ovile' ? ['stalla'] : s.tipo === 'mulino' ? ['mulino']
      : [...new Set([...(s.pianta?.lotti ?? []).filter((l) => l.tipo).map((l) => l.tipo), ...((s.pianta?.lotti ?? []).some((l) => l.casa) ? ['casa'] : [])])];
    if (!conLavoro(ed)) continue;
    nodi.push({ id: 's' + s.id, sid: s.id, x: s.x, z: s.z, sito: s.tipo, dimensione: s.dimensione ?? null, edifici: ed });
  }
  for (const l of carta.luoghi) {
    if (l.partenza || (l.tipo !== 'rocca' && l.tipo !== 'citta') || dist(l) > RAGGIO_MONDO || !va(l)) continue;
    nodi.push({ id: 'l' + l.id, x: l.x, z: l.z, sito: null, classe: l.tipo === 'citta' ? 'citta' : l.classe,
      edifici: [...EDIFICI_CLASSE[l.tipo === 'citta' ? 'citta' : l.classe] ?? EDIFICI_CLASSE.minore, 'cucina', 'cantina'] });
  }
  // Siti delle tappe degli incarichi della Veglia: come trovaSito del motore (main.js:2716), dal borgo di partenza.
  const sitiInc = {};
  for (const def of Object.values(g.Incarichi.catalogo)) {
    if (def.fase !== 'veglia') continue;
    for (const t of Object.values(def.tappe)) {
      if (!t.dove.sito) continue;
      const k = t.dove.sito.join(',') + '|' + t.dove.entro;
      const s = g.Incarichi.sitoVicino(carta.siti, t.dove.sito, t.dove.entro, P, va);
      if (!s) { sitiInc[k] = null; continue; }
      let i = nodi.findIndex((n) => n.sid === s.id);
      if (i < 0) { nodi.push({ id: 's' + s.id, sid: s.id, x: s.x, z: s.z, sito: s.tipo, edifici: [] }); i = nodi.length - 1; }
      sitiInc[k] = { id: s.id, x: s.x, z: s.z, tipo: s.tipo, nodo: i };
    }
  }
  for (const n of nodi) { n.bioma = biomaIn(n.x, n.z); n.d = Math.round(dist(n)); }
  // Rotte a piedi fra tutti i nodi (cercaPercorso, js/mondo/viaggio.js:352): tempo (Passi → minuti), Forza a corsetta,
  // metri, metri su strada; il bioma a metà strada per gli incontri.
  const rotte = {};
  for (let i = 0; i < nodi.length; i++) for (let j = 0; j < nodi.length; j++) {
    if (i === j) continue;
    const r = cercaPercorso(carta, nodi[i], nodi[j], { viaggio: g.VIAGGIO });
    if (!r) continue;
    rotte[i + '|' + j] = { min: Math.round(r.passi * 180), forza: +r.forza.toFixed(2), metri: Math.round(r.metri), strada: Math.round(r.metriStrada),
      bioma: biomaIn((nodi[i].x + nodi[j].x) / 2, (nodi[i].z + nodi[j].z) / 2) };
  }
  const mondo = { seme, versione: VERSIONE_GENERATORE, nodi, rotte, sitiInc, ms: Date.now() - t0 };
  try { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file, JSON.stringify(mondo)); } catch { /* niente cache: si rifà */ }
  return mondo;
}

// ─── Lavori a giornata alle porte (js/data/events_veglia.js) ────────────────────────────────────────────────────────
// tipi d'edificio → evento e scelta (prefisso del testo dell'opzione). Paga, ore e Forza si leggono dagli effetti veri.
const LAVORI = [
  { tipi: ['stalla', 'scuderia'], ev: (n) => (n.sito === 'ovile' ? 'veglia.ovile' : 'veglia.stalla'), pref: (n) => (n.sito === 'ovile' ? 'Badare' : 'Strigliare') },
  { tipi: ['taverna'], ev: () => 'veglia.taverna', pref: () => 'Servire' },
  { tipi: ['fabbro'], ev: () => 'veglia.mercato', pref: () => 'Tirare il mantice', edificio: 'fabbro' },
  { tipi: ['pozzo', 'cucina', 'cantina'], ev: () => 'veglia.commissioni', pref: () => 'Sbrigare' },
  { tipi: ['chiesa', 'cappella'], ev: () => 'veglia.cappella', pref: () => 'Lavorare nei campi', sito: 'villaggio' },
  { tipi: ['casa'], ev: () => 'veglia.casa', pref: () => 'Dare una mano' },
  { tipi: ['mulino'], ev: () => 'veglia.mulino', pref: () => 'Portare sacchi' },
];

// ─── Profili di gioco ────────────────────────────────────────────────────────────────────────────────────────────────
// [Ipotesi] tutti: sonno, cibo, raggio dei viaggi, incarichi, riserva d'oro prima di una lezione, soglia della cura.
// raggio: minuti di cammino massimi per andare a lavorare; costoOra: quanto «vale» un'ora di cammino nella scelta della meta.
const PROFILI = {
  prudente: { sonno: 'taverna', raggio: 90, costoOra: 1.2, incarichi: 'vicini', maxAperti: 1, riserva: 3, cura: 50, coltello: false,
    caccia: 'giorno', coraggio: false, bonusContado: 4, carne: false },
  risparmiatore: { sonno: 'gratis', raggio: 240, costoOra: 0.4, incarichi: 'no', maxAperti: 0, riserva: 0, cura: 30, coltello: false,
    caccia: 'giorno', coraggio: false, bonusContado: 6, carne: false },
  avventuroso: { sonno: 'taverna', raggio: 180, costoOra: 0.6, incarichi: 'tutti', maxAperti: 3, riserva: 2, cura: 60, coltello: true,
    caccia: 'sera', coraggio: true, bonusContado: 5, carne: true },
  misto: { sonno: 'misto', raggio: 150, costoOra: 0.7, incarichi: 'vicini', maxAperti: 2, riserva: 1, cura: 40, coltello: true,
    caccia: 'giorno', coraggio: false, bonusContado: 6, carne: false },
  // Vagare (cardine, 14/12/2026): come «misto», ma ogni giorno trova per strada tutto l'oro che il tetto permette
  // (Events.TETTO_VAGARE.veglia: piccoli luoghi e imprevisti), senza contare il tempo perso a cercarlo: il caso peggiore.
  vagabondo: { sonno: 'misto', raggio: 150, costoOra: 0.7, incarichi: 'vicini', maxAperti: 2, riserva: 1, cura: 40, coltello: true,
    caccia: 'giorno', coraggio: false, bonusContado: 6, carne: false, vagare: 'tetto' },
};

// ─── RNG con seme (mulberry32, come config.js:110) ──────────────────────────────────────────────────────────────────
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ─── Una partita ─────────────────────────────────────────────────────────────────────────────────────────────────────
const VOCI_ENTRATE = ['lavori nel borgo', 'lavori nel contado', 'incarichi', 'bottino'];
const VOCI_USCITE = ['sonno', 'cibo', 'lezioni', 'cure', 'acquisti', 'perdite', 'incarichi'];

function giocaPartita(g, mondo, nomeProfilo, rng, log = null) {
  const { Knight: K, Calendar, Events, Incarichi, Combat, Items, V } = g;
  const prof = PROFILI[nomeProfilo];
  const nodi = mondo.nodi;
  const P = 0;
  const say = log || (() => {});
  // Inizio della Storia (main.js:454-455, knight.js:100-144): garzone, 3 oro, un pane, Prima del giorno 0.
  K.init('Sim'); Calendar.init(); Incarichi.reset(); Events.reset();
  Incarichi.rng = rng;
  if (g.leve.oroIniziale !== undefined) K.oro = g.leve.oroIniziale;
  let qui = P, stato = 'in borgo', investitura = null, svenimenti = 0, incontri = 0, scontri = 0, passi = 0;
  const entrate = Object.fromEntries(VOCI_ENTRATE.map((v) => [v, 0])), uscite = Object.fromEntries(VOCI_USCITE.map((v) => [v, 0]));
  const perGiorno = [];      // { oro, forzaMattino, forzaSera, saluteSera, contado, lezioni, prima }
  let forzaMattino = K.forza.cur, giornoReg = 0, ultimaCaccia = -1, cacceOggi = 0;

  const giorno = () => Math.floor((Calendar.passiTotali + Calendar.frazione) / g.CALENDAR.PASSI_PER_GIORNO);   // main.js:1253
  const indice = () => Calendar.indiceNelGiorno();
  const oraTxt = () => { const o = Calendar.oraDelGiorno(); return `G${giorno() + 1} ${String(Math.floor(o)).padStart(2, '0')}:${o % 1 >= 0.5 ? '30' : '00'}`; };
  const conta = (voceE, voceU, fn) => { const o = K.oro; const r = fn(); const d = K.oro - o;
    if (d > 0) entrate[voceE] += d; else if (d < 0) uscite[voceU] -= d; return r; };
  const luogoDi = (i) => { const n = nodi[i]; return { id: n.id, x: n.x, z: n.z, partenza: !!n.partenza, sito: n.sito, tipo: n.sito ? n.sito : 'borgo', dalPartenza: n.d }; };
  const ha = (i, tipi) => nodi[i].edifici.some((t) => tipi.includes(t));

  // Dormire fino a Prima con i bonus del letto: main.js:1152-1166 (dormiNelBorgo).
  let forzaSera = K.forza.cur;
  const dormi = ({ forza = 0, salute = 0 }) => {
    forzaSera = K.forza.cur;
    const prima = K.forza.cur;
    const p = Calendar.avanzaFinoA(0);
    K.riposaPassi(p);
    K.forza.cur = Math.min(K.forza.max, K.forza.cur + forza);
    K.salute.cur = Math.min(K.salute.max, K.salute.cur + salute);
    Events.tickDeadlines();
    const pasti = K.controllaPasti(giorno());          // main.js:1253-1257 (controllaGiornata)
    if (pasti.digiuno) K.forza.cur = prima;            // a stomaco vuoto il sonno non ristora (main.js:1160)
    return '';
  };
  // Il pasto del giorno sul posto: main.js, mangiaSulPosto (la Forza la dà chi chiama: VEGLIA_FORZA_PASTO).
  const mangia = (forza = 0) => { K.ultimoPasto = Math.max(K.ultimoPasto, giorno()); K.digiunoGiorni = 0;
    K.forza.cur = Math.min(K.forza.max, K.forza.cur + forza); return ''; };
  const ctxPorta = (i, edificio) => Events._ctx({ luogo: luogoDi(i), edificio, casata: 'la casata', dormi, mangia, notizia: () => {} });
  const testoDi = (t, ctx) => (typeof t === 'function' ? t(ctx) : t);
  // Un'opzione di un evento di porta, se si può scegliere adesso (condition, aperto, mostra, prereq come main.js mostraEvento).
  const opzione = (evId, pref, i, edificio) => {
    const ev = Events.getById(evId), ctx = ctxPorta(i, edificio);
    if (!ev || (ev.condition && !ev.condition(ctx))) return null;
    const o = ev.options.find((x) => String(testoDi(x.text, ctx)).startsWith(pref));
    if (!o || (o.mostra && !o.mostra(ctx))) return null;
    if (ev.aperto && !ev.aperto(ctx) && !o.anchiChiuso) return null;
    if (o.prereq && !o.prereq(ctx)) return null;
    return { o, ctx };
  };
  const PORTA_MIN = 10;   // [Ipotesi] minuti di gioco da una porta all'altra nello stesso luogo (~1 minuto reale di corsetta)
  const scegli = (evId, pref, i, edificio, voceE, voceU) => {
    const x = opzione(evId, pref, i, edificio);
    if (!x) return false;
    Calendar.avanzaMinuti(PORTA_MIN);
    conta(voceE, voceU, () => Events.applyEffects(x.o.effects, { luogo: x.ctx.luogo, edificio, casata: 'la casata', dormi, mangia, notizia: () => {} }));
    return true;
  };
  // Lavori possibili in un luogo, con i numeri veri degli effetti (oro, Forza, minuti).
  const lavoriDi = (i) => {
    const n = nodi[i], out = [];
    for (const L of LAVORI) {
      if (!ha(i, L.tipi) || (L.sito && n.sito !== L.sito)) continue;
      const ev = Events.getById(L.ev(n)), ctx = ctxPorta(i, L.edificio);
      const o = ev.options.find((x) => String(testoDi(x.text, ctx)).startsWith(L.pref(n)));
      if (!o || (o.mostra && !o.mostra(ctx))) continue;
      const e = o.effects.filter((x) => typeof x === 'object');
      const oro = (e.find((x) => x.type === 'oro')?.delta ?? 0), min = e.find((x) => x.type === 'tempo')?.minuti ?? 0;
      out.push({ L, ev: L.ev(n), pref: L.pref(n), edificio: L.edificio, oro, min, possibile: !!opzione(L.ev(n), L.pref(n), i, L.edificio) });
    }
    return out;
  };

  // Scontro col motore vero, come main.js combatti (3054-3128) + applicaConCombattimenti (3713-3730) + dopoLoScontro (3130).
  const scontro = (enemy, slancio = 0, terrain = 1) => {
    scontri++;
    const st = Combat.start({ enemy, terrain, knight: K });
    st.slancio = slancio;
    let guardia = 100;
    while (!st.finito && guardia-- > 0) Combat.step(st, 'continua');   // [Ipotesi] il giocatore combatte sempre fino in fondo
    const fine = Combat.esitoFinale(st.esito, { veglia: true });
    Combat.dopoScontro(st, fine);
    if (!K.primaSangue && Combat.valeBattaglia(st, fine)) { K.primaSangue = true; say(`${oraTxt()} prima battaglia (${st.enemy.nome}, ${fine})`); }
    else say(`${oraTxt()} scontro con ${st.enemy.nome}: ${fine}`);
    return fine;
  };
  const sviene = () => {
    svenimenti++;
    const prima = K.oro;
    Combat.svieni(K);                                   // combat.js: 6 ore, Salute almeno 40, perso SVENIMENTO.oroPerso dell'oro
    const persi = prima - K.oro;
    uscite.perdite += persi;
    K.controllaPasti(giorno());
    qui = P;                                            // risveglio fuori dalla porta del borgo di partenza (main.js:3152)
    say(`${oraTxt()} svenuto: persi ${persi} oro, risveglio nel borgo`);
  };
  // Incontro con un animale (main.js apriIncontro): affrontarlo o sottrarsi (Combat.probSottrarsi; fallito: Slancio −1).
  const incontro = (bioma) => {
    const e = Combat.pescaIncontro({ bioma, momento: Combat.momento(indice()), veglia: true, primaSangue: K.primaSangue, rnd: rng });
    if (!e) return 'niente';
    incontri++;
    const combatte = prof.coraggio || (!K.primaSangue && K.salute.cur >= 35);
    let sl = 0;
    if (!combatte) { if (rng() < Combat.probSottrarsi(e)) return 'evitato'; sl = -1; }
    const o0 = K.oro;
    const fine = scontro(e.id, sl, bioma);
    if (K.oro > o0) entrate.bottino += K.oro - o0;
    if (fine === 'svenuto') { sviene(); return 'svenuto'; }
    return fine;
  };

  // Cammino fra due nodi, a pezzi di 500 m: corsetta finché c'è Forza (consumaForzaMetri, knight.js:430), poi camminata
  // (Forza 0: solo camminata, main.js:6247; 1,5 m/s contro 4,5: tempo ×3, recupero di un terzo, main.js:7026).
  // Incontri: Combat.probIncontro su strada e fuori (combat.js:477), bioma a metà rotta. Un tappa «fuori» d'incarico
  // aperta si gioca lungo la via quando si è oltre la sua distanza dal borgo [Ipotesi: c'è sempre un guado per la lettera].
  const cammina = (j) => {
    const r = mondo.rotte[qui + '|' + j];
    if (!r) return false;
    const pezzi = Math.max(1, Math.ceil(r.metri / 500)), da = nodi[qui], a = nodi[j];
    const quotaStrada = r.metri ? r.strada / r.metri : 0;
    say(`${oraTxt()} cammino ${nodi[qui].id}→${nodi[j].id} (${(r.metri / 1000).toFixed(1)} km, ${r.min} min, Forza ${K.forza.cur.toFixed(0)})`);
    let fatto = 0;
    for (let k = 0; k < pezzi; k++) {
      const min = r.min / pezzi, f = r.forza * K.forza.max / 100 / pezzi;
      if (K.forza.cur >= f) { K.forza.cur -= f; Calendar.avanzaMinuti(min); }
      else { const q = K.forza.cur / f; K.forza.cur = 0; const m = min * q + min * (1 - q) * 3; Calendar.avanzaMinuti(m);
        K.riposaPassi(min * (1 - q) * 3 / 180 * g.VIAGGIO.RECUPERO_CAMMINATA); }
      fatto += r.metri / pezzi;
      const mom = Combat.momento(indice());
      const p = quotaStrada * Combat.probIncontro(r.metri / pezzi, { momento: mom, suStrada: true })
        + (1 - quotaStrada) * Combat.probIncontro(r.metri / pezzi, { momento: mom, suStrada: false });
      if (rng() < p && incontro(r.bioma) === 'svenuto') return 'svenuto';
      // Tappe «fuori» lungo la via (Incarichi.tappaQui, js/incarichi.js:530): oltre `oltre` m dall'origine, all'ora giusta.
      const t = fatto / r.metri, x = da.x + (a.x - da.x) * t, z = da.z + (a.z - da.z) * t;
      for (const ist of [...Incarichi.attivi]) for (const tid of Incarichi.tappeAttive(ist)) {
        const tp = Incarichi.tappa(ist, tid);
        if (!tp.dove.fuori || !Incarichi.oraVa(tp.ore) || Math.hypot(x - ist.origine.x, z - ist.origine.z) <= (tp.dove.oltre || 400)) continue;
        if (giocaTappa(ist, tid, null, r.bioma) === 'svenuto') return 'svenuto';
      }
    }
    qui = j;
    return true;
  };
  // Un giro fuori strada di `metri` (andata e ritorno) dal nodo attuale: caccia alla prima battaglia o tappa «fuori».
  const giroFuori = (metri, cerca = null) => {
    const n = nodi[qui], fuori = 1.3;                    // VIAGGIO_CARTA.fuoriStrada in pianura (viaggio.js:21) [Ipotesi: pianura]
    const pezzi = Math.ceil(metri / 500);
    for (let k = 0; k < pezzi; k++) {
      const m = metri / pezzi, eq = m * fuori;
      Calendar.avanzaMinuti(eq / g.VIAGGIO.METRI_PER_PASSO * 180);
      K.forza.cur = Math.max(0, K.forza.cur - eq * K.forza.max / g.VIAGGIO.METRI_PER_FORZA_PIENA);
      if (rng() < Combat.probIncontro(m, { momento: Combat.momento(indice()), suStrada: false })) { const e = incontro(n.bioma); if (e === 'svenuto') return e; if (e !== 'niente' && cerca === 'scontro') return e; }
      if (cerca === 'fuori' && k === Math.floor(pezzi / 2)) {
        for (const ist of [...Incarichi.attivi]) for (const tid of Incarichi.tappeAttive(ist)) {
          const tp = Incarichi.tappa(ist, tid);
          if (tp.dove.fuori && Incarichi.oraVa(tp.ore) && giocaTappa(ist, tid, null, n.bioma) === 'svenuto') return 'svenuto';
        }
      }
    }
    return 'fatto';
  };
  const attendi = (fino) => {                           // attendere da fermi (Forza come il riposo, main.js:7024)
    let guardia = 0;
    while (indice() !== fino && guardia++ < 40) { Calendar.avanzaMinuti(30); K.riposaPassi(1 / 6); }
  };

  // ─── Incarichi (motore vero: js/incarichi.js) ─────────────────────────────────────────────────────────────────────
  const ctxInc = (i) => Events._ctx({ storia: true, luogo: i == null ? luogoDi(P) : luogoDi(i), raggiungibile: () => true,
    partenza: { x: nodi[P].x, z: nodi[P].z }, casataDi: () => null, rivaleDi: () => null, nomeCasata: () => 'la casata',
    trovaSito: (tipi, entro) => mondo.sitiInc[tipi.join(',') + '|' + entro] ?? null, dormi, mangia, notizia: () => {} });
  const disonesta = (s) => (s.effects || []).some((e) => e && e.type === 'onore' && e.delta < 0) || (s.ricompensa && s.ricompensa.onore < 0)
    || s.vai === 'fallito' || (s.caso || []).some((c) => c.ricompensa && c.ricompensa.onore < 0);
  // Scelta della tappa [Ipotesi]: mai disonesta; lo scontro se manca la prima battaglia o per il profilo coraggioso.
  const sceltaTappa = (lista) => {
    let best = null, bv = -Infinity;
    for (const s of lista) {
      let v = 0;
      if (disonesta(s)) v -= 100;
      if (s.combat) v += (!K.primaSangue || prof.coraggio) ? 5 : -3;
      if (s.ricompensa && s.ricompensa.oro) v += s.ricompensa.oro;
      if (s.ricompensa && !s.ricompensa.oro && s.ricompensa.onore > 0) v -= 2;     // rifiutare la paga: non per chi conta l'oro
      if (v > bv) { bv = v; best = s; }
    }
    return best;
  };
  function giocaTappa(ist, tid, i, bioma = nodi[qui].bioma) {
    for (let giro = 0; giro < 12 && Incarichi.attivi.includes(ist); giro++) {
      const ctx = ctxInc(i ?? qui);
      const lista = Incarichi.scelte(ist, tid, ctx).filter((e) => e.disponibile && !Incarichi.ferma(e.scelta)).map((e) => e.scelta);
      if (!lista.length) return 'ferma';
      const s = sceltaTappa(lista), coda = [];
      const o0 = K.oro;
      say(`${oraTxt()} incarico ${ist.id}, tappa ${tid}: «${s.text}»`);
      Events.applyEffects(Incarichi.effettiDi(ist, tid, s), { ...ctx, combatti: (eff) => coda.push(eff) });
      let esito = null;
      for (const eff of coda) {
        esito = scontro(eff.enemy, eff.slancio ?? 0, bioma);
        const ramo = Events.ramoCombattimento(eff, esito === 'svenuto' ? 'sconfitta' : esito);
        if (ramo) Events.applyEffects(ramo, ctx);
      }
      const d = K.oro - o0;
      if (d > 0) entrate.incarichi += d; else if (d < 0) uscite.incarichi -= d;
      if (esito === 'svenuto') { sviene(); return 'svenuto'; }
      const q = Incarichi.segueSubito(ist);
      if (!q) return 'fatta';
      tid = q;
    }
    return 'fatta';
  }
  const offerte = () => {
    if (prof.incarichi === 'no' || qui !== P || Incarichi.attivi.length >= prof.maxAperti) return;
    const ctx = ctxInc(P);
    for (const ruolo of Incarichi.RUOLI_PORTA) for (const def of Incarichi.offerteAllaPorta(ruolo, ctx)) {
      if (Incarichi.attivi.length >= prof.maxAperti) return;
      if (prof.incarichi === 'vicini') {
        const tappe = Object.values(def.tappe);
        if ((def.rischio || 1) > 2 || tappe.some((t) => t.ore === 'notte')) continue;
        const lontano = tappe.some((t) => { const s = t.dove.sito && mondo.sitiInc[t.dove.sito.join(',') + '|' + t.dove.entro];
          return s && (mondo.rotte[P + '|' + s.nodo]?.min ?? 1e9) > prof.raggio; });
        if (lontano) continue;
      }
      if (Incarichi.accetta(def.id, ctx)) say(`${oraTxt()} accetta l'incarico ${def.id}`);
    }
  };
  // Tappe giocabili qui e adesso (porta nel borgo di partenza, sito dove si è).
  const tappaQui = () => {
    for (const ist of Incarichi.attivi) {
      const q = Incarichi.segueSubito(ist);
      if (q) return { ist, tid: q };
      for (const tid of Incarichi.tappeAttive(ist)) {
        const t = Incarichi.tappa(ist, tid);
        if (!Incarichi.oraVa(t.ore)) continue;
        if (t.dove.porta && qui === P) return { ist, tid };
        if (t.dove.sito && ist.legami[tid] && mondo.sitiInc[t.dove.sito.join(',') + '|' + t.dove.entro]?.nodo === qui) return { ist, tid };
      }
    }
    return null;
  };
  // Dove porta un incarico: nodo del sito, il borgo per le porte, 'fuori' per un giro.
  const metaIncarichi = () => {
    for (const ist of Incarichi.attivi) for (const tid of Incarichi.tappeAttive(ist)) {
      const t = Incarichi.tappa(ist, tid);
      if (t.dove.sito) { const s = mondo.sitiInc[t.dove.sito.join(',') + '|' + t.dove.entro]; if (s) return { nodo: s.nodo, ore: t.ore }; }
      if (t.dove.porta) return { nodo: P, ore: t.ore };
      if (t.dove.fuori) return { fuori: t.dove.oltre || 400, ore: t.ore };
    }
    return null;
  };

  // ─── Scelte della giornata ───────────────────────────────────────────────────────────────────────────────────────
  const arrivoUtile = (min) => {                        // si arriva in tempo per cominciare un lavoro (entro Nona)?
    const t = Calendar.passiTotali + Calendar.frazione, t2 = t + min / 180;
    return Math.floor(t2 / 8) === Math.floor(t / 8) && (Math.floor(t2) % 8) <= 3;
  };
  const oreRimaste = (min) => { const t = Calendar.passiTotali + Calendar.frazione + min / 180; return Math.max(0, (Math.floor(t / 8) * 8 + 4 - t) * 3); };
  const valoreNodo = (j, min) => {
    let v = 0, ore = oreRimaste(min);
    const lav = lavoriDi(j).filter((l) => l.possibile).sort((a, b) => b.oro / b.min - a.oro / a.min);
    for (const l of lav) { if (ore <= 0) break; v += l.oro; ore -= l.min / 60; }
    if (lav.length && !nodi[j].partenza && !K.contado.includes(nodi[j].id) && K.contado.length < V.contado) v += prof.bonusContado;
    if (nodi[j].partenza) {
      if (K.addestramento < V.lezioni && K.oro >= V.prezzoLezione + prof.riserva && K.forza.cur >= 15) v += 3;
      if (g.vegliaMancaInvestitura(K).length === 0) v += 100;
    }
    const m = metaIncarichi();
    if (m && m.nodo === j) v += 4;
    return v;
  };
  const idLavoro = (l) => ({ 'veglia.stalla': 'stalla', 'veglia.ovile': 'gregge', 'veglia.taverna': 'taverna', 'veglia.mercato': 'mantice',
    'veglia.commissioni': 'commissioni', 'veglia.cappella': 'pieve', 'veglia.casa': 'campi', 'veglia.mulino': 'sacchi' })[l.ev];
  const scegliMeta = () => {
    let best = null, bv = 0;
    for (let j = 0; j < nodi.length; j++) {
      if (j === qui) continue;
      const r = mondo.rotte[qui + '|' + j];
      if (!r || r.min > prof.raggio || !arrivoUtile(r.min)) continue;
      const lento = K.forza.cur < r.forza * K.forza.max / 100 ? 2 : 1;
      const v = valoreNodo(j, r.min * lento) - r.min / 60 * prof.costoOra * lento;
      if (v > bv) { bv = v; best = j; }
    }
    return best;
  };
  const pastoInZaino = () => K.zaino.some((n) => Items.catalog[n] && Items.catalog[n].pasto);
  const compra = (nome, voce) => conta('bottino', voce, () => { const r = K.compra(nome); if (r.ok) Calendar.avanzaMinuti(15); return r.ok; });  // main.js:1302

  // La sera: mangiare, scorte, dormire (secondo il profilo).
  const sera = () => {
    if (indice() < 4) attendi(4);                       // il letto e il fienile si prendono da Vespri (events_veglia.js:42)
    const oggi = giorno();
    if (K.ultimoPasto < oggi) {
      if (ha(qui, ['taverna']) && indice() <= 4) {
        if (prof.carne && K.forza.cur < 60 && K.oro >= 2 + 2 && compra('Carne secca e mele', 'cibo')) {
          const i = K.zaino.lastIndexOf('Carne secca e mele'); if (i >= 0) K.usa(i, oggi);
        } else scegli('veglia.taverna', 'Mangiare', qui, undefined, 'bottino', 'cibo');
      }
    }
    // Un pane di scorta per i giorni fuori, se c'è chi lo vende (oste fino a Vespri) e avanza qualcosa.
    if (!pastoInZaino() && ha(qui, ['taverna']) && indice() <= 4 && K.oro >= 1 + (prof.sonno === 'taverna' ? 2 : 0) + prof.riserva) compra('Pane e formaggio', 'cibo');
    forzaSera = K.forza.cur;
    const salSera = K.salute.cur;
    // Sonno.
    const letto = () => ha(qui, ['taverna']) && scegli('veglia.taverna', 'Un letto', qui, undefined, 'bottino', 'sonno');
    const fienile = () => ha(qui, ['stalla', 'scuderia']) && (nodi[qui].partenza || K.oro >= 1)
      && scegli(nodi[qui].sito === 'ovile' ? 'veglia.ovile' : 'veglia.stalla', 'Dormire nel fienile', qui, undefined, 'bottino', 'sonno');
    const tetto = () => ha(qui, ['chiesa', 'cappella']) && nodi[qui].sito === 'villaggio' && scegli('veglia.cappella', 'Chiedere al prete', qui, undefined, 'bottino', 'sonno');
    const aperto = () => {                               // all'aperto accanto al luogo: main.js:906 (niente incontri vicino ai luoghi)
      forzaSera = K.forza.cur;
      const prima = K.forza.cur, p = Calendar.avanzaFinoA(0);
      K.riposaPassi(p);
      const pasti = K.controllaPasti(giorno());
      if (pasti.digiuno) K.forza.cur = prima;
      K.notteAllAperto({ fuoco: false, freddo: [4, 7, 8, 10, 11].includes(nodi[qui].bioma) });   // main.js:681 FUOCO.freddi
      return true;
    };
    const versoCasa = (max) => { const r = mondo.rotte[qui + '|' + P]; return qui !== P && r && r.min <= max ? cammina(P) : false; };
    let fatto = false;
    if (prof.sonno === 'taverna') {
      fatto = letto();
      if (!fatto && qui !== P) {                         // un letto più in là, se la taverna è vicina
        let tj = null, tm = 1e9;
        for (let j = 0; j < nodi.length; j++) { const r = mondo.rotte[qui + '|' + j]; if (j !== qui && ha(j, ['taverna']) && r && r.min < tm) { tm = r.min; tj = j; } }
        if (tj != null && tm <= 150) { const c = cammina(tj); if (c === 'svenuto') return sera(); fatto = letto(); }
      }
      if (!fatto) fatto = fienile() || tetto() || aperto();
    } else if (prof.sonno === 'gratis') {
      if (qui !== P) { const c = versoCasa(120); if (c === 'svenuto') return sera(); }
      fatto = (qui === P && fienile()) || aperto();
    } else {                                             // misto
      if (qui !== P) { const c = versoCasa(90); if (c === 'svenuto') return sera(); }
      fatto = (qui === P && fienile()) || (K.oro >= 3 && (tetto() || fienile())) || (K.oro >= 5 && letto()) || aperto();
    }
    return salSera;
  };

  // ─── Ciclo della partita ─────────────────────────────────────────────────────────────────────────────────────────
  let salSera = K.salute.cur;
  for (let guardia = 0; guardia < 4000; guardia++) {
    passi++;
    const d = giorno();
    while (giornoReg < d) {                            // registro dei giorni finiti (all'alba del giorno dopo)
      perGiorno.push({ oro: K.oro, forzaMattino, forzaSera, saluteSera: salSera, contado: K.contado.length, lezioni: K.addestramento, prima: K.primaSangue });
      giornoReg++;
      // L'oro trovato vagando nel giorno finito (profilo vagabondo, o --vagare N per tutti): al più il tetto della Veglia.
      const vg = prof.vagare === 'tetto' ? Events.TETTO_VAGARE.veglia : (g.leve.vagare ?? 0);
      if (vg > 0) { K.oro += vg; entrate.bottino += vg; }
      forzaMattino = K.forza.cur; cacceOggi = 0;
    }
    if (d >= GIORNI || investitura) break;
    Incarichi.tick(ctxInc(qui));
    // Investitura: requisiti veri (vegliaMancaInvestitura, events_veglia.js:95), alla cappella aperta fino a Vespri.
    if (qui === P && indice() <= 4 && g.vegliaMancaInvestitura(K).length === 0) {
      investitura = { giorno: d + 1, oroPrima: K.oro };
      K.oro -= V.soglia;
      say(`${oraTxt()} INVESTITURA (oro ${investitura.oroPrima})`);
      break;
    }
    offerte();
    const tq = prof.incarichi !== 'no' && tappaQui();
    if (tq) { giocaTappa(tq.ist, tq.tid, qui); continue; }
    const giornoPieno = indice() <= 3;
    if (giornoPieno) {
      // Cure (guaritore, events_veglia.js:525) sotto la soglia del profilo.
      if (K.salute.cur < prof.cura && ha(qui, ['guaritore', 'infermeria']) && K.oro >= 2
        && scegli('veglia.guaritore', 'Farti medicare', qui, undefined, 'bottino', 'cure')) continue;
      // Lezioni del maestro d'armi (events_veglia.js:468): con una riserva d'oro per la sera.
      if (qui === P && K.addestramento < V.lezioni && K.oro >= V.prezzoLezione + prof.riserva && K.forza.cur >= 15
        && scegli('veglia.saladarmi', 'Allenarti', P, undefined, 'bottino', 'lezioni')) { say(`${oraTxt()} lezione ${K.addestramento}`); continue; }
      // Fatto il contado, a casa: lezioni, lavoro del borgo e investitura sono lì [Ipotesi: il giocatore sa cosa gli manca].
      if (qui !== P && K.contado.length >= V.contado && mondo.rotte[qui + '|' + P]) { cammina(P); continue; }
      // Un coltello prima di cercare la prima battaglia (items.js:38).
      if (prof.coltello && !K.equip.arma && qui === P && K.oro >= 4 + prof.riserva + (K.addestramento < V.lezioni ? V.prezzoLezione : 0)
        && (K.addestramento >= V.lezioni - 1) && compra('Coltello da contadino', 'acquisti')) continue;
      // Il contado (requisito): al mattino, verso il luogo nuovo più conveniente (il lavoro del borgo resta per il ritorno).
      if (K.contado.length < V.contado && indice() <= 1 && !lavoriDi(qui).some((l) => l.possibile && !nodi[qui].partenza && !K.contado.includes(nodi[qui].id))) {
        // [Ipotesi] se nel raggio del profilo non c'è un luogo nuovo, da scudiero (o dal terzo giorno) si va anche lontano.
        const raggio = K.addestramento >= V.lezioni || giorno() >= 2 ? Math.max(prof.raggio, RAGGIO_CONTADO) : prof.raggio;
        let best = null, bv = -Infinity;
        for (let j = 0; j < nodi.length; j++) {
          const r = mondo.rotte[qui + '|' + j];
          if (j === qui || nodi[j].partenza || K.contado.includes(nodi[j].id) || !r || r.min > raggio || !arrivoUtile(r.min)) continue;
          if (!lavoriDi(j).some((l) => l.possibile)) continue;
          const v = valoreNodo(j, r.min) - r.min / 60 * prof.costoOra;
          if (v > bv) { bv = v; best = j; }
        }
        if (best != null) { cammina(best); continue; }
      }
      // Una meta d'incarico (sito o borgo) o un giro fuori per una tappa «fuori» (di giorno).
      const m = prof.incarichi !== 'no' ? metaIncarichi() : null;
      if (m && m.nodo != null && m.nodo !== qui && (!m.ore || m.ore === 'giorno')) {
        const r = mondo.rotte[qui + '|' + m.nodo];
        if (r && r.min <= prof.raggio * 1.5 && arrivoUtile(r.min)) { cammina(m.nodo); continue; }
      }
      if (m && m.fuori && (!m.ore || m.ore === 'giorno') && K.forza.cur > 20 && (prof.incarichi === 'tutti' || indice() >= 2)) {
        giroFuori(2 * (m.fuori + 300), 'fuori'); continue;
      }
      // Il lavoro che rende di più qui, non ancora fatto oggi.
      const lav = lavoriDi(qui).filter((l) => l.possibile).sort((a, b) => b.oro / b.min - a.oro / a.min);
      if (lav.length) { const l = lav[0]; if (scegli(l.ev, l.pref, qui, l.edificio, nodi[qui].partenza ? 'lavori nel borgo' : 'lavori nel contado', 'acquisti')) {
        say(`${oraTxt()} lavoro ${idLavoro(l)} a ${nodi[qui].id} (oro ${K.oro}, Forza ${K.forza.cur.toFixed(0)})`); continue; } }
      const j = scegliMeta();
      if (j != null) { cammina(j); continue; }
      // Caccia alla prima battaglia, da scudieri: giri di 1 km fuori strada (Combat.INCONTRI).
      if (prof.caccia === 'giorno' && K.rango !== 'garzone' && !K.primaSangue && K.forza.cur >= 25 && K.salute.cur >= 50 && cacceOggi < 4) {
        cacceOggi++; giroFuori(1000, 'scontro'); continue;
      }
    }
    // Sera: incarichi della sera e della notte, caccia di sera, poi cibo e sonno.
    if (prof.incarichi !== 'no') {
      const m = metaIncarichi();
      if (m && (m.ore === 'sera' || m.ore === 'notte')) {
        if (m.nodo != null && m.nodo !== qui) { const r = mondo.rotte[qui + '|' + m.nodo]; if (r && r.min <= 180) { cammina(m.nodo); continue; } }
        if (m.nodo === qui || m.fuori) {
          attendi(m.ore === 'notte' ? 5 : 4);
          if (m.fuori) giroFuori(2 * (m.fuori + 300), 'fuori');
          else { const t = tappaQui(); if (t) giocaTappa(t.ist, t.tid, qui); }
          salSera = sera(); continue;
        }
      }
    }
    if (prof.caccia === 'sera' && K.rango !== 'garzone' && !K.primaSangue && K.forza.cur >= 25 && K.salute.cur >= 40 && ultimaCaccia !== d) {
      ultimaCaccia = d; if (indice() < 4) attendi(4); giroFuori(2000, 'scontro');
    }
    salSera = sera();
  }
  while (perGiorno.length < GIORNI) {                  // dopo l'investitura (o alla fine) i giorni restano come l'ultimo
    perGiorno.push({ oro: (investitura ? investitura.oroPrima : K.oro), forzaMattino: null, forzaSera: null, saluteSera: null,
      contado: K.contado.length, lezioni: K.addestramento, prima: K.primaSangue, dopo: !!investitura });
  }
  return { investitura, entrate, uscite, perGiorno, svenimenti, incontri, scontri, contado: K.contado.length, lezioni: K.addestramento,
    prima: K.primaSangue, oro: K.oro, manca: g.vegliaMancaInvestitura(K), passi };
}

// ─── Statistiche e stampa ────────────────────────────────────────────────────────────────────────────────────────────
const quantile = (a, q) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * q; const lo = Math.floor(i);
  return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo); };
const media = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const f0 = (x) => (Number.isFinite(x) ? x.toFixed(0) : '–'), f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '–');

function riassumi(ris) {
  const n = ris.length, giorni = ris.filter((r) => r.investitura).map((r) => r.investitura.giorno);
  const out = { n, investiti: giorni.length, entro10: ris.filter((r) => r.investitura && r.investitura.giorno <= 10).length,
    mediana: giorni.length ? quantile(giorni, 0.5) : NaN, p10: quantile(giorni, 0.1), p90: quantile(giorni, 0.9),
    // mediana sui giorni con chi non arriva contato come «oltre»: se metà non arriva, la mediana è «oltre»
    medianaTutti: (() => { const a = ris.map((r) => (r.investitura ? r.investitura.giorno : Infinity)); return quantile(a, 0.5); })(),
    entrate: {}, uscite: {}, giornate: [], svenimenti: media(ris.map((r) => r.svenimenti)), scontri: media(ris.map((r) => r.scontri)),
    mancano: {} };
  out.perSeme = {};
  for (const sm of new Set(ris.map((r) => r.seme))) {
    const q = ris.filter((r) => r.seme === sm);
    out.perSeme[sm] = { n: q.length, inv: q.filter((r) => r.investitura).length, mediana: quantile(q.map((r) => (r.investitura ? r.investitura.giorno : Infinity)), 0.5) };
  }
  for (const v of VOCI_ENTRATE) out.entrate[v] = media(ris.map((r) => r.entrate[v]));
  for (const v of VOCI_USCITE) out.uscite[v] = media(ris.map((r) => r.uscite[v]));
  for (const r of ris) if (!r.investitura) for (const m of r.manca) { const k = m.replace(/\d+ /, ''); out.mancano[k] = (out.mancano[k] || 0) + 1; }
  for (let d = 0; d < GIORNI; d++) {
    const g = ris.map((r) => r.perGiorno[d]);
    const vivi = g.filter((x) => !x.dopo);
    out.giornate.push({ oro: quantile(g.map((x) => x.oro), 0.5), p10: quantile(g.map((x) => x.oro), 0.1), p90: quantile(g.map((x) => x.oro), 0.9),
      forzaM: media(vivi.map((x) => x.forzaMattino).filter((x) => x != null)), forzaS: media(vivi.map((x) => x.forzaSera).filter((x) => x != null)),
      salute: media(vivi.map((x) => x.saluteSera).filter((x) => x != null)), investiti: ris.filter((r) => r.investitura && r.investitura.giorno <= d + 1).length / n,
      contado: media(g.map((x) => x.contado)), lezioni: media(g.map((x) => x.lezioni)), prima: g.filter((x) => x.prima).length / n });
  }
  return out;
}
function stampaProfilo(nome, s) {
  console.log(`\n## ${nome} — ${s.n} partite`);
  console.log(`Investitura: ${s.investiti}/${s.n} entro ${GIORNI} giorni, ${s.entro10}/${s.n} entro 10; giorno mediano ${f1(s.medianaTutti)}`
    + ` (fra chi arriva: ${f1(s.mediana)}, p10–p90 ${f1(s.p10)}–${f1(s.p90)}). Scontri ${f1(s.scontri)} a partita, svenimenti ${f1(s.svenimenti)}.`);
  console.log('Per seme (giorno mediano, investiti entro ' + GIORNI + '): ' + Object.entries(s.perSeme).map(([k, v]) => `${k}: ${f1(v.mediana)} (${v.inv}/${v.n})`).join(' · '));
  if (Object.keys(s.mancano).length) console.log('A chi non arriva manca: ' + Object.entries(s.mancano).map(([k, v]) => `${k} ${v}`).join(', '));
  console.log('giorno | oro fine giornata mediana (p10–p90) | Forza mattino / sera | Salute sera | contado | lezioni | prima batt. | investiti');
  s.giornate.forEach((x, d) => console.log(`${String(d + 1).padStart(6)} | ${f0(x.oro).padStart(4)} (${f0(x.p10)}–${f0(x.p90)})`.padEnd(46)
    + ` | ${f0(x.forzaM).padStart(3)} / ${f0(x.forzaS).padStart(3)} | ${f0(x.salute).padStart(3)} | ${f1(x.contado)} | ${f1(x.lezioni)} | ${f0(x.prima * 100)}% | ${f0(x.investiti * 100)}%`));
  console.log('Entrate medie per partita: ' + VOCI_ENTRATE.map((v) => `${v} ${f1(s.entrate[v])}`).join(' · '));
  console.log('Uscite medie per partita:  ' + VOCI_USCITE.map((v) => `${v} ${f1(s.uscite[v])}`).join(' · ') + ' (investitura esclusa)');
}

async function simula(leve, profili, mondi, { stampa = true } = {}) {
  const rngRef = { f: Math.random };
  const g = caricaGioco(leve, rngRef);
  g.leve = { ...leve };
  const tutti = {};
  for (const p of profili) {
    const ris = [];
    for (const m of mondi) for (let k = 0; k < PARTITE; k++) {
      const rng = mulberry32(m.seme * 1000 + k * 7919 + 17);
      rngRef.f = rng;
      ris.push({ ...giocaPartita(g, m, p, rng), seme: m.seme });
    }
    tutti[p] = { ris, s: riassumi(ris) };
    if (stampa) stampaProfilo(p, tutti[p].s);
  }
  return tutti;
}

(async () => {
  const leve = leveDaOpzioni();
  const profili = (arg('--profili') || Object.keys(PROFILI).join(',')).split(',');
  const g0 = caricaGioco({}, { f: Math.random });
  const mondi = [];
  for (const s of SEMI) {
    const t = Date.now();
    const m = await costruisciMondo(s, g0);
    mondi.push(m);
    const P = m.nodi[0], lav = m.nodi.filter((n, i) => i && n.edifici.length);
    const desc = lav.map((n) => { const r = m.rotte['0|' + m.nodi.indexOf(n)]; return `${n.sito || 'borgo ' + n.classe}${n.dimensione ? '/' + n.dimensione : ''} ${r ? r.min + "'" : '?'}`; });
    console.log(`seme ${s}: partenza ${P.classe}, ${lav.length} luoghi con lavoro entro ${RAGGIO_MONDO / 1000} km: ${desc.join(', ')} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  }
  if (TRACCIA) {
    const rngRef = { f: mulberry32(1) };
    const g = caricaGioco(leve, rngRef); g.leve = { ...leve };
    const r = giocaPartita(g, mondi[0], TRACCIA, rngRef.f, (t) => console.log('  ' + t));
    console.log(JSON.stringify({ investitura: r.investitura, oro: r.oro, manca: r.manca, entrate: r.entrate, uscite: r.uscite }));
    return;
  }
  if (argv.includes('--leve')) {
    const SCENARI = [
      ['oggi', {}],
      ['paga +1 a ogni lavoro', { paga: 1 }],
      ['letto in taverna 1 oro', { letto: 1 }],
      ['pasto e pane gratis', { pasto: 0 }],
      ['fatica dei lavori ×0,5', { fatica: 0.5 }],
      ['riposo 15 Forza/Passo', { riposo: 15 }],
      ['3 lezioni', { lezioni: 3 }],
      ['lezione 1 oro', { prezzoLezione: 1 }],
      ['soglia oro 20', { sogliaOro: 20 }],
      ['contado 2 luoghi', { contado: 2 }],
      ['proposta A: paga +1, letto 1', { paga: 1, letto: 1 }],
      ['proposta B: paga +1, soglia 20, lezione 1', { paga: 1, sogliaOro: 20, prezzoLezione: 1 }],
      ['proposta C: paga +1, letto 1, soglia 20, lezione 1', { paga: 1, letto: 1, sogliaOro: 20, prezzoLezione: 1 }],
    ];
    const righe = [];
    for (const [nome, L] of SCENARI) {
      const r = await simula({ ...leve, ...L }, profili, mondi, { stampa: false });
      const cel = profili.map((p) => { const s = r[p].s; return `${f1(s.medianaTutti)}g ${f0(s.entro10 / s.n * 100)}% oro5 ${f0(s.giornate[4].oro)}`; });
      righe.push([nome, ...cel]);
      console.log(`${nome.padEnd(46)} | ${cel.join(' | ')}`);
    }
    if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify({ profili, righe }, null, 1));
    return;
  }
  const r = await simula(leve, profili, mondi);
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(Object.fromEntries(Object.entries(r).map(([p, x]) => [p, x.s])), null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
