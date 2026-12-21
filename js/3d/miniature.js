// Knight Dawn — Miniature: ritratti per mestiere e vignette dei lavori (richiesta dell'utente, 21/12/2026).
// Stile «pittura quasi pixelata»: ogni immagine si dipinge a bassa risoluzione con forme piene e sfumature morbide
// (gradienti e velature, come a pennello), poi si riducono un poco i toni con un retino leggero; a schermo si ingrandisce
// senza smussare (image-rendering: pixelated). Niente volumi calcolati: la luce è dipinta. Nelle vignette la scena si
// dipinge una volta; l'ora cambia solo il cielo, le ombre e la velatura di luce sopra.
// Solo disegno: niente logica di gioco. Campioni per l'approvazione: oste, fabbro, campi, taverna.

// ─── Strumenti di pittura ────────────────────────────────────────────────────────────────────────────────────────
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lerp = (a, b, t) => a + (b - a) * t;
const mixc = (A, B, t) => [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toHex = (c) => '#' + c.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');
const rgba = (h, a = 1) => { const c = typeof h === 'string' ? hex(h) : h; return `rgba(${Math.round(clamp01(c[0]) * 255)},${Math.round(clamp01(c[1]) * 255)},${Math.round(clamp01(c[2]) * 255)},${a})`; };
function caso(seme) { let s = seme >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Gradiente lineare: stops = [[t, colore, alfa?], ...]. */
function lin(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); for (const [t, col, a] of stops) g.addColorStop(t, rgba(col, a ?? 1)); return g; }
function rad(c, x, y, r0, r1, stops) { const g = c.createRadialGradient(x, y, r0, x, y, r1); for (const [t, col, a] of stops) g.addColorStop(t, rgba(col, a ?? 1)); return g; }
/** Una velatura morbida: macchia ellittica che sfuma al bordo (ombre, luci, guance). */
function macchia(c, x, y, rx, ry, col, a = 1, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(1, ry / rx);
  c.fillStyle = rad(c, 0, 0, 0, rx, [[0, col, a], [0.55, col, a * 0.55], [1, col, 0]]);
  c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill(); c.restore();
}
/** Una forma piena; `dentro(c)` dipinge sfumature e dettagli ritagliati dentro la forma; `bordo` [colore, alfa, spessore]. */
function forma(c, tracciato, riempi, dentro = null, bordo = null) {
  c.save(); c.beginPath(); tracciato(c); c.fillStyle = typeof riempi === 'string' && riempi[0] === '#' ? rgba(riempi) : riempi; c.fill();
  if (dentro) { c.save(); c.clip(); dentro(c); c.restore(); }
  if (bordo) { c.beginPath(); tracciato(c); c.strokeStyle = rgba(bordo[0], bordo[1] ?? 0.6); c.lineWidth = bordo[2] ?? 1; c.lineJoin = 'round'; c.stroke(); }
  c.restore();
}
/** Un tratto di pennello. */
function tratto(c, tracciato, col, w = 1, a = 1) {
  c.save(); c.beginPath(); tracciato(c); c.strokeStyle = rgba(col, a); c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); c.restore();
}
const ell = (x, y, rx, ry, r = 0) => (c) => c.ellipse(x, y, rx, ry, r, 0, Math.PI * 2);
const rett = (x, y, w, h) => (c) => c.rect(x, y, w, h);
/** Pennellate fitte (capelli, barba, paglia): `n` tratti brevi dentro un'area, con una direzione. */
function pennellate(c, rnd, n, area, col, { lung = 3, ang = 0, var: v = 0.4, w = 0.8, a = 0.6 } = {}) {
  for (let i = 0; i < n; i++) {
    const [x, y] = area(rnd), an = ang + (rnd() - 0.5) * v, l = lung * (0.6 + rnd() * 0.8);
    tratto(c, (k) => { k.moveTo(x, y); k.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); }, Array.isArray(col) ? col[i % col.length] : col, w, a * (0.6 + rnd() * 0.4));
  }
}
/** Un arto a segmenti: punti [x, y, spessore]; contorno scuro, colore, filo di luce dalla parte della luce (alto a sinistra). */
function membro(c, punti, col, { bordo = '#1a0e06', luce = null, a = 1 } = {}) {
  for (let pass = 0; pass < 3; pass++) {
    if (pass === 2 && !luce) break;
    for (let i = 0; i < punti.length - 1; i++) {
      const [x0, y0, w0] = punti[i], [x1, y1, w1] = punti[i + 1], w = (w0 + w1) / 2;
      const d = pass === 2 ? -w * 0.22 : 0;
      tratto(c, (k) => { k.moveTo(x0 + d, y0 + d); k.lineTo(x1 + d, y1 + d); }, pass === 0 ? bordo : pass === 1 ? col : luce,
        pass === 0 ? w + 1.1 : pass === 1 ? w : Math.max(0.6, w * 0.3), pass === 0 ? 0.85 * a : pass === 1 ? a : 0.55 * a);
    }
  }
}
/** Una testa di profilo, rivolta a destra (disegnata su una griglia di 10 unità e scalata a `s` pixel di raggio). */
function testaProfilo(c, x, y, s, rot, { pelle = '#d09a74', capelli = '#4a2e1a', barba = null, cappello = false } = {}) {
  const P = hex(pelle), chiaro = toHex(mixc(P, [1, 0.95, 0.88], 0.3)), scuro = toHex(mixc(P, [0.25, 0.1, 0.05], 0.45));
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s / 5, s / 5);
  forma(c, (k) => { k.moveTo(-2.6, 2); k.lineTo(1.4, 3); k.lineTo(1.2, 7.5); k.lineTo(-3.2, 7.5); k.closePath(); }, scuro, null, ['#2a1408', 0.8, 0.8]);
  const viso = (k) => { k.moveTo(-4.6, -1); k.bezierCurveTo(-4.8, -5, -1.5, -6.2, 1.5, -5.6); k.bezierCurveTo(3.6, -5, 4.6, -3.6, 4.7, -2.2);
    k.lineTo(4.9, -1.4); k.lineTo(6.3, 0.7); k.lineTo(5, 1.3); k.lineTo(5.2, 2.1); k.lineTo(4.8, 2.6); k.lineTo(5, 3.2);
    k.bezierCurveTo(4.8, 4.6, 3.6, 5.3, 2.2, 5.3); k.bezierCurveTo(0.6, 5.3, -1.4, 4.2, -2.6, 3); k.bezierCurveTo(-4.2, 2.4, -4.8, 1.2, -4.6, -1); k.closePath(); };
  forma(c, viso, lin(c, -3, -5, 5, 5, [[0, chiaro], [0.6, pelle], [1, scuro]]), (k) => {
    macchia(k, 3, 1.4, 1.8, 1.4, '#d8604a', 0.35); macchia(k, -2.6, 1, 3, 4, scuro, 0.5);
  }, ['#2a1408', 0.85, 0.8]);
  if (barba) forma(c, (k) => { k.moveTo(-1.8, 1.4); k.quadraticCurveTo(1.6, 2.4, 4.4, 2.6); k.lineTo(5, 3.3); k.bezierCurveTo(4.9, 5, 3.6, 6.2, 2, 6); k.bezierCurveTo(0.2, 5.8, -1.6, 4.6, -2.8, 3); k.closePath(); },
    lin(c, 0, 1, 0, 6, [[0, toHex(mixc(hex(barba), [1, 1, 1], 0.15))], [1, barba]]), null, ['#140a04', 0.6, 0.6]);
  if (barba) forma(c, ell(4.3, 2.05, 1.3, 0.55, 0.15), barba);
  forma(c, ell(-1.2, 0.3, 1.1, 1.7), scuro, (k) => macchia(k, -1.1, 0.3, 0.5, 0.9, '#3a1608', 0.7), ['#2a1408', 0.7, 0.6]);
  c.fillStyle = '#140804'; c.fillRect(2.8, -1.9, 1, 0.9);
  tratto(c, (k) => { k.moveTo(2, -2.9); k.lineTo(4.3, -2.7); }, capelli, 0.8);
  forma(c, (k) => { k.moveTo(-4.8, 0); k.bezierCurveTo(-5.2, -5, -1.5, -6.7, 1.8, -6.1); k.bezierCurveTo(4, -5.5, 4.9, -4, 4.7, -3); k.bezierCurveTo(2.2, -4, 0, -3.5, -0.8, -1.8);
    k.bezierCurveTo(-1.6, -0.2, -2.2, 1.6, -2.8, 2.8); k.bezierCurveTo(-4.4, 2.4, -4.9, 1.4, -4.8, 0); k.closePath(); },
    lin(c, -4, -6, 3, 2, [[0, toHex(mixc(hex(capelli), [1, 1, 1], 0.25))], [1, toHex(mixc(hex(capelli), [0, 0, 0], 0.4))]]), null, ['#140a04', 0.8, 0.6]);
  if (cappello) {
    forma(c, ell(0.6, -4.3, 8.6, 2.1), lin(c, 0, -6.4, 0, -2.2, [[0, '#f0d890'], [0.5, '#c8a050'], [1, '#6a4a1a']]), (k) => {
      for (let a = 0; a < Math.PI * 2; a += 0.35) tratto(k, (q) => { q.moveTo(0.6, -4.3); q.lineTo(0.6 + Math.cos(a) * 9, -4.3 + Math.sin(a) * 2.2); }, '#8a6a2a', 0.35, 0.5);
    }, ['#3a2408', 0.85, 0.7]);
    forma(c, (k) => { k.moveTo(-4, -4.6); k.bezierCurveTo(-4, -9, 4.6, -9, 4.8, -4.6); k.closePath(); }, lin(c, -4, -8, 4, -4, [[0, '#f8e4a0'], [1, '#9a7430']]), (k) => {
      tratto(k, (q) => { q.moveTo(-4, -5.4); q.quadraticCurveTo(0.4, -4.4, 4.8, -5.4); }, '#5a3a14', 0.9);
    }, ['#3a2408', 0.85, 0.7]);
  }
  c.restore();
}
/** Una mano chiusa (pugno) vista di lato. */
function mano(c, x, y, r, pelle, rot = 0) {
  const P = hex(pelle);
  forma(c, ell(x, y, r, r * 0.8, rot), rad(c, x - r * 0.3, y - r * 0.3, 0.2, r * 1.2, [[0, toHex(mixc(P, [1, 0.95, 0.9], 0.3))], [1, toHex(mixc(P, [0.2, 0.08, 0.04], 0.4))]]), null, ['#2a1006', 0.85, 0.8]);
}
/** Il mietitore chino nel grano: piedi a (x, y), alto circa 46 pixel. */
function mietitore(c, x, y) {
  const P = (dx, dy) => [x + dx, y + dy];
  const pelle = '#c88a62', brache = '#5a4a38', fasce = '#a8987a';
  // Braccio sinistro (dietro, in ombra): stringe un mannello di spighe
  membro(c, [[...P(20, -36), 3.6], [...P(28, -28), 3], [...P(33, -25), 2.6]], '#8a8070', { luce: null });
  membro(c, [[...P(28, -28), 2.6], [...P(33, -25), 2.4]], '#8a5a3c');
  for (let i = 0; i < 6; i++) { const bx = x + 33 + i * 0.7 - 2; tratto(c, (k) => { k.moveTo(bx, y - 18); k.lineTo(bx + 1 + i * 0.4, y - 40); }, i % 2 ? '#e8c060' : '#b8862a', 0.8); forma(c, ell(bx + 1 + i * 0.4, y - 41.5, 0.9, 2.2, 0.15), '#f4d878'); }
  mano(c, ...P(33.5, -25.5), 2.2, '#9a6444');
  // Gambe: brache e fasce, scarpe di cuoio
  for (const [hip, knee, ank, toe, ombra] of [[[1, -24], [-4, -13], [-6, -3], [-2, -1], true], [[5, -24], [12, -14], [14, -3], [18, -1], false]]) {
    membro(c, [[...P(...hip), 6], [...P(...knee), 4.8]], ombra ? '#4a3c2c' : brache, { luce: ombra ? null : '#8a7a62' });
    membro(c, [[...P(...knee), 4.4], [...P(...ank), 3.4]], ombra ? '#8a7c62' : fasce, { luce: ombra ? null : '#e0d4b8' });
    for (let t = 0.2; t < 0.95; t += 0.22) { const kx = x + lerp(knee[0], ank[0], t), ky = y + lerp(knee[1], ank[1], t); tratto(c, (k) => { k.moveTo(kx - 2, ky - 1); k.lineTo(kx + 2, ky + 1); }, '#5a4a34', 0.6, 0.6); }
    forma(c, (k) => { k.moveTo(x + ank[0] - 2.4, y + ank[1] - 1); k.lineTo(x + toe[0] + 2.4, y + toe[1] - 1.2); k.quadraticCurveTo(x + toe[0] + 3.6, y + 0.4, x + toe[0] + 1, y + 0.6); k.lineTo(x + ank[0] - 2.6, y + 0.6); k.closePath(); },
      ombra ? '#2a1a0e' : '#4a2e18', null, ['#140a04', 0.9]);
  }
  // Gonnella di lana rossiccia stretta in vita, sopra la camicia
  const busto = (k) => { k.moveTo(...P(-5, -16)); k.bezierCurveTo(...P(-5, -30), ...P(3, -39), ...P(15, -40.5)); k.lineTo(...P(24, -39)); k.lineTo(...P(27, -34));
    k.bezierCurveTo(...P(21, -29), ...P(15, -25), ...P(13, -16)); k.closePath(); };
  forma(c, busto, lin(c, x, y - 40, x + 18, y - 16, [[0, '#c0784a'], [0.5, '#8a4426'], [1, '#4a1e0c']]), (k) => {
    tratto(k, (q) => { q.moveTo(...P(-2, -21)); q.quadraticCurveTo(...P(0, -18), ...P(-1, -16)); q.moveTo(...P(5, -21)); q.quadraticCurveTo(...P(6, -18), ...P(5, -16)); q.moveTo(...P(9, -21)); q.quadraticCurveTo(...P(10, -18), ...P(10, -16)); }, '#3a1608', 0.8, 0.6);
    macchia(k, ...P(6, -37), 9, 3, '#e0a070', 0.4, -0.3);
    tratto(k, (q) => { q.moveTo(...P(4, -33)); q.quadraticCurveTo(...P(12, -30), ...P(20, -32)); }, '#4a1e0c', 0.7, 0.5);
  }, ['#1e0a04', 0.9]);
  tratto(c, (k) => { k.moveTo(...P(-4.4, -23)); k.quadraticCurveTo(...P(5, -21), ...P(14, -23.5)); }, '#2a1808', 1.8);
  forma(c, rett(x + 4, y - 23.4, 2.4, 2), '#c8b070');
  // Testa: cappello di paglia, barba corta
  testaProfilo(c, x + 29, y - 36.5, 4.2, 0.55, { pelle, capelli: '#5a3a1e', barba: '#4a2e18', cappello: true });
  // Braccio destro (davanti): manica rimboccata, avambraccio nudo, il falcetto che taglia basso
  membro(c, [[...P(22, -37), 4], [...P(24, -27), 3.4]], '#e4dcc8', { luce: '#ffffff' });
  membro(c, [[...P(24, -27), 3], [...P(29, -16), 2.6]], pelle, { luce: '#f0c098' });
  tratto(c, (k) => { k.moveTo(...P(29, -16)); k.lineTo(...P(32, -14.6)); }, '#5a3a1a', 1.6);
  tratto(c, (k) => { k.arc(x + 36.5, y - 10, 5, -2.5, 0.75); }, '#1e1e20', 1.9);
  tratto(c, (k) => { k.arc(x + 36.5, y - 10, 5, -2.2, 0.6); }, '#e8eef2', 0.7, 0.9);
  mano(c, ...P(29.2, -16.2), 2.2, pelle, 0.4);
}
/** L'avventore seduto di profilo (rivolto a destra): bacino a (x, y). `parte` 'dietro' (prima della tavola) o 'davanti'. */
function avventore(c, x, y, parte) {
  const pelle = '#d09a74', tunica = '#7a3420';
  if (parte === 'dietro') {
    // Panca
    forma(c, rett(x - 18, y + 1, 30, 4), lin(c, 0, y + 1, 0, y + 5, [[0, '#8a5a34'], [1, '#2e1c0e']]), null, ['#140a04', 0.9]);
    for (const lx of [x - 15, x + 7]) forma(c, rett(lx, y + 5, 3, 22), lin(c, lx, 0, lx + 3, 0, [[0, '#6a4426'], [1, '#2a1a0c']]), null, ['#140a04', 0.9]);
    // Gambe: coscia in avanti sotto la tavola, stinco giù, scarpa
    membro(c, [[x, y - 1, 7], [x + 20, y, 6]], '#4a3a2a', { luce: '#7a6650' });
    membro(c, [[x + 20, y, 5.4], [x + 22, y + 18, 4.2]], '#4a3a2a', { luce: '#7a6650' });
    forma(c, (k) => { k.moveTo(x + 19.5, y + 17); k.lineTo(x + 27, y + 18); k.quadraticCurveTo(x + 28, y + 21, x + 26, y + 21.4); k.lineTo(x + 19.5, y + 21.4); k.closePath(); }, '#2e1a0c', null, ['#0e0602', 0.9]);
    // Busto: tunica cinta, un po' chino verso la scodella
    const busto = (k) => { k.moveTo(x - 9, y + 2); k.bezierCurveTo(x - 10, y - 12, x - 7, y - 24, x + 1, y - 29); k.lineTo(x + 8, y - 29); k.bezierCurveTo(x + 12, y - 24, x + 12, y - 12, x + 12, y + 1); k.closePath(); };
    forma(c, busto, lin(c, x - 10, y - 28, x + 12, y, [[0, '#b85a3a'], [0.5, tunica], [1, '#3a1208']]), (k) => {
      tratto(k, (q) => { q.moveTo(x - 4, y - 18); q.quadraticCurveTo(x - 2, y - 8, x - 3, y + 1); q.moveTo(x + 4, y - 20); q.quadraticCurveTo(x + 6, y - 10, x + 5, y + 1); }, '#3a1208', 0.8, 0.5);
      macchia(k, x - 4, y - 22, 6, 4, '#e08a60', 0.35);
    }, ['#1e0804', 0.9]);
    tratto(c, (k) => { k.moveTo(x - 9.6, y - 6); k.quadraticCurveTo(x + 1, y - 4.6, x + 12, y - 6); }, '#2a1808', 2);
    // Cappuccio verde abbassato sulle spalle
    forma(c, (k) => { k.moveTo(x - 6, y - 26); k.bezierCurveTo(x - 10, y - 22, x - 10, y - 17, x - 6, y - 15); k.bezierCurveTo(x, y - 16, x + 8, y - 17, x + 13, y - 21); k.bezierCurveTo(x + 11, y - 26, x + 9, y - 29, x + 4, y - 30); k.closePath(); },
      lin(c, x - 8, y - 30, x + 12, y - 16, [[0, '#8aaa58'], [0.5, '#4e6e2c'], [1, '#1e2e10']]), (k) => {
        tratto(k, (q) => { q.moveTo(x - 4, y - 24); q.quadraticCurveTo(x + 2, y - 20, x + 10, y - 22); }, '#1e2e10', 0.8, 0.6);
      }, ['#0e1608', 0.9]);
    testaProfilo(c, x + 6, y - 36, 5.6, 0.18, { pelle, capelli: '#4a2e1a', barba: '#3a2414' });
    return;
  }
  // Davanti alla tavola: il braccio destro col cucchiaio nella scodella
  membro(c, [[x + 5, y - 25, 5], [x + 11, y - 13, 4.4], [x + 22, y - 12, 3.6]], tunica, { luce: '#c06a48' });
  forma(c, ell(x + 22.5, y - 12, 1.6, 2.4), '#e0d4b8', null, ['#2a1a0a', 0.7]);
  tratto(c, (k) => { k.moveTo(x + 25, y - 13); k.lineTo(x + 30, y - 14.6); }, '#c8c8c0', 1);
  forma(c, ell(x + 30.6, y - 14.6, 1.3, 0.8), '#e0e0d8', null, ['#2a2a28', 0.7]);
  mano(c, x + 25, y - 12.6, 2.4, pelle, 0.2);
  tratto(c, (k) => { k.moveTo(x + 23.6, y - 14.4); k.lineTo(x + 26.4, y - 14.6); }, '#f0c098', 0.7, 0.8);
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);
/** Il passaggio «quasi pixelato»: toni ridotti con un retino leggero (le sfumature restano, i pixel si vedono). */
function rifinisci(c, w, h, livelli = 22, retino = 0.9) {
  const im = c.getImageData(0, 0, w, h), d = im.data, q = 255 / livelli;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, k = BAYER[(y & 3) * 4 + (x & 3)] * q * retino;
    for (let j = 0; j < 3; j++) d[i + j] = Math.max(0, Math.min(255, Math.round((d[i + j] + k) / q) * q));
  }
  c.putImageData(im, 0, 0);
}

