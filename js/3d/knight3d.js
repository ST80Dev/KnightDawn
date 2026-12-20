// Knight Dawn — cavaliere 3D (milestone M2; collisioni con il castello da M4)
// Modello simil-realistico costruito via codice (forme tornite, metalli satinati),
// animazione procedurale e movimento sul terreno.
//
// Convenzioni del modello: origine ai piedi, asse Y in alto, il cavaliere guarda verso +Z locale.
// Il suo lato destro è quindi -X (spada al fianco sinistro, scudo sul braccio sinistro, +X).
// Rotazione intorno a X: angolo negativo = arto in avanti, positivo = indietro.

import * as THREE from 'three';
import { SMALTI, SCUDO_SVG, stratiBlasone } from '../mondo/fazioni.js';

const PAL = (typeof PALETTE !== 'undefined') ? PALETTE : {};

/** Parametri del movimento: modificabili dalla console (kd.knight.cfg) per i test. */
export const KNIGHT_CFG = {
  // Tre andature: la corsetta è quella normale (con W da sola), la camminata si attiva con un interruttore.
  // Il tempo di gioco seguirà la distanza (M5), non la velocità: queste cambiano solo l'attesa reale.
  velCammino: 1.5,      // m/s, camminata (interruttore)
  // Prova (richiesta dell'utente): andature più veloci, 1 km di corsetta in ~3,7 minuti reali (era 3,2 e 6,0 m/s).
  velCorsetta: 4.5,     // m/s, andatura normale
  velScatto: 8.0,       // m/s, scatto (Shift)
  // All'indietro secondo l'andatura (richiesta dell'utente: 0,9 m/s fissi erano troppo lenti rispetto alle altre)
  velIndietroCammino: 1.0,   // m/s, camminata
  velIndietro: 2.4,          // m/s, corsetta (andatura normale)
  velIndietroScatto: 3.2,    // m/s, con Shift
  velRotazione: 2.0,    // rad/s con A/D (circa 115°/s), massima tenendo premuto; in corsa un po' meno
  // Pendenza massima in salita (deciso con l'utente, era 35°): 40° nella direzione di marcia. Non è un limite
  // universale (su roccia a gradoni si sale anche di più, su ghiaione e fango meno): con i tipi di superficie andrà per
  // tipo. Sui dati a 30 m pareti e gradoni sono già appiattiti, quindi 40° misurati sono pendii veri più ripidi.
  pendenzaMax: 40,
  pendenzaFatica: 35,   // gradi: da qui al limite la salita rallenta ancora, fino a metà al limite
  // Gradini e ostacoli (deciso con l'utente): uno stacco fino a `gradino` si sale da soli camminando; fino a
  // `scavalcoMax` si scavalca con Spazio (muretti, recinti, cataste, tronchi, massi bassi); oltre non si passa (niente
  // arrampicata). Niente salto libero: il gioco non è un action game.
  gradino: 0.4,         // m
  scavalcoMax: 1.2,     // m sopra i piedi (traversa alta dei recinti: ~1,17 m)
  scavalcoProfondita: 1.5, // m: un ostacolo più profondo di così non si scavalca
  scavalcoDiscesa: 1.5, // m: atterrando non si scende di più
  pendenzaParete: 48,   // gradi: su un terreno così ripido non si sta, in nessuna direzione (pareti invalicabili)
  // Velocità secondo la pendenza nella direzione di marcia (curva tipo Tobler, ammorbidita per il gioco):
  // un po' più veloce sulle discese dolci (~3°), più lento in salita e sulle discese ripide.
  pendenzaK: 2.0,       // ripidità della curva (Tobler reale: 3,5)
  fattoreMin: 0.5,      // mai sotto metà della velocità in piano: il gioco resta giocabile
  // In salita una curva più dolce (deciso con l'utente, mondo di 120×90 km): dal fondovalle al crinale (~800 m)
  // in ~12–15 minuti di corsetta invece di 20–25. Il limite di pendenza e la fatica (Forza) restano.
  pendenzaKSalita: 0.7,
  fattoreMinSalita: 0.7,
  // Su strada o sentiero (terrain.suStrada) in salita si rallenta meno che fuori [deciso con l'utente]: fondo
  // battuto e pendenza costante. In piano e in discesa nessuna differenza.
  pendenzaKSalitaStrada: 0.35,
  fattoreMinSalitaStrada: 0.85,
  fattoreMax: 1.1,      // massimo, sulle discese dolci
  margineBordo: 2,      // m dal bordo dell'area
  raggio: 0.4,          // m: ingombro sul piano contro mura e torri (spalle + scudo)
  accelerazione: 8,     // 1/s: rapidità con cui la velocità raggiunge quella voluta
  // Rotazione da tastiera (richiesta dell'utente: un tocco girava di ~17°, a scatti): parte con un'accelerazione
  // costante, così un tocco breve dà pochi gradi e tenendo premuto si arriva alla velocità piena in ~0,45 s;
  // lasciando il tasto si ferma quasi subito (niente scivolata oltre l'angolo voluto).
  accelRotazione: 4.5,  // rad/s²
  arrestoRotazione: 18, // 1/s: rapidità con cui la rotazione si spegne lasciando il tasto
};

// Girando da fermo il cavaliere fa piccoli passi sul posto: metri di "passo" per radiante di rotazione
const PASSO_PER_RADIANTE = 0.3;

// Lunghezza di un ciclo completo del passo (due passi), in metri: cammino → corsa
const CICLO_PASSO = [1.6, 2.6];
// Velocità di riferimento dell'animazione (indipendenti dai parametri di gioco): a 1,5 m/s passo
// di camminata pieno, a 5 m/s corsa piena; oltre, la falcata si allunga ancora un po'.
const VEL_ANIM_CAMMINO = 1.5;
const VEL_ANIM_CORSA = 5.0;
const ALLUNGA_OLTRE_CORSA = 0.3;   // m di ciclo in più per ogni m/s oltre la corsa piena
const PASSO_MAX = 0.6;          // m: massimo avanzamento del piede davanti/dietro l'anca
const SOLLEVAMENTO = [0.08, 0.2]; // m: quanto si alza il piede in volo, cammino → corsa

// Gamba (m): anca → ginocchio → caviglia → pianta del piede. Totale 0,92 m.
const COSCIA = 0.46;
const STINCO = 0.38;
const PIEDE = 0.08;
const ALTEZZA_ANCA = COSCIA + STINCO + PIEDE;
const ANCA_X = 0.10;
const SPALLA_X = 0.255;        // snodo delle spalle: braccia innestate vicino al busto            // distanza laterale delle anche dal centro
const BACINO_MIN = -0.14;       // m: di quanto può abbassarsi al massimo il bacino (no accovacciate)
const BACINO_MIN_CORSA = -0.05; // m: idem in corsa piena (fase di volo)

// Stile simil-realistico (docs/GRAFICA_3D.md): forme tornite e arrotondate. Metalli satinati
// (richiesta dell'utente: «omettere così tanto realismo nei riflessi su armatura ed elmo»): niente mappa
// d'ambiente, solo il luccichio del sole (Phong); stoffa, cuoio e legno opachi (Lambert).
const COL = {
  acciaio:     { tipo: 'metallo', color: '#b3bac1', specular: '#5c6168', shininess: 38 },
  acciaioScuro:{ tipo: 'metallo', color: '#80868d', specular: '#3a3e43', shininess: 24 },   // giunture, guanti, scarpe
  maglia:      { tipo: 'metallo', color: '#6c7177', specular: '#2c2f33', shininess: 14 },   // cotta di maglia
  sopraveste:  { color: PAL.rossoBandiera || '#8a1010' },
  mantello:    { color: '#5a1410' },
  cuoio:       { color: '#4e2c14' },
  ottone:      { tipo: 'metallo', color: '#a8853f', specular: '#4d3d1c', shininess: 30 },
  legno:       { color: '#6b4a2c' },
  fessura:     { color: '#0c0906' },
  // Abiti dei livelli bassi (docs/GRAFICA_3D.md, «Aspetto del cavaliere per livello»): stoffe e cuoio opachi.
  lana:        { color: '#6e5c44' },   // tunica del garzone
  lanaScura:   { color: '#463a2e' },   // calze
  imbottito:   { color: '#8c7350' },   // giaco imbottito dello scudiero
  cuoioChiaro: { color: '#6a4628' },   // stivali, guanti, cinghie
  pelle:       { color: '#a8806a' },   // viso, collo e mani nude
  capelli:     { color: '#3b2a1c' },   // capelli, sopracciglia e barba
  grigio:      { color: '#8e8983' },   // barba brizzolata del Cavaliere Maestro
};

/**
 * Abiti per rango (docs/GRAFICA_3D.md, «Aspetto del cavaliere per livello»; teste decise con l'utente il 2/12/2026). Un
 * abito per ognuno dei sette ranghi (js/knight.js, RANGHI), stessi snodi e misure del corpo. Il corpo cresce di pezzi:
 * stoffa → giaco → maglia e sopravveste → gambe di piastra → braccia e spallacci → gorgiera. La testa dice il rango:
 * - garzone: testa nuda, capelli, niente barba (ha 14 anni); tunica di lana, niente armi;
 * - scudiero (appena investito, niente barba): cappello di ferro a tesa larga, viso scoperto; giaco imbottito, spada corta, scudo tondo;
 * - errante: camaglio di maglia aperto sul viso e cervelliera; maglia e sopravveste, spada, scudo, mantello, speroni;
 * - esperto: bacinetto aperto a punta con nasale, camaglio; in più gambe di piastra;
 * - maestro: bacinetto con la visiera alzata, barba brizzolata; in più braccia di piastra e spallacci;
 * - veterano: bacinetto con la visiera a becco chiusa; armatura completa con gorgiera;
 * - leggenda: grande elmo decorato (corona, croce dorata), armatura completa.
 * Viso (occhi, naso, sopracciglia, barba) solo dove si vede: dal garzone al maestro.
 */
export const ABITI = ['garzone', 'scudiero', 'errante', 'esperto', 'maestro', 'veterano', 'leggenda'];
/** Abito per il rango del cavaliere (js/knight.js, RANGHI); i ranghi dei salvataggi di prima: ventura → esperto, campione → veterano. */
export function abitoPerRango(rango) {
  if (ABITI.includes(rango)) return rango;
  return { ventura: 'esperto', campione: 'veterano' }[rango] ?? 'errante';
}

// ─── Costruzione del modello ────────────────────────────────────────────

function materiali() {
  const m = {};
  for (const [k, { tipo, ...p }] of Object.entries(COL)) {
    m[k] = tipo === 'metallo' ? new THREE.MeshPhongMaterial(p) : new THREE.MeshLambertMaterial(p);
  }
  m.mantello.side = THREE.DoubleSide;
  m.sopraveste.side = THREE.DoubleSide;   // la falda è un tronco di cono aperto
  // Stemma dipinto su scudo e petto (G3 passo 2): due tele piccole per modello, ridipinte solo quando cambia la livrea.
  const tela = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  m.stemmaScudo = new THREE.MeshLambertMaterial({ map: tela(128, 168) });
  m.stemmaPetto = new THREE.MeshLambertMaterial({ map: tela(64, 76), alphaTest: 0.5, side: THREE.DoubleSide });
  // mantello: fondo e ornamenti della casata dipinti su una tela (applicaLivrea); finché non c'è livrea, il rosso scuro
  m.mantello.map = tela(256, 512);
  dipingiMantello(m.mantello.map.image, COL.mantello.color, null, 0);
  m.mantello.color.set('#ffffff');
  return m;
}

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
}

function cyl(rTop, rBot, h, seg, mat, x = 0, y = 0, z = 0) {
  return mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, x, y, z);
}

/**
 * Solido di rotazione attorno all'asse Y. profilo: [[raggio, y], ...] dall'alto in basso o viceversa.
 * sx/sz schiacciano la sezione (ellisse); seg = segmenti attorno all'asse.
 */
function tornio(profilo, mat, { seg = 20, sx = 1, sz = 1, x = 0, y = 0, z = 0 } = {}) {
  const geo = new THREE.LatheGeometry(profilo.map(([r, py]) => new THREE.Vector2(r, py)), seg);
  geo.scale(sx, 1, sz);
  geo.computeVertexNormals();
  return mesh(geo, mat, x, y, z);
}

/** Calotta sferica (cupola) di apertura `apertura` radianti, con il polo verso +Y. */
function calotta(r, apertura, mat, seg = 18) {
  return mesh(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg / 2)), 0, Math.PI * 2, 0, apertura), mat);
}

/** Incurva una geometria come se fosse appoggiata su un cilindro verticale: z -= k·x². */
function incurva(geo, k) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getX(i) * p.getX(i));
  geo.computeVertexNormals();
  return geo;
}

function pivot(x, y, z, ...figli) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  for (const f of figli) g.add(f);
  return g;
}

/** Scarpa di ferro (sabaton): lamine sovrapposte sul collo del piede, punta arrotondata, suola di cuoio. */
function scarpa(m) {
  const g = new THREE.Group();
  g.add(box(0.11, 0.02, 0.27, m.cuoio, 0, -PIEDE + 0.01, 0.05));                 // suola
  const LAMINE = 4;
  for (let i = 0; i < LAMINE; i++) {
    const t = i / (LAMINE - 1);
    const r = 0.06 - 0.012 * t;
    const lam = new THREE.CylinderGeometry(r, r, 0.065, 14, 1, true, -Math.PI / 2, Math.PI);
    lam.rotateZ(Math.PI / 2);                                  // asse lungo X, mezzo cilindro verso l'alto
    const s = mesh(lam, m.acciaioScuro, 0, -PIEDE + 0.02, -0.04 + t * 0.15);
    s.scale.set(0.9, 0.95 - 0.25 * t, 1);
    g.add(s);
  }
  const punta = calotta(0.05, Math.PI / 2, m.acciaioScuro, 14);
  punta.rotation.x = Math.PI / 2;                              // cupola in avanti
  punta.scale.set(0.95, 1.4, 0.55);
  punta.position.set(0, -PIEDE + 0.02, 0.15);
  g.add(punta);
  const tallone = calotta(0.055, Math.PI / 2, m.acciaioScuro, 14);
  tallone.rotation.x = -Math.PI / 2;
  tallone.scale.set(0.95, 0.8, 0.9);
  tallone.position.set(0, -PIEDE + 0.03, -0.06);
  g.add(tallone);
  return g;
}

/** Scarpa o stivale di cuoio (abiti senza armatura); `sperone`: sperone dorato al tallone (cavaliere). */
function scarpaCuoio(m, mat, sperone = false) {
  const g = new THREE.Group();
  g.add(box(0.1, 0.02, 0.26, m.cuoio, 0, -PIEDE + 0.01, 0.05));                  // suola
  const tomaia = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mat);
  tomaia.scale.set(0.85, 0.7, 2.0);
  tomaia.position.set(0, -PIEDE + 0.04, 0.06);
  g.add(tomaia);
  if (sperone) {
    const arco = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.006, 4, 14, Math.PI), m.ottone);
    arco.rotation.x = -Math.PI / 2;                             // archetto attorno al tallone, verso dietro
    arco.position.set(0, -PIEDE + 0.045, 0.0);
    g.add(arco);
    const punta = cyl(0.006, 0.003, 0.05, 5, m.ottone, 0, -PIEDE + 0.045, -0.075);
    punta.rotation.x = Math.PI / 2;                              // la punta dello sperone, dritta all'indietro
    g.add(punta);
  }
  return g;
}

/** Gamba di stoffa o di maglia (abiti senza armatura): coscia, stinco, scarpa o stivale. */
function gambaStoffa(m, x, abito) {
  const coscia = abito === 'errante' ? m.maglia : m.lanaScura;
  const stivale = abito !== 'garzone';
  const caviglia = pivot(0, -STINCO, 0, scarpaCuoio(m, stivale ? m.cuoioChiaro : m.cuoio, abito === 'errante'));
  const ginocchio = pivot(0, -COSCIA, 0,
    stivale
      ? tornio([[0.0, -STINCO + 0.005], [0.05, -STINCO + 0.01], [0.054, -0.2], [0.064, -0.08], [0.068, -0.03],
        [0.0, -0.03]], m.cuoioChiaro, { seg: 14, sz: 1.1 })                              // stivale fin sotto il ginocchio
      : tornio([[0.0, -STINCO + 0.005], [0.044, -STINCO + 0.01], [0.05, -0.2], [0.058, -0.1], [0.055, 0.0],
        [0.0, 0.0]], coscia, { seg: 12, sz: 1.1 }),                                     // calza
    ...(stivale ? [tornio([[0.06, -0.03], [0.058, 0.02], [0.0, 0.02]], coscia, { seg: 12, sz: 1.1 })] : []),
    caviglia,
  );
  const anca = pivot(x, ALTEZZA_ANCA, 0,
    tornio([[0.0, 0.02], [0.085, 0.02], [0.086, -0.1], [0.072, -0.3], [0.062, -COSCIA + 0.02],
      [0.0, -COSCIA + 0.02]], coscia, { seg: 14, sz: 1.05 }),
    ginocchio,
  );
  return { anca, ginocchio, caviglia };
}

/** Gamba: anca → coscia → ginocchio → stinco → caviglia → piede. */
function gamba(m, x, abito = 'veterano') {
  if (ABITI.indexOf(abito) < 3) return gambaStoffa(m, x, abito);   // piastra dal Cavaliere Esperto
  const esterno = Math.sign(x) || 1;   // lato esterno della gamba (+X per la sinistra)
  const caviglia = pivot(0, -STINCO, 0, scarpa(m));

  const ginocchiera = calotta(0.066, 1.3, m.acciaio, 16);
  ginocchiera.rotation.x = Math.PI / 2;                        // cupola rivolta in avanti
  ginocchiera.scale.set(1, 1, 0.9);
  ginocchiera.position.set(0, -0.005, 0.045);
  const ventaglio = cyl(0.055, 0.055, 0.008, 16, m.acciaio, 0.065 * esterno, 0, 0.02);   // ala esterna
  ventaglio.rotation.z = Math.PI / 2;
  ventaglio.scale.set(1, 1, 0.8);

  const ginocchio = pivot(0, -COSCIA, 0,
    // schiniere: polpaccio più largo, caviglia stretta
    tornio([[0.0, -STINCO + 0.005], [0.048, -STINCO + 0.01], [0.05, -STINCO + 0.06], [0.066, -0.2],
      [0.072, -0.12], [0.064, -0.04], [0.06, 0.0], [0.0, 0.0]], m.acciaio, { sz: 1.12 }),
    ginocchiera, ventaglio,
    caviglia,
  );
  const anca = pivot(x, ALTEZZA_ANCA, 0,
    // maglia sotto, cosciale sopra (la placca copre davanti e di lato)
    tornio([[0.0, 0.02], [0.085, 0.02], [0.088, -0.1], [0.075, -0.3], [0.066, -COSCIA + 0.02],
      [0.0, -COSCIA + 0.02]], m.maglia, { sz: 1.05 }),
    tornio([[0.093, 0.0], [0.094, -0.1], [0.082, -0.3], [0.072, -COSCIA + 0.05]], m.acciaio,
      { seg: 20, sz: 1.08 }),
    ginocchio,
  );
  return { anca, ginocchio, caviglia };
}

