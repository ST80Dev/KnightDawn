// Knight Dawn — Casate, unioni e alleanze generate dal seme (G3 passo 1, docs/FACTIONS.md §1–§2, approvato dall'utente).
// Modulo ES senza grafica né DOM. Perimetro: casate (nome, blasone, signore, carattere, sede e vassalli, forza), unioni
// di casate sotto una casata capo, alleanze, relazioni (rivali o amiche), territorio per costo di viaggio (con terre di
// nessuno). Restano a G3: stendardi e colori sul cavaliere (passo 2), giuramento (passo 3), città e ordini (passo 4),
// colori sulla Carta (passo 5). Il mondo che si muove è G4.
//
// Le casate si ricavano dalla Carta già generata (carta.luoghi), quindi non cambiano le Carte (nessun
// VERSIONE_GENERATORE): una per rocca di classe «maggiore» o «casata»; se sono meno di FAZIONI.minimoCasate, le rocche
// minori più lontane dalle sedi diventano sedi anche loro. Ogni altra rocca minore è vassalla della sede più vicina.
// Città e monasteri restano fuori (comuni e ordini: passo 4).
// La casata della rocca di partenza ha il nome di `vegliaNomeCasata(seme)` (js/data/events_veglia.js): stessa lista,
// stesso indice, così il nome visto nella Veglia non cambia. Gli id (`casata.<id della sede>`) restano quelli
// dell'anticipo del 29/11: la reputazione salvata vale ancora.

import { reteViaggio, VIAGGIO_CARTA } from './viaggio.js';

export const NOMI_CASATE = [
  'Ashford', 'Blackmoor', 'Caswold', 'Daynor', 'Dustane', 'Fossway', 'Glovern', 'Hornwold', 'Karstane', 'Mallistor',
  'Manderlane', 'Mormount', 'Redwynne', 'Ryswold', 'Swanmere', 'Tarlow', 'Westerlyn', 'Whentmoor', 'Cargill', 'Strongharrow',
  'Morthane', 'Valdris', 'Amrothe', 'Lossarn', 'Eorling', 'Durenhall', 'Sommerlane', 'Torane', 'Holmgarde', 'Vancel',
];
export const CARATTERI = ['ambiziosa', 'prudente', 'pia', 'avida', 'crudele', 'onorevole'];
// Nomi propri dei signori (registro anglo-fantasy del GDD §2).
const NOMI_SIGNORI = [
  'Aldwin', 'Berold', 'Cedric', 'Dorian', 'Edmund', 'Falric', 'Godric', 'Harlan', 'Ivor', 'Jocelin', 'Kenric', 'Leofric',
  'Merek', 'Osric', 'Percival', 'Randall', 'Sigmund', 'Tristan', 'Ulric', 'Wystan', 'Alaric', 'Bertrand', 'Conrad',
  'Drogo', 'Everard', 'Gervase', 'Hamond', 'Lambert', 'Odo', 'Roderick', 'Theobald', 'Walter',
];
const NOMI_SIGNORE = ['Adela', 'Brunhild', 'Cecily', 'Edith', 'Isolde', 'Matilda', 'Rohesia', 'Sybil'];

