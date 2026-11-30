// Knight Dawn — viaggio sulla Carta (G2), lato pagina: la meta scelta sulla Carta o sulla minimappa, il riquadro con
// il costo («Parti» / «Annulla») e il viaggio. Percorso e costi stanno in js/mondo/viaggio.js (senza DOM).
//
// Passo 1 [docs/GDD.md §3 «Scelta della meta»]: in Libera si arriva subito e gratis (prove); in Storia, finché non c'è
// il viaggio animato (passo 2), tempo e Forza si pagano d'un colpo e si parte solo con la Forza che basta.
// Legge i globali di js/ (Calendar, CALENDAR, Knight): la logica di gioco resta senza Three.js.

import { cercaPercorsoTappe, arrivoPressoSito } from '../mondo/viaggio.js';

const VICINO = 150;                   // m: una meta più vicina di così è «già qui»

const fmt = (x, d = 0) => x.toLocaleString('it-IT', { maximumFractionDigits: d, minimumFractionDigits: 0 });
/** Durata in ore di gioco, leggibile: «40 minuti», «circa 11 ore», «circa 2 giorni e 3 ore». */
export function durata(passi) {
  const ore = passi * CALENDAR.SECONDI_PER_PASSO / 3600;
  if (ore < 1) return `${Math.max(5, Math.round(ore * 12) * 5)} minuti`;
  if (ore < 24) { const h = Math.round(ore * 2) / 2; return `circa ${fmt(h, 1)} ${h === 1 ? 'ora' : 'ore'}`; }
  const g = Math.floor(ore / 24), h = Math.round(ore - g * 24);
  return `circa ${g} ${g === 1 ? 'giorno' : 'giorni'}${h ? ` e ${h} ${h === 1 ? 'ora' : 'ore'}` : ''}`;
}
/** Quando si arriva, dopo `passi` di viaggio: «a Vespri», «domani a Terza», «fra 3 giorni a Nona». */
export function arrivoAlle(passi) {
  const P = CALENDAR.PASSI_PER_GIORNO;
  const t = Calendar.indiceNelGiorno() + Calendar.frazione + passi;
  const giorni = Math.floor(t / P), ora = CALENDAR.ORE_CANONICHE[Math.floor(t) % P];
  return giorni === 0 ? `a ${ora}` : giorni === 1 ? `domani a ${ora}` : `fra ${giorni} giorni a ${ora}`;
}
/** L'arrivo cade di notte (da Compieta a Lodi)? */
const diNotte = (passi) => (Math.floor(Calendar.indiceNelGiorno() + Calendar.frazione + passi) % CALENDAR.PASSI_PER_GIORNO) >= CALENDAR.INDICE_NOTTE;

/**
 * @param {{
 *   carta: () => object,                                  // Carta della partita
 *   posizione: () => ({x:number, z:number}|null),         // il cavaliere (m del mondo), null fuori dal mondo generato
 *   inStoria: () => boolean,
 *   inSella: () => boolean,                               // in sella: velocità del cavallo, vigore
 *   arrivoLuogo: (luogo: object) => {x:number, z:number, direzione:number},   // fuori dalla porta (m del mondo)
 *   cronista: { mostra: Function, chiudi: Function },     // la Carta del cronista (interfaccia.js)
 *   messaggio: (testo: string, ms?: number) => void,
 *   onCambio?: () => void,                                // percorso proposto cambiato: ridisegnare Carta e minimappa
 *   onParti: (v: { meta, arrivo, percorso, gratis: boolean }) => Promise<void>,   // paga (se non gratis) e porta lì
 * }} o
 */
