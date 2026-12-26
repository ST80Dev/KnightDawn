#!/usr/bin/env node
// Knight Dawn — edifici di rocche e borghi (docs/ESPLORAZIONE_3D.md, «Edifici incastrati e porte murate nei borghi»).
// In Node, senza browser (Three.js da lib/three, un finto `document` per le tele delle texture).
//   node tools/verifica_edifici.js                 30 semi (gli stessi delle verifiche di rocche e borghi; ~2 min a seme)
//   node tools/verifica_edifici.js 570549,12345    semi scelti
//   node tools/verifica_edifici.js 570549 --luogo 1   un solo luogo (id), con l'elenco dei difetti
//   Controlla anche le strade del borgo dentro la rocca (o a meno di 1 m dal suo muro).
//   --monasteri: solo i monasteri (dalla porta al chiostro si passa; ci sono tutti gli edifici; pochi secondi a seme)
//   --paesi: anche i villaggi (osteria presente, sovrapposizioni, porte murate; ~2 min in più a seme)
//   --grotte: solo le grotte (pochi secondi a seme): ognuna ha l'imboccatura che si apre (edificio 'grotta', main.js
//             apriGrotta), vicino al centro, e il posto davanti dove si ferma il cavaliere è libero dai massi
// Per ogni rocca e ogni borgo murato:
//   - sovrapposizioni fra i volumi del kit (misure.piante: corpi con lo sporto dei piani alti, tettoie, logge, torrette)
//     di edifici diversi, oltre 0,15 m (le case a schiera si toccano di proposito);
//   - edifici senza porta;
//   - porte non raggiungibili: griglia di 0,5 m, libera fuori dalle collisioni allargate del raggio del cavaliere
//     (0,4 m; si scavalca quel che è più basso di 0,4 m), visita dalla porta della cinta; una porta è raggiungibile se
//     una cella visitata sta entro 1 m. Se una porta risulta chiusa, il luogo si rifà con la griglia di 0,25 m (i
//     passaggi in diagonale larghi poco più del cavaliere sfuggono alla griglia grossa).
// Conta anche gli edifici della Veglia nei borghi (stalla, taverna, fabbro, guaritore). Esce con 1 se c'è una
// sovrapposizione, un edificio senza porta, una porta chiusa o un edificio della Veglia mancante.
'use strict';
const path = require('path');
const { register } = require('node:module');
const { pathToFileURL } = require('node:url');
const RADICE = path.join(__dirname, '..');
const args = process.argv.slice(2);
const elenco = args.find((a) => /^\d/.test(a) && args[args.indexOf(a) - 1] !== '--luogo');
const PAESI = args.includes('--paesi');
const GROTTE = args.includes('--grotte');
const MONASTERI = args.includes('--monasteri');
const SOLO = args.includes('--luogo') ? Number(args[args.indexOf('--luogo') + 1]) : null;
const SEMI = elenco ? elenco.split(',').map(Number) : [570549, 40595, 88109, 135623, 183137, 1000, 48514, 96028, 143542, 191056,
  8919, 56433, 103947, 151461, 198975, 16838, 64352, 111866, 159380, 206894, 24757, 72271, 119785, 167299, 214813,
  32676, 80190, 127704, 175218, 222732];