// Blasoni: due smalti secondo la regola araldica (un metallo e un colore) e una figura. Le figure sono tracciati SVG
// in un riquadro 100×120 (lo scudo), usati dal diario (SVG) e dal passo 2 (Path2D su canvas, stesso testo).
export const SMALTI = {
  oro: '#d4a42a', argento: '#ece6d6',
  rosso: '#a3231a', azzurro: '#24539c', verde: '#2f6e34', nero: '#24201c', porpora: '#6a2c6e',
};
export const METALLI = ['oro', 'argento'];
export const COLORI = ['rosso', 'azzurro', 'verde', 'nero', 'porpora'];
export const SCUDO_SVG = 'M4 4 H96 V58 C96 88 74 106 50 116 C26 106 4 88 4 58 Z';
export const FIGURE = {
  // Pezze onorevoli
  palo: { nome: 'un palo', d: 'M36 0 H64 V120 H36 Z' },
  fascia: { nome: 'una fascia', d: 'M0 40 H100 V66 H0 Z' },
  banda: { nome: 'una banda', d: 'M0 14 L14 0 L100 86 L100 106 L86 120 L0 34 Z' },
  croce: { nome: 'una croce', d: 'M38 0 H62 V40 H100 V64 H62 V120 H38 V64 H0 V40 H38 Z' },
  decusse: { nome: 'una croce di Sant\'Andrea', d: 'M0 0 H16 L50 44 L84 0 H100 V14 L62 60 L100 106 V120 H84 L50 76 L16 120 H0 V106 L38 60 L0 14 Z' },
  scaglione: { nome: 'uno scaglione', d: 'M0 84 L50 34 L100 84 V110 L50 60 L0 110 Z' },
  capo: { nome: 'il capo', d: 'M0 0 H100 V36 H0 Z' },
  partito: { nome: 'partito', d: 'M50 0 H100 V120 H50 Z' },
  inquartato: { nome: 'inquartato', d: 'M50 0 H100 V58 H50 Z M0 58 H50 V120 H0 Z' },
  // Figure
  stella: { nome: 'una stella', d: 'M50 22 L59 48 L86 48 L64 64 L72 90 L50 74 L28 90 L36 64 L14 48 L41 48 Z' },
  torre: { nome: 'una torre', d: 'M30 30 H38 V38 H46 V30 H54 V38 H62 V30 H70 V48 H64 V92 H74 V100 H26 V92 H36 V48 H30 Z M46 72 V92 H54 V72 C54 66 46 66 46 72 Z' },
  luna: { nome: 'una luna crescente', d: 'M62 26 C38 30 28 54 36 74 C44 92 66 98 80 88 C60 90 46 76 46 58 C46 42 54 30 62 26 Z' },
  rombo: { nome: 'una losanga', d: 'M50 20 L76 60 L50 100 L24 60 Z' },
  anello: { nome: 'un anello', d: 'M50 34 A26 26 0 1 0 50.01 34 Z M50 46 A14 14 0 1 1 49.99 46 Z' },
  spada: { nome: 'una spada', d: 'M47 14 H53 V70 H66 V77 H53 V84 C58 86 58 94 50 96 C42 94 42 86 47 84 V77 H34 V70 H47 Z' },
  chiave: { nome: 'una chiave', d: 'M44 18 A12 12 0 1 1 56 18 V22 A12 12 0 0 1 56 40 V82 H66 V90 H56 V96 H66 V104 H44 Z M50 24 A5 5 0 1 0 50.01 24 Z' },
  // Animali (G3, buchi completati): sagome semplici, senza dettagli interni.
  leone: { nome: 'un leone rampante', d: 'M38 16 C46 14 54 20 54 28 C58 32 60 38 58 44 C62 50 63 56 63 62 C68 56 72 48 72 40 C72 34 78 30 86 34 C84 38 80 38 78 42 C78 54 74 66 66 74 C68 84 66 90 60 94 L66 104 L72 106 L72 110 L54 110 L52 100 C48 96 46 92 46 88 L38 92 L30 96 L24 92 L32 88 L40 82 C42 76 42 70 44 64 L34 60 L24 58 L20 52 L28 54 L36 54 L42 50 L32 44 L22 40 L18 34 L26 36 L36 40 L40 38 C34 38 28 34 28 30 L24 30 L28 26 L26 22 L32 22 C32 18 34 16 38 16 Z' },
  aquila: { nome: 'un\'aquila', d: 'M50 22 L45 26 L44 34 L38 40 L28 30 L14 24 L18 36 L10 40 L20 46 L12 54 L28 56 L40 58 L42 70 L34 84 L30 98 L40 90 L44 100 L50 92 L56 100 L60 90 L70 98 L66 84 L58 70 L60 58 L72 56 L88 54 L80 46 L90 40 L82 36 L86 24 L72 30 L62 40 L56 34 L55 26 Z' },
  cervo: { nome: 'una testa di cervo', d: 'M50 50 L44 46 L38 38 L36 28 L32 16 L30 26 L31 34 L24 28 L22 18 L19 28 L24 38 L16 36 L12 30 L13 38 L22 44 L34 48 L38 54 L30 54 L20 52 L26 60 L36 62 L38 74 L42 90 L46 98 L50 100 L54 98 L58 90 L62 74 L64 62 L74 60 L80 52 L70 54 L62 54 L66 48 L78 44 L87 38 L88 30 L84 36 L76 38 L81 28 L78 18 L76 28 L69 34 L70 26 L68 16 L64 28 L62 38 L56 46 Z' },
  giglio: { nome: 'un giglio', d: 'M50 16 C58 30 60 44 54 58 H70 C68 46 74 36 86 38 C80 46 80 56 72 64 H58 V70 H66 V76 H58 C58 86 62 94 68 98 H32 C38 94 42 86 42 76 H34 V70 H42 V64 H28 C20 56 20 46 14 38 C26 36 32 46 30 58 H46 C40 44 42 30 50 16 Z' },
};
// Figure piene (stella, torre…) vanno con il campo in un colore e la figura nel metallo o viceversa; le partizioni
// (partito, inquartato) usano gli stessi due smalti.
const NOMI_FIGURE = Object.keys(FIGURE);

// Ordini religiosi (G3 passo 4): i monasteri della Carta, raggruppati in 1–2 ordini.
const NOMI_ORDINI = ['Ordine del Cervo', 'Confraternita della Cenere', 'Ordine della Spina', 'Fratelli della Lanterna',
  'Ordine del Giglio Bianco', 'Confraternita della Croce Grigia'];

export const TIPI_UNIONE = {
  regno: { nome: 'Regno', titolo: 're' },
  ducato: { nome: 'Ducato', titolo: 'duca' },
  lega: { nome: 'Lega', titolo: 'capo della lega' },
};

export const FAZIONI = {
  // Raggio d'influenza per classe della rocca, in metri «di viaggio» (il costo del percorso sulla Carta: strade ×1,
  // fuori strada secondo il bioma, guadi e salita in più; js/mondo/viaggio.js). Oltre, terra di nessuno.
  raggio: { maggiore: 36000, casata: 27000, minore: 15000 },
  salita: 6.7,             // m di strada per metro di salita (VIAGGIO.METRI_PER_METRO_SALITA in config.js)
  minimoCasate: 10,        // sotto, le rocche minori più isolate diventano sedi [proposta, 30/11/2026]
  vicine: 38000,           // m fra due sedi: entro, le casate hanno una relazione (rivali o amiche)
  quotaRivali: 0.5,        // frazione delle coppie vicine che sono rivali (almeno una rivale per casata, se ha vicine)
  // Unioni (docs/FACTIONS.md §1: 2–4 per mondo, circa un terzo delle casate indipendenti)
  unioni: { ogniCasate: 5, min: 2, max: 4, membriMax: 4, quotaInUnione: 0.66, distanzaCapi: 36000, raggio: 42000 },
  // Alleanze fra casate indipendenti e unioni (2–4, anche fra unioni diverse, mai fra rivali)
  alleanze: { ogniCasate: 5, min: 2, max: 4, raggio: 60000, perParte: 2 },
};

