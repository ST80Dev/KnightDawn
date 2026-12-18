// Knight Dawn — Web Worker del generatore del mondo (M6). Genera la Carta fuori dal filo della pagina, che
// intanto resta reattiva (schermata di caricamento), fa le verifiche e tiene una cache in IndexedDB.
//
// Messaggi in arrivo:  { id, seme, cache, regione, partita, versioneNata }   (cache: false = ignora e rigenera;
//                        regione: modalità reale; partita: identità della partita salvata, il suo mondo sta in «mondi»)
//                      { id, tieniMondi: [partite] }   (toglie dall'archivio «mondi» le partite che nessuno slot usa più)
//                      { id, leggiMondo: partita } / { id, scriviMondo: partita, record }   (file «col mondo»)
//                      { id, semi: [..] }             (verifica su più semi, senza cache: esito per regola)
//                      { id, tracciaTratti: ids, carta } (lavoratore figlio: tracciato fine di un gruppo di strade)
// Messaggi in uscita:  { id, tipo: 'avanzamento', testo, frazione }
//                      { id, tipo: 'carta', carta }   (carta.verifiche = { fiumi, panorami }; carta.daCache)
//                      { id, tipo: 'semi', esiti }    (esiti: [{ seme, ms, regole: [{nome, ok, testo}] }])
//                      { id, tipo: 'errore', messaggio }
//
// Cache: database «knightdawn», archivio «carte», chiave «VERSIONE_GENERATORE|seme». Restano le ultime
// CACHE_MASSIMO Carte usate (~47 MB l'una). La cache si rigenera dal seme; il mondo di una partita no: archivio «mondi»
// (partite sicure, passo 2, docs/ESPLORAZIONE_3D.md): chiave = identità della partita, { pacco (Carta in gzip, ~24 MB,
// con le casate di base in carta.casate),
// seme, regione, versione, creato }. Lo si legge prima di tutto, così un aggiornamento del generatore non cambia il mondo
// di una partita in corso; una partita di prima, senza mondo, adotta la Carta della cache della sua versione se c'è ancora.

import { generaCarta, VERSIONE_GENERATORE } from './carta.js';
import { verificaFiumi, verificaPanorami, verificaVarieta, verificaLuoghi, verificaAccessi } from './verifica.js';
import { aggiungiLuoghi } from './luoghi.js';
import { aggiungiStrade, precalcolaStrade, aggiungiTraghetti, trattiDaTracciare, tracciaTratti } from './strade.js';
import { grigliaMondo, fiumiFini, terrenoBase, verificaPonti, verificaStrade } from './scena.js';
import { aggiungiSiti, completaSiti, verificaSiti, luoghiLungoStrade, aggiungiNaturali, aggiungiPoderi } from './siti.js';
import { pianteVillaggi } from './villaggi.js';
import { caricaRegione, generaCartaReale, VERSIONE_REALE } from './reale.js';
import { aggiungiNomi } from './nomi.js';
import { impacchettaCarta, spacchettaCarta } from './generatore.js';
import { datiCasate } from './fazioni.js';

const CACHE_MASSIMO = 3;

// Barra di caricamento: le fasi della generazione, nell'ordine, con il nome mostrato e il peso. Il peso è il tempo
// misurato in Node (percento del totale, media dei semi 570549 e 12345, dicembre 2026: ~37–46 s); nel browser i tempi
// crescono ma le proporzioni restano simili. Cambiando il generatore basta aggiornare i pesi qui (la somma non conta).
const FASI = [
  ['carta', 'forma del continente', 1],
  ['fiumi', 'fiumi', 8],
  ['luoghi', 'rocche e borghi', 11],
  ['terreno', 'terreno', 6],
  ['siti', 'villaggi e luoghi', 3.5],
  ['strade', 'strade', 7],
  ['nomi', 'nomi e traghetti', 1.4],
  ['tracciato', 'tracciato delle strade', 53],
  ['villaggi', 'villaggi', 8],
  ['griglia', 'rilievo fine', 1.2],
  ['verifiche', 'verifiche', 0.3],
];

