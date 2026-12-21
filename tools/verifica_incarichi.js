#!/usr/bin/env node
// Knight Dawn — verifica automatica degli incarichi (js/incarichi.js, js/data/incarichi.js), in Node, senza browser.
// L'utente gioca al buio: questa è la prova principale che il catalogo non ha vicoli ciechi.
//   node tools/verifica_incarichi.js              controlli completi (esce con 1 se qualcosa non va)
//   node tools/verifica_incarichi.js --dettagli   in più: probabilità degli scontri e misura del rischio
//   node tools/verifica_incarichi.js --mondi 570549,777   in più: sui mondi generati di quei semi (lento: ~6 s a seme)
//   node tools/verifica_incarichi.js --semi 30            in più: sui mondi di 30 semi (570549 e i successivi a passo fisso);
//                                                         con le piante dei villaggi (~50 s a seme; --senza-piante: ~6 s)
//
// 1. Struttura: posti, ore, nemici, destinazioni, attese e fatti noti; probabilità che sommano a 1.
// 2. Tutti gli stati, col motore vero: dall'accettazione, ogni tappa giocabile in qualunque ordine, ogni scelta, ogni
//    ramo a caso, ogni esito di scontro forzato, negli stati del cavaliere della fase; anche con tutti i fatti noti.
//    Nessuno stato senza uscita (vicolo cieco), ogni tappa si gioca, la riuscita e il fallimento si raggiungono, oro,
//    Onore, Esperienza e reputazione dell'incarico intero restano nei limiti (Incarichi.LIMITI per fase e rischio).
// 3. Scadenza e rinuncia: chiudono come devono e con costi nei limiti.
// 4. Simulazione col combattimento vero, e rischio dichiarato confrontato con quello misurato (al più ±1).
// 5. Offerte: la finestra a caso rispetta la probabilità; due committenti rivali si accorgono l'uno dell'altro.
// 6. Salvataggio: un incarico aperto sopravvive a toJSON/fromJSON.
// 7. (--mondi, --semi) Sui mondi veri: ogni incarico si offre in qualche luogo, con i suoi siti; casate coerenti; nessuna
//    meta offerta fuori dalla rete di viaggio (strade, fuori strada, traghetti: componenteViaggio, e un campione col
//    percorso vero, cercaPercorso); un salvataggio con un posto che non c'è più si carica e l'incarico si annulla.
//    Indicazioni descrittive (js/mondo/indicazioni.js): ogni descrizione, riletta da sola, indica un solo posto, il suo.
// 8. Eventi casuali alle porte e al risveglio (js/data/events_loc.js, kind 'porta' e 'sonno'): struttura, porte
//    esistenti, nemici; in molti stati del cavaliere e a ogni ora: si presentano da qualche parte, c'è sempre una scelta
//    disponibile, ogni scelta si applica senza errori (scontri risolti in automatico) e resta nei limiti. In terra
//    nemica (kind 'nemica'): con signore, con committente di ventura o senza; nome della casata solo se noto.
// 9. Risalita della stima: da −3 (tradimento) a +3 con gli incarichi della casata tradita.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
// Tutti gli script classici della pagina, nell'ordine di index.html: due costanti globali con lo stesso nome in file
// diversi fanno fallire il caricamento (nel browser il catalogo resterebbe vuoto senza che la verifica se ne accorga).
const SCRIPT = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : (process.argv[i + 1] || ''); };
const DETTAGLI = process.argv.includes('--dettagli');
const MONDI = arg('--mondi');
const SEMI = arg('--semi');
const SENZA_PIANTE = process.argv.includes('--senza-piante');   // più veloce: niente tracciato fine (~45 s a seme), servizi dalla dimensione

const ctxVm = vm.createContext({ console, Math, JSON, Date, Set, Map, Object, Array });
for (const f of SCRIPT) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctxVm, { filename: f });
const G = (expr) => vm.runInContext(expr, ctxVm);
const Incarichi = G('Incarichi'), Knight = G('Knight'), Calendar = G('Calendar'), Combat = G('Combat');
const Events = G('Events'), Enemies = G('Enemies');

const errori = [], avvisi = [];
const err = (id, m) => errori.push(`${id}: ${m}`);
const testo = (t, ctx) => (typeof t === 'function' ? t(ctx) : t);
const TIPI_SITO = ['villaggio', 'ovile', 'mulino', 'eremo', 'rovina', 'grotta', 'ospizio', 'sentinella', 'abbandonato', 'fantastico',
  'accampamento', 'capanna', 'naturale', 'casale', 'cappella'];   // casale: luogo minore lungo le strade (siti.js, completaSiti)
const ORE = [undefined, 'giorno', 'mezzogiorno', 'sera', 'notte'];
const RUOLI_PERSONA = ['oste', 'fabbro', 'stalliere', 'guaritore', 'chierico', 'maestroArmi', 'armaiolo', 'mercante', 'guardia',
  'popolano', 'popolana', 'bambino', 'contadino', 'frate', 'soldato', 'brigante'];
const FINI = new Set(['riuscito', 'fallito']);
// Tipi dei fatti del mondo che si muove (docs/NEWS_SYSTEM.md).
const TIPI_FATTO = ['guerra.dichiarata', 'guerra.finita', 'scaramuccia', 'razzia', 'assedio.iniziato', 'assedio.finito', 'borgo.preso',
  'battaglia', 'ribellione', 'alleanza.fatta', 'alleanza.rotta', 'unione.formata', 'unione.sciolta', 'matrimonio', 'morte', 'erede',
  'casata.estinta', 'carestia'];
const LUOGHI = ['partenza', 'borgo', 'villaggio', 'ovunque', 'monastero', 'abitato'];

// ─── Stati del cavaliere ─────────────────────────────────────────────────────
const STATI = {
  garzone: () => { Knight.init('Prova'); Knight.oro = 3; },
  scudiero: () => { Knight.init('Prova'); Knight.promuovi('scudiero'); Knight.oro = 6; Knight.equip.arma = 'Coltello da contadino'; },
  cavaliere: () => {
    Knight.init('Prova'); Knight.promuovi('scudiero'); Knight.promuovi('errante'); Knight.oro = 20;
    Object.assign(Knight.equip, { arma: 'Spada da arme', armatura: 'Giaco di cuoio', viaggio: 'Mantello da viandante' });
  },
};
const STATI_FASE = { veglia: ['garzone', 'scudiero'], errante: ['cavaliere'] };
function preparaFase(fase, stato) {
  Calendar.init();
  if (fase === 'errante') Calendar.fineVeglia();
  STATI[stato]();
  Incarichi.reset();
  Events.reset();
}
function oraA(indice) { if (Calendar.indiceNelGiorno() !== indice) Calendar.avanzaFinoA(indice); }
// Ora in cui accettare: Terza, oppure la prima ora (Vespri, Compieta…) in cui i requisiti dell'incarico passano.
let defCorrente = null;
function oraOfferta() {
  const def = defCorrente;
  // Seguiti (serveFatti) e incarichi di servizio (giurata): il cavaliere sa i fatti e ha giurato alla casata del luogo.
  if (def) for (const f of def.serveFatti || []) Incarichi.impara(f);
  if (def && def.giurata) { Knight.via = 'giurata'; Knight.signore = 'casata.A'; }
  for (const i of [1, 4, 5, 6]) {
    oraA(i);
    if (!def || !def.requisiti || def.requisiti(contesto(def))) return;
  }
  oraA(1);
}
const oraPer = (ore) => (ore === 'notte' ? 5 : ore === 'sera' ? 4 : 1);

// Contesto: un luogo adatto all'offerta, due casate rivali, un sito di ogni tipo a 2 km.
const CASATE = { 'casata.A': { id: 'casata.A', nome: 'Casata Alfa' }, 'casata.B': { id: 'casata.B', nome: 'Casata Beta' },
  'casata.C': { id: 'casata.C', nome: 'Casata Gamma' } };
function luogoPer(def, id = 'L1') {
  const d = def.offerta ? def.offerta.dove : { luogo: 'borgo' }, q = d.luogo || 'partenza';
  const dp = d.oltre != null ? d.oltre + 1000 : 0;
  return { id, x: 0, z: 0, tipo: q === 'villaggio' ? 'villaggio' : q === 'monastero' ? 'monastero' : 'borgo',
    partenza: q === 'partenza' || (q === 'ovunque' && dp === 0), dalPartenza: dp, ...(d.sito ? { sito: d.sito[0] } : {}) };
}
// G4: per un'offerta legata a una notizia, il fatto giusto a 1,5 km, certo nel luogo, appena accaduto (casata A coinvolta).
function notiziePer(def) {
  const n = def.offerta && def.offerta.notizia;
  if (!n) return () => [];
  const spp = G('CALENDAR').SECONDI_PER_PASSO;
  return () => [{ certezza: 'certa', fatto: { id: 'prova.' + def.id, tipo: n.tipi[0], passo: Incarichi.minutiOra() * 60 / spp, x: 1500, z: 0, casate: ['casata.A', 'casata.B'], nomeLuogo: 'Prova' } }];
}
// G6: il seguito di prova (agganci di js/seguito.js): un apprendista e un covo a 3 km dal luogo; registra cosa riceve.
function seguitoProva(covi = [{ id: 'covo.1', x: 3000, z: 0, nome: 'Covo di prova', tipo: 'abbandonato' }], apprendista = true) {
  return {
    apprendista: apprendista ? { id: 'a1', nome: 'Ragazzo', crescita: 10, stadio: 0, salute: 100, dove: 'con' } : null,
    insegnati: 0, doni: [],
    coviLista() { return covi.map(({ id, x, z, nome }) => ({ id, x, z, nome })); },
    covo(id) { const c = covi.find(q => q.id === id); return c ? { id, sito: { id, tipo: c.tipo, x: c.x, z: c.z } } : null; },
    insegna(punti) { if (!this.apprendista) return []; this.insegnati += punti; return []; },
    donaAlCovo(id, dono) { this.doni.push({ id, ...dono }); return { ok: true, testo: 'Al covo: prova.' }; },
  };
}
function contesto(def, extra) {
  return Object.assign(Events._ctx({ seguito: seguitoProva(),
    storia: true, luogo: luogoPer(def),
    trovaSito: (tipi) => ({ x: 2000, z: 0, tipo: tipi[0] }),
    casataDi: () => CASATE['casata.A'], rivaleDi: (id) => (id === 'casata.A' ? CASATE['casata.B'] : CASATE['casata.A']),
    nomeCasata: (id) => (CASATE[id] || {}).nome || id, notizie: notiziePer(def),
    guerraDi: (id) => (id === 'casata.A' ? { id: 'guerra.1', contro: 'casata.B' } : null),
    // Lotto 8: la casata A è alleata della C, che ha la sede a 6 km.
    // Lotto 8: un approdo a 1,5 km, l'altra riva a 800 m d'acqua.
    trovaApprodo: () => ({ x: 1500, z: 0, tipo: 'approdo', id: '0.a', passaggio: 'traghetto', altra: { x: 1500, z: 800, tipo: 'approdo', id: '0.b' } }),
    alleatiDi: (id) => (id === 'casata.A' ? ['casata.C'] : []),
    // Lotto 8: la casata A ha un altro castello a 9 km, collegato da strade da carro.
    luoghiDi: (id) => (id === 'casata.A' ? [{ id: 'L1', x: 0, z: 0 }, { id: 'L7', x: 9000, z: 0 }] : []),
    corteoPossibile: () => true, nomeLuogo: (id) => (id === 'L7' ? 'Castel Prova' : null), sedeDi: (id) => (id === 'casata.C' ? { id: 'L9', x: 6000, z: 0 } : null),
  }), extra || {});
}

