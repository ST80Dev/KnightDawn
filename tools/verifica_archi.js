#!/usr/bin/env node
// Knight Dawn — verifica di archi e titoli (js/archi.js, docs/ARCHI.md), in Node, senza browser.
//   node tools/verifica_archi.js            controlli completi (esce con 1 se qualcosa non va)
//   node tools/verifica_archi.js --storie   in più: i titoli di 5 profili di cavaliere su 20 semi, Diario per Diario
//
// 1. Gesta: gli scontri veri (Combat) entrano nel registro, col luogo; il parlamento riuscito conta.
// 2. Titoli: niente prima dell'investitura né sotto il minimo di gesta; nascono, il luogo è quello con più gesta; non
//    cambiano prima di 2 Diari né senza il 25 % in più; forme con casata e bestie; avviso quando cambiano.
// 3. Storie simulate (5 profili × 20 semi): vince la famiglia attesa, al più 3 cambi in 20 Diari.
// 4. Arco con un catalogo di prova (Campagna e Profezia): capitoli che si aprono alle condizioni, annuncio, esito da
//    Incarichi.chiusi, riprova dopo un fallimento, epilogo; scadenza della Profezia; menu («in preparazione»).
// 5. Ritiro: in Sandbox sì, ad arco in corso no, ad arco compiuto sì; dopo il ritiro nulla si muove.
// 6. Salvataggio: toJSON/fromJSON; salvataggi di prima → Sandbox e gesta vuote; blob completo di save.js.
// 7. Età: 14 anni all'inizio, 1 Luce = 1 anno, stagioni della vita e pesi degli incarichi, compleanni, fine naturale
//    fra 55 e 62 (mediana, deterministica). 8. Fama da 0 a 100: curva, quattro carriere simulate, albo di prima. 9. Più trame.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const SCRIPT = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
const STORIE = process.argv.includes('--storie');
const memoria = {};
const ctxVm = vm.createContext({ console, Math, JSON, Date, Set, Map, Object, Array,
  localStorage: { getItem: (k) => memoria[k] ?? null, setItem: (k, v) => { memoria[k] = String(v); }, removeItem: (k) => { delete memoria[k]; } } });
for (const f of SCRIPT) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctxVm, { filename: f });
const G = (expr) => vm.runInContext(expr, ctxVm);
const Archi = G('Archi'), ARCHI_DATI = G('ARCHI_DATI'), TITOLI = G('TITOLI'), Knight = G('Knight'), Calendar = G('Calendar');
const Combat = G('Combat'), Incarichi = G('Incarichi'), Save = G('Save'), Seguito = G('Seguito');

const errori = [];
let prove = 0;
const ok = (cond, msg) => { prove++; if (!cond) errori.push(msg); };
const D = Archi.REGOLE.giorniDiario;

function cavaliere({ via = 'ventura', onore = 0, rango = 'errante' } = {}) {
  Calendar.init(); Calendar.fineVeglia && Calendar.fineVeglia();
  Knight.init('Prova');
  Knight.rango = rango; Knight.via = via; Knight.onore = onore;
  Object.assign(Knight.equip, { arma: 'Spada da arme', armatura: 'Giaco di cuoio', scudo: 'Scudo di legno' });
  Incarichi.reset();
  Archi.reset('sandbox', 0);
}
/** Uno scontro finto nel registro: esito, tipo e categoria del nemico, luogo. */
const scontro = (esito, tipo = 'umano', categoria = 'bandito', luogo = 'Vorn', usate = []) =>
  Archi.registraScontro({ enemy: { tipo, categoria }, usate: new Set(usate) }, esito, luogo);
const ctx = (oggi, extra = {}) => ({ oggi, knight: Knight, nomeCasata: (id) => (id === 'c1' ? 'Casata dei Brenni' : null),
  nomeLuogo: (id) => ({ l1: 'Vorn', l2: 'Albareto', s3: 'Mulino Grosso' }[id] ?? null), ...extra });

// ─── 1. Gesta dagli scontri veri ───────────────────────────────────────────────
{
  cavaliere();
  Archi.dove = () => 'Rocca Brenna';
  for (let i = 0; i < 20; i++) {
    Knight.salute.cur = Knight.salute.max; Knight.forza.cur = Knight.forza.max;
    const st = Combat.start({ enemy: i % 2 ? 'banditi.viandante' : Object.values(G('Enemies').catalog).find(e => e.tipo === 'bestia').id, terrain: 1 });
    let g = 0; while (!st.finito && g++ < 60) Combat.step(st, 'continua');
  }
  const s = Archi.sintesi(ctx(0));
  ok(s.scontri >= 17 && s.scontri <= 20, `gli scontri veri nel registro (la morte no): ${s.scontri}`);
  const luoghi = Object.values(Archi.gesta.luoghi).flatMap(o => Object.keys(o));
  ok(!luoghi.length || luoghi.every(l => l === 'Rocca Brenna'), 'il luogo viene da Archi.dove');
  Archi.dove = null;
  cavaliere();
  scontro('vittoria', 'umano', 'bandito', 'Vorn', ['parlamento']);
  ok(Archi.gesta.parlamenti === 1, 'il parlamento riuscito conta');
}

