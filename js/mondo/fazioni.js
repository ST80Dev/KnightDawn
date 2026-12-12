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
// Ogni casata si chiama dalla sua sede («Casata di Wintby», 07/12/2026); la Veglia legge il nome della casata di partenza
// da qui (main.js nomeCasata; `vegliaNomeCasata` resta solo per i mondi senza casate). Gli id (`casata.<id della
// sede>`) restano quelli dell'anticipo del 29/11: la reputazione salvata vale ancora.

import { reteViaggio, VIAGGIO_CARTA } from './viaggio.js';

export const NOMI_CASATE = [
  'Ashford', 'Blackmoor', 'Caswold', 'Daynor', 'Dustane', 'Fossway', 'Glovern', 'Hornwold', 'Karstane', 'Mallistor',
  'Manderlane', 'Mormount', 'Redwynne', 'Ryswold', 'Swanmere', 'Tarlow', 'Westerlyn', 'Whentmoor', 'Cargill', 'Strongharrow',
  'Morthane', 'Valdris', 'Amrothe', 'Lossarn', 'Eorling', 'Durenhall', 'Sommerlane', 'Torane', 'Holmgarde', 'Vancel',
];
export const CARATTERI = ['ambiziosa', 'prudente', 'pia', 'avida', 'crudele', 'onorevole'];
// Nomi propri dei signori (registro anglo-fantasy del GDD §2).
// Le persone di rilievo vive (signori ed eredi) hanno nomi tutti diversi nel mondo (07/12/2026, «Chi è chi»): liste
// lunghe, e nomeUnico salta quelli già portati.
export const NOMI_SIGNORI = [
  'Aldwin', 'Berold', 'Cedric', 'Dorian', 'Edmund', 'Falric', 'Godric', 'Harlan', 'Ivor', 'Jocelin', 'Kenric', 'Leofric',
  'Merek', 'Osric', 'Percival', 'Randall', 'Sigmund', 'Tristan', 'Ulric', 'Wystan', 'Alaric', 'Bertrand', 'Conrad',
  'Drogo', 'Everard', 'Gervase', 'Hamond', 'Lambert', 'Odo', 'Roderick', 'Theobald', 'Walter',
  'Anselm', 'Baldric', 'Cuthbert', 'Eustace', 'Fulbert', 'Gilbert', 'Hugo', 'Ingram', 'Lothar', 'Mauger', 'Norbert',
  'Oswin', 'Piers', 'Reynard', 'Simeon', 'Thurstan', 'Urien', 'Waleran', 'Aymer', 'Brice', 'Corwen', 'Eadric',
  'Geoffrey', 'Humbert', 'Jorund', 'Mabon', 'Roland', 'Stephen', 'Tancred', 'Wulfric',
];
export const NOMI_SIGNORE = ['Adela', 'Brunhild', 'Cecily', 'Edith', 'Isolde', 'Matilda', 'Rohesia', 'Sybil',
  'Aveline', 'Beatrix', 'Clemence', 'Eleanor', 'Gisela', 'Hawise', 'Ida', 'Joanna', 'Lucia', 'Margery', 'Nesta', 'Oriel',
  'Petronel', 'Rosamund', 'Sabine', 'Theda', 'Ursula', 'Wenna', 'Agnes', 'Elfrida', 'Gunnora', 'Mirela'];
/**
 * Un nome dalla lista `nomi` scelto da `r` in [0, 1), che nessuno in `usati` porta già (lo aggiunge). Se la lista è
 * finita, il nome con un ordinale («Theobald II»).
 */
export function nomeUnico(nomi, r, usati) {
  const i0 = Math.floor(r * nomi.length);
  for (let k = 1; k < 10; k++) {
    for (let j = 0; j < nomi.length; j++) {
      const n = nomi[(i0 + j) % nomi.length] + (k === 1 ? '' : ` ${['', '', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][k]}`);
      if (!usati.has(n)) { usati.add(n); return n; }
    }
  }
  return nomi[i0];
}

// Blasoni: due smalti secondo la regola araldica (un metallo e un colore) e una figura. Le figure sono tracciati SVG
// in un riquadro 100×120 (lo scudo), usati dal diario (SVG) e dal passo 2 (Path2D su canvas, stesso testo).
export const SMALTI = {
  oro: '#d4a42a', argento: '#ece6d6',
  rosso: '#a3231a', azzurro: '#24539c', verde: '#2f6e34', nero: '#24201c', porpora: '#6a2c6e',
};
export const METALLI = ['oro', 'argento'];
export const COLORI = ['rosso', 'azzurro', 'verde', 'nero', 'porpora'];
export const SCUDO_SVG = 'M4 4 H96 V58 C96 88 74 106 50 116 C26 106 4 88 4 58 Z';
// ─── Figure araldiche (G3, richiesta dell'utente dopo il collaudo: stemmi più elaborati, figure riconoscibili con
// dettagli interni, simboli di ciò di cui vive la casata). Ogni figura sta in un riquadro 100×120 (lo scudo), centrata
// attorno a (50, 60); `d` è la sagoma piena (regola nonzero salvo `evenodd`), `det` i dettagli interni, dipinti nello
// smalto che sta sotto la figura (occhi, assi della nave, righe del libro…). `piccola`: leggibile anche ridotta (tre
// figure, capo, fra le pezze); `plur`: il nome al plurale per la blasonatura. Le sagome si costruiscono con poligoni
// (le curve sono campionate): orari = pieno, antiorari = vuoto.
const _r = (g) => (g * Math.PI) / 180;
const _forma = (p, buco = false) => [{ p, buco }];
const poli = (...xy) => { const p = []; for (let i = 0; i < xy.length; i += 2) p.push([xy[i], xy[i + 1]]); return _forma(p); };
const rett = (x, y, w, h) => poli(x, y, x + w, y, x + w, y + h, x, y + h);
const ellisse = (cx, cy, rx, ry, n = 30, a0 = 0, a1 = 360, rot = 0) => {
  const p = [], piena = a1 - a0 >= 360, k = piena ? n : n + 1, cr = Math.cos(_r(rot)), sr = Math.sin(_r(rot));
  for (let i = 0; i < k; i++) {
    const a = _r(a0 + ((a1 - a0) * i) / n), x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    p.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
  }
  return _forma(p);
};
const cerchio = (cx, cy, r) => ellisse(cx, cy, r, r, Math.max(16, Math.round(r * 2.4)));
/** Corona circolare o suo arco (gradi, 0 = destra, 90 = giù). */
const arco = (cx, cy, r1, r2, a0, a1, n = 24) => {
  const est = [], int = [];
  for (let i = 0; i <= n; i++) {
    const a = _r(a0 + ((a1 - a0) * i) / n);
    est.push([cx + Math.cos(a) * r2, cy + Math.sin(a) * r2]);
    int.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]);
  }
  return a1 - a0 >= 360 ? [{ p: est.slice(0, -1), buco: false }, { p: int.slice(0, -1), buco: true }] : _forma([...est, ...int.reverse()]);
};
/** Mezza sagoma da sinistra (dall'alto al basso, estremi sull'asse x = 50), specchiata. */
const simm = (...xy) => {
  const s = []; for (let i = 0; i < xy.length; i += 2) s.push([xy[i], xy[i + 1]]);
  return _forma([...s, ...s.slice(1, -1).reverse().map(([x, y]) => [100 - x, y])]);
};
/** Un tubo lungo i punti, largo da w0 a w1. */
const tubo = (pts, w0, w1 = w0) => {
  const sx = [], dx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    const w = (w0 + ((w1 - w0) * i) / Math.max(1, pts.length - 1)) / 2;
    sx.push([pts[i][0] + nx * w, pts[i][1] + ny * w]); dx.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  return _forma([...sx, ...dx.reverse()]);
};
const linea = (x0, y0, x1, y1, w) => tubo([[x0, y0], [x1, y1]], w);
const vuoto = (f) => f.map((x) => ({ ...x, buco: !x.buco }));
const ruota = (f, g, cx = 50, cy = 60) => {
  const c = Math.cos(_r(g)), s = Math.sin(_r(g));
  return f.map((x) => ({ ...x, p: x.p.map(([px, py]) => [cx + (px - cx) * c - (py - cy) * s, cy + (px - cx) * s + (py - cy) * c]) }));
};
const specchia = (f) => f.map((x) => ({ ...x, p: x.p.map(([px, py]) => [100 - px, py]) }));
const _area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a; };
const _n = (v) => Math.round(v * 10) / 10;
/** Le forme in un tracciato SVG (orari i pieni, antiorari i vuoti). */
function tracciato(...gruppi) {
  return gruppi.flat().map(({ p, buco }) => {
    const q = (_area(p) > 0) !== buco ? p : [...p].reverse();
    return 'M' + q.map(([x, y]) => `${_n(x)} ${_n(y)}`).join(' L') + ' Z';
  }).join(' ');
}
const fig = (nome, forme, det = null, altro = {}) => ({ nome, d: tracciato(forme), ...(det ? { det: tracciato(det) } : {}), ...altro });

const _spada = () => [...poli(47, 18, 50, 9, 53, 18, 53, 74, 47, 74), ...rett(35, 73, 30, 5.5), ...rett(47.8, 78, 4.4, 12), ...cerchio(50, 93, 4.4)];
const _freccia = () => [...rett(48.4, 22, 3.2, 70), ...poli(50, 8, 58, 26, 50, 22, 42, 26),
  ...poli(48.4, 78, 40, 72, 40, 86, 48.4, 92), ...poli(51.6, 78, 60, 72, 60, 86, 51.6, 92)];
const _martello = () => [...rett(35, 14, 30, 13), ...rett(47, 26, 6, 36)];
const _spighe = () => [-54, -32, -11, 11, 32, 54].flatMap((a) => ellisse(50 + Math.sin(_r(a)) * 25, 52 - Math.cos(_r(a)) * 26, 5.5, 12, 20, 0, 360, a));
const _raggi = (cx, cy, r0, lungo, corto, n) => Array.from({ length: n }, (_, i) => {
  const a = (360 / n) * i, l = i % 2 ? corto : lungo, m = 180 / n * 0.8;
  return poli(cx + Math.cos(_r(a - m)) * r0, cy + Math.sin(_r(a - m)) * r0, cx + Math.cos(_r(a)) * l, cy + Math.sin(_r(a)) * l,
    cx + Math.cos(_r(a + m)) * r0, cy + Math.sin(_r(a + m)) * r0);
}).flat();
const _serpe = () => {
  const pts = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([50 + 19 * Math.sin(t * Math.PI * 2.4 + 0.3), 30 + 72 * t]); }
  return pts;
};

