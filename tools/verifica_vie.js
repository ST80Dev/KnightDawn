#!/usr/bin/env node
// Knight Dawn — verifica in Node delle due vie del viaggio sulla Carta (js/mondo/viaggio.js, cercaPercorso con
// opzioni.modo 'strade' e 'campi'; docs/ESPLORAZIONE_3D.md, «Due vie a scelta»). Per ogni seme genera il mondo come il
// Worker (strade fini e griglia fine compresi, ~1 minuto) e prova coppie di punti: luoghi a 4–20 km e punti di strada a
// 2–8 km. Controlla:
//   - per le strade: lo scarto medio dei tratti su strada dal tracciato delle strade (atteso quasi 0; errore oltre SOGLIE.scarto m);
//   - per i campi: la pendenza massima dei tratti fuori strada, campionata ogni 25 m sulla griglia fine (errore oltre la
//     soglia VIE.campi.pendenzaMax).
//   - per le strade, fuori strada (accessi): la stessa pendenza massima. Senza strade attorno a partenza o meta
//     cercaPercorso dà null: si conta, non è un errore (il gioco spegne la riga e propone i campi).
//   - quante volte per le strade si spegne per il tetto al giro (VIE.giro, VIE.giroPiu: la via c'è ma è troppo lunga);
//   - quante volte le due vie sono diverse (come nel riquadro: scostamento medio da 80 m o tempi oltre il 6 %) e il giro
//     massimo per le strade rispetto alla distanza.
// I ripieghi dei campi sul percorso misto (acqua, barche) si contano, non sono errori.
// Oltre alle coppie fra luoghi e fra punti di strada, coppie di punti qualsiasi a 1–3,5 km (anche lontano dalle strade:
// il caso segnalato il 18/12/2026, nelle Dolomiti, di una retta «per le strade» su per una parete).
//
//   node tools/verifica_vie.js                     semi 570549, 12345, 777
//   node tools/verifica_vie.js --semi 570549,42    altri semi
//   node tools/verifica_vie.js --reale dolomiti    modalità reale (regione di js/mondo/reale.js), sui semi dati
//   node tools/verifica_vie.js --coppie 20         coppie per seme (predefinite 9: 5 fra luoghi e 4 fra punti di strada)
//   node tools/verifica_vie.js --fuori 12          coppie di punti qualsiasi per seme (predefinite 8)
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const RADICE = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const opz = (nome, pred) => { const i = argv.indexOf(nome); return i >= 0 ? argv[i + 1] : pred; };
const SEMI = String(opz('--semi', '570549,12345,777')).split(',').map(Number);
const COPPIE = Number(opz('--coppie', 9));
const FUORI = Number(opz('--fuori', 8));
const REALE = opz('--reale', null);
// scarto: m, scarto medio dal tracciato dei tratti sul grafo delle strade (punti `grafo`). pendenza: in più della soglia
// del percorso (VIE.campi.pendenzaMax), perché qui si campiona ogni 25 m su punti diversi da quelli del percorso.
const SOGLIE = { scarto: 2, pendenza: 0.1 };
const RETTO_GRADI = 5;
const RILIEVO_M = 60;                         // rettilineo «su rilievo» se la quota lungo di esso varia di più                        // tratti che piegano meno di così contano come un solo rettilineo