// ─── 2. Regole dei titoli ─────────────────────────────────────────────────────
{
  // Prima dell'investitura: niente, nemmeno con molte gesta.
  cavaliere({ onore: -5 }); Knight.via = null;
  for (let i = 0; i < 10; i++) scontro('vittoria');
  Archi.gesta.onoreMin = -5;
  let r = Archi.controlla(ctx(D));
  ok(!Archi.titolo && !r.avvisi.length, 'nessun titolo prima dell\'investitura');
  // Sotto il minimo di gesta: niente.
  cavaliere({ onore: -5 });
  for (let i = 0; i < Archi.REGOLE.minScontri - 1; i++) scontro('vittoria');
  Archi.controlla(ctx(D));
  ok(!Archi.titolo, 'nessun titolo sotto il minimo di gesta');
  // Nasce: Macellaro, del luogo con più gesta.
  cavaliere({ onore: -4 });
  for (let i = 0; i < 5; i++) scontro('vittoria', 'umano', 'bandito', 'Vorn');
  for (let i = 0; i < 3; i++) scontro('vittoria', 'umano', 'bandito', 'Albareto');
  r = Archi.controlla(ctx(D));
  ok(Archi.titolo && Archi.titolo.testo === 'il Macellaro di Vorn', `nasce «il Macellaro di Vorn»: ${Archi.titolo && Archi.titolo.testo}`);
  ok(r.avvisi.length === 1 && r.avvisi[0].includes('il Macellaro di Vorn'), 'un avviso quando nasce');
  ok(!Archi.controlla(ctx(D)).avvisi.length, 'nessun avviso finché non cambia');
  // Diventa un Ammazzamostri (molto di più), ma non prima di 2 Diari.
  scontro('vittoria', 'mitico', 'troll', 'Monte Cupo'); scontro('vittoria', 'mitico', 'drago', 'Monte Cupo');
  Archi.controlla(ctx(D + 10));
  ok(Archi.titolo.id === 'macellaro', 'non cambia prima di 2 Diari, anche dopo un fatto grosso');
  r = Archi.controlla(ctx(3 * D + 1));
  ok(Archi.titolo.id === 'ammazzamostri' && Archi.titolo.testo === 'l\'Ammazzamostri di Monte Cupo', `cambia dopo 2 Diari: ${Archi.titolo.testo}`);
  ok(r.avvisi[0] && r.avvisi[0].includes('non ti chiamano più il Macellaro di Vorn'), 'avviso del cambio col titolo di prima');
  ok(Archi.storiaTitoli.length === 1 && Archi.storiaTitoli[0].testo === 'il Macellaro di Vorn', 'il titolo di prima resta nella storia dei titoli');
  // Il 25 %: un rivale appena sopra non vince.
  cavaliere({ onore: 0 });
  for (let i = 0; i < 6; i++) scontro('fuga', 'umano', 'bandito', 'Vorn');            // Ombra: 12
  Archi.controlla(ctx(D));
  ok(Archi.titolo && Archi.titolo.id === 'ombra', `nasce l'Ombra: ${Archi.titolo && Archi.titolo.id}`);
  for (let i = 0; i < 5; i++) scontro('sconfitta');                                     // Duro a morire: 13 < 12 × 1,25
  Archi.controlla(ctx(4 * D));
  ok(Archi.titolo.id === 'ombra', 'un rivale con meno del 25 % in più non vince');
  for (let i = 0; i < 2; i++) scontro('sconfitta');                                     // 7 × 2,6 = 18,2 ≥ 15
  Archi.controlla(ctx(5 * D));
  ok(Archi.titolo.id === 'duro', `con il 25 % in più vince: ${Archi.titolo.id}`);
  // Forme: casata, bestie, senza luogo.
  cavaliere({ via: 'giurata' });
  Knight.signore = 'c1'; Knight.servizio = { dal: 0, prova: 10, paga: 0 };
  for (let i = 0; i < 5; i++) scontro('vittoria', 'umano', 'bandito', null);
  Archi.controlla(ctx(4 * D));
  ok(Archi.titolo && Archi.titolo.testo === 'la Spada della Casata dei Brenni', `forma con la casata: ${Archi.titolo && Archi.titolo.testo}`);
  cavaliere();
  for (let i = 0; i < 6; i++) scontro('vittoria', 'bestia', 'lupo', 'Vorn');
  Archi.controlla(ctx(D));
  ok(Archi.titolo && Archi.titolo.testo === 'il Flagello dei Lupi', `forma con le bestie: ${Archi.titolo && Archi.titolo.testo}`);
  cavaliere({ onore: -4 });
  for (let i = 0; i < 6; i++) scontro('vittoria', 'umano', 'bandito', null);
  Archi.controlla(ctx(D));
  ok(Archi.titolo && Archi.titolo.testo === 'il Macellaro', `senza luogo, la forma breve: ${Archi.titolo && Archi.titolo.testo}`);
  // Incarichi: il Fidato del luogo con più incarichi riusciti.
  cavaliere({ via: 'giurata' });
  for (let i = 0; i < 7; i++) Incarichi.chiusi.push({ id: 'x' + i, esito: 'riuscito', luogo: i < 5 ? 's3' : 'l2', quando: 0 });
  Archi.controlla(ctx(D));
  ok(Archi.titolo && Archi.titolo.testo === 'il Fidato di Mulino Grosso', `luogo degli incarichi: ${Archi.titolo && Archi.titolo.testo}`);
  // Spergiuro dopo un tradimento: subito ricalcolato (fatto grosso), ma col vincolo dei 2 Diari.
  cavaliere({ via: 'ventura' });
  for (let i = 0; i < 5; i++) scontro('vittoria', 'bestia', 'cinghiale', 'Vorn');
  Archi.controlla(ctx(D));
  const prima = Archi.titolo && Archi.titolo.id;
  Knight.sciolti.push({ id: 'c1', giorno: 3 * D, tradimento: true });
  Archi.controlla(ctx(3 * D + 2));
  ok(prima && Archi.titolo.id === 'spergiuro', `il tradimento cambia il titolo subito (dopo 2 Diari): ${prima} → ${Archi.titolo.id}`);
  ok(TITOLI.length >= 15 && new Set(TITOLI.map(t => t.id)).size === TITOLI.length, `catalogo: ${TITOLI.length} titoli, id unici`);
  ok(TITOLI.every(t => t.ricordo && t.forma), 'ogni titolo ha forma e ricordo');
}

