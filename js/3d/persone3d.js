// Knight Dawn — modelli 3D delle persone (M7, passo 7; sessione «modelli 3D delle persone»)
//
// Gente dei borghi e, più avanti, contadini e viandanti: figure semplici ma leggibili come persone, non come
// capsule. Arti distinti che si muovono camminando, testa staccata sul collo, capigliatura come forma sul cranio,
// statura e corporatura variate dal seme. Il cavaliere (knight3d.js) resta il personaggio rifinito: qui niente
// riflessi, vestiti definiti, volti o dita (richiesta dell'utente).
//
// Convenzioni del modello (le stesse del cavaliere): origine ai piedi, Y in alto, la persona guarda verso +Z
// locale; rotazione attorno a X con angolo negativo = arto in avanti.
//
// ─── Perché una sola chiamata di disegno per tutte le persone ──────────────────────────────────────────────
// docs/PRESTAZIONI.md dà 120 chiamate a «borgo, cavallo e persone» insieme, e nel borgo ne sono già usate ~90
// (rocca 18 oggetti, borgo 37, campagna 18, 16 persone). Braccia e gambe come oggetti figli costerebbero 5
// chiamate a persona (80 per un borgo): fuori budget. Qui invece la persona è una geometria sola, l'oscillazione
// degli arti è nel vertex shader (ogni vertice sa a quale arto appartiene e a che quota sta il suo snodo) e tutte
// le persone del blocco stanno in un'unica `InstancedMesh`: **1 chiamata per tutte**, con colori, fase del passo,
// capigliatura e corporatura come attributi per istanza. I contadini e le altre persone che arriveranno non
// costeranno chiamate in più.
//
// Interfaccia usata da abitanti3d.js (che non va toccato):
//   creaPersone() → { creaPersona({ ruolo, colori, seme }), finisci() }
//   creaPersona(...) → { object: THREE.Object3D, update(dt, { modo, velocita }) }
// `finisci()` restituisce il gruppo con la mesh condivisa, da appendere a `abitanti.object` dopo `creaAbitanti`.

import * as THREE from 'three';

// ─── Misure del corpo (m, adulto di ~1,72 m) ───────────────────────────────────────────────────────────────
const H = {
  caviglia: 0.10,
  ginocchio: 0.47,
  anca: 0.90,
  spalla: 1.40,
  gomito: 1.11,
  polso: 0.86,
  testa: 1.60,          // centro della testa
};
const ANCA_X = 0.088;   // distanza laterale delle anche dal centro
const SPALLA_X = 0.180; // distanza laterale delle spalle dal centro
// Gesti (persona.gesto): durata in s
const GESTI = { cenno: 1.4, capo: 0.8 };
const APERTURA = 0.21;  // rad: quanto le braccia si staccano dal corpo a riposo (~12°)

// Ampiezze dell'andatura (rad): gambe ±OSC, braccia meno (il verso sta nell'attributo del vertice)
const OSC_GAMBA = 1.0;
const OSC_BRACCIO = -0.62;   // segno opposto: braccio e gamba dello stesso lato vanno in controtempo
// Andatura: ogni gamba ha un appoggio (60 % del ciclo: il piede sta fermo a terra mentre il corpo gli passa sopra) e
// un volo (il piede torna avanti col ginocchio piegato). La lunghezza del ciclo è in unità del modello (statura 1,72 m)
// e si accorcia con l'ampiezza: chi va piano fa passi più corti e più lenti. Il ritmo (update) la divide per la scala
// della persona, così i piedi non scivolano né per i bambini né per gli adulti.
const CICLO = 1.45;          // m del modello percorsi in un ciclo completo (due passi) ad ampiezza 1
const APPOGGIO = 0.6;        // parte del ciclo con il piede a terra
const GAMBA = H.anca;        // dall'anca alla suola

// Capigliature: dal seme. Scuro comune, biondo e rosso più rari, grigio e bianco per i vecchi.
const CAPELLI = [
  '#241d16', '#241d16', '#241d16',   // nero corvino
  '#3b2b1b', '#3b2b1b', '#3b2b1b',   // castano scuro
  '#5a4228', '#5a4228',              // castano
  '#7d5c30',                         // castano chiaro
  '#a07f44',                         // biondo scuro
  '#8a4526',                         // rosso
  '#8d8a80',                         // brizzolato
  '#cfc8bb',                         // bianco
];

// Pesi delle tinte di un vertice: (veste, pelle, capelli). Un peso sotto 1 sulla veste la scurisce senza
// disegnare un vestito a parte: calzoni e scarpe sono la stessa stoffa più scura.
// La quarta componente non è un peso: sceglie una tinta fissa (1 = acciaio, 2 = legno) per l'equipaggiamento,
// che non cambia da persona a persona.
const T_VESTE = [1, 0, 0, 0];
const T_GAMBE = [0.70, 0, 0, 0];
const T_SCARPE = [0.52, 0, 0, 0];
const T_PELLE = [0, 1, 0, 0];
const T_CAPELLI = [0, 0, 1, 0];
const T_ACCIAIO = [0, 0, 0, 1];
const T_LEGNO = [0, 0, 0, 2];
const T_VIMINI = [0, 0, 0, 3];
const T_FELTRO = [0, 0, 0, 4];
// Volto (colori per vertice della testa): occhi scuri, sopracciglia del colore dei capelli, barba per chi la porta
const T_OCCHI = [0, 0, 0, 5];
const T_CIGLIA = [0, 0, 0, 6];
const T_BARBA = [0, 0, 0, 7];
const COL_OCCHI = '#241a14';
const T_BOCCA = [0, 0, 0, 8];
const COL_BOCCA = '#7c3b30';
// Quante portano la tunica lunga, per ruolo (il resto il farsetto corto): più lunghe fra contadini, chierici e donne,
// più corte fra artigiani e armati; sempre a caso (richiesta dell'utente, 10/12/2026).
const LUNGA = { contadino: 0.7, contadina: 0.8, popolana: 0.9, frate: 0.95, chierico: 0.95, monaco: 0.95, pellegrino: 0.8,
  guaritore: 0.7, mercante: 0.6, notaio: 0.8, popolano: 0.5, bambino: 0.45, oste: 0.4, stalliere: 0.3, fabbro: 0.2,
  armaiolo: 0.25, maestroArmi: 0.2, guardia: 0.2, soldato: 0.2, brigante: 0.35 };
const COL_VIMINI = '#8a6a3c';
const COL_FELTRO = '#4a3a2c';
// Insiemi di pezzi che si chiudono in un punto per chi non li porta (aSetPeso): 1 elmo e lancia (guardia, iRuolo.z),
// 2 zappa in spalla (contadino), 3 bordone e cappello a tesa larga (pellegrino), 4 gerla sulla schiena (venditore).
// Gli insiemi 2–4 li sceglie iRuolo.w (uno solo per persona). Usati dai viandanti delle strade (js/3d/carri3d.js).
export const ATTREZZI = { zappa: 2, pellegrino: 3, gerla: 4 };
// 5: falda della tunica lunga (iRuolo.z, bit 4); chi porta la corta la chiude in un punto.
const TUNICA = 5;
// Donne (richiesta dell'utente, 21/12/2026: le popolane sembravano uomini stempiati): iRuolo.z, bit 8, e l'acconciatura
// in iRuolo.z / 16. Insiemi solo loro (il 6 è libero: il seno lo fa lo shader sul tronco): 7 crocchia · 8 treccia · 9 cuffia (anche sotto il velo) · 10 velo che
// scende sulle spalle · 11 gonna (fino ai piedi con la veste lunga, a metà polpaccio senza). Mai calve né barbute.
export const DONNE = new Set(['popolana', 'contadina']);
export const ACCONCIATURE = ['crocchia', 'treccia', 'cuffia', 'velo'];
const CROCCHIA = 7, TRECCIA = 8, CUFFIA = 9, VELO = 10, GONNA = 11;
const T_LINO = [0, 0, 0, 9];
const T_CINTURA = [0, 0, 0, 10];
const COL_CINTURA = '#3e2a1a';
const COL_LINO = '#d9d1bf';
const COL_ACCIAIO = '#8e949b';
const COL_LEGNO = '#6b5236';

// ─── Costruzione della geometria comune ────────────────────────────────────────────────────────────────────

/** Tronco di cono lungo Y tra le quote y0 (raggio r0) e y1 (raggio r1). */
function cono(r0, r1, y0, y1, seg = 7) {
  const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg, 1);
  g.translate(0, (y0 + y1) / 2, 0);
  return g;
}

/**
 * Capigliatura: guscio appoggiato sul cranio che **non scende sui lati del viso** e non è simmetrico.
 * Per ogni direzione attorno alla testa il guscio finisce a una quota diversa: davanti all'attaccatura sulla
 * fronte, ai lati sopra le tempie (l'orecchio e la guancia restano scoperti), dietro giù sulla nuca; da un lato
 * il ciuffo scende un po' più dell'altro (scriminatura). Lo shader la gira di ±0,22 rad e ne cambia lunghezza e
 * volume, così da una forma sola vengono teste diverse.
 */
