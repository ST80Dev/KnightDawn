// Knight Dawn — viaggio sulla Carta (G2), lato pagina: la meta scelta sulla Carta o sulla minimappa, il riquadro con
// il costo («Parti» / «Annulla») e il viaggio. Percorso e costi stanno in js/mondo/viaggio.js (senza DOM).
//
// Passo 1 [docs/GDD.md §3 «Scelta della meta»]: in Libera si arriva subito e gratis (prove). Passo 2: in Storia il
// viaggio si vede sulla Carta (creaCammino): il segnalino avanza, le ore e la Forza scorrono, la sera e la stanchezza
// fermano il cammino con una scelta, «Fermati qui» porta nella Scena in quel punto.
// Legge i globali di js/ (Calendar, CALENDAR, Knight): la logica di gioco resta senza Three.js.

import { cercaPercorsoTappe, arrivoPressoSito, puntoAlProgresso, nomeCapo } from '../mondo/viaggio.js';

const NOMI_NAVI = { traghetto: 'Traghetto', mare: 'Nave', barcaiolo: 'Barcaiolo' };

const VICINO = 150;                   // m: una meta più vicina di così è «già qui»
// Due vie a scelta (richiesta dell'utente, 12/12/2026; js/mondo/viaggio.js, VIE): «per le strade» e «per i campi»,
// disegnate insieme; si sceglie con un clic e resta scelta quella dell'ultima volta (localStorage). Se le due vie quasi
// coincidono (in media a meno di SIMILI.metri m l'una dall'altra e tempi entro SIMILI.tempo) se ne mostra una sola.
const VIE_NOMI = { strade: 'Per le strade', campi: 'Per i campi' };
const SIMILI = { metri: 80, tempo: 0.06 };
let _via = 'strade';
try { const v = localStorage.getItem('kd.viaViaggio'); if (v === 'strade' || v === 'campi') _via = v; } catch { /* predefinita */ }
/** Distanza media dei punti di `a` (uno ogni ~100 m) dalla linea `b`. */
function scostamento(a, b) {
  let s = 0, n = 0;
  const dSeg = (x, z, p, q) => { const dx = q.x - p.x, dz = q.z - p.z, l = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / l)); return Math.hypot(p.x + dx * u - x, p.z + dz * u - z); };
  for (let i = 1; i < a.length; i++) {
    const L = Math.hypot(a[i].x - a[i - 1].x, a[i].z - a[i - 1].z), k = Math.max(1, Math.ceil(L / 100));
    for (let t = 1; t <= k; t++) {
      const x = a[i - 1].x + (a[i].x - a[i - 1].x) * t / k, z = a[i - 1].z + (a[i].z - a[i - 1].z) * t / k;
      let d = Infinity;
      for (let j = 1; j < b.length; j++) d = Math.min(d, dSeg(x, z, b[j - 1], b[j]));
      s += d; n++;
    }
  }
  return n ? s / n : 0;
}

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
    if (tappe.length === 1 && Math.hypot(meta.x - pos.x, meta.z - pos.z) < VICINO) {
      tappe = []; o.messaggio(meta.punto ? 'Sei già lì.' : `Sei già a ${meta.nome}.`, 2500); return;
    }
    calcola(pos);
    if (!proposta) return;
    mostraRiquadro();
  }

  /** Il riquadro della proposta: le due vie (una sola se coincidono), i dettagli di quella scelta, Parti / Annulla. */
  function mostraRiquadro() {
    const ultima = tappe[tappe.length - 1];
    const { vie, simili } = proposta, scelta = proposta.scelta, percorso = vie[scelta], storia = o.inStoria(), sella = o.inSella();
    // In barca contano i km della tratta (la rotta disegnata segue le celle e viene un po' più lunga).
    const kmNave = percorso.navi.reduce((t, n) => t + n.t.km, 0), km = (percorso.metri - (percorso.metriNave ?? 0)) / 1000, kmStrada = percorso.metriStrada / 1000;
    const forza = Math.ceil(percorso.forza), basta = !storia || Knight.forza.cur >= forza;
    const notti = Math.floor((Calendar.indiceNelGiorno() + Calendar.frazione + percorso.passi) / CALENDAR.PASSI_PER_GIORNO);
    const righe = [];
    if (tappe.length > 1) righe.push(`Tappe: ${tappe.map((t, i) => (t.punto ? `punto ${i + 1}` : t.nome)).join(' → ')}`);
    righe.push(
      (km >= 0.1 || !kmNave ? `${fmt(km, km < 10 ? 1 : 0)} km${kmNave > 0 ? ' a terra' : ''}`
        + `${kmStrada >= 0.5 ? `, ${kmStrada >= km - 0.5 ? 'tutti' : fmt(kmStrada, kmStrada < 10 ? 1 : 0)} per strada` : ', fuori strada'}` : '')
        + (kmNave > 0 ? `${km >= 0.1 ? ', ' : ''}${fmt(kmNave, kmNave < 10 ? 1 : 0)} km in barca` : '')
        + (percorso.salita >= 50 ? ` · ${fmt(Math.round(percorso.salita / 10) * 10)} m di salita` : ''),
      `${durata(percorso.passi)} ${sella ? 'a cavallo' : 'a piedi'}${percorso.navi.length ? ' e in barca' : ''}, arrivo ${arrivoAlle(percorso.passi)}`,
      ...percorso.navi.map((n) => `${NOMI_NAVI[n.t.tipo]} per ${nomeCapo(o.carta(), n.a) ?? 'l\'altra riva'}: ${fmt(n.t.km, n.t.km < 10 ? 1 : 0)} km, `
        + `${durata(n.tariffa.passi)} con l'attesa, ${n.tariffa.lavoro ? 'senza soldi: si paga lavorando' : `${n.tariffa.oro} oro`}`),
      `Forza −${forza} (ora ${Math.round(Knight.forza.cur)})${sella ? ` · vigore del cavallo −${Math.ceil(percorso.vigore)}` : ''}`,
    );
    const note = [];
    if (simili) note.push('La via più comoda è la strada.');
    if (proposta.senzaStrade) note.push(proposta.giroStrade
      ? `Per le strade si farebbero ${fmt(proposta.giroStrade / 1000, 0)} km: troppo giro per la distanza, si va per i campi.`
      : 'Non ci sono strade qui attorno: si va per i campi.');
    if (!storia) note.push('Modalità Libera: arrivi subito, senza spendere tempo né Forza.');
    if (percorso.navi.some((n) => n.t.tipo === 'barcaiolo')) note.push('Il barcaiolo porta solo di giorno.');
    else {
      if (!basta) note.push('Non ti basta la Forza per arrivare d\'un fiato: dovrai fermarti a riposare lungo la strada.');
      if (notti > 0) note.push(`Ti coglierà la sera: ${notti === 1 ? 'una notte' : `${notti} notti`} da passare per strada, se non cammini al buio.`);
      else if (diNotte(percorso.passi)) note.push('Arriverai di notte.');
    }
    note.push('Invio: parti. Shift+clic su un altro luogo o punto: una tappa in più.');
    const breve = (p) => `${durata(p.passi)}, ${fmt(p.metri / 1000, p.metri < 10000 ? 1 : 0)} km, Forza −${Math.ceil(p.forza)}`;
    const scelteVia = simili ? [] : proposta.senzaStrade ? [
      proposta.giroStrade
        ? { testo: `○ ${VIE_NOMI.strade}: troppo lunga (${fmt(proposta.giroStrade / 1000, 0)} km)`, disponibile: false, etichetta: 'la strada c\'è, ma gira troppo', scegli: () => {} }
        : { testo: `○ ${VIE_NOMI.strade}: nessuna strada utile`, disponibile: false, etichetta: 'nessuna strada qui attorno', scegli: () => {} },
      { testo: `● ${VIE_NOMI.campi}: ${breve(vie.campi)}`, scegli: () => {} },
    ] : ['strade', 'campi'].map((m) => ({
      testo: `${m === scelta ? '● ' : '○ '}${VIE_NOMI[m]}: ${breve(vie[m])}`,
      scegli: () => { if (proposta && proposta.scelta !== m) { proposta.scelta = _via = m; try { localStorage.setItem('kd.viaViaggio', m); } catch { /* resta per la sessione */ } o.onCambio?.(); mostraRiquadro(); } },
    }));
    o.cronista.mostra({
      titolo: ultima.punto ? (tappe.length > 1 ? 'Viaggiare per queste tappe?' : 'Viaggiare fin là?') : `Viaggiare fino a ${ultima.nome}?`,
      righe,
      nota: note.join(' '),
      // Prima le due vie (un clic sceglie e basta), poi il pulsante «Parti» pieno (Invio), poi il resto.
      opzioni: [
        ...scelteVia,
        { testo: simili ? 'Parti' : `Parti ${VIE_NOMI[scelta].toLowerCase()}`, primaria: true, scegli: () => parti() },
        ...(tappe.length > 1 ? [{ testo: 'Togli l\'ultima tappa', scegli: () => { tappe.pop(); proponi(tappe.pop(), true); } }] : []),
        { testo: 'Annulla', scegli: () => { o.cronista.chiudi(); } },
      ],
    });
  }

  /** Percorso attraverso le tappe; l'arrivo all'ultima dal lato da cui si viene. Senza via: il riquadro lo dice. */
  function calcola(pos) {
    const carta = o.carta(), base = { cavallo: o.inSella(), forzaMax: Knight.forza.max, oro: o.inStoria() ? Knight.oro : Infinity };
    const ultima = tappe[tappe.length - 1];
    // Tappe di mezzo: rocche fuori dalla porta, gli altri al loro punto; l'ultima: prima fino al sito, poi l'arrivo vero
    // (dal lato da cui arriva la via per le strade).
    const punti = [pos, ...tappe.slice(0, -1).map((t) => (t.luogo ? o.arrivoLuogo(t.luogo) : { x: t.x, z: t.z })), { x: ultima.x, z: ultima.z }];
    if (ultima.luogo) punti[punti.length - 1] = o.arrivoLuogo(ultima.luogo);
    const opzS = { ...base, modo: 'strade' }, opzC = { ...base, modo: 'campi' };
    // Senza una via per le strade (nessuna strada attorno a partenza o meta) resta solo quella per i campi.
    let p = cercaPercorsoTappe(carta, punti, opzS), arrivo = punti[punti.length - 1];
    const senzaStrade = !!p.rotto, opzP = senzaStrade ? opzC : opzS, giroStrade = p.perche === 'giro' ? p.metri : 0;
    if (senzaStrade) p = cercaPercorsoTappe(carta, punti, opzC);
    if (!p.rotto && !ultima.luogo) {
      const P = p.punti, prima = P.length > 2 ? P[P.length - 2] : punti[punti.length - 2];
      arrivo = arrivoA(ultima, Math.hypot(prima.x - ultima.x, prima.z - ultima.z) > 1 ? prima : punti[punti.length - 2], carta);
      punti[punti.length - 1] = arrivo;
      p = cercaPercorsoTappe(carta, punti, opzP);
    } else if (ultima.luogo) arrivo = punti[punti.length - 1];
    if (p.rotto) {
      const dove = tappe[p.rotto - 1]?.nome ?? 'là';
      tappe = tappe.slice(0, p.rotto - 1);
      proposta = null;
      o.onCambio?.();
      o.cronista.mostra({ titolo: `Verso ${dove}`, testo: 'Non c\'è una via praticabile fin là: l\'acqua o le pareti sbarrano il passo.',
        opzioni: [{ testo: 'Chiudi', scegli: () => o.cronista.chiudi() }] });
      return;
    }
    if (senzaStrade) {
      proposta = { meta: ultima, arrivo, vie: { strade: null, campi: p }, scelta: 'campi', simili: false, senzaStrade: true, giroStrade };
      o.onCambio?.();
      return;
    }
    let c = cercaPercorsoTappe(carta, punti, opzC);
    if (c.rotto) c = p;
    // Una sola via anche quando per i campi non si risparmia né tempo né Forza: una «scorciatoia» peggiore non si propone.
    const simili = c === p || (c.passi >= p.passi && c.forza >= p.forza)
      || (Math.abs(c.passi - p.passi) <= SIMILI.tempo * Math.max(p.passi, c.passi)
        && scostamento(c.punti, p.punti) < SIMILI.metri && scostamento(p.punti, c.punti) < SIMILI.metri);
    proposta = { meta: ultima, arrivo, vie: { strade: p, campi: c }, scelta: simili ? 'strade' : _via, simili };
    o.onCambio?.();
  }

  async function parti() {
    if (!proposta) return;
    const v = { meta: proposta.meta, arrivo: proposta.arrivo, percorso: proposta.vie[proposta.scelta], via: proposta.scelta, gratis: !o.inStoria() };
    o.cronista.chiudi();                 // onChiudi chiama annulla(): la proposta è già copiata
    tappe = []; proposta = null;
    o.onCambio?.();
    await o.onParti(v);
  }

  return {
    proponi,
    /** Il percorso proposto (punti in m del mondo) da disegnare, o null. */
    get percorso() { return proposta?.vie[proposta.scelta].punti ?? null; },
    /** L'altra via (da disegnare più leggera), o null se ce n'è una sola. */
    get percorsoAlt() { return proposta && !proposta.simili ? proposta.vie[proposta.scelta === 'strade' ? 'campi' : 'strade']?.punti ?? null : null; },
    /** Le tappe scelte (per i segni sulla Carta). */
    get tappe() { return tappe; },
    /** Il riquadro è stato chiuso senza partire. */
    annulla: togli,
  };
}

