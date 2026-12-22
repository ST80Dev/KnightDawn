// Knight Dawn — vegetazione e oggetti sparsi: posizionamento (milestone in parallelo a M7, passo 1).
// Modulo ES senza Three.js né DOM: gira anche in un Web Worker o in Node. Le mesh stanno in js/3d/vegetazione3d.js.
//
// Due parti:
// 1. `coperturaMondo`: quanto bosco, radura, macchia, roccia, ghiaione e neve c'è in un punto del mondo. È la stessa
//    funzione da cui `coloreMondo` (js/3d/terrain.js) ricava il colore del terreno: alberi e colore dicono la stessa cosa.
// 2. `posizionaVegetazione`: gli oggetti di un blocco. Per ogni tipo una griglia del MONDO a passo proprio; per ogni
//    cella un hash su interi decide se c'è un oggetto, un altro lo sposta dentro la cella, altri ne danno scala,
//    rotazione e variante. Le densità si leggono dai vertici della griglia del blocco, che sta su punti fissi del mondo
//    (centroBlocco in scena.js): due blocchi vicini danno gli stessi oggetti nella zona comune (tranne nei ~30 m dal
//    bordo, dove la pendenza «di zona» del colore non vede oltre il blocco). La quota a cui si posa un oggetto è quella
//    dei triangoli disegnati del blocco (come terrain.getHeight), non quotaFinale: la superficie visibile è la mesh.

import { BIOMA, CLIMA, limiteNevi } from './carta.js';
import { fbm, derivaSeme, smoothstep, hash2, mulberry32 } from './rumore.js';
import { specchio, distanzaPiano, livelloLago, quotaFinale, tracciatiFiumi, pesoLanda, distanzaAcqua, quotaCarta, quotaMaglia } from './scena.js';
import { distanzaStrada } from './strade.js';
import { raggioSito } from './siti.js';
import * as SCENA_ACQUE from './scena.js';   // pesoPalude: paludi fini della Scena (sessione ACQUE), se ci sono

/**
 * Vero se il punto (quota h) non è sott'acqua di un lago. `livelloLago` vale in tutta la fascia attorno al lago, non
 * solo sull'acqua: contarla come lago lasciava senza alberi, campi e case di campagna anche rive alte decine di metri
 * sopra il pelo (lo stesso difetto che lasciava i villaggi senza case, villaggio3d.js). Come per il mare, si resta
 * `SOPRA_LAGO` m sopra l'acqua: una striscia di riva nuda, non alberi coi piedi in acqua.
 */
const SOPRA_LAGO = 0.5;
function fuoriLago(carta, x, z, h) {
  return !(livelloLago(carta, x, z) > h - SOPRA_LAGO);
}


// ─── 1. Copertura del terreno (condivisa con il colore) ───────────────────

/** Parametri della copertura: sono quelli del colore del terreno (in terrain.js anche come COLORI_MONDO). */
export const COPERTURA = {
  // Confini tra biomi: ondeggiano di ±350 m (4 ottave: frastagliati fino a ~200 m) e sono netti, non sfumati su
  // tutto il km della cella [richiesto dall'utente: i colori devono dire il terreno, non sfumarsi]. I pesi
  // bilineari delle 4 celle si accentuano con la potenza `nitidezza` (8: passaggio largo ~140 m). Il clima
  // (temperatura, umidità) resta continuo. Lontano la griglia degli anelli ammorbidisce da sola.
  bordo: { spostamento: 350, lunghezza: 1600, ottave: 4, nitidezza: 8 },
  // Roccia per pendenza (gradi, su `scalaPendenza`). Richiesta dell'utente (18/12/2026): sotto i ~2000 m i pendii ripidi
  // ma non a strapiombo restano verdi, con alberi e arbusti; roccia piena solo sulle pareti quasi verticali e in alta quota,
  // con un passaggio graduale. `roccia`/`rocciaBosco`: sotto il limite degli alberi (prima 35–41 e 41–47); `rocciaMonte`:
  // nei biomi di roccia e montagna della Carta sotto il limite (prima 21–27 a ogni quota); `rocciaAlta`: in alta quota,
  // raggiunta sopra il limite degli alberi lungo `quotaAlta` (°C attorno a CLIMA.bosco: dalle Dolomiti, ~1800 → ~2400 m).
  roccia: [45, 53],                              // 19/12/2026, «ancora più giù»: prima 42–50, 46–54, 37–45
  rocciaBosco: [48, 56],
  rocciaMonte: [41, 49],
  rocciaAlta: [21, 27],
  quotaAlta: [-0.5, -3.5],                       // prima +1…−3 (Dolomiti ~1800 → ~2400 m; ora ~2000 → ~2460)
  // Limite del bosco (°C attorno a CLIMA.bosco): pieno sopra [1], niente sotto [0]; alpeggi nella stessa fascia. Prima
  // −0,5…2 (alpeggi +1…−1): nelle Dolomiti il bosco si diradava già dai ~1600 m (utente, 19/12/2026: «troppo spoglio»).
  limiteBosco: [-2, 0.5],
  affioramenti: { lunghezza: 90, soglia: [0.27, 0.35], pendenza: [15, 26] },   // chiazze di roccia sui pendii medi
  ghiaioni: { sotto: [3, 6], quanto: 0.25 },      // °C sotto il limite degli alberi: detriti anche sui pendii dolci
  scalaPendenza: 62.5,                            // m: pendenza per il colore su questa scala (come l'orizzonte vicino)
  toni: { lunghezza: 140 },                       // roccia chiara e scura
  neve: { fascia: 30, ondeggia: 90, lunghezza: 500, pendenza: [30, 42] },   // m, gradi
  variazione: { lunghezza: 180, ampiezza: 0.08 },
  tono: { lunghezza: 700, ampiezza: 0.45 },        // macchie ampie più verdi o più secche
  macchia: [14, 28, 0.35],                          // gradi, quanto: sui pendii cespugli più scuri
  // Mosaico di boschi e prati (riferimento dell'utente: la piana del Serrano; rivisto con l'utente il 01/12/2026:
  // paesaggi distinti per zona, non lo stesso mosaico ovunque). Tendenza della Carta: `foresta` nel bioma foresta;
  // fuori `prati` (secco → umido, su `umidita`) più `versante` sui pendii di collina (pendenza della Carta liscia su
  // ±`passoVersante` m: `pendenza`, `troppo` in gradi; `umidVersante`: non dove è secco). `zone`: la tendenza più un
  // rumore ampio (`lunghezza` m, `ottave`, ±`ampiezza`) decide la zona, con un passaggio stretto (±`passaggio` attorno
  // a `soglia`): piana aperta (quota `aperto`: qualche boschetto) o bosco grande (quota `chiuso`: poche radure).
  // Il mondo è diviso in celle irregolari (`celle`: Voronoi su una griglia di `passo` m, punti scostati di ±`scosta`
  // passi, piegate di `piega[0]` m da un rumore su `piega[1]` m), ognuna tutta bosco o tutta prato secondo la quota nel
  // suo centro: bosco dove il rumore locale (`lunghezza` m, `ottave`, `guadagno`; deformato di `deforma[0]` m su
  // `deforma[1]` m; soglie in SOGLIE_MOSAICO) supera la soglia della quota. È largo: le celle vicine si uniscono in
  // macchie di 0,5–2 km, e nelle zone estreme passano solo i suoi picchi (pochi boschetti grandi nella piana, poche
  // radure ampie nel bosco: richiesta dell'utente, «allargate e diminuite di numero, non di proporzione»). Bordo: ±`netto` m attorno al confine tra le celle; `margine`: fascia
  // esterna (m) dei cespugli di mantello. Oltre `medio` m per campione (anelli lontani, Carta) si usa la quota: un
  // mosaico campionato più largo delle celle è sale e pepe. Misure: docs/ESPLORAZIONE_3D.md, «Mosaico di boschi e prati».
  mosaico: { foresta: 0.86, prati: [0.12, 0.42], umidita: [0.35, 0.7], versante: 0.45, pendenza: [8, 18], troppo: [34, 40],
    umidVersante: [0.3, 0.45], passoVersante: 200,
    zone: { lunghezza: 12000, ottave: 2, ampiezza: 1.1, soglia: 0.47, passaggio: 0.08, aperto: 0.08, chiuso: 0.9 },
    lunghezza: 2200, ottave: 2, guadagno: 0.4, deforma: [500, 1200], celle: { passo: 300, scosta: 0.4, piega: [70, 700] },
    // Bordo sfumato e frastagliato (utente, 22/12/2026: «i cambi di terreno non dovrebbero essere così netti sia nella
    // gradazione che nelle linee»; prima netto 8, margine 22, nessun frastaglio): il confine è spostato di ±`frastaglia[0]`
    // m da un rumore su `frastaglia[1]` m (a 2 ottave), e colore e alberi passano dal bosco al prato su 2 × `netto` m.
    netto: 26, margine: 46, frastaglia: [28, 110], medio: 150 },
  // Radure attorno ai siti nel bosco (deciso con la cardine: i siti restano dove sono, la vegetazione apre il bosco):
  // raggio `base` m + `perRaggio` volte il raggio del sito (raggioSito: capanna ~95 m, villaggio ~270 m), bordo
  // irregolare (±`ondeggia` del raggio, rumore su `lunghezza` m) e sfumato su `sfuma` del raggio.
  // Posti naturali singolari (`naturali`, m per variante; 0 = nessuna radura): il bosco arriva alla forma, i suoi tronchi li
  // toglie liberaVegetazione (naturali3d.js, `liberi`). Prima avevano la radura dei siti, 90–105 m: il posto si vedeva
  // da lontano (utente via cardine, 19/12/2026). La radura naturale tiene una radura sua, poco oltre il cerchio di alberi.
  // Forma irregolare (utente via cardine, 21/12/2026: «troppe radure a cerchio, falle irregolari»; prima base 60,
  // perRaggio 2,5, ondeggia 0,25 su 120 m, sfuma 0,15: cerchi quasi perfetti, scarto del raggio 6–11 %): raggio per
  // sito fra `raggio[0]` e `raggio[1]` volte quello di base; allungata fino a `allunga` (lungo la strada se il sito ne ha
  // una, se no in una direzione a caso); bordo mosso di ±`ondeggia` del raggio da un rumore su `lunghezza` volte il
  // raggio (lobi e insenature) più un rumore fine su `fine` m; sfumata sul `sfuma` esterno (alberi più radi, non un taglio).
  radureSiti: { base: 30, perRaggio: 3, raggio: [0.85, 1.25], allunga: [1.1, 1.9], ondeggia: 0.55, lunghezza: 0.8,
    fine: [30, 0.12], sfuma: 0.45, naturali: { radura: 12 } },
  // Prati secchi e umidi: «umidità del suolo» = umidità del clima + rumore (`rumore`: ampiezza, m) − dossi (quota sopra
  // la Carta liscia, su `scalaDosso` m) − pendenza (`pendenza`: gradi) + vicinanza all'acqua (`acqua`: m pieno, m
  // spento). Sotto `soglia` il prato è giallo (paglia), con bordo ±`netto`. `soglia` tara la quota dei prati gialli
  // (~30 % dei prati nelle zone temperate umide; decisione dell'utente in attesa: costante da tarare).
  prati: { soglia: 0.42, netto: 0.03, rumore: [0.45, 300], dosso: 0.12, scalaDosso: 8, pendenzaSecca: [6, 22, 0.1],
    acqua: [150, 600, 0.25], quanto: 0.85 },
};

/** Soglie del rumore del mosaico per quota di bosco 0, 0,05 … 1 (misurate in Node su 600 000 punti, 4 semi). */
const SOGLIE_MOSAICO = [0.961, 0.441, 0.349, 0.284, 0.232, 0.188, 0.147, 0.109, 0.073, 0.037, 0.001, -0.035, -0.072, -0.108,
  -0.147, -0.187, -0.232, -0.284, -0.349, -0.44, -0.985];
const _celle = { x1: 0, z1: 0, x2: 0, z2: 0, i1: 0, j1: 0, i2: 0, j2: 0, bordo: 0 };
/** I rumori del mosaico (COPERTURA.mosaico): `zona` (ampio, centrato su 0), `locale` (le macchie) e `celle`. */
export function rumoriMosaico(seme) {
  const M = COPERTURA.mosaico;
  const sM = derivaSeme(seme, 306), sW1 = derivaSeme(seme, 307), sW2 = derivaSeme(seme, 308), sZ = derivaSeme(seme, 309);
  const sC0 = derivaSeme(seme, 311), sC1 = derivaSeme(seme, 312), sC2 = derivaSeme(seme, 313);
  return {
    zona: (x, z) => fbm(x, z, sZ, M.zone.lunghezza, M.zone.ottave),
    locale: (x, z) => {
      const wx = M.deforma[0] * fbm(x, z, sW1, M.deforma[1], 2), wz = M.deforma[0] * fbm(x, z, sW2, M.deforma[1], 2);
      return fbm(x + wx, z + wz, sM, M.lunghezza, M.ottave, M.guadagno);
    },
    // Le due celle più vicine al punto (piegato): indici, centri (x1, z1), (x2, z2) e distanza dal loro confine (m, > 0).
    celle: (x, z) => {
      const C = M.celle, P = C.passo;
      const px = x + C.piega[0] * fbm(x, z, sC1, C.piega[1], 2), pz = z + C.piega[0] * fbm(x, z, sC2, C.piega[1], 2);
      const i0 = Math.floor(px / P), j0 = Math.floor(pz / P);
      let d1 = Infinity, d2 = Infinity, x1 = 0, z1 = 0, x2 = 0, z2 = 0, i1 = 0, j1 = 0, i2 = 0, j2 = 0;
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        for (let i = i0 - 1; i <= i0 + 1; i++) {
          const h = hash2(i, j, sC0);
          const cx = (i + 0.5 + C.scosta * (2 * (h & 0xffff) / 0xffff - 1)) * P;
          const cz = (j + 0.5 + C.scosta * (2 * (h >>> 16) / 0xffff - 1)) * P;
          const d = (cx - px) * (cx - px) + (cz - pz) * (cz - pz);
          if (d < d1) { d2 = d1; x2 = x1; z2 = z1; i2 = i1; j2 = j1; d1 = d; x1 = cx; z1 = cz; i1 = i; j1 = j; }
          else if (d < d2) { d2 = d; x2 = cx; z2 = cz; i2 = i; j2 = j; }
        }
      }
      const out = _celle;
      out.x1 = x1; out.z1 = z1; out.x2 = x2; out.z2 = z2; out.i1 = i1; out.j1 = j1; out.i2 = i2; out.j2 = j2;
      out.bordo = (d2 - d1) / (2 * Math.hypot(x2 - x1, z2 - z1));
      return out;
    },
  };
}
function sogliaMosaico(q) {
  const u = Math.min(20, Math.max(0, q * 20)), i = Math.min(19, Math.floor(u)), t = u - i;
  return SOGLIE_MOSAICO[i] + (SOGLIE_MOSAICO[i + 1] - SOGLIE_MOSAICO[i]) * t;
}

const _palude = { peso: 0, livello: 0 };
const STAGIONI = ['primavera', 'estate', 'autunno', 'inverno'];

/** Esito vuoto di una copertura (da riusare: niente allocazioni per punto). */
export function nuovaCopertura() {
  return {
    bi: new Uint8Array(4), w: new Float64Array(4),   // biomi delle 4 celle vicine e pesi (bilineare)
    t0: 0, T: 0, umidita: 0, bosco: 0, neveFissa: 0, monte: 0,
    radura: 0, alpeggio: 0, tono: 0, macchia: 0, alto: 0, chiazze: 0, roccia: 0, ghiaia: 0, tonoRoccia: 0,
    selva: 0, quotaSelva: 0, margine: 0, giallo: 0, sabbia: 0, palude: 0,   // mosaico, prati secchi, biomi
    variazione: 1, neve: 0,
  };
}

/**
 * Copertura del mondo generato in un punto (x, z in metri, quota h, pendenza «di zona» in gradi).
 * Le formule e l'ordine delle operazioni sono quelli che coloreMondo usava per il colore: il colore non cambia.
 * @returns {(out: object, x: number, z: number, h: number, pendenza: number) => object}
 */