// ─── 3. Storie simulate ───────────────────────────────────────────────────────
{
  const rng = (seme) => () => { seme = (seme * 1664525 + 1013904223) >>> 0; return seme / 4294967296; };
  const LUOGHI = ['Vorn', 'Albareto', 'Pietralunga', 'Casalfosco'];
  // Ogni profilo: ciò che fa in un Diario. `attesa`: famiglie che deve avere alla fine.
  const PROFILI = {
    brutale: { onore: -4, attesa: ['mano pesante'], diario(r) {
      for (let i = 0; i < 3; i++) scontro(r() < 0.85 ? 'vittoria' : 'fuga', 'umano', 'bandito', LUOGHI[r() * 2 | 0]);
      if (r() < 0.5) scontro('vittoria', 'bestia', 'lupo', LUOGHI[0]);
    } },
    cacciatore: { onore: 2, attesa: ['cacciatore'], diario(r) {
      for (let i = 0; i < 3; i++) scontro(r() < 0.8 ? 'vittoria' : 'fuga', 'bestia', ['lupo', 'orso', 'cinghiale', 'lupo'][r() * 4 | 0], LUOGHI[r() * 3 | 0]);
    } },
    fuggiasco: { onore: 0, attesa: ['fuggiasco'], diario(r) {
      for (let i = 0; i < 2; i++) scontro(r() < 0.7 ? 'fuga' : r() < 0.5 ? 'vittoria' : 'sconfitta', r() < 0.5 ? 'umano' : 'bestia', 'lupo', LUOGHI[r() * 4 | 0]);
    } },
    pellegrino: { onore: 3, attesa: ['pellegrino'], diario(r, d) {
      for (let i = 0; i < 2; i++) Archi.gesta.visitati.push('l' + (d * 3 + i));
      if (r() < 0.4) scontro('vittoria', 'bestia', 'lupo', LUOGHI[1]);
    } },
    giurato: { onore: 4, via: 'giurata', attesa: ['fedele', 'mercenario'], diario(r, d) {
      if (r() < 0.6) Incarichi.chiusi.push({ id: 'i' + d, esito: 'riuscito', luogo: 'l1', quando: d });
      if (r() < 0.5) scontro('vittoria', 'umano', 'soldato', LUOGHI[0]);
    } },
  };
  const tabella = [];
  for (const [nome, P] of Object.entries(PROFILI)) {
    const finali = {};
    let cambiMax = 0;
    for (let seme = 1; seme <= 20; seme++) {
      cavaliere({ onore: P.onore, via: P.via || 'ventura' });
      if (P.via === 'giurata') { Knight.signore = 'c1'; Knight.servizio = { dal: 0, prova: 10, paga: 0 }; }
      const r = rng(seme * 7919);
      let cambi = 0, ultimo = null;
      for (let d = 1; d <= 20; d++) {
        P.diario(r, d);
        Archi.controlla(ctx(d * D));
        if (Archi.titolo && Archi.titolo.id !== ultimo) { if (ultimo) cambi++; ultimo = Archi.titolo.id; }
      }
      cambiMax = Math.max(cambiMax, cambi);
      const fam = Archi.titolo ? TITOLI.find(t => t.id === Archi.titolo.id).famiglia : '—';
      finali[fam] = (finali[fam] || 0) + 1;
    }
    const giusti = P.attesa.reduce((a, f) => a + (finali[f] || 0), 0);
    ok(giusti >= 16, `${nome}: la famiglia attesa (${P.attesa.join('/')}) in ${giusti}/20 storie (${JSON.stringify(finali)})`);
    ok(cambiMax <= 3, `${nome}: al più 3 cambi di titolo in 20 Diari (${cambiMax})`);
    tabella.push(`${nome.padEnd(11)} ${String(giusti).padStart(2)}/20 attesi · cambi max ${cambiMax} · ${JSON.stringify(finali)}`);
  }
  if (STORIE) console.log('Storie simulate (20 Diari, 20 semi):\n  ' + tabella.join('\n  '));
}

