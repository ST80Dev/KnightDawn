#!/usr/bin/env node
// Knight Dawn — verifica delle fazioni (js/mondo/fazioni.js) sui mondi generati, in Node, senza browser.
//   node tools/verifica_fazioni.js                 30 semi (570549 e 1…29; ~6 s a seme)
//   node tools/verifica_fazioni.js 570549,777      solo quei semi
//   node tools/verifica_fazioni.js --dettagli      in più: casate, unioni e alleanze di ogni seme
// Controlli (verificaCasate): nomi e blasoni unici, almeno FAZIONI.minimoCasate casate, 2–4 unioni di almeno due casate
// senza rivali dentro, alleanze mai fra rivali, ogni casata con un territorio, la partenza nel territorio della sua
// casata. Riporta anche le quote: indipendenti, rivalità, terre di nessuno. Esce con 1 se qualcosa non va.
'use strict';
const path = require('path');
const RADICE = path.join(__dirname, '..');
const DETTAGLI = process.argv.includes('--dettagli');
const elenco = process.argv.slice(2).find((a) => /^\d/.test(a));
const SEMI = elenco ? elenco.split(',').map(Number) : [570549, ...Array.from({ length: 29 }, (_, i) => i + 1)];

(async () => {
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade }, { fiumiFini }, { aggiungiSiti, completaSiti }, { aggiungiNomi },
    { generaCasate, verificaCasate, blasonaturaDi }] =
    await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'nomi.js', 'fazioni.js'].map(imp));
  let falliti = 0;
  const somma = { casate: [], unioni: [], alleanze: [], indipendenti: [], libere: [], ms: [] };
  for (const seme of SEMI) {
    const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
    aggiungiNomi(carta);
    const t = performance.now();
    const f = generaCasate(carta);
    const ms = performance.now() - t;
    const v = verificaCasate(carta, f);
    somma.casate.push(v.casate); somma.unioni.push(v.unioni); somma.alleanze.push(v.alleanze);
    somma.indipendenti.push(v.indipendenti / v.casate); somma.libere.push(v.terreDiNessuno); somma.ms.push(ms);
    console.log(`seme ${seme}: ${v.ok ? 'ok' : 'ERRORI'} · ${v.casate} casate (${v.indipendenti} indipendenti), ${v.unioni} unioni, `
      + `${v.alleanze} alleanze, ${v.rivalita} rivalità, terre di nessuno ${(v.terreDiNessuno * 100).toFixed(0)}% · ${ms.toFixed(0)} ms`);
    for (const e of v.errori) console.log('   ✗ ' + e);
    if (!v.ok) falliti++;
    if (DETTAGLI) {
      for (const u of f.unioni) console.log(`   ${u.nome}: ${u.membri.map((id) => f.perId.get(id).nome).join(', ')}`);
      for (const a of f.alleanze) console.log(`   alleanza: ${(f.unione(a.a) ?? f.perId.get(a.a)).nome} + ${(f.unione(a.b) ?? f.perId.get(a.b)).nome}`);
      for (const c of f.casate) console.log(`   ${c.nome} (${c.carattere}, forza ${c.forza}): ${c.signore.titolo} ${c.signore.nome}, ${blasonaturaDi(c.blasone)}`);
    }
  }
  const forbice = (a, pct = false) => { const m = (x) => (pct ? `${(x * 100).toFixed(0)}%` : Number.isInteger(x) ? x : x.toFixed(0));
    return `${m(Math.min(...a))}–${m(Math.max(...a))}`; };
  console.log(`\n${SEMI.length} semi, ${falliti} con errori. Casate ${forbice(somma.casate)}, unioni ${forbice(somma.unioni)}, `
    + `alleanze ${forbice(somma.alleanze)}, indipendenti ${forbice(somma.indipendenti, true)}, terre di nessuno ${forbice(somma.libere, true)}, `
    + `calcolo ${forbice(somma.ms)} ms.`);
  process.exit(falliti ? 1 : 0);
})();
