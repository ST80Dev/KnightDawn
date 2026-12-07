// Knight Dawn — rocca del mondo generato (M7). Cinta poligonale irregolare (js/mondo/luoghi.js: 5–8 vertici attorno
// alla cima, diversa per ogni castello), una torre su ogni vertice (tonde o quadrate secondo il castello), mastio
// verso il retro, torre-porta sul lato verso il borgo col minor dislivello e rampa che scende lungo il muro (o dritta,
// se lungo il muro non c'è posto). Il castello di prova di Tavullia resta in castle3d.js.
//
// Coordinate locali come il borgo e il generatore: u lungo il verso del luogo (dalla rocca verso il borgo), v di
// traverso; origine al centro del sito. Le geometrie si costruiscono già nel blocco e si uniscono per materiale
// (docs/PRESTAZIONI.md, passo 6): una manciata di oggetti da disegnare per rocca.
// Interfaccia comune con il borgo: object, solidi, spingiFuori, quotaSuolo, dentro, aggiornaLuci.
// Da qui vengono anche le geometrie e le collisioni che il borgo (borgo3d.js) usa per la sua cinta.

import * as THREE from 'three';
import { creaKit, siToccano, EDIFICI, PALAZZO_COMPLESSO, completaPezzi, creaPiedeMura, piedeDelMuro } from './edifici3d.js';
import { dipingiStemma } from './knight3d.js';
import { SMALTI } from '../mondo/fazioni.js';
import { trattiStrade } from '../mondo/strade.js';
import { cavalliFermi } from './carri3d.js';

/** Misure secondo la classe del luogo. torre: raggio (tonde) o mezzo lato (quadrate). */
export const MISURE_ROCCA = {
  minore:   { altezza: 7.5, spessore: 2.0, torre: 3.2, mastio: { lato: 9, altezza: 18 } },
  casata:   { altezza: 9, spessore: 2.2, torre: 3.6, mastio: { lato: 11, altezza: 22 } },
  maggiore: { altezza: 10, spessore: 2.4, torre: 4.2, mastio: { lato: 13, altezza: 26 } },
  citta:    { altezza: 11, spessore: 2.6, torre: 4.6, mastio: { lato: 14, altezza: 28 } },
};

const PORTA = { larghezza: 3.4, imposta: 3.0, torreLarghezza: 8, sporgenza: 3.5, profondita: 6, sopraMura: 3 };
// Corte del signore (M7, passo 10): il muro interno taglia la cinta di traverso; dietro (lontano dal borgo) `dietro` della
// profondità è la corte del signore, davanti la corte d'armi. Mastio a cavallo del muro, porta ad arco in linea con la porta della rocca.
// `muro`: false su richiesta dell'utente (niente muro interno né seconda porta): le due corti restano come disposizione
// degli edifici (armi davanti, signore dietro), il mastio si appoggia alla cinta sulla linea tra le due.
const CORTI = { dietro: 0.46, muro: false, altezza: 5.5, spessore: 1.3, porta: 3.2, imposta: 3.4 };
// Giardino murato della corte del signore (M7, passo 10c): [largo, fondo] in m per classe, e misure dell'orto.
const GIARDINI = { minore: [15, 11], casata: [19, 14], maggiore: [23, 17], citta: [25, 18] };
const ORTO = [9, 7];
// Edifici lungo le mura (04/12/2026): m fra un edificio e l'altro nella fila; m fra il retro del palazzo e la cinta.
const FILA = { spazio: 2.6 };
// Passaggi (segnalazione dell'utente, 05/12/2026: edifici incastrati, porte irraggiungibili, scalinata murata): m liberi fra
// due edifici; m di fascia libera davanti a ogni porta; m liberi davanti al piede della scalinata del palazzo, che è lunga
// `SCALINATA` m dalla facciata (edifici3d.js, palazzo: pianerottolo 1,8 + 15 gradini da 0,32).
const PASSAGGI = { corridoio: 2.5, porta: 4, scalinata: 8 };
const SCALINATA = 6.6;
// Cortile vivo (richiesta dell'utente, 05/12/2026: cortile vasto e vuoto, terra battuta uniforme). Elementi che non
// sono edifici, tutti nel kit della rocca (si uniscono ai pezzi per materiale: nessuna chiamata in più) tranne i cavalli
// del recinto, una InstancedMesh con la geometria dei cavalli dei carri (carri3d.js, cavalliFermi). Per classe:
//   recinto [largo, fondo, cavalli], campo d'armi [largo, fondo], gruppi di cose a ridosso delle mura.
const CORTILE = {
  recinto: { minore: [8, 6, 2], casata: [10, 7, 3], maggiore: [11, 8, 4], citta: [12, 8, 4] },
  campo: { minore: [9, 7], casata: [11, 8], maggiore: [12, 9], citta: [13, 9] },
  muri: { minore: 4, casata: 6, maggiore: 7, citta: 8 },
  lastrico: 2.4,          // m: larghezza dei percorsi lastricati fra porta, palazzo, cappella e pozzo
  albero: 4.5,            // m: mezzo lato del posto del grande albero (sotto la chioma)
  varco: 2.6,             // m: varco del recinto (e fascia libera davanti, 2,5 m)
};
// Ambienti della rocca (richiesta dell'utente, 06/12/2026: a Wilfield il cortile restava vuoto, tutto contro le mura),
// per classe, in ordine d'importanza: i primi `liberi` in fila libera nel cortile (un lato di piazza d'armi rivolto al
// centro), gli altri addossati alle mura dove c'è posto. Chi non entra si salta. Dopo pozzo e orto, prima del cortile vivo.
const AMBIENTI = {
  minore: ['magazzino', 'granaio', 'prigione', 'cisterna'],
  casata: ['caserma', 'granaio', 'magazzino', 'prigione', 'canile', 'lavatoio', 'cisterna'],
  maggiore: ['caserma', 'granaio', 'magazzino', 'prigione', 'canile', 'falconiera', 'lavatoio', 'cisterna'],
  citta: ['caserma', 'granaio', 'magazzino', 'prigione', 'canile', 'falconiera', 'lavatoio', 'cisterna'],
  liberi: { minore: 1, casata: 2, maggiore: 3, citta: 3 },
};
// Galleria su archi della corte chiusa (città): passaggio coperto sopraelevato dal palazzo al mastio o alla cappella.
// Larga `largo` m, piano di calpestio a `piano` m (sotto resta una luce ≥ 4 m), campate ≤ `campata` m, lunga min…max m.
// Solo se sotto non attraversa edifici e i pilastri non cadono in fasce, corridoi o lotti (vincolo del cardine).
const GALLERIA = { largo: 3, piano: 4.5, campata: 4.5, min: 5, max: 30 };
// Rumore di valore 3D negli shader (terra battuta del cortile).
const RUMORE_GLSL = `
        float kdHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float kdRumore(vec3 x) {
          vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(kdHash(i), kdHash(i + vec3(1, 0, 0)), f.x), mix(kdHash(i + vec3(0, 1, 0)), kdHash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(kdHash(i + vec3(0, 0, 1)), kdHash(i + vec3(1, 0, 1)), f.x), mix(kdHash(i + vec3(0, 1, 1)), kdHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`;
const PALAZZO_MURO = 1.2;
// stacco: m tra la torre-porta e la rampa lungo il muro (così passa fuori dalle torri dei vertici).
const RAMPA = { larghezza: 4.4, stacco: 2.5, pendenza: 0.22, minima: 3, massima: 40, parapetto: 0.5, muretto: 0.45 };
const SCARPA = 0.18;                      // inclinazione della scarpa alla base (tangente: ~10°)
const SOPRA_TORRI = 4;
// Terrazzi sotto la rocca (js/mondo/luoghi.js, piani di tipo 'terrazzo'): cinta bassa con torricelle sugli spigoli.
const TERRAZZO = { altezza: 3.5, spessore: 1.4, torre: 2.2, sopraTorre: 2, tratto: 6 };

// Pietra grigio-bruna (richiesta dell'utente: «meno mattone, più pietra», niente colori terra/fango): i nomi
// restano quelli di prima (mattone = muratura principale, scuro = scarpe, pietra = cornici e lastrici).
const COL = {
  mattone: '#aa9d87', scuro: '#8d8170', pietra: '#c4baa5', merlo: '#a29682',
  legno: '#5b3b20', ferro: '#2e2b28', terra: '#9c8762',
};
const LUCE_RIFLESSA = 0.2;                // come castle3d.js: i lati in ombra non escono neri
const MURATURA = new Set(['mattone', 'scuro', 'pietra', 'merlo']);   // materiali con texture e gradazione

