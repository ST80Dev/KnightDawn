#!/usr/bin/env node
// Knight Dawn — partite sicure (docs/ESPLORAZIONE_3D.md, «Partite sicure»): il mondo di una partita si conserva in un pacco
// (impacchettaCarta / spacchettaCarta, js/mondo/generatore.js) e si rilegge identico. In Node, senza browser.
//   node tools/verifica_mondi.js              seme 570549
//   node tools/verifica_mondi.js 570549,12345
// Per ogni seme: Carta completa come nel Worker (~60 s), con le casate di base, pacco, rilettura; la Carta riletta deve
// essere identica (isDeepStrictEqual), con gli stessi riferimenti condivisi, la stessa firma del mondo e le stesse casate
// (costruisciCasate dai dati salvati = generaCasate). Esce con 1 se no.
'use strict';
const path = require('path');
const util = require('util');
const RADICE = path.join(__dirname, '..');
const arg = process.argv.slice(2).find((a) => /^\d/.test(a));
const SEMI = arg ? arg.split(',').map(Number) : [570549];

(async () => {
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