export function coperturaMondo(carta, stagione = 0) {
  const K = COPERTURA, { cols, rows, cella, bioma, temperaturaMare, umidita } = carta;
  const nomeStagione = STAGIONI[stagione] ?? 'primavera';
  const s1 = derivaSeme(carta.seme, 301), s2 = derivaSeme(carta.seme, 302), s3 = derivaSeme(carta.seme, 303);
  const s5 = derivaSeme(carta.seme, 305);
  const mosaico = rumoriMosaico(carta.seme), sP = derivaSeme(carta.seme, 310), sFr = derivaSeme(carta.seme, 316);
  const nitidi = new Float64Array(4);
  // Quota di bosco voluta (0–1) nel punto, solo da dati lisci della Carta (bilineari, senza i confini spostati del
  // colore né il rilievo fine): la stessa in tutta una cella del mosaico, valutata nel suo centro.
  const M = K.mosaico, _pal = { peso: 0, livello: 0 };
  const paludiFini = !!(carta.paludi?.length && SCENA_ACQUE.pesoPalude);
  function quotaMosaico(x, z) {
    const u = x / cella - 0.5, v = z / cella - 0.5, i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
    let bosco = 0, sabbia = 0, palude = 0, neve = 0, t0 = 0, umid = 0;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const k = specchio(j0 + b, rows) * cols + specchio(i0 + a, cols), w = (a ? fu : 1 - fu) * (b ? fv : 1 - fv);
      let bi = bioma ? bioma[k] : BIOMA.PIANURA;
      if (bi === BIOMA.PALUDE && paludiFini) bi = BIOMA.PIANURA;     // la palude la dice pesoPalude, non la cella
      if (bi === BIOMA.FORESTA) bosco += w; else if (bi === BIOMA.SABBIA) sabbia += w;
      else if (bi === BIOMA.PALUDE) palude += w; else if (bi === BIOMA.NEVE || bi === BIOMA.GHIACCIO) neve += w;
      t0 += (temperaturaMare ? temperaturaMare[k] : 10) * w; umid += (umidita ? umidita[k] : 0.5) * w;
    }
    if (carta.paludi && SCENA_ACQUE.pesoPalude) palude = Math.max(palude, SCENA_ACQUE.pesoPalude(carta, x, z, _pal).peso);
    const hC = quotaCarta(carta, x, z), T = t0 - CLIMA.gradiente * Math.max(0, hC);
    const resta = (1 - sabbia) * (1 - palude) * (1 - neve) * smoothstep(CLIMA.bosco + K.limiteBosco[0], CLIMA.bosco + K.limiteBosco[1], T);   // prima −1…+1
    if (resta <= 0) return 0;
    // Versanti: pendenza della Carta liscia su ±`passoVersante` m.
    const dV = M.passoVersante, gx = quotaCarta(carta, x + dV, z) - quotaCarta(carta, x - dV, z);
    const gz = quotaCarta(carta, x, z + dV) - quotaCarta(carta, x, z - dV);
    const pendV = Math.atan(Math.hypot(gx, gz) / (2 * dV)) * 57.29578;
    let versante = smoothstep(M.pendenza[0], M.pendenza[1], pendV) * (1 - smoothstep(M.troppo[0], M.troppo[1], pendV));
    if (versante > 0) versante *= smoothstep(M.umidVersante[0], M.umidVersante[1], umid);
    const fuori = M.prati[0] + (M.prati[1] - M.prati[0]) * smoothstep(M.umidita[0], M.umidita[1], umid);
    const q = Math.min(1, bosco * M.foresta + (1 - bosco) * Math.min(1, fuori + M.versante * versante));
    // Paesaggi per zona (richiesta dell'utente): la tendenza della Carta più un rumore su 3–10 km decide se la zona è
    // una piana aperta (quota `aperto`: qualche boschetto) o un bosco grande (quota `chiuso`: poche radure); le zone di
    // mezzo restano strette, sui passaggi.
    const Z = M.zone, b = q + Z.ampiezza * mosaico.zona(x, z);
    return resta * (Z.aperto + (Z.chiuso - Z.aperto) * smoothstep(Z.soglia - Z.passaggio, Z.soglia + Z.passaggio, b));
  }
  // Siti della Carta su una griglia di 1 km, per le radure attorno ai siti nel bosco.
  const RS = K.radureSiti, sRS = derivaSeme(carta.seme, 315), sitiGriglia = new Map();
  let raggioMax = 0;
  for (const st of carta.siti ?? []) {
    const R0 = st.tipo === 'naturale' ? RS.naturali[st.variante] ?? 0 : RS.base + RS.perRaggio * raggioSito(st);
    if (!(R0 > 0)) continue;
    const ix = Math.round(st.x), iz = Math.round(st.z), u = (k) => hash2(ix, iz, sRS + k) / 4294967296;
    const R = R0 * (RS.raggio[0] + (RS.raggio[1] - RS.raggio[0]) * u(1));
    const e = RS.allunga[0] + (RS.allunga[1] - RS.allunga[0]) * u(2);
    const ang = st.verso != null ? st.verso + Math.PI / 2 : u(3) * Math.PI;   // `verso`: verso la strada
    const sx = Math.sqrt(e), ca = Math.cos(ang), sa = Math.sin(ang);
    const fuori = R * sx * (1 + RS.ondeggia + RS.fine[1]);
    raggioMax = Math.max(raggioMax, fuori);
    const k = Math.floor(st.x / 1000) * 4096 + Math.floor(st.z / 1000);
    if (!sitiGriglia.has(k)) sitiGriglia.set(k, []);
    sitiGriglia.get(k).push({ x: st.x, z: st.z, R, ca, sa, sx, fuori, sem: (sRS + Math.imul(ix, 7919) + iz) | 0 });
  }
  function raduraSiti(x, z) {
    if (!sitiGriglia.size) return 0;
    let v = 0;
    const i0 = Math.floor((x - raggioMax) / 1000), i1 = Math.floor((x + raggioMax) / 1000);
    const j0 = Math.floor((z - raggioMax) / 1000), j1 = Math.floor((z + raggioMax) / 1000);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const L = sitiGriglia.get(i * 4096 + j);
      if (!L) continue;
      for (const st of L) {
        const dx = x - st.x, dz = z - st.z;
        if (dx * dx + dz * dz > st.fuori * st.fuori) continue;
        // Distanza in un'ellisse (stessa area del cerchio), bordo mosso da lobi ampi e da un rumore fine.
        const a = (dx * st.ca + dz * st.sa) / st.sx, b = (dz * st.ca - dx * st.sa) * st.sx;
        const d = Math.hypot(a, b);
        const dd = d - st.R * (RS.ondeggia * fbm(x, z, st.sem, st.R * RS.lunghezza, 2) + RS.fine[1] * fbm(x, z, st.sem ^ 0x5f3, RS.fine[0], 2));
        v = Math.max(v, 1 - smoothstep(st.R * (1 - RS.sfuma), st.R, dd));
      }
    }
    return v;
  }
  // Stato delle celle (true = bosco), ricordato: ogni cella è letta da migliaia di punti.
  const stati = new Map();
  function statoCella(i, j, cx, cz) {
    const chiave = i * 1048576 + j;
    let s = stati.get(chiave);
    if (s === undefined) {
      if (stati.size > 50000) stati.clear();
      // Bosco dove il rumore locale (largo: macchie di 0,5–2 km) supera la soglia della quota: nelle zone estreme
      // solo i suoi picchi, cioè pochi boschetti grandi nella piana e poche radure ampie nel bosco.
      s = mosaico.locale(cx, cz) > sogliaMosaico(quotaMosaico(cx, cz));
      stati.set(chiave, s);
    }
    return s;
  }
  const quotaNeve = carta.reale?.neve ?? null;
  // `scala`: metri per campione di chi chiede (0 = punto: blocco, bosco lontano). Oltre MOSAICO.medio, quote medie.
  return (out, x, z, h, pendenza, scala = 0) => {
    // Confini irregolari: si legge la Carta in un punto spostato da un rumore.
    const bx = x + K.bordo.spostamento * fbm(x, z, s1, K.bordo.lunghezza, K.bordo.ottave);
    const bz = z + K.bordo.spostamento * fbm(x, z, s2, K.bordo.lunghezza, K.bordo.ottave);
    const u = bx / cella - 0.5, v = bz / cella - 0.5;
    const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
    let t0 = 0, bosco = 0, neveFissa = 0, monte = 0, umid = 0, n = 0, sabbia = 0, palude = 0;
    for (let b = 0; b < 2; b++) {
      const j = specchio(j0 + b, rows);
      for (let a = 0; a < 2; a++) {
        const i = specchio(i0 + a, cols), k = j * cols + i;
        const w = (a ? fu : 1 - fu) * (b ? fv : 1 - fv);
        const bk = bioma ? bioma[k] : BIOMA.PIANURA;
        // Con le paludi fini (carta.paludi) la cella PALUDE della Carta (1 km) vale come pianura: forma e colore della
        // palude li dà pesoPalude, con il suo margine irregolare (segnalazione dell'utente: bordo dritto palude/prato).
        out.bi[n] = bk === BIOMA.PALUDE && paludiFini ? BIOMA.PIANURA : bk; out.w[n] = w; n++;
        t0 += (temperaturaMare ? temperaturaMare[k] : 10) * w;
        umid += (umidita ? umidita[k] : 0.5) * w;
      }
    }
    // Confini netti: peso di ciascun bioma (somma delle celle uguali) alla potenza `nitidezza`, poi normalizzato.
    // Le celle dello stesso bioma si spartiscono il suo peso in proporzione al bilineare.
    let somma = 0;
    for (let a = 0; a < 4; a++) {
      let wb = 0;
      for (let b = 0; b < 4; b++) if (out.bi[b] === out.bi[a]) wb += out.w[b];
      nitidi[a] = wb > 0 ? Math.pow(wb, K.bordo.nitidezza - 1) * out.w[a] : 0;
      somma += nitidi[a];
    }
    for (let a = 0; a < 4; a++) {
      const w = (out.w[a] = nitidi[a] / somma), bi = out.bi[a];
      if (bi === BIOMA.FORESTA) bosco += w;
      if (bi === BIOMA.NEVE || bi === BIOMA.GHIACCIO) neveFissa += w;
      if (bi === BIOMA.ROCCIA) monte += w; else if (bi === BIOMA.MONTAGNA) monte += 0.5 * w;
      if (bi === BIOMA.SABBIA) sabbia += w; else if (bi === BIOMA.PALUDE) palude += w;
    }
    const T = t0 - CLIMA.gradiente * h;
    // Regione con la quota della neve perenne (Dolomiti, js/mondo/reale.js): sulla quota del punto, non sulla cella di
    // 1 km (in montagna una cella va dal fondovalle alla cima), con lo stesso bordo ondeggiante della neve di stagione.
    if (quotaNeve != null) neveFissa = smoothstep(quotaNeve - K.neve.fascia, quotaNeve + K.neve.fascia,
      h + K.neve.ondeggia * fbm(x, z, s5 ^ 0x3d1, K.neve.lunghezza, 2));
    out.t0 = t0; out.T = T; out.umidita = umid; out.bosco = bosco; out.neveFissa = neveFissa; out.monte = monte;
    // Paludi fini della Scena (carta.paludi, punto per punto; pesoPalude arriva con le paludi della sessione ACQUE):
    // contano come il bioma palude, niente mosaico di bosco.
    if (carta.paludi && SCENA_ACQUE.pesoPalude) palude = Math.max(palude, SCENA_ACQUE.pesoPalude(carta, x, z, _palude).peso);
    out.sabbia = sabbia; out.palude = palude;
    // Sopra il limite degli alberi il bosco della Carta lascia il posto agli alpeggi.
    out.alpeggio = bosco > 0 && T < CLIMA.bosco + K.limiteBosco[1] ? smoothstep(CLIMA.bosco + K.limiteBosco[1], CLIMA.bosco + K.limiteBosco[0], T) : 0;
    // Mosaico di boschi e prati: quota voluta (liscia), poi macchie nette dove il rumore supera la soglia.
    // Mosaico: stato delle celle (bosco o prato, dalla quota nei loro centri: una cella è tutta dell'uno o dell'altro),
    // poi i confini. Oltre `medio` m per campione, la quota media del punto.
    const M = K.mosaico;
    if (scala > M.medio) {
      const qz = quotaMosaico(x, z);
      out.selva = out.quotaSelva = qz <= 0.002 ? 0 : qz; out.margine = 0;
    } else {
      const c = mosaico.celle(x, z);
      const s1 = statoCella(c.i1, c.j1, c.x1, c.z1), s2 = statoCella(c.i2, c.j2, c.x2, c.z2);
      if (s1 === s2) { out.selva = s1 ? 1 : 0; out.margine = 0; }
      else {
        const bordo = c.bordo + M.frastaglia[0] * fbm(x, z, sFr, M.frastaglia[1], 2);
        const t = smoothstep(-M.netto, M.netto, bordo);        // bordo: m dal confine verso l'interno della cella 1
        out.selva = s1 ? 0.5 + 0.5 * t : 0.5 - 0.5 * t;
        out.margine = s1 ? 0 : 1 - smoothstep(M.netto, M.margine, bordo);
      }
      // Sabbia, palude e neve perenne del punto: niente bosco (i loro confini sono quelli del colore).
      out.selva *= (1 - sabbia) * (1 - palude) * (1 - neveFissa);
      // Radura attorno ai siti (capanne, ovili, villaggi…) che cadono nel bosco.
      if (out.selva > 0) {
        const r = raduraSiti(x, z);
        if (r > 0) { out.margine = Math.max(out.margine, r * out.selva * (1 - r)); out.selva *= 1 - r; }
      }
      out.quotaSelva = out.selva;
    }
    out.radura = 1 - out.selva;
    // Prati secchi (gialli) e umidi: umidità del suolo dal clima, dai dossi, dalla pendenza e dall'acqua vicina.
    {
      const Pr = K.prati, dA = carta.acquaVicina ? distanzaAcqua(carta, x, z, true) : Infinity;
      const dosso = Math.max(-1, Math.min(1, (h - quotaCarta(carta, x, z)) / Pr.scalaDosso));
      const u0 = umid - Pr.dosso * dosso - Pr.pendenzaSecca[2] * smoothstep(Pr.pendenzaSecca[0], Pr.pendenzaSecca[1], pendenza)
        + Pr.acqua[2] * (1 - smoothstep(Pr.acqua[0], Pr.acqua[1], dA));
      if (scala > M.medio) {
        const sg = 1.4 * Pr.rumore[0] * 0.226;                // ~ deviazione del rumore (fbm a 3 ottave: 0,226)
        out.giallo = smoothstep(Pr.soglia + sg, Pr.soglia - sg, u0);
      } else {
        const u = u0 + Pr.rumore[0] * fbm(x, z, sP, Pr.rumore[1], 3);
        out.giallo = smoothstep(Pr.soglia + Pr.netto, Pr.soglia - Pr.netto, u);
      }
    }
    // Toni ampi (più verde o più secco) e macchia sui pendii.
    out.tono = K.tono.ampiezza * fbm(x, z, s3 ^ 0x5bd1, K.tono.lunghezza, 2);
    out.macchia = smoothstep(K.macchia[0], K.macchia[1], pendenza);
    // Roccia: pareti e pendii ripidi (nel bosco un po' più tardi); sopra il limite degli alberi e nei biomi di
    // montagna già dai pendii medi, con affioramenti a chiazze e, più in alto, ghiaioni anche sul dolce.
    // Sotto il limite degli alberi i biomi di montagna anticipano un po' la roccia (`rocciaMonte`); l'alta quota la porta
    // ai pendii medi (`rocciaAlta`), qualunque sia il bioma.
    const alto = smoothstep(CLIMA.bosco + K.quotaAlta[0], CLIMA.bosco + K.quotaAlta[1], T);
    const Rb = bosco > 0.5 ? K.rocciaBosco : K.roccia, RM = K.rocciaMonte, m = Math.min(1, monte);
    const b0 = Rb[0] + (RM[0] - Rb[0]) * m, b1 = Rb[1] + (RM[1] - Rb[1]) * m;
    const r0 = b0 + (K.rocciaAlta[0] - b0) * alto, r1 = b1 + (K.rocciaAlta[1] - b1) * alto;
    let roccia = smoothstep(r0, r1, pendenza);
    const A = K.affioramenti;
    const chiazze = smoothstep(A.soglia[0], A.soglia[1], fbm(x, z, s1 ^ 0x2c1b, A.lunghezza, 3))
      * smoothstep(A.pendenza[0], A.pendenza[1], pendenza) * (0.35 + 0.65 * alto);
    roccia = Math.max(roccia, chiazze);
    out.alto = alto; out.chiazze = chiazze; out.roccia = roccia;
    out.ghiaia = K.ghiaioni.quanto * smoothstep(CLIMA.bosco - K.ghiaioni.sotto[0], CLIMA.bosco - K.ghiaioni.sotto[1], T);
    out.tonoRoccia = roccia > 0 ? 0.5 + 0.5 * fbm(x, z, s2 ^ 0x77e1, K.toni.lunghezza, 2) : 0;
    // Variazione lenta di luminosità (niente distese piatte, niente chiazze a triangoli).
    out.variazione = 1 + K.variazione.ampiezza * fbm(x, z, s3, K.variazione.lunghezza, 2);
    // Neve: sopra il limite della stagione (ondeggiante), non sui pendii più ripidi; sempre sulla neve perenne.
    const limite = limiteNevi(t0, nomeStagione) + K.neve.ondeggia * fbm(x, z, s5, K.neve.lunghezza, 2);
    const neve = smoothstep(limite - K.neve.fascia, limite + K.neve.fascia, h);
    out.neve = Math.max(neve, neveFissa) * (1 - smoothstep(K.neve.pendenza[0], K.neve.pendenza[1], pendenza));
    return out;
  };
}

/**
 * Copertura della scena di prova di Tavullia (niente Carta né biomi): profilo fisso di collina temperata, con il
 * bosco e la roccia dove il colore di Tavullia li dipinge (pendenze 13–24° e 30–40°, terrain.js).
 */
export function coperturaTavullia() {
  return (out, x, z, h, pendenza) => {
    out.bi.fill(BIOMA.COLLINA); out.w.fill(0.25);
    out.t0 = 13; out.T = 13 - CLIMA.gradiente * h; out.umidita = 0.55;
    out.bosco = smoothstep(13, 24, pendenza); out.neveFissa = 0; out.monte = 0;
    out.radura = 0; out.alpeggio = 0; out.tono = 0;
    out.selva = out.quotaSelva = out.bosco; out.margine = 0; out.giallo = 0; out.sabbia = 0; out.palude = 0;
    out.macchia = smoothstep(9, 16, pendenza);
    out.alto = 0; out.chiazze = 0; out.roccia = smoothstep(30, 40, pendenza); out.ghiaia = 0; out.tonoRoccia = 0;
    out.variazione = 1; out.neve = 0;
    return out;
  };
}

// ─── 2. Posizionamento degli oggetti ─────────────────────────────────────

/**
 * Tipi di oggetto. `passo`: lato della cella della griglia del mondo (m), al più un oggetto per cella.
 * `gruppo`: alberi (una griglia sola, i tipi si contendono la cella), arbusti, acqua, rocce, bosco.
 * `scala`: intervallo della scala casuale. Le densità sono in `densitaVertice`.
 */
export const TIPI = [
  // Età diverse (richiesta dell'utente: alberi tutti uguali): molti giovani e bassi, pochi vecchi molto alti.
  { nome: 'latifoglia', gruppo: 'alberi', scala: [0.45, 1.45], curva: 1.4 },
  { nome: 'conifera', gruppo: 'alberi', scala: [0.4, 1.5], curva: 1.4 },
  { nome: 'pino', gruppo: 'alberi', scala: [0.55, 1.3], curva: 1.2 },
  { nome: 'riva', gruppo: 'alberi', scala: [0.55, 1.3], curva: 1.2 },
  { nome: 'secco', gruppo: 'alberi', scala: [0.5, 1.15] },
  { nome: 'cespuglio', gruppo: 'arbusti', passo: 4, scala: [0.6, 1.4] },
  { nome: 'arbusto alto', gruppo: 'arbusti', passo: 4, scala: [0.6, 1.3] },
  { nome: 'sterpo', gruppo: 'arbusti', passo: 5, scala: [0.6, 1.2] },
  { nome: 'canne', gruppo: 'acqua', passo: 3, scala: [0.7, 1.3] },
  // Rocce (richiesta dell'utente): misure molto varie, tante piccole e poche enormi (`curva`: esponente della scala).
  { nome: 'sasso', gruppo: 'rocce', passo: 4, scala: [0.2, 2.2], curva: 2 },
  { nome: 'masso', gruppo: 'rocce', passo: 16, scala: [0.4, 3.4], curva: 2.5 },
  { nome: 'affioramento', gruppo: 'rocce', passo: 40, scala: [0.7, 1.5] },
  { nome: 'tronco', gruppo: 'bosco', passo: 15, scala: [0.7, 1.2] },
  { nome: 'ramo', gruppo: 'bosco', passo: 5, scala: [0.6, 1.3] },     // rami secchi a terra (rive dei fiumi, boschi)
  { nome: 'muretto', gruppo: 'muri', scala: [0.95, 1.1] },
  { nome: 'siepe', gruppo: 'arbusti', scala: [1.0, 1.25] },          // cespugli fitti delle siepi (PARCELLE)          // sui confini dei campi vicino al borgo (PARCELLE)
  // Mucchietti di legna (viaggio di notte, docs/GDD.md §2): rami secchi e ciocchi ammucchiati dove fa freddo o è arido e
  // la legna manca; valgono come alberi per il fuoco del campo (LEGNA, legnaEntro). Densità in MUCCHI.
  { nome: 'mucchio', gruppo: 'bosco', passo: 100, scala: [0.8, 1.2] },
  // Rupi e guglie (richiesta dell'utente: «pareti di roccia nette, guglie e affioramenti netti» nella landa e in
  // montagna): sulle pareti del terreno, alte quanto il salto del terreno lì (ROCCE_PARETE); la scala la dà il salto.
  { nome: 'rupe', gruppo: 'rocce', passo: 10, scala: [1, 1] },
  { nome: 'guglia', gruppo: 'rocce', passo: 22, scala: [1, 1] },
  // (in fondo all'elenco: il seme di ogni tipo dipende dal suo posto, così gli altri oggetti non si spostano)
];
/**
 * Rupi e guglie sulle pareti: pendenza fine (gradi) dove cominciano e sono piene; densità per cella della griglia del
 * tipo; guglie come frazione delle rupi. Per tipo: salto minimo del terreno (m), altezza del modello a scala 1 (m),
 * scala minima e massima.
 */
export const ROCCE_PARETE = { pendenza: [40, 58], densita: 0.9, guglie: 0.35,
  rupe: { salto: 2.5, alto: 3.2, scala: [1, 5.5] }, guglia: { salto: 5, alto: 4.2, scala: [1.3, 3.2] } };
export const STRIDE = 6;                 // per oggetto: x, quota, z (locali al blocco), scala, rotazione, variante
/**
 * Mucchietti di legna (decisi con l'utente il 28/11, al posto della fascina nello zaino): uno per cella della griglia
 * del tipo (`passo` in TIPI) con probabilità `probabilita` dove serve. `freddo`: °C attorno a CLIMA.bosco (sopra `[0]`
 * niente, sotto `[1]` pieno); `legna`: legna del posto in frazioni della soglia (sotto `[0]` mucchietti pieni, sopra `[1]`
 * niente). [Tarati con la misura per bioma in docs/ESPLORAZIONE_3D.md: un mucchietto entro ~150 m dalle strade.]
 */
export const MUCCHI = { probabilita: 0.55, freddo: [6, 2], legna: [0.3, 1] };

/** Parametri del posizionamento ([Ipotesi] da tarare guardando). */
export const VEGETAZIONE = {
  passoAlberi: 6,                        // m: un albero al più ogni cella di 6×6 m
  // Bosco: ~0,62 alberi per cella di 6×6 m (≈ 170 alberi per ettaro; 0,9 provato e scartato: troppo carico). Dove
  // sta il bosco (macchie, versanti, bordi) lo dice il mosaico della copertura (COPERTURA.mosaico).
  bosco: { densita: 0.62 },
  // Alberi isolati veri (deciso con l'utente): uno ogni ~100–150 m nei prati.
  isolati: { base: 0.0012, umidita: 0.0025 },
  // Massi erratici: pochi massi molto grandi (4–8 m) isolati nei prati, segni nel paesaggio (una cella di `passo` m
  // ogni tanto). Alberi lungo le strade: a tratti (rumore su `lunghezza` m), a `banda` m dal bordo della carreggiata.
  erratici: { passo: 220, probabilita: 0.3, scala: [1.8, 3.2] },
  // Massi e pendenza (segnalazione dell'utente: «massi enormi sui pendii molto ripidi: franerebbero, è irreale»): dalla
  // pendenza fine `piena` (gradi) a `ripida` la scala dei massi cala fino a `scala` volte e il loro numero fino a
  // `quanti` volte; oltre `nessuno` niente massi (restano sassi, rupi e guglie). I massi grandi stanno dove si sono
  // fermati: in piano e ai piedi dei pendii.
  massiPendenza: { piena: 18, ripida: 34, scala: 0.4, quanti: 0.5, nessuno: 40 },
  // Ghiaione al piede delle pareti con rupi (D.rupe oltre `soglia`, allargata di `allarga` vertici): un masso più di
  // `sopra` m sopra il piede (il vertice più basso entro ±`raggio` vertici) scende al piede e oltre, a `fascia` m (più
  // fitto vicino); una parte (`lontani`) rotola a `oltre` m, `grandi` volte più grande.
  ghiaione: { soglia: 0.05, allarga: 1, raggio: 2, sopra: 1, fascia: [2, 15], lontani: 0.15, oltre: [15, 30], grandi: 1.5,
    secondo: 0.6,     // probabilità di un secondo masso più piccolo subito sotto la parete
    cenge: 0.16, cengaPendenza: 38, cengaScala: 0.6 },   // pochi restano sul pendio, su cenge quasi piane, più piccoli
  // (richieste dell'utente: «non esagerare, il mondo medievale è più casuale, non piantati lungo il percorso», poi
  // «un po' più di alberi lungo le strade, senza filari uno dietro l'altro su entrambi i lati per km e km»): a tratti
  // (rumore su `lunghezza` m, 2 ottave: tratti alberati e tratti nudi si alternano ogni ~100 m, non per chilometri),
  // in una fascia larga. Dentro il tratto un lato prevale (`unLato`: quota dei tratti con un lato solo) e l'altro ha
  // `altroLato` della densità: la strada si legge senza sembrare un viale piantato.
  // (`fbm` sta attorno a 0, tra ∓1: la soglia del tratto è negativa perché i tratti alberati sono circa la metà.)
  stradaAlberi: { passo: 3, banda: [2.5, 11], probabilita: 0.09, lunghezza: 150, soglia: [-0.12, 0.22],
    unLato: 0.72, altroLato: 0.18 },
  limiteAlberi: COPERTURA.limiteBosco,   // °C attorno a CLIMA.bosco: il bosco si dirada e si abbassa (prima −0,5…2)
  // Alberi sparsi (isolati nei prati e lungo le strade): il limite degli alberi del bosco (`limiteAlberi`) è quello di
  // una copertura continua; un albero solo regge molto più freddo (in Siberia i boschi di larice arrivano sotto −5 °C
  // di media annua). Senza, le pianure settentrionali restavano nude per chilometri (richiesta dell'utente: «guarda se
  // è voluto dal bioma; nel deserto o nella tundra andrebbe bene, altrove aumentiamo un po'»).
  limiteSparsi: [-5.5, -1.5],            // °C attorno a CLIMA.bosco (nudo sotto ~−4 °C, vicino alla neve perenne)
  pendenza: { alberi: [40, 52], arbusti: [44, 56], pareti: 48 },   // gradi (pendenza fine della mesh; prima 30–40, 36–46)
  riva: { celle: [1, 3], densita: 0.22, canne: 0.35 },             // celle di 7,8 m dall'acqua
  // Paludi: alberi per cella sui margini (`margine`) e nei gruppi (`gruppi`: rumore su `lunghezza` m oltre `soglia`),
  // specie di riva (`riva`: peso di salici e ontani) e poco legno morto (`secco`); niente conifere né pini.
  // Acqua più fonda di `fonda` m: niente alberi; canneti (`canne` per cella) nell'acqua fino a `canneProfondo` m.
  palude: { margine: 0.32, gruppi: 0.42, lunghezza: 110, soglia: [-0.05, 0.25], riva: 1.4, secco: 0.12,
    fonda: 0.15, canne: 0.22, canneProfondo: 0.35 },
  spianata: 20,                          // m oltre la scarpata dei terrapieni: niente alberi né arbusti
  // Strade (js/mondo/strade.js, concordato con la sessione del generatore): m oltre il bordo della carreggiata.
  // Alberi, arbusti, canne e tronchi: niente entro `libero`, radi fino a `radi`; rocce e ciottoli non sulla carreggiata
  // (massi e affioramenti nemmeno a 1 m dal bordo); erba non sulla carreggiata, felci non entro `libero`.
  strada: { libero: 2, radi: 6, massi: 1 },
  acquaCelle: 4,                         // distanza dall'acqua misurata fino a 4 celle
  // Solo vicino al cavaliere (erbaAttorno): probabilità per cella di 1,1 m (erba), 2,2 m (felci), 1,6 m (ciottoli).
  // Erba e felci più rade (richiesta dell'utente): il prato lo fa soprattutto lo shader del terreno (colori, chiaroscuri).
  vicino: { erba: 0.4, felce: 0.12, ciottolo: 1, passoErba: 1.1, passoFelci: 2.2, passoCiottoli: 1.6 },
  // Erba a macchie (richiesta dell'utente, 12/12/2026: «i ciuffi isolati sul terreno aperto sono pochi e non rendono
  // l'idea»): nel prato aperto resta `sparsa` della densità di prima; macchie fitte (`fitta` volte, rumore su `scala` m
  // oltre `soglia`) e fasce fitte dove l'erba ha senso: bordo delle strade (`strada`: m oltre la carreggiata, piena fino
  // a [1], niente oltre [2]), piede dei terrapieni e delle mura (`piede`, stessi m oltre la scarpata), rive (`riva`:
  // celle di 7,8 m dall'acqua), margini del bosco e radure (`margine`: bosco attorno), anello sotto gli alberi isolati
  // (`albero`: m dal tronco per scala dell'albero, con bosco attorno sotto `isolato`). Sui pendii (`pendio`, gradi)
  // meno erba, niente dai 46° (stessa soglia di PENDII_NUDI in terrain.js: lì il suolo è terra nuda e sassosa), e più
  // ciottoli; ciottoli anche sul bordo delle strade (`sentiero`, m).
  macchie: { sparsa: 0.1, scala: 9, soglia: [0.25, 0.5], fitta: 2.4, strada: [0.2, 1.6, 3.2], piede: [0, 1.5, 3],
    riva: [0.8, 1.8], margine: [0.12, 0.3, 0.5, 0.75], albero: [0.8, 3.2, 4.5], isolato: 0.3, fascia: 2.2,
    pendio: [26, 46], pendioErba: 1, ciottoliPendio: 1.5, sentiero: [0.6, 1.6], ciottoliSentiero: 1.2 },
  // Oggetti minuti a terra (prova del suolo, `&suolo=prova`, vegetazione3d.js): una cella ogni `passo` m, forma scelta
  // dal posto: sassolini ovunque (di più sui sassosi e sulle strade), zolle nei prati e soprattutto nei campi, rametti e
  // foglie secche nel bosco. Probabilità per cella; tutte moltiplicate per macchie di `macchia` m (0,2–1,8), così la
  // densità varia a chiazze.
  // Erba corta entro ~10 m dalla camera (prova del suolo, punto 3): ciuffi bassi e larghi, una cella ogni `passo` m,
  // dove c'è prato (D.erba), a macchie di `macchia` m: fitta in una, rada o assente nell'altra.
  corta: { passo: 0.5, macchia: 4, contrasto: [-0.25, 0.25], minimo: 0.06 },
  minuti: { passo: 0.75, sassolino: [0.02, 0.35], zolla: [0.015, 0.08], rametto: 0.05, foglia: 0.22, macchia: 7 },
  // Fiumi: in più sulle rive (densità per cella di riva) e nell'alveo dove l'acqua è bassa: pietre che affiorano o
  // stanno a pelo d'acqua (l'acqua è quasi opaca), una cella della griglia ogni `passo` m con probabilità
  // `probabilita` (meno dove è più fonda), di cui `massi` sono massi.
  // Bosco ripariale (richiesta dell'utente: «lungo i fiumi un po' più alberi, qualche tronco e rami sul bordo»):
  // fascia di `fascia` (peso per cella di distanza dal fiume, dalla prima), densità `bosco`, specie di riva.
  fiume: { sassi: 0.6, massi: 0.25, ciottoli: 0.45,
    fascia: [1, 0.85, 0.6, 0.3], bosco: 0.42, tronchi: 0.12, rami: 0.22,
    // Ghiaia sulle rive (suolo, quarta componente): peso per cella dal fiume (0 = il fiume), a chiazze su ~35 m.
    ghiaia: { celle: [1, 0.9, 0.45], lunghezza: 35, soglia: [0.05, 0.3] },
    alveo: { passo: 2.5, probabilita: 0.22, massi: 0.25, profondita: 1.2, affiora: [0.05, 0.4] } },
};

