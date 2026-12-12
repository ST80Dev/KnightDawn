#!/usr/bin/env node
// Knight Dawn — varietà di notizie, voci, consigli e bandi (richiesta dell'utente, 12/12/2026: «in 4 Storie di prova
// sempre le stesse notizie, voci e consigli»), in Node, senza browser.
//   node tools/verifica_voci.js                 30 semi (570549 e 1…29), primi 10 giorni
//   node tools/verifica_voci.js 570549,7        solo quei semi
//   node tools/verifica_voci.js --stampa 570549 le frasi che vede il giocatore di quel seme, giorno per giorno
//   node tools/verifica_voci.js --giorni 5      altri giorni
//   node tools/verifica_voci.js --comuni        anche le frasi che si ritrovano identiche in più semi (le prime 30)
// Il mondo di ogni seme (Carta, nomi, casate, cronaca dei primi giorni) si genera come nel gioco (~15 s a seme) e si
// tiene in una cache nella cartella temporanea del sistema (per VERSIONE_GENERATORE): la seconda volta è subito pronto.
// Un giocatore tipo, uguale per tutti i semi: Veglia nei giorni 1–5 (lavori, lezioni, contado, investitura) e poi
// cavaliere; ogni giorno guarda gli avvisi (bandi, notizie, consigli a ogni ora), serve in taverna nella Veglia,
// parla con sei persone al mercato e con quattro viandanti (quattro battute ciascuno), sente i fatti del mondo.
// Misure: frasi viste e distinte per Storia, ripetizioni nella stessa Storia, frasi identiche fra due semi diversi nei
// primi 5 giorni (quota delle frasi viste in un seme che compaiono identiche nell'altro, media su tutte le coppie),
// e lo stesso a «scheletro» (nomi, numeri e direzioni tolti: quanto si somigliano i modelli). Per fonte e in tutto.
// Soglie: identiche fra semi < 20 % nei primi 5 giorni; ripetute nella stessa Storia < 10 %; nessun avviso con lo stesso
// contenuto (numeri e parole chiave) in due giorni di fila. Esce con 1 se non va.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i < 0 ? null : (argv[i + 1] || ''); };
const elenco = argv.find((a) => /^\d/.test(a) && !argv[argv.indexOf(a) - 1]?.startsWith('--'));
const STAMPA = arg('--stampa') ? +arg('--stampa') : null;
const SEMI = STAMPA ? [STAMPA] : elenco ? elenco.split(',').map(Number) : [570549, ...Array.from({ length: 29 }, (_, i) => i + 1)];
const GIORNI = +(arg('--giorni') || 10);
const COMUNI = argv.includes('--comuni');
const VEGLIA = 5;                       // giorni di Veglia del giocatore tipo
const SOGLIE = { identicheFraSemi: 0.20, ripetuteNellaStoria: 0.10 };

// ─── Il mondo di un seme (con cache) ──────────────────────────────────────────────────────────────────────────────
const DIREZIONI = ['a nord', 'a nord-est', 'a est', 'a sud-est', 'a sud', 'a sud-ovest', 'a ovest', 'a nord-ovest'];
const dirDa = (x, z, tx, tz) => DIREZIONI[Math.round(((Math.atan2(tx - x, -(tz - z)) / (Math.PI * 2)) * 8 + 8)) % 8];
function cammino(m) {                    // come main.js, cammino
  const min = m / 75;
  if (min < 20) return 'a due passi';
  if (min < 45) return "a mezz'ora di cammino";
  if (min < 80) return "a un'ora di cammino";
  const ore = Math.round(min / 30) / 2, intere = Math.floor(ore), mezza = ore > intere ? ' e mezza' : '';
  if (ore <= 9) return intere === 1 ? `a un'ora${mezza} di cammino` : `a ${intere} ore${mezza} di cammino`;
  return `a ${Math.round(min / 60 / 8)} giorni di cammino`;
}