/** Guanto di ferro (o di cuoio, o la mano nuda con `mat`): polsino svasato, dorso, dita chiuse a pugno, pollice. */
function guanto(m, mat = m.acciaioScuro, polsino = true) {
  const g = new THREE.Group();
  if (polsino) g.add(tornio([[0.046, 0.0], [0.05, -0.02], [0.066, -0.07], [0.064, -0.08]], mat));   // polsino
  const dorso = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), mat);
  dorso.scale.set(0.75, 1.25, 1.0);
  dorso.position.set(0, -0.12, 0.005);
  g.add(dorso);
  const dita = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.06, 4, 10), mat);
  dita.rotation.z = Math.PI / 2;
  dita.position.set(0, -0.165, 0.03);
  g.add(dita);
  const pollice = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.04, 4, 8), mat);
  pollice.rotation.x = 0.6;
  pollice.position.set(0, -0.125, 0.055);
  g.add(pollice);
  return g;
}

/** Braccio di stoffa, imbottito o di maglia (abiti senza armatura). Stessi snodi del braccio d'armatura. */
function braccioStoffa(m, x, abito) {
  const mat = { garzone: m.lana, scudiero: m.imbottito }[abito] ?? m.maglia;
  const mano = abito === 'garzone' ? guanto(m, m.pelle, false) : guanto(m, m.cuoioChiaro);
  const gomito = pivot(0, -0.30, 0,
    tornio([[0.0, 0.02], [0.05, 0.02], [0.052, -0.06], [0.046, -0.2], [0.042, -0.25], [0.0, -0.25]], mat,
      { seg: 12, sz: 1.05 }),                                  // avambraccio
    pivot(0, -0.24, 0, mano),
  );
  const deltoide = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 7), mat);   // raccordo arrotondato con il busto
  deltoide.scale.set(1, 0.9, 0.85);
  deltoide.position.set(-0.012 * Math.sign(x), 0.0, 0);
  const spalla = pivot(x, 0.42, 0,
    tornio([[0.0, 0.03], [0.07, 0.02], [0.07, -0.08], [0.058, -0.28], [0.0, -0.3]], mat, { seg: 12, sz: 1.05 }),
    deltoide,
    gomito,
  );
  return { spalla, gomito, mano: gomito.children[gomito.children.length - 1] };
}

/** Braccio: spalla → braccio → gomito → avambraccio → guanto. Restituisce { spalla, gomito }. */
function braccio(m, x, abito = 'veterano') {
  if (ABITI.indexOf(abito) < 4) return braccioStoffa(m, x, abito);   // piastra dal Cavaliere Maestro
  const esterno = Math.sign(x) || 1;
  const cubitiera = calotta(0.06, 1.3, m.acciaio, 16);
  cubitiera.rotation.x = -Math.PI / 2;                         // cupola rivolta all'indietro (gomito)
  cubitiera.position.set(0, 0, -0.03);
  const ala = cyl(0.05, 0.05, 0.008, 16, m.acciaio, 0.058 * esterno, 0, -0.005);
  ala.rotation.z = Math.PI / 2;
  const gomito = pivot(0, -0.30, 0,
    tornio([[0.0, 0.0], [0.052, 0.0], [0.056, -0.06], [0.05, -0.2], [0.045, -0.25], [0.0, -0.25]],
      m.acciaio, { sz: 1.05 }),                                // bracciale
    cubitiera, ala,
    pivot(0, -0.24, 0, guanto(m)),
  );
  const mano = gomito.children[gomito.children.length - 1];
  const spalla = pivot(x, 0.42, 0,
    tornio([[0.0, 0.02], [0.064, 0.02], [0.068, -0.08], [0.058, -0.28], [0.0, -0.28]], m.acciaio,
      { sz: 1.05 }),                                           // cannone del braccio
    gomito,
  );
  return { spalla, gomito, mano };
}

/**
 * Torcia nella mano destra (viaggio di notte, docs/GDD.md §2): manico di legno, testa di stoppa e pece, fiamma.
 * Tre forme in tre chiamate di disegno; la luce non è qui: la fiamma è una delle luci vicine (main.js, luciVicine).
 * Asse della torcia lungo +Y del gruppo, ruotato perché con il braccio alzato (posaTorcia) stia quasi in verticale.
 */
function torciaInMano(m) {
  const g = new THREE.Group();
  g.name = 'torcia';
  g.add(cyl(0.017, 0.014, 0.56, 6, m.legno, 0, 0.12, 0));                       // manico
  g.add(cyl(0.036, 0.028, 0.11, 7, m.fessura, 0, 0.42, 0));                     // stoppa e pece
  const fiamma = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 7, 1, true),
    new THREE.MeshBasicMaterial({ toneMapped: false, color: '#ffb35a', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }));
  fiamma.geometry.translate(0, 0.13, 0);                                          // la base sulla stoppa
  fiamma.position.set(0, 0.46, 0);
  fiamma.name = 'fiamma-torcia';
  g.add(fiamma);
  g.position.set(0, -0.14, 0.03);
  g.rotation.x = 1.6;
  g.visible = false;
  return { g, fiamma };
}

/** Spallaccio a lamine sovrapposte, appoggiato sulla spalla (lato: -1 destra, +1 sinistra). */
function spallaccio(m, lato) {
  const g = new THREE.Group();
  const LAMINE = 4;
  for (let i = 0; i < LAMINE; i++) {
    const c = calotta(0.13 - i * 0.006, 1.05 - i * 0.06, m.acciaio, 20);
    c.scale.set(1, 0.75, 0.95);
    c.position.set(0.012 * i * lato, -0.045 * i, 0);
    c.rotation.z = -lato * (0.35 + i * 0.12);                  // si apre verso l'esterno e in basso
    g.add(c);
  }
  // bordo rinforzato della lamina più alta
  const bordo = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.007, 6, 24), m.acciaioScuro);
  bordo.rotation.x = Math.PI / 2;
  bordo.scale.set(1, 0.95, 1);
  bordo.position.set(0, 0.075, 0);
  bordo.rotation.y = 0;
  g.add(bordo);
  return g;
}

/** Elmo: grande elmo a sommità ogivale, con fessure per gli occhi, fori di respirazione e rinforzi in ottone. */
function elmo(m) {
  const g = new THREE.Group();
  const SZ = 1.1;   // un po' più profondo che largo (il viso sporge)
  g.add(tornio([[0.0, 0.0], [0.122, 0.0], [0.13, 0.05], [0.134, 0.15], [0.13, 0.22], [0.112, 0.27],
    [0.075, 0.305], [0.03, 0.322], [0.0, 0.325]], m.acciaio, { seg: 28, sz: SZ }));
  const fronte = 0.134 * SZ;                                   // raggio davanti all'altezza delle fessure
  for (const sx of [-1, 1]) {                                  // fessure per gli occhi, una per lato
    const f = box(0.075, 0.016, 0.03, m.fessura, sx * 0.045, 0.172, fronte - 0.01);
    f.rotation.y = sx * 0.32;
    g.add(f);
  }
  // rinforzi: fascia orizzontale sopra le fessure e croce verticale al centro del viso
  g.add(tornio([[0.136, 0.205], [0.137, 0.19]], m.ottone, { seg: 28, sz: SZ }));
  const croce = box(0.026, 0.2, 0.016, m.ottone, 0, 0.09, fronte + 0.002);
  g.add(croce);
  const bracci = box(0.18, 0.022, 0.016, m.ottone, 0, 0.11, fronte - 0.006);
  incurva(bracci.geometry, 1.6);
  g.add(bracci);
  // fori di respirazione sulla guancia destra (-X)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const a = -Math.PI / 2 + 0.55 + c * 0.17;                // angolo attorno all'asse, davanti a destra
      const foro = cyl(0.007, 0.007, 0.012, 6, m.fessura,
        Math.cos(a) * 0.131, 0.07 + r * 0.03, -Math.sin(a) * 0.131 * SZ);
      foro.rotation.set(Math.PI / 2, 0, 0);
      foro.lookAt(foro.position.clone().multiplyScalar(2));
      foro.rotateX(Math.PI / 2);
      g.add(foro);
    }
  }
  return g;
}

/** Sposta un oggetto e lo restituisce. */
function posa(o, x, y, z) { o.position.set(x, y, z); return o; }

/** Calotta sferica con il polo in alto: `fino` = frazione di π dall'alto (0,5 = mezza sfera). */
function cupola(r, fino, mat, seg = 16, anelli = 6) {
  return mesh(new THREE.SphereGeometry(r, seg, anelli, 0, Math.PI * 2, 0, Math.PI * fino), mat);
}

/**
 * Testa con il viso (low-poly, come il resto): collo, cranio, occhi, sopracciglia, naso, barba e baffi, capelli.
 * Origine alla base del collo, come l'elmo. `capelli`: false sotto un copricapo che li nasconde.
 */
function testaConViso(m, { barba = m.capelli, capelli = true } = {}) {
  const g = new THREE.Group();
  g.add(cyl(0.048, 0.054, 0.1, 10, m.pelle, 0, 0.05, 0));                          // collo
  const cranio = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 9), m.pelle);
  cranio.scale.set(0.92, 1.1, 1.0);
  cranio.position.set(0, 0.175, 0.005);
  g.add(cranio);
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.SphereGeometry(0.014, 6, 4), m.fessura, sx * 0.034, 0.19, 0.088));  // occhio
    const ciglio = box(0.038, 0.012, 0.014, m.capelli, sx * 0.035, 0.21, 0.093);
    ciglio.rotation.z = sx * -0.15;
    g.add(ciglio);
    g.add(mesh(new THREE.SphereGeometry(0.016, 6, 4), m.pelle, sx * 0.088, 0.17, 0.0));     // orecchio
  }
  const naso = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.045, 4), m.pelle);
  naso.rotation.x = Math.PI / 2 + 0.35;                        // punta in avanti e un poco in giù
  naso.position.set(0, 0.165, 0.103);
  g.add(naso);
  // barba: la metà davanti di una fascia di sfera attorno alla mascella, più il mento e i baffi
  if (barba) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.101, 12, 5, 0, Math.PI, Math.PI * 0.56, Math.PI * 0.3), barba);
  b.scale.set(0.95, 1.12, 1.02);
  b.position.set(0, 0.172, 0.01);
  g.add(b);
  const mento = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 5), barba);
  mento.scale.set(1.1, 0.9, 0.8);
  mento.position.set(0, 0.085, 0.08);
  g.add(mento);
  g.add(box(0.056, 0.012, 0.014, barba, 0, 0.143, 0.104));                         // baffi
  }
  if (capelli) {
    // calotta dei capelli inclinata all'indietro (la fronte resta scoperta) e la nuca
    const c = cupola(0.104, 0.42, m.capelli, 14, 6);
    c.scale.set(0.95, 1.08, 1.03);
    c.rotation.x = -0.32;
    c.position.set(0, 0.178, -0.004);
    g.add(c);
    const nuca = new THREE.Mesh(new THREE.SphereGeometry(0.103, 10, 4, Math.PI, Math.PI, Math.PI * 0.38, Math.PI * 0.27), m.capelli);
    nuca.scale.set(0.95, 1.1, 1.03);
    nuca.position.set(0, 0.175, 0.0);
    g.add(nuca);
  }
  return g;
}

/** Camaglio di maglia aperto sul viso: copre testa, orecchie e nuca, lascia fuori viso e barba. */
function camaglio(m) {
  const c = new THREE.Mesh(new THREE.SphereGeometry(0.113, 14, 8, Math.PI / 2 + 1.0, Math.PI * 2 - 2.0, 0, Math.PI * 0.8),
    m.maglia);
  c.scale.set(1.0, 1.12, 1.06);
  c.position.set(0, 0.172, 0.0);
  return c;
}

/** Bacinetto a punta (aperto sopra gli occhi); `chiuso`: scende fino al collo e chiude il viso. */
function bacinetto(m, chiuso = false) {
  const profilo = chiuso
    ? [[0.0, 0.02], [0.118, 0.025], [0.126, 0.12], [0.122, 0.2], [0.104, 0.27], [0.06, 0.325], [0.0, 0.365]]
    : [[0.121, 0.205], [0.116, 0.255], [0.09, 0.3], [0.05, 0.335], [0.0, 0.37]];
  return tornio(profilo, m.acciaio, { seg: 20, sz: 1.08 });
}

/** Testa per abito (vedi ABITI): viso, capelli e copricapo. Origine alla base del collo. */
const TESTA_VISO = 1.18;

function testaPerAbito(m, abito) {
  const g = new THREE.Group();
  if (abito === 'leggenda') {
    g.add(elmo(m));
    // corona d'oro attorno alla cima dell'elmo (un cilindro aperto con il bordo alto a punte: un solo oggetto) e una
    // croce dorata sopra (una sola forma estrusa)
    const corona = new THREE.CylinderGeometry(0.12, 0.124, 0.05, 12, 1, true);
    const p = corona.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0 && Math.round(Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI / 6)) % 2 === 0) p.setY(i, 0.055);
    }
    corona.computeVertexNormals();
    const oro = m.ottone.clone();
    oro.side = THREE.DoubleSide;
    const c = mesh(corona, oro, 0, 0.262, 0);
    c.scale.set(1, 1, 1.1);
    g.add(c);
    const croce = new THREE.Shape();
    for (const [x, y] of [[-0.008, 0], [0.008, 0], [0.008, 0.05], [0.03, 0.05], [0.03, 0.066], [0.008, 0.066], [0.008, 0.09],
      [-0.008, 0.09], [-0.008, 0.066], [-0.03, 0.066], [-0.03, 0.05], [-0.008, 0.05]]) croce[x === -0.008 && y === 0 ? 'moveTo' : 'lineTo'](x, y);
    const cg = new THREE.ExtrudeGeometry(croce, { depth: 0.014, bevelEnabled: false });
    cg.translate(0, 0, -0.007);
    g.add(mesh(cg, m.ottone, 0, 0.315, 0));
    return g;
  }
  if (abito === 'veterano') {
    g.add(bacinetto(m, true));
    // visiera a becco abbassata, con le fessure per gli occhi
    const becco = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 10), m.acciaio);
    becco.rotation.x = Math.PI / 2;
    becco.scale.set(1.15, 1, 0.9);
    becco.position.set(0, 0.155, 0.135);
    g.add(becco);
    for (const sx of [-1, 1]) {
      const f = box(0.05, 0.012, 0.03, m.fessura, sx * 0.034, 0.19, 0.128);
      f.rotation.y = sx * 0.4;
      g.add(f);
    }
    for (const sx of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.014, 6, 4), m.ottone, sx * 0.122, 0.2, 0.02));   // perni
    return g;
  }
  g.scale.setScalar(TESTA_VISO);             // testa con viso un po' più grande: si legge da lontano
  const scoperto = abito === 'garzone';
  g.add(testaConViso(m, { barba: abito === 'maestro' ? m.grigio : abito === 'garzone' || abito === 'scudiero' ? null : m.capelli, capelli: scoperto || abito === 'scudiero' }));
  if (abito === 'scudiero') {
    // cappello di ferro a tesa larga (da fante)
    g.add(posa(cupola(0.112, 0.46, m.acciaio, 16, 5), 0, 0.188, 0));
    const tesa = tornio([[0.158, 0.172], [0.138, 0.188], [0.11, 0.212]], m.acciaio, { seg: 20 });   // stretta, spiovente
    tesa.material = tesa.material.clone();
    tesa.material.side = THREE.DoubleSide;                     // la tesa si vede anche da sotto
    g.add(tesa);
  } else if (abito === 'errante') {
    g.add(camaglio(m));
    g.add(posa(cupola(0.12, 0.38, m.acciaio, 16, 5), 0, 0.188, 0));   // cervelliera
  } else if (abito === 'esperto' || abito === 'maestro') {
    g.add(camaglio(m));
    g.add(bacinetto(m));
    if (abito === 'esperto') g.add(box(0.02, 0.08, 0.014, m.acciaio, 0, 0.185, 0.122));     // nasale
    else {
      // visiera a becco alzata sulla fronte, con i perni alle tempie
      const becco = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.15, 10), m.acciaio);
      becco.rotation.x = -0.35;
      becco.scale.set(1.1, 1, 0.75);
      becco.position.set(0, 0.33, 0.07);
      g.add(becco);
      for (const sx of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.014, 6, 4), m.ottone, sx * 0.125, 0.225, 0.02));
    }
  }
  return g;
}

/** Camaglio sulle spalle, sopra il busto (non gira con la testa). */
function mantellina(mat, larga) {
  return tornio([[0.12, 0.6], [0.2, 0.52], [larga, 0.4], [larga + 0.01, 0.36]], mat,
    { seg: 20, sz: 0.72 });
}

/** Scudo tondo di legno dello scudiero, con bordo di cuoio e umbone di ferro; faccia verso +Z. */
function scudoTondo(m) {
  const g = new THREE.Group();
  const t = cyl(0.27, 0.27, 0.025, 20, m.legno);
  t.rotation.x = Math.PI / 2;
  g.add(t);
  const bordo = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.014, 5, 24), m.cuoioChiaro);
  g.add(bordo);
  const umbone = calotta(0.06, 1.3, m.acciaioScuro, 12);
  umbone.rotation.x = Math.PI / 2;
  umbone.scale.set(1, 0.6, 1);
  umbone.position.z = 0.012;
  g.add(umbone);
  return g;
}

