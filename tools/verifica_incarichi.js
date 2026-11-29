#!/usr/bin/env node
// Knight Dawn — verifica automatica degli incarichi (js/incarichi.js, js/data/incarichi.js), in Node, senza browser.
// L'utente gioca al buio: questa è la prova principale che il catalogo non ha vicoli ciechi.
//   node tools/verifica_incarichi.js            controlli completi (esce con 1 se qualcosa non va)
//   node tools/verifica_incarichi.js --dettagli  in più: esiti per strada e probabilità degli scontri
//
// 1. Struttura: tappe e destinazioni esistono, ogni tappa si raggiunge, da ogni tappa si arriva a una fine anche senza
//    scelte con requisiti, la riuscita si raggiunge, il fallimento pure (strada o scadenza), ogni scontro ha una tappa
//    per ogni esito, i tipi di luogo e le ore sono noti.
// 2. Tutte le strade, col motore vero: ogni scelta, ogni ramo a caso, ogni esito di scontro (forzato), in tre stati del
//    cavaliere (garzone, scudiero, cavaliere). Ogni strada finisce in pochi passi, senza eccezioni; oro, Onore ed
//    Esperienza dell'incarico intero restano nei limiti della sua fase (Incarichi.LIMITI).
// 3. Simulazione: partite a caso col combattimento vero (Combat.resolveAuto); ogni incarico deve riuscire e fallire.
// 4. Salvataggio: un incarico aperto sopravvive a toJSON/fromJSON e si chiude dopo.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const SCRIPT = ['js/config.js', 'js/knight.js', 'js/calendar.js', 'js/news.js', 'js/data/enemies.js', 'js/combat.js',
  'js/events.js', 'js/data/items.js', 'js/incarichi.js', 'js/data/incarichi.js'];
const DETTAGLI = process.argv.includes('--dettagli');

const ctx = vm.createContext({ console, Math, JSON, Date, Set, Map, Object, Array });
for (const f of SCRIPT) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctx, { filename: f });
const G = (expr) => vm.runInContext(expr, ctx);
const Incarichi = G('Incarichi'), Knight = G('Knight'), Calendar = G('Calendar'), Combat = G('Combat');
const Events = G('Events'), Enemies = G('Enemies'), Items = G('Items');

const errori = [], avvisi = [];
const err = (id, m) => errori.push(`${id}: ${m}`);
const TIPI_SITO = ['villaggio', 'ovile', 'mulino', 'eremo', 'rovina', 'grotta', 'ospizio', 'sentinella', 'abbandonato', 'fantastico', 'accampamento'];
const ORE = [undefined, 'giorno', 'sera', 'notte'];
const FINI = new Set(['riuscito', 'fallito']);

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
// Contesto degli eventi come lo passa il motore 3D, con un sito di ogni tipo a 2 km.
const trovaSito = (tipi) => ({ x: 2000, z: 0, tipo: tipi[0] });
const contesto = (extra) => Object.assign(Events._ctx({ trovaSito, storia: true }), extra || {});
// Porta il calendario a un'ora del giorno (indice canonico) senza cambiare fase.
function oraA(indice) { if (Calendar.indiceNelGiorno() !== indice) Calendar.avanzaFinoA(indice); }

