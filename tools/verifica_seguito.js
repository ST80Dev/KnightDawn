#!/usr/bin/env node
// Knight Dawn — verifica del seguito e dei covi (js/seguito.js, docs/COMPANIONS.md), in Node, senza browser.
//   node tools/verifica_seguito.js            controlli completi (esce con 1 se qualcosa non va)
//   node tools/verifica_seguito.js --misura   in più: tabella delle vittorie con e senza seguito (2000 scontri a caso)
//
// 1. Limiti per livello; candidati deterministici (stesso seme, luogo e Diario → stesso candidato), porte di stima e Onore.
// 2. Paga e fedeltà: pagato, ritardo breve (effetti dimezzati), lungo (evento di confronto), uscita a 3 Diari: leale se
//    ne va (debito d'onore dopo 4 Diari), venale tradisce; recupero entro 6 Diari, ×2 dopo un tradimento; congedo.
// 3. Apprendista: crescita e stadi, posti nello zaino, uscita mai prima di 4 Diari, probabilità per Diario nel tetto.
// 4. Combattimento: seguito pieno contro il cavaliere avversario nel 55–65 % (senza: ~36 %); intercettazione del colpo
//    mortale una volta per scontro; chi cade esce dal seguito.
// 5. Covi: profili dei luoghi, porte (rango, stima, meta), costo crescente, strutture, stalla con bisacce, deposito,
//    alloggio; degrado a passi (cavallo che deperisce, custode via, oggetti, cavalli, covo perso a 12) e saldo che ferma.
// 6. Stalla delle locande: anticipo, debito, vendita dopo 2 Diari, gratis per la propria casata.
// 7. Salvataggio: toJSON/fromJSON e regola deterministica dopo la ripresa; salvataggio di prima → seguito vuoto; blob
//    completo di save.js con seguito.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const SCRIPT = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
const MISURA = process.argv.includes('--misura');
const memoria = {};
const ctxVm = vm.createContext({ console, Math, JSON, Date, Set, Map, Object, Array,
  localStorage: { getItem: (k) => memoria[k] ?? null, setItem: (k, v) => { memoria[k] = String(v); }, removeItem: (k) => { delete memoria[k]; } } });
for (const f of SCRIPT) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctxVm, { filename: f });
const G = (expr) => vm.runInContext(expr, ctxVm);
const Seguito = G('Seguito'), SEGUITO = G('SEGUITO'), Knight = G('Knight'), Calendar = G('Calendar'), Combat = G('Combat');
const Items = G('Items'), Save = G('Save');

const errori = [];
let prove = 0;
const ok = (cond, msg) => { prove++; if (!cond) errori.push(msg); };
const D = SEGUITO.giorniDiario;

function cavaliere(rango = 'maestro', oro = 500) {
  Calendar.init(); Calendar.fineVeglia && Calendar.fineVeglia();
  Knight.init('Prova');
  for (const r of ['scudiero', 'errante', 'esperto', 'maestro', 'veterano']) { Knight.promuovi(r); if (r === rango) break; }
  Knight.rango = rango;
  Knight.oro = oro;
  Object.assign(Knight.equip, { arma: 'Spada da arme', armatura: 'Giaco di cuoio', scudo: 'Scudo di legno' });
  Seguito.reset();
}
/** Un compagno già fatto, senza passare dal candidato del luogo. */
function compagno(tipo, grado = 0, indole = 'leale', oggi = 0) {
  const c = { id: `prova.${tipo}.${grado}.${indole}.${oggi}`, nome: `Prova ${tipo}`, tipo, grado, paga: SEGUITO.paga[tipo][grado], extra: 0, indole, luogo: 'borgo.1' };
  const r = Seguito.assolda(c, oggi);
  if (!r.ok) throw new Error(`assolda ${tipo}: ${r.testo}`);
  return Seguito.compagno(c.id);
}

