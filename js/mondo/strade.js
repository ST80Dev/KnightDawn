// Knight Dawn — strade e sentieri del mondo generato (piano «Strade e sentieri» in docs/ESPLORAZIONE_3D.md).
// Modulo ES senza Three.js né DOM: gira nel Worker (rete sulla Carta) e nella pagina (tracciato fine nelle Scene).
//
// Due scale, come i fiumi:
// 1. `aggiungiStrade(carta)`: la RETE sulle celle di 1 km. Nodi: porte dei borghi, valichi con le due valli,
//    abitati provvisori (siti candidati non usati, finché non ci saranno i villaggi), cime panoramiche e forcelle
//    (sentieri). Albero di copertura minimo sui costi di viaggio più gli anelli utili; i tratti si tracciano dal
//    più importante e i passi già su strada costano meno, così le strade si uniscono in tronchi comuni.
// 2. `raffinaStrade` / `spianaStrade` / `distanzaStrada`: il TRACCIATO fine nelle Scene, a tratti di ~4 km tra
//    punti fissi della rete, su una griglia di 20 m in un corridoio attorno alla rete. Oltre la pendenza massima
//    della classe il passo costa moltissimo: il percorso gira, e nascono i tornanti.
//
// Costo di un passo: lunghezza × (1 + (p / p₀)²), con p la pendenza lungo il passo: un po' di salita costa poco,
// molta salita molto (corto ma non ripido). Sulla Carta (celle di 1 km i tornanti non si vedono) un dislivello
// oltre la pendenza massima conta come la strada a tornanti che servirebbe: dislivello / p_max × `tornanti`.

import { BIOMA, ACQUA } from './carta.js';
import { quotaMondo, scavaFiumi, livelloLago, distanzaPiano, raffinaZona, quotaPiano, spianaLuoghi, quotaBase, scavaApprodi, approdiCarta, pontileScena, APPRODO_SCENA,
  terrenoRipido, distanzaAcqua } from './scena.js';
import { smoothstep, completa, fbm, derivaSeme } from './rumore.js';

// Otto vicini della Carta (come in carta.js e scena.js): spostamenti e distanze.
const V8X = [1, -1, 0, 0, 1, 1, -1, -1], V8Y = [0, 0, 1, -1, 1, -1, 1, -1];
const V8D = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
import { RAMPA_PORTA } from './luoghi.js';   // import circolare (luoghi → scena → strade): usata solo dentro le funzioni
import { villaggioIn } from './villaggi.js';  // import circolare: usata solo dentro le funzioni

export const STRADE = {
  // Classi [Ipotesi del piano, da tarare guardando]: pendenza comoda p0, massima pmax, semilarghezza (m).
  classi: {
    // banchina (m per lato): oltre la carreggiata il terreno resta alla quota della strada prima della scarpata
    // [richiesto dall'utente: «la strada scavi un piano nel rilievo», niente carreggiata inclinata di traverso]. Con
    // la griglia del blocco a 7,8 m, carreggiata + banchina ≥ ~7 m per le strade da carro: almeno una fila di
    // vertici piana per lato. Stretta per mulattiere e sentieri (non scavano terrazze).
    // Larghezze [decise con l'utente, novembre 2026]: sulla maestra due carri si incrociano e una colonna marcia in
    // 6 di fronte (7 m), sulla carrareccia due carri passano con attenzione (4,5 m); sentieri invariati. La banchina
    // della maestra scende a 4 m, così il ripiano scavato nel pendio resta largo come prima (15 m) ma è più carreggiata.
    maestra: { p0: 0.05, comodo: 0.08, pmax: 0.125, semi: 3.5, banchina: 4, nome: 'strada maestra' },
    carrareccia: { p0: 0.07, comodo: 0.11, pmax: 0.175, semi: 2.25, banchina: 4.5, nome: 'carrareccia' },
    mulattiera: { p0: 0.12, comodo: 0.11, pmax: 0.18, semi: 1.4, banchina: 1, nome: 'mulattiera' },
    sentiero: { p0: 0.12, comodo: 0.11, pmax: 0.18, semi: 0.6, banchina: 0.5, nome: 'sentiero' },
    // pmax +25 % per maestre e carrarecce (01/12/2026, richiesta dell'utente: salite più ripide nei tratti dritti, meno
    // tornanti; prima 0,10 / 0,14). Mulattiere e sentieri al più 0,18 sostenuto (segnalato dall'utente: un sentiero dritto
    // per centinaia di metri sul ripido, a cavallo non si scende; prima 0,25 / 0,45, poi +25 %).
  },
  carta: {
    tornanti: 1.2,              // un dislivello oltre pmax costa come la strada a tornanti (× questo)
    biomi: { [BIOMA.PALUDE]: 3, [BIOMA.FORESTA]: 1.15, [BIOMA.ROCCIA]: 1.6, [BIOMA.NEVE]: 3, [BIOMA.GHIACCIO]: 4, [BIOMA.SABBIA]: 1.3 },
    asprezza: 3,                // gruppi montuosi: costo × (1 + asprezza·a); pareti (a > 0,5) vietate
    // Rilievo dentro la cella [segnalato dall'utente: una strada restava su un altopiano tutto gobbe invece di
    // scendere a fondovalle]: la quota della Carta è una per km, il rilievo vero no. `ruvido`: pendenza media del
    // rilievo delle Scene (quotaMondo) su campioni a `passo` m nella cella; costo × (1 + peso·(ruvido/p0)²), al più
    // `massimo`. Nei fondovalle ~1–3 %, sugli altopiani aspri 20–40 %.
    ruvido: { campioni: 6, peso: 0.5, massimo: 25 },
    guado: 300,                 // m equivalenti per attraversare un corso d'acqua che si guada
    ponte: 600,                 // m equivalenti per un ponte nuovo: 2–4 ponti per mondo (aggirare un fiume costa poco)
    ponteEsistente: 150,
    ponteVillaggio: 6000,       // m equivalenti in più per un ponte nuovo sul tratto che collega un villaggio (M8)
    riuso: 0.55,                // passo già su strada: costo × questo
    // Strade doppie (segnalato dall'utente, 21/12/2026: «troppe strade», doppioni vicini e paralleli): un passo in una
    // cella accanto a una strada, senza starci sopra, costa × questo. La nuova strada o prende quella (riuso) o se ne
    // tiene lontana; prima le correva accanto una cella più in là e il tracciato fine le portava nella stessa valle.
    accosto: 1.5,
    abitati: { distanza: 12, massimo: 20 },   // km tra i nodi; abitati provvisori al più
    anelli: { rapporto: 1.6, entro: 25000 }, // collegamento in più se il giro sulla rete supera 1,6× il diretto
    // Strade dirette tra villaggi vicini (richiesta dell'utente: «le strade sono nate per la via più breve, con il
    // compromesso che fosse anche comoda»): fra due villaggi a distanza in [min, max] km, se il giro sulla rete supera
    // `rapporto` volte la distanza e il tracciato diretto non è più lungo di `pratico` volte, una carrareccia in più;
    // al più `perVillaggio` nuove per villaggio. Prima le coppie che risparmiano di più.
    traVillaggi: { min: 1, max: 5, rapporto: 1.8, pratico: 1.5, perVillaggio: 2 },
    // Raccordi corti (richiesta dell'utente): due strade a 1–2 km in linea d'aria che sulla rete distano più di
    // `rapporto`× (e almeno `minimo` km) si collegano con una mulattiera (sentiero in quota), se il raccordo non supera
    // `pratico`× la linea d'aria; uno per zona (`zona` km fra gli estremi di due raccordi).
    raccordiCorti: { min: 1, max: 2, rapporto: 4, minimo: 4, pratico: 1.8, zona: 3 },
    // Sfoltimento finale (segnalazione dell'utente: «troppe strade in certe zone», doppioni affiancati e scorciatoie che
    // non accorciano): dopo tutte le aggiunte, un ramo si toglie se la rete senza di lui ne collega già i capi con un
    // giro ≤ `rapporto`× la sua lunghezza (per una strada da carro, solo per strade da carro). Prima i meno comodi
    // (sentieri, poi mulattiere…; a parità i più lunghi). Mai l'unico collegamento: il giro deve esistere. Una maestra si
    // toglie solo per un giro di maestre, una carrareccia per un giro da carro (carri e cortei restano collegati).
    sfoltisci: { rapporto: 1.25 },
    // Contado (siti.js, SITI.contado): il villaggio a un'ora dalla rocca deve esserlo anche per strada. Se sulla rete il
    // giro supera `rapporto`× la linea d'aria (e `minimo` km), una carrareccia diretta dal villaggio alla porta.
    contado: { rapporto: 1.15, minimo: 2 },
    // Rocche e città (richiesta dell'utente: «connessioni libere per far risparmiare tempo di viaggio»): fra due rocche
    // entro `entro` m in linea d'aria, collegamento diretto se il giro sulla rete costa più di `rapporto`× il diretto.
    // Gli anelli sopra si fermano a 25 000 m equivalenti (~13 km in piano): fra rocche, quasi sempre più lontane, la rete
    // restava un albero (misurato su 10 semi: rete 1,5–1,7× la strada diretta possibile, 65 % delle coppie oltre 1,3×).
    rocche: { rapporto: 1.3, entro: 35000 },
    quotaMulattiera: 1500, quotaSentiero: 2100,   // m: tratti che salgono oltre diventano mulattiera / sentiero
    forcellaAltrove: 3,                          // km fra i due attacchi del sentiero di una forcella (di qua e di là)
    cime: { numero: 4, raggio: 6, quota: 1100, distanza: 10 },   // vie verso le cime panoramiche (tagliate a `quotaCime`)
    quotaCime: 2300,                             // m: la via verso una cima si ferma qui, su un alpeggio (utente: «2300/2400 ok»)
    forcellaQuota: 2500,                         // m: forcelle più alte senza sentiero (come i valichi delle Dolomiti)
    quotaCieca: 2000,                            // m: rami ciechi che salgono oltre si tolgono (potaCiechiAlti)
  },
  scena: {
    tratto: 4,                  // celle della rete tra due punti fissi (~4 km)
    cella: 20,                  // m: griglia del tracciato fine
    corridoio: 450,             // m dalla rete
    giroLargo: 6,               // × corridoio: terzo tentativo, attorno ai laghi fini che sbarrano la valle
    attrazione: 0.6,            // costo in più al bordo del corridoio (cresce col quadrato)
    mura: { oltre: 15, costo: 4 },  // scarpate dei terrapieni (+ oltre m): costo × questo (strade al largo delle mura)
    serpeggia: { ampiezza: 1, lunghezza: 600, ottave: 2, minimo: 0.35, piano: [0.05, 0.08] },   // costo × (1 + ampiezza·rumore), rumore ±1 su ~lunghezza m
    ripido: 8,                  // oltre `comodo` della classe: costo × (1 + ripido·((p − comodo)/comodo)²)
    oltre: 6,                   // oltre pmax il costo cresce di × (1 + oltre·(p − pmax)/pmax): gli strappi brevi si
                                // accettano, le salite lunghe e ripide si girano (tornanti)
    fisso: { raggio: 150, passo: 50 },   // m: il punto fisso tra due tratti si sposta sul terreno più dolce vicino
    svolta: { maestra: 600, carrareccia: 600, mulattiera: 400, sentiero: 400 },   // per classe:
                                // m equivalenti per un'inversione (180°), in proporzione per angoli minori: lati
                                // dei tornanti lunghi, niente denti di sega su un pendio uniforme. Era 60: «scale» di
                                // tornanti a 20–30 m l'uno dall'altro (richiesta dell'utente: gambe lunghe, meno tornanti).
                                // 600 per tutte faceva salire sentieri e mulattiere dritti per centinaia di metri oltre
                                // pmax (segnalato dall'utente: «in discesa a cavallo è insostenibile»): girare costava più
                                // che salire ripido. Ora il ripido costa col quadrato oltre `comodo` (`ripido`): con 400
                                // per le strade strette diagonali lunghe a mezza costa e pochi tornanti larghi.
    svoltaParete: { da: 0.58, a: 0.84, fattore: 3 },   // svolta × (1 + fattore) dove il versante vero è fra 30° e 40°+:
                                // i tornanti cadono su spalle e dossi, non a metà parete (pareti di taglio fra le gambe)
    svoltaPendenza: 4,          // × svolta in pendenza (oltre `serpeggia.piano`): scale di tornanti con apici a 30–100 m
                                // (570549, 42660,65320) → gambe lunghe in traverso; da tenere d'occhio la p95 (vedi sopra)
    troppoRipido: { fattore: 1.25, metri: 40, largo: 2 },   // ri-tracciato in un corridoio più largo (tracciaTrattoAPezzi)
    acqua: 40,                  // attraversare acqua non guadabile: × questo per metro (il ponte più corto)
    guado: 4,
    passo: 5,                   // m tra i punti del tracciato finale
    guadoDritto: [25, 15, 10],  // m di strada dritta prima e dopo l'acqua di un guado (guadiDritti): il primo che va
    liscia: [3, 2],             // media mobile ±3 punti, 2 passate (toglie i gradini senza tagliare i tornanti)
    vicinoAcqua: 120,           // m: oltre questa distanza da un corso d'acqua il punto è asciutto (mappa dell'acqua)
    rampaMargine: 6,            // m: distanza minima del tracciato dai piani della rampa lungo le mura
    parete: 0.6,                // pendenza oltre cui un passo del tracciato fine non si fa (pareti della landa, ~31°)
    portaDritta: 20,            // m: tratto dritto lungo la normale della porta di un borgo, fino alla porta
    portaCono: [8, 0.6],        // davanti a una porta: m di lato ammessi alla soglia, e quanti in più per m di distanza
    portaLargo: 90,             // m: attorno a una porta la fascia rasente alle mura costa `portaCosto` volte fuori dal cono
    portaCosto: 30,
    lisciaTerreno: 2,           // passate di media 3×3 sulle quote della griglia prima di cercare il percorso
    lisciaVera: 1,              // passate dopo cui si prende anche la pendenza «vera» (la più ripida delle due conta)
    profilo: [5, 3],            // quota della strada: media mobile ±5 punti (25 m), 3 passate
    profiloMax: 1.5,            // pendenza massima del profilo: × pmax della classe (scavi e riporti per i gradini)
    taglio: 3,                  // m: scavo o riporto massimo del profilo rispetto al terreno lisciato
    raccordoEstremi: 30,        // m: agli estremi del tratto la quota resta quella di prima (incroci, porte)
    scarpata: 0.6,              // pendenza massima delle scarpate di taglio e di riporto (~31°)
    raccordo: 18,               // m oltre il bordo entro cui il terreno segue la strada
    ritorno: 25,                // m per tornare al terreno naturale (era 10: dove la scarpata non raggiungeva il pendio
                                // il taglio si chiudeva a parete netta, a denti di sega sui triangoli da 7,8 m)
    cellaIndice: 100,
    zona: 1600,                 // m: tratti raffinati attorno al centro del blocco
    // Attraversamenti (passo 4, ponti e guadi): oltre `guado` m d'acqua un ponte (la stessa soglia del guado a piedi,
    // PROFONDITA_GUADO in main.js). Impalcato a pelo + `franco` + `francoLuce`·luce (o alle rive se più alte), rampe
    // in terra alla pendenza massima della classe. Guado: soglia di ghiaia con `acquaGuado` m d'acqua.
    attraversa: { guado: 0.9, franco: 1.5, francoLuce: 0.03, acquaGuado: 0.35, pietra: 20 },
    // Tornanti (segnalato dall'utente: «dislivello interno eccessivo che piega l'interno strada»). La ricerca su celle
    // di 20 m e la media del tracciato facevano l'apice con un raggio di 2–4 m: le due gambe a ±10 m dall'apice
    // distavano 3 m e la carreggiata si sovrapponeva a se stessa. Ora, dove la direzione gira oltre `coseno` (su ±4
    // punti), la curva è un arco di raggio `raggio` m (asse) per classe; le gambe si allargano fino a lì e tornano al
    // tracciato in `sfuma` m. L'arco è piano (piazzale: anche l'interno della curva), le gambe ripartono al più a pmax.
    tornante: { coseno: -0.7, braccio: 10, sfuma: 30, distacco: 30, raggio: { maestra: 12, carrareccia: 10, mulattiera: 6, sentiero: 3 } },
  },
};

const PEZZO = 256;                 // a pezzi: celle o passi tra un yield e l'altro
const DX = [1, -1, 0, 0, 1, 1, -1, -1, 2, 2, -2, -2, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1, 1, -1, 1, -1, 2, -2, 2, -2];
const LUNGO = DX.map((c, v) => Math.hypot(c, DY[v]));

// ─── Coda di priorità (heap binario) ───────────────────────────────────────

function nuovaCoda(capacita) {
  let K = new Int32Array(capacita), D = new Float64Array(capacita), n = 0;
  return {
    get vuota() { return n === 0; },
    get testa() { return D[0]; },
    spingi(k, d) {
      if (n === K.length) {
        const K2 = new Int32Array(n * 2), D2 = new Float64Array(n * 2);
        K2.set(K); D2.set(D); K = K2; D = D2;
      }
      let i = n++;
      while (i > 0) { const p = (i - 1) >> 1; if (D[p] <= d) break; K[i] = K[p]; D[i] = D[p]; i = p; }
      K[i] = k; D[i] = d;
    },
    togli() {
      const k = K[0], lk = K[--n], ld = D[n];
      let i = 0;
      for (;;) {
        let f = 2 * i + 1;
        if (f >= n) break;
        if (f + 1 < n && D[f + 1] < D[f]) f++;
        if (D[f] >= ld) break;
        K[i] = K[f]; D[i] = D[f]; i = f;
      }
      K[i] = lk; D[i] = ld;
      return k;
    },
  };
}

// ─── 1. Rete sulla Carta ────────────────────────────────────────────────────

// Mosse sulla Carta: le 16 della Scena più i salti dritti di 2 celle, che scavalcano un fiume largo una cella.
// Per ciascuna, le celle che la mossa sorvola (devono essere terra; un fiume grande sorvolato è un ponte).
const MX = [...DX, 2, -2, 0, 0, 2, 2, -2, -2];
const MY = [...DY, 0, 0, 2, -2, 2, -2, 2, -2];
const ML = MX.map((c, v) => Math.hypot(c, MY[v]));
const SORVOLA = MX.map((dx, v) => {
  const dy = MY[v], ax = Math.abs(dx), ay = Math.abs(dy), sx = Math.sign(dx), sy = Math.sign(dy);
  if (ax + ay <= 1) return [];
  if (ax === 1 && ay === 1) return [[sx, 0], [0, sy]];
  if (ax === 2 && ay === 1) return [[sx, 0], [sx, sy]];
  if (ax === 1 && ay === 2) return [[0, sy], [sx, sy]];
  if (ax === 2 && ay === 0) return [[sx, 0]];
  if (ax === 0 && ay === 2) return [[0, sy]];
  return [[sx, sy]];                                  // 2, 2
});

/**
 * Corso d'acqua attraversato dalla mossa i → j (mossa v): un fiume grande sorvolato (le sue celle non si
 * calpestano: si passa solo scavalcandolo, cioè con un ponte), o un torrente nella cella d'arrivo o sorvolato con la
 * corrente di traverso alla mossa (guado). Restituisce la cella con il bacino più grande, o -1.
 */
function attraversamento(carta, i, j, v) {
  const { cols, bacino, ricevente, sogliaTorrente, sogliaFiume } = carta;
  const xi = i % cols, yi = (i / cols) | 0;
  let migliore = -1;
  const prova = (k, sorvolata) => {
    if (bacino[k] < sogliaTorrente || ricevente[k] < 0) return;
    let conta = sorvolata && bacino[k] >= sogliaFiume;
    if (!conta) {
      const r = ricevente[k];
      const fx = (r % cols) - (k % cols), fy = ((r / cols) | 0) - ((k / cols) | 0);
      conta = Math.abs(MX[v] * fx + MY[v] * fy) / (ML[v] * (Math.hypot(fx, fy) || 1)) < 0.7;
    }
    if (conta && (migliore < 0 || bacino[k] > bacino[migliore])) migliore = k;
  };
  prova(j, false);
  for (const [ox, oy] of SORVOLA[v]) prova((yi + oy) * cols + xi + ox, true);
  return migliore;
}

/**
 * Laghi fini sulla Carta (segnalato dall'utente dopo i laghi di sbarramento, seme 570549 a 43,6 · 73,3 km: 6–8 strade
 * dritte attraverso un lago di ~6×4 km). La rete delle strade lavora sulle celle di 1 km e vedeva solo i laghi della
 * Carta; la ricerca fine invece scarta l'acqua, e dove il lago chiudeva il corridoio falliva e restava la linea dritta
 * della Carta. Qui la frazione di ogni cella coperta dai laghi fini (`carta.laghetti`: sbarramento e landa); oltre
 * `LAGHI_FINI.cella` la cella vale acqua per la rete e per i traghetti.
 */
export const LAGHI_FINI = { cella: 0.25, costo: 4 };
const _coperti = new WeakMap();
function coperturaLaghiFini(carta) {
  let cop = _coperti.get(carta);
  if (cop) return cop;
  const { cols, rows, cella: C } = carta;
  cop = new Float32Array(cols * rows);
  for (const l of carta.laghetti ?? []) {
    const a = l.passo * l.passo / (C * C);
    for (let q = 0; q < l.nx * l.nz; q++) {
      if (!l.d[q]) continue;
      const c = q % l.nx, r = (q - c) / l.nx;
      const x = Math.floor((l.x0 + c * l.passo) / C), y = Math.floor((l.z0 + r * l.passo) / C);
      if (x >= 0 && y >= 0 && x < cols && y < rows) cop[y * cols + x] += a;
    }
  }
  // Anche le celle col centro nell'acqua: lì la rete mette gli incroci, e il tratto finiva nel lago.
  for (let i = 0; i < cop.length; i++) {
    if (cop[i] <= 0 || cop[i] >= LAGHI_FINI.cella) continue;
    const x = (i % cols + 0.5) * C, z = (Math.floor(i / cols) + 0.5) * C, L = livelloLago(carta, x, z);
    if (!Number.isNaN(L) && L > quotaMondo(carta, x, z)) cop[i] = LAGHI_FINI.cella;
  }
  _coperti.set(carta, cop);
  return cop;
}
const lagoFine = (carta) => { const cop = coperturaLaghiFini(carta); return (i) => cop[i] >= LAGHI_FINI.cella; };

/**
 * Costi della Carta per una classe: funzione (da, a, mossa) → m equivalenti, o Infinity. Le celle dei fiumi grandi
 * non si calpestano (tranne quelle in `permesse`, i nodi): la strada li costeggia e li passa su un ponte.
 */
function costiCarta(carta, classe, stato, permesse = null, ruvido = null) {
  const { cols, quota, mare, acque, bioma, bacino, sogliaFiume, asprezza, cella } = carta;
  const C = STRADE.carta, K = STRADE.classi[classe];
  const fr = ruvido && new Float32Array(ruvido.length);
  if (fr) for (let i = 0; i < fr.length; i++) { const r = ruvido[i] / K.p0; fr[i] = Math.min(C.ruvido.massimo, 1 + C.ruvido.peso * r * r); }
  const fine = lagoFine(carta), coperta = coperturaLaghiFini(carta);
  const rows = quota.length / cols;
  // Cella accanto a una strada senza esserci sopra (una delle 8 vicine è strada).
  const accanto = (st, j) => {
    const x = j % cols, y = (j / cols) | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue;
      const u = x + a, w = y + b;
      if (u >= 0 && w >= 0 && u < cols && w < rows && st[w * cols + u]) return true;
    }
    return false;
  };
  const vietata = (i) => mare[i] || (acque && acque[i] !== ACQUA.TERRA) || fine(i) || (asprezza && asprezza[i] > 0.5);
  return (i, j, v) => {
    if (vietata(j) || (bacino[j] >= sogliaFiume && !(permesse && permesse.has(j)))) return Infinity;
    const xi = i % cols, yi = (i / cols) | 0;
    for (const [ox, oy] of SORVOLA[v]) if (vietata((yi + oy) * cols + xi + ox)) return Infinity;
    const L = ML[v] * cella, dh = Math.abs(quota[j] - quota[i]), p = dh / L;
    const Leff = p > K.pmax ? dh / K.pmax * C.tornanti : L;
    const pp = Math.min(p, K.pmax) / K.p0;
    let c = Leff * (1 + pp * pp) * (C.biomi[bioma[j]] ?? 1) * (1 + C.asprezza * (asprezza ? asprezza[j] : 0));
    if (fr) c *= 0.5 * (fr[i] + fr[j]);
    if (coperta[j] > 0) c *= 1 + LAGHI_FINI.costo * coperta[j] / LAGHI_FINI.cella;   // celle in parte nel lago: meglio girare
    if (stato && stato.strada[i] && stato.strada[j]) c *= C.riuso;
    else if (stato && C.accosto > 1 && !stato.strada[j] && accanto(stato.strada, j)) c *= C.accosto;
    // Attraversare un corso d'acqua: guado o ponte.
    const f = attraversamento(carta, i, j, v);
    if (f >= 0) c += bacino[f] < sogliaFiume ? C.guado : stato && stato.ponti.has(f) ? C.ponteEsistente : C.ponte;
    return c;
  };
}

/** Pendenza media del rilievo delle Scene dentro ogni cella (campioni a griglia, differenze tra vicini). */
function ruvidezza(carta) {
  const { cols, rows, cella, mare } = carta, m = STRADE.carta.ruvido.campioni, passo = cella / (m - 1);
  const out = new Float32Array(cols * rows), h = new Float64Array(m * m);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (mare[i]) continue;
      for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) h[b * m + a] = quotaMondo(carta, x * cella + a * passo, y * cella + b * passo);
      let s = 0;
      for (let b = 0; b < m; b++) for (let a = 0; a < m - 1; a++) s += Math.abs(h[b * m + a + 1] - h[b * m + a]) + Math.abs(h[(a + 1) * m + b] - h[a * m + b]);
      out[i] = s / (2 * m * (m - 1) * passo);
    }
  }
  return out;
}

/**
 * Dijkstra sulle celle della Carta da più sorgenti; si ferma al bersaglio se c'è, o alla prima cella per cui
 * `fermaSe(k)` è vero (M8: dal villaggio alla strada più vicina), che restituisce in `arrivo`.
 */
function cammini(carta, sorgenti, costo, bersaglio = -1, fermaSe = null) {
  const { cols, rows } = carta, n = cols * rows;
  const dist = new Float64Array(n).fill(Infinity), da = new Int32Array(n).fill(-1);
  const coda = nuovaCoda(4096);
  for (const s of sorgenti) { dist[s] = 0; coda.spingi(s, 0); }
  let arrivo = -1;
  while (!coda.vuota) {
    const d = coda.testa, k = coda.togli();
    if (d > dist[k]) continue;
    if (k === bersaglio) break;
    if (fermaSe && fermaSe(k)) { arrivo = k; break; }
    const x = k % cols, y = (k / cols) | 0;
    for (let v = 0; v < MX.length; v++) {
      const xx = x + MX[v], yy = y + MY[v];
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
      const kk = yy * cols + xx, c = costo(k, kk, v);
      if (c === Infinity) continue;
      const nd = d + c;
      if (nd < dist[kk]) { dist[kk] = nd; da[kk] = k; coda.spingi(kk, nd); }
    }
  }
  return { dist, da, arrivo };
}

function percorsoDa(da, bersaglio) {
  const p = [];
  for (let k = bersaglio; k !== -1; k = da[k]) p.push(k);
  return p.reverse();
}

/** Nodi della rete (coordinate in km della Carta, come i fiumi). */
function nodiRete(carta) {
  const { cols, rows, mare, acque, cella } = carta;
  const terra = (x, y) => {
    const i = Math.floor(y) * cols + Math.floor(x);
    if (!(x >= 0 && y >= 0 && x < cols && y < rows && !mare[i] && (!acque || acque[i] === ACQUA.TERRA))) return false;
    // Non nell'acqua di un lago fine (i nodi delle valli dei valichi stanno sul fondovalle, che un lago di sbarramento
    // può coprire: il tratto finiva in mezzo al lago).
    const L = livelloLago(carta, x * cella, y * cella);
    return Number.isNaN(L) || L <= quotaMondo(carta, x * cella, y * cella);
  };
  const nodi = [];
  const aggiungi = (x, y, tipo, extra = {}) => {
    if (!terra(x, y)) return -1;
    nodi.push({ id: nodi.length, x, y, tipo, ...extra });
    return nodi.length - 1;
  };
  for (const l of carta.luoghi ?? []) {
    const p = l.porta ?? { x: l.x, z: l.z };
    aggiungi(p.x / cella, p.z / cella, 'rocca', { luogo: l.id });
  }
  const valichi = [];
  for (const v of carta.valichi ?? []) {
    const a = aggiungi(v.x, v.y, 'valico', { valico: v.id });
    if (a < 0) continue;
    const valli = v.valli.map((w) => aggiungi(w.x, w.y, 'valle', { valico: v.id }));
    valichi.push({ nodo: a, valli: valli.filter((k) => k >= 0) });
  }
  // Villaggi (M8, js/mondo/siti.js): i grandi e poi gli altri, lontani dagli altri nodi, diventano nodi della rete
  // (al più A.massimo: il costo cresce col quadrato dei nodi); gli altri si collegano dopo con un tratto corto
  // (collegaVillaggi). Carte senza villaggi: come prima, abitati provvisori dai siti candidati delle rocche.
  const A = STRADE.carta.abitati;
  const villaggi = (carta.siti ?? []).filter((s) => s.tipo === 'villaggio')
    .sort((a, b) => (a.dimensione === b.dimensione ? a.id - b.id : a.dimensione === 'villaggio' ? -1 : 1));
  const candidati = villaggi.length ? villaggi : [...(carta.candidatiLuoghi ?? [])].sort((a, b) => b.punteggio - a.punteggio);
  let abitati = 0;
  for (const c of candidati) {
    if (abitati >= A.massimo) break;
    const x = c.x / cella, y = c.z / cella;
    if (nodi.some((n) => Math.hypot(n.x - x, n.y - y) < A.distanza)) continue;
    const extra = villaggi.length ? { sito: c.id } : { provvisorio: true };
    if (aggiungi(x, y, villaggi.length ? 'villaggio' : 'abitato', extra) >= 0) abitati++;
  }
  return { nodi, valichi };
}

/**
 * Rete delle strade sulla Carta: aggiunge `carta.strade` = { nodi, archi, ponti, info }. Ogni arco ha la classe,
 * i nodi agli estremi (o -1 per un sentiero che parte dalla rete) e il percorso in coordinate della Carta (km, come
 * i fiumi): `x`, `y` (Float32Array), primo e ultimo punto esatti sui nodi.
 */