// ─── Il cammino sulla Carta (passo 2) ───────────────────────────────────────────────────────────────────────────
// Velocità: secondi reali per Passo (un'ora canonica, 3 ore di gioco) [docs/GDD.md §3 «Velocità di gioco»: preset
// 60/30/15/7,5/3, predefinito 15]. Il tempo e la Forza scorrono con la strada fatta (metri equivalenti, come la Scena).
export const CAMMINO = {
  secondiPerPasso: [60, 30, 15, 7.5, 3],
  velocita: 2,                // indice predefinito: 15 s per Passo
  forzaSosta: 15,             // sotto questa Forza il cammino si ferma e chiede
  rivelaOgni: 300,            // m: la strada percorsa entra nella Conoscenza a questi passi (raggio percorso 250 m)
};

/**
 * Il cammino in corso: il segnalino sulla Carta avanza lungo il percorso; ogni fotogramma `aggiorna(dt)`.
 * @param {{
 *   carta: () => object,                                  // Carta della partita (nomi dei capi delle tratte)
 *   cronista: { mostra: Function, chiudi: Function },     // riquadro delle scelte (a lato della Carta)
 *   inSella: () => boolean,
 *   conoscenza: () => (object|null),                      // Conoscenza (js/news.js) se attiva
 *   raggi: () => ({ percorso: number, intravisto: number }),   // m attorno alla strada (di notte meno)
 *   accampa: (pos) => Promise<void>,                      // notte all'aperto fino a Prima (main.js: sonno, pasti, racconto)
 *   onAvanza?: () => void,                                // ridisegnare la Carta
 *   passo?: (p: {x,z,strada}) => (Promise<'annulla'|'fermo'|void>|null),   // a ogni ora canonica in cammino (eventi)
 *   onAnnulla?: () => void,                               // cammino finito senza Scena d'arrivo
 *   vista?: (p: {x,z}) => void,                           // vista dalle alture (passo 5), ogni km di cammino
 *   onFine: (esito: { tipo: 'arrivo' | 'fermo', v: object, pos: {x,z,direzione} }) => Promise<void>,
 * }} o
 */