// ─── 1. Limiti e candidati ─────────────────────────────────────────────────────────────────────────────────────────
cavaliere('errante');
ok(Seguito.limiti().compagni === 1 && Seguito.limiti().covi === 0, 'errante: 1 compagno, nessun covo');
compagno('lama');
ok(!Seguito.assolda({ id: 'x', nome: 'X', tipo: 'ombra', grado: 0, paga: 5, indole: 'leale', luogo: 'b' }, 0).ok, 'errante: il secondo compagno è rifiutato');
cavaliere('maestro');
compagno('lama');
ok(!Seguito.assolda({ id: 'y', nome: 'Y', tipo: 'lama', grado: 0, paga: 6, indole: 'leale', luogo: 'b' }, 0).ok, 'due Lame: rifiutato');
cavaliere('garzone');
ok(Seguito.limiti().compagni === 0 && Seguito.limiti().apprendista === 0, 'garzone: nessun seguito');
{
  cavaliere('maestro');
  const luoghi = ['borgo', 'citta', 'soldati', 'mercanti', 'monastero', 'eremo'];
  let trovati = 0, tot = 0;
  for (let i = 0; i < 300; i++) for (const t of luoghi) {
    const l = { id: `${t}.${i}`, tipo: t };
    const a = Seguito.candidato(l, 40, { seme: 570549, onore: 0, stima: 0 }), b = Seguito.candidato(l, 49, { seme: 570549, onore: 0, stima: 0 });
    tot++;
    ok(JSON.stringify(a) === JSON.stringify(b), `candidato non deterministico in ${l.id}`);
    if (a) { trovati++; ok(SEGUITO.luoghi[t].includes(a.tipo), `candidato ${a.tipo} fuori posto in ${t}`); ok(a.paga === SEGUITO.paga[a.tipo][a.grado], 'paga del candidato'); }
  }
  ok(Math.abs(trovati / tot - SEGUITO.candidato.probabilita) < 0.05, `candidati nel ${Math.round(trovati / tot * 100)} % dei luoghi`);
  let rifiuti = 0;
  for (let i = 0; i < 200; i++) { const c = Seguito.candidato({ id: `borgo.${i}`, tipo: 'borgo' }, 40, { seme: 1, stima: -2 }); if (c) rifiuti += c.rifiuta ? 1 : 0, ok(!!c.rifiuta, 'stima −2: nessuno si fa assoldare'); }
  ok(rifiuti > 0, 'stima −2: rifiuti attesi');
  for (let i = 0; i < 200; i++) { const c = Seguito.candidato({ id: `mon.${i}`, tipo: 'monastero' }, 40, { seme: 1, onore: -2 }); if (c) ok(!!c.rifiuta, 'Onore −2: il Conoscitore rifiuta'); }
  for (let i = 0; i < 200; i++) { const c = Seguito.candidato({ id: `merc.${i}`, tipo: 'mercanti' }, 40, { seme: 1, onore: -2 }); if (c) ok(c.paga === SEGUITO.paga.ombra[c.grado] + 2, 'Onore −2: l\'Ombra chiede +2'); }
  // Assoldato una volta, lo stesso candidato non si ripresenta nello stesso Diario.
  let l = null, c = null;
  for (let i = 0; i < 50 && !c; i++) { l = { id: `borgo.x${i}`, tipo: 'borgo' }; c = Seguito.candidato(l, 40, { seme: 9 }); }
  ok(Seguito.assolda(c, 40).ok, 'assoldare il candidato');
  ok(Seguito.candidato(l, 41, { seme: 9 }) === null, 'candidato già preso: non si ripresenta');
}

// ─── 2. Paga e fedeltà ─────────────────────────────────────────────────────────────────────────────────────────────
{
  cavaliere('maestro', 100);
  const c = compagno('lama', 0, 'leale', 0);
  ok(Knight.oro === 100 - 6, 'ingaggio: un Diario anticipato');
  Seguito.regola(1);            // primo giro: nessun Diario nuovo
  let r = Seguito.regola(D);    // Diario 1: paga
  ok(Knight.oro === 100 - 12 && c.arretrati === 0 && c.fedelta === 65, `paga regolare (oro ${Knight.oro}, fedeltà ${c.fedelta})`);
  ok(Seguito.fattore(c) === 1, 'pagato: effetti pieni');
  Knight.oro = 0;
  r = Seguito.regola(2 * D);
  ok(c.arretrati === 1 && Seguito.fattore(c) === 0.5 && c.fedelta === 55, `ritardo breve (fedeltà ${c.fedelta})`);
  r = Seguito.regola(3 * D);
  ok(c.arretrati === 2 && Seguito.fattore(c) === 0 && r.eventi.some(e => e.tipo === 'confronto' && e.id === c.id), 'ritardo lungo: evento di confronto');
  ok(!Seguito.confronto(c.id, 'salda', 3 * D).ok, 'confronto: saldare senza oro non riesce');
  Knight.oro = 100;
  ok(Seguito.confronto(c.id, 'salda', 3 * D).ok && c.arretrati === 0 && c.debito === 0 && Knight.oro === 100 - 18, `confronto saldato (oro ${Knight.oro})`);
  Seguito.regola(4 * D);
  ok(Knight.oro === 82, 'saldato con un Diario in più: il Diario dopo non si paga di nuovo');
  // Leale senza paga: se ne va al terzo Diario, debito d'onore dopo 4.
  Knight.oro = 0; Knight.onore = 0;
  for (let d = 5; d <= 7; d++) Seguito.regola(d * D);
  ok(!Seguito.compagno(c.id) && Seguito.ex.some(e => e.id === c.id && e.come === 'abbandono'), 'leale: abbandono al terzo Diario senza paga');
  for (let d = 8; d <= 11; d++) Seguito.regola(d * D);
  ok(Knight.onore === -1, `debito d'onore non saldato: Onore −1 (${Knight.onore})`);
  Seguito.regola(12 * D);
  ok(Knight.onore === -1, 'debito d\'onore: una volta sola');
  // Recupero entro 6 Diari.
  Knight.oro = 200;
  ok(Seguito.recuperabili('borgo.1', 12 * D).length === 1, 'abbandono recuperabile nel luogo d\'ingaggio');
  ok(Seguito.riprendiEx(c.id, 12 * D).ok && Seguito.compagno(c.id).fedelta === SEGUITO.fedelta.ripresa, 'ripreso con fedeltà 40');
}
{
  cavaliere('maestro', 0);
  Knight.oro = 6;
  const v = compagno('ombra', 0, 'venale', 0);
  ok(Knight.oro === 1, 'ingaggio Ombra');
  Knight.oro = 0;
  for (let d = 1; d <= 3; d++) Seguito.regola(d * D);
  const e = Seguito.ex.find(x => x.id === v.id);
  ok(e && e.come === 'tradimento', 'venale: tradimento al terzo Diario senza paga');
  Knight.oro = 1000;
  const costo = Seguito.costoRipresa(e);
  ok(costo === e.debito * 2 + e.paga, 'dopo un tradimento si riprende con arretrati ×2');
  ok(!Seguito.riprendiEx(v.id, 10 * D).ok, 'oltre 6 Diari non si trova più');
  // Traditore che torna nemico: aggancio per gli incontri (una volta sola, dopo i 6 Diari del recupero).
  e.nemico = true;
  ok(Seguito.traditoreNemico(8 * D) === null, 'traditore: non prima della fine del recupero');
  const t = Seguito.traditoreNemico(10 * D);
  ok(t && t.id === v.id && t.tipo === 'ombra', 'traditore che torna nemico');
  Seguito.traditoreAffrontato(v.id, 'vittoria');
  ok(Seguito.traditoreNemico(20 * D) === null, 'traditore affrontato: non torna più');
  // Congedo con arretrati: Onore −1.
  cavaliere('maestro', 50);
  const c2 = compagno('conoscitore', 0, 'leale', 0);
  Knight.oro = 0; Seguito.regola(1); Seguito.regola(D);
  ok(Seguito.congeda(c2.id, D).ok && Knight.onore === -1, 'congedo con arretrati: Onore −1');
  cavaliere('maestro', 50);
  const c3 = compagno('conoscitore', 0, 'leale', 0);
  ok(Seguito.congeda(c3.id, 1).ok && Knight.onore === 0, 'congedo in regola: nessun costo');
  // Disonore: le indoli leali perdono fedeltà.
  cavaliere('maestro', 500);
  const l = compagno('lama', 0, 'leale', 0), w = compagno('ombra', 0, 'venale', 0);
  Seguito.regola(1); Knight.onore = -2; Seguito.regola(D);
  ok(l.fedelta === 60 + 5 - 10 && w.fedelta === 65, `disonore: leale ${l.fedelta}, venale ${w.fedelta}`);
  // Promessa rotta.
  cavaliere('maestro', 6);
  const p = compagno('lama', 0, 'leale', 0);
  Knight.oro = 0; Seguito.regola(1); Seguito.regola(D); Seguito.regola(2 * D);
  Seguito.confronto(p.id, 'prometti', 2 * D);
  Seguito.regola(3 * D);
  ok(!Seguito.compagno(p.id) && Knight.onore === -1, 'promessa non mantenuta: se ne va e Onore −1');
}

