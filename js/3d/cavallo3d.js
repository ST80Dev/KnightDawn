// Knight Dawn — cavallo 3D (milestone «Cavallo», docs/ESPLORAZIONE_3D.md; budget in docs/PRESTAZIONI.md, passo 6)
// Modello simil-realistico costruito via codice (sezioni ovali lungo curve, normali lisce), come il cavaliere.
//
// Passo 1: modello fermo accanto al cavaliere, appoggiato sul terreno (zoccoli con IK a due ossa), coda e testa
// che si muovono piano. Passo 2: segue il cavaliere a piedi ripercorrendo le sue tracce (o dritto, se la linea è
// libera), con passo, trotto e galoppo animati; da fermo bruca o lo guarda; bloccato aspetta; col fischio (F) arriva o
// ricompare fuori dall'inquadratura. La sella (montare, andature comandate) nel passo 3.
//
// Convenzioni come il cavaliere: origine a terra sotto il centro del corpo, asse Y in alto, il cavallo guarda
// verso +Z locale; rotazione intorno a X: angolo negativo = in avanti (in su per collo e coda), positivo = indietro.
//
// Budget: ≤ 6.000 triangoli e ≤ 12 oggetti. Dal 22/12/2026 il corpo è UNA SkinnedMesh legata agli snodi animati (corpo,
// collo, testa, coda, 4 gambe × 2), colori nei vertici e grana del pelo da codice: una chiamata (prima una per snodo).

import * as THREE from 'three';

const PAL = (typeof PALETTE !== 'undefined') ? PALETTE : {};

export const CAVALLO_CFG = {
  raggio: 0.45,       // m: ingombro di ognuno dei due cerchi (petto e groppa) contro mura, tronchi e cavaliere
  semiAsse: 0.55,     // m: distanza dei due cerchi dal centro, lungo l'asse del corpo
  accanto: 2.6,       // m: di lato al cavaliere, alla partenza
  pendenzaMax: 22,    // gradi: dove il cavallo può stare fermo (posto alla partenza, ricomparsa)
  // Passo 2: segue a piedi (decisioni in docs/ESPLORAZIONE_3D.md, «Cavallo»)
  distanza: 5,        // m dal cavaliere quando lo segue (4–6)
  cono: 0.5,          // rad: non sta nel cono alle spalle del cavaliere, dove guarda la camera
  diretto: 45,        // m: entro questa distanza, se la linea è libera, taglia dritto invece di seguire le tracce
  passoTraccia: 1,    // m tra due punti delle tracce
  tracce: 200,        // punti tenuti (gli ultimi ~200 m: sui pendii ripidi resta molto indietro)
  velPasso: 1.8,      // m/s
  velTrotto: 8,       // m/s: trotto più veloce (oltre, galoppo)
  velSegue: 13,       // m/s: al massimo, quando recupera
  accelerazione: 3,   // m/s²
  frenata: 5,         // m/s²
  salitaMax: 28,      // gradi nella direzione di marcia (il cavaliere: 40)
  discesaMax: 30,
  // Quando segue a piedi (decisione dell'utente, 18/12/2026): sale e scende quanto il cavaliere, oltre salitaMax e
  // discesaMax solo al passo (×1 → ×0,8 al limite; più svelto il 18/12, era ×0,5 → ×0,3) e recupera in piano. In sella no.
  pendenzaSegue: 40,  // gradi nella direzione di marcia, in salita e in discesa
  lentoRipido: [1.0, 0.8],
  vicinoTraccia: 1.2, // m: entro questa distanza dalle tracce del cavaliere una parete non lo ferma
  indietroRipido: 160,// m: dopo un pendio ripido continua a seguire fin qui (le tracce), invece di fermarsi a `indietro`
  pendenzaParete: 48, // gradi del terreno naturale: lì non entra, come il cavaliere
  gradino: 0.3,       // m: ostacoli più bassi non lo fermano (non scavalca come il cavaliere)
  attesa: 2.5,        // s bloccato prima di smettere di seguire
  indietro: 60,       // m: oltre smette di seguire e aspetta
  fischio: 250,       // m: entro questa distanza, con la strada libera, al fischio arriva
  // Fermo finché il cavaliere non si allontana (richiesta dell'utente, 28/11: avvicinarlo per montare). Zona morta tra
  // il posto in cui si ferma (~4,5 m) e riparte: dentro, non si gira né si sposta; si avvicina il cavaliere, non lui.
  riparte: 10,        // m: oltre questa distanza dal cavaliere riparte a seguirlo
  incontro: 8,        // m: se il cavaliere gli viene incontro entro questa distanza, si ferma e lo aspetta
  // Passo 3: in sella (andature riviste con l'utente il 28/11/2026: a cavallo le distanze devono sembrare più corte)
  sella: {
    vel: { passo: 2.8, trotto: 9, galoppo: 18 },   // m/s: Ctrl, normale, Shift (passo 1,8 → 2,4 il 29/11, → 2,8 e trotto 8 → 9 il 18/12)
    indietro: 1,                                    // m/s
    accelerazione: 4, frenata: 7,                   // m/s²
    giro: { passo: 1.6, trotto: 1.3, galoppo: 0.8 },// rad/s con A/D: curve più larghe al galoppo
    accelGiro: 4, arrestoGiro: 14,
    // Sguardo: la zona in cui girava solo la testa del cavaliere (29/11) è tolta il 18/12 su richiesta dell'utente
    // (per una curva secca prima girava la vista e solo dopo il cavallo): il giro va subito al cavallo.
    sguardo: { rientro: 1.5 },                      // rad/s: uno sguardo rimasto (cambio di modo) torna avanti
  },
};

// Colori (sRGB) nei vertici; il mantello, i crini e le gambe sono in MANTELLI (più sotto).
const COL = {
  zoccolo:   '#2b2520',
  occhio:    '#060403',
  cuoio:     '#4e2c14',
  gualdrappa: PAL.rossoBandiera || '#8a1010',
  orlo:      '#a8853f',     // bordo della gualdrappa (stesso ottone del cavaliere, qui come stoffa)
  ferro:     '#9aa1a8',     // staffe, morso, fibbie (Phong)
};

// Misure (m) del ronzino: ~1,45 m al garrese. Le forme sono sezioni ovali lungo curve (tubo): ogni sezione ha
// semilarghezza w e due semialtezze, hs verso la «parte alta» della curva (schiena, cresta, fronte, davanti della
// gamba) e hi verso l'opposta (ventre, gola, ganasce, tendini): così si fanno garrese, cresta, ganasce e tendini.
const CENTRO_Y = 1.12;                       // perno del corpo (beccheggio sul pendio)
const ANTERIORE = { x: 0.155, y: 0.965, z: 0.46, L1: 0.44, L2: 0.53, piede: 0 };    // gomito → ginocchio → suolo
const POSTERIORE = { x: 0.15, y: 0.975, z: -0.5, L1: 0.465, L2: 0.53, piede: -0.15 }; // grassella → garretto → suolo
const PERNO_COLLO = new THREE.Vector3(0, 1.25, 0.52);
const PERNO_CODA = new THREE.Vector3(0, 1.37, -0.82);
const PERNO_TESTA = new THREE.Vector3(0, 1.76, 0.975);              // nuca
const DIR_TESTA = new THREE.Vector3(0, -Math.sin(1.05), Math.cos(1.05));   // dalla nuca al muso, ~60° sotto l'orizzonte

// Chiavi [z, y, w, hs, hi] lungo la curva (dalla coda al petto, dalla base del collo alla nuca…)
// Rivisto con l'utente (29/11, «un cilindro orizzontale con le zampe a stecchino»): spalle e groppa più profonde e
// larghe, ventre più alto e stretto in mezzo, così le masse scendono verso le gambe.
const TRONCO = [
  [-0.88, 1.13, 0.03, 0.03, 0.03], [-0.83, 1.15, 0.14, 0.18, 0.22], [-0.7, 1.15, 0.215, 0.25, 0.32],
  [-0.5, 1.14, 0.235, 0.27, 0.36], [-0.27, 1.12, 0.215, 0.24, 0.31], [0.0, 1.12, 0.215, 0.23, 0.32],
  [0.25, 1.13, 0.215, 0.25, 0.33], [0.45, 1.12, 0.215, 0.3, 0.38], [0.62, 1.07, 0.18, 0.24, 0.3],
  [0.73, 1.02, 0.12, 0.15, 0.2], [0.77, 1.0, 0.03, 0.03, 0.03],
];
// Rivisto (29/11, «quando bruca il fondo del collo spunta dalla schiena»): il collo comincia sul suo perno e non 16 cm
// dietro, così chinandosi la base resta dentro il garrese invece di alzarsi come una leva.
const COLLO = [
  [0.52, 1.22, 0.15, 0.13, 0.2], [0.6, 1.3, 0.13, 0.14, 0.19], [0.74, 1.42, 0.105, 0.125, 0.15],
  [0.87, 1.58, 0.088, 0.1, 0.12], [0.95, 1.71, 0.085, 0.085, 0.115], [1.0, 1.78, 0.088, 0.08, 0.115],
  [1.03, 1.82, 0.045, 0.04, 0.06],
];
const CODA = [
  [-0.8, 1.38, 0.045, 0.045, 0.045], [-0.9, 1.33, 0.055, 0.055, 0.055], [-0.96, 1.2, 0.065, 0.07, 0.07],
  [-0.99, 1.0, 0.07, 0.08, 0.08], [-0.99, 0.78, 0.06, 0.07, 0.07], [-0.97, 0.62, 0.035, 0.045, 0.045],
  [-0.96, 0.56, 0.01, 0.01, 0.01],
];
// Testa: [t lungo DIR_TESTA dalla nuca, w, hs (fronte), hi (ganasce)]
// Rivista con l'utente (29/11): muso più tozzo, raccordo con il collo più tondo (niente più «due cilindri a incastro»);
// poi cranio e ganasce più larghi, canna più stretta del cranio e muso che si riallarga appena su labbra e mento.
// Rivista ancora (30/11, «testa e muso troppo piccoli e fini, il muso più grosso del tratto prima»): ~15 % più grande,
// e di profilo l'altezza scende sempre dalle ganasce al muso (niente strozzatura sulla canna): ganasce 0,27 m,
// canna 0,16, muso 0,16. In larghezza (stesso giorno, «effetto fiammifero») cresce sempre dal muso (0,14) alla canna
// (0,18) agli occhi (0,24) al cranio (0,27): niente canna più stretta del muso né fianchi incavati.
const TESTA = [
  [-0.11, 0.058, 0.058, 0.068], [-0.05, 0.102, 0.092, 0.135], [0.04, 0.13, 0.097, 0.172], [0.13, 0.133, 0.092, 0.178],
  [0.22, 0.118, 0.087, 0.142], [0.32, 0.101, 0.081, 0.108], [0.42, 0.089, 0.076, 0.092], [0.5, 0.081, 0.073, 0.089],
  [0.565, 0.076, 0.069, 0.091], [0.62, 0.071, 0.061, 0.081], [0.655, 0.05, 0.039, 0.051], [0.67, 0.012, 0.008, 0.01],
];
// Gambe: [dy dal perno, dz, w, hs (davanti), hi (dietro)]
// Rivisto con l'utente (29/11): la parte larga (avambraccio, coscia) arriva fin sotto il ventre, dove la gamba esce dal
// corpo, invece di restare nascosta dentro: la giunzione si vede tonda e non come un piolo che entra in un foro.
const ALTA_ANT = [[0.15, 0, 0.08, 0.1, 0.1], [0.05, 0, 0.1, 0.125, 0.115], [-0.1, 0, 0.098, 0.12, 0.1],
  [-0.22, 0, 0.08, 0.09, 0.075], [-0.33, 0, 0.056, 0.056, 0.048], [-0.42, 0, 0.052, 0.052, 0.046], [-0.465, 0, 0.03, 0.03, 0.03]];
const ALTA_POST = [[0.2, 0, 0.1, 0.14, 0.14], [0.08, 0, 0.12, 0.14, 0.18], [-0.08, 0, 0.115, 0.11, 0.165],
  [-0.2, 0, 0.095, 0.08, 0.13], [-0.32, 0, 0.068, 0.055, 0.085], [-0.42, 0, 0.055, 0.05, 0.065], [-0.465, 0, 0.05, 0.045, 0.055],
  [-0.5, 0, 0.03, 0.03, 0.03]];
const STINCO = [[-0.06, 0, 0.045, 0.04, 0.05], [-0.14, 0, 0.035, 0.031, 0.052], [-0.27, 0, 0.035, 0.032, 0.054],
  [-0.325, 0.005, 0.044, 0.043, 0.055], [-0.37, 0.018, 0.036, 0.036, 0.036], [-0.415, 0.03, 0.042, 0.04, 0.04],
  [-0.445, 0.035, 0.046, 0.045, 0.045]];
const BASSA_ANT = [[0.04, 0, 0.048, 0.048, 0.046], [0.0, 0, 0.058, 0.058, 0.055], ...STINCO];
const BASSA_POST = [[0.04, 0, 0.055, 0.05, 0.08], [0.0, 0, 0.062, 0.056, 0.09], [-0.05, 0, 0.05, 0.042, 0.068], ...STINCO.slice(1)];

// ─── Pezzi: geometrie in coordinate di riposo (a terra, centro del corpo), poi unite per snodo ───────────────

