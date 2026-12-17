// Knight Dawn — indicazioni descrittive per le mete degli incarichi (decisione dell'utente, 17/12/2026): dopo
// l'investitura la meta non è un rombo sulla minimappa ma una descrizione presa dal mondo vero, come la darebbe chi la
// conosce: «la casa isolata lungo il fiume, a nord di Fontebassa, a un'ora di cammino». Nella Veglia resta il rombo.
// Modulo senza grafica né DOM: lo usano main.js e la verifica in Node (tools/verifica_incarichi.js, --mondi).
//
// descriviMeta(carta, meta, { precisione }) → { testo, ancora, direzione, distanza, elemento, unico, candidati }
//   ancora: il luogo con nome più vicino alla meta (rocca, città, monastero, villaggio o rovina con nome), entro INDICAZIONI.luogo;
//   direzione: dall'ancora alla meta, in 8 settori; distanza: a fasce di cammino;
//   elemento: una cosa riconoscibile entro INDICAZIONI.vicino m dalla meta che si vede in Scena (acqua corrente,
//   cappella, margine del bosco, altura, fondovalle, la strada), scelto in modo che la descrizione indichi UN SOLO posto:
//   fra i siti dello stesso tipo nello stesso settore e nella stessa fascia di distanza dall'ancora, solo la meta deve
//   avere l'elemento. `unico` false se nessun elemento basta (chi usa la descrizione ripiega sul rombo).
//   precisione: 'precisa' (messaggero, chi ci è stato: con l'elemento) | 'vaga' (una voce: solo l'ancora e il verso).
import { distanzaAcqua, quotaCarta } from './scena.js';
import { distanzaStrada } from './strade.js';
import { nomeCompleto } from './nomi.js';

export const INDICAZIONI = {
  luogo: 9000,          // m: oltre, nessuna ancora (la descrizione dice solo il verso dal cavaliere)
  vicino: 150,          // m: l'elemento sta entro questa distanza dalla meta
  acqua: 90,            // m dall'acqua dolce per «lungo il fiume»
  strada: 40,           // m dalla strada per «sulla strada»
  lontanoStrade: 600,   // m: oltre, «lontano dalle strade»
  altura: 35,           // m sopra la media dell'anello attorno (300 m) per «su un'altura»; sotto, «in fondo alla valle»
  anello: 300,
  fasce: [[700, 'appena fuori'], [2000, 'a mezz\'ora di cammino'], [4000, 'a un\'ora di cammino'], [7000, 'a un paio d\'ore di cammino'],
    [Infinity, 'a mezza giornata di cammino']],
  bosco: [2],           // codici di bioma del bosco (World.BIOME 2 = foresta)
};
const SETTORI = ['a nord', 'a nord-est', 'a est', 'a sud-est', 'a sud', 'a sud-ovest', 'a ovest', 'a nord-ovest'];
// Come si chiama la cosa cercata (articolo compreso). Naturali: per variante.
const COSE = {
  casale: 'la casa isolata', fienile: 'il fienile', fonte: 'la fonte', cappella: 'la cappella', capanna: 'la capanna del pastore',
  osteria: 'l\'osteria', villaggio: 'il villaggio', mulino: 'il mulino', grotta: 'la grotta', rovina: 'le rovine', eremo: 'l\'eremo',
  ovile: 'l\'ovile', abbandonato: 'il villaggio abbandonato', fantastico: 'il luogo strano', accampamento: 'l\'accampamento',
  ospizio: 'l\'ospizio', sentinella: 'la torre del valico',
};
const NATURALI = { albero: 'il grande albero', masso: 'il masso forato', erratico: 'il grande masso', polla: 'la sorgente', cascata: 'la cascata', sperone: 'lo sperone di roccia',
  radura: 'la radura', alveare: 'l\'alveare nel tronco', stagno: 'lo stagno', tana: 'la tana', pietraIncisa: 'la pietra incisa' };

