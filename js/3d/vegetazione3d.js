// Knight Dawn — vegetazione e oggetti sparsi: parte 3D (milestone in parallelo a M7).
// Il posizionamento sta in js/mondo/vegetazione.js (senza Three.js): qui solo ciò che si disegna.
//
// Passo 2: oggetti veri al posto dei punti di controllo (chiome a ciuffi con varianti; erba e felci vicine). Ogni tipo ha 1–3 livelli di dettaglio, ognuno una sola
// InstancedMesh (una chiamata di disegno): alberi vicini ricchi, a media distanza semplici, lontani ridotti a una
// sagoma; arbusti, canne e sassi solo entro una distanza. Le matrici si calcolano una volta; quando la camera si
// sposta di qualche metro ogni istanza passa al livello giusto (copia di 16 numeri). Geometrie da primitive Three.js
// deformate a codice, colori per vertice, un materiale per livello; nessun asset esterno (regola 6).

import * as THREE from 'three';
import { SUOLO_PROVA } from './terrain.js';
import { STRIDE, SAGOME, SAGOME_LATIFOGLIA, SAGOME_CONIFERA, boscoLontanoAPezzi, finisci, LATO_FONDI } from '../mondo/vegetazione.js';

// Prova del suolo vicino (`SUOLO_PROVA` di terrain.js, indirizzo con `&suolo=prova`; senza, tutto come prima):
// contatto oggetti–terreno (CONTATTO), oggetti minuti a terra (MINUTI).

// ─── Costruzione delle geometrie ─────────────────────────────────────────

/** Generatore pseudo-casuale fisso (le geometrie sono le stesse a ogni avvio). */
function casuale(seme) {
  let a = seme >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3();

/** Rende la geometria non indicizzata e le aggiunge i colori: fn(colore, x, y, z) per vertice. */
function colora(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    fn(_c, p.getX(i), p.getY(i), p.getZ(i), i);
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Unisce geometrie non indicizzate con posizione, normale e colore. */
function unisci(parti) {
  const n = parti.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of parti) {
    pos.set(g.attributes.position.array, o);
    nor.set(g.attributes.normal.array, o);
    col.set(g.attributes.color.array, o);
    o += g.attributes.position.count * 3;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

/** Spostamento deterministico secondo la direzione (vertici coincidenti restano uniti: niente crepe). */
function bozza(x, y, z, seme, forza) {
  return 1 + forza * (Math.sin(x * 2.1 + seme) * Math.cos(z * 1.7 - seme * 0.7) * 0.6
    + Math.sin(y * 2.9 + seme * 1.3) * 0.4);
}

/**
 * Chioma (o masso): icosaedro deformato, scalato e spostato. Normali a metà tra la sfera (morbida) e la faccia
 * (un po' di sfaccettatura: si leggono le foglie). `scuro`/`chiaro`: colore sotto e sopra, `macchie` variazione.
 */
function lobo(r, dettaglio, { x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, forza = 0.18, seme = 1,
  scuro, chiaro, macchie = 0.12, morbido = 0.6, rnd }) {
  const geo = new THREE.IcosahedronGeometry(r, dettaglio);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v.set(p.getX(i), p.getY(i), p.getZ(i));
    const k = bozza(_v.x / r, _v.y / r, _v.z / r, seme, forza);
    p.setXYZ(i, _v.x * k * sx + x, _v.y * k * sy + y, _v.z * k * sz + z);
  }
  geo.computeVertexNormals();                          // per faccia (non indicizzata)
  const nf = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    _n.set((p.getX(i) - x) / sx, (p.getY(i) - y) / sy, (p.getZ(i) - z) / sz).normalize().multiplyScalar(morbido);
    _v.set(nf.getX(i), nf.getY(i), nf.getZ(i)).multiplyScalar(1 - morbido).add(_n).normalize();
    nf.setXYZ(i, _v.x, _v.y, _v.z);
  }
  const ca = new THREE.Color(scuro), cb = new THREE.Color(chiaro);
  let faccia = 0;
  return colora(geo, (c, px, py, pz, i) => {
    if (i % 3 === 0) faccia = 1 + (rnd() * 2 - 1) * macchie;   // un tono per faccia: foglie a ciuffi
    const t = Math.min(1, Math.max(0, ((py - y) / (r * sy) + 1) / 2));
    c.copy(ca).lerp(cb, t).multiplyScalar(faccia);
  });
}

/** Tronco o ramo: cilindro da (0,0,0) verso l'alto lungo h, inclinato e spostato; base sotto terra di `sotto`. */
function fusto(r0, r1, h, lati, colore, { x = 0, y = 0, z = 0, inclinaX = 0, inclinaZ = 0, sotto = 0.5, chiuso = false,
  segmentiY = 1, piede = null } = {}) {
  const geo = new THREE.CylinderGeometry(r1, r0, h + sotto, lati, segmentiY, !chiuso);
  if (piede && segmentiY > 1) {        // anelli addensati in basso, come `verso` in ramoCurvo
    const P = geo.attributes.position, H = h + sotto;
    for (let i = 0; i < P.count; i++) {
      const u = 0.5 - P.getY(i) / H;   // 0 in cima, 1 in fondo
      P.setY(i, (0.5 - (1 - (1 - u) ** 2.2)) * H);
    }
  }
  geo.translate(0, (h + sotto) / 2 - sotto, 0);
  if (piede) piedeTronco(geo, piede);
  geo.rotateX(inclinaX); geo.rotateZ(inclinaZ);
  geo.translate(x, y, z);
  const cs = new THREE.Color(colore), cc = cs.clone().multiplyScalar(0.7);
  return colora(geo, (c, px, py) => c.copy(cc).lerp(cs, Math.min(1, Math.max(0, (py - y) / 2))));
}

/** Cono (palco di conifera, foglie di canna), frastagliato sul bordo. */
function cono(r, h, lati, y, scuro, chiaro, { seme = 1, frastaglio = 0.15, x = 0, z = 0, inclinaX = 0, inclinaZ = 0, rnd } = {}) {
  const geo = new THREE.ConeGeometry(r, h, lati, 1, false);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vz = p.getZ(i);
    if (vx * vx + vz * vz > 1e-6) {
      const k = 1 + frastaglio * Math.sin(Math.atan2(vz, vx) * 3 + seme);
      p.setX(i, vx * k); p.setZ(i, vz * k);
    }
  }
  geo.translate(0, h / 2, 0);
  geo.rotateX(inclinaX); geo.rotateZ(inclinaZ);
  geo.translate(x, y, z);
  geo.computeVertexNormals();
  const ca = new THREE.Color(scuro), cb = new THREE.Color(chiaro);
  let faccia = 1;
  return colora(geo, (c, px, py, pz, i) => {
    if (i % 3 === 0) faccia = 1 + (rnd() * 2 - 1) * 0.1;
    c.copy(ca).lerp(cb, Math.min(1, Math.max(0, (py - y) / h))).multiplyScalar(faccia);
  });
}

/**
 * Chioma fatta di tanti ciuffi (icosaedri piccoli) sparsi su un ellissoide di centro (x, y, z) e semiassi a, b, c.
 * Le normali guardano fuori dall'intera chioma (luce sopra e dal lato del sole, ombra sotto e dentro), un po'
 * mescolate a quelle dei ciuffi: niente aspetto a palle sfaccettate. Dentro e sotto più scuro (ombra delle foglie).
 */
function chioma({ x = 0, y, z = 0, a, b, c = a, ciuffi, raggio, dettaglio = 1, scuro, chiaro, rnd, morbido = 0.75,
  pieno = 0.55, sotto = 0.35, schegge = 0, inviluppo = null, leggero = false, senzaSchegge = false }) {
  const parti = [];
  // Luce e colore secondo l'inviluppo dell'intera chioma (se dato): un albero fatto di gruppi di foglie si illumina
  // come una chioma sola, non come tante palle.
  const E = inviluppo || { x, y, z, a, b, c };
  const ca = new THREE.Color(scuro), cb = new THREE.Color(chiaro), tinta = new THREE.Color();
  for (let k = 0; k < ciuffi; k++) {
    // Direzione a caso; meno ciuffi sotto (la chioma è più piena in alto e ai lati).
    let dx, dy, dz, l;
    do { dx = rnd() * 2 - 1; dy = rnd() * 2 - 1; dz = rnd() * 2 - 1; l = dx * dx + dy * dy + dz * dz; } while (l > 1 || l < 0.01);
    l = Math.sqrt(l); dx /= l; dy /= l; dz /= l;
    if (dy < -0.4 && rnd() > sotto) dy = -dy * 0.5;
    const t = pieno + (1 - pieno) * rnd();
    const px = x + dx * a * t, py = y + dy * b * t, pz = z + dz * c * t;
    const r = raggio[0] + (raggio[1] - raggio[0]) * rnd();
    let geo;
    if (schegge || leggero) {
      // Ciuffo a schegge (richiesta dell'utente: niente «marshmallow di verde attaccati ai rami», senza arrivare alle
      // foglie singole): `schegge` tetraedri appiattiti orientati a caso dentro il ciuffo, contorno frastagliato.
      // Nucleo pieno (richiesta dell'utente: con le sole schegge «sembrano tutti alberi spogli»): un solido irregolare
      // dentro il ciuffo chiude la vista; le schegge intorno fanno il bordo frastagliato.
      // Forme miste (richiesta dell'utente: «un mix di forme»): nucleo a volte tondeggiante (icosaedro), a volte
      // spigoloso (ottaedro); schegge tetraedri o ottaedri.
      // (oltre i 18 m solo ottaedri: 8 triangoli invece di 20; la scelta a caso si fa comunque, stesse forme ai due livelli)
      // Un passo indietro verso il tondo (richiesta dell'utente: «buchi evidenti nelle chiome»): nucleo più grande,
      // icosaedro deformato (bozza), poche schegge più piccole che fanno solo da frangia («torna un po' alle rotondità,
      // sennò si va troppo verso le singole foglie»). Livello medio (`leggero`, migliaia di alberi): ottaedro, 8 triangoli.
      const tondo = rnd() < 0.55 && dettaglio;
      const nucleo = leggero ? new THREE.OctahedronGeometry(r * 0.95, 0) : new THREE.IcosahedronGeometry(r * (tondo ? 0.95 : 0.88), 0);
      { const pn = nucleo.attributes.position, sn = rnd() * 10, rn = r * 0.9;
        for (let i = 0; i < pn.count; i++) {
          _v.set(pn.getX(i), pn.getY(i), pn.getZ(i));
          const f = bozza(_v.x / rn, _v.y / rn, _v.z / rn, sn, 0.2);
          pn.setXYZ(i, _v.x * f, _v.y * f, _v.z * f);
        } }
      nucleo.scale(1, 0.82, 1);
      if (leggero) nucleo.rotateX((rnd() - 0.5) * 0.9);     // ottaedri storti: niente file di rombi uguali
      nucleo.rotateY(rnd() * 6.283);
      nucleo.translate(px, py, pz);
      nucleo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(nucleo.attributes.position.count * 3), 3));
      const pezzi = [nucleo];
      for (let j = 0; j < schegge; j++) {
        const g = rnd() < 0.6 ? new THREE.TetrahedronGeometry(r * (0.4 + 0.2 * rnd())) : new THREE.OctahedronGeometry(r * (0.3 + 0.15 * rnd()));
        g.scale(1, 0.6 + 0.25 * rnd(), 1);
        g.rotateX(rnd() * 6.283); g.rotateY(rnd() * 6.283); g.rotateZ(rnd() * 6.283);
        let qx, qy, qz, q2;
        do { qx = rnd() * 2 - 1; qy = rnd() * 2 - 1; qz = rnd() * 2 - 1; q2 = qx * qx + qy * qy + qz * qz; } while (q2 > 1);
        g.translate(px + qx * r * 0.8, py + qy * r * 0.6, pz + qz * r * 0.8);
        g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
        // `senzaSchegge`: stessi numeri a caso, stesso nucleo, schegge scartate (il livello lontano di una forma media).
        if (senzaSchegge) g.dispose(); else pezzi.push(g);
      }
      geo = unisci(pezzi);
    } else {
      geo = new THREE.IcosahedronGeometry(r, dettaglio);
      const p0 = geo.attributes.position, seme = rnd() * 10;
      for (let i = 0; i < p0.count; i++) {
        _v.set(p0.getX(i), p0.getY(i), p0.getZ(i));
        const f = bozza(_v.x / r, _v.y / r, _v.z / r, seme, 0.22);
        p0.setXYZ(i, _v.x * f + px, _v.y * f * 0.85 + py, _v.z * f + pz);
      }
    }
    const p = geo.attributes.position;
    geo.computeVertexNormals();
    const nf = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      _n.set((p.getX(i) - E.x) / (E.a * E.a), (p.getY(i) - E.y) / (E.b * E.b), (p.getZ(i) - E.z) / (E.c * E.c)).normalize().multiplyScalar(morbido);
      _v.set(nf.getX(i), nf.getY(i), nf.getZ(i)).multiplyScalar(1 - morbido).add(_n).normalize();
      nf.setXYZ(i, _v.x, _v.y, _v.z);
    }
    tinta.setRGB(1 + (rnd() - 0.5) * 0.16, 1 + (rnd() - 0.5) * 0.12, 1 + (rnd() - 0.5) * 0.16);
    parti.push(colora(geo, (col, qx, qy, qz) => {
      const ex = (qx - E.x) / E.a, ey = (qy - E.y) / E.b, ez = (qz - E.z) / E.c;
      const fuori = Math.min(1.15, Math.sqrt(ex * ex + ey * ey + ez * ez));   // 0 al centro, ~1 sulla superficie
      const alto = Math.min(1, Math.max(0, (ey + 1) / 2));
      col.copy(ca).lerp(cb, alto * 0.8 + 0.2 * fuori).multiplyScalar(0.62 + 0.38 * fuori).multiply(tinta);
    }));
  }
  return parti;
}

/** Palco di conifera: cono a 12 lati con il bordo che ricade a punte e normali morbide verso l'esterno. */
function palco(r, h, y, scuro, chiaro, rnd, { lati = 16, punte = 0.22, segmenti = 2 } = {}) {
  const geo = new THREE.ConeGeometry(r, h, lati, segmenti, true);
  const p = geo.attributes.position, seme = rnd() * 10;
  for (let i = 0; i < p.count; i++) {
    const vx = p.getX(i), vz = p.getZ(i), vy = p.getY(i);
    if (vx * vx + vz * vz > 1e-6) {
      const ang = Math.atan2(vz, vx);
      const k = 1 + punte * Math.sin(ang * lati / 2 + seme) * (vy < -h / 2 + 0.01 ? 1 : 0.4);
      p.setX(i, vx * k); p.setZ(i, vz * k);
      if (vy < -h / 2 + 0.01) p.setY(i, vy - 0.35 * h * (0.5 + 0.5 * Math.sin(ang * 3 + seme)) * 0.4);   // rami che ricadono
    }
  }
  geo.translate(0, h / 2 + y, 0);
  const g = geo.toNonIndexed();
  geo.dispose();
  g.computeVertexNormals();
  const q = g.attributes.position, nf = g.attributes.normal;
  for (let i = 0; i < q.count; i++) {
    _n.set(q.getX(i), r * 0.45, q.getZ(i)).normalize().multiplyScalar(0.7);
    _v.set(nf.getX(i), nf.getY(i), nf.getZ(i)).multiplyScalar(0.3).add(_n).normalize();
    nf.setXYZ(i, _v.x, _v.y, _v.z);
  }
  const ca = new THREE.Color(scuro), cb = new THREE.Color(chiaro);
  let faccia = 1;
  return colora(g, (c, px, py, pz, i) => {
    if (i % 3 === 0) faccia = 1 + (rnd() * 2 - 1) * 0.12;
    const fuori = Math.min(1, Math.hypot(px, pz) / r);
    c.copy(ca).lerp(cb, Math.min(1, Math.max(0, (py - y) / h)) * 0.6 + 0.4 * fuori).multiplyScalar(faccia);
  });
}

/** Rami principali che dal fusto salgono dentro la chioma. */
/** Ramo da (x0, y0, z0) a (x1, y1, z1): cilindro aperto che si assottiglia, orientato lungo il segmento. */
function ramoVerso(x0, y0, z0, x1, y1, z1, r0, r1, colore, lati = 5) {
  const v = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), L = v.length();
  const geo = new THREE.CylinderGeometry(r1, r0, L, lati, 1, true);
  geo.translate(0, L / 2, 0);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
  geo.translate(x0, y0, z0);
  const cs = new THREE.Color(colore), cc = cs.clone().multiplyScalar(0.75);
  return colora(geo, (c, px, py) => c.copy(cc).lerp(cs, Math.min(1, Math.max(0, (py - y0) / Math.max(0.5, y1 - y0)))));
}

/**
 * Ramo curvo (richiesta dell'utente: «rendi curvi tronco alto e rami, sennò resta l'effetto stuzzicadenti incastrati»):
 * tubo lungo una curva liscia (Catmull-Rom) per `punti`, raggio da r0 a r1, `seg` tratti; colore più scuro all'attacco.
 */
function ramoCurvo(punti, r0, r1, colore, lati = 5, seg = 3, verso = null) {
  const curva = new THREE.CatmullRomCurve3(punti.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  const geo = new THREE.TubeGeometry(curva, seg, 1, lati, false);
  const p = geo.attributes.position, c = new THREE.Vector3(), c0 = new THREE.Vector3();
  // `verso`: ridistribuisce gli anelli lungo la curva (gli stessi vertici, spostati su un altro punto). Serve al piede
  // del tronco, che ha bisogno di anelli fitti nel primo mezzo metro: con la distribuzione uniforme un fusto di 11 m
  // aveva un anello ogni 1,6 m e il rigonfiamento usciva per forza come un cono dritto.
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, t = verso ? verso(u) : u, r = r0 + (r1 - r0) * t;
    curva.getPointAt(u, c0);
    curva.getPointAt(t, c);
    for (let j = 0; j <= lati; j++) {
      const k = i * (lati + 1) + j;
      p.setXYZ(k, c.x + (p.getX(k) - c0.x) * r, c.y + (p.getY(k) - c0.y) * r, c.z + (p.getZ(k) - c0.z) * r);
    }
  }
  const y0 = punti[0][1], y1 = punti[punti.length - 1][1];
  const cs = new THREE.Color(colore), cc = cs.clone().multiplyScalar(0.75);
  return colora(geo, (col, px, py) => col.copy(cc).lerp(cs, Math.min(1, Math.max(0, (py - y0) / Math.max(0.5, y1 - y0)))));
}

/**
 * Piede del tronco (richieste dell'utente, con foto di querce e faggi: «la base finisce lineare come uno
 * stuzzicadenti»; «il tronco si deve allargare con molta più rapidità negli ultimi metri, almeno nelle specie che lo
 * prevedono, e allargarsi nel terreno iniziando le radici»; e infine «sembrano pezzi grafici aggiunti al tronco, non
 * si può fare direttamente il tronco che si modifica?»).
 * Per questo non è un pezzo a parte ma una **deformazione del tronco già costruito**: si spostano i suoi vertici in
 * orizzontale secondo la quota e l'angolo attorno all'asse, quindi è la stessa maglia, senza giunzioni né bordi.
 * Due cose sovrapposte: un *rigonfiamento* dolce negli ultimi `alta` m (fattore `gonfia` a terra, esponente `curva`:
 * quasi niente in alto, tutto nell'ultimo pezzo), che porta il grosso della forma, e `radici` *costole* strette
 * (esponente `strette`) che escono nell'ultima frazione `piede` dell'altezza allungandosi fino a `sporgenza` volte.
 * Le costole restano misurate: una versione con creste molto più marcate (sporgenza 3,4, 16 lati) è stata provata e
 * scartata dall'utente, «le basi degli alberi troppo segmentate».
 * Il tronco comincia sotto il terreno (`sotto` di `fusto`, P0 a −0,5 m in `ramificato`), così le costole nascono
 * interrate e affiorano salendo. Chi lo usa deve costruire il tronco con abbastanza segmenti in altezza e lati,
 * altrimenti il profilo diventa un cono e le creste si perdono fra un vertice e l'altro.
 */
function piedeTronco(geo, { alta = 1.1, gonfia = 1.7, curva = 2.8, radici = 5, sporgenza = 2.0, strette = 6,
  piede = 0.34, fase = 0 } = {}) {
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const t = Math.max(0, Math.min(1, 1 - Math.max(0, y) / alta));       // 1 a terra, 0 dove il piede finisce
    if (t <= 0) continue;
    const a = Math.atan2(z, x);
    const basso = Math.max(0, (t - (1 - piede)) / piede) ** 1.4;
    const cresta = Math.max(0, Math.cos(radici * a + fase)) ** strette;
    const minore = 0.5 + 0.5 * Math.sin(3 * a + fase * 1.7);
    const k = 1 + (gonfia - 1) * t ** curva + basso * ((sporgenza - 1) * cresta + 0.22 * minore);
    P.setX(i, x * k); P.setZ(i, z * k);
  }
  P.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Punto intermedio tra a e b spostato a caso di `k` volte la distanza (piega del ramo). */
function piega(a, b, f, k, rnd) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * k;
  return [a[0] + (b[0] - a[0]) * f + (rnd() - 0.5) * 2 * L, a[1] + (b[1] - a[1]) * f + (rnd() - 0.5) * L,
    a[2] + (b[2] - a[2]) * f + (rnd() - 0.5) * 2 * L];
}

/**
 * Albero ramificato (richiesta dell'utente: «rami e foglie mischiati in modo naturale anche più in basso, buchi di
 * foglie che fanno vedere i rami anche in alto; non un disegno da bambini»). Fusto fino a `fusto` m, poi una cima
 * (`cima`) che prosegue; `rami` rami principali che partono dal fusto tra `parte`[0] e `parte`[1] della sua altezza,
 * inclinati tra `inc` gradi dall'orizzontale, lunghi `lungo`; ognuno con 2 rametti. Le foglie sono ciuffetti lungo i rami
 * (a metà, verso la punta, sulle punte dei rametti) e lungo la cima: vuoti a tutte le altezze, rami visibili dentro.
 * Restituisce le parti da unire (il fusto a parte).
 */
function ramificato({ fusto: hF, cima, rami: nR, parte, inc, lungo, r0, colRamo, ciuffi, rCiuffo, raggio, dettaglio,
  scuro, chiaro, rnd, piatto = 1, rCima = r0 * 0.6, cime = 1, tronco = null, base = null }) {
  const parti = [];
  const inviluppo = { x: 0, y: hF + cima * 0.45, z: 0, a: lungo * 0.95, b: cima * 0.75 + 1, c: lungo * 0.95 };
  const foglie = (x, y, z, k = 1) => parti.push(...chioma({ x, y, z, a: rCiuffo * k * (0.8 + 0.4 * rnd()),
    b: rCiuffo * k * piatto * (0.65 + 0.3 * rnd()), c: rCiuffo * k * (0.8 + 0.4 * rnd()), ciuffi, raggio, dettaglio,
    scuro, chiaro, rnd, pieno: 0.3, sotto: 0.35, morbido: 0.7, schegge: dettaglio ? 4 : 1, inviluppo }));
  // Cima (richiesta dell'utente: «tronco dritto da base a cima che spunta come uno stuzzicadenti»): sopra il fusto il
  // tronco si divide in `cime` fusti storti che divergono (come quercia e castagno), ognuno in due tratti piegati, dal
  // raggio del fusto fino a pochi centimetri; la punta finisce dentro l'ultimo ciuffo, non spunta fuori.
  // Tronco curvo (se dato `tronco`: raggi alla base e in cima): asse un po' storto, i rami partono dall'asse.
  const sv = dettaglio ? 1 : 0;
  const P0 = [0, -0.5, 0], P1 = [(rnd() - 0.5) * 0.35, hF * 0.45, (rnd() - 0.5) * 0.35], P2 = [(rnd() - 0.5) * 0.45, hF, (rnd() - 0.5) * 0.45];
  if (!tronco) { P1[0] = P1[2] = P2[0] = P2[2] = 0; }
  const asse = (y) => { const t = Math.min(1, Math.max(0, y / hF)), [A, B, u] = t < 0.45 ? [P0, P1, t / 0.45] : [P1, P2, (t - 0.45) / 0.55];
    return [A[0] + (B[0] - A[0]) * u, A[2] + (B[2] - A[2]) * u]; };
  if (tronco) {
    // Con il piede il tronco ha più anelli e più lati, se no il rigonfiamento diventa un cono e le costole spariscono.
    const g = ramoCurvo([P0, P1, P2], tronco[0], tronco[1], colRamo, base ? 12 : 8, base ? 10 + 2 * sv : 3 + sv,
      base ? (u) => u ** 2.2 : null);
    parti.push(base ? piedeTronco(g, { ...base, fase: rnd() * 6.283, radici: (base.radici ?? 5) + (rnd() < 0.5 ? 0 : 1) }) : g);
  }
  const an0 = rnd() * Math.PI * 2;
  for (let c = 0; c < cime; c++) {
    const a = an0 + c * (Math.PI * 2 / cime) + (rnd() - 0.5) * 0.9;
    const dev = cime > 1 ? 0.3 + 0.3 * rnd() : 0.1 + 0.12 * rnd();       // scarto dalla verticale (rad)
    const L = cima * (c === 0 ? 0.92 : 0.72 + 0.2 * rnd()), rc = rCima * (cime > 1 ? 0.75 : 1);
    const mx = P2[0] + Math.cos(a) * Math.sin(dev) * L * 0.5, my = hF + Math.cos(dev) * L * 0.5, mz = P2[2] + Math.sin(a) * Math.sin(dev) * L * 0.5;
    const a2 = a + (rnd() - 0.5) * 1.4, d2 = dev * (0.4 + 0.6 * rnd());
    const ex = mx + Math.cos(a2) * Math.sin(d2) * L * 0.45, ey = my + Math.cos(d2) * L * 0.45, ez = mz + Math.sin(a2) * Math.sin(d2) * L * 0.45;
    const b0 = [P2[0], hF - 0.3, P2[2]], m = [mx, my, mz], e = [ex, ey, ez];
    parti.push(ramoCurvo([b0, piega(b0, m, 0.5, 0.12, rnd), m, piega(m, e, 0.5, 0.14, rnd), e], rc, 0.025, colRamo, 5, 4 + 2 * sv));
    // Foglie lungo tutta la cima, senza tratti nudi (richiesta dell'utente: ciuffi in punta «staccati» dal resto, sopra
    // un pezzo di ramo nudo): a metà del primo tratto, alla piega, a metà del secondo e sulla punta, che resta dentro
    // l'ultimo ciuffo (centro un po' sotto la punta, non sopra).
    foglie(P2[0] + (mx - P2[0]) * 0.55, hF + (my - hF) * 0.55, P2[2] + (mz - P2[2]) * 0.55, 0.95);
    foglie(mx, my, mz, 1.0);
    if (dettaglio) foglie((mx + ex) / 2, (my + ey) / 2, (mz + ez) / 2, 0.95);   // oltre i 18 m il buco non si vede
    foglie(ex, ey - rCiuffo * 0.25, ez, 0.9);                              // copre la punta
  }
  // Rami principali (richiesta dell'utente: «rami troppo fuori dal tronco, cadrebbero per gravità; direzioni e lunghezze
  // diverse»): direzioni irregolari (angolo aureo più caso), lunghezze molto diverse, due tratti con il secondo che
  // piega in su; rametti 1–3 con angoli e lunghezze diverse; ogni punta coperta di foglie.
  let an = rnd() * Math.PI * 2;
  for (let k = 0; k < nR; k++) {
    an += 2.39996 + (rnd() - 0.5) * 1.2;
    const y0 = hF * (parte[0] + (parte[1] - parte[0]) * ((k * 0.618 + rnd() * 0.35) % 1));
    const el = (inc[0] + (inc[1] - inc[0]) * rnd()) * Math.PI / 180, L = lungo * (0.55 + 0.55 * rnd());
    const ca = Math.cos(an), sa = Math.sin(an);
    // Primo tratto (60 %) e secondo che sale di 15–35° in più.
    const L1 = L * 0.6, L2 = L * 0.45, el2 = Math.min(1.45, el + (0.26 + 0.35 * rnd()));
    const mx = ca * Math.cos(el) * L1, my = y0 + Math.sin(el) * L1, mz = sa * Math.cos(el) * L1;
    const ex = mx + ca * Math.cos(el2) * L2, ey = my + Math.sin(el2) * L2, ez = mz + sa * Math.cos(el2) * L2;
    const rr = r0 * (0.32 + 0.12 * rnd()), [ax, az] = asse(y0);
    // Ramo curvo in un pezzo: parte dall'asse del tronco, s'inarca e risale; piccole pieghe a caso.
    const b0 = [ax, y0, az], m = [mx, my, mz], e = [ex, ey, ez];
    parti.push(ramoCurvo([b0, piega(b0, m, 0.5, 0.14, rnd), m, piega(m, e, 0.5, 0.16, rnd), e], rr, 0.02, colRamo, 4, 4 + 2 * sv));
    // Foglie lungo tutto il ramo (richiesta dell'utente: nel bosco «troppi buchi che fanno vedere i rami»): nel primo
    // tratto, alla piega e in punta; vuoti più piccoli.
    foglie(mx * 0.55, y0 + (my - y0) * 0.55 + 0.25, mz * 0.55, 0.75);
    foglie(mx, my + 0.2, mz, 0.9);
    foglie(ex, ey + 0.1, ez, 1.1);
    const nRam = 1 + Math.floor(rnd() * 3);
    for (let j = 0; j < nRam; j++) {
      const t = 0.3 + 0.6 * rnd(), seg = t < 0.6;
      const bx = seg ? mx * t / 0.6 : mx + (ex - mx) * (t - 0.6) / 0.4, by = seg ? y0 + (my - y0) * t / 0.6 : my + (ey - my) * (t - 0.6) / 0.4;
      const bz = seg ? mz * t / 0.6 : mz + (ez - mz) * (t - 0.6) / 0.4;
      const a2 = an + (rnd() < 0.5 ? -1 : 1) * (0.4 + 0.9 * rnd()), l2 = L * (0.2 + 0.35 * rnd());
      const e2 = (-0.15 + 0.85 * rnd());                       // da un po' in giù a molto in su
      const cx2 = bx + Math.cos(a2) * Math.cos(e2) * l2, cy2 = by + Math.sin(e2) * l2, cz2 = bz + Math.sin(a2) * Math.cos(e2) * l2;
      const q0 = [bx, by, bz], q1 = [cx2, cy2, cz2];
      parti.push(ramoCurvo([q0, piega(q0, q1, 0.5, 0.15, rnd), q1], rr * 0.35, 0.015, colRamo, 3, 2 + sv));
      foglie(cx2, cy2 + 0.1, cz2, 0.6 + 0.35 * rnd());
    }
  }
  return parti;
}

