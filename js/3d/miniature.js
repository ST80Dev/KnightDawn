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
function testaProfilo(c, x, y, s, rot, { pelle = '#d09a74', capelli = '#4a2e1a', barba = null, cappello = false, copricapo = null, colCapo = '#4a6a2a', chiusi = false } = {}) {
  if (cappello) copricapo = 'paglia';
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
  if (chiusi) tratto(c, (k) => { k.moveTo(2.4, -1.5); k.quadraticCurveTo(3.2, -1, 4, -1.5); }, '#3a1608', 0.6);
  else { c.fillStyle = '#140804'; c.fillRect(2.8, -1.9, 1, 0.9); }
  tratto(c, (k) => { k.moveTo(2, -2.9); k.lineTo(4.3, -2.7); }, capelli, 0.8);
  forma(c, (k) => { k.moveTo(-4.8, 0); k.bezierCurveTo(-5.2, -5, -1.5, -6.7, 1.8, -6.1); k.bezierCurveTo(4, -5.5, 4.9, -4, 4.7, -3); k.bezierCurveTo(2.2, -4, 0, -3.5, -0.8, -1.8);
    k.bezierCurveTo(-1.6, -0.2, -2.2, 1.6, -2.8, 2.8); k.bezierCurveTo(-4.4, 2.4, -4.9, 1.4, -4.8, 0); k.closePath(); },
    lin(c, -4, -6, 3, 2, [[0, toHex(mixc(hex(capelli), [1, 1, 1], 0.25))], [1, toHex(mixc(hex(capelli), [0, 0, 0], 0.4))]]), null, ['#140a04', 0.8, 0.6]);
  if (copricapo === 'paglia') {
    forma(c, ell(0.6, -4.3, 8.6, 2.1), lin(c, 0, -6.4, 0, -2.2, [[0, '#f0d890'], [0.5, '#c8a050'], [1, '#6a4a1a']]), (k) => {
      for (let a = 0; a < Math.PI * 2; a += 0.35) tratto(k, (q) => { q.moveTo(0.6, -4.3); q.lineTo(0.6 + Math.cos(a) * 9, -4.3 + Math.sin(a) * 2.2); }, '#8a6a2a', 0.35, 0.5);
    }, ['#3a2408', 0.85, 0.7]);
    forma(c, (k) => { k.moveTo(-4, -4.6); k.bezierCurveTo(-4, -9, 4.6, -9, 4.8, -4.6); k.closePath(); }, lin(c, -4, -8, 4, -4, [[0, '#f8e4a0'], [1, '#9a7430']]), (k) => {
      tratto(k, (q) => { q.moveTo(-4, -5.4); q.quadraticCurveTo(0.4, -4.4, 4.8, -5.4); }, '#5a3a14', 0.9);
    }, ['#3a2408', 0.85, 0.7]);
  } else if (copricapo === 'elmo') {
    // Cappello di ferro: coppa e tesa, il soggolo sotto il mento
    tratto(c, (k) => { k.moveTo(-0.6, -2); k.quadraticCurveTo(0.6, 3.6, 3.6, 5); }, '#3a2410', 0.7);
    forma(c, (k) => { k.moveTo(-5.6, -2.8); k.bezierCurveTo(-5.8, -9.2, 5.6, -9.4, 5.4, -2.8); k.closePath(); },
      lin(c, -5, -9, 4, -3, [[0, '#d8dce0'], [0.4, '#8a8e94'], [1, '#3a3c40']]), (k) => macchia(k, -2, -6.6, 2.4, 1.2, '#ffffff', 0.5), ['#101214', 0.9, 0.7]);
    forma(c, ell(0, -2.8, 8, 1.5), lin(c, 0, -4.3, 0, -1.3, [[0, '#b8bcc0'], [1, '#2a2c30']]), null, ['#101214', 0.9, 0.7]);
  } else if (copricapo === 'cappuccio') {
    const C = hex(colCapo);
    forma(c, (k) => { k.moveTo(-6.4, 7.6); k.bezierCurveTo(-7.8, -2, -4.4, -7.8, 1.2, -7.4); k.bezierCurveTo(4.8, -7, 6.6, -4.6, 5.6, -2.4);
      k.bezierCurveTo(4.2, -3.8, 2.2, -4.6, 0.4, -4); k.bezierCurveTo(-1.4, -1.6, -1.2, 2.6, 0.8, 5.4); k.lineTo(3.8, 7.6); k.closePath(); },
      lin(c, -6, -7, 4, 7, [[0, toHex(mixc(C, [1, 1, 1], 0.3))], [0.5, colCapo], [1, toHex(mixc(C, [0, 0, 0], 0.5))]]), (k) => {
        tratto(k, (q) => { q.moveTo(0.4, -4); q.bezierCurveTo(-1.4, -1.6, -1.2, 2.6, 0.8, 5.4); }, toHex(mixc(C, [0, 0, 0], 0.6)), 1.2, 0.6);
      }, ['#0e0a06', 0.9, 0.7]);
  } else if (copricapo === 'berretto') {
    const C = hex(colCapo);
    forma(c, (k) => { k.moveTo(-5.2, -1.6); k.bezierCurveTo(-6, -8, 3.6, -9.2, 5.4, -3.6); k.quadraticCurveTo(0, -4.6, -5.2, -1.6); k.closePath(); },
      lin(c, -5, -8, 4, -2, [[0, toHex(mixc(C, [1, 1, 1], 0.3))], [1, toHex(mixc(C, [0, 0, 0], 0.45))]]), null, ['#0e0a06', 0.9, 0.7]);
    tratto(c, (k) => { k.moveTo(-5.2, -1.8); k.quadraticCurveTo(0, -4.6, 5.4, -3.6); }, toHex(mixc(C, [0, 0, 0], 0.35)), 1.4);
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
  const busto = (k) => { k.moveTo(...P(-2, -17)); k.bezierCurveTo(...P(-2, -28), ...P(6, -37.5), ...P(16, -38.5)); k.lineTo(...P(23, -38)); k.lineTo(...P(25, -35));
    k.bezierCurveTo(...P(18, -31), ...P(12, -27), ...P(10, -17)); k.closePath(); };
  forma(c, busto, lin(c, x, y - 40, x + 18, y - 16, [[0, '#c0784a'], [0.5, '#8a4426'], [1, '#4a1e0c']]), (k) => {
    tratto(k, (q) => { q.moveTo(...P(-2, -21)); q.quadraticCurveTo(...P(0, -18), ...P(-1, -16)); q.moveTo(...P(5, -21)); q.quadraticCurveTo(...P(6, -18), ...P(5, -16)); q.moveTo(...P(9, -21)); q.quadraticCurveTo(...P(10, -18), ...P(10, -16)); }, '#3a1608', 0.8, 0.6);
    macchia(k, ...P(6, -37), 9, 3, '#e0a070', 0.4, -0.3);
    tratto(k, (q) => { q.moveTo(...P(4, -33)); q.quadraticCurveTo(...P(12, -30), ...P(20, -32)); }, '#4a1e0c', 0.7, 0.5);
  }, ['#1e0a04', 0.9]);
  tratto(c, (k) => { k.moveTo(...P(-1.6, -23)); k.quadraticCurveTo(...P(5, -21.6), ...P(11.6, -23.4)); }, '#2a1808', 1.6);
  forma(c, rett(x + 4, y - 23.2, 2.2, 1.8), '#c8b070');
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
    const busto = (k) => { k.moveTo(x - 5, y + 2); k.bezierCurveTo(x - 6, y - 12, x - 4, y - 24, x + 2, y - 28.5); k.lineTo(x + 7, y - 28.5); k.bezierCurveTo(x + 9.5, y - 24, x + 9, y - 12, x + 9, y + 1); k.closePath(); };
    forma(c, busto, lin(c, x - 10, y - 28, x + 12, y, [[0, '#b85a3a'], [0.5, tunica], [1, '#3a1208']]), (k) => {
      tratto(k, (q) => { q.moveTo(x - 4, y - 18); q.quadraticCurveTo(x - 2, y - 8, x - 3, y + 1); q.moveTo(x + 4, y - 20); q.quadraticCurveTo(x + 6, y - 10, x + 5, y + 1); }, '#3a1208', 0.8, 0.5);
      macchia(k, x - 4, y - 22, 6, 4, '#e08a60', 0.35);
    }, ['#1e0804', 0.9]);
    tratto(c, (k) => { k.moveTo(x - 5.6, y - 6); k.quadraticCurveTo(x + 2, y - 4.8, x + 9.2, y - 6); }, '#2a1808', 1.8);
    // Cappuccio verde abbassato sulle spalle
    forma(c, (k) => { k.moveTo(x - 3, y - 27); k.bezierCurveTo(x - 6, y - 24, x - 6, y - 20, x - 3.5, y - 18.5); k.bezierCurveTo(x + 1, y - 19, x + 6, y - 20, x + 9.5, y - 23); k.bezierCurveTo(x + 8.5, y - 26.5, x + 7, y - 29, x + 3.5, y - 29.5); k.closePath(); },
      lin(c, x - 6, y - 30, x + 10, y - 18, [[0, '#8aaa58'], [0.5, '#4e6e2c'], [1, '#1e2e10']]), (k) => {
        tratto(k, (q) => { q.moveTo(x - 2, y - 25); q.quadraticCurveTo(x + 2, y - 22, x + 8, y - 23.5); }, '#1e2e10', 0.8, 0.6);
      }, ['#0e1608', 0.9]);
    testaProfilo(c, x + 6, y - 36, 5.6, 0.18, { pelle, capelli: '#4a2e1a', barba: '#3a2414' });
    return;
  }
  // Davanti alla tavola: il braccio destro col cucchiaio nella scodella
  membro(c, [[x + 5, y - 25, 4], [x + 10, y - 13, 3.6], [x + 22, y - 12, 3]], tunica, { luce: '#c06a48' });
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

// ─── Figure nelle vignette: un manichino di profilo (rivolto a destra) ────────────────────────────────────────────
// Angoli in radianti misurati dalla verticale in giù, positivi in avanti (a destra): 0 = giù, π/2 = avanti, π = su.
const POSE_GAMBE = { piedi: [[-0.04, 0.02], [0.1, 0.02]], passo: [[0.42, 0.1], [-0.34, -0.14]], chino: [[0.3, -0.05], [-0.12, 0.05]],
  ginocchio: [[1.45, 0.02], [0.1, -1.5]], seduto: [[1.5, 0.08], [1.42, -0.04]] };
const scurisci = (h, t = 0.38) => toHex(mixc(hex(h), [0.04, 0.03, 0.06], t));
const schiarisci = (h, t = 0.3) => toHex(mixc(hex(h), [1, 0.96, 0.9], t));
/**
 * Un uomo di profilo con i piedi a (x, y), alto circa 47·s pixel. o: { s, gambe (posa o [[coscia, stinco] ×2]), busto
 * (inclinazione), braccioV / braccioD ([braccio, avambraccio], davanti e dietro), maniche ('corte'), colManiche, pelle,
 * tunica, brache, gambali, scarpe, testa (opzioni di testaProfilo), chinaTesta, oggettoV / oggettoD / dorso / sopraBusto
 * (c, pos) }. Restituisce le posizioni (anca, spalla, mani, gomiti, ginocchia, piedi).
 */
function figura(c, o) {
  const s = o.s ?? 1, pelle = o.pelle ?? '#c88a62', tunica = o.tunica ?? '#8a4a2a', brache = o.brache ?? '#5a4a38';
  const camicia = o.camicia ?? '#e4dcc8', gambali = o.gambali ?? brache, scarpe = o.scarpe ?? '#4a2e18', maniche = o.colManiche ?? tunica;
  const Lc = 11 * s, Ls = 11 * s, Lb = (o.lungBusto ?? 15) * s, La = 7.5 * s, Lf = 7.5 * s;
  const [gV, gD] = Array.isArray(o.gambe) ? o.gambe : POSE_GAMBE[o.gambe ?? 'piedi'];
  const alt = Math.max(...[gV, gD].map(([a, b]) => Lc * Math.cos(a) + Ls * Math.cos(b)));
  const H = [o.x, o.y - alt - 1.2 * s];
  const piu = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] + Math.cos(a) * l];
  const lean = o.busto ?? 0, su = [Math.sin(lean), -Math.cos(lean)], av = [Math.cos(lean), Math.sin(lean)];
  const P2 = (p, a, b) => [p[0] + av[0] * a + su[0] * b, p[1] + av[1] * a + su[1] * b];
  const S = P2(H, 0, Lb);
  const ginV = piu(H, gV[0], Lc), piV = piu(ginV, gV[1], Ls), ginD = piu(H, gD[0], Lc), piD = piu(ginD, gD[1], Ls);
  const bV = o.braccioV ?? [0.15, 0.3], bD = o.braccioD ?? [-0.1, 0.1];
  const spV = P2(S, 0.6 * s, -1.4 * s), spD = P2(S, -0.6 * s, -1 * s);
  const gomV = piu(spV, bV[0], La), manV = piu(gomV, bV[1], Lf), gomD = piu(spD, bD[0], La), manD = piu(gomD, bD[1], Lf);
  const testaC = P2(S, 0.8 * s, 5.2 * s);
  const pos = { H, S, manV, manD, gomV, gomD, ginV, ginD, piV, piD, testa: testaC, P2, s, av, su };
  const corte = o.maniche === 'corte';
  const braccio = (sp, gom, man, dietro) => {
    const f = (h) => (dietro ? scurisci(h, 0.32) : h), l = (h) => (dietro ? null : schiarisci(h));
    membro(c, [[...sp, 3.3 * s], [...gom, 2.9 * s]], f(corte ? camicia : maniche), { luce: l(corte ? camicia : maniche) });
    membro(c, [[...gom, 2.7 * s], [...man, 2.3 * s]], f(corte ? pelle : maniche), { luce: l(corte ? pelle : maniche) });
  };
  const gamba = (gin, pi, a2, dietro) => {
    const f = (h) => (dietro ? scurisci(h, 0.32) : h), l = (h) => (dietro ? null : schiarisci(h));
    membro(c, [[...H, 5 * s], [...gin, 4.2 * s]], f(brache), { luce: l(brache) });
    membro(c, [[...gin, 3.8 * s], [...pi, 3 * s]], f(gambali), { luce: l(gambali) });
    if (Math.abs(a2) > 1.1) forma(c, ell(pi[0] - 0.8 * s * Math.sign(a2), pi[1] + 0.6 * s, 2.6 * s, 1.5 * s), f(scarpe), null, ['#120804', 0.9]);
    else forma(c, (k) => { k.moveTo(pi[0] - 2.2 * s, pi[1] - 1.2 * s); k.lineTo(pi[0] + 2.4 * s, pi[1] - 0.8 * s); k.quadraticCurveTo(pi[0] + 4.2 * s, pi[1] + 0.8 * s, pi[0] + 1.6 * s, pi[1] + 1.3 * s);
      k.lineTo(pi[0] - 2.4 * s, pi[1] + 1.3 * s); k.closePath(); }, f(scarpe), null, ['#120804', 0.9]);
  };
  braccio(spD, gomD, manD, true);
  o.oggettoD?.(c, pos);
  mano(c, ...manD, 1.9 * s, scurisci(pelle, 0.25));
  gamba(ginD, piD, gD[1], true);
  gamba(ginV, piV, gV[1], false);
  // Gonnella fino al ginocchio e busto, stretti (proporzioni asciutte)
  const [kf, kb] = ginV[0] >= ginD[0] ? [ginV, ginD] : [ginD, ginV];
  const orlo = (k, q, dx) => [lerp(H[0], k[0], 0.62) + dx, lerp(H[1], k[1], 0.62) + q];
  forma(c, (k) => { k.moveTo(...P2(H, -3.6 * s, 2 * s)); k.lineTo(...P2(H, 3.6 * s, 2 * s)); k.lineTo(...orlo(kf, 1.4 * s, 1.6 * s)); k.lineTo(...orlo(kb, 1.4 * s, -1.6 * s)); k.closePath(); },
    lin(c, H[0] - 6 * s, H[1], H[0] + 6 * s, H[1] + 8 * s, [[0, schiarisci(tunica, 0.15)], [1, scurisci(tunica, 0.4)]]), (k) => {
      for (const t of [0.3, 0.6]) tratto(k, (q) => { q.moveTo(...P2(H, lerp(-3, 3, t) * s, 1.6 * s)); q.lineTo(...orlo(t < 0.5 ? kb : kf, 1 * s, 0)); }, scurisci(tunica, 0.5), 0.6, 0.5);
    }, ['#140a04', 0.9]);
  const busto = (k) => { k.moveTo(...P2(H, -3.4 * s, 0)); k.bezierCurveTo(...P2(H, -4 * s, Lb * 0.45), ...P2(S, -4.2 * s, -Lb * 0.25), ...P2(S, -3 * s, 0.2 * s));
    k.quadraticCurveTo(...P2(S, 0, 2 * s), ...P2(S, 3 * s, 0)); k.bezierCurveTo(...P2(S, 4 * s, -Lb * 0.3), ...P2(H, 3.9 * s, Lb * 0.5), ...P2(H, 3.4 * s, 0)); k.closePath(); };
  forma(c, busto, lin(c, ...P2(S, -4 * s, 2 * s), ...P2(H, 4 * s, 0), [[0, schiarisci(tunica, 0.25)], [0.5, tunica], [1, scurisci(tunica, 0.45)]]), (k) => {
    tratto(k, (q) => { q.moveTo(...P2(S, 1 * s, -3 * s)); q.quadraticCurveTo(...P2(H, 2.6 * s, Lb * 0.5), ...P2(H, 1.6 * s, 2 * s)); }, scurisci(tunica, 0.5), 0.6, 0.45);
  }, ['#140a04', 0.9]);
  o.sopraBusto?.(c, pos);
  tratto(c, (k) => { k.moveTo(...P2(H, -3.6 * s, 2.4 * s)); k.lineTo(...P2(H, 3.8 * s, 2.4 * s)); }, o.cintura ?? '#2a1808', 1.5 * s);
  o.dorso?.(c, pos);
  testaProfilo(c, ...testaC, 4.2 * s, lean * 0.55 + (o.chinaTesta ?? 0), { pelle, ...(o.testa ?? {}) });
  braccio(spV, gomV, manV, false);
  o.oggettoV?.(c, pos);
  if (!o.senzaManoV) mano(c, ...manV, 2 * s, pelle);
  o.davanti?.(c, pos);
  return pos;
}
/** Un'asta (manico, lancia, bastone) da `a` a `b`, con il filo di luce. */
function asta(c, a, b, col = '#8a5a30', w = 1.6) {
  tratto(c, (k) => { k.moveTo(...a); k.lineTo(...b); }, '#1e1006', w + 1);
  tratto(c, (k) => { k.moveTo(...a); k.lineTo(...b); }, col, w);
  tratto(c, (k) => { k.moveTo(a[0] - 0.4, a[1] - 0.4); k.lineTo(b[0] - 0.4, b[1] - 0.4); }, schiarisci(col, 0.4), Math.max(0.5, w * 0.35), 0.7);
}
const lungo = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
/** Una fiamma (fuoco, torcia, candela) dipinta: base `x, y`, alta `h`, larga `w`. */
function fiamma(c, x, y, h, w, r) {
  const hh = h * (0.85 + r() * 0.3), sw = (r() - 0.5) * w * 0.5;
  forma(c, (k) => { k.moveTo(x - w, y); k.bezierCurveTo(x - w, y - hh * 0.5, x - w * 0.2 + sw, y - hh * 0.7, x + sw, y - hh); k.bezierCurveTo(x + w * 0.4 + sw, y - hh * 0.6, x + w, y - hh * 0.4, x + w, y); k.closePath(); },
    lin(c, 0, y - hh, 0, y, [[0, '#ff6a1a', 0.2], [0.35, '#ff8a20'], [0.75, '#ffd060'], [1, '#fff4c0']]));
}