/** Come si chiama la cosa cercata. */
export function cosaDi(s) { return s.tipo === 'naturale' ? (NATURALI[varianteDi(s)] ?? 'il posto') : (COSE[s.tipo] ?? 'il posto'); }
/** La variante come si vede: il masso senza foro (forma 'erratico') è un'altra cosa dal masso forato (senza forma: forato). */
function varianteDi(s) { return s.variante === 'masso' && s.forma === 'erratico' ? 'erratico' : s.variante; }
// «di»/«da» con l'articolo: «delle rovine di X», «dalle rovine di X»; senza articolo «di Ashford».
const ART = [[/^il /, 'l '], [/^lo /, 'llo '], [/^la /, 'lla '], [/^l'/, "ll'"], [/^i /, 'i '], [/^gli /, 'gli '], [/^le /, 'lle ']];
const con = (p, n) => { for (const [re, a] of ART) if (re.test(n)) return `${p === 'di' ? 'de' : 'da'}${a}${n.replace(re, '')}`; return `${p} ${n}`; };
const settore = (dx, dz) => Math.round(((Math.atan2(dx, -dz) / (Math.PI * 2)) * 8 + 8)) % 8;
const fascia = (d) => INDICAZIONI.fasce.findIndex(([m]) => d < m);
const stesso = (a, b) => a.tipo === b.tipo && (a.tipo !== 'naturale' || varianteDi(a) === varianteDi(b));

/** I luoghi con un nome (ancore delle indicazioni): rocche, città, monasteri e siti con nome. In cache per Carta. */
const _ancore = new WeakMap();
function ancore(carta) {
  let a = _ancore.get(carta);
  if (!a) {
    a = [...(carta.luoghi ?? []).filter(l => l.nome).map(l => ({ x: l.x, z: l.z, nome: nomeCompleto(l) ?? l.nome, id: 'l' + l.id })),
      ...(carta.siti ?? []).filter(s => s.nome && (s.tipo === 'villaggio' || s.tipo === 'rovina'))
        .map(s => ({ x: s.x, z: s.z, nome: s.tipo === 'villaggio' ? s.nome : `${COSE[s.tipo]} di ${s.nome}`, id: 's' + s.id }))];
    _ancore.set(carta, a);
  }
  return a;
}
/** Il luogo con nome più vicino a (x, z), escluso `id`, entro INDICAZIONI.luogo; o null. */
export function ancoraVicina(carta, x, z, id = null) {
  let meglio = null, dm = INDICAZIONI.luogo;
  for (const a of ancore(carta)) { if (a.id === id) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < dm) { dm = d; meglio = a; } }
  return meglio;
}

// ─── Elementi riconoscibili (prova vera sul posto: si vedono in Scena) ───────────────────────────────────────────────
const _strada = { d: Infinity };
const BOSCO = (carta, x, z) => {
  if (!carta.bioma) return false;
  const c = Math.floor(x / carta.cella), r = Math.floor(z / carta.cella);
  if (c < 0 || r < 0 || c >= carta.cols || r >= carta.rows) return false;
  return INDICAZIONI.bosco.includes(carta.bioma[r * carta.cols + c]);
};
function quotaMedia(carta, x, z) {
  let t = 0;
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; t += quotaCarta(carta, x + Math.sin(a) * INDICAZIONI.anello, z + Math.cos(a) * INDICAZIONI.anello); }
  return t / 8;
}
/** Elementi in ordine di preferenza: { id, testo, vale(carta, s) }. */
export const ELEMENTI = [
  { id: 'acqua', testo: 'lungo il corso d\'acqua', vale: (c, s) => !!c.acquaVicina && distanzaAcqua(c, s.x, s.z, true) < INDICAZIONI.acqua },
  { id: 'cappella', testo: 'accanto a una cappella', vale: (c, s) => s.tipo !== 'cappella'
    && (c.siti ?? []).some(q => q.tipo === 'cappella' && q !== s && Math.hypot(q.x - s.x, q.z - s.z) < INDICAZIONI.vicino) },
  { id: 'margineBosco', testo: 'al margine del bosco', vale: (c, s) => {
    const dentro = BOSCO(c, s.x, s.z), R = INDICAZIONI.vicino;
    return [[R, 0], [-R, 0], [0, R], [0, -R]].some(([dx, dz]) => BOSCO(c, s.x + dx, s.z + dz) !== dentro);
  } },
  { id: 'altura', testo: 'su un\'altura', vale: (c, s) => quotaCarta(c, s.x, s.z) - quotaMedia(c, s.x, s.z) > INDICAZIONI.altura },
  { id: 'fondovalle', testo: 'in fondo alla valle', vale: (c, s) => quotaMedia(c, s.x, s.z) - quotaCarta(c, s.x, s.z) > INDICAZIONI.altura },
  { id: 'strada', testo: 'sulla strada', vale: (c, s) => distanzaStrada(c, s.x, s.z, _strada).d < INDICAZIONI.strada },
  { id: 'lontano', testo: 'lontano dalle strade', vale: (c, s) => distanzaStrada(c, s.x, s.z, _strada).d > INDICAZIONI.lontanoStrade },
];