/** Scudo a goccia (heater) curvo, con bordo di ferro e lo stemma dipinto; la faccia guarda verso +Z del gruppo. */
function scudo(m) {
  const forma = (k) => {
    const s = new THREE.Shape();
    s.moveTo(-0.24 * k, 0.30 * k);
    s.lineTo(0.24 * k, 0.30 * k);
    s.lineTo(0.24 * k, 0.05 * k);
    s.quadraticCurveTo(0.24 * k, -0.18 * k, 0, -0.33 * k);
    s.quadraticCurveTo(-0.24 * k, -0.18 * k, -0.24 * k, 0.05 * k);
    s.closePath();
    return s;
  };
  const CURVA = 0.9;
  const tavola = new THREE.ExtrudeGeometry(forma(1), {
    depth: 0.03, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 10,
  });
  tavola.translate(0, 0, -0.015);
  // suddivisione per poterla incurvare: si ricampiona con molti vertici lungo X
  const g = new THREE.Group();
  const facciaGeo = incurva(suddividiX(tavola, 0.03), CURVA);
  // UV della faccia dalla forma (x, y prima di incurvare): lo stemma dipinto (G3 passo 2) copre la tavola intera.
  const pf = facciaGeo.attributes.position, uv = new Float32Array(pf.count * 2);
  for (let i = 0; i < pf.count; i++) { uv[2 * i] = (pf.getX(i) + 0.24) / 0.48; uv[2 * i + 1] = (pf.getY(i) + 0.33) / 0.63; }
  facciaGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.add(new THREE.Mesh(facciaGeo, [m.stemmaScudo, m.legno]));
  // bordo di ferro (d'oro con l'Onore alto): forma esterna meno forma interna
  const anello = forma(1.0);
  anello.holes.push(forma(0.93));
  const bordo = new THREE.ExtrudeGeometry(anello, { depth: 0.04, bevelEnabled: false, curveSegments: 10 });
  bordo.translate(0, 0, -0.019);
  const mb = new THREE.Mesh(incurva(suddividiX(bordo, 0.03), CURVA), m.acciaioScuro);
  g.add(mb);
  g.userData.bordo = mb;
  return g;
}

/**
 * Le facce piane delle ExtrudeGeometry hanno pochi vertici: per incurvarle si spezzano i triangoli
 * finché nessun lato supera `passo` metri lungo X (suddivisione ricorsiva al punto medio).
 */
function suddividiX(geo, passo) {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.attributes.position;
  const gruppi = src.groups.length ? src.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
  const out = [];
  const outGruppi = [];
  const v = (i) => new THREE.Vector3().fromBufferAttribute(pos, i);
  function spezza(a, b, c, liv) {
    const lati = [[a, b, c], [b, c, a], [c, a, b]];
    let peggiore = null, maxL = passo;
    for (const [p, q, r] of lati) {
      const l = Math.abs(p.x - q.x);
      if (l > maxL) { maxL = l; peggiore = [p, q, r]; }
    }
    if (!peggiore || liv > 8) { out.push(a, b, c); return 3; }
    const [p, q, r] = peggiore;
    const mid = p.clone().add(q).multiplyScalar(0.5);
    return spezza(p, mid, r, liv + 1) + spezza(mid, q, r, liv + 1);
  }
  for (const gr of gruppi) {
    const inizio = out.length;
    for (let i = gr.start; i < gr.start + gr.count; i += 3) spezza(v(i), v(i + 1), v(i + 2), 0);
    outGruppi.push({ start: inizio, count: out.length - inizio, materialIndex: gr.materialIndex });
  }
  const res = new THREE.BufferGeometry().setFromPoints(out);
  for (const gr of outGruppi) res.addGroup(gr.start, gr.count, gr.materialIndex);
  return res;
}

/** Spada nel fodero, appesa alla cintura: la lama scende lungo -Y, l'elsa sta sopra l'origine. */
function spadaNelFodero(m) {
  const g = new THREE.Group();
  const fodero = tornio([[0.0, 0.0], [0.03, 0.0], [0.03, -0.5], [0.022, -0.64], [0.0, -0.66]], m.cuoio,
    { seg: 12, sz: 0.45 });
  g.add(fodero);
  g.add(tornio([[0.032, 0.0], [0.032, -0.05], [0.0, -0.05]], m.ottone, { seg: 12, sz: 0.5 }));       // bocchetta
  g.add(tornio([[0.0, -0.58], [0.025, -0.58], [0.024, -0.64], [0.0, -0.67]], m.ottone,
    { seg: 12, sz: 0.5 }));                                                                      // puntale
  // guardia: barra che si assottiglia verso le estremità
  const guardia = tornio([[0.0, -0.11], [0.012, -0.1], [0.016, 0.0], [0.012, 0.1], [0.0, 0.11]], m.acciaio,
    { seg: 10 });
  guardia.rotation.z = Math.PI / 2;
  guardia.position.y = 0.01;
  g.add(guardia);
  g.add(tornio([[0.017, 0.02], [0.019, 0.09], [0.017, 0.16]], m.cuoio, { seg: 10, y: 0 }));          // impugnatura
  const pomolo = cyl(0.035, 0.035, 0.022, 18, m.ottone, 0, 0.19, 0);                              // a disco
  pomolo.rotation.x = Math.PI / 2;
  g.add(pomolo);
  return g;
}

/** Mantello: telo che si allarga verso il basso e avvolge un po' la schiena, appeso alle spalle. */
function mantello(m) {
  // pieghe verticali che si aprono a ventaglio verso il basso (fatte su u, prima di allargare l'orlo), angoli dell'orlo
  // arrotondati e orlo che segue le pieghe: un panno che cade, non una lastra
  const geo = new THREE.PlaneGeometry(0.46, 1.02, 28, 14);
  geo.translate(0, -0.51, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = -p.getY(i);                      // 0 in alto, 1 in basso
    const u = p.getX(i) / 0.23;                // −1 … 1
    const fase = u * Math.PI * 3.5;            // sette mezze pieghe
    const x = p.getX(i) * (1 + 0.38 * t);
    p.setX(i, x);
    p.setY(i, p.getY(i) + 0.014 * t * Math.cos(fase) + 0.05 * t * t * Math.abs(u) ** 3);
    // avvolge la schiena (centro più indietro dei bordi); le pieghe vanno solo all'indietro: la falda non le buca
    p.setZ(i, 1.1 * x * x - (0.004 + 0.034 * t) * (0.5 + 0.5 * Math.cos(fase)));
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m.mantello);
  // Drappeggio (collaudo dell'utente, 5/12/2026: in corsa e in sella era una lastra rigida, alta e staccata): il panno
  // non ruota tutto insieme, si piega lungo la sua lunghezza come stoffa pesante. `ang`: quanto l'orlo va all'indietro
  // (rad, la cima resta quasi verticale); `onda`: ampiezza dell'ondeggiare; `tempo` in s. Le righe dell'orlo seguono la
  // curva calcolata riga per riga (15 righe, ~450 vertici: lavoro minimo).
  const base = Float32Array.from(p.array), RIGHE = 15, COL = 29, L = 1.02 / (RIGHE - 1);
  const ry = new Float32Array(RIGHE), rz = new Float32Array(RIGHE);
  let ultimo = '';
  mesh.userData.drappeggia = (ang, onda = 0, tempo = 0, curva = 1.4) => {
    const chiave = `${ang.toFixed(3)}|${curva}|${(onda * Math.sin(tempo * 3.1)).toFixed(3)}`;
    if (chiave === ultimo) return;
    ultimo = chiave;
    let y = 0, z = 0;
    for (let r = 0; r < RIGHE; r++) {
      const t = r / (RIGHE - 1);
      ry[r] = y; rz[r] = z;
      const th = ang * Math.pow(t + 0.5 / (RIGHE - 1), curva) + onda * t * Math.sin(tempo * 3.1 - t * 4.5);
      y -= Math.cos(th) * L; z -= Math.sin(th) * L;
    }
    for (let i = 0; i < p.count; i++) {
      const r = Math.floor(i / COL), t = r / (RIGHE - 1);
      const by = base[i * 3 + 1] + t * 1.02;            // scarto dell'orlo rispetto alla sua riga (pieghe, angoli)
      const u = base[i * 3] / 0.3;
      const ondaX = onda * t * 0.6 * Math.sin(tempo * 2.3 + u * 2.2 - t * 3);   // un poco di moto anche di lato
      p.array[i * 3 + 1] = ry[r] + by;
      p.array[i * 3 + 2] = rz[r] + base[i * 3 + 2] + ondaX * 0.04;
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  };
  return mesh;
}

/**
 * Dipinge il mantello sulla sua tela (in alto il collo, in basso l'orlo): fondo e ornamenti nel secondo smalto dello
 * stemma, in uno dei temi; `stemma`: lo stemma della casata grande sul dorso (cavaliere giurato). Il tema è fisso per
 * stemma (dalla sua chiave): tutti i giurati di una casata portano lo stesso mantello. Temi: bordura, fasce all'orlo,
 * seminato di crocette, grande croce sul dorso, scaglioni all'orlo; col grande stemma solo quelli che lasciano libero il
 * dorso (bordura, fasce, scaglioni).
 */
const TEMI_MANTELLO = 5;
let _telaStemma = null;
function dipingiMantello(c, fondo, ornato, tema, stemma = null) {
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.scale(c.width / 128, c.height / 256);    // i temi sono disegnati su 128×256
  const W = 128, H = 256;
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, W, H);
  if (ornato) disegnaTema(ctx, W, H, ornato, tema);
  ctx.restore();
  if (stemma) {
    // lo stemma (nella sagoma dello scudo) su una tela a parte, poi sul dorso con un filetto nel secondo smalto
    if (!_telaStemma) { _telaStemma = document.createElement('canvas'); _telaStemma.width = 100; _telaStemma.height = 120; }
    dipingiStemma(_telaStemma.getContext('2d'), 100, 120, stemma, true);
    const k = c.width / 128, w = 74 * k, h = 89 * k, x = (c.width - w) / 2, y = 42 * k;
    ctx.save();
    ctx.translate(x - 3 * k, y - 3 * k);
    ctx.scale((w + 6 * k) / 100, (h + 7 * k) / 120);
    ctx.fillStyle = ornato || '#d4a42a';
    ctx.fill(new Path2D(SCUDO_SVG));
    ctx.restore();
    ctx.drawImage(_telaStemma, x, y, w, h);
  }
}
function disegnaTema(ctx, W, H, ornato, tema) {
  ctx.fillStyle = ornato;
  const rett = (x, y, w, h) => ctx.fillRect(x, y, w, h);
  if (tema === 0) {                            // bordura doppia lungo i lati e l'orlo
    rett(0, 0, 9, H); rett(W - 9, 0, 9, H); rett(0, H - 12, W, 12);
    rett(14, 0, 3, H - 16); rett(W - 17, 0, 3, H - 16); rett(14, H - 19, W - 28, 3);
  } else if (tema === 1) {                     // fasce all'orlo e una sotto il collo
    rett(0, H - 34, W, 10); rett(0, H - 18, W, 6); rett(0, 18, W, 6);
  } else if (tema === 2) {                     // seminato di crocette sfalsate
    for (let r = 0; r < 9; r++) for (let k = 0; k < 5; k++) {
      const x = 13 + k * 26 + (r % 2) * 13, y = 22 + r * 26;
      if (x > W - 6) continue;
      rett(x - 5, y - 1.5, 10, 3); rett(x - 1.5, y - 5, 3, 10);
    }
  } else if (tema === 3) {                     // grande croce sul dorso
    rett(W / 2 - 9, 30, 18, 150); rett(W / 2 - 42, 64, 84, 18);
  } else {                                     // due scaglioni all'orlo
    for (const y0 of [H - 70, H - 40]) {
      ctx.beginPath();
      ctx.moveTo(0, y0 + 34); ctx.lineTo(W / 2, y0); ctx.lineTo(W, y0 + 34);
      ctx.lineTo(W, y0 + 46); ctx.lineTo(W / 2, y0 + 12); ctx.lineTo(0, y0 + 46);
      ctx.closePath(); ctx.fill();
    }
  }
}
const temaCasata = (chiave) => { let h = 0; for (const ch of String(chiave)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % TEMI_MANTELLO; };

// ─── Livrea: colori e stemma (G3 passo 2, docs/GRAFICA_3D.md tranche B) ─────────────────────────────────
// { blasone: { campo, pezza, figura } | null, onore: 'alto' | 'medio' | 'basso', insegne: boolean, giurata: boolean }.
// Giurato: lo stemma della casata; di ventura: il proprio. Senza insegne (o con l'Onore basso: «il cavaliere senza
// colori») sopravveste di lana grezza, scudo di legno nudo, niente stemma sul petto, mantello scuro. Onore alto: bordo
// dello scudo dorato e mantello pregiato; con i colori di una casata il mantello ne prende il colore e gli ornamenti.
const LIVREA = { veste: '#6e5a40', scudoNudo: '#7a5a36', mantello: '#5a1410', mantelloScuro: '#2c2723' };
const ORO_SCURO = '#8a6a26';

/** Dipinge lo stemma (campo e figura) su un contesto 2D, nel riquadro w×h; `scudetto`: dentro la sagoma dello scudo. */
const _tracciati = new Map();
const _tracciato = (d) => { let p = _tracciati.get(d); if (!p) { p = new Path2D(d); _tracciati.set(d, p); } return p; };
export function dipingiStemma(ctx, w, h, b, scudetto = false) {
  ctx.clearRect(0, 0, w, h);
  if (!b) return;
  ctx.save();
  ctx.scale(w / 100, h / 120);
  const sagoma = new Path2D(SCUDO_SVG);
  if (scudetto) ctx.clip(sagoma);
  // Gli strati dello stemma (fazioni.js stratiBlasone): campo, pezze, figure con i dettagli, ritagli dei partiti.
  for (const st of stratiBlasone(b)) {
    ctx.save();
    if (st.clip) ctx.clip(_tracciato(st.clip));
    if (st.t) { ctx.translate(st.t.x, st.t.y); ctx.scale(st.t.s, st.t.s); }
    ctx.fillStyle = SMALTI[st.smalto];
    ctx.fill(_tracciato(st.d), st.evenodd ? 'evenodd' : 'nonzero');
    ctx.restore();
  }
  if (scudetto) { ctx.lineWidth = 5; ctx.strokeStyle = '#2a1c0c'; ctx.stroke(sagoma); }
  ctx.restore();
}

function applicaLivrea(mod, l) {
  const m = mod.mat;
  const b = l && l.insegne !== false && l.onore !== 'basso' ? l.blasone : null;
  m.sopraveste.color.set(b ? SMALTI[b.campo] : LIVREA.veste);
  const alto = l?.onore === 'alto', basso = l?.onore === 'basso' || (l && l.insegne === false);
  // mantello nel colore della casata (più cupo con l'Onore medio, pregiato con l'alto), ornamenti nel secondo smalto
  const mant = new THREE.Color(basso ? LIVREA.mantelloScuro : b ? SMALTI[b.campo] : LIVREA.mantello);
  if (b) mant.multiplyScalar(alto ? 0.62 : 0.42);
  // il colore sta nella tela (fondo e ornamenti della casata): il materiale resta bianco
  m.mantello.color.set('#ffffff');
  // giurato: lo stemma della casata sul dorso e il motivo fisso della casata; di ventura: il motivo del proprio stemma
  const giurato = !!(b && l.giurata);
  const tema = b ? (giurato ? [0, 1, 4][temaCasata(b.chiave) % 3] : temaCasata(b.chiave)) : 0;
  dipingiMantello(m.mantello.map.image, `#${mant.getHexString()}`, b ? SMALTI[b.pezza] : null, tema, giurato ? b : null);
  m.mantello.map.needsUpdate = true;
  for (const [mat, scudetto] of [[m.stemmaScudo, false], [m.stemmaPetto, true]]) {
    const c = mat.map.image, ctx = c.getContext('2d');
    if (b) dipingiStemma(ctx, c.width, c.height, b, scudetto);
    else { ctx.clearRect(0, 0, c.width, c.height); if (!scudetto) { ctx.fillStyle = LIVREA.scudoNudo; ctx.fillRect(0, 0, c.width, c.height); } }
    mat.map.needsUpdate = true;
  }
  if (mod.petto) mod.petto.visible = !!b;
  if (mod.scudo) mod.scudo.userData.bordo.material = alto ? m.ottone : m.acciaioScuro;
}


// ─── Corpo unico con scheletro (prova, 4/12/2026: ?corpo=nuovo, per ora solo lo Scudiero) ─────────────────────────
// Un solo SkinnedMesh per il corpo (pelle, stoffe e cuoio nei colori dei vertici: una chiamata di disegno), deformato
// dagli stessi snodi del modello a pezzi (anca, ginocchio, caviglia, spalla, gomito, mano, busto, testa: ora THREE.Bone),
// così animazioni e pose di createKnight restano quelle. Alle giunture i pesi sfumano fra i due snodi: niente spalle a
// palla né collo staccato. Elmi, armi e scudo restano pezzi rigidi appesi agli snodi.
let corpoNuovo = false;
/** Usa il corpo unico dove c'è (oggi: Scudiero). Si chiama prima di creare il cavaliere (main.js, ?corpo=nuovo). */
export function usaCorpoNuovo(si) { corpoNuovo = !!si; }

const SPALLA_NUOVA_X = 0.19;

function osso(x, y, z, ...figli) {
  const b = new THREE.Bone();
  b.position.set(x, y, z);
  for (const f of figli) b.add(f);
  return b;
}

/**
 * Costruttore della geometria a anelli orizzontali (il corpo a riposo è tutto in verticale: gambe e braccia pendono).
 * Ogni anello: { y, rx, rz, cx, cz, n (superellisse: 2 = ellisse, più alto = più squadrato) }; peso(x, y, z) →
 * [[osso, peso], ...]; colore(x, y, z, fronte) → THREE.Color (fronte: componente in avanti della direzione, −1…1).
 */
function creaCostruttore() {
  const pos = [], col = [], si = [], sw = [], idx = [];
  const aggiungiVertice = (x, y, z, peso, c) => {
    pos.push(x, y, z); col.push(c.r, c.g, c.b);
    const w = peso.filter(([, v]) => v > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const tot = w.reduce((t, [, v]) => t + v, 0) || 1;
    for (let k = 0; k < 4; k++) { si.push(w[k] ? w[k][0] : 0); sw.push(w[k] ? w[k][1] / tot : 0); }
    return pos.length / 3 - 1;
  };
  /** Solido di anelli; chiude sopra e sotto con un vertice al centro (cappe). `aperto`: senza cappe (gonne). */
  function solido(anelli, { seg = 16, peso, colore, aperto = false, pavimento = -Infinity, buco = null, forma = null }) {
    const righe = [];
    for (const a of anelli) {
      const riga = [];
      const n = a.n ?? 2;
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const c = Math.cos(t), s = Math.sin(t);
        const ex = Math.sign(c) * Math.abs(c) ** (2 / n), ez = Math.sign(s) * Math.abs(s) ** (2 / n);
        // zf/zb: profilo davanti e dietro separati (testa: mento avanti, nuca continua col collo)
        const rz = a.zf !== undefined ? (s >= 0 ? a.zf : a.zb) : a.rz;
        // forma(angolo, y, ultimo anello): raggio × k e quota + dy (le ciocche dei capelli)
        const fo = forma ? forma(t, a.y, a === anelli[anelli.length - 1]) : null;
        const x = (a.cx ?? 0) + a.rx * ex * (fo?.k ?? 1), z = (a.cz ?? 0) + rz * ez * (fo?.k ?? 1), y = Math.max(pavimento, a.y + (fo?.dy ?? 0));
        riga.push(aggiungiVertice(x, y, z, peso(x, y, z), colore(x, y, z, s)));
      }
      righe.push(riga);
    }
    for (let r = 0; r < righe.length - 1; r++) {
      const A = righe[r], B = righe[r + 1];
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg;
        // buco(y, fronte): niente faccia (apertura del viso nel camaglio)
        if (buco && buco((anelli[r].y + anelli[r + 1].y) / 2, Math.sin(((i + 0.5) / seg) * Math.PI * 2))) continue;
        // anelli dall'alto in basso: facce verso l'esterno
        idx.push(A[i], A[j], B[i], A[j], B[j], B[i]);
      }
    }
    if (aperto !== true) {
      for (const [r, sopra] of [[0, true], [righe.length - 1, false]]) {
        if (aperto === (sopra ? 'sopra' : 'sotto')) continue;
        const a = anelli[r], y = Math.max(pavimento, a.y + (sopra ? 0.004 : -0.004));
        const x = a.cx ?? 0, z = a.cz ?? 0;
        const centro = aggiungiVertice(x, y, z, peso(x, y, z), colore(x, y, z, 0));
        const R = righe[r];
        for (let i = 0; i < seg; i++) {
          const j = (i + 1) % seg;
          if (sopra) idx.push(centro, R[j], R[i]); else idx.push(centro, R[i], R[j]);
        }
      }
    }
  }
  /** Ellissoide (come anelli): centro, raggi, anelli in altezza. */
  function ellissoide([x, y, z], [rx, ry, rz], o) {
    const N = o.anelli ?? 7, an = [];
    for (let k = 0; k <= N; k++) {
      const f = Math.PI * (k / N);
      const r = Math.sin(f);
      an.push({ y: y + ry * Math.cos(f), rx: Math.max(rx * r, 1e-4), rz: Math.max(rz * r, 1e-4), cx: x, cz: z });
    }
    solido(an, { aperto: true, ...o });
  }
  function geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  /** Triangoli a facce piatte (vertici propri per faccia): naso a piramide, feritoie. tri: [[p0, p1, p2], ...]. */
  function poligono(tri, { peso, colore }) {
    for (const t of tri) for (const [x, y, z] of t) idx.push(aggiungiVertice(x, y, z, peso(x, y, z), colore(x, y, z, 0)));
  }
  return { solido, ellissoide, poligono, geometria };
}