// ─── 3. Apprendista ────────────────────────────────────────────────────────────────────────────────────────────────
{
  cavaliere('garzone');
  ok(!Seguito.accogliApprendista({ origine: 'prova' }, 0, 1).ok, 'il garzone non prende apprendisti');
  let usciti = 0, primaDi4 = 0, durate = [];
  for (let s = 0; s < 400; s++) {
    cavaliere('errante');
    Seguito.accogliApprendista({ origine: 'prova', lealta: 50, ambizione: 40 }, 0, s);
    Seguito.regola(0, { seme: s });
    const a = Seguito.apprendista;
    for (let d = 1; d <= 60 && Seguito.apprendista; d++) {
      Seguito.regola(d * D, { seme: s });
      if (!Seguito.apprendista) { usciti++; durate.push(d); if (d < SEGUITO.apprendista.minDiari) primaDi4++; }
      else if (d === 25) ok(Seguito.apprendista.stadio === 2 && Knight.postiZaino() === Items.ZAINO_POSTI + 2, 'apprendista cresciuto: scudiero, +2 posti');
    }
    if (s === 0) ok(a.crescita > 0, 'crescita');
  }
  ok(primaDi4 === 0, `apprendista uscito prima di 4 Diari: ${primaDi4}`);
  durate.sort((a, b) => a - b);
  const med = durate[Math.floor(durate.length / 2)];
  ok(usciti > 350 && med >= 6 && med <= 16, `apprendista: usciti ${usciti}/400, durata mediana ${med} Diari`);
  if (MISURA) console.log(`apprendista: durata mediana ${med} Diari (min ${durate[0]}, max ${durate[durate.length - 1]})`);
  cavaliere('errante');
  Seguito.accogliApprendista({ origine: 'prova', lealta: 10 }, 0, 3);
  const r = Seguito.regola(0); Seguito.regola(D);
  ok(!Seguito.apprendista, 'lealtà sotto 15: se ne va di notte');
}