export function creaViaggio(o) {
  // Tappe scelte (mete di meteDellaCarta o punti liberi { x, z, nome, punto: true }): l'ultima è la meta. Clic: la meta
  // (le tappe di prima restano); Shift+clic: una tappa in più. Annulla o Esc le tolgono tutte.
  let tappe = [];
  let proposta = null;                 // { meta, arrivo, percorso }
  const togli = () => { tappe = []; if (proposta) { proposta = null; o.onCambio?.(); } };

  /** Dove si arriva a una tappa: fuori dalla porta, sulla strada d'accesso del sito, o il punto scelto. */
  function arrivoA(t, verso, carta) {
    if (t.luogo) return o.arrivoLuogo(t.luogo);
    if (t.sito) return arrivoPressoSito(carta, t.sito, verso);
    return { x: t.x, z: t.z, direzione: Math.atan2(t.x - verso.x, t.z - verso.z) };
  }

  /** Meta (o tappa in più, con `aggiungi`): ricalcola il percorso e mostra il riquadro. */
  function proponi(meta, aggiungi = false) {
    const pos = o.posizione();
    if (!pos) return;
    if (aggiungi && tappe.length) {
      if (tappe.includes(meta)) return;
      tappe.push(meta);
    } else if (tappe.length > 1) tappe[tappe.length - 1] = meta;   // con le tappe: cambia solo la meta
    else tappe = [meta];
    const ultima = tappe[tappe.length - 1];
    if (tappe.length === 1 && Math.hypot(meta.x - pos.x, meta.z - pos.z) < VICINO) {
      tappe = []; o.messaggio(meta.punto ? 'Sei già lì.' : `Sei già a ${meta.nome}.`, 2500); return;
    }
    calcola(pos);
    if (!proposta) return;
    const { percorso } = proposta, storia = o.inStoria(), sella = o.inSella();
    const km = percorso.metri / 1000, kmStrada = percorso.metriStrada / 1000;
    const forza = Math.ceil(percorso.forza), basta = !storia || Knight.forza.cur >= forza;
    const righe = [];
    if (tappe.length > 1) righe.push(`Tappe: ${tappe.map((t, i) => (t.punto ? `punto ${i + 1}` : t.nome)).join(' → ')}`);
    righe.push(
      `${fmt(km, km < 10 ? 1 : 0)} km${kmStrada >= 0.5 ? `, ${kmStrada >= km - 0.5 ? 'tutti' : fmt(kmStrada, kmStrada < 10 ? 1 : 0)} per strada` : ', fuori strada'}`
        + (percorso.salita >= 50 ? ` · ${fmt(Math.round(percorso.salita / 10) * 10)} m di salita` : ''),
      `${durata(percorso.passi)} ${sella ? 'a cavallo' : 'a piedi'}, arrivo ${arrivoAlle(percorso.passi)}`,
      `Forza −${forza} (ora ${Math.round(Knight.forza.cur)})${sella ? ` · vigore del cavallo −${Math.ceil(percorso.vigore)}` : ''}`,
    );
    const note = [];
    if (!storia) note.push('Modalità Libera: arrivi subito, senza spendere tempo né Forza.');
    else {
      if (!basta) note.push('Non ti basta la Forza per arrivare fin là: riposa (R) o scegli una meta più vicina.');
      else if (diNotte(percorso.passi)) note.push('Arriverai di notte.');
      note.push('Per ora il viaggio si fa d\'un fiato: le soste lungo la strada arriveranno.');
    }
    note.push('Shift+clic su un altro luogo o punto: una tappa in più.');
    o.cronista.mostra({
      titolo: ultima.punto ? (tappe.length > 1 ? 'Viaggiare per queste tappe?' : 'Viaggiare fin là?') : `Viaggiare fino a ${ultima.nome}?`,
      righe,
      nota: note.join(' '),
      opzioni: [
        { testo: 'Parti', disponibile: basta, etichetta: '(Forza insufficiente)', scegli: () => parti() },
        ...(tappe.length > 1 ? [{ testo: 'Togli l\'ultima tappa', scegli: () => { tappe.pop(); proponi(tappe.pop(), true); } }] : []),
        { testo: 'Annulla', scegli: () => { o.cronista.chiudi(); } },
      ],
    });
  }

  /** Percorso attraverso le tappe; l'arrivo all'ultima dal lato da cui si viene. Senza via: il riquadro lo dice. */
  function calcola(pos) {
    const carta = o.carta(), opzioni = { cavallo: o.inSella(), forzaMax: Knight.forza.max };
    const ultima = tappe[tappe.length - 1];
    // Tappe di mezzo: rocche fuori dalla porta, gli altri al loro punto; l'ultima: prima fino al sito, poi l'arrivo vero.
    const punti = [pos, ...tappe.slice(0, -1).map((t) => (t.luogo ? o.arrivoLuogo(t.luogo) : { x: t.x, z: t.z })), { x: ultima.x, z: ultima.z }];
    if (ultima.luogo) punti[punti.length - 1] = o.arrivoLuogo(ultima.luogo);
    let p = cercaPercorsoTappe(carta, punti, opzioni), arrivo = punti[punti.length - 1];
    if (!p.rotto && !ultima.luogo) {
      const P = p.punti, prima = P.length > 2 ? P[P.length - 2] : punti[punti.length - 2];
      arrivo = arrivoA(ultima, Math.hypot(prima.x - ultima.x, prima.z - ultima.z) > 1 ? prima : punti[punti.length - 2], carta);
      punti[punti.length - 1] = arrivo;
      p = cercaPercorsoTappe(carta, punti, opzioni);
    } else if (ultima.luogo) arrivo = punti[punti.length - 1];
    if (p.rotto) {
      const dove = tappe[p.rotto - 1]?.nome ?? 'là';
      tappe = tappe.slice(0, p.rotto - 1);
      proposta = null;
      o.onCambio?.();
      o.cronista.mostra({ titolo: `Verso ${dove}`, testo: 'Non c\'è una via per terra fin là: l\'acqua sbarra il passo.',
        opzioni: [{ testo: 'Chiudi', scegli: () => o.cronista.chiudi() }] });
      return;
    }
    proposta = { meta: ultima, arrivo, percorso: p };
    o.onCambio?.();
  }

  async function parti() {
    if (!proposta) return;
    const v = { ...proposta, gratis: !o.inStoria() };
    o.cronista.chiudi();                 // onChiudi chiama annulla(): la proposta è già copiata
    tappe = []; proposta = null;
    o.onCambio?.();
    await o.onParti(v);
  }

  return {
    proponi,
    /** Il percorso proposto (punti in m del mondo) da disegnare, o null. */
    get percorso() { return proposta?.percorso.punti ?? null; },
    /** Le tappe scelte (per i segni sulla Carta). */
    get tappe() { return tappe; },
    /** Il riquadro è stato chiuso senza partire. */
    annulla: togli,
  };
}

