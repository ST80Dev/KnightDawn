// Knight Dawn — Il mondo che si muove (G4, docs/FACTIONS.md §4, docs/GDD.md §3 «Fazioni e reputazione»).
// Modulo ES senza grafica né DOM. Le casate agiscono da sole nel tempo: guerre e paci, razzie, assedi, borghi che
// cambiano casata, ribellioni, alleanze fatte e rotte, matrimoni, nascite, morti ed eredi, carestie. Tutto è
// deterministico dal seme e dal calendario: lo stesso mondo, allo stesso giorno, ha la stessa storia. Lo stato è un
// oggetto JSON (si salva così com'è) e cresce solo di poco: i fatti escono a ogni giro e chi li riceve li conserva.
//
// Due cadenze (FACTIONS.md §4): giro minore ogni CRONACA.giroMinore giorni (razzie, scaramucce, battaglie, morti,
// nascite, matrimoni), giro maggiore ogni CRONACA.giroMaggiore (relazioni, guerre dichiarate e concluse, assedi,
// alleanze, ribellioni, carestie). Simulazione astratta, senza eserciti che camminano: tiri pesati sulla forza.
// Freni contro i mondi che degenerano (FACTIONS.md §5): stanchezza di guerra, tregue, ribellioni nei borghi appena
// presi, coalizione contro chi si allarga troppo, casate che non si estinguono sotto una soglia.
//
// Ogni fatto (formato concordato con la sessione delle notizie):
//   { id, tipo, giorno, luogo: { tipo, id, nome, x, z }, casate: [id…] (la prima agisce), peso: 1 locale | 2 regionale
//     | 3 grande, esito, dati: { … }, testo }
// Tutti i numeri sono [DA BILANCIARE].

import { NOMI_SIGNORI, NOMI_SIGNORE, nomeUnico, roccheDelleCelle } from './fazioni.js';

export const CRONACA = {
  versione: 1,
  giroMinore: 5,               // giorni
  giroMaggiore: 25,            // giorni (un Diario)
  anno: 50,                    // giorni in una Luce = un anno di vita (età dei signori; calendario B, 4/12/2026: prima 300)
  // Relazioni −100…+100 fra casate: di partenza secondo G3, poi tornano piano verso la loro «natura».
  relazione: { rivali: -60, amiche: 40, unione: 75, alleate: 60, ritorno: 0.12, rumore: 6, dopoPace: -30 },
  // Guerra: si dichiara a una confinante odiata, se la forza (con gli alleati) lo permette.
  guerra: { odio: -60, base: 0.045, massimo: 0.2, tregua: 200, stanchezzaMassima: 5, durataMinima: 4, fineSpontanea: 0.12, perGiro: 0.6,
    unaPerVolta: true, aiutoAlleati: 0.6 },
  ambizione: { ambiziosa: 1.4, crudele: 1.3, avida: 1.0, onorevole: 0.8, prudente: 0.6, pia: 0.5 },
  assedio: { base: 0.25, perForza: 0.15, minimo: 0.08, massimo: 0.6, giriMassimi: 3 },
  razzia: 0.3, battaglia: 0.06, scaramuccia: 0.05, carestia: 0.015,
  ribellione: { giorni: 250, base: 0.1, inGuerra: 0.1, successione: 0.1 },   // successione: crisi alla morte del signore di chi è troppo grande (0,3 con la Luce di 300 giorni)
  coalizione: { oltre: 1.6, piu: 2, ira: -6, ambizione: 0.2 },   // chi ha 1,6 volte (e 2 in più) le rocche di partenza: i vicini lo temono, lui quasi si ferma
  // L'ultima rocca di una casata cade solo a chi è almeno 4 volte più forte (e non già troppo grande), di rado, e finché restano molte casate:
  // altrimenti il vinto si arrende e paga (le casate finiscono soprattutto per mancanza di eredi).
  sede: { rapporto: 4, perGiro: 0.2, finoA: 0.85 },
  alleanza: { fare: 0.08, soglia: 60, rompere: 0.3 },
  vita: { minima: 0.012, vecchiaia: 0.002, scala: 8, inBattaglia: 0.05 },
  // Calendario B (4/12/2026, anno di 50 giorni): i signori muoiono ~5 volte più spesso a parità di giorni. Ritarati perché il
  // mondo resti stabile come prima: matrimonio 0,25 → 0,12, cugino 0,6 → 0,8, disgelo (rivalità raffreddate da un signore
  // nuovo) 10 → 3, crisi di successione 0,3 → 0,1 (verifica_cronaca, 30 semi × 3.000 giorni).
  famiglia: { erede: 0.75, nascita: 0.9, matrimonio: 0.12, cugino: 0.8, estinzioneMinima: 0.6, disgelo: 3 },
  ricchezza: { pace: 0.3, guerra: -0.5, razzia: 0.4, carestia: 3 },
  // Il cavaliere che combatte per una parte (G4): ogni punto d'aiuto vale +10% di forza a quel lato in battaglie e
  // assedi, fino a +35%, per un Diario dall'ultimo aiuto. Un peso modesto: una guerra non si vince da soli.
  cavaliere: { perPunto: 0.1, massimo: 0.35, durata: 25 },
};