export const FIGURE = {
  // Pezze onorevoli (anche disposizioni: fascia, scaglione, capo, bordura…; da sole solo negli stemmi di prima)
  palo: { nome: 'un palo', d: 'M36 0 H64 V120 H36 Z', pezza: true },
  fascia: { nome: 'una fascia', d: 'M0 40 H100 V66 H0 Z', pezza: true },
  banda: { nome: 'una banda', d: 'M0 14 L14 0 L100 86 L100 106 L86 120 L0 34 Z', pezza: true },
  croce: { nome: 'una croce', d: 'M38 0 H62 V40 H100 V64 H62 V120 H38 V64 H0 V40 H38 Z', pezza: true },
  decusse: { nome: 'una croce di Sant\'Andrea', d: 'M0 0 H16 L50 44 L84 0 H100 V14 L62 60 L100 106 V120 H84 L50 76 L16 120 H0 V106 L38 60 L0 14 Z', pezza: true },
  scaglione: { nome: 'uno scaglione', d: 'M0 84 L50 34 L100 84 V110 L50 60 L0 110 Z', pezza: true },
  capo: { nome: 'il capo', d: 'M0 0 H100 V36 H0 Z', pezza: true },
  partito: { nome: 'partito', d: 'M50 0 H100 V120 H50 Z', pezza: true },
  inquartato: { nome: 'inquartato', d: 'M50 0 H100 V58 H50 Z M0 58 H50 V120 H0 Z', pezza: true },
  // Figure di prima (tracciati scritti a mano, regola evenodd)
  stella: { nome: 'una stella', plur: 'tre stelle', piccola: true, evenodd: true, d: 'M50 22 L59 48 L86 48 L64 64 L72 90 L50 74 L28 90 L36 64 L14 48 L41 48 Z' },
  torre: { nome: 'una torre', plur: 'tre torri', piccola: true, evenodd: true, d: 'M30 30 H38 V38 H46 V30 H54 V38 H62 V30 H70 V48 H64 V92 H74 V100 H26 V92 H36 V48 H30 Z M46 72 V92 H54 V72 C54 66 46 66 46 72 Z' },
  luna: { nome: 'una luna crescente', plur: 'tre lune crescenti', piccola: true, evenodd: true, d: 'M62 26 C38 30 28 54 36 74 C44 92 66 98 80 88 C60 90 46 76 46 58 C46 42 54 30 62 26 Z' },
  rombo: { nome: 'una losanga', plur: 'tre losanghe', piccola: true, evenodd: true, d: 'M50 20 L76 60 L50 100 L24 60 Z' },
  anello: { nome: 'un anello', plur: 'tre anelli', piccola: true, evenodd: true, d: 'M50 34 A26 26 0 1 0 50.01 34 Z M50 46 A14 14 0 1 1 49.99 46 Z' },
  spada: { nome: 'una spada', sottile: true, evenodd: true, d: 'M47 14 H53 V70 H66 V77 H53 V84 C58 86 58 94 50 96 C42 94 42 86 47 84 V77 H34 V70 H47 Z' },
  chiave: { nome: 'una chiave', plur: 'tre chiavi', sottile: true, evenodd: true, d: 'M44 18 A12 12 0 1 1 56 18 V22 A12 12 0 0 1 56 40 V82 H66 V90 H56 V96 H66 V104 H44 Z M50 24 A5 5 0 1 0 50.01 24 Z' },
  giglio: { nome: 'un giglio', plur: 'tre gigli', piccola: true, evenodd: true, d: 'M50 16 C58 30 60 44 54 58 H70 C68 46 74 36 86 38 C80 46 80 56 72 64 H58 V70 H66 V76 H58 C58 86 62 94 68 98 H32 C38 94 42 86 42 76 H34 V70 H42 V64 H28 C20 56 20 46 14 38 C26 36 32 46 30 58 H46 C40 44 42 30 50 16 Z' },
  leone: { nome: 'un leone rampante', evenodd: true, d: 'M38 16 C46 14 54 20 54 28 C58 32 60 38 58 44 C62 50 63 56 63 62 C68 56 72 48 72 40 C72 34 78 30 86 34 C84 38 80 38 78 42 C78 54 74 66 66 74 C68 84 66 90 60 94 L66 104 L72 106 L72 110 L54 110 L52 100 C48 96 46 92 46 88 L38 92 L30 96 L24 92 L32 88 L40 82 C42 76 42 70 44 64 L34 60 L24 58 L20 52 L28 54 L36 54 L42 50 L32 44 L22 40 L18 34 L26 36 L36 40 L40 38 C34 38 28 34 28 30 L24 30 L28 26 L26 22 L32 22 C32 18 34 16 38 16 Z',
    det: tracciato(cerchio(36, 26, 1.8), linea(46, 30, 52, 40, 1.4), linea(48, 70, 56, 76, 1.4)) },
  aquila: { nome: 'un\'aquila', evenodd: true, d: 'M50 22 L45 26 L44 34 L38 40 L28 30 L14 24 L18 36 L10 40 L20 46 L12 54 L28 56 L40 58 L42 70 L34 84 L30 98 L40 90 L44 100 L50 92 L56 100 L60 90 L70 98 L66 84 L58 70 L60 58 L72 56 L88 54 L80 46 L90 40 L82 36 L86 24 L72 30 L62 40 L56 34 L55 26 Z',
    det: tracciato(cerchio(48, 28, 1.6), linea(30, 40, 40, 48, 1.3), linea(70, 40, 60, 48, 1.3), linea(24, 48, 38, 52, 1.3), linea(76, 48, 62, 52, 1.3)) },
  cervo: { nome: 'una testa di cervo', evenodd: true, d: 'M50 50 L44 46 L38 38 L36 28 L32 16 L30 26 L31 34 L24 28 L22 18 L19 28 L24 38 L16 36 L12 30 L13 38 L22 44 L34 48 L38 54 L30 54 L20 52 L26 60 L36 62 L38 74 L42 90 L46 98 L50 100 L54 98 L58 90 L62 74 L64 62 L74 60 L80 52 L70 54 L62 54 L66 48 L78 44 L87 38 L88 30 L84 36 L76 38 L81 28 L78 18 L76 28 L69 34 L70 26 L68 16 L64 28 L62 38 L56 46 Z',
    det: tracciato(ellisse(43, 70, 2.2, 3), ellisse(57, 70, 2.2, 3), ellisse(50, 94, 3, 2)) },
  // Mare
  ancora: fig('un\'ancora', [...cerchio(50, 20, 8.5), ...vuoto(cerchio(50, 20, 4.5)), ...rett(46.5, 27, 7, 62), ...rett(29, 32, 42, 6),
    ...arco(50, 62, 26, 33, 12, 168), ...poli(11, 73, 31, 72, 19, 57), ...poli(89, 73, 69, 72, 81, 57)], null, { plur: 'tre ancore' }),
  nave: fig('una nave', [...poli(8, 68, 92, 68, 80, 92, 20, 92), ...poli(8, 60, 24, 60, 24, 68, 8, 68), ...poli(76, 58, 92, 58, 92, 68, 76, 68),
    ...rett(48, 12, 4, 56), ...poli(26, 22, 74, 22, 79, 40, 75, 60, 25, 60, 21, 40), ...poli(52, 6, 68, 10, 52, 14)],
  [...rett(14, 75, 72, 2.4), ...rett(18, 83, 64, 2.4), ...rett(48.6, 22, 2.8, 38), ...rett(23, 39, 54, 2.2)]),
  pesce: fig('un pesce', [...ellisse(44, 60, 31, 14.5, 36), ...poli(70, 60, 92, 42, 86, 60, 92, 78), ...poli(32, 47, 50, 36, 60, 48),
    ...poli(38, 72, 48, 82, 54, 72)], [...cerchio(24, 56, 2.8), ...arco(25, 60, 10, 12.4, -55, 55), ...arco(48, 60, 5, 6.4, -60, 60), ...arco(58, 60, 5, 6.4, -60, 60)],
  { plur: 'tre pesci', piccola: true }),
  conchiglia: fig('una conchiglia', [..._forma([[50, 90], ...Array.from({ length: 29 }, (_, i) => {
    const a = _r(200 + (140 * i) / 28), r = i % 2 ? 41 : 44; return [50 + Math.cos(a) * r, 90 + Math.sin(a) * r];
  })]), ...poli(34, 82, 66, 82, 63, 98, 37, 98)],
  [210, 228, 246, 264, 282, 300, 318, 336].map((a) => linea(50 + Math.cos(_r(a - 6)) * 10, 90 + Math.sin(_r(a - 6)) * 10, 50 + Math.cos(_r(a - 6)) * 38, 90 + Math.sin(_r(a - 6)) * 38, 2.2)).flat(),
  { plur: 'tre conchiglie', piccola: true }),
  tridente: fig('un tridente', [...rett(47, 36, 6, 64), ...poli(24, 32, 76, 32, 70, 42, 30, 42), ...rett(25, 16, 6, 20), ...rett(47, 12, 6, 26),
    ...rett(69, 16, 6, 20), ...poli(22, 18, 28, 4, 34, 18), ...poli(44, 14, 50, 0, 56, 14), ...poli(66, 18, 72, 4, 78, 18), ...cerchio(50, 102, 4.5)], null, { sottile: true }),
  // Forgia e miniere
  martello: fig('un martello sull\'incudine', [...poli(20, 66, 82, 66, 82, 74, 70, 76, 62, 82, 62, 90, 72, 98, 28, 98, 38, 90, 38, 82, 30, 76, 20, 74),
    ...poli(20, 66, 6, 68, 20, 73), ...ruota(_martello(), -38, 50, 38)], [...rett(24, 68.6, 56, 1.8), ...rett(38, 89, 24, 1.8)]),
  monti: fig('un monte di tre cime', [...poli(8, 100, 26, 62, 34, 72, 50, 32, 66, 72, 74, 62, 92, 100)],
    [...poli(50, 32, 42, 48, 46, 46, 50, 52, 54, 46, 58, 48), ...poli(26, 62, 21, 72, 26, 70, 31, 69)], { plur: 'tre monti', piccola: true }),
  // Commerci e denaro
  bilancia: fig('una bilancia', [...rett(48, 20, 4, 70), ...poli(30, 98, 70, 98, 62, 88, 38, 88), ...cerchio(50, 18, 4.6), ...rett(14, 28, 72, 4.4),
    ...linea(17, 31, 8, 60, 1.6), ...linea(17, 31, 26, 60, 1.6), ...linea(83, 31, 74, 60, 1.6), ...linea(83, 31, 92, 60, 1.6),
    ...ellisse(17, 60, 12, 9, 16, 0, 180), ...ellisse(83, 60, 12, 9, 16, 0, 180)]),
  moneta: fig('un bisante', [...cerchio(50, 60, 30)], [...arco(50, 60, 22.5, 25.5, 0, 360), ...rett(47.5, 46, 5, 28), ...rett(36, 57.5, 28, 5)],
    { plur: 'tre bisanti', piccola: true }),
  borsa: fig('una borsa', [...ellisse(50, 74, 25, 23, 32), ...poli(40, 46, 60, 46, 58, 56, 42, 56), ...poli(34, 34, 43, 43, 50, 33, 57, 43, 66, 34, 63, 49, 37, 49)],
    [...rett(38, 50, 24, 3.2), ...arco(50, 78, 5, 7.6, 0, 360)], { plur: 'tre borse', piccola: true }),
  ruota: fig('una ruota', [...arco(50, 60, 24, 32, 0, 360), ...cerchio(50, 60, 7.5),
    ...[0, 45, 90, 135].flatMap((a) => linea(50 - Math.cos(_r(a)) * 27, 60 - Math.sin(_r(a)) * 27, 50 + Math.cos(_r(a)) * 27, 60 + Math.sin(_r(a)) * 27, 4.6))],
  [...cerchio(50, 60, 2.6)], { plur: 'tre ruote', piccola: true }),
  // Campi e vigne
  covone: fig('un covone', [...poli(42, 56, 58, 56, 70, 102, 30, 102), ..._spighe()],
    [...rett(35, 68, 30, 5), ...linea(46, 78, 39, 100, 1.4), ...linea(50, 78, 50, 100, 1.4), ...linea(54, 78, 61, 100, 1.4)],
    { plur: 'tre covoni', piccola: true }),
  uva: fig('un grappolo d\'uva', [[29.6, 46], [43.2, 46], [56.8, 46], [70.4, 46], [36.4, 58], [50, 58], [63.6, 58], [43.2, 70], [56.8, 70], [50, 82]]
    .flatMap(([x, y]) => cerchio(x, y + 4, 6.6)).concat(tubo([[50, 42], [51, 32], [54, 22]], 3.4, 2.4), poli(53, 30, 64, 16, 82, 20, 76, 34, 60, 36)),
  [...linea(57, 32, 76, 24, 1.3)], { plur: 'tre grappoli d\'uva', piccola: true }),
  // Boschi e caccia
  quercia: fig('una quercia', [...poli(44, 98, 56, 98, 56, 72, 62, 64, 53, 67, 50, 58, 47, 67, 38, 64, 44, 72), ...poli(34, 100, 66, 100, 60, 94, 40, 94),
    ...cerchio(50, 32, 17), ...cerchio(32, 44, 14), ...cerchio(68, 44, 14), ...cerchio(37, 58, 11), ...cerchio(63, 58, 11), ...cerchio(50, 50, 14)],
  [...ellisse(38, 40, 2.4, 3.2), ...ellisse(62, 40, 2.4, 3.2), ...ellisse(50, 28, 2.4, 3.2)]),
  abete: fig('un abete', [...rett(46, 82, 8, 18), ...simm(50, 8, 36, 30, 42, 30, 28, 52, 36, 52, 18, 82, 50, 82)], [...linea(50, 20, 50, 78, 1.4)],
    { plur: 'tre abeti', piccola: true }),
  corno: fig('un corno da caccia', [...tubo(Array.from({ length: 21 }, (_, i) => { const a = _r(170 - (155 * i) / 20); return [50 + Math.cos(a) * 24, 46 + Math.sin(a) * 24]; }), 5, 15),
    ...poli(64, 48, 84, 48, 92, 32, 56, 32), ...cerchio(25, 40, 4)],
  [...linea(33, 58, 38, 64, 2.2), ...linea(52, 63, 52, 73, 2.2), ...rett(62, 40, 24, 2.2)]),
  frecce: fig('due frecce in decusse', [...ruota(_freccia(), -33), ...ruota(_freccia(), 33)], null, { sottile: true }),
  // Armi
  spade: fig('due spade in decusse', [...ruota(_spada(), -35), ...ruota(_spada(), 35)], null, { sottile: true }),
  ascia: fig('una scure a due lame', [...rett(47, 16, 6, 86), ...poli(47, 30, 36, 22, 22, 20, 17, 40, 22, 60, 36, 58, 47, 50),
    ...poli(53, 30, 64, 22, 78, 20, 83, 40, 78, 60, 64, 58, 53, 50), ...poli(47, 17, 50, 6, 53, 17)], [...linea(23, 26, 21, 54, 1.5), ...linea(77, 26, 79, 54, 1.5)]),
  elmo: fig('un elmo', [..._forma([...ellisse(50, 50, 22, 28, 18, 180, 360)[0].p, [72, 92], [76, 96], [24, 96], [28, 92]]), ...poli(46, 23, 54, 23, 57, 12, 50, 8, 43, 12)],
    [...rett(30, 52, 40, 4.6), ...rett(48, 56.6, 4, 24), ...cerchio(40, 70, 1.8), ...cerchio(40, 78, 1.8), ...cerchio(60, 70, 1.8), ...cerchio(60, 78, 1.8)],
    { plur: 'tre elmi', piccola: true }),
  mazza: fig('una mazza ferrata', [...rett(47, 50, 6, 46), ...cerchio(50, 98, 4.6), ...cerchio(50, 36, 16), ..._raggi(50, 36, 14, 29, 29, 8)], [...arco(50, 36, 9, 11, 0, 360)], { sottile: true }),
  // Castelli e chiese
  castello: fig('un castello', [...rett(20, 60, 60, 38), ...rett(12, 42, 18, 56), ...rett(70, 42, 18, 56), ...rett(40, 26, 20, 40),
    ...[12, 18.5, 25].flatMap((x) => rett(x, 36, 5, 6)), ...[70, 76.5, 83].flatMap((x) => rett(x, 36, 5, 6)), ...[40, 47.5, 55].flatMap((x) => rett(x, 20, 5, 6))],
  [...poli(43, 98, 43, 82, 46, 76, 50, 74, 54, 76, 57, 82, 57, 98), ...rett(19, 52, 4, 8), ...rett(77, 52, 4, 8), ...rett(48, 34, 4, 8)], { plur: 'tre castelli', piccola: true }),
  calice: fig('un calice', [...ellisse(50, 34, 22, 30, 20, 0, 180), ...rett(47, 60, 6, 26), ...ellisse(50, 72, 7, 4), ...poli(30, 98, 70, 98, 62, 86, 38, 86), ...cerchio(50, 20, 9)],
    [...rett(29, 40, 42, 2.4), ...rett(48.8, 14, 2.4, 12), ...rett(44, 18.8, 12, 2.4)], { plur: 'tre calici', piccola: true }),
  libro: fig('un libro aperto', [...poli(12, 34, 48, 40, 48, 90, 12, 84), ...poli(52, 40, 88, 34, 88, 84, 52, 90), ...poli(10, 86, 48, 94, 52, 94, 90, 86, 90, 91, 52, 99, 48, 99, 10, 91)],
    [0, 1, 2, 3, 4].flatMap((i) => [...linea(17, 47 + i * 8, 43, 52 + i * 8, 1.6), ...linea(83, 47 + i * 8, 57, 52 + i * 8, 1.6)])),
  campana: fig('una campana', [...simm(50, 22, 42, 24, 36, 32, 34, 52, 30, 72, 20, 86, 20, 90, 50, 90), ...arco(50, 17, 3.2, 7, 0, 360), ...cerchio(50, 97, 6)],
    [...rett(24, 80, 52, 3), ...rett(32, 40, 36, 2.4)], { plur: 'tre campane', piccola: true }),
  sole: fig('un sole', [...cerchio(50, 60, 18), ..._raggi(50, 60, 19, 38, 30, 16)], [...arco(50, 60, 12, 14, 0, 360)], { plur: 'tre soli', piccola: true }),
  corona: fig('una corona', [...rett(20, 70, 60, 14), ...poli(20, 70, 18, 42, 31, 58, 40, 34, 50, 56, 60, 34, 69, 58, 82, 42, 80, 70),
    ...cerchio(18, 39, 4.4), ...cerchio(40, 31, 4.4), ...cerchio(60, 31, 4.4), ...cerchio(82, 39, 4.4)],
  [...poli(34, 73, 37.5, 77, 34, 81, 30.5, 77), ...poli(50, 73, 53.5, 77, 50, 81, 46.5, 77), ...poli(66, 73, 69.5, 77, 66, 81, 62.5, 77)],
  { plur: 'tre corone', piccola: true }),
  // Morte e minaccia
  teschio: fig('un teschio', [...ellisse(50, 50, 25, 25, 32), ...poli(35, 62, 65, 62, 62, 86, 38, 86)],
    [...ellisse(40, 54, 6.5, 7.5), ...ellisse(60, 54, 6.5, 7.5), ...poli(50, 62, 45, 71, 55, 71), ...rett(38, 74, 24, 1.6),
      ...[42, 47, 52, 57].flatMap((x) => rett(x, 74, 1.5, 11))], { plur: 'tre teschi', piccola: true }),
  serpe: fig('un serpe', [...tubo(_serpe(), 11, 2), ...ellisse(_serpe()[0][0] - 2, 24, 10, 7.5, 24, 0, 360, -20), ...poli(45, 22, 34, 16, 39, 22, 33, 27, 45, 26)],
    [...cerchio(_serpe()[0][0] - 4, 22, 1.8)], { sottile: true }),
};
// Le figure vere (non le pezze) e quelle che si leggono anche piccole.
const NOMI_FIGURE = Object.keys(FIGURE).filter((k) => !FIGURE[k].pezza);
const FIGURE_PICCOLE = NOMI_FIGURE.filter((k) => FIGURE[k].piccola);