/**
 * Paga il viaggio in Storia: il tempo (Passi, con le ore canoniche che scattano), la Forza e il vigore del cavallo; la
 * strada percorsa entra nella Conoscenza (percorsa, e intravisto attorno). Ritorna niente: il chiamante racconta.
 * @param {{ percorso: object }} v
 * @param {object|null} conoscenza   Conoscenza (js/news.js) se attiva
 * @param {{ percorso: number, intravisto: number }} raggi   m attorno alla strada percorsa
 */
export function pagaViaggio(v, conoscenza, raggi) {
  const p = v.percorso;
  Calendar.avanzaFrazione(p.passi);
  Knight.forza.cur = Math.max(0, Knight.forza.cur - p.forza);
  if (Knight.cavallo && p.vigore) Knight.cavallo.vigore = Math.max(0, Knight.cavallo.vigore - p.vigore);
  if (!conoscenza) return;
  // Lungo la strada, un punto ogni ~200 m: quello che si vede camminando (come nella Scena, di giorno).
  const P = p.punti;
  for (let s = 1; s < P.length; s++) {
    const a = P[s - 1], b = P[s], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 200));
    for (let t = 0; t <= n; t++) {
      const x = a.x + (b.x - a.x) * t / n, z = a.z + (b.z - a.z) * t / n;
      conoscenza.rivela(x, z, raggi.intravisto, 1);
      conoscenza.rivela(x, z, raggi.percorso, 2);
    }
  }
}