// ─── 1. Struttura ────────────────────────────────────────────────────────────
function destinazioni(s) {
  if (s.combat) return Incarichi.ESITI_SCONTRO.map(e => s.combat[e] || s.combat.altrimenti || 'fallito');
  if (s.caso) return s.caso.map(c => c.vai);
  return s.vai ? [s.vai] : [];
}
function struttura(def) {
  const id = def.id, tappe = def.tappe || {};
  if (!['veglia', 'errante'].includes(def.fase)) err(id, `fase sconosciuta «${def.fase}»`);
  if (!def.titolo) err(id, 'senza titolo');
  if (!def.offerta || !def.offerta.dove || !Incarichi.RUOLI_PORTA.includes(def.offerta.dove.porta)) err(id, 'offerta senza una porta nota');
  if (!tappe[def.inizio]) err(id, `tappa d'inizio «${def.inizio}» inesistente`);
  if (tappe[def.inizio] && tappe[def.inizio].dove.qui) err(id, 'la tappa d\'inizio non può essere «qui»');
  for (const [tid, t] of Object.entries(tappe)) {
    const dove = t.dove || {};
    const tipi = ['porta', 'sito', 'fuori', 'qui'].filter(k => dove[k]);
    if (tipi.length !== 1) err(id, `tappa ${tid}: «dove» deve avere uno solo fra porta, sito, fuori, qui`);
    if (dove.porta && !Incarichi.RUOLI_PORTA.includes(dove.porta)) err(id, `tappa ${tid}: porta sconosciuta «${dove.porta}»`);
    if (dove.sito && (!Array.isArray(dove.sito) || dove.sito.some(x => !TIPI_SITO.includes(x)))) err(id, `tappa ${tid}: tipo di sito sconosciuto`);
    if (!ORE.includes(t.ore)) err(id, `tappa ${tid}: ore sconosciute «${t.ore}»`);
    if (!t.testo) err(id, `tappa ${tid}: senza testo`);
    if (!t.proposito && !def.proposito) err(id, `tappa ${tid}: senza proposito per il diario`);
    if (!(t.opzioni || []).length) err(id, `tappa ${tid}: senza scelte`);
    if (dove.qui && t.opzioni.some(s => !destinazioni(s).length)) err(id, `tappa ${tid}: una tappa «qui» non può avere «Non ora» (non si riaprirebbe)`);
    for (const s of t.opzioni || []) {
      if (!s.text) err(id, `tappa ${tid}: scelta senza testo`);
      const n = [s.vai, s.caso, s.combat].filter(Boolean).length;
      if (n > 1) err(id, `tappa ${tid}, «${s.text}»: vai, caso e combat si escludono`);
      if (s.caso && Math.abs(s.caso.reduce((a, c) => a + c.p, 0) - 1) > 1e-9) err(id, `tappa ${tid}, «${s.text}»: le probabilità non fanno 1`);
      if (s.combat && !Enemies.catalog[s.combat.enemy]) err(id, `tappa ${tid}: nemico sconosciuto «${s.combat.enemy}»`);
      if (s.combat) for (const k of Object.keys(s.combat)) {
        if (!['enemy', 'terrain', 'altrimenti', ...Incarichi.ESITI_SCONTRO].includes(k)) err(id, `tappa ${tid}: esito di scontro sconosciuto «${k}»`);
      }
      for (const d of destinazioni(s)) if (!FINI.has(d) && !tappe[d]) err(id, `tappa ${tid}, «${s.text}»: destinazione «${d}» inesistente`);
      for (const e of s.effects || []) if (typeof e !== 'function' && e.type === 'combat') err(id, `tappa ${tid}: gli scontri vanno in «combat», non negli effetti`);
    }
  }
  // Raggiungibilità e uscite.
  const archi = (tid, soloLibere) => (tappe[tid].opzioni || []).filter(s => !soloLibere || !s.prereq).flatMap(destinazioni);
  const visita = (da, soloLibere) => {
    const visti = new Set(), coda = [da];
    while (coda.length) {
      const t = coda.pop();
      if (visti.has(t)) continue;
      visti.add(t);
      if (!FINI.has(t) && tappe[t]) coda.push(...archi(t, soloLibere));
    }
    return visti;
  };
  if (!tappe[def.inizio]) return;
  const raggiunte = visita(def.inizio, false);
  for (const tid of Object.keys(tappe)) if (!raggiunte.has(tid)) err(id, `tappa ${tid} irraggiungibile`);
  if (!raggiunte.has('riuscito')) err(id, 'non si può completare');
  if (!raggiunte.has('fallito') && !def.scadenza) err(id, 'non si può fallire (né strada né scadenza)');
  for (const tid of raggiunte) {
    if (FINI.has(tid)) continue;
    const r = visita(tid, true);
    if (!r.has('riuscito') && !r.has('fallito') && !def.scadenza) err(id, `vicolo cieco: da ${tid} non si arriva a una fine senza requisiti`);
    if (!r.has('riuscito') && !r.has('fallito') && def.scadenza) avvisi.push(`${id}: da ${tid} senza requisiti si esce solo per scadenza`);
    if (!visita(tid, false).has('riuscito')) avvisi.push(`${id}: da ${tid} la riuscita non è più possibile`);
  }
}