// ─── 4. Arco con un catalogo di prova ─────────────────────────────────────────
{
  ok(Archi.scelte().find(a => a.id === 'sandbox').pronto, 'Sandbox sempre sceglibile');
  ok(Archi.scelte().filter(a => a.id !== 'sandbox').every(a => a.pronto === ARCHI_DATI[a.id].capitoli.length > 0), 'archi senza capitoli: in preparazione');
  // Le trame vere (sessione Missioni): ogni capitolo è un incarico d'arco nel catalogo, con un tipo valido.
  for (const [id, a] of Object.entries(ARCHI_DATI)) {
    if (id === 'sandbox') continue;
    ok(a.tipo === 'campagna' || a.tipo === 'profezia', `trama ${id}: tipo ${a.tipo}`);
    for (const c of a.capitoli) ok(Incarichi.def(c.id) && Incarichi.def(c.id).arco, `trama ${id}: il capitolo ${c.id} è un incarico d'arco`);
  }
  // Capitoli di prova: incarichi minimi nel catalogo, con `arco` al posto di `offerta` (accordo con la sessione Missioni).
  const tappe = { a: { dove: { porta: 'taverna' }, proposito: 'prova' } };
  for (const id of ['arco.prova1', 'arco.prova2', 'arco.prova3']) Incarichi.registra({ id, arco: 'campagna', titolo: id, tappe, inizio: ['a'] });
  // Incarichi.avvia lo scrive la sessione Missioni: se non c'è ancora, uno minimo per la prova.
  const avviaVero = typeof Incarichi.avvia === 'function';
  if (!avviaVero) {
    Incarichi.avvia = function (id, c, origine) {
      const ist = { id, aperte: ['a'], fatte: [], origine: { id: origine.id, x: origine.x, z: origine.z }, committente: null, rivale: null,
        inizio: this.minutiOra(), scade: null, legami: {}, dentro: {} };
      this.attivi.push(ist);
      return ist;
    };
  }
  const salva = { ...ARCHI_DATI.campagna }, salvaP = { ...ARCHI_DATI.profezia };
  ARCHI_DATI.campagna.capitoli = [
    { id: 'arco.prova1', titolo: 'Primo', apre: { giorni: 10 }, annuncio: { titolo: 'Un messo', testo: 'prova' } },
    { id: 'arco.prova2', titolo: 'Secondo', apre: { dopo: 5, rango: 'esperto', luogo: 'partenza' } },
    { id: 'arco.prova3', titolo: 'Terzo', apre: { fatto: 'prova.fatto', stima: { casata: 'signore', min: 2 } } },
  ];
  const origini = [];
  const cA = (oggi, extra = {}) => ({ ...ctx(oggi), luogoVicino: () => ({ id: 'l9', x: 0, z: 0, tipo: 'borgo' }),
    risolviLuogo: (s) => { origini.push(s); return s === 'partenza' ? { id: 'l1', x: 5, z: 5, tipo: 'borgo' } : null; },
    stima: () => 3, ...extra });
  const avanza = (giorni) => { Calendar.passiTotali += giorni * 8; return Math.floor(Calendar.passiTotali / 8); };
  ok(Archi.scelte().find(a => a.id === 'campagna').pronto, 'con capitoli la Campagna si sceglie');
  cavaliere(); Archi.reset('campagna', 0);
  let oggi = avanza(0);
  let r = Archi.controlla(cA(oggi));
  ok(Archi.stato === 'attesa' && !r.annunci.length, 'il primo capitolo aspetta i suoi giorni');
  oggi = avanza(11);
  r = Archi.controlla(cA(oggi));
  ok(Archi.stato === 'aperto' && r.annunci.length === 1 && r.annunci[0].titolo === 'Un messo', 'il primo capitolo si apre con l\'annuncio');
  ok(Incarichi.aperto('arco.prova1') && Incarichi.aperto('arco.prova1').origine.id === 'l9', 'avviato al luogo più vicino');
  ok(!Archi.puoRitirarsi(Knight), 'niente ritiro ad arco in corso');
  // Fallito: si riprova (Campagna).
  Incarichi.chiudi(Incarichi.aperto('arco.prova1'), 'fallito', {});
  Archi.controlla(cA(oggi));
  ok(Archi.stato === 'attesa' && Archi.capitolo === 0, 'capitolo fallito in Campagna: si riprova');
  oggi = avanza(1);
  Archi.controlla(cA(oggi));
  ok(Archi.stato === 'aperto', 'riaperto');
  Incarichi.chiudi(Incarichi.aperto('arco.prova1'), 'riuscito', {});
  r = Archi.controlla(cA(oggi));
  ok(Archi.capitolo === 1 && Archi.stato === 'attesa' && r.cronaca.some(t => t.includes('compiuto')), 'compiuto: tocca al secondo');
  oggi = avanza(6);
  Archi.controlla(cA(oggi));
  ok(Archi.stato === 'attesa', 'il secondo aspetta il rango');
  Knight.rango = 'esperto';
  Archi.controlla(cA(oggi));
  ok(Archi.stato === 'aperto' && origini.includes('partenza') && Incarichi.aperto('arco.prova2').origine.id === 'l1', 'il secondo si apre al borgo di partenza');
  Incarichi.chiudi(Incarichi.aperto('arco.prova2'), 'riuscito', {});
  Archi.controlla(cA(oggi));
  Archi.controlla(cA(oggi));
  ok(Archi.capitolo === 2 && Archi.stato === 'attesa', 'il terzo aspetta il fatto');
  Incarichi.impara('prova.fatto');
  Archi.controlla(cA(oggi, { stima: () => 1 }));
  ok(Archi.stato === 'attesa', 'il terzo aspetta la stima del signore');
  Archi.controlla(cA(oggi));
  ok(Archi.stato === 'aperto', 'il terzo si apre');
  // Un incarico annullato (mondo cambiato) non chiude l'arco: si riapre.
  Incarichi.annulla(Incarichi.aperto('arco.prova3'), 'cambiato');
  Archi.controlla(cA(oggi));
  ok(Archi.stato === 'attesa' && Archi.capitolo === 2, 'annullato: si riapre più avanti');
  Archi.controlla(cA(oggi));
  Incarichi.chiudi(Incarichi.aperto('arco.prova3'), 'riuscito', {});
  r = Archi.controlla(cA(oggi));
  ok(Archi.stato === 'compiuto' && r.epilogo && r.epilogo.esito === 'compiuto', 'ultimo capitolo: arco compiuto, epilogo');
  ok(Archi.arcoTesto() === `${ARCHI_DATI.campagna.nome}: compiuta`, `fine partita: ${Archi.arcoTesto()}`);
  ok(Archi.puoRitirarsi(Knight), 'ad arco compiuto il ritiro si può');
  ok(!Archi.controlla(cA(avanza(30))).epilogo, 'l\'epilogo una volta sola');
  // Profezia: un atto fallito chiude l'arco; la scadenza anche.
  ARCHI_DATI.profezia.capitoli = [{ id: 'arco.prova1', titolo: 'Atto I' }, { id: 'arco.prova2', titolo: 'Atto II' }];
  ARCHI_DATI.profezia.scadenza = 100;
  cavaliere(); Archi.reset('profezia', Math.floor(Calendar.passiTotali / 8));
  oggi = avanza(0);
  Archi.controlla(cA(oggi));
  Incarichi.chiudi(Incarichi.aperto('arco.prova1'), 'fallito', {});
  r = Archi.controlla(cA(oggi));
  ok(Archi.stato === 'fallito' && r.epilogo && r.epilogo.esito === 'fallito', 'Profezia: atto fallito, arco finito');
  cavaliere(); Archi.reset('profezia', Math.floor(Calendar.passiTotali / 8));
  oggi = avanza(0);
  Archi.controlla(cA(oggi));
  ok(Archi.arcoTesto() === `${ARCHI_DATI.profezia.nome}: al primo atto di 2`, `fine partita a metà: ${Archi.arcoTesto()}`);
  oggi = avanza(101);
  r = Archi.controlla(cA(oggi));
  ok(Archi.stato === 'fallito' && r.epilogo && !Incarichi.aperto('arco.prova1'), 'Profezia scaduta: l\'atto aperto si chiude, arco finito');
  Object.assign(ARCHI_DATI.campagna, salva); Object.assign(ARCHI_DATI.profezia, salvaP);
  for (const id of ['arco.prova1', 'arco.prova2', 'arco.prova3']) delete Incarichi.catalogo[id];
  if (!avviaVero) delete Incarichi.avvia;
  // Senza Incarichi.avvia (oggi, prima della sessione Missioni) o senza capitoli: nulla si apre e nulla si rompe.
  const veri = ARCHI_DATI.campagna.capitoli;
  ARCHI_DATI.campagna.capitoli = [];
  cavaliere(); Archi.reset('campagna', 0);
  ok(!Archi.controlla(cA(500)).annunci.length && Archi.stato === 'attesa', 'catalogo vuoto: nulla si muove');
  ARCHI_DATI.campagna.capitoli = veri;
}