// ─── Ritratti ────────────────────────────────────────────────────────────────────────────────────────────────────
const RW = 96, RH = 120;   // pixel veri; a schermo ×2
const ARCO = (c) => { c.moveTo(9, 108); c.lineTo(9, 38); c.ellipse(48, 38, 39, 28, 0, Math.PI, 0); c.lineTo(87, 108); c.closePath(); };
function fondoRitratto(c, chiaro, scuro, oro) {
  c.fillStyle = '#140d08'; c.fillRect(0, 0, RW, RH);
  forma(c, ARCO, rad(c, 44, 52, 4, 70, [[0, chiaro], [1, scuro]]), (k) => {
    k.globalAlpha = 0.14; k.strokeStyle = oro; k.lineWidth = 0.8;
    for (let i = -RH; i < RW + RH; i += 11) { k.beginPath(); k.moveTo(i, 0); k.lineTo(i + RH, RH); k.moveTo(i, RH); k.lineTo(i + RH, 0); k.stroke(); }
    k.globalAlpha = 0.3; k.fillStyle = oro;
    for (let y = 5; y < RH; y += 11) for (let x = (y % 22 ? 5 : 0); x < RW; x += 11) k.fillRect(x, y, 1, 1);
    k.globalAlpha = 1;
    macchia(k, 48, 118, 50, 30, '#000000', 0.45);
  });
}
function corniceRitratto(c) {
  c.save(); c.beginPath(); ARCO(c);
  c.strokeStyle = lin(c, 0, 8, 0, 110, [[0, '#f4d878'], [0.45, '#c99a34'], [1, '#6a4a16']]); c.lineWidth = 5; c.stroke();
  c.beginPath(); ARCO(c); c.strokeStyle = 'rgba(40,24,8,0.85)'; c.lineWidth = 1; c.stroke();
  c.beginPath(); c.ellipse(48, 38, 41.5, 30.5, 0, Math.PI * 1.08, Math.PI * 1.55); c.strokeStyle = 'rgba(255,244,200,0.7)'; c.lineWidth = 1; c.stroke();
  c.restore();
  forma(c, rett(3, 107, 90, 11), lin(c, 0, 107, 0, 118, [[0, '#f0d070'], [0.4, '#c49430'], [1, '#5a3c10']]), (k) => {
    tratto(k, (p) => { p.moveTo(6, 108.5); p.lineTo(90, 108.5); }, '#fff4c8', 1, 0.7);
    tratto(k, (p) => { p.moveTo(6, 113); p.lineTo(90, 113); }, '#5a3c10', 1, 0.5);
  }, ['#2a1806', 0.9]);
}
/** Occhio dipinto: incavo in ombra, bianco appena, iride, palpebra superiore marcata; `strizza` per gli occhi che ridono. */
function occhio(c, x, y, { iride = '#5a4030', strizza = 0, verso = 1, incavo = 0.4 } = {}) {
  macchia(c, x, y - 0.5, 5.5, 3.6, '#4a1e10', incavo);
  if (strizza > 0.5) {
    tratto(c, (k) => { k.moveTo(x - 4, y + 0.2); k.quadraticCurveTo(x, y - 2.8, x + 4, y + 0.2); }, '#2a1008', 1.3);
    forma(c, ell(x + 0.3 * verso, y - 0.4, 1.3, 0.9), iride);
    tratto(c, (k) => { k.moveTo(x - 3.2, y + 1.8); k.quadraticCurveTo(x, y + 3.2, x + 3.2, y + 1.6); }, '#8a4a30', 0.8, 0.55);
    tratto(c, (k) => { k.moveTo(x + 4.6 * verso, y - 0.2); k.lineTo(x + 6.4 * verso, y - 1.2); k.moveTo(x + 4.6 * verso, y + 1); k.lineTo(x + 6.4 * verso, y + 1.6); }, '#8a4a30', 0.7, 0.5);
    return;
  }
  forma(c, ell(x, y, 3.4, 1.5), '#d8ccb8');
  macchia(c, x, y - 0.8, 3.4, 1.2, '#5a3a2a', 0.45);
  forma(c, ell(x + 0.4 * verso, y + 0.1, 1.5, 1.5), iride);
  c.fillStyle = '#120806'; c.fillRect(Math.round(x + 0.4 * verso - 0.5), Math.round(y - 0.4), 1, 1);
  c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(Math.round(x - 0.6 * verso), Math.round(y - 1), 1, 1);
  tratto(c, (k) => { k.moveTo(x - 3.8, y + 0.2); k.quadraticCurveTo(x, y - 2.6, x + 3.8, y + 0.2); }, '#1e0c06', 1.2);
  tratto(c, (k) => { k.moveTo(x - 3, y + 1.6); k.quadraticCurveTo(x, y + 2.6, x + 3, y + 1.6); }, '#7a4a34', 0.7, 0.45);
}

