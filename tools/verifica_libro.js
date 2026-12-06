#!/usr/bin/env node
// Knight Dawn — verifica del Libro delle Cronache (js/libro.js, js/data/libro.js), in Node, senza browser.
//   node tools/verifica_libro.js                       10 semi (570549 e 1…9), 3 Luci ciascuno: controlli e misure
//   node tools/verifica_libro.js 570549 --stampa       stampa il libro intero di quel seme
//   node tools/verifica_libro.js 570549 --luci 10 --capitoli 0,1,5   più Luci; stampa solo quei capitoli
//
// Storia simulata: il mondo vero (carta, casate, cronaca del gioco), il cavaliere finto che gira fra i luoghi vicini,
// combatte, prende incarichi, giura, raccoglie compagni, prende un titolo. Il cronista sa i fatti come il gioco: di
// persona o per notizia certa quelli vicini o grandi, per voce quelli a mezza distanza, in ritardo i grandi lontani.
//
// Controlli (esce con 1 se qualcosa non va): niente segnaposti rimasti, «undefined», «null», «NaN», spazi doppi; ogni
// capitolo ha testo; rubrica e titoli; deterministico (stessa storia → stesso testo); salvataggio → stesso testo;
// conversione di un salvataggio di prima (capitolo «Prima di queste pagine»).
// Misure (con soglie, vedi SOGLIE): frasi identiche nel libro, trigrammi ripetuti dai 3 capitoli precedenti, varianti
// ripetute a meno di 3 capitoli, peso del salvataggio per Luce, millisecondi per scrivere un capitolo.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const RADICE = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const elenco = argv.find((a) => /^\d/.test(a) && !argv[argv.indexOf(a) - 1]?.startsWith('--'));
const SEMI = elenco ? elenco.split(',').map(Number) : [570549, ...Array.from({ length: 9 }, (_, i) => i + 1)];
const LUCI = argv.includes('--luci') ? Number(argv[argv.indexOf('--luci') + 1]) || 3 : 3;
const STAMPA = argv.includes('--stampa');
const SOLO = argv.includes('--capitoli') ? argv[argv.indexOf('--capitoli') + 1].split(',').map(Number) : null;

// Soglie [DA BILANCIARE]: il lettore che riprende la partita rilegge 1–3 capitoli di fila, quindi la ripetizione che conta
// è quella VICINA (finestra di 3 capitoli); su tutto il libro qualche ritorno di frase è inevitabile e accettato.
const SOGLIE = {
  frasiUguali: 0.03,        // frasi identiche a una già scritta nel libro (nomi compresi): al più il 3 %
  trigrammiVicini: 0.30,    // trigrammi di parole di un capitolo già visti nei 3 precedenti (nomi e articoli compresi): ≤ 30 %
  variantiVicine: 0.10,     // varianti (modelli) riusate a meno di 3 capitoli: ≤ 10 %
  kbPerLuce: 6,             // peso del libro nel salvataggio, per Luce di gioco
  msCapitolo: 15,           // scrivere un capitolo (il più lento)
};