/** Sfuma fra due ossa attorno alla quota di una giuntura: sopra `yj + h` tutto `sopra`, sotto `yj - h` tutto `sotto`. */
function giuntura(y, yj, h, sopra, sotto) {
  const t = THREE.MathUtils.clamp((y - (yj - h)) / (2 * h), 0, 1);
  const u = t * t * (3 - 2 * t);
  return [[sopra, u], [sotto, 1 - u]];
}

function buildCorpoUnico(abito) {
  const m = materiali();
  const liv = ABITI.indexOf(abito);
  const C = (hex) => new THREE.Color(hex);
  const K = { pelle: C('#b08468'), pelleOmbra: C('#8a6250'), capelli: C('#3b2a1c'), barba: C(abito === 'maestro' ? '#8e8983' : '#3a2818'),
    occhi: C('#1a120c'), giaco: C('#8c7350'), giacoCuciture: C('#6f5a3c'), calze: C('#463a2e'), lana: C('#6e5c44'),
    lanaOrlo: C('#5a4a36'), maglia: C('#767b82'), magliaScura: C('#5c6066'), stivali: C('#5c3c22'), scarpe: C('#4e2c14'),
    guanti: C('#6a4628'), guantiFerro: C('#80868d'), cintura: C('#3e2410'), fibbia: C('#a8853f'), labbra: C('#7a5040'),
    acciaio: C('#b3bac1'), acciaioScuro: C('#8a9097') };
  // Abito per rango (ABITI): stoffa del busto e delle maniche, gambe, piedi, mani; dal Cavaliere Errante maglia,
  // sopravveste (colori della livrea) e camaglio; dall'Esperto gambe di piastra, dal Maestro braccia e spallacci, dal
  // Veterano la gorgiera e l'elmo chiuso.
  const stoffa = liv === 0 ? K.lana : liv === 1 ? K.giaco : K.maglia;
  const orlo = liv === 0 ? K.lanaOrlo : liv === 1 ? K.giacoCuciture : K.magliaScura;
  const calze = liv <= 1 ? K.calze : K.maglia;
  const piede = liv === 0 ? K.scarpe : K.stivali;
  const mano = liv <= 2 ? K.pelle : liv === 3 ? K.guanti : K.guantiFerro;   // ranghi bassi più spogli
  const viso = liv <= 4;                           // dal Garzone al Maestro la testa si vede
  const ss = (a, b, v) => { const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ── Scheletro: stessi snodi e misure del modello a pezzi (y dal suolo) ──
  const Y_BUSTO = 0.98, Y_SPALLA = Y_BUSTO + 0.43, Y_TESTA = Y_BUSTO + 0.56;
  const Y_GOMITO = Y_SPALLA - 0.30, Y_POLSO = Y_GOMITO - 0.24;
  const Y_GIN = ALTEZZA_ANCA - COSCIA, Y_CAV = Y_GIN - STINCO;
  const root = new THREE.Group();
  root.name = 'cavaliere';
  root.userData.abito = abito;
  const corpo = osso(0, 0, 0);
  root.add(corpo);
  const gamba = (x) => {
    const caviglia = osso(0, -STINCO, 0);
    const ginocchio = osso(0, -COSCIA, 0, caviglia);
    const anca = osso(x, ALTEZZA_ANCA, 0, ginocchio);
    return { anca, ginocchio, caviglia };
  };
  const gambaD = gamba(-ANCA_X), gambaS = gamba(ANCA_X);
  corpo.add(gambaD.anca, gambaS.anca);
  const busto = osso(0, Y_BUSTO, 0);
  corpo.add(busto);
  const testa = osso(0, 0.56, 0);
  busto.add(testa);
  const braccio = (x) => {
    const mn = osso(0, -0.24, 0);
    const gomito = osso(0, -0.30, 0, mn);
    const spalla = osso(x, 0.43, 0, gomito);
    return { spalla, gomito, mano: mn };
  };
  const braccioD = braccio(-SPALLA_NUOVA_X), braccioS = braccio(SPALLA_NUOVA_X);
  busto.add(braccioD.spalla, braccioS.spalla);
  const ossa = [corpo, busto, testa, gambaD.anca, gambaD.ginocchio, gambaD.caviglia, gambaS.anca, gambaS.ginocchio,
    gambaS.caviglia, braccioD.spalla, braccioD.gomito, braccioD.mano, braccioS.spalla, braccioS.gomito, braccioS.mano];
  const I = (o) => ossa.indexOf(o);
  const uno = (o) => () => [[I(o), 1]];

  // Tre pelli sullo stesso scheletro: stoffa, cuoio, pelle e maglia (opache, colori nei vertici); ferro (lucido, colori
  // nei vertici); sopravveste (materiale della livrea: applicaLivrea ne cambia il colore).
  const B = creaCostruttore(), F = creaCostruttore(), V = creaCostruttore();

  // Pesi condivisi da busto, sopravveste, camaglio e spallacci: sopra la vita il busto; verso l'esterno della spalla
  // anche il braccio (profilo continuo collo-spalla-braccio); sotto la vita il bacino.
  const pesoBusto = (x, y) => {
    if (y < 1.1) return giuntura(y, 1.0, 0.05, I(busto), I(corpo));
    const k = 0.6 * ss(0.13, 0.2, Math.abs(x)) * ss(1.3, 1.38, y);
    return [[I(busto), 1 - k], [I(x > 0 ? braccioS.spalla : braccioD.spalla), k]];
  };
  // falda: scendendo segue sempre più le cosce; davanti molto (in sella, seduti e nel passo lungo la coscia non la buca),
  // dietro poco (resta un panno che pende); al centro si divide fra le due gambe, così non si strappa fra le cosce
  const pesoGonna = (altezza) => (x, y, z) => {
    const t = THREE.MathUtils.clamp((1.0 - y) / altezza, 0, 1);
    const k = t * (0.3 + 0.55 * ss(-0.09, 0.05, z)), a = ss(-0.07, 0.07, x);
    return [[I(busto), 1 - k], [I(gambaS.anca), k * a], [I(gambaD.anca), k * (1 - a)]];
  };
  const pesoFalda = pesoGonna(0.11);
  const piu = (anelli, d, dz = d) => anelli.map((a) => ({ ...a, rx: a.rx + d, rz: a.rz + dz }));

  // ── Bacino e busto: un solo tronco dalle anche al collo, spalle alte e breve pendenza verso il collo ──
  const tronco = [
    { y: 0.84, rx: 0.09, rz: 0.07 }, { y: 0.88, rx: 0.15, rz: 0.105 }, { y: 0.96, rx: 0.158, rz: 0.11 },
    { y: 1.05, rx: 0.148, rz: 0.104 }, { y: 1.15, rx: 0.153, rz: 0.113 }, { y: 1.25, rx: 0.163, rz: 0.124, cz: 0.006 },
    { y: 1.29, rx: 0.17, rz: 0.123, cz: 0.005 }, { y: 1.345, rx: 0.205, rz: 0.118 }, { y: 1.37, rx: 0.222, rz: 0.113 }, { y: 1.40, rx: 0.234, rz: 0.106 },
    { y: 1.43, rx: 0.23, rz: 0.097 }, { y: 1.455, rx: 0.205, rz: 0.088 }, { y: 1.472, rx: 0.155, rz: 0.08 },
    { y: 1.487, rx: 0.1, rz: 0.073 }, { y: 1.502, rx: 0.08, rz: 0.07, cz: 0.004 }, { y: 1.52, rx: 0.07, rz: 0.066, cz: 0.004 },
  ].map((a) => ({ ...a, n: a.y > 1.0 && a.y < 1.33 ? 2.5 : 2.2 }));
  B.solido(tronco, { seg: 24, peso: pesoBusto,
    colore: (x, y, z, f) => (liv <= 1 && Math.abs(y - 0.99) < 0.022 ? (Math.abs(x) < 0.03 && f > 0.6 ? K.fibbia : K.cintura)
      : liv === 1 && Math.abs(((y - 1.0) / 0.09) % 1) < 0.08 && y > 1.06 && y < 1.4 ? K.giacoCuciture : stoffa) });
  // falda: tunica del garzone fino al ginocchio, giaco dello scudiero a metà coscia; dal Cavaliere Errante la falda è
  // della sopravveste (sotto, la maglia delle gambe)
  const falda = (fondo) => [{ y: 0.99, rx: 0.15, rz: 0.104 }, { y: 0.93, rx: 0.182, rz: 0.128 }, { y: 0.86, rx: 0.202, rz: 0.14 },
    { y: 0.8, rx: 0.208, rz: 0.146 }, ...(fondo < 0.72 ? [{ y: 0.72, rx: 0.205, rz: 0.15 }] : []),
    { y: fondo, rx: 0.205 + (0.7 - fondo) * 0.12, rz: 0.152 + (0.7 - fondo) * 0.08 }];
  if (liv <= 1) {
    const fondo = liv === 0 ? 0.55 : 0.70;
    B.solido(falda(fondo), { seg: 24, aperto: true, peso: pesoFalda, colore: (x, y) => (y < fondo + 0.015 ? orlo : stoffa) });
  } else {
    // sopravveste: senza maniche, sopra la maglia, fino a metà coscia; colore della livrea (materiale m.sopraveste)
    // a canotta con le spalle larghe, fin sotto il collo: sopra la cotta e sopra il camaglio (foto dell'utente)
    const veste = piu(tronco.filter((a) => a.y >= 0.96 && a.y <= 1.487), 0.014, 0.016)
      .map((a) => (a.y >= 1.36 && a.y <= 1.44 ? { ...a, rx: a.rx + 0.008 } : a));
    V.solido([{ y: 1.506, rx: 0.092, rz: 0.084, cz: 0.004 }, ...veste.reverse()], { seg: 24, aperto: true, peso: pesoBusto, colore: () => K.acciaio });
    if (liv >= 5) {
      // Veterano e Leggenda: sopravveste lunga fin sotto il ginocchio, larga, che cade senza stringere le gambe
      const lunga = [...falda(0.72), { y: 0.56, rx: 0.24, rz: 0.178 }, { y: 0.40, rx: 0.27, rz: 0.2 }];
      const pesoLunga = pesoGonna(0.3);
      V.solido(piu(lunga, 0.012, 0.014), { seg: 24, aperto: true, peso: pesoLunga, colore: () => K.acciaio });
    } else {
      V.solido(piu(falda(liv === 2 ? 0.74 : 0.64), 0.012, 0.014), { seg: 24, aperto: true, peso: pesoFalda, colore: () => K.acciaio });
    }
    // cintura di cuoio sopra la sopravveste
    B.solido([{ y: 1.012, rx: 0.164, rz: 0.12 }, { y: 0.975, rx: 0.17, rz: 0.124 }], { seg: 24, aperto: true,
      peso: (x, y) => giuntura(y, 1.0, 0.05, I(busto), I(corpo)),
      colore: (x, y, z, f) => (Math.abs(x) < 0.03 && f > 0.6 ? K.fibbia : K.cintura) });
  }

  // ── Gambe: calze o maglia, stivali (scarpe per il garzone); dall'Esperto piastre sopra ──
  for (const g of [gambaD, gambaS]) {
    const x = g.anca.position.x;
    const pesoGamba = (px, y) => (y > 0.88 ? giuntura(y, 0.93, 0.04, I(corpo), I(g.anca))
      : y > (Y_GIN + Y_CAV) / 2 ? giuntura(y, Y_GIN, 0.05, I(g.anca), I(g.ginocchio))
        : giuntura(y, Y_CAV, 0.03, I(g.ginocchio), I(g.caviglia)));
    const anelliGamba = [
      { y: 0.97, rx: 0.05, rz: 0.058 }, { y: 0.92, rx: 0.062, rz: 0.073 }, { y: 0.86, rx: 0.074, rz: 0.083 }, { y: 0.80, rx: 0.077, rz: 0.085 },
      { y: 0.66, rx: 0.07, rz: 0.076 }, { y: 0.53, rx: 0.058, rz: 0.062 }, { y: Y_GIN, rx: 0.053, rz: 0.057 },
      { y: 0.41, rx: 0.062, rz: 0.066 }, { y: 0.39, rx: 0.06, rz: 0.065 }, { y: 0.31, rx: 0.062, rz: 0.069, cz: -0.008 },
      { y: 0.21, rx: 0.048, rz: 0.052 }, { y: 0.12, rx: 0.04, rz: 0.044 }, { y: Y_CAV, rx: 0.04, rz: 0.046 },
      { y: 0.04, rx: 0.044, rz: 0.05 },
    ].map((a) => ({ ...a, cx: x }));
    const stivale = liv >= 1 && liv <= 2;
    B.solido(anelliGamba, { seg: 14, peso: pesoGamba,
      colore: (px, y) => (stivale && y < 0.41 ? K.stivali : liv === 0 && y < 0.1 ? K.scarpe : calze) });
    if (liv <= 2) {
      // piede: stivale (o scarpa) a punta arrotondata, suola piatta
      B.ellissoide([x, 0.045, 0.045], [0.05, 0.05, 0.13], { seg: 12, anelli: 6, pavimento: 0.0, peso: uno(g.caviglia), colore: () => piede });
    } else {
      // piastre: cosciale, ginocchiera, schiniere e scarpa di ferro, sulla stessa pelle delle gambe
      const lucido = (y) => (y > 0.88 || y < 0.07 ? K.acciaioScuro : K.acciaio);
      F.solido(piu(anelliGamba.filter((a) => a.y <= 0.84 && a.y >= 0.5), 0.012), { seg: 14, aperto: true, peso: pesoGamba, colore: lucido });
      F.solido(piu(anelliGamba.filter((a) => a.y <= 0.43 && a.y >= 0.08), 0.012), { seg: 14, aperto: true, peso: pesoGamba, colore: lucido });
      F.ellissoide([x, Y_GIN, 0.04], [0.058, 0.06, 0.04], { seg: 12, anelli: 6,
        peso: () => [[I(g.anca), 0.5], [I(g.ginocchio), 0.5]], colore: () => K.acciaio });
      F.ellissoide([x, 0.05, 0.045], [0.054, 0.055, 0.14], { seg: 12, anelli: 6, pavimento: 0.0, peso: uno(g.caviglia), colore: () => K.acciaioScuro });
    }
  }

  // ── Braccia: nascono dalla spalla del busto; maniche, mani (nude, guanti di cuoio o di ferro); dal Maestro piastre ──
  for (const b of [braccioD, braccioS]) {
    const x = b.spalla.position.x;
    const pesoBraccio = (px, y) => (y > Y_SPALLA - 0.1
      ? [[I(busto), THREE.MathUtils.clamp((y - (Y_SPALLA - 0.06)) / 0.14, 0, 0.75)],
        [I(b.spalla), 1 - THREE.MathUtils.clamp((y - (Y_SPALLA - 0.06)) / 0.14, 0, 0.75)]]
      : y > (Y_GOMITO + Y_POLSO) / 2 ? giuntura(y, Y_GOMITO, 0.04, I(b.spalla), I(b.gomito))
        : giuntura(y, Y_POLSO, 0.02, I(b.gomito), I(b.mano)));
    // in alto un poco verso il busto, a filo della spalla
    const anelliBraccio = [
      { y: Y_SPALLA + 0.03, rx: 0.03, rz: 0.035 }, { y: Y_SPALLA + 0.01, rx: 0.056, rz: 0.064 },
      { y: Y_SPALLA - 0.04, rx: 0.065, rz: 0.07 }, { y: Y_SPALLA - 0.09, rx: 0.065, rz: 0.068 },
      { y: Y_SPALLA - 0.18, rx: 0.058, rz: 0.062 }, { y: Y_GOMITO, rx: 0.05, rz: 0.054 },
      { y: Y_GOMITO - 0.07, rx: 0.054, rz: 0.056 }, { y: Y_GOMITO - 0.16, rx: 0.045, rz: 0.046 },
      { y: Y_POLSO + 0.025, rx: 0.042, rz: 0.042 }, { y: Y_POLSO + 0.01, rx: 0.03, rz: 0.03 },
      // pugno chiuso (collaudo, 5/12/2026: le mani non si leggevano): palmo largo, nocche in avanti, chiuso sotto; regge
      // torcia, redini, arma e scudo
      { y: Y_POLSO - 0.015, rx: 0.033, rz: 0.044, cz: 0.008 }, { y: Y_POLSO - 0.045, rx: 0.037, rz: 0.05, cz: 0.012 },
      { y: Y_POLSO - 0.075, rx: 0.035, rz: 0.049, cz: 0.013 }, { y: Y_POLSO - 0.098, rx: 0.024, rz: 0.034, cz: 0.012 },
    ].map((a) => ({ ...a, cx: x * (1 - 0.05 * THREE.MathUtils.clamp((a.y - Y_GOMITO) / 0.15, 0, 1)) }));
    B.solido(anelliBraccio, { seg: 12, peso: pesoBraccio,
      colore: (px, y) => (y < Y_POLSO + 0.012 ? mano : y < Y_POLSO + 0.035 ? (liv >= 2 ? mano : orlo) : stoffa) });
    B.ellissoide([x, Y_POLSO - 0.05, 0.05], [0.014, 0.026, 0.014], { seg: 6, anelli: 4, peso: uno(b.mano), colore: () => mano });  // pollice
    B.ellissoide([x, Y_POLSO - 0.068, 0.052], [0.033, 0.02, 0.016], { seg: 8, anelli: 4, peso: uno(b.mano), colore: () => mano });  // nocche
    if (liv >= 4) {
      // bracciale e cannone di piastra, cubitiera al gomito, spallaccio a due lame che segue spalla e busto
      F.solido(piu(anelliBraccio.filter((a) => a.y <= Y_SPALLA - 0.05 && a.y >= Y_GOMITO + 0.02), 0.01), { seg: 12, aperto: true,
        peso: pesoBraccio, colore: () => K.acciaio });
      F.solido(piu(anelliBraccio.filter((a) => a.y <= Y_GOMITO - 0.03 && a.y >= Y_POLSO + 0.02), 0.01), { seg: 12, aperto: true,
        peso: pesoBraccio, colore: () => K.acciaio });
      F.ellissoide([x, Y_GOMITO, -0.015], [0.055, 0.05, 0.05], { seg: 12, anelli: 6,
        peso: () => [[I(b.spalla), 0.5], [I(b.gomito), 0.5]], colore: () => K.acciaioScuro });
      // paraspalle: un solo guscio arrotondato che segue la spalla dal collo a metà braccio, sopra la sopravveste
      const sg = Math.sign(x);
      const guscio = [
        // cupola che scende dal collo alla punta della spalla seguendone la pendenza, senza spigolo in cima
        // aderente: esce dalla sopravveste e la sfiora, senza sporgere come una spallina
        [1.49, 0.02, 0.03, 0.15], [1.482, 0.05, 0.07, 0.16], [1.468, 0.072, 0.1, 0.175], [1.45, 0.08, 0.112, 0.185],
        [1.425, 0.082, 0.118, 0.19], [1.40, 0.078, 0.112, 0.192], [1.375, 0.078, 0.104, 0.193], [1.36, 0.08, 0.1, 0.193],
      ].map(([y, rx, rz, cx]) => ({ y, rx, rz, cx: sg * cx }));
      // sotto la cupola due lame più strette, svasate in basso, che scendono sul braccio (foto dell'utente)
      for (const [y0, y1] of [[1.375, 1.325], [1.33, 1.28]]) {
        F.solido([{ y: y0, rx: 0.076, rz: 0.082, cx: sg * 0.195 }, { y: y1, rx: 0.083, rz: 0.09, cx: sg * 0.194 }],
          { seg: 16, aperto: true, colore: () => K.acciaio, peso: () => [[I(b.spalla), 1]] });
      }
      // rivetti lungo l'orlo della cupola e delle lame
      const rivetto = (cx, y, rx, rz, a, peso) => F.ellissoide([sg * (cx + (rx + 0.003) * Math.cos(a)), y, (rz + 0.003) * Math.sin(a)],
        [0.0075, 0.0075, 0.0075], { seg: 6, anelli: 3, peso, colore: () => K.acciaioScuro });
      const pCupola = () => [[I(busto), 0.1], [I(b.spalla), 0.9]];
      for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) rivetto(0.192, 1.39, 0.078, 0.108, a, pCupola);
      for (const y of [1.335, 1.29]) for (const a of [-0.7, 0, 0.7]) rivetto(0.194, y, 0.08, 0.087, a, () => [[I(b.spalla), 1]]);
      F.solido(guscio, { seg: 16, aperto: 'sotto', colore: () => K.acciaio, peso: (px, y) => {
        const t = 0.6 * THREE.MathUtils.clamp((y - 1.30) / 0.14, 0, 1);
        return [[I(busto), t], [I(b.spalla), 1 - t]];
      } });
    }
  }

  // ── Collo e testa: un solo solido dalla base del collo (dentro il busto) alla cima del capo ──
  const T = Y_TESTA - 0.075;               // testa più bassa sullo snodo: poco collo sopra le spalle
  // profilo davanti (zf) e dietro (zb) separati: il mento sporge, la nuca sale dal collo al cranio senza rientranze
  const PROFONDITA = 0.84;                // testa meno profonda dalla nuca al naso (richiesta dell'utente, 4/12/2026)
  const testaAnelli = [
    { y: T - 0.04, rx: 0.064, zf: 0.06, zb: 0.064 }, { y: T + 0.02, rx: 0.056, zf: 0.054, zb: 0.056 },
    { y: T + 0.065, rx: 0.054, zf: 0.056, zb: 0.054 },
    { y: T + 0.085, rx: 0.058, zf: 0.098, zb: 0.062 },             // sotto il mento: sporge sul collo, di profilo si vede
    { y: T + 0.105, rx: 0.068, zf: 0.11, zb: 0.074 },              // mascella
    { y: T + 0.135, rx: 0.077, zf: 0.109, zb: 0.086 },             // bocca
    { y: T + 0.17, rx: 0.082, zf: 0.108, zb: 0.093 },              // zigomi
    { y: T + 0.20, rx: 0.085, zf: 0.106, zb: 0.098 },              // occhi
    { y: T + 0.225, rx: 0.086, zf: 0.102, zb: 0.102 },             // sopracciglia
    // calotta arrotondata e più bassa (collaudo dell'utente, 4/12/2026: la testa era troppo cilindrica verso l'alto)
    { y: T + 0.245, rx: 0.085, zf: 0.1, zb: 0.103 },
    { y: T + 0.262, rx: 0.078, zf: 0.09, zb: 0.097 },
    { y: T + 0.276, rx: 0.063, zf: 0.072, zb: 0.081 },
    { y: T + 0.286, rx: 0.036, zf: 0.04, zb: 0.048 },
  ].map((a) => (a.y >= T + 0.08 ? { ...a, zf: a.zf * PROFONDITA, zb: a.zb * PROFONDITA } : a));
  const pesoTesta = (x, y) => giuntura(y, T + 0.02, 0.04, I(testa), I(busto));
  const pTesta = uno(testa);
  if (viso) {
    // Colori sfumati fra i vertici: la barba svanisce verso la nuca, i capelli scendono sotto le orecchie e si perdono
    // sul collo (richiesta dell'utente, 4/12/2026).
    const coloreTesta = (x, y, z, f) => {
        const c = K.pelleOmbra.clone().lerp(K.pelle, ss(T + 0.03, T + 0.09, y));
      const barba = (1 - ss(T + 0.13, T + 0.165, y)) * ss(T + 0.055, T + 0.085, y) * ss(-0.45, 0.1, f);
      if (liv > 1) c.lerp(K.barba, barba);                // Garzone (14 anni) e Scudiero (appena investito): niente barba (richiesta dell'utente, 10/12/2026)
      const nuca = ss(0.0, 0.5, -f) * ss(T + 0.04, T + 0.13, y);               // dietro: fin sotto le orecchie, sfumati
      const lati = ss(T + 0.2, T + 0.235, y) * (1 - ss(0.35, 0.65, f));         // ai lati, sopra le orecchie
      const capo = ss(T + 0.245, T + 0.268, y);                                 // sopra l'attaccatura, anche davanti
      return c.lerp(K.capelli, Math.max(nuca, lati, capo));
    };
    B.solido(testaAnelli, { seg: 20, peso: pesoTesta, colore: coloreTesta });
    // naso, orecchie, occhi, sopracciglia, baffi: masse che si leggono da lontano
    // naso: piramide a base triangolare che scende in avanti dalla radice fra gli occhi (richiesta dell'utente)
    const zN = 0.084, radice = [0, T + 0.218, zN - 0.008], sx_ = [-0.019, T + 0.16, zN - 0.004], dx_ = [0.019, T + 0.16, zN - 0.004];
    const punta = [0, T + 0.164, zN + 0.032];
    B.poligono([[radice, sx_, punta], [radice, punta, dx_], [sx_, dx_, punta]], { peso: pTesta, colore: () => K.pelle });
    for (const sx of [-1, 1]) {
      if (liv >= 1 && liv <= 2) B.ellissoide([sx * 0.083, T + 0.18, 0.0], [0.012, 0.026, 0.018], { seg: 8, anelli: 4, peso: pTesta, colore: () => K.pelleOmbra });
      B.ellissoide([sx * 0.031, T + 0.198, 0.093 * PROFONDITA], [0.016, 0.01, 0.01], { seg: 8, anelli: 4, peso: pTesta, colore: () => K.occhi });
      B.ellissoide([sx * 0.032, T + 0.217, 0.097 * PROFONDITA], [0.022, 0.007, 0.009], { seg: 8, anelli: 3, peso: pTesta, colore: () => K.barba });
    }
    if (liv > 1) B.ellissoide([0, T + 0.149, 0.101 * PROFONDITA], [0.034, 0.008, 0.012], { seg: 10, anelli: 3, peso: pTesta, colore: () => K.barba });   // baffi
    B.ellissoide([0, T + 0.127, 0.104 * PROFONDITA], [0.021, 0.0055, 0.009], { seg: 10, anelli: 3, peso: pTesta, colore: () => C('#8c4537') });   // bocca
    // Chioma media (collaudo dell'utente, 4/12/2026): un guscio sopra il cranio che copre orecchie e nuca fino alla
    // mascella, aperto sul viso. Il Garzone a capo scoperto la porta tutta; sotto il cappello di ferro (Scudiero) e
    // l'elmo col nasale (Errante) restano solo le ciocche alla nuca e sopra le orecchie, sotto il bordo.
    const sopra = liv === 0 ? Infinity : T + 0.222;
    let chioma;
    if (liv === 0) {
      // Garzone (collaudo dell'utente, 10/12/2026: «piatto sopra e dritto di lato»): cupola tonda sopra il cranio, più
      // piena sulla nuca, lati che rientrano verso il basso seguendo la testa; le punte finiscono sopra la mascella.
      chioma = [
        { y: T + 0.304, rx: 0.022, zf: 0.024, zb: 0.032 }, { y: T + 0.297, rx: 0.058, zf: 0.064, zb: 0.074 },
        { y: T + 0.284, rx: 0.083, zf: 0.09, zb: 0.1 }, { y: T + 0.264, rx: 0.098, zf: 0.105, zb: 0.114 },
        { y: T + 0.238, rx: 0.102, zf: 0.108, zb: 0.12 }, { y: T + 0.208, rx: 0.1, zf: 0.108, zb: 0.118 },
        { y: T + 0.178, rx: 0.095, zf: 0.1, zb: 0.112 }, { y: T + 0.148, rx: 0.088, zf: 0.09, zb: 0.104 },
        { y: T + 0.124, rx: 0.081, zf: 0.08, zb: 0.096 },
      ].map((a) => ({ ...a, zf: a.zf * PROFONDITA, zb: a.zb * PROFONDITA, cz: -0.004 }));
    } else {
      chioma = testaAnelli.filter((a) => a.y >= T + 0.12 && a.y <= sopra)
        .map((a) => ({ ...a, rx: a.rx + 0.014, zf: a.zf + 0.01, zb: a.zb + 0.018, cz: -0.004 }));
      chioma.push({ y: T + 0.095, rx: 0.088, zf: 0.07, zb: 0.098, cz: -0.006 });   // punte, appena svasate, alla mascella
      chioma.unshift({ y: sopra, rx: 0.09, zf: 0.08, zb: 0.1 });
    }
    // Ciocche (richiesta dell'utente, 10/12/2026: «un caschetto rigido, un tappo»): verso il basso cinque lobi che
    // sporgono e scendono sulla nuca e ai lati oltre le orecchie; toni appena diversi fra una ciocca e l'altra.
    const lobo = (t) => Math.max(0, Math.sin(t * 5 + 0.4)) ** 1.5;
    B.solido(chioma.sort((a, b) => b.y - a.y), { seg: 20, aperto: liv === 0 ? 'sotto' : true, peso: pTesta,
      // ciocche: sporgono di più verso il basso, le punte scendono in lobi irregolari; in cima un'onda leggera
      forma: (t, y, ultimo) => ({ k: 1 + 0.13 * lobo(t) * ss(T + 0.24, T + 0.13, y) + 0.025 * Math.sin(t * 7 + 0.9) * ss(T + 0.2, T + 0.27, y),
        dy: ultimo ? -0.04 * lobo(t) - 0.01 * Math.max(0, -Math.sin(t)) : 0 }),
      colore: (x, y, z) => K.capelli.clone().multiplyScalar((0.82 + 0.25 * ss(T + 0.1, T + 0.25, y))
        * (0.9 + 0.18 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 7 + 1.1)))),
      // il viso resta scoperto: sotto l'attaccatura davanti; coi copricapi solo nuca e lati dietro le orecchie
      buco: (y, f) => (liv === 0 ? f > 0.28 && y < T + 0.243 : f > -0.15) });
    if (liv === 0) {                                      // ciuffo sulla fronte, un poco di lato
      B.ellissoide([0.022, T + 0.252, 0.082 * PROFONDITA], [0.048, 0.02, 0.03], { seg: 10, anelli: 4, peso: pTesta,
        colore: () => K.capelli.clone().multiplyScalar(1.05) });
      B.ellissoide([-0.03, T + 0.247, 0.078 * PROFONDITA], [0.03, 0.016, 0.024], { seg: 8, anelli: 3, peso: pTesta,
        colore: () => K.capelli.clone().multiplyScalar(0.92) });
    }
  }

  // ── Camaglio di maglia (Esperto, Maestro): dalle spalle alla cima del capo, aperto sul viso; sulle spalle a filo
  // della sopravveste, appena sopra (richiesta dell'utente: non deve sbordare) ──
  if (liv >= 3 && liv <= 4) {
    const spalle = [
      { y: 1.468, rx: 0.15, rz: 0.088 }, { y: 1.488, rx: 0.105, rz: 0.08 }, { y: 1.51, rx: 0.084, zf: 0.084, zb: 0.078 },
    ];
    const capo = testaAnelli.filter((a) => a.y >= T + 0.04).map((a) => ({ ...a, rx: a.rx + 0.014,
      zf: Math.max(a.zf, 0.07) + 0.014, zb: a.zb + 0.014 }));
    B.solido([...capo.reverse(), ...spalle.reverse()], { seg: 24, aperto: 'sotto',
      peso: (x, y) => (y < T ? pesoBusto(x, y) : pesoTesta(x, y)),
      colore: (x, y) => (y < 1.4 ? K.magliaScura : K.maglia),
      buco: (y, f) => y > T + 0.075 && y < T + 0.245 && f > 0.42 });
  }

  // ── Gorgiera (Veterano, Leggenda) ──
  if (liv >= 5) {
    F.solido([{ y: T + 0.07, rx: 0.068, rz: 0.068 }, { y: 1.515, rx: 0.106, rz: 0.1 }, { y: 1.488, rx: 0.16, rz: 0.11 },
      { y: 1.462, rx: 0.215, rz: 0.12 }, { y: 1.445, rx: 0.24, rz: 0.126 }], { seg: 24, aperto: true,
      peso: (x, y) => (y > T ? pesoTesta(x, y) : pesoBusto(x, y)), colore: (x, y) => (y > 1.49 ? K.acciaioScuro : K.acciaio) });
  }

  // ── Copricapo (sulla testa più bassa dello snodo di 0,06: dy) ──
  const dy = T - Y_TESTA;
  const metalloTesta = (anelli, o = {}) => F.solido(anelli, { seg: 22, peso: pTesta, colore: () => K.acciaio, ...o });
  const calotta = (y0, r, h, rz = r) => {
    const an = [];
    for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; an.push({ y: y0 + h * Math.sin(a), rx: Math.max(r * Math.cos(a), 1e-4), rz: Math.max(rz * Math.cos(a), 1e-4) }); }
    return an.reverse();
  };
  if (liv === 1) {
    // cappello di ferro a tesa stretta e spiovente, calato fino alla fronte
    metalloTesta([...calotta(T + 0.226, 0.108, 0.104, 0.107)], { aperto: 'sotto' });
    metalloTesta([{ y: T + 0.232, rx: 0.104, rz: 0.103 }, { y: T + 0.224, rx: 0.13, rz: 0.129 }, { y: T + 0.212, rx: 0.152, rz: 0.15 }],
      { aperto: true, colore: () => K.acciaioScuro });
  } else if (liv === 2) {
    // elmo conico col nasale, sulla testa nuda: si vedono viso, capelli e barba (il rango più basso dei cavalieri)
    metalloTesta([{ y: T + 0.37, rx: 0.002, rz: 0.002 }, { y: T + 0.33, rx: 0.05, rz: 0.048 },
      { y: T + 0.285, rx: 0.084, rz: 0.083 }, { y: T + 0.245, rx: 0.096, rz: 0.094 }, { y: T + 0.226, rx: 0.098, rz: 0.096 }],
      { aperto: 'sotto' });
    metalloTesta([{ y: T + 0.238, rx: 0.1, rz: 0.098 }, { y: T + 0.222, rx: 0.1, rz: 0.098 }], { aperto: true, colore: () => K.fibbia });  // orlo
    F.poligono([[[-0.012, T + 0.232, 0.096], [0.012, T + 0.232, 0.096], [0.009, T + 0.158, 0.124]],
      [[-0.012, T + 0.232, 0.096], [0.009, T + 0.158, 0.124], [-0.009, T + 0.158, 0.124]]], { peso: pTesta, colore: () => K.acciaio });   // nasale, davanti al naso
  } else if (liv === 3 || liv === 4) {
    if (liv === 3) {
      // elmo a spicchi con il nasale e le fasce rivettate, sopra il camaglio
      metalloTesta([{ y: T + 0.385, rx: 0.002, rz: 0.002 }, { y: T + 0.345, rx: 0.055, rz: 0.057 },
        { y: T + 0.3, rx: 0.098, rz: 0.1 }, { y: T + 0.25, rx: 0.114, rz: 0.115 }, { y: T + 0.215, rx: 0.116, rz: 0.116 }], { aperto: 'sotto' });
      metalloTesta([{ y: T + 0.228, rx: 0.119, rz: 0.119 }, { y: T + 0.21, rx: 0.119, rz: 0.119 }], { aperto: true, colore: () => K.acciaioScuro });
      F.poligono([[[-0.013, T + 0.222, 0.117], [0.013, T + 0.222, 0.117], [0.01, T + 0.15, 0.128]],
        [[-0.013, T + 0.222, 0.117], [0.01, T + 0.15, 0.128], [-0.01, T + 0.15, 0.128]]], { peso: pTesta, colore: () => K.acciaio });
      for (let k = -3; k <= 3; k++) {
        const a = k * 0.42;
        F.ellissoide([Math.sin(a) * 0.121, T + 0.219, Math.cos(a) * 0.121], [0.006, 0.006, 0.006], { seg: 6, anelli: 3, peso: pTesta, colore: () => K.acciaioScuro });
      }
    } else {
      // bacinetto a punta, aperto sul viso, con la visiera alzata
      metalloTesta([{ y: T + 0.385, rx: 0.002, rz: 0.002 }, { y: T + 0.35, rx: 0.058, rz: 0.06, cz: -0.006 },
        { y: T + 0.305, rx: 0.1, rz: 0.104, cz: -0.006 }, { y: T + 0.255, rx: 0.114, rz: 0.116, cz: -0.004 },
        { y: T + 0.205, rx: 0.116, rz: 0.116 }], { aperto: 'sotto' });
      F.ellissoide([0, T + 0.272, 0.078], [0.098, 0.034, 0.058], { seg: 16, anelli: 6, peso: pTesta, colore: () => K.acciaioScuro });
      for (const sx of [-1, 1]) F.ellissoide([sx * 0.112, T + 0.235, 0.01], [0.012, 0.012, 0.012], { seg: 8, anelli: 4, peso: pTesta, colore: () => C('#a8853f') });
    }
  } else if (liv === 5) {
    // elmo a pan di zucchero: chiuso, faccia piatta con le feritoie per gli occhi, fori per il respiro e la costola
    metalloTesta([{ y: T + 0.36, rx: 0.004, rz: 0.004 }, { y: T + 0.335, rx: 0.052, rz: 0.052 }, { y: T + 0.295, rx: 0.086, rz: 0.088 },
      { y: T + 0.25, rx: 0.098, rz: 0.1, n: 2.3 }, { y: T + 0.17, rx: 0.1, rz: 0.102, n: 2.5 }, { y: T + 0.09, rx: 0.097, rz: 0.1, n: 2.5 },
      { y: T + 0.04, rx: 0.094, rz: 0.097, n: 2.4 }], { aperto: 'sotto', seg: 24 });
    const zF = 0.101, nero = () => C('#0c0906');
    for (const sx of [-1, 1]) {
      F.ellissoide([sx * 0.038, T + 0.21, zF], [0.03, 0.006, 0.006], { seg: 8, anelli: 3, peso: pTesta, colore: nero });   // feritoia
      for (let rr = 0; rr < 3; rr++) for (let c = 0; c < 3; c++) {
        F.ellissoide([sx * (0.026 + c * 0.015), T + 0.13 - rr * 0.023, zF - c * 0.004], [0.0045, 0.0045, 0.004], { seg: 6, anelli: 3, peso: pTesta, colore: nero });
      }
    }
    F.ellissoide([0, T + 0.2, zF + 0.002], [0.007, 0.14, 0.006], { seg: 6, anelli: 6, peso: pTesta, colore: () => K.acciaioScuro });   // costola
  } else if (liv >= 6) {
    // Leggenda: il grande elmo del modello a pezzi (corona e croce), sulla testa più bassa
    const elmoChiuso = testaPerAbito(m, abito);
    elmoChiuso.position.y = dy;
    elmoChiuso.scale.set(0.92, 0.95, 0.92);
    testa.add(elmoChiuso);
  }

  // ── Le pelli: una chiamata di disegno ciascuna ──
  const pelle = (costruttore, mat, nome) => {
    const g = costruttore.geometria();
    if (!g.index.count) return null;
    const sk = new THREE.SkinnedMesh(g, mat);
    sk.name = nome;
    sk.frustumCulled = false;
    root.add(sk);
    return sk;
  };
  const pelli = [
    pelle(B, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'corpo-unico'),
    pelle(F, new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#5c6168', shininess: 38, side: THREE.DoubleSide }), 'corpo-ferro'),
    pelle(V, m.sopraveste, 'corpo-sopravveste'),
  ].filter(Boolean);
  root.updateMatrixWorld(true);
  const scheletro = new THREE.Skeleton(ossa);
  for (const p of pelli) p.bind(scheletro);

  // ── Pezzi rigidi: stemma sul petto, armi, scudo, mantello, speroni, torcia ──
  let petto = null;
  if (liv >= 2) {
    // Stemma sul petto, adagiato sulla sopravveste (collaudo, 5/12/2026: era dietro la stoffa e se ne vedeva solo un
    // pezzo): ogni vertice sta 4 mm davanti alla superficie della sopravveste a quella quota (anelli del tronco + 16 mm).
    const geo = new THREE.PlaneGeometry(0.16, 0.19, 8, 6);
    geo.translate(0, 0.245, 0);
    const pp = geo.attributes.position;
    const sotto = [...tronco].sort((a, b) => a.y - b.y);
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i) + Y_BUSTO;
      let k = sotto.findIndex((a) => a.y >= y);
      if (k <= 0) k = Math.max(1, k < 0 ? sotto.length - 1 : 1);
      const a = sotto[k - 1], b = sotto[k], f = THREE.MathUtils.clamp((y - a.y) / (b.y - a.y), 0, 1);
      const rx = THREE.MathUtils.lerp(a.rx, b.rx, f) + 0.014, rz = THREE.MathUtils.lerp(a.rz, b.rz, f) + 0.016;
      const cz = THREE.MathUtils.lerp(a.cz ?? 0, b.cz ?? 0, f), n = THREE.MathUtils.lerp(a.n ?? 2, b.n ?? 2, f);
      pp.setZ(i, cz + rz * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / rx, n)), 1 / n) + 0.004);
    }
    geo.computeVertexNormals();
    petto = new THREE.Mesh(geo, m.stemmaPetto);
    busto.add(petto);
  }
  let scudoStemma = null;
  if (liv >= 1) {
    const sc = liv === 1 ? scudoTondo(m) : scudo(m);
    if (liv >= 2) scudoStemma = sc;
    sc.rotation.y = Math.PI / 2;
    sc.position.set(liv >= 4 ? 0.085 : 0.075, -0.14, 0.04);
    braccioS.gomito.add(sc);
    const spada = spadaNelFodero(m);
    spada.position.set(liv >= 2 ? 0.2 : 0.18, 0.04, 0.03);
    spada.rotation.set(0.62, 0, 0.1);
    if (liv === 1) spada.scale.setScalar(0.78);
    busto.add(spada);
  }
  if (liv === 2) {
    for (const g of [gambaD, gambaS]) {
      const arco = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.006, 4, 14, Math.PI), m.ottone);
      arco.rotation.x = -Math.PI / 2;                           // archetto attorno al tallone, verso dietro
      arco.position.set(0, -PIEDE + 0.045, 0.0);
      g.caviglia.add(arco);
    }
  }
  const torcia = torciaInMano(m);
  torcia.g.position.set(0, -0.06, 0.012);                    // il manico passa nel pugno (più corto di quello a pezzi)
  braccioD.mano.add(torcia.g);
  const attaccoMantello = osso(0, 0.445, -0.092);   // più basso e vicino alla schiena (collaudo, 5/12/2026)
  if (liv >= 3) {                                             // mantello dall'Esperto: l'Errante è più spoglio
    const mt = mantello(m);
    mt.scale.x = 0.82;                                         // spalle più strette del modello a pezzi
    mt.rotation.x = 0.1;                                       // scende appena all'indietro: il drappeggio fa il resto
    mt.scale.y = liv >= 6 ? 1.2 : liv >= 5 ? 1 : 0.85;          // più corto per Esperto e Maestro, lungo per la Leggenda
    attaccoMantello.add(mt);
  }
  busto.add(attaccoMantello);

  return { root, corpo, busto, testa, mantello: attaccoMantello, gambaD, gambaS, braccioD, braccioS, torcia, mat: m,
    petto, scudo: scudoStemma };
}

