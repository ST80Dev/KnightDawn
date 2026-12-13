// Knight Dawn — luoghi di passo (richiesta dell'utente, 30/11/2026: «i luoghi segnati sulla Carta che in scena non hanno
// niente»): il segno di ogni valico (cippo con la croce e un ometto di sassi), il posto di guardia dei valichi presidiati
// (torre, corpo di guardia, sbarra sulla strada, braciere, guardie), l'ospizio sul passo e gli accampamenti (tende, fuoco,
// bagagli e chi ci vive: briganti, mercanti o soldati).
//
// Dove stanno: `carta.valichi` (x, y in celle della Carta) e `carta.siti` di tipo 'sentinella', 'ospizio' e
// 'accampamento' (js/mondo/siti.js). Il generatore non cambia: niente spianamento, gli edifici hanno lo zoccolo del kit
// che scende fino al terreno, e la vegetazione resta fuori con pianoDelPasso (come pianoDelSito per gli altri siti).
//
// Prestazioni (docs/PRESTAZIONI.md): un kit di edifici per clima per tutti i luoghi di passo del blocco (come le
// capanne), quindi una chiamata per materiale qualunque sia il numero; sassi dell'ometto e finestre sono istanze del
// kit. Il fuoco dell'accampamento è quello del campo (creaFuocoCampo: pietre, legna, fiamme, fumo), uno per accampamento.
// Le persone vanno nella InstancedMesh di tutte le altre (abitanti3d.js, `persone`).
//
// Interfaccia come i villaggi (villaggio3d.js): object, solidi, spingiFuori, quotaSuolo, dentro, aggiornaLuci, sorgenti,
// misure, edifici; in più `persone` ({ ruolo, x, z, dir, … } nel blocco) per abitanti3d.js.

import * as THREE from 'three';
import { creaKit, creaFuocoCampo, FUOCO_CAMPO } from './edifici3d.js';
import { spintaDaScatole } from './villaggio3d.js';
import { hash2 } from '../mondo/rumore.js';
import { climaDelLuogo } from '../mondo/siti.js';
import { distanzaStrada } from '../mondo/strade.js';

/**
 * Misure (m). raggio: ingombro di ogni luogo (blocco che lo costruisce, alberi fuori: pianoDelPasso). cippo: alto,
 * lato alla base; ometto: sassi, raggio alla base, alto. sbarra: entro quanti m dalla strada la sentinella la mette.
 * tende: quante e a che distanza dal fuoco; tinte della tela per chi vive nell'accampamento.
 */
export const PASSI = {
  raggio: { valico: 8, sentinella: 18, ospizio: 22, accampamento: 16 },
  cippo: { alto: 1.25, lato: 0.46 },
  ometto: { sassi: [10, 15], raggio: 0.75, alto: 1.1 },
  sbarra: { entro: 32, alta: 1.1 },
  tende: { quante: [3, 6], distanza: [4.2, 6.2] },
  tele: {
    briganti: [[0.3, 0.26, 0.2], [0.38, 0.34, 0.28], [0.27, 0.3, 0.24]],
    mercanti: [[0.84, 0.8, 0.68], [0.78, 0.62, 0.38], [0.7, 0.72, 0.62]],
    soldati: [[0.62, 0.14, 0.11], [0.84, 0.81, 0.73]],
  },
  persone: { briganti: [2, 4], mercanti: [2, 3], soldati: [3, 4] },
};
const RUOLI_CAMPO = { briganti: 'brigante', mercanti: 'mercante', soldati: 'soldato' };
// Righe del cronista sulle porte (main.js, apriCronista: e.riga).
const RIGHE = {
  sentinella: 'Una scala di legno, una branda e una finestra sulla strada: di qui si vede chi sale dal passo.',
  corpoGuardia: 'Un fuoco basso, lance appoggiate al muro e un registro di chi è passato e quanto ha pagato.',
  ospizio: 'Un frate vi apre senza domande: pane, una zuppa calda e un pagliericcio per chi attraversa il passo.',
};

const _luoghi = new WeakMap();
/** Luoghi di passo della Carta (coordinate del mondo, m): valichi, sentinelle, ospizi, accampamenti. */
export function luoghiDiPasso(carta) {
  if (!carta) return [];
  if (_luoghi.has(carta)) return _luoghi.get(carta);
  const C = carta.cella ?? 1000, L = [];
  for (const v of carta.valichi ?? []) L.push({ tipo: 'valico', id: v.id, x: v.x * C, z: v.y * C, presidio: !!v.presidio });
  for (const s of carta.siti ?? []) if (s.tipo === 'sentinella' || s.tipo === 'ospizio' || s.tipo === 'accampamento') L.push(s);
  _luoghi.set(carta, L);
  return L;
}

/** Cerchio senza alberi attorno a un luogo di passo (stessa forma di pianoDelSito). */
export function pianoDelPasso(l) {
  const r = PASSI.raggio[l.tipo] ?? 10;
  return { cx: l.x, cz: l.z, ux: 1, uz: 0, a: r, b: r, r, s: 4 };
}

