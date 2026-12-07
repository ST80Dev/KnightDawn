// Knight Dawn — riquadro degli avvisi a sinistra: una pagina di libro (deciso dall'utente sul mockup del 07/12/2026).
// I segnalibri (Incarichi · Notizie · Voci · Bandi · Consigli · Usanze) stanno sempre in alto, nello stesso posto da aperto e
// da compattato (richiesta dell'utente, 07/12/2026): quello aperto chiaro come la pagina, gli altri di cuoio, un pallino
// per le novità. Aperto: sotto i segnalibri la pagina di pergamena, larga quanto la fila dei segnalibri; in alto sezione
// e data, poi il messaggio intero, sotto le «pagine precedenti» della stessa sezione (si scorrono con la rotella).
// Compattato (all'avvio): sotto i segnalibri una riga con l'ultima voce troncata; la freccia, la riga o un segnalibro
// riaprono. Una voce nuova non riapre il libro: accende il pallino. Aperto o compattato e la sezione
// scelta restano fra le sessioni (localStorage). Le «Usanze del regno» (js/data/guida.js) sono un segnalibro; gli incarichi
// in corso un altro (titolo, cosa fare, dove, quanto resta), con un richiamo breve sotto la riga del libro compattato.
// Nessun costo per fotogramma: il DOM cambia solo all'arrivo di un messaggio o a un clic. Solo DOM, niente Three.js.

import { annotaNomi } from './interfaccia.js';

export const SEZIONI = [['notizie', 'Notizie'], ['voci', 'Voci'], ['bandi', 'Bandi'], ['consigli', 'Consigli']];
const SEGNALIBRI = [['incarichi', 'Incarichi'], ...SEZIONI, ['usanze', 'Usanze']];
const PRECEDENTI = 40;                     // pagine precedenti mostrate al massimo
const CHIAVE_APERTO = 'kd.avvisi.aperto', CHIAVE_SEZIONE = 'kd.avvisi.sezione';

/** Sezione dello scrittoio per un foglio (`doc.tipo`). */
export const sezioneDi = (doc) => (doc.tipo === 'voce' ? 'voci' : doc.tipo === 'bando' ? 'bandi' : doc.tipo === 'consiglio' ? 'consigli' : 'notizie');

const _esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const leggi = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const scrivi = (k, v) => { try { localStorage.setItem(k, v); } catch { /* preferenza persa: pazienza */ } };
const FRECCIA = (su) => `<svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${su ? 'M4 11l5-5 5 5' : 'M4 7l5 5 5-5'}"/></svg>`;

/**
 * Riquadro degli avvisi.
 * @param {{ onApri: (sezione: string) => void, notizie: () => object[],
 *   usanze?: () => { id, titolo, testo, nuova }[], usanzeLette?: () => void }} opzioni
 *   `notizie()`: i fogli ricevuti (doc con `id`, `tipo`, `testo`, `chi`, `quando`?, `fonte`?, `letto`), dal più recente.
 *   `usanze()`: le note delle usanze già uscite, dalla più recente (`nuova`: non letta); `usanzeLette()` le segna lette.
 *   `onApri(sezione)`: lo scrittoio (J) su quella sezione (il piede della pagina).
 * @returns {{ aggiorna, consigli, consigliAttuali, incarichi, nonLetti, segnaLetti, nascondi, distruggi, apri, compatta }}
 */