function buildModel(abito = 'veterano') {
  if (!ABITI.includes(abito)) abito = abitoPerRango(abito);
  if (corpoNuovo) return buildCorpoUnico(abito);
  const m = materiali();
  const liv = ABITI.indexOf(abito);
  const armatura = liv >= 5;                 // armatura completa (gorgiera): Veterano e Leggenda
  const cavaliere = liv >= 2;                // sopravveste con lo stemma, spada, scudo a goccia, mantello
  // Stoffa del busto e della falda: tunica (garzone), giaco imbottito (scudiero), sopravveste (dal Cavaliere Errante).
  const veste = { garzone: m.lana, scudiero: m.imbottito }[abito] ?? m.sopraveste;
  const sotto = { garzone: m.lana, scudiero: m.imbottito }[abito] ?? m.maglia;     // gonnellino sotto la veste

  const root = new THREE.Group();            // posizione e orientamento nel mondo
  root.name = 'cavaliere';
  root.userData.abito = abito;
  const corpo = new THREE.Group();           // oscillazione verticale del passo
  root.add(corpo);

  // Bacino: gonnellino sotto la veste, e gambe
  corpo.add(tornio([[0.17, 1.02], [0.19, 0.94], [0.205, 0.84], [0.0, 0.84]], sotto,
    { seg: liv >= 3 ? 20 : 14, sz: 0.68 }));
  const gambaD = gamba(m, -ANCA_X, abito);
  const gambaS = gamba(m, ANCA_X, abito);
  corpo.add(gambaD.anca, gambaS.anca);

  // Busto: pivot alla vita, ruota per inclinarsi in corsa
  const busto = pivot(0, 0.98, 0);
  corpo.add(busto);
  // torso coperto dalla veste: vita, petto ampio, spalle, collo
  busto.add(tornio([[0.0, -0.02], [0.175, -0.02], [0.185, 0.08], [0.212, 0.24], [0.208, 0.33],
    [0.18, 0.42], [0.12, 0.5], [0.0, 0.5]], veste, { seg: 24, sz: abito === 'scudiero' ? 0.68 : 0.62 }));
  // falda, aperta in basso (le gambe ci si muovono dentro): la tunica del garzone arriva al ginocchio
  const falda = { garzone: -0.44, scudiero: -0.3 }[abito] ?? -0.34;
  busto.add(tornio([[0.185, 0.03], [0.205, -0.08], [0.255, falda + 0.04], [0.265, falda]], veste,
    { seg: 24, sz: 0.66 }));
  // cintura con fibbia
  const cintura = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 6, 28), m.cuoio);
  cintura.rotation.x = Math.PI / 2;
  cintura.scale.set(1, 0.65, 0.8);
  cintura.position.y = 0.0;
  busto.add(cintura);
  busto.add(box(0.06, 0.05, 0.015, abito === 'garzone' ? m.cuoioChiaro : m.ottone, 0, 0.0, 0.122));
  if (abito === 'scudiero') {
    // trapuntature del giaco: due fasce orizzontali più scure
    for (const y of [0.14, 0.28]) busto.add(tornio([[0.214 - (y - 0.14) * 0.05, y + 0.012], [0.214 - (y - 0.14) * 0.05, y - 0.012]],
      m.cuoioChiaro, { seg: 24, sz: 0.69 }));
  }
  let petto = null;
  if (cavaliere) {
    // stemma sul petto (G3 passo 2: lo scudetto della casata o il proprio; senza insegne non si vede)
    const geo = new THREE.PlaneGeometry(0.17, 0.2, 6, 1);
    geo.translate(0, 0.27, 0.136);
    petto = new THREE.Mesh(incurva(geo, 1.4), m.stemmaPetto);
    busto.add(petto);
  }

  if (liv >= 4) {
    // spallacci (dal Cavaliere Maestro)
    for (const sx of [-1, 1]) {
      const sp = spallaccio(m, sx);
      sp.position.set(0.23 * sx, 0.43, 0);
      busto.add(sp);
    }
  }
  if (armatura) {
    busto.add(tornio([[0.0, 0.46], [0.13, 0.46], [0.11, 0.52], [0.092, 0.58], [0.0, 0.58]], m.acciaio,
      { seg: 24, sz: 0.95 }));                                  // gorgiera
  } else if (cavaliere) {
    busto.add(mantellina(m.maglia, 0.225));                     // camaglio sulle spalle
  }
  // testa per rango: viso e barba dal Garzone al Maestro, elmo chiuso dal Veterano (testaPerAbito)
  const testa = pivot(0, 0.56, 0, testaPerAbito(m, abito));
  busto.add(testa);

  // Braccia: destro libero, sinistro regge lo scudo
  const braccioD = braccio(m, -SPALLA_X, abito);
  const braccioS = braccio(m, SPALLA_X, abito);
  busto.add(braccioD.spalla, braccioS.spalla);
  let scudoStemma = null;                    // lo scudo a goccia porta lo stemma (applicaLivrea)
  if (liv >= 1) {
    const sc = abito === 'scudiero' ? scudoTondo(m) : scudo(m);
    if (abito !== 'scudiero') scudoStemma = sc;
    sc.rotation.y = Math.PI / 2;               // faccia verso l'esterno (+X)
    sc.position.set(0.09, -0.14, 0.04);
    braccioS.gomito.add(sc);
  }
  const torcia = torciaInMano(m);
  braccioD.mano.add(torcia.g);

  // Spada al fianco sinistro, inclinata con l'elsa in avanti (corta per lo scudiero)
  if (liv >= 1) {
    const spada = spadaNelFodero(m);
    spada.position.set(0.25, 0.04, 0.02);
    spada.rotation.set(0.62, 0, 0.1);
    if (abito === 'scudiero') spada.scale.setScalar(0.78);
    busto.add(spada);
  }

  // Mantello appeso dietro le spalle (il pivot c'è sempre: lo muove l'animazione)
  const attaccoMantello = pivot(0, 0.47, -0.15);
  if (cavaliere) attaccoMantello.add(mantello(m));
  busto.add(attaccoMantello);

  return {
    root, corpo, busto, testa, mantello: attaccoMantello,
    gambaD, gambaS, braccioD, braccioS, torcia, mat: m, petto, scudo: scudoStemma,
  };
}