// ─── Pezzi di scena ──────────────────────────────────────────────────────────────────────────────────────────────
function intonaco(c, r, x0, y0, x1, y1, alto = '#a89a80', basso = '#c8b898') {
  forma(c, rett(x0, y0, x1 - x0, y1 - y0), lin(c, 0, y0, 0, y1, [[0, alto], [1, basso]]), (k) => {
    for (let i = 0; i < 50; i++) macchia(k, x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), 6 + r() * 14, 3 + r() * 8, r() > 0.5 ? scurisci(basso, 0.25) : schiarisci(basso, 0.25), 0.25);
  });
}
function pietre(c, r, x0, y0, x1, y1, toni = ['#9a9282', '#8a8274', '#a8a090'], h = 8, w = 13) {
  c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip();
  c.fillStyle = '#4a443c'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let y = y0, row = 0; y < y1; y += h, row++) for (let x = x0 - (row % 2) * w * 0.5 - w; x < x1; x += w) {
    const ww = w * (0.8 + r() * 0.4), t = toni[Math.floor(r() * toni.length)];
    c.fillStyle = lin(c, x, y, x + ww, y + h, [[0, schiarisci(t, 0.15)], [1, scurisci(t, 0.35)]]); c.fillRect(x + 0.5, y + 0.5, ww - 1, h - 1);
    tratto(c, (k) => { k.moveTo(x + 1, y + 1); k.lineTo(x + ww - 1, y + 1); }, schiarisci(t, 0.45), 0.6, 0.5);
  }
  c.restore();
}
function assi(c, r, x0, y0, x1, y1, col = '#6a4a2c', orizzontali = false, passo = 9) {
  c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip();
  const n = Math.ceil(((orizzontali ? y1 - y0 : x1 - x0)) / passo);
  for (let i = 0; i < n; i++) {
    const t = toHex(mixc(hex(col), [r(), r() * 0.8, r() * 0.6], 0.12));
    if (orizzontali) { const y = y0 + i * passo; c.fillStyle = lin(c, 0, y, 0, y + passo, [[0, schiarisci(t, 0.12)], [1, scurisci(t, 0.3)]]); c.fillRect(x0, y, x1 - x0, passo); tratto(c, (k) => { k.moveTo(x0, y + passo - 0.5); k.lineTo(x1, y + passo - 0.5); }, '#1e1208', 0.8, 0.8); }
    else { const x = x0 + i * passo; c.fillStyle = lin(c, x, 0, x + passo, 0, [[0, schiarisci(t, 0.12)], [1, scurisci(t, 0.3)]]); c.fillRect(x, y0, passo, y1 - y0); tratto(c, (k) => { k.moveTo(x + passo - 0.5, y0); k.lineTo(x + passo - 0.5, y1); }, '#1e1208', 0.8, 0.8); }
    for (let j = 0; j < 3; j++) { const u = r(); tratto(c, (k) => { if (orizzontali) { const y = y0 + i * passo + 1 + u * (passo - 2); k.moveTo(x0 + r() * (x1 - x0), y); k.lineTo(x0 + r() * (x1 - x0), y + (r() - 0.5)); } else { const x = x0 + i * passo + 1 + u * (passo - 2); k.moveTo(x, y0 + r() * (y1 - y0)); k.lineTo(x + (r() - 0.5), y0 + r() * (y1 - y0)); } }, scurisci(t, 0.45), 0.5, 0.5); }
  }
  c.restore();
}
function trave(c, x, y, w, h, col = '#5a3a20') {
  const vert = h > w;
  forma(c, rett(x, y, w, h), vert ? lin(c, x, 0, x + w, 0, [[0, schiarisci(col, 0.2)], [0.4, col], [1, scurisci(col, 0.5)]]) : lin(c, 0, y, 0, y + h, [[0, scurisci(col, 0.4)], [0.5, col], [1, scurisci(col, 0.2)]]), null, ['#140a04', 0.9]);
}
function pavimento(c, r, y0, tipo = 'lastre', col = '#5a4a3a') {
  forma(c, rett(0, y0, VW, VH - y0), lin(c, 0, y0, 0, VH, [[0, col], [1, scurisci(col, 0.45)]]), (k) => {
    if (tipo === 'lastre') {
      for (let i = 0; i < 4; i++) { const y = y0 + Math.pow((i + 1) / 4, 1.4) * (VH - y0); tratto(k, (p) => { p.moveTo(0, y); p.lineTo(VW, y); }, '#1e160e', 0.8, 0.7); }
      for (let x = -200; x < 440; x += 26) tratto(k, (p) => { p.moveTo(120 + (x - 120) * 0.55, y0); p.lineTo(x, VH); }, '#1e160e', 0.8, 0.6);
    } else if (tipo === 'assi') {
      for (let x = -300; x < 540; x += 16) tratto(k, (p) => { p.moveTo(120 + (x - 120) * 0.5, y0); p.lineTo(x, VH); }, '#1e120a', 0.8, 0.7);
    } else if (tipo === 'paglia') {
      for (let i = 0; i < 300; i++) { const x = r() * VW, y = y0 + r() * (VH - y0); tratto(k, (p) => { p.moveTo(x, y); p.lineTo(x + (r() - 0.5) * 5, y + (r() - 0.5) * 2); }, r() > 0.5 ? '#d8b060' : '#8a6a2a', 0.7, 0.7); }
    }
    for (let i = 0; i < 24; i++) macchia(k, r() * VW, y0 + r() * (VH - y0), 8, 2, r() > 0.5 ? schiarisci(col, 0.2) : '#1e160e', 0.22);
  });
}
const arcoFinestra = (cx, top, hw, bottom) => (k) => { k.moveTo(cx - hw, bottom); k.lineTo(cx - hw, top + hw); k.arc(cx, top + hw, hw, Math.PI, 0); k.lineTo(cx + hw, bottom); k.closePath(); };
/** Una finestra ad arco nello sguincio: il vetro resta vuoto (lì si dipinge il cielo dell'ora). */
function finestraVano(c, V, legno = '#2a1a0c') {
  const [cx, top, hw, bottom] = V.vano;
  forma(c, arcoFinestra(cx, top - 6, hw + 6, bottom + 4), lin(c, cx - hw - 6, 0, cx + hw + 6, 0, [[0, '#5a4e3c'], [0.25, '#8a7a5e'], [0.8, '#b8a888'], [1, '#d0c0a0']]), null, ['#3a2e20', 0.7]);
  c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); V.finestra(c); c.fill(); c.restore();
  tratto(c, V.finestra, legno, 2);
  tratto(c, (k) => { k.moveTo(cx, top); k.lineTo(cx, bottom); k.moveTo(cx - hw, top + hw + (bottom - top - hw) * 0.35); k.lineTo(cx + hw, top + hw + (bottom - top - hw) * 0.35); }, legno, 1.8);
  forma(c, rett(cx - hw - 7, bottom, hw * 2 + 14, 4), lin(c, 0, bottom, 0, bottom + 4, [[0, '#8a6a44'], [1, '#3a2614']]), null, ['#1e1208', 0.8]);
}
function collineLontane(c, r, oriz, tinte = ['#8aa0aa', '#6e8a7a', '#6a8a4a', '#4a6a32']) {
  forma(c, (k) => { k.moveTo(0, oriz - 4); k.bezierCurveTo(40, oriz - 18, 76, oriz - 14, 112, oriz - 8); k.bezierCurveTo(150, oriz - 16, 196, oriz - 22, 240, oriz - 12); k.lineTo(240, oriz + 8); k.lineTo(0, oriz + 8); k.closePath(); },
    lin(c, 0, oriz - 20, 0, oriz + 4, [[0, tinte[0]], [1, tinte[1]]]));
  forma(c, (k) => { k.moveTo(0, oriz + 2); k.bezierCurveTo(50, oriz - 7, 100, oriz, 150, oriz - 3); k.bezierCurveTo(190, oriz - 6, 220, oriz - 3, 240, oriz - 5); k.lineTo(240, oriz + 10); k.lineTo(0, oriz + 10); k.closePath(); },
    lin(c, 0, oriz - 7, 0, oriz + 8, [[0, tinte[2]], [1, tinte[3]]]), (k) => { for (let i = 0; i < 6; i++) macchia(k, r() * VW, oriz + r() * 6, 20 + r() * 20, 2, r() > 0.5 ? '#8aa058' : '#3a5a28', 0.4); });
}
/** Un albero dipinto: tronco e chioma a grappoli, chiara in alto a sinistra. */
function albero(c, r, x, y, s = 1, { chioma = ['#2a4420', '#5a7e36', '#9ab85a'], tronco = '#3a2a1a' } = {}) {
  forma(c, (k) => { k.moveTo(x - 1.6 * s, y); k.lineTo(x - 1 * s, y - 12 * s); k.lineTo(x + 1 * s, y - 12 * s); k.lineTo(x + 1.6 * s, y); k.closePath(); }, lin(c, x - 2 * s, 0, x + 2 * s, 0, [[0, schiarisci(tronco, 0.2)], [1, scurisci(tronco, 0.4)]]));
  for (let i = 0; i < 12; i++) { const a = r() * Math.PI * 2, d = r() * 6 * s; macchia(c, x + Math.cos(a) * d, y - 16 * s + Math.sin(a) * d * 0.8, 5.5 * s, 4.5 * s, chioma[0], 0.9); }
  for (let i = 0; i < 9; i++) { const a = r() * Math.PI * 2, d = r() * 5 * s; macchia(c, x - 1.5 * s + Math.cos(a) * d, y - 18 * s + Math.sin(a) * d * 0.7, 3.6 * s, 3 * s, chioma[1], 0.75); }
  for (let i = 0; i < 6; i++) macchia(c, x - 3 * s + r() * 4 * s, y - 20 * s + r() * 4 * s, 2 * s, 1.6 * s, chioma[2], 0.6);
}