function rami(n, y0, lunghezza, colore, rnd) {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2 + rnd() * 0.8, inc = 0.55 + rnd() * 0.35;
    return fusto(0.08, 0.03, lunghezza * (0.8 + 0.4 * rnd()), 5, colore,
      { y: y0 + rnd() * 1.2, inclinaZ: Math.cos(a) * inc, inclinaX: Math.sin(a) * inc, sotto: 0 });
  });
}

/**
 * Roccia spigolosa: icosaedro tagliato da piani a caso (facce piane, spigoli vivi, come pietra spaccata), con un
 * piccolo scarto per vertice e grigi diversi per faccia; le facce rivolte in alto un po' più chiare (dilavate), qualche
 * macchia di lichene. Vertici coincidenti hanno lo stesso scarto: niente crepe.
 */
export function rocciaSpigolosa(r, rnd, { dettaglio = 1, tagli = 8, sx = 1, sy = 0.7, sz = 1, x = 0, y = 0, z = 0, profondita = [0.5, 0.85] } = {}) {
  const geo = new THREE.IcosahedronGeometry(r, dettaglio);
  const piani = Array.from({ length: tagli }, () => {
    let a, b, c, l;
    do { a = rnd() * 2 - 1; b = rnd() * 2 - 1; c = rnd() * 2 - 1; l = Math.hypot(a, b, c); } while (l < 0.2 || l > 1);
    return [a / l, b / l, c / l, r * (profondita[0] + (profondita[1] - profondita[0]) * rnd())];
  });
  const seme = Math.floor(rnd() * 1e6);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    for (const [a, b, c, d] of piani) {
      const e = vx * a + vy * b + vz * c - d;
      if (e > 0) { vx -= a * e; vy -= b * e; vz -= c * e; }
    }
    // Scarto deterministico dalla posizione (arrotondata): uguale per i vertici coincidenti.
    const h = ((Math.round(vx * 997) * 73856093) ^ (Math.round(vy * 991) * 19349663) ^ (Math.round(vz * 983) * 83492791) ^ seme) >>> 0;
    const k = 1 + 0.07 * (((h % 1000) / 1000) - 0.5);
    p.setXYZ(i, vx * k * sx + x, vy * k * sy + y, vz * k * sz + z);
  }
  geo.computeVertexNormals();
  const scuro = new THREE.Color(COL.roccia[0]), chiaro = new THREE.Color(COL.roccia[1]), lichene = new THREE.Color('#8a8a5a');
  const nf = geo.attributes.normal;
  let tono = 1, lic = 0;
  return colora(geo, (c, px, py, pz, i) => {
    if (i % 3 === 0) { tono = rnd(); lic = rnd() < 0.08 ? 0.35 : 0; }
    const su = Math.max(0, nf.getY(i));
    c.copy(scuro).lerp(chiaro, 0.25 + 0.45 * tono + 0.3 * su).lerp(lichene, lic * su);
    c.multiplyScalar(0.55 + 0.45 * Math.min(1, Math.max(0, (py - y + 0.15 * r) / (0.5 * r))));   // base scura (contatto)
  });
}

/** Rumore a valori 3D liscio (reticolo con hash, interpolazione smoothstep), 0–1; deterministico per posizione. */
function rumore3(x, y, z, seme) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
  const h = (a, b, c) => ((((a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ seme) >>> 0) % 10007) / 10006;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}

/**
 * Roccia ricca (richiesta dell'utente, 12/12/2026: i massi avevano poche facce grandi e piatte): icosaedro più
 * suddiviso, rumore sui vertici (due ottave: gobbe e scaglie), qualche faccia piana di frattura (piani che tagliano),
 * base spianata sotto il suolo; colore per faccia con toni diversi, licheni a chiazze sulle facce in alto e macchie scure
 * d'umido in basso. Stesse opzioni di rocciaSpigolosa, più `rumore` (ampiezza, quota del raggio).
 */