// ─── Casualità stabile: un numero in [0, 1) da una chiave (FNV-1a + mescolamento) ──────────────────────────────────
function caso(chiave) {
  let h = 2166136261;
  for (let i = 0; i < chiave.length; i++) { h ^= chiave.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const coppia = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const PESO_CLASSE = { maggiore: 3, casata: 2, minore: 1 };

/**
 * Lo stato iniziale della storia di un mondo: dalla Carta e dalle casate di G3 (`f` = generaCasate(carta)).
 * Giorno 0 = inizio del calendario ufficiale (dopo la Veglia).
 */
export function iniziaCronaca(carta, f) {
  const seme = carta.seme ?? 0;
  const s = { v: CRONACA.versione, seme, giorno: 0, giri: 0, n: 0, casate: {}, rel: {}, guerre: [], tregue: {},
    alleanze: f.alleanze.map((a) => [a.a, a.b]), unioni: f.unioni.map((u) => ({ id: u.id, capo: u.capo, membri: [...u.membri] })),
    proprietari: {}, presi: {}, iniziali: {} };
  const usati = new Set(f.casate.map((c) => c.signore.nome));
  for (const c of f.casate) {
    const k = `${seme}:${c.id}`;
    const eta = 25 + Math.floor(caso(`${k}:eta`) * 35);
    const erede = caso(`${k}:erede`) < CRONACA.famiglia.erede ? nuovaPersona(`${k}:erede0`, Math.max(0, eta - 22 - Math.floor(caso(`${k}:ee`) * 10)), usati) : null;
    s.casate[c.id] = { viva: true, ricchezza: 3 + c.rocche.length + (c.vocazione?.id === 'commercio' ? 2 : 0), stanchezza: 0,
      signore: { nome: c.signore.nome, titolo: c.signore.titolo, donna: c.signore.donna, eta }, erede, sposato: caso(`${k}:sposo`) < 0.6,
      ambizione: CRONACA.ambizione[c.carattere] ?? 1, generazione: 1 };
    s.iniziali[c.id] = c.rocche.length;
    s.pesoIniziale ??= {};
    s.pesoIniziale[c.id] = c.rocche.reduce((t, r) => t + (PESO_CLASSE[(carta.luoghi ?? []).find((l) => l.id === r)?.classe] ?? 1), 0);
    for (const r of c.rocche) { s.proprietari[r] = c.id; s.origine ??= {}; s.origine[r] = c.id; }
  }
  for (let i = 0; i < f.casate.length; i++) for (let j = i + 1; j < f.casate.length; j++) {
    const a = f.casate[i].id, b = f.casate[j].id;
    s.rel[coppia(a, b)] = naturaDi(f, a, b);
  }
  return s;
}
/** I nomi portati oggi dalle persone di rilievo vive (signori ed eredi delle casate vive): ognuno è unico nel mondo. */
function nomiVivi(s) {
  const out = new Set();
  for (const c of Object.values(s.casate)) {
    if (c.viva === false) continue;
    if (c.signore?.nome) out.add(c.signore.nome);
    if (c.erede?.nome) out.add(c.erede.nome);
  }
  return out;
}
function nuovaPersona(chiave, eta, usati) {
  const donna = caso(`${chiave}:d`) < 0.3;
  return { nome: nomeUnico(donna ? NOMI_SIGNORE : NOMI_SIGNORI, caso(`${chiave}:n`), usati), donna, eta };
}
/** La relazione «di natura» fra due casate (quella verso cui torna): da rivalità, unioni e alleanze di G3. */
function naturaDi(f, a, b) {
  const R = CRONACA.relazione;
  const ca = f.perId.get(a), cb = f.perId.get(b);
  if (ca?.unione && ca.unione === cb?.unione) return R.unione;
  const r = f.relazione(a, b);
  return r === -1 ? R.rivali : r === 1 ? R.amiche : 0;
}

/** Il contesto calcolato (non salvato): rocche e celle della Carta, una volta per Carta. */
/** Le coppie di rocche le cui terre si toccano (non cambiano: una volta per Carta). */
function roccheCheSiToccano(C, carta) {
  const T = C.cella, { cols, rows } = carta, coppie = new Set();
  const D = [[1, 0], [0, 1], [1, 1], [-1, 1]];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const a = T[y * cols + x];
    if (a < 0) continue;
    for (const [dx, dy] of D) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || xx >= cols || yy >= rows) continue;
      const b = T[yy * cols + xx];
      if (b >= 0 && b !== a) coppie.add(a < b ? a * 65536 + b : b * 65536 + a);
    }
  }
  return [...coppie].map((k) => [C.rocche[Math.floor(k / 65536)].id, C.rocche[k % 65536].id]);
}
const _contesti = new WeakMap();
function contesto(carta, f) {
  let x = _contesti.get(carta);
  if (!x || x.f !== f) {
    const rc = roccheDelleCelle(carta);
    x = { f, ...rc, perId: new Map(rc.rocche.map((r) => [r.id, r])), villaggi: (carta.siti ?? []).filter((v) => v.tipo === 'villaggio') };
    x.toccano = roccheCheSiToccano(x, carta);
    _contesti.set(carta, x);
  }
  return x;
}

/** Calcola subito ciò che si fa una volta per Carta (rocche delle celle, confini): da chiamare al caricamento, così il
 *  primo giro nel gioco non paga il calcolo in un fotogramma. */
export function preparaCronaca(carta, f) { contesto(carta, f); }
/** Il territorio dello stato: Int16Array delle celle con l'indice della casata in f.casate (−1 nessuno). */
export function territorioCronaca(stato, carta, f) {
  const C = contesto(carta, f);
  const indice = new Map(f.casate.map((c, i) => [c.id, i]));
  const perRocca = C.rocche.map((r) => indice.get(stato.proprietari[r.id]) ?? -1);
  const out = new Int16Array(C.cella.length);
  for (let k = 0; k < out.length; k++) out[k] = C.cella[k] < 0 ? -1 : perRocca[C.cella[k]];
  return out;
}
/** Le rocche di una casata nello stato. */
export const roccheDi = (stato, id) => Object.keys(stato.proprietari).filter((r) => stato.proprietari[r] === id).map(Number);

/**
 * Fa scorrere la storia fino a `giorno` (compreso): tutti i giri minori e maggiori in mezzo. Ritorna i fatti nuovi,
 * in ordine. Lo stato cambia sul posto.
 */
export function avanzaCronaca(stato, carta, f, giorno) {
  const C = contesto(carta, f), fatti = [];
  while ((stato.giri + 1) * CRONACA.giroMinore <= giorno) {
    stato.giri++;
    stato.giorno = stato.giri * CRONACA.giroMinore;
    const ctx = { stato, carta, f, C, fatti, g: stato.giri };
    giroMinore(ctx);
    if (stato.giorno % CRONACA.giroMaggiore === 0) giroMaggiore(ctx);
  }
  return fatti;
}