export function creaCammino(o) {
  let v = null;                       // { meta, arrivo, percorso, c, pausa, attesa, notteOk, stancoOk, rivelato }
  let vel = CAMMINO.velocita;
  try { const n = Number(localStorage.getItem('kd.velocitaViaggio')); if (Number.isInteger(n) && n >= 0 && n < CAMMINO.secondiPerPasso.length) vel = n; } catch { /* predefinita */ }
  const hud = document.createElement('div');
  hud.className = 'viaggio-hud';
  hud.hidden = true;
  hud.innerHTML = `<div class="riga"></div><div class="comandi">
    <button type="button" class="pausa" title="Spazio">Pausa</button>
    <button type="button" class="lento" title="−">−</button><span class="vel"></span><button type="button" class="veloce" title="+">+</button>
    <button type="button" class="ferma" title="Invio">Fermati qui</button></div>`;
  document.body.appendChild(hud);
  const elRiga = hud.querySelector('.riga'), elVel = hud.querySelector('.vel'), btnPausa = hud.querySelector('.pausa');
  hud.querySelector('.pausa').addEventListener('click', () => pausa());
  hud.querySelector('.lento').addEventListener('click', () => velocita(-1));
  hud.querySelector('.veloce').addEventListener('click', () => velocita(1));
  hud.querySelector('.ferma').addEventListener('click', () => fermati());

  const tot = () => v.percorso.equivalenti;
  const pos = () => puntoAlProgresso(v.percorso.punti, v.c);
  function scrivi() {
    if (!v) return;
    const p = pos(), km = (x) => fmt(x / 1000, x < 10000 ? 1 : 0);
    const inBarca = v.naveCorrente && v.percorso.punti[p.k]?.nave === v.naveCorrente;
    elRiga.textContent = `${v.meta.punto ? 'In viaggio' : `Verso ${v.meta.nome}`}${inBarca ? ' · in barca' : ''} · ${km(p.m)} di ${km(v.percorso.metri)} km`
      + ` · ${Calendar.oraCanonica()} · Forza ${Math.round(Knight.forza.cur)}`
      + (o.inSella() && Knight.cavallo ? ` · vigore ${Math.round(Knight.cavallo.vigore)}` : '')
      + (v.pausa ? ' · in pausa' : '');
    elVel.textContent = `un'ora canonica ogni ${fmt(CAMMINO.secondiPerPasso[vel], 1)} s`;
    btnPausa.textContent = v.pausa ? 'Riprendi' : 'Pausa';
  }
  function velocita(d) {
    vel = Math.min(CAMMINO.secondiPerPasso.length - 1, Math.max(0, vel + d));
    try { localStorage.setItem('kd.velocitaViaggio', String(vel)); } catch { /* pazienza */ }
    scrivi();
  }
  function pausa(si = !v?.pausa) { if (!v) return; v.pausa = si; scrivi(); }

  function avvia(viaggio) {
    v = { ...viaggio, c: 0, pausa: false, attesa: false, notteOk: Calendar.eNotte(), stancoOk: false, rivelato: -Infinity };
    hud.hidden = false;
    rivela(true);
    scrivi();
    o.onAvanza?.();
  }
  /** La strada fatta entra nella Conoscenza (ogni CAMMINO.rivelaOgni m), con i raggi del momento (di notte meno). */
  function rivela(subito = false) {
    const k = o.conoscenza();
    if (!k) return;
    const p = pos();
    if (!subito && p.m - v.rivelato < CAMMINO.rivelaOgni) return;
    v.rivelato = p.m;
    if (!(p.m - (v.vistaM ?? -Infinity) < 1000)) { v.vistaM = p.m; o.vista?.(p); }   // passo 5: vista dalle alture ogni km
    const r = o.raggi();
    k.rivela(p.x, p.z, r.intravisto, 1);
    k.rivela(p.x, p.z, r.percorso, 2);
  }

  /** Ogni fotogramma (dt in s reali). */
  function aggiorna(dt) {
    if (!v || v.pausa || v.attesa || !(dt > 0)) return;
    const sella = o.inSella();
    // Il tratto in corso: in barca (passo 4) il tempo è quello della tratta e niente Forza; all'imbarco si paga.
    const p0 = pos(), seg = v.percorso.punti[puntoAlProgresso(v.percorso.punti, v.c + 0.01).k], nave = seg?.nave ?? null;
    if (nave && v.naveCorrente !== nave) { imbarca(nave); return; }
    const metriPerPasso = nave ? VIAGGIO.METRI_PER_PASSO : sella ? VIAGGIO.METRI_PER_PASSO_CAVALLO : VIAGGIO.METRI_PER_PASSO;
    // Si avanza al più fino alla fine del tratto (il prossimo può essere in barca, con il suo ritmo).
    const fineTratto = seg && seg.c > v.c ? seg.c : tot();
    const dc = Math.min(fineTratto - v.c + 1e-6, tot() - v.c, Math.min(dt, 0.25) / CAMMINO.secondiPerPasso[vel] * metriPerPasso);
    const eraNotte = Calendar.eNotte(), passo0 = Calendar.passiTotali;
    v.c += dc;
    Calendar.avanzaFrazione(dc / metriPerPasso);
    if (!nave) {
      Knight.forza.cur = Math.max(0, Knight.forza.cur - dc * (sella ? 0.7 : 1) * Knight.forza.max / VIAGGIO.METRI_PER_FORZA_PIENA);
      if (sella && Knight.cavallo) Knight.cavallo.vigore = Math.max(0, Knight.cavallo.vigore - (pos().m - p0.m) / VIAGGIO.METRI_PER_VIGORE.passo);
    }
    rivela();
    scrivi();
    o.onAvanza?.();
    if (v.c >= tot() - 1e-6) { fine('arrivo'); return; }
    // A ogni ora canonica scoccata in cammino (passo 3): incarichi ed eventi di viaggio. Il Calendar è già avanzato.
    if (Calendar.passiTotali > passo0 && o.passo && !nave) {
      const p = pos(), r = o.passo({ x: p.x, z: p.z, strada: !!v.percorso.punti[p.k]?.strada });
      if (r && typeof r.then === 'function') {
        v.attesa = true;
        scrivi();
        const questo = v;
        r.then((esito) => {
          if (v !== questo) return;
          v.attesa = false;
          if (esito === 'annulla') annulla();
          else if (esito === 'fermo') fine('fermo');
          else scrivi();
        }, (err) => { console.error('[viaggio]', err); if (v === questo) { v.attesa = false; scrivi(); } });
        return;
      }
    }
    if (eraNotte && !Calendar.eNotte()) v.notteOk = false;          // a Prima la scelta della notte si rifà
    if (nave) return;                                                 // in barca si va avanti anche di notte, seduti
    if (Calendar.eNotte() && !v.notteOk) { sera(); return; }
    if (Knight.forza.cur < CAMMINO.forzaSosta && !v.stancoOk) stanco();
    else if (Knight.forza.cur >= CAMMINO.forzaSosta + 10) v.stancoOk = false;
  }

  /**
   * All'imbarco (passo 4): il prezzo (o il lavoro, per una tratta isolata senza soldi), il barcaiolo solo di giorno.
   * Senza i soldi per una tratta che non è l'unica via ci si ferma qui (si cerca un'altra strada dalla Scena).
   */
  function imbarca(nave) {
    const t = nave.t, tf = nave.tariffa, verso = nomeCapo(o.carta(), nave.a) ?? 'l\'altra riva';
    const notte = t.tipo === 'barcaiolo' && (Calendar.eNotte() || Calendar.indiceNelGiorno() >= 4);
    const prezzo = tf.oro, puo = tf.lavoro || Knight.oro >= prezzo;
    chiedi({
      titolo: `${NOMI_NAVI[t.tipo]} per ${verso}`,
      testo: (t.tipo === 'mare' ? 'Al molo una nave carica le ultime balle prima di salpare.'
        : t.tipo === 'barcaiolo' ? 'Una barca tirata in secca e un vecchio che rattoppa una rete: il barcaiolo.'
          : 'Il traghetto aspetta al pontile, la fune tesa fra le due rive.')
        + (notte ? ' Ma il barcaiolo non rema col buio: aspetterai l\'alba.' : ''),
      righe: [`${fmt(t.km, t.km < 10 ? 1 : 0)} km sull'acqua, ${durata(tf.passi)} con l'attesa`,
        tf.lavoro ? 'Non hai di che pagare: il barcaiolo ti prende se dai una mano (circa 3 ore).' : `Prezzo: ${prezzo} oro (ne hai ${Knight.oro})`],
      opzioni: [
        { testo: tf.lavoro ? 'Lavora in cambio del passaggio' : `Imbarcati (${prezzo} oro)`, disponibile: puo, etichetta: '(non hai abbastanza oro)',
          scegli: () => {
            if (notte) Calendar.avanzaFinoA(0);
            if (tf.lavoro) Calendar.avanza(tf.lavoro); else Knight.oro -= prezzo;
            v.naveCorrente = nave;
          } },
        { testo: 'Fermati qui', scegli: () => fine('fermo') },
      ],
    });
  }
  /** Scelta obbligata nel riquadro a lato; il cammino resta fermo finché non si sceglie. */
  function chiedi(c) {
    v.attesa = true;
    scrivi();
    o.cronista.mostra({ ...c, obbligata: true, opzioni: c.opzioni.map((x) => ({ ...x, scegli: () => { o.cronista.chiudi(); v.attesa = false; x.scegli(); scrivi(); } })) });
  }
  function sera() {
    chiedi({
      titolo: 'Scende la sera',
      testo: `È ${Calendar.oraCanonica()}: la luce se ne va. Di notte la strada è buia e meno sicura.`,
      opzioni: [
        { testo: 'Accàmpati qui fino a Prima', scegli: () => { v.attesa = true; o.accampa(pos()).finally(() => { if (v) { v.attesa = false; v.notteOk = false; scrivi(); } }); } },
        { testo: 'Prosegui nel buio', scegli: () => { v.notteOk = true; } },
        { testo: 'Fermati qui', scegli: () => fermati() },
      ],
    });
  }
  function stanco() {
    const sfinito = Knight.forza.cur <= 0;
    chiedi({
      titolo: sfinito ? 'Sei sfinito' : 'La stanchezza si fa sentire',
      testo: sfinito ? 'Le gambe non ti reggono più: devi riposare.' : `Ti resta poca Forza (${Math.round(Knight.forza.cur)}).`,
      opzioni: [
        { testo: 'Riposa un poco (circa 3 ore)', scegli: () => {
          Calendar.avanza(VIAGGIO.PASSI_SOSTA);
          Knight.riposaPassi(VIAGGIO.PASSI_SOSTA);
          if (Knight.cavallo) Knight.riposaCavallo(VIAGGIO.PASSI_SOSTA, true);
          v.stancoOk = Knight.forza.cur >= CAMMINO.forzaSosta;
        } },
        ...(sfinito ? [] : [{ testo: 'Stringi i denti e prosegui', scegli: () => { v.stancoOk = true; } }]),
        { testo: 'Fermati qui', scegli: () => fermati() },
      ],
    });
  }
  function fermati() {
    if (!v) return;
    const seg = v.percorso.punti[pos().k];
    if (seg?.nave && v.naveCorrente === seg.nave) { elRiga.textContent = 'Sei in barca: scenderai all\'approdo.'; return; }
    if (!v.attesa) fine('fermo'); else { o.cronista.chiudi(); v.attesa = false; fine('fermo'); }
  }
  /** Il cammino finisce senza Scena d'arrivo (svenimento, morte: la Scena l'ha già presa chi l'ha deciso). */
  function annulla() {
    v = null;
    hud.hidden = true;
    o.onAnnulla?.();
  }
  function fine(tipo) {
    const viaggio = v, p = pos();
    v = null;
    hud.hidden = true;
    o.onAvanza?.();
    o.onFine({ tipo, v: viaggio, pos: p });
  }
  /** Tasti durante il cammino: Spazio pausa, + e − la velocità, Invio «Fermati qui». true se usato. */
  function tasto(e) {
    if (!v) return false;
    if (e.repeat) return true;
    if (e.code === 'Space') { e.preventDefault?.(); pausa(); }
    else if (e.code === 'NumpadAdd' || e.code === 'Equal' || e.key === '+') velocita(1);      // più in fretta
    else if (e.code === 'NumpadSubtract' || e.code === 'Minus' || e.key === '-') velocita(-1);
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') fermati();
    return true;
  }
  return {
    avvia, aggiorna, tasto,
    get attivo() { return !!v; },
    /** Dove sta il segnalino (m del mondo, con la direzione), o null. */
    get posizione() { return v ? pos() : null; },
    /** Il percorso che resta (da disegnare), o null. */
    get restante() {
      if (!v) return null;
      const p = pos();
      return [{ x: p.x, z: p.z }, ...v.percorso.punti.slice(p.k)];
    },
  };
}
