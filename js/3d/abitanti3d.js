// Abitanti di rocche e borghi (M7, passo 7): figure ferme ai loro posti (oste, fabbro, guardie…) e popolani che
// camminano per le strade del borgo. Questo modulo sceglie posti e percorsi, muove le persone, le tiene distanti
// tra loro e dal cavaliere e trova chi è abbastanza vicino per «E: parla». I modelli sono della sessione M1
// (js/3d/persone3d.js, `creaPersona({ ruolo, colori, seme }) → { object, update(dt, stato) }`); finché non ci sono,
// un segnaposto a capsula con la stessa interfaccia (creaPersonaSegnaposto).
import * as THREE from 'three';

export const ABITANTI = {
  raggio: 0.35,                            // m: ingombro di una persona (collisioni)
  parla: { distanza: 2.6, rivolto: 0.7 },  // «E: parla» entro 2,6 m, rivolti verso la persona (entro ~45°)
  lontano: 110,                            // m: oltre, le persone non si disegnano e non si muovono
  velocita: [0.9, 1.35],                   // m/s dei popolani
  sosta: [2, 9],                           // s di sosta a fine tratto: solo in piazza (fuori si cammina sempre)
  // Nelle vie (richiesta dell'utente, 05/12/2026: «sbarrano le vie e non riesco mai a passare»): nessuna sosta, e chi
  // si trova davanti il cavaliere (entro `cavaliere` m) o un altro passante si scosta di lato, verso il muro, fino a
  // `margine` m dal bordo della via; larghezze delle vie da borgo3d.js (STRADE).
  scosta: { cavaliere: 2.2, velocita: 1.6, margine: 0.4, ingorgo: 1.2, via: 4.2, mura: 3.0, vicolo: 2.6 },
  tratto: [6, 22],                         // punti della strada percorsi prima di fermarsi
  notte: 0.55,                             // buio oltre il quale restano fuori solo guardie e oste
  popolani: { minore: 8, casata: 16, maggiore: 26, citta: 36 },
  // Mercato (richiesta dell'utente, 29/11/2026: «più affollato di persone»): a ogni banco chi vende dietro e da 0 a 2
  // compratori davanti; sotto la loggia il notaio al banco e qualche mercante o popolano fermo a parlare; in piazza
  // qualcuno in più che gira fra i banchi. Fermi: costano solo il disegno (una chiamata per tutte le persone).
  mercato: { clienti: [0.25, 0.5, 0.25], loggia: [2, 4], giro: { minore: 3, casata: 6, maggiore: 9, citta: 12 } },
  // m: chi lavora in un edificio sta accanto alla porta, non davanti. `dislivello` = scarto di quota che una
  // guardia tollera rispetto alla soglia e a ciò che le sta intorno: oltre, è sopra o sotto un parapetto.
  porta: { fuori: 1.2, lato: [1.8, 2.4], dislivello: 0.45 },
  // Persone importanti (MISSIONI, decisione dell'utente del 17/12/2026): chi ha a che fare con un incarico si fa notare
  // quando il cavaliere passa entro `vicino` m, solo nella Scena. main.js segna `p.importante` (abitanti.segnaImportanti);
  // qui il comportamento, uno per persona dal suo seme: si ferma a guardare, viene incontro, segue, si mette davanti.
  // Chi lavora a una porta non si allontana dal suo posto più di `guinzaglio` m, e ci torna quando il cavaliere va via.
  // Rivisto il 21/12/2026 (richiesta dell'utente: chi segue sembrava minaccioso e si trovavano troppo facilmente): «segue»
  // e «davanti» rari; i più si fanno notare poco, e lo «sguardo» solo da `segno` m (si volta a guardarlo e fa un cenno
  // del capo, poi torna alle sue faccende). Dopo una battuta scambiata, per il resto dell'ora canonica (il Passo), nessuno
  // dei comportamenti: torna al suo posto (abitanti.parlato).
  importante: { vicino: 15, segno: 5, guinzaglio: 7, distanza: 2.4, dietro: 3.2, davanti: 3, velocita: 1.15 },
};
/** Comportamenti delle persone importanti, con il peso: uno per persona dal suo seme. */
const COMPORTAMENTI = [['sguardo', 0.35], ['cenno', 0.25], ['guarda', 0.15], ['incontro', 0.15], ['segue', 0.05], ['davanti', 0.05]];
function comportamentoDi(s) {
  let u = (Math.imul(s >>> 0, 2654435761) >>> 0) / 4294967296;
  for (const [c, w] of COMPORTAMENTI) { if ((u -= w) < 0) return c; }
  return COMPORTAMENTI[0][0];
}
/** Il Passo (l'ora canonica) di adesso: chi ci ha parlato in questo Passo non si fa più notare fino al prossimo. */
const passoDiOra = () => (typeof Calendar !== 'undefined' ? Calendar.passiTotali : 0);

