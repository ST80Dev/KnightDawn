#!/usr/bin/env node
// Knight Dawn — verifica di «Attendi» (js/attesa.js), in Node, senza browser.
//   node tools/verifica_attesa.js        (esce con 1 se qualcosa non va)
//
// 1. N Passi d'attesa = N Passi di calendario, e la stessa fame che camminando per lo stesso tempo.
// 2. Forza: +forzaAperto a Passo all'aperto, +forzaRiparo al riparo, mai oltre il limite della fame; il cavallo riposa.
// 3. Gelo: solo di notte, all'aperto, senza fuoco, nei biomi freddi.
// 4. Fermate: incontro (si ferma al Passo che lo porta), motivo da `dopo` (notizia), giocatore che smette; nei luoghi
//    sicuri nessun incontro; accanto al fuoco meno incontri.
// 5. passiFinoA: fino a Vespri e fino all'alba, da ogni ora; al più un giorno.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const SCRIPT = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
const memoria = {};
const ctxVm = vm.createContext({ console, Math, JSON, Date, Set, Map, Object, Array, setTimeout,
  localStorage: { getItem: (k) => memoria[k] ?? null, setItem: (k, v) => { memoria[k] = String(v); }, removeItem: (k) => { delete memoria[k]; } } });
for (const f of SCRIPT) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctxVm, { filename: f });
const G = (expr) => vm.runInContext(expr, ctxVm);
const Attesa = G('Attesa'), ATTESA = G('ATTESA'), Knight = G('Knight'), Calendar = G('Calendar'), CALENDAR = G('CALENDAR'), VIAGGIO = G('VIAGGIO');

const errori = [];
let prove = 0;
const ok = (cond, msg) => { prove++; if (!cond) errori.push(msg); };
const giorno = () => Math.floor((Calendar.passiTotali + Calendar.frazione) / CALENDAR.PASSI_PER_GIORNO);
const giornata = () => Knight.controllaPasti(giorno());
const APERTO = { riparo: false, sicuro: false, fuoco: false, freddo: false, strada: false, incontri: false };

function cavaliere() {
  Calendar.init(); Calendar.fineVeglia();
  Knight.init('Prova');
  Knight.zaino = [];
  Knight.giornoControllato = giorno(); Knight.ultimoPasto = giorno();
  Knight.forza.cur = 10; Knight.salute.cur = Knight.salute.max;
  Knight.cavallo = { nome: 'Prova', vigore: 0, vigoreMax: 20 };
}