// ─── 1. Struttura ────────────────────────────────────────────────────────────
function destinazioni(s) {
  if (s.combat) return Incarichi.ESITI_SCONTRO.map(e => s.combat[e] || s.combat.altrimenti || 'fallito');
  if (s.caso) return s.caso.flatMap(c => [].concat(c.vai));
  return s.vai ? [].concat(s.vai) : [];
}
const fattiProdotti = new Set();
for (const d of Object.values(Incarichi.catalogo)) {
  for (const r of [d.ricompensa, d.fallimento, d.rinuncia]) if (r && r.fatto) fattiProdotti.add(r.fatto);
  for (const t of Object.values(d.tappe)) for (const s of t.opzioni) {
    if (s.fatto) fattiProdotti.add(s.fatto);
    if (s.ricompensa && s.ricompensa.fatto) fattiProdotti.add(s.ricompensa.fatto);
    for (const c of s.caso || []) if (c.ricompensa && c.ricompensa.fatto) fattiProdotti.add(c.ricompensa.fatto);
  }
}
function struttura(def) {
  const id = def.id, tappe = def.tappe || {};
  if (!['veglia', 'errante'].includes(def.fase)) err(id, `fase sconosciuta «${def.fase}»`);
  if (!def.titolo) err(id, 'senza titolo');
  if (!(def.rischio >= 1 && def.rischio <= 5)) err(id, 'rischio da 1 a 5 mancante');
  if (def.committente && def.committente !== 'casata') err(id, `committente sconosciuto «${def.committente}»`);
  if (def.genere && !Incarichi.GENERI.includes(def.genere)) err(id, `genere sconosciuto «${def.genere}»`);
  // Libro delle Cronache (G6, js/libro.js legge def.libro): una frase per esito, segnaposti {K} {L} {A}; facoltativo.
  // Entra nel Libro chi ha peso ≥ 4: forzato, o rischio + 2 (committente casata) + 1 (consiglio, mediazione).
  const lb = def.libro;
  if (lb) {
    if (def.arco) err(id, 'libro: le trame entrano nel Libro dai capitoli (data/archi.js), non da qui');
    if (lb.peso != null && !(lb.peso >= 0 && lb.peso <= 10)) err(id, 'libro.peso da 0 a 10');
    const peso = lb.peso ?? (def.rischio + (def.committente === 'casata' ? 2 : 0) + (['consiglio', 'mediazione'].includes(def.genere) ? 1 : 0));
    if (peso < 4) err(id, `libro: frasi scritte ma peso ${peso} < 4, nel Libro non entrano`);
    for (const k of ['riuscito', 'fallito']) {
      const f = lb[k];
      if (typeof f !== 'string' || !f) { err(id, `libro.${k}: manca la frase`); continue; }
      for (const m of f.match(/\{[^}]*\}/g) || []) {
        const [x, prep] = m.slice(1, -1).split(':');
        if (!['K', 'L', 'A'].includes(x) || (prep && (x !== 'A' || !['di', 'a', 'da', 'per', 'contro', 'con', 'fra', 'su', 'in'].includes(prep)))) err(id, `libro.${k}: segnaposto sconosciuto ${m}`);
        if (x === 'A' && def.committente !== 'casata') err(id, `libro.${k}: ${m} senza committente casata`);
      }
      if (!f.includes('{K}')) err(id, `libro.${k}: frase senza il cavaliere {K}`);
      if (!/[.!?]$/.test(f)) err(id, `libro.${k}: frase senza punto finale`);
    }
  }
  const o = def.offerta && def.offerta.dove;
  if (def.arco) {
    if (!['campagna', 'profezia'].includes(def.arco)) err(id, `arco sconosciuto «${def.arco}»`);
    if (def.offerta) err(id, 'un capitolo d\'arco non ha offerta (comincia da sé)');
    if (def.scadenza) err(id, 'un capitolo d\'arco non scade');
    if (def.fase !== 'errante') err(id, 'i capitoli d\'arco sono dopo l\'investitura');
  } else if (!o || !Incarichi.RUOLI_PORTA.includes(o.porta)) err(id, 'offerta senza una porta nota');
  if (o && o.luogo && !LUOGHI.includes(o.luogo)) err(id, `luogo d'offerta sconosciuto «${o.luogo}»`);
  if (def.fase === 'veglia' && o && (o.luogo || 'partenza') !== 'partenza') err(id, 'nella Veglia gli incarichi stanno nel borgo di partenza');
  if (def.fase === 'veglia' && def.committente) err(id, 'nella Veglia niente committenti di casata (incarichi semplici)');
  for (const e of def.esclude || []) if (!Incarichi.catalogo[e]) err(id, `esclude un incarico inesistente «${e}»`);
  if (def.offerta && def.offerta.guerra && def.committente !== 'casata') err(id, 'guerra: serve un committente di casata');
  const guerraIn = (r) => r && r.guerra != null;
  if ([def.ricompensa, def.fallimento, def.rinuncia].some(guerraIn) && !(def.offerta && def.offerta.guerra)) err(id, 'ricompensa.guerra senza offerta.guerra');
  if (def.ricompensa && def.ricompensa.guerra && def.ricompensa.rep && def.ricompensa.rep.committente) err(id, 'ricompensa.guerra dà già la stima: niente rep.committente');
  const nz = def.offerta && def.offerta.notizia;
  if (nz) {
    if (!Array.isArray(nz.tipi) || !nz.tipi.length || nz.tipi.some(t => !TIPI_FATTO.some(f => f === t || f.startsWith(t + '.')))) err(id, 'notizia: tipi di fatto sconosciuti');
    if (!(nz.entro > 0) || !(nz.eta > 0)) err(id, 'notizia: servono «entro» (m) ed «eta» (Passi)');
    if (nz.casata === 'qui' && def.committente !== 'casata') err(id, 'notizia: «casata: qui» senza committente di casata');
    if (def.fase === 'veglia') err(id, 'notizia: nella Veglia il mondo non si muove ancora');
    if (/\{luogoNotizia\}/.test(def.offerta.voce?.testo ?? '')) err(id, 'notizia: la voce negli avvisi non riempie {luogoNotizia}');
  } else if (JSON.stringify(def, (k, v) => (typeof v === 'function' ? undefined : v)).includes('{luogoNotizia}')) err(id, '{luogoNotizia} senza notizia');
  // Varianti della voce (main.js voceIncarico): solo i nomi dei dintorni di valoriVoci; composte con tutti i nomi e senza
  // nessuno, nessuna graffa rimasta; senza nomi resta sempre almeno un modello (il testo).
  if (def.offerta && def.offerta.voce) {
    const Vc = G('Voci'), V = def.offerta.voce, NOMI = ['borgo', 'villaggio', 'signore', 'casata', 'luogo'];
    if (V.varianti && !Array.isArray(V.varianti)) err(id, 'voce.varianti: una lista di modelli');
    const pieni = { borgo: 'Borgo', villaggio: 'Villa', signore: 'Aldo', casata: 'Casata Prova', luogo: 'Altrove' };
    for (const t of [V.testo, ...(V.varianti || [])]) {
      for (const m of t.matchAll(/\{(\w+)\}/g)) if (!NOMI.includes(m[1].toLowerCase())) err(id, `voce: segnaposto sconosciuto {${m[1]}}`);
      for (const v of [pieni, {}]) for (let k = 0; k < 6; k++) {
        if (!Vc.puo(t, v)) continue;
        const x = Vc.componi(t, v);
        if (/[{}|\u0000]/.test(x) || !/[.!?»]$/.test(x)) err(id, `voce: «${x}» composta male`);
      }
    }
    if (!Vc.puo(V.testo, {})) err(id, 'voce: il testo chiede nomi dei dintorni (serve un modello che vada sempre)');
  }
  // G6: ricompense per il seguito. insegna solo con serveApprendista; covo solo con una tappa al covo.
  const ricompense = [def.ricompensa, def.fallimento, ...Object.values(tappe).flatMap(t => (t.opzioni || []).flatMap(s => [s.ricompensa, ...(s.caso || []).map(c => c.ricompensa)]))].filter(Boolean);
  if (ricompense.some(r => r.insegna) && !def.serveApprendista) err(id, 'ricompensa.insegna senza serveApprendista');
  if (ricompense.some(r => r.insegna && !(r.insegna > 0 && r.insegna <= 15))) err(id, 'ricompensa.insegna fuori da 1–15 punti');
  if (ricompense.some(r => r.covo) && !Object.values(tappe).some(t => t.dove && t.dove.covo)) err(id, 'ricompensa.covo senza una tappa al covo');
  if (def.serveApprendista && def.genere !== 'addestramento') err(id, 'serveApprendista in un incarico che non è di addestramento');
  // Lotto 8: {alleato} e le tappe alla sede dell'alleata solo con offerta.alleato (che vuole un committente di casata).
  const conAlleato = !!(def.offerta && def.offerta.alleato);
  if (conAlleato && def.committente !== 'casata') err(id, 'offerta.alleato senza committente di casata');
  if (conAlleato && !(def.offerta.alleato.entro > 0 && def.offerta.alleato.entro <= 40000)) err(id, 'offerta.alleato: serve «entro» (m), al più 40 km');
  if (!conAlleato && JSON.stringify(def, (k, v) => (typeof v === 'function' ? undefined : v)).includes('{alleato}')) err(id, '{alleato} senza offerta.alleato');
  for (const [tid, t] of Object.entries(tappe)) {
    if (t.dove && t.dove.luogo === 'alleato' && !(t.dove.porta && conAlleato)) err(id, `tappa ${tid}: «luogo: alleato» vuole una porta e offerta.alleato`);
  }
  if (conAlleato && !Object.values(tappe).some(t => t.dove && t.dove.luogo === 'alleato')) err(id, 'offerta.alleato senza una tappa alla sede dell\'alleata');
  // Lotto 8: il corteo (offerta.corteo ↔ una tappa di scorta al corteo, committente di casata).
  const conCorteo = !!(def.offerta && def.offerta.corteo);
  if (conCorteo && def.committente !== 'casata') err(id, 'offerta.corteo senza committente di casata');
  if (conCorteo && !(def.offerta.corteo.entro > 0 && def.offerta.corteo.entro <= 40000)) err(id, 'offerta.corteo: serve «entro» (m), al più 40 km');
  if (conCorteo !== Object.values(tappe).some(t => t.dove && t.dove.corteo)) err(id, 'offerta.corteo e la tappa di scorta al corteo vanno insieme');
  for (const [tid, t] of Object.entries(tappe)) {
    if (t.dove && t.dove.corteo && !t.dove.scorta) err(id, `tappa ${tid}: «corteo» va con «scorta»`);
    if (t.dove && t.dove.luogo === 'corteo' && !(t.dove.porta && conCorteo)) err(id, `tappa ${tid}: «luogo: corteo» vuole una porta e offerta.corteo`);
    if (t.tratto != null && !(t.dove.scorta && t.tratto >= 1000 && t.tratto <= 8000 && t.esiti && t.esiti.tratto)) err(id, `tappa ${tid}: «tratto» (1–8 km) va con la scorta e l'esito «tratto»`);
  }
  if (!conCorteo && JSON.stringify(def, (k, v) => (typeof v === 'function' ? undefined : v)).includes('{metaCorteo}')) err(id, '{metaCorteo} senza offerta.corteo');
  for (const t0 of [].concat(def.inizio)) {
    if (!tappe[t0]) err(id, `tappa d'inizio «${t0}» inesistente`);
    else if (tappe[t0].dove.qui) err(id, 'una tappa d\'inizio non può essere «qui»');
  }
  // «chiusa», «riuscito», «fallito» come destinazione sono parole del motore: una tappa con quel nome non si apre mai con vai.
  for (const nome of ['chiusa', 'riuscito', 'fallito']) if (tappe[nome] && Object.values(tappe).some(t => (t.opzioni || []).some(s => destinazioni(s).includes(nome))))
    err(id, `la tappa «${nome}» ha il nome di una parola del motore: «vai: '${nome}'» non la apre`);
  for (const [tid, t] of Object.entries(tappe)) {
    const dove = t.dove || {};
    const tipi = ['porta', 'sito', 'fuori', 'qui', 'carro', 'scorta', 'notizia', 'covo', 'approdo'].filter(k => dove[k]);
    if (tipi.length !== 1) err(id, `tappa ${tid}: «dove» deve avere uno solo fra porta, sito, fuori, qui, carro, scorta, notizia, covo, approdo`);
    // Il guado (effetto 'attraversa', main.js): solo in una tappa «fuori» che chiede un fiume vicino (dove.fiume).
    if (dove.fiume && !dove.fuori) err(id, `tappa ${tid}: «fiume» va con «fuori»`);
    const guada = JSON.stringify(t.opzioni || [], (k, v) => (typeof v === 'function' ? undefined : v)).includes('"attraversa"');
    if (guada && !dove.fiume) err(id, `tappa ${tid}: un guado («attraversa») senza dove.fiume: si aprirebbe lontano dall'acqua`);
    if (dove.fiume) {
      const ist = { id, aperte: [tid], fatte: [], origine: { x: 0, z: 0 }, legami: {}, dentro: {} };
      const att = Incarichi.attivi; Incarichi.attivi = [ist];
      const oraVa = Incarichi.oraVa; Incarichi.oraVa = () => true;
      const senza = Incarichi.tappaQui({ x: 5000, z: 0, neiLuoghi: false, fiume: () => false });
      ist.dentro = {};
      const con = Incarichi.tappaQui({ x: 5000, z: 0, neiLuoghi: false, fiume: () => true });
      Incarichi.attivi = att; Incarichi.oraVa = oraVa;
      if (senza) err(id, `tappa ${tid}: si apre senza fiume vicino`);
      if (!con) err(id, `tappa ${tid}: non si apre con il fiume vicino`);
    }
    if (dove.approdo && dove.approdo !== true && dove.approdo !== 'altra') err(id, `tappa ${tid}: approdo è true o 'altra'`);
    if (dove.approdo === true && !(dove.entro > 0 && dove.entro <= 15000)) err(id, `tappa ${tid}: l'approdo vuole «entro» (m), al più 15 km`);
    if (dove.approdo === 'altra' && Object.values(tappe).filter(u => u.dove && u.dove.approdo === true).length !== 1) err(id, `tappa ${tid}: l'altra riva vuole una e una sola tappa all'approdo`);
    if (dove.covo && !(dove.entro > 0)) err(id, `tappa ${tid}: il covo più vicino senza «entro» può essere lontanissimo`);
    if (dove.covo && def.genere !== 'covo') err(id, `tappa ${tid}: una tappa al covo in un incarico di genere «${def.genere || 'azione'}»`);
    if (dove.notizia && !(def.offerta && def.offerta.notizia)) err(id, `tappa ${tid}: va al luogo di una notizia, ma l'offerta non ne chiede una`);
    if (dove.scorta) {
      const e = t.esiti || {};
      // Lotto 8: il corteo non «ricomincia» (rinasce da sé dopo un caricamento).
      const servono = ['arrivato', 'sparito', 'abbandonato', ...(dove.corteo ? [] : ['ricomincia']), ...(dove.insegui ? ['raggiunto'] : [])];
      for (const k of servono) if (!e[k]) err(id, `tappa ${tid}: la scorta non dice dove va con «${k}»`);
      for (const [k, d] of Object.entries(e)) {
        if (![...servono, ...(dove.insegui ? [] : ['agguato']), ...(t.tratto ? ['tratto'] : [])].includes(k)) err(id, `tappa ${tid}: esito di scorta sconosciuto «${k}»`);
        if (!FINI.has(d) && !tappe[d]) err(id, `tappa ${tid}: esito «${k}» verso «${d}» inesistente`);
      }
      if (e.ricomincia && tappe[e.ricomincia] && !tappe[e.ricomincia].dove.carro) err(id, `tappa ${tid}: «ricomincia» deve tornare a una tappa che trova un carro`);
    }
    if (dove.porta && !Incarichi.RUOLI_PORTA.includes(dove.porta)) err(id, `tappa ${tid}: porta sconosciuta «${dove.porta}»`);
    if (dove.sito && (!Array.isArray(dove.sito) || dove.sito.some(x => !TIPI_SITO.includes(x)))) err(id, `tappa ${tid}: tipo di sito sconosciuto`);
    // persona: chi aspetta alla meta (main.js la fa comparire; ruoli dei modelli di persone3d / abitanti3d NOMI_RUOLI).
    if (t.persona && (!dove.sito || !RUOLI_PERSONA.includes(t.persona.ruolo) || typeof t.persona.nome !== 'string' || !t.persona.nome))
      err(id, `tappa ${tid}: persona malformata (serve dove.sito, un ruolo noto e un nome)`);
    // variante: solo coi posti naturali, e fra le varianti di Naturali (compreso il masso erratico).
    if (dove.variante && (!dove.sito?.includes('naturale') || dove.variante.some(v => !G('Naturali').di(v)))) err(id, `tappa ${tid}: variante sconosciuta`);
    if (dove.sito && !(dove.max || dove.entro)) err(id, `tappa ${tid}: un sito senza «entro» né «max» può finire lontanissimo`);
    if (dove.max > 15000) err(id, `tappa ${tid}: «max» oltre 15 km (a piedi è più di un'ora reale)`);
    if (!ORE.includes(t.ore)) err(id, `tappa ${tid}: ore sconosciute «${t.ore}»`);
    if (!t.testo) err(id, `tappa ${tid}: senza testo`);
    if (!t.proposito) err(id, `tappa ${tid}: senza proposito per il diario`);
    for (const a of t.attende || []) if (!tappe[a]) err(id, `tappa ${tid}: attende una tappa inesistente «${a}»`);
    if (!(t.opzioni || []).length && !dove.scorta) err(id, `tappa ${tid}: senza scelte`);
    if (dove.qui && t.opzioni.some(s => Incarichi.ferma(s))) err(id, `tappa ${tid}: una tappa «qui» non può avere «Non ora»`);
    if (dove.qui && t.attende) err(id, `tappa ${tid}: una tappa «qui» non può attendere`);
    for (const s of t.opzioni || []) {
      if (!s.text) err(id, `tappa ${tid}: scelta senza testo`);
      if ([s.vai, s.caso, s.combat].filter(Boolean).length > 1) err(id, `tappa ${tid}, «${s.text}»: vai, caso e combat si escludono`);
      if (s.caso && Math.abs(s.caso.reduce((a, c) => a + c.p, 0) - 1) > 1e-9) err(id, `tappa ${tid}, «${s.text}»: le probabilità non fanno 1`);
      if (s.combat && !Enemies.catalog[s.combat.enemy]) err(id, `tappa ${tid}: nemico sconosciuto «${s.combat.enemy}»`);
      if (s.combat) for (const k of Object.keys(s.combat)) {
        if (!['enemy', 'terrain', 'altrimenti', ...Incarichi.ESITI_SCONTRO].includes(k)) err(id, `tappa ${tid}: esito di scontro sconosciuto «${k}»`);
      }
      if (s.serveFatto && !fattiProdotti.has(s.serveFatto)) err(id, `tappa ${tid}: il fatto «${s.serveFatto}» non lo lascia nessuno`);
      for (const d of destinazioni(s)) if (!FINI.has(d) && d !== 'chiusa' && !tappe[d]) err(id, `tappa ${tid}, «${s.text}»: destinazione «${d}» inesistente`);
      for (const e of s.effects || []) if (typeof e !== 'function' && e.type === 'combat') err(id, `tappa ${tid}: gli scontri vanno in «combat»`);
    }
  }
}

// ─── 2. Tutti gli stati ──────────────────────────────────────────────────────
// Stato = istantanea di cavaliere, calendario e incarichi. Si esplora a grafo (ogni stato una volta sola, per chiave
// senza Forza, Salute e ora: le scelte sono forzate), quindi le tappe in qualunque ordine non esplodono.
function istantanea() {
  return JSON.stringify({ k: { oro: Knight.oro, onore: Knight.onore, rep: Knight.reputazione, zaino: Knight.zaino, equip: Knight.equip,
    forza: Knight.forza, salute: Knight.salute, volonta: Knight.volonta, primaSangue: Knight.primaSangue },
    cal: Calendar.toJSON(), inc: Incarichi.toJSON() });
}
function ripristina(s) {
  const d = JSON.parse(s);
  Object.assign(Knight, { oro: d.k.oro, onore: d.k.onore, reputazione: d.k.rep, zaino: d.k.zaino, equip: d.k.equip,
    forza: d.k.forza, salute: d.k.salute, volonta: d.k.volonta, primaSangue: d.k.primaSangue });
  Calendar.fromJSON(d.cal);
  Incarichi.fromJSON(d.inc);
}
function chiave() {
  const a = Incarichi.attivi[0];
  return JSON.stringify([a ? [a.aperte.slice().sort(), a.fatte.slice().sort()] : Incarichi.chiusi.at(-1).esito,
    Knight.oro, Knight.onore, Knight.reputazione.map(r => r.id + r.val).sort(), Incarichi.fatti.slice().sort(), Incarichi.espInAttesa,
    Knight.zaino.length]);
}
const repDi = (id) => Knight.repDi(id);
function esplora(def, stato, fattiNoti) {
  const lim = Incarichi.LIMITI[def.fase](def.rischio || 1);
  preparaFase(def.fase, stato);
  oraOfferta();
  const ctx = () => contesto(def);
  const salvaF = Incarichi._inFinestra;
  Incarichi._inFinestra = () => true;
  const ist = prendi(def, ctx());
  Incarichi._inFinestra = salvaF;
  if (!ist) return null;
  // Oggetti dell'incarico (fagotti, lettere…): nello zaino mentre è aperto, fuori alla fine; mai oggetti del catalogo.
  const oggetti = new Set([def.oggetto, ...Object.values(def.tappe).flatMap(t => [t.prende, ...(t.opzioni || []).flatMap(o => [o.oggetto, ...(o.caso || []).map(c => c.oggetto)])])].filter(Boolean));
  for (const n of oggetti) if (G('Items').catalog[n]) err(def.id, `oggetto dell'incarico «${n}» è anche nel catalogo (si venderebbe)`);
  if (def.oggetto && !Knight.zaino.includes(def.oggetto)) err(def.id, `(${stato}) accettato, ma «${def.oggetto}» non è nello zaino`);
  Incarichi.fatti = fattiNoti.slice();
  const base = { oro: Knight.oro, onore: Knight.onore, esp: 0 };
  const visti = new Set(), giocate = new Set(), fini = { riuscito: 0, fallito: 0 };
  const est = { oro: [Infinity, -Infinity], onore: [Infinity, -Infinity], esp: [Infinity, -Infinity], rep: [Infinity, -Infinity] };
  const pila = [istantanea()];
  const salvaRng = Incarichi.rng, salvaAuto = Combat.resolveAuto;
  let stati = 0;
  try {
    while (pila.length) {
      const s = pila.pop();
      ripristina(s);
      const k = chiave();
      if (visti.has(k)) continue;
      visti.add(k);
      if (++stati > 20000) { err(def.id, 'più di 20000 stati: troppo ramificato?'); break; }
      const a = Incarichi.attivi[0];
      if (a && a.oggetto && !Knight.zaino.includes(a.oggetto)) err(def.id, `(${stato}) incarico aperto, ma «${a.oggetto}» non è nello zaino`);
      if (!a) for (const n of oggetti) if (Knight.zaino.includes(n)) err(def.id, `(${stato}) finito, ma «${n}» è ancora nello zaino`);
      if (!a) {   // fine
        const esito = Incarichi.chiusi.at(-1).esito;
        fini[esito === 'riuscito' ? 'riuscito' : 'fallito']++;
        const m = { oro: Knight.oro - base.oro, onore: Knight.onore - base.onore, esp: Incarichi.espInAttesa,
          rep: Math.max(Math.abs(repDi('casata.A')), Math.abs(repDi('casata.B'))) };
        for (const x of ['oro', 'onore', 'esp', 'rep']) { est[x][0] = Math.min(est[x][0], m[x]); est[x][1] = Math.max(est[x][1], m[x]); }
        if (m.oro > lim.oro) err(def.id, `(${stato}) oro +${m.oro} oltre il limite ${lim.oro}`);
        if (Math.abs(m.onore) > lim.onore) err(def.id, `(${stato}) Onore ${m.onore} oltre ±${lim.onore}`);
        if (m.esp > lim.esperienza || m.esp < 0) err(def.id, `(${stato}) Esperienza ${m.esp} fuori dai limiti (${lim.esperienza})`);
        if (m.rep > lim.rep) err(def.id, `(${stato}) reputazione ±${m.rep} oltre ±${lim.rep}`);
        continue;
      }
      const attive = Incarichi.tappeAttive(a);
      if (!attive.length) { err(def.id, `(${stato}) vicolo cieco: nessuna tappa giocabile (aperte ${a.aperte}, fatte ${a.fatte})`); continue; }
      let mosse = 0;
      // Una tappa «qui» va giocata subito: nel gioco è l'unica carta.
      const qui = Incarichi.segueSubito(a);
      for (const tid of qui ? [qui] : attive) {
        ripristina(s);
        const t = Incarichi.tappa(Incarichi.attivi[0], tid);
        if (t.dove.scorta) {
          // Gli esiti li segnala il motore 3D: ognuno è una strada.
          for (const nome of Object.keys(t.esiti)) {
            ripristina(s);
            const ist2 = Incarichi.attivi[0];
            ist2.carro = 1;
            if (Incarichi.segnala(ist2, tid, nome, ctx())) { giocate.add(tid); mosse++; pila.push(istantanea()); }
          }
          continue;
        }
        oraA(oraPer(t.ore));
        const elenco = Incarichi.scelte(Incarichi.attivi[0], tid, ctx());
        const dopoOra = istantanea();
        elenco.forEach((e, iScelta) => {
          if (Incarichi.ferma(e.scelta) || !e.disponibile) return;
          const rami = e.scelta.combat ? Incarichi.ESITI_SCONTRO.length : e.scelta.caso ? e.scelta.caso.length : 1;
          for (let ramo = 0; ramo < rami; ramo++) {
            ripristina(dopoOra);
            const ist2 = Incarichi.attivi[0];
            const sc = Incarichi.scelte(ist2, tid, ctx())[iScelta].scelta;
            Incarichi.rng = () => { const c = sc.caso; let x = 0; for (let j = 0; j < ramo; j++) x += c[j].p; return x + c[ramo].p / 2; };
            Combat.resolveAuto = () => ({ esito: Incarichi.ESITI_SCONTRO[ramo], cronaca: [] });
            Events.applyEffects(Incarichi.effettiDi(ist2, tid, sc), ctx());
            giocate.add(tid);
            mosse++;
            pila.push(istantanea());
          }
        });
      }
      if (!mosse) {
        const m = `(${stato}) nessuna scelta disponibile in ${attive.join(', ')}`;
        if (def.scadenza) avvisi.push(`${def.id}: ${m}, si esce solo per scadenza`); else err(def.id, 'vicolo cieco ' + m);
      }
    }
  } catch (ex) {
    err(def.id, `(${stato}) eccezione: ${ex.stack}`);
  } finally {
    Incarichi.rng = salvaRng; Combat.resolveAuto = salvaAuto;
  }
  return { stati, fini, est, giocate };
}
function tuttiGliStati(def) {
  const tot = { stati: 0, fini: { riuscito: 0, fallito: 0 }, est: null, giocate: new Set() };
  let offerto = false;
  for (const stato of STATI_FASE[def.fase]) for (const fatti of [[], [...fattiProdotti]]) {
    const r = esplora(def, stato, fatti);
    if (!r) continue;
    offerto = true;
    tot.stati += r.stati; tot.fini.riuscito += r.fini.riuscito; tot.fini.fallito += r.fini.fallito;
    r.giocate.forEach(t => tot.giocate.add(t));
    if (!tot.est) tot.est = r.est;
    else for (const x of Object.keys(r.est)) { tot.est[x][0] = Math.min(tot.est[x][0], r.est[x][0]); tot.est[x][1] = Math.max(tot.est[x][1], r.est[x][1]); }
  }
  if (!offerto) { err(def.id, 'non si offre in nessuno stato del cavaliere'); return null; }
  for (const t of Object.keys(def.tappe)) if (!tot.giocate.has(t)) err(def.id, `la tappa ${t} non si gioca mai`);
  if (!tot.fini.riuscito) err(def.id, 'non si può completare');
  if (!tot.fini.fallito && !def.scadenza) err(def.id, 'non si può fallire');
  return tot;
}