/** Avanzamento per fasi: fase(id) dice che la fase comincia e ritorna (f) => avanzamento dentro la fase (0…1). */
function avanzamentoAFasi(avanzamento) {
  const totale = FASI.reduce((s, f) => s + f[2], 0), inizio = {};
  let somma = 0, ultimo = 0;
  for (const [id, , peso] of FASI) { inizio[id] = somma / totale; somma += peso; }
  const peso = Object.fromEntries(FASI.map(([id, , p]) => [id, p / totale]));
  const nome = Object.fromEntries(FASI.map(([id, n]) => [id, n]));
  return (id) => {
    const manda = (f, forza) => {
      const t = performance.now();
      if (!forza && t - ultimo < 100) return;          // al più dieci messaggi al secondo
      ultimo = t;
      avanzamento(nome[id], inizio[id] + peso[id] * Math.min(1, Math.max(0, f)));
    };
    manda(0, true);
    return (f) => manda(f, false);
  };
}

function apriDB() {
  return new Promise((risolvi, rifiuta) => {
    const r = indexedDB.open('knightdawn', 2);
    r.onupgradeneeded = () => {
      for (const nome of ['carte', 'mondi']) if (!r.result.objectStoreNames.contains(nome)) r.result.createObjectStore(nome);
    };
    // Un'altra scheda con il gioco di prima (database alla versione 1) blocca l'aggiornamento: niente attesa, si va
    // avanti senza cache né mondi; le nostre connessioni si chiudono quando un'altra scheda chiede una versione nuova.
    r.onblocked = () => rifiuta(new Error('database bloccato da un\'altra scheda'));
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); risolvi(r.result); };
    r.onerror = () => rifiuta(r.error);
  });
}

function richiesta(r) {
  return new Promise((risolvi, rifiuta) => { r.onsuccess = () => risolvi(r.result); r.onerror = () => rifiuta(r.error); });
}

async function leggiCache(chiave) {
  try {
    const db = await apriDB();
    const voce = await richiesta(db.transaction('carte', 'readonly').objectStore('carte').get(chiave));
    if (voce) {                                        // segna l'uso (per tenere le più recenti)
      voce.usata = Date.now();
      db.transaction('carte', 'readwrite').objectStore('carte').put(voce, chiave);
    }
    return voce ? voce.carta : null;
  } catch {
    return null;                                       // finestre private, spazio pieno: si rigenera e basta
  }
}

async function scriviCache(chiave, carta) {
  try {
    const db = await apriDB();
    const archivio = db.transaction('carte', 'readwrite').objectStore('carte');
    await richiesta(archivio.put({ carta, usata: Date.now() }, chiave));
    const chiavi = await richiesta(db.transaction('carte', 'readonly').objectStore('carte').getAllKeys());
    if (chiavi.length > CACHE_MASSIMO) {
      const tx = db.transaction('carte', 'readwrite').objectStore('carte');
      const voci = await Promise.all(chiavi.map((k) => richiesta(tx.get(k)).then((v) => [k, v ? v.usata : 0])));
      voci.sort((a, b) => b[1] - a[1]);
      const via = db.transaction('carte', 'readwrite').objectStore('carte');
      for (const [k] of voci.slice(CACHE_MASSIMO)) via.delete(k);
    }
  } catch {
    // la cache è un'ottimizzazione: se non si può scrivere, pazienza
  }
}

/** Il mondo salvato di una partita ({ pacco, seme, regione, versione, creato }), o null. */
async function leggiMondo(partita) {
  try {
    const db = await apriDB();
    return (await richiesta(db.transaction('mondi', 'readonly').objectStore('mondi').get(partita))) ?? null;
  } catch {
    return null;
  }
}

/** Conserva il mondo di una partita; false se non si può (spazio del browser, finestra privata). */
async function scriviMondo(partita, carta, seme, regione, versione) {
  try {
    const pacco = await impacchettaCarta(carta);
    const db = await apriDB();
    await richiesta(db.transaction('mondi', 'readwrite').objectStore('mondi')
      .put({ pacco, seme, regione, versione, creato: Date.now() }, partita));
    return true;
  } catch (err) {
    console.warn('[mondi] il mondo della partita non si è potuto conservare:', err);
    return false;
  }
}