// ─── Ritratti ────────────────────────────────────────────────────────────────────────────────────────────────────
const RW = 96, RH = 120;   // pixel veri; a schermo ×2
const ARCO = (c) => { c.moveTo(9, 108); c.lineTo(9, 38); c.ellipse(48, 38, 39, 28, 0, Math.PI, 0); c.lineTo(87, 108); c.closePath(); };
function fondoRitratto(c, chiaro, scuro, oro) {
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
function occhio(c, x, y, { iride = '#5a4030', strizza = 0, verso = 1, incavo = 0.4, chiuso = 0, pelle = '#c88a62' } = {}) {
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
  if (chiuso > 0) {
    forma(c, ell(x, y - 2 + chiuso * 1.5, 4, 2.1), lin(c, 0, y - 4, 0, y + 1, [[0, toHex(mixc(hex(pelle), [1, 0.95, 0.9], 0.2))], [1, toHex(mixc(hex(pelle), [0.3, 0.1, 0.05], 0.35))]]));
    tratto(c, (k) => { k.moveTo(x - 3.8, y - 0.2 + chiuso * 1.4); k.quadraticCurveTo(x, y + 0.6 + chiuso * 1.4, x + 3.8, y - 0.2 + chiuso * 1.4); }, '#1e0c06', 1.1);
  } else tratto(c, (k) => { k.moveTo(x - 3.8, y + 0.2); k.quadraticCurveTo(x, y - 2.6, x + 3.8, y + 0.2); }, '#1e0c06', 1.2);
  tratto(c, (k) => { k.moveTo(x - 3, y + 1.6); k.quadraticCurveTo(x, y + 2.6, x + 3, y + 1.6); }, '#7a4a34', 0.7, 0.45);
}

// ─── Ritratti per mestiere: un busto dipinto da una descrizione ───────────────────────────────────────────────────
// Ogni mestiere ha il suo viso (forma della testa, pelle, età, occhi, naso, bocca, capelli, barba, segni), la sua veste,
// il suo copricapo (costruito sulla testa, attaccato) e il suo simbolo appoggiato sulla mensola a sinistra.
const SIMBOLI = {
  ferro(c) {
    c.save(); c.translate(21, 96);
    tratto(c, (k) => { k.arc(0, 0, 7, Math.PI * 0.95, Math.PI * 2.05); k.lineTo(7.2, 10); k.moveTo(-7, 0.4); k.lineTo(-7.2, 10); }, '#1a1a1c', 5);
    tratto(c, (k) => { k.arc(0, 0, 7, Math.PI * 0.95, Math.PI * 2.05); k.lineTo(7.2, 10); k.moveTo(-7, 0.4); k.lineTo(-7.2, 10); }, '#7a7e84', 3);
    tratto(c, (k) => { k.arc(0, 0, 7.4, Math.PI * 1.05, Math.PI * 1.6); }, '#e0e6ec', 0.9, 0.9);
    for (const [x, y] of [[-6.4, -2.8], [-3.4, -6.2], [3.4, -6.2], [6.4, -2.8], [-7, 4], [7, 4]]) { c.fillStyle = '#141416'; c.fillRect(Math.round(x), Math.round(y), 1, 1); }
    c.restore(); macchia(c, 21, 107, 9, 2, '#000000', 0.5);
  },
  ampolla(c) {
    macchia(c, 21, 107, 10, 2.2, '#000000', 0.5);
    forma(c, (k) => { k.moveTo(18.5, 82); k.lineTo(23.5, 82); k.lineTo(23.5, 89); k.bezierCurveTo(31, 92, 31, 106, 21, 106.5); k.bezierCurveTo(11, 106, 11, 92, 18.5, 89); k.closePath(); },
      'rgba(200,230,220,0.45)', (k) => {
        forma(k, rett(10, 94, 22, 14), lin(k, 12, 0, 30, 0, [[0, '#6ab870'], [0.5, '#2e7a3a'], [1, '#123a1a']]));
        macchia(k, 17, 95, 3, 6, '#ffffff', 0.5);
      }, ['#1e2a24', 0.85]);
    forma(c, rett(18, 78.5, 6, 4), lin(c, 18, 0, 24, 0, [[0, '#c8a070'], [1, '#6a4a28']]), null, ['#2a1a0a', 0.9]);
    for (let i = 0; i < 5; i++) tratto(c, (k) => { k.moveTo(30 + i, 107); k.quadraticCurveTo(31 + i * 1.4, 100, 33 + i * 1.2, 94 + i); }, i % 2 ? '#5a8a3a' : '#7aa848', 0.9);
  },
  croce(c) {
    macchia(c, 21, 107, 10, 2.2, '#000000', 0.5);
    forma(c, (k) => { k.moveTo(14, 107); k.lineTo(28, 107); k.lineTo(25, 102); k.lineTo(17, 102); k.closePath(); }, lin(c, 14, 0, 28, 0, [[0, '#f0d070'], [1, '#6a4a10']]), null, ['#2a1a04', 0.9]);
    forma(c, (k) => { k.rect(19.5, 72, 3.6, 30); k.rect(13, 79, 16.6, 3.6); }, lin(c, 13, 72, 30, 102, [[0, '#fff0a0'], [0.4, '#d8a830'], [1, '#6a4a10']]), null, ['#2a1a04', 0.95]);
    forma(c, ell(21.3, 80.8, 2, 2), rad(c, 20.6, 80.2, 0.3, 2.2, [[0, '#ff9a8a'], [1, '#8a1a10']]));
  },
  rosario(c) {
    macchia(c, 22, 107, 12, 2.2, '#000000', 0.5);
    forma(c, rett(11, 98, 22, 9), lin(c, 0, 98, 0, 107, [[0, '#7a3a24'], [1, '#2e1008']]), (k) => {
      forma(k, rett(11, 98, 22, 1.6), '#e8dcc0'); tratto(k, (q) => { q.moveTo(22, 99); q.lineTo(22, 107); }, '#c8a040', 0.8);
    }, ['#140604', 0.9]);
    for (let i = 0; i < 16; i++) { const t = i / 15, x = 14 + t * 16, y = 97 - Math.sin(t * Math.PI) * 8; forma(c, ell(x, y, 1.2, 1.2), i % 5 ? '#6a3a1e' : '#d8b040'); }
    for (let i = 0; i < 4; i++) forma(c, ell(25 + i * 0.4, 99 + i * 2.2, 1.1, 1.1), '#6a3a1e');
    forma(c, (k) => { k.rect(25.3, 106, 1.2, 4.6); k.rect(24, 107.4, 3.8, 1.1); }, '#d8b040');
  },
  spada(c) {
    macchia(c, 21, 107, 8, 2, '#000000', 0.5);
    forma(c, (k) => { k.moveTo(21, 107); k.lineTo(18.6, 100); k.lineTo(18.8, 70); k.lineTo(23.2, 70); k.lineTo(23.4, 100); k.closePath(); }, lin(c, 18.6, 0, 23.4, 0, [[0, '#f0f4f8'], [0.5, '#9aa0a8'], [1, '#3a3e44']]), (k) => {
      tratto(k, (q) => { q.moveTo(21, 72); q.lineTo(21, 100); }, '#5a5e64', 0.7, 0.8);
    }, ['#0a0a0c', 0.9]);
    forma(c, rett(12, 67, 18, 3.4), lin(c, 0, 67, 0, 70.4, [[0, '#e8c860'], [1, '#6a4a10']]), null, ['#1a1004', 0.95]);
    forma(c, rett(19.4, 57, 3.2, 10), lin(c, 19.4, 0, 22.6, 0, [[0, '#7a4a24'], [1, '#2a1408']]), (k) => { for (let y = 58; y < 67; y += 2) tratto(k, (q) => { q.moveTo(19.4, y); q.lineTo(22.6, y + 1); }, '#c8a040', 0.6); }, ['#140804', 0.9]);
    forma(c, ell(21, 55.6, 2.6, 2.4), rad(c, 20.2, 55, 0.3, 2.8, [[0, '#fff0a0'], [1, '#8a6010']]), null, ['#1a1004', 0.9]);
  },
  scudo(c) {
    macchia(c, 22, 107, 12, 2.4, '#000000', 0.5);
    const sc = (k) => { k.moveTo(10, 78); k.lineTo(34, 78); k.lineTo(34, 90); k.bezierCurveTo(34, 99, 28, 104, 22, 107); k.bezierCurveTo(16, 104, 10, 99, 10, 90); k.closePath(); };
    forma(c, sc, lin(c, 10, 78, 34, 107, [[0, '#d84a34'], [0.5, '#9a2418'], [1, '#4a0a06']]), (k) => {
      forma(k, rett(22, 76, 14, 34), lin(k, 22, 78, 34, 104, [[0, '#f0d878'], [1, '#8a6a18']]));
      macchia(k, 15, 84, 5, 8, '#ffffff', 0.25);
    }, ['#1a0604', 0.95, 1.4]);
    tratto(c, sc, '#c8ccd0', 0.8, 0.8);
  },
  borsa(c) {
    macchia(c, 22, 107, 12, 2.4, '#000000', 0.5);
    forma(c, (k) => { k.moveTo(15, 88); k.quadraticCurveTo(21, 84, 27, 88); k.bezierCurveTo(33, 94, 33, 106, 21, 106.5); k.bezierCurveTo(9, 106, 9, 94, 15, 88); k.closePath(); },
      lin(c, 10, 88, 32, 106, [[0, '#b07a44'], [0.5, '#7a4a24'], [1, '#2e1608']]), (k) => macchia(k, 17, 95, 4, 6, '#e8b880', 0.35), ['#140804', 0.9]);
    forma(c, (k) => { k.moveTo(16, 89); k.lineTo(13, 80); k.quadraticCurveTo(17, 82, 19, 79); k.quadraticCurveTo(21, 82, 23, 79); k.quadraticCurveTo(25, 82, 29, 80); k.lineTo(26, 89); k.closePath(); },
      lin(c, 13, 79, 29, 89, [[0, '#c08a50'], [1, '#5a3418']]), null, ['#140804', 0.9]);
    tratto(c, (k) => { k.moveTo(15, 89); k.quadraticCurveTo(21, 91, 27, 89); }, '#2a1406', 1.8);
    tratto(c, (k) => { k.moveTo(26, 89.4); k.quadraticCurveTo(30, 92, 29, 96); }, '#2a1406', 0.9);
    for (const [x, y] of [[30, 105], [34, 106], [32.4, 102.6]]) forma(c, ell(x, y, 2.4, 1.2), lin(c, 0, y - 1.2, 0, y + 1.2, [[0, '#fff0a0'], [1, '#8a6010']]), null, ['#3a2404', 0.85]);
  },
  sacco(c) {
    macchia(c, 22, 107, 13, 2.4, '#000000', 0.5);
    forma(c, (k) => { k.moveTo(12, 107); k.bezierCurveTo(8, 96, 12, 86, 17, 82); k.lineTo(19, 78); k.lineTo(25, 78); k.lineTo(27, 82); k.bezierCurveTo(32, 86, 36, 96, 32, 107); k.closePath(); },
      lin(c, 10, 80, 34, 107, [[0, '#f0e4c4'], [0.5, '#c8b890'], [1, '#6a5a3a']]), (k) => {
        for (let i = 0; i < 6; i++) tratto(k, (q) => { q.moveTo(14 + i * 3.6, 86); q.quadraticCurveTo(13 + i * 3.8, 96, 14 + i * 3.6, 107); }, '#8a7a5a', 0.6, 0.4);
        macchia(k, 22, 96, 6, 4, '#ffffff', 0.35);
      }, ['#3a2e1a', 0.85]);
    tratto(c, (k) => { k.moveTo(17.5, 81); k.quadraticCurveTo(22, 83, 26.5, 81); }, '#6a4a24', 1.6);
    for (let i = 0; i < 8; i++) macchia(c, 30 + i * 1.2, 106 - (i % 3), 2, 1, '#ffffff', 0.6);
  },
  lancia(c) {
    macchia(c, 20, 107, 6, 1.8, '#000000', 0.5);
    asta(c, [20, 107], [20, 30], '#8a5a30', 2.2);
    forma(c, (k) => { k.moveTo(20, 14); k.lineTo(23.4, 26); k.lineTo(21.4, 31); k.lineTo(18.6, 31); k.lineTo(16.6, 26); k.closePath(); }, lin(c, 16.6, 0, 23.4, 0, [[0, '#f0f4f8'], [0.5, '#9aa0a8'], [1, '#3a3e44']]), (k) => tratto(k, (q) => { q.moveTo(20, 15); q.lineTo(20, 30); }, '#5a5e64', 0.6), ['#0a0a0c', 0.9]);
    forma(c, (k) => { k.moveTo(20, 33); k.lineTo(28, 36); k.lineTo(26, 44); k.lineTo(20, 41); k.closePath(); }, lin(c, 20, 33, 28, 44, [[0, '#d84a34'], [1, '#6a1408']]), null, ['#1a0604', 0.9]);
  },
  pergamena(c) {
    macchia(c, 22, 107, 13, 2.4, '#000000', 0.5);
    forma(c, (k) => { k.moveTo(10, 100); k.lineTo(32, 96); k.lineTo(34, 104); k.lineTo(12, 108); k.closePath(); }, lin(c, 10, 96, 34, 108, [[0, '#f8f0d8'], [1, '#b8a880']]), (k) => {
      for (let i = 0; i < 3; i++) tratto(k, (q) => { q.moveTo(14, 101.6 + i * 2); q.lineTo(30, 98.6 + i * 2); }, '#5a4a30', 0.5, 0.7);
    }, ['#5a4a30', 0.8]);
    for (const [x, y] of [[11, 104], [33, 100]]) forma(c, ell(x, y, 2.4, 4.6, -0.18), lin(c, x - 2.4, 0, x + 2.4, 0, [[0, '#f8f0d8'], [1, '#9a8a64']]), null, ['#5a4a30', 0.8]);
    tratto(c, (k) => { k.moveTo(24, 104); k.lineTo(25, 110); }, '#b83a2a', 1);
    forma(c, ell(25.4, 111, 3, 2.6), rad(c, 24.6, 110.2, 0.3, 3.2, [[0, '#e85a40'], [1, '#6a0e06']]), null, ['#2a0402', 0.9]);
  },
};
/** Il ritratto di una descrizione P (vedi RITRATTI qui sotto). */
function ritrattoDi(P) {
  return (c) => {
    const r = caso(P.seme ?? 13), cx = 48;
    fondoRitratto(c, P.fondo[0], P.fondo[1], P.fondo[2] ?? '#e8c060');
    const T = P.T ?? 22, B = P.B ?? 72, W = P.W ?? 18, J = P.J ?? 15, K = P.K ?? 8, h = B - T;
    const pelle = P.pelle ?? '#d09a74', PL = hex(pelle);
    const chiaro = toHex(mixc(PL, [1, 0.95, 0.88], 0.35)), scuro = toHex(mixc(PL, [0.25, 0.08, 0.04], 0.5));
    const yO = T + h * 0.5, dxO = W * 0.43, yB = T + h * 0.83, yN = T + h * 0.7;
    const capelli = P.colCapelli ?? '#4a2e1a', capC = schiarisci(capelli, 0.3), capS = scurisci(capelli, 0.45);
    const veste = P.veste ?? '#6a4224', vesteC = schiarisci(veste, 0.3), vesteS = scurisci(veste, 0.5);
    const testa = (k) => { k.moveTo(cx, T); k.bezierCurveTo(cx + W * 0.78, T, cx + W, T + h * 0.18, cx + W, T + h * 0.42); k.bezierCurveTo(cx + W, T + h * 0.62, cx + J, T + h * 0.78, cx + K, T + h * 0.94);
      k.bezierCurveTo(cx + K * 0.55, B + 0.6, cx - K * 0.55, B + 0.6, cx - K, T + h * 0.94); k.bezierCurveTo(cx - J, T + h * 0.78, cx - W, T + h * 0.62, cx - W, T + h * 0.42);
      k.bezierCurveTo(cx - W, T + h * 0.18, cx - W * 0.78, T, cx, T); k.closePath(); };
    const coperto = ['cuffia', 'elmo', 'cappuccio'].includes(P.capo);
    // ── Il corpo e la veste
    const spalle = (k) => { k.moveTo(4, 121); k.bezierCurveTo(4, 94, 14, B + 6, cx - 11, B + 2); k.lineTo(cx + 11, B + 2); k.bezierCurveTo(82, B + 6, 92, 94, 92, 121); k.closePath(); };
    forma(c, spalle, lin(c, 8, B, 90, 120, [[0, vesteC], [0.45, veste], [1, vesteS]]), (k) => {
      macchia(k, 20, B + 16, 14, 8, schiarisci(veste, 0.45), 0.4, -0.4);
      if (P.abito !== 'maglia') pennellate(k, r, 26, (q) => [10 + q() * 76, B + 12 + q() * 36], [vesteS, vesteC], { lung: 7, ang: Math.PI / 2, var: 0.5, w: 1, a: 0.3 });
      if (P.abito === 'maglia' || P.abito === 'tabarro') {
        for (let y = B; y < 121; y += 2) for (let x = (y / 2) % 2 ? 0 : 1; x < RW; x += 2) { k.fillStyle = 'rgba(230,236,242,0.55)'; k.fillRect(x, y, 1, 1); k.fillStyle = 'rgba(10,12,14,0.5)'; k.fillRect(x + 1, y + 1, 1, 1); }
      }
      if (P.abito === 'gambeson') for (let x = 8; x < 90; x += 6) tratto(k, (q) => { q.moveTo(x, B); q.quadraticCurveTo(x + 2, B + 24, x, 121); }, vesteS, 1, 0.6);
      macchia(k, cx, B + 3, 22, 6, '#140a04', 0.55);
    }, ['#140a04', 0.8]);
    if (P.abito === 'tunica' || P.abito === 'camicia') {
      forma(c, (k) => { k.moveTo(cx - 8, B + 2); k.lineTo(cx, B + 16); k.lineTo(cx + 8, B + 2); k.closePath(); }, lin(c, 0, B, 0, B + 16, [[0, '#e8dcc4'], [1, '#9a8a6a']]), null, ['#3a2e1e', 0.7]);
      for (let i = 0; i < 3; i++) tratto(c, (k) => { k.moveTo(cx - 5 + i * 1.6, B + 5 + i * 3); k.lineTo(cx + 5 - i * 1.6, B + 5 + i * 3); }, '#5a3a1a', 0.7);
    }
    if (P.abito === 'camicia') {   // il mantello sulle spalle, chiuso da una fibbia
      for (const sg of [-1, 1]) forma(c, (k) => { k.moveTo(cx + sg * 46, 121); k.bezierCurveTo(cx + sg * 44, 94, cx + sg * 34, B + 6, cx + sg * 14, B + 3); k.lineTo(cx + sg * 9, B + 9); k.bezierCurveTo(cx + sg * 22, B + 14, cx + sg * 30, 104, cx + sg * 30, 121); k.closePath(); },
        lin(c, cx + sg * 10, B, cx + sg * 46, 120, [[0, schiarisci(P.mantello ?? '#5a4a3a', 0.2)], [1, scurisci(P.mantello ?? '#5a4a3a', 0.5)]]), null, ['#140a04', 0.85]);
      forma(c, ell(cx + 12, B + 8, 2.4, 2.4), '#b8a060', null, ['#2a1a04', 0.9]);
    }
    if (P.abito === 'tonaca') {
      forma(c, rett(cx - 12, B + 1, 24, 4), lin(c, 0, B + 1, 0, B + 5, [[0, '#ffffff'], [1, '#b8b0a0']]), null, ['#3a3428', 0.7]);
      for (let y = B + 10; y < 121; y += 6) forma(c, ell(cx, y, 1, 1), '#5a5a60');
      tratto(c, (k) => { k.moveTo(cx, B + 6); k.lineTo(cx, 121); }, '#000000', 1, 0.5);
    }
    if (P.abito === 'saio') {
      if (P.capo !== 'cappuccio') forma(c, (k) => { k.moveTo(cx - 20, B + 8); k.quadraticCurveTo(cx, B + 18, cx + 20, B + 8); k.quadraticCurveTo(cx + 14, B - 2, cx, B); k.quadraticCurveTo(cx - 14, B - 2, cx - 20, B + 8); k.closePath(); },
        lin(c, 0, B - 2, 0, B + 18, [[0, vesteC], [1, vesteS]]), null, ['#140a04', 0.85]);
      tratto(c, (k) => { k.moveTo(cx + 14, B + 14); k.quadraticCurveTo(cx + 17, B + 30, cx + 15, 121); }, '#d8c8a0', 1.6);
    }
    if (P.abito === 'tabarro') {
      forma(c, (k) => { k.moveTo(cx - 20, 121); k.lineTo(cx - 17, B + 8); k.quadraticCurveTo(cx, B + 12, cx + 17, B + 8); k.lineTo(cx + 20, 121); k.closePath(); }, lin(c, cx - 20, 0, cx + 20, 0, [[0, schiarisci(P.tabarro, 0.3)], [0.5, P.tabarro], [1, scurisci(P.tabarro, 0.5)]]), (k) => {
        forma(k, (q) => { q.moveTo(cx, B + 16); q.lineTo(cx + 6, B + 26); q.lineTo(cx, B + 36); q.lineTo(cx - 6, B + 26); q.closePath(); }, '#e8c050', null, ['#3a2404', 0.8]);
      }, ['#1a0604', 0.9]);
    }
    if (P.abito === 'pelliccia') {
      forma(c, (k) => { k.moveTo(6, 104); k.bezierCurveTo(14, B + 4, 30, B + 1, cx, B + 2); k.bezierCurveTo(66, B + 1, 82, B + 4, 90, 104); k.bezierCurveTo(74, B + 18, 58, B + 22, cx, B + 22); k.bezierCurveTo(38, B + 22, 22, B + 18, 6, 104); k.closePath(); },
        lin(c, 0, B, 0, B + 22, [[0, P.pelo ?? '#f0ece4'], [1, scurisci(P.pelo ?? '#f0ece4', 0.35)]]), (k) => {
          pennellate(k, r, 160, (q) => [6 + q() * 84, B + q() * 22], ['#ffffff', scurisci(P.pelo ?? '#f0ece4', 0.3)], { lung: 2.4, ang: Math.PI / 2, var: 1.2, w: 0.7, a: 0.6 });
          if (P.ermellino) for (let i = 0; i < 14; i++) forma(k, ell(10 + r() * 76, B + 4 + r() * 16, 0.8, 1.6), '#141010');
        }, ['#3a3428', 0.6]);
      tratto(c, (k) => { k.moveTo(cx - 14, B + 18); k.quadraticCurveTo(cx, B + 30, cx + 14, B + 18); }, '#e8c050', 1.4);
      forma(c, ell(cx, B + 25, 3, 3), rad(c, cx - 0.8, B + 24.2, 0.3, 3.2, [[0, '#ff8a7a'], [1, '#6a0a06']]), null, ['#3a2404', 0.9]);
    }
    if (P.capo === 'cappuccio') {   // il cappuccio alzato: la parte dietro la testa e sulle spalle
      const C = P.colCapo ?? veste;
      forma(c, (k) => { k.moveTo(cx - W - 14, B + 18); k.bezierCurveTo(cx - W - 12, T - 4, cx - W + 2, T - 9, cx, T - 9); k.bezierCurveTo(cx + W - 2, T - 9, cx + W + 12, T - 4, cx + W + 14, B + 18);
        k.quadraticCurveTo(cx, B + 26, cx - W - 14, B + 18); k.closePath(); },
        lin(c, cx - W - 14, T, cx + W + 14, B + 20, [[0, schiarisci(C, 0.3)], [0.5, C], [1, scurisci(C, 0.5)]]), (k) => {
          tratto(k, (q) => { q.moveTo(cx - W - 6, B + 6); q.quadraticCurveTo(cx - W - 4, T + 10, cx - 4, T - 6); }, scurisci(C, 0.5), 1, 0.5);
          macchia(k, cx, T + h * 0.55, W + 2, h * 0.6, '#0a0604', 0.75);
        }, ['#0e0a06', 0.85]);
    }
    if (P.capelli === 'lunghi') forma(c, (k) => { k.moveTo(cx - W - 3, T + h * 0.3); k.bezierCurveTo(cx - W - 5, B, cx - W - 2, B + 8, cx - W + 4, B + 8); k.lineTo(cx + W - 4, B + 8);
      k.bezierCurveTo(cx + W + 2, B + 8, cx + W + 5, B, cx + W + 3, T + h * 0.3); k.closePath(); }, lin(c, 0, T, 0, B + 8, [[0, capelli], [1, capS]]), (k) => {
        pennellate(k, r, 40, (q) => [cx + (q() > 0.5 ? 1 : -1) * (W - 2 + q() * 5), T + h * 0.4 + q() * h * 0.7], [capC, capS], { lung: 6, ang: Math.PI / 2, var: 0.3, w: 0.8, a: 0.7 });
      }, ['#0e0a06', 0.7]);
    // ── Collo, colletto, orecchie, testa
    forma(c, (k) => { k.moveTo(cx - J * 0.58, B - 10); k.lineTo(cx + J * 0.58, B - 10); k.lineTo(cx + J * 0.7, B + 5); k.quadraticCurveTo(cx, B + 9, cx - J * 0.7, B + 5); k.closePath(); },
      lin(c, cx - J, 0, cx + J, 0, [[0, pelle], [1, scuro]]), (k) => macchia(k, cx, B - 6, J, 5, '#2a0e06', 0.65), ['#24100a', 0.6]);
    if (P.abito === 'gambeson' || P.capo === 'elmo') {   // il collo di maglia
      forma(c, (k) => { k.moveTo(cx - J - 3, B + 6); k.lineTo(cx - J + 1, B - 4); k.quadraticCurveTo(cx, B + 2, cx + J - 1, B - 4); k.lineTo(cx + J + 3, B + 6); k.quadraticCurveTo(cx, B + 12, cx - J - 3, B + 6); k.closePath(); }, lin(c, cx - J, 0, cx + J, 0, [[0, '#a8acb0'], [1, '#3a3c40']]), (k) => {
        for (let y = B - 6; y < B + 14; y += 2) for (let x = (y / 2) % 2 ? 26 : 27; x < 72; x += 2) { k.fillStyle = 'rgba(240,244,248,0.6)'; k.fillRect(x, y, 1, 1); k.fillStyle = 'rgba(10,12,14,0.55)'; k.fillRect(x + 1, y + 1, 1, 1); }
      }, ['#101214', 0.85]);
    }
    if (!coperto) for (const sg of [-1, 1]) forma(c, ell(cx + sg * (W + 0.8), yO + 1, 3 * (P.orecchie ?? 1), 5.6 * (P.orecchie ?? 1)), sg < 0 ? pelle : scuro, (k) => macchia(k, cx + sg * (W + 1), yO + 1, 1.3, 3.4, '#4a1a0a', 0.6), ['#24100a', 0.65]);
    forma(c, testa, pelle, (k) => {
      k.fillStyle = lin(k, cx - W, 0, cx + W, 0, [[0, chiaro, 0.55], [0.45, pelle, 0], [1, scuro, 0.6]]); k.fillRect(0, 0, RW, RH);
      macchia(k, cx - 4, T + h * 0.18, W * 0.6, h * 0.12, '#fff0dc', 0.35);
      macchia(k, cx - dxO, yO + h * 0.17, 6, 4, P.guance ?? '#e06048', P.rossore ?? 0.25); macchia(k, cx + dxO, yO + h * 0.17, 6, 4, P.guance ?? '#e06048', (P.rossore ?? 0.25) * 0.8);
      macchia(k, cx, B + 2, K + 10, 6, '#4a1a0a', 0.5); macchia(k, cx + W, yO + 4, 5, h * 0.35, '#3a1408', 0.4);
      if (P.magro) { macchia(k, cx - dxO - 1, yO + h * 0.24, 4.5, 5, '#5a2a14', 0.35); macchia(k, cx + dxO + 1, yO + h * 0.24, 4.5, 5, '#3a1408', 0.4); macchia(k, cx - dxO, yO + h * 0.1, 5, 2.4, chiaro, 0.4); }
      if (P.eta === 'vecchio' || P.eta === 'adulto') {
        const a = P.eta === 'vecchio' ? 0.45 : 0.25;
        for (const dy of [0, 3]) tratto(k, (q) => { q.moveTo(cx - W * 0.45, T + h * 0.26 + dy); q.quadraticCurveTo(cx, T + h * 0.23 + dy, cx + W * 0.45, T + h * 0.26 + dy); }, '#8a4a30', 0.7, a);
        tratto(k, (q) => { q.moveTo(cx - 5, yN - 1); q.quadraticCurveTo(cx - 9, yB - 4, cx - 8, yB + 2); q.moveTo(cx + 5, yN - 1); q.quadraticCurveTo(cx + 9, yB - 4, cx + 8, yB + 2); }, '#7a3a24', 0.9, a);
      }
      if (P.lentiggini) for (let i = 0; i < 26; i++) { const x = cx + (r() - 0.5) * W * 1.3, y = yO + 2 + r() * h * 0.22; k.fillStyle = 'rgba(150,70,30,0.5)'; k.fillRect(Math.floor(x), Math.floor(y), 1, 1); }
      if (P.farina) for (let i = 0; i < 8; i++) macchia(k, cx + (r() - 0.5) * W * 1.6, T + r() * h * 0.9, 3 + r() * 3, 2 + r() * 2, '#ffffff', 0.3);
    }, ['#24100a', 0.75]);
    // ── Capelli davanti
    if (P.capelli && P.capelli !== 'tonsura') {
      const radi = P.capelli === 'radi', cima = radi ? T + h * 0.08 : T - 2;
      if (!radi) forma(c, (k) => { k.moveTo(cx - W - 0.6, T + h * 0.44); k.bezierCurveTo(cx - W - 1, cima, cx + W + 1, cima, cx + W + 0.6, T + h * 0.44);
        k.bezierCurveTo(cx + W - 2.5, T + h * 0.24, cx + 6, T + h * 0.12, cx, T + h * 0.15); k.bezierCurveTo(cx - 6, T + h * 0.12, cx - W + 2.5, T + h * 0.24, cx - W - 0.6, T + h * 0.44); k.closePath(); },
        lin(c, cx - W, T, cx + W, T + h * 0.4, [[0, capC], [0.5, capelli], [1, capS]]), (k) => {
          pennellate(k, r, P.capelli === 'rasati' ? 0 : 50, (q) => [cx + (q() - 0.5) * W * 2, T - 2 + q() * h * 0.3], [capC, capS], { lung: 4, ang: 0.3, var: 1.2, w: 0.7, a: 0.6 });
          if (P.capelli === 'rasati') for (let i = 0; i < 40; i++) { k.fillStyle = r() > 0.5 ? 'rgba(10,8,6,0.22)' : 'rgba(160,150,140,0.18)'; k.fillRect(Math.floor(cx - W + r() * W * 2), Math.floor(T - 2 + r() * h * 0.4), 1, 1); }
        }, ['#0e0a06', 0.7]);
      else for (const sg of [-1, 1]) forma(c, (k) => { k.moveTo(cx + sg * (W - 5), T + h * 0.12); k.quadraticCurveTo(cx + sg * (W + 1.5), T + h * 0.2, cx + sg * (W + 1), T + h * 0.52); k.lineTo(cx + sg * (W - 1.5), T + h * 0.5); k.quadraticCurveTo(cx + sg * (W - 1.5), T + h * 0.28, cx + sg * (W - 5), T + h * 0.12); k.closePath(); },
        lin(c, 0, T, 0, T + h * 0.5, [[0, capC], [1, capS]]), null, ['#0e0a06', 0.6]);
      if (radi) pennellate(c, r, 10, (q) => [cx + (q() - 0.5) * W, T + 1 + q() * 3], [capelli], { lung: 4, ang: 0.2, var: 1, w: 0.5, a: 0.5 });
      if (P.capelli === 'arruffati') pennellate(c, r, 30, (q) => { const a = Math.PI + q() * Math.PI; return [cx + Math.cos(a) * (W + 0.5), T + h * 0.4 + Math.sin(a) * (h * 0.42)]; }, [capelli, capC], { lung: 4.4, ang: -Math.PI / 2, var: 2.6, w: 1, a: 0.9 });
      if (P.capelli === 'lunghi') for (const sg of [-1, 1]) pennellate(c, r, 16, (q) => [cx + sg * (W - 1 + q() * 2.4), T + h * 0.3 + q() * h * 0.4], [capelli, capS], { lung: 6, ang: Math.PI / 2, var: 0.3, w: 0.9, a: 0.8 });
    }
    if (P.capelli === 'tonsura') {
      for (const sg of [-1, 1]) forma(c, (k) => { k.moveTo(cx + sg * (W - 8), T + h * 0.14); k.quadraticCurveTo(cx + sg * (W + 1.5), T + h * 0.16, cx + sg * (W + 1), T + h * 0.5); k.lineTo(cx + sg * (W - 1.4), T + h * 0.48);
        k.quadraticCurveTo(cx + sg * (W - 2), T + h * 0.27, cx + sg * (W - 8), T + h * 0.24); k.closePath(); }, lin(c, 0, T, 0, T + h * 0.5, [[0, capC], [1, capS]]), null, ['#0e0a06', 0.6]);
      forma(c, (k) => { k.moveTo(cx - W + 8, T + h * 0.14); k.quadraticCurveTo(cx, T + h * 0.09, cx + W - 8, T + h * 0.14); k.lineTo(cx + W - 8, T + h * 0.24); k.quadraticCurveTo(cx, T + h * 0.2, cx - W + 8, T + h * 0.24); k.closePath(); }, lin(c, 0, T, 0, T + h * 0.25, [[0, capC], [1, capS]]), null, ['#0e0a06', 0.6]);
    }
    // ── Lineamenti: sopracciglia, occhi, naso, bocca
    const colS = P.colSopracciglia ?? capS;
    for (const sg of [-1, 1]) {
      const x0 = cx + sg * 2.2, x1 = cx + sg * (dxO + 5), y0 = yO - 4.2, sp = P.sopracciglia ?? 'dritte';
      const yi = sp === 'aggrottate' ? y0 + 1.2 : sp === 'alzate' || (sp === 'una' && sg > 0) ? y0 - 1.6 : y0, ye = sp === 'aggrottate' ? y0 - 0.8 : y0 + (sp === 'alzate' ? -0.4 : 0.4);
      tratto(c, (k) => { k.moveTo(x0, yi); k.quadraticCurveTo((x0 + x1) / 2, Math.min(yi, ye) - (sp === 'alzate' || (sp === 'una' && sg > 0) ? 1.6 : 0.6), x1, ye); }, colS, P.spessoreSopracciglia ?? 1.6);
    }
    for (const sg of [-1, 1]) occhio(c, cx + sg * dxO, yO, { iride: P.iride ?? '#5a4030', strizza: P.strizza ?? 0, verso: 1, incavo: P.incavo ?? 0.45, chiuso: P.palpebre ?? 0, pelle });
    if (P.occhiali) { for (const sg of [-1, 1]) tratto(c, (k) => k.arc(cx + sg * dxO, yO, 4.4, 0, Math.PI * 2), '#3a2a1a', 0.9); tratto(c, (k) => { k.moveTo(cx - dxO + 4.4, yO - 0.5); k.quadraticCurveTo(cx, yO - 2, cx + dxO - 4.4, yO - 0.5); }, '#3a2a1a', 0.9); for (const sg of [-1, 1]) macchia(c, cx + sg * dxO - 1.5, yO - 1.6, 1.4, 1, '#ffffff', 0.6); }
    const naso = P.naso ?? 'dritto';
    tratto(c, (k) => { k.moveTo(cx - 1, yO - 1); naso === 'aquilino' ? k.quadraticCurveTo(cx - 2.6, yO + 3, cx - 1.6, yN - 1) : k.lineTo(cx - 1.4, yN - 1.6); }, chiaro, 1.3, 0.5);
    tratto(c, (k) => { k.moveTo(cx + 2, yO); naso === 'aquilino' ? k.quadraticCurveTo(cx + 3.4, yO + 3, cx + 2.6, yN - 1) : k.lineTo(cx + 2.6, yN - 1.6); }, scuro, 1, 0.45);
    const nl = naso === 'largo' ? 4.6 : naso === 'piccolo' ? 2.6 : 3.4;
    forma(c, ell(cx + 0.4, yN, nl, naso === 'aquilino' ? 3 : 2.6), rad(c, cx - 0.8, yN - 1, 0.4, nl + 1, [[0, chiaro], [0.7, pelle], [1, scuro]]));
    if (naso === 'aquilino') forma(c, (k) => { k.moveTo(cx - 2, yN + 0.6); k.quadraticCurveTo(cx + 0.4, yN + 3.6, cx + 2.8, yN + 0.6); k.closePath(); }, scuro);
    if (naso === 'piccolo') macchia(c, cx, yN - 1.6, 1.6, 1, '#ffffff', 0.4);
    for (const sg of [-1, 1]) forma(c, ell(cx + 0.4 + sg * (nl * 0.55), yN + 1.2, 1.1, 0.7), '#2a0e06');
    macchia(c, cx + 0.4, yN + 2.8, nl + 1, 1.4, '#3a1408', 0.4);
    // Barba e baffi
    const barba = P.barba, colB = P.colBarba ?? capelli;
    if (barba === 'piena' || barba === 'corta') {
      const giu = barba === 'piena' ? 9 : 3;
      forma(c, (k) => { k.moveTo(cx - W + 0.6, T + h * 0.56); k.bezierCurveTo(cx - W + 1, B - 2, cx - 9, B + giu, cx, B + giu + 1); k.bezierCurveTo(cx + 9, B + giu, cx + W - 1, B - 2, cx + W - 0.6, T + h * 0.56);
        k.bezierCurveTo(cx + W - 4, T + h * 0.7, cx + 7, yB - 3.4, cx + 4.6, yB - 2.6); k.quadraticCurveTo(cx, yB + 3.6, cx - 4.6, yB - 2.6); k.bezierCurveTo(cx - 7, yB - 3.4, cx - W + 4, T + h * 0.7, cx - W + 0.6, T + h * 0.56); k.closePath(); },
        lin(c, cx - W, T + h * 0.6, cx + W, B + giu, [[0, schiarisci(colB, 0.25)], [0.5, colB], [1, scurisci(colB, 0.5)]]), (k) => {
          pennellate(k, r, barba === 'piena' ? 90 : 50, (q) => [cx + (q() - 0.5) * W * 2, T + h * 0.6 + q() * (h * 0.4 + giu)], [schiarisci(colB, 0.4), scurisci(colB, 0.5)], { lung: barba === 'piena' ? 4 : 2, ang: Math.PI / 2, var: 0.6, w: 0.7, a: 0.7 });
        }, ['#0e0a06', 0.6]);
    }
    if (barba === 'ispida') {
      c.save(); c.beginPath(); testa(c); c.clip();
      forma(c, (k) => { k.moveTo(cx - W, T + h * 0.58); k.bezierCurveTo(cx - W, B, cx - 8, B + 2, cx, B + 2); k.bezierCurveTo(cx + 8, B + 2, cx + W, B, cx + W, T + h * 0.58);
        k.bezierCurveTo(cx + W - 4, T + h * 0.7, cx + 6, yB - 4, cx, yB - 3.6); k.bezierCurveTo(cx - 6, yB - 4, cx - W + 4, T + h * 0.7, cx - W, T + h * 0.58); k.closePath(); },
        lin(c, 0, T + h * 0.58, 0, B, [[0, colB, 0], [0.25, colB, 0.32], [1, colB, 0.42]]), (k) => {
          pennellate(k, r, 26, (q) => [cx + (q() - 0.5) * W * 1.8, T + h * 0.68 + q() * h * 0.3], [scurisci(colB, 0.3)], { lung: 1.6, ang: Math.PI / 2, var: 0.8, w: 0.5, a: 0.3 });
        });
      c.restore();
    }
    if (barba === 'pizzetto') forma(c, (k) => { k.moveTo(cx - 4.4, yB + 3); k.quadraticCurveTo(cx, yB + 2.2, cx + 4.4, yB + 3); k.quadraticCurveTo(cx + 4.6, B - 1, cx + 1.4, B + 2.4); k.quadraticCurveTo(cx, B + 3, cx - 1.4, B + 2.4); k.quadraticCurveTo(cx - 4.6, B - 1, cx - 4.4, yB + 3); k.closePath(); },
      lin(c, 0, yB, 0, B + 7, [[0, schiarisci(colB, 0.2)], [1, scurisci(colB, 0.4)]]), (k) => pennellate(k, r, 16, (q) => [cx - 3 + q() * 6, yB + 3 + q() * 8], [scurisci(colB, 0.5)], { lung: 3, ang: Math.PI / 2, w: 0.6 }), ['#0e0a06', 0.6]);
    if (barba || P.baffi) {
      const grandi = P.baffi === 'grandi', sottili = P.baffi === 'sottili';
      forma(c, (k) => { k.moveTo(cx, yB - 3.4); k.bezierCurveTo(cx - 4, yB - 4.2, cx - 7, yB - 2.6, sottili ? cx - 6.4 : cx - 9, grandi ? yB + 3.6 : yB - 0.4); k.bezierCurveTo(cx - 6, yB - (sottili ? 2.2 : 0.6), cx - 3, yB - 1.6, cx, yB - 1.6);
        k.bezierCurveTo(cx + 3, yB - 1.6, cx + 6, yB - (sottili ? 2.2 : 0.6), sottili ? cx + 6.4 : cx + 9, grandi ? yB + 3.6 : yB - 0.4); k.bezierCurveTo(cx + 7, yB - 2.6, cx + 4, yB - 4.2, cx, yB - 3.4); k.closePath(); },
        lin(c, 0, yB - 5, 0, yB + 3, [[0, schiarisci(colB, 0.3)], [1, scurisci(colB, 0.35)]]), (k) => pennellate(k, r, 20, (q) => [cx - 8 + q() * 16, yB - 4 + q() * 3], [schiarisci(colB, 0.45), scurisci(colB, 0.5)], { lung: 3, ang: 0.2, var: 1.4, w: 0.6, a: 0.6 }), ['#0e0a06', 0.6]);
    }
    // Bocca
    const bocca = P.bocca ?? 'seria';
    if (bocca === 'denti') { forma(c, (k) => { k.moveTo(cx - 6, yB); k.quadraticCurveTo(cx, yB + 5.4, cx + 6, yB); k.quadraticCurveTo(cx, yB + 1.6, cx - 6, yB); k.closePath(); }, '#f4ece0', null, ['#4a1208', 0.9, 1]);
      tratto(c, (k) => { k.moveTo(cx - 6.4, yB - 0.4); k.quadraticCurveTo(cx, yB + 6, cx + 6.4, yB - 0.4); }, '#4a1208', 1); }
    else {
      const curva = bocca === 'sorriso' ? 2.6 : bocca === 'triste' ? -1.6 : bocca === 'ghigno' ? 1.2 : 0.2, lw = bocca === 'sottile' ? 0.9 : 1.1;
      tratto(c, (k) => { k.moveTo(cx - 5, yB + 0.6 - (bocca === 'ghigno' ? 0 : curva * 0.3)); k.quadraticCurveTo(cx, yB + 0.6 + curva, cx + 5, yB + 0.6 - (bocca === 'ghigno' ? 1.8 : curva * 0.3)); }, '#4a1208', lw);
      if (!barba || barba === 'ispida' || barba === 'pizzetto') macchia(c, cx, yB + 2.6, 4.4, 1.4, '#c85a48', 0.6);
    }
    macchia(c, cx, B - 2.4, 5, 2, chiaro, barba && barba !== 'ispida' ? 0 : 0.3);
    if (P.cicatrice) { const [x1, y1, x2, y2] = P.cicatrice; tratto(c, (k) => { k.moveTo(x1, y1); k.lineTo(x2, y2); }, '#5a2414', 1.4, 0.4); tratto(c, (k) => { k.moveTo(x1 - 0.4, y1); k.lineTo(x2 - 0.4, y2); }, '#f0c0aa', 0.8, 0.85); }
    // ── Copricapo, costruito sulla testa
    const C = P.colCapo ?? '#4a6a2a', CC = schiarisci(C, 0.3), CS = scurisci(C, 0.5);
    if (P.capo === 'berretto' || P.capo === 'cuffiaBianca') {
      const morbido = P.capo === 'cuffiaBianca';
      forma(c, (k) => { k.moveTo(cx - W - 1.6, T + h * 0.3); k.bezierCurveTo(cx - W - 3, T - (morbido ? 12 : 7), cx + W + (morbido ? 8 : 3), T - (morbido ? 13 : 8), cx + W + (morbido ? 4 : 1.6), T + h * (morbido ? 0.22 : 0.26));
        k.quadraticCurveTo(cx, T + h * 0.14, cx - W - 1.6, T + h * 0.3); k.closePath(); },
        lin(c, cx - W, T - 8, cx + W, T + h * 0.3, [[0, CC], [0.5, C], [1, CS]]), (k) => {
          if (morbido) for (const x of [-8, 0, 8]) tratto(k, (q) => { q.moveTo(cx + x, T - 8); q.quadraticCurveTo(cx + x + 3, T, cx + x + 1, T + h * 0.2); }, CS, 0.8, 0.5);
          if (P.farina) for (let i = 0; i < 6; i++) macchia(k, cx + (r() - 0.5) * W * 1.6, T - 4 + r() * 8, 3, 2, '#ffffff', 0.4);
        }, ['#0e0a06', 0.85]);
      tratto(c, (k) => { k.moveTo(cx - W - 1.6, T + h * 0.3); k.quadraticCurveTo(cx, T + h * 0.14, cx + W + (morbido ? 4 : 1.6), T + h * (morbido ? 0.22 : 0.26)); }, morbido ? CS : scurisci(C, 0.3), morbido ? 1.6 : 3.2);
      if (!morbido) tratto(c, (k) => { k.moveTo(cx - W - 1, T + h * 0.27); k.quadraticCurveTo(cx, T + h * 0.11, cx + W + 1, T + h * 0.23); }, CC, 0.8, 0.6);
    }
    if (P.capo === 'cuffia') {   // cuffia di cuoio: copre testa e orecchie, aperta sul viso, il laccio sotto il mento
      forma(c, (k) => { k.moveTo(cx - W - 2.4, T + h * 0.86); k.bezierCurveTo(cx - W - 4, T - 2, cx + W + 4, T - 2, cx + W + 2.4, T + h * 0.86); k.lineTo(cx + W - 2.6, T + h * 0.8);
        k.bezierCurveTo(cx + W - 1.4, T + h * 0.5, cx + W - 3, T + h * 0.22, cx, T + h * 0.2); k.bezierCurveTo(cx - W + 3, T + h * 0.22, cx - W + 1.4, T + h * 0.5, cx - W + 2.6, T + h * 0.8); k.closePath(); },
        lin(c, cx - W, T, cx + W, T + h * 0.8, [[0, CC], [0.5, C], [1, CS]]), (k) => {
          tratto(k, (q) => { q.moveTo(cx, T - 1); q.lineTo(cx, T + h * 0.2); }, CS, 1, 0.8);
          for (let y = T + 2; y < T + h * 0.2; y += 2.4) { k.fillStyle = rgba(CC, 0.8); k.fillRect(cx - 1, y, 2, 1); }
        }, ['#0e0a06', 0.9]);
      tratto(c, (k) => { k.moveTo(cx - W + 1.6, T + h * 0.84); k.quadraticCurveTo(cx, B + 4, cx + W - 1.6, T + h * 0.84); }, CS, 1.4);
    }
    if (P.capo === 'elmo') {   // cuffia di maglia sotto e cappello di ferro sopra
      forma(c, (k) => { k.moveTo(cx - W - 3, B + 6); k.bezierCurveTo(cx - W - 4, T - 2, cx + W + 4, T - 2, cx + W + 3, B + 6); k.lineTo(cx + W - 2, B - 2);
        k.bezierCurveTo(cx + W - 1, T + h * 0.5, cx + W - 3, T + h * 0.26, cx, T + h * 0.24); k.bezierCurveTo(cx - W + 3, T + h * 0.26, cx - W + 1, T + h * 0.5, cx - W + 2, B - 2); k.closePath(); },
        lin(c, cx - W, T, cx + W, B, [[0, '#b8bcc0'], [1, '#2a2c30']]), (k) => {
          for (let y = T - 4; y < B + 8; y += 2) for (let x = (y / 2) % 2 ? 24 : 25; x < 74; x += 2) { k.fillStyle = 'rgba(240,244,248,0.55)'; k.fillRect(x, y, 1, 1); k.fillStyle = 'rgba(10,12,14,0.5)'; k.fillRect(x + 1, y + 1, 1, 1); }
        }, ['#101214', 0.85]);
      forma(c, (k) => { k.moveTo(cx - W - 1, T + h * 0.24); k.bezierCurveTo(cx - W - 2, T - 12, cx + W + 2, T - 12, cx + W + 1, T + h * 0.24); k.closePath(); },
        lin(c, cx - W, T - 10, cx + W, T + h * 0.2, [[0, '#e8ecf0'], [0.4, '#8a8e94'], [1, '#2a2c30']]), (k) => { macchia(k, cx - 6, T - 4, 5, 2.4, '#ffffff', 0.55); tratto(k, (q) => { q.moveTo(cx, T - 9); q.lineTo(cx, T + h * 0.22); }, '#2a2c30', 1, 0.6); }, ['#101214', 0.9]);
      forma(c, ell(cx, T + h * 0.24, W + 8, 3.4), lin(c, 0, T + h * 0.24 - 3.4, 0, T + h * 0.24 + 3.4, [[0, '#c8ccd0'], [1, '#2a2c30']]), null, ['#101214', 0.9]);
    }
    if (P.capo === 'chaperon') {   // il cappuccio arrotolato dei mercanti: il cercine sulla fronte, la cresta sopra, la becchetta che pende
      const yc = T + h * 0.2;
      forma(c, (k) => { k.moveTo(cx + W - 1, yc); k.bezierCurveTo(cx + W + 6, yc + 8, cx + W + 5, B - 4, cx + W + 7, B + 14); k.lineTo(cx + W + 2, B + 16); k.bezierCurveTo(cx + W, B - 2, cx + W + 1, yc + 12, cx + W - 4, yc + 3); k.closePath(); },
        lin(c, cx + W, yc, cx + W + 7, B + 14, [[0, C], [1, CS]]), null, ['#0e0a06', 0.85]);
      forma(c, (k) => { k.moveTo(cx - W + 1, yc - 2); k.bezierCurveTo(cx - W - 3, T - 12, cx + 8, T - 15, cx + W - 1, yc - 3); k.closePath(); },
        lin(c, cx - W, T - 14, cx + W, yc, [[0, CC], [1, CS]]), (k) => { for (const x of [-9, -3, 3]) tratto(k, (q) => { q.moveTo(cx + x, T - 9); q.quadraticCurveTo(cx + x + 3, T - 3, cx + x + 2, yc); }, CS, 0.8, 0.6); }, ['#0e0a06', 0.85]);
      forma(c, (k) => { k.moveTo(cx - W - 2.6, yc + 2); k.bezierCurveTo(cx - W - 3, yc - 8, cx + W + 3, yc - 8, cx + W + 2.6, yc + 2); k.bezierCurveTo(cx + W + 2, yc + 6, cx - W - 2, yc + 6, cx - W - 2.6, yc + 2); k.closePath(); },
        lin(c, 0, yc - 7, 0, yc + 5, [[0, CC], [0.5, C], [1, CS]]), (k) => {
          for (let x = cx - W - 2; x < cx + W + 3; x += 4) tratto(k, (q) => { q.moveTo(x, yc - 6); q.quadraticCurveTo(x + 3, yc - 1, x + 1, yc + 4.4); }, CS, 0.8, 0.6);
        }, ['#0e0a06', 0.9]);
    }
    if (P.capo === 'cerchio') {
      tratto(c, (k) => { k.moveTo(cx - W - 0.4, T + h * 0.27); k.quadraticCurveTo(cx, T + h * 0.15, cx + W + 0.4, T + h * 0.27); }, '#5a3a08', 3.6);
      tratto(c, (k) => { k.moveTo(cx - W - 0.4, T + h * 0.27); k.quadraticCurveTo(cx, T + h * 0.15, cx + W + 0.4, T + h * 0.27); }, '#e8c050', 2.4);
      tratto(c, (k) => { k.moveTo(cx - W, T + h * 0.25); k.quadraticCurveTo(cx, T + h * 0.13, cx + W, T + h * 0.25); }, '#fff4b0', 0.7, 0.9);
      for (const t of [-0.7, -0.35, 0, 0.35, 0.7]) { const x = cx + t * W, y = T + h * 0.21 - (1 - t * t) * h * 0.06 + Math.abs(t) * 2;
        forma(c, (k) => { k.moveTo(x - 1.8, y); k.lineTo(x, y - 4); k.lineTo(x + 1.8, y); k.closePath(); }, '#e8c050', null, ['#5a3a08', 0.9]);
        if (t === 0) forma(c, ell(x, y + 1, 1.4, 1.4), '#c82a1a'); }
    }
    if (P.capo === 'cappuccio') {   // l'orlo del cappuccio che incornicia il viso
      const Cc = P.colCapo ?? veste;
      forma(c, (k) => { k.moveTo(cx - W - 6, B + 4); k.bezierCurveTo(cx - W - 9, T - 30, cx + W + 9, T - 30, cx + W + 6, B + 4); k.lineTo(cx + W + 1, B - 2);
        k.bezierCurveTo(cx + W + 1, T + h * 0.4, cx + W - 3, T + h * 0.2, cx, T + h * 0.19); k.bezierCurveTo(cx - W + 3, T + h * 0.2, cx - W - 1, T + h * 0.4, cx - W - 1, B - 2); k.closePath(); },
        lin(c, cx - W - 6, T, cx + W + 6, B, [[0, schiarisci(Cc, 0.35)], [0.5, Cc], [1, scurisci(Cc, 0.5)]]), (k) => {
          tratto(k, (q) => { q.moveTo(cx - W - 1, B - 2); q.bezierCurveTo(cx - W - 1, T + h * 0.4, cx - W + 3, T + h * 0.2, cx, T + h * 0.19); q.bezierCurveTo(cx + W - 3, T + h * 0.2, cx + W + 1, T + h * 0.4, cx + W + 1, B - 2); }, scurisci(Cc, 0.6), 2, 0.6);
        }, ['#0e0a06', 0.85]);
    }
    SIMBOLI[P.simbolo]?.(c);
    corniceRitratto(c);
  };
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
    // Il boccale di peltro con la schiuma, appoggiato sulla mensola a sinistra (il simbolo del mestiere)
    const mx = 13, my = 84;
    macchia(c, mx + 7, 107, 11, 2.4, '#000000', 0.5);
    const ansa = (d) => (k) => { k.moveTo(mx + 13.5, my + 7 + d); k.bezierCurveTo(mx + 21 - d, my + 7 + d, mx + 21 - d, my + 19 - d, mx + 13.5, my + 19 - d); };
    tratto(c, ansa(0), '#1e1e1c', 4); tratto(c, ansa(0), '#7a7a76', 2.6); tratto(c, ansa(0.8), '#d0d0c8', 0.8, 0.8);
    forma(c, rett(mx, my + 3, 14, 20), lin(c, mx, 0, mx + 14, 0, [[0, '#5a5a56'], [0.25, '#e4e4dc'], [0.5, '#9a9a94'], [1, '#2a2a28']]), (k) => {
      for (const y of [my + 7, my + 19]) { tratto(k, (q) => { q.moveTo(mx, y); q.lineTo(mx + 14, y); }, '#2a2a28', 1, 0.7); tratto(k, (q) => { q.moveTo(mx, y + 1); q.lineTo(mx + 14, y + 1); }, '#f0f0e8', 0.7, 0.4); }
    }, ['#1a1a18', 0.85]);
    for (const [x, y, rr] of [[mx + 2, my + 2, 3.2], [mx + 6, my + 1, 3.6], [mx + 10.5, my + 1.5, 3.4], [mx + 13.5, my + 3, 2.4], [mx + 4, my + 4, 2.2], [mx + 12, my + 4, 2]]) forma(c, ell(x, y, rr, rr * 0.8), rad(c, x - 1, y - 1, 0.3, rr, [[0, '#ffffff'], [1, '#d6c8a8']]));
    forma(c, (k) => { k.moveTo(mx + 1, my + 4); k.quadraticCurveTo(mx - 0.6, my + 8, mx + 0.4, my + 11); k.quadraticCurveTo(mx + 2, my + 8, mx + 2.6, my + 5); k.closePath(); }, '#f4ecd8');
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
        pennellate(k, r, 40, (q) => [30 + q() * 36, 17 + q() * 14], ['#5a4a3c', '#0e0a06'], { lung: 2, ang: 0.4, var: 1, w: 0.6, a: 0.35 });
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
      k.fillStyle = lin(k, 0, 52, 0, 76, [[0, '#4a3a2c', 0.5], [1, '#0e0a06', 0.6]]); k.fillRect(28, 50, 40, 28);
      pennellate(k, r, 70, (q) => [30 + q() * 36, 54 + q() * 21], ['#5a4634', '#0e0a06'], { lung: 2.4, ang: Math.PI / 2, var: 0.7, w: 0.6, a: 0.45 });
      forgia(k, 64, 64, 4, 8, 0.4);
    });
    forma(c, (k) => { k.moveTo(41, 61); k.quadraticCurveTo(48, 58.4, 55, 61); k.quadraticCurveTo(51.5, 62.6, 48, 62.2); k.quadraticCurveTo(44.5, 62.6, 41, 61); k.closePath(); }, 'rgba(24,18,14,0.85)');
    tratto(c, (k) => { k.moveTo(43, 64.6); k.lineTo(53, 64.4); }, '#1a0804', 1.1);
    macchia(c, 48, 66.4, 3.6, 1, '#9a6a52', 0.5);
    // Il martello appoggiato in piedi sulla mensola a sinistra, la testa in alto (il simbolo del mestiere)
    macchia(c, 22, 107, 9, 2.2, '#000000', 0.5);
    const manico = (d) => (k) => { k.moveTo(21 + d, 106); k.lineTo(21 + d, 72); };
    tratto(c, manico(0), '#2a1608', 4.6); tratto(c, manico(0), '#a8743e', 3); tratto(c, manico(-0.7), '#e0b070', 0.8, 0.7);
    forma(c, rett(19, 98, 4, 7), lin(c, 19, 0, 23, 0, [[0, '#6a3a1a'], [1, '#2a1406']]), null, ['#140a04', 0.8]);
    forma(c, rett(13, 66, 17, 8), lin(c, 0, 66, 0, 74, [[0, '#a8a8a6'], [0.35, '#5e5e5e'], [1, '#1e1e20']]), (k) => {
      tratto(k, (q) => { q.moveTo(13, 66.8); q.lineTo(30, 66.8); }, '#eef2f6', 0.8, 0.8);
      macchia(k, 28, 73, 5, 2.6, '#ff8a34', 0.45);
    }, ['#0a0a0c', 0.9]);
    forma(c, rett(28.5, 65, 3, 10), lin(c, 0, 65, 0, 75, [[0, '#8a8a88'], [1, '#2a2a2a']]), null, ['#0a0a0c', 0.9]);
    corniceRitratto(c);
  },
  // Lo stalliere: giovane, lentigginoso, capelli rossicci arruffati sotto il berretto di feltro, orecchie a sventola.
  stalliere: ritrattoDi({ fondo: ['#8a5a2a', '#2a1406', '#e8c060'], T: 25, B: 72, W: 16.5, J: 13.5, K: 7, pelle: '#e8b08a', lentiggini: true, rossore: 0.35, orecchie: 1.15,
    capelli: 'arruffati', colCapelli: '#b0582a', capo: 'berretto', colCapo: '#4e6a2a', iride: '#6a8a5a', sopracciglia: 'alzate', spessoreSopracciglia: 1.2, naso: 'piccolo', bocca: 'ghigno',
    abito: 'tunica', veste: '#6a6a34', simbolo: 'ferro', seme: 31 }),
  // Il guaritore: vecchio e magro, il cappuccio verde, il pizzetto bianco, gli occhiali, il naso lungo.
  guaritore: ritrattoDi({ fondo: ['#3a5a4a', '#0a1a12', '#c8d8a0'], T: 23, B: 74, W: 15.5, J: 12, K: 6, pelle: '#d8a884', eta: 'vecchio', magro: true, rossore: 0.12,
    capelli: null, capo: 'cappuccio', colCapo: '#3e5a34', barba: 'pizzetto', colBarba: '#e8e4dc', colSopracciglia: '#e0dcd4', spessoreSopracciglia: 1.3,
    iride: '#5a6a7a', palpebre: 0.3, occhiali: true, naso: 'aquilino', bocca: 'sottile', abito: 'saio', veste: '#3e5a34', simbolo: 'ampolla', seme: 37 }),
  // Il chierico: viso tondo e liscio, rasato, la tonsura, la tonaca nera col collare bianco, lo sguardo mite.
  chierico: ritrattoDi({ fondo: ['#b8902e', '#3a2a08', '#fff0b0'], T: 22, B: 73, W: 19, J: 16.5, K: 9.5, pelle: '#ecbea0', rossore: 0.3,
    capelli: 'tonsura', colCapelli: '#5a3e28', iride: '#6a5a40', palpebre: 0.25, sopracciglia: 'alzate', spessoreSopracciglia: 1.1, naso: 'dritto', bocca: 'sottile',
    abito: 'tonaca', veste: '#1e1c22', simbolo: 'croce', seme: 41 }),
  // Il frate: scavato e sereno, il cappuccio bruno alzato, la barba lunga, gli occhi bassi.
  frate: ritrattoDi({ fondo: ['#4a6a3a', '#0e1a0a', '#d8d0a0'], T: 24, B: 72, W: 15.5, J: 13, K: 7, pelle: '#c89068', eta: 'adulto', magro: true, rossore: 0.15,
    capelli: null, capo: 'cappuccio', colCapo: '#6a4a2c', barba: 'piena', colBarba: '#5a3a22', iride: '#4a3020', palpebre: 0.6, sopracciglia: 'dritte', naso: 'dritto', bocca: 'seria',
    abito: 'saio', veste: '#6a4a2c', simbolo: 'rosario', seme: 43 }),
  // Il maestro d'armi: vecchio soldato, mascella quadra, capelli grigi a spazzola, barba ispida, la cicatrice sull'occhio.
  maestroArmi: ritrattoDi({ fondo: ['#8a2a1a', '#2a0806', '#e8c060'], T: 23, B: 74, W: 18.5, J: 18, K: 10.5, pelle: '#c8906a', eta: 'vecchio', rossore: 0.15,
    capelli: 'rasati', colCapelli: '#9a968e', barba: 'ispida', colBarba: '#a8a49a', colSopracciglia: '#8a867e', sopracciglia: 'aggrottate', spessoreSopracciglia: 2,
    iride: '#6a7a7a', incavo: 0.6, naso: 'largo', bocca: 'seria', cicatrice: [55, 37, 59, 54], abito: 'gambeson', veste: '#8a7a5a', simbolo: 'spada', seme: 47 }),
  // L'armaiolo: largo e massiccio, la cuffia di cuoio, i baffoni castani spioventi, la cotta di maglia.
  armaiolo: ritrattoDi({ fondo: ['#2e507e', '#0a1424', '#a8c0e0'], T: 23, B: 74, W: 19.5, J: 18, K: 10, pelle: '#c08462', eta: 'adulto', rossore: 0.3,
    capelli: null, capo: 'cuffia', colCapo: '#6a4222', baffi: 'grandi', colBarba: '#6a4224', colSopracciglia: '#4a2e18', sopracciglia: 'dritte', spessoreSopracciglia: 1.8,
    iride: '#4a3a2a', naso: 'largo', bocca: 'seria', abito: 'maglia', veste: '#7a7e84', simbolo: 'scudo', seme: 53 }),
  // Il mercante: furbo e curato, il cappuccio arrotolato rosso, pizzetto e baffetti neri, un sopracciglio alzato, la pelliccia.
  mercante: ritrattoDi({ fondo: ['#5a2a6a', '#140818', '#e8c060'], T: 22, B: 73, W: 17.5, J: 13.5, K: 6, pelle: '#e4ae88', rossore: 0.2,
    capelli: 'corti', colCapelli: '#2a1e18', capo: 'chaperon', colCapo: '#9a2a24', barba: 'pizzetto', baffi: 'sottili', colBarba: '#2a1e18', sopracciglia: 'dritte', spessoreSopracciglia: 1.3,
    iride: '#3a2a1a', palpebre: 0.2, naso: 'aquilino', bocca: 'sorriso', abito: 'pelliccia', veste: '#2a4a5a', pelo: '#8a6a4a', simbolo: 'borsa', seme: 59 }),
  // Il mugnaio: giovane e paffuto, infarinato, la cuffia bianca, il sorriso largo.
  mugnaio: ritrattoDi({ fondo: ['#a8802a', '#3a2a08', '#fff0b0'], T: 25, B: 74, W: 20, J: 18.5, K: 10.5, pelle: '#e8a880', rossore: 0.45, farina: true,
    capelli: 'corti', colCapelli: '#c8bca8', capo: 'cuffiaBianca', colCapo: '#f0ece4', colSopracciglia: '#d8d0c4', sopracciglia: 'alzate', spessoreSopracciglia: 1.4,
    iride: '#5a7a8a', strizza: 1, naso: 'largo', bocca: 'denti', abito: 'tunica', veste: '#e0d8c8', simbolo: 'sacco', seme: 61 }),
  // La guardia: la cuffia di maglia e il cappello di ferro, la barba corta, lo sguardo attento, la sopravveste rossa.
  guardia: ritrattoDi({ fondo: ['#2a3e6a', '#080e20', '#a8c0e0'], T: 25, B: 72, W: 16.5, J: 15, K: 8, pelle: '#d8a07a', rossore: 0.2,
    capelli: null, capo: 'elmo', barba: 'corta', colBarba: '#5a3a20', colSopracciglia: '#4a2e18', sopracciglia: 'dritte', spessoreSopracciglia: 1.6,
    iride: '#4a5a6a', naso: 'dritto', bocca: 'seria', abito: 'tabarro', veste: '#7a7e84', tabarro: '#9a2a1a', simbolo: 'lancia', seme: 67 }),
  // Il signore: severo, capelli lunghi brizzolati, la barba curata, il cerchio d'oro, il mantello con l'ermellino.
  signore: ritrattoDi({ fondo: ['#b8902e', '#4a1a08', '#fff0b0'], T: 22, B: 73, W: 17.5, J: 15, K: 8, pelle: '#e0ac88', eta: 'adulto', rossore: 0.15,
    capelli: 'lunghi', colCapelli: '#3a3432', capo: 'cerchio', barba: 'piena', colBarba: '#4a4440', colSopracciglia: '#3a3430', sopracciglia: 'aggrottate', spessoreSopracciglia: 1.6,
    iride: '#3a4a5a', naso: 'aquilino', bocca: 'seria', abito: 'pelliccia', veste: '#2a3e7a', pelo: '#f4f0e8', ermellino: true, simbolo: 'pergamena', seme: 71 }),
  // Il popolano: di mezza età, stempiato, la barba di qualche giorno, stanco; la camicia e il mantello logoro.
  popolano: ritrattoDi({ fondo: ['#4a5a3a', '#101808', '#d8d0a0'], T: 22, B: 73, W: 18, J: 16, K: 8.5, pelle: '#c8906a', eta: 'adulto', rossore: 0.2,
    capelli: 'radi', colCapelli: '#5a3e28', barba: 'ispida', colBarba: '#4a3020', sopracciglia: 'dritte', iride: '#5a4030', palpebre: 0.4, incavo: 0.55,
    naso: 'largo', bocca: 'triste', abito: 'camicia', veste: '#c8bca0', mantello: '#5a4630', seme: 73 }),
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
    macchia(c, sx, sy, 34, 26, mixc(L.sole, [1, 1, 1], 0.2), 0.16 * L.forza + 0.04);
    macchia(c, sx, sy, 9, 9, mixc(L.sole, [1, 1, 1], 0.5), 0.55);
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
    esterno: true,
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
    vano: [43, 27, 15, 72],
    luci: [[196, 92, 120, '#ffb060', 0.95, true], [151, 72, 48, '#ffd890', 0.75]],
    bagliori: [[198, 90, 40, 28, '#ff8a30', 0.22], [151, 72, 12, 12, '#ffd080', 0.25]],
    raggio: [[30, 44], [56, 40], [120, 136], [66, 136]],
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
  // La stalla: pareti di assi, finestrella, fieno, il cavallo che sporge dalla mezza porta del box, la lanterna appesa;
  // lo stalliere che porge il fieno col forcone.
  stalla: {
    finestra: arcoFinestra(36, 18, 10, 46), vano: [36, 18, 10, 46], apertura: 0.8,
    luci: [[118, 36, 80, '#ffc070', 0.75, true]], bagliori: [[118, 37, 9, 9, '#ffd080', 0.35]],
    raggio: [[26, 30], [46, 28], [96, 136], [52, 136]],
    base(c) {
      const r = caso(53);
      assi(c, r, 0, 0, VW, 106, '#6a4a2c', true, 8);
      trave(c, 0, 0, VW, 9, '#4a2e18'); trave(c, 6, 9, 7, 97); trave(c, 140, 9, 7, 97);
      finestraVano(c, this);
      pavimento(c, r, 104, 'paglia', '#6a5032');
      // Il fieno ammucchiato a sinistra
      forma(c, (k) => { k.moveTo(0, 112); k.bezierCurveTo(4, 86, 24, 74, 44, 80); k.bezierCurveTo(60, 84, 68, 98, 70, 112); k.closePath(); },
        lin(c, 0, 76, 0, 112, [[0, '#f0d488'], [0.5, '#c8a050'], [1, '#6a4a1a']]), (k) => {
          pennellate(k, r, 140, (q) => [q() * 70, 76 + q() * 36], ['#fff0b0', '#8a6a2a', '#d8b060'], { lung: 5, ang: -0.3, var: 2.4, w: 0.7, a: 0.7 });
        }, ['#4a3010', 0.7]);
      // Il box: mezza porta di assi con la croce di rinforzo
      assi(c, r, 150, 72, 234, 112, '#7a5232', false, 7);
      tratto(c, (k) => { k.moveTo(152, 74); k.lineTo(232, 110); k.moveTo(150, 72); k.lineTo(234, 72); k.moveTo(150, 92); k.lineTo(234, 92); }, '#3a2412', 2.4);
      tratto(c, (k) => { k.moveTo(150, 71); k.lineTo(234, 71); }, '#a87a4a', 1, 0.7);
      forma(c, rett(146, 66, 4, 46), lin(c, 146, 0, 150, 0, [[0, '#8a6a44'], [1, '#2a1a0c']]), null, ['#140a04', 0.9]);
      // Il cavallo baio con la lista bianca, la cavezza
      const cav = (k) => { k.moveTo(210, 73); k.bezierCurveTo(210, 58, 204, 44, 192, 36); k.lineTo(190, 28); k.lineTo(186.5, 35); k.bezierCurveTo(178, 37, 167, 45, 157, 57);
        k.bezierCurveTo(152, 62, 154, 68, 160, 69); k.bezierCurveTo(166, 70, 171, 67, 175, 64); k.bezierCurveTo(181, 63, 186, 65, 188, 72); k.closePath(); };
      forma(c, cav, lin(c, 160, 36, 205, 72, [[0, '#c07a40'], [0.5, '#8a4a22'], [1, '#3a1a0a']]), (k) => {
        macchia(k, 182, 54, 8, 7, '#d89058', 0.45); macchia(k, 196, 62, 8, 12, '#2a1006', 0.45);
        tratto(k, (q) => { q.moveTo(184, 38); q.quadraticCurveTo(172, 46, 161, 59); }, '#f4ece0', 2.6, 0.9);
        macchia(k, 159, 64, 4, 3, '#3a1a0e', 0.5);
      }, ['#1a0a04', 0.9]);
      forma(c, (k) => { k.moveTo(184, 35); k.lineTo(183, 28.5); k.lineTo(187.5, 34); k.closePath(); }, '#5a2a12', null, ['#1a0a04', 0.9]);
      pennellate(c, r, 40, (q) => { const t = q(); return [lerp(192, 210, t) + (q() - 0.5) * 3, lerp(34, 70, t)]; }, ['#1e0e06', '#4a2a14'], { lung: 6, ang: 1.9, var: 0.6, w: 1, a: 0.9 });
      pennellate(c, r, 10, (q) => [186 + q() * 5, 34 + q() * 4], ['#1e0e06'], { lung: 5, ang: 2.4, var: 0.5, w: 0.9, a: 0.9 });
      forma(c, ell(177, 44, 1.6, 1.2), '#0e0604'); c.fillStyle = '#ffffff'; c.fillRect(176, 43, 1, 1);
      forma(c, ell(158.5, 62.5, 1.3, 1), '#1a0804');
      tratto(c, (k) => { k.moveTo(183, 39); k.lineTo(171, 63); k.moveTo(160, 60); k.quadraticCurveTo(166, 58, 175, 61); }, '#5a3018', 1.4);
      forma(c, ell(171, 62.5, 1.3, 1.3), '#c8b070');
      macchia(c, 185, 76, 26, 5, '#000000', 0.4);
      // La lanterna appesa alla trave
      tratto(c, (k) => { k.moveTo(118, 9); k.lineTo(118, 28); }, '#2a2a28', 0.8);
      forma(c, (k) => { k.moveTo(113, 30); k.lineTo(123, 30); k.lineTo(122, 44); k.lineTo(114, 44); k.closePath(); }, 'rgba(255,230,170,0.5)', null, ['#2a2a28', 0.95, 1.2]);
      forma(c, (k) => { k.moveTo(112, 30); k.lineTo(118, 25); k.lineTo(124, 30); k.closePath(); }, '#3a3a38', null, ['#1a1a18', 0.9]);
      tratto(c, (k) => { k.moveTo(118, 30); k.lineTo(118, 44); }, '#2a2a28', 0.8);
      // Un secchio
      forma(c, (k) => { k.moveTo(128, 114); k.lineTo(140, 114); k.lineTo(138.5, 126); k.lineTo(129.5, 126); k.closePath(); }, lin(c, 128, 0, 140, 0, [[0, '#9a7a4a'], [1, '#3a2814']]), (k) => {
        tratto(k, (q) => { q.moveTo(128, 118); q.lineTo(140, 118); q.moveTo(128.5, 123); q.lineTo(139.5, 123); }, '#2a2a28', 1);
      }, ['#140a04', 0.9]);
      // Lo stalliere col forcone carico di fieno
      figura(c, { x: 92, y: 126, s: 1.02, gambe: 'passo', busto: 0.32, braccioV: [0.95, 1.95], braccioD: [0.55, 1.25], maniche: 'corte',
        tunica: '#5a6a34', brache: '#6a5a44', gambali: '#a8987a', pelle: '#d09a74', chinaTesta: 0.1,
        testa: { capelli: '#8a4a22', copricapo: 'berretto', colCapo: '#6a3a1e' },
        oggettoV: (k, p) => {
          const d = [p.manV[0] - p.manD[0], p.manV[1] - p.manD[1]], l = Math.hypot(...d), u = [d[0] / l, d[1] / l];
          const a = [p.manD[0] - u[0] * 10, p.manD[1] - u[1] * 10], b = [p.manV[0] + u[0] * 14, p.manV[1] + u[1] * 14];
          asta(k, a, b, '#a8783e', 1.4);
          for (const off of [-1.6, 0, 1.6]) tratto(k, (q) => { q.moveTo(b[0] - u[1] * off, b[1] + u[0] * off); q.lineTo(b[0] + u[0] * 6 - u[1] * off, b[1] + u[1] * 6 + u[0] * off); }, '#3a3a3c', 0.8);
          for (let i = 0; i < 18; i++) tratto(k, (q) => { const x = b[0] + u[0] * 4 + (r() - 0.5) * 8, y = b[1] + u[1] * 4 - 2 + (r() - 0.5) * 5; q.moveTo(x, y); q.lineTo(x + (r() - 0.5) * 6, y + (r() - 0.5) * 3); }, r() > 0.5 ? '#f0d488' : '#a8803a', 0.8, 0.9);
        } });
    },
  },
  // La forgia: muro di pietra annerito, il focolare con la cappa e le braci, il mantice, l'incudine sul ceppo; il fabbro
  // che alza il martello e tiene il ferro rovente con le tenaglie. Buia anche di giorno: la luce è del fuoco.
  forgia: {
    finestra: arcoFinestra(30, 16, 8, 38), vano: [30, 16, 8, 38], apertura: 0.45,
    luci: [[196, 84, 120, '#ff9040', 1.05, true], [150, 95, 40, '#ffb060', 0.65, true]],
    bagliori: [[196, 84, 44, 26, '#ff7020', 0.3], [150, 95, 10, 4, '#ffc060', 0.45]],
    base(c) {
      const r = caso(61);
      pietre(c, r, 0, 0, VW, 108, ['#6a645a', '#5a544c', '#7a7266'], 9, 15);
      trave(c, 0, 0, VW, 8, '#3a2414');
      finestraVano(c, this);
      pavimento(c, r, 106, 'terra', '#4a3e32');
      // Attrezzi appesi: tenaglie e martelli
      tratto(c, (k) => { k.moveTo(56, 34); k.lineTo(110, 34); }, '#3a2414', 3);
      for (const [x, tipo] of [[62, 'm'], [72, 't'], [82, 'm'], [92, 't'], [102, 'm']]) {
        if (tipo === 'm') { asta(c, [x, 36], [x, 54], '#7a5030', 1.4); forma(c, rett(x - 4, 52, 8, 4), lin(c, 0, 52, 0, 56, [[0, '#8a8a88'], [1, '#2a2a2a']]), null, ['#0a0a0a', 0.9]); }
        else { tratto(c, (k) => { k.moveTo(x - 1, 36); k.lineTo(x - 2, 58); k.moveTo(x + 1, 36); k.lineTo(x + 2.4, 58); }, '#2a2a2c', 1.3); }
      }
      // Il focolare: cappa, piano di mattoni, braci
      forma(c, (k) => { k.moveTo(160, 62); k.lineTo(172, 14); k.lineTo(222, 14); k.lineTo(236, 62); k.closePath(); }, lin(c, 160, 0, 236, 0, [[0, '#6a5e52'], [0.5, '#4a4038'], [1, '#2a241e']]), (k) => {
        macchia(k, 198, 60, 30, 10, '#ff8a3a', 0.35); macchia(k, 198, 20, 26, 8, '#0a0806', 0.5);
      }, ['#140e0a', 0.9]);
      forma(c, rett(162, 80, 72, 30), lin(c, 0, 80, 0, 110, [[0, '#8a4a34'], [1, '#3a1a10']]), (k) => {
        for (let y = 80; y < 110; y += 5) for (let x = 162 - ((y / 5) % 2) * 5; x < 234; x += 10) { k.strokeStyle = 'rgba(30,12,6,0.7)'; k.lineWidth = 0.8; k.strokeRect(x + 0.5, y + 0.5, 10, 5); }
      }, ['#140806', 0.9]);
      forma(c, rett(166, 76, 64, 5), '#1e120c', null, ['#0a0604', 0.9]);
      // Il mantice
      forma(c, (k) => { k.moveTo(226, 92); k.lineTo(238, 84); k.lineTo(238, 104); k.closePath(); }, lin(c, 226, 0, 238, 0, [[0, '#7a4a28'], [1, '#3a2010']]), null, ['#140a04', 0.9]);
      // L'incudine sul ceppo, il trogolo dell'acqua
      forma(c, (k) => { k.moveTo(137, 108); k.lineTo(155, 108); k.lineTo(156, 126); k.lineTo(136, 126); k.closePath(); }, lin(c, 136, 0, 156, 0, [[0, '#8a6a44'], [1, '#3a2614']]), (k) => {
        tratto(k, (q) => { q.moveTo(136, 112); q.quadraticCurveTo(146, 114, 156, 112); }, '#2a1a0c', 0.8, 0.7);
      }, ['#140a04', 0.9]);
      forma(c, (k) => { k.moveTo(132, 96); k.lineTo(162, 96); k.quadraticCurveTo(164, 99, 160, 100); k.lineTo(152, 100); k.lineTo(150, 108); k.lineTo(142, 108); k.lineTo(140, 100); k.lineTo(136, 100); k.quadraticCurveTo(128, 99, 124, 97); k.quadraticCurveTo(128, 96, 132, 96); k.closePath(); },
        lin(c, 0, 96, 0, 108, [[0, '#8a8c90'], [0.3, '#4a4c50'], [1, '#1a1a1c']]), (k) => tratto(k, (q) => { q.moveTo(126, 96.6); q.lineTo(162, 96.6); }, '#d8dce0', 0.8, 0.8), ['#060606', 0.95]);
      forma(c, rett(8, 112, 40, 12), lin(c, 0, 112, 0, 124, [[0, '#6a4a2c'], [1, '#2a1a0c']]), (k) => forma(k, rett(10, 113, 36, 3), '#2a3a48'), ['#140a04', 0.9]);
      // Il fabbro: martello alzato, tenaglie sul ferro
      figura(c, { x: 108, y: 126, s: 1.04, gambe: [[0.22, 0.04], [-0.18, -0.06]], busto: 0.16, braccioV: [2.45, 3.4], braccioD: [0.85, 1.5], maniche: 'corte',
        tunica: '#5e5a52', brache: '#4a3c2e', gambali: '#5a4a3a', pelle: '#c08a62',
        testa: { capelli: '#2a2420', barba: '#2a2018' },
        sopraBusto: (k, p) => forma(k, (q) => { q.moveTo(...p.P2(p.H, 1 * p.s, -6 * p.s)); q.lineTo(...p.P2(p.H, 4.4 * p.s, -6 * p.s)); q.lineTo(...p.P2(p.S, 3.4 * p.s, -2.5 * p.s)); q.lineTo(...p.P2(p.S, 1.6 * p.s, -2 * p.s)); q.closePath(); },
          lin(k, ...p.S, ...p.H, [[0, '#8a5a30'], [1, '#3a1e0c']]), null, ['#140a04', 0.9]),
        oggettoD: (k, p) => { tratto(k, (q) => { q.moveTo(...p.manD); q.lineTo(146, 95); q.moveTo(p.manD[0], p.manD[1] + 1.2); q.lineTo(146, 96.2); }, '#2a2a2c', 1); },
        oggettoV: (k, p) => {
          const u = [Math.sin(3.4 + 1.2), Math.cos(3.4 + 1.2)], b = [p.manV[0] + u[0] * 8, p.manV[1] + u[1] * 8];
          asta(k, [p.manV[0] - u[0] * 2, p.manV[1] - u[1] * 2], b, '#9a6a3a', 1.4);
          k.save(); k.translate(...b); k.rotate(Math.atan2(u[1], u[0]) + Math.PI / 2);
          forma(k, rett(-4, -2.2, 8, 4.4), lin(k, 0, -2.2, 0, 2.2, [[0, '#9a9a98'], [1, '#2a2a2a']]), null, ['#060606', 0.95]); k.restore();
        } });
    },
    fiamme(c, o) {
      const r = caso(Math.floor(o * 12) + 7);
      macchia(c, 198, 76, 30, 7, '#ff6a10', 0.7);
      for (let i = 0; i < 14; i++) forma(c, ell(170 + r() * 56, 77 + r() * 3, 2 + r() * 2, 1.2), r() > 0.5 ? '#ffd060' : '#ff6a1a');
      for (const [x, h] of [[186, 10], [196, 14], [206, 9], [214, 7]]) fiamma(c, x, 77, h, 4, r);
      // Il ferro rovente sull'incudine e le scintille
      forma(c, rett(140, 94.4, 12, 1.8), lin(c, 140, 0, 152, 0, [[0, '#ff8a20'], [1, '#fff0a0']]));
      macchia(c, 148, 95, 6, 3, '#ffb040', 0.7);
      for (let i = 0; i < 9; i++) { const a = -0.3 - r() * 2.5, d = 4 + r() * 14; c.fillStyle = r() > 0.5 ? '#fff0a0' : '#ffa030'; c.fillRect(Math.round(148 + Math.cos(a) * d), Math.round(94 + Math.sin(a) * d), 1, 1); }
    },
  },
  // La cappella: pietra chiara, l'abside con l'altare, la croce e due ceri, le vetrate colorate; un uomo in ginocchio che
  // prega a mani giunte.
  preghiera: {
    apertura: 0.75,
    luci: [[166, 62, 50, '#ffd890', 0.7, true], [208, 62, 50, '#ffd890', 0.7, true]],
    luciGiorno: [[38, 46, 70, 0.6], [118, 46, 70, 0.6]],
    bagliori: [[166, 61, 7, 8, '#ffe0a0', 0.35], [208, 61, 7, 8, '#ffe0a0', 0.35]],
    base(c) {
      const r = caso(71);
      pietre(c, r, 0, 0, VW, 108, ['#b8b0a0', '#a8a090', '#c4bcac'], 10, 18);
      // Abside ad arco, più scura, con l'altare
      forma(c, (k) => { k.moveTo(150, 108); k.lineTo(150, 40); k.arc(187, 40, 37, Math.PI, 0); k.lineTo(224, 108); k.closePath(); }, lin(c, 150, 0, 224, 0, [[0, '#6a6458'], [0.5, '#8a8274'], [1, '#5a544a']]), null, ['#2a261e', 0.9]);
      tratto(c, (k) => { k.arc(187, 40, 40, Math.PI, 0); }, '#d8d0c0', 3); tratto(c, (k) => { k.arc(187, 40, 40, Math.PI, 0); }, '#5a544a', 0.8);
      // Vetrate a lancetta
      for (const x of [38, 118]) {
        const v = (k) => { k.moveTo(x - 7, 66); k.lineTo(x - 7, 32); k.quadraticCurveTo(x - 7, 22, x, 18); k.quadraticCurveTo(x + 7, 22, x + 7, 32); k.lineTo(x + 7, 66); k.closePath(); };
        forma(c, v, '#2a3a6a', (k) => {
          const vetri = ['#3a5ab0', '#b83a2a', '#e8c050', '#3a8a4a', '#6a3a9a'];
          for (let y = 16; y < 68; y += 5) for (let xx = x - 8; xx < x + 8; xx += 4) { k.fillStyle = rgba(vetri[Math.floor(r() * vetri.length)], 0.9); k.fillRect(xx, y, 4, 5); }
          macchia(k, x, 40, 6, 14, '#fff8e0', 0.35);
          for (let y = 16; y < 68; y += 5) tratto(k, (q) => { q.moveTo(x - 8, y); q.lineTo(x + 8, y); }, '#1a1410', 0.7);
          tratto(k, (q) => { q.moveTo(x, 16); q.lineTo(x, 68); }, '#1a1410', 0.8);
        }, ['#2a261e', 0.95, 2]);
      }
      pavimento(c, r, 106, 'lastre', '#8a8274');
      // Altare con la tovaglia e il paliotto, la croce, i ceri
      forma(c, rett(158, 80, 58, 28), lin(c, 0, 80, 0, 108, [[0, '#c8c0b0'], [1, '#6a6458']]), null, ['#2a261e', 0.9]);
      forma(c, rett(162, 84, 50, 22), lin(c, 162, 0, 212, 0, [[0, '#b83a2a'], [0.5, '#8a2418'], [1, '#4a0e08']]), (k) => {
        tratto(k, (q) => { q.moveTo(187, 86); q.lineTo(187, 104); q.moveTo(180, 92); q.lineTo(194, 92); }, '#e8c050', 1.6);
        tratto(k, (q) => { q.moveTo(162, 86); q.lineTo(212, 86); q.moveTo(162, 104); q.lineTo(212, 104); }, '#e8c050', 0.8, 0.8);
      }, ['#2a0806', 0.9]);
      forma(c, rett(155, 78, 64, 4), lin(c, 0, 78, 0, 82, [[0, '#ffffff'], [1, '#b8b0a0']]), null, ['#4a4438', 0.8]);
      forma(c, (k) => { k.rect(185.5, 50, 3, 28); k.rect(180, 56, 14, 3); }, lin(c, 180, 50, 194, 78, [[0, '#fff0a0'], [0.4, '#d8a830'], [1, '#7a5410']]), null, ['#3a2408', 0.9]);
      for (const x of [166, 208]) {
        forma(c, (k) => { k.moveTo(x - 3, 78); k.lineTo(x + 3, 78); k.lineTo(x + 1, 74); k.lineTo(x - 1, 74); k.closePath(); }, '#c8a040', null, ['#3a2408', 0.9]);
        forma(c, rett(x - 1.5, 63, 3, 11), lin(c, x - 1.5, 0, x + 1.5, 0, [[0, '#fff8e8'], [1, '#c8b898']]), null, ['#5a4a30', 0.7]);
      }
      // Un inginocchiatoio e l'uomo che prega
      figura(c, { x: 118, y: 126, s: 1.02, gambe: 'ginocchio', busto: 0.1, braccioV: [0.75, 2.5], braccioD: [0.65, 2.45], chinaTesta: 0.35,
        tunica: '#3a4a6a', brache: '#4a3a2a', gambali: '#5a4a3a', pelle: '#d09a74',
        testa: { capelli: '#5a3a20', barba: '#4a2e18' } });
    },
    fiamme(c, o) {
      const r = caso(Math.floor(o * 12) + 11);
      for (const x of [166, 208]) fiamma(c, x, 63, 6, 1.6, r);
    },
  },
  // Il sonno: la camera di notte, il letto col pagliericcio e la coperta, l'uomo che dorme, lo sgabello con la candela, la
  // cassapanca, la spada appoggiata al muro; la finestra con la luna o il cielo dell'ora.
  sonno: {
    finestra: arcoFinestra(200, 22, 12, 56), vano: [200, 22, 12, 56], apertura: 0.7,
    luci: [[18, 82, 46, '#ffc070', 0.55, true]], bagliori: [[18, 82, 8, 9, '#ffd080', 0.3]],
    base(c) {
      const r = caso(83);
      intonaco(c, r, 0, 0, VW, 104, '#9a8c74', '#b8a888');
      trave(c, 0, 0, VW, 9, '#4a2e18'); trave(c, 110, 9, 7, 95);
      finestraVano(c, this);
      pavimento(c, r, 104, 'assi', '#5a3e26');
      // La spada appoggiata al muro e la cassapanca
      tratto(c, (k) => { k.moveTo(232, 104); k.lineTo(228, 58); }, '#9aa0a8', 2.2); tratto(c, (k) => { k.moveTo(231.4, 104); k.lineTo(227.6, 60); }, '#e8eef4', 0.6);
      tratto(c, (k) => { k.moveTo(222, 60); k.lineTo(234, 58.4); }, '#8a6a2a', 2); asta(c, [228, 58], [227.2, 50], '#5a3018', 1.6); forma(c, ell(227, 49, 1.8, 1.8), '#c8a040');
      forma(c, rett(176, 92, 44, 22), lin(c, 0, 92, 0, 114, [[0, '#8a5a32'], [1, '#3a2010']]), (k) => {
        tratto(k, (q) => { q.moveTo(176, 97); q.lineTo(220, 97); q.moveTo(186, 92); q.lineTo(186, 114); q.moveTo(210, 92); q.lineTo(210, 114); }, '#2a2a28', 1.4);
      }, ['#140a04', 0.9]);
      // Il letto: testiera, pagliericcio, coperta sul corpo disteso
      forma(c, rett(22, 64, 8, 52), lin(c, 22, 0, 30, 0, [[0, '#8a5a32'], [1, '#3a2010']]), null, ['#140a04', 0.9]);
      forma(c, rett(28, 96, 98, 10), lin(c, 0, 96, 0, 106, [[0, '#7a5030'], [1, '#2e1a0c']]), null, ['#140a04', 0.9]);
      for (const lx of [30, 118]) forma(c, rett(lx, 106, 6, 12), '#3a2412', null, ['#140a04', 0.9]);
      forma(c, (k) => { k.moveTo(30, 96); k.quadraticCurveTo(30, 88, 40, 88); k.lineTo(118, 88); k.quadraticCurveTo(126, 88, 126, 96); k.closePath(); }, lin(c, 0, 88, 0, 96, [[0, '#e0c888'], [1, '#9a7a3a']]), null, ['#4a3410', 0.8]);
      forma(c, ell(48, 84, 14, 5), lin(c, 0, 79, 0, 89, [[0, '#f8f0e0'], [1, '#b8a888']]), null, ['#5a4a30', 0.7]);
      testaProfilo(c, 50, 78, 5.2, -1.42, { pelle: '#d09a74', capelli: '#4a2e1a', barba: '#3a2414', chiusi: true });
      const coperta = (k) => { k.moveTo(56, 96); k.bezierCurveTo(56, 80, 66, 76, 76, 77); k.bezierCurveTo(86, 77, 92, 75, 100, 77); k.bezierCurveTo(108, 79, 112, 78, 116, 79);
        k.bezierCurveTo(122, 79, 125, 84, 125, 96); k.closePath(); };
      forma(c, coperta, lin(c, 56, 76, 125, 96, [[0, '#8a3a2a'], [0.5, '#6a2418'], [1, '#2e0a06']]), (k) => {
        for (const x of [70, 86, 102, 116]) tratto(k, (q) => { q.moveTo(x, 78); q.quadraticCurveTo(x + 3, 86, x + 2, 96); }, '#2e0a06', 1, 0.5);
        for (let x = 60; x < 125; x += 8) tratto(k, (q) => { q.moveTo(x, 92); q.lineTo(x + 6, 92); }, '#d8a040', 0.8, 0.6);
        macchia(k, 84, 80, 16, 4, '#c86a50', 0.35);
      }, ['#1e0604', 0.9]);
      membro(c, [[64, 81, 2.8], [72, 84, 2.4]], '#e4dcc8', { luce: '#ffffff' });
      membro(c, [[72, 84, 2.2], [80, 82.6, 2]], '#d09a74', { luce: '#f0c098' });
      mano(c, 81.5, 82.6, 1.9, '#d09a74');
      // Gli stivali, lo sgabello con la candela
      for (const x of [134, 144]) forma(c, (k) => { k.moveTo(x, 106); k.lineTo(x + 4, 106); k.lineTo(x + 4, 116); k.lineTo(x + 8, 117); k.lineTo(x + 8, 120); k.lineTo(x, 120); k.closePath(); }, '#3a2414', null, ['#0e0602', 0.9]);
      forma(c, rett(8, 98, 22, 3), '#6a4426', null, ['#140a04', 0.9]);
      for (const lx of [10, 26]) forma(c, rett(lx, 101, 2.4, 18), '#4a2e18', null, ['#140a04', 0.9]);
      forma(c, rett(16.5, 86, 3, 12), lin(c, 16.5, 0, 19.5, 0, [[0, '#fff8e0'], [1, '#b8a880']]), null, ['#5a4a30', 0.7]);
      forma(c, ell(18, 98, 4, 1.2), '#5a5a56', null, ['#1a1a18', 0.8]);
    },
    fiamme(c, o) { fiamma(c, 18, 86, 5, 1.4, caso(Math.floor(o * 12) + 13)); },
  },
  // La guardia sulle mura: il cammino di ronda coi merli davanti, la torre con la torcia, la campagna giù in basso fino
  // all'orizzonte; la guardia con l'elmo, la cotta e la lancia.
  guardia: {
    esterno: true, orizzonte: 70,
    nuvole: [[60, 18, 1], [170, 26, 0.8], [216, 12, 0.7]],
    ombre: [],
    luci: [[54, 44, 80, '#ffa040', 1]],
    base(c) {
      const r = caso(91);
      collineLontane(c, r, 70, ['#8aa0b0', '#7a9088', '#7a9058', '#5a7a3a']);
      forma(c, rett(0, 76, VW, 60), lin(c, 0, 76, 0, 136, [[0, '#7a9050'], [1, '#4a6a2a']]), (k) => {
        for (let i = 0; i < 14; i++) { const x = r() * VW, y = 78 + r() * 20; forma(k, (q) => { q.moveTo(x, y); q.lineTo(x + 18 + r() * 20, y - 1); q.lineTo(x + 22 + r() * 20, y + 4); q.lineTo(x + 3, y + 5); q.closePath(); }, rgba(['#a8a050', '#8a9a48', '#c8b060', '#6a8a3a'][i % 4], 0.6)); }
        tratto(k, (q) => { q.moveTo(70, 136); q.bezierCurveTo(110, 100, 150, 90, 200, 78); }, '#c8b48a', 3, 0.8);
      });
      for (const [x, y] of [[188, 74], [196, 73], [204, 75]]) { forma(c, rett(x, y - 4, 5, 4), '#d8c8a8', null, ['#3a2a1a', 0.7]); forma(c, (k) => { k.moveTo(x - 1, y - 4); k.lineTo(x + 2.5, y - 7); k.lineTo(x + 6, y - 4); k.closePath(); }, '#9a4a2a'); }
      // La torre con la feritoia e la torcia
      pietre(c, r, 8, 0, 62, 136, ['#a89a84', '#988a76', '#b8aa92'], 9, 14);
      tratto(c, (k) => { k.moveTo(62, 0); k.lineTo(62, 136); }, '#2a241c', 1.4);
      forma(c, rett(30, 22, 4, 16), '#0e0a08');
      tratto(c, (k) => { k.moveTo(62, 52); k.lineTo(55, 48); }, '#2a2a28', 1.6);
      asta(c, [53, 56], [56, 44], '#5a3018', 1.8);
      // La guardia, dietro i merli
      figura(c, { x: 132, y: 118, s: 1.08, gambe: 'piedi', busto: 0.02, braccioV: [0.35, 2.3], braccioD: [0.05, 0.2],
        tunica: '#8a2a1a', colManiche: '#8a8c90', brache: '#5a4a3a', pelle: '#d8a07a',
        testa: { capelli: '#5a3a20', barba: '#4a2e18', copricapo: 'elmo' },
        oggettoV: (k, p) => {
          asta(k, [p.manV[0] + 0.4, 118], [p.manV[0] - 1.6, 30], '#8a5a30', 1.5);
          forma(k, (q) => { q.moveTo(p.manV[0] - 1.6, 20); q.lineTo(p.manV[0] + 0.6, 30); q.lineTo(p.manV[0] - 3.8, 30); q.closePath(); }, lin(k, p.manV[0] - 4, 0, p.manV[0] + 1, 0, [[0, '#e8eef4'], [1, '#5a5e64']]), null, ['#0a0a0c', 0.9]);
        } });
      // Il cammino di ronda: parapetto coi merli
      pietre(c, r, 62, 112, VW, 136, ['#a89a84', '#988a76', '#b8aa92'], 8, 13);
      for (let x = 70; x < VW; x += 44) pietre(c, r, x, 100, x + 20, 112, ['#b0a28c', '#a09280'], 6, 9);
      tratto(c, (k) => { k.moveTo(62, 112); k.lineTo(VW, 112); }, '#2a241c', 1);
    },
    fiamme(c, o) { const r = caso(Math.floor(o * 12) + 17); fiamma(c, 56, 44, 11, 3.4, r); macchia(c, 56, 40, 10, 10, '#ffa040', 0.35); },
  },
  // Lo scrittoio: lo scaffale coi libri, la finestra, il leggio inclinato con la pergamena, il calamaio e la candela; lo
  // scrivano seduto che scrive con la penna d'oca.
  scrittura: {
    finestra: arcoFinestra(36, 20, 12, 58), vano: [36, 20, 12, 58], apertura: 0.85,
    luci: [[156, 64, 60, '#ffd890', 0.85, true]], bagliori: [[156, 64, 12, 12, '#ffd080', 0.3]],
    raggio: [[24, 36], [48, 34], [130, 130], [80, 136]],
    base(c) {
      const r = caso(97);
      intonaco(c, r, 0, 0, VW, 104, '#a89a80', '#c4b494');
      trave(c, 0, 0, VW, 9, '#4a2e18');
      finestraVano(c, this);
      pavimento(c, r, 104, 'assi', '#5a3e26');
      // Lo scaffale coi libri
      for (const y of [38, 64]) {
        forma(c, rett(176, y, 60, 4), lin(c, 0, y, 0, y + 4, [[0, '#7a5232'], [1, '#2e1c0e']]), null, ['#140a04', 0.9]);
        let x = 178;
        while (x < 232) { const w = 3 + Math.floor(r() * 3), h = 14 + Math.floor(r() * 8), col = ['#7a2a1a', '#2a4a6a', '#5a4a2a', '#3a5a2a', '#8a6a3a'][Math.floor(r() * 5)];
          forma(c, rett(x, y - h, w, h), lin(c, x, 0, x + w, 0, [[0, schiarisci(col, 0.25)], [1, scurisci(col, 0.4)]]), (k) => tratto(k, (q) => { q.moveTo(x, y - h + 3); q.lineTo(x + w, y - h + 3); }, '#e8c050', 0.6, 0.7), ['#140a04', 0.8]);
          x += w + 0.5; }
      }
      // Il leggio inclinato con la pergamena, il calamaio e la candela
      forma(c, (k) => { k.moveTo(112, 92); k.lineTo(170, 84); k.lineTo(172, 88); k.lineTo(114, 96); k.closePath(); }, lin(c, 0, 84, 0, 96, [[0, '#9a6a3e'], [1, '#4a2a14']]), null, ['#140a04', 0.9]);
      for (const lx of [118, 162]) forma(c, rett(lx, 94, 4, 32), lin(c, lx, 0, lx + 4, 0, [[0, '#6a4426'], [1, '#2a1a0c']]), null, ['#140a04', 0.9]);
      forma(c, rett(114, 110, 56, 3), '#3a2412', null, ['#140a04', 0.9]);
      forma(c, (k) => { k.moveTo(118, 90.6); k.lineTo(150, 86.4); k.lineTo(151, 89); k.lineTo(119, 93.2); k.closePath(); }, '#f0e4c4', (k) => {
        for (let i = 0; i < 4; i++) tratto(k, (q) => { q.moveTo(121 + i * 0.2, 91.6 - i * 0.6); q.lineTo(146 + i * 0.2, 88.2 - i * 0.6); }, '#3a2a1a', 0.4, 0.7);
      }, ['#8a7a5a', 0.7]);
      forma(c, ell(162, 84, 3, 1.4), '#2a2a2c', null, ['#0a0a0c', 0.9]); forma(c, rett(159.5, 80, 5, 4), '#3a3a3c', null, ['#0a0a0c', 0.9]);
      forma(c, rett(154.5, 70, 3, 12), lin(c, 154.5, 0, 157.5, 0, [[0, '#fff8e0'], [1, '#b8a880']]), null, ['#5a4a30', 0.7]);
      forma(c, ell(156, 82.5, 4, 1.2), '#5a5a56', null, ['#1a1a18', 0.8]);
      // Lo sgabello e lo scrivano
      forma(c, rett(80, 104, 20, 3), '#6a4426', null, ['#140a04', 0.9]);
      for (const lx of [82, 96]) forma(c, rett(lx, 107, 2.4, 19), '#4a2e18', null, ['#140a04', 0.9]);
      figura(c, { x: 98, y: 126, s: 1.02, gambe: 'seduto', busto: 0.42, braccioV: [0.85, 1.6], braccioD: [0.65, 1.45], chinaTesta: 0.28,
        tunica: '#2e3e5a', brache: '#3a2e22', gambali: '#4a3a2a', pelle: '#e0a882',
        testa: { capelli: '#6a4a2a', copricapo: 'berretto', colCapo: '#3a2a3a' },
        oggettoV: (k, p) => { tratto(k, (q) => { q.moveTo(p.manV[0] + 0.6, p.manV[1] + 1.4); q.quadraticCurveTo(p.manV[0] - 2, p.manV[1] - 6, p.manV[0] - 6, p.manV[1] - 11); }, '#f8f4ea', 1.4); } });
    },
    fiamme(c, o) { fiamma(c, 156, 70, 6, 1.6, caso(Math.floor(o * 12) + 19)); },
  },
  // Le cure: gli scaffali con i vasi, i mazzi d'erbe appesi alla trave, il braciere con il pentolino, la branda con il
  // malato; il guaritore che pesta le erbe nel mortaio.
  cure: {
    finestra: arcoFinestra(122, 20, 10, 52), vano: [122, 20, 10, 52], apertura: 0.8,
    luci: [[46, 104, 70, '#ff9a50', 0.7, true]], bagliori: [[46, 102, 14, 6, '#ff8a30', 0.35]],
    base(c) {
      const r = caso(101);
      intonaco(c, r, 0, 0, VW, 104, '#a09478', '#c0b090');
      trave(c, 0, 0, VW, 9, '#4a2e18'); trave(c, 0, 14, VW, 5, '#5a3a20');
      finestraVano(c, this);
      pavimento(c, r, 104, 'lastre', '#6a5a48');
      // Mazzi d'erbe appesi
      for (let i = 0; i < 7; i++) { const x = 150 + i * 12; tratto(c, (k) => { k.moveTo(x, 19); k.lineTo(x, 24); }, '#3a2a1a', 0.7);
        forma(c, (k) => { k.moveTo(x - 1, 24); k.lineTo(x + 1, 24); k.lineTo(x + 4, 36); k.lineTo(x - 4, 36); k.closePath(); }, ['#5a7a3a', '#7a8a4a', '#8a6a3a', '#6a7a5a'][i % 4], (k) => pennellate(k, r, 8, (q) => [x - 3 + q() * 6, 26 + q() * 10], ['#9ab060', '#3a5a2a'], { lung: 3, ang: 1.6, w: 0.6 }), ['#1e2a10', 0.8]); }
      // Gli scaffali con i vasi
      for (const y of [40, 64]) {
        forma(c, rett(6, y, 66, 3.6), lin(c, 0, y, 0, y + 4, [[0, '#7a5232'], [1, '#2e1c0e']]), null, ['#140a04', 0.9]);
        for (let x = 9; x < 68;) { const w = 6 + Math.floor(r() * 4), h = 8 + Math.floor(r() * 6), col = ['#c8b898', '#7a8a6a', '#a85a30', '#5a6a8a', '#e0d4b4'][Math.floor(r() * 5)];
          forma(c, (k) => { k.moveTo(x, y); k.lineTo(x, y - h + 3); k.quadraticCurveTo(x, y - h, x + w * 0.3, y - h); k.lineTo(x + w * 0.7, y - h); k.quadraticCurveTo(x + w, y - h, x + w, y - h + 3); k.lineTo(x + w, y); k.closePath(); },
            lin(c, x, 0, x + w, 0, [[0, schiarisci(col, 0.3)], [0.4, col], [1, scurisci(col, 0.45)]]), null, ['#1e1208', 0.85]);
          forma(c, rett(x + w * 0.3, y - h - 2, w * 0.4, 2), '#8a6a44'); x += w + 2; }
      }
      // La branda con il malato
      forma(c, rett(160, 98, 76, 8), lin(c, 0, 98, 0, 106, [[0, '#7a5030'], [1, '#2e1a0c']]), null, ['#140a04', 0.9]);
      for (const lx of [162, 230]) forma(c, rett(lx, 106, 4, 14), '#3a2412', null, ['#140a04', 0.9]);
      forma(c, ell(224, 92, 10, 4), lin(c, 0, 88, 0, 96, [[0, '#f8f0e0'], [1, '#b8a888']]), null, ['#5a4a30', 0.7]);
      testaProfilo(c, 222, 88, 4.6, -1.7, { pelle: '#d8b090', capelli: '#3a2a1a', chiusi: true });
      forma(c, (k) => { k.moveTo(162, 98); k.bezierCurveTo(162, 88, 176, 86, 190, 88); k.bezierCurveTo(204, 89, 214, 88, 216, 98); k.closePath(); }, lin(c, 162, 86, 216, 98, [[0, '#c8bca0'], [1, '#6a604a']]), (k) => {
        for (const x of [172, 186, 200]) tratto(k, (q) => { q.moveTo(x, 88); q.quadraticCurveTo(x + 3, 93, x + 1, 98); }, '#5a5040', 0.8, 0.5);
      }, ['#2a2418', 0.9]);
      forma(c, rett(196, 82, 10, 3), '#f0e8d8', null, ['#8a7a5a', 0.7]);
      // Il braciere col pentolino
      forma(c, (k) => { k.moveTo(36, 104); k.lineTo(56, 104); k.lineTo(52, 112); k.lineTo(40, 112); k.closePath(); }, lin(c, 36, 0, 56, 0, [[0, '#6a6a68'], [1, '#1e1e1e']]), null, ['#0a0a0a', 0.9]);
      for (const lx of [40, 51]) tratto(c, (k) => { k.moveTo(lx, 112); k.lineTo(lx - 2 + (lx > 45 ? 4 : 0), 122); }, '#2a2a2a', 1.4);
      forma(c, ell(46, 96, 7, 5), lin(c, 39, 0, 53, 0, [[0, '#5a4a3a'], [1, '#1e1610']]), null, ['#0a0604', 0.9]);
      // Il tavolo col mortaio e i vasetti; dietro, il guaritore
      figura(c, { x: 102, y: 126, s: 1.02, gambe: 'piedi', busto: 0.3, braccioV: [0.75, 1.75], braccioD: [0.6, 1.4], chinaTesta: 0.2,
        tunica: '#3e5a34', brache: '#4a3a2a', gambali: '#5a4a3a', pelle: '#d8a884',
        testa: { capelli: '#c8c4bc', barba: '#d8d4cc' },
        oggettoV: (k, p) => asta(k, p.manV, [p.manV[0] + 3, p.manV[1] + 8], '#c8b898', 1.6) });
      forma(c, rett(80, 102, 56, 4), lin(c, 0, 102, 0, 106, [[0, '#9a6a3e'], [1, '#4a2a14']]), null, ['#140a04', 0.9]);
      forma(c, rett(82, 106, 52, 8), lin(c, 0, 106, 0, 114, [[0, '#6a4426'], [1, '#2a1a0c']]), null, ['#140a04', 0.9]);
      for (const lx of [84, 128]) forma(c, rett(lx, 114, 4, 12), '#3a2412', null, ['#140a04', 0.9]);
      forma(c, (k) => { k.moveTo(108, 94); k.lineTo(122, 94); k.quadraticCurveTo(122, 102, 115, 102); k.quadraticCurveTo(108, 102, 108, 94); k.closePath(); }, lin(c, 108, 0, 122, 0, [[0, '#c8c0b0'], [1, '#5a544a']]), null, ['#1e1a14', 0.9]);
      for (const [x, col] of [[86, '#5a6a8a'], [93, '#a85a30'], [128, '#7a8a6a']]) forma(c, rett(x, 94, 5, 8), lin(c, x, 0, x + 5, 0, [[0, schiarisci(col, 0.3)], [1, scurisci(col, 0.4)]]), null, ['#1e1208', 0.85]);
      pennellate(c, r, 10, (q) => [100 + q() * 6, 100 + q() * 2], ['#7a9a4a', '#4a6a2a'], { lung: 3, ang: 0.2, var: 2, w: 0.7 });
    },
    fiamme(c, o) {
      const r = caso(Math.floor(o * 12) + 23);
      macchia(c, 46, 103, 9, 3, '#ff6a10', 0.7);
      for (const x of [41, 46, 51]) fiamma(c, x, 104, 5, 2, r);
      for (let i = 0; i < 3; i++) { const x = 46 + (r() - 0.5) * 6; tratto(c, (k) => { k.moveTo(x, 90); k.bezierCurveTo(x - 3, 84, x + 3, 80, x, 72); }, '#e8e0d8', 1, 0.25); }
    },
  },
  // La caccia: il bosco con i tronchi, le felci, una radura chiara con il cervo lontano; il cacciatore in ginocchio con il
  // cappuccio verde che tende l'arco.
  caccia: {
    esterno: true, orizzonte: 70,
    nuvole: [[120, 20, 0.7]],
    ombre: [[100, 126, 26]],
    base(c) {
      const r = caso(107);
      forma(c, (k) => { k.moveTo(0, 74); for (let x = 0; x <= VW; x += 6) k.lineTo(x, 50 + Math.sin(x * 0.11) * 6 + r() * 8); k.lineTo(VW, 80); k.lineTo(0, 80); k.closePath(); }, lin(c, 0, 44, 0, 80, [[0, '#5a7a6a'], [1, '#3a5a44']]));
      for (let i = 0; i < 18; i++) { const x = r() * VW; macchia(c, x, 58 + r() * 10, 9 + r() * 6, 12, r() > 0.5 ? '#2e4a34' : '#4a6a48', 0.8); }
      forma(c, rett(0, 74, VW, 62), lin(c, 0, 74, 0, 136, [[0, '#8aa058'], [0.4, '#5a7a34'], [1, '#2e4418']]), (k) => {
        for (let i = 0; i < 260; i++) { const x = r() * VW, y = 76 + Math.pow(r(), 0.8) * 60; tratto(k, (q) => { q.moveTo(x, y); q.lineTo(x + (r() - 0.5) * 2, y - 2 - (y - 74) / 14); }, r() > 0.5 ? '#a8c068' : '#2e4a1a', 0.7, 0.6); }
        macchia(k, 170, 90, 60, 10, '#c8d888', 0.35);
      });
      // Il cervo nella radura, rivolto a sinistra, la testa alta
      const dx = 184, dy = 94;
      for (const [a, b] of [[-7, 0], [-4, 0], [5, 0], [8, 0]]) tratto(c, (k) => { k.moveTo(dx + a, dy - 4); k.lineTo(dx + a + b, dy + 6); }, '#4a2e18', 1.2);
      forma(c, ell(dx, dy - 6, 10, 4.4), lin(c, 0, dy - 10, 0, dy - 2, [[0, '#b87a44'], [1, '#5a3418']]), (k) => macchia(k, dx + 8, dy - 6, 3, 3, '#f0e0c0', 0.6), ['#2a1408', 0.9]);
      forma(c, (k) => { k.moveTo(dx - 7, dy - 8); k.lineTo(dx - 11, dy - 17); k.lineTo(dx - 15, dy - 16); k.lineTo(dx - 15, dy - 14); k.lineTo(dx - 11, dy - 13); k.lineTo(dx - 6, dy - 5); k.closePath(); }, '#9a6236', null, ['#2a1408', 0.9]);
      tratto(c, (k) => { k.moveTo(dx - 11, dy - 17); k.lineTo(dx - 9, dy - 23); k.lineTo(dx - 7, dy - 26); k.moveTo(dx - 9, dy - 23); k.lineTo(dx - 12, dy - 25); k.moveTo(dx - 12, dy - 17); k.lineTo(dx - 15, dy - 23); k.lineTo(dx - 18, dy - 24); }, '#5a3a20', 0.9);
      // Tronchi in primo piano, chiome sopra, felci
      for (const [x, w] of [[16, 12], [222, 14], [150, 6]]) {
        forma(c, (k) => { k.moveTo(x - w / 2, 136); k.lineTo(x - w / 2 + 2, 0); k.lineTo(x + w / 2 - 1, 0); k.lineTo(x + w / 2 + 1, 136); k.closePath(); }, lin(c, x - w / 2, 0, x + w / 2, 0, [[0, '#7a6a50'], [0.4, '#4a3a28'], [1, '#1e160e']]), (k) => {
          for (let i = 0; i < 12; i++) tratto(k, (q) => { const y = r() * 136; q.moveTo(x - w / 2, y); q.quadraticCurveTo(x, y + 2, x + w / 2, y); }, '#1e160e', 0.6, 0.5);
        }, ['#0e0a06', 0.9]);
      }
      for (let i = 0; i < 40; i++) macchia(c, r() * VW, r() * 22, 14, 9, r() > 0.6 ? '#4a6a2a' : '#1e3014', 0.85);
      for (let i = 0; i < 14; i++) { const x = r() * VW, y = 118 + r() * 16; for (let j = -3; j <= 3; j++) tratto(c, (k) => { k.moveTo(x, y); k.quadraticCurveTo(x + j * 2, y - 6, x + j * 3.4, y - 7 + Math.abs(j)); }, j % 2 ? '#4a7a2a' : '#6a9a3a', 1, 0.9); }
      // Il cacciatore
      figura(c, { x: 96, y: 128, s: 1.04, gambe: 'ginocchio', busto: 0.08, braccioD: [1.62, 1.6], braccioV: [-1.55, 1.55],
        tunica: '#4a6a3a', brache: '#5a4a34', gambali: '#7a6a4a', pelle: '#c88a62',
        testa: { capelli: '#4a2e1a', barba: '#3a2414', copricapo: 'cappuccio', colCapo: '#3e5a2a' },
        dorso: (k, p) => { const a = p.P2(p.S, -4.6 * p.s, -1 * p.s), b = p.P2(p.H, -4.2 * p.s, 3 * p.s);
          tratto(k, (q) => { q.moveTo(...a); q.lineTo(...b); }, '#3a2010', 4); tratto(k, (q) => { q.moveTo(...a); q.lineTo(...b); }, '#7a4a24', 2.6);
          for (const d of [-1, 0, 1]) tratto(k, (q) => { q.moveTo(a[0] + d, a[1]); q.lineTo(a[0] + d - 1, a[1] - 5); }, '#e8e0d0', 0.8); },
        oggettoD: (k, p) => {
          const [bx, by] = p.manD;
          k.save(); k.beginPath(); k.moveTo(bx, by - 15); k.quadraticCurveTo(bx + 8, by, bx, by + 15); k.strokeStyle = '#2a1608'; k.lineWidth = 2.4; k.stroke(); k.strokeStyle = '#a8743e'; k.lineWidth = 1.4; k.stroke(); k.restore();
          tratto(k, (q) => { q.moveTo(bx, by - 15); q.lineTo(...p.manV); q.lineTo(bx, by + 15); }, '#e8e0d0', 0.5, 0.9);
        },
        oggettoV: (k, p) => { tratto(k, (q) => { q.moveTo(...p.manV); q.lineTo(p.manD[0] + 6, p.manD[1] - 0.5); }, '#6a4a2a', 0.9); forma(k, (q) => { q.moveTo(p.manD[0] + 9, p.manD[1] - 0.6); q.lineTo(p.manD[0] + 5, p.manD[1] - 2); q.lineTo(p.manD[0] + 5, p.manD[1] + 1); q.closePath(); }, '#5a5e64'); } });
    },
  },
  // I lavori pesanti: il cortile di un villaggio, la casa a graticcio, la catasta di legna, il ceppo; un uomo che spacca la
  // legna con l'ascia alzata.
  pesante: {
    esterno: true, orizzonte: 66,
    nuvole: [[50, 16, 1], [190, 24, 0.8]],
    ombre: [[118, 126, 44], [144, 120, 10], [198, 112, 24]],
    base(c) {
      const r = caso(113);
      collineLontane(c, r, 66);
      forma(c, rett(0, 72, VW, 64), lin(c, 0, 72, 0, 136, [[0, '#8a7a58'], [1, '#5a4a30']]), (k) => {
        for (let i = 0; i < 20; i++) macchia(k, r() * VW, 76 + r() * 58, 16, 4, r() > 0.5 ? '#6a8a3a' : '#a89068', 0.4);
      });
      // La casa a graticcio col tetto di coppi
      forma(c, rett(4, 40, 86, 60), lin(c, 0, 40, 0, 100, [[0, '#d8c8a8'], [1, '#b8a888']]), null, ['#3a2a1a', 0.8]);
      for (const x of [4, 32, 60, 86]) trave(c, x, 40, 4, 60, '#4a2e18');
      trave(c, 4, 40, 86, 4, '#4a2e18'); trave(c, 4, 68, 86, 3, '#4a2e18');
      tratto(c, (k) => { k.moveTo(8, 44); k.lineTo(32, 68); k.moveTo(64, 68); k.lineTo(86, 44); }, '#4a2e18', 2.6);
      forma(c, (k) => { k.moveTo(-4, 42); k.lineTo(46, 14); k.lineTo(98, 42); k.closePath(); }, lin(c, 0, 14, 0, 42, [[0, '#b85a34'], [1, '#6a2a14']]), (k) => {
        for (let y = 18; y < 44; y += 4) tratto(k, (q) => { q.moveTo(0, y); q.lineTo(98, y); }, '#4a1a0a', 0.7, 0.6);
      }, ['#2a0a04', 0.9]);
      forma(c, (k) => { k.moveTo(38, 100); k.lineTo(38, 80); k.quadraticCurveTo(46, 72, 54, 80); k.lineTo(54, 100); k.closePath(); }, lin(c, 38, 0, 54, 0, [[0, '#6a4426'], [1, '#2a1a0c']]), null, ['#140a04', 0.9]);
      // La catasta di legna: tronchetti visti di testa
      for (let row = 0; row < 5; row++) for (let i = 0; i < 9 - row % 2; i++) {
        const x = 172 + i * 7.4 + (row % 2) * 3.7, y = 108 - row * 6.4;
        forma(c, ell(x, y, 3.8, 3.3), rad(c, x - 0.6, y - 0.6, 0.3, 4, [[0, '#e8c890'], [0.6, '#b8884a'], [1, '#5a3818']]), (k) => tratto(k, (q) => q.arc(x, y, 1.8, 0, Math.PI * 2), '#8a5a2a', 0.5, 0.8), ['#2a1608', 0.9]);
      }
      // Il ceppo con il tronchetto da spaccare, le schegge
      forma(c, (k) => { k.moveTo(134, 108); k.lineTo(154, 108); k.lineTo(155, 122); k.lineTo(133, 122); k.closePath(); }, lin(c, 133, 0, 155, 0, [[0, '#8a6a44'], [1, '#3a2614']]), null, ['#140a04', 0.9]);
      forma(c, ell(144, 108, 10, 2.6), '#d8b880', null, ['#3a2410', 0.8]);
      forma(c, rett(139, 96, 10, 12), lin(c, 139, 0, 149, 0, [[0, '#a87a48'], [1, '#4a2e14']]), (k) => tratto(k, (q) => { q.moveTo(144, 96); q.lineTo(144.6, 104); }, '#2a1608', 1), ['#140a04', 0.9]);
      for (let i = 0; i < 10; i++) { const x = 126 + r() * 40, y = 122 + r() * 8; tratto(c, (k) => { k.moveTo(x, y); k.lineTo(x + 3, y - 1); }, '#d8b070', 1.2); }
      // L'uomo con l'ascia alzata sopra la testa
      figura(c, { x: 118, y: 128, s: 1.06, gambe: [[0.36, 0.06], [-0.3, -0.1]], busto: -0.08, braccioV: [2.75, 3.45], braccioD: [2.6, 3.3], maniche: 'corte',
        tunica: '#7a5a34', brache: '#4a3a2a', gambali: '#8a7a5a', pelle: '#c88a62', chinaTesta: 0.25,
        testa: { capelli: '#3a2414', barba: '#2e1c10' },
        oggettoV: (k, p) => {
          const u = [Math.sin(4.15), Math.cos(4.15)], a = [p.manV[0] - u[0] * 2, p.manV[1] - u[1] * 2], b = [p.manV[0] + u[0] * 12, p.manV[1] + u[1] * 12];
          asta(k, a, b, '#a8743e', 1.6);
          k.save(); k.translate(...b); k.rotate(Math.atan2(u[1], u[0]));
          forma(k, (q) => { q.moveTo(-2, -2); q.lineTo(2, -2); q.lineTo(3, -7); q.quadraticCurveTo(0, -8.4, -3.4, -6.6); q.closePath(); }, lin(k, 0, -8, 0, -2, [[0, '#e8eef4'], [1, '#4a4e54']]), null, ['#0a0a0c', 0.9]);
          k.restore();
        } });
    },
  },
  // La strada: la via bianca che va verso un borgo sul colle, i campi ai lati, una quercia, la maestà; il viandante col
  // bastone e il fagotto (o, in sosta, seduto all'ombra della quercia).
  strada: {
    esterno: true, orizzonte: 64,
    nuvole: [[40, 14, 1], [130, 26, 0.7], [210, 16, 0.9]],
    ombre: [[124, 126, 44], [46, 112, 40]],
    base(c, variante) {
      const r = caso(127);
      collineLontane(c, r, 64);
      // Il borgo sul colle in fondo
      for (const [x, w, h] of [[176, 8, 10], [186, 10, 7], [197, 7, 12], [206, 9, 8]]) { forma(c, rett(x, 56 - h, w, h), '#d8c8a8', null, ['#4a3a2a', 0.6]); forma(c, (k) => { k.moveTo(x - 1, 56 - h); k.lineTo(x + w / 2, 52 - h); k.lineTo(x + w + 1, 56 - h); k.closePath(); }, '#a85030'); }
      forma(c, rett(0, 68, VW, 68), lin(c, 0, 68, 0, 136, [[0, '#a8a860'], [0.5, '#7a8a3a'], [1, '#4a6a2a']]), (k) => {
        for (let i = 0; i < 14; i++) { const y = 70 + Math.pow(r(), 1.5) * 60; macchia(k, r() * VW, y, 30, 3, r() > 0.5 ? '#c8b060' : '#5a7a2a', 0.45); }
        for (let i = 0; i < 160; i++) { const x = r() * VW, y = 90 + r() * 46; tratto(k, (q) => { q.moveTo(x, y); q.lineTo(x + (r() - 0.5) * 2, y - 2 - (y - 80) / 16); }, r() > 0.5 ? '#b8c870' : '#3a5a1a', 0.7, 0.6); }
      });
      // La strada bianca che sale serpeggiando
      forma(c, (k) => { k.moveTo(80, 136); k.bezierCurveTo(110, 110, 140, 96, 150, 84); k.bezierCurveTo(158, 76, 172, 70, 186, 64); k.lineTo(190, 64); k.bezierCurveTo(178, 70, 166, 78, 162, 86); k.bezierCurveTo(156, 98, 176, 116, 196, 136); k.closePath(); },
        lin(c, 0, 64, 0, 136, [[0, '#d8ccb0'], [1, '#b8a888']]), (k) => {
          for (let i = 0; i < 60; i++) macchia(k, 100 + r() * 90, 80 + r() * 56, 2, 1, r() > 0.5 ? '#8a7a5a' : '#f0e8d4', 0.5);
          tratto(k, (q) => { q.moveTo(116, 136); q.bezierCurveTo(134, 116, 150, 100, 156, 86); }, '#a89878', 1.4, 0.5);
        }, ['#6a5a40', 0.4]);
      // La maestà a destra
      forma(c, rett(210, 70, 10, 30), lin(c, 210, 0, 220, 0, [[0, '#e0d8c8'], [1, '#8a8274']]), (k) => { forma(k, rett(212, 74, 6, 8), '#3a5a9a'); }, ['#3a342a', 0.8]);
      forma(c, (k) => { k.moveTo(208, 70); k.lineTo(215, 64); k.lineTo(222, 70); k.closePath(); }, '#9a4a2a', null, ['#3a1a0a', 0.8]);
      // La quercia a sinistra
      albero(c, r, 46, 112, 2.6, { chioma: ['#243a1a', '#4a6a2a', '#8aa848'] });
      if (variante === 'sosta') {
        forma(c, ell(60, 118, 12, 5), lin(c, 0, 113, 0, 123, [[0, '#a8a090'], [1, '#5a5448']]), null, ['#2a261e', 0.8]);
        asta(c, [32, 120], [40, 76], '#8a5a30', 1.6);
        forma(c, ell(86, 122, 7, 5), lin(c, 79, 117, 93, 127, [[0, '#c8b890'], [1, '#6a5a3a']]), (k) => tratto(k, (q) => { q.moveTo(80, 120); q.quadraticCurveTo(86, 117, 92, 120); }, '#5a3a1a', 1), ['#2a1e10', 0.8]);
        figura(c, { x: 66, y: 128, s: 1.04, gambe: [[1.5, 0.15], [1.4, 0.05]], busto: -0.05, braccioV: [0.75, 1.65], braccioD: [0.65, 1.5], chinaTesta: 0.15,
          tunica: '#6a4a2a', brache: '#4a3a2a', gambali: '#8a7a5a', pelle: '#c88a62',
          testa: { capelli: '#4a2e1a', barba: '#3a2414', copricapo: 'paglia' } });
        return;
      }
      figura(c, { x: 124, y: 128, s: 1.06, gambe: 'passo', busto: 0.1, braccioV: [0.7, 2.1], braccioD: [-0.35, 0.3],
        tunica: '#6a4a2a', brache: '#4a3a2a', gambali: '#8a7a5a', pelle: '#c88a62',
        testa: { capelli: '#4a2e1a', barba: '#3a2414', copricapo: 'paglia' },
        dorso: (k, p) => { const q0 = p.P2(p.S, -5 * p.s, -4 * p.s);
          forma(k, ell(q0[0], q0[1], 5 * p.s, 6 * p.s, 0.2), lin(k, q0[0] - 5, q0[1] - 6, q0[0] + 5, q0[1] + 6, [[0, '#d8c8a0'], [1, '#6a5a3a']]), (kk) => tratto(kk, (q) => { q.moveTo(q0[0] - 4, q0[1] - 2); q.quadraticCurveTo(q0[0], q0[1] + 1, q0[0] + 4, q0[1] - 2); }, '#5a3a1a', 0.8), ['#2a1e10', 0.85]);
          tratto(k, (q) => { q.moveTo(...p.P2(p.S, 2.5 * p.s, 0)); q.lineTo(q0[0] + 3, q0[1] - 4); }, '#5a3a1a', 1); },
        oggettoV: (k, p) => asta(k, [p.manV[0] + 3.6, 128], [p.manV[0] - 1.4, p.manV[1] - 12], '#8a5a30', 1.6) });
    },
  },
};