// Ordini religiosi (G3 passo 4): i monasteri della Carta, raggruppati in 1–2 ordini.
// La figura dell'ordine viene dal suo nome, quando lo dice (cervo, giglio, croce, lanterna → sole).
const FIGURE_ORDINI = { 'Ordine del Cervo': ['cervo'], 'Ordine del Giglio Bianco': ['giglio'], 'Confraternita della Croce Grigia': ['croce'],
  'Fratelli della Lanterna': ['sole'], 'Confraternita della Cenere': ['calice', 'campana'], 'Ordine della Spina': ['libro', 'calice'] };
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

// ─── Disposizioni dello stemma e vocazioni delle casate (richiesta dell'utente dopo il collaudo) ──────────────────
// Oltre alla figura sola: bordura, capo caricato di tre figure piccole, partiti con la figura «dell'uno nell'altro»,
// tre figure (2 e 1), fascia o scaglione fra tre figure piccole. Un blasone: { campo, pezza, figura, disposizione?,
// minore? (la figura piccola), chiave }; senza disposizione è la figura sola (gli stemmi salvati prima).
export const DISPOSIZIONI = {
  sola: 30, bordura: 12, capo: 14, partito: 9, troncato: 7, inquartato: 5, trinciato: 5, tre: 10, fascia: 6, scaglione: 5,
};
const TUTTO = 'M0 0 H100 V120 H0 Z';
const REGIONI = {   // [regione nello smalto del campo, regione nell'altro smalto]
  partito: ['M0 0 H50 V120 H0 Z', 'M50 0 H100 V120 H50 Z'],
  troncato: ['M0 0 H100 V60 H0 Z', 'M0 60 H100 V120 H0 Z'],
  inquartato: ['M0 0 H50 V60 H0 Z M50 60 H100 V120 H50 Z', 'M50 0 H100 V60 H50 Z M0 60 H50 V120 H0 Z'],
  trinciato: ['M0 0 L100 120 H0 Z', 'M0 0 H100 V120 Z'],
};
const BORDURA = 'M0 0 H100 V120 H0 Z M12 12 V58 C12 82 30 97 50 104 C70 97 88 82 88 58 V12 Z';
const posa = (cx, cy, s) => ({ s, x: cx - 50 * s, y: cy - 60 * s });
/**
 * Gli strati da dipingere, in ordine: { d, smalto, evenodd, t: { s, x, y } | null, clip: d | null }. Servono al diario
 * (SVG, blasoneSVG) e alle tele di scudo, petto e stendardi (canvas, knight3d.js dipingiStemma).
 */