// ─── 5. Ritiro ────────────────────────────────────────────────────────────────
{
  cavaliere(); Knight.via = null;
  ok(!Archi.puoRitirarsi(Knight), 'niente ritiro prima dell\'investitura');
  Knight.via = 'ventura';
  ok(Archi.puoRitirarsi(Knight), 'in Sandbox il ritiro si può');
  for (let i = 0; i < 6; i++) scontro('vittoria', 'bestia', 'lupo', 'Vorn');
  Archi.ritira(40);
  const r = Archi.controlla(ctx(D * 5));
  ok(Archi.ritirato && !r.avvisi.length && !Archi.titolo && !Archi.puoRitirarsi(Knight), 'dopo il ritiro nulla si muove');
  ok(typeof Archi.ricordo(Knight) === 'string' && Archi.ricordo(Knight).length > 10, 'come lo ricorderanno');
}

// ─── 6. Salvataggio ───────────────────────────────────────────────────────────
{
  cavaliere({ onore: -4 });
  for (let i = 0; i < 6; i++) scontro('vittoria', 'umano', 'bandito', 'Vorn');
  Archi.controlla(ctx(D));
  const j = JSON.parse(JSON.stringify(Archi.toJSON()));
  Archi.reset();
  Archi.fromJSON(j);
  ok(Archi.titolo && Archi.titolo.testo === 'il Macellaro di Vorn' && Archi.gesta.tipi.umano.vinti === 6, 'toJSON/fromJSON');
  Archi.fromJSON(null, 30);
  ok(Archi.arco === 'sandbox' && !Archi.titolo && Archi.gesta.esiti && !Object.keys(Archi.gesta.esiti).length, 'salvataggio di prima: Sandbox, gesta vuote');
  Archi.fromJSON({ arco: 'inesistente', stato: 'boh', gesta: { esiti: 'rotto' } }, 0);
  ok(Archi.arco === 'sandbox' && Archi.stato === 'attesa' && typeof Archi.gesta.esiti === 'object', 'dati rotti: valori sani');
  // Blob completo di save.js.
  cavaliere({ onore: -4 });
  Archi.reset('sandbox', 0);
  for (let i = 0; i < 6; i++) scontro('vittoria', 'umano', 'bandito', 'Vorn');
  Archi.controlla(ctx(D));
  Archi.ritira(30);
  const b = JSON.parse(JSON.stringify(Save.buildBlob()));
  Archi.reset();
  ok(Save.applyBlob(b) && Archi.titolo && Archi.titolo.testo === 'il Macellaro di Vorn' && Archi.ritirato, 'save.js salva e ricarica archi, titolo e ritiro');
  delete b.knight.archi;
  ok(Save.applyBlob(b) && Archi.arco === 'sandbox' && !Archi.titolo && !Archi.ritirato, 'blob senza archi: Sandbox');
}