function capigliatura(R, SEG = 14, ANELLI = 5) {
  const pos = [], nrm = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    const th = (i / SEG) * Math.PI * 2;        // 0 = davanti (+Z)
    const sx = Math.sin(th), cz = Math.cos(th);
    // quota del bordo inferiore, in raggi: 0,55 davanti (attaccatura sulla fronte) · 0,22 ai lati (sopra
    // l'orecchio: guancia e tempia restano scoperte) · −0,52 dietro (nuca)
    // Chioma media (collaudo dell'utente, 4/12/2026): davanti l'attaccatura sulla fronte, ai lati copre le orecchie
    // fino alla mascella, dietro la nuca fino alla mascella; il viso resta scoperto (più alto verso il davanti).
    const av = Math.max(0, cz);
    let bordo = -0.55 + 1.1 * Math.pow(av, 1.6) - 0.12 * Math.max(0, -cz);
    bordo += (sx > 0 ? -0.07 : 0.05) * av;                   // scriminatura: da un lato il ciuffo scende di più
    const fiMax = Math.acos(Math.min(0.94, Math.max(-0.8, bordo)));
    for (let j = 0; j <= ANELLI; j++) {
      const fi = (j / ANELLI) * fiMax;
      const s = Math.sin(fi), c = Math.cos(fi);
      // sotto l'equatore il guscio rientra verso la nuca e la mascella (aderente, non una scodella staccata dietro) e
      // le punte sono appena mosse (collaudo, 5/12/2026)
      // Ciocche (richiesta dell'utente, 10/12/2026: «un caschetto rigido»): verso il bordo cinque lobi che sporgono e
      // scendono di più (contorno irregolare, la nuca e i lati oltre le orecchie), più marcati sulla frangia.
      const t = j / ANELLI, lobo = Math.max(0, Math.sin(th * 5 + 0.7)) ** 1.5;
      const giu = t === 1 ? lobo * (0.16 + 0.1 * av) : 0;
      const fj = fi + giu, sj = Math.sin(fj), cj = Math.cos(fj);
      const k = (cj < 0 ? 1 - 0.36 * -cj : 1) * (1 + 0.035 * Math.max(0, -cj) * Math.sin(th * 7)) * (1 + 0.07 * lobo * t * t);
      pos.push(R * sj * sx * k, R * cj, R * sj * cz * k);
      nrm.push(sj * sx, cj, sj * cz);          // normali della sfera: il guscio resta liscio
    }
  }
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < ANELLI; j++) {
      const a = i * (ANELLI + 1) + j, b = a + (ANELLI + 1);
      idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Guscio di lino sul capo (cuffia, velo): come la capigliatura, con il bordo inferiore dato da bordo(cz, sx) in raggi
 * (cz = coseno verso il davanti, sx = seno verso sinistra): alto sulla fronte, il viso resta scoperto.
 */
function copricapo(R, bordo, SEG = 14, ANELLI = 4) {
  const pos = [], idx = [];
  for (let i = 0; i <= SEG; i++) {
    const th = (i / SEG) * Math.PI * 2, sx = Math.sin(th), cz = Math.cos(th);
    const fiMax = Math.acos(Math.min(0.9, Math.max(-0.75, bordo(cz, sx))));
    for (let j = 0; j <= ANELLI; j++) {
      const fi = (j / ANELLI) * fiMax, sj = Math.sin(fi), cj = Math.cos(fi);
      const k = cj < 0 ? 1 - 0.3 * -cj : 1;                 // sotto l'equatore aderisce verso nuca e mascella
      pos.push(R * sj * sx * k * 1.02, R * cj * 1.02, R * sj * cz * k * 1.07);
    }
  }
  for (let i = 0; i < SEG; i++) for (let j = 0; j < ANELLI; j++) {
    const a = i * (ANELLI + 1) + j, b = a + (ANELLI + 1);
    idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}
/**
 * Drappo del velo: tronco di cono aperto davanti (metà `apertura` rad dal davanti), da (r0, y0) dietro la testa a
 * (r1, y1) sulle spalle; due facce (fuori e dentro), così da davanti non si vede attraverso.
 */
function drappo(r0, r1, y0, y1, apertura, SEG = 8) {
  const pos = [];
  const punto = (t, alto) => {
    const th = apertura + t * (Math.PI * 2 - 2 * apertura), r = alto ? r0 : r1;
    return [r * Math.sin(th), alto ? y0 : y1, r * Math.cos(th) - (alto ? 0.012 : 0.03)];
  };
  for (let i = 0; i < SEG; i++) {
    const a = punto(i / SEG, true), b = punto((i + 1) / SEG, true), c = punto(i / SEG, false), d = punto((i + 1) / SEG, false);
    pos.push(...a, ...c, ...b, ...b, ...c, ...d);              // fuori
    pos.push(...a, ...b, ...c, ...b, ...d, ...c);              // dentro
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // la faccia di dentro guarda dentro: normali verso l'asse (computeVertexNormals già lo fa, vertici non condivisi)
  return g;
}

// Presa della zappa in spalla (braccio destro): angolo della spalla e piega del gomito usati anche dallo shader.
const PRESA = { spalla: -0.12, gomito: -2.25 };
/** Dove sta la mano destra nella presa (posa di riposo del braccio, poi gomito e spalla come lo shader). */
function manoInPresa() {
  const bx = -SPALLA_X, v = new THREE.Vector3(bx, H.polso - 0.04, 0.006);
  ruotaPunto(v, 'x', -0.24, bx, H.gomito, 0);
  ruotaPunto(v, 'z', 0.07, bx, H.gomito, 0);
  ruotaPunto(v, 'z', -APERTURA, bx, H.spalla, 0);
  ruotaPunto(v, 'x', PRESA.gomito, 0, H.gomito, 0);
  ruotaPunto(v, 'x', PRESA.spalla, 0, H.spalla, 0);
  return v;
}

/** Ruota una geometria attorno a un asse passante per (px, py, pz). */
function ruotaAttorno(g, asse, ang, px, py, pz) {
  g.translate(-px, -py, -pz);
  if (asse === 'x') g.rotateX(ang); else if (asse === 'z') g.rotateZ(ang); else g.rotateY(ang);
  g.translate(px, py, pz);
  return g;
}

/** Ruota il punto v (Vector3) attorno a un asse passante per (px, py, pz). */
const _q = new THREE.Vector3();
function ruotaPunto(v, asse, ang, px, py, pz) {
  if (!ang) return;
  _q.set(v.x - px, v.y - py, v.z - pz);
  const c = Math.cos(ang), s = Math.sin(ang);
  if (asse === 'x') { const y = _q.y * c - _q.z * s; _q.z = _q.y * s + _q.z * c; _q.y = y; }
  else { const x = _q.x * c - _q.y * s; _q.y = _q.x * s + _q.y * c; _q.x = x; }
  v.set(_q.x + px, _q.y + py, _q.z + pz);
}

/**
 * Solido ad anelli orizzontali (dall'alto in basso; come il corpo unico del cavaliere), chiuso in alto e/o in basso
 * con un vertice sull'asse (`chiudi.sopra` / `chiudi.sotto`: quota; null = aperto). `info(x, y, z)` dà per vertice
 * { snodo, peso, tinta }; `posa(v)` sposta il vertice nella posa di riposo (braccia), dopo aver letto `info`.
 * Normali morbide (anelli senza cucitura).
 */
function solido(anelli, seg, chiudi, info, posa = null) {
  const pos = [], snodo = [], peso = [], tinta = [], idx = [];
  const v = new THREE.Vector3();
  const vertice = (x, y, z) => {
    const d = info(x, y, z);
    v.set(x, y, z);
    if (posa) posa(v);
    pos.push(v.x, v.y, v.z); snodo.push(...d.snodo); peso.push(d.peso); tinta.push(...d.tinta);
    return pos.length / 3 - 1;
  };
  const cx0 = anelli[0].cx ?? 0, cz0 = anelli[0].cz ?? 0;
  const apice = chiudi.sopra != null ? vertice(cx0, chiudi.sopra, cz0) : -1;
  const base = pos.length / 3;
  for (const a of anelli) {
    for (let i = 0; i < seg; i++) {
      const th = (i / seg) * Math.PI * 2;
      vertice((a.cx ?? 0) + Math.sin(th) * a.rx, a.y, (a.cz ?? 0) + Math.cos(th) * a.rz);
    }
  }
  const ultimo = anelli[anelli.length - 1];
  const fondo = chiudi.sotto != null ? vertice(ultimo.cx ?? 0, chiudi.sotto, ultimo.cz ?? 0) : -1;
  const at = (r, i) => base + r * seg + (i % seg);
  for (let r = 0; r < anelli.length - 1; r++) {
    for (let i = 0; i < seg; i++) idx.push(at(r, i), at(r + 1, i), at(r, i + 1), at(r, i + 1), at(r + 1, i), at(r + 1, i + 1));
  }
  if (apice >= 0) for (let i = 0; i < seg; i++) idx.push(apice, at(0, i), at(0, i + 1));
  if (fondo >= 0) { const r = anelli.length - 1; for (let i = 0; i < seg; i++) idx.push(fondo, at(r, i + 1), at(r, i)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSnodo', new THREE.Float32BufferAttribute(snodo, 4));
  g.setAttribute('aPeso', new THREE.Float32BufferAttribute(peso, 1));
  g.setAttribute('aTinta', new THREE.Float32BufferAttribute(tinta, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Pezzi del corpo. Ogni pezzo porta con sé:
 *  - `snodo`: [verso dell'oscillazione primaria, quota dello snodo primario, piega secondaria, quota della piega]
 *    (tutto a zero per ciò che non si muove: tronco, collo, testa, capelli);
 *  - `tinta`: pesi di veste, pelle e capelli.
 */
function pezziDelCorpo() {
  const P = [];
  let insieme = 0;                          // insieme (aSetPeso) dei pezzi che seguono (0: il corpo, sempre visibile)
  const metti = (geo, snodo, tinta) => P.push({ geo, snodo, tinta, set: insieme });
  const FERMO = [0, 0, 0, 0];

  // ── Corpo unico (dicembre 2026, sulla base del cavaliere: knight3d.js, buildCorpoUnico) ────────────────────
  // Tronco, collo e testa in un solido solo; gambe e braccia nascono dentro il tronco e alle giunture il peso
  // dell'oscillazione sfuma (aPeso): niente arti staccati né spalle a palla. Stessa animazione di prima (lo shader
  // ruota attorno agli stessi snodi), angoli scalati dal peso del vertice.
  const ss = (a0, a1, v) => { const t = Math.min(1, Math.max(0, (v - a0) / (a1 - a0))); return t * t * (3 - 2 * t); };
  const ANCA_GAMBA = (lato) => [lato * OSC_GAMBA, H.anca, 0, 0];
  const SNODO_BRACCIO = (lato) => [lato * OSC_BRACCIO, H.spalla, 0, 0];
  const SNODO_BRACCIO_DESTRO = [-OSC_BRACCIO, H.spalla, 1, H.gomito];   // ciò che sta nella mano destra (lato −1)
  // Veste (segnalazione dell'utente, 10/12/2026: il busto stretto in vita lasciava uscire le gambe): mai più stretta in
  // vita delle gambe (fuori ~0,18 m dal centro). Due varianti nella stessa geometria: corta (farsetto svasato che
  // finisce ai fianchi, a 0,84 m, largo in fondo) e lunga (tunica fino a metà coscia): la falda sotto i fianchi è
  // l'insieme TUNICA, che lo shader chiude in un punto per chi porta la corta (iRuolo.z, bit 4).
  const veste = (x, y, z) => {
    const lato = x >= 0 ? 1 : -1;
    if (y < 0.88) {                         // orlo: segue le cosce, davanti più che dietro
      const k = ss(0.88, 0.70, y) * (0.25 + 0.4 * ss(-0.05, 0.06, z)) * Math.min(1, Math.abs(x) / 0.08);
      return { snodo: ANCA_GAMBA(lato), peso: k, tinta: T_VESTE };
    }
    if (y > 1.28 && y < 1.44 && Math.abs(x) > 0.12) {   // spalla: un poco col braccio
      return { snodo: SNODO_BRACCIO(lato), peso: 0.4 * ss(0.12, 0.18, Math.abs(x)), tinta: T_VESTE };
    }
    return { snodo: FERMO, peso: 1, tinta: y > 1.452 ? T_PELLE : y > 1.003 && y < 1.047 ? T_CINTURA : T_VESTE };
  };
  // Pieghe (22/12/2026): sotto i fianchi la stoffa cade in pieghe, più marcate verso l'orlo (un vertice dentro, uno fuori)
  const pieghe = (v) => {
    if (v.y > 0.92) return;
    const i = Math.round(((Math.atan2(v.x, v.z) / (Math.PI * 2)) * 11 + 11)) % 11;
    const k = 1 + 0.04 * (i % 2 ? 1 : -1) * ss(0.92, 0.7, v.y);
    v.x *= k; v.z *= k;
  };
  P.push({ geo: solido([
    { y: 0.84, rx: 0.202, rz: 0.144 },
    { y: 0.95, rx: 0.188, rz: 0.134 },
    // cintura di cuoio (22/12/2026): una fascia appena in rilievo
    { y: 1.0, rx: 0.181, rz: 0.13 }, { y: 1.006, rx: 0.186, rz: 0.134 }, { y: 1.044, rx: 0.182, rz: 0.131 }, { y: 1.05, rx: 0.175, rz: 0.126 },
    { y: 1.07, rx: 0.172, rz: 0.124 }, { y: 1.20, rx: 0.166, rz: 0.118 }, { y: 1.32, rx: 0.172, rz: 0.116 },
    { y: 1.385, rx: 0.198, rz: 0.11 }, { y: 1.425, rx: 0.16, rz: 0.095 }, { y: 1.447, rx: 0.092, rz: 0.07 },
    // collo, mento, cranio (le misure della testa di prima: la capigliatura ci si appoggia uguale)
    { y: 1.47, rx: 0.05, rz: 0.052 }, { y: 1.50, rx: 0.047, rz: 0.049 },
  ].reverse(), 11, { sopra: 1.51, sotto: null }, veste, pieghe) });
  P.push({ set: TUNICA, geo: solido([
    { y: 0.68, rx: 0.218, rz: 0.158 }, { y: 0.75, rx: 0.212, rz: 0.152 }, { y: 0.84, rx: 0.202, rz: 0.144 },
  ].reverse(), 11, { sopra: null, sotto: null }, veste, pieghe) });

  // Testa: solido a 12 spicchi. Il volto (deciso dal cardine il 5/12/2026: i soli colori dei vertici non si leggevano)
  // ha pochi triangoli veri: occhi, arcata delle sopracciglia, naso sporgente, bocca; la barba resta nei colori dei
  // vertici per chi la porta (iRuolo.z). Tetto: +8 % di triangoli, sempre una chiamata.
  // Più anelli e spicchi (22/12/2026): mento e mascella, zigomi; la forma di ognuno la dà lo shader (fisionomia).
  P.push({ geo: solido([
    { y: 1.512, rx: 0.06, rz: 0.068, cz: 0.012 }, { y: 1.528, rx: 0.075, rz: 0.085, cz: 0.012 },
    { y: 1.545, rx: 0.087, rz: 0.097, cz: 0.009 }, { y: 1.562, rx: 0.093, rz: 0.102, cz: 0.006 }, { y: 1.578, rx: 0.096, rz: 0.104, cz: 0.004 },
    { y: 1.594, rx: 0.097, rz: 0.105, cz: 0.003 }, { y: 1.61, rx: 0.097, rz: 0.105, cz: 0.002 }, { y: 1.638, rx: 0.096, rz: 0.104 },
    // calotta arrotondata e più bassa (collaudo dell'utente, 4/12/2026), come il cavaliere
    { y: 1.665, rx: 0.088, rz: 0.096 }, { y: 1.686, rx: 0.07, rz: 0.077 }, { y: 1.70, rx: 0.042, rz: 0.046 },
  ].reverse(), 14, { sopra: 1.706, sotto: null }, (x, y, z) => {
    const a = Math.abs(Math.atan2(x, z)) * 180 / Math.PI;           // 0 davanti, 180 dietro
    const barba = z > 0.02 && ((y < 1.56 && a < 95) || (Math.abs(y - 1.578) < 0.004 && a < 35));   // mento, guance, baffi
    return { snodo: FERMO, peso: 1, tinta: barba ? T_BARBA : T_PELLE };
  }) });
  // superficie davanti della testa a (x, y): per appoggiare i pezzi del viso
  const fronte = (x, y) => {
    const r = y > 1.594 ? { rx: 0.097, rz: 0.105, cz: 0.002 } : { rx: 0.096, rz: 0.104, cz: 0.004 };
    return r.cz + r.rz * Math.sqrt(Math.max(0, 1 - (x / r.rx) ** 2));
  };
  for (const sx of [-1, 1]) {
    const ox = sx * 0.034;
    const occhio = new THREE.OctahedronGeometry(0.011, 0);                         // 8 triangoli
    occhio.scale(1.25, 0.75, 0.6).translate(ox, 1.611, fronte(ox, 1.611) - 0.002);
    metti(occhio, FERMO, T_OCCHI);
    const arcata = new THREE.BoxGeometry(0.036, 0.009, 0.014);                     // sopracciglio sull'arcata
    arcata.rotateZ(-sx * 0.12).translate(ox, 1.629, fronte(ox, 1.629) + 0.002);
    metti(arcata, FERMO, T_CIGLIA);
  }
  {
    const zN = fronte(0, 1.6);                                                     // naso: piramide che sporge e scende
    const naso = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.618, zN - 0.004), new THREE.Vector3(-0.014, 1.576, zN - 0.002), new THREE.Vector3(0, 1.58, zN + 0.026),
      new THREE.Vector3(0, 1.618, zN - 0.004), new THREE.Vector3(0, 1.58, zN + 0.026), new THREE.Vector3(0.014, 1.576, zN - 0.002),
      new THREE.Vector3(-0.014, 1.576, zN - 0.002), new THREE.Vector3(0.014, 1.576, zN - 0.002), new THREE.Vector3(0, 1.58, zN + 0.026),
    ]);
    naso.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    naso.computeVertexNormals();
    metti(naso, FERMO, T_PELLE);
    const bocca = new THREE.BoxGeometry(0.03, 0.006, 0.01);
    bocca.translate(0, 1.553, fronte(0, 1.553) - 0.001);
    metti(bocca, FERMO, T_BOCCA);
  }

  const capelli = capigliatura(0.113, 12, 6);
  capelli.scale(1.06, 1.07, 1.05);
  capelli.translate(0, H.testa, -0.002);
  // toni delle ciocche: strisce appena più chiare e più scure attorno al capo (stesso colore della persona)
  metti(capelli, FERMO, (x, y, z) => [0, 0, 0.86 + 0.2 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 7 + 1.3)), 0]);

  for (const lato of [-1, 1]) {
    // ── Gamba: dall'interno del bacino al collo del piede; anca e ginocchio sfumati ──
    const cx = lato * ANCA_X;
    P.push({ geo: solido([
      { y: 0.93, rx: 0.05, rz: 0.055 }, { y: 0.88, rx: 0.084, rz: 0.088 }, { y: 0.78, rx: 0.088, rz: 0.09 },
      { y: 0.62, rx: 0.074, rz: 0.077 }, { y: H.ginocchio, rx: 0.06, rz: 0.062 }, { y: 0.40, rx: 0.066, rz: 0.07, cz: -0.006 },
      { y: 0.22, rx: 0.054, rz: 0.057 }, { y: H.caviglia, rx: 0.045, rz: 0.048 }, { y: 0.06, rx: 0.048, rz: 0.056 },
    ].map((r) => ({ ...r, cx })), 6, { sopra: 0.945, sotto: null }, (x, y) => ({
      snodo: [lato * OSC_GAMBA, H.anca, ss(0.53, 0.43, y), H.ginocchio],
      peso: ss(0.95, 0.86, y),
      tinta: y < 0.115 ? T_SCARPE : T_GAMBE,
    })) });
    const piede = new THREE.BoxGeometry(0.090, 0.076, 0.205);
    piede.translate(cx, 0.040, 0.036);
    metti(piede, [lato * OSC_GAMBA, H.anca, 1, H.ginocchio], T_SCARPE);

    // ── Braccio: dalla spalla (dentro il tronco) alla punta delle dita; posa di riposo piegata nei vertici ──
    const bx = lato * SPALLA_X;
    const braccio = solido([
      { y: 1.432, rx: 0.03, rz: 0.035 }, { y: 1.415, rx: 0.054, rz: 0.058 }, { y: 1.37, rx: 0.063, rz: 0.065 },
      { y: 1.26, rx: 0.058, rz: 0.061 }, { y: H.gomito, rx: 0.049, rz: 0.051 }, { y: 1.0, rx: 0.048, rz: 0.049 },
      { y: H.polso + 0.025, rx: 0.039, rz: 0.04 }, { y: H.polso + 0.005, rx: 0.04, rz: 0.046 },
      { y: H.polso - 0.045, rx: 0.036, rz: 0.048, cz: 0.006 },
    ].map((r) => ({ ...r, cx: bx })), 6, { sopra: 1.44, sotto: H.polso - 0.085 }, (x, y) => ({
      // gomito (z: peso della piega, w: quota): lo piega solo chi regge la zappa in spalla (shader, kdPresa)
      snodo: [lato * OSC_BRACCIO, H.spalla, ss(H.gomito + 0.04, H.gomito - 0.04, y), H.gomito],
      peso: ss(1.46, 1.36, y),
      tinta: y < H.polso + 0.015 ? T_PELLE : T_VESTE,
    }), (v) => {
      // gomito appena piegato e avambraccio che rientra (sfumati attorno al gomito), poi il braccio si stacca dal
      // fianco di APERTURA (sfumato verso la spalla, che resta attaccata al tronco)
      const g = ss(H.gomito + 0.03, H.gomito - 0.03, v.y);
      ruotaPunto(v, 'x', -0.24 * g, bx, H.gomito, 0);
      ruotaPunto(v, 'z', -lato * 0.07 * g, bx, H.gomito, 0);
      ruotaPunto(v, 'z', lato * APERTURA * ss(1.46, 1.37, v.y), bx, H.spalla, 0);
    });
    P.push({ geo: braccio });
  }

  // ── Da guardia: cappello di ferro e lancia ──────────────────────────────────────────────────────────────
  // Stanno nella geometria condivisa da tutti e si chiudono a volume zero per chi non è una guardia (lo stesso
  // modo dei calvi): costano vertici, zero pixel e **zero chiamate di disegno**. Volutamente rozzi: la guardia
  // deve leggersi come una guardia a 3–5 m, non assomigliare al cavaliere.
  insieme = 1;
  const calotta = new THREE.SphereGeometry(0.116, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
  calotta.scale(1, 0.98, 1);
  calotta.translate(0, H.testa + 0.018, 0);
  metti(calotta, FERMO, T_ACCIAIO);
  const tesa = cono(0.206, 0.138, H.testa - 0.012, H.testa + 0.018, 14);   // falda che scende verso fuori
  metti(tesa, FERMO, T_ACCIAIO);

  // Lancia e bordone (segnalazione dell'utente, 22/12/2026: gli attrezzi galleggiavano accanto alla mano): stanno nella
  // mano destra e ne seguono il braccio (stesso snodo, peso 1); chi li porta oscilla quel braccio meno (shader).
  const MANO_X = -0.272, MANO_Z = 0.065;                                   // dove cade la mano destra a riposo
  const IN_MANO = SNODO_BRACCIO_DESTRO;
  metti(cono(0.021, 0.019, 0.0, 2.02, 5).translate(MANO_X, 0, MANO_Z), IN_MANO, T_LEGNO);
  const cuspide = new THREE.ConeGeometry(0.036, 0.20, 6);
  cuspide.translate(MANO_X, 2.11, MANO_Z);
  metti(cuspide, IN_MANO, T_ACCIAIO);

  // ── Da viandante (js/3d/carri3d.js): zappa in spalla, bordone e cappello, gerla ─────────────────────────────────
  // Rozzi come l'equipaggiamento delle guardie: devono leggersi a 5–20 m, nella geometria comune (zero chiamate).
  insieme = ATTREZZI.zappa;
  {
    // Manico in spalla, retto dalla mano destra davanti al petto (braccio fermo, gomito piegato: shader, kdPresa); passa
    // sopra la spalla destra e la lama pende dietro la schiena
    const mano = manoInPresa(), spalla = new THREE.Vector3(-0.158, 1.478, -0.01);
    const d = spalla.clone().sub(mano).normalize();
    const a = mano.clone().addScaledVector(d, -0.14), b = spalla.clone().addScaledVector(d, 0.6);
    const l = a.distanceTo(b);
    const manico = new THREE.CylinderGeometry(0.018, 0.018, l, 5, 1, true);
    manico.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
    metti(manico.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), FERMO, T_LEGNO);
    metti(new THREE.BoxGeometry(0.17, 0.2, 0.02).translate(b.x, b.y - 0.1, b.z - 0.02), FERMO, T_ACCIAIO);
  }
  insieme = ATTREZZI.pellegrino;
  metti(cono(0.017, 0.015, 0.0, 1.78, 5).translate(MANO_X, 0, MANO_Z), IN_MANO, T_LEGNO);         // bordone
  metti(new THREE.SphereGeometry(0.035, 5, 3).translate(MANO_X, 1.8, MANO_Z), IN_MANO, T_LEGNO);   // pomo
  metti(cono(0.25, 0.21, H.testa + 0.055, H.testa + 0.075, 12), FERMO, T_FELTRO);                // tesa larga
  const cupola = new THREE.SphereGeometry(0.118, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.5);
  metti(cupola.scale(1, 0.75, 1).translate(0, H.testa + 0.05, 0), FERMO, T_FELTRO);
  insieme = ATTREZZI.gerla;
  {
    const g = new THREE.CylinderGeometry(0.23, 0.15, 0.56, 8);
    metti(g.rotateX(-0.12).translate(0, 1.14, -0.29), FERMO, T_VIMINI);   // dietro la tunica larga
    // spallacci: dalla bocca della gerla sopra le spalle, giù sul petto (la gerla non sta su da sola)
    for (const sx of [-1, 1]) {
      const pezzo = (p, q) => {
        const d = q.clone().sub(p), l = d.length();
        const c = new THREE.BoxGeometry(0.035, l, 0.012);
        c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
        metti(c.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), FERMO, T_FELTRO);
      };
      const dietro = new THREE.Vector3(0.1 * sx, 1.38, -0.2), sopra = new THREE.Vector3(0.12 * sx, 1.45, -0.02);
      const davanti = new THREE.Vector3(0.11 * sx, 1.2, 0.13);
      pezzo(dietro, sopra); pezzo(sopra, davanti);
    }
  }
  // ── Donne (zero chiamate, come gli altri insiemi): pochi triangoli, ~+14 % per persona ─────────────────────
  // (il seno non è un pezzo: lo shader porta avanti il petto del tronco, senza triangoli in più)
  insieme = CROCCHIA;                                                     // capelli raccolti dietro, sulla nuca
  metti(new THREE.SphereGeometry(0.056, 6, 4).scale(1, 0.85, 0.9).translate(0, 1.6, -0.112), FERMO, T_CAPELLI);
  insieme = TRECCIA;                                                      // treccia giù per la schiena
  {
    const a = new THREE.Vector3(0, 1.57, -0.105), b = new THREE.Vector3(0, 1.22, -0.15);
    const d = b.clone().sub(a), l = d.length();
    const t = new THREE.CylinderGeometry(0.03, 0.016, l, 6, 1, true);
    t.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()));
    metti(t.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), FERMO, T_CAPELLI);
  }
  // Cuffia e velo (segnalazione dell'utente, 22/12/2026: una calotta bianca copriva il viso, con macchie scure dei capelli
  // che la bucavano): la cuffia è un guscio aderente come la chioma, col bordo sulla fronte e il viso scoperto, sopra le
  // orecchie fino alla nuca; sotto, i capelli rientrano nel cranio (shader). Il velo è la stessa cuffia col drappo che
  // scende dietro sulle spalle, aperto davanti.
  insieme = CUFFIA;
  metti(copricapo(0.114, (cz, sx) => cz > 0 ? -0.3 + 0.82 * cz ** 0.9 : -0.3 + 0.24 * cz).translate(0, H.testa, -0.004), FERMO, T_LINO);
  insieme = VELO;
  metti(drappo(0.118, 0.205, 1.585, 1.38, 1.25, 8), FERMO, T_LINO);
  insieme = GONNA;                                                        // gonna: l'orlo segue un poco le gambe
  P.push({ set: GONNA, geo: solido([
    { y: 0.9, rx: 0.205, rz: 0.15 }, { y: 0.62, rx: 0.235, rz: 0.19 }, { y: 0.3, rx: 0.265, rz: 0.225 }, { y: 0.06, rx: 0.28, rz: 0.24 },
  ], 8, { sopra: null, sotto: null }, (x, y, z) => ({
    snodo: ANCA_GAMBA(x >= 0 ? 1 : -1),
    peso: 0.45 * ss(0.86, 0.2, y) * Math.min(1, Math.abs(x) / 0.1) * (0.4 + 0.6 * Math.min(1, Math.abs(z) / 0.12)),
    tinta: T_VESTE,
  })) });
  insieme = 0;

  return P;
}