const _cop = nuovaCopertura();

/**
 * Campagna attorno ai luoghi (carta.luoghi): nel Medioevo i primi 1–2 km attorno a un borgo erano coltivati e
 * disboscati. Estensione per tipo di luogo (raggio pieno, raggio dove finisce; m): rocche con borgo secondo la classe,
 * e già pronti i luoghi minori che arriveranno con la milestone dei luoghi (villaggi, case isolate: decisione
 * dell'utente, «qualcosa intorno a case isolate e villaggi»). Bordo irregolare: rumore su `lunghezza` m, ampio
 * `ampiezza` volte il raggio esterno.
 */
export const CAMPAGNA = {
  raggi: {
    rocca: { minore: [500, 1150], casata: [700, 1600], maggiore: [900, 2000] },
    // Contado (richiesta dell'utente via cardine, 17/12/2026: fuori dai borghi il mondo è spoglio): i campi anche attorno
    // ai villaggi e ai casali dei siti, più piccoli. Pieni fino al primo raggio, nulli oltre il secondo (m).
    villaggio: [250, 400],
    frazione: [180, 300],
    casale: [120, 180],
  },
  bordo: { lunghezza: 600, ampiezza: 0.19 },
  // Niente campi sopra posti naturali e rovine (VEGETAZIONE, 17/12/2026): per tipo di sito [buco, sfuma] m, fino a
  // `buco` m dal centro nulla, poi risale in `sfuma` m. In main ne cadevano 47 su 3.314 in un campo (seme 570549), con
  // il contado 97. Naturali (richiesta dell'utente via cardine, 20/12/2026: il prato senza campi attorno li tradisce):
  // da 22 + 25 a 8 + 10, i campi ripartono a ~13 m, fuori dalla sagoma (chioma della quercia ~11 m, spiazzo 10 m).
  buchi: { naturale: [8, 10], rovina: [22, 25], abbandonato: [22, 25] },
};
function raggiCampagna(l) {
  const R = CAMPAGNA.raggi[l.tipo];
  if (!R) return null;
  return Array.isArray(R) ? R : (R[l.classe] || R.casata);
}
/** Raggi dei campi di un sito (villaggio, frazione, casale), o null. */
function raggiSitoCampagna(s) {
  if (s.tipo === 'villaggio') return s.dimensione === 'villaggio' ? CAMPAGNA.raggi.villaggio : CAMPAGNA.raggi.frazione;
  return s.tipo === 'casale' ? CAMPAGNA.raggi.casale : null;
}
/**
 * Centri della campagna della Carta (luoghi, villaggi, casali) in una griglia di `G` m: per ciascuno x, z, raggi, ampiezza
 * del bordo e il luogo o sito (per l'orientamento dei campi). Un centro sta in ogni cella che il suo bordo tocca, così
 * `coltivatoIn` guarda una cella sola. In cache per Carta.
 */
const _centri = new WeakMap();
function centriCampagna(carta) {
  let I = _centri.get(carta);
  if (I && I.poderi === carta?.poderi) return I;           // i poderi arrivano dopo le case di campagna (aggiungiPoderi)
  const G = 1000, griglia = new Map(), lista = [];
  const aggiungi = (o, R) => {
    if (!R) return;
    const amp = CAMPAGNA.bordo.ampiezza * R[1], e = R[1] + amp;
    const c = { x: o.x, z: o.z, R, amp, e, lung: Math.min(CAMPAGNA.bordo.lunghezza, 3 * R[1]), o };
    lista.push(c);
    for (let i = Math.floor((o.x - e) / G); i <= Math.floor((o.x + e) / G); i++) {
      for (let j = Math.floor((o.z - e) / G); j <= Math.floor((o.z + e) / G); j++) {
        const k = i * 100003 + j; let a = griglia.get(k); if (!a) griglia.set(k, (a = [])); a.push(c);
      }
    }
  };
  for (const l of carta?.luoghi || []) aggiungi(l, raggiCampagna(l));
  for (const s of carta?.siti || []) aggiungi(s, raggiSitoCampagna(s));
  // Poderi (siti.js, aggiungiPoderi: Float32Array [x, z, verso, quota]): i campi del casale, orientati verso la strada.
  const P = carta?.poderi;
  if (P) for (let k = 0; k < P.length; k += 4) aggiungi({ x: P[k], z: P[k + 1], verso: P[k + 2] }, CAMPAGNA.raggi.casale);
  const buchi = new Map();
  for (const s of carta?.siti || []) {
    const B = CAMPAGNA.buchi[s.tipo];
    if (!B) continue;
    const eB = B[0] + B[1];
    for (let i = Math.floor((s.x - eB) / G); i <= Math.floor((s.x + eB) / G); i++) {
      for (let j = Math.floor((s.z - eB) / G); j <= Math.floor((s.z + eB) / G); j++) {
        const k = i * 100003 + j; let a = buchi.get(k); if (!a) buchi.set(k, (a = [])); a.push(s.x, s.z, B[0], eB);
      }
    }
  }
  I = { G, griglia, lista, buchi, poderi: P };
  _centri.set(carta, I);
  return I;
}
function coltivatoIn(I, x, z, seme) {
  const L = I?.griglia.get(Math.floor(x / I.G) * 100003 + Math.floor(z / I.G));
  if (!L) return 0;
  let v = 0;
  for (const c of L) {
    let d = Math.hypot(x - c.x, z - c.z);
    if (d > c.e) continue;
    d += c.amp * fbm(x, z, seme, c.lung, 2);
    const k = 1 - smoothstep(c.R[0], c.R[1], d);
    if (k > v) { v = k; if (v >= 1) break; }
  }
  const H = v > 0 && I.buchi.get(Math.floor(x / I.G) * 100003 + Math.floor(z / I.G));
  if (H) {
    for (let k = 0; k < H.length; k += 4) {
      const d = Math.hypot(x - H[k], z - H[k + 1]);
      if (d < H[k + 3]) v *= smoothstep(H[k + 2], H[k + 3], d);
    }
  }
  return v;
}
/** La campagna della Carta come funzione (x, z) → 0–1: la usa anche il colore del terreno (coloreMondo). */
export function campagnaMondo(carta) {
  const seme = derivaSeme(carta.seme, 402);
  const I = centriCampagna(carta);
  return (x, z) => coltivatoIn(I, x, z, seme);
}

/**
 * Campi coltivati (dipinti dallo shader del terreno, js/3d/terrain.js): dove la campagna è piena, in piano, all'asciutto
 * e senza roccia, neve né ghiaia. Il disegno degli appezzamenti (arato, seminato, grano, prato da sfalcio, maggese,
 * orti) è dello shader e finisce nel colore cotto del blocco: nel gioco non costa. Qui solo dove possono stare
 * (`campo` per vertice, terza componente di `suolo`) e l'orientamento (quello del borgo più vicino). Niente stagioni
 * (decisione dell'utente). Nei campi niente alberi, cespugli né sassi.
 */
export const CAMPI_COLTIVATI = {
  coltivato: [0.45, 0.8],          // da quanta campagna cominciano i campi (0–1)
  pendenza: [9, 16],               // gradi (pendenza fine): pieni sotto, nessuno sopra (colline lavorate)
  oggetti: 0.95,                   // quanto tolgono alberi, arbusti e sassi
  erba: 0.6,                       // quanto tolgono i ciuffi d'erba vicini
};

/**
 * Campi: fondi, strisce, carrarecce, siepi (richiesta dell'utente: «più organizzato visto dall'alto», e confini che
 * abbiano un senso, cioè una stradina o siepi e muretti). Come nella campagna medievale l'unità è il fondo: un blocco
 * largo una banda (`banda` m di traverso al verso del luogo) e lungo `fondo` m, diviso per il lungo in `strisce`
 * strisce di colture diverse. Tra le strisce niente erba, solo il cambio di coltura e un solco (`solco`); in testa al
 * fondo una capezzagna erbosa (`capezzagna`); sul bordo di una parte delle bande (`carrareccia.quota`) una strada
 * campestre di terra, la rete che porta alle strade e alle case (CASE_CAMPAGNA: accanto a una carrareccia). Ogni fondo
 * è campo, orto (pochi, vicino al luogo, chiusi da muretti) o incolto (pascolo con cespugli): macchie intere e nette,
 * mai sfumate. Siepi, filari e muretti solo sui bordi dei fondi; vicino al luogo e alle case muretti.
 * Lo stesso disegno lo calcolano lo shader del suolo (js/3d/terrain.js: colore, strisce scure di siepi e muretti visti
 * da lontano) e `posizionaVegetazione` (siepi, muretti, cespugli degli incolti): niente rumori della scheda video e una
 * permutazione di 256 interi uguale per tutti e due (PERM_CAMPI, texture R8 nello shader). Coordinate dei campi `q` per
 * vertice (attributo aCampi): lungo e di traverso al verso del luogo, piegate da un rumore su `piega.lunghezza` m.
 */
export const PARCELLE = {
  banda: 110, strisce: [2, 4], fondo: [130, 220], spostamento: 500,
  piega: { lunghezza: 128, ampiezza: 25 },
  capezzagna: 1.1,                              // m d'erba in testa a ogni fondo (e sui bordi di banda senza strada)
  solco: 0.35,                                  // m: riga scura tra le strisce
  carrareccia: { quota: 0.6, mezza: 1.7 },      // bordi di banda con la strada campestre; mezza larghezza (m)
  // Orti (richiesta dell'utente: non una corona fitta e irreale attorno al castello): qualche fondo intero vicino al
  // luogo, in aiuole di ~aiuola m (lungo × traverso) con vialetti di terra, chiuso da muretti. Probabilità `quota` fino
  // a vicino[0]·R, nessuno oltre vicino[1]·R (R: raggio degli orti, `campi.orti`; centro del fondo).
  orti: { quota: 0.6, vicino: [0.5, 1.4], aiuola: [24, 16], vialetto: 0.55 },
  // Incolti (richiesta dell'utente: «ogni tanto una zona non coltivata»): fondi interi a pascolo, anche a gruppi di
  // 2 × 2 (`gruppi`: parte della quota), da quota[0] entro vicino[0]·R a quota[1] oltre vicino[1]·R.
  incolti: { quota: [0.04, 0.16], vicino: [2, 6], gruppi: 0.6, cespugli: 1.0 },
  // Strade: i campi (e le carrarecce) finiscono dopo la banchina erbosa, che stacca la terra battuta dagli appezzamenti
  // [richiesta dell'utente, novembre 2026: i campi arati arrivavano a ridosso della carreggiata e sembravano «pezzi di
  // strada ai lati»]. Larga in proporzione alla strada (`base` + `perSemi` × semilarghezza), non fissa: su una maestra
  // (7 m) viene 3,7 m per lato, su una carrareccia 2,8, su una mulattiera 2,2, su un sentiero 1,6; una banchina fissa
  // sarebbe stata quasi il doppio della carreggiata sulle strade strette. Siepi, muretti e case stanno `oltre` m più in
  // là. Il quarto valore di aCampi è la distanza dalla fine della banchina (negativa dentro), in m.
  strada: { base: 1.2, perSemi: 0.7, oltre: 1.5, lontano: 25 },
  siepi: { lungo: 0.45, traverso: 0.3, filari: 0.25, passo: 1.7, passoFilare: 9, dentro: 0.9, striscia: [1.0, 1.7],
    // Aperture naturali (richiesta dell'utente: «più di un punto per lato, una cosa naturale»): ogni tratto di `cella` m
    // ha un'apertura con probabilità `quota`, in un punto a caso, larga 2·(larghezza) m.
    aperture: { cella: 28, quota: 0.6, larghezza: [1.3, 3.0] } },
  // Muretti a secco: vicino al luogo (centro del fondo entro `oltreOrti` m oltre il raggio degli orti) e alle case una
  // parte (`quota`) dei bordi con la siepe è un muretto; attorno agli orti sempre. Su ogni lato un varco di 2·`varco` m.
  muretti: { oltreOrti: 150, quota: 0.6, varco: 2.5, dentro: 0.6, striscia: [0.5, 1.0] },
};
export const PERM_CAMPI = (() => {
  const r = mulberry32(0x6a09e667), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const k = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[k]; p[k] = t; }
  return Uint8Array.from(p);
})();
const permC = (x) => PERM_CAMPI[((x % 256) + 256) % 256];
/** Intero 0–255 da due interi (come hashC nello shader). */
export const hashCampi = (a, b) => permC(permC(b) + a);
/**
 * Fondo e striscia del punto (qx, qy) dei campi. Scrive in `o`: i, jb (fondo), j (striscia), W (larghezza della
 * striscia), L (lunghezza del fondo), u0 (inizio del fondo in qx), fu (m dall'inizio del fondo), fb (m dal bordo basso
 * della banda), fv (m dal bordo basso della striscia).
 */
export function parcella(qx, qy, o) {
  const P = PARCELLE, jb = Math.floor(qy / P.banda), fb = qy - jb * P.banda;
  const n = P.strisce[0] + Math.floor(hashCampi(jb, 7) * (P.strisce[1] - P.strisce[0] + 1) / 256), W = P.banda / n;
  const hb = hashCampi(jb, 3) / 255, L = P.fondo[0] + (P.fondo[1] - P.fondo[0]) * hb, off = hb * P.spostamento;
  const i = Math.floor((qx + off) / L), s = Math.min(n - 1, Math.floor(fb / W));
  o.i = i; o.jb = jb; o.j = jb * 8 + s; o.W = W; o.L = L; o.u0 = i * L - off; o.fu = qx - o.u0; o.fb = fb; o.fv = fb - s * W;
  return o;
}
/** Il bordo basso della banda jb ha la carrareccia? */
export const carrareccia = (jb) => hashCampi(jb, 9) < PARCELLE.carrareccia.quota * 256;
/**
 * Che fondo è (i, jb), lungo L e che comincia a u0, con raggio degli orti R: 0 campo, 1 orto, 2 incolto.
 * Come `tipoFondo` nello shader.
 */
export function tipoFondo(i, jb, L, u0, R) {
  if (!(R > 0)) return 0;
  const P = PARCELLE, O = P.orti, I = P.incolti, d = Math.hypot(u0 + L / 2, (jb + 0.5) * P.banda) / R;
  if (hashCampi(i, jb + 151) < O.quota * 256 * (1 - smoothstep(O.vicino[0], O.vicino[1], d))) return 1;
  const p = (I.quota[0] + (I.quota[1] - I.quota[0]) * smoothstep(I.vicino[0], I.vicino[1], d)) * 256;
  if (hashCampi(i, jb + 171) < p * (1 - I.gruppi) || hashCampi(Math.floor(i / 2) + 61, Math.floor(jb / 2) + 173) < p * I.gruppi) return 2;
  return 0;
}
/** Da quanta campagna (campo, terza componente di aSuolo) comincia il fondo: fondi interi dove la campagna finisce. */
export const sogliaFondo = (i, jb) => 0.12 + 0.6 * hashCampi(i, jb + 41) / 255;
/** Lato (fondi) della tabella dei fondi coltivati del blocco (texture uFondi nello shader). */
export const LATO_FONDI = 64;
/** Il fondo (i, jb) è coltivato secondo la tabella del blocco `T` ({ dati, i0, j0 })? Come `fondoC` nello shader. */
export function fondoColtivato(T, i, jb) {
  const a = i - T.i0, b = jb - T.j0;
  return a >= 0 && b >= 0 && a < LATO_FONDI && b < LATO_FONDI && T.dati[b * LATO_FONDI + a] > 0;
}
const siepeLunga = (i, jb) => hashCampi(i, jb + 59) < PARCELLE.siepi.lungo * 256;
const siepeCorta = (i, jb) => hashCampi(i, jb + 83) < PARCELLE.siepi.traverso * 256;
const filare = (i, jb, lato) => hashCampi(i, jb + 97 + lato) < PARCELLE.siepi.filari * 256;
const muro = (i, jb, lato) => hashCampi(i, jb + 113 + lato) < PARCELLE.muretti.quota * 256;
/** La siepe ha un'apertura in questo punto del lato (`lungo`: m dall'inizio del lato)? Come `apertura` nello shader. */
function aperturaSiepe(i, jb, lato, lungo) {
  const A = PARCELLE.siepi.aperture, c = Math.floor(lungo / A.cella), b = hashCampi(i, jb + 141 + 7 * lato);
  if (hashCampi(c, b) >= A.quota * 256) return false;
  const centro = (c + 0.2 + 0.6 * hashCampi(c, b + 1) / 255) * A.cella;
  return Math.abs(lungo - centro) < A.larghezza[0] + (A.larghezza[1] - A.larghezza[0]) * hashCampi(c, b + 2) / 255;
}
/** Centro del varco del muretto lungo il lato (m dall'inizio del lato lungo `lunghezza`). Lati 0 basso, 1 sinistra, 2 alto, 3 destra. */
const varco = (i, jb, lato, lunghezza) => lunghezza * (0.15 + 0.7 * hashCampi(i, jb + 127 + 4 * lato) / 255);
/** Orientamento dei campi attorno al luogo `l` (verso del suo primo piano) e raggio degli orti. */
function campiDelLuogo(l, R) {
  // Luoghi: il verso del piano del borgo; siti: il loro verso (casali: verso la strada), se c'è.
  const pr = l.piani?.[0], a = Number.isFinite(l.verso) ? l.verso : 0;
  const ux = pr?.ux ?? Math.cos(a), uz = pr?.uz ?? Math.sin(a), k = Math.hypot(ux, uz) || 1;
  return { x: l.x, z: l.z, ux: ux / k, uz: uz / k, orti: R[0] * 0.2 };
}
/** Mondo → q dei campi (con la piega). */
function qCampi(campi, x, z, sP1, sP2, out) {
  const dx = x - campi.x, dz = z - campi.z, P = PARCELLE.piega;
  out.x = dx * campi.ux + dz * campi.uz + P.ampiezza * fbm(x, z, sP1, P.lunghezza, 1);
  out.y = -dx * campi.uz + dz * campi.ux + P.ampiezza * fbm(x, z, sP2, P.lunghezza, 1);
  return out;
}
/** q → mondo: q = R·d + piega(X); tre passi bastano (la piega cambia su 128 m). */
function campiAlMondo(campi, qx, qy, sP1, sP2, out) {
  const P = PARCELLE.piega;
  let wx = 0, wy = 0;
  for (let k = 0; k < 3; k++) {
    const a = qx - wx, b = qy - wy;
    out.x = campi.x + a * campi.ux - b * campi.uz; out.z = campi.z + a * campi.uz + b * campi.ux;
    wx = P.ampiezza * fbm(out.x, out.z, sP1, P.lunghezza, 1);
    wy = P.ampiezza * fbm(out.x, out.z, sP2, P.lunghezza, 1);
  }
  return out;
}
/** Distanza (in q, di traverso) dalla mezzeria della carrareccia più vicina; out.y = quella mezzeria. */
function carrarecciaVicina(qy, out) {
  const B = PARCELLE.banda, k0 = Math.round(qy / B);
  let best = Infinity;
  for (let k = k0 - 2; k <= k0 + 2; k++) {
    if (carrareccia(k) && Math.abs(k * B - qy) < best) { best = Math.abs(k * B - qy); out.y = k * B; }
  }
  return best;
}

/**
 * Case fuori dal borgo (richiesta dell'utente: «ogni tanto, in mezzo o a lato dei campi, una casa isolata o un
 * gruppetto di 2–3»). Siti deterministici per Carta: per ogni luogo `gruppi` gruppi nella campagna, tra il limite degli
 * orti (+ `daOrti` m) e `fino` del raggio pieno, in piano, all'asciutto, lontano dai terrapieni e tra loro. Qui solo
 * dove stanno (e la loro aia di terra battuta, con qualche orticello): le case le disegna chi fa gli edifici (M7, passo 5).
 * Lontano dalle strade fini: un sito con la carreggiata entro `strada` m si scarta nel blocco (`casaSullaStrada`).
 * Ogni casa ha il suo accesso (richiesta dell'utente: confini dei campi senza una stradina per arrivare alle case non
 * sono credibili): il sito si sposta di traverso (al più `sposta` m) a `lato` m dalla mezzeria della carrareccia più
 * vicina (PARCELLE.carrareccia), che passa così sul bordo dell'aia; le altre case del gruppo restano dallo stesso lato.
 */