// ─── 3. Scadenza e rinuncia ──────────────────────────────────────────────────
function accettaPerProva(def) {
  preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
  oraOfferta();
  const salvaF = Incarichi._inFinestra;
  Incarichi._inFinestra = () => true;
  const ist = prendi(def, contesto(def));
  Incarichi._inFinestra = salvaF;
  return ist;
}
// G6: un capitolo d'arco comincia con Incarichi.avvia (nel luogo del contesto), gli altri si accettano alla porta.
const prendi = (def, ctx) => (def.arco ? Incarichi.avvia(def.id, ctx, ctx.luogo) : Incarichi.accetta(def.id, ctx));
function scadenzaERinuncia(def) {
  if (def.arco) {
    const ist = accettaPerProva(def);
    if (!ist) { err(def.id, 'il capitolo non si avvia'); return; }
    if (ist.scade != null) err(def.id, 'un capitolo d\'arco non scade');
    Incarichi.rinuncia(ist, contesto(def));
    if (!Incarichi.aperto(def.id)) err(def.id, 'un capitolo d\'arco non si rinuncia');
    if (Incarichi.offribile(def, contesto(def))) err(def.id, 'un capitolo d\'arco non si offre alle porte');
    return;
  }
  if (def.scadenza && accettaPerProva(def)) {
    Calendar.avanzaMinuti(def.scadenza - 1);
    Incarichi.tick(contesto(def));
    if (!Incarichi.aperto(def.id)) err(def.id, 'scaduto prima del tempo');
    const oro0 = Knight.oro, esp0 = Incarichi.espInAttesa + (Knight.esperienza || 0);
    Calendar.avanzaMinuti(2);
    Incarichi.tick(contesto(def));
    if (Incarichi.aperto(def.id)) err(def.id, 'non scade');
    // Alla scadenza l'incarico fallisce: niente paga del successo (segnalazione dell'utente, 12/12/2026).
    const f = def.fallimento || {};
    if (Knight.oro - oro0 > (f.oro || 0)) err(def.id, `alla scadenza paga ${Knight.oro - oro0} oro (come una riuscita)`);
    if ((def.ricompensa || {}).esperienza && Incarichi.espInAttesa + (Knight.esperienza || 0) - esp0 >= def.ricompensa.esperienza && !(f.esperienza >= def.ricompensa.esperienza))
      err(def.id, 'alla scadenza dà l\'Esperienza della riuscita');
    else if (Incarichi.chiusi.at(-1).esito !== 'scaduto') err(def.id, 'la scadenza non chiude come «scaduto»');
  }
  const ist = accettaPerProva(def);
  if (!ist) return;
  const onore0 = Knight.onore;
  Incarichi.rinuncia(ist, contesto(def));
  if (Incarichi.aperto(def.id) || Incarichi.chiusi.at(-1).esito !== 'rinunciato') err(def.id, 'la rinuncia non chiude');
  const lim = Incarichi.LIMITI[def.fase](def.rischio || 1);
  if (Knight.onore - onore0 > 0) err(def.id, 'rinunciare non può dare Onore');
  if (Math.abs(Knight.onore - onore0) > lim.onore || Math.abs(Knight.repDi('casata.A')) > lim.rep) err(def.id, 'la rinuncia costa oltre i limiti');
}

// ─── 4. Simulazione e rischio ────────────────────────────────────────────────
function simula(def, n = 400) {
  const conti = { riuscito: 0, fallito: 0 };
  for (let p = 0; p < n; p++) {
    const ist = (() => { preparaFase(def.fase, STATI_FASE[def.fase][p % STATI_FASE[def.fase].length]); oraOfferta();
      const f = Incarichi._inFinestra; Incarichi._inFinestra = () => true; const i = prendi(def, contesto(def)); Incarichi._inFinestra = f; return i; })();
    if (!ist) continue;
    for (let k = 0; k < 60 && Incarichi.attivi.includes(ist); k++) {
      const q = Incarichi.segueSubito(ist), att = Incarichi.tappeAttive(ist);
      const tid = q || att[(Math.random() * att.length) | 0];
      const tt = Incarichi.tappa(ist, tid);
      if (tt.dove.scorta) {
        // Simulazione: arriva il più delle volte, a volte un agguato, di rado si perde il carro.
        const r = Math.random();
        if (tt.dove.insegui) { Incarichi.segnala(ist, tid, r < 0.75 ? 'raggiunto' : r < 0.9 ? 'arrivato' : 'abbandonato', contesto(def)); continue; }
        Incarichi.segnala(ist, tid, ist.agguatoFatto || r < 0.4 ? (r < 0.9 || ist.agguatoFatto ? 'arrivato' : 'abbandonato') : (r < 0.9 ? 'agguato' : 'sparito'), contesto(def));
        continue;
      }
      oraA(oraPer(tt.ore));
      const ok = Incarichi.scelte(ist, tid, contesto(def)).filter(e => e.disponibile && !Incarichi.ferma(e.scelta));
      if (!ok.length) break;
      const e = ok[(Math.random() * ok.length) | 0];
      Events.applyEffects(Incarichi.effettiDi(ist, tid, e.scelta), contesto(def));
    }
    if (Incarichi.attivi.includes(ist)) continue;
    conti[Incarichi.chiusi.at(-1).esito === 'riuscito' ? 'riuscito' : 'fallito']++;
  }
  if (!conti.riuscito) err(def.id, `simulazione: mai riuscito in ${n} partite`);
  return conti;
}
// Sconfitte (sconfitta o morte) su 500 scontri per lo stato più debole che può avere l'incarico.
function perditeScontri(def) {
  const stato = STATI_FASE[def.fase].find(st => { preparaFase(def.fase, st); oraOfferta(); return !def.requisiti || def.requisiti(contesto(def)); })
    || STATI_FASE[def.fase].at(-1);
  const out = [];
  for (const [tid, t] of Object.entries(def.tappe)) for (const s of t.opzioni) {
    if (!s.combat) continue;
    const c = {};
    let ferite = 0;
    for (let k = 0; k < 500; k++) {
      preparaFase(def.fase, stato);
      const r = Combat.resolveAuto({ enemy: s.combat.enemy, terrain: 1, knight: Knight });
      c[r.esito] = (c[r.esito] || 0) + 1;
      ferite += Knight.salute.max - Knight.salute.cur;
    }
    out.push({ tid, stato, enemy: s.combat.enemy, perdite: ((c.sconfitta || 0) + (c.morte || 0)) / 500, vittorie: (c.vittoria || 0) / 500, ferite: ferite / 500 });
  }
  return out;
}
/** Rischio misurato (1–5): scontri sì o no, quanto si perde e quanta Salute si lascia negli scontri (+1 da 10 % di
 *  sconfitte o 15 di Salute in media, +1 da 30 % di sconfitte), quanto spesso si fallisce scegliendo a caso (+1 dal 50 %). */
function rischioMisurato(scontri, sim) {
  const perdita = Math.max(0, ...scontri.map(s => s.perdite));
  const fallisce = sim.fallito / Math.max(1, sim.riuscito + sim.fallito);
  const ferite = Math.max(0, ...scontri.map(s => s.ferite));
  return Math.min(5, 1 + (scontri.length ? 1 : 0) + (perdita >= 0.1 || ferite >= 15 ? 1 : 0) + (perdita >= 0.3 ? 1 : 0) + (fallisce >= 0.5 ? 1 : 0));
}

// ─── 5. Offerte: finestra e rivali ───────────────────────────────────────────
function offerte(def, peso = 1) {
  if (def.arco) return;
  const p = Math.min(1, (def.offerta.prob == null ? 1 : def.offerta.prob) * peso);
  const A = G('Archi'), pesoPrima = A.pesoIncarico;
  A.pesoIncarico = () => peso;                       // l'età del cavaliere (G6): qui un peso fisso
  preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
  oraOfferta();
  let si = 0, n = 0;
  for (let f = 0; f < 40; f++) for (let l = 0; l < 10; l++) {
    Incarichi.reset();
    for (const x of def.serveFatti || []) Incarichi.impara(x);
    const ctx = contesto(def, { luogo: { ...luogoPer(def), id: 'L' + l } });
    // Finestra f: si sposta il tempo di f finestre intere.
    const salva = Incarichi.minutiOra;
    const base = salva.call(Incarichi) % Incarichi.MINUTI_GIORNO;
    Incarichi.minutiOra = () => f * (def.offerta.durata || 3) * Incarichi.MINUTI_GIORNO + base;
    if (Incarichi.offribile(def, ctx)) si++;
    Incarichi.minutiOra = salva;
    n++;
  }
  A.pesoIncarico = pesoPrima;
  if (Math.abs(si / n - p) > 0.12) err(def.id, `l'offerta c'è il ${Math.round(si / n * 100)} % delle volte invece del ${p * 100} %`);
}
function rivali() {
  const conCasata = Object.values(Incarichi.catalogo).filter(d => d.committente === 'casata');
  if (!conCasata.length) return;
  const def = conCasata[0];
  preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
  oraA(1);
  const f = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
  Incarichi.accetta(def.id, contesto(def));
  // Un secondo incarico per la casata rivale (stessa definizione, copia con id diverso).
  const copia = { ...def, id: def.id + '.copia' };
  Incarichi.registra(copia);
  const ctxB = contesto(def, { casataDi: () => CASATE['casata.B'] });
  if (!Incarichi.conflitti(copia, ctxB).length) err(def.id, 'lavorare per la rivale non viene notato');
  Incarichi.accetta(copia.id, ctxB);
  if (Knight.repDi('casata.A') !== -1) err(def.id, 'lavorare per la rivale non costa stima al primo committente');
  delete Incarichi.catalogo[copia.id];
  Incarichi._inFinestra = f;
}

// Scala della stima (docs/FACTIONS.md §4b): incarico compiuto +1 (rischio 4–5: +2), fallito o abbandonato −1; una
// scelta che tradisce il committente fino a −3. Vale per la ricompensa e le fini dell'incarico, e per ogni scelta.
function scalaStima(def) {
  if (def.committente !== 'casata') return;
  const su = def.rischio >= 4 ? 2 : 1;
  const r = def.ricompensa?.rep?.committente, f = def.fallimento?.rep?.committente, n = (def.rinuncia || Incarichi.RINUNCIA).rep?.committente;
  if (r != null && r !== su) err(def.id, `stima del compiuto ${r}, la scala dice +${su}`);
  if (f != null && f !== -1) err(def.id, `stima del fallito ${f}, la scala dice −1`);
  if (n != null && n !== -1) err(def.id, `stima dell'abbandono ${n}, la scala dice −1`);
  for (const t of Object.values(def.tappe)) for (const o of t.opzioni) for (const q of [o, ...(o.caso || [])]) {
    const v = q.ricompensa?.rep?.committente;
    if (v != null && (v > su || v < -3)) err(def.id, `«${o.text}»: stima ${v} fuori scala (−3…+${su})`);
  }
}

// ─── 6. Salvataggio ──────────────────────────────────────────────────────────
function salvataggio(def) {
  const ist = accettaPerProva(def);
  if (!ist) return;
  const json = JSON.parse(JSON.stringify(Incarichi.toJSON()));
  Incarichi.reset();
  Incarichi.fromJSON(json);
  const r = Incarichi.aperto(def.id);
  if (!r || JSON.stringify(r.aperte) !== JSON.stringify(ist.aperte) || JSON.stringify(r.legami) !== JSON.stringify(ist.legami)) err(def.id, 'non sopravvive al salvataggio');
}