/** Toglie dall'archivio «mondi» le partite che non sono in `tenere`. → { tenuti, tolti } */
async function tieniMondi(tenere) {
  try {
    const db = await apriDB(), via = new Set(tenere);
    const chiavi = await richiesta(db.transaction('mondi', 'readonly').objectStore('mondi').getAllKeys());
    const tx = db.transaction('mondi', 'readwrite').objectStore('mondi');
    const tolti = chiavi.filter((k) => !via.has(k));
    for (const k of tolti) tx.delete(k);
    return { tenuti: chiavi.length - tolti.length, tolti: tolti.length };
  } catch {
    return { tenuti: 0, tolti: 0 };
  }
}

/** Buffer da trasferire (non copiare) alla pagina. */
function trasferibili(carta) {
  const b = [];
  for (const v of Object.values(carta)) if (ArrayBuffer.isView(v)) b.push(v.buffer);
  for (const f of carta.fiumi) b.push(f.buffer);
  if (carta.rilievoFine) b.push(carta.rilievoFine.h.buffer);   // modalità reale: rilievo vero a 62,5 m (6,9 MB)
  if (carta.griglia) b.push(carta.griglia.h.buffer, carta.griglia.acqua.buffer);   // griglia fine (G1): ~22 MB
  if (carta.acquaVicina) b.push(carta.acquaVicina.d.buffer, carta.acquaVicina.dolce.buffer);   // distanza dall'acqua (5,6 MB)
  for (const f of carta.stradeFini ?? []) if (f) b.push(f.x.buffer, f.z.buffer, f.h.buffer, f.tipo.buffer);
  return b;
}

/** Verifica automatica su più semi (passo 8): ogni regola (fiumi, punti panoramici, varietà) per seme. */
function verificaSemi(id, semi) {
  const esiti = [];
  semi.forEach((seme, k) => {
    self.postMessage({ id, tipo: 'avanzamento', testo: `seme ${seme} (${k + 1} di ${semi.length})`, frazione: k / semi.length });
    const t0 = performance.now();
    const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
    const f = verificaFiumi(carta), p = verificaPanorami(carta), v = verificaVarieta(carta), l = verificaLuoghi(carta);
    const s = verificaSiti(carta);
    esiti.push({ seme, ms: performance.now() - t0, regole: [
      { nome: 'fiumi', ok: f.ok, testo: f.ok ? 'fiumi in discesa, con foce' : f.errori[0] },
      { nome: 'panorami', ok: p.ok, testo: `punti panoramici: ${(p.copertura * 100).toFixed(1)} %` },
      ...v.regole,
      { nome: 'rocche', ok: l.ok, testo: l.testo },
      { nome: 'siti', ok: s.ok, testo: s.testo },
    ] });
  });
  self.postMessage({ id, tipo: 'semi', esiti });
}