// ─── 7. Età, stagioni della vita, fine naturale ───────────────────────────────
{
  const A = Archi.ETA.giorniAnno;
  ok(Archi.eta(0) === 14 && Archi.anni(11 * A) === 25 && Archi.anni(26 * A) === 40, 'età: 14 anni al primo giorno, 1 Luce = 1 anno');
  ok(Archi.stagione(10 * A) === 'giovinezza' && Archi.stagione(11 * A) === 'maturita' && Archi.stagione(26 * A) === 'esperienza', 'stagioni della vita a 25 e 40');
  ok(Archi.pesoIncarico('azione', 0) === 1 && Archi.pesoIncarico('consiglio', 0) < 0.5 && Archi.pesoIncarico('consiglio', 30 * A) > 1
    && Archi.pesoIncarico('azione', 30 * A) < 0.5 && Archi.pesoIncarico(undefined, 30 * A) === Archi.pesoIncarico('azione', 30 * A), 'pesi degli incarichi per stagione');
  cavaliere();
  Archi.controlla(ctx(11 * A - 20));
  let r = Archi.controlla(ctx(11 * A + 1));
  ok(r.cronaca.includes('Compi 25 anni.') && r.avvisi.some(t => t.includes('venticinque')), `compleanno e maturità: ${JSON.stringify(r.cronaca)}`);
  r = Archi.controlla(ctx(13 * A + 1));
  ok(r.cronaca.length === 2 && r.cronaca[1] === 'Compi 27 anni.', 'più compleanni insieme (dopo un salto di tempo)');
  cavaliere();
  r = Archi.controlla({ ...ctx(30 * A), storia: false });
  ok(!r.cronaca.some(t => t.startsWith('Compi')), 'in Libera l\'età non scrive nulla');
  // Fine naturale: mai prima dei 55, certa a 62; distribuzione su 2000 vite.
  let prima = 0, eta = [];
  for (let v = 1; v <= 2000; v++) {
    cavaliere(); Archi.semeVita = v * 2654435761 % 2147483647 || 1;
    let fine = null;
    for (let g = 0; g <= 50 * A && fine == null; g += 25) {
      const o = Archi.controlla({ ...ctx(g), knight: Knight });
      if (o.fine) fine = Archi.eta(g);
    }
    if (fine != null && fine < 55) prima++;
    eta.push(fine ?? 99);
  }
  eta.sort((a, b) => a - b);
  const mediana = eta[1000], ultima = eta[1999];
  ok(!prima && ultima <= 62.1, `fine naturale fra 55 e 62 (prima: ${prima}, ultima: ${ultima.toFixed(1)})`);
  ok(mediana >= 56.5 && mediana <= 59, `età mediana di fine: ${mediana.toFixed(1)}`);
  if (STORIE) console.log(`Fine naturale: mediana ${mediana.toFixed(1)} anni, 10° ${eta[200].toFixed(1)}, 90° ${eta[1800].toFixed(1)}`);
  cavaliere(); Archi.semeVita = 12345;
  const a1 = Archi.fineNaturale(42 * A), a2 = Archi.fineNaturale(42 * A);
  ok(a1 === a2, 'fine naturale deterministica dal seme della vita');
}

// ─── 8. Fama (0–100) ──────────────────────────────────────────────────────────
{
  cavaliere({ rango: 'errante' });
  const f0 = Archi.fama(ctx(0));
  ok(f0.voto >= 0 && f0.voto <= 15, `cavaliere appena investito: fama ${f0.voto}`);
  cavaliere({ rango: 'veterano', onore: 8 });
  for (let i = 0; i < 40; i++) scontro('vittoria', 'umano', 'bandito', 'Vorn');
  for (let i = 0; i < 3; i++) scontro('vittoria', 'mitico', 'troll', 'Monte Cupo');
  for (let i = 0; i < 20; i++) Incarichi.chiusi.push({ id: 'x' + i, esito: 'riuscito', luogo: 'l1', quando: 0 });
  Archi.controlla(ctx(D));
  const f1 = Archi.fama(ctx(D));
  ok(f1.voto >= 65 && f1.voto <= 80, `veterano con molte gesta: fama ${f1.voto} (${f1.punti} punti)`);
  cavaliere({ rango: 'leggenda', onore: 10 });
  for (let i = 0; i < 80; i++) scontro('vittoria', 'umano', 'bandito', 'Vorn');
  for (let i = 0; i < 6; i++) scontro('vittoria', 'mitico', 'drago', 'Monte Cupo');
  for (let i = 0; i < 40; i++) Incarichi.chiusi.push({ id: 'y' + i, esito: 'riuscito', luogo: 'l1', quando: 0 });
  const f2 = Archi.fama(ctx(D)).voto;
  ok(f2 >= 80 && f2 <= 97, `rango leggenda con molte gesta, senza trama né seguito: fama ${f2}`);
  Knight.sciolti.push({ id: 'c1', giorno: 1, tradimento: true });
  ok(Archi.fama(ctx(D)).parole.includes('temuto'), 'un traditore famoso è temuto più che amato');
  const v = Archi.voceAlbo({ ...ctx(5 * Archi.ETA.giorniAnno), data: 'x' }, 'morte');
  ok(v.nome === 'Prova' && v.anni === 19 && Number.isInteger(v.fama) && v.scala === 100 && v.causa === 'morte', 'voce dell\'albo');
  // Curva: intera, crescente, mai 100 per carriere pensabili, distingue fini simili in alto.
  let cresce = true;
  for (let p = 1; p <= 600; p++) if (Archi.scalaFama(p) < Archi.scalaFama(p - 1)) cresce = false;
  ok(cresce && Archi.scalaFama(0) === 0 && Archi.scalaFama(400) < 100, `curva crescente, 100 quasi irraggiungibile (400 punti: ${Archi.scalaFama(400)})`);
  ok(Archi.scalaFama(160) - Archi.scalaFama(140) >= 3 && Archi.scalaFama(220) - Archi.scalaFama(180) >= 3, 'fra i grandi resta spazio (+20 punti → almeno +3)');
  // Albo della scala di prima: ×10 e segnato.
  const conv = Archi.convertiAlbo([{ nome: 'a', fama: 7 }, { nome: 'b', fama: 63, scala: 100 }, null]);
  ok(conv.length === 2 && conv[0].fama === 70 && conv[0].stimata && conv[1].fama === 63 && !conv[1].stimata, 'albo di prima convertito');
  // Storie simulate: quattro carriere, 200 vite ciascuna, gesta a caso nei loro intervalli.
  const rng = (seme) => () => { seme = (seme * 1664525 + 1013904223) >>> 0; return seme / 4294967296; };
  const tra = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  const CARRIERE = {
    investito: { rango: ['errante'], vittorie: [0, 5], riusciti: [0, 2], mitici: [0, 0], onore: [-2, 3], diari: [0, 0], trama: 0, attesa: [0, 15] },
    buona: { rango: ['esperto', 'maestro'], vittorie: [10, 25], riusciti: [6, 15], mitici: [0, 1], onore: [0, 6], diari: [0, 3], trama: 0.3, attesa: [40, 60] },
    veterano: { rango: ['veterano'], vittorie: [30, 50], riusciti: [15, 25], mitici: [2, 4], onore: [4, 10], diari: [2, 6], trama: 0.5, attesa: [65, 80] },
    leggenda: { rango: ['leggenda'], vittorie: [60, 100], riusciti: [30, 50], mitici: [5, 8], onore: [8, 15], diari: [5, 10], trama: 1, attesa: [85, 97] },
  };
  const tab = [];
  for (const [nome, C] of Object.entries(CARRIERE)) {
    const voti = [];
    for (let i = 1; i <= 200; i++) {
      const r = rng(i * 104729 + nome.length);
      cavaliere({ rango: C.rango[tra(r, 0, C.rango.length - 1)], onore: tra(r, ...C.onore) });
      for (let j = tra(r, ...C.vittorie); j > 0; j--) scontro('vittoria', 'umano', 'bandito', 'Vorn');
      for (let j = tra(r, ...C.mitici); j > 0; j--) scontro('vittoria', 'mitico', 'troll', 'Monte Cupo');
      for (let j = tra(r, ...C.riusciti); j > 0; j--) Incarichi.chiusi.push({ id: 'z' + j, esito: 'riuscito', luogo: 'l1', quando: 0 });
      Archi.gesta.diariPieni = tra(r, ...C.diari);
      if (r() < C.trama) { Archi.arco = 'campagna'; Archi.stato = 'compiuto'; }
      Archi.controlla(ctx(D));
      voti.push(Archi.fama(ctx(D)).voto);
    }
    voti.sort((a, b) => a - b);
    const med = voti[100], p10 = voti[20], p90 = voti[180];
    ok(med >= C.attesa[0] && med <= C.attesa[1], `${nome}: mediana ${med} in ${C.attesa.join('–')}`);
    ok(voti[199] < 100, `${nome}: mai 100 (max ${voti[199]})`);
    tab.push(`${nome.padEnd(10)} 10° ${String(p10).padStart(2)} · mediana ${String(med).padStart(2)} · 90° ${String(p90).padStart(2)} · max ${voti[199]}   (attesa ${C.attesa.join('–')})`);
  }
  if (STORIE) console.log('Fama su storie simulate (200 vite per carriera):\n  ' + tab.join('\n  '));
}