export function rocciaRicca(r, rnd, { dettaglio = 2, tagli = 6, sx = 1, sy = 0.7, sz = 1, x = 0, y = 0, z = 0, profondita = [0.6, 0.9], rumore = 0.13 } = {}) {
  const geo = new THREE.IcosahedronGeometry(r, dettaglio);
  const seme = Math.floor(rnd() * 1e6);
  const piani = Array.from({ length: tagli }, () => {
    let a, b, c, l;
    do { a = rnd() * 2 - 1; b = rnd() * 2 - 1; c = rnd() * 2 - 1; l = Math.hypot(a, b, c); } while (l < 0.2 || l > 1);
    return [a / l, b / l, c / l, r * (profondita[0] + (profondita[1] - profondita[0]) * rnd())];
  });
  const p = geo.attributes.position, k1 = 1.4 / r, k2 = 3.6 / r;
  for (let i = 0; i < p.count; i++) {
    let vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    // Rumore radiale: liscio per posizione, quindi i vertici coincidenti restano insieme.
    const n = (rumore3(vx * k1, vy * k1, vz * k1, seme) - 0.5) * 2 * rumore + (rumore3(vx * k2, vy * k2, vz * k2, seme ^ 0x5bd1) - 0.5) * rumore * 0.6;
    vx *= 1 + n; vy *= 1 + n; vz *= 1 + n;
    for (const [a, b, c, d] of piani) {                // facce di frattura
      const e = vx * a + vy * b + vz * c - d;
      if (e > 0) { vx -= a * e; vy -= b * e; vz -= c * e; }
    }
    vy = Math.max(vy, -0.42 * r);                      // base spianata (sotto il suolo)
    p.setXYZ(i, vx * sx + x, vy * sy + y, vz * sz + z);
  }
  geo.computeVertexNormals();
  const scuro = new THREE.Color(COL.roccia[0]), chiaro = new THREE.Color(COL.roccia[1]);
  const lichene = new THREE.Color('#9a9a58'), licheneGiallo = new THREE.Color('#a8964a'), umido = new THREE.Color('#3e3f3a');
  const nf = geo.attributes.normal;
  let tono = 1, lic = 0, mac = 0;
  return colora(geo, (c, px, py, pz, i) => {
    if (i % 3 === 0) {                                // per faccia: centro del triangolo
      const cx = (px + p.getX(i + 1) + p.getX(i + 2)) / 3, cy = (py + p.getY(i + 1) + p.getY(i + 2)) / 3, cz = (pz + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const k = 2.2 / r, su = Math.max(0, nf.getY(i));
      tono = 0.5 * rnd() + 0.5 * rumore3(cx * k, cy * k, cz * k, seme ^ 0x2f1);
      const nl = rumore3(cx * k * 1.5, cy * k * 1.5, cz * k * 1.5, seme ^ 0x77);
      lic = nl > 0.62 && su > 0.25 ? Math.min(1, (nl - 0.62) * 4) * (0.5 + 0.5 * su) : 0;
      mac = rumore3(cx * k, cy * k, cz * k, seme ^ 0x1234) > 0.7 ? 0.35 : 0;
    }
    c.copy(scuro).lerp(chiaro, 0.2 + 0.55 * tono + 0.25 * Math.max(0, nf.getY(i)));
    if (mac) c.lerp(umido, mac);
    if (lic) c.lerp((seme & 1) ? lichene : licheneGiallo, 0.65 * lic);
    c.multiplyScalar(0.55 + 0.45 * Math.min(1, Math.max(0, (py - y + 0.15 * r) / (0.5 * r))));   // base scura (contatto)
  });
}

// Colori (tarati sulla luce 3D, in tono con il terreno di terrain.js).
// Corteccia (richiesta dell'utente: nel bosco a Prima «non distinguo i tronchi dal terreno»): era #4f3d2c, lo stesso
// bruno della lettiera, e con poca luce i due valori coincidevano. Ora più chiara e più grigia, così il tronco stacca
// per valore e non solo per tinta; le cortecce già chiare (faggio, albero secco, betulla) restano come erano.
const COL = {
  corteccia: '#6e5c47', cortecciaChiara: '#7d7468', cortecciaPino: '#7d5a42', cortecciaBetulla: '#8f8a80',
  foglia: ['#24431a', '#6a9440'], fogliaFaggio: ['#2c4d1c', '#7da24a'], fogliaRiva: ['#38592a', '#93ad62'],
  fogliaPino: ['#2e4a26', '#76904a'], ago: ['#15301f', '#3f6e45'], cespuglio: ['#2a4a1e', '#6a9040'],
  mugo: ['#1c3222', '#4a6a4a'], sterpo: '#8a7448', canna: ['#5f7a34', '#c4b46a'], roccia: ['#56565a', '#b2b0aa'],
  erba: ['#3f5a22', '#b8c070'], felce: ['#24461c', '#5f8f36'],
};

/** Ciuffo d'erba: fili piegati (due triangoli ciascuno), alla base scuri, in punta chiari. Il colore vero è per istanza. */
export function ciuffoErba(rnd, fili = 14) {
  const pos = [], col = [];
  const ca = new THREE.Color(0.62, 0.66, 0.6), cb = new THREE.Color(1.12, 1.12, 1.0);
  for (let k = 0; k < fili; k++) {
    const a = rnd() * Math.PI * 2, d = rnd() * 0.16, h = 0.18 + rnd() * 0.24, w = 0.02 + rnd() * 0.015;
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const ox = Math.cos(a) * (0.08 + rnd() * 0.12), oz = Math.sin(a) * (0.08 + rnd() * 0.12);   // piega verso fuori
    const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    const m = [bx + ox * 0.35, h * 0.55, bz + oz * 0.35], t = [bx + ox, h, bz + oz];
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, m[0] + px * 0.6, m[1], m[2] + pz * 0.6);
    pos.push(bx - px, 0, bz - pz, m[0] + px * 0.6, m[1], m[2] + pz * 0.6, m[0] - px * 0.6, m[1], m[2] - pz * 0.6);
    pos.push(m[0] - px * 0.6, m[1], m[2] - pz * 0.6, m[0] + px * 0.6, m[1], m[2] + pz * 0.6, ...t);
    for (const yy of [0, 0, 0.55, 0, 0.55, 0.55, 0.55, 0.55, 1]) { _c.copy(ca).lerp(cb, yy); col.push(_c.r, _c.g, _c.b); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const nf = geo.attributes.normal;                  // l'erba prende luce come il prato: normali verso l'alto
  for (let i = 0; i < nf.count; i++) nf.setXYZ(i, nf.getX(i) * 0.3, 1, nf.getZ(i) * 0.3);
  geo.normalizeNormals();
  return geo;
}

/** Felce: fronde ad arco (strisce che si assottigliano) attorno al centro. */
export function felce(rnd, fronde = 7) {
  const pos = [], col = [];
  const ca = new THREE.Color(COL.felce[0]), cb = new THREE.Color(COL.felce[1]);
  const S = 5;
  for (let k = 0; k < fronde; k++) {
    const a = (k / fronde) * Math.PI * 2 + rnd() * 0.5, L = 0.7 + rnd() * 0.5, alto = 0.45 + rnd() * 0.25;
    const ux = Math.cos(a), uz = Math.sin(a), px = -uz, pz = ux;
    const punto = (t) => [ux * L * t, alto * Math.sin(Math.PI * t * 0.85), uz * L * t];
    for (let s = 0; s < S; s++) {
      const t0 = s / S, t1 = (s + 1) / S, w0 = 0.16 * (1 - t0 * 0.9), w1 = 0.16 * (1 - t1 * 0.9);
      const p0 = punto(t0), p1 = punto(t1);
      const A = [p0[0] - px * w0, p0[1], p0[2] - pz * w0], B = [p0[0] + px * w0, p0[1], p0[2] + pz * w0];
      const C = [p1[0] - px * w1, p1[1], p1[2] - pz * w1], D = [p1[0] + px * w1, p1[1], p1[2] + pz * w1];
      pos.push(...A, ...B, ...D, ...A, ...D, ...C);
      for (const t of [t0, t0, t1, t0, t1, t1]) { _c.copy(ca).lerp(cb, 0.3 + 0.7 * t); col.push(_c.r, _c.g, _c.b); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const nf = geo.attributes.normal;
  for (let i = 0; i < nf.count; i++) nf.setXYZ(i, nf.getX(i) * 0.4, Math.abs(nf.getY(i)) + 0.6, nf.getZ(i) * 0.4);
  geo.normalizeNormals();
  return geo;
}

/**
 * Geometrie per tipo: un array di livelli { fino (m), varianti: [geo…], piatto (sfaccettato) }. Le varianti danno
 * forme diverse da vicino (ognuna una chiamata di disegno); in più ogni istanza ha scala e proporzioni sue.
 */
/**
 * Modelli condivisi tra i blocchi (passo 9 di M7: ~200 ms a ogni cambio di blocco per rifare geometrie sempre uguali):
 * si costruiscono una volta. Le geometrie hanno `userData.condivisa`: chi libera un blocco non deve chiamarne
 * dispose() (se lo fa, Three.js le ricarica sulla scheda al primo uso: funziona, ma costa).
 */
let _modelli = null;
/**
 * Ogni istanza sceglie la variante una volta sola (`varia`, 0–1) e la ritrova a ogni livello con
 * `floor(varia · numero di varianti del livello)`: perché sia sempre la stessa pianta, ogni livello di un tipo deve
 * avere tante varianti quante il livello vicino, oppure una sola, condivisa da tutte (allora la forma è più povera ma
 * non cambia identità). Con numeri diversi (prima: 3 latifoglie vicine, 2 forme medie) un castagno diventava un'altra
 * pianta avvicinandosi: è il difetto segnalato dall'utente. Questo controllo impedisce che torni.
 */
function controllaVarianti(M) {
  for (const [nome, livelli] of Object.entries(M)) {
    if (nome === 'sorgentiSagome' || !Array.isArray(livelli)) continue;
    const n = livelli[0].varianti?.length || 1;
    for (const L of livelli) {
      const k = (L.varianti || L.sagoma || []).length;
      if (k !== n && k !== 1) {
        console.error(`vegetazione: ${nome}, livello fino a ${L.fino} m ha ${k} varianti invece di ${n} o 1: `
          + 'l\'oggetto cambia forma con la distanza');
      }
    }
  }
}
function modelliCondivisi() {
  if (_modelli) return _modelli;
  _modelli = creaModelli();
  controllaVarianti(_modelli);
  for (const [k, v] of Object.entries(_modelli)) {
    if (k === 'sorgentiSagome') continue;
    for (const L of v) for (const g of L.varianti || []) g.userData.condivisa = true;
  }
  for (const g of _modelli.sorgentiSagome) g.userData.condivisa = true;
  return _modelli;
}
/** Atlante delle sagome per renderer, anch'esso fatto una volta (la texture è condivisa: non va liberata). */
const _atlanti = new WeakMap();
function atlanteCondiviso(renderer, sorgenti) {
  let a = _atlanti.get(renderer);
  if (!a) { a = creaAtlante(renderer, sorgenti); a.texture.userData.condivisa = true; _atlanti.set(renderer, a); }
  return a;
}

function creaModelli() {
  const rnd = casuale(20261119);
  const M = {};
  const F = COL.foglia, FF = COL.fogliaFaggio;

  // Tronchi (richiesta dell'utente, ribadita: «troppo grossi almeno alla base, sproporzionati rispetto all'altezza»):
  // prima la quercia aveva raggio di base 0,46 m, cioè 92 cm di diametro per 10–11 m d'altezza, rapporto ~1:12; un
  // albero di quell'altezza in un bosco fitto sta sui 25–45 cm di diametro. Ora base 0,19–0,24 m di raggio, rami
  // principali ~0,6 della base (prima erano più grossi del tronco: quercia r0 0,5 contro tronco 0,46). Scalato tutto:
  // specie vicine, livelli medi (`latMedio`, `abeteMedio`, pino, pioppo, albero secco) e raggi di collisione.
  // Latifoglie: quercia (larga e bassa), faggio (ovale e alto), castagno (irregolare, a due masse).
  // `det`: dettaglio dei ciuffi (1 = 80 triangoli, 0 = 20). Ogni specie ha il suo generatore: i due livelli vicini
  // hanno la stessa forma (stessi ciuffi negli stessi punti), cambia solo quanto sono sfaccettati.
  // Alberi ramificati: foglie lungo i rami a tutte le altezze, vuoti e rami visibili (≈ 30–34 ciuffi come prima).
  const quercia = (det) => { const r = casuale(311); return unisci([
    ...ramificato({ fusto: 4.2, cima: 4.6, rami: 4, cime: 3, parte: [0.55, 1.0], inc: [32, 62], lungo: 3.2, r0: 0.15, rCima: 0.13, tronco: [0.24, 0.15], base: { alta: 1.9, gonfia: 2.0, curva: 3.2, radici: 5, sporgenza: 2.3 },
      colRamo: COL.corteccia, ciuffi: 2, rCiuffo: 1.4, raggio: [0.52, 0.85], dettaglio: det, scuro: F[0], chiaro: F[1], rnd: r, piatto: 0.85 }),
  ]); };
  const faggio = (det) => { const r = casuale(312); return unisci([
    ...ramificato({ fusto: 4.6, cima: 5.2, rami: 4, cime: 3, parte: [0.5, 1.0], inc: [40, 68], lungo: 2.7, r0: 0.13, rCima: 0.11, tronco: [0.20, 0.13], base: { alta: 1.5, gonfia: 1.6, curva: 3.4, radici: 4, sporgenza: 1.6 },
      colRamo: COL.cortecciaChiara, ciuffi: 2, rCiuffo: 1.3, raggio: [0.5, 0.8], dettaglio: det, scuro: FF[0], chiaro: FF[1], rnd: r }),
  ]); };
  const castagno = (det) => { const r = casuale(313); return unisci([
    ...ramificato({ fusto: 3.8, cima: 4.8, rami: 4, cime: 3, parte: [0.45, 1.0], inc: [35, 68], lungo: 3.0, r0: 0.14, rCima: 0.12, tronco: [0.22, 0.14], base: { alta: 1.8, gonfia: 1.95, curva: 3.2, radici: 6, sporgenza: 2.2 },
      colRamo: COL.corteccia, ciuffi: 2, rCiuffo: 1.35, raggio: [0.52, 0.82], dettaglio: det, scuro: F[0], chiaro: F[1], rnd: r }),
  ]); };
  // Livelli (prestazioni, dopo la misura dell'utente: 28–30 FPS nel bosco; «meno definizione a centinaia di metri a
  // favore del realismo entro i 50 m»): vicino fino a 60 m, più ricco; medio fino a 300 m
  // con 3 ciuffi semplici (~70 triangoli); lontano un ciuffo solo e un fusto a 3 lati (~26).
  // Chioma alla stessa altezza e larghezza di quella vicina (richiesta dell'utente: oltre i 50 m «pali con ciuffi di
  // cespuglio in cima»: le 3 masse staccate stavano 3–6 m più su della chioma vicina, verde misurato 2,3–9,5 m contro
  // 5,8–13,8). Sette ciuffi a ottaedro che si toccano (8 triangoli l'uno): ~64 triangoli come prima.
  // Una forma media per specie (richiesta dell'utente: «da una certa distanza vedo una forma, poi avvicinandomi si
  // stravolge del tutto e rende incoerente quello che vedo»): misure e colori presi da quella vicina, così un castagno
  // resta un castagno e perde solo definizione.
  const latMedio = (a, b, y, cor, fog) => unisci([
    fusto(0.22, 0.04, y + b * 0.3, 4, cor),              // si assottiglia dentro la chioma, niente moncone in vista
    ...chioma({ y, a, b, ciuffi: 7, raggio: [1.55, 1.95], dettaglio: 0, scuro: fog[0], chiaro: fog[1], rnd, pieno: 0.2, sotto: 0.6,
      morbido: 0.7, leggero: true }),
  ]);
  M.latifoglia = [
    // Misura nel bosco fitto (UHD 730): ~135 latifoglie entro 60 m da ~2450 triangoli valevano gran parte dei 6 ms
    // della vegetazione. Ciuffi pieni entro 25 m; da 25 a 60 m stessa chioma a ciuffi semplici (~650 triangoli).
    // Alberi ramificati (~46 ciuffi in gruppi da 2): pieni entro 18 m, ciuffi semplici fino a 50 m (stessa forma).
    { fino: 18, varianti: [quercia(1), faggio(1), castagno(1)] },
    // Prima fino a 50 m: 119 piante nel bosco fitto valevano 215 mila triangoli, un terzo di tutta la vegetazione.
    // A 35 m l'albero sullo schermo è già un terzo di quello vicino e il livello medio regge (misura dell'utente:
    // «veg. resto» 4,6 ms su un budget di 6,5 per tutta la vegetazione).
    { fino: 35, varianti: [quercia(0), faggio(0), castagno(0)] },
    // Medio fino a 200 m (prima 300; misura nel bosco fitto dopo la Carta rigenerata: vegetazione 7,2 ms contro 6,5 di
    // budget, ~4400 latifoglie medie per ~300 000 triangoli); oltre, sagome.
    // Una forma media e una sagoma per specie, nello stesso ordine delle varianti vicine (quercia, faggio, castagno):
    // l'istanza sceglie la specie una volta sola e la tiene a tutte le distanze.
    { fino: 200, varianti: [latMedio(2.4, 2.9, 5.7, COL.corteccia, F), latMedio(1.5, 3.6, 6.2, COL.cortecciaChiara, FF),
      latMedio(2.5, 2.9, 4.9, COL.corteccia, F)] },
    { fino: Infinity, sagoma: SAGOME_LATIFOGLIA },
  ];

  // Conifere: abete (largo, a palchi) e abete slanciato.
  const abete = (palchi, largo, alto) => unisci([
    fusto(0.18, 0.06, alto, 12, COL.corteccia, { segmentiY: 7,
      piede: { alta: 1.4, gonfia: 1.5, curva: 3.2, radici: 4, sporgenza: 1.6, fase: rnd() * 6.283 } }),
    ...Array.from({ length: palchi }, (_, k) => {
      const t = k / palchi, r = largo * (1 - t * 0.85), h = (alto / palchi) * 1.9;
      return palco(r, h, 1.6 + t * (alto - 2.2), COL.ago[0], COL.ago[1], rnd);
    }),
  ]);
  // Media: due palchi con le misure del vicino (stessa larghezza e stessa cima), una forma per variante.
  const abeteMedio = (largo, alto) => unisci([
    fusto(0.17, 0.08, alto * 0.22, 3, COL.corteccia),
    palco(largo, alto * 0.55, 1.4, COL.ago[0], COL.ago[1], rnd, { lati: 6, segmenti: 1, punte: 0.15 }),
    palco(largo * 0.56, alto * 0.6, alto * 0.47, COL.ago[0], COL.ago[1], rnd, { lati: 6, segmenti: 1, punte: 0.15 }),
  ]);
  M.conifera = [
    { fino: 60, varianti: [abete(8, 3.2, 14), abete(10, 2.3, 17)] },
    { fino: 300, varianti: [abeteMedio(3.2, 14), abeteMedio(2.3, 17)] },
    { fino: Infinity, sagoma: SAGOME_CONIFERA },
  ];

  // Pino domestico (richiesta dell'utente: «pali con ciuffi di cespuglio in cima»; prima un fusto dritto di 9 m e 3–18
  // ciuffi stretti sopra): fusto storto che a metà altezza si apre in 2–3 branche divergenti, ombrello largo e piatto
  // fatto di un gruppo di ciuffi in cima a ogni branca più uno al centro; verde da ~6 m in su invece che da ~8,6.
  const P = COL.fogliaPino;
  const pinoDomestico = (seme, det) => {
    const r = casuale(seme), parti = [], hF = 4.6 + 1.2 * r();
    const P0 = [0, -0.5, 0], P2 = [(r() - 0.5) * 1.4, hF, (r() - 0.5) * 1.4], P1 = piega(P0, P2, 0.5, 0.08, r);
    parti.push(det
      ? piedeTronco(ramoCurvo([P0, P1, P2], 0.22, 0.14, COL.cortecciaPino, 12, 11, (u) => u ** 2.2),
        { alta: 1.5, gonfia: 1.65, curva: 3.2, radici: 5, sporgenza: 1.8, fase: r() * 6.283 })
      : ramoCurvo([P0, P1, P2], 0.22, 0.13, COL.cortecciaPino, 4, 2));
    const nB = 2 + (r() < 0.6 ? 1 : 0), cime = [], a0 = r() * 6.283;
    for (let k = 0; k < nB; k++) {
      const a = a0 + k * 6.283 / nB + (r() - 0.5) * 0.8, d = 1.7 + 1.1 * r();
      const e = [P2[0] + Math.cos(a) * d, hF + 2.4 + 0.9 * r(), P2[2] + Math.sin(a) * d];
      const b0 = [P2[0], hF - 0.4, P2[2]];
      parti.push(det ? ramoCurvo([b0, piega(b0, e, 0.5, 0.12, r), e], 0.13, 0.04, COL.cortecciaPino, 5, 4)
        : ramoCurvo([b0, e], 0.13, 0.04, COL.cortecciaPino, 4, 1));
      cime.push(e);
    }
    const cx = cime.reduce((t, e) => t + e[0], 0) / nB, cz = cime.reduce((t, e) => t + e[2], 0) / nB;
    const cy = Math.max(...cime.map((e) => e[1])) + 0.5;
    const inviluppo = { x: cx, y: cy, z: cz, a: 4.6, b: 1.5, c: 4.6 };
    const gruppo = (x, y, z, a) => parti.push(...chioma({ x, y, z, a, b: a * 0.42, c: a * (0.85 + 0.3 * r()), ciuffi: det ? 8 : 2,
      raggio: det ? [0.75, 1.1] : [1.5, 1.9], dettaglio: det, scuro: P[0], chiaro: P[1], rnd: r, pieno: 0.35, sotto: 0.15,
      morbido: 0.75, schegge: det ? 2 : 0, leggero: !det, inviluppo }));
    for (const e of cime) gruppo(e[0] + (e[0] - cx) * 0.25, e[1] + 0.55, e[2] + (e[2] - cz) * 0.25, 2.1 + 0.4 * r());
    gruppo(cx, cy + 0.35, cz, 2.3);
    return unisci(parti);
  };
  M.pino = [
    { fino: 60, varianti: [pinoDomestico(411, 1), pinoDomestico(412, 1)] },
    { fino: 300, varianti: [pinoDomestico(411, 0), pinoDomestico(412, 0)] },
    { fino: Infinity, sagoma: [SAGOME.pino] },
  ];

  // Albero di riva (pioppo): colonna alta e stretta, verde più chiaro, corteccia chiara.
  const R = COL.fogliaRiva;
  M.riva = [
    { fino: 60, varianti: [unisci([
      // (richiesta dell'utente: «pali con ciuffi in cima»: prima una cima nuda di ~9 m con tre ciuffi; ora cima corta e
      // più rami ripidi lungo il fusto, colonna di foglie da ~3 m in su)
      ...ramificato({ fusto: 4.6, cima: 3.0, rami: 8, parte: [0.3, 1.0], inc: [58, 78], lungo: 2.0, r0: 0.12, rCima: 0.09, tronco: [0.19, 0.11], base: { alta: 1.1, gonfia: 1.45, curva: 3.4, radici: 4, sporgenza: 1.5 },
        colRamo: COL.cortecciaBetulla, ciuffi: 2, rCiuffo: 1.05, raggio: [0.45, 0.7], dettaglio: 1, scuro: R[0], chiaro: R[1], rnd })])] },
    { fino: 300, varianti: [unisci([fusto(0.19, 0.03, 8, 4, COL.cortecciaBetulla),
      ...chioma({ y: 5.8, a: 1.8, b: 3.4, ciuffi: 10, raggio: [1.05, 1.35], dettaglio: 0, scuro: R[0], chiaro: R[1], rnd, pieno: 0.2,
        sotto: 0.6, morbido: 0.7, leggero: true })])] },
    { fino: Infinity, sagoma: [SAGOME.riva] },
  ];

  // Albero secco: fusto e rami spogli.
  M.secco = [
    { fino: 60, varianti: [unisci([fusto(0.18, 0.06, 7.5, 12, COL.cortecciaChiara, { segmentiY: 6,
      piede: { alta: 1.2, gonfia: 1.45, curva: 3.3, radici: 4, sporgenza: 1.5, fase: rnd() * 6.283 } }),
      ...rami(6, 2.8, 3.0, COL.cortecciaChiara, rnd)])] },
    { fino: 300, varianti: [unisci([fusto(0.18, 0.07, 7, 4, COL.cortecciaChiara), ...rami(2, 3.5, 2.8, COL.cortecciaChiara, rnd)])] },
    { fino: Infinity, sagoma: [SAGOME.secco] },
  ];

  // Cespugli: ciuffi su una cupola bassa (due forme da vicino).
  const C = COL.cespuglio, MG = COL.mugo;
  // Siepi (richiesta dell'utente: «senza collegamento con il terreno, si vedono sospese»): ciuffi su un ellissoide
  // che scende sotto il terreno, fitti in basso; i tratti a passo 1,7 m si toccano.
  const siepe = (det, ciuffi) => unisci(chioma({ y: 0.85, a: 1.05, b: 1.2, c: 0.85, ciuffi, raggio: [0.5, 0.75],
    dettaglio: det, scuro: C[0], chiaro: C[1], rnd, sotto: 0.9, pieno: 0.4, morbido: 0.8 }));
  M.siepe = [
    { fino: 40, varianti: [siepe(1, 7), siepe(1, 7)] },
    { fino: 180, varianti: [siepe(0, 5)] },
  ];
  // Cespugli (richiesta dell'utente: «pezzi vuoti, fatti da più elementi, non un blocco unico come un masso»):
  // 3–5 ciuffi distinti su rametti dalla base, con spazi in mezzo.
  const cesp = (n, larg, alt, ciuffi, det, g = rnd, nudo = false) => {
    const parti = [];
    for (let k = 0; k < n; k++) {
      // Ciuffi bassi: il più basso tocca terra, gli altri a altezze diverse; nessuno sospeso sopra un gambo. Ciuffi
      // ravvicinati e uno al centro (richiesta dell'utente: «sembrano mezzi spogli»): vuoti piccoli, non trasparenze.
      const an = (k / n) * Math.PI * 2 + g() * 1.2, d = k === 1 ? 0 : larg * (0.15 + 0.45 * g()), r = 0.3 + 0.18 * g();
      const h = Math.max(r * 0.55, alt * (k === 0 ? 0.15 : 0.2 + 0.5 * g()));
      const x = Math.cos(an) * d, z = Math.sin(an) * d;
      parti.push(...chioma({ x, y: h, z, a: r, b: r * (0.7 + 0.3 * g()), ciuffi, raggio: [0.3, 0.46], dettaglio: det,
        scuro: C[0], chiaro: C[1], rnd: g, sotto: 0.3, pieno: 0.3, morbido: 0.6, schegge: det ? 6 : 2, senzaSchegge: nudo,
        inviluppo: { x: 0, y: alt * 0.5, z: 0, a: larg + 0.3, b: alt * 0.7 + 0.2, c: larg + 0.3 } }));
      if (det) parti.push(ramoVerso(0, 0, 0, x * 0.85, h - r * 0.5, z * 0.85, 0.035, 0.015, COL.corteccia, 3));
    }
    return unisci(parti);
  };
  // Oltre 60 m (PRESTAZIONI.md, «Cespuglio medio lontano»): lo stesso cespuglio medio senza le schegge del bordo, che a quella distanza
  // non arrivano a un pixel. Stessi numeri a caso (registrati e riletti): ciuffi negli stessi posti, nessun salto.
  const cespMedio = (n, larg, alt) => {
    const valori = [], g = () => { const v = rnd(); valori.push(v); return v; };
    const medio = cesp(n, larg, alt, 1, 0, g);
    let i = 0;
    return [medio, cesp(n, larg, alt, 1, 0, () => valori[i++], true)];
  };
  const vicini = [cesp(6, 0.9, 0.9, 2, 1), cesp(5, 0.75, 1.0, 2, 1)];
  const [cm1, cl1] = cespMedio(4, 0.9, 0.9), [cm2, cl2] = cespMedio(4, 0.75, 1.0);
  M.cespuglio = [
    { fino: 35, varianti: vicini },
    { fino: 60, varianti: [cm1, cm2] },
    { fino: 160, varianti: [cl1, cl2] },
  ];
  M['arbusto alto'] = [
    { fino: 35, varianti: [unisci(chioma({ y: 0.35, a: 1.4, b: 0.45, ciuffi: 8, raggio: [0.4, 0.6], scuro: MG[0], chiaro: MG[1], rnd, sotto: 0, pieno: 0.3 }))] },
    { fino: 160, varianti: [unisci(chioma({ y: 0.35, a: 1.3, b: 0.45, ciuffi: 3, raggio: [0.5, 0.7], dettaglio: 0, scuro: MG[0], chiaro: MG[1], rnd, sotto: 0, morbido: 0.85 }))] },
  ];

  // Sterpo: ramaglie secche a raggiera.
  M.sterpo = [{ fino: 130, varianti: [unisci(Array.from({ length: 7 }, (_, k) =>
    fusto(0.04, 0.01, 0.9 + 0.3 * (k % 3), 3, COL.sterpo, { inclinaZ: 0.6 * Math.cos(k * 0.9), inclinaX: 0.6 * Math.sin(k * 0.9), sotto: 0.1 })))] }];

  // Canne: ciuffo di steli sottili con la punta chiara.
  M.canne = [{ fino: 110, varianti: [unisci(Array.from({ length: 11 }, (_, k) => {
    const a = k * 2.4, d = 0.15 + 0.25 * ((k * 7) % 5) / 5;
    return cono(0.035, 1.6 + 0.6 * ((k * 3) % 4) / 4, 3, 0, COL.canna[0], COL.canna[1],
      { x: d * Math.cos(a), z: d * Math.sin(a), inclinaX: 0.12 * Math.sin(a), inclinaZ: 0.12 * Math.cos(a), frastaglio: 0, rnd });
  }))] }];

  // Rocce spigolose (richiesta dell'utente): più forme, proporzioni per istanza, grigi diversi. Sasso, masso (anche
  // enorme, nelle frane), affioramento largo e basso fatto di lastre.
  const R1 = (r, o) => rocciaSpigolosa(r, rnd, o);
  // Sassi e massi ricchi (richiesta dell'utente, 12/12/2026): vicino forma suddivisa con rumore, fratture e licheni;
  // lontano la forma semplice. Stesse chiamate di prima: sasso 2 varianti vicine + 1 lontana condivisa (prima 3 in un
  // livello), masso 3 + 3 (regola delle varianti: tante quante il livello vicino, o una sola).
  // Le rocce ricche hanno un generatore loro; le forme di prima si costruiscono lo stesso (e si buttano) perché `rnd`
  // avanzi come prima: le geometrie che seguono (affioramenti, rupi, guglie, tronchi…) restano identiche.
  const rndR = casuale(4243), RR = (r, o) => rocciaRicca(r, rndR, o);
  const prima = [R1(0.32, { dettaglio: 0, tagli: 5, y: 0.06, sy: 0.6 }), R1(0.3, { dettaglio: 0, tagli: 6, y: 0.05, sx: 1.4, sy: 0.45 }),
    R1(0.3, { dettaglio: 0, tagli: 6, y: 0.1, sy: 0.9, sz: 0.7 }),
    R1(1.2, { tagli: 9, y: 0.3, sy: 0.72 }), R1(1.1, { tagli: 8, y: 0.25, sx: 1.45, sy: 0.55 }),
    R1(0.6, { dettaglio: 0, tagli: 5, x: 1.2, y: 0.15, z: 0.6, sy: 0.7 }),
    R1(1.15, { tagli: 10, y: 0.45, sx: 0.85, sy: 1.05, sz: 0.9, profondita: [0.45, 0.75] }),
    R1(1.2, { dettaglio: 0, tagli: 6, y: 0.3, sy: 0.72 }), R1(1.15, { dettaglio: 0, tagli: 6, y: 0.25, sx: 1.5, sy: 0.6 }),
    R1(1.15, { dettaglio: 0, tagli: 6, y: 0.45, sx: 0.85, sy: 1.05, sz: 0.9 })];
  // Masso lontano: le forme lontane di prima (dettaglio 0, ~20 triangoli: nella pietraia ce ne sono migliaia).
  const [, , , , , , , m1, m2, m3] = prima;
  for (const g of prima.slice(0, 7)) g.dispose();
  const rS = casuale(4244);
  M.sasso = [
    { fino: 30, piatto: true, varianti: [
      unisci([RR(0.32, { dettaglio: 1, tagli: 4, y: 0.06, sy: 0.6, rumore: 0.16 })]),
      unisci([RR(0.3, { dettaglio: 1, tagli: 5, y: 0.08, sx: 1.3, sy: 0.65, sz: 0.85, rumore: 0.16 })]),
    ] },
    { fino: 100, piatto: true, varianti: [unisci([rocciaSpigolosa(0.31, rS, { dettaglio: 0, tagli: 5, y: 0.07, sx: 1.15, sy: 0.62 })])] },
  ];
  M.masso = [
    { fino: 60, piatto: true, varianti: [
      unisci([RR(1.2, { dettaglio: 3, tagli: 6, y: 0.3, sy: 0.72 })]),
      unisci([RR(1.1, { dettaglio: 3, tagli: 6, y: 0.25, sx: 1.45, sy: 0.55 }), RR(0.6, { dettaglio: 2, tagli: 4, x: 1.2, y: 0.15, z: 0.6, sy: 0.7 })]),
      unisci([RR(1.15, { dettaglio: 3, tagli: 7, y: 0.45, sx: 0.85, sy: 1.05, sz: 0.9, profondita: [0.5, 0.8] })]),
    ] },
    // Lontano: la forma lontana di prima, con le proporzioni della vicina (un masso non cambia sagoma).
    { fino: Infinity, piatto: true, varianti: [unisci([m1]), unisci([m2]), unisci([m3])] },
  ];
  M.affioramento = [{ fino: Infinity, piatto: true, varianti: [
    unisci([R1(1.0, { tagli: 9, y: 0.1, sx: 3.6, sy: 0.8, sz: 2.2 }), R1(0.8, { tagli: 7, x: 2.0, y: 0.25, z: 0.6, sx: 1.6, sy: 1.1, sz: 1.3 }),
      R1(0.6, { dettaglio: 0, tagli: 5, x: -2.6, y: 0.1, z: -0.8, sx: 1.5, sy: 0.6 })]),
    unisci([R1(1.0, { tagli: 8, y: 0.2, sx: 2.6, sy: 1.0, sz: 1.6 }), R1(0.9, { tagli: 8, x: -1.6, y: 0.1, z: 1.4, sx: 1.8, sy: 0.7, sz: 1.4 })]),
  ] }];

  // Rupi e guglie (pareti della landa e della montagna): blocchi alti a facce piane, ~3,2 m a scala 1 (rupe) e pinnacoli
  // a pezzi impilati che si stringono, ~4,2 m (guglia); la scala la dà il salto del terreno (js/mondo/vegetazione.js).
  // Vicino con le facce tagliate, lontano con lo stesso profilo e meno triangoli. Poche varianti: ognuna è una chiamata.
  const rupe = (d) => [
    unisci([R1(1.2, { dettaglio: d, tagli: 11, y: 1.45, sx: 1.15, sy: 1.35, sz: 0.85 })]),
    unisci([R1(1.0, { dettaglio: d, tagli: 9, y: 0.9, sx: 1.4, sy: 0.95, sz: 1.0 }), R1(0.85, { dettaglio: d, tagli: 8, x: 0.3, y: 2.3, z: -0.1, sx: 1.1, sy: 1.0, sz: 0.9 })]),
  ];
  M.rupe = [{ fino: 350, piatto: true, varianti: rupe(1) }, { fino: Infinity, piatto: true, varianti: rupe(0) }];
  const guglia = (d) => [
    unisci([R1(0.95, { dettaglio: d, tagli: 9, y: 0.9, sy: 1.1 }), R1(0.7, { dettaglio: d, tagli: 8, x: 0.15, y: 2.3, sy: 1.25 }),
      R1(0.42, { dettaglio: d, tagli: 7, x: -0.1, y: 3.5, sy: 1.5 })]),
  ];
  M.guglia = [{ fino: 450, piatto: true, varianti: guglia(1) }, { fino: Infinity, piatto: true, varianti: guglia(0) }];

  // Tronco caduto: cilindro coricato con due monconi di ramo.
  const tronco = fusto(0.3, 0.24, 5, 7, COL.corteccia, { sotto: 0, chiuso: true });
  tronco.rotateZ(Math.PI / 2); tronco.translate(2.5, 0.22, 0);
  const moncone = fusto(0.09, 0.05, 0.8, 4, COL.corteccia, { x: -1.2, y: 0.4, inclinaZ: 0.7, sotto: 0 });
  M.tronco = [{ fino: 250, varianti: [unisci([tronco, moncone])] }];
  // Rami secchi a terra: un ramo coricato (lungo x) con due rametti; due forme. Piccoli: si attraversano.
  const ramo = (lungo, piega) => {
    const asse = fusto(0.07, 0.03, lungo, 4, COL.corteccia, { sotto: 0 });
    asse.rotateZ(Math.PI / 2 - piega); asse.translate(lungo / 2, 0.06, 0);
    const r1 = fusto(0.03, 0.012, 0.7, 3, COL.corteccia, { sotto: 0 });
    r1.rotateZ(Math.PI / 2); r1.rotateY(0.7); r1.translate(-lungo * 0.15, 0.05, 0);
    const r2 = fusto(0.025, 0.01, 0.5, 3, COL.corteccia, { sotto: 0 });
    r2.rotateZ(Math.PI / 2); r2.rotateY(-0.9); r2.translate(lungo * 0.2, 0.04, 0);
    return unisci([asse, r1, r2]);
  };
  M.ramo = [{ fino: 60, varianti: [ramo(2.2, 0.04), ramo(1.6, -0.03)] }];
  // Mucchietto di legna (viaggio di notte: legna per il fuoco dove gli alberi mancano, js/mondo/vegetazione.js MUCCHI):
  // due strati di ciocchi incrociati e qualche ramo appoggiato. Si vede fino a 200 m, per trovarlo dalla strada.
  const mucchio = (seme) => {
    let s = seme;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const pezzi = [];
    for (const [y, n, a] of [[0.09, 4, 0], [0.25, 3, Math.PI / 2]]) {
      for (let k = 0; k < n; k++) {
        const g = fusto(0.085, 0.075, 0.95 + 0.2 * r(), 5, COL.corteccia, { sotto: 0, chiuso: true });
        g.rotateZ(Math.PI / 2); g.rotateY(a + (r() - 0.5) * 0.25);
        const o = (k - (n - 1) / 2) * 0.18;
        g.translate(a ? o : 0, y, a ? 0 : o);
        pezzi.push(g);
      }
    }
    for (let k = 0; k < 3; k++) {
      const g = fusto(0.035, 0.015, 1.1, 4, COL.corteccia, { sotto: 0 });
      g.rotateZ(1.0 + 0.3 * r()); g.rotateY(k * 2.1 + r());
      g.translate(0, 0.1, 0);
      pezzi.push(g);
    }
    return unisci(pezzi);
  };
  M.mucchio = [{ fino: 200, varianti: [mucchio(7), mucchio(31)] }];

  // Muretti a secco: tratti di 2,2 m lungo x (si sovrappongono a passo 1,7 m), alti ~0,95 m. Richiesta dell'utente
  // (02/12): prima pietre spaccate tutte uguali, a punta, staccate fra loro e sospese. Ora tre corsi di pietre squadrate
  // e smussate (cubo con gli spigoli tagliati: 44 triangoli) di misure e forme diverse (lunghe, piatte, tozze), che si
  // toccano lungo il corso e da un corso all'altro, sfalsate come in un muro vero; dietro un'anima scura di pietrame
  // riempie le fessure. Il corso di base scende 0,4 m sotto il piede: sul pendio il tratto non resta sospeso. Una
  // variante su quattro è diroccata: la copertina manca a tratti e le pietre cadute stanno a terra, ammucchiate da un
  // lato. Vicino smussate, a media distanza le stesse pietre come scatole (12 triangoli), lontano un blocco.
  const MURETTO = { lungo: 2.2, fondo: 0.5, corsi: [[-0.4, 0.32], [0.3, 0.26], [0.55, 0.24]], copertina: 0.17, smusso: [0.22, 0.5] };
  /** Pietra squadrata L×H×D centrata in (x, y, z), smussata (det 1) o scatola (det 0); colore per pietra. */
  const pietraMuro = (L, H, D, x, y, z, det, r, giro = 0, inclina = 0) => {
    const c = MURETTO.smusso[0] + (MURETTO.smusso[1] - MURETTO.smusso[0]) * r();
    const V = [], F = [];
    if (det) {
      // Cubo troncato: per ogni spigolo del cubo tre punti a distanza c dall'angolo; 6 ottagoni e 8 triangoli.
      const id = new Map();
      const vtx = (a, b2, cc) => { const k = `${a},${b2},${cc}`; if (!id.has(k)) { id.set(k, V.length); V.push([a, b2, cc]); } return id.get(k); };
      for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
        const pts = [];
        for (const [u, w] of [[1 - c, 1], [1, 1 - c], [1, -(1 - c)], [1 - c, -1], [-(1 - c), -1], [-1, -(1 - c)], [-1, 1 - c], [-(1 - c), 1]]) {
          const p3 = [0, 0, 0]; p3[ax] = sg; p3[(ax + 1) % 3] = u; p3[(ax + 2) % 3] = w; pts.push(vtx(...p3));
        }
        for (let k = 1; k < 7; k++) F.push([pts[0], pts[k], pts[k + 1]]);
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) F.push([vtx(sx * (1 - c), sy, sz), vtx(sx, sy * (1 - c), sz), vtx(sx, sy, sz * (1 - c))]);
    } else {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) V.push([sx, sy, sz]);
      const q = (a, b2, cc, d) => { F.push([a, b2, cc], [a, cc, d]); };
      q(0, 1, 3, 2); q(4, 6, 7, 5); q(0, 4, 5, 1); q(2, 3, 7, 6); q(0, 2, 6, 4); q(1, 5, 7, 3);
    }
    // Bozza: ogni vertice un po' fuori posto (pietra irregolare), uguale per i vertici condivisi: niente crepe.
    const W = V.map(([a, b2, cc]) => [a * L / 2 * (1 + (r() - 0.5) * 0.2), b2 * H / 2 * (1 + (r() - 0.5) * 0.3), cc * D / 2 * (1 + (r() - 0.5) * 0.2)]);
    const cg = Math.cos(giro), sgr = Math.sin(giro), ci = Math.cos(inclina), si = Math.sin(inclina);
    const P = W.map(([a, b2, cc]) => { const a2 = a * ci - b2 * si, b3 = a * si + b2 * ci; return [x + a2 * cg + cc * sgr, y + b3, z - a2 * sgr + cc * cg]; });
    const pos = [];
    for (const [i, j, k] of F) {
      const A = P[i], B = P[j], C = P[k];
      const n = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
      const m = [(A[0] + B[0] + C[0]) / 3 - x, (A[1] + B[1] + C[1]) / 3 - y, (A[2] + B[2] + C[2]) / 3 - z];
      pos.push(...A, ...(n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= 0 ? [...B, ...C] : [...C, ...B]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const tono = r(), scuro = new THREE.Color(COL.roccia[0]), chiaro = new THREE.Color(COL.roccia[1]), musco = new THREE.Color('#7f8455');
    const lic = r() < 0.2 ? 0.3 : 0, nf = g.attributes.normal;
    return colora(g, (cc, px, py, pz, i) => {
      const su = Math.max(0, nf.getY(i));
      cc.copy(scuro).lerp(chiaro, 0.3 + 0.4 * tono + 0.2 * su).lerp(musco, lic * su);
      cc.multiplyScalar(0.6 + 0.4 * Math.min(1, Math.max(0, (py + 0.2) / 0.5)));   // il piede del muro più scuro
    });
  };
  const tratto = (det, seme, diroccato = false) => {
    let s0 = seme;
    const r = () => ((s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296);
    const K = MURETTO, mezzo = K.lungo / 2, pietre = [];
    // Anima: pietrame scuro fino sotto il piede, appena dentro le facce (riempie le fessure fra le pietre).
    const anima = new THREE.BoxGeometry(K.lungo + 0.05, (diroccato ? 0.55 : 0.78) + 0.45, K.fondo * 0.78).toNonIndexed();
    anima.translate(0, ((diroccato ? 0.55 : 0.78) - 0.45) / 2, 0);
    pietre.push(colora(anima, (cc) => cc.set(COL.roccia[0]).multiplyScalar(0.55)));
    let fase = r() * 0.4;
    K.corsi.forEach(([y0, h0], ic) => {
      // Lunghezze che riempiono il tratto (più un po' oltre i capi: i tratti si sovrappongono), sfalsate di corso in corso.
      let x = -mezzo - 0.1 - fase;
      while (x < mezzo + 0.05) {
        const tipo = r(), L = tipo < 0.35 ? 0.65 + 0.3 * r() : tipo < 0.7 ? 0.38 + 0.2 * r() : 0.28 + 0.12 * r();   // lunga, media, tozza
        const H = ic === 0 && y0 < 0 ? h0 + 0.42 : h0 * (tipo < 0.35 ? 0.78 + 0.2 * r() : 0.9 + 0.25 * r());
        const onda = 0.035 * Math.sin(x * 2.3 + seme);                // corsi non a livello
        const yc = ic === 0 ? (-0.42 + h0) / 2 + onda : y0 + H / 2 - 0.02 + onda + (r() - 0.5) * 0.04;
        const xc = Math.max(-mezzo - 0.05, Math.min(mezzo + 0.05, x + L / 2));
        if (diroccato && ic === 2 && r() < 0.6) { x += L + 0.02; continue; }        // copertina caduta qui
        pietre.push(pietraMuro(L * 1.08, H * 1.08, K.fondo * (0.9 + 0.2 * r()), xc, yc, (r() - 0.5) * 0.06, det, r, (r() - 0.5) * 0.12, (r() - 0.5) * 0.16));
        x += L;
      }
      fase = 0.15 + r() * 0.3;
    });
    // Copertina: lastre piatte di traverso, un po' più larghe del muro.
    if (!diroccato) {
      let x = -mezzo - 0.05;
      while (x < mezzo) {
        const L = 0.22 + 0.16 * r();
        pietre.push(pietraMuro(L, K.copertina * (0.75 + 0.4 * r()), K.fondo * (1.1 + 0.15 * r()), x + L / 2, 0.79 + K.copertina / 2 - 0.02, (r() - 0.5) * 0.06, det, r, (r() - 0.5) * 0.15, (r() - 0.5) * 0.12));
        x += L * 0.95;
      }
    } else {
      // Pietre cadute: a terra da un lato, a mucchio (le une sulle altre), più basse e storte.
      const lato = r() < 0.5 ? -1 : 1, cx = (r() - 0.5) * 1.2;
      for (let k = 0; k < 7; k++) {
        const L = 0.25 + 0.25 * r(), H = 0.13 + 0.1 * r(), sopra = k >= 4;
        const z = lato * (K.fondo / 2 + 0.25 + 0.55 * r() * (sopra ? 0.5 : 1)), xx = cx + (r() - 0.5) * (sopra ? 0.5 : 1.3);
        pietre.push(pietraMuro(L, H, 0.25 + 0.15 * r(), xx, H / 2 - 0.03 + (sopra ? 0.14 : 0), z, det, r, r() * 3, (r() - 0.5) * 0.5));
      }
    }
    return unisci(pietre);
  };
  const blocco = new THREE.BoxGeometry(2.2, 1.3, 0.5).toNonIndexed();
  blocco.translate(0, 0.25, 0);
  // Varianti: tre intere e una diroccata (stessi semi vicino e a media distanza: la forma non cambia avvicinandosi).
  const semiMuretto = [11, 29, 47, 83];
  M.muretto = [
    { fino: 30, piatto: true, varianti: semiMuretto.map((sm, i) => tratto(1, sm, i === 3)) },
    { fino: 70, piatto: true, varianti: semiMuretto.map((sm, i) => tratto(0, sm, i === 3)) },
    { fino: 220, piatto: true, varianti: [colora(blocco, (c) => c.set(COL.roccia[0]).lerp(new THREE.Color(COL.roccia[1]), 0.35))] },
  ];

  // Forme curate (decisione dell'utente, 22/12/2026, dopo gli esempi #755–#764): latifoglie, cespugli e massi nuovi. Quelli
  // di prima si costruiscono lo stesso più sopra (e si buttano) perché i numeri a caso condivisi avanzino come prima: le
  // altre specie restano identiche. Stessi livelli e varianti per livello (regola delle varianti); grana solo vicino.
  const vecchi = [M.latifoglia, M.cespuglio, M.masso];
  const LF = latifoglieForme(), CF = cespugliForme();
  M.latifoglia = [
    // 3 748–4 300 triangoli (prima 3 524), 1 400–1 700 (prima ~1 800), ~200 (prima ~110): docs/GRAFICA_3D.md.
    { fino: 18, trama: true, varianti: LF.vicino },
    { fino: 35, varianti: LF.medio },
    { fino: 70, varianti: LF.ciuffiLontani },
    { fino: 200, varianti: LF.lontano },
    { fino: Infinity, sagoma: SAGOME_LATIFOGLIA },
  ];
  M.cespuglio = [
    { fino: 35, trama: true, varianti: CF.vicino },
    { fino: 60, varianti: CF.medio },
    { fino: 160, varianti: CF.lontano },
  ];
  M.masso = [
    { fino: 30, trama: true, varianti: FORME.masso.map((v) => massoForma(v, 5)) },
    { fino: 90, varianti: FORME.masso.map((v) => massoForma(v, 2)) },
    { fino: Infinity, varianti: FORME.masso.map((v) => massoForma(v, 0)) },
  ];
  for (const livelli of vecchi) for (const L of livelli) for (const g of L.varianti || []) g.dispose();

  // Altri alberi (decisione dell'utente del 22/12/2026, esempi della #768): abete, pino, pioppo e betulla nuovi. Le forme
  // di prima, costruite più sopra con i numeri a caso condivisi, restano per l'abete oltre i 60 m (due palchi con le
  // stesse misure) e si buttano per il resto. Abete: vicino entro 25 m con le punte d'aghi, poi fino a 60 m senza.
  for (const L of [M.conifera[0], M.pino[0], M.pino[1], M.riva[0], M.riva[1]]) for (const g of L.varianti) g.dispose();
  const A = ALBERI;
  M.conifera = [
    { fino: 25, trama: true, varianti: A.abete.map((v) => abeteForma(v)) },
    { fino: 60, varianti: A.abete.map((v) => abeteForma(v, false)) },
    M.conifera[1],
    M.conifera[2],
  ];
  M.pino = [
    { fino: 60, trama: true, varianti: A.pino.map((v) => pinoForma(v)) },
    { fino: 300, varianti: A.pino.map((v) => pinoForma(v, 0)) },
    { fino: Infinity, sagoma: [SAGOME.pino] },
  ];
  // Riva: pioppo e betulla, metà e metà; la sagoma lontana resta quella del pioppo (una sola: regola delle varianti).
  M.riva = [
    { fino: 60, trama: true, varianti: [pioppoForma(A.pioppo), betullaForma(A.betulla)] },
    { fino: 300, varianti: [pioppoForma(A.pioppo, 0), betullaForma(A.betulla, 0)] },
    { fino: Infinity, sagoma: [SAGOME.riva] },
  ];

  // Sorgenti dell'atlante delle sagome (nell'ordine di SAGOME): i modelli vicini, uno per specie.
  M.sorgentiSagome = [M.latifoglia[0].varianti[0], M.latifoglia[0].varianti[1], M.conifera[0].varianti[0],
    M.pino[0].varianti[0], M.riva[0].varianti[0], M.secco[0].varianti[0],
    M.latifoglia[0].varianti[2], M.conifera[0].varianti[1]];
  return M;
}

// ─── Sagome (impostor) degli alberi lontani ─────────────────────────────
// Concordato con l'utente e con la sessione delle prestazioni: oltre la media distanza (e negli ultimi 150 m verso il
// bordo del blocco) gli alberi sono sagome, cioè due triangoli rivolti alla camera con l'immagine dell'albero vero,
// disegnata dal codice al caricamento in un atlante; le stesse sagome continuano il bosco negli anelli dell'orizzonte
// fino a ~4 km (boscoLontano), così il bosco non finisce al bordo del blocco. Alpha test, niente trasparenza ordinata.

const ATLANTE = { tessera: 256, tessere: 8 };   // 2048×256 RGBA (2 MB)

/**
 * Atlante delle sagome: ogni modello disegnato di lato, con luce dall'alto, in una tessera quadrata.
 * @returns {{ texture: THREE.Texture, lato: number[], target: THREE.WebGLRenderTarget }}  lato: misura (m) della tessera
 */
function creaAtlante(renderer, geometrie) {
  const { tessera: T, tessere: N } = ATLANTE;
  const target = new THREE.WebGLRenderTarget(T * N, T, {
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  });
  const scena = new THREE.Scene();
  scena.add(new THREE.HemisphereLight('#dfe9f0', '#5a5040', 1.6));
  const luce = new THREE.DirectionalLight('#fff4e0', 2.2);
  luce.position.set(0.5, 1, 0.8);
  scena.add(luce);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const prima = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), auto: renderer.autoClear };
  const colore = new THREE.Color();
  renderer.getClearColor(colore);
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.autoClear = false;
  const lato = [], poligoni = [];
  geometrie.forEach((geo, i) => {
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    const S = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, b.max.y) * 1.04;   // tessera quadrata, base a terra
    lato.push(S);
    poligoni.push(poligonoSagoma(geo, S));
    camera.left = -S / 2; camera.right = S / 2; camera.bottom = 0; camera.top = S;
    camera.position.set(0, 0, 100); camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    const m = new THREE.Mesh(geo, mat);
    scena.add(m);
    target.viewport.set(i * T, 0, T, T);
    target.scissor.set(i * T, 0, T, T);
    target.scissorTest = true;
    renderer.setRenderTarget(target);
    renderer.render(scena, camera);
    scena.remove(m);
  });
  target.scissorTest = false;
  renderer.setRenderTarget(prima.target);
  renderer.setClearColor(colore, prima.alpha);
  renderer.autoClear = prima.auto;
  mat.dispose();
  return { texture: target.texture, lato, target, poligoni };
}

// Sagome ritagliate (misura dell'utente nel bosco 59500, 44500: sagome 4,5 ms con 23 mila istanze, cioè pixel con alpha
// test sovrapposti, non vertici): al posto del quadrato un poligono convesso di POLIGONO_SAGOMA.lati lati attorno
// all'albero visto di lato, uno per tessera dell'atlante; meno pixel scartati, stessa immagine.
const POLIGONO_SAGOMA = { lati: 12, margine: 2.5 / 256 };   // margine: ~2,5 pixel della tessera (filtro e mipmap)
/**
 * Poligono che contiene l'albero nella tessera (coordinate 0…1, x da sinistra, y dal suolo): le rette di appoggio della
 * sua sagoma in `lati` direzioni equidistanti (multiplo di 4: ci sono anche i quattro lati della tessera), ciascuna
 * allontanata di `margine`, poi ritagliate alla tessera. Intersezione dei semipiani a partire dalla tessera (al più
 * `lati` vertici, in senso antiorario); se ne restano meno l'ultimo si ripete (triangoli nulli).
 */
function poligonoSagoma(geo, S) {
  const { lati: K, margine } = POLIGONO_SAGOMA;
  const pos = geo.attributes.position, d = new Float64Array(K).fill(-Infinity);
  const nx = [], ny = [];
  for (let k = 0; k < K; k++) { const a = (k / K) * Math.PI * 2; nx.push(Math.cos(a)); ny.push(Math.sin(a)); }
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / S + 0.5, v = pos.getY(i) / S;
    for (let k = 0; k < K; k++) { const p = nx[k] * u + ny[k] * v; if (p > d[k]) d[k] = p; }
  }
  let poli = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let k = 0; k < K; k++) {                 // Sutherland–Hodgman: tiene n·p <= d + margine
    const c = d[k] + margine, f = (p) => c - (nx[k] * p[0] + ny[k] * p[1]), nuovo = [];
    for (let i = 0; i < poli.length; i++) {
      const p = poli[i], q = poli[(i + 1) % poli.length], fp = f(p), fq = f(q);
      if (fp >= 0) nuovo.push(p);
      if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); nuovo.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
    poli = nuovo;
  }
  const out = [];
  for (let k = 0; k < K; k++) out.push(...poli[Math.min(k, poli.length - 1)]);
  return out;
}

/** Materiale delle sagome: rivolte alla camera attorno all'asse verticale, luce come il terreno (normale in alto). */
function materialeSagome(texture, uniDirada, poligoni) {   // poligoni: uno per tessera, tutti con K vertici
  const mat = new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.5 });
  const K = poligoni[0].length / 2, tab = poligoni.flatMap((p) => p.map((v) => v));
  const uPoligoni = { value: Array.from({ length: tab.length / 2 }, (_, i) => new THREE.Vector2(tab[2 * i], tab[2 * i + 1])) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDirada = uniDirada;
    sh.uniforms.uPoligoni = uPoligoni;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
// Vertici dei poligoni delle tessere (POLIGONO_SAGOMA): il vertice k della tessera t è uPoligoni[t * ${K} + k]
uniform vec2 uPoligoni[${tab.length / 2}];
attribute float aVertice;
attribute float aTessera;
// Comparsa graduale delle sagome diradate (vedi CRESCITA): soglia dell'albero (< 0: mai diradata, sempre piena)
attribute float aSoglia;
uniform vec2 uDirada;    // distanza da cui le sagome si diradano, esponente (densità (da/d)^(2k))`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  vec2 kdQ = uPoligoni[int(aTessera + 0.5) * ${K} + int(aVertice + 0.5)];
  vMapUv = vec2((kdQ.x + aTessera) / ${ATLANTE.tessere.toFixed(1)}, kdQ.y);`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <project_vertex>', `
  vec3 kdC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float kdS = length(instanceMatrix[0].xyz);
  if (aSoglia >= 0.0) {                     // diradata: cresce quando la densità a questa distanza supera la sua soglia
    float kdD = distance(kdC.xz, cameraPosition.xz);
    float kdP = kdD <= uDirada.x ? 1.0 : pow(uDirada.x * uDirada.x / (kdD * kdD), uDirada.y);
    kdS *= smoothstep(aSoglia - ${CRESCITA.comparsa.toFixed(3)}, aSoglia, kdP);
  }
  vec3 kdV = cameraPosition - kdC; kdV.y = 0.0;
  vec3 kdR = normalize(vec3(kdV.z, 0.0, -kdV.x) + vec3(1e-4, 0.0, 0.0));
  vec4 mvPosition = viewMatrix * vec4(kdC + kdR * (kdQ.x - 0.5) * kdS + vec3(0.0, kdQ.y * kdS, 0.0), 1.0);
  gl_Position = projectionMatrix * mvPosition;
  if (kdS <= 1e-4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
  };
  mat.customProgramCacheKey = () => `kd-sagome-4-${K}`;
  return mat;
}

/**
 * Rettangolo stretto attorno al poligono di una tessera (4 vertici, antiorario), per le sagome lontane: misura
 * dell'utente dopo la #432, sagome lontane da 1,0 a 1,4 ms col poligono da 12 vertici. Lontane, piccole sullo schermo,
 * pesano per i vertici più che per i pixel: 4 vertici bastano.
 */
function rettangoloSagoma(p) {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  return [x0, y0, x1, y0, x1, y1, x0, y1];
}

/**
 * Poligono a ventaglio di POLIGONO_SAGOMA.lati vertici: la forma la dà lo shader (aVertice → uPoligoni); position serve
 * solo a three.js (conteggi, limiti), un quadrato di lato 1 con la base a terra.
 */
function quadSagoma(K = POLIGONO_SAGOMA.lati) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(K * 3), iv = new Float32Array(K), idx = [];
  for (let k = 0; k < K; k++) {
    const a = (k / K) * Math.PI * 2;
    p.set([0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a), 0], k * 3); iv[k] = k;
  }
  for (let k = 1; k < K - 1; k++) idx.push(0, k, k + 1);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(K * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(K * 2), 2));
  g.setAttribute('aVertice', new THREE.BufferAttribute(iv, 1));
  g.setIndex(idx);
  return g;
}