// ─── Strumenti dei giri ────────────────────────────────────────────────────────────────────────────────────────────
const tira = (ctx, chiave) => caso(`${ctx.stato.seme}:${ctx.g}:${chiave}`);
const vive = (ctx) => Object.keys(ctx.stato.casate).filter((id) => ctx.stato.casate[id].viva).sort();
const nomeDi = (ctx, id) => ctx.f.perId.get(id)?.nome ?? id;
const rel = (ctx, a, b) => ctx.stato.rel[coppia(a, b)] ?? 0;
const cambiaRel = (ctx, a, b, d) => { const k = coppia(a, b); ctx.stato.rel[k] = Math.max(-100, Math.min(100, (ctx.stato.rel[k] ?? 0) + d)); };
const unioneDi = (ctx, id) => ctx.stato.unioni.find((u) => u.membri.includes(id)) ?? null;
const parte = (ctx, id) => unioneDi(ctx, id)?.id ?? id;
const stessaUnione = (ctx, a, b) => { const u = unioneDi(ctx, a); return !!u && u.membri.includes(b); };
const alleate = (ctx, a, b) => ctx.stato.alleanze.some(([x, y]) => (x === parte(ctx, a) && y === parte(ctx, b)) || (x === parte(ctx, b) && y === parte(ctx, a)));
const inGuerra = (ctx, id) => ctx.stato.guerre.filter((w) => w.lato.a.includes(id) || w.lato.b.includes(id));
const nemiciIn = (ctx, a, b) => ctx.stato.guerre.some((w) => (w.lato.a.includes(a) && w.lato.b.includes(b)) || (w.lato.a.includes(b) && w.lato.b.includes(a)));
/** Chi si è allargato troppo (freno: i vicini si coalizzano, lui smette di dichiarare guerre, le rocche si ribellano). */
const troppoGrande = (ctx, id) => {
  const n = roccheDi(ctx.stato, id).length, i = ctx.stato.iniziali[id] ?? 1;
  const p = pesoRocche(ctx, roccheDi(ctx.stato, id)), p0 = ctx.stato.pesoIniziale?.[id] ?? i;
  return (n >= i * CRONACA.coalizione.oltre && n >= i + CRONACA.coalizione.piu) || (p >= p0 * CRONACA.coalizione.oltre && p >= p0 + CRONACA.coalizione.piu + 1);
};
/** Il peso delle rocche per classe (una maggiore comanda più terra di una minore). */
const pesoRocche = (ctx, rr) => rr.reduce((t, r) => t + (PESO_CLASSE[ctx.C.perId.get(Number(r))?.classe] ?? 1), 0);
/** Forza: le rocche (per classe) per la ricchezza, meno la stanchezza. */
function forza(ctx, id) {
  const c = ctx.stato.casate[id];
  if (!c?.viva) return 0;
  let p = 0;
  for (const r of roccheDi(ctx.stato, id)) p += PESO_CLASSE[ctx.C.perId.get(r)?.classe] ?? 1;
  return p * (0.7 + c.ricchezza / 20) * Math.max(0.3, 1 - c.stanchezza * 0.08);
}
const forzaLato = (ctx, ids) => ids.reduce((t, id) => t + forza(ctx, id), 0);
/** Il peso del cavaliere sul lato `lato` ('a'|'b') della guerra: un moltiplicatore della forza (1 = nessun aiuto). */
function pesoCavaliere(ctx, w, lato) {
  const a = ctx.stato.aiuti?.[w.id], K = CRONACA.cavaliere;
  if (!a || a.lato !== lato || ctx.stato.giorno - a.giorno > K.durata) return 1;
  return 1 + Math.min(K.massimo, a.punti * K.perPunto);
}
const forzaInGuerra = (ctx, w, lato) => forzaLato(ctx, w.lato[lato]) * pesoCavaliere(ctx, w, lato);
/** Casate i cui territori si toccano (8 vicini sulla griglia della Carta), ricalcolate quando cambia una rocca. */
function confinanti(ctx) {
  const firma = JSON.stringify(ctx.stato.proprietari);
  if (ctx.C._firma === firma) return ctx.C._confini;
  const set = new Set(), P = ctx.stato.proprietari;
  for (const [r1, r2] of ctx.C.toccano) {
    const a = P[r1], b = P[r2];
    if (a && b && a !== b) set.add(coppia(a, b));
  }
  ctx.C._firma = firma; ctx.C._confini = set;
  return set;
}
const confinano = (ctx, a, b) => confinanti(ctx).has(coppia(a, b));
function luogoRocca(ctx, idRocca) {
  const r = ctx.C.perId.get(Number(idRocca));
  return r ? { tipo: 'rocca', id: r.id, nome: r.nome ?? null, x: r.x, z: r.z } : null;
}
const sedeDi = (ctx, id) => ctx.f.perId.get(id)?.sede;
/** La rocca della casata `id` più vicina alla casata `verso` (la sede solo se non ne ha altre). */
function roccaDiConfine(ctx, id, verso) {
  const mie = roccheDi(ctx.stato, id), sv = ctx.C.perId.get(sedeDi(ctx, verso)) ?? ctx.C.perId.get(roccheDi(ctx.stato, verso)[0]);
  const candidate = mie.length > 1 ? mie.filter((r) => r !== sedeDi(ctx, id)) : mie;
  if (!candidate.length || !sv) return candidate[0] ?? null;
  return candidate.reduce((m, r) => { const a = ctx.C.perId.get(r), b = ctx.C.perId.get(m); return Math.hypot(a.x - sv.x, a.z - sv.z) < Math.hypot(b.x - sv.x, b.z - sv.z) ? r : m; });
}
/** Un villaggio nelle terre di `id`, il più vicino alla casata `da` (per le razzie); altrimenti la rocca di confine. */
function villaggioDi(ctx, id, da) {
  const T = territorioCronaca(ctx.stato, ctx.carta, ctx.f), i = ctx.f.casate.findIndex((c) => c.id === id);
  const sv = ctx.C.perId.get(sedeDi(ctx, da));
  const { cols, cella } = ctx.carta;
  let best = null, bd = Infinity;
  for (const v of ctx.C.villaggi) {
    const k = Math.floor(v.z / cella) * cols + Math.floor(v.x / cella);
    if (T[k] !== i) continue;
    const d = sv ? Math.hypot(v.x - sv.x, v.z - sv.z) : 0;
    if (d < bd) { bd = d; best = v; }
  }
  return best ? { tipo: 'villaggio', id: best.id ?? null, nome: best.nome ?? null, x: best.x, z: best.z } : luogoRocca(ctx, roccaDiConfine(ctx, id, da));
}
function fatto(ctx, tipo, luogo, casate, peso, testo, esito = null, dati = {}) {
  const s = ctx.stato;
  const { testoEsito = null, ...resto } = dati;
  const fx = { id: `m${s.seme}-${++s.n}`, tipo, giorno: s.giorno, luogo: luogo ?? luogoRocca(ctx, sedeDi(ctx, casate[0])),
    casate, peso, esito, dati: resto, testo, ...(testoEsito ? { testoEsito } : {}) };
  ctx.fatti.push(fx);
  return fx;
}