/** Unisce i pezzi in una geometria sola (non indicizzata) con gli attributi `aSnodo` e `aTinta`. */
function geometriaPersona() {
  const pezzi = pezziDelCorpo().map((p) => ({ ...p, geo: p.geo.index ? p.geo.toNonIndexed() : p.geo }));
  let n = 0;
  for (const p of pezzi) n += p.geo.attributes.position.count;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
  // aSetPeso = 2 × insieme + peso dell'oscillazione (0–1): un attributo solo, la persona ne usa già 15 su 16
  const snodo = new Float32Array(n * 4), tinta = new Float32Array(n * 4), setPeso = new Float32Array(n);
  let i = 0;
  for (const p of pezzi) {
    const a = p.geo.attributes, c = a.position.count;
    pos.set(a.position.array, i * 3);
    nrm.set(a.normal.array, i * 3);
    for (let k = 0; k < c; k++) {
      if (a.aSnodo) {
        snodo.set(a.aSnodo.array.subarray(k * 4, k * 4 + 4), (i + k) * 4);
        tinta.set(a.aTinta.array.subarray(k * 4, k * 4 + 4), (i + k) * 4);
        setPeso[i + k] = 2 * (p.set ?? 0) + a.aPeso.array[k];
      } else {
        snodo.set(p.snodo, (i + k) * 4);
        // tinta fissa, o funzione del punto (le ciocche dei capelli: toni appena diversi)
        tinta.set(typeof p.tinta === 'function' ? p.tinta(a.position.array[k * 3], a.position.array[k * 3 + 1], a.position.array[k * 3 + 2]) : p.tinta, (i + k) * 4);
        setPeso[i + k] = 2 * p.set + 1;
      }
    }
    i += c;
    p.geo.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('aSnodo', new THREE.BufferAttribute(snodo, 4));
  geo.setAttribute('aTinta', new THREE.BufferAttribute(tinta, 4));
  geo.setAttribute('aSetPeso', new THREE.BufferAttribute(setPeso, 1));
  geo.computeBoundingSphere();
  return geo;
}

// ─── Materiale: Lambert opaco, con l'andatura e le tinte innestate nel vertex shader ───────────────────────
// Una sola funzione a livello di modulo: Three.js usa il suo testo come chiave della cache dei programmi, quindi
// tutte le scene condividono lo stesso programma compilato anche se il materiale si rifà a ogni blocco.
function innesta(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec4 aSnodo;     // verso dell'oscillazione, quota dello snodo, piega secondaria, quota della piega
      attribute vec4 aTinta;     // pesi di veste, pelle, capelli; w: 0 corpo · 1 acciaio · 2 legno
      attribute vec4 iVeste;     // w: età (0 giovane → 1 vecchio)
      attribute vec4 iPelle;     // w: seme della fisionomia (0–1)
      // rgb: capelli · w: gesto (≥ 0: braccio destro alzato di lato, rad, col cenno del capo; < 0: solo il capo, −rad)
      attribute vec4 iCapelli;
      attribute vec4 iMoto;      // fase del passo, ampiezza, lunghezza e volume della capigliatura
      // 2 × insieme del pezzo (0 corpo · 1 guardia · 2–4 attrezzi da viandante, ATTREZZI) + peso dell'oscillazione
      // (0–1: alle giunture del corpo unico l'arto ruota solo in parte)
      attribute float aSetPeso;
      // Un solo attributo per posa ed equipaggiamento: gli attributi per vertice sono al più 16 (WebGL) e la persona
      // ne usa già 15. x: seduto (0 in piedi, 1 su una panca, ~0,65 in sella) · y: gambe divaricate (rad) ·
      // z: 1 = elmo e lancia (guardia) · w: attrezzo da viandante (ATTREZZI, 0 nessuno)
      attribute vec4 iRuolo;
      const float KD_TESTA_Y = ${H.testa.toFixed(3)};
      // Angolo dell'anca (positivo: gamba indietro) alla fase p (0–1) di quella gamba, con la piega del ginocchio
      // (solo in volo) e quanto peso porta (0 in volo; nel doppio appoggio passa dal piede dietro a quello davanti). In appoggio il piede va indietro a velocità costante rispetto al corpo:
      // è il corpo che avanza sopra un piede fermo.
      float kdAnca(float p, float zs, out float piega, out float terra) {
        float z;
        if (p < ${APPOGGIO.toFixed(2)}) {
          z = zs * (1.0 - 2.0 * p / ${APPOGGIO.toFixed(2)});
          piega = 0.0; terra = min(1.0, p * 10.0) * min(1.0, (${APPOGGIO.toFixed(2)} - p) * 10.0);   // peso: passa da un piede all'altro
        } else {
          float u = (p - ${APPOGGIO.toFixed(2)}) / ${(1 - APPOGGIO).toFixed(2)};
          z = zs * (2.0 * u * u * (3.0 - 2.0 * u) - 1.0);
          piega = sin(3.14159265 * u); terra = 0.0;
        }
        return asin(clamp(-z / ${GAMBA.toFixed(3)}, -0.9, 0.9));
      }
      void kdRuota(inout vec3 p, float y0, float a) {
        float c = cos(a), s = sin(a);
        float dy = p.y - y0, dz = p.z;
        p.y = y0 + dy * c - dz * s;
        p.z = dy * s + dz * c;
      }`)
    // Le tinte: un peso sotto 1 sulla veste scurisce senza aggiungere un vestito a parte (calzoni, scarpe).
    .replace('#include <color_vertex>', `
      vec3 kdCap = iCapelli.rgb;
      vec3 kdPel = iPelle.rgb * (1.0 - 0.07 * iVeste.w);                       // pelle un poco più segnata coi vecchi
      // occhiaie dei vecchi: attorno agli occhi la pelle si scurisce
      kdPel *= 1.0 - 0.16 * iVeste.w * step(0.022, abs(position.x)) * step(abs(position.x), 0.062)
        * step(1.592, position.y) * step(position.y, 1.623) * step(0.07, position.z);
      vec3 kdTinta = aTinta.x * iVeste.rgb + aTinta.y * kdPel + aTinta.z * kdCap;
      // iRuolo.z = guardia (0/1) + 2 × barba + 4 × veste lunga + 8 × donna + 16 × acconciatura (0–3, ACCONCIATURE)
      float kdZ = iRuolo.z;
      float kdAcc = floor(kdZ / 16.0 + 0.001); kdZ -= 16.0 * kdAcc;
      float kdDonna = step(7.5, kdZ); kdZ -= 8.0 * kdDonna;
      float kdLunga = step(3.5, kdZ); kdZ -= 4.0 * kdLunga;
      float kdBarba = step(1.5, kdZ);
      float kdGuardia = kdZ - 2.0 * kdBarba;
      // Barbe diverse dal seme (22/12/2026): 0 piena · 1 pizzetto e baffi · 2 corta (rada) · 3 solo baffi
      float kdTipoB = floor(fract(sin(iPelle.w * 37.1 + 3.3) * 43758.5453) * 4.0);
      float kdBarbaV = kdBarba * (kdTipoB < 0.5 ? 1.0 : kdTipoB < 1.5 ? max(step(abs(position.x), 0.036), step(1.57, position.y))
        : kdTipoB < 2.5 ? 0.55 : step(1.57, position.y));
      if (aTinta.w > 0.5) kdTinta = aTinta.w < 1.5 ? vec3(${tinta(COL_ACCIAIO)}) : aTinta.w < 2.5 ? vec3(${tinta(COL_LEGNO)})
        : aTinta.w < 3.5 ? vec3(${tinta(COL_VIMINI)}) : aTinta.w < 4.5 ? vec3(${tinta(COL_FELTRO)})
        : aTinta.w < 5.5 ? vec3(${tinta(COL_OCCHI)}) : aTinta.w < 6.5 ? kdCap * 0.8
        : aTinta.w < 7.5 ? mix(kdPel, kdCap * 0.85, kdBarbaV) : aTinta.w < 8.5 ? mix(vec3(${tinta(COL_BOCCA)}), kdCap * 0.7, kdBarba * 0.6)
        : aTinta.w < 9.5 ? vec3(${tinta(COL_LINO)}) * (0.92 + 0.08 * iVeste.g) : vec3(${tinta(COL_CINTURA)}) * (0.85 + 0.3 * iVeste.r);
      vColor = vec4(kdTinta, 1.0);`)
    // Gli angoli si calcolano una volta sola qui e servono anche a `begin_vertex`, più sotto nello stesso main().
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      float kdGamba = step(0.8, abs(aSnodo.x));                                 // gambe 1,0 · braccia 0,62
      float kdBraccio = step(0.3, abs(aSnodo.x)) * (1.0 - kdGamba);
      // Le due gambe in controfase; il braccio va in controtempo con la gamba del suo lato (il suo verso è opposto)
      float kdZs = 0.5 * ${APPOGGIO.toFixed(2)} * ${CICLO.toFixed(3)} * iMoto.y;   // mezza escursione del piede a terra
      float kdP = iMoto.x / 6.2831853;
      float kdPgS, kdTeS, kdPgD, kdTeD;
      float kdAS = kdAnca(fract(kdP), kdZs, kdPgS, kdTeS);                      // gamba sinistra (verso +1)
      float kdAD = kdAnca(fract(kdP + 0.5), kdZs, kdPgD, kdTeD);                // gamba destra
      bool kdSin = aSnodo.x * (kdGamba > 0.5 ? 1.0 : -1.0) > 0.0;
      float kdAg = kdSin ? kdAS : kdAD;
      float kdA1 = kdGamba * kdAg - kdBraccio * 0.55 * kdAg;                    // anca o spalla
      float kdA2 = kdGamba * aSnodo.z * (0.15 + 0.6 * iMoto.y) * (kdSin ? kdPgS : kdPgD); // ginocchio: piega in volo
      // Il corpo scende quando le gambe sono aperte: l'anca resta a una gamba di distanza dal piede a terra
      float kdCaduta = ${GAMBA.toFixed(3)} * (1.0 - (kdTeS * cos(kdAS) + kdTeD * cos(kdAD)) / max(1e-3, kdTeS + kdTeD));
      // Seduti (conducenti, cavalieri dei veicoli: js/3d/carri3d.js): cosce in avanti, stinchi di nuovo giù, braccia
      // avanti alle redini; in sella le gambe si aprono attorno al cavallo. In piedi iRuolo.xy è zero: niente cambia.
      kdA1 += iRuolo.x * (-1.35 * kdGamba - 0.8 * kdBraccio);
      kdA2 += iRuolo.x * 1.45 * aSnodo.z * kdGamba;
      float kdSet = floor(aSetPeso * 0.5 + 0.001);
      float kdPeso = aSetPeso - 2.0 * kdSet;
      // Gesto (persona.gesto): il braccio destro (verso +) smette di oscillare e si alza di lato attorno alla spalla
      float kdDestro = kdBraccio * step(0.0, aSnodo.x);
      float kdGesto = max(iCapelli.w, 0.0);
      kdA1 *= 1.0 - kdDestro * min(1.0, kdGesto);
      kdA1 *= kdPeso;
      // Attrezzi in mano (22/12/2026): chi regge la zappa in spalla tiene fermo il braccio destro, un poco avanti, col
      // gomito piegato (PRESA); chi porta lancia o bordone (che seguono la mano) oscilla meno quel braccio.
      float kdPresa = kdDestro * step(abs(iRuolo.w - ${ATTREZZI.zappa.toFixed(1)}), 0.5);
      float kdTiene = kdDestro * max(step(0.5, kdGuardia), step(abs(iRuolo.w - ${ATTREZZI.pellegrino.toFixed(1)}), 0.5));
      kdA1 *= 1.0 - 0.65 * kdTiene;
      kdA1 = mix(kdA1, ${PRESA.spalla.toFixed(3)} * kdPeso, kdPresa);
      kdA2 += kdPresa * aSnodo.z * ${PRESA.gomito.toFixed(3)};
      float kdAlza = -kdDestro * kdPeso * kdGesto;
      float kdCz = cos(kdAlza), kdSz = sin(kdAlza);
      // Cenno del capo: col saluto un poco, da solo quanto chiesto; sfumato sul collo, solo corpo ed elmo
      float kdCapo = iCapelli.w < 0.0 ? -iCapelli.w : 0.2 * clamp(kdGesto / 2.0, 0.0, 1.0);
      float kdApri = sign(aSnodo.x) * iRuolo.y * kdGamba * kdPeso;
      float kdCa = cos(kdApri), kdSa = sin(kdApri);
      kdRuota(objectNormal, 0.0, kdA2);
      kdRuota(objectNormal, 0.0, kdA1);
      objectNormal.xy = vec2(objectNormal.x * kdCa - objectNormal.y * kdSa, objectNormal.x * kdSa + objectNormal.y * kdCa);
      objectNormal.xy = vec2(objectNormal.x * kdCz - objectNormal.y * kdSz, objectNormal.x * kdSz + objectNormal.y * kdCz);
      // La capigliatura gira attorno alla testa (il segno di iMoto.z): sposta la scriminatura senza specchiare
      // la geometria, che rovescerebbe il verso delle facce.
      float kdGiro = (iMoto.z < 0.0 ? -0.26 : 0.16);
      float kdCg = cos(kdGiro), kdSg = sin(kdGiro);
      if (aTinta.z > 0.5) {
        float nx = objectNormal.x * kdCg - objectNormal.z * kdSg;
        objectNormal.z = objectNormal.x * kdSg + objectNormal.z * kdCg;
        objectNormal.x = nx;
      }`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      // Fisionomia (22/12/2026, richiesta dell'utente: «le teste sono tutte un'identica sfera»): dal seme della persona
      // (iPelle.w) cranio più o meno largo, lungo e alto, viso più o meno lungo, mascella, mento, naso (lungo, adunco),
      // zigomi e orecchie appena accennate; con l'età (iVeste.w) viso più lungo, mascella più stretta, naso più grande.
      // Un campo di spostamenti attorno alla testa: lo seguono insieme volto, occhi, naso, capelli, cuffie ed elmi.
      float kdF = iPelle.w, kdEta = iVeste.w;
      vec4 kdH1 = fract(sin(vec4(kdF * 91.7, kdF * 47.3 + 1.3, kdF * 63.1 + 2.7, kdF * 17.9 + 4.1)) * 43758.5453) * 2.0 - 1.0;
      vec4 kdH2 = fract(sin(vec4(kdF * 29.3 + 5.3, kdF * 71.9 + 6.1, kdF * 53.7 + 7.9, kdF * 83.3 + 8.3)) * 43758.5453) * 2.0 - 1.0;
      {
        vec3 kdC = vec3(0.0, KD_TESTA_Y, 0.0), kdD = transformed - kdC, q = kdD;
        float kdW = smoothstep(1.47, 1.53, transformed.y) * (1.0 - smoothstep(0.17, 0.26, length(kdD.xz))) * (1.0 - kdBraccio) * (1.0 - kdGamba);
        if (kdW > 0.0) {
          q.x *= 1.0 + 0.07 * kdH1.x;                                           // cranio largo o stretto
          q.z *= 1.0 + 0.05 * kdH1.y;                                           // testa lunga o corta
          if (q.y > 0.02) q.y = 0.02 + (q.y - 0.02) * (1.0 + 0.1 * kdH1.z);    // calotta alta o bassa
          if (q.y < 0.0) q.y *= 1.0 + 0.07 * kdH1.w + 0.03 * kdEta;             // viso lungo o corto
          float sotto = smoothstep(-0.02, -0.075, kdD.y), davanti = smoothstep(0.02, 0.09, kdD.z);
          q.x *= 1.0 + (0.12 * kdH2.x - 0.05 * kdEta) * sotto;                 // mascella larga o stretta
          q.z += 0.01 * kdH2.y * smoothstep(-0.045, -0.085, kdD.y) * davanti;   // mento in fuori o sfuggente
          float naso = smoothstep(0.024, 0.008, abs(kdD.x)) * smoothstep(0.035, 0.0, abs(kdD.y + 0.01)) * smoothstep(0.095, 0.11, kdD.z);
          q.z += naso * (kdD.z - 0.105) * (0.4 * kdH2.z + 0.3 * kdEta);         // naso lungo o corto
          q.y -= naso * 0.007 * max(0.0, kdH2.w);                               // naso adunco
          float guancia = exp(-pow((kdD.y + 0.014) / 0.022, 2.0)) * smoothstep(0.03, 0.07, abs(kdD.x)) * davanti;
          q.x += sign(kdD.x) * guancia * (0.007 * kdH1.x * kdH2.x - 0.004 * kdEta);   // zigomi pieni o guance scavate
          float orecchio = exp(-pow((kdD.y + 0.006) / 0.022, 2.0)) * smoothstep(0.084, 0.096, abs(kdD.x))
            * smoothstep(0.05, 0.0, abs(kdD.z + 0.006));
          q.x += sign(kdD.x) * orecchio * (0.011 + 0.006 * kdH2.w);             // orecchie appena accennate
          transformed = kdC + mix(kdD, q, kdW);
        }
      }
      if (kdDonna > 0.5) {
        // Figura femminile: spalle più strette e fianchi più larghi (tronco), braccia appena più vicine, mento e mascella
        // più fini, sopracciglia sottili; con la veste corta la gonna finisce a metà polpaccio.
        bool kdCorpo = kdBraccio + kdGamba < 0.5 && aTinta.z < 0.5 && aTinta.w < 0.5 && kdSet < 0.5;
        if (kdCorpo && transformed.y > 0.8 && transformed.y < 1.46) {
          transformed.x *= (1.0 - 0.08 * smoothstep(1.2, 1.37, transformed.y)) * (1.0 + 0.07 * smoothstep(1.14, 0.95, transformed.y));
          // seno accennato: il davanti del petto viene avanti fra la vita e le spalle
          float kdSeno = smoothstep(1.1, 1.22, transformed.y) * smoothstep(1.4, 1.3, transformed.y) * smoothstep(0.03, 0.1, transformed.z);
          transformed.z += 0.032 * kdSeno;
        }
        if (kdBraccio > 0.5) transformed.x += sign(aSnodo.x) * 0.014;
        if (kdSet < 0.5 && transformed.y > 1.51 && transformed.y < 1.575 && aTinta.z < 0.5 && (aTinta.w < 0.5 || abs(aTinta.w - 7.0) < 0.5)) {
          float kdM = mix(0.9, 1.0, smoothstep(1.51, 1.575, transformed.y));
          transformed.x *= kdM; transformed.z = 0.008 + (transformed.z - 0.008) * kdM;
        }
        if (abs(aTinta.w - 6.0) < 0.5) { transformed.y = 1.629 + (transformed.y - 1.629) * 0.45; transformed.z -= 0.002; }
        if (abs(kdSet - ${GONNA}.0) < 0.5 && kdLunga < 0.5) transformed.y = max(transformed.y, 0.4);
      }
      kdRuota(transformed, aSnodo.w, kdA2);
      kdRuota(transformed, aSnodo.y, kdA1);
      if (kdDestro > 0.5 && kdAlza != 0.0) {                                    // braccio alzato per il saluto
        vec2 kdS = vec2(-${SPALLA_X.toFixed(3)}, ${H.spalla.toFixed(3)}), kdQ = transformed.xy - kdS;
        transformed.xy = kdS + vec2(kdQ.x * kdCz - kdQ.y * kdSz, kdQ.x * kdSz + kdQ.y * kdCz);
      }
      if (kdGamba > 0.5) {                                                      // gambe aperte attorno all'anca
        vec2 kdD = transformed.xy - vec2(sign(aSnodo.x) * ${ANCA_X.toFixed(3)}, ${H.anca.toFixed(3)});
        transformed.xy = vec2(sign(aSnodo.x) * ${ANCA_X.toFixed(3)}, ${H.anca.toFixed(3)})
          + vec2(kdD.x * kdCa - kdD.y * kdSa, kdD.x * kdSa + kdD.y * kdCa);
      }
      if (aTinta.z > 0.5) {                                                     // capigliatura
        vec3 d = transformed - vec3(0.0, KD_TESTA_Y, 0.0);
        float px = d.x * kdCg - d.z * kdSg;
        d.z = d.x * kdSg + d.z * kdCg;
        d.x = px;
        float kdVol = abs(iMoto.w);
        float kdCorona = step(1.5, kdVol);                                      // calvizie a corona
        d.xz *= kdVol - kdCorona;
        if (kdDonna > 0.5 && kdAcc > 1.5) d *= 0.76;                           // sotto cuffia e velo i capelli rientrano
        d.xz *= 1.0 + 0.045 * kdH1.w * sin(atan(d.x, d.z) * (5.0 + 3.0 * step(0.0, kdH2.z)) + kdF * 40.0);   // ciocche diverse
        // stempiature degli uomini in là con gli anni: alle tempie i capelli rientrano sotto la pelle
        if (kdDonna < 0.5 && kdEta > 0.55 && d.z > 0.035 && abs(d.x) > 0.022 && d.y > -0.005) d *= 0.8;
        // tonsura: la cima dentro il cranio; corona: anche la fronte e la parte alta, restano nuca e lati
        if (iMoto.w < 0.0 && (d.y > 0.06 || (kdCorona > 0.5 && (d.y > 0.01 || d.z > 0.02)))) d *= 0.78;
        float dietro = clamp(-d.z * 18.0, 0.0, 1.0);                            // si allunga solo sulla nuca
        if (d.y < 0.0) d.y *= mix(1.0, abs(iMoto.z), dietro);
        transformed = vec3(0.0, KD_TESTA_Y, 0.0) + d;
      }
      // Elmo e lancia: chi non è una guardia li chiude in un punto (triangoli degeneri, zero pixel); così gli attrezzi,
      // la tunica lunga (non per le donne: c'è la gonna) e i pezzi delle donne.
      float kdVedi = kdSet < 1.5 ? kdGuardia
        : kdSet < 4.5 ? (abs(kdSet - iRuolo.w) < 0.5 ? 1.0 : 0.0)
        : kdSet < ${TUNICA}.5 ? kdLunga * (1.0 - kdDonna)
        : kdSet < 6.5 ? 0.0
        : kdSet < ${CROCCHIA}.5 ? kdDonna * step(abs(kdAcc - 0.0), 0.5)
        : kdSet < ${TRECCIA}.5 ? kdDonna * step(abs(kdAcc - 1.0), 0.5)
        : kdSet < ${CUFFIA}.5 ? kdDonna * step(1.5, kdAcc)
        : kdSet < ${VELO}.5 ? kdDonna * step(abs(kdAcc - 3.0), 0.5)
        : kdDonna;
      if (kdSet > 0.5) transformed = mix(vec3(0.0, 1.0, 0.0), transformed, kdVedi);
      if (kdCapo > 0.0 && kdBraccio + kdGamba < 0.5 && (kdSet < 0.5 || (kdSet < 1.5 && abs(transformed.x) < 0.2 && transformed.y < 1.95)))
        kdRuota(transformed, 1.47, kdCapo * smoothstep(1.43, 1.52, transformed.y));
      transformed.y -= kdCaduta * (1.0 - iRuolo.x);`);                          // il corpo scende a gambe aperte
}

/** Colore esadecimale → terna GLSL nello spazio di lavoro (come fa THREE.Color per i colori dei vertici). */
function tinta(hex) {
  const c = new THREE.Color(hex);
  return `${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)}`;
}

// Un solo materiale per tutta la partita: `userData.condivisa` dice a `libera()` di non cancellarlo al cambio di
// blocco (senza, lo shader si ricompilerebbe proprio mentre si cambia blocco).
let _materiale = null;
function materialePersone() {
  if (!_materiale) {
    _materiale = new THREE.MeshLambertMaterial({ vertexColors: true });
    _materiale.onBeforeCompile = innesta;
    _materiale.userData.condivisa = true;
  }
  return _materiale;
}

// ─── Fabbrica ──────────────────────────────────────────────────────────────────────────────────────────────

/** Acconciatura di una donna (indice in ACCONCIATURE): le anziane, coi capelli grigi o bianchi, il velo. */
function acconciatura(r, capelli) {
  const x = r();
  if (capelli.equals(new THREE.Color('#8d8a80')) || capelli.equals(new THREE.Color('#cfc8bb'))) return 3;
  return x < 0.3 ? 0 : x < 0.6 ? 1 : x < 0.85 ? 2 : 3;
}

function generatore(seme) {
  let s = (seme >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Fabbrica delle persone di una Scena. La geometria si rifà per Scena, perché porta gli attributi di istanza
 * (tante quante le persone del blocco), e `libera()` di main.js la pulisce insieme a `abitanti.object`; il
 * materiale è uno solo per tutta la partita (`userData.condivisa`).
 * @returns {{ creaPersona:Function, finisci:() => THREE.Object3D|null }}
 */
export function creaPersone() {
  const gente = [];

  /**
   * Una persona. L'oggetto restituito non disegna nulla da solo: porta solo posizione, verso e visibilità, che
   * la mesh condivisa legge a ogni fotogramma.
   * @param {{ ruolo:string, colori:{ veste:string, pelle:string }, seme:number, posa?:[number, number] }} p
   *   posa: [seduto, gambe aperte] per chi sta su un carro o in sella (js/3d/carri3d.js); assente = in piedi
   *   attrezzo: 'zappa' | 'pellegrino' | 'gerla' per i viandanti delle strade (ATTREZZI); assente = nessuno
   */
  function creaPersona({ ruolo, colori, seme = 1, posa = null, attrezzo = null }) {
    const r = generatore(seme);
    const bambino = ruolo === 'bambino';
    const object = new THREE.Object3D();
    object.name = `persona-${ruolo}`;

    // Statura e corporatura dal seme: un borgo non deve sembrare fatto di cloni.
    const alta = (bambino ? 0.62 : 0.95) + r() * (bambino ? 0.10 : 0.12);
    const larga = alta * (0.90 + r() * 0.20);
    const scala = new THREE.Vector3(larga, alta, larga * (0.92 + r() * 0.14));

    // Capigliatura: colore dalla tavola, lunghezza sulla nuca e volume dal seme; qualche adulto è calvo.
    // Le guardie portano cappello di ferro e lancia (sotto l'elmo i capelli non si vedono).
    const guardia = ruolo === 'guardia' || ruolo === 'soldato';   // i soldati degli accampamenti (passi3d.js) come le guardie
    const donna = DONNE.has(ruolo);                               // mai calve né barbute
    const calvo = guardia || (!bambino && !donna && r() < 0.12);
    const iCapelli = Math.floor(r() * CAPELLI.length), capelli = new THREE.Color(CAPELLI[iCapelli]);
    // Il segno della lunghezza dice da che parte sta la scriminatura (lo legge lo shader).
    // chioma media di base: la nuca si allunga poco (fino alla mascella o appena sotto), mai alle spalle
    const lung = (bambino ? 0.8 + r() * 0.3 : 0.8 + r() * 0.45) * (r() < 0.5 ? -1 : 1);
    // volume; negativo = tonsura (i chierici): la cima del capo resta scoperta
    // Volume sempre ≥ 1 (sotto, il guscio entrava nella testa: macchie di cranio fra i capelli). Il segno e la
    // grandezza dicono la forma allo shader: positivo chioma intera; negativo fino a 1,5 tonsura (i chierici);
    // oltre −1,5 calvizie a corona (pelato davanti e sopra, capelli dietro e ai lati). Le guardie, sotto l'elmo, 0.
    const v0 = 1.0 + r() * 0.22;
    const vol = guardia ? 0.0 : calvo ? -(v0 + 1.0) : ruolo === 'chierico' ? -v0 : v0;

    // La tavola delle vesti di abitanti3d.js ha pochi toni: una schiaritura o una scurita per persona basta a
    // non far sembrare i popolani usciti dallo stesso telaio.
    const veste = new THREE.Color(colori.veste).multiplyScalar(0.86 + r() * 0.30);

    const dato = {
      object,
      scala,
      veste,
      pelle: new THREE.Color(colori.pelle),
      capelli,
      lung,
      vol,
      // guardia (elmo e lancia) + 2 × barba: un adulto su due circa la porta; i calvi più spesso
      dota: (guardia ? 1 : 0) + (!bambino && !donna && r() < (calvo ? 0.7 : 0.45) ? 2 : 0) + (r() < (LUNGA[ruolo] ?? 0.5) ? 4 : 0)
        + (donna ? 8 + 16 * acconciatura(r, capelli) : 0),
      attrezzo: ATTREZZI[attrezzo] ?? 0,
      posa: posa ?? [0, 0],
      fase: r() * Math.PI * 2,
      amp: 0,
      gesto: null,         // { tipo, t, durata } mentre dura un gesto (persona.gesto)
      alza: 0,             // valore del gesto per lo shader (iCapelli.w)
    };
    // Fisionomia ed età (22/12/2026): estratte dopo tutto il resto, così chi c'era resta com'era (stessi colori e statura)
    dato.fis = r();
    dato.eta = bambino ? 0 : iCapelli >= CAPELLI.length - 2 ? 0.75 + 0.25 * r() : 0.6 * r();
    gente.push(dato);

    return {
      object,
      /** Statura (× 1,72 m): l'anca sta a 0,90 × questo sopra l'origine (per mettere a sedere). */
      altezza: alta,
      /** Colore della veste (THREE.Color, letto a ogni disegno): si può ritingere, es. la sopravveste di una casata. */
      veste,
      /**
       * Un gesto per farsi notare (MISSIONI, persone importanti). 'cenno': il braccio destro si alza di lato e saluta
       * agitando la mano, col capo che s'inchina un poco (~1,4 s); 'capo': solo un cenno del capo (~0,8 s). Si ripete
       * solo quando il precedente è finito: restituisce false se ce n'è già uno in corso o il tipo è sconosciuto.
       */
      gesto(tipo = 'cenno') {
        // con la lancia, il bordone o la zappa in mano il braccio destro è occupato: solo il cenno del capo
        if (tipo === 'cenno' && (guardia || dato.attrezzo === ATTREZZI.zappa || dato.attrezzo === ATTREZZI.pellegrino)) tipo = 'capo';
        const durata = GESTI[tipo];
        if (!durata || dato.gesto) return false;
        dato.gesto = { tipo, t: 0, durata };
        return true;
      },
      /** C'è un gesto in corso? */
      get gesticola() { return !!dato.gesto; },
      /** @param {{ modo:'fermo'|'cammina', velocita:number }} stato */
      update(dt, stato) {
        const cammina = stato.modo === 'cammina';
        const v = cammina ? Math.max(0.2, stato.velocita || 0) : 0;
        // Ampiezza dalla velocità rispetto alla statura: piano passi corti, i bambini passi più ampi per la loro taglia.
        // Il ritmo divide la velocità per il ciclo di quell'ampiezza (in m del mondo): il piede a terra non scivola.
        // Da fermi resta un dondolio appena accennato (non statue).
        const voluta = cammina ? THREE.MathUtils.clamp(Math.sqrt(v / (1.25 * scala.y)), 0.35, 1.15) : 0.055;
        dato.amp += (voluta - dato.amp) * Math.min(1, dt * 7);
        dato.fase += dt * (cammina ? (Math.PI * 2 * v) / (CICLO * Math.max(0.3, dato.amp) * scala.z) : 0.9);
        if (dato.fase > Math.PI * 4) dato.fase -= Math.PI * 4;
        dato.alza = 0;
        const G = dato.gesto;
        if (G) {
          G.t += dt;
          if (G.t >= G.durata) dato.gesto = null;
          else {
            // Sale in 0,3 s, resta e saluta (il braccio oscilla ~2,5 volte al secondo), scende negli ultimi 0,3 s
            const u = Math.min(1, G.t / 0.3, (G.durata - G.t) / 0.3), e = u * u * (3 - 2 * u);
            dato.alza = G.tipo === 'capo' ? -0.32 * Math.sin(Math.PI * G.t / G.durata)
              : e * (2.5 + 0.22 * Math.sin(Math.PI * 2 * 2.5 * G.t));
          }
        }
      },
    };
  }

  /** Mesh condivisa con tutte le persone registrate (null se non ce ne sono). Da chiamare dopo `creaAbitanti`. */
  function finisci() {
    if (!gente.length) return null;
    const geo = geometriaPersona();
    const n = gente.length;
    const veste = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);   // w: età
    const pelle = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);   // w: fisionomia
    const cap = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);   // w: gesto
    const moto = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    const ruolo = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    geo.setAttribute('iVeste', veste);
    geo.setAttribute('iPelle', pelle);
    geo.setAttribute('iCapelli', cap);
    geo.setAttribute('iMoto', moto);
    geo.setAttribute('iRuolo', ruolo);

    const mesh = new THREE.InstancedMesh(geo, materialePersone(), n);
    mesh.name = 'persone';
    mesh.frustumCulled = false;     // le istanze stanno sparse per il blocco: la selezione la fa `visible`
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    moto.setUsage(THREE.DynamicDrawUsage);

    const m = new THREE.Matrix4();
    // A ogni passata di disegno si riempiono solo le persone visibili, di seguito: `count` dice quante.
    mesh.onBeforeRender = () => {
      let k = 0;
      for (const d of gente) {
        if (!d.object.visible) continue;
        m.copy(d.object.matrixWorld).scale(d.scala);
        m.toArray(mesh.instanceMatrix.array, k * 16);
        d.veste.toArray(veste.array, k * 4); veste.array[k * 4 + 3] = d.eta;
        d.pelle.toArray(pelle.array, k * 4); pelle.array[k * 4 + 3] = d.fis;
        d.capelli.toArray(cap.array, k * 4);
        cap.array[k * 4 + 3] = d.alza;
        moto.array[k * 4] = d.fase;
        moto.array[k * 4 + 1] = d.amp;
        moto.array[k * 4 + 2] = d.lung;
        moto.array[k * 4 + 3] = d.vol;
        ruolo.array[k * 4] = d.posa[0];
        ruolo.array[k * 4 + 1] = d.posa[1];
        ruolo.array[k * 4 + 2] = d.dota;
        ruolo.array[k * 4 + 3] = d.attrezzo;
        k++;
      }
      mesh.count = k;
      mesh.instanceMatrix.needsUpdate = true;
      veste.needsUpdate = true; pelle.needsUpdate = true; cap.needsUpdate = true;
      moto.needsUpdate = true; ruolo.needsUpdate = true;
    };

    const gruppo = new THREE.Group();
    gruppo.name = 'persone-comune';
    gruppo.add(mesh);
    return gruppo;
  }

  return { creaPersona, finisci };
}