/** InstancedMesh di sagome con capacità `n` (matrici scritte a mano: posizione e scala). */
function meshSagome(materiale, n, nome, K = POLIGONO_SAGOMA.lati) {
  const m = new THREE.InstancedMesh(quadSagoma(K), materiale, Math.max(1, n));
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const t = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n)), 1);
  t.setUsage(THREE.DynamicDrawUsage);
  m.geometry.setAttribute('aTessera', t);
  // Comparsa graduale: di base mai diradata (sempre piena)
  const ap = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n)).fill(-1), 1);
  ap.setUsage(THREE.DynamicDrawUsage);
  m.geometry.setAttribute('aSoglia', ap);
  m.frustumCulled = false;
  m.count = 0; m.visible = false;
  m.name = nome;
  return m;
}

/** Scrive in `a` (matrici) al posto j una sagoma in (x, y, z) di lato s. */
function scriviSagoma(a, j, x, y, z, s) {
  const o = j * 16;
  a[o] = s; a[o + 1] = 0; a[o + 2] = 0; a[o + 3] = 0;
  a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 7] = 0;
  a[o + 8] = 0; a[o + 9] = 0; a[o + 10] = s; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}
const SAGOMA_BORDO = { fascia: 150, oltre: 120 };
// Sagome del blocco diradate con la distanza dalla camera (misura nel bosco fitto: 59 000 sagome, 3,3 ms): piene fino
// a `da` m, poi la densità cala fino al 36 % al bordo del blocco, la densità del bosco lontano (cella 10 m contro 6):
// le due si raccordano. Gli alberi dietro sono comunque coperti.
const SAGOME_DIRADA = { da: 220, bordo: 0.36 };
// (04/12/2026, misura dell'utente nel bosco: vegetazione 9,2 su 6,5, sagome 3,8 ms) Diradate da 220 m invece che da 300:
// tra 220 e 300 m il bosco di sagome è un po' più rado; il raccordo col bosco lontano al bordo del blocco resta.
// (dopo la misura nel bosco fitto con le latifoglie medie a 200 m: sagome 2,5 ms con 38 800 istanze, sovrapposte con
// alpha test) Diradate già da `da` m, con una legge più dolce: densità (da/d)^k, k tale che al bordo del blocco valga
// `bordo`, la densità del bosco lontano (cella 10 m contro 6): il raccordo resta.

// ─── Collisioni (passo 3; deciso con l'utente: tronchi, massi, affioramenti e sassi grandi bloccano; arbusti, erba e
// sassi piccoli si attraversano) ───
// Cerchi sul piano in una griglia di 16 m: si controllano solo le celle attorno al cavaliere. Raggio per tipo al
// modello di scala 1 (m), moltiplicato per la scala dell'istanza; il tronco caduto è una fila di tre cerchi.
/**
 * Taglie degli alberi (richiesta dell'utente: «variare in modo maggiore la grandezza dei tronchi e degli alberi di
 * conseguenza, sembrano ancora quasi tutti uguali»). Prima l'altezza stava fra 0,72 e 1,28 del modello (1,8 : 1) e la
 * larghezza le era proporzionale: tronchi quasi identici. Ora l'altezza va da 0,52 a 1,54 con una curva che lascia
 * molti alberi giovani e pochi grandi, e la larghezza cresce più in fretta dell'altezza (`allometria`): come in natura
 * un albero vecchio è sproporzionatamente più grosso di uno giovane, non solo più alto. Si moltiplicano con la scala
 * dell'istanza (TIPI.scala, 0,45–1,45 con curva): un bosco va da arbusti di 3 m a querce di oltre 20.
 */
const TAGLIE = { alto: [0.52, 1.02], curva: 1.25, largo: [0.8, 0.4], allometria: 1.3 };
/** Altezza, larghezza e spessore di un albero dal numero casuale `v` dell'istanza (0–1). */
function misureAlbero(v) {
  const v2 = (v * 7.13) % 1, v3 = (v * 3.71) % 1, v4 = (v * 17.31) % 1;
  const alto = TAGLIE.alto[0] + TAGLIE.alto[1] * v4 ** TAGLIE.curva;
  const largo = alto ** TAGLIE.allometria * (TAGLIE.largo[0] + TAGLIE.largo[1] * v3);
  return { alto, largo, spessore: largo * (0.9 + 0.2 * v2) };
}

const COLLISIONI = { cella: 16, sassoMinimo: 1.1,
  // Alberi: poco più del raggio del tronco disegnato (tronchi assottigliati, vedi creaModelli), così ci si ferma
  // appena prima della corteccia invece di entrarci dentro come prima (collisione 0,42 contro un tronco di 0,46).
  raggio: { latifoglia: 0.27, conifera: 0.21, pino: 0.25, riva: 0.22, secco: 0.21, masso: 1.05, affioramento: 2.3, rupe: 1.0, guglia: 0.75,
    sasso: 0.3, tronco: 0.32, muretto: 0.4, siepe: 0.75 } };

// Altezza della sommità sopra la base, al modello di scala 1 (m): rocce (moltiplicata per la scala verticale
// dell'istanza), tronco caduto, muretto. Serve a gradini e scavalcamento (knight3d.js): sotto ~0,4 m ci si sale sopra,
// fino a ~1,2 m si scavalca, oltre è un muro. Gli alberi non hanno sommità (contano sempre).
const SOMMITA = { sasso: 0.3, masso: 1.2, affioramento: 1.15, rupe: 3.0, guglia: 4.0, tronco: 0.52, muretto: 0.88 };
// Rupi e guglie: dritte e alte quanto il salto del terreno (niente inclinazione né altezza a caso delle altre rocce).
const ERETTE = new Set(['rupe', 'guglia']);
const CALPESTABILE = 0.4;   // m: sommità sopra la base fin dove ci si sale sopra (come cfg.gradino in knight3d.js)

function* creaCollisioni(pos, stanco = () => false, pausa = null) {
  const C = COLLISIONI, celle = new Map();
  let cima = Infinity, alto = Infinity;            // sommità (quota assoluta) e altezza sopra la base dell'istanza in corso
  const aggiungi = (x, z, r) => {
    const i0 = Math.floor((x - r) / C.cella), i1 = Math.floor((x + r) / C.cella);
    const j0 = Math.floor((z - r) / C.cella), j1 = Math.floor((z + r) / C.cella);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = i * 100003 + j;
      let l = celle.get(k);
      if (!l) celle.set(k, (l = []));
      l.push(x, z, r, cima, alto);
    }
  };
  let n = 0;
  for (const [nome, t] of Object.entries(pos.tipi)) {
    const r0 = C.raggio[nome];
    if (!r0) continue;
    for (let k = 0; k < t.n; k++) {
      const o = k * STRIDE, x = t.dati[o], z = t.dati[o + 2], s = t.dati[o + 3], rot = t.dati[o + 4], v = t.dati[o + 5];
      if (nome === 'sasso' && s < C.sassoMinimo) continue;           // i sassi piccoli si attraversano
      // Sommità come le istanze (vegetazione: matrici in creaVegetazione): rocce abbassate di 0,15·s e con altezza
      // propria, muretti abbassati di 8 cm; il resto non roccioso con la sua altezza per istanza.
      const v4 = (v * 17.31) % 1, y0 = t.dati[o + 1];
      if (SOMMITA[nome] === undefined) { cima = Infinity; alto = Infinity; }
      else {
        const sv = ERETTE.has(nome) ? s * (0.9 + 0.2 * v) : t.gruppo === 'rocce' ? s * (0.55 + 0.7 * v) : nome === 'muretto' ? s * (0.88 + 0.24 * v4) : s * (0.85 + 0.3 * v4);
        // Con la prova del suolo le rocce affondano nello shader (CONTATTO.affonda, in unità della geometria).
        const base = t.gruppo === 'rocce' ? y0 - affondaMatrice(s) - (SUOLO_PROVA && ROCCE_AFFONDATE.has(nome) ? CONTATTO.affonda * sv : 0)
          : nome === 'muretto' ? y0 - 0.08 : y0;
        cima = base + SOMMITA[nome] * sv;
        alto = cima - y0;
      }
      if (t.gruppo === 'rocce') {
        const largo = (ERETTE.has(nome) ? 0.8 + 0.4 * ((v * 3.71) % 1) : 0.7 + 0.8 * ((v * 3.71) % 1)), lungo = 0.7 + 0.7 * ((v * 7.13) % 1);   // come le istanze
        aggiungi(x, z, r0 * s * (largo + lungo) / 2);
      } else if (nome === 'muretto') {
        for (const d of [-0.75, 0, 0.75]) aggiungi(x + Math.cos(rot) * d * s, z - Math.sin(rot) * d * s, r0 * s);
      } else if (nome === 'tronco') {
        for (const d of [0.6, 2.5, 4.4]) aggiungi(x + Math.cos(rot) * d * s, z - Math.sin(rot) * d * s, r0 * s);
      } else if (t.gruppo === 'alberi') aggiungi(x, z, r0 * Math.max(0.6, s) * misureAlbero(v).largo);
      else aggiungi(x, z, r0 * Math.max(0.6, s));
      n++;
      if (pausa && (k & 1023) === 1023 && stanco()) yield* pausa();
    }
  }
  /**
   * Punto (x, z) spinto fuori dai tronchi e dalle rocce (raggio del cavaliere), o null se libero. Ciò che ha la
   * sommità entro yPiedi + superabile non conta (gradino o scavalcamento).
   */
  function spingiFuori(x, z, raggio, yPiedi = -Infinity, superabile = 0) {
    const l = celle.get(Math.floor(x / C.cella) * 100003 + Math.floor(z / C.cella));
    if (!l) return null;
    const sopra = yPiedi + superabile;
    let mosso = false;
    for (let iter = 0; iter < 3; iter++) {
      let qui = false;
      for (let k = 0; k < l.length; k += 5) {
        if (l[k + 3] <= sopra) continue;
        const ex = x - l[k], ez = z - l[k + 1], min = l[k + 2] + raggio, d2 = ex * ex + ez * ez;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        if (d > 1e-6) { x = l[k] + ex / d * min; z = l[k + 1] + ez / d * min; } else x = l[k] + min;
        qui = mosso = true;
      }
      if (!qui) break;
    }
    return mosso ? { x, z } : null;
  }
  /** Sommità più alta tra le rocce basse (gradino) sotto il punto, o null: il cavaliere ci sale sopra. */
  function quotaOstacoli(x, z) {
    const l = celle.get(Math.floor(x / C.cella) * 100003 + Math.floor(z / C.cella));
    if (!l) return null;
    let h = null;
    for (let k = 0; k < l.length; k += 5) {
      if (l[k + 4] > CALPESTABILE) continue;
      const ex = x - l[k], ez = z - l[k + 1], r = l[k + 2];
      if (ex * ex + ez * ez <= r * r && (h === null || l[k + 3] > h)) h = l[k + 3];
    }
    return h;
  }
  return { spingiFuori, quotaOstacoli, n };
}   // m: vicino al bordo del blocco, oltre questa distanza, sagome

// ─── Istanze ─────────────────────────────────────────────────────────────

/** Variazione per istanza: tono (chiaro/scuro e più giallo o più verde) e proporzioni. */
const TONO = {
  alberi: [0.8, 1.15, 0.14], arbusti: [0.8, 1.12, 0.12], acqua: [0.85, 1.1, 0.1],
  rocce: [0.62, 1.2, 0], bosco: [0.8, 1.05, 0], muri: [1.1, 1.4, 0],
};
const GIALLO = new THREE.Color('#d9c85a');
const RIDISTRIBUISCI = { ms: 1.5, pezzo: 2000 };   // tempo per fotogramma e alberi tra un controllo e l'altro
// Ordine per distanza delle istanze dei modelli 3D (ridistribuisci): secchi da `passo` m, array riusati. Uno per
// vegetazione (al cambio di blocco due vegetazioni ridistribuiscono a pezzi negli stessi fotogrammi).
const ORDINE_PASSO = 1, ORDINE_SECCHI = 1024;
function nuovoOrdine() {
  return { passo: ORDINE_PASSO, secchi: ORDINE_SECCHI, k: new Int32Array(0), l: new Uint8Array(0), b: new Uint16Array(0),
    ord: new Int32Array(0), conta: new Int32Array(ORDINE_SECCHI + 1) };
}
function cresciOrdine(O, n) {
  const m = Math.max(n, O.k.length * 2, 4096);
  const k = new Int32Array(m), l = new Uint8Array(m), b = new Uint16Array(m);
  k.set(O.k); l.set(O.l); b.set(O.b);
  Object.assign(O, { k, l, b, ord: new Int32Array(m) });
}
const RIASSEGNA_DOPO = 12;              // m di spostamento della camera prima di ridistribuire le istanze
// Raggi lunghi con densità bassa (richiesta dell'utente: il bordo del cerchio a ~30 m si vedeva).
const VICINO = { erba: { raggio: 70, max: 12000 }, felce: { raggio: 70, max: 3000 }, ciottolo: { raggio: 50, max: 6000 }, rifai: 5 };
// Oggetti minuti a terra (prova del suolo, vegetazione.js V.minuti): istanze della stessa mesh dei ciottoli, con scala,
// rotazione e colore per forma, quindi nessuna chiamata di disegno in più. Raggio (m) e istanze in più.
const MINUTI = { raggio: 30, max: 6000 };
// Per forma (0 sassolino, 1 zolla, 2 rametto, 3 foglia): misure del ciottolo (raggio 0,12) e colori lineari che
// moltiplicano il grigio della roccia (~0,25 lineare): quindi ~4× il colore voluto.
const FORME_MINUTI = [
  { s: [0.22, 0.5], sy: [0.6, 1.1], sz: [0.7, 1.3], gira: 1 },          // sassolino: rotazione libera
  { s: [0.8, 1.5], sy: [0.35, 0.6], sz: [0.7, 1.2], gira: 0.25 },        // zolla: col colore del suolo, più bruna
  { s: [0.07, 0.11], sy: [0.08, 0.12], sz: [1.4, 2.8], gira: 0.12 },     // rametto: lungo 0,3–0,7 m
  { s: [0.28, 0.45], sy: [0.05, 0.08], sz: [0.2, 0.36], gira: 0.3 },     // foglia: piatta, 6–10 cm
];
const COLORI_FOGLIE = [[1.7, 1.05, 0.4], [1.2, 0.7, 0.3], [1.9, 1.55, 0.6], [0.9, 0.65, 0.35], [1.4, 1.2, 0.5]];
// Erba corta entro CORTA.raggio m (prova del suolo, punto 3; vegetazione.js V.corta): istanze in più della mesh dell'erba,
// basse e larghe (misure per istanza: larghezza, altezza; larghezza 0,9–1,1 dal 05/12, prima 1,2–1,7: costano i pixel
// dei ciuffi vicini), nessuna chiamata di disegno in più. Raggio 10 m (il minimo
// dei 10–15 chiesti dall'utente) e ciuffi più radi da `rado` m: al bordo ne resta la quota `radi` (PRESTAZIONI.md,
// «Erba corta più corta»).
// Il cerchio sta `avanti` m davanti alla camera (lungo lo sguardo): con 10 m di raggio, centrato sulla camera finiva
// ~5 m davanti al cavaliere e poco dopo un passo di VICINO.rifai.
const CORTA = { raggio: 10, avanti: 5, rado: 6, radi: 0.35, max: 3000, largo: [0.9, 1.1], alto: [0.28, 0.45] };
if (SUOLO_PROVA) { VICINO.ciottolo.max += MINUTI.max; VICINO.erba.max += CORTA.max; }

/**
 * Materiale di erba e felci: fili e fronde sono a una faccia vista dai due lati; la normale non si capovolge sul retro
 * (altrimenti il retro guarda in basso e resta nero), così prendono la luce come il prato. Niente vento (deciso con
 * l'utente: niente iperrealismo).
 */
export function materialeFili(opz) {
  const mat = new THREE.MeshLambertMaterial({ ...opz, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);');
  };
  mat.customProgramCacheKey = () => 'kd-fili-1';
  return mat;
}

// ─── Contatto oggetti–terreno (prova, indirizzo con `&suolo=prova`; senza, tutto come prima) ───
// Richiesta dell'utente (04/12/2026): il terreno sotto gli oggetti sembrava un piano liscio staccato da ciò che lo popola.
// Senza chiamate di disegno in più:
// - la base di ogni oggetto (sassi, massi, tronchi, cespugli, ciuffi d'erba, felci, muretti…) sfuma verso il colore del
//   suolo che ha sotto: il vertex shader legge la texture cotta del blocco (uCotto, con piede scuro e ombre finte) nel
//   punto del vertice; il frammento mescola entro una fascia dal suolo, scurita e virata alla terra scura;
// - le rocce affondano di più (CONTATTO.affonda, nello shader: la quota del suolo resta nota, 0 nel sistema dell'oggetto);
// - sul suolo, cerchi di lettiera ai piedi degli alberi e di terra scura attorno ai massi (texture uContatto del blocco,
//   letta solo durante la cottura del colore: terrain.js, SUOLO_CONTATTO).
/**
 * Per tipo: f = fascia come quota dell'altezza della geometria, max = fascia massima (unità della geometria, ≈ m a
 * scala 1), forza 0–1 alla base, scuro (moltiplica il colore del suolo), terra 0–1 (vira verso la terra scura).
 * Rocce: `affonda` (unità della geometria) sotto il suolo, al posto dei 0,15·s della matrice.
 */
const CONTATTO = {
  affonda: 0.3,
  terraScura: [0.045, 0.032, 0.018],        // lineare
  tipi: {
    sasso: { f: 0.32, max: 9, forza: 0.85, scuro: 0.6, terra: 0.35 },
    masso: { f: 0.22, max: 9, forza: 0.85, scuro: 0.6, terra: 0.35 },
    affioramento: { f: 0.3, max: 9, forza: 0.8, scuro: 0.6, terra: 0.35 },
    rupe: { f: 0.08, max: 0.5, forza: 0.8, scuro: 0.6, terra: 0.4 },
    guglia: { f: 0.08, max: 0.5, forza: 0.8, scuro: 0.6, terra: 0.4 },
    ciottolo: { f: 0.3, max: 9, forza: 0.8, scuro: 0.65, terra: 0.3 },
    latifoglia: { f: 0.1, max: 0.7, forza: 0.75, scuro: 0.55, terra: 0.45 },
    conifera: { f: 0.1, max: 0.6, forza: 0.75, scuro: 0.55, terra: 0.45 },
    pino: { f: 0.1, max: 0.6, forza: 0.75, scuro: 0.55, terra: 0.45 },
    riva: { f: 0.1, max: 0.6, forza: 0.75, scuro: 0.55, terra: 0.45 },
    secco: { f: 0.1, max: 0.6, forza: 0.7, scuro: 0.6, terra: 0.45 },
    cespuglio: { f: 0.2, max: 0.3, forza: 0.6, scuro: 0.7, terra: 0.3 },
    'arbusto alto': { f: 0.2, max: 0.3, forza: 0.6, scuro: 0.7, terra: 0.3 },
    sterpo: { f: 0.3, max: 0.3, forza: 0.6, scuro: 0.75, terra: 0.3 },
    siepe: { f: 0.2, max: 0.35, forza: 0.6, scuro: 0.7, terra: 0.3 },
    tronco: { f: 0.35, max: 0.3, forza: 0.7, scuro: 0.6, terra: 0.4 },
    ramo: { f: 0.5, max: 0.2, forza: 0.6, scuro: 0.7, terra: 0.3 },
    mucchio: { f: 0.3, max: 0.3, forza: 0.7, scuro: 0.6, terra: 0.35 },
    muretto: { f: 0.25, max: 0.3, forza: 0.7, scuro: 0.6, terra: 0.35 },
    erba: { f: 0.55, max: 9, forza: 0.9, scuro: 0.85, terra: 0 },
    felce: { f: 0.3, max: 0.25, forza: 0.6, scuro: 0.8, terra: 0.2 },
  },
};
const ROCCE_AFFONDATE = new Set(['sasso', 'masso', 'affioramento', 'rupe', 'guglia']);
/** Rocce: abbassamento della matrice (m) e affondamento nello shader (unità della geometria), con o senza la prova. */
const affondaMatrice = (s) => (SUOLO_PROVA ? 0 : 0.15 * s);

/**
 * Aggiunge al materiale la base che sfuma nel suolo (CONTATTO). `uniSuolo`: uniformi del materiale del blocco
 * (materialeSuolo: uCotto, uPiede, uOmbre, uOmbreForza, uMezzo; condivise, quindi seguono la cottura). Solo con la prova.
 */
