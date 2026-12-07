#!/usr/bin/env node
// Knight Dawn — verifica del mondo che si muove (js/mondo/cronaca.js), in Node, senza browser.
//   node tools/verifica_cronaca.js                 30 semi (570549 e 1…29), 10 periodi di 300 giorni ciascuno
//   node tools/verifica_cronaca.js 570549,7 --luci 20 --fatti    solo quei semi, più periodi, stampa i fatti grandi
// Il «periodo» della misura resta di 300 giorni (la Luce del calendario di prima): col calendario B (Luce = 50 giorni,
// 4/12/2026) le soglie per periodo restano confrontabili; cambia solo l'età dei signori (CRONACA.anno = 50).
// Controlli: nessuna casata sparisce del tutto né restano poche casate; nessuna casata ingoia il mondo; le guerre
// finiscono; la mappa politica cambia ma non impazzisce; deterministico (stesso seme, stessi fatti); lo stato si
// salva e riprende (JSON) senza cambiare la storia. Esce con 1 se qualcosa non va.
'use strict';
const path = require('path');
const RADICE = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const elenco = argv.find((a) => /^\d/.test(a) && !argv[argv.indexOf(a) - 1]?.startsWith('--'));
const SEMI = elenco ? elenco.split(',').map(Number) : [570549, ...Array.from({ length: 29 }, (_, i) => i + 1)];
const LUCI = argv.includes('--luci') ? Number(argv[argv.indexOf('--luci') + 1]) || 10 : 10;
const STAMPA = argv.includes('--fatti');
const PERIODO = 300;   // giorni di un periodo di misura (vedi sopra)
// Soglie dei controlli [DA BILANCIARE con la simulazione]
// Calendario B (4/12/2026): i signori muoiono ~5 volte più spesso a parità di giorni e le eredità concentrano un po' di più
// le terre: quotaCrescita 2 → 2,3 e crescita minima ammessa 4 → 5 rocche (una casata da 1 che eredita 3 rocche e ne prende
// una in guerra); le altre soglie invariate.
const SOGLIE = { viveMinime: 0.6, quotaMassima: 0.4, quotaCrescita: 2.3, crescitaMassima: 3, crescitaMinima: 5, guerraMassima: 900, cambioPerLuceMassimo: 0.25,
  cambioTotaleMinimo: 0.03, fattiPerDiarioMax: 25, guerrePerLuceMin: 0.3, giroMs: 5, pesoMassimo: 0.15 };