export function aggiungiStrade(carta) {
  const t0 = performance.now();
  const { cols, rows, quota } = carta, n = cols * rows, C = STRADE.carta;
  const cellaDi = (x, y) => Math.min(rows - 1, Math.floor(y)) * cols + Math.min(cols - 1, Math.floor(x));
  const { nodi, valichi } = nodiRete(carta);
  const N = nodi.length;
  // Costi diretti tra tutti i nodi (carrareccia, senza riuso).
  const permesse = new Set(nodi.map((k) => cellaDi(k.x, k.y)));   // i nodi si raggiungono anche sui fiumi
  const ruvido = ruvidezza(carta);
  const base = costiCarta(carta, 'carrareccia', null, permesse, ruvido);
  const diretti = Array.from({ length: N }, () => new Float64Array(N).fill(Infinity));
  for (let a = 0; a < N; a++) {
    const { dist } = cammini(carta, [cellaDi(nodi[a].x, nodi[a].y)], base);
    for (let b = 0; b < N; b++) diretti[a][b] = dist[cellaDi(nodi[b].x, nodi[b].y)];
  }
  // Albero di copertura minimo (Kruskal), poi gli anelli utili.
  const coppie = [];
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (Number.isFinite(diretti[a][b])) coppie.push([diretti[a][b], a, b]);
  coppie.sort((u, v) => u[0] - v[0]);
  const padre = Array.from({ length: N }, (_, i) => i);
  const radice = (i) => (padre[i] === i ? i : (padre[i] = radice(padre[i])));
  const scelti = [];
  for (const [d, a, b] of coppie) {
    const ra = radice(a), rb = radice(b);
    if (ra === rb) continue;
    padre[ra] = rb; scelti.push([a, b]);
  }
  // Valichi: il valico si collega sempre alle sue due valli (è la via tra le valli).
  for (const v of valichi) for (const w of v.valli) if (!scelti.some(([a, b]) => (a === v.nodo && b === w) || (a === w && b === v.nodo))) scelti.push([v.nodo, w]);
  const sulGrafo = () => {                            // distanze sul grafo dei collegamenti scelti (Floyd)
    const D = Array.from({ length: N }, (_, a) => Float64Array.from({ length: N }, (_, b) => (a === b ? 0 : Infinity)));
    for (const [a, b] of scelti) D[a][b] = D[b][a] = Math.min(D[a][b], diretti[a][b]);
    for (let k = 0; k < N; k++) for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) if (D[a][k] + D[k][b] < D[a][b]) D[a][b] = D[a][k] + D[k][b];
    return D;
  };
  let G = sulGrafo();
  for (const [d, a, b] of coppie) {
    if (d > C.anelli.entro) break;
    if (G[a][b] > C.anelli.rapporto * d) { scelti.push([a, b]); G = sulGrafo(); }
  }
  // Carrarecce, non maestre: le maestre restano l'ossatura (con le scorciatoie come maestre i km di maestra
  // triplicavano, 312 → 833 sul seme 570549, e con loro i ripiani larghi 15 m).
  const cella = carta.cella, aggiunte = new Set();
  for (const [d, a, b] of coppie) {
    if (nodi[a].tipo !== 'rocca' || nodi[b].tipo !== 'rocca') continue;
    if (Math.hypot(nodi[a].x - nodi[b].x, nodi[a].y - nodi[b].y) * cella > C.rocche.entro) continue;
    if (G[a][b] > C.rocche.rapporto * d) { scelti.push([a, b]); aggiunte.add(a * N + b); G = sulGrafo(); }
  }
  // Classe: tra rocche e valichi strade maestre, il resto carrarecce; poi la quota decide mulattiere e sentieri.
  const importante = (k) => nodi[k].tipo === 'rocca' || nodi[k].tipo === 'valico';
  const ordine = scelti.map(([a, b]) => ({ a, b, classe: importante(a) && importante(b) && !aggiunte.has(a * N + b) ? 'maestra' : 'carrareccia', d: diretti[a][b], diretta: aggiunte.has(a * N + b) }))
    .sort((u, v) => (u.classe === v.classe ? u.d - v.d : u.classe === 'maestra' ? -1 : 1));
  const stato = { strada: new Uint8Array(n), ponti: new Set() };
  const archi = [], ponti = [], origine = [];        // origine: da quale aggiunta viene ogni arco (per le misure)
  let guadi = 0;
  const registra = (celle, classe, da, a, inizio, fine) => {
    for (let s = 1; s < celle.length; s++) {
      const i = celle[s - 1], j = celle[s];
      const v = MX.findIndex((dx, w) => dx === (j % cols) - (i % cols) && MY[w] === ((j / cols) | 0) - ((i / cols) | 0));
      if (v < 0) continue;
      // Ponti e guadi: dove il passo attraversa un corso d'acqua (stessa regola del costo).
      const f = attraversamento(carta, i, j, v);
      if (f < 0) continue;
      if (carta.bacino[f] >= carta.sogliaFiume) {
        if (!stato.ponti.has(f)) { stato.ponti.add(f); ponti.push({ x: (f % cols) + 0.5, y: ((f / cols) | 0) + 0.5, bacino: carta.bacino[f] }); }
      } else guadi++;
    }
    for (const k of celle) stato.strada[k] = 1;
    const x = new Float32Array(celle.length), y = new Float32Array(celle.length);
    celle.forEach((k, s) => { x[s] = (k % cols) + 0.5; y[s] = ((k / cols) | 0) + 0.5; });
    if (inizio) { x[0] = inizio.x; y[0] = inizio.y; }
    if (fine) { x[celle.length - 1] = fine.x; y[celle.length - 1] = fine.y; }
    let qMax = -Infinity;
    for (const k of celle) qMax = Math.max(qMax, quota[k]);
    archi.push({ id: archi.length, classe, da, a, x, y, quotaMassima: qMax });
  };
  const traccia = (classe, sorgenti, bersaglio) => {
    const { dist, da } = cammini(carta, sorgenti, costiCarta(carta, classe, stato, permesse, ruvido), bersaglio);
    return Number.isFinite(dist[bersaglio]) ? percorsoDa(da, bersaglio) : null;
  };
  for (const e of ordine) {
    const A = nodi[e.a], B = nodi[e.b], sa = cellaDi(A.x, A.y), sb = cellaDi(B.x, B.y);
    let classe = e.classe, celle = traccia(classe, [sa], sb);
    if (!celle) continue;
    let qMax = Math.max(...celle.map((k) => quota[k]));
    if (qMax > C.quotaMulattiera) {                 // in quota: mulattiera, o sentiero se molto in alto
      classe = qMax > C.quotaSentiero ? 'sentiero' : 'mulattiera';
      celle = traccia(classe, [sa], sb) ?? celle;
    }
    registra(celle, classe, e.a, e.b, A, B);
    origine[archi.length - 1] = e.diretta ? 'rocche' : e.classe === 'maestra' ? 'maestra' : 'rete';
  }
  // Villaggi non ancora sulla rete: un tratto dal villaggio alla prima cella di strada (Dijkstra fermato lì), in ordine
  // di id; i tratti già fatti valgono come strada per i successivi.
  const sulla = new Set(nodi.filter((k) => k.tipo === 'villaggio').map((k) => k.sito));
  let collegati = 0;
  for (const v of (carta.siti ?? [])) {
    if (v.tipo !== 'villaggio' || sulla.has(v.id)) continue;
    const x = v.x / carta.cella, y = v.z / carta.cella, sv = cellaDi(x, y);
    if (stato.strada[sv]) { nodi.push({ id: nodi.length, x, y, tipo: 'villaggio', sito: v.id }); continue; }
    permesse.add(sv);
    const corsa = (classe) => {
      // un ponte nuovo per un villaggio costa molto di più: si va alla strada dalla propria parte del fiume
      const base = costiCarta(carta, classe, stato, permesse, ruvido);
      const costo = (i, j, w) => {
        const c = base(i, j, w);
        if (c === Infinity) return c;
        const f = attraversamento(carta, i, j, w);
        return f >= 0 && carta.bacino[f] >= carta.sogliaFiume && !stato.ponti.has(f) ? c + C.ponteVillaggio : c;
      };
      const { da, arrivo } = cammini(carta, [sv], costo, -1, (k) => stato.strada[k] === 1);
      return arrivo < 0 ? null : percorsoDa(da, arrivo).reverse();      // dalla strada al villaggio
    };
    let classe = 'carrareccia', celle = corsa(classe);
    if (!celle) continue;
    const qMax = Math.max(...celle.map((k) => quota[k]));
    if (qMax > C.quotaMulattiera) { classe = qMax > C.quotaSentiero ? 'sentiero' : 'mulattiera'; celle = corsa(classe) ?? celle; }
    const id = nodi.length;
    nodi.push({ id, x, y, tipo: 'villaggio', sito: v.id });
    registra(celle, classe, -1, id, null, { x, y });
    collegati++;
  }
  for (let k = origine.length; k < archi.length; k++) origine[k] = 'villaggio';
  // senza lo sconto del riuso: la strada del contado deve accorciare, non ripercorrere le strade che fanno il giro
  const tracciaNuova = (classe, sorgenti, bersaglio) => {
    const { dist, da } = cammini(carta, sorgenti, costiCarta(carta, classe, null, permesse, ruvido), bersaglio);
    return Number.isFinite(dist[bersaglio]) ? percorsoDa(da, bersaglio) : null;
  };
  const contado = collegaContado(carta, archi, nodi, registra, tracciaNuova, cellaDi);
  for (let k = origine.length; k < archi.length; k++) origine[k] = 'contado';
  const traVillaggi = collegaVillaggiVicini(carta, archi, nodi, registra, traccia, cellaDi);
  for (let k = origine.length; k < archi.length; k++) origine[k] = 'traVillaggi';
  const raccordiCorti = collegaRaccordiCorti(carta, archi, registra, traccia, cellaDi);
  for (let k = origine.length; k < archi.length; k++) origine[k] = 'raccordo';
  // Valichi raggiunti da un lato solo (la rete ci arriva e si ferma): si cerca la strada di là, dalla rete sull'altro
  // versante (sorgenti dall'altra parte del valico e a `forcellaAltrove` km dall'attacco di qua). Se non c'è, resta
  // com'è: il valico è comunque un passo verso un'altra valle (una meta, per potaCiechiAlti), con la sua sentinella.
  let valichiCompletati = 0;
  for (const V of valichi) {
    const nv = nodi[V.nodo], cv = cellaDi(nv.x, nv.y);
    const vicini = new Set();
    for (const a of archi) for (let s2 = 0; s2 < a.x.length; s2++) {
      if (cellaDi(a.x[s2], a.y[s2]) !== cv) continue;
      if (s2 > 0) vicini.add(cellaDi(a.x[s2 - 1], a.y[s2 - 1]));
      if (s2 < a.x.length - 1) vicini.add(cellaDi(a.x[s2 + 1], a.y[s2 + 1]));
    }
    vicini.delete(cv);
    if (vicini.size !== 1) continue;                  // nessuna strada, o già di qua e di là
    const v0 = [...vicini][0], dx = (v0 % cols) + 0.5 - nv.x, dy = ((v0 / cols) | 0) + 0.5 - nv.y;
    const altrove = [];
    for (let k = 0; k < n; k++) {
      if (!stato.strada[k]) continue;
      const bx = (k % cols) + 0.5 - nv.x, by = ((k / cols) | 0) + 0.5 - nv.y;
      if (dx * bx + dy * by < 0 && Math.hypot(bx, by) * carta.cella / 1000 >= C.forcellaAltrove) altrove.push(k);
    }
    if (!altrove.length) continue;
    permesse.add(cv);
    const celle = traccia('mulattiera', altrove, cv);
    // di là davvero: l'ultimo passo non deve arrivare dalla cella da cui arriva già la strada di qua
    if (!celle || celle.length < 2 || celle[celle.length - 2] === v0) continue;
    let qMax = -Infinity;
    for (const k of celle) qMax = Math.max(qMax, quota[k]);
    registra(celle, qMax > C.quotaSentiero ? 'sentiero' : 'mulattiera', -1, V.nodo, null, nv);
    origine[archi.length - 1] = 'valico';
    valichiCompletati++;
  }
  const potati = potaCiechiAlti(carta, archi, nodi, origine);
  const sfoltite = sfoltisci(carta, archi, nodi, origine);
  stato.strada.fill(0);
  for (const a of archi) for (let s = 0; s < a.x.length; s++) stato.strada[cellaDi(a.x[s], a.y[s])] = 1;
  for (let k = ponti.length - 1; k >= 0; k--) if (!sfoltite.ponti.has(cellaDi(ponti[k].x, ponti[k].y))) { stato.ponti.delete(cellaDi(ponti[k].x, ponti[k].y)); ponti.splice(k, 1); }
  guadi = sfoltite.guadi;
  // Sentieri alle forcelle dei gruppi montuosi, solo se la forcella si passa: un sentiero dalla rete di qua e uno dalla
  // rete di là (sorgenti dall'altra parte della forcella e a `forcella.altrove` km dal primo attacco), altrimenti nessuno.
  // Niente sentieri alle cime (scelta dell'utente, 18/12/2026: «nel medioevo non si mettevano a fare mulattiere e
  // sentieri così battuti solo per arrivare in vetta»; in alta quota solo le vie che portano a un'altra valle).
  // Vie verso le cime panoramiche (precisazione dell'utente: «al massimo la mulattiera e poi il sentiero, ma sopra una
  // certa altitudine […] meglio lasciare libera l'esplorazione»): tracciate come prima, tagliate al primo passo sopra
  // `quotaCime` m; mulattiera fino a `quotaSentiero`, poi sentiero; in cima al tratto un nodo 'alpeggio' (la capanna la
  // mette luoghiLungoStrade). Se tagliata resta meno di `cime.minimo` celle, niente.
  for (const m of cime(carta)) {
    const sorgenti = [];
    for (let k = 0; k < n; k++) if (stato.strada[k]) sorgenti.push(k);
    if (!sorgenti.length) break;
    const bersaglio = cellaDi(m.x, m.y);
    permesse.add(bersaglio);
    const tutta = traccia('sentiero', sorgenti, bersaglio);
    permesse.delete(bersaglio);
    if (!tutta) continue;
    let fine = tutta.findIndex((k) => quota[k] > C.quotaCime);
    if (fine < 0) fine = tutta.length;
    const celle = tutta.slice(0, fine);
    if (celle.length < 3) continue;
    const ultima = celle[celle.length - 1], id = nodi.length;
    const alpe = { x: (ultima % cols) + 0.5, y: ((ultima / cols) | 0) + 0.5 };
    nodi.push({ id, ...alpe, tipo: 'alpeggio' });
    const s = celle.findIndex((k) => quota[k] > C.quotaSentiero);
    if (s < 0 || s >= celle.length - 1) registra(celle, 'mulattiera', -1, id, null, alpe);
    else {
      if (s > 1) registra(celle.slice(0, s + 1), 'mulattiera', -1, -1, null, null);
      registra(celle.slice(Math.max(0, s)), 'sentiero', -1, id, null, alpe);
    }
  }
  const mete = [];
  for (const g of carta.massicci ?? []) for (const f of g.forcelle) {
    if (quota[cellaDi(f.x, f.y)] <= C.forcellaQuota) mete.push({ x: f.x, y: f.y, tipo: 'forcella' });
  }
  for (const m of mete) {
    const sorgenti = [];
    for (let k = 0; k < n; k++) if (stato.strada[k]) sorgenti.push(k);
    if (!sorgenti.length) break;
    const bersaglio = cellaDi(m.x, m.y);
    permesse.add(bersaglio);
    const celle = traccia('sentiero', sorgenti, bersaglio);
    if (!celle || celle.length < 2) { permesse.delete(bersaglio); continue; }
    const a0 = celle[0], ax = (a0 % cols) + 0.5 - m.x, ay = ((a0 / cols) | 0) + 0.5 - m.y;
    const altrove = sorgenti.filter((k) => {
      const bx = (k % cols) + 0.5 - m.x, by = ((k / cols) | 0) + 0.5 - m.y;
      return ax * bx + ay * by < 0 && Math.hypot(bx - ax, by - ay) * carta.cella / 1000 >= C.forcellaAltrove;
    });
    const celle2 = altrove.length ? traccia('sentiero', altrove, bersaglio) : null;
    if (!celle2 || celle2.length < 2) { permesse.delete(bersaglio); continue; }
    const id = nodi.length;
    nodi.push({ id, x: m.x, y: m.y, tipo: m.tipo });
    registra(celle, 'sentiero', -1, id, null, m);
    registra(celle2, 'sentiero', -1, id, null, m);
  }
  const rami = ramiRete(carta, archi, nodi);
  const km = {};
  for (const a of rami) {
    let l = 0;
    for (let s = 1; s < a.x.length; s++) l += Math.hypot(a.x[s] - a.x[s - 1], a.y[s] - a.y[s - 1]);
    km[a.classe] = (km[a.classe] ?? 0) + l * carta.cella / 1000;
  }
  carta.strade = { nodi, archi, rami, ponti, info: { rami: rami.length, potati, valichiCompletati, nodi: N, villaggiCollegati: collegati, contado, traVillaggi, raccordiCorti, sfoltite: sfoltite.info, archi: archi.length, ponti: ponti.length, guadi, km, ms: performance.now() - t0 } };
  return carta;
}

/**
 * Strade dirette tra villaggi vicini (STRADE.carta.traVillaggi). Misurato prima (seme 570549): su 429 coppie di villaggi
 * a 1–5 km, 205 avevano sulla rete un giro più lungo del doppio (fino a 17,9 km per 2,1 km in linea d'aria): la rete
 * passa da rocca a rocca e i villaggi vi si attaccano col tratto più corto, quindi fra due villaggi vicini conveniva
 * tagliare per i campi. Distanze sulla rete: Dijkstra sulle celle degli archi, aggiornato dopo ogni strada nuova.
 */
function collegaRaccordiCorti(carta, archi, registra, traccia, cellaDi) {
  const V = STRADE.carta.raccordiCorti, C = STRADE.carta, { cols, cella, quota } = carta;
  const vicini = new Map();                         // cella → Map(cella vicina → km)
  const lega = (i, j) => {
    if (i === j) return;
    const l = Math.hypot((i % cols) - (j % cols), ((i / cols) | 0) - ((j / cols) | 0)) * cella / 1000;
    for (const [a, b] of [[i, j], [j, i]]) { if (!vicini.has(a)) vicini.set(a, new Map()); const m = vicini.get(a); m.set(b, Math.min(m.get(b) ?? Infinity, l)); }
  };
  const aggiungiArco = (a) => { for (let s = 1; s < a.x.length; s++) lega(cellaDi(a.x[s - 1], a.y[s - 1]), cellaDi(a.x[s], a.y[s])); };
  archi.forEach(aggiungiArco);
  const distanze = (da, limite) => {               // km sulla rete da `da` a tutte le celle entro `limite`
    const D = new Map([[da, 0]]), coda = [[0, da]];
    while (coda.length) {
      let m = 0; for (let k = 1; k < coda.length; k++) if (coda[k][0] < coda[m][0]) m = k;
      const [d, u] = coda.splice(m, 1)[0];
      if (d > limite || d > (D.get(u) ?? Infinity)) continue;
      for (const [v, l] of vicini.get(u) ?? []) if (d + l < (D.get(v) ?? Infinity)) { D.set(v, d + l); coda.push([d + l, v]); }
    }
    return D;
  };
  const celle = [...vicini.keys()], coppie = [], limite = V.rapporto * V.max + 1;
  for (const a of celle) {
    const ax = a % cols, ay = (a / cols) | 0;
    let D = null;
    for (const b of celle) {
      if (b <= a) continue;
      const e = Math.hypot((b % cols) - ax, ((b / cols) | 0) - ay) * cella / 1000;
      if (e < V.min || e > V.max) continue;
      D ??= distanze(a, limite);
      const r = D.get(b) ?? Infinity;
      if (r > Math.max(V.rapporto * e, V.minimo)) coppie.push({ a, b, e, r: Math.min(r, limite) });
    }
  }
  coppie.sort((u, v) => (v.r - v.e) - (u.r - u.e));
  const fatti = [], vicinoA = (k) => fatti.some((q) => Math.hypot((q % cols) - (k % cols), ((q / cols) | 0) - ((k / cols) | 0)) * cella / 1000 < V.zona);
  let km = 0; const dove = [];
  for (const c of coppie) {
    if (vicinoA(c.a) || vicinoA(c.b)) continue;
    const sullaRete = distanze(c.a, V.rapporto * c.e + 1).get(c.b) ?? Infinity;   // la rete è cambiata coi raccordi già fatti
    if (sullaRete <= Math.max(V.rapporto * c.e, V.minimo)) continue;
    let classe = 'mulattiera', celle2 = traccia(classe, [c.a], c.b);
    if (!celle2) continue;
    if (Math.max(...celle2.map((k) => quota[k])) > C.quotaSentiero) { classe = 'sentiero'; celle2 = traccia(classe, [c.a], c.b) ?? celle2; }
    let L = 0;
    for (let s = 1; s < celle2.length; s++) L += Math.hypot((celle2[s] % cols) - (celle2[s - 1] % cols), ((celle2[s] / cols) | 0) - ((celle2[s - 1] / cols) | 0)) * cella / 1000;
    if (L > V.pratico * c.e) continue;
    const prima = archi.length;
    registra(celle2, classe, -1, -1, null, null);
    for (let k = prima; k < archi.length; k++) aggiungiArco(archi[k]);
    fatti.push(c.a, c.b); km += L;
    if (dove.length < 8) dove.push([Math.round(((c.a % cols) + (c.b % cols) + 1) / 2 * cella), Math.round((((c.a / cols) | 0) + ((c.b / cols) | 0) + 1) / 2 * cella), +L.toFixed(1), +Math.min(sullaRete, 99).toFixed(1)]);
  }
  return { strade: fatti.length / 2, km: Math.round(km), dove };   // dove: [x, z, km del raccordo, km sulla rete prima]
}

/**
 * Villaggi del contado (siti.js, sito.contado = id della rocca): se la rete li lega alla loro rocca con un giro lungo
 * (STRADE.carta.contado), una strada diretta dal villaggio alla porta. Distanze sulla rete: Dijkstra sulle celle.
 */
function collegaContado(carta, archi, nodi, registra, traccia, cellaDi) {
  const K = STRADE.carta.contado, C = STRADE.carta, { cols, cella, quota } = carta;
  const vicini = new Map();
  const lega = (i, j) => {
    if (i === j) return;
    const l = Math.hypot((i % cols) - (j % cols), ((i / cols) | 0) - ((j / cols) | 0)) * cella / 1000;
    for (const [a, b] of [[i, j], [j, i]]) { if (!vicini.has(a)) vicini.set(a, new Map()); const m = vicini.get(a); m.set(b, Math.min(m.get(b) ?? Infinity, l)); }
  };
  const aggiungiArco = (a) => { for (let s = 1; s < a.x.length; s++) lega(cellaDi(a.x[s - 1], a.y[s - 1]), cellaDi(a.x[s], a.y[s])); };
  archi.forEach(aggiungiArco);
  const sullaRete = (da, a, limite) => {
    if (da === a) return 0;
    const D = new Map([[da, 0]]), coda = [[0, da]];
    while (coda.length) {
      let m = 0; for (let k = 1; k < coda.length; k++) if (coda[k][0] < coda[m][0]) m = k;
      const [d, u] = coda.splice(m, 1)[0];
      if (u === a) return d;
      if (d > limite || d > (D.get(u) ?? Infinity)) continue;
      for (const [v, l] of vicini.get(u) ?? []) if (d + l < (D.get(v) ?? Infinity)) { D.set(v, d + l); coda.push([d + l, v]); }
    }
    return Infinity;
  };
  let strade = 0, km = 0;
  for (const s of carta.siti ?? []) {
    if (s.tipo !== 'villaggio' || s.contado == null) continue;
    const V = nodi.find((k) => k.tipo === 'villaggio' && k.sito === s.id), R = nodi.find((k) => k.tipo === 'rocca' && k.luogo === s.contado);
    if (!V || !R) continue;
    const sv = cellaDi(V.x, V.y), sr = cellaDi(R.x, R.y), e = Math.hypot(V.x - R.x, V.y - R.y) * cella / 1000;
    const soglia = Math.max(K.rapporto * e, K.minimo);
    if (sullaRete(sv, sr, soglia) <= soglia) continue;
    let classe = 'carrareccia', celle = traccia(classe, [sv], sr);
    if (!celle) continue;
    const qMax = Math.max(...celle.map((k) => quota[k]));
    if (qMax > C.quotaMulattiera) { classe = qMax > C.quotaSentiero ? 'sentiero' : 'mulattiera'; celle = traccia(classe, [sv], sr) ?? celle; }
    const prima = archi.length;
    registra(celle, classe, V.id, R.id, V, R);
    for (let k = prima; k < archi.length; k++) aggiungiArco(archi[k]);
    strade++;
    for (let k = 1; k < celle.length; k++) km += Math.hypot((celle[k] % cols) - (celle[k - 1] % cols), ((celle[k] / cols) | 0) - ((celle[k - 1] / cols) | 0)) * cella / 1000;
  }
  return { strade, km: Math.round(km) };
}

function collegaVillaggiVicini(carta, archi, nodi, registra, traccia, cellaDi) {
  const V = STRADE.carta.traVillaggi, { cols, cella, quota } = carta, C = STRADE.carta;
  const vicini = new Map();                         // cella → Map(cella vicina → km)
  const lega = (i, j) => {
    if (i === j) return;
    const l = Math.hypot((i % cols) - (j % cols), ((i / cols) | 0) - ((j / cols) | 0)) * cella / 1000;
    for (const [a, b] of [[i, j], [j, i]]) { if (!vicini.has(a)) vicini.set(a, new Map()); const m = vicini.get(a); m.set(b, Math.min(m.get(b) ?? Infinity, l)); }
  };
  const aggiungiArco = (a) => { for (let s = 1; s < a.x.length; s++) lega(cellaDi(a.x[s - 1], a.y[s - 1]), cellaDi(a.x[s], a.y[s])); };
  archi.forEach(aggiungiArco);
  const sullaRete = (da, a, limite) => {             // km sulla rete fra due celle (Infinity oltre `limite`)
    if (da === a) return 0;
    const D = new Map([[da, 0]]), coda = [[0, da]];
    while (coda.length) {
      let m = 0; for (let k = 1; k < coda.length; k++) if (coda[k][0] < coda[m][0]) m = k;
      const [d, u] = coda.splice(m, 1)[0];
      if (u === a) return d;
      if (d > limite || d > (D.get(u) ?? Infinity)) continue;
      for (const [v, l] of vicini.get(u) ?? []) if (d + l < (D.get(v) ?? Infinity)) { D.set(v, d + l); coda.push([d + l, v]); }
    }
    return Infinity;
  };
  const villaggi = (carta.siti ?? []).filter((v) => v.tipo === 'villaggio').map((v) => {
    const x = v.x / cella, y = v.z / cella, nodo = nodi.find((k) => k.tipo === 'villaggio' && k.sito === v.id);
    return { v, x, y, cella: cellaDi(x, y), nodo, nuove: 0 };
  }).filter((q) => vicini.has(q.cella));
  const coppie = [];
  for (let i = 0; i < villaggi.length; i++) for (let j = i + 1; j < villaggi.length; j++) {
    const A = villaggi[i], B = villaggi[j], e = Math.hypot(A.x - B.x, A.y - B.y) * cella / 1000;
    if (e >= V.min && e <= V.max && A.cella !== B.cella) coppie.push({ A, B, e });
  }
  // Prima il risparmio sulla rete di oggi (stima), poi si ricontrolla ogni coppia sulla rete aggiornata.
  for (const c of coppie) c.rete = sullaRete(c.A.cella, c.B.cella, V.rapporto * V.max * 2);
  coppie.sort((u, v) => (v.rete - v.e) - (u.rete - u.e));
  let fatte = 0, km = 0;
  for (const c of coppie) {
    const { A, B, e } = c;
    if (A.nuove >= V.perVillaggio || B.nuove >= V.perVillaggio) continue;
    if (sullaRete(A.cella, B.cella, V.rapporto * e) <= V.rapporto * e) continue;
    let classe = 'carrareccia', celle = traccia(classe, [A.cella], B.cella);
    if (!celle) continue;
    const qMax = Math.max(...celle.map((k) => quota[k]));
    if (qMax > C.quotaMulattiera) { classe = qMax > C.quotaSentiero ? 'sentiero' : 'mulattiera'; celle = traccia(classe, [A.cella], B.cella) ?? celle; }
    let L = 0;
    for (let s = 1; s < celle.length; s++) L += Math.hypot((celle[s] % cols) - (celle[s - 1] % cols), ((celle[s] / cols) | 0) - ((celle[s - 1] / cols) | 0)) * cella / 1000;
    if (L > V.pratico * Math.max(e, 1)) continue;
    const prima = archi.length;
    registra(celle, classe, A.nodo ? A.nodo.id : -1, B.nodo ? B.nodo.id : -1, A.nodo ?? null, B.nodo ?? null);
    for (let k = prima; k < archi.length; k++) aggiungiArco(archi[k]);
    A.nuove++; B.nuove++; fatte++; km += L;
  }
  return { strade: fatte, km: Math.round(km) };
}

/**
 * Sfoltimento finale della rete (STRADE.carta.sfoltisci): sui rami (pezzi unici fra incroci e nodi) un ramo si toglie se
 * la rete senza di lui ne collega già i capi con un giro ≤ rapporto× la sua lunghezza, su strade comode almeno quanto
 * serve (maestra: solo maestre; carrareccia: strade da carro; mulattiera e sentiero: tutte). Prima i meno comodi, a parità i più lunghi: dei doppioni
 * affiancati resta il più comodo. Toglie dagli archi i passi dei rami tolti (un arco può spezzarsi in più pezzi).
 * Ritorna i ponti e i guadi rimasti e le misure (rami e km tolti per classe e per origine, luoghi con un solo accesso).
 */
/** Cime panoramiche per i sentieri: massimi locali alti, lontani tra loro, fuori dalle pareti. */
function cime(carta) {
  const { cols, rows, quota, mare, asprezza } = carta, C = STRADE.carta.cime;
  const out = [];
  for (let y = C.raggio; y < rows - C.raggio; y++) {
    for (let x = C.raggio; x < cols - C.raggio; x++) {
      const i = y * cols + x, q = quota[i];
      if (q < C.quota || mare[i] || (asprezza && asprezza[i] > 0.5)) continue;
      let massimo = true;
      for (let b = -C.raggio; b <= C.raggio && massimo; b++) {
        for (let a = -C.raggio; a <= C.raggio; a++) if ((a || b) && quota[(y + b) * cols + x + a] > q) { massimo = false; break; }
      }
      if (massimo) out.push({ x: x + 0.5, y: y + 0.5, q });
    }
  }
  out.sort((a, b) => b.q - a.q);
  const scelte = [];
  for (const c of out) {
    if (scelte.length >= C.numero) break;
    if (scelte.every((s) => Math.hypot(s.x - c.x, s.y - c.y) >= C.distanza)) scelte.push(c);
  }
  return scelte;
}

/**
 * Rami ciechi d'alta quota (scelta dell'utente, 18/12/2026: in alta quota solo le vie che portano a un'altra valle): un
 * arco che finisce in una cella toccata da lui solo, se lì non c'è una meta (rocca, villaggio, approdo, valico, alpeggio:
 * le valli e le forcelle non bastano) e se sale oltre `quotaCieca` m, si toglie; si ripete finché ce ne sono. `origine` va di pari passo con `archi`. Restituisce quanti archi ha tolto.
 */
function potaCiechiAlti(carta, archi, nodi, origine) {
  const { cols } = carta, C = STRADE.carta, NON_META = new Set(['valle', 'forcella']);
  const cellaDi = (x, y) => Math.floor(y) * cols + Math.floor(x);
  const meta = new Set();
  for (const nd of nodi) if (!NON_META.has(nd.tipo)) meta.add(cellaDi(nd.x, nd.y));
  let tolti = 0;
  for (let giro = 0; giro < 50; giro++) {
    const vicini = new Map();
    const lega = (i, j) => { if (!vicini.has(i)) vicini.set(i, new Set()); vicini.get(i).add(j); };
    for (const a of archi) for (let s = 1; s < a.x.length; s++) {
      const i = cellaDi(a.x[s - 1], a.y[s - 1]), j = cellaDi(a.x[s], a.y[s]);
      if (i !== j) { lega(i, j); lega(j, i); }
    }
    const via = [];
    archi.forEach((a, k) => {
      if (!(a.quotaMassima > C.quotaCieca)) return;
      for (const s of [0, a.x.length - 1]) {
        const c = cellaDi(a.x[s], a.y[s]);
        if (!meta.has(c) && (vicini.get(c)?.size ?? 0) <= 1) { via.push(k); return; }
      }
    });
    if (!via.length) break;
    for (const k of via.reverse()) { archi.splice(k, 1); origine.splice(k, 1); tolti++; }
  }
  archi.forEach((a, k) => { a.id = k; });
  return tolti;
}

function sfoltisci(carta, archi, nodi, origine) {
  const { cols } = carta, R = STRADE.carta.sfoltisci;
  const cellaDi = (x, y) => Math.floor(y) * cols + Math.floor(x);
  const chiave = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  const rami = ramiRete(carta, archi, nodi);
  // Archi che passano per ogni passo (per l'origine di un ramo).
  const perPasso = new Map();
  archi.forEach((a, k) => {
    for (let s = 1; s < a.x.length; s++) {
      const i = cellaDi(a.x[s - 1], a.y[s - 1]), j = cellaDi(a.x[s], a.y[s]);
      if (i === j) continue;
      const c = chiave(i, j);
      if (!perPasso.has(c)) perPasso.set(c, new Set());
      perPasso.get(c).add(k);
    }
  });
  const R2 = rami.map((r) => {
    let L = 0;
    const passi = [];
    for (let s = 1; s < r.x.length; s++) {
      L += Math.hypot(r.x[s] - r.x[s - 1], r.y[s] - r.y[s - 1]);
      const i = cellaDi(r.x[s - 1], r.y[s - 1]), j = cellaDi(r.x[s], r.y[s]);
      if (i !== j) passi.push(chiave(i, j));
    }
    const da = new Set();
    for (const c of passi) for (const k of perPasso.get(c) ?? []) da.add(origine[k] ?? 'altro');
    return { r, L: L * carta.cella / 1000, u: cellaDi(r.x[0], r.y[0]), v: cellaDi(r.x.at(-1), r.y.at(-1)), rango: RANGO[r.classe], passi, da, via: false };
  });
  const lati = new Map();
  for (const e of R2) for (const w of [e.u, e.v]) { if (!lati.has(w)) lati.set(w, []); lati.get(w).push(e); }
  const giro = (e) => {                               // km sulla rete senza `e` fra i suoi capi (Infinity oltre il limite)
    // il giro deve essere comodo quanto serve: una maestra solo per maestre, una carrareccia solo per strade da carro
    const limite = R.rapporto * e.L, minimo = e.rango >= RANGO.carrareccia ? e.rango : 0;
    const D = new Map([[e.u, 0]]), coda = [[0, e.u]];
    while (coda.length) {
      let m = 0; for (let k = 1; k < coda.length; k++) if (coda[k][0] < coda[m][0]) m = k;
      const [d, w] = coda.splice(m, 1)[0];
      if (w === e.v) return d;
      if (d > (D.get(w) ?? Infinity)) continue;
      for (const f of lati.get(w)) {
        if (f === e || f.via || f.rango < minimo) continue;
        const z = f.u === w ? f.v : f.u, nd = d + f.L;
        if (nd <= limite && nd < (D.get(z) ?? Infinity)) { D.set(z, nd); coda.push([nd, z]); }
      }
    }
    return Infinity;
  };
  const luoghi = nodi.filter((k) => k.tipo === 'rocca' || k.tipo === 'villaggio').map((k) => cellaDi(k.x, k.y));
  const soli = () => luoghi.filter((w) => (lati.get(w) ?? []).filter((f) => !f.via).length === 1).length;
  const soliPrima = soli();
  const ordine = [...R2].sort((p, q) => p.rango - q.rango || q.L - p.L);
  const tolti = new Set(), info = { rami: 0, km: {}, perClasse: {}, perOrigine: {}, anelli: 0, soliPrima, soliDopo: 0, dove: [] };
  for (const e of ordine) {
    if (e.u === e.v) continue;                        // anello senza incroci: si tiene
    if (giro(e) === Infinity) continue;
    e.via = true;
    for (const c of e.passi) tolti.add(c);
    info.rami++;
    info.perClasse[e.r.classe] = (info.perClasse[e.r.classe] ?? 0) + 1;
    info.km[e.r.classe] = +((info.km[e.r.classe] ?? 0) + e.L).toFixed(1);
    for (const o of e.da) info.perOrigine[o] = (info.perOrigine[o] ?? 0) + 1;
    if (info.dove.length < 12) {
      const m = e.r.x.length >> 1;
      info.dove.push([Math.round(e.r.x[m] * carta.cella), Math.round(e.r.y[m] * carta.cella), e.r.classe, +e.L.toFixed(2)]);
    }
  }
  info.soliDopo = soli();
  info.archi = {};                                    // per origine: [archi toccati, archi]
  archi.forEach((a, k) => {
    const o = origine[k] ?? 'altro', t = info.archi[o] ??= [0, 0];
    t[1]++;
    for (let s = 1; s < a.x.length; s++) {
      const i = cellaDi(a.x[s - 1], a.y[s - 1]), j = cellaDi(a.x[s], a.y[s]);
      if (i !== j && tolti.has(chiave(i, j))) { t[0]++; break; }
    }
  });
  // Archi senza i passi tolti: ogni pezzo rimasto di almeno due punti resta un arco.
  if (tolti.size) {
    const nuovi = [];
    for (const a of archi) {
      let inizio = 0;
      const chiudi = (fine) => {
        if (fine - inizio < 1) return;
        const pezzo = { ...a, x: a.x.slice(inizio, fine + 1), y: a.y.slice(inizio, fine + 1) };
        if (inizio > 0) pezzo.da = -1;
        if (fine < a.x.length - 1) pezzo.a = -1;
        nuovi.push(pezzo);
      };
      for (let s = 1; s < a.x.length; s++) {
        const i = cellaDi(a.x[s - 1], a.y[s - 1]), j = cellaDi(a.x[s], a.y[s]);
        if (i !== j && tolti.has(chiave(i, j))) { chiudi(s - 1); inizio = s; }
      }
      chiudi(a.x.length - 1);
    }
    archi.length = 0;
    nuovi.forEach((a, k) => { a.id = k; archi.push(a); });
  }
  // Ponti e guadi sui passi rimasti (stessa regola di registra).
  const ponti = new Set();
  let guadi = 0;
  for (const a of archi) {
    for (let s = 1; s < a.x.length; s++) {
      const i = cellaDi(a.x[s - 1], a.y[s - 1]), j = cellaDi(a.x[s], a.y[s]);
      const v = MX.findIndex((dx, w) => dx === (j % cols) - (i % cols) && MY[w] === ((j / cols) | 0) - ((i / cols) | 0));
      if (v < 0) continue;
      const f = attraversamento(carta, i, j, v);
      if (f < 0) continue;
      if (carta.bacino[f] >= carta.sogliaFiume) ponti.add(f); else guadi++;
    }
  }
  return { ponti, guadi, info };
}