const RITRATTI = {
  // L'oste: grasso, calvo e bonario; baffoni grigi a manubrio, naso a patata, occhi che ridono. Luce calda da sinistra.
  oste(c) {
    const r = caso(11);
    fondoRitratto(c, '#a8381e', '#3a0c08', '#e8c060');
    // Corpo: spalle larghe e cascanti, tunica di lana bruna
    forma(c, (k) => { k.moveTo(5, 120); k.bezierCurveTo(5, 90, 16, 76, 48, 73); k.bezierCurveTo(80, 76, 91, 90, 91, 120); k.closePath(); },
      lin(c, 10, 0, 90, 0, [[0, '#9a6a40'], [0.45, '#6a4224'], [1, '#2e180a']]), (k) => {
        macchia(k, 22, 86, 14, 8, '#c08a58', 0.45, -0.4);
        pennellate(k, r, 40, (q) => [10 + q() * 76, 82 + q() * 36], ['#3a200e', '#8a5a34'], { lung: 7, ang: Math.PI / 2, var: 0.5, w: 1, a: 0.3 });
        macchia(k, 48, 76, 22, 6, '#1e0e06', 0.6);
      }, ['#1e0e06', 0.7]);
    // Grembiule con la pettorina e la cinghia al collo
    tratto(c, (k) => { k.moveTo(33, 92); k.quadraticCurveTo(34, 80, 40, 75); k.moveTo(63, 92); k.quadraticCurveTo(62, 80, 56, 75); }, '#cfc0a0', 2.4);
    tratto(c, (k) => { k.moveTo(33, 92); k.quadraticCurveTo(34, 80, 40, 75); }, '#f4ead4', 0.8, 0.8);
    forma(c, (k) => { k.moveTo(30, 120); k.lineTo(32, 91); k.quadraticCurveTo(48, 88, 64, 91); k.lineTo(66, 120); k.closePath(); },
      lin(c, 30, 0, 66, 0, [[0, '#fbf2dc'], [0.5, '#e2d4b4'], [1, '#9a8a6a']]), (k) => {
        for (const x of [38, 45, 53, 59]) tratto(k, (p) => { p.moveTo(x, 94); p.quadraticCurveTo(x + 1, 106, x - 0.5, 120); }, '#8a7a5a', 1.2, 0.35);
        macchia(k, 52, 104, 4, 3, '#8a5a30', 0.25); macchia(k, 40, 112, 3, 2, '#7a4a28', 0.2);
      }, ['#5a4a30', 0.7]);
    // Capelli grigi ai lati, dietro le orecchie
    for (const s of [-1, 1]) forma(c, (k) => { k.moveTo(48 + s * 15, 28); k.quadraticCurveTo(48 + s * 25, 34, 48 + s * 24, 50); k.quadraticCurveTo(48 + s * 23, 60, 48 + s * 18, 62);
      k.quadraticCurveTo(48 + s * 20, 46, 48 + s * 14, 32); k.closePath(); }, lin(c, 48 + s * 14, 30, 48 + s * 24, 60, [[0, '#d8d2c6'], [1, '#6a645a']]), (k) => {
        pennellate(k, r, 30, (q) => [48 + s * (15 + q() * 9), 30 + q() * 30], ['#f0ece2', '#7a7468'], { lung: 4, ang: Math.PI / 2 + s * 0.3, w: 0.7, a: 0.6 });
      }, ['#3a342c', 0.6]);
    // Testa: larga, guance e bargigli pieni
    const testa = (k) => { k.moveTo(48, 20); k.bezierCurveTo(62, 20, 70, 30, 70, 44); k.bezierCurveTo(71, 55, 70, 63, 64, 69); k.bezierCurveTo(58, 76, 38, 76, 32, 69);
      k.bezierCurveTo(26, 63, 25, 55, 26, 44); k.bezierCurveTo(26, 30, 34, 20, 48, 20); k.closePath(); };
    forma(c, testa, '#d89870', (k) => {
      k.fillStyle = lin(k, 26, 0, 71, 0, [[0, '#ffd8b0', 0.5], [0.45, '#d89870', 0], [1, '#5a2414', 0.55]]); k.fillRect(0, 0, RW, RH);
      macchia(k, 43, 29, 11, 7, '#fff0d8', 0.55); macchia(k, 41, 26, 3.5, 2, '#ffffff', 0.7);
      tratto(k, (p) => { p.moveTo(39, 33); p.quadraticCurveTo(48, 31, 57, 33); p.moveTo(41, 36); p.quadraticCurveTo(48, 34.5, 55, 36); }, '#9a5034', 0.8, 0.35);
      macchia(k, 36, 56, 8, 6, '#e8584a', 0.42); macchia(k, 61, 56, 7, 6, '#c8483a', 0.35);
      macchia(k, 48, 76, 22, 7, '#5a2010', 0.6); macchia(k, 70, 52, 6, 18, '#4a1a0c', 0.4);
      tratto(k, (p) => { p.moveTo(41, 55); p.quadraticCurveTo(36, 60, 38, 66); p.moveTo(55, 55); p.quadraticCurveTo(60, 60, 58, 66); }, '#8a3a24', 1, 0.4);
      tratto(k, (p) => { p.moveTo(36, 71); p.quadraticCurveTo(48, 76, 60, 71); }, '#7a2a18', 1, 0.45);
    }, ['#3a160a', 0.7]);
    // Orecchie
    for (const s of [-1, 1]) forma(c, ell(48 + s * 22.5, 49, 3.4, 6), s < 0 ? '#d08868' : '#9a5a3e', (k) => { macchia(k, 48 + s * 22.8, 49, 1.6, 3.6, '#5a2414', 0.6); }, ['#3a160a', 0.6]);
    // Sopracciglia folte, grigie, a ciuffi
    for (const s of [-1, 1]) pennellate(c, r, 14, (q) => [48 + s * (3 + q() * 9), 40 + q() * 2.4 - (q() * 0.8)], ['#e8e2d6', '#8a8478', '#c8c2b6'], { lung: 3, ang: s < 0 ? Math.PI + 0.25 : -0.25, w: 0.9, a: 0.9 });
    occhio(c, 40, 46, { strizza: 1, verso: -1, iride: '#3a5a6a' });
    occhio(c, 56, 46, { strizza: 1, verso: 1, iride: '#3a5a6a' });
    // Naso a patata, rosso in punta
    tratto(c, (k) => { k.moveTo(47, 45); k.quadraticCurveTo(46.5, 50, 46, 53); }, '#ffd8b8', 1.2, 0.45);
    tratto(c, (k) => { k.moveTo(51, 46); k.quadraticCurveTo(52, 51, 52.5, 54); }, '#7a3420', 1, 0.35);
    forma(c, ell(48, 55, 5.4, 4.2), rad(c, 46.5, 53.5, 0.5, 6, [[0, '#f8a888'], [0.6, '#d8705a'], [1, '#a84a36']]));
    forma(c, ell(43.4, 56.5, 2, 2.2), '#c06a50'); forma(c, ell(52.6, 56.5, 2, 2.2), '#a85a42');
    macchia(c, 46.4, 53.6, 1.6, 1.2, '#ffffff', 0.7);
    forma(c, ell(45.6, 58, 1.2, 0.8), '#3a120a'); forma(c, ell(50.4, 58, 1.2, 0.8), '#3a120a');
    // Baffoni a manubrio
    const baffi = (k) => { k.moveTo(48, 58.5); k.bezierCurveTo(44, 57.5, 38, 58.5, 34, 60.5); k.bezierCurveTo(30, 62.5, 27.5, 60, 27, 56.5); k.bezierCurveTo(26.5, 62, 31, 66, 36, 65);
      k.bezierCurveTo(41, 64, 45, 63, 48, 63); k.bezierCurveTo(51, 63, 55, 64, 60, 65); k.bezierCurveTo(65, 66, 69.5, 62, 69, 56.5); k.bezierCurveTo(68.5, 60, 66, 62.5, 62, 60.5);
      k.bezierCurveTo(58, 58.5, 52, 57.5, 48, 58.5); k.closePath(); };
    forma(c, baffi, lin(c, 0, 57, 0, 66, [[0, '#f4f0e6'], [0.5, '#bdb6aa'], [1, '#6a645a']]), (k) => {
      pennellate(k, r, 40, (q) => [30 + q() * 36, 59 + q() * 5], ['#ffffff', '#7a7468'], { lung: 3.5, ang: 0, var: 0.9, w: 0.6, a: 0.5 });
    }, ['#3a342c', 0.7]);
    // Bocca che sorride, labbro sotto, mento
    tratto(c, (k) => { k.moveTo(42, 66); k.quadraticCurveTo(48, 69, 54, 66); }, '#4a1208', 1.1);
    macchia(c, 48, 68.6, 4.5, 1.5, '#c85a48', 0.7); macchia(c, 48, 71.5, 5, 2, '#f8c0a0', 0.3);
    // Il boccale di peltro con la schiuma, retto per l'ansa: l'avambraccio sale dal basso, il pugno stringe l'ansa
    const mx = 70, my = 80;
    forma(c, rett(mx, my + 3, 14, 21), lin(c, mx, 0, mx + 14, 0, [[0, '#4a4a46'], [0.25, '#dcdcd4'], [0.5, '#8a8a84'], [1, '#2a2a28']]), (k) => {
      for (const y of [my + 7, my + 20]) { tratto(k, (p) => { p.moveTo(mx, y); p.lineTo(mx + 14, y); }, '#2a2a28', 1, 0.7); tratto(k, (p) => { p.moveTo(mx, y + 1); p.lineTo(mx + 14, y + 1); }, '#e8e8e0', 0.7, 0.4); }
    }, ['#1a1a18', 0.85]);
    for (const [x, y, rr] of [[mx + 2, my + 2, 3.2], [mx + 6, my + 1, 3.6], [mx + 10.5, my + 1.5, 3.4], [mx + 13.5, my + 3, 2.4], [mx + 4, my + 4, 2.2], [mx + 12, my + 4, 2]]) forma(c, ell(x, y, rr, rr * 0.8), rad(c, x - 1, y - 1, 0.3, rr, [[0, '#ffffff'], [1, '#d6c8a8']]));
    forma(c, (k) => { k.moveTo(mx + 12.5, my + 4); k.quadraticCurveTo(mx + 14.5, my + 8, mx + 13.5, my + 11); k.quadraticCurveTo(mx + 12, my + 8, mx + 11.5, my + 5); k.closePath(); }, '#f4ecd8');
    const ansa = (d) => (k) => { k.moveTo(mx + 0.5, my + 7 + d); k.bezierCurveTo(mx - 7.5 + d, my + 7 + d, mx - 7.5 + d, my + 19 - d, mx + 0.5, my + 19 - d); };
    tratto(c, ansa(0), '#1e1e1c', 4); tratto(c, ansa(0), '#6a6a66', 2.6); tratto(c, ansa(0.8), '#c8c8c0', 0.8, 0.8);
    // Avambraccio nudo e grasso, la manica rimboccata
    forma(c, (k) => { k.moveTo(54, 121); k.bezierCurveTo(55, 113, 56.5, 106, 57.5, 99); k.lineTo(66, 99); k.bezierCurveTo(66.5, 106, 68.5, 113, 71, 121); k.closePath(); },
      lin(c, 54, 0, 71, 0, [[0, '#f0b48c'], [0.6, '#c07a54'], [1, '#7a3e22']]), (k) => { macchia(k, 58, 108, 3, 7, '#ffd8b8', 0.35); }, ['#3a160a', 0.8]);
    forma(c, (k) => { k.moveTo(51, 121); k.lineTo(52.5, 112); k.quadraticCurveTo(62, 108.5, 72.5, 112); k.lineTo(74, 121); k.closePath(); },
      lin(c, 51, 0, 74, 0, [[0, '#9a6a40'], [1, '#3a200e']]), (k) => {
        tratto(k, (p) => { p.moveTo(52.5, 113); p.quadraticCurveTo(62, 109.5, 72.5, 113); }, '#c08a58', 1.2, 0.7);
      }, ['#1e0e06', 0.8]);
    // Il pugno sull'ansa: dorso verso di noi, quattro dita che la avvolgono, il pollice sopra
    forma(c, (k) => { k.moveTo(56.5, 93); k.bezierCurveTo(56, 89, 59, 87.5, 62, 88); k.lineTo(62.5, 100.5); k.bezierCurveTo(59, 101.5, 56.5, 99.5, 56.5, 96); k.closePath(); },
      lin(c, 56, 88, 63, 101, [[0, '#f4bc94'], [1, '#a86a46']]), null, ['#3a160a', 0.85]);
    for (let i = 0; i < 4; i++) forma(c, ell(64.6, 89.6 + i * 2.9, 3.4, 1.55), lin(c, 61, 0, 68, 0, [[0, '#e8a880'], [0.6, '#d0906a'], [1, '#8a4a2e']]), null, ['#3a160a', 0.85, 0.8]);
    for (let i = 0; i < 4; i++) macchia(c, 63.6, 89 + i * 2.9, 1.6, 0.6, '#ffe0c8', 0.55);
    forma(c, ell(63.4, 87.2, 3.6, 1.5, -0.12), lin(c, 60, 86, 67, 88, [[0, '#f8c8a0'], [1, '#b07450']]), null, ['#3a160a', 0.85, 0.8]);
    corniceRitratto(c);
  },
  // Il fabbro: asciutto e duro; viso lungo, mascella quadra, arcate pesanti, occhi chiari infossati, naso rotto,
  // barba corta e ispida, capelli rasati, una cicatrice; spalle nude e nodose, grembiule di cuoio, martello in spalla.
  // Luce fredda dall'alto a sinistra, riverbero arancio della forgia da destra in basso.
  fabbro(c) {
    const r = caso(23);
    fondoRitratto(c, '#2e507e', '#0a1424', '#a8c0e0');
    c.save(); c.beginPath(); ARCO(c); c.clip(); macchia(c, 92, 112, 40, 34, '#ff7a28', 0.45); c.restore();
    const forgia = (k, x, y, rx, ry, a = 0.5) => macchia(k, x, y, rx, ry, '#ff8a34', a);
    // Spalle e braccia nude
    forma(c, (k) => { k.moveTo(4, 120); k.bezierCurveTo(3, 94, 14, 82, 36, 77); k.lineTo(60, 77); k.bezierCurveTo(82, 82, 93, 94, 92, 120); k.closePath(); },
      lin(c, 8, 78, 90, 118, [[0, '#d8a880'], [0.5, '#9a6644'], [1, '#4a2814']]), (k) => {
        macchia(k, 18, 92, 12, 9, '#f0c8a0', 0.45, -0.5); macchia(k, 78, 92, 11, 9, '#b07a54', 0.3, 0.5);
        tratto(k, (p) => { p.moveTo(30, 84); p.quadraticCurveTo(26, 96, 27, 110); p.moveTo(66, 84); p.quadraticCurveTo(70, 96, 69, 110); }, '#5a3018', 1.4, 0.4);
        forgia(k, 92, 110, 22, 26, 0.55);
        macchia(k, 30, 100, 5, 3, '#2a1a10', 0.3); macchia(k, 70, 88, 4, 3, '#2a1a10', 0.25);
      }, ['#24120a', 0.75]);
    // Camicia di cenere senza maniche e grembiule di cuoio
    forma(c, (k) => { k.moveTo(22, 120); k.lineTo(25, 84); k.quadraticCurveTo(48, 98, 71, 84); k.lineTo(74, 120); k.closePath(); },
      lin(c, 22, 0, 74, 0, [[0, '#8a867c'], [0.5, '#5e5a52'], [1, '#2e2c28']]), (k) => { forgia(k, 74, 112, 12, 16, 0.4); }, ['#1a1814', 0.7]);
    tratto(c, (k) => { k.moveTo(29, 96); k.lineTo(37, 79); k.moveTo(67, 96); k.lineTo(59, 79); }, '#3a2010', 2.2);
    forma(c, (k) => { k.moveTo(27, 120); k.lineTo(29, 95); k.quadraticCurveTo(48, 92, 67, 95); k.lineTo(69, 120); k.closePath(); },
      lin(c, 27, 92, 69, 120, [[0, '#9a6236'], [0.45, '#6a3a1c'], [1, '#2a140a']]), (k) => {
        tratto(k, (p) => { p.moveTo(30, 97.5); p.quadraticCurveTo(48, 94.5, 66, 97.5); }, '#d8a870', 0.7, 0.5);
        for (let i = 0; i < 7; i++) macchia(k, 32 + r() * 34, 100 + r() * 18, 2 + r() * 3, 1 + r() * 2, r() > 0.5 ? '#2a1408' : '#b07a48', 0.35);
        forgia(k, 70, 110, 10, 14, 0.4);
      }, ['#1e0e04', 0.8]);
    for (const [x, y] of [[31, 98], [65, 98]]) { forma(c, ell(x, y, 1.4, 1.4), '#e8d090'); c.fillStyle = '#fff8d8'; c.fillRect(x - 1, y - 1, 1, 1); }
    // Collo forte, coi tendini
    forma(c, (k) => { k.moveTo(37, 62); k.lineTo(59, 62); k.lineTo(63, 80); k.quadraticCurveTo(48, 86, 33, 80); k.closePath(); },
      lin(c, 33, 0, 63, 0, [[0, '#c08a62'], [0.6, '#8a5a3a'], [1, '#4a2614']]), (k) => {
        macchia(k, 48, 64, 14, 6, '#2a120a', 0.7);
        tratto(k, (p) => { p.moveTo(40, 66); p.lineTo(45, 82); p.moveTo(56, 66); p.lineTo(51, 82); }, '#5a2e18', 1, 0.4);
        forgia(k, 63, 76, 6, 8, 0.5);
      }, ['#24120a', 0.6]);
    // Orecchie
    for (const s of [-1, 1]) forma(c, ell(48 + s * 18.5, 44, 2.8, 5.6), s < 0 ? '#c08a62' : '#8a5236', (k) => { macchia(k, 48 + s * 18.7, 44, 1.2, 3.4, '#4a1e0e', 0.6); if (s > 0) forgia(k, 68, 46, 3, 5, 0.6); }, ['#24120a', 0.6]);
    // Testa: lunga, mascella quadra
    const testa = (k) => { k.moveTo(48, 17); k.bezierCurveTo(60, 17, 66, 25, 66, 37); k.bezierCurveTo(66, 47, 66.5, 55, 64.5, 61); k.bezierCurveTo(62, 69, 56, 74, 48, 74);
      k.bezierCurveTo(40, 74, 34, 69, 31.5, 61); k.bezierCurveTo(29.5, 55, 30, 47, 30, 37); k.bezierCurveTo(30, 25, 36, 17, 48, 17); k.closePath(); };
    forma(c, testa, '#b88058', (k) => {
      k.fillStyle = lin(k, 30, 20, 66, 40, [[0, '#f0c8a0', 0.5], [0.5, '#b88058', 0], [1, '#3a1a0a', 0.55]]); k.fillRect(0, 0, RW, RH);
      macchia(k, 48, 34, 13, 4, '#f8d8b0', 0.35);
      macchia(k, 40, 51, 5.5, 2.6, '#f0c098', 0.4); macchia(k, 57, 51, 5, 2.6, '#c08a62', 0.3);
      macchia(k, 38, 59, 5, 5, '#5a2a14', 0.35); macchia(k, 59, 59, 5, 5, '#3a1a0a', 0.4);
      forgia(k, 66, 58, 5, 14, 0.55);
      macchia(k, 55, 30, 5, 2, '#2a1a10', 0.28); macchia(k, 60, 53, 4, 3, '#2a1a10', 0.25);
    }, ['#24100a', 0.75]);
    // Capelli rasati
    forma(c, (k) => { k.moveTo(30, 37); k.bezierCurveTo(30, 23, 37, 16, 48, 16); k.bezierCurveTo(59, 16, 66, 23, 66, 37); k.bezierCurveTo(64.5, 31, 61, 28, 57, 28);
      k.bezierCurveTo(52, 26.5, 44, 26.5, 39, 28); k.bezierCurveTo(35, 28, 31.5, 31, 30, 37); k.closePath(); },
      lin(c, 30, 16, 66, 34, [[0, '#4a4038'], [1, '#141008']]), (k) => {
        for (let i = 0; i < 120; i++) { k.fillStyle = r() > 0.5 ? 'rgba(10,8,6,0.6)' : 'rgba(120,96,76,0.35)'; k.fillRect(Math.floor(30 + r() * 36), Math.floor(16 + r() * 18), 1, 1); }
        macchia(k, 40, 21, 6, 3, '#8a7a6a', 0.35);
      }, ['#0a0604', 0.6]);
    // Arcate pesanti e sopracciglia dritte, aggrottate
    macchia(c, 40, 41.5, 7.5, 3, '#2a1008', 0.55); macchia(c, 56, 41.5, 7.5, 3, '#2a1008', 0.6);
    tratto(c, (k) => { k.moveTo(34.5, 37.6); k.lineTo(45.5, 39.2); k.moveTo(61.5, 37.6); k.lineTo(50.5, 39.2); }, '#140c08', 2);
    tratto(c, (k) => { k.moveTo(46.5, 37.5); k.lineTo(47, 40); k.moveTo(49.5, 37.5); k.lineTo(49, 40); }, '#6a3a22', 0.7, 0.5);
    occhio(c, 40.5, 43.5, { iride: '#4e6e7c', verso: 1, incavo: 0.6 });
    occhio(c, 55.5, 43.5, { iride: '#4e6e7c', verso: 1, incavo: 0.65 });
    // Naso lungo, rotto: gobba e punta storta
    tratto(c, (k) => { k.moveTo(47.2, 42); k.lineTo(48.6, 46.5); k.lineTo(47.6, 52); }, '#f0c49c', 1.3, 0.55);
    tratto(c, (k) => { k.moveTo(50.3, 43); k.lineTo(51.4, 47); k.lineTo(51, 53); }, '#4a1e0e', 1, 0.45);
    forma(c, ell(48.6, 54.5, 3.4, 2.4), rad(c, 47.6, 53.6, 0.4, 4, [[0, '#e0a47c'], [1, '#9a5a38']]));
    forma(c, ell(46.6, 55.8, 1, 0.7), '#2a0e06'); forma(c, ell(50.8, 55.8, 1, 0.7), '#2a0e06');
    macchia(c, 48.6, 57.6, 4, 1.4, '#3a1408', 0.45);
    // Cicatrice sulla guancia sinistra
    tratto(c, (k) => { k.moveTo(35.5, 45); k.lineTo(38.5, 54.5); }, '#5a2414', 1.4, 0.4);
    tratto(c, (k) => { k.moveTo(35, 45); k.lineTo(38, 54.5); }, '#f0c0aa', 0.8, 0.8);
    // Barba corta e ispida sulla mascella, baffi radi, bocca dura
    const barba = (k) => { k.moveTo(31, 52); k.bezierCurveTo(32, 63, 37, 73.5, 48, 75); k.bezierCurveTo(59, 73.5, 64, 63, 65.5, 52); k.bezierCurveTo(63, 58, 60, 61, 56, 61);
      k.bezierCurveTo(53, 58.8, 43, 58.8, 40, 61); k.bezierCurveTo(36, 61, 33, 58, 31, 52); k.closePath(); };
    forma(c, barba, 'rgba(34,26,20,0.82)', (k) => {
      for (let i = 0; i < 260; i++) { const x = 30 + r() * 36, y = 52 + r() * 24; k.fillStyle = r() > 0.6 ? 'rgba(8,6,4,0.85)' : r() > 0.5 ? 'rgba(90,70,54,0.6)' : 'rgba(150,104,74,0.35)'; k.fillRect(Math.floor(x), Math.floor(y), 1, 1); }
      forgia(k, 64, 64, 4, 8, 0.4);
    });
    forma(c, (k) => { k.moveTo(41, 61); k.quadraticCurveTo(48, 58.4, 55, 61); k.quadraticCurveTo(51.5, 62.6, 48, 62.2); k.quadraticCurveTo(44.5, 62.6, 41, 61); k.closePath(); }, 'rgba(24,18,14,0.85)');
    tratto(c, (k) => { k.moveTo(43, 64.6); k.lineTo(53, 64.4); }, '#1a0804', 1.1);
    macchia(c, 48, 66.4, 3.6, 1, '#9a6a52', 0.5);
    // Il martello in spalla: il manico scende davanti al petto, il pugno lo stringe, l'avambraccio sale da destra in basso
    const manico = (d) => (k) => { k.moveTo(63 + d, 121); k.lineTo(77.5 + d, 60); };
    tratto(c, manico(0), '#2a1608', 4.6); tratto(c, manico(0), '#a8743e', 3); tratto(c, manico(-0.6), '#e0b070', 0.8, 0.7);
    forma(c, (k) => { k.moveTo(69, 121); k.bezierCurveTo(69.5, 113, 70, 106, 70.5, 99); k.lineTo(79.5, 98); k.bezierCurveTo(81.5, 105, 83.5, 113, 85, 121); k.closePath(); },
      lin(c, 69, 0, 85, 0, [[0, '#d0986e'], [0.5, '#9a6442'], [1, '#4a2614']]), (k) => {
        macchia(k, 74, 108, 3, 8, '#f0c8a0', 0.35);
        tratto(k, (p) => { p.moveTo(76, 101); p.quadraticCurveTo(75, 110, 77, 120); }, '#5a2e18', 0.8, 0.5);
        macchia(k, 85, 112, 6, 12, '#ff8a34', 0.55);
      }, ['#24120a', 0.85]);
    // Il pugno attorno al manico: dorso a destra, dita di traverso, pollice sopra
    const rot = -0.24, gx = 70.6, gy = 94;
    forma(c, ell(gx + 5.2, gy + 0.6, 3.6, 6, rot), lin(c, gx + 2, gy - 6, gx + 9, gy + 6, [[0, '#c08a62'], [1, '#6a3a1e']]), (k) => { macchia(k, gx + 8, gy + 2, 3, 5, '#ff8a34', 0.5); }, ['#24100a', 0.85]);
    for (let i = 0; i < 4; i++) {
      const fy = gy - 4.2 + i * 2.8, fx = gx + 1.4 - (fy - gy) * Math.tan(-rot);
      forma(c, ell(fx, fy, 3.8, 1.5, rot), lin(c, fx - 4, 0, fx + 4, 0, [[0, '#d8a47a'], [0.6, '#b07a54'], [1, '#5a2e16']]), null, ['#24100a', 0.85, 0.8]);
      macchia(c, fx - 1.2, fy - 0.5, 1.5, 0.6, '#f8d0a8', 0.5);
    }
    forma(c, ell(gx + 0.8, gy - 6.4, 3.4, 1.4, -0.5), lin(c, gx - 2, gy - 8, gx + 4, gy - 5, [[0, '#e0aa80'], [1, '#8a5232']]), null, ['#24100a', 0.85, 0.8]);
    // La testa del martello, dentro la cornice
    c.save(); c.translate(77.5, 59); c.rotate(-0.24);
    forma(c, rett(-8, -4, 14, 8), lin(c, 0, -4, 0, 4, [[0, '#9a9a98'], [0.3, '#5a5a5a'], [1, '#1e1e20']]), (k) => {
      tratto(k, (p) => { p.moveTo(-8, -3.2); p.lineTo(6, -3.2); }, '#e8eef4', 0.8, 0.8);
      macchia(k, 4, 3.4, 5, 2.6, '#ff8a34', 0.55);
    }, ['#0a0a0c', 0.9]);
    forma(c, rett(5.5, -5, 2.6, 10), lin(c, 0, -5, 0, 5, [[0, '#8a8a88'], [1, '#2a2a2a']]), null, ['#0a0a0c', 0.9]);
    c.restore();
    corniceRitratto(c);
  },
};
const _ritratti = new Map();
/** Il ritratto di un mestiere come URL d'immagine (dipinto una volta e tenuto); null se il mestiere non ne ha (ancora). */
export function ritrattoMiniatura(ruolo) {
  if (!RITRATTI[ruolo]) return null;
  if (_ritratti.has(ruolo)) return _ritratti.get(ruolo);
  const t = tela(RW, RH), c = t.getContext('2d', { willReadFrequently: true });
  RITRATTI[ruolo](c);
  rifinisci(c, RW, RH, 24, 0.8);
  const url = t.toDataURL();
  _ritratti.set(ruolo, url);
  return url;
}
export const MISURE_RITRATTO = { w: RW, h: RH };