// Prestazioni (docs/PRESTAZIONI.md, «Tracciato delle strade in parallelo»): il tracciato fine delle strade era più di metà
// della generazione (~30 s su ~54 in Node). La ricerca di un tratto non legge gli altri tratti: la si divide tra
// lavoratori figli (questo stesso file), ciascuno con una copia della Carta; innesti e indice restano qui, in ordine
// (precalcolaStrade con i risultati), quindi la Carta è identica a quella del calcolo in sequenza (verificato in Node,
// byte per byte). Quanti: i processori meno uno, al più FIGLI_MASSIMO; con uno solo, o senza Worker, si fa qui.
const FIGLI_MASSIMO = 4;
async function tracciatoInParallelo(carta, avanzamento) {
  const n = Math.min(FIGLI_MASSIMO, Math.max(1, (self.navigator?.hardwareConcurrency || 2) - 1));
  const ids = trattiDaTracciare(carta);
  if (n < 2 || ids.length < 2 * n || typeof Worker === 'undefined') { precalcolaStrade(carta, avanzamento); return; }
  const gruppi = Array.from({ length: n }, () => []);
  ids.forEach((id, k) => gruppi[k % n].push(id));     // alternati: tratti lunghi e corti si mescolano tra i gruppi
  const fatto = new Array(n).fill(0);
  const figli = [];
  try {
    const risultati = await Promise.all(gruppi.map((g, k) => new Promise((ok, no) => {
      const w = new Worker(new URL(import.meta.url), { type: 'module' });
      figli.push(w);
      w.onmessage = (m) => {
        const d = m.data;
        if (d.tipo === 'avanzamento') { fatto[k] = d.frazione; avanzamento?.(0.9 * fatto.reduce((a, b) => a + b, 0) / n); }
        else if (d.tipo === 'tracciati') ok(d.risultato);
        else if (d.tipo === 'errore') no(new Error(d.messaggio));
      };
      w.onerror = (err) => no(err instanceof Error ? err : new Error(err.message || 'lavoratore figlio'));
      w.postMessage({ tracciaTratti: g, carta });
    })));
    precalcolaStrade(carta, null, risultati);
  } catch (err) {
    console.warn('[tracciato in parallelo] si ripiega sul calcolo in sequenza:', err);
    precalcolaStrade(carta, avanzamento);
  } finally {
    for (const w of figli) w.terminate();
  }
  avanzamento?.(1);
}

