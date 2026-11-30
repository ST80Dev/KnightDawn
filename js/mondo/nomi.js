// Knight Dawn — nomi dei luoghi del mondo inventato (docs/GDD.md §2 «Culture e nomi»): registro anglo-fantasy, varianti
// di nomi secondari, con le sfumature delle aree culturali legate al clima (nord aspro e nordico, centro cavalleresco,
// sud più caldo e antico). Modulo ES senza grafica né DOM: gira nel Worker dopo i siti (generatore.js, lavoratore.js).
// Deterministico: stesso seme, stessi nomi. Nella modalità reale i luoghi veri hanno già il nome (Wikidata) e qui non
// si toccano; gli altri restano senza nome (un nome anglo-fantasy accanto a Gradara stonerebbe).

import { derivaSeme } from './rumore.js';
import { climaDelLuogo } from './siti.js';

// Pezzi dei nomi per area: inizio + fine (dal registro del GDD: Tarlow, Karstane, Mormount, Holmgard…).
const PEZZI = {
  freddo: {
    inizi: ['Karst', 'Holm', 'Wint', 'Frost', 'Grev', 'Torv', 'Hald', 'Skar', 'Ulf', 'Brann', 'Rhyg', 'Mor', 'Dun', 'Grim',
      'Starh', 'Ice', 'Wolf', 'Thorn', 'Har', 'Ingel', 'Ravn', 'Kel', 'Bjar', 'Eld'],
    fini: ['holm', 'gard', 'stead', 'mount', 'fell', 'wick', 'dale', 'hold', 'mere', 'by', 'stane', 'heim', 'vik', 'tor'],
  },
  temperato: {
    inizi: ['Tar', 'Ash', 'Bel', 'Ald', 'Elm', 'Raven', 'Hart', 'Lan', 'Dar', 'Wel', 'Bright', 'Oak', 'Fair', 'Mal', 'Cor',
      'Wil', 'Hol', 'Bren', 'Stan', 'Mere', 'Gold', 'Fen', 'Sel', 'Hal', 'Riv', 'Ced'],
    fini: ['low', 'ford', 'bridge', 'ton', 'field', 'wood', 'brook', 'gate', 'haven', 'crest', 'ridge', 'well', 'mont',
      'bury', 'ley', 'den', 'march', 'water'],
  },
  caldo: {
    inizi: ['Sun', 'Dor', 'Ar', 'Myr', 'Sal', 'Ves', 'Zar', 'Tir', 'Cal', 'Ner', 'Sol', 'Am', 'Ost', 'Kar', 'Pel', 'Iss',
      'Ser', 'Vel', 'Har', 'Ul'],
    fini: ['spear', 'nor', 'ath', 'ira', 'ane', 'oss', 'mar', 'ell', 'ador', 'esh', 'ion', 'ara', 'un', 'eth'],
  },
};

/** Numero in [0, 1) dal seme e da due interi (hash su interi: uguale in ogni motore JS). */
function caso(seme, a, b) {
  let h = Math.imul(a ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b) ^ seme;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Un nome nuovo per l'area `clima`, diverso da quelli già usati (`usati`). */
function nomeNuovo(clima, seme, a, b, usati) {
  const P = PEZZI[clima] ?? PEZZI.temperato;
  for (let t = 0; t < 40; t++) {
    const i = P.inizi[Math.floor(caso(seme, a + t * 7919, b) * P.inizi.length)];
    let f = P.fini[Math.floor(caso(seme ^ 0x5bd1e995, a, b + t * 104729) * P.fini.length)];
    // niente lettere doppie brutte all'attacco (Holm+mere → Holmere), niente nomi troppo lunghi
    if (i.at(-1) === f[0]) f = f.slice(1);
    const nome = i + f;
    if (nome.length > 11 || usati.has(nome)) continue;
    usati.add(nome);
    return nome;
  }
  return null;
}

/**
 * Nomi dei luoghi della Carta (mondo inventato): rocche, città, monasteri, villaggi e rovine ricevono `nome` (il
 * toponimo) se non l'hanno già. Le frazioni e i siti minori restano senza: i cartelli indicano solo luoghi con un nome.
 * @returns {object} la Carta
 */
export function aggiungiNomi(carta) {
  if (carta.reale) return carta;
  const seme = derivaSeme(carta.seme, 2203), usati = new Set();
  for (const l of carta.luoghi ?? []) if (l.nome) usati.add(l.nome);
  for (const s of carta.siti ?? []) if (s.nome) usati.add(s.nome);
  for (const l of carta.luoghi ?? []) {
    if (l.nome) continue;
    l.nome = nomeNuovo(climaDelLuogo(carta, l.x, l.z), seme, Math.floor(l.x), Math.floor(l.z), usati) ?? undefined;
  }
  for (const s of carta.siti ?? []) {
    if (s.nome) continue;
    const nominato = (s.tipo === 'villaggio' && s.dimensione === 'villaggio') || s.tipo === 'rovina' || s.tipo === 'monastero';
    if (!nominato) continue;
    s.nome = nomeNuovo(climaDelLuogo(carta, s.x, s.z), seme ^ 0x3c6ef372, Math.floor(s.x), Math.floor(s.z), usati) ?? undefined;
  }
  return carta;
}

/** Nome del luogo come si scrive per intero (Carta, dialoghi): «Rocca di Karstane», «Karstane». */
export function nomeCompleto(l) {
  if (!l?.nome) return null;
  if (l.vero) return l.nome;                       // modalità reale: il nome vero è già completo
  const T = { rocca: 'Rocca di ', citta: '', monastero: 'Monastero di ', rovina: 'Rovine di ' };
  return (T[l.tipo] ?? '') + l.nome;
}

/** Nome breve per un cartello (toponimo, maiuscole). Nei nomi veri lunghi si tiene il comune o l'ultima parte. */
export function nomeCartello(l) {
  if (!l?.nome) return null;
  let n = l.nome;
  if (l.vero) {
    const di = n.lastIndexOf(' di ');
    if (n.length > 14 && di > 0) n = n.slice(di + 4);
    n = n.replace(/^(castello|rocca|forte|fortezza|monastero|abbazia|convento|santuario|eremo) (di |della |delle |del |dei |degli |dello |d')?/i, '');
    if (n.length > 16) n = n.split(' ').slice(-2).join(' ');
  }
  return n.toUpperCase();
}