(async () => {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(RADICE, 'js/config.js'), 'utf8') + ';this.V=VIAGGIO;', ctx);
  const V = ctx.V;
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const [{ generaCarta }, { aggiungiLuoghi }, ST, S, SI, { aggiungiNomi }, VG, RE] =
    await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'nomi.js', 'viaggio.js', 'reale.js'].map(imp));
  const datiReale = REALE && await RE.caricaRegione(REALE, { base: pathToFileURL(RADICE + '/'), leggi: async (u) => new Uint8Array(fs.readFileSync(u)) });
  let perTetto = 0, errori = 0, prove = 0, senzaStrade = 0, ripieghiCampi = 0, diverse = 0, pendStrade = 0, pendCampi = 0, giroMax = 0, rettoMax = 0, rettoDove = '', rettoRilievo = 0, rettoRilievoDove = '', sullaStrada = 0, metriCampi = 0, campiPeggio = 0;
  // Le due vie diverse come nel riquadro (js/3d/viaggio.js, SIMILI): scostamento medio oltre 80 m o tempi oltre il 6 %.
  const dSegP = (x, z, p, q) => { const dx = q.x - p.x, dz = q.z - p.z, l = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / l)); return Math.hypot(p.x + dx * u - x, p.z + dz * u - z); };
  const scostamento = (A, B) => {
    let s = 0, n = 0;
    for (let i = 1; i < A.length; i++) {
      const k = Math.max(1, Math.ceil(Math.hypot(A[i].x - A[i - 1].x, A[i].z - A[i - 1].z) / 100));
      for (let t = 1; t <= k; t++) {
        const x = A[i - 1].x + (A[i].x - A[i - 1].x) * t / k, z = A[i - 1].z + (A[i].z - A[i - 1].z) * t / k;
        let d = Infinity; for (let j = 1; j < B.length; j++) d = Math.min(d, dSegP(x, z, B[j - 1], B[j])); s += d; n++;
      }
    }
    return n ? s / n : 0;
  };
  let rnd = 12345;
  const casuale = () => ((rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (const seme of SEMI) {
    const t0 = Date.now();
    const c = S.fiumiFini(REALE ? RE.generaCartaReale(datiReale, seme) : generaCarta(seme)); aggiungiLuoghi(c); S.terrenoBase(c);
    aggiungiNomi(SI.completaSiti(ST.aggiungiStrade(SI.aggiungiSiti(c)))); ST.aggiungiTraghetti(c); ST.precalcolaStrade(c);
    c.griglia = S.grigliaMondo(c); c.terrenoBase = null;
    console.log(`${REALE ? `${REALE}, ` : ''}seme ${seme}: mondo in ${Math.round((Date.now() - t0) / 1000)} s`);
    // I tracciati delle strade, in una griglia di 500 m per la distanza di un punto dalla strada più vicina.
    const G = 500, grid = new Map(), vertici = [];
    for (const f of ST.percorsiStrade(c, -Infinity, -Infinity, Infinity, Infinity)) {
      for (let i = 1; i < f.x.length; i++) {
        const s = [f.x[i - 1], f.z[i - 1], f.x[i], f.z[i]]; vertici.push([f.x[i], f.z[i]]);
        for (let a = Math.floor(Math.min(s[0], s[2]) / G); a <= Math.floor(Math.max(s[0], s[2]) / G); a++) {
          for (let b = Math.floor(Math.min(s[1], s[3]) / G); b <= Math.floor(Math.max(s[1], s[3]) / G); b++) {
            const k = a + ',' + b; (grid.get(k) || grid.set(k, []).get(k)).push(s);
          }
        }
      }
    }
    const dSeg = (x, z, [ax, az, bx, bz]) => {
      const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
      return Math.hypot(ax + dx * u - x, az + dz * u - z);
    };
    const dStrada = (x, z) => {
      let b = Infinity;
      for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) for (const s of grid.get((Math.floor(x / G) + a) + ',' + (Math.floor(z / G) + e)) ?? []) b = Math.min(b, dSeg(x, z, s));
      return b;
    };
    const scarto = (p) => {
      let s = 0, n = 0, mx = 0;
      for (let i = 1; i < p.punti.length; i++) {
        const q = p.punti[i], o = p.punti[i - 1];
        if (!q.strada || (p.punti.some((u) => u.grafo) && !(q.grafo && o.grafo))) continue;
        for (const u of [0.25, 0.5, 0.75]) { const d = dStrada(o.x + (q.x - o.x) * u, o.z + (q.z - o.z) * u); s += d; n++; mx = Math.max(mx, d); }
      }
      return [n ? s / n : 0, mx];
    };
    const lg = { quota: 0, acqua: NaN }, quota = (x, z) => { S.leggiGriglia(c.griglia, x, z, lg); return lg.quota; };
    const pendenza = (p) => {
      let mx = 0;
      for (let i = 1; i < p.punti.length; i++) {
        const a = p.punti[i - 1], b = p.punti[i];
        if (b.strada || b.nave) continue;
        // Il primo e l'ultimo pezzo, se corti, toccano il cavaliere e la meta: possono stare su un pendio (come per il
        // percorso, che non controlla la ripidità della partenza e dell'arrivo).
        if ((i === 1 || i === p.punti.length - 1) && Math.hypot(b.x - a.x, b.z - a.z) <= VG.VIE.campi.passo) continue;
        const k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 25));
        for (let u = 1; u <= k; u++) {
          const x0 = a.x + (b.x - a.x) * (u - 1) / k, z0 = a.z + (b.z - a.z) * (u - 1) / k, x1 = a.x + (b.x - a.x) * u / k, z1 = a.z + (b.z - a.z) * u / k;
          mx = Math.max(mx, Math.abs(quota(x1, z1) - quota(x0, z0)) / (Math.hypot(x1 - x0, z1 - z0) || 1));
        }
      }
      return mx;
    };
    const coppie = [], L = c.luoghi, nLuoghi = Math.ceil(COPPIE * 5 / 9);
    for (let t = 0; coppie.length < nLuoghi && t < 5000; t++) {
      const a = L[Math.floor(casuale() * L.length)], b = L[Math.floor(casuale() * L.length)], d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d > 4000 && d < 20000) coppie.push(['luoghi', { x: a.x, z: a.z }, { x: b.x, z: b.z }]);
    }
    for (let t = 0; coppie.length < COPPIE && t < 5000; t++) {
      const [ax, az] = vertici[Math.floor(casuale() * vertici.length)], [bx, bz] = vertici[Math.floor(casuale() * vertici.length)];
      const d = Math.hypot(ax - bx, az - bz);
      if (d > 2000 && d < 8000) coppie.push(['strade', { x: ax, z: az }, { x: bx, z: bz }]);
    }
    const W = c.cols * c.cella, Hm = c.rows * c.cella, n0 = coppie.length;
    for (let t = 0; coppie.length < n0 + FUORI && t < 5000; t++) {
      const da = { x: casuale() * W, z: casuale() * Hm }, ang = casuale() * 2 * Math.PI, d = 1000 + casuale() * 2500;
      const a = { x: da.x + Math.cos(ang) * d, z: da.z + Math.sin(ang) * d };
      if (a.x < 0 || a.z < 0 || a.x > W || a.z > Hm || quota(da.x, da.z) < 0 || quota(a.x, a.z) < 0) continue;
      coppie.push(['punti', da, a]);
    }
    for (const [tipo, da, a] of coppie) {
      let t1 = Date.now(), ps = VG.cercaPercorso(c, da, a, { viaggio: V, modo: 'strade' });
      const t2 = Date.now(), pc = VG.cercaPercorso(c, da, a, { viaggio: V, modo: 'campi' }), t3 = Date.now();
      const tetto = ps?.rotto === 'giro' ? ps.metri : 0;
      if (tetto) ps = null;
      const nome = `${tipo} ${Math.round(da.x)},${Math.round(da.z)} → ${Math.round(a.x)},${Math.round(a.z)}`;
      if (!pc) { console.log(`  ${nome}: nessuna via per terra`); continue; }
      prove++;
      const [sm, sx] = ps ? scarto(ps) : [0, 0], pm = pendenza(pc), ps_ = ps && pendenza(ps);
      const f = (p) => `${(p.metri / 1000).toFixed(1)} km (${(p.metriStrada / 1000).toFixed(1)} su strada), ${(p.passi * 3).toFixed(1)} h, Forza ${Math.ceil(p.forza)}`;
      const male = [];
      if (!ps) { senzaStrade++; if (tetto) perTetto++; }
      else {
        pendStrade = Math.max(pendStrade, ps_);
        if (pc.passi >= ps.passi && pc.forza >= ps.forza) campiPeggio++;   // il riquadro allora propone solo le strade
        giroMax = Math.max(giroMax, ps.metri / Math.max(1, Math.hypot(a.x - da.x, a.z - da.z)));
        if (Math.abs(ps.passi - pc.passi) > 0.06 * Math.max(ps.passi, pc.passi) || scostamento(ps.punti, pc.punti) >= 80 || scostamento(pc.punti, ps.punti) >= 80) diverse++;
        if (ps.ripiego) male.push('ripiego sul misto per le strade');
        if (sm > SOGLIE.scarto) male.push(`scarto medio ${sm.toFixed(1)} m`);
        if (ps_ > VG.VIE.campi.pendenzaMax + SOGLIE.pendenza) male.push(`per le strade, fuori strada: pendenza ${ps_.toFixed(2)}`);
      }
      if (!pc.ripiego) {
        pendCampi = Math.max(pendCampi, pm);
        // Il rettilineo fuori strada più lungo (un sentiero curva) e quanto della via per i campi corre su strada.
        // Rettilineo: tratti fuori strada consecutivi la cui direzione cambia meno di RETTO_GRADI (una linea dritta fatta
        // di tanti pezzi resta una linea dritta).
        let corsa = 0, dir = null, hMin = Infinity, hMax = -Infinity;
        for (let i = 1; i < pc.punti.length; i++) {
          const A = pc.punti[i - 1], B = pc.punti[i], l = Math.hypot(B.x - A.x, B.z - A.z);
          if (B.strada || B.nave || l < 1) { corsa = 0; dir = null; hMin = Infinity; hMax = -Infinity; continue; }
          const d = Math.atan2(B.z - A.z, B.x - A.x);
          const svolta = dir === null ? Infinity : Math.abs(((d - dir + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
          const dritta = svolta * 180 / Math.PI < RETTO_GRADI;
          corsa = dritta ? corsa + l : l;
          if (!dritta) { dir = d; hMin = hMax = quota(A.x, A.z); }   // la direzione di riferimento è quella d'inizio della corsa
          const hb = quota(B.x, B.z); hMin = Math.min(hMin, hb); hMax = Math.max(hMax, hb);
          if (corsa > rettoMax) { rettoMax = corsa; rettoDove = `${nome} (punto ${i})`; }
          // Su rilievo: la quota lungo il rettilineo varia oltre RILIEVO_M (in pianura una traccia dritta è credibile).
          if (hMax - hMin > RILIEVO_M && corsa > rettoRilievo) { rettoRilievo = corsa; rettoRilievoDove = `${nome} (punto ${i}, ${Math.round(hMax - hMin)} m di dislivello)`; }
        }
        sullaStrada += pc.metriStrada; metriCampi += pc.metri;
      }
      if (pc.ripiego) ripieghiCampi++;
      else if (pm > VG.VIE.campi.pendenzaMax + SOGLIE.pendenza) male.push(`pendenza ${pm.toFixed(2)}`);
      errori += male.length ? 1 : 0;
      console.log(`  ${male.length ? '✗' : '✓'} ${nome} (dritto ${(Math.hypot(a.x - da.x, a.z - da.z) / 1000).toFixed(1)} km)`
        + `\n      strade: ${ps ? `${f(ps)}, scarto ${sm.toFixed(1)} m (max ${Math.round(sx)}), pendenza fuori strada ${ps_.toFixed(2)}` : (tetto ? `oltre il tetto (${(tetto / 1000).toFixed(1)} km, si propongono i campi)` : 'nessuna via (si propongono i campi)')}, ${t2 - t1} ms`
        + `\n      campi:  ${f(pc)}${pc.ripiego ? ', ripiego sul misto' : `, pendenza max ${pm.toFixed(2)}`}, ${t3 - t2} ms${male.length ? `\n      ✗ ${male.join(', ')}` : ''}`);
    }
  }
  console.log(`\nvie diverse ${diverse} su ${prove - senzaStrade} con entrambe; pendenza massima fuori strada: per le strade ${pendStrade.toFixed(2)}, per i campi ${pendCampi.toFixed(2)}; giro massimo per le strade ${giroMax.toFixed(1)}× la distanza`);
  console.log(`per i campi: rettilineo fuori strada più lungo ${Math.round(rettoMax)} m (${rettoDove}), su rilievo ${Math.round(rettoRilievo)} m (${rettoRilievoDove}); su strada il ${Math.round(100 * sullaStrada / Math.max(1, metriCampi))} % dei metri; peggio delle strade (tempo e Forza) ${campiPeggio} volte`);
  console.log(`${prove} prove, ${senzaStrade} senza via per le strade (${perTetto} per il tetto al giro), ${ripieghiCampi} ripieghi dei campi sul misto, ${errori ? `${errori} con errori` : 'nessun errore'}.`);
  process.exit(errori ? 1 : 0);
})();