// Numero pseudocasuale stabile da una stringa (FNV-1a → [0, 1)).
function caso(chiave) {
  let h = 2166136261;
  for (let i = 0; i < chiave.length; i++) { h ^= chiave.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000003) / 1000003;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pesca = (lista, chiave) => lista[Math.floor(caso(chiave) * lista.length)];

/** Il blasone in SVG (stringa), per il diario. `px` è la larghezza. */
export function blasoneSVG(b, px = 30) {
  if (!b) return '';
  const f = FIGURE[b.figura];
  return `<svg class="blasone" viewBox="0 0 100 120" width="${px}" height="${px * 1.2}" aria-hidden="true">`
    + `<clipPath id="bl-${b.chiave}"><path d="${SCUDO_SVG}"/></clipPath>`
    + `<g clip-path="url(#bl-${b.chiave})"><path d="${SCUDO_SVG}" fill="${SMALTI[b.campo]}"/>`
    + `${f ? `<path d="${f.d}" fill="${SMALTI[b.pezza]}" fill-rule="evenodd"/>` : ''}</g>`
    + `<path d="${SCUDO_SVG}" fill="none" stroke="#3a2610" stroke-width="4"/></svg>`;
}
/** Il blasone a parole: «d'azzurro, una torre d'oro». */
export function blasonaturaDi(b) {
  if (!b) return '';
  const di = (s) => (/^[aeiou]/.test(s) ? `d'${s}` : `di ${s}`);
  const f = FIGURE[b.figura];
  if (b.figura === 'partito' || b.figura === 'inquartato') return `${b.figura} ${di(b.campo)} e ${di(b.pezza)}`;
  return `${di(b.campo)}, ${f.nome} ${di(b.pezza)}`;
}

/**
 * Stemmi proposti al cavaliere di ventura all'investitura (G3 passo 2, deciso dall'utente il 30/11/2026: si sceglie fra
 * 3). Diversi fra loro e da quelli delle casate (`usati`: chiavi `campo-pezza-figura`). Stabili per `chiave` (seme e
 * nome del cavaliere): lo stesso cavaliere riceve sempre le stesse proposte.
 */
export function stemmiDiVentura(chiave, usati = new Set(), n = 3) {
  const out = [], visti = new Set(usati);
  for (let t = 0; out.length < n && t < 400; t++) {
    const metallo = pesca(METALLI, `${chiave}:v-metallo:${t}`), colore = pesca(COLORI, `${chiave}:v-colore:${t}`);
    const figura = pesca(NOMI_FIGURE, `${chiave}:v-figura:${t}`);
    const suMetallo = caso(`${chiave}:v-campo:${t}`) < 0.4;
    const b = { campo: suMetallo ? metallo : colore, pezza: suMetallo ? colore : metallo, figura };
    b.chiave = `${b.campo}-${b.pezza}-${b.figura}`;
    // Tre proposte che si distinguono a colpo d'occhio: figure e campi diversi.
    if (visti.has(b.chiave) || out.some((o) => o.figura === b.figura || o.campo === b.campo)) continue;
    visti.add(b.chiave);
    out.push(b);
  }
  return out;
}

/**
 * Casate della Carta. Ritorna {
 *   casate: [{ id, nome, carattere, sede, rocche: [idLuogo], x, z, classe, partenza, forza, blasone, signore, unione }],
 *   unioni: [{ id, nome, tipo, capo, membri: [idCasata], x, z }], alleanze: [{ id, a, b }] (a, b: id di casata o unione),
 *   perId, relazione(a, b) → −1 rivali | 0 | +1 amiche (stessa unione e alleate comprese), rapporto(a, b) → testo|null,
 *   rivali(id), alleati(id) → [id casata], unioneDi(id) → unione|null, casataDi(x, z) → casata|null, perLuogo(idLuogo) }.
 */
export function generaCasate(carta) {
  const seme = carta.seme ?? 0;
  const rocche = (carta.luoghi ?? []).filter((l) => l.tipo === 'rocca');
  const sedi = rocche.filter((l) => l.classe === 'maggiore' || l.classe === 'casata');
  const partenza = rocche.find((l) => l.partenza);
  const vicina = (l, tra) => tra.reduce((m, s) => (dist(s, l) < dist(m, l) ? s : m), tra[0]);
  // La sede della partenza: lei stessa, o la sede più vicina se la partenza fosse una rocca minore.
  const sedePartenza = partenza ? (sedi.includes(partenza) ? partenza : sedi.length ? vicina(partenza, sedi) : null) : null;
  // Poche sedi: le rocche minori più lontane da ogni sede diventano sedi (in coda, così i nomi delle altre non cambiano).
  const promosse = [];
  while (sedi.length + promosse.length < FAZIONI.minimoCasate) {
    const tutte = [...sedi, ...promosse];
    const cand = rocche.filter((r) => !tutte.includes(r) && r !== partenza);
    if (!cand.length) break;
    promosse.push(tutte.length ? cand.reduce((m, r) => (dist(vicina(r, tutte), r) > dist(vicina(m, tutte), m) ? r : m)) : cand[0]);
  }
  // Nomi: la sede della partenza prende quello di vegliaNomeCasata, le altre i restanti in un ordine dal seme.
  const iPartenza = Math.abs(Math.floor(seme)) % NOMI_CASATE.length;
  const liberi = NOMI_CASATE.map((n, i) => i).filter((i) => i !== iPartenza)
    .sort((a, b) => caso(`${seme}:nome:${a}`) - caso(`${seme}:nome:${b}`));
  const casate = [...sedi, ...promosse].map((s) => ({
    id: `casata.${s.id}`,
    nome: 'Casata ' + NOMI_CASATE[s === sedePartenza ? iPartenza : liberi.shift() ?? iPartenza],
    carattere: CARATTERI[Math.floor(caso(`${seme}:carattere:${s.id}`) * CARATTERI.length)],
    sede: s.id, nomeSede: s.nome ?? null, rocche: [s.id], x: s.x, z: s.z, classe: s.classe, partenza: s === sedePartenza,
    unione: null,
  }));
  const diSede = new Map(casate.map((c) => [c.sede, c]));
  const perLuogo = new Map(casate.map((c) => [c.sede, c]));
  const sediTutte = [...sedi, ...promosse];
  for (const r of rocche) {
    if (perLuogo.has(r.id) || !sediTutte.length) continue;
    const c = diSede.get(vicina(r, sediTutte).id);
    c.rocche.push(r.id);
    perLuogo.set(r.id, c);
  }
  for (const c of casate) c.forza = (c.classe === 'maggiore' ? 3 : c.classe === 'casata' ? 2 : 1) + c.rocche.length - 1;
  const perId = new Map(casate.map((c) => [c.id, c]));

  // Relazioni fra sedi vicine: una parte rivali, il resto amiche (prima delle unioni, che le correggono).
  const rel = new Map();
  const chiave = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const coppie = [];
  for (let i = 0; i < casate.length; i++) for (let j = i + 1; j < casate.length; j++) {
    const a = casate[i], b = casate[j], d = dist(a, b);
    if (d < FAZIONI.vicine) coppie.push({ a, b, d, r: caso(`${seme}:rel:${a.id}:${b.id}`) });
  }
  for (const p of coppie) rel.set(chiave(p.a.id, p.b.id), p.r < FAZIONI.quotaRivali ? -1 : 1);

  // Unioni: capi fra le casate più forti (sedi maggiori prima), lontani fra loro; poi le casate vicine che non sono
  // rivali del capo, fino a 4 membri per unione e a circa due terzi delle casate in tutto.
  const U = FAZIONI.unioni, n = casate.length;
  const nUnioni = Math.max(U.min, Math.min(U.max, Math.round(n / U.ogniCasate)));
  const perForza = [...casate].sort((a, b) => (b.classe === 'maggiore') - (a.classe === 'maggiore') || b.forza - a.forza
    || caso(`${seme}:capo:${a.id}`) - caso(`${seme}:capo:${b.id}`));
  const capi = [];
  for (const minimo of [U.distanzaCapi, U.distanzaCapi * 0.6, 0]) {
    for (const c of perForza) {
      if (capi.length >= nUnioni) break;
      if (!capi.includes(c) && capi.every((k) => dist(k, c) >= minimo)) capi.push(c);
    }
    if (capi.length >= nUnioni) break;
  }
  const unioni = capi.map((c) => ({ id: `unione.${c.sede}`, capo: c.id, membri: [c.id], x: c.x, z: c.z }));
  const unioneDiCapo = new Map(unioni.map((u) => [u.capo, u]));
  const inUnioneMax = Math.max(unioni.length * 2, Math.round(n * U.quotaInUnione));
  let inUnione = unioni.length;
  const candidati = casate.filter((c) => !unioneDiCapo.has(c.id))
    .map((c) => ({ c, u: unioni.reduce((m, u) => (dist(u, c) < dist(m, c) ? u : m), unioni[0]) }))
    .sort((p, q) => dist(p.u, p.c) - dist(q.u, q.c));
  // Prima un secondo membro per ogni unione (ogni unione ha almeno due casate), poi gli altri per vicinanza.
  for (const u of unioni) {
    const libera = casate.filter((c) => !c.unione && !unioneDiCapo.has(c.id) && rel.get(chiave(c.id, u.capo)) !== -1)
      .sort((a, b) => dist(a, u) - dist(b, u))[0];
    if (libera) { libera.unione = u.id; u.membri.push(libera.id); inUnione++; }
  }
  for (const { c } of candidati) {
    if (c.unione || inUnione >= inUnioneMax) continue;
    const u = unioni.filter((v) => v.membri.length < U.membriMax && dist(v, c) <= U.raggio
      && rel.get(chiave(c.id, v.capo)) !== -1).sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (u) { c.unione = u.id; u.membri.push(c.id); inUnione++; }
  }
  for (const u of unioni) perId.get(u.capo).unione = u.id;
  // Tipo e nome: la più grande è un regno (se il capo è una sede maggiore), le altre ducati; capo non maggiore: lega.
  const perGrandezza = [...unioni].sort((a, b) => b.membri.length - a.membri.length
    || perId.get(b.capo).forza - perId.get(a.capo).forza);
  perGrandezza.forEach((u, i) => {
    const capo = perId.get(u.capo);
    u.tipo = capo.classe !== 'maggiore' ? 'lega' : i === 0 ? 'regno' : 'ducato';
    const nomeCapo = capo.nome.replace(/^Casata /, '');
    u.nome = `${TIPI_UNIONE[u.tipo].nome} di ${capo.nomeSede ?? nomeCapo}`;
  });
  const unionePerId = new Map(unioni.map((u) => [u.id, u]));
  const stessaUnione = (a, b) => { const ua = perId.get(a)?.unione; return !!ua && ua === perId.get(b)?.unione; };
  // Nella stessa unione non si è rivali.
  for (const u of unioni) for (const a of u.membri) for (const b of u.membri) if (a < b) rel.set(chiave(a, b), 1);

  // Alleanze: fra «parti» (unioni e casate indipendenti) vicine e senza rivalità fra i loro membri.
  const A = FAZIONI.alleanze;
  const parti = [...unioni.map((u) => ({ id: u.id, membri: u.membri })),
    ...casate.filter((c) => !c.unione).map((c) => ({ id: c.id, membri: [c.id] }))];
  const nAlleanze = Math.max(A.min, Math.min(A.max, Math.round(n / A.ogniCasate)));
  const candAll = [];
  for (let i = 0; i < parti.length; i++) for (let j = i + 1; j < parti.length; j++) {
    const p = parti[i], q = parti[j];
    let dMin = Infinity, rivali = false;
    for (const a of p.membri) for (const b of q.membri) {
      dMin = Math.min(dMin, dist(perId.get(a), perId.get(b)));
      if (rel.get(chiave(a, b)) === -1) rivali = true;
    }
    if (!rivali && dMin <= A.raggio) candAll.push({ p, q, r: caso(`${seme}:alleanza:${p.id}:${q.id}`) });
  }
  candAll.sort((x, y) => x.r - y.r);
  const alleanze = [], perParte = new Map();
  for (const { p, q } of candAll) {
    if (alleanze.length >= nAlleanze) break;
    if ((perParte.get(p.id) ?? 0) >= A.perParte || (perParte.get(q.id) ?? 0) >= A.perParte) continue;
    alleanze.push({ id: `alleanza.${alleanze.length}`, a: p.id, b: q.id, membriA: p.membri, membriB: q.membri });
    perParte.set(p.id, (perParte.get(p.id) ?? 0) + 1); perParte.set(q.id, (perParte.get(q.id) ?? 0) + 1);
  }
  const alleate = new Set();
  for (const al of alleanze) for (const a of al.membriA) for (const b of al.membriB) { alleate.add(chiave(a, b)); rel.set(chiave(a, b), 1); }
  for (const al of alleanze) { delete al.membriA; delete al.membriB; }

  // Ogni casata con vicine fuori dalla sua unione e dalle sue alleanze ne ha almeno una rivale.
  for (const c of casate) {
    const mie = coppie.filter((p) => (p.a === c || p.b === c));
    if (!mie.length || mie.some((p) => rel.get(chiave(p.a.id, p.b.id)) === -1)) continue;
    const libere = mie.filter((p) => !stessaUnione(p.a.id, p.b.id) && !alleate.has(chiave(p.a.id, p.b.id)));
    if (libere.length) { const p = libere.reduce((m, q) => (q.d < m.d ? q : m)); rel.set(chiave(p.a.id, p.b.id), -1); }
  }

  // Blasoni: uno diverso per casata; le casate vicine non hanno lo stesso campo, se si può.
  const usati = new Set();
  for (const c of casate) {
    const vicinoCampo = new Set(coppie.filter((p) => p.a === c || p.b === c).map((p) => (p.a === c ? p.b : p.a).blasone?.campo).filter(Boolean));
    let b = null;
    for (let t = 0; t < 60 && !b; t++) {
      const metallo = pesca(METALLI, `${seme}:metallo:${c.id}:${t}`), colore = pesca(COLORI, `${seme}:colore:${c.id}:${t}`);
      const figura = pesca(NOMI_FIGURE, `${seme}:figura:${c.id}:${t}`);
      const suMetallo = caso(`${seme}:campo:${c.id}:${t}`) < 0.4;
      const campo = suMetallo ? metallo : colore, pezza = suMetallo ? colore : metallo;
      const k = `${campo}-${pezza}-${figura}`;
      if (usati.has(k) || (t < 40 && vicinoCampo.has(campo))) continue;
      b = { campo, pezza, figura, chiave: k };
    }
    if (!b) b = { campo: 'rosso', pezza: 'oro', figura: NOMI_FIGURE[casate.indexOf(c) % NOMI_FIGURE.length] };
    b.chiave = `${b.campo}-${b.pezza}-${b.figura}`;
    usati.add(b.chiave);
    c.blasone = b;
  }
  // Città libere e ordini religiosi (G3 passo 4, docs/FACTIONS.md §1): fazioni senza territorio, con stemma e stima.
  // Ogni città è un comune; con la casata nelle cui terre sta è in rivalità o in buoni rapporti (metà e metà). I
  // monasteri formano 1 ordine (fino a 4) o 2 (divisi lungo l'asse più lungo della Carta).
  const nuovoBlasone = (chiave) => {
    for (let t = 0; t < 200; t++) {
      const metallo = pesca(METALLI, `${seme}:${chiave}:m:${t}`), colore = pesca(COLORI, `${seme}:${chiave}:c:${t}`);
      const figura = pesca(NOMI_FIGURE, `${seme}:${chiave}:f:${t}`);
      const suMetallo = caso(`${seme}:${chiave}:s:${t}`) < 0.5;
      const b = { campo: suMetallo ? metallo : colore, pezza: suMetallo ? colore : metallo, figura };
      b.chiave = `${b.campo}-${b.pezza}-${b.figura}`;
      if (!usati.has(b.chiave)) { usati.add(b.chiave); return b; }
    }
    return { campo: 'argento', pezza: 'rosso', figura: 'croce', chiave: 'argento-rosso-croce' };
  };
  const citta = (carta.luoghi ?? []).filter((l) => l.tipo === 'citta').map((l) => ({
    id: `citta.${l.id}`, tipo: 'citta', nome: `Comune di ${l.nome ?? 'città ' + (l.id + 1)}`, luogo: l.id, nomeSede: l.nome ?? null,
    x: l.x, z: l.z, blasone: nuovoBlasone(`citta:${l.id}`), casata: null, rivale: false,
  }));
  const monasteri = (carta.luoghi ?? []).filter((l) => l.tipo === 'monastero');
  const ordini = [];
  if (monasteri.length) {
    const largo = Math.max(...monasteri.map((m) => m.x)) - Math.min(...monasteri.map((m) => m.x));
    const alto = Math.max(...monasteri.map((m) => m.z)) - Math.min(...monasteri.map((m) => m.z));
    const ord = [...monasteri].sort((a, b) => (largo >= alto ? a.x - b.x : a.z - b.z));
    const gruppi = monasteri.length > 4 ? [ord.slice(0, Math.ceil(ord.length / 2)), ord.slice(Math.ceil(ord.length / 2))] : [ord];
    const nomi = NOMI_ORDINI.map((n, i) => i).sort((a, b) => caso(`${seme}:ordine:${a}`) - caso(`${seme}:ordine:${b}`));
    gruppi.forEach((g, i) => ordini.push({
      id: `ordine.${i}`, tipo: 'ordine', nome: NOMI_ORDINI[nomi[i]], monasteri: g.map((m) => m.id),
      nomiMonasteri: g.map((m) => m.nome).filter(Boolean), x: g[0].x, z: g[0].z, blasone: nuovoBlasone(`ordine:${i}`),
    }));
  }
  const ordineDiLuogo = new Map(ordini.flatMap((o) => o.monasteri.map((id) => [id, o])));
  const cittaDiLuogo = new Map(citta.map((c) => [c.luogo, c]));
  const altrePerId = new Map([...citta, ...ordini].map((x) => [x.id, x]));

  // Signori: nome proprio dal seme; il titolo dice il rango (re, duca, capo della lega, signore).
  for (const c of casate) {
    const donna = caso(`${seme}:donna:${c.id}`) < 0.15;
    const proprio = pesca(donna ? NOMI_SIGNORE : NOMI_SIGNORI, `${seme}:signore:${c.id}`);
    const u = unioni.find((x) => x.capo === c.id);
    const titolo = u ? (u.tipo === 'regno' ? (donna ? 'regina' : 're') : u.tipo === 'ducato' ? (donna ? 'duchessa' : 'duca')
      : (donna ? 'signora' : 'signore')) : (donna ? 'signora' : 'signore');
    c.signore = { nome: proprio, titolo, donna };
  }

  const relazione = (a, b) => (a === b ? 1 : rel.get(chiave(a, b)) ?? 0);
  const rivali = (id) => casate.filter((c) => relazione(id, c.id) === -1).map((c) => c.id);
  const alleati = (id) => casate.filter((c) => c.id !== id && alleate.has(chiave(id, c.id))).map((c) => c.id);
  const rapporto = (a, b) => (a === b ? null : stessaUnione(a, b) ? 'stessa unione' : alleate.has(chiave(a, b)) ? 'alleate'
    : relazione(a, b) === -1 ? 'rivali' : relazione(a, b) === 1 ? 'in buoni rapporti' : null);

  // Territorio: costo di viaggio da ogni rocca (sede o vassalla), diviso per il raggio della sua classe; la cella va a
  // chi ha il valore minore, se sotto 1. Mare e laghi restano fuori.
  const { cols, rows, cella } = carta;
  const proprietario = new Int16Array(cols * rows).fill(-1);
  if (cols && rows && carta.mare) {
    const migliore = new Float32Array(cols * rows).fill(1);
    const rete = reteViaggio(carta);
    const indice = new Map(casate.map((c, i) => [c.id, i]));
    for (const r of rocche) {
      const c = perLuogo.get(r.id);
      if (!c) continue;
      const R = FAZIONI.raggio[r.classe] ?? FAZIONI.raggio.minore;
      espandi(carta, rete, r, R, indice.get(c.id), migliore, proprietario);
    }
  }
  for (const c of citta) {
    const cc = Math.floor(c.x / cella), rr = Math.floor(c.z / cella);
    const i = cols && cc >= 0 && rr >= 0 && cc < cols && rr < rows ? proprietario[rr * cols + cc] : -1;
    if (i < 0) continue;
    c.casata = casate[i].id;
    c.rivale = caso(`${seme}:comune:${c.id}`) < 0.5;
  }
  /** Una città è nemica di una casata se è in rivalità con lei o con la sua unione. */
  const cittaNemica = (idCitta, idCasata) => {
    const c = altrePerId.get(idCitta);
    if (!c || c.tipo !== 'citta' || !c.rivale || !c.casata || !idCasata) return false;
    return c.casata === idCasata || (!!perId.get(idCasata)?.unione && perId.get(idCasata).unione === perId.get(c.casata)?.unione);
  };
  function casataDi(x, z) {
    const cc = Math.floor(x / cella), rr = Math.floor(z / cella);
    if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) return null;
    const i = proprietario[rr * cols + cc];
    return i >= 0 ? casate[i] : null;
  }
  return {
    casate, unioni, alleanze, perId, relazione, rapporto, rivali, alleati, casataDi, territorio: proprietario,
    citta, ordini, altra: (id) => altrePerId.get(id) ?? null, cittaNemica,
    fazioneDiLuogo: (id) => cittaDiLuogo.get(id) ?? ordineDiLuogo.get(id) ?? null,
    unioneDi: (id) => unionePerId.get(perId.get(id)?.unione) ?? null, unione: (id) => unionePerId.get(id) ?? null,
    perLuogo: (id) => perLuogo.get(id) ?? null,
  };
}