// ─── 4. Combattimento ──────────────────────────────────────────────────────────────────────────────────────────────
function scontro(nemico, seguito) {
  Knight.forza.cur = Knight.forza.max; Knight.salute.cur = Knight.salute.max; Knight.volonta.cur = Knight.volonta.max;
  for (const c of Seguito.compagni) { c.salute = 100; c.arretrati = 0; c.dove = seguito ? 'con' : 'via'; }
  if (Seguito.apprendista) { Seguito.apprendista.salute = 100; Seguito.apprendista.dove = seguito ? 'con' : 'via'; }
  const st = Combat.start({ enemy: nemico, terrain: 1 });
  let guardia = 0;
  while (!st.finito && guardia++ < 50) Combat.step(st, 'continua');
  return st;
}
function preparaSeguito(grado, apprendista) {
  cavaliere('maestro', 10000);
  compagno('lama', grado); compagno('ombra', grado); compagno('conoscitore', grado);
  if (apprendista) { Seguito.accogliApprendista({ origine: 'prova' }, 0, 1); Seguito.apprendista.crescita = 80; Seguito.apprendista.stadio = 2; }
}
function misura(nemico, grado, apprendista, n = 2000) {
  preparaSeguito(grado, apprendista);
  const tieni = JSON.stringify(Seguito.toJSON());
  const conta = (seg) => {
    let v = 0, m = 0, s = 0, inter = 0, caduti = 0;
    for (let i = 0; i < n; i++) {
      Seguito.fromJSON(JSON.parse(tieni));
      const st = scontro(nemico, seg);
      if (st.esito === 'vittoria') v++; if (st.esito === 'morte') m++;
      s += Knight.salute.max - Knight.salute.cur;
      if (st.seguito && st.seguito.intercettato) inter++;
      caduti += 3 + (apprendista ? 1 : 0) - Seguito.compagni.length - (Seguito.apprendista ? 1 : 0);
    }
    return { v: v / n, m: m / n, s: s / n, inter: inter / n, caduti: caduti / n };
  };
  return { senza: conta(false), con: conta(true) };
}
{
  const pct = (x) => `${Math.round(x * 100)} %`;
  const cav = misura('casata.cavaliere', 2, false);
  // Obiettivo (docs/COMPANIONS.md §4): il seguito pieno di veterani pagati vale +10…+20 punti di vittorie alla pari.
  const piu = cav.con.v - cav.senza.v;
  ok(piu >= 0.10 && piu <= 0.20, `seguito pieno di veterani contro il cavaliere avversario ${pct(cav.senza.v)} → ${pct(cav.con.v)} (obiettivo +10…+20 punti)`);
  ok(cav.con.m <= cav.senza.m, 'col seguito si muore meno');
  if (MISURA) {
    console.log('Nemico                 | seguito            | vittorie senza → con | morte senza → con | Salute persa | intercetta | caduti');
    const righe = [['casata.cavaliere', 2, false], ['casata.cavaliere', 0, false], ['casata.cavaliere', 2, true], ['banditi.predone', 2, false],
      ['casata.soldato', 2, false], ['bestie.orso', 2, false], ['bestie.lupo', 0, false], ['bestie.branco', 2, false]];
    for (const [nem, g, a] of righe) {
      const m = misura(nem, g, a);
      console.log(`${nem.padEnd(22)} | ${(['novizi', 'provati', 'veterani'][g] + (a ? ' + appr.' : '')).padEnd(18)} | ${pct(m.senza.v).padStart(5)} → ${pct(m.con.v).padStart(5)}      | ${pct(m.senza.m).padStart(4)} → ${pct(m.con.m).padStart(4)}       | ${m.senza.s.toFixed(0).padStart(3)} → ${m.con.s.toFixed(0).padStart(3)}   | ${pct(m.con.inter).padStart(5)}      | ${m.con.caduti.toFixed(2)}`);
    }
  }
  if (MISURA) {
    // Scontri di fila senza riposo: qui il seguito si consuma e intercetta.
    for (const [nem, k] of [['casata.cavaliere', 3], ['casata.soldato', 3]]) {
      const r = { senza: 0, con: 0, inter: 0, caduti: 0 }, n = 2000;
      for (const seg of [false, true]) for (let i = 0; i < n; i++) {
        preparaSeguito(2, false);
        Knight.forza.cur = Knight.forza.max; Knight.salute.cur = Knight.salute.max;
        if (!seg) for (const c of Seguito.compagni) c.dove = 'via';
        for (let j = 0; j < k; j++) {
          const st = Combat.start({ enemy: nem, terrain: 1 });
          let g = 0; while (!st.finito && g++ < 50) Combat.step(st, 'continua');
          if (st.seguito && st.seguito.intercettato) r.inter++;
          if (st.esito === 'morte') { r[seg ? 'con' : 'senza']++; break; }
        }
        if (seg) r.caduti += 3 - Seguito.compagni.length;
      }
      console.log(`${k} × ${nem} di fila: morte ${pct(r.senza / n)} → ${pct(r.con / n)}, intercettazioni ${pct(r.inter / n)} delle serie, caduti in media ${(r.caduti / n).toFixed(2)}`);
    }
  }
  // Intercettazione: una volta sola, il cavaliere resta a 1, chi intercetta è la Lama.
  preparaSeguito(2, false);
  const st = Combat.start({ enemy: 'casata.cavaliere', terrain: 1 });
  Knight.salute.cur = 5;
  const lama = Seguito.compagni.find(c => c.tipo === 'lama');
  const d1 = Seguito.ferita(st, 30);
  ok(d1 === 4 && st.seguito.intercettato === lama.id, `intercettazione: il cavaliere resta a 1 (danno ${d1})`);
  Knight.danneggia(d1, 'salute');
  const d2 = Seguito.ferita(st, 30);
  ok(d2 >= 1 && Knight.salute.cur - d2 <= 0, 'seconda volta nello stesso scontro: nessuna intercettazione');
  // Chi cade esce dal seguito, gli altri perdono fedeltà.
  lama.salute = 0;
  const f0 = Seguito.compagni.find(c => c.tipo === 'ombra').fedelta;
  const fine = Seguito.fineScontro(st, 'vittoria', 10);
  ok(!Seguito.compagni.includes(lama) && Seguito.ex.some(e => e.id === lama.id && e.come === 'morte'), 'il caduto esce dal seguito');
  ok(Seguito.compagni.find(c => c.tipo === 'ombra').fedelta === f0 - 10, 'la morte di un compagno pesa sugli altri');
  ok(fine.righe.length > 0, 'righe di fine scontro');
  // Senza seguito il combattimento è quello di prima (stato null).
  cavaliere('maestro');
  ok(Combat.start({ enemy: 'bestie.lupo' }).seguito === null, 'senza seguito: state.seguito null');
  // Parlamento col Conoscitore da Onore +1.
  preparaSeguito(0, false); Knight.onore = 1;
  ok(Combat.scelteDisponibili(Combat.start({ enemy: 'casata.cavaliere' })).includes('parlamento'), 'Conoscitore: parlamento con Onore +1');
  cavaliere('maestro'); Knight.onore = 1;
  ok(!Combat.scelteDisponibili(Combat.start({ enemy: 'casata.cavaliere' })).includes('parlamento'), 'senza Conoscitore: parlamento da Onore +2');
}