// ─── Giro minore: razzie, scaramucce, battaglie; morti, nascite, matrimoni ─────────────────────────────────────────
function giroMinore(ctx) {
  const K = CRONACA, s = ctx.stato;
  for (const w of s.guerre) {
    for (const [lato, altro] of [['a', 'b'], ['b', 'a']]) {
      const chi = w.lato[lato][0], contro = w.lato[altro][0];
      if (!s.casate[chi]?.viva || !s.casate[contro]?.viva) continue;
      const f1 = forzaLato(ctx, w.lato[lato]), f2 = forzaLato(ctx, w.lato[altro]);
      if (tira(ctx, `razzia:${w.id}:${lato}`) < K.razzia * Math.min(1.6, f1 / Math.max(0.5, f2))) {
        s.casate[contro].ricchezza = Math.max(0, s.casate[contro].ricchezza - K.ricchezza.razzia);
        cambiaRel(ctx, chi, contro, -5);
        const v = villaggioDi(ctx, contro, chi);
        fatto(ctx, 'razzia', v, [chi, contro], 1, `Uomini della ${nomeDi(ctx, chi)} hanno razziato ${v?.nome ? `${v.nome}` : 'un villaggio'} della ${nomeDi(ctx, contro)}.`);
      }
    }
    if (tira(ctx, `battaglia:${w.id}`) < K.battaglia) battaglia(ctx, w);
  }
  // Scaramucce di confine fra chi si odia senza essere in guerra.
  const ids = vive(ctx);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    if (rel(ctx, a, b) > -60 || nemiciIn(ctx, a, b) || !confinano(ctx, a, b)) continue;
    if (tira(ctx, `scaramuccia:${a}:${b}`) >= K.scaramuccia) continue;
    cambiaRel(ctx, a, b, -8);
    const [chi, contro] = tira(ctx, `scar:${a}:${b}`) < 0.5 ? [a, b] : [b, a];
    fatto(ctx, 'scaramuccia', luogoRocca(ctx, roccaDiConfine(ctx, contro, chi)), [chi, contro], 1,
      `Scaramuccia sul confine fra la ${nomeDi(ctx, chi)} e la ${nomeDi(ctx, contro)}.`);
  }
  for (const id of ids) famiglia(ctx, id);
}
function battaglia(ctx, w) {
  const s = ctx.stato, fa = forzaInGuerra(ctx, w, 'a'), fb = forzaInGuerra(ctx, w, 'b');
  const vinceA = tira(ctx, `esito:${w.id}`) < fa / (fa + fb);
  const [vinti, perdenti] = vinceA ? [w.lato.a, w.lato.b] : [w.lato.b, w.lato.a];
  for (const id of perdenti) if (s.casate[id]?.viva) s.casate[id].stanchezza += 1;
  for (const id of vinti) if (s.casate[id]?.viva) s.casate[id].stanchezza += 0.3;
  const luogo = luogoRocca(ctx, roccaDiConfine(ctx, perdenti[0], vinti[0]));
  fatto(ctx, 'battaglia', luogo, [vinti[0], perdenti[0]], 2,
    `Battaglia${luogo?.nome ? ` presso ${luogo.nome}` : ''} fra la ${nomeDi(ctx, vinti[0])} e la ${nomeDi(ctx, perdenti[0])}.`, 'vinta',
    { vincitore: vinti[0], testoEsito: `Vince la ${nomeDi(ctx, vinti[0])}.` });
  // Il signore dei vinti può cadere sul campo.
  if (tira(ctx, `caduto:${w.id}`) < CRONACA.vita.inBattaglia) morte(ctx, perdenti[0], 'in battaglia');
}
function famiglia(ctx, id) {
  const K = CRONACA, c = ctx.stato.casate[id], passo = K.giroMinore / K.anno;
  c.signore.eta += passo;
  if (c.erede) c.erede.eta += passo;
  const anno = K.vita.minima + K.vita.vecchiaia * Math.exp((c.signore.eta - 30) / K.vita.scala);
  if (tira(ctx, `morte:${id}`) < anno * passo) { morte(ctx, id, 'di malattia'); return; }
  if (!c.sposato && c.signore.eta < 50) {
    // Matrimonio con una casata amica e in pace: la relazione sale.
    const amiche = vive(ctx).filter((b) => b !== id && rel(ctx, id, b) >= 20 && !nemiciIn(ctx, id, b) && !ctx.stato.casate[b].sposato);
    if (amiche.length && tira(ctx, `matrimonio:${id}`) < K.famiglia.matrimonio * passo) {
      const b = amiche[Math.floor(tira(ctx, `sposa:${id}`) * amiche.length)];
      c.sposato = true; ctx.stato.casate[b].sposato = true;
      cambiaRel(ctx, id, b, 40);
      fatto(ctx, 'matrimonio', luogoRocca(ctx, sedeDi(ctx, id)), [id, b], 2,
        `Nozze fra la ${nomeDi(ctx, id)} e la ${nomeDi(ctx, b)}: ${c.signore.nome} sposa ${ctx.stato.casate[b].signore.nome}.`, null,
        { sposi: [c.signore.nome, ctx.stato.casate[b].signore.nome] });
      return;
    }
  }
  if (c.sposato && !c.erede && c.signore.eta < 55 && tira(ctx, `nascita:${id}`) < K.famiglia.nascita * passo) {
    c.erede = nuovaPersona(`${ctx.stato.seme}:${ctx.g}:${id}:figlio`, 0, nomiVivi(ctx.stato));
    fatto(ctx, 'erede', luogoRocca(ctx, sedeDi(ctx, id)), [id], 1,
      `Alla ${nomeDi(ctx, id)} è nat${c.erede.donna ? 'a una figlia' : 'o un figlio'}: ${c.erede.nome}.`, 'nascita', { erede: c.erede.nome });
  }
}
function morte(ctx, id, come) {
  const K = CRONACA, s = ctx.stato, c = s.casate[id];
  const morto = c.signore;
  const titolo = (p) => (p.donna ? { re: 'regina', duca: 'duchessa', signore: 'signora' } : { regina: 're', duchessa: 'duca', signora: 'signore' })[morto.titolo] ?? morto.titolo;
  let erede = c.erede && c.erede.eta >= 14 ? c.erede : null;
  if (!erede && c.erede) erede = { ...c.erede, reggenza: true };            // erede bambino: governa un reggente
  const vivi = vive(ctx).length, totale = Object.keys(s.casate).length;
  if (!erede && (tira(ctx, `cugino:${id}`) < K.famiglia.cugino || vivi <= totale * K.famiglia.estinzioneMinima)) {
    erede = nuovaPersona(`${s.seme}:${ctx.g}:${id}:cugino`, 20 + Math.floor(tira(ctx, `etac:${id}`) * 25), nomiVivi(s));
    erede.cugino = true;
  }
  fatto(ctx, 'morte', luogoRocca(ctx, sedeDi(ctx, id)), [id], 3,
    `È mort${morto.donna ? 'a' : 'o'} ${come} ${morto.titolo} ${morto.nome} della ${nomeDi(ctx, id)}.`, null, { signore: morto.nome, come });
  if (erede) {
    c.signore = { nome: erede.nome, titolo: titolo(erede), donna: erede.donna, eta: Math.max(erede.eta, 14) };
    c.erede = null; c.sposato = false; c.generazione++;
    c.stanchezza = Math.max(0, c.stanchezza - 1);
    fatto(ctx, 'erede', luogoRocca(ctx, sedeDi(ctx, id)), [id], 2,
      `${c.signore.nome} è ${c.signore.donna ? 'la nuova signora' : 'il nuovo signore'} della ${nomeDi(ctx, id)}${erede.reggenza ? ', sotto un reggente' : erede.cugino ? ': un cugino del morto' : ''}.`,
      erede.cugino ? 'cugino' : erede.reggenza ? 'reggenza' : 'figlio', { signore: c.signore.nome });
    // Crisi di successione in una casata troppo grande: le rocche conquistate tornano alle casate di prima (se vive).
    if (troppoGrande(ctx, id)) for (const r of roccheDi(s, id)) {
      const prima = s.origine?.[r];
      if (!prima || prima === id || !s.casate[prima]?.viva || tira(ctx, `crisi:${r}`) >= K.ribellione.successione) continue;
      s.proprietari[r] = prima; delete s.presi[r];
      fatto(ctx, 'ribellione', luogoRocca(ctx, r), [prima, id], 2,
        `Morto il signore, ${ctx.C.perId.get(r)?.nome ?? 'una rocca'} si stacca dalla ${nomeDi(ctx, id)} e torna alla ${nomeDi(ctx, prima)}.`, 'tornata');
    }
    // Un signore nuovo: le vecchie rivalità si raffreddano un poco, le guerre si possono chiudere prima.
    for (const b of vive(ctx)) if (b !== id && rel(ctx, id, b) < 0) cambiaRel(ctx, id, b, K.famiglia.disgelo);
    return;
  }
  estingui(ctx, id, 'senza eredi');
}
/**
 * Una casata finisce: ogni sua rocca va alla casata che le sta più vicina, pesata per i legami (unione, alleati, sposi)
 * e la forza; con `a` (conquista) tutte al vincitore. La prima che ne prende è l'erede nel fatto.
 */