(async () => {
  // 1. Calendario e fame: attesa contro cammino
  for (const n of [1, 3, 8, 17]) {
    cavaliere();
    const p0 = Calendar.passiTotali;
    const r = await Attesa.esegui(n, () => APERTO, { giornata, rnd: () => 1 });
    const fatti = Math.min(n, ATTESA.massimo);
    ok(r.fatti === fatti && Calendar.passiTotali - p0 === fatti, `attesa di ${n}: ${r.fatti} Passi fatti, calendario +${Calendar.passiTotali - p0} (atteso ${fatti})`);
    const digiunoAttesa = Knight.digiunoGiorni, saluteAttesa = Knight.salute.cur;
    cavaliere();
    Calendar.avanzaMetri(fatti * VIAGGIO.METRI_PER_PASSO, 0);
    giornata();
    ok(Knight.digiunoGiorni === digiunoAttesa && Knight.salute.cur === saluteAttesa,
      `fame dopo ${fatti} Passi: attesa ${digiunoAttesa} giorni / Salute ${saluteAttesa}, cammino ${Knight.digiunoGiorni} / ${Knight.salute.cur}`);
  }

  // 2. Forza e cavallo
  cavaliere();
  Attesa.passo(APERTO, { giornata, rnd: () => 1 });
  ok(Knight.forza.cur === 10 + ATTESA.forzaAperto, `Forza all'aperto: ${Knight.forza.cur}`);
  ok(Knight.cavallo.vigore === VIAGGIO.VIGORE_RIPOSO_PER_PASSO, `cavallo dopo un Passo: vigore ${Knight.cavallo.vigore}`);
  Attesa.passo({ ...APERTO, riparo: true, sicuro: true }, { giornata, rnd: () => 1 });
  ok(Knight.forza.cur === 10 + ATTESA.forzaAperto + ATTESA.forzaRiparo, `Forza al riparo: ${Knight.forza.cur}`);
  ok(ATTESA.forzaRiparo < VIAGGIO.FORZA_RIPOSO_PER_PASSO, 'attendere ristora meno del riposo');
  Knight.digiunoGiorni = 4; Knight.forza.cur = Knight.limiteForza();
  Attesa.passo(APERTO, { rnd: () => 1 });
  ok(Knight.forza.cur <= Knight.limiteForza(), 'la Forza resta sotto il limite della fame');

  // 3. Gelo
  for (const [amb, atteso, nome] of [[{ ...APERTO, freddo: true }, true, 'freddo all\'aperto'], [{ ...APERTO, freddo: true, fuoco: true }, false, 'freddo col fuoco'],
    [{ ...APERTO, freddo: true, riparo: true }, false, 'freddo al riparo'], [APERTO, false, 'notte non fredda']]) {
    cavaliere();
    Calendar.avanza(CALENDAR.INDICE_NOTTE - 1 - Calendar.indiceNelGiorno());    // al Passo prima della notte
    const s0 = Knight.salute.cur;
    Attesa.passo(amb, { rnd: () => 1 });                                       // il Passo porta nella notte
    ok((Knight.salute.cur < s0) === atteso, `gelo (${nome}): Salute ${s0} → ${Knight.salute.cur}`);
  }
  cavaliere();
  const s0 = Knight.salute.cur;
  Attesa.passo({ ...APERTO, freddo: true }, { rnd: () => 1 });                  // di giorno
  ok(Knight.salute.cur === s0, 'niente gelo di giorno');

  // 4. Fermate
  cavaliere();
  let r = await Attesa.esegui(5, () => ({ ...APERTO, incontri: true }), { rnd: () => 0 });
  ok(r.fatti === 1 && r.motivo === 'incontro', `incontro: ${r.fatti} Passi, ${r.motivo}`);
  cavaliere();
  r = await Attesa.esegui(5, () => ({ ...APERTO, incontri: true, sicuro: true, riparo: true }), { rnd: () => 0 });
  ok(r.fatti === 5 && r.motivo === 'fine', `luogo sicuro: ${r.fatti} Passi, ${r.motivo}`);
  cavaliere();
  let n = 0;
  r = await Attesa.esegui(5, () => APERTO, { rnd: () => 1, dopo: () => (++n === 2 ? 'notizia' : null) });
  ok(r.fatti === 2 && r.motivo === 'notizia', `notizia: ${r.fatti} Passi, ${r.motivo}`);
  cavaliere();
  n = 0;
  r = await Attesa.esegui(5, () => APERTO, { rnd: () => 1, ferma: () => ++n > 3 });
  ok(r.fatti === 3 && r.motivo === 'smesso', `smesso: ${r.fatti} Passi, ${r.motivo}`);
  const pa = Attesa.probIncontro({ notte: true }), pf = Attesa.probIncontro({ notte: true, fuoco: true });
  ok(pf < pa && pa > 0 && Attesa.probIncontro({ sicuro: true, notte: true }) === 0, `probabilità: aperto ${pa}, fuoco ${pf}`);
  ok(Attesa.probIncontro({ strada: true }) < Attesa.probIncontro({}), 'su strada meno incontri che fuori');

  // 5. passiFinoA
  cavaliere();
  for (let i = 0; i < CALENDAR.PASSI_PER_GIORNO; i++) {
    const idx = Calendar.indiceNelGiorno();
    for (const meta of [0, 4]) {
      const k = Attesa.passiFinoA(meta);
      ok(k >= 1 && k <= CALENDAR.PASSI_PER_GIORNO && (idx + k) % CALENDAR.PASSI_PER_GIORNO === meta, `da ${idx} fino a ${meta}: ${k} Passi`);
    }
    Calendar.avanza(1);
  }

  if (errori.length) {
    console.log(`verifica_attesa: ${errori.length} errori su ${prove} prove`);
    for (const e of errori) console.log('  ✗ ' + e);
    process.exit(1);
  }
  console.log(`verifica_attesa: ${prove} prove, tutto bene`);
})();