export const CASE_CAMPAGNA = {
  gruppi: { minore: 4, casata: 6, maggiore: 9 }, villaggio: 3,
  daOrti: 60, fino: 0.95, candidati: 70, distanza: 150, pendenza: 8, piani: 50,
  quante: [0.4, 0.75],              // soglie: 1 casa sotto la prima, 2 sotto la seconda, altrimenti 3
  passo: [14, 22],                  // m tra le case di un gruppo
  aia: [12, 20],                    // m: niente oggetti entro il primo, pieni oltre il secondo
  // Attorno alla casa (richiesta dell'utente: «l'intorno dovrebbe essere terra battuta, qualche orto solo un po' nelle
  // vicinanze»): aia di terra battuta fin quasi a aia[1], poi qualche orticello (celle della griglia dei campi) entro
  // `orti` m. Lo shader lo sa da aCampi.z = max(0, vicino − distanza dalla casa). Muretti a secco sui confini dei campi
  // entro `muretti` m dalla casa (come attorno al luogo).
  orti: 12, muretti: 176, vicino: 200,
  strada: 9,
  lato: 15, sposta: 160,
  // Case lungo le strade fra un luogo e l'altro (richiesta dell'utente: «il mondo fra i luoghi è meno vuoto»; poi:
  // «qualcosa di umano in vista quasi sempre, qualcosa da raggiungere ogni 1–2 minuti di corsetta»): sulle strade fini,
  // un punto ogni `ogni` m; lì un gruppetto con probabilità `p` per classe, ×`vicino.per` entro `vicino.villaggio` m da un
  // villaggio o `vicino.luogo` m oltre la campagna di un luogo (le case stanno dove c'è gente), anche dentro la campagna
  // dei luoghi ma fuori dagli orti (`orti` m oltre il loro limite). La prima casa a `lato`–`lato + latoVaria` m dal bordo della carreggiata, con la facciata
  // verso di lei: la strada è il suo accesso; una seconda accanto con probabilità `gruppo[0]`, una terza con `gruppo[1]`.
  // Un gruppetto sta a `distanza` m dagli altri della strada; uno su due (`orto`) ha l'orto con lo steccato dietro. Non
  // sopra `quota` m, non in neve, ghiaccio, roccia, palude; nella sabbia (steppa) ×`sabbia`.
  lungoStrade: { ogni: 100, p: { maestra: 0.4, carrareccia: 0.34, mulattiera: 0.03, sentiero: 0 }, sabbia: 0.5,
    vicino: { villaggio: 1800, luogo: 2500, per: 2 }, lato: 13, latoVaria: 35, distanza: 220, gruppo: [0.45, 0.4],
    orto: 0.5, quota: 1500, siti: 110, orti: 120 },
};
const _caseCache = new WeakMap();
/** Siti delle case della Carta: [{ x, z, verso (rad), gruppo, luogo }]. */
export function caseCampagna(carta) {
  if (_caseCache.has(carta)) return _caseCache.get(carta);
  const K = CASE_CAMPAGNA, out = [], es = { quota: 0, livello: NaN };
  const asciutto = (x, z) => {
    const h = quotaFinale(carta, x, z, undefined, es);
    return Number.isNaN(es.livello) && h > 0.5 && fuoriLago(carta, x, z, h) ? h : NaN;
  };
  const pianiTutti = (carta.luoghi || []).flatMap((l) => l.piani || []);
  const sP1 = derivaSeme(carta.seme, 403), sP2 = derivaSeme(carta.seme, 404);   // piega dei campi, come nel blocco
  const lontanoDaiPiani = (x, z) => pianiTutti.every((p) => distanzaPiano(p, x, z) - p.s > K.piani);
  const buono = (x, z) => {
    const h = asciutto(x, z);
    if (Number.isNaN(h) || !lontanoDaiPiani(x, z)) return false;
    for (const [dx, dz] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) {
      const h2 = asciutto(x + dx, z + dz);
      if (Number.isNaN(h2) || Math.abs(h2 - h) > 12 * Math.tan(K.pendenza * Math.PI / 180)) return false;
    }
    return true;
  };
  (carta.luoghi || []).forEach((l, li) => {
    const R = raggiCampagna(l);
    if (!R) return;
    const n = l.tipo === 'rocca' ? (K.gruppi[l.classe] || K.gruppi.casata) : l.tipo === 'villaggio' ? K.villaggio : 0;
    if (!n) return;
    const sm = derivaSeme(carta.seme, 470 + li), r = mulberry32(sm);
    const pr = l.piani?.[0], ang0 = Math.atan2(pr?.uz ?? 0, pr?.ux ?? 1);
    const r0 = R[0] * 0.2 + K.daOrti, r1 = R[0] * K.fino;
    const campi = campiDelLuogo(l, R), Q = { x: 0, y: 0 }, M = { y: 0 }, W = { x: 0, z: 0 };
    const mezza = PARCELLE.carrareccia.mezza;
    let presi = 0;
    for (let c = 0; c < K.candidati && presi < n; c++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r0 * r0 + r() * (r1 * r1 - r0 * r0));
      let x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d;
      const q = r(), verso = ang0 + (r() < 0.5 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.15;
      // Accanto alla carrareccia più vicina, dal lato dove sta già.
      qCampi(campi, x, z, sP1, sP2, Q);
      if (carrarecciaVicina(Q.y, M) > K.sposta) continue;
      const lato = Q.y >= M.y ? 1 : -1;
      campiAlMondo(campi, Q.x, M.y + lato * K.lato, sP1, sP2, W);
      x = W.x; z = W.z;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < K.distanza) || !buono(x, z)) continue;
      const nCase = q < K.quante[0] ? 1 : q < K.quante[1] ? 2 : 3, gruppo = `${li}-${presi}`;
      out.push({ x, z, verso, gruppo, luogo: li });
      for (let k = 1; k < nCase; k++) {
        for (let t = 0; t < 6; t++) {
          const b = r() * Math.PI * 2, e = K.passo[0] + r() * (K.passo[1] - K.passo[0]);
          const xx = x + Math.cos(b) * e, zz = z + Math.sin(b) * e;
          qCampi(campi, xx, zz, sP1, sP2, Q);
          if ((Q.y - M.y) * lato < mezza + 9) continue;                     // non sulla carrareccia né oltre
          if (out.some((o) => o.gruppo === gruppo && Math.hypot(o.x - xx, o.z - zz) < K.passo[0]) || !buono(xx, zz)) continue;
          out.push({ x: xx, z: zz, verso: verso + (r() < 0.3 ? Math.PI / 2 : 0), gruppo, luogo: li });
          break;
        }
      }
      presi++;
    }
  });
  caseLungoStrade(carta, out, buono);
  _caseCache.set(carta, out);
  return out;
}

/** Case lungo le strade (CASE_CAMPAGNA.lungoStrade): aggiunte a `out`; `buono(x, z)` come per le case dei campi. */
function caseLungoStrade(carta, out, buono) {
  const K = CASE_CAMPAGNA.lungoStrade, fini = carta.stradeFini;
  if (!fini?.length) return;
  const sm = derivaSeme(carta.seme, 480), C = carta.cella, st = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' };
  // Abitati: villaggi (siti) e luoghi; la campagna dei luoghi (raggio pieno) ha già le sue case.
  const abitati = [...(carta.siti || []).filter((s) => s.tipo === 'villaggio').map((s) => ({ x: s.x, z: s.z, fuori: 0, vicino: K.vicino.villaggio })),
    // Dentro la campagna del luogo sì, fuori dagli orti (prima la si escludeva tutta: fino a 2 km dal borgo nessuna casa
    // sulla strada, segnalato dall'utente); «vicino» si conta dal limite della campagna.
    ...(carta.luoghi || []).map((l) => { const R = raggiCampagna(l); return { x: l.x, z: l.z, fuori: R ? R[0] * 0.2 + K.orti : 0, vicino: (R?.[1] ?? 0) + K.vicino.luogo }; })];
  const pMax = Math.max(...Object.values(K.p)) * K.vicino.per;
  const altriSiti = (carta.siti || []).filter((s) => s.tipo !== 'villaggio');
  const G = 3000, griglia = new Map();
  const metti = (m, o) => { const k = Math.floor(o.x / G) * 100003 + Math.floor(o.z / G); (m.get(k) ?? m.set(k, []).get(k)).push(o); };
  const vicini = (m, x, z) => { const r = []; const gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let a = gx - 1; a <= gx + 1; a++) for (let b = gz - 1; b <= gz + 1; b++) r.push(...(m.get(a * 100003 + b) ?? [])); return r; };
  for (const a of abitati) metti(griglia, a);
  const gSiti = new Map(); for (const s of altriSiti) metti(gSiti, s);
  const gVill = new Map(); for (const s of (carta.siti || []).filter((s) => s.tipo === 'villaggio')) metti(gVill, s);
  const gCase = new Map(); for (const o of out) metti(gCase, o);
  const vietato = (b) => b === BIOMA.NEVE || b === BIOMA.GHIACCIO || b === BIOMA.ROCCIA || b === BIOMA.PALUDE;
  let n = 0;
  fini.forEach((f, id) => {
    if (!f || f.x.length < 3) return;
    let percorso = 0;
    for (let i = 1; i < f.x.length - 1; i++) {
      percorso += Math.hypot(f.x[i] - f.x[i - 1], f.z[i] - f.z[i - 1]);
      if (percorso < K.ogni) continue;
      percorso = 0;
      const px = f.x[i], pz = f.z[i], h = hash2(id, i, sm) / 4294967296;
      if (h >= pMax) continue;                                     // scarto rapido
      const ci = Math.floor(pz / C) * carta.cols + Math.floor(px / C);
      if (vietato(carta.bioma[ci]) || carta.quota[ci] > K.quota) continue;
      let vicino = false, dentro = false;
      for (const a of vicini(griglia, px, pz)) {
        const d = Math.hypot(a.x - px, a.z - pz);
        if (d < a.fuori + 40) { dentro = true; break; }
        if (d < a.vicino) vicino = true;
      }
      if (dentro) continue;
      distanzaStrada(carta, px, pz, st);
      const p = (K.p[st.classe] ?? 0) * (vicino ? K.vicino.per : 1) * (carta.bioma[ci] === BIOMA.SABBIA ? K.sabbia : 1);
      if (h >= p) continue;
      // Di lato alla strada, facciata verso di lei.
      const tx = f.x[i + 1] - f.x[i - 1], tz = f.z[i + 1] - f.z[i - 1], tl = Math.hypot(tx, tz) || 1;
      const lato = hash2(id, i, sm ^ 0x2c1b3c6d) & 1 ? 1 : -1, nx = -tz / tl * lato, nz = tx / tl * lato;
      const dd = (f.semi ?? st.semi ?? 2.5) + K.lato + K.latoVaria * (hash2(id, i, sm ^ 0x4f1bbcdd) / 4294967296) ** 2;
      const x = px + nx * dd, z = pz + nz * dd;
      if (vicini(gCase, x, z).some((o) => Math.hypot(o.x - x, o.z - z) < (o.strada ? K.distanza : CASE_CAMPAGNA.distanza))) continue;
      if (vicini(gSiti, x, z).some((s) => Math.hypot(s.x - x, s.z - z) < K.siti)) continue;
      if (vicini(gVill, x, z).some((s) => Math.hypot(s.x - x, s.z - z) < 160)) continue;
      distanzaStrada(carta, x, z, st);
      if (st.d - st.semi < K.lato - 3 || !buono(x, z)) continue;   // un'altra strada troppo vicina, acqua, pendio
      const verso = Math.atan2(-nz, -nx), gruppo = `s${id}-${i}`;
      const casa = { x, z, verso, gruppo, luogo: -1, strada: true, orto: hash2(id, i, sm ^ 0x3c6ef372) / 4294967296 < K.orto };
      out.push(casa); metti(gCase, casa); n++;
      // Le altre case del gruppetto accanto, lungo la strada, dallo stesso lato: la seconda da una parte, la terza dall'altra.
      const sgn = hash2(id, i, sm ^ 0x85ebca6b) & 1 ? 1 : -1;
      for (let k = 0; k < 2; k++) {
        if (hash2(id, i + 7919 * k, sm ^ 0x7feb352d) / 4294967296 >= K.gruppo[k]) break;
        const e = (16 + 6 * (hash2(id, i + 7919 * k, sm ^ 0x1b873593) / 4294967296)) * (k ? -sgn : sgn);
        const x2 = x + tx / tl * e, z2 = z + tz / tl * e;
        distanzaStrada(carta, x2, z2, st);
        if (st.d - st.semi < K.lato - 3 || !buono(x2, z2)) break;
        const c2 = { x: x2, z: z2, verso, gruppo, luogo: -1, strada: true }; out.push(c2); metti(gCase, c2); n++;
      }
    }
  });
  return n;
}

const CAMPI = ['mucchio', 'ramo', 'campo', 'alberi', 'limite', 'pianta', 'conifera', 'pino', 'secco', 'riva', 'cespuglio', 'alto', 'sterpo', 'canne',
  'sasso', 'masso', 'affioramento', 'rupe', 'guglia', 'tronco', 'foresta', 'erba', 'felce', 'frana', 'ciottolo'];

/**
 * Quanto bosco (0–1) in un punto: le macchie del mosaico della copertura (bosco della Carta, prati, versanti), senza
 * alpeggi, disboscato nella campagna attorno ai luoghi. Unica definizione: la usano densitaVertice (gli alberi del
 * blocco) e boscoMondo (il colore della Carta).
 */
function forestaPunto(cp, coltivato) {
  // Campagna attorno a rocche e borghi (coltivato 0–1): il bosco è disboscato, restano alberi isolati e siepi.
  return cp.selva * (1 - cp.alpeggio) * (1 - 0.92 * coltivato);
}

/**
 * Bosco della Carta come funzione pura (richiesta della sessione M6, colore «naturale» della Carta):
 * (x, z, h, pendenza in gradi di zona) → { foresta, visibile } 0–1. `foresta` è quella di densitaVertice (bosco con
 * bordi, versante, campagna); `visibile` è il bosco che si vede davvero (anche limite degli alberi e roccia), lo stesso
 * che dà la lettiera. Senza distanza dall'acqua né rive (servono la griglia del blocco). `out` facoltativo da riusare.
 */
export function boscoMondo(carta, stagione = 0) {
  const copertura = coperturaMondo(carta, stagione), cp = nuovaCopertura();
  const semeBordo = derivaSeme(carta.seme, 401), campagna = campagnaMondo(carta);
  // `scala`: metri per campione (Carta, anelli lontani): oltre COPERTURA.mosaico.medio la quota media del mosaico.
  return (x, z, h, pendenza, out = { foresta: 0, visibile: 0 }, scala = 0) => {
    copertura(cp, x, z, h, pendenza, scala);
    const V = VEGETAZIONE, f = forestaPunto(cp, campagna(x, z));
    const limite = smoothstep(CLIMA.bosco + V.limiteAlberi[0], CLIMA.bosco + V.limiteAlberi[1], cp.T);
    out.foresta = f; out.visibile = f * limite * (1 - cp.roccia);
    return out;
  };
}

/**
 * Densità per vertice della griglia del blocco: per ogni tipo la probabilità che una cella della sua griglia abbia
 * un oggetto, più i pesi delle specie di albero. `pend` è la pendenza «di zona» (come il colore), `pf` quella fine.
 */
function densitaVertice(cp, pend, pf, distAcqua, x, z, semeBordo, D, i, coltivato = 0, distFiume = 99, landa = 0) {
  const V = VEGETAZIONE;
  const prato = 1 - Math.max(cp.roccia, cp.neve, cp.ghiaia * 2);
  const { sabbia, palude } = cp;
  let nordSud = 0;
  for (let k = 0; k < 4; k++) if (cp.bi[k] === BIOMA.PIANURA_N || cp.bi[k] === BIOMA.PIANURA_S) nordSud += cp.w[k];
  const foresta = forestaPunto(cp, coltivato);
  // Paludi (richiesta dell'utente: «più alberatura»): gruppi di alberi palustri (ontani, salici, pioppi) sulle parti
  // asciutte fra le chiazze, più fitti lungo i margini; niente conifere.
  const VP = V.palude;
  const alberiPalude = palude > 0
    ? palude * (VP.margine * smoothstep(0.05, 0.3, palude) * (1 - smoothstep(0.6, 0.95, palude))
      + VP.gruppi * smoothstep(VP.soglia[0], VP.soglia[1], fbm(x, z, semeBordo ^ 0x51a3d2c1, VP.lunghezza, 2)))
    : 0;
  const limite = smoothstep(CLIMA.bosco + V.limiteAlberi[0], CLIMA.bosco + V.limiteAlberi[1], cp.T);
  const ripido = 1 - smoothstep(V.pendenza.alberi[0], V.pendenza.alberi[1], pf);
  const riva = distAcqua >= V.riva.celle[0] && distAcqua <= V.riva.celle[1] && cp.T > 3 ? 1 : 0;
  // Fascia del bosco ripariale lungo i fiumi (non sopra il limite degli alberi né dove fa troppo freddo).
  const fasciaF = distFiume >= 1 && distFiume <= V.fiume.fascia.length && cp.T > 3 ? V.fiume.fascia[distFiume - 1] : 0;
  const isolati = (V.isolati.base + V.isolati.umidita * cp.umidita) * (1 + 2 * coltivato) * (1 - foresta) * prato * (1 - 0.8 * sabbia);
  const asciutto = distAcqua >= 1 ? 1 : 0;
  // Il limite del bosco (copertura continua) e quello degli alberi sparsi (più basso): un albero solo regge più freddo.
  const sparsi = smoothstep(CLIMA.bosco + V.limiteSparsi[0], CLIMA.bosco + V.limiteSparsi[1], cp.T);
  D.alberi[i] = asciutto * (1 - cp.neveFissa) * (1 - cp.roccia) * (1 - 0.8 * cp.ghiaia) * ripido
    * Math.max(limite * Math.max(V.bosco.densita * foresta, riva * V.riva.densita, fasciaF * V.fiume.bosco, alberiPalude),
      sparsi * isolati);
  D.limite[i] = limite;
  // Quanto il posto regge un albero isolato, a prescindere da bosco e campi: all'asciutto, in piano, niente roccia,
  // neve, ghiaia, sabbia né deserto, con il limite degli alberi sparsi.
  D.pianta[i] = asciutto * (1 - cp.neveFissa) * (1 - cp.neve) * (1 - cp.roccia) * (1 - 0.8 * cp.ghiaia) * ripido * prato
    * (1 - 0.9 * sabbia) * sparsi;
  D.conifera[i] = Math.max(smoothstep(8, 3, cp.T), 0.6 * cp.monte) * (1 - palude);
  D.pino[i] = smoothstep(12, 16, cp.T) * smoothstep(0.55, 0.35, cp.umidita) * (1 - palude);
  D.secco[i] = VP.secco * palude + 0.15 * sabbia + 0.05 * foresta;   // legno morto: qualche albero secco anche nel bosco
  D.riva[i] = Math.max(riva * 0.8, fasciaF * 1.3, VP.riva * palude);
  // Arbusti: macchia sui pendii (dove il colore la dipinge), margini e sottobosco, prati; sopra il limite degli
  // alberi ginepri e mughi; nel secco sterpi.
  const neve = 1 - cp.neve;
  const arb = asciutto * neve * (1 - 0.7 * cp.roccia) * (1 - smoothstep(V.pendenza.arbusti[0], V.pendenza.arbusti[1], pf));
  const macchia = (1 - cp.bosco) * (1 - cp.neveFissa) * cp.macchia;
  // Mantello: cespugli nella fascia di ~15 m fuori dal bordo delle macchie di bosco (cp.margine).
  D.cespuglio[i] = arb * limite * (0.1 * macchia + 0.5 * foresta * (1 - foresta) + 0.04 * foresta + 0.008 * prato
    + 0.22 * cp.margine * (1 - coltivato));
  D.alto[i] = arb * 0.07 * smoothstep(CLIMA.bosco + 2.5, CLIMA.bosco, cp.T) * smoothstep(CLIMA.bosco - 4, CLIMA.bosco - 1.5, cp.T);
  D.sterpo[i] = arb * 0.05 * Math.min(1, sabbia + 0.5 * nordSud * (cp.umidita < 0.45 ? 1 : 0.3));
  D.canne[i] = (distAcqua >= 1 && distAcqua <= 2 && cp.T > 4 ? V.riva.canne : 0) + 0.1 * palude * asciutto;
  // Rocce: dove il colore dipinge roccia, ghiaioni e chiazze; ai piedi delle pareti; poche ovunque.
  const piede = smoothstep(30, 45, pf);
  // Frane: macchie (rumore su ~200 m) ai piedi dei pendii ripidi in montagna e sopra il limite degli alberi, con massi
  // più fitti e più grandi (fino a ~8 m) da girarci attorno.
  const monte = Math.max(cp.alto, cp.monte);
  D.frana[i] = asciutto * smoothstep(22, 38, pf) * monte * smoothstep(0.05, 0.35, fbm(x, z, semeBordo ^ 0x1b873593, 200, 2));
  const sponda = distAcqua >= 1 && distAcqua <= 2 ? 1 : 0;           // ghiaia e sassi sulle rive
  // Rive dei fiumi (richiesta dell'utente: «pietre di diverse dimensioni lungo gli argini, senza esagerare»): in più
  // della sponda generica, sassi, ciottoli e qualche masso; di più sulla prima cella.
  const rivaF = distFiume === 1 ? 1 : distFiume === 2 ? 0.5 : 0;
  D.sasso[i] = asciutto * (1 - 0.7 * cp.neve) * (0.015 + 0.25 * cp.roccia + 1.4 * cp.ghiaia + 0.15 * piede + 0.12 * monte
    + 0.3 * D.frana[i] + 0.2 * sponda + V.fiume.sassi * rivaF);
  D.masso[i] = asciutto * (1 - 0.5 * cp.neve) * (0.015 + 2 * cp.ghiaia + 0.3 * cp.roccia * cp.alto + 0.25 * piede
    + 0.05 * monte + 0.7 * D.frana[i] + V.fiume.massi * rivaF);
  D.ciottolo[i] = asciutto * (1 - 0.8 * cp.neve) * Math.min(0.5, 0.02 + 0.3 * cp.roccia + 1.2 * cp.ghiaia + 0.15 * monte
    + 0.2 * piede + 0.35 * sponda + V.fiume.ciottoli * rivaF) * V.vicino.ciottolo;
  // Nel fango della palude pochi sassi: le rive delle chiazze non sono greti.
  if (palude > 0) { const via = 1 - 0.85 * palude; D.sasso[i] *= via; D.masso[i] *= via; D.ciottolo[i] *= via; }
  D.affioramento[i] = asciutto * (0.7 * cp.chiazze + 0.1 * cp.roccia);
  // Rupi e guglie: sulle pareti (pendenza fine oltre ~40°) della landa e della roccia di montagna.
  const RP = ROCCE_PARETE, dura = Math.max(landa, cp.roccia);
  D.rupe[i] = asciutto * (1 - 0.6 * cp.neveFissa) * dura * smoothstep(RP.pendenza[0], RP.pendenza[1], pf) * RP.densita;
  D.guglia[i] = D.rupe[i] * RP.guglie;
  D.tronco[i] = asciutto * (0.06 * foresta + V.fiume.tronchi * fasciaF) * limite;
  // Mucchietti di legna: dove fa freddo (vicino o sopra il limite degli alberi, neve, roccia, montagna) o è arido, e
  // intorno la legna non basta per un fuoco. `legnaQui`: la legna del posto in frazioni della soglia di LEGNA (3 alberi
  // o 6 arbusti in un cerchio di 50 m: ~0,014 alberi per cella di 6 m, ~0,012 arbusti per cella di 4 m).
  {
    const M = MUCCHI, legnaQui = D.alberi[i] / 0.014 + (D.cespuglio[i] + D.alto[i] + D.sterpo[i]) / 0.012;
    const freddo = Math.max(cp.neveFissa, cp.monte, cp.alto, smoothstep(CLIMA.bosco + M.freddo[0], CLIMA.bosco + M.freddo[1], cp.T));
    const duro = Math.max(freddo, sabbia);
    D.mucchio[i] = asciutto * M.probabilita * duro * (1 - smoothstep(M.legna[0], M.legna[1], legnaQui));
  }
  D.ramo[i] = asciutto * (0.03 * foresta + V.fiume.rami * fasciaF) * (1 - cp.neve);
  // Vicino al cavaliere (erbaAttorno): ciuffi d'erba nei prati, felci nel sottobosco umido. E per il suolo (shader del
  // terreno): quanto bosco c'è sopra (lettiera).
  D.foresta[i] = foresta * limite * (1 - cp.roccia);
  D.erba[i] = asciutto * neve * (1 - cp.roccia) * Math.max(0, 1 - 2 * cp.ghiaia) * (1 - 0.95 * foresta) * (1 - 0.7 * sabbia)
    * (1 - smoothstep(38, 46, pf)) * V.vicino.erba;
  D.felce[i] = asciutto * neve * foresta * limite * smoothstep(0.3, 0.55, cp.umidita) * V.vicino.felce;
  // Campi coltivati: in piano, all'asciutto (non sulle rive), senza roccia, neve, ghiaia, sabbia né palude.
  const K = CAMPI_COLTIVATI;
  let campo = coltivato > 0 && distAcqua >= 3
    ? smoothstep(K.coltivato[0], K.coltivato[1], coltivato) * (1 - smoothstep(K.pendenza[0], K.pendenza[1], pf))
      * prato * (1 - cp.neve) * (1 - sabbia) * (1 - palude)
    : 0;
  D.campo[i] = campo;
  if (campo > 0) {
    // Netto: lo shader disegna un appezzamento già da campo ≈ 0,12–0,7 (soglia per appezzamento).
    const via = 1 - K.oggetti * smoothstep(0.05, 0.35, campo);
    for (const k of ['alberi', 'cespuglio', 'alto', 'sterpo', 'sasso', 'masso', 'affioramento', 'tronco', 'ramo', 'ciottolo']) D[k][i] *= via;
    D.erba[i] *= 1 - K.erba * campo;
  }
}