const DIREZIONI = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Dijkstra dalla cella della rocca fino al raggio R (metri di viaggio); scrive le celle dove vince. */
function espandi(carta, rete, r, R, chi, migliore, proprietario) {
  const { cols, rows, cella, quota } = carta;
  const c0 = Math.min(cols - 1, Math.max(0, Math.floor(r.x / cella))), r0 = Math.min(rows - 1, Math.max(0, Math.floor(r.z / cella)));
  const k0 = r0 * cols + c0, n = cols * rows;
  const g = new Map([[k0, 0]]);
  const coda = [[0, k0]];          // piccola: il raggio tocca qualche migliaio di celle
  const togli = () => {
    let m = 0;
    for (let i = 1; i < coda.length; i++) if (coda[i][0] < coda[m][0]) m = i;
    const x = coda[m]; coda[m] = coda[coda.length - 1]; coda.pop(); return x;
  };
  const chiuse = new Set();
  while (coda.length) {
    const [d, k] = togli();
    if (chiuse.has(k)) continue;
    chiuse.add(k);
    const v = d / R;
    if (v < migliore[k]) { migliore[k] = v; proprietario[k] = chi; }
    const c = k % cols, rr = (k / cols) | 0;
    for (const [dc, dr] of DIREZIONI) {
      const cc = c + dc, r2 = rr + dr;
      if (cc < 0 || r2 < 0 || cc >= cols || r2 >= rows) continue;
      const j = r2 * cols + cc;
      if (chiuse.has(j) || rete.acqua[j]) continue;
      if (dc && dr && rete.acqua[rr * cols + cc] && rete.acqua[r2 * cols + c]) continue;
      const L = (dc && dr ? Math.SQRT2 : 1) * cella;
      const f = rete.passi.has(k * n + j) ? 1 : fattoreFuori(carta, j);
      const nd = d + L * f + Math.max(0, (quota?.[j] ?? 0) - (quota?.[k] ?? 0)) * FAZIONI.salita;
      if (nd >= R) continue;
      if (nd < (g.get(j) ?? Infinity)) { g.set(j, nd); coda.push([nd, j]); }
    }
  }
}
function fattoreFuori(carta, k) {
  const V = VIAGGIO_CARTA;
  let f = V.fuoriStrada[carta.bioma?.[k]] ?? V.sconfinato;
  if (carta.bacino && carta.bacino[k] >= carta.sogliaFiume) f += V.fiumeSenzaPonte;
  return f;
}