/** Chi sta davanti a quale edificio. */
const RUOLO_EDIFICIO = {
  taverna: 'oste', fabbro: 'fabbro', stalla: 'stalliere', guaritore: 'guaritore', cappella: 'chierico',
  chiesa: 'chierico', salaArmi: 'maestroArmi', armeria: 'armaiolo', loggia: 'mercante', loggiaGrande: 'mercante',
  ospizio: 'frate',
};
const VOCE_SOSTA = { 'osteria:taverna': 'oste', 'cappella:cappella': 'chierico' };
export const NOMI_RUOLI = {
  oste: "L'oste", fabbro: 'Il fabbro', stalliere: 'Lo stalliere', guaritore: 'Il guaritore', chierico: 'Il chierico',
  maestroArmi: "Il maestro d'armi", armaiolo: "L'armaiolo", mercante: 'Un mercante', guardia: 'Una guardia',
  popolano: 'Un popolano', popolana: 'Una popolana', bambino: 'Un bambino', contadino: 'Un contadino', contadina: 'Una contadina',
  frate: 'Un frate', soldato: 'Un soldato', brigante: 'Un brigante',
};
export const RIGHE_PERSONE = {
  oste: '«Vino, zuppa e un pagliericcio: per chi paga c\'è sempre posto.»',
  fabbro: '«Ferri per cavalli e chiodi li faccio in giornata; le lame chiedono tempo.»',
  stalliere: '«Bella bestia, la vostra. Biada e strigliata, se volete.»',
  guaritore: '«Le ferite si curano; la fretta no.»',
  chierico: '«Che il Signore vi guardi la strada, cavaliere.»',
  maestroArmi: '«Chi vuole imparare viene all\'alba. Chi vuole vantarsi, al tramonto in taverna.»',
  armaiolo: '«Maglia buona, cuoio buono, prezzo onesto. Quasi.»',
  mercante: '«Stoffe di fuori, sale e spezie: guardare non costa.»',
  guardia: '«Si passa, si passa. Ma senza far guai.»',
  popolano: 'Un cenno del capo, e tira dritto per la sua strada.',
  popolana: 'Vi squadra un momento, poi torna alle sue faccende.',
  bambino: 'Vi fissa a bocca aperta, poi scappa via ridendo.',
  contadino: '«La terra non aspetta, cavaliere. Buona strada.»',
  contadina: '«L\'orto non si zappa da solo, cavaliere. Buona strada.»',
  frate: '«Il passo è aperto, ma la neve non avvisa. Se cala la nebbia, fermatevi qui.»',
  soldato: '«Siamo di guardia alla strada. Voi da dove venite, e per conto di chi?»',
  brigante: 'Vi squadra dalla testa alle armi, poi sputa nel fuoco senza dire niente.',
};
const COLORI = {
  popolano: ['#6b5a44', '#7a6a50', '#5a4a3a', '#8a7458'], popolana: ['#7a5a48', '#6a6a50', '#8a6a5a', '#5a5040'],
  bambino: ['#7a6a50', '#8a7458'], contadino: ['#6b6a3a', '#5a5a34', '#7a6a48'], contadina: ['#6b6a3a', '#7a5a48', '#5a5a34', '#6a6a50'], mercante: ['#6a2c2a', '#2f4a6a'], chierico: ['#3a3430'], oste: ['#6b4a30'],
  fabbro: ['#3a3028'], stalliere: ['#5a4a30'], frate: ['#4a3a2c', '#5a4a38'], soldato: ['#6a2420', '#5a2a22'],
  brigante: ['#3a352c', '#4a3f30', '#2e2a24'], guaritore: ['#4a5a3a'], maestroArmi: ['#555555'], armaiolo: ['#4a4038'],
};
const PELLE = ['#d9b08c', '#c99872', '#b07d5a', '#e0bd9a'];

