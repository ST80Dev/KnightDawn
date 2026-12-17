#!/usr/bin/env node
// Knight Dawn — partite sicure (docs/ESPLORAZIONE_3D.md, «Partite sicure»): il mondo di una partita si conserva in un pacco
// (impacchettaCarta / spacchettaCarta, js/mondo/generatore.js) e si rilegge identico. In Node, senza browser.
//   node tools/verifica_mondi.js              seme 570549
//   node tools/verifica_mondi.js 570549,12345
//   node tools/verifica_mondi.js --regioni    (pochi secondi, senza Carta) regioni reali: ogni regione con i suoi slot di
//                                             salvataggio, una partita delle Marche scritta prima resta dov'era e si rilegge
//                                             identica, una partita di un'altra regione non la tocca; ?mondo= dell'indirizzo
// Per ogni seme: Carta completa come nel Worker (~60 s), con le casate di base, pacco, rilettura; la Carta riletta deve
// essere identica (isDeepStrictEqual), con gli stessi riferimenti condivisi, la stessa firma del mondo e le stesse casate
// (costruisciCasate dai dati salvati = generaCasate). Esce con 1 se no.
'use strict';
const path = require('path');
const util = require('util');
const RADICE = path.join(__dirname, '..');
const arg = process.argv.slice(2).find((a) => /^\d/.test(a));
const SEMI = arg ? arg.split(',').map(Number) : [570549];

/** Regioni reali e salvataggi (deciso con l'utente il 17/12/2026: più regioni, ognuna con le sue partite). */
async function verificaRegioni() {
  const fs = require('fs');
  const vm = require('vm');
  const { REGIONI, regioneDaUrl } = await import(path.join(RADICE, 'js/mondo/reale.js'));
  const SCRIPT = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map((m) => m[1]);
  const memoria = {};
  const ctx = vm.createContext({ console: { ...console, warn: () => {} }, Math, JSON, Date, Set, Map, Object, Array, setTimeout,
    localStorage: { getItem: (k) => memoria[k] ?? null, setItem: (k, v) => { memoria[k] = String(v); }, removeItem: (k) => { delete memoria[k]; } } });
  for (const f of SCRIPT) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctx, { filename: f });
  const G = (e) => vm.runInContext(e, ctx);
  const Save = G('Save'), VERSIONE = G('SAVE_VERSION'), TUTTI = G('ALL_SLOTS');
  const errori = [];
  const ok = (c, m) => { if (!c) errori.push(m); };
  // 1. Ogni regione ha i suoi due slot, diversi da quelli del mondo generato (0, 6), dei manuali (1–5) e delle altre regioni.
  const usati = new Map([[0, 'generato'], [6, 'generato'], ...[1, 2, 3, 4, 5].map((s) => [s, 'manuali'])]);
  for (const r of Object.keys(REGIONI)) {
    for (const m of ['libera', 'storia']) {
      const s = Save.slotAutosave(m, r);
      ok(!usati.has(s), `${r}/${m}: slot ${s} già di ${usati.get(s)}`);
      ok(TUTTI.includes(s), `${r}/${m}: slot ${s} fuori da ALL_SLOTS`);
      usati.set(s, r);
    }
  }
  // 2. Le Marche tengono gli slot di prima (7 Libera, 8 Storia): le partite già salvate restano dove sono.
  ok(Save.slotAutosave('libera', 'nordmarche') === 7 && Save.slotAutosave('storia', 'nordmarche') === 8, 'Marche: slot cambiati');
  // 3. Una Storia delle Marche scritta come la scriveva il gioco prima si rilegge identica, e una partita di un'altra regione
  //    (anche di una regione futura, con i suoi slot) non la tocca.
  const riga = (mondo, nome) => ({ slot: 8, player_name: nome, label: 'E1 L1', updated_at: '2026-12-01T10:00:00.000Z',
    data: { version: VERSIONE, modalita: 'storia', mondo, knight: { nome }, calendar: {}, scena: { seme: 570549 } } });
  const marche = JSON.stringify(riga('nordmarche', 'Arondel'));
  memoria['knightdawn.slot.8'] = marche;
  ok(Save.esporta('storia', 'nordmarche') === JSON.stringify(JSON.parse(marche), null, 1), 'Marche: la partita salvata non si rilegge identica');
  ok(Save.infoPartita('storia', 'nordmarche')?.nome === 'Arondel', 'Marche: il menu non vede la partita salvata');
  ok(Save.infoPartita('storia', 'generato') === null, 'Marche: la partita compare nel mondo generato');
  for (const r of Object.keys(REGIONI).filter((k) => k !== 'nordmarche').concat('dolomiti')) {
    Save.importa('storia', riga(r, 'Prova'), r);
    ok(memoria['knightdawn.slot.8'] === marche, `${r}: la sua partita ha sostituito quella delle Marche`);
    ok(Save.infoPartita('storia', r)?.nome === 'Prova', `${r}: la sua partita non si rilegge`);
  }
  // 4. Indirizzo: ?mondo=reale resta le Marche; la chiave della regione apre la regione; il resto nessuna.
  ok(regioneDaUrl('reale') === 'nordmarche', '?mondo=reale non apre le Marche');
  for (const r of Object.keys(REGIONI)) ok(regioneDaUrl(r) === r, `?mondo=${r} non apre ${r}`);
  ok(regioneDaUrl('') === null && regioneDaUrl('altro') === null, '?mondo= sconosciuto apre una regione');
  // 5. Ogni regione ha i suoi file e i dati che il gioco legge.
  for (const [r, R] of Object.entries(REGIONI)) {
    ok(fs.existsSync(path.join(RADICE, R.cartella, 'regione.json')), `${r}: manca ${R.cartella}regione.json`);
    ok(R.nome && R.riga && R.clima?.temperaturaMare != null && R.valichi?.length === 2, `${r}: voce di REGIONI incompleta`);
  }
  console.log(`regioni ${Object.keys(REGIONI).join(', ')}: ${errori.length ? 'NO\n  ' + errori.join('\n  ') : 'ok'}` +
    ` — slot ${[...usati].filter(([s]) => s > 6).map(([s, r]) => `${s} ${r}`).join(', ')}`);
  process.exit(errori.length ? 1 : 0);
}

