#!/usr/bin/env node
// Knight Dawn — verifica delle notizie che si propagano (G4: js/mondo/notizie.js e i fatti di js/news.js), in Node.
//   node tools/verifica_notizie.js              5 semi (570549 e quattro altri; ~20 s a seme)
//   node tools/verifica_notizie.js --semi 12    12 semi
//   node tools/verifica_notizie.js 570549,777   solo quei semi
// Controlli, per seme, con fatti nati in ogni rocca, città e monastero e in un campione di villaggi:
//  1. Tempi d'arrivo: nessun luogo prima di quanto permetta la strada; tempo che cresce con la distanza (correlazione);
//     raggiunti esattamente i luoghi della stessa rete di viaggio (componenteViaggio: il mare ferma, i traghetti no).
//  2. Terreno: sulla stessa Carta, senza strade la notizia arriva più tardi; tutta montagna più piano che tutta pianura.
//  3. Corvi: con le rocche amiche nessun luogo sa più tardi, e le rocche amiche lontane sanno prima.
//  4. Voci: prima la voce, poi la certezza; il testo della voce è diverso dal vero e senza segnaposto; arrivata l'onda,
//     o andando sul posto, il cavaliere sa per certo; dopo la durata il fatto si dimentica; il clima dei fatti grandi
//     c'è ovunque; il salvataggio conserva tutto; i vecchi token (News.sa) restano veri.
//  5. Prestazioni: ms per fatto.
// Esce con 1 se qualcosa non va.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : (process.argv[i + 1] || ''); };
const elenco = process.argv.slice(2).find((a) => /^\d/.test(a) && process.argv[process.argv.indexOf(a) - 1] !== '--semi');
const N_SEMI = +(arg('--semi') || 5);
const SEMI = elenco ? elenco.split(',').map(Number) : [570549, ...Array.from({ length: N_SEMI - 1 }, (_, i) => 570549 + (i + 1) * 7919)];

const SCRIPT = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map((m) => m[1]);
const ctxVm = vm.createContext({ console, Math, JSON, Date, Set, Map, Object, Array });
for (const f of SCRIPT) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctxVm, { filename: f });
const G = (expr) => vm.runInContext(expr, ctxVm);
const News = G('News');
globalThis.VIAGGIO = G('VIAGGIO');

const errori = [];
const err = (seme, m) => errori.push(`seme ${seme}: ${m}`);
const quantile = (a, q) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; };
function correlazione(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}