// ─── 2. Tutte le strade, col motore vero ─────────────────────────────────────
// Una strada = la sequenza di scelte (indice della scelta, indice del caso o esito dello scontro), tappa per tappa.
// Si rigioca da capo ogni strada (lo stato del cavaliere è globale), forzando caso ed esiti.
function giocaStrada(def, fase, stato, strada) {
  preparaFase(fase, stato);
  oraA(1);
  const ist = Incarichi.accetta(def.id, contesto());
  if (!ist) return { nonOfferto: true };
  const oro0 = Knight.oro, onore0 = Knight.onore, esp0 = Incarichi.espInAttesa;
  const salvaRng = Incarichi.rng, salvaAuto = Combat.resolveAuto;
  let i = 0, passi = 0;
  const scelte = [];
  try {
    while (Incarichi.attivi.includes(ist)) {
      if (++passi > 30) return { errore: 'più di 30 tappe: ciclo?', scelte };
      const t = Incarichi.tappaDi(ist);
      if (t.ore === 'notte') oraA(5); else if (t.ore === 'giorno') oraA(1);
      const elenco = Incarichi.scelte(ist, contesto());
      // Solo scelte che portano avanti («Non ora» non conta come strada) e disponibili in questo stato.
      const valide = elenco.map((e, k) => ({ ...e, k })).filter(e => destinazioni(e.scelta).length);
      if (!valide.length) return { errore: `tappa ${ist.tappa}: nessuna scelta porta avanti`, scelte };
      const passo = strada[i] || { scelta: 0, ramo: 0 };
      if (!strada[i]) strada[i] = passo;
      const e = valide[passo.scelta];
      scelte.push({ tappa: ist.tappa, n: valide.length, rami: e.scelta.combat ? Incarichi.ESITI_SCONTRO.length : e.scelta.caso ? e.scelta.caso.length : 1 });
      if (!e.disponibile) return { indisponibile: true, scelte };
      Incarichi.rng = () => { const c = e.scelta.caso; let a = 0; for (let j = 0; j < passo.ramo; j++) a += c[j].p; return a + c[passo.ramo].p / 2; };
      Combat.resolveAuto = () => ({ esito: Incarichi.ESITI_SCONTRO[passo.ramo], cronaca: [] });
      Events.applyEffects(Incarichi.effettiDi(ist, e.scelta), contesto());
      i++;
    }
  } catch (ex) {
    return { errore: ex.stack, scelte };
  } finally {
    Incarichi.rng = salvaRng; Combat.resolveAuto = salvaAuto;
  }
  const chiuso = Incarichi.chiusi[Incarichi.chiusi.length - 1];
  return { esito: chiuso.esito, oro: Knight.oro - oro0, onore: Knight.onore - onore0, esp: Incarichi.espInAttesa - esp0, scelte };
}
function tutteLeStrade(def) {
  const lim = Incarichi.LIMITI[def.fase], esiti = { riuscito: 0, fallito: 0 };
  const estremi = { oro: [Infinity, -Infinity], onore: [Infinity, -Infinity], esp: [Infinity, -Infinity] };
  let strade = 0;
  for (const stato of STATI_FASE[def.fase]) {
    // Visita in profondità come un contaschilometri a base variabile: dopo ogni strada si fa scattare l'ultima scelta
    // (o l'ultimo ramo) che ha ancora un'alternativa, e si tronca il resto.
    let strada = [];
    for (;;) {
      const r = giocaStrada(def, def.fase, stato, strada);
      if (r.nonOfferto) { if (stato === STATI_FASE[def.fase].at(-1)) err(def.id, `non si offre (stato ${stato})`); break; }
      if (r.errore) err(def.id, `strada ${JSON.stringify(strada)} (${stato}): ${r.errore}`);
      else if (!r.indisponibile) {
        strade++;
        esiti[r.esito === 'riuscito' ? 'riuscito' : 'fallito']++;
        for (const k of ['oro', 'onore', 'esp']) { estremi[k][0] = Math.min(estremi[k][0], r[k]); estremi[k][1] = Math.max(estremi[k][1], r[k]); }
        if (r.oro > lim.oro) err(def.id, `strada ${JSON.stringify(strada)} (${stato}): oro +${r.oro} oltre il limite ${lim.oro}`);
        if (Math.abs(r.onore) > lim.onore) err(def.id, `strada ${JSON.stringify(strada)} (${stato}): Onore ${r.onore} oltre il limite ±${lim.onore}`);
        if (r.esp > lim.esperienza || r.esp < 0) err(def.id, `strada ${JSON.stringify(strada)} (${stato}): Esperienza ${r.esp} fuori dai limiti`);
      }
      if (strade > 5000) { err(def.id, 'più di 5000 strade: troppo ramificato?'); return null; }
      const sc = r.scelte || [];
      let j = sc.length - 1;
      for (; j >= 0; j--) {
        const q = strada[j], t = sc[j];
        if (q.ramo + 1 < t.rami) { strada = [...strada.slice(0, j), { scelta: q.scelta, ramo: q.ramo + 1 }]; break; }
        if (q.scelta + 1 < t.n) { strada = [...strada.slice(0, j), { scelta: q.scelta + 1, ramo: 0 }]; break; }
      }
      if (j < 0) break;
    }
  }
  if (!esiti.riuscito) err(def.id, 'nessuna strada riesce');
  if (!esiti.fallito && !def.scadenza) err(def.id, 'nessuna strada fallisce');
  return { strade, esiti, estremi };
}

