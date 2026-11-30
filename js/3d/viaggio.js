// Knight Dawn — viaggio sulla Carta (G2), lato pagina: la meta scelta sulla Carta o sulla minimappa, il riquadro con
// il costo («Parti» / «Annulla») e il viaggio. Percorso e costi stanno in js/mondo/viaggio.js (senza DOM).
//
// Passo 1 [docs/GDD.md §3 «Scelta della meta»]: in Libera si arriva subito e gratis (prove); in Storia, finché non c'è
// il viaggio animato (passo 2), tempo e Forza si pagano d'un colpo e si parte solo con la Forza che basta.
// Legge i globali di js/ (Calendar, CALENDAR, Knight): la logica di gioco resta senza Three.js.

import { cercaPercorso, arrivoPressoSito } from '../mondo/viaggio.js';

const VICINO = 150;                   // m: una meta più vicina di così è «già qui»

const fmt = (x, d = 0) => x.toLocaleString('it-IT', { maximumFractionDigits: d, minimumFractionDigits: 0 });
/** Durata in ore di gioco, leggibile: «40 minuti», «circa 11 ore», «circa 2 giorni e 3 ore». */
export function durata(passi) {
  const ore = passi * CALENDAR.SECONDI_PER_PASSO / 3600;
  if (ore < 1) return `${Math.max(5, Math.round(ore * 12) * 5)} minuti`;
  if (ore < 24) return `circa ${fmt(Math.round(ore * 2) / 2, 1)} ore`;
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
  let proposta = null;                 // { meta, arrivo, percorso }
  const togli = () => { if (proposta) { proposta = null; o.onCambio?.(); } };

  function proponi(meta) {
    const pos = o.posizione();
    if (!pos) return;
    const carta = o.carta(), storia = o.inStoria(), sella = o.inSella();
    if (Math.hypot(meta.x - pos.x, meta.z - pos.z) < VICINO) { o.messaggio(`Sei già a ${meta.nome}.`, 2500); return; }
    // Punto d'arrivo: rocche, città e monasteri fuori dalla porta; gli altri siti fuori dall'ingombro, dal lato da cui si
    // arriva (penultimo punto del percorso fino al sito).
    let arrivo, percorso;
    const opzioni = { cavallo: sella, forzaMax: Knight.forza.max };
    if (meta.luogo) {
      arrivo = o.arrivoLuogo(meta.luogo);
      percorso = cercaPercorso(carta, pos, arrivo, opzioni);
    } else {
      const verso = cercaPercorso(carta, pos, meta, opzioni);
      if (verso) {
        const p = verso.punti, prima = p.length > 2 ? p[p.length - 2] : pos;
        arrivo = arrivoPressoSito(meta.sito, Math.hypot(prima.x - meta.x, prima.z - meta.z) > 1 ? prima : pos);
        percorso = cercaPercorso(carta, pos, arrivo, opzioni);
      }
    }
    if (!percorso) {
      o.cronista.mostra({ titolo: `Verso ${meta.nome}`, testo: 'Non c\'è una via per terra fin là: l\'acqua sbarra il passo.',
        opzioni: [{ testo: 'Chiudi', scegli: () => o.cronista.chiudi() }] });
      return;
    }
    proposta = { meta, arrivo, percorso };
    o.onCambio?.();
    const km = percorso.metri / 1000, kmStrada = percorso.metriStrada / 1000;
    const forza = Math.ceil(percorso.forza), basta = !storia || Knight.forza.cur >= forza;
    const righe = [
      `${fmt(km, km < 10 ? 1 : 0)} km${kmStrada >= 0.5 ? `, ${kmStrada >= km - 0.5 ? 'tutti' : fmt(kmStrada, kmStrada < 10 ? 1 : 0)} per strada` : ', fuori strada'}`
        + (percorso.salita >= 50 ? ` · ${fmt(Math.round(percorso.salita / 10) * 10)} m di salita` : ''),
      `${durata(percorso.passi)} ${sella ? 'a cavallo' : 'a piedi'}, arrivo ${arrivoAlle(percorso.passi)}`,
      `Forza −${forza} (ora ${Math.round(Knight.forza.cur)})${sella ? ` · vigore del cavallo −${Math.ceil(percorso.vigore)}` : ''}`,
    ];
    const note = [];
    if (!storia) note.push('Modalità Libera: arrivi subito, senza spendere tempo né Forza.');
    else {
      if (!basta) note.push('Non ti basta la Forza per arrivare fin là: riposa (R) o scegli una meta più vicina.');
      else if (diNotte(percorso.passi)) note.push('Arriverai di notte.');
      note.push('Per ora il viaggio si fa d\'un fiato: le soste lungo la strada arriveranno.');
    }
    o.cronista.mostra({
      titolo: `Viaggiare fino a ${meta.nome}?`,
      righe,
      nota: note.join(' '),
      opzioni: [
        { testo: 'Parti', disponibile: basta, etichetta: '(Forza insufficiente)', scegli: () => parti() },
        { testo: 'Annulla', scegli: () => { o.cronista.chiudi(); } },
      ],
    });
  }

  async function parti() {
    if (!proposta) return;
    const v = { ...proposta, gratis: !o.inStoria() };
    o.cronista.chiudi();                 // onChiudi della Carta del cronista chiama annulla(): la proposta va tenuta qui
    proposta = null;
    o.onCambio?.();
    await o.onParti(v);
  }

  return {
    proponi,
    /** Il percorso proposto (punti in m del mondo) da disegnare, o null. */
    get percorso() { return proposta?.percorso.punti ?? null; },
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