// `three` e `three/addons/…` dai file di lib/three (in pagina li dà l'importmap).
const tre = pathToFileURL(path.join(RADICE, 'lib/three')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${tre}/three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${tre}/addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`));
// Tele finte: le texture procedurali disegnano su una tela 2D che qui non serve.
const tela = () => {
  const c = { width: 1, height: 1, style: {} };
  const g = new Proxy({ canvas: c }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'getImageData' || k === 'createImageData') return (a, b, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, (w ?? c.width) * (h ?? c.height) * 4)), width: w ?? c.width, height: h ?? c.height });
      if (/^create(Linear|Radial|Conic)Gradient$|^createPattern$/.test(k)) return () => ({ addColorStop() {} });
      if (k === 'measureText') return () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  c.getContext = () => g; c.toDataURL = () => '';
  return c;
};
globalThis.document = { createElement: tela };
globalThis.window = globalThis;
const avviso = console.warn;
console.warn = (...a) => { if (!/toNonIndexed/.test(String(a[0]))) avviso(...a); };

const R = 0.4;
(async () => {
  const imp = (d, f) => import(pathToFileURL(path.join(RADICE, d, f)).href);
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade, precalcolaStrade, aggiungiTraghetti }, S, { aggiungiSiti, completaSiti, ambienteDelLuogo, climaDelLuogo },
    { aggiungiNomi }, { pianteVillaggi }] = await Promise.all([['js/mondo', 'carta.js'], ['js/mondo', 'luoghi.js'], ['js/mondo', 'strade.js'],
    ['js/mondo', 'scena.js'], ['js/mondo', 'siti.js'], ['js/mondo', 'nomi.js'], ['js/mondo', 'villaggi.js']].map(([d, f]) => imp(d, f)));
  const { createRocca, dentroPoligono, distanzaContorno } = await imp('js/3d', 'rocca3d.js');
  const { createBorgo } = await imp('js/3d', 'borgo3d.js');
  const { siToccano } = await imp('js/3d', 'edifici3d.js');
  const { createVillaggio, createMonastero, MONASTERI: MONASTERI_V } = await imp('js/3d', 'villaggio3d.js');
  const { createMistero } = await imp('js/3d', 'rovine3d.js');
  // Le porte che rispondono (js/data/events_veglia.js, VEGLIA_EDIFICI: lavori a giornata e servizi in ogni luogo).
  const RISPOSTE = (() => {
    const vm = require('node:vm'), fs = require('node:fs'), c = { Events: { register() {}, getById() {} } };
    vm.createContext(c);
    vm.runInContext(fs.readFileSync(path.join(RADICE, 'js/data/events_veglia.js'), 'utf8') + '\n;this.V = VEGLIA_EDIFICI;', c);
    return c.V;
  })();
  const { distanzaScatola } = await imp('js/3d', 'rocca3d.js');

  const sovrapposizioni = (P) => {
    const V = P.filter((p) => p.cosa !== 'porta' && p.cosa !== 'lotto'), o = [];
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
      if (V[i].id !== V[j].id && siToccano(V[i], V[j], -0.15)) o.push(`${V[i].chi}.${V[i].cosa}+${V[j].chi}.${V[j].cosa} @${V[i].c.map(Math.round)}`);
    }
    return o;
  };
  // Porte di ogni edificio (corpi con la porta, e il punto davanti alla porta degli edifici nominati).
  const porteDi = (P) => {
    const ed = new Map();
    for (const p of P) {
      if (p.cosa !== 'corpo' && p.cosa !== 'porta') continue;
      const e = ed.get(p.id) ?? { chi: p.chi, porte: [] };
      if (p.porta) e.porte.push(p.porta);
      ed.set(p.id, e);
    }
    return [...ed.values()];
  };
  /** Porte non raggiungibili dalla porta della cinta (null: nessun punto di partenza libero). */
  function chiuse(edifici, poli, SP, scatole, cerchi, porta, quota, passo) {
    let U0 = Infinity, U1 = -Infinity, V0 = Infinity, V1 = -Infinity;
    for (const [u, v] of poli) { U0 = Math.min(U0, u); U1 = Math.max(U1, u); V0 = Math.min(V0, v); V1 = Math.max(V1, v); }
    const nu = Math.ceil((U1 - U0) / passo) + 1, nv = Math.ceil((V1 - V0) / passo) + 1, B = 8, secchi = new Map();
    for (const s of scatole) {
      if (s.cima !== undefined && s.cima <= quota(s.cu, s.cv) + 0.4) continue;
      const ru = Math.abs(s.au) * s.hl + Math.abs(s.av) * s.hw + R, rv = Math.abs(s.av) * s.hl + Math.abs(s.au) * s.hw + R;
      for (let i = Math.floor((s.cu - ru - U0) / B); i <= Math.floor((s.cu + ru - U0) / B); i++)
        for (let j = Math.floor((s.cv - rv - V0) / B); j <= Math.floor((s.cv + rv - V0) / B); j++) {
          const k = i * 100000 + j;
          if (!secchi.has(k)) secchi.set(k, []);
          secchi.get(k).push(s);
        }
    }
    const libero = new Uint8Array(nu * nv);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u = U0 + i * passo, v = V0 + j * passo;
      if (!dentroPoligono(poli, u, v) || distanzaContorno(poli, u, v) < SP + R) continue;
      let ok = true;
      for (const s of secchi.get(Math.floor((u - U0) / B) * 100000 + Math.floor((v - V0) / B)) ?? []) {
        const du = u - s.cu, dv = v - s.cv;
        if (Math.abs(du * s.au + dv * s.av) < s.hl + R && Math.abs(-du * s.av + dv * s.au) < s.hw + R) { ok = false; break; }
      }
      if (ok) for (const c of cerchi) if (Math.hypot(u - c.u, v - c.v) < c.r + R) { ok = false; break; }
      if (ok) libero[i * nv + j] = 1;
    }
    const cella = (u, v) => [Math.round((u - U0) / passo), Math.round((v - V0) / passo)];
    let via = null;
    for (const sgn of [1, -1]) for (let d = 0; d < 10 && !via; d += 0.25) {
      const [i, j] = cella(porta.u - sgn * porta.nu * (SP + 1 + d), porta.v - sgn * porta.nv * (SP + 1 + d));
      if (i >= 0 && j >= 0 && i < nu && j < nv && libero[i * nv + j]) via = [i, j];
    }
    if (!via) return null;
    const vis = new Uint8Array(nu * nv), coda = [via];
    vis[via[0] * nv + via[1]] = 1;
    for (let k = 0; k < coda.length; k++) {
      const [i, j] = coda[k];
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a < 0 || b < 0 || a >= nu || b >= nv) continue;
        const q = a * nv + b;
        if (libero[q] && !vis[q]) { vis[q] = 1; coda.push([a, b]); }
      }
    }
    const k = Math.ceil(1 / passo);
    return edifici.filter((e) => e.porte.length && !e.porte.some(([u, v]) => {
      const [ci, cj] = cella(u, v);
      for (let di = -k; di <= k; di++) for (let dj = -k; dj <= k; dj++) {
        const a = ci + di, b = cj + dj;
        if (a >= 0 && b >= 0 && a < nu && b < nv && vis[a * nv + b]) return true;
      }
      return false;
    })).map((e) => `${e.chi}@${e.porte[0].map(Math.round)}`);
  }
  /** Porte con la soglia sotto il suolo calpestabile davanti (oltre 0,1 m): l'edificio sembra affondato. */
  const interrate = (P, aBlocco, suoloDi) => P.filter((p) => p.cosa === 'corpo' && p.porta && p.yPorta !== undefined).flatMap((p) => {
    const [x, z] = aBlocco(p.porta[0] + p.fp[0] * 0.6, p.porta[1] + p.fp[1] * 0.6), g = suoloDi(x, z);
    return p.yPorta < g - 0.1 ? [`${p.chi}@${p.porta.map(Math.round)} −${(g - p.yPorta).toFixed(2)} m`] : [];
  });
  const esamina = (P, ...resto) => {
    const edifici = porteDi(P);
    let c = chiuse(edifici, ...resto, 0.5);
    if (c?.length) c = chiuse(edifici, ...resto, 0.25);
    return { sovr: sovrapposizioni(P), senza: edifici.filter((e) => !e.porte.length).map((e) => e.chi), chiuse: c, edifici: edifici.length };
  };

  const VEGLIA = ['stalla', 'taverna', 'fabbro', 'guaritore'];
  const tot = { luoghi: 0, sovrR: 0, sovrB: 0, senza: 0, chiuse: 0, interrate: 0, edificiB: 0, lanterne: 0, senzaGronda: 0, paesi: 0, varchi: 0, senzaOste: 0, sovrP: 0, murate: 0, senzaPorte: 0, mute: 0,
    grotte: 0, grotteSenza: 0, grotteChiuse: 0 }, mancano = {};
  for (const seme of SEMI) {
    const t0 = performance.now();
    const carta = generaCarta(seme); S.fiumiFini(carta); aggiungiLuoghi(carta); S.terrenoBase(carta); aggiungiSiti(carta); aggiungiStrade(carta);
    completaSiti(carta); aggiungiNomi(carta); aggiungiTraghetti(carta); precalcolaStrade(carta); pianteVillaggi(carta);
    const riga = { sovrR: 0, sovrB: 0, senza: 0, chiuse: 0, interrate: 0 };
    for (const l of GROTTE ? [] : carta.luoghi) {
      // Monasteri (segnalazione dell'utente, 21/12/2026: «non riesco nemmeno ad andare avanti da qui»): dalla strada,
      // 6 m fuori dalla porta, al bordo del chiostro a passi di 25 cm sul suolo calpestabile (cortile e rampe, poi il
      // terreno): niente salita più ripida di 40° (knight3d.js, pendenzaMax) e niente solido che spinga fuori il cavaliere.
      if (l.tipo === 'monastero' && l.piani?.[0]?.poligono && (SOLO === null || l.id === SOLO)) {
        // Il terreno come lo disegna il blocco (maglia da 7,8 m e celle fini), come nel gioco: le creste stanno lì.
        const cx = S.centroBlocco(l.x), cz = S.centroBlocco(l.z), maglia = S.generaScena(carta, cx, cz).acqua.altezza;
        const suolo = { getHeight: (x, z) => maglia(x + l.x - cx, z + l.z - cz) };
        const m = createMonastero(suolo, l, 0, 0, carta), p = m.porta;
        // Suolo del cortile (segnalazione dell'utente, 26/12/2026, seme 780205: cortile chiaro oltre le mura a punte, creste
        // fra le case): la terra del cortile resta dentro la cinta e sul piano; il terreno non spunta sopra il cortile.
        {
          const Pl = l.piani[0].poligono.map(([x, z]) => [x - l.x, z - l.z]);
          let fuori = 0, alzato = 0, cresta = 0;
          m.object.traverse((o) => {
            if (!o.isMesh || !/suolo-terra$/.test(o.name)) return;
            const q = o.geometry.attributes.position;
            for (let i = 0; i < q.count; i++) {
              const x = q.getX(i), z = q.getZ(i), y = m.quotaSuolo(x, z);
              if (!dentroPoligono(Pl, x, z) && distanzaContorno(Pl, x, z) > 0.3) fuori++;
              if (y !== null) alzato = Math.max(alzato, q.getY(i) - y);
            }
          });
          const xs = Pl.map((v) => v[0]), zs = Pl.map((v) => v[1]);
          for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.5) {
            if (!dentroPoligono(Pl, x, z) || distanzaContorno(Pl, x, z) < 0.4) continue;
            cresta = Math.max(cresta, suolo.getHeight(x, z) - m.quotaSuolo(x, z));
          }
          tot.cortileMax = Math.max(tot.cortileMax ?? 0, alzato, cresta);
          if (fuori || alzato > 0.25 || cresta > 0.05) {   // 0,25: la piega della rampa della porta (≤ 0,2 m)
            tot.cortiliStorti = (tot.cortiliStorti ?? 0) + 1;
            console.log(seme, l.id, 'monastero, cortile:', fuori, 'punti fuori dalle mura, alzato', alzato.toFixed(2), 'm, terreno sopra', cresta.toFixed(2), 'm');
          }
        }
        const a = [p.x + p.nx * 6, p.z + p.nz * 6], b = [p.centro.x, p.centro.z], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const h = (x, z) => m.quotaSuolo(x, z) ?? suolo.getHeight(x, z), tMax = Math.tan(40 * Math.PI / 180);
        let peggio = null, hp = h(...a), pend = 0;
        for (let k = 1, n = Math.ceil(L / 0.25); k <= n; k++) {
          const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, y = h(x, z);
          pend = Math.max(pend, Math.abs(y - hp) / (L / n));
          const q = m.spingiFuori(x, z, 0.45, y, 0.3);
          if (!peggio && (Math.abs(y - hp) / (L / n) > tMax || (q && Math.hypot(q.x - x, q.z - z) > 0.05))) peggio = { k, x: +(x + l.x).toFixed(1), z: +(z + l.z).toFixed(1) };
          hp = y;
        }
        tot.monasteri = (tot.monasteri ?? 0) + 1;
        const tipi = new Set(m.edifici.map((e) => e.tipo)), manca = ['chiesa', 'dormitorio', 'biblioteca', 'refettorio', 'foresteria', 'infermeria'].filter((t) => !tipi.has(t));
        if (manca.length) { tot.monasteriIncompleti = (tot.monasteriIncompleti ?? 0) + 1; console.log(seme, l.id, 'monastero senza', manca.join(', ')); }
        tot.pendMonasteri = Math.max(tot.pendMonasteri ?? 0, pend);
        // Porte degli edifici dentro la cinta raggiungibili dalla porta, come nelle rocche (la stalla sta fuori, sul terrazzo).
        const em = esamina(m.misure.piante.filter((q) => { const c = q.c ?? q.porta; return !c || dentroPoligono(m.locale.poligono, c[0], c[1]); }), m.locale.poligono, MONASTERI_V.muro.spessore, m.locale.scatole, [], m.locale.porta, () => m.piano);
        if (em.chiuse === null || em.chiuse.length) { tot.monasteriPorte = (tot.monasteriPorte ?? 0) + 1; console.log(seme, l.id, 'monastero, porte chiuse:', em.chiuse?.join(' ') ?? 'nessun punto di partenza'); }
        if (peggio) { tot.monasteriChiusi = (tot.monasteriChiusi ?? 0) + 1; console.log(seme, l.id, 'monastero: dalla porta al chiostro non si passa a', peggio.x, peggio.z); }
        continue;
      }
      if (MONASTERI || !l.piani?.[0]?.poligono || l.tipo === 'monastero' || (SOLO !== null && l.id !== SOLO)) continue;
      const suolo = { getHeight: (x, z) => S.quotaFinale(carta, x + l.x, z + l.z) };
      const amb = ambienteDelLuogo(carta, l.x, l.z, l.piani[0].q), cl = climaDelLuogo(carta, l.x, l.z);
      const r = createRocca(suolo, l, 0, 0, cl, amb);
      const b = l.piani.length > 1 ? createBorgo(suolo, l, 0, 0, r, cl, amb) : null;
      const O = r.ostacoli, er = esamina(r.misure.piante, r.poligono, O.spessore, O.scatole, O.cerchi, r.porta, () => r.piano);
      const eb = b && esamina(b.misure.piante, b.poligono, 1.4, b.scatole, [], b.porta, (u, v) => suolo.getHeight(...b.inBlocco(u, v)));
      // Suolo calpestabile come in gioco (componiSuolo): rocca, poi borgo, poi terreno.
      const suoloDi = (x, z) => r.quotaSuolo(x, z) ?? b?.quotaSuolo(x, z) ?? suolo.getHeight(x, z);
      er.interrate = interrate(r.misure.piante, r.inBlocco, suoloDi);
      if (eb) eb.interrate = interrate(b.misure.piante, b.inBlocco, suoloDi);
      tot.luoghi++;
      // Strade del borgo dentro la rocca (segnalazione dell'utente, seme 344860: l'anello lungo le mura entrava nella
      // cinta della rocca): la linea di mezzo a meno di 1 m dal muro, o oltre.
      if (b) {
        let peggio = null;
        for (const st of b.strade) for (const [u, v] of st.punti) {
          const d = dentroPoligono(r.poligono, u, v) ? distanzaContorno(r.poligono, u, v) : -distanzaContorno(r.poligono, u, v);
          if (d > -1 && (!peggio || d > peggio.d)) peggio = { d, tipo: st.tipo };
        }
        if (peggio) { tot.stradeRocca = (tot.stradeRocca ?? 0) + 1; if (process.env.ELENCO) console.log(seme, l.id, l.nome, 'strada nella rocca', peggio.tipo, peggio.d.toFixed(2)); }
      }
      // lanterne e torce alle porte sotto la gronda (meno 0,3 m) o su un paletto (collaudo, 12/12/2026)
      for (const m of [r.misure, b?.misure]) { tot.lanterne += m?.lanterneAlte ?? 0; tot.senzaGronda += m?.lanterneSenzaGronda ?? 0; }
      riga.sovrR += er.sovr.length; riga.sovrB += eb?.sovr.length ?? 0;
      riga.senza += er.senza.length + (eb?.senza.length ?? 0);
      riga.chiuse += (er.chiuse?.length ?? 1) + (eb ? eb.chiuse?.length ?? 1 : 0);
      riga.interrate += er.interrate.length + (eb?.interrate.length ?? 0);
      if (process.env.ELENCO && (er.interrate.length || eb?.interrate.length)) console.log(seme, l.id, l.nome, 'rocca', er.interrate, 'borgo', eb?.interrate);
      if (b) {
        tot.edificiB += eb.edifici;
        const tipi = new Set(b.edifici.map((e) => e.tipo)), cavalli = tipi.has('stalla') || r.edifici.some((e) => e.tipo === 'stalla' || e.tipo === 'scuderia');
        for (const t of VEGLIA) {
          if (t === 'guaritore' && l.classe === 'minore') continue;              // il borgo minore non lo prevede
          if (t === 'stalla' ? !cavalli : !tipi.has(t)) mancano[`${l.classe}:${t}`] = (mancano[`${l.classe}:${t}`] ?? 0) + 1;
        }
      }
      if (SOLO !== null) console.log(JSON.stringify({ luogo: l.nome, classe: l.classe, rocca: er, borgo: eb }, null, 1));
    }
    // Paesi (--paesi): l'osteria c'è, niente sovrapposizioni, nessuna porta murata (il punto 1 m davanti alla porta
    // dentro la collisione di un altro edificio).
    if (PAESI) for (const v of carta.siti) {
      if (v.tipo !== 'villaggio' || !v.pianta) continue;
      const suolo = { getHeight: (x, z) => S.quotaFinale(carta, x, z) };
      const r = createVillaggio(suolo, v, v.x, v.z, carta, v.x, v.z), P = r.misure.piante;
      tot.paesi++;
      tot.lanterne += r.misure.lanterneAlte ?? 0; tot.senzaGronda += r.misure.lanterneSenzaGronda ?? 0;
      if (!r.edifici.some((e) => e.tipo === 'taverna')) { tot.senzaOste++; if (process.env.ELENCO) console.log(seme, 'senza osteria', v.id); }
      // Oltre all'osteria almeno due porte che rispondono (case, pozzo, fabbro, servizi).
      if (r.edifici.filter((e) => e.tipo !== 'taverna' && RISPOSTE[e.tipo]).length < 2) { tot.senzaPorte++; if (process.env.ELENCO) console.log(seme, 'poche porte', v.id, v.dimensione, r.edifici.map((e) => e.tipo).join(',')); }
      for (const e of r.edifici) if (!RISPOSTE[e.tipo]) { tot.mute++; if (process.env.ELENCO) console.log(seme, 'porta senza risposta', v.id, e.tipo); }
      const ov = sovrapposizioni(P);
      tot.sovrP += ov.length;
      for (const p of P) if (p.cosa === 'corpo' && p.porta) {
        const u = p.porta[0] + p.fp[0], w = p.porta[1] + p.fp[1];
        if (r.scatole.some((S) => distanzaScatola(u, w, S) < 0)) { tot.murate++; if (process.env.ELENCO) console.log(seme, 'porta murata', v.id, p.chi, p.porta.map(Math.round), r.scatole.filter((S) => distanzaScatola(u, w, S) < 0).map((S) => [S.hl.toFixed(1), S.hw.toFixed(1), S.cima !== undefined])); }
      }
      if (process.env.ELENCO && ov.length) console.log(seme, 'paese', v.id, ov);
      // Varchi dei cortili: libero 1 m dentro e 1 m fuori dal centro del lato aperto (lati 0 −b, 1 +a, 2 +b, 3 −a).
      for (const k of r.cortili ?? []) {
        const c = [k.x - v.x, k.z - v.z], f = [k.fx, k.fz], sv = [-f[1], f[0]], a = k.a + 0.4, b = k.b + 0.4;
        const dir = [[-f[0], -f[1]], sv, f, [-sv[0], -sv[1]]][k.varco], d = k.varco % 2 ? a : b;
        for (const e of [-1, 1]) {
          const u = c[0] + dir[0] * (d + e), w = c[1] + dir[1] * (d + e);
          if (r.scatole.some((S) => distanzaScatola(u, w, S) < 0)) { tot.varchi++; if (process.env.ELENCO) console.log(seme, 'varco chiuso', v.id, e > 0 ? 'fuori' : 'dentro', r.scatole.filter((S) => distanzaScatola(u, w, S) < 0).map((S) => [S.hl.toFixed(2), S.hw.toFixed(2), S.cima !== undefined])); break; }
        }
      }
    }
    if (GROTTE) for (const g of carta.siti) {
      if (g.tipo !== 'grotta') continue;
      const suolo = { getHeight: (x, z) => S.quotaFinale(carta, x, z) };
      const r = createMistero(suolo, g, g.x, g.z, carta), e = (r.edifici ?? []).find((x) => x.tipo === 'grotta' && x.sito === g);
      tot.grotte++;
      if (!e) { tot.grotteSenza++; if (process.env.ELENCO) console.log(seme, 'grotta senza imboccatura', g.id); continue; }
      const p = e.porta, fx = p.x + p.nx * 1.2, fz = p.z + p.nz * 1.2, q = r.spingiFuori(fx, fz, R);
      if (Math.hypot(p.x - g.x, p.z - g.z) > 2 || (q && Math.hypot(q.x - fx, q.z - fz) > 0.05)) {
        tot.grotteChiuse++; if (process.env.ELENCO) console.log(seme, 'imboccatura chiusa', g.id);
      }
    }
    for (const k in riga) tot[k] += riga[k];
    console.log(`seme ${seme}: sovrapposizioni rocca ${riga.sovrR}, borgo ${riga.sovrB}; senza porta ${riga.senza}; porte chiuse ${riga.chiuse}; soglie sotto il suolo ${riga.interrate}` +
      ` (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
  }
  console.log(`Totale: ${tot.luoghi} luoghi; sovrapposizioni rocca ${tot.sovrR}, borgo ${tot.sovrB}; senza porta ${tot.senza};` +
    ` porte chiuse ${tot.chiuse}; soglie sotto il suolo ${tot.interrate}; edifici nei borghi ${tot.edificiB}`);
  console.log(`Lanterne sopra la gronda: ${tot.lanterne} (senza gronda nota: ${tot.senzaGronda})`);
  console.log(`Strade del borgo a meno di 1 m dal muro della rocca o dentro: ${tot.stradeRocca ?? 0} luoghi`);
  console.log(`Monasteri: ${tot.monasteri ?? 0}; dalla porta al chiostro chiusi ${tot.monasteriChiusi ?? 0}; con porte d'edificio chiuse ${tot.monasteriPorte ?? 0}; senza tutti gli edifici ${tot.monasteriIncompleti ?? 0}; cortili fuori dalle mura o con creste ${tot.cortiliStorti ?? 0} (scarto massimo ${(tot.cortileMax ?? 0).toFixed(2)} m); pendenza massima del passaggio ${Math.round(Math.atan(tot.pendMonasteri ?? 0) * 180 / Math.PI)}°`);
  if (PAESI) console.log(`Paesi: ${tot.paesi}; senza osteria ${tot.senzaOste}; con meno di 2 porte oltre l'osteria ${tot.senzaPorte}; porte senza risposta ${tot.mute}; sovrapposizioni ${tot.sovrP}; porte murate ${tot.murate}; varchi chiusi ${tot.varchi}`);
  if (GROTTE) console.log(`Grotte: ${tot.grotte}; senza imboccatura ${tot.grotteSenza}; imboccatura chiusa dai massi ${tot.grotteChiuse}`);
  console.log('Veglia, mancanti (classe:edificio; stalla = né stalla né scuderia nel luogo):', JSON.stringify(mancano));
  process.exit(tot.sovrR + tot.sovrB + tot.senza + tot.chiuse + tot.interrate + tot.senzaOste + tot.senzaPorte + tot.mute + tot.sovrP + tot.murate + tot.lanterne + tot.varchi + tot.grotteSenza + tot.grotteChiuse + (tot.stradeRocca ?? 0) + (tot.monasteriChiusi ?? 0) + (tot.monasteriPorte ?? 0) + (tot.monasteriIncompleti ?? 0) + (tot.cortiliStorti ?? 0) + Object.keys(mancano).length ? 1 : 0);
})();