// ─── 9. Più trame ─────────────────────────────────────────────────────────────
{
  // Le trame vere (sessione Missioni) si svuotano per la prova e si rimettono alla fine; le trame di prova hanno chiavi proprie.
  const vere = Object.keys(ARCHI_DATI).filter(id => id !== 'sandbox' && ARCHI_DATI[id].capitoli.length);
  const salva = Object.fromEntries(vere.map(id => [id, ARCHI_DATI[id].capitoli]));
  for (const id of vere) ARCHI_DATI[id].capitoli = [];
  const vuote = Archi.scelte();
  ok(vuote.length === 3 && vuote.filter(a => !a.pronto).length === 2, 'senza trame: Sandbox e due tipi in preparazione');
  const cap = [{ id: 'arco.x', titolo: 'X' }];
  ARCHI_DATI['prova.lupi'] = { tipo: 'campagna', nome: 'I lupi del nord', riga: '', capitoli: cap };
  ARCHI_DATI['prova.sale'] = { tipo: 'campagna', nome: 'La via del sale', riga: '', capitoli: cap };
  const sc = Archi.scelte();
  ok(sc.some(a => a.id === 'prova.lupi' && a.pronto) && sc.some(a => a.id === 'prova.sale' && a.pronto) && !sc.some(a => a.tipo === 'campagna' && !a.pronto)
    && sc.some(a => a.tipo === 'profezia' && !a.pronto), `due trame di Campagna, Profezia in preparazione: ${sc.map(a => a.id).join(',')}`);
  Archi.reset('prova.sale', 0);
  ok(Archi.arco === 'prova.sale' && Archi.arcoTesto() === 'La via del sale: al primo capitolo di 1', `trama scelta: ${Archi.arcoTesto()}`);
  delete ARCHI_DATI['prova.lupi']; delete ARCHI_DATI['prova.sale'];
  for (const id of vere) ARCHI_DATI[id].capitoli = salva[id];
  ok(Archi.scelte().filter(a => a.pronto).length === 1 + vere.length && vere.length >= 2, `con le trame della sessione Missioni: Sandbox e ${vere.length} trame sceglibili`);
}