/**
 * Oggetti del blocco.
 * @param {object} o
 * @param {Float32Array} o.heights  quote dei vertici (riga per riga da nord), griglia quadrata cols × cols
 * @param {number} o.cols  @param {number} o.cell  passo dei vertici (m)
 * @param {number} o.cx  @param {number} o.cz  centro del blocco nel mondo (m; per i blocchi del mondo multiplo di cell)
 * @param {{fiume: Float32Array, lago: Float32Array}|null} o.acqua  pelo dell'acqua per vertice (NaN = asciutto)
 * @param {Function} o.copertura  coperturaMondo(carta) o coperturaTavullia()
 * @param {number} o.seme  seme del mondo
 * @param {Array} o.piani  terrapieni (come carta.luoghi[].piani, coordinate del mondo): niente oggetti dentro né sulla scarpata
 * @param {object} [o.carta]  la Carta, per le strade (distanzaStrada, dopo generaScena); senza, niente strade
 * @param {boolean} [o.mare]  true: sotto quota 0,3 m è mare
 * @returns {{ tipi: Object<string, {dati: Float32Array, n: number, gruppo: string}>, ms: number, msCampi: number }}
 */
export function posizionaVegetazione(o) {
  return finisci(posizionaVegetazioneAPezzi(o, Infinity));
}