function generatore(seme) {
  let s = (seme >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ─── Segnaposto: capsula colorata con la testa (un oggetto, colori nei vertici, materiale condiviso) ───
let _geoSegnaposto = null, _matSegnaposto = null;
/**
 * Persona segnaposto con l'interfaccia dei modelli della sessione M1.
 * @param {{ ruolo:string, colori:{ veste:string, pelle:string }, seme:number }} p
 * @returns {{ object:THREE.Object3D, update:(dt:number, stato:{ modo:'fermo'|'cammina', velocita:number }) => void }}
 */
export function creaPersonaSegnaposto({ ruolo, colori, seme = 1 }) {
  if (!_geoSegnaposto) {
    const corpo = new THREE.CapsuleGeometry(0.26, 0.9, 3, 8).toNonIndexed();
    corpo.translate(0, 0.71, 0);
    const testa = new THREE.SphereGeometry(0.15, 8, 6).toNonIndexed();
    testa.translate(0, 1.5, 0);
    _geoSegnaposto = { corpo, testa };
    _matSegnaposto = new THREE.MeshLambertMaterial({ vertexColors: true });
    _matSegnaposto.userData.condivisa = true;   // vive quanto la pagina: libera() in main.js non deve disporlo
  }
  const { corpo, testa } = _geoSegnaposto;
  const n0 = corpo.attributes.position.count, n1 = testa.attributes.position.count;
  const pos = new Float32Array((n0 + n1) * 3), nrm = new Float32Array((n0 + n1) * 3), col = new Float32Array((n0 + n1) * 3);
  pos.set(corpo.attributes.position.array); pos.set(testa.attributes.position.array, n0 * 3);
  nrm.set(corpo.attributes.normal.array); nrm.set(testa.attributes.normal.array, n0 * 3);
  const cv = new THREE.Color(colori.veste), cp = new THREE.Color(colori.pelle);
  for (let i = 0; i < n0 + n1; i++) (i < n0 ? cv : cp).toArray(col, i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, _matSegnaposto);
  const r = generatore(seme);
  const scala = (ruolo === 'bambino' ? 0.65 : 0.95) + r() * 0.12;
  mesh.scale.set(scala * (0.9 + r() * 0.2), scala, scala * (0.9 + r() * 0.2));
  mesh.name = `persona-${ruolo}`;
  const object = new THREE.Group();
  object.add(mesh);
  let fase = r() * 10;
  return {
    object,
    update(dt, stato) {                    // dondolio del passo, proporzionale alla velocità
      fase += dt * (stato.modo === 'cammina' ? 6 * Math.max(0.6, stato.velocita) : 0);
      mesh.position.y = stato.modo === 'cammina' ? Math.abs(Math.sin(fase)) * 0.05 : 0;
      mesh.rotation.z = stato.modo === 'cammina' ? Math.sin(fase) * 0.04 : 0;
    },
  };
}

/**
 * Abitanti di tutte le rocche e i borghi del blocco.
 * @param {{ rocche:object[], quota:(x:number, z:number) => number, seme?:number,
 *           creaPersona?:typeof creaPersonaSegnaposto }} p
 *   rocche: quelle di main.js (rocca3d.js e borgo3d.js; servono edifici[].porta, porta, strade, inBlocco)
 * @returns {{ object:THREE.Group, persone:object[], update:Function, spingiFuori:Function, personaVicina:Function }}
 */
export function creaAbitanti({ rocche, quota, seme = 1, creaPersona = creaPersonaSegnaposto }) {
  const object = new THREE.Group();
  object.name = 'abitanti';
  const rnd = generatore(seme * 2654435761);
  const tra = ([a, b]) => a + rnd() * (b - a);
  const scegli = (L) => L[Math.floor(rnd() * L.length)];
  const persone = [];

  function aggiungi(ruolo, x, z, dir, extra = {}) {
    const s = Math.floor(rnd() * 1e9);
    const colori = { veste: extra.veste ?? scegli(COLORI[ruolo] ?? COLORI.popolano), pelle: scegli(PELLE) };
    const modello = creaPersona({ ruolo, colori, seme: s, attrezzo: extra.attrezzo ?? null });
    const p = { ruolo, nome: NOMI_RUOLI[ruolo] ?? 'Qualcuno', x, z, dir, modello, fisso: true, notturno: false,
      stato: { modo: 'fermo', velocita: 0 }, comportamento: comportamentoDi(s), ...extra };
    modello.object.position.set(x, extra.quotaFissa ?? quota(x, z), z);
    modello.object.rotation.y = dir;
    object.add(modello.object);
    persone.push(p);
    return p;
  }
  const versoDi = (nx, nz) => Math.atan2(nx, nz);

  for (const r of rocche) {
    const blocco = r.inBlocco;
    // Accanto alla porta degli edifici nominati: chi ci lavora, voltato verso la strada (la porta resta libera).
    for (const e of r.edifici ?? []) {
      const ruolo = RUOLO_EDIFICIO[e.tipo];
      const p = e.porta;
      if (!ruolo || p?.x === undefined) continue;
      const lato = (rnd() < 0.5 ? -1 : 1) * tra(ABITANTI.porta.lato), fuori = ABITANTI.porta.fuori;
      const x = p.x + p.nx * fuori - p.nz * lato, z = p.z + p.nz * fuori + p.nx * lato;
      // Nei luoghi curati lungo le strade (villaggio3d.js, createSosteAPezzi: `e.sito`) l'oste dell'osteria di crocevia e
      // il chierico della cappella di strada hanno battute loro (js/data/voci.js, VOCI.persone).
      const voce = VOCE_SOSTA[`${e.sito?.tipo}:${e.tipo}`];
      // `edificio` e `luogoPorta`: rivolgersi a chi sta alla porta apre la carta della porta (main.js, 21/12/2026).
      aggiungi(ruolo, x, z, versoDi(p.nx, p.nz) + (rnd() - 0.5) * 0.8, { notturno: ruolo === 'oste', ...(voce ? { voce } : {}),
        edificio: e, luogoPorta: r.luogo ?? (e.sito ? { sito: e.sito } : r.sito ? { sito: r.sito } : null) });
    }
    // Persone portate dal luogo stesso (passi3d.js: guardie dei valichi, chi vive negli accampamenti), nel blocco.
    // `voce` (facoltativa, con `nome`): chi ha battute sue nei luoghi curati (js/data/voci.js, VOCI.persone: mugnaio, oste…).
    for (const p of r.persone ?? []) aggiungi(p.ruolo, p.x, p.z, p.dir, { veste: p.veste, notturno: !!p.notturno, ...(p.voce ? { voce: p.voce } : {}), ...(p.nome ? { nome: p.nome } : {}),
      ...(p.y !== undefined ? { quotaFissa: p.y } : {}) });     // `y`: chi sta in alto (la guardia sul ballatoio della torre)
    // Villaggi (villaggio3d.js, 07/12/2026): contadini nell'orto con la zappa, e gente che cammina per le vie e il
    // sentiero con le regole delle vie del borgo (mai ferma in mezzo, si scosta davanti al cavaliere).
    if (r.gente) {
      const S = ABITANTI.scosta;
      const chiZappa = () => (rnd() < 0.5 ? 'contadino' : 'contadina');   // metà contadine (decisione dell'utente, 21/12/2026)
      for (const o of r.gente.orti) aggiungi(chiZappa(), o.x, o.z, o.dir, { attrezzo: 'zappa' });
      const vie = r.percorsi.map((w) => ({ P: w.punti, mezza: Math.max(0.4, w.largo / 2 - S.margine) }));
      for (let k = 0; k < r.gente.cammina && vie.length; k++) {
        const w = scegli(vie), i = Math.floor(rnd() * (w.P.length - 1));
        const ruolo = rnd() < 0.2 ? 'bambino' : rnd() < 0.45 ? chiZappa() : rnd() < 0.6 ? 'popolana' : 'popolano';
        const p = aggiungi(ruolo, w.P[i][0], w.P[i][1], 0, { fisso: false, P: w.P, i, verso: rnd() < 0.5 ? 1 : -1,
          lato: (rnd() < 0.5 ? -1 : 1) * w.mezza * (0.35 + rnd() * 0.45), mezza: w.mezza, meta: 0, sosta: 0,
          v: tra(ABITANTI.velocita) * (ruolo === 'bambino' ? 1.2 : 0.9), attrezzo: ruolo.startsWith('contadin') && rnd() < 0.5 ? 'zappa' : null });
        p.meta = nuovaMeta(p);
      }
      // Nei campi attorno: chi lavora con la zappa, e chi va avanti e indietro sul suo tratto (uno per tratto).
      for (const c of r.gente.campi ?? []) {
        if (c.lavora) { aggiungi(chiZappa(), c.x, c.z, c.dir, { attrezzo: 'zappa' }); continue; }
        const i = Math.floor(rnd() * (c.punti.length - 1));
        const p = aggiungi(chiZappa(), c.punti[i][0], c.punti[i][1], 0, { fisso: false, P: c.punti, i, verso: rnd() < 0.5 ? 1 : -1,
          lato: 0, mezza: 0.4, meta: 0, sosta: 0, v: tra(ABITANTI.velocita) * 0.8, attrezzo: rnd() < 0.6 ? 'zappa' : null });
        p.meta = nuovaMeta(p);
      }
    }
    if (!blocco || !r.porta) continue;
    // Guardie: due fuori dalla porta del borgo, una fuori da quella della rocca.
    // Il posto non è più fisso: fuori dalla porta c'è spesso una rampa o un pianerottolo con i parapetti, e uno
    // scarto fisso faceva finire la guardia sul terreno accanto, sprofondata nel muretto (segnalato dall'utente).
    // Si provano più distanze e più scarti laterali e si tiene il primo posto che è libero da mura e torri e sta
    // sul piano della soglia, senza gradini a ridosso.
    const g = r.porta, sporg = g.sporgenza ?? 1;
    const lati = r.tipo === 'borgo' ? [-1, 1] : [1];
    const tono = r.tono ?? null;
    // Quota della soglia: il piano da cui si entra (pianerottolo della rocca, rampa del borgo).
    const [sx, sz] = blocco(g.u + g.nu * (sporg + 1), g.v + g.nv * (sporg + 1));
    const qSoglia = quota(sx, sz);
    const dentroQualcosa = (x, z) => rocche.some((q) => {
      const s = q.spingiFuori?.(x, z, ABITANTI.raggio);
      return !!s && Math.hypot(s.x - x, s.z - z) > 0.02;
    });
    const sulPiano = (x, z) => Math.abs(quota(x, z) - qSoglia) <= ABITANTI.porta.dislivello;
    const senzaGradini = (x, z) => {
      const h = quota(x, z);
      return [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]
        .every(([dx, dz]) => Math.abs(quota(x + dx, z + dz) - h) <= ABITANTI.porta.dislivello);
    };
    for (const l of lati) {
      let scelto = null, ripiego = null;
      for (const d of [sporg + 2.2, sporg + 3.4, sporg + 1.4, sporg + 4.6]) {
        // Scarti laterali dal largo allo stretto: 1,7 m è il minimo, e basta — la guardia sta fuori dal varco,
        // quindi al passaggio restano oltre 1,3 m liberi da quel lato più tutto l'altro.
        for (const lat of [2.8, 2.4, 2.0, 1.7, 3.4]) {
          const [x, z] = blocco(g.u + g.nu * d - g.nv * l * lat, g.v + g.nv * d + g.nu * l * lat);
          if (dentroQualcosa(x, z) || !sulPiano(x, z)) continue;
          if (!ripiego) ripiego = [x, z, d];
          if (senzaGradini(x, z)) { scelto = [x, z, d]; break; }
        }
        if (scelto) break;
      }
      // Ultimo ripiego: il posto di sempre, che almeno è davanti alla porta.
      const [x, z, d] = scelto ?? ripiego
        ?? [...blocco(g.u + g.nu * (sporg + 2.2) - g.nv * l * 2.8, g.v + g.nv * (sporg + 2.2) + g.nu * l * 2.8),
          sporg + 2.2];
      const [x1, z1] = blocco(g.u + g.nu * (d + 1), g.v + g.nv * (d + 1));
      aggiungi('guardia', x, z, Math.atan2(x1 - x, z1 - z), { notturno: true, veste: tono ?? '#5a3a2a' });
    }
    // Mercato: chi vende ai banchi, chi compra, gente sotto la loggia.
    for (const m of r.mercato ?? []) {
      if (m.tipo === 'banco') {
        const dir = versoDi(m.nx, m.nz);
        // mercato/merce/banco: chi parla al mercato (main.js, parlaAlMercato: frasi, merce del banco, richieste).
        aggiungi('mercante', m.x - m.nx * 1.0 + m.sx * (rnd() - 0.5) * 0.8, m.z - m.nz * 1.0 + m.sz * (rnd() - 0.5) * 0.8, dir,
          { veste: scegli(['#6a2c2a', '#2f4a6a', '#5a4a2a', '#4a5a3a', '#6a5a4a']), mercato: 'banco', merce: m.merce ?? 'frutta',
            banco: `${Math.round(m.x)},${Math.round(m.z)}` });
        let x = rnd(), n = 0;
        for (const p of ABITANTI.mercato.clienti) { if ((x -= p) < 0) break; n++; }
        for (let k = 0; k < n; k++) {
          const lat = (k ? 1 : -1) * (0.35 + rnd() * 0.5), d = 1.25 + rnd() * 0.5;
          const ruolo = rnd() < 0.1 ? 'bambino' : rnd() < 0.55 ? 'popolana' : 'popolano';
          aggiungi(ruolo, m.x + m.nx * d + m.sx * lat, m.z + m.nz * d + m.sz * lat, dir + Math.PI + (rnd() - 0.5) * 0.6, { mercato: 'cliente' });
        }
      } else if (m.tipo === 'loggia') {
        if (m.notaio) aggiungi('mercante', m.notaio.x, m.notaio.z, versoDi(m.nx, m.nz), { veste: '#2a2a3a', nome: 'Il notaio', quotaFissa: m.y, mercato: 'loggia' });
        const quanti = Math.round(tra(ABITANTI.mercato.loggia));
        for (let k = 0; k < quanti; k++) {
          const i = (rnd() - 0.5) * 2 * Math.max(0.5, m.a - 2.3), j = (rnd() - 0.3) * m.b * 0.9;   // lontano da botti e banco ai capi
          const x = m.x + m.sx * i + m.nx * j, z = m.z + m.sz * i + m.nz * j;
          if (persone.some((q) => Math.hypot(q.x - x, q.z - z) < 0.9)) continue;
          aggiungi(rnd() < 0.5 ? 'mercante' : rnd() < 0.5 ? 'popolano' : 'popolana', x, z, rnd() * Math.PI * 2, { quotaFissa: m.y, mercato: 'loggia' });
        }
      }
    }
    // Popolani lungo le strade del borgo.
    if (r.tipo !== 'borgo' || !r.strade?.length) continue;
    const strade = r.strade.filter((st) => st.punti.length >= 6);
    const percorsi = strade.map((st) => st.punti.map(([u, v]) => blocco(u, v)));
    // Di quanto ci si può scostare dalla mezzeria di ciascuna via (metà larghezza meno il margine dal muro).
    const S = ABITANTI.scosta, mezze = new Map(percorsi.map((P, k) => [P, Math.max(0.5, (S[strade[k].tipo] ?? S.vicolo) / 2 - S.margine)]));
    if (!percorsi.length) continue;
    const quanti = (ABITANTI.popolani[r.luogo?.classe] ?? ABITANTI.popolani.casata);
    // Chi gira per la piazza: percorsi chiusi attorno al centro, fra i due giri di banchi.
    if (r.piazza) {
      const pz = r.piazza, giro = ABITANTI.mercato.giro[r.luogo?.classe] ?? ABITANTI.mercato.giro.casata;
      for (let k = 0; k < giro; k++) {
        const rr = pz.r * (0.55 + rnd() * 0.1), f0 = rnd() * Math.PI * 2, N = 24;
        const P = Array.from({ length: N + 1 }, (_, i) => { const a = f0 + i / N * Math.PI * 2; return [pz.x + Math.cos(a) * rr, pz.z + Math.sin(a) * rr]; });
        const ruolo = rnd() < 0.12 ? 'bambino' : rnd() < 0.5 ? 'popolano' : 'popolana';
        const p = aggiungi(ruolo, P[0][0], P[0][1], 0, { fisso: false, P, i: 0, verso: rnd() < 0.5 ? 1 : -1, lato: (rnd() - 0.5) * 0.8,
          meta: 0, sosta: tra([0, 4]), v: tra(ABITANTI.velocita) * 0.8, piazza: true, mezza: 1.2, mercato: 'giro' });
        p.meta = nuovaMeta(p);
      }
    }
    for (let k = 0; k < quanti; k++) {
      const P = scegli(percorsi), i = Math.floor(rnd() * (P.length - 1)), mezza = mezze.get(P);
      const ruolo = rnd() < 0.12 ? 'bambino' : rnd() < 0.5 ? 'popolano' : 'popolana';
      // Non tutti sulla mezzeria: ciascuno tiene un lato della via (come chi va e chi viene).
      const lato = (rnd() < 0.5 ? -1 : 1) * mezza * (0.35 + rnd() * 0.45);
      const p = aggiungi(ruolo, P[i][0], P[i][1], 0, { fisso: false, P, i, verso: rnd() < 0.5 ? 1 : -1, lato, mezza,
        meta: 0, sosta: 0, v: tra(ABITANTI.velocita) * (ruolo === 'bambino' ? 1.2 : 1) });
      p.meta = nuovaMeta(p);
    }
  }

  function nuovaMeta(p) {
    const passi = Math.round(tra(ABITANTI.tratto));
    let m = p.i + p.verso * passi;
    if (m <= 0 || m >= p.P.length - 1) { p.verso = -p.verso; m = p.i + p.verso * passi; }
    return Math.max(0, Math.min(p.P.length - 1, m));
  }

  /** Chi occupa il punto (x, z) per p: il cavaliere, un'altra persona, o null se è libero. */
  const ingombro = (p, x, z, cav) => {
    if (cav && Math.hypot(cav.x - x, cav.z - z) < 1.1) return cav;
    for (const q of persone) {
      if (q === p || !q.modello.object.visible) continue;
      if (Math.hypot(q.x - x, q.z - z) < ABITANTI.raggio * 2.2) return q;
    }
    return null;
  };

  /**
   * Scosta p di lato rispetto alla via (normale nx, nz), dalla parte opposta a chi ha davanti (o): sposta la sua
   * corsia (p.lato, fino a p.mezza) e lo porta subito verso di essa, se il posto è libero.
   */
  function scosta(p, o, nx, nz, dt) {
    const S = ABITANTI.scosta;
    const lato = (o.x - p.x) * nx + (o.z - p.z) * nz;
    // L'altro sta da una parte: verso il muro opposto. Di fronte: sempre dalla stessa mano rispetto al proprio cammino
    // (la normale gira col verso), così due che s'incontrano si scansano da parti opposte e non si inseguono.
    const verso = Math.abs(lato) > 0.15 ? -Math.sign(lato) : 1;
    const prima = p.lato;
    p.lato = Math.max(-p.mezza, Math.min(p.mezza, p.lato + verso * S.velocita * dt));
    const d = p.lato - prima;
    if (!d) return;
    const x = p.x + nx * d, z = p.z + nz * d;
    if (!ingombro(p, x, z, null)) { p.x = x; p.z = z; }
  }

  /**
   * @param {number} dt  s
   * @param {{x:number, z:number}|null} cav  il cavaliere (per fermarsi e per la distanza di disegno)
   * @param {number} buio  0–1
   */
  function update(dt, cav, buio = 0) {
    const notte = buio > ABITANTI.notte;
    for (const p of persone) {
      const o = p.modello.object;
      const vicino = !cav || Math.hypot(cav.x - p.x, cav.z - p.z) < ABITANTI.lontano;
      o.visible = vicino && (!notte || p.notturno);
      if (!o.visible) continue;
      // Persone importanti (anche chi cammina per le vie: lascia il suo giro e ci torna dopo).
      if (attiva(p) && cav && Math.hypot(cav.x - p.x, cav.z - p.z) < raggio(p) || p.casa && p.via) {
        notaCavaliere(p, cav, dt);
        p.modello.update(dt, p.stato);
        continue;
      }
      if (!p.fisso) {
        p.stato.modo = 'fermo'; p.stato.velocita = 0;
        if (p.sosta > 0) p.sosta -= dt;
        else {
          const j = p.i + p.verso, Q = p.P[Math.max(0, Math.min(p.P.length - 1, j))], R = p.P[p.i];
          const tx = Q[0] - R[0], tz = Q[1] - R[1], l = Math.hypot(tx, tz) || 1;
          const vx = -tz / l, vz = tx / l;                                    // normale alla via (verso di p.lato)
          // Nelle vie: il cavaliere vicino davanti (o di lato) fa scostare verso il muro, prima di arrivarci addosso.
          if (!p.piazza && cav && Math.hypot(cav.x - p.x, cav.z - p.z) < ABITANTI.scosta.cavaliere) scosta(p, cav, vx, vz, dt);
          const qx = Q[0] + vx * p.lato, qz = Q[1] + vz * p.lato;           // un po' fuori mezzeria
          const dx = qx - p.x, dz = qz - p.z, d = Math.hypot(dx, dz);
          const passo = Math.min(d, p.v * dt);
          const nx = p.x + dx / (d || 1) * passo, nz = p.z + dz / (d || 1) * passo;
          const ax = nx + dx / (d || 1) * 0.4, az = nz + dz / (d || 1) * 0.4;
          let o = ingombro(p, ax, az, cav);
          // Un ingorgo fra passanti non dura: dopo `ingorgo` s ci si passa accanto, scostandosi; il cavaliere no.
          if (o && o !== cav && !p.piazza && (p.bloccato = (p.bloccato ?? 0) + dt) > ABITANTI.scosta.ingorgo) {
            scosta(p, o, vx, vz, dt);
            o = null;
          } else if (!o) p.bloccato = 0;
          if (!o) {
            p.x = nx; p.z = nz;
            p.stato.modo = 'cammina'; p.stato.velocita = p.v;
            const voluto = Math.atan2(dx, dz);
            let dd = voluto - p.dir; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
            p.dir += dd * Math.min(1, dt * 6);
          } else if (!p.piazza) {
            // Bloccato: non resta fermo a fare da muro, si fa di lato (e intanto continua a camminare sul posto).
            scosta(p, o, vx, vz, dt);
            p.stato.modo = 'cammina'; p.stato.velocita = p.v * 0.5;
          }
          if (d < 0.3) {
            p.i = j;
            if (p.i === p.meta || p.i <= 0 || p.i >= p.P.length - 1) {
              p.sosta = p.piazza ? tra(ABITANTI.sosta) : 0;                 // nelle vie si gira e si riparte
              p.meta = nuovaMeta(p);
            }
          }
        }
        o.position.set(p.x, quota(p.x, p.z), p.z);
        o.rotation.y = p.dir;
      }
      // Chi sta fermo e non è importante non bada al cavaliere: resta voltato al suo banco, al suo lavoro, a chi ha davanti
      // (l'utente, 21/12/2026: al mercato si voltavano quasi tutti). Si fanno notare solo gli importanti (notaCavaliere).
      p.modello.update(dt, p.stato);
    }
  }

  /**
   * Una persona importante col cavaliere vicino (ABITANTI.importante): secondo `p.comportamento` resta e lo guarda
   * (guarda, cenno), gli va incontro, lo segue a qualche passo, o gli si mette davanti; senza allontanarsi più di
   * `guinzaglio` m dal suo posto (p.casa), dove torna quando il cavaliere se ne va (p.via).
   */
  /** Importante e non ancora parlata in questo Passo. */
  function attiva(p) { return p.importante && p.parlato !== passoDiOra(); }
  /** Da quanti m si fa notare: lo sguardo solo da vicino. */
  function raggio(p) { return p.comportamento === 'sguardo' ? ABITANTI.importante.segno : ABITANTI.importante.vicino; }

  function notaCavaliere(p, cav, dt) {
    const I = ABITANTI.importante, o = p.modello.object;
    // Il posto: per chi sta fermo il suo; per chi cammina il punto dove ha lasciato il giro (lo riprende da lì).
    if (!p.casa || (!p.fisso && !p.via && !p.notando)) p.casa = { x: p.x, z: p.z, dir: p.dir };
    p.notando = true;
    // Il gesto (persone3d.js, VEICOLI #684: modello.gesto('cenno' | 'capo'); il segnaposto a capsula non ce l'ha), una
    // volta per incontro, quando la persona ha finito di voltarsi verso il cavaliere: il saluto col braccio o un cenno del capo.
    if (cav && attiva(p) && !p.salutato) {
      let dd = Math.atan2(cav.x - p.x, cav.z - p.z) - p.dir; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
      if (Math.abs(dd) < 0.35 && Math.hypot(cav.x - p.x, cav.z - p.z) < raggio(p)) {
        p.salutato = true;
        p.modello.gesto?.(p.comportamento === 'cenno' || p.comportamento === 'incontro' ? 'cenno' : 'capo');
      }
    }
    const vicino = attiva(p) && cav && Math.hypot(cav.x - p.x, cav.z - p.z) < raggio(p);
    let tx = p.x, tz = p.z;
    if (vicino) {
      const dx = cav.x - p.x, dz = cav.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (p.comportamento === 'incontro' && d > I.distanza) { tx = cav.x - dx / d * I.distanza; tz = cav.z - dz / d * I.distanza; }
      else if (p.comportamento === 'segue' && d > I.dietro + 0.8) { tx = cav.x - dx / d * I.dietro; tz = cav.z - dz / d * I.dietro; }
      else if (p.comportamento === 'davanti') {
        const a = cav.direzione ?? 0;
        tx = cav.x + Math.sin(a) * I.davanti; tz = cav.z + Math.cos(a) * I.davanti;
      }
      // Al guinzaglio: non oltre `guinzaglio` m dal posto.
      const gx = tx - p.casa.x, gz = tz - p.casa.z, g = Math.hypot(gx, gz);
      if (g > I.guinzaglio) { tx = p.casa.x + gx / g * I.guinzaglio; tz = p.casa.z + gz / g * I.guinzaglio; }
    } else { tx = p.casa.x; tz = p.casa.z; }
    const mx = tx - p.x, mz = tz - p.z, m = Math.hypot(mx, mz);
    p.stato.modo = 'fermo'; p.stato.velocita = 0;
    let voluto = vicino ? Math.atan2(cav.x - p.x, cav.z - p.z) : p.casa.dir;
    if (m > 0.25) {
      const passo = Math.min(m, I.velocita * dt), nx = p.x + mx / m * passo, nz = p.z + mz / m * passo;
      if (!ingombro(p, nx + mx / m * 0.3, nz + mz / m * 0.3, cav)) {
        p.x = nx; p.z = nz; p.stato.modo = 'cammina'; p.stato.velocita = I.velocita; voluto = Math.atan2(mx, mz);
        o.position.set(p.x, quota(p.x, p.z), p.z);
      }
    }
    p.via = !vicino && Math.hypot(p.x - p.casa.x, p.z - p.casa.z) > 0.25;
    if (!vicino && !p.via) { p.notando = false; p.salutato = false; }
    let dd = voluto - p.dir; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
    p.dir += dd * Math.min(1, dt * (p.comportamento === 'cenno' && vicino ? 4 : 2.5));
    o.rotation.y = p.dir;
  }

  /**
   * main.js: segna chi è importante adesso (`vale(p)` → true/false), al più una volta al secondo. → le persone importanti
   * entrate ora entro ABITANTI.importante.vicino dal cavaliere (per la riga «Qualcuno ti osserva»).
   */
  function segnaImportanti(vale, cav) {
    const nuove = [];
    for (const p of persone) {
      p.importante = p.modello.object.visible && !!vale(p);
      const dentro = attiva(p) && cav && Math.hypot(cav.x - p.x, cav.z - p.z) < raggio(p);
      if (dentro && !p.notato) nuove.push(p);
      p.notato = !!dentro;
    }
    return nuove;
  }

  /** Ostacolo per il cavaliere (stessa interfaccia di rocche e ponti). */
  function spingiFuori(x, z, raggio) {
    let mosso = false;
    for (const p of persone) {
      if (!p.modello.object.visible) continue;
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), min = raggio + ABITANTI.raggio;
      if (d >= min) continue;
      const k = d > 1e-6 ? min / d : 0;
      x = d > 1e-6 ? p.x + dx * k : p.x + min; z = d > 1e-6 ? p.z + dz * k : z;
      mosso = true;
    }
    return mosso ? { x, z } : null;
  }

  /** La persona più vicina davanti al cavaliere, per «E: parla» (o null). */
  function personaVicina(x, z, direzione) {
    const fx = Math.sin(direzione), fz = Math.cos(direzione);
    let migliore = ABITANTI.parla.distanza, trovata = null;
    for (const p of persone) {
      if (!p.modello.object.visible) continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d > migliore || d < 1e-6) continue;
      if ((dx * fx + dz * fz) / d < ABITANTI.parla.rivolto) continue;
      migliore = d; trovata = p;
    }
    return trovata;
  }

  /** Riga da mostrare parlando con p. */
  const riga = (p) => RIGHE_PERSONE[p.ruolo] ?? '…';

  /** Trasla tutti (posizioni e percorsi) di (dx, dz): al cambio di blocco (M6, passo 9). */
  function sposta(dx, dz) {
    const percorsi = new Set();
    for (const p of persone) {
      p.x += dx; p.z += dz;
      if (p.casa) { p.casa.x += dx; p.casa.z += dz; }
      if (p.P) percorsi.add(p.P);
      p.modello.object.position.x += dx; p.modello.object.position.z += dz;
    }
    for (const P of percorsi) for (const q of P) { q[0] += dx; q[1] += dz; }
  }

  /** Il cavaliere ha scambiato almeno una battuta con p: per il resto di questo Passo non lo segue né gli va incontro. */
  function parlato(p) { if (p && persone.includes(p)) p.parlato = passoDiOra(); }

  return { object, persone, update, spingiFuori, personaVicina, riga, sposta, segnaImportanti, parlato };
}