// ─── 7. Mondi veri ───────────────────────────────────────────────────────────
let raggioSitoG = () => null;        // siti.js raggioSito, letto in mondi()
async function mondi(semi) {
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  globalThis.VIAGGIO ??= G('VIAGGIO');                // viaggio.js legge le costanti di config.js
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade, aggiungiTraghetti, precalcolaStrade, attraversamentiBlocco }, { fiumiFini }, { aggiungiSiti, completaSiti, raggioSito, luoghiLungoStrade, aggiungiNaturali },
    { generaCasate, verificaCasate }, { componenteViaggio, cercaPercorso }, { pianteVillaggi }, { aggiungiNomi }, Ind] =
    await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'fazioni.js', 'viaggio.js', 'villaggi.js', 'nomi.js', 'indicazioni.js'].map(imp));
  raggioSitoG = raggioSito;
  const righe = [], nonOfferti = {};
  let tot = { offerte: 0, mete: 0, irraggiungibili: 0, escluse: 0, campione: 0, campioneKo: 0, salvataggi: 0, primi: [], primiKm: 0, porteMancanti: 0, villaggi: 0, villaggiVuoti: 0, lavoro: [], arrivi: 0, arriviKo: 0, guadi: 0, guadiMancati: 0, guadiFuori: 0 };
  for (const seme of semi) {
    const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
    aggiungiTraghetti(carta);
    // Le piante dei villaggi, come nel Worker (lavoratore.js): dicono quali porte ci sono (Incarichi.serviziSito).
    if (!SENZA_PIANTE) { precalcolaStrade(carta); luoghiLungoStrade(carta); aggiungiNaturali(carta); pianteVillaggi(carta); }
    // Posti naturali trovati e sentiti (cardine, 20/12/2026): ognuno lo sa la gente di un luogo abitato (Naturali.perLuogo);
    // in un luogo al più S.perGiorno voci al giorno, dal posto più vicino. La zona della voce contiene il posto senza esservi
    // centrata. Misura: quota dei posti raccontabili entro N giorni passati nel loro luogo; distanza posto–luogo.
    if (!SENZA_PIANTE) {
      const N = G('Naturali'), S = N.S, per = N.perLuogo(carta), nat = carta.siti.filter(q => q.tipo === 'naturale' && N.di(q));
      const T = tot.naturali ??= { n: 0, assegnati: 0, giorni: [], dist: [], zoneKo: 0, perLuogo: [] };
      T.n += nat.length;
      const luoghiPos = new Map([...carta.luoghi.map(l => ['l' + l.id, l]), ...carta.siti.filter(q => q.tipo === 'villaggio').map(q => ['s' + q.id, q])]);
      for (const [id, a] of per) {
        T.assegnati += a.length; T.perLuogo.push(a.length);
        const l = luoghiPos.get(id);
        a.forEach((q, i) => {
          T.giorni.push(Math.floor(i / S.perGiorno) + 1); T.dist.push(Math.hypot(q.x - l.x, q.z - l.z));
          const z = N.zona(q), d = Math.hypot(z.x - q.x, z.z - q.z);
          if (d > z.r * S.zona.scarto[1] + 1e-6 || d < z.r * S.zona.scarto[0] - 1e-6 || JSON.stringify(N.zona(q)) !== JSON.stringify(z)) T.zoneKo++;
        });
      }
      if (T.assegnati !== T.n) err('naturali', `seme ${seme}: ${T.n - T.assegnati} posti naturali che nessun luogo conosce`);
    }
    const comp = (q) => componenteViaggio(carta, q.x, q.z);
    const raggiungibile = (a, b) => { const ca = comp(a); return ca >= 0 && ca === comp(b); };
    const campione = [];
    carta.seme ??= seme;
    const f = generaCasate(carta), v = verificaCasate(carta, f);
    if (!v.ok) errori.push(`seme ${seme}: casate: ${v.errori.join(', ')}`);
    const p = carta.luoghi.find(l => l.partenza);
    // I luoghi con le porte, come li vede il motore 3D: rocche e città (borghi) e villaggi.
    const luoghi = [...carta.luoghi.filter(l => l.tipo === 'rocca' || l.tipo === 'citta').map(l => ({ id: 'l' + l.id, x: l.x, z: l.z, tipo: 'borgo', partenza: !!l.partenza })),
      ...carta.luoghi.filter(l => l.tipo === 'monastero').map(l => ({ id: 'l' + l.id, x: l.x, z: l.z, tipo: 'monastero', partenza: false })),
      ...carta.siti.filter(s => s.tipo === 'villaggio').map(s => ({ id: 's' + s.id, x: s.x, z: s.z, tipo: 'villaggio', partenza: false,
        sito: 'villaggio', servizi: Incarichi.serviziSito(s) })),
      // Mulini e osterie contano come villaggi (luogoInfo in main.js), con le loro porte (Incarichi.serviziSito).
      ...carta.siti.filter(s => ['mulino', 'osteria', 'cappella'].includes(s.tipo)).map(s => ({ id: 's' + s.id, x: s.x, z: s.z, tipo: 'villaggio', partenza: false,
        sito: s.tipo, servizi: Incarichi.serviziSito(s) }))]
      .map(l => ({ ...l, dalPartenza: Math.hypot(l.x - p.x, l.z - p.z) }));
    const conti = [];
    for (const def of Object.values(Incarichi.catalogo)) {
      if (def.arco) continue;                          // i capitoli d'arco li avvia la macchina degli archi (G6)
      let n = 0, distMax = 0;
      for (const luogo of luoghi) {
        preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
        defCorrente = def; oraOfferta();
        // G6: il covo del cavaliere = il sito abbandonato o la rovina raggiungibile più vicina (come un covo ripreso).
        const sc = Incarichi.sitoVicino(carta.siti, ['abbandonato', 'rovina'], 15000, luogo, (s) => raggiungibile(luogo, s));
        const base = { luogo, seguito: seguitoProva(sc ? [{ id: sc.id, x: sc.x, z: sc.z, nome: 'Covo', tipo: sc.tipo }] : []),
          casataDi: (x, z) => f.casataDi(x, z), rivaleDi: (id) => { const r = f.rivali(id)[0]; return r ? f.perId.get(r) : null; } };
        // G4: in guerra con la prima rivale (offerta.guerra).
        base.guerraDi = (id) => { const r = f.rivali(id)[0]; return r ? { id: 'g.' + id, contro: r } : null; };
        // Lotto 8: alleanze e sedi vere (come sedeDiCasata in main.js).
        base.alleatiDi = (id) => f.alleati(id);
        // Lotto 8: i castelli della casata; le strade da carro le sa solo carri3d.js: qui basta la rete di viaggio.
        base.luoghiDi = (id) => (f.perId.get(id)?.rocche ?? []).map(n => carta.luoghi.find(q => q.id === n)).filter(Boolean).map(l => ({ id: 'l' + l.id, x: l.x, z: l.z }));
        base.corteoPossibile = (a, b) => raggiungibile(a, b);
        base.trovaApprodo = (entro, da) => Incarichi.approdoVicino(carta.traghetti, entro, da, (q) => raggiungibile(da, q));
        base.sedeDi = (id) => { const c = f.perId.get(id), l = c && carta.luoghi.find(q => q.id === c.sede); return l ? { id: 'l' + l.id, x: l.x, z: l.z } : null; };
        // G4: il fatto di una notizia nel luogo abitato più vicino oltre 1,5 km (le casate di lì e di qui coinvolte).
        if (def.offerta.notizia) {
          const n = def.offerta.notizia;
          const altro = luoghi.filter(q => q !== luogo && Math.hypot(q.x - luogo.x, q.z - luogo.z) > 1500)
            .reduce((m, q) => (!m || Math.hypot(q.x - luogo.x, q.z - luogo.z) < Math.hypot(m.x - luogo.x, m.z - luogo.z) ? q : m), null);
          const spp = G('CALENDAR').SECONDI_PER_PASSO;
          base.notizie = () => (altro ? [{ certezza: 'certa', fatto: { id: 'm.' + altro.id, tipo: n.tipi[0], passo: Incarichi.minutiOra() * 60 / spp,
            x: altro.x, z: altro.z, casate: [f.casataDi(altro.x, altro.z)?.id, f.casataDi(luogo.x, luogo.z)?.id].filter(Boolean), nomeLuogo: 'x' } }] : []);
        }
        // Come il motore 3D (main.js, trovaSito e ctxIncarichi): siti scelti fra quelli raggiungibili, porta di partenza raggiungibile.
        const ctx = contesto(def, { ...base, raggiungibile, partenza: p,
          trovaSito: (tipi, entro, da, f) => { const q = Incarichi.sitoVicino(carta.siti, tipi, entro, da, (s) => raggiungibile(da, s) && (!f || f(s))); return q && { ...q, raggio: raggioSitoG(q) }; } });
        const ctx0 = contesto(def, { ...base, trovaSito: (tipi, entro, da, f) => Incarichi.sitoVicino(carta.siti, tipi, entro, da, f) });
        if (def.giurata) Knight.signore = f.casataDi(luogo.x, luogo.z)?.id ?? null;   // giurato alla casata del luogo
        const fw = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
        const ok = Incarichi.offribile(def, ctx), ok0 = Incarichi.offribile(def, ctx0);
        Incarichi._inFinestra = fw;
        if (ok0 && !ok) tot.escluse++;
        if (!ok) continue;
        // Nessuna offerta (né voce, che passa da offribile) a una porta che nel luogo non c'è.
        if (luogo.servizi) for (const x of [def.offerta.dove, ...Object.values(def.tappe).map(t => t.dove)]) {
          if (x.porta && (x === def.offerta.dove || !x.luogo || x.luogo === 'origine') && !luogo.servizi.includes(x.porta)) {
            tot.porteMancanti++; err(def.id, `seme ${seme}: offerto a ${luogo.id}, che non ha la porta «${x.porta}»`);
          }
        }
        n++; tot.offerte++;
        const mete = [];
        for (const t of Object.values(def.tappe)) {
          if (t.dove.sito) {
            const q = Incarichi._sito(ctx, t.dove, luogo), oltre = q && t.dove.max && Math.hypot(q.x - luogo.x, q.z - luogo.z) > t.dove.max;
            if ((q && !oltre) || !t.dove.facoltativa) mete.push(q);
          }
          if (t.dove.notizia) mete.push(Incarichi._notiziaPer(def, ctx));
          if (t.dove.covo) mete.push(Incarichi.covoVicino(ctx, t.dove.entro, luogo));
          if (t.dove.luogo === 'alleato') mete.push(Incarichi.chiPer(def, ctx).alleato.sede);
          if (t.dove.corteo) mete.push(Incarichi.chiPer(def, ctx).corteo.a);
          if (t.dove.approdo === true) { const ap = ctx.trovaApprodo(t.dove.entro, luogo); mete.push(ap); if (Object.values(def.tappe).some(u => u.dove.approdo === 'altra')) mete.push(ap.altra); }
          if (t.dove.porta && t.dove.luogo === 'partenza') mete.push(p);
        }
        for (const s of mete) {
          tot.mete++;
          distMax = Math.max(distMax, Math.hypot(s.x - luogo.x, s.z - luogo.z));
          if (!raggiungibile(luogo, s)) { tot.irraggiungibili++; err(def.id, `seme ${seme}: meta irraggiungibile da ${luogo.id}`); }
          else if (s !== p && campione.length < 12 && Math.random() < 0.05) campione.push([luogo, s]);
        }
        // Arrivando alla meta la tappa si apre (segnalazione dell'utente, 12/12/2026): accettato (al primo luogo che lo
        // offre), ogni tappa con un sito legato si apre in quel punto, a un'ora che le va e con le tappe attese fatte; la
        // meta si raggiunge. Le mete alternative ci sono tutte e due, quando c'è anche la facoltativa.
        if (n === 1 && !def.arco) {
          const fw2 = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
          const ist = Incarichi.accetta(def.id, ctx);
          Incarichi._inFinestra = fw2;
          if (!ist) err(def.id, `seme ${seme}: offerto a ${luogo.id} ma non si accetta`);
          else {
            const oraVa = Incarichi.oraVa;
            const alt = Object.entries(def.tappe).filter(([, t]) => t.dove.alternativa);
            if (alt.length && !alt.some(([tid]) => ist.legami[tid] && ist.aperte.includes(tid))) err(def.id, `seme ${seme}: accettato senza nessuna delle mete alternative`);
            for (const [tid, t] of Object.entries(def.tappe)) {
              if (!t.dove.sito) continue;
              const m = ist.legami[tid];
              if (!m) { if (!t.dove.facoltativa) err(def.id, `seme ${seme}: tappa ${tid} senza meta`); continue; }
              tot.arrivi++;
              if (!raggiungibile(luogo, m)) { err(def.id, `seme ${seme}: tappa ${tid}, meta irraggiungibile`); continue; }
              if (t.dove.servizio && !t.dove.preferito && !(Incarichi.serviziSito(carta.siti.find(q => q.id === m.id)) || []).includes(t.dove.servizio))
                err(def.id, `seme ${seme}: tappa ${tid}, la meta non ha «${t.dove.servizio}»`);
              // Si entra nel luogo dal bordo (raggio del sito), prima della scadenza. Le tappe aperte dall'inizio così come
              // sono dopo l'accettazione; le altre aperte a mano, con le tappe attese fatte.
              const salva = { aperte: ist.aperte, fatte: ist.fatte, dentro: ist.dentro };
              const subito = ist.aperte.includes(tid);
              if (!subito) { ist.aperte = [tid]; ist.fatte = [...(t.attende || [])]; }
              ist.dentro = {};
              Incarichi.oraVa = () => true;
              if (ist.scade != null && Incarichi.minutiOra() >= ist.scade) err(def.id, `seme ${seme}: scaduto prima di arrivare`);
              const q = Incarichi.tappaQui({ x: m.x + (m.raggio || 0) + 5, z: m.z, neiLuoghi: true, carri: [], fiume: () => null });
              Incarichi.oraVa = oraVa;
              Object.assign(ist, salva);
              if (!q || q.tid !== tid) { tot.arriviKo++; err(def.id, `seme ${seme}: arrivati alla meta di ${tid}, la tappa non si apre`); }
            }
          }
          Incarichi.reset();
        }
      }
      // Senza piante (--senza-piante) non ci sono i posti naturali (aggiungiNaturali vuole il tracciato fine delle strade).
      const naturale = Object.values(def.tappe).some((t) => t.dove.sito?.includes('naturale'));
      if (!n && !(SENZA_PIANTE && naturale)) (nonOfferti[def.id] = nonOfferti[def.id] || []).push(seme);
      conti.push(`${def.id} ${n} luoghi${distMax ? `, siti fino a ${(distMax / 1000).toFixed(1)} km` : ''}`);
    }
    // I primi incarichi (Incarichi.PRIMI): nel borgo di partenza, con la Storia appena cominciata, quanti si offrono e
    // quanto lontano mandano. Nessuna meta oltre PRIMI.entro; almeno uno dopo l'investitura.
    {
      Incarichi.PRIMI.errante = primiErrante;
      const lp = luoghi.find(l => l.partenza), quanti = { veglia: 0, errante: 0 };
      let lontano = 0;
      for (const def of Object.values(Incarichi.catalogo)) {
        if (def.arco) continue;
        preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
        defCorrente = def; oraOfferta();
        const ctx = contesto(def, { luogo: lp, raggiungibile, partenza: p, casataDi: (x, z) => f.casataDi(x, z),
          rivaleDi: (id) => { const r = f.rivali(id)[0]; return r ? f.perId.get(r) : null; },
          trovaApprodo: (entro, da) => Incarichi.approdoVicino(carta.traghetti, entro, da, (q) => raggiungibile(da, q)),
          trovaSito: (tipi, entro, da, f) => { const q = Incarichi.sitoVicino(carta.siti, tipi, entro, da, (s) => raggiungibile(da, s) && (!f || f(s))); return q && { ...q, raggio: raggioSitoG(q) }; } });
        const fw = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
        const ok = Incarichi.offribile(def, ctx);
        Incarichi._inFinestra = fw;
        if (!ok) continue;
        quanti[def.fase]++;
        for (const t of Object.values(def.tappe)) if (t.dove.sito) {
          const s = Incarichi._sito(ctx, t.dove, lp); if (!s) continue; const d = Math.hypot(s.x - lp.x, s.z - lp.z);
          lontano = Math.max(lontano, d);
          if (d > Incarichi.PRIMI.entro && !t.dove.facoltativa) err(def.id, `seme ${seme}: primo incarico con una meta a ${(d / 1000).toFixed(1)} km`);
        }
      }
      Incarichi.PRIMI.errante = 0;
      // Veglia, «farsi conoscere nel contado»: i luoghi che il consiglio nomina (vegliaLavoriVicini) hanno una porta di
      // lavoro; quanti ce ne sono vicino al borgo di partenza (ne servono VEGLIA_SOGLIA_CONTADO).
      const lav = G('vegliaLavoriVicini')(carta.siti, p, [], (s) => raggiungibile(p, s), 99, Incarichi.PRIMI.entro);
      for (const l of lav) if (!(Incarichi.serviziSito(l.sito) || []).some(r => G('VEGLIA_PORTE_LAVORO').includes(r))) err('veglia.contado', `seme ${seme}: ${l.id} nominato senza lavoro`);
      const voce = G('vegliaConsigli')({ knight: { ...Knight, rango: 'garzone', addestramento: 1, contado: [], salute: { cur: 100, max: 100 }, forza: { cur: 100 } },
        ora: 1, mangiato: true, pastoNelloZaino: true, presenti: null, lavoro: lav.slice(0, 2).map(l => ({ ...l, nome: 'X', dove: 'qui' })) }).find(c => c.luoghi);
      if (voce && voce.luoghi.some(id => !lav.some(l => l.id === id))) err('veglia.contado', `seme ${seme}: il consiglio nomina un luogo senza lavoro`);
      for (const l of luoghi.filter(q => q.sito === 'villaggio')) { tot.villaggi++; if (!l.servizi.length) tot.villaggiVuoti++; }
      tot.lavoro.push(lav.length);
      if (lav.length < G('VEGLIA_SOGLIA_CONTADO')) avvisi.push(`seme ${seme}: nel contado (entro ${Incarichi.PRIMI.entro / 1000} km) solo ${lav.length} luoghi con un lavoro a giornata`);
      tot.primi.push(`${quanti.veglia}+${quanti.errante}`); tot.primiKm = Math.max(tot.primiKm, lontano);
      if (!quanti.errante) avvisi.push(`seme ${seme}: dopo l'investitura nessun incarico vicino nel borgo di partenza`);
      if (quanti.veglia < 3) avvisi.push(`seme ${seme}: nella Veglia solo ${quanti.veglia} incarichi`);
    }
    // Il guado degli incarichi (Incarichi.guadoDavanti, segnalazione dell'utente, 12/12/2026): si apre solo davanti a un
    // attraversamento della strada, andando verso la meta. Su ogni attraversamento: 15 m prima, verso la meta di là → sì;
    // 80–150 m di fianco (lungo il corso d'acqua, lontano dalla strada) o voltati indietro → no. In più 2000 posizioni a caso:
    // ogni volta che si apre, un attraversamento è entro GUADO.entro.
    if (!SENZA_PIANTE) {
      const R = Math.max(carta.cols, carta.rows) * carta.cella;
      const tutti = attraversamentiBlocco(carta, R / 2, R / 2, R).map(a => ({ ...a, x0: a.x0 + R / 2, z0: a.z0 + R / 2, x1: a.x1 + R / 2, z1: a.z1 + R / 2 }));
      const rel = (x, z) => tutti.filter(a => Math.hypot((a.x0 + a.x1) / 2 - x, (a.z0 + a.z1) / 2 - z) < 150)
        .map(a => ({ ...a, x0: a.x0 - x, z0: a.z0 - z, x1: a.x1 - x, z1: a.z1 - z }));
      const E = Incarichi.GUADO.entro;
      for (const a of tutti.slice(0, 60)) {
        const mx = (a.x0 + a.x1) / 2, mz = (a.z0 + a.z1) / 2, l = Math.hypot(a.x1 - a.x0, a.z1 - a.z0) || 1, ux = (a.x1 - a.x0) / l, uz = (a.z1 - a.z0) / l;
        const verso = Math.atan2(ux, uz), px = mx - ux * 15, pz = mz - uz * 15, meta = [{ x: mx + ux * 2000, z: mz + uz * 2000 }];
        tot.guadi++;
        if (!Incarichi.guadoDavanti({ x: px, z: pz }, verso, 1.4, rel(px, pz), meta)) tot.guadiMancati++;
        if (Incarichi.guadoDavanti({ x: px, z: pz }, verso + Math.PI, 1.4, rel(px, pz), meta)) { tot.guadiFuori++; err('guado', `seme ${seme}: si apre voltando le spalle all'acqua`); }
        for (const k of [80, 150]) for (const sg of [-1, 1]) {
          const qx = mx - uz * k * sg, qz = mz + ux * k * sg;   // di fianco alla strada, lungo il corso
          // Lì accanto può passare un'altra strada (o la stessa, che torna sul corso): allora il guado è giusto.
          const altro = tutti.some(b => b !== a && Math.hypot((b.x0 + b.x1) / 2 - qx, (b.z0 + b.z1) / 2 - qz) <= E + 1);
          if (!altro && Incarichi.guadoDavanti({ x: qx, z: qz }, verso, 1.4, rel(qx, qz), meta)) { tot.guadiFuori++; err('guado', `seme ${seme}: si apre a ${k} m dalla strada`); }
        }
      }
      for (let i = 0; i < 2000; i++) {
        const x = Math.random() * R, z = Math.random() * R, verso = Math.random() * Math.PI * 2;
        const meta = [{ x: x + Math.sin(verso) * 3000, z: z + Math.cos(verso) * 3000 }];
        if (Incarichi.guadoDavanti({ x, z }, verso, 1.4, rel(x, z), meta)
          && !tutti.some(a => Math.hypot((a.x0 + a.x1) / 2 - x, (a.z0 + a.z1) / 2 - z) <= E + 1)) { tot.guadiFuori++; err('guado', `seme ${seme}: aperto lontano da un attraversamento`); }
      }
    }
    // Il percorso vero (cercaPercorso, con i traghetti) su un campione delle mete offerte: deve esistere.
    for (const [a, b] of campione) {
      tot.campione++;
      if (!cercaPercorso(carta, a, b)) { tot.campioneKo++; err('mete', `seme ${seme}: nessun percorso da ${a.id} a un sito ${b.tipo}`); }
    }
    // Salvataggio con un posto che non c'è più: si carica, e l'incarico si annulla senza costi.
    // Spunti delle voci (Incarichi.spunto): ogni grotta del mondo ne prende uno, che si risolve una volta sola frugandola
    // e rende il ritrovamento promesso; gli altri siti non ne prendono; si salvano con la partita.
    {
      const Gr = G('Grotta'), grotte = carta.siti.filter(s => s.tipo === 'grotta');
      Incarichi.reset();
      for (const g of grotte) {
        tot.grotte = (tot.grotte || 0) + 1;
        if (!Incarichi.spunto(g, 'grotta.voce', 1) || Incarichi.spunto(g, 'grotta.voce', 2)) err('spunti', `seme ${seme}: grotta ${g.id}, spunto non legato (o legato due volte)`);
      }
      const altro = carta.siti.find(s => s.tipo !== 'grotta');
      if (altro && Incarichi.spunto(altro, 'grotta.voce', 1)) err('spunti', `seme ${seme}: spunto della grotta legato a un ${altro.tipo}`);
      const salvati = JSON.parse(JSON.stringify(Incarichi.toJSON()));
      Incarichi.reset(); Incarichi.fromJSON(salvati);
      for (const g of grotte) {
        const x = Incarichi.spuntoDi(g.id, 'grotta.voce', true), r = Gr.esplora({ spunto: !!x });
        if (!x || r.esito !== 'spunto' || !(r.oro >= Gr.P.spunto[0])) { tot.spuntiKo = (tot.spuntiKo || 0) + 1; err('spunti', `seme ${seme}: grotta ${g.id}, lo spunto non si risolve`); }
        if (Incarichi.spuntoDi(g.id, 'grotta.voce')) err('spunti', `seme ${seme}: grotta ${g.id}, lo spunto resta dopo averlo risolto`);
      }
      Incarichi.reset();
    }
    salvataggioMondoCambiato(carta, seme, p, raggiungibile) && tot.salvataggi++;
    indicazioni(carta, Ind, aggiungiNomi, seme, tot);
    if (!SEMI || semi.length <= 3) righe.push(`seme ${seme}: ${f.casate.length} casate, ${v.rivalita} rivalità; ${conti.join('; ')}`);
  }
  for (const [id, ss] of Object.entries(nonOfferti)) {
    if (ss.length * 2 > semi.length) err(id, `non si offre in nessun luogo in ${ss.length} mondi su ${semi.length}`);
    else avvisi.push(`${id}: non si offre in nessun luogo in ${ss.length} mondi su ${semi.length} (${ss.join(', ')})`);
  }
  righe.push(`mondi ${semi.length}: ${tot.offerte} offerte (luogo × incarico), ${tot.mete} mete, ${tot.irraggiungibili} irraggiungibili, ` +
    `${tot.escluse} offerte tolte perché la meta non si raggiunge; percorso vero su ${tot.campione} mete del campione, ${tot.campioneKo} senza; ` +
    `salvataggi con un posto mancante caricati: ${tot.salvataggi}/${semi.length}`);
  righe.push(`spunti delle voci: ${tot.grotte || 0} grotte, ognuna con lo spunto legato e risolto; ${tot.spuntiKo || 0} che non si risolvono`);
  righe.push(`servizi dei villaggi${SENZA_PIANTE ? ' (senza piante: dalla dimensione)' : ''}: ${tot.villaggi} villaggi, ${tot.villaggiVuoti} senza porte; ` +
    `offerte a porte mancanti ${tot.porteMancanti}; luoghi di lavoro nel contado (entro ${Incarichi.PRIMI.entro / 1000} km), per mondo: ${tot.lavoro.join(' ')}`);
  if (!SENZA_PIANTE) righe.push(`guado degli incarichi: ${tot.guadi} attraversamenti provati, ${tot.guadiMancati} senza guado davanti, aperture lontano da un attraversamento ${tot.guadiFuori}`);
  const ind = tot.indicazioni;
  righe.push(`indicazioni descrittive: ${ind.siti} siti descritti, ${ind.unici} indicano un solo posto (${(ind.unici / ind.siti * 100).toFixed(1)}%), ` +
    `${ind.sbagli} sbagliate (la prova indipendente trova un altro posto o nessuno); peggior tipo: ${ind.peggiore}; ` +
    `remoti (oltre ${Ind.INDICAZIONI.luogo / 1000} km da un luogo con nome) ${ind.remoti}, unici ${ind.remotiUnici}`);
  if (tot.naturali) {
    const T = tot.naturali, q = (v, p) => [...v].sort((x, y) => x - y)[Math.min(v.length - 1, Math.floor(v.length * p))];
    const entro = (g) => (T.giorni.filter(x => x <= g).length / T.n * 100).toFixed(1);
    if (T.zoneKo) err('naturali', `${T.zoneKo} zone che non contengono il posto come devono (o non sempre uguali)`);
    righe.push(`posti naturali: ${T.n}, conosciuti da un luogo ${T.assegnati} (${(T.assegnati / T.n * 100).toFixed(1)}%); per luogo mediana ${q(T.perLuogo, 0.5)}, ` +
      `p90 ${q(T.perLuogo, 0.9)}, max ${Math.max(...T.perLuogo)}; raccontabili entro 1/2/3/5/7 giorni nel loro luogo: ${[1, 2, 3, 5, 7].map(entro).join('/')} %; ` +
      `distanza dal luogo mediana ${(q(T.dist, 0.5) / 1000).toFixed(1)} km, p90 ${(q(T.dist, 0.9) / 1000).toFixed(1)}, max ${(Math.max(...T.dist) / 1000).toFixed(1)}; zone sbagliate ${T.zoneKo}`);
  }
  righe.push(`arrivi alle mete: ${tot.arrivi} tappe con un sito provate (un incarico accettato per mondo e incarico), ${tot.arriviKo} che non si aprono`);
  righe.push(`primi incarichi nel borgo di partenza (Veglia+dopo l'investitura), per mondo: ${tot.primi.join(' ')}; meta più lontana ${(tot.primiKm / 1000).toFixed(1)} km`);
  return righe;
}