const RANGO = { maestra: 3, carrareccia: 2, mulattiera: 1, sentiero: 0 };
const PER_RANGO = ['sentiero', 'mulattiera', 'carrareccia', 'maestra'];

/**
 * Rami della rete: i pezzi di strada unici tra due incroci (o estremi). Più archi possono passare per le stesse celle
 * (le strade si uniscono in tronchi comuni): nella Scena ogni tronco si traccia una volta sola, con la classe più
 * importante tra quelle che lo usano. Coordinate della Carta (km), estremi esatti sui nodi.
 */
function ramiRete(carta, archi, nodi) {
  const { cols } = carta;
  const cellaDi = (x, y) => Math.floor(y) * cols + Math.floor(x);
  const rango = new Map(), vicini = new Map();
  const lega = (a, b, r) => {
    const k = a < b ? a * 1e6 + b : b * 1e6 + a;
    rango.set(k, Math.max(rango.get(k) ?? -1, r));
    if (!vicini.has(a)) vicini.set(a, new Set());
    if (!vicini.has(b)) vicini.set(b, new Set());
    vicini.get(a).add(b); vicini.get(b).add(a);
  };
  for (const a of archi) {
    for (let s = 1; s < a.x.length; s++) {
      const i = cellaDi(a.x[s - 1], a.y[s - 1]), j = cellaDi(a.x[s], a.y[s]);
      if (i !== j) lega(i, j, RANGO[a.classe]);
    }
  }
  const esatti = new Map();
  for (const n of nodi) esatti.set(cellaDi(n.x, n.y), n);
  const speciale = (k) => esatti.has(k) || vicini.get(k).size !== 2;
  const fatti = new Set();
  const chiave = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  const rami = [];
  const percorri = (inizio, primo) => {
    const celle = [inizio, primo];
    fatti.add(chiave(inizio, primo));
    let r = rango.get(chiave(inizio, primo));
    let prec = inizio, cur = primo;
    while (!speciale(cur) && cur !== inizio) {
      let prossimo = -1;
      for (const v of vicini.get(cur)) if (v !== prec) { prossimo = v; break; }
      if (prossimo < 0 || fatti.has(chiave(cur, prossimo))) break;
      fatti.add(chiave(cur, prossimo));
      r = Math.max(r, rango.get(chiave(cur, prossimo)));
      celle.push(prossimo); prec = cur; cur = prossimo;
    }
    const x = new Float32Array(celle.length), y = new Float32Array(celle.length);
    celle.forEach((k, s) => { x[s] = (k % cols) + 0.5; y[s] = ((k / cols) | 0) + 0.5; });
    for (const s of [0, celle.length - 1]) { const n = esatti.get(celle[s]); if (n) { x[s] = n.x; y[s] = n.y; } }
    rami.push({ id: rami.length, classe: PER_RANGO[r], x, y });
  };
  for (const k of [...vicini.keys()].sort((a, b) => a - b)) {
    if (!speciale(k)) continue;
    for (const v of [...vicini.get(k)].sort((a, b) => a - b)) if (!fatti.has(chiave(k, v))) percorri(k, v);
  }
  for (const k of [...vicini.keys()].sort((a, b) => a - b)) {   // anelli senza incroci
    for (const v of [...vicini.get(k)].sort((a, b) => a - b)) if (!fatti.has(chiave(k, v))) percorri(k, v);
  }
  return rami;
}

// ─── 2. Tracciato fine nelle Scene ──────────────────────────────────────────

/**
 * Punto fisso tra due tratti: vicino a quello della rete (entro STRADE.scena.fisso.raggio) dove il terreno è più
 * dolce e non c'è un corso d'acqua della Carta. Usa solo il rilievo (quotaMondo): non dipende da cosa è già stato
 * cercato, quindi è lo stesso da qualunque blocco.
 */
function puntoFisso(carta, x, z) {
  const F = STRADE.scena.fisso, n = Math.round(F.raggio / F.passo) + 1, lato = 2 * n + 1;
  const h = new Float64Array(lato * lato);
  for (let b = 0; b < lato; b++) for (let a = 0; a < lato; a++) h[b * lato + a] = quotaMondo(carta, x + (a - n) * F.passo, z + (b - n) * F.passo);
  const { cols, rows, cella, bacino, sogliaTorrente } = carta;
  let migliore = Infinity, bx = x, bz = z;
  for (let b = 1; b < lato - 1; b++) {
    for (let a = 1; a < lato - 1; a++) {
      const gx = (h[b * lato + a + 1] - h[b * lato + a - 1]) / (2 * F.passo);
      const gz = (h[(b + 1) * lato + a] - h[(b - 1) * lato + a]) / (2 * F.passo);
      const px = x + (a - n) * F.passo, pz = z + (b - n) * F.passo;
      const i = Math.min(rows - 1, Math.max(0, Math.floor(pz / cella))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(px / cella)));
      const v = Math.hypot(gx, gz) + 1e-6 * ((px - x) ** 2 + (pz - z) ** 2) + (bacino[i] >= sogliaTorrente ? 0.3 : 0);
      if (v < migliore) { migliore = v; bx = px; bz = pz; }
    }
  }
  return [bx, bz];
}


const _scena = new WeakMap();

/** Tratti delle strade tra punti fissi della rete (m del mondo), con il riquadro; il tracciato fine si cerca a richiesta. */
function stradeScena(carta) {
  let s = _scena.get(carta);
  if (s) return s;
  const S = STRADE.scena, C = carta.cella, W = S.corridoio;
  const tratti = [];
  for (const a of carta.strade?.rami ?? []) {
    const m = a.x.length;
    const fissi = [0];
    for (let i = S.tratto; i < m - 1 - S.tratto / 2; i += S.tratto) fissi.push(i);
    fissi.push(m - 1);
    // Punti fissi intermedi spostati sul terreno più dolce lì vicino; gli estremi (nodi, incroci) restano.
    const spostati = new Map();
    for (let f = 1; f < fissi.length - 1; f++) spostati.set(fissi[f], puntoFisso(carta, a.x[fissi[f]] * C, a.y[fissi[f]] * C));
    for (let f = 0; f < fissi.length - 1; f++) {
      const i0 = fissi[f], i1 = fissi[f + 1];
      const px = [], pz = [];
      for (let i = i0; i <= i1; i++) {
        const sp = spostati.get(i);
        px.push(sp ? sp[0] : a.x[i] * C); pz.push(sp ? sp[1] : a.y[i] * C);
      }
      tratti.push({
        ramo: a.id, classe: a.classe, px: Float64Array.from(px), pz: Float64Array.from(pz),
        riquadro: [Math.min(...px) - W, Math.min(...pz) - W, Math.max(...px) + W, Math.max(...pz) + W],
        fine: null,
      });
    }
  }
  s = { tratti, indice: new Map(), raggio: Math.max(...Object.values(STRADE.classi).map((k) => k.semi + k.banchina)) + S.raccordo + S.ritorno };
  _scena.set(carta, s);
  // Tracciati fini già calcolati nel Worker (precalcolaStrade): si rimettono ai tratti e si indicizzano.
  if (carta.stradeFini?.length === tratti.length) {
    tratti.forEach((t, id) => { if (carta.stradeFini[id]) { t.fine = carta.stradeFini[id]; indicizza(s, id); } });
    // Mondi salvati prima degli incroci a raso: si pareggiano qui (sui nuovi lo ha già fatto precalcolaStrade).
    if (!carta.strade.info?.incrociPiani) incrociPiani(carta);
    if (!carta.strade.info?.pendenze) pendenzeStrade(carta);
  }
  return s;
}

/**
 * Tratti della rete per le Scene, in sola lettura: { ramo (id di carta.strade.rami), classe, px, pz (m), fine: { x, z, h, … }
 * | null }. Per chi deve sapere dove passa una strada in un punto preciso (cartelli ai crocevia, js/3d/cartelli3d.js).
 */
export function trattiStrade(carta) { return stradeScena(carta).tratti; }

/** La porta di un luogo (con la normale) se (x, z) ci cade sopra, altrimenti null. */
function portaIn(carta, x, z) {
  for (const l of carta.luoghi ?? []) {
    const P = l.porta;
    if (!P || P.nx === undefined) continue;
    // Monastero (js/mondo/siti.js, portaMonastero): la porta sta sul piano della rocca, che fa da soglia.
    if (Math.abs(P.x - x) < 1 && Math.abs(P.z - z) < 1) return { ...P, borgo: P.monastero ? l.piani?.[0] : l.piani?.[1] };
    // Borgo con la rampa lungo le mura (M7): la strada finisce dove la rampa tocca terra, `porta.arrivo`.
    const A = P.arrivo;
    if (A && Math.abs(A.x - x) < 1 && Math.abs(A.z - z) < 1) return { ...A, arrivo: true };
  }
  return null;
}

/** L'approdo con il pontile il cui punto di riva è (x, z), o null. */
function approdoIn(carta, x, z) {
  if (!carta.traghetti?.length) return null;
  for (const ap of approdiCarta(carta)) if (ap.tipo === 'pontile' && Math.abs(ap.a.px - x) < 1 && Math.abs(ap.a.pz - z) < 1) return ap;
  return null;
}

/** Estremo del tracciato fine: il punto della rete, o l'arrivo della rampa lungo le mura se la porta ne ha una. */
function estremo(carta, x, z) {
  for (const l of carta.luoghi ?? []) {
    const P = l.porta;
    if (P?.arrivo && Math.abs(P.x - x) < 1 && Math.abs(P.z - z) < 1) return [P.arrivo.x, P.arrivo.z];
  }
  return [x, z];
}

/**
 * Rampa fuori dalla porta di un borgo, come la costruisce js/3d/borgo3d.js (RAMPA_PORTA: dalla soglia, `sporgenza` m
 * fuori dal muro, scende al terreno in 3–24 m al più al 20 %): restituisce la distanza dalla porta dove finisce e la
 * quota lì. La strada fa lo stesso tratto dritto e la stessa quota, così strada e rampa coincidono (segnalato
 * dall'utente: all'ingresso non combaciavano).
 */
function rampaPorta(carta, P) {
  const RAMPA = RAMPA_PORTA;
  const q = (d) => terrenoLuoghi(carta, P.x + P.nx * d, P.z + P.nz * d, { quota: 0, livello: NaN });
  // Monastero (siti.js, portaMonastero): davanti al piano della rocca c'è il fosso del terrapieno, più basso della soglia;
  // la rampa parte dalla soglia, non dal fondo del fosso (prima: 2,5 m in 4 m davanti al varco).
  const qs = P.monastero && P.borgo ? quotaPiano(P.borgo, P.x - P.nx * 3, P.z - P.nz * 3) : q(RAMPA.sporgenza);
  let lunga = RAMPA.minima, migliore = Infinity;
  for (let l = RAMPA.minima; l <= RAMPA.massima; l += 0.5) {
    const g = Math.abs(qs - q(RAMPA.sporgenza + l)) / l;
    if (g < migliore) { migliore = g; lunga = l; }
    if (g <= RAMPA.pendenza) break;
  }
  const fine = RAMPA.sporgenza + lunga;
  return { fine, quota: q(fine) };
}

/** Quota del terreno senza strade (rilievo e fiumi); in esito.livello il pelo dell'acqua se il punto è nell'alveo. */
function terreno(carta, x, z, esito) {
  return scavaFiumi(carta, x, z, quotaMondo(carta, x, z), esito);
}
/** Terreno con i terrapieni dei luoghi (le loro scarpate a 25° ci sono anche per la strada: quotaFinale le mette sopra). */
function terrenoLuoghi(carta, x, z, esito) {
  // Con il piazzale e la discesa degli approdi (scena.js): la strada che arriva al pontile sta sul terreno scavato.
  return scavaApprodi(carta, x, z, spianaLuoghi(carta, x, z, terreno(carta, x, z, esito)));
}

/** true se il segmento (a → b) passa entro `m` m da un pezzo di rampa (campioni ogni ~5 m). */
function passoSuRampa(rampe, ax, az, bx, bz, m) {
  const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 5));
  for (let i = 1; i < n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
    for (const p of rampe) if (distanzaPiano(p, x, z) < m) return true;
  }
  return false;
}

/** Tracciato fine di un tratto: griglia di 20 m nel corridoio, costo per passo con la pendenza della classe. */
/**
 * Tornanti del tracciato (punti a passo costante): ogni inversione diventa un arco di raggio per classe
 * (STRADE.scena.tornante). Asse del tornante: dall'apice al punto di mezzo delle gambe a `braccio` punti; centro a
 * `raggio` m dall'apice verso le gambe. Le gambe si spostano di lato fino a stare almeno a `raggio` m dall'asse, pieno
 * all'altezza del centro e niente a `sfuma` m prima; i punti oltre il centro si sostituiscono con l'arco. Restituisce
 * gli archi { i0, i1, cx, cz, r } nei nuovi indici (vuoto: nessun tornante) e, se ce ne sono, fx e fz nuovi. I centri
 * in `vietati` ([x, z]) restano com'erano (il piazzale toccava un'altra strada: tornantiSuAltre).
 */
function allargaTornanti(fx, fz, classe, vietati = null) {
  const S = STRADE.scena, Tn = S.tornante, R = Tn.raggio[classe] ?? 6, b = Tn.braccio, K = STRADE.classi[classe];
  let x = fx.slice(), z = fz.slice();
  const cosAt = (i) => {
    const ax = x[i] - x[i - 4], az = z[i] - z[i - 4], bx = x[i + 4] - x[i], bz = z[i + 4] - z[i];
    return (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1);
  };
  // Apici, dall'ultimo al primo (le sostituzioni non spostano quelli ancora da fare).
  const apici = [];
  for (let i = b + 4; i < x.length - b - 4; i++) {
    if (cosAt(i) > Tn.coseno) continue;
    let j = i, a = i, mc = 2;
    while (j + 1 < x.length - b - 4 && cosAt(j + 1) <= Tn.coseno) j++;
    for (let k = i; k <= j; k++) { const v = cosAt(k); if (v < mc) { mc = v; a = k; } }
    apici.push(a); i = j + 1;
  }
  // Solo con posto attorno: almeno `distacco` m di strada (in punti) fino all'apice vicino. Le «scale» di tornanti a
  // 20–30 m l'uno dall'altro non hanno spazio per un arco (passo successivo: tornanti più lunghi nella ricerca).
  const distacco = Math.ceil((Math.PI * R + Tn.distacco) / S.passo);
  const archi = [];
  for (let q = apici.length - 1; q >= 0; q--) {
    const a = apici[q];
    if (a - b < 2 || a + b > x.length - 3) continue;
    if ((q > 0 && a - apici[q - 1] < distacco) || (q < apici.length - 1 && apici[q + 1] - a < distacco)) continue;
    const mx = (x[a - b] + x[a + b]) / 2, mz = (z[a - b] + z[a + b]) / 2;
    let dx = x[a] - mx, dz = z[a] - mz;
    const dl = Math.hypot(dx, dz);
    if (dl < 1) continue;
    dx /= dl; dz /= dl;
    const nx = -dz, nz = dx, cx = x[a] - dx * R, cz = z[a] - dz * R;
    if (vietati?.some(([vx, vz]) => Math.hypot(vx - cx, vz - cz) < 6)) continue;
    const t = (i) => (x[i] - cx) * dx + (z[i] - cz) * dz, l = (i) => (x[i] - cx) * nx + (z[i] - cz) * nz;
    let sA = 0, sB = 0;
    for (let i = a - b; i < a - 1; i++) sA += l(i);
    for (let i = a + 2; i <= a + b; i++) sB += l(i);
    sA = Math.sign(sA); sB = Math.sign(sB);
    if (!sA || sA === sB) continue;
    let iA = -1, jB = -1;
    for (let i = a - b; i <= a; i++) if (t(i) < 0) iA = i;
    for (let i = a + b; i >= a; i--) if (t(i) < 0) jB = i;
    if (iA < 0 || jB < 0 || iA >= jB) continue;
    // Posto in pianta: nessun altro pezzo della strada (fuori da questo tornante) entro il piazzale con la carreggiata e
    // la banchina sua e dell'altro pezzo. Le «scale» di gambe parallele a ~20 m restano come sono.
    const oltre = b + Math.ceil(Tn.sfuma / S.passo) + 4, libero = R + 2 * K.semi + K.banchina;
    let occupato = false;
    for (let i = 0; i < x.length && !occupato; i++) if ((i < a - oltre || i > a + oltre) && Math.hypot(x[i] - cx, z[i] - cz) < libero) occupato = true;
    if (occupato) continue;
    // Gambe più larghe vicino al centro.
    const sposta = (i, s) => {
      const ti = t(i), li = l(i), w = 1 - Math.min(1, Math.max(0, -ti / Tn.sfuma)), lw = w * w * (3 - 2 * w) * R;
      if (s * li >= lw) return;
      const nl = s * lw;
      x[i] = cx + dx * ti + nx * nl; z[i] = cz + dz * ti + nz * nl;
    };
    for (let i = Math.max(0, a - oltre); i <= iA; i++) { if (-t(i) > Tn.sfuma) continue; sposta(i, sA); }
    for (let i = jB; i < Math.min(x.length, a + oltre); i++) { if (-t(i) > Tn.sfuma) continue; sposta(i, sB); }
    // Arco da una gamba all'altra passando per l'apice.
    const n = Math.max(3, Math.ceil(Math.PI * R / S.passo)), ax = [], az = [];
    for (let k = 0; k <= n; k++) {
      const f = Math.PI * k / n;
      ax.push(cx + dx * R * Math.sin(f) + nx * sA * R * Math.cos(f)); az.push(cz + dz * R * Math.sin(f) + nz * sA * R * Math.cos(f));
    }
    const delta = ax.length - (jB - iA - 1);
    x = [...x.slice(0, iA + 1), ...ax, ...x.slice(jB)]; z = [...z.slice(0, iA + 1), ...az, ...z.slice(jB)];
    for (const A of archi) { A.i0 += delta; A.i1 += delta; }
    archi.push({ i0: iA + 1, i1: iA + ax.length, cx, cz, dx, dz, r: R });
  }
  if (archi.length) { archi.fx = x; archi.fz = z; }
  return archi;
}

function tracciaTratto(carta, tr, W) { return completa(tracciaTrattoAPezzi(carta, tr, W)); }

/** tracciaTratto a pezzi: yield ogni PEZZO celle della griglia e ogni PEZZO passi della ricerca. */
/**
 * Metri di tracciato con la pendenza (su 10 m) oltre `troppoRipido.fattore`·pmax della classe, ponti e guadi esclusi.
 */
function metriRipidi(f, classe) {
  const lim = STRADE.classi[classe].pmax * STRADE.scena.troppoRipido.fattore, m = f.x.length, s = new Float64Array(m);
  for (let i = 1; i < m; i++) s[i] = s[i - 1] + Math.hypot(f.x[i] - f.x[i - 1], f.z[i] - f.z[i - 1]);
  let tot = 0;
  for (let i = 0, j = 0; i < m - 1; i++) {
    while (j < m - 1 && s[j] - s[i] < 10) j++;
    if (s[j] - s[i] < 9) break;
    if (f.tipo[i] || f.tipo[j]) continue;
    if (Math.abs(f.h[j] - f.h[i]) / (s[j] - s[i]) > lim) tot += s[i + 1] - s[i];
  }
  return tot;
}

/**
 * Tracciato fine di un tratto; se sale troppo ripido per più di `troppoRipido.metri` m (segnalato dall'utente: sentiero
 * non percorribile, 570549 45460,67480, 1100 m di dislivello in 2,8 km chiusi nel corridoio: zig-zag di 20 m al 35–54 %),
 * di nuovo in un corridoio `troppoRipido.largo` volte più largo, dove c'è posto per gambe lunghe; vince il meno ripido.
 */
function* tracciaTrattoAPezzi(carta, tr, W = STRADE.scena.corridoio) {
  const f = yield* tracciaTrattoBase(carta, tr, W), TR = STRADE.scena.troppoRipido;
  if (!f.ok || W !== STRADE.scena.corridoio) return f;
  const r0 = metriRipidi(f, tr.classe);
  if (r0 <= TR.metri) return f;
  const g = yield* tracciaTrattoBase(carta, tr, TR.largo * W);
  return g.ok && metriRipidi(g, tr.classe) < r0 ? g : f;
}