/** Controlli per la verifica in Node (tools/verifica_fazioni.js). */
export function verificaCasate(carta, f = generaCasate(carta)) {
  const errori = [];
  const nomi = new Set(f.casate.map((c) => c.nome));
  if (nomi.size !== f.casate.length) errori.push('nomi di casata ripetuti');
  if (new Set(f.casate.map((c) => c.blasone.chiave)).size !== f.casate.length) errori.push('blasoni ripetuti');
  if (!f.casate.some((c) => c.partenza)) errori.push('la rocca di partenza non ha una casata');
  const p = (carta.luoghi ?? []).find((l) => l.partenza);
  if (p && f.casataDi(p.x, p.z)?.partenza !== true) errori.push('il borgo di partenza non sta nel territorio della sua casata');
  const rocche = (carta.luoghi ?? []).filter((l) => l.tipo === 'rocca').length;
  if (f.casate.length < Math.min(FAZIONI.minimoCasate, rocche)) errori.push(`solo ${f.casate.length} casate`);
  if (f.unioni.length < FAZIONI.unioni.min) errori.push(`solo ${f.unioni.length} unioni`);
  for (const u of f.unioni) {
    if (u.membri.length < 2) errori.push(`${u.nome}: una casata sola`);
    for (const a of u.membri) for (const b of u.membri) if (a !== b && f.relazione(a, b) === -1) errori.push(`${u.nome}: rivali nella stessa unione`);
  }
  for (const al of f.alleanze) {
    const m = (id) => f.unione(id)?.membri ?? [id];
    for (const a of m(al.a)) for (const b of m(al.b)) if (f.relazione(a, b) === -1) errori.push(`alleanza fra rivali: ${a} ${b}`);
  }
  for (const c of f.casate) {
    let celle = 0;
    for (const i of f.territorio) if (i >= 0 && f.casate[i] === c) celle++;
    if (!celle) errori.push(`${c.nome} senza territorio`);
  }
  for (const l of (carta.luoghi ?? []).filter((x) => x.tipo === 'monastero')) {
    if (!f.fazioneDiLuogo(l.id)) errori.push(`monastero ${l.id} senza ordine`);
  }
  for (const l of (carta.luoghi ?? []).filter((x) => x.tipo === 'citta')) {
    if (!f.fazioneDiLuogo(l.id)) errori.push(`città ${l.id} senza comune`);
  }
  const tutti = [...f.casate, ...f.citta, ...f.ordini];
  if (new Set(tutti.map((x) => x.blasone.chiave)).size !== tutti.length) errori.push('stemmi ripetuti fra casate, città e ordini');
  if (new Set(tutti.map((x) => x.nome)).size !== tutti.length) errori.push('nomi ripetuti fra casate, città e ordini');
  let terra = 0, libere = 0;
  for (let i = 0; i < f.territorio.length; i++) {
    if (carta.mare?.[i] || (carta.acque && carta.acque[i] !== 0)) continue;
    terra++; if (f.territorio[i] < 0) libere++;
  }
  return {
    ok: !errori.length, errori, casate: f.casate.length, unioni: f.unioni.length, alleanze: f.alleanze.length,
    citta: f.citta.length, ordini: f.ordini.length,
    indipendenti: f.casate.filter((c) => !c.unione).length,
    rivalita: f.casate.reduce((n, c) => n + f.rivali(c.id).length, 0) / 2,
    terreDiNessuno: terra ? libere / terra : 0,
  };
}