function estingui(ctx, id, perche, a = null) {
  const s = ctx.stato, c = s.casate[id];
  const altre = vive(ctx).filter((b) => b !== id);
  c.viva = false;
  if (!altre.length) { c.viva = true; return; }
  const prese = new Map();
  for (const r of roccheDi(s, id)) {
    const R = ctx.C.perId.get(r);
    const punti = (b) => {
      let d = Infinity;
      for (const q of roccheDi(s, b)) { const Q = ctx.C.perId.get(q); d = Math.min(d, Math.hypot(Q.x - R.x, Q.z - R.z)); }
      return rel(ctx, id, b) + forza(ctx, b) * 3 - d / 500 - (troppoGrande(ctx, b) ? 80 : 0);   // chi è già grande non eredita
    };
    const chi = a ?? altre.reduce((m, b) => (punti(b) > punti(m) ? b : m));
    s.proprietari[r] = chi; delete s.presi[r];
    prese.set(chi, (prese.get(chi) ?? 0) + 1);
  }
  const erede = a ?? [...prese].sort((x, y) => y[1] - x[1])[0]?.[0] ?? altre[0];
  s.guerre = s.guerre.filter((w) => {
    w.lato.a = w.lato.a.filter((x) => x !== id); w.lato.b = w.lato.b.filter((x) => x !== id);
    return w.lato.a.length && w.lato.b.length;
  });
  fatto(ctx, 'casata.estinta', luogoRocca(ctx, sedeDi(ctx, id)), [id, erede].filter(Boolean), 3,
    `La ${nomeDi(ctx, id)} non c'è più (${perche}): le sue terre passano ${prese.size > 1 ? `alle casate vicine, soprattutto alla ${nomeDi(ctx, erede)}` : `alla ${nomeDi(ctx, erede)}`}.`,
    perche, { a: erede, eredi: [...prese.keys()] });
  // Un'unione senza capo si scioglie.
  for (const u of [...s.unioni]) {
    u.membri = u.membri.filter((m) => m !== id);
    if (u.capo === id || u.membri.length < 2) {
      s.unioni = s.unioni.filter((x) => x !== u);
      s.alleanze = s.alleanze.filter(([x, y]) => x !== u.id && y !== u.id);
      fatto(ctx, 'unione.sciolta', luogoRocca(ctx, sedeDi(ctx, u.capo)), [u.capo, ...u.membri], 3,
        `${ctx.f.unione(u.id)?.nome ?? 'Un\'unione di casate'} si scioglie.`, null, { unione: u.id });
    }
  }
}