self.onmessage = async (e) => {
  const { id, seme, cache = true, regione = null, partita = null, versioneNata = null } = e.data;
  const avanzamento = (testo, frazione) => self.postMessage({ id, tipo: 'avanzamento', testo, frazione });
  if (e.data.tracciaTratti) {                         // lavoratore figlio (tracciatoInParallelo)
    try {
      let ultimo = 0;
      const risultato = tracciaTratti(e.data.carta, e.data.tracciaTratti, (f) => {
        const t = performance.now();
        if (t - ultimo > 200) { ultimo = t; self.postMessage({ tipo: 'avanzamento', frazione: f }); }
      });
      self.postMessage({ tipo: 'tracciati', risultato });
    } catch (err) { self.postMessage({ tipo: 'errore', messaggio: String(err && err.stack || err) }); }
    return;
  }
  if (e.data.leggiMondo) {                            // file «col mondo»: il record così com'è (pacco compreso)
    self.postMessage({ id, tipo: 'mondo', record: await leggiMondo(e.data.leggiMondo) });
    return;
  }
  if (e.data.scriviMondo) {                           // file «col mondo» caricato: il suo mondo entra nell'archivio
    let ok = false;
    try {
      const db = await apriDB();
      await richiesta(db.transaction('mondi', 'readwrite').objectStore('mondi').put(e.data.record, e.data.scriviMondo));
      ok = true;
    } catch (err) { console.warn('[mondi] il mondo del file non si è potuto conservare:', err); }
    self.postMessage({ id, tipo: 'mondo', record: ok });
    return;
  }
  if (e.data.tieniMondi) {
    self.postMessage({ id, tipo: 'mondi', esito: await tieniMondi(e.data.tieniMondi) });
    return;
  }
  if (e.data.semi) {
    try { verificaSemi(id, e.data.semi); } catch (err) { self.postMessage({ id, tipo: 'errore', messaggio: String(err && err.stack || err) }); }
    return;
  }
  try {
    const versione = `${VERSIONE_GENERATORE}${regione ? `|${regione}-${VERSIONE_REALE}` : ''}`;   // come firmaMondo
    const chiave = `${versione}|${seme >>> 0}`;
    // Il mondo della partita: prima l'archivio «mondi»; poi, per una partita di prima, la cache della sua versione.
    const mondo = partita ? await leggiMondo(partita) : null;
    let carta = null, versioneCarta = versione, daConservare = !!partita;
    if (mondo && mondo.seme === seme >>> 0 && (mondo.regione ?? null) === regione) {
      try { carta = await spacchettaCarta(mondo.pacco); versioneCarta = mondo.versione; daConservare = false; }
      catch (err) { console.warn('[mondi] mondo salvato illeggibile, si rigenera:', err); }
    }
    if (!carta && partita && versioneNata && versioneNata !== versione) {
      carta = await leggiCache(`${versioneNata}|${seme >>> 0}`);
      if (carta) versioneCarta = versioneNata;
    }
    if (!carta && cache) carta = await leggiCache(chiave);
    if (carta) {
      carta.daCache = true;
    } else {
      const fase = avanzamentoAFasi(avanzamento);    // pesi nella tabella FASI, in cima al file
      const inCarta = fase('carta');
      carta = regione ? generaCartaReale(await caricaRegione(regione), seme, { avanzamento: (t, f) => inCarta(f) })
        : generaCarta(seme, { avanzamento: (t, f) => inCarta(f) });
      // Fiumi sul rilievo fine (piano «Mondo generato in anticipo», passo G2): prima di luoghi e strade.
      fiumiFini(carta, fase('fiumi'));
      fase('luoghi');
      aggiungiLuoghi(carta);
      fase('terreno');
      terrenoBase(carta);               // terreno senza strade: lo leggono il precalcolo delle strade e la griglia
      fase('siti');
      aggiungiSiti(carta);
      fase('strade');
      aggiungiStrade(carta);
      fase('nomi');
      completaSiti(carta);
      aggiungiNomi(carta);             // nomi dei luoghi (mondo inventato; nel reale ci sono già)
      aggiungiTraghetti(carta);        // tratte via acqua fra approdi dello stesso lago (richiesta dell'utente)
      // Tracciato fine di tutte le strade (passo G6), prima della griglia (che ne contiene i ripiani).
      await tracciatoInParallelo(carta, fase('tracciato'));
      luoghiLungoStrade(carta);        // casali, fienili, cappelle, fonti, osterie accanto alle strade fini
      aggiungiNaturali(carta);    // luoghi naturali fuori dalle strade (MISSIONI)
      aggiungiPoderi(carta);         // case sparse salvate con il mondo (poderi)
      pianteVillaggi(carta, fase('villaggi'));   // vie, piazza e case dei villaggi, coi loro terrazzi (dopo le strade, prima della griglia)
      // Griglia del rilievo fine su tutta la mappa (piano «Mondo generato in anticipo», passo G1).
      carta.griglia = grigliaMondo(carta, fase('griglia'));
      carta.statistiche.msTerrenoBase = carta.terrenoBase.ms;   // prima di liberarlo: serve al conto delle fasi
      carta.terrenoBase = null;         // servito a strade e griglia: 25 MB che non vanno né in cache né alla pagina
      fase('verifiche');
      const t0 = performance.now();
      carta.verifiche = { fiumi: verificaFiumi(carta), panorami: verificaPanorami(carta), varieta: verificaVarieta(carta),
        luoghi: verificaLuoghi(carta), siti: verificaSiti(carta), accessi: verificaAccessi(carta), ponti: verificaPonti(carta), strade: verificaStrade(carta) };
      carta.statistiche.msVerifiche = performance.now() - t0;
      carta.daCache = false;
      await scriviCache(chiave, carta);                // prima di trasferire i buffer (la put li copia)
    }
    carta.versioneMondo = versioneCarta;               // con quale generatore è nato il mondo che si gioca
    if (daConservare) {
      avanzamento('conservo il mondo della partita', 0.99);
      // Le casate di base (G3) nascono col mondo e restano sue: un ritocco a fazioni.js non le ridistribuisce.
      if (!carta.casate) carta.casate = datiCasate(carta);
      carta.mondoConservato = await scriviMondo(partita, carta, seme >>> 0, regione, versioneCarta);   // prima del trasferimento
    } else carta.mondoConservato = !!partita;
    avanzamento('pronto', 1);
    self.postMessage({ id, tipo: 'carta', carta }, trasferibili(carta));
  } catch (err) {
    self.postMessage({ id, tipo: 'errore', messaggio: String(err && err.stack || err) });
  }
};