(async () => {
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade }, { fiumiFini }, { aggiungiSiti, completaSiti }, { aggiungiNomi },
    { generaCasate }, C] = await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'nomi.js', 'fazioni.js', 'cronaca.js'].map(imp));
  const giorni = LUCI * PERIODO;
  let falliti = 0;
  const tot = { tipi: {}, vive: [], cambio: [], guerre: [], durate: [], quote: [], fattiDiario: [], ms: [], giro: [], vista: [], peso: [[0, 0], [0, 0]] };
  for (const seme of SEMI) {
    const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
    aggiungiNomi(carta);
    const f = generaCasate(carta);
    C.preparaCronaca(carta, f);          // come nel gioco: al caricamento, fuori dalla misura dei giri
    const t0 = performance.now();
    const s = C.iniziaCronaca(carta, f);
    const terra0 = C.territorioCronaca(s, carta, f);
    const errori = [], fatti = [], avvisi0 = [];
    let prima = terra0, cambioMax = 0, giroMax = 0, vistaMax = 0;
    { // Al giorno 0 la vista viva è G3: stesse terre, stesse relazioni.
      const v0 = C.vistaCronaca(f, s, carta);
      if (v0.territorio.some((x, k) => x !== f.territorio[k])) errori.push('vista al giorno 0: terre diverse da G3');
      if (f.casate.some((a) => f.casate.some((b) => f.relazione(a.id, b.id) !== v0.relazione(a.id, b.id)))) errori.push('vista al giorno 0: relazioni diverse da G3');
    }
    for (let l = 1; l <= LUCI; l++) {
      // Un giro alla volta, come nel gioco (mai più di un giro per fotogramma): il giro più lento.
      for (let g = (l - 1) * PERIODO + C.CRONACA.giroMinore; g <= l * PERIODO; g += C.CRONACA.giroMinore) {
        const tg = performance.now();
        fatti.push(...C.avanzaCronaca(s, carta, f, g));
        giroMax = Math.max(giroMax, performance.now() - tg);
        // Persone di rilievo vive (signori ed eredi): nomi tutti diversi nel mondo (07/12/2026, «Chi è chi»).
        const nomi = Object.values(s.casate).filter((c) => c.viva !== false).flatMap((c) => [c.signore?.nome, c.erede?.nome]).filter(Boolean);
        if (new Set(nomi).size !== nomi.length && !errori.some((e) => e.startsWith('nomi ripetuti'))) {
          errori.push(`nomi ripetuti fra signori ed eredi al giorno ${g}: ${nomi.filter((n, i) => nomi.indexOf(n) !== i).join(', ')}`);
        }
      }
      // La vista viva (quella che usa il gioco) dice le stesse cose dello stato.
      const tv = performance.now(), v = C.vistaCronaca(f, s, carta);
      vistaMax = Math.max(vistaMax, performance.now() - tv);
      for (const [r, id] of Object.entries(s.proprietari)) if (s.casate[id]?.viva && v.perLuogo(Number(r))?.id !== id) { errori.push(`vista: la rocca ${r} non risulta della ${id}`); break; }
      for (const w of v.guerre) if (v.relazione(w.a[0], w.b[0]) !== -1) { errori.push(`vista: ${w.a[0]} e ${w.b[0]} in guerra ma non nemiche`); break; }
      for (const c of v.casate) if (!c.viva && c.rocche.length) { errori.push(`vista: ${c.id} estinta con rocche`); break; }
      const t = C.territorioCronaca(s, carta, f);
      let n = 0, terra = 0;
      for (let k = 0; k < t.length; k++) { if (t[k] !== -1 || prima[k] !== -1) terra++; if (t[k] !== prima[k]) n++; }
      cambioMax = Math.max(cambioMax, n / Math.max(1, terra));
      prima = t;
    }
    const ms = performance.now() - t0;
    if (giroMax > SOGLIE.giroMs) avvisi0.push(`un giro ha preso ${giroMax.toFixed(1)} ms (limite ${SOGLIE.giroMs})`);
    // Il peso del cavaliere (CRONACA.cavaliere): la stessa storia due volte, aiutando sempre la parte 'b' di ogni guerra
    // oppure no; le battaglie vinte da chi è aiutato devono salire, ma di poco (una guerra non si vince da soli).
    for (const aiuta of [false, true]) {
      const sa = C.iniziaCronaca(carta, f);
      let vinte = 0, tutte = 0;
      for (let g = C.CRONACA.giroMinore; g <= giorni; g += C.CRONACA.giroMinore) {
        const aiutati = new Set(sa.guerre.map((w) => w.lato.b[0]));
        if (aiuta) for (const id of aiutati) C.aiutaInGuerra(sa, id, 1);
        for (const x of C.avanzaCronaca(sa, carta, f, g)) {
          if (x.tipo !== 'battaglia' || !x.casate.some((id) => aiutati.has(id))) continue;
          tutte++; if (aiutati.has(x.dati.vincitore)) vinte++;
        }
      }
      tot.peso[aiuta ? 1 : 0][0] += vinte; tot.peso[aiuta ? 1 : 0][1] += tutte;
    }
    // Ripresa da JSON a metà: la storia deve essere la stessa.
    const s2 = C.iniziaCronaca(carta, f);
    C.avanzaCronaca(s2, carta, f, Math.floor(giorni / 2));
    const s3 = JSON.parse(JSON.stringify(s2));
    const resto = C.avanzaCronaca(s3, carta, f, giorni);
    const restoAtteso = fatti.filter((x) => x.giorno > Math.floor(giorni / 2 / C.CRONACA.giroMinore) * C.CRONACA.giroMinore);
    if (resto.length !== restoAtteso.length || resto.some((x, i) => x.id !== restoAtteso[i].id || x.testo !== restoAtteso[i].testo)) errori.push('ripresa dal salvataggio: storia diversa');
    // Controlli
    const ids = Object.keys(s.casate), vive = ids.filter((id) => s.casate[id].viva);
    if (vive.length < ids.length * SOGLIE.viveMinime) errori.push(`restano ${vive.length} casate su ${ids.length}`);
    const tf = C.territorioCronaca(s, carta, f);
    const celle = new Map(); let terra = 0;
    for (const v of tf) if (v >= 0) { celle.set(v, (celle.get(v) ?? 0) + 1); terra++; }
    const quota = Math.max(...celle.values()) / Math.max(1, terra);
    let quota0 = 0; { const m = new Map(); let t = 0; for (const v of terra0) if (v >= 0) { m.set(v, (m.get(v) ?? 0) + 1); t++; } quota0 = Math.max(...m.values()) / Math.max(1, t); }
    if (quota > Math.min(SOGLIE.quotaMassima, Math.max(0.25, quota0 * SOGLIE.quotaCrescita))) errori.push(`una casata ha il ${(quota * 100).toFixed(0)}% delle terre (all'inizio la più grande ne aveva il ${(quota0 * 100).toFixed(0)}%)`);
    for (const id of vive) {
      const r = C.roccheDi(s, id).length;
      if (r > Math.max(SOGLIE.crescitaMinima, s.iniziali[id] * SOGLIE.crescitaMassima)) errori.push(`${f.perId.get(id).nome}: ${r} rocche (all'inizio ${s.iniziali[id]})`);
    }
    const dichiarate = fatti.filter((x) => x.tipo === 'guerra.dichiarata'), finite = fatti.filter((x) => x.tipo === 'guerra.finita');
    for (const w of s.guerre) if (s.giorno - w.dal > SOGLIE.guerraMassima) errori.push(`guerra senza fine dal giorno ${w.dal}`);
    for (const x of finite) tot.durate.push(x.dati.giorni);
    let cambioTot = 0, terraTot = 0;
    for (let k = 0; k < tf.length; k++) { if (tf[k] !== -1 || terra0[k] !== -1) terraTot++; if (tf[k] !== terra0[k]) cambioTot++; }
    if (cambioMax > SOGLIE.cambioPerLuceMassimo) errori.push(`in un periodo cambia padrone il ${(cambioMax * 100).toFixed(0)}% delle terre`);
    if (cambioTot / terraTot < SOGLIE.cambioTotaleMinimo) errori.push(`in ${LUCI} periodi la mappa è quasi ferma (${(cambioTot / terraTot * 100).toFixed(1)}%)`);
    const avvisi = [...avvisi0];
    if (dichiarate.length / LUCI < SOGLIE.guerrePerLuceMin) avvisi.push(`mondo tranquillo: ${dichiarate.length} guerre in ${LUCI} periodi`);
    const perDiario = fatti.length / (giorni / C.CRONACA.giroMaggiore);
    if (perDiario > SOGLIE.fattiPerDiarioMax) errori.push(`troppi fatti: ${perDiario.toFixed(1)} per Diario`);
    const signoriCambiati = ids.filter((id) => s.casate[id].generazione > 1).length;
    for (const x of fatti) tot.tipi[x.tipo] = (tot.tipi[x.tipo] ?? 0) + 1;
    for (const x of fatti) if (!x.id || !x.tipo || !Number.isFinite(x.giorno) || !x.luogo || !Number.isFinite(x.luogo.x) || !x.casate?.length || !x.testo) { errori.push(`fatto malformato: ${JSON.stringify(x).slice(0, 120)}`); break; }
    tot.vive.push(vive.length / ids.length); tot.cambio.push(cambioTot / terraTot); tot.guerre.push(dichiarate.length / LUCI); tot.quote.push(quota);
    tot.fattiDiario.push(perDiario); tot.ms.push(ms); tot.giro.push(giroMax); tot.vista.push(vistaMax);
    console.log(`seme ${seme}: ${errori.length ? 'ERRORI' : 'ok'} · casate ${vive.length}/${ids.length}, guerre ${dichiarate.length} (finite ${finite.length}, in corso ${s.guerre.length}), `
      + `borghi presi ${fatti.filter((x) => x.tipo === 'borgo.preso').length}, ribellioni ${fatti.filter((x) => x.tipo === 'ribellione').length}, signori cambiati ${signoriCambiati}, `
      + `mappa cambiata ${(cambioTot / terraTot * 100).toFixed(0)}% (max ${(cambioMax * 100).toFixed(0)}% in un periodo), quota massima ${(quota * 100).toFixed(0)}%, `
      + `${perDiario.toFixed(1)} fatti per Diario · ${ms.toFixed(0)} ms`);
    for (const e of errori) console.log('   ✗ ' + e);
    for (const e of avvisi) console.log('   · ' + e);
    if (STAMPA) for (const x of fatti.filter((y) => y.peso >= 3)) console.log(`   g${x.giorno} ${x.tipo}: ${x.testo}`);
    if (errori.length) falliti++;
  }
  const forbice = (a, pct = false, d = 1) => { const m = (x) => (pct ? `${(x * 100).toFixed(0)}%` : x.toFixed(d)); return `${m(Math.min(...a))}–${m(Math.max(...a))}`; };
  const media = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  console.log(`\n${SEMI.length} semi × ${LUCI} periodi di ${PERIODO} giorni, ${falliti} con errori. Casate vive ${forbice(tot.vive, true)}, guerre per periodo ${forbice(tot.guerre)}, `
    + `durata delle guerre ${tot.durate.length ? `${Math.min(...tot.durate)}–${Math.max(...tot.durate)} giorni (media ${media(tot.durate).toFixed(0)})` : '—'}, `
    + `mappa cambiata ${forbice(tot.cambio, true)}, quota massima ${forbice(tot.quote, true)}, fatti per Diario ${forbice(tot.fattiDiario)}, calcolo ${forbice(tot.ms, false, 0)} ms, giro più lento ${forbice(tot.giro, false, 1)} ms, vista ${forbice(tot.vista, false, 1)} ms.`);
  const [senza, con] = tot.peso.map(([v, t]) => v / Math.max(1, t));
  console.log(`Peso del cavaliere: chi è sempre aiutato vince il ${(con * 100).toFixed(0)}% delle battaglie, senza aiuto il ${(senza * 100).toFixed(0)}%.`);
  if (!(con > senza) || con - senza > SOGLIE.pesoMassimo) { console.log(`   ✗ peso del cavaliere fuori misura (atteso fra 0 e +${SOGLIE.pesoMassimo * 100} punti)`); falliti++; }
  console.log('Fatti: ' + Object.entries(tot.tipi).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
  process.exit(falliti ? 1 : 0);
})();