// ─── La luce dell'ora ────────────────────────────────────────────────────────────────────────────────────────────
// [ora, cielo alto, cielo basso, colore del sole, forza, velatura del paesaggio]
const ORE = [
  [0, '#060a1c', '#141c3a', '#8a96c8', 0.0, '#2a3460'], [4.6, '#0a1230', '#262a50', '#8a96c8', 0.0, '#303860'],
  [6, '#3a4070', '#f09a68', '#ffb070', 0.5, '#c89090'], [8, '#5a8ac8', '#f0dcb4', '#ffe8c0', 0.9, '#f0e8e0'],
  [12, '#3a6aae', '#bcd4ee', '#fff8ea', 1.0, '#ffffff'], [16.5, '#4676b4', '#e8dcc0', '#ffe8c8', 0.95, '#fff2e4'],
  [18.6, '#5a3450', '#f6a460', '#ff9a50', 0.7, '#f0b088'], [20, '#262248', '#9a4a48', '#c87050', 0.2, '#7a5a78'],
  [21.5, '#08102a', '#1e2248', '#8a96c8', 0.0, '#34406a'], [24, '#060a1c', '#141c3a', '#8a96c8', 0.0, '#2a3460'],
];
export function luceDellOra(ora) {
  const o = ((ora % 24) + 24) % 24;
  let i = 0;
  while (i < ORE.length - 2 && ORE[i + 1][0] <= o) i++;
  const A = ORE[i], B = ORE[i + 1], t = (o - A[0]) / Math.max(1e-6, B[0] - A[0]);
  const m = (k) => mixc(hex(A[k]), hex(B[k]), t);
  const giorno = o >= 5.8 && o < 19.8, arco = giorno ? (o - 5.8) / 14 : (((o - 19.8) + 24) % 24) / 10;
  return { o, alto: m(1), basso: m(2), sole: m(3), forza: lerp(A[4], B[4], t), velo: m(5), giorno, arco };
}