function* tracciaTrattoBase(carta, tr, W = STRADE.scena.corridoio) {
  const S = STRADE.scena, K = STRADE.classi[tr.classe], g = S.cella;
  const np = tr.px.length, px = Array.from(tr.px), pz = Array.from(tr.pz);
  [px[0], pz[0]] = estremo(carta, px[0], pz[0]);
  [px[np - 1], pz[np - 1]] = estremo(carta, px[np - 1], pz[np - 1]);
  // I fiumi attorno devono essere già cercati: la strada si appoggia sul terreno con i fiumi definitivi.
  const rx0 = Math.min(...px) - W, rz0 = Math.min(...pz) - W, rx1 = Math.max(...px) + W, rz1 = Math.max(...pz) + W;
  raffinaZona(carta, (rx0 + rx1) / 2, (rz0 + rz1) / 2, Math.max(rx1 - rx0, rz1 - rz0) / 2);
  const x0 = rx0, z0 = rz0;
  const nx = Math.ceil((rx1 - rx0) / g) + 1, nz = Math.ceil((rz1 - rz0) / g) + 1, N = nx * nz;
  const d2 = new Float64Array(N).fill(Infinity);
  for (let i = 0; i < np - 1; i++) {
    const vx = px[i + 1] - px[i], vz = pz[i + 1] - pz[i], l2 = vx * vx + vz * vz;
    const c0 = Math.max(0, Math.floor((Math.min(px[i], px[i + 1]) - W - x0) / g));
    const c1 = Math.min(nx - 1, Math.ceil((Math.max(px[i], px[i + 1]) + W - x0) / g));
    const r0 = Math.max(0, Math.floor((Math.min(pz[i], pz[i + 1]) - W - z0) / g));
    const r1 = Math.min(nz - 1, Math.ceil((Math.max(pz[i], pz[i + 1]) + W - z0) / g));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const x = x0 + c * g, z = z0 + r * g, k = r * nx + c;
        let u = l2 > 0 ? ((x - px[i]) * vx + (z - pz[i]) * vz) / l2 : 0;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const dx = x - px[i] - vx * u, dz = z - pz[i] - vz * u, d = dx * dx + dz * dz;
        if (d < d2[k]) d2[k] = d;
      }
    }
  }
  const A = { x: px[0], z: pz[0] }, B = { x: px[np - 1], z: pz[np - 1] };
  const portaA = portaIn(carta, A.x, A.z), portaB = portaIn(carta, B.x, B.z);
  const davanti = (P, x, z) => {
    const dx = x - P.x, dz = z - P.z, av = dx * P.nx + dz * P.nz, lat = Math.abs(dx * P.nz - dz * P.nx);
    return av > -S.cella * 0.5 && lat < S.portaCono[0] + av * S.portaCono[1];
  };
  const vicinoDi = (E, P) => (x, z) => { const d = Math.hypot(x - E.x, z - E.z); return d < 40 && (!P || d < S.cella * 0.75 || davanti(P, x, z)); };
  const vicinoA = vicinoDi(A, portaA), vicinoB = vicinoDi(B, portaB);
  const hq = new Float64Array(N).fill(NaN), acqua = new Float32Array(N);   // 0 asciutto, >0 metri d'acqua
  const serpe = new Float32Array(N), SP = S.serpeggia, semeSerpe = derivaSeme(carta.seme, 0x5e7e);
  const mura = new Uint8Array(N);                                       // 1: scarpata di un terrapieno
  const presso = new Uint8Array(N);                                     // 1: entro 40 m da una rampa (controllo dei passi)
  const esito = { quota: 0, livello: NaN };
  const base = !!carta.terrenoBase;        // terreno della ricerca dalla griglia senza strade
  // Solo i piani dei luoghi vicini al tratto (prima tutti, per ogni cella: metà del tempo delle strade).
  const piani = [];
  for (const l of carta.luoghi ?? []) {
    const m = (l.raggioPiani ?? 300) + 100;
    if (l.x < rx0 - m || l.x > rx1 + m || l.z < rz0 - m || l.z > rz1 + m) continue;
    for (const p of l.piani ?? []) piani.push(p);
  }
  const rampe = piani.filter((p) => p.tipo === 'rampa' && !p.monastero);   // la rampa del monastero è la strada d'ingresso
  for (let k = 0; k < N; k++) {
    if (d2[k] > W * W) continue;
    if (k % PEZZO === 0) yield;
    const x = x0 + (k % nx) * g, z = z0 + ((k / nx) | 0) * g;
    // Terreno della ricerca: dalla griglia senza strade dove il terreno è dolce (la ricerca liscia comunque le quote
    // su ~60 m, quindi là il dettaglio sotto il passo della griglia non cambia il percorso). Sui versanti ripidi la
    // griglia appiattisce dossi e incisioni e la strada ci finisce dentro: lì la quota si ricalcola esatta.
    let h, preciso = !base;
    if (!base) h = terrenoLuoghi(carta, x, z, esito);
    else {
      if (terrenoRipido(carta, x, z)) { h = terrenoLuoghi(carta, x, z, esito); preciso = true; }
      else h = quotaBase(carta, x, z);
    }
    const lago = livelloLago(carta, x, z);
    if (!Number.isNaN(lago) || h < 0) continue;                      // laghi e mare: fuori
    // Terrapieni di rocca e borgo: niente strada sui piani (le scarpate sì: la porta sta sul bordo del borgo,
    // tra le scarpate dei terrazzi), tranne vicino agli estremi. A una porta solo nel cono davanti al varco: prima
    // valeva in tutto il cerchio di 40 m, e la strada correva rasente alle mura (anche sul terrapieno) fino alla porta
    // [segnalato dall'utente, seme 196631, rocca 1: una carrareccia arrivava di lato lungo il muro].
    const vicino = vicinoA(x, z) || vicinoB(x, z);
    let dp = Infinity, sp = 0, dRampa = Infinity;
    for (const p of piani) {
      const d = distanzaPiano(p, x, z);
      if (p.tipo === 'rampa') { if (!p.monastero && d < dRampa) dRampa = d; continue; }
      if (d < dp) { dp = d; sp = p.s; }
    }
    if (!vicino && dp < 0) continue;
    // La rampa lungo le mura (M7) non è strada: mai sopra né rasente, nemmeno vicino all'arrivo (prima la strada le
    // correva accanto per decine di metri e il terreno disegnato tra le due saliva a 37°).
    if (dRampa < S.rampaMargine) continue;
    if (dRampa < 40) presso[k] = 1;
    // Sulle scarpate dei terrapieni (rasente alle mura) costa di più, tranne vicino agli estremi: le strade di
    // passaggio girano al largo, alla porta si arriva per la diramazione.
    if (!vicino && dp < sp + S.mura.oltre) mura[k] = 1;
    // Vicino a una porta (`portaLargo` m), fuori dal cono davanti al varco, la fascia rasente alle mura costa `portaCosto`
    // volte: la strada esce dritta e gira al largo. Un divieto secco faceva fallire 44 ricerche su 30 semi in più.
    if (!vicino && dp < sp + S.mura.oltre && ((portaA && Math.hypot(x - A.x, z - A.z) < S.portaLargo) || (portaB && Math.hypot(x - B.x, z - B.z) < S.portaLargo))) mura[k] = 2;
    hq[k] = h;
    serpe[k] = Math.max(SP.minimo, 1 + SP.ampiezza * fbm(x, z, semeSerpe, SP.lunghezza, SP.ottave));   // mai ≤ 0: la ricerca non finirebbe
    // L'acqua la dice scavaFiumi, che dalla griglia non si saprebbe; ma solo dove un alveo può esserci davvero, cioè
    // vicino a un corso d'acqua (mappa delle distanze): altrove è asciutto e si risparmia il calcolo del terreno.
    if (preciso) acqua[k] = Number.isNaN(esito.livello) ? 0 : Math.max(0.01, esito.livello - h);
    else if (distanzaAcqua(carta, x, z) < S.vicinoAcqua) {
      const hf = terreno(carta, x, z, esito);
      if (!Number.isNaN(esito.livello)) acqua[k] = Math.max(0.01, esito.livello - hf);
    }
  }
  const cellaDi = (x, z) => Math.min(nz - 1, Math.max(0, Math.round((z - z0) / g))) * nx + Math.min(nx - 1, Math.max(0, Math.round((x - x0) / g)));
  const sA = cellaDi(A.x, A.z), sB = cellaDi(B.x, B.z);
  for (const s of [sA, sB]) if (Number.isNaN(hq[s])) { hq[s] = terreno(carta, x0 + (s % nx) * g, z0 + ((s / nx) | 0) * g, esito); acqua[s] = 0; }
  // Pendenze sul terreno lisciato (media su ~60 m, `lisciaTerreno` passate): la strada segue la forma del versante
  // e fa tornanti ampi, invece di zigzagare tra le gobbe del rilievo fine. Conta però anche la pendenza vera (media
  // su ~40 m, `lisciaVera` passate): su una cima stretta la lisciatura la nascondeva e la strada saliva dritta a 30°
  // verso la rocca (segnalato dall'utente).
  let hv = null;
  for (let it = 0; it < S.lisciaTerreno; it++) {
    if (it === S.lisciaVera) hv = hq.slice();
    const t = hq.slice();
    for (let k = 0; k < N; k++) {
      if (Number.isNaN(hq[k])) continue;
      const r = (k / nx) | 0, c = k - r * nx;
      let somma = 0, n = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const cc = c + a, rr = r + b;
        if (cc < 0 || rr < 0 || cc >= nx || rr >= nz) continue;
        const v = t[rr * nx + cc];
        if (!Number.isNaN(v)) { somma += v; n++; }
      }
      hq[k] = somma / n;
    }
  }
  const dist = new Float64Array(N).fill(Infinity), da = new Int32Array(N).fill(-1);
  const coda = nuovaCoda(8192);
  dist[sA] = 0; coda.spingi(sA, 0);
  let passi = 0;
  while (!coda.vuota) {
    if (++passi % (PEZZO * 4) === 0) yield;
    const d = coda.testa, k = coda.togli();
    if (d > dist[k]) continue;
    if (k === sB) break;
    const r = (k / nx) | 0, c = k - r * nx;
    // Direzione d'arrivo (dal predecessore): le svolte costano (approssimazione: lo stato non ha la direzione).
    const pk = da[k];
    let ux = 0, uz = 0;
    if (pk >= 0) { ux = c - (pk % nx); uz = r - ((pk / nx) | 0); const lu = Math.hypot(ux, uz); ux /= lu; uz /= lu; }
    for (let v = 0; v < 16; v++) {
      const cc = c + DX[v], rr = r + DY[v];
      if (cc < 0 || rr < 0 || cc >= nx || rr >= nz) continue;
      const kk = rr * nx + cc;
      if (Number.isNaN(hq[kk])) continue;
      let km = -1;
      if (v >= 8) { km = (r + Math.round(DY[v] / 2)) * nx + c + Math.round(DX[v] / 2); if (Number.isNaN(hq[km])) continue; }
      // Vicino a una rampa anche il passo, non solo i suoi estremi (segnalato dall'utente dopo la #316: una carrareccia di
      // passaggio tagliava di sbieco il piede della rampa; i nodi stavano a 6 m, il passo da 28–45 m ci passava sopra).
      if ((presso[k] || presso[kk]) && k !== sA && kk !== sB && passoSuRampa(rampe, x0 + c * g, z0 + r * g, x0 + cc * g, z0 + rr * g, S.rampaMargine / 2)) continue;
      const L = LUNGO[v] * g, p = Math.max(Math.abs(hq[kk] - hq[k]), hv ? Math.abs(hv[kk] - hv[k]) : 0) / L, pp = p / K.p0;
      if (p > S.parete) continue;               // parete (affioramenti della landa): la strada gira attorno
      // Terreno non uniforme anche in piano (richiesta dell'utente: «km e km dritti», le strade dell'epoca giravano attorno
      // ad avvallamenti, boschi, fondi bagnati): un rumore a bassa frequenza moltiplica il costo, la strada devia dolce.
      // Solo in piano (pendenza sotto `piano`): sul ripido il rumore faceva ondeggiare le gambe dei tornanti.
      const inPiano = 1 - smoothstep(SP.piano[0], SP.piano[1], p);
      let costo = L * (1 + pp * pp) * (1 + inPiano * (0.5 * (serpe[k] + serpe[kk]) - 1));
      if (p > K.pmax) costo *= 1 + S.oltre * (p - K.pmax) / K.pmax;
      // Oltre la pendenza comoda il costo cresce col quadrato (richiesta dell'utente: sul ripido una diagonale lunga a mezza
      // costa e pochi tornanti larghi, non la massima pendenza né lo zig-zag fitto al limite).
      if (p > K.comodo) { const q = (p - K.comodo) / K.comodo; costo *= 1 + S.ripido * q * q; }
      const w = Math.max(acqua[kk], km >= 0 ? acqua[km] : 0);
      if (w > 0) costo *= w > 0.9 ? S.acqua : S.guado;
      const via = Math.sqrt(d2[kk]) / W;
      costo += L * S.attrazione * via * via;
      if (mura[kk]) costo *= mura[kk] === 2 ? S.portaCosto : S.mura.costo;
      // Svolta: piena per un'inversione, quasi nulla per una curva dolce (quadrato della frazione d'angolo). Lineare,
      // con 600 m a inversione (#392), anche una curva di 30° costava ~80 m e in piano la linea dritta vinceva sempre
      // (segnalato dall'utente: strade dritte per 5–7 km).
      // In pendenza invece lineare, come nella #405: col quadrato un'inversione spezzata in più curve medie costava poco e
      // tornavano le scale di tornanti stretti (segnalato dall'utente dopo la #412: «siamo tornati da capo con i tornanti»).
      if (pk >= 0) {
        const sv = (1 - (ux * DX[v] + uz * DY[v]) / LUNGO[v]) / 2;
        let parete = 1;
        if (sv > 0.25) {                         // solo per le svolte vere: pendenza del versante nella cella della svolta
          const hh = hv ?? hq, gx = (c > 0 && c < nx - 1) ? (hh[k + 1] - hh[k - 1]) / (2 * g) : 0, gz = (r > 0 && r < nz - 1) ? (hh[k + nx] - hh[k - nx]) / (2 * g) : 0;
          const pv = Math.hypot(gx || 0, gz || 0);
          parete = 1 + S.svoltaParete.fattore * smoothstep(S.svoltaParete.da, S.svoltaParete.a, pv);
        }
        costo += S.svolta[tr.classe] * parete * ((1 - inPiano) * S.svoltaPendenza * sv + inPiano * sv * sv);
      }
      const nd = d + costo;
      if (nd < dist[kk]) { dist[kk] = nd; da[kk] = k; coda.spingi(kk, nd); }
    }
  }
  let cammino;
  if (Number.isFinite(dist[sB])) cammino = percorsoDa(da, sB);
  else cammino = null;
  let xs, zs;
  if (cammino) {
    xs = cammino.map((k) => x0 + (k % nx) * g); zs = cammino.map((k) => z0 + ((k / nx) | 0) * g);
    xs[0] = A.x; zs[0] = A.z; xs[xs.length - 1] = B.x; zs[zs.length - 1] = B.z;
  } else {                                           // nessun passaggio nel corridoio: la rete com'è
    xs = Array.from(px); zs = Array.from(pz);
  }
  // Punti a passo costante, poi media mobile con estremi fissi.
  const rx = [xs[0]], rz = [zs[0]];
  let resto = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const l = Math.hypot(xs[i + 1] - xs[i], zs[i + 1] - zs[i]);
    let u = S.passo - resto;
    while (u < l) { const f = u / l; rx.push(xs[i] + (xs[i + 1] - xs[i]) * f); rz.push(zs[i] + (zs[i + 1] - zs[i]) * f); u += S.passo; }
    resto = l - (u - S.passo);
  }
  rx.push(xs[xs.length - 1]); rz.push(zs[zs.length - 1]);
  const liscia = (arr, R, passate) => {
    let a = arr.slice();
    for (let it = 0; it < passate; it++) {
      const b = a.slice();
      for (let i = 1; i < a.length - 1; i++) {
        const r = Math.min(R, i, a.length - 1 - i);
        let s = 0;
        for (let j = i - r; j <= i + r; j++) s += a[j];
        b[i] = s / (2 * r + 1);
      }
      a = b;
    }
    return a;
  };
  let fx = liscia(rx, ...S.liscia), fz = liscia(rz, ...S.liscia);
  // Alla porta di un borgo la strada arriva dritta, lungo la normale della porta (prima arrivava di sbieco e finiva
  // contro il muro accanto all'arco): gli ultimi S.portaDritta m sono un segmento sulla normale.
  for (const inizio of [true, false]) {
    const ex = inizio ? fx[0] : fx[fx.length - 1], ez = inizio ? fz[0] : fz[fz.length - 1];
    const P = portaIn(carta, ex, ez);
    if (!P) continue;
    const R = P.arrivo ? S.portaDritta : Math.max(S.portaDritta, rampaPorta(carta, P).fine + 4), X = [], Z = [];
    for (let t = 0; t < R - 1e-6; t += S.passo) { X.push(P.x + P.nx * t); Z.push(P.z + P.nz * t); }
    // Via tutti i punti fino all'ultimo (dalla porta) ancora vicino o non ancora davanti alla porta: se il
    // tracciato costeggiava le mura prima di arrivare, quel pezzo resterebbe come una seconda strada accanto.
    const n0 = fx.length, ord = inizio ? (i) => i : (i) => n0 - 1 - i;
    let ultimo = -1;
    for (let i = 0; i < n0; i++) {
      const k = ord(i), dx = fx[k] - P.x, dz = fz[k] - P.z, d = Math.hypot(dx, dz), davanti = dx * P.nx + dz * P.nz;
      // Solo il tratto che il segmento dritto sostituisce. Prima si toglieva anche tutto ciò che entro 4R non stava
      // davanti alla porta: la curva con cui la strada gira attorno al borgo spariva e il buco si colmava con una corda
      // rasente alle mura (seme 196631, rocca 1). Ora la fascia lungo le mura la vieta già la ricerca (portaLargo).
      if (d <= R) ultimo = i;
    }
    const resto = [], restoZ = [];
    for (let i = ultimo + 1; i < n0; i++) { const k = ord(i); resto.push(fx[k]); restoZ.push(fz[k]); }
    if (!inizio) { resto.reverse(); restoZ.reverse(); }
    if (!resto.length) continue;
    if (inizio) { fx = [...X, ...resto]; fz = [...Z, ...restoZ]; } else { fx = [...resto, ...X.reverse()]; fz = [...restoZ, ...Z.reverse()]; }
    // Raccordo: niente gomito dove il tratto dritto incontra il resto (estremi fermi, la porta resta in asse); il
    // tratto dritto poi torna esatto (la media lo tirava verso il resto: la strada usciva di traverso dopo 5 m).
    fx = liscia(fx, 1, 2); fz = liscia(fz, 1, 2);
    for (let q = 0; q < X.length - 1; q++) { const k = inizio ? q : fx.length - 1 - q; fx[k] = P.x + P.nx * q * S.passo; fz[k] = P.z + P.nz * q * S.passo; }
  }
  const archi = allargaTornanti(fx, fz, tr.classe, tr.senzaTornanti);
  if (archi.length) { fx = archi.fx; fz = archi.fz; }
  guadiDritti(carta, fx, fz, archi, esito);
  // Quota della strada: il terreno lungo il percorso, saltando l'acqua (lì passerà un ponte o un guado), lisciata.
  const m = fx.length, h = new Array(m), bagnato = new Uint8Array(m), pelo = new Float64Array(m), suolo = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    h[i] = suolo[i] = terrenoLuoghi(carta, fx[i], fz[i], esito);
    bagnato[i] = Number.isNaN(esito.livello) ? 0 : 1; pelo[i] = esito.livello;
  }
  let prima = -1;
  for (let i = 0; i < m; i++) {
    if (bagnato[i]) continue;
    if (prima >= 0 && i - prima > 1) for (let j = prima + 1; j < i; j++) h[j] = h[prima] + (h[i] - h[prima]) * (j - prima) / (i - prima);
    prima = i;
  }
  let hh = liscia(h, ...S.profilo);
  // Alla porta di un borgo la strada arriva alla quota della soglia (il pendio del borgo appena dentro), salendo o
  // scendendo in linea retta negli ultimi S.portaDritta m: davanti alla porta niente gradino e niente rampa lunga.
  hh = hh.slice();
  for (const inizio of [true, false]) {
    const k0 = inizio ? 0 : m - 1, P = portaIn(carta, fx[k0], fz[k0]);
    if (!P || !(P.borgo || P.arrivo)) continue;
    // All'arrivo della rampa lungo le mura la strada parte dalla sua quota (la rampa di pietra fa il resto).
    const qs = P.arrivo ? P.quota : quotaPiano(P.borgo, P.x - P.nx * 3, P.z - P.nz * 3);
    const rampa = P.arrivo ? { fine: 0.01, quota: P.quota } : rampaPorta(carta, P), R = rampa.fine;
    let kR = k0;
    for (let i = 0; i < m; i++) {
      const k = inizio ? i : m - 1 - i;
      if (Math.hypot(fx[k] - P.x, fz[k] - P.z) > R) { kR = k; break; }
    }
    // Fino alla fine della rampa la quota è quella della rampa (dalla soglia al terreno), poi si raccorda.
    const hR = rampa.quota, dR = R;
    for (let i = 0; i < m; i++) {
      const k = inizio ? i : m - 1 - i, d = Math.hypot(fx[k] - P.x, fz[k] - P.z);
      if (d <= R) continue;
      const w = 1 - Math.min(1, (d - R) / S.raccordoEstremi);
      if (w <= 0) break;
      hh[k] = hh[k] + (hR - hh[k]) * w;
    }
    for (let i = 0; i < m; i++) {
      const k = inizio ? i : m - 1 - i;
      if (k === kR) break;
      const d = Math.hypot(fx[k] - P.x, fz[k] - P.z);
      hh[k] = qs + (hR - qs) * Math.min(1, d / dR);
    }
  }
  // All'approdo la strada arriva alla quota dell'impalcato (pontileScena, scena.js): piana sul piazzale, poi raccordata
  // in `raccordoEstremi` m. Prima scendeva fino al punto di riva, quasi al pelo dell'acqua, e tra la strada e
  // l'impalcato restava un salto fino a 60 cm.
  for (const inizio of [true, false]) {
    const k0 = inizio ? 0 : m - 1, ap = approdoIn(carta, fx[k0], fz[k0]);
    if (!ap) continue;
    const Pn = pontileScena(carta, ap), piano = APPRODO_SCENA.piazzale[1];
    let d = 0;
    for (let i = 0; i < m; i++) {
      const k = inizio ? i : m - 1 - i;
      if (i > 0) { const q = inizio ? k - 1 : k + 1; d += Math.hypot(fx[k] - fx[q], fz[k] - fz[q]); }
      if (d > piano + S.raccordoEstremi) break;
      const w = d <= piano ? 1 : 1 - (d - piano) / S.raccordoEstremi;
      hh[k] = hh[k] + (Pn.y + APPRODO_SCENA.pianoPiazzale * Math.min(d, piano) - hh[k]) * w;
    }
  }
  // Pendenza massima del profilo (segnalato dall'utente: gradini a 30–57° verso una rocca): la quota della strada non
  // sale né scende più di `profiloMax`·pmax per metro; i gradini corti si tagliano o si riempiono, al più di `taglio` m
  // dal profilo di prima (oltre resta la salita: lì il tracciato avrebbe dovuto girare). Agli estremi (incroci, porte)
  // la quota resta quella di prima, raccordata su `raccordoEstremi` m.
  {
    const G = K.pmax * S.profiloMax, T = S.taglio, base = hh.slice();
    const lung = new Float64Array(m);
    for (let i = 1; i < m; i++) lung[i] = Math.hypot(fx[i] - fx[i - 1], fz[i] - fz[i - 1]);
    const F = base.slice(), B = base.slice();
    for (let i = 1; i < m; i++) F[i] = Math.min(Math.max(F[i], F[i - 1] - G * lung[i]), F[i - 1] + G * lung[i]);
    for (let i = m - 2; i >= 0; i--) B[i] = Math.min(Math.max(B[i], B[i + 1] - G * lung[i + 1]), B[i + 1] + G * lung[i + 1]);
    let d0 = 0;
    const dFine = new Float64Array(m);
    for (let i = m - 2; i >= 0; i--) dFine[i] = dFine[i + 1] + lung[i + 1];
    for (let i = 0; i < m; i++) {
      if (i > 0) d0 += lung[i];
      let v = (F[i] + B[i]) / 2;
      v = Math.min(Math.max(v, base[i] - T), base[i] + T);
      // Pieno entro la rampa della porta più lunga (RAMPA_PORTA), poi sfuma in raccordoEstremi m.
      const w = 1 - Math.min(1, Math.max(0, Math.min(d0, dFine[i]) - RAMPA_PORTA.sporgenza - RAMPA_PORTA.massima) / S.raccordoEstremi);
      hh[i] = v + (base[i] - v) * w;
    }
  }
  // Piazzali dei tornanti: l'arco alla quota del suo punto di mezzo, le gambe se ne staccano al più a pmax. Banda unica
  // su tutta la strada (fra due tornanti vicini le due rampe si incontrano; se non si può, a metà).
  const piazzali = [];
  if (archi.length) {
    const lo = new Float64Array(m).fill(-Infinity), hi = new Float64Array(m).fill(Infinity);
    for (const A of archi) {
      A.h = hh[(A.i0 + A.i1) >> 1];
      // Vicino all'acqua niente piazzale (nell'alveo il terreno non segue la strada).
      for (let k = Math.max(0, A.i0 - 4); k <= Math.min(m - 1, A.i1 + 4); k++) if (bagnato[k]) A.bagnato = true;
      if (!A.bagnato) for (let k = A.i0; k <= A.i1; k++) lo[k] = hi[k] = A.h;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let q = 1; q < m; q++) {
        const i = pass ? m - 1 - q : q, p = pass ? i + 1 : i - 1, L = K.pmax * Math.hypot(fx[i] - fx[p], fz[i] - fz[p]);
        if (lo[p] - L > lo[i]) lo[i] = lo[p] - L;
        if (hi[p] + L < hi[i]) hi[i] = hi[p] + L;
      }
    }
    // Mai più di `taglio` m dal profilo di prima: la banda con due tornanti vicini a quote molto diverse portava la strada
    // 30–90 m sopra o sotto il pendio (570549, 45391,67150: terrapieni e pareti fra le gambe). Lì l'arco resta in
    // pendenza (niente disco piano, sotto).
    for (let i = 0; i < m; i++) { const v = lo[i] > hi[i] ? (lo[i] + hi[i]) / 2 : hh[i] < lo[i] ? lo[i] : hh[i] > hi[i] ? hi[i] : hh[i]; hh[i] = Math.min(Math.max(v, hh[i] - S.taglio), hh[i] + S.taglio); }
    // Piazzale solo se l'arco è rimasto piano: due tornanti troppo vicini per il dislivello fra loro (rampe oltre pmax)
    // tengono la curva larga ma in pendenza, senza il disco piano (staccherebbe il bordo della strada).
    for (const A of archi) {
      let piano = !A.bagnato;
      for (let k = A.i0; k <= A.i1 && piano; k++) if (Math.abs(hh[k] - A.h) > 0.05) piano = false;
      piazzali.push({ x: A.cx, z: A.cz, dx: A.dx, dz: A.dz, r: A.r, h: A.h, piano });
    }
  }
  // Attraversamenti: corse di punti nell'acqua. Ponte (acqua profonda): impalcato piano tra le due rive asciutte e rampe;
  // guado: soglia di ghiaia poco sotto il pelo e discese nelle rive. tipo per punto: 0 strada, 1 ponte, 2 guado.
  const AT = S.attraversa, tipo = new Uint8Array(m), attraversamenti = [];
  const lungo = (a, b) => { let l = 0; for (let k = Math.min(a, b); k < Math.max(a, b); k++) l += Math.hypot(fx[k + 1] - fx[k], fz[k + 1] - fz[k]); return l; };
  for (let i = 0; i < m;) {
    if (!bagnato[i]) { i++; continue; }
    let j = i, prof = 0, peloMax = -Infinity;
    while (j < m && bagnato[j]) { prof = Math.max(prof, pelo[j] - suolo[j]); peloMax = Math.max(peloMax, pelo[j]); j++; }
    // Il ponte si appoggia per due punti (~10 m) su ciascuna riva: il terreno disegnato (un vertice ogni 7,8 m, quelli
    // nell'alveo restano bassi) sale davvero fino all'impalcato prima della testata [segnalato dall'utente: gradino].
    const a = Math.max(0, i - 2), b = Math.min(m - 1, j + 1), luce = lungo(a, b);
    const ponte = prof > AT.guado;
    let quota;
    if (ponte) {
      quota = Math.max(peloMax + AT.franco + AT.francoLuce * luce, hh[a], hh[b]);
      for (let k = a; k <= b; k++) { hh[k] = quota; tipo[k] = 1; }
      // Rampe: verso l'esterno la strada non scende più ripida della classe (rilevato fino all'impalcato).
      for (let k = a - 1; k >= 0; k--) { const v = quota - K.pmax * lungo(k, a); if (hh[k] >= v) break; hh[k] = v; }
      for (let k = b + 1; k < m; k++) { const v = quota - K.pmax * lungo(b, k); if (hh[k] >= v) break; hh[k] = v; }
    } else {
      quota = peloMax - AT.acquaGuado;
      for (let k = i; k < j; k++) { hh[k] = quota; tipo[k] = 2; }
      // Discese nelle rive alla pendenza della classe.
      for (let k = i - 1; k >= 0; k--) { const v = quota + K.pmax * lungo(k, i); if (hh[k] <= v) break; hh[k] = v; }
      for (let k = j; k < m; k++) { const v = quota + K.pmax * lungo(j - 1, k); if (hh[k] <= v) break; hh[k] = v; }
    }
    attraversamenti.push({ ponte, a, b, quota, pelo: peloMax, profondita: prof, luce });
    i = j;
  }
  return { x: Float64Array.from(fx), z: Float64Array.from(fz), h: Float64Array.from(hh), tipo, attraversamenti, semi: K.semi, ok: !!cammino,
    ...(piazzali.length ? { piazzali } : {}) };
}

/**
 * Guadi dritti (segnalato dall'utente: al guado la strada di là era spostata di ~10 m e la fila di pietre andava di
 * sbieco): per ogni corsa di punti nell'acqua bassa (non un ponte) i punti da `S.guadoDritto` m prima a `S.guadoDritto`
 * m dopo l'acqua si rimettono su una retta, nello stesso numero (gli indici dei piazzali dei tornanti restano validi);
 * la strada entra ed esce dall'acqua in asse. Niente se un tornante (arco) tocca quel tratto; se la retta passa in acqua
 * profonda prova una lunghezza più corta; all'ultima la prende comunque (se l'acqua lì è troppo fonda per guadare, il
 * profilo ci mette un ponte, dritto anch'esso). Modifica fx, fz sul posto.
 */
function guadiDritti(carta, fx, fz, archi, esito) {
  const S = STRADE.scena, AT = S.attraversa, m = fx.length;
  const bagnato = new Uint8Array(m), prof = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const h = terrenoLuoghi(carta, fx[i], fz[i], esito);
    if (!Number.isNaN(esito.livello)) { bagnato[i] = 1; prof[i] = esito.livello - h; }
  }
  const lungo = (a, b) => { let l = 0; for (let k = a; k < b; k++) l += Math.hypot(fx[k + 1] - fx[k], fz[k + 1] - fz[k]); return l; };
  for (let i = 1; i < m - 1;) {
    if (!bagnato[i]) { i++; continue; }
    let j = i, p = 0;
    while (j < m && bagnato[j]) { p = Math.max(p, prof[j]); j++; }
    if (p > AT.guado || j >= m - 1) { i = j; continue; }      // ponte, o acqua fino al capo: com'è
    // Retta dagli ultimi `guadoDritto` m asciutti di qua ai primi di là; se passa in acqua profonda (un'ansa), più corta.
    for (const D of S.guadoDritto) {
      let A = i - 1, B = j;                                   // ultimo asciutto di qua, primo di là
      while (A > 0 && !bagnato[A - 1] && lungo(A, i) < D) A--;
      while (B < m - 1 && !bagnato[B + 1] && lungo(j, B) < D) B++;
      if (archi.some((q) => q.i1 >= A && q.i0 <= B) || B - A < 2) break;
      const ax = fx[A], az = fz[A], bx = fx[B], bz = fz[B];
      // all'ultima lunghezza la retta si prende comunque: se passa dove l'acqua è più fonda, lì nasce un ponte (dritto)
      let ok = true;
      for (let k = A + 1; k < B && ok && D !== S.guadoDritto.at(-1); k++) {
        const t = (k - A) / (B - A), h = terrenoLuoghi(carta, ax + (bx - ax) * t, az + (bz - az) * t, esito);
        if (!Number.isNaN(esito.livello) && esito.livello - h > AT.guado) ok = false;
      }
      if (!ok) continue;
      for (let k = A + 1; k < B; k++) { const t = (k - A) / (B - A); fx[k] = ax + (bx - ax) * t; fz[k] = az + (bz - az) * t; }
      break;
    }
    i = j;
  }
}

/** Cerca il tracciato fine dei tratti di strada entro `raggio` m (in quadrato) da (cx, cz). Restituisce i ms. */
export function raffinaStrade(carta, cx, cz, raggio) { return completa(raffinaStradeAPezzi(carta, cx, cz, raggio)); }

/**
 * Due strade che arrivano alla stessa porta: la seconda finisce dove incontra la prima (si innesta), invece di correrle
 * accanto fino alla porta (segnalato dall'utente: «due strade arrivano alla porta senza unirsi»). Si accorcia il
 * tracciato fine di `tr` dal lato della porta fino all'ultimo punto ancora affiancato all'altra strada.
 */
function innestaAllaPorta(carta, tratti, tr) {
  const f = tr.fine, m = f.x.length;
  for (const inizio of [true, false]) {
    const k0 = inizio ? 0 : m - 1, P = portaIn(carta, f.x[k0], f.z[k0]);
    if (!P) continue;
    const altro = tratti.find((t) => t !== tr && t.fine && [0, t.fine.x.length - 1]
      .some((k) => Math.hypot(t.fine.x[k] - P.x, t.fine.z[k] - P.z) < 1));
    if (!altro) continue;
    const g = altro.fine, soglia = g.semi + f.semi + 1.5;
    const vicino = (x, z) => {
      for (let j = 0; j < g.x.length; j++) if (Math.hypot(g.x[j] - x, g.z[j] - z) < soglia) return true;
      return false;
    };
    // Dalla porta verso fuori: ultimo punto ancora affiancato all'altra strada (entro 400 m dalla porta).
    let taglio = 0;
    for (let i = 1; i < m; i++) {
      const k = inizio ? i : m - 1 - i;
      if (Math.hypot(f.x[k] - P.x, f.z[k] - P.z) > 400) break;
      if (vicino(f.x[k], f.z[k])) taglio = i; else if (i - taglio > 3) break;
    }
    if (taglio < 2 || m - taglio < 4) continue;
    const tieni = inizio ? [taglio, m] : [0, m - taglio];
    const sl = (a) => Array.from(a.slice(tieni[0], tieni[1]));
    const x = sl(f.x), z = sl(f.z), h = sl(f.h), tipo = sl(f.tipo);
    // Il capo tagliato finisce SULL'asse dell'altra strada, non a fianco (segnalato dall'utente: agli innesti presso le
    // porte la strada si fermava a 3–8 m dall'altra e lasciava un cuneo di prato). Si aggiunge il punto dell'altra più vicino.
    const kt = inizio ? 0 : x.length - 1;
    let jg = 0, md = Infinity;
    for (let j = 0; j < g.x.length; j++) { const d = Math.hypot(g.x[j] - x[kt], g.z[j] - z[kt]); if (d < md) { md = d; jg = j; } }
    let sposta = 0;
    if (md > 0.5) {
      if (inizio) { x.unshift(g.x[jg]); z.unshift(g.z[jg]); h.unshift(g.h[jg]); tipo.unshift(0); sposta = 1; }
      else { x.push(g.x[jg]); z.push(g.z[jg]); h.push(g.h[jg]); tipo.push(0); }
    }
    tr.fine = { ...f, x: Float64Array.from(x), z: Float64Array.from(z), h: Float64Array.from(h), tipo: Uint8Array.from(tipo),
      attraversamenti: f.attraversamenti.map((a) => ({ ...a, a: a.a - tieni[0] + sposta, b: a.b - tieni[0] + sposta }))
        .filter((a) => a.a >= sposta && a.b < tieni[1] - tieni[0] + sposta) };
    return;
  }
}

/**
 * Strade che convergono sulla stessa meta si fondono [segnalato dall'utente, seme 259699: due strade per la stessa rocca
 * correvano affiancate per centinaia di metri fino al borgo, «a tratti doppie e a tratti fuse»: là si intrecciavano a
 * 5–90 m l'una dall'altra per ~1 km]. Regola: due tratti fini con un estremo in comune (porta, incrocio, villaggio), o
 * con l'estremo dell'uno sul fianco dell'altro, che da lì corrono entro `distanza` m (buchi fino a `buco` m) per almeno
 * `minimo` m sono una strada sola. Il meno importante (classe; a parità il più corto) si taglia dove i due si separano e
 * finisce sull'altro con un raccordo (un passo, o un tratto cercato come le strade se il tronco è a più di `raccordo` m);
 * l'altro porta il tronco comune fino alla meta. I primi `distanza` m dal capo non contano: tratti consecutivi dello
 * stesso ramo e strade che arrivano di traverso non si toccano. Sulla Carta i due rami passavano per celle diverse (1 km), quindi non
 * diventavano un tronco comune; nel tracciato fine scendevano nello stesso fondovalle. `innestaAllaPorta` faceva già
 * questo, ma solo alle porte, entro 400 m e sotto ~8 m di distanza. Misurato su 30 semi (docs/ESPLORAZIONE_3D.md).
 */
export const FUSIONE = { distanza: 60, buco: 150, bucoInnesto: 300, minimo: 120, estremo: 3, innesto: 12, raccordo: 15, cono: 0.34, salita: 0.9, prove: 4, giro: 1.4, giroExtra: 20, base: 3, svolta: -0.34,
  tocca: 3, toccaQuota: 0.5 };   // ripiego dell'innesto: le due strade entro `tocca` m e `toccaQuota` m di quota
/**
 * Strade doppie larghe (segnalato dall'utente, 21/12/2026: da una città 3–4 strade quasi parallele a poche centinaia di
 * metri l'una dall'altra, ognuna coi suoi tornanti, che si intrecciano). Sulla Carta partivano in direzioni diverse; il
 * tracciato fine le portava nella stessa valle. Secondo giro di fondiConvergenti con `distanza` larga: la strada minore
 * corre col tronco fin dove le due si separano e lo raggiunge con un raccordo cercato, nel punto in cui gli è più vicina
 * (`stretto`: fra la metà e la fine del tratto affiancato), così il raccordo resta corto.
 */