// ─── 5. Covi ───────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const sito = (id, tipo, variante) => ({ id, tipo, variante, nome: `Luogo ${id}`, x: 0, z: 0 });
  ok(!Seguito.profilo(sito('a', 'villaggio')) && !Seguito.profilo(sito('b', 'rovina', 'nessuna')), 'villaggi abitati e varianti ignote non sono covi');
  for (const k of Object.keys(SEGUITO.covi)) { const [t, v] = k.split('.'); ok(!!Seguito.profilo(sito(k, t, v)), `profilo ${k}`); }
  cavaliere('errante', 1000);
  ok(!Seguito.puoRiprendere(sito('t1', 'abbandonato', 'torre')).ok, 'errante: nessun covo');
  cavaliere('veterano', 1000);
  ok(!Seguito.puoRiprendere(sito('t1', 'abbandonato', 'torre'), { stima: -1 }).ok, 'terra ostile: no');
  ok(Seguito.puoRiprendere(sito('t1', 'abbandonato', 'torre'), { stima: -1, diCasa: true }).ok, 'terre della propria casata: sì');
  ok(!Seguito.puoRiprendere(sito('t1', 'abbandonato', 'torre'), { meta: true }).ok, 'meta di un incarico: no');
  ok(Seguito.riprendi(sito('t1', 'abbandonato', 'casale'), 0, { stima: null }).ok && Knight.oro === 970, 'primo covo ×1');
  ok(Seguito.puoRiprendere(sito('t2', 'grotta'), {}).costo === 50, 'secondo covo ×2');
  Seguito.riprendi(sito('t2', 'grotta'), 0, {}); Seguito.riprendi(sito('t3', 'rovina', 'torre'), 0, {});
  ok(Seguito.covi.length === 3 && !Seguito.puoRiprendere(sito('t4', 'abbandonato', 'maniero')).ok, 'veterano: al più 3 covi');
  ok(!Seguito.sistema('t2', 'stalla').ok, 'grotta: niente stalla');
  ok(!Seguito.sistema('t1', 'volieria').ok, 'volieria: rinviata a G4');
  ok(Seguito.sistema('t1', 'stalla').ok && Seguito.sistema('t1', 'deposito').ok && Seguito.sistema('t1', 'alloggio').ok, 'strutture del casale');
  // Stalla: il cavallo resta con le bisacce piene; a piedi si compra senza permuta.
  Knight.cavallo = Items.makeMount('corsiero');
  Knight.zaino = Array.from({ length: Items.ZAINO_POSTI + 3 }, () => 'Pane e formaggio');
  ok(Seguito.lasciaCavallo('t1').ok && !Knight.cavallo && Knight.zaino.length === Items.ZAINO_POSTI, 'lasciare il cavallo: le bisacce restano con lui');
  const oro0 = Knight.oro;
  ok(Knight.compraCavallo('ronzino').ok && Knight.oro === oro0 - Items.MOUNTS.ronzino.prezzo, 'a piedi si compra senza permuta');
  ok(Seguito.riprendiCavallo('t1', 0).ok && Knight.cavallo.id === 'corsiero' && Knight.zaino.length === Items.ZAINO_POSTI + 3, 'riprendere il cavallo con le bisacce (scambio col ronzino)');
  ok(Seguito.covo('t1').cavalli.length === 1 && Seguito.covo('t1').cavalli[0].id === 'ronzino', 'il ronzino resta nella stalla');
  ok(Seguito.deposita('t1', 0).ok && Seguito.covo('t1').deposito.length === 1, 'deposito');
  // Degrado: niente cassa.
  cavaliere('veterano', 1000);
  Seguito.riprendi(sito('c', 'abbandonato', 'maniero'), 0, {});
  for (const s of ['stalla', 'deposito', 'alloggio']) Seguito.sistema('c', s);
  Knight.cavallo = Items.makeMount('destriero'); Seguito.lasciaCavallo('c');
  Knight.cavallo = Items.makeMount('ronzino'); Seguito.lasciaCavallo('c');
  Knight.zaino = ['Torcia', 'Bende di lino', 'Pane e formaggio']; for (let i = 0; i < 3; i++) Seguito.deposita('c', 0);
  const l = compagno('lama'); Seguito.lasciaAlCovo('c', l.id, 0);
  const cv = Seguito.covo('c');
  ok(Seguito.costoCustode(cv) === 5, 'custode: 3 + 1 per cavallo');
  ok(Seguito.pagaCustode('c', 2).ok && cv.cassa === 10, 'anticipo al custode');
  const vmax = cv.cavalli[0].vigoreMax;
  Seguito.regola(1); Seguito.regola(D); Seguito.regola(2 * D);
  ok(cv.nonPagati === 0 && cv.cavalli[0].vigoreMax === vmax, 'pagato: nulla cambia');
  Knight.oro = 10000;
  for (let d = 3; d <= 5; d++) Seguito.regola(d * D);   // nonPagati 1..3
  ok(cv.nonPagati === 3 && cv.cavalli[0].vigoreMax < vmax && cv.custode, `2–3 Diari: il cavallo deperisce (${cv.cavalli[0].vigoreMax}/${vmax})`);
  ok(Seguito.pagaCustode('c', 2).ok && cv.nonPagati === 0, 'saldo degli arretrati');
  for (let d = 6; d <= 7; d++) Seguito.regola(d * D);
  ok(cv.cavalli[0].vigoreMax === vmax && cv.cassa === 0, 'due Diari pagati: il cavallo torna pieno');
  for (let d = 8; d <= 11; d++) Seguito.regola(d * D);   // nonPagati 1..4
  ok(!cv.custode && Seguito.compagno(l.id), '4 Diari: il custode se ne va, i compagni restano');
  Seguito.regola(12 * D);
  ok(!Seguito.compagno(l.id), '5 Diari: i compagni lasciati se ne vanno');
  Seguito.regola(13 * D); Seguito.regola(14 * D);
  ok(cv.deposito.length === 2 && cv.cavalli.length === 2, '7 Diari: sparisce un oggetto, i cavalli restano');
  ok(cv.deposito.includes('Bende di lino'), 'sparisce prima il meno prezioso');
  Seguito.regola(15 * D); Seguito.regola(16 * D);
  ok(cv.cavalli.length === 1, '9 Diari: un cavallo preso');
  for (let d = 17; d <= 19; d++) Seguito.regola(d * D);
  ok(!Seguito.covo('c') && Seguito.persi.some(p => p.id === 'c'), '12 Diari: covo perso');
  // Terra diventata ostile: paga doppia.
  cavaliere('esperto', 1000);
  Seguito.riprendi(sito('o', 'grotta'), 0, {});
  Seguito.regola(D, { ostile: () => true });
  ok(Seguito.costoCustode(Seguito.covo('o')) === 6, 'terra ostile: custode a paga doppia');
}