// ─── Vignette ────────────────────────────────────────────────────────────────────────────────────────────────────
const VW = 240, VH = 136;   // pixel veri; a schermo ×2
/** Il cielo dell'ora su tutta la tela: gradiente, sole o luna con l'alone, stelle, nuvole lumeggiate. */
function dipingiCielo(c, L, sx, sy, orizzonte, nuvole) {
  c.fillStyle = lin(c, 0, 0, 0, orizzonte, [[0, L.alto], [0.75, mixc(L.alto, L.basso, 0.6)], [1, L.basso]]); c.fillRect(0, 0, VW, VH);
  if (L.giorno) {
    macchia(c, sx, sy, 60, 46, mixc(L.sole, [1, 1, 1], 0.3), 0.45 * L.forza + 0.1);
    macchia(c, sx, sy, 14, 14, mixc(L.sole, [1, 1, 1], 0.6), 0.8);
    forma(c, ell(sx, sy, 4.2, 4.2), toHex(mixc(L.sole, [1, 1, 0.94], 0.75)));
  } else {
    const r = caso(5);
    for (let i = 0; i < 70; i++) { const x = r() * VW, y = r() * orizzonte * 0.9, b = r(); c.fillStyle = `rgba(230,232,255,${0.3 + b * 0.6})`; c.fillRect(Math.floor(x), Math.floor(y), 1, 1); }
    macchia(c, sx, sy, 22, 22, '#8a9ad0', 0.25);
    forma(c, ell(sx, sy, 4, 4), '#ece8d8'); forma(c, ell(sx + 1.8, sy - 1, 3.4, 3.4), toHex(mixc(L.alto, L.basso, 0.2)));
  }
  // Nuvole: grappoli di macchie, chiare dalla parte del sole
  const lato = L.giorno ? (sx < VW / 2 ? -1 : 1) : 0;
  const ombra = mixc(L.basso, [0.4, 0.42, 0.52], 0.45), luce = L.giorno ? mixc(L.sole, [1, 1, 1], 0.55) : mixc(L.alto, [0.5, 0.52, 0.66], 0.35);
  for (const [nx, ny, ns] of nuvole) {
    const r = caso(nx * 7 + ny);
    for (let i = 0; i < 9; i++) {
      const x = nx + (r() - 0.5) * 30 * ns, y = ny + (r() - 0.5) * 5 * ns, rr = (4 + r() * 5) * ns;
      macchia(c, x, y + 1.5, rr * 1.2, rr * 0.7, ombra, L.giorno ? 0.55 : 0.4);
      macchia(c, x + lato * rr * 0.3, y - rr * 0.2, rr, rr * 0.55, luce, L.giorno ? 0.7 : 0.25);
    }
  }
}
/** Ombra morbida per terra, allungata lontano dal sole. */
function ombraPortata(c, x, y, alt, L, dens = 0.4) {
  if (!L.giorno) { macchia(c, x, y, alt * 0.4, 1.6, '#000000', 0.25); return; }
  const elev = Math.max(0.12, Math.sin(L.arco * Math.PI)), dir = L.arco < 0.5 ? 1 : -1;
  const lung = Math.min(70, alt / Math.tan(elev * 1.2) * 0.55);
  macchia(c, x + dir * lung * 0.5, y + 0.5, Math.max(alt * 0.35, lung * 0.55), 2 + alt * 0.06, '#1a1430', dens * (0.5 + L.forza * 0.5));
}