/** Porta a termine un generatore «a pezzi» e ne restituisce il risultato. */
export function finisci(g) {
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

/**
 * Stesso lavoro di posizionaVegetazione, a pezzi (passo 9 di M7, blocco che segue il cavaliere): un generatore che fa
 * `yield` ogni ~`budget` ms di lavoro e alla fine restituisce (`return`) lo stesso risultato. `ms` conta solo il lavoro,
 * non le pause tra un pezzo e l'altro. Con budget Infinity non si ferma mai (posizionaVegetazione).
 */
export function* posizionaVegetazioneAPezzi(o, budget = 2.5) {
  const t0 = performance.now();
  let tPezzo = t0, attesa = 0;
  const stanco = () => performance.now() - tPezzo > budget;
  function* pausa() { const ty = performance.now(); yield; tPezzo = performance.now(); attesa += tPezzo - ty; }
  const { heights, cols, cell, cx, cz, copertura, seme } = o;
  const V = VEGETAZIONE, n = cols * cols, half = cell * (cols - 1) / 2;
  const H = (c, r) => heights[(r < 0 ? 0 : r >= cols ? cols - 1 : r) * cols + (c < 0 ? 0 : c >= cols ? cols - 1 : c)];

  // Acqua: vertici bagnati (alveo dei fiumi e dei torrenti, laghi, mare) e distanza in celle (8 vicini).
  const dist = new Uint8Array(n).fill(V.acquaCelle);
  const coda = [];
  for (let i = 0; i < n; i++) {
    const h = heights[i];
    const f = o.acqua ? o.acqua.fiume[i] : NaN, l = o.acqua ? o.acqua.lago[i] : NaN;
    // Chiazze d'acqua delle paludi: acqua solo dove è più fonda di `VEGETAZIONE.palude.fonda` (ontani e salici stanno
    // anche nell'acqua bassa, sui dossi del fondo colmato).
    const pa = o.acqua?.palude ? o.acqua.palude[i] : NaN;
    if ((o.mare && h < 0.3) || f > h - 0.05 || l > h - 0.05 || pa > h + V.palude.fonda) { dist[i] = 0; coda.push(i); }
  }
  for (let q = 0; q < coda.length; q++) {
    const i = coda[q], d = dist[i] + 1;
    if (d >= V.acquaCelle) continue;
    const r = (i / cols) | 0, c = i - r * cols;
    for (let b = -1; b <= 1; b++) {
      for (let a = -1; a <= 1; a++) {
        const rr = r + b, cc = c + a;
        if (rr < 0 || cc < 0 || rr >= cols || cc >= cols) continue;
        const j = rr * cols + cc;
        if (dist[j] > d) { dist[j] = d; coda.push(j); }
      }
    }
  }

  if (stanco()) yield* pausa();
  // Distanza (in celle, fino a 3) dai soli fiumi: rive e alvei con sassi e massi (non laghi e mare).
  const DF = V.fiume.fascia.length + 1;
  const distFiume = new Uint8Array(n).fill(DF);
  if (o.acqua) {
    const cf = [];
    for (let i = 0; i < n; i++) {
      if (o.acqua.fiume[i] > heights[i] - 0.05 && !(o.acqua.lago[i] > heights[i] - 0.05)) { distFiume[i] = 0; cf.push(i); }
    }
    for (let q = 0; q < cf.length; q++) {
      const i = cf[q], d = distFiume[i] + 1;
      if (d >= DF) continue;
      const r = (i / cols) | 0, c = i - r * cols;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const rr = r + b, cc = c + a;
        if (rr < 0 || cc < 0 || rr >= cols || cc >= cols) continue;
        const j = rr * cols + cc;
        if (distFiume[j] > d) { distFiume[j] = d; cf.push(j); }
      }
    }
  }

  if (stanco()) yield* pausa();
  // Densità per vertice.
  const D = {};
  for (const k of CAMPI) D[k] = new Float32Array(n);
  const kz = Math.max(1, Math.round(COPERTURA.scalaPendenza / (2 * cell)));   // pendenza di zona, come il colore
  const semeBordo = derivaSeme(seme, 401), semeCampagna = derivaSeme(seme, 402);
  const luoghi = o.carta ? centriCampagna(o.carta) : null;
  for (let r = 0; r < cols; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const sx = (H(c + kz, r) - H(c - kz, r)) / (2 * kz * cell), sz = (H(c, r + kz) - H(c, r - kz)) / (2 * kz * cell);
      const pend = Math.atan(Math.hypot(sx, sz)) * 180 / Math.PI;
      const fx = (H(c + 1, r) - H(c - 1, r)) / (2 * cell), fz = (H(c, r + 1) - H(c, r - 1)) / (2 * cell);
      const pf = Math.atan(Math.hypot(fx, fz)) * 180 / Math.PI;
      const x = cx - half + c * cell, z = cz - half + r * cell;
      copertura(_cop, x, z, heights[i], pend);
      densitaVertice(_cop, pend, pf, dist[i], x, z, semeBordo, D, i, coltivatoIn(luoghi, x, z, semeCampagna), distFiume[i],
        o.carta ? pesoLanda(o.carta, x, z) : 0);
      if ((c & 63) === 63 && stanco()) yield* pausa();
    }
  }
  // Canneti nell'acqua bassa delle paludi (fino a `canneProfondo` m) e sulla riva delle chiazze.
  if (o.acqua?.palude) {
    const VP = V.palude, PA = o.acqua.palude;
    for (let i = 0; i < n; i++) {
      const fondo = PA[i] - heights[i];
      if (fondo > -0.05 && fondo < VP.canneProfondo) D.canne[i] = Math.max(D.canne[i], VP.canne);
    }
  }
  const msCampi = performance.now() - t0 - attesa;

  // Lettura dei campi in un punto locale: bilineare sui vertici; quota e pendenza sul triangolo disegnato.
  let _c = 0, _r = 0, _u = 0, _v = 0;
  const trova = (lx, lz) => {
    let fx = (lx + half) / cell, fz = (lz + half) / cell;
    fx = fx < 0 ? 0 : fx > cols - 1 ? cols - 1 : fx;
    fz = fz < 0 ? 0 : fz > cols - 1 ? cols - 1 : fz;
    _c = Math.min(Math.floor(fx), cols - 2); _r = Math.min(Math.floor(fz), cols - 2);
    _u = fx - _c; _v = fz - _r;
  };
  const campo = (A) => {
    const i = _r * cols + _c;
    return (A[i] * (1 - _u) + A[i + 1] * _u) * (1 - _v) + (A[i + cols] * (1 - _u) + A[i + cols + 1] * _u) * _v;
  };
  // Con le celle fini lungo le strade (o.fine, scena.js MAGLIA_FINE) la quota è quella della maglia disegnata.
  const maglia = o.fine ? { heights, n: cols, cell, half, fine: o.fine } : null;
  const quota = () => {
    if (maglia) return quotaMaglia(maglia, -half + (_c + _u) * cell, -half + (_r + _v) * cell);
    const i = _r * cols + _c, a = heights[i], b = heights[i + 1], d = heights[i + cols], e = heights[i + cols + 1];
    return _u + _v <= 1 ? a + (b - a) * _u + (d - a) * _v : e + (d - e) * (1 - _u) + (b - e) * (1 - _v);
  };
  const pendenzaFine = () => {
    const i = _r * cols + _c, a = heights[i], b = heights[i + 1], d = heights[i + cols], e = heights[i + cols + 1];
    const gx = _u + _v <= 1 ? (b - a) / cell : (e - d) / cell, gz = _u + _v <= 1 ? (d - a) / cell : (e - b) / cell;
    return Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
  };
  const asciutta = () => {                // i 4 vertici della cella fuori dall'acqua
    const i = _r * cols + _c;
    return dist[i] > 0 && dist[i + 1] > 0 && dist[i + cols] > 0 && dist[i + cols + 1] > 0;
  };

  // Terrapieni: distanza (m) oltre la scarpata del piano più vicino (negativa dentro piano o scarpata).
  const piani = (o.piani || []).filter((p) => {
    const R = Math.max(p.a, p.b) + p.s + V.spianata;
    return Math.abs(p.cx - cx) < half + R && Math.abs(p.cz - cz) < half + R;
  });
  const oltreScarpata = (X, Z) => {
    let m = Infinity;
    for (const p of piani) {
      const d = distanzaPiano(p, X, Z) - p.s;
      if (d < m) m = d;
    }
    return m;
  };

  // Strade: metri oltre il bordo della carreggiata (Infinity se nessuna strada vicina).
  const _st = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' };   // usato anche per i campi
  const oltreStrada = o.carta?.strade ? (X, Z) => { distanzaStrada(o.carta, X, Z, _st); return _st.d - _st.semi; } : () => Infinity;
  /** Vegetazione alta ai lati della strada: niente entro `libero`, poi sempre più fitta fino a `radi`. */
  const lontanoDaStrada = (X, Z, ix, iz, sm) => {
    const m = oltreStrada(X, Z);
    if (m >= V.strada.radi) return true;
    if (m < V.strada.libero) return false;
    return hash2(ix, iz, sm ^ 0x5be0cd19) / 4294967296 < (m - V.strada.libero) / (V.strada.radi - V.strada.libero);
  };

  // Case fuori dal borgo (CASE_CAMPAGNA) in questo blocco, tolte quelle che la strada fine tocca. Attorno: aia libera
  // (densità di tutti gli oggetti a zero), poi orto (vedi aCampi); niente siepi né muretti.
  const KC = CASE_CAMPAGNA;
  const caseQui = o.carta ? caseCampagna(o.carta).filter((k) => Math.abs(k.x - cx) < half + 60 && Math.abs(k.z - cz) < half + 60
    && oltreStrada(k.x, k.z) >= KC.strada) : [];
  if (stanco()) yield* pausa();
  const dCasa = (X, Z) => { let m = Infinity; for (const k of caseQui) { const d = Math.hypot(X - k.x, Z - k.z); if (d < m) m = d; } return m; };
  if (caseQui.length) {
    for (let i = 0; i < n; i++) {
      const r = (i / cols) | 0, c = i - r * cols;
      if ((c & 63) === 0 && stanco()) yield* pausa();
      const d = dCasa(cx - half + c * cell, cz - half + r * cell);
      if (d >= KC.aia[1]) continue;
      const f = smoothstep(KC.aia[0], KC.aia[1], d);
      for (const k of CAMPI) if (k !== 'campo' && k !== 'foresta' && k !== 'limite' && k !== 'conifera' && k !== 'pino'
        && k !== 'secco' && k !== 'riva' && k !== 'frana') D[k][i] *= f;
    }
  }

  if (stanco()) yield* pausa();
  const buffer = {};
  for (const t of TIPI) buffer[t.nome] = [];
  const emetti = (t, ix, iz, sm, lx, lz, y, fattoreScala) => {
    const h = hash2(ix, iz, sm ^ 0x2545f491);
    const s = t.scala[0] + (t.scala[1] - t.scala[0]) * ((h & 0xffff) / 65536) ** (t.curva || 1);
    buffer[t.nome].push(lx, y, lz, s * fattoreScala, ((h >>> 16) & 0x3ff) / 1024 * 2 * Math.PI, (h >>> 26) / 64);
  };

  // Una griglia del mondo di passo P: chiama f(ix, iz, X, Z, lx, lz, u) per ogni cella con il suo punto spostato.
  // Generatore: si ferma tra una riga e l'altra quando il pezzo ha esaurito il tempo (si usa con yield*).
  function* griglia(P, sm, f) {
    const i0 = Math.ceil((cx - half) / P) - 1, i1 = Math.floor((cx + half) / P);
    const j0 = Math.ceil((cz - half) / P) - 1, j1 = Math.floor((cz + half) / P);
    for (let iz = j0; iz <= j1; iz++) {
      for (let ix = i0; ix <= i1; ix++) {
        const u = hash2(ix, iz, sm) / 4294967296;
        const hj = hash2(ix, iz, sm ^ 0x9e3779b9);
        const X = (ix + (hj & 0xffff) / 65536) * P, Z = (iz + (hj >>> 16) / 65536) * P;
        const lx = X - cx, lz = Z - cz;
        if (lx < -half || lx > half || lz < -half || lz > half) continue;
        f(ix, iz, X, Z, lx, lz, u);
        if ((ix & 127) === 127 && stanco()) yield* pausa();
      }
      if (stanco()) yield* pausa();
    }
  }

  if (stanco()) yield* pausa();
  // Orientamento dei campi: lungo il verso del luogo più vicino con campagna (i solchi seguono il borgo).
  let campi = null, dMin = Infinity;
  for (const c of luoghi?.lista || []) {
    const d = Math.hypot(c.x - cx, c.z - cz);
    if (d > c.e + half * 1.5 || d >= dMin) continue;
    dMin = d;
    campi = campiDelLuogo(c.o, c.R);
  }
  // Coordinate dei campi per vertice (PARCELLE): q lungo e di traverso al verso del borgo, piegate; terza
  // componente: vicinanza della casa isolata (CASE_CAMPAGNA.vicino − distanza, ≥ 0); quarta: metri oltre il margine
  // della strada più vicina (al più `strada.lontano`). Lo shader le interpola sui triangoli come qui sotto `triangolo`,
  // così siepi e muretti oggetto stanno sui bordi che lo shader dipinge. Prima degli oggetti: servono agli incolti.
  const PC = PARCELLE;
  const sP1 = derivaSeme(seme, 403), sP2 = derivaSeme(seme, 404);
  let aCampi = null, fondi = null;
  if (campi) {
    // Fondi coltivati (richiesta dell'utente: niente campi tagliati a casaccio dove la campagna finisce): un fondo è
    // coltivato per intero o per niente, se in 4 × 3 punti dentro di lui la campagna (CAMPI_COLTIVATI: quanta, in
    // piano, all'asciutto) c'è sempre e in media supera la sua soglia (sogliaFondo). Solo funzioni del mondo: blocchi vicini uguali. Lo
    // shader legge la stessa tabella (texture uFondi); il campo per vertice toglie solo acqua, rive e terrapieni.
    const B = PC.banda, Q = { x: 0, y: 0 }, W = { x: 0, z: 0 }, K = CAMPI_COLTIVATI;
    let qx0 = Infinity, qx1 = -Infinity, qy0 = Infinity, qy1 = -Infinity;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      qCampi(campi, cx + sx * half, cz + sz * half, sP1, sP2, Q);
      qx0 = Math.min(qx0, Q.x); qx1 = Math.max(qx1, Q.x); qy0 = Math.min(qy0, Q.y); qy1 = Math.max(qy1, Q.y);
    }
    const m = PC.piega.ampiezza + 5;
    fondi = { dati: new Uint8Array(LATO_FONDI * LATO_FONDI), i0: Math.floor((qx0 - m) / PC.fondo[0]) - 1, j0: Math.floor((qy0 - m) / B) };
    const es = { quota: 0, livello: NaN }, dP = 12;
    const adatto = (x, z) => {
      const c = smoothstep(K.coltivato[0], K.coltivato[1], coltivatoIn(luoghi, x, z, semeCampagna));
      if (c <= 0) return 0;
      const h = quotaFinale(o.carta, x, z, undefined, es);
      if (!Number.isNaN(es.livello) || h < 0.5 || !fuoriLago(o.carta, x, z, h)) return 0;
      const gx = (quotaFinale(o.carta, x + dP, z) - quotaFinale(o.carta, x - dP, z)) / (2 * dP);
      const gz = (quotaFinale(o.carta, x, z + dP) - quotaFinale(o.carta, x, z - dP)) / (2 * dP);
      const pend = Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
      return c * (1 - smoothstep(K.pendenza[0], K.pendenza[1], pend));
    };
    for (let jb = fondi.j0; jb < fondi.j0 + LATO_FONDI && jb * B <= qy1 + m; jb++) {
      if (stanco()) yield* pausa();
      const hb = hashCampi(jb, 3) / 255, L = PC.fondo[0] + (PC.fondo[1] - PC.fondo[0]) * hb, off = hb * PC.spostamento;
      for (let i = Math.max(fondi.i0, Math.floor((qx0 - m + off) / L)); i < fondi.i0 + LATO_FONDI && i * L - off <= qx1 + m; i++) {
        const u0 = i * L - off, soglia = sogliaFondo(i, jb);
        let somma = 0, ok = true;
        for (let a = 0; a < 4 && ok; a++) for (let b = 0; b < 3 && ok; b++) {
          campiAlMondo(campi, u0 + L * (0.12 + 0.253 * a), (jb + 0.2 + 0.3 * b) * B, sP1, sP2, W);
          const v = adatto(W.x, W.z);
          somma += v; ok = v > 0;
        }
        if (ok && somma / 12 > soglia) fondi.dati[(jb - fondi.j0) * LATO_FONDI + (i - fondi.i0)] = 255;
      }
    }
    aCampi = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const r = (i / cols) | 0, c = i - r * cols, x = cx - half + c * cell, z = cz - half + r * cell;
      if ((c & 63) === 0 && stanco()) yield* pausa();
      // Il vertice e gli 8 vicini: ogni triangolo che tocca un campo ha tutti i vertici calcolati.
      let serve = false;
      for (let dr = -1; dr <= 1 && !serve; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < cols && cc >= 0 && cc < cols && D.campo[rr * cols + cc] > 0) { serve = true; break; }
      }
      const dK = caseQui.length ? dCasa(x, z) : Infinity;
      if (!serve && dK > KC.vicino + cell) continue;
      qCampi(campi, x, z, sP1, sP2, Q);
      aCampi[i * 4] = Q.x;
      aCampi[i * 4 + 1] = Q.y;
      aCampi[i * 4 + 2] = Math.max(0, KC.vicino - dK);
      // Strada: i campi finiscono al margine, da tutti e due i lati con lo stesso disegno (prima ogni lato aveva
      // appezzamenti suoi e restava una seconda riga parallela alla strada: richiesta dell'utente). Dipende solo dal
      // punto: blocchi vicini uguali.
      let w = PC.strada.lontano;
      if (o.carta?.strade) {
        distanzaStrada(o.carta, x, z, _st);
        // Metri oltre la banchina erbosa (negativi dentro): la banchina cresce con la larghezza della strada.
        if (_st.d < Infinity) w = Math.min(PC.strada.lontano, _st.d - _st.semi - (PC.strada.base + PC.strada.perSemi * _st.semi));
      }
      aCampi[i * 4 + 3] = w;
    }
    // Fondi non coltivati e incolti (PARCELLE.incolti, pascolo): i campi toglievano alberi, arbusti, sassi ed erba
    // (densitaVertice): qui tornano; negli incolti i cespugli sono di più.
    const I = PC.incolti, F = {};
    for (let i = 0; i < n; i++) {
      const cv = D.campo[i];
      if (cv <= 0) continue;
      parcella(aCampi[i * 4], aCampi[i * 4 + 1], F);
      const coltivato = fondoColtivato(fondi, F.i, F.jb), incolto = coltivato && tipoFondo(F.i, F.jb, F.L, F.u0, campi.orti) === 2;
      if (coltivato && !incolto) continue;
      const via = Math.max(0.05, 1 - K.oggetti * smoothstep(0.05, 0.35, cv));
      for (const k of ['alberi', 'cespuglio', 'alto', 'sterpo', 'sasso', 'masso', 'affioramento', 'tronco', 'ramo', 'ciottolo']) D[k][i] /= via;
      D.erba[i] /= Math.max(0.05, 1 - K.erba * cv);
      if (incolto) { D.cespuglio[i] *= 1 + I.cespugli * cv; D.alto[i] *= 1 + I.cespugli * cv; }
      if ((i & 1023) === 1023 && stanco()) yield* pausa();
    }
  } else if (caseQui.length) {
    // Case lungo le strade fuori dalla campagna (CASE_CAMPAGNA.lungoStrade): niente campi, ma l'aia e l'orto sì (la
    // terza componente); le prime due sono le coordinate del mondo (lo shader ci disegna le aiuole dell'orto).
    aCampi = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const r = (i / cols) | 0, c = i - r * cols, x = cx - half + c * cell, z = cz - half + r * cell;
      if ((c & 63) === 0 && stanco()) yield* pausa();
      const dK = dCasa(x, z);
      aCampi[i * 4 + 3] = PC.strada.lontano;
      if (dK > KC.vicino + cell) continue;
      aCampi[i * 4] = x;
      aCampi[i * 4 + 1] = z;
      aCampi[i * 4 + 2] = Math.max(0, KC.vicino - dK);
    }
  }

  const T = Object.fromEntries(TIPI.map((t) => [t.nome, t]));
  // Alberi: una griglia sola; la specie si sceglie per peso con un altro hash.
  const sA = derivaSeme(seme, 410);
  const chiome = new Float32Array(n);
  yield* griglia(V.passoAlberi, sA, (ix, iz, X, Z, lx, lz, u) => {
    trova(lx, lz);
    const p = campo(D.alberi);
    if (u >= p || !asciutta()) return;
    const pf = pendenzaFine();
    if (pf > V.pendenza.alberi[1] || oltreScarpata(X, Z) < V.spianata || !lontanoDaStrada(X, Z, ix, iz, sA)) return;
    const wc = campo(D.conifera), wp = campo(D.pino), ws = campo(D.secco), wr = campo(D.riva);
    const wl = Math.max(0, 1 - wc - wp) * (1 - wr);
    const tot = wl + wc + wp + ws + wr;
    let v = (hash2(ix, iz, sA ^ 0x68e31da4) / 4294967296) * tot;
    const tipo = (v -= wr) < 0 ? T.riva : (v -= ws) < 0 ? T.secco : (v -= wc) < 0 ? T.conifera : (v -= wp) < 0 ? T.pino : T.latifoglia;
    // Margine del bosco: alberi più giovani e bassi dove il bosco sfuma nel prato.
    const fo = campo(D.foresta), giovani = 4 * fo * (1 - fo);
    const sc = (0.55 + 0.45 * campo(D.limite)) * (1 - 0.35 * giovani);
    emetti(tipo, ix, iz, sA, lx, lz, quota(), sc);
    // Chiome davvero piantate, per la lettiera: l'albero si somma ai 4 vertici vicini (bilineare).
    const gx = Math.min(cols - 1.001, (lx + half) / cell), gz = Math.min(cols - 1.001, (lz + half) / cell);
    const c0 = gx | 0, r0 = gz | 0, fx = gx - c0, fz = gz - r0, k = r0 * cols + c0;
    chiome[k] += sc * (1 - fx) * (1 - fz); chiome[k + 1] += sc * fx * (1 - fz);
    chiome[k + cols] += sc * (1 - fx) * fz; chiome[k + cols + 1] += sc * fx * fz;
  });
  // Gli altri tipi: ognuno la sua griglia.
  const regole = {
    cespuglio: D.cespuglio, 'arbusto alto': D.alto, sterpo: D.sterpo, canne: D.canne,
    sasso: D.sasso, masso: D.masso, affioramento: D.affioramento, rupe: D.rupe, guglia: D.guglia, tronco: D.tronco, ramo: D.ramo, mucchio: D.mucchio,
  };
  // Pareti con rupi e guglie (D.rupe): vertici di parete allargati di `allarga` vertici. Un masso che cade lì sopra il piede
  // della parete (segnalazione dell'utente: «massi appesi a metà parete») scende al piede, a ghiaione (VEGETAZIONE.ghiaione).
  const GH = V.ghiaione, parete = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (D.rupe[i] <= GH.soglia) continue;
    const r = (i / cols) | 0, c = i - r * cols;
    for (let b = -GH.allarga; b <= GH.allarga; b++) for (let a = -GH.allarga; a <= GH.allarga; a++) {
      const rr = r + b, cc = c + a;
      if (rr >= 0 && cc >= 0 && rr < cols && cc < cols) parete[rr * cols + cc] = 1;
    }
  }
  const sottoParete = () => {               // la cella tocca la parete?
    const i = _r * cols + _c;
    return parete[i] | parete[i + 1] | parete[i + cols] | parete[i + cols + 1];
  };
  // Piede della parete attorno alla cella: il vertice più basso entro ±`raggio` vertici (locale, quota).
  const piede = { x: 0, z: 0, h: 0 };
  const trovaPiede = () => {
    let best = Infinity, br = _r, bc = _c;
    for (let b = -GH.raggio; b <= GH.raggio + 1; b++) for (let a = -GH.raggio; a <= GH.raggio + 1; a++) {
      const rr = _r + b, cc = _c + a;
      if (rr < 0 || cc < 0 || rr >= cols || cc >= cols) continue;
      const h = heights[rr * cols + cc];
      if (h < best) { best = h; br = rr; bc = cc; }
    }
    piede.x = -half + bc * cell; piede.z = -half + br * cell; piede.h = best;
    return piede;
  };
  for (let k = 0; k < TIPI.length; k++) {
    const t = TIPI[k];
    if (t.gruppo === 'alberi') continue;
    const sm = derivaSeme(seme, 420 + k), A = regole[t.nome];
    const vegetale = t.gruppo !== 'rocce';
    yield* griglia(t.passo, sm, (ix, iz, X, Z, lx, lz, u) => {
      trova(lx, lz);
      if (u >= campo(A)) return;
      if (t.nome !== 'canne' && !asciutta()) return;
      const pf = pendenzaFine(), parete = t.nome === 'rupe' || t.nome === 'guglia';
      if (parete ? pf < ROCCE_PARETE.pendenza[0] : pf > V.pendenza.pareti) return;
      const oltre = oltreScarpata(X, Z);
      if (oltre < 0 || (vegetale && oltre < V.spianata)) return;
      if (vegetale ? !lontanoDaStrada(X, Z, ix, iz, sm) : oltreStrada(X, Z) < (t.nome === 'sasso' ? 0 : V.strada.massi)) return;
      if (parete) {
        // Salto del terreno attorno (4×4 vertici): la roccia parte dal piede e arriva all'orlo.
        let lo = Infinity, hi = -Infinity;
        for (let dr = -1; dr <= 2; dr++) for (let dc = -1; dc <= 2; dc++) {
          const rr = Math.min(cols - 1, Math.max(0, _r + dr)), cc = Math.min(cols - 1, Math.max(0, _c + dc)), h = heights[rr * cols + cc];
          if (h < lo) lo = h; if (h > hi) hi = h;
        }
        const RP = ROCCE_PARETE, salto = hi - lo, M = RP[t.nome];
        if (salto < M.salto) return;
        emetti(t, ix, iz, sm, lx, lz, lo, Math.min(M.scala[1], Math.max(M.scala[0], salto / M.alto)));
        return;
      }
      if (t.nome === 'masso') {
        const MP = V.massiPendenza;
        if (sottoParete()) {
          // Vicino a una parete: sopra il piede il masso scende al piede, a ghiaione: più fitto subito sotto la parete,
          // raro più lontano, qualche masso più grande caduto un po' più in là.
          const q0 = quota(), fr = campo(D.frana), P = trovaPiede();
          if (q0 - P.h > GH.sopra) {
            const h = hash2(ix, iz, sm ^ 0x6a09e667), v1 = (h & 0xffff) / 65536, v2 = (h >>> 16) / 65536;
            // Pochi restano sul pendio (precisazione dell'utente: ~10–15 %), appoggiati su una cenga: dove il terreno è
            // quasi piano e fuori dalla faccia della parete (nessun vertice della cella è parete), più piccoli.
            if (((h >>> 24) & 0xff) / 256 < GH.cenge && pf < GH.cengaPendenza) {
              const i = _r * cols + _c;
              if (Math.max(D.rupe[i], D.rupe[i + 1], D.rupe[i + cols], D.rupe[i + cols + 1]) <= GH.soglia) {
                emetti(t, ix, iz, sm, lx, lz, q0, GH.cengaScala * (1 + 1.2 * fr) * (1 - (1 - MP.scala) * smoothstep(MP.piena, MP.ripida, pf)));
                if (o.conta) o.conta.cenge = (o.conta.cenge ?? 0) + 1;   // misure in Node
                return;
              }
            }
            const lontano = v2 < GH.lontani;
            const d = lontano ? GH.oltre[0] + (GH.oltre[1] - GH.oltre[0]) * v1 : GH.fascia[0] + (GH.fascia[1] - GH.fascia[0]) * v1 * v1;
            let dx = P.x - lx, dz = P.z - lz, dl = Math.hypot(dx, dz);
            if (dl < 0.5) { dx = Math.cos(v2 * 40); dz = Math.sin(v2 * 40); dl = 1; }
            const ang = (v2 - 0.5) * 1.2, ca = Math.cos(ang), sa = Math.sin(ang);
            const ux = (dx * ca - dz * sa) / dl, uz = (dx * sa + dz * ca) / dl;
            const px = P.x, pz = P.z, ph = P.h;
            // Se cade su un altro gradino (o in acqua), riprova più vicino al piede.
            for (const f of [1, 0.5, 0.2]) {
              const nx = px + ux * d * f, nz = pz + uz * d * f;
              if (Math.abs(nx) > half - 1 || Math.abs(nz) > half - 1) continue;
              trova(nx, nz);
              const qn = quota(), pn = pendenzaFine();
              if (!asciutta() || qn > ph + GH.sopra || pn > MP.nessuno
                || (sottoParete() && qn - trovaPiede().h > GH.sopra)) continue;
              // Anche al piede la scala cala con la pendenza (niente massi enormi sul ghiaione ripido).
              const rid = 1 - (1 - MP.scala) * smoothstep(MP.piena, MP.ripida, pn);
              emetti(t, ix, iz, sm, nx, nz, qn, (1 + 1.2 * fr) * (lontano && f === 1 ? GH.grandi : 1) * rid);
              if (o.conta) o.conta.piede = (o.conta.piede ?? 0) + 1;
              // Ghiaione: spesso un secondo masso, più piccolo, subito sotto la parete.
              if (((h >>> 8) & 0xff) / 256 < GH.secondo) {
                const sx = px + ux * GH.fascia[0] * (1 + v2) - uz * (v1 - 0.5) * 4, sz = pz + uz * GH.fascia[0] * (1 + v2) + ux * (v1 - 0.5) * 4;
                if (Math.abs(sx) < half - 1 && Math.abs(sz) < half - 1) {
                  trova(sx, sz);
                  const qs = quota();
                  if (asciutta() && qs <= ph + GH.sopra && !(sottoParete() && qs - trovaPiede().h > GH.sopra)) {
                    emetti(t, ix + 7919, iz, sm, sx, sz, qs, 0.6 * (1 + 1.2 * fr) * (1 - (1 - MP.scala) * smoothstep(MP.piena, MP.ripida, pendenzaFine())));
                  }
                }
              }
              return;
            }
            return;
          }
        }
        const r = smoothstep(MP.piena, MP.ripida, pf);
        if (pf > MP.nessuno || u >= campo(A) * (1 - (1 - MP.quanti) * r)) return;
        emetti(t, ix, iz, sm, lx, lz, quota(), (1 + 1.2 * campo(D.frana)) * (1 - (1 - MP.scala) * r));
        return;
      }
      emetti(t, ix, iz, sm, lx, lz, quota(), 1);
    });
  }

  if (stanco()) yield* pausa();
  // Suolo per lo shader del terreno: per vertice [bosco sopra, vicinanza dell'acqua (1 nell'acqua, 0 oltre 4 celle)].
  // Niente lettiera nella spianata attorno a rocca e borgo (lì non ci sono alberi): sfuma in 30 m.
  // La lettiera segue gli alberi davvero piantati (chiome sfocate su 3×3 vertici, ~23 m), non solo la copertura:
  // dove il bosco è diradato (campagna attorno ai luoghi, margini) non restano macchie scure senza alberi sopra.
  // Bosco fitto: ~1 albero per cella di vertici (densità 0,62 su celle di 6 m) → piena da 0,7.
  // Terza componente: campi coltivati (CAMPI_COLTIVATI), fino a pochi metri dal piede delle scarpate.
  // Quarta componente: ghiaia sulle rive dei fiumi, a chiazze (richiesta dell'utente: «un po' di ghiaia sui bordi ogni
  // tanto», non sotto l'acqua).
  const suolo = new Float32Array(n * 4), sG = derivaSeme(seme, 461);
  for (let i = 0; i < n; i++) {
    const r = (i / cols) | 0, c = i - r * cols;
    const oltre = piani.length ? oltreScarpata(cx - half + c * cell, cz - half + r * cell) : Infinity;
    let somma = 0, peso = 0;
    for (let dr = -1; dr <= 1; dr++) {
      const rr = r + dr; if (rr < 0 || rr >= cols) continue;
      for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc; if (cc < 0 || cc >= cols) continue;
        const w = (dr ? 1 : 2) * (dc ? 1 : 2); somma += w * chiome[rr * cols + cc]; peso += w;
      }
    }
    const sotto = smoothstep(0.12, 0.7, somma / peso);
    suolo[i * 4] = D.foresta[i] * sotto * smoothstep(V.spianata, V.spianata + 30, oltre);
    suolo[i * 4 + 1] = dist[i] === 0 ? 1 : Math.max(0, 1 - (dist[i] - 1) / (V.acquaCelle - 1));
    suolo[i * 4 + 2] = D.campo[i] * smoothstep(2, 12, oltre)
      * (caseQui.length ? smoothstep(KC.aia[0] - 4, KC.aia[0] + 4, dCasa(cx - half + c * cell, cz - half + r * cell)) : 1);
    // Quarta componente: 1 − ghiaia (con l'attributo assente WebGL dà w = 1, cioè niente ghiaia, non tutto ghiaia).
    const dF = distFiume[i];
    suolo[i * 4 + 3] = 1;
    if (dF <= 2) {
      const G = V.fiume.ghiaia;
      suolo[i * 4 + 3] = 1 - G.celle[dF] * smoothstep(G.soglia[0], G.soglia[1],
        fbm(cx - half + c * cell, cz - half + r * cell, sG, G.lunghezza, 2));
    }
    if ((c & 63) === 63 && stanco()) yield* pausa();
  }

  // Valore di un attributo per vertice nel punto trovato (`trova`), interpolato sul triangolo come la scheda video.
  const triangolo = (A, stride, k) => {
    const i = _r * cols + _c, a = A[i * stride + k], b = A[(i + 1) * stride + k];
    const d = A[(i + cols) * stride + k], e = A[(i + cols + 1) * stride + k];
    return _u + _v <= 1 ? a + (b - a) * _u + (d - a) * _v : e + (d - e) * (1 - _u) + (b - e) * (1 - _v);
  };

  // Siepi, filari e muretti sui bordi dei fondi (richiesta dell'utente; mai tra le strisce di un fondo). Si cammina sui
  // bordi nello spazio q a passo fisso (reticolo del mondo: blocchi vicini trovano gli stessi punti), si torna al mondo
  // invertendo la piega e si tiene il punto solo se lo shader lo vede davvero su quel bordo, dentro la campagna dipinta.
  // Lati del fondo: 0 basso (lungo, dopo la carrareccia se c'è), 1 sinistra (in testa), 2 alto e 3 destra (solo gli
  // orti, chiusi tutt'attorno da muretti; gli altri fondi hanno lì il lato 0 o 1 del vicino).
  if (aCampi && campi) {
    let qx0 = Infinity, qx1 = -Infinity, qy0 = Infinity, qy1 = -Infinity;
    for (let i = 0; i < n; i++) {
      if (suolo[i * 4 + 2] <= 0.05) continue;
      const qx = aCampi[i * 4], qy = aCampi[i * 4 + 1];
      if (qx < qx0) qx0 = qx; if (qx > qx1) qx1 = qx; if (qy < qy0) qy0 = qy; if (qy > qy1) qy1 = qy;
    }
    const S = PC.siepi, M = PC.muretti, B = PC.banda, mezza = PC.carrareccia.mezza, ver = {};
    const sS = derivaSeme(seme, 406);
    const P = {};
    const alMondo = (qx, qy, out) => campiAlMondo(campi, qx, qy, sP1, sP2, out);
    // Un oggetto sul lato `lato` del fondo (i, jb) nel punto q; `linea`: dove sta il bordo (fb o fu); `eMuro`, `albero`.
    const pianta = (qx, qy, i, jb, lato, linea, F, albero, ix, iz) => {
      alMondo(qx, qy, P);
      const lx = P.x - cx, lz = P.z - cz;
      if (lx < -half || lx > half || lz < -half || lz > half) return;
      trova(lx, lz);
      if (!asciutta() || pendenzaFine() > 28) return;
      if (triangolo(aCampi, 4, 3) < PC.strada.oltre) return;                        // banchina della strada
      parcella(triangolo(aCampi, 4, 0), triangolo(aCampi, 4, 1), ver);
      if (ver.i !== i || ver.jb !== jb || Math.abs((lato & 1 ? ver.fu : ver.fb) - linea) > S.striscia[0]) return;
      if (triangolo(suolo, 4, 2) < 0.1) return;                                         // acqua, rive, terrapieni
      if (oltreScarpata(P.x, P.z) < 3 || oltreStrada(P.x, P.z) < V.strada.libero) return;
      if (dCasa(P.x, P.z) < KC.aia[1] + 2) return;
      // Muretti: attorno agli orti; vicino al luogo e alle case una parte dei lati con la siepe.
      const eMuro = F.tipo === 1 || (F.zona || triangolo(aCampi, 4, 2) > KC.vicino - KC.muretti) && muro(i, jb, lato);
      const lungo = lato & 1 ? B : F.L, lungoQui = lato & 1 ? ver.fb : ver.fu;
      if (eMuro ? Math.abs(lungoQui - varco(i, jb, lato, lungo)) < M.varco : aperturaSiepe(i, jb, lato, lungoQui)) return;
      const h = hash2(ix, iz, sS), y = quota();
      if (eMuro) {
        // Diritto: sulla linea del muretto, senza lo spostamento di traverso delle siepi; orientato lungo il bordo
        // (direzione misurata invertendo la piega mezzo metro prima e dopo).
        const dentro = lato === 0 || lato === 1 ? M.dentro : -M.dentro;
        const qxS = lato & 1 ? F.u0 + (lato === 1 ? 0 : F.L) + dentro : qx;
        const qyS = lato & 1 ? qy : (lato === 0 ? F.y0 : F.y1) + dentro;
        alMondo(qxS, qyS, P);
        const ax = P.x, az = P.z;
        alMondo(lato & 1 ? qxS : qxS + 0.5, lato & 1 ? qyS + 0.5 : qyS, P);
        const bx = P.x, bz = P.z;
        alMondo(lato & 1 ? qxS : qxS - 0.5, lato & 1 ? qyS - 0.5 : qyS, P);
        const rot = Math.atan2(-(bz - P.z), bx - P.x);
        const hm = hash2(ix, iz, sS ^ 0x6c62272e);
        buffer.muretto.push(ax - cx, y, az - cz, 0.95 + 0.15 * (hm & 0xff) / 255, rot, (hm >>> 26) / 64);
        return;
      }
      if (albero) { emetti(h & 1 ? T.riva : T.latifoglia, ix, iz, sS, lx, lz, y, 0.9); return; }
      emetti(T.siepe, ix, iz, sS, lx, lz, y, 1);
    };
    const F = {};
    for (let jb = Math.floor(qy0 / B); jb * B <= qy1; jb++) {
      if (stanco()) yield* pausa();
      const hb = hashCampi(jb, 3) / 255, L = PC.fondo[0] + (PC.fondo[1] - PC.fondo[0]) * hb, off = hb * PC.spostamento;
      F.L = L; F.y0 = jb * B + (carrareccia(jb) ? mezza : 0); F.y1 = (jb + 1) * B - (carrareccia(jb + 1) ? mezza : 0);
      for (let i = Math.floor((qx0 + off) / L); i * L - off <= qx1; i++) {
        const u0 = i * L - off;
        if (!fondoColtivato(fondi, i, jb)) continue;
        F.u0 = u0; F.tipo = tipoFondo(i, jb, L, u0, campi.orti);
        F.zona = Math.hypot(u0 + L / 2, (jb + 0.5) * B) < campi.orti + M.oltreOrti;
        const orto = F.tipo === 1;
        for (let lato = 0; lato < 4; lato++) {
          if (lato >= 2 && !orto) break;
          if (!orto && !(lato ? siepeCorta(i, jb) : siepeLunga(i, jb))) continue;
          const alb = !orto && filare(i, jb, lato), ps = alb ? S.passoFilare : S.passo;
          const d = orto ? M.dentro : S.dentro;
          if (lato & 1) {
            // Lato corto: di traverso, tra le carrarecce.
            const ul = lato === 1 ? u0 + d : u0 + L - d;
            for (let k = Math.ceil((F.y0 + 2.5) / ps); k * ps < F.y1 - 1; k++) {
              const jit = hash2(i * 2 + (lato >> 1), k, sS ^ 0x2f8b1c3d);
              pianta(ul + (orto ? 0 : ((jit & 0xff) / 255 - 0.5) * 0.5), k * ps + (((jit >>> 8) & 0xff) / 255 - 0.5) * 0.35 * ps,
                i, jb, lato, ul - u0, F, alb, i * 2 + (lato >> 1), k * 2 + 1);
            }
          } else {
            // Lato lungo: lungo il fondo, oltre le capezzagne.
            const yl = lato === 0 ? F.y0 + d : F.y1 - d;
            for (let k = Math.ceil((u0 + 1) / ps); k * ps < u0 + L - 1; k++) {
              const jit = hash2(k, jb * 2 + (lato >> 1), sS ^ 0x51ed270b);
              pianta(k * ps + ((jit & 0xff) / 255 - 0.5) * 0.35 * ps, yl + (orto ? 0 : (((jit >>> 8) & 0xff) / 255 - 0.5) * 0.5),
                i, jb, lato, yl - jb * B, F, alb, k, (jb * 2 + (lato >> 1)) * 2);
            }
          }
        }
      }
    }
  }

  if (stanco()) yield* pausa();
  // Massi erratici nei prati (non nel bosco, nei campi, vicino a strade, case e terrapieni).
  {
    const ER = V.erratici, sR = derivaSeme(seme, 462);
    yield* griglia(ER.passo, sR, (ix, iz, X, Z, lx, lz, u) => {
      if (u >= ER.probabilita) return;
      trova(lx, lz);
      if (!asciutta() || pendenzaFine() > 22 || campo(D.foresta) > 0.3 || campo(D.campo) > 0.05 || campo(D.erba) < 0.05) return;
      if (oltreScarpata(X, Z) < 10 || oltreStrada(X, Z) < 6 || dCasa(X, Z) < 30) return;
      const h = hash2(ix, iz, sR ^ 0x2545f491);
      buffer.masso.push(lx, quota(), lz, ER.scala[0] + (ER.scala[1] - ER.scala[0]) * (h & 0xffff) / 65536,
        ((h >>> 16) & 0x3ff) / 1024 * 2 * Math.PI, (h >>> 26) / 64);
    });
  }
  // Alberi lungo le strade: a tratti, fuori dal bosco (lì ci sono già), dove il posto regge un albero (D.pianta:
  // all'asciutto, in piano, niente roccia, neve, sabbia né tundra). Dentro il tratto un lato prevale, l'altro è molto
  // più rado: la strada si legge da lontano senza diventare un viale piantato (richieste dell'utente).
  if (o.carta?.strade) {
    const SR = V.stradaAlberi, sR = derivaSeme(seme, 463);
    yield* griglia(SR.passo, sR, (ix, iz, X, Z, lx, lz, u) => {
      if (u >= SR.probabilita) return;
      const m = oltreStrada(X, Z);
      if (m < SR.banda[0] || m > SR.banda[1]) return;
      // Tratto alberato (rumore su `lunghezza` m): la densità sale da soglia[0] a soglia[1], così i tratti cominciano
      // e finiscono sfumando invece che di netto.
      const tratto = smoothstep(SR.soglia[0], SR.soglia[1], fbm(X, Z, sR ^ 0x7f4a7c15, SR.lunghezza, 2));
      if (tratto <= 0) return;
      // Lato prevalente del tratto: nei tratti «a un lato solo» l'altro lato tiene solo `altroLato` della densità.
      const hL = hash2(Math.round(X / SR.lunghezza), Math.round(Z / SR.lunghezza), sR ^ 0x1b873593);
      const unLato = (hL & 0xffff) / 65536 < SR.unLato;
      const lato = _st.lato < 0 ? 1 : 0, prevale = (hL >>> 16) & 1;
      const peso = tratto * (unLato && lato !== prevale ? SR.altroLato : 1);
      if (u >= SR.probabilita * peso) return;
      trova(lx, lz);
      const regge = campo(D.pianta);
      if (!asciutta() || pendenzaFine() > 25 || campo(D.foresta) > 0.5 || regge < 0.25) return;
      if (oltreScarpata(X, Z) < 5 || dCasa(X, Z) < KC.aia[1]) return;
      // Specie: come nel bosco le conifere si contendono la cella per peso, così anche al freddo restano latifoglie
      // mescolate (prima bastava conifera > 0,6 e venivano tutte conifere, come abeti piantati in mezzo al grano).
      const h = hash2(ix, iz, sR ^ 0x68e31da4) / 4294967296;
      const wc = campo(D.conifera) * 0.7, wp = campo(D.pino) * (1 - wc);
      const tipo = h < wc ? T.conifera : h < wc + wp ? T.pino : h < wc + wp + (1 - wc - wp) * 0.45 ? T.riva : T.latifoglia;
      // Più piccoli dove il clima è al limite (alberi stentati, non fusti da bosco di pianura).
      emetti(tipo, ix, iz, sR, lx, lz, quota(), 0.75 + 0.35 * campo(D.limite) + 0.1 * regge);
    });
  }

  // Pietre nell'alveo dei fiumi (non laghi né mare): sul fondo, solo dove affiorano o restano a pelo d'acqua.
  if (o.acqua) {
    const A = V.fiume.alveo, sA = derivaSeme(seme, 460), F = o.acqua.fiume, Lg = o.acqua.lago;
    yield* griglia(A.passo, sA, (ix, iz, X, Z, lx, lz, u) => {
      trova(lx, lz);
      const i = _r * cols + _c;
      // I fiumi sono larghi uno o due vertici: il pelo è la media dei vertici bagnati della cella, e il punto è
      // nell'alveo se il fondo sta sotto.
      let pelo = 0, nb = 0;
      for (const k of [i, i + 1, i + cols, i + cols + 1]) {
        if (Lg[k] > heights[k] - 0.05) return;
        if (F[k] > heights[k] - 0.05) { pelo += F[k]; nb++; }
      }
      if (!nb) return;
      pelo /= nb;
      const fondo = quota(), prof = pelo - fondo;
      if (prof <= 0.03 || prof > A.profondita || u >= A.probabilita * (1 - 0.6 * prof / A.profondita)) return;
      // Grandezza scelta perché la pietra affiori di `affiora` m (l'acqua è quasi opaca: sommersa non si vedrebbe):
      // sassi dove l'acqua è bassa, massi dove è più fonda o a caso.
      // La cima affiora di `affiora` m: la quota della pietra si sceglie per questo (la parte sotto il pelo resta
      // nascosta dall'acqua). Altezza della cima come la mesh in vegetazione3d.js: cima del modello per unità di scala
      // (prudente) × fattore d'altezza delle rocce (0,55 + 0,7·v), meno l'affondamento delle rocce (0,15·scala).
      const h = hash2(ix, iz, sA ^ 0x2545f491), e = A.affiora[0] + (A.affiora[1] - A.affiora[0]) * (h & 0xff) / 255;
      const masso = prof > 0.45 || ((h >>> 8) & 0xff) / 256 < A.massi;
      const t = masso ? T.masso : T.sasso, v = (h >>> 26) / 64;
      const sc = masso ? 0.6 + 1.0 * ((h >>> 16) & 0xff) / 255 : 0.9 + 1.1 * ((h >>> 16) & 0xff) / 255;
      const cima = sc * ((masso ? 0.75 : 0.2) * (0.55 + 0.7 * v) - 0.15);
      const y = Math.max(fondo, pelo + e - cima);
      if (y + cima < pelo + 0.03) return;
      buffer[t.nome].push(lx, y, lz, sc, ((h >>> 4) & 0x3ff) / 1024 * 2 * Math.PI, v);
    });
  }

  const tipi = {};
  for (const t of TIPI) {
    const b = buffer[t.nome];
    tipi[t.nome] = { dati: Float32Array.from(b), n: b.length / STRIDE, gruppo: t.gruppo };
    if (stanco()) yield* pausa();
  }
  // Alberi su una griglia di 8 m (per l'anello d'erba sotto le chiome, erbaAttorno): costruita qui a pezzi. Prima si
  // costruiva alla prima richiesta d'erba, tutta in un fotogramma (misura, 18/12/2026: 62 ms fra i poderi).
  const alberiGriglia = new Map();
  const griglia8 = (X, Z) => (Math.floor(X / 8) & 0xffff) * 65536 + (Math.floor(Z / 8) & 0xffff);
  for (const nome of ['latifoglia', 'pino', 'riva', 'secco', 'conifera']) {
    const t = tipi[nome];
    if (!t) continue;
    for (let k = 0; k < t.n; k++) {
      const X1 = cx + t.dati[k * STRIDE], Z1 = cz + t.dati[k * STRIDE + 2], key = griglia8(X1, Z1);
      let l = alberiGriglia.get(key);
      if (!l) alberiGriglia.set(key, l = []);
      l.push(X1, Z1, t.dati[k * STRIDE + 3]);
      if ((k & 4095) === 4095 && stanco()) yield* pausa();
    }
  }
  /**
   * Erba, felci e ciottoli in un cerchio attorno a (lx, lz) locali, raggio per tipo ({erba, felce, ciottolo}) o unico: stesse regole (griglie del mondo, hash) del resto,
   * quindi tornando in un punto si ritrovano gli stessi ciuffi. Formato come `tipi` (STRIDE per oggetto).
   */
  const sE = derivaSeme(seme, 450), sF = derivaSeme(seme, 451), sC = derivaSeme(seme, 452), sM = derivaSeme(seme, 453), sK = derivaSeme(seme, 454);
  // `fascia` (facoltativa) [k, n]: solo la k-esima di n fasce di righe del cerchio (lavoro diviso tra fotogrammi;
  // le fasce insieme danno esattamente il cerchio intero).
  // Alberi isolati (per l'anello d'erba sotto la chioma): la griglia di 8 m costruita sopra.
  const vicinoAlbero = (X, Z) => {
    const MA = V.macchie.albero;
    let f = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = alberiGriglia.get(griglia8(X + a * 8, Z + b * 8));
      if (!l) continue;
      for (let k = 0; k < l.length; k += 3) {
        const dx = X - l[k], dz = Z - l[k + 1], s = Math.max(0.5, l[k + 2]), d2 = dx * dx + dz * dz;
        if (d2 >= MA[2] * MA[2] * s * s) continue;
        const d = Math.sqrt(d2) / s;
        f = Math.max(f, smoothstep(MA[0] * 0.5, MA[0], d) * (1 - smoothstep(MA[1], MA[2], d)));
      }
    }
    return f;
  };
  // Strada lontana? Distanza dal bordo al vertice più vicino (una volta per vertice): se è oltre la fascia più mezza
  // diagonale di cella, il punto non è nella fascia e `oltreStrada` (caro) non serve.
  const stradaVertice = new Float32Array(n).fill(NaN);
  const stradaVicina = (lim) => {
    const i = (_r + (_v > 0.5 ? 1 : 0)) * cols + _c + (_u > 0.5 ? 1 : 0);
    if (Number.isNaN(stradaVertice[i])) {
      const r = (i / cols) | 0, c = i - r * cols;
      stradaVertice[i] = oltreStrada(cx - half + c * cell, cz - half + r * cell);
    }
    return stradaVertice[i] < lim + cell * 0.71;
  };
  // Quanto erba qui rispetto a D.erba (V.macchie): rada nel prato aperto, fitta a macchie e nelle fasce.
  // `t`: il fattore che basta qui (hash / densità): vero se il fattore lo raggiunge; il conto si ferma appena è
  // raggiunto (stesso esito, meno lavoro).
  const erbaQui = (X, Z, t) => {
    const M = V.macchie, MG = M.margine;
    const T = t / (1 - M.pendioErba * smoothstep(M.pendio[0], M.pendio[1], pendenzaFine()));
    let f = M.sparsa;
    if (f >= T) return true;
    f = Math.max(f, M.fascia * (1 - smoothstep(M.riva[0], M.riva[1], campo(dist))));
    const fo = campo(D.foresta);
    f = Math.max(f, M.fascia * smoothstep(MG[0], MG[1], fo) * (1 - smoothstep(MG[2], MG[3], fo)));
    if (f >= T) return true;
    f = Math.max(f, M.fitta * smoothstep(M.soglia[0], M.soglia[1], fbm(X, Z, sE ^ 0x51ed27, M.scala, 2)));
    if (f >= T) return true;
    if (stradaVicina(M.strada[2])) {
      const os = oltreStrada(X, Z);
      if (os < M.strada[2]) f = Math.max(f, M.fascia * smoothstep(0, M.strada[0], os) * (1 - smoothstep(M.strada[1], M.strada[2], os)));
      if (f >= T) return true;
    }
    if (piani.length) {
      const op = oltreScarpata(X, Z);
      if (op < M.piede[2]) f = Math.max(f, M.fascia * (1 - smoothstep(M.piede[1], M.piede[2], op)));
      if (f >= T) return true;
    }
    if (fo < M.isolato && campo(D.alberi) > 0) f = Math.max(f, M.fascia * vicinoAlbero(X, Z));
    return f >= T;
  };
  // Ciottoli: di più sui pendii e sul bordo delle strade (terra nuda e sassi).
  const fattoreCiottoli = (X, Z) => {
    const M = V.macchie, pf = pendenzaFine();
    let f = 1 + M.ciottoliPendio * smoothstep(M.pendio[0], M.pendio[1], pf) * (1 - smoothstep(40, 46, pf));
    const os = stradaVicina(M.sentiero[1]) ? oltreStrada(X, Z) : Infinity;
    if (os < M.sentiero[1]) f += M.ciottoliSentiero * (1 - smoothstep(M.sentiero[0], M.sentiero[1], os));
    return f;
  };
  const MAX_ERBA = Math.max(V.macchie.fitta, V.macchie.fascia), MAX_CIOTTOLI = 1 + V.macchie.ciottoliPendio + V.macchie.ciottoliSentiero;
  // Cerchi [x, z, r] locali senza erba, felci né ciottoli (l'acqua dei posti naturali: liberaVegetazione).
  const senzaErba = [];
  const fuoriErba = (lx, lz) => { for (const c of senzaErba) if ((lx - c[0]) ** 2 + (lz - c[1]) ** 2 < c[2] * c[2]) return false; return true; };
  function erbaAttorno(lx0, lz0, raggi, fascia = null) {
    const esito = {};
    for (const [nome, P, sm, A] of [['erba', V.vicino.passoErba, sE, D.erba], ['felce', V.vicino.passoFelci, sF, D.felce],
      ['ciottolo', V.vicino.passoCiottoli, sC, D.ciottolo]]) {
      const b = [], r = typeof raggi === 'number' ? raggi : raggi[nome] ?? 0;
      if (r <= 0) { esito[nome] = { dati: new Float32Array(0), n: 0 }; continue; }
      const X0 = cx + lx0, Z0 = cz + lz0;
      const i0 = Math.floor((X0 - r) / P), i1 = Math.floor((X0 + r) / P);
      let j0 = Math.floor((Z0 - r) / P), j1 = Math.floor((Z0 + r) / P);
      if (fascia) {
        const nR = j1 - j0 + 1, a = j0 + Math.floor(nR * fascia[0] / fascia[1]);
        j1 = j0 + Math.floor(nR * (fascia[0] + 1) / fascia[1]) - 1; j0 = a;
      }
      for (let iz = j0; iz <= j1; iz++) {
        for (let ix = i0; ix <= i1; ix++) {
          const hj = hash2(ix, iz, sm ^ 0x9e3779b9);
          const X = (ix + (hj & 0xffff) / 65536) * P, Z = (iz + (hj >>> 16) / 65536) * P;
          const lx = X - cx, lz = Z - cz, dx = lx - lx0, dz = lz - lz0;
          if (dx * dx + dz * dz > r * r || lx < -half || lx > half || lz < -half || lz > half) continue;
          if (senzaErba.length && !fuoriErba(lx, lz)) continue;
          trova(lx, lz);
          const u = hash2(ix, iz, sm) / 4294967296, p = campo(A);
          if (nome === 'erba' ? u >= p * MAX_ERBA || !erbaQui(X, Z, u / p)
            : nome === 'ciottolo' ? u >= p * MAX_CIOTTOLI || u >= p * fattoreCiottoli(X, Z) : u >= p) continue;
          if (!asciutta()) continue;
          const oltre = oltreScarpata(X, Z);
          if (oltre < 0 || (nome === 'felce' && oltre < V.spianata)) continue;
          if (oltreStrada(X, Z) < (nome === 'felce' ? V.strada.libero : 0)) continue;
          const h = hash2(ix, iz, sm ^ 0x2545f491);
          b.push(lx, quota(), lz, 0.7 + 0.6 * ((h & 0xffff) / 65536), ((h >>> 16) & 0x3ff) / 1024 * 2 * Math.PI, (h >>> 26) / 64);
        }
      }
      esito[nome] = { dati: Float32Array.from(b), n: b.length / STRIDE };
    }
    const rM = typeof raggi === 'number' ? 0 : raggi.minuto ?? 0;
    if (rM > 0) esito.minuto = minutiAttorno(lx0, lz0, rM, fascia);
    const rC = typeof raggi === 'number' ? 0 : raggi.corta ?? 0;
    if (rC > 0) esito.corta = cortaAttorno(lx0, lz0, rC, fascia);
    return esito;
  }

  /** Erba corta (V.corta) entro r m da (lx0, lz0) locali: dati come i ciuffi d'erba (STRIDE). */
  function cortaAttorno(lx0, lz0, r, fascia) {
    const C = V.corta, P = C.passo, b = [];
    const X0 = cx + lx0, Z0 = cz + lz0;
    const i0 = Math.floor((X0 - r) / P), i1 = Math.floor((X0 + r) / P);
    let j0 = Math.floor((Z0 - r) / P), j1 = Math.floor((Z0 + r) / P);
    if (fascia) {
      const nR = j1 - j0 + 1, a = j0 + Math.floor(nR * fascia[0] / fascia[1]);
      j1 = j0 + Math.floor(nR * (fascia[0] + 1) / fascia[1]) - 1; j0 = a;
    }
    for (let iz = j0; iz <= j1; iz++) {
      for (let ix = i0; ix <= i1; ix++) {
        const hj = hash2(ix, iz, sK ^ 0x9e3779b9);
        const X = (ix + (hj & 0xffff) / 65536) * P, Z = (iz + (hj >>> 16) / 65536) * P;
        const lx = X - cx, lz = Z - cz, dx = lx - lx0, dz = lz - lz0;
        if (dx * dx + dz * dz > r * r || lx < -half || lx > half || lz < -half || lz > half) continue;
        trova(lx, lz);
        const er = smoothstep(0.03, 0.25, campo(D.erba) / V.vicino.erba);
        if (er <= 0.02 || !asciutta()) continue;
        const macchia = C.minimo + (1 - C.minimo) * smoothstep(C.contrasto[0], C.contrasto[1], fbm(X, Z, sK, C.macchia, 2));
        if (hash2(ix, iz, sK) / 4294967296 >= er * macchia) continue;
        if (oltreScarpata(X, Z) < 0 || oltreStrada(X, Z) < 0) continue;
        const h = hash2(ix, iz, sK ^ 0x2545f491);
        b.push(lx, quota(), lz, 0.7 + 0.6 * ((h & 0xffff) / 65536), ((h >>> 16) & 0x3ff) / 1024 * 2 * Math.PI, (h >>> 26) / 64);
      }
    }
    return { dati: Float32Array.from(b), n: b.length / STRIDE, corta: true };
  }

  /**
   * Oggetti minuti a terra (V.minuti) entro r m da (lx0, lz0) locali: dati per oggetto come le altre istanze (STRIDE) e
   * `forma` (MINUTI: 0 sassolino, 1 zolla, 2 rametto, 3 foglia).
   */
  function minutiAttorno(lx0, lz0, r, fascia) {
    const M = V.minuti, P = M.passo, b = [], forme = [];
    const X0 = cx + lx0, Z0 = cz + lz0;
    const i0 = Math.floor((X0 - r) / P), i1 = Math.floor((X0 + r) / P);
    let j0 = Math.floor((Z0 - r) / P), j1 = Math.floor((Z0 + r) / P);
    if (fascia) {
      const nR = j1 - j0 + 1, a = j0 + Math.floor(nR * fascia[0] / fascia[1]);
      j1 = j0 + Math.floor(nR * (fascia[0] + 1) / fascia[1]) - 1; j0 = a;
    }
    for (let iz = j0; iz <= j1; iz++) {
      for (let ix = i0; ix <= i1; ix++) {
        const hj = hash2(ix, iz, sM ^ 0x9e3779b9);
        const X = (ix + (hj & 0xffff) / 65536) * P, Z = (iz + (hj >>> 16) / 65536) * P;
        const lx = X - cx, lz = Z - cz, dx = lx - lx0, dz = lz - lz0;
        if (dx * dx + dz * dz > r * r || lx < -half || lx > half || lz < -half || lz > half) continue;
        trova(lx, lz);
        if (!asciutta()) continue;
        const fo = campo(D.foresta), er = campo(D.erba) / V.vicino.erba, ci = campo(D.ciottolo) / V.vicino.ciottolo, cm = campo(D.campo);
        const macchia = 0.2 + 1.6 * smoothstep(-0.35, 0.35, fbm(X, Z, sM, M.macchia, 2));
        const pS = (M.sassolino[0] + M.sassolino[1] * ci) * (1 - 0.6 * fo);
        const pZ = M.zolla[0] * Math.min(1, er) + M.zolla[1] * cm;
        const pR = M.rametto * fo, pF = M.foglia * fo;
        let u = hash2(ix, iz, sM) / 4294967296 / macchia, forma = -1;
        if (u < pS) forma = 0; else if ((u -= pS) < pZ) forma = 1; else if ((u -= pZ) < pR) forma = 2; else if (u - pR < pF) forma = 3;
        if (forma < 0) continue;
        if (oltreScarpata(X, Z) < 0) continue;
        if (forma > 0 && oltreStrada(X, Z) < 0) continue;            // sulla carreggiata solo sassolini
        const h = hash2(ix, iz, sM ^ 0x2545f491);
        b.push(lx, quota(), lz, 0.7 + 0.6 * ((h & 0xffff) / 65536), ((h >>> 16) & 0x3ff) / 1024 * 2 * Math.PI, (h >>> 26) / 64);
        forme.push(forma);
      }
    }
    return { dati: Float32Array.from(b), n: b.length / STRIDE, forma: Uint8Array.from(forme) };
  }

  return { tipi, ms: performance.now() - t0 - attesa, msCampi, suolo, campi, aCampi, fondi, case: caseQui, erbaAttorno,
    liberaErba: (c) => { senzaErba.push(...c); } };
}

