// Knight Dawn — acqua nelle Scene del mondo generato (M6, passo 6): fiumi e laghi in quota.
// Il mare è a parte (superficie curva in orizzonte.js). Qui:
//   - fiumi: un nastro lungo il tracciato curvo, largo quanto l'alveo (un po' di più: i bordi finiscono
//     sotto le sponde), al pelo dell'acqua, che scende con il letto (js/mondo/scena.js);
//   - laghi in quota: quadrati da ~31 m al livello del lago dove l'indicatore «lago» della Carta è ≥ 0,25;
//     dove il terreno è più alto del livello, il terreno copre l'acqua.

import * as THREE from 'three';

const PASSO_LAGHI = 4;
export const SOPRA_PELO = 0.03;        // m: il nastro appena sopra il pelo dell'acqua
const SEZIONE_FIUME = [-1, 1];          // vertici attraverso il nastro (× semilarghezza), per l'orizzonte
const FIUME_RIVA = { fuori: 1.25, sopra: 0.05, pozza: 1.5 };   // tetto del nastro: riva a `fuori` × la distanza del bordo, + `sopra` m; pozze fino a `pozza` m
// Fiumi nel blocco: la griglia del terreno (7,8 m) non scava un alveo largo pochi metri e il terreno disegnato tra due
// vertici di sponda spuntava dall'acqua a morsi (segnalato dall'utente). Come per le strade, il nastro è fitto e,
// dove il terreno disegnato sta sopra il pelo, gli si appoggia appena sopra: il bordo dell'acqua resta quello del nastro.
// I bordi sfumano (alfa per vertice della sezione) su un nastro più largo dell'alveo: niente «nastro sottile steso sul
// prato» a bordi netti (segnalato dall'utente); l'acqua piena sta nell'alveo, la sfumatura sulle sponde.
// Tra i vertici del nastro il terreno (triangoli da 7,8 m) poteva ancora spuntare a bande che attraversano il fiume
// (segnalato dall'utente): sollevaSuTerreno (come per le strade) controlla dentro ogni quadrilatero e alza i vertici.
// Riva (segnalato dall'utente: «il bordo sfumato sembra aria che si spande nel sottobosco»): i bordi del nastro non salgono
// più sul terreno e non sfumano; restano al pelo e finiscono sotto la sponda, che fa la riva. Larghezza dei bordi variata da
// un rumore (`riva`: ±quota, su `lunghezza` m) per piccole ondulazioni dove la sponda è bassa.
// Trasparenza (segnalato dall'utente: «sembra un fiume a densità di materiale pieno, non acqua»): alfa per vertice guardando
// dall'alto, più bassa verso la riva dove l'acqua è bassa; di taglio torna piena (ACQUA_TRASPARENTE nello shader).
export const FIUME_SCENA = { sezione: [-1, -0.6, -0.3, 0, 0.3, 0.6, 1], alfa: [0.45, 0.62, 0.72, 0.76, 0.72, 0.62, 0.45], largo: 1.4, passo: 2.5,
  tinta: '#3d5752',   // colore dei fiumi al posto di COLORE_ACQUA (più scuro e verde, meno azzurro)
  // Riva irregolare (segnalato dall'utente: «un nastro azzurro sul terreno»; vuole bordi irregolari tra acqua e riva): oltre
  // alla variazione relativa, `metri` di scostamento assoluto su ~`lunghezza[2]` m (al più 0,35 della semilarghezza), così anche
  // i corsi piccoli hanno rientranze e sporgenze; il bordo non scende sotto `minimo` della semilarghezza.
  riva: { quota: 0.22, metri: 0.6, lunghezza: [9, 23, 3.7], minimo: 0.7 },
  // Fondale (stessa segnalazione): verso la riva l'acqua è bassa e lascia vedere il fondo, più scura e più calda; al centro il
  // colore pieno. Fattori sul colore per vertice: `bordo` sui vertici di riva, `mezzo` su quelli a 0,6.
  fondale: { bordo: [0.74, 0.72, 0.62], mezzo: [0.9, 0.89, 0.85] },   // più tenue: ora il fondo vero si vede un poco
  sopraTerreno: 0.1, margine: 0.08,
  // Torrenti [segnalato dalle sessioni M8 e cardine, chiesto dall'utente: l'acqua dei torrenti quasi non si vede].
  // Misurato su 5 torrenti del seme 570549: le sponde la coprono poco (da 20 m se ne vede il 50–100 %); il guaio è il
  // colore, un azzurro-grigio scuro all'86 % su terra bagnata e ghiaia scure. Nei corsi stretti (semilarghezza fino a
  // `largo[0]` m, sfumando fino a `largo[1]`) il nastro schiarisce fino a `colore`, più vicino al cielo, e al centro ha
  // strisce di corrente più chiare (`corrente`, fattore in luce lineare, a chiazze di ~15 m). Solo colori per vertice:
  // nessun costo per fotogramma, larghezza e bordi sfumati invariati (niente «canale»).
  torrente: { largo: [4, 8], colore: '#5d776f', corrente: 1.6, ogni: 9 } };

/**
 * Nastro d'acqua lungo un pezzo di tracciato [x, z, pelo, semilarghezza, …] (coordinate locali): due vertici
 * per punto, larghi un po' più dell'alveo (i bordi finiscono sotto le sponde). Con `passo` i tratti si
 * dividono in parti non più lunghe di passo; `quota(x, z, pelo)` dà l'altezza di ciascun vertice (senza: appena
 * sopra il pelo dell'acqua).
 */