export const FUSIONE_LARGA = { ...FUSIONE, distanza: 300, buco: 200, bucoInnesto: 300, minimo: 700, stretto: 0.85, prove: 6, giro: 2.5, giroExtra: 60 };
function fondiConvergenti(carta, F = FUSIONE, nome = 'fusioni') {
  const s = stradeScena(carta), T = s.tratti, passo = STRADE.scena.passo;
  const rango = (t) => RANGO[t.classe] ?? 0;
  // Capi d'incontro: un capo di un tratto sta su un altro tratto (entro `innesto` m da un suo punto). Se anche l'altro
  // ha lì un capo, la meta è comune (porta, incrocio, villaggio) e si può tagliare l'uno o l'altro; altrimenti il primo
  // finisce già sul fianco del secondo (innesto a T, per esempio dopo innestaAllaPorta) e si accorcia solo il primo.
  const capi = [];
  T.forEach((t, id) => { if (t.fine && t.fine.x.length > 3) for (const fine of [false, true]) {
    const k = fine ? t.fine.x.length - 1 : 0;
    capi.push({ id, fine, x: t.fine.x[k], z: t.fine.z[k] });
  } });
  const CEL = 50, punti = new Map();
  T.forEach((t, id) => { if (t.fine) for (let j = 0; j < t.fine.x.length; j++) {
    const k = Math.floor(t.fine.x[j] / CEL) * 1000003 + Math.floor(t.fine.z[j] / CEL);
    (punti.get(k) || punti.set(k, []).get(k)).push(id, j);
  } });
  const coppie = [];
  for (const A of capi) {
    const cx = Math.floor(A.x / CEL), cz = Math.floor(A.z / CEL), visti = new Set();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = punti.get((cx + a) * 1000003 + cz + b);
      if (!l) continue;
      for (let q = 0; q < l.length; q += 2) {
        const o = l[q], j = l[q + 1];
        if (o === A.id || visti.has(o)) continue;
        const g = T[o].fine;
        if (Math.hypot(g.x[j] - A.x, g.z[j] - A.z) > F.innesto) continue;
        visti.add(o);
        const capoB = capi.find((B) => B.id === o && Math.hypot(B.x - A.x, B.z - A.z) <= F.estremo);
        if (capoB) { if (A.id < o) coppie.push([A, capoB]); }     // meta comune: una volta per coppia
        // A finisce sul fianco di o. Non se A arriva a una porta: lì è o che si è innestato su A (innestaAllaPorta) e
        // A porta il tronco fino alla porta; tagliandolo, alla porta non arrivava più nessuna strada [segnalato
        // dall'utente, seme 176190, rocca 1: tre strade, le due da ovest tagliate l'una sull'altra a 64 m dalla porta].
        else if (!portaIn(carta, A.x, A.z)) coppie.push([A, null, o]);
      }
    }
  }
  // Tratto affiancato: dal capo comune verso l'interno, fin dove `f` resta entro `distanza` m da `g` (buchi fino a
  // `buco` m ammessi). Restituisce quanti punti di `f` (dal capo) stanno nel tronco comune.
  const affiancati = (f, daFine, g, bucoMax = F.buco) => {
    const m = f.x.length, D2 = F.distanza * F.distanza, maxBuco = Math.round(bucoMax / passo);
    const k0 = daFine ? m - 1 : 0;
    let ultimo = 0, buco = 0, oltre = false;
    for (let i = 1; i < m - 2; i++) {
      const k = daFine ? m - 1 - i : i, x = f.x[k], z = f.z[k];
      // Vicino al capo comune tutto è «vicino»: contano solo i punti oltre `distanza` m da lì. Così una strada che
      // prosegue oltre il capo (tratti consecutivi dello stesso ramo) o che arriva di traverso non si tocca.
      if (!oltre) { if (Math.hypot(x - f.x[k0], z - f.z[k0]) <= F.distanza) continue; oltre = true; }
      let vicino = false;
      for (let j = 0; j < g.x.length; j++) {
        const dx = g.x[j] - x;
        if (dx * dx < D2) { const dz = g.z[j] - z; if (dx * dx + dz * dz < D2) { vicino = true; break; } }
      }
      if (vicino) { ultimo = i; buco = 0; } else if (++buco > maxBuco) break;
    }
    return ultimo;
  };
  let fusi = 0, metri = 0, monconi = 0, rifiutati = 0, ripieghi = 0;
  const senza = [];                                   // coppie affiancate senza raccordo (per togliDoppie)
  const tagliati = new Set(), innesti = new Map();
  for (const coppia of coppie) {
    const [A, B] = coppia;
    const ta = T[A.id], tb = T[B ? B.id : coppia[2]];
    if (tagliati.has(A.id + (A.fine ? 'f' : 'i')) || (B && tagliati.has(B.id + (B.fine ? 'f' : 'i')))) continue;
    // Meta comune: si taglia il meno importante; a parità il più corto (il lungo porta il tronco). Innesto a T: il primo.
    let tagliaA = !B || rango(ta) < rango(tb) || (rango(ta) === rango(tb) && ta.fine.x.length <= tb.fine.x.length);
    // Un capo che fa già da tronco a un altro tratto tagliato non si taglia: l'innesto di quello resterebbe nel vuoto.
    const tronco = (P) => innesti.has(P.id + (P.fine ? 'f' : 'i'));
    if (tronco(tagliaA ? A : B)) { if (!B || tronco(tagliaA ? B : A)) continue; tagliaA = !tagliaA; }
    const [C, tc, tt] = tagliaA ? [A, ta, tb] : [B, tb, ta];
    // Innesto a T: ammessa un'ansa più lunga prima del tratto affiancato (segnalato dall'utente, 570549, 63790,26300: la
    // maestra innestata sulla carrareccia faceva un'ansa di ~200 m e poi le correva accanto per 250 m, «ridondante»).
    const f = tc.fine, n = affiancati(f, C.fine, tt.fine, B ? F.buco : F.bucoInnesto);
    if (n * passo < F.minimo || f.x.length - n < 4) continue;
    // Punto d'innesto: il punto del tronco più vicino all'ultimo punto affiancato.
    // Innesto sul tronco davanti al punto di taglio (entro un cono di ±70° dalla direzione in cui la strada tenuta
    // proseguiva), raggiungibile senza tornanti (dislivello entro `salita`·pmax per la distanza) e con un raccordo senza
    // giri né inversioni: lungo al più `giro`·distanza + `giroExtra` m, svolte entro 110°. Si provano i punti del tronco
    // dal più vicino (al più `prove`, ad almeno `raccordo` m l'uno dall'altro); se nessuno va, le strade restano separate.
    // Prima si prendeva il punto più vicino comunque: il raccordo tornava indietro accanto al tronco o saliva con un
    // tornante a ridosso, con inversioni a U di pochi metri (segnalato dall'utente, seme 570549, 61515,62398:
    // «completamente irreale e troppo ravvicinato, gobbe in strada impraticabili»).
    let kc = C.fine ? f.x.length - 1 - n : n;
    const g = tt.fine;
    if (F.stretto) {
      // Il punto del tratto affiancato più vicino al tronco, fra `stretto`·n e n dal capo (a pari distanza il più lontano).
      let md = Infinity;
      for (let i = Math.floor(F.stretto * n); i <= n; i++) {
        const k = C.fine ? f.x.length - 1 - i : i;
        let d2 = Infinity;
        for (let j = 0; j < g.x.length; j++) { const dx = g.x[j] - f.x[k], dz = g.z[j] - f.z[k], q = dx * dx + dz * dz; if (q < d2) d2 = q; }
        const d = Math.sqrt(d2) - 0.01 * i;
        if (d < md) { md = d; kc = k; }
      }
    }
    const kd = C.fine ? Math.max(0, kc - 4) : Math.min(f.x.length - 1, kc + 4);
    const pmaxC = STRADE.classi[tc.classe].pmax, ux = f.x[kc] - f.x[kd], uz = f.z[kc] - f.z[kd], ul = Math.hypot(ux, uz) || 1;
    const candidati = [];
    for (let j = 0; j < g.x.length; j++) {
      const dx = g.x[j] - f.x[kc], dz = g.z[j] - f.z[kc], d = Math.hypot(dx, dz);
      if (d <= 2 * F.distanza && (d <= F.raccordo || (dx * ux + dz * uz >= F.cono * d * ul && Math.abs(g.h[j] - f.h[kc]) <= F.salita * pmaxC * d))) candidati.push([d, j]);
    }
    candidati.sort((p, q) => p[0] - q[0]);
    let tieni = C.fine ? [0, kc + 1] : [kc, f.x.length];
    let rac = null, md = Infinity, jg = -1, provati = 0;
    const scelti = [];
    for (const [d, j] of candidati) {
      if (provati >= F.prove) break;
      if (scelti.some((q) => Math.hypot(g.x[q] - g.x[j], g.z[q] - g.z[j]) < F.raccordo)) continue;
      scelti.push(j); provati++;
      if (d <= F.raccordo) { rac = { x: [g.x[j]], z: [g.z[j]], h: [g.h[j]], tipo: [0], at: [] }; md = d; jg = j; break; }
      // Un tratto vero, cercato come le altre strade (una retta di decine di metri taglierebbe pendii e fossi).
      const da = C.fine ? [f.x[kc], f.z[kc]] : [g.x[j], g.z[j]], a = C.fine ? [g.x[j], g.z[j]] : [f.x[kc], f.z[kc]];
      const r = tracciaTratto(carta, { classe: tc.classe, px: Float64Array.from([da[0], a[0]]), pz: Float64Array.from([da[1], a[1]]) });
      if (!r.ok || r.x.length <= 2) continue;
      let lung = 0;
      for (let q = 1; q < r.x.length; q++) lung += Math.hypot(r.x[q] - r.x[q - 1], r.z[q] - r.z[q - 1]);
      if (lung > F.giro * d + F.giroExtra) continue;
      // Niente inversioni: lungo raccordo e primi metri della strada tenuta la direzione non gira più di `svolta`
      // (coseno) su una base di `base` punti.
      const px = [], pz = [];
      const kept = C.fine ? [...Array(5).keys()].map((q) => kc - 4 + q).filter((q) => q >= 0) : [...Array(5).keys()].map((q) => kc + q).filter((q) => q < f.x.length);
      if (C.fine) { for (const q of kept) { px.push(f.x[q]); pz.push(f.z[q]); } for (let q = 0; q < r.x.length; q++) { px.push(r.x[q]); pz.push(r.z[q]); } }
      else { for (let q = 0; q < r.x.length; q++) { px.push(r.x[q]); pz.push(r.z[q]); } for (const q of kept) { px.push(f.x[q]); pz.push(f.z[q]); } }
      let gira = false;
      for (let q = F.base; q + F.base < px.length && !gira; q++) {
        const ax = px[q] - px[q - F.base], az = pz[q] - pz[q - F.base], bx = px[q + F.base] - px[q], bz = pz[q + F.base] - pz[q];
        const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (la > 0.5 && lb > 0.5 && (ax * bx + az * bz) < F.svolta * la * lb) gira = true;
      }
      if (gira) continue;
      // Senza il punto che coincide con quello di taglio (l'ultimo se il raccordo va verso il tronco, il primo se no).
      const pezzo = C.fine ? [1, r.x.length] : [0, r.x.length - 1];
      const t = (arr) => Array.from(arr.slice(pezzo[0], pezzo[1]));
      rac = { x: t(r.x), z: t(r.z), h: t(r.h), tipo: t(r.tipo), at: (r.attraversamenti ?? []).map((q) => ({ ...q, a: q.a - pezzo[0], b: q.b - pezzo[0] }))
        .filter((q) => q.a >= 0 && q.b < pezzo[1] - pezzo[0]) };
      md = d; jg = j; break;
    }
    if (!rac) {
      // Ripiego: l'ultimo punto (dal capo comune verso fuori) in cui le due strade si toccano già, alla stessa quota:
      // lì un passo basta. Prima restavano separate e correvano appaiate per chilometri a quote diverse fino a ±4 m,
      // carreggiate sovrapposte e terreno sospeso sotto l'una o l'altra (seme 570549, 42991,54213).
      for (let i = n - 1; i * passo >= F.minimo && !rac; i--) {
        const k = C.fine ? f.x.length - 1 - i : i;
        for (let j = 0; j < g.x.length; j++) {
          const d = Math.hypot(g.x[j] - f.x[k], g.z[j] - f.z[k]);
          if (d <= F.tocca && Math.abs(g.h[j] - f.h[k]) <= F.toccaQuota) {
            rac = { x: [g.x[j]], z: [g.z[j]], h: [g.h[j]], tipo: [0], at: [] }; jg = j; kc = k; break;
          }
        }
      }
      if (!rac) { rifiutati++; senza.push({ id: C.id, altro: tagliaA ? (B ? B.id : coppia[2]) : A.id, metri: n * passo }); continue; }
      tieni = C.fine ? [0, kc + 1] : [kc, f.x.length];
      ripieghi++;
    }
    const sl = (arr) => Array.from(arr.slice(tieni[0], tieni[1]));
    const x = sl(f.x), z = sl(f.z), h = sl(f.h), tipo = sl(f.tipo), nr = rac.x.length;
    const vecchi = (f.attraversamenti ?? []).filter((q) => q.a >= tieni[0] && q.b < tieni[1]);
    let at;
    if (C.fine) {
      x.push(...rac.x); z.push(...rac.z); h.push(...rac.h); tipo.push(...rac.tipo);
      at = [...vecchi, ...rac.at.map((q) => ({ ...q, a: q.a + tieni[1], b: q.b + tieni[1] }))];
    } else {
      x.unshift(...rac.x); z.unshift(...rac.z); h.unshift(...rac.h); tipo.unshift(...rac.tipo);
      at = [...rac.at, ...vecchi.map((q) => ({ ...q, a: q.a - tieni[0] + nr, b: q.b - tieni[0] + nr }))];
    }
    tc.fine = { ...f, x: Float64Array.from(x), z: Float64Array.from(z), h: Float64Array.from(h), tipo: Uint8Array.from(tipo), attraversamenti: at };
    tagliati.add(C.id + (C.fine ? 'f' : 'i'));
    if (B) {   // meta comune: il tronco resta sul capo; si annota dove gli si è innestato il tratto tagliato
      const tid = tagliaA ? B.id : A.id, g0 = Math.hypot(g.x[0] - C.x, g.z[0] - C.z), g1 = Math.hypot(g.x[g.x.length - 1] - C.x, g.z[g.x.length - 1] - C.z);
      const chiave = tid + (g1 < g0 ? 'f' : 'i'), cx = C.x, cz = C.z;
      (innesti.get(chiave) || innesti.set(chiave, { id: tid, fine: g1 < g0, cx, cz, punti: [] }).get(chiave)).punti.push([g.x[jg], g.z[jg]]);
    }
    fusi++; metri += n * passo;
  }
  // Moncone: a un incrocio puro (nessun nodo della rete) tutti gli altri rami si sono innestati sul tronco prima del
  // capo, e il tronco proseguiva da solo fino al punto dell'incrocio, ormai vuoto (segnalato dall'utente, seme 570549,
  // 42510,64449: «quella strada finisce nel nulla»). Si accorcia fino al primo innesto.
  for (const I of innesti.values()) {
    if (tagliati.has(I.id + (I.fine ? 'f' : 'i'))) continue;
    const f = T[I.id].fine, m = f.x.length, k0 = I.fine ? m - 1 : 0;
    if (Math.hypot(f.x[k0] - I.cx, f.z[k0] - I.cz) > F.estremo) continue;
    if (carta.strade.nodi.some((n) => Math.hypot(n.x * carta.cella - I.cx, n.y * carta.cella - I.cz) < F.distanza)) continue;
    if (portaIn(carta, f.x[k0], f.z[k0]) || approdoIn(carta, f.x[k0], f.z[k0])) continue;
    let altri = false;
    T.forEach((t, id) => { const g = t.fine; if (altri || id === I.id || !g) return;
      for (let j = 0; j < g.x.length; j++) if (Math.hypot(g.x[j] - I.cx, g.z[j] - I.cz) < F.innesto) { altri = true; break; } });
    if (altri) continue;
    let k = Infinity;   // indice (contato dal capo) del primo innesto: prima di lì il tronco è solo
    for (const [px, pz] of I.punti) {
      let jm = 0, md = Infinity;
      for (let j = 0; j < m; j++) { const d = Math.hypot(f.x[j] - px, f.z[j] - pz); if (d < md) { md = d; jm = j; } }
      if (md <= F.raccordo) k = Math.min(k, I.fine ? m - 1 - jm : jm);
    }
    if (!Number.isFinite(k) || k <= 0 || m - k < 4) continue;
    const tieni = I.fine ? [0, m - k] : [k, m], sl = (arr) => arr.slice(tieni[0], tieni[1]);
    T[I.id].fine = { ...f, x: sl(f.x), z: sl(f.z), h: sl(f.h), tipo: sl(f.tipo),
      attraversamenti: (f.attraversamenti ?? []).filter((q) => q.a >= tieni[0] && q.b < tieni[1]).map((q) => ({ ...q, a: q.a - tieni[0], b: q.b - tieni[0] })) };
    monconi++; metri += k * passo;
  }
  // L'indice dei segmenti (distanzaStrada) si rifà da capo: i tratti tagliati hanno meno punti.
  s.indice = new Map(); s.piazzali = new Map();
  T.forEach((t, id) => { if (t.fine) indicizza(s, id); });
  carta.strade.info[nome] = { tratti: fusi, metri: Math.round(metri), monconi, rifiutati, ripieghi };
  return senza;
}

/**
 * Strade doppie senza raccordo (decisione dell'utente, 21/12/2026, seme 570549 a 44019,70311: «toglila del tutto la
 * strada parallela»): due strade affiancate entro FUSIONE_LARGA.distanza m per almeno FUSIONE_LARGA.minimo m che la fusione
 * larga non riesce a unire (nessun raccordo percorribile: di solito una corre molto più in alto sul pendio). Si toglie
 * il ramo intero della secondaria (quella che la fusione avrebbe tagliato), purché i suoi due capi restino collegati per
 * un'altra via lunga al più `DOPPIE.giro`× il ramo + `giroExtra` km (per una strada da carro, solo su strade da carro) e
 * nessun'altra strada vi si innesti a metà: nessun luogo resta senza strada. Il ramo resta nella lista (gli indici dei tratti non cambiano) con
 * `tolto`; i suoi tratti restano senza tracciato fine (niente nastro né linea sulla Carta) e i suoi passi escono dagli
 * archi (il viaggio sulla Carta non ci passa più).
 */
export const DOPPIE = { giro: 1.6, giroMinori: 3, giroExtra: 1 };   // mulattiere e sentieri: giro più largo
function togliDoppie(carta, senza) {
  const s = stradeScena(carta), T = s.tratti, R = carta.strade.rami, { cols } = carta;
  const chiave = (x, y) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  const capiDi = (r) => [chiave(r.x[0], r.y[0]), chiave(r.x[r.x.length - 1], r.y[r.y.length - 1])];
  const lati = new Map();
  for (const r of R) { if (r.tolto) continue; for (const k of capiDi(r)) (lati.get(k) || lati.set(k, []).get(k)).push(r); }
  // Lunghezza di un ramo (m): il tracciato fine dei suoi tratti (con i tornanti), altrimenti la rete.
  const metriRamo = new Map();
  T.forEach((t) => { const f = t.fine; if (!f) return; let L = 0; for (let i = 1; i < f.x.length; i++) L += Math.hypot(f.x[i] - f.x[i - 1], f.z[i] - f.z[i - 1]);
    metriRamo.set(t.ramo, (metriRamo.get(t.ramo) ?? 0) + L); });
  const lungo = (r) => { const L = metriRamo.get(r.id); if (L) return L; let l = 0; for (let k = 1; k < r.x.length; k++) l += Math.hypot(r.x[k] - r.x[k - 1], r.y[k] - r.y[k - 1]); return l * carta.cella; };
  // I due capi si raggiungono senza il ramo `senzaR`, per un giro di al più `giro`× la sua lunghezza (+ `giroExtra` km)?
  // (metri dei tracciati fini; una strada da carro solo per strade da carro, come sfoltisci)
  const collegati = (a, b, senzaR) => {
    const limite = (RANGO[senzaR.classe] >= RANGO.carrareccia ? DOPPIE.giro : DOPPIE.giroMinori) * lungo(senzaR) + DOPPIE.giroExtra * 1000, minimo = RANGO[senzaR.classe] >= RANGO.carrareccia ? RANGO.carrareccia : 0;
    const D = new Map([[a, 0]]), coda = [[0, a]];
    while (coda.length) {
      let m = 0; for (let k = 1; k < coda.length; k++) if (coda[k][0] < coda[m][0]) m = k;
      const [d, u] = coda.splice(m, 1)[0];
      if (u === b) return true;
      if (d > (D.get(u) ?? Infinity)) continue;
      for (const r of lati.get(u) ?? []) {
        if (r === senzaR || r.tolto || RANGO[r.classe] < minimo) continue;
        const L = lungo(r);
        for (const w of capiDi(r)) { const nd = d + L; if (w !== u && nd <= limite && nd < (D.get(w) ?? Infinity)) { D.set(w, nd); coda.push([nd, w]); } }
      }
    }
    return false;
  };
  let tolti = 0, metri = 0;
  const dove = [];
  for (const c of [...senza].sort((p, q) => q.metri - p.metri)) {
    const r = R[T[c.id].ramo], o = R[T[c.altro].ramo];
    if (!r || r.tolto || !o || o.tolto || r === o) continue;
    const [a, b] = capiDi(r);
    if (a === b || !collegati(a, b, r)) continue;
    // Nessun'altra strada deve innestarsi a metà del ramo (fusioni, innesti alle porte): resterebbe nel vuoto.
    const suoi = T.filter((t) => t.ramo === r.id && t.fine?.x.length);
    const C = carta.cella, e0 = [r.x[0] * C, r.y[0] * C], e1 = [r.x.at(-1) * C, r.y.at(-1) * C];
    const appeso = T.some((t) => t.ramo !== r.id && t.fine?.x.length > 1 && [0, t.fine.x.length - 1].some((k) => {
      const x = t.fine.x[k], z = t.fine.z[k];
      if (Math.hypot(x - e0[0], z - e0[1]) < 40 || Math.hypot(x - e1[0], z - e1[1]) < 40) return false;
      return suoi.some((u) => { for (let i = 0; i < u.fine.x.length; i += 2) if (Math.hypot(u.fine.x[i] - x, u.fine.z[i] - z) < FUSIONE.innesto) return true; return false; });
    }));
    if (appeso) continue;
    r.tolto = true;
    T.forEach((t) => { if (t.ramo === r.id && t.fine) {
      for (let i = 1; i < t.fine.x.length; i++) metri += Math.hypot(t.fine.x[i] - t.fine.x[i - 1], t.fine.z[i] - t.fine.z[i - 1]);
      t.fine = { x: new Float64Array(0), z: new Float64Array(0), h: new Float64Array(0), tipo: new Uint8Array(0), attraversamenti: [],
        semi: t.fine.semi, ok: false, tolto: true };
    } });
    tolti++;
    if (dove.length < 10) dove.push([Math.round(T[c.id].px[0]), Math.round(T[c.id].pz[0]), r.classe]);
  }
  if (tolti) {
    // Gli archi senza i passi dei rami tolti (come sfoltisci): ogni pezzo rimasto di almeno due punti resta un arco.
    const cellaDi = (x, y) => Math.floor(y) * cols + Math.floor(x), ch = (i, j) => (i < j ? i * 1e6 + j : j * 1e6 + i);
    const via = new Set();
    for (const r of R) if (r.tolto) for (let k = 1; k < r.x.length; k++) {
      const i = cellaDi(r.x[k - 1], r.y[k - 1]), j = cellaDi(r.x[k], r.y[k]);
      if (i !== j) via.add(ch(i, j));
    }
    const nuovi = [];
    for (const a of carta.strade.archi) {
      let inizio = 0;
      const chiudi = (fine) => {
        if (fine - inizio < 1) return;
        const pezzo = { ...a, x: a.x.slice(inizio, fine + 1), y: a.y.slice(inizio, fine + 1) };
        if (inizio > 0) pezzo.da = -1;
        if (fine < a.x.length - 1) pezzo.a = -1;
        nuovi.push(pezzo);
      };
      for (let k = 1; k < a.x.length; k++) {
        const i = cellaDi(a.x[k - 1], a.y[k - 1]), j = cellaDi(a.x[k], a.y[k]);
        if (i !== j && via.has(ch(i, j))) { chiudi(k - 1); inizio = k; }
      }
      chiudi(a.x.length - 1);
    }
    carta.strade.archi.length = 0;
    nuovi.forEach((a, k) => { a.id = k; carta.strade.archi.push(a); });
    s.indice = new Map(); s.piazzali = new Map();
    T.forEach((t, id) => { if (t.fine) indicizza(s, id); });
  }
  carta.strade.info.doppieTolte = { rami: tolti, km: +(metri / 1000).toFixed(1), dove };
}

/**
 * Stessa quota dove le strade si incontrano (segnalato dall'utente, seme 825636, villaggio 40: gradino di 7,5 m
 * all'incrocio). Ogni tratto calcola la sua quota da solo: un guado o un ponte vicino al capo la sposta, e due strade che
 * finiscono nello stesso punto arrivavano a quote diverse. Qui, dopo tutti i tratti: (1) capi entro `NODI.capo` m l'uno
 * dall'altro prendono una quota comune, quella del capo più lontano dal terreno (è il più vincolato: guado, ponte, porta);
 * (2) un capo sul fianco di un'altra strada (innesto a T) prende la quota di quella nel punto. Il resto del tratto si
 * raccorda in modo lineare su almeno `NODI.raccordo` m, di più se serve a non superare `NODI.pendenza`·pmax della classe;
 * il raccordo non entra in ponti e guadi. I capi alle porte e agli approdi restano alla loro quota (soglia, impalcato).
 */
export const NODI = { capo: 3, innesto: 3, raccordo: 30, pendenza: 0.8, soglia: 0.02 };
function quoteNodi(carta) {
  const t0 = performance.now(), s = stradeScena(carta), T = s.tratti, N = NODI, esito = { quota: 0, livello: NaN };
  const capi = [];
  T.forEach((t, id) => {
    const f = t.fine;
    if (!f || f.x.length < 2) return;
    const n = f.x.length;
    for (const i of [0, n - 1]) capi.push({ id, i, x: f.x[i], z: f.z[i], h: f.h[i], suolo: terrenoLuoghi(carta, f.x[i], f.z[i], esito),
      fisso: !!(portaIn(carta, f.x[i], f.z[i]) || approdoIn(carta, f.x[i], f.z[i])) });   // soglia e impalcato: non si toccano
  });
  // Raccordo del capo `cp` alla quota H: spostamento lineare che va a zero in L m lungo il tratto.
  const raccorda = (cp, H) => {
    const t = T[cp.id], f = t.fine, n = f.x.length, d = H - f.h[cp.i];
    if (cp.fisso || Math.abs(d) < N.soglia) return 0;
    // Il raccordo non arriva all'altro capo (che resta alla sua quota): al più 9/10 del tratto.
    let lung = 0;
    for (let k = 1; k < n; k++) lung += Math.hypot(f.x[k] - f.x[k - 1], f.z[k] - f.z[k - 1]);
    const pmax = STRADE.classi[t.classe]?.pmax ?? 0.14;
    const L = Math.min(0.9 * lung, Math.max(N.raccordo, Math.abs(d) / (N.pendenza * pmax)));
    const h = Float64Array.from(f.h), passo = cp.i === 0 ? 1 : -1;
    let s0 = 0;
    for (let k = cp.i, q = -1; k >= 0 && k < n; q = k, k += passo) {
      if (q >= 0) s0 += Math.hypot(f.x[k] - f.x[q], f.z[k] - f.z[q]);
      if (s0 >= L || (f.tipo && f.tipo[k])) break;
      h[k] += d * (1 - s0 / L);
    }
    f.h = h;
    return Math.abs(d);
  };
  // (1) Nodi: capi vicini.
  const usati = new Uint8Array(capi.length), gruppi = [];
  let nodi = 0, innesti = 0;
  for (let a = 0; a < capi.length; a++) {
    if (usati[a]) continue;
    const g = [a];
    for (let b = a + 1; b < capi.length; b++)
      if (!usati[b] && Math.hypot(capi[a].x - capi[b].x, capi[a].z - capi[b].z) <= N.capo) g.push(b);
    for (const k of g) usati[k] = 1;
    gruppi.push(g.map((k) => capi[k]));
    if (g.length < 2) continue;
    let ref = capi[g[0]];
    for (const k of g) if (!ref.fisso && (capi[k].fisso || Math.abs(capi[k].h - capi[k].suolo) > Math.abs(ref.h - ref.suolo))) ref = capi[k];
    for (const k of g) if (raccorda(capi[k], ref.h) > 0) nodi++;
  }
  // (2) Innesti a T: un capo (o un nodo intero) sul fianco di un altro tratto prende la sua quota. Due giri: un tronco
  // può essere a sua volta innestato e cambiare quota nel primo.
  for (let giro = 0; giro < 2; giro++) for (const G of gruppi) {
    const cp = G[0], ids = new Set(G.map((q) => q.id));
    if (G.some((q) => q.fisso)) continue;
    let best = null;
    T.forEach((t, id) => {
      const g = t.fine;
      if (!g || ids.has(id)) return;
      const [x0, z0, x1, z1] = t.riquadro ?? [-Infinity, -Infinity, Infinity, Infinity];
      if (cp.x < x0 - 50 || cp.x > x1 + 50 || cp.z < z0 - 50 || cp.z > z1 + 50) return;
      for (let j = 0; j + 1 < g.x.length; j++) {
        const ax = g.x[j], az = g.z[j], dx = g.x[j + 1] - ax, dz = g.z[j + 1] - az, L2 = dx * dx + dz * dz || 1;
        const u = Math.max(0, Math.min(1, ((cp.x - ax) * dx + (cp.z - az) * dz) / L2));
        const d = Math.hypot(ax + u * dx - cp.x, az + u * dz - cp.z);
        if (d <= N.innesto && (!best || d < best.d)) best = { d, h: g.h[j] + (g.h[j + 1] - g.h[j]) * u };
      }
    });
    if (!best) continue;
    let mosso = false;
    for (const q of G) if (raccorda(q, best.h) > 0) mosso = true;
    if (mosso && !giro) innesti++;
  }
  carta.strade.info.nodi = { nodi, innesti, ms: Math.round(performance.now() - t0) };
}

/**
 * Tratti la cui ricerca è fallita e che passano sull'acqua (laghi, mare) per più di `ACQUA_TRATTI` m: niente strada
 * (segnalato dall'utente: villaggio su un'isola di un lago di sbarramento, la strada dritta sul lago con un carro sopra;
 * seme 570549 a 65,5 · 6,2 km). Ci si arriva col traghetto (aggiungiTraghetti: riva isolata). Il tracciato fine resta
 * vuoto: nessun nastro, carro o linea sulla Carta, e il tratto non si cerca più.
 */
export const ACQUA_TRATTI = 30;
function togliSullAcqua(carta) {
  const s = stradeScena(carta), es = { quota: 0, livello: NaN };
  let tolti = 0;
  for (const tr of s.tratti) {
    const f = tr.fine;
    if (!f || f.ok !== false || f.x.length < 2) continue;
    let m = 0;
    for (let i = 1; i < f.x.length; i++) {
      const x = (f.x[i] + f.x[i - 1]) / 2, z = (f.z[i] + f.z[i - 1]) / 2, h = quotaMondo(carta, x, z);
      const L = livelloLago(carta, x, z);
      if (h <= 0 || (!Number.isNaN(L) && L > h)) m += Math.hypot(f.x[i] - f.x[i - 1], f.z[i] - f.z[i - 1]);
    }
    if (m <= ACQUA_TRATTI) continue;
    tr.fine = { x: new Float64Array(0), z: new Float64Array(0), h: new Float64Array(0), tipo: new Uint8Array(0), attraversamenti: [],
      semi: f.semi, ok: false, acqua: true };
    tolti++;
  }
  if (tolti) {                                       // l'indice dei segmenti si rifà senza i tratti tolti
    s.indice = new Map(); s.piazzali = new Map();
    s.tratti.forEach((t, id) => { if (t.fine) indicizza(s, id); });
  }
  carta.strade.info.sullAcqua = tolti;
}

/**
 * Strade affiancate alla stessa quota (segnalato dall'utente, seme 570549, 61515,62398: «gobbe in strada
 * impraticabili»). Dove una strada si stacca da un'altra (biforcazione, raccordo dopo la fusione) le due corrono a pochi
 * metri, ma ognuna aveva il suo profilo: la carrareccia scendeva al 14 %, la maestra al 6 %, e sulla carreggiata
 * sovrapposta il terreno faceva gobbe fino a 2,4 m. Qui la strada minore (rango più basso; a pari rango la più corta)
 * resta nella fascia che la scarpata permette rispetto alla maggiore: scarto di quota al più `scarpata`·(distanza fra gli
 * assi − carreggiate e banchine di tutte e due), quindi la stessa quota finché i piani si toccano. Lo scarto si raccorda
 * lungo la strada con pendenza aggiunta al più `AFFIANCATE.pendenza`·pmax. Ponti e guadi non si toccano.
 */
export const AFFIANCATE = { pendenza: 0.8, soglia: 0.05, fascia: 6 };
function quoteAffiancate(carta) {
  const t0 = performance.now(), s = stradeScena(carta), T = s.tratti, Ci = STRADE.scena.cellaIndice, sc = STRADE.scena.scarpata;
  const piano = (t) => t.fine.semi + STRADE.classi[t.classe].banchina;
  const ordine = T.map((t, id) => id).filter((id) => T[id].fine && T[id].fine.x.length > 1 && !T[id].fine.acqua)
    .sort((a, b) => (RANGO[T[b].classe] - RANGO[T[a].classe]) || (T[b].fine.x.length - T[a].fine.x.length) || (a - b));
  const fatto = new Uint8Array(T.length);
  let tratti = 0, punti = 0, scarto = 0;
  for (const id of ordine) {
    const t = T[id], f = t.fine, m = f.x.length, pt = piano(t);
    // Banda dello scarto ammesso in ogni punto: [lo − h, hi − h] dove un'altra strada è vicina, 0 su ponti e guadi.
    const giu = new Float64Array(m).fill(-Infinity), su = new Float64Array(m).fill(Infinity);
    let tocca = false;
    for (let i = 0; i < m; i++) {
      if (f.tipo[i]) { giu[i] = su[i] = 0; continue; }
      const x = f.x[i], z = f.z[i], l = s.indice.get(Math.floor(x / Ci) * 1000003 + Math.floor(z / Ci));
      if (!l) continue;
      let lo = -Infinity, hi = Infinity;
      for (let k = 0; k < l.length; k += 2) {
        const o = l[k];
        if (o === id || !fatto[o]) continue;
        const g = T[o].fine, j = l[k + 1];
        const ax = g.x[j], az = g.z[j], vx = g.x[j + 1] - ax, vz = g.z[j + 1] - az, l2 = vx * vx + vz * vz;
        let u = l2 > 0 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const d = Math.hypot(x - ax - vx * u, z - az - vz * u), ammesso = Math.max(0, d - pt - piano(T[o])) * sc;
        if (ammesso > AFFIANCATE.fascia) continue;
        const ho = g.h[j] + (g.h[j + 1] - g.h[j]) * u;
        lo = Math.max(lo, ho - ammesso); hi = Math.min(hi, ho + ammesso);
      }
      if (lo === -Infinity) continue;
      if (lo > hi) lo = hi = (lo + hi) / 2;
      giu[i] = lo - f.h[i]; su[i] = hi - f.h[i];
      if (giu[i] > AFFIANCATE.soglia || su[i] < -AFFIANCATE.soglia) tocca = true;
    }
    fatto[id] = 1;
    if (!tocca) continue;
    // Lo scarto cambia al più di k per metro lungo la strada (pendenza aggiunta): la banda si allarga di k·distanza
    // attorno a ogni vincolo (avanti e indietro); in ogni punto lo scarto più piccolo dentro la banda, il mezzo se i
    // vincoli vicini non si possono rispettare tutti.
    const k = AFFIANCATE.pendenza * STRADE.classi[t.classe].pmax;
    for (let pass = 0; pass < 2; pass++) {
      for (let q = 1; q < m; q++) {
        const i = pass ? m - 1 - q : q, p = pass ? i + 1 : i - 1, L = k * Math.hypot(f.x[i] - f.x[p], f.z[i] - f.z[p]);
        if (giu[p] - L > giu[i]) giu[i] = giu[p] - L;
        if (su[p] + L < su[i]) su[i] = su[p] + L;
      }
    }
    const h = Float64Array.from(f.h);
    for (let i = 0; i < m; i++) {
      const dv = giu[i] > su[i] ? (giu[i] + su[i]) / 2 : giu[i] > 0 ? giu[i] : su[i] < 0 ? su[i] : 0;
      if (dv) { h[i] += dv; punti++; scarto = Math.max(scarto, Math.abs(dv)); }
    }
    t.fine = { ...f, h };
    tratti++;
  }
  carta.strade.info.affiancate = { tratti, punti, scarto: +scarto.toFixed(2), ms: Math.round(performance.now() - t0) };
}

/**
 * Piazzali che toccano un'altra strada (segnalato in prova: una carrareccia che passava fra le gambe del tornante
 * allargato di una maestra, a 4 m di quota dall'arco): il tratto si ricerca senza allargare quei tornanti. Raro (2 su
 * 51 piazzali in un seme). Lontano dagli estremi del tratto (`TORNANTI_ESTREMI` m): lì le strade si incontrano davvero.
 */
const TORNANTI_ESTREMI = 40;
function tornantiSuAltre(carta) {
  const s = stradeScena(carta), T = s.tratti, Ci = STRADE.scena.cellaIndice;
  let rifatti = 0;
  T.forEach((tr, id) => {
    const f = tr.fine;
    if (!f?.piazzali) return;
    const m = f.x.length, vietati = [];
    for (const P of f.piazzali) {
      if (Math.hypot(f.x[0] - P.x, f.z[0] - P.z) < P.r + TORNANTI_ESTREMI || Math.hypot(f.x[m - 1] - P.x, f.z[m - 1] - P.z) < P.r + TORNANTI_ESTREMI) continue;
      const l = s.indice.get(Math.floor(P.x / Ci) * 1000003 + Math.floor(P.z / Ci));
      if (!l) continue;
      for (let k = 0; k < l.length; k += 2) {
        if (l[k] === id) continue;
        const g = T[l[k]].fine, j = l[k + 1];
        if (Math.hypot(g.x[j] - P.x, g.z[j] - P.z) < P.r + f.semi + g.semi + 4) { vietati.push([P.x, P.z]); break; }
      }
    }
    if (!vietati.length) return;
    tr.senzaTornanti = vietati;
    let r = tracciaTratto(carta, tr);
    if (!r.ok) { const largo = tracciaTratto(carta, tr, 2.5 * STRADE.scena.corridoio); if (largo.ok) r = largo; }
    if (!r.ok) { const giro = tracciaTratto(carta, tr, STRADE.scena.giroLargo * STRADE.scena.corridoio); if (giro.ok) r = giro; }
    tr.fine = r;
    innestaAllaPorta(carta, T, tr);
    rifatti++;
  });
  if (rifatti) { s.indice = new Map(); s.piazzali = new Map(); T.forEach((t, id) => { if (t.fine) indicizza(s, id); }); }
  carta.strade.info.tornantiRifatti = rifatti;
}

/**
 * Incroci a raso (segnalato dall'utente, 21/12/2026: due tornanti di strade diverse che si incrociano a X sul pendio, un
 * nastro sopra l'altro con un gradino). Il nastro di ogni strada è piano di traverso alla quota del suo asse: dove due
 * strade in pendenza si incrociano di sbieco, nella zona comune ognuna sta alla sua quota e il terreno non può seguirle
 * entrambe. Qui, dove due tratti si incrociano lontano dai capi (gli incontri ai capi li fa quoteNodi): tutte e due
 * piane alla stessa quota (quella della strada più importante; a pari classe la media) per `piano` m oltre la zona
 * comune, poi un raccordo lineare di almeno `raccordo` m, di più se serve a restare sotto pmax. Al più `lungo`
 * m di piano per parte; gli incroci quasi paralleli (seno sotto `sbieco`) restano alla fusione larga e a quoteAffiancate.
 * Ponti e guadi non si toccano.
 * Gira anche sui mondi salvati prima (stradeScena), così il gradino sparisce pure lì: su un tracciato già pareggiato
 * non cambia nulla.
 */