/**
 * Indicazioni descrittive (js/mondo/indicazioni.js) su tutti i siti del mondo: la descrizione precisa, riletta da sola
 * (risolvi: tipo, settore, fascia, elementi, ordine), deve indicare quel sito e nessun altro; l'elemento detto c'è davvero.
 * Le non uniche (ripiego sul rombo) sono ammesse ma devono restare poche: errore sotto il 95% di un tipo comune, contando
 * i posti entro INDICAZIONI.luogo da un luogo con nome; quelli più remoti (pascoli d'alta quota a centinaia) a parte.
 */
function indicazioni(carta, Ind, aggiungiNomi, seme, tot) {
  if (!carta.luoghi.some(l => l.nome)) aggiungiNomi(carta);
  const t = tot.indicazioni ??= { siti: 0, unici: 0, sbagli: 0, peggiore: '', minimo: 1, remoti: 0, remotiUnici: 0 }, tipi = {};
  for (const s of carta.siti) {
    const d = Ind.descriviMeta(carta, s), remoto = !Ind.ancoraVicina(carta, s.x, s.z), q = tipi[s.tipo] ??= { n: 0, u: 0 };
    t.siti++; if (remoto) t.remoti++; else q.n++;
    if (!d.unico) continue;
    t.unici++; if (remoto) t.remotiUnici++; else q.u++;
    if (!d.chiave) continue;                           // un posto col suo nome
    const r = Ind.risolvi(carta, d.chiave);
    if (r.length !== 1 || r[0] !== s) { t.sbagli++; err('indicazioni', `seme ${seme}: «${d.testo}» indica ${r.length} posti`); }
  }
  for (const [tipo, q] of Object.entries(tipi)) {
    if (q.n < 30) continue;                            // tipi rari: pochi casi, la percentuale non dice nulla
    const f = q.u / q.n, testo = `${tipo} ${(f * 100).toFixed(1)}% (seme ${seme})`;
    if (f < t.minimo) { t.minimo = f; t.peggiore = testo; }
    if (f < 0.95) err('indicazioni', `${testo} di descrizioni uniche, sotto il 95%`);
  }
}

/** Un incarico con un sito accettato, poi il sito «sparisce» (id fuori dall'elenco): toJSON → fromJSON → controllaMondo. */
function salvataggioMondoCambiato(carta, seme, p, raggiungibile) {
  const fw = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
  let ist = null, def = null;
  for (def of Object.values(Incarichi.catalogo).filter(d => d.fase === 'errante' && !d.committente && !d.serveFatti && Object.values(d.tappe).some(t => t.dove.sito)))
  for (const l of ist ? [] : carta.luoghi.filter(l => l.tipo === 'rocca' || l.tipo === 'citta')) {
    preparaFase('errante', 'cavaliere');
    defCorrente = def; oraOfferta();
    const luogo = { id: 'l' + l.id, x: l.x, z: l.z, tipo: 'borgo', partenza: false, dalPartenza: 50000 };
    const ctx = contesto(def, { luogo, raggiungibile, partenza: p, casataDi: () => null, rivaleDi: () => null,
      trovaSito: (tipi, entro, da, f) => { const q = Incarichi.sitoVicino(carta.siti, tipi, entro, da, (s) => raggiungibile(da, s) && (!f || f(s))); return q && { ...q, raggio: raggioSitoG(q) }; } });
    if ((ist = Incarichi.accetta(def.id, ctx))) break;
  }
  if (ist) def = Incarichi.def(ist.id);
  Incarichi._inFinestra = fw;
  if (!ist) { err('salvataggio', `seme ${seme}: nessun incarico con un sito da provare`); return false; }
  for (const k of Object.keys(ist.legami)) ist.legami[k].id = carta.siti.length + 999;   // un sito che non esiste
  const blob = JSON.parse(JSON.stringify(Incarichi.toJSON()));
  const oro0 = Knight.oro, onore0 = Knight.onore;
  try {
    Incarichi.fromJSON(blob);
    const esiste = (q) => q.tipo === 'origine' || q.id == null || carta.siti.some(s => s.id === q.id && s.tipo === q.tipo);
    const via = Incarichi.controllaMondo(esiste);
    if (via.length !== 1 || Incarichi.attivi.length) { err('salvataggio', `seme ${seme}: l'incarico col posto mancante non si è annullato`); return false; }
    if (Incarichi.chiusi.at(-1).esito !== 'annullato') { err('salvataggio', `seme ${seme}: esito ${Incarichi.chiusi.at(-1).esito}`); return false; }
    if (Knight.oro !== oro0 || Knight.onore !== onore0) { err('salvataggio', `seme ${seme}: l'annullamento è costato qualcosa`); return false; }
    // Annullato non conta come finito: si può offrire di nuovo.
    if (Incarichi._finito(def, ist.origine.id)) { err('salvataggio', `seme ${seme}: dopo l'annullamento non si offre più`); return false; }
  } catch (e) { err('salvataggio', `seme ${seme}: ${e.message}`); return false; }
  return true;
}