(async () => {
  if (process.argv.includes('--regioni')) return verificaRegioni();
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade, precalcolaStrade, aggiungiTraghetti }, S, { aggiungiSiti, completaSiti },
    { pianteVillaggi }, { aggiungiNomi }, G, F] = await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js',
    'villaggi.js', 'nomi.js', 'generatore.js', 'fazioni.js'].map(imp));
  let falliti = 0;
  for (const seme of SEMI) {
    const t0 = performance.now();
    const carta = S.fiumiFini(generaCarta(seme));                 // le fasi del Worker (lavoratore.js), in sequenza
    aggiungiLuoghi(carta); S.terrenoBase(carta);
    aggiungiNomi(completaSiti(aggiungiStrade(aggiungiSiti(carta))));
    aggiungiTraghetti(carta); precalcolaStrade(carta); pianteVillaggi(carta);
    carta.griglia = S.grigliaMondo(carta); carta.terrenoBase = null;
    carta.versioneMondo = 'prova-1';
    carta.casate = F.datiCasate(carta);                          // come nel Worker, prima di conservare il mondo
    const msCarta = performance.now() - t0;
    let t = performance.now();
    const pacco = await G.impacchettaCarta(carta);
    const msPacco = performance.now() - t;
    t = performance.now();
    const riletta = await G.spacchettaCarta(pacco);
    const msRilettura = performance.now() - t;
    const errori = [];
    if (!util.isDeepStrictEqual(carta, riletta)) errori.push('la Carta riletta non è identica');
    const v = carta.valichi?.[0], vr = riletta.valichi?.[0];
    if (v && carta.valichiCarta?.[0]?.valli === v.valli && riletta.valichiCarta?.[0]?.valli !== vr.valli) errori.push('riferimento condiviso perso');
    if (JSON.stringify(G.firmaMondo(carta)) !== JSON.stringify(G.firmaMondo(riletta))) errori.push('firma del mondo diversa');
    if (G.firmaMondo(riletta).versione !== 'prova-1') errori.push('la firma non usa la versione del mondo');
    // Le casate salvate col mondo, ricostruite, sono quelle che il codice di oggi fa dalla Carta.
    const fa = F.generaCasate(carta), fb = F.costruisciCasate(riletta, riletta.casate), J = JSON.stringify;
    if (['casate', 'unioni', 'alleanze', 'citta', 'ordini'].some((k) => J(fa[k]) !== J(fb[k]))
      || fa.territorio.some((x, i) => x !== fb.territorio[i])
      || fa.casate.some((a) => fa.casate.some((b) => fa.relazione(a.id, b.id) !== fb.relazione(a.id, b.id)))) errori.push('casate diverse');
    console.log(`seme ${seme}: ${errori.length ? 'NO' : 'ok'} — pacco ${(pacco.length / 1e6).toFixed(1)} MB, ${msPacco.toFixed(0)} ms;` +
      ` rilettura ${msRilettura.toFixed(0)} ms; Carta ${(msCarta / 1000).toFixed(0)} s${errori.length ? '\n  ' + errori.join('\n  ') : ''}`);
    if (errori.length) falliti++;
  }
  process.exit(falliti ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