export function creaNastro(t, mat, passo = Infinity, quota = null, sezione = SEZIONE_FIUME, { largo = 1.15, alfa = null, terreno = null, margine = 0.05, torrente = null, origine = null, riva = null, fondale = null, scorre = false } = {}) {
  const pt = [];                                          // punti suddivisi: x, z, pelo, w
  const m = t.length / 4;
  for (let i = 0; i < m; i++) {
    if (i > 0) {
      const l = Math.hypot(t[i * 4] - t[i * 4 - 4], t[i * 4 + 1] - t[i * 4 - 3]);
      const n = Math.min(64, Math.ceil(l / passo));
      for (let k = 1; k < n; k++) {
        const f = k / n;
        for (let c = 0; c < 4; c++) pt.push(t[i * 4 - 4 + c] + (t[i * 4 + c] - t[i * 4 - 4 + c]) * f);
      }
    }
    pt.push(t[i * 4], t[i * 4 + 1], t[i * 4 + 2], t[i * 4 + 3]);
  }
  const q = pt.length / 4, k = sezione.length;
  const pos = new Float32Array(q * k * 3);
  for (let i = 0; i < q; i++) {
    // Direzione del tratto (ai capi quella del tratto stesso: blocco e orizzonte si chiudono sulla stessa linea).
    const a = Math.max(0, i - 1), b = Math.min(q - 1, i + 1);
    let tx = pt[b * 4] - pt[a * 4], tz = pt[b * 4 + 1] - pt[a * 4 + 1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    const x = pt[i * 4], z = pt[i * 4 + 1], pelo = pt[i * 4 + 2], w = pt[i * 4 + 3] * largo;
    for (let j = 0; j < k; j++) {
      const bordo = riva && Math.abs(sezione[j]) === 1;
      let ws = w;
      if (bordo) {                                        // ondulazione del bordo (coordinate del mondo: uguale fra i blocchi)
        const ox = (origine?.x ?? 0) + x, oz = (origine?.z ?? 0) + z, L = riva.lunghezza;
        ws *= 1 + riva.quota * (0.6 * Math.sin(ox / L[0] + 1.7 * Math.sin(oz / L[1])) + 0.4 * Math.sin((ox + oz) / L[1] + sezione[j] * 2.1));
        if (riva.metri) {
          const r = 0.65 * Math.sin(ox / L[2] + 2.3 * Math.sin(oz / L[0]) + sezione[j] * 1.3) + 0.35 * Math.sin((oz - 0.7 * ox) / (0.6 * L[2]) + sezione[j] * 0.7);
          ws += Math.min(riva.metri, 0.35 * w) * r;
        }
        ws = Math.max(ws, (riva.minimo ?? 0) * w);
      }
      const px = x - tz * ws * sezione[j], pz = z + tx * ws * sezione[j];
      pos.set([px, quota && !bordo ? quota(px, pz, pelo) : pelo + SOPRA_PELO, pz], (i * k + j) * 3);
    }
  }
  if (terreno) {
    sollevaSuTerreno(pos, q, k, terreno, margine);
    // I bordi tornano al pelo (sollevaSuTerreno alza tutti i vertici del quadrilatero): finiscono sotto la sponda.
    if (riva) for (let i = 0; i < q; i++) for (const j of [0, k - 1]) pos[(i * k + j) * 3 + 1] = Math.min(pos[(i * k + j) * 3 + 1], pt[i * 4 + 2] + SOPRA_PELO);
    // Mai sopra la riva (segnalato dall'utente: su un torrente in pendenza «l'acqua sborda e forma onde in rilievo, più alte
    // del terreno a fianco»): dove il terreno disegnato alza il nastro sopra il pelo (alveo stretto in una cella della
    // maglia), i vertici interni non salgono oltre la più alta delle due rive, appena fuori dai bordi (`fuori` × la
    // distanza dalla mezzeria). Con la più bassa il nastro steso su un fondo inclinato di traverso scendeva sotto il
    // terreno (misurato: ~600 vertici per blocco di gola); con la più alta niente terreno che spunta.
    const tetti = riva ? new Float32Array(q) : null;
    if (riva) for (let i = 0; i < q; i++) {
      const c = (i * k + (k >> 1)) * 3, cx = pos[c], cz = pos[c + 2], R = FIUME_RIVA.fuori;
      const riva0 = terreno(cx + (pos[i * k * 3] - cx) * R, cz + (pos[i * k * 3 + 2] - cz) * R);
      const riva1 = terreno(cx + (pos[(i * k + k - 1) * 3] - cx) * R, cz + (pos[(i * k + k - 1) * 3 + 2] - cz) * R);
      const tetto = Math.max(pt[i * 4 + 2] + SOPRA_PELO, Math.max(riva0, riva1) + FIUME_RIVA.sopra);
      for (let j = 1; j < k - 1; j++) if (pos[(i * k + j) * 3 + 1] > tetto) pos[(i * k + j) * 3 + 1] = tetto;
      tetti[i] = tetto;
    }
    // Pozze invece di gobbe (stessa segnalazione: «gradini o rapide invece di onde»): il tracciato va a valle; dove il
    // nastro, alzato sul terreno disegnato (la soglia di un guado), risale, a monte l'acqua ristagna alla quota della gobba
    // (al più FIUME_RIVA.pozza m più su) e da lì scende a gradino. Sempre sotto il tetto della riva.
    if (riva) for (let i = q - 2; i >= 0; i--) for (let j = 1; j < k - 1; j++) {
      const a = (i * k + j) * 3 + 1, b = ((i + 1) * k + j) * 3 + 1, d = pos[b] - pos[a];
      if (d > 0 && d <= FIUME_RIVA.pozza) pos[a] = Math.min(pos[b], tetti[i]);
    }
  }
  const indici = [];
  for (let i = 0; i < q - 1; i++) {
    for (let j = 0; j < k - 1; j++) {
      const s = i * k + j;
      indici.push(s, s + k, s + 1, s + 1, s + k, s + k + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (scorre) {                                           // corrente (shader dei fiumi): direzione a valle × velocità
    const fl = new Float32Array(q * k * 2);
    for (let i = 0; i < q; i++) {
      const a = Math.max(0, i - 4), b = Math.min(q - 1, i + 4);
      let tx = pt[b * 4] - pt[a * 4], tz = pt[b * 4 + 1] - pt[a * 4 + 1];
      const l = Math.hypot(tx, tz) || 1, v = Math.min(2.5, 0.7 + 40 * Math.max(0, (pt[a * 4 + 2] - pt[b * 4 + 2]) / l));
      tx = tx / l * v; tz = tz / l * v;
      for (let j = 0; j < k; j++) { fl[(i * k + j) * 2] = tx; fl[(i * k + j) * 2 + 1] = tz; }
    }
    geo.setAttribute('flusso', new THREE.BufferAttribute(fl, 2));
  }
  if (alfa) {                                             // colore bianco (vale quello del materiale), alfa per sezione
    const col = new Float32Array(q * k * 4).fill(1);
    for (let i = 0; i < q; i++) for (let j = 0; j < k; j++) col[(i * k + j) * 4 + 3] = alfa[j];
    if (torrente) {                                       // torrenti più chiari, con le strisce della corrente al centro
      const T = torrente, ox = origine?.x ?? 0, oz = origine?.z ?? 0;
      // Fattori per canale dal colore del materiale a quello del torrente (in luce lineare, come i colori per vertice).
      const da = mat.color, a2 = new THREE.Color(T.colore), chiaro = [a2.r / da.r, a2.g / da.g, a2.b / da.b];
      for (let i = 0; i < q; i++) {
        const w = pt[i * 4 + 3], f = 1 - Math.min(1, Math.max(0, (w - T.largo[0]) / (T.largo[1] - T.largo[0])));
        if (f <= 0) continue;
        // Strisce: un rumore lungo il corso (coordinate del mondo, uguale fra un blocco e l'altro), solo al centro.
        const x = pt[i * 4] + ox, z = pt[i * 4 + 1] + oz;
        const r = Math.sin(x * 0.37 / T.ogni * 9 + z * 0.29 / T.ogni * 9) * 0.5 + Math.sin((x - z) * 0.11 / T.ogni * 9) * 0.5;
        const striscia = Math.max(0, r - 0.35) / 0.65;
        for (let j = 0; j < k; j++) {
          const centro = Math.max(0, 1 - Math.abs(sezione[j]) / 0.45);
          const c = 1 + (T.corrente - 1) * striscia * centro;
          for (let a = 0; a < 3; a++) col[(i * k + j) * 4 + a] = (1 + (chiaro[a] - 1) * f) * (1 + (c - 1) * f);
        }
      }
    }
    if (fondale) for (let i = 0; i < q; i++) for (let j = 0; j < k; j++) {
      const s = Math.abs(sezione[j]), f = s >= 1 ? fondale.bordo : s >= 0.6 ? fondale.mezzo : null;
      if (f) for (let c = 0; c < 3; c++) col[(i * k + j) * 4 + c] *= f[c];
    }
    // Schiuma (cascate e rapide, richiesta dell'utente): dove il pelo scende ripido l'acqua schiarisce verso il bianco.
    {
      const C = CASCATE, da = mat.color, bi = new THREE.Color(C.schiuma), fatt = [bi.r / da.r, bi.g / da.g, bi.b / da.b];
      for (let i = 0; i < q; i++) {
        // Pendenza su almeno 15 m: fra punti a 2,5 m il piccolo salto di una confluenza sembrava una cascata.
        let a = Math.max(0, i - 1), b = Math.min(q - 1, i + 1);
        while (Math.hypot(pt[b * 4] - pt[a * 4], pt[b * 4 + 1] - pt[a * 4 + 1]) < 15 && (a > 0 || b < q - 1)) { if (a > 0) a--; if (b < q - 1) b++; }
        const d = Math.hypot(pt[b * 4] - pt[a * 4], pt[b * 4 + 1] - pt[a * 4 + 1]);
        const f = d >= 15 ? smooth01(C.rapide[0], C.rapide[1], (pt[a * 4 + 2] - pt[b * 4 + 2]) / d) : 0;
        if (f <= 0) continue;
        for (let j = 0; j < k; j++) {
          const centro = 1 - 0.35 * Math.abs(sezione[j]);
          for (let c = 0; c < 3; c++) col[(i * k + j) * 4 + c] += (fatt[c] - col[(i * k + j) * 4 + c]) * f * centro;
        }
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  }
  geo.setIndex(indici);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'fiume';
  return mesh;
}               // vertici del blocco per lato di un quadrato di lago (4 × 7,8 m)

// ─── Cascate (ACQUE; richiesta dell'utente: «un effetto simile al fumo delle case per dare il senso dell'acqua sospesa») ───
// Nel blocco: dove il pelo dell'acqua scende ripido il nastro schiarisce verso il bianco (`rapide`: pendenza da cui comincia e
// a cui è pieno), e alla base dei salti (pendenza oltre `salto`, almeno `minimo` m giù in un tratto) sbuffi di acqua
// nebulizzata che salgono, si allargano e svaniscono, animati nello shader (nessun lavoro per fotogramma sulla CPU): uno ogni
// `ogni` m di caduta, al più `massimo` per blocco, `sbuffi` punti ciascuno, alti e larghi secondo la caduta e il fiume.
export const CASCATE = { schiuma: '#e6eef0', rapide: [0.12, 0.45], salto: 0.3, minimo: 2, ogni: 18, massimo: 60, sbuffi: 9,
  // Rapide (decisione dell'utente: niente schiuma a ghirigori sull'acqua, che compariva anche in piano alle confluenze): dove
  // il pelo scende oltre `torrente` (misurato su almeno `finestra` m) sbuffi come alle cascate, uno ogni `ogniRapide` m di
  // caduta, più piccoli e con meno punti dove la pendenza è bassa (piena a `piena`).
  torrente: 0.05, piena: 0.3, ogniRapide: 10, finestra: 30,
  colore: '#dfe8ea', opacita: 0.32, dimensione: 3.2, velocita: 0.22 };
const smooth01 = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

let _texSpruzzo = null;
function texturaSpruzzo() {
  if (_texSpruzzo) return _texSpruzzo;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  _texSpruzzo = new THREE.CanvasTexture(c);
  return _texSpruzzo;
}

/** Sbuffi alla base dei salti dei fiumi nel blocco (tracciati [x, z, pelo, w, …] locali): un oggetto Points o null. */
// ─── Rocce alle sorgenti (richiesta dell'utente: «delle rocce alla fonte per nasconderne parzialmente l'inizio») ───
// Attorno al primo punto bagnato di ogni sorgente (scena.js, sorgentiBlocco): `quante` rocce basse, una più grande a monte e le
// altre ai lati e un poco a valle, affondate per `affonda` della loro altezza. Forma, misura e posizione da un hash delle
// coordinate del mondo: uguali fra un blocco e l'altro. Una sola InstancedMesh per blocco.
export const ROCCE_SORGENTE = { quante: [3, 6], misura: [0.45, 1.3], grande: 1.5, affonda: 0.35, colore: '#77705f' };
let _geoRoccia = null;
function creaRocceSorgenti(sorgenti, alt, origine) {
  const R = ROCCE_SORGENTE;
  if (!_geoRoccia) { _geoRoccia = new THREE.DodecahedronGeometry(1, 0); _geoRoccia.userData.condivisa = true; }   // condivisa: libera() non la scarta
  const mat = new THREE.MeshLambertMaterial({ color: R.colore, flatShading: true });
  const casuale = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
  const pose = [];
  for (const [x, z, pelo, dx, dz, w] of sorgenti) {
    const ox = (origine?.x ?? 0) + x, oz = (origine?.z ?? 0) + z;
    const n = R.quante[0] + Math.floor(casuale(ox, oz, 0) * (R.quante[1] - R.quante[0] + 1));
    for (let k = 0; k < n; k++) {
      // la prima a monte, sopra il capo del rigagnolo; le altre ai lati, da 0,5 m a monte a 2,5 m a valle
      const lungo = k === 0 ? -0.6 : -0.5 + 3 * casuale(ox, oz, k * 3 + 1);
      const lato = k === 0 ? 0 : (k % 2 ? 1 : -1) * (Math.max(0.6, w * 1.6) + 0.9 * casuale(ox, oz, k * 3 + 2));
      const px = x + dx * lungo - dz * lato, pz = z + dz * lungo + dx * lato;
      const s = (R.misura[0] + (R.misura[1] - R.misura[0]) * casuale(ox, oz, k * 3 + 3)) * (k === 0 ? R.grande : 1);
      const sy = s * (0.5 + 0.3 * casuale(ox, oz, k * 3 + 4));
      const y = Math.max(alt(px, pz), pelo) - R.affonda * sy;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(px, y, pz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * casuale(ox, oz, k + 7), 6.28 * casuale(ox, oz, k + 8), 0.3 * casuale(ox, oz, k + 9))),
        new THREE.Vector3(s * (0.8 + 0.4 * casuale(ox, oz, k + 10)), sy, s));
      pose.push(m);
    }
  }
  const mesh = new THREE.InstancedMesh(_geoRoccia, mat, pose.length);
  pose.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.name = 'rocce-sorgenti';
  return mesh;
}

function creaSpruzzi(tracciati) {
  const C = CASCATE, base = [], fase = [], dir = [], scala = [];
  let emessi = 0;
  for (const t of tracciati) {
    const m = t.length / 4;
    let caduta = 0, rapida = 0;
    for (let i = 0; i < m - 1 && emessi < C.massimo; i++) {
      const d = Math.hypot(t[i * 4 + 4] - t[i * 4], t[i * 4 + 5] - t[i * 4 + 1]), dh = t[i * 4 + 2] - t[i * 4 + 6];
      const ripido = d > 0 && dh / d > C.salto;
      if (ripido) caduta += dh;
      // Rapide senza salto: pendenza del pelo su almeno `finestra` m (un salto alla confluenza non è una rapida).
      let jF = i + 1, dF = d;
      while (jF < m - 1 && dF < C.finestra) { dF += Math.hypot(t[jF * 4 + 4] - t[jF * 4], t[jF * 4 + 5] - t[jF * 4 + 1]); jF++; }
      const pend = dF >= C.finestra ? (t[i * 4 + 2] - t[jF * 4 + 2]) / dF : 0;
      if (!ripido && pend > C.torrente) {
        rapida += Math.max(0, dh);
        if (rapida >= C.ogniRapide) {
          const f = smooth01(C.torrente, C.piena, pend), w = t[i * 4 + 7], sc = (0.6 + 0.22 * w) * (0.55 + 0.45 * f);
          for (let k = 0, nk = 3 + Math.round(2 * f); k < nk; k++) {
            const a = (k * 2.39996 + i) % (2 * Math.PI), r = 0.4 + 0.6 * (((k * 7 + i * 13) % 11) / 11);
            base.push(t[i * 4 + 4], t[i * 4 + 6] + 0.2, t[i * 4 + 5]);
            fase.push(((k * 0.618034 + i * 0.37) % 1));
            dir.push(Math.cos(a) * r, 0.15 + 0.3 * r, Math.sin(a) * r);
            scala.push(sc);
          }
          emessi++; rapida = 0;
        }
      } else rapida = 0;
      // Fine del salto (o ogni `ogni` m di caduta): uno sbuffo al piede, alla quota del pelo.
      if ((!ripido && caduta >= C.minimo) || caduta >= C.ogni) {
        const j = ripido ? i + 1 : i, w = t[j * 4 + 3], H = Math.min(caduta, 40);
        const sc = 1.2 + 0.35 * w + 0.12 * H;
        for (let k = 0; k < C.sbuffi; k++) {
          const a = (k * 2.39996 + i) % (2 * Math.PI), r = 0.4 + 0.6 * (((k * 7 + i * 13) % 11) / 11);
          base.push(t[j * 4], t[j * 4 + 2] + 0.3, t[j * 4 + 1]);
          fase.push(((k * 0.618034 + i * 0.37) % 1));
          dir.push(Math.cos(a) * r, 0.2 + 0.4 * r, Math.sin(a) * r);
          scala.push(sc);
        }
        emessi++;
        caduta = 0;
      }
      if (!ripido) caduta = 0;
    }
  }
  return base.length ? creaSbuffi(base, fase, dir, scala) : null;
}

/**
 * Sbuffi d'acqua nebulizzata (Points animati nello shader col tempo dell'acqua): per ogni punto la base [x, y, z], la fase
 * 0–1, la direzione [dx, dy, dz] in cui si allarga e la scala. Usata dai salti dei fiumi e dai posti naturali
 * (naturali3d.js: cascata e sorgente), con lo stesso aspetto.
 */
export function creaSbuffi(base, fase, dir, scala) {
  const C = CASCATE;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3));
  g.setAttribute('aFase', new THREE.Float32BufferAttribute(fase, 1));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
  g.setAttribute('aScala', new THREE.Float32BufferAttribute(scala, 1));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 30;
  const mat = new THREE.PointsMaterial({ color: C.colore, size: C.dimensione, sizeAttenuation: true, map: texturaSpruzzo(),
    transparent: true, opacity: C.opacita, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTempoAcqua = UNIFORMI_ACQUA.uTempoAcqua;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uTempoAcqua;
attribute float aFase;
attribute vec3 aDir;
attribute float aScala;
varying float vSvanisce;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  float eS = fract(aFase + uTempoAcqua * ${C.velocita.toFixed(3)});
  transformed += aDir * (aScala * (0.25 + eS)) + vec3(0.0, aScala * 0.6 * eS, 0.0);
  vSvanisce = sin(3.14159 * eS);`)
      .replace('gl_PointSize = size;', 'gl_PointSize = size * aScala * (0.45 + 0.9 * eS);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vSvanisce;`)
      .replace('#include <alphatest_fragment>', `diffuseColor.a *= vSvanisce;
#ifdef USE_FOG
  diffuseColor.rgb = mix(diffuseColor.rgb, fogColor, 0.35);
#endif
#include <alphatest_fragment>`);
  };
  mat.customProgramCacheKey = () => 'spruzzi';
  const p = new THREE.Points(g, mat);
  p.name = 'spruzzi';
  return p;
}

// Superficie dell'acqua (richiesta dell'utente, 01/12/2026: il fondo si vedeva attraverso l'acqua e dava bande di colore
// che seguivano il declivio, anche al largo). Colore uniforme: l'acqua non è più trasparente (solo i bordi sfumati dei
// fiumi lo restano); ondine e riflessi appena accennati, animati piano: tre onde piegano la normale (`onde`, frequenze
// `scale` in rad/m, `velocita` in rad/s) e verso l'orizzonte l'acqua prende un poco il colore del cielo (fresnel verso il
// colore della nebbia, al più `riflesso`). Stesso materiale e stesso programma per laghi, fiumi e mare, nel blocco e
// sull'orizzonte (coordinate del mondo: nessuna riga al limite del blocco). Poche operazioni per pixel d'acqua.
// Ritocco (segnalato dall'utente: «troppo regolare», «squadrata»; all'alba e al tramonto «una distesa di neve»): sei onde in
// direzioni irregolari, coordinate piegate da un'ondulazione lenta (niente righe parallele), ampiezza a chiazze (tratti
// calmi e tratti increspati, `chiazze` m) e onde che si spengono con la distanza (`lontano` m: da lontano davano bande
// regolari, moiré). Il riflesso del cielo è più debole e più scuro del colore della nebbia (`cielo`): all'alba e al
// tramonto la nebbia è chiarissima e l'acqua sembrava neve.
export const SUPERFICIE_ACQUA = { onde: 0.05, scale: [0.23, 0.17, 0.11, 0.071, 0.31, 0.047], velocita: [0.61, 0.47, 0.36, 0.25, 0.74, 0.19],
  piega: 9, chiazze: 140, lontano: 180 };   // riflesso del cielo: FLUSSO_FIUMI
export const UNIFORMI_ACQUA = { uTempoAcqua: { value: 0 }, uOrigineAcqua: { value: new THREE.Vector2() } };

/** Tempo (s) e origine della Scena nel mondo (m): un aggiornamento per fotogramma, valgono per tutta l'acqua. */
export function aggiornaAcqua(secondi, ox = 0, oz = 0) {
  UNIFORMI_ACQUA.uTempoAcqua.value = secondi % 3600;
  UNIFORMI_ACQUA.uOrigineAcqua.value.set(ox, oz);
}

// Senso dell'acqua (richiesta dell'utente: «spingere di più sul riflesso e la trasparenza, con un azzurro meno accentuato»; la
// sola trasparenza «non dà il senso dell'acqua»). Riflesso e luccichii su tutta l'acqua (laghi, mare, fiumi, anche
// sull'orizzonte); trasparenza e corrente solo sui fiumi del blocco (ACQUA_TRASPARENTE: laghi e mare restano opachi, il fondo
// dava bande di colore). Corrente: increspature che scorrono a valle (`velocita` rad/s per unità di flusso, `ampiezza` sulla normale);
// riflesso del cielo `riflessoMin` + `riflesso`·Fresnel^`potenza`, verso il colore della nebbia × `cielo` al più `tetto`;
// luccichii del sole: speculare `luccichio`·(R·V)^`lucido`.
export const FLUSSO_FIUMI = { velocita: 2.2, ampiezza: 0.07, potenza: 3.5, cielo: 0.8, tetto: 0.72, riflessoMin: 0.02, riflesso: 0.5,
  luccichio: 0.9, lucido: 60 };
const S_ = SUPERFICIE_ACQUA, FL_ = FLUSSO_FIUMI, f_ = (v) => v.toFixed(4);
// Direzioni delle sei onde (unitarie, angoli irregolari) e pesi.
const DIR_ONDE = [[0.8, 0.6], [-0.45, 0.89], [0.96, -0.28], [-0.74, -0.67], [0.21, 0.98], [0.53, -0.85]];
const PESI_ONDE = [1, 0.8, 0.65, 0.5, 0.35, 0.45];
const ACQUA_VERT = `#include <common>
varying vec3 vPosAcqua;
#ifdef ACQUA_TRASPARENTE
attribute vec2 flusso;
varying vec2 vFlusso;
#endif`;
const ACQUA_FRAG_PARS = `#include <common>
uniform float uTempoAcqua;
uniform vec2 uOrigineAcqua;
varying vec3 vPosAcqua;
#ifdef ACQUA_TRASPARENTE
varying vec2 vFlusso;
#endif`;
const ACQUA_NORMALE = `#include <normal_fragment_begin>
{
  vec2 pA = vPosAcqua.xz + uOrigineAcqua;
  float tA = uTempoAcqua;
  // coordinate piegate da un'ondulazione lenta: le creste non restano dritte
  pA += ${f_(S_.piega)} * vec2(sin(pA.y * 0.019 + tA * 0.05), sin(pA.x * 0.023 - tA * 0.04));
  vec2 gA = vec2(0.0);
${DIR_ONDE.map(([x, z], i) => `  { vec2 d = vec2(${f_(x)}, ${f_(z)}); gA += d * (${f_(PESI_ONDE[i])} * cos(dot(d, pA) * ${f_(S_.scale[i])} + tA * ${f_(S_.velocita[i])})); }`).join('\n')}
  // a chiazze: tratti calmi e tratti increspati; da lontano si spengono (niente bande regolari)
  float mA = 0.35 + 0.65 * smoothstep(-0.6, 0.8, sin(pA.x / ${f_(S_.chiazze)} + 1.7 * sin(pA.y / ${f_(S_.chiazze * 1.37)} + tA * 0.03)) * cos(pA.y / ${f_(S_.chiazze * 0.83)} - tA * 0.02));
  float lA = 1.0 / (1.0 + length(vViewPosition) / ${f_(S_.lontano)});
  gA *= ${f_(S_.onde)} * mA * lA;
#ifdef ACQUA_TRASPARENTE
  // Corrente (fiumi): increspature allungate di traverso che scorrono verso valle (vFlusso: direzione × velocità).
  {
    float vF = length(vFlusso);
    if (vF > 0.001) {
      vec2 fd = vFlusso / vF, fp = vec2(-fd.y, fd.x);
      float u = dot(pA, fd), v = dot(pA, fp), s = tA * ${f_(FL_.velocita)} * vF;
      vec2 gF = fd * (cos(u * 1.3 - s * 1.3 + 2.0 * sin(v * 0.45)) + 0.55 * cos(u * 2.7 - s * 2.7 + v * 0.9))
              + fp * 0.35 * sin(v * 1.1 + u * 0.5 - s * 0.6);
      gA += gF * ${f_(FL_.ampiezza)} * lA;
    }
  }
#endif
  normal = normalize(normal - (viewMatrix * vec4(gA.x, 0.0, gA.y, 0.0)).xyz);
}`;
const ACQUA_RIFLESSO = `{
  // Riflesso del cielo (Fresnel, verso la nebbia smorzata e con un tetto: all'alba la nebbia è chiarissima e l'acqua sembrava
  // neve) e luccichii del sole sulle increspature (speculare stretto sulla luce direzionale). Tutta l'acqua (FLUSSO_FIUMI).
  vec3 vV = normalize(vViewPosition);
  float fR = pow(1.0 - clamp(abs(dot(normal, vV)), 0.0, 1.0), ${f_(FL_.potenza)});
#ifdef USE_FOG
  vec3 cielo = min(fogColor * ${f_(FL_.cielo)}, vec3(${f_(FL_.tetto)}));
#else
  vec3 cielo = vec3(0.55, 0.62, 0.66);
#endif
  outgoingLight = mix(outgoingLight, cielo, ${f_(FL_.riflessoMin)} + fR * ${f_(FL_.riflesso)});
#if NUM_DIR_LIGHTS > 0
  vec3 rS = reflect(-directionalLights[0].direction, normal);
  outgoingLight += directionalLights[0].color * ${f_(FL_.luccichio)} * pow(max(dot(rS, vV), 0.0), ${f_(FL_.lucido)});
#endif
}
#include <opaque_fragment>
#ifdef ACQUA_TRASPARENTE
{
  // Trasparenza dei fiumi (alfa per vertice guardando dritto in giù, FIUME_SCENA.alfa); di taglio torna piena (Fresnel).
  gl_FragColor.a = mix(gl_FragColor.a, 1.0, pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0));
}
#endif`;
function shaderAcqua(sh) {
  Object.assign(sh.uniforms, UNIFORMI_ACQUA);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', ACQUA_VERT)
    .replace('#include <project_vertex>', '#include <project_vertex>\n  vPosAcqua = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', ACQUA_FRAG_PARS)
    .replace('#include <normal_fragment_begin>', ACQUA_NORMALE)
    .replace('#include <opaque_fragment>', ACQUA_RIFLESSO);
}

/**
 * Materiale dell'acqua (fiumi, laghi, mare): a due facce (il verso del nastro dipende dalla direzione del fiume), opaco.
 * `bordi`: alfa per vertice (bordi sfumati dei fiumi nel blocco) e polygonOffset; solo lì l'acqua è trasparente.
 */
export function materialeAcqua(colore, bordi = false) {
  const mat = new THREE.MeshLambertMaterial({ color: colore, side: THREE.DoubleSide });
  if (bordi) Object.assign(mat, { transparent: true, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    defines: { ACQUA_TRASPARENTE: '' } });
  mat.onBeforeCompile = shaderAcqua;
  mat.customProgramCacheKey = () => (bordi ? 'acqua-fiume' : 'acqua');
  return mat;
}

/**
 * @param {{ fiume: Float32Array, lago: Float32Array, tracciati: Float32Array[] }} acqua  da generaScena
 * @param {object} meta  metadati del blocco (cols, rows, cellSize)
 * @param {string} colore
 * @param {{x:number, z:number}} [centro]  centro del blocco in coordinate del mondo (per il rumore delle strade)
 * @returns {THREE.Group|null}
 */
export function creaAcqueScena(acqua, meta, colore, centro, coloreStrada = null) {
  const gruppo = new THREE.Group();
  gruppo.name = 'acque-scena';
  const mat = materialeAcqua(colore);

  const F = FIUME_SCENA, alt = acqua.altezza;
  const matFiume = alt ? materialeAcqua(F.tinta, true) : mat;
  const quota = alt ? (x, z, pelo) => Math.max(pelo + SOPRA_PELO, alt(x, z) + F.sopraTerreno) : null;
  for (const t of acqua.tracciati) gruppo.add(alt ? creaNastro(t, matFiume, F.passo, quota, F.sezione, { ...F, terreno: alt, origine: centro, scorre: true }) : creaNastro(t, mat));
  if (alt) { const sp = creaSpruzzi(acqua.tracciati); if (sp) gruppo.add(sp); }
  if (alt && acqua.sorgenti?.length) gruppo.add(creaRocceSorgenti(acqua.sorgenti, alt, centro));

  // Lanche (meandri abbandonati, js/mondo/scena.js): nastri d'acqua ferma come i fiumi, con i bordi sfumati.
  for (const t of acqua.lanche ?? []) gruppo.add(alt ? creaNastro(t, matFiume, F.passo, quota, F.sezione, { ...F, torrente: null, terreno: alt, origine: centro }) : creaNastro(t, mat));

  // Laghi in quota.
  const { cols, rows, cellSize } = meta, half = (cols - 1) * cellSize / 2;
  const pos = [], PL = acqua.passoLaghi ?? PASSO_LAGHI;      // modalità reale: una cella (js/mondo/scena.js)
  for (let r = 0; r + PL < rows; r += PL) {
    for (let c = 0; c + PL < cols; c += PL) {
      let livello = NaN;
      for (const [dr, dc] of [[0, 0], [0, PL], [PL, 0], [PL, PL]]) {
        const v = acqua.lago[(r + dr) * cols + c + dc];
        if (!Number.isNaN(v)) { livello = v; break; }
      }
      if (Number.isNaN(livello)) continue;
      const x0 = -half + c * cellSize, x1 = x0 + PL * cellSize;
      const z0 = -half + r * cellSize, z1 = z0 + PL * cellSize;
      pos.push(x0, livello, z0, x0, livello, z1, x1, livello, z0, x1, livello, z0, x0, livello, z1, x1, livello, z1);
    }
  }
  if (pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'laghi';
    gruppo.add(mesh);
  }
  // Paludi (chiazze d'acqua bassa): quadrati di 2 × 2 celle (~15,6 m) al livello della palude dove tutti i vertici sono di
  // palude e lontani dalle strade; il micro-rilievo del fondo (js/mondo/scena.js, CHIAZZE) spunta qua e là e fa le chiazze.
  if (acqua.palude) {
    const pp = [], P = 2;
    for (let r = 0; r + P < rows; r += P) {
      for (let c = 0; c + P < cols; c += P) {
        let livello = Infinity, ok = true;
        for (let dr = 0; dr <= P && ok; dr++) for (let dc = 0; dc <= P; dc++) {
          const v = acqua.palude[(r + dr) * cols + c + dc];
          if (Number.isNaN(v)) { ok = false; break; }
          if (v < livello) livello = v;
        }
        if (ok) {
          const x0 = -half + c * cellSize, x1 = x0 + P * cellSize, z0 = -half + r * cellSize, z1 = z0 + P * cellSize, y = livello + SOPRA_PELO;
          pp.push(x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z0, x0, y, z1, x1, y, z1);
          continue;
        }
        // Margine (segnalato dall'utente: contorno a gradini rettilinei con angoli retti): le celle di 7,8 m con almeno un
        // vertice di palude, piane al pelo (il più basso dei vertici di palude): la riva è dove il terreno sale sopra lo
        // specchio. Prima i vertici asciutti scendevano sotto il terreno e facevano scarpate d'acqua inclinate, visibili dove il
        // terreno era più basso (segnalato dall'utente: «terra azzurra» a gradoni al margine).
        for (let sr = 0; sr < P; sr++) for (let sc = 0; sc < P; sc++) {
          const rr = r + sr, cc = c + sc, V = [acqua.palude[rr * cols + cc], acqua.palude[rr * cols + cc + 1], acqua.palude[(rr + 1) * cols + cc], acqua.palude[(rr + 1) * cols + cc + 1]];
          let lv = Infinity;
          for (const v of V) if (!Number.isNaN(v) && v < lv) lv = v;
          if (lv === Infinity) continue;
          // Una cella con un solo vertice di palude e il terreno sotto il pelo agli altri tre resterebbe un quadrato d'acqua
          // sospeso a filo: la si salta (l'acqua finisce sulla cella prima).
          if (alt) {
            let sotto = 0, wet = 0;
            const xs = [-half + cc * cellSize, -half + (cc + 1) * cellSize], zs = [-half + rr * cellSize, -half + (rr + 1) * cellSize];
            for (let q = 0; q < 4; q++) { if (!Number.isNaN(V[q])) { wet++; continue; } if (alt(xs[q & 1], zs[q >> 1]) < lv - 0.05) sotto++; }
            if (wet === 1 && sotto === 3) continue;
          }
          const x0 = -half + cc * cellSize, x1 = x0 + cellSize, z0 = -half + rr * cellSize, z1 = z0 + cellSize, y = lv + SOPRA_PELO;
          pp.push(x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z0, x0, y, z1, x1, y, z1);
        }
      }
    }
    if (pp.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'paludi';
      gruppo.add(mesh);
    }
  }
  // Strade (js/mondo/strade.js): nastro della carreggiata sul terreno disegnato.
  if (acqua.strade?.length && acqua.altezza) {
    const ms = materialeStrada(centro);
    acqua.strade.forEach((t, n) => gruppo.add(creaNastroStrada(t, ms, acqua.altezza, acqua.quoteStrade?.[n], coloreStrada, acqua.capiStrade?.[n])));
  }
  return gruppo.children.length ? gruppo : null;
}

// ─── Strade ────────────────────────────────────────────────────────────────
// Il colore del terreno per vertice (7,8 m) non disegna bene una carreggiata di 1–4,5 m (curve e incroci a
// cunei, segnalato dall'utente): la strada è un nastro suo, largo esatto, appoggiato sul terreno disegnato.
const STRADA = {
  colore: '#a89272', solchi: 0.85, centro: '#7f8a4c',
  sezione: [-1, -0.45, 0, 0.45, 1],            // vertici attraverso la carreggiata (× semilarghezza)
  // Strada piatta in larghezza, appena sopra il terreno disegnato. Prima il centro stava a +0,25 e i bordi a +0,08 (con
  // la profondità logaritmica il polygonOffset non valeva): la sezione bombata, con le normali calcolate da lei, faceva
  // sembrare le strade «tubi lungo il pendio» (segnalazione dell'utente). Con la profondità invertita il polygonOffset
  // vale e basta poco.
  sopra: [0.12, 0.12, 0.12, 0.12, 0.12],       // m sopra il terreno disegnato per ciascun vertice della sezione
  scarto: 0.15,                                // m: quanto la quota della strada può staccarsi dal terreno disegnato
  margine: 0.05,                               // m: luce minima tra la strada e il terreno che le sta sotto (sollevaSuTerreno)
  // Soglia di una porta: negli ultimi `raccordo` m il nastro scende a `sopra` m sul terreno, la quota del selciato.
  soglia: { raccordo: 5, sopra: 0.015 },
  // Bordo e superficie (shader, docs/GRAFICA_3D.md): il bordo si mangia fino al 22% della semilarghezza con un rumore
  // del mondo e sfuma nell'erba calpestata; chiazze di tono (2–6 m) e ghiaia scura entro 30 m dalla camera.
  erbaPestata: '#80804e', mangiaBordo: 0.22, periodo: 8192,
  // Testate tonde agli estremi veri dei tratti (incroci, innesti): spicchi del mezzo cerchio.
  testata: { spicchi: 6 },
  // Bordino polveroso: larghezza media (× semilarghezza) e quanto scurisce al massimo.
  bordino: { largo: 0.16, scuro: 0.38 },
};

/**
 * Materiale della strada. `centro`: coordinate del mondo dell'origine del blocco, per un rumore che non cambia tra
 * un blocco e l'altro (stesso periodo di 8192 m del suolo).
 */
function materialeStrada(centro = { x: 0, z: 0 }) {
  // polygonOffset: il nastro vince sul terreno senza alzarlo (niente strada sospesa vista di taglio).
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
  const P = STRADA.periodo;
  const uniformi = {
    uOrigineStrada: { value: new THREE.Vector2(((centro.x % P) + P) % P, ((centro.z % P) + P) % P) },
    uErbaPestata: { value: new THREE.Color(STRADA.erbaPestata) },
    uMangiaBordo: { value: STRADA.mangiaBordo },
    uBordino: { value: new THREE.Vector2(STRADA.bordino.largo, STRADA.bordino.scuro) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniformi);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aTrasversale;
attribute float aPaese;
uniform vec2 uOrigineStrada;
varying float vTrasversale;
varying float vPaese;
varying vec2 vPosStrada;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  vTrasversale = aTrasversale;
  vPaese = aPaese;
  vPosStrada = (modelMatrix * vec4(transformed, 1.0)).xz + uOrigineStrada;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uErbaPestata;
uniform float uMangiaBordo;
uniform vec2 uBordino;
varying float vTrasversale;
varying float vPaese;
varying vec2 vPosStrada;
float hashStrada(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float rumoreStrada(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashStrada(i), hashStrada(i + vec2(1.0, 0.0)), u.x),
             mix(hashStrada(i + vec2(0.0, 1.0)), hashStrada(i + vec2(1.0)), u.x), u.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec2 p = vPosStrada;
    float dist = length(vViewPosition);
    float t = abs(vTrasversale);
    // Bordo frastagliato: fino a uMangiaBordo della semilarghezza si lascia vedere il terreno sotto.
    float r = rumoreStrada(p / 0.6) * 0.55 + rumoreStrada(p / 2.1) * 0.45;
    float bordo = 1.0 - uMangiaBordo * r;
    if (t > bordo) discard;
    // Entrando in un paese la strada si sfrangia e lascia il posto al suo suolo (ritagliaStradeNeiPaesi).
    if (vPaese > 0.0 && vPaese * 1.2 > rumoreStrada(p / 0.7) * 0.6 + rumoreStrada(p / 1.9) * 0.4 + 0.1) discard;
    // Verso il bordo la terra battuta lascia il posto all'erba calpestata.
    diffuseColor.rgb = mix(diffuseColor.rgb, uErbaPestata * (0.8 + 0.4 * r), smoothstep(bordo - 0.3, bordo, t) * 0.75);
    // Bordino polveroso scuro e irregolare (richiesta dell'utente: la strada si legge anche sul prato dello stesso
    // colore): una fascia sottile poco dentro il bordo, larga e intensa a tratti (rumore su ~1,5 m), più scura del suolo.
    float rb = rumoreStrada(p / 1.5);
    float fascia = smoothstep(bordo - uBordino.x * (0.6 + 0.8 * rb), bordo - 0.02, t);
    diffuseColor.rgb *= 1.0 - uBordino.y * fascia * (0.55 + 0.45 * rumoreStrada(p / 0.45));
    // Chiazze di tono e ghiaia scura (solo vicino: lontano sfarfallerebbe).
    diffuseColor.rgb *= 0.86 + 0.28 * rumoreStrada(p / 4.0);
    // Sassolini tondi: un punto a caso per cella di 25 cm, presente in circa metà delle celle, raggio variabile.
    vec2 q = p / 0.25, ci = floor(q);
    vec2 centroSasso = vec2(hashStrada(ci), hashStrada(ci + 7.1)) * 0.6 + 0.2;
    float raggio = 0.05 + 0.07 * hashStrada(ci + 1.7);
    float sasso = step(0.5, hashStrada(ci + 3.3)) * (1.0 - smoothstep(raggio * 0.6, raggio, length(fract(q) - centroSasso)));
    diffuseColor.rgb *= 1.0 - 0.28 * sasso * (1.0 - smoothstep(20.0, 30.0, dist));
  }`);
  };
  mat.customProgramCacheKey = () => 'strada-3';
  return mat;
}

/**
 * Il terreno disegnato è a triangoli di 7,8 m, il nastro ha un punto ogni ~2 m: dove il pendio piega tra due punti del
 * nastro (spigoli dei triangoli, bordo della scarpata) il terreno spuntava sopra la strada a cunei diagonali, che
 * comparivano e sparivano muovendo la camera (segnalazione dell'utente). Per ogni quadrilatero del nastro si campiona il
 * terreno su una griglia 4×4 e, dove supera la strada, si alzano i quattro vertici quanto basta (+ STRADA.margine).
 */
function sollevaSuTerreno(pos, m, k, altezza, margine = STRADA.margine, margini = null) {
  const alza = new Float32Array(m * k);
  for (let i = 0; i < m - 1; i++) {
    const mi = margini ? Math.min(margini[i], margini[i + 1]) : margine;   // luce più bassa verso la soglia di una porta
    for (let j = 0; j < k - 1; j++) {
      const v = [i * k + j, i * k + j + 1, (i + 1) * k + j, (i + 1) * k + j + 1];
      let serve = 0;
      for (let a = 0; a <= 3; a++) {
        for (let b = 0; b <= 3; b++) {
          const u = a / 3, w = b / 3, c = [(1 - u) * (1 - w), u * (1 - w), (1 - u) * w, u * w];
          let x = 0, y = 0, z = 0;
          for (let q = 0; q < 4; q++) { x += c[q] * pos[v[q] * 3]; y += c[q] * pos[v[q] * 3 + 1]; z += c[q] * pos[v[q] * 3 + 2]; }
          const d = altezza(x, z) + mi - y;
          if (d > serve) serve = d;
        }
      }
      if (serve > 0) for (const q of v) if (serve > alza[q]) alza[q] = serve;
    }
  }
  for (let n = 0; n < m * k; n++) pos[n * 3 + 1] += alza[n];
}

/**
 * Quota della carreggiata disegnata nel punto (null fuori dalle strade), dai triangoli dei nastri del gruppo: serve al
 * cavaliere per posare i piedi SULLA strada, che sta qualche centimetro sopra il terreno (prima i piedi ci affondavano).
 * Coordinate locali del blocco. Indice a griglia di 4 m.
 */
const RAMPA_BORDO = 0.4;               // tangente (~22°) della salita dal terreno alla carreggiata, sul bordo
export function suoloStrade(gruppo, terreno = null) {
  const CELLA = 4, celle = new Map(), tri = [], bordi = [];
  gruppo?.traverse((o) => {
    if (o.name !== 'strada' || !o.geometry?.index) return;
    const p = o.geometry.attributes.position.array, idx = o.geometry.index.array, bo = o.geometry.userData.bordo;
    for (let n = 0; n < idx.length; n += 3) {
      const t = [idx[n], idx[n + 1], idx[n + 2]].flatMap((v) => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]);
      const id = tri.push(t) - 1;
      bordi.push(bo ? [bo[idx[n]], bo[idx[n + 1]], bo[idx[n + 2]]] : null);
      const x0 = Math.floor(Math.min(t[0], t[3], t[6]) / CELLA), x1 = Math.floor(Math.max(t[0], t[3], t[6]) / CELLA);
      const z0 = Math.floor(Math.min(t[2], t[5], t[8]) / CELLA), z1 = Math.floor(Math.max(t[2], t[5], t[8]) / CELLA);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
        const k = cx * 100003 + cz;
        (celle.get(k) || celle.set(k, []).get(k)).push(id);
      }
    }
  });
  return {
    quotaSuolo(x, z) {
      const lista = celle.get(Math.floor(x / CELLA) * 100003 + Math.floor(z / CELLA));
      if (!lista) return null;
      for (const id of lista) {
        const t = tri[id];
        const det = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]);
        if (det === 0) continue;
        const l1 = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / det;
        const l2 = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / det;
        const l3 = 1 - l1 - l2;
        if (l1 >= -1e-6 && l2 >= -1e-6 && l3 >= -1e-6) {
          const h = l1 * t[1] + l2 * t[4] + l3 * t[7], b = bordi[id];
          if (!terreno || !b) return h;
          // Dal prato alla carreggiata niente scalino (segnalato dall'utente: il cavaliere non risaliva in strada):
          // vicino al bordo la superficie su cui si cammina sale dal terreno alla strada con pendenza RAMPA_BORDO.
          const tH = terreno(x, z), dB = l1 * b[0] + l2 * b[1] + l3 * b[2];
          return h > tH ? tH + Math.min(h - tH, dB * RAMPA_BORDO) : h;
        }
      }
      return null;
    },
  };
}

/**
 * La strada della rete FINISCE al limite del paese e RIPRENDE all'uscita (regola decisa con l'utente, 28/11: strada,
 * vie, piazza e terra battuta sovrapposte erano texture sconnesse). `coperto(x, z)` dà la copertura 0–1 del suolo dei
 * paesi (villaggi, ovili, mulini, eremi: js/3d/villaggio3d.js), letta al centro di ogni sezione del nastro. Dove vale 1
 * i triangoli si tolgono (né vista né piedi: suoloStrade si costruisce dopo); nel raccordo la sezione scende sul
 * terreno + 1 cm, come il suolo del paese, e lo shader la sfrangia (aPaese). Solo alla costruzione del blocco.
 * I borghi non servono: la strada si ferma alla rampa fuori dalla porta (misurato: nessun vertice dentro le mura).
 */
export function ritagliaStradeNeiPaesi(gruppo, coperto, altezza) {
  const k = STRADA.sezione.length;
  gruppo?.traverse((o) => {
    if (o.name !== 'strada' || !o.geometry?.index) return;
    const g = o.geometry, p = g.attributes.position.array, w = g.attributes.aPaese.array;
    const m = g.userData.sezioni ?? p.length / 3 / k;
    let tocca = false;
    for (let i = 0; i < m; i++) {
      const c = (i * k + (k >> 1)) * 3, q = coperto(p[c], p[c + 2]);
      if (q <= 0) continue;
      tocca = true;
      for (let j = 0; j < k; j++) {
        const v = i * k + j;
        w[v] = q;
        p[v * 3 + 1] += (altezza(p[v * 3], p[v * 3 + 2]) + 0.01 - p[v * 3 + 1]) * q;
      }
    }
    // Testate (dopo la griglia): ogni vertice per conto suo.
    for (let v = m * k; v < p.length / 3; v++) {
      const q = coperto(p[v * 3], p[v * 3 + 2]);
      if (q <= 0) continue;
      tocca = true; w[v] = q;
      p[v * 3 + 1] += (altezza(p[v * 3], p[v * 3 + 2]) + 0.01 - p[v * 3 + 1]) * q;
    }
    if (!tocca) return;
    const idx = g.index.array, resta = [];
    for (let n = 0; n < idx.length; n += 3) {
      if (w[idx[n]] >= 1 && w[idx[n + 1]] >= 1 && w[idx[n + 2]] >= 1) continue;
      resta.push(idx[n], idx[n + 1], idx[n + 2]);
    }
    g.setIndex(resta);
    g.attributes.position.needsUpdate = true;
    g.attributes.aPaese.needsUpdate = true;
    g.computeBoundingSphere();
    if (!resta.length) o.visible = false;
  });
}

/**
 * Nastro di una strada lungo [x, z, semilarghezza, …] (coordinate locali): 5 vertici per sezione (bordi, solchi delle
 * ruote, centro), ciascuno alla quota del terreno disegnato `altezza(x, z)` (o della strada, `quote[i]`, se data) più
 * STRADA.sopra.
 */
export function creaNastroStrada(t, mat, altezza, quote = null, coloreClima = null, capi = null) {
  const m = t.length / 3, S = STRADA.sezione, k = S.length;
  // Testate tonde agli incroci (STRADA.testata): `capi` = [inizio, fine], vero dove il tratto finisce davvero (incrocio,
  // innesto, meta), non al bordo del blocco né a un ponte. Vertici in più dopo la griglia delle sezioni. capi[2], capi[3]:
  // il pezzo comincia o finisce sulla soglia di una porta (STRADA.soglia).
  const N = STRADA.testata.spicchi, nCapi = capi ? (capi[0] ? 1 : 0) + (capi[1] ? 1 : 0) : 0, extra = nCapi * (N + 2);
  const nv = m * k + extra;
  const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), trasv = new Float32Array(nv);
  const base = new THREE.Color(STRADA.colore), erba = new THREE.Color(STRADA.centro), c = new THREE.Color();
  const _clima = new THREE.Color();
  // Soglia di una porta: negli ultimi STRADA.soglia.raccordo m il nastro scende alla quota del selciato del passaggio
  // (segnalato dall'utente: uscendo dalla porta un gradino di pochi cm fra il lastricato e la strada; il cavaliere
  // cammina sul nastro, 12 cm sopra il terreno, e il selciato sta a 1–2 cm).
  let peso = null, margini = null;
  if (capi && (capi[2] || capi[3]) && m > 1) {
    const lung = new Float32Array(m);
    for (let i = 1; i < m; i++) lung[i] = lung[i - 1] + Math.hypot(t[i * 3] - t[i * 3 - 3], t[i * 3 + 1] - t[i * 3 - 2]);
    const R = STRADA.soglia.raccordo, L = lung[m - 1];
    peso = new Float32Array(m).fill(1); margini = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      if (capi[2]) peso[i] = Math.min(peso[i], lung[i] / R);
      if (capi[3]) peso[i] = Math.min(peso[i], (L - lung[i]) / R);
      if (peso[i] > 1) peso[i] = 1;
      margini[i] = STRADA.soglia.sopra + (STRADA.margine - STRADA.soglia.sopra) * peso[i];
    }
  }
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1);
    let tx = t[b * 3] - t[a * 3], tz = t[b * 3 + 1] - t[a * 3 + 1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l; tz /= l;
    const x = t[i * 3], z = t[i * 3 + 1], w = t[i * 3 + 2];
    const variazione = 0.92 + 0.16 * (Math.sin(x * 0.37 + z * 0.23) * 0.5 + 0.5);
    for (let j = 0; j < k; j++) {
      const px = x - tz * w * S[j], pz = z + tx * w * S[j];
      // Con la quota della strada (generaScena: acqua.quoteStrade) il nastro è piano in larghezza, come la
      // carreggiata spianata; resta entro ±STRADA.scarto dal terreno disegnato (negli alvei la quota è quella del
      // futuro ponte o guado: niente nastro sospeso sull'acqua, niente nastro sepolto).
      const suolo = altezza(px, pz);
      const h = quote ? Math.min(Math.max(quote[i], suolo - STRADA.scarto), suolo + STRADA.scarto) : suolo;
      const y = h + STRADA.sopra[j];
      pos.set([px, peso ? suolo + STRADA.soglia.sopra + (y - suolo - STRADA.soglia.sopra) * peso[i] : y, pz], (i * k + j) * 3);
      trasv[i * k + j] = S[j];
      // Colore della terra battuta dal clima del luogo (terrain.js, coloreStrada): polvere nel secco, fango nell'umido.
      c.copy(coloreClima ? coloreClima(_clima, px, pz, h) : base);
      if (w > 1.2 && Math.abs(S[j]) === 0.45) c.multiplyScalar(STRADA.solchi);     // solchi delle ruote
      if (w > 1.2 && S[j] === 0) c.lerp(erba, 0.35);                               // erba al centro
      c.multiplyScalar(variazione);
      col.set([c.r, c.g, c.b], (i * k + j) * 3);
    }
  }
  sollevaSuTerreno(pos, m, k, altezza, STRADA.margine, margini);
  // Testate: mezzo cerchio di raggio la semilarghezza oltre l'ultima sezione, a ventaglio dal centro. Senza, due tratti
  // che si incontrano ad angolo finivano con un taglio dritto e lasciavano un cuneo di prato fra loro (segnalato
  // dall'utente; la minimappa no: disegna le linee con le giunzioni tonde). Il bordo della testata è bordo della
  // carreggiata (aTrasversale ±1): lo shader lo sfrangia come i lati.
  const ventagli = [];
  let v0 = m * k;
  if (nCapi) for (const fine of [false, true]) {
    if (!capi[fine ? 1 : 0] || m < 2) continue;
    const i = fine ? m - 1 : 0, i2 = fine ? m - 2 : 1;
    const x = t[i * 3], z = t[i * 3 + 1], w = t[i * 3 + 2];
    let ux = x - t[i2 * 3], uz = z - t[i2 * 3 + 1];
    const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;                 // verso fuori dal tratto
    const c = i * k + (k >> 1), hc = pos[c * 3 + 1];
    pos.set([x, hc, z], v0 * 3);
    col.set([col[c * 3], col[c * 3 + 1], col[c * 3 + 2]], v0 * 3);
    trasv[v0] = 0;
    for (let q = 0; q <= N; q++) {
      const a = -Math.PI / 2 + Math.PI * q / N, ca = Math.cos(a), sa = Math.sin(a);
      // da un lato all'altro passando davanti: direzione u ruotata di a
      const dx = ux * ca - uz * sa, dz = uz * ca + ux * sa, px = x + dx * w, pz = z + dz * w;
      const suolo = altezza(px, pz), hs = hc - STRADA.sopra[2];
      pos.set([px, Math.max(suolo + STRADA.margine, Math.min(hs, suolo + STRADA.scarto)) + STRADA.sopra[0], pz], (v0 + 1 + q) * 3);
      col.set([col[c * 3], col[c * 3 + 1], col[c * 3 + 2]], (v0 + 1 + q) * 3);
      trasv[v0 + 1 + q] = 1;
    }
    ventagli.push({ c0: v0, i });
    v0 += N + 2;
  }
  // Triangoli sempre rivolti verso l'alto (senso antiorario visto da sopra). Prima si giravano solo le normali, ma
  // il materiale a due facce, vedendo il retro dei triangoli, le rigirava di nuovo verso il basso: la strada era
  // illuminata da sotto e usciva quasi nera, «un nastro di stoffa» (segnalazione dell'utente).
  const indici = [];
  const giu = (a, b, c) => {
    const ux = pos[b * 3] - pos[a * 3], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    return uz * vx - ux * vz < 0;          // componente Y del prodotto vettoriale
  };
  for (let i = 0; i < m - 1; i++) {
    for (let j = 0; j < k - 1; j++) {
      const p = i * k + j, q = p + k;
      if (giu(p, q, p + 1)) indici.push(p, p + 1, q, p + 1, q + 1, q);
      else indici.push(p, q, p + 1, p + 1, q, q + 1);
    }
  }
  for (const { c0 } of ventagli) {
    for (let q = 0; q < N; q++) {
      const a = c0, b = c0 + 1 + q, c = c0 + 2 + q;
      if (giu(a, b, c)) indici.push(a, c, b); else indici.push(a, b, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aTrasversale', new THREE.BufferAttribute(trasv, 1));
  geo.setAttribute('aPaese', new THREE.BufferAttribute(new Float32Array(nv), 1));   // ritagliaStradeNeiPaesi
  geo.userData.sezioni = m;
  // Metri dal bordo della carreggiata per vertice (solo per suoloStrade, non va sulla scheda). Le testate: dal vertice
  // della sezione d'estremità (centro del ventaglio: tutta la semilarghezza; bordo: 0).
  geo.userData.bordo = Float32Array.from(trasv, (s, n) => (1 - Math.abs(s)) * t[Math.min(m - 1, Math.floor(n / k)) * 3 + 2]);
  for (const { c0, i } of ventagli) geo.userData.bordo[c0] = t[i * 3 + 2];
  geo.setIndex(indici);
  geo.computeVertexNormals();
  // Luce uniforme in larghezza: in ogni sezione la normale è la media della sezione (segue solo la salita o la discesa
  // lungo la strada), non la curvatura trasversale, che dava la luce di un cilindro.
  const nor = geo.attributes.normal;
  for (let i = 0; i < m; i++) {
    let nx = 0, ny = 0, nz = 0;
    for (let j = 0; j < k; j++) { const v = i * k + j; nx += nor.getX(v); ny += nor.getY(v); nz += nor.getZ(v); }
    const l = Math.hypot(nx, ny, nz) || 1;
    for (let j = 0; j < k; j++) nor.setXYZ(i * k + j, nx / l, ny / l, nz / l);
  }
  // Testate: la normale della sezione d'estremità.
  for (const { c0, i } of ventagli) {
    const ref = i * k + (k >> 1);
    for (let q = 0; q <= N + 1; q++) nor.setXYZ(c0 + q, nor.getX(ref), nor.getY(ref), nor.getZ(ref));
  }
  mat.side = THREE.FrontSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'strada';
  return mesh;
}

// ─── Ponti (strade, passo 4) ───────────────────────────────────────────────
// Dove una strada passa acqua più profonda del guado (js/mondo/strade.js, attraversamentiBlocco): pietra per le strade
// maestre e le luci oltre 20 m, legno per il resto (deciso con l'utente). Mesh da codice, una per ponte; ogni ponte è
// anche suolo (quotaSuolo, l'impalcato) e ostacolo (spingiFuori, i parapetti), come cortile e mura del castello.
const PONTE = {
  raccordo: 0.12,             // pendenza massima delle rampe di raccordo alle testate
  // Spalle alle testate [richiesta dell'utente, misurato su 8 ponti del seme 570549: scalini di 0,13–0,50 m a 1,3 m
  // dall'asse]. Vicino al fiume il generatore non spiana la strada, che arriva inclinata di traverso (fino a ~23°),
  // mentre l'impalcato è piano: in mezzo combaciano, ai lati resta lo scalino. La spalla parte dalla quota del ponte e
  // arriva, punto per punto, a quella del suolo (strada o terreno): lunga quanto serve per restare entro `pendenza`.
  spalla: { pendenza: 0.15, minima: 1.5, massima: 6, file: 5, passi: 6, gonna: 0.8, terra: '#857055' },
  pietra: { colore: '#9a9182', scuro: '#7d7568', parapetto: 0.85, spessoreParapetto: 0.45, margine: 0.6,
    arco: 14, pila: 1.8, spalla: 1.2, chiave: 0.8, schiena: 0.035, schienaMax: 1.2 },
  legno: { colore: '#7a5a3a', scuro: '#5a4128', parapetto: 1.0, margine: 0.35, cavalletto: 6.5, montante: 2 },
};

/** Unisce geometrie (con o senza indice) in una sola, con un colore per geometria. */
function unisci(parti) {
  const pos = [], nor = [], col = [];
  for (const { geo, colore } of parti) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.computeVertexNormals();
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(colore.r, colore.g, colore.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

/**
 * Ponti del blocco. `attraversamenti` da generaScena (acqua.attraversamenti), `altezza(x, z)` il terreno disegnato,
 * `quotaStrada(x, z)` (facoltativa) la carreggiata che arriva al ponte, o null fuori da essa.
 * Restituisce { gruppo, ponti: [{ object, solidi, quotaSuolo, spingiFuori }] }.
 */
export function creaPonti(attraversamenti, altezza, quotaStrada = null) {
  const gruppo = new THREE.Group();
  gruppo.name = 'ponti';
  const ponti = [];
  const matPietra = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const matLegno = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const at of attraversamenti || []) {
    if (!at.ponte) continue;
    const pietra = at.materiale === 'pietra', P = pietra ? PONTE.pietra : PONTE.legno;
    const dx = at.x1 - at.x0, dz = at.z1 - at.z0, L = Math.hypot(dx, dz);
    if (L < 2) continue;
    const ux = dx / L, uz = dz / L;                       // asse del ponte; v = (-uz, ux)
    const W = 2 * (at.semi + P.margine);                  // larghezza fuori tutto
    const schiena = pietra ? Math.min(P.schienaMax, P.schiena * L) : 0;
    const piano = (u) => at.quota + schiena * 4 * (u / L) * (1 - u / L);
    // Testate raccordate al terreno disegnato: ogni estremo parte alla quota del terreno lì (niente gradino né per l'occhio
    // né per i piedi) e raggiunge il piano con una rampa dolce (pendenza ≤ PONTE.raccordo) entro metà della luce.
    // Testate alla quota della carreggiata che arriva (rialzata sul terreno: partire dal terreno lasciava un gradino
    // di 30–50 cm tra strada e ponte, segnalato dall'utente), se più alta; altrimenti al terreno.
    // Media su tutta la larghezza: dove il terreno pende di traverso, un impalcato piatto alla quota dell'asse lasciava
    // su un lato uno scalino oltre i 40 cm (il gradino che il cavaliere sale da solo); così si divide tra i due lati.
    const suoloTestata = (x, z) => Math.max(altezza(x, z), quotaStrada?.(x, z) ?? -Infinity);
    const testata = (x, z) => {
      let s = 0;
      for (let k = -2; k <= 2; k++) { const v = k / 2 * (W / 2 - 0.3); s += suoloTestata(x - uz * v, z + ux * v); }
      return s / 5;
    };
    const hA = testata(at.x0, at.z0), hB = testata(at.x1, at.z1);
    const RA = Math.min(L / 2, Math.max(1, Math.abs(piano(0) - hA) / PONTE.raccordo));
    const RB = Math.min(L / 2, Math.max(1, Math.abs(piano(L) - hB) / PONTE.raccordo));
    const dolce = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
    const cima = (u) => piano(u) + (hA - piano(0)) * (1 - dolce(u / RA)) + (hB - piano(L)) * (1 - dolce((L - u) / RB));
    // Letto sotto il ponte (il più basso lungo l'asse) per pile e cavalletti.
    let letto = Infinity;
    for (let k = 0; k <= 20; k++) letto = Math.min(letto, altezza(at.x0 + ux * L * k / 20, at.z0 + uz * L * k / 20));
    const base = letto - 1.5;
    const c1 = new THREE.Color(P.colore), c2 = new THREE.Color(P.scuro);
    const parti = [];
    // Spalle (PONTE.spalla): in coordinate del ponte (u lungo l'asse, v a sinistra); `fuori` m oltre la testata.
    const SP = PONTE.spalla, mondo = (u, v) => [at.x0 + ux * u - uz * v, at.z0 + uz * u + ux * v];
    const suoloA = (u, v) => { const [x, z] = mondo(u, v); return suoloTestata(x, z); };
    // Lunghezza: la più corta (da `minima`, a passi di mezzo metro) che resta entro `pendenza` su tutta la larghezza.
    const lunghezzaSpalla = (u0, verso) => {
      for (let S = SP.minima; ; S += 0.5) {
        let d = 0;
        for (let k = -2; k <= 2; k++) { const v = k / 2 * W / 2; d = Math.max(d, Math.abs(cima(u0) - suoloA(u0 + verso * S, v))); }
        if (d / S <= SP.pendenza || S >= SP.massima) return S;
      }
    };
    const spalle = [{ u0: 0, verso: -1 }, { u0: L, verso: 1 }].map((e) => ({ ...e, S: lunghezzaSpalla(e.u0, e.verso) }));
    for (const e of spalle) e.capo = (v) => suoloA(e.u0 + e.verso * e.S, v);
    // Quota della spalla a `fuori` m oltre la testata: dal ponte al suolo del suo capo esterno, con un raccordo dolce. Il
    // suolo si legge solo al capo: in mezzo può avere scalini suoi (il nastro della strada che finisce prima del ponte,
    // misurato 0,25 m), e copiarli li riportava sulla spalla.
    const quotaSpalla = (e, fuori, v) => {
      const t = dolce(fuori / e.S);
      return cima(e.u0) * (1 - t) + e.capo(v) * t;
    };
    const colSpalla = pietra ? c2 : new THREE.Color(SP.terra);
    for (const e of spalle) {
      const pos = [], idx = [], nu = SP.passi, nv = SP.file;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const fuori = e.S * i / nu, v = (j / nv - 0.5) * W;
        pos.push(e.u0 + e.verso * fuori, quotaSpalla(e, fuori, v) + 0.02, v);
      }
      const id = (i, j) => i * (nv + 1) + j;
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1);
        // verso l'alto: (v+1) prima di (u+1) quando l'asse u va avanti, il contrario quando va indietro
        if (e.verso > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
      // Gonna ai due fianchi: scende sotto il terreno, così la spalla non sembra una lastra sospesa.
      const base = pos.length / 3;
      for (const j of [0, nv]) for (let i = 0; i <= nu; i++) {
        const k = id(i, j) * 3;
        pos.push(pos[k], pos[k + 1], pos[k + 2], pos[k], pos[k + 1] - SP.gonna, pos[k + 2]);
      }
      for (let f = 0; f < 2; f++) for (let i = 0; i < nu; i++) {
        const a = base + (f * (nu + 1) + i) * 2, b = a + 2;
        idx.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 1, b, b + 1, a + 1);     // le due facce
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      parti.push({ geo: g, colore: colSpalla });
    }
    if (pietra) {
      // Fianco con gli archi (piano u–y), estruso per tutta la larghezza.
      const forma = new THREE.Shape();
      const N = 24;
      forma.moveTo(0, base); forma.lineTo(L, base);
      for (let k = N; k >= 0; k--) forma.lineTo(L * k / N, cima(L * k / N));
      forma.lineTo(0, base);
      const luceArchi = L - 2 * P.spalla;
      const n = Math.max(1, Math.round(luceArchi / P.arco));
      const a = (luceArchi - (n - 1) * P.pila) / n;
      const imposta = Math.max(at.pelo + 0.2, letto + 0.3);
      for (let k = 0; k < n && a > 1; k++) {
        const u0 = P.spalla + k * (a + P.pila), u1 = u0 + a, m = (u0 + u1) / 2;
        const freccia = Math.max(0.5, Math.min(a / 2, cima(m) - P.chiave - imposta));
        const foro = new THREE.Path();
        foro.moveTo(u0, base + 0.05); foro.lineTo(u1, base + 0.05); foro.lineTo(u1, imposta);
        for (let q = 1; q < 12; q++) {
          const t = q / 12, u = u1 - (u1 - u0) * t, w = (u - m) / (a / 2);
          foro.lineTo(u, imposta + freccia * Math.sqrt(Math.max(0, 1 - w * w)));
        }
        foro.lineTo(u0, imposta); foro.lineTo(u0, base + 0.05);
        forma.holes.push(foro);
      }
      const fianco = new THREE.ExtrudeGeometry(forma, { depth: W, bevelEnabled: false, curveSegments: 1 });
      fianco.translate(0, 0, -W / 2);
      parti.push({ geo: fianco, colore: c1 });
      // Parapetti: seguono la schiena d'asino.
      for (const lato of [-1, 1]) {
        const f = new THREE.Shape();
        f.moveTo(0, cima(0));
        for (let k = 1; k <= N; k++) f.lineTo(L * k / N, cima(L * k / N));
        for (let k = N; k >= 0; k--) f.lineTo(L * k / N, cima(L * k / N) + P.parapetto);
        const g = new THREE.ExtrudeGeometry(f, { depth: P.spessoreParapetto, bevelEnabled: false, curveSegments: 1 });
        g.translate(0, 0, lato > 0 ? W / 2 - P.spessoreParapetto : -W / 2);
        parti.push({ geo: g, colore: c2 });
      }
    } else {
      const scatola = (lu, ly, lw, u, y, v, colore) => {
        const g = new THREE.BoxGeometry(lu, ly, lw); g.translate(u, y, v); parti.push({ geo: g, colore });
      };
      const N = 24;
      const lastra = (spessore, sotto, larghezza, v, colore) => {     // lastra che segue la cima (tavolato, travi, correnti)
        const f = new THREE.Shape();
        f.moveTo(0, cima(0) - sotto);
        for (let k = 1; k <= N; k++) f.lineTo(L * k / N, cima(L * k / N) - sotto);
        for (let k = N; k >= 0; k--) f.lineTo(L * k / N, cima(L * k / N) - sotto - spessore);
        const g = new THREE.ExtrudeGeometry(f, { depth: larghezza, bevelEnabled: false, curveSegments: 1 });
        g.translate(0, 0, v - larghezza / 2);
        parti.push({ geo: g, colore });
      };
      lastra(0.22, 0, W, 0, c1);                                                             // tavolato
      for (const s of [-1, 1]) lastra(0.4, 0.22, 0.3, s * (W / 2 - 0.3), c2);                // travi
      const nc = Math.max(1, Math.round(L / P.cavalletto));
      for (let k = 1; k < nc; k++) {                                                         // cavalletti nel letto
        const u = L * k / nc, alto = cima(u) - 0.6 - base;
        for (const s of [-1, 1]) scatola(0.28, alto, 0.28, u, base + alto / 2, s * (W / 2 - 0.3), c2);
        scatola(0.25, 0.25, W - 0.3, u, cima(u) - 0.75, 0, c2);
      }
      const nm = Math.max(2, Math.round(L / P.montante));
      for (const s of [-1, 1]) {                                                              // parapetti
        for (let k = 0; k <= nm; k++) scatola(0.14, P.parapetto, 0.14, L * k / nm, cima(L * k / nm) + P.parapetto / 2, s * (W / 2 - 0.1), c2);
        lastra(0.12, -P.parapetto, 0.12, s * (W / 2 - 0.1), c1);                               // corrimano
        lastra(0.1, -P.parapetto * 0.5, 0.1, s * (W / 2 - 0.1), c1);
      }
    }
    const geo = unisci(parti);
    // Dal piano (u, y, v) al blocco: u lungo l'asse, v a sinistra.
    const m = new THREE.Matrix4().set(ux, 0, -uz, at.x0, 0, 1, 0, 0, uz, 0, ux, at.z0, 0, 0, 0, 1);
    geo.applyMatrix4(m);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, pietra ? matPietra : matLegno);
    mesh.name = 'ponte';
    gruppo.add(mesh);
    const locale = (x, z) => [(x - at.x0) * ux + (z - at.z0) * uz, -(x - at.x0) * uz + (z - at.z0) * ux];
    const dentro = W / 2 - (pietra ? P.spessoreParapetto : 0.2);   // carreggiata utile tra i parapetti
    ponti.push({
      object: mesh, solidi: [mesh], materiale: at.materiale, luce: L,
      asse: { x0: at.x0, z0: at.z0, x1: at.x1, z1: at.z1 },   // testate (per le prove dalla console)
      quotaSuolo(x, z) {
        const [u, v] = locale(x, z);
        if (Math.abs(v) > W / 2) return null;
        if (u >= 0 && u <= L) return cima(u);
        const e = u < 0 ? spalle[0] : spalle[1], fuori = u < 0 ? -u : u - L;
        return fuori <= e.S ? quotaSpalla(e, fuori, v) : null;
      },
      spingiFuori(x, z, r) {
        const [u, v] = locale(x, z);
        if (u < 0.4 || u > L - 0.4) return null;         // alle testate si entra e si esce
        const a = Math.abs(v), s = Math.sign(v) || 1;
        if (a > W / 2 + r || a < dentro - r) return null;
        const nv = a < (dentro + W / 2) / 2 ? s * (dentro - r) : s * (W / 2 + r);
        return { x: at.x0 + ux * u - uz * nv, z: at.z0 + uz * u + ux * nv };
      },
      aggiornaLuci() {},
    });
  }
  // Guadi: una fila di pietre piatte accanto alla carreggiata, appena sopra il pelo (per chi va a piedi), tutte in una
  // sola InstancedMesh per blocco. La soglia di ghiaia sotto l'acqua la fa il terreno (spianaStrade).
  const pietre = [];
  for (const at of attraversamenti || []) {
    if (at.ponte) continue;
    const P = at.punti, n = P.length / 2;
    for (let k = 0; k < n - 1; k++) {
      const ax = P[k * 2], az = P[k * 2 + 1], bx = P[k * 2 + 2], bz = P[k * 2 + 3];
      const l = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / l, tz = (bz - az) / l;
      for (let d = 0; d < l; d += GUADO.passo) {
        const x = ax + tx * d, z = az + tz * d;
        if (altezza(x, z) > at.pelo - 0.05) continue;     // solo dove c'è acqua
        const caso = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, r = caso - Math.floor(caso);
        const o = at.semi + GUADO.discosto + 0.2 * (r - 0.5);
        pietre.push({ x: x - tz * o, z: z + tx * o, y: at.pelo + GUADO.sopra, r, a: Math.atan2(tz, tx) + r * 2 });
      }
    }
  }
  if (pietre.length) {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    geo.scale(GUADO.raggio, GUADO.alto, GUADO.raggio * 0.8);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: GUADO.colore, flatShading: true }), pietre.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), po = new THREE.Vector3();
    pietre.forEach((p, i) => {
      const k = 0.8 + 0.4 * p.r;
      m.compose(po.set(p.x, p.y, p.z), q.setFromEuler(e.set(0, p.a, 0)), sc.set(k, 1, k));
      mesh.setMatrixAt(i, m);
    });
    mesh.name = 'guadi';
    gruppo.add(mesh);
  }
  return { gruppo, ponti };
}

const GUADO = { passo: 0.95, discosto: 0.7, raggio: 0.38, alto: 0.22, sopra: 0.06, colore: '#8e877a' };