/** Il sole (o la luna) di una scena all'aperto. */
const soleDi = (V, L) => (V.sole ? V.sole(L) : L.giorno ? [16 + (VW - 32) * L.arco, V.orizzonte - 4 - Math.sin(L.arco * Math.PI) * (V.orizzonte - 14)] : [60 + L.arco * 120, 22]);
/** All'aperto: cielo, paesaggio, ombre, velatura dell'ora; di notte le torce. */
function luceEsterno(V, c, base, tmp, L) {
  const [sx, sy] = soleDi(V, L);
  dipingiCielo(c, L, sx, sy, V.orizzonte, V.nuvole ?? []);
  const t = tmp.getContext('2d');
  t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, VW, VH); t.drawImage(base, 0, 0);
  t.globalCompositeOperation = 'source-atop';
  for (const [x, y, h] of V.ombre ?? []) ombraPortata(t, x, y, h, L);
  if (L.giorno) macchia(t, sx, V.orizzonte + 4, 90, 18, mixc(L.sole, [1, 1, 1], 0.2), 0.08 * L.forza);
  t.fillStyle = lin(t, 0, V.orizzonte - 22, 0, V.orizzonte + 10, [[0, L.basso, 0.35], [1, L.basso, 0]]); t.fillRect(0, 0, VW, VH);
  t.globalCompositeOperation = 'multiply'; t.fillStyle = rgba(L.velo); t.fillRect(0, 0, VW, VH);
  t.globalCompositeOperation = 'destination-in'; t.drawImage(base, 0, 0);
  t.globalCompositeOperation = 'source-over';
  c.drawImage(tmp, 0, 0);
  const buio = clamp01(1 - L.forza * 1.4);
  if (buio > 0 && V.luci) {
    c.save(); c.globalCompositeOperation = 'screen';
    for (const [x, y, rr, col, f] of V.luci) { c.fillStyle = rad(c, x, y, 2, rr, [[0, col, 0.6 * f * buio], [0.4, col, 0.2 * f * buio], [1, col, 0]]); c.fillRect(0, 0, VW, VH); }
    c.restore();
  }
  V.fiamme?.(c, L.o);
}
/** Al chiuso: il cielo nella finestra; dentro, la luce del giorno che entra o il buio, i fuochi e le candele. */
function luceInterno(V, c, base, tmp, L) {
  if (V.finestra) {
    const [cx, top, hw, bottom] = V.vano;
    c.save(); c.beginPath(); V.finestra(c); c.clip();
    dipingiCielo(c, L, cx - hw + L.arco * hw * 2, L.giorno ? bottom - Math.sin(L.arco * Math.PI) * (bottom - top) * 0.8 : top + hw, bottom, [[cx - 7, top + hw + 6, 0.5]]);
    c.restore();
  }
  const t = tmp.getContext('2d');
  const fuori = (L.giorno ? 0.35 + 0.4 * L.forza : 0.06) * (V.apertura ?? 1);
  const amb = mixc([0.16, 0.13, 0.2], mixc(L.velo, [0.9, 0.86, 0.8], 0.4), fuori);
  t.globalCompositeOperation = 'source-over'; t.fillStyle = rgba(amb); t.fillRect(0, 0, VW, VH);
  t.globalCompositeOperation = 'lighter';
  const trem = 0.9 + 0.1 * Math.sin(L.o * 17);
  for (const [x, y, rr, col, f, tr] of V.luci ?? []) {
    const k = f * (tr ? trem : 1);
    t.fillStyle = rad(t, x, y, 3, rr, [[0, col, k], [0.35, col, 0.45 * k], [1, '#000000', 0]]); t.fillRect(0, 0, VW, VH);
  }
  if (L.giorno) for (const [x, y, rr, f] of V.luciGiorno ?? (V.vano ? [[V.vano[0], (V.vano[1] + V.vano[3]) / 2, 90, 0.6]] : [])) {
    t.fillStyle = rad(t, x, y, 4, rr, [[0, mixc(L.velo, [1, 1, 1], 0.5), f * L.forza], [1, '#000000', 0]]); t.fillRect(0, 0, VW, VH);
  }
  t.globalCompositeOperation = 'source-over';
  const sc = tela(VW, VH).getContext('2d');
  sc.drawImage(base, 0, 0); sc.globalCompositeOperation = 'multiply'; sc.drawImage(tmp, 0, 0);
  sc.globalCompositeOperation = 'destination-in'; sc.drawImage(base, 0, 0);
  c.drawImage(sc.canvas, 0, 0);
  c.save(); c.globalCompositeOperation = 'screen';
  if (V.raggio && L.giorno && L.forza > 0.3) {
    const [a] = V.raggio;
    c.fillStyle = lin(c, a[0], a[1], a[0] + 50, a[1] + 90, [[0, mixc(L.sole, [1, 1, 1], 0.4), 0.28 * L.forza], [1, L.sole, 0]]);
    c.beginPath(); V.raggio.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
  }
  for (const [x, y, rx, ry, col, a] of V.bagliori ?? []) macchia(c, x, y, rx, ry, col, a);
  c.restore();
  V.fiamme?.(c, L.o);
}
/**
 * Una vignetta su una tela (a schermo ingrandita senza smussare): { canvas, luce(ora) }. La scena si dipinge una volta;
 * luce() rifà solo cielo, ombre e velatura per quell'ora. `variante`: 'sosta' (strada: il viandante seduto).
 */
export function vignettaMiniatura(famiglia, variante = null) {
  const fam = VIGNETTE[famiglia] ? famiglia : 'strada', V = VIGNETTE[fam];
  const base = tela(VW, VH);
  V.base(base.getContext('2d'), variante);
  const tmp = tela(VW, VH), canvas = tela(VW, VH);
  canvas.className = 'vignetta-pixel';
  const c = canvas.getContext('2d', { willReadFrequently: true });
  return {
    canvas, famiglia: fam,
    luce(ora) {
      const L = luceDellOra(ora);
      c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, VW, VH);
      (V.esterno ? luceEsterno : luceInterno)(V, c, base, tmp, L);
      rifinisci(c, VW, VH, 26, 0.8);
      c.strokeStyle = '#c9a03a'; c.lineWidth = 2; c.strokeRect(1, 1, VW - 2, VH - 2);
      c.strokeStyle = '#2a1a0e'; c.lineWidth = 1; c.strokeRect(2.5, 2.5, VW - 5, VH - 5);
    },
  };
}
export const MISURE_VIGNETTA = { w: VW, h: VH };
export const FAMIGLIE_CAMPIONE = Object.keys(VIGNETTE);
export const RITRATTI_CAMPIONE = Object.keys(RITRATTI);