export const INCROCI = { capo: 20, piano: 4, lungo: 60, raccordo: 30, sbieco: 0.1, soglia: 0.05, cella: 100, ripido: 150, massimo: 8, doppio: 60 };
function incrociPiani(carta) {
  const t0 = performance.now(), s = stradeScena(carta), T = s.tratti, K = INCROCI, C = K.cella;
  const usa = (t) => t.fine && t.fine.x.length > 1 && !t.fine.acqua;
  const segs = new Map();
  T.forEach((t, id) => { if (!usa(t)) return; const f = t.fine;
    for (let i = 0; i + 1 < f.x.length; i++) {
      const a0 = Math.floor(Math.min(f.x[i], f.x[i + 1]) / C), a1 = Math.floor(Math.max(f.x[i], f.x[i + 1]) / C);
      const b0 = Math.floor(Math.min(f.z[i], f.z[i + 1]) / C), b1 = Math.floor(Math.max(f.z[i], f.z[i + 1]) / C);
      for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const k = a * 1000003 + b; let l = segs.get(k); if (!l) segs.set(k, (l = [])); l.push(id, i); }
    } });
  const vicinoAlCapo = (f, x, z) => Math.hypot(f.x[0] - x, f.z[0] - z) < K.capo || Math.hypot(f.x[f.x.length - 1] - x, f.z[f.z.length - 1] - z) < K.capo;
  const incroci = [];
  for (const l of segs.values()) for (let p = 0; p < l.length; p += 2) for (let q = p + 2; q < l.length; q += 2) {
    const a = l[p], b = l[q];
    if (a === b) continue;
    const f = T[a].fine, g = T[b].fine, i = l[p + 1], j = l[q + 1];
    if (f.tipo[i] || f.tipo[i + 1] || g.tipo[j] || g.tipo[j + 1]) continue;
    const x1 = f.x[i], z1 = f.z[i], dx = f.x[i + 1] - x1, dz = f.z[i + 1] - z1, ex = g.x[j + 1] - g.x[j], ez = g.z[j + 1] - g.z[j];
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const u = ((g.x[j] - x1) * ez - (g.z[j] - z1) * ex) / den, v = ((g.x[j] - x1) * dz - (g.z[j] - z1) * dx) / den;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
    const X = x1 + u * dx, Z = z1 + u * dz;
    if (vicinoAlCapo(f, X, Z) || vicinoAlCapo(g, X, Z)) continue;
    if (incroci.some((c) => c.a === Math.min(a, b) && c.b === Math.max(a, b) && Math.hypot(c.x - X, c.z - Z) < 10)) continue;
    const sen = Math.abs(den) / (Math.hypot(dx, dz) * Math.hypot(ex, ez) || 1);
    if (sen < K.sbieco) continue;                   // quasi paralleli: li tiene la fusione larga, non si spianano 40 m
    const [A, ia, ua, B, ib, ub] = a < b ? [a, i, u, b, j, v] : [b, j, v, a, i, u];
    incroci.push({ a: A, ia, ua, b: B, ib, ub, x: X, z: Z, sen });
  }
  const largo = (t) => t.fine.semi + STRADE.classi[t.classe].banchina;
  // Quota della strada `g` nel punto (x, z): sul suo segmento più vicino fra j0 e j1.
  const quotaSu = (g, j0, j1, x, z) => {
    let md = Infinity, hq = 0;
    for (let j = Math.max(0, j0); j < Math.min(g.x.length - 1, j1 + 1); j++) {
      const ax = g.x[j], az = g.z[j], vx = g.x[j + 1] - ax, vz = g.z[j + 1] - az, l2 = vx * vx + vz * vz;
      let u = l2 > 0 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const d = Math.hypot(x - ax - vx * u, z - az - vz * u);
      if (d < md) { md = d; hq = g.h[j] + u * (g.h[j + 1] - g.h[j]); }
    }
    return hq;
  };
  // La strada minore `t` prende la quota della maggiore `g` fra s0 e s1 (m lungo la minore), poi torna al suo profilo
  // con un raccordo che resta sotto pmax (con pendenza propria p servono |scarto|/(pmax − p) m, almeno `raccordo`, al
  // più `ripido`). Ponti e guadi fermano il tratto.
  const segui = (t, s0, s1, g, j0, j1) => {
    const f = t.fine, n = f.x.length, h = Float64Array.from(f.h), pmax = STRADE.classi[t.classe]?.pmax ?? 0.14;
    const S = new Float64Array(n);
    for (let k = 1; k < n; k++) S[k] = S[k - 1] + Math.hypot(f.x[k] - f.x[k - 1], f.z[k] - f.z[k - 1]);
    let k0 = -1, k1 = -1, mosso = 0;
    for (let k = 0; k < n; k++) if (S[k] >= s0 && S[k] <= s1) {
      if (f.tipo[k]) continue;
      if (k0 < 0) k0 = k;
      k1 = k;
      const nh = quotaSu(g, j0, j1, f.x[k], f.z[k]);
      mosso = Math.max(mosso, Math.abs(nh - f.h[k])); h[k] = nh;
    }
    if (k0 < 0) return { mosso: 0, h };
    for (const [kb, dir] of [[k0, -1], [k1, 1]]) {
      const dL = h[kb] - f.h[kb];
      if (Math.abs(dL) < 1e-4) continue;
      const kp = Math.max(0, Math.min(n - 1, kb + 2 * dir));
      const p = Math.abs(f.h[kp] - f.h[kb]) / Math.max(0.1, Math.abs(S[kp] - S[kb]));
      const R = Math.min(K.ripido, Math.max(K.raccordo, Math.abs(dL) / Math.max(0.2 * pmax, pmax - p)));
      for (let k = kb + dir; k >= 0 && k < n; k += dir) {
        const d = Math.abs(S[k] - S[kb]);
        if (d >= R || f.tipo[k]) break;
        h[k] = f.h[k] + dL * (1 - d / R);
      }
    }
    return { mosso, h };
  };
  // Incroci della stessa coppia vicini lungo la minore (un tornante che passa due volte sulla stessa strada): un tratto solo.
  const arco = (f, i, u) => { let L = 0; for (let k = 1; k <= i; k++) L += Math.hypot(f.x[k] - f.x[k - 1], f.z[k] - f.z[k - 1]);
    return L + u * Math.hypot(f.x[i + 1] - f.x[i], f.z[i + 1] - f.z[i]); };
  const gruppi = new Map();
  for (const c of incroci) {
    const ta = T[c.a], tb = T[c.b];
    // La maggiore: classe più alta, a pari classe la più lunga.
    const ra = RANGO[ta.classe] ?? 0, rb = RANGO[tb.classe] ?? 0;
    const aMagg = ra > rb || (ra === rb && ta.fine.x.length >= tb.fine.x.length);
    const [m, im, um, M, iM] = aMagg ? [c.b, c.ib, c.ub, c.a, c.ia] : [c.a, c.ia, c.ua, c.b, c.ib];
    // Zona comune lungo la minore: la larghezza della maggiore di sbieco, più la propria per il coseno, più `piano`.
    const sen = Math.max(c.sen, 0.05), cot = Math.sqrt(1 - c.sen * c.sen) / sen;
    const L = Math.min(K.lungo, largo(T[M]) / sen + largo(T[m]) * cot + K.piano), sm = arco(T[m].fine, im, um);
    const k = m + '_' + M;
    (gruppi.get(k) || gruppi.set(k, []).get(k)).push({ m, M, s0: sm - L, s1: sm + L, j0: iM - 16, j1: iM + 16 });
  }
  let fatti = 0, scarto = 0, troppo = 0;
  for (const lista of gruppi.values()) {
    lista.sort((p, q) => p.s0 - q.s0);
    const unite = [];
    for (const z of lista) {
      const u = unite.at(-1);
      if (u && z.s0 <= u.s1 + K.doppio) { u.s1 = Math.max(u.s1, z.s1); u.j0 = Math.min(u.j0, z.j0); u.j1 = Math.max(u.j1, z.j1); }
      else unite.push({ ...z });
    }
    for (const z of unite) {
      const tm = T[z.m], r = segui(tm, z.s0, z.s1, T[z.M].fine, z.j0, z.j1);
      // Troppo da spostare (le due strade si incrociano a quote molto diverse): l'incrocio resta com'era.
      if (r.mosso > K.massimo) { troppo++; continue; }
      if (r.mosso > K.soglia) { tm.fine = { ...tm.fine, h: r.h }; fatti++; scarto = Math.max(scarto, r.mosso); }
    }
  }
  if (fatti) { s.indice = new Map(); s.piazzali = new Map(); T.forEach((t, id) => { if (t.fine) indicizza(s, id); }); }
  return { incroci: incroci.length, pareggiati: fatti, troppo, scarto: +scarto.toFixed(2), ms: Math.round(performance.now() - t0) };
}

/**
 * Pendenza massima lungo le strade (segnalato dall'utente, 21/12/2026: sentiero in salita impraticabile a cavallo). Qua e
 * là il tracciato fine aveva picchi isolati (1,5 m di quota in 2 m: raccordi di nodi e incroci, gradini fra tratti) oltre
 * il limite del cavallo in sella (28°). Qui ogni tratto si ammorbidisce dove un passo supera `massima`: lo scarto in più
 * si divide fra i due punti, a giri, finché resta sotto; capi, ponti e guadi non si muovono. Gira anche sui mondi salvati
 * prima (stradeScena, se `strade.info.pendenze` manca).
 */
export const PENDENZE = { massima: Math.tan(24 * Math.PI / 180), giri: 60 };
function pendenzeStrade(carta) {
  const t0 = performance.now(), s = stradeScena(carta), K = PENDENZE;
  let tratti = 0, punti = 0, scarto = 0;
  for (const t of s.tratti) {
    const f = t.fine;
    if (!f || f.x.length < 3 || f.acqua) continue;
    const n = f.x.length, fisso = (i) => i === 0 || i === n - 1 || f.tipo[i];
    let h = null;
    for (let giro = 0; giro < K.giri; giro++) {
      let mosso = false;
      for (let i = 1; i < n; i++) {
        const H = h ?? f.h, d = Math.hypot(f.x[i] - f.x[i - 1], f.z[i] - f.z[i - 1]), dh = H[i] - H[i - 1], e = Math.abs(dh) - K.massima * d;
        if (e <= 1e-3 || d < 0.05) continue;
        const a = fisso(i - 1), b = fisso(i);
        if (a && b) continue;
        if (!h) h = Float64Array.from(f.h);
        const sg = Math.sign(dh), pa = a ? 0 : b ? 1 : 0.5, pb = 1 - pa;
        h[i - 1] += sg * e * pa; h[i] -= sg * e * pb;
        mosso = true;
      }
      if (!mosso) break;
    }
    if (!h) continue;
    for (let i = 0; i < n; i++) { const d = Math.abs(h[i] - f.h[i]); if (d > 1e-3) { punti++; if (d > scarto) scarto = d; } }
    t.fine = { ...f, h };
    tratti++;
  }
  if (tratti) { s.indice = new Map(); s.piazzali = new Map(); s.tratti.forEach((t, id) => { if (t.fine) indicizza(s, id); }); }
  return { tratti, punti, scarto: +scarto.toFixed(2), ms: Math.round(performance.now() - t0) };
}

/**
 * Quota dei piazzali dopo i passi che cambiano la quota delle strade (nodi, strade affiancate): quella media dei punti
 * dell'arco (sul cerchio entro mezzo metro, davanti al centro: le gambe arrivano anch'esse a `r` dal centro). I piazzali di tratti tagliati via (fusioni) si tolgono.
 */
function quotePiazzali(carta) {
  const s = stradeScena(carta);
  let tolti = 0;
  s.tratti.forEach((t) => {
    const f = t.fine;
    if (!f?.piazzali) return;
    f.piazzali = f.piazzali.filter((P) => {
      if (!P.piano) return true;
      let sh = 0, n = 0;
      for (let i = 0; i < f.x.length; i++) {
        const ex = f.x[i] - P.x, ez = f.z[i] - P.z;
        if (Math.abs(Math.hypot(ex, ez) - P.r) < 0.5 && ex * P.dx + ez * P.dz > 0.5) { sh += f.h[i]; n++; }
      }
      if (n < 3) { tolti++; return false; }
      P.h = sh / n;
      return true;
    });
  });
  s.indice = new Map(); s.piazzali = new Map();
  s.tratti.forEach((t, id) => { if (t.fine) indicizza(s, id); });
  carta.strade.info.piazzali = { tolti };
}

/** Indice per celle (cellaIndice) dei segmenti del tracciato fine del tratto `id` (distanzaStrada, spianaStrade). */
function indicizza(s, id) {
  const Ci = STRADE.scena.cellaIndice, R = s.raggio, f = s.tratti[id].fine;
  // Piazzali dei tornanti: in un indice a parte (stesse celle), con il tratto.
  for (const P of f.piazzali ?? []) {
    if (!P.piano) continue;
    if (!s.piazzali) s.piazzali = new Map();
    for (let b = Math.floor((P.z - P.r - R) / Ci); b <= Math.floor((P.z + P.r + R) / Ci); b++) {
      for (let a = Math.floor((P.x - P.r - R) / Ci); a <= Math.floor((P.x + P.r + R) / Ci); a++) {
        const k = a * 1000003 + b;
        (s.piazzali.get(k) || s.piazzali.set(k, []).get(k)).push(P, id);
      }
    }
  }
  for (let i = 0; i < f.x.length - 1; i++) {
    const a0 = Math.floor((Math.min(f.x[i], f.x[i + 1]) - R) / Ci), a1 = Math.floor((Math.max(f.x[i], f.x[i + 1]) + R) / Ci);
    const b0 = Math.floor((Math.min(f.z[i], f.z[i + 1]) - R) / Ci), b1 = Math.floor((Math.max(f.z[i], f.z[i + 1]) + R) / Ci);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const k = a * 1000003 + b;
      let l = s.indice.get(k);
      if (!l) s.indice.set(k, (l = []));
      l.push(id, i);
    }
  }
}

/**
 * Tracciato fine di tutte le strade della Carta, calcolato una volta nel Worker e salvato con lei (piano «Mondo generato
 * in anticipo», passo G6): `carta.stradeFini`, uno per tratto (null se il tratto non ne ha). Nella pagina stradeScena li
 * rimette ai tratti: la Carta mostra subito le strade vere e i blocchi non le cercano più. `tracciati` (facoltativo): i
 * risultati di tracciaTratti dei lavoratori in parallelo, uno per gruppo; senza, la ricerca si fa qui in sequenza.
 */
export function precalcolaStrade(carta, avanzamento = null, tracciati = null) {
  if (!carta.strade) return carta;
  const t0 = performance.now(), C = carta.cella;
  if (tracciati) {
    // Tracciati già cercati in parallelo (tracciaTratti, un lavoratore per gruppo): qui solo innesti e indice, nello
    // stesso ordine del ciclo di raffinaStradeAPezzi, così ogni innesto vede le stesse strade già fatte.
    const s = stradeScena(carta), fini = new Map();
    for (const t of tracciati) {
      for (const [id, f] of t.fini) fini.set(id, f);
      for (const id of t.pontili) pontileScena(carta, approdiCarta(carta)[id]);
    }
    for (let id = 0; id < s.tratti.length; id++) {
      const tr = s.tratti[id];
      if (tr.fine || !fini.has(id)) continue;
      tr.fine = fini.get(id);
      innestaAllaPorta(carta, s.tratti, tr);
      indicizza(s, id);
    }
  } else {
  const gen = raffinaStradeAPezzi(carta, carta.cols * C / 2, carta.rows * C / 2, Math.max(carta.cols, carta.rows) * C);
  if (avanzamento) {                                   // come raffinaStrade, contando i tratti fatti (barra di caricamento)
    const tratti = stradeScena(carta).tratti, tot = Math.max(1, tratti.length);
    let passi = 0;
    for (let r = gen.next(); !r.done; r = gen.next()) {
      if (++passi % 500 === 0) { let fatti = 0; for (const t of tratti) if (t.fine) fatti++; avanzamento(0.9 * fatti / tot); }
    }
  } else completa(gen);
  }
  tornantiSuAltre(carta);
  togliSullAcqua(carta);
  fondiConvergenti(carta);
  togliDoppie(carta, fondiConvergenti(carta, FUSIONE_LARGA, 'fusioniLarghe'));
  quoteNodi(carta);
  quoteAffiancate(carta);
  carta.strade.info.incrociPiani = incrociPiani(carta);
  carta.strade.info.pendenze = pendenzeStrade(carta);
  quotePiazzali(carta);
  carta.stradeFini = stradeScena(carta).tratti.map((t) => t.fine && {
    x: Float64Array.from(t.fine.x), z: Float64Array.from(t.fine.z), h: Float64Array.from(t.fine.h), tipo: Uint8Array.from(t.fine.tipo),
    attraversamenti: t.fine.attraversamenti, semi: t.fine.semi, ok: t.fine.ok, ...(t.fine.acqua ? { acqua: true } : {}),
    ...(t.fine.piazzali ? { piazzali: t.fine.piazzali } : {}),
  });
  avanzamento?.(1);
  carta.strade.info.msFini = Math.round(performance.now() - t0);
  return carta;
}

/**
 * Prestazioni (docs/PRESTAZIONI.md, «Tracciato delle strade in parallelo»): i tratti ancora da cercare, da dividere tra
 * più lavoratori. La ricerca di un tratto (tracciaTratti) non legge gli altri tratti; innesti e indice, che li leggono,
 * restano a precalcolaStrade, in ordine.
 */
export function trattiDaTracciare(carta) {
  if (!carta.strade) return [];
  return stradeScena(carta).tratti.map((t, id) => (t.fine ? -1 : id)).filter((id) => id >= 0);
}
/**
 * Tracciato fine dei tratti `ids`, come raffinaStradeAPezzi ma senza innesti né indice: { fini: Map id → fine, pontili }.
 * `pontili`: gli approdi di cui la ricerca ha calcolato il pontile (pontileScena, che lo tiene nella Carta): chi unisce
 * li ricalcola sulla sua Carta, così la Carta finale è identica a quella del calcolo in sequenza.
 */
export function tracciaTratti(carta, ids, avanzamento = null) {
  const s = stradeScena(carta), W = STRADE.scena.corridoio, fatti = new Map();
  for (const id of ids) {
    const tr = s.tratti[id];
    let fine = completa(tracciaTrattoAPezzi(carta, tr));
    if (!fine.ok) {                                   // come raffinaStradeAPezzi: corridoio più largo, poi giro largo
      const largo = completa(tracciaTrattoAPezzi(carta, tr, 2.5 * W));
      if (largo.ok) fine = largo;
      else {
        const giro = completa(tracciaTrattoAPezzi(carta, tr, STRADE.scena.giroLargo * W));
        if (giro.ok) fine = giro;
      }
    }
    fatti.set(id, fine);
    avanzamento?.(fatti.size / ids.length);
  }
  return { fini: fatti, pontili: (carta._approdi ?? []).filter((ap) => ap.scena).map((ap) => ap.id) };
}

/** raffinaStrade a pezzi (blocco che segue il cavaliere): yield dentro la ricerca di ogni tratto. */
export function* raffinaStradeAPezzi(carta, cx, cz, raggio = STRADE.scena.zona) {
  if (!carta.strade) return 0;
  const t0 = performance.now();
  const s = stradeScena(carta);
  for (let id = 0; id < s.tratti.length; id++) {
    const tr = s.tratti[id];
    if (tr.fine) continue;
    const [x0, z0, x1, z1] = tr.riquadro;
    if (x1 < cx - raggio || x0 > cx + raggio || z1 < cz - raggio || z0 > cz + raggio) continue;
    const fine = yield* tracciaTrattoAPezzi(carta, tr);
    if (tr.fine) continue;                            // cercato nel frattempo da una versione tutta in una volta
    tr.fine = fine;
    if (!tr.fine.ok) {                                // corridoio chiuso (acqua, terrapieni): più largo
      const largo = yield* tracciaTrattoAPezzi(carta, tr, 2.5 * STRADE.scena.corridoio);
      if (largo.ok) tr.fine = largo;
      else {                                          // un lago fine di qualche km sbarra la valle: giro largo
        const giro = yield* tracciaTrattoAPezzi(carta, tr, STRADE.scena.giroLargo * STRADE.scena.corridoio);
        if (giro.ok) tr.fine = giro;
      }
    }
    innestaAllaPorta(carta, s.tratti, tr);
    indicizza(s, id);
    yield;
  }
  return performance.now() - t0;
}

/**
 * Segmento di strada più vicino al punto (solo tratti già raffinati): scrive in `out` la distanza dall'asse `d`,
 * lo scostamento con segno `lato` (positivo a sinistra nel verso del tracciato), la semilarghezza `semi`, la quota
 * della strada `h` e la classe. `out.d` = Infinity se nessuna strada è entro ~30 m.
 */
export function distanzaStrada(carta, x, z, out = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' }) {
  out.d = Infinity;
  const s = carta.strade ? _scena.get(carta) : null;
  if (!s || !s.indice.size) return out;
  const Ci = STRADE.scena.cellaIndice;
  const l = s.indice.get(Math.floor(x / Ci) * 1000003 + Math.floor(z / Ci));
  if (!l) return out;
  for (let k = 0; k < l.length; k += 2) {
    const tr = s.tratti[l[k]], f = tr.fine, i = l[k + 1];
    const ax = f.x[i], az = f.z[i], vx = f.x[i + 1] - ax, vz = f.z[i + 1] - az, l2 = vx * vx + vz * vz;
    let t = l2 > 0 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - ax - vx * t, dz = z - az - vz * t, d = Math.sqrt(dx * dx + dz * dz);
    if (d < out.d) {
      out.d = d; out.semi = f.semi; out.classe = tr.classe; out.banchina = STRADE.classi[tr.classe].banchina;
      out.tipo = f.tipo ? f.tipo[t < 0.5 ? i : i + 1] : 0;
      out.h = f.h[i] + (f.h[i + 1] - f.h[i]) * t;
      out.lato = (vx * (z - az) - vz * (x - ax)) >= 0 ? d : -d;
    }
  }
  return out;
}

const _d = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' };

/**
 * Quota h con le strade: sulla carreggiata la quota della strada; ai lati scarpate di taglio e di riporto
 * (al più STRADE.scena.scarpata), poi il terreno naturale. Nell'alveo dei fiumi niente (ponti e guadi a parte).
 */
/** Pesi della sezione continua (spianaStrade): r = oltre la banchina + asse·distanza dall'asse + minimo (m), peso 1/r⁴. */
export const SEZIONE = { asse: 0.4, minimo: 0.3, morbido: 8, morbidezza: 3 };
export function spianaStrade(carta, x, z, h, esito) {
  const inAcqua = esito && !Number.isNaN(esito.livello);
  const S = STRADE.scena;
  if (inAcqua) {
    // Nell'alveo: sotto un ponte il fiume resta; al guado il letto sale alla soglia di ghiaia (mai si abbassa).
    distanzaStrada(carta, x, z, _d);
    if (_d.d === Infinity) return h;
    if (_d.tipo !== 2) {
      // Dove due tratti si toccano (capo di un tratto col ponte sul primo punto del guado, seme 27, 52814,67236) il più
      // vicino può essere l'altro: vale il segmento di guado più vicino, se passa di qui (entro la sua carreggiata).
      const n = stradeVicine(carta, x, z, _vic);
      let g = null;
      for (let k = 0; k < n; k++) {
        const v = _vic[k], f = v.f;
        if (f?.tipo && (f.tipo[v.i] === 2 || f.tipo[v.i + 1] === 2) && v.d <= v.semi && (!g || v.d < g.d)) g = v;
      }
      if (!g) return h;
      _d.d = g.d; _d.semi = g.semi; _d.banchina = g.banchina; _d.h = g.h;
    }
    const e = Math.max(0, _d.d - _d.semi - _d.banchina), f = 1 - smoothstep(S.raccordo, S.raccordo + S.ritorno, e);
    if (f <= 0) return h;
    const lo = _d.h - e * S.scarpata, hi = _d.h + e * S.scarpata, c = h < lo ? lo : h > hi ? hi : h;
    return c < h ? h : h + f * (c - h);
  }
  // Sezione continua (segnalato dall'utente: «ripiani segmentati, irreali», gradini a dente di sega fra i tornanti).
  // Prima contava solo la strada più vicina: dove due strade, o due gambe dello stesso tornante, a quote diverse si
  // contendevano il punto, sulla linea di mezzo il terreno saltava di colpo da una scarpata all'altra (fino a 8–22 m
  // in 1 m). Ora ogni strada vicina dà la sua fascia ammessa (piano alla sua quota su carreggiata e banchina, poi
  // scarpata di sterro e di riporto, che sfuma nel terreno); si prende la fascia comune a tutte. Se le fasce non si
  // incontrano (gambe troppo vicine per la scarpata), fra i due piani una rampa continua: dal bordo di uno al bordo
  // dell'altro, in proporzione alla distanza.
  const n = stradeVicine(carta, x, z, _vic);
  if (!n) return h;
  // Ogni segmento vicino vuole la sua quota (piano su carreggiata e banchina, poi scarpata che sfuma nel terreno); il
  // terreno è la media pesata di queste quote, con peso che cresce molto vicino all'asse: sull'asse di una strada vale la
  // sua quota (al centimetro anche con l'altra gamba del tornante a pochi metri), fra due gambe una rampa continua.
  let sw = 0, sv = 0;
  const M = SEZIONE.morbido, Km = SEZIONE.morbidezza;
  for (let k = 0; k < n; k++) {
    const v = _vic[k];
    // Campata di un ponte (segnalato dall'utente: acqua fino all'impalcato, ponte «appoggiato sull'acqua»): sotto il ponte
    // il terreno resta il suo; le spalle le fanno le rampe dei segmenti asciutti che arrivano alle testate. Prima il piano
    // della strada valeva anche qui e le sponde salivano alla quota dell'impalcato (60 ponti su 62 nel seme 570549).
    if (v.ponte) continue;
    const e = Math.max(0, v.d - v.semi - v.banchina);
    const f = 1 - smoothstep(S.raccordo, S.raccordo + S.ritorno, e);
    // Fianchi levigati (segnalato dall'utente: «fianchi del terreno segmentati» lungo le strade sul pendio). Lo spigolo
    // fra ripiano e scarpata e quello fra scarpata e pendio erano netti: il terreno disegnato (triangoli da 7,8 m) li
    // spezzava a denti di sega. Ora la scarpata parte dolce (rampa quadratica nei primi `morbido` m) e si raccorda al
    // pendio con un minimo/massimo morbido (`morbidezza` m di quota, pieno oltre `morbido` m): sul ripiano resta esatta.
    const es = e < M ? e * e / (2 * M) : e - M / 2, K = Km * Math.min(1, e / M);
    // Oltre la testata di un ponte: sotto la campata il terreno scende alla spalla (PONTE_SPALLA), non resta al piano
    // dell'impalcato fin dentro il fiume (segnalato dall'utente: «ponte appoggiato sull'acqua»).
    const l = v.h - es * S.scarpata - v.oltre * PONTE_SPALLA.pendenza, u = v.h + es * S.scarpata;
    let cl;
    if (K > 0) {
      const a = (h + l + Math.sqrt((h - l) * (h - l) + K * K)) / 2;          // max morbido(h, l)
      cl = (a + u - Math.sqrt((a - u) * (a - u) + K * K)) / 2;               // min morbido(·, u)
    } else cl = h < l ? l : h > u ? u : h;
    const c = h + f * (cl - h);
    const r = e + SEZIONE.asse * v.d + SEZIONE.minimo, w = 1 / (r * r * r * r);
    sw += w; sv += w * c;
  }
  if (!sw) return h;
  const h0 = sv / sw;
  // Fra due strade vicine a quote diverse (gambe di un tornante, strade affiancate): rampa continua fra i bordi delle due
  // carreggiate (segnalato dall'utente: pareti di 70–80° fra le gambe dei tornanti, strada di sopra a sbalzo). La media
  // pesata sopra concentrava il dislivello in pochi metri, dove cambiava la strada che pesava di più; la rampa lo spalma
  // su tutto lo spazio fra le due carreggiate, rinunciando alla banchina interna. Per ogni coppia di gambe (un punto per
  // gamba, il più vicino) da parti opposte del punto: rampa lineare fra i due bordi, pesata con 1/(e₁·e₂)² (contano le
  // gambe più vicine da una parte e dall'altra). Quanto conta la rampa (β): pieno con le due gambe opposte e la rampa
  // oltre il 35 %, niente con le strade lontane, di sbieco o quasi alla stessa quota (lì la sezione basta).
  // Tutto continuo nel punto: scegliendo una coppia sola la rampa saltava dove la scelta cambiava.
  // Sulla carreggiata resta la sezione; e niente da fare se nessuna coppia può superare la pendenza minima (per due
  // strade a distanza e₁, e₂ dai bordi: e₁ + e₂ ≥ 2·e minima).
  const R = RAMPA_GAMBE;
  let emin = Infinity, hmin = Infinity, hmax = -Infinity;
  for (let k = 0; k < n; k++) {
    const v = _vic[k];
    if (v.acqua) continue;
    v.e = v.d - v.semi;
    if (v.e < emin) emin = v.e;
    if (v.h < hmin) hmin = v.h;
    if (v.h > hmax) hmax = v.h;
  }
  if (emin <= 0 || hmax - hmin <= R.pendenza[0] * 2 * emin) return h0;
  // Un punto per gamba: il segmento più vicino della sua strada (minimo locale della distanza lungo il tracciato).
  let m = 0;
  for (let k = 0; k < n; k++) {
    const v = _vic[k], f = v.f, i = v.i;
    if (v.acqua) continue;
    if (f && !((i === 0 || v.d <= distSeg(f, i - 1, x, z)) && (i + 2 >= f.x.length || v.d < distSeg(f, i + 1, x, z)))) continue;
    _gam[m++] = v;
  }
  if (m < 2) return h0;
  // Peso della coppia: quanto le due gambe sono opposte e vicine (non la pendenza: una strada quasi alla stessa quota
  // fra il punto e una più lontana deve fermare la rampa verso quella). β = la pendenza media delle coppie, pesata così,
  // per la coppia più opposta e vicina.
  let sw2 = 0, sr = 0, sp = 0, gm = 0;
  for (let i = 0; i < m; i++) {
    const A = _gam[i], ax = A.x - x, az = A.z - z;
    for (let j = i + 1; j < m; j++) {
      const B = _gam[j], e = A.e + B.e;
      const g = smoothstep(R.coseno[0], R.coseno[1], (ax * (B.x - x) + az * (B.z - z)) / (A.d * B.d || 1))
        * (1 - smoothstep(R.distanza[0], R.distanza[1], e));
      if (g <= 0) continue;
      const w = g / (A.e * A.e * B.e * B.e);
      sw2 += w; sr += w * (A.h + (B.h - A.h) * A.e / e);
      sp += w * smoothstep(R.pendenza[0], R.pendenza[1], Math.abs(B.h - A.h) / e);
      if (g > gm) gm = g;
    }
  }
  if (!sw2) return h0;
  // Nei villaggi i terrazzi delle case restano: la rampa sfuma negli ultimi `villaggio` m prima del bordo della pianta.
  villaggioIn(carta, x, z, _vil);
  const fv = _vil.d === Infinity ? 1 : smoothstep(_vil.r - R.villaggio, _vil.r, _vil.d);
  const beta = fv * gm * sp / sw2;
  return h0 + beta * (sr / sw2 - h0);
}
const _gam = [], _vil = { d: Infinity, r: 0 };
/** Rampa fra due strade vicine (spianaStrade): coseno fra le direzioni verso le due strade (da… a: pieno), pendenza della
 * rampa (da… a), distanza fra i bordi delle carreggiate oltre cui si torna alla sezione (m, da… a), fascia al bordo dei
 * villaggi in cui la rampa sfuma (m). */
export const RAMPA_GAMBE = { coseno: [-0.3, -0.7], pendenza: [0.15, 0.35], distanza: [40, 60], villaggio: 25 };

/**
 * Segmenti di strada vicini al punto (solo tratti già raffinati), ciascuno per sé: le due gambe di un tornante sono
 * segmenti diversi dello stesso tratto, e prendendo solo il più vicino del tratto tornava il salto fra le gambe. Per
 * ognuno distanza, quota nel punto più vicino, semilarghezza e banchina; scrive in `out` (oggetti riusati), restituisce
 * quanti.
 */
function stradeVicine(carta, x, z, out) {
  const s = carta.strade ? _scena.get(carta) : null;
  if (!s || !s.indice.size) return 0;
  const Ci = STRADE.scena.cellaIndice;
  const l = s.indice.get(Math.floor(x / Ci) * 1000003 + Math.floor(z / Ci));
  if (!l) return 0;
  let n = 0;
  for (let k = 0; k < l.length; k += 2) {
    const tr = s.tratti[l[k]], f = tr.fine, i = l[k + 1];
    const ax = f.x[i], az = f.z[i], vx = f.x[i + 1] - ax, vz = f.z[i + 1] - az, l2 = vx * vx + vz * vz;
    let t = l2 > 0 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - ax - vx * t, dz = z - az - vz * t, d = Math.sqrt(dx * dx + dz * dz);   // come distSeg (minimo locale)
    if (d > s.raggio) continue;
    if (!out[n]) out[n] = { d: 0, h: 0, semi: 0, banchina: 0, x: 0, z: 0, acqua: false, ponte: false, oltre: 0, f: null, i: 0, e: 0 };
    const v = out[n++];
    v.d = d; v.h = f.h[i] + (f.h[i + 1] - f.h[i]) * t; v.semi = f.semi; v.banchina = STRADE.classi[tr.classe].banchina;
    v.x = x - dx; v.z = z - dz; v.acqua = !!(f.tipo && (f.tipo[i] || f.tipo[i + 1]));
    v.ponte = !!(f.tipo && f.tipo[i] === 1 && f.tipo[i + 1] === 1);
    v.oltre = v.ponte ? 0 : oltreTestata(f, i, x, z);
    v.f = f; v.i = i;
  }
  // Piazzali dei tornanti: mezzo disco piano alla quota dell'arco (l'interno della curva, dal centro verso l'apice), come
  // una strada con distanza = quanto si è fuori. Prima era il disco intero: dal centro verso le gambe, che lì salgono e
  // scendono già, il disco piano seppelliva il bordo della gamba in salita e lasciava sospeso quello della gamba in
  // discesa (±1–2 m); ora fra le gambe c'è la rampa (spianaStrade).
  const lp = s.piazzali?.get(Math.floor(x / Ci) * 1000003 + Math.floor(z / Ci));
  const nSeg = n;
  if (lp) for (let k = 0; k < lp.length; k += 2) {
    const P = lp[k], ex = x - P.x, ez = z - P.z, t = ex * P.dx + ez * P.dz;
    let d, px, pz;
    if (t >= 0) {
      const r = Math.sqrt(ex * ex + ez * ez), q = r > P.r ? P.r / r : 1;
      d = r - P.r; px = P.x + ex * q; pz = P.z + ez * q;
    } else {                                           // dietro al centro: distanza dal diametro
      const l = -ex * P.dz + ez * P.dx, lc = l > P.r ? P.r : l < -P.r ? -P.r : l;
      d = Math.sqrt(t * t + (l - lc) * (l - lc)); px = P.x - P.dz * lc; pz = P.z + P.dx * lc;
    }
    if (d < 0) d = 0;
    if (d > s.raggio) continue;
    // Il piazzale cede alla carreggiata di un'altra strada che passa a una quota diversa (seme 570549, 42991,54213: il
    // piazzale di un tornante della mulattiera, a 760,7 m, stava sulla carrareccia 3,5 m più su e la lasciava sospesa).
    let cede = false;
    for (let j = 0; j < nSeg && !cede; j++) {
      const w = out[j];
      cede = w.d <= w.semi + w.banchina && Math.abs(w.h - P.h) > PIAZZALE_CEDE;
    }
    if (cede) continue;
    if (!out[n]) out[n] = { d: 0, h: 0, semi: 0, banchina: 0, x: 0, z: 0, acqua: false, ponte: false, oltre: 0, f: null, i: 0, e: 0 };
    const v = out[n++];
    v.d = d; v.h = P.h; v.semi = 0; v.banchina = 0; v.x = px; v.z = pz; v.acqua = false; v.ponte = false; v.oltre = 0; v.f = null;
  }
  return n;
}
/**
 * Quanto (m) il punto sta oltre la testata di un ponte, verso la campata, per un segmento asciutto `i` della rampa d'accesso
 * (0 se non c'è un ponte o se il punto sta dalla parte della strada). Serve a spianaStrade: oltre la testata la rampa non fa
 * più ripiano ma una spalla che scende alle sponde (PONTE_SPALLA).
 */