function conContatto(mat, uniSuolo, nome, geo) {
  const P = CONTATTO.tipi[nome];
  if (!SUOLO_PROVA || !P || !uniSuolo?.uCotto) return mat;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const affonda = ROCCE_AFFONDATE.has(nome) ? CONTATTO.affonda : 0;
  const alto = Math.max(geo.boundingBox.max.y - affonda, 0.05);
  const uContatto = { value: new THREE.Vector4(affonda, Math.min(P.f * alto, P.max), P.forza, P.scuro) };
  const uTerra = { value: new THREE.Vector4(...CONTATTO.terraScura, P.terra) };
  const prima = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (sh, renderer) => {
    prima(sh, renderer);
    Object.assign(sh.uniforms, { uKdCotto: uniSuolo.uCotto, uKdPiede: uniSuolo.uPiede, uKdOmbre: uniSuolo.uOmbre,
      uKdOmbreForza: uniSuolo.uOmbreForza, uKdMezzo: uniSuolo.uMezzo, uContatto, uKdTerra: uTerra });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uKdCotto, uKdPiede, uKdOmbre;
uniform vec2 uKdOmbreForza;
uniform float uKdMezzo;
uniform vec4 uContatto;    // x: quota del suolo (affondamento), y: fascia, z: forza, w: scuro
varying vec3 vKdTerra;
varying float vKdBase;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
    vKdBase = (position.y - uContatto.x) / uContatto.y;
    transformed.y -= uContatto.x;
    vKdTerra = vec3(0.0);
    if (vKdBase < 1.0) {
      // Colore del suolo sotto il vertice: la texture cotta del blocco (oggetto e blocco hanno la stessa origine)
      vec2 kdL = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz / (2.0 * uKdMezzo) + 0.5;
      vKdTerra = pow(textureLod(uKdCotto, vec2(kdL.x, 1.0 - kdL.y), 1.0).rgb, vec3(2.2));
      if (uKdOmbreForza.x + uKdOmbreForza.y > 0.0) {
        float kdOm = textureLod(uKdOmbre, kdL, 0.0).r * uKdOmbreForza.x;
        float kdPi = textureLod(uKdPiede, kdL, 0.0).r * uKdOmbreForza.y;
        vKdTerra *= 1.0 - max(kdOm, kdPi);
      }
    }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec4 uContatto;
uniform vec4 uKdTerra;     // terra scura (lineare) e quanto virarci
varying vec3 vKdTerra;
varying float vKdBase;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float kdW = uContatto.z * (1.0 - smoothstep(0.0, 1.0, vKdBase));
    if (kdW > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, mix(vKdTerra * uContatto.w, uKdTerra.rgb, uKdTerra.w), kdW);
  }`);
  };
  const chiave = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${chiave()}|kd-contatto-1`;
  return mat;
}

// ─── Comparsa graduale con la distanza (richieste dell'utente: alberi, massi e altri oggetti «apparivano dal nulla»
// camminando; poi: la dissolvenza a puntini sembrava sfocata, non coerente con la grafica → gli oggetti crescono) ───
// Gli oggetti con una distanza massima (cespugli, sassi, siepi, muretti, tronchi caduti…) crescono da zero alla loro
// misura negli ultimi metri prima di quella distanza (CRESCITA.quota della distanza, tra min e max m): nello shader,
// dal suolo in su, solidi e senza trasparenze; allontanandosi si rimpiccioliscono allo stesso modo. Le sagome diradate
// oltre 300 m crescono quando la densità a quella distanza supera la loro soglia. Il passaggio tra i modelli dello
// stesso oggetto (vicino → medio → sagoma) resta istantaneo. Il livello più lontano si assegna fino a
// CRESCITA.margine m oltre la sua distanza (≥ RIASSEGNA_DOPO): lì l'oggetto ha misura zero e non si disegna.
const CRESCITA = { quota: 0.12, min: 6, max: 30, margine: 13, comparsa: 0.08 };
const GLSL_CRESCITA = `
// Misura (0–1) di un oggetto che c'è fino a fin m dalla camera, a distanza d: piena fino all'inizio della fascia.
float kdCresci(float fin, float d) {
  float b = clamp(fin * ${CRESCITA.quota.toFixed(3)}, ${CRESCITA.min.toFixed(1)}, ${CRESCITA.max.toFixed(1)});
  return 1.0 - smoothstep(fin - b, fin, d);
}`;

// ─── Visuale pulita (richiesta dell'utente: nel bosco tronchi e chiome si mettevano tra la camera e il cavaliere) ───
// Sparisce solo ciò che copre davvero il cavaliere (seconda richiesta dell'utente: prima sparivano anche
// siepi, alberi e muretti di lato, a 3–4 m, che non coprivano niente). Ogni oggetto è approssimato con dei volumi nel
// suo sistema (ruotati e scalati come l'istanza): il tronco sotto la chioma e la chioma (o l'oggetto intero) divisa in
// FASCE_VISUALE fasce di altezza. Ogni volume è un cilindro verticale (alberi, cespugli, rocce: segue la sagoma rotonda
// o a cono, mentre una scatola «occupa» anche gli angoli vuoti) oppure, se la fascia è allungata (muretti), una
// scatola. Lo shader porta nel sistema dell'istanza i segmenti camera → piedi, busto e testa del cavaliere e controlla
// se attraversano i volumi, allargati di un margine. Sparisce solo chi li attraversa **tutti e tre**, cioè chi copre il
// cavaliere per intero (quarta richiesta dell'utente: bastava una linea, così un masso o una siepe bassa davanti al
// cavaliere spariva pur lasciandolo visibile, e spariva proprio mentre gli si arrivava addosso da scavalcare). Chi ne
// copre una o due resta: si vede il cavaliere e si vede l'ostacolo. La sparizione è netta (terza richiesta: la
// dissolvenza a puntini sembrava sfocata, incoerente con la grafica; niente stati a metà). I segmenti si fermano poco
// prima del cavaliere: il tronco contro cui sta camminando resta. Nessuna trasparenza e nessun discard: un oggetto
// nascosto ha i vertici fuori dallo schermo. Erba e felci a ridosso della camera si rimpiccioliscono. Il calcolo si fa
// solo per gli oggetti vicini alla linea camera→cavaliere e abbastanza alti da poter coprire la testa (vedi `cima`):
// un masso o un muretto più basso del cavaliere non sparisce mai e non costa nemmeno il calcolo.
// **Larghezza:** non basta che le tre linee siano coperte, perché passano per il centro del cavaliere: un tronco
// sottile a un metro da lui le interseca tutte e tre, ma lascia vedere il cavaliere tutt'attorno. Quindi per ogni linea
// si prende il volume più largo che la copre, e tra le tre il più stretto: l'oggetto sparisce solo se anche il più
// stretto, visto dalla camera, è largo almeno quanto il cavaliere (VISUALE.mezzaLarghezza). Così sparisce la chioma
// larga o la parete di roccia che lo nascondono davvero, mentre il tronco, il masso o la siepe che gli stanno addosso
// restano: si vede il cavaliere e si vede l'ostacolo che lo ferma (quarta richiesta dell'utente: «arrivo a toccare il
// masso, non posso proseguire, e il masso non si vede»).
// **Superamento:** sparisce solo ciò che il cavaliere ha già passato, cioè cosa ha il centro di qua da lui lungo l'asse
// camera→cavaliere. Un albero che ha ancora davanti resta intero anche quando la chioma, allargandosi, gli arriva sopra
// la testa e coprirebbe la vista: prima bastava quella a far sparire tutto l'albero, tronco compreso, mentre gli si
// andava contro (quinta richiesta dell'utente: «ci vado contro ma sparisce prima che ci vada a sbattere, così non
// capisco nemmeno contro cosa sto sbattendo»).
// Valori provabili dalla console: kd.vegetazione.cfgVisuale (x = margine, y = di quanto i segmenti si fermano prima
// del cavaliere, z = raggio attorno alla camera per erba e felci, w = mezza larghezza del cavaliere), in metri.

const VISUALE = { margine: 0.35, arretra: 0.4, vicino: 1.6, mezzaLarghezza: 0.45 };
const ALTEZZE_CAVALIERE = [0.15, 0.95, 1.75];   // m: piedi, busto, testa
const FASCE_VISUALE = 4;                         // fasce della chioma; più il tronco
const VOLUMI_VISUALE = FASCE_VISUALE + 1;
const ALLUNGATA = 1.4;                           // rapporto dei lati oltre il quale una fascia è una scatola

/**
 * Volumi per la visuale nel sistema della geometria (più `cima`, la quota del vertice più alto): il primo è il tronco
 * (sotto la chioma; vuoto se non c'è), poi
 * FASCE_VISUALE fasce della chioma (o dell'oggetto intero) di uguale altezza. La chioma comincia dove i vertici superano
 * metà del raggio orizzontale massimo. Per ogni volume: min e max (scatola) e, in `cil`, centro x, z, raggio e 1 se
 * cilindro / 0 se scatola. min > max = volume vuoto.
 */
const _volumi = new WeakMap();
function volumiVisuale(geo) {
  const p = geo.attributes.position;
  let rMax = 0, yTop = -Infinity;
  for (let i = 0; i < p.count; i++) { rMax = Math.max(rMax, Math.hypot(p.getX(i), p.getZ(i))); yTop = Math.max(yTop, p.getY(i)); }
  let yChioma = Infinity;
  for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) > 0.5 * rMax) yChioma = Math.min(yChioma, p.getY(i));
  const alta = Math.max(yTop - yChioma, 1e-3);
  const scatole = Array.from({ length: VOLUMI_VISUALE }, () => new THREE.Box3());
  const membri = Array.from({ length: VOLUMI_VISUALE }, () => []);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const metti = (k) => { scatole[k].expandByPoint(v); membri[k].push(i); };
    if (v.y < yChioma) { metti(0); continue; }
    const g = (v.y - yChioma) / alta * FASCE_VISUALE, f = Math.min(FASCE_VISUALE - 1, Math.floor(g));
    metti(f + 1);
    if (f > 0 && g - f < 1e-6) metti(f);         // vertice al confine: in entrambe le fasce, niente fessure
  }
  const min = [], max = [], cil = [];
  scatole.forEach((S, k) => {
    if (S.isEmpty()) {
      min.push(new THREE.Vector3(1, 1, 1)); max.push(new THREE.Vector3(-1, -1, -1)); cil.push(new THREE.Vector4());
      return;
    }
    min.push(S.min.clone()); max.push(S.max.clone());
    const lx = S.max.x - S.min.x, lz = S.max.z - S.min.z;
    const cx = (S.min.x + S.max.x) / 2, cz = (S.min.z + S.max.z) / 2;
    let r = 0;
    for (const i of membri[k]) r = Math.max(r, Math.hypot(p.getX(i) - cx, p.getZ(i) - cz));
    cil.push(new THREE.Vector4(cx, cz, r, Math.max(lx, lz) / Math.max(Math.min(lx, lz), 1e-3) > ALLUNGATA ? 0 : 1));
  });
  return { min, max, cil, raggio: rMax, cima: yTop };
}

/**
 * Aggiunge al materiale la visuale pulita e la crescita con la distanza. modo: 'pieno' (alberi, arbusti, rocce,
 * muretti: spariscono se coprono il cavaliere) | 'vicino' (erba, felci: si rimpiccioliscono a ridosso della camera).
 * `geo`: la geometria della mesh (solo 'pieno', per i volumi). `fine`: distanza massima dell'oggetto se questo è il
 * suo livello più lontano (cresce prima di quella distanza), altrimenti null.
 */