// Scadenza: accettato e lasciato lì, si chiude come «scaduto» quando passa il tempo, con le conseguenze del fallimento.
function scadenza(def) {
  if (!def.scadenza) return;
  preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
  oraA(1);
  const ist = Incarichi.accetta(def.id, contesto());
  if (!ist) return;
  Calendar.avanzaMinuti(def.scadenza - 1);
  Incarichi.tick(contesto());
  if (!Incarichi.aperto(def.id)) err(def.id, 'scaduto prima del tempo');
  Calendar.avanzaMinuti(2);
  Incarichi.tick(contesto());
  if (Incarichi.aperto(def.id)) err(def.id, 'non scade');
  else if (Incarichi.chiusi.at(-1).esito !== 'scaduto') err(def.id, 'la scadenza non chiude come «scaduto»');
}

// ─── 3. Simulazione col combattimento vero ───────────────────────────────────
function simula(def, n = 400) {
  const conti = { riuscito: 0, fallito: 0, nonOfferto: 0 };
  for (let p = 0; p < n; p++) {
    const stato = STATI_FASE[def.fase][p % STATI_FASE[def.fase].length];
    preparaFase(def.fase, stato);
    oraA(1);
    const ist = Incarichi.accetta(def.id, contesto());
    if (!ist) { conti.nonOfferto++; continue; }
    for (let k = 0; k < 40 && Incarichi.attivi.includes(ist); k++) {
      const t = Incarichi.tappaDi(ist);
      if (t.ore === 'notte') oraA(5); else if (t.ore === 'giorno') oraA(1);
      const ok = Incarichi.scelte(ist, contesto()).filter(e => e.disponibile && destinazioni(e.scelta).length);
      const e = ok[(Math.random() * ok.length) | 0];
      Events.applyEffects(Incarichi.effettiDi(ist, e.scelta), contesto());
    }
    if (Incarichi.attivi.includes(ist)) { err(def.id, 'simulazione: non finisce in 40 scelte'); break; }
    conti[Incarichi.chiusi.at(-1).esito === 'riuscito' ? 'riuscito' : 'fallito']++;
  }
  if (!conti.riuscito) err(def.id, `simulazione: mai riuscito in ${n} partite`);
  if (!conti.fallito && !def.scadenza) err(def.id, `simulazione: mai fallito in ${n} partite`);
  return conti;
}
// Probabilità degli scontri per lo stato tipico della fase (informativa; sotto il 15 % di vittorie un avviso).
function scontri(def) {
  const out = [];
  for (const [tid, t] of Object.entries(def.tappe)) for (const s of t.opzioni) {
    if (!s.combat) continue;
    for (const stato of STATI_FASE[def.fase]) {
      const c = {};
      for (let k = 0; k < 500; k++) {
        preparaFase(def.fase, stato);
        const r = Combat.resolveAuto({ enemy: s.combat.enemy, terrain: 1, knight: Knight });
        c[r.esito] = (c[r.esito] || 0) + 1;
      }
      const v = (c.vittoria || 0) / 5;
      if (v < 15) avvisi.push(`${def.id}, ${tid}: ${stato} contro ${s.combat.enemy} vince solo il ${v} %`);
      out.push(`${tid} ${stato} vs ${s.combat.enemy}: ` + Object.entries(c).map(([e, x]) => `${e} ${x / 5} %`).join(', '));
    }
  }
  return out;
}