/** Solido di rotazione attorno a Y. profilo: [[raggio, y], ...]; sx/sz schiacciano la sezione. */
function tornio(profilo, { seg = 16, sx = 1, sz = 1 } = {}) {
  const geo = new THREE.LatheGeometry(profilo.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  geo.scale(sx, 1, sz);
  geo.computeVertexNormals();
  return geo;
}

const _X = new THREE.Vector3(1, 0, 0);
/**
 * Tubo a sezioni ovali lungo una curva nel piano YZ (eventualmente spostata in x).
 * chiavi: [{ x, y, z, w, hs, hi }] in ordine; n sezioni ricampionate, seg punti per sezione.
 * La «parte alta» della sezione è cross(tangente, X): sopra per una curva che va avanti, davanti per una che scende.
 * arco: [a0, a1] per una superficie aperta (es. la gualdrappa); altrimenti chiusa, con i tappi.
 * Restituisce la geometria e le sezioni campionate (centro, alto, w, hs, hi).
 */
function tubo(chiavi, { n = 16, seg = 14, arco = null, tappi = true, gonfia = 0 } = {}) {
  const pos = new THREE.CatmullRomCurve3(chiavi.map((k) => new THREE.Vector3(k.x || 0, k.y, k.z)), false, 'centripetal');
  const dim = new THREE.CatmullRomCurve3(chiavi.map((k) => new THREE.Vector3(k.w, k.hs, k.hi)));
  const chiuso = !arco;
  const m = chiuso ? seg : seg + 1;
  const v = [], sezioni = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const c = pos.getPoint(u), t = pos.getTangent(u), d = dim.getPoint(u);
    const alto = new THREE.Vector3().crossVectors(t, _X).normalize();
    const w = d.x + gonfia, hs = d.y + gonfia, hi = d.z + gonfia;
    sezioni.push({ c, alto, t, w, hs, hi });
    for (let j = 0; j < m; j++) {
      const a = chiuso ? (j / seg) * Math.PI * 2 : arco[0] + (arco[1] - arco[0]) * (j / seg);
      const s = Math.sin(a);
      v.push(c.x + w * Math.cos(a), c.y + alto.y * s * (s > 0 ? hs : hi), c.z + alto.z * s * (s > 0 ? hs : hi));
    }
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < (chiuso ? seg : seg); j++) {
      const j1 = chiuso ? (j + 1) % seg : j + 1;
      const a = i * m + j, b = i * m + j1, c = (i + 1) * m + j, d = (i + 1) * m + j1;
      idx.push(a, c, b, b, c, d);
    }
  }
  // Verso delle facce laterali: se puntano dentro, si girano tutte
  const P = (q) => new THREE.Vector3(v[q * 3], v[q * 3 + 1], v[q * 3 + 2]);
  const fuori = (q0, q1, q2, rif) => {
    const A = P(q0);
    return P(q1).sub(A).cross(P(q2).sub(A)).dot(rif) >= 0;
  };
  const im = Math.floor(n / 2) * m + Math.floor(seg / 4);
  const k0 = idx.findIndex((q, k) => k % 3 === 0 && q === im);
  if (k0 >= 0 && !fuori(idx[k0], idx[k0 + 1], idx[k0 + 2], P(idx[k0]).sub(sezioni[Math.floor(n / 2)].c))) {
    for (let k = 0; k < idx.length; k += 3) { const q = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = q; }
  }
  // Tappi alle estremità, ogni triangolo rivolto verso l'esterno (lungo la tangente)
  if (chiuso && tappi) {
    for (const [i, verso] of [[0, -1], [n - 1, 1]]) {
      const s = sezioni[i], k = v.length / 3;
      v.push(s.c.x + s.t.x * 0.004 * verso, s.c.y + s.t.y * 0.004 * verso, s.c.z + s.t.z * 0.004 * verso);
      const rif = s.t.clone().multiplyScalar(verso);
      for (let j = 0; j < seg; j++) {
        const a = i * m + j, b = i * m + (j + 1) % seg;
        if (fuori(k, a, b, rif)) idx.push(k, a, b); else idx.push(k, b, a);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { geo, sezioni };
}

// ─── Corpo (22/12/2026, dagli esempi di figure, «un compromesso tendendo all'attuale»): una superficie continua legata agli
// snodi di sempre (SkinnedMesh: le ossa sono i gruppi di corpo, collo, testa, coda e gambe), con pesi sfumati alle giunture,
// così spalla, gomito, ginocchio, garretto e nuca si piegano senza fessure. Sezioni non ovali (superellissi) e muscoli
// appena accennati; grana del pelo disegnata dal codice. Una chiamata per tutto il corpo invece di una per snodo.

const chiaviZY = (lista, x = 0) => lista.map(([z, y, w, hs, hi]) => ({ x, y, z, w, hs, hi }));
const chiaviGamba = (lista, G, lato) => lista.map(([dy, dz, w, hs, hi]) =>
  ({ x: G.x * lato, y: G.y + dy, z: G.z + dz, w, hs, hi }));
const puntoTesta = (t) => PERNO_TESTA.clone().addScaledVector(DIR_TESTA, t);

// Sezione del tronco più vicina a una z (per appoggiare la sella del cavaliere e le redini)
let _sezTronco = null;
function sezioneTronco(z) {
  if (!_sezTronco) _sezTronco = tubo(chiaviZY(TRONCO), { n: 120, seg: 4 }).sezioni;
  let best = _sezTronco[0];
  for (const s of _sezTronco) if (Math.abs(s.c.z - z) < Math.abs(best.c.z - z)) best = s;
  return best;
}

/**
 * Mantelli naturali e smorzati (richiesta dell'utente, 22/12/2026: «quel marrone acceso è un po' irreale»):
 * [nome, mantello, crini, gambe, muso]. Anche per i cavalli dei carri (carri3d.js).
 */
export const MANTELLI = [
  ['baio', '#5a3c2a', '#1a1512', '#1d1714', '#3a2a20'],
  ['baio scuro', '#3f2c21', '#15110e', '#171310', '#2c2019'],
  ['sauro', '#6b4a33', '#5b3b26', '#5e4130', '#4a3324'],
  ['sauro slavato', '#78583c', '#a8916c', '#664a33', '#523b2a'],
  ['morello', '#221e1b', '#141210', '#171513', '#1e1a17'],
  ['grigio', '#8a8681', '#5c5853', '#55514d', '#4a4643'],
  ['grigio chiaro', '#a19d96', '#77726b', '#6b6762', '#5a5652'],
  ['roano', '#6c5d53', '#2a221d', '#2b241f', '#3d332d'],
];

// Grana: atlante in scala di grigi di 4 riquadri ripetibili (0 stoffa · 1 cuoio e zoccolo · 2 pelo · 3 crini), usato come
// colore e come rilievo; i colori stanno nei vertici. Si fa una volta, al primo cavallo.
const Q = { stoffa: 0, cuoio: 1, pelo: 2, crini: 3 };
const TAU = Math.PI * 2;
const liscio = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (q) => Math.exp(-q);
let _atlante = null;
function atlante() {
  if (_atlante) return _atlante;
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = 2 * N;
  const g = c.getContext('2d'), img = g.createImageData(2 * N, 2 * N);
  const onde = (seme, n, fu, fv) => {          // rumore ripetibile: onde con frequenze intere
    let s = seme * 9301 + 49297;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: n }, () => [Math.round((r() - 0.5) * 2 * fu) || 1, Math.round((r() - 0.5) * 2 * fv), r() * TAU, 0.5 + r()]);
  };
  const somma = (W, u, v) => { let t = 0, a = 0; for (const [p, q, f, k] of W) { t += k * Math.sin(TAU * (p * u + q * v) + f); a += k; } return t / a; };
  const lento = onde(1, 10, 3, 3), fibra = onde(2, 18, 2, 40), pelo = onde(3, 26, 4, 70), crini = onde(4, 22, 1, 90), macchie = onde(5, 14, 7, 7);
  const tono = [
    (u, v) => { const F = 48, iu = Math.floor(u * F), iv = Math.floor(v * F), sopra = (iu + iv) % 2;
      return 0.86 + 0.08 * (sopra ? Math.sin(Math.PI * (v * F - iv)) : Math.sin(Math.PI * (u * F - iu))) + 0.04 * somma(fibra, u, v); },
    (u, v) => 0.92 + 0.04 * somma(macchie, u, v) + 0.03 * somma(lento, u, v),
    (u, v) => 0.92 + 0.05 * somma(pelo, u, v) + 0.03 * somma(lento, u, v),
    (u, v) => 0.84 + 0.13 * somma(crini, u, v) + 0.03 * somma(lento, u, v),
  ];
  for (let q = 0; q < 4; q++) {
    const x0 = (q % 2) * N, y0 = q < 2 ? N : 0;          // la v della texture sale verso l'alto della tela
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const t = Math.min(1, Math.max(0, tono[q](i / N, 1 - (j + 1) / N))) * 255;
      const k = ((y0 + j) * 2 * N + x0 + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = t; img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  _atlante = new THREE.CanvasTexture(c);
  _atlante.colorSpace = THREE.SRGBColorSpace;
  _atlante.anisotropy = 4;
  return _atlante;
}
// Il campionamento ripete la uv dentro il riquadro del vertice (aQuad), con le derivate della uv intera (niente cuciture).
let _materialeCorpo = null;
function materialeCorpo() {
  if (_materialeCorpo) return _materialeCorpo;
  const tex = atlante();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex, bumpMap: tex, bumpScale: 0.6 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aQuad;\nvarying float vQuad;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvQuad = aQuad;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vQuad;
        vec4 kdAtlante(sampler2D t, vec2 uv) {
          vec2 o = vec2(mod(vQuad, 2.0), floor(vQuad * 0.5 + 0.01)) * 0.5;
          return textureGrad(t, o + fract(uv) * 0.5, dFdx(uv) * 0.5, dFdy(uv) * 0.5);
        }`)
      .replace('#include <map_fragment>', 'diffuseColor *= kdAtlante(map, vMapUv);')
      .replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment.replaceAll('texture2D( bumpMap,', 'kdAtlante( bumpMap,'));
  };
  m.customProgramCacheKey = () => 'kd-cavallo-corpo';
  m.userData.condivisa = true;          // libera() di main.js non lo cancella: lo usano tutti i cavalli
  _materialeCorpo = m;
  return m;
}

/**
 * Griglia di anelli (s) × giro (a) da punto(s, a): posizioni, normali lisce (cucitura e punte saldate), uv (u lungo s in
 * m / scalaU, v intera sul giro) e (s, a) di ogni vertice. sposta(p, n, s, a) → m lungo la normale.
 */
function griglia(ns, na, punto, { scalaU = 0.25, giri = null, sposta = null } = {}) {
  const P = [], S = [];
  for (let i = 0; i <= ns; i++) for (let j = 0; j <= na; j++) {
    const s = i / ns, a = (j / na) * TAU;
    P.push(j === na ? P[i * (na + 1)].clone() : punto(s, a));
    S.push([s, a]);
  }
  const idx = [];
  for (let i = 0; i < ns; i++) for (let j = 0; j < na; j++) {
    const a = i * (na + 1) + j, b = a + 1, c = a + na + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const im = Math.floor(ns / 2) * (na + 1), centro = new THREE.Vector3();
  for (let j = 0; j < na; j++) centro.add(P[im + j]);
  centro.multiplyScalar(1 / na);
  const k0 = Math.floor(ns / 2) * na * 6, A = P[idx[k0]], B = P[idx[k0 + 1]], C = P[idx[k0 + 2]];
  if (B.clone().sub(A).cross(C.clone().sub(A)).dot(A.clone().sub(centro)) < 0) {
    for (let k = 0; k < idx.length; k += 3) { const q = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = q; }
  }
  const normali = () => {
    const N = P.map(() => new THREE.Vector3()), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), f = new THREE.Vector3();
    for (let k = 0; k < idx.length; k += 3) {
      const [a, b, c] = [idx[k], idx[k + 1], idx[k + 2]];
      f.crossVectors(e1.subVectors(P[b], P[a]), e2.subVectors(P[c], P[a]));
      N[a].add(f); N[b].add(f); N[c].add(f);
    }
    for (let i = 0; i <= ns; i++) { const a = i * (na + 1), b = a + na; N[a].add(N[b]); N[b].copy(N[a]); }
    for (const i of [0, ns]) {
      const r0 = i * (na + 1);
      if (P[r0].distanceTo(P[r0 + Math.floor(na / 2)]) > 1e-4) continue;
      const m = new THREE.Vector3();
      for (let j = 0; j <= na; j++) m.add(N[r0 + j]);
      for (let j = 0; j <= na; j++) N[r0 + j].copy(m);
    }
    for (const n of N) n.normalize();
    return N;
  };
  let N = normali();
  if (sposta) {
    for (let k = 0; k < P.length; k++) P[k].addScaledVector(N[k], sposta(P[k], N[k], S[k][0], S[k][1]));
    N = normali();
  }
  const L = [0];
  for (let i = 1; i <= ns; i++) {
    let d = 0, n = 0;
    for (let j = 0; j < na; j += Math.max(1, Math.floor(na / 4))) { d += P[i * (na + 1) + j].distanceTo(P[(i - 1) * (na + 1) + j]); n++; }
    L.push(L[i - 1] + d / n);
  }
  let circ = 0;
  for (let j = 0; j < na; j++) circ += P[im + j].distanceTo(P[im + j + 1]);
  const kv = giri ?? Math.max(1, Math.round(circ / scalaU));
  const UV = S.map(([, a], k) => [L[Math.floor(k / (na + 1))] / scalaU, (a / TAU) * kv]);
  return { P, N, S, UV, idx };
}

/** Raccolta delle parti in una geometria sola con colori, riquadro della grana e pesi delle ossa (al più 4). */
function raccolta() {
  const parti = [];
  return {
    add(g, { quad, colore, pesi, nome = null }) { parti.push({ g, quad, colore, pesi, nome }); },
    geometria() {
      const n = parti.reduce((t, x) => t + x.g.P.length, 0);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
      const quad = new Float32Array(n), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), idx = [], nomi = {};
      let o = 0;
      const c = new THREE.Color();
      for (const { g, quad: q, colore, pesi, nome } of parti) {
        for (const t of nome ?? []) (nomi[t] ??= []).push([o, g.P.length]);
        for (let k = 0; k < g.P.length; k++) {
          const p = g.P[k], nn = g.N[k], [s, a] = g.S[k], v = o + k;
          pos.set([p.x, p.y, p.z], v * 3); nor.set([nn.x, nn.y, nn.z], v * 3); uv.set(g.UV[k], v * 2);
          const cc = typeof colore === 'function' ? colore(p, nn, s, a) : c.set(colore);
          col.set([cc.r, cc.g, cc.b], v * 3);
          quad[v] = q;
          const w = (typeof pesi === 'function' ? pesi(p, s, a) : pesi).filter(([, x]) => x > 1e-3).slice(0, 4);
          const tot = w.reduce((t, [, x]) => t + x, 0) || 1;
          w.forEach(([b, x], i) => { si[v * 4 + i] = b; sw[v * 4 + i] = x / tot; });
        }
        for (const i of g.idx) idx.push(i + o);
        o += g.P.length;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aQuad', new THREE.BufferAttribute(quad, 1));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      geo.setIndex(new THREE.Uint16BufferAttribute(idx, 1));
      geo.userData.parti = nomi;
      return geo;
    },
  };
}
/** Pesi sfumati fra due ossa lungo x, da `da` a `fino`. */
const sfuma = (a, b, x, da, fino) => { const t = liscio(da, fino, x); return [[a, 1 - t], [b, t]]; };
/** Superellisse: esponente > 2 più squadrata. */
const se = (c, e) => Math.sign(c) * Math.abs(c) ** (2 / e);
/** Tabella interpolata (Catmull-Rom) sulla prima colonna. */
function tabella(righe) {
  righe = [...righe].sort((p, q) => p[0] - q[0]);
  return (x) => {
    let i = 0;
    while (i < righe.length - 2 && righe[i + 1][0] < x) i++;
    const r0 = righe[Math.max(0, i - 1)], r1 = righe[i], r2 = righe[i + 1], r3 = righe[Math.min(righe.length - 1, i + 2)];
    const t = Math.min(1, Math.max(0, (x - r1[0]) / (r2[0] - r1[0] || 1))), t2 = t * t, t3 = t2 * t;
    return r1.map((_, k) => 0.5 * ((2 * r1[k]) + (-r0[k] + r2[k]) * t + (2 * r0[k] - 5 * r1[k] + 4 * r2[k] - r3[k]) * t2
      + (-r0[k] + 3 * r1[k] - 3 * r2[k] + r3[k]) * t3));
  };
}

// Ossa: 0 corpo · 1 collo · 2 testa · 3 coda · gambe: alta 4 + 2i, bassa 5 + 2i (anteriori S, D, posteriori S, D)
const OC = { corpo: 0, collo: 1, testa: 2, coda: 3 };
// Tronco del corpo: le misure di TRONCO (che restano per la sella del cavaliere), con la groppa più tonda fino alla natica
// e il ventre che risale verso i fianchi (22/12/2026)
const TRONCO_T = tabella([
  [-0.9, 1.16, 0.02, 0.02, 0.02], [-0.86, 1.17, 0.12, 0.15, 0.17], [-0.78, 1.16, 0.19, 0.22, 0.27], [-0.62, 1.15, 0.225, 0.25, 0.33],
  [-0.45, 1.14, 0.225, 0.25, 0.3], [-0.27, 1.12, 0.21, 0.24, 0.27], [0.0, 1.12, 0.215, 0.23, 0.31], [0.25, 1.13, 0.215, 0.25, 0.34],
  [0.45, 1.12, 0.215, 0.3, 0.38], [0.62, 1.07, 0.18, 0.24, 0.3], [0.73, 1.02, 0.12, 0.15, 0.2], [0.77, 1.0, 0.03, 0.03, 0.03],
]);
const Z_TRONCO = [-0.9, 0.77];
// Rilievi anatomici, appena accennati: [x, y, z, rx, ry, rz, ampiezza] (x > 0 a sinistra, a destra un poco diversi)
const RILIEVI = [
  [0.0, 1.43, 0.36, 0.035, 0.05, 0.12, 0.016],     // garrese
  [0.17, 1.17, 0.48, 0.06, 0.09, 0.07, 0.015],     // spalla
  [0.175, 1.04, 0.57, 0.05, 0.07, 0.05, 0.014],    // punta della spalla
  [0.19, 0.98, 0.44, 0.05, 0.07, 0.07, 0.016],     // tricipite
  [0.06, 0.93, 0.70, 0.045, 0.08, 0.05, 0.014],    // pettorale
  [0.20, 0.92, 0.31, 0.04, 0.06, 0.04, -0.01],     // incavo dietro il gomito
  [0.19, 1.18, -0.20, 0.06, 0.06, 0.07, -0.011],   // fossa del fianco
  [0.185, 1.31, -0.36, 0.035, 0.035, 0.04, 0.014], // punta dell'anca
  [0.13, 1.33, -0.60, 0.08, 0.06, 0.12, 0.014],    // groppa
  [0.17, 1.12, -0.62, 0.06, 0.09, 0.08, 0.016],    // coscia
  [0.17, 0.96, -0.40, 0.04, 0.05, 0.05, 0.012],    // grassella
  [0.0, 0.84, -0.05, 0.12, 0.04, 0.25, 0.008],     // ventre
];
function rilievi(p) {
  let d = 0;
  for (const [rx, ry, rz, ax, ay, az, amp] of RILIEVI) {
    for (const [sx, k] of [[1, 1], [-1, 0.85]]) {
      if (rx === 0 && sx < 0) continue;
      const q = ((p.x - rx * sx) / ax) ** 2 + ((p.y - ry) / ay) ** 2 + ((p.z - rz) / az) ** 2;
      if (q < 9) d += amp * k * Math.exp(-q);
    }
  }
  return d;
}
/** Superficie del tronco alla z e all'angolo a (0 = fianco sinistro, π/2 = schiena). */
function superficieTronco(z, a) {
  const [, y, w, hs, hi] = TRONCO_T(z), sa = Math.sin(a), ca = Math.cos(a);
  const groppa = liscio(-0.3, -0.6, z), botte = liscio(-0.45, -0.2, z) * liscio(0.45, 0.2, z);
  const e = sa > 0 ? 2.2 + 0.2 * groppa : 2.0;
  const k = 0.06 * groppa - 0.04 * botte;
  return new THREE.Vector3(w * se(ca, e) * (1 + k * sa), y + (sa > 0 ? hs : hi) * se(sa, e), z);
}

/**
 * Geometria del corpo con il mantello `m` (riga di MANTELLI).
 * opz.dettaglio: 1 il cavallo del cavaliere (~6.000 triangoli); ~0,45 per i cavalli dei carri (istanze).
 * opz.basi: colori al posto di quelli veri (i carri vi leggono i pesi di mantello, crini e stoffa: carri3d.js).
 * opz.finimenti: false senza testiera né morso (carri).
 * Le parti portano etichette (userData.parti: etichetta → [[primo vertice, quanti], ...]): gualdrappa, sella, cuoio, ferro,
 * zoccolo, orecchie.
 */
function geometriaCorpo(m, { dettaglio = 1, basi = null, finimenti = true } = {}) {
  const R = raccolta();
  const C = (h) => new THREE.Color(h);
  const k = (n, min = 2) => Math.max(min, Math.round(n * dettaglio));
  const B = basi ?? {};
  const mantello = B.mantello ?? C(m[1]), crini = B.crini ?? C(m[2]), gambe = B.gambe ?? C(m[3]), muso = B.muso ?? C(m[4]);
  const zoccolo = C(COL.zoccolo), occhio = B.occhio ?? C(COL.occhio), cuoio = C(COL.cuoio);
  const gualdrappa = B.gualdrappa ?? C(COL.gualdrappa), orlo = B.orlo ?? C(COL.orlo), ferro = C(COL.ferro);
  const _c = new THREE.Color(), X = new THREE.Vector3(1, 0, 0);
  // facce in basso più scure (ventre, gola, interno delle gambe), schiena appena più scura, qualche macchia larga
  const pelo = (p, n, base) => _c.copy(base).multiplyScalar((0.66 + 0.34 * (0.5 + 0.5 * n.y)) * (1 - 0.05 * liscio(1.25, 1.45, p.y))
    * (1 + 0.05 * Math.sin(p.x * 13 + p.z * 7) * Math.sin(p.y * 11 - p.z * 5)));
  const crine = (p, n) => _c.copy(crini).multiplyScalar(0.8 + 0.4 * (0.5 + 0.5 * n.y));

  // ── Tronco: groppa tonda fino alla natica, ventre che risale verso i fianchi; chiuso in punta alle estremità ──
  const tronco = griglia(k(28, 10), k(22, 10), (s, a) => {
    const z = Z_TRONCO[0] + s * (Z_TRONCO[1] - Z_TRONCO[0]);
    return s < 1e-6 || s > 1 - 1e-6 ? new THREE.Vector3(0, TRONCO_T(z)[1], z) : superficieTronco(z, a);
  }, { scalaU: 0.3, sposta: (p) => rilievi(p) });
  R.add(tronco, { quad: Q.pelo, colore: (p, n) => pelo(p, n, mantello), pesi: [[OC.corpo, 1]] });

  // ── Collo arcuato: la linea della cresta sale curva dal garrese alla nuca, quella della gola è quasi dritta; la base,
  // larga, entra nel garrese e nel petto. Ogni sezione sta fra le due linee (niente tubo dritto). ──
  const cresta = new THREE.CatmullRomCurve3([[0.2, 1.4], [0.38, 1.47], [0.56, 1.565], [0.72, 1.68], [0.85, 1.775], [0.95, 1.84],
    [1.01, 1.865]].map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const gola = new THREE.CatmullRomCurve3([[0.58, 0.98], [0.74, 1.08], [0.84, 1.27], [0.9, 1.45], [0.95, 1.6], [1.0, 1.7]]
    .map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const LARGO = tabella([[0, 0.19], [0.2, 0.16], [0.4, 0.125], [0.6, 0.1], [0.8, 0.088], [0.92, 0.084], [1, 0.062]]);
  const sezioneCollo = (s, a, gonfia = 0) => {
    const T = cresta.getPoint(s), G = gola.getPoint(s), c = T.clone().add(G).multiplyScalar(0.5);
    const su = T.clone().sub(G), h = su.length() / 2 + gonfia;
    su.normalize();
    const sa = Math.sin(a), ca = Math.cos(a), e = sa > 0 ? 2.4 : 2.0;
    return c.addScaledVector(X, (LARGO(s)[1] + gonfia) * se(ca, e)).addScaledVector(su, h * se(sa, e));
  };
  let sNuca = 0;
  for (let i = 0, dm = Infinity; i <= 100; i++) {
    const c = cresta.getPoint(i / 100).add(gola.getPoint(i / 100)).multiplyScalar(0.5), d = c.distanceTo(PERNO_TESTA);
    if (d < dm) { dm = d; sNuca = i / 100; }
  }
  const collo = griglia(k(18, 8), k(16, 8), (s, a) => sezioneCollo(s, a), {
    scalaU: 0.3,
    sposta: (p, n, s, a) => -0.005 * gauss(((Math.sin(a) + 0.4) / 0.2) ** 2) * liscio(0.3, 0.5, s) * liscio(0.95, 0.75, s),   // solco della giugulare
  });
  R.add(collo, {
    quad: Q.pelo, colore: (p, n) => pelo(p, n, mantello),
    pesi: (p, s) => (s < sNuca - 0.1 ? sfuma(OC.corpo, OC.collo, s, 0.06, 0.26) : sfuma(OC.collo, OC.testa, s, sNuca - 0.07, sNuca + 0.02)),
  });

  // ── Testa vera: fronte piatta e larga, ganasce tonde e grandi sotto, canna che si stringe, muso che si riallarga sulle
  // narici, labbra e mento; profilo appena convesso; gola stretta all'attacco col collo ──
  const TESTA_N = tabella([
    [-0.12, 0.05, 0.05, 0.05], [-0.06, 0.096, 0.086, 0.085], [0.0, 0.118, 0.095, 0.11], [0.06, 0.128, 0.098, 0.168],
    [0.13, 0.131, 0.095, 0.178], [0.2, 0.121, 0.09, 0.15], [0.28, 0.101, 0.084, 0.108], [0.38, 0.086, 0.08, 0.088],
    [0.47, 0.077, 0.075, 0.082], [0.55, 0.082, 0.073, 0.085], [0.61, 0.089, 0.068, 0.084], [0.65, 0.078, 0.055, 0.07],
    [0.68, 0.03, 0.02, 0.03],
  ]);
  const alto = new THREE.Vector3().crossVectors(DIR_TESTA, X).normalize();
  const T0 = -0.12, T1 = 0.68;
  const asse = (t) => puntoTesta(t).addScaledVector(alto, 0.009 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.12) / 0.48))));  // profilo convesso
  const sezioneTesta = (t, a, gonfia = 0) => {
    const [, w, hs, hi] = TESTA_N(t), sa = Math.sin(a), ca = Math.cos(a), e = sa > 0 ? 2.8 : 2.0;
    const ganascia = gauss(((t - 0.1) / 0.08) ** 2) * Math.max(0, -sa) ** 1.5;          // ganasce: rotonde, larghe in basso
    return asse(t).addScaledVector(X, (w + 0.022 * ganascia + gonfia) * se(ca, e)).addScaledVector(alto, ((sa > 0 ? hs : hi) + gonfia) * se(sa, e));
  };
  const lato = (a, a0, ra) => { let x = a - a0; x = Math.atan2(Math.sin(x), Math.cos(x)); return (x / ra) ** 2; };
  const testa = griglia(k(22, 10), k(18, 10), (s, a) => {
    const t = T0 + s * (T1 - T0);
    return s < 1e-6 || s > 1 - 1e-6 ? asse(t) : sezioneTesta(t, a);
  }, {
    scalaU: 0.25,
    sposta: (p, n, s, a) => {
      const t = T0 + s * (T1 - T0);
      let d = 0;
      for (const ao of [0.55, Math.PI - 0.55]) {
        d += 0.01 * gauss(lato(a, ao + (ao < 1 ? 0.12 : -0.12), 0.22) + ((t - 0.13) / 0.035) ** 2);   // arcata sopra l'occhio
        d += 0.007 * gauss(lato(a, ao, 0.13) + ((t - 0.165) / 0.02) ** 2);                            // occhio
        d -= 0.006 * gauss(lato(a, ao - (ao < 1 ? 0.05 : -0.05), 0.28) + ((t - 0.06) / 0.03) ** 2);   // fossa sopra l'occhio
      }
      for (const ac of [0.08, Math.PI - 0.08]) d += 0.005 * gauss(lato(a, ac, 0.12) + ((t - 0.3) / 0.08) ** 2);   // cresta facciale
      for (const an of [1.0, Math.PI - 1.0]) {
        d -= 0.013 * gauss(lato(a, an, 0.17) + ((t - 0.615) / 0.02) ** 2);                            // narici
        d += 0.006 * gauss(lato(a, an + (an < 2 ? 0.2 : -0.2), 0.22) + ((t - 0.6) / 0.03) ** 2);      // ala della narice
      }
      d -= 0.004 * gauss(((Math.sin(a) + 0.05) / 0.12) ** 2 + ((t - 0.64) / 0.012) ** 2) * Math.abs(Math.cos(a));   // bocca
      d += 0.007 * gauss(((Math.sin(a) + 1) / 0.4) ** 2 + ((t - 0.6) / 0.025) ** 2);                // mento
      return d;
    },
  });
  R.add(testa, {
    quad: Q.pelo,
    colore: (p, n, s, a) => {
      const t = T0 + s * (T1 - T0), c = pelo(p, n, mantello).lerp(muso, liscio(0.46, 0.6, t));
      for (const ao of [0.55, Math.PI - 0.55]) c.lerp(occhio, Math.min(1, 1.4 * gauss(lato(a, ao, 0.13) + ((t - 0.165) / 0.018) ** 2)));
      for (const an of [1.0, Math.PI - 1.0]) c.lerp(occhio, Math.min(0.85, 1.3 * gauss(lato(a, an, 0.13) + ((t - 0.615) / 0.014) ** 2)));
      return c;
    },
    pesi: [[OC.testa, 1]],
  });
  // Orecchie: foglie incavate davanti, ritte sulla nuca
  for (const sx of [-1, 1]) {
    const base = new THREE.Vector3(0.054 * sx, PERNO_TESTA.y + 0.055, PERNO_TESTA.z + 0.03);
    const dir = new THREE.Vector3(0.22 * sx, 1, sx > 0 ? 0.2 : -0.04).normalize();
    const lat = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 0, 1)).normalize();
    const av = new THREE.Vector3().crossVectors(lat, dir).normalize();
    const orecchio = griglia(k(5, 3), k(6, 4), (s, a) => {
      const larg = 0.032 * Math.sin(Math.PI * Math.min(1, 0.15 + s * 0.9)) * (1 - 0.25 * s) + 0.0015, ca = Math.cos(a), sa = Math.sin(a);
      const spess = 0.011 * (1 - s) + 0.002, conca = sa > 0 ? -0.3 * larg * (1 - ca * ca) : 0;
      return base.clone().addScaledVector(dir, s * 0.125).addScaledVector(lat, larg * ca).addScaledVector(av, sa * spess + conca);
    }, { scalaU: 0.1 });
    R.add(orecchio, { quad: Q.pelo, nome: ['orecchie'], colore: (p, n) => pelo(p, n, mantello).multiplyScalar(0.9), pesi: [[OC.testa, 1]] });
  }
  // Finimenti: frontale e capezzina attorno alla testa, guance lungo i lati, anelli del morso
  if (finimenti) {
    for (const [t0, t1] of [[0.035, 0.06], [0.42, 0.445]]) {
      const fascia = griglia(1, 16, (s, a) => sezioneTesta(t0 + s * (t1 - t0), a, 0.007), { scalaU: 0.1 });
      R.add(fascia, { quad: Q.cuoio, nome: ['cuoio'], colore: (p, n) => _c.copy(cuoio).multiplyScalar(0.8 + 0.2 * n.y), pesi: [[OC.testa, 1]] });
    }
    for (const sx of [-1, 1]) {
      const guancia = griglia(4, 4, (s, a) => {
        const t = 0.05 + s * 0.38, [, w] = TESTA_N(t);
        return asse(t).addScaledVector(X, sx * (w + 0.008 + 0.004 * Math.cos(a))).addScaledVector(alto, -0.01 - 0.03 * s + 0.009 * Math.sin(a));
      }, { scalaU: 0.1 });
      R.add(guancia, { quad: Q.cuoio, nome: ['cuoio'], colore: cuoio, pesi: [[OC.testa, 1]] });
      const anello = griglia(6, 4, (s, a) => {
        const u = s * TAU, [, w] = TESTA_N(0.53);
        return asse(0.53).addScaledVector(alto, -0.035 + 0.022 * Math.sin(u)).addScaledVector(DIR_TESTA, 0.022 * Math.cos(u) + 0.004 * Math.sin(a))
          .addScaledVector(X, sx * (w + 0.01 + 0.004 * Math.cos(a)));
      }, { scalaU: 0.1 });
      R.add(anello, { quad: Q.cuoio, nome: ['ferro'], colore: ferro, pesi: [[OC.testa, 1]] });
    }
  }

  // ── Criniera dalla cresta, ricadente a destra a ciocche; ciuffo sulla fronte ──
  const criniera = griglia(k(16, 6), k(6, 4), (s, a) => {
    const sc = 0.1 + s * (sNuca - 0.07), fine = 1 - liscio(0.9, 1, s);
    const T = cresta.getPoint(sc), su = T.clone().sub(gola.getPoint(sc)).normalize();
    const ciocca = 1 + 0.35 * Math.sin(s * 37) * Math.sin(s * 13 + 1);
    const cade = (0.09 + 0.03 * Math.sin(s * 3)) * ciocca * Math.min(1, s / 0.08) * fine, u = 0.5 + 0.5 * Math.cos(a);
    return T.addScaledVector(su, 0.008 - u * cade * 0.55).addScaledVector(X, -0.012 - u * 0.06 * (0.6 + 0.4 * ciocca) + 0.012 * Math.sin(a) * (1 - 0.6 * u) * fine);
  }, { scalaU: 0.15, giri: 1 });
  R.add(criniera, { quad: Q.crini, colore: crine, pesi: (p, s) => sfuma(OC.corpo, OC.collo, s, 0.0, 0.15) });
  const ciuffo = griglia(k(4, 2), k(6, 4), (s, a) => {
    const fine = 1 - liscio(0.75, 1, s), q = asse(-0.06 + s * 0.16).addScaledVector(alto, 0.075 + 0.02 * (1 - s));
    return q.addScaledVector(X, 0.04 * (1 - 0.5 * s) * fine * Math.cos(a)).addScaledVector(alto, 0.012 * Math.sin(a) * (1 - s * 0.7) * fine);
  }, { scalaU: 0.1 });
  R.add(ciuffo, { quad: Q.crini, colore: crine, pesi: [[OC.testa, 1]] });

  // ── Coda: attaccatura col pelo del mantello, poi crini che si aprono e si chiudono in punta ──
  const curvaCoda = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.36, -0.72),
    ...CODA.map(([z, y], i) => new THREE.Vector3(0.025 * Math.sin(i * 0.9) + 0.01 * i, y, z))], false, 'centripetal');
  const coda = griglia(k(14, 6), k(8, 5), (s, a) => {
    const c = curvaCoda.getPoint(s), up = new THREE.Vector3().crossVectors(curvaCoda.getTangent(s), X).normalize();
    const r = s < 0.18 ? 0.05 + 0.02 * s : (0.055 + 0.05 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s - 0.15) / 0.85))) ** 0.7) * (1 - liscio(0.85, 1, s));
    const fiocco = 1 + 0.1 * Math.sin(a * 5 + s * 20) * liscio(0.2, 0.5, s);
    return c.addScaledVector(X, r * 0.8 * Math.cos(a) * fiocco).addScaledVector(up, r * Math.sin(a) * fiocco);
  }, { scalaU: 0.15 });
  R.add(coda, { quad: Q.crini, colore: (p, n, s) => (s < 0.14 ? pelo(p, n, mantello) : crine(p, n)), pesi: (p, s) => sfuma(OC.corpo, OC.coda, s, 0.02, 0.1) });

  // ── Gambe: una superficie dal dentro del corpo allo zoccolo; avambraccio e gamba muscolosi che si assottigliano,
  // ginocchio piatto davanti e garretto con la punta, stinco col tendine, nodello, pastorale inclinato; il colore delle
  // gambe sfuma dal ginocchio in giù. Zoccolo svasato a parte. ──
  [[ANTERIORE, false, 1], [ANTERIORE, false, -1], [POSTERIORE, true, 1], [POSTERIORE, true, -1]].forEach(([G, post, sx], i) => {
    const ginocchio = G.y - G.L1;
    const alta = post
      ? [[0.24, 0, 0.12, 0.14, 0.15], [0.08, 0, 0.122, 0.142, 0.18], [-0.06, 0, 0.112, 0.112, 0.168], [-0.18, 0, 0.088, 0.08, 0.125],
        [-0.3, 0, 0.062, 0.054, 0.085], [-0.4, 0, 0.052, 0.048, 0.068]]
      : [[0.18, 0, 0.112, 0.132, 0.12], [0.03, 0, 0.108, 0.13, 0.115], [-0.08, 0, 0.098, 0.12, 0.098], [-0.2, 0, 0.072, 0.08, 0.064],
        [-0.32, 0, 0.052, 0.05, 0.046], [-0.4, 0, 0.049, 0.048, 0.044]];
    const sotto = [
      ...(post ? [[0.05, 0, 0.052, 0.05, 0.07], [0.0, 0, 0.056, 0.05, 0.1], [-0.05, 0, 0.048, 0.045, 0.062]]
        : [[0.03, 0, 0.052, 0.052, 0.046], [0.0, 0, 0.058, 0.056, 0.05], [-0.04, 0, 0.047, 0.044, 0.048]]),
      [-0.11, 0, 0.033, 0.029, 0.05], [-0.22, 0, 0.032, 0.029, 0.052], [-0.3, 0.004, 0.037, 0.035, 0.055],
      [-0.345, 0.012, 0.048, 0.047, 0.062], [-0.385, 0.024, 0.035, 0.035, 0.036], [-0.425, 0.034, 0.041, 0.041, 0.041],
      [-0.45, 0.038, 0.043, 0.043, 0.043],
    ];
    const righe = [...alta.map(([dy, ...r]) => [G.y + dy, ...r]), ...sotto.map(([dy, ...r]) => [ginocchio + dy, ...r])];
    const T = tabella(righe), y0 = ginocchio - 0.45, y1 = G.y + alta[0][0];
    const gamba = griglia(k(22, 12), k(10, 6), (s, a) => {
      const y = y0 + (y1 - y0) * s, [, dz, w, f, d] = T(y), ca = Math.cos(a), sa = Math.sin(a), osso = y < ginocchio + 0.05 ? 2.3 : 2.0;
      return new THREE.Vector3(G.x * sx + w * se(sa, osso), y, G.z + dz + (ca >= 0 ? f : d) * se(ca, osso));
    }, {
      scalaU: 0.25,
      sposta: (p, n, s, a) => (post ? 0.011 * (0.5 + 0.5 * Math.sin(a) * sx) : 0.011 * Math.max(0, Math.cos(a)) * (0.6 + 0.4 * Math.sin(a) * sx))
        * gauss(((p.y - (G.y - 0.11)) / 0.08) ** 2),                                        // avambraccio, gamba
    });
    const ia = 4 + 2 * i, ib = 5 + 2 * i;
    R.add(gamba, {
      quad: Q.pelo,
      colore: (p, n) => pelo(p, n, mantello).lerp(gambe, liscio(ginocchio + 0.12, ginocchio - 0.12, p.y)),
      pesi: (p) => (p.y > G.y - 0.1 ? sfuma(OC.corpo, ia, p.y, G.y + 0.07, G.y - 0.06) : sfuma(ia, ib, p.y, ginocchio + 0.04, ginocchio - 0.04)),
    });
    const zz = griglia(k(4, 2), k(10, 6), (s, a) => {
      const ca = Math.cos(a), sa = Math.sin(a), top = ginocchio - 0.425 - 0.02 * (1 - ca) / 2, fondo = ginocchio - G.L2 + 0.002;
      const y = s < 0.88 ? top + (fondo - top) * (s / 0.88) : fondo;
      const r = s < 0.88 ? 0.044 + 0.022 * (s / 0.88) ** 1.3 : 0.066 * (1 - (s - 0.88) / 0.12);
      return new THREE.Vector3(G.x * sx + r * sa * 0.92, y, G.z + 0.04 + 0.014 * Math.min(s, 0.88) + r * ca);
    }, { scalaU: 0.1 });
    R.add(zz, { quad: Q.cuoio, nome: ['zoccolo'], colore: (p, n) => _c.copy(zoccolo).multiplyScalar(0.8 + 0.2 * n.y), pesi: [[ib, 1]] });
  });

  // ── Gualdrappa (un lembo con spessore, bordo d'ottone), sella, sottopancia, staffili e staffe ──
  const sopraTronco = (z, a, off) => {
    const q = superficieTronco(z, a), [, y] = TRONCO_T(z);
    return q.addScaledVector(q.clone().sub(new THREE.Vector3(0, y, z)).setZ(0).normalize(), off + rilievi(q));
  };
  const lembo = (u) => (u < 0.5 ? u * 2 : (1 - u) * 2);
  const panno = griglia(k(8, 4), k(16, 8), (s, a) => {
    const u = a / TAU, fuori = u < 0.5, ang = Math.PI / 2 + 1.25 * (lembo(u) * 2 - 1);
    return sopraTronco(-0.28 + s * 0.62, ang, 0.009 + (fuori ? 0.007 * Math.min(1, s * 30, (1 - s) * 30) : 0));
  }, { scalaU: 0.15, giri: 2 });
  const bordo = (s, a) => Math.min(lembo(a / TAU), 1 - lembo(a / TAU), s, 1 - s) < 0.05;
  R.add(panno, {
    quad: Q.stoffa, nome: ['gualdrappa', 'sella'],
    colore: (p, n, s, a) => _c.copy(bordo(s, a) ? orlo : gualdrappa).multiplyScalar(0.75 + 0.25 * (0.5 + 0.5 * n.y)),
    pesi: [[OC.corpo, 1]],
  });
  const seggio = griglia(k(8, 4), k(12, 6), (s, a) => {
    const alza = 0.03 * Math.sin(a) ** 2 + 0.05 * liscio(0.75, 1, s) + 0.035 * liscio(0.25, 0, s);
    return sopraTronco(-0.2 + s * 0.5, Math.PI / 2 + 0.95 * Math.cos(a), 0.026 + alza * Math.max(0, Math.sin(a)) * Math.min(1, s * 20, (1 - s) * 20));
  }, { scalaU: 0.12 });
  R.add(seggio, { quad: Q.cuoio, nome: ['sella', 'cuoio'], colore: (p, n) => _c.copy(cuoio).multiplyScalar(0.75 + 0.3 * (0.5 + 0.5 * n.y)), pesi: [[OC.corpo, 1]] });
  const cinghia = griglia(1, k(24, 12), (s, a) => sopraTronco(0.24 + s * 0.06, a, 0.012), { scalaU: 0.1 });
  R.add(cinghia, { quad: Q.cuoio, nome: ['sella', 'cuoio'], colore: cuoio, pesi: [[OC.corpo, 1]] });
  for (const sx of [-1, 1]) {
    const xs = superficieTronco(0.08, sx > 0 ? 0.2 : Math.PI - 0.2).x + 0.02 * sx;
    const staffile = griglia(k(3, 1), 4, (s, a) => new THREE.Vector3(xs + 0.006 * Math.cos(a) * sx, 1.36 - s * 0.38, 0.08 + 0.018 * Math.sin(a)), { scalaU: 0.1 });
    R.add(staffile, { quad: Q.cuoio, nome: ['sella', 'cuoio'], colore: cuoio, pesi: [[OC.corpo, 1]] });
    const staffa = griglia(k(8, 4), 4, (s, a) => {
      const u = s * TAU;
      return new THREE.Vector3(xs + 0.012 * sx + 0.008 * Math.cos(a), 0.95 + 0.06 * Math.cos(u), 0.08 + 0.055 * Math.sin(u) + 0.008 * Math.sin(a));
    }, { scalaU: 0.1 });
    R.add(staffa, { quad: Q.cuoio, nome: ['sella', 'ferro'], colore: ferro, pesi: [[OC.corpo, 1]] });
  }
  return R.geometria();
}

/**
 * Corpo del cavallo per i cavalli dei carri (carri3d.js): stesse forme a dettaglio più basso, senza testiera; i colori
 * dei vertici sono pesi (r mantello, g crini e gambe, b stoffa). Geometria indicizzata con skinIndex/skinWeight e
 * userData.parti; ossa come il cavallo del cavaliere (0 corpo · 1 collo · 2 testa · 3 coda · 4 + 2i alta · 5 + 2i bassa).
 */
export function geometriaCavalloSemplice(dettaglio = 0.45) {
  const b = (r, g, bl) => new THREE.Color(r, g, bl);
  return geometriaCorpo(MANTELLI[0], {
    dettaglio, finimenti: false,
    basi: { mantello: b(1, 0, 0), crini: b(0, 1, 0), gambe: b(0, 1, 0), muso: b(0.55, 0.45, 0), occhio: b(0, 0.35, 0),
      gualdrappa: b(0, 0, 1), orlo: b(0, 0, 0.85) },
  });
}

/**
 * Snodi (gruppi) e corpo legato a essi. Gli snodi sono quelli di sempre: l'animazione (andature, posa, testa, coda) non
 * cambia; il corpo è una SkinnedMesh sola che li usa come ossa.
 */
function buildModel(manto) {
  const snodo = (x, y, z, nome) => { const g = new THREE.Group(); g.position.set(x, y, z); g.name = nome; return g; };
  const root = new THREE.Group();
  root.name = 'cavallo';
  const pc = new THREE.Vector3(0, CENTRO_Y, 0);
  const corpo = snodo(0, CENTRO_Y, 0, 'cavallo-corpo');                  // perno sull'asse del tronco (beccheggio)
  root.add(corpo);
  const rel = (v) => v.clone().sub(pc);
  const pcollo = rel(PERNO_COLLO), pcoda = rel(PERNO_CODA), ptesta = PERNO_TESTA.clone().sub(PERNO_COLLO);
  const collo = snodo(pcollo.x, pcollo.y, pcollo.z, 'cavallo-collo');
  corpo.add(collo);
  const testa = snodo(ptesta.x, ptesta.y, ptesta.z, 'cavallo-testa');
  collo.add(testa);
  const coda = snodo(pcoda.x, pcoda.y, pcoda.z, 'cavallo-coda');
  corpo.add(coda);
  const gambe = [];
  for (const [G, posteriore] of [[ANTERIORE, false], [POSTERIORE, true]]) {
    for (const lato of [1, -1]) {          // +1 = sinistra del cavallo (+X)
      const pr = rel(new THREE.Vector3(G.x * lato, G.y, G.z));
      const alta = snodo(pr.x, pr.y, pr.z, 'cavallo-gamba'), bassa = snodo(0, -G.L1, 0, 'cavallo-gamba');
      alta.add(bassa);
      corpo.add(alta);
      gambe.push({ G, lato, posteriore, alta, bassa });
    }
  }
  const geo = geometriaCorpo(MANTELLI[((manto % MANTELLI.length) + MANTELLI.length) % MANTELLI.length]);
  const pelle = new THREE.SkinnedMesh(geo, materialeCorpo());
  pelle.name = 'cavallo-pelle';
  // il corpo segue gli snodi: la sfera per la selezione la sposta la posa (posa → aggiornaSfera)
  pelle.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
  root.updateMatrixWorld(true);
  pelle.bind(new THREE.Skeleton([corpo, collo, testa, coda, ...gambe.flatMap((g) => [g.alta, g.bassa])]), new THREE.Matrix4());
  const mats = [new THREE.MeshLambertMaterial({ vertexColors: true })];   // redini
  return { root, corpo, collo, testa, coda, gambe, mats, pelle };
}

// Redini (richiesta dell'utente, 29/11): due strisce di cuoio sottili (prismi a 3 facce) dal morso, lungo i lati del
// collo, fino alle mani del cavaliere in sella o all'arcione della sella. Una sola mesh nel mondo, rifatta a ogni
// fotogramma (pochi vertici): stesso materiale del corpo, colore nei vertici, 2 × 10 tratti × 3 facce = 120 triangoli.
const REDINI = { tratti: 10, lati: 3, raggio: 0.0075 };
function buildRedini(mat) {
  const { tratti, lati } = REDINI, punti = tratti + 1, nv = 2 * punti * lati;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
  const col = new Float32Array(nv * 3), c = new THREE.Color(COL.cuoio);
  for (let i = 0; i < nv; i++) col.set([c.r * 0.8, c.g * 0.8, c.b * 0.8], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const idx = [];
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < tratti; i++) {
      for (let j = 0; j < lati; j++) {
        const a = (r * punti + i) * lati + j, b = (r * punti + i) * lati + (j + 1) % lati;
        idx.push(a, a + lati, b, b, a + lati, b + lati);
      }
    }
  }
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, mat);
  m.name = 'cavallo-redini';
  m.frustumCulled = false;            // i vertici cambiano a ogni fotogramma: la sfera di contenimento non serve
  return m;
}

// Ombra ovale finta (come quella del cavaliere), adagiata sul terreno.
function buildOmbra() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.4)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const geo = new THREE.PlaneGeometry(1.0, 2.5).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.name = 'ombra-cavallo';
  m.renderOrder = 1;
  return m;
}


// ─── Andature e pendenze (senza grafica: si provano in Node) ─────────────────────────

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const avvicina = (rate, dt) => 1 - Math.exp(-rate * dt);
const angolo = (a) => Math.atan2(Math.sin(a), Math.cos(a));   // in (-π, π]
const GRADI = Math.PI / 180;

// Andature: lunghezza del ciclo (m percorsi in un ciclo completo delle quattro gambe), frazione del ciclo con lo
// zoccolo a terra, sfasamento di ogni gamba [AS, AD, PS, PD] (anteriore/posteriore, sinistra/destra) e quanto si alza
// lo zoccolo. Passo a 4 tempi (laterale), trotto a diagonali, galoppo a 3 tempi con sospensione (piede sinistro avanti).
// Le falcate sono più corte del vero (gambe rigide dal gomito): la frequenza compensa.
// Rivisti con l'utente (29/11): trotto più lento a parità di velocità (cicli più lunghi), galoppo a falcate più lunghe
// (meno appoggi a terra). falcata = escursione massima dello zoccolo a terra (oltre, lo zoccolo scivola un poco).
// Rivisti il 18/12 (in sella passo 2,8 e trotto 9 m/s): falcata = appoggio × ciclo alla velocità di sella, così lo
// zoccolo a terra resta fermo; trotto con appoggio corto (sospensione: tutti e quattro staccati due volte per ciclo),
// zoccoli che si staccano di scatto (`scatto` < 1: esponente della curva di volo) e corpo che sale nella sospensione.
// Galoppo (stessa regola, 18/12): appoggio 0,18 e falcata 1,3 = appoggio × ciclo a 18 m/s; velocità invariata.
export const ANDATURE = {
  passo:   { ciclo: (v) => lerp(1.5, 2.0, clamp((v - 1.2) / 1.6, 0, 1)), appoggio: 0.6, sfasa: [0.25, 0.75, 0, 0.5], alza: 0.12, falcata: 1.2, scatto: 1 },
  trotto:  { ciclo: (v) => lerp(2.6, 4.0, clamp((v - 3) / 6, 0, 1)), appoggio: 0.3, sfasa: [0, 0.5, 0.5, 0], alza: 0.22, falcata: 1.2, scatto: 0.55 },
  galoppo: { ciclo: (v) => lerp(4.6, 7.2, clamp((v - 10) / 8, 0, 1)), appoggio: 0.18, sfasa: [0.6, 0.33, 0.33, 0], alza: 0.28, falcata: 1.3, scatto: 0.7 },
};
const SOTTO_VENTRE = 0.1;         // m: in marcia gli zoccoli posteriori appoggiano un poco più avanti che da fermi
const METRI_PER_RADIANTE = 0.7;   // m di passi per radiante girando sul posto (gli zoccoli a ~0,7 m dal centro)

/** Andatura per la velocità v (m/s), con isteresi rispetto a quella attuale (niente sfarfallio al limite). */
export function sceltaAndatura(v, attuale = 'passo') {
  if (attuale === 'passo') return v > 10 ? 'galoppo' : v > 3.2 ? 'trotto' : 'passo';
  if (attuale === 'trotto') return v < 2.9 ? 'passo' : v > 10 ? 'galoppo' : 'trotto';
  return v < 2.9 ? 'passo' : v < 9.6 ? 'trotto' : 'galoppo';
}

/**
 * Pendenza per il cavallo: g = tangente nella direzione di marcia (+ = salita). Curva propria, più prudente del
 * cavaliere: sale bene fino a ~15°, rifiuta oltre salitaMax; in discesa oltre 12° al massimo il trotto, oltre 20° il
 * passo e la velocità cala fino a ×0,25, oltre discesaMax non scende. Su strada la salita pesa meno.
 * `segue` (il cavallo che segue a piedi): oltre i limiti, fino a pendenzaSegue, al passo e piano (`ripido`).
 * @returns {{fattore:number, massima:'passo'|'trotto'|'galoppo'}|null} null = lì non ci va
 */
export function pendenzaCavallo(g, strada = false, cfg = CAVALLO_CFG, segue = false) {
  const ang = Math.atan(g) / GRADI;
  const ripido = (oltre, max) => (segue && Math.abs(ang) <= cfg.pendenzaSegue + 0.5   // come il cavaliere, al limite compreso
    ? { fattore: lerp(cfg.lentoRipido[0], cfg.lentoRipido[1], (Math.abs(ang) - max) / (cfg.pendenzaSegue - max)),
      massima: 'passo', ripido: true }
    : null);
  if (ang >= 0) {
    if (ang > cfg.salitaMax) return ripido(ang, cfg.salitaMax);
    const a = strada ? ang * 0.6 : ang;
    const f = a <= 15 ? 1 - 0.1 * a / 15 : lerp(0.9, 0.45, (a - 15) / (cfg.salitaMax - 15));
    return { fattore: Math.max(f, strada ? 0.6 : 0.45), massima: 'galoppo' };
  }
  const d = -ang;
  if (d > cfg.discesaMax) return ripido(d, cfg.discesaMax);
  if (d <= 12) return { fattore: 1, massima: 'galoppo' };
  if (d <= 20) return { fattore: lerp(1, 0.6, (d - 12) / 8), massima: 'trotto' };
  return { fattore: lerp(0.6, 0.25, (d - 20) / (cfg.discesaMax - 20)), massima: 'passo' };
}

/**
 * Velocità voluta quando segue (m/s): recupera il distacco `gap` (m dal posto che deve tenere) e accompagna il
 * cavaliere che va a vk. Da fermo riparte solo se il posto si è allontanato un poco (isteresi).
 */
export function velocitaSegue(gap, vk, fermoOra, cfg = CAVALLO_CFG) {
  const cavaliereFermo = vk < 0.4;
  if (fermoOra && gap < (cavaliereFermo ? 2 : 0.8)) return 0;
  if (cavaliereFermo && gap < 0.4) return 0;
  return clamp(vk * 0.9 + 1.1 * gap, 0, cfg.velSegue);
}

// ─── Cavallo: modello, posa sul terreno, andature, segue il cavaliere ────────────────

/**
 * @param terrain  suolo della Scena (getHeight, getSlope, percorribile, half, suStrada)
 * @param ostacoli lista condivisa con il cavaliere (mura, tronchi, rocce, persone); il cavallo ignora se stesso
 */
/** @param opz.manto indice in MANTELLI (il cavallo del cavaliere lo prende dalla sua montatura: main.js) */
export function createCavallo(terrain, ostacoli = [], { manto = 0 } = {}) {
  const cfg = { ...CAVALLO_CFG };
  const mod = buildModel(manto);
  let _gualdrappa = null;                    // indici dei vertici della gualdrappa (api.gualdrappa)
  const ombra = buildOmbra();
  const object = new THREE.Group();
  object.name = 'cavallo';
  object.add(mod.root, mod.pelle, ombra, buildRedini(mod.mats[0]));
  for (const g of mod.gambe) { g.z0 = g.alta.position.z; g.f = 0; g.volo = 0; }

  const stato = {
    x: 0, z: 0, y: 0, direzione: 0, beccheggio: 0, tempo: 0, riposo: 1,   // riposo: 1 = fermo
    ripidoA: -Infinity,
    soloTracce: -Infinity,  // fino a questo tempo segue le tracce anche con la linea libera (era bloccato andando dritto)     // tempo dell'ultimo passo su un pendio ripido (oltre salitaMax o discesaMax) seguendo
    velocita: 0,            // m/s voluta (con accelerazione), sempre in avanti
    velEffettiva: 0,        // m/s percorsa davvero
    andatura: 'passo',      // 'passo' | 'trotto' | 'galoppo'
    fase: 0,                // ciclo delle gambe, in [0, 1)
    modo: 'segue',          // 'segue' | 'aspetta' (rimasto indietro: bloccato o troppo lontano)
    richiamato: false,      // fischiato: va dritto al cavaliere, anche da lontano
    fermo: true,            // arrivato: resta dov'è finché il cavaliere non è oltre cfg.riparte
    distanza: 0,            // m dal cavaliere
    bloccatoDa: 0,          // s di fila senza riuscire ad avanzare
    fermoDa: 0,             // s da fermo
    bruca: 0,               // 0 → 1: testa giù a brucare
    sobbalzo: 0, dondolo: 0, abbassa: 0,
    passiGiro: 0,           // m/s «equivalenti» dei passi fatti girando sul posto (animazione)
    giroFatto: 0,           // rad girati in questo fotogramma (le gambe fanno passi invece di strisciare)
    limitePendenza: null,   // in sella: 'trotto' | 'passo' se la pendenza limita l'andatura, 'rifiuta' se non va
  };
  const tracce = [];        // { x, z } del cavaliere, un punto ogni cfg.passoTraccia m, dal più vecchio
  const pesi = { passo: 1, trotto: 0, galoppo: 0 };          // andature mescolate nel cambio
  const anda = { sfasa: [...ANDATURE.passo.sfasa], appoggio: ANDATURE.passo.appoggio, alza: ANDATURE.passo.alza, ciclo: 1.5,
    falcata: ANDATURE.passo.falcata, scatto: 1 };
  let self = null;
  let tLinea = 0, lineaDiretta = false;                       // linea libera verso il cavaliere (ricontrollata ~3 volte al s)
  let inBruca = false, tBruca = 0, saltato = 0;

  // Punto del terreno a (lx a sinistra, lz in avanti) dal centro, in coordinate del mondo
  function locale(lx, lz, out) {
    const sd = Math.sin(stato.direzione), cd = Math.cos(stato.direzione);
    out.x = stato.x + lx * cd + lz * sd;
    out.z = stato.z - lx * sd + lz * cd;
    return out;
  }
  const _p = { x: 0, z: 0 };
  const suoloA = (lx, lz) => { locale(lx, lz, _p); return terrain.getHeight(_p.x, _p.z); };
  const pendenzaNaturale = terrain.getSlopeNaturale || terrain.getSlope;
  const dentro = (x, z) => { const L = terrain.half - 3; return Math.abs(x) < L && Math.abs(z) < L; };
  const VEL = { passo: cfg.velPasso, trotto: cfg.velTrotto, galoppo: Infinity };

  /** Libero da ostacoli e su terreno adatto, con il corpo centrato in (x, z) e orientato come direzione. */
  function postoLibero(x, z, direzione) {
    if (!dentro(x, z)) return false;
    const sd = Math.sin(direzione), cd = Math.cos(direzione);
    for (const k of [-1, 0, 1, 1.9]) {                  // groppa, ventre, petto, testa: ~2,6 m di impronta
      const px = x + sd * cfg.semiAsse * 1.2 * k, pz = z + cd * cfg.semiAsse * 1.2 * k;
      if (terrain.percorribile && !terrain.percorribile(px, pz)) return false;
      if (terrain.getSlope(px, pz) > cfg.pendenzaMax) return false;
      // Spinto davvero (alcuni moduli rendono il punto anche se non lo spostano: vicino a un borgo tutto pareva occupato
      // e il cavallo finiva nel ripiego, dentro il parapetto), con la quota e il gradino del movimento.
      const h = terrain.getHeight(px, pz);
      for (const o of ostacoli) {
        if (o === self) continue;
        const q = o.spingiFuori(px, pz, cfg.raggio + 0.15, h, cfg.gradino);
        if (q && (Math.abs(q.x - px) > 1e-3 || Math.abs(q.z - pz) > 1e-3)) return false;
      }
    }
    return true;
  }

  /**
   * Mette il cavallo accanto al cavaliere (a sinistra, poi a destra, dietro…), con la sua stessa direzione, in un posto
   * libero e da cui raggiunge il cavaliere (niente parapetto o muro in mezzo). Se nessuno dei posti vicini va, cerca a
   * spirale (passo 0,5 m, fino a 40 m) provando otto orientamenti. Vero se ha trovato posto.
   */
  function posizionaAccanto(k) {
    const sd = Math.sin(k.direzione), cd = Math.cos(k.direzione);
    const a = cfg.accanto;
    // (lato, avanti): a sinistra un poco indietro, a destra, dietro, più lontano
    const prove = [[a, -0.6], [-a, -0.6], [0, -3.2], [a, 1.5], [-a, 1.5], [a * 1.6, -1], [-a * 1.6, -1], [0, -5], [a * 2.4, 0], [-a * 2.4, 0]];
    let scelto = null;
    for (const [lx, lz] of prove) {
      const x = k.x + lx * cd + lz * sd, z = k.z - lx * sd + lz * cd;
      if (postoLibero(x, z, k.direzione) && lineaLibera(x, z, k.x, k.z)) { scelto = { x, z, direzione: k.direzione }; break; }
    }
    if (!scelto) scelto = cercaPosto(k.x, k.z, k, true) ?? cercaPosto(k.x, k.z, k, false);
    const trovato = !!scelto;
    if (!scelto) scelto = { x: k.x - 3.2 * sd, z: k.z - 3.2 * cd, direzione: k.direzione };   // ripiego: dietro il cavaliere
    stato.x = scelto.x;
    stato.z = scelto.z;
    stato.direzione = scelto.direzione;
    azzera();
    posa(0, true);
    return trovato;
  }
  /**
   * Il primo posto libero a spirale attorno a (x, z): passo 0,5 m fino a 10 m, poi 1 m fino a 40; otto orientamenti
   * (prima quello del cavaliere). Almeno 1,8 m dal cavaliere `k`; con `raggiunge`, linea libera fino a lui.
   */
  function cercaPosto(x, z, k, raggiunge) {
    const dirs = [0, 1, -1, 2, -2, 3, -3, 4].map((i) => angolo(k.direzione + i * Math.PI / 4));
    for (let r = 0.5; r <= 40; r += r < 10 ? 0.5 : 1) {
      const n = Math.max(8, Math.ceil(2 * Math.PI * r / (r < 10 ? 0.5 : 1)));
      for (let i = 0; i < n; i++) {
        const t = i / n * 2 * Math.PI, px = x + Math.sin(t) * r, pz = z + Math.cos(t) * r;
        if (Math.hypot(px - k.x, pz - k.z) < 1.8) continue;
        for (const d of dirs) {
          if (!postoLibero(px, pz, d)) continue;
          if (raggiunge && !lineaLibera(px, pz, k.x, k.z)) break;
          return { x: px, z: pz, direzione: d };
        }
      }
    }
    return null;
  }

  /** Fermo, al passo, a seguire da capo (nuova Scena, ricomparsa). */
  function azzera() {
    Object.assign(stato, { velocita: 0, velEffettiva: 0, andatura: 'passo', modo: 'segue', richiamato: false,
      fermo: true, bloccatoDa: 0, sobbalzo: 0, dondolo: 0, sguardo: 0 });
    for (const g of mod.gambe) { g.f = 0; g.volo = 0; }
    tracce.length = 0;
    tLinea = 0;
  }

  // ─── Movimento: due cerchi (petto e groppa) contro gli ostacoli, terreno, pendenze ───

  /** Il corpo centrato in (x, z) spinto fuori da ostacoli e cavaliere (`evita`): ci scivola lungo, come lui. */
  function spingiCorpo(x, z, dir, evita) {
    const sd = Math.sin(dir), cd = Math.cos(dir);
    for (let it = 0; it < 2; it++) {
      let mosso = false;
      for (const k of [1, -1]) {
        let cx = x + sd * cfg.semiAsse * k, cz = z + cd * cfg.semiAsse * k;
        const y = terrain.getHeight(cx, cz);
        for (const o of ostacoli) {
          if (o === self) continue;
          const p = o.spingiFuori(cx, cz, cfg.raggio, y, cfg.gradino);
          if (p && (Math.abs(p.x - cx) > 1e-4 || Math.abs(p.z - cz) > 1e-4)) {
            x += p.x - cx; z += p.z - cz; cx = p.x; cz = p.z; mosso = true;
          }
        }
        if (evita) {
          const ex = cx - evita.x, ez = cz - evita.z, d = Math.hypot(ex, ez), min = cfg.raggio + 0.4;
          if (d < min && d > 1e-6) { x += ex / d * (min - d); z += ez / d * (min - d); mosso = true; }
        }
      }
      if (!mosso) break;
    }
    return [x, z];
  }

  /** Quanti dei due cerchi stanno su terreno inadatto (acqua profonda, pareti); 3 = fuori dal blocco. */
  function inadatto(x, z, dir) {
    if (!dentro(x, z)) return 3;
    const sd = Math.sin(dir), cd = Math.cos(dir);
    let n = 0;
    for (const k of [1, -1]) {
      const cx = x + sd * cfg.semiAsse * k, cz = z + cd * cfg.semiAsse * k;
      if ((terrain.percorribile && !terrain.percorribile(cx, cz)) || parete(cx, cz)) n++;
    }
    return n;
  }

  /**
   * Parete (terreno naturale oltre pendenzaParete) dove il cavaliere non è passato: dove sono passati i suoi piedi
   * (le tracce, entro `vicinoTraccia` m) passa anche il cavallo, per esempio su un sentiero che taglia un pendio ripido
   * (decisione dell'utente, 18/12/2026: «se passo io deve passare anche lui»).
   */
  function parete(x, z) {
    if (pendenzaNaturale(x, z) <= cfg.pendenzaParete) return false;
    const r2 = cfg.vicinoTraccia * cfg.vicinoTraccia;
    for (let i = tracce.length - 1; i >= 0; i--) if ((tracce[i].x - x) ** 2 + (tracce[i].z - z) ** 2 < r2) return false;
    return true;
  }

  /** Pendenza (tangente) lungo la direzione del corpo, dal centro a 1 m più avanti (verso -1: più indietro). */
  function pendenzaAvanti(verso = 1) {
    const e = verso;
    return (terrain.getHeight(stato.x + Math.sin(stato.direzione) * e, stato.z + Math.cos(stato.direzione) * e)
      - terrain.getHeight(stato.x, stato.z)) / Math.abs(e);
  }

  /** Avanza di `passo` m lungo la direzione del corpo (negativo: indietro); restituisce i metri fatti, col segno. */
  function avanza(passo, evita) {
    if (!passo) return 0;
    const sd = Math.sin(stato.direzione), cd = Math.cos(stato.direzione);
    const [nx, nz] = spingiCorpo(stato.x + sd * passo, stato.z + cd * passo, stato.direzione, evita);
    // Non entra in acqua profonda né su una parete; se ci si trova già (ricomparsa, cambio di Scena) ne può uscire
    const dopo = inadatto(nx, nz, stato.direzione);
    if (dopo > 0 && dopo >= inadatto(stato.x, stato.z, stato.direzione)) return 0;
    const d = Math.hypot(nx - stato.x, nz - stato.z);
    if (d > Math.abs(passo) * 1.5 + 0.05) return 0;     // spinto lontano (incastrato): resta dov'è
    stato.x = nx;
    stato.z = nz;
    return d * Math.sign(passo);
  }

  /** Linea libera per il corpo da a a b: terreno, pendenze e ostacoli ogni ~1,5 m. */
  function lineaLibera(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1) return true;
    const n = Math.ceil(L / 1.5), ux = (bx - ax) / L, uz = (bz - az) / L, passo = L / n;
    let hPrima = terrain.getHeight(ax, az);
    for (let i = 1; i <= n; i++) {
      const x = ax + ux * passo * i, z = az + uz * passo * i;
      if (!dentro(x, z) || (terrain.percorribile && !terrain.percorribile(x, z)) || parete(x, z)) return false;
      const h = terrain.getHeight(x, z);
      if (!pendenzaCavallo((h - hPrima) / passo, false, cfg, true)) return false;
      hPrima = h;
      if (i === n) break;                               // l'ultimo punto è il cavaliere stesso
      for (const o of ostacoli) {
        if (o === self) continue;
        const p = o.spingiFuori(x, z, cfg.raggio, h, cfg.gradino);
        if (p && (Math.abs(p.x - x) > 1e-3 || Math.abs(p.z - z) > 1e-3)) return false;
      }
    }
    return true;
  }

  // ─── Seguire il cavaliere ───

  function registraTraccia(k) {
    const u = tracce[tracce.length - 1];
    if (u) {
      const d = Math.hypot(k.x - u.x, k.z - u.z);
      if (d < cfg.passoTraccia) return;
      if (d > 20) tracce.length = 0;                    // salto (cambio di Scena, ricomparsa): tracce da capo
    }
    tracce.push({ x: k.x, z: k.z });
    if (tracce.length > cfg.tracce) tracce.shift();
  }

  /** Prossimo punto delle tracce: il più vicino al cavallo, più due metri; quelli già passati si tolgono. */
  function puntoTracce() {
    let iMin = -1, dMin = Infinity;
    for (let i = 0; i < tracce.length; i++) {
      const d = (tracce[i].x - stato.x) ** 2 + (tracce[i].z - stato.z) ** 2;
      if (d < dMin) { dMin = d; iMin = i; }
    }
    if (iMin < 0 || dMin > 15 * 15) return null;
    if (iMin > 0) tracce.splice(0, iMin);
    return tracce[Math.min(tracce.length - 1, 2)];
  }

  /**
   * Posto da tenere quando la linea è libera: a ~4,5 m dal cavaliere, dalla parte in cui si trova il cavallo, ma
   * fuori dal cono alle sue spalle (dove sta la camera). Il lato preferito è il sinistro: la camera guarda sopra la
   * spalla destra. (Non si scansa più davanti a lui: chi gli viene incontro lo trova fermo, vedi segui.)
   */
  function postoVicino(k) {
    let a = Math.atan2(stato.x - k.x, stato.z - k.z);           // direzione cavaliere → cavallo
    const dietro = angolo(k.direzione + Math.PI);
    const s = angolo(a - dietro);
    if (Math.abs(s) < cfg.cono) a = dietro + (s > 0.05 ? cfg.cono : -cfg.cono);
    const r = cfg.distanza * 0.9;
    return [k.x + Math.sin(a) * r, k.z + Math.cos(a) * r];
  }

  function frena(dt) {
    stato.velocita = Math.max(0, stato.velocita - cfg.frenata * dt);
    return avanza(stato.velocita * dt, null);
  }

  /** Un fotogramma a seguire il cavaliere k: restituisce i metri percorsi. */
  function segui(dt, k) {
    registraTraccia(k);
    const d = Math.hypot(k.x - stato.x, k.z - stato.z);
    stato.distanza = d;
    if ((tLinea -= dt) <= 0) {
      tLinea = 0.3;
      // Dritto solo se la linea è libera (anche da pareti) e non è appena rimasto bloccato andando dritto
      lineaDiretta = d < cfg.diretto && stato.tempo >= stato.soloTracce && lineaLibera(stato.x, stato.z, k.x, k.z);
    }
    if (stato.modo === 'aspetta') {
      if (d < 20 && lineaDiretta) { stato.modo = 'segue'; stato.bloccatoDa = 0; }
      else return frena(dt);
    }
    if (stato.richiamato && d < 12) stato.richiamato = false;
    // Oltre `indietro` smette di seguire e aspetta; ma se è rimasto indietro per un pendio ripido continua sulle tracce
    const ripidoDiRecente = stato.tempo - stato.ripidoA < 60 && puntoTracce();
    if (d > (ripidoDiRecente ? cfg.indietroRipido : cfg.indietro) && !stato.richiamato) { stato.modo = 'aspetta'; return frena(dt); }
    // Zona morta: arrivato, resta fermo (bruca, si guarda attorno) finché il cavaliere non va oltre cfg.riparte.
    if (stato.fermo && !stato.richiamato) {
      if (d <= cfg.riparte) return frena(dt);
      stato.fermo = false;
    }
    // Il cavaliere gli viene incontro: si ferma e lo aspetta, senza scansarsi né girargli intorno
    const vk = k.velEffettiva || 0;
    const incontro = d < cfg.incontro && d > 1e-3 && vk > 0.3 && !stato.richiamato
      && (Math.sin(k.direzione) * (stato.x - k.x) + Math.cos(k.direzione) * (stato.z - k.z)) / d > 0.5;
    if (incontro) { if (stato.velocita < 0.05) stato.fermo = true; return frena(dt); }

    // Meta: il posto vicino se la linea è libera, altrimenti le tracce (o dritto, se fischiato)
    let mx = k.x, mz = k.z, gap;
    let posto = lineaDiretta && postoVicino(k);
    // Il posto accanto al cavaliere su terreno inadatto (un sentiero stretto su un pendio ripido): resta dietro di lui
    if (posto && (parete(posto[0], posto[1]) || !lineaLibera(stato.x, stato.z, posto[0], posto[1]))) posto = null;
    if (posto) {
      [mx, mz] = posto;
      gap = Math.hypot(mx - stato.x, mz - stato.z);
    } else {
      const p = stato.richiamato ? null : puntoTracce();
      if (p) { mx = p.x; mz = p.z; }
      gap = Math.max(0, d - cfg.distanza);
    }
    let v = velocitaSegue(gap, vk, stato.velEffettiva < 0.05, cfg);

    // Rotazione verso la meta: al galoppo le curve sono larghe; per girarsi molto rallenta al passo
    const manca = angolo(Math.atan2(mx - stato.x, mz - stato.z) - stato.direzione);
    if (v > 0 || Math.abs(manca) > 0.3 && gap > 0.6) {
      const velRot = { passo: 1.6, trotto: 1.2, galoppo: 0.8 }[stato.andatura];
      const dir = angolo(stato.direzione + clamp(manca, -velRot * dt, velRot * dt));
      // Gira se non mette più del corpo su terreno inadatto; o sul posto, se lui ci sta (voltarsi su un sentiero stretto)
      if (inadatto(stato.x, stato.z, dir) <= inadatto(stato.x, stato.z, stato.direzione)
        || (!parete(stato.x, stato.z) && (!terrain.percorribile || terrain.percorribile(stato.x, stato.z)))) {
        stato.giroFatto += Math.abs(angolo(dir - stato.direzione));
        stato.direzione = dir;
      }
      if (Math.abs(manca) > 1.2) v = Math.min(Math.max(v, 0.7), cfg.velPasso);
    }
    // Pendenza davanti: rallenta, limita l'andatura o rifiuta
    const r = pendenzaCavallo(pendenzaAvanti(), terrain.suStrada?.(stato.x, stato.z), cfg, true);
    if (!r) v = 0;
    else if (r.ripido) v = Math.min(v, VEL.passo * r.fattore);
    else v = Math.min(v * r.fattore, VEL[r.massima]);
    if (r && r.massima !== 'galoppo') stato.ripidoA = stato.tempo;   // pendio che lo tiene indietro (anche in discesa)

    stato.velocita += clamp(v - stato.velocita, -cfg.frenata * dt, cfg.accelerazione * dt);
    if (stato.velocita < 0.02 && v === 0) stato.velocita = 0;
    if (v === 0 && stato.velocita === 0 && r && d <= cfg.riparte) stato.fermo = true;   // arrivato
    const voluto = stato.velocita * dt;
    const fatto = avanza(voluto, k);
    // Bloccato (bosco fitto, acqua, pendio, muro): dopo un poco smette di seguire e aspetta
    const vuole = (!r && gap > 1) || (voluto > 0 && fatto < voluto * 0.3 && stato.velocita > 0.4);
    stato.bloccatoDa = vuole ? stato.bloccatoDa + dt : Math.max(0, stato.bloccatoDa - 2 * dt);
    // Bloccato andando dritto: per qualche secondo segue le tracce (dove il cavaliere è passato davvero)
    if (posto && stato.bloccatoDa > 0.8 && tracce.length) { stato.soloTracce = stato.tempo + 6; stato.bloccatoDa = 0; }
    if (stato.bloccatoDa > cfg.attesa) {
      stato.modo = 'aspetta';
      stato.richiamato = false;
      stato.velocita = 0;
    }
    return fatto;
  }

  /**
   * F: il cavaliere fischia. Se il cavallo è vicino alza la testa; entro cfg.fischio m con la strada libera arriva;
   * altrimenti ricompare fuori dall'inquadratura, ~15 m dietro il cavaliere, e lo raggiunge.
   * @param k        stato del cavaliere
   * @param inVista  (x, y, z) → true se il punto è nell'inquadratura (facoltativo)
   * @returns 'qui' | 'arriva' | 'ricompare' | 'nessunPosto'
   */
  function fischia(k, inVista = null) {
    const d = Math.hypot(k.x - stato.x, k.z - stato.z);
    stato.bloccatoDa = 0;
    stato.fermoDa = 0;
    inBruca = false;
    if (d < 12) { stato.modo = 'segue'; return 'qui'; }
    if (d <= cfg.fischio && lineaLibera(stato.x, stato.z, k.x, k.z)) {
      Object.assign(stato, { modo: 'segue', richiamato: true });
      return 'arriva';
    }
    const p = postoFuoriVista(k, inVista);
    if (!p) return 'nessunPosto';
    stato.x = p.x;
    stato.z = p.z;
    stato.direzione = p.direzione;
    azzera();
    stato.richiamato = true;
    posa(0, true);
    return 'ricompare';
  }

  /** Punto percorribile ~15 m dietro il cavaliere, fuori dall'inquadratura (prima con la strada libera fino a lui). */
  function postoFuoriVista(k, inVista) {
    for (const libera of [true, false]) {
      for (const dist of [15, 19, 12, 24]) {
        for (const da of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6]) {
          const a = k.direzione + Math.PI + da;
          const x = k.x + Math.sin(a) * dist, z = k.z + Math.cos(a) * dist, direzione = angolo(a + Math.PI);
          if (!postoLibero(x, z, direzione)) continue;
          if (inVista && inVista(x, terrain.getHeight(x, z), z)) continue;
          if (libera && !lineaLibera(x, z, k.x, k.z)) continue;
          return { x, z, direzione };
        }
      }
    }
    return null;
  }

  // ─── Andature: zoccoli avanti e indietro secondo la fase, corpo che sobbalza ───
  function animaGambe(dt, percorso) {
    const v = Math.max(stato.velEffettiva, stato.passiGiro);
    stato.andatura = sceltaAndatura(v, stato.andatura);
    const A = ANDATURE[stato.andatura];
    const r = avvicina(6, dt);
    for (const n in pesi) pesi[n] += ((n === stato.andatura ? 1 : 0) - pesi[n]) * r;
    for (let i = 0; i < 4; i++) {           // sfasamenti verso quelli dell'andatura, per la via più breve sul ciclo
      const s = A.sfasa[i] - anda.sfasa[i];
      anda.sfasa[i] += (s - Math.round(s)) * r;
    }
    anda.appoggio += (A.appoggio - anda.appoggio) * r;
    anda.alza += (A.alza - anda.alza) * r;
    anda.scatto += (A.scatto - anda.scatto) * r;
    anda.ciclo += (A.ciclo(v) - anda.ciclo) * r;
    stato.fase = ((stato.fase + percorso / anda.ciclo) % 1 + 1) % 1;   // all'indietro il ciclo va a ritroso
    const moto = clamp(v / 0.6, 0, 1);       // 0 fermo → 1 in marcia
    stato.moto = moto;
    anda.falcata += (A.falcata - anda.falcata) * r;
    const S = Math.min(anda.appoggio * anda.ciclo, anda.falcata) * moto;
    mod.gambe.forEach((g, i) => {
      const p = ((stato.fase + anda.sfasa[i]) % 1 + 1) % 1;
      if (p < anda.appoggio) {               // a terra: lo zoccolo va indietro rispetto al corpo
        g.f = S * (0.5 - p / anda.appoggio);
        g.volo = 0;
      } else {                               // in volo: torna avanti, sollevato
        const u = (p - anda.appoggio) / (1 - anda.appoggio), e = u * u * (3 - 2 * u);
        g.f = S * (e - 0.5);
        g.volo = anda.alza * moto * Math.sin(Math.PI * u) ** anda.scatto;
      }
    });
    const f = stato.fase * Math.PI * 2;
    // Trotto: il corpo è più basso a metà appoggio di una diagonale e più alto a metà della sospensione che segue
    const trotto = -0.035 * Math.cos(2 * (f - Math.PI * anda.appoggio));
    stato.sobbalzo = moto * (pesi.passo * 0.008 * Math.cos(2 * f) + pesi.trotto * trotto + pesi.galoppo * 0.035 * Math.sin(f));
    stato.dondolo = moto * pesi.galoppo * 0.05 * Math.sin(f + 0.8);
    stato.riposo += ((v < 0.05 && stato.fermoDa > 1 ? 1 : 0) - stato.riposo) * avvicina(v < 0.05 ? 2 : 6, dt);
  }

  // ─── Posa: corpo inclinato col pendio, zoccoli appoggiati al suolo con IK a due ossa ───
  const INTERASSE = ANTERIORE.z - (POSTERIORE.z + POSTERIORE.piede);   // m tra zoccoli anteriori e posteriori
  function posa(dt, subito = false) {
    const hA = (suoloA(ANTERIORE.x, ANTERIORE.z) + suoloA(-ANTERIORE.x, ANTERIORE.z)) / 2;
    const zP = POSTERIORE.z + POSTERIORE.piede;
    const hP = (suoloA(POSTERIORE.x, zP) + suoloA(-POSTERIORE.x, zP)) / 2;
    const b = clamp(Math.atan2(hA - hP, INTERASSE), -0.4, 0.4);
    stato.beccheggio = subito ? b : stato.beccheggio + (b - stato.beccheggio) * avvicina(8, dt);
    // Quota del centro: interpolata tra le coppie di zoccoli, più il sobbalzo dell'andatura
    const t = (0 - zP) / (ANTERIORE.z - zP);
    let y = hP + (hA - hP) * t + stato.sobbalzo;
    const p = stato.beccheggio + stato.dondolo, cp = Math.cos(p), sp = Math.sin(p);

    // Per ogni gamba: perno nel sistema del corpo (inclinato), bersaglio a terra sotto il punto voluto.
    // In marcia gomito e grassella scorrono un poco avanti e indietro con lo zoccolo (la spalla e l'anca che ruotano).
    let abbassa = 0;
    const calcoli = mod.gambe.map((g) => {
      const G = g.G;
      const scorre = clamp(g.f * 0.45, -0.28, 0.28);
      const ry = G.y - CENTRO_Y, rz = G.z + scorre;
      // perno rispetto alla radice (corpo ruotato di -p attorno al suo centro)
      const py = CENTRO_Y + ry * cp + rz * sp, pz = -ry * sp + rz * cp;
      // Da fermo: posteriore destro in riposo sulla punta dello zoccolo, anteriore sinistro un poco avanti
      const riposa = g.posteriore && g.lato < 0, avanza = !g.posteriore && g.lato > 0;
      // In marcia lo zoccolo posteriore appoggia più sotto il ventre (l'escursione resta alla portata della gamba)
      const zT = G.z + G.piede + g.f + (riposa ? 0.1 * stato.riposo : 0) + (avanza ? 0.05 * stato.riposo : 0)
        + (g.posteriore ? SOTTO_VENTRE * stato.moto : 0);
      const suolo = suoloA(G.x * g.lato, zT) - y + g.volo + (riposa ? 0.05 * stato.riposo : 0);
      return { g, py, pz, zT, suolo, scorre };
    });
    for (const c of calcoli) {
      if (c.g.volo > 0.01) continue;           // il corpo scende solo per gli zoccoli a terra
      const reach = (c.g.G.L1 + c.g.G.L2) * 0.995;
      const D = Math.hypot(c.zT - c.pz, c.suolo - c.py);
      if (D > reach) abbassa = Math.max(abbassa, D - reach);
    }
    abbassa = Math.min(abbassa, 0.12);
    stato.abbassa = subito ? abbassa : stato.abbassa + (abbassa - stato.abbassa) * avvicina(60, dt);
    y -= stato.abbassa;
    stato.y = y;
    for (const c of calcoli) {
      const { G } = c.g;
      c.g.alta.position.z = c.g.z0 + c.scorre;
      // dal perno al suolo sotto lo zoccolo (il suolo era misurato prima di abbassare il corpo)
      const dz = c.zT - c.pz, dy = c.suolo + stato.abbassa - c.py;
      // vettore nel sistema del corpo (ruotato di +p)
      const yc = dy * cp - dz * sp, zc = dy * sp + dz * cp;
      const f = zc, giu = -yc;
      const reach = (G.L1 + G.L2) * 0.995;
      const D = Math.min(Math.hypot(f, giu), reach);
      const cosK = (D * D - G.L1 * G.L1 - G.L2 * G.L2) / (2 * G.L1 * G.L2);
      const k = Math.acos(clamp(cosK, -1, 1));
      const phi = Math.atan2(f, giu);
      const beta = Math.atan2(G.L2 * Math.sin(k), G.L1 + G.L2 * Math.cos(k));
      if (c.g.posteriore) {          // garretto all'indietro: lo stinco torna in avanti
        c.g.alta.rotation.x = -(phi - beta);
        c.g.bassa.rotation.x = -k;
      } else {                       // ginocchio in avanti: lo stinco va indietro
        c.g.alta.rotation.x = -(phi + beta);
        c.g.bassa.rotation.x = k;
      }
    }
    mod.root.position.set(stato.x, stato.y, stato.z);
    mod.root.rotation.y = stato.direzione;
    mod.corpo.rotation.x = -p;
    mod.corpo.rotation.z = 0.025 * stato.riposo;     // l'anca cede dal lato della gamba in riposo
    // Il collo compensa metà del beccheggio: in salita e in discesa la testa resta più naturale
    mod.collo.rotation.x = stato.beccheggio * 0.5;
    mod.pelle.boundingSphere.center.set(stato.x, stato.y + 0.9, stato.z);   // il corpo segue gli snodi: sfera per la selezione
    aggiornaOmbra();
  }

  // ─── Testa, collo, coda: respiro, sguardo, brucare; il collo pompa al galoppo ───
  function anima(dt, k) {
    stato.tempo += dt;
    const t = stato.tempo;
    // Da fermo, dopo qualche secondo, a tratti abbassa la testa a brucare; altrimenti guarda il cavaliere
    stato.fermoDa = stato.velEffettiva < 0.05 ? stato.fermoDa + dt : 0;
    if (stato.fermoDa > 5) {
      if ((tBruca -= dt) <= 0) {
        inBruca = !inBruca;
        tBruca = inBruca ? 6 + Math.random() * 8 : 4 + Math.random() * 6;
      }
    } else { inBruca = false; tBruca = 1 + Math.random() * 2; }
    stato.bruca += ((inBruca ? 1 : 0) - stato.bruca) * avvicina(inBruca ? 1.2 : 3, dt);
    let guarda = -0.18;
    if (k) guarda = clamp(angolo(Math.atan2(k.x - stato.x, k.z - stato.z) - stato.direzione), -1.2, 1.2);
    const fermo = stato.riposo * (1 - stato.bruca);
    const moto = clamp(stato.velEffettiva / 0.6, 0, 1);
    const f = stato.fase * Math.PI * 2;
    const pompa = moto * ((pesi.passo * 0.05 + pesi.trotto * 0.02) * Math.sin(2 * f) + pesi.galoppo * 0.13 * Math.sin(f + 1.6));
    // Coda: oscillazione lenta e ogni tanto un colpo (scaccia le mosche); in marcia si alza un poco
    const colpo = Math.max(0, Math.sin(t * 0.37) - 0.92) * 12;
    mod.coda.rotation.z = Math.sin(t * 0.8) * 0.05 * (1 - moto) + Math.sin(t * 5.5) * 0.12 * colpo;
    mod.coda.rotation.x = -0.05 + Math.sin(t * 0.5) * 0.03 - moto * (pesi.trotto * 0.15 + pesi.galoppo * 0.35)
      + moto * pesi.galoppo * 0.06 * Math.sin(f);
    // Testa e collo
    mod.testa.rotation.x = Math.sin(t * 0.43) * 0.05 * (1 - moto) - pompa * 0.5 - 0.7 * stato.bruca;
    mod.testa.rotation.y = guarda * 0.3 * fermo + Math.sin(t * 0.21) * 0.12 * (1 - moto) * (1 - stato.bruca);
    mod.testa.rotation.z = 0.06 * fermo;             // testa appena inclinata
    mod.collo.rotation.x += Math.sin(t * 0.31 + 1) * 0.03 * (1 - moto) + 0.06 * fermo + pompa
      + moto * pesi.galoppo * 0.12 + 1.35 * stato.bruca;
    mod.collo.rotation.y = guarda * 0.35 * fermo + Math.sin(t * 0.17) * 0.05 * (1 - moto) + 0.15 * stato.bruca;
    // Respiro: il tronco si alza appena
    mod.corpo.position.y = CENTRO_Y + Math.sin(t * 1.2) * 0.004;
  }

  const _n = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();
  function aggiornaOmbra() {
    const e = 0.8;
    const dhdx = (terrain.getHeight(stato.x + e, stato.z) - terrain.getHeight(stato.x - e, stato.z)) / (2 * e);
    const dhdz = (terrain.getHeight(stato.x, stato.z + e) - terrain.getHeight(stato.x, stato.z - e)) / (2 * e);
    _n.set(-dhdx, 1, -dhdz).normalize();
    ombra.quaternion.setFromUnitVectors(_y, _n).multiply(_q.setFromAxisAngle(_y, stato.direzione));
    ombra.position.set(stato.x, terrain.getHeight(stato.x, stato.z), stato.z).addScaledVector(_n, 0.05);
  }

  // ─── In sella (passo 3): il cavaliere comanda andatura e direzione ───
  // Andature: passo (Ctrl, interruttore), trotto (normale), galoppo (Shift); all'indietro piano. Curve più larghe al
  // galoppo; niente giro sul posto al galoppo (da fermo si gira al passo). Pendenze con la curva del cavallo: in
  // discesa ripida l'andatura scende da sola, oltre i limiti non va.
  let velAngolare = 0, giroMouse = 0;
  function guida(dt, input) {
    const S = cfg.sella;
    const voluta = input.camminata ? 'passo' : input.corsa && !input.senzaGaloppo ? 'galoppo' : 'trotto';
    // Rotazione: i tasti con accelerazione (come il cavaliere), il mouse diretto
    const v0 = Math.abs(stato.velocita);
    const velRot = v0 > 9 ? S.giro.galoppo : v0 > 3 ? S.giro.trotto : S.giro.passo;
    // Il giro (mouse e tasti) va tutto al cavallo, a ogni andatura (richiesta dell'utente, 18/12/2026: prima, da fermo e
    // al passo, girava prima la testa del cavaliere fino a ~34° e solo dopo il cavallo). Uno sguardo rimasto torna avanti.
    const mouse = input.giroMouse || 0, tasti = input.gira;
    stato.sguardo -= clamp(stato.sguardo, -S.sguardo.rientro * dt, S.sguardo.rientro * dt);
    if (tasti !== 0) {
      const obiettivo = tasti * velRot, manca = obiettivo - velAngolare;
      const inverte = velAngolare !== 0 && Math.sign(velAngolare) !== Math.sign(obiettivo);
      velAngolare += Math.sign(manca) * Math.min(Math.abs(manca), S.accelGiro * (inverte ? 3 : 1) * dt);
    } else {
      velAngolare *= Math.exp(-S.arrestoGiro * dt);
      if (Math.abs(velAngolare) < 1e-3) velAngolare = 0;
    }
    // Il mouse non fa girare il cavallo di colpo: la rotazione chiesta si consuma a una velocità da cavallo
    // (le gambe fanno i passi mentre gira), il resto arriva nei fotogrammi dopo.
    giroMouse = clamp(giroMouse + mouse, -Math.PI, Math.PI);
    const maxMouse = (v0 > 9 ? S.giro.galoppo : S.giro.passo + 0.6) * dt;
    const daMouse = clamp(giroMouse, -maxMouse, maxMouse);
    giroMouse -= daMouse;
    const dGiro = velAngolare * dt + daMouse;
    if (dGiro !== 0) {
      // Girando, la groppa o il petto possono toccare un muro: il corpo ne viene spinto fuori, se di poco
      const dir = angolo(stato.direzione - dGiro);
      const [nx, nz] = spingiCorpo(stato.x, stato.z, dir, null);
      if (Math.hypot(nx - stato.x, nz - stato.z) < 0.3 && inadatto(nx, nz, dir) <= inadatto(stato.x, stato.z, stato.direzione)) {
        stato.direzione = dir; stato.x = nx; stato.z = nz;
        stato.giroFatto += Math.abs(dGiro);
      } else { velAngolare = 0; giroMouse = 0; }
    }

    // Velocità: andatura voluta, poi pendenza nel verso di marcia
    const verso = input.avanti > 0 ? 1 : input.avanti < 0 ? -1 : 0;
    let v = verso > 0 ? S.vel[voluta] : verso < 0 ? -S.indietro : 0;
    stato.limitePendenza = null;
    if (verso !== 0) {
      const r = pendenzaCavallo(pendenzaAvanti(verso), terrain.suStrada?.(stato.x, stato.z), cfg);
      if (!r) { v = 0; stato.limitePendenza = 'rifiuta'; }
      else {
        const vmax = S.vel[r.massima] ?? Infinity;
        if (Math.abs(v) * r.fattore > vmax) stato.limitePendenza = r.massima;
        v = Math.sign(v) * Math.min(Math.abs(v) * r.fattore, vmax);
      }
    }
    const acc = Math.abs(v) > Math.abs(stato.velocita) ? S.accelerazione : S.frenata;
    stato.velocita += clamp(v - stato.velocita, -acc * dt, acc * dt);
    if (Math.abs(stato.velocita) < 0.02 && v === 0) stato.velocita = 0;
    const voluto = stato.velocita * dt;
    const fatto = avanza(voluto, null);
    // Contro un ostacolo o il bordo il cavallo si ferma (niente slittamento a 18 m/s lungo un muro)
    if (voluto && Math.abs(fatto) < Math.abs(voluto) * 0.3) stato.velocita *= Math.exp(-10 * dt);
    stato.distanza = 0;
    return fatto;
  }

  // Sella: radice del cavaliere seduto, nel sistema del corpo (anca ~8 cm sopra il seggio, ANCA = 0,92 m)
  const SELLA = new THREE.Vector3(0, sezioneTronco(0.04).c.y + sezioneTronco(0.04).hs + 0.03 + 0.08 - 0.92 - CENTRO_Y, 0.02);
  const _s = new THREE.Vector3();
  const _sella = { x: 0, y: 0, z: 0, direzione: 0, beccheggio: 0, cx: 0, cz: 0, velocita: 0, velEffettiva: 0,
    andatura: 'passo', fase: 0, galoppo: 0, moto: 0 };
  /** Dove sta il cavaliere seduto, e quanto si muove (per la sua posa). */
  function sella() {
    mod.corpo.updateWorldMatrix(true, false);
    _s.copy(SELLA).applyMatrix4(mod.corpo.matrixWorld);
    return Object.assign(_sella, { x: _s.x, y: _s.y, z: _s.z, direzione: stato.direzione,
      beccheggio: stato.beccheggio + stato.dondolo, cx: stato.x, cz: stato.z, velocita: stato.velocita,
      velEffettiva: stato.velEffettiva, andatura: stato.andatura, fase: stato.fase, galoppo: pesi.galoppo,
      moto: clamp(stato.velEffettiva / 0.6, 0, 1), sguardo: stato.sguardo || 0 });
  }

  /**
   * @param dt    secondi dall'ultimo fotogramma
   * @param k     stato del cavaliere da seguire (null: resta dov'è, es. nel percorso di prova)
   * @param input comandi del cavaliere in sella (passo 3): se c'è, il cavallo è guidato e non segue
   */
  function update(dt, k = null, input = null) {
    if (!input) stato.sguardo = 0;                  // lo sguardo è del cavaliere in sella
    const percorso = input ? guida(dt, input) : k ? segui(dt, k) : 0;
    // Girando, le gambe fanno passi: metri «equivalenti» per la fase e per l'ampiezza del passo
    const giro = stato.giroFatto * METRI_PER_RADIANTE;
    stato.giroFatto = 0;
    stato.passiGiro += (giro / Math.max(dt, 1e-4) - stato.passiGiro) * avvicina(10, dt);
    stato.velEffettiva += (Math.abs(percorso) / Math.max(dt, 1e-4) - stato.velEffettiva) * avvicina(10, dt);
    if (stato.velEffettiva < 0.01) stato.velEffettiva = 0;
    // Fermo e lontano: animazione a metà frequenza (regola delle persone)
    if (stato.velEffettiva === 0 && stato.distanza > 120) {
      saltato += dt;
      if (saltato < 2 * dt) return;
      dt = saltato;
    }
    saltato = 0;
    // la fase avanza anche girando sul posto (nel verso della marcia, se c'è), così gli zoccoli non strisciano
    animaGambe(dt, percorso + (percorso < 0 ? -giro : giro));
    posa(dt);
    anima(dt, k);
    if (!input) aggiornaRedini(null);     // in sella le aggiorna main.js dopo la posa del cavaliere (mani)
  }

  // ─── Redini: morso → lati del collo → mani (in sella) o arcione ───
  const redini = object.getObjectByName('cavallo-redini');
  const ROT_TESTA = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), DIR_TESTA);
  const sopraSella = (z) => { const s = sezioneTronco(z); return s.c.y + s.hs; };
  const PUNTI_REDINI = [1, -1].map((sx) => ({
    morso: new THREE.Vector3(0.078 * sx, 0.53, 0.045).applyQuaternion(ROT_TESTA),            // nel sistema della testa
    collo: new THREE.Vector3(0.1 * sx, 1.5, 0.8).sub(PERNO_COLLO),                            // lato del collo, a metà
    arcione: new THREE.Vector3(0.09 * sx, sopraSella(0.28) + 0.03 - CENTRO_Y, 0.26),           // nel sistema del corpo
  }));
  const r_a = new THREE.Vector3(), r_b = new THREE.Vector3(), r_c = new THREE.Vector3(), r_t = new THREE.Vector3();
  const r_u = new THREE.Vector3(), r_w = new THREE.Vector3(), r_q = new THREE.Vector3(0, 1, 0);
  /** mani: [sinistra, destra] (Vector3 del mondo) se il cavaliere tiene le redini, altrimenti null. */
  function aggiornaRedini(mani) {
    mod.root.updateMatrixWorld(true);
    const pos = redini.geometry.attributes.position, nor = redini.geometry.attributes.normal;
    const { tratti, lati, raggio } = REDINI, punti = tratti + 1;
    PUNTI_REDINI.forEach((P, r) => {
      mod.testa.localToWorld(r_a.copy(P.morso));
      mod.collo.localToWorld(r_b.copy(P.collo));
      if (mani) r_c.copy(mani[r]); else mod.corpo.localToWorld(r_c.copy(P.arcione));
      // a cavallo libero le redini poggiano sul collo; tenute dal cavaliere passano un poco sopra
      if (mani) r_b.lerp(r_a, 0.25).y += 0.06;
      for (let i = 0; i < punti; i++) {
        const t = i / tratti, u = 1 - t;
        // curva di Bézier quadratica morso → collo → mani, con un poco di flessione verso il basso a metà
        r_t.set(u * u * r_a.x + 2 * u * t * r_b.x + t * t * r_c.x,
          u * u * r_a.y + 2 * u * t * r_b.y + t * t * r_c.y - 0.04 * Math.sin(Math.PI * t),
          u * u * r_a.z + 2 * u * t * r_b.z + t * t * r_c.z);
        // direzione della curva (derivata) e due assi perpendicolari per il prisma
        r_u.set(2 * u * (r_b.x - r_a.x) + 2 * t * (r_c.x - r_b.x), 2 * u * (r_b.y - r_a.y) + 2 * t * (r_c.y - r_b.y),
          2 * u * (r_b.z - r_a.z) + 2 * t * (r_c.z - r_b.z)).normalize();
        r_w.crossVectors(r_u, r_q).normalize();
        if (r_w.lengthSq() < 1e-6) r_w.set(1, 0, 0);
        const r_v = r_u.clone().cross(r_w);
        for (let j = 0; j < lati; j++) {
          const ang = (j / lati) * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
          const nx = r_w.x * cs + r_v.x * sn, ny = r_w.y * cs + r_v.y * sn, nz = r_w.z * cs + r_v.z * sn;
          const k = (r * punti + i) * lati + j;
          pos.setXYZ(k, r_t.x + nx * raggio, r_t.y + ny * raggio, r_t.z + nz * raggio);
          nor.setXYZ(k, nx, ny, nz);
        }
      }
    });
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  }

  /** Spinge fuori (x, z) dai due cerchi del corpo (petto e groppa), o null se libero. */
  function spingiFuori(x, z, raggio) {
    const sd = Math.sin(stato.direzione), cd = Math.cos(stato.direzione);
    let spinto = null;
    for (const k of [1, -1]) {
      const cx = stato.x + sd * cfg.semiAsse * k, cz = stato.z + cd * cfg.semiAsse * k;
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), min = cfg.raggio + raggio;
      if (d < min) {
        const ux = d > 1e-6 ? dx / d : 1, uz = d > 1e-6 ? dz / d : 0;
        x = cx + ux * min; z = cz + uz * min;
        spinto = { x, z };
      }
    }
    return spinto;
  }

  const api = {
    object, cfg, stato, update, posizionaAccanto, spingiFuori, fischia, sella, aggiornaRedini, postoLibero,
    /** Il cavallo in (x, z) con la direzione data, se lì c'è posto (ripresa dal salvataggio); false altrimenti. */
    posizionaSeLibero(x, z, direzione) {
      if (![x, z, direzione].every(Number.isFinite) || !postoLibero(x, z, direzione)) return false;
      stato.x = x; stato.z = z; stato.direzione = direzione; azzera(); posa(0, true);
      return true;
    },
    /** Il cavallo esattamente in (x, z), con la direzione data (in sella al cambio di Scena). */
    posiziona(x, z, direzione) { stato.x = x; stato.z = z; stato.direzione = direzione; azzera(); posa(0, true); },
    /** Rimasto indietro: bloccato o troppo lontano, aspetta il fischio. */
    get indietro() { return stato.modo === 'aspetta'; },
    /** Stato e tracce da spostare al cambio di blocco (blocchi.js, trasla). */
    puntiDaTraslare: () => [stato, ...tracce],
    /**
     * Colore della gualdrappa (G3 passo 2: i colori del cavaliere, docs/GRAFICA_3D.md tranche B); null = quello di
     * sempre. Cambia solo i colori nei vertici del lembo, niente chiamate di disegno in più; si chiama quando cambiano
     * signore, insegne o Onore, mai per fotogramma.
     */
    gualdrappa(colore) {
      const geo = mod.pelle.geometry, col = geo.attributes.color;
      if (!_gualdrappa) {                    // [vertice, ombreggiatura] del lembo, senza il bordo d'ottone
        const g0 = new THREE.Color(COL.gualdrappa), [[o, n]] = geo.userData.parti.gualdrappa, out = [];
        for (let i = o; i < o + n; i++) {
          const f = col.getX(i) / g0.r;
          if (Math.abs(col.getY(i) - g0.g * f) < 1e-4 && Math.abs(col.getZ(i) - g0.b * f) < 1e-4) out.push([i, f]);
        }
        _gualdrappa = out;
      }
      const c = new THREE.Color(colore ?? COL.gualdrappa);
      for (const [i, f] of _gualdrappa) col.setXYZ(i, c.r * f, c.g * f, c.b * f);
      col.needsUpdate = true;
    },
  };
  self = api;
  return api;
}

/**
 * Forme e misure del cavallo, per gli animali da tiro semplificati e istanziati dei veicoli (js/3d/carri3d.js): stesse
 * sezioni e stessi snodi, meno suddivisioni. Solo lettura.
 */
export const FORME_CAVALLO = {
  tubo, tornio, chiaviZY, chiaviGamba, puntoTesta, TRONCO, COLLO, CODA, TESTA, ALTA_ANT, ALTA_POST, BASSA_ANT, BASSA_POST,
  ANTERIORE, POSTERIORE, PERNO_COLLO, PERNO_CODA, PERNO_TESTA, DIR_TESTA, CENTRO_Y, COL,
};