// ─── 8. Eventi casuali ───────────────────────────────────────────────────────
const LIMITI_CASUALI = { oro: 12, onore: 1, salute: -16, forza: -15 };
function eventiCasuali() {
  const ruoli = new Set(['ovile', ...Object.values(G('VEGLIA_EDIFICI')).map(x => x.slice('veglia.'.length)), ...G('PORTE_ROCCA'),
    'banco', ...['frutta', 'pane', 'sacchi', 'stoffe', 'vasi'].map((m) => 'banco.' + m)]);   // banchi del mercato (js/data/mercato.js)
  const usanze = new Set(G('GUIDA_VOCI').map(v => v.id));
  const evs = Events.registry.filter(e => ['porta', 'sonno', 'nemica', 'traditore', 'scena', 'sosta'].includes(e.kind));
  const MINORI = ['casale', 'fienile', 'cappella', 'fonte', 'capanna', 'osteria'];   // main.js, SITI_MINORI
  const stati = [];
  for (const oro of [0, 2, 3, 6, 12, 40]) for (const cav of [false, true]) for (const zaino of [[], ['Pane e formaggio', 'Bende di lino'], 'pieno'])
    stati.push({ oro, cav, zaino });
  const righe = [];
  for (const ev of evs) {
    const id = ev.id;
    if (!ev.title || !ev.text) err(id, 'titolo o testo mancante');
    if (!ev.options || ev.options.length < 2) err(id, 'meno di due scelte');
    if (ev.guida && !usanze.has(ev.guida)) err(id, `usanza sconosciuta: ${ev.guida}`);
    if (ev.kind === 'porta') {
      for (const r of ev.where?.porte || []) if (!ruoli.has(r)) err(id, `porta sconosciuta: ${r}`);
      if (!ev.where?.porte?.length) err(id, 'nessuna porta');
      for (const l of ev.where?.luoghi || []) if (!['borgo', 'villaggio', 'monastero'].includes(l)) err(id, `luogo sconosciuto: ${l}`);
      // Secondo giro: where.siti (mulino, ovile) e where.stima = [min, max] (−5…+5), con la condition che la guarda.
      for (const x of ev.where?.siti || []) if (!['mulino', 'ovile', 'villaggio'].includes(x)) err(id, `sito sconosciuto: ${x}`);
      const st = ev.where?.stima;
      if (st && !(Array.isArray(st) && st.length === 2 && st[0] >= -5 && st[1] <= 5 && st[0] <= st[1])) err(id, 'where.stima: [min, max] fra −5 e +5');
      if (st && !ev.condition) err(id, 'where.stima senza condition');
    } else if (ev.kind === 'sonno') { for (const d of ev.where?.dove || []) if (!['taverna', 'fienile'].includes(d)) err(id, `sonno: posto sconosciuto ${d}`); }
    else if (ev.kind === 'traditore') { if (ev.where) err(id, 'traditore: niente filtri where'); }
    // Secondo giro: eventi nella Scena fuori dai luoghi (aggancio di G2 in main.js); where.biomes, codici World.BIOME.
    else if (ev.kind === 'scena') {
      for (const k of Object.keys(ev.where || {})) if (!['biomes', 'vicino'].includes(k)) err(id, `scena: filtro sconosciuto ${k}`);
      for (const b of ev.where?.biomes || []) if (![1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12].includes(b)) err(id, `scena: bioma sconosciuto ${b}`);
      for (const v of ev.where?.vicino || []) if (!MINORI.includes(v)) err(id, `scena: vicino a un sito sconosciuto ${v}`);
    }
    // Vagare: lo stato del giorno dei piccoli luoghi (main.js, situazioneDelGiorno), where.siti fra i piccoli luoghi.
    else if (ev.kind === 'sosta') {
      if (!ev.where?.siti?.length) err(id, 'sosta: nessun sito');
      for (const x of ev.where?.siti || []) if (!MINORI.includes(x)) err(id, `sosta: sito sconosciuto ${x}`);
    }
    else for (const k of Object.keys(ev.where || {})) if (!['riconosciuto', 'insegne'].includes(k)) err(id, `terra nemica: filtro sconosciuto ${k}`);
    if (!ev.cooldown) avvisi.push(`${id}: senza cooldown`);
    // Tetto dell'oro trovato vagando (Events.TETTO_VAGARE): un evento che dà più del tetto non si pescherebbe mai; lo
    // stato del giorno deve stare nel tetto della Veglia (anche lì c'è chi vaga).
    if (ev.kind === 'scena' || ev.kind === 'sosta') {
      const m = Events.oroMassimo(ev), T = Events.TETTO_VAGARE;
      if (m > T.dopo) err(id, `dà fino a ${m} oro, oltre il tetto del giorno (${T.dopo})`);
      if (ev.kind === 'sosta' && m > T.veglia) err(id, `stato del giorno con ${m} oro, oltre il tetto della Veglia (${T.veglia})`);
    }
    const nemici = [];
    const cerca = (effs) => { for (const e of effs || []) if (e && e.type === 'combat') { nemici.push(e.enemy); for (const k of ['onWin', 'onFlee', 'onSurrender', 'onDefeat', 'onDeath', 'onStallo']) cerca(e[k]); } };
    ev.options.forEach(o => cerca(o.effects));
    for (const n of nemici) if (!Enemies.get(n)) err(id, `nemico sconosciuto: ${n}`);
    let presenti = 0, prove = 0;
    const est = { oro: [0, 0], onore: [0, 0], salute: [0, 0] };
    // Terra nemica: il contesto di G3 (ctx.fazione), con e senza signore e insegne; di ventura, con il committente di un
    // contratto aperto al posto del signore.
    const padroni = [{ signore: 'casata.S', committente: null }, { signore: null, committente: 'casata.C' }, { signore: null, committente: null }];
    const fazioni = ev.kind === 'traditore' ? ['lama', 'ombra', 'conoscitore'].flatMap(tipo => [0, 1, 2].map(grado => ({ traditore: { id: 'ex.1', nome: 'Berto', tipo, grado } })))
      : ev.kind === 'scena' ? [true, false].map(v => ({ scenaStrada: v }))
      // Porte della rocca: con e senza casata, in guerra o no, con e senza una notizia da raccontare.
      : ev.where?.porte?.some(r => G('PORTE_ROCCA').includes(r)) ? [true, false].flatMap(guerra => [true, false].map(notizia => ({
        casata: { id: 'casata.Q', nome: 'Casata del Luogo' }, signore: null, committente: null, guerraProva: guerra, notiziaProva: notizia })))
      : ev.where?.stima ? [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(v => ({ casata: { id: 'casata.Q', nome: 'Casata del Luogo' }, signore: null, committente: null, stimaProva: v }))
      : ev.kind !== 'nemica' ? [null] : [true, false].flatMap(insegne => padroni.map(p => ({
      casata: { id: 'casata.N', nome: 'Casata Nemica' }, ...p, insegne, terraNemica: true, moltiplicatoreOstili: insegne ? 3 : 1.5,
      riconoscimento: insegne ? 1 : 0.3, porteChiuse: insegne })));
    for (const fz of fazioni) for (const st of stati) for (let ora = 0; ora < 8; ora++) {
      preparaFase('errante', 'cavaliere');
      oraA(ora);
      Knight.oro = st.oro;
      if (st.cav) { Knight.cavallo = G('Items').makeMount('ronzino'); Knight.inSella = true; }
      Knight.zaino = st.zaino === 'pieno' ? Array(Knight.postiZaino()).fill('Torcia') : [...st.zaino];
      const extra = !fz ? {} : fz.traditore ? fz : fz.scenaStrada != null ? {} : { fazione: fz };
      if (fz && fz.scenaStrada != null) {
        if (ev.inSella === false && st.cav) continue;
        extra.scena = { bioma: (ev.where?.biomes || [1])[0], momento: ora < 4 ? 'giorno' : ora === 4 ? 'sera' : 'notte',
          vicinoStrada: fz.scenaStrada, strada: { d: fz.scenaStrada ? 10 : 400, classe: fz.scenaStrada ? 'carrareccia' : '' }, inSella: st.cav, x: 0, z: 0 };
      }
      if (fz && fz.stimaProva != null) Knight.reputazione = [{ id: fz.casata.id, nome: fz.casata.nome, val: fz.stimaProva }];
      if (fz && fz.guerraProva != null) {
        extra.guerraDi = () => (fz.guerraProva ? { id: 'guerra.1', contro: 'casata.R' } : null);
        extra.nomeCasata = (cid) => (cid === 'casata.R' ? 'Casata Rivale' : cid);
        extra.raccontaNotizia = () => (fz.notiziaProva ? 'Si dice che al guado sia passato un esercito.' : null);
      }
      if (ev.where?.siti) extra.luogo = { id: 's1', tipo: 'villaggio', sito: ev.where.siti[0] };
      const ctx = Events._ctx(extra);
      if (ev.condition && !ev.condition(ctx)) continue;
      if (fz && fz.stimaProva != null && (fz.stimaProva < ev.where.stima[0] || fz.stimaProva > ev.where.stima[1])) err(id, `si presenta con la stima ${fz.stimaProva}, fuori da where.stima`);
      if (fz && !fz.traditore && ev.where?.insegne != null && ev.where.insegne !== fz.insegne) continue;
      if (typeof ev.text === 'function') ev.text(ctx);
      for (const o of ev.options) testo(o.text, ctx);
      presenti++;
      const disp = ev.options.filter(o => !o.prereq || o.prereq(ctx));
      if (!disp.length) err(id, `nessuna scelta disponibile (oro ${st.oro}, ora ${ora})`);
      const base = istantanea();
      for (const o of disp) for (let i = 0; i < 25; i++) {
        ripristina(base);
        const o0 = Knight.oro, on0 = Knight.onore, s0 = Knight.salute.cur, f0 = Knight.forza.cur;
        const rep0 = JSON.stringify(Knight.reputazione);
        try { Events.applyEffects(o.effects || [], extra); } catch (e) { err(id, `«${testo(o.text, ctx)}»: ${e.message}`); break; }
        for (const r of Knight.reputazione) {
          const prima = (JSON.parse(rep0).find(x => x.id === r.id) || { val: 0 }).val;
          if (Math.abs(r.val - prima) > 2) err(id, `«${testo(o.text, ctx)}»: stima di ${r.id} ${r.val - prima}`);
          if (fz && r.val !== prima && ![fz.casata.id, fz.signore, fz.committente].includes(r.id))
            err(id, `«${testo(o.text, ctx)}»: stima di ${r.id}, che qui non c'entra`);
        }
        prove++;
        const d = { oro: Knight.oro - o0, onore: Knight.onore - on0, salute: Knight.salute.cur - s0 };
        for (const k of Object.keys(est)) { est[k][0] = Math.min(est[k][0], d[k]); est[k][1] = Math.max(est[k][1], d[k]); }
        if (Math.abs(d.oro) > LIMITI_CASUALI.oro) err(id, `«${testo(o.text, ctx)}»: oro ${d.oro}`);
        if (Math.abs(d.onore) > LIMITI_CASUALI.onore) err(id, `«${testo(o.text, ctx)}»: Onore ${d.onore}`);
        if (Knight.oro < 0) err(id, `«${testo(o.text, ctx)}»: oro negativo`);
        if (Knight.zaino.length > Knight.postiZaino()) err(id, `«${testo(o.text, ctx)}»: zaino oltre i posti`);
        if (!nemici.length && d.salute < LIMITI_CASUALI.salute) err(id, `«${testo(o.text, ctx)}»: Salute ${d.salute}`);
        if (!nemici.length && Knight.forza.cur - f0 < LIMITI_CASUALI.forza) err(id, `«${testo(o.text, ctx)}»: Forza ${Knight.forza.cur - f0}`);
      }
    }
    if (!presenti) err(id, 'non si presenta in nessuno stato provato');
    righe.push(`${errori.some(x => x.startsWith(id + ':')) ? '✗' : '✓'} ${id} (${ev.kind}): in ${presenti}/${fazioni.length * stati.length * 8} stati, ${prove} prove; ` +
      `oro ${est.oro.join('…')}, Onore ${est.onore.join('…')}, Salute ${est.salute.join('…')}`);
  }
  conoscenzaNemica(evs);
  return { righe, n: evs.length };
}
/** Il nome della casata nemica si legge solo se il cavaliere ne ha notizia (Conoscenza, G3). */
// Riposo notturno (07/12/2026): in ogni tipo di luogo c'è dove dormire, in elenco anche di giorno con «(da Vespri)» e
// anche a porta chiusa (anchiChiuso); di sera si dorme davvero (ctx.dormi) e si paga il prezzo scritto.
function riposo() {
  const E = G('VEGLIA_EDIFICI');
  const posti = [['taverna', 'borgo', null], ['stalla', 'borgo', null], ['taverna', 'villaggio', 'villaggio'], ['chiesa', 'villaggio', 'villaggio'],
    ['foresteria', 'monastero', null], ['dormitorio', 'monastero', null], ['ospizio', 'villaggio', 'ospizio'], ['corpoGuardia', 'villaggio', 'sentinella']];
  for (const [tipo, luogoTipo, sito] of posti) {
    const ev = Events.getById(E[tipo]);
    if (!ev) { err('riposo', `${tipo}: nessun evento alla porta`); continue; }
    for (const ora of [1, 4, 6]) {
      preparaFase('errante', 'cavaliere'); oraA(ora); Knight.oro = 10;
      let dormito = null;
      const ctx = Events._ctx({ luogo: { id: 'l1', tipo: luogoTipo, sito, partenza: false, x: 0, z: 0 }, edificio: tipo,
        log: () => {}, dormi: (o) => { dormito = o; return 'dormi'; }, prezzoNotte: (q) => ({ letto: 3, fienile: 1, frati: 1, casa: 1 })[q],
        stimaSonno: (q) => `+${(q.forza || 0) + 9} Forza` });
      const notte = ev.options.filter(o => o.anchiChiuso && (!o.mostra || o.mostra(ctx)));
      if (!notte.length) { err('riposo', `${tipo} (${luogoTipo}): nessuna scelta per la notte`); break; }
      const o = notte[0], ok = !o.prereq || o.prereq(ctx), lab = typeof o.prereqLabel === 'function' ? o.prereqLabel(ctx) : o.prereqLabel;
      if (ora < 4 && (ok || !/Vespri/.test(lab || ''))) err('riposo', `${tipo}: di giorno dovrebbe dire «(da Vespri)»`);
      // Il recupero della notte nella scritta (main.js, testoSonno), solo da Vespri: lo stesso bonus che dà dormendo.
      if ((ora >= 4) !== /\+\d+ Forza/.test(testo(o.text, ctx))) err('riposo', `${tipo}: il recupero ${ora >= 4 ? 'manca' : 'compare di giorno'} nella scritta`);
      if (ora >= 4) {
        if (!ok) { err('riposo', `${tipo}: di sera non si può dormire (${lab})`); continue; }
        const oro = Knight.oro;
        for (const e of o.effects) if (typeof e === 'function') e(ctx);
        if (!dormito) err('riposo', `${tipo}: la scelta non fa dormire`);
        const prezzo = parseInt((testo(o.text, ctx).match(/(\d+) oro/) || [0, 0])[1], 10);
        if (oro - Knight.oro !== prezzo) err('riposo', `${tipo}: costa ${oro - Knight.oro}, la scritta dice ${prezzo}`);
        const scritto = +(testo(o.text, ctx).match(/\+(\d+) Forza/) || [0, -1])[1];
        if (scritto !== (dormito.forza || 0) + 9) err('riposo', `${tipo}: la scritta dice un recupero diverso dal letto`);
      }
    }
  }
  console.log('Riposo: ' + posti.length + ' porte provate di giorno, a Vespri e di notte');
  // Ripari lungo le strade (Riparo, events_poi.js): gratis, ma meno della capanna (e della taverna); guai rari; nemici veri.
  const Rp = G('Riparo'), Cp = G('Capanna');
  for (const [tipo, T] of Object.entries(Rp.TIPI)) {
    const n = T.notte.furto + T.notte.brigante + T.notte.animale;
    if (!(n > 0 && n <= 0.15)) err('riparo.' + tipo, `guai nella notte ${Math.round(n * 100)} % (fra 1 e 15 %)`);
    if (T.ristoro.forza > Cp.P.ristoro.forza || T.ristoro.salute > Cp.P.ristoro.salute) err('riparo.' + tipo, 'riposa più della capanna');
    for (const a of T.animali) if (!Enemies.get(a)) err('riparo.' + tipo, `nemico sconosciuto: ${a}`);
    const conti = { quieta: 0, furto: 0, brigante: 0, animale: 0 };
    for (let i = 0; i < 4000; i++) conti[Rp.notte(tipo)]++;
    if (Math.abs(conti.quieta / 4000 - (1 - n)) > 0.03) err('riparo.' + tipo, 'notte: frequenze sbagliate');
    if (!T.nome || !T.dove || !T.testo || !T.bene || !(T.sera || []).length) err('riparo.' + tipo, 'testi mancanti');
  }
  console.log('Ripari: ' + Object.keys(Rp.TIPI).join(', '));
  // Grotte da esplorare (Grotta, events_poi.js): esiti con le frequenze dette, oggetti e nemici veri, ritrovamenti modesti;
  // lo spunto rende di più del caso migliore; una grotta frugata aspetta `attesa` giorni.
  const Gr = G('Grotta'), Pg = Gr.P, contiG = {};
  if (Math.abs(Gr.ESITI.reduce((a, [, p]) => a + p, 0) - 1) > 1e-9) err('grotta', 'le probabilità degli esiti non fanno 1');
  for (const n of Gr.OGGETTI) if (!G('Items').catalog[n]) err('grotta', `oggetto sconosciuto: ${n}`);
  for (const a of Gr.ANIMALI) if (!Enemies.get(a)) err('grotta', `nemico sconosciuto: ${a}`);
  for (let i = 0; i < 20000; i++) {
    const r = Gr.esplora();
    contiG[r.esito] = (contiG[r.esito] || 0) + 1;
    if (!r.testo) err('grotta', `${r.esito}: senza testo`);
    if (r.oro != null && !(r.oro >= 1 && r.oro <= Pg.resti[1])) err('grotta', `${r.esito}: ${r.oro} oro`);
    if (r.salute != null && !(r.salute < 0 && -r.salute <= Pg.caduta[1])) err('grotta', `caduta: Salute ${r.salute}`);
  }
  for (const [id, p] of Gr.ESITI) if (Math.abs((contiG[id] || 0) / 20000 - p) > 0.02) err('grotta', `${id}: frequenza ${((contiG[id] || 0) / 200).toFixed(1)} %`);
  const sp = Gr.esplora({ spunto: true });
  if (sp.esito !== 'spunto' || !(sp.oro > Pg.resti[1] - 2 && sp.oro >= Pg.spunto[0])) err('grotta', 'lo spunto non rende più del caso');
  // Registro dei ristori (Events.ristori): ora canonica, giorno, giorni; la grotta frugata aspetta `attesa` giorni.
  {
    let N = 8; try { N = G('CALENDAR').PASSI_PER_GIORNO; } catch (e) { /* il calendario predefinito */ }
    const salvo = Events.ristori;
    Events.ristori = {};
    Events.segnaRistoro('r', 10.2);
    if (!Events.ristoroUsato('r', 'ora', 10.9) || Events.ristoroUsato('r', 'ora', 11)) err('ristori', 'ora canonica sbagliata');
    const g0 = Math.floor(10.2 / N) * N;
    if (!Events.ristoroUsato('r', 'giorno', g0 + N - 0.1) || Events.ristoroUsato('r', 'giorno', g0 + N)) err('ristori', 'giorno sbagliato');
    Events.segnaRistoro('g', 3 * N);
    if (!Events.ristoroUsato('g', Pg.attesa, (3 + Pg.attesa) * N - 0.5) || Events.ristoroUsato('g', Pg.attesa, (3 + Pg.attesa) * N)) err('grotta', 'attesa fra due esplorazioni sbagliata');
    const salvati = JSON.parse(JSON.stringify(Events.toJSON())); Events.ristori = {}; Events.fromJSON(salvati);
    if (Events.ristori.g !== 3 * N) err('ristori', 'il registro non si salva');
    Events.ristori = salvo;
  }
  // Nessuna scelta gratuita che ridà Forza o Salute senza limite (decisione dell'utente, 12/12/2026): ogni scelta degli
  // eventi alle porte (kind location, si ripetono) si gioca su un cavaliere stanco; se Forza o Salute salgono senza
  // spendere oro, senza dormire (la notte è già una per notte) e senza lavorare (`ore`), deve avere un limite.
  {
    let provate = 0, limitate = 0;
    for (const ev of Events.registry.filter(e => e.kind === 'location')) for (const o of ev.options || []) {
      if (!o.effects || !o.effects.length || o.ore) continue;
      const k0 = { forza: Knight.forza.cur, salute: Knight.salute.cur, oro: Knight.oro, zaino: Knight.zaino.slice() };
      Knight.forza.cur = 40; Knight.salute.cur = 40; Knight.oro = 50;
      let dormito = false;
      try {
        Events.applyEffects(o.effects.filter(e => typeof e === 'function' || (e.type !== 'combat' && e.type !== 'tempo')),
          { luogo: { id: 'l1', tipo: 'borgo', partenza: false, x: 0, z: 0 }, dormi: () => { dormito = true; return ''; }, mangia: (f) => { Knight.forza.cur += f || 0; return ''; },
            notizia: () => {}, prezzoNotte: () => 1, stimaSonno: () => '' });
      } catch (e) { /* scelte che vogliono il motore 3D: si guardano solo gli effetti scritti (Events.tipoRistoro) */ }
      const su = Knight.forza.cur > 40 || Knight.salute.cur > 40, gratis = Knight.oro >= 50;
      Object.assign(Knight, { oro: k0.oro, zaino: k0.zaino }); Knight.forza.cur = k0.forza; Knight.salute.cur = k0.salute;
      provate++;
      if (!su || !gratis || dormito) continue;
      if (Events.tipoRistoro(o)) limitate++;
      else err('ristori', `${ev.id}: «${typeof o.text === 'function' ? 'scelta' : o.text}» ridà Forza o Salute gratis senza limite`);
    }
    console.log(`Ristori gratuiti: ${provate} scelte alle porte provate, ${limitate} limitate (una per ora canonica nel luogo, o al giorno)`);
  }
  console.log(`Grotte: ${Object.entries(contiG).map(([k, n]) => `${k} ${(n / 200).toFixed(0)} %`).join(', ')}; spunto ${sp.oro} oro`);
  // Posti naturali singolari (Naturali, js/data/naturali.js): le 10 varianti del contratto col generatore, testi, scelte
  // con le probabilità che fanno 1, nemici veri, oro nel tetto della Veglia (si trova vagando), malus né troppo rari né
  // troppo spessi; un esito con più oro del rimasto oggi non si pesca; i requisiti delle scelte.
  {
    const N = G('Naturali'), T = Events.TETTO_VAGARE;
    const VARIANTI = ['albero', 'masso', 'polla', 'cascata', 'sperone', 'radura', 'alveare', 'stagno', 'tana', 'pietraIncisa'];
    const CAMPI = new Set(['p', 'testo', 'forza', 'salute', 'volonta', 'oro', 'pasto', 'rivela', 'traccia', 'nemico']);
    let esiti = 0, malus = 0;
    for (const v of VARIANTI) if (!N.di(v)) err('naturali', `variante mancante: ${v}`);
    // Il masso: forma 'erratico' (senza foro) o 'forato'; un mondo vecchio senza forma è il forato. L'erratico non si passa.
    if (N.chiave({ variante: 'masso', forma: 'erratico' }) !== 'erratico' || N.chiave({ variante: 'masso' }) !== 'masso'
      || N.chiave({ variante: 'masso', forma: 'forato' }) !== 'masso') err('naturali', 'chiave del masso sbagliata');
    if (/foro|forat|attraverso/i.test(JSON.stringify(N.di({ variante: 'masso', forma: 'erratico' })))) err('naturali', 'il masso erratico parla di un foro');
    // Le promesse delle voci (spunto 'naturale.voce'): su varianti vere, oro in [min, max] piccolo, solo sui posti naturali.
    for (const [k, P] of Object.entries(N.PROMESSE)) {
      if (!N.di(k)) err('naturali', `promessa su una variante che non c'è: ${k}`);
      if (!P.scelta || !P.testo || !(P.minuti > 0) || !(P.oro[0] >= 1 && P.oro[1] >= P.oro[0] && P.oro[1] <= 6)) err('naturali', `promessa ${k} malformata`);
    }
    if (!Incarichi.SPUNTI_CHIAVI['naturale.voce']?.includes('naturale')) err('naturali', 'lo spunto naturale.voce non si lega ai posti naturali');
    for (const [id, V] of Object.entries(N.VARIANTI)) {
      if (!VARIANTI.includes(id) && id !== 'erratico') err('naturali', `variante fuori dal contratto col generatore: ${id}`);
      if (!V.nome || !V.testo || !(V.scelte || []).length || V.scelte.length < 2) err('naturali', `${id}: nome, testo o scelte mancanti`);
      for (const sc of V.scelte || []) {
        if (!sc.id || !sc.testo || !(sc.minuti > 0)) err('naturali', `${id}.${sc.id}: id, testo o minuti mancanti`);
        if (sc.serve && !['acciarino', 'aPiedi'].includes(sc.serve)) err('naturali', `${id}.${sc.id}: requisito sconosciuto ${sc.serve}`);
        const somma = sc.esiti.reduce((a, e) => a + e.p, 0);
        if (Math.abs(somma - 1) > 1e-9) err('naturali', `${id}.${sc.id}: probabilità ${somma}`);
        for (const e of sc.esiti) {
          for (const k of Object.keys(e)) if (!CAMPI.has(k)) err('naturali', `${id}.${sc.id}: campo sconosciuto ${k}`);
          if (!e.testo) err('naturali', `${id}.${sc.id}: esito senza testo`);
          if (e.nemico && !Enemies.get(e.nemico)) err('naturali', `${id}.${sc.id}: nemico sconosciuto ${e.nemico}`);
          if (e.oro > T.veglia) err('naturali', `${id}.${sc.id}: ${e.oro} oro, oltre il tetto della Veglia`);
          if ((e.salute || 0) < -10 || (e.forza || 0) > 12 || (e.salute || 0) > 8) err('naturali', `${id}.${sc.id}: esito fuori misura`);
          esiti += e.p; if ((e.salute || 0) < 0 || e.nemico || (e.volonta || 0) < 0) malus += e.p;
        }
        for (let i = 0; i < 200; i++) { const r = N.esito(id, sc.id, { oroMax: 0 }); if (!r || r.oro) err('naturali', `${id}.${sc.id}: con il tetto pieno esce oro (o niente)`); }
      }
    }
    const quota = malus / esiti;
    if (quota < 0.15 || quota > 0.4) err('naturali', `malus nel ${Math.round(quota * 100)} % degli esiti (fra 15 e 40)`);
    const finto = { forza: { cur: 3 }, haAcciarino: () => false };
    if (!N.perche({ serve: 'acciarino' }, finto, false) || !N.perche({ serve: 'aPiedi' }, finto, true) || !N.perche({ forza: -6 }, finto, false)
      || N.perche({}, finto, false)) err('naturali', 'requisiti delle scelte sbagliati');
    console.log(`Posti naturali: ${Object.keys(N.VARIANTI).length} varianti, malus nel ${Math.round(quota * 100)} % degli esiti`);
  }
}

// Paniere della Veglia (Incarichi.paniere, cardine 21/12/2026): su 30 semi, quanti incarichi della Veglia per partita,
// ogni porta con almeno uno, almeno PANIERE_GARZONE per il garzone, ogni incarico pescato in qualche partita, e la
// sovrapposizione media fra due partite (|A∩B| sulla media delle misure): al più ~1/3.
function paniereVeglia() {
  const semi = Array.from({ length: 30 }, (_, i) => 570549 + i * 7919);
  const veglia = Object.values(Incarichi.catalogo).filter(d => d.fase === 'veglia' && !d.arco && d.offerta);
  const porte = [...new Set(veglia.map(d => d.offerta.dove.porta))], visti = new Set(), misure = [];
  const panieri = semi.map(seme => {
    const P = Incarichi.paniere(seme);
    misure.push(P.size);
    for (const id of P) visti.add(id);
    for (const porta of porte) {
      const qui = veglia.filter(d => d.offerta.dove.porta === porta && P.has(d.id));
      if (!qui.length) err('paniere', `seme ${seme}: nessun incarico alla porta ${porta}`);
    }
    if ([...P].filter(id => !Incarichi.catalogo[id].scudiero).length < Incarichi.PANIERE_GARZONE) err('paniere', `seme ${seme}: pochi incarichi per il garzone`);
    if (!Incarichi.nelPaniere(veglia[0], null)) err('paniere', 'senza seme il paniere deve lasciare tutto');
    return P;
  });
  for (const d of veglia) if (!visti.has(d.id)) err('paniere', `${d.id} non è mai pescato in 30 semi`);
  let somma = 0, coppie = 0;
  for (let i = 0; i < panieri.length; i++) for (let j = i + 1; j < panieri.length; j++) {
    const A = panieri[i], B = panieri[j], comuni = [...A].filter(id => B.has(id)).length;
    somma += comuni / ((A.size + B.size) / 2); coppie++;
  }
  const media = somma / coppie;
  if (media > 0.4) err('paniere', `sovrapposizione media fra due partite ${Math.round(media * 100)} % (al più ~33)`);
  // Lo stesso mondo, 30 partite (cardine, 21/12/2026): il seme del paniere nasce a caso con la partita (Incarichi.reset)
  // e si salva; qui con un caso fisso, per una misura ripetibile. Ricaricando resta; i salvataggi di prima usano il mondo.
  const rnd = Math.random; let h = 12345;
  G('Math').random = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0) % 1e9) / 1e9;
  const stesso = Array.from({ length: 30 }, () => { Incarichi.reset(); return Incarichi.paniere(Incarichi.semeDelPaniere(570549)); });
  G('Math').random = rnd;
  let s2 = 0, c2 = 0;
  for (let i = 0; i < stesso.length; i++) for (let j = i + 1; j < stesso.length; j++) {
    const A = stesso[i], B = stesso[j]; s2 += [...A].filter(id => B.has(id)).length / ((A.size + B.size) / 2); c2++;
  }
  const media2 = s2 / c2;
  if (media2 > 0.4) err('paniere', `stesso mondo: sovrapposizione media fra due partite ${Math.round(media2 * 100)} %`);
  Incarichi.reset();
  const sp = Incarichi.semePaniere, salvato = JSON.parse(JSON.stringify(Incarichi.toJSON()));
  Incarichi.reset(); Incarichi.fromJSON(salvato);
  if (Incarichi.semePaniere !== sp) err('paniere', 'il seme del paniere non si rilegge dal salvataggio');
  delete salvato.semePaniere; Incarichi.fromJSON(salvato);
  if (Incarichi.semeDelPaniere(570549) !== 570549) err('paniere', 'un salvataggio di prima non usa il seme del mondo');
  Incarichi.reset();
  console.log(`Paniere della Veglia: ${veglia.length} incarichi su ${porte.length} porte (${porte.map(p => `${p} ${veglia.filter(d => d.offerta.dove.porta === p).length}`).join(', ')}); ` +
    `per partita da ${Math.min(...misure)} a ${Math.max(...misure)} (media ${(misure.reduce((a, b) => a + b, 0) / misure.length).toFixed(1)}); in comune fra due partite in media ${Math.round(media * 100)} % ` +
    `(30 mondi), ${Math.round(media2 * 100)} % (30 partite sullo stesso mondo)`);
}