// ─── Giuramento, congedo e tradimento (G3 passo 3, docs/FACTIONS.md §3) ─────────────────────────────────────────
// Regole pure (niente stato): main.js le applica a Knight. Numeri [proposta, DA BILANCIARE giocando].
export const GIURAMENTO = {
  provaGiorni: 25,          // un Diario di servizio prima dei vantaggi pieni (alloggio e cure gratis, paga)
  paga: 5,                  // oro a ogni Diario di servizio, dopo la prova
  pagaOgni: 25,             // giorni
  incostanzaGiorni: 300,    // una Luce: i giuramenti sciolti dentro questa finestra fanno la fama di incostante
  // Onore minimo per essere accettati, secondo il carattere della casata (le crudeli e le avide prendono chiunque).
  sogliaOnore: { onorevole: 1, pia: 0, prudente: 0, ambiziosa: -2, avida: -5, crudele: -5 },
  repMinima: -1,            // con stima più bassa la casata non ti riceve (una casata lasciata in pace sì: congedo −1)
  tradimento: { onore: -3, repTradita: -3, repAlleati: -2 },
  perdono: { onore: 3, rep: 3 },   // la casata tradita riprende solo chi ha Onore e stima presso di lei almeno così
  congedo: { rep: -1 },
};
/** Quanti giuramenti sciolti negli ultimi GIURAMENTO.incostanzaGiorni (la fama di incostante cresce da 2 in su). */
export function incostanza(sciolti = [], oggi = 0) {
  return sciolti.filter((s) => oggi - s.giorno < GIURAMENTO.incostanzaGiorni).length;
}
/** Giorni di prova per un nuovo giuramento: doppi per chi è incostante. */
export function giorniDiProva(sciolti = [], oggi = 0) {
  return GIURAMENTO.provaGiorni * (incostanza(sciolti, oggi) >= 2 ? 2 : 1);
}
/**
 * La casata `c` accetta il giuramento? → { ok, perche? }. `k`: { onore, rep (presso c), sciolti: [{ id, giorno,
 * tradimento }], oggi }. Chi l'ha tradita perdona solo un cavaliere di grande onore che ha riguadagnato la sua stima con
 * nuove gesta in suo favore (deciso dall'utente dopo il collaudo di G3: GIURAMENTO.perdono).
 */