const TORCIA = {
  altezza: 2.7, scostamento: 1.15,
  luce: { colore: '#ff9a40', intensita: 18, distanza: 16, decadimento: 1.7 },
  alone: 2.4,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ─── Geometrie comuni (anche per il borgo) ────────────────────────────────

/** Prisma a facce piane tra due quadrilateri (punti [x, z], stesso ordine), facce verso l'esterno. */
export function prisma(basso, alto, yb, yt, salta = null) {
  // salta: indici delle facce da non fare (3: lato 1–2, 5: lato 3–0), per i muri a pezzi: niente facce interne,
  // che a filo del muro uscivano come righe sottili fra un pezzo e l'altro.
  // yt: un numero (cima piana) o 4 quote, una per vertice di `alto` (cima in pendenza: parapetti delle rampe).
  const V = [...basso.map(([x, z]) => [x, yb, z]), ...alto.map(([x, z], i) => [x, Array.isArray(yt) ? yt[i] : yt, z])];
  const C = [0, 1, 2].map((k) => V.reduce((s, v) => s + v[k], 0) / 8);
  const facce = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  const pos = [];
  for (const [k, f] of facce.entries()) {
    if (salta && salta.includes(k)) continue;
    const [a, b, c, d] = f.map((i) => V[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const fc = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4 - C[k]);
    const tri = n[0] * fc[0] + n[1] * fc[1] + n[2] * fc[2] >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of tri) pos.push(...p);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

// ─── Gradazione delle mura (richiesta dell'utente: «sembra tutto piatto, non si capiscono spigoli e lati») ───
// Con la sola luce emisferica tutte le facce verticali in ombra escono dello stesso colore. Due rimedi senza costi
// di disegno (docs/PRESTAZIONI.md, passo 6: dettaglio in una texture generata una volta):
//   - colore per vertice: più chiaro o più scuro secondo dove guarda la faccia (una «luce del cielo» fissa di
//     traverso), più una leggera variazione di tono a chiazze di qualche metro;
//   - texture a corsi di mattoni e conci (scala di grigi, moltiplica il colore del materiale), coordinate dalla
//     posizione: lungo la faccia e in altezza sulle pareti, in pianta sulle facce orizzontali.
// Ombra secondo il sole (materialeMuro): luce del cielo e riflessa × `minimo` sulle facce girate dal sole; la luce
// riflessa fissa della pietra ridotta (× `riflessa`), perché schiariva uguale tutte le facce in ombra.
const OMBRA_SOLE = { minimo: 0.38, riflessa: 0.5 };
// Minimo dell'ombra in uso, uno per tutte le pietre (uniform condivisa): di pieno giorno sale fino a
// CICLO.riempimento.ombra (cielo.js), di notte e al tramonto resta OMBRA_SOLE.minimo. Lo imposta main.js.
const OMBRA_MINIMO = { value: OMBRA_SOLE.minimo };
/** Ombra delle pietre per l'ora: `pieno` 0 → OMBRA_SOLE.minimo, 1 → `giorno`. */
export function impostaOmbraPietre(pieno, giorno) { OMBRA_MINIMO.value = OMBRA_SOLE.minimo + (giorno - OMBRA_SOLE.minimo) * pieno; }
const GRADAZIONE = { cielo: [-0.6, -0.8], lati: 0.22, chiazze: 0.16, fini: 0.08, tessera: 6.4,
  // Piede più scuro (terra, umidità, ombra del terreno): da `piede` × al piede a 1 in `alto` m; galleria delle porte.
  piede: 0.68, alto: 4, galleria: [0.13, 0.4] };
// Tono di fondo diverso per ogni luogo (richiesta dell'utente), a caso entro questi limiti: chiarezza (×) e calore
// (+ più bruno, − più grigio). Rocca e borgo dello stesso luogo hanno lo stesso tono.
// Una parte dei luoghi (`scuri`) ha pietra molto scura (basalto, pietra annerita: tipico dei castelli fantasy,
// richiesta dell'utente), più fredda; gli altri restano nel range chiaro.
const TONO_LUOGO = { chiaro: [0.82, 1.1], scuri: 0.2, scuro: [0.45, 0.66], caldo: [-0.07, 0.09] };
let _muro = null;
/**
 * Texture della muratura di pietra (512 px = GRADAZIONE.tessera m, 80 px/m), ripetibile e poco regolare (richiesta
 * dell'utente: niente trama a griglia): corsi di altezza diversa, conci di lunghezza diversa con giunti storti,
 * qualcuno alto due corsi; il tono di ogni concio segue un campo a macchie larghe più una parte sua, così chiari e
 * scuri si raggruppano invece di fare una scacchiera. In scala di grigi caldi: moltiplica il colore del materiale.
 */
export function texturaMuro() {
  if (_muro) return _muro;
  const N = 512, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  let seme = 777;
  const rnd = () => ((seme = (seme * 1103515245 + 12345) >>> 0) / 4294967296);
  // Campo di tono a macchie larghe, ripetibile: somma di onde con periodo intero sulla tessera.
  const onde = Array.from({ length: 6 }, () => ({ a: 1 + Math.floor(rnd() * 3), b: Math.floor(rnd() * 3), f: rnd() * 6.28, w: 0.5 + rnd() }));
  const campo = (x, y) => {
    let v = 0, t = 0;
    for (const o of onde) { v += o.w * Math.sin(2 * Math.PI * (o.a * x + o.b * y) / N + o.f); t += o.w; }
    return v / t;                                         // circa −1…1
  };
  g.fillStyle = 'rgb(140,136,128)';                      // malta
  g.fillRect(0, 0, N, N);
  const corsi = [];
  for (let y = 0; y < N;) {
    let h = 16 + Math.floor(rnd() * 26);
    if (N - (y + h) < 16) h = N - y;
    corsi.push([y, h]); y += h;
  }
  const concio = (x, y, w, h) => {
    const m = campo(x + w / 2, y + h / 2);
    let v = 178 + m * 34 + (rnd() - 0.5) * 50;
    if (rnd() < 0.06) v -= 45;                           // qualche concio scuro, raro
    v = clamp(Math.round(v), 80, 245);
    const t = Math.floor(rnd() * 22) - 8;                // > 0 più bruno, < 0 più grigio
    const col = (d) => `rgb(${clamp(v + t + d, 0, 255)},${clamp(v + d, 0, 255)},${clamp(v - t * 0.8 + d - 4, 0, 255)})`;
    const gx = x + 1.5, gy = y + 1.5, gw = w - 3, gh = h - 3, j = () => (rnd() - 0.5) * 4;
    g.fillStyle = col(0);
    g.beginPath();                                       // giunti storti, spigoli smussati
    g.moveTo(gx + 3 + j(), gy + j() * 0.5); g.lineTo(gx + gw * 0.5 + j(), gy + j() * 0.5); g.lineTo(gx + gw - 3 + j(), gy + j() * 0.5);
    g.lineTo(gx + gw + j(), gy + gh * 0.5 + j()); g.lineTo(gx + gw - 3 + j(), gy + gh + j() * 0.5);
    g.lineTo(gx + gw * 0.5 + j(), gy + gh + j() * 0.5); g.lineTo(gx + 3 + j(), gy + gh + j() * 0.5); g.lineTo(gx + j(), gy + gh * 0.5 + j());
    g.closePath(); g.fill();
    for (let k = 0; k < 7; k++) {                        // macchie e venature
      g.fillStyle = `rgba(${rnd() < 0.55 ? '40,34,28' : '255,250,240'},${0.04 + rnd() * 0.1})`;
      g.beginPath();
      g.ellipse(gx + rnd() * gw, gy + rnd() * gh, 2 + rnd() * gw * 0.3, 1 + rnd() * gh * 0.35, rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(30,25,20,0.2)'; g.fillRect(gx + 2, gy + gh - 2, gw - 4, 2);
    g.fillStyle = 'rgba(255,250,240,0.1)'; g.fillRect(gx + 2, gy, gw - 4, 1.5);
  };
  // Conci alti due corsi: si segnano e il corso sotto lascia il posto.
  const occupato = [];
  corsi.forEach(([y, h], ri) => {
    let x = -Math.floor(rnd() * 60);
    while (x < N) {
      const w = 30 + Math.floor(rnd() * 80);
      const fine = x + w;
      const libero = !occupato.some((o) => o.ri === ri && o.x0 < fine && o.x1 > x);
      if (libero) {
        const doppio = ri + 1 < corsi.length && rnd() < 0.08;
        const hh = doppio ? h + corsi[ri + 1][1] : h;
        if (doppio) occupato.push({ ri: ri + 1, x0: x, x1: fine });
        for (const dx of [0, -N, N]) if (x + dx < N && fine + dx > 0) concio(x + dx, y, w, hh);
      }
      x = fine;
    }
  });
  // Grana fine su tutto.
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const k = (rnd() - 0.5) * 18;
    d[i] = clamp(d[i] + k, 0, 255); d[i + 1] = clamp(d[i + 1] + k, 0, 255); d[i + 2] = clamp(d[i + 2] + k, 0, 255);
  }
  g.putImageData(img, 0, 0);
  _muro = new THREE.CanvasTexture(c);
  _muro.colorSpace = THREE.SRGBColorSpace;
  _muro.wrapS = _muro.wrapT = THREE.RepeatWrapping;
  _muro.anisotropy = 4;
  return _muro;
}
const _h3 = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
/**
 * Aggiunge `uv` (dalla posizione) e `color` (lato e chiazze) a una geometria. `orientata` = false per le geometrie
 * a istanze (le normali locali non dicono dove guarda la faccia nel mondo): solo le chiazze.
 */
export function rifinisci(geo, orientata = true, ombra = null, asse = null) {
  const p = geo.attributes.position, n = geo.attributes.normal, G = GRADAZIONE;
  const lc = Math.hypot(G.cielo[0], G.cielo[1]), cx = G.cielo[0] / lc, cz = G.cielo[1] / lc;
  const uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3);
  // Geometrie non indicizzate (quelle unite): coordinate per triangolo dalla normale della sua faccia, e uno
  // scostamento della texture diverso per ogni piano (stessa normale e distanza → stesso scostamento: i due
  // triangoli di una faccia combaciano), così le ripetizioni non si allineano da un tratto di muro all'altro.
  const perFaccia = orientata && !geo.index && p.count % 3 === 0;
  let fnx = 0, fny = 1, fnz = 0, ou = 0, ov = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let nx = n ? n.getX(i) : 0, ny = n ? n.getY(i) : 1, nz = n ? n.getZ(i) : 0;
    if (perFaccia) {
      if (i % 3 === 0) {
        const ax = p.getX(i + 1) - x, ay = p.getY(i + 1) - y, az = p.getZ(i + 1) - z;
        const bx = p.getX(i + 2) - x, by = p.getY(i + 2) - y, bz = p.getZ(i + 2) - z;
        fnx = ay * bz - az * by; fny = az * bx - ax * bz; fnz = ax * by - ay * bx;
        const l = Math.hypot(fnx, fny, fnz) || 1;
        fnx /= l; fny /= l; fnz /= l;
        if (fnx * nx + fny * ny + fnz * nz < 0) { fnx = -fnx; fny = -fny; fnz = -fnz; }
        const dp = fnx * x + fny * y + fnz * z;
        ou = _h3(Math.round(fnx * 40), Math.round(fnz * 40) + Math.round(fny * 7) * 97, Math.round(dp * 2));
        ov = _h3(Math.round(fnz * 40) - 5, Math.round(fnx * 40) + 13, Math.round(dp * 2) + 71);
      }
      nx = fnx; ny = fny; nz = fnz;
    }
    if (Math.abs(ny) > 0.7 && asse && (asse[2 * i] || asse[2 * i + 1])) {
      // Facce in piano o poco inclinate con un asse proprio (falde dei tetti: i coppi corrono lungo la pendenza).
      const ax = asse[2 * i], az = asse[2 * i + 1];
      uv[2 * i] = (x * ax + z * az) / G.tessera + ou; uv[2 * i + 1] = (-x * az + z * ax) / G.tessera + ov;
    } else if (Math.abs(ny) > 0.7) { uv[2 * i] = x / G.tessera + ou; uv[2 * i + 1] = z / G.tessera + ov; } else {
      const l = Math.hypot(nx, nz) || 1, tx = -nz / l, tz = nx / l;
      uv[2 * i] = (x * tx + z * tz) / G.tessera + ou; uv[2 * i + 1] = y / G.tessera + ov;
    }
    let k = ombra ? ombra[i] : 1;
    if (orientata && Math.abs(ny) < 0.7) {
      const l = Math.hypot(nx, nz) || 1;
      k *= 1 - G.lati + G.lati * (0.5 + 0.5 * (nx * cx + nz * cz) / l) * 1.15;   // (× l'ombra del pezzo)
    } else if (orientata && ny < -0.7) k *= 0.7;           // sotto (sporti, parapetti)
    k *= 1 - G.chiazze + 2 * G.chiazze * _h3(Math.floor(x / 4), Math.floor(y / 3), Math.floor(z / 4));
    k *= 1 - G.fini + 2 * G.fini * _h3(Math.floor(x / 1.5) + 7, Math.floor(y / 1.2), Math.floor(z / 1.5) - 3);
    // Un po' più calda o più fredda a chiazze larghe (pietre di cave diverse, licheni, dilavamento).
    const tinta = (_h3(Math.floor(x / 7) - 11, Math.floor(y / 5), Math.floor(z / 7) + 5) - 0.5) * 0.08;
    col[3 * i] = Math.min(1, k * (1 + tinta)); col[3 * i + 1] = Math.min(1, k); col[3 * i + 2] = Math.min(1, k * (1 - tinta));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
/** Materiale di muratura: colore × texture dei corsi × colore per vertice (vedi GRADAZIONE). */
/**
 * `piede` (facoltativo, piedeDelMuro in edifici3d.js): { muschio, forza, alto }. Base sporca: nel primo `alto` m sopra
 * il terreno (attributo `suolo` di unisci con la quota: solo geometrie che lo hanno!) la pietra si scurisce di terra e
 * umido e prende chiazze di muschio della tinta dell'ambiente; il bordo è frastagliato da un rumore sulla posizione.
 * Nessuna geometria: qualche istruzione nello shader, solo sui pixel del muro vicini al terreno.
 */
export function materialeMuro(colore, riflessa, mappa = texturaMuro(), piede = null) {
  const m = new THREE.MeshLambertMaterial({ color: colore, flatShading: true, map: mappa, vertexColors: true });
  m.emissive.set(colore).multiplyScalar(riflessa * OMBRA_SOLE.riflessa);
  const mu = piede && new THREE.Color(piede.muschio);
  // Facce in ombra davvero scure (richiesta dell'utente: una facciata girata dal sole sembrava illuminata come le
  // altre). Senza ombre portate, la luce del cielo e quella riflessa arrivano uguali su ogni parete verticale: qui
  // calano sulle facce girate dalla parte opposta al sole (o alla luna, la luce direzionale più forte), fino a
  // OMBRA_SOLE.minimo. Nessun costo di disegno: due righe nello shader della pietra.
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOmbraMinimo = OMBRA_MINIMO;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uOmbraMinimo;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      #if NUM_DIR_LIGHTS > 0
        vec3 dirSole = vec3(0.0);
        #pragma unroll_loop_start
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) dirSole += directionalLights[ i ].direction * dot(directionalLights[ i ].color, vec3(0.333));
        #pragma unroll_loop_end
        if (dot(dirSole, dirSole) > 1e-6) {
          float versoSole = dot(normal, normalize(dirSole));
          float kOmbra = mix(uOmbraMinimo, 1.0, smoothstep(-0.7, 0.5, versoSole));
          reflectedLight.indirectDiffuse *= kOmbra;
          totalEmissiveRadiance *= kOmbra;
        }
      #endif`);
    if (!piede) return;
    sh.uniforms.uMuschio = { value: new THREE.Vector4(mu.r, mu.g, mu.b, piede.forza) };
    sh.uniforms.uPiedeAlto = { value: piede.alto };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float suolo;\nvarying float vSuolo;\nvarying vec3 vPiedePos;\nvarying float vPiedeSu;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSuolo = suolo;\nvPiedePos = position;\nvPiedeSu = normal.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vSuolo;
        varying vec3 vPiedePos;
        varying float vPiedeSu;
        uniform vec4 uMuschio;
        uniform float uPiedeAlto;
        float kdHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float kdRumore(vec3 x) {
          vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(kdHash(i), kdHash(i + vec3(1, 0, 0)), f.x), mix(kdHash(i + vec3(0, 1, 0)), kdHash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(kdHash(i + vec3(0, 0, 1)), kdHash(i + vec3(1, 0, 1)), f.x), mix(kdHash(i + vec3(0, 1, 1)), kdHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vSuolo < uPiedeAlto * 1.9) {
          vec3 q = vPiedePos * vec3(1.0, 1.4, 1.0);
          float n1 = kdRumore(q * 0.45), n2 = kdRumore(q * 1.7 + 3.1), n3 = kdRumore(q * 5.3 + 7.7);
          float n = n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
          // Bordo a chiazze, da ~0,5 a ~2,3 m; sulle facce in piano (rampe, lastrici) solo a ridosso del terreno.
          float lim = uPiedeAlto * (0.3 + 1.2 * n) * mix(1.0, 0.18, smoothstep(0.5, 0.85, vPiedeSu));
          float k = (1.0 - smoothstep(lim * 0.45, lim, vSuolo)) * (0.78 + 0.22 * n3);
          vec3 c = diffuseColor.rgb;
          float lum = dot(c, vec3(0.3, 0.59, 0.11));
          vec3 terra = c * vec3(0.5, 0.44, 0.36) * (1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.6, vSuolo)));   // umido al piede
          float piatta = smoothstep(0.5, 0.85, vPiedeSu);        // dove si cammina: terra, quasi niente muschio
          float mm = smoothstep(0.36, 0.62, n2 * 0.65 + n1 * 0.35 + 0.2 * (1.0 - clamp(vSuolo / lim, 0.0, 1.0))) * uMuschio.a * (1.0 - 0.85 * piatta);
          vec3 sporco = mix(terra, uMuschio.rgb * lum * 4.0, mm);
          diffuseColor.rgb = mix(c, sporco, k);
        }`);
  };
  m.customProgramCacheKey = () => (piede ? 'muro-ombra-sole-piede' : 'muro-ombra-sole');
  return m;
}

/**
 * Superfici sottili posate sul terreno (ciottolato del borgo, terra battuta e vie dei villaggi): stanno solo 1–2 cm
 * sopra il terreno, perché il cavaliere cammina sul terreno (getHeight) e a 12–14 cm i piedi affondavano nel selciato
 * (segnalazione dell'utente). Il terreno disegnato è a triangoli di 7,8 m e la superficie ha i vertici più fitti: dove il
 * pendio piega fra due vertici il terreno spunterebbe sopra di lei. Per ogni triangolo si campiona il terreno (griglia
 * baricentrica di 5 punti per lato) e, dove lo supera, si alzano i tre vertici quanto basta (+ `margine`): così si alza
 * solo lungo le pieghe, di pochi cm. Solo alla costruzione; lo sfarfallio lo toglie il polygonOffset dei materiali.
 * `pos` (array piatto x, y, z) e `altezza(x, z)` nelle stesse coordinate; `idx` gli indici dei triangoli.
 */
export function appoggiaSulTerreno(pos, idx, altezza, margine = 0.005) {
  const alza = new Float32Array(pos.length / 3), N = 4;
  for (let n = 0; n < idx.length; n += 3) {
    const a = idx[n] * 3, b = idx[n + 1] * 3, c = idx[n + 2] * 3;
    let serve = 0;
    for (let i = 0; i <= N; i++) {
      for (let j = 0; i + j <= N; j++) {
        const la = i / N, lb = j / N, lc = 1 - la - lb;
        const x = la * pos[a] + lb * pos[b] + lc * pos[c], z = la * pos[a + 2] + lb * pos[b + 2] + lc * pos[c + 2];
        const d = altezza(x, z) + margine - (la * pos[a + 1] + lb * pos[b + 1] + lc * pos[c + 1]);
        if (d > serve) serve = d;
      }
    }
    if (serve > 0) for (const v of [a, b, c]) if (serve > alza[v / 3]) alza[v / 3] = serve;
  }
  for (let v = 0; v < alza.length; v++) pos[v * 3 + 1] += alza[v];
}

/** Unisce geometrie (posizione e normale) in una sola, non indicizzata, con uv e colori di rifinisci(). */
/**
 * `quota(x, z)` (facoltativa): terreno visibile nelle coordinate della geometria. Se c'è, ogni vertice porta l'attributo
 * `suolo` (m sopra il terreno) per la base sporca delle mura (materialeMuro con `piede`).
 */
export function unisci(parti, quota = null) {
  if (!parti.length) return null;
  const n = parti.reduce((s, g) => s + (g.index ? g.index.count : g.attributes.position.count), 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ombra = new Float32Array(n), asse = new Float32Array(n * 2);
  const G = GRADAZIONE;
  let o = 0;
  for (const g0 of parti) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, c = p.count;
    pos.set(p.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    // Ombra di ogni pezzo: piede più scuro (dal suo punto più basso), per i volumi alti almeno 2 m; più quella
    // propria del pezzo (attributo `ombra`: la galleria delle porte).
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < c; i++) { const y = p.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const alto = Math.min(G.alto, (y1 - y0) * 0.5), propria = g.attributes.ombra, A = g0.userData.asse;
    if (A) for (let i = 0; i < c; i++) { asse[2 * (o + i)] = A[0]; asse[2 * (o + i) + 1] = A[1]; }
    for (let i = 0; i < c; i++) {
      let k = 1;
      if (y1 - y0 >= 2) { const t = Math.min(1, (p.getY(i) - y0) / alto); k = G.piede + (1 - G.piede) * t * t * (3 - 2 * t); }
      ombra[o + i] = k * (propria ? propria.getX(i) : 1);
    }
    o += c;
    g.dispose();
    if (g !== g0) g0.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  rifinisci(geo, true, ombra, asse);
  if (quota) {
    const su = new Float32Array(n);
    for (let i = 0; i < n; i++) su[i] = pos[3 * i + 1] - quota(pos[3 * i], pos[3 * i + 2]);
    geo.setAttribute('suolo', new THREE.BufferAttribute(su, 1));
  }
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/** true se (u, v) sta dentro il poligono [[u, v]...]. */
export function dentroPoligono(P, u, v) {
  let d = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ui, vi] = P[i], [uj, vj] = P[j];
    if ((vi > v) !== (vj > v) && u < (uj - ui) * (v - vi) / (vj - vi) + ui) d = !d;
  }
  return d;
}

/** Distanza di (u, v) dal contorno del poligono. */
export function distanzaContorno(P, u, v) {
  let d2 = Infinity;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ui, vi] = P[i], [uj, vj] = P[j], eu = uj - ui, ev = vj - vi, l2 = eu * eu + ev * ev;
    const t = l2 > 0 ? clamp(((u - ui) * eu + (v - vi) * ev) / l2, 0, 1) : 0;
    const fu = u - ui - eu * t, fv = v - vi - ev * t;
    d2 = Math.min(d2, fu * fu + fv * fv);
  }
  return Math.sqrt(d2);
}

/** Distanza (m) del punto dal rettangolo orientato { c, s, f, a, b } (a lungo s, b lungo f): negativa dentro. */
export function distanzaLotto(u, v, L) {
  const du = u - L.c[0], dv = v - L.c[1];
  const x = Math.abs(du * L.s[0] + dv * L.s[1]) - L.a, y = Math.abs(du * L.f[0] + dv * L.f[1]) - L.b;
  return Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0);
}
/** Distanza (m) dalla scatola di collisione { cu, cv, au, av, hl, hw }: negativa dentro. */
export const distanzaScatola = (u, v, S) => distanzaLotto(u, v, { c: [S.cu, S.cv], s: [S.au, S.av], f: [-S.av, S.au], a: S.hl, b: S.hw });
/** Distanza (m) dal segmento A–B. */
export function distanzaSegmento(u, v, A, B) {
  const eu = B[0] - A[0], ev = B[1] - A[1], l2 = eu * eu + ev * ev;
  const t = l2 > 0 ? clamp(((u - A[0]) * eu + (v - A[1]) * ev) / l2, 0, 1) : 0;
  return Math.hypot(u - A[0] - eu * t, v - A[1] - ev * t);
}

/** Area con segno (> 0: vertici in senso antiorario nel piano u, v). */
export function areaPoligono(P) {
  let a = 0;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1];
  return a / 2;
}

/** Normale esterna unitaria del lato a→b di un poligono con area di segno `verso`. */
export function normaleLato(a, b, verso) {
  const du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv) || 1;
  return verso > 0 ? [dv / l, -du / l] : [-dv / l, du / l];
}

/** Da coordinate del mondo a locali (u, v) del luogo. */
export function localeDelLuogo(luogo, P) {
  const ux = luogo.verso.x, uz = luogo.verso.z;
  return P.map(([x, z]) => { const dx = x - luogo.x, dz = z - luogo.z; return [dx * ux + dz * uz, -dx * uz + dz * ux]; });
}

/**
 * Collisioni in coordinate locali: scatole orientate { cu, cv, au, av (asse unitario), hl, hw } e cerchi { u, v, r }.
 * Spinge un cerchio fuori da tutte, lungo la normale: il cavaliere scivola lungo i muri.
 * Altezza (gradini e scavalcamento): una forma con `cima` (quota assoluta della sommità) non conta se
 * cima ≤ yPiedi + superabile; senza `cima` è un muro alto, che conta sempre.
 */
export function creaSpinta(scatole, cerchi) {
  return function spingi(u, v, raggio, yPiedi = -Infinity, superabile = 0) {
    const sopra = yPiedi + superabile;
    for (let iter = 0; iter < 5; iter++) {
      let mosso = false;
      for (const s of scatole) {
        if (s.cima !== undefined && s.cima <= sopra) continue;
        const du = u - s.cu, dv = v - s.cv;
        const a = du * s.au + dv * s.av, b = -du * s.av + dv * s.au;
        if (a > s.hl + raggio || a < -s.hl - raggio || b > s.hw + raggio || b < -s.hw - raggio) continue;
        const qa = clamp(a, -s.hl, s.hl), qb = clamp(b, -s.hw, s.hw);
        let ea = a - qa, eb = b - qb;
        const d2 = ea * ea + eb * eb;
        if (d2 >= raggio * raggio) continue;
        let na, nb;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          na = qa + ea / d * raggio; nb = qb + eb / d * raggio;
        } else {
          const vie = [a + s.hl, s.hl - a, b + s.hw, s.hw - b];
          const m = vie.indexOf(Math.min(...vie));
          na = a; nb = b;
          if (m === 0) na = -s.hl - raggio; else if (m === 1) na = s.hl + raggio;
          else if (m === 2) nb = -s.hw - raggio; else nb = s.hw + raggio;
        }
        u = s.cu + na * s.au - nb * s.av; v = s.cv + na * s.av + nb * s.au;
        mosso = true;
      }
      for (const c of cerchi) {
        if (c.cima !== undefined && c.cima <= sopra) continue;
        const eu = u - c.u, ev = v - c.v, d = Math.hypot(eu, ev), min = c.r + raggio;
        if (d >= min) continue;
        if (d > 1e-6) { u = c.u + eu / d * min; v = c.v + ev / d * min; } else u = c.u + min;
        mosso = true;
      }
      if (!mosso) break;
    }
    return [u, v];
  };
}

/** Scatola orientata dal segmento a→b (locale), larghezza tra `d0` e `d1` lungo la normale n. */
export function scatolaLato(a, b, n, d0, d1) {
  const du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv) || 1;
  const m = (d0 + d1) / 2;
  return { cu: (a[0] + b[0]) / 2 + n[0] * m, cv: (a[1] + b[1]) / 2 + n[1] * m, au: du / l, av: dv / l,
    hl: l / 2, hw: Math.abs(d1 - d0) / 2 };
}

/**
 * Torre-porta ad arco (extrusa): centro della faccia sul filo del muro `m`, asse lungo il muro `e`, normale esterna
 * `n`; sporge di `sporgenza` fuori e rientra di `profondita − sporgenza` dentro. Quote: base, cima, fondo del foro
 * (`soglia`), imposta dell'arco. `X, Z` portano da locale a blocco. Ritorna la geometria nel blocco.
 */
export function geoTorrePorta({ m, e, n, gw, pw, sporgenza, profondita, base, cima, soglia, imposta }, X, Z) {
  const s = new THREE.Shape();
  s.moveTo(-gw / 2, base); s.lineTo(gw / 2, base); s.lineTo(gw / 2, cima); s.lineTo(-gw / 2, cima); s.closePath();
  const foro = new THREE.Path();
  foro.moveTo(-pw / 2, soglia); foro.lineTo(pw / 2, soglia); foro.lineTo(pw / 2, imposta);
  foro.absarc(0, imposta, pw / 2, 0, Math.PI, false);
  foro.lineTo(-pw / 2, soglia);
  s.holes.push(foro);
  // 4 tratti in profondità: la galleria ha vertici anche in mezzo, dove è più buia.
  const geo = new THREE.ExtrudeGeometry(s, { depth: profondita, steps: 4, bevelEnabled: false, curveSegments: 10 });
  // Forma: x lungo ±e (il segno tiene il sistema destrorso), y quota, profondità da fuori (sporgenza) verso dentro.
  const sg = e[0] * n[1] - e[1] * n[0] > 0 ? -1 : 1;
  const p = geo.attributes.position;
  geo.computeVertexNormals();
  const sxs = new Float32Array(p.count), ys = new Float32Array(p.count), zs = new Float32Array(p.count), nzs = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    sxs[i] = p.getX(i); ys[i] = p.getY(i); zs[i] = p.getZ(i); nzs[i] = geo.attributes.normal.getZ(i);
    const sx = p.getX(i) * sg, y = p.getY(i), d = sporgenza - p.getZ(i);
    const u = m[0] + e[0] * sx + n[0] * d, v = m[1] + e[1] * sx + n[1] * d;
    p.setXYZ(i, X(u, v), y, Z(u, v));
  }
  // Galleria: le facce del passaggio (sul contorno del foro, normale di traverso alla profondità) più scure, di
  // più a metà galleria; la luce entra dalle due bocche.
  const nrm = geo.attributes.normal, ombra = new Float32Array(p.count), [g0, g1] = GRADAZIONE.galleria;
  for (let i = 0; i < p.count; i++) {
    const sx = sxs[i], y = ys[i], z = zs[i];
    const sulForo = Math.abs(sx) <= pw / 2 + 1e-3 && y >= soglia - 1e-3 && y <= imposta + pw / 2 + 1e-3;
    if (!sulForo || Math.abs(nzs[i]) > 0.5) { ombra[i] = 1; continue; }
    const dentro = Math.min(z, profondita - z) / (profondita / 2);           // 0 alle bocche, 1 a metà
    ombra[i] = g1 + (g0 - g1) * Math.min(1, dentro * 1.6);
  }
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo.computeVertexNormals();
  geo.setAttribute('ombra', new THREE.BufferAttribute(ombra, 1));
  return geo;
}

/**
 * Ghiera dell'arco in pietra chiara, sulle due facce della torre-porta: sporge un poco e fa leggere l'arco anche
 * in ombra. Stessi parametri di geoTorrePorta.
 */
export function geoGhiera({ m, e, n, pw, sporgenza, profondita, imposta }, X, Z) {
  const r0 = pw / 2, r1 = pw / 2 + 0.5, sp = 0.32;
  const s = new THREE.Shape();
  s.moveTo(r1, 0); s.absarc(0, 0, r1, 0, Math.PI, false); s.lineTo(-r0, 0); s.absarc(0, 0, r0, Math.PI, 0, true); s.closePath();
  const sg = e[0] * n[1] - e[1] * n[0] > 0 ? -1 : 1, parti = [];
  for (const faccia of [-0.12, profondita - sp + 0.12]) {      // poco fuori dalla faccia esterna e da quella interna
    const g = new THREE.ExtrudeGeometry(s, { depth: sp, bevelEnabled: false, curveSegments: 10 });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const sx = p.getX(i) * sg, y = p.getY(i) + imposta, d = sporgenza - (p.getZ(i) + faccia);
      const u = m[0] + e[0] * sx + n[0] * d, v = m[1] + e[1] * sx + n[1] * d;
      p.setXYZ(i, X(u, v), y, Z(u, v));
    }
    g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.computeVertexNormals();
    parti.push(g);
  }
  return parti;
}

/** Merlo a coda di rondine: base all'origine, faccia verso +Z. */
function geoMerlo() {
  const w = 0.95, h = 1.4, coda = 0.5;
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h + coda); s.lineTo(0, h); s.lineTo(-w / 2, h + coda);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: false });
  geo.translate(0, 0, -0.275);
  return geo;
}

let _alone = null;
export function texturaAlone() {
  if (_alone) return _alone;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,220,150,1)');
  grad.addColorStop(0.25, 'rgba(255,150,60,0.55)');
  grad.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  _alone = new THREE.CanvasTexture(c);
  _alone.colorSpace = THREE.SRGBColorSpace;
  return _alone;
}

/** Torcia a muro (staffa, manico, fiamma, alone), rivolta verso −Z del gruppo. */
function costruisciTorcia(mat, matFiamma, matAlone) {
  const g = new THREE.Group();
  const staffa = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.35), mat.ferro);
  staffa.position.set(0, 0, -0.17);
  const manico = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.7, 6), mat.legno);
  manico.rotation.x = -0.35;
  manico.position.set(0, 0.2, -0.33);
  const fiamma = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.38, 6), matFiamma);
  fiamma.position.set(0, 0.8, -0.5);
  const alone = new THREE.Sprite(matAlone);
  alone.scale.setScalar(TORCIA.alone);
  alone.position.set(0, 0.78, -0.5);
  g.add(staffa, manico, fiamma, alone);
  return { g, fiamma, alone };
}

/** Pseudo-caso stabile del luogo in [0, 1). */
/** Colore di muratura col tono di fondo del luogo (TONO_LUOGO): chiarezza e calore a caso, stabili per luogo. */
export function tonoDelLuogo(luogo, colore) {
  const T = TONO_LUOGO, c = new THREE.Color(colore);
  const q = casoLuogo(luogo, 31), scuro = q < T.scuri;
  const chiaro = scuro ? T.scuro[0] + (T.scuro[1] - T.scuro[0]) * q / T.scuri
    : T.chiaro[0] + (T.chiaro[1] - T.chiaro[0]) * (q - T.scuri) / (1 - T.scuri);
  const caldo = (T.caldo[0] + (T.caldo[1] - T.caldo[0]) * casoLuogo(luogo, 37)) * (scuro ? 0.4 : 1) - (scuro ? 0.03 : 0);
  c.r = Math.min(1, c.r * chiaro * (1 + caldo)); c.g = Math.min(1, c.g * chiaro); c.b = Math.min(1, c.b * chiaro * (1 - caldo * 1.3));
  return c;
}

// ─── Stendardi della casata (G3 passo 2, docs/FACTIONS.md §2 «Nelle Scene») ──────────────────────────────────────
// Vessilli su aste (rocca, mura, borgo, strada d'arrivo) e drappi appesi sopra gli archi delle porte. Stoffa pesante
// (richiesta dell'utente, 05/12/2026: «pali tutti identici con stendardi quadrati in aria, tesi anche senza vento»): la
// forma la fa il vertex shader (innestoStoffa) con una fase per istanza, zero lavoro CPU per fotogramma. Un vento lento
// e variabile (finché il meteo non ne avrà uno): col poco vento la stoffa pende lungo l'asta e fa pieghe, col vento si
// apre e ondeggia, con onde che corrono dall'asta alla coda e il lembo libero che si muove di più. Forme (iForma.x):
// 0 vessillo d'arme dall'asta, 1 gonfalone con le code pendente da una traversa, 2 pennone triangolare (sulle torri),
// 3 drappo appeso alle mura, quasi fermo. Aste di altezze diverse; la traversa del gonfalone sta nell'asta e si
// chiude nello shader dove non serve. Chiamate come prima: aste, vessilli, drappi per lunghezza.
const STENDARDO = {
  asta: { altezza: 6.5, raggio: 0.07 },
  vessillo: [1.9, 2.2], gonfalone: [1.5, 2.4], pennone: [3.0, 0.85], mastio: [2.4, 2.6],
  drappo: { largo: 1.5, max: 5.5, min: 3 },
  seg: [8, 6],                                // suddivisione delle tele sulle aste (lungo × attraverso)
};
// Tela del drappo (64×224): fascia 6 px, stemma 77 px, campo, coda di rondine 30 px; in metri sul drappo largo 1,5 m.
const TELA_DRAPPO = { alto: 224, testa: 6 + 64 * 1.2, coda: 30 };
const _materialiStendardo = new Map();
let _materialeAsta = null;
// Tempo condiviso da tutte le stoffe: lo aggiorna onBeforeRender della prima che si disegna (niente main.js).
const UNIFORMI_STOFFA = { uTempoStoffa: { value: 0 } };
// Ritmo della stoffa, tutto qui (segnalazione dell'utente, 06/12/2026: «vibrano troppo velocemente al vento»).
// Stoffa pesante: con vento teso un'onda ogni ~2,5 s, in bonaccia ~7 s; raffiche che cambiano in 20–30 s.
const STOFFA = {
  vento: { lento: [0.021, 0.057], raffica: 0.22, peso: 0.12 },  // rad/s delle due onde lente del vento e delle raffiche
  onde: { bonaccia: 0.9, teso: 2.5 },        // rad/s delle onde sul vessillo (dalla bonaccia al vento teso)
  numero: { bonaccia: 3.2, teso: 4.0 },      // onde lungo la stoffa (rad dall'asta alla coda)
  ampiezza: { bonaccia: 0.03, teso: 0.09 },  // × lunghezza della stoffa, al lembo libero
  gonfalone: { onde: [0.6, 1.6], numero: 3.0, ampiezza: [0.02, 0.045], dondolo: 0.45 },
  drappo: 0.35,                              // rad/s del drappo alle mura
  // Drappo staccato dal muro su un braccio (facciate con cornici, 07/12/2026): pende con pieghe verticali, dondola piano.
  staccato: { vento: 0.1, dondolo: 0.3, dondoloAmpiezza: 0.03, onde: [0.5, 1.2], ampiezza: [0.008, 0.02], pieghe: 0.04 },
};
const g3 = (x) => x.toFixed(3);              // numero per il GLSL
const aggiornaTempoStoffa = () => { UNIFORMI_STOFFA.uTempoStoffa.value = (performance.now() / 1000) % 3600; };
const STOFFA_GLSL = /* glsl */`
attribute vec4 iForma;            // forma, fase, larghezza (lungo la stoffa), altezza (attraverso)
uniform float uTempoStoffa;
varying vec3 vStoffa;             // s (0 al lato attaccato, 1 al lembo libero), b (attraverso), forma
float kdVento(float fase) {       // 0 bonaccia … 1 vento teso: lento e variabile, con raffiche per asta
  float t = uTempoStoffa;
  float v = 0.42 + 0.33 * sin(t * ${g3(STOFFA.vento.lento[0])} + 0.7) + 0.22 * sin(t * ${g3(STOFFA.vento.lento[1])} + 2.1);
  return clamp(v + ${g3(STOFFA.vento.peso)} * sin(t * ${g3(STOFFA.vento.raffica)} + fase * 1.7), 0.0, 1.0);
}
vec3 kdStoffa(float s, float b) {
  float forma = iForma.x, fase = iForma.y, L = iForma.z, A = iForma.w, t = uTempoStoffa;
  float k = kdVento(fase);
  if (forma < 2.5 && abs(forma - 1.0) > 0.5) {
    // Vessillo e pennone dall'asta: l'angolo dalla verticale cresce col vento; il lembo libero cede di più.
    float a0 = mix(0.16, 1.45, k) + (forma > 1.5 ? 0.06 : 0.0), c = (1.0 - k) * 0.55 + 0.12 + 0.001;
    float x = L * (cos(a0 - c * s) - cos(a0)) / c;
    float y = -L * (sin(a0) - sin(a0 - c * s)) / c;
    float ph = s * mix(${g3(STOFFA.numero.bonaccia)}, ${g3(STOFFA.numero.teso)}, k) - t * mix(${g3(STOFFA.onde.bonaccia)}, ${g3(STOFFA.onde.teso)}, k) + fase + b * 0.6;
    float am = L * mix(${g3(STOFFA.ampiezza.bonaccia)}, ${g3(STOFFA.ampiezza.teso)}, k) * pow(s, 0.75) + (1.0 - k) * 0.09 * s;
    float z = am * sin(ph) + (1.0 - k) * 0.05 * sin(b * 9.0 + s * 3.0 + fase);
    y += am * 0.3 * k * cos(ph);
    return vec3(0.07 + x, -b * A + y, z);
  }
  if (forma < 2.5) {
    // Gonfalone: pende dalla traversa (s in giù); il vento lo spinge indietro e lo fa ondeggiare.
    float be = k * 0.42 * s + 0.05 * sin(t * ${g3(STOFFA.gonfalone.dondolo)} + fase);
    float ph = s * ${g3(STOFFA.gonfalone.numero)} - t * mix(${g3(STOFFA.gonfalone.onde[0])}, ${g3(STOFFA.gonfalone.onde[1])}, k) + b * 1.5 + fase;
    float z = s * L * sin(be) + L * mix(${g3(STOFFA.gonfalone.ampiezza[0])}, ${g3(STOFFA.gonfalone.ampiezza[1])}, k) * s * sin(ph);
    return vec3((b - 0.5) * A, -s * L * cos(be), 0.14 + z);
  }
  if (forma > 3.5) {
    // Drappo su un braccio, staccato dal muro: pieghe verticali fisse, il vento lo scosta appena e lo fa dondolare.
    float be = k * ${g3(STOFFA.staccato.vento)} * s + ${g3(STOFFA.staccato.dondoloAmpiezza)} * sin(t * ${g3(STOFFA.staccato.dondolo)} + fase);
    float ph = s * 2.5 - t * mix(${g3(STOFFA.staccato.onde[0])}, ${g3(STOFFA.staccato.onde[1])}, k) + b * 1.2 + fase;
    float z = s * L * sin(be) + L * mix(${g3(STOFFA.staccato.ampiezza[0])}, ${g3(STOFFA.staccato.ampiezza[1])}, k) * s * sin(ph)
      + A * ${g3(STOFFA.staccato.pieghe)} * sin(b * 9.42 + fase) * (0.5 + 0.5 * s);
    return vec3((b - 0.5) * A, -s * L * cos(be), z);
  }
  // Drappo alle mura: appeso, quasi fermo; il fondo si scosta appena dal muro (mai dentro).
  float z = s * s * (0.03 + 0.06 * k) * (0.6 + 0.4 * sin(t * ${g3(STOFFA.drappo)} + fase + b * 2.5));
  return vec3((b - 0.5) * A, -s * L, z);
}
vec2 kdSB(vec3 p) {               // il piano di base è 1×1: x lungo, y attraverso (in alto 0) o, ruotato, il contrario
  vec2 q = vec2(p.x + 0.5, 0.5 - p.y);
  return abs(iForma.x - 1.0) < 0.5 || iForma.x > 2.5 ? q.yx : q;
}
`;
function innestoStoffa(sh) {
  sh.uniforms.uTempoStoffa = UNIFORMI_STOFFA.uTempoStoffa;
  sh.vertexShader = STOFFA_GLSL + sh.vertexShader
    .replace('#include <beginnormal_vertex>', `
  vec2 kdQ = kdSB(position);
  vec3 kdP = kdStoffa(kdQ.x, kdQ.y);
  vec3 kdDs = kdStoffa(kdQ.x + 0.02, kdQ.y) - kdP, kdDb = kdStoffa(kdQ.x, kdQ.y + 0.02) - kdP;
  vec3 objectNormal = normalize(cross(kdDs, kdDb));
  if (abs(iForma.x - 1.0) > 0.5 && iForma.x < 2.5) objectNormal = -objectNormal;   // vessillo e pennone: piano girato
  vStoffa = vec3(kdQ, iForma.x);`)
    .replace('#include <begin_vertex>', 'vec3 transformed = kdP;')
    .replace('#include <uv_vertex>', `#include <uv_vertex>
  // Vessillo e pennone: la tela si legge dall'asta; gonfalone: dritta dall'alto (il drappo ha le sue uv).
  vec2 kdUv = kdSB(position);
  if (iForma.x < 2.5) vMapUv = abs(iForma.x - 1.0) < 0.5 ? vec2(kdUv.y, 1.0 - kdUv.x) : vec2(kdUv.x, 1.0 - kdUv.y);`);
  sh.fragmentShader = 'varying vec3 vStoffa;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (vStoffa.z > 1.5 && vStoffa.z < 2.5 && abs(vStoffa.y - 0.5) > 0.5 * (1.0 - 0.94 * vStoffa.x)) discard;   // pennone
  if (abs(vStoffa.z - 1.0) < 0.5 && vStoffa.x > 1.0 - 0.17 * abs(fract(vStoffa.y * 3.0) - 0.5) * 2.0) discard;   // code`);
}
function materialeStoffa(map, extra = {}) {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, ...extra });
  m.onBeforeCompile = innestoStoffa;
  m.customProgramCacheKey = () => 'stoffa';
  return m;
}
function materialeAsta() {
  if (_materialeAsta) return _materialeAsta;
  _materialeAsta = new THREE.MeshLambertMaterial({ color: '#4a3826' });
  // iAsta: altezza (scala), traversa (0/1); la traversa si apre in cima all'asta solo per i gonfaloni.
  _materialeAsta.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 iAsta;\nattribute float aTraversa;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
  vec3 transformed = position;
  if (aTraversa > 0.5) { transformed.y += (iAsta.x - 1.0) * ${STENDARDO.asta.altezza.toFixed(2)}; transformed.x *= iAsta.y; }
  else transformed.y *= iAsta.x;`);
  };
  _materialeAsta.customProgramCacheKey = () => 'asta-stendardo';
  return _materialeAsta;
}
/** Punti locali → coordinate del blocco, con la normale del drappo ruotata come il luogo. */
export function stendardiNelBlocco(punti, X, Z, ux, uz) {
  return punti.map((p) => ({ ...p, x: X(p.u, p.v), z: Z(p.u, p.v),
    nx: p.nu === undefined ? 0 : ux * p.nu - uz * p.nv, nz: p.nu === undefined ? 0 : uz * p.nu + ux * p.nv }));
}
function materialiStendardo(b) {
  let m = _materialiStendardo.get(b.chiave);
  if (m) return m;
  const tela = (w, h, disegna) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    disegna(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  // Vessillo: lo stemma steso su tutta la stoffa (come i vessilli d'arme).
  const vessillo = tela(96, 112, (ctx, w, h) => dipingiStemma(ctx, w, h, b));
  // Drappo: lo stemma nella parte alta, il campo sotto, coda di rondine in fondo (trasparente).
  const drappo = tela(64, 224, (ctx, w, h) => {
    ctx.fillStyle = SMALTI[b.campo];
    ctx.fillRect(0, 0, w, h);
    const alto = w * 1.2;
    const c2 = document.createElement('canvas');
    c2.width = w; c2.height = alto;
    dipingiStemma(c2.getContext('2d'), w, alto, b);
    ctx.drawImage(c2, 0, 6);
    ctx.fillStyle = SMALTI[b.pezza];
    ctx.fillRect(0, 0, w, 6);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.moveTo(w * 0.2, h); ctx.lineTo(w / 2, h - 30); ctx.lineTo(w * 0.8, h); ctx.closePath(); ctx.fill();
  });
  m = { vessillo: materialeStoffa(vessillo), drappo: materialeStoffa(drappo, { alphaTest: 0.5 }) };
  _materialiStendardo.set(b.chiave, m);
  return m;
}
/** Numero fisso in [0, 1) dalla posizione (la stessa asta ha sempre la stessa forma e altezza). */
function casoPunto(p, k) {
  let h = Math.imul(Math.round(p.x * 10) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(p.z * 10) + k * 7919, 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
/**
 * Gli stendardi di una rocca, di un borgo e della loro strada (punti da `stendardi` dei risultati, in coordinate del
 * blocco) con lo stemma `b`. Istanziati (richiesta dell'utente, 05/12/2026: «molti di più»): un'InstancedMesh per le aste,
 * una per le stoffe sulle aste e una per ciascuna delle due lunghezze di drappo (4,5 e 3 m), quanti che siano.
 * Sulle torri (`su: 'torre'`) un pennone su un'asta corta, sul mastio un vessillo grande, altrove vessilli e gonfaloni.
 */
export function creaStendardi(punti, b) {
  const g = new THREE.Group();
  g.name = 'stendardi';
  if (!b || !punti?.length || typeof document === 'undefined') return g;
  const m = materialiStendardo(b);
  const S = STENDARDO, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), U = new THREE.Vector3(1, 1, 1);
  const Y = new THREE.Vector3(0, 1, 0);
  const aste = punti.filter((p) => p.tipo === 'asta');
  // Drappi staccati dal muro (`stacco` m, sotto cornici e marcapiani): un braccio dal muro e una traversa che li regge,
  // istanze in più delle aste (stessa chiamata).
  const staccati = punti.filter((p) => p.tipo === 'drappo' && p.stacco > 0);
  if (aste.length || staccati.length) {
    const H = S.asta.altezza, r = S.asta.raggio;
    const fusto = new THREE.CylinderGeometry(r * 0.7, r, H, 6);
    fusto.translate(0, H / 2, 0);
    const trav = new THREE.CylinderGeometry(r * 0.6, r * 0.6, S.gonfalone[1] + 0.3, 5);
    trav.rotateZ(Math.PI / 2);
    trav.translate(0, H - 0.12, 0.14);
    const pezzi = [fusto, trav].map((x) => x.toNonIndexed()), ga = new THREE.BufferGeometry();
    for (const nome of ['position', 'normal']) {
      ga.setAttribute(nome, new THREE.Float32BufferAttribute([...pezzi[0].attributes[nome].array, ...pezzi[1].attributes[nome].array], 3));
    }
    ga.setAttribute('aTraversa', new THREE.Float32BufferAttribute(
      [...new Array(pezzi[0].attributes.position.count).fill(0), ...new Array(pezzi[1].attributes.position.count).fill(1)], 1));
    const gv = new THREE.PlaneGeometry(1, 1, ...S.seg);
    const n = aste.length, nl = n + staccati.length * 2, iAsta = new Float32Array(nl * 2), iForma = new Float32Array(n * 4);
    const ia = new THREE.InstancedMesh(ga, materialeAsta(), nl), iv = n ? new THREE.InstancedMesh(gv, m.vessillo, n) : null;
    aste.forEach((p, k) => {
      const c1 = casoPunto(p, 1), c2 = casoPunto(p, 2);
      const forma = p.su === 'torre' ? 2 : p.su === 'mastio' ? 0 : c1 < 0.4 ? 1 : 0;
      const alto = p.su === 'torre' ? 0.62 + 0.12 * c2 : p.su === 'mastio' ? 1.15 : p.su === 'tetto' ? 0.7 : 0.78 + 0.4 * c2;
      const [L, A] = forma === 2 ? S.pennone : forma === 1 ? S.gonfalone : p.su === 'mastio' ? S.mastio : S.vessillo;
      iAsta[k * 2] = alto; iAsta[k * 2 + 1] = forma === 1 ? 1 : 0;
      iForma.set([forma, c1 * 40, L * (0.9 + 0.2 * c2), A], k * 4);
      // La stoffa attaccata in cima all'asta; il vento di sempre (0,5 rad) con un poco di gioco da un'asta all'altra.
      // L'asta gira come la sua stoffa (la traversa del gonfalone le sta sopra).
      Q.setFromAxisAngle(Y, 0.5 + (c1 - 0.5) * 0.3 + (forma === 1 ? 1.2 : 0));
      ia.setMatrixAt(k, M.compose(V.set(p.x, p.y, p.z), Q, U));
      const cima = p.y + H * alto - (forma === 1 ? 0.12 : 0.15);
      iv.setMatrixAt(k, M.compose(V.set(p.x, cima, p.z), Q, U));
    });
    const X90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), N = new THREE.Vector3();
    staccati.forEach((p, j) => {
      const k = n + j * 2, yb = p.y + 0.03;
      N.set(p.nx, 0, p.nz).normalize();
      Q.setFromAxisAngle(Y, Math.atan2(p.nx, p.nz));
      // Braccio: un'asta corta coricata, dal muro in fuori fino alla traversa.
      iAsta[k * 2] = p.stacco / H; iAsta[k * 2 + 1] = 0;
      ia.setMatrixAt(k, M.compose(V.set(p.x, yb, p.z), Q.clone().multiply(X90), U));
      // Traversa sola (asta di altezza 0), larga quanto il drappo, all'estremità del braccio.
      iAsta[(k + 1) * 2] = 0; iAsta[(k + 1) * 2 + 1] = (S.drappo.largo + 0.3) / (S.gonfalone[1] + 0.3);
      ia.setMatrixAt(k + 1, M.compose(V.set(p.x + N.x * (p.stacco - 0.14), yb + 0.12, p.z + N.z * (p.stacco - 0.14)), Q, U));
    });
    ia.geometry.setAttribute('iAsta', new THREE.InstancedBufferAttribute(iAsta, 2));
    if (iv) iv.geometry.setAttribute('iForma', new THREE.InstancedBufferAttribute(iForma, 4));
    for (const im of [ia, iv]) { if (!im) continue; im.computeBoundingSphere(); im.boundingSphere.radius += 4; g.add(im); }
    ia.name = 'stendardi-aste';
    if (iv) { iv.name = 'stendardi-vessilli'; iv.onBeforeRender = aggiornaTempoStoffa; }
  }
  // Drappi: tre fasce (stemma in alto e coda in fondo a misura fissa, il campo in mezzo si allunga quanto serve).
  const perAlto = new Map();
  for (const p of punti) {
    if (p.tipo !== 'drappo') continue;
    // Due lunghezze sole (due istanziate): 4,5 m dove c'è posto, se no 3 m (mai più lungo del posto che c'è).
    const h = (p.alto ?? S.drappo.max) >= 4.5 ? 4.5 : S.drappo.min;
    if (!perAlto.has(h)) perAlto.set(h, []);
    perAlto.get(h).push(p);
  }
  for (const [h, lista] of perAlto) {
    // Piano 1×1 (y in alto 0,5) con le uv a tratti: le misure in metri le dà iForma nello shader.
    const geo = new THREE.PlaneGeometry(1, 1, 6, 8);                // 6 colonne: le pieghe dei drappi staccati
    const mpx = S.drappo.largo / 64, T = TELA_DRAPPO;
    const ys = [0, T.testa * mpx / h, 1 - T.coda * mpx / h, 1], vs = [1, 1 - T.testa / T.alto, T.coda / T.alto, 0];
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const s = 0.5 - pos.getY(i);
      let j = 0;
      while (j < 2 && s > ys[j + 1]) j++;
      uv.setY(i, vs[j] + (vs[j + 1] - vs[j]) * (s - ys[j]) / (ys[j + 1] - ys[j]));
    }
    const im = new THREE.InstancedMesh(geo, m.drappo, lista.length);
    const iForma = new Float32Array(lista.length * 4);
    lista.forEach((p, k) => {
      const st = p.stacco > 0 ? p.stacco : 0, nn = Math.hypot(p.nx, p.nz) || 1;
      iForma.set([st ? 4 : 3, casoPunto(p, 3) * 40, h, S.drappo.largo], k * 4);
      im.setMatrixAt(k, M.compose(V.set(p.x + p.nx / nn * st, p.y, p.z + p.nz / nn * st), Q.setFromAxisAngle(Y, Math.atan2(p.nx, p.nz)), U));
    });
    geo.setAttribute('iForma', new THREE.InstancedBufferAttribute(iForma, 4));
    im.computeBoundingSphere();
    im.boundingSphere.radius += h;
    im.name = `stendardi-drappi-${h}`;
    im.onBeforeRender = aggiornaTempoStoffa;
    g.add(im);
  }
  return g;
}

/**
 * Vessilli lungo l'ultimo tratto delle strade che arrivano alla porta del borgo (richiesta dell'utente, 05/12/2026): aste a
 * lato della strada, alternate, a `VESSILLI_STRADA.passi` m dalla porta (o dall'arrivo della rampa lungo le mura). Punti
 * in coordinate del blocco (cx, cz) con la quota da `altezza(x, z)` (del blocco).
 */
const VESSILLI_STRADA = { passi: [12, 27, 42], lato: [3.5, 4.6], strade: 2 };
export function vessilliStrada(carta, luogo, cx, cz, altezza) {
  const P = luogo.porta, out = [];
  if (!P) return out;
  const capi = [P, P.arrivo].filter(Boolean);
  const lista = [];
  for (const t of trattiStrade(carta)) {
    const xs = t.fine ? t.fine.x : t.px, zs = t.fine ? t.fine.z : t.pz, n = xs.length;
    if (n < 2) continue;
    for (const c of capi) {
      if (Math.hypot(xs[0] - c.x, zs[0] - c.z) < 3) lista.push({ t, xs, zs, verso: 1 });
      else if (Math.hypot(xs[n - 1] - c.x, zs[n - 1] - c.z) < 3) lista.push({ t, xs, zs, verso: -1 });
    }
  }
  lista.sort((a, b) => (b.t.classe === 'maestra') - (a.t.classe === 'maestra'));
  for (const { t, xs, zs, verso } of lista.slice(0, VESSILLI_STRADA.strade)) {
    const n = xs.length, idx = (i) => (verso > 0 ? i : n - 1 - i);
    const lato = t.classe === 'maestra' ? VESSILLI_STRADA.lato[1] : VESSILLI_STRADA.lato[0];
    let fatto = 0, k = 0;
    for (let i = 1; i < n && k < VESSILLI_STRADA.passi.length; i++) {
      const ax = xs[idx(i - 1)], az = zs[idx(i - 1)], bx = xs[idx(i)], bz = zs[idx(i)], l = Math.hypot(bx - ax, bz - az);
      while (k < VESSILLI_STRADA.passi.length && fatto + l >= VESSILLI_STRADA.passi[k]) {
        const f = l > 0 ? (VESSILLI_STRADA.passi[k] - fatto) / l : 0, dx = l > 0 ? (bx - ax) / l : 1, dz = l > 0 ? (bz - az) / l : 0;
        const sg = k % 2 ? 1 : -1, x = ax + (bx - ax) * f - dz * lato * sg - cx, z = az + (bz - az) * f + dx * lato * sg - cz;
        const y = altezza(x, z);
        if (Number.isFinite(y)) out.push({ tipo: 'asta', x, y: y - 0.2, z, nx: 0, nz: 0 });
        k++;
      }
      fatto += l;
    }
  }
  return out;
}

function casoLuogo(luogo, k) {
  // Hash intero (uniforme; il vecchio sin(...)·43758 non lo era: 13 «scure» su 34 con soglia al 20 %).
  let h = Math.imul(Math.floor(luogo.x) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.floor(luogo.z) + k * 7919, 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ─── Rocca ───────────────────────────────────────────────────────────────

/** Versione sincrona: costruisce la rocca in un colpo (stesso risultato di createRoccaAPezzi). */
export function createRocca(suolo, luogo, ox, oz, clima = 'temperato', ambiente = 'prato') {
  return completaPezzi(createRoccaAPezzi(suolo, luogo, ox, oz, clima, ambiente));
}

/**
 * Costruisce la rocca di un luogo generato.
 * @param {{getHeight:(x:number, z:number) => number}} suolo  quota del terreno in coordinate del blocco
 * @param {object} luogo  da carta.luoghi (piani con `poligono`, portaRocca, verso, classe)
 * @param {number} ox  centro del sito nel blocco
 * @param {number} oz
 */
export function* createRoccaAPezzi(suolo, luogo, ox, oz, clima = 'temperato', ambiente = 'prato') {
  const K = MISURE_ROCCA[luogo.classe] ?? MISURE_ROCCA.casata;
  const ux = luogo.verso.x, uz = luogo.verso.z;
  const R0 = luogo.piani[0], B = luogo.piani[1];
  const SP = K.spessore, H = K.altezza, RT = K.torre;
  const tonde = casoLuogo(luogo, 1) < 0.55;                // torri tonde o quadrate, per castello
  const X = (u, v) => ox + ux * u - uz * v, Z = (u, v) => oz + uz * u + ux * v;
  const xz = (u, v) => [X(u, v), Z(u, v)];
  const terreno = (u, v) => suolo.getHeight(X(u, v), Z(u, v));
  const inLocale = (x, z) => { const dx = x - ox, dz = z - oz; return [dx * ux + dz * uz, -dx * uz + dz * ux]; };
  const P = localeDelLuogo(luogo, R0.poligono);
  const PB = B ? localeDelLuogo(luogo, B.poligono) : null;
  const verso = areaPoligono(P);
  const N = P.length;

  /** Quote minima e massima del terreno lungo un segmento (ogni ~1,5 m), anche spostato di `fuori` lungo n. */
  function quoteLungo(a, b, n, fuori) {
    const k = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
    let min = Infinity, max = -Infinity;
    for (let i = 0; i <= k; i++) {
      const u = a[0] + (b[0] - a[0]) * i / k, v = a[1] + (b[1] - a[1]) * i / k;
      for (const f of fuori) {
        const h = terreno(u + n[0] * f, v + n[1] * f);
        if (h < min) min = h;
        if (h > max) max = h;
      }
    }
    return { min, max };
  }

  // Quota del cortile: il piano del terrapieno; il terreno dentro resta sotto (scende solo verso il borgo).
  let piano = R0.q;
  for (let i = 0; i < N; i++) {
    const [u, v] = P[i];
    piano = Math.max(piano, terreno(u * 0.7, v * 0.7), terreno(u * 0.35, v * 0.35));
  }
  piano += 0.15;

  const mat = {};
  for (const [k, c] of Object.entries(COL)) {
    mat[k] = MURATURA.has(k) ? materialeMuro(tonoDelLuogo(luogo, c), LUCE_RIFLESSA) : new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    if (!MURATURA.has(k)) mat[k].emissive.set(c).multiplyScalar(LUCE_RIFLESSA);
  }
  // Le stesse pietre con la base sporca (materialeMuro, `piede`) per le parti unite con la quota del terreno.
  const matPiede = {};
  for (const k of ['mattone', 'scuro', 'pietra']) matPiede[k] = materialeMuro(tonoDelLuogo(luogo, COL[k]), LUCE_RIFLESSA, undefined, piedeDelMuro(ambiente));
  const fuoriLato = new Array(N).fill(0);                // scarpa al piede di ogni lato (m oltre il filo), per la fascia
  const dischiPiede = [];                                // torri: { u, v, r } (fascia attorno)
  mat.terra.flatShading = false;
  mat.terra.polygonOffset = true;
  mat.terra.polygonOffsetFactor = -1;
  mat.terra.polygonOffsetUnits = -1;
  // Terra battuta con un po' di variazione (richiesta dell'utente): chiazze più chiare e più scure di qualche metro e una
  // grana di decimetri, dal rumore sulla posizione. Nessuna geometria in più, qualche istruzione per pixel.
  mat.terra.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTerraPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerraPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTerraPos;${RUMORE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float tn = kdRumore(vTerraPos * 0.16) * 0.55 + kdRumore(vTerraPos * 0.6 + 3.7) * 0.3 + kdRumore(vTerraPos * 2.9 + 9.1) * 0.15;
        diffuseColor.rgb *= mix(vec3(0.8, 0.8, 0.8), vec3(1.12, 1.09, 1.03), tn);`);
  };
  mat.terra.customProgramCacheKey = () => 'rocca-terra';
  const parti = { mattone: [], scuro: [], pietra: [], legno: [], terra: [] };
  const scatole = [], cerchi = [];
  const merli = [], beccatelli = [];                     // { u, v, y, nu, nv }
  const quad = (pp) => pp.map(([u, v]) => xz(u, v));

  yield;
  // ─── Porta: sul lato più vicino al punto scelto dal generatore ───
  const pr = luogo.portaRocca;
  const [pu, pv] = pr ? localeDelLuogo(luogo, [[pr.x, pr.z]])[0] : [P[0][0], P[0][1]];
  let latoPorta = 0, dPorta = Infinity;
  for (let i = 0; i < N; i++) {
    const a = P[i], b = P[(i + 1) % N], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = Math.hypot(m[0] - pu, m[1] - pv);
    if (d < dPorta) { dPorta = d; latoPorta = i; }
  }
  const gA = P[latoPorta], gB = P[(latoPorta + 1) % N];
  const gL = Math.hypot(gB[0] - gA[0], gB[1] - gA[1]);
  const ge = [(gB[0] - gA[0]) / gL, (gB[1] - gA[1]) / gL], gn = normaleLato(gA, gB, verso);
  const gm = [(gA[0] + gB[0]) / 2, (gA[1] + gB[1]) / 2];
  const GW = PORTA.torreLarghezza, PW = PORTA.larghezza, SPOR = PORTA.sporgenza;

  yield;
  // ─── Mura: un prisma per lato (o due ai lati della torre-porta), scarpa all'esterno ───
  const cima = piano + H;
  const stendardiL = [];                      // G3 passo 2: { tipo: 'asta'|'drappo', u, v, y, nu?, nv?, alto? } locali
  for (let i = 0; i < N; i++) {
    const a0 = P[i], b0 = P[(i + 1) % N], n = normaleLato(a0, b0, verso);
    const tratti = i === latoPorta
      ? [[a0, [gm[0] - ge[0] * GW / 2, gm[1] - ge[1] * GW / 2]], [[gm[0] + ge[0] * GW / 2, gm[1] + ge[1] * GW / 2], b0]]
      : [[a0, b0]];
    for (const [a, b] of tratti) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.5) continue;
      const q = quoteLungo(a, b, n, [0.5, 2.5]);
      const base = Math.min(q.min, piano) - 1;
      const yS = clamp(q.max + 2.5, base + 1, cima - 2);
      const off = (yS - base) * SCARPA;
      const i0 = [a[0] - n[0] * SP, a[1] - n[1] * SP], i1 = [b[0] - n[0] * SP, b[1] - n[1] * SP];
      // A pezzi di ≤ 4 m: la base sporca segue la quota del terreno ai vertici (unisci con la quota).
      const pz = Math.max(1, Math.ceil(l / 4));
      for (let j = 0; j < pz; j++) {
        const f0 = j / pz, f1 = (j + 1) / pz, L = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
        const A0 = L(a, b, f0), B0 = L(a, b, f1), I0 = L(i0, i1, f0), I1 = L(i0, i1, f1);
        const muro = [I0, I1, B0, A0];
        const salta = [...(j < pz - 1 ? [3] : []), ...(j > 0 ? [5] : [])];
        parti.mattone.push(prisma(quad(muro), quad(muro), base, cima, salta));
        const fuori = [I0, I1, [B0[0] + n[0] * off, B0[1] + n[1] * off], [A0[0] + n[0] * off, A0[1] + n[1] * off]];
        parti.scuro.push(prisma(quad(fuori), quad(muro), base, yS, salta));
      }
      fuoriLato[i] = Math.max(fuoriLato[i], clamp((yS - (q.min + q.max) / 2) * SCARPA, 0, 2.5));
      // Vessilli (richiesta dell'utente, 05/12/2026): un drappo della casata a metà di ogni tratto lungo, appeso ai merli
      // sulla faccia esterna, sopra la scarpa.
      const altoD = Math.min(4.5, cima - 0.6 - yS);
      if (l > 14 && altoD >= 3) stendardiL.push({ tipo: 'drappo', u: (a[0] + b[0]) / 2 + n[0] * 0.08, v: (a[1] + b[1]) / 2 + n[1] * 0.08,
        y: cima - 0.3, nu: n[0], nv: n[1], alto: altoD });
      // Collisione a pezzi di ~3 m: la scarpa sporge di più dove il terreno è più basso.
      const k = Math.max(1, Math.round(l / 3));
      for (let j = 0; j < k; j++) {
        const pa = [a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k];
        const pb = [a[0] + (b[0] - a[0]) * (j + 1) / k, a[1] + (b[1] - a[1]) * (j + 1) / k];
        const qq = quoteLungo(pa, pb, n, [0.5, 1.5]);
        scatole.push(scatolaLato(pa, pb, n, -SP, Math.max(0.2, (yS - qq.min) * SCARPA)));
      }
      // Merli sul filo esterno, lontano dalle torri.
      const libero = RT + 1;
      for (let s = 1; s < l; s += 2) {
        const u = a[0] + (b[0] - a[0]) * s / l, v = a[1] + (b[1] - a[1]) * s / l;
        if (Math.hypot(u - a0[0], v - a0[1]) < libero || Math.hypot(u - b0[0], v - b0[1]) < libero) continue;
        merli.push({ u: u - n[0] * 0.3, v: v - n[1] * 0.3, y: cima, nu: n[0], nv: n[1] });
      }
    }
  }

  yield;
  // ─── Torri sui vertici ───
  for (let i = 0; i < N; i++) {
    const [cu, cv] = P[i];
    const prev = P[(i + N - 1) % N], next = P[(i + 1) % N];
    const n1 = normaleLato(prev, P[i], verso), n2 = normaleLato(P[i], next, verso);
    let bu = n1[0] + n2[0], bv = n1[1] + n2[1];
    const bl = Math.hypot(bu, bv) || 1;
    bu /= bl; bv /= bl;                                   // bisettrice verso l'esterno
    let qMin = Infinity, qMax = -Infinity;
    for (const [du, dv] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
      const h = terreno(cu + du * (RT + 1.5), cv + dv * (RT + 1.5));
      qMin = Math.min(qMin, h); qMax = Math.max(qMax, h);
    }
    const base = Math.min(qMin, piano) - 1;
    const top = cima + SOPRA_TORRI, yS = clamp(qMax + 2.5, base + 1, top - 4);
    const allarga = (yS - base) * SCARPA, par = 1.3;
    if (i % 2 === 0) stendardiL.push({ tipo: 'asta', u: cu, v: cv, y: top - par, su: 'torre' });   // vessillo su una torre sì e una no
    if (tonde) {
      const y0 = (base + yS) / 2, y1 = (yS + top - par) / 2;
      const c1 = new THREE.CylinderGeometry(RT, RT + allarga, yS - base, 14); c1.translate(X(cu, cv), y0, Z(cu, cv));
      const c2 = new THREE.CylinderGeometry(RT, RT, top - par - yS, 14); c2.translate(X(cu, cv), y1, Z(cu, cv));
      const c3 = new THREE.CylinderGeometry(RT + 0.4, RT + 0.4, par, 14); c3.translate(X(cu, cv), top - par / 2, Z(cu, cv));
      const c4 = new THREE.CylinderGeometry(RT + 0.14, RT + 0.14, 0.3, 14); c4.translate(X(cu, cv), yS, Z(cu, cv));
      parti.scuro.push(c1); parti.mattone.push(c2, c3); parti.pietra.push(c4);
      const nm = Math.round(2 * Math.PI * (RT + 0.15) / 1.9);
      for (let k = 0; k < nm; k++) {
        const ang = k / nm * Math.PI * 2, nu = Math.cos(ang), nv = Math.sin(ang);
        merli.push({ u: cu + nu * (RT + 0.15), v: cv + nv * (RT + 0.15), y: top, nu, nv });
        beccatelli.push({ u: cu + nu * (RT + 0.2), v: cv + nv * (RT + 0.2), y: top - par - 0.3, nu, nv });
      }
      cerchi.push({ u: cu, v: cv, r: RT + Math.max(0, yS - qMin) * SCARPA });
      dischiPiede.push({ u: cu, v: cv, r: RT + Math.max(0, yS - (qMin + qMax) / 2) * SCARPA });
    } else {
      // Quadrata, girata lungo la bisettrice (uno spigolo verso l'esterno).
      const au = bu, av = bv, q4 = (h) => [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => [cu + au * a - av * b, cv + av * a + au * b]);
      parti.scuro.push(prisma(quad(q4(RT + allarga)), quad(q4(RT)), base, yS));
      parti.mattone.push(prisma(quad(q4(RT)), quad(q4(RT)), yS, top - par));
      parti.mattone.push(prisma(quad(q4(RT + 0.35)), quad(q4(RT + 0.35)), top - par, top));
      parti.pietra.push(prisma(quad(q4(RT + 0.12)), quad(q4(RT + 0.12)), yS - 0.15, yS + 0.15));
      for (const [nu0, nv0] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nu = au * nu0 - av * nv0, nv = av * nu0 + au * nv0;
        for (const o of [-RT + 0.7, 0, RT - 0.7]) {
          const tu = -nv, tv = nu;
          merli.push({ u: cu + nu * (RT + 0.05) + tu * o, v: cv + nv * (RT + 0.05) + tv * o, y: top, nu, nv });
          beccatelli.push({ u: cu + nu * (RT + 0.1) + tu * o, v: cv + nv * (RT + 0.1) + tv * o, y: top - par - 0.3, nu, nv });
        }
      }
      const h = RT + Math.max(0, yS - qMin) * SCARPA;
      scatole.push({ cu, cv, au, av, hl: h, hw: h });
      dischiPiede.push({ u: cu, v: cv, r: (RT + Math.max(0, yS - (qMin + qMax) / 2) * SCARPA) * 1.2 });
    }
  }

  yield;
  // ─── Terrazzi: cinta bassa sui lati che non toccano la rocca, torricelle sugli spigoli esterni ───
  let terrazzi = 0;
  for (const T of luogo.piani.slice(2)) {
    if (T.tipo !== 'terrazzo' || !T.poligono) continue;
    terrazzi++;
    const PT = localeDelLuogo(luogo, T.poligono), vt = areaPoligono(PT), nT = PT.length, k0 = (T.nRocca ?? 2) - 1;
    const topT = T.q + TERRAZZO.altezza, SPT = TERRAZZO.spessore;
    for (let i = k0; i < nT; i++) {
      const A0 = PT[i], B0 = PT[(i + 1) % nT], n = normaleLato(A0, B0, vt);
      const len = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]), k = Math.max(1, Math.round(len / TERRAZZO.tratto));
      for (let j = 0; j < k; j++) {
        const a = [A0[0] + (B0[0] - A0[0]) * j / k, A0[1] + (B0[1] - A0[1]) * j / k];
        const b = [A0[0] + (B0[0] - A0[0]) * (j + 1) / k, A0[1] + (B0[1] - A0[1]) * (j + 1) / k];
        const q = quoteLungo(a, b, n, [0.5, 2]);
        const base = Math.min(q.min, T.q) - 1, yS = clamp(q.max + 1.5, base + 0.5, topT - 1);
        const off = (yS - base) * SCARPA;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, eu = (b[0] - a[0]) / l * 0.05, ev = (b[1] - a[1]) / l * 0.05;
        const muro = [[a[0] - n[0] * SPT - eu, a[1] - n[1] * SPT - ev], [b[0] - n[0] * SPT + eu, b[1] - n[1] * SPT + ev], [b[0] + eu, b[1] + ev], [a[0] - eu, a[1] - ev]];
        parti.mattone.push(prisma(quad(muro), quad(muro), base, topT));
        const fuori = [muro[0], muro[1], [muro[2][0] + n[0] * off, muro[2][1] + n[1] * off], [muro[3][0] + n[0] * off, muro[3][1] + n[1] * off]];
        parti.scuro.push(prisma(quad(fuori), quad(muro), base, yS));
        scatole.push(scatolaLato(a, b, n, -SPT, Math.max(0.2, (yS - q.min) * SCARPA)));
        const m = Math.max(1, Math.floor(l / 2));
        for (let t = 0; t < m; t++) {
          const f = (t + 0.5) / m, u = a[0] + (b[0] - a[0]) * f, v = a[1] + (b[1] - a[1]) * f;
          if (i === k0 && Math.hypot(u - A0[0], v - A0[1]) < RT + 1) continue;          // dentro la torre della rocca
          if (i === nT - 1 && Math.hypot(u - B0[0], v - B0[1]) < RT + 1) continue;
          merli.push({ u: u - n[0] * 0.3, v: v - n[1] * 0.3, y: topT, nu: n[0], nv: n[1] });
        }
      }
    }
    // Torricelle sugli spigoli esterni (i vertici che non sono della rocca).
    for (let i = k0 + 1; i < nT; i++) {
      const [cu, cv] = PT[i], rt = TERRAZZO.torre;
      let qMin = Infinity;
      for (const [du, dv] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) qMin = Math.min(qMin, terreno(cu + du * (rt + 1), cv + dv * (rt + 1)));
      const base = Math.min(qMin, T.q) - 1, top = topT + TERRAZZO.sopraTorre;
      if (tonde) {
        const c = new THREE.CylinderGeometry(rt, rt + (T.q + 1.5 - base) * SCARPA, top - base, 12);
        c.translate(X(cu, cv), (base + top) / 2, Z(cu, cv));
        parti.mattone.push(c);
        const nm = Math.round(2 * Math.PI * rt / 1.9);
        for (let k = 0; k < nm; k++) {
          const ang = k / nm * Math.PI * 2, nu = Math.cos(ang), nv = Math.sin(ang);
          merli.push({ u: cu + nu * (rt - 0.2), v: cv + nv * (rt - 0.2), y: top, nu, nv });
        }
        cerchi.push({ u: cu, v: cv, r: rt + 0.3 });
      } else {
        const q4t = (h) => [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => [cu + a, cv + b]);
        parti.mattone.push(prisma(quad(q4t(rt)), quad(q4t(rt)), base, top));
        for (const [nu, nv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          for (const o of [-rt + 0.6, rt - 0.6]) merli.push({ u: cu + nu * (rt - 0.2) - nv * o, v: cv + nv * (rt - 0.2) + nu * o, y: top, nu, nv });
        }
        scatole.push({ cu, cv, au: 1, av: 0, hl: rt + 0.2, hw: rt + 0.2 });
      }
    }
  }

  yield;
  // ─── Muro interno tra corte d'armi (davanti) e corte del signore (dietro), mastio a cavallo del muro ───
  let mastioL = null, corti = null;
  {
    let uMin = Infinity, uMax = -Infinity;
    for (const [u] of P) { uMin = Math.min(uMin, u); uMax = Math.max(uMax, u); }
    const uC = uMin + CORTI.dietro * (uMax - uMin);
    const vs = [];
    for (let i = 0; i < N; i++) {
      const a = P[i], b = P[(i + 1) % N];
      if ((a[0] - uC) * (b[0] - uC) < 0) vs.push(a[1] + (uC - a[0]) / (b[0] - a[0]) * (b[1] - a[1]));
    }
    const k = K.mastio.lato, h = k / 2, serve = h + SP + 1;
    if (vs.length >= 2) {
      vs.sort((a, b) => a - b);
      const v0 = vs[0] + SP * 0.5, v1 = vs[vs.length - 1] - SP * 0.5, L = v1 - v0;
      // Porta del muro interno in linea con la porta della rocca (il passaggio tra le due corti resta dritto e lascia
      // spazio ai lati per gli edifici); mastio a metà del tratto più lungo dei due che restano.
      // Dalla linea della porta della rocca verso il centro del muro, finché davanti e dietro la porta interna c'è spazio
      // (dove la cinta corre di sbieco, accanto al capo del muro l'altra corte può essere già fuori).
      const libera = (v) => [-5, 5].every((du) => dentroPoligono(P, uC + du, v) && distanzaContorno(P, uC + du, v) >= SP + 2.5);
      let vg = clamp(gm[1], v0 + CORTI.porta / 2 + 2, v1 - CORTI.porta / 2 - 2);
      const verso0 = (v0 + v1) / 2 > vg ? 1 : -1;
      for (let k = 0; k < 40 && !libera(vg); k++) vg += verso0;
      const lungoSotto = vg - v0 > v1 - vg;
      const [ta, tb] = lungoSotto ? [v0, vg - CORTI.porta / 2 - 1] : [vg + CORTI.porta / 2 + 1, v1];
      let vm = null;
      if (CORTI.muro) {
        for (let k = 0; k <= 10 && vm === null; k++) {      // dal centro del tratto verso i capi
          for (const sg of [1, -1]) {
            const v = (ta + tb) / 2 + sg * k * (tb - ta) / 22;
            if (v - h < ta || v + h > tb || vm !== null) continue;
            if (dentroPoligono(P, uC, v) && distanzaContorno(P, uC, v) >= serve * Math.SQRT1_2 + 1) vm = v;
          }
        }
      } else {
        // Senza muro interno il mastio si appoggia alla cinta, dal capo del tratto più lungo verso l'interno.
        const capo = lungoSotto ? ta : tb, verso = lungoSotto ? 1 : -1;
        for (let k = 0; k <= 40 && vm === null; k++) {
          const v = capo + verso * (h + k * 0.5);
          if ((verso > 0 && v + h > tb) || (verso < 0 && v - h < ta)) break;
          if (dentroPoligono(P, uC, v) && distanzaContorno(P, uC, v) >= serve * Math.SQRT1_2 + 1) vm = v;
        }
      }
      if (vm !== null) corti = { uC, v0, v1, vm, vg };
    }
    // Mastio: sul muro interno, o (cinta troppo stretta) verso il retro come prima.
    let cm;
    if (corti) cm = [corti.uC, corti.vm];
    else {
      let iRetro = 0;
      for (let i = 1; i < N; i++) if (P[i][0] < P[iRetro][0]) iRetro = i;
      cm = [0, 0];
      for (let t = 0.7; t >= 0; t -= 0.05) {
        const c = [P[iRetro][0] * t, P[iRetro][1] * t];
        if (dentroPoligono(P, c[0], c[1]) && distanzaContorno(P, c[0], c[1]) >= h * Math.SQRT2 + SP + 1) { cm = c; break; }
      }
    }
    const q4 = (e) => [[-h - e, -h - e], [h + e, -h - e], [h + e, h + e], [-h - e, h + e]].map(([a, b]) => [cm[0] + a, cm[1] + b]);
    mastioL = { c: cm, s: [1, 0], f: [0, 1], a: h + 1.5, b: h + 1.5 };
    const base = piano - 1, yS = piano + 1.5, top = piano + K.mastio.altezza, par = 1.4, off = (yS - base) * SCARPA;
    stendardiL.push({ tipo: 'asta', u: cm[0], v: cm[1], y: top - par, su: 'mastio' });   // G3 passo 2: sul terrazzo del mastio
    parti.scuro.push(prisma(quad(q4(off)), quad(q4(0)), base, yS));
    parti.mattone.push(prisma(quad(q4(0)), quad(q4(0)), yS, top - par));
    parti.mattone.push(prisma(quad(q4(0.4)), quad(q4(0.4)), top - par, top));
    parti.pietra.push(prisma(quad(q4(0.14)), quad(q4(0.14)), yS - 0.15, yS + 0.15));
    for (const [nu, nv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cnt = Math.round(k / 1.9);
      for (let i = 0; i < cnt; i++) {
        const o = -h + k * (i + 0.5) / cnt, tu = -nv, tv = nu;
        merli.push({ u: cm[0] + nu * (h + 0.1) + tu * o, v: cm[1] + nv * (h + 0.1) + tv * o, y: top, nu, nv });
        beccatelli.push({ u: cm[0] + nu * (h + 0.15) + tu * o, v: cm[1] + nv * (h + 0.15) + tv * o, y: top - par - 0.3, nu, nv });
      }
    }
    scatole.push({ cu: cm[0], cv: cm[1], au: 1, av: 0, hl: h + off * 0.6, hw: h + off * 0.6 });

    if (corti && CORTI.muro) {
      // Tratti del muro: dal capo al mastio, dal mastio alla porta, dalla porta all'altro capo.
      const { uC, v0, v1, vm, vg } = corti, t = CORTI.spessore / 2, yT = piano + CORTI.altezza, pw = CORTI.porta / 2;
      const buchi = [[vm - h, vm + h], [vg - pw, vg + pw]].sort((a, b) => a[0] - b[0]);
      const tratti = [[v0, buchi[0][0]], [buchi[0][1], buchi[1][0]], [buchi[1][1], v1]].filter(([a, b]) => b - a > 0.5);
      const rett4 = (a, b, e = 0) => [[uC - t - e, a], [uC + t + e, a], [uC + t + e, b], [uC - t - e, b]];
      for (const [a, b] of tratti) {
        parti.mattone.push(prisma(quad(rett4(a, b)), quad(rett4(a, b)), piano - 1, yT));
        parti.pietra.push(prisma(quad(rett4(a, b, 0.12)), quad(rett4(a, b, 0.12)), yT - 0.35, yT - 0.1));   // cornice
        scatole.push({ cu: uC, cv: (a + b) / 2, au: 0, av: 1, hl: (b - a) / 2, hw: t + 0.05 });
        for (const nu of [1, -1]) {                       // merli verso le due corti
          const cnt = Math.max(1, Math.round((b - a) / 1.9));
          for (let i = 0; i < cnt; i++) merli.push({ u: uC + nu * (t - 0.15), v: a + (b - a) * (i + 0.5) / cnt, y: yT, nu, nv: 0 });
        }
      }
      // Porta ad arco: architrave sopra il varco, stipiti in pietra chiara.
      const arco = rett4(vg - pw, vg + pw);
      parti.mattone.push(prisma(quad(arco), quad(arco), piano + CORTI.imposta, yT));
      parti.pietra.push(prisma(quad(rett4(vg - pw, vg + pw, 0.1)), quad(rett4(vg - pw, vg + pw, 0.1)), piano + CORTI.imposta - 0.3, piano + CORTI.imposta));
      for (const sgn of [-1, 1]) {
        const st = rett4(vg + sgn * pw - 0.25, vg + sgn * pw + 0.25, 0.08);
        parti.pietra.push(prisma(quad(st), quad(st), piano - 0.2, piano + CORTI.imposta));
      }
    }
  }

  yield;
  // ─── Torre-porta ───
  const torce = [];
  let luceTorce = null;
  {
    const qT = quoteLungo([gm[0] - ge[0] * GW / 2, gm[1] - ge[1] * GW / 2], [gm[0] + ge[0] * GW / 2, gm[1] + ge[1] * GW / 2], gn, [SPOR + 1, 0]);
    const base = Math.min(qT.min, piano) - 1.5, imposta = piano + PORTA.imposta;
    const tp = { m: gm, e: ge, n: gn, gw: GW, pw: PW, sporgenza: SPOR, profondita: PORTA.profondita,
      base, cima: cima + PORTA.sopraMura, soglia: piano - 0.4, imposta };
    parti.mattone.push(geoTorrePorta(tp, X, Z));
    parti.pietra.push(...geoGhiera(tp, X, Z));
    const dentroT = SPOR - PORTA.profondita;             // faccia interna (negativa: dentro la cinta)
    // Battenti aperti contro la faccia interna; lastrico del passaggio.
    for (const s of [-1, 1]) {
      const a = [gm[0] + ge[0] * s * PW / 2 + gn[0] * dentroT, gm[1] + ge[1] * s * PW / 2 + gn[1] * dentroT];
      const b = [gm[0] + ge[0] * s * PW + gn[0] * dentroT, gm[1] + ge[1] * s * PW + gn[1] * dentroT];
      const fb = [[a[0], a[1]], [b[0], b[1]], [b[0] - gn[0] * 0.14, b[1] - gn[1] * 0.14], [a[0] - gn[0] * 0.14, a[1] - gn[1] * 0.14]];
      parti.legno.push(prisma(quad(fb), quad(fb), piano - 0.2, imposta + 0.6));
      // Spalle della porta (collisione): tra il passaggio e lo spigolo della torre.
      const c0 = (PW / 2 + GW / 2) / 2 * s;
      scatole.push({ cu: gm[0] + ge[0] * c0 + gn[0] * (SPOR + dentroT) / 2, cv: gm[1] + ge[1] * c0 + gn[1] * (SPOR + dentroT) / 2,
        au: ge[0], av: ge[1], hl: (GW / 2 - PW / 2) / 2, hw: (SPOR - dentroT) / 2 + 0.15 });
    }
    // Merli della torre-porta.
    const top = cima + PORTA.sopraMura;
    stendardiL.push({ tipo: 'drappo', u: gm[0] + gn[0] * (SPOR + 0.06), v: gm[1] + gn[1] * (SPOR + 0.06), y: top - 0.5,
      nu: gn[0], nv: gn[1], alto: top - 0.5 - (imposta + PW / 2 + 0.5) });
    for (let k = 0; k < 4; k++) {
      const o = -GW / 2 + 0.6 + (GW - 1.2) * k / 3;
      merli.push({ u: gm[0] + ge[0] * o + gn[0] * (SPOR - 0.3), v: gm[1] + ge[1] * o + gn[1] * (SPOR - 0.3), y: top, nu: gn[0], nv: gn[1] });
      merli.push({ u: gm[0] + ge[0] * o + gn[0] * (dentroT + 0.3), v: gm[1] + ge[1] * o + gn[1] * (dentroT + 0.3), y: top, nu: -gn[0], nv: -gn[1] });
    }
    // Torce ai lati dell'arco, sulla faccia esterna, e una luce sola tra le due.
    const matFiamma = new THREE.MeshBasicMaterial({ color: '#ffcf70', fog: false });
    const matAlone = new THREE.SpriteMaterial({ map: texturaAlone(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true });
    const nx = ux * gn[0] - uz * gn[1], nz = uz * gn[0] + ux * gn[1];
    for (const s of [-1, 1]) {
      const t = costruisciTorcia(mat, matFiamma, matAlone);
      const o = s * (PW / 2 + TORCIA.scostamento);
      t.g.position.set(X(gm[0] + ge[0] * o + gn[0] * SPOR, gm[1] + ge[1] * o + gn[1] * SPOR), piano + TORCIA.altezza,
        Z(gm[0] + ge[0] * o + gn[0] * SPOR, gm[1] + ge[1] * o + gn[1] * SPOR));
      t.g.rotation.y = Math.atan2(-nx, -nz);
      torce.push(t);
    }
    luceTorce = new THREE.PointLight(TORCIA.luce.colore, 0, TORCIA.luce.distanza, TORCIA.luce.decadimento);
    luceTorce.position.set(X(gm[0] + gn[0] * (SPOR + 1.2), gm[1] + gn[1] * (SPOR + 1.2)), piano + TORCIA.altezza + 0.6,
      Z(gm[0] + gn[0] * (SPOR + 1.2), gm[1] + gn[1] * (SPOR + 1.2)));
  }

  yield;
  // ─── Pianerottolo e rampa: lungo il muro o dritta, la più corta che arriva a terra ───
  // Il borgo scende dalla rocca: una rampa dritta giù per il pendio insegue il terreno e si allunga; lungo il muro
  // (di traverso al pendio) arriva prima. Pianerottolo davanti alla porta: e ∈ [−PLm, PLm], n ∈ [SPOR, SPOR + DL].
  // La rampa parte dal suo fianco (lungo il muro, discosta quanto basta a passare fuori dalle torri dei vertici) o dal
  // suo fronte (dritta); deve restare dentro il borgo, fuori dalla rocca e lontana dalle torri.
  const W = RAMPA.larghezza, PLm = PW / 2 + 0.8, STACCO = RAMPA.stacco, DL = STACCO + W;
  const loc = (e, d) => [gm[0] + ge[0] * e + gn[0] * d, gm[1] + ge[1] * e + gn[1] * d];
  const opzioni = [];
  for (const s of [-1, 1]) opzioni.push({ start: loc(s * PLm, SPOR + STACCO + W / 2), dir: [ge[0] * s, ge[1] * s], lato: s });
  opzioni.push({ start: loc(0, SPOR + DL), dir: gn, lato: 0 });
  const libera = (u, v) => {
    if (dentroPoligono(P, u, v) || distanzaContorno(P, u, v) < W / 2 + 0.5) return false;
    for (const [tu, tv] of P) if (Math.hypot(u - tu, v - tv) < RT + 2 + W / 2) return false;
    return !PB || (dentroPoligono(PB, u, v) && distanzaContorno(PB, u, v) >= W / 2 + 0.5);
  };
  // All'arrivo serve spazio per scendere e girare: lontano dalla cinta del borgo.
  const arrivo = (u, v) => !PB || (dentroPoligono(PB, u, v) && distanzaContorno(PB, u, v) >= W / 2 + 4);
  let rampa = null;
  for (const o of opzioni) {
    let migliore = null;
    for (let l = RAMPA.minima; l <= RAMPA.massima + 1e-6; l += 0.5) {
      const fine = [o.start[0] + o.dir[0] * l, o.start[1] + o.dir[1] * l];
      if (!libera(...fine)) break;
      const oltre = [fine[0] + o.dir[0] * 8, fine[1] + o.dir[1] * 8];
      if (!arrivo(...oltre)) continue;
      const g = Math.abs(piano - terreno(...fine)) / l;
      if (!migliore || g < migliore.g - 0.005) migliore = { g, l };
      if (g <= RAMPA.pendenza) break;
    }
    if (!migliore) continue;
    // Prima quelle che arrivano entro la pendenza, poi la più corta; altrimenti la meno ripida.
    const costo = migliore.g <= RAMPA.pendenza + 1e-9 ? migliore.l : 1000 + migliore.g * 100;
    if (!rampa || costo < rampa.costo) rampa = { ...o, l: migliore.l, g: migliore.g, costo };
  }
  if (!rampa) rampa = { ...opzioni[2], l: RAMPA.minima, g: Math.abs(piano - terreno(...opzioni[2].start)) / RAMPA.minima, costo: 1e9 };
  const rFine = [rampa.start[0] + rampa.dir[0] * rampa.l, rampa.start[1] + rampa.dir[1] * rampa.l];
  const qFine = terreno(...rFine);
  const rpu = -rampa.dir[1], rpv = rampa.dir[0];          // di traverso alla rampa
  /** Parametri della rampa nel punto: t lungo (0–l), s di traverso; null fuori. */
  const sullaRampa = (u, v) => {
    const du = u - rampa.start[0], dv = v - rampa.start[1];
    const t = du * rampa.dir[0] + dv * rampa.dir[1], s = du * rpu + dv * rpv;
    return t >= -0.01 && t <= rampa.l && Math.abs(s) <= W / 2 ? t : null;
  };
  const quotaRampa = (t) => piano + (qFine - piano) * clamp(t / rampa.l, 0, 1);
  const sulPianerottolo = (u, v) => {
    const du = u - gm[0], dv = v - gm[1], e = du * ge[0] + dv * ge[1], d = du * gn[0] + dv * gn[1];
    return Math.abs(e) <= PLm + 0.01 && d >= SPOR - 0.01 && d <= SPOR + DL + 0.01;
  };
  {
    // Pianerottolo: blocco pieno fino sotto il terreno.
    const pl = [loc(-PLm, SPOR), loc(PLm, SPOR), loc(PLm, SPOR + DL), loc(-PLm, SPOR + DL)];
    let qm = Infinity;
    for (const [u, v] of pl) qm = Math.min(qm, terreno(u, v));
    parti.pietra.push(prisma(quad(pl), quad(pl), Math.min(qm, piano) - 0.6, piano));
    // Rampa: superficie in pendenza e fianchi fino sotto il terreno, a tratti di ~1,5 m.
    const n = Math.max(2, Math.ceil(rampa.l / 1.5));
    const pos = [];
    const P3 = (t, s, y) => { const u = rampa.start[0] + rampa.dir[0] * t + rpu * s, v = rampa.start[1] + rampa.dir[1] * t + rpv * s; return [X(u, v), y, Z(u, v)]; };
    const terra = (t, s) => terreno(rampa.start[0] + rampa.dir[0] * t + rpu * s, rampa.start[1] + rampa.dir[1] * t + rpv * s);
    const tri = (a, b, c) => pos.push(...a, ...b, ...c);
    for (let i = 0; i < n; i++) {
      const t0 = rampa.l * i / n, t1 = rampa.l * (i + 1) / n, y0 = quotaRampa(t0), y1 = quotaRampa(t1);
      const a = P3(t0, -W / 2, y0), b = P3(t0, W / 2, y0), c = P3(t1, W / 2, y1), d = P3(t1, -W / 2, y1);
      tri(a, b, c); tri(a, c, d);
      for (const s of [-W / 2, W / 2]) {
        const yb = Math.min(terra(t0, s), terra(t1, s)) - 0.5;
        const p0 = P3(t0, s, Math.max(y0, yb)), p1 = P3(t1, s, Math.max(y1, yb)), q0 = P3(t0, s, yb), q1 = P3(t1, s, yb);
        tri(p0, q0, q1); tri(p0, q1, p1);
        tri(p0, q1, q0); tri(p0, p1, q1);                 // doppia faccia: il verso dipende dal lato
        // Parapetto (non sul pianerottolo né all'arrivo).
        const sp = Math.sign(s) * (W / 2 + RAMPA.muretto / 2);
        const qa = [rampa.start[0] + rampa.dir[0] * t0 + rpu * sp, rampa.start[1] + rampa.dir[1] * t0 + rpv * sp];
        const qb = [rampa.start[0] + rampa.dir[0] * t1 + rpu * sp, rampa.start[1] + rampa.dir[1] * t1 + rpv * sp];
        const hw = RAMPA.muretto / 2, pp = [[qa[0] - rpu * hw, qa[1] - rpv * hw], [qb[0] - rpu * hw, qb[1] - rpv * hw], [qb[0] + rpu * hw, qb[1] + rpv * hw], [qa[0] + rpu * hw, qa[1] + rpv * hw]];
        parti.scuro.push(prisma(quad(pp), quad(pp), yb, [y0, y1, y1, y0].map((y) => y + RAMPA.parapetto)));   // in pendenza
        scatole.push({ cu: (qa[0] + qb[0]) / 2, cv: (qa[1] + qb[1]) / 2, au: rampa.dir[0], av: rampa.dir[1], hl: (t1 - t0) / 2 + 0.05, hw,
          cima: Math.max(y0, y1) + RAMPA.parapetto });   // muretto basso: si scavalca (non verso un salto alto)
      }
    }
    {
      // Testata in fondo alla rampa, fino sotto il terreno: prima il fondo era aperto e, dove il terreno scende oltre
      // l'arrivo, sotto la rampa si vedeva il vuoto (segnalazione dell'utente: «un buco dove si stacca dal terreno»).
      const tl = rampa.l, yE = quotaRampa(tl), yb = Math.min(terra(tl, -W / 2), terra(tl, 0), terra(tl, W / 2)) - 0.5;
      const sp = W / 2 + RAMPA.muretto;
      const a = P3(tl, -sp, yE), b = P3(tl, sp, yE), c = P3(tl, sp, Math.min(yb, yE - 0.3)), d = P3(tl, -sp, Math.min(yb, yE - 0.3));
      tri(a, b, c); tri(a, c, d); tri(a, c, b); tri(a, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    parti.pietra.push(geo);
    // Parapetti del pianerottolo dove non arriva la rampa.
    // Il fianco da cui parte la rampa resta chiuso nel tratto tra la torre-porta e la rampa (STACCO).
    const lati = [[[-PLm, SPOR + DL], [PLm, SPOR + DL]], [[-PLm, SPOR], [-PLm, SPOR + DL]], [[PLm, SPOR], [PLm, SPOR + DL]]];
    if (rampa.lato) lati.push([[rampa.lato * PLm, SPOR], [rampa.lato * PLm, SPOR + STACCO]]);
    const aperto = rampa.lato === 0 ? 0 : rampa.lato < 0 ? 1 : 2;
    lati.forEach(([e0, e1], k) => {
      if (k === aperto) return;
      const a = loc(e0[0], e0[1]), b = loc(e1[0], e1[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const au = (b[0] - a[0]) / l, av = (b[1] - a[1]) / l, hw = RAMPA.muretto / 2;
      const pp = [[a[0] - av * hw, a[1] + au * hw], [b[0] - av * hw, b[1] + au * hw], [b[0] + av * hw, b[1] - au * hw], [a[0] + av * hw, a[1] - au * hw]];
      parti.scuro.push(prisma(quad(pp), quad(pp), piano - 1, piano + RAMPA.parapetto));
      scatole.push({ cu: (a[0] + b[0]) / 2, cv: (a[1] + b[1]) / 2, au, av, hl: l / 2, hw, cima: piano + RAMPA.parapetto });
    });
  }

  yield;
  // ─── Cortile: piano di terra battuta dentro la cinta, lastrico nel passaggio ───
  {
    const s = new THREE.Shape(P.map(([u, v]) => new THREE.Vector2(u, v)));
    const g = new THREE.ShapeGeometry(s);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i); p.setXYZ(i, X(u, v), piano, Z(u, v)); }
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
    parti.terra.push(g);
    const dentroT = SPOR - PORTA.profondita;
    const lp = [loc(-PW / 2, dentroT - 1), loc(PW / 2, dentroT - 1), loc(PW / 2, SPOR), loc(-PW / 2, SPOR)];
    parti.pietra.push(prisma(quad(lp), quad(lp), piano - 0.3, piano + 0.01));
  }

  yield;
  // ─── Oggetti: uno per materiale, merli e beccatelli a istanze ───
  const object = new THREE.Group();
  object.name = 'rocca';
  const solidi = [];
  // Terreno visibile per la base sporca: nel cortile (oltre metà spessore dal filo esterno) il piano del cortile.
  const quotaVista = (x, z) => {
    const [u, v] = inLocale(x, z), h = terreno(u, v);
    return dentroPoligono(P, u, v) && distanzaContorno(P, u, v) > SP * 0.5 ? Math.max(h, piano) : h;
  };
  for (const [k, lista] of Object.entries(parti)) {
    const sporca = k in matPiede;
    const geo = unisci(lista, sporca ? quotaVista : null);
    if (!geo) continue;
    const m = new THREE.Mesh(geo, sporca ? matPiede[k] : mat[k]);
    m.name = `rocca-${k}`;
    object.add(m);
    if (k === 'mattone' || k === 'scuro') solidi.push(m);
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), yAx = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1), p3 = new THREE.Vector3();
  const istanze = (geo, m, lista, nome) => {
    const im = new THREE.InstancedMesh(geo, m, lista.length);
    lista.forEach((e, i) => {
      const nx = ux * e.nu - uz * e.nv, nz = uz * e.nu + ux * e.nv;
      q4.setFromAxisAngle(yAx, Math.atan2(nx, nz));
      im.setMatrixAt(i, m4.compose(p3.set(X(e.u, e.v), e.y, Z(e.u, e.v)), q4, s1));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.name = nome;
    object.add(im);
  };
  yield;
  // ─── Edifici del cortile (passo 5): cappella e pozzo; sala d'armi e armeria nel castello di casata e nella sede
  // maggiore. Addossati alle mura (facciata verso il cortile), o liberi nel cortile se lungo le mura non c'è posto.
  const kit = creaKit({ X, Z, ux, uz, terreno, luogo, seme: (Math.floor(luogo.x) * 19349663) ^ (Math.floor(luogo.z) * 83492791), nome: 'rocca-edifici', contesto: 'rocca', clima, zone: 1 });   // la rocca sta in una zona sola: meno chiamate
  let giardinoFatto = null;                      // giardino murato: centro, misure e varco (locali)
  const corteFatta = new Set();                  // giardino, orto e pertinenze davvero costruiti (F3 e prove)
  const cavalliCortile = [];                     // cavalli del recinto (cavalliFermi, dopo il kit)
  const misureCortile = { lastrico: 0, recinto: 0, cavalli: 0, campo: 0, albero: 0, muri: 0 };
  let lottiRocca = [], corridoiRocca = [];      // per liberoAlberi (vegetazione3d.js)
  const posati = {};                             // tipo → { u, v, fu, fv, misure } (il cortile vivo si mette accanto)
  const ingombri = [];                           // { tipo, c, s, f, a, b }: pianta di ogni edificio e tettoia (verifica)
  const edificioK = (tipo, o) => {
    posati[tipo] = o;
    const E = o.misure ? { ...EDIFICI[tipo], ...o.misure } : EDIFICI[tipo], f = [o.fu, o.fv];
    ingombri.push({ tipo, c: [o.u, o.v], f, s: [-f[1], f[0]], a: E.largo / 2, b: E.fondo / 2 });
    if (E.recinto) ingombri.push({ tipo: tipo + '-recinto', c: [o.u + -f[1] * (E.largo / 2 + E.recinto / 2 + 0.5), o.v + f[0] * (E.largo / 2 + E.recinto / 2 + 0.5)], f, s: [-f[1], f[0]], a: E.recinto / 2, b: E.fondo / 2 });
    return kit.edificio(tipo, o);
  };
  {
    const lotti = [mastioL];
    lottiRocca = lotti;
    const passaggio = [gm[0] - gn[0] * (PORTA.profondita - SPOR + 4), gm[1] - gn[1] * (PORTA.profondita - SPOR + 4)];
    // Zona: 'armi' davanti al muro interno, 'signore' dietro (con le corti); null ovunque (cinta senza muro interno).
    let zona = null;
    // Corridoi liberi: dall'ingresso della rocca alla porta del muro interno, e da lì al centro della corte del signore.
    // Col muro interno: dall'ingresso alla porta interna e da lì verso il centro della corte del signore. Senza muro
    // (passo 10b) basta tenere libero il passaggio dall'ingresso al cortile: niente porta interna da raggiungere.
    const corridoi = !corti ? [[passaggio, [0, 0]]]
      : CORTI.muro ? [[passaggio, [corti.uC + 2, corti.vg]], [[corti.uC - 2, corti.vg], [corti.uC - 8, corti.vg]]]
        : [[passaggio, [corti.uC - 2, corti.vg]]];
    corridoiRocca = corridoi;
    const nelCorridoio = (u, v) => corridoi.some(([a, b]) => {
      const du = b[0] - a[0], dv = b[1] - a[1], l2 = du * du + dv * dv || 1;
      const t = clamp(((u - a[0]) * du + (v - a[1]) * dv) / l2, 0, 1);
      return Math.hypot(u - a[0] - du * t, v - a[1] - dv * t) < 2.5;
    });
    const nellaZona = (u, v) => {
      if (nelCorridoio(u, v)) return false;
      if (!corti) return true;
      if (CORTI.muro && Math.hypot(u - corti.uC, v - corti.vg) < 4) return false;           // varco del muro interno
      if (nelCorridoio(u, v)) return false;                                                  // corridoi liberi
      if (!zona) return true;
      // Senza muro interno il confine tra le corti è elastico (6 m oltre la linea): gli edifici si separano coi lotti.
      const m2 = CORTI.muro ? CORTI.spessore / 2 + 0.6 : -6;
      return zona === 'armi' ? u > corti.uC + m2 : u < corti.uC - m2;
    };
    const libero = (L) => {
      // Campioni ogni ~2 m sul lotto (bordi compresi): un corridoio non passa tra un campione e l'altro.
      const ni = Math.max(2, Math.ceil(L.a)), nj = Math.max(2, Math.ceil(L.b));
      for (let ii = 0; ii <= ni; ii++) for (let jj = 0; jj <= nj; jj++) {
        const i = -1 + 2 * ii / ni, j = -1 + 2 * jj / nj;
        const u = L.c[0] + L.s[0] * L.a * i + L.f[0] * L.b * j, v = L.c[1] + L.s[1] * L.a * i + L.f[1] * L.b * j;
        if (!dentroPoligono(P, u, v) || distanzaContorno(P, u, v) < SP + 0.3 || !nellaZona(u, v)) return false;
        for (const [tu, tv] of P) if (Math.hypot(u - tu, v - tv) < RT + 1.2) return false;
        if (Math.hypot(u - passaggio[0], v - passaggio[1]) < 6) return false;
      }
      // Fra edifici un corridoio di PASSAGGI.corridoio m; contro le fasce davanti alle porte basta non toccarle.
      return !lotti.some((A) => siToccano(A, L, A.fascia || L.fascia ? 0.3 : PASSAGGI.corridoio));
    };
    /**
     * Lotto `L` con la sua fascia libera davanti (profondità `prof` lungo f): libero insieme; poi entrano in `lotti` il corpo
     * e la fascia (che resta vuota: ci si arriva dalla porta della rocca). Restituisce true se è libero.
     */
    const conFascia = (L, prof = PASSAGGI.porta) => {
      const tutto = { c: [L.c[0] + L.f[0] * prof / 2, L.c[1] + L.f[1] * prof / 2], f: L.f, s: L.s, a: L.a, b: L.b + prof / 2 };
      if (!libero(tutto)) return false;
      lotti.push(L, { c: [L.c[0] + L.f[0] * (L.b + prof / 2), L.c[1] + L.f[1] * (L.b + prof / 2)], f: L.f, s: L.s, a: L.a, b: prof / 2, fascia: true });
      return true;
    };
    /** Galleria su archi (GALLERIA) dal complesso del palazzo al mastio o alla cappella; true se fatta. */
    const galleria = () => {
      const G = GALLERIA, vicino = (L, p) => {                     // punto del rettangolo L più vicino a p
        const du = p[0] - L.c[0], dv = p[1] - L.c[1];
        const x = clamp(du * L.s[0] + dv * L.s[1], -L.a, L.a), y = clamp(du * L.f[0] + dv * L.f[1], -L.b, L.b);
        return [L.c[0] + L.s[0] * x + L.f[0] * y, L.c[1] + L.s[1] * x + L.f[1] * y];
      };
      const dentroL = (L, p, m) => Math.abs((p[0] - L.c[0]) * L.s[0] + (p[1] - L.c[1]) * L.s[1]) < L.a + m
        && Math.abs((p[0] - L.c[0]) * L.f[0] + (p[1] - L.c[1]) * L.f[1]) < L.b + m;
      const pc = posati.cappella, Ecp = pc && { ...EDIFICI.cappella, ...(pc.misure ?? {}) };
      const mete = [mastioL, pc && { c: [pc.u, pc.v], f: [pc.fu, pc.fv], s: [-pc.fv, pc.fu], a: Ecp.largo / 2, b: Ecp.fondo / 2 }].filter(Boolean);
      const mie = palazzoFatto.lotti.filter((L) => !L.fascia);
      for (const T of mete) {
        let best = null;
        for (const L of mie) {
          const A = vicino(L, T.c), B = vicino(T, A), l = Math.hypot(B[0] - A[0], B[1] - A[1]);
          if (!best || l < best.l) best = { A, B, l, L };
        }
        if (!best || best.l < G.min || best.l > G.max) continue;
        const { A, B, l } = best, d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], n = [-d[1], d[0]];
        const pt2 = (t, o) => [A[0] + d[0] * t + n[0] * o, A[1] + d[1] * t + n[1] * o];
        let ok = true;                                             // sotto: niente edifici (le fasce sì)
        for (let t = 0.8; t <= l - 0.8 && ok; t += 0.5) for (const o of [-G.largo / 2, 0, G.largo / 2]) {
          const p = pt2(t, o);
          if (!dentroPoligono(P, ...p) || distanzaContorno(P, ...p) < SP + 0.3 || lotti.some((L) => L !== best.L && L !== T && !L.fascia && dentroL(L, p, 0.1))) { ok = false; break; }
        }
        if (!ok) continue;
        const nb = Math.max(1, Math.ceil(l / G.campata)), pil = [];
        for (let k = 1; k < nb; k++) pil.push(k * l / nb);
        const lottiPil = pil.map((t) => ({ c: pt2(t, 0), s: d, f: n, a: 0.3, b: G.largo / 2 - 0.05 }));
        if (lottiPil.some((Lp) => !libero(Lp))) continue;
        // Fatta: piano, muri coi finestrini, tetto a due falde, pilastri e archi sulle due facce.
        const Y0 = piano - 0.15, yP = Y0 + G.piano, m = pt2(l / 2, 0);
        const rq = (c, a, b) => kit.q4(kit.rett(c, d, n, a, b));
        const pr = (c, a, b, y0, y1, mat = 'pietra', segni = {}) => kit.aggiungi(mat, prisma(rq(c, a, b), rq(c, a, b), y0, y1), segni);
        pr(m, l / 2, G.largo / 2, yP - 0.4, yP);
        for (const sg of [-1, 1]) {
          pr(pt2(l / 2, sg * (G.largo / 2 - 0.12)), l / 2, 0.12, yP, yP + 2.3);
          for (let k = 0; k < nb; k++) {
            const q = pt2((k + 0.5) * l / nb, sg * (G.largo / 2 + 0.01));
            kit.dettaglio({ tipo: 'finestra', u: q[0], v: q[1], y: yP + 1.3, fu: n[0] * sg, fv: n[1] * sg, sx: 0.7, sy: 1.0 });
          }
          const R = [[-l / 2, 0], [l / 2, 0], [l / 2, sg * (G.largo / 2 + 0.35)], [-l / 2, sg * (G.largo / 2 + 0.35)]]
            .map(([t, o]) => { const q = pt2(l / 2 + t, o); return [X(...q), Z(...q)]; });
          kit.aggiungi('tetto', prisma(R, R, yP + 2.15, [yP + 3.0, yP + 3.0, yP + 2.25, yP + 2.25]));
        }
        const sost = [0, ...pil, l];
        for (const t of pil) {
          pr(pt2(t, 0), 0.3, G.largo / 2 - 0.05, Y0 - 0.3, yP - 0.4, 'pietra', { sporco: 1 });
          kit.ostacolo({ cu: pt2(t, 0)[0], cv: pt2(t, 0)[1], au: d[0], av: d[1], hl: 0.32, hw: G.largo / 2 });
        }
        for (let k = 0; k < sost.length - 1; k++) {                // archi a tutto sesto fra i sostegni
          const ta = sost[k] + (k ? 0.3 : 0.05), tb = sost[k + 1] - (k < sost.length - 2 ? 0.3 : 0.05), rA = (tb - ta) / 2, tm = (ta + tb) / 2;
          const yI = yP - 0.4 - rA, NA = 8;
          for (const sg of [-1, 1]) for (let kk = 0; kk < NA; kk++) {
            const a0 = Math.PI * kk / NA, a1 = Math.PI * (kk + 1) / NA;
            const x0 = tm - Math.cos(a0) * rA, x1 = tm - Math.cos(a1) * rA, y0 = yI + Math.sin(a0) * rA, y1 = yI + Math.sin(a1) * rA;
            const o = sg * (G.largo / 2 - 0.2);
            const Ra = [[x0, o - 0.2], [x1, o - 0.2], [x1, o + 0.2], [x0, o + 0.2]].map(([t, oo]) => { const q = pt2(t, oo); return [X(...q), Z(...q)]; });
            kit.aggiungi('pietra', prisma(Ra, Ra, yP - 0.38, [y0, y1, y1, y0]));
          }
        }
        lotti.push({ c: m, s: d, f: n, a: l / 2, b: G.largo / 2, fascia: true }, ...lottiPil);
        return true;
      }
      return false;
    };
    // Il palazzo per primo (è il più grande e la corte del signore è sua), poi gli altri.
    const palazzo = luogo.classe === 'minore' ? 'palazzoMinore'
      : luogo.classe === 'maggiore' || luogo.classe === 'citta' ? 'palazzoMaggiore' : 'palazzo';
    const tipi = luogo.classe === 'minore' ? [] : ['armeria'];   // dopo il giardino e le pertinenze
    const edificiFatti = new Set();
    let palazzoFatto = null;
    // Palazzo: ricerca dedicata nella corte del signore, dal fondo verso il muro interno, prima rivolto verso la porta
    // interna e poi in 16 direzioni; se non ci sta, la taglia più piccola (la casa dei signori c'è sempre).
    {
      // Senza muro interno il palazzo può stare ovunque nella cinta (dal fondo verso l'ingresso, il primo posto buono).
      zona = CORTI.muro && corti ? 'signore' : null;
      // Punto verso cui guarda la facciata: la porta del muro interno; senza corti (cinta di sbieco, nessun posto per il
      // mastio sulla linea) il centro della cinta in linea con la porta della rocca.
      const rif = corti ? [corti.uC, corti.vg] : [(Math.min(...P.map((q) => q[0])) + Math.max(...P.map((q) => q[0]))) / 2, gm[1]];
      // Dalla misura della classe in giù, a passi (−2 m di larghezza, −1 m di profondità, un piano in meno sotto i 16 m):
      // il palazzo c'è sempre, più piccolo dove la cinta è stretta.
      const E0 = EDIFICI[palazzo], taglie = [];
      for (let k = 0; ; k++) {
        const largo = E0.largo - 2 * k, fondo = Math.max(8, E0.fondo - k);
        if (largo < 10) break;
        taglie.push({ largo, fondo, piani: largo < 16 ? 2 : largo < 22 ? Math.min(3, E0.piani) : E0.piani });
      }
      const uMin = Math.min(...P.map((p) => p[0]));
      // Davanti al corpo: scalinata frontale e loggia (edifici3d.js, palazzo), ~7 m; senza scalinata poco.
      // Davanti al corpo: la scalinata (edifici3d.js, palazzo: da 14 m di facciata e 3 piani) e lo spazio libero davanti al
      // suo piede; senza scalinata la fascia davanti alla porta.
      const davanti = (M) => (M.largo >= 14 && M.piani >= 3 ? SCALINATA + PASSAGGI.scalinata : PASSAGGI.porta);
      // Prima contro le mura (richiesta dell'utente, 04/12/2026: edifici lungo le mura, cortile libero al centro): il lato
      // più lontano dalla porta dove ci sta, col retro a `PALAZZO_MURO` m dal muro e la facciata verso il cortile.
      const latiFondo = Array.from({ length: N }, (_, i) => i).filter((i) => i !== latoPorta)
        .map((i) => { const A = P[i], Bv = P[(i + 1) % N]; return { i, d: Math.hypot((A[0] + Bv[0]) / 2 - gm[0], (A[1] + Bv[1]) / 2 - gm[1]) }; })
        .sort((x, y) => y.d - x.d);
      /** Il lotto del palazzo diviso in corpo (con la scalinata) e fascia libera davanti. */
      const lottiPalazzo = (L, M, ext) => {
        const scala = ext > PASSAGGI.porta ? SCALINATA : 0, libera = ext - scala, bc = (M.fondo + scala) / 2;
        const cC = [L.c[0] - L.f[0] * (L.b - bc), L.c[1] - L.f[1] * (L.b - bc)];
        const cF = [L.c[0] + L.f[0] * (L.b - libera / 2), L.c[1] + L.f[1] * (L.b - libera / 2)];
        return [{ c: cC, f: L.f, s: L.s, a: L.a, b: bc }, { c: cF, f: L.f, s: L.s, a: L.a, b: libera / 2, fascia: true }];
      };
      // Per ogni misura, prima contro le mura e poi libero: il palazzo si rimpicciolisce solo se non ci sta in nessun modo.
      const controMuro = (M) => {
        for (const { i } of latiFondo) {
          const A = P[i], Bv = P[(i + 1) % N], l = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
          if (l < M.largo + 2 * (RT + 1.5)) continue;
          const n = normaleLato(A, Bv, verso), t = [(Bv[0] - A[0]) / l, (Bv[1] - A[1]) / l], f = [-n[0], -n[1]];
          const ext = davanti(M), dC = SP + PALAZZO_MURO + (M.fondo + ext) / 2;
          let fatto = null;
          // Dal centro del lato verso i capi.
          for (let k = 0; k * 1.5 <= l / 2 && !fatto; k++) for (const sg of k ? [1, -1] : [1]) {
            const x = l / 2 + sg * k * 1.5;
            const L = { c: [A[0] + t[0] * x - n[0] * dC, A[1] + t[1] * x - n[1] * dC], f, s: [-f[1], f[0]], a: M.largo / 2 + 0.6, b: (M.fondo + ext) / 2 };
            if (libero(L)) { fatto = L; break; }
          }
          if (!fatto) continue;
          lotti.push(...lottiPalazzo(fatto, M, ext));
          const c = [fatto.c[0] - f[0] * ext / 2, fatto.c[1] - f[1] * ext / 2];
          const r0 = edificioK(palazzo, { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano - 0.15, misure: M });
          edificiFatti.add('palazzo');
          palazzoFatto = { c, f, s: fatto.s, M, L: fatto, stemma: r0?.stemma, colmo: r0?.colmo };
          return true;
        }
        return false;
      };
      // Complesso (richiesta dell'utente, 06/12/2026: cortili spogli, «a volte un vero castello con archi e diversi edifici
      // collegati»): casata a L, maggiore a U, città a corte chiusa (C); se non entra si scende (C → U → L), poi il palazzo
      // semplice di prima. Solo contro le mura, sul lato più lontano dalla porta; si tiene solo se dopo resta posto per la
      // cappella (garantita).
      const Ec = EDIFICI.cappella;
      const cappellaCiSta = () => {
        const ca = Ec.largo * 0.85 / 2, cb = (Ec.fondo * 0.85 + PASSAGGI.porta) / 2, zona0 = zona;
        zona = null;
        const us = P.map((q) => q[0]), vs = P.map((q) => q[1]);
        try {
          for (let u = Math.min(...us); u <= Math.max(...us); u += 2) for (let v = Math.min(...vs); v <= Math.max(...vs); v += 2) {
            for (const f of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (libero({ c: [u, v], f, s: [-f[1], f[0]], a: ca, b: cb })) return true;
          }
          return false;
        } finally { zona = zona0; }
      };
      const forme = luogo.classe === 'casata' ? ['L'] : luogo.classe === 'maggiore' ? ['U', 'L'] : luogo.classe === 'citta' ? ['C', 'U', 'L'] : [];
      for (const forma of forme) {
        if (palazzoFatto) break;
        const C = PALAZZO_COMPLESSO[forma], M = { largo: E0.largo, fondo: E0.fondo, piani: E0.piani, forma };
        const ext = C.avanti + 4, B = M.fondo, A = M.largo, lato = kit.rnd() < 0.5 ? -1 : 1;   // lato dell'ala nella L
        for (const { i } of latiFondo) {
          if (palazzoFatto) break;
          const A0 = P[i], B0 = P[(i + 1) % N], l = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]);
          if (l < A + 2 * (RT + 1.5)) continue;
          const n = normaleLato(A0, B0, verso), t = [(B0[0] - A0[0]) / l, (B0[1] - A0[1]) / l], f = [-n[0], -n[1]], sv = [-f[1], f[0]];
          const dC = SP + PALAZZO_MURO + (B + ext) / 2;
          for (let k = 0; k * 1.5 <= l / 2 && !palazzoFatto; k++) for (const sg of k ? [1, -1] : [1]) {
            const x = l / 2 + sg * k * 1.5, c0 = [A0[0] + t[0] * x - n[0] * dC, A0[1] + t[1] * x - n[1] * dC];
            const L = { c: c0, f, s: sv, a: A / 2 + 0.6, b: (B + ext) / 2 };
            if (!libero(L)) continue;
            const cB = [c0[0] - f[0] * (L.b - B / 2), c0[1] - f[1] * (L.b - B / 2)];
            const qq = (ts, d) => [cB[0] + sv[0] * ts + f[0] * d, cB[1] + sv[1] * ts + f[1] * d];
            const nuovi = [{ c: cB, f, s: sv, a: A / 2 + 0.6, b: B / 2 },
              { c: qq(0, B / 2 + C.avanti + 2), f, s: sv, a: A / 2 + 0.6, b: 2, fascia: true }];
            if (forma === 'U' || forma === 'C') {
              const dC = forma === 'C' ? C.avanti - C.fronte : C.avanti, lib = A / 2 - C.ala;
              for (const g of [-1, 1]) nuovi.push({ c: qq(g * (A / 2 - C.ala / 2), B / 2 + C.avanti / 2), f, s: sv, a: C.ala / 2, b: C.avanti / 2 });
              nuovi.push({ c: qq(0, B / 2 + dC / 2), f, s: sv, a: lib, b: dC / 2, fascia: true });
              if (forma === 'C') {                               // ala davanti ai lati dell'androne, e l'androne libero
                const w = C.androne / 2, hw = (lib - w) / 2, dF = B / 2 + C.avanti - C.fronte / 2;
                for (const g of [-1, 1]) nuovi.push({ c: qq(g * (w + hw), dF), f, s: sv, a: hw, b: C.fronte / 2 });
                nuovi.push({ c: qq(0, dF), f, s: sv, a: w, b: C.fronte / 2, fascia: true });
              }
            } else {
              for (const g of [-1, 1]) nuovi.push({ c: qq(g * (A / 2 - C.ala / 2), B / 2 + C.avanti / 2), f, s: sv, a: C.ala / 2, b: C.avanti / 2, ...(g === lato ? {} : { fascia: true }) });
              nuovi.push({ c: qq(-lato * C.ala / 2, B / 2 + C.avanti / 2), f, s: sv, a: A / 2 - C.ala / 2, b: C.avanti / 2, fascia: true });
            }
            lotti.push(...nuovi);
            if (!cappellaCiSta()) { lotti.splice(lotti.length - nuovi.length, nuovi.length); continue; }
            const r0 = edificioK(palazzo, { u: cB[0], v: cB[1], fu: f[0], fv: f[1], quota: piano - 0.15, misure: { ...M, lato } });
            edificiFatti.add('palazzo');
            palazzoFatto = { c: cB, f, s: sv, M, L, stemma: r0?.stemma, colmo: r0?.colmo, forma, lotti: nuovi };
            ingombri.push(...nuovi.slice(2).filter((Lx) => !Lx.fascia).map((Lx) => ({ tipo: 'ala', ...Lx })));
            corteFatta.add(`palazzo${forma}`);
          }
        }
      }
      for (const M of taglie) {
        if (palazzoFatto || controMuro(M)) break;
        let fatto = null;
        const uMax = CORTI.muro && corti ? corti.uC - 2 : Math.max(...P.map((p) => p[0])) - M.fondo / 2;
        const vMin = Math.min(...P.map((p) => p[1])), vMax = Math.max(...P.map((p) => p[1]));
        for (let u = uMin + M.fondo / 2; u < uMax && !fatto; u += 1.5) {
          for (let v = vMin; v <= vMax && !fatto; v += 1.5) {
            const dg = Math.hypot(rif[0] - u, rif[1] - v) || 1, verso = [(rif[0] - u) / dg, (rif[1] - v) / dg];
            const direzioni = [verso, ...Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)])];
            for (const f of direzioni) {
              const L = { c: [u, v], f, s: [-f[1], f[0]], a: M.largo / 2 + 0.6, b: M.fondo / 2 + davanti(M) / 2 };  // + scalinata
              if (!libero(L)) continue;
              fatto = { L, f };
              break;
            }
          }
        }
        if (fatto) {
          lotti.push(...lottiPalazzo(fatto.L, M, davanti(M)));
          // Il lotto comprende la scala davanti: il corpo sta nella sua metà posteriore.
          const sp = fatto.L.b - M.fondo / 2, c = [fatto.L.c[0] - fatto.f[0] * sp, fatto.L.c[1] - fatto.f[1] * sp];
          const r0 = edificioK(palazzo, { u: c[0], v: c[1], fu: fatto.f[0], fv: fatto.f[1], quota: piano - 0.15, misure: M });
          edificiFatti.add('palazzo');
          palazzoFatto = { c, f: fatto.f, s: fatto.L.s, M, L: fatto.L, stemma: r0?.stemma, colmo: r0?.colmo };
          break;
        }
      }
    }
    /**
     * Edificio addossato alla cinta sul lato (A, n, t) con il centro a x m da A: retro a filo del muro, tetto a una falda
     * verso il cortile col colmo sotto il cammino di ronda. Serve libero il lotto e 1,5 m davanti alla porta.
     */
    const addossa = (tipo, A, n, t, x, misure = null) => {
      const E = misure ? { ...EDIFICI[tipo], ...misure } : EDIFICI[tipo], dC = SP + 0.02 + E.fondo / 2;
      const c = [A[0] + t[0] * x - n[0] * dC, A[1] + t[1] * x - n[1] * dC], f = [-n[0], -n[1]], sv = [-f[1], f[0]];
      // Il controllo parte 0,35 m dal muro (libero vuole SP + 0,3 dal contorno) e arriva alla fine della fascia davanti.
      const d0 = SP + 0.37, d1 = SP + 0.02 + E.fondo, dK = (d0 + d1) / 2;
      const Lk = { c: [A[0] + t[0] * x - n[0] * dK, A[1] + t[1] * x - n[1] * dK], f, s: sv, a: E.largo / 2 + (E.recinto ? E.recinto + 1 : 0), b: (d1 - d0) / 2 };
      if (!conFascia(Lk)) return false;
      edificioK(tipo, { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano - 0.15, addossato: true, colmoMax: cima - 0.6, misure });
      edificiFatti.add(tipo);
      return true;
    };
    /** Colloca un edificio nominato: lungo le mura, poi contro il muro interno, poi libero nel cortile. */
    const colloca = (tipo, zone, misure = null) => { for (const z of zone) {
      const E = misure ? { ...EDIFICI[tipo], ...misure } : EDIFICI[tipo];
      zona = z;                                           // la cappella nella corte del signore, se c'è posto
      if (edificiFatti.has(tipo)) continue;
      let fatto = false;
      for (let i = 0; i < N && !fatto; i++) {                 // lungo le mura, dal lato più lungo
        const a = P[i], b = P[(i + 1) % N], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (i === latoPorta || l < E.largo + 2) continue;
        const n = normaleLato(a, b, verso), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        for (let x = E.largo / 2 + 1; x <= l - E.largo / 2 - 1 && !fatto; x += 1.5) {
          if (addossa(tipo, a, n, t, x, misure)) fatto = true;
        }
      }
      if (corti && !fatto) {                               // addossato al muro interno, nella sua corte
        const lato = z === 'armi' ? 1 : -1, d = CORTI.spessore / 2 + E.fondo / 2 + 0.3;
        for (let v = corti.v0 + E.largo / 2 + 1; v <= corti.v1 - E.largo / 2 - 1 && !fatto; v += 1.5) {
          const c = [corti.uC + lato * d, v], f = [lato, 0];
          const L = { c, f, s: [-f[1], f[0]], a: E.largo / 2, b: E.fondo / 2 };
          if (!conFascia(L)) continue;
          edificioK(tipo, { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano - 0.15, misure }); fatto = true; edificiFatti.add(tipo);
        }
      }
      for (let r0 = 2; r0 < 45 && !fatto; r0 += 1.5) {      // libero nel cortile, rivolto verso la porta
        for (let k = 0; k < 16 && !fatto; k++) {
          const ang = k / 16 * Math.PI * 2, c = [Math.cos(ang) * r0, Math.sin(ang) * r0];
          const dg = Math.hypot(gm[0] - c[0], gm[1] - c[1]) || 1, f = [(gm[0] - c[0]) / dg, (gm[1] - c[1]) / dg];
          const L = { c, f, s: [-f[1], f[0]], a: E.largo / 2, b: E.fondo / 2 };
          if (!conFascia(L)) continue;
          edificioK(tipo, { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano - 0.15, misure }); fatto = true; edificiFatti.add(tipo);
        }
      }
    } };

    // Pertinenze della corte del signore (passo 10c): ad anelli attorno al palazzo, rivolte verso di esso.
    const pertinenza = (tipo, corte = true) => {
      if (!palazzoFatto) return;
      zona = CORTI.muro ? 'signore' : null;
      const E = EDIFICI[tipo];
      for (let r0 = 4; r0 < 42; r0 += 1.5) {
        for (let kk = 0; kk < 16; kk++) {
          const ang = kk / 16 * Math.PI * 2;
          const c = [palazzoFatto.c[0] + Math.cos(ang) * r0, palazzoFatto.c[1] + Math.sin(ang) * r0];
          const dg = Math.hypot(palazzoFatto.c[0] - c[0], palazzoFatto.c[1] - c[1]) || 1;
          const f = [(palazzoFatto.c[0] - c[0]) / dg, (palazzoFatto.c[1] - c[1]) / dg];
          const w = E.largo + (E.recinto ? (E.recinto + 1) * 2 : 0);
          const L = { c, f, s: [-f[1], f[0]], a: w / 2, b: E.fondo / 2 };
          if (!conFascia(L)) continue;
          edificioK(tipo, { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano - 0.15 });
          edificiFatti.add(tipo); if (corte) corteFatta.add(tipo);
          return;
        }
      }
      if (!corte) return;
      // Attorno al palazzo non c'è posto: come gli edifici nominati, lungo le mura o libera nel cortile.
      colloca(tipo, [CORTI.muro ? 'signore' : null]);
      if (edificiFatti.has(tipo)) corteFatta.add(tipo);
    };
    /** Orto: una piazzola libera vicino al palazzo (e quindi alla cucina). */
    const mettiOrto = () => {
      if (!palazzoFatto) return;
      zona = CORTI.muro ? 'signore' : null;
      for (let r0 = 5; r0 < 42; r0 += 1.5) {
        for (let kk = 0; kk < 16; kk++) {
          const ang = kk / 16 * Math.PI * 2;
          const c = [palazzoFatto.c[0] + Math.cos(ang) * r0, palazzoFatto.c[1] + Math.sin(ang) * r0];
          const L = { c, f: [1, 0], s: [0, 1], a: ORTO[0] / 2, b: ORTO[1] / 2 };
          if (!libero(L)) continue;
          lotti.push(L);
          kit.orto(c, [1, 0], ORTO[0], ORTO[1], piano - 0.15);
          corteFatta.add('orto');
          return;
        }
      }
    };
    if (!edificiFatti.has('palazzo')) console.warn('[rocca] palazzo non collocato', luogo.classe);
    // Stemma della casata sopra il portale del palazzo: un drappo con le armi, come sulle porte (creaStendardi).
    if (palazzoFatto?.stemma) stendardiL.push({ tipo: 'drappo', ...palazzoFatto.stemma });
    // Un vessillo sul colmo del palazzo, sopra il tetto a padiglione.
    if (palazzoFatto?.colmo) stendardiL.push({ tipo: 'asta', u: palazzoFatto.c[0], v: palazzoFatto.c[1], y: palazzoFatto.colmo - 0.25, su: 'tetto' });
    // Cappella garantita (richiesta dell'utente, 05/12/2026: senza cappella la Veglia non si chiude): subito dopo il
    // palazzo, prima di giardino e pertinenze. Libera nel cortile vicino al palazzo (decisione dell'utente), poi lungo le
    // mura o contro il muro interno, poi libera; se non entra, più piccola (come il palazzo), fino a una a un piano.
    pertinenza('cappella', false);
    if (!edificiFatti.has('cappella')) colloca('cappella', ['signore', 'armi', null]);
    for (const [k, piani] of [[0.85, 2], [0.7, 1], [0.58, 1]]) {
      if (edificiFatti.has('cappella')) break;
      const Ec = EDIFICI.cappella;
      colloca('cappella', ['signore', 'armi', null], { largo: Math.max(4, Ec.largo * k), fondo: Math.max(5.5, Ec.fondo * k), piani });
    }
    if (!edificiFatti.has('cappella')) console.warn('[rocca] cappella non collocata', luogo.classe, luogo.id);
    if (palazzoFatto?.forma === 'C' && galleria()) corteFatta.add('galleria');
    // Giardino murato (passo 10c): davanti al palazzo, col varco verso la sua facciata; se davanti non ci sta, di
    // fianco. Dalla misura della classe in giù, a passi di 2 m: dove la corte è stretta il giardino non c'è.
    // Solo nelle rocche delle città (richiesta dell'utente, 05/12/2026): nelle altre il cortile resta ordinato.
    if (palazzoFatto && luogo.classe === 'citta') {
      const { c: cp, f: fp, s: sp2, M } = palazzoFatto;
      const G0 = GIARDINI[luogo.classe] ?? GIARDINI.casata;
      // Direzioni attorno al palazzo, dalla facciata in poi: il giardino sta davanti se può, altrimenti di fianco o
      // dietro, sempre col varco rivolto al palazzo.
      const dirs = Array.from({ length: 16 }, (_, k) => k * Math.PI / 8)
        .map((a2) => ({ a2, d: [Math.cos(a2), Math.sin(a2)] }))
        .sort((A, B) => (B.d[0] * fp[0] + B.d[1] * fp[1]) - (A.d[0] * fp[0] + A.d[1] * fp[1]));
      for (let k = 0; !edificiFatti.has('giardino') && k < 8; k++) {
        const largo = G0[0] - 2 * k, fondo = G0[1] - 1.5 * k;
        if (largo < 7 || fondo < 6) break;
        for (const { d } of dirs) {
          let messo = false;
          for (let r0 = M.fondo / 2 + fondo / 2 + 4; r0 < 40 && !messo; r0 += 1.5) {
            const c = [cp[0] + d[0] * r0, cp[1] + d[1] * r0];
            const f = [-d[0], -d[1]], L = { c, f, s: [-f[1], f[0]], a: largo / 2, b: fondo / 2 };
            if (!libero(L)) continue;
            // Davanti al varco serve un pezzo di cortile libero, o nel giardino non si entra.
            const cv = [c[0] + f[0] * (fondo / 2 + 2.4), c[1] + f[1] * (fondo / 2 + 2.4)];
            const Lv = { c: cv, f, s: [-f[1], f[0]], a: 1.9, b: 1.8 };
            if (!libero(Lv)) continue;
            // E oltre, fino a ~7 m: senza un pezzo di cortile davanti, il varco resta in fondo a un vicolo chiuso.
            const cw = [c[0] + f[0] * (fondo / 2 + 4.8), c[1] + f[1] * (fondo / 2 + 4.8)];
            if (!libero({ c: cw, f, s: [-f[1], f[0]], a: 1.9, b: 1.2 })) continue;
            lotti.push(L, Lv);                      // il lotto del varco resta libero anche dopo
            const g = kit.giardino(c, f, largo, fondo, piano - 0.15);
            giardinoFatto = { u: c[0], v: c[1], largo, fondo, varco: g.varco };
            edificiFatti.add('giardino'); corteFatta.add('giardino');
            messo = true;
          }
          if (messo) break;
        }
      }
    }
    // Edifici in fila lungo le mura (richiesta dell'utente, 04/12/2026): col lato lungo contro il muro, tetto a una falda
    // verso il cortile, uno dopo l'altro a `FILA.spazio` m, dai lati più lunghi. Quelli che non ci stanno: come prima.
    const fila = [...(luogo.classe === 'minore' ? [] : ['salaArmi', ...tipi]), 'cucina', 'cantina', 'scuderia'];
    const latiLunghi = Array.from({ length: N }, (_, i) => i)
      .map((i) => ({ i, l: Math.hypot(P[(i + 1) % N][0] - P[i][0], P[(i + 1) % N][1] - P[i][1]) })).sort((x, y) => y.l - x.l);
    for (const { i, l } of latiLunghi) {
      if (!fila.length) break;
      const A = P[i], Bv = P[(i + 1) % N], n = normaleLato(A, Bv, verso), t = [(Bv[0] - A[0]) / l, (Bv[1] - A[1]) / l];
      for (let x = 0; x <= l && fila.length;) {
        const E = EDIFICI[fila[0]];
        if (x + E.largo > l) break;
        zona = null;
        if (addossa(fila[0], A, n, t, x + E.largo / 2)) {
          if (fila[0] !== 'salaArmi' && fila[0] !== 'armeria') corteFatta.add(fila[0]);
          fila.shift(); x += E.largo + FILA.spazio;
        } else x += 0.5;
      }
    }
    for (const tipo of fila) {
      if (tipo === 'salaArmi' || tipo === 'armeria') colloca(tipo, ['armi']);
      else pertinenza(tipo);
    }
    // Poi la colombaia, torre a sé (la cappella è già fatta, subito dopo il palazzo).
    pertinenza('colombaia');
    mettiOrto();
    // Pozzo: nella corte del signore, il punto libero più vicino al suo centro (o al centro del cortile).
    zona = corti ? 'signore' : null;
    const centroPozzo = corti ? [(corti.uC + Math.min(...P.map((p) => p[0]))) / 2, (corti.v0 + corti.v1) / 2] : [0, 0];
    let migliore = null;
    for (let u = -45; u <= 45; u += 1.5) for (let v = -45; v <= 45; v += 1.5) {
      const L = { c: [u, v], s: [1, 0], f: [0, 1], a: 1.4, b: 1.4 };
      if (!libero(L)) continue;
      const d = Math.hypot(u - centroPozzo[0], v - centroPozzo[1]);
      if (!migliore || d < migliore.d) migliore = { d, u, v };
    }
    if (migliore) kit.pozzo(migliore.u, migliore.v, piano - 0.15);
    if (migliore) lotti.push({ c: [migliore.u, migliore.v], s: [1, 0], f: [0, 1], a: 1.4, b: 1.4 });

    // ─── Ambienti della rocca (AMBIENTI) ───
    {
      zona = null;
      const cl = AMBIENTI[luogo.classe] ? luogo.classe : 'casata', lista = AMBIENTI[cl], nLiberi = AMBIENTI.liberi[cl];
      const largoDi = (E) => E.largo + (E.recinto ? (E.recinto + 1) * 2 : 0);
      const C0 = [P.reduce((q, p) => q + p[0], 0) / N, P.reduce((q, p) => q + p[1], 0) / N];
      let fila0 = null;                                          // { c, f, s, w } dell'ultimo in fila libera
      const posaLibero = (tipo, c, f) => {
        const E = EDIFICI[tipo], L = { c, f, s: [-f[1], f[0]], a: largoDi(E) / 2, b: E.fondo / 2 };
        if (!conFascia(L)) return false;
        edificioK(tipo, { u: c[0], v: c[1], fu: f[0], fv: f[1], quota: piano - 0.15 });
        edificiFatti.add(tipo); corteFatta.add(tipo);
        fila0 = { c, f, s: L.s, w: largoDi(E) };
        return true;
      };
      for (const tipo of lista.slice(0, nLiberi)) {
        const E = EDIFICI[tipo];
        let fatto = false;
        if (fila0) for (const sg of [1, -1]) {                   // accanto al precedente, stessa facciata
          const d = fila0.w / 2 + PASSAGGI.corridoio + 0.2 + largoDi(E) / 2;
          if (!fatto) fatto = posaLibero(tipo, [fila0.c[0] + fila0.s[0] * d * sg, fila0.c[1] + fila0.s[1] * d * sg], fila0.f);
        }
        for (let r0 = 8; r0 < 40 && !fatto; r0 += 1.5) {         // ad anelli attorno al centro, rivolto al centro
          for (let k = 0; k < 16 && !fatto; k++) {
            const ang = k * Math.PI / 8, c = [C0[0] + Math.cos(ang) * r0, C0[1] + Math.sin(ang) * r0];
            fatto = posaLibero(tipo, c, [-Math.cos(ang), -Math.sin(ang)]);
          }
        }
      }
      // Gli altri lungo le mura, dai lati più lunghi.
      const resto = lista.slice(nLiberi);
      for (const { i, l } of latiLunghi) {
        if (!resto.length) break;
        const A = P[i], Bv = P[(i + 1) % N], n = normaleLato(A, Bv, verso), t = [(Bv[0] - A[0]) / l, (Bv[1] - A[1]) / l];
        for (let k = 0; k < resto.length; k++) {
          const tipo = resto[k], w = largoDi(EDIFICI[tipo]);
          for (let x = 1; x + w <= l - 1; x += 0.5) {
            zona = null;
            if (addossa(tipo, A, n, t, x + w / 2)) { corteFatta.add(tipo); resto.splice(k--, 1); break; }
          }
        }
      }
    }

    // ─── Cortile vivo (CORTILE): percorsi lastricati, recinto dei cavalli, campo d'armi, grande albero, cose alle mura ───
    // Tutto con `libero` e in `lotti`: corridoi di PASSAGGI.corridoio m fra un elemento e l'altro e gli edifici, fasce
    // libere davanti a porte e scalinata, niente nei corridoi d'ingresso. Ognuno si salta se non trova posto.
    zona = null;
    const classe = CORTILE.recinto[luogo.classe] ? luogo.classe : 'casata';
    const Y = piano - 0.04;                                       // base delle cose posate sul cortile
    const rnd = kit.rnd, rq = (c, s, f, a, b) => kit.q4(kit.rett(c, s, f, a, b));
    const lastra = (c, s, f, a, b, y0, y1, m, segni) => kit.aggiungi(m, prisma(rq(c, s, f, a, b), rq(c, s, f, a, b), y0, y1), segni);
    /** Geometria centrata nell'origine, col suo asse z girato lungo (du, dv) locali e portata in (u, y, v). */
    const posa = (g, u, v, y, du, dv, m, segni) => {
      g.rotateY(Math.atan2(ux * du - uz * dv, uz * du + ux * dv));
      g.translate(X(u, v), y, Z(u, v));
      return kit.aggiungi(m, g, segni);
    };
    const ostacolo = (c, s, a, b, cima = null) => kit.ostacolo({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: a, hw: b, ...(cima === null ? {} : { cima }) });
    const piu = (c, s, i, f = [0, 0], j = 0) => [c[0] + s[0] * i + f[0] * j, c[1] + s[1] * i + f[1] * j];
    /** Primo posto libero per un lotto (a × b, assi s/f) cercando ad anelli attorno a `o`, con le direzioni `fs`. */
    const cerca = (o, a, b, fs, rMax = 40, extra = null) => {
      for (let r0 = 0; r0 < rMax; r0 += 1.5) {
        for (let k = 0; k < (r0 ? 16 : 1); k++) {
          const c = [o[0] + Math.cos(k * Math.PI / 8) * r0, o[1] + Math.sin(k * Math.PI / 8) * r0];
          for (const f of fs) {
            const L = { c, f, s: [-f[1], f[0]], a, b };
            if (libero(L) && (!extra || extra(L))) return L;
          }
        }
      }
      return null;
    };
    const fronte = (o, d = 0) => {
      const E = o.misure ? { ...EDIFICI[o.tipo] ?? {}, ...o.misure } : EDIFICI[o.tipo] ?? { fondo: 6 };
      return [o.u + o.fu * (E.fondo / 2 + d), o.v + o.fv * (E.fondo / 2 + d)];
    };
    for (const [k, o] of Object.entries(posati)) o.tipo = k;

    // Recinto dei cavalli accanto alla scuderia: staccionata con un varco, abbeveratoio, mangiatoia col fieno, 2–4 cavalli.
    {
      const [RW0, RD0, nCav0] = CORTILE.recinto[classe], V = CORTILE.varco;
      const sc = posati.scuderia;
      const fs = sc ? [[sc.fu, sc.fv], [-sc.fv, sc.fu]] : [[1, 0], [0, 1]];
      // Lotto: il recinto più la fascia libera davanti al varco (lato verso la scuderia o verso il centro). Dove non c'è
      // posto, più piccolo (−2 m, −1 m, un cavallo in meno), fino a 6 × 5 m.
      const meta = sc ? [sc.u, sc.v] : passaggio;
      let L = null, RW = RW0, RD = RD0, nCav = nCav0;
      for (; !L && RW >= 6; RW -= 2, RD = Math.max(5, RD - 1), nCav = Math.max(2, nCav - 1)) L = cerca(sc ? fronte(sc, 4 + RD / 2 + 2.5) : [0, 0], RW / 2 + 0.3, RD / 2 + 0.3, fs, 40, (L) => {
        const lato = (meta[0] - L.c[0]) * L.f[0] + (meta[1] - L.c[1]) * L.f[1] >= 0 ? 1 : -1;
        const Lv = { c: piu(L.c, L.f, lato * (L.b + 1.3)), s: L.s, f: L.f, a: V / 2 + 0.4, b: 1.25 };
        if (!libero(Lv)) return false;
        L.lato = lato; L.varco = Lv;
        return true;
      });
      if (L) { RW = L.a * 2 - 0.6; RD = L.b * 2 - 0.6; nCav = Math.max(2, nCav0 - Math.round((RW0 - RW) / 2)); }
      if (L) {
        lotti.push(L, { ...L.varco, fascia: true });
        const { c, s, f } = L, a = RW / 2, b = RD / 2, lato = L.lato;
        const ang = [piu(c, s, -a, f, -b), piu(c, s, a, f, -b), piu(c, s, a, f, b), piu(c, s, -a, f, b)];
        // lati: il varco sta nel lato verso `meta` (j = lato·b)
        const lati = [[ang[0], ang[1]], [ang[1], ang[2]], [ang[2], ang[3]], [ang[3], ang[0]]];
        const latoVarco = lato > 0 ? 2 : 0;
        const staccionata = (A, B) => {
          const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
          if (l < 0.3) return;
          const d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], n = [-d[1], d[0]], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
          const np = Math.max(1, Math.round(l / 2));
          for (let k = 0; k <= np; k++) lastra(piu(A, d, l * k / np), d, n, 0.07, 0.07, Y - 0.2, Y + 1.3, 'legno');
          for (const y of [0.55, 1.1]) lastra(m, d, n, l / 2, 0.045, Y + y - 0.06, Y + y + 0.06, 'legno', { tinta: [1.15, 1.05, 0.95] });
          ostacolo(m, d, l / 2, 0.12, Y + 1.2);
        };
        lati.forEach(([A, B], i) => {
          if (i !== latoVarco) { staccionata(A, B); return; }
          const l = Math.hypot(B[0] - A[0], B[1] - A[1]), d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
          staccionata(A, piu(A, d, (l - V) / 2));
          staccionata(piu(A, d, (l + V) / 2), B);
        });
        // Abbeveratoio contro il lato opposto al varco, mangiatoia col fieno su un fianco.
        const fi = [f[0] * -lato, f[1] * -lato];                      // verso il fondo del recinto
        const ca = piu(c, fi, b - 0.6, s, -a * 0.35);
        kit.abbeveratoio(ca[0], ca[1], -fi[0], -fi[1], Y);
        const cm = piu(c, s, a - 0.55, fi, -b * 0.15);
        lastra(cm, fi, [-s[0], -s[1]], 0.9, 0.3, Y + 0.5, Y + 0.85, 'legno', { tinta: [0.95, 0.85, 0.72] });
        lastra(cm, fi, [-s[0], -s[1]], 0.85, 0.24, Y + 0.85, Y + 1.0, 'paglia');
        for (const i of [-1, 1]) for (const j of [-1, 1]) lastra(piu(cm, fi, i * 0.8, s, j * 0.22), fi, s, 0.05, 0.05, Y, Y + 0.5, 'legno');
        ostacolo(cm, fi, 0.95, 0.35, Y + 1.0);
        // Fieno: due balle e una sopra, in un angolo fuori dal varco.
        const cf = piu(c, s, -a + 0.9, fi, b - 1.0);
        for (const [i, j, y] of [[0, 0, 0], [0, 0.55, 0], [0, 0.28, 0.48]]) lastra(piu(cf, s, i, fi, j - 0.28), s, fi, 0.6, 0.27, Y + y, Y + y + 0.48, 'paglia');
        ostacolo(cf, s, 0.65, 0.6, Y + 0.96);
        // Cavalli: in fila larga nel mezzo, girati un po' a caso, chi lungo il recinto e chi di traverso.
        for (let i = 0; i < nCav; i++) {
          const t = -a + 1.6 + (2 * a - 3.2) * (nCav > 1 ? i / (nCav - 1) : 0.5) + (rnd() - 0.5) * 0.6;
          const p = piu(c, s, t, fi, (rnd() - 0.5) * (b - 2.2));
          const g = (i % 2 ? Math.PI / 2 : 0) + (rnd() - 0.5) * 0.7, dir = [s[0] * Math.cos(g) + f[0] * Math.sin(g), s[1] * Math.cos(g) + f[1] * Math.sin(g)];
          cavalliCortile.push({ u: p[0], v: p[1], du: dir[0], dv: dir[1] });
          ostacolo(p, dir, 1.15, 0.4);
        }
        misureCortile.recinto = 1; misureCortile.cavalli = nCav;
        corteFatta.add('recinto');
      }
    }

    // Campo d'armi vicino alla sala d'armi: quintana, bersagli di paglia, manichini, rastrelliera di lance.
    {
      const sa = posati.salaArmi ?? posati.armeria;
      let [CW, CD] = CORTILE.campo[classe], L = null;
      for (; !L && CW >= 7; CW -= 2, CD = Math.max(6, CD - 1)) {
        L = cerca(sa ? fronte(sa, 4 + CD / 2 + 2.5) : [gm[0] / 2, gm[1] / 2], CW / 2, CD / 2, sa ? [[sa.fu, sa.fv], [-sa.fv, sa.fu]] : [[1, 0], [0, 1]], 40);
      }
      if (L) { CW = L.a * 2; CD = L.b * 2; }
      if (L) {
        lotti.push(L);
        const { c, s, f } = L, a = CW / 2, b = CD / 2;
        const scudo = (p, d, y, tinta) => {
          lastra(p, d, [-d[1], d[0]], 0.04, 0.32, y - 0.42, y + 0.42, 'stoffa', { tinta });
        };
        // Quintana: palo, braccio girevole con lo scudo da un capo e il sacco dall'altro.
        const q = piu(c, s, -a + 2.2);
        lastra(q, s, f, 0.12, 0.12, Y - 0.2, Y + 2.3, 'legno');
        lastra(q, s, f, 1.25, 0.06, Y + 1.95, Y + 2.07, 'legno', { tinta: [1.1, 1.0, 0.9] });
        scudo(piu(q, s, 1.15, f, 0.08), f, Y + 1.6, [0.62, 0.14, 0.1]);
        const sacco = new THREE.IcosahedronGeometry(0.28, 0);
        sacco.scale(1, 1.4, 1);
        posa(sacco, ...piu(q, s, -1.2), Y + 1.45, f[0], f[1], 'paglia');
        lastra(piu(q, s, -1.2), s, f, 0.02, 0.02, Y + 1.8, Y + 1.98, 'legno');
        ostacolo(q, s, 0.3, 0.3);
        // Bersagli di paglia su cavalletto, rivolti verso la quintana.
        for (const j of [-1, 1]) {
          const p = piu(c, s, a - 1.3, f, j * b * 0.5);
          for (const i of [-1, 1]) lastra(piu(p, f, i * 0.45, s, 0.18), s, f, 0.05, 0.05, Y, Y + 1.5, 'legno');
          const g = new THREE.CylinderGeometry(0.62, 0.62, 0.28, 12);
          g.rotateX(Math.PI / 2);
          posa(g, p[0], p[1], Y + 1.15, -s[0], -s[1], 'paglia');
          const g2 = new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10);
          g2.rotateX(Math.PI / 2);
          const pc = piu(p, s, -0.16);
          posa(g2, pc[0], pc[1], Y + 1.15, -s[0], -s[1], 'stoffa', { tinta: [0.7, 0.12, 0.1] });
          ostacolo(p, s, 0.35, 0.7);
        }
        // Manichini: palo, braccia, corpo e testa di paglia, uno con lo scudo.
        for (const j of [-1, 1]) {
          const p = piu(c, s, -0.3 + j * 0.8, f, j * b * 0.45);
          lastra(p, s, f, 0.07, 0.07, Y - 0.2, Y + 1.95, 'legno');
          lastra(piu(p, s, 0, f, 0), f, s, 0.06, 0.62, Y + 1.42, Y + 1.52, 'legno');
          const corpo = new THREE.CylinderGeometry(0.22, 0.27, 0.8, 8);
          posa(corpo, p[0], p[1], Y + 1.25, s[0], s[1], 'paglia');
          const testa = new THREE.IcosahedronGeometry(0.17, 0);
          posa(testa, p[0], p[1], Y + 1.85, s[0], s[1], 'paglia');
          if (j > 0) scudo(piu(p, f, 0.62, s, -0.1), s, Y + 1.2, [0.18, 0.24, 0.5]);
          ostacolo(p, s, 0.35, 0.35);
        }
        // Rastrelliera di lance sul lato lungo.
        {
          const p = piu(c, f, -b + 0.5);
          for (const i of [-1, 1]) lastra(piu(p, s, i * 1.0), s, f, 0.06, 0.06, Y - 0.1, Y + 1.6, 'legno');
          for (const y of [0.35, 1.45]) lastra(p, s, f, 1.05, 0.05, Y + y - 0.05, Y + y + 0.05, 'legno', { tinta: [1.1, 1.0, 0.9] });
          for (let k = 0; k < 6; k++) {
            const t = -0.85 + k * 0.34, g = new THREE.CylinderGeometry(0.025, 0.03, 3.3, 5);
            g.rotateX(-0.12);
            posa(g, ...piu(p, s, t, f, 0.12), Y + 1.62, f[0], f[1], 'legno', { tinta: [1.25, 1.12, 0.95] });
            const pt = new THREE.ConeGeometry(0.045, 0.28, 5);
            pt.rotateX(-0.12);
            posa(pt, ...piu(p, s, t, f, 0.12 - 0.2), Y + 3.38, f[0], f[1], 'pietra', { tinta: [0.45, 0.47, 0.5] });
          }
          ostacolo(p, s, 1.1, 0.35, Y + 1.6);
        }
        misureCortile.campo = 1;
        corteFatta.add('campo');
      }
    }

    // Grande albero (tiglio o olmo) con le panche attorno, nel cortile aperto.
    {
      const A = CORTILE.albero, o = palazzoFatto ? piu(palazzoFatto.c, palazzoFatto.f, palazzoFatto.M.fondo / 2 + 12) : [0, 0];
      let L = null, kA = 1;
      for (const k of [1, 0.78, 0.62]) if (!L) { L = cerca(o, A * k, A * k, [[1, 0]], 40); kA = k; }   // più piccolo dove serve
      if (L) {
        lotti.push({ ...L, a: 1.6, b: 1.6 });                         // si cammina sotto la chioma
        const [u, v] = L.c, h = 3.2 + rnd() * 0.8;
        const tronco = new THREE.CylinderGeometry(0.32, 0.5, h + 0.4, 9);
        posa(tronco, u, v, Y + h / 2 - 0.2, 1, 0, 'legno', { tinta: [0.7, 0.62, 0.55] });
        for (let k = 0; k < 4; k++) {                               // rami principali
          const ang = k * Math.PI / 2 + rnd() * 0.8, ra = new THREE.CylinderGeometry(0.12, 0.2, 2.6, 6);
          ra.rotateX(0.75);
          ra.translate(0, 0, 0.9);
          posa(ra, u, v, Y + h + 0.6, Math.sin(ang), Math.cos(ang), 'legno', { tinta: [0.7, 0.62, 0.55] });
        }
        for (let k = 0; k < 9; k++) {                               // chioma a grappoli
          const ang = k * 2.4 + rnd(), r0 = k ? (1.6 + rnd() * 1.6) * kA : 0, raggio = (1.9 + rnd() * 1.0) * (0.4 + 0.6 * kA);
          const ch = new THREE.IcosahedronGeometry(raggio, 1);
          ch.scale(1, 0.8, 1);
          posa(ch, u + Math.cos(ang) * r0, v + Math.sin(ang) * r0, Y + h + 1.6 + (k ? rnd() * 1.8 : 2.4), 1, 0, 'verde',
            { tinta: [0.85 + rnd() * 0.2, 0.95 + rnd() * 0.15, 0.85 + rnd() * 0.15] });
        }
        ostacolo([u, v], [1, 0], 0.5, 0.5);
        for (const k of [0, 2]) {                                   // due panche ai lati del tronco
          const d = [Math.cos(k * Math.PI / 2), Math.sin(k * Math.PI / 2)];
          kit.panca(u + d[0] * 1.6, v + d[1] * 1.6, d[0], d[1], false, Y);
        }
        misureCortile.albero = 1;
        corteFatta.add('albero');
      }
    }

    // Percorsi lastricati dalla porta della rocca al piede della scalinata del palazzo, alla cappella e al pozzo (dopo recinto,
    // campo e albero, che aggirano; prima delle cose alle mura, che li lasciano liberi); il resto resta terra battuta. Strada più corta su una griglia di 1 m fra gli edifici, poi tirata in pochi tratti dritti.
    {
      const W = CORTILE.lastrico, mete = [];
      if (palazzoFatto) {
        const { c, f, M } = palazzoFatto, scala = M.largo >= 14 && M.piani >= 3;
        mete.push(piu(c, f, M.fondo / 2 + (scala ? SCALINATA + 0.6 : 1.4)));
      }
      if (posati.cappella) mete.push(fronte(posati.cappella, 1.4));
      if (migliore) mete.push([migliore.u, migliore.v + 2.4]);       // davanti alla vera
      const occupato = (u, v, m = 0) => !dentroPoligono(P, u, v) || distanzaContorno(P, u, v) < SP + 0.6 + m
        || lotti.some((L) => !L.fascia && Math.abs((u - L.c[0]) * L.s[0] + (v - L.c[1]) * L.s[1]) < L.a + 0.2 + m
          && Math.abs((u - L.c[0]) * L.f[0] + (v - L.c[1]) * L.f[1]) < L.b + 0.2 + m);
      const tratto = (A, B) => {
        const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
        if (l < 0.5) return true;
        const d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], n = [-d[1], d[0]];
        for (let t = 0; t <= l; t += 0.6) for (const o of [-W / 2, 0, W / 2]) if (occupato(A[0] + d[0] * t + n[0] * o, A[1] + d[1] * t + n[1] * o)) return false;
        return true;
      };
      // Griglia di 1 m sul cortile: libera dove ci passa tutto il lastrico; visita in ampiezza (8 vicini) dalla porta.
      const G = 1, U0 = Math.min(...P.map((q) => q[0])), V0 = Math.min(...P.map((q) => q[1]));
      const nu = Math.ceil((Math.max(...P.map((q) => q[0])) - U0) / G) + 1, nv = Math.ceil((Math.max(...P.map((q) => q[1])) - V0) / G) + 1;
      const pt = (i, j) => [U0 + i * G, V0 + j * G];
      const ok = new Uint8Array(nu * nv);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) ok[i * nv + j] = occupato(...pt(i, j), W / 2) ? 0 : 1;
      const vicina = (q) => {                                      // cella libera più vicina entro 3 m
        let best = -1, bd = 9;
        const ci = Math.round((q[0] - U0) / G), cj = Math.round((q[1] - V0) / G);
        for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) {
          if (i < 0 || j < 0 || i >= nu || j >= nv || !ok[i * nv + j]) continue;
          const d = Math.hypot(...pt(i, j).map((x, k) => x - q[k]));
          if (d < bd) { bd = d; best = i * nv + j; }
        }
        return best;
      };
      const da = vicina(passaggio), prec = new Int32Array(nu * nv).fill(-1);
      if (da >= 0) {
        prec[da] = da;
        const coda = [da];
        for (let k = 0; k < coda.length; k++) {
          const q = coda[k], i = Math.floor(q / nv), j = q % nv;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const a2 = i + di, b2 = j + dj;
            if (a2 < 0 || b2 < 0 || a2 >= nu || b2 >= nv) continue;
            const r = a2 * nv + b2;
            if (ok[r] && prec[r] < 0 && (!di || !dj || (ok[a2 * nv + j] && ok[i * nv + b2]))) { prec[r] = q; coda.push(r); }
          }
        }
      }
      const fatti = [];
      for (const M of mete) {
        const a = da >= 0 ? vicina(M) : -1;
        if (a < 0 || prec[a] < 0) continue;
        const celle = [];
        for (let q = a; ; q = prec[q]) { celle.push(pt(Math.floor(q / nv), q % nv)); if (q === da) break; }
        celle.reverse();
        // Tirata: dal punto attuale il più lontano raggiungibile in linea retta.
        const via = [celle[0]];
        for (let i = 0; i < celle.length - 1;) {
          let j = celle.length - 1;
          while (j > i + 1 && !tratto(celle[i], celle[j])) j--;
          via.push(celle[j]); i = j;
        }
        fatti.push(via);
      }
      if (fatti.length) {                                          // dal lastrico della porta al primo tratto
        const c = [gm[0] + gn[0] * (SPOR - PORTA.profondita - 2.5), gm[1] + gn[1] * (SPOR - PORTA.profondita - 2.5)];
        lastra(c, gn, ge, 1.6, W / 2, Y - 0.08, piano + 0.04, 'pietra', { tinta: [0.86, 0.85, 0.82] });
      }
      for (const via of fatti) {
        for (let i = 1; i < via.length; i++) {
          const A = via[i - 1], B = via[i], l = Math.hypot(B[0] - A[0], B[1] - A[1]);
          if (l < 0.3) continue;
          const d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], n = [-d[1], d[0]], c = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
          // asse s lungo il tratto (rett: a lungo s, b lungo f)
          lastra(c, d, [-n[0], -n[1]], l / 2, W / 2, Y - 0.08, piano + 0.04, 'pietra', { tinta: [0.86, 0.85, 0.82] });
          lotti.push({ c, s: d, f: n, a: l / 2, b: W / 2, fascia: true });
          misureCortile.lastrico += l;
        }
        for (const p of via.slice(1, -1)) {                       // giunti delle svolte
          const g = new THREE.CylinderGeometry(W / 2, W / 2, 0.12, 10);
          posa(g, p[0], p[1], piano - 0.02, 1, 0, 'pietra', { tinta: [0.86, 0.85, 0.82] });
        }
      }
    }

    // A ridosso delle mura: cataste di legna, pagliai, botti, carri in sosta, gabbie dei polli, tettoie col forno o la
    // forgia. A turno sui lati (la porta esclusa), ognuno nel primo tratto libero dopo il precedente.
    {
      const tipi = ['legna', 'botti', 'tettoia', 'carro', 'polli', 'pagliaio', 'legna', 'forgia', 'botti', 'carro'];
      const MISURE = { legna: [3.4, 1.0], botti: [2.6, 1.1], tettoia: [4.6, 3.4], forgia: [4.6, 3.4], carro: [4.6, 1.8], polli: [2.6, 1.0], pagliaio: [4.0, 4.0] };
      const quanti = CORTILE.muri[classe];
      const cursori = Array.from({ length: N }, () => 2);
      let messi = 0, k = 0, giro = 0;
      while (messi < quanti && giro < 3) {
        let messoQui = false;
        for (let i = 0; i < N && messi < quanti; i++) {
          if (i === latoPorta) continue;
          const A0 = P[i], B0 = P[(i + 1) % N], l = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]);
          const n = normaleLato(A0, B0, verso), t = [(B0[0] - A0[0]) / l, (B0[1] - A0[1]) / l], f = [-n[0], -n[1]];
          const tipo = tipi[k % tipi.length], [lg, pr] = MISURE[tipo];
          for (let x = cursori[i]; x + lg <= l - 2; x += 1) {
            const dC = SP + 0.45 + pr / 2, c = [A0[0] + t[0] * (x + lg / 2) - n[0] * dC, A0[1] + t[1] * (x + lg / 2) - n[1] * dC];
            const L = { c, s: t, f, a: lg / 2, b: pr / 2 };
            if (!libero(L)) continue;
            lotti.push(L);
            cursori[i] = x + lg + 1;
            cosaAlMuro(tipo, c, t, f, lg, pr);
            messi++; k++; messoQui = true;
            break;
          }
          if (!messoQui) cursori[i] = l;                             // lato pieno
          messoQui = false;
        }
        giro++;
      }
      misureCortile.muri = messi;
    }
    function cosaAlMuro(tipo, c, s, f, lg, pr) {
      if (tipo === 'tettoia' || tipo === 'forgia' || tipo === 'carro' || tipo === 'pagliaio') ingombri.push({ tipo, c, s, f, a: lg / 2, b: pr / 2 });
      if (tipo === 'legna') {
        for (const i of [-1, 1]) kit.catasta(...piu(c, s, i * lg / 4), f[0], f[1], 0.9, Y);
      } else if (tipo === 'botti') {
        kit.botte(...piu(c, s, -lg / 2 + 0.5), Y);
        kit.botte(...piu(c, s, 0.4), Y);
      } else if (tipo === 'pagliaio') {
        kit.pagliaio(c[0], c[1], Y);
      } else if (tipo === 'polli') {
        for (const [i, y] of [[-0.6, 0], [0.4, 0], [-0.1, 0.52]]) {
          const p = piu(c, s, i);
          lastra(p, s, f, 0.45, 0.33, Y + y, Y + y + 0.5, 'legno', { tinta: [1.3, 1.18, 1.0] });
          for (const j of [-0.25, 0, 0.25]) lastra(piu(p, s, j, f, 0.34), s, f, 0.03, 0.015, Y + y + 0.05, Y + y + 0.45, 'legno', { tinta: [0.7, 0.6, 0.5] });
        }
        for (let q = 0; q < 3; q++) {                                // galline razzolano davanti
          const g = new THREE.IcosahedronGeometry(0.15, 0);
          g.scale(1, 0.85, 1.35);
          posa(g, ...piu(c, s, (rnd() - 0.5) * lg, f, 0.9 + rnd() * 0.6), Y + 0.16, rnd() - 0.5, rnd() - 0.5, 'stoffa',
            { tinta: rnd() < 0.5 ? [0.92, 0.88, 0.8] : [0.55, 0.32, 0.18] });
        }
        ostacolo(c, s, lg / 2, pr / 2, Y + 1.0);
      } else if (tipo === 'carro') {
        // Carro in sosta lungo il muro, le stanghe a terra.
        const yb = Y + 0.85, cc = piu(c, s, 0.6);
        lastra(cc, s, f, 1.35, 0.65, yb, yb + 0.08, 'legno', { tinta: [1.15, 1.05, 0.92] });
        for (const j of [-1, 1]) lastra(piu(cc, f, j * 0.62), s, f, 1.35, 0.04, yb + 0.08, yb + 0.42, 'legno');
        for (const i of [-1, 1]) lastra(piu(cc, s, i * 1.32), s, f, 0.04, 0.62, yb + 0.08, yb + 0.42, 'legno');
        for (const j of [-1, 1]) {
          const r = new THREE.CylinderGeometry(0.52, 0.52, 0.09, 12);
          r.rotateX(Math.PI / 2);
          posa(r, ...piu(cc, f, j * 0.78), Y + 0.52, f[0], f[1], 'legno', { tinta: [0.85, 0.75, 0.65] });
        }
        for (const j of [-1, 1]) {                                   // stanghe appoggiate a terra
          const g = new THREE.BoxGeometry(0.08, 0.08, 1.75);
          g.rotateX(Math.atan2(0.8, 1.55));
          posa(g, ...piu(cc, s, -2.1, f, j * 0.43), Y + 0.45, -s[0], -s[1], 'legno');
        }
        ostacolo(piu(c, s, -0.2), s, lg / 2 - 0.1, 0.8, Y + 1.3);
      } else if (tipo === 'tettoia' || tipo === 'forgia') {
        kit.tettoia(c, f, lg - 0.2, pr - 0.2, Y + 2.7, Y);
        if (tipo === 'tettoia') kit.forno(c[0], c[1], null, Y);
        else {
          kit.forno(...piu(c, s, -0.8), null, Y);
          kit.incudine(...piu(c, s, 1.0, f, 0.4), f[0], f[1], Y);
        }
      }
    }
    corteFatta.add(`muri${misureCortile.muri}`);
  }
  yield;
  const edificiRocca = yield* kit.chiudiAPezzi();
  yield;
  scatole.push(...edificiRocca.scatole);

  istanze(rifinisci(geoMerlo(), false), mat.merlo, merli, 'rocca-merli');
  istanze(rifinisci(new THREE.BoxGeometry(0.35, 0.6, 0.5), false), mat.pietra, beccatelli, 'rocca-beccatelli');
  for (const t of torce) object.add(t.g);
  object.add(luceTorce);
  const triMura = object.children.reduce((s2, m) => s2 + (m.isMesh ? (m.isInstancedMesh ? m.count : 1)
    * (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 : 0), 0);
  const oggettiMura = object.children.filter((m) => m.isMesh).length;
  object.add(edificiRocca.object);
  if (cavalliCortile.length) {
    const sc = (Math.floor(luogo.x) * 73856093) ^ (Math.floor(luogo.z) * 19349663);
    object.add(cavalliFermi(cavalliCortile.map((c) => ({ x: X(c.u, c.v), y: piano, z: Z(c.u, c.v),
      dir: Math.atan2(ux * c.du - uz * c.dv, uz * c.du + ux * c.dv), seme: sc }))));
  }
  yield;
  // ─── Piede delle mura: fascia di terra, piante e sassi (creaPiedeMura) ───
  // Attorno alla cinta e alle torri, ai terrazzi, alla torre-porta, al pianerottolo e ai fianchi della rampa. Dentro il
  // borgo solo vicino alla rampa (altrove ci sono vie e case); mai sulla rampa e sul pianerottolo.
  const piedeMura = (() => {
    const linee = [{ punti: P, chiusa: true, normali: P.map((a, i) => normaleLato(a, P[(i + 1) % N], verso)), fuori: fuoriLato }];
    const terr = [];
    for (const T of luogo.piani.slice(2)) {
      if (T.tipo !== 'terrazzo' || !T.poligono) continue;
      const PT = localeDelLuogo(luogo, T.poligono), vt = areaPoligono(PT), nT = PT.length, k0 = (T.nRocca ?? 2) - 1;
      terr.push(PT);
      const punti = [...PT.slice(k0), PT[0]];
      linee.push({ punti, normali: punti.slice(0, -1).map((a, i) => normaleLato(a, punti[i + 1], vt)), fuori: 0.4 });
    }
    for (const sg of [-1, 1]) {                              // torre-porta e pianerottolo, sui due fianchi
      const punti = [loc(sg * GW / 2, 0), loc(sg * GW / 2, SPOR), loc(sg * PLm, SPOR), loc(sg * PLm, SPOR + DL), loc(0, SPOR + DL)];
      const e = [ge[0] * sg, ge[1] * sg];
      linee.push({ punti, normali: [e, gn, e, gn], fuori: 0.25, largo: [0.8, 1.8] });
    }
    for (const sg of [-1, 1]) {                              // fianchi della rampa
      const o = sg * (W / 2 + RAMPA.muretto), A0 = [rampa.start[0] + rpu * o, rampa.start[1] + rpv * o];
      const B0 = [rFine[0] + rpu * o, rFine[1] + rpv * o];
      linee.push({ punti: [A0, B0], normali: [[rpu * sg, rpv * sg]], fuori: 0, largo: [0.8, 2] });
    }
    const sullaRampaLarga = (u, v) => {
      const du = u - rampa.start[0], dv = v - rampa.start[1];
      const t = du * rampa.dir[0] + dv * rampa.dir[1], s2 = du * rpu + dv * rpv;
      return { dentro: t >= -0.3 && t <= rampa.l + 0.3 && Math.abs(s2) <= W / 2 + RAMPA.muretto - 0.05,
        vicino: t >= -6 && t <= rampa.l + 4 && Math.abs(s2) <= W / 2 + 6 };
    };
    const escludi = (u, v) => {
      const r = sullaRampaLarga(u, v);
      if (r.dentro) return true;
      const du = u - gm[0], dv = v - gm[1], e = du * ge[0] + dv * ge[1], d = du * gn[0] + dv * gn[1];
      if (Math.abs(e) <= PLm + 0.15 && d >= SPOR - 0.3 && d <= SPOR + DL + 0.15) return true;      // pianerottolo
      if (Math.abs(e) < GW / 2 - 0.05 && d > -0.5 && d < SPOR - 0.05) return true;               // sotto la torre-porta
      if (dentroPoligono(P, u, v)) return true;
      if (terr.some((PT) => dentroPoligono(PT, u, v))) return true;
      if (PB && dentroPoligono(PB, u, v) && !r.vicino && !(Math.abs(e) < GW / 2 + 6 && d > -1 && d < SPOR + DL + 6)) return true;
      return false;
    };
    return creaPiedeMura({ linee, dischi: dischiPiede, escludi, quota: (x, z) => suolo.getHeight(x, z), X, Z, ambiente,
      seme: (Math.floor(luogo.x) * 2654435761) ^ Math.floor(luogo.z), pietra: tonoDelLuogo(luogo, COL.scuro), nome: 'rocca-piede' });
  })();
  object.add(piedeMura.object);
  solidi.push(...edificiRocca.solidi);
  object.updateMatrixWorld(true);

  yield;
  // ─── Collisioni, suolo, luci ───
  let raggio = 0;
  for (const p of luogo.piani) {
    if (p.tipo === 'borgo' || !p.poligono) continue;
    for (const [u, v] of localeDelLuogo(luogo, p.poligono)) raggio = Math.max(raggio, Math.hypot(u, v));
  }
  const INGOMBRO = raggio + RT + 8 + rampa.l + W;
  const spingi = creaSpinta(scatole, cerchi);
  function spingiFuori(x, z, r, yPiedi, superabile) {
    const [u, v] = inLocale(x, z);
    if (Math.abs(u) > INGOMBRO + r || Math.abs(v) > INGOMBRO + r) return null;
    const [u2, v2] = spingi(u, v, r, yPiedi, superabile);
    return { x: X(u2, v2), z: Z(u2, v2) };
  }
  /** Quota del suolo costruito: cortile, passaggio, pianerottolo, rampa. null altrove. */
  function quotaSuolo(x, z) {
    const [u, v] = inLocale(x, z);
    if (Math.abs(u) > INGOMBRO || Math.abs(v) > INGOMBRO) return null;
    for (const R of edificiRocca.rampe ?? []) {             // la scalinata del palazzo: il suolo sale coi gradini
      const du = u - R.c[0], dv = v - R.c[1], t = du * R.s[0] + dv * R.s[1], d = du * R.f[0] + dv * R.f[1];
      if (Math.abs(t) > R.a + 0.05 || d < R.d0 - 0.05 || d > R.d2) continue;
      return d <= R.d1 ? R.y1 : R.y1 - (d - R.d1) / (R.d2 - R.d1) * (R.y1 - R.y0);
    }
    if (dentroPoligono(P, u, v) || sulPianerottolo(u, v)) return piano;
    {
      const du = u - gm[0], dv = v - gm[1], e = du * ge[0] + dv * ge[1], d = du * gn[0] + dv * gn[1];
      if (Math.abs(e) <= GW / 2 && d >= SPOR - PORTA.profondita - 0.5 && d <= SPOR) return piano;
    }
    const t = sullaRampa(u, v);
    return t === null ? null : quotaRampa(t);
  }
  function dentro(x, z) {
    const [u, v] = inLocale(x, z);
    return dentroPoligono(P, u, v) && distanzaContorno(P, u, v) > SP;
  }
  /**
   * Spazio per un albero (vegetazione3d.js), coordinate del blocco: metri dall'ingombro più vicino che non deve toccare
   * (edifici, collisioni, lotti del cortile con le loro fasce davanti a porte e scalinata, lastrici, recinto, campo d'armi,
   * grande albero, corridoi d'ingresso, torri, faccia interna delle mura). ≤ 0 fuori dalla cinta. Solo lettura.
   */
  function liberoAlberi(x, z) {
    const [u, v] = inLocale(x, z);
    if (!dentroPoligono(P, u, v)) return -distanzaContorno(P, u, v);
    let d = distanzaContorno(P, u, v) - SP;
    for (const L of lottiRocca) d = Math.min(d, distanzaLotto(u, v, L));
    for (const S of scatole) d = Math.min(d, distanzaScatola(u, v, S));
    for (const [A, B] of corridoiRocca) d = Math.min(d, distanzaSegmento(u, v, A, B) - PASSAGGI.corridoio);
    for (const [tu, tv] of P) d = Math.min(d, Math.hypot(u - tu, v - tv) - RT - 1);
    return d;
  }
  function aggiornaLuci(t, buio, quota) {
    edificiRocca.aggiornaLuci(t, buio, quota);
    const accese = buio > 0.15;
    const f = clamp((buio - 0.15) / 0.5, 0, 1);
    const tremolio = 0.82 + 0.1 * Math.sin(t * 13.1) + 0.06 * Math.sin(t * 23.7 + 1.3) + 0.04 * Math.sin(t * 7.3);
    luceTorce.intensity = accese ? TORCIA.luce.intensita * f * tremolio : 0;
    torce.forEach((tc, i) => {
      tc.fiamma.visible = tc.alone.visible = accese;
      if (!accese) return;
      const k = tremolio + 0.05 * Math.sin(t * 17 + i * 2.1);
      tc.fiamma.scale.set(1, k, 1);
      tc.alone.material.opacity = f;
      tc.alone.scale.setScalar(TORCIA.alone * (0.9 + 0.15 * k));
    });
  }
  // Piede della rampa (locale), un paio di metri oltre l'arrivo: da qui il borgo porta la sua via principale.
  const piede = [rFine[0] + rampa.dir[0] * 2, rFine[1] + rampa.dir[1] * 2];
  return {
    tipo: 'rocca', luogo, object, solidi, spingiFuori, quotaSuolo, dentro, liberoAlberi, aggiornaLuci, inLocale,
    inBlocco: (u, v) => [X(u, v), Z(u, v)],      // locale → blocco (abitanti3d.js)
    piano, poligono: P, piede, torre: RT, tonde, terrazzi,
    corti,                                        // muro interno { uC, v0, v1, vm, vg } (locali) o null (passo 10)
    rampa: { lato: rampa.lato, lunghezza: rampa.l, pendenza: rampa.g, inizio: rampa.start, fine: rFine, dir: rampa.dir },
    porta: { u: gm[0], v: gm[1], nu: gn[0], nv: gn[1], sporgenza: SPOR, profondita: PORTA.profondita },
    edifici: edificiRocca.edifici,                // nominati: { tipo, nome, porta } (passo 6)
    ostacoli: { scatole, cerchi, spessore: SP },   // collisioni locali (verifica di percorribilità, tools/)
    // Giardino murato della corte del signore (passo 10c), nelle coordinate del blocco: per le persone della casata.
    giardino: giardinoFatto && { x: X(giardinoFatto.u, giardinoFatto.v), z: Z(giardinoFatto.u, giardinoFatto.v),
      largo: giardinoFatto.largo, fondo: giardinoFatto.fondo,
      varco: { x: X(giardinoFatto.varco.u, giardinoFatto.varco.v), z: Z(giardinoFatto.varco.u, giardinoFatto.varco.v),
        nx: ux * giardinoFatto.varco.fu - uz * giardinoFatto.varco.fv, nz: uz * giardinoFatto.varco.fu + ux * giardinoFatto.varco.fv } },
    sorgenti: edificiRocca.sorgenti,
    stendardi: stendardiNelBlocco(stendardiL, X, Z, ux, uz),   // G3 passo 2 (creaStendardi)
    misure: {
      ingombri, piante: edificiRocca.misure.piante, oggetti: oggettiMura + edificiRocca.misure.chiamate + piedeMura.chiamate + (cavalliCortile.length ? 1 : 0), cortile: misureCortile, merli: merli.length, edifici: edificiRocca.edifici.length,
      triangoli: triMura + edificiRocca.misure.triangoli + piedeMura.triangoli, piede: piedeMura.piante, corte: [...corteFatta].sort().join(','),
    },
  };
}