// Mercato vivo (js/data/mercato.js): merci esistenti, frasi per ogni banco, segnaposti noti, fattori sensati.
function mercato() {
  const M = G('typeof MERCATO === "undefined" ? null : MERCATO'), Items = G('Items');
  if (!M) { err('mercato', 'MERCATO non caricato (index.html)'); return; }
  const merci = ['frutta', 'pane', 'sacchi', 'stoffe', 'vasi'];
  for (const m of merci) {
    if (!M.banchi[m]) err('mercato', `banco senza merce: ${m}`);
    if (!(M.frasi.banco[m] || []).length) err('mercato', `banco ${m} senza frasi`);
  }
  for (const [m, b] of Object.entries(M.banchi)) for (const n of b.voci) if (!Items.catalog[n]) err('mercato', `banco ${m}: oggetto sconosciuto ${n}`);
  for (const [m, l] of Object.entries(M.fiera.rare)) for (const n of l) if (!Items.catalog[n]) err('mercato', `fiera ${m}: oggetto sconosciuto ${n}`);
  const segnaposti = new Set(['nemico', 'luogo', 'dove', 'quanto', 'giorni', 'merce', 'notizia', 'cosa', 'Dove', 'borgo', 'villaggio', 'signore', 'casata']);   // js/data/voci.js, valoriVoci
  const tutte = [];
  const raccogli = (o) => { if (typeof o === 'string') tutte.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(raccogli); };
  raccogli(M.frasi); raccogli(M.spunti);
  for (const t of tutte) for (const k of (t.match(/\{(\w+)\}/g) || [])) if (!segnaposti.has(k.slice(1, -1))) err('mercato', `segnaposto sconosciuto ${k}: «${t}»`);
  if (new Set(tutte).size !== tutte.length) err('mercato', 'frasi ripetute');
  for (const f of [...Object.values(M.carestia.fattori), ...Object.values(M.guerra.fattori), M.fiera.sconto]) if (!(f > 0.5 && f < 2)) err('mercato', `fattore fuori misura ${f}`);
  if (!(M.spunto > 0 && M.spunto <= 0.5)) err('mercato', 'spunto fra 0 e 0,5');
  console.log(`Mercato: ${tutte.length} frasi, ${Object.keys(M.banchi).length} banchi`);
}

function conoscenzaNemica(evs) {
  const Con = G('Conoscenza'), salva = { attiva: Con.attiva, casate: Con.casate };
  const ctx = Events._ctx({ fazione: { casata: { id: 'casata.N', nome: 'Casata Nemica' }, signore: 'casata.S', committente: null,
    insegne: true, terraNemica: true, moltiplicatoreOstili: 3, riconoscimento: 1, porteChiuse: true } });
  for (const ev of evs.filter(e => e.kind === 'nemica' && typeof e.text === 'function')) {
    Con.attiva = true; Con.casate = new Set();
    if (ev.text(ctx).includes('Casata Nemica')) err(ev.id, 'nomina una casata che il cavaliere non conosce');
    Con.casate = new Set(['casata.N']);
    if (!ev.text(ctx).includes('Casata Nemica')) err(ev.id, 'non nomina la casata, che il cavaliere conosce');
  }
  Con.attiva = salva.attiva; Con.casate = salva.casate;
}

// ─── 9. Risalita della stima ─────────────────────────────────────────────────
// Chi ha tradito una casata (stima −3) può tornare da lei solo con stima ≥ +3 (docs/FACTIONS.md §3): gli incarichi di
// quella casata devono restare offerti anche con la stima a −3 e, sommati, devono poter dare almeno i 6 punti che servono.
let contratti = () => 5;                 // gradoDi(stima).contratti di fazioni.js (caricato all'avvio)
function risalita() {
  // Da −3 a +3 con la casata tradita: a ogni passo l'incarico offerto (contratti del grado) che dà più stima, una volta
  // sola ciascuno (salvo quelli per luogo); se non ce n'è, un dono di 30 oro (+1, uno per Diario). Deve arrivarci, piano.
  const conCasata = Object.values(Incarichi.catalogo).filter(d => d.fase === 'errante' && d.committente === 'casata' && !d.giurata);
  const migliore = (def) => {
    let m = (def.ricompensa?.rep?.committente) || 0;
    for (const t of Object.values(def.tappe)) for (const o of t.opzioni) {
      m = Math.max(m, o.ricompensa?.rep?.committente || 0);
      for (const c of o.caso || []) m = Math.max(m, c.ricompensa?.rep?.committente || 0);
    }
    return m;
  };
  let stima = -3, incarichi = 0, doni = 0;
  const fatti = new Set();
  for (let passo = 0; stima < 3 && passo < 40; passo++) {
    let scelto = null;
    for (const def of conCasata) {
      if (fatti.has(def.id) && !def.perLuogo) continue;
      preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
      oraOfferta();
      Incarichi.reset();
      for (const x of def.serveFatti || []) Incarichi.impara(x);
      Knight.reputazione = [{ id: 'casata.A', nome: 'Casata Alfa', val: stima }];
      const f = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
      const si = Incarichi.offribile(def, contesto(def, { contratti: (id) => contratti(Knight.repDi(id)) }));
      Incarichi._inFinestra = f;
      if (si && (!scelto || migliore(def) > migliore(scelto))) scelto = def;
    }
    if (scelto && migliore(scelto) > 0) { fatti.add(scelto.id); incarichi++; stima += migliore(scelto); }
    else { doni++; stima += 1; }
  }
  const righe = [`Risalita della stima da −3 a +3: ${incarichi} incarichi della casata tradita e ${doni} doni (uno per Diario)`];
  if (stima < 3) err('risalita', `dalla stima −3 non si torna a +3 (fermi a ${stima})`);
  if (doni > 6) err('risalita', `dalla stima −3 servono ${doni} doni: troppo lenta (al più 6 Diari di doni)`);
  if (!incarichi) err('risalita', 'dalla stima −3 la casata tradita non affida più nulla');
  return righe;
}

// ─── 10. Capitoli d'arco (G6): un capitolo di prova, registrato e tolto ──────────────────────────────────────────────
const NON_ORA_PROVA = { text: 'Non ora' };
function capitoloDiProva() {
  const def = { id: 'prova.capitolo', fase: 'errante', titolo: 'Capitolo di prova', rischio: 2, arco: 'campagna', inizio: 'a',
    tappe: { a: { dove: { sito: ['villaggio'], entro: 5000 }, proposito: 'Prova.', testo: 'Prova.',
      opzioni: [{ text: 'Riuscire', vai: 'riuscito' }, { text: 'Fallire', vai: 'fallito' }, NON_ORA_PROVA] } },
    ricompensa: { oro: 2, esperienza: 4 }, fallimento: { esperienza: 1 } };
  Incarichi.registra(def);
  const n0 = errori.length;
  try {
    struttura(def);
    scadenzaERinuncia(def);
    preparaFase('errante', 'cavaliere'); oraOfferta();
    const ctx = contesto(def);
    if (Incarichi.offerteAllaPorta('taverna', ctx).some(d => d.id === def.id) || Incarichi.daAnnunciare(ctx).some(d => d.id === def.id))
      err('archi', 'un capitolo si offre o si annuncia alle porte');
    const ist = Incarichi.avvia(def.id, ctx, ctx.luogo);
    if (!ist || !ist.legami.a || Incarichi.avvia(def.id, ctx, ctx.luogo)) err('archi', 'avvia: istanza, siti legati, una volta sola');
    if (Incarichi.avvia('errante.erbe', ctx, ctx.luogo)) err('archi', 'avvia accetta un incarico che non è d\'arco');
    Incarichi.reset();
    if (Incarichi.avvia(def.id, contesto(def, { trovaSito: () => null }), ctx.luogo)) err('archi', 'avvia senza il sito delle tappe');
  } finally { delete Incarichi.catalogo[def.id]; }
  return [`Capitoli d'arco: avvio provato con un capitolo di prova${errori.length > n0 ? ' (ERRORI)' : ''}`];
}

// ─── 11. Seguito (G6): apprendista e covi ──────────────────────────────────────────────────────────────────────────
// Senza apprendista o senza covi l'incarico non si offre; la ricompensa fa crescere l'apprendista o arriva al covo giusto.
function seguitoIncarichi() {
  const righe = [], n0 = errori.length;
  const fw = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
  try {
    for (const def of Object.values(Incarichi.catalogo).filter(d => d.serveApprendista || Object.values(d.tappe).some(t => t.dove.covo))) {
      const alCovo = Object.values(def.tappe).some(t => t.dove.covo);
      preparaFase(def.fase, STATI_FASE[def.fase].at(-1)); defCorrente = def; oraOfferta();
      if (!Incarichi.offribile(def, contesto(def))) { err(def.id, 'non si offre neanche col seguito di prova'); continue; }
      if (def.serveApprendista && Incarichi.offribile(def, contesto(def, { seguito: seguitoProva(undefined, false) }))) err(def.id, 'si offre senza apprendista');
      if (alCovo && Incarichi.offribile(def, contesto(def, { seguito: seguitoProva([]) }))) err(def.id, 'si offre senza covi');
      if (alCovo && Incarichi.offribile(def, contesto(def, { seguito: seguitoProva([{ id: 'lontano', x: 90000, z: 0, nome: 'L', tipo: 'rovina' }]) }))) err(def.id, 'si offre con il covo troppo lontano');
      // Riuscito: la ricompensa del catalogo arriva al seguito.
      const sg = seguitoProva(), ctx = contesto(def, { seguito: sg });
      const ist = Incarichi.accetta(def.id, ctx);
      if (!ist) { err(def.id, 'accetta col seguito di prova'); continue; }
      const covo = Object.values(ist.legami).find(l => l && l.covo);
      if (alCovo && !(covo && covo.id === 'covo.1' && covo.tipo === 'abbandonato')) err(def.id, 'la tappa al covo non è legata al covo del cavaliere');
      Incarichi.chiudi(ist, 'riuscito', ctx);
      const r = def.ricompensa || {};
      if (r.insegna && sg.insegnati !== r.insegna) err(def.id, `l'apprendista non cresce di ${r.insegna} (${sg.insegnati})`);
      if (r.covo && !(sg.doni.length === 1 && sg.doni[0].id === 'covo.1')) err(def.id, 'il dono non arriva al covo');
      // Covo perso con l'incarico aperto: si annulla senza costi (Incarichi.coviPersi, ogni 15 s in main.js).
      if (alCovo) {
        Incarichi.reset();
        const sg2 = seguitoProva(), ctx2 = contesto(def, { seguito: sg2 }), oro0 = Knight.oro;
        const ist2 = Incarichi.accetta(def.id, ctx2);
        if (Incarichi.coviPersi(ctx2).length) err(def.id, 'coviPersi annulla con il covo ancora suo');
        sg2.covo = () => null;
        const via = Incarichi.coviPersi(ctx2);
        if (!(via.length === 1 && via[0].id === def.id && !Incarichi.attivi.includes(ist2) && Knight.oro === oro0
          && Incarichi.chiusi.at(-1).esito === 'annullato')) err(def.id, 'con il covo perso l\'incarico non si annulla senza costi');
      }
      righe.push(`${def.id}: ${def.serveApprendista ? `apprendista +${r.insegna || 0}` : ''}${alCovo ? `covo ${JSON.stringify(r.covo || {})}` : ''}`);
    }
  } finally { Incarichi._inFinestra = fw; Incarichi.reset(); }
  return [`Seguito: ${righe.join('; ')}${errori.length > n0 ? ' (ERRORI)' : ''}`];
}

// ─── 12. Lotto 8: incarichi fra alleati ──────────────────────────────────────────────────────────────────────────
// Senza alleata (o con la sede non raggiungibile) non si offrono; la tappa alla sede dell'alleata si gioca lì e non altrove.
function alleatiIncarichi() {
  const righe = [], n0 = errori.length;
  const fw = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
  try {
    for (const def of Object.values(Incarichi.catalogo).filter(d => d.offerta && d.offerta.alleato)) {
      preparaFase(def.fase, STATI_FASE[def.fase].at(-1)); defCorrente = def; oraOfferta();
      if (!Incarichi.offribile(def, contesto(def))) { err(def.id, 'non si offre neanche con un\'alleata'); continue; }
      if (Incarichi.offribile(def, contesto(def, { alleatiDi: () => [] }))) err(def.id, 'si offre senza alleate');
      if (Incarichi.offribile(def, contesto(def, { raggiungibile: (a, b) => b.id !== 'L9' }))) err(def.id, 'si offre con la sede dell\'alleata irraggiungibile');
      const ctx = contesto(def), ist = Incarichi.accetta(def.id, ctx);
      if (!ist || !ist.alleato || ist.alleato.id !== 'casata.C') { err(def.id, 'accetta: alleata nell\'istanza'); continue; }
      const [tid] = Object.entries(def.tappe).find(([, t]) => t.dove.luogo === 'alleato');
      ist.aperte = [tid];
      const meta = Incarichi.metaDi(ist, tid);
      if (!meta || meta.id !== 'L9') err(def.id, 'la meta della tappa è la sede dell\'alleata');
      const ruolo = def.tappe[tid].dove.porta;
      if (!Incarichi.tappeAllaPorta(ruolo, { id: 'L9', x: 6000, z: 0 }).some(q => q.tid === tid)) err(def.id, 'la tappa non si apre alla porta dell\'alleata');
      if (Incarichi.tappeAllaPorta(ruolo, ctx.luogo).some(q => q.tid === tid)) err(def.id, 'la tappa dell\'alleata si apre alla porta del committente');
      if (!Incarichi.testo(def.tappe[tid].testo, ist).includes('Casata Gamma')) err(def.id, '{alleato} non diventa il nome dell\'alleata');
      righe.push(def.id);
      Incarichi.reset();
    }
  } finally { Incarichi._inFinestra = fw; Incarichi.reset(); }
  return [`Alleati: ${righe.join(', ')}${errori.length > n0 ? ' (ERRORI)' : ''}`];
}