// ─── 6. Locande ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  cavaliere('errante', 100);
  Knight.cavallo = Items.makeMount('corsiero');
  const b = { id: 'borgo.7', nome: 'Borgo Prova' };
  ok(Seguito.lasciaInLocanda(b, 9, 0).ok && Knight.oro === 97 && !Knight.cavallo, 'locanda: 1 oro ogni 3 giorni');
  ok(Seguito.debitoLocanda(Seguito.inLocanda('borgo.7')[0], 15) === 2, 'debito oltre l\'anticipo');
  ok(Seguito.riprendiDaLocanda('borgo.7', 0, 15).ok && Knight.oro === 95 && Knight.cavallo, 'ripreso saldando');
  Seguito.lasciaInLocanda(b, 3, 20);
  Seguito.regola(20 + 3 + 49); ok(Seguito.inLocanda('borgo.7').length === 1, 'prima di 2 Diari di debito resta');
  const r = Seguito.regola(20 + 3 + 50); ok(Seguito.inLocanda('borgo.7').length === 0 && r.avvisi.length, 'con 2 Diari di debito l\'oste lo vende');
  Knight.cavallo = Items.makeMount('ronzino');
  const oroG = Knight.oro;
  ok(Seguito.lasciaInLocanda(b, 1, 0, true).ok && Knight.oro === oroG, 'gratis per la propria casata');
  Seguito.regola(1000); ok(Seguito.inLocanda('borgo.7').length === 1, 'gratis: mai venduto');
}

