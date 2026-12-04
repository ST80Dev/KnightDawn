// Knight Dawn — generazione della Carta dalla pagina (M6): la chiede al Web Worker (lavoratore.js), che
// lavora fuori dal filo della pagina e tiene una cache in IndexedDB. Se il Worker non parte (browser senza
// Worker in moduli ES), genera qui, dopo aver lasciato disegnare la schermata di caricamento.

import { generaCarta, VERSIONE_GENERATORE } from './carta.js';
import { verificaFiumi, verificaPanorami, verificaVarieta, verificaLuoghi, verificaAccessi } from './verifica.js';
import { aggiungiLuoghi } from './luoghi.js';
import { aggiungiStrade, precalcolaStrade, aggiungiTraghetti } from './strade.js';
import { grigliaMondo, fiumiFini, terrenoBase } from './scena.js';
import { aggiungiSiti, completaSiti, verificaSiti } from './siti.js';
import { pianteVillaggi } from './villaggi.js';
import { caricaRegione, generaCartaReale, VERSIONE_REALE } from './reale.js';
import { aggiungiNomi } from './nomi.js';

let lavoratore = null;
let senzaWorker = false;
let prossimoId = 1;
const attese = new Map();               // id → { risolvi, rifiuta, avanzamento }

function avviaLavoratore() {
  if (lavoratore || senzaWorker) return lavoratore;
  try {
    lavoratore = new Worker(new URL('./lavoratore.js', import.meta.url), { type: 'module' });
    lavoratore.onmessage = (e) => {
      const m = e.data, a = attese.get(m.id);
      if (!a) return;
      if (m.tipo === 'avanzamento') a.avanzamento?.(m.testo, m.frazione);
      else if (m.tipo === 'carta') { attese.delete(m.id); a.risolvi(m.carta); }
      else if (m.tipo === 'semi') { attese.delete(m.id); a.risolvi(m.esiti); }
      else { attese.delete(m.id); a.rifiuta(new Error(m.messaggio)); }
    };
    lavoratore.onerror = (e) => {                     // il Worker non è partito: si genera nella pagina
      console.warn('[generatore] Web Worker non disponibile, genero nella pagina:', e.message);
      e.preventDefault?.();
      senzaWorker = true;
      lavoratore = null;
      for (const [id, a] of attese) { attese.delete(id); generaQui(a.seme, a.avanzamento, a.regione).then(a.risolvi, a.rifiuta); }
    };
  } catch (err) {
    console.warn('[generatore] Web Worker non disponibile:', err);
    senzaWorker = true;
    lavoratore = null;
  }
  return lavoratore;
}

async function generaQui(seme, avanzamento, regione = null) {
  avanzamento?.('Generazione del mondo', 0);
  await new Promise((r) => setTimeout(r, 30));      // lascia disegnare la schermata
  const carta = fiumiFini(regione ? generaCartaReale(await caricaRegione(regione), seme, { avanzamento })
    : generaCarta(seme, { avanzamento }));
  aggiungiLuoghi(carta);
  terrenoBase(carta);
  aggiungiNomi(completaSiti(aggiungiStrade(aggiungiSiti(carta))));
  aggiungiTraghetti(carta);                         // tratte via acqua fra approdi dello stesso lago
  precalcolaStrade(carta);                          // tracciato fine di tutte le strade (G6), come nel Worker
  pianteVillaggi(carta);                            // vie, piazza e case dei villaggi coi terrazzi, come nel Worker
  carta.griglia = grigliaMondo(carta);              // griglia fine (G1), come nel Worker
  carta.statistiche.msTerrenoBase = carta.terrenoBase.ms;   // prima di liberarlo: serve al conto delle fasi
  carta.terrenoBase = null;                         // servito a strade e griglia: 25 MB da liberare
  carta.verifiche = { fiumi: verificaFiumi(carta), panorami: verificaPanorami(carta), varieta: verificaVarieta(carta),
    luoghi: verificaLuoghi(carta), siti: verificaSiti(carta), accessi: verificaAccessi(carta) };
  carta.daCache = false;
  return carta;
}

/**
 * Carta per un seme, con le verifiche.
 * @param {number} seme
 * @param {{ avanzamento?: (testo:string, frazione:number) => void, cache?: boolean, regione?: string }} opzioni
 *   regione: modalità reale (js/mondo/reale.js, REGIONI): il rilievo vero della regione al posto di quello generato
 * @returns {Promise<object>}
 */
export function generaCartaAsincrona(seme, opzioni = {}) {
  const w = avviaLavoratore();
  const regione = opzioni.regione ?? null;
  if (!w) return generaQui(seme, opzioni.avanzamento, regione);
  return new Promise((risolvi, rifiuta) => {
    const id = prossimoId++;
    attese.set(id, { risolvi, rifiuta, avanzamento: opzioni.avanzamento, seme, regione });
    w.postMessage({ id, seme, cache: opzioni.cache !== false, regione });
  });
}

/**
 * Verifica automatica su più semi (passo 8), nel Worker: per ogni seme l'esito di ogni regola.
 * @param {number[]} semi
 * @param {(testo:string, frazione:number) => void} [avanzamento]
 * @returns {Promise<{seme:number, ms:number, regole:{nome:string, ok:boolean, testo:string}[]}[]>}
 */
export function verificaSemi(semi, avanzamento) {
  const w = avviaLavoratore();
  if (!w) return Promise.reject(new Error('serve il Web Worker'));
  return new Promise((risolvi, rifiuta) => {
    const id = prossimoId++;
    attese.set(id, { risolvi, rifiuta, avanzamento });
    w.postMessage({ id, semi });
  });
}

// Partite sicure, passo 1 (4/12/2026): il salvataggio scrive con quale generatore è nato il suo mondo e dove stanno i luoghi
// a cui può riferirsi (gli id sono posizioni negli elenchi della Carta e slittano quando il generatore cambia: misura in
// docs/ESPLORAZIONE_3D.md, «Partite sicure»). Luoghi (rocche, borghi, monasteri): [id, tipo, x, z, nome, classe];
// siti tranne le capanne: [id, tipo, x, z].
const _firme = new WeakMap();
/**
 * Firma del mondo di una Carta, per il salvataggio: versione del generatore e posizione dei luoghi (m, arrotondati).
 * @param {object} carta
 * @param {string|null} regione  modalità reale: nome della regione (entra nella versione), null per il mondo generato
 * @returns {{ versione: string, seme: number, luoghi: Array, siti: Array }}
 */
export function firmaMondo(carta, regione = null) {
  let f = _firme.get(carta);
  if (!f || f.regione !== regione) {
    f = { regione, firma: {
      versione: regione ? `${VERSIONE_GENERATORE}|${regione}-${VERSIONE_REALE}` : VERSIONE_GENERATORE,
      seme: carta.seme >>> 0,
      luoghi: (carta.luoghi ?? []).map((l) => [l.id, l.tipo, Math.round(l.x), Math.round(l.z), l.nome ?? null, l.classe ?? null]),
      siti: (carta.siti ?? []).filter((s) => s.tipo !== 'capanna').map((s) => [s.id, s.tipo, Math.round(s.x), Math.round(s.z)]),
    } };
    _firme.set(carta, f);
  }
  return f.firma;
}