export function stratiBlasone(b) {
  if (!b) return [];
  const C = b.campo, M = b.pezza, F = FIGURE[b.figura], m = FIGURE[b.minore] ?? FIGURE.stella;
  const out = [{ d: TUTTO, smalto: C }];
  const figura = (f, smalto, sotto, t = null, clip = null) => {
    if (!f) return;
    out.push({ d: f.d, smalto, evenodd: !!f.evenodd, t, clip });
    if (f.det) out.push({ d: f.det, smalto: sotto, evenodd: false, t, clip });
  };
  const disp = b.disposizione ?? 'sola';
  if (REGIONI[disp]) {
    const [a, c] = REGIONI[disp];
    out.push({ d: c, smalto: M });
    figura(F, M, C, posa(50, 58, 0.86), a);
    figura(F, C, M, posa(50, 58, 0.86), c);
  } else if (disp === 'bordura') {
    out.push({ d: BORDURA, smalto: M, evenodd: true });
    figura(F, M, C, posa(50, 58, 0.74));
  } else if (disp === 'capo') {
    out.push({ d: 'M0 0 H100 V32 H0 Z', smalto: M });
    for (const x of [22, 50, 78]) figura(m, C, M, posa(x, 16.5, 0.23));
    figura(F, M, C, posa(50, 72, 0.62));
  } else if (disp === 'tre') {
    for (const [x, y] of [[29, 36], [71, 36], [50, 84]]) figura(F, M, C, posa(x, y, 0.4));
  } else if (disp === 'fascia') {
    out.push({ d: 'M0 48 H100 V70 H0 Z', smalto: M });
    for (const [x, y] of [[30, 27], [70, 27], [50, 92]]) figura(m, M, C, posa(x, y, 0.3));
  } else if (disp === 'scaglione') {
    out.push({ d: 'M0 78 L50 30 L100 78 V102 L50 56 L0 102 Z', smalto: M });
    for (const [x, y] of [[24, 26], [76, 26], [50, 86]]) figura(m, M, C, posa(x, y, 0.29));
  } else figura(F, M, C);
  return out;
}

/**
 * La figura che lo stemma mostra davvero (stratiBlasone): con fascia e scaglione le tre minori, con «tre» la figura tre
 * volte, sui partiti divisa fra i due smalti. → { figura, quante, smalto, divisa } | null. Il soprannome la nomina.
 */
export function figuraMostrata(b) {
  if (!b) return null;
  const d = b.disposizione ?? 'sola';
  if (d === 'fascia' || d === 'scaglione') return { figura: FIGURE[b.minore] ? b.minore : 'stella', quante: 3, smalto: b.pezza, divisa: false };
  return { figura: b.figura, quante: d === 'tre' ? 3 : 1, smalto: b.pezza, divisa: !!REGIONI[d] };
}
/** Il blasone in SVG (stringa), per il diario. `px` è la larghezza. */
export function blasoneSVG(b, px = 30) {
  if (!b) return '';
  const id = `bl-${b.chiave}`.replace(/[^\w-]/g, '_');
  const clip = new Map();
  const strati = stratiBlasone(b).map((s) => {
    let cp = '';
    if (s.clip) {
      if (!clip.has(s.clip)) clip.set(s.clip, `${id}-${clip.size}`);
      cp = ` clip-path="url(#${clip.get(s.clip)})"`;
    }
    const tr = s.t ? ` transform="translate(${_n(s.t.x)} ${_n(s.t.y)}) scale(${s.t.s})"` : '';
    return `<g${cp}><path d="${s.d}" fill="${SMALTI[s.smalto]}"${s.evenodd ? ' fill-rule="evenodd"' : ''}${tr}/></g>`;
  });
  return `<svg class="blasone" viewBox="0 0 100 120" width="${px}" height="${px * 1.2}" aria-hidden="true">`
    + `<clipPath id="${id}"><path d="${SCUDO_SVG}"/></clipPath>`
    + [...clip].map(([d, k]) => `<clipPath id="${k}"><path d="${d}"/></clipPath>`).join('')
    + `<g clip-path="url(#${id})">${strati.join('')}</g>`
    + `<path d="${SCUDO_SVG}" fill="none" stroke="#3a2610" stroke-width="4"/></svg>`;
}
/** Il blasone a parole: «d'azzurro, un'ancora d'oro; bordura d'oro». */
export function blasonaturaDi(b) {
  if (!b) return '';
  const di = (s) => (/^[aeiou]/.test(s) ? `d'${s}` : `di ${s}`);
  const f = FIGURE[b.figura], m = FIGURE[b.minore] ?? FIGURE.stella;
  if (f?.pezza) {
    if (b.figura === 'partito' || b.figura === 'inquartato') return `${b.figura} ${di(b.campo)} e ${di(b.pezza)}`;
    return `${di(b.campo)}, ${f.nome} ${di(b.pezza)}`;
  }
  switch (b.disposizione) {
    case 'bordura': return `${di(b.campo)}, ${f.nome} ${di(b.pezza)}; bordura ${di(b.pezza)}`;
    case 'capo': return `${di(b.campo)}, ${f.nome} ${di(b.pezza)}; capo ${di(b.pezza)} con ${m.plur ?? 'tre stelle'} ${di(b.campo)}`;
    case 'partito': case 'troncato': case 'inquartato': case 'trinciato':
      return `${b.disposizione} ${di(b.campo)} e ${di(b.pezza)}, ${f.nome} dell'uno nell'altro`;
    case 'tre': return `${di(b.campo)}, ${f.plur ?? `tre volte ${f.nome}`} ${di(b.pezza)}`;
    case 'fascia': return `${di(b.campo)}, una fascia fra ${m.plur ?? 'tre stelle'}, il tutto ${di(b.pezza)}`;
    case 'scaglione': return `${di(b.campo)}, uno scaglione fra ${m.plur ?? 'tre stelle'}, il tutto ${di(b.pezza)}`;
    default: return `${di(b.campo)}, ${f.nome} ${di(b.pezza)}`;
  }
}