const ctxVm = vm.createContext({ console, Math, JSON, Object, Array, Set, Map });
for (const f of ['js/data/libro.js', 'js/libro.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctxVm, { filename: f });
const Libro = vm.runInContext('Libro', ctxVm);
Libro.riassunto = (id, esito) => RIASSUNTI[id]?.[esito] ?? null;

// Incarichi di prova: forma del catalogo vero (rischio, committente, genere), titoli dal catalogo. I `libro` (riassunti)
// sono FRASI DI PROVA scritte qui per vedere il percorso del catalogo: quelle vere le scrive la sessione Missioni.
const INCARICHI = [
  { id: 'errante.debito', titolo: 'Il debito del mugnaio', rischio: 2 },
  { id: 'errante.erbe', titolo: 'Tre erbe per il guaritore', rischio: 2 },
  { id: 'errante.chiusa', titolo: 'La chiusa del mulino', rischio: 2 },
  { id: 'errante.pozzi', titolo: 'La lite del pozzo', rischio: 1, genere: 'mediazione' },
  { id: 'errante.scorta', titolo: 'Il carro del mercante', rischio: 3 },
  { id: 'errante.pellegrino', titolo: 'Il pellegrino cieco', rischio: 3 },
  { id: 'errante.razzia', titolo: 'La razzia', rischio: 4, committente: 'casata' },
  { id: 'errante.sfida', titolo: 'Il guanto della sfida', rischio: 5, committente: 'casata',
    libro: { riuscito: 'A {L} {K} raccolse la sfida di un cavaliere che aveva offeso {A}, e la vinse davanti a tutto il borgo.',
      fallito: 'A {L} {K} raccolse la sfida di un cavaliere che aveva offeso {A}, e la perse davanti a tutto il borgo.' } },
  { id: 'errante.dispaccio', titolo: 'Il dispaccio sigillato', rischio: 3, committente: 'casata',
    libro: { riuscito: '{K} portò un dispaccio sigillato {A:di} attraverso terre poco sicure, e lo consegnò intatto.',
      fallito: '{K} doveva portare un dispaccio sigillato {A:di}, ma il sigillo arrivò rotto, o non arrivò affatto.' } },
  { id: 'errante.corteo', titolo: 'La carrozza del signore', rischio: 3, committente: 'casata',
    libro: { riuscito: '{K} scortò la carrozza della signora {A:di} lungo strade poco sicure, e la riportò a casa sana e salva.',
      fallito: '{K} scortò la carrozza della signora {A:di}, ma il viaggio finì male, e a corte non glielo perdonarono.' } },
  { id: 'errante.confine', titolo: 'La pietra di confine', rischio: 3, committente: 'casata' },
  { id: 'errante.assedio', titolo: 'Oltre le linee', rischio: 4, committente: 'casata' },
  { id: 'errante.leva', titolo: 'Il villaggio di confine', rischio: 4, committente: 'casata' },
  { id: 'errante.consiglio', titolo: 'Il consiglio del signore', rischio: 1, committente: 'casata', genere: 'consiglio' },
  { id: 'errante.carroRubato', titolo: 'Il carro rubato', rischio: 3 },
  { id: 'errante.reduci', titolo: 'I reduci', rischio: 3 },
];
const RIASSUNTI = Object.fromEntries(INCARICHI.filter((d) => d.libro).map((d) => [d.id, d.libro]));

const errori = [];
const ok = (c, m) => { if (!c) errori.push(m); };
const GT = 12.5;                       // giorni per Tempo
const TEMPI = LUCI * 4;

// Un generatore piccolo e deterministico per il cavaliere finto.
function rng(seme) {
  let s = seme >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const scegli = (r, xs) => xs[Math.floor(r() * xs.length)];

(async () => {
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade }, { fiumiFini }, { aggiungiSiti, completaSiti }, { aggiungiNomi },
    { generaCasate }, C] = await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'nomi.js', 'fazioni.js', 'cronaca.js'].map(imp));
  const tot = { frasi: 0, uguali: 0, tri: [], var: [], kb: [], ms: 0, capitoli: 0, voci: 0, tardi: 0, rimandi: 0, parole: [] };

  for (const seme of SEMI) {
    const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
    aggiungiNomi(carta);
    const f = generaCasate(carta);
    C.preparaCronaca(carta, f);
    const s = C.iniziaCronaca(carta, f);
    const r = rng(seme * 7 + 3);
    const luoghi = carta.luoghi.filter((l) => l.nome);
    const partenza = f.casate.find((c) => c.partenza) ?? f.casate[0];
    const nomeCav = scegli(r, ['Aldo', 'Guido', 'Ettore', 'Lando', 'Rinaldo', 'Fulco', 'Oddone', 'Taddeo']);
    const via = r() < 0.5 ? 'giurata' : 'ventura';
    let pos = { x: partenza.x, z: partenza.z, nome: partenza.nomeSede };

    // ── Il libro: casate, capitolo d'apertura ──
    Libro.reset(seme, nomeCav);
    for (const c of f.casate) Libro.registraCasata(c.id, c.cognome, c.soprannome?.testo);
    const snap = {
      casate: f.casate.map((c) => ({ id: c.id, r: c.rocche.length, l: c.nomeSede, s: c.signore?.nome, tit: c.signore?.titolo })),
      guerre: s.guerre.map((w) => [w.lato.a[0], w.lato.b[0]]),
      alleanze: (f.alleanze ?? []).slice(0, 3).map((a) => (Array.isArray(a) ? a : [a.a ?? a[0], a.b ?? a[1]])).filter(([a, b]) => Libro.casate[a] && Libro.casate[b]),
      nemici: [], unioni: (f.unioni ?? []).map((u) => u.nome),
      cav: { eta: 14, l: partenza.nomeSede, a: partenza.id, via, sig: via === 'giurata' ? partenza.id : null },
    };
    for (const a of f.casate) for (const b of f.casate) if (a.id < b.id && f.relazione(a.id, b.id) === -1 && snap.nemici.length < 2) snap.nemici.push([a.id, b.id]);
    Libro.apri(snap, { giorno: 0, ti: 0, lu: 1, er: 2 });

    // ── La storia, Tempo per Tempo ──
    const inArrivo = [];   // fatti lontani: { fx, giorno d'arrivo, voce }
    let compagni = 0, titolo = false, giurato = via === 'giurata', vittorie = 0, signore = via === 'giurata' ? partenza.id : null;
    for (let ti = 0; ti < TEMPI; ti++) {
      const g0 = ti * GT, g1 = (ti + 1) * GT;
      for (let g = Math.ceil(g0); g < g1; g++) {
        // Il mondo
        if (g > 0 && g % C.CRONACA.giroMinore === 0) {
          for (const fx of C.avanzaCronaca(s, carta, f, g)) {
            const d = fx.luogo?.x != null ? Math.hypot(fx.luogo.x - pos.x, fx.luogo.z - pos.z) / 1000 : 50;
            const arrivo = g + d / 8;                       // le notizie viaggiano ~8 km al giorno
            if (d < 15 || (fx.peso >= 3 && d < 30)) inArrivo.push({ fx, a: arrivo, voce: false });
            else if (d < 40 || fx.peso >= 3) inArrivo.push({ fx, a: arrivo + 2, voce: fx.peso < 3 && r() < 0.6 });
            else if (fx.peso >= 2 && r() < 0.4) inArrivo.push({ fx, a: arrivo + 4, voce: true });
          }
        }
        for (let i = inArrivo.length - 1; i >= 0; i--) {
          const q = inArrivo[i];
          if (q.a > g) continue;
          inArrivo.splice(i, 1);
          const tardi = q.fx.giorno < g0 - 1;
          const n = Libro.daFatto(q.fx, { voce: q.voce, tardi, unione: q.fx.tipo === 'unione.sciolta' ? (f.unioni ?? []).find((u) => u.id === q.fx.dati?.unione)?.nome : null });
          Libro.annota(n);
        }
        // Il cavaliere: si sposta, combatte, lavora.
        if (r() < 0.35) {
          const vicini = luoghi.filter((l) => Math.hypot(l.x - pos.x, l.z - pos.z) < 25000);
          const l = scegli(r, vicini.length ? vicini : luoghi);
          pos = { x: l.x, z: l.z, nome: l.nome };
        }
        // Scontri: quelli quotidiani non vanno al libro; solo le svolte.
        if (r() < 0.22) {
          vittorie++;
          const k = scegli(r, ['lupo', 'cinghiale', 'orso', 'bandito', 'soldato', 'cavaliere']);
          if (vittorie === 1 && g > 2) Libro.annota({ t: 'svolta', g, e: 'prima', k, l: pos.nome });
          else if (r() < 0.02) Libro.annota({ t: 'svolta', g, e: 'ferita', k, l: pos.nome });
          else if (r() < 0.01) Libro.annota({ t: 'svolta', g, e: 'cavallo', k, l: pos.nome });
          else if (r() < 0.01) Libro.annota({ t: 'svolta', g, e: 'mitico', k: scegli(r, ['gigante', 'wraith', 'mutaforma']), l: pos.nome });
        }
        // Incarichi: tutti annotati col loro peso; il libro tiene solo gli importanti.
        if (r() < 0.08) {
          const def = scegli(r, INCARICHI);
          const vicine = f.casate.filter((c) => Math.hypot(c.x - pos.x, c.z - pos.z) < 30000);
          const a = def.committente === 'casata' ? (scegli(r, vicine.length ? vicine : f.casate)).id : undefined;
          const e = r() < 0.8 ? 'riuscito' : 'fallito';
          Libro.annota({ t: 'incarico', g, i: def.id, n: def.titolo, e, l: pos.nome, w: Libro.pesoIncarico(def), ...(a ? { a } : {}) });
          if (a && r() < 0.5) Libro.annota({ t: 'stima', g, a, v: e === 'riuscito' ? 1 : -1, n: e === 'riuscito' ? scegli(r, ['un amico', 'un uomo d\'onore', 'uno di casa']) : scegli(r, ['un sospetto', 'un uomo da tenere d\'occhio']) });
        }
        // Battaglie e assedi: se una guerra tocca la casata del cavaliere (o quella di partenza) e lui è vicino.
        if (r() < 0.03) {
          const mia = giurato ? signore : partenza.id;
          const w = s.guerre.find((x) => x.lato.a.includes(mia) || x.lato.b.includes(mia));
          if (w) {
            const nem = w.lato.a.includes(mia) ? w.lato.b[0] : w.lato.a[0];
            Libro.annota({ t: 'campo', g, e: r() < 0.6 ? 'battaglia' : 'assedio', a: mia, b: nem, l: pos.nome, v: r() < 0.55 ? 1 : 0 });
          }
        }
        if (!giurato && g > 60 && r() < 0.01) { giurato = true; signore = scegli(r, f.casate).id; Libro.annota({ t: 'giura', g, a: signore, l: pos.nome }); }
        if (compagni < 3 && g > 20 && r() < 0.012) {
          compagni++;
          Libro.annota({ t: 'compagno', g, e: 'entra', n: `${scegli(r, ['Corrado', 'Guido', 'Lapo', 'Bice', 'Folco', 'Neri'])} detto ${scegli(r, ['il Falco', 'il Rosso', 'Mezzaspada', 'il Dotto'])}`, m: scegli(r, ['lama', 'ombra', 'conoscitore']), l: pos.nome });
        }
        if (compagni && r() < 0.004) { compagni--; Libro.annota({ t: 'compagno', g, e: r() < 0.5 ? 'esce' : 'muore', n: 'Lapo detto il Falco', l: pos.nome }); }
        if (!titolo && g > 80 && r() < 0.02) { titolo = true; Libro.annota({ t: 'titolo', g, n: scegli(r, ['il Flagello dei Lupi', 'il Fidato di ' + pos.nome, 'il Viandante']), l: pos.nome }); }
        if (r() < 0.004) {
          const v = r() < 0.7 ? 1 : -1;
          Libro.annota({ t: 'stima', g, a: scegli(r, f.casate).id, v, n: v > 0 ? scegli(r, ['un amico', 'un uomo d\'onore', 'uno di casa']) : scegli(r, ['un sospetto', 'un nemico', 'un uomo da tenere d\'occhio']) });
        }
        if (g > 0 && g % 50 === 0) Libro.annota({ t: 'eta', g, n: 14 + g / 50 });
        if (g === 120) Libro.annota({ t: 'fama', g, n: 'in tutti i borghi della regione' });
      }
      const t0 = performance.now();
      const cap = Libro.fineTempo({ giorno: Math.round(g1), ti, lu: 1 + Math.floor(ti / 4), er: 2 });
      tot.ms = Math.max(tot.ms, performance.now() - t0);
    }
    // Ultimo capitolo: la fine (ritiro).
    Libro.chiudi('fine', { giorno: TEMPI * GT, ti: TEMPI - 1, lu: LUCI, er: 2 }, { titolo: 'Il ritiro', testo: 'Qui finisce la cronaca: il cavaliere appese la spada, e la strada continuò senza di lui.' });

    // ── Lettura e misure ──
    const testi = Libro.capitoli.map((c) => Libro.testo(c.n));
    const frasiViste = new Set();
    const triCap = [];
    testi.forEach((t, i) => {
      const tutto = [t.titolo, t.sottotitolo, t.rubrica, ...t.paragrafi].filter(Boolean).join('\n');
      ok(!/\{|\}|undefined|null|NaN|  |\s[,.]/.test(tutto), `seme ${seme}, cap. ${i}: testo sporco: ${(/.{0,40}(\{|\}|undefined|null|NaN|  |\s[,.]).{0,40}/.exec(tutto) ?? [''])[0]}`);
      ok(t.paragrafi.length > 0, `seme ${seme}, cap. ${i}: nessun paragrafo`);
      const frasi = t.paragrafi.join(' ').split(/(?<=[.!?])\s+(?=[A-ZÀ-Ù«])/);
      for (const fr of frasi) { tot.frasi++; if (frasiViste.has(fr)) tot.uguali++; frasiViste.add(fr); }
      const parole = t.paragrafi.join(' ').toLowerCase().replace(/[^a-zà-ù' ]/g, ' ').split(/\s+/).filter(Boolean);
      tot.parole.push(parole.length);
      const tri = new Set(); for (let k = 0; k + 2 < parole.length; k++) tri.add(parole.slice(k, k + 3).join(' '));
      if (i >= 2) {
        const prima = new Set(); for (let k = Math.max(1, i - 3); k < i; k++) for (const x of triCap[k]) prima.add(x);
        tot.tri.push([...tri].filter((x) => prima.has(x)).length / Math.max(1, tri.size));
      }
      triCap.push(tri);
      tot.voci += (t.paragrafi.join(' ').match(/A sentire i viandanti|Stando alle voci|Si raccontava che|Dicono che|Nelle osterie si disse|Di bocca in bocca|o almeno così si disse|era una voce|se è vero quello|arrivò confusa|dicevano i mercanti/g) ?? []).length;
      tot.tardi += (t.paragrafi.join(' ').match(/Solo più tardi|Arrivò in ritardo|Con molto ritardo|a cose fatte/g) ?? []).length;
      tot.rimandi += (t.paragrafi.join(' ').match(/Tempi prima|Luci prima|anni prima|nel Tempo del|nel Tempo della|la Luce passata|un anno prima|poco prima/g) ?? []).length;
    });
    // Varianti riusate a meno di 3 capitoli.
    Libro.capitoli.forEach((c, i) => {
      if (i < 1 || !c.u.length) return;
      const prima = new Set(); for (let k = Math.max(0, i - 3); k < i; k++) for (const u of Libro.capitoli[k].u) prima.add(u);
      tot.var.push(c.u.filter((u) => prima.has(u)).length / c.u.length);
    });
    tot.capitoli += testi.length;
    // Deterministico e salvataggio.
    const blob = JSON.stringify(Libro.toJSON());
    tot.kb.push(blob.length / 1024 / LUCI);
    const copia = JSON.parse(blob);
    Libro.fromJSON(copia);
    const ancora = Libro.capitoli.map((c) => Libro.testo(c.n));
    ok(JSON.stringify(ancora) === JSON.stringify(testi), `seme ${seme}: dopo il salvataggio il testo cambia`);
    // Salvataggio di prima: il capitolo «Prima di queste pagine».
    {
      const L2 = vm.runInContext('Libro', ctxVm);
      const vecchio = JSON.parse(blob);
      L2.reset(seme, nomeCav);
      for (const c of f.casate) L2.registraCasata(c.id, c.cognome, c.soprannome?.testo);
      for (const cap of vecchio.capitoli.slice(1, 4)) for (const n of cap.note) L2.annota(n);
      L2.apri(snap, { giorno: 50, ti: 3, lu: 1, er: 2 }, 'prima');
      const t = L2.testo(0);
      ok(t.titolo === 'Prima di queste pagine' && t.paragrafi.length >= 3, `seme ${seme}: capitolo «Prima di queste pagine» povero`);
      Libro.fromJSON(copia);
    }

    if (STAMPA || SOLO) {
      const fr = Libro.frontespizio();
      if (!SOLO) console.log(`\n══════ ${fr.titolo} — ${fr.sotto} (seme ${seme}) ══════`);
      testi.forEach((t, i) => {
        if (SOLO && !SOLO.includes(i)) return;
        console.log(`\n── ${t.titolo} ──\n   ${t.sottotitolo}${t.rubrica ? `\n   ${t.rubrica}` : ''}\n`);
        for (const p of t.paragrafi) console.log(p.replace(/(.{1,110})(\s|$)/g, '   $1\n'));
      });
    }
  }

  const media = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const max = (xs) => Math.max(...xs);
  const m = {
    frasiUguali: tot.uguali / Math.max(1, tot.frasi),
    trigrammiVicini: media(tot.tri),
    variantiVicine: media(tot.var),
    kbPerLuce: max(tot.kb),
    msCapitolo: tot.ms,
  };
  console.log(`\nLibro delle Cronache: ${SEMI.length} semi × ${LUCI} Luci → ${tot.capitoli} capitoli, ${tot.frasi} frasi, ` +
    `~${Math.round(media(tot.parole))} parole per capitolo; ${tot.voci} voci, ${tot.tardi} notizie tarde, ${tot.rimandi} rimandi al prima.`);
  for (const [k, v] of Object.entries(m)) {
    const s = SOGLIE[k], va = k.startsWith('kb') || k.startsWith('ms') ? v.toFixed(1) : `${(v * 100).toFixed(1)} %`;
    const sa = k.startsWith('kb') || k.startsWith('ms') ? s : `${s * 100} %`;
    console.log(`  ${v <= s ? 'ok ' : 'NO '} ${k.padEnd(16)} ${va.padStart(8)}   (soglia ${sa})`);
    ok(v <= s, `${k}: ${va} oltre la soglia ${sa}`);
  }
  if (errori.length) { console.log(`\n${errori.length} problemi:\n  ` + errori.slice(0, 30).join('\n  ')); process.exit(1); }
  console.log('\nTutto a posto.');
})();