// ─── 7. Salvataggio ────────────────────────────────────────────────────────────────────────────────────────────────
{
  const prepara = () => {
    cavaliere('veterano', 80);
    compagno('lama', 1, 'venale'); compagno('ombra', 0, 'leale'); compagno('conoscitore', 2, 'leale');
    Seguito.accogliApprendista({ origine: 'prova' }, 0, 77);
    Seguito.riprendi({ id: 'cv', tipo: 'abbandonato', variante: 'torre', nome: 'Torre' }, 0, {});
    Seguito.regola(1, { seme: 5 });
  };
  const gioca = (da, a) => { const log = []; for (let d = da; d <= a; d++) log.push(JSON.stringify(Seguito.regola(d * D, { seme: 5 }))); return log.join('|') + JSON.stringify(Seguito.toJSON()) + Knight.oro + Knight.onore; };
  prepara(); const tutto = gioca(1, 30);
  prepara(); gioca(1, 12);
  const blob = JSON.stringify(Seguito.toJSON()), oro = Knight.oro, onore = Knight.onore;
  Seguito.reset(); Seguito.fromJSON(JSON.parse(blob)); Knight.oro = oro; Knight.onore = onore;
  ok(JSON.stringify(Seguito.toJSON()) === blob, 'toJSON/fromJSON identici');
  // Rifare 13..30 dopo la ripresa: confronto con la parte finale della partita intera.
  prepara(); gioca(1, 12); const a1 = gioca(13, 30);
  prepara(); gioca(1, 12); const b2 = JSON.stringify(Seguito.toJSON()); const o2 = Knight.oro, n2 = Knight.onore;
  Seguito.reset(); Seguito.fromJSON(JSON.parse(b2)); Knight.oro = o2; Knight.onore = n2;
  ok(gioca(13, 30) === a1, 'regola deterministica dopo la ripresa da JSON');
  ok(tutto.length > 0, 'partita intera');
  Seguito.fromJSON(undefined);
  ok(!Seguito.apprendista && Seguito.compagni.length === 0 && Seguito.ultimoDiario === null, 'salvataggio di prima: seguito vuoto');
  // Blob di save.js.
  prepara();
  const b = Save.buildBlob();
  ok(b.knight.seguito && b.knight.seguito.compagni.length === 3 && b.knight.seguito.covi.length === 1, 'save.js salva il seguito');
  Seguito.reset();
  ok(Save.applyBlob(JSON.parse(JSON.stringify(b))) && Seguito.compagni.length === 3 && Seguito.covi.length === 1, 'save.js ricarica il seguito');
  delete b.knight.seguito;
  ok(Save.applyBlob(JSON.parse(JSON.stringify(b))) && Seguito.compagni.length === 0, 'blob senza seguito: vuoto');
}