(async () => {
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade, aggiungiTraghetti }, { fiumiFini }, { aggiungiSiti, completaSiti },
    { aggiungiNomi }, { generaCasate }, { componenteViaggio, reteViaggio, VIAGGIO_CARTA }, { arriviNotizia, nodiNotizie, NOTIZIE }, { BIOMA }] =
    await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'nomi.js', 'fazioni.js', 'viaggio.js', 'notizie.js', 'carta.js'].map(imp));
  const V = globalThis.VIAGGIO;
  // La velocità più alta possibile: per strada o in barca (VIAGGIO_CARTA.nave.velocita), in km per Passo.
  const kmPassoMax = V.METRI_PER_PASSO / NOTIZIE.lentezza / 1000 * Math.max(1 / NOTIZIE.strada, VIAGGIO_CARTA.nave.velocita);
  const righe = [];
  for (const seme of SEMI) {
    const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
    aggiungiTraghetti(carta);
    aggiungiNomi(carta);
    carta.seme ??= seme;
    const f = generaCasate(carta);
    const nodi = nodiNotizie(carta), rete = reteViaggio(carta);
    const comp = new Map(nodi.map((q) => [q.id, componenteViaggio(carta, q.x, q.z)]));
    // Origini: ogni luogo maggiore e un villaggio ogni 15.
    const origini = [...nodi.filter((q) => q.luogo), ...nodi.filter((q) => q.sito).filter((_, i) => i % 15 === 0)];
    const ms = [], cor = [];
    let corviMeglio = 0, corviPeggio = 0;
    for (const o of origini) {
      const t0 = performance.now();
      const a = arriviNotizia(carta, o.x, o.z);
      ms.push(performance.now() - t0);
      const xs = [], ys = [];
      for (const q of nodi) {
        const t = a[q.id], d = Math.hypot(q.x - o.x, q.z - o.z) / 1000;
        const stessa = comp.get(q.id) >= 0 && comp.get(q.id) === comp.get(o.id);
        if (stessa !== (t != null)) err(seme, `${o.id}→${q.id}: ${t != null ? 'arriva fuori dalla rete' : 'non arriva nella stessa rete'}`);
        if (t == null || q === o) continue;
        // Nessuno più veloce della strada (in linea d'aria, con una cella di tolleranza per le celle di partenza e arrivo).
        if (d - 1.5 > t * kmPassoMax * 1.001) err(seme, `${o.id}→${q.id}: ${d.toFixed(1)} km in ${t} Passi, più veloce della strada`);
        xs.push(d); ys.push(t);
      }
      if (xs.length > 20) cor.push(correlazione(xs, ys));
      // Corvi: la casata del luogo, se c'è, con le sue amiche.
      const c = f.casataDi(o.x, o.z);
      if (c) {
        const amiche = [...c.rocche, ...f.alleati(c.id).flatMap((id) => f.perId.get(id)?.rocche ?? [])];
        const b = arriviNotizia(carta, o.x, o.z, { amiche });
        for (const q of nodi) {
          if (a[q.id] == null && b[q.id] == null) continue;
          if (b[q.id] == null || (a[q.id] != null && b[q.id] > a[q.id] + 0.11)) { corviPeggio++; err(seme, `${o.id}→${q.id}: con i corvi arriva dopo`); }
          else if (a[q.id] == null || b[q.id] < a[q.id] - 0.5) corviMeglio++;
        }
      }
    }
    const corMin = Math.min(...cor), corMed = quantile(cor, 0.5);
    if (corMed < 0.8) err(seme, `il tempo segue poco la distanza (correlazione mediana ${corMed.toFixed(2)})`);
    // 2. Terreno: la stessa Carta senza strade; poi tutta pianura e tutta montagna, piatte e senza strade.
    const n = carta.cols * carta.rows, o0 = origini[0];
    const variante = (bioma, piatta, strade) => {
      const v = Object.create(carta);
      if (bioma != null) v.bioma = new Uint8Array(n).fill(bioma);
      if (piatta) { v.quota = new Float32Array(n); v.bacino = null; }
      v._reteViaggio = strade ? rete : { ...rete, passi: new Set() };
      return v;
    };
    const kmGiorno = (a) => quantile(nodi.filter((q) => a[q.id] > 0 && q !== o0).map((q) => Math.hypot(q.x - o0.x, q.z - o0.z) / 1000 / a[q.id] * 8), 0.5);
    const vs = kmGiorno(arriviNotizia(carta, o0.x, o0.z)), vss = kmGiorno(arriviNotizia(variante(null, false, false), o0.x, o0.z));
    const vp = kmGiorno(arriviNotizia(variante(BIOMA.PIANURA, true, false), o0.x, o0.z)), vf = kmGiorno(arriviNotizia(variante(BIOMA.FORESTA, true, false), o0.x, o0.z));
    const vm_ = kmGiorno(arriviNotizia(variante(BIOMA.MONTAGNA, true, false), o0.x, o0.z));
    if (!(vs > vss * 1.15)) err(seme, `senza strade non cambia abbastanza (${vs.toFixed(1)} contro ${vss.toFixed(1)} km/giorno)`);
    if (!(vp > vf && vf > vm_)) err(seme, `terreno: pianura ${vp.toFixed(1)}, bosco ${vf.toFixed(1)}, montagna ${vm_.toFixed(1)} km/giorno`);
    if (!corviMeglio) err(seme, 'i corvi non accelerano mai');
    righe.push(`seme ${seme}: ${nodi.length} luoghi, ${origini.length} fatti; ${quantile(ms, 0.5).toFixed(0)} ms a fatto (max ${Math.max(...ms).toFixed(0)}); ` +
      `correlazione distanza-tempo mediana ${corMed.toFixed(2)} (min ${corMin.toFixed(2)}); km al giorno in linea d'aria ${vs.toFixed(1)} ` +
      `(senza strade ${vss.toFixed(1)}; tutta pianura ${vp.toFixed(1)}, bosco ${vf.toFixed(1)}, montagna ${vm_.toFixed(1)}); corvi: ${corviMeglio} arrivi anticipati`);
    if (quantile(ms, 0.5) > 150) err(seme, `troppo lento: ${quantile(ms, 0.5).toFixed(0)} ms a fatto`);

    // ─── 4. Voci, certezza, cavaliere, clima, salvataggio ───────────────────────────────────────────────────────────
    News.reset();
    const nomeLuogo = (id) => { const q = nodi.find((x) => x.id === id); return q ? (q.luogo?.nome ?? q.sito?.nome ?? null) : null; };
    News.collega({ arrivi: (fx) => arriviNotizia(carta, fx.x, fx.z, { amiche: fx.casate[0] ? f.perId.get(fx.casate[0])?.rocche ?? [] : [] }),
      nomeCasata: (id) => f.perId.get(id)?.nome ?? id, casate: () => f.casate.map((x) => x.id), nomeLuogo, voce: NOTIZIE.voce });
    const roc = nodi.filter((q) => q.luogo && q.luogo.tipo === 'rocca');
    const o = roc[0], ca = f.perLuogo(o.luogo.id), cb = f.casate.find((x) => x !== ca);
    // Il formato del «mondo che si muove»: testo semplice, luogo come oggetto, giorno; pubblicato con News.emit.
    const tok = News.emit({ tipo: 'evento', tag: 'mondo.battaglia', testo: 'x', x: o.x, y: o.z, faction: ca.id,
      fatto: { id: 'f1', tipo: 'battaglia', giorno: 12, luogo: { id: o.id, nome: o.luogo.nome ?? 'la rocca', x: o.x, z: o.z },
        casate: [ca.id, cb.id], peso: 3, esito: 'vinta', dati: { morti: 40 },
        testo: `La ${ca.nome} si è scontrata con la ${cb.nome} presso ${o.luogo.nome ?? 'la rocca'}: 40 morti.`, testoEsito: `Ha vinto la ${ca.nome}.` } }, false);
    const fx = News.fatti.find((q) => q.id === 'f1');
    if (!fx || fx.passo !== 96 || tok.fatto !== 'f1' || News.saFatto('f1')) err(seme, 'emit con fatto: pubblicazione');
    if (News.fatto({ id: 'f1', tipo: 'x', x: 0, z: 0 })) err(seme, 'fatto: doppione');
    // luogo con l'id della Carta e il tipo (come lo dà la simulazione delle casate).
    const vil = nodi.find((q) => q.sito);
    const fl = News.fatto({ id: 'fl', tipo: 'razzia', giorno: 0, luogo: { tipo: 'villaggio', id: vil.sito.id, nome: 'x', x: vil.x, z: vil.z }, testo: 'x' });
    const fr = News.fatto({ id: 'fr', tipo: 'razzia', giorno: 0, luogo: { tipo: 'rocca', id: o.luogo.id, nome: 'x', x: o.x, z: o.z }, testo: 'x' });
    if (fl.luogo !== vil.id || fr.luogo !== o.id || News.statoA(fl, vil.id, 0) !== 'certa') err(seme, `luogo: ${fl.luogo} ${fr.luogo}`);
    News.fatti = News.fatti.filter((q) => q !== fl && q !== fr);
    const arr = News.arrivi(fx);
    const lontano = nodi.filter((q) => arr[q.id] > 16).sort((p, q) => arr[q.id] - arr[p.id])[0];
    if (!lontano) { err(seme, 'nessun luogo lontano per la prova delle voci'); continue; }
    const T = arr[lontano.id], L = lontano.id;
    const prima = News.statoA(fx, L, 96 + T * NOTIZIE.voce - 1), voce = News.statoA(fx, L, 96 + T * NOTIZIE.voce + 0.5),
      certa = News.statoA(fx, L, 96 + T + 0.5);
    if (prima !== null || voce !== 'voce' || certa !== 'certa') err(seme, `onda a ${L}: ${prima} → ${voce} → ${certa}`);
    if (News.statoA(fx, o.id, 96) !== 'certa') err(seme, 'nel luogo del fatto non è certo subito');
    const tv = News.testoVoce(fx, L), tt = News.testoVero(fx);
    if (tv === tt || /[{}]/.test(tv) || /[{}]/.test(tt) || !tt.includes(ca.nome)) err(seme, `testi: «${tt}» / «${tv}»`);
    // Ogni tipo di distorsione compare da qualche parte, e i segnaposto funzionano ancora.
    const tutte = nodi.map((q) => News.testoVoce(fx, q.id));
    if (!tutte.some((v) => !v.includes(ca.nome) || !v.includes(cb.nome))) err(seme, 'voci: nessun nome scambiato');
    if (!tutte.some((v) => !v.includes(': 40 morti'))) err(seme, 'voci: nessun numero gonfiato');
    if (!tutte.some((v) => !v.includes('Ha vinto'))) err(seme, 'voci: nessun esito incerto');
    const fp = News.fatto({ id: 'fp', tipo: 'razzia', passo: 0, x: o.x, z: o.z, casate: [cb.id], testo: 'La {c0} ha razziato {luogo}: {n:case} case bruciate.', numeri: { case: 6 } });
    if (/[{}]/.test(News.testoVero(fp)) || !News.testoVero(fp).includes(cb.nome)) err(seme, `segnaposto: «${News.testoVero(fp)}»`);
    News.fatti = News.fatti.filter((q) => q.id !== 'fp');
    const distinte = new Set(nodi.map((q) => News.testoVoce(fx, q.id)));
    if (distinte.size < 3) err(seme, `voci troppo uguali fra i luoghi (${distinte.size})`);
    // Il cavaliere: sente la voce, poi la certezza; sul posto sa subito.
    const n1 = News.ascolta(L, 96 + T * NOTIZIE.voce + 0.5);
    if (n1.length !== 1 || News.saFatto('f1') !== 'voce') err(seme, 'ascolta: la voce non si sente');
    if (News.ascolta(L, 96 + T * NOTIZIE.voce + 1).length) err(seme, 'ascolta: la stessa voce due volte');
    News.ascolta(L, 96 + T + 0.5);
    if (News.saFatto('f1') !== 'certa' || !News.sa('mondo.battaglia') || News.sa('fatto.f1')) err(seme, 'ascolta: la certezza non arriva (o il token non è quello del fatto)');
    const f2 = News.fatto({ id: 'f2', tipo: 'razzia', passo: 120, x: lontano.x, z: lontano.z, casate: [cb.id], testo: 'Razzia della {c0}.', peso: 1 });
    if (News.sulPosto(lontano.x + 300, lontano.z, 119).length) err(seme, 'sul posto prima del fatto');
    if (News.sulPosto(lontano.x + 300, lontano.z, 121).length !== 1 || News.saFatto('f2') !== 'certa') err(seme, 'sul posto non diventa certo');
    // Il diario del cavaliere: f1 sentita prima come voce e poi certa (corretta), f2 vista di persona.
    const dc = News.notizieDelCavaliere();
    if (dc.length !== 2 || dc[0].fatto.id !== 'f2' || !dc.find((n) => n.fatto.id === 'f1')?.corretta || dc[0].corretta
      || dc.some((n) => n.testo !== News.testoVero(n.fatto))) err(seme, 'notizie del cavaliere: ordine, certezza o «corretta»');
    // Chi racconta: la notizia più recente che si sa dalle sue parti e il cavaliere non sa; una alla volta.
    const f3 = News.fatto({ id: 'f3', tipo: 'carestia', passo: 130, x: o.x, z: o.z, casate: [ca.id], testo: 'Carestia presso la {c0}.', peso: 2 });
    const r1 = News.racconta(o.id, 131);
    if (r1?.fatto.id !== 'f3' || News.saFatto('f3') !== 'certa' || News.racconta(o.id, 132)) err(seme, 'racconta: la notizia del luogo');
    if (News.racconta(L, 130 + 0.1)) err(seme, 'racconta: una notizia non ancora arrivata');
    News.fatti = News.fatti.filter((q) => q !== f3); News.certiAlCavaliere.delete('f3');
    // Gli arrivi si preparano in anticipo, uno per volta, solo per i fatti vivi.
    News._arrivi = new Map();
    if (News.preparaArrivi(130, 1) !== 1 || News._arrivi.size !== 1 || News.preparaArrivi(130 + 900, 5) !== 0) err(seme, 'preparaArrivi');
    // Durata e clima.
    if (News.statoA(f2, lontano.id, 120 + News.REGOLE.durata[1] + 1) !== null) err(seme, 'il fatto non si dimentica');
    const senza = nodi.find((q) => News.statoA(fx, q.id, 96 + News.REGOLE.climaDopo + 1) === null);
    if (senza && !News.climaA(senza.id, 96 + News.REGOLE.climaDopo + 1).length) err(seme, 'clima: il fatto grande non si sente');
    if (News.climaA(o.id, 97).length) err(seme, 'clima: c\'è prima del tempo');
    // Salvataggio.
    const js = JSON.parse(JSON.stringify(News.toJSON()));
    News.reset(); News.fromJSON(js);
    if (News.fatti.length !== 2 || News.saFatto('f1') !== 'certa' || News.statoA(News.fatti[0], L, 96 + T + 0.5) !== 'certa') err(seme, 'salvataggio');
    if (News.doveVoce.f1 !== L) err(seme, 'salvataggio: dove si è sentita la voce');
    News.fromJSON({ tokens: [], note: [], counter: 0 });
    if (News.fatti.length !== 0) err(seme, 'salvataggio vecchio');
    righe.push(`  voce: «${tv}»\n  vero: «${tt}» (${L}: voce dopo ${(T * NOTIZIE.voce / 8).toFixed(1)} giorni, certezza dopo ${(T / 8).toFixed(1)})`);
  }
  console.log(righe.join('\n'));
  if (errori.length) { console.log('\nERRORI:\n  ' + [...new Set(errori)].slice(0, 40).join('\n  ')); process.exit(1); }
  console.log('\nNessun errore.');
})();