// ─── 4. Salvataggio ──────────────────────────────────────────────────────────
function salvataggio(def) {
  preparaFase(def.fase, STATI_FASE[def.fase].at(-1));
  oraA(1);
  const ist = Incarichi.accetta(def.id, contesto());
  if (!ist) return;
  const json = JSON.parse(JSON.stringify(Incarichi.toJSON()));
  Incarichi.reset();
  Incarichi.fromJSON(json);
  const ripreso = Incarichi.aperto(def.id);
  if (!ripreso || ripreso.tappa !== def.inizio) { err(def.id, 'non sopravvive al salvataggio'); return; }
  if (JSON.stringify(ripreso.legami) !== JSON.stringify(ist.legami)) err(def.id, 'i luoghi legati cambiano col salvataggio');
}

// ─── Esecuzione ──────────────────────────────────────────────────────────────
const defs = Object.values(Incarichi.catalogo);
const righe = [];
for (const def of defs) {
  const n0 = errori.length;
  struttura(def);
  if (errori.length > n0) { righe.push(`✗ ${def.id}: struttura`); continue; }
  const s = tutteLeStrade(def);
  scadenza(def);
  const sim = simula(def);
  salvataggio(def);
  const sc = scontri(def);
  if (!s) { righe.push(`✗ ${def.id}`); continue; }
  righe.push(`${errori.length > n0 ? '✗' : '✓'} ${def.id} (${def.fase}): ${s ? s.strade : 0} strade, ${s ? s.esiti.riuscito : 0} riescono, ` +
    `${s ? s.esiti.fallito : 0} falliscono${def.scadenza ? ', scade' : ''}; oro ${s.estremi.oro.join('…')}, Onore ${s.estremi.onore.join('…')}, ` +
    `Esperienza ${s.estremi.esp.join('…')}; simulate ${sim.riuscito} riuscite e ${sim.fallito} fallite`);
  if (DETTAGLI) righe.push(...sc.map(x => '    ' + x));
}
// Id unici e catalogo non vuoto.
if (!defs.length) errori.push('catalogo vuoto');
console.log(`Incarichi: ${defs.length} (${defs.filter(d => d.fase === 'veglia').length} nella Veglia, ${defs.filter(d => d.fase === 'errante').length} dopo l'investitura)`);
console.log(righe.join('\n'));
if (avvisi.length) console.log('\nAvvisi:\n  ' + avvisi.join('\n  '));
if (errori.length) { console.log('\nERRORI:\n  ' + errori.join('\n  ')); process.exit(1); }
console.log('\nNessun errore.');