// ─── 8. Interfaccia (js/3d/seguito3d.js) con una Carta del cronista finta ──────────────────────────────────────────
// Ogni carta si apre e ogni scelta disponibile si applica senza errori (esplorazione in ampiezza, profondità limitata).
async function verificaInterfaccia() {
  for (const n of ['Seguito', 'SEGUITO', 'Knight', 'Calendar', 'Items', 'COMPAGNI_DATI']) globalThis[n] = G(n);
  const { creaSeguito3d } = await import(path.join(RADICE, 'js/3d/seguito3d.js'));
  let ultima = null, aperta = false, giorno = 300;
  const carta = { seme: 570549, siti: [
    { id: 1, tipo: 'abbandonato', variante: 'maniero', x: 1000, z: 1000 },
    { id: 2, tipo: 'grotta', x: 5000, z: 5000, nome: 'Grotta Prova' },
    { id: 3, tipo: 'rovina', variante: 'chiesa', x: 9000, z: 9000 } ] };
  const casate = { fazioneDiLuogo: (id) => (id === 7 ? { id: 'citta.7', tipo: 'citta' } : null), perLuogo: () => ({ id: 'casata.A', nome: 'Casata A' }),
    casataDi: () => ({ id: 'casata.A', nome: 'Casata A' }) };
  const ui = creaSeguito3d({ carta: () => carta, casate: () => casate, cartaCronista: { mostra: (c) => { ultima = c; aperta = true; }, chiudi: () => { aperta = false; } },
    ESCI: { testo: 'Esci', scegli: () => { aperta = false; } }, annotaCronaca: () => {}, annotaNotizia: () => {}, salvaOra: () => {},
    giornoDiGioco: () => giorno, inStoria: () => true, signoreAttuale: () => null, diCasa: () => false, provaFinita: () => false,
    messaggio: () => {}, posizione: () => ({ x: 0, z: 0 }), bioma: () => 2, dormiNelBorgo: () => 'Dormi.', cartaAperta: () => aperta, riapriDiario: () => {} });
  let carte = 0;
  const esplora = (apri, prof = 3) => {
    apri();
    if (!aperta || !ultima || prof <= 0) return;
    const c = ultima;
    carte++;
    ok(typeof c.titolo === 'string' && Array.isArray(c.opzioni) && c.opzioni.some((o) => o.testo === 'Esci' || o.testo.startsWith('Torna')), `carta «${c.titolo}» senza uscita`);
    for (const o of c.opzioni.filter((x) => x.disponibile !== false && x.testo !== 'Esci')) {
      const salva = JSON.stringify(Seguito.toJSON()), oro = Knight.oro, cav = Knight.cavallo && { ...Knight.cavallo }, zaino = [...Knight.zaino];
      try { esplora(() => o.scegli(), prof - 1); } catch (e) { ok(false, `«${c.titolo}» → «${o.testo}»: ${e.message}`); }
      Seguito.fromJSON(JSON.parse(salva)); Knight.oro = oro; Knight.cavallo = cav; Knight.zaino = zaino;
    }
  };
  cavaliere('veterano', 300);
  Calendar.fineVeglia();
  Knight.cavallo = Items.makeMount('corsiero');
  Knight.zaino = ['Pane e formaggio', 'Torcia'];
  const borgo = { id: 3, tipo: 'rocca', nome: 'Borgo Prova' }, citta = { id: 7, tipo: 'rocca', nome: 'Città Prova' };
  for (const [tipo, l] of [['taverna', borgo], ['stalla', borgo], ['taverna', citta], ['chiesa', { id: 9, tipo: 'monastero' }], ['porta', { sito: { id: 4, tipo: 'eremo' } }]]) {
    const ops = ui.opzioniPorta(tipo, l);
    ok(ops.length > 0, `${tipo} di ${l.nome ?? l.tipo ?? 'eremo'}: nessuna opzione del seguito`);
    for (const o of ops) esplora(() => o.scegli());
  }
  // Un compagno con arretrati e il confronto.
  compagno('lama', 1, 'leale', giorno); Seguito.regola(giorno);
  Knight.oro = 0; Seguito.regola(giorno + D); giorno += 2 * D;
  aperta = false; ui.controlla(); Knight.oro = 300;
  ok(aperta && /parlarti/.test(ultima.titolo), 'ritardo lungo: si apre la carta del confronto');
  esplora(() => {}, 0);
  for (const o of ultima.opzioni) { const s0 = JSON.stringify(Seguito.toJSON()), oro = Knight.oro; try { o.scegli(); } catch (e) { ok(false, `confronto «${o.testo}»: ${e.message}`); } Seguito.fromJSON(JSON.parse(s0)); Knight.oro = oro; }
  // Covi: invito vicino al luogo, ripresa, e la carta del covo con le sue strutture.
  ok(ui.sitoVicino(1010, 990)?.id === 1 && !ui.sitoVicino(1100, 1000), 'luogo da covo entro 30 m');
  // Accampamenti di soldati e mercanti: uomini d'arme col tasto E (niente porte); i briganti no.
  carta.siti.push({ id: 5, tipo: 'accampamento', variante: 'soldati', x: 20000, z: 20000 }, { id: 6, tipo: 'accampamento', variante: 'briganti', x: 30000, z: 30000 });
  ok(ui.sitoVicino(20005, 20000)?.id === 5 && !ui.sitoVicino(30000, 30000), 'accampamento di soldati sì, di briganti no');
  ok(/uomini/.test(ui.invito(carta.siti[3])), 'invito dell\'accampamento');
  esplora(() => ui.apriCovo(carta.siti[3]), 3);
  { let lame = 0, altri = 0;
    for (let i = 0; i < 300; i++) { const c = Seguito.candidato({ id: `s${100 + i}`, tipo: 'soldati' }, 400, { seme: 3 }); if (c && !c.rifiuta) (c.tipo === 'lama' ? lame++ : altri++); }
    ok(lame > 100 && altri === 0, `accampamenti di soldati: solo Lame (${lame})`); }
  for (const s of carta.siti) esplora(() => ui.apriCovo(s), 4);
  Seguito.riprendi(carta.siti[0], giorno, {}); for (const k of ['stalla', 'deposito', 'alloggio']) Seguito.sistema(1, k);
  Seguito.lasciaCavallo(1);
  esplora(() => ui.apriCovo(carta.siti[0]), 4);
  const segni = ui.segniCarta();
  ok(segni.some((g) => g.tipo === 'covo' && g.x === 1000 && g.z === 1000), 'segno del covo sulla Carta');
  Knight.cavallo = Items.makeMount('ronzino'); Seguito.lasciaInLocanda({ id: 'l3', nome: 'Borgo Prova', x: 400, z: 500 }, 5, giorno);
  ok(ui.segniCarta().some((g) => g.tipo === 'stalla' && g.x === 400 && g.z === 500), 'segno del cavallo dall\'oste');
  const dia = ui.sezioneDiario();
  ok(dia.blocchi.length >= 3 && dia.blocchi.every((b) => Array.isArray(b.righe)), 'sezione del diario');
  ok(carte > 20, `carte esplorate: ${carte}`);
}
// Per gli incarichi di addestramento e dei covi (sessione Missioni): insegna, coviLista, donaAlCovo.
{
  cavaliere('esperto');
  Seguito.accogliApprendista({ nome: 'Tito' }, 0, 1);
  const r = Seguito.insegna(40);
  ok(Seguito.apprendista.crescita === 40 && r.length === 1, 'insegna: l\'apprendista cresce (e cambia stadio)');
  ok(Seguito.insegna(5).length === 0 && Seguito.apprendista.crescita === 45, 'insegna senza cambio di stadio');
  Seguito.covi.push({ id: 9, sito: { id: 9, tipo: 'rovina', variante: 'torre', x: 10, z: 20 }, nome: 'la torre', strutture: {}, cassa: 0, cavalli: [], deposito: [] });
  ok(JSON.stringify(Seguito.coviLista()) === '[{"id":9,"x":10,"z":20,"nome":"la torre"}]', 'coviLista');
  const d = Seguito.donaAlCovo(9, { struttura: 'deposito', cassa: 6 });
  ok(d.ok && Seguito.covo(9).strutture.deposito && Seguito.covo(9).cassa === 6, `donaAlCovo: ${d.testo}`);
  ok(!Seguito.donaAlCovo(99, { cassa: 1 }).ok, 'donaAlCovo: covo che non è tuo');
}
verificaInterfaccia().catch((e) => { errori.push('interfaccia: ' + e.stack); }).finally(() => {
console.log(`${prove} prove.`);
if (errori.length) { console.log(`${errori.length} errori:\n- ` + errori.join('\n- ')); process.exit(1); }
console.log('Nessun errore.');
});