// Genere e numero della cosa, per l'ordinale: «la seconda casa isolata», «il terzo fienile».
const ORD = { m: ['il primo', 'il secondo', 'il terzo', 'il quarto'], f: ['la prima', 'la seconda', 'la terza', 'la quarta'] };
/** «la seconda casa isolata» da «la casa isolata» (k = 0, 1, 2…). Le cose al plurale (le rovine) non si contano. */
function ordinale(cosa, k) {
  if (/^le /.test(cosa) || k >= ORD.m.length) return null;
  const g = /^(la )/.test(cosa) || /^l'osteria/.test(cosa) ? 'f' : 'm';
  return `${ORD[g][k]} ${cosa.replace(/^(il |lo |la |l')/, '')}`;
}

/**
 * La descrizione della meta `s` (un sito di carta.siti o { x, z, tipo, variante }).
 * → { testo, ancora, direzione, distanza, elemento, ordine, unico, candidati }
 * Prova, nell'ordine e con le tre ancore più vicine: la sola direzione e fascia; un elemento; due elementi; poi
 * l'ordinale nel settore («il secondo fienile andando a nord da …», contando quelli col suo elemento, se ne ha uno);
 * infine l'ordinale nella sola fascia di distanza.
 */
export function descriviMeta(carta, s, { precisione = 'precisa' } = {}) {
  const cosa = cosaDi(s);
  // Un posto col suo nome si dice col nome (è già unico).
  if (s.nome) {
    const a = ancoraVicina(carta, s.x, s.z, 's' + s.id);
    const dove = a ? `, ${SETTORI[settore(s.x - a.x, s.z - a.z)]} ${con('di', a.nome)}` : '';
    return { testo: `${s.tipo === 'villaggio' ? s.nome : `${cosa} di ${s.nome}`}${dove}`, ancora: a, elemento: null, unico: true, candidati: 1 };
  }
  const anc = ancoreVicine(carta, s.x, s.z, 3);
  if (!anc.length) return { testo: cosa, ancora: null, elemento: null, unico: false, candidati: Infinity };
  const validi = ELEMENTI.filter(E => E.vale(carta, s));
  let ripiego = null;
  for (const a of anc) {
    const d = Math.hypot(s.x - a.x, s.z - a.z), set = settore(s.x - a.x, s.z - a.z), fa = fascia(d);
    const dir = SETTORI[set], dist = INDICAZIONI.fasce[fa][1], base = `${dir} ${con('di', a.nome)}, ${dist}`;
    const nelVerso = (carta.siti ?? []).filter(q => q !== s && stesso(q, s) && settore(q.x - a.x, q.z - a.z) === set);
    const simili = nelVerso.filter(q => fascia(Math.hypot(q.x - a.x, q.z - a.z)) === fa);
    const nelSettore = nelVerso.filter(q => Math.hypot(q.x - a.x, q.z - a.z) < INDICAZIONI.luogo);
    const fatto = (testo, elemento, ordine = null, conFascia = true) => ({ testo, ancora: a, direzione: dir, distanza: dist, elemento, ordine, unico: true, candidati: 1,
      chiave: { tipo: s.tipo, variante: s.tipo === 'naturale' ? varianteDi(s) : null, ancora: a.id, settore: set, fascia: conFascia ? fa : null,
        elementi: elemento ? elemento.split('+') : [], ordine } });
    if (precisione === 'vaga') {
      const r = { testo: `${cosa}, ${base}`, ancora: a, direzione: dir, distanza: dist, elemento: null, unico: simili.length === 0, candidati: simili.length + 1 };
      if (r.unico) return r;
      ripiego ??= r;
      continue;
    }
    if (!simili.length) return fatto(`${cosa}, ${base}`, null);
    for (const E of validi) if (!simili.some(q => E.vale(carta, q))) return fatto(`${cosa} ${E.testo}, ${base}`, E.id);
    for (let i = 0; i < validi.length; i++) for (let j = i + 1; j < validi.length; j++) {
      const A = validi[i], B = validi[j];
      if (!simili.some(q => A.vale(carta, q) && B.vale(carta, q))) return fatto(`${cosa} ${A.testo} e ${B.testo}, ${base}`, `${A.id}+${B.id}`);
    }
    // L'ordinale nel settore, andando dall'ancora verso la meta: fra quelli col suo elemento (se ne ha), o fra tutti.
    if (d < INDICAZIONI.luogo) for (const E of [null, ...validi]) {
      const k = nelSettore.filter(q => (!E || E.vale(carta, q)) && Math.hypot(q.x - a.x, q.z - a.z) < d).length;
      const o = ordinale(cosa, k);
      if (o) return fatto(`${o}${E ? ' ' + E.testo : ''} che incontri andando ${dir.replace(/^a /, 'verso ')} ${con('da', a.nome)}`, E ? E.id : null, k + 1, false);
    }
    // L'ordinale nella sola fascia: «la seconda capanna che incontri a un paio d'ore di cammino a nord di …».
    for (const E of [null, ...validi]) {
      const k = simili.filter(q => (!E || E.vale(carta, q)) && Math.hypot(q.x - a.x, q.z - a.z) < d).length;
      const o = ordinale(cosa, k);
      if (o) return fatto(`${o}${E ? ' ' + E.testo : ''} che incontri ${dist} ${dir} ${con('di', a.nome)}`, E ? E.id : null, k + 1);
    }
    ripiego ??= { testo: `${cosa}, ${base}`, ancora: a, direzione: dir, distanza: dist, elemento: null, unico: false, candidati: simili.length + 1 };
  }
  return ripiego;
}
/** Le `n` ancore più vicine a (x, z) entro INDICAZIONI.luogo (o la più vicina, se nessuna è entro). */
function ancoreVicine(carta, x, z, n) {
  const tutte = ancore(carta).map(a => ({ a, d: Math.hypot(a.x - x, a.z - z) })).sort((p, q) => p.d - q.d);
  const entro = tutte.filter(o => o.d < INDICAZIONI.luogo);
  // Un posto remoto (nessun luogo con nome entro INDICAZIONI.luogo): il più vicino, anche lontano.
  return (entro.length ? entro.slice(0, n) : tutte.slice(0, 1)).map(o => o.a);
}

/**
 * Prova indipendente (verifica): i siti che una descrizione indica, ricavati solo dalla sua chiave, come li cercherebbe
 * chi la legge: stesso tipo (e variante), nel settore dall'ancora, nella fascia di distanza (se detta), con gli elementi
 * detti; con l'ordine, il k-esimo per distanza dall'ancora. Una buona descrizione ne indica esattamente uno.
 */
export function risolvi(carta, k) {
  const a = ancore(carta).find(x => x.id === k.ancora);
  if (!a) return [];
  const E = k.elementi.map(id => ELEMENTI.find(e => e.id === id));
  const da = q => Math.hypot(q.x - a.x, q.z - a.z);
  const lista = (carta.siti ?? []).filter(q => q.tipo === k.tipo && (k.tipo !== 'naturale' || varianteDi(q) === k.variante)
    && settore(q.x - a.x, q.z - a.z) === k.settore && (k.fascia == null ? da(q) < INDICAZIONI.luogo : fascia(da(q)) === k.fascia)
    && E.every(e => e.vale(carta, q)));
  if (k.ordine == null) return lista;
  const ord = lista.sort((p, q) => da(p) - da(q));
  return ord[k.ordine - 1] ? [ord[k.ordine - 1]] : [];
}