function conVisuale(mat, uni, modo, geo = null, fine = null) {
  // Volumi per geometria, calcolati una volta (le geometrie dei modelli sono condivise tra i blocchi).
  let vol = null;
  if (modo === 'pieno') { vol = _volumi.get(geo); if (!vol) { vol = volumiVisuale(geo); _volumi.set(geo, vol); } }
  const prima = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (sh, renderer) => {
    prima(sh, renderer);
    sh.uniforms.uCav = uni.uCav;
    sh.uniforms.uVisuale = uni.uVisuale;
    sh.uniforms.uVisCfg = uni.uVisCfg;
    if (vol) {
      sh.uniforms.uVol0 = { value: vol.min };
      sh.uniforms.uVol1 = { value: vol.max };
      sh.uniforms.uVolC = { value: vol.cil };
      sh.uniforms.uRaggio = { value: vol.raggio };
      sh.uniforms.uCima = { value: vol.cima };
    }
    if (fine !== null) sh.uniforms.uFine = { value: fine };
    // Misura dell'istanza: crescita con la distanza (livello più lontano) o, per erba e felci, a ridosso della camera
    const misura = modo === 'pieno' ? (fine !== null ? `
    {
      vec3 kdQ = (modelMatrix * instanceMatrix[3]).xyz;
      kdMisura = kdCresci(uFine, distance(kdQ.xz, cameraPosition.xz));
    }` : '') : `
    {
      vec3 kdQ = (modelMatrix * instanceMatrix[3]).xyz;
      kdMisura = mix(1.0, smoothstep(uVisCfg.z * 0.5, uVisCfg.z, distance(kdQ, cameraPosition)), uVisuale);
    }`;
    const calcolo = modo === 'pieno' ? `
      mat4 kdM = modelMatrix * instanceMatrix;
      vec3 kdO = kdM[3].xyz;
      vec3 kdS2 = vec3(dot(kdM[0].xyz, kdM[0].xyz), dot(kdM[1].xyz, kdM[1].xyz), dot(kdM[2].xyz, kdM[2].xyz));
      vec3 kdSc = sqrt(kdS2);
      vec2 kdAsse = uCav.xz - cameraPosition.xz;
      float kdL = length(kdAsse);
      vec2 kdU = kdAsse / max(kdL, 1e-3);
      vec2 kdRel = kdO.xz - cameraPosition.xz;
      float kdR = uRaggio * max(kdSc.x, kdSc.z) + uVisCfg.x;
      float kdT = dot(kdRel, kdU);
      // Un oggetto che non arriva all'altezza della testa non può coprirla, quindi non sparisce mai: la linea
      // camera → testa, tra i due, sta sempre sopra la più bassa delle due quote.
      float kdCima = kdO.y + uCima * kdSc.y + uVisCfg.x;
      float kdTesta = uCav.y + ${ALTEZZE_CAVALIERE[2].toFixed(2)};
      // Solo gli oggetti già superati dal cavaliere (centro di qua da lui) e che stanno tra lui e la camera: un albero
      // che ha ancora davanti non sparisce mai, nemmeno quando la chioma gli arriva sopra la testa (quinta richiesta
      // dell'utente: «ci vado contro e sparisce prima che ci sbatta, non capisco contro cosa sto sbattendo»).
      if (uVisuale > 0.0 && kdMisura > 0.0 && kdCima > min(cameraPosition.y, kdTesta)
        && kdT > -kdR && kdT < kdL - uVisCfg.y && abs(dot(kdRel, vec2(-kdU.y, kdU.x))) < kdR + 1.0) {
        // Segmenti nel sistema dell'istanza: colonne ortogonali (rotazione per scala lungo gli assi)
        vec3 kdA = cameraPosition - kdO;
        vec3 kdPa = vec3(dot(kdA, kdM[0].xyz), dot(kdA, kdM[1].xyz), dot(kdA, kdM[2].xyz)) / kdS2;
        vec3 kdFine = vec3(uCav.x - kdU.x * uVisCfg.y, 0.0, uCav.z - kdU.y * uVisCfg.y) - kdO;
        vec3 mg = vec3(uVisCfg.x) / kdSc;
        float mr = uVisCfg.x / (0.5 * (kdSc.x + kdSc.z));
        // Sparisce solo se copre tutte e tre le altezze (piedi, busto, testa) e se anche la più stretta delle tre
        // coperture è larga quanto il cavaliere: un tronco sottile addosso a lui copre le tre linee ma non lui.
        float kdLargo = 1e9;                    // larghezza (m) della copertura più stretta
        float kdScOr = 0.5 * (kdSc.x + kdSc.z);
        for (int i = 0; i < 3; i++) {
          vec3 kdB = kdFine + vec3(0.0, uCav.y + (i == 0 ? ${ALTEZZE_CAVALIERE[0].toFixed(2)} : i == 1 ? ${ALTEZZE_CAVALIERE[1].toFixed(2)} : ${ALTEZZE_CAVALIERE[2].toFixed(2)}), 0.0);
          vec3 kdPb = vec3(dot(kdB, kdM[0].xyz), dot(kdB, kdM[1].xyz), dot(kdB, kdM[2].xyz)) / kdS2;
          float kdW = 0.0;                      // il volume più largo che copre questa linea
          for (int f = 0; f < ${VOLUMI_VISUALE}; f++) {
            if (kdSegVolume(kdPa, kdPb, uVol0[f] - mg, uVol1[f] + mg, uVolC[f], mr)) kdW = max(kdW, uVolC[f].z * kdScOr + uVisCfg.x);
          }
          if (kdW <= 0.0) { kdLargo = 0.0; break; }   // una linea scoperta basta: l'oggetto resta
          kdLargo = min(kdLargo, kdW);
        }
        // Larghezza apparente: l'oggetto deve coprire almeno quanto il cavaliere alla sua distanza
        kdNascosto = kdLargo > 0.0 && kdLargo * kdL >= uVisCfg.w * max(length(kdRel), 0.2);
      }` : '';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
uniform vec3 uCav;
uniform float uVisuale;
uniform vec4 uVisCfg;${fine !== null ? `
uniform float uFine;     // distanza massima dell'oggetto (livello più lontano)
${GLSL_CRESCITA}` : ''}${vol ? `
uniform vec3 uVol0[${VOLUMI_VISUALE}], uVol1[${VOLUMI_VISUALE}];
uniform vec4 uVolC[${VOLUMI_VISUALE}];
uniform float uRaggio, uCima;
// Il segmento p→q attraversa il volume? s0, s1: scatola già allargata (vuota se s0 > s1); c: centro x, z, raggio,
// 1 = cilindro verticale tra s0.y e s1.y (raggio allargato di mr) / 0 = la scatola stessa.
bool kdSegVolume(vec3 p, vec3 q, vec3 s0, vec3 s1, vec4 c, float mr) {
  if (any(greaterThan(s0, s1))) return false;
  vec3 d = q - p;
  d += step(abs(d), vec3(1e-5)) * 1e-5;
  vec3 t0 = (s0 - p) / d, t1 = (s1 - p) / d;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  if (c.w < 0.5) return max(max(tmin.x, tmin.y), max(tmin.z, 0.0)) <= min(min(tmax.x, tmax.y), min(tmax.z, 1.0));
  // cilindro: tratto in cui la quota sta nella fascia ∩ tratto in cui la distanza orizzontale è entro il raggio
  float a0 = max(tmin.y, 0.0), a1 = min(tmax.y, 1.0);
  vec2 w = p.xz - c.xy;
  float r = c.z + mr;
  float A = dot(d.xz, d.xz), B = dot(w, d.xz), C = dot(w, w) - r * r;
  float D = B * B - A * C;
  if (D < 0.0) return false;
  float sq = sqrt(D);
  return max(a0, (-B - sq) / A) <= min(a1, (-B + sq) / A);
}` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
    float kdMisura = 1.0;${misura}
    transformed *= kdMisura;                // dal suolo in su (origine dell'oggetto a terra)`)
      .replace('#include <project_vertex>', `#include <project_vertex>
    {
      bool kdNascosto = kdMisura <= 1e-4;${calcolo}
      if (kdNascosto) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // non si disegna: fuori dallo schermo
    }`);
  };
  const chiave = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${chiave()}|kd-visuale-${modo}-10${fine !== null ? '-cresce' : ''}`;
  return mat;
}

/**
 * Oggetto 3D della vegetazione del blocco.
 * @param {object} pos  esito di posizionaVegetazione (tipi, suolo, erbaAttorno, ms, msCampi)
 * @param {object} [terrain]  terreno della Scena: riceve il suolo (lettiera, fango) e dà il colore all'erba
 * @returns {{ oggetto: THREE.Group, aggiorna: (x: number, z: number, t?: number) => void, conteggi: Object<string, number>,
 *   totale: number, msPosiziona: number, msCampi: number, msCostruzione: number, statistiche: () => object }}
 */
// ─── Ombre finte e piede scuro (richiesta dell'utente: gli oggetti sembravano sospesi sopra il terreno) ───
// Nel gioco non ci sono ombre proiettate (costerebbero un secondo disegno della scena). Al loro posto due texture del
// blocco lette dallo shader del suolo (terrain.js, materialeSuolo): l'ombra di ogni albero, cespuglio e roccia, a
// macchia sfumata spostata dalla parte opposta al sole e allungata quando il sole è basso (ridisegnata quando il sole si
// sposta, a pezzi su più fotogrammi); e il piede scuro attorno al punto di contatto, fisso. Una lettura per pixel.

/** Per tipo: altezza del centro della chioma o dell'oggetto (h), raggio (r), mezza altezza (v), ombra (a), piede (p, m). */
const FORMA_OMBRA = {
  latifoglia: { h: 7.6, r: 3.6, v: 3.0, a: 0.75, p: 1.6 }, conifera: { h: 7.0, r: 2.6, v: 6.0, a: 0.8, p: 1.4 },
  pino: { h: 10.2, r: 4.0, v: 1.3, a: 0.7, p: 1.4 }, riva: { h: 10.5, r: 2.0, v: 5.0, a: 0.7, p: 1.4 },
  secco: { h: 5.0, r: 1.8, v: 2.5, a: 0.3, p: 1.0 }, cespuglio: { h: 0.55, r: 1.0, v: 0.6, a: 0.6, p: 1.2 },
  'arbusto alto': { h: 0.35, r: 1.3, v: 0.4, a: 0.6, p: 1.4 }, sterpo: { h: 0.5, r: 0.6, v: 0.5, a: 0.3, p: 0.6 },
  canne: { h: 1.0, r: 0.45, v: 1.0, a: 0.4, p: 0.6 }, sasso: { h: 0.1, r: 0.35, v: 0.15, a: 0.6, p: 0.45 },
  masso: { h: 0.4, r: 1.3, v: 0.8, a: 0.7, p: 1.6 }, affioramento: { h: 0.2, r: 3.0, v: 0.6, a: 0.6, p: 3.2 },
  rupe: { h: 1.6, r: 1.3, v: 1.6, a: 0.7, p: 1.6 }, guglia: { h: 2.2, r: 0.8, v: 2.2, a: 0.7, p: 1.1 },
  tronco: { h: 0.25, r: 1.6, v: 0.3, a: 0.5, p: 1.8 }, muretto: { h: 0.45, r: 1.2, v: 0.5, a: 0.55, p: 1.3 },
  siepe: { h: 1.0, r: 1.1, v: 1.2, a: 0.65, p: 1.3 }, mucchio: { h: 0.2, r: 0.7, v: 0.25, a: 0.5, p: 0.9 },
};
// Contatto (prova): cerchio di lettiera (o di terra scura, `terra`) attorno al piede, raggio r·p·s, forza 0–1.
const CERCHI_CONTATTO = {
  latifoglia: { r: 1.35, forza: 0.95 }, conifera: { r: 1.45, forza: 0.95 }, pino: { r: 1.3, forza: 0.85 },
  riva: { r: 1.2, forza: 0.8 }, secco: { r: 1.2, forza: 0.7 }, cespuglio: { r: 1.0, forza: 0.6 },
  'arbusto alto': { r: 1.0, forza: 0.6 }, siepe: { r: 1.05, forza: 0.6 }, tronco: { r: 0.9, forza: 0.6 },
  sasso: { r: 1.15, forza: 0.8, terra: true }, masso: { r: 1.12, forza: 0.85, terra: true },
  affioramento: { r: 1.08, forza: 0.8, terra: true }, rupe: { r: 1.15, forza: 0.85, terra: true },
  guglia: { r: 1.2, forza: 0.85, terra: true }, muretto: { r: 1.1, forza: 0.6, terra: true },
};
// `ms`: tempo per fotogramma del ricalcolo delle ombre del sole (misura, 18/12/2026: 8000 oggetti per fotogramma costavano
// ~10 ms, e la prima volta tutti insieme 46 ms nel bosco: scatti di «vegetazione: aggiorna»).
// forza 0,5 → 0,3 il 20/12/2026 (sottobosco più chiaro, richiesta dell'utente).
const OMBRE = { lato: 1024, latoPiede: 2048, rifaiGradi: 5, ms: 2, forza: 0.3, piede: 0.42 };

// Le ombre si calcolano in JavaScript su un array di byte (texture a un canale), NON con una tela 2D: con la tela e
// il modo «lighten» il browser lavora sulla GPU e copia l'immagine intera per ogni oggetto; con ~78 000 oggetti un
// fotogramma superava i 2 s e Windows resettava la GPU (WebGL CONTEXT_LOST, seme 570549, dopo la PR #116).

/** Texture a un canale (rosso) da un array di byte, senza mipmap. */
function texturaCanale(dati, lato) {
  const t = new THREE.DataTexture(dati, lato, lato, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/**
 * Stampa un'ellisse sfumata (massimo con il contenuto) in `buf` (lato × lato byte). Centro (cx, cz) e semiassi
 * a (lungo la direzione ux, uz) e b in pixel; `forza` 0–1.
 */
function stampa(buf, lato, cx, cz, a, b, ux, uz, forza) {
  const R = Math.max(a, b), x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(lato - 1, Math.ceil(cx + R));
  const z0 = Math.max(0, Math.floor(cz - R)), z1 = Math.min(lato - 1, Math.ceil(cz + R));
  if (x0 > x1 || z0 > z1) return;
  const ia = 1 / Math.max(a, 0.5), ib = 1 / Math.max(b, 0.5), f = forza * 255;
  for (let z = z0; z <= z1; z++) {
    const dz = z + 0.5 - cz, riga = z * lato;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const u = (dx * ux + dz * uz) * ia, w = (-dx * uz + dz * ux) * ib, t = u * u + w * w;
      if (t >= 1) continue;
      const v = f * (t < 0.3 ? 1 : (1 - t) / 0.7);
      if (v > buf[riga + x]) buf[riga + x] = v;
    }
  }
}

/**
 * Ombre del blocco. `oggetti`: Float32Array [x, z, s, tipo…] (coordinate locali). Restituisce le due texture e
 * `passo(sole)`: avanza il calcolo delle ombre del sole (a pezzi) e, quando ha finito, aggiorna la texture.
 */
function* creaOmbre(oggetti, forme, half, stanco = () => false, pausa = null) {
  const n = oggetti.length / 4;
  // Piede: fisso, calcolato subito (a pezzi se `pausa`: generatore, si usa con yield*).
  const LP = OMBRE.latoPiede, kp = LP / (2 * half), bp = new Uint8Array(LP * LP);
  for (let i = 0; i < n; i++) {
    const f = forme[oggetti[i * 4 + 3]], r = f.p * oggetti[i * 4 + 2] * kp;
    stampa(bp, LP, (oggetti[i * 4] + half) * kp, (oggetti[i * 4 + 1] + half) * kp, r, r, 1, 0, 0.85);
    if (pausa && (i & 511) === 511 && stanco()) yield* pausa();
  }
  const piede = texturaCanale(bp, LP);
  // Contatto oggetti–terreno (prova): lettiera (r) ai piedi di alberi e arbusti, terra scura (g) attorno alle rocce.
  let contatto = null;
  if (SUOLO_PROVA) {
    const bl = new Uint8Array(LP * LP), bt = new Uint8Array(LP * LP);
    for (let i = 0; i < n; i++) {
      const f = forme[oggetti[i * 4 + 3]], C = f.c;
      if (!C) continue;
      const r = C.r * f.p * oggetti[i * 4 + 2] * kp;
      if (r < 0.6) continue;
      stampa(C.terra ? bt : bl, LP, (oggetti[i * 4] + half) * kp, (oggetti[i * 4 + 1] + half) * kp, r, r, 1, 0, C.forza);
      if (pausa && (i & 511) === 511 && stanco()) yield* pausa();
    }
    const rg = new Uint8Array(LP * LP * 2);
    for (let i = 0; i < LP * LP; i++) { rg[i * 2] = bl[i]; rg[i * 2 + 1] = bt[i]; }
    contatto = new THREE.DataTexture(rg, LP, LP, THREE.RGFormat, THREE.UnsignedByteType);
    contatto.minFilter = contatto.magFilter = THREE.LinearFilter;
    contatto.generateMipmaps = false;
    contatto.needsUpdate = true;
  }
  // Sole: due array, uno mostrato e uno in lavorazione.
  const L = OMBRE.lato, ko = L / (2 * half);
  const buf = [new Uint8Array(L * L), new Uint8Array(L * L)];
  const sole = texturaCanale(buf[0], L);
  let mostrato = 0, lavoro = null, disegnato = null;
  // `quanti`: oggetti da stampare in questa chiamata (preparaOmbre a pezzi); senza, fino a OMBRE.ms ms.
  // Restituisce true se il lavoro è ancora in corso.
  function passo(dir, quanti = 0) {
    if (!lavoro) {
      if (dir.y < 0.03) return false;
      if (disegnato && disegnato.angleTo(dir) < OMBRE.rifaiGradi * Math.PI / 180) return false;
      const b = buf[1 - mostrato];
      b.fill(0);
      const dx = -dir.x, dz = -dir.z, l = Math.hypot(dx, dz) || 1;
      const cot = Math.min(4, Math.sqrt(1 - dir.y * dir.y) / Math.max(dir.y, 0.05));
      lavoro = { b, i: 0, ux: dx / l, uz: dz / l, cot, dir: dir.clone() };
    }
    // A pezzi, sempre: `quanti` oggetti (preparaOmbre, nel caricamento), altrimenti fino a OMBRE.ms ms per fotogramma.
    const { b, ux, uz, cot } = lavoro, t0 = performance.now();
    let fine = quanti ? Math.min(n, lavoro.i + quanti) : n;
    for (let i = lavoro.i; i < fine; i++) {
      if (!quanti && (i & 63) === 63 && performance.now() - t0 > OMBRE.ms) { fine = i + 1; }
      const f = forme[oggetti[i * 4 + 3]], s = oggetti[i * 4 + 2];
      const sposta = f.h * s * cot, a = (f.r * s + f.v * s * cot) * ko, r = f.r * s * ko;
      const cx = (oggetti[i * 4] + ux * sposta + half) * ko, cz = (oggetti[i * 4 + 1] + uz * sposta + half) * ko;
      stampa(b, L, cx, cz, a, r, ux, uz, f.a);
    }
    lavoro.i = fine;
    if (fine >= n) {                         // finito: si mostra l'array nuovo
      mostrato = 1 - mostrato;
      sole.image.data = buf[mostrato];
      sole.needsUpdate = true;
      disegnato = lavoro.dir;
      lavoro = null;
    }
    return !!lavoro;
  }
  return { sole, piede, contatto, passo, oggetti: n };
}

export function creaVegetazione(pos, terrain = null, renderer = null) {
  return finisci(creaVegetazioneAPezzi(pos, terrain, renderer, Infinity));
}

/**
 * creaVegetazione a pezzi (passo 9 di M7): generatore che fa `yield` ogni ~`budget` ms e alla fine restituisce lo
 * stesso oggetto, pronto ma non ancora in scena. Il caricamento sulla scheda (compileAsync, initTexture) resta a chi
 * chiama. Nota: assegna subito al terreno gli attributi aSuolo e aCampi (prima del primo yield).
 */
export function* creaVegetazioneAPezzi(pos, terrain = null, renderer = null, budget = 2.5) {
  const t0 = performance.now();
  let tPezzo = t0, attesa = 0;
  const stanco = () => performance.now() - tPezzo > budget;
  function* pausa() { const ty = performance.now(); yield; tPezzo = performance.now(); attesa += tPezzo - ty; }
  const oggetto = new THREE.Group();
  oggetto.name = 'vegetazione';
  const modelli = modelliCondivisi();

  // Suolo: lettiera sotto il bosco e fango vicino all'acqua (shader del terreno, terrain.js).
  const superficie = terrain?.mesh.getObjectByName('terreno-superficie');
  const nVertici = terrain ? terrain.meta.cols * terrain.meta.rows : 0;
  let coloriTerreno = null;
  // Con le celle fini lungo le strade (terrain.js, magliaFine) i vertici in più seguono quelli della griglia: si estende.
  const nSup = superficie?.geometry.attributes.position.count ?? 0;
  const estendi = (a, k) => (nSup > nVertici && terrain.estendiVertici ? terrain.estendiVertici(a, k) : a);
  if (superficie && pos.suolo && (nSup === nVertici || (nSup > nVertici && terrain.estendiVertici))) {
    superficie.geometry.setAttribute('aSuolo', new THREE.BufferAttribute(estendi(pos.suolo, 4), 4));
    // Campi coltivati: coordinate degli appezzamenti per vertice (PARCELLE, vegetazione.js).
    if (pos.aCampi) superficie.geometry.setAttribute('aCampi', new THREE.BufferAttribute(estendi(pos.aCampi, 4), 4));
    const uOrti = superficie.material?.userData?.uniformi?.uOrti;
    if (uOrti) uOrti.value = pos.campi?.orti || 0;     // raggio degli orti (PARCELLE.orti, tipoFondo)
    // Fondi coltivati del blocco (vegetazione.js, fondoColtivato): una texture R8 LATO_FONDI².
    const uni = superficie.material?.userData?.uniformi;
    if (uni?.uFondi && pos.fondi) {
      const t = new THREE.DataTexture(pos.fondi.dati, LATO_FONDI, LATO_FONDI, THREE.RedFormat, THREE.UnsignedByteType);
      t.magFilter = t.minFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      t.userData.fondi = true;
      if (uni.uFondi.value?.userData?.fondi) uni.uFondi.value.dispose();   // non la texture nera condivisa
      uni.uFondi.value = t;
      uni.uFondi0.value.set(pos.fondi.i0, pos.fondi.j0);
      if (!superficie.material.userData.liberaFondi) {
        superficie.material.userData.liberaFondi = true;
        superficie.material.addEventListener('dispose', () => { if (uni.uFondi.value?.userData?.fondi) uni.uFondi.value.dispose(); });
      }
    }
    coloriTerreno = superficie.geometry.attributes.color?.array || null;
  }

  // Uniformi del suolo del blocco (contatto oggetti–terreno: CONTATTO, solo con la prova)
  const uniSuoloBlocco = superficie?.material?.userData?.uniformi || null;

  // Uniformi condivise da tutti i materiali della vegetazione (visuale pulita)
  const uniVis = {
    uCav: { value: new THREE.Vector3() },
    uVisuale: { value: 0 },                   // 0 finché non arriva la posizione del cavaliere
    uVisCfg: { value: new THREE.Vector4(VISUALE.margine, VISUALE.arretra, VISUALE.vicino, VISUALE.mezzaLarghezza) },
  };
  const uniDirada = { value: new THREE.Vector2(SAGOME_DIRADA.da, 0) };

  // Sagome: atlante (serve il renderer) e mesh delle sagome del blocco, comune a tutti gli alberi.
  let atlante = null, matSagome = null, matLontane = null, sagomeBlocco = null;
  if (renderer) {
    atlante = atlanteCondiviso(renderer, modelli.sorgentiSagome);
    matSagome = materialeSagome(atlante.texture, uniDirada, atlante.poligoni);
    const nAlberi = Object.values(pos.tipi).filter((t) => t.gruppo === 'alberi').reduce((s, t) => s + t.n, 0);
    sagomeBlocco = meshSagome(matSagome, nAlberi, 'vegetazione-sagome');
    oggetto.add(sagomeBlocco);
  }
  if (stanco()) yield* pausa();
  const halfBlocco = terrain ? terrain.half : 1000;
  uniDirada.value.y = Math.log(SAGOME_DIRADA.bordo) / Math.log(SAGOME_DIRADA.da / halfBlocco) / 2;

  const tipi = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  for (const [nome, t] of Object.entries(pos.tipi)) {
    const livelli = modelli[nome];
    if (!livelli || !t.n) continue;
    if (stanco()) yield* pausa();
    // Matrici e colori di tutte le istanze, calcolati una volta.
    const matrici = new Float32Array(t.n * 16), colori = new Float32Array(t.n * 3), xz = new Float32Array(t.n * 2);
    const varia = new Float32Array(t.n);
    const [lo, hi, giallo] = TONO[t.gruppo] || [0.9, 1.1, 0];
    const roccia = t.gruppo === 'rocce', albero = t.gruppo === 'alberi', muro = t.gruppo === 'muri';
    for (let k = 0; k < t.n; k++) {
      const d = t.dati, o = k * STRIDE;
      const s = d[o + 3], rot = d[o + 4], v = d[o + 5];
      p.set(d[o], d[o + 1] + (roccia ? -affondaMatrice(s) : nome === 'siepe' ? -0.12 * s : 0), d[o + 2]);
      // Rocce inclinate; alberi e arbusti tra slanciati e tozzi, larghi e stretti, con un'inclinazione minima.
      const v2 = (v * 7.13) % 1, v3 = (v * 3.71) % 1;
      const eretta = ERETTE.has(nome);
      e.set(eretta ? (v - 0.5) * 0.12 : roccia ? (v - 0.5) * 0.5 : (v2 - 0.5) * 0.06, rot, eretta ? (v3 - 0.5) * 0.1 : roccia ? (v3 - 0.5) * 0.4 : (v3 - 0.5) * 0.06);
      q.setFromEuler(e);
      const v4 = (v * 17.31) % 1;              // altezza indipendente dalla larghezza (richiesta dell'utente)
      // Alberi: taglie da `misureAlbero` (altezza molto varia, larghezza che cresce più in fretta: vedi TAGLIE);
      // arbusti e rocce come prima.
      const mA = albero ? misureAlbero(v) : null;
      // Cespugli: altezze molto diverse fra un esemplare e l'altro (utente, 22/12/2026: «altezze differenti»).
      const alto = eretta ? 0.9 + 0.2 * v : roccia ? 0.55 + 0.7 * v : (albero ? mA.alto : nome === 'cespuglio' ? 0.55 + 1.05 * v4 : 0.85 + 0.3 * v4);
      const largo = eretta ? 0.8 + 0.4 * v3 : roccia ? 0.7 + 0.8 * v3 : albero ? mA.largo : 0.8 + 0.45 * v3;
      sc.set(s * largo, s * alto, s * (roccia ? 0.7 + 0.7 * v2 : albero ? mA.spessore : largo * (0.9 + 0.2 * v2)));
      if (muro) {                              // muretti: diritti, lungo il confine, solo un po' più alti o bassi
        e.set(0, rot, 0); q.setFromEuler(e);
        p.y = d[o + 1] - 0.08;
        sc.set(s, s * (0.88 + 0.24 * v4), s);
      }
      m4.compose(p, q, sc).toArray(matrici, k * 16);
      xz[k * 2] = d[o]; xz[k * 2 + 1] = d[o + 2];
      varia[k] = (v * 11.37) % 1;
      const b = lo + (hi - lo) * ((v * 13) % 1);
      if (roccia) {                            // grigi caldi (bruni) e freddi (azzurrini), chiari e scuri
        const w = (v * 5.3) % 1 - 0.5;
        _c.setRGB(b * (1 + 0.12 * w), b * (1 + 0.03 * w), b * (1 - 0.12 * w));
      } else _c.setRGB(b, b, b).lerp(GIALLO, giallo * ((v * 5) % 1));
      colori[k * 3] = _c.r; colori[k * 3 + 1] = _c.g; colori[k * 3 + 2] = _c.b;
      if ((k & 1023) === 1023 && stanco()) yield* pausa();
    }
    // Sagome per albero (livello lontano): posizione, lato e tessera.
    const lSagoma = livelli.findIndex((L) => L.sagoma);
    let sag = null, caso = null;
    if (lSagoma >= 0 && atlante) {
      const tess = livelli[lSagoma].sagoma;
      sag = new Float32Array(t.n * 5);
      caso = new Float32Array(t.n);
      for (let k = 0; k < t.n; k++) {
        const ox = t.dati[k * STRIDE], oz = t.dati[k * STRIDE + 2];
        caso[k] = (Math.abs(Math.sin(ox * 12.9898 + oz * 78.233) * 43758.5453)) % 1;   // fisso per albero
        const o = k * STRIDE, ti = tess[Math.floor(varia[k] * tess.length)];
        const alto = 0.72 + 0.56 * ((t.dati[o + 5] * 17.31) % 1);
        sag.set([t.dati[o], t.dati[o + 1], t.dati[o + 2], atlante.lato[ti] * t.dati[o + 3] * alto, ti], k * 5);
        if ((k & 1023) === 1023 && stanco()) yield* pausa();
      }
    }
    if (stanco()) yield* pausa();
    const mesh = [];
    for (let li = 0; li < livelli.length; li++) {
      const L = livelli[li], ml = [];
      mesh.push(ml);
      if (L.sagoma) continue;
      for (let vi = 0; vi < L.varianti.length; vi++) {
        const geo = L.varianti[vi];
        // Il livello più lontano, se finisce a una distanza, fa crescere l'oggetto prima di quella distanza
        const fine = li === livelli.length - 1 && Number.isFinite(L.fino) ? L.fino : null;
        const base = L.trama ? materialeGrana() : new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !!L.piatto });
        const m = new THREE.InstancedMesh(geo,
          conContatto(conVisuale(base, uniVis, 'pieno', geo, fine),
            uniSuoloBlocco, nome, geo), t.n);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(t.n * 3), 3);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;                 // le istanze coprono tutto il blocco
        m.count = 0;
        m.visible = false;
        m.name = `vegetazione-${nome}-${L.fino}-${vi}`;
        oggetto.add(m);
        ml.push(m);
        if (stanco()) yield* pausa();
      }
    }
    tipi.push({ nome, n: t.n, livelli, mesh, matrici, colori, xz, varia, lSagoma, sag, caso });
    if (stanco()) yield* pausa();
  }

  // Ombre finte e piede scuro nello shader del suolo (solo il mondo generato: materialeSuolo).
  const uniSuolo = superficie?.material?.userData?.uniformi;
  let ombre = null;
  if (uniSuolo && terrain) {
    const nomi = Object.keys(FORMA_OMBRA), forme = nomi.map((k) => ({ ...FORMA_OMBRA[k], c: CERCHI_CONTATTO[k] }));
    const lista = [];
    for (let ti = 0; ti < nomi.length; ti++) {
      const t = pos.tipi[nomi[ti]];
      if (!t) continue;
      for (let k = 0; k < t.n; k++) {
        lista.push(t.dati[k * STRIDE], t.dati[k * STRIDE + 2], t.dati[k * STRIDE + 3], ti);
        if ((k & 2047) === 2047 && stanco()) yield* pausa();
      }
    }
    if (stanco()) yield* pausa();
    ombre = yield* creaOmbre(Float32Array.from(lista), forme, terrain.half, stanco, pausa);
    uniSuolo.uOmbre.value = ombre.sole;
    uniSuolo.uPiede.value = ombre.piede;
    if (ombre.contatto && uniSuolo.uContatto) {
      // Letta solo nella cottura del colore (terrain.js, SUOLO_CONTATTO): dopo la cottura del blocco non serve più.
      uniSuolo.uContatto.value = ombre.contatto;
      superficie.material.defines = { ...(superficie.material.defines || {}), SUOLO_CONTATTO: '' };
      superficie.material.needsUpdate = true;
      superficie.material.addEventListener('dispose', () => ombre.contatto.dispose());
    }
    uniSuolo.uOmbreForza.value.set(0, OMBRE.piede);
  }

  // Erba e felci attorno alla camera: ricalcolate ogni pochi metri (posizionamento deterministico, js/mondo).
  const rnd = casuale(77);
  const vicini = {
    erba: { geo: ciuffoErba(rnd), fili: true, ...VICINO.erba },
    felce: { geo: felce(rnd), fili: true, ...VICINO.felce },
    ciottolo: { geo: unisci([rocciaSpigolosa(0.12, rnd, { dettaglio: 0, tagli: 5, y: 0.02, sy: 0.6 })]), piatto: true, ...VICINO.ciottolo },
  };
  for (const [nome, V] of Object.entries(vicini)) {
    V.mesh = new THREE.InstancedMesh(V.geo, conContatto(V.fili
      ? conVisuale(materialeFili({ vertexColors: true }), uniVis, 'vicino')
      : new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !!V.piatto }), uniSuoloBlocco, nome, V.geo), V.max);
    V.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    V.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(V.max * 3), 3);
    V.mesh.frustumCulled = false;
    V.mesh.count = 0;
    V.mesh.visible = false;
    V.mesh.name = `vegetazione-${nome}`;
    oggetto.add(V.mesh);
  }
  const half = terrain ? terrain.half : 1000, cell = terrain ? terrain.meta.cellSize : 1, cols = terrain ? terrain.meta.cols : 0;
  const ERBA_TAVULLIA = new THREE.Color('#8a9a4a');
  /** Colore del terreno sotto (bilineare sui colori dei vertici), per l'erba. */
  function coloreSotto(out, lx, lz) {
    if (!coloriTerreno) return out.copy(ERBA_TAVULLIA);
    const fx = Math.min(cols - 1.001, Math.max(0, (lx + half) / cell)), fz = Math.min(cols - 1.001, Math.max(0, (lz + half) / cell));
    const c0 = Math.floor(fx), r0 = Math.floor(fz), u = fx - c0, w = fz - r0;
    const i00 = (r0 * cols + c0) * 3, i10 = i00 + 3, i01 = i00 + cols * 3, i11 = i01 + 3, A = coloriTerreno;
    for (let k = 0; k < 3; k++) {
      const v = (A[i00 + k] * (1 - u) + A[i10 + k] * u) * (1 - w) + (A[i01 + k] * (1 - u) + A[i11 + k] * u) * w;
      if (k === 0) out.r = v; else if (k === 1) out.g = v; else out.b = v;
    }
    return out;
  }
  // Generatore: per ogni tipo, il cerchio a fasce di righe (`VICINO_FASCE`, misura: l'erba di un colpo fino a 21 ms
  // sulla CPU attorno alla rocca), poi le istanze in un buffer a parte, a pezzi; alla fine si copiano nella mesh
  // tutte insieme (niente fotogrammi con mezza erba).
  const VICINO_FASCE = { erba: 48, felce: 10, ciottolo: 16 }, VICINO_PEZZO = 1000;   // fasce più strette: nel borgo una fascia arrivava a 8–9 ms (18/12/2026)
  const tempVicini = Object.fromEntries(Object.entries(vicini).map(([k, V]) => [k, { m: new Float32Array(V.max * 16), c: new Float32Array(V.max * 3) }]));
  function* generaVicini(cx, cz, ax = cx, az = cz) {
    for (const nome of Object.keys(vicini)) {
      const V = vicini[nome], nF = VICINO_FASCE[nome] || 4, parti = [];
      const minuti = nome === 'ciottolo' && SUOLO_PROVA, corta = nome === 'erba' && SUOLO_PROVA;
      for (let f = 0; f < nF; f++) {
        const e = pos.erbaAttorno(cx, cz, minuti ? { [nome]: V.raggio, minuto: MINUTI.raggio } : { [nome]: V.raggio }, [f, nF]);
        parti.push(e[nome]);
        if (minuti && e.minuto) parti.push(e.minuto);
        if (corta) { const c = pos.erbaAttorno(ax, az, { corta: CORTA.raggio }, [f, nF]).corta; if (c) parti.push(c); }
        yield;
      }
      const am = tempVicini[nome].m, ac = tempVicini[nome].c;
      let j = 0, passi = 0;
      for (const T of parti) {
        for (let k = 0; k < T.n && j < V.max; k++) {
          if (++passi % VICINO_PEZZO === 0) yield;
          const o = k * STRIDE, x = T.dati[o], z = T.dati[o + 2];
          const dist = T.corta ? Math.hypot(x - ax, z - az) : Math.hypot(x - cx, z - cz), R = T.corta ? CORTA.raggio : V.raggio;
          if (dist > R) continue;
          // Dissolvenza: verso il limite i ciuffi si rimpiccioliscono (niente bordo netto che avanza).
          const f = 1 - Math.min(1, Math.max(0, (dist - 0.7 * R) / (0.3 * R)));
          if (f <= 0.05) continue;
          const sz = T.dati[o + 3] * f, v = T.dati[o + 5];
          if (T.corta && dist > CORTA.rado) {    // erba corta più rada verso il bordo (scelta fissa per ciuffo)
            const tieni = 1 - (1 - CORTA.radi) * (dist - CORTA.rado) / (CORTA.raggio - CORTA.rado);
            if ((v * 53.37) % 1 > tieni) continue;
          }
          if (T.forma) {                         // oggetti minuti (prova del suolo)
            minuto(T.forma[k], x, T.dati[o + 1], z, f, T.dati[o + 4], v, am, j);
            ac[j * 3] = _c.r; ac[j * 3 + 1] = _c.g; ac[j * 3 + 2] = _c.b;
            j++;
            continue;
          }
          p.set(x, T.dati[o + 1], z);
          q.setFromAxisAngle(_v.set(0, 1, 0), T.dati[o + 4]);
          if (T.corta) {                         // erba corta: bassa e larga (prova del suolo)
            const l = sz * (CORTA.largo[0] + (CORTA.largo[1] - CORTA.largo[0]) * ((v * 7.13) % 1));
            sc.set(l, sz * (CORTA.alto[0] + (CORTA.alto[1] - CORTA.alto[0]) * v), l);
          } else sc.set(sz, sz * (0.8 + 0.5 * v), sz);
          m4.compose(p, q, sc).toArray(am, j * 16);
          if (nome === 'erba') coloreSotto(_c, x, z).multiplyScalar(1.15 + 0.25 * v);
          else if (nome === 'ciottolo') { const b = 0.65 + 0.5 * v, w = (v * 7.7) % 1 - 0.5; _c.setRGB(b * (1 + 0.1 * w), b, b * (1 - 0.1 * w)); }
          else _c.setRGB(0.85 + 0.3 * v, 0.85 + 0.3 * v, 0.85 + 0.2 * v);
          ac[j * 3] = _c.r; ac[j * 3 + 1] = _c.g; ac[j * 3 + 2] = _c.b;
          j++;
        }
      }
      V.mesh.instanceMatrix.array.set(am.subarray(0, j * 16));
      V.mesh.instanceColor.array.set(ac.subarray(0, j * 3));
      V.mesh.count = j;
      V.mesh.visible = j > 0;
      V.mesh.instanceMatrix.clearUpdateRanges(); V.mesh.instanceMatrix.addUpdateRange(0, j * 16);
      V.mesh.instanceColor.clearUpdateRanges(); V.mesh.instanceColor.addUpdateRange(0, j * 3);
      V.mesh.instanceMatrix.needsUpdate = true;
      V.mesh.instanceColor.needsUpdate = true;
      yield;
    }
  }
  /** Oggetto minuto `forma` (FORME_MINUTI) in (x, y, z): matrice in am[j] e colore in _c. */
  function minuto(forma, x, y, z, f, rot, v, am, j) {
    const F = FORME_MINUTI[forma], v2 = (v * 7.13) % 1, v3 = (v * 3.71) % 1, v4 = (v * 17.31) % 1;
    const s = (F.s[0] + (F.s[1] - F.s[0]) * v) * f;
    sc.set(s, s * (F.sy[0] + (F.sy[1] - F.sy[0]) * v2), s * (F.sz[0] + (F.sz[1] - F.sz[0]) * v3));
    e.set((v2 - 0.5) * 2 * Math.PI * F.gira, rot, (v4 - 0.5) * 2 * Math.PI * F.gira);
    q.setFromEuler(e);
    p.set(x, y - (forma === 1 ? 0.02 : forma === 0 ? 0.01 : -0.004), z);
    m4.compose(p, q, sc).toArray(am, j * 16);
    if (forma === 0) { const b = 0.6 + 0.6 * v4, w = v3 - 0.5; _c.setRGB(b * (1 + 0.15 * w), b, b * (1 - 0.15 * w)); }
    else if (forma === 1) { coloreSotto(_c, x, z); _c.setRGB(0.6 + _c.r * 1.2, 0.42 + _c.g * 0.6, 0.25 + _c.b * 0.5).multiplyScalar(0.7 + 0.4 * v4); }
    else if (forma === 2) { const b = 0.75 + 0.5 * v4; _c.setRGB(0.95 * b, 0.68 * b, 0.42 * b); }
    else { const C = COLORI_FOGLIE[Math.floor(v4 * COLORI_FOGLIE.length)], b = 0.8 + 0.4 * v2; _c.setRGB(C[0] * b, C[1] * b, C[2] * b); }
  }
  let ultimoVicino = null, msVicino = 0, lavoroVicino = null;

  let ultimo = null, msAggiorna = 0;
  /** Ridistribuisce le istanze tra livelli e varianti secondo la distanza dalla camera (x, z locali). */
  let msOmbre = 0;
  /**
   * Ogni fotogramma: erba vicina, livelli di dettaglio e (se `sole`, direzione verso il sole) ombre finte.
   * `giorno` 0–1 attenua le ombre del sole di notte.
   */
  function aggiorna(cx, cz, sole = null, giorno = 1, sguardo = null) {
    if (ombre && sole) {
      const t2 = performance.now();
      _v.copy(sole).normalize();
      ombre.passo(_v);
      uniSuolo.uOmbreForza.value.set(OMBRE.forza * giorno * Math.min(1, Math.max(0, (_v.y - 0.03) / 0.12)), OMBRE.piede * (0.6 + 0.4 * giorno));
      msOmbre = performance.now() - t2;
    }
    // Scatti (misure CPU: erba vicina fino a 21 ms attorno alla rocca, ridistribuzione 3–6 ms): tutto il lavoro a
    // pezzi, con un tetto unico per fotogramma (RIDISTRIBUISCI.ms, meno quello che hanno già preso le ombre): prima
    // l'erba vicina, poi la ridistribuzione. La prima volta tutto subito (la Scena è appena caricata).
    const t0 = performance.now();
    const prima = !ultimo;
    // Centro dell'erba corta (prova del suolo): CORTA.avanti m davanti alla camera; si rifà anche girando lo sguardo.
    let ax = cx, az = cz;
    if (SUOLO_PROVA && sguardo) { const h = Math.hypot(sguardo.x, sguardo.z); if (h > 1e-3) { ax += sguardo.x / h * CORTA.avanti; az += sguardo.z / h * CORTA.avanti; } }
    if (!lavoroVicino && pos.erbaAttorno && (!ultimoVicino || Math.hypot(cx - ultimoVicino.x, cz - ultimoVicino.z) >= VICINO.rifai
      || Math.hypot(ax - ultimoVicino.ax, az - ultimoVicino.az) >= VICINO.rifai)) {
      ultimoVicino = { x: cx, z: cz, ax, az };
      lavoroVicino = generaVicini(cx, cz, ax, az);
    }
    if (!lavoro && (prima || Math.hypot(cx - ultimo.x, cz - ultimo.z) >= RIASSEGNA_DOPO)) {
      ultimo = { x: cx, z: cz };
      lavoro = ridistribuisci(cx, cz);
    }
    const tetto = prima ? Infinity : Math.max(0.3, RIDISTRIBUISCI.ms - msOmbre);
    if (lavoroVicino) {
      let r;
      do r = lavoroVicino.next(); while (!r.done && performance.now() - t0 < tetto);
      if (r.done) lavoroVicino = null;
    }
    const t1 = performance.now();
    msVicino = t1 - t0;
    if (lavoro && t1 - t0 < tetto) {
      let r;
      do r = lavoro.next(); while (!r.done && performance.now() - t0 < tetto);
      if (r.done) lavoro = null;
    }
    msAggiorna = performance.now() - t1;
  }

  // Ridistribuzione delle istanze tra livelli e varianti: generatore che si ferma ogni RIDISTRIBUISCI.pezzo alberi.
  // Mentre lavora, ogni tipo resta come prima finché non è finito (i conteggi cambiano alla fine del tipo).
  let lavoro = null;
  const ORDINE = nuovoOrdine();
  function* ridistribuisci(cx, cz) {
    let nSag = 0, passi = 0;
    const aS = sagomeBlocco ? sagomeBlocco.instanceMatrix.array : null;
    const tS = sagomeBlocco ? sagomeBlocco.geometry.attributes.aTessera.array : null;
    const sS = sagomeBlocco ? sagomeBlocco.geometry.attributes.aSoglia.array : null;
    const bordoMin = halfBlocco - SAGOMA_BORDO.fascia, oltre2 = SAGOMA_BORDO.oltre * SAGOMA_BORDO.oltre;
    const da2 = SAGOME_DIRADA.da * SAGOME_DIRADA.da, kDir = uniDirada.value.y, M = CRESCITA.margine;
    for (const T of tipi) {
      // Il livello più lontano, se ha una distanza massima, si assegna fino a M m oltre (lì l'oggetto ha misura zero
      // e cresce avvicinandosi, CRESCITA): così la crescita segue la camera tra una ridistribuzione e l'altra.
      const L = T.livelli, nL = L.length;
      const fino2 = L.map((l, i) => (i === nL - 1 && Number.isFinite(l.fino) ? (l.fino + M) ** 2 : l.fino * l.fino));
      const conta = T.mesh.map((ms) => new Array(ms.length).fill(0));
      const am = T.mesh.map((ms) => ms.map((m) => m.instanceMatrix.array));
      const ac = T.mesh.map((ms) => ms.map((m) => m.instanceColor.array));
      let ns = 0;
      for (let k = 0; k < T.n; k++) {
        if (++passi % RIDISTRIBUISCI.pezzo === 0) yield;
        const dx = T.xz[k * 2] - cx, dz = T.xz[k * 2 + 1] - cz, d2 = dx * dx + dz * dz;
        let l = 0;
        while (l < nL && d2 > fino2[l]) l++;
        if (l === nL) continue;                    // oltre l'ultima distanza: non si disegna
        // Verso il bordo del blocco, già a media distanza, sagome: continuano senza stacchi quelle dell'orizzonte.
        if (T.sag && l !== T.lSagoma && d2 > oltre2
          && Math.max(Math.abs(T.xz[k * 2]), Math.abs(T.xz[k * 2 + 1])) > bordoMin) l = T.lSagoma;
        if (l === T.lSagoma) {
          if (!T.sag) continue;
          // Diradate oltre `da`: c'è (o crescerà entro M m di cammino) se la densità supera la sua soglia
          const dm2 = Math.max(Math.sqrt(d2) - M, SAGOME_DIRADA.da) ** 2;
          if (d2 > da2 && !(T.caso[k] - CRESCITA.comparsa < (da2 / dm2) ** kDir)) continue;
          const o = k * 5;
          scriviSagoma(aS, nSag, T.sag[o], T.sag[o + 1], T.sag[o + 2], T.sag[o + 3]);
          tS[nSag] = T.sag[o + 4];
          sS[nSag] = d2 > da2 ? T.caso[k] : -1;
          nSag++;
          continue;
        }
        // Modelli 3D: si raccolgono e si scrivono poi dal più vicino al più lontano (sotto).
        if (ns >= ORDINE.k.length) cresciOrdine(ORDINE, ns + 1);
        ORDINE.k[ns] = k; ORDINE.l[ns] = l;
        ORDINE.b[ns] = Math.min(ORDINE.secchi - 1, Math.floor(Math.sqrt(d2) / ORDINE.passo));
        ns++;
      }
      // Dal più vicino al più lontano dentro ogni mesh (ordinamento per secchi di ORDINE.passo m, lineare): la GPU
      // scarta con la profondità i pixel degli alberi coperti da quelli davanti invece di colorarli due volte
      // (misura dell'utente nel bosco: «veg. resto» 3,6 ms, abeti vicini a palchi sovrapposti).
      const sec = ORDINE.conta.fill(0);
      for (let i = 0; i < ns; i++) sec[ORDINE.b[i] + 1]++;
      for (let i = 1; i <= ORDINE.secchi; i++) sec[i] += sec[i - 1];
      for (let i = 0; i < ns; i++) ORDINE.ord[sec[ORDINE.b[i]]++] = i;
      for (let q = 0; q < ns; q++) {
        if (++passi % RIDISTRIBUISCI.pezzo === 0) yield;
        const i = ORDINE.ord[q], k = ORDINE.k[i], l = ORDINE.l[i];
        const vi = Math.floor(T.varia[k] * T.mesh[l].length);
        const j = conta[l][vi]++;
        am[l][vi].set(T.matrici.subarray(k * 16, k * 16 + 16), j * 16);
        const c = ac[l][vi];
        c[j * 3] = T.colori[k * 3]; c[j * 3 + 1] = T.colori[k * 3 + 1]; c[j * 3 + 2] = T.colori[k * 3 + 2];
      }
      T.mesh.forEach((ms, l) => ms.forEach((m, vi) => {
        const n = conta[l][vi];
        m.count = n;
        m.visible = n > 0;
        m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16);
        m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3);
        m.instanceMatrix.needsUpdate = true;
        m.instanceColor.needsUpdate = true;
      }));
    }
    if (sagomeBlocco) {
      sagomeBlocco.count = nSag; sagomeBlocco.visible = nSag > 0;
      sagomeBlocco.instanceMatrix.clearUpdateRanges(); sagomeBlocco.instanceMatrix.addUpdateRange(0, nSag * 16);
      sagomeBlocco.instanceMatrix.needsUpdate = true;
      const at = sagomeBlocco.geometry.attributes.aTessera;
      at.clearUpdateRanges(); at.addUpdateRange(0, nSag); at.needsUpdate = true;
      const sg = sagomeBlocco.geometry.attributes.aSoglia;
      sg.clearUpdateRanges(); sg.addUpdateRange(0, nSag); sg.needsUpdate = true;
    }
  }

  /**
   * Bosco lontano negli anelli dell'orizzonte (fino a ~4 km): sagome statiche. `quota(x, z)` dell'orizzonte.
   */
  let lontano = null, msLontano = 0;
  function aggiungiLontano(carta, cx, cz, quota, stagione = 0) {
    finisci(aggiungiLontanoAPezzi(carta, cx, cz, quota, stagione, Infinity));
  }
  /** aggiungiLontano a pezzi: `yield` ogni ~`budget` ms; alla fine le sagome lontane sono nell'oggetto. */
  function* aggiungiLontanoAPezzi(carta, cx, cz, quota, stagione = 0, budget = 2.5) {
    if (!matSagome || !quota) return;
    const b = yield* boscoLontanoAPezzi(carta, cx, cz, halfBlocco, quota, stagione, budget);
    let t2 = performance.now(), ms = 0;
    matLontane ??= materialeSagome(atlante.texture, uniDirada, atlante.poligoni.map(rettangoloSagoma));
    lontano = meshSagome(matLontane, b.n, 'vegetazione-sagome-lontane', 4);
    const a = lontano.instanceMatrix.array, ta = lontano.geometry.attributes.aTessera.array;
    for (let k = 0; k < b.n; k++) {
      const o = k * 5, ti = b.dati[o + 4];
      scriviSagoma(a, k, b.dati[o], b.dati[o + 1], b.dati[o + 2], atlante.lato[ti] * b.dati[o + 3]);
      ta[k] = ti;
      if ((k & 2047) === 2047 && performance.now() - t2 > budget) { ms += performance.now() - t2; yield; t2 = performance.now(); }
    }
    lontano.count = b.n; lontano.visible = b.n > 0;
    lontano.instanceMatrix.needsUpdate = true;
    lontano.geometry.attributes.aTessera.needsUpdate = true;
    oggetto.add(lontano);
    msLontano = b.ms + ms + performance.now() - t2;
  }

  /** Istanze disegnate, chiamate e triangoli della vegetazione (F3). */
  function statistiche() {
    let istanze = 0, chiamate = 0, triangoli = 0;
    oggetto.traverse((m) => {
      if (!m.isInstancedMesh || !m.visible) return;
      istanze += m.count; chiamate++;
      triangoli += m.count * m.geometry.attributes.position.count / 3;
    });
    return { istanze, chiamate, triangoli, msAggiorna, msVicino, msOmbre, ombre: ombre ? ombre.oggetti : 0, erba: vicini.erba.mesh.count, felci: vicini.felce.mesh.count,
      ciottoli: vicini.ciottolo.mesh.count };
  }

  if (stanco()) yield* pausa();
  const collisioni = yield* creaCollisioni(pos, stanco, pausa);
  if (stanco()) yield* pausa();
  const conteggi = Object.fromEntries(Object.entries(pos.tipi).map(([k, t]) => [k, t.n]));
  /**
   * Erba vicina e livelli degli alberi pronti per la posizione (cx, cz) locale, a pezzi (generatore, `yield` ogni ~`budget`
   * ms), da chiamare nel caricamento: altrimenti il primo aggiorna() dopo lo scambio fa tutto in un fotogramma (misura,
   * 18/12/2026: 30–60 ms). Dopo, aggiorna() rifà solo se la camera si è spostata.
   */
  function* prepara(cx, cz, budget = 2.5) {
    ultimoVicino = { x: cx, z: cz, ax: cx, az: cz };
    ultimo = { x: cx, z: cz };
    let t = performance.now();
    for (const g of [pos.erbaAttorno ? generaVicini(cx, cz) : null, ridistribuisci(cx, cz)]) {
      if (!g) continue;
      while (!g.next().done) if (performance.now() - t > budget) { yield; t = performance.now(); }
    }
  }
  return {
    oggetto, aggiorna, prepara, statistiche, conteggi, aggiungiLontano, aggiungiLontanoAPezzi,
    /**
     * Prima ombra del sole a pezzi (generatore, `yield` ogni ~`budget` ms), da chiamare prima di mostrare il blocco:
     * altrimenti il primo aggiorna() la calcola tutta in un fotogramma. `dir`: direzione verso il sole (Vector3).
     */
    *preparaOmbre(dir, budget = 2.5) {
      if (!ombre) return;
      let t = performance.now();
      while (ombre.passo(dir, 500)) if (performance.now() - t > budget) { yield; t = performance.now(); }
    },
    /** Ostacolo per il cavaliere (stessa interfaccia delle mura del castello). */
    spingiFuori: collisioni.spingiFuori, quotaOstacoli: collisioni.quotaOstacoli, ostacoli: collisioni.n,
    get lontano() { return lontano ? { n: lontano.count, ms: msLontano } : null; },
    /**
     * Visuale pulita: posizione del cavaliere (x, y, z) da tenere libera dalla vegetazione, o null per spegnerla
     * (camera libera di debug).
     */
    visuale(x, y, z) {
      if (x === null || x === undefined) { uniVis.uVisuale.value = 0; return; }
      uniVis.uCav.value.set(x, y, z);
      uniVis.uVisuale.value = 1;
    },
    cfgVisuale: uniVis.uVisCfg.value,
    /** Con la vegetazione nascosta (tasto V) spariscono anche le sue ombre. */
    nascondiOmbre: () => { if (uniSuolo) uniSuolo.uOmbreForza.value.set(0, 0); },
    totale: Object.values(conteggi).reduce((s, v) => s + v, 0),
    msPosiziona: pos.ms, msCampi: pos.msCampi,
    msCostruzione: performance.now() - t0 - attesa,
  };
}

// ─── Alberi dentro le mura: spazio libero di rocche e borghi (js/mondo/vegetazione.js, alberiDentroMura) ───
/**
 * Fonte di spazio libero per alberiDentroMura da una rocca, un borgo o un villaggio costruiti (coordinate del blocco), o
 * null se il luogo non esporta `liberoAlberi` (rocca3d.js, borgo3d.js, villaggio3d.js).
 */
export function fonteAlberi(o, terrain) {
  if (!o?.liberoAlberi) return null;
  const quota = (x, z) => o.quotaSuolo?.(x, z) ?? terrain.getHeight(x, z);
  // Villaggi, ovili (villaggio3d.js) e rovine (rovine3d.js): niente poligono, il luogo sta entro `raggio` dal centro.
  if (!o.poligono && o.centro && o.raggio) {
    const { x, z } = o.centro, R = o.raggio, dentro = (X, Z) => (X - x) ** 2 + (Z - z) ** 2 <= R * R;
    return { tipo: o.tipo === 'ovile' || o.tipo === 'rovina' ? o.tipo : 'villaggio', id: o.sito?.id ?? 0, quota, x0: x - R, x1: x + R, z0: z - R, z1: z + R,
      libero: (X, Z) => (dentro(X, Z) ? o.liberoAlberi(X, Z) : 0) };
  }
  if (!o.poligono || !o.inBlocco) return null;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [u, v] of o.poligono) {
    const [x, z] = o.inBlocco(u, v);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  return { tipo: o.tipo, id: o.luogo?.id ?? 0, quota, x0, x1, z0, z1, libero: o.liberoAlberi };
}

// Passaggi che nessun albero deve toccare, di qualunque luogo (segnalato dall'utente a Wilfield: un albero del borgo
// davanti alla porta della rocca, che il borgo non conosce). Capsule { a: [x, z], b: [x, z], r } in coordinate del blocco.
const PASSAGGI_ALBERI = { porta: 16, raggioPorta: 6, rampa: 5, accesso: 5 };
export function passaggiVietati(o) {
  if (!o?.inBlocco) return [];
  const P = PASSAGGI_ALBERI, out = [], B = (p) => o.inBlocco(p[0], p[1]);
  const p = o.porta;
  if (p && Number.isFinite(p.u)) {
    const nu = p.nu ?? 0, nv = p.nv ?? 0;
    out.push({ a: B([p.u - nu * P.porta, p.v - nv * P.porta]), b: B([p.u + nu * P.porta, p.v + nv * P.porta]), r: P.raggioPorta });
  }
  if (o.rampa?.inizio && o.rampa?.fine) out.push({ a: B(o.rampa.inizio), b: B(o.rampa.fine), r: P.rampa });
  const ac = o.accesso || [];
  for (let i = 0; i + 1 < ac.length; i++) out.push({ a: B(ac[i]), b: B(ac[i + 1]), r: P.accesso });
  return out;
}

// ─── Forme curate: latifoglie, cespugli e massi (dal 22/12/2026) ─────────
//
// Scelte dall'utente fra gli esempi `&esempi=` (#755, #758, #762, #764; docs/GRAFICA_3D.md, «Esempi di vegetazione più
// curata»): chioma a ciuffi separati e frastagliati su rami e rametti visibili, con vuoti fra un ciuffo e l'altro; colore
// per ciuffo, più scuro dentro e sotto; cespugli con fusti da punti diversi del suolo e ciuffi che coprono il legno; massi
// sfaccettati con fratture smussate e licheni. Ogni forma si costruisce da uno «scheletro» (rami, ciuffi, tinte) fatto una
// volta con i numeri a caso, poi a più livelli di dettaglio dagli stessi punti: la stessa pianta a ogni distanza. Grana
// disegnata in canvas e proiettata in modo triplanare solo al livello vicino (FORME.trama), scelta per vertice
// dall'attributo `trama` (0 nessuna, 1 foglie, 2 corteccia, 3 pietra). I vuoti sono di geometria: niente alpha-test.

const FORME = {
  latifoglia: {
    // Tre varianti come prima quercia, faggio e castagno (stesse sagome lontane): fusto, colori, seme; e il carattere
    // (esempi della #768, decisione dell'utente del 22/12/2026): quercia larga e bassa, faggio ovale e alto, castagno
    // irregolare a due masse (`largo`, `sale`: lunghezza e salita dei rami; `attacco`: altezza del primo ramo).
    varianti: [
      { seme: 9301, H: 3.8, foglia: COL.foglia, corteccia: COL.corteccia, largo: [2.3, 1.2], sale: [0.8, 0.9], attacco: 2.6 },
      { seme: 9311, H: 5.4, foglia: COL.fogliaFaggio, corteccia: COL.cortecciaChiara, largo: [1.15, 0.7], sale: [1.9, 1.4], attacco: 3.4 },
      { seme: 9321, H: 3.6, foglia: COL.foglia, corteccia: COL.corteccia, largo: [1.8, 1.0], sale: [1.2, 1.2], masse: 2 },
    ],
    // Livelli: lobi per ciuffo e loro suddivisione (1 = 80 triangoli, 0 = 20), tronco (lati, anelli), rami (lati, tratti),
    // rametti (lati; 0 = niente). `lontano`: una massa per ramo, fusto a 4 lati.
    vicino: { lobi: [1, 2], det: 1, tronco: [10, 12], rami: [5, 4], rametti: 3 },
    medio: { lobi: [2, 2], det: 0, tronco: [6, 6], rami: [4, 3], rametti: 3 },
    // Chioma più piena (scheletroLatifoglia) e grandezza dei ciuffi lontani rispetto a quelli veri.
    pieno: { scala: 1.1, dentro: 1 },
    ciuffiLontani: 1.35,
  },
  // Cespugli: tre forme (largo e basso, più alto e stretto, sbilenco a ventaglio).
  cespuglio: [
    { seme: 9601, fusti: 3, base: 0.45, alto: [0.45, 0.75], piega: 0.55, laterali: 2, largo: 0.5 },
    { seme: 9602, fusti: 2, base: 0.25, alto: [0.7, 1.05], piega: 0.3, laterali: 2, largo: 0.35 },
    { seme: 9603, fusti: 4, base: 0.6, alto: [0.3, 0.6], piega: 0.8, laterali: 1, largo: 0.55 },
  ],
  // Massi: tre forme (seme, proporzioni) a dettaglio 5 (720 triangoli), 2 (180) e 0 (20).
  masso: [
    { seme: 9003, s: [1.35, 0.78, 1.0] },
    { seme: 9013, s: [1.55, 0.6, 1.15] },
    { seme: 9023, s: [1.05, 0.95, 0.9] },
  ],
  lobo: { punte: 0.42, sotto: 0.55 },
  // Grana: [m per ripetizione, forza] per foglie, corteccia e pietra.
  trama: [[1.6, 0.35], [0.7, 0.6], [1.4, 0.3]],
};

/** Rumore 3D a ottave, circa −1…1. */
function rumoreOttave(x, y, z, seme, ottave = 3) {
  let s = 0, a = 1, n = 0, f = 1;
  for (let i = 0; i < ottave; i++) { s += a * (rumore3(x * f, y * f, z * f, seme + i * 131) - 0.5); n += a; a *= 0.5; f *= 2.03; }
  return (s / n) * 2.4;
}

/** Normali di una geometria non indicizzata: media delle facce sui vertici coincidenti, mescolata con la faccia
 * (`liscio` 0 = sfaccettato, 1 = liscio) e con la direzione da `centro` (`volume`). */
function normaliForma(geo, liscio, centro = null, volume = 0) {
  geo.computeVertexNormals();
  const p = geo.attributes.position, nf = geo.attributes.normal, somma = new Map(), chiave = (i) =>
    `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < p.count; i++) {
    const k = chiave(i); let s = somma.get(k); if (!s) somma.set(k, (s = new THREE.Vector3()));
    s.x += nf.getX(i); s.y += nf.getY(i); s.z += nf.getZ(i);
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    a.set(nf.getX(i), nf.getY(i), nf.getZ(i)).multiplyScalar(1 - liscio).addScaledVector(somma.get(chiave(i)).clone().normalize(), liscio).normalize();
    if (centro && volume > 0) {
      b.set(p.getX(i) - centro.x, p.getY(i) - centro.y, p.getZ(i) - centro.z).normalize();
      a.multiplyScalar(1 - volume).addScaledVector(b, volume).normalize();
    }
    nf.setXYZ(i, a.x, a.y, a.z);
  }
  return geo;
}