// ─── Giro maggiore: relazioni, guerre, assedi, alleanze, ribellioni, carestie ──────────────────────────────────────
function giroMaggiore(ctx) {
  const K = CRONACA, s = ctx.stato, ids = vive(ctx);
  // Relazioni: tornano verso la loro natura, con un poco di rumore; chi si allarga troppo si fa temere.
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j], k = coppia(a, b);
    const natura = stessaUnione(ctx, a, b) ? K.relazione.unione : naturaDi(ctx.f, a, b) === K.relazione.unione ? K.relazione.amiche : naturaDi(ctx.f, a, b);
    s.rel[k] += (natura - s.rel[k]) * K.relazione.ritorno + (tira(ctx, `rel:${k}`) * 2 - 1) * K.relazione.rumore;
    s.rel[k] = Math.max(-100, Math.min(100, s.rel[k]));
  }
  for (const a of ids) {
    if (!troppoGrande(ctx, a)) continue;
    for (const b of ids) if (b !== a && confinano(ctx, a, b) && !stessaUnione(ctx, a, b)) cambiaRel(ctx, a, b, K.coalizione.ira);
  }
  // Ricchezza e stanchezza.
  for (const id of ids) {
    const c = s.casate[id], guerra = inGuerra(ctx, id).length > 0;
    c.ricchezza = Math.max(0, Math.min(12, c.ricchezza + (guerra ? K.ricchezza.guerra : K.ricchezza.pace)));
    if (guerra) c.stanchezza += K.guerra.perGiro; else c.stanchezza = Math.max(0, c.stanchezza - 1);
    if (tira(ctx, `carestia:${id}`) < K.carestia) {
      c.ricchezza = Math.max(0, c.ricchezza - K.ricchezza.carestia);
      fatto(ctx, 'carestia', luogoRocca(ctx, sedeDi(ctx, id)), [id], 2, `Carestia nelle terre della ${nomeDi(ctx, id)}: il grano manca.`);
    }
  }
  for (const w of [...s.guerre]) proseguiGuerra(ctx, w);
  for (const id of ids) if (s.casate[id].viva) forseGuerra(ctx, id);
  ribellioni(ctx);
  alleanze(ctx);
  for (const [k, fine] of Object.entries(s.tregue)) if (fine <= s.giorno) delete s.tregue[k];
}
function forseGuerra(ctx, a) {
  const K = CRONACA.guerra, s = ctx.stato, c = s.casate[a];
  if (c.stanchezza > 1 || (K.unaPerVolta && inGuerra(ctx, a).length)) return;
  let scelta = null, miglior = 0;
  for (const b of vive(ctx)) {
    if (b === a || rel(ctx, a, b) > K.odio || !confinano(ctx, a, b) || stessaUnione(ctx, a, b) || alleate(ctx, a, b)) continue;
    if (s.tregue[coppia(a, b)] || inGuerra(ctx, b).length > 1) continue;
    const rapporto = forzaLato(ctx, latoDi(ctx, a, b)) / Math.max(0.5, forzaLato(ctx, latoDi(ctx, b, a)));
    const v = c.ambizione * (troppoGrande(ctx, a) ? CRONACA.coalizione.ambizione : 1) * rapporto * (-rel(ctx, a, b) / 60);
    if (v > miglior) { miglior = v; scelta = b; }
  }
  if (!scelta || tira(ctx, `guerra:${a}`) >= Math.min(K.massimo, K.base * miglior)) return;
  const w = { id: `g${s.giorno}-${a}`, dal: s.giorno, lato: { a: latoDi(ctx, a, scelta), b: latoDi(ctx, scelta, a) }, assedio: null, giri: 0 };
  // Gli alleati entrano solo se vogliono (oltre all'unione, che c'è sempre).
  for (const [lato, capo] of [['a', a], ['b', scelta]]) {
    w.lato[lato] = w.lato[lato].filter((x) => x === capo || stessaUnione(ctx, x, capo) || tira(ctx, `aiuto:${w.id}:${x}`) < K.aiutoAlleati);
  }
  w.lato.b = w.lato.b.filter((x) => !w.lato.a.includes(x));
  s.guerre.push(w);
  for (const x of w.lato.a) for (const y of w.lato.b) cambiaRel(ctx, x, y, -20);
  fatto(ctx, 'guerra.dichiarata', luogoRocca(ctx, sedeDi(ctx, a)), [...w.lato.a, ...w.lato.b], 3,
    `La ${nomeDi(ctx, a)} dichiara guerra alla ${nomeDi(ctx, scelta)}.`, null,
    { guerra: w.id, attaccanti: w.lato.a, difensori: w.lato.b });
}
/** Chi combatte con `id` contro `contro`: la sua unione e le casate alleate (che non stiano già con l'altro). */
function latoDi(ctx, id, contro) {
  const out = new Set([id]);
  const u = unioneDi(ctx, id);
  if (u) for (const m of u.membri) if (ctx.stato.casate[m]?.viva) out.add(m);
  for (const b of vive(ctx)) if (b !== contro && alleate(ctx, id, b) && !stessaUnione(ctx, b, contro)) out.add(b);
  out.delete(contro);
  return [...out];
}
function proseguiGuerra(ctx, w) {
  const K = CRONACA, s = ctx.stato;
  w.giri++;
  const [A, B] = [w.lato.a[0], w.lato.b[0]];
  if (!s.casate[A]?.viva || !s.casate[B]?.viva) { finisciGuerra(ctx, w, 'pace', null); return; }
  // Assedio: l'attaccante più forte stringe una rocca di confine del nemico; ogni Diario un tiro.
  const fa = forzaLato(ctx, w.lato.a), fb = forzaLato(ctx, w.lato.b);
  const [forte, debole] = fa >= fb ? [w.lato.a, w.lato.b] : [w.lato.b, w.lato.a];
  if (!w.assedio && w.giri >= 1) {
    const r = roccaDiConfine(ctx, debole[0], forte[0]);
    if (r != null) {
      w.assedio = { rocca: r, da: forte[0], contro: debole[0], giri: 0 };
      fatto(ctx, 'assedio.iniziato', luogoRocca(ctx, r), [forte[0], debole[0]], 2,
        `La ${nomeDi(ctx, forte[0])} assedia ${ctx.C.perId.get(r)?.nome ?? 'una rocca'} della ${nomeDi(ctx, debole[0])}.`, null, { guerra: w.id });
    }
  } else if (w.assedio) {
    const S = w.assedio, A2 = K.assedio;
    S.giri++;
    const latoDa = w.lato.a.includes(S.da) ? 'a' : 'b', latoContro = latoDa === 'a' ? 'b' : 'a';
    const pa = forzaInGuerra(ctx, w, latoDa), pd = forzaInGuerra(ctx, w, latoContro);
    let p = Math.max(A2.minimo, Math.min(A2.massimo, A2.base + A2.perForza * (pa - pd) / Math.max(1, pd)));
    const ultima = roccheDi(s, S.contro).length <= 1;
    if (ultima) p = !troppoGrande(ctx, S.da) && pa >= pd * K.sede.rapporto && vive(ctx).length > Object.keys(s.casate).length * K.sede.finoA ? p * K.sede.perGiro : 0;
    if (s.proprietari[S.rocca] !== S.contro) w.assedio = null;
    else if (tira(ctx, `assedio:${w.id}:${S.giri}`) < p) {
      prendiRocca(ctx, S.rocca, S.da, S.contro, w);
      w.assedio = null;
    } else if (S.giri >= A2.giriMassimi) {
      s.casate[S.da].stanchezza += 1;
      fatto(ctx, 'assedio.finito', luogoRocca(ctx, S.rocca), [S.contro, S.da], 2,
        `Finisce l'assedio di ${ctx.C.perId.get(S.rocca)?.nome ?? 'una rocca'} della ${nomeDi(ctx, S.contro)}.`, 'respinto',
        { guerra: w.id, testoEsito: `La rocca resiste: la ${nomeDi(ctx, S.da)} se ne va.` });
      w.assedio = null;
    }
  }
  if (!s.guerre.includes(w)) return;
  // Fine: stanchezza, o dopo qualche Diario per scelta.
  const sa = s.casate[A].stanchezza, sb = s.casate[B].stanchezza;
  if (sa >= K.guerra.stanchezzaMassima || sb >= K.guerra.stanchezzaMassima) finisciGuerra(ctx, w, 'resa', sa >= sb ? A : B);
  else if (w.giri >= K.guerra.durataMinima && tira(ctx, `pace:${w.id}`) < K.guerra.fineSpontanea) finisciGuerra(ctx, w, 'pace', null);
}
function prendiRocca(ctx, r, da, contro, w) {
  const s = ctx.stato, sede = sedeDi(ctx, contro) === Number(r) || roccheDi(s, contro).length <= 1;
  const vivi = vive(ctx).length, totale = Object.keys(s.casate).length;
  if (sede && vivi <= totale * CRONACA.famiglia.estinzioneMinima) {
    // Troppe casate già finite: la sede non cade, il vinto si piega (tributo) e la guerra finisce.
    s.casate[contro].ricchezza = Math.max(0, s.casate[contro].ricchezza - 3);
    s.casate[da].ricchezza += 3;
    finisciGuerra(ctx, w, 'resa', contro);
    return;
  }
  s.proprietari[r] = da;
  s.presi[r] = { da: contro, giorno: s.giorno };
  s.casate[contro].stanchezza += 1;
  fatto(ctx, 'borgo.preso', luogoRocca(ctx, r), [da, contro], 2,
    `${ctx.C.perId.get(Number(r))?.nome ?? 'Una rocca'} cade: ora è della ${nomeDi(ctx, da)}, tolta alla ${nomeDi(ctx, contro)}.`, 'presa', { guerra: w.id });
  if (!roccheDi(s, contro).length) { estingui(ctx, contro, 'conquistata', da); finisciGuerra(ctx, w, 'resa', contro); }
}
function finisciGuerra(ctx, w, esito, vinto) {
  const s = ctx.stato;
  if (!s.guerre.includes(w)) return;
  s.guerre = s.guerre.filter((x) => x !== w);
  if (s.aiuti) delete s.aiuti[w.id];
  const A = w.lato.a[0], B = w.lato.b[0];
  for (const x of w.lato.a) for (const y of w.lato.b) {
    s.tregue[coppia(x, y)] = s.giorno + CRONACA.guerra.tregua;
    s.rel[coppia(x, y)] = Math.max(s.rel[coppia(x, y)] ?? 0, CRONACA.relazione.dopoPace);
  }
  for (const id of [...w.lato.a, ...w.lato.b]) if (s.casate[id]) s.casate[id].stanchezza = Math.max(0, s.casate[id].stanchezza - 2);
  const testo = `Finisce la guerra fra la ${nomeDi(ctx, A)} e la ${nomeDi(ctx, B)}.`;
  const testoEsito = esito === 'resa' && vinto ? `Si arrende la ${nomeDi(ctx, vinto)}.` : 'È pace, senza vincitori.';
  fatto(ctx, 'guerra.finita', luogoRocca(ctx, sedeDi(ctx, s.casate[A]?.viva ? A : B)), [A, B], 3, testo, esito,
    { guerra: w.id, vinto, giorni: s.giorno - w.dal, testoEsito });
}
function ribellioni(ctx) {
  const K = CRONACA.ribellione, s = ctx.stato;
  for (const [r, p] of Object.entries(s.presi)) {
    if (s.giorno - p.giorno > K.giorni) { delete s.presi[r]; continue; }
    const ora = s.proprietari[r];
    if (!s.casate[p.da]?.viva || ora === p.da || p.giorno >= s.giorno) continue;   // non nello stesso giro della presa
    const prob = K.base + (inGuerra(ctx, ora).length ? K.inGuerra : 0) + (troppoGrande(ctx, ora) ? K.base : 0);
    if (tira(ctx, `ribelle:${r}`) >= prob) continue;
    s.proprietari[r] = p.da;
    delete s.presi[r];
    fatto(ctx, 'ribellione', luogoRocca(ctx, r), [p.da, ora], 2,
      `${ctx.C.perId.get(Number(r))?.nome ?? 'Una rocca'} si ribella alla ${nomeDi(ctx, ora)} e torna alla ${nomeDi(ctx, p.da)}.`, 'tornata');
  }
}
function alleanze(ctx) {
  const K = CRONACA.alleanza, s = ctx.stato;
  for (const [x, y] of [...s.alleanze]) {
    const capi = (p) => (s.unioni.find((u) => u.id === p)?.capo ?? p);
    const a = capi(x), b = capi(y);
    if (!s.casate[a]?.viva || !s.casate[b]?.viva) { s.alleanze = s.alleanze.filter((q) => q[0] !== x || q[1] !== y); continue; }
    if (rel(ctx, a, b) < 0 && tira(ctx, `rotta:${x}:${y}`) < K.rompere) {
      s.alleanze = s.alleanze.filter((q) => q[0] !== x || q[1] !== y);
      fatto(ctx, 'alleanza.rotta', luogoRocca(ctx, sedeDi(ctx, a)), [a, b], 2, `La ${nomeDi(ctx, a)} e la ${nomeDi(ctx, b)} rompono la loro alleanza.`);
    }
  }
  const ids = vive(ctx);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    if (rel(ctx, a, b) < K.soglia || stessaUnione(ctx, a, b) || alleate(ctx, a, b) || nemiciIn(ctx, a, b)) continue;
    if (tira(ctx, `alleanza:${a}:${b}`) >= K.fare) continue;
    s.alleanze.push([parte(ctx, a), parte(ctx, b)]);
    fatto(ctx, 'alleanza.fatta', luogoRocca(ctx, sedeDi(ctx, a)), [a, b], 2, `La ${nomeDi(ctx, a)} e la ${nomeDi(ctx, b)} stringono alleanza.`);
  }
}