// ─── Bosco lontano (sagome negli anelli dell'orizzonte) ──────────────────

/** Tessere dell'atlante delle sagome (js/3d/vegetazione3d.js): una per forma d'albero. */
// Una tessera per specie (richiesta dell'utente: «da una certa distanza vedo una forma, avvicinandomi si stravolge
// del tutto»): la sagoma lontana di un albero è la stessa pianta che si vede da vicino. I numeri nuovi vanno in coda
// per non rinumerare i vecchi. `latifogliaTonda` = quercia, `latifogliaOvale` = faggio.
export const SAGOME = { latifogliaTonda: 0, latifogliaOvale: 1, conifera: 2, pino: 3, riva: 4, secco: 5,
  latifogliaCastagno: 6, coniferaSlanciata: 7 };
/** Le tre latifoglie e le due conifere, nell'ordine delle varianti dei modelli (vegetazione3d.js). */
export const SAGOME_LATIFOGLIA = [SAGOME.latifogliaTonda, SAGOME.latifogliaOvale, SAGOME.latifogliaCastagno];
export const SAGOME_CONIFERA = [SAGOME.conifera, SAGOME.coniferaSlanciata];

/** Parametri del bosco lontano ([Ipotesi] da tarare guardando e misurando). */
export const BOSCO_LONTANO = {
  // Fascia lungo i fiumi: [metri oltre la sponda, probabilità] per fila; passo di base lungo il fiume (m).
  // `stretto`: semilarghezza (m) sotto cui una fila sola per lato, con la probabilità × `radoStretto`; `sposta`: spostamento
  // a caso lungo (× passo) e di traverso (m, più mezza distanza della fila); `vuoti`: parte delle celle di `vuoto` m senza alberi.
  fiumi: { passo: 12, fasce: [[4, 0.8], [12, 0.55], [22, 0.3]], stretto: 3, radoStretto: 0.6, sposta: [0.8, 4], vuoto: 70, vuoti: 0.25 },
  griglia: 50,          // m: passo della griglia grossolana su cui si valutano copertura e quota
  raggio: 3000,         // m (in quadrato, dal centro del blocco): oltre, il bosco resta un colore
  // Prestazioni (misura della sessione M1: 137 000 sagome con alpha test raddoppiavano il fotogramma): oltre `da` m
  // la densità cala fino a `fino` a `a` m.
  dirada: { da: 1300, a: 3000, fino: 0.08 },
  // La cella degli alberi cresce con la distanza (10 m al bordo del blocco, 20 m a 2 km): la densità cala come 1/d².
  // Gli alberi restano della stessa taglia di quelli del blocco (l'utente: «gli alberi lontani sono molto grandi in
  // proporzione»): prima la scala cresceva con la cella e col diradamento, fino a ×6 a 3 km.
  cella: 10,
};