export function puoGiurare(c, k) {
  if ((k.sciolti ?? []).some((s) => s.id === c.id && s.tradimento)) {
    const P = GIURAMENTO.perdono;
    if ((k.rep ?? 0) < P.rep) return { ok: false, perche: `non perdona chi l'ha tradita: servono nuove gesta in suo favore (stima almeno +${P.rep})` };
    if ((k.onore ?? 0) < P.onore) return { ok: false, perche: `non perdona chi l'ha tradita: serve un nome d'onore (Onore almeno +${P.onore})` };
  }
  if ((k.rep ?? 0) < GIURAMENTO.repMinima) return { ok: false, perche: 'diffida troppo di te' };
  const soglia = (GIURAMENTO.sogliaOnore[c.carattere] ?? 0) + Math.max(0, incostanza(k.sciolti, k.oggi) - 1);
  if ((k.onore ?? 0) < soglia) return { ok: false, perche: `chiede più onore (almeno ${soglia > 0 ? '+' : ''}${soglia})` };
  return { ok: true };
}
/**
 * Rischio in terra nemica (G3 passo 3, deciso dall'utente il 30/11/2026). `qui`: casata del territorio o null;
 * `signore`: id della casata giurata o null; `insegne`: se il cavaliere porta i colori; `rep`: stima presso `qui`.
 * → { nemica, moltiplicatore (per gli incontri ostili: pattuglie, cavalieri che sfidano), porteChiuse,
 *     riconoscimento (probabilità di essere riconosciuti senza insegne, a ogni ingresso in un borgo) }.
 * Di ventura (deciso dall'utente dopo il collaudo di G3): sono nemiche le rivali dei committenti degli incarichi aperti
 * (`committenti`: id delle casate), finché dura il contratto; il cavaliere porta il suo stemma, non i colori di chi lo paga:
 * porte aperte, rischio come senza insegne. → anche `committente`: l'id della casata di cui `qui` è rivale (o null).
 */
