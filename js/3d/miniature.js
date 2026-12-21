// Knight Dawn — Miniature: ritratti per mestiere e vignette dei lavori (richiesta dell'utente, 21/12/2026).
// Stile «pixel art a rilievo»: ogni scena è un bassorilievo dipinto a bassa risoluzione. Le forme hanno un'altezza per
// pixel (volumi), un colore proprio (stoffa, legno, pietra, pelle, metallo) e si illuminano con luci vere: una luce
// principale (il sole secondo l'ora, o la finestra), luci puntiformi (fuoco, candela), luce ambiente, occlusione nelle
// pieghe, ombre portate e un contorno selettivo d'inchiostro. Il risultato si mostra ingrandito senza smussare
// (image-rendering: pixelated). Geometria e colori si costruiscono una volta; cambiando l'ora si rifà solo la luce.
// Solo disegno: niente logica di gioco. Campioni per l'approvazione: ritratti dell'oste e del fabbro, vignette dei campi
// e della taverna; le altre famiglie e i mestieri dopo l'approvazione dello stile.

// ─── Rumore e colori ─────────────────────────────────────────────────────────────────────────────────────────────
function hash(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function rumore(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s = 0) => rumore(x, y, s) * 0.55 + rumore(x * 2.1, y * 2.1, s + 7) * 0.3 + rumore(x * 4.3, y * 4.3, s + 13) * 0.15;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lerp = (a, b, t) => a + (b - a) * t;
const mixc = (A, B, t) => [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Materiali: lucentezza (speculare), durezza del riflesso, quanto la luce ambiente li tocca.
const MAT = { opaco: { sp: 0.02, ex: 8 }, pelle: { sp: 0.14, ex: 14 }, metallo: { sp: 0.9, ex: 36 }, lucido: { sp: 0.35, ex: 24 },
  stoffa: { sp: 0.03, ex: 6 }, capelli: { sp: 0.22, ex: 18 }, cielo: { cielo: true, sp: 0, ex: 1 }, fuoco: { sp: 0, ex: 1 }, vetro: { cielo: true, sp: 0, ex: 1 } };
const MATI = Object.keys(MAT);

// ─── La tela a rilievo ───────────────────────────────────────────────────────────────────────────────────────────
// H: altezza (pixel), A: colore (0–1), M: materiale, ID: oggetto (per il contorno), E: luce propria (fuoco).
class Rilievo {
  constructor(w, h) {
    this.w = w; this.h = h; const n = w * h;
    this.H = new Float32Array(n); this.A = new Float32Array(n * 3); this.M = new Uint8Array(n); this.ID = new Uint16Array(n);
    this.E = new Float32Array(n * 3); this._id = 0;
    this._t = document.createElement('canvas'); this._t.width = w; this._t.height = h;
    this._c = this._t.getContext('2d', { willReadFrequently: true });
  }
  /** La maschera (0–1) di un tracciato disegnato con `fn(ctx)`. */
  maschera(fn) {
    const c = this._c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.w, this.h); c.fillStyle = '#fff'; c.strokeStyle = '#fff';
    c.beginPath();
    let traccia = false; const st = c.stroke; c.stroke = function () { traccia = true; st.call(this); };
    fn(c); if (!traccia) c.fill(); delete c.stroke;
    const d = c.getImageData(0, 0, this.w, this.h).data, m = new Float32Array(this.w * this.h);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255;
    return m;
  }
  /** Sfuma una maschera (due passate di media a finestra): il «cuscino» che dà volume alle forme piatte. */
  sfuma(m, r) {
    r = Math.round(r);
    if (r < 1) return m;
    const { w, h } = this, t = new Float32Array(m.length), o = new Float32Array(m.length);
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? o : m;
      for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * w + Math.min(w - 1, Math.max(0, x))];
        for (let x = 0; x < w; x++) { t[y * w + x] = s / (2 * r + 1); s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]; } }
      for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (let y = 0; y < h; y++) { o[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    }
    return o;
  }
  /**
   * Una forma: il tracciato `fn`, alta `alt` sopra `base` (o sopra ciò che c'è sotto, se `sopra`), arrotondata di `morbido`
   * pixel; `colore(x, y, u)` (u: 0 al bordo, 1 al colmo) o un colore fisso; `mat`; `rilievo(x, y)`: pieghe e trame in più.
   */
  forma(fn, { alt = 4, base = 0, sopra = false, morbido = 3, colore = '#888888', mat = 'opaco', rilievo = null, emette = null, soglia = 0.5, nuovo = true } = {}) {
    const m = this.maschera(fn), s = this.sfuma(m, morbido), id = nuovo ? ++this._id : this._id;
    const col = typeof colore === 'string' ? hex(colore) : colore, mi = MATI.indexOf(mat);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x;
      if (m[i] < soglia) continue;
      const u = clamp01((s[i] - 0.5) * 2);
      const prof = Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u)));          // profilo a cupola dal bordo al colmo
      const h0 = sopra ? this.H[i] : base;
      this.H[i] = h0 + alt * prof + (rilievo ? rilievo(x, y, u) : 0);
      const c = typeof col === 'function' ? col(x, y, u) : col;
      this.A[i * 3] = c[0]; this.A[i * 3 + 1] = c[1]; this.A[i * 3 + 2] = c[2];
      this.M[i] = mi; this.ID[i] = id;
      if (emette) { const e = typeof emette === 'function' ? emette(x, y, u) : emette; this.E[i * 3] = e[0]; this.E[i * 3 + 1] = e[1]; this.E[i * 3 + 2] = e[2]; }
      else { this.E[i * 3] = this.E[i * 3 + 1] = this.E[i * 3 + 2] = 0; }
    }
    return id;
  }
  /** Un ellissoide (teste, nasi, guance, mele): altezza vera, aggiunta (`modo` 'su') o tolta ('giu', orbite) o sostituita. */
  ellissoide(cx, cy, rx, ry, rz, { colore = null, mat = null, modo = 'su', base = null, nuovo = false, tinta = null } = {}) {
    const id = nuovo ? ++this._id : this._id, mi = mat ? MATI.indexOf(mat) : -1;
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(this.h - 1, Math.ceil(cy + ry)); y++)
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(this.w - 1, Math.ceil(cx + rx)); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, q = dx * dx + dy * dy;
        if (q > 1) continue;
        const i = y * this.w + x, z = rz * Math.sqrt(1 - q);
        if (modo === 'giu') this.H[i] -= z;
        else if (modo === 'max') this.H[i] = Math.max(this.H[i], (base ?? 0) + z);
        else if (modo === 'pieno') this.H[i] = (base ?? 0) + z;
        else this.H[i] += z * (1 - q * 0.0);
        if (colore) { const c = typeof colore === 'function' ? colore(x, y, 1 - q) : hex(colore); this.A[i * 3] = c[0]; this.A[i * 3 + 1] = c[1]; this.A[i * 3 + 2] = c[2]; }
        if (tinta) { const [c, f] = tinta; const t = f * (1 - q); for (let k = 0; k < 3; k++) this.A[i * 3 + k] = lerp(this.A[i * 3 + k], c[k], t); }
        if (mi >= 0) this.M[i] = mi;
        if (nuovo || modo === 'pieno') this.ID[i] = id;
      }
  }
  /** Colora a pennello (dettagli d'inchiostro, occhi, cuciture), senza toccare l'altezza; `alfa` 0–1. */
  pennello(fn, colore, { alfa = 1, linea = 0 } = {}) {
    const m = this.maschera((c) => { if (linea) { c.lineWidth = linea; c.lineCap = 'round'; c.lineJoin = 'round'; } fn(c); if (linea) c.stroke(); else c.fill(); });
    const col = hex(colore);
    for (let i = 0; i < m.length; i++) {
      const a = m[i] >= 0.45 ? alfa : 0;
      if (!a) continue;
      for (let k = 0; k < 3; k++) this.A[i * 3 + k] = lerp(this.A[i * 3 + k], col[k], a);
    }
  }
  /** Solleva o scava a pennello (rughe, solchi). */
  incidi(fn, dh, linea = 1) {
    const m = this.maschera((c) => { c.lineWidth = linea; c.lineCap = 'round'; fn(c); c.stroke(); });
    for (let i = 0; i < m.length; i++) if (m[i] > 0.3) this.H[i] += dh * m[i];
  }
  /**
   * La luce: { sole: { dir: [x, y, z], col, forza }, ambiente: col, cielo: (x, y) → col, punti: [{ x, y, z, col, forza, raggio }],
   *   ombre: true, contorno: true, retino: 0–1 }. Scrive i pixel nella tela `dest`.
   */
  illumina(dest, L) {
    const { w, h, H, A, M, E, ID } = this, ctx = dest.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
    if (!this._blur) {   // per l'occlusione: l'altezza media attorno (si calcola una volta)
      const mx = Math.max(1, ...H), n = new Float32Array(H.length);
      for (let i = 0; i < H.length; i++) n[i] = H[i] / mx;
      const b = this.sfuma(n, 4); this._blur = b.map((v) => v * mx);
    }
    const S = L.sole, sd = S ? norm(S.dir) : null;
    const amb = hex(L.ambiente);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, m = MAT[MATI[M[i]]];
      let r, g, b;
      if (m.cielo) {
        const c = L.cielo(x, y); r = c[0]; g = c[1]; b = c[2];
      } else {
        const hl = H[i], hx = (H[y * w + Math.min(w - 1, x + 1)] - H[y * w + Math.max(0, x - 1)]) * 0.5,
          hy = (H[Math.min(h - 1, y + 1) * w + x] - H[Math.max(0, y - 1) * w + x]) * 0.5;
        const n = norm([-hx, -hy, 1]);
        const ao = 1 - clamp01((this._blur[i] - hl) * 0.09);
        const al = [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
        let lr = amb[0] * ao, lg = amb[1] * ao, lb = amb[2] * ao, sr = 0, sg = 0, sb = 0;
        if (sd) {
          let ndl = n[0] * sd[0] + n[1] * sd[1] + n[2] * sd[2];
          if (ndl > 0 && L.ombre) ndl *= this.ombra(x, y, hl, sd);
          const c = S.col, f = S.forza * Math.max(0, ndl);
          lr += c[0] * f; lg += c[1] * f; lb += c[2] * f;
          if (ndl > 0) { const hv = norm([sd[0], sd[1], sd[2] + 1]), s = Math.pow(Math.max(0, n[0] * hv[0] + n[1] * hv[1] + n[2] * hv[2]), m.ex) * m.sp * S.forza;
            sr += c[0] * s; sg += c[1] * s; sb += c[2] * s; }
        }
        for (const P of L.punti ?? []) {
          const vx = P.x - x, vy = P.y - y, vz = P.z - hl, dist = Math.hypot(vx, vy, vz);
          const at = P.forza / (1 + (dist / P.raggio) * (dist / P.raggio));
          const ld = [vx / dist, vy / dist, vz / dist], ndl = Math.max(0, n[0] * ld[0] + n[1] * ld[1] + n[2] * ld[2]);
          lr += P.col[0] * at * ndl; lg += P.col[1] * at * ndl; lb += P.col[2] * at * ndl;
          const hv = norm([ld[0], ld[1], ld[2] + 1]), s = Math.pow(Math.max(0, n[0] * hv[0] + n[1] * hv[1] + n[2] * hv[2]), m.ex) * m.sp * at;
          sr += P.col[0] * s; sg += P.col[1] * s; sb += P.col[2] * s;
        }
        r = al[0] * lr + sr; g = al[1] * lg + sg; b = al[2] * lb + sb;
      }
      r += E[i * 3]; g += E[i * 3 + 1]; b += E[i * 3 + 2];
      // Contorno selettivo: dove un oggetto sta sopra un altro, il bordo si scurisce (il tratto del miniatore).
      if (L.contorno && !m.cielo) {
        const id = ID[i], hl = H[i];
        for (const j of [i - 1, i + 1, i - w, i + w]) {
          if (j < 0 || j >= ID.length || ID[j] === id) continue;
          if (hl > H[j] + 2.2) { r *= 0.55; g *= 0.5; b *= 0.5; break; }
        }
      }
      // Leggero retino ordinato e riduzione dei toni: il «pixel dipinto».
      const k = (BAYER[(y & 3) * 4 + (x & 3)] - 0.5) * (L.retino ?? 0.5) / 14;
      d[i * 4] = tono(r + k); d[i * 4 + 1] = tono(g + k); d[i * 4 + 2] = tono(b + k); d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  /** Ombra portata dal rilievo verso il sole (1 in luce, ~0.25 in ombra). */
  ombra(x, y, hl, sd) {
    const { w, h, H } = this, passi = 26, k = sd[2] / Math.hypot(sd[0], sd[1] || 1e-6);
    const dx = sd[0] / Math.hypot(sd[0], sd[1]), dy = sd[1] / Math.hypot(sd[0], sd[1]);
    for (let t = 1.5; t < passi; t += 1) {
      const px = Math.round(x + dx * t), py = Math.round(y + dy * t);
      if (px < 0 || py < 0 || px >= w || py >= h) break;
      if (H[py * w + px] > hl + t * k + 0.8) return 0.28;
    }
    return 1;
  }
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16);
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// Toni: la luce si comprime morbida in alto (niente bianchi bruciati) e si riduce a 40 livelli per canale.
const tono = (v) => { const t = v / (1 + v * 0.18) * 1.12; return Math.round(clamp01(Math.pow(clamp01(t), 1 / 1.05)) * 40) * 255 / 40; };

// ─── Trame dei materiali ─────────────────────────────────────────────────────────────────────────────────────────
const T = {
  tinta: (h, v = 0.06, s = 1) => { const c = hex(h); return (x, y) => { const n = (fbm(x * 0.35, y * 0.35, s) - 0.5) * v * 2; return [c[0] + n, c[1] + n, c[2] + n]; }; },
  stoffa: (h, s = 3) => { const c = hex(h); return (x, y) => { const n = (fbm(x * 0.5, y * 0.25, s) - 0.5) * 0.08 + ((x + y) % 2 ? 0.012 : -0.012); return [c[0] + n, c[1] + n, c[2] + n]; }; },
  legno: (h, s = 5, vert = true) => { const c = hex(h); return (x, y) => { const a = vert ? x : y, b = vert ? y : x;
    const v = Math.sin(a * 1.7 + fbm(a * 0.2, b * 0.05, s) * 6) * 0.5 + 0.5; const n = (v - 0.5) * 0.12 + (fbm(a * 0.6, b * 0.08, s + 1) - 0.5) * 0.1;
    return [c[0] + n, c[1] + n * 0.85, c[2] + n * 0.7]; }; },
  pietra: (h, s = 9) => { const c = hex(h); return (x, y) => { const n = (fbm(x * 0.3, y * 0.3, s) - 0.5) * 0.22 + (hash(x, y, s) - 0.5) * 0.05; return [c[0] + n, c[1] + n, c[2] + n * 0.95]; }; },
  capelli: (h, s = 11, ang = 0.3) => { const c = hex(h); return (x, y) => { const u = x * Math.cos(ang) + y * Math.sin(ang), v = -x * Math.sin(ang) + y * Math.cos(ang);
    const n = (rumore(u * 1.6, v * 0.15, s) - 0.5) * 0.26; return [c[0] + n, c[1] + n, c[2] + n]; }; },
  pelle: (h, s = 21) => { const c = hex(h); return (x, y) => { const n = (fbm(x * 0.4, y * 0.4, s) - 0.5) * 0.05; return [c[0] + n, c[1] + n * 0.9, c[2] + n * 0.8]; }; },
};
const fisso = (h) => hex(h);

// ─── Ritratti ────────────────────────────────────────────────────────────────────────────────────────────────────
const RW = 80, RH = 100;   // pixel veri del ritratto; a schermo ×2
/** Nicchia ad arco: fondo di stoffa a losanghe e cornice d'oro a rilievo. */
function nicchia(R, fondo, oro = '#c9a03a') {
  const arco = (c) => { c.moveTo(7, RH - 9); c.lineTo(7, 30); c.ellipse(RW / 2, 30, RW / 2 - 7, 22, 0, Math.PI, 0); c.lineTo(RW - 7, RH - 9); c.closePath(); };
  const f = hex(fondo), g = hex(oro);
  R.forma(arco, { alt: 1, base: 0, morbido: 1, mat: 'stoffa', colore: (x, y) => {
    const u = ((x + y) % 10 + 10) % 10, v = ((x - y) % 10 + 10) % 10, losanga = u === 0 || v === 0, punto = (x + y) % 10 === 5 && (x - y) % 10 === 5;
    const sc = 0.75 + 0.25 * (1 - y / RH);
    return losanga ? mixc(f, g, 0.45) : punto ? g : [f[0] * sc, f[1] * sc, f[2] * sc];
  } });
  return { arco, oro: g };
}
function corniceOro(R, arco) {
  // La cornice: un anello attorno all'arco, a rilievo, d'oro (metallo); e la mensola sotto.
  R.forma((c) => { arco(c); c.lineWidth = 6; c.stroke(); }, { alt: 7, base: 14, morbido: 2, mat: 'metallo', colore: T.tinta('#c9a03a', 0.05, 4), nuovo: true });
  R.forma((c) => c.rect(2, RH - 11, RW - 4, 9), { alt: 6, base: 14, morbido: 2, mat: 'metallo', colore: T.tinta('#b8902e', 0.05, 5), nuovo: true });
  R.incidi((c) => { c.moveTo(6, RH - 7); c.lineTo(RW - 6, RH - 7); }, -1.2, 1);
}
/** Occhio: orbita scavata, bianco, iride, palpebra superiore; `apertura` 0–1 (0,3 occhi che sorridono). */
function occhio(R, x, y, { iride = '#5a3a1e', apertura = 1, palpebra = '#7a4a30' } = {}) {
  R.ellissoide(x, y, 4.2, 3.4, 1.6, { modo: 'giu' });
  const a = Math.max(0.35, apertura);
  R.pennello((c) => c.ellipse(x, y + 0.3, 3, 1.6 * a, 0, 0, Math.PI * 2), '#e8dcc6');
  R.pennello((c) => c.ellipse(x + 0.3, y + 0.3, 1.4, 1.5 * a, 0, 0, Math.PI * 2), iride);
  R.pennello((c) => c.rect(x, y, 1, 1), '#120a06');
  R.pennello((c) => { c.moveTo(x - 3.4, y - 0.6 * a); c.quadraticCurveTo(x, y - 2.6 * a, x + 3.4, y - 0.6 * a); }, '#2a160c', { linea: 1.2 });
  R.pennello((c) => { c.moveTo(x - 3.2, y - 1.8); c.quadraticCurveTo(x, y - 3.4, x + 3.2, y - 1.8); }, palpebra, { linea: 1, alfa: 0.6 });
}

const RITRATTI = {
  // L'oste: grasso e bonario. Testa larga e calva lucida, guance piene e rosse, doppio mento, naso a patata, baffoni
  // grigi a manubrio, occhi stretti dal sorriso; tunica bruna, grembiule bianco con le cinghie, boccale di peltro con la
  // schiuma. Luce calda da sinistra (la sala), riflesso freddo della finestra a destra.
  oste(R) {
    const { arco } = nicchia(R, '#8a2416');
    const cx = 40;
    // Corpo: spalle larghe e cascanti, ventre; tunica di lana bruna con le pieghe
    R.forma((c) => { c.moveTo(3, RH); c.bezierCurveTo(3, 72, 12, 62, cx, 60); c.bezierCurveTo(68, 62, 77, 72, 77, RH); c.closePath(); },
      { alt: 16, base: 0, morbido: 7, mat: 'stoffa', colore: T.stoffa('#6a4024', 3), rilievo: (x, y) => Math.sin(x * 0.55 + y * 0.12) * 0.7, nuovo: true });
    // Grembiule bianco con la pettorina e le cinghie
    R.forma((c) => { c.moveTo(25, RH); c.lineTo(27, 72); c.quadraticCurveTo(cx, 69, 53, 72); c.lineTo(55, RH); c.closePath(); },
      { alt: 3, sopra: true, morbido: 2, mat: 'stoffa', colore: T.stoffa('#e2d6bc', 8), rilievo: (x, y) => Math.sin(x * 0.9) * 0.4, nuovo: true });
    for (const s of [-1, 1]) R.forma((c) => { c.moveTo(cx + s * 13, 72); c.lineTo(cx + s * 17, 61); c.lineTo(cx + s * 19, 62); c.lineTo(cx + s * 15, 73); c.closePath(); },
      { alt: 1.5, sopra: true, morbido: 1, mat: 'stoffa', colore: T.stoffa('#d6c8aa', 8) });
    // Collo corto e doppio mento
    R.ellissoide(cx, 60, 13, 5, 6, { modo: 'max', base: 16, colore: (x, y) => T.pelle('#a86a4a')(x, y), mat: 'pelle', nuovo: true });
    // Testa: larga, guance piene, mento rotondo
    R.ellissoide(cx, 41, 17, 20, 18, { modo: 'max', base: 16, colore: (x, y) => T.pelle('#d9a07a')(x, y), mat: 'pelle', nuovo: true });
    R.ellissoide(cx - 10, 50, 8, 7, 4, { tinta: [hex('#d8705a'), 0.35] });
    R.ellissoide(cx + 10, 50, 8, 7, 4, { tinta: [hex('#d8705a'), 0.35] });
    R.ellissoide(cx, 58, 9, 5, 3, {});
    // Calvizie lucida con la corona di capelli grigi dietro le orecchie, fino alla nuca
    for (const s of [-1, 1]) R.forma((c) => { c.moveTo(cx + s * 13, 30); c.quadraticCurveTo(cx + s * 19, 33, cx + s * 19, 44); c.quadraticCurveTo(cx + s * 18, 51, cx + s * 15, 52);
      c.quadraticCurveTo(cx + s * 16, 42, cx + s * 12, 33); c.closePath(); },
      { alt: 3, sopra: true, morbido: 1, mat: 'capelli', colore: T.capelli('#a29c92', 12, 1.3), nuovo: true });
    // Orecchie, sopra i capelli
    for (const s of [-1, 1]) { R.ellissoide(cx + s * 17, 43, 3, 5, 3, { modo: 'max', base: 30, colore: '#c98262', mat: 'pelle' }); R.ellissoide(cx + s * 17.4, 43, 1.2, 2.6, 1.2, { modo: 'giu' }); }
    R.ellissoide(cx - 5, 28, 6, 4, 0.5, { mat: 'lucido' });
    // Sopracciglia folte e grigie
    for (const s of [-1, 1]) R.forma((c) => { c.ellipse(cx + s * 7, 35.5, 5, 1.6, s * -0.15, 0, Math.PI * 2); },
      { alt: 1.2, sopra: true, morbido: 1, mat: 'capelli', colore: T.capelli('#8a847a', 14, 0.1), nuovo: true });
    // Occhi socchiusi dal sorriso
    occhio(R, cx - 7, 40, { apertura: 0.45, iride: '#4a6a7a' });
    occhio(R, cx + 7, 40, { apertura: 0.45, iride: '#4a6a7a' });
    R.pennello((c) => { c.moveTo(cx - 11, 43); c.quadraticCurveTo(cx - 7, 45, cx - 3, 43); c.moveTo(cx + 3, 43); c.quadraticCurveTo(cx + 7, 45, cx + 11, 43); }, '#9a5a3a', { linea: 1, alfa: 0.7 });
    // Naso a patata, rosso in punta
    R.ellissoide(cx, 45, 3.2, 6, 3.5, {});
    R.ellissoide(cx, 49, 4.6, 3.6, 4.5, { tinta: [hex('#d0604a'), 0.5] });
    for (const s of [-1, 1]) R.pennello((c) => c.rect(cx + s * 2 - 0.5, 50, 1, 1), '#5a2a1a');
    // Baffoni a manubrio
    R.forma((c) => { c.moveTo(cx, 51); c.bezierCurveTo(cx - 6, 50, cx - 13, 53, cx - 16, 50); c.bezierCurveTo(cx - 15, 55, cx - 7, 57, cx, 54);
      c.bezierCurveTo(cx + 7, 57, cx + 15, 55, cx + 16, 50); c.bezierCurveTo(cx + 13, 53, cx + 6, 50, cx, 51); },
      { alt: 2.5, sopra: true, morbido: 1, mat: 'capelli', colore: T.capelli('#b0aaa0', 15, 0.05), nuovo: true });
    // Bocca sorridente sotto i baffi
    R.pennello((c) => { c.moveTo(cx - 5, 56.5); c.quadraticCurveTo(cx, 59, cx + 5, 56.5); }, '#6a2418', { linea: 1.2 });
    // Il boccale di peltro con la schiuma, tenuto alto
    R.forma((c) => c.rect(55, 70, 13, 19), { alt: 9, base: 18, morbido: 2, mat: 'metallo', colore: T.tinta('#8a8a86', 0.05, 3), nuovo: true });
    R.forma((c) => { c.moveTo(68, 73); c.bezierCurveTo(75, 73, 75, 85, 68, 85); c.lineWidth = 2.4; c.stroke(); }, { alt: 4, base: 20, morbido: 1, mat: 'metallo', colore: '#7a7a76', nuovo: true });
    R.forma((c) => { c.ellipse(61.5, 70, 8, 4, 0, 0, Math.PI * 2); }, { alt: 4, base: 26, morbido: 2, mat: 'stoffa', colore: T.tinta('#f2ead6', 0.04, 6), nuovo: true });
    R.incidi((c) => { c.moveTo(55, 76); c.lineTo(68, 76); c.moveTo(55, 84); c.lineTo(68, 84); }, 0.8, 1);
    // La mano grassa che lo regge
    R.ellissoide(58, 86, 6, 5, 6, { modo: 'max', base: 20, colore: '#d09670', mat: 'pelle', nuovo: true });
    corniceOro(R, arco);
  },
  // Il fabbro: asciutto e segnato. Viso lungo, zigomi e mascella squadrata, arcate sopraccigliari pesanti, occhi
  // infossati e chiari, naso rotto, barba corta e ispida nera, capelli rasati, una cicatrice, fuliggine; spalle magre e
  // nodose, grembiule di cuoio con le borchie, martello sulla spalla. Luce fredda dall'alto a sinistra, il riverbero
  // arancio della forgia da destra in basso.
  fabbro(R) {
    const { arco } = nicchia(R, '#1e3a6a');
    const cx = 40;
    // Spalle e braccia nude, muscolose
    R.forma((c) => { c.moveTo(4, RH); c.bezierCurveTo(4, 72, 14, 63, cx - 8, 58); c.lineTo(cx + 8, 58); c.bezierCurveTo(66, 63, 76, 72, 76, RH); c.closePath(); },
      { alt: 14, base: 0, morbido: 6, mat: 'pelle', colore: T.pelle('#b07a56', 31), nuovo: true,
        rilievo: (x, y) => 1.6 * Math.exp(-((x - 22) ** 2 + (y - 80) ** 2) / 60) + 1.6 * Math.exp(-((x - 58) ** 2 + (y - 80) ** 2) / 60) });
    // Camicia senza maniche, grigia di cenere, e grembiule di cuoio con la pettorina
    R.forma((c) => { c.moveTo(20, RH); c.lineTo(23, 70); c.quadraticCurveTo(cx, 76, 57, 70); c.lineTo(60, RH); c.closePath(); },
      { alt: 2, sopra: true, morbido: 2, mat: 'stoffa', colore: T.stoffa('#6e6a62', 4), nuovo: true });
    R.forma((c) => { c.moveTo(26, RH); c.lineTo(28, 80); c.lineTo(52, 80); c.lineTo(54, RH); c.closePath(); },
      { alt: 3, sopra: true, morbido: 2, mat: 'lucido', colore: T.legno('#6a3e20', 6, false), nuovo: true });
    for (const [x, y] of [[30, 83], [50, 83], [30, 95], [50, 95]]) R.ellissoide(x, y, 1.4, 1.4, 1.2, { colore: '#c8b070', mat: 'metallo' });
    R.forma((c) => { c.moveTo(28, 80); c.lineTo(22, 71); c.lineTo(24, 70); c.lineTo(30, 79); c.moveTo(52, 80); c.lineTo(58, 71); c.lineTo(56, 70); c.lineTo(50, 79); },
      { alt: 1.5, sopra: true, morbido: 1, mat: 'lucido', colore: '#4a2a14' });
    // Collo forte
    R.forma((c) => { c.moveTo(cx - 9, 52); c.lineTo(cx + 9, 52); c.lineTo(cx + 13, 66); c.lineTo(cx - 13, 66); c.closePath(); }, { alt: 6, base: 16, morbido: 3, mat: 'pelle', colore: T.pelle('#b07852', 33), nuovo: true });
    // Testa: lunga, mascella squadrata
    R.ellissoide(cx, 38, 14, 19, 17, { modo: 'max', base: 15, colore: (x, y) => T.pelle('#c08a62', 35)(x, y), mat: 'pelle', nuovo: true });
    R.forma((c) => { c.moveTo(cx - 13, 42); c.lineTo(cx - 12, 54); c.quadraticCurveTo(cx - 6, 60, cx, 60); c.quadraticCurveTo(cx + 6, 60, cx + 12, 54); c.lineTo(cx + 13, 42); c.closePath(); },
      { alt: 4, sopra: true, morbido: 4, mat: 'pelle', colore: T.pelle('#b88058', 36) });
    // Zigomi alti, guance scavate
    for (const s of [-1, 1]) { R.ellissoide(cx + s * 9, 43, 4, 3, 2, {}); R.ellissoide(cx + s * 9, 50, 3.5, 4, 1.4, { modo: 'giu' }); }
    // Orecchie
    for (const s of [-1, 1]) R.ellissoide(cx + s * 14, 40, 3, 5, 4, { modo: 'max', base: 20, colore: '#a87050', mat: 'pelle' });
    // Capelli rasati scuri, attaccati al cranio
    R.forma((c) => { c.ellipse(cx, 30, 15, 13, 0, Math.PI * 1.02, Math.PI * 1.98); c.lineTo(cx + 14, 32); c.quadraticCurveTo(cx, 25, cx - 14, 32); c.closePath(); },
      { alt: 1, sopra: true, morbido: 1, mat: 'capelli', colore: T.capelli('#2a2420', 17, 1.4), nuovo: false });
    // Arcate sopraccigliari pesanti, sopracciglia nere dritte
    R.forma((c) => c.ellipse(cx, 33.5, 12, 2.6, 0, 0, Math.PI * 2), { alt: 2.2, sopra: true, morbido: 2, mat: 'pelle', colore: T.pelle('#b8825a', 37) });
    for (const s of [-1, 1]) R.pennello((c) => { c.moveTo(cx + s * 2, 33); c.lineTo(cx + s * 10, 32.5); }, '#1e1814', { linea: 1.6 });
    // Occhi infossati, chiari
    occhio(R, cx - 6, 37.5, { apertura: 0.7, iride: '#6a8a9a', palpebra: '#6a4430' });
    occhio(R, cx + 6, 37.5, { apertura: 0.7, iride: '#6a8a9a', palpebra: '#6a4430' });
    // Naso lungo e rotto (storto verso destra)
    R.forma((c) => { c.moveTo(cx - 1, 37); c.lineTo(cx + 2, 44); c.lineTo(cx + 3.5, 49); c.lineTo(cx - 2.5, 49); c.lineTo(cx - 1.5, 44); c.closePath(); },
      { alt: 4, sopra: true, morbido: 1.5, mat: 'pelle', colore: T.pelle('#c08860', 38) });
    R.ellissoide(cx + 0.5, 48, 3.2, 2.2, 1.6, {});
    R.pennello((c) => { c.rect(cx - 2, 49, 1, 1); c.rect(cx + 2, 49, 1, 1); }, '#3a1e12');
    // Barba corta e ispida, nera, sulla mascella e sul mento; bocca dura
    R.forma((c) => { c.moveTo(cx - 13, 44); c.lineTo(cx - 12, 54); c.quadraticCurveTo(cx - 6, 62, cx, 62); c.quadraticCurveTo(cx + 6, 62, cx + 12, 54); c.lineTo(cx + 13, 44);
      c.lineTo(cx + 9, 50); c.quadraticCurveTo(cx, 50, cx - 9, 50); c.closePath(); },
      { alt: 1.6, sopra: true, morbido: 1, mat: 'capelli', colore: (x, y) => { const k = hash(x, y, 41); return k > 0.55 ? hex('#16120e') : k > 0.2 ? hex('#2e2620') : hex('#5a3e2a'); }, nuovo: false });
    R.pennello((c) => { c.moveTo(cx - 4, 54); c.lineTo(cx + 4, 54); }, '#3a1a12', { linea: 1.2 });
    // Cicatrice sulla guancia sinistra e fuliggine
    R.incidi((c) => { c.moveTo(cx - 11, 39); c.lineTo(cx - 8, 47); }, -0.8, 1);
    R.pennello((c) => { c.moveTo(cx - 11, 39); c.lineTo(cx - 8, 47); }, '#d8a890', { linea: 1, alfa: 0.6 });
    R.pennello((c) => { c.ellipse(cx + 9, 45, 3, 2, 0.3, 0, Math.PI * 2); c.ellipse(cx - 4, 30, 3, 1, 0, 0, Math.PI * 2); }, '#2a2018', { alfa: 0.35 });
    // Il martello sulla spalla destra: manico di frassino, testa di ferro
    R.forma((c) => { c.moveTo(58, RH - 2); c.lineTo(66, 52); c.lineTo(69, 52.5); c.lineTo(61.5, RH - 2); c.closePath(); },
      { alt: 4, base: 22, morbido: 1, mat: 'opaco', colore: T.legno('#9a6a3a', 7), nuovo: true });
    R.forma((c) => { c.moveTo(58, 46); c.lineTo(76, 49); c.lineTo(75, 57); c.lineTo(57, 54); c.closePath(); },
      { alt: 7, base: 24, morbido: 2, mat: 'metallo', colore: T.tinta('#4a4a4c', 0.05, 8), nuovo: true });
    // La mano sul manico, nodosa
    R.ellissoide(62, 74, 5.5, 5, 6, { modo: 'max', base: 24, colore: '#a87250', mat: 'pelle', nuovo: true });
    corniceOro(R, arco);
  },
};
const LUCI_RITRATTO = {
  oste: { sole: { dir: [-0.55, -0.45, 0.7], col: hex('#ffe2b8'), forza: 1.05 }, ambiente: '#4a3a40', ombre: true, contorno: true, retino: 0.6,
    punti: [{ x: 92, y: 30, z: 40, col: hex('#9ab4e8'), forza: 0.45, raggio: 60 }] },
  fabbro: { sole: { dir: [-0.5, -0.65, 0.65], col: hex('#c8d4f0'), forza: 0.8 }, ambiente: '#30303c', ombre: true, contorno: true, retino: 0.6,
    punti: [{ x: 78, y: 96, z: 30, col: hex('#ff8a2a'), forza: 1.5, raggio: 46 }] },
};
const _ritratti = new Map();
/** Il ritratto di un mestiere come URL d'immagine (dipinto una volta e tenuto); null se il mestiere non ne ha (ancora). */
export function ritrattoMiniatura(ruolo) {
  if (!RITRATTI[ruolo]) return null;
  if (_ritratti.has(ruolo)) return _ritratti.get(ruolo);
  const R = new Rilievo(RW, RH);
  RITRATTI[ruolo](R);
  const t = document.createElement('canvas'); t.width = RW; t.height = RH;
  R.illumina(t, LUCI_RITRATTO[ruolo]);
  const url = t.toDataURL();
  _ritratti.set(ruolo, url);
  return url;
}
export const MISURE_RITRATTO = { w: RW, h: RH };

// ─── Vignette ────────────────────────────────────────────────────────────────────────────────────────────────────
const VW = 240, VH = 136;   // pixel veri della vignetta; a schermo ×2
// La luce dell'ora: [ora, cielo alto, cielo basso, sole (colore), forza del sole, ambiente]
const ORE = [
  [0, '#070c20', '#141c3c', '#6a7ab0', 0.0, '#1a2038'], [4.6, '#0c1430', '#2a2c50', '#7a86c0', 0.0, '#222844'],
  [6, '#4a4a7a', '#f0a070', '#ffb070', 0.55, '#5a4a5a'], [8, '#6a96d0', '#f2dcb0', '#ffe8c0', 0.95, '#7a8094'],
  [12, '#3e6eb0', '#bcd6f0', '#fff6e6', 1.15, '#8a94a8'], [16.5, '#4a7ab8', '#e6dcc0', '#ffe8c8', 1.0, '#84889a'],
  [18.6, '#6a3a50', '#f6a860', '#ff9a50', 0.75, '#6a4a50'], [20, '#2a2650', '#a05048', '#c87050', 0.2, '#3a3048'],
  [21.5, '#0a1028', '#20244a', '#7a86c0', 0.0, '#1c2038'], [24, '#070c20', '#141c3c', '#6a7ab0', 0.0, '#1a2038'],
];
export function luceDellOra(ora) {
  const o = ((ora % 24) + 24) % 24;
  let i = 0;
  while (i < ORE.length - 2 && ORE[i + 1][0] <= o) i++;
  const A = ORE[i], B = ORE[i + 1], t = (o - A[0]) / Math.max(1e-6, B[0] - A[0]);
  const m = (k) => { const a = hex(A[k]), b = hex(B[k]); return mixc(a, b, t); };
  const giorno = o >= 5.8 && o < 19.8, arco = giorno ? (o - 5.8) / 14 : (((o - 19.8) + 24) % 24) / 10;
  const notte = giorno ? Math.max(0, 1 - Math.min(o - 5.8, 19.8 - o) / 1.6) : 1;
  return { o, alto: m(1), basso: m(2), sole: m(3), forza: lerp(A[4], B[4], t), ambiente: m(5), giorno, arco, notte };
}
const toHex = (c) => '#' + c.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');
/** Cielo: gradiente, il sole (o la luna) col suo alone, le stelle di notte, nuvole a sbuffi lumeggiate dal sole. */
function cieloDi(L, sx, sy, altoCielo) {
  return (x, y) => {
    const t = clamp01(y / altoCielo);
    let c = mixc(L.alto, L.basso, t * t * 0.9 + t * 0.1);
    const d = Math.hypot(x - sx, y - sy);
    if (L.giorno) {
      c = mixc(c, mixc(L.sole, [1, 1, 1], 0.4), clamp01(1 - d / 34) * 0.55 * L.forza);
      if (d < 5) c = mixc(L.sole, [1, 0.98, 0.9], 0.7);
    } else {
      if (d < 4) c = d < 3.2 && Math.hypot(x - sx - 1.6, y - sy + 0.8) > 2.8 ? [0.92, 0.9, 0.82] : c;
      else if (hash(x, y, 3) > 0.993 && y < altoCielo * 0.8) c = [0.85, 0.85, 0.95];
      c = mixc(c, [0.5, 0.55, 0.8], clamp01(1 - d / 22) * 0.25);
    }
    // Nuvole: sbuffi di rumore, chiare dalla parte del sole
    const n = fbm(x * 0.045 + 3, y * 0.11, 51) * (1 - t * 0.9);
    if (n > 0.5) {
      const k = smooth(0.5, 0.62, n), lato = clamp01(0.5 + (fbm(x * 0.045 + 3 + (sx - x) * 0.002, y * 0.11 - 0.05, 51) - n) * 6);
      const nub = mixc(mixc(L.basso, [0.35, 0.36, 0.45], 0.5), mixc(L.sole, [1, 1, 1], 0.5), L.giorno ? 0.45 + lato * 0.5 : 0.2);
      c = mixc(c, nub, k * 0.85);
    }
    return c;
  };
}
/** Una persona in piccolo (alta circa `alt` pixel) a rilievo: testa, capelli, veste con le pieghe, braccia, mani. */
function figura(R, x, y, alt, { veste = '#2c4f8a', sotto = '#6a4a2a', capelli = '#4a2e18', pelle = '#c99872', posa = 'piedi', base = 10, cuffia = null } = {}) {
  const s = alt / 40;
  const P = (dx, dy) => [x + dx * s, y + dy * s];
  if (posa === 'chino') {
    // Chinato in avanti a mietere: schiena curva, una mano bassa con la falce, l'altra che stringe le spighe.
    R.forma((c) => { c.moveTo(...P(-6, 0)); c.lineTo(...P(-4, -16)); c.lineTo(...P(0, -16)); c.lineTo(...P(-1, 0)); c.closePath(); c.moveTo(...P(2, 0)); c.lineTo(...P(4, -16)); c.lineTo(...P(8, -15)); c.lineTo(...P(6, 0)); c.closePath(); },
      { alt: 3, base, morbido: 1, mat: 'stoffa', colore: T.stoffa(sotto, 5), nuovo: true });
    R.forma((c) => { c.moveTo(...P(-6, -14)); c.bezierCurveTo(...P(-8, -26), ...P(2, -34), ...P(14, -30)); c.lineTo(...P(16, -24)); c.bezierCurveTo(...P(8, -24), ...P(6, -16), ...P(9, -12)); c.closePath(); },
      { alt: 5, base, morbido: 2, mat: 'stoffa', colore: T.stoffa(veste, 6), rilievo: (px, py) => Math.sin((px + py) * 0.9) * 0.35, nuovo: true });
    R.forma((c) => { c.moveTo(...P(-6, -14)); c.lineTo(...P(10, -12)); c.lineTo(...P(9, -10)); c.lineTo(...P(-6, -11)); c.closePath(); }, { alt: 1, sopra: true, morbido: 1, mat: 'stoffa', colore: '#5a3a1a' });
    const [hx, hy] = P(17, -28);
    R.ellissoide(hx, hy, 4.4 * s, 4.8 * s, 4.5 * s, { modo: 'max', base: base + 4, colore: pelle, mat: 'pelle', nuovo: true });
    R.forma((c) => { c.ellipse(hx - 1 * s, hy - 2 * s, 5 * s, 3.6 * s, -0.4, 0, Math.PI * 2); }, { alt: 2, sopra: true, morbido: 1, mat: cuffia ? 'stoffa' : 'capelli', colore: cuffia ? T.stoffa(cuffia, 9) : T.capelli(capelli, 9), nuovo: false });
    // Braccio con la falce
    R.forma((c) => { c.moveTo(...P(10, -26)); c.lineTo(...P(20, -14)); c.lineTo(...P(18, -12)); c.lineTo(...P(8, -23)); c.closePath(); }, { alt: 2, sopra: true, morbido: 1, mat: 'stoffa', colore: T.stoffa(veste, 7) });
    R.ellissoide(...P(20, -13), 1.8 * s, 1.8 * s, 2 * s, { modo: 'max', base: base + 7, colore: pelle, mat: 'pelle', nuovo: true });
    R.forma((c) => { c.moveTo(...P(20, -13)); c.lineTo(...P(24, -4)); c.lineWidth = 1.4; c.stroke(); }, { alt: 1.5, base: base + 7, morbido: 0, mat: 'opaco', colore: '#7a5030', nuovo: true });
    R.forma((c) => { c.arc(...P(19, -2), 7 * s, -0.4, Math.PI * 0.6); c.lineWidth = 1.6; c.stroke(); }, { alt: 1.5, base: base + 7, morbido: 0, mat: 'metallo', colore: '#c8ccd0', nuovo: true });
    return;
  }
  if (posa === 'seduto') {
    // Seduto alla tavola, di tre quarti: busto, braccio verso la scodella, testa china sul cibo.
    R.forma((c) => { c.moveTo(...P(-7, 0)); c.lineTo(...P(-6, -10)); c.lineTo(...P(12, -10)); c.lineTo(...P(12, -6)); c.lineTo(...P(2, -6)); c.lineTo(...P(2, 0)); c.closePath(); },
      { alt: 3, base, morbido: 1, mat: 'stoffa', colore: T.stoffa(sotto, 5), nuovo: true });
    R.forma((c) => { c.moveTo(...P(-8, -9)); c.bezierCurveTo(...P(-9, -22), ...P(-6, -30), ...P(1, -31)); c.bezierCurveTo(...P(7, -31), ...P(8, -22), ...P(6, -9)); c.closePath(); },
      { alt: 5, base, morbido: 2, mat: 'stoffa', colore: T.stoffa(veste, 6), rilievo: (px, py) => Math.sin(px * 0.8 + py * 0.3) * 0.4, nuovo: true });
    R.forma((c) => { c.moveTo(...P(3, -27)); c.lineTo(...P(14, -18)); c.lineTo(...P(13, -15)); c.lineTo(...P(2, -22)); c.closePath(); }, { alt: 2.4, sopra: true, morbido: 1, mat: 'stoffa', colore: T.stoffa(veste, 7) });
    R.ellissoide(...P(14.5, -16), 2.2 * s, 1.8 * s, 2.4 * s, { modo: 'max', base: base + 7, colore: pelle, mat: 'pelle', nuovo: true });
    const [hx, hy] = P(3, -36);
    R.ellissoide(hx, hy, 4.4 * s, 5 * s, 4.6 * s, { modo: 'max', base: base + 4, colore: pelle, mat: 'pelle', nuovo: true });
    R.forma((c) => { c.ellipse(hx - 1.4 * s, hy - 2.4 * s, 5 * s, 3.8 * s, -0.2, 0, Math.PI * 2); }, { alt: 2, sopra: true, morbido: 1, mat: cuffia ? 'stoffa' : 'capelli', colore: cuffia ? T.stoffa(cuffia, 9) : T.capelli(capelli, 9), nuovo: false });
    R.pennello((c) => c.rect(hx + 2 * s, hy, 1, 1), '#1a0e08');
    return;
  }
}
const VIGNETTE = {
  // I campi: colline lontane nella foschia, un filare d'alberi, il campo di grano a file che vengono avanti, covoni, una
  // contadina china che miete; il sole segue l'ora e le ombre si allungano.
  campi(R) {
    R.forma((c) => c.rect(0, 0, VW, 62), { alt: 0, base: 0, morbido: 0, mat: 'cielo', colore: '#000000', nuovo: true });
    R.forma((c) => { c.moveTo(0, 60); c.bezierCurveTo(40, 44, 70, 50, 100, 54); c.bezierCurveTo(140, 44, 190, 40, 240, 52); c.lineTo(240, 70); c.lineTo(0, 70); c.closePath(); },
      { alt: 2, base: 0, morbido: 6, mat: 'opaco', colore: (x, y) => mixc(hex('#7a9aa8'), hex('#6a8a6a'), clamp01((y - 46) / 22)), nuovo: true });
    R.forma((c) => { c.moveTo(0, 66); c.bezierCurveTo(60, 56, 110, 64, 160, 60); c.bezierCurveTo(200, 56, 220, 60, 240, 58); c.lineTo(240, 74); c.lineTo(0, 74); c.closePath(); },
      { alt: 3, base: 1, morbido: 6, mat: 'opaco', colore: T.tinta('#4e6e3a', 0.05, 3), nuovo: true });
    // Filare d'alberi: chiome fatte di molti grappoli di foglie
    for (const [tx, ty, ts] of [[168, 66, 1], [186, 64, 0.8], [200, 66, 0.9], [26, 68, 0.7]]) {
      R.forma((c) => c.rect(tx - 1.5 * ts, ty - 10 * ts, 3 * ts, 10 * ts), { alt: 2, base: 3, morbido: 1, mat: 'opaco', colore: T.legno('#4a3020', 3), nuovo: true });
      for (let k = 0; k < 14; k++) {
        const a = hash(k, tx, 7) * Math.PI * 2, r = hash(k, ty, 8) * 7 * ts;
        R.ellissoide(tx + Math.cos(a) * r, ty - 14 * ts + Math.sin(a) * r * 0.7, 4.5 * ts, 4 * ts, 4 * ts, { modo: 'max', base: 4, colore: (x, y) => T.tinta('#3e6a2a', 0.08, 4)(x, y), mat: 'opaco', nuovo: k === 0 });
      }
    }
    // Il campo di grano: file che si avvicinano, ogni fila un rilievo con le spighe
    for (let i = 0; i < 9; i++) {
      const y0 = 70 + i * i * 0.6 + i * 2, y1 = 70 + (i + 1) * (i + 1) * 0.6 + (i + 1) * 2;
      R.forma((c) => { c.moveTo(0, y0); c.lineTo(VW, y0 - 3); c.lineTo(VW, y1 - 3); c.lineTo(0, y1); c.closePath(); },
        { alt: 1.5 + i * 0.5, base: 2 + i * 0.4, morbido: Math.max(1, Math.round(i * 0.4)), mat: 'opaco', nuovo: true,
          colore: (x, y) => { const k = fbm(x * 0.2, y * 0.6, 60 + i); return mixc(hex('#a8781e'), hex('#e8c25a'), clamp01(k * 1.3 - 0.1)); },
          rilievo: (x) => (hash(x, i, 9) > 0.5 ? 0.5 : 0) * (i / 9) });
    }
    // Spighe in primo piano
    for (let x = 1; x < VW; x += 3) {
      const h0 = 8 + hash(x, 2, 3) * 6, ly = VH - 1;
      R.forma((c) => { c.moveTo(x, ly); c.lineTo(x + 1.5, ly - h0); c.lineWidth = 1; c.stroke(); }, { alt: 2, base: 9, morbido: 0, mat: 'opaco', colore: '#b8862a', nuovo: true, soglia: 0.3 });
      R.ellissoide(x + 1.5, ly - h0 - 1.5, 1.2, 2.6, 2, { modo: 'max', base: 10, colore: '#e8c45e', mat: 'opaco' });
    }
    // Covoni legati
    for (const [cx, cy, cs] of [[42, 92, 1], [60, 88, 0.85], [176, 90, 0.95]]) {
      R.forma((c) => { c.moveTo(cx - 8 * cs, cy); c.quadraticCurveTo(cx - 6 * cs, cy - 14 * cs, cx - 2 * cs, cy - 22 * cs); c.lineTo(cx + 2 * cs, cy - 22 * cs);
        c.quadraticCurveTo(cx + 6 * cs, cy - 14 * cs, cx + 8 * cs, cy); c.closePath(); },
        { alt: 7 * cs, base: 6, morbido: 3, mat: 'opaco', colore: T.capelli('#d8a840', 12, 1.5), nuovo: true });
      R.forma((c) => c.rect(cx - 5 * cs, cy - 12 * cs, 10 * cs, 2), { alt: 1.2, sopra: true, morbido: 0, mat: 'opaco', colore: '#7a4a1a' });
    }
    figura(R, 112, 104, 46, { veste: '#3a5a8a', sotto: '#7a5a3a', pelle: '#c9906a', posa: 'chino', base: 10, cuffia: '#e2d6bc' });
  },
  // La taverna: parete di assi con le travi, una finestra col cielo dell'ora, il focolare di pietra col fuoco, la tavola
  // con scodella, boccale, pane e candela, un avventore che mangia. Di giorno la luce entra dalla finestra; a sera e di
  // notte la stanza si fa scura e la scaldano il fuoco e la candela.
  taverna(R) {
    // Parete di fondo: assi verticali con le venature
    R.forma((c) => c.rect(0, 0, VW, 104), { alt: 0, base: 0, morbido: 0, mat: 'opaco', colore: (x, y) => {
      const asse = Math.floor(x / 14), bordo = x % 14 === 0; const c = T.legno(['#6a4426', '#5e3c22', '#704828'][asse % 3], 20 + asse)(x, y);
      return bordo ? mixc(c, [0.12, 0.07, 0.04], 0.7) : c; }, rilievo: (x) => (x % 14 === 0 ? -1.2 : Math.sin((x % 14) / 14 * Math.PI) * 0.8), nuovo: true });
    // Travi
    R.forma((c) => c.rect(0, 8, VW, 9), { alt: 6, base: 0, morbido: 2, mat: 'opaco', colore: T.legno('#4a2e18', 31, false), nuovo: true });
    R.forma((c) => c.rect(98, 17, 9, 88), { alt: 6, base: 0, morbido: 2, mat: 'opaco', colore: T.legno('#4e3018', 32), nuovo: true });
    // Finestra ad arco col cielo e la croce di legno
    const fin = (c) => { c.moveTo(26, 70); c.lineTo(26, 40); c.arc(44, 40, 18, Math.PI, 0); c.lineTo(62, 70); c.closePath(); };
    R.forma(fin, { alt: 0, base: -4, morbido: 0, mat: 'vetro', colore: '#000000', nuovo: true });
    R.forma((c) => { fin(c); c.lineWidth = 4; c.stroke(); c.rect(42.5, 24, 3, 46); c.rect(26, 50, 36, 3); }, { alt: 4, base: 0, morbido: 1, mat: 'opaco', colore: T.legno('#3e2616', 33), nuovo: true });
    R.forma((c) => c.rect(22, 70, 44, 5), { alt: 6, base: 0, morbido: 1, mat: 'opaco', colore: T.legno('#5a3a20', 34, false), nuovo: true });
    // Mestolo e pentola appesi alla trave, una treccia d'aglio
    R.forma((c) => { c.moveTo(80, 17); c.lineTo(80, 30); c.lineWidth = 1; c.stroke(); }, { alt: 1, base: 3, morbido: 0, mat: 'opaco', colore: '#2a1a10', nuovo: true, soglia: 0.3 });
    R.ellissoide(80, 36, 6, 5, 5, { modo: 'max', base: 3, colore: '#5a5450', mat: 'metallo', nuovo: true });
    for (let k = 0; k < 6; k++) R.ellissoide(88 + (k % 2) * 2, 22 + k * 3.2, 2.2, 2, 2.2, { modo: 'max', base: 3, colore: '#e8dcc0', mat: 'opaco', nuovo: k === 0 });
    // Pavimento di assi in prospettiva
    R.forma((c) => c.rect(0, 104, VW, 32), { alt: 0, base: 0, morbido: 0, mat: 'opaco', colore: (x, y) => {
      const t = (y - 104) / 32, u = (x - 120) / (0.6 + t * 1.6), riga = Math.abs((u % 16 + 16) % 16) < 1;
      const c = T.legno('#4a2e18', 40, false)(x, y); return riga ? mixc(c, [0.08, 0.05, 0.03], 0.6) : c; }, nuovo: true });
    // Il focolare di pietra: conci uno per uno, la bocca nera, il fuoco
    for (let row = 0; row < 7; row++) for (let col = 0; col < 4; col++) {
      const sh = row % 2 ? 6 : 0, bx = 172 + col * 13 - sh, by = 44 + row * 9;
      if (bx < 168 || bx > 226) continue;
      if (row >= 3 && bx > 176 && bx < 214) continue;
      R.forma((c) => c.rect(bx + 0.5, by + 0.5, 12, 8), { alt: 4, base: 4, morbido: 2, mat: 'opaco', colore: T.pietra(['#7a7268', '#8a8274', '#6e665c'][(row + col) % 3], 50 + row * 7 + col), nuovo: true });
    }
    R.forma((c) => c.rect(166, 36, 66, 9), { alt: 7, base: 4, morbido: 2, mat: 'opaco', colore: T.pietra('#8a8070', 70), nuovo: true });
    R.forma((c) => c.rect(180, 71, 32, 33), { alt: 0, base: -6, morbido: 0, mat: 'opaco', colore: '#100806', nuovo: true });
    // Ceppi e fiamme (luce propria)
    R.forma((c) => { c.rect(182, 98, 28, 4); }, { alt: 3, base: -3, morbido: 1, mat: 'opaco', colore: T.legno('#3a2010', 71, false), nuovo: true });
    for (const [fx, fh, fw] of [[188, 20, 5], [195, 26, 6], [202, 19, 5], [192, 13, 4], [206, 12, 3]]) {
      R.forma((c) => { c.moveTo(fx - fw, 99); c.bezierCurveTo(fx - fw, 99 - fh * 0.5, fx - fw * 0.2, 99 - fh * 0.7, fx, 99 - fh); c.bezierCurveTo(fx + fw * 0.4, 99 - fh * 0.6, fx + fw, 99 - fh * 0.4, fx + fw, 99); c.closePath(); },
        { alt: 2, base: -2, morbido: 1, mat: 'fuoco', colore: '#000000', nuovo: true, emette: (x, y) => { const t = clamp01((99 - y) / fh); return mixc([1.6, 0.5, 0.1], [1.7, 1.4, 0.6], 1 - t); } });
    }
    // La tavola in prospettiva, con le gambe
    R.forma((c) => { c.moveTo(70, 92); c.lineTo(160, 92); c.lineTo(166, 100); c.lineTo(64, 100); c.closePath(); }, { alt: 5, base: 10, morbido: 1, mat: 'opaco', colore: T.legno('#7a4e2a', 80, false), nuovo: true });
    R.forma((c) => c.rect(64, 100, 102, 4), { alt: 4, base: 10, morbido: 1, mat: 'opaco', colore: T.legno('#5a361c', 81, false), nuovo: true });
    for (const lx of [70, 156]) R.forma((c) => c.rect(lx, 104, 5, 26), { alt: 4, base: 8, morbido: 1, mat: 'opaco', colore: T.legno('#4a2c16', 82), nuovo: true });
    // Scodella fumante, boccale, pagnotta, candela
    R.ellissoide(92, 92, 9, 4, 4, { modo: 'max', base: 15, colore: '#c8bca4', mat: 'lucido', nuovo: true });
    R.ellissoide(92, 90.5, 7, 2.2, 0.8, { colore: '#9a6a2a' });
    R.forma((c) => c.rect(110, 80, 7, 11), { alt: 5, base: 15, morbido: 1, mat: 'metallo', colore: T.tinta('#8a8680', 0.04, 9), nuovo: true });
    R.ellissoide(113.5, 80, 3.6, 1.6, 2, { modo: 'max', base: 20, colore: '#f0e8d4', mat: 'opaco' });
    R.ellissoide(134, 90, 10, 5, 6, { modo: 'max', base: 15, colore: (x, y) => mixc(hex('#8a5a22'), hex('#d8a058'), clamp01(1 - (y - 86) / 8)), mat: 'opaco', nuovo: true });
    R.incidi((c) => { c.moveTo(128, 88); c.lineTo(131, 86); c.moveTo(134, 89); c.lineTo(137, 86); c.moveTo(139, 90); c.lineTo(141, 88); }, -1, 1);
    R.forma((c) => c.rect(150, 78, 4, 13), { alt: 3, base: 15, morbido: 1, mat: 'opaco', colore: '#e8dcc0', nuovo: true });
    R.forma((c) => { c.moveTo(152, 78); c.quadraticCurveTo(150, 74, 152, 71); c.quadraticCurveTo(154, 74, 152, 78); }, { alt: 1, base: 18, morbido: 0, mat: 'fuoco', colore: '#000', nuovo: true, emette: [1.8, 1.5, 0.7], soglia: 0.3 });
    // L'avventore che mangia
    figura(R, 74, 104, 44, { veste: '#8a2a1a', sotto: '#4a3a2a', pelle: '#c08a64', capelli: '#3a2416', posa: 'seduto', base: 12 });
  },
};
/** Le luci della scena all'ora `o` (per famiglia). */
function luciDi(famiglia, L) {
  const ang = L.arco * Math.PI, sx = Math.cos(ang), sz = Math.sin(ang);
  if (famiglia === 'campi') {
    const sun = { x: 20 + (VW - 40) * L.arco, y: 58 - Math.sin(ang) * 46 };
    return { sole: L.giorno ? { dir: [-sx * 0.9, -0.35 - sz * 0.4, 0.25 + sz * 0.75], col: L.sole, forza: L.forza } : { dir: [0.3, -0.6, 0.7], col: [0.5, 0.56, 0.8], forza: 0.32 },
      ambiente: toHex(L.ambiente), cielo: cieloDi(L, sun.x, sun.y, 64), ombre: true, contorno: true, retino: 0.6, punti: [] };
  }
  // La taverna: la finestra fa da sole (luce dell'ora che entra), il fuoco e la candela restano.
  const fuoco = 1.6 + 0.2 * Math.sin(L.o * 9), cand = 0.9;
  const fx = 44 + (L.arco - 0.5) * 30;
  return { sole: { dir: [0.55, 0.15, 0.8], col: mixc(L.basso, L.sole, 0.5), forza: L.giorno ? 0.55 * L.forza + 0.05 : 0.06 },
    ambiente: toHex(mixc(L.ambiente, [0.16, 0.11, 0.09], 0.55).map((v) => v * (L.giorno ? 0.9 : 0.55))),
    cielo: cieloDi(L, fx, 30, 72), ombre: true, contorno: true, retino: 0.6,
    punti: [{ x: 196, y: 86, z: 14, col: [1, 0.55, 0.22], forza: fuoco, raggio: 46 }, { x: 152, y: 72, z: 22, col: [1, 0.8, 0.45], forza: cand, raggio: 22 }] };
}
/**
 * Una vignetta su una tela (a schermo ingrandita senza smussare): { canvas, luce(ora) }. La scena si costruisce una volta;
 * luce() la rifà con la luce di quell'ora.
 */
export function vignettaMiniatura(famiglia) {
  const disegna = VIGNETTE[famiglia];
  if (!disegna) return null;
  const R = new Rilievo(VW, VH);
  disegna(R);
  const canvas = document.createElement('canvas'); canvas.width = VW; canvas.height = VH;
  canvas.className = 'vignetta-pixel';
  return {
    canvas, famiglia,
    luce(ora) {
      R.illumina(canvas, luciDi(famiglia, luceDellOra(ora)));
      const c = canvas.getContext('2d');
      c.strokeStyle = '#c9a03a'; c.lineWidth = 2; c.strokeRect(1, 1, VW - 2, VH - 2);
      c.strokeStyle = '#2a1a0e'; c.lineWidth = 1; c.strokeRect(2.5, 2.5, VW - 5, VH - 5);
    },
  };
}
export const MISURE_VIGNETTA = { w: VW, h: VH };
export const FAMIGLIE_CAMPIONE = Object.keys(VIGNETTE);
export const RITRATTI_CAMPIONE = Object.keys(RITRATTI);