export function creaAvvisi(opzioni) {
  const el = document.createElement('div');
  el.className = 'avvisi';
  const bottoni = (cl) => `<div class="${cl}">${SEGNALIBRI.map(([id, n]) => `<button type="button" data-s="${id}"><span>${n}</span></button>`).join('')}</div>`;
  el.innerHTML = `${bottoni('segnalibri')}<div class="libro"><div class="pagina">
      <div class="testa"><div><div class="sez"></div><div class="quando"></div></div>
        <button type="button" class="compatta" aria-label="Compatta la pagina in alto" title="Compatta">${FRECCIA(true)}</button></div>
      <div class="principale"></div>
      <div class="titoletto">Pagine precedenti</div>
      <div class="precedenti"></div>
      <div class="piede"><span>rotella: pagine vecchie</span><button type="button" class="scrittoio-link">J: scrittoio</button></div>
    </div></div>
    <div class="ridotto"><div class="riga"><span class="sez"></span><span class="testo"></span>
      <button type="button" class="riapri" aria-label="Riapri la pagina" title="Riapri">${FRECCIA(false)}</button></div>
      <button type="button" class="richiamo" hidden></button></div>`;
  document.body.appendChild(el);
  document.body.classList.add('con-avvisi');
  const q = (s) => el.querySelector(s);
  const P = { sez: q('.testa .sez'), quando: q('.testa .quando'), principale: q('.principale'), titoletto: q('.titoletto'), precedenti: q('.precedenti') };
  const R = { riga: q('.ridotto .riga'), sez: q('.ridotto .sez'), testo: q('.ridotto .testo'), richiamo: q('.ridotto .richiamo') };
  const tutti = [...el.querySelectorAll('.segnalibri button')];

  let aperto = leggi(CHIAVE_APERTO) === '1';
  let sezione = SEGNALIBRI.some(([s]) => s === leggi(CHIAVE_SEZIONE)) ? leggi(CHIAVE_SEZIONE) : 'notizie';
  let nascosto = false, consigli = [], incarichi = [], contati = {};
  const consigliVisti = new Set();           // testi dei consigli già letti (nella sessione)

  // Le voci di una sezione, dalla più recente: { chi, quando, titolo?, testo, nuovo }.
  function voci(s) {
    if (s === 'usanze') return (opzioni.usanze?.() ?? []).map((v) => ({ chi: 'Usanze del regno', titolo: v.titolo, testo: v.testo, nuovo: !!v.nuova }));
    if (s === 'incarichi') return incarichi.map((r) => ({ chi: '', titolo: r.titolo, testo: r.cosa || '', nuovo: false,
      quando: [r.dove, r.scadenza].filter(Boolean).join(' · ') }));
    if (s === 'consigli') return consigli.map((c) => ({ chi: c.chi, testo: c.testo, nuovo: !consigliVisti.has(c.testo) }));
    return opzioni.notizie().filter((d) => sezioneDi(d) === s)
      .map((d) => ({ chi: d.chi || etichetta(d), quando: d.quando ?? '', testo: d.testo, nuovo: !d.letto }));
  }
  function segnaLetti(s) {
    if (s === 'usanze') { if ((opzioni.usanze?.() ?? []).some((v) => v.nuova)) opzioni.usanzeLette?.(); }
    else if (s === 'incarichi') { /* niente da segnare */ } else if (s === 'consigli') for (const c of consigli) consigliVisti.add(c.testo);
    else for (const d of opzioni.notizie()) if (sezioneDi(d) === s) d.letto = true;
  }
  const testoVoce = (v) => (v.titolo ? `<b>${_esc(v.titolo)}.</b> ` : '') + _esc(v.testo);

  function disegnaPagina() {
    // La sezione aperta si legge: le sue novità non hanno più il pallino.
    segnaLetti(sezione);
    const vv = voci(sezione), [prima, ...altre] = vv;
    P.sez.textContent = SEGNALIBRI.find(([s]) => s === sezione)[1];
    P.quando.textContent = prima ? [prima.chi, prima.quando].filter(Boolean).join(' · ') : '';
    P.principale.innerHTML = prima ? `<p>${testoVoce(prima)}</p>`
      : `<p class="vuota">${{ usanze: 'Il cronista non ha ancora avuto niente da spiegarti.', incarichi: 'Nessun incarico in corso.' }[sezione] ?? 'Niente, per ora.'}</p>`;
    P.titoletto.textContent = { consigli: 'Altri consigli', incarichi: 'Altri incarichi' }[sezione] ?? 'Pagine precedenti';
    P.titoletto.hidden = !altre.length;
    P.precedenti.innerHTML = altre.slice(0, PRECEDENTI).map((v) => `<div class="voce">`
      + `${v.chi || v.quando ? `<div class="chi">${_esc([v.chi, v.quando].filter(Boolean).join(' · '))}</div>` : ''}<p>${testoVoce(v)}</p></div>`).join('');
    annotaNomi(P.principale);
    annotaNomi(P.precedenti);
    P.precedenti.scrollTop = 0;
  }
  // La riga del libro compattato: l'ultima novità (prima le usanze), altrimenti l'ultimo foglio arrivato.
  let sezRiga = sezione;
  function disegnaRiga() {
    let scelta = null;
    const u = voci('usanze').find((v) => v.nuovo);
    if (u) scelta = ['usanze', u];
    if (!scelta) {
      const docs = opzioni.notizie(), d = docs.find((x) => !x.letto) ?? docs[0];
      if (d) scelta = [sezioneDi(d), { titolo: '', testo: d.testo, nuovo: !d.letto }];
    }
    if (!scelta) { const c = voci('consigli')[0]; if (c) scelta = ['consigli', c]; }
    sezRiga = scelta?.[0] ?? sezione;
    R.sez.textContent = SEGNALIBRI.find(([s]) => s === sezRiga)[1];
    R.testo.textContent = scelta ? (scelta[1].titolo ? `${scelta[1].titolo}. ` : '') + scelta[1].testo : 'Nessuna voce, per ora.';
    R.riga.classList.toggle('nuova', !!scelta?.[1].nuovo);
    // Il richiamo dell'incarico in corso (il primo): titolo, dove e quanto resta.
    const r = incarichi[0];
    R.richiamo.hidden = !r;
    if (r) R.richiamo.textContent = [`Incarico: ${r.titolo}`, r.dove, r.scadenza].filter(Boolean).join(' · ')
      + (incarichi.length > 1 ? ` (e altri ${incarichi.length - 1})` : '');
  }
  function disegnaSegnalibri() {
    const n = { incarichi: 0, notizie: 0, voci: 0, bandi: 0, consigli: 0, usanze: 0 };
    for (const d of opzioni.notizie()) if (!d.letto) n[sezioneDi(d)]++;
    for (const c of consigli) if (!consigliVisti.has(c.testo)) n.consigli++;
    for (const v of opzioni.usanze?.() ?? []) if (v.nuova) n.usanze++;
    contati = n;
    for (const b of tutti) {
      b.classList.toggle('su', b.dataset.s === sezione);
      b.classList.toggle('nuovo', n[b.dataset.s] > 0 && !(aperto && b.dataset.s === sezione));
    }
  }
  /** Ridisegna (all'arrivo di un messaggio, a un clic): la pagina solo se aperta, la riga solo se compattata. */
  function aggiorna() {
    if (nascosto) return;
    el.classList.toggle('aperto', aperto);
    document.body.classList.toggle('avvisi-aperti', aperto);
    if (aperto) disegnaPagina(); else disegnaRiga();
    disegnaSegnalibri();
  }
  function apri(s = sezione) {
    sezione = s; aperto = true;
    scrivi(CHIAVE_APERTO, '1'); scrivi(CHIAVE_SEZIONE, s);
    aggiorna();
  }
  function compatta() { aperto = false; scrivi(CHIAVE_APERTO, '0'); aggiorna(); }

  for (const b of tutti) b.addEventListener('click', () => (aperto && b.dataset.s === sezione ? compatta() : apri(b.dataset.s)));
  q('.compatta').addEventListener('click', compatta);
  q('.riapri').addEventListener('click', (e) => { e.stopPropagation(); apri(); });
  R.riga.addEventListener('click', () => apri(sezRiga));
  R.richiamo.addEventListener('click', () => apri('incarichi'));
  q('.scrittoio-link').addEventListener('click', () => opzioni.onApri(sezione));
  aggiorna();

  return {
    aggiorna,
    /** Nuova lista di consigli (calcolata dallo stato del gioco): ridisegna solo se cambia la lista. */
    consigli(lista) {
      const prima = consigli.map((c) => c.testo).join('\n');
      consigli = lista ?? [];
      if (consigli.map((c) => c.testo).join('\n') !== prima) aggiorna();
    },
    consigliAttuali: () => consigli,
    /** Gli incarichi in corso in breve ([{ titolo, cosa, dove, scadenza }]): ridisegna solo se cambiano. */
    incarichi(lista) {
      const prima = JSON.stringify(incarichi);
      incarichi = lista ?? [];
      if (JSON.stringify(incarichi) !== prima) aggiorna();
    },
    /** Quanti messaggi non letti ci sono in una sezione (pallino del segnalibro). */
    nonLetti: (s) => contati[s] ?? 0,
    /** Tutto ciò che è in una sezione si considera letto (lo scrittoio l'ha mostrata). */
    segnaLetti(s) { segnaLetti(s); aggiorna(); },
    apri, compatta,
    nascondi(b) {
      if (b === nascosto) return;
      nascosto = b;
      el.hidden = b;
      document.body.classList.toggle('con-avvisi', !b);
      if (b) document.body.classList.remove('avvisi-aperti'); else aggiorna();
    },
    distruggi() { el.remove(); document.body.classList.remove('con-avvisi', 'avvisi-aperti'); },
  };
}

function etichetta(d) {
  return d.tipo === 'voce' ? 'Voce di popolo' : d.tipo === 'bando' ? 'Bando' : d.tipo === 'lettera' ? 'Lettera' : 'Dal mondo';
}