export const RISCHIO = { conInsegne: 3, senzaInsegne: 1.5, riconoscimento: 0.12, perStima: 0.06, massimo: 0.6 };
export function rischioTerra(f, qui, signore, insegne = true, rep = 0, committenti = []) {
  const ric = () => Math.min(RISCHIO.massimo, RISCHIO.riconoscimento + RISCHIO.perStima * Math.abs(rep));
  const nemica = !!(f && qui && signore && qui.id !== signore && f.relazione(signore, qui.id) === -1);
  if (!nemica) {
    const committente = !signore && f && qui ? committenti.find((id) => id !== qui.id && f.relazione(id, qui.id) === -1) ?? null : null;
    if (!committente) return { nemica: false, moltiplicatore: 1, porteChiuse: false, riconoscimento: 0, committente: null };
    return { nemica: true, moltiplicatore: RISCHIO.senzaInsegne, porteChiuse: false, riconoscimento: ric(), committente };
  }
  return {
    nemica: true,
    moltiplicatore: insegne ? RISCHIO.conInsegne : RISCHIO.senzaInsegne,
    porteChiuse: !!insegne,
    riconoscimento: insegne ? 1 : ric(),
    committente: null,
  };
}

// ─── Affiliazioni a città libere e ordini (G3 passo 4, deciso dall'utente il 30/11/2026) ─────────────────────────
// Insieme al giuramento: a un ordine sempre; a una città libera solo se non è nemica del proprio signore. Un ordine
// chiede Onore ≥ 0; entrambi una stima ≥ −1. Affiliati: letto e cure gratis nei loro luoghi (monasteri dell'ordine,
// palazzo e guaritore della città).
export const AFFILIAZIONE = { onoreOrdine: 0, repMinima: -1 };
/** `x`: città o ordine; `k`: { onore, rep, signore }; `f`: le fazioni (per cittaNemica). → { ok, perche? } */
export function puoAffiliarsi(x, k, f) {
  if ((k.rep ?? 0) < AFFILIAZIONE.repMinima) return { ok: false, perche: 'diffida troppo di te' };
  if (x.tipo === 'ordine' && (k.onore ?? 0) < AFFILIAZIONE.onoreOrdine) return { ok: false, perche: 'chiede un nome senza macchia (Onore almeno 0)' };
  if (x.tipo === 'citta' && k.signore && f?.cittaNemica(x.id, k.signore)) return { ok: false, perche: 'è nemica del tuo signore' };
  return { ok: true };
}