// ─── Soprannomi delle casate (richiesta dell'utente, 04/12/2026) ─────────────────────────────────────────────────
// Ogni casata tiene il nome di famiglia e riceve un soprannome italiano che segue lo stemma (figura e smalto), la
// vocazione o il cielo: «Mallistor, detti del Cervo Bianco». Univoco nel mondo, deterministico dal seme (i salvataggi
// di prima lo ricalcolano uguale). Grammatica: preposizione articolata dalla prima parola, aggettivi accordati.
// Lessico delle figure: s/p singolare e plurale, g genere; conta: si può contare («delle Sette Querce»); agg: aggettivi
// propri (chiavi di AGGETTIVI); comp: complementi fissi («dalle Ali Spiegate»).
export const LESSICO = {
  stella: { s: 'Stella', p: 'Stelle', g: 'f', conta: true },
  torre: { s: 'Torre', p: 'Torri', g: 'f', conta: true, comp: ['di Guardia'] },
  luna: { s: 'Luna', p: 'Lune', g: 'f', agg: ['calante', 'crescente'] },
  rombo: { s: 'Losanga', p: 'Losanghe', g: 'f', conta: true },
  anello: { s: 'Anello', p: 'Anelli', g: 'm', conta: true },
  spada: { s: 'Spada', p: 'Spade', g: 'f', conta: true, agg: ['spezzato'] },
  chiave: { s: 'Chiave', p: 'Chiavi', g: 'f', conta: true },
  giglio: { s: 'Giglio', p: 'Gigli', g: 'm', conta: true },
  leone: { s: 'Leone', p: 'Leoni', g: 'm', agg: ['rampante', 'ruggente'] },
  aquila: { s: 'Aquila', p: 'Aquile', g: 'f', comp: ['dalle Ali Spiegate'], agg: ['bicipite'] },
  cervo: { s: 'Cervo', p: 'Cervi', g: 'm', conta: true, agg: ['fuggente'] },
  ancora: { s: 'Ancora', p: 'Ancore', g: 'f', conta: true },
  nave: { s: 'Nave', p: 'Navi', g: 'f', conta: true, comp: ['dalle Vele Nere'] },
  pesce: { s: 'Pesce', p: 'Pesci', g: 'm', conta: true, agg: ['guizzante'] },
  conchiglia: { s: 'Conchiglia', p: 'Conchiglie', g: 'f', conta: true },
  tridente: { s: 'Tridente', p: 'Tridenti', g: 'm', conta: true },
  martello: { s: 'Martello', p: 'Martelli', g: 'm', conta: true, comp: ["e dell'Incudine"] },
  monti: { s: 'Monte', p: 'Monti', g: 'm', conta: true },
  bilancia: { s: 'Bilancia', p: 'Bilance', g: 'f', agg: ['giusto'] },
  moneta: { s: 'Bisante', p: 'Bisanti', g: 'm', conta: true },
  borsa: { s: 'Borsa', p: 'Borse', g: 'f', agg: ['colmo'] },
  ruota: { s: 'Ruota', p: 'Ruote', g: 'f', conta: true },
  covone: { s: 'Covone', p: 'Covoni', g: 'm', conta: true },
  uva: { s: 'Grappolo', p: 'Grappoli', g: 'm', conta: true },
  quercia: { s: 'Quercia', p: 'Querce', g: 'f', conta: true, agg: ['antico'] },
  abete: { s: 'Abete', p: 'Abeti', g: 'm', conta: true },
  corno: { s: 'Corno', p: 'Corni', g: 'm', comp: ['da Caccia'] },
  frecce: { s: 'Freccia', p: 'Frecce', g: 'f', conta: true },
  spade: { s: 'Spada', p: 'Spade', g: 'f', conta: true, agg: ['incrociato'], plurale: true },
  ascia: { s: 'Scure', p: 'Scuri', g: 'f', conta: true },
  elmo: { s: 'Elmo', p: 'Elmi', g: 'm', conta: true, agg: ['chiuso'] },
  mazza: { s: 'Mazza', p: 'Mazze', g: 'f', agg: ['ferrato'] },
  castello: { s: 'Castello', p: 'Castelli', g: 'm', conta: true },
  calice: { s: 'Calice', p: 'Calici', g: 'm' },
  libro: { s: 'Libro', p: 'Libri', g: 'm', agg: ['aperto'] },
  campana: { s: 'Campana', p: 'Campane', g: 'f', conta: true },
  sole: { s: 'Sole', p: 'Soli', g: 'm', agg: ['nascente', 'raggiante'] },
  corona: { s: 'Corona', p: 'Corone', g: 'f', conta: true },
  teschio: { s: 'Teschio', p: 'Teschi', g: 'm' },
  serpe: { s: 'Serpe', p: 'Serpi', g: 'f', agg: ['avvolto'] },
  // Pezze degli stemmi di prima
  croce: { s: 'Croce', p: 'Croci', g: 'f', conta: true },
  decusse: { s: 'Croce', p: 'Croci', g: 'f', comp: ["di Sant'Andrea"] },
  palo: { s: 'Palo', p: 'Pali', g: 'm' },
  fascia: { s: 'Fascia', p: 'Fasce', g: 'f' },
  banda: { s: 'Banda', p: 'Bande', g: 'f' },
  scaglione: { s: 'Scaglione', p: 'Scaglioni', g: 'm' },
};
// Aggettivi: [maschile singolare, femminile singolare, maschile plurale, femminile plurale].
export const AGGETTIVI = {
  dorato: ['Dorato', 'Dorata', 'Dorati', 'Dorate'], bianco: ['Bianco', 'Bianca', 'Bianchi', 'Bianche'],
  argenteo: ['Argenteo', 'Argentea', 'Argentei', 'Argentee'], vermiglio: ['Vermiglio', 'Vermiglia', 'Vermigli', 'Vermiglie'],
  rosso: ['Rosso', 'Rossa', 'Rossi', 'Rosse'], azzurro: ['Azzurro', 'Azzurra', 'Azzurri', 'Azzurre'],
  verde: ['Verde', 'Verde', 'Verdi', 'Verdi'], nero: ['Nero', 'Nera', 'Neri', 'Nere'],
  purpureo: ['Purpureo', 'Purpurea', 'Purpurei', 'Purpuree'],
  calante: ['Calante', 'Calante', 'Calanti', 'Calanti'], crescente: ['Crescente', 'Crescente', 'Crescenti', 'Crescenti'],
  spezzato: ['Spezzato', 'Spezzata', 'Spezzati', 'Spezzate'], rampante: ['Rampante', 'Rampante', 'Rampanti', 'Rampanti'],
  ruggente: ['Ruggente', 'Ruggente', 'Ruggenti', 'Ruggenti'], bicipite: ['Bicipite', 'Bicipite', 'Bicipiti', 'Bicipiti'],
  fuggente: ['Fuggente', 'Fuggente', 'Fuggenti', 'Fuggenti'], guizzante: ['Guizzante', 'Guizzante', 'Guizzanti', 'Guizzanti'],
  giusto: ['Giusto', 'Giusta', 'Giusti', 'Giuste'], colmo: ['Colmo', 'Colma', 'Colmi', 'Colme'],
  antico: ['Antico', 'Antica', 'Antichi', 'Antiche'], incrociato: ['Incrociato', 'Incrociata', 'Incrociati', 'Incrociate'],
  chiuso: ['Chiuso', 'Chiusa', 'Chiusi', 'Chiuse'], ferrato: ['Ferrato', 'Ferrata', 'Ferrati', 'Ferrate'],
  aperto: ['Aperto', 'Aperta', 'Aperti', 'Aperte'], nascente: ['Nascente', 'Nascente', 'Nascenti', 'Nascenti'],
  raggiante: ['Raggiante', 'Raggiante', 'Raggianti', 'Raggianti'], avvolto: ['Avvolto', 'Avvolta', 'Avvolti', 'Avvolte'],
};
/** La forma dell'aggettivo per genere ('m'|'f') e numero ('s'|'p'). */
export const accorda = (agg, g, n) => AGGETTIVI[agg][(g === 'f' ? 1 : 0) + (n === 'p' ? 2 : 0)];
// Gli smalti come aggettivi (più d'uno: varietà) e come complemento di metallo.
const AGG_SMALTO = { oro: ['dorato'], argento: ['bianco', 'argenteo'], rosso: ['vermiglio', 'rosso'], azzurro: ['azzurro'], verde: ['verde'],
  nero: ['nero'], porpora: ['purpureo'] };
const DI_METALLO = { oro: "d'Oro", argento: "d'Argento" };
/** La preposizione «di» articolata davanti a `parola` (genere g, numero n): del, dello, dell', della, dei, degli, delle. */
export function preposizioneDi(parola, g, n) {
  const w = parola.toLowerCase();
  const vocale = /^[aeiouàèéìòù]/.test(w), impura = /^(s[^aeiou]|z|gn|ps|pn|x|y)/.test(w);
  if (n === 'p') return g === 'f' ? 'delle ' : vocale || impura ? 'degli ' : 'dei ';
  if (vocale) return "dell'";
  return g === 'f' ? 'della ' : impura ? 'dello ' : 'del ';
}
// Territorio (dalla vocazione) e cielo (dalla figura e dalla posizione): frasi con genere e numero della prima parola
// che regge l'articolo.
const TERRE = {
  // Niente cose contate né oggetti («Sette Porte», «Monti Neri»): si leggerebbero come figure che lo stemma non ha.
  mare: [['Mare Grigio', 'm', 's'], ['Baia Quieta', 'f', 's'], ['Costa del Vento', 'f', 's'], ['Scogliera Bianca', 'f', 's']],
  forgia: [['Alta Valle', 'f', 's'], ['Rupe Nera', 'f', 's'], ['Pietra Rossa', 'f', 's'], ['Valle del Ferro', 'f', 's']],
  bosco: [['Bosco Antico', 'm', 's'], ['Selva Scura', 'f', 's'], ['Foresta Nera', 'f', 's'], ['Valle dei Lupi', 'f', 's']],
  campi: [['Piana Dorata', 'f', 's'], ['Colline Dolci', 'f', 'p'], ['Valle Verde', 'f', 's'], ['Campi Lunghi', 'm', 'p']],
  commercio: [['Strada Maestra', 'f', 's'], ['Via del Sale', 'f', 's'], ['Ponte di Pietra', 'm', 's'], ["Fiera d'Autunno", 'f', 's']],
  armi: [['Marca di Confine', 'f', 's'], ['Terra Contesa', 'f', 's'], ['Guardia del Passo', 'f', 's'], ['Valle delle Battaglie', 'f', 's']],
};
const PUNTI = ['Nord', 'Sud', 'Levante', 'Ponente'];
/** I soprannomi possibili di una casata, i preferiti prima. Ognuno: { testo, testa, g, n, agg, forma } (testa: senza preposizione). */
function candidatiSoprannome(c, carta, seme) {
  // La figura che si vede (con fascia e scaglione sono le tre minori), quante volte e se è divisa fra due smalti.
  const b = c.blasone ?? {}, mo = figuraMostrata(b), L = LESSICO[mo?.figura], k = `${seme}:${c.id}:sopr`, out = [];
  const metti = (parole, g, n, forma, agg = null) => out.push({ testo: preposizioneDi(parole, g, n) + parole, testa: parole, g, n, agg, forma });
  if (L) {
    const n = L.plurale || mo.quante > 1 ? 'p' : 's', nome = n === 'p' ? L.p : L.s;
    // Lo smalto solo se la figura ne ha uno (non «dell'uno nell'altro» su un partito).
    if (!mo.divisa) {
      for (const a of AGG_SMALTO[mo.smalto] ?? []) metti(`${nome} ${accorda(a, L.g, n)}`, L.g, n, 'colore', a);
      if (DI_METALLO[mo.smalto]) metti(`${nome} ${DI_METALLO[mo.smalto]}`, L.g, n, 'metallo');
    }
    for (const a of L.agg ?? []) metti(`${nome} ${accorda(a, L.g, n)}`, L.g, n, 'epiteto', a);
    for (const x of L.comp ?? []) metti(`${nome} ${x}`, L.g, n, 'epiteto');
    // Il numero solo quando lo stemma le mostra davvero: tre.
    if (mo.quante === 3) {
      metti(`Tre ${L.p}`, L.g, 'p', 'numero');
      for (const a of AGG_SMALTO[mo.smalto] ?? []) metti(`Tre ${L.p} ${accorda(a, L.g, 'p')}`, L.g, 'p', 'riserva', a);
    }
    // Cielo: le figure del cielo (una sola), verso il punto della Carta dove sta la sede.
    if (mo.quante === 1 && (mo.figura === 'stella' || mo.figura === 'sole' || mo.figura === 'luna')) {
      const dx = c.x / ((carta.cols || 1) * (carta.cella || 1)) - 0.5, dz = c.z / ((carta.rows || 1) * (carta.cella || 1)) - 0.5;
      const punto = Math.abs(dz) >= Math.abs(dx) ? (dz < 0 ? 'Nord' : 'Sud') : (dx > 0 ? 'Levante' : 'Ponente');
      metti(`${L.s} ${mo.figura === 'sole' ? 'di' : 'del'} ${punto}`, L.g, 's', 'cielo');
    }
  }
  for (const [parole, g, n] of TERRE[c.vocazione?.id] ?? TERRE.campi) metti(parole, g, n, 'terra');
  // Ultima riserva (mai due uguali): la terra della casata con il punto della Carta.
  for (const p of PUNTI) metti(`Terra di ${p}`, 'f', 's', 'ultima');
  // Prima la forma scelta per questa casata (a caso, pesata, fra quelle che ha), poi le altre; la riserva in fondo.
  const pesi = FORME_SOPRANNOME, disponibili = [...new Set(out.map((x) => x.forma))].filter((f) => pesi[f]);
  const tot = disponibili.reduce((t, f) => t + pesi[f], 0);
  let r = caso(`${k}:forma`) * tot, scelta = disponibili[0];
  for (const f of disponibili) { r -= pesi[f]; if (r <= 0) { scelta = f; break; } }
  const ordine = (x) => (x.forma === scelta ? 0 : x.forma === 'ultima' ? 3 : x.forma === 'riserva' ? 2 : 1) + caso(`${k}:${x.testo}`);
  return out.sort((x, y) => ordine(x) - ordine(y));
}
// Quanto spesso ogni forma di soprannome (fra quelle che la casata può avere).
const FORME_SOPRANNOME = { colore: 3, metallo: 2, numero: 2, epiteto: 2, cielo: 2, terra: 1.5 };
/** Dà a ogni casata il soprannome (c.soprannome: { testo, testa, g, n, agg, forma }), univoco nel mondo; c.detti: «Mallistor, detti del…». */
function assegnaSoprannomi(casate, carta, seme) {
  const usati = new Set();
  for (const c of casate) {
    const scelto = candidatiSoprannome(c, carta, seme).find((x) => !usati.has(x.testo))
      ?? { testo: `della Terra ${c.id}`, testa: 'Terra', g: 'f', n: 's', agg: null, forma: 'ultima' };
    usati.add(scelto.testo);
    c.soprannome = scelto;
    // «Casata di Wintby»: cognome «Wintby» (i Wintby), detti «Quelli di Wintby, detti della…»; i mondi di prima tengono il
    // nome di famiglia («Durenhall, detti della…»).
    const diSede = /^Casata di /.test(c.nome);
    c.cognome = c.nome.replace(/^Casata (di )?/, '');
    c.detti = `${diSede ? `Quelli di ${c.cognome}` : c.cognome}, detti ${scelto.testo}`;
  }
}