/**
 * Alberi degli anelli dell'orizzonte attorno al blocco centrato in (cx, cz) del mondo: stesse regole del bosco del
 * blocco (densitaVertice, coperturaMondo) valutate su una griglia grossolana, tra il bordo del blocco (`half`) e
 * BOSCO_LONTANO.raggio. `quota(x, z)` (coordinate locali) dà la quota della superficie disegnata degli anelli.
 * @returns {{ dati: Float32Array, n: number, ms: number }}  per albero: x, quota, z (locali), scala, tessera (SAGOME)
 */
export function boscoLontano(carta, cx, cz, half, quota, stagione = 0) {
  return finisci(boscoLontanoAPezzi(carta, cx, cz, half, quota, stagione, Infinity));
}

/** boscoLontano a pezzi (come posizionaVegetazioneAPezzi): `yield` ogni ~`budget` ms, alla fine lo stesso risultato. */
export function* boscoLontanoAPezzi(carta, cx, cz, half, quota, stagione = 0, budget = 2.5) {
  const t0 = performance.now();
  let tPezzo = t0, attesa = 0;
  const stanco = () => performance.now() - tPezzo > budget;
  function* pausa() { const ty = performance.now(); yield; tPezzo = performance.now(); attesa += tPezzo - ty; }
  const B = BOSCO_LONTANO, G = B.griglia, R = B.raggio;
  const copertura = coperturaMondo(carta, stagione), semeBordo = derivaSeme(carta.seme, 401);
  const semeCampagna = derivaSeme(carta.seme, 402);
  // Griglia grossolana su [-R, R]² (locali): quote, poi densità e pesi delle specie.
  const ng = Math.ceil(2 * R / G) + 1, n = ng * ng;
  const H = new Float32Array(n);
  for (let r = 0; r < ng; r++) {
    for (let c = 0; c < ng; c++) {
      const x = -R + c * G, z = -R + r * G;
      const h = Math.max(Math.abs(x), Math.abs(z)) < half ? NaN : quota(x, z);
      H[r * ng + c] = h;
    }
    if (stanco()) yield* pausa();
  }
  const D = {};
  for (const k of CAMPI) D[k] = new Float32Array(1);
  const alb = new Float32Array(n), con = new Float32Array(n), pin = new Float32Array(n), sec = new Float32Array(n);
  const lim = new Float32Array(n);
  const Hc = (c, r) => H[Math.min(ng - 1, Math.max(0, r)) * ng + Math.min(ng - 1, Math.max(0, c))];
  for (let r = 0; r < ng; r++) {
    for (let c = 0; c < ng; c++) {
      const i = r * ng + c, h = H[i];
      if (Number.isNaN(h)) continue;
      const x = -R + c * G, z = -R + r * G;
      // Laghi e mare: niente alberi.
      if (h < 0.5 || !fuoriLago(carta, cx + x, cz + z, h)) continue;
      const hx = Hc(c + 1, r) - Hc(c - 1, r), hz = Hc(c, r + 1) - Hc(c, r - 1);
      const g = Number.isNaN(hx) || Number.isNaN(hz) ? 0 : Math.hypot(hx, hz) / (2 * G);
      const pend = Math.atan(g) * 180 / Math.PI;
      copertura(_cop, cx + x, cz + z, h, pend);
      densitaVertice(_cop, pend, pend, VEGETAZIONE.acquaCelle, cx + x, cz + z, semeBordo, D, 0,
        coltivatoIn(centriCampagna(carta), cx + x, cz + z, semeCampagna));
      alb[i] = D.alberi[0]; con[i] = D.conifera[0]; pin[i] = D.pino[0]; sec[i] = D.secco[0]; lim[i] = D.limite[0];
    }
    if (stanco()) yield* pausa();
  }
  const campo = (A, x, z) => {
    let fx = (x + R) / G, fz = (z + R) / G;
    const c = Math.min(ng - 2, Math.max(0, Math.floor(fx))), r = Math.min(ng - 2, Math.max(0, Math.floor(fz)));
    fx -= c; fz -= r;
    const i = r * ng + c;
    return (A[i] * (1 - fx) + A[i + 1] * fx) * (1 - fz) + (A[i + ng] * (1 - fx) + A[i + ng + 1] * fx) * fz;
  };
  // Alberi: bande di distanza con cella 6·2^k; dentro la banda si accetta con (cella banda / cella voluta)².
  const out = [], sA = derivaSeme(carta.seme, 470);
  for (let k = 0, d0 = half; d0 < R; k++, d0 *= 2) {
    const d1 = Math.min(R, d0 * 2), P = B.cella * 2 ** k;
    const i0 = Math.floor((cx - d1) / P), i1 = Math.ceil((cx + d1) / P);
    const j0 = Math.floor((cz - d1) / P), j1 = Math.ceil((cz + d1) / P);
    for (let iz = j0; iz <= j1; iz++) {
      for (let ix = i0; ix <= i1; ix++) {
        const hj = hash2(ix, iz, sA ^ 0x9e3779b9);
        const X = (ix + (hj & 0xffff) / 65536) * P, Z = (iz + (hj >>> 16) / 65536) * P;
        const x = X - cx, z = Z - cz, d = Math.max(Math.abs(x), Math.abs(z));
        if (d < d0 || d >= d1) continue;
        const voluta = B.cella * d / half;                       // cella «continua» a questa distanza
        const t = Math.min(1, Math.max(0, (d - B.dirada.da) / (B.dirada.a - B.dirada.da)));
        const dirada = 1 - (1 - B.dirada.fino) * t;
        const p = campo(alb, x, z) * (P / voluta) * (P / voluta) * dirada;
        if (hash2(ix, iz, sA) / 4294967296 >= p) continue;
        const y = quota(x, z);
        if (Number.isNaN(y)) continue;
        const wc = campo(con, x, z), wp = campo(pin, x, z), ws = campo(sec, x, z);
        const wl = Math.max(0, 1 - wc - wp);
        const h2 = hash2(ix, iz, sA ^ 0x68e31da4);
        let v = (h2 / 4294967296) * (wl + wc + wp + ws);
        const tessera = (v -= ws) < 0 ? SAGOME.secco : (v -= wc) < 0 ? SAGOME_CONIFERA[h2 & 1] : (v -= wp) < 0 ? SAGOME.pino
          : SAGOME_LATIFOGLIA[h2 % 3];
        // Stessa distribuzione di taglie del blocco (TIPI: [0,45, 1,45] con curva 1,4) e stesso limite degli alberi.
        const eta = 0.45 + 1.0 * (((h2 >>> 8) & 0xff) / 256) ** 1.4;
        const scala = eta * (0.55 + 0.45 * campo(lim, x, z));
        out.push(x, y, z, scala, tessera);
      }
      if (stanco()) yield* pausa();
    }
  }
  // Fascia alberata lungo i fiumi anche da lontano (richiesta dell'utente: «a grandi linee, una fascia alberata»):
  // lungo i tracciati dei fiumi fuori dal blocco, sui due lati, file di sagome di riva a `fasce` m oltre la sponda,
  // con passo che cresce con la distanza come il resto del bosco lontano. Posizioni su un reticolo del mondo (`passo`)
  // per non cambiare a ogni spostamento del blocco.
  // Correzione (segnalazione dell'utente, 18/12/2026: «filari di alberi irreali tutti uguali attaccati e in linea»): il
  // passo si contava da capo a ogni tratto del tracciato (lunghi 1–3 m), così c'era un albero per tratto, attaccato al
  // precedente. Ora il cammino lungo il fiume è continuo (`resto` da un tratto all'altro); un albero al più per cella del
  // reticolo e fascia (`visti`); spostamenti a caso lungo e di traverso (`sposta`), tratti vuoti (`vuoti`: parte delle
  // celle di `vuoto` m) e sui corsi stretti (semilarghezza sotto `stretto` m) una fila sola per lato e più rada.
  const RF = B.fiumi;
  if (RF) {
    const sF = derivaSeme(carta.seme, 471), visti = new Set();
    for (const pz of tracciatiFiumi(carta, cx, cz, half, false, R)) {
      let resto = 0;
      for (let k = 0; k + 7 < pz.length; k += 4) {
        if (stanco()) yield* pausa();
        const ax = pz[k], az = pz[k + 1], bx = pz[k + 4], bz = pz[k + 5], w = pz[k + 3];
        const lun = Math.hypot(bx - ax, bz - az);
        if (lun < 1e-3) continue;
        const tx = (bx - ax) / lun, tz = (bz - az) / lun;
        const d = Math.max(Math.abs(ax), Math.abs(az));
        const passo = Math.max(RF.passo, B.cella * d / half);
        const t = Math.min(1, Math.max(0, (d - B.dirada.da) / (B.dirada.a - B.dirada.da)));
        const dirada = 1 - (1 - B.dirada.fino) * t;
        const fasce = w < RF.stretto ? RF.fasce.slice(0, 1) : RF.fasce, rado = w < RF.stretto ? RF.radoStretto : 1;
        let u = resto;
        for (; u < lun; u += passo) {
          const px = ax + tx * u, pzz = az + tz * u;
          fasce.forEach(([dist, prob], fi) => {
            for (const lato of [-1, 1]) {
              const x0 = px - tz * lato * (w / 2 + dist), z0 = pzz + tx * lato * (w / 2 + dist);
              const ix = Math.round((cx + x0) / RF.passo), iz = Math.round((cz + z0) / RF.passo), chiave = `${ix},${iz},${fi},${lato}`;
              if (visti.has(chiave)) continue;
              visti.add(chiave);
              const h = hash2(ix, iz, sF ^ (fi * 0x9e3779b9));
              if (h / 4294967296 >= prob * dirada * rado) continue;
              if (hash2(Math.round((cx + x0) / RF.vuoto), Math.round((cz + z0) / RF.vuoto), sF ^ 0x5bd1e995) / 4294967296 < RF.vuoti) continue;
              const h2 = hash2(ix, iz, sF ^ 0x27d4eb2f), lungo = ((h2 & 0xffff) / 65536 - 0.5) * passo * RF.sposta[0];
              const trav = ((h2 >>> 16) / 65536 - 0.5) * (RF.sposta[1] + dist * 0.5);
              const x = x0 + tx * lungo - tz * lato * trav, z = z0 + tz * lungo + tx * lato * trav;
              if (Math.max(Math.abs(x), Math.abs(z)) < half || campo(lim, x, z) < 0.3) continue;
              const y = quota(x, z);
              if (Number.isNaN(y) || y < 0.5 || !fuoriLago(carta, cx + x, cz + z, y)) continue;
              const eta = 0.5 + 1.0 * (((h >>> 8) & 0xff) / 256) ** 1.4;
              out.push(x, y, z, eta * (0.55 + 0.45 * campo(lim, x, z)), h & 1 ? SAGOME.riva : SAGOME_LATIFOGLIA[(h >>> 1) % 3]);
            }
          });
        }
        resto = u - lun;
      }
    }
  }
  return { dati: Float32Array.from(out), n: out.length / 5, ms: performance.now() - t0 - attesa };
}


// ─── Legna per il fuoco del campo (viaggio di notte, docs/GDD.md §2) ─────────────────────────────────────────
// «C'è legna vicino» se entro LEGNA.raggio m ci sono almeno LEGNA.alberi alberi (anche secchi) o LEGNA.arbusti arbusti
// (cespugli, arbusti alti, sterpi, siepi): la stessa soglia della misura per bioma in docs/ESPLORAZIONE_3D.md.
export const LEGNA = {
  raggio: 50, alberi: 3, arbusti: 6, passo: 10,
  tipiAlberi: ['latifoglia', 'conifera', 'pino', 'riva', 'secco'],
  tipiArbusti: ['cespuglio', 'arbusto alto', 'sterpo', 'siepe'],
  tipiMucchi: ['mucchio'],                    // un mucchietto basta da solo
};

/**
 * Conteggio della legna di un blocco su una griglia a celle di LEGNA.passo m (coordinate locali del blocco, da −half
 * a +half): `pos` è il risultato di posizionaVegetazione. Pochi KB, da tenere accanto al blocco.
 */
export function contaLegna(pos, half) {
  const P = LEGNA.passo, n = Math.ceil((2 * half) / P) + 1;
  const alberi = new Uint16Array(n * n), arbusti = new Uint16Array(n * n), mucchi = new Uint16Array(n * n);
  const metti = (nomi, dest) => {
    for (const nm of nomi) {
      const T = pos.tipi[nm];
      if (!T) continue;
      for (let k = 0; k < T.n; k++) {
        const c = Math.floor((T.dati[k * STRIDE] + half) / P), r = Math.floor((T.dati[k * STRIDE + 2] + half) / P);
        if (c >= 0 && r >= 0 && c < n && r < n && dest[r * n + c] < 65535) dest[r * n + c]++;
      }
    }
  };
  metti(LEGNA.tipiAlberi, alberi);
  metti(LEGNA.tipiArbusti, arbusti);
  metti(LEGNA.tipiMucchi, mucchi);
  return { half, n, alberi, arbusti, mucchi };
}

/** Legna entro `raggio` m dal punto locale (x, z) del blocco: { alberi, arbusti, basta }. Fuori dal blocco: niente. */
export function legnaEntro(G, x, z, raggio = LEGNA.raggio) {
  const P = LEGNA.passo, out = { alberi: 0, arbusti: 0, mucchi: 0, basta: false };
  if (!G) return out;
  const c0 = Math.floor((x - raggio + G.half) / P), c1 = Math.floor((x + raggio + G.half) / P);
  const r0 = Math.floor((z - raggio + G.half) / P), r1 = Math.floor((z + raggio + G.half) / P);
  for (let r = Math.max(0, r0); r <= Math.min(G.n - 1, r1); r++) {
    for (let c = Math.max(0, c0); c <= Math.min(G.n - 1, c1); c++) {
      const cx = -G.half + (c + 0.5) * P, cz = -G.half + (r + 0.5) * P;      // centro della cella dentro il cerchio
      if (Math.hypot(cx - x, cz - z) > raggio) continue;
      out.alberi += G.alberi[r * G.n + c]; out.arbusti += G.arbusti[r * G.n + c]; out.mucchi += G.mucchi?.[r * G.n + c] ?? 0;
    }
  }
  out.basta = out.alberi >= LEGNA.alberi || out.arbusti >= LEGNA.arbusti || out.mucchi > 0;
  return out;
}

// ─── Alberi dentro le mura (richiesta dell'utente, 06/12/2026) ───────────
// Nei borghi, negli spazi vuoti fra le case, alberi da frutto a gruppetti e qualche grande albero isolato; nelle rocche
// 1–3 alberi vicino al palazzo o lungo le mura. Sono latifoglie come le altre (istanze dei modelli esistenti: nessuna
// chiamata di disegno in più), aggiunte alla vegetazione del blocco dopo il posizionamento. Lo spazio libero lo dicono
// rocca e borgo (`liberoAlberi(x, z)`: metri dall'ingombro più vicino che un albero non deve toccare: case, vie,
// piazza, porte, passaggi, mura; ≤ 0 fuori).
export const ALBERI_MURA = {
  griglia: 3,                                  // m: passo dei punti candidati
  borgo: {
    libero: 3.5, frutto: { scala: [0.42, 0.56], spazio: 4.5 }, grande: { scala: [1.0, 1.3], libero: 8, spazio: 11, quanti: [0, 2] },
    macchie: 22, soglia: [-0.2, 0.25], densita: 0.6, quota: 1 / 45,   // al più un albero ogni 45 m² di spazio libero
  },
  rocca: { libero: 4.5, vicino: 8, scala: [0.75, 1.05], spazio: 10, quanti: [1, 3] },
  // Villaggi (richiesta dell'utente, 07/12/2026): come il borgo, fra le case, negli orti e accanto alle vie interne,
  // un po' più fitti (paesi di campagna); ovili: al più `quanti` alberi.
  // `entro`: solo dove c'è un ingombro (case, vie, recinti) entro tanti metri: fra le case, non nel prato attorno.
  villaggio: { quota: 1 / 60, densita: 0.3, entro: 11 },
  ovile: { quota: 1 / 60, densita: 0.5, max: 3, entro: 11 },
  // Rovine (richiesta dell'utente, 13/12/2026: «vegetazione che la invade»): alberi giovani fra i muri, anche dentro
  // le case senza tetto, a `libero` m dai muri e non oltre `entro`; a volte un albero grande.
  rovina: { libero: 1.6, entro: 7, quota: 1 / 35, densita: 0.8, max: 7, macchie: 10,
    frutto: { scala: [0.35, 0.75], spazio: 3.5 }, grande: { scala: [0.85, 1.15], libero: 4, spazio: 9, quanti: [0, 1] } },
};

/** Distanza del punto dalla capsula { a, b, r } (≤ 0 dentro). */
export function distanzaCapsula(x, z, c) {
  const du = c.b[0] - c.a[0], dv = c.b[1] - c.a[1], l2 = du * du + dv * dv;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - c.a[0]) * du + (z - c.a[1]) * dv) / l2)) : 0;
  return Math.hypot(x - c.a[0] - du * t, z - c.a[1] - dv * t) - c.r;
}

/**
 * Alberi dentro le mura. `fonti`: [{ tipo: 'borgo' | 'rocca' | 'villaggio', id, libero(x, z), quota(x, z), x0, x1, z0, z1 }]
 * (coordinate del blocco). `vietati`: capsule { a, b, r } dei passaggi di tutti i luoghi (porte, rampe, accessi), che
 * nessun albero tocca (un luogo non conosce le porte dell'altro). Restituisce un elenco di { x, y, z, s, rot, v } (dati
 * di una latifoglia, STRIDE).
 */
export function alberiDentroMura(fonti, seme, vietati = []) {
  const A = ALBERI_MURA, out = [];
  for (const f of fonti) {
    const s0 = derivaSeme(seme, 600 + (f.id ?? 0) * 7 + (f.tipo === 'rocca' ? 3 : 0));
    const rnd = mulberry32(s0);
    const cand = [];
    const P = A.griglia;
    for (let z = Math.floor(f.z0 / P) * P; z <= f.z1; z += P) {
      for (let x = Math.floor(f.x0 / P) * P; x <= f.x1; x += P) {
        const h = hash2(Math.round(x / P), Math.round(z / P), s0);
        const X = x + ((h & 0xffff) / 65536 - 0.5) * P * 0.8, Z = z + ((h >>> 16) / 65536 - 0.5) * P * 0.8;
        let L = f.libero(X, Z);
        for (const c of vietati) { if (L <= 0) break; L = Math.min(L, distanzaCapsula(X, Z, c)); }
        if (L > (A[f.tipo]?.entro ?? Infinity)) continue;
        if (L >= (A[f.tipo]?.libero ?? A.borgo.libero)) cand.push({ x: X, z: Z, L, h: hash2(Math.round(x / P), Math.round(z / P), s0 ^ 0x2545f491) });
      }
    }
    if (!cand.length) continue;
    cand.sort((a, b) => a.h - b.h);              // ordine a caso, fisso
    const presi = [];
    const lontano = (x, z, d) => presi.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 >= Math.max(d, p.d) ** 2);
    const metti = (c, scala, d) => {
      const y = f.quota(c.x, c.z);
      if (!Number.isFinite(y)) return;
      presi.push({ x: c.x, z: c.z, d });
      out.push({ x: c.x, y, z: c.z, s: scala[0] + (scala[1] - scala[0]) * rnd(), rot: rnd() * 2 * Math.PI, v: rnd() });
    };
    if (f.tipo === 'rocca') {
      const R = A.rocca, n = R.quanti[0] + Math.floor(rnd() * (R.quanti[1] - R.quanti[0] + 1));
      // Vicino al palazzo o lungo le mura: i candidati con poco spazio attorno (ma abbastanza) prima.
      const vicini = cand.filter((c) => c.L <= R.vicino);
      for (const c of (vicini.length ? vicini : cand)) {
        if (presi.length >= n) break;
        if (lontano(c.x, c.z, R.spazio)) metti(c, R.scala, R.spazio);
      }
      continue;
    }
    // Borghi, villaggi e ovili: stessa regola, densità propria.
    const B = { ...A.borgo, ...(A[f.tipo] || {}) };
    // Grandi alberi isolati dove lo spazio è ampio.
    const nG = B.grande.quanti[0] + Math.floor(rnd() * (B.grande.quanti[1] - B.grande.quanti[0] + 1));
    for (const c of cand) {
      if (presi.length >= nG) break;
      if (c.L >= B.grande.libero && lontano(c.x, c.z, B.grande.spazio)) metti(c, B.grande.scala, B.grande.spazio);
    }
    // Alberi da frutto a gruppetti (macchie di rumore), al più uno ogni 1/quota m² di spazio libero.
    const max = Math.min(B.max ?? Infinity, Math.round(cand.length * P * P * B.quota));
    let frutti = 0;
    for (const c of cand) {
      if (frutti >= max) break;
      const m = smoothstep(B.soglia[0], B.soglia[1], fbm(c.x, c.z, s0, B.macchie, 2));
      if ((c.h & 0xffff) / 65536 >= B.densita * m) continue;
      if (!lontano(c.x, c.z, B.frutto.spazio)) continue;
      metti(c, B.frutto.scala, B.frutto.spazio);
      frutti++;
    }
  }
  return out;
}

/** Aggiunge gli alberi (alberiDentroMura, coordinate del blocco) alle latifoglie di `pos` (posizionaVegetazione). */
export function aggiungiAlberi(pos, alberi) {
  if (!alberi.length) return pos;
  const t = pos.tipi.latifoglia || (pos.tipi.latifoglia = { dati: new Float32Array(0), n: 0, gruppo: 'alberi' });
  const d = new Float32Array((t.n + alberi.length) * STRIDE);
  d.set(t.dati.subarray(0, t.n * STRIDE));
  alberi.forEach((a, k) => d.set([a.x, a.y, a.z, a.s, a.rot, a.v], (t.n + k) * STRIDE));
  t.dati = d;
  t.n += alberi.length;
  return pos;
}