/**
 * Il cavaliere combatte per `casata` in una sua guerra (battaglia, assedio, villaggio difeso: lo decide chi chiama).
 * Lo stato ricorda l'aiuto per un Diario (CRONACA.cavaliere); aiutare l'altra parte cancella quello di prima.
 * → { guerra, contro } (la guerra e il capo dell'altra parte), o null se la casata non è in guerra.
 */
export function aiutaInGuerra(stato, casata, punti = 1) {
  const w = stato.guerre.find((x) => x.lato.a.includes(casata) || x.lato.b.includes(casata));
  if (!w) return null;
  const lato = w.lato.a.includes(casata) ? 'a' : 'b';
  stato.aiuti ??= {};
  const prima = stato.aiuti[w.id];
  const base = prima && prima.lato === lato && stato.giorno - prima.giorno <= CRONACA.cavaliere.durata ? prima.punti : 0;
  stato.aiuti[w.id] = { lato, punti: base + punti, giorno: stato.giorno };
  return { guerra: w.id, contro: w.lato[lato === 'a' ? 'b' : 'a'][0] };
}

// ─── La vista viva (G4, parte visibile): le casate come sono oggi, con la stessa interfaccia di generaCasate ────────
// Chi gioca usa questa al posto delle casate di G3: rocche, territorio, signori, unioni, alleanze e rivalità vengono
// dallo stato della cronaca; il resto (nomi, blasoni, vocazioni) resta quello generato. Si ricostruisce solo quando lo
// stato cambia (dopo un giro con fatti): costa un passaggio sulle celle della Carta.
export const VISTA = { rivali: -40, amiche: 25 };
export function vistaCronaca(f, stato, carta) {
  const C = contesto(carta, f), s = stato;
  const territorio = territorioCronaca(s, carta, f);
  const casate = f.casate.map((c) => {
    const st = s.casate[c.id] ?? {};
    const rocche = roccheDi(s, c.id);
    const sede = rocche.includes(c.sede) ? c.sede : rocche[0] ?? c.sede;
    const u = s.unioni.find((x) => x.membri.includes(c.id));
    const signore = st.signore ? { ...c.signore, nome: st.signore.nome, donna: st.signore.donna,
      titolo: st.signore.donna === c.signore.donna ? c.signore.titolo : (st.signore.donna ? 'signora' : 'signore') } : c.signore;
    return { ...c, rocche, sede, unione: u?.id ?? null, signore, viva: st.viva !== false, forza: c.forza + rocche.length - c.rocche.length };
  });
  const perId = new Map(casate.map((c) => [c.id, c]));
  const perLuogo = new Map();
  for (const [r, id] of Object.entries(s.proprietari)) if (perId.get(id)?.viva) perLuogo.set(Number(r), perId.get(id));
  const unioni = s.unioni.map((u) => ({ ...(f.unione(u.id) ?? {}), id: u.id, capo: u.capo, membri: [...u.membri] }));
  const unionePerId = new Map(unioni.map((u) => [u.id, u]));
  const alleanze = s.alleanze.map(([a, b], i) => ({ id: `alleanza.${i}`, a, b }));
  const coppia2 = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const parte = (id) => perId.get(id)?.unione ?? id;
  const alleate = new Set(alleanze.map((x) => coppia2(x.a, x.b)));
  const nemici = new Set();
  for (const w of s.guerre) for (const a of w.lato.a) for (const b of w.lato.b) nemici.add(coppia2(a, b));
  const stessaUnione = (a, b) => { const u = perId.get(a)?.unione; return !!u && u === perId.get(b)?.unione; };
  const alleateTra = (a, b) => alleate.has(coppia2(parte(a), parte(b)));
  const relazione = (a, b) => {
    if (a === b) return 1;
    if (!perId.get(a)?.viva || !perId.get(b)?.viva) return 0;
    if (nemici.has(coppia2(a, b))) return -1;
    if (stessaUnione(a, b) || alleateTra(a, b)) return 1;
    const r = s.rel[coppia2(a, b)] ?? 0;
    return r <= VISTA.rivali ? -1 : r >= VISTA.amiche ? 1 : 0;
  };
  const rivali = (id) => casate.filter((c) => c.id !== id && relazione(id, c.id) === -1).map((c) => c.id);
  const alleati = (id) => casate.filter((c) => c.id !== id && c.viva && alleateTra(id, c.id) && !stessaUnione(id, c.id)).map((c) => c.id);
  const rapporto = (a, b) => (a === b ? null : nemici.has(coppia2(a, b)) ? 'in guerra' : stessaUnione(a, b) ? 'stessa unione'
    : alleateTra(a, b) ? 'alleate' : relazione(a, b) === -1 ? 'rivali' : relazione(a, b) === 1 ? 'in buoni rapporti' : null);
  const { cols, rows, cella } = carta;
  const indiceIn = (x, z) => {
    const cc = Math.floor(x / cella), rr = Math.floor(z / cella);
    return cc < 0 || rr < 0 || cc >= cols || rr >= rows ? -1 : territorio[rr * cols + cc];
  };
  const casataDi = (x, z) => { const i = indiceIn(x, z); return i >= 0 ? casate[i] : null; };
  // Le città stanno con chi tiene oggi le terre attorno; rivalità e affiliazioni restano quelle generate.
  const citta = f.citta.map((c) => ({ ...c, casata: casataDi(c.x, c.z)?.id ?? c.casata }));
  const cittaPerLuogo = new Map(citta.map((c) => [c.luogo, c]));
  const altre = new Map([...citta, ...f.ordini].map((x) => [x.id, x]));
  const cittaNemica = (idCitta, idCasata) => {
    const c = altre.get(idCitta);
    if (!c || c.tipo !== 'citta' || !c.rivale || !c.casata || !idCasata) return false;
    return c.casata === idCasata || stessaUnione(c.casata, idCasata);
  };
  // Guerre e assedi di oggi.
  const guerre = s.guerre.map((w) => ({ id: w.id, a: [...w.lato.a], b: [...w.lato.b], dal: w.dal,
    assedio: w.assedio ? { rocca: w.assedio.rocca, da: w.assedio.da, contro: w.assedio.contro } : null,
    aiuto: s.aiuti?.[w.id] ? { ...s.aiuti[w.id], per: w.lato[s.aiuti[w.id].lato][0] } : null }));
  const inGuerra = (id) => guerre.filter((w) => w.a.includes(id) || w.b.includes(id));
  const assedi = new Map(guerre.filter((w) => w.assedio).map((w) => [Number(w.assedio.rocca), w.assedio]));
  return {
    casate, unioni, alleanze, perId, relazione, rapporto, rivali, alleati, casataDi, territorio,
    citta, ordini: f.ordini, altra: (id) => altre.get(id) ?? null, cittaNemica,
    fazioneDiLuogo: (id) => cittaPerLuogo.get(id) ?? f.fazioneDiLuogo(id),
    unioneDi: (id) => unionePerId.get(perId.get(id)?.unione) ?? null, unione: (id) => unionePerId.get(id) ?? f.unione(id) ?? null,
    perLuogo: (id) => perLuogo.get(id) ?? null,
    // In più rispetto a G3.
    vive: casate.filter((c) => c.viva), guerre, inGuerra, assedioDi: (idLuogo) => assedi.get(Number(idLuogo)) ?? null,
    nemiciInGuerra: (a, b) => nemici.has(coppia2(a, b)), giorno: s.giorno, base: f,
    /** La casata delle terre in (x, z) è in guerra? → la guerra (la prima), o null. */
    guerraIn: (x, z) => { const c = casataDi(x, z); return c ? inGuerra(c.id)[0] ?? null : null; },
    luogoRocca: (r) => C.perId.get(Number(r)) ?? null,
  };
}