// ─── Ombra a disco (finta, economica) ───────────────────────────────────

function buildOmbra() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.42)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), mat);
  m.name = 'ombra-cavaliere';
  m.renderOrder = 1;
  return m;
}

// ─── Cavaliere: modello + movimento + animazione ────────────────────────

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const avvicina = (rate, dt) => 1 - Math.exp(-rate * dt);   // fattore di lerp indipendente dagli FPS

/**
 * Crea il cavaliere sul terreno.
 * @param {object} terrain  oggetto restituito da loadTerrain (getHeight, getSlope, half; facoltativo
 *   percorribile(x, z) → false dove l'acqua è troppo alta; suStrada(x, z) → true sulla carreggiata)
 * @param {{x:number, z:number, direzione?:number}} start  posizione iniziale; direzione in radianti (0 = +Z, π = nord)
 * @param {Array<{spingiFuori:(x:number, z:number, r:number) => ({x:number, z:number}|null)}>} [ostacoli]
 *   oggetti solidi (es. il castello): spingono il cavaliere fuori dal loro ingombro
 */
/** Copia la posa (posizione, rotazione, scala degli snodi) da un modello all'altro: il cambio d'abito non fa scatti. */
function copiaPosa(da, a) {
  const snodi = (x) => [x.root, x.corpo, x.busto, x.testa, x.mantello,
    ...[x.gambaD, x.gambaS].flatMap((g) => [g.anca, g.ginocchio, g.caviglia]),
    ...[x.braccioD, x.braccioS].flatMap((b) => [b.spalla, b.gomito])];
  const A = snodi(a), D = snodi(da);
  // L'ordine degli angoli prima della posa: cambiandolo dopo, la direzione oltre ±90° si leggeva come un giro di 180°
  // su x e z, e la figura restava girata all'indietro fino al ricaricamento (dopo l'investitura, 20/12/2026).
  a.root.rotation.order = da.root.rotation.order;
  D.forEach((o, i) => { A[i].position.copy(o.position); A[i].quaternion.copy(o.quaternion); A[i].scale.copy(o.scale); });
  a.torcia.g.visible = da.torcia.g.visible;
}