async function mondo(seme) {
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const { VERSIONE_GENERATORE } = await imp('carta.js');
  const h = [...VERSIONE_GENERATORE].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
  const file = path.join(os.tmpdir(), 'kd-voci', `${h.toString(36)}-${seme}-${GIORNI}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade }, { fiumiFini }, { aggiungiSiti, completaSiti }, { aggiungiNomi, nomeCompleto },
    { generaCasate }, C] = await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'nomi.js', 'fazioni.js', 'cronaca.js'].map(imp));
  const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
  carta.seme ??= seme;
  aggiungiNomi(carta);
  const f = generaCasate(carta);
  C.preparaCronaca(carta, f);
  const s = C.iniziaCronaca(carta, f), fatti = [];
  for (let g = 1; g <= GIORNI; g++) for (const x of C.avanzaCronaca(s, carta, f, g) ?? []) fatti.push({ giorno: g, tipo: x.tipo, testo: x.testo, esito: x.testoEsito ?? null });
  const p = carta.luoghi.find((l) => l.partenza) ?? carta.luoghi[0];
  const cas = f.casataDi(p.x, p.z) ?? f.casate[0];
  const altre = f.casate.filter((c) => c !== cas);
  const vicino = (l) => ({ tipo: l.tipo, classe: l.classe ?? null, dimensione: l.dimensione ?? null, nome: nomeCompleto(l), toponimo: l.nome ?? null,
    d: Math.round(Math.hypot(l.x - p.x, l.z - p.z)), dove: dirDa(p.x, p.z, l.x, l.z), quanto: cammino(Math.hypot(l.x - p.x, l.z - p.z)),
    casata: f.casataDi(l.x, l.z)?.nome ?? null });
  const m = {
    seme, partenza: { nome: nomeCompleto(p), toponimo: p.nome, classe: p.classe },
    casata: { nome: cas.nome, cognome: cas.cognome, soprannome: cas.soprannome?.testo ?? null, signore: cas.signore?.nome ?? null,
      titolo: cas.signore?.titolo ?? 'signore', donna: !!cas.signore?.donna },
    rivale: altre.length ? { nome: altre[0].nome, soprannome: altre[0].soprannome?.testo ?? null } : null,
    casate: f.casate.map((c) => ({ nome: c.nome, soprannome: c.soprannome?.testo ?? null, signore: c.signore?.nome ?? null })),
    luoghi: carta.luoghi.filter((l) => l !== p).map(vicino).sort((a, b) => a.d - b.d).slice(0, 12),
    siti: carta.siti.map(vicino).filter((v) => v.d > 300 && v.d < 9000).sort((a, b) => a.d - b.d).slice(0, 60),
    fatti,
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(m));
  return m;
}

// ─── Il gioco (script classici, come in index.html) con un caso col seme, per misure ripetibili ──────────────────
function rngDa(seme) { let a = seme >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const CASO = { r: Math.random };
const MathSeme = Object.create(Math, { random: { value: () => CASO.r() } });
const SCRIPT = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map((m) => m[1]);
const ctxVm = vm.createContext({ console, Math: MathSeme, JSON, Date, Set, Map, Object, Array, String, Number, RegExp });
for (const f of SCRIPT) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctxVm, { filename: f });
const G = (expr) => vm.runInContext(expr, ctxVm);
const Calendar = G('Calendar');
// Le battute per strada stanno in carri3d.js (modulo con la grafica): se ne legge solo l'oggetto dei testi.
const BATTUTE = (() => { const t = fs.readFileSync(path.join(RADICE, 'js/3d/carri3d.js'), 'utf8'); const i = t.indexOf('export const BATTUTE = {');
  let d = 0, j = t.indexOf('{', i); for (let k = j; k < t.length; k++) { if (t[k] === '{') d++; else if (t[k] === '}' && --d === 0) return vm.runInNewContext('(' + t.slice(j, k + 1) + ')'); } return null; })();

// ─── Le fonti, come le usa il gioco (main.js: valoriVoci, fraseMercato, parlaPerStrada; i dati e js/data/voci.js) ──────
const PRESENTI = new Map([['stalla', 'borgo'], ['pozzo', 'rocca'], ['cucina', 'rocca'], ['taverna', 'borgo'], ['loggia', 'borgo'], ['guaritore', 'borgo'], ['cappella', 'rocca']]);
const VOCI_SITI = ['rovina', 'grotta', 'eremo', 'fantastico', 'accampamento', 'abbandonato', 'monastero', 'ospizio', 'mulino'];
function fonti(M) {
  const MERCATO = G('MERCATO'), F = MERCATO.frasi, Voci = G('Voci'), VOCI = G('VOCI'), aCaso = (a) => a[Math.floor(CASO.r() * a.length)];
  // Come main.js, valoriVoci: i dintorni del borgo di partenza (la Carta nella cache tiene i vicini già ordinati).
  const valori = () => {
    const v = { borgo: M.partenza.toponimo, casata: M.casata.nome, signore: M.casata.signore, rivale: M.rivale?.nome };
    const altro = Voci.pesca('vicino.luogo.0', M.luoghi.slice(0, 4)); if (altro) v.luogo = altro.nome;
    const vil = Voci.pesca('vicino.villaggio.0', M.siti.filter((q) => q.tipo === 'villaggio' && q.toponimo).slice(0, 5)); if (vil) v.villaggio = vil.toponimo;
    const sito = Voci.pesca('vicino.sito.0', M.siti.filter((q) => VOCI_SITI.includes(q.tipo) && q.d >= 500).slice(0, 6));
    if (sito) { v.sito = Voci.componi(Voci.fissa((VOCI.siti[sito.tipo] ?? ['un posto']).filter((t) => sito.toponimo || !t.includes('{nome}')), 'sito', sito.d), { nome: sito.toponimo }); v.dove = sito.dove; v.quanto = sito.quanto; }
    return v;
  };
  const pescaStrada = (chiave, lista, v) => Voci.pesca(`strada.${chiave}.${lista.length}`, lista.filter((t) => Voci.puo(t, v) || /\{(dove|quanto|meta|nome)\}/i.test(t))) ?? lista[0];
  return {
    bando: () => G('vegliaBando')(PRESENTI, { borgo: M.partenza.toponimo }).testo,
    pronto: () => Voci.fissaComposta(VOCI.pronto, { ...valori(), dove: G('vegliaDove')(PRESENTI, 'cappella') }, 'pronto'),
    // Come main.js, avvisaPrezzi: il primo giorno, poi solo quando cambia qualcosa (qui la fiera, un giorno ogni 6).
    prezzi: (g) => {
      const fiera = (d) => (d + M.seme) % 6 === 0, v = { borgo: M.partenza.toponimo, bende: 3 };
      if (g === 1) return Voci.fissaComposta(VOCI.prezzi[fiera(g) ? 'fiera' : 'primo'], { ...v, pane: fiera(g) ? 1 : 2 }, 'prezzi', 'l0');
      if (fiera(g) !== fiera(g - 1)) return Voci.fissaComposta(VOCI.prezzi[fiera(g) ? 'fiera' : 'fieraFinita'], { ...v, pane: fiera(g) ? 1 : 2 }, 'prezzi', 'l0', g);
      return null;
    },
    consigli: (st, g) => G('vegliaConsigli')({ ...st, presenti: PRESENTI, giorno: g, signore: M.casata.signore,
      lavoro: M.siti.filter((s) => s.tipo === 'villaggio' || s.tipo === 'mulino').slice(0, 2).map((s) => ({ id: s.nome, tipo: s.tipo, nome: s.toponimo, dove: s.dove })) }).map((c) => c.testo),
    notte: (g, ora) => Voci.fissaComposta(VOCI.notte[ora <= 3 ? 'pomeriggio' : ora <= 5 ? 'sera' : 'notte'], { posto: 'Un letto alla taverna', borgo: M.partenza.toponimo }, 'notte', 'l0', g),
    fame: (l, g) => Voci.fissaComposta(VOCI.fame[l === 2 ? 'affamato' : 'digiuno'], {}, 'fame', l, g),
    taverna: () => G('vegliaVoceTaverna')(valori()),
    mercato: (ruolo, merce) => {
      const v = valori();
      if (CASO.r() < MERCATO.spunto) {               // come spuntoMercato: un luogo, una fiera o una notizia
        const s = Voci.pesca('spunto.sito', M.siti.filter((q) => BATTUTE.voci[q.tipo]));
        const t = aCaso([
          () => (s ? '«' + Voci.componi(Voci.pesca('spunto.v.' + s.tipo, BATTUTE.voci[s.tipo]), { dove: s.dove, quanto: s.quanto, nome: s.toponimo }).replace(/^«|»$/g, '') + '»' : null),
          () => (v.luogo ? Voci.componi(Voci.pesca('spunto.fiera', MERCATO.spunti.fiera), { luogo: v.luogo, dove: 'a nord', giorni: '3 giorni', merce: Voci.pesca('merce', MERCATO.merciFiera) }) : null),
          () => (M.fatti.length ? Voci.componi(Voci.pesca('spunto.notizia', MERCATO.spunti.notizia), { notizia: aCaso(M.fatti).testo }) : null),
        ])();
        if (t) return t;
      }
      const lista = [...(ruolo === 'banco' ? F.banco[merce] : ruolo === 'cliente' ? F.cliente : ruolo === 'loggia' ? [...F.loggia, ...F.giro] : F.giro),
        ...F.ora.mattina, ...(F.parte[0] ?? [])].filter((t) => Voci.puo(t, v));
      return Voci.di(`mercato.l0.${ruolo}.${ruolo === 'banco' ? merce : ''}.${lista.length}`, lista, v);
    },
    strada: (chi, n) => {            // n battute di una persona: colore, meta, voce su un luogo, chiacchiere
      const out = [], C = BATTUTE.colore[chi], v = valori();
      const scaletta = ['colore', 'meta', 'voce', 'ch', 'ch', 'ch'].sort(() => CASO.r() - 0.5).slice(0, n);
      const usate = new Set();
      for (const p of scaletta) {
        if (p === 'colore' && C) out.push(Voci.componi(pescaStrada('colore.' + chi, [...C.tutte, ...(C[0] ?? [])], v), v));
        else if (p === 'meta') {                     // come main.js: la meta col nome una volta su due
          const l = aCaso(M.siti.filter((q) => q.tipo === 'villaggio' && q.dimensione === 'villaggio'));
          const meta = l?.toponimo && Voci.caso() < 0.5 ? (/^[AaÀà]/.test(l.toponimo) ? 'ad ' : 'a ') + l.toponimo : 'al villaggio';
          if (l) out.push(Voci.componi(pescaStrada('meta', BATTUTE.meta, v), { ...v, meta, dove: l.dove, quanto: l.quanto }));
        }
        else if (p === 'voce') {
          const s = aCaso(M.siti.filter((q) => BATTUTE.voci[q.tipo]));
          if (s) out.push('«' + Voci.componi(pescaStrada('voce.' + s.tipo, BATTUTE.voci[s.tipo].filter((t) => s.toponimo || !/\{nome\}/i.test(t.replace(/\{[^{}]*\|[^{}]*\}/g, ''))), v),
            { ...v, dove: s.dove, quanto: s.quanto, nome: s.toponimo ?? '' }) + '»');
        } else {
          const k = aCaso(Object.keys(BATTUTE.chiacchiere)), tutte = BATTUTE.chiacchiere[k];
          let t = pescaStrada('ch.' + k, tutte, v);
          for (let i = 0; i < tutte.length && usate.has(t); i++) t = pescaStrada('ch.' + k, tutte, v);
          if (!usate.has(t)) { usate.add(t); out.push(Voci.componi(t, v)); }
        }
      }
      return out;
    },
  };
}

// ─── Il giocatore tipo ────────────────────────────────────────────────────────────────────────────────────────────
const VIANDANTI = ['contadino', 'pellegrino', 'venditore', 'popolano', 'popolana', 'carrettiere', 'bovaro', 'bambino'];
const BANCHI = ['frutta', 'pane', 'sacchi', 'stoffe', 'vasi'];
function statoVeglia(g, ora) {          // come cresce il garzone nei giorni della Veglia
  const k = { rango: g <= 2 ? 'garzone' : 'scudiero', addestramento: Math.min(3, g - 1), primaSangue: g >= 4, oro: [2, 7, 12, 20, 32][g - 1] ?? 32,
    contado: Array.from({ length: Math.min(3, Math.max(0, g - 2)) }), forza: { cur: ora >= 5 && g % 2 === 0 ? 20 : 60 },
    salute: { cur: g === 3 && ora >= 4 ? 20 : 90, max: 100 } };
  return { knight: k, ora, mangiato: !(g % 2 === 1 && ora >= 2 && ora <= 4), pastoNelloZaino: false };
}
function storia(M) {
  const S = fonti(M), giorni = [];
  for (let g = 1; g <= GIORNI; g++) {
    const v = [];
    const add = (fonte, t) => { if (t) v.push({ fonte, t }); };
    const veglia = g <= VEGLIA;
    Calendar.inVeglia = veglia;
    Calendar.passiTotali = (g - 1) * 8;
    if (g === 1) add('bandi', S.bando());
    if (g === VEGLIA) add('bandi', S.pronto());
    add('notizie', S.prezzi(g));
    const consigli = new Set();
    for (let ora = 0; ora < 8; ora++) {
      Calendar.passiTotali = (g - 1) * 8 + ora;
      for (const t of veglia ? S.consigli(statoVeglia(g, ora), g) : []) consigli.add(t);
      if (!veglia && ora >= 3) consigli.add(S.notte(g, ora));
    }
    if (g === 7) consigli.add(S.fame(1, g));
    for (const t of consigli) add('consigli', t);
    if (veglia) add('voci di taverna', S.taverna(g));
    for (let i = 0; i < 6; i++) add('mercato', S.mercato(i < 2 ? 'banco' : i < 4 ? 'cliente' : i === 4 ? 'giro' : 'loggia', BANCHI[(g + i) % 5]));
    for (let i = 0; i < 4; i++) for (const t of S.strada(VIANDANTI[(g * 3 + i) % VIANDANTI.length], 4)) add('strada', t);
    for (const f of M.fatti.filter((q) => q.giorno === g)) add('notizie', f.testo);
    giorni.push(v);
  }
  return giorni;
}

// ─── Misure ───────────────────────────────────────────────────────────────────────────────────────────────────────
const scheletro = (t, M) => {
  let s = t;
  for (const n of [...M.casate.flatMap((c) => [c.nome, c.soprannome, c.signore]), M.partenza.nome, M.partenza.toponimo,
    ...M.luoghi.flatMap((l) => [l.nome, l.toponimo]), ...M.siti.flatMap((l) => [l.nome, l.toponimo])].filter(Boolean).sort((a, b) => b.length - a.length)) s = s.split(n).join('#');
  return s.replace(/\d+/g, '0').replace(/a (nord|sud|est|ovest)(-(est|ovest))?/g, 'a X').replace(/(a due passi|a mezz'ora di cammino|a [^ ]+ or[ae]( e mezza)? di cammino|a \d+ giorni di cammino)/g, 'Q');
};
(async () => {
  const storie = [];
  for (const seme of SEMI) {
    const M = await mondo(seme);
    CASO.r = rngDa(seme * 7 + 1);
    G('Voci').reset(seme * 2654435761 >>> 0);   // come main.js, assicuraVoci: seme del mondo e partita
    storie.push({ M, giorni: storia(M) });
  }
  if (STAMPA) {
    const { M, giorni } = storie[0];
    console.log(`Seme ${M.seme}: ${M.partenza.nome}, ${M.casata.nome}`);
    giorni.forEach((v, i) => { console.log(`\n— Giorno ${i + 1}${i < VEGLIA ? ' (Veglia)' : ''}`); for (const x of v) console.log(`  [${x.fonte}] ${x.t}`); });
    return;
  }
  // Frasi composte male: scelte o segnaposti rimasti, spazi doppi, maiuscola mancante in apertura.
  const male = storie.flatMap((s) => s.giorni.flat()).filter((x) => /[{}|\u0000]|  | [,.:;!?]/.test(x.t) || /^[«]?[a-zàèéìòù]/.test(x.t));
  for (const x of male.slice(0, 10)) console.log(`COMPOSTA MALE [${x.fonte}] ${x.t}`);
  // Nessun avviso (notizie e bandi) con lo stesso contenuto in due giorni di fila: stessi numeri e stesse parole chiave.
  const contenuto = (t) => [...(t.match(/\d+/g) ?? []), ...(t.match(/fiera|carestia|guerra|mercato|braccia/gi) ?? []).map((w) => w.toLowerCase())].sort().join(',');
  let doppi = 0;
  for (const s of storie) for (let g = 1; g < s.giorni.length; g++) {
    const ieri = new Set(s.giorni[g - 1].filter((x) => x.fonte === 'notizie' || x.fonte === 'bandi').map((x) => contenuto(x.t)).filter(Boolean));
    for (const x of s.giorni[g].filter((q) => q.fonte === 'notizie' || q.fonte === 'bandi')) {
      if (ieri.has(contenuto(x.t)) && contenuto(x.t)) { if (doppi++ < 5) console.log(`AVVISO RIPETUTO seme ${s.M.seme}, giorno ${g + 1}: ${x.t}`); }
    }
  }
  console.log(`Avvisi con lo stesso contenuto del giorno prima: ${doppi}`);
  const FONTI = ['notizie', 'bandi', 'consigli', 'voci di taverna', 'mercato', 'strada'];
  const righe = [];
  let esito = 0;
  for (const fonte of [...FONTI, 'in tutto']) {
    const prendi = (s, n) => s.giorni.slice(0, n).flat().filter((x) => fonte === 'in tutto' || x.fonte === fonte);
    let viste = 0, distinte = 0, ripetute = 0;
    for (const s of storie) { const a = prendi(s, GIORNI).map((x) => x.t); viste += a.length; const d = new Set(a).size; distinte += d; ripetute += a.length - d; }
    let id = 0, sk = 0, coppie = 0, peggio = 0;
    const primi = storie.map((s) => ({ t: prendi(s, 5).map((x) => x.t), k: prendi(s, 5).map((x) => scheletro(x.t, s.M)) }));
    for (let a = 0; a < storie.length; a++) for (let b = 0; b < storie.length; b++) {
      if (a === b || !primi[b].t.length) continue;
      const A = new Set(primi[a].t), K = new Set(primi[a].k);
      const q = primi[b].t.filter((t) => A.has(t)).length / primi[b].t.length;
      id += q; peggio = Math.max(peggio, q); sk += primi[b].k.filter((t) => K.has(t)).length / primi[b].k.length; coppie++;
    }
    const n = storie.length;
    const r = { fonte, viste: viste / n, distinte: distinte / n, ripetute: viste ? ripetute / viste : 0, identiche: coppie ? id / coppie : 0, peggio, scheletro: coppie ? sk / coppie : 0 };
    righe.push(r);
    if (fonte === 'in tutto' && n > 1 && r.identiche >= SOGLIE.identicheFraSemi) esito = 1;
    if (fonte === 'in tutto' && r.ripetute >= SOGLIE.ripetuteNellaStoria) esito = 1;
    if (male.length || doppi) esito = 1;
  }
  if (COMUNI) {
    const conta = new Map();
    for (const s of storie) for (const t of new Set(s.giorni.slice(0, 5).flat().map((x) => `[${x.fonte}] ${x.t}`))) conta.set(t, (conta.get(t) ?? 0) + 1);
    console.log('Frasi identiche in più semi (primi 5 giorni): semi · frase');
    for (const [t, n] of [...conta].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`  ${String(n).padStart(3)} · ${t}`);
  }
  const pc = (x) => (x * 100).toFixed(1).padStart(5) + ' %';
  console.log(`Semi: ${storie.length}, giorni: ${GIORNI} (Veglia ${VEGLIA})`);
  console.log('fonte               viste  distinte  ripetute(storia)  identiche fra semi (5 g)  peggior coppia  scheletro uguale');
  for (const r of righe) console.log(`${r.fonte.padEnd(18)} ${r.viste.toFixed(1).padStart(6)} ${r.distinte.toFixed(1).padStart(9)}  ${pc(r.ripetute).padStart(16)}  ${pc(r.identiche).padStart(24)}  ${pc(r.peggio).padStart(14)}  ${pc(r.scheletro).padStart(16)}`);
  console.log(`Soglie: identiche fra semi < ${SOGLIE.identicheFraSemi * 100} %, ripetute nella stessa Storia < ${SOGLIE.ripetuteNellaStoria * 100} % (in tutto). ${esito ? 'NON VA' : 'Va bene.'}`);
  process.exit(esito);
})();