/** Ingombro di un luogo di passo (per decidere in quale blocco costruirlo). */
export const raggioPasso = (l) => PASSI.raggio[l.tipo] ?? 10;

/**
 * Strada vicina al punto del blocco (u, v): distanza dall'asse, semilarghezza, punto sull'asse, normale (verso il punto)
 * e direzione; null se non c'è entro ~30 m.
 */
function stradaVicina(carta, cx, cz, u, v) {
  const o = distanzaStrada(carta, u + cx, v + cz);
  if (!Number.isFinite(o.d)) return null;
  const { d, semi, lato } = o, e = 0.5;
  const lx = distanzaStrada(carta, u + cx + e, v + cz).lato, lz = distanzaStrada(carta, u + cx, v + cz + e).lato;
  let nx = (lx - lato) / e, nz = (lz - lato) / e, l = Math.hypot(nx, nz);
  if (!(l > 0.2)) return null;                       // vicino a un incrocio la derivata non vale: niente direzione
  nx /= l; nz /= l;
  const s = Math.sign(lato) || 1;                    // normale dall'asse verso il punto
  return { d, semi, asse: [u - nx * lato, v - nz * lato], n: [nx * s, nz * s], t: [nz, -nx] };
}

/** Triangoli di un solido convesso, girati verso fuori rispetto a `centro` (tende). */
function solido(tri, centro) {
  const pos = [];
  for (const [a, b, c] of tri) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const m = [(a[0] + b[0] + c[0]) / 3 - centro[0], (a[1] + b[1] + c[1]) / 3 - centro[1], (a[2] + b[2] + c[2]) / 3 - centro[2]];
    pos.push(...(n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= 0 ? [...a, ...b, ...c] : [...a, ...c, ...b]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Luoghi di passo il cui ingombro tocca il blocco centrato in (cx, cz): un oggetto con l'interfaccia dei villaggi.
 * @param suolo  { getHeight(x, z) } nelle coordinate del blocco
 */
export function* createPassiAPezzi(suolo, luoghi, cx, cz, carta) {
  const perClima = new Map();
  for (const l of luoghi) {
    const clima = climaDelLuogo(carta, l.x, l.z);
    if (!perClima.has(clima)) perClima.set(clima, []);
    perClima.get(clima).push(l);
  }
  const object = new THREE.Group(), solidi = [], scatole = [], edifici = [], sorgenti = [], aggiorna = [], persone = [];
  const misure = { luoghi: 0, chiamate: 0, triangoli: 0 };
  object.name = 'passi';
  const H = (u, v) => suolo.getHeight(u, v);
  for (const [clima, gruppo] of perClima) {
    const kit = creaKit({ X: (u) => u, Z: (u, v) => v, terreno: H, seme: hash2(cx | 0, cz | 0, carta.seme ^ 0x7a55) || 1,
      nome: `passi-${clima}`, contesto: 'campagna', zone: 1, clima,
      // Luoghi sparsi su chilometri in una zona sola: col limite di 160 m dal centro della zona porte e finestre
      // sparivano anche da vicino. Sono pochi dettagli: sempre accesi (come le case di campagna).
      lontano: Infinity });
    const { P, q4, rett } = kit;
    const prismaIn = (mat, R, y0, y1, segni) => {          // prisma verticale sul rettangolo R (punti del blocco)
      const g = new THREE.BufferGeometry(), A = q4(R), tri = [];
      const giu = A.map(([x, z]) => [x, y0, z]), su = A.map(([x, z], k) => [x, Array.isArray(y1) ? y1[k] : y1, z]);
      tri.push([giu[0], giu[1], giu[2]], [giu[0], giu[2], giu[3]], [su[0], su[1], su[2]], [su[0], su[2], su[3]]);
      for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; tri.push([giu[k], giu[j], su[j]], [giu[k], su[j], su[k]]); }
      const c = [A.reduce((s, p) => s + p[0], 0) / 4, (y0 + (Array.isArray(y1) ? y1[0] : y1)) / 2, A.reduce((s, p) => s + p[1], 0) / 4];
      g.copy(solido(tri, c));
      return kit.aggiungi(mat, g, segni);
    };
    const asta = (a, b, largo, alto) => {                 // trave fra due punti (una scatola orientata)
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 0.01;
      const g = new THREE.BoxGeometry(L, alto, largo);
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz) - Math.PI / 2)
        .multiply(new THREE.Matrix4().makeRotationZ(Math.asin(Math.max(-1, Math.min(1, dy / L))))));
      g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      return g;
    };
    const cilindro = (mat, u, v, y, r0, r1, h, n = 8, segni = {}) => {
      const g = new THREE.CylinderGeometry(r0, r1, h, n); g.translate(...P(u, v, y + h / 2));
      return kit.aggiungi(mat, g, segni);
    };
    for (const l of gruppo) {
      const u = l.x - cx, v = l.z - cz;
      const h = (k) => hash2(Math.floor(l.x), Math.floor(l.z), carta.seme ^ k) / 4294967296;
      const str = stradaVicina(carta, cx, cz, u, v);
      if (l.tipo === 'valico') valico(u, v, h, str, l.presidio);
      else if (l.tipo === 'sentinella') sentinella(u, v, h, str);
      else if (l.tipo === 'ospizio') ospizio(u, v, h, str);
      else accampamento(u, v, h, l);
      misure.luoghi++;
      yield;
    }

    // ─── Valico: cippo con la croce di ferro e un ometto di sassi, a lato della strada se ci passa ───
    function valico(u, v, h, str, presidio) {
      let c = [u, v], f = [Math.cos(h(3) * 6.283), Math.sin(h(3) * 6.283)];
      if (str && str.d < 20) {                             // a lato della strada, rivolto verso di lei
        const lato = h(5) < 0.5 ? 1 : -1, n = [str.n[0] * lato, str.n[1] * lato];
        c = [str.asse[0] + n[0] * (str.semi + 2.4), str.asse[1] + n[1] * (str.semi + 2.4)];
        f = [-n[0], -n[1]];
      }
      const s = [-f[1], f[0]], h0 = Math.min(H(c[0] - 0.4, c[1]), H(c[0] + 0.4, c[1]), H(c[0], c[1] - 0.4), H(c[0], c[1] + 0.4));
      const C = PASSI.cippo, a = C.lato / 2;
      prismaIn('pietra', rett(c, s, f, a + 0.12, a + 0.12), h0 - 0.4, h0 + 0.18, { sporco: 1 });           // basamento
      prismaIn('pietra', rett(c, s, f, a, a), h0 + 0.18, h0 + C.alto, { sporco: 0.6, tinta: [1.1, 1.08, 1.02] });
      const Rc = rett(c, s, f, a + 0.05, a + 0.05);                                                       // cappello
      prismaIn('pietra', Rc, h0 + C.alto, h0 + C.alto + 0.1, { tinta: [1.1, 1.08, 1.02] });
      kit.croce(c, h0 + C.alto + 0.1, s, f);
      kit.ostacolo({ cu: c[0], cv: c[1], au: s[0], av: s[1], hl: a + 0.15, hw: a + 0.15 });
      // Ometto di sassi accanto: strati che si stringono salendo, sassi grossi sotto e piccoli in cima.
      const O = PASSI.ometto, oc = [c[0] + s[0] * 1.4 + f[0] * 0.2, c[1] + s[1] * 1.4 + f[1] * 0.2], ho = H(...oc);
      const n = O.sassi[0] + Math.floor(h(7) * (O.sassi[1] - O.sassi[0] + 1));
      for (let k = 0; k < n; k++) {
        const q = k / n, r = O.raggio * (1 - q * 0.85) * Math.sqrt(h(11 + k)), ang = h(31 + k) * 6.283;
        const dim = 0.45 - 0.28 * q + h(51 + k) * 0.1;
        kit.dettaglio({ tipo: 'sasso', u: oc[0] + Math.cos(ang) * r, v: oc[1] + Math.sin(ang) * r, y: ho + q * O.alto + dim * 0.2,
          fu: Math.cos(ang * 3), fv: Math.sin(ang * 3), rot: (h(71 + k) - 0.5) * 0.5, sx: dim * 1.1, sy: dim * 0.7, sz: dim });
      }
      kit.ostacolo({ cu: oc[0], cv: oc[1], au: 1, av: 0, hl: O.raggio, hw: O.raggio, cima: ho + O.alto });
      // Valico presidiato: la sbarra sulla strada al passo, con una guardia (la torre sta sul punto alto vicino, di
      // solito lontano dalla strada: misurato sul seme 570549, 4 sentinelle su 4 a più di 32 m).
      if (presidio && str && str.d < 20) {
        const q = [str.asse[0] + str.t[0] * 6, str.asse[1] + str.t[1] * 6];          // qualche metro più in là del cippo
        const s2 = stradaVicina(carta, cx, cz, q[0], q[1]) ?? str;
        sbarra(s2, h);
      }
    }

    /**
     * Sbarra del passo, aperta: un palo per lato della strada; la stanga, imperniata sul primo, è girata di lato e
     * riposa lungo il bordo su un palo a forcella (alzata a 60° su una strada larga sembrava un palo piantato).
     */
    function sbarra(str, h) {
      const ax = str.asse, n = str.n, t = str.t, w = str.semi + 0.7;
      const pa = [ax[0] + n[0] * w, ax[1] + n[1] * w], pb = [ax[0] - n[0] * w, ax[1] - n[1] * w];
      const ya = H(...pa), yb = H(...pb), alto = PASSI.sbarra.alta;
      for (const [q, y] of [[pa, ya], [pb, yb]]) {
        prismaIn('legno', rett(q, t, n, 0.11, 0.11), y - 0.3, y + alto + (q === pa ? 0.25 : 0), { tinta: [1.2, 1.05, 0.9] });
        kit.ostacolo({ cu: q[0], cv: q[1], au: t[0], av: t[1], hl: 0.14, hw: 0.14 });
      }
      const L = Math.min(2 * w + 0.5, 5.5), verso = h(79) < 0.5 ? 1 : -1, td = [t[0] * verso, t[1] * verso];
      const fine = [pa[0] + td[0] * (L - 0.5) + n[0] * 0.15, pa[1] + td[1] * (L - 0.5) + n[1] * 0.15], yf = H(...fine);
      const y0 = ya + alto + 0.08, y1 = yf + alto - 0.1;
      // Stanga: prisma sottile dal perno alla forcella (segue il terreno fra i due punti).
      const asse = [td[0], td[1]], lat = [-td[1], td[0]], m = [(pa[0] + fine[0]) / 2, (pa[1] + fine[1]) / 2];
      const Rs = rett(m, asse, lat, (L - 0.5) / 2 + 0.3, 0.06);
      const yk = Rs.map(([q0, q1]) => (((q0 - pa[0]) * td[0] + (q1 - pa[1]) * td[1]) > (L - 0.5) / 2 ? y1 : y0));
      prismaIn('legno', Rs, Math.min(...yk) - 0.11, yk.map((y) => y + 0.0), { tinta: [1.3, 1.15, 0.95] });
      prismaIn('pietra', rett([pa[0] - td[0] * 0.5, pa[1] - td[1] * 0.5], asse, lat, 0.2, 0.17), y0 - 0.15, y0 + 0.15);   // contrappeso
      for (const k of [-1, 1]) {                                                         // forcella: due paletti
        const q = [fine[0] + lat[0] * k * 0.07, fine[1] + lat[1] * k * 0.07];
        prismaIn('legno', rett(q, asse, lat, 0.04, 0.04), yf - 0.3, y1 + 0.12);
      }
      kit.ostacolo({ cu: m[0], cv: m[1], au: asse[0], av: asse[1], hl: (L - 0.5) / 2, hw: 0.12, cima: Math.max(y0, y1) });
      const k = h(77) < 0.5 ? 1 : -1, q = [ax[0] + n[0] * (w + 1.1) * k + str.t[0] * 1.2, ax[1] + n[1] * (w + 1.1) * k + str.t[1] * 1.2];
      persone.push({ ruolo: 'guardia', x: q[0], z: q[1], dir: Math.atan2(-n[0] * k, -n[1] * k), notturno: true, veste: '#4a3a2a' });
    }

    // ─── Sentinella: torre, corpo di guardia, sbarra sulla strada, braciere, guardie ───
    function sentinella(u, v, h, str) {
      // La torre guarda la strada se c'è; il corpo di guardia accanto, la sbarra sulla strada nel punto più vicino.
      let f = [Math.cos(h(3) * 6.283), Math.sin(h(3) * 6.283)], c = [u, v];
      const vicina = str && str.d < PASSI.sbarra.entro;
      if (vicina) {
        f = [-str.n[0], -str.n[1]];
        const d0 = str.semi + 4.5;                          // la torre non sta sulla strada: arretra fin dove serve
        if (str.d < d0) c = [str.asse[0] + str.n[0] * d0, str.asse[1] + str.n[1] * d0];
      }
      const s = [-f[1], f[0]], lato = h(9) < 0.5 ? 1 : -1;
      const T = kit.edificio('sentinella', { u: c[0], v: c[1], fu: f[0], fv: f[1] });
      const cg = [c[0] + s[0] * lato * 6.2 + f[0] * 0.6, c[1] + s[1] * lato * 6.2 + f[1] * 0.6];
      kit.edificio('corpoGuardia', { u: cg[0], v: cg[1], fu: f[0], fv: f[1] });
      curaTorre(c, f, s, lato, T, cg);
      // Braciere davanti al corpo di guardia: tre gambe di ferro e la conca.
      const br = [cg[0] + f[0] * 3.2 - s[0] * lato * 1.4, cg[1] + f[1] * 3.2 - s[1] * lato * 1.4], hb = H(...br), ferro = { tinta: [0.3, 0.3, 0.33] };
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094, q = [br[0] + Math.cos(a) * 0.28, br[1] + Math.sin(a) * 0.28];
        cilindro('legno', q[0], q[1], hb - 0.1, 0.03, 0.03, 0.95, 5, ferro);
      }
      cilindro('legno', br[0], br[1], hb + 0.78, 0.42, 0.22, 0.2, 10, ferro);
      cilindro('legno', br[0], br[1], hb + 0.9, 0.36, 0.36, 0.06, 10, { tinta: [0.45, 0.2, 0.08] });   // braci
      kit.ostacolo({ cu: br[0], cv: br[1], au: 1, av: 0, hl: 0.45, hw: 0.45 });
      sorgenti.push({ x: br[0], y: hb + 1.3, z: br[1], colore: '#ff8a3a', intensita: 16, distanza: 12 });
      // Sbarra sulla strada se passa vicino; se no una guardia davanti alla torre.
      const guardie = [];
      if (vicina) sbarra(str, h);
      else guardie.push({ x: c[0] + f[0] * 3 + s[0] * 1.6, z: c[1] + f[1] * 3 + s[1] * 1.6, dir: Math.atan2(f[0], f[1]) });
      guardie.push({ x: br[0] + s[0] * lato * 0.9 + f[0] * 0.5, z: br[1] + s[1] * lato * 0.9 + f[1] * 0.5, dir: Math.atan2(-s[0] * lato, -s[1] * lato) });
      for (const g of guardie) persone.push({ ruolo: 'guardia', ...g, notturno: true, veste: '#4a3a2a' });
    }

    // ─── Cura della torre (12/12/2026, «luoghi molto curati») ───
    // In cima un ballatoio di legno sui quattro lati (tavolato su mensole, parapetto di pali e corrente) con una guardia
    // che sorveglia la strada; sulla punta del tetto l'asta con la banderuola rossa (si vede da lontano). Contro il corpo
    // di guardia la rastrelliera con le lance; la legna del braciere contro la torre. Tutto nelle parti del kit.
    function curaTorre(c, f, s, lato, T, cg) {
      const a = 2.2, y = T.gronda - 2.0, sp = 0.95, legno = { tinta: [0.95, 0.85, 0.72] };
      const pt = (q, i, j) => [q[0] + s[0] * i + f[0] * j, q[1] + s[1] * i + f[1] * j];
      for (const [nu, nv] of [f, [-f[0], -f[1]], s, [-s[0], -s[1]]]) {
        const n = [nu, nv], t = [-nv, nu], m = [c[0] + n[0] * (a + sp / 2), c[1] + n[1] * (a + sp / 2)];
        prismaIn('legno', rett(m, t, n, a + sp, sp / 2), y - 0.12, y, legno);                          // tavolato
        for (const k of [-1, 0, 1]) {                                                               // mensole
          const q0 = [c[0] + n[0] * a + t[0] * k * 1.5, c[1] + n[1] * a + t[1] * k * 1.5];
          const q1 = [q0[0] + n[0] * (sp - 0.1), q0[1] + n[1] * (sp - 0.1)];
          kit.aggiungi('legno', asta(P(...q0, y - 1.0), P(...q1, y - 0.1), 0.12, 0.12));
        }
        const e = [m[0] + n[0] * (sp / 2 - 0.06), m[1] + n[1] * (sp / 2 - 0.06)];
        for (const k of [-1, 0, 1]) {                                                               // parapetto
          const q = [e[0] + t[0] * k * (a + sp - 0.08), e[1] + t[1] * k * (a + sp - 0.08)];
          cilindro('legno', q[0], q[1], y, 0.05, 0.05, 1.05, 5);
        }
        kit.aggiungi('legno', asta(P(e[0] - t[0] * (a + sp), e[1] - t[1] * (a + sp), y + 1.02), P(e[0] + t[0] * (a + sp), e[1] + t[1] * (a + sp), y + 1.02), 0.07, 0.08));
        kit.aggiungi('legno', asta(P(e[0] - t[0] * (a + sp), e[1] - t[1] * (a + sp), y + 0.5), P(e[0] + t[0] * (a + sp), e[1] + t[1] * (a + sp), y + 0.5), 0.05, 0.05));
      }
      const gq = pt(c, 0.6, a + 0.5);
      persone.push({ ruolo: 'guardia', x: gq[0], z: gq[1], y, dir: Math.atan2(f[0], f[1]), notturno: true, veste: '#4a3a2a',
        voce: 'guardiano', nome: 'Il guardiano della torre' });
      // Asta e banderuola sulla punta del tetto.
      cilindro('legno', c[0], c[1], T.colmo - 0.4, 0.05, 0.06, 2.6, 5);
      {
        const y0 = T.colmo + 1.65, A = P(c[0], c[1], y0 + 0.5), B = P(c[0], c[1], y0), C = P(c[0] + s[0] * 1.3, c[1] + s[1] * 1.3, y0 + 0.3);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B, ...C, ...A, ...C, ...B], 3)); g.computeVertexNormals();
        kit.aggiungi('stoffa', g, { tinta: [0.62, 0.14, 0.11] });
      }
      // Rastrelliera con le lance contro il corpo di guardia, dalla parte opposta al braciere.
      {
        const r0 = pt(cg, lato * 1.65, 2.35), hr = H(...r0);
        for (const k of [-0.6, 0.6]) cilindro('legno', ...pt(r0, k, 0), hr - 0.1, 0.05, 0.05, 1.6, 5);
        kit.aggiungi('legno', asta(P(...pt(r0, -0.7, 0), hr + 1.35), P(...pt(r0, 0.7, 0), hr + 1.35), 0.07, 0.08));
        kit.aggiungi('legno', asta(P(...pt(r0, -0.7, 0.05), hr + 0.3), P(...pt(r0, 0.7, 0.05), hr + 0.3), 0.07, 0.08));
        for (let k = 0; k < 5; k++) {
          const i = -0.5 + k * 0.25, piede = pt(r0, i, 0.2), cima = pt(r0, i + 0.05, -0.12);
          kit.aggiungi('legno', asta(P(...piede, hr), P(...cima, hr + 2.5), 0.04, 0.04), { tinta: [1.1, 1.0, 0.85] });
          const g = new THREE.ConeGeometry(0.045, 0.3, 4); g.translate(...P(...cima, hr + 2.65)); kit.aggiungi('pietra', g, { tinta: [0.4, 0.4, 0.44] });
        }
        kit.ostacolo({ cu: r0[0], cv: r0[1], au: s[0], av: s[1], hl: 0.75, hw: 0.3, cima: hr + 1.4 });
      }
      // Legna per il braciere contro la torre, dalla parte opposta al corpo di guardia.
      const lq = pt(c, -lato * (a + 0.6), -0.3);
      kit.catasta(lq[0], lq[1], f[0], f[1], 0.85);
    }

    // ─── Ospizio: casa robusta del kit, campanella a vela con la croce, legnaia, recinto ───
    function ospizio(u, v, h, str) {
      const E = { largo: 14, fondo: 9 };
      let f = [Math.cos(h(3) * 6.283), Math.sin(h(3) * 6.283)], c = [u, v];
      if (str && str.d < 30) {                             // la facciata guarda la strada, a filo della banchina
        f = [-str.n[0], -str.n[1]];
        const d0 = str.semi + 2.5 + E.fondo / 2;
        if (str.d < d0) c = [str.asse[0] + str.n[0] * d0, str.asse[1] + str.n[1] * d0];
      }
      const s = [-f[1], f[0]];
      const { colmo } = kit.edificio('ospizio', { u: c[0], v: c[1], fu: f[0], fv: f[1] });
      // Campanella a vela sul timpano dal lato senza recinto (il recinto sta a +s) e la croce in cima.
      const cv = [c[0] - s[0] * (E.largo / 2 - 0.3), c[1] - s[1] * (E.largo / 2 - 0.3)];
      kit.vela(cv, f, [-s[0], -s[1]], 1.5, colmo - 1.2, colmo + 1.7);
      kit.croce(cv, colmo + 2.0, f, s);
      // Legnaia sotto una tettoia contro il fianco −s, davanti.
      const tc = [c[0] - s[0] * (E.largo / 2 + 1.8) + f[0] * 1.5, c[1] - s[1] * (E.largo / 2 + 1.8) + f[1] * 1.5];
      kit.tettoia(tc, f, 3.2, 4.5, H(...tc) + 2.6);
      kit.catasta(tc[0], tc[1], s[0], s[1], 1.1);
      kit.panca(c[0] + f[0] * (E.fondo / 2 + 0.4) + s[0] * 2.6, c[1] + f[1] * (E.fondo / 2 + 0.4) + s[1] * 2.6, f[0], f[1]);
    }

    // ─── Accampamento: tende attorno al fuoco, bagagli, chi ci vive ───
    function accampamento(u, v, h, l) {
      const varianti = ['briganti', 'mercanti', 'soldati'];
      const tipo = varianti.includes(l.variante) ? l.variante : varianti[Math.floor(h(2) * 3)];
      const T = PASSI.tende, tele = PASSI.tele[tipo], hc = H(u, v);
      // Fuoco al centro (creaFuocoCampo: posato sul terreno), tronchi per sedersi attorno.
      const fuoco = creaFuocoCampo((Math.floor(l.x) * 31 + Math.floor(l.z)) | 0);
      fuoco.object.position.set(u, hc, v);
      object.add(fuoco.object);
      aggiorna.push((t) => fuoco.aggiorna(t));
      sorgenti.push({ x: u, y: hc + 0.8, z: v, colore: FUOCO_CAMPO.colore, intensita: FUOCO_CAMPO.intensita, distanza: FUOCO_CAMPO.distanza });
      kit.ostacolo({ cu: u, cv: v, au: 1, av: 0, hl: 0.75, hw: 0.75 });
      for (let k = 0; k < 3; k++) {
        const a = h(13 + k) * 0.6 + k * 2.094, q = [u + Math.cos(a) * 1.9, v + Math.sin(a) * 1.9];
        const g = new THREE.CylinderGeometry(0.2, 0.22, 1.5, 8); g.rotateZ(Math.PI / 2); g.rotateY(-a + Math.PI / 2);
        g.translate(...P(q[0], q[1], H(...q) + 0.16));
        kit.aggiungi('legno', g, { tinta: [1.2, 1.05, 0.85] });
      }
      // Tende in cerchio, l'apertura verso il fuoco: a capanna (prisma) o coniche col palo.
      const n = T.quante[0] + Math.floor(h(17) * (T.quante[1] - T.quante[0] + 1)), giro0 = h(19) * 6.283, tende = [];
      for (let k = 0; k < n; k++) {
        const a = giro0 + k / n * 6.283 + (h(23 + k) - 0.5) * 0.5, d = T.distanza[0] + h(29 + k) * (T.distanza[1] - T.distanza[0]);
        const q = [u + Math.cos(a) * d, v + Math.sin(a) * d], f = [-Math.cos(a), -Math.sin(a)], s = [-f[1], f[0]];
        const tinta = tele[Math.floor(h(37 + k) * tele.length)], conica = tipo === 'soldati' ? k % 2 === 0 : h(41 + k) < 0.35;
        const y0 = Math.min(H(q[0] + f[0], q[1] + f[1]), H(q[0] - f[0], q[1] - f[1]), H(q[0] + s[0], q[1] + s[1]), H(q[0] - s[0], q[1] - s[1])) - 0.05;
        if (conica) {
          const r0 = 1.5 + h(43 + k) * 0.3, alt = 2.5 + h(47 + k) * 0.4;
          const g = new THREE.ConeGeometry(r0, alt, 10, 1, true); g.translate(...P(q[0], q[1], y0 + alt / 2));
          kit.aggiungi('stoffa', g, { tinta });
          cilindro('legno', q[0], q[1], y0 + alt - 0.3, 0.04, 0.05, 0.75, 5);
          kit.ostacolo({ cu: q[0], cv: q[1], au: 1, av: 0, hl: r0 * 0.8, hw: r0 * 0.8 });
        } else {
          const L = 2.4 + h(43 + k) * 0.8, W = 2.0 + h(47 + k) * 0.5, alt = 1.6 + h(53 + k) * 0.3;
          const pt = (i, j, y) => P(q[0] + s[0] * i + f[0] * j, q[1] + s[1] * i + f[1] * j, y);
          // Colmo lungo f (f va verso il fuoco): chiusa dietro (−L/2), l'apertura triangolare (+L/2) guarda il fuoco.
          const A = pt(-W / 2, -L / 2, y0), B = pt(W / 2, -L / 2, y0), Cc = pt(W / 2, L / 2, y0), D = pt(-W / 2, L / 2, y0);
          const R1 = pt(0, -L / 2 - 0.1, y0 + alt), R2 = pt(0, L / 2 + 0.1, y0 + alt);
          const g = solido([[A, R1, R2], [A, R2, D], [B, Cc, R2], [B, R2, R1], [A, B, R1]], P(q[0], q[1], y0 + alt * 0.35));
          kit.aggiungi('stoffa', g, { tinta });
          for (const j of [-1, 1]) {                        // pali del colmo
            const pp = [q[0] + f[0] * j * (L / 2 + 0.1), q[1] + f[1] * j * (L / 2 + 0.1)];
            cilindro('legno', pp[0], pp[1], y0, 0.035, 0.04, alt + 0.25, 5);
          }
          kit.ostacolo({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: W / 2, hw: L / 2 });
        }
        tende.push({ q, f, s, a });
      }
      // Bagagli fra una tenda e l'altra: casse, botti, sacchi, la legna.
      const fra = (k) => { const A = tende[k], B = tende[(k + 1) % tende.length]; const a = (A.a + B.a) / 2 + (B.a < A.a ? Math.PI : 0); return a; };
      for (let k = 0; k < tende.length; k++) {
        const a = fra(k), d = 4.8 + h(61 + k) * 1.4, q = [u + Math.cos(a) * d, v + Math.sin(a) * d], f = [-Math.cos(a), -Math.sin(a)], s = [-f[1], f[0]];
        const cosa = (k + Math.floor(h(67) * 4)) % 4;
        if (cosa === 0) kit.botte(q[0], q[1]);
        else if (cosa === 1) kit.catasta(q[0], q[1], f[0], f[1], 0.8);
        else {
          for (let i = 0; i < 2 + (cosa === 2 ? 1 : 0); i++) {     // casse (2) o sacchi (3)
            const qq = [q[0] + s[0] * (i - 0.8) * 0.75, q[1] + s[1] * (i - 0.8) * 0.75], y = H(...qq);
            if (cosa === 2) cilindro('stoffa', qq[0], qq[1], y - 0.05, 0.2, 0.25, 0.55, 8, { tinta: [0.6, 0.53, 0.4] });
            else prismaIn('legno', rett(qq, s, f, 0.32, 0.27), y - 0.05, y + 0.5, { tinta: [1.25, 1.1, 0.95] });
          }
          kit.ostacolo({ cu: q[0], cv: q[1], au: s[0], av: s[1], hl: 1.2, hw: 0.35, cima: H(...q) + 0.55 });
        }
      }
      // Segni di chi ci vive.
      const via = [u + Math.cos(giro0 + Math.PI / n) * 8.2, v + Math.sin(giro0 + Math.PI / n) * 8.2];   // fuori dal cerchio
      if (tipo === 'soldati') {                              // stendardo e rastrelliera di lance
        const y = H(...via), tinta = tele[0];
        cilindro('legno', via[0], via[1], y - 0.2, 0.05, 0.06, 4.6, 6);
        const fd = [Math.cos(giro0), Math.sin(giro0)], fs = [-fd[1], fd[0]];
        prismaIn('stoffa', rett([via[0] + fs[0] * 0.65, via[1] + fs[1] * 0.65], fs, fd, 0.6, 0.02), y + 2.9, y + 4.2, { tinta });
        const rq = [via[0] + fd[0] * 2, via[1] + fd[1] * 2], yr = H(...rq);
        prismaIn('legno', rett(rq, fs, fd, 1.0, 0.06), yr + 1.0, yr + 1.1);
        for (const i of [-1, 1]) prismaIn('legno', rett([rq[0] + fs[0] * i * 0.95, rq[1] + fs[1] * i * 0.95], fs, fd, 0.05, 0.05), yr - 0.2, yr + 1.1);
        for (let i = 0; i < 5; i++) {
          const lq = [rq[0] + fs[0] * (-0.7 + i * 0.35), rq[1] + fs[1] * (-0.7 + i * 0.35)];
          cilindro('legno', lq[0], lq[1], yr - 0.05, 0.025, 0.025, 2.8, 5, { tinta: [1.3, 1.15, 0.95] });
          cilindro('legno', lq[0], lq[1], yr + 2.75, 0.0, 0.05, 0.3, 5, { tinta: [0.35, 0.35, 0.38] });
        }
        kit.ostacolo({ cu: rq[0], cv: rq[1], au: fs[0], av: fs[1], hl: 1.05, hw: 0.25 });
      } else if (tipo === 'mercanti') {                     // carro senza buoi, con le stanghe a terra
        const fd = [Math.cos(giro0 + 0.4), Math.sin(giro0 + 0.4)], fs = [-fd[1], fd[0]], y = H(...via);
        prismaIn('legno', rett(via, fs, fd, 0.75, 1.5), y + 0.55, y + 0.7, { tinta: [1.2, 1.05, 0.9] });
        for (const i of [-1, 1]) prismaIn('legno', rett([via[0] + fs[0] * i * 0.72, via[1] + fs[1] * i * 0.72], fs, fd, 0.04, 1.5), y + 0.7, y + 1.05);
        for (const i of [-1, 1]) {
          const g = new THREE.CylinderGeometry(0.55, 0.55, 0.1, 12); g.rotateZ(Math.PI / 2);
          g.rotateY(Math.atan2(fd[0], fd[1]));
          g.translate(...P(via[0] + fs[0] * i * 0.88, via[1] + fs[1] * i * 0.88, y + 0.55));
          kit.aggiungi('legno', g, { tinta: [0.9, 0.8, 0.7] });
        }
        prismaIn('stoffa', rett([via[0] - fd[0] * 0.2, via[1] - fd[1] * 0.2], fs, fd, 0.6, 0.9), y + 0.7, y + 1.25, { tinta: [0.72, 0.62, 0.45] });   // carico sotto il telo
        kit.ostacolo({ cu: via[0], cv: via[1], au: fs[0], av: fs[1], hl: 1.0, hw: 1.6, cima: y + 1.25 });
      } else {                                              // briganti: il bottino ammucchiato
        const y = H(...via);
        for (let i = 0; i < 4; i++) {
          const q = [via[0] + Math.cos(i * 1.7) * 0.7, via[1] + Math.sin(i * 1.7) * 0.7];
          prismaIn('legno', rett(q, [Math.cos(i), Math.sin(i)], [-Math.sin(i), Math.cos(i)], 0.3, 0.25), y - 0.05, y + 0.45 + (i === 3 ? 0.5 : 0), { tinta: [1.0, 0.85, 0.7] });
        }
        kit.ostacolo({ cu: via[0], cv: via[1], au: 1, av: 0, hl: 1.1, hw: 1.1, cima: y + 0.95 });
      }
      // Persone attorno al fuoco, rivolte al fuoco.
      const nP = PASSI.persone[tipo][0] + Math.floor(h(83) * (PASSI.persone[tipo][1] - PASSI.persone[tipo][0] + 1));
      for (let k = 0; k < nP; k++) {
        const a = giro0 + 1.0 + k * (6.283 / nP) + (h(89 + k) - 0.5) * 0.4, d = 2.6 + h(97 + k) * 0.5;
        const x = u + Math.cos(a) * d, z = v + Math.sin(a) * d;
        persone.push({ ruolo: RUOLI_CAMPO[tipo], x, z, dir: Math.atan2(u - x, v - z), notturno: true });
      }
    }

    const r = yield* kit.chiudiAPezzi();
    for (const e of r.edifici) e.riga ??= RIGHE[e.tipo];
    for (const e of r.edifici) if (e.tipo === 'ospizio') e.sito = gruppo.find((l) => l.tipo === 'ospizio' && Math.hypot(l.x - cx - e.porta.u, l.z - cz - e.porta.v) < 40) ?? null;
    object.add(r.object);
    solidi.push(...r.solidi); scatole.push(...r.scatole); edifici.push(...r.edifici); sorgenti.push(...(r.sorgenti ?? []));
    if (r.aggiornaLuci) aggiorna.push(r.aggiornaLuci);
    misure.chiamate += r.misure.chiamate; misure.triangoli += r.misure.triangoli;
  }
  return { tipo: 'passi', luogo: null, object, solidi, spingiFuori: spintaDaScatole(scatole, 0, 0, Infinity), quotaSuolo: () => null,
    dentro: () => false, aggiornaLuci: (...a) => { for (const f of aggiorna) f(...a); }, sorgenti, misure, edifici, persone };
}