export function createKnight(terrain, start = { x: 0, z: 0, direzione: Math.PI }, ostacoli = [], abito = 'veterano') {
  const cfg = { ...KNIGHT_CFG };
  let mod = buildModel(abito);
  let livrea = null;                       // colori e stemma (G3 passo 2): applicaLivrea
  applicaLivrea(mod, livrea);
  const ombra = buildOmbra();
  const object = new THREE.Group();
  object.add(mod.root, ombra);
  mod.root.rotation.order = 'YXZ';           // in sella il beccheggio del cavallo va dopo la direzione

  const stato = {
    x: start.x, z: start.z, y: 0,
    direzione: start.direzione ?? Math.PI,
    velocita: 0,           // m/s voluta (con accelerazione); negativa = all'indietro
    velAngolare: 0,        // rad/s della rotazione da tastiera (positiva = verso destra)
    velEffettiva: 0,       // m/s realmente percorsa (0 se bloccato da una pendenza)
    velPassoGiro: 0,       // m/s "equivalenti" dei passetti fatti girando sul posto (smussata)
    fase: 0,               // fase del ciclo del passo (radianti)
    tempo: 0,
    bloccato: false,       // true se l'ultimo passo è stato fermato da una pendenza
    andatura: 'corsetta',  // 'camminata' | 'corsetta' | 'scatto'
    pendenzaMarcia: 0,     // tangente della pendenza nella direzione di marcia (+ = salita)
    yVis: NaN,             // quota disegnata: segue `y` in fretta, così salendo un gradino il corpo non scatta
    scavalco: null,        // scavalcamento in corso (vedi cercaScavalco)
    seduto: false,         // seduto accanto al fuoco del campo (siedi)
    fattorePendenza: 1,    // moltiplicatore di velocità dovuto alla pendenza
  };

  const lim = () => terrain.half - cfg.margineBordo;

  // Un punto è raggiungibile se non obbliga a salire su una pendenza oltre il limite.
  // Conta la pendenza nella direzione del passo: un versante ripido si può tagliare di traverso, una parete no.
  // Uno stacco più ripido del limite ma basso (gradino, bordo della carreggiata, sasso) si sale, se oltre il bordo
  // si sta in piedi: così un pendio ripidissimo non passa per una fila di gradini.
  const pendenzaNaturale = terrain.getSlopeNaturale || terrain.getSlope;
  function puoAndare(x, z) {
    const d = Math.hypot(x - stato.x, z - stato.z);
    if (d < 1e-5) return true;
    // Acqua alta (se il terreno la segnala): non ci si entra; chi ci si trova già può uscirne.
    if (terrain.percorribile && !terrain.percorribile(x, z) && terrain.percorribile(stato.x, stato.z)) return false;
    // Parete (solo terreno naturale: gradini e bordi costruiti non lo sono): oltre pendenzaParete non ci si entra
    // (né salendo di traverso né scendendo); chi ci si trova già può spostarsi verso il meno ripido.
    const pareteQui = pendenzaNaturale(x, z);
    if (pareteQui > cfg.pendenzaParete && pareteQui >= pendenzaNaturale(stato.x, stato.z)) return false;
    const h1 = terrain.getHeight(x, z), salita = h1 - terrain.getHeight(stato.x, stato.z);
    const tMax = Math.tan(cfg.pendenzaMax * Math.PI / 180);
    if (salita <= d * tMax) return true;
    if (salita > cfg.gradino) return false;
    const ux = (x - stato.x) / d, uz = (z - stato.z) / d;
    return terrain.getHeight(x + ux * 0.3, z + uz * 0.3) - h1 <= 0.3 * tMax;
  }

  // Pendenza (tangente, + = salita) lungo la direzione (dx, dz) unitaria, dal punto attuale a 1 m
  // più avanti: solo in avanti, così un muro alle spalle (suolo diverso sotto le mura) non conta.
  function pendenzaLungo(dx, dz) {
    const e = 1.0;
    return (terrain.getHeight(stato.x + dx * e, stato.z + dz * e) - terrain.getHeight(stato.x, stato.z)) / e;
  }

  /** Fattore di velocità per una pendenza g (tangente) nella direzione di marcia. */
  function fattorePendenza(g) {
    const salita = g > 0, strada = salita && terrain.suStrada && terrain.suStrada(stato.x, stato.z);
    const K = salita ? (strada ? cfg.pendenzaKSalitaStrada : cfg.pendenzaKSalita) : cfg.pendenzaK;
    const f = Math.exp(-K * Math.abs(g + 0.05)) / Math.exp(-K * 0.05);
    let v = clamp(f, salita ? (strada ? cfg.fattoreMinSalitaStrada : cfg.fattoreMinSalita) : cfg.fattoreMin, cfg.fattoreMax);
    // Oltre pendenzaFatica (35°) la salita si fa a fatica: fino a metà della velocità al limite (40°).
    if (salita) {
      const ang = Math.atan(g) * 180 / Math.PI;
      v *= 1 - 0.5 * clamp((ang - cfg.pendenzaFatica) / (cfg.pendenzaMax - cfg.pendenzaFatica), 0, 1);
    }
    return v;
  }

  // Punto (x, z) spinto fuori da mura e torri: contro un muro il cavaliere ci scivola lungo. Ciò che è più basso
  // di un gradino non ferma (ci si sale sopra: le rocce basse fanno suolo, vedi componiSuolo).
  function fuoriDagliOstacoli(x, z) {
    for (const o of ostacoli) {
      const p = o.spingiFuori(x, z, cfg.raggio, stato.y, cfg.gradino);
      if (p) { x = p.x; z = p.z; }
    }
    return [x, z];
  }

  // ─── Scavalcamento (Spazio) ───
  // Davanti al cavaliere, entro ~1 m, un ostacolo più alto di un gradino ma non oltre scavalcoMax (muretto,
  // recinto, catasta, tronco, masso basso) oppure uno stacco del suolo della stessa altezza (bordo di un terrazzo):
  // lo supera con un movimento di ~1 s e atterra oltre, o sopra lo stacco. Le altezze si leggono dagli ostacoli
  // stessi (spingiFuori con `superabile` crescente), così vale per tutti i moduli senza conoscerne le forme.
  function occupato(x, z, r, yPiedi, superabile) {
    for (const o of ostacoli) {
      const p = o.spingiFuori(x, z, r, yPiedi, superabile);
      if (p && (Math.abs(p.x - x) > 1e-4 || Math.abs(p.z - z) > 1e-4)) return true;
    }
    return false;
  }
  // stacco: salto minimo del suolo tra due campioni perché sia un gradone (un pendio, anche ripido, non lo è)
  const SCAVALCO = { passo: 0.12, davanti: 1.0, cerca: 3.0, stacco: 0.25 };
  /** Scavalcamento possibile davanti, o null: { x1, z1, y1, cima, tipo: 'scavalca' | 'sali' }. */
  function cercaScavalco() {
    if (stato.scavalco) return null;
    const fx = Math.sin(stato.direzione), fz = Math.cos(stato.direzione), y = stato.y;
    let ingresso = -1, cima = y, uscita = -1, tipo = 'scavalca', prima = y;
    for (let t = 0.2; t <= SCAVALCO.cerca; t += SCAVALCO.passo) {
      const px = stato.x + fx * t, pz = stato.z + fz * t, suolo = terrain.getHeight(px, pz);
      const oggetto = occupato(px, pz, 0.05, y, cfg.gradino);
      const gradone = suolo - prima > SCAVALCO.stacco && suolo - y > cfg.gradino;
      prima = suolo;
      if (ingresso < 0) {
        if (t > SCAVALCO.davanti + cfg.raggio) return null;            // niente davanti, entro un metro
        if (!oggetto && !gradone) continue;
        ingresso = t;
      }
      if (oggetto) {
        let liv = null;                                                // altezza dell'ostacolo qui sopra i piedi
        for (let l = cfg.gradino + 0.1; l <= cfg.scavalcoMax + 1e-6; l += 0.1) {
          if (!occupato(px, pz, 0.05, y, l)) { liv = l; break; }
        }
        if (liv === null) return null;                                 // muro alto
        cima = Math.max(cima, y + liv);
        if (t - ingresso > cfg.scavalcoProfondita) return null;
        continue;
      }
      // Nessun oggetto qui: oltre l'ostacolo, oppure sopra uno stacco del suolo.
      if (suolo - y > cfg.scavalcoMax) return null;
      if (suolo - y > cfg.gradino && cima <= y) tipo = 'sali';
      uscita = t;
      break;
    }
    if (uscita < 0) return null;
    const tL = uscita + cfg.raggio + 0.05;
    const x1 = stato.x + fx * tL, z1 = stato.z + fz * tL, y1 = terrain.getHeight(x1, z1);
    if (y1 - y > cfg.scavalcoMax || y - y1 > cfg.scavalcoDiscesa) return null;
    if (terrain.percorribile && !terrain.percorribile(x1, z1)) return null;
    if (occupato(x1, z1, cfg.raggio, y1, cfg.gradino)) return null;    // atterraggio libero
    const tMax = Math.tan(cfg.pendenzaMax * Math.PI / 180);
    if (terrain.getHeight(x1 + fx * 0.4, z1 + fz * 0.4) - y1 > 0.4 * tMax) return null;   // e ci si sta in piedi
    if (Math.abs(x1) > lim() || Math.abs(z1) > lim()) return null;
    return { x1, z1, y1, cima: Math.max(cima, y1), tipo };
  }
  function avviaScavalco(p) {
    const salto = p.cima - stato.y, dist = Math.hypot(p.x1 - stato.x, p.z1 - stato.z);
    stato.scavalco = { t: 0, x0: stato.x, z0: stato.z, y0: stato.y, x1: p.x1, z1: p.z1, y1: p.y1, cima: p.cima,
      durata: clamp(0.55 + 0.4 * salto + 0.12 * dist, 0.7, 1.4) * (stato.velocita > 3 ? 0.85 : 1) };
    stato.velocita *= 0.4;
  }
  // Posa dello scavalcamento: gambe raccolte, busto in avanti, mano destra verso l'ostacolo. k: 0 → 1 → 0.
  function posaScavalco(k) {
    mod.corpo.position.y = 0;
    for (const g of gambe) {
      g.mod.anca.rotation.x = -1.25 * k;
      g.mod.ginocchio.rotation.x = 1.9 * k;
      g.mod.caviglia.rotation.x = -0.65 * k;
      g.mod.caviglia.rotation.z = 0;
    }
    mod.busto.rotation.x = 0.03 + 0.45 * k;
    mod.busto.rotation.y = 0;
    mod.busto.position.y = 0.98;
    mod.testa.rotation.x = -0.3 * k;
    mod.braccioD.spalla.rotation.x = -1.15 * k;
    mod.braccioD.spalla.rotation.z = -0.07;
    mod.braccioD.gomito.rotation.x = -0.2;
    mod.braccioS.spalla.rotation.x = -0.35 * k;
    mod.braccioS.spalla.rotation.z = 0.13;
    mod.braccioS.gomito.rotation.x = -0.9;
    posaMantello(0.15 + 0.5 * k, 0);
  }
  function aggiornaScavalco(dt) {
    const S = stato.scavalco;
    S.t = Math.min(1, S.t + dt / S.durata);
    const e = S.t * S.t * (3 - 2 * S.t), arco = Math.sin(Math.PI * S.t);
    stato.x = lerp(S.x0, S.x1, e);
    stato.z = lerp(S.z0, S.z1, e);
    // Il corpo si alza quanto basta perché i piedi raccolti (~0,3 m sopra la radice) passino sopra la cima.
    const base = lerp(S.y0, S.y1, e), alza = Math.max(0.12, S.cima + 0.05 - (S.y0 + S.y1) / 2 - 0.3);
    stato.y = terrain.getHeight(stato.x, stato.z);
    stato.yVis = base + alza * arco;
    mod.root.position.set(stato.x, stato.yVis, stato.z);
    mod.root.rotation.y = stato.direzione;
    posaScavalco(arco);
    if (S.t >= 1) {
      stato.scavalco = null;
      stato.y = terrain.getHeight(stato.x, stato.z);
      stato.yVis = stato.y;
    }
  }

  // Sposta di (dx, dz). Se il passo è bloccato prova a scivolare lungo un solo asse,
  // così contro un pendio ripido il cavaliere lo costeggia invece di fermarsi di colpo.
  function muovi(dx, dz) {
    const L = lim();
    const voluto = Math.hypot(dx, dz);
    const tentativi = Math.abs(dx) >= Math.abs(dz)
      ? [[dx, dz], [dx, 0], [0, dz]]
      : [[dx, dz], [0, dz], [dx, 0]];
    for (const [tx, tz] of tentativi) {
      if (tx === 0 && tz === 0) continue;
      let [nx, nz] = fuoriDagliOstacoli(stato.x + tx, stato.z + tz);
      nx = clamp(nx, -L, L);
      nz = clamp(nz, -L, L);
      if (puoAndare(nx, nz)) {
        const d = Math.hypot(nx - stato.x, nz - stato.z);
        stato.x = nx;
        stato.z = nz;
        return { distanza: d, bloccato: tx !== dx || tz !== dz || d < voluto * 0.6 };
      }
    }
    return { distanza: 0, bloccato: true };
  }

  /**
   * Aggiorna movimento e animazione. Comandi "classici": avanti/indietro lungo la direzione
   * in cui il cavaliere guarda, rotazione con i tasti o col mouse.
   * @param {number} dt  secondi dall'ultimo frame
   * @param {{avanti:number, gira:number, giroMouse:number, corsa:boolean, camminata?:boolean}} input
   *   avanti: 1 / 0 / -1 · gira: 1 = destra, -1 = sinistra · giroMouse: rad già decisi dal mouse (+ = destra)
   *   corsa: scatto (Shift) · camminata: interruttore attivo (vale solo senza scatto)
   */
  function update(dt, input) {
    stato.tempo += dt;
    stato.sguardo = 0;
    if (stato.scavalco) {                    // durante lo scavalcamento i comandi aspettano
      aggiornaScavalco(dt);
      stato.velEffettiva = 0;
      aggiornaOmbra();
      return;
    }
    if (stato.seduto) {                      // accanto al fuoco del campo: seduto, i comandi aspettano
      posaSeduta();
      stato.velocita = stato.velEffettiva = stato.velAngolare = 0;
      return;
    }
    if (input.scavalca) {
      const p = cercaScavalco();
      if (p) { avviaScavalco(p); aggiornaScavalco(0); aggiornaOmbra(); return; }
    }
    const direzionePrima = stato.direzione;

    // Rotazione: i tasti partono e si fermano in modo morbido, il mouse è diretto.
    // Girare a destra (visto dall'alto, senso orario) riduce l'angolo.
    const velRot = cfg.velRotazione * (input.corsa && input.avanti > 0 ? 0.8 : 1);
    if (input.gira !== 0) {
      // verso la velocità voluta con accelerazione costante; invertendo il verso, frena tre volte più in fretta
      const obiettivo = input.gira * velRot, manca = obiettivo - stato.velAngolare;
      const inverte = stato.velAngolare !== 0 && Math.sign(stato.velAngolare) !== Math.sign(obiettivo);
      stato.velAngolare += Math.sign(manca) * Math.min(Math.abs(manca), cfg.accelRotazione * (inverte ? 3 : 1) * dt);
    } else {
      stato.velAngolare *= Math.exp(-cfg.arrestoRotazione * dt);
      if (Math.abs(stato.velAngolare) < 1e-3) stato.velAngolare = 0;
    }
    stato.direzione -= stato.velAngolare * dt + input.giroMouse;
    stato.direzione = Math.atan2(Math.sin(stato.direzione), Math.cos(stato.direzione));   // in (-π, π]

    const verso = input.avanti > 0 ? 1 : input.avanti < 0 ? -1 : 0;
    stato.pendenzaMarcia = verso === 0 ? 0
      : pendenzaLungo(Math.sin(stato.direzione) * verso, Math.cos(stato.direzione) * verso);
    stato.fattorePendenza = fattorePendenza(stato.pendenzaMarcia);
    stato.andatura = input.corsa ? 'scatto' : input.camminata ? 'camminata' : 'corsetta';
    const velAvanti = { scatto: cfg.velScatto, camminata: cfg.velCammino, corsetta: cfg.velCorsetta }[stato.andatura];
    const velIndietro = { scatto: cfg.velIndietroScatto, camminata: cfg.velIndietroCammino, corsetta: cfg.velIndietro }[stato.andatura];
    const velVoluta = stato.fattorePendenza * (input.avanti > 0 ? velAvanti
      : input.avanti < 0 ? -velIndietro : 0);
    stato.velocita += (velVoluta - stato.velocita) * avvicina(cfg.accelerazione, dt);
    if (Math.abs(stato.velocita) < 0.01 && input.avanti === 0) stato.velocita = 0;

    // Spostamento lungo la direzione in cui il cavaliere guarda (indietro se velocità negativa)
    const passo = stato.velocita * dt;
    let percorso = 0;
    stato.bloccato = false;
    if (passo !== 0) {
      const r = muovi(Math.sin(stato.direzione) * passo, Math.cos(stato.direzione) * passo);
      percorso = r.distanza * Math.sign(passo);
      stato.bloccato = r.bloccato;
    }
    stato.velEffettiva += (Math.abs(percorso) / Math.max(dt, 1e-4) - stato.velEffettiva) * avvicina(12, dt);
    if (stato.velEffettiva < 0.005) stato.velEffettiva = 0;

    // Segue esattamente la superficie disegnata; il corpo raggiunge in fretta la quota nuova (gradini, sassi):
    // salire o scendere uno stacco non è uno scatto. Uno spostamento grande (cambio di Scena) va subito.
    stato.y = terrain.getHeight(stato.x, stato.z);
    if (!(Math.abs(stato.y - stato.yVis) < 1.5)) stato.yVis = stato.y;
    else stato.yVis += (stato.y - stato.yVis) * avvicina(stato.y > stato.yVis ? 16 : 12, dt);
    mod.root.position.set(stato.x, stato.yVis, stato.z);
    mod.root.rotation.y = stato.direzione;

    const giro = Math.abs(Math.atan2(Math.sin(stato.direzione - direzionePrima), Math.cos(stato.direzione - direzionePrima)));
    anima(dt, percorso, giro);
    aggiornaOmbra();
  }

  // ─── Animazione procedurale ───
  // Le gambe non seguono angoli fissi: ogni piede ha un bersaglio (avanti/indietro rispetto
  // all'anca, sollevato in volo) appoggiato al terreno reale sotto di lui. Il bacino scende
  // quanto basta perché entrambi i piedi ci arrivino, e una IK a due ossa piega anca e ginocchio.
  // Così niente piedi nel terreno, anche in salita o di traverso su un pendio.
  const gambe = [
    { lato: -ANCA_X, mod: mod.gambaD, sfasamento: Math.PI, f: 0, cavigliaY: 0, pendenza: 0, rollio: 0 },
    { lato: ANCA_X, mod: mod.gambaS, sfasamento: 0, f: 0, cavigliaY: 0, pendenza: 0, rollio: 0 },
  ];
  const REACH = (COSCIA + STINCO) * 0.995;

  // Coordinate locali (lx a sinistra del cavaliere = +X, lz in avanti) → quota del terreno relativa ai piedi
  function suoloLocale(lx, lz) {
    const sd = Math.sin(stato.direzione), cd = Math.cos(stato.direzione);
    return terrain.getHeight(stato.x + lx * cd + lz * sd, stato.z - lx * sd + lz * cd) - stato.yVis;
  }

  function anima(dt, percorso, giro) {
    // Girando sul posto le gambe fanno piccoli passi, come se camminasse piano
    const passoGiro = giro * PASSO_PER_RADIANTE;
    if (dt > 0) stato.velPassoGiro += (passoGiro / dt - stato.velPassoGiro) * avvicina(10, dt);
    const v = Math.max(stato.velEffettiva, stato.velPassoGiro);
    const passoF = clamp(v / VEL_ANIM_CAMMINO, 0, 1);                                          // 0 fermo → 1 cammino
    const corsaF = clamp((v - VEL_ANIM_CAMMINO) / (VEL_ANIM_CORSA - VEL_ANIM_CAMMINO), 0, 1);   // 0 cammino → 1 corsa
    // All'indietro il ritmo delle gambe segue la velocità, ma il busto non si sbilancia in avanti e il mantello
    // non si alza come in corsa.
    const slancio = stato.velocita < 0 ? 0 : corsaF;
    const riposo = 1 - passoF;

    // La fase avanza con la distanza percorsa: i piedi non scivolano e, se bloccato, si fermano.
    const ciclo = lerp(CICLO_PASSO[0], CICLO_PASSO[1], corsaF) + Math.max(0, v - VEL_ANIM_CORSA) * ALLUNGA_OLTRE_CORSA;
    stato.fase += (percorso + (Math.abs(percorso) < passoGiro ? passoGiro : 0)) * Math.PI * 2 / ciclo;
    const s = Math.sin(stato.fase);

    // In salita e in discesa il passo si accorcia, come per una persona vera
    const pendenzaAvanti = Math.abs(suoloLocale(0, 0.5) - suoloLocale(0, -0.5));    // tangente
    const accorcia = 1 / (1 + 1.5 * pendenzaAvanti);
    const ampPasso = passoF * Math.min(ciclo / 4, PASSO_MAX) * accorcia;
    const ampVolo = passoF * lerp(SOLLEVAMENTO[0], SOLLEVAMENTO[1], corsaF) * accorcia;
    const ampBraccia = passoF * lerp(0.35, 0.65, corsaF);

    // Bersaglio di ogni piede: avanti/indietro con la fase, sollevato mentre torna avanti
    let bacino = 0;
    for (const g of gambe) {
      const fg = stato.fase + g.sfasamento;
      g.f = ampPasso * Math.sin(fg);
      const volo = ampVolo * Math.max(0, Math.cos(fg));
      g.pendenza = Math.atan2(suoloLocale(g.lato, g.f + 0.12) - suoloLocale(g.lato, g.f - 0.12), 0.24);
      g.rollio = Math.atan2(suoloLocale(g.lato + 0.07, g.f) - suoloLocale(g.lato - 0.07, g.f), 0.14);
      g.cavigliaY = suoloLocale(g.lato, g.f) + volo + PIEDE;
      // altezza massima dell'anca da cui questo piede si raggiunge ancora
      const maxAnca = g.cavigliaY + Math.sqrt(Math.max(REACH * REACH - g.f * g.f, 0));
      bacino = Math.min(bacino, maxAnca - ALTEZZA_ANCA);
    }
    // Limite all'abbassamento: su un pendio molto ripido il piede a valle resta un filo sollevato
    // piuttosto che far accovacciare il cavaliere con le ginocchia dentro il versante.
    // Correndo c'è una fase di volo: il bacino scende meno e i piedi agli estremi del passo restano
    // un filo sollevati, invece di un affondo con entrambi i piedi a terra.
    bacino = Math.max(bacino, lerp(BACINO_MIN, BACINO_MIN_CORSA, corsaF)) - corsaF * 0.03;
    mod.corpo.position.y = bacino;

    // IK a due ossa nel piano sagittale di ogni gamba
    for (const g of gambe) {
      const giu = ALTEZZA_ANCA + bacino - g.cavigliaY;            // anca → caviglia, verso il basso
      const D = Math.min(Math.hypot(g.f, giu), REACH);
      const cosK = (D * D - COSCIA * COSCIA - STINCO * STINCO) / (2 * COSCIA * STINCO);
      const k = Math.acos(clamp(cosK, -1, 1));                   // piegamento del ginocchio
      const alfa = Math.atan2(g.f, giu) + Math.atan2(STINCO * Math.sin(k), COSCIA + STINCO * Math.cos(k));
      g.mod.anca.rotation.x = -alfa;                             // coscia in avanti
      g.mod.ginocchio.rotation.x = k;                            // stinco all'indietro
      g.mod.caviglia.rotation.x = alfa - k - g.pendenza;         // pianta parallela al terreno…
      g.mod.caviglia.rotation.z = g.rollio;                      // …anche di traverso
    }

    // Respiro da fermo
    const respiro = Math.sin(stato.tempo * 1.7);

    // Busto: inclinato in avanti in corsa, leggera torsione opposta alle anche
    mod.busto.rotation.x = 0.03 + slancio * 0.2;
    mod.busto.rotation.y = ampBraccia * 0.18 * s;
    mod.busto.position.y = 0.98 + respiro * 0.007 * riposo;
    mod.testa.rotation.x = -slancio * 0.15 + respiro * 0.02 * riposo;

    // Braccia: il destro oscilla opposto alla gamba destra, il sinistro (scudo) molto meno
    mod.braccioD.spalla.rotation.x = -ampBraccia * s;
    mod.braccioS.spalla.rotation.x = ampBraccia * 0.35 * s;
    mod.braccioD.spalla.rotation.z = -0.07 - respiro * 0.02 * riposo;
    mod.braccioS.spalla.rotation.z = 0.13 + respiro * 0.02 * riposo;
    mod.braccioD.gomito.rotation.x = -(0.15 + corsaF * 1.0);
    mod.braccioS.gomito.rotation.x = -(0.75 + corsaF * 0.25);
    if (mod.torcia.g.visible) posaTorcia(0.5 + 0.12 * ampBraccia * s);

    // Mantello: si solleva all'indietro con la velocità e sventola col passo
    // Mantello: con la velocità l'orlo va all'indietro e il panno ondeggia col passo (drappeggio, non lastra rigida)
    posaMantello(0.05 + passoF * 0.12 + slancio * 0.5 + respiro * 0.01 * riposo, 0.04 * passoF + 0.1 * slancio, stato.fase / 1.3);
  }

  // ─── Torcia accesa: braccio destro alzato in avanti, fiamma che tremola ───
  /** Braccio destro che regge la torcia (spalla in avanti di `spalla` rad, avambraccio quasi orizzontale). */
  function posaTorcia(spalla) {
    mod.braccioD.spalla.rotation.x = -spalla;
    mod.braccioD.spalla.rotation.z = -0.12;
    mod.braccioD.gomito.rotation.x = -(1.6 - spalla);           // avambraccio a 1,6 rad: la torcia sta dritta
    const t = stato.tempo, f = mod.torcia.fiamma;
    f.scale.set(1 + 0.12 * Math.sin(t * 17.3), 0.85 + 0.2 * Math.sin(t * 11.1) + 0.08 * Math.sin(t * 29.7), 1 + 0.12 * Math.sin(t * 13.9 + 1));
    f.rotation.y = t * 2.1;
  }

  // ─── Seduto per terra (fuoco del campo): ginocchia alzate, braccia sulle ginocchia, busto in avanti ───
  /** Mantello: un quarto dell'angolo alla cima (l'attacco alle spalle), il resto nel drappeggio lungo il panno. */
  // `curva`: quanto presto il panno si piega (sotto 1: subito, come in sella sulla groppa; sopra 1: verso l'orlo).
  function posaMantello(ang, onda = 0, tempo = stato.tempo, curva = 1.4) {
    mod.mantello.rotation.x = 0.25 * ang;
    for (const c of mod.mantello.children) c.userData.drappeggia?.(0.85 * ang, onda, tempo, curva);
  }

  function posaSeduta() {
    mod.corpo.position.y = -(ALTEZZA_ANCA - 0.12);
    for (const g of gambe) {
      const esterno = Math.sign(g.lato);
      g.mod.anca.rotation.x = -1.25;
      g.mod.anca.rotation.z = 0.18 * esterno;
      g.mod.ginocchio.rotation.x = 2.0;
      g.mod.caviglia.rotation.x = -0.6;
      g.mod.caviglia.rotation.z = 0;
    }
    const respiro = Math.sin(stato.tempo * 1.4);
    mod.busto.rotation.x = 0.22 + 0.01 * respiro;
    mod.busto.rotation.y = 0;
    mod.busto.position.y = 0.98;
    mod.testa.rotation.x = 0.15;
    mod.braccioD.spalla.rotation.x = -0.75; mod.braccioD.spalla.rotation.z = -0.12; mod.braccioD.gomito.rotation.x = -0.5;
    mod.braccioS.spalla.rotation.x = -0.75; mod.braccioS.spalla.rotation.z = 0.15; mod.braccioS.gomito.rotation.x = -0.6;
    posaMantello(1.15, 0);                                      // seduto: il panno si stende a terra dietro
  }

  // ─── Ombra adagiata sul terreno ───
  const _n = new THREE.Vector3();
  const _z = new THREE.Vector3(0, 0, 1);
  function aggiornaOmbra() {
    const e = 0.4;
    const dhdx = (terrain.getHeight(stato.x + e, stato.z) - terrain.getHeight(stato.x - e, stato.z)) / (2 * e);
    const dhdz = (terrain.getHeight(stato.x, stato.z + e) - terrain.getHeight(stato.x, stato.z - e)) / (2 * e);
    _n.set(-dhdx, 1, -dhdz).normalize();
    ombra.quaternion.setFromUnitVectors(_z, _n);
    ombra.position.set(stato.x, stato.y, stato.z).addScaledVector(_n, 0.04);
  }

  // ─── In sella (milestone Cavallo, passo 3) ───
  // Il cavaliere non si muove da sé: il cavallo lo porta. Posa seduta con gli stessi snodi (gambe divaricate e
  // piegate, piedi nelle staffe, mani alle redini), mantello accorciato e alzato sulla groppa, ombra spenta.
  /** Angoli della posa in sella (peso 1) mescolati con quelli da fermo (peso 0). */
  function posaSella(peso, s, dt) {
    const e = peso * peso * (3 - 2 * peso);
    mod.corpo.position.y = 0;
    for (const g of gambe) {
      const esterno = Math.sign(g.lato);
      g.mod.anca.rotation.x = -1.0 * e;
      g.mod.anca.rotation.z = 0.6 * esterno * e;
      g.mod.ginocchio.rotation.x = 1.35 * e;
      g.mod.caviglia.rotation.x = -0.45 * e;
      g.mod.caviglia.rotation.z = -0.25 * esterno * e;
    }
    const corsa = s.galoppo * s.moto, t = stato.tempo;
    const molla = Math.sin(s.fase * Math.PI * 4) * s.moto;            // il busto ammortizza il sobbalzo
    mod.busto.rotation.x = 0.03 + e * (0.05 + 0.22 * corsa + 0.02 * molla);
    mod.busto.rotation.y = -0.3 * stato.sguardo;                      // sguardo: un poco il busto, il resto la testa
    mod.busto.position.y = 0.98;
    mod.testa.rotation.x = -e * 0.12 * corsa;
    mod.testa.rotation.y = -0.7 * stato.sguardo;
    mod.braccioD.spalla.rotation.x = -0.5 * e;                        // mani avanti, alle redini
    mod.braccioD.spalla.rotation.z = -0.07 + 0.12 * e;
    mod.braccioD.gomito.rotation.x = -(0.15 + 0.95 * e);
    mod.braccioS.spalla.rotation.x = -0.3 * e;
    mod.braccioS.spalla.rotation.z = 0.13;
    mod.braccioS.gomito.rotation.x = -(0.75 + 0.35 * e);
    if (mod.torcia.g.visible) posaTorcia(0.45);
    // in sella il panno scende sulla groppa e si piega all'indietro; al galoppo ondeggia
    posaMantello(0.05 + e * (1.0 + 0.2 * corsa), e * (0.06 * s.moto + 0.16 * corsa), t, 1.4 - 0.3 * e);
    ombra.visible = peso < 0.5;
  }

  /**
   * Un fotogramma in sella. s = cavallo.sella(): { x, y, z (radice del cavaliere seduto), direzione, beccheggio,
   * cx, cz (centro del cavallo a terra), velocita, velEffettiva, andatura, fase, galoppo, moto }.
   * peso: 1 seduto, 0 a terra in `terra` { x, z } (montando o smontando, ~0,6 s di passaggio dalla staffa alla sella).
   */
  function aggiornaSella(dt, s, peso = 1, terra = null) {
    stato.tempo += dt;
    const e = peso * peso * (3 - 2 * peso);
    const tx = terra ? terra.x : s.cx, tz = terra ? terra.z : s.cz;
    // Stato (camera, fatica, blocco, F3): il centro del cavallo, o la via di mezzo durante il passaggio
    stato.x = lerp(tx, s.cx, e);
    stato.z = lerp(tz, s.cz, e);
    stato.y = terrain.getHeight(stato.x, stato.z);
    stato.yVis = stato.y;
    if (peso >= 1) stato.direzione = s.direzione;
    else stato.direzione += angoloTra(stato.direzione, s.direzione) * avvicina(10, dt);
    stato.sguardo = (s.sguardo || 0) * e;      // testa (e camera) girata rispetto al cavallo, in sella
    stato.velocita = s.velocita * e;
    stato.velEffettiva = s.velEffettiva * e;
    stato.velAngolare = 0;
    stato.andatura = s.andatura;
    stato.bloccato = false;
    stato.scavalco = null;
    // Radice: da terra alla sella con un piccolo arco
    const yTerra = terrain.getHeight(tx, tz);
    mod.root.position.set(lerp(tx, s.x, e), lerp(yTerra, s.y, e) + 0.15 * Math.sin(Math.PI * peso), lerp(tz, s.z, e));
    mod.root.rotation.y = stato.direzione;
    mod.root.rotation.x = -s.beccheggio * e;
    posaSella(peso, s, dt);
    if (peso <= 0) { mod.root.rotation.x = 0; aggiornaOmbra(); }
  }
  const angoloTra = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

  update(0, { avanti: 0, gira: 0, giroMouse: 0, corsa: false });

  return {
    object,
    cfg,
    stato,
    update,
    aggiornaSella,
    /** Scavalcamento possibile davanti (per l'invito «Spazio» nel HUD), o null. */
    cercaScavalco,
    /** Seduto per terra (fuoco del campo) o in piedi; `direzione` facoltativa: verso dove guarda. */
    siedi(seduto, direzione) {
      stato.seduto = !!seduto;
      if (Number.isFinite(direzione)) stato.direzione = direzione;
      if (!seduto) { mod.corpo.position.y = 0; return; }
      stato.y = stato.yVis = terrain.getHeight(stato.x, stato.z);
      mod.root.position.set(stato.x, stato.y, stato.z);
      mod.root.rotation.set(0, stato.direzione, 0);
      posaSeduta();
      aggiornaOmbra();
    },
    /**
     * Livrea (G3 passo 2): { blasone, onore: 'alto'|'medio'|'basso', insegne } o null (senza colori). Ridipinge solo
     * materiali e tele, niente modello nuovo; si chiama quando cambiano signore, insegne o Onore, mai per fotogramma.
     */
    livrea(l) { livrea = l; applicaLivrea(mod, l); },
    /** Torcia in mano, accesa o no (viaggio di notte). */
    torcia(accesa) { mod.torcia.g.visible = !!accesa; },
    /**
     * Abito per livello (ABITI): ricostruisce il modello solo se cambia, con la stessa posa. Si chiama quando cambia il
     * livello, mai per fotogramma. Ritorna true se l'abito è cambiato.
     */
    abito(nome) {
      if (!ABITI.includes(nome) || mod.root.userData.abito === nome) return false;
      const nuovo = buildModel(nome);
      copiaPosa(mod, nuovo);
      object.remove(mod.root);
      mod.root.traverse((o) => {
        o.geometry?.dispose();
        for (const mt of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { mt.map?.dispose(); mt.dispose(); }
      });
      mod = nuovo;
      applicaLivrea(mod, livrea);
      gambe[0].mod = mod.gambaD; gambe[1].mod = mod.gambaS;
      object.add(mod.root);
      return true;
    },
    /** Posizione della fiamma della torcia (coordinate della scena), per la luce vicina. */
    puntoTorcia(out = new THREE.Vector3()) { return mod.torcia.fiamma.getWorldPosition(out); },
    /** Mani (pugni) del cavaliere nel mondo: [sinistra, destra], per le redini in sella. */
    mani(out = [new THREE.Vector3(), new THREE.Vector3()]) {
      mod.root.updateMatrixWorld(true);
      mod.braccioS.gomito.localToWorld(out[0].set(0, -0.27, 0.02));
      mod.braccioD.gomito.localToWorld(out[1].set(0, -0.27, 0.02));
      return out;
    },
    /** Punto da inquadrare (petto del cavaliere), in coordinate del mondo. */
    puntoMira(out = new THREE.Vector3()) {
      return out.set(stato.x, stato.y + 1.3, stato.z);
    },
  };
}