// ─── 13. Lotto 8: incarichi all'approdo ──────────────────────────────────────────────────────────────────────────
// Senza approdi vicini non si offrono; le due rive sono i due capi della stessa tratta; approdoVicino su una tratta finta.
function approdiIncarichi() {
  const righe = [], n0 = errori.length;
  const fw = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
  try {
    const finte = [{ tipo: 'barcaiolo', a: { px: 4000, pz: 0 }, b: { px: 4000, pz: 600 } }, { tipo: 'traghetto', a: { px: 900, pz: 0 }, b: { px: 900, pz: 400 } },
      { tipo: 'mare', a: { px: null, pz: null }, b: { px: 100, pz: 0 } }];
    const ap = Incarichi.approdoVicino(finte, 5000, { x: 0, z: 0 });
    if (!ap || ap.id !== '1.a' || ap.altra.id !== '1.b' || ap.passaggio !== 'traghetto') err('approdi', `approdoVicino: il capo più vicino con la sua altra riva (${ap && ap.id})`);
    if (Incarichi.approdoVicino(finte, 500, { x: 0, z: 0 })) err('approdi', 'approdoVicino oltre «entro»');
    if (Incarichi.approdoVicino(finte, 5000, { x: 0, z: 0 }, () => false)) err('approdi', 'approdoVicino con le rive irraggiungibili');
    for (const def of Object.values(Incarichi.catalogo).filter(d => Object.values(d.tappe).some(t => t.dove.approdo))) {
      preparaFase(def.fase, STATI_FASE[def.fase].at(-1)); defCorrente = def; oraOfferta();
      if (!Incarichi.offribile(def, contesto(def))) { err(def.id, 'non si offre neanche con un approdo'); continue; }
      if (Incarichi.offribile(def, contesto(def, { trovaApprodo: () => null }))) err(def.id, 'si offre senza approdi');
      const ist = Incarichi.accetta(def.id, contesto(def));
      const [ta] = Object.entries(def.tappe).find(([, t]) => t.dove.approdo === true);
      const tb = Object.entries(def.tappe).find(([, t]) => t.dove.approdo === 'altra');
      if (!ist || ist.legami[ta].id !== '0.a' || (tb && ist.legami[tb[0]].id !== '0.b')) err(def.id, 'le rive legate non sono i due capi della tratta');
      // Si arriva all'approdo come a un sito.
      const q = Incarichi.tappaQui({ x: 1500, z: 10, neiLuoghi: false });
      if (!q || q.tid !== ta) err(def.id, 'arrivati all\'approdo la tappa non si apre');
      righe.push(def.id);
      Incarichi.reset();
    }
  } finally { Incarichi._inFinestra = fw; Incarichi.reset(); }
  return [`Approdi: ${righe.join(', ')}${errori.length > n0 ? ' (ERRORI)' : ''}`];
}

// ─── 14. Lotto 8: il corteo del signore ──────────────────────────────────────────────────────────────────────────
// Senza un altro castello raggiungibile non si offre; la chiave del corteo; finché il corteo non c'è si aspetta;
// 'perduto' → sparito; un incarico chiuso male mette la chiave fra i cortei da far sparire.
function corteoIncarichi() {
  const righe = [], n0 = errori.length;
  const fw = Incarichi._inFinestra; Incarichi._inFinestra = () => true;
  try {
    for (const def of Object.values(Incarichi.catalogo).filter(d => d.offerta && d.offerta.corteo)) {
      preparaFase(def.fase, STATI_FASE[def.fase].at(-1)); defCorrente = def; oraOfferta();
      if (!Incarichi.offribile(def, contesto(def))) { err(def.id, 'non si offre neanche con un altro castello'); continue; }
      if (Incarichi.offribile(def, contesto(def, { corteoPossibile: () => false }))) err(def.id, 'si offre senza strade da carro');
      if (Incarichi.offribile(def, contesto(def, { luoghiDi: () => [{ id: 'L1', x: 0, z: 0 }] }))) err(def.id, 'si offre senza un altro castello');
      const ctx = contesto(def), ist = Incarichi.accetta(def.id, ctx);
      if (!ist || !ist.corteo || ist.corteo.a.id !== 'L7' || typeof ist.carro !== 'string') { err(def.id, 'accetta: corteo e chiave'); continue; }
      if (!Incarichi.testo(def.offerta.testo, Incarichi.chiPer(def, ctx)).includes('Castel Prova')) err(def.id, '{metaCorteo} non diventa il nome della meta');
      const tid = Incarichi.scortaDi(ist);
      if (Incarichi.scortaTick(ist, { esito: null, metri: Infinity, distanza: Infinity }, ctx) !== null || Incarichi.scortaDi(ist) !== tid) err(def.id, 'senza corteo la scorta non aspetta');
      Incarichi.scortaTick(ist, { esito: 'in viaggio', metri: 9000, distanza: 20 }, ctx);
      if (ist.metri0 !== 9000) err(def.id, 'la strada del corteo non è misurata al primo passo');
      // Con «tratto»: l'agguato non prima di metà tratto; finito il tratto, la tappa del tratto; la porta della meta.
      const tv = def.tappe[tid];
      if (tv.tratto) {
        const salva = JSON.parse(JSON.stringify(ist));
        ist.agguatoPrevisto = false;
        if (Incarichi.scortaTick(ist, { esito: 'in viaggio', metri: 9000 - tv.tratto / 2 + 10, distanza: 20 }, ctx)) err(def.id, 'agguato prima di metà tratto');
        if (Incarichi.scortaTick(ist, { esito: 'in viaggio', metri: 9000 - tv.tratto, distanza: 20 }, ctx) !== 'tratto') err(def.id, 'finito il tratto non succede niente');
        const [tm] = Object.entries(def.tappe).find(([, t]) => t.dove.luogo === 'corteo') || [];
        if (!tm || !Incarichi.tappeAllaPorta('palazzo', { id: 'L7', x: 9000, z: 0 }).length && !ist.aperte.length) err(def.id, 'manca la porta della meta');
        if (tm && Incarichi.metaDi(ist, tm)?.id !== 'L7') err(def.id, 'la porta della meta non è il castello del corteo');
        Object.assign(ist, salva);
      }
      const chiave = ist.carro;
      Incarichi.scortaTick(ist, { esito: 'perduto', metri: 5000, distanza: 20 }, ctx);
      if (Incarichi.attivi.includes(ist) || !Incarichi.corteiPerduti.includes(chiave)) err(def.id, 'corteo perduto: l\'incarico non fallisce o il corteo non sparisce');
      Incarichi.corteiPerduti.length = 0;
      righe.push(def.id);
      Incarichi.reset();
    }
  } finally { Incarichi._inFinestra = fw; Incarichi.reset(); Incarichi.corteiPerduti.length = 0; }
  return [`Corteo: ${righe.join(', ')}${errori.length > n0 ? ' (ERRORI)' : ''}`];
}

// ─── I primi incarichi (Incarichi.PRIMI) ─────────────────────────────────────────────────────────────────────────
// Veglia e primi incarichi dopo l'investitura: un sito oltre PRIMI.entro toglie l'offerta; dopo PRIMI.errante incarichi
// chiusi le mete tornano libere; l'istanza segna «vicino» e un carro da seguire non va oltre PRIMI.entro di strada.
let primiErrante = 3;
function primi() {
  const n0 = errori.length, fw = Incarichi._inFinestra, E = Incarichi.PRIMI.entro;
  primiErrante = Incarichi.PRIMI.errante;
  Incarichi._inFinestra = () => true;
  let provati = 0;
  try {
    for (const def of Object.values(Incarichi.catalogo).filter(d => !d.arco && Object.values(d.tappe).some(t => t.dove.sito))) {
      defCorrente = def;
      preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
      const vicino = contesto(def, { trovaSito: (tipi) => ({ x: E - 500, z: 0, tipo: tipi[0] }) });
      const lontano = contesto(def, { trovaSito: (tipi) => ({ x: E + 2000, z: 0, tipo: tipi[0] }) });
      if (!Incarichi.offribile(def, vicino)) continue;          // non si offre qui per altre ragioni
      provati++;
      if (Incarichi.offribile(def, lontano)) err(def.id, 'primi incarichi: si offre con la meta oltre PRIMI.entro');
      if (def.fase === 'errante') {
        Incarichi.reset();
        for (let i = 0; i < Incarichi.PRIMI.errante; i++) Incarichi.chiusi.push({ id: def.id, esito: 'riuscito', luogo: 'altro' + i });
        const perLuogo = def.perLuogo; def.perLuogo = true;     // le chiusure finte non contano come «già fatto qui»
        if (!Incarichi.offribile(def, lontano)) err(def.id, 'dopo i primi incarichi la meta lontana non torna libera');
        def.perLuogo = perLuogo;
        Incarichi.reset();
      }
      const ist = Incarichi.accetta(def.id, vicino);
      if (!ist || !ist.vicino) err(def.id, 'primi incarichi: l\'istanza non segna «vicino»');
      Incarichi.reset();
    }
  } finally { Incarichi._inFinestra = fw; Incarichi.reset(); }
  return [`Primi incarichi: ${provati} con un sito provati entro ${E / 1000} km${errori.length > n0 ? ' (ERRORI)' : ''}`];
}

// ─── Riferimenti all'ora nei testi (segnalazione dell'utente, 12/12/2026) ─────────────────────────────────────────
// «Stamattina», «al tramonto», «a sera» detti a qualunque ora. Per ogni testo si sa a che ore si vede (condizioni,
// prereq, porte aperte, `ore` delle tappe) e, per racconti e risposte, l'intervallo di tempo della scelta (minuti degli
// effetti 'tempo' e delle scelte; una notte di sonno arriva a Prima). Fasce (FASCE_ORA, events_veglia.js): mattina
// (Prima, Terza), mezzogiorno (Sesta, Nona), sera (Vespri, Compieta), notte (Mattutino, Lodi). Un'ora fissa (mezzogiorno,
// pomeriggio, a sera, al tramonto, all'alba) deve cadere nell'intervallo; un deittico (stamattina, stasera, fino a sera)
// va bene solo nelle fasce in cui ha senso, all'ora in cui si legge. Le funzioni si leggono a ogni ora.
const ORE_FISSE = [
  { re: /(?<!spegnerà a )\bmezzogiorno\b/, fasce: ['mezzogiorno'] },   // la profezia dell'eclisse: un'ora futura
  { re: /\bpomeriggio\b/, fasce: ['mezzogiorno'] },
  { re: /\bal tramonto\b|(?<!fino )\ba sera\b|\bverso sera\b|\bin serata\b/, fasce: ['sera'] },
  { re: /(?<!fino |domani |prima dell')\ball'alba\b/, fasce: ['mattina', 'notte'] },
];
const ORE_DEITTICHE = [
  { re: /\bstamattina\b|\bquesta mattina\b|\bstamani\b/, fasce: ['mattina', 'mezzogiorno', 'sera'] },
  { re: /\bstasera\b|\bprima di sera\b|\bquesta sera\b/, fasce: ['mattina', 'mezzogiorno', 'sera'] },
  { re: /\bfino a sera\b/, fasce: ['mattina', 'mezzogiorno'] },
];
function oreNeiTesti() {
  const FASCE = G('FASCE_ORA'), n0 = errori.length;
  const fasceDa = (h, minuti, sonno) => {
    const out = new Set([FASCE[h]]);
    let passi = sonno ? (8 - h) % 8 : Math.ceil((minuti || 0) / 180);
    for (let k = 1; k <= passi; k++) out.add(FASCE[(h + k) % 8]);
    return out;
  };
  const minutiDi = (o) => (o.minuti || 0) + (o.effects || []).reduce((t, e) => t + (e && e.type === 'tempo' ? e.minuti || 0 : 0), 0);
  const dorme = (o) => (o.effects || []).some(e => typeof e === 'function' && /\.dormi\(/.test(e.toString()));
  let provati = 0;
  /** Il testo `t` (stringa o funzione) letto all'ora h: ore fisse dentro `intervallo`, deittici nella fascia dell'ora. */
  const prova = (id, dove, t, h, intervallo) => {
    oraA(h);
    let v;
    try { v = typeof t === 'function' ? t(Events._ctx({ log: () => {} })) : t; } catch (e) { return; }
    if (typeof v !== 'string' || !v) return;
    provati++;
    const x = v.toLowerCase().replace(/’/g, "'");
    for (const r of ORE_FISSE) if (r.re.test(x) && !r.fasce.some(f => intervallo.has(f)))
      err(id, `${dove}: «${v.slice(0, 70)}…» dice ${x.match(r.re)[0]} a ${Calendar.oraCanonica()}`);
    for (const r of ORE_DEITTICHE) if (r.re.test(x) && !r.fasce.includes(FASCE[h]))
      err(id, `${dove}: «${v.slice(0, 70)}…» dice ${x.match(r.re)[0]} a ${Calendar.oraCanonica()}`);
  };
  const base = istantanea();
  try {
    preparaFase('veglia', 'garzone');
    for (const ev of Events.registry.filter(e => ['location', 'porta', 'sonno', 'scena', 'sosta', 'travel'].includes(e.kind))) {
      for (let h = 0; h < 8; h++) {
        if (ev.kind === 'sonno' && h !== 0) continue;            // al risveglio
        oraA(h);
        const ctx = Events._ctx({ log: () => {} });
        let vale = true, aperto = true;
        try { vale = !ev.condition || ev.condition(ctx) || ev.kind === 'location'; } catch (e) { vale = true; }
        try { aperto = !ev.aperto || ev.aperto(ctx); } catch (e) { aperto = true; }
        if (!vale) continue;
        const qui = new Set([G('FASCE_ORA')[h]]);
        if (aperto) { prova(ev.id, 'testo', ev.text, h, qui); prova(ev.id, 'titolo', ev.title, h, qui); }
        else prova(ev.id, 'chiuso', ev.chiuso, h, qui);
        for (const o of ev.options || []) {
          if (!aperto && !o.anchiChiuso) continue;
          oraA(h);
          let ok = true;
          try { ok = !o.prereq || o.prereq(Events._ctx({ log: () => {} })); } catch (e) { ok = true; }
          prova(ev.id, 'scelta', o.text, h, qui);
          if (!ok) continue;
          const dentro = fasceDa(h, minutiDi(o), dorme(o));
          const fine = dorme(o) ? 0 : (h + Math.ceil(minutiDi(o) / 180)) % 8;
          prova(ev.id, 'risposta', o.reply, fine, dentro);
          const r = typeof o.racconto === 'function' ? null : o.racconto;
          for (const f of r || []) prova(ev.id, 'racconto', f, fine, dentro);
        }
      }
    }
    // Incarichi: offerta (porte aperte: Prima–Compieta), tappe alle loro ore, risposte nell'intervallo della scelta.
    for (const def of Object.values(Incarichi.catalogo)) {
      preparaFase(def.fase, STATI_FASE[def.fase][0]);
      for (let h = 0; h < 8; h++) {
        const qui = new Set([G('FASCE_ORA')[h]]);
        if (def.offerta && h <= 5) prova(def.id, 'offerta', def.offerta.testo, h, qui);
        for (const [tid, t] of Object.entries(def.tappe)) {
          oraA(h);
          if (!Incarichi.oraVa(t.ore)) continue;
          prova(def.id, `${tid}.testo`, t.testo, h, qui);
          prova(def.id, `${tid}.titolo`, t.titolo, h, qui);
          for (const sc of t.opzioni || []) {
            prova(def.id, `${tid}.scelta`, sc.text, h, qui);
            const m = minutiDi(sc), dentro = fasceDa(h, m, false), fine = (h + Math.ceil(m / 180)) % 8;
            prova(def.id, `${tid}.risposta`, sc.reply, fine, dentro);
            for (const c of sc.caso || []) prova(def.id, `${tid}.caso`, c.reply, fine, dentro);
          }
        }
      }
    }
  } finally { ripristina(base); }
  return [`Ore nei testi: ${provati} letture${errori.length > n0 ? ` (ERRORI: ${errori.length - n0})` : ''}`];
}

// ─── Esecuzione ──────────────────────────────────────────────────────────────
(async () => {
  const { gradoDi } = await import(path.join(RADICE, 'js/mondo/fazioni.js'));
  contratti = (rep) => gradoDi(rep).contratti;
  const defs = Object.values(Incarichi.catalogo);
  const righe = [];
  // I controlli generali guardano gli incarichi dopo i primi (mete anche lontane); i primi hanno la loro prova (primi()).
  const PRIMI0 = Incarichi.PRIMI.errante;
  Incarichi.PRIMI.errante = 0;
  for (const def of defs) {
    defCorrente = def;
    const n0 = errori.length;
    struttura(def);
    scalaStima(def);
    if (errori.length > n0) { righe.push(`✗ ${def.id}: struttura`); continue; }
    const s = tuttiGliStati(def);
    scadenzaERinuncia(def);
    offerte(def);
    if (!def.arco && (def.offerta.prob ?? 1) * 0.5 < 1) offerte(def, 0.5);   // con l'età la probabilità si dimezza davvero
    salvataggio(def);
    const sim = simula(def);
    const sc = perditeScontri(def);
    const rm = rischioMisurato(sc, sim);
    if (Math.abs(rm - def.rischio) > 1) err(def.id, `rischio dichiarato ${def.rischio}, misurato ${rm}`);
    if (!s) { righe.push(`✗ ${def.id}`); continue; }
    const e = s.est;
    righe.push(`${errori.length > n0 ? '✗' : '✓'} ${def.id} (${def.fase}, rischio ${def.rischio}, misurato ${rm}): ${s.stati} stati, ` +
      `${s.fini.riuscito} fini riuscite e ${s.fini.fallito} fallite${def.scadenza ? ', scade' : ''}; oro ${e.oro.join('…')}, ` +
      `Onore ${e.onore.join('…')}, Esperienza ${e.esp.join('…')}, reputazione fino a ±${e.rep[1]}; simulate ${sim.riuscito} riuscite e ${sim.fallito} fallite`);
    if (DETTAGLI) righe.push(...sc.map(x => `    ${x.tid}: ${x.stato} contro ${x.enemy}, vince ${Math.round(x.vittorie * 100)} %, perde ${Math.round(x.perdite * 100)} %, Salute −${Math.round(x.ferite)}`));
  }
  rivali();
  righe.push(...capitoloDiProva());
  righe.push(...seguitoIncarichi());
  righe.push(...alleatiIncarichi());
  righe.push(...approdiIncarichi());
  righe.push(...corteoIncarichi());
  Incarichi.PRIMI.errante = PRIMI0;
  righe.push(...primi());
  righe.push(...oreNeiTesti());
  Incarichi.PRIMI.errante = 0;
  const cas = eventiCasuali();
  riposo();
  mercato();
  paniereVeglia();
  righe.push('', ...risalita());
  if (MONDI) righe.push(...await mondi(MONDI.split(',').map(Number)));
  if (SEMI) righe.push(...await mondi(Array.from({ length: +SEMI || 30 }, (_, i) => 570549 + i * 7919)));
  console.log(`Incarichi: ${defs.length} (${defs.filter(d => d.fase === 'veglia').length} nella Veglia, ${defs.filter(d => d.fase === 'errante').length} dopo l'investitura)`);
  console.log(righe.join('\n'));
  console.log(`\nEventi casuali: ${cas.n}`);
  console.log(cas.righe.join('\n'));
  if (avvisi.length) console.log('\nAvvisi:\n  ' + avvisi.join('\n  '));
  if (errori.length) { console.log('\nERRORI:\n  ' + errori.join('\n  ')); process.exit(1); }
  console.log('\nNessun errore.');
})();