/** Dislivello (m) oltre cui il piazzale di un tornante non conta sulla carreggiata (e banchina) di un'altra strada. */
const PIAZZALE_CEDE = 0.5;
function oltreTestata(f, i, x, z) {
  if (!f.attraversamenti?.length) return 0;
  // Solo il ponte più vicino lungo la strada da ciascuna parte (prima il ponte dopo una curva, con la testata voltata
  // verso il punto, abbassava la rampa d'accesso di un altro ponte), e solo dentro la sua campata.
  let avanti = null, dietro = null;
  for (const at of f.attraversamenti) {
    if (!at.ponte) continue;
    if (i < at.a && (!avanti || at.a < avanti.a)) avanti = at;
    if (i >= at.b && (!dietro || at.b > dietro.b)) dietro = at;
  }
  let o = 0;
  for (const [at, h, k] of [[avanti, avanti?.a, (avanti?.a ?? 0) + 1], [dietro, dietro?.b, (dietro?.b ?? 0) - 1]]) {
    if (!at || k < 0 || k >= f.x.length) continue;
    const hx = f.x[h], hz = f.z[h], dx = f.x[k] - hx, dz = f.z[k] - hz, l = Math.hypot(dx, dz);
    if (!l) continue;
    const ox = x - hx, oz = z - hz, d = (ox * dx + oz * dz) / l, lato = Math.abs(-ox * dz + oz * dx) / l;
    const L = Math.hypot(f.x[at.b] - f.x[at.a], f.z[at.b] - f.z[at.a]);
    if (d > o && d < L + PONTE_SPALLA.oltre && lato < PONTE_SPALLA.lato) o = d;
  }
  return o;
}
/** Spalla dei ponti (spianaStrade): pendenza (tangente) della discesa oltre la testata; fin dove vale: `oltre` m oltre la
 * luce, `lato` m dall'asse. */
export const PONTE_SPALLA = { pendenza: 1, oltre: 10, lato: 30 };

/** Distanza del punto dal segmento i del tracciato fine f. */
function distSeg(f, i, x, z) {
  const ax = f.x[i], az = f.z[i], vx = f.x[i + 1] - ax, vz = f.z[i + 1] - az, l2 = vx * vx + vz * vz;
  let t = l2 > 0 ? ((x - ax) * vx + (z - az) * vz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = x - ax - vx * t, dz = z - az - vz * t;
  return Math.sqrt(dx * dx + dz * dz);
}
const _vic = [];


/** Solo per gli script di prova in Node: i tratti con il tracciato fine (se cercato). */
export function _trattiPerProve(carta) { return stradeScena(carta).tratti; }

/**
 * Percorsi delle strade (m del mondo) nel riquadro, per la vista della Carta: per ogni tratto che lo tocca il
 * tracciato fine se già cercato, altrimenti la rete. { x, z, classe }.
 */
export function percorsiStrade(carta, x0, z0, x1, z1) {
  if (!carta.strade) return [];
  const out = [];
  for (const tr of stradeScena(carta).tratti) {
    const [a0, b0, a1, b1] = tr.riquadro;
    if (a1 < x0 || a0 > x1 || b1 < z0 || b0 > z1) continue;
    if (!tr.fine) { out.push({ x: tr.px, z: tr.pz, classe: tr.classe }); continue; }
    const f = tr.fine;
    if (f.x.length < 2) continue;                    // tratto tolto (sull'acqua): niente strada
    // Attraversamenti (ponti e guadi) con il punto di mezzo, per i segni sulla Carta zoomata.
    const attraversamenti = (f.attraversamenti || []).map((at) => ({ ponte: at.ponte,
      x: (f.x[at.a] + f.x[at.b]) / 2, z: (f.z[at.a] + f.z[at.b]) / 2, dx: f.x[at.b] - f.x[at.a], dz: f.z[at.b] - f.z[at.a] }));
    out.push({ x: f.x, z: f.z, classe: tr.classe, attraversamenti });
  }
  return out;
}

/**
 * Strade nel blocco (coordinate locali, centro (cx, cz), lato 2·half): per ogni tratto raffinato i pezzi dentro il
 * blocco come Float32Array [x, z, semilarghezza, …], un punto ogni ~`passo` m. Per il nastro della carreggiata.
 * Se `quote` è un array, per ogni pezzo vi aggiunge un Float32Array con la quota della strada in ogni punto (la stessa
 * a cui spianaStrade porta carreggiata e banchina: il nastro può stare piano in larghezza). Nell'alveo dei fiumi è la
 * quota del ponte o del guado che verrà (il profilo salta l'acqua), non il terreno.
 */
export function stradeBlocco(carta, cx, cz, half, passo = 2, quote = null, capi = null) {
  if (!carta.strade) return [];
  const out = [];
  for (const tr of stradeScena(carta).tratti) {
    const f = tr.fine;
    if (!f) continue;
    const [a0, b0, a1, b1] = tr.riquadro;
    if (a1 < cx - half || a0 > cx + half || b1 < cz - half || b0 > cz + half) continue;
    // `capi` (facoltativo): per ogni pezzo [inizio, fine], vero dove il pezzo comincia o finisce con il tratto (incrocio,
    // innesto, meta) e non al bordo del blocco o a un ponte: lì il nastro ha la testata tonda (js/3d/acqua.js).
    // Gli altri due valori di `capi`: vero dove il pezzo comincia o finisce sulla soglia di una porta (lì il nastro scende
    // al selciato, js/3d/acqua.js).
    let pezzo = [], hs = [], inizio = false, sogliaA = false;
    const chiudi = (fine = false, sogliaB = false) => {
      if (pezzo.length >= 6) { out.push(Float32Array.from(pezzo)); if (quote) quote.push(Float32Array.from(hs)); if (capi) capi.push([inizio, fine, sogliaA, sogliaB]); }
      pezzo = []; hs = []; sogliaA = false;
    };
    // Alla porta di un borgo il nastro comincia sulla soglia esterna (RAMPA_PORTA.sporgenza m davanti al centro del muro):
    // dentro il passaggio c'è il selciato del borgo (segnalato dall'utente: strada e selciato sovrapposti nel varco).
    // Lì niente testata tonda. La Carta non cambia: si taglia solo il nastro del blocco.
    const S0 = RAMPA_PORTA.sporgenza;
    const portaDi = (x, z) => { const P = portaIn(carta, x, z); return P && !P.arrivo ? P : null; };
    const Pi = portaDi(f.x[0], f.z[0]), Pf = portaDi(f.x[f.x.length - 1], f.z[f.x.length - 1]);
    const dentro = (P, x, z) => P && Math.hypot(x - P.x, z - P.z) < 25 && (x - P.x) * P.nx + (z - P.z) * P.nz < S0;
    let sogliaIn = !!Pi, sogliaFuori = false;
    for (let i = 0; i < f.x.length; i++) {
      const n = i === 0 ? 1 : Math.max(1, Math.round(Math.hypot(f.x[i] - f.x[i - 1], f.z[i] - f.z[i - 1]) / passo));
      for (let k = 1; k <= n; k++) {
        const t = i === 0 ? 1 : k / n;
        const x = (i === 0 ? f.x[0] : f.x[i - 1] + (f.x[i] - f.x[i - 1]) * t) - cx;
        const z = (i === 0 ? f.z[0] : f.z[i - 1] + (f.z[i] - f.z[i - 1]) * t) - cz;
        if (Math.abs(x) > half - 1 || Math.abs(z) > half - 1) { chiudi(); continue; }
        // Sul ponte niente nastro: la carreggiata è l'impalcato del ponte (js/3d/acqua.js, creaPonte).
        // Al guado neanche: la strada passa sotto l'acqua (prima il nastro la attraversava sopra, segnalato dall'utente).
        if (f.tipo && i > 0 && f.tipo[i - 1] > 0 && f.tipo[i] > 0) { chiudi(); continue; }
        const h = i === 0 ? f.h[0] : f.h[i - 1] + (f.h[i] - f.h[i - 1]) * t;
        if (sogliaIn) {                                     // primi punti dentro il passaggio della porta: via
          if (dentro(Pi, x + cx, z + cz)) continue;
          sogliaIn = false;
          if (!pezzo.length) { inizio = false; sogliaA = true; }
          pezzo.push(Pi.x + Pi.nx * S0 - cx, Pi.z + Pi.nz * S0 - cz, f.semi); hs.push(h);
        }
        if (Pf && !sogliaFuori && dentro(Pf, x + cx, z + cz)) {   // ultimi punti: la soglia e basta
          sogliaFuori = true;
          pezzo.push(Pf.x + Pf.nx * S0 - cx, Pf.z + Pf.nz * S0 - cz, f.semi); hs.push(h);
        }
        if (sogliaFuori) continue;
        if (!pezzo.length) inizio = i === 0;
        pezzo.push(x, z, f.semi);
        hs.push(h);
      }
    }
    chiudi(!sogliaFuori, sogliaFuori);
  }
  return out;
}

/**
 * Ponti e guadi nel blocco (coordinate locali, centro (cx, cz)): per ogni attraversamento dei tratti raffinati che cade
 * nel blocco, { ponte, materiale ('pietra'|'legno'), x0, z0, x1, z1 (le due rive asciutte), quota (impalcato o soglia),
 * pelo, profondita, luce, semi, classe, punti: [x, z, …] (il tracciato tra le rive) }.
 */
export function attraversamentiBlocco(carta, cx, cz, half) {
  if (!carta.strade) return [];
  const out = [], A = STRADE.scena.attraversa;
  for (const tr of stradeScena(carta).tratti) {
    const f = tr.fine;
    if (!f || !f.attraversamenti) continue;
    for (const at of f.attraversamenti) {
      const x0 = f.x[at.a] - cx, z0 = f.z[at.a] - cz, x1 = f.x[at.b] - cx, z1 = f.z[at.b] - cz;
      const dentro = (x, z) => Math.abs(x) < half - 2 && Math.abs(z) < half - 2;
      if (!dentro(x0, z0) || !dentro(x1, z1)) continue;           // tagliato dal bordo: nel blocco accanto
      const punti = [];
      for (let k = at.a; k <= at.b; k++) punti.push(f.x[k] - cx, f.z[k] - cz);
      out.push({
        ponte: at.ponte, materiale: at.ponte && (tr.classe === 'maestra' || at.luce > A.pietra) ? 'pietra' : 'legno',
        x0, z0, x1, z1, quota: at.quota, pelo: at.pelo, profondita: at.profondita, luce: at.luce,
        semi: f.semi, classe: tr.classe, punti,
      });
    }
  }
  return out;
}

/**
 * Traghetti sugli specchi d'acqua interni [richiesta dell'utente, novembre 2026: «villaggi che siano porti anche su
 * specchi d'acqua interni… per sbarcare nelle isole o sull'altra sponda, per accelerare il viaggio»]. Meccanismo
 * scelto dall'utente: passaggio sulla Carta, non barca guidabile.
 *
 * Due approdi si collegano quando girare il lago costa molto più che attraversarlo, e **sempre** quando le loro rive
 * non si toccano (isole): la distanza lungo la riva si misura con un'onda sulle celle di riva, che per costruzione
 * non passa da una riva all'altra. Niente ricerche di percorso in più: la generazione non rallenta.
 */
export const TRAGHETTI = {
  lago: 10,                 // km² minimi dello specchio d'acqua
  daRiva: 2.5,              // km: distanza massima di un villaggio dalla riva per essere un approdo
  traversata: [0.8, 25],    // km: traversata più corta e più lunga ammesse
  attesa: 3,                // km equivalenti di imbarco e attesa: il giro a piedi deve costare almeno traversata + questo
  perLago: 3,               // tratte al più per ogni specchio d'acqua (oltre a quelle che raggiungono rive isolate)
  traApprodi: 4,            // km: due approdi dello stesso lago più vicini di così sono lo stesso scalo
};

/** Rotta (coordinate della Carta, km) ricostruita dai predecessori dell'onda sull'acqua, dall'inizio alla fine. */
function rottaDa(carta, prima, fine) {
  const { cols } = carta, x = [], y = [];
  for (let i = fine; i >= 0; i = prima[i]) { x.push((i % cols) + 0.5); y.push(((i / cols) | 0) + 0.5); }
  return { x: Float32Array.from(x.reverse()), y: Float32Array.from(y.reverse()) };
}

/** Specchi d'acqua interni della Carta: componenti di celle LAGO, con dimensione in km². */
function specchi(carta) {
  const { cols, rows, acque } = carta, n = cols * rows;
  const fine = lagoFine(carta);   // anche i laghi fini (sbarramento, landa) grandi abbastanza: traghetti da pontile a pontile
  const lago = (i) => acque[i] === ACQUA.LAGO || acque[i] === ACQUA.LAGO_COSTIERO || fine(i);
  const id = new Int32Array(n).fill(-1), dim = [], coda = new Int32Array(n);
  let k = 0;
  for (let s = 0; s < n; s++) {
    if (!lago(s) || id[s] >= 0) continue;
    let t = 0, f = 0; coda[f++] = s; id[s] = k; let m = 0;
    while (t < f) {
      const i = coda[t++]; m++;
      const x = i % cols, y = (i - x) / cols;
      for (let d = 0; d < 8; d++) {
        const xx = x + V8X[d], yy = y + V8Y[d];
        if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
        const j = yy * cols + xx;
        if (lago(j) && id[j] < 0) { id[j] = k; coda[f++] = j; }
      }
    }
    dim.push(m); k++;
  }
  return { id, dim };
}

/** Celle di riva di uno specchio (terra che tocca l'acqua di `s`). */
function celleRiva(carta, idLago, s) {
  const { cols, rows } = carta, n = cols * rows, riva = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (idLago[i] !== s) continue;
    const x = i % cols, y = (i - x) / cols;
    for (let d = 0; d < 8; d++) {
      const xx = x + V8X[d], yy = y + V8Y[d];
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
      const j = yy * cols + xx;
      if (idLago[j] < 0) riva[j] = 1;
    }
  }
  return riva;
}

/** Pezzi di riva separati (le rive di un lago e quelle delle sue isole non si toccano): id per cella, -1 altrove. */
function pezziDiRiva(carta, riva) {
  const { cols, rows } = carta, n = cols * rows, id = new Int32Array(n).fill(-1), coda = new Int32Array(n);
  let k = 0;
  for (let s = 0; s < n; s++) {
    if (!riva[s] || id[s] >= 0) continue;
    let t = 0, f = 0; coda[f++] = s; id[s] = k;
    while (t < f) {
      const i = coda[t++], x = i % cols, y = (i - x) / cols;
      for (let d = 0; d < 8; d++) {
        const xx = x + V8X[d], yy = y + V8Y[d];
        if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
        const j = yy * cols + xx;
        if (riva[j] && id[j] < 0) { id[j] = k; coda[f++] = j; }
      }
    }
    k++;
  }
  return id;
}

/** Distanza (km) lungo la riva dalle celle `sorgenti`: onda a 8 direzioni sulle sole celle di riva. */
function ondaRiva(carta, riva, sorgenti) {
  const { cols, rows, cella } = carta, n = cols * rows;
  const dist = new Float64Array(n).fill(Infinity), coda = [];
  for (const i of sorgenti) if (riva[i]) { dist[i] = 0; coda.push(i); }
  for (let t = 0; t < coda.length; t++) {
    const i = coda[t], x = i % cols, y = (i - x) / cols;
    for (let d = 0; d < 8; d++) {
      const xx = x + V8X[d], yy = y + V8Y[d];
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
      const j = yy * cols + xx;
      if (!riva[j]) continue;                       // da una riva all'altra non si passa: le isole restano a ∞
      const nd = dist[i] + V8D[d] * cella / 1000;
      if (nd < dist[j] - 1e-9) { dist[j] = nd; coda.push(j); }
    }
  }
  return dist;
}

/**
 * Aggiunge `carta.traghetti`: tratte via acqua fra approdi dello stesso specchio. Da chiamare dopo `aggiungiStrade`
 * (gli approdi stanno sui villaggi, che la rete ha già collegato). Ogni tratta:
 * `{ lago, km, a: { sito, x, y, rx, ry }, b: {...}, isolata }` — x, y del villaggio e rx, ry della cella di riva
 * (coordinate della Carta, in km come i fiumi); `isolata` se le due rive non si toccano, cioè è l'unico accesso.
 */
export function aggiungiTraghetti(carta) {
  const t0 = performance.now(), T = TRAGHETTI;
  const { cols, rows, cella } = carta;
  const { id: idLago, dim } = specchi(carta);
  const cellaDi = (x, y) => Math.min(rows - 1, Math.max(0, Math.floor(y))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(x)));
  // Approdi possibili: villaggi e rocche. Le rocche contano perché una rocca su un'isola, senza villaggi attorno,
  // resterebbe altrimenti senza alcun collegamento (misurato: capita in un mondo su sette).
  const villaggi = [...(carta.siti ?? []).filter((v) => v.tipo === 'villaggio').map((v) => ({ ...v, sorta: 'villaggio' })),
    ...(carta.luoghi ?? []).map((l) => ({ id: l.id, x: l.x, z: l.z, sorta: 'rocca' }))];
  const tratte = [];
  _scartate.length = 0;
  for (let s = 0; s < dim.length; s++) {
    if (dim[s] < T.lago) continue;
    const riva = celleRiva(carta, idLago, s);
    // Approdi: villaggi vicini alla riva, uno per scalo (due villaggi vicini non fanno due approdi).
    const vicini = [];
    for (const v of villaggi) {
      const x = v.x / cella, y = v.z / cella;
      let miglior = -1, md = Infinity;
      const raggio = Math.ceil(T.daRiva);
      for (let dy = -raggio; dy <= raggio; dy++) for (let dx = -raggio; dx <= raggio; dx++) {
        const xx = Math.floor(x) + dx, yy = Math.floor(y) + dy;
        if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
        const j = yy * cols + xx;
        if (!riva[j]) continue;
        const d = Math.hypot(xx + 0.5 - x, yy + 0.5 - y);
        if (d < md) { md = d; miglior = j; }
      }
      if (miglior < 0 || md * cella / 1000 > T.daRiva) continue;
      vicini.push({ sito: v.id, sorta: v.sorta, x, y, cella: miglior, rx: (miglior % cols) + 0.5, ry: ((miglior / cols) | 0) + 0.5, d: md });
    }
    vicini.sort((a, b) => a.d - b.d);
    const approdi = [];
    for (const a of vicini) {
      if (approdi.some((b) => Math.hypot(b.rx - a.rx, b.ry - a.ry) * cella / 1000 < T.traApprodi)) continue;
      approdi.push(a);
    }
    if (approdi.length < 2) continue;
    // Per ogni approdo: quanto costa girare il lago a piedi (onda sulla riva) e quanto navigare (onda sull'acqua).
    for (const a of approdi) a.imbarco = imbarco(carta, idLago, s, a.cella);
    const rive = pezziDiRiva(carta, riva);
    const perRiva = approdi.map((a) => ondaRiva(carta, riva, [a.cella]));
    const perAcqua = approdi.map((a) => (a.imbarco >= 0 ? ondaAcqua(carta, idLago, s, a.imbarco) : null));
    const coppie = [];
    for (let i = 0; i < approdi.length; i++) for (let j = i + 1; j < approdi.length; j++) {
      const A = approdi[i], B = approdi[j];
      if (!perAcqua[i] || B.imbarco < 0) continue;
      const km = perAcqua[i].dist[B.imbarco];
      if (!(km >= T.traversata[0]) || km > T.traversata[1]) { _scartate.push({ lago: s, km, motivo: 'lunghezza' }); continue; }
      const giro = perRiva[i][B.cella];
      const isolata = !Number.isFinite(giro);
      const utile = isolata || giro >= km + T.attesa;
      _scartate.push({ lago: s, km, giro, isolata, motivo: utile ? '' : 'giro corto' });
      if (!utile) continue;                 // girare a piedi costa poco più che imbarcarsi: niente traghetto
      coppie.push({ tipo: 'traghetto', lago: s, km, giro: isolata ? Infinity : giro, isolata,
        cellaA: A.cella, cellaB: B.cella,
        rotta: rottaDa(carta, perAcqua[i].prima, B.imbarco),
        a: { sito: A.sito, sorta: A.sorta, x: A.x, y: A.y, rx: A.rx, ry: A.ry },
        b: { sito: B.sito, sorta: B.sorta, x: B.x, y: B.y, rx: B.rx, ry: B.ry } });
    }
    // Rive separate: una sola tratta per coppia di rive, la più corta. Senza questo un villaggio su un isolotto
    // diventava il capolinea di diciannove traghetti, perché ogni coppia che lo tocca è «unico accesso».
    const miglioreTra = new Map();
    for (const c of coppie) {
      if (!c.isolata) continue;
      const r1 = rive[c.cellaA], r2 = rive[c.cellaB], chiave = r1 < r2 ? `${r1}|${r2}` : `${r2}|${r1}`;
      const avuta = miglioreTra.get(chiave);
      if (!avuta || c.km < avuta.km) miglioreTra.set(chiave, c);
    }
    const scorciatoie = coppie.filter((c) => !c.isolata).sort((u, v) => v.giro / v.km - u.giro / u.km);
    tratte.push(...miglioreTra.values(), ...scorciatoie.slice(0, T.perLago));
  }
  rotteDiMare(carta, tratte);
  // Approdi sulla riva vera [segnalato dall'utente: «approdi un po' nell'entroterra rispetto alla costa»]: rx, ry è il
  // centro di una cella di riva di 1 km, quindi per costruzione centinaia di metri dentro terra (misurato su 30 semi: 352
  // segni su 536 oltre 300 m dall'acqua). Si fa per ultimo perché rx, ry restano la cella con cui tutto il resto
  // ragiona (rive, terre servite, verificaAccessi); il punto preciso va in px, pz (m), con il verso dell'acqua vx, vz.
  for (const t of tratte) for (const a of [t.a, t.b]) suRiva(carta, a, t.tipo !== 'mare');   // il barcaiolo anche sui laghi
  // Rotte sull'acqua vera (segnalato dall'utente: una rotta scendeva per 2 km su terra da un laghetto a monte): la rotta
  // delle celle di 1 km passava sulla terra in 20 tratte di lago su 35 (4 semi), e un laghetto fine che tocca in diagonale
  // una cella del lago diventava lo stesso specchio. Ogni tratta di lago si ricalcola sulla griglia fine dell'acqua, da
  // pontile a pontile; se i due pontili non sono sulla stessa acqua, la tratta non c'è.
  let scartate = 0;
  for (let i = tratte.length - 1; i >= 0; i--) {
    const t = tratte[i];
    if (t.tipo === 'mare') continue;
    const r = rottaFine(carta, t);
    if (r) t.rotta = r; else { tratte.splice(i, 1); scartate++; }
  }
  const isole = isoleFini(carta, tratte);
  carta.traghetti = tratte;
  collegaApprodi(carta, tratte);
  const perTipo = {};
  for (const t of tratte) perTipo[t.tipo] = (perTipo[t.tipo] ?? 0) + 1;
  carta.statistiche = { ...(carta.statistiche ?? {}), traghetti: { tratte: tratte.length, ...perTipo, senzaAcqua: scartate, isoleServite: isole.servite, isoleScoperte: isole.scoperte, ms: Math.round(performance.now() - t0) } };
  return carta;
}

/**
 * Una strada a ogni approdo (richiesta dell'utente: «approdi e pontili sparsi in posti improbabili [...] ci fai sempre
 * arrivare una strada, che parte dalla più vicina»): come i villaggi fuori rete (aggiungiStrade), un tratto dalla
 * cella dell'approdo alla prima cella di strada (Dijkstra fermato lì); l'estremo è il punto di riva esatto. Poi i rami
 * si rifanno da archi e nodi, così la strada esistente si divide all'innesto. Traghetti e rotte per mare: carrareccia
 * (mulattiera o sentiero se in quota, come i villaggi); barcaiolo: sentiero. Approdi entro `doppioni` m: uno solo.
 */
export const STRADE_APPRODI = { doppioni: 30 };
function collegaApprodi(carta, tratte) {
  const R = carta.strade;
  if (!R) return;
  const { cols, rows, cella, quota, bacino, sogliaFiume } = carta, C = STRADE.carta, n = cols * rows;
  const cellaDi = (x, y) => Math.min(rows - 1, Math.max(0, Math.floor(y))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(x)));
  const stato = { strada: new Uint8Array(n), ponti: new Set() };
  for (const a of R.archi) for (let s = 0; s < a.x.length; s++) stato.strada[cellaDi(a.x[s], a.y[s])] = 1;
  for (const p of R.ponti) stato.ponti.add(cellaDi(p.x, p.y));
  const fatti = [];
  let collegati = 0, senza = 0;
  const diretti = [];
  for (const t of tratte) for (const [a, lato] of [[t.a, 'a'], [t.b, 'b']]) {
    if (!a.riva) continue;
    if (fatti.some((f) => Math.hypot(f.px - a.px, f.pz - a.pz) < STRADE_APPRODI.doppioni)) continue;
    fatti.push(a);
    const x = a.px / cella, y = a.pz / cella, sv = cellaDi(x, y);
    const occupata = R.nodi.some((k) => cellaDi(k.x, k.y) === sv);
    if (stato.strada[sv] && !occupata) {
      // La cella è già sulla rete e senza nodi: l'approdo diventa un nodo e la strada che ci passa vi tocca il punto
      // di riva esatto (ramiRete sposta lì il vertice della cella).
      R.nodi.push({ id: R.nodi.length, x, y, tipo: 'approdo', lato, tratta: tratte.indexOf(t) });
      collegati++;
      continue;
    }
    // Cella con già un nodo (villaggio, incrocio): un solo vertice esatto per cella. Un ramo diretto dall'approdo al
    // nodo, aggiunto dopo ramiRete (il nodo è già un capo dei rami che vi arrivano: l'innesto coincide).
    if (occupata) {
      const nodo = R.nodi.find((k) => cellaDi(k.x, k.y) === sv);
      diretti.push({ classe: t.tipo === 'barcaiolo' ? 'sentiero' : 'carrareccia', x0: x, y0: y, x1: nodo.x, y1: nodo.y });
      collegati++;
      continue;
    }
    const permesse = new Set([sv]);
    const corsa = (classe) => {
      const costo = costiCarta(carta, classe, stato, permesse);
      const { da, arrivo } = cammini(carta, [sv], costo, -1, (k) => stato.strada[k] === 1);
      return arrivo < 0 ? null : percorsoDa(da, arrivo);            // dall'approdo alla strada
    };
    const barcaiolo = t.tipo === 'barcaiolo';
    let classe = barcaiolo ? 'sentiero' : 'carrareccia', celle = corsa(classe);
    if (!celle) { senza++; continue; }                              // isola senza strade
    if (!barcaiolo) {
      const qMax = Math.max(...celle.map((k) => quota[k]));
      if (qMax > C.quotaMulattiera) { classe = qMax > C.quotaSentiero ? 'sentiero' : 'mulattiera'; celle = corsa(classe) ?? celle; }
    }
    for (let s = 1; s < celle.length; s++) {                       // ponti nuovi (i guadi non si contano qui)
      const i = celle[s - 1], j = celle[s];
      const v = MX.findIndex((dx, w) => dx === (j % cols) - (i % cols) && MY[w] === ((j / cols) | 0) - ((i / cols) | 0));
      if (v < 0) continue;
      const f = attraversamento(carta, i, j, v);
      if (f >= 0 && bacino[f] >= sogliaFiume && !stato.ponti.has(f)) { stato.ponti.add(f); R.ponti.push({ x: (f % cols) + 0.5, y: ((f / cols) | 0) + 0.5, bacino: bacino[f] }); }
    }
    for (const k of celle) stato.strada[k] = 1;
    const ax = new Float32Array(celle.length), ay = new Float32Array(celle.length);
    celle.forEach((k, s) => { ax[s] = (k % cols) + 0.5; ay[s] = ((k / cols) | 0) + 0.5; });
    ax[0] = x; ay[0] = y;
    const id = R.nodi.length;
    R.nodi.push({ id, x, y, tipo: 'approdo', lato, tratta: tratte.indexOf(t) });
    let qMax = -Infinity;
    for (const k of celle) qMax = Math.max(qMax, quota[k]);
    R.archi.push({ id: R.archi.length, classe, da: id, a: -1, x: ax, y: ay, quotaMassima: qMax });
    collegati++;
  }
  R.info.approdiSenzaStrada = senza;
  if (!collegati) return;
  R.rami = ramiRete(carta, R.archi, R.nodi);
  for (const d of diretti) R.rami.push({ id: R.rami.length, classe: d.classe, x: Float32Array.from([d.x0, d.x1]), y: Float32Array.from([d.y0, d.y1]) });
  R.info.rami = R.rami.length; R.info.archi = R.archi.length; R.info.ponti = R.ponti.length; R.info.approdiCollegati = collegati;
}

/** Riva vera di un approdo: raggio di ricerca attorno alla cella (m), passi della bisezione sul bordo dell'acqua. */
// pendenza: m di distanza che vale una pendenza di 1 (100 %) attorno al punto; sopra: m per ogni metro di riva sopra
// l'acqua (segnalato dall'utente: pontile ai piedi di un pendio ripido con la piana del fiume accanto).
export const RIVA_APPRODO = { raggio: 1500, bisezione: 7, mare: 0.3, pendenza: 3000, sopra: 40, asciutto: 0.15, arretra: 80 };

/**
 * Scrive in `a` il punto di riva vero (px, pz in m, verso l'acqua vx, vz) vicino alla cella di riva (rx, ry): fra i nodi
 * asciutti del terreno base che toccano l'acqua ferma (mare, o lago se `lago`), quello più vicino al luogo servito; poi
 * il bordo dell'acqua si cerca esatto sul segmento verso il nodo bagnato. Senza nodi di riva resta il centro della cella.
 */
function suRiva(carta, a, lago) {
  const C = carta.cella, R = RIVA_APPRODO, B = carta.terrenoBase, es = { quota: 0, livello: NaN };
  const acquaFerma = (x, z) => {
    const h = scavaFiumi(carta, x, z, quotaMondo(carta, x, z), es);
    if (h < R.mare) return true;
    return lago && livelloLago(carta, x, z) > h;
  };
  const cx = a.rx * C, cz = a.ry * C, sx = a.x * C, sz = a.y * C;
  a.px = cx; a.pz = cz; a.vx = 0; a.vz = 0; a.riva = false;
  let P, nx, nz, bagnato, alto, nelFiume;
  if (B) {
    P = B.passo; nx = B.nx; nz = B.nz;
    bagnato = (c, r) => B.h[r * nx + c] < R.mare || (lago && (B.flag[r * nx + c] & 1) !== 0);
    alto = (c, r) => B.h[r * nx + c];
    nelFiume = (c, r) => { const w = B.acqua[r * nx + c], h = B.h[r * nx + c]; return !(B.flag[r * nx + c] & 1) && w > h - 0.15; };
  } else {                                           // senza terreno base (script di prova): quota esatta, griglia rada
    P = 62.5; nx = Math.round(carta.cols * C / P) + 1; nz = Math.round(carta.rows * C / P) + 1;
    const memo = new Map(), memoH = new Map();
    bagnato = (c, r) => { const k = r * nx + c; let v = memo.get(k); if (v === undefined) memo.set(k, (v = acquaFerma(c * P, r * P))); return v; };
    alto = (c, r) => { const k = r * nx + c; let v = memoH.get(k); if (v === undefined) { v = scavaFiumi(carta, c * P, r * P, quotaMondo(carta, c * P, r * P), es); memoH.set(k, v); } return v; };
    nelFiume = (c, r) => { const h = scavaFiumi(carta, c * P, r * P, quotaMondo(carta, c * P, r * P), es); return es.livello > h - 0.15; };
  }
  const c0 = Math.max(1, Math.floor((cx - R.raggio) / P)), c1 = Math.min(nx - 2, Math.ceil((cx + R.raggio) / P));
  const r0 = Math.max(1, Math.floor((cz - R.raggio) / P)), r1 = Math.min(nz - 2, Math.ceil((cz + R.raggio) / P));
  // Fra i nodi di riva il migliore per distanza dal luogo servito, pendenza attorno (fra i vicini asciutti) e altezza
  // sull'acqua; mai dentro l'acqua di un fiume (alla foce il fiume allarga l'acqua oltre la riva ferma).
  let best = null;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    if (bagnato(c, r)) continue;
    const x = c * P, z = r * P, d = Math.hypot(x - sx, z - sz);
    if (best && d >= best.v) continue;               // il punteggio non scende sotto la distanza
    let wet = null;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (bagnato(c + dc, r + dr)) { wet = [dc, dr]; break; }
    if (!wet || nelFiume(c, r)) continue;
    const h = alto(c, r);
    let g = 0;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!bagnato(c + dc, r + dr)) g = Math.max(g, Math.abs(alto(c + dc, r + dr) - h) / P);
    const pelo = lago ? (livelloLago(carta, (c + wet[0]) * P, (r + wet[1]) * P) || 0) : 0;
    const v = d + R.pendenza * g + R.sopra * Math.max(0, h - (Number.isNaN(pelo) ? 0 : pelo));
    if (!best || v < best.v) best = { v, d, x, z, wx: (c + wet[0]) * P, wz: (r + wet[1]) * P };
  }
  if (!best) return;
  // Bisezione esatta fra il nodo asciutto e quello bagnato: il bordo dell'acqua delle Scene, non della griglia.
  let t0 = 0, t1 = 1;
  if (acquaFerma(best.x, best.z)) t1 = 0;            // la griglia sbagliava: si resta sul nodo
  else if (acquaFerma(best.wx, best.wz)) {
    for (let k = 0; k < R.bisezione; k++) {
      const t = (t0 + t1) / 2;
      if (acquaFerma(best.x + (best.wx - best.x) * t, best.z + (best.wz - best.z) * t)) t1 = t; else t0 = t;
    }
  } else t0 = 0;
  const vx = best.wx - best.x, vz = best.wz - best.z, l = Math.hypot(vx, vz) || 1;
  a.px = best.x + vx * t0; a.pz = best.z + vz * t0; a.vx = vx / l; a.vz = vz / l; a.riva = true;
  // Alla foce il punto può cadere nell'acqua del fiume, che nelle Scene è più larga della griglia (segnalato
  // dall'utente: la strada arrivava al punto di riva con un ponte nel vuoto, il pontile stava sull'asciutto più in là).
  // Si arretra verso terra finché il punto è asciutto (lo stesso criterio di pontileScena: almeno `asciutto` m sopra il
  // mare, il lago o il fiume), fino a `arretra` m: così il pontile resta lì e la strada ci arriva.
  let pelo = 0;                                      // come pontileScena: il mare a zero, il lago verso il largo
  if (lago) for (const d of [10, 20, 35, 5]) { const lv = livelloLago(carta, a.px + a.vx * d, a.pz + a.vz * d); if (!Number.isNaN(lv)) { pelo = lv; break; } }
  const nellAcqua = (x, z) => {
    const h = scavaFiumi(carta, x, z, quotaMondo(carta, x, z), es);
    return !(h > Math.max(pelo, Number.isNaN(es.livello) ? -Infinity : es.livello) + R.asciutto);
  };
  if (nellAcqua(a.px, a.pz)) {
    for (let d = 1; d <= R.arretra; d++) {
      const x = a.px - a.vx * d, z = a.pz - a.vz * d;
      if (!nellAcqua(x, z)) { a.px = x; a.pz = z; break; }
    }
  }
}