const VIGNETTE = {
  // I campi di grano alla mietitura: colline nella foschia, un filare d'alberi, il campo mietuto con i covoni a sinistra,
  // il grano in piedi a destra, la contadina china con il falcetto sul confine.
  campi: {
    orizzonte: 62,
    nuvole: [[44, 14, 1], [150, 22, 0.8], [204, 10, 0.9], [100, 34, 0.6]],
    sole: (L) => (L.giorno ? [16 + (VW - 32) * L.arco, 58 - Math.sin(L.arco * Math.PI) * 48] : [60 + L.arco * 120, 22]),
    ombre: [[34, 94, 18], [56, 90, 15], [80, 98, 20], [122, 121, 42], [178, 66, 22], [192, 64, 18], [206, 66, 20]],
    base(c) {
      const r = caso(31);
      // Colline lontane e vicine
      forma(c, (k) => { k.moveTo(0, 58); k.bezierCurveTo(40, 44, 76, 48, 112, 54); k.bezierCurveTo(150, 46, 196, 40, 240, 50); k.lineTo(240, 70); k.lineTo(0, 70); k.closePath(); },
        lin(c, 0, 42, 0, 66, [[0, '#8aa0aa'], [1, '#6e8a7a']]));
      forma(c, (k) => { k.moveTo(0, 64); k.bezierCurveTo(50, 55, 100, 62, 150, 59); k.bezierCurveTo(190, 56, 220, 59, 240, 57); k.lineTo(240, 72); k.lineTo(0, 72); k.closePath(); },
        lin(c, 0, 55, 0, 70, [[0, '#6a8a4a'], [1, '#4a6a32']]), (k) => {
          for (let i = 0; i < 6; i++) macchia(k, r() * VW, 60 + r() * 6, 20 + r() * 20, 2, r() > 0.5 ? '#8aa058' : '#3a5a28', 0.4);
        });
      // Filare d'alberi
      for (const [tx, ty, ts] of [[178, 66, 1], [192, 64, 0.85], [206, 66, 1], [24, 67, 0.75]]) {
        forma(c, rett(tx - 1, ty - 9 * ts, 2, 9 * ts), '#3a2a1a');
        for (let i = 0; i < 12; i++) { const a = r() * Math.PI * 2, d = r() * 6 * ts; macchia(c, tx + Math.cos(a) * d, ty - 13 * ts + Math.sin(a) * d * 0.8, 5.5 * ts, 4.5 * ts, '#2a4420', 0.9); }
        for (let i = 0; i < 9; i++) { const a = r() * Math.PI * 2, d = r() * 5 * ts; macchia(c, tx - 1.5 * ts + Math.cos(a) * d, ty - 15 * ts + Math.sin(a) * d * 0.7, 3.6 * ts, 3 * ts, '#5a7e36', 0.75); }
        for (let i = 0; i < 6; i++) macchia(c, tx - 3 * ts + r() * 4, ty - 17 * ts + r() * 4, 2 * ts, 1.6 * ts, '#9ab85a', 0.6);
      }
      // Il campo mietuto: stoppie in prospettiva
      forma(c, rett(0, 68, VW, 68), lin(c, 0, 68, 0, 136, [[0, '#d8c07a'], [0.4, '#c8a04a'], [1, '#a8782a']]), (k) => {
        for (let i = 0; i < 16; i++) { const y = 68 + Math.pow(i / 16, 1.6) * 68; tratto(k, (p) => { p.moveTo(0, y); p.lineTo(VW, y - 2); }, i % 2 ? '#e8d08a' : '#8a6420', 0.6 + i * 0.08, 0.35); }
        for (let i = 0; i < 400; i++) { const y = 70 + Math.pow(r(), 0.7) * 66, x = r() * VW, l = 0.6 + (y - 68) / 22;
          tratto(k, (p) => { p.moveTo(x, y); p.lineTo(x + (r() - 0.5) * 0.6, y - l); }, r() > 0.4 ? '#f0d890' : '#7a5a1e', 0.6, 0.55); }
      });
      // Il grano in piedi, a destra: massa con le spighe in cima
      const fronte = (x) => 78 + (x - 140) * 0.06 + Math.sin(x * 0.3) * 0.6;
      forma(c, (k) => { k.moveTo(138, 136); k.lineTo(138, fronte(138)); for (let x = 138; x <= 240; x += 3) k.lineTo(x, fronte(x) - (x % 6 ? 0 : 1.2)); k.lineTo(240, 136); k.closePath(); },
        lin(c, 0, 76, 0, 136, [[0, '#f4d670'], [0.25, '#d8a83a'], [1, '#8a5a18']]), (k) => {
          for (let i = 0; i < 520; i++) { const x = 138 + r() * 102, y = fronte(x) + r() * 58;
            tratto(k, (p) => { p.moveTo(x, y); p.lineTo(x + 0.4, y + 3 + r() * 3); }, r() > 0.55 ? '#fbe08a' : r() > 0.3 ? '#a8701e' : '#6a4410', 0.7, 0.6); }
          for (let x = 139; x < 240; x += 2) forma(k, ell(x + r(), fronte(x) + 0.5 + r(), 0.9, 2.2, 0.2), r() > 0.5 ? '#fff0a8' : '#e8c058');
        });
      // Covoni legati
      for (const [cx, cy, s] of [[34, 94, 1], [56, 90, 0.85], [80, 98, 1.1]]) {
        forma(c, (k) => { k.moveTo(cx - 8 * s, cy); k.quadraticCurveTo(cx - 7 * s, cy - 12 * s, cx - 2.5 * s, cy - 20 * s); k.quadraticCurveTo(cx, cy - 23 * s, cx + 2.5 * s, cy - 20 * s);
          k.quadraticCurveTo(cx + 7 * s, cy - 12 * s, cx + 8 * s, cy); k.closePath(); },
          lin(c, cx - 8 * s, 0, cx + 8 * s, 0, [[0, '#f6dc84'], [0.5, '#d4a440'], [1, '#8a5c18']]), (k) => {
            pennellate(k, r, 40, (q) => [cx + (q() - 0.5) * 15 * s, cy - q() * 22 * s], ['#fff0a0', '#8a5a18'], { lung: 5 * s, ang: -Math.PI / 2, var: 0.5, w: 0.6, a: 0.55 });
            forma(k, rett(cx - 8 * s, cy - 12 * s, 16 * s, 1.8 * s), '#6a3e12');
          }, ['#5a3a10', 0.6]);
      }
      // Il mietitore
      mietitore(c, 112, 121);
      // Primo piano: stoppie alte
      for (let i = 0; i < 90; i++) { const x = r() * VW, y = 128 + r() * 8; tratto(c, (p) => { p.moveTo(x, y); p.lineTo(x + (r() - 0.5) * 2, y - 4 - r() * 4); }, r() > 0.5 ? '#f8e098' : '#8a5a18', 0.8, 0.8); }
    },
  },
  // La taverna: parete d'intonaco con le travi, finestra ad arco nello sguincio, focolare di pietra con la cappa e il
  // fuoco, mensola con le brocche, la tavola con scodella, boccale, pane e candela; un avventore seduto che mangia.
  taverna: {
    finestra: (k) => { k.moveTo(28, 72); k.lineTo(28, 42); k.arc(43, 42, 15, Math.PI, 0); k.lineTo(58, 72); k.closePath(); },
    base(c) {
      const r = caso(47);
      // Parete d'intonaco, chiazze e crepe
      forma(c, rett(0, 0, VW, 104), lin(c, 0, 0, 0, 104, [[0, '#a89a80'], [1, '#c8b898']]), (k) => {
        for (let i = 0; i < 60; i++) macchia(k, r() * VW, r() * 104, 6 + r() * 14, 3 + r() * 8, r() > 0.5 ? '#8a7a60' : '#ddd0b0', 0.25);
        tratto(k, (p) => { p.moveTo(120, 30); p.lineTo(124, 38); p.lineTo(122, 44); }, '#6a5a44', 0.7, 0.5);
      });
      // Travi del soffitto e montanti
      forma(c, rett(0, 0, VW, 12), lin(c, 0, 0, 0, 12, [[0, '#2a1a0e'], [1, '#5a3a20']]), (k) => { for (let i = 0; i < 12; i++) tratto(k, (p) => { const y = r() * 12; p.moveTo(r() * VW, y); p.lineTo(r() * VW, y); }, '#2a1a0e', 0.6, 0.5); }, ['#140a04', 0.9]);
      for (const x of [8, 100]) forma(c, rett(x, 12, 9, 92), lin(c, x, 0, x + 9, 0, [[0, '#7a5232'], [0.4, '#5a3a20'], [1, '#2a1a0c']]), (k) => {
        for (let i = 0; i < 6; i++) tratto(k, (p) => { const xx = x + 1 + r() * 7; p.moveTo(xx, 12); p.lineTo(xx + r() - 0.5, 104); }, '#2a1a0c', 0.5, 0.5); }, ['#140a04', 0.9]);
      forma(c, rett(0, 96, VW, 8), lin(c, 0, 96, 0, 104, [[0, '#6a4428'], [1, '#2e1c0e']]), null, ['#140a04', 0.8]);
      // Finestra: sguincio in ombra, telaio a croce (il vetro resta vuoto per il cielo)
      forma(c, (k) => { k.moveTo(22, 76); k.lineTo(22, 42); k.arc(43, 42, 21, Math.PI, 0); k.lineTo(64, 76); k.closePath(); },
        lin(c, 22, 0, 64, 0, [[0, '#6a5a44'], [0.2, '#8a7a5e'], [0.8, '#b8a888'], [1, '#d0c0a0']]), null, ['#4a3a28', 0.7]);
      c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); this.finestra(c); c.fill(); c.restore();
      tratto(c, (k) => { this.finestra(k); }, '#2a1a0c', 2.2);
      tratto(c, (k) => { k.moveTo(43, 27); k.lineTo(43, 72); k.moveTo(28, 52); k.lineTo(58, 52); }, '#2a1a0c', 2);
      forma(c, rett(20, 72, 46, 5), lin(c, 0, 72, 0, 77, [[0, '#8a6a44'], [1, '#3a2614']]), null, ['#1e1208', 0.8]);
      // Mensola con brocche e una treccia d'aglio appesa
      forma(c, rett(112, 46, 40, 4), lin(c, 0, 46, 0, 50, [[0, '#7a5232'], [1, '#2e1c0e']]), null, ['#140a04', 0.8]);
      for (const [x, h, col] of [[118, 12, '#a85a30'], [128, 9, '#7a7a6a'], [137, 14, '#8a4a24'], [146, 8, '#c8b898']]) {
        forma(c, (k) => { k.moveTo(x - 3, 46); k.quadraticCurveTo(x - 4.6, 46 - h * 0.5, x - 1.6, 46 - h); k.lineTo(x + 1.6, 46 - h); k.quadraticCurveTo(x + 4.6, 46 - h * 0.5, x + 3, 46); k.closePath(); },
          lin(c, x - 4, 0, x + 4, 0, [[0, toHex(mixc(hex(col), [1, 1, 1], 0.35))], [0.5, col], [1, toHex(mixc(hex(col), [0, 0, 0], 0.55))]]), null, ['#1e1208', 0.8]);
      }
      tratto(c, (k) => { k.moveTo(86, 12); k.lineTo(86, 22); }, '#3a2a1a', 0.8);
      for (let i = 0; i < 7; i++) forma(c, ell(85 + (i % 2) * 2.4, 24 + i * 3.4, 2.4, 2.1), rad(c, 84 + (i % 2) * 2.4, 23 + i * 3.4, 0.3, 2.6, [[0, '#fffaf0'], [1, '#bcae94']]), null, ['#6a5a44', 0.6]);
      // Pavimento di lastre in prospettiva
      forma(c, rett(0, 104, VW, 32), lin(c, 0, 104, 0, 136, [[0, '#5a4a3a'], [1, '#2e241a']]), (k) => {
        for (let i = 0; i < 4; i++) { const y = 104 + Math.pow((i + 1) / 4, 1.4) * 32; tratto(k, (p) => { p.moveTo(0, y); p.lineTo(VW, y); }, '#1e160e', 0.8, 0.7); }
        for (let x = -200; x < 440; x += 26) tratto(k, (p) => { p.moveTo(120 + (x - 120) * 0.55, 104); p.lineTo(x, 136); }, '#1e160e', 0.8, 0.6);
        for (let i = 0; i < 30; i++) macchia(k, r() * VW, 106 + r() * 30, 8, 2, r() > 0.5 ? '#7a6a54' : '#1e160e', 0.25);
      });
      // Il focolare: conci di pietra, cappa, bocca nera, ceppi
      forma(c, (k) => { k.moveTo(166, 104); k.lineTo(166, 50); k.lineTo(160, 40); k.lineTo(236, 40); k.lineTo(230, 50); k.lineTo(230, 104); k.closePath(); }, '#7a7064', (k) => {
        for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
          const bx = 160 + col * 12 - (row % 2) * 6, by = 40 + row * 8;
          k.fillStyle = lin(k, bx, by, bx + 12, by + 8, [[0, ['#a8a090', '#9a9282', '#b0a898'][(row + col) % 3]], [1, ['#5a524a', '#6a6258', '#4e4840'][(row * col) % 3]]]);
          k.fillRect(bx + 0.5, by + 0.5, 11, 7);
          tratto(k, (p) => { p.moveTo(bx + 1, by + 1); p.lineTo(bx + 11, by + 1); }, '#d8d0c0', 0.6, 0.5);
        }
      }, ['#2a241e', 0.9]);
      forma(c, rett(158, 48, 80, 4), lin(c, 0, 48, 0, 52, [[0, '#c0b8a8'], [1, '#4a443c']]), null, ['#1e1a16', 0.9]);
      forma(c, (k) => { k.moveTo(176, 104); k.lineTo(176, 70); k.quadraticCurveTo(198, 62, 220, 70); k.lineTo(220, 104); k.closePath(); }, rad(c, 198, 100, 2, 36, [[0, '#3a1a0a'], [1, '#0a0604']]), null, ['#1a1410', 0.9]);
      for (const [x0, x1, y] of [[180, 214, 100], [184, 210, 97]]) {
        tratto(c, (k) => { k.moveTo(x0, y); k.lineTo(x1, y - 1); }, '#1e0e06', 3.4);
        tratto(c, (k) => { k.moveTo(x0, y - 1); k.lineTo(x1, y - 2); }, '#8a4a20', 1, 0.8);
      }
      // L'avventore seduto di profilo, dietro la tavola (gambe sotto, busto, testa)
      avventore(c, 56, 99, 'dietro');
      // La tavola in prospettiva con le gambe
      forma(c, (k) => { k.moveTo(72, 90); k.lineTo(158, 90); k.lineTo(166, 99); k.lineTo(64, 99); k.closePath(); }, lin(c, 0, 90, 0, 99, [[0, '#9a6a3e'], [1, '#6a4222']]), (k) => {
        for (let i = 0; i < 8; i++) tratto(k, (p) => { const y = 91 + i; p.moveTo(64, y + r() * 0.5); p.lineTo(166, y + r() * 0.5); }, r() > 0.5 ? '#b8885a' : '#4a2e16', 0.5, 0.45);
      }, ['#1e1208', 0.9]);
      forma(c, rett(64, 99, 102, 4), lin(c, 0, 99, 0, 103, [[0, '#5a3820'], [1, '#2a1a0c']]), null, ['#140a04', 0.9]);
      for (const lx of [70, 156]) forma(c, rett(lx, 103, 5, 26), lin(c, lx, 0, lx + 5, 0, [[0, '#6a4426'], [1, '#2a1a0c']]), null, ['#140a04', 0.9]);
      macchia(c, 115, 130, 56, 4, '#000000', 0.45);
      // Sulla tavola: scodella, boccale, pane, coltello, candela
      forma(c, (k) => { k.moveTo(84, 90); k.quadraticCurveTo(85, 96, 92, 96); k.quadraticCurveTo(99, 96, 100, 90); k.closePath(); }, lin(c, 84, 0, 100, 0, [[0, '#e0d4bc'], [1, '#7a6e5a']]), null, ['#2a2014', 0.8]);
      forma(c, ell(92, 90, 8, 2.2), '#8a5a24', (k) => { macchia(k, 90, 89.6, 4, 1.2, '#c08040', 0.7); }, ['#3a2410', 0.7]);
      forma(c, rett(108, 79, 8, 12), lin(c, 108, 0, 116, 0, [[0, '#5a5a56'], [0.3, '#d0d0c8'], [1, '#3a3a38']]), (k) => { tratto(k, (p) => { p.moveTo(108, 82); p.lineTo(116, 82); }, '#2a2a28', 0.7, 0.7); }, ['#1a1a18', 0.85]);
      tratto(c, (k) => { k.moveTo(116, 81); k.quadraticCurveTo(120, 85, 116, 89); }, '#3a3a38', 1.6);
      forma(c, (k) => { k.moveTo(124, 92); k.bezierCurveTo(124, 84, 144, 84, 144, 92); k.closePath(); }, lin(c, 0, 84, 0, 92, [[0, '#e8b060'], [0.5, '#b8782e'], [1, '#6a3e14']]), (k) => {
        tratto(k, (p) => { p.moveTo(128, 88); p.lineTo(131, 86); p.moveTo(134, 88.5); p.lineTo(137, 86); p.moveTo(139, 89); p.lineTo(141, 87.5); }, '#f8e0a8', 0.8, 0.8);
      }, ['#3a2008', 0.85]);
      tratto(c, (k) => { k.moveTo(100, 95); k.lineTo(108, 93.5); }, '#c8c8c0', 1);
      forma(c, rett(149, 77, 4, 14), lin(c, 149, 0, 153, 0, [[0, '#fff8e0'], [1, '#b8a880']]), null, ['#5a4a30', 0.7]);
      forma(c, ell(151, 91, 4, 1.4), '#5a5a56', null, ['#1a1a18', 0.8]);
      avventore(c, 56, 99, 'davanti');
    },
    // Il fuoco e la candela si dipingono sopra la luce (fanno luce, non la ricevono)
    fiamme(c, o) {
      const r = caso(Math.floor(o * 12) + 3);
      macchia(c, 198, 96, 26, 14, '#ff7a20', 0.55);
      for (const [fx, fh, fw] of [[188, 22, 6], [196, 28, 7], [204, 20, 6], [192, 15, 4], [208, 13, 4]]) {
        const h = fh * (0.85 + r() * 0.3), sway = (r() - 0.5) * 3;
        const f = (k) => { k.moveTo(fx - fw, 99); k.bezierCurveTo(fx - fw, 99 - h * 0.5, fx - fw * 0.2 + sway, 99 - h * 0.7, fx + sway, 99 - h); k.bezierCurveTo(fx + fw * 0.4 + sway, 99 - h * 0.6, fx + fw, 99 - h * 0.4, fx + fw, 99); k.closePath(); };
        forma(c, f, lin(c, 0, 99 - h, 0, 99, [[0, '#ff6a1a', 0.2], [0.35, '#ff8a20'], [0.75, '#ffd060'], [1, '#fff4c0']]));
      }
      macchia(c, 151, 72, 3, 6, '#ffd060', 0.6);
      forma(c, (k) => { k.moveTo(151, 77); k.quadraticCurveTo(149, 73, 151, 69); k.quadraticCurveTo(153, 73, 151, 77); k.closePath(); }, lin(c, 0, 69, 0, 77, [[0, '#ff9a30'], [0.6, '#ffe080'], [1, '#fffbe0']]));
    },
  },
};