// ─── 10. Calendario B (Luce = 50 giorni = 1 anno) e conversione delle Storie di prima ─────────────────────────
{
  const CAL = G('CALENDAR');
  ok(CAL.PASSI_PER_LUCE === 400 && CAL.PASSI_PER_ERA === 2000 && Archi.ETA.giorniAnno * 8 === CAL.PASSI_PER_LUCE, 'Luce = 400 Passi = 50 giorni = un anno di vita');
  Calendar.init(); Calendar.avanza(8 * 11 + 3); Calendar.fineVeglia();
  ok(Calendar.luce === 1 && Calendar.diario === 1 && Calendar.passo === 4 && Calendar.oraCanonica() === 'Nona', `inizio del conto all'ora di adesso: ${Calendar.formatEsteso()}`);
  Calendar.avanza(8 * 37);
  ok(Calendar.luce === 1 && Calendar.diario === 2 && Calendar.parte === 2 && Calendar.oraCanonica() === 'Nona', `37 giorni dopo: ${Calendar.formatEsteso()}`);
  Calendar.avanza(8 * 13);
  ok(Calendar.luce === 2 && Calendar.diario === 1 && Calendar.parte === 0, `50 giorni dopo: ${Calendar.formatEsteso()}`);
  Calendar.avanza(8 * 50 * 4);
  ok(Calendar.era === 2 && Calendar.luce === 1, `cinque Luci fanno un'Era: ${Calendar.formatEsteso()}`);
  ok(Calendar.stagione === 0, 'niente stagioni climatiche: sempre Primavera');
  const j = JSON.parse(JSON.stringify(Calendar.toJSON())), prima = Calendar.formatEsteso();
  Calendar.init(); Calendar.fromJSON(j);
  ok(Calendar.formatEsteso() === prima && !Calendar.riformato, 'salvataggio e ripresa: stessa data');
  // Storia di prima: Veglia di 11 giorni e 3 Passi, poi 450 giorni col calendario di prima (Diari 1–12 nella Luce).
  const n = 8 * 450 + 3, pt = 8 * 11 + n;
  Calendar.fromJSON({ passiTotali: pt, inVeglia: false, era: 1, luce: 1 + Math.floor(n / 2400), diario: 1 + Math.floor((n % 2400) / 200), passo: 1 + (n % 200) });
  ok(Calendar.riformato && Calendar.inizio === 88 && Calendar.era === 2 && Calendar.luce === 5 && Calendar.oraCanonica() === 'Nona',
    `Storia di prima convertita: ${Calendar.formatEsteso()} (inizio ${Calendar.inizio})`);
  Calendar.fromJSON({ passiTotali: 40, inVeglia: true, giornoVeglia: 6 });
  ok(!Calendar.riformato && Calendar.giornoVeglia === 6 && Calendar.formatEsteso() === 'Veglia · giorno 6', 'una Veglia di prima resta com\'era');
  // Profezia: scadenza in giorni assoluti fissata all'inizio; i salvataggi di prima la ricavano dai dati.
  const sc = ARCHI_DATI.profezia.scadenza;
  Archi.reset('profezia', 40);
  ok(Archi.scadeIl === 40 + sc, 'scadenza della Profezia fissata all\'inizio');
  ARCHI_DATI.profezia.scadenza = 999;
  ok(Archi.toJSON().scadeIl === 40 + sc, 'cambiare i dati non sposta la scadenza di una Storia cominciata');
  Archi.fromJSON({ arco: 'profezia', inizio: 40, stato: 'attesa' }, 100);
  ok(Archi.scadeIl === 40 + 999, 'salvataggio di prima: scadenza ricavata da inizio e dati');
  ARCHI_DATI.profezia.scadenza = sc;
}

// ─── 11. Anni di quiete ───────────────────────────────────────────────────────────────────────────────────────
{
  const Y = Archi.ETA.giorniAnno;
  cavaliere();
  ok(Archi.puoQuiete(Knight), 'quiete possibile dopo l\'investitura');
  Knight.via = null; ok(!Archi.puoQuiete(Knight), 'niente quiete prima dell\'investitura'); Knight.via = 'ventura';
  Archi.stato = 'aperto'; ok(!Archi.puoQuiete(Knight), 'niente quiete con un capitolo aperto'); Archi.stato = 'attesa';
  Archi.ritira(1); ok(!Archi.puoQuiete(Knight), 'niente quiete da ritirato');
  // Fine naturale durante la quiete: mai da giovani, sempre entro i 62.
  cavaliere();
  ok(Archi.fineDurante(0, 5 * Y) === null, 'nessuna fine naturale a 14–19 anni');
  const g62 = (62 - 14) * Y;
  const f = Archi.fineDurante(g62 - 5 * Y, g62 + 10);
  ok(f != null && f <= g62 + 25 && Archi.eta(f) >= 55, `fine naturale entro i 62 anni (giorno ${f}, ${Archi.eta(f ?? 0).toFixed(1)} anni)`);
  // Seguito: pagato resta, altrimenti se ne va senza colpa; apprendista cresce; covi fermi.
  Knight.rango = 'maestro'; Knight.oro = 1000; Knight.onore = 3; Seguito.reset();
  const cand = { id: 'c.prova', nome: 'Bruno', tipo: 'lama', grado: 0, paga: 6, extra: 0, indole: 'leale', luogo: 'l1' };
  Seguito.assolda(cand, 0);
  Seguito.accogliApprendista({ nome: 'Tito' }, 0, 1);
  const costo = Seguito.costoQuiete(0, 2 * Y);
  ok(costo === 6 * 4, `costo della quiete: ${costo} (4 Diari × 6)`);
  let r = Seguito.quiete(0, 2 * Y, { paga: true });
  ok(Seguito.compagni.length === 1 && Knight.oro === 1000 - costo - 6 && Seguito.compagni[0].coperto === Seguito.diarioDi(2 * Y), `pagato in anticipo, resta: ${r.join(' ')}`);
  ok(Seguito.apprendista.crescita === 24, `l'apprendista cresce: ${Seguito.apprendista.crescita}`);
  ok(Seguito.ultimoDiario === Seguito.diarioDi(2 * Y), 'covi e paghe fermi: si riparte dal Diario della fine');
  r = Seguito.quiete(2 * Y, 3 * Y, { paga: false });
  ok(!Seguito.compagni.length && Knight.onore === 3 && Seguito.ex.some((e) => e.id === 'c.prova' && e.come === 'quiete' && e.saldato), `non pagato: se ne va senza colpa (${r[0]})`);
  ok(Archi.QUIETE.anni[0] === 0.5 && Archi.QUIETE.anni.at(-1) === 5, 'durate: da un Diario a cinque Luci');
  ok(Seguito.costoQuiete(0, 25) === 0, 'senza seguito un Diario di quiete non costa nulla');
  const regola = Seguito.regola(5 * Y + 3, {});
  ok(!regola.avvisi.some((t) => /paga|arretr/i.test(t)), 'dopo la quiete nessuna paga mancata da regolare');
}

if (errori.length) {
  console.log(`verifica_archi: ${errori.length} errori su ${prove} prove`);
  for (const e of errori) console.log('  ✗ ' + e);
  process.exit(1);
}
console.log(`verifica_archi: ${prove} prove superate`);