/**
 * Rotta di una tratta di lago sulla griglia fine dell'acqua (terreno base, ~62 m): cammino minimo a 8 direzioni fra
 * l'acqua davanti ai due pontili, solo su nodi d'acqua (lago o mare), poi accorciato a vista (tratti dritti finché
 * restano sull'acqua). In unità di cella della Carta, senza i due capi (sono i pontili). null se non c'è acqua che li unisce.
 */
function rottaFine(carta, t) {
  const C = carta.cella, B = carta.terrenoBase, R = RIVA_APPRODO;
  if (!t.a.riva || !t.b.riva) return null;
  let P, nx, nz, acquaNodo;
  if (B) {
    P = B.passo; nx = B.nx; nz = B.nz;
    acquaNodo = (c, r) => B.h[r * nx + c] < R.mare || (B.flag[r * nx + c] & 1) !== 0;
  } else {
    P = 62.5; nx = Math.round(carta.cols * C / P) + 1; nz = Math.round(carta.rows * C / P) + 1;
    const es = { quota: 0, livello: NaN }, memo = new Map();
    acquaNodo = (c, r) => {
      const k = r * nx + c; let v = memo.get(k);
      if (v === undefined) { const h = scavaFiumi(carta, c * P, r * P, quotaMondo(carta, c * P, r * P), es); v = h < R.mare || livelloLago(carta, c * P, r * P) > h; memo.set(k, v); }
      return v;
    };
  }
  // Riquadro: i capi e la rotta delle celle, più un margine (la barca può dover girare un promontorio).
  let x0 = Math.min(t.a.px, t.b.px), x1 = Math.max(t.a.px, t.b.px), z0 = Math.min(t.a.pz, t.b.pz), z1 = Math.max(t.a.pz, t.b.pz);
  for (let i = 0; i < (t.rotta?.x.length ?? 0); i++) { const x = t.rotta.x[i] * C, z = t.rotta.y[i] * C; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const M = 3000;
  const c0 = Math.max(0, Math.floor((x0 - M) / P)), c1 = Math.min(nx - 1, Math.ceil((x1 + M) / P));
  const r0 = Math.max(0, Math.floor((z0 - M) / P)), r1 = Math.min(nz - 1, Math.ceil((z1 + M) / P));
  const w = c1 - c0 + 1, h = r1 - r0 + 1, n = w * h;
  const bagnato = new Uint8Array(n);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) bagnato[r * w + c] = acquaNodo(c0 + c, r0 + r) ? 1 : 0;
  // Nodo d'acqua davanti al pontile: il più vicino entro 4 nodi dal punto sulla riva, nel verso dell'acqua.
  const inizio = (a) => {
    const ax = a.px + a.vx * P * 0.6, az = a.pz + a.vz * P * 0.6;
    let best = -1, bd = Infinity;
    const cc = Math.round(ax / P) - c0, rr = Math.round(az / P) - r0;
    for (let dr = -4; dr <= 4; dr++) for (let dc = -4; dc <= 4; dc++) {
      const c = cc + dc, r = rr + dr;
      if (c < 0 || r < 0 || c >= w || r >= h || !bagnato[r * w + c]) continue;
      const d = Math.hypot((c0 + c) * P - ax, (r0 + r) * P - az);
      if (d < bd) { bd = d; best = r * w + c; }
    }
    return best;
  };
  const da = inizio(t.a), a = inizio(t.b);
  if (da < 0 || a < 0) return null;
  // Dijkstra con mucchio binario.
  const dist = new Float64Array(n).fill(Infinity), prima = new Int32Array(n).fill(-1);
  const hk = [], hv = [];
  const spingi = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hv[p] <= v) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const togli = () => { const k = hk[0], kk = hk.pop(), v = hv.pop(); if (hk.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hk.length) break; if (c + 1 < hk.length && hv[c + 1] < hv[c]) c++; if (hv[c] >= v) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = kk; hv[i] = v; } return k; };
  dist[da] = 0; spingi(da, 0);
  while (hk.length) {
    const k = togli();
    if (k === a) break;
    const c = k % w, r = (k - c) / w;
    for (let d = 0; d < 8; d++) {
      const cc = c + V8X[d], rr = r + V8Y[d];
      if (cc < 0 || rr < 0 || cc >= w || rr >= h) continue;
      const j = rr * w + cc;
      if (!bagnato[j]) continue;
      if (d >= 4 && (!bagnato[r * w + cc] || !bagnato[rr * w + c])) continue;   // niente diagonali a cavallo di un capo
      const nd = dist[k] + V8D[d];
      if (nd < dist[j]) { dist[j] = nd; prima[j] = k; spingi(j, nd); }
    }
  }
  if (!Number.isFinite(dist[a])) return null;
  const nodi = [];
  for (let k = a; k >= 0; k = prima[k]) nodi.push(k);
  nodi.reverse();
  // Accorciata a vista: dal nodo corrente si salta al più lontano raggiungibile in linea retta sull'acqua.
  const vista = (p, q) => {
    // Ogni punto del tratto (a un quarto di nodo) con acqua su tutti e quattro i nodi attorno: una lingua di terra sottile
    // fra due nodi d'acqua non si taglia.
    const pc = p % w, pr = (p - pc) / w, qc = q % w, qr = (q - qc) / w, L = Math.max(Math.abs(qc - pc), Math.abs(qr - pr)) * 4;
    for (let s2 = 1; s2 < L; s2++) {
      const c = pc + (qc - pc) * s2 / L, r = pr + (qr - pr) * s2 / L, ca = Math.floor(c), ra = Math.floor(r), cb = Math.min(w - 1, ca + 1), rb = Math.min(h - 1, ra + 1);
      if (!bagnato[ra * w + ca] || !bagnato[ra * w + cb] || !bagnato[rb * w + ca] || !bagnato[rb * w + cb]) return false;
    }
    return true;
  };
  const tenuti = [nodi[0]];
  for (let i = 0; i < nodi.length - 1;) {
    let j = nodi.length - 1;
    while (j > i + 1 && !vista(nodi[i], nodi[j])) j--;
    tenuti.push(nodi[j]); i = j;
  }
  const x = [], y = [];
  for (const k of tenuti) { const c = k % w, r = (k - c) / w; x.push((c0 + c) * P / C); y.push((r0 + r) * P / C); }
  return { x: Float32Array.from(x), y: Float32Array.from(y) };
}

/**
 * Isole dei laghi fini (segnalato dall'utente: un villaggio su un'isola, collegato solo in apparenza da una riga sulla Carta,
 * senza pontile né rotta). Le terre separate si cercavano sulle celle di 1 km, dove un lago fine è terra. Sulla griglia del
 * terreno base: pezzi di terra separati dall'acqua (lago o mare); per ogni pezzo con rocche o siti (non capanne) che nessuna
 * tratta tocca, una tratta dalla sua riva alla riva più vicina, per acqua, di una terra servita (rotta sulla griglia fine,
 * rottaFine). Traghetto se sull'isola c'è un villaggio o una rocca, altrimenti barcaiolo. Restituisce i conteggi.
 */
function isoleFini(carta, tratte) {
  const B = carta.terrenoBase, C = carta.cella, R = RIVA_APPRODO;
  if (!B) return { servite: 0, scoperte: 0 };
  const P = B.passo, nx = B.nx, nz = B.nz, n = nx * nz;
  const acqua = (i) => B.h[i] < R.mare || (B.flag[i] & 1) !== 0;
  const comp = new Int32Array(n).fill(-1), dim = [], coda = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (comp[s] >= 0 || acqua(s)) continue;
    const k = dim.length; let t = 0, f = 0; coda[f++] = s; comp[s] = k;
    while (t < f) {
      const i = coda[t++], c = i % nx, r = (i - c) / nx;
      if (c > 0 && comp[i - 1] < 0 && !acqua(i - 1)) { comp[i - 1] = k; coda[f++] = i - 1; }
      if (c < nx - 1 && comp[i + 1] < 0 && !acqua(i + 1)) { comp[i + 1] = k; coda[f++] = i + 1; }
      if (r > 0 && comp[i - nx] < 0 && !acqua(i - nx)) { comp[i - nx] = k; coda[f++] = i - nx; }
      if (r < nz - 1 && comp[i + nx] < 0 && !acqua(i + nx)) { comp[i + nx] = k; coda[f++] = i + nx; }
    }
    dim.push(f);
  }
  if (!dim.length) return { servite: 0, scoperte: 0 };
  let principale = 0;
  for (let i = 1; i < dim.length; i++) if (dim[i] > dim[principale]) principale = i;
  const nodo = (x, z) => Math.min(nz - 1, Math.max(0, Math.round(z / P))) * nx + Math.min(nx - 1, Math.max(0, Math.round(x / P)));
  // Terra di un punto: il nodo, o il nodo di terra più vicino entro 2 (un sito sulla riva può cadere su un nodo d'acqua).
  const terraDi = (x, z) => {
    const c0 = Math.round(x / P), r0 = Math.round(z / P);
    for (let d = 0; d <= 2; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
      const c = c0 + dc, r = r0 + dr;
      if (c >= 0 && r >= 0 && c < nx && r < nz && comp[r * nx + c] >= 0) return comp[r * nx + c];
    }
    return -1;
  };
  const servite = new Set([principale]);
  for (const t of tratte) for (const a of [t.a, t.b]) { const k = terraDi(a.px ?? a.rx * C, a.pz ?? a.ry * C); if (k >= 0) servite.add(k); }
  // Che cosa sta sulle terre non servite.
  const sopra = new Map();
  const segna = (x, z, chi) => { const k = terraDi(x, z); if (k < 0 || servite.has(k)) return; let v = sopra.get(k); if (!v) sopra.set(k, v = []); v.push(chi); };
  for (const l of carta.luoghi ?? []) segna(l.x, l.z, { sito: l.id, sorta: 'rocca', x: l.x, z: l.z, peso: 3 });
  for (const s of carta.siti ?? []) if (s.tipo !== 'capanna') segna(s.x, s.z, { sito: s.id, sorta: s.tipo === 'villaggio' ? 'villaggio' : 'sito', x: s.x, z: s.z, peso: s.tipo === 'villaggio' ? 2 : 1 });
  let fatte = 0;
  for (const [k, chi] of sopra) {
    if (servite.has(k)) continue;
    chi.sort((u, v) => v.peso - u.peso);
    const capo = chi[0];
    // Dijkstra sull'acqua dai nodi d'acqua che toccano l'isola (dal più vicino al luogo principale: peso iniziale
    // la distanza), fino a un nodo d'acqua che tocca una terra servita.
    const dist = new Map(), prima = new Map(), hk = [], hv = [];
    const spingi = (q, v) => { let i = hk.length; hk.push(q); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hv[p] <= v) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = q; hv[i] = v; };
    const togli = () => { const q = hk[0], qq = hk.pop(), v = hv.pop(); if (hk.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hk.length) break; if (c + 1 < hk.length && hv[c + 1] < hv[c]) c++; if (hv[c] >= v) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = qq; hv[i] = v; } return q; };
    const V4 = [1, -1, nx, -nx];
    for (let i = 0; i < n; i++) {
      if (comp[i] !== k) continue;
      for (const d of V4) {
        const j = i + d;
        if (j < 0 || j >= n || !acqua(j) || dist.has(j)) continue;
        const v = Math.hypot((j % nx) * P - capo.x, Math.floor(j / nx) * P - capo.z) * 0.5;
        dist.set(j, v); prima.set(j, -1 - i); spingi(j, v);
      }
    }
    let arrivo = -1, terraArrivo = -1, giri = 0;
    while (hk.length && giri++ < 2e6) {
      const q = togli(), dq = dist.get(q);
      let tocca = -1;
      for (const d of V4) { const j = q + d; if (j >= 0 && j < n && comp[j] >= 0 && comp[j] !== k && servite.has(comp[j])) { tocca = j; break; } }
      if (tocca >= 0) { arrivo = q; terraArrivo = tocca; break; }
      for (let d = 0; d < 8; d++) {
        const c = q % nx + V8X[d], r = Math.floor(q / nx) + V8Y[d];
        if (c < 0 || r < 0 || c >= nx || r >= nz) continue;
        const j = r * nx + c;
        if (!acqua(j)) continue;
        const nd = dq + V8D[d] * P;
        if (nd < (dist.get(j) ?? Infinity)) { dist.set(j, nd); prima.set(j, q); spingi(j, nd); }
      }
    }
    if (arrivo < 0) continue;
    let q = arrivo; while (prima.get(q) >= 0) q = prima.get(q);
    const partenza = q, terraPartenza = -1 - prima.get(q);
    const riva = (terra, acq, chiCapo) => {
      const lx = (terra % nx) * P, lz = Math.floor(terra / nx) * P, wx = (acq % nx) * P, wz = Math.floor(acq / nx) * P;
      const l = Math.hypot(wx - lx, wz - lz) || 1;
      return { sito: chiCapo ? chiCapo.sito : -1, sorta: chiCapo ? (chiCapo.sorta === 'sito' ? 'approdo' : chiCapo.sorta) : 'approdo',
        x: (chiCapo ? chiCapo.x : lx) / C, y: (chiCapo ? chiCapo.z : lz) / C, rx: Math.floor(lx / C) + 0.5, ry: Math.floor(lz / C) + 0.5,
        px: (lx + wx) / 2, pz: (lz + wz) / 2, vx: (wx - lx) / l, vz: (wz - lz) / l, riva: true };
    };
    const t = { tipo: capo.sorta === 'sito' ? 'barcaiolo' : 'traghetto', km: dist.get(arrivo) / 1000, giro: Infinity, isolata: true, rotta: null,
      a: riva(terraPartenza, partenza, capo.sorta === 'sito' ? null : capo), b: riva(terraArrivo, arrivo, null) };
    const r = rottaFine(carta, t);
    if (!r) continue;
    t.rotta = r; tratte.push(t); servite.add(k); fatte++;
  }
  let scoperte = 0;
  for (const [k, chi] of sopra) if (!servite.has(k)) scoperte += chi.length;
  return { servite: fatte, scoperte };
}

const _scartate = [];
/** Solo per gli script di prova in Node: le coppie di approdi esaminate, con il motivo dello scarto. */
export function _coppiePerProve() { return _scartate; }

/**
 * Distanza navigabile (km) sull'acqua dello specchio `s` dalla cella `da`, con il predecessore di ogni cella: i laghi
 * hanno bracci e penisole, e una rotta in linea retta finirebbe sulla terra (misurato: 15 coppie di approdi su 18
 * scartate per questo). La barca gira attorno agli ostacoli come farebbe davvero.
 */
function ondaAcqua(carta, idLago, s, da) {
  const { cols, rows, cella } = carta, n = cols * rows;
  const dist = new Float64Array(n).fill(Infinity), prima = new Int32Array(n).fill(-1), coda = [da];
  dist[da] = 0;
  for (let t = 0; t < coda.length; t++) {
    const i = coda[t], x = i % cols, y = (i - x) / cols;
    for (let d = 0; d < 8; d++) {
      const xx = x + V8X[d], yy = y + V8Y[d];
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
      const j = yy * cols + xx;
      if (idLago[j] !== s) continue;
      const nd = dist[i] + V8D[d] * cella / 1000;
      if (nd < dist[j] - 1e-9) { dist[j] = nd; prima[j] = i; coda.push(j); }
    }
  }
  return { dist, prima };
}

/** Cella d'acqua dello specchio `s` adiacente alla cella di riva `i` (la più vicina al centro del lago). */
function imbarco(carta, idLago, s, i) {
  const { cols, rows } = carta, x = i % cols, y = (i - x) / cols;
  for (let d = 0; d < 8; d++) {
    const xx = x + V8X[d], yy = y + V8Y[d];
    if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
    const j = yy * cols + xx;
    if (idLago[j] === s) return j;
  }
  return -1;
}

/**
 * Porti, rotte per mare e barcaioli [deciso dall'utente, novembre 2026, dopo che su 30 semi sono emerse isole
 * abitate senza alcun accesso: un'isola di 181 km² con un monastero e due villaggi, una di 127 km² con una rocca].
 * Regole di `docs/GDD.md` §3: il mare che tocca il bordo prosegue oltre la mappa, quindi tratti di costa diversi
 * sono collegati da rotte esterne lungo il perimetro; un porto nasce solo dove serve.
 */
export const MARE = {
  daRiva: 3,                // km: distanza massima di un villaggio o rocca dalla riva per essere un porto
  traversata: [1, 70],      // km: rotta utile più corta e più lunga (le rotte obbligate non hanno tetto)
  attesa: 6,                // km equivalenti di imbarco e attesa: più di un traghetto di lago
  utili: 5,                 // rotte di sola scorciatoia al più per mondo
  traPorti: 6,              // km: due porti più vicini di così sono lo stesso scalo
  // Barcaiolo: conta la traversata, non quanto dista il villaggio. Nessuno rema 18 km, ma un pescatore ti porta
  // dall'altra parte di un braccio di mare di tre; il villaggio che noleggia può stare un po' nell'entroterra.
  barcaiolo: { traversata: 14, dalVillaggio: 12 },
};

/** Pezzi di terra della Carta (4 vicini): id per cella, dimensioni, e l'indice del continente (il più grande). */
function terreFerme(carta) {
  const { cols, rows, mare, acque } = carta, n = cols * rows;
  const terra = (i) => !mare[i] && acque[i] === ACQUA.TERRA;
  const id = new Int32Array(n).fill(-1), dim = [], coda = new Int32Array(n);
  let k = 0;
  for (let s = 0; s < n; s++) {
    if (!terra(s) || id[s] >= 0) continue;
    let t = 0, f = 0; coda[f++] = s; id[s] = k; let m = 0;
    while (t < f) {
      const i = coda[t++]; m++;
      const x = i % cols, y = (i - x) / cols;
      for (let d = 0; d < 4; d++) {
        const xx = x + V8X[d], yy = y + V8Y[d];
        if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
        const j = yy * cols + xx;
        if (terra(j) && id[j] < 0) { id[j] = k; coda[f++] = j; }
      }
    }
    dim.push(m); k++;
  }
  let principale = 0;
  for (let i = 1; i < dim.length; i++) if (dim[i] > dim[principale]) principale = i;
  return { id, dim, principale };
}

/** Posizione (km) lungo il perimetro della Carta di una cella di bordo; -1 se non sta sul bordo. */
function suPerimetro(carta, i) {
  const { cols, rows } = carta, x = i % cols, y = (i - x) / cols;
  if (y === 0) return x;
  if (x === cols - 1) return cols + y;
  if (y === rows - 1) return cols + rows + (cols - 1 - x);
  if (x === 0) return 2 * cols + rows + (rows - 1 - y);
  return -1;
}

/**
 * Distanza navigabile (km) sul mare dalla cella `da`, con i predecessori. Il mare che tocca il bordo prosegue
 * oltre la mappa (GDD §3): le celle di bordo sono collegate fra loro lungo il perimetro esterno, così due tratti
 * di costa separati sulla Carta restano raggiungibili — e in tutti i semi provati ogni mare tocca il bordo.
 */
function ondaMare(carta, da) {
  const { cols, rows, acque, cella } = carta, n = cols * rows, km = cella / 1000;
  const dist = new Float64Array(n).fill(Infinity), prima = new Int32Array(n).fill(-1);
  const propaga = (coda) => {
    for (let t = 0; t < coda.length; t++) {
      const i = coda[t], x = i % cols, y = (i - x) / cols;
      for (let d = 0; d < 8; d++) {
        const xx = x + V8X[d], yy = y + V8Y[d];
        if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
        const j = yy * cols + xx;
        if (acque[j] !== ACQUA.MARE) continue;
        const nd = dist[i] + V8D[d] * km;
        if (nd < dist[j] - 1e-9) { dist[j] = nd; prima[j] = i; coda.push(j); }
      }
    }
  };
  dist[da] = 0;
  propaga([da]);
  // Anello esterno: le celle di bordo ordinate lungo il perimetro, due passate (avanti e indietro) sul ciclo.
  const bordo = [];
  for (let i = 0; i < n; i++) {
    if (acque[i] !== ACQUA.MARE) continue;
    const p = suPerimetro(carta, i);
    if (p >= 0) bordo.push({ i, p });
  }
  if (bordo.length > 1) {
    bordo.sort((a, b) => a.p - b.p);
    const B = bordo.length, giroCarta = 2 * (cols + rows), aggiornate = [];
    const passa = (verso) => {
      // Due giri dell'anello per verso: al secondo il collegamento che «scavalca» l'inizio è già aggiornato.
      for (let r = 0; r < 2; r++) for (let k = 0; k < B; k++) {
        const iu = verso > 0 ? k : B - 1 - k;
        const iv = (iu + verso + B) % B;
        const u = bordo[iu], v = bordo[iv];
        const avanti = (((verso > 0 ? v.p - u.p : u.p - v.p) % giroCarta) + giroCarta) % giroCarta;
        const nd = dist[u.i] + avanti * km;
        if (nd < dist[v.i] - 1e-9) { dist[v.i] = nd; prima[v.i] = u.i; aggiornate.push(v.i); }
      }
    };
    passa(1);
    passa(-1);
    if (aggiornate.length) propaga(aggiornate);
  }
  return { dist, prima };
}

/** Celle di terra che toccano il mare. */
function rivaMare(carta) {
  const { cols, rows, acque, mare } = carta, n = cols * rows, riva = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (acque[i] !== ACQUA.MARE) continue;
    const x = i % cols, y = (i - x) / cols;
    for (let d = 0; d < 8; d++) {
      const xx = x + V8X[d], yy = y + V8Y[d];
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
      const j = yy * cols + xx;
      if (!mare[j] && acque[j] === ACQUA.TERRA) riva[j] = 1;
    }
  }
  return riva;
}

/**
 * Aggiunge a `tratte` le rotte per mare e i barcaioli. Due obblighi e una comodità:
 * 1. ogni pezzo di terra separato che ha una rocca o un villaggio va collegato al continente, a qualunque distanza
 *    (è la regola «nessun luogo dove non si sbarca»);
 * 2. un pezzo con soli siti speciali (rovine, grotte, accampamenti) ha un **barcaiolo**: una barca a noleggio dal
 *    villaggio di riva più vicino, senza porto né rotta fissa;
 * 3. fra i porti del continente, le rotte che fanno risparmiare strada, come per i traghetti di lago.
 */
function rotteDiMare(carta, tratte) {
  const M = MARE, { cols, rows, cella, acque } = carta;
  const terre = terreFerme(carta);
  const riva = rivaMare(carta);
  const cellaDi = (x, z) => Math.min(rows - 1, Math.max(0, Math.floor(z / cella))) * cols
    + Math.min(cols - 1, Math.max(0, Math.floor(x / cella)));
  const abitati = [...(carta.siti ?? []).filter((v) => v.tipo === 'villaggio').map((v) => ({ ...v, sorta: 'villaggio' })),
    ...(carta.luoghi ?? []).map((l) => ({ id: l.id, x: l.x, z: l.z, sorta: 'rocca' }))];
  // Candidati porto: abitati vicini alla riva del mare, con la loro cella di riva e il loro pezzo di terra.
  const porti = [];
  for (const v of abitati) {
    const cx = Math.floor(v.x / cella), cz = Math.floor(v.z / cella);
    const raggio = Math.ceil(M.daRiva);
    let best = -1, md = Infinity;
    for (let dy = -raggio; dy <= raggio; dy++) for (let dx = -raggio; dx <= raggio; dx++) {
      const xx = cx + dx, yy = cz + dy;
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows || !riva[yy * cols + xx]) continue;
      const d = Math.hypot(xx + 0.5 - v.x / cella, yy + 0.5 - v.z / cella);
      if (d < md) { md = d; best = yy * cols + xx; }
    }
    if (best < 0 || md * cella / 1000 > M.daRiva) continue;
    porti.push({ sito: v.id, sorta: v.sorta, x: v.x / cella, y: v.z / cella, cella: best,
      rx: (best % cols) + 0.5, ry: ((best / cols) | 0) + 0.5, terra: terre.id[best], d: md });
  }
  // Un porto per scalo: due abitati sulla stessa insenatura non fanno due porti.
  porti.sort((a, b) => a.d - b.d);
  const scali = [];
  for (const p of porti) {
    if (scali.some((q) => q.terra === p.terra && Math.hypot(q.rx - p.rx, q.ry - p.ry) * cella / 1000 < M.traPorti)) continue;
    scali.push(p);
  }
  for (const p of scali) p.imbarco = imbarcoMare(carta, p.cella);
  const utili = scali.filter((p) => p.imbarco >= 0);
  if (utili.length < 2) { barcaioli(carta, tratte, terre, riva, cellaDi); return; }
  const onde = utili.map((p) => ondaMare(carta, p.imbarco));
  const rivaOnda = utili.map((p) => ondaRiva(carta, riva, [p.cella]));
  const coppie = [];
  for (let i = 0; i < utili.length; i++) for (let j = i + 1; j < utili.length; j++) {
    const A = utili[i], B = utili[j];
    const km = onde[i].dist[B.imbarco];
    if (!Number.isFinite(km) || km < M.traversata[0]) continue;
    const giro = rivaOnda[i][B.cella];
    const separati = A.terra !== B.terra;
    coppie.push({ tipo: 'mare', km, giro, separati, i, j,
      rotta: rottaDa(carta, onde[i].prima, B.imbarco),
      a: { sito: A.sito, sorta: A.sorta, x: A.x, y: A.y, rx: A.rx, ry: A.ry },
      b: { sito: B.sito, sorta: B.sorta, x: B.x, y: B.y, rx: B.rx, ry: B.ry } });
  }
  // 1. Obbligo: ogni pezzo di terra con un porto, che non sia il continente, va collegato — la più corta che ha.
  const collegate = new Set([terre.principale]);
  for (const t of terre.dim.keys()) {
    if (t === terre.principale) continue;
    if (!utili.some((p) => p.terra === t)) continue;
    const verso = coppie.filter((c) => (utili[c.i].terra === t) !== (utili[c.j].terra === t))
      .sort((u, v) => u.km - v.km);
    const scelta = verso.find((c) => utili[c.i].terra === terre.principale || utili[c.j].terra === terre.principale) ?? verso[0];
    if (!scelta) continue;
    scelta.obbligata = true;
    collegate.add(t);
  }
  // 2. Comodità: rotte che accorciano davvero, fra porti già raggiungibili, con un tetto per mondo.
  const scorciatoie = coppie.filter((c) => !c.obbligata && c.km <= M.traversata[1]
      && (!Number.isFinite(c.giro) || c.giro >= c.km + M.attesa))
    .sort((u, v) => (Number.isFinite(v.giro) ? v.giro / v.km : 99) - (Number.isFinite(u.giro) ? u.giro / u.km : 99));
  for (const c of coppie) if (c.obbligata) tratte.push(ripulisci(c));
  for (const c of scorciatoie.slice(0, M.utili)) tratte.push(ripulisci(c));
  barcaioli(carta, tratte, terre, riva, cellaDi);
}

/** Toglie i campi di lavoro dalla tratta prima di salvarla nella Carta. */
function ripulisci(c) {
  const { i, j, separati, obbligata, ...resto } = c;
  return { ...resto, isolata: !!separati };
}

/** Cella di mare adiacente a una cella di riva. */
function imbarcoMare(carta, i) {
  const { cols, rows, acque } = carta, x = i % cols, y = (i - x) / cols;
  for (let d = 0; d < 8; d++) {
    const xx = x + V8X[d], yy = y + V8Y[d];
    if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
    const j = yy * cols + xx;
    if (acque[j] === ACQUA.MARE) return j;
  }
  return -1;
}

/**
 * Barcaioli: pezzi di terra separati che hanno **solo siti speciali** (rovine, grotte, accampamenti, luoghi del
 * fantastico) e nessun porto. Non meritano una rotta fissa, ma non devono restare irraggiungibili: dal villaggio
 * di riva più vicino si noleggia una barca. Nessun molo, nessun orario.
 */
function barcaioli(carta, tratte, terre, riva, cellaDi) {
  const M = MARE, { cols, rows, cella } = carta, n = cols * rows;
  const servite = new Set([terre.principale]);
  for (const t of tratte) for (const a of [t.a, t.b]) {
    const i = cellaDi(a.rx * cella, a.ry * cella);
    if (terre.id[i] >= 0) servite.add(terre.id[i]);
  }
  // Che cosa sta su ogni pezzo di terra non servito.
  const sopra = new Map();
  const segna = (x, z, abitato) => {
    const t = terre.id[cellaDi(x, z)];
    if (t < 0 || servite.has(t)) return;
    const r = sopra.get(t) ?? { abitato: false, siti: 0 };
    if (abitato) r.abitato = true; else r.siti++;
    sopra.set(t, r);
  };
  for (const l of carta.luoghi ?? []) segna(l.x, l.z, true);
  // Le capanne dei pastori non chiamano un barcaiolo: sono ripari sparsi, non mete (SITI.capanne).
  for (const s of carta.siti ?? []) if (s.tipo !== 'capanna') segna(s.x, s.z, s.tipo === 'villaggio');
  if (!sopra.size) return;
  const villaggi = (carta.siti ?? []).filter((v) => v.tipo === 'villaggio')
    .map((v) => ({ sito: v.id, x: v.x / cella, y: v.z / cella, terra: terre.id[cellaDi(v.x, v.z)] }));
  // Le barche partono e arrivano sulla riva: celle di terra che toccano un'acqua qualsiasi (mare o lago: le terre si
  // separano anche sui laghi, e `riva` del mare da sola lasciava senza barcaiolo le isole dei laghi).
  const sponda = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (terre.id[i] < 0) continue;
    const x = i % cols, y = (i - x) / cols;
    for (let d = 0; d < 8; d++) {
      const xx = x + V8X[d], yy = y + V8Y[d];
      if (xx >= 0 && yy >= 0 && xx < cols && yy < rows && terre.id[yy * cols + xx] < 0) { sponda[i] = 1; break; }
    }
  }
  for (const [t, r] of sopra) {
    if (!r.siti && !r.abitato) continue;
    // Riva dell'isola e riva di una terra già servita **che abbia un villaggio a portata**: le due condizioni vanno
    // valutate insieme. Prima sceglievo la riva più vicina e poi cercavo chi noleggia: se quella riva non aveva
    // villaggi, l'isola restava scoperta anche quando poco più in là ce n'era una servita e abitata.
    let miglior = null;
    for (let i = 0; i < n; i++) {
      if (terre.id[i] !== t || !sponda[i]) continue;   // dalla riva, non dal mezzo dell'isola
      const ix = (i % cols) + 0.5, iy = ((i / cols) | 0) + 0.5;
      for (let j = 0; j < n; j++) {
        if (terre.id[j] < 0 || !servite.has(terre.id[j]) || !sponda[j]) continue;
        const jx = (j % cols) + 0.5, jy = ((j / cols) | 0) + 0.5;
        const km = Math.hypot(ix - jx, iy - jy) * cella / 1000;
        if (km > M.barcaiolo.traversata || (miglior && km >= miglior.km)) continue;
        let v = null, md = Infinity;
        for (const w of villaggi) {
          if (w.terra !== terre.id[j]) continue;
          const d = Math.hypot(w.x - jx, w.y - jy) * cella / 1000;
          if (d < md) { md = d; v = w; }
        }
        if (!v || md > M.barcaiolo.dalVillaggio) continue;
        miglior = { km, ix, iy, jx, jy, v };
      }
    }
    if (!miglior) continue;
    const v = miglior.v;
    tratte.push({ tipo: 'barcaiolo', km: miglior.km, giro: Infinity, isolata: true,
      rotta: { x: Float32Array.from([miglior.jx, miglior.ix]), y: Float32Array.from([miglior.jy, miglior.iy]) },
      a: { sito: v.sito, sorta: 'villaggio', x: v.x, y: v.y, rx: miglior.jx, ry: miglior.jy },
      b: { sito: -1, sorta: 'approdo', x: miglior.ix, y: miglior.iy, rx: miglior.ix, ry: miglior.iy } });
  }
}