function mergeNonIndicizzate(parti) {
  const n = parti.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(n * 3);
  let o = 0;
  for (const g0 of parti) { const g = g0.index ? g0.toNonIndexed() : g0; pos.set(g.attributes.position.array, o); o += g.attributes.position.count * 3; g0.dispose(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return geo;
}

/** Unisce gruppi di parti con la loro grana: [[parti, trama], ...] → geometria con posizione, normale, colore, trama. */
function unisciConTrama(gruppi) {
  const geos = [], tr = [];
  for (const [parti, t] of gruppi) {
    if (!parti.length) continue;
    const g = unisci(parti); geos.push(g); tr.push([g.attributes.position.count, t]);
  }
  const geo = unisci(geos), trama = new Float32Array(geo.attributes.position.count);
  let o = 0;
  for (const [n, t] of tr) { trama.fill(t, o, o + n); o += n; }
  geo.setAttribute('trama', new THREE.BufferAttribute(trama, 1));
  return geo;
}

/** Ciuffo frastagliato: `lobi` lobi spigolosi (icosaedri con punte dal rumore) attorno a un punto; numeri suoi (`c.seme`),
 * così è lo stesso ciuffo a ogni livello. `dentro` (0–1): quanto è all'interno della chioma (più scuro). */
function ciuffoForma(c, lobi, det, dentro) {
  const L = FORME.lobo, rnd = casuale(c.seme), parti = [], n = lobi[0] + Math.floor(rnd() * (lobi[1] - lobi[0] + 1)), r = c.r;
  for (let k = 0; k < n; k++) {
    const rr = r * (0.55 + 0.35 * rnd()) * (n === 1 ? 1.25 : 1), ox = n === 1 ? 0 : (rnd() - 0.5) * r * 1.1;
    const oy = n === 1 ? 0 : (rnd() - 0.3) * r * 0.6, oz = n === 1 ? 0 : (rnd() - 0.5) * r * 1.1;
    const geo = new THREE.IcosahedronGeometry(rr, det), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), wx = c.x + ox + x, wy = c.y + oy + y, wz = c.z + oz + z;
      const punta = 1 + L.punte * (rumore3(wx * 3.7, wy * 3.7, wz * 3.7, c.seme) - 0.5) * 2;
      p.setXYZ(i, c.x + ox + x * punta, c.y + oy + y * punta * (y < 0 ? L.sotto : 1), c.z + oz + z * punta);
    }
    parti.push(geo);
  }
  const geo = mergeNonIndicizzate(parti);
  normaliForma(geo, 0.25, new THREE.Vector3(c.x, c.y, c.z), 0.35);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), t = new THREE.Color();
  let faccia = 1;
  for (let i = 0; i < p.count; i++) {
    if (i % 3 === 0) faccia = 0.88 + 0.24 * rnd();
    const su = Math.min(1, Math.max(0, (p.getY(i) - c.y) / r * 0.6 + 0.55));
    t.copy(c.tinta[0]).lerp(c.tinta[1], su).multiplyScalar(faccia * (1 - 0.45 * dentro));
    col[i * 3] = t.r; col[i * 3 + 1] = t.g; col[i * 3 + 2] = t.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
/** Tinta di un ciuffo: i due verdi della specie spostati in luce e calore. */
function tintaCiuffo(colori, rnd) {
  const l = 0.8 + 0.4 * rnd(), caldo = (rnd() - 0.5) * 0.16;
  return colori.map((h) => { const c = new THREE.Color(h).multiplyScalar(l); c.r *= 1 + caldo; c.b *= 1 - caldo; return c; });
}
/** Massa lontana: un ottaedro mosso (8 triangoli, come i ciuffi lontani di prima) con il colore medio dei ciuffi;
 * `sy`: altezza rispetto alla larghezza. */
function massaLontana(x, y, z, r, tinta, seme, sy = 1, ruota = false) {
  const g = new THREE.OctahedronGeometry(r, 0), p = g.attributes.position;
  // `ruota` (latifoglia): ottaedro girato a caso, così non è un rombo con la punta in alto (utente, 22/12/2026:
  // «da lontano troppo semplicistica e innaturale»).
  if (ruota) { const h = casuale(seme * 7 + 3); g.rotateX(h() * 6.283); g.rotateY(h() * 6.283); g.rotateZ(h() * 6.283); }
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.25 * (rumore3(p.getX(i) * 2 + x, p.getY(i) * 2 + y, p.getZ(i) * 2 + z, seme) - 0.5) * 2;
    p.setXYZ(i, x + p.getX(i) * k, y + p.getY(i) * k * (p.getY(i) < 0 ? 0.7 : 1) * sy, z + p.getZ(i) * k);
  }
  normaliForma(g, 0.3, new THREE.Vector3(x, y, z), 0.5);
  return colora(g, (c, px, py) => c.copy(tinta[0]).lerp(tinta[1], Math.min(1, Math.max(0, (py - y) / r * 0.6 + 0.55))));
}

/** Tronco: curvo, piede e costole nella stessa maglia. */
function troncoForma(H, lati, segY, colore) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, lati, segY, true); geo.translate(0, 0.5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), y = -0.4 + t * (H + 0.4);
    let r = 0.23 * (1 - 0.5 * Math.max(0, y) / H);
    r *= 1 + 0.7 * Math.exp(-Math.max(0, y) * 1.9) * (0.45 + 0.55 * Math.pow(Math.max(0, Math.cos(5 * a + 0.7)), 3));
    r *= 1 + 0.08 * rumoreOttave(Math.cos(a) * 1.6, y * 1.4, Math.sin(a) * 1.6, 21, 2);
    p.setXYZ(i, 0.18 * Math.sin(y * 0.55 + 0.4) + Math.cos(a) * r, y, 0.12 * Math.sin(y * 0.8 + 2.1) + Math.sin(a) * r);
  }
  geo.computeVertexNormals();
  const cor = new THREE.Color(colore);
  return colora(geo, (c, x, y) => c.copy(cor).multiplyScalar(0.62 + 0.38 * Math.min(1, Math.max(0, (y + 0.2) / 2.2))));
}

/** Scheletro di una latifoglia: rami principali curvi, rametti con un ciuffo in cima, un ciuffo interno per ramo, ciuffi in
 * cima al fusto. Ciuffi: { x, y, z, r, tinta, seme, gruppo, dentro }. */
function scheletroLatifoglia({ seme, H, foglia, largo = [1.7, 1.1], sale = [1.3, 1.3], attacco = 3.0, masse = 0 }, pieno = null) {
  const rnd = casuale(seme), cima = [0.18 * Math.sin(H * 0.55 + 0.4), H, 0.12 * Math.sin(H * 0.8 + 2.1)];
  const centro = new THREE.Vector3(0, H + 2.4, 0), rami = [], rametti = [], ciuffi = [];
  const aggiungi = (x, y, z, r, gruppo) => {
    const d = Math.max(0, 1 - Math.hypot(x - centro.x, (y - centro.y) * 1.3, z - centro.z) / 3.4);
    ciuffi.push({ x, y, z, r, tinta: tintaCiuffo(foglia, rnd), seme: seme * 31 + ciuffi.length * 17, gruppo, dentro: d });
  };
  for (let k = 0; k < 6; k++) {
    // `masse` 2: i rami in due gruppi opposti (castagno a due masse); `largo`, `sale`: lunghezza e salita dei rami.
    const an = (masse === 2 ? (k < 3 ? 0 : Math.PI) + (k % 3 - 1) * 0.55 : k * 1.05) + rnd() * 0.5;
    const y0 = attacco + k * 0.3 * (H / 4.2), L = largo[0] + rnd() * largo[1];
    const x1 = Math.cos(an) * L, z1 = Math.sin(an) * L, y1 = y0 + sale[0] + rnd() * sale[1];
    rami.push([[cima[0] * 0.8, y0, cima[2] * 0.8], [x1 * 0.45, y0 + 0.8, z1 * 0.45], [x1, y1, z1]]);
    for (let j = 0; j < 3; j++) {
      const a2 = an + (j - 1) * 0.9 + (rnd() - 0.5) * 0.4, l2 = 0.7 + rnd() * 0.7;
      const x2 = x1 + Math.cos(a2) * l2, z2 = z1 + Math.sin(a2) * l2, y2 = y1 + 0.2 + rnd() * 0.8;
      rametti.push([x1, y1, z1, x2, y2, z2]);
      aggiungi(x2, y2 + 0.15, z2, 0.62 + rnd() * 0.3, k);
    }
    aggiungi(x1 * 0.7, y1 - 0.1, z1 * 0.7, 0.55 + rnd() * 0.25, k);
  }
  rami.push([[cima[0], H - 0.2, cima[2]], [cima[0] * 0.6, H + 1.3, 0.1], [0.2, H + 2.8, -0.1]]);
  for (let j = 0; j < 4; j++) { const a = j * 1.6 + rnd(); aggiungi(0.2 + Math.cos(a) * 0.8, H + 3.0 + rnd() * 0.7, -0.1 + Math.sin(a) * 0.8, 0.6 + rnd() * 0.25, 6); }
  // Chioma più piena (utente, 22/12/2026: «deve essere più piena anch'essa da vicino»): ciuffi più grandi e, con numeri
  // a parte (lo scheletro di prima non cambia), `dentro` ciuffi per ramo fra il ramo e le sue punte e uno fra due rami
  // vicini, che chiude il vuoto fra i gruppi. Segnati `riempie`: il livello a ciuffi lontani non li usa.
  if (pieno) {
    const r2 = casuale(seme + 4242), centri = [];
    for (const c of ciuffi) c.r *= pieno.scala;
    for (let k = 0; k < 6; k++) {
      const G = ciuffi.filter((c) => c.gruppo === k), n = G.length;
      centri.push([G.reduce((t, c) => t + c.x, 0) / n, G.reduce((t, c) => t + c.y, 0) / n, G.reduce((t, c) => t + c.z, 0) / n]);
    }
    for (let k = 0; k < 6; k++) {
      const [cx, cy, cz] = centri[k], [, , [x1, y1, z1]] = rami[k];
      for (let j = 0; j < pieno.dentro; j++) {
        const t = 0.35 + 0.4 * r2();
        aggiungi(x1 * 0.6 + (cx - x1 * 0.6) * t + (r2() - 0.5) * 0.6, y1 + 0.2 + (cy - y1 - 0.2) * t + 0.3 * r2(), z1 * 0.6 + (cz - z1 * 0.6) * t + (r2() - 0.5) * 0.6,
          (0.62 + 0.25 * r2()) * pieno.scala, k);
        ciuffi[ciuffi.length - 1].riempie = true;
      }
      const [dx, dy, dz] = centri[(k + 1) % 6];
      aggiungi((cx + dx) * 0.42, (cy + dy) * 0.5 + 0.2 * r2(), (cz + dz) * 0.42, (0.7 + 0.2 * r2()) * pieno.scala, k);
      ciuffi[ciuffi.length - 1].riempie = true;
    }
  }
  return { H, cima, rami, rametti, ciuffi };
}

/** Masse lontane: una per gruppo di ciuffi, al loro centro, grande quanto il gruppo, con la tinta media. `sy` (ciuffi
 * schiacciati o allungati in altezza): larghezza e altezza della massa misurate a parte. */
function masseDaCiuffi(ciuffi, seme, scala = 1, sy = 0, ruota = false) {
  const gruppi = new Map();
  for (const c of ciuffi) { const g = gruppi.get(c.gruppo) ?? gruppi.set(c.gruppo, []).get(c.gruppo); g.push(c); }
  const parti = [];
  for (const [k, L] of gruppi) {
    let x = 0, y = 0, z = 0; for (const c of L) { x += c.x; y += c.y; z += c.z; } x /= L.length; y /= L.length; z /= L.length;
    let r = 0, ry = 0;
    if (sy) for (const c of L) { r = Math.max(r, Math.hypot(c.x - x, c.z - z) + c.r * 0.8); ry = Math.max(ry, Math.abs(c.y - y) + c.r * 0.8 * sy); }
    else for (const c of L) r = Math.max(r, Math.hypot(c.x - x, c.y - y, c.z - z) + c.r * 0.8);
    const t0 = new THREE.Color(0, 0, 0), t1 = new THREE.Color(0, 0, 0); for (const c of L) { t0.add(c.tinta[0]); t1.add(c.tinta[1]); }
    t0.multiplyScalar(1 / L.length); t1.multiplyScalar(1 / L.length);
    parti.push(massaLontana(x, y, z, r * scala, [t0, t1], seme + k * 7, sy ? ry / r : 1, ruota));
  }
  return parti;
}