/**
 * Di che cosa vive una casata (si legge nella scheda e sceglie le figure dello stemma): dal paesaggio attorno alla sede
 * (mare, monti, boschi, piane), dalle città vicine (commerci) e dalle rivalità (armi).
 */
export const VOCAZIONI = {
  mare: { testo: 'il mare: pesca e traffici per nave', figure: ['ancora', 'nave', 'pesce', 'conchiglia', 'tridente'] },
  forgia: { testo: 'miniere e forge', figure: ['martello', 'monti', 'ascia', 'elmo', 'mazza'] },
  commercio: { testo: 'mercati e commerci', figure: ['bilancia', 'moneta', 'borsa', 'ruota', 'chiave', 'nave'] },
  campi: { testo: 'campi e vigne', figure: ['covone', 'uva', 'giglio', 'ruota', 'sole'] },
  bosco: { testo: 'boschi e caccia', figure: ['quercia', 'abete', 'cervo', 'corno', 'frecce'] },
  armi: { testo: 'la guerra: soldati e cavalieri', figure: ['spade', 'frecce', 'elmo', 'mazza', 'leone', 'castello'] },
};
// Le figure che dicono il carattere della casata (si mescolano a quelle della vocazione).
const FIGURE_CARATTERE = {
  onorevole: ['leone', 'spada', 'stella', 'castello', 'giglio'],
  pia: ['calice', 'libro', 'campana', 'giglio', 'sole'],
  prudente: ['torre', 'castello', 'chiave', 'anello', 'rombo'],
  ambiziosa: ['corona', 'aquila', 'sole', 'leone', 'serpe'],
  avida: ['moneta', 'borsa', 'bilancia', 'chiave', 'serpe'],
  crudele: ['teschio', 'serpe', 'mazza', 'ascia', 'spade', 'luna'],
};
// Figure piccole per capo, fascia e scaglione, secondo la vocazione (altrimenti le solite).
const MINORI = { mare: ['conchiglia', 'pesce', 'stella'], forgia: ['monti', 'stella', 'rombo'], commercio: ['moneta', 'ruota', 'borsa'],
  campi: ['covone', 'giglio', 'sole'], bosco: ['abete', 'stella', 'luna'], armi: ['elmo', 'stella', 'torre'] };
const MINORI_COMUNI = ['stella', 'giglio', 'rombo', 'anello', 'luna', 'sole'];

/** La vocazione di una casata con sede in (x, z) m: { id, testo }. `rivali`: quante rivali ha. */
export function vocazioneDi(carta, x, z, rivali = 0, chiave = '') {
  const { cols, rows, cella } = carta;
  const conta = { mare: 0, monti: 0, bosco: 0, piana: 0, n: 0 };
  const R = 9, ci = Math.floor(x / cella), cj = Math.floor(z / cella);
  for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
    if (i < 0 || j < 0 || i >= cols || j >= rows || (i - ci) ** 2 + (j - cj) ** 2 > R * R) continue;
    const k = j * cols + i, b = carta.bioma?.[k];
    conta.n++;
    if (carta.mare?.[k]) conta.mare++;
    else if (b === 4 || b === 10 || b === 7 || b === 8) conta.monti++;
    else if (b === 2) conta.bosco++;
    else if (b === 1 || b === 11 || b === 12) conta.piana++;
  }
  const n = conta.n || 1;
  const citta = (carta.luoghi ?? []).some((l) => l.tipo === 'citta' && Math.hypot(l.x - x, l.z - z) < 25000);
  const pesi = { mare: conta.mare / n * 5.5, forgia: conta.monti / n * 3.2, bosco: conta.bosco / n * 0.8, campi: conta.piana / n * 1.3 + 0.05,
    commercio: citta ? 0.5 : 0.1, armi: 0.15 * rivali };
  const tot = Object.values(pesi).reduce((a, v) => a + v, 0);
  let r = caso(`vocazione:${chiave}`) * tot;
  for (const [id, p] of Object.entries(pesi)) { r -= p; if (r <= 0) return { id, testo: VOCAZIONI[id].testo }; }
  return { id: 'campi', testo: VOCAZIONI.campi.testo };
}

/**
 * Un blasone nuovo, stabile per `chiave`: figure dalla vocazione e dal carattere (se ci sono), disposizione a caso,
 * diverso da quelli in `usati` (chiavi) e, se si può, con un campo che non sta in `evitaCampi`.
 */
export function nuovoBlasone(chiave, { vocazione = null, carattere = null, figure = null, usati = new Set(), evitaCampi = new Set(), campoSuMetallo = 0.4, estro = 0.12 } = {}) {
  const pool = figure ?? [...(VOCAZIONI[vocazione]?.figure ?? []), ...(FIGURE_CARATTERE[carattere] ?? [])];
  const minori = MINORI[vocazione] ?? MINORI_COMUNI;
  const nomiDisp = Object.keys(DISPOSIZIONI), pesiDisp = Object.values(DISPOSIZIONI), totDisp = pesiDisp.reduce((a, v) => a + v, 0);
  for (let t = 0; t < 120; t++) {
    const k = `${chiave}:${t}`;
    const metallo = pesca(METALLI, `${k}:m`), colore = pesca(COLORI, `${k}:c`);
    const suMetallo = caso(`${k}:s`) < campoSuMetallo;
    const campo = suMetallo ? metallo : colore, pezza = suMetallo ? colore : metallo;
    const figura = pool.length && caso(`${k}:p`) >= estro ? pesca(pool, `${k}:f`) : pesca(NOMI_FIGURE, `${k}:f`);
    let r = caso(`${k}:d`) * totDisp, disposizione = 'sola';
    for (let i = 0; i < nomiDisp.length; i++) { r -= pesiDisp[i]; if (r <= 0) { disposizione = nomiDisp[i]; break; } }
    if (disposizione === 'tre' && !FIGURE[figura].piccola) disposizione = 'sola';
    if (FIGURE[figura].pezza && !REGIONI[disposizione]) disposizione = 'sola';     // una croce piena: sola o partita
    if (FIGURE[figura].sottile && REGIONI[disposizione]) disposizione = 'bordura';  // sottile, divisa in due non si legge
    // Fascia e scaglione fra tre figure piccole: la figura stessa, se si legge piccola; il capo ne porta altre tre.
    const minore = disposizione === 'capo' || ((disposizione === 'fascia' || disposizione === 'scaglione') && !FIGURE[figura].piccola)
      ? pesca([...minori, ...MINORI_COMUNI].filter((x) => x !== figura), `${k}:n`)
      : disposizione === 'fascia' || disposizione === 'scaglione' ? figura : null;
    const b = { campo, pezza, figura, disposizione, ...(minore ? { minore } : {}) };
    b.chiave = `${campo}-${pezza}-${figura}-${disposizione}${minore ? '-' + minore : ''}`;
    if (usati.has(b.chiave) || (t < 80 && evitaCampi.has(campo))) continue;
    usati.add(b.chiave);
    return b;
  }
  return { campo: 'rosso', pezza: 'oro', figura: 'leone', disposizione: 'sola', chiave: `rosso-oro-leone-sola-${chiave}` };
}

/**
 * Stemmi proposti al cavaliere di ventura all'investitura (G3 passo 2, deciso dall'utente il 30/11/2026: si sceglie fra
 * 3). Diversi fra loro e da quelli delle casate (`usati`: chiavi). Stabili per `chiave` (seme e nome del cavaliere).
 */