/** I campi all'ora: cielo, paesaggio, ombre, velatura dell'ora. */
function luceCampi(V, c, base, tmp, L) {
  const [sx, sy] = V.sole(L);
  dipingiCielo(c, L, sx, sy, V.orizzonte, V.nuvole);
  const t = tmp.getContext('2d');
  t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, VW, VH); t.drawImage(base, 0, 0);
  t.globalCompositeOperation = 'source-atop';
  for (const [x, y, h] of V.ombre) ombraPortata(t, x, y, h, L);
  if (L.giorno) macchia(t, sx, V.orizzonte + 6, 120, 30, mixc(L.sole, [1, 1, 1], 0.3), 0.22 * L.forza);
  t.fillStyle = lin(t, 0, V.orizzonte - 22, 0, V.orizzonte + 14, [[0, L.basso, 0.55], [1, L.basso, 0]]); t.fillRect(0, 0, VW, VH);
  // Velatura dell'ora (moltiplica): bianca a mezzogiorno, arancio al tramonto, blu di notte
  t.globalCompositeOperation = 'multiply'; t.fillStyle = rgba(L.velo); t.fillRect(0, 0, VW, VH);
  t.globalCompositeOperation = 'destination-in'; t.drawImage(base, 0, 0);
  t.globalCompositeOperation = 'source-over';
  c.drawImage(tmp, 0, 0);
}
/** La taverna all'ora: il cielo nella finestra; dentro, la luce del giorno che entra o il buio, il fuoco e la candela. */
function luceTaverna(V, c, base, tmp, L) {
  const fx = 30 + L.arco * 26;
  c.save(); c.beginPath(); V.finestra(c); c.clip(); dipingiCielo(c, L, fx, L.giorno ? 58 - Math.sin(L.arco * Math.PI) * 26 : 38, 74, [[36, 48, 0.5]]); c.restore();
  const t = tmp.getContext('2d');
  // La mappa della luce: ambiente (dal giorno fuori) + fuoco + candela + la finestra
  const fuori = L.giorno ? 0.35 + 0.4 * L.forza : 0.06;
  const amb = mixc([0.16, 0.13, 0.2], mixc(L.velo, [0.9, 0.86, 0.8], 0.4), fuori);
  t.globalCompositeOperation = 'source-over'; t.fillStyle = rgba(amb); t.fillRect(0, 0, VW, VH);
  t.globalCompositeOperation = 'lighter';
  const fiamma = 0.9 + 0.1 * Math.sin(L.o * 17);
  t.fillStyle = rad(t, 196, 92, 4, 120, [[0, '#ffb060', 0.95 * fiamma], [0.35, '#d86a2a', 0.45], [1, '#000000', 0]]); t.fillRect(0, 0, VW, VH);
  t.fillStyle = rad(t, 151, 72, 2, 48, [[0, '#ffd890', 0.75], [0.5, '#b8783a', 0.25], [1, '#000000', 0]]); t.fillRect(0, 0, VW, VH);
  if (L.giorno) { t.fillStyle = rad(t, 43, 56, 4, 90, [[0, mixc(L.velo, [1, 1, 1], 0.5), 0.6 * L.forza], [1, '#000000', 0]]); t.fillRect(0, 0, VW, VH); }
  t.globalCompositeOperation = 'source-over';
  // La scena, moltiplicata per la luce
  const s = tela(VW, VH).getContext('2d');
  s.drawImage(base, 0, 0); s.globalCompositeOperation = 'multiply'; s.drawImage(tmp, 0, 0);
  s.globalCompositeOperation = 'destination-in'; s.drawImage(base, 0, 0);
  c.drawImage(s.canvas, 0, 0);
  // Il raggio di sole che entra di giorno; i bagliori; il fuoco vivo
  c.save(); c.globalCompositeOperation = 'screen';
  if (L.giorno && L.forza > 0.3) {
    c.fillStyle = lin(c, 40, 40, 90, 130, [[0, mixc(L.sole, [1, 1, 1], 0.4), 0.28 * L.forza], [1, L.sole, 0]]);
    c.beginPath(); c.moveTo(30, 44); c.lineTo(56, 40); c.lineTo(120, 136); c.lineTo(66, 136); c.closePath(); c.fill();
  }
  macchia(c, 198, 90, 40, 28, '#ff8a30', 0.22); macchia(c, 151, 72, 12, 12, '#ffd080', 0.25);
  c.restore();
  V.fiamme(c, L.o);
}
/**
 * Una vignetta su una tela (a schermo ingrandita senza smussare): { canvas, luce(ora) }. La scena si dipinge una volta;
 * luce() rifà solo cielo, ombre e velatura per quell'ora.
 */
export function vignettaMiniatura(famiglia) {
  const V = VIGNETTE[famiglia];
  if (!V) return null;
  const base = tela(VW, VH);
  V.base(base.getContext('2d'));
  const tmp = tela(VW, VH), canvas = tela(VW, VH);
  canvas.className = 'vignetta-pixel';
  const c = canvas.getContext('2d', { willReadFrequently: true });
  return {
    canvas, famiglia,
    luce(ora) {
      const L = luceDellOra(ora);
      c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, VW, VH);
      (famiglia === 'campi' ? luceCampi : luceTaverna)(V, c, base, tmp, L);
      rifinisci(c, VW, VH, 26, 0.8);
      c.strokeStyle = '#c9a03a'; c.lineWidth = 2; c.strokeRect(1, 1, VW - 2, VH - 2);
      c.strokeStyle = '#2a1a0e'; c.lineWidth = 1; c.strokeRect(2.5, 2.5, VW - 5, VH - 5);
    },
  };
}
export const MISURE_VIGNETTA = { w: VW, h: VH };
export const FAMIGLIE_CAMPIONE = Object.keys(VIGNETTE);
export const RITRATTI_CAMPIONE = Object.keys(RITRATTI);