/** Latifoglia: tre livelli (vicino, medio, lontano) dallo stesso scheletro. */
function latifoglieForme() {
  const F = FORME.latifoglia, out = { vicino: [], medio: [], ciuffiLontani: [], lontano: [] };
  for (const v of F.varianti) {
    const S = scheletroLatifoglia(v, F.pieno);
    for (const liv of ['vicino', 'medio']) {
      const P = F[liv], legno = [troncoForma(S.H, ...P.tronco, v.corteccia)];
      for (const pts of S.rami) legno.push(ramoCurvo(pts, 0.1, 0.035, v.corteccia, ...P.rami));
      if (P.rametti) for (const [x1, y1, z1, x2, y2, z2] of S.rametti) legno.push(ramoVerso(x1, y1, z1, x2, y2, z2, 0.035, 0.015, v.corteccia, P.rametti));
      out[liv].push(unisciConTrama([[legno, 2], [S.ciuffi.map((c) => ciuffoForma(c, P.lobi, P.det, c.dentro)), 1]]));
    }
    // Ciuffi lontani (35–70 m; utente, 22/12/2026: da lontano «troppo semplicistica»): fusto e rami principali a pochi
    // lati, un ottaedro girato a caso per ciuffo (senza i ciuffi di riempimento), un po' più grande perché si tocchino.
    const legno = [fusto(0.22, 0.05, S.H + 1.6, 4, v.corteccia)];
    for (const [p0, , p2] of S.rami) legno.push(ramoVerso(...p0, ...p2, 0.1, 0.04, v.corteccia, 3));
    out.ciuffiLontani.push(unisciConTrama([[legno, 2],
      [S.ciuffi.filter((c) => !c.riempie).map((c, i) => massaLontana(c.x, c.y, c.z, c.r * F.ciuffiLontani, c.tinta, v.seme + i * 13, 1, true)), 1]]));
    // Lontano: fusto a 4 lati fin dentro la chioma e una massa per ramo (7), stessa altezza e larghezza, girata a caso.
    out.lontano.push(unisciConTrama([[[fusto(0.22, 0.05, S.H + 1.6, 4, v.corteccia)], 2], [masseDaCiuffi(S.ciuffi.filter((c) => !c.riempie), v.seme, 1, 0, true), 1]]));
  }
  return out;
}

/** Scheletro di un cespuglio: fusti curvi da punti diversi del suolo, ciuffi lungo tutto il fusto (lo coprono), rami
 * laterali corti e bassi con un ciuffo in punta. */
function scheletroCespuglio({ seme, fusti, base, alto, piega, laterali, largo }) {
  const rnd = casuale(seme), legno = [], ciuffi = [], C = COL.cespuglio;
  const ciuffo = (x, y, z, r, lobi, gruppo) => ciuffi.push({ x, y, z, r, lobi, tinta: tintaCiuffo(C, rnd), seme: seme * 29 + ciuffi.length * 13, gruppo, dentro: 0 });
  for (let f = 0; f < fusti; f++) {
    const a0 = rnd() * 6.283, d0 = base * (0.3 + 0.7 * rnd()), bx = Math.cos(a0) * d0, bz = Math.sin(a0) * d0;
    const h = alto[0] + (alto[1] - alto[0]) * rnd(), ai = a0 + (rnd() - 0.5) * 1.2, inc = piega * (0.5 + rnd());
    const mx = bx + Math.cos(ai) * inc * h * 0.35, mz = bz + Math.sin(ai) * inc * h * 0.35;
    const tx = bx + Math.cos(ai) * inc * h * 0.7, tz = bz + Math.sin(ai) * inc * h * 0.7;
    legno.push({ curva: [[bx, -0.1, bz], [mx, h * 0.5, mz], [tx, h, tz]] });
    ciuffo(tx, h + 0.05, tz, 0.24 + rnd() * 0.12, [1, 2], f);
    const passi = Math.max(1, Math.round(h / 0.22));
    for (let k = 0; k < passi; k++) {
      const t = (k + 0.3 * rnd()) / passi, a = rnd() * 6.283, o = 0.08 + 0.1 * rnd();
      ciuffo(bx + (tx - bx) * t + Math.cos(a) * o, 0.1 + (h - 0.1) * t, bz + (tz - bz) * t + Math.sin(a) * o, 0.2 + rnd() * 0.1, [1, 1], f);
      ciuffi[ciuffi.length - 1].fusto = true;
    }
    for (let l = 0; l < laterali; l++) {
      const t = 0.1 + 0.35 * rnd(), sx = bx + (tx - bx) * t, sy = h * t, sz = bz + (tz - bz) * t;
      const al = ai + (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 1.2), lung = largo * (0.4 + 0.8 * rnd());
      const ex = sx + Math.cos(al) * lung, ez = sz + Math.sin(al) * lung, ey = sy + lung * (0.1 + 0.3 * rnd());
      legno.push({ retta: [sx, sy, sz, ex, ey, ez] });
      ciuffo(ex, ey + 0.03, ez, 0.18 + rnd() * 0.12, [1, 1], f);
    }
  }
  return { legno, ciuffi };
}

/** Cespugli: vicino (ciuffi pieni, legno), medio (ciuffi a 20 triangoli, legno), lontano (masse per fusto). */
function cespugliForme() {
  const out = { vicino: [], medio: [], lontano: [] };
  FORME.cespuglio.forEach((v, i) => {
    const S = scheletroCespuglio(v), C = COL.corteccia;
    const legno = (lati) => S.legno.map((l) => (l.curva ? ramoCurvo(l.curva, 0.035, 0.014, C, lati, 3) : ramoVerso(...l.retta, 0.018, 0.008, C, 3)));
    out.vicino.push(unisciConTrama([[legno(4), 0], [S.ciuffi.map((c) => ciuffoForma(c, c.lobi, 1, 0)), 1]]));
    // Medio: un ciuffo del fusto su due (un po' più grandi), punte e laterali tutti.
    const medi = S.ciuffi.filter((c, k) => !c.fusto || k % 2 === 0).map((c) => (c.fusto ? { ...c, r: c.r * 1.25 } : c));
    out.medio.push(unisciConTrama([[legno(3), 0], [medi.map((c) => ciuffoForma(c, [1, 1], 0, 0)), 1]]));
    out.lontano.push(unisciConTrama([[masseDaCiuffi(S.ciuffi, v.seme, 0.9), 1]]));
  });
  return out;
}

/** Masso sfaccettato: sfera suddivisa (`dettaglio`) mossa dal rumore, sei fratture piane con spigolo smussato, base nel
 * terreno; colore per faccia a grandi campiture, licheni a macchie sulle facce in alto. */
function massoForma({ seme, s }, dettaglio) {
  const rnd = casuale(seme), geo = new THREE.IcosahedronGeometry(1, dettaglio), p = geo.attributes.position, d = new THREE.Vector3();
  const piani = Array.from({ length: 6 }, (_, k) => {
    const a = rnd() * 6.283, e = k < 2 ? 0.9 + rnd() * 0.5 : rnd() * 0.6;
    return { n: new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), o: 0.62 + rnd() * 0.18 };
  });
  for (let i = 0; i < p.count; i++) {
    d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
    const r = 1 + 0.2 * rumoreOttave(d.x * 1.2, d.y * 1.2, d.z * 1.2, seme + 31, 2) + 0.05 * rumoreOttave(d.x * 4.5, d.y * 4.5, d.z * 4.5, seme + 33, 2);
    const v = d.clone().multiplyScalar(r);
    for (const P of piani) {
      const q = v.dot(P.n) - P.o;
      if (q > -0.08) { const e = q > 0.08 ? q : (q + 0.08) ** 2 / 0.32; v.addScaledVector(P.n, -e * 0.92); }
    }
    v.set(v.x * s[0], v.y * s[1], v.z * s[2]);
    if (v.y < -0.35) v.y = -0.35 - (-0.35 - v.y) * 0.25;
    p.setXYZ(i, v.x, v.y + 0.25, v.z);
  }
  normaliForma(geo, 0.3);
  const nf = geo.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const base = new THREE.Color(COL.roccia[0]).lerp(new THREE.Color(COL.roccia[1]), 0.55), lich = new THREE.Color('#9d9c6c');
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    c.copy(base).multiplyScalar(0.88 + 0.22 * rumoreOttave(x * 0.7, y * 0.7, z * 0.7, seme + 51, 2));
    if (nf.getY(i) > 0.5 && rumoreOttave(x * 1.1, y * 1.1, z * 1.1, seme + 53, 2) > 0.2) c.lerp(lich, 0.55);
    if (y < 0.05) c.multiplyScalar(0.8);
    for (let j = 0; j < 3; j++) { col[(i + j) * 3] = c.r; col[(i + j) * 3 + 1] = c.g; col[(i + j) * 3 + 2] = c.b; }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('trama', new THREE.BufferAttribute(new Float32Array(p.count).fill(3), 1));
  return geo;
}

// Grane in canvas: una texture con le tre grane nei tre canali (R foglie, G corteccia, B pietra), valori lineari ~0,5.
function tramaCanvas(lato, seme, disegna) {
  const c = document.createElement('canvas'); c.width = c.height = lato;
  const g = c.getContext('2d'), rnd = casuale(seme);
  const ripeti = (f) => { for (const dx of [-lato, 0, lato]) for (const dy of [-lato, 0, lato]) { g.save(); g.translate(dx, dy); f(); g.restore(); } };
  disegna(g, lato, rnd, ripeti);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}
function tramaFoglie() {
  return tramaCanvas(256, 71, (g, L, rnd, ripeti) => {
    g.fillStyle = 'rgb(118,124,104)'; g.fillRect(0, 0, L, L);
    for (let k = 0; k < 1400; k++) {
      const x = rnd() * L, y = rnd() * L, r = 2.5 + rnd() * 4.5, a = rnd() * Math.PI, v = rnd();
      const l = v < 0.35 ? 55 + rnd() * 30 : v < 0.8 ? 120 + rnd() * 35 : 170 + rnd() * 40;
      const col = `rgb(${Math.round(l * (0.92 + 0.1 * rnd()))},${Math.round(l * 1.06)},${Math.round(l * (0.8 + 0.1 * rnd()))})`;
      ripeti(() => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r, r * 0.45, a, 0, Math.PI * 2); g.fill(); });
    }
  });
}
function tramaCorteccia() {
  return tramaCanvas(256, 72, (g, L, rnd, ripeti) => {
    g.fillStyle = 'rgb(132,130,126)'; g.fillRect(0, 0, L, L);
    for (let k = 0; k < 260; k++) {                       // solchi verticali ondulati, scuri; creste chiare
      const x0 = rnd() * L, y0 = rnd() * L, lung = 30 + rnd() * 110, w = 1 + rnd() * 3.5, scuro = rnd() < 0.62;
      const l = scuro ? 40 + rnd() * 40 : 165 + rnd() * 35, fase = rnd() * 6;
      ripeti(() => {
        g.strokeStyle = `rgb(${l},${Math.round(l * 0.97)},${Math.round(l * 0.92)})`; g.lineWidth = w; g.beginPath();
        for (let t = 0; t <= 1.0001; t += 0.1) { const y = y0 + t * lung, x = x0 + 2.5 * Math.sin(fase + t * 5); t ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      });
    }
    for (let k = 0; k < 70; k++) {                        // fessure orizzontali brevi
      const x = rnd() * L, y = rnd() * L, w = 4 + rnd() * 10;
      ripeti(() => { g.fillStyle = 'rgba(40,36,32,0.7)'; g.fillRect(x, y, w, 1.5); });
    }
  });
}
function tramaPietra() {
  return tramaCanvas(256, 73, (g, L, rnd, ripeti) => {
    g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, L, L);
    for (let k = 0; k < 90; k++) {                        // macchie larghe chiare e scure
      const x = rnd() * L, y = rnd() * L, r = 10 + rnd() * 30, l = rnd() < 0.5 ? 100 : 156;
      ripeti(() => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${l},${l},${l},0.45)`); gr.addColorStop(1, `rgba(${l},${l},${l},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); });
    }
    for (let k = 0; k < 5000; k++) {                      // grana
      const x = rnd() * L, y = rnd() * L, l = rnd() < 0.5 ? 60 + rnd() * 40 : 170 + rnd() * 50, s = 0.8 + rnd() * 1.4;
      g.fillStyle = `rgb(${l},${l},${Math.round(l * 0.97)})`; g.fillRect(x, y, s, s);
    }
    for (let k = 0; k < 16; k++) {                        // crepe sottili
      let x = rnd() * L, y = rnd() * L, a = rnd() * 6.28;
      const passi = 6 + Math.floor(rnd() * 10);
      ripeti(() => {
        let px = x, py = y, pa = a; g.strokeStyle = 'rgba(35,35,38,0.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py);
        for (let i = 0; i < passi; i++) { pa += (Math.sin(i * 12.9 + x) * 0.6); px += Math.cos(pa) * 6; py += Math.sin(pa) * 6; g.lineTo(px, py); }
        g.stroke();
      });
    }
  });
}

/** Lambert con colori per vertice e una grana a proiezione triplanare (coordinate dell'oggetto, `metri` per ripetizione). */
let _grane = null;
function graneForme() {
  if (_grane) return _grane;
  const sorgenti = [tramaFoglie(), tramaCorteccia(), tramaPietra()].map((t) => t.image), L = 256;
  const c = document.createElement('canvas'); c.width = c.height = L;
  const g = c.getContext('2d'), out = g.createImageData(L, L);
  const dati = sorgenti.map((im) => im.getContext('2d').getImageData(0, 0, L, L).data);
  for (let i = 0; i < L * L; i++) for (let k = 0; k < 3; k++) {
    const d = dati[k];
    out.data[i * 4 + k] = d ? Math.round((d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3) : 128;
  }
  for (let i = 0; i < L * L; i++) out.data[i * 4 + 3] = 255;
  g.putImageData(out, 0, 0);
  _grane = new THREE.CanvasTexture(c);
  _grane.wrapS = _grane.wrapT = THREE.RepeatWrapping; _grane.colorSpace = THREE.NoColorSpace; _grane.anisotropy = 4;
  _grane.userData.condivisa = true;
  return _grane;
}
/** Lambert con colori per vertice e la grana dell'attributo `trama` (proiezione triplanare in coordinate dell'oggetto). */
function materialeGrana(opz = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, ...opz }), T = FORME.trama;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.grane = { value: graneForme() };
    sh.uniforms.graneScala = { value: new THREE.Vector3(1 / T[0][0], 1 / T[1][0], 1 / T[2][0]) };
    sh.uniforms.graneForza = { value: new THREE.Vector3(T[0][1], T[1][1], T[2][1]) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float trama;\nvarying float vGrana;\nvarying vec3 vPosG;\nvarying vec3 vNorG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrana = trama; vPosG = position; vNorG = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGrana;\nvarying vec3 vPosG;\nvarying vec3 vNorG;\nuniform sampler2D grane;\nuniform vec3 graneScala;\nuniform vec3 graneForza;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (vGrana > 0.5) {
        vec3 sel = vec3(step(abs(vGrana - 1.0), 0.5), step(abs(vGrana - 2.0), 0.5), step(abs(vGrana - 3.0), 0.5));
        vec3 w = pow(abs(normalize(vNorG)), vec3(4.0)); w /= (w.x + w.y + w.z);
        vec3 q = vPosG * dot(graneScala, sel);
        vec3 t = texture2D(grane, q.zy).rgb * w.x + texture2D(grane, q.xz).rgb * w.y + texture2D(grane, q.xy).rgb * w.z;
        diffuseColor.rgb *= mix(1.0, dot(t, sel) * 2.0, dot(graneForza, sel));
      }`);
  };
  mat.customProgramCacheKey = () => 'kd-grana-1';
  return mat;
}

// ─── Altri alberi (decisione dell'utente, 22/12/2026, dopo gli esempi della #768) ───────────────────────────────
//
// «Per la vegetazione fai passare tutti così come è stato cambiato»: abete a palchi di rami d'aghi, pino domestico a
// ombrello, pioppo a colonna e betulla (seconda forma dell'albero di riva: stesso tipo nel generatore, sagoma lontana
// del pioppo) con lo stesso metodo della latifoglia: ciuffi separati con vuoti, colore per ciuffo. Ogni pianta nasce
// da uno scheletro costruito una volta; i livelli vicino e medio ne prendono più o meno parti, così la forma non cambia
// avvicinandosi.

const ALBERI = {
  // Utente, 22/12/2026: «troppo poco fitti i rami con vegetazione»: più palchi (prima 8 e 10), più rami per palco, lobi
  // più larghi e spessi, e (vicino) un lobo interno sotto ogni ramo che chiude il vuoto verso il fusto.
  abete: [{ seme: 9701, palchi: 11, largo: 3.2, alto: 14 }, { seme: 9702, palchi: 13, largo: 2.3, alto: 17 }],
  fitto: { rami: [9, 4.5], largo: [0.85, 0.5], spesso: [0.45, 0.3], medio: 1.3 },
  pino: [{ seme: 9711 }, { seme: 9712 }],
  pioppo: { seme: 9721, alto: 10 },
  betulla: { seme: 9731, alto: 8.5 },
};

/** Lobo spigoloso orientato: ottaedro mosso dal rumore, lungo `l` nella direzione `dir` (piegata in giù di `giu`),
 * spesso `sp` e largo `w`; colore tra scuro e chiaro, più scuro verso il fusto. */
function loboOrientato(cx, cy, cz, dir, giu, l, sp, w, tinta, seme) {
  const g = new THREE.OctahedronGeometry(1, 0), p = g.attributes.position;
  const d = new THREE.Vector3(Math.cos(dir) * Math.cos(giu), -Math.sin(giu), Math.sin(dir) * Math.cos(giu));
  const su = new THREE.Vector3(Math.cos(dir) * Math.sin(giu), Math.cos(giu), Math.sin(dir) * Math.sin(giu));
  const tg = new THREE.Vector3(-Math.sin(dir), 0, Math.cos(dir)), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
    const k = 1 + 0.3 * (rumore3(lx * 1.7 + cx, ly * 1.7 + cy, lz * 1.7 + cz, seme) - 0.5) * 2;
    v.set(cx, cy, cz).addScaledVector(d, lx * l * 0.5 * k).addScaledVector(su, ly * sp * 0.5 * k).addScaledVector(tg, lz * w * 0.5 * k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  normaliForma(g, 0.15, new THREE.Vector3(cx, cy - sp, cz), 0.35);
  return colora(g, (c, x, y) => c.copy(tinta[0]).lerp(tinta[1], Math.min(1, Math.max(0, (y - cy) / sp + 0.5))));
}

/** Abete: fusto dritto, palchi di rami d'aghi separati (lobi piegati in giù), vuoti fra i palchi, punta. `punte` false
 * (livello medio): senza le punte d'aghi staccate in fondo ai rami bassi, fusto a 5 lati. */
function abeteForma({ seme, palchi, largo, alto }, punte = true) {
  const rnd = casuale(seme), legno = [fusto(0.18, 0.05, alto, punte ? 8 : 5, COL.corteccia, { segmentiY: punte ? 3 : 1 })], aghi = [];
  const Fi = ALBERI.fitto, m = punte ? 1 : Fi.medio;       // medio: senza punte né lobi interni, lobi più grossi
  for (let k = 0; k < palchi; k++) {
    const t = k / palchi, y = 1.6 + t * (alto - 2.8), R = largo * (1 - t * 0.85), n = Math.max(4, Math.round(Fi.rami[0] - Fi.rami[1] * t)), a0 = rnd() * 6.283;
    for (let j = 0; j < n; j++) {
      const a = a0 + j * 6.283 / n + (rnd() - 0.5) * 0.5, l = R * (0.8 + 0.35 * rnd()), giu = 0.25 + 0.25 * rnd();
      const tinta = tintaCiuffo(COL.ago, rnd).map((c) => c.multiplyScalar(0.8 + 0.35 * t));   // più chiaro in alto
      const sp = (Fi.spesso[0] + Fi.spesso[1] * R / largo) * m, w = (Fi.largo[0] + Fi.largo[1] * R / largo) * m;
      aghi.push(loboOrientato(Math.cos(a) * l * 0.5, y - l * 0.12, Math.sin(a) * l * 0.5, a, giu, l, sp, w, tinta, seme + k * 17 + j));
      const dp = rnd(), di = rnd();
      if (punte && t < 0.6) {                              // punta d'aghi in fondo al ramo, staccata
        aghi.push(loboOrientato(Math.cos(a) * l * 0.95, y - l * 0.3, Math.sin(a) * l * 0.95, a + (dp - 0.5) * 0.4, giu + 0.2, l * 0.45, 0.32, 0.55, tinta, seme + k * 17 + j + 7));
      }
      if (punte) {                                         // lobo interno, fra due rami e un po' più in basso
        const ai = a + 3.1416 / n, li = l * (0.55 + 0.2 * di);
        aghi.push(loboOrientato(Math.cos(ai) * li * 0.45, y - 0.35 - li * 0.1, Math.sin(ai) * li * 0.45, ai, giu + 0.1, li, sp * 0.9, w * 0.9, tinta.map((c) => c.clone().multiplyScalar(0.85)), seme + k * 17 + j + 11));
      }
    }
  }
  aghi.push(loboOrientato(0, alto - 0.2, 0, 0, -1.5, 2.2, 0.5, 0.5, tintaCiuffo(COL.ago, rnd), seme + 999));   // punta in alto
  return unisciConTrama([[legno, 2], [aghi, 1]]);
}

/** Ciuffo schiacciato o allungato in altezza (`k`: 0,5 l'ombrello del pino, 1,6 la colonna del pioppo). */
function ciuffoAlto(c, k) {
  const g = ciuffoForma(c, [1, 1], 1, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, c.y + (p.getY(i) - c.y) * k);
  return g;
}

/** Pino domestico: fusto storto, 2–3 branche, ombrello largo e piatto di ciuffi separati attorno alle punte.
 * `det` 0 (medio): fusto e branche a pochi lati, niente rametti, una massa schiacciata per branca e una al centro. */
function pinoForma({ seme }, det = 1) {
  const r = casuale(seme), legno = [], ciuffi = [], hF = 4.6 + 1.2 * r();
  const P0 = [0, -0.5, 0], P2 = [(r() - 0.5) * 1.4, hF, (r() - 0.5) * 1.4], P1 = piega(P0, P2, 0.5, 0.08, r), fase = r() * 6.283;
  legno.push(det ? piedeTronco(ramoCurvo([P0, P1, P2], 0.22, 0.14, COL.cortecciaPino, 10, 9, (u) => u ** 2.2),
    { alta: 1.5, gonfia: 1.65, curva: 3.2, radici: 5, sporgenza: 1.8, fase }) : ramoCurvo([P0, P1, P2], 0.22, 0.13, COL.cortecciaPino, 4, 2));
  const nB = 2 + (r() < 0.6 ? 1 : 0), a0 = r() * 6.283, cime = [];
  for (let k = 0; k < nB; k++) {
    const a = a0 + k * 6.283 / nB + (r() - 0.5) * 0.8, d = 1.7 + 1.1 * r();
    const e = [P2[0] + Math.cos(a) * d, hF + 2.4 + 0.9 * r(), P2[2] + Math.sin(a) * d], b0 = [P2[0], hF - 0.4, P2[2]], pm = piega(b0, e, 0.5, 0.12, r);
    legno.push(det ? ramoCurvo([b0, pm, e], 0.13, 0.04, COL.cortecciaPino, 5, 4) : ramoCurvo([b0, e], 0.13, 0.04, COL.cortecciaPino, 4, 1));
    cime.push(e);
    for (let j = 0; j < 3; j++) {                           // ciuffi attorno alla punta, su rametti corti
      const aj = a + (j - 1) * 1.3 + (r() - 0.5) * 0.5, dj = 0.9 + 0.7 * r();
      const x = e[0] + Math.cos(aj) * dj, z = e[2] + Math.sin(aj) * dj, y = e[1] + 0.25 + 0.3 * r();
      if (det) legno.push(ramoVerso(e[0], e[1], e[2], x, y, z, 0.05, 0.02, COL.cortecciaPino, 3));
      ciuffi.push({ x, y: y + 0.2, z, r: 0.85 + 0.3 * r(), tinta: tintaCiuffo(COL.fogliaPino, r), seme: seme * 31 + ciuffi.length * 17, gruppo: k });
    }
  }
  const cx = cime.reduce((t, e) => t + e[0], 0) / nB, cz = cime.reduce((t, e) => t + e[2], 0) / nB, cy = Math.max(...cime.map((e) => e[1])) + 0.6;
  for (let j = 0; j < 3; j++) ciuffi.push({ x: cx + (r() - 0.5) * 1.2, y: cy + 0.2 * r(), z: cz + (r() - 0.5) * 1.2, r: 0.9 + 0.3 * r(), tinta: tintaCiuffo(COL.fogliaPino, r), seme: seme * 31 + ciuffi.length * 17, gruppo: nB });
  return unisciConTrama([[legno, 2], [det ? ciuffi.map((c) => ciuffoAlto(c, 0.5)) : masseDaCiuffi(ciuffi, seme, 1, 0.5), 1]]);
}

/** Pioppo: fusto alto e dritto, rami corti e ripidi, colonna stretta di ciuffi allungati in verticale, con vuoti.
 * `det` 0 (medio): fusto a 4 lati e quattro masse allungate lungo la colonna. */
function pioppoForma({ seme, alto }, det = 1) {
  const r = casuale(seme), legno = [det ? troncoForma(alto, 8, 10, COL.cortecciaBetulla) : fusto(0.2, 0.05, alto + 0.8, 4, COL.cortecciaBetulla)], ciuffi = [];
  for (let k = 0; k < 9; k++) {
    const y0 = 2.4 + k * (alto - 2.6) / 9, a = k * 2.4 + r() * 0.6, l = 0.9 + 0.6 * r() * (1 - k / 12);
    const x = Math.cos(a) * l * 0.55, z = Math.sin(a) * l * 0.55, y = y0 + l * 1.1;
    if (det) legno.push(ramoVerso(0.1, y0, 0.05, x, y, z, 0.06, 0.02, COL.cortecciaBetulla, 3));
    for (let j = 0; j < 2; j++) ciuffi.push({ x: x + (r() - 0.5) * 0.5, y: y + j * 0.7, z: z + (r() - 0.5) * 0.5, r: 0.5 + 0.2 * r(), tinta: tintaCiuffo(COL.fogliaRiva, r), seme: seme * 31 + ciuffi.length * 17, gruppo: Math.floor(k / 3) });
  }
  for (let j = 0; j < 3; j++) ciuffi.push({ x: (r() - 0.5) * 0.6, y: alto + 0.8 + j * 0.6, z: (r() - 0.5) * 0.6, r: 0.5 - j * 0.08, tinta: tintaCiuffo(COL.fogliaRiva, r), seme: seme * 31 + ciuffi.length * 17, gruppo: 3 });
  return unisciConTrama([[legno, 2], [det ? ciuffi.map((c) => ciuffoAlto(c, 1.6)) : masseDaCiuffi(ciuffi, seme, 1, 1.6), 1]]);
}

/** Betulla: fusto snello bianco con segni scuri a bande, rami sottili che ricadono, chioma leggera di ciuffi piccoli.
 * `det` 0 (medio): fusto a 4 lati e una massa ogni due rami. */
function betullaForma({ seme, alto }, det = 1) {
  const r = casuale(seme), ciuffi = [], legno = [];
  if (det) {
    const t = troncoForma(alto, 8, 12, '#d9d4c6'), p = t.attributes.position, col = t.attributes.color;
    for (let i = 0; i < p.count; i++) {                    // segni scuri a bande irregolari
      const y = p.getY(i), m = rumore3(Math.atan2(p.getZ(i), p.getX(i)) * 1.3, y * 3.1, 0, seme);
      const k = y < 0.4 ? 0.55 : m > 0.72 ? 0.35 : 1;
      col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
    }
    legno.push(t);
  } else legno.push(fusto(0.17, 0.05, alto + 0.4, 4, '#bdb8aa'));
  const fog = [new THREE.Color(COL.fogliaRiva[0]).multiplyScalar(1.1), new THREE.Color(COL.fogliaRiva[1]).multiplyScalar(1.1)];
  for (let k = 0; k < 7; k++) {
    const y0 = 3.2 + k * (alto - 3.2) / 7, a = k * 2.2 + r() * 0.7, l = 1.2 + 0.8 * r() * (1 - k / 9);
    const x1 = Math.cos(a) * l, z1 = Math.sin(a) * l, y1 = y0 + 0.8 + 0.4 * r();
    if (det) legno.push(ramoCurvo([[0.1, y0, 0], [x1 * 0.6, y1, z1 * 0.6], [x1, y1 - 0.5, z1]], 0.05, 0.015, '#cfc9ba', 3, 3));
    for (let j = 0; j < 2; j++) ciuffi.push({ x: x1 * (0.6 + 0.4 * j) + (r() - 0.5) * 0.3, y: y1 - 0.3 - 0.4 * j, z: z1 * (0.6 + 0.4 * j) + (r() - 0.5) * 0.3, r: 0.4 + 0.15 * r(), tinta: tintaCiuffo(fog, r), seme: seme * 31 + ciuffi.length * 17, gruppo: Math.floor(k / 2) });
  }
  for (let j = 0; j < 2; j++) ciuffi.push({ x: (r() - 0.5) * 0.5, y: alto + 0.5 + j * 0.5, z: (r() - 0.5) * 0.5, r: 0.45, tinta: tintaCiuffo(fog, r), seme: seme * 31 + ciuffi.length * 17, gruppo: 3 });
  return unisciConTrama([[legno, 2], [det ? ciuffi.map((c) => ciuffoForma(c, [1, 1], 1, 0)) : masseDaCiuffi(ciuffi, seme), 1]]);
}