export function stemmiDiVentura(chiave, usati = new Set(), n = 3) {
  const out = [], visti = new Set(usati);
  for (let t = 0; out.length < n && t < 60; t++) {
    const b = nuovoBlasone(`${chiave}:v${t}`, { usati: new Set(visti) });
    // Tre proposte che si distinguono a colpo d'occhio: figure, campi e disposizioni diversi.
    if (out.some((o) => o.figura === b.figura || o.campo === b.campo || o.disposizione === b.disposizione)) continue;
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
export function datiCasate(carta) {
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
    // La casata prende il nome dalla sua sede (richiesta dell'utente, 07/12/2026): «Casata di Wintby». Il nome di famiglia
    // della lista resta solo se la sede non ha nome.
    nome: (() => { const fam = NOMI_CASATE[s === sedePartenza ? iPartenza : liberi.shift() ?? iPartenza];
      return s.nome ? `Casata di ${s.nome}` : `Casata ${fam}`; })(),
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

  // Blasoni: uno diverso per casata, con figure dalla sua vocazione (di che cosa vive) e dal suo carattere; le casate
  // vicine non hanno lo stesso campo, se si può.
  const usati = new Set();
  for (const c of casate) {
    const vicine = coppie.filter((p) => p.a === c || p.b === c).map((p) => (p.a === c ? p.b : p.a));
    const rivaliDi = vicine.filter((v) => rel.get(chiave(c.id, v.id)) === -1).length;
    c.vocazione = vocazioneDi(carta, c.x, c.z, rivaliDi, `${seme}:${c.id}`);
    c.blasone = nuovoBlasone(`${seme}:${c.id}`, { vocazione: c.vocazione.id, carattere: c.carattere, usati,
      evitaCampi: new Set(vicine.map((v) => v.blasone?.campo).filter(Boolean)) });
  }
  assegnaSoprannomi(casate, carta, seme);
  // Città libere e ordini religiosi (G3 passo 4, docs/FACTIONS.md §1): fazioni senza territorio, con stemma e stima.
  // Ogni città è un comune; con la casata nelle cui terre sta è in rivalità o in buoni rapporti (metà e metà). I
  // monasteri formano 1 ordine (fino a 4) o 2 (divisi lungo l'asse più lungo della Carta).
  // Comuni: figure di mercato e di mura (e di mare, sulla costa); ordini: figure della fede, o quella del loro nome.
  const blasoneComune = (l) => nuovoBlasone(`${seme}:citta:${l.id}`, { usati, campoSuMetallo: 0.5, estro: 0,
    figure: [...VOCAZIONI.commercio.figure, 'castello', 'torre', 'chiave', ...(vocazioneDi(carta, l.x, l.z, 0, `${seme}:c${l.id}`).id === 'mare' ? ['nave', 'ancora'] : [])] });
  const citta = (carta.luoghi ?? []).filter((l) => l.tipo === 'citta').map((l) => ({
    id: `citta.${l.id}`, tipo: 'citta', nome: `Comune di ${l.nome ?? 'città ' + (l.id + 1)}`, luogo: l.id, nomeSede: l.nome ?? null,
    x: l.x, z: l.z, blasone: blasoneComune(l), casata: null, rivale: false,
  }));
  const monasteri = (carta.luoghi ?? []).filter((l) => l.tipo === 'monastero');
  const ordini = [];
  if (monasteri.length) {
    const largo = Math.max(...monasteri.map((m) => m.x)) - Math.min(...monasteri.map((m) => m.x));
    const alto = Math.max(...monasteri.map((m) => m.z)) - Math.min(...monasteri.map((m) => m.z));
    const ord = [...monasteri].sort((a, b) => (largo >= alto ? a.x - b.x : a.z - b.z));
    const gruppi = monasteri.length > 4 ? [ord.slice(0, Math.ceil(ord.length / 2)), ord.slice(Math.ceil(ord.length / 2))] : [ord];
    const nomi = NOMI_ORDINI.map((n, i) => i).sort((a, b) => caso(`${seme}:ordine:${a}`) - caso(`${seme}:ordine:${b}`));
    const blasoneOrdine = (nome, i) => nuovoBlasone(`${seme}:ordine:${i}`, { usati, campoSuMetallo: 0.5,
      figure: FIGURE_ORDINI[nome] ?? FIGURE_CARATTERE.pia, estro: 0 });
    gruppi.forEach((g, i) => ordini.push({
      id: `ordine.${i}`, tipo: 'ordine', nome: NOMI_ORDINI[nomi[i]], monasteri: g.map((m) => m.id),
      nomiMonasteri: g.map((m) => m.nome).filter(Boolean), x: g[0].x, z: g[0].z, blasone: blasoneOrdine(NOMI_ORDINI[nomi[i]], i),
    }));
  }

  // Signori: nome proprio dal seme, uno diverso per ognuno; il titolo dice il rango (re, duca, capo della lega, signore).
  const nomiPresi = new Set();
  for (const c of casate) {
    const donna = caso(`${seme}:donna:${c.id}`) < 0.15;
    const proprio = nomeUnico(donna ? NOMI_SIGNORE : NOMI_SIGNORI, caso(`${seme}:signore:${c.id}`), nomiPresi);
    const u = unioni.find((x) => x.capo === c.id);
    const titolo = u ? (u.tipo === 'regno' ? (donna ? 'regina' : 're') : u.tipo === 'ducato' ? (donna ? 'duchessa' : 'duca')
      : (donna ? 'signora' : 'signore')) : (donna ? 'signora' : 'signore');
    c.signore = { nome: proprio, titolo, donna };
  }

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
  return { versione: 1, casate, unioni, alleanze, rel: [...rel], alleate: [...alleate], citta, ordini, territorio: proprietario };
}

/**
 * Le casate da dati di datiCasate (generati oggi o salvati col mondo della partita, js/mondo/lavoratore.js): indici e
 * domande (relazione, rivali, casataDi…). I dati non si toccano (se ne fa una copia).
 */
export function costruisciCasate(carta, dati) {
  const d = structuredClone(dati);
  const { casate, unioni, alleanze, citta, ordini } = d;
  const proprietario = d.territorio;
  const rel = new Map(d.rel), alleate = new Set(d.alleate);
  // Mondi salvati prima dei soprannomi: si danno ora, dagli stessi dati (blasone, vocazione, x/z, nome, Carta, seme).
  if (casate.some((c) => !c.soprannome)) assegnaSoprannomi(casate, carta, carta.seme ?? 0);
  const chiave = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const perId = new Map(casate.map((c) => [c.id, c]));
  const perLuogo = new Map(casate.flatMap((c) => c.rocche.map((r) => [r, c])));
  const unionePerId = new Map(unioni.map((u) => [u.id, u]));
  const stessaUnione = (a, b) => { const ua = perId.get(a)?.unione; return !!ua && ua === perId.get(b)?.unione; };
  const ordineDiLuogo = new Map(ordini.flatMap((o) => o.monasteri.map((id) => [id, o])));
  const cittaDiLuogo = new Map(citta.map((c) => [c.luogo, c]));
  const altrePerId = new Map([...citta, ...ordini].map((x) => [x.id, x]));
  const { cols, rows, cella } = carta;
  const relazione = (a, b) => (a === b ? 1 : rel.get(chiave(a, b)) ?? 0);
  const rivali = (id) => casate.filter((c) => relazione(id, c.id) === -1).map((c) => c.id);
  const alleati = (id) => casate.filter((c) => c.id !== id && alleate.has(chiave(id, c.id))).map((c) => c.id);
  const rapporto = (a, b) => (a === b ? null : stessaUnione(a, b) ? 'stessa unione' : alleate.has(chiave(a, b)) ? 'alleate'
    : relazione(a, b) === -1 ? 'rivali' : relazione(a, b) === 1 ? 'in buoni rapporti' : null);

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

/** Casate della Carta col codice di oggi (datiCasate + costruisciCasate). */
export function generaCasate(carta) {
  return costruisciCasate(carta, datiCasate(carta));
}

// ─── Conoscenza progressiva delle casate (segnalazione dell'utente, 08/12/2026: il diario rivelava tutto il mondo) ────
// Il garzone conosce all'inizio solo la propria casata, il capo della sua unione e le casate che le confinano; le altre
// si vengono a sapere (luoghi, persone, notizie, incarichi, Libro: main.js). I testi su una casata nominano solo quelle
// conosciute: le altre restano senza nome. `nota(id)` → true se il cavaliere conosce la casata (o la città, l'ordine).

/**
 * Le casate il cui territorio tocca quello di `id` o gli sta a non più di `raggio` celle (al di là di una striscia di
 * terra di nessuno: i vicini di casa).
 */
export function casateConfinanti(f, carta, id, raggio = 2) {
  const T = f.territorio, cols = carta.cols, rows = carta.rows, i = f.casate.findIndex((c) => c.id === id);
  const out = new Set();
  if (i < 0 || !T || !cols || !rows) return [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (T[r * cols + c] !== i) continue;
    for (let dr = -raggio; dr <= raggio; dr++) for (let dc = -raggio; dc <= raggio; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = T[rr * cols + cc];
      if (j >= 0 && j !== i) out.add(f.casate[j].id);
    }
  }
  return [...out];
}
/**
 * Le casate che il garzone conosce all'inizio della Storia (12/12/2026): solo quella della rocca di partenza. Il nome
 * del sovrano lo sa dall'unione (legamiCasata), ma non ne conosce la casata; alleate, rivali e confinanti si scoprono.
 */
export function casateIniziali(f, carta, idPartenza) {
  return new Set(idPartenza && f.perId.get(idPartenza) ? [idPartenza] : []);
}
/** Al giuramento (o all'investitura): il signore, il suo sovrano (capo dell'unione) e le sue alleate dirette. */
export function casateDelGiuramento(f, idSignore) {
  const out = new Set();
  if (!idSignore || !f.perId.get(idSignore)) return out;
  out.add(idSignore);
  const u = f.unioneDi(idSignore);
  if (u) out.add(u.capo);
  for (const id of f.alleati(idSignore)) if (!u?.membri.includes(id)) out.add(id);
  return out;
}
/** «la Casata di A, la Casata di B e una casata di cui non sai nulla»: solo i nomi noti, le altre contate. '' se vuoto. */
export function elencoNoti(f, ids, nota, { ignota = 'una casata di cui non sai nulla', ignote = (n) => `${n} casate di cui non sai nulla` } = {}) {
  const nomi = [], ign = [];
  for (const id of ids) {
    const x = f.perId.get(id) ?? f.altra?.(id);
    if (!x) continue;
    if (nota(id)) nomi.push(`la ${x.nome}`); else ign.push(id);
  }
  if (ign.length) nomi.push(ign.length === 1 ? ignota : ignote(ign.length));
  return nomi.length > 1 ? `${nomi.slice(0, -1).join(', ')} e ${nomi.at(-1)}` : nomi[0] ?? '';
}
/**
 * I legami della casata `id` scritti con i soli nomi noti: { unione, alleate, rivali, guerre: [{ w, contro }] }
 * (alleate: null se non ne ha; contro: testo per «in guerra contro …»). L'unione di una casata nota si sa sempre. Con
 * `vago` (il garzone, prima dell'investitura) niente nomi né numeri: «si dice che abbia amici oltre i monti».
 */
export function legamiCasata(f, id, nota, { vago = false } = {}) {
  const u = f.unioneDi(id);
  const unione = !u ? 'nessuna: indipendente' : u.capo === id ? `${u.nome}, ne è a capo` : u.nome;
  const alleate = f.alleati(id).filter((x) => !u?.membri.includes(x));
  const rivali = f.rivali(id);
  const guerre = (f.inGuerra?.(id) ?? []).map((w) => ({ w, contro: vago ? 'una casata lontana, dicono'
    : elencoNoti(f, w.a.includes(id) ? w.b : w.a, nota, { ignota: 'una casata d\'oltre confine', ignote: (n) => `${n} casate d'oltre confine` }) }));
  if (vago) {
    return { unione, alleate: alleate.length ? 'si dice che abbia amici oltre i monti' : null,
      rivali: rivali.length ? 'si dice che abbia nemici, ma non sai chi' : 'nessuna, che tu sappia', guerre };
  }
  return { unione, alleate: alleate.length ? elencoNoti(f, alleate, nota) : null, rivali: rivali.length ? elencoNoti(f, rivali, nota) : 'nessuna', guerre };
}

/**
 * La rocca che comanda ogni cella (G4, il mondo che si muove: le rocche cambiano casata, le celle seguono la loro
 * rocca). → { rocche: [luogo], cella: Int16Array cols*rows con l'indice della rocca, −1 = terra di nessuno }. Stessa
 * regola del territorio di generaCasate (costo di viaggio fino al raggio della classe), fatta una volta per Carta.
 */
export function roccheDelleCelle(carta) {
  const rocche = (carta.luoghi ?? []).filter((l) => l.tipo === 'rocca');
  const { cols, rows } = carta;
  const cella = new Int16Array(cols * rows).fill(-1);
  if (!cols || !rows || !carta.mare) return { rocche, cella };
  const migliore = new Float32Array(cols * rows).fill(1);
  const rete = reteViaggio(carta);
  rocche.forEach((r, i) => espandi(carta, rete, r, FAZIONI.raggio[r.classe] ?? FAZIONI.raggio.minore, i, migliore, cella));
  return { rocche, cella };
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
/** Controllo indipendente della grammatica di un soprannome: → null se va bene, altrimenti il problema. */
export function grammaticaSoprannome(x) {
  if (!x?.testo) return 'manca';
  const m = /^(del|dello|della|dei|degli|delle) (\S+)|^dell'(\S+)/.exec(x.testo);
  if (!m) return 'non comincia con una preposizione articolata';
  const prep = m[1] ?? "dell'", parola = m[2] ?? m[3];
  if (!/^[A-ZÀ-Ý]/.test(parola)) return 'la prima parola non è maiuscola';
  const vocale = /^[aeiou]/i.test(parola), impura = /^(s[^aeiou]|z|gn|ps|pn|x|y)/i.test(parola);
  const atteso = { del: ['m', 's'], dello: ['m', 's'], "dell'": [null, 's'], della: ['f', 's'], dei: ['m', 'p'], degli: ['m', 'p'], delle: ['f', 'p'] }[prep];
  if ((atteso[0] && atteso[0] !== x.g) || atteso[1] !== x.n) return `«${prep}» non va con ${x.g === 'f' ? 'femminile' : 'maschile'} ${x.n === 'p' ? 'plurale' : 'singolare'}`;
  if (prep === "dell'" && !vocale) return "«dell'» davanti a consonante";
  if (vocale && prep !== "dell'" && !(x.n === 'p')) return `«${prep}» davanti a vocale`;
  if (prep === 'degli' && !vocale && !impura) return '«degli» davanti a consonante semplice';
  if (prep === 'dei' && (vocale || impura)) return '«dei» al posto di «degli»';
  if (prep === 'dello' && !impura) return '«dello» al posto di «del»';
  if (prep === 'del' && impura) return '«del» al posto di «dello»';
  if (x.agg) {
    const giusta = accorda(x.agg, x.g, x.n);
    if (!x.testo.split(' ').includes(giusta)) return `aggettivo non accordato (atteso «${giusta}»)`;
  }
  return null;
}
/**
 * Controllo indipendente: lo stemma e il soprannome dicono la stessa cosa (segnalazione dell'utente, 07/12/2026: «detti
 * della Mazza Nera» e la mazza non c'era). → null se va bene, altrimenti il problema. Lo stemma deve disegnare la figura
 * (fra gli strati di stratiBlasone, quelli di diario, Carta, vessilli e cavaliere); il soprannome non nomina altre figure,
 * conta solo le figure che ci sono e ne dice lo smalto giusto.
 */
export function coerenzaStemma(b, x) {
  const mo = figuraMostrata(b), F = FIGURE[mo?.figura];
  if (!F) return `figura «${mo?.figura}» sconosciuta`;
  if (!stratiBlasone(b).some((st) => st.d === F.d)) return `lo stemma non disegna la figura «${mo.figura}»`;
  if (!x?.testa) return null;
  const L = LESSICO[mo.figura], parole = x.testa.split(' ');
  const mie = new Set(L ? [L.s, L.p] : []);
  const nomeFigura = new Set(Object.values(LESSICO).flatMap((l) => [l.s, l.p]));
  const altra = parole.find((w) => nomeFigura.has(w) && !mie.has(w));
  if (altra) return `nomina «${altra}», che lo stemma non ha (figura: ${mo.figura})`;
  const nomina = parole.some((w) => mie.has(w));
  if (x.forma !== 'terra' && x.forma !== 'ultima' && !nomina) return `forma «${x.forma}» senza la figura dello stemma`;
  if (nomina && parole.includes(L.p) && !L.plurale && mo.quante === 1) return 'plurale, ma lo stemma ne ha una';
  if (/^(Due|Tre|Quattro|Cinque|Sei|Sette|Otto|Nove|Dieci|Cento|Mille)$/.test(parole[0]) && (parole[0] !== 'Tre' || mo.quante !== 3))
    return `«${parole[0]}», ma lo stemma ne ha ${mo.quante}`;
  if ((x.forma === 'colore' || x.forma === 'riserva') && x.agg && !(AGG_SMALTO[mo.smalto] ?? []).includes(x.agg)) return `«${x.agg}», ma la figura è di ${mo.smalto}`;
  if (x.forma === 'metallo' && !parole.includes((DI_METALLO[mo.smalto] ?? '-').split(' ').pop())) return `metallo diverso dallo smalto (${mo.smalto})`;
  if ((x.forma === 'colore' || x.forma === 'metallo') && mo.divisa) return 'smalto su una figura divisa fra due smalti';
  return null;
}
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
  // Soprannomi: uno per casata, tutti diversi, con la grammatica giusta (controllo scritto a parte dalle regole che li fanno).
  if (new Set(f.casate.map((c) => c.soprannome?.testo)).size !== f.casate.length) errori.push('soprannomi ripetuti o mancanti');
  for (const c of f.casate) {
    const e = grammaticaSoprannome(c.soprannome) ?? coerenzaStemma(c.blasone, c.soprannome);
    if (e) errori.push(`${c.nome}, soprannome «${c.soprannome?.testo}»: ${e}`);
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
  incostanzaGiorni: 300,    // giorni (sei Luci col calendario B): i giuramenti sciolti dentro questa finestra fanno la fama di incostante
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

// ─── Reputazione (G4, proposta della sessione delle fazioni, numeri [DA BILANCIARE]) ─────────────────────────────
// La stima di G3 (`Knight.repDi(id)`, −5…+5, una per casata, città, ordine) è la sola reputazione: qui le soglie e
// le porte che apre e chiude. Cinque gradi per verso; ogni grado dice corte, contratti, prezzi e guardie.
export const REPUTAZIONE = {
  minimo: -5, massimo: 5,
  // Gradi dal basso: [da, nome]. Il grado di una stima è l'ultimo con `da` ≤ stima.
  gradi: [[-5, 'nemico giurato'], [-3, 'ostile'], [-1, 'diffidente'], [0, 'sconosciuto'], [1, 'stimato'], [3, 'amico'], [5, 'campione']],
  // Prezzi di botteghe, stalle e alloggi della fazione (moltiplicatore): null = non ti vende nulla.
  prezzi: { '-5': null, '-4': null, '-3': 1.4, '-2': 1.25, '-1': 1.1, 0: 1, 1: 0.95, 2: 0.9, 3: 0.85, 4: 0.8, 5: 0.75 },
  // Rischio massimo dei contratti che la fazione ti affida (0 = nessuno; gli incarichi vanno da 1 a 5).
  // Rischio massimo degli incarichi che la fazione affida (deciso il 04/12/2026): chi comincia lavora (fino a 4); la sfida
  // per il nome della casata da +3; dopo un tradimento lavori fino al rischio 3, per risalire piano.
  contratti: { '-5': 0, '-4': 0, '-3': 3, '-2': 3, '-1': 3, 0: 4, 1: 4, 2: 4, 3: 5, 4: 5, 5: 5 },
  // Corte (palazzo del signore, consiglio della città, priore): chiusa, anticamera (solo i servi), udienza, ospite.
  corte: { '-5': 'chiusa', '-4': 'chiusa', '-3': 'chiusa', '-2': 'anticamera', '-1': 'anticamera', 0: 'udienza', 1: 'udienza',
    2: 'udienza', 3: 'ospite', 4: 'ospite', 5: 'ospite' },
  // Guardie dei suoi borghi: in più al riconoscimento di RISCHIO (terre nemiche) e senza bisogno di guerra.
  guardie: { '-5': 'arrestano', '-4': 'arrestano', '-3': 'cacciano', '-2': 'sorvegliano', '-1': 'sorvegliano', 0: 'normali',
    1: 'normali', 2: 'normali', 3: 'salutano', 4: 'salutano', 5: 'salutano' },
  // Taglia sulla testa (da −5): pagata a chi ti consegna; nei suoi borghi ti cercano anche senza insegne.
  taglia: { da: -5, oro: 40 },
  // Le stime tornano piano verso 0 se non succede nulla: un punto ogni `ritorno` giorni senza fatti con quella
  // fazione; l'odio più piano (×2), e chi è stato tradito non dimentica (la stima negativa resta).
  ritorno: 150, ritornoOdio: 2,
  // Quanto muove la stima (riferimento per incarichi ed eventi; i contenuti li scrive la sessione Missioni).
  azioni: {
    incarico: { 1: 1, 2: 1, 3: 1, 4: 2, 5: 2 },   // compiuto, per rischio; fallito −1, abbandonato −1 (RINUNCIA)
    difesa: 2,          // combattere per la fazione in una sua guerra (battaglia, assedio, villaggio difeso)
    soldati: -1,        // battere i suoi soldati (−2 se in una sua terra, alla porta)
    rivale: -1,         // lavorare per una sua rivale, quando lo viene a sapere
    tradimento: -3,     // e −2 ai suoi alleati (GIURAMENTO.tradimento)
    dono: 1,            // un dono di 30 oro o più (una volta per Diario)
  },
};
/** Il grado di una stima: { nome, prezzi, contratti, corte, guardie, taglia }. */
export function gradoDi(rep = 0) {
  const R = REPUTAZIONE, v = Math.max(R.minimo, Math.min(R.massimo, Math.round(rep)));
  let nome = R.gradi[0][1];
  for (const [da, n] of R.gradi) if (v >= da) nome = n;
  return { stima: v, nome, prezzi: R.prezzi[v], contratti: R.contratti[v], corte: R.corte[v], guardie: R.guardie[v], taglia: v <= R.taglia.da };
}
/**
 * La stima dopo `giorni` senza fatti con la fazione: torna verso 0 di un punto ogni REPUTAZIONE.ritorno giorni (l'odio
 * ogni ritorno × ritornoOdio); `tradita`: la casata tradita non dimentica (sotto 0 non risale da sola).
 */
export function stimaNelTempo(rep, giorni, tradita = false) {
  const R = REPUTAZIONE;
  if (rep > 0) return Math.max(0, rep - Math.floor(giorni / R.ritorno));
  if (rep < 0 && !tradita) return Math.min(0, rep + Math.floor(giorni / (R.ritorno * R.ritornoOdio)));
  return rep;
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
