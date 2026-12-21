// Knight Dawn — interfaccia di gioco in HTML sopra la scena (G1, docs/EARLY_GAME.md §7).
// Passo 1: menu d'avvio, mostrato PRIMA della generazione del mondo. Poi qui: Carta del cronista vera (passo 2) e
// riquadro di combattimento (passo 4). Nessuna dipendenza da Three.js: solo DOM.

import { REGIONI } from '../mondo/reale.js';

const MODALITA = {
  storia: { nome: 'Storia', riga: 'Dalla Veglia: garzone di stalla fuori dalla porta del borgo, a piedi, pochi spiccioli.' },
  libera: { nome: 'Libera', riga: 'Senza storia: cavaliere già armato, a cavallo, con gli strumenti di sviluppo (Carta con il clic, T).' },
};
// Mondi (modalità reale, docs/ESPLORAZIONE_3D.md): ognuno con le sue partite. Nel mondo reale il seme cambia rocche,
// villaggi, boschi, nomi e laghi, non il rilievo.
const MONDI = {
  generato: { nome: 'Mondo generato', riga: 'inventato dal seme' },
  ...Object.fromEntries(Object.entries(REGIONI).map(([k, R]) => [k, { nome: R.nome, riga: R.riga }])),
};
/** Chiave di una partita salvata nel menu: modalità e mondo. */
export const chiavePartita = (modalita, mondo = 'generato') => `${modalita}|${mondo}`;

// Nomi del cavaliere: registro anglo-fantasy (docs/GDD.md §2 «Culture e nomi»), con l'impronta del Signore degli
// Anelli, delle Cronache del ghiaccio e del fuoco, degli Anelli del Potere, di House of the Dragon e di Lupo Solitario:
// per lo più varianti di nomi secondari. «Casuale» nel menu d'avvio; anche il nome della modalità Libera.
const NOMI_CAVALIERE = [
  'Elfwine', 'Grimbald', 'Erkenwald', 'Hirgan', 'Beregar', 'Forlan', 'Halbard', 'Damrel', 'Imrahel', 'Dervaric',
  'Jorren', 'Rodrick', 'Brynden', 'Harwin', 'Hallis', 'Torren', 'Quenric', 'Arthor', 'Vardis', 'Edric',
  'Cristan', 'Erryk', 'Lyonel', 'Gerold', 'Halbrin', 'Valandor', 'Arondel', 'Rhygar', 'Banedor', 'Aldric',
];
export const nomeCasuale = () => NOMI_CAVALIERE[(Math.random() * NOMI_CAVALIERE.length) | 0];

const _esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function _quando(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  const due = (n) => String(n).padStart(2, '0');
  return `${due(d.getDate())}/${due(d.getMonth() + 1)} ${due(d.getHours())}:${due(d.getMinutes())}`;
}

/**
 * Menu d'avvio. Si risolve con la scelta del giocatore; il chiamante genera il mondo dopo.
 * @param {{
 *   partite: { storia: object|null, libera: object|null },  // { label, updated_at, seme, terreno } o null
 *   seme?: string|null,                                       // precompila il campo
 *   esporta?: (modalita: string) => string|null,              // testo JSON della partita salvata, per scaricarla
 *   leggiFile?: (testo: string) => { modalita: string, row: object },  // lancia un Error se il file non va
 *   nomeFile?: (modalita: string, mondo: string) => string|null,   // nome dei file scaricati (cavaliere e calendario)
 *   esportaMondo?: (modalita: string, mondo: string) => Promise<Blob|null>,   // file «col mondo» (partite sicure)
 *   leggiFileMondo?: (bytes: ArrayBuffer) => ({ modalita, mondo, row, conserva: () => Promise<boolean> }|null),
 *   riserve?: { [mondo: string]: { nome, label, updated_at } },  // copie di riserva delle Storie morte (fase di prova)
 * }} opzioni
 * @returns {Promise<{ modalita: 'storia'|'libera', nuova: boolean, seme: string, luogo: 'partenza'|'tavullia',
 *   importa?: object, nome?: string|null }>}
 *   seme: testo scritto ('' = casuale); luogo vale solo per una partita Libera nuova; importa: la riga di salvataggio
 *   letta da un file (la partita continua da lì).
 */
export function mostraMenuAvvio(opzioni) {
  const { partite, seme = '', esporta, leggiFile, riserve = {}, archi = null, albo = [], esportaMondo, leggiFileMondo, nomeFile } = opzioni;
  return new Promise((risolvi) => {
    const el = document.createElement('div');
    el.id = 'menu-avvio';
    const chiavi = Object.keys(MONDI).flatMap((mo) => ['storia', 'libera'].map((m) => [m, mo]));
    const continua = chiavi.filter(([m, mo]) => partite[chiavePartita(m, mo)]).map(([m, mo]) => {
      const p = partite[chiavePartita(m, mo)];
      const dove = p.terreno === 'tavullia' ? 'Tavullia' : (Number.isFinite(p.seme) ? `seme ${p.seme}` : '');
      const det = [p.nome, p.label, dove, _quando(p.updated_at) && `salvata il ${_quando(p.updated_at)}`].filter(Boolean).join(' · ');
      const titolo = `Continua — ${MODALITA[m].nome}${mo === 'generato' ? '' : ` · ${MONDI[mo].nome}`}`;
      return `<div class="partita"><button type="button" class="continua" data-modalita="${m}" data-mondo="${mo}"><b>${_esc(titolo)}</b>`
        + `<span>${_esc(det)}</span></button>`
        + (esporta ? `<button type="button" class="scarica" data-modalita="${m}" data-mondo="${mo}" title="Salva questa partita in un file, nella cartella che scegli">Salva con nome…</button>` : '')
        + (esportaMondo ? `<button type="button" class="scarica-mondo" data-modalita="${m}" data-mondo="${mo}" title="Salva la partita insieme al suo mondo (~24 MB): si riprende uguale anche in un altro browser o dopo un aggiornamento del gioco">Salva col mondo…</button>` : '')
        + '</div>';
    }).join('') + Object.entries(riserve).map(([mo, r]) => {
      // Copia di riserva della Storia morta (fase di prova, Save.RISERVA_DI_PROVA): una ripresa sola.
      const det = [r.nome && `${r.nome}, caduto`, _quando(r.updated_at) && `ultimo salvataggio del ${_quando(r.updated_at)}`].filter(Boolean).join(' · ');
      return `<div class="partita"><button type="button" class="riserva" data-mondo="${mo}"><b>${_esc(`Riprendi in prova — Storia${mo === 'generato' ? '' : ` · ${MONDI[mo].nome}`}`)}</b>`
        + `<span>${_esc(det)} · una volta sola</span></button></div>`;
    }).join('');
    el.innerHTML = `<div class="riquadro">
      <div class="titolo">Knight Dawn</div>
      <div class="corpo${continua || leggiFile ? ' due' : ''}">
      <div class="colonna salvate">
      ${continua ? `<div class="sezione">${continua}</div>` : ''}
      ${leggiFile ? `<div class="sezione file">
        <button type="button" class="carica">Carica una partita da file…</button>
        <input type="file" class="file-partita" accept=".json,.kdw,application/json" hidden>
        <div class="errore" hidden></div>
      </div>` : ''}
      ${albo.length ? `<div class="sezione albo"><div class="etichetta">Albo dei cavalieri</div>${[...albo]
        .sort((a, b) => b.fama - a.fama || String(b.quando).localeCompare(String(a.quando))).slice(0, 6).map((v) => {
          const fine = v.causa === 'morte' ? `caduto a ${v.anni} anni` : v.causa === 'vecchiaia' ? `ritirato per l'età a ${v.anni} anni` : `ritirato a ${v.anni} anni`;
          return `<div class="voce-albo"><b>${_esc(v.nome)}${v.titolo ? `, ${_esc(v.titolo)}` : ''}</b><span class="fama">${v.stimata ? '~' : ''}${v.fama}/100</span>`
            + `<span>${_esc(v.rango ?? '')} · ${_esc(fine)} · ${_esc(v.parole ?? '')}</span></div>`;
        }).join('')}${albo.some((v) => v.stimata) ? '<div class="nota">~ fama stimata dalla scala di prima (1–10)</div>' : ''}</div>` : ''}
      <div class="sezione impostazioni">
        <div class="riga"><label>Racconto delle azioni <select class="racconto-pref">
          <option value="completo">completo (da 4 a 12 secondi, fino a «Continua»)</option>
          <option value="breve">breve (da 4 a 12 secondi, poi si chiude da solo)</option>
          <option value="spento">spento</option>
        </select></label></div>
      </div>
      </div>
      <div class="sezione nuova">
        <div class="etichetta">Nuova partita</div>
        <div class="modi">
          ${Object.entries(MODALITA).map(([id, m], i) => `<label class="modo"><input type="radio" name="modalita" value="${id}"${i === 0 ? ' checked' : ''}>`
            + `<b>${m.nome}</b><span>${m.riga}</span></label>`).join('')}
        </div>
        <div class="riga nome">
          <label>Nome del cavaliere <input type="text" class="nome-garzone" maxlength="24" spellcheck="false"></label>
          <button type="button" class="nome-casuale" title="Un altro nome a caso">Casuale</button>
        </div>
        ${archi ? `<div class="riga arco">
          <label>Arco <select class="arco-scelto">
            ${archi.map((a) => `<option value="${a.id}"${a.pronto ? '' : ' disabled'}${a.id === 'sandbox' ? ' selected' : ''}>`
              + `${a.pronto && (a.tipo === 'campagna' || a.tipo === 'profezia') ? `${a.tipo === 'profezia' ? 'Profezia' : 'Campagna'}: ` : ''}${_esc(a.nome)}${a.pronto ? '' : ' (in preparazione)'}</option>`).join('')}
          </select></label>
          <span class="arco-riga">${_esc(archi.find((a) => a.id === 'sandbox')?.riga ?? '')}</span>
        </div>` : ''}
        <div class="riga">
          <label>Mondo <select class="mondo">
            ${Object.entries(MONDI).map(([id, w]) => `<option value="${id}">${w.nome} (${w.riga})</option>`).join('')}
          </select></label>
        </div>
        <div class="riga">
          <label>Seme del mondo <input type="text" class="seme" placeholder="casuale" value="${_esc(seme)}" spellcheck="false"></label>
          <button type="button" class="casuale" title="Svuota il campo: il seme si sceglie a caso">Casuale</button>
        </div>
        <div class="riga luogo" hidden>
          <label>Partenza <select class="dove">
            <option value="partenza">Fuori dalla porta del borgo di partenza</option>
            <option value="tavullia">Tavullia (scena di prova, terreno reale)</option>
          </select></label>
        </div>
        <div class="riga usanze"><label><input type="checkbox" class="usanze-pref"> Usanze del regno: il cronista spiega in breve
          ciò che incontri per la prima volta</label></div>
        <div class="avviso" hidden></div>
        <button type="button" class="comincia">Comincia</button>
      </div>
      </div>
      <div class="nota">Le due modalità hanno salvataggi separati: provare in Libera non tocca la Storia. F8 in gioco salva e
        riporta qui, dove «Salva con nome…» la mette in un file nella cartella che scegli.</div>
      <div class="nota crediti">Musica: «Teller of the Tales», «Suonatore di Liuto», «Midnight Tale», «Heavy Heart» di Kevin
        MacLeod (incompetech.com), licenza Creative Commons By Attribution 4.0 (creativecommons.org/licenses/by/4.0);
        «The Bard's Tale», «Exploration», «The Old Tower Inn», «Market Day» di RandomMind (opengameart.org), CC0. U in gioco:
        musica sì/no.</div>
      <div class="nota crediti">Rilievo delle regioni reali (${Object.values(REGIONI).map((R) => R.nome).join(', ')}): Copernicus GLO-30, © DLR e.V. 2010–2014 e © Airbus Defence and
        Space GmbH 2014–2018, forniti nell'ambito di COPERNICUS dall'Unione Europea e dall'ESA; tutti i diritti riservati.
        ${Object.values(REGIONI).filter((R) => R.credito).map((R) => R.credito + '. ').join('')}Castelli, città, comuni e abbazie: Wikidata (CC0).</div>
    </div>`;
    document.body.appendChild(el);

    const inSeme = el.querySelector('.seme');
    // Preferenza del racconto (comodità del browser: si può perdere senza danno).
    const selRacconto = el.querySelector('.racconto-pref');
    try { selRacconto.value = localStorage.getItem('kd.racconto') || 'completo'; } catch { /* niente preferenze */ }
    selRacconto.addEventListener('change', () => { try { localStorage.setItem('kd.racconto', selRacconto.value); } catch { /* pazienza */ } });
    const rigaLuogo = el.querySelector('.luogo');
    const rigaNome = el.querySelector('.riga.nome'), inNome = el.querySelector('.nome-garzone');
    // G6: l'arco (js/archi.js), solo in Storia; Sandbox predefinito, gli archi senza capitoli non si scelgono.
    const rigaArco = el.querySelector('.riga.arco'), selArco = el.querySelector('.arco-scelto');
    selArco?.addEventListener('change', () => { el.querySelector('.arco-riga').textContent = archi.find((a) => a.id === selArco.value)?.riga ?? ''; });
    inNome.value = nomeCasuale();
    el.querySelector('.nome-casuale').addEventListener('click', () => { inNome.value = nomeCasuale(); });
    const avviso = el.querySelector('.avviso');
    const modoScelto = () => el.querySelector('input[name="modalita"]:checked').value;
    const selMondo = el.querySelector('.mondo');
    const nomePartita = (m, mo) => `${MODALITA[m].nome}${mo === 'generato' ? '' : ` su ${MONDI[mo].nome}`}`;
    // Usanze del regno (js/data/guida.js): accese in Storia, spente in Libera; cambiando modalità torna la regola.
    const inUsanze = el.querySelector('.usanze-pref');
    el.querySelectorAll('input[name="modalita"]').forEach((r) => r.addEventListener('change', () => { inUsanze.checked = modoScelto() === 'storia'; }));
    inUsanze.checked = modoScelto() === 'storia';
    const aggiorna = () => {
      const m = modoScelto(), mo = selMondo.value, p = partite[chiavePartita(m, mo)];
      rigaLuogo.hidden = m !== 'libera' || mo !== 'generato';   // Tavullia: scena di prova del mondo generato
      rigaNome.hidden = m !== 'storia';
      if (rigaArco) rigaArco.hidden = m !== 'storia';
      avviso.hidden = !p;
      avviso.textContent = p ? `La partita ${nomePartita(m, mo)} salvata verrà sostituita.` : '';
    };
    el.querySelectorAll('input[name="modalita"]').forEach((r) => r.addEventListener('change', aggiorna));
    selMondo.addEventListener('change', aggiorna);
    aggiorna();

    const fine = (scelta) => {
      document.removeEventListener('keydown', suTasto, true);
      el.remove();
      risolvi(scelta);
    };
    el.querySelectorAll('.continua').forEach((b) => b.addEventListener('click', () => {
      fine({ modalita: b.dataset.modalita, mondo: b.dataset.mondo, nuova: false, seme: '', luogo: 'partenza' });
    }));
    el.querySelectorAll('.riserva').forEach((b) => b.addEventListener('click', () => {
      const mo = b.dataset.mondo;
      if (partite[chiavePartita('storia', mo)] && !window.confirm('La partita Storia salvata verrà sostituita dalla ripresa di prova. Continuare?')) return;
      if (!window.confirm('Ripresa di prova: la Storia riparte dall\'ultimo salvataggio prima della morte. Si può fare una volta sola: '
        + 'se il cavaliere muore di nuovo, la storia si chiude per sempre. Continuare?')) return;
      fine({ modalita: 'storia', mondo: mo, nuova: false, seme: '', luogo: 'partenza', riserva: true });
    }));
    const nomeDelFile = (m, mo, estensione) => {
      const proprio = nomeFile?.(m, mo);                 // «Arondel_E2_L3_S1_G04» (Save.nomeFile)
      if (proprio) return `${proprio}.${estensione}`;
      const p = partite[chiavePartita(m, mo)], d = p.updated_at ? new Date(p.updated_at) : new Date();
      const due = (n) => String(n).padStart(2, '0');
      const quando = `${d.getFullYear()}${due(d.getMonth() + 1)}${due(d.getDate())}-${due(d.getHours())}${due(d.getMinutes())}`;
      const dove = (mo === 'generato' ? '' : `${mo}-`) + (p.terreno === 'tavullia' ? 'tavullia' : `seme${p.seme ?? ''}`);
      return `knightdawn-${m}-${dove}-${quando}.${estensione}`;
    };
    el.querySelectorAll('.scarica').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.modalita, mo = b.dataset.mondo, testo = esporta(m, mo);
      if (!testo) return;
      salvaConNome(new Blob([testo], { type: 'application/json' }), nomeDelFile(m, mo, 'json'));
    }));
    el.querySelectorAll('.scarica-mondo').forEach((b) => b.addEventListener('click', async () => {
      const m = b.dataset.modalita, mo = b.dataset.mondo;
      b.disabled = true;
      try {
        const blob = await esportaMondo(m, mo);
        if (blob) salvaConNome(blob, nomeDelFile(m, mo, 'kdw'));
        else window.alert('Il mondo di questa partita non è ancora conservato nel browser: riprendila una volta, poi riprova.');
      } finally { b.disabled = false; }
    }));
    const inFile = el.querySelector('.file-partita'), errore = el.querySelector('.errore');
    el.querySelector('.carica')?.addEventListener('click', () => inFile.click());
    inFile?.addEventListener('change', async () => {
      const f = inFile.files && inFile.files[0];
      inFile.value = '';
      if (!f) return;
      try {
        const bytes = await f.arrayBuffer();
        const colMondo = leggiFileMondo ? leggiFileMondo(bytes) : null;   // file «col mondo» (.kdw), o null
        const { modalita: m, mondo: mo = 'generato', row } = colMondo ?? leggiFile(new TextDecoder().decode(bytes));
        if (!MONDI[mo]) throw new Error(`mondo sconosciuto: ${mo}`);
        if (partite[chiavePartita(m, mo)] && !window.confirm(`Il file contiene una partita ${nomePartita(m, mo)}: sostituirà quella salvata. Continuare?`)) return;
        if (colMondo && !(await colMondo.conserva())) {
          window.alert('Il mondo del file non si è potuto conservare nel browser (spazio?): la partita si riprende con il mondo di oggi.');
        }
        fine({ modalita: m, mondo: mo, nuova: false, seme: '', luogo: 'partenza', importa: row });
      } catch (err) {
        errore.textContent = `«${f.name}»: ${err.message}`;
        errore.hidden = false;
      }
    });
    el.querySelector('.casuale').addEventListener('click', () => { inSeme.value = ''; inSeme.focus(); });
    const comincia = () => {
      const m = modoScelto(), mo = selMondo.value;
      if (partite[chiavePartita(m, mo)] && !window.confirm(`Cominciare una nuova partita ${nomePartita(m, mo)}? Quella salvata verrà cancellata.`)) return;
      fine({ modalita: m, mondo: mo, nuova: true, seme: inSeme.value.trim(),
        luogo: m === 'libera' && mo === 'generato' ? el.querySelector('.dove').value : 'partenza',
        nome: m === 'storia' ? (inNome.value.trim() || nomeCasuale()) : null, usanze: inUsanze.checked,
        arco: m === 'storia' && selArco ? selArco.value : 'sandbox' });
    };
    el.querySelector('.comincia').addEventListener('click', comincia);
    // Invio nel campo del seme comincia (sui pulsanti fa il loro clic); nessun tasto arriva al gioco mentre il menu
    // è aperto (ascolto in cattura sul documento: i tasti di main.js stanno su window e non li ricevono).
    function suTasto(e) {
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && (e.target === inSeme || e.target === inNome)) { e.preventDefault(); comincia(); }
      if (e.code !== 'Tab') e.stopPropagation();
    }
    document.addEventListener('keydown', suTasto, true);
    (el.querySelector('.continua') ?? el.querySelector('.comincia')).focus();
  });
}

// ─── Cornice intagliata e fogli (stile dei riquadri, approvato con l'utente a novembre 2026) ──────────────────────
// Disegnati in SVG alla misura vera del riquadro, deterministici dal seme (il titolo): la stessa porta ha sempre la
// stessa cornice. Legno con venatura, arco in alto, filetti e intarsi d'oro, fregi diversi agli angoli; pergamena
// invecchiata con bordo strappato. Fogli delle notizie: voce (ritaglio), lettera (sigillo), bando (affisso).
// Gli id interni agli SVG hanno un prefisso per istanza: due SVG nella stessa pagina non si rubano i ritagli.

export function rng(seme) {
  let a = seme >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function semeDaTesto(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

let ORO = 'url(#${k}oro)';
const ORO_SCURO = '#6e4c18';
let _istanza = 0;

// Fregi: disegnati attorno all'origine (l'angolo), verso +x +y; scala ~1 = 90 px.
const FREGI = {
  // Voluta d'acanto: spirale con foglie.
  voluta: (r) => `
    <path d="M6 6 C 46 4 74 16 76 40 C 78 58 60 66 50 56 C 42 48 50 38 58 44" fill="none" stroke="${ORO}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M6 6 C 4 40 14 64 34 70 C 48 74 54 62 46 56" fill="none" stroke="${ORO}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M22 14 Q 40 2 58 12 Q 40 20 22 14 Z" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".7"/>
    <path d="M14 24 Q 4 44 14 60 Q 22 42 14 24 Z" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".7"/>
    <path d="M30 26 Q 44 24 50 34 Q 38 38 30 26 Z" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".6"/>
    <circle cx="58" cy="44" r="3" fill="${ORO}"/><circle cx="8" cy="8" r="5" fill="${ORO}" stroke="${ORO_SCURO}"/>`,
  // Giglio sulla diagonale con due tralci.
  giglio: (r) => `
    <g transform="translate(30 30) rotate(-45)">
      <path d="M0 -26 C 7 -16 7 -6 0 4 C -7 -6 -7 -16 0 -26 Z" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".8"/>
      <path d="M0 2 C 10 -4 22 -2 22 -14 C 14 -12 8 -8 4 -2" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".8"/>
      <path d="M0 2 C -10 -4 -22 -2 -22 -14 C -14 -12 -8 -8 -4 -2" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".8"/>
      <rect x="-9" y="3" width="18" height="4" rx="1.5" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".7"/>
      <path d="M0 8 C 2 14 -2 16 0 22" fill="none" stroke="${ORO}" stroke-width="2"/>
    </g>
    <path d="M4 4 Q 40 6 ${62 + r() * 14} ${18 + r() * 6}" fill="none" stroke="${ORO}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M4 4 Q 6 40 ${18 + r() * 6} ${62 + r() * 14}" fill="none" stroke="${ORO}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="5" cy="5" r="4.5" fill="${ORO}" stroke="${ORO_SCURO}"/>`,
  // Nodo intrecciato con due anelli.
  nodo: (r) => `
    <path d="M8 8 C 50 8 50 44 26 44 C 6 44 8 24 26 22 C 44 20 58 34 72 30" fill="none" stroke="${ORO_SCURO}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M8 8 C 50 8 50 44 26 44 C 6 44 8 24 26 22 C 44 20 58 34 72 30" fill="none" stroke="${ORO}" stroke-width="3" stroke-linecap="round"/>
    <path d="M8 8 C 8 50 44 50 44 26 C 44 6 24 8 22 26 C 20 44 34 58 30 72" fill="none" stroke="${ORO_SCURO}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M8 8 C 8 50 44 50 44 26 C 44 6 24 8 22 26 C 20 44 34 58 30 72" fill="none" stroke="${ORO}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="72" cy="30" r="2.6" fill="${ORO}"/><circle cx="30" cy="72" r="2.6" fill="${ORO}"/>`,
  // Rosa a cinque petali con foglia di quercia.
  rosa: (r) => {
    let p = '';
    for (let i = 0; i < 5; i++) {
      const a = i * 72 + r() * 8;
      p += `<path d="M0 0 C 6 -6 12 -4 12 2 C 12 8 4 10 0 0 Z" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".7" transform="rotate(${a})"/>`;
    }
    return `
    <path d="M30 30 C 54 34 70 26 ${84 + r() * 10} 10" fill="none" stroke="${ORO}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M60 30 C 64 18 76 16 80 22 C 74 22 70 26 68 32 C 66 26 62 28 60 30 Z" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".7"/>
    <path d="M30 30 C 26 52 36 66 ${16 + r() * 8} ${80 + r() * 10}" fill="none" stroke="${ORO}" stroke-width="2.2" stroke-linecap="round"/>
    <g transform="translate(26 26)">${p}<circle r="4" fill="#7a1f12" stroke="${ORO_SCURO}"/></g>`;
  },
};

/** Bordo strappato: curva lungo il rettangolo (x0,y0)-(x1,y1) con piccole irregolarità e qualche strappo
 * graduale (rientro a campana su più punti, mai una punta secca). Lisciata con curve quadratiche. */
export function strappo(x0, y0, x1, y1, r, forza = 1) {
  const pts = [];
  const lato = (ax, ay, bx, by, nx, ny) => {
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(L / 6));
    let morso = 0, lungo = 0, fondo = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      let d = (0.6 + r() * 2.4) * forza;
      if (!morso && i > 2 && i < n - 6 && r() < 0.05 * forza) { lungo = 4 + Math.floor(r() * 5); morso = lungo; fondo = (5 + r() * 8) * forza; }
      if (morso) { d += fondo * Math.sin(Math.PI * (lungo - morso + 0.5) / lungo); morso--; }
      pts.push([ax + (bx - ax) * t + nx * d, ay + (by - ay) * t + ny * d]);
    }
  };
  lato(x0, y0, x1, y0, 0, 1); lato(x1, y0, x1, y1, -1, 0); lato(x1, y1, x0, y1, 0, -1); lato(x0, y1, x0, y0, 1, 0);
  const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = (q) => q.map((v) => v.toFixed(1)).join(' ');
  let d = 'M' + f(m(pts[pts.length - 1], pts[0]));
  for (let i = 0; i < pts.length; i++) d += ' Q' + f(pts[i]) + ' ' + f(m(pts[i], pts[(i + 1) % pts.length]));
  return d + ' Z';
}

/**
 * SVG della cornice per un riquadro w×h (px). B: larghezza del legno; A: altezza dell'arco in alto al centro.
 * Ritorna { svg, interno } con l'area libera per la pergamena (x, y, w, h).
 */
function cornice(w, h, seme, { B = 24, A = 18, arco = 200 } = {}) {
  const r = rng(seme);
  const k = 'kd' + (++_istanza) + '-';
  ORO = `url(#${k}oro)`;
  const t = A;                                          // il legno comincia sotto l'arco
  const cx = w / 2, a0 = cx - arco / 2, a1 = cx + arco / 2;
  const N = 12;                                         // tacche concave agli angoli
  const esterno = `M${N} ${t} L${a0} ${t} C${a0 + 30} ${t} ${cx - 50} 0 ${cx} 0 C${cx + 50} 0 ${a1 - 30} ${t} ${a1} ${t} L${w - N} ${t}`
    + ` A${N} ${N} 0 0 0 ${w} ${t + N} L${w} ${h - N} A${N} ${N} 0 0 0 ${w - N} ${h} L${N} ${h} A${N} ${N} 0 0 0 0 ${h - N} L0 ${t + N} A${N} ${N} 0 0 0 ${N} ${t} Z`;
  const ix = B, iy = t + B, iw = w - 2 * B, ih = h - t - 2 * B;
  // filetto d'oro a 7 px dal bordo, che segue arco e tacche
  const o = 7, No = N + 2;
  const filetto = `M${No + o} ${t + o} L${a0 + 4} ${t + o} C${a0 + 32} ${t + o} ${cx - 48} ${o} ${cx} ${o} C${cx + 48} ${o} ${a1 - 32} ${t + o} ${a1 - 4} ${t + o} L${w - No - o} ${t + o}`
    + ` A${No} ${No} 0 0 0 ${w - o} ${t + No + o} L${w - o} ${h - No - o} A${No} ${No} 0 0 0 ${w - No - o} ${h - o} L${No + o} ${h - o}`
    + ` A${No} ${No} 0 0 0 ${o} ${h - No - o} L${o} ${t + No + o} A${No} ${No} 0 0 0 ${No + o} ${t + o} Z`;
  // Intarsi lungo i lati: una curva a S su ciascun lato lungo, in punti diversi.
  const yS = iy + ih * (0.3 + r() * 0.4), yD = iy + ih * (0.3 + r() * 0.4);
  const intarsi = `
    <path d="M${B / 2} ${yS - 34} C ${B - 2} ${yS - 16} 2 ${yS + 4} ${B / 2} ${yS + 30}" fill="none" stroke="${ORO}" stroke-width="2"/>
    <circle cx="${B / 2}" cy="${yS - 36}" r="2.6" fill="${ORO}"/><circle cx="${B / 2}" cy="${yS + 32}" r="2.6" fill="${ORO}"/>
    <path d="M${w - B / 2} ${yD - 28} c -9 10 9 22 0 34 c -9 10 9 22 0 30" fill="none" stroke="${ORO}" stroke-width="2"/>
    <path d="M${cx - 16} ${h - B / 2} l16 -6 l16 6 l-16 6 z" fill="${ORO}" stroke="${ORO_SCURO}" stroke-width=".7"/>
    <path d="M${cx - 70 - r() * 40} ${h - B / 2} q 20 -8 ${40 + r() * 10} 0" fill="none" stroke="${ORO}" stroke-width="1.6"/>
    <path d="M${cx + 30 + r() * 20} ${h - B / 2} q 20 8 ${40 + r() * 10} 0" fill="none" stroke="${ORO}" stroke-width="1.6"/>
    <g transform="translate(${cx} ${t / 2 + 6})"><circle r="7" fill="#7a1f12" stroke="${ORO}" stroke-width="2"/><circle r="2.4" fill="${ORO}"/></g>`;
  // Fregi agli angoli: quattro diversi, scala e rotazione variate.
  const nomi = Object.keys(FREGI);
  for (let i = nomi.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [nomi[i], nomi[j]] = [nomi[j], nomi[i]]; }
  const angoli = [[0, t, 1, 1], [w, t, -1, 1], [w, h, -1, -1], [0, h, 1, -1]];
  const fregi = angoli.map(([x, y, sx, sy], i) => {
    const s = (1.0 + r() * 0.4) * (i >= 2 ? 0.8 : 1);      // in basso più piccoli: lì ci sono i pulsanti
    return `<g transform="translate(${x} ${y}) scale(${sx * s} ${sy * s})" filter="url(#${k}ombraFregio)">${FREGI[nomi[i]](r)}</g>`;
  }).join('');
  const strappata = strappo(ix + 2, iy + 2, ix + iw - 2, iy + ih - 2, r);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <defs>
      <linearGradient id="${k}oro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e29c"/><stop offset=".35" stop-color="#d4a74a"/><stop offset=".6" stop-color="#9b7230"/><stop offset="1" stop-color="#f0d48a"/></linearGradient>
      <linearGradient id="${k}legnoBase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5e381a"/><stop offset=".5" stop-color="#40240f"/><stop offset="1" stop-color="#2c180a"/></linearGradient>
      <filter id="${k}venaO" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.22" numOctaves="3" seed="${seme % 97}"/><feColorMatrix values="0 0 0 0 .12  0 0 0 0 .06  0 0 0 0 .02  0 0 0 1.8 -.55"/></filter>
      <filter id="${k}venaV" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.22 0.004" numOctaves="3" seed="${(seme >> 3) % 97}"/><feColorMatrix values="0 0 0 0 .12  0 0 0 0 .06  0 0 0 0 .02  0 0 0 1.8 -.55"/></filter>
      <filter id="${k}macchie" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="3" seed="${seme % 53}"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .30  0 0 0 0 .12  0 0 0 1.9 -.70"/></filter>
      <filter id="${k}grana" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .2  0 0 0 0 .1  0 0 0 .35 0"/></filter>
      <filter id="${k}bruciato" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="5"/></filter>
      <filter id="${k}ombraFregio" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.2" stdDeviation="1" flood-color="#000" flood-opacity=".7"/></filter>
      <radialGradient id="${k}perg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#e9d6a8"/><stop offset=".55" stop-color="#dcc08a"/><stop offset="1" stop-color="#b48d52"/></radialGradient>
      <clipPath id="${k}clipLegno"><path d="${esterno}"/></clipPath>
      <clipPath id="${k}clipPerg"><path d="${strappata}"/></clipPath>
    </defs>
    <path d="${esterno}" fill="url(#${k}legnoBase)"/>
    <g clip-path="url(#${k}clipLegno)">
      <rect x="0" y="0" width="${w}" height="${iy}" filter="url(#${k}venaO)"/>
      <rect x="0" y="${iy + ih}" width="${w}" height="${h - iy - ih}" filter="url(#${k}venaO)"/>
      <rect x="0" y="${iy}" width="${B}" height="${ih}" filter="url(#${k}venaV)"/>
      <rect x="${w - B}" y="${iy}" width="${B}" height="${ih}" filter="url(#${k}venaV)"/>
      <path d="M0 ${iy} L${B} ${iy} M${w} ${iy} L${w - B} ${iy} M0 ${iy + ih} L${B} ${iy + ih} M${w} ${iy + ih} L${w - B} ${iy + ih}" stroke="rgba(0,0,0,.5)" stroke-width="1"/>
    </g>
    <path d="${esterno}" fill="none" stroke="#1a0c04" stroke-width="2"/>
    <path d="${filetto}" fill="none" stroke="${ORO}" stroke-width="1.6"/>
    <rect x="${ix - 3}" y="${iy - 3}" width="${iw + 6}" height="${ih + 6}" fill="#1c0e05"/>
    <rect x="${ix - 3}" y="${iy - 3}" width="${iw + 6}" height="${ih + 6}" fill="none" stroke="${ORO}" stroke-width="1.2" opacity=".8"/>
    <path d="${strappata}" fill="url(#${k}perg)"/>
    <g clip-path="url(#${k}clipPerg)">
      <rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" filter="url(#${k}macchie)"/>
      <rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" filter="url(#${k}grana)"/>
      <path d="${strappata}" fill="none" stroke="#5a3410" stroke-width="20" stroke-opacity=".7" filter="url(#${k}bruciato)"/>
    </g>
    <path d="${strappata}" fill="none" stroke="#5a3512" stroke-width=".8" stroke-opacity=".7"/>
    ${intarsi}${fregi}
  </svg>`;
  return { svg, interno: { x: ix, y: iy, w: iw, h: ih } };
}

let _n = 0;
function foglio(w, h, seme, { tipo = 'lettera', usura = 0.3, sigillo = '#8a1a12', iniziale = 'C' } = {}) {
  const r = rng(seme), k = 'fg' + (++_n) + '-';
  const u = Math.max(0, Math.min(1, usura));
  const carta = tipo === 'voce' ? ['#e6dcc0', '#d6c8a2', '#b8a478'] : ['#e8d4a4', '#d6b880', '#a8824a'];
  const m = tipo === 'voce' ? 6 : 6;
  const bordo = strappo(m, m, w - m, h - m, r, tipo === 'voce' ? 0.8 : 0.7 + u * 0.6);
  // pieghe: la lettera è stata piegata in tre, il ritaglio in due a caso
  const pieghe = tipo === 'lettera' ? [h / 3, 2 * h / 3] : tipo === 'voce' ? [h * (0.4 + r() * 0.2)] : [];
  const linee = pieghe.map((y) => `
    <rect x="0" y="${y - 7}" width="${w}" height="7" fill="url(#${k}pO)"/>
    <rect x="0" y="${y}" width="${w}" height="6" fill="url(#${k}pL)"/>`).join('');
  const chiodi = tipo === 'bando' ? [[22, 22], [w - 24, 20], [w / 2, h - 18]].map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="5" fill="#2a1a10"/><circle cx="${x - 1.4}" cy="${y - 1.4}" r="1.6" fill="#8a7a6a"/>
     <path d="M${x} ${y + 5} q 2 8 -1 14" stroke="rgba(60,30,10,.35)" stroke-width="3" fill="none"/>`).join('') : '';
  const cera = tipo === 'voce' ? '' : (() => {
    const cx = tipo === 'bando' ? w - 70 : w / 2, cy = tipo === 'bando' ? h - 62 : h - 44;
    let blob = '';
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, rr = 26 + r() * 6; blob += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `; }
    return `<path d="${blob}Z" fill="${sigillo}" stroke="rgba(0,0,0,.35)" filter="url(#${k}cera)"/>
      <circle cx="${cx}" cy="${cy}" r="17" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>
      <circle cx="${cx}" cy="${cy}" r="17" fill="none" stroke="rgba(255,200,180,.25)" stroke-width="1" transform="translate(-.8 -.8)"/>
      <text x="${cx}" y="${cy + 8}" text-anchor="middle" font-family="UnifrakturMaguntia" font-size="24" fill="rgba(0,0,0,.45)">${iniziale}</text>
      <text x="${cx - .8}" y="${cy + 7.2}" text-anchor="middle" font-family="UnifrakturMaguntia" font-size="24" fill="rgba(255,190,170,.35)">${iniziale}</text>
      ${tipo === 'lettera' ? `<path d="M${cx - 10} ${cy + 24} l-8 26 l10 -6 l4 8 z M${cx + 6} ${cy + 24} l6 24 l-9 -5 l-5 7 z" fill="${sigillo}" opacity=".9"/>` : ''}`;
  })();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <defs>
      <radialGradient id="${k}c" cx=".45" cy=".4" r=".8"><stop offset="0" stop-color="${carta[0]}"/><stop offset=".6" stop-color="${carta[1]}"/><stop offset="1" stop-color="${carta[2]}"/></radialGradient>
      <linearGradient id="${k}pO" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(80,50,20,0)"/><stop offset="1" stop-color="rgba(80,50,20,${0.18 + u * 0.15})"/></linearGradient>
      <linearGradient id="${k}pL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,245,220,${0.35})"/><stop offset="1" stop-color="rgba(255,245,220,0)"/></linearGradient>
      <filter id="${k}m" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${0.012 + r() * 0.006}" numOctaves="3" seed="${seme % 89}"/><feColorMatrix values="0 0 0 0 .42  0 0 0 0 .28  0 0 0 0 .10  0 0 0 ${1.4 + u * 1.2} ${-0.72 + u * 0.12}"/></filter>
      <filter id="${k}g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .2  0 0 0 0 .1  0 0 0 .4 0"/></filter>
      <filter id="${k}b" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${5 + u * 4}"/></filter>
      <filter id="${k}cera" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="1" dy="2" stdDeviation="1.5" flood-opacity=".5"/></filter>
      <filter id="${k}o" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-opacity=".55"/></filter>
      <clipPath id="${k}clip"><path d="${bordo}"/></clipPath>
    </defs>
    <path d="${bordo}" fill="url(#${k}c)" filter="url(#${k}o)"/>
    <g clip-path="url(#${k}clip)">
      <rect width="${w}" height="${h}" filter="url(#${k}m)"/>
      <rect width="${w}" height="${h}" filter="url(#${k}g)"/>
      ${linee}
      <path d="${bordo}" fill="none" stroke="#4a2a0c" stroke-width="${14 + u * 14}" stroke-opacity="${0.45 + u * 0.3}" filter="url(#${k}b)"/>
    </g>
    <path d="${bordo}" fill="none" stroke="#4a2a0c" stroke-width=".7" stroke-opacity=".6"/>
    ${chiodi}${cera}
  </svg>`;
  return svg;
}

/** Mette dietro a `el` (position: relative) uno sfondo SVG rifatto alla misura di `el` quando cambia. */
export function sfondoSvg(el, disegna) {
  const f = document.createElement('div');
  f.className = 'fondo';
  el.prepend(f);
  let w0 = 0, h0 = 0;
  const rifai = () => {
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (!w || !h || (w === w0 && h === h0)) return;
    w0 = w; h0 = h;
    f.innerHTML = disegna(w, h);
  };
  rifai();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(rifai) : null;
  ro?.observe(el);
  return () => ro?.disconnect();
}

// ─── Segni del gioco: un solo vocabolario (luoghi, persone, tipi di scelta) ─────────────────────────────────────────
// Approvato dall'utente sull'anteprima del 07/12/2026. Tracciati SVG in un riquadro 24×24, tratto 1,75 a punte tonde:
// [tracciato del tratto, tracciato pieno]. La carta del cronista li usa come SVG in linea (segnoSvg); la pianta della
// minimappa può disegnarli sul canvas con new Path2D(tracciato) (stessi nomi: ferro, boccale, incudine, croce, spade,
// ampolla, corona, bilancia, pozzo…), così il gioco ha un solo vocabolario.
export const SEGNI = {
  // ── luoghi (come la pianta della minimappa) ──
  ferro: ['M6.5 19 V11 A5.5 5.5 0 0 1 17.5 11 V19 M5 19h3 M16 19h3', ''],
  boccale: ['M6 6h9v13H6z M15 8.5c4 0 4 7 0 7 M8.5 9v7 M12 9v7', ''],
  incudine: ['M10.5 13v4 M7 18h8', 'M3 8h13.5l-2 5H7.5l-1.8-2.2L3 10z'],
  croce: ['M12 3.5v17 M7 8.5h10', ''],
  spade: ['M5 19L19 5 M19 19L5 5 M4.5 14.5l5 5 M19.5 14.5l-5 5 M16 3.5l4.5 4.5 M8 3.5L3.5 8', ''],
  ampolla: ['M10 3.5h4 M10.5 3.5v5 M13.5 3.5v5', 'M10.5 8.5h3l4 4.8a5.5 5.5 0 1 1-11 0z'],
  corona: ['', 'M4 18V8l4.2 4.5L12 5l3.8 7.5L20 8v10z'],
  bilancia: ['M12 4v15 M8 19h8 M4.5 7h15 M6.5 7l-2.5 6 M6.5 7l2.5 6 M17.5 7l-2.5 6 M17.5 7l2.5 6', 'M3.5 13h6a3 3 0 0 1-6 0z M14.5 13h6a3 3 0 0 1-6 0z'],
  pozzo: ['M5 5h14 M7 5v6 M17 5v6 M12 5v3 M5.5 14a6.5 3 0 0 0 13 0 M5.5 14v4.5a6.5 2.5 0 0 0 13 0V14 M5.5 14a6.5 3 0 0 1 13 0', 'M10.5 8h3v3h-3z'],
  monastero: ['M5 20V11l7-5 7 5v9z M12 2.5v4 M10.3 4h3.4 M10 20v-5a2 2 0 0 1 4 0v5', ''],
  mulino: ['M9 20l1.5-8h3L15 20 M12 9L5 4.5 M12 9l7-4.5 M12 9L5.5 15 M12 9l6.5 6', 'M12 9m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0'],
  canile: ['', 'M12 13.5c-3 0-5 2.6-5 4.4 0 1.7 1.6 2.2 2.8 1.6 1.3-.6 3.1-.6 4.4 0 1.2.6 2.8.1 2.8-1.6 0-1.8-2-4.4-5-4.4z M6.3 11.5a1.9 2.4 0 1 0 0.1 0z M17.6 11.5a1.9 2.4 0 1 0 .1 0z M9.6 6.6a1.9 2.5 0 1 0 .1 0z M14.3 6.6a1.9 2.5 0 1 0 .1 0z'],
  falconiera: ['M4 13c4-1 7-4 9-9 1 4 0 7-2 9 3 0 6 1 9 4-4 0-6 0-8 1l-2 3-1-3c-2 0-3.5-1-5-5z', ''],
  segrete: ['M5 4h14v16H5z M9 4v16 M15 4v16 M5 10h14 M5 15h14', ''],
  capanna: ['M3.5 12L12 4l8.5 8 M6 10.5V20h12v-9.5 M10 20v-5h4v5', ''],
  porta: ['M5 20V10a7 7 0 0 1 14 0v10z M12 3v17 M9.5 13.5v1 M14.5 13.5v1', ''],
  // ── persone ──
  popolano: ['M12 8.5m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5', ''],
  mercante: ['M12 7.5m-2.6 0a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0 M5 20c0-3.6 3-6 7-6s7 2.4 7 6', 'M16 13.5l3.5-1 1.5 3-3.5 1.5z'],
  guardia: ['M6.5 12a5.5 6.5 0 0 1 11 0v3h-11z M12 3.5v2.3 M6.5 15l1.5 4.5h8l1.5-4.5 M9.5 12h5', ''],
  prete: ['M12 7.5m-2.6 0a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0 M6 20l2-8h8l2 8z M12 13.5v4.5 M10.3 15.2h3.4', ''],
  signore: ['M12 10m-2.8 0a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0 M5 20.5c0-3.8 3-6 7-6s7 2.2 7 6', 'M8 6.5V3.5l2 1.5 2-2 2 2 2-1.5v3z'],
  // ── tipi di scelta ──
  lavoro: ['M4 20l9-9 M11.5 6.5l6 6', 'M10.5 4.5l3-1.5 7.5 7.5-1.5 3z'],
  commercio: ['M12 4v15 M8 19h8 M4.5 7h15 M6.5 7l-2.5 6 M6.5 7l2.5 6 M17.5 7l-2.5 6 M17.5 7l2.5 6', 'M3.5 13h6a3 3 0 0 1-6 0z M14.5 13h6a3 3 0 0 1-6 0z'],
  riposo: ['', 'M15.5 3.5a8.5 8.5 0 1 0 5 13.2A7 7 0 0 1 15.5 3.5z'],
  cibo: ['M4 11h16a8 7 0 0 1-16 0z M9 20h6 M9 7c0-1.5 1.5-1.5 1.5-3 M13.5 7c0-1.5 1.5-1.5 1.5-3', ''],
  cura: ['M10 3.5h4 M10.5 3.5v5 M13.5 3.5v5 M10.5 8.5l-4 4.8a5.5 5.5 0 1 0 11 0l-4-4.8 M10 15h4 M12 13v4', ''],
  preghiera: ['M9 10h6v10H9z M12 10V7', 'M12 2.5c1.6 1.8 1.8 3.4 0 4.6-1.8-1.2-1.6-2.8 0-4.6z'],
  addestramento: ['M12 3l1.5 3v9h-3V6z M7.5 15h9 M12 15v3.5 M10 20.5h4', ''],
  combattimento: ['M5 19L19 5 M19 19L5 5 M4.5 14.5l5 5 M19.5 14.5l-5 5 M16 3.5l4.5 4.5 M8 3.5L3.5 8', ''],
  dialogo: ['M4 5h16v10h-8l-4.5 4v-4H4z M8 9h8 M8 12h5', ''],
  notizia: ['M7 4h11v13a3 3 0 0 1-3 3H6 M7 4a2 2 0 0 0-2 2v2h2 M6 20a3 3 0 0 0 3-3v-1H3v1a3 3 0 0 0 3 3 M10 8h5 M10 11h5', ''],
  incarico: ['M12 3l6 9-6 9-6-9z', 'M12 8l3.2 4-3.2 4-3.2-4z'],
  denaro: ['M12 12m-7.5 0a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0 M12 12m-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0', ''],
  andarsene: ['M13 4H5v16h8 M10 12h10 M16.5 8.5L20 12l-3.5 3.5', ''],
};
// Colore per tipo: inchiostro bruno; rubrica per incarichi e pericolo; oro per il denaro.
const TINTA_SEGNO = { incarico: 'rubrica', combattimento: 'rubrica', denaro: 'oro' };
/** Un segno come SVG in linea (vuoto se il nome non c'è). */
export function segnoSvg(nome, cls = 'segno') {
  const s = SEGNI[nome];
  if (!s) return '';
  const [tratto, pieno] = s;
  return `<svg class="${cls} t-${TINTA_SEGNO[nome] ?? 'inchiostro'}" viewBox="0 0 24 24" aria-hidden="true">`
    + (pieno ? `<path d="${pieno}" class="p"/>` : '') + (tratto ? `<path d="${tratto}" class="l"/>` : '') + '</svg>';
}
/** Il segno di un edificio (tipo di edifici3d.js, porte della Carta del cronista); «porta» se non ne ha uno suo. */
const SEGNO_EDIFICIO = {
  stalla: 'ferro', scuderia: 'ferro', taverna: 'boccale', foresteria: 'boccale', ospizio: 'boccale', cucina: 'boccale', cantina: 'boccale',
  fabbro: 'incudine', cappella: 'croce', chiesa: 'croce', salaArmi: 'spade', armeria: 'spade', caserma: 'spade', sentinella: 'spade',
  corpoGuardia: 'spade', guaritore: 'ampolla', infermeria: 'ampolla', palazzetto: 'corona', palazzoMinore: 'corona', palazzo: 'corona',
  palazzoMaggiore: 'corona', loggia: 'bilancia', loggiaGrande: 'bilancia', mercato: 'bilancia', merciaio: 'bilancia', pozzo: 'pozzo', cisterna: 'pozzo',
  dormitorio: 'monastero', biblioteca: 'monastero', refettorio: 'monastero', monastero: 'monastero', mulino: 'mulino', canile: 'canile',
  falconiera: 'falconiera', colombaia: 'falconiera', segrete: 'segrete', capanna: 'capanna',
};
export const segnoDiEdificio = (tipo) => SEGNO_EDIFICIO[tipo] ?? 'porta';
// Tipo di una scelta, se i dati non lo dicono (campo `tipo`): prima gli effetti, poi le parole, nell'ordine (la prima che va).
const PAROLE_SCELTA = [
  ['andarsene', /^(esci|andar(sene|tene)|torna|lasciare stare|non ora|non ancora|indietro|arrender|restare al servizio|partire$|chiudi)/i],
  ['combattimento', /(batter|combatt|sfid|attacc|affront|duell|colpir|caricar|assalt|difender)/i],
  ['incarico', /(incaric|consegn|giura|inginocch|richiesta|accettare|rinunciare all)/i],
  ['cibo', /(mangi|minestra|pasto|pane |pane$|cena|zuppa|formaggio|bere|birra|vino|carne)/i],
  ['riposo', /(dormi|ripos|pagliericcio|letto|fienile|sosta|accampa|notte)/i],
  ['cura', /(curar|cure|fascia|ferit|guarir|medic|bende)/i],
  ['preghiera', /(preg|messa|benedi|confess|candel|vespri|elemosin)/i],
  ['addestramento', /(allen|lezion|impar|esercit|addestr|maestro d'armi|scherm)/i],
  ['commercio', /(compr|vend|mercat|bottega|permut|baratt|prezz)/i],
  ['denaro', /(pagar|salda|multa|dono|donar|prestit|debit|riscatt|\bpaga\b)/i],
  ['notizia', /(notizi|voci|novità|bando|racconta|ascoltar)/i],
  ['lavoro', /(lavor|strigli|spal|aiutar|giornata|fatica|braccia|tagliar|raccogli|scaricar|portar|pulir|riparar|mantice)/i],
  ['dialogo', /(chied|parlar|spiegar|domand|convinc|udienza|presentar|salutar|discuter|trattar)/i],
];
/** Il tipo di una scelta: `tipo` esplicito, poi gli effetti (combattimento), poi le parole, poi l'oro speso; o null. */
export function tipoScelta({ tipo, testo = '', effetti = null } = {}) {
  if (tipo) return tipo;
  const eff = Array.isArray(effetti) ? effetti.filter((e) => e && typeof e === 'object') : [];
  if (eff.some((e) => e.type === 'combat')) return 'combattimento';
  const t = String(testo);
  for (const [k, re] of PAROLE_SCELTA) if (re.test(t)) return k;
  if (eff.some((e) => e.type === 'oro' && e.delta < 0)) return 'denaro';
  return null;
}

// ─── Nomi nei testi: chi è chi (richiesta dell'utente, 07/12/2026) ──────────────────────────────────────────────
// Nei testi già scritti (carte, avvisi, diario, Libro) i nomi di casate e persone prendono il colore del legame col
// cavaliere e un piccolo stemma; i luoghi una sottolineatura leggera. Passando il mouse, una scheda di una riga.
// Il riconoscimento è generico: si cercano i nomi esatti dell'elenco che dà il gioco (impostaNomi), qualunque forma
// abbiano, il più lungo prima; un nome che indica due cose diverse non si segna. Si lavora sul DOM appena scritto
// (all'apertura, mai per fotogramma).
let _fonteNomi = null, _vociNomi = new Map(), _schedaNome = null;
/**
 * `fonte()` → [{ chiave, nome, tipo: 'casata'|'persona'|'luogo', legame?: 'alleato'|'neutrale'|'ostile', stemma?: SVG,
 *   scheda: () => string|null, sentito?: () => void, noto?: () => boolean }]. `sentito`: il nome è comparso in un testo letto
 *   (il cavaliere ne ha notizia). `noto()` falso: nome non ancora conosciuto, senza stemmino, colore neutro e senza scheda.
 */
export function impostaNomi(fonte) { _fonteNomi = fonte; }
const _reNome = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NON_SEGNARE = 'svg, script, style, input, textarea, .nome-noto, .senza-nomi';
/** Segna i nomi noti nei testi dentro `radice` (un elemento appena riempito). */
export function annotaNomi(radice) {
  if (!_fonteNomi || !radice) return;
  const voci = _fonteNomi() ?? [];
  const perNome = new Map();
  for (const v of voci) {
    if (!v?.nome || v.nome.length < 3) continue;
    const g = perNome.get(v.nome);
    perNome.set(v.nome, g === undefined ? v : g && g.chiave === v.chiave ? g : null);   // null: ambiguo
  }
  const nomi = [...perNome].filter(([, v]) => v).map(([n]) => n).sort((a, b) => b.length - a.length);
  _vociNomi = new Map(voci.map((v) => [v.chiave, v]));
  if (!nomi.length) return;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${nomi.map(_reNome).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const testi = [];
  const w = document.createTreeWalker(radice, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(NON_SEGNARE) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim().length >= 3) testi.push(n);
  const sentiti = new Set();
  for (const n of testi) {
    const s = n.nodeValue;
    re.lastIndex = 0;
    if (!re.test(s)) continue;
    re.lastIndex = 0;
    const f = document.createDocumentFragment();
    let da = 0;
    for (const m of s.matchAll(re)) {
      const v = perNome.get(m[0]);
      if (m.index > da) f.append(s.slice(da, m.index));
      // Un nome che il cavaliere non conosceva ancora (v.noto() falso): colore neutro, niente stemmino (G3, 08/12/2026).
      const ignoto = typeof v.noto === 'function' && !v.noto();
      const legame = ignoto ? 'neutrale' : v.legame;
      const sp = document.createElement('span');
      sp.className = `nome-noto ${v.tipo}${legame ? ` l-${legame}` : ''}`;
      sp.dataset.chiave = v.chiave;
      // Lo stemma accanto, se il testo non ne ha già uno subito prima (righe del diario con lo stemma).
      const giaStemma = m.index === 0 && n.previousSibling?.nodeName?.toLowerCase() === 'svg';
      sp.innerHTML = `${v.stemma && !giaStemma && !ignoto ? `<span class="stemmino">${v.stemma}</span>` : ''}${_esc(m[0])}`;
      f.append(sp);
      da = m.index + m[0].length;
      sentiti.add(v);
    }
    if (da < s.length) f.append(s.slice(da));
    n.replaceWith(f);
  }
  for (const v of sentiti) v.sentito?.();
  _ascoltaSchede();
}
/** La scheda di una riga sotto il mouse (una sola, per tutta la pagina). */
function _ascoltaSchede() {
  if (_schedaNome) return;
  _schedaNome = document.createElement('div');
  _schedaNome.className = 'scheda-nome';
  _schedaNome.hidden = true;
  document.body.appendChild(_schedaNome);
  const posa = (e) => {
    const r = _schedaNome.getBoundingClientRect();
    const x = Math.min(window.innerWidth - r.width - 8, e.clientX + 14), y = e.clientY + 18 + r.height > window.innerHeight ? e.clientY - r.height - 10 : e.clientY + 18;
    _schedaNome.style.left = `${Math.max(8, x)}px`;
    _schedaNome.style.top = `${Math.max(8, y)}px`;
  };
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest?.('.nome-noto');
    const v = t && _vociNomi.get(t.dataset.chiave);
    if (!v || (typeof v.noto === 'function' && !v.noto())) { _schedaNome.hidden = true; return; }
    let riga = '';
    try { riga = v.scheda?.() ?? ''; } catch { riga = ''; }
    _schedaNome.innerHTML = `<b>${v.stemma ? `<span class="stemmino">${v.stemma}</span>` : ''}${_esc(t.textContent)}</b>${riga ? ` · ${_esc(riga)}` : ''}`;
    _schedaNome.className = `scheda-nome${v.legame ? ` l-${v.legame}` : ''}`;
    _schedaNome.hidden = false;
    posa(e);
  });
  document.addEventListener('mousemove', (e) => { if (!_schedaNome.hidden) posa(e); });
  document.addEventListener('mousedown', () => { _schedaNome.hidden = true; }, true);
}

// ─── Miniature (richiesta dell'utente, 21/12/2026): vignette dei lavori in stile miniatura di codice medievale ──────
// Disegnate via codice in SVG: colori pieni (azzurro, vermiglio, ocra, verde), contorni d'inchiostro, cornice d'oro e
// d'azzurro. Una vignetta per famiglia di lavori (FAMIGLIE_LAVORO); si disegna una volta, poi cambia solo la luce
// (luceVignetta: cielo, velo della notte, sole o luna, bagliore di fuochi e candele), pochi attributi per fotogramma.
export const FAMIGLIE_LAVORO = {
  campi: 'Campi e greggi', stalla: 'Stalla', forgia: 'Forgia', taverna: 'Taverna e pasto', preghiera: 'Preghiera',
  sonno: 'Sonno', guardia: 'Guardia', scrittura: 'Scrittura e lettere', cure: 'Cure', caccia: 'Caccia',
  pesante: 'Lavori pesanti', strada: 'Strada e sosta',
};
// Parole che dicono la famiglia (nel titolo e nelle frasi del racconto), nell'ordine in cui si provano.
const PAROLE_LAVORO = [
  ['sonno', /\b(notte|dorm|letto|pagliericc|giacigli|sonno|riposi fino)/i],
  ['forgia', /\b(forg|fabbr|incud|martell|mantic|ferr[oi] rovent|ferrar)/i],
  ['stalla', /\b(stall|cavall|strigl|fien|scuder|letame|biada|zocc)/i],
  ['cure', /\b(cur[ae]|medic|ferit|guarit|unguent|bend|malat|infermi)/i],
  ['scrittura', /\b(scriv|scritt|letter[ae]|copi[ae]|pergamen|conti\b|inchiostr|legger|libr[oi]|registr)/i],
  ['guardia', /\b(guardi|ronda|sentinell|mura\b|turno|vedett|scort)/i],
  ['caccia', /\b(cacci|selvaggin|cerv|lepr|trappol|braccon|arco\b|frecc)/i],
  ['campi', /\b(camp[oi]|miet|semin|arat|vendemm|raccolt|grano|ort[oi]\b|zapp|pecor|gregg|ovil|pascol|mulin|macin|vign)/i],
  ['preghiera', /\b(preg|messa|veglia d'armi|altare|cappell|chiesa|salm|confess|pieve|benedi)/i],
  ['taverna', /\b(tavern|oste\b|boccal|minestr|pasto|cena|mangi|cucin|tavol|vino|birra|piatt)/i],
  ['pesante', /\b(legn[ae]|spacc|caric|scaric|pietr|sacc|trasport|scav|facchin|cava\b|botti|tronch)/i],
  ['strada', /\b(strad|viaggi|cammin|sost[ae]|riposa|all'ombra)/i],
];
const FAMIGLIA_EDIFICIO = {
  stalla: 'stalla', scuderia: 'stalla', fabbro: 'forgia', taverna: 'taverna', foresteria: 'taverna', ospizio: 'taverna', cucina: 'taverna',
  cantina: 'taverna', refettorio: 'taverna', cappella: 'preghiera', chiesa: 'preghiera', monastero: 'preghiera', dormitorio: 'sonno',
  capanna: 'sonno', biblioteca: 'scrittura', palazzetto: 'scrittura', palazzoMinore: 'scrittura', palazzo: 'scrittura', palazzoMaggiore: 'scrittura',
  loggia: 'scrittura', loggiaGrande: 'scrittura', guaritore: 'cure', infermeria: 'cure', caserma: 'guardia', sentinella: 'guardia',
  corpoGuardia: 'guardia', salaArmi: 'guardia', armeria: 'forgia', mercato: 'pesante', merciaio: 'pesante', mulino: 'campi',
  canile: 'caccia', falconiera: 'caccia', colombaia: 'caccia', pozzo: 'pesante', cisterna: 'pesante',
};
/**
 * La famiglia di un lavoro raccontato: `famiglia` se data; altrimenti le parole del sonno, poi le parole della scelta
 * fatta (`scelta`: il testo dell'opzione), poi l'edificio, poi le altre parole (titolo prima delle frasi); senza indizi,
 * una notte intera è sonno e il resto è strada.
 */
export function famigliaLavoro({ famiglia = null, scelta = '', titolo = '', frasi = [], edificio = null, ore = 0 } = {}) {
  if (famiglia && FAMIGLIE_LAVORO[famiglia]) return famiglia;
  const testi = [String(titolo), (frasi ?? []).join(' ')];
  if ([scelta, ...testi].some((t) => PAROLE_LAVORO[0][1].test(t))) return 'sonno';
  for (const [k, re] of PAROLE_LAVORO) if (re.test(scelta)) return k;   // la scelta fatta dice il lavoro meglio del luogo
  if (edificio && FAMIGLIA_EDIFICIO[edificio]) return FAMIGLIA_EDIFICIO[edificio];
  for (const t of testi) for (const [k, re] of PAROLE_LAVORO) if (re.test(t)) return k;
  return ore >= 6 ? 'sonno' : 'strada';
}
/** Durata del racconto per un lavoro di `ore` ore (decisa dall'utente): 4 s fino a 1 h, 10 s a 3 h, al più 12 s. */
export const durataLavoro = (ore) => (ore <= 1 ? 4000 : ore <= 3 ? 4000 + (ore - 1) * 3000 : Math.min(12000, 10000 + (ore - 3) * 400));

// Colori della miniatura.
const M = { inchiostro: '#2a1a0e', oro: '#c9a24a', azzurro: '#2c4f8a', vermiglio: '#b23a1e', ocra: '#c08a2e', verde: '#3d6b35',
  verdeChiaro: '#6d8a3e', bruno: '#6b4426', legno: '#8a5a32', pietra: '#8e8676', pietraScura: '#5a5048', carne: '#e7c39a', bianco: '#efe4c8',
  paglia: '#d9b45a', fuoco: '#e8692a', fiamma: '#f6cf3a', notte: '#0b1430' };
const _f = (v) => (+v).toFixed(1);
// Una figura (stile miniatura: testa tonda, veste a campana, contorno d'inchiostro). Pose: piedi, chino, ginocchio, seduto, disteso.
function figuraMin(x, y, s = 1, { veste = M.vermiglio, posa = 'piedi', braccio = null } = {}) {
  const k = (v) => _f(v * s);
  const st = `stroke="${M.inchiostro}" stroke-width="1.4" stroke-linejoin="round"`;
  if (posa === 'disteso') {
    return `<g transform="translate(${_f(x)} ${_f(y)})"><path d="M0 0 h${k(46)} q${k(6)} 0 ${k(6)} -${k(6)} h-${k(52)} z" fill="${veste}" ${st}/>`
      + `<circle cx="${k(-6)}" cy="${k(-6)}" r="${k(6)}" fill="${M.carne}" ${st}/></g>`;
  }
  const alto = posa === 'ginocchio' ? 22 : posa === 'seduto' ? 20 : 30, chino = posa === 'chino' ? 9 : 0;
  const corpo = posa === 'ginocchio'
    ? `M${k(-8)} 0 L${k(-6)} -${k(alto)} L${k(6)} -${k(alto)} L${k(10)} -${k(8)} L${k(18)} 0 Z`
    : posa === 'seduto' ? `M${k(-7)} 0 L${k(-6)} -${k(alto)} L${k(6)} -${k(alto)} L${k(8)} -${k(6)} L${k(18)} -${k(6)} L${k(18)} 0 Z`
    : `M${k(-9)} 0 L${k(-6 + chino)} -${k(alto)} L${k(6 + chino)} -${k(alto)} L${k(9)} 0 Z`;
  const tx = chino * 1.3, ty = alto + 7;
  const br = braccio ? `<path d="${braccio(k, tx)}" fill="none" stroke="${M.inchiostro}" stroke-width="${_f(1.8 * s)}" stroke-linecap="round"/>` : '';
  return `<g transform="translate(${_f(x)} ${_f(y)})"><path d="${corpo}" fill="${veste}" ${st}/>`
    + `<circle cx="${k(tx)}" cy="-${k(ty)}" r="${k(6.5)}" fill="${M.carne}" ${st}/>${br}</g>`;
}
const finestra = (x, y, w, h, cielo) => `<path d="M${x} ${y + h} V${y + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2} V${y + h} Z" fill="url(#${cielo})" stroke="${M.inchiostro}" stroke-width="1.6"/>`
  + `<path d="M${x + w / 2} ${y + 4} V${y + h} M${x} ${y + h * 0.62} H${x + w}" stroke="${M.inchiostro}" stroke-width="1.2"/>`;
const fiammella = (x, y, s = 1) => `<path class="fiamma" d="M${_f(x)} ${_f(y)} q${_f(-4 * s)} ${_f(-6 * s)} 0 ${_f(-13 * s)} q${_f(4 * s)} ${_f(7 * s)} 0 ${_f(13 * s)} z" fill="${M.fiamma}" stroke="${M.fuoco}" stroke-width="1"/>`;
const albero = (x, y, s = 1) => `<rect x="${_f(x - 3 * s)}" y="${_f(y - 26 * s)}" width="${_f(6 * s)}" height="${_f(26 * s)}" fill="${M.bruno}" stroke="${M.inchiostro}" stroke-width="1.2"/>`
  + `<circle cx="${_f(x)}" cy="${_f(y - 36 * s)}" r="${_f(16 * s)}" fill="${M.verde}" stroke="${M.inchiostro}" stroke-width="1.4"/>`
  + `<circle cx="${_f(x - 7 * s)}" cy="${_f(y - 40 * s)}" r="${_f(5 * s)}" fill="${M.verdeChiaro}"/>`;
// Le scene: ciascuna ritorna { esterno (il cielo pieno o solo dalla finestra), svg, bagliore: [[x, y, r]] (fuochi e candele) }.
const SCENE = {
  campi: (c) => ({ esterno: true, svg: `<path d="M8 128 Q70 104 140 120 T352 112 V150 H8 Z" fill="${M.verdeChiaro}" stroke="${M.inchiostro}" stroke-width="1.2"/>`
    + `<rect x="8" y="140" width="344" height="52" fill="${M.ocra}"/>`
    + [0, 1, 2, 3, 4].map((i) => `<path d="M8 ${150 + i * 9} Q180 ${144 + i * 9} 352 ${150 + i * 9}" stroke="${M.bruno}" stroke-width="1.2" fill="none"/>`).join('')
    + [60, 92, 270, 300].map((x) => `<path d="M${x} 150 L${x + 8} 122 L${x + 16} 150 Z" fill="${M.paglia}" stroke="${M.inchiostro}" stroke-width="1.2"/><path d="M${x + 3} 136 H${x + 13}" stroke="${M.bruno}" stroke-width="2"/>`).join('')
    + figuraMin(190, 168, 1.25, { veste: M.azzurro, posa: 'chino', braccio: (k) => `M${k(10)} -${k(20)} q${k(14)} ${k(6)} ${k(14)} ${k(16)} q${k(-6)} ${k(-2)} ${k(-10)} ${k(4)}` }) }),
  stalla: (c) => ({ esterno: true, svg: `<rect x="8" y="150" width="344" height="42" fill="${M.paglia}"/>`
    + `<path d="M20 150 V84 L80 58 L140 84 V150 Z" fill="${M.legno}" stroke="${M.inchiostro}" stroke-width="1.6"/><path d="M56 150 V104 H104 V150" fill="${M.bruno}" stroke="${M.inchiostro}" stroke-width="1.4"/>`
    + [94, 106, 118, 130].map((y) => `<path d="M20 ${y} H56 M104 ${y} H140" stroke="${M.bruno}" stroke-width="1"/>`).join('')
    + `<g stroke="${M.inchiostro}" stroke-width="1.6" stroke-linejoin="round"><path d="M188 150 V128 M196 150 V130 M250 150 V128 M258 150 V130" stroke-width="4" stroke-linecap="round"/>`
    + `<ellipse cx="222" cy="118" rx="40" ry="15" fill="${M.bianco}"/><path d="M248 110 L258 82 L270 82 L266 120 Z" fill="${M.bianco}"/>`
    + `<path d="M256 84 L284 94 L282 104 L262 98 Z" fill="${M.bianco}"/><path d="M260 82 l2 -8 l5 7" fill="${M.bianco}"/><path d="M182 112 q-12 10 -8 26" fill="none" stroke-width="3"/>`
    + `<path d="M256 84 q-4 14 -8 24" fill="none" stroke="${M.bruno}" stroke-width="3"/></g>`
    + figuraMin(312, 168, 1.2, { veste: M.vermiglio, braccio: (k) => `M${k(-4)} -${k(22)} l${k(-14)} ${k(-4)}` }) }),
  forgia: (c) => ({ esterno: false, bagliore: [[92, 128, 70]], svg: `<rect x="8" y="8" width="344" height="184" fill="${M.pietraScura}"/>`
    + finestra(250, 26, 52, 70, c) + `<rect x="8" y="160" width="344" height="32" fill="${M.bruno}"/>`
    + `<path d="M40 160 V100 H146 V160 Z" fill="${M.pietra}" stroke="${M.inchiostro}" stroke-width="1.6"/><path d="M54 130 H132 V160 H54 Z" fill="${M.inchiostro}"/>`
    + `<path d="M64 158 q8 -26 16 -8 q6 -22 14 -2 q8 -18 14 4 q6 -12 12 6 Z" fill="${M.fuoco}"/><path d="M76 158 q6 -16 12 -2 q6 -12 12 2 Z" fill="${M.fiamma}"/>`
    + `<path d="M168 160 l6 -18 h-14 v-10 h52 q-4 10 -16 10 h-6 l6 18 Z" fill="${M.inchiostro}"/>`
    + figuraMin(236, 172, 1.3, { veste: M.bruno, braccio: (k) => `M${k(-4)} -${k(24)} l${k(-12)} ${k(-16)} m${k(-4)} ${k(-4)} l${k(-8)} ${k(6)} l${k(5)} ${k(5)} z` }) }),
  taverna: (c) => ({ esterno: false, bagliore: [[300, 140, 60], [150, 112, 26]], svg: `<rect x="8" y="8" width="344" height="184" fill="${M.legno}"/>`
    + [40, 80, 120].map((y) => `<path d="M8 ${y} H352" stroke="${M.bruno}" stroke-width="1"/>`).join('') + finestra(40, 24, 50, 66, c)
    + `<rect x="8" y="160" width="344" height="32" fill="${M.bruno}"/>`
    + `<path d="M270 160 V108 H340 V160 Z" fill="${M.pietra}" stroke="${M.inchiostro}" stroke-width="1.6"/><path d="M282 160 q8 -24 16 -6 q6 -18 14 -2 q6 -14 14 8 Z" fill="${M.fuoco}"/>`
    + `<rect x="96" y="128" width="130" height="8" fill="${M.bruno}" stroke="${M.inchiostro}" stroke-width="1.4"/><path d="M106 136 V160 M216 136 V160" stroke="${M.inchiostro}" stroke-width="4"/>`
    + `<path d="M120 128 q12 10 24 0 Z" fill="${M.bianco}" stroke="${M.inchiostro}" stroke-width="1.2"/><rect x="168" y="114" width="12" height="14" fill="${M.ocra}" stroke="${M.inchiostro}" stroke-width="1.2"/>`
    + `<ellipse cx="200" cy="125" rx="12" ry="4" fill="${M.paglia}" stroke="${M.inchiostro}" stroke-width="1"/>` + fiammella(150, 126, 0.8)
    + figuraMin(238, 160, 1.2, { veste: M.azzurro, posa: 'seduto' }) }),
  preghiera: (c) => ({ esterno: false, bagliore: [[160, 104, 34], [216, 104, 34]], svg: `<rect x="8" y="8" width="344" height="184" fill="${M.pietra}"/>`
    + finestra(40, 24, 34, 80, c) + finestra(286, 24, 34, 80, c) + `<rect x="8" y="160" width="344" height="32" fill="${M.pietraScura}"/>`
    + `<rect x="150" y="116" width="76" height="44" fill="${M.bianco}" stroke="${M.inchiostro}" stroke-width="1.6"/><path d="M150 124 H226" stroke="${M.vermiglio}" stroke-width="4"/>`
    + `<path d="M188 74 V112 M176 86 H200" stroke="${M.oro}" stroke-width="5" stroke-linecap="round"/>`
    + `<rect x="157" y="104" width="6" height="12" fill="${M.bianco}" stroke="${M.inchiostro}"/><rect x="213" y="104" width="6" height="12" fill="${M.bianco}" stroke="${M.inchiostro}"/>`
    + fiammella(160, 104, 0.6) + fiammella(216, 104, 0.6) + figuraMin(110, 176, 1.25, { veste: M.vermiglio, posa: 'ginocchio', braccio: (k, tx) => `M${k(tx + 4)} -${k(16)} l${k(8)} ${k(-6)}` }) }),
  sonno: (c) => ({ esterno: false, bagliore: [[260, 118, 22]], svg: `<rect x="8" y="8" width="344" height="184" fill="${M.legno}"/>`
    + finestra(150, 22, 56, 70, c) + `<rect x="8" y="160" width="344" height="32" fill="${M.bruno}"/>`
    + `<rect x="60" y="138" width="150" height="16" fill="${M.paglia}" stroke="${M.inchiostro}" stroke-width="1.4"/><path d="M60 154 V164 M210 154 V164" stroke="${M.inchiostro}" stroke-width="4"/>`
    + figuraMin(84, 138, 1.25, { veste: M.azzurro, posa: 'disteso' }) + `<path d="M96 138 q50 -14 112 0 Z" fill="${M.vermiglio}" stroke="${M.inchiostro}" stroke-width="1.2"/>`
    + `<rect x="252" y="118" width="16" height="10" fill="${M.bianco}" stroke="${M.inchiostro}"/><path d="M246 128 H274" stroke="${M.inchiostro}" stroke-width="3"/>` + fiammella(260, 118, 0.6) }),
  guardia: (c) => ({ esterno: true, bagliore: [[110, 78, 40]], svg: `<rect x="8" y="150" width="344" height="42" fill="${M.verdeChiaro}"/>`
    + `<path d="M8 150 V96 ${[0, 1, 2, 3, 4, 5].map((i) => `H${30 + i * 36} V84 H${48 + i * 36} V96`).join(' ')} H230 V150 Z" fill="${M.pietra}" stroke="${M.inchiostro}" stroke-width="1.6"/>`
    + `<path d="M230 150 V60 H252 V50 H266 V60 H280 V50 H294 V60 H300 V150 Z" fill="${M.pietra}" stroke="${M.inchiostro}" stroke-width="1.6"/><path d="M258 90 v14" stroke="${M.inchiostro}" stroke-width="5"/>`
    + `<path d="M110 92 V80" stroke="${M.bruno}" stroke-width="4"/>` + fiammella(110, 80, 1)
    + figuraMin(170, 96, 1.2, { veste: M.azzurro, braccio: (k) => `M${k(8)} -${k(18)} l${k(4)} 0 M${k(12)} ${k(4)} V-${k(50)} l${k(-4)} ${k(8)} m${k(4)} ${k(-8)} l${k(4)} ${k(8)}` }) }),
  scrittura: (c) => ({ esterno: false, bagliore: [[120, 108, 34]], svg: `<rect x="8" y="8" width="344" height="184" fill="${M.pietra}"/>`
    + finestra(262, 24, 52, 70, c) + `<rect x="8" y="160" width="344" height="32" fill="${M.bruno}"/>`
    + `<path d="M140 160 V128 M220 160 V128" stroke="${M.inchiostro}" stroke-width="5"/><path d="M128 128 L232 116 V124 L128 136 Z" fill="${M.legno}" stroke="${M.inchiostro}" stroke-width="1.4"/>`
    + `<path d="M150 124 L206 118 L204 108 L150 114 Z" fill="${M.bianco}" stroke="${M.inchiostro}" stroke-width="1.2"/>`
    + [0, 1, 2].map((i) => `<path d="M156 ${117 - i * 2.5} L198 ${112 - i * 2.5}" stroke="${M.inchiostro}" stroke-width=".7"/>`).join('')
    + `<rect x="112" y="108" width="14" height="10" fill="${M.bianco}" stroke="${M.inchiostro}"/><path d="M106 118 H132" stroke="${M.inchiostro}" stroke-width="3"/>` + fiammella(119, 108, 0.6)
    + figuraMin(248, 160, 1.2, { veste: M.vermiglio, posa: 'seduto', braccio: (k) => `M${k(-2)} -${k(16)} l${k(-26)} ${k(-8)} l${k(-4)} ${k(-12)}` }) }),
  cure: (c) => ({ esterno: false, bagliore: [[300, 112, 26]], svg: `<rect x="8" y="8" width="344" height="184" fill="${M.legno}"/>`
    + finestra(40, 22, 50, 66, c) + `<rect x="8" y="160" width="344" height="32" fill="${M.bruno}"/>`
    + [140, 170, 200].map((x) => `<path d="M${x} 20 v14" stroke="${M.inchiostro}"/><path d="M${x - 6} 34 q6 14 12 0 Z" fill="${M.verde}" stroke="${M.inchiostro}" stroke-width="1"/>`).join('')
    + `<rect x="110" y="142" width="140" height="12" fill="${M.paglia}" stroke="${M.inchiostro}" stroke-width="1.4"/>` + figuraMin(132, 142, 1.2, { veste: M.bianco, posa: 'disteso' })
    + figuraMin(272, 172, 1.2, { veste: M.verde, posa: 'ginocchio', braccio: (k) => `M${k(-2)} -${k(16)} l${k(-12)} ${k(2)}` })
    + `<path d="M248 150 q6 8 12 0 Z" fill="${M.bianco}" stroke="${M.inchiostro}"/><rect x="292" y="112" width="14" height="10" fill="${M.bianco}" stroke="${M.inchiostro}"/>` + fiammella(299, 112, 0.6) }),
  caccia: (c) => ({ esterno: true, svg: `<rect x="8" y="148" width="344" height="44" fill="${M.verde}"/>`
    + [40, 96, 300, 336].map((x, i) => albero(x, 150 + (i % 2) * 6, 1.1 + (i % 2) * 0.2)).join('')
    + `<g stroke="${M.inchiostro}" stroke-width="1.4" stroke-linejoin="round"><path d="M226 152 V132 M234 152 V134 M262 152 V132 M270 152 V134" stroke-width="3.5" stroke-linecap="round"/>`
    + `<ellipse cx="248" cy="124" rx="28" ry="11" fill="${M.ocra}"/><path d="M270 120 L282 100 L292 104 L284 114 Z" fill="${M.ocra}"/>`
    + `<path d="M284 100 l-4 -14 m2 8 l-8 -4 M288 100 l6 -12 m-3 6 l8 -2" fill="none" stroke-width="1.8"/></g>`
    + figuraMin(150, 170, 1.25, { veste: M.verdeChiaro, braccio: (k) => `M${k(6)} -${k(26)} q${k(14)} ${k(-14)} 0 ${k(-26)} M${k(6)} -${k(26)} q${k(14)} ${k(14)} 0 ${k(26)} M${k(6)} -${k(52)} V0` }) }),
  pesante: (c) => ({ esterno: true, svg: `<rect x="8" y="150" width="344" height="42" fill="${M.ocra}"/>`
    + `<path d="M40 150 l10 -22 h34 l12 22 Z M58 128 l8 -18 h22 l8 18 Z" fill="${M.pietra}" stroke="${M.inchiostro}" stroke-width="1.6"/>`
    + `<rect x="236" y="116" width="96" height="22" fill="${M.legno}" stroke="${M.inchiostro}" stroke-width="1.6"/><circle cx="256" cy="146" r="14" fill="none" stroke="${M.inchiostro}" stroke-width="4"/>`
    + `<circle cx="312" cy="146" r="14" fill="none" stroke="${M.inchiostro}" stroke-width="4"/><path d="M256 132 V160 M242 146 H270 M312 132 V160 M298 146 H326" stroke="${M.inchiostro}" stroke-width="1.6"/>`
    + figuraMin(170, 170, 1.3, { veste: M.vermiglio, posa: 'chino' }) + `<ellipse cx="178" cy="122" rx="18" ry="10" fill="${M.paglia}" stroke="${M.inchiostro}" stroke-width="1.4"/>` }),
  strada: (c, variante) => ({ esterno: true, svg: `<path d="M8 122 Q90 96 180 116 T352 104 V150 H8 Z" fill="${M.verdeChiaro}" stroke="${M.inchiostro}" stroke-width="1.2"/>`
    + `<path d="M276 106 v-16 h6 v-6 h6 v6 h6 v-10 h8 v10 h6 v16 Z" fill="${M.pietra}" stroke="${M.inchiostro}" stroke-width="1.2"/>`
    + `<rect x="8" y="140" width="344" height="52" fill="${M.verde}"/><path d="M120 192 Q170 160 240 142 T340 132" stroke="${M.paglia}" stroke-width="20" fill="none"/>`
    + albero(52, 152, 1) + figuraMin(160, 172, 1.25, { veste: M.azzurro, posa: variante === 'sosta' ? 'seduto' : 'piedi', braccio: (k) => `M${k(8)} -${k(20)} l${k(6)} ${k(-4)} M${k(16)} ${k(2)} V-${k(44)}` }) }),
};
// Luce dell'ora: [ora, cielo alto, cielo basso, velo della notte (0–1)].
const LUCE = [[0, '#0d1530', '#1d2648', 0.62], [4.5, '#141c3c', '#2a2a4c', 0.55], [6, '#e9a07a', '#f3d7a0', 0.16], [8, '#8fb6dc', '#dde9ee', 0],
  [12, '#6fa0d8', '#cfe2ee', 0], [16.5, '#86aed6', '#e6e6d8', 0], [18.5, '#d9774a', '#f2c27a', 0.14], [20, '#4a3a6a', '#b8705a', 0.34],
  [21.5, '#121a3a', '#2a2a50', 0.56], [24, '#0d1530', '#1d2648', 0.62]];
const _rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const _mix = (a, b, t) => `rgb(${_rgb(a).map((v, i) => Math.round(v + (_rgb(b)[i] - v) * t)).join(',')})`;
function luceDi(ora) {
  const o = ((ora % 24) + 24) % 24;
  let i = 0;
  while (i < LUCE.length - 2 && LUCE[i + 1][0] <= o) i++;
  const [o0, a0, b0, v0] = LUCE[i], [o1, a1, b1, v1] = LUCE[i + 1], t = (o - o0) / Math.max(1e-6, o1 - o0);
  return { alto: _mix(a0, a1, t), basso: _mix(b0, b1, t), velo: v0 + (v1 - v0) * t, giorno: o >= 6 && o < 19.5, o };
}
let _vignette = 0;
/**
 * Una vignetta animabile: { svg (stringa), luce(el, ora) } — luce() aggiorna solo cielo, velo, astro e bagliori.
 * `famiglia`: una di FAMIGLIE_LAVORO; `variante`: 'sosta' (strada, la figura seduta).
 */
export function vignettaLavoro(famiglia, variante = null) {
  const id = `vg${++_vignette}`, cielo = `${id}-c`;
  const scena = (SCENE[famiglia] ?? SCENE.strada)(cielo, variante);
  const W = 360, H = 200;
  const bagliori = (scena.bagliore ?? []).map(([x, y, r], i) => `<circle class="bagliore" cx="${x}" cy="${y}" r="${r}" fill="url(#${id}-b)" data-i="${i}"/>`).join('');
  const svg = `<svg class="vignetta" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>
      <linearGradient id="${cielo}" x1="0" y1="0" x2="0" y2="1"><stop class="c-alto" offset="0"/><stop class="c-basso" offset="1"/></linearGradient>
      <radialGradient id="${id}-b"><stop offset="0" stop-color="#ffcf6a" stop-opacity=".75"/><stop offset="1" stop-color="#ffcf6a" stop-opacity="0"/></radialGradient>
      <clipPath id="${id}-k"><rect x="8" y="8" width="${W - 16}" height="${H - 16}"/></clipPath></defs>
    <g clip-path="url(#${id}-k)">
      ${scena.esterno ? `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" fill="url(#${cielo})"/><circle class="astro" r="11" stroke="${M.inchiostro}" stroke-width="1.2"/>` : ''}
      ${scena.svg}
      <rect class="velo" x="8" y="8" width="${W - 16}" height="${H - 16}" fill="${M.notte}"/>
      ${bagliori}
    </g>
    <rect x="5" y="5" width="${W - 10}" height="${H - 10}" fill="none" stroke="${M.oro}" stroke-width="5"/>
    <rect x="9.5" y="9.5" width="${W - 19}" height="${H - 19}" fill="none" stroke="${M.azzurro}" stroke-width="2"/>
    ${[[5, 5], [W - 5, 5], [5, H - 5], [W - 5, H - 5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${M.vermiglio}" stroke="${M.oro}" stroke-width="2"/>`).join('')}
  </svg>`;
  return {
    svg, famiglia: SCENE[famiglia] ? famiglia : 'strada',
    /** La luce di `ora` (0–24): pochi attributi, nessun ridisegno della scena. */
    luce(el, ora) {
      const L = luceDi(ora), q = (s) => el.querySelector(s);
      q('.c-alto')?.setAttribute('stop-color', L.alto);
      q('.c-basso')?.setAttribute('stop-color', L.basso);
      q('.velo')?.setAttribute('opacity', _f(L.velo * (scena.esterno ? 1 : 0.85)));
      el.querySelectorAll('.bagliore').forEach((b) => b.setAttribute('opacity', _f(0.35 + L.velo * 1.1)));
      const a = q('.astro');
      if (a) {
        // Il sole va da sinistra a destra fra le 6 e le 19,5; la luna di notte, più bassa.
        const t = L.giorno ? (L.o - 6) / 13.5 : (((L.o - 19.5) + 24) % 24) / 10.5;
        a.setAttribute('cx', _f(30 + t * 300));
        a.setAttribute('cy', _f(L.giorno ? 70 - Math.sin(t * Math.PI) * 44 : 56 - Math.sin(t * Math.PI) * 22));
        a.setAttribute('fill', L.giorno ? M.fiamma : M.bianco);
      }
    },
  };
}
/** Candela che si consuma (0 → intera, 1 → consumata), con le tacche delle ore. */
export function candelaSvg() {
  return `<svg class="candela" viewBox="0 0 40 200" aria-hidden="true">
    <rect class="cera" x="13" y="40" width="14" height="140" fill="${M.bianco}" stroke="${M.inchiostro}" stroke-width="1.4"/>
    ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M13 ${60 + i * 20} h4" stroke="${M.vermiglio}" stroke-width="1.4"/>`).join('')}
    <g class="fiamma-candela"><path d="M20 38 q-6 -10 0 -22 q6 12 0 22 z" fill="${M.fiamma}" stroke="${M.fuoco}" stroke-width="1"/></g>
    <path d="M6 180 H34 L30 190 H10 Z" fill="${M.oro}" stroke="${M.inchiostro}" stroke-width="1.4"/></svg>`;
}
/** La candela al punto `f` (0–1): la cera si abbassa, la fiamma la segue. */
export function consumaCandela(el, f) {
  const c = el.querySelector('.cera'), fi = el.querySelector('.fiamma-candela');
  const alto = 140 * (1 - 0.85 * Math.min(1, Math.max(0, f)));
  if (c) { c.setAttribute('y', _f(180 - alto)); c.setAttribute('height', _f(alto)); }
  if (fi) fi.setAttribute('transform', `translate(0 ${_f(140 - alto)})`);
}
/** Il sigillo di ceralacca che marca l'esito. */
export const SIGILLO = `<svg class="sigillo" viewBox="0 0 60 60" aria-hidden="true"><path d="M30 3 C42 2 46 9 52 12 C58 20 57 26 57 32 C58 42 52 47 46 52 C39 58 33 57 27 57 C17 58 11 52 7 45 C2 37 3 29 4 23 C6 14 13 8 20 5 C24 3 27 3 30 3 Z" fill="#9a1d10" stroke="#5a0e06" stroke-width="1.5"/>`
  + `<circle cx="30" cy="30" r="16" fill="none" stroke="#d65a3a" stroke-width="2"/><path d="M30 18 V42 M20 28 H40" stroke="#f0b090" stroke-width="3" stroke-linecap="round"/></svg>`;

// Ritratti per mestiere (richiesta dell'utente, 21/12/2026): chi ti riceve, in cima alla carta della porta o della
// persona. Una miniatura per mestiere, uguale per tutti quelli dello stesso mestiere: busto su fondo a losanghe, veste,
// copricapo e l'attributo del mestiere. Disegnata una volta e tenuta (stringa SVG).
const RITRATTI = {
  oste: { veste: M.bruno, fondo: M.vermiglio, capo: 'nudo', grembiule: M.bianco, attributo: 'boccale' },
  fabbro: { veste: M.pietraScura, fondo: M.azzurro, capo: 'nudo', grembiule: M.legno, attributo: 'martello', barba: true },
  stalliere: { veste: M.verdeChiaro, fondo: M.vermiglio, capo: 'berretto', berretto: M.bruno, attributo: 'ferro' },
  guaritore: { veste: M.verde, fondo: M.azzurro, capo: 'cappuccio', cappuccio: M.verde, attributo: 'ampolla' },
  chierico: { veste: M.inchiostro, fondo: M.oro, capo: 'tonsura', attributo: 'croce', collo: M.bianco },
  frate: { veste: M.bruno, fondo: M.verde, capo: 'cappuccio', cappuccio: M.bruno, attributo: 'rosario' },
  maestroArmi: { veste: M.pietraScura, fondo: M.vermiglio, capo: 'nudo', attributo: 'spada', barba: true, maglia: true },
  armaiolo: { veste: M.bruno, fondo: M.azzurro, capo: 'cuffia', attributo: 'scudo', maglia: true },
  mercante: { veste: M.vermiglio, fondo: M.azzurro, capo: 'cappello', berretto: M.azzurro, attributo: 'borsa' },
  mugnaio: { veste: M.bianco, fondo: M.ocra, capo: 'berretto', berretto: M.bianco, attributo: 'sacco' },
  guardia: { veste: M.azzurro, fondo: M.vermiglio, capo: 'elmo', attributo: 'lancia', maglia: true },
  signore: { veste: M.azzurro, fondo: M.oro, capo: 'corona', attributo: 'pergamena', barba: true, collo: M.vermiglio },
  popolano: { veste: M.ocra, fondo: M.verde, capo: 'nudo', attributo: null },
};
// Chi ti riceve, per tipo di edificio (le porte importanti; le altre senza ritratto).
const RITRATTO_EDIFICIO = {
  taverna: 'oste', ospizio: 'frate', foresteria: 'frate', cucina: 'oste', cantina: 'oste', fabbro: 'fabbro', stalla: 'stalliere',
  scuderia: 'stalliere', guaritore: 'guaritore', infermeria: 'frate', cappella: 'chierico', chiesa: 'chierico', monastero: 'frate',
  dormitorio: 'frate', refettorio: 'frate', biblioteca: 'frate', salaArmi: 'maestroArmi', armeria: 'armaiolo', loggia: 'mercante',
  loggiaGrande: 'mercante', mercato: 'mercante', merciaio: 'mercante', mulino: 'mugnaio', caserma: 'guardia', corpoGuardia: 'guardia',
  sentinella: 'guardia', palazzetto: 'signore', palazzoMinore: 'signore', palazzo: 'signore', palazzoMaggiore: 'signore',
};
export const ritrattoDiEdificio = (tipo) => RITRATTO_EDIFICIO[tipo] ?? null;
const _ritratti = new Map();
/** Il ritratto di un mestiere (stringa SVG, la stessa per tutti quelli del mestiere); null se il mestiere non ne ha. */
export function ritrattoSvg(ruolo) {
  const R = RITRATTI[ruolo];
  if (!R) return null;
  if (_ritratti.has(ruolo)) return _ritratti.get(ruolo);
  const id = `rt-${ruolo}`, st = `stroke="${M.inchiostro}" stroke-width="1.6" stroke-linejoin="round"`;
  const W = 90, H = 110;
  // Fondo a losanghe (diaspro) come nei codici; busto, collo, testa.
  let s = `<svg class="ritratto" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>
    <pattern id="${id}-f" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="12" height="12" fill="${R.fondo}"/><path d="M0 0 H12 M0 0 V12" stroke="${M.oro}" stroke-width="1" opacity=".55"/></pattern>
    <clipPath id="${id}-k"><path d="M8 102 V30 A37 22 0 0 1 82 30 V102 Z"/></clipPath></defs>
    <g clip-path="url(#${id}-k)"><rect width="${W}" height="${H}" fill="url(#${id}-f)"/>`;
  s += `<path d="M10 106 C12 84 26 76 45 76 C64 76 78 84 80 106 Z" fill="${R.veste}" ${st}/>`;
  if (R.maglia) s += `<path d="M20 90 Q45 80 70 90" fill="none" stroke="${M.pietra}" stroke-width="5" stroke-dasharray="2 2"/>`;
  if (R.grembiule) s += `<path d="M30 80 H60 L64 106 H26 Z" fill="${R.grembiule}" ${st}/>`;
  if (R.collo) s += `<path d="M36 77 Q45 84 54 77" fill="none" stroke="${R.collo}" stroke-width="4"/>`;
  s += `<rect x="40" y="66" width="10" height="12" fill="${M.carne}" ${st}/>`
    + `<ellipse cx="45" cy="52" rx="15" ry="18" fill="${M.carne}" ${st}/>`
    + `<path d="M38 50 h3 M49 50 h3" stroke="${M.inchiostro}" stroke-width="1.8" stroke-linecap="round"/>`
    + `<path d="M45 52 l-2 7 h3" fill="none" stroke="${M.inchiostro}" stroke-width="1.2"/><path d="M40 63 q5 3 10 0" fill="none" stroke="${M.vermiglio}" stroke-width="1.4"/>`;
  if (R.barba) s += `<path d="M31 56 Q33 72 45 74 Q57 72 59 56 Q52 64 45 64 Q38 64 31 56 Z" fill="${M.bruno}" ${st}/>`;
  const capo = {
    nudo: `<path d="M30 48 Q30 30 45 30 Q60 30 60 48 Q56 38 45 38 Q34 38 30 48 Z" fill="${M.bruno}" ${st}/>`,
    tonsura: `<path d="M30 50 Q30 32 45 32 Q60 32 60 50 Q58 44 56 42 Q45 46 34 42 Q32 44 30 50 Z" fill="${M.bruno}" ${st}/><ellipse cx="45" cy="35" rx="8" ry="3" fill="${M.carne}"/>`,
    berretto: `<path d="M28 44 Q30 26 45 26 Q62 26 63 42 Q50 36 28 44 Z" fill="${R.berretto}" ${st}/>`,
    cappello: `<path d="M24 40 Q45 30 66 40 Q60 34 56 24 H34 Q30 34 24 40 Z" fill="${R.berretto}" ${st}/><path d="M56 26 q10 -10 16 -4" fill="none" stroke="${M.bianco}" stroke-width="3"/>`,
    cappuccio: `<path d="M24 72 Q22 30 45 28 Q68 30 66 72 Q60 56 60 46 Q58 36 45 36 Q32 36 30 46 Q30 56 24 72 Z" fill="${R.cappuccio}" ${st}/>`,
    cuffia: `<path d="M28 56 Q26 30 45 30 Q64 30 62 56 Q60 42 45 40 Q30 42 28 56 Z" fill="${M.pietra}" ${st}/>`,
    elmo: `<path d="M26 44 Q28 24 45 24 Q62 24 64 44 Z" fill="${M.pietra}" ${st}/><path d="M20 44 H70" stroke="${M.inchiostro}" stroke-width="3"/>`,
    corona: `<path d="M30 40 Q30 32 45 32 Q60 32 60 40 Z" fill="${M.bruno}" ${st}/><path d="M30 34 L32 22 L38 30 L45 20 L52 30 L58 22 L60 34 Z" fill="${M.oro}" ${st}/>`,
  }[R.capo] ?? '';
  s += capo;
  const attr = {
    boccale: `<rect x="62" y="80" width="12" height="16" fill="${M.ocra}" ${st}/><path d="M74 84 q6 4 0 9" fill="none" stroke="${M.inchiostro}" stroke-width="1.6"/><path d="M62 82 h12" stroke="${M.bianco}" stroke-width="3"/>`,
    martello: `<path d="M68 104 L74 74" stroke="${M.legno}" stroke-width="4"/><rect x="66" y="68" width="18" height="9" fill="${M.pietraScura}" ${st} transform="rotate(14 75 72)"/>`,
    ferro: `<path d="M64 98 v-12 a8 8 0 0 1 16 0 v12" fill="none" stroke="${M.pietra}" stroke-width="4"/>`,
    ampolla: `<path d="M68 82 h6 v5 q6 4 6 10 q0 6 -9 6 q-9 0 -9 -6 q0 -6 6 -10 Z" fill="${M.azzurro}" ${st}/>`,
    croce: `<path d="M45 84 V100 M39 90 H51" stroke="${M.oro}" stroke-width="3.5" stroke-linecap="round"/>`,
    rosario: `<path d="M36 80 Q45 96 54 80" fill="none" stroke="${M.oro}" stroke-width="2" stroke-dasharray="1 3" stroke-linecap="round"/>`,
    spada: `<path d="M70 106 V66" stroke="${M.pietra}" stroke-width="4"/><path d="M62 76 H78" stroke="${M.oro}" stroke-width="3.5"/>`,
    scudo: `<path d="M62 82 H80 V92 Q80 102 71 106 Q62 102 62 92 Z" fill="${M.vermiglio}" ${st}/><path d="M71 84 V104" stroke="${M.oro}" stroke-width="2"/>`,
    borsa: `<path d="M64 88 q8 -6 14 0 l2 12 h-18 Z" fill="${M.legno}" ${st}/><circle cx="71" cy="86" r="2" fill="${M.oro}"/>`,
    sacco: `<path d="M62 106 q-2 -16 6 -22 l4 -4 l4 4 q8 6 6 22 Z" fill="${M.paglia}" ${st}/>`,
    lancia: `<path d="M72 108 V40" stroke="${M.legno}" stroke-width="3"/><path d="M72 30 l-4 12 h8 Z" fill="${M.pietra}" ${st}/>`,
    pergamena: `<rect x="60" y="84" width="20" height="14" rx="2" fill="${M.bianco}" ${st}/><path d="M64 89 h12 M64 93 h9" stroke="${M.inchiostro}" stroke-width=".8"/>`,
  }[R.attributo] ?? '';
  s += attr + `</g><path d="M8 102 V30 A37 22 0 0 1 82 30 V102 Z" fill="none" stroke="${M.oro}" stroke-width="4"/>`
    + `<path d="M11.5 99 V31 A33.5 19 0 0 1 78.5 31 V99 Z" fill="none" stroke="${M.azzurro}" stroke-width="1.4"/>`
    + `<path d="M4 102 H86 V108 H4 Z" fill="${M.oro}" ${st}/></svg>`;
  _ritratti.set(ruolo, s);
  return s;
}

/**
 * Carta del cronista (G1, passo 2): pergamena in una cornice intagliata, al centro dello schermo sopra la scena ferma.
 * Mostra un titolo, un testo (con iniziale miniata), righe di cronaca (esito) e una lista di pulsanti tematici; un
 * pulsante non disponibile resta visibile, sbiadito, con il requisito. Tasti: 1–9 scelgono, Esc chiude.
 * @param {{ onApri?: () => void, onChiudi?: () => void }} [opzioni]
 */
export function creaCartaCronista(opzioni = {}) {
  let el = null, contenuto = null, scelte = [], stacca = null, semeCornice = 0;
  let segnoAttuale = null;                        // il segno del luogo o della persona: resta per le carte che seguono
  let segnoPronto = null;                         // segna(): il segno della prossima carta aperta subito dopo (stesso giro)
  let ritrattoAttuale = null, ritrattoPronto = null;   // il ritratto di chi ti riceve (ritrattoSvg): resta come il segno
  let obbligata = false;                          // carta da cui si esce solo scegliendo (giuramento): Esc ed E non chiudono
  function chiudi() {
    if (!el) return;
    stacca?.();
    el.remove();
    el = null;
    scelte = [];
    segnoAttuale = null; ritrattoAttuale = null;
    opzioni.onChiudi?.();
  }
  /**
   * @param {{ titolo: string, testo?: string, righe?: string[], nota?: string,
   *   tabelle?: { titolo: string, vuota?: string, righe: { nome: string, info?: string, prezzo?: string,
   *     azione?: string, disponibile?: boolean, etichetta?: string, scegli?: () => void }[] }[],
   *   opzioni: { testo: string, etichetta?: string, disponibile?: boolean, stemma?: string, tipo?: string, effetti?: object[],
   *     primaria?: boolean, scegli: () => void }[], segno?: string|null, ritratto?: string|null }} c
   *   ritratto: il mestiere di chi ti riceve (ritrattoSvg), in cima alla carta; resta per le carte successive come il segno.
   *   primaria: il pulsante principale (pieno, ben visibile; Invio lo sceglie).
   *   segno: il segno del luogo o della persona (SEGNI), che resta per le carte successive finché la carta non si chiude;
   *   tipo della scelta (SEGNI): se manca lo si deduce (tipoScelta).
   *   stemma: SVG già pronto, generato dal gioco (fazioni.js blasoneSVG), davanti al testo della scelta.
   *   tabelle: elenchi con un pulsante per riga (mercato, zaino), dopo la nota e prima delle scelte.
   *   obbligata: Esc ed E non chiudono la carta, si esce solo con una scelta.
   */
  function mostra(c) {
    const nuova = !el;
    obbligata = !!c.obbligata;
    if (!el) {
      el = document.createElement('div');
      el.className = `carta-cronista${opzioni.classe ? ` ${opzioni.classe}` : ''}`;
      contenuto = document.createElement('div');
      contenuto.className = 'contenuto';
      el.appendChild(contenuto);
      document.body.appendChild(el);
      semeCornice = semeDaTesto(c.titolo);
      stacca = sfondoSvg(el, (w, h) => cornice(w, h, semeCornice).svg);
    }
    scelte = c.opzioni.filter((o) => o.disponibile !== false);
    el.classList.toggle('larga', !!c.tabelle?.length);
    let n = 0;
    if (c.segno !== undefined) segnoAttuale = c.segno;
    else if (nuova && segnoPronto) segnoAttuale = segnoPronto;
    segnoPronto = null;
    if (c.ritratto !== undefined) ritrattoAttuale = c.ritratto;
    else if (nuova && ritrattoPronto) ritrattoAttuale = ritrattoPronto;
    ritrattoPronto = null;
    const ritratto = ritrattoAttuale ? ritrattoSvg(ritrattoAttuale) : null;
    el.classList.toggle('con-ritratto', !!ritratto);
    const intestazione = segnoAttuale && SEGNI[segnoAttuale] ? `<span class="segno-luogo">${segnoSvg(segnoAttuale, 'segno grande')}</span>` : '';
    contenuto.innerHTML = (ritratto ? `<div class="ritratto-box">${ritratto}</div>` : '')
      + `<div class="titolo">${intestazione}${_esc(c.titolo)}</div><div class="fregio"></div>`
      + (c.testo ? `<div class="testo${/^[A-Za-zÀ-ÿ]/.test(c.testo) ? ' miniata' : ''}">${_esc(c.testo)}</div>` : '')
      + (c.righe?.length ? `<div class="righe">${c.righe.map((r) => `<div>${_esc(r)}</div>`).join('')}</div>` : '')
      + (c.nota ? `<div class="nota">${_esc(c.nota)}</div>` : '')
      + (c.tabelle ?? []).map((t, ti) => `<div class="tabella"><div class="tt">${_esc(t.titolo)}</div>`
        + (t.righe.length ? t.righe.map((r, ri) => {
          const ok = r.disponibile !== false;
          return `<div class="voce${ok ? '' : ' spenta'}"><span class="nome">${_esc(r.nome)}`
            + `${r.info ? `<i>${_esc(r.info)}</i>` : ''}</span><span class="prezzo">${_esc(r.prezzo ?? '')}</span>`
            + (r.azione ? `<button type="button" data-t="${ti}" data-r="${ri}"${ok ? '' : ' disabled'}`
              + `${!ok && r.etichetta ? ` title="${_esc(r.etichetta)}"` : ''}>${_esc(r.azione)}</button>` : '<span></span>')
            + '</div>';
        }).join('') : `<div class="vuota">${_esc(t.vuota ?? '—')}</div>`) + '</div>').join('')
      + `<div class="scelte">${c.opzioni.map((o, i) => {
        const ok = o.disponibile !== false;
        const tipo = tipoScelta(o);
        return `<button type="button" data-i="${i}"${o.primaria ? ' class="primaria"' : ''}${ok ? '' : ' disabled'}><span class="n">${ok ? ++n : '·'}</span>`
          + (tipo ? segnoSvg(tipo) : '<span class="segno"></span>')
          + `${o.stemma ?? ''}<span>${_esc(o.testo)}${o.etichetta && !ok ? ` <span class="req">${_esc(o.etichetta)}</span>` : ''}</span></button>`;
      }).join('')}</div>`;
    annotaNomi(contenuto);
    contenuto.querySelectorAll('.scelte button').forEach((b) => b.addEventListener('click', () => c.opzioni[+b.dataset.i].scegli()));
    contenuto.querySelectorAll('.tabella button').forEach((b) => b.addEventListener('click',
      () => c.tabelle[+b.dataset.t].righe[+b.dataset.r].scegli?.()));
    if (nuova) opzioni.onApri?.();
  }
  /** Tasti mentre la carta è aperta: true se il tasto è stato usato. */
  function tasto(e) {
    if (!el) return false;
    if (avanzaRacconto) {                          // racconto in corso: Spazio, Invio o Esc lo completano / lo chiudono
      if (['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(e.code)) { e.preventDefault?.(); avanzaRacconto(); }
      return true;
    }
    if (e.code === 'Escape' && !obbligata) { chiudi(); return true; }
    const m = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (m) { scelte[+m[2] - 1]?.scegli(); return true; }
    // Invio: la scelta principale (primaria), se la carta ne ha una (riquadro del viaggio: «Parti»).
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { const p = scelte.find((o) => o.primaria); if (p) { e.preventDefault?.(); p.scegli(); return true; } }
    return obbligata;
  }

  // ─── Racconto (richiesta dell'utente, novembre 2026; rallentato il 21/12/2026): tra una scelta che fa passare ore o
  // cambia qualcosa e il suo esito, la pergamena racconta. In cima la vignetta del lavoro (miniatura per famiglia) con la
  // candela che si consuma; la luce della vignetta segue l'ora che passa e le ore canoniche scorrono una a una col loro
  // nome; il testo compare riga per riga, come una cronaca; l'esito (il registro dei cambiamenti) solo alla fine, marcato
  // dal sigillo. Durata secondo le ore del lavoro (durataLavoro: 4 s fino a 1 h, 10 s a 3 h, al più 12 s). I primi 2 s
  // non si saltano; poi un clic (o Spazio, Invio) completa e il secondo va avanti. Resta fermo finché non si preme
  // «Continua» (solo con `chiudeDaSolo` sparisce dopo una breve sosta). Gli effetti sono già applicati.
  let avanzaRacconto = null;
  const NON_SALTARE = 2000;                  // ms dall'inizio in cui il racconto non si salta (deciso dall'utente)
  /**
   * @param {{ titolo: string, frasi: string[], ore?: { da: string, a: string }, registro: { testo: string, segno?: 'piu'|'meno' }[],
   *   famiglia?: string, variante?: string, tempo?: { da: number, ore: number },
   *   durata?: number, chiudeDaSolo?: boolean, alTempo?: (f: number) => void }} r
   *   famiglia: la vignetta (FAMIGLIE_LAVORO); tempo: ora d'inizio (0–24) e ore trascorse, per la luce e le ore canoniche;
   *   durata: ms dell'animazione; chiudeDaSolo: dopo una breve sosta si chiude senza «Continua»
   * @returns {Promise<void>}
   */
  function racconta(r) {
    return new Promise((risolvi) => {
      const nuova = !el;
      if (!el) {
        el = document.createElement('div');
        el.className = `carta-cronista${opzioni.classe ? ` ${opzioni.classe}` : ''}`;
        contenuto = document.createElement('div');
        contenuto.className = 'contenuto';
        el.appendChild(contenuto);
        document.body.appendChild(el);
        semeCornice = semeDaTesto(r.titolo);
        stacca = sfondoSvg(el, (w, h) => cornice(w, h, semeCornice).svg);
      }
      el.classList.remove('larga', 'con-ritratto');
      scelte = [];
      const da = r.tempo?.da ?? 12, oreLavoro = Math.max(0, r.tempo?.ore ?? 0), passa = oreLavoro > 0.05;
      const vig = vignettaLavoro(r.famiglia ?? 'strada', r.variante);
      // Le ore canoniche toccate dal lavoro, in ordine (al più otto: un giorno intero).
      const canoniche = [{ nome: ORE_CANONICHE_DI(da), da: 0 }];
      for (let b = Math.floor((da - 6) / 3) * 3 + 9; b - da <= oreLavoro && canoniche.length < 8; b += 3) canoniche.push({ nome: ORE_CANONICHE_DI(b % 24), da: (b - da) / Math.max(oreLavoro, 1e-6) });
      contenuto.innerHTML = `<div class="titolo">${_esc(r.titolo)}</div><div class="fregio"></div>`
        + `<div class="scena-lavoro"><div class="vignetta-box">${vig.svg}</div>${passa ? `<div class="candela-box">${candelaSvg()}</div>` : ''}</div>`
        + (passa ? `<div class="ore-canoniche">${canoniche.map((c) => `<span>${_esc(c.nome)}</span>`).join('<i>·</i>')}</div>` : '')
        + (r.ore ? `<div class="ore-racconto"><span>${_esc(r.ore.da)}</span><i><b></b></i><span>${_esc(r.ore.a)}</span></div>` : '')
        + `<div class="cronaca">${r.frasi.filter(Boolean).map((p) => `<p>${_esc(p)}</p>`).join('')}</div>`
        + `<div class="esito">${SIGILLO}<div class="registro">${r.registro.map((v) => `<div class="${v.segno ?? ''}">${_esc(v.testo)}</div>`).join('')}</div></div>`
        + (r.chiudeDaSolo ? '<div class="avanti">clic, Spazio o Invio per continuare</div>'
          : '<div class="avanti"><button type="button" class="continua">Continua</button><span>o Spazio, Invio</span></div>');
      annotaNomi(contenuto);
      if (nuova) opzioni.onApri?.();
      const durata = Math.max(600, r.durata ?? 8000);
      // Tempi: le ore passano nell'80 % (luce, candela, ore canoniche), le righe nel 75 %, l'esito dall'85 %; poi sosta.
      const vEl = contenuto.querySelector('.vignetta'), cEl = contenuto.querySelector('.candela');
      const ore = [...contenuto.querySelectorAll('.ore-canoniche span')], righe = [...contenuto.querySelectorAll('.cronaca p')];
      const registro = [...contenuto.querySelectorAll('.registro div')], esito = contenuto.querySelector('.esito');
      const barra = contenuto.querySelector('.ore-racconto b');
      const t0 = performance.now(), sosta = 1600;
      let finito = false, raf = 0, timer = 0, ultimaLuce = -1;
      const passo = (f) => {
        const ft = Math.min(1, f / 0.8), ora = da + ft * oreLavoro;
        const q = Math.round(ora * 12) / 12;                 // la luce cambia a passi di 5 minuti di gioco
        if (q !== ultimaLuce) { ultimaLuce = q; vig.luce(vEl, q); }
        if (cEl) consumaCandela(cEl, ft);
        if (barra) barra.style.width = `${ft * 100}%`;
        r.alTempo?.(ft);
        let su = 0;
        canoniche.forEach((c, i) => { if (ft >= c.da) su = i; });
        ore.forEach((s, i) => { s.classList.toggle('su', i === su); s.classList.toggle('passata', i < su); });
        righe.forEach((p, i) => p.classList.toggle('scritta', f >= (i / Math.max(1, righe.length)) * 0.75));
        esito.classList.toggle('vista', f >= 0.85);
        registro.forEach((d, i) => d.classList.toggle('vista', f >= 0.85 + (i / Math.max(1, registro.length)) * 0.15));
      };
      const chiudiRacconto = () => {
        cancelAnimationFrame(raf); clearTimeout(timer);
        avanzaRacconto = null;
        el?.removeEventListener('click', clic);
        risolvi();
      };
      const completa = () => {
        finito = true; cancelAnimationFrame(raf); passo(1);
        contenuto.querySelector('.avanti')?.classList.add('vista');
        clearTimeout(timer);
        if (r.chiudeDaSolo) timer = setTimeout(chiudiRacconto, sosta);
      };
      const ciclo = () => {
        const f = Math.min(1, (performance.now() - t0) / durata);
        passo(f);
        if (f >= 1) completa(); else raf = requestAnimationFrame(ciclo);
      };
      // Il primo pezzo non si salta: Spazio, Invio o un clic portano alla fine solo dopo NON_SALTARE ms.
      avanzaRacconto = () => (finito ? chiudiRacconto() : performance.now() - t0 >= NON_SALTARE ? completa() : null);
      const clic = () => avanzaRacconto?.();
      el.addEventListener('click', clic);
      passo(0);
      raf = requestAnimationFrame(ciclo);
    });
  }
  /**
   * Il segno (SEGNI) e il ritratto (mestiere, RITRATTI) della carta che si apre subito dopo, in questo stesso giro: porte,
   * persone ed eventi li ereditano.
   */
  function segna(nome, ritratto = null) {
    segnoPronto = nome ?? null; ritrattoPronto = ritratto ?? null;
    setTimeout(() => { segnoPronto = null; ritrattoPronto = null; }, 0);   // se nessuna carta si apre (uno scontro), non restano
  }
  return { mostra, chiudi, tasto, racconta, segna, get aperta() { return !!el; }, get inRacconto() { return !!avanzaRacconto; } };
}

// ─── Meridiana (richiesta dell'utente, novembre 2026): in alto a sinistra, il momento del giorno ──────────────────
// Una tavoletta di pietra, sul modello delle meridiane canoniche medievali incise sulle chiese: il bordo è scheggiato e
// la superficie granulosa (l'irregolarità sta nella pietra), ma il disegno è dritto e leggibile [rivisto con l'utente:
// la versione sbilenca sembrava un graffito rupestre]: base orizzontale, semicerchio regolare, raggi incisi, soli stilizzati
// sulle ore canoniche (I Prima, III Terza, VI Sesta, IX Nona, XII Vespri), un piolo la cui ombra indica l'ora.
// Sotto, in orizzontale, l'ora canonica e l'orario «circa». Scatta a passi fissi (mezz'ora di gioco), non scorre di
// continuo. Di notte la pietra è al buio e mostra una luna. Scheggiature fisse (seme costante).
// [ora, raggio del sole, colore]: dall'alba pallida al mezzogiorno pieno, al tramonto rossiccio.
// [ora (dopo mezzanotte + 24), raggio, fase]: le lune del notturnale.
const LUNE_NOTTURNALE = [[21, 6, 'crescente'], [24, 7, 'piena'], [27, 6, 'calante']];
const SOLI_MERIDIANA = [[6, 3.2, '#d9a066'], [9, 4.6, '#e8b440'], [12, 6.2, '#f6cf3a'], [15, 4.6, '#e8b440'], [18, 3.2, '#d98a4a']];
export function creaMeridiana(contenitore) {
  const el = document.createElement('div');
  el.className = 'meridiana';
  el.hidden = true;
  const r = rng(77017);
  const j = (a) => (r() - 0.5) * 2 * a;
  const W = 220, H = 128, cx = W / 2, cy = 104, R = 62;
  const ang = (h) => Math.PI * (1 - (h - 6) / 15);           // 6 → sinistra, 21 → destra
  const pt = (h, rr) => [cx + Math.cos(ang(h)) * rr, cy - Math.sin(ang(h)) * rr];
  const f = (v) => v.toFixed(1);
  // Lastra: rettangolo con il bordo scheggiato (punti ogni ~12 px con piccoli scarti, qualche scheggia più profonda).
  const m = 4, pts = [];
  const lato = (x0, y0, x1, y1, nx, ny) => {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 12);
    for (let k = 0; k < n; k++) {
      const t = k / n, d = r() * 2.2 + (r() < 0.12 ? 3 + r() * 3 : 0);
      pts.push([x0 + (x1 - x0) * t + nx * d, y0 + (y1 - y0) * t + ny * d]);
    }
  };
  lato(m, m, W - m, m, 0, 1); lato(W - m, m, W - m, H - m, -1, 0); lato(W - m, H - m, m, H - m, 0, -1); lato(m, H - m, m, m, 1, 0);
  const bordo = 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L') + ' Z';
  // Quadrante: semicerchio e base dritti; raggi a ogni ora e mezza, i canonici più lunghi e più marcati.
  const [ax0, ay0] = pt(6, R), [ax1, ay1] = pt(21, R);
  const arco = `M${f(ax0)} ${f(ay0)} A${R} ${R} 0 0 1 ${f(ax1)} ${f(ay1)}`;
  const base = `M${f(cx - R - 6)} ${cy} H${f(cx + R + 6)}`;
  let raggi = '';
  for (let h = 6; h <= 21; h += 1.5) {
    const canonica = (h - 6) % 3 === 0, [x0, y0] = pt(h, 12), [x1, y1] = pt(h, canonica ? R : R - 14);
    raggi += `<path d="M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)}" class="${canonica ? 'forte' : ''}"/>`;
  }
  // Al posto dei numeri, soli stilizzati (richiesta dell'utente): piccoli e pallidi all'alba e al tramonto, grandi e
  // luminosi a mezzogiorno. Un disco con otto raggi, come intarsiato nella pietra.
  const soli = SOLI_MERIDIANA.map(([h, rs, col]) => {
    const [x, y] = pt(h, R + 16);                           // fuori dal semicerchio, come attorno a un quadrante
    let raggiSole = '';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a);
      raggiSole += `M${f(x + c * rs * 1.35)} ${f(y + s2 * rs * 1.35)} L${f(x + c * rs * 1.95)} ${f(y + s2 * rs * 1.95)} `;
    }
    return `<g class="sole"><path d="${raggiSole}" stroke="${col}" stroke-width="${f(Math.max(1.2, rs * 0.32))}"/>`
      + `<circle cx="${f(x)}" cy="${f(y)}" r="${rs}" fill="${col}"/></g>`;
  }).join('');
  // Notturnale (richiesta dell'utente): di notte il semicerchio si ribalta verso il basso, specchiato (12/12/2026): da
  // Compieta (21, a destra, dove la meridiana del giorno finisce) a Prima (6, a sinistra, dove ricomincia) passando per
  // Mattutino (mezzanotte) in fondo, così giorno e notte sono un solo giro in senso orario; tacche ogni ora e mezza, lune
  // al posto dei soli (falce a Compieta e a Lodi, piena a mezzanotte); l'indice indica l'ora.
  const ncy = 26, angN = (h) => -Math.PI * (h - 21) / 9;   // 21 → destra, 30 (= 6) → sinistra, passando in basso
  const ptN = (h, rr) => [cx + Math.cos(angN(h)) * rr, ncy - Math.sin(angN(h)) * rr];
  let raggiN = '';
  for (let h = 21; h <= 30; h += 1.5) {
    const canonica = (h - 21) % 3 === 0, [x0, y0] = ptN(h, 12), [x1, y1] = ptN(h, canonica ? R : R - 14);
    raggiN += `<path d="M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)}" class="${canonica ? 'forte' : ''}"/>`;
  }
  const lune = LUNE_NOTTURNALE.map(([h, rl, fase]) => {
    const [x, y] = ptN(h, R + 15);
    if (fase === 'piena') return `<circle cx="${f(x)}" cy="${f(y)}" r="${rl}" class="disco"/>`;
    // Falce: mezzo cerchio esterno e, a ritroso, mezza ellisse più stretta dalla stessa parte (crescente a destra).
    const est = fase === 'crescente' ? 1 : 0;
    return `<path class="disco" d="M${f(x)} ${f(y - rl)} A${rl} ${rl} 0 0 ${est} ${f(x)} ${f(y + rl)} A${f(rl * 0.45)} ${rl} 0 0 ${1 - est} ${f(x)} ${f(y - rl)} Z"/>`;
  }).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H + 26}" aria-hidden="true">
      <defs>
        <linearGradient id="mer-pietra" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8b0a0"/><stop offset="1" stop-color="#8e8676"/></linearGradient>
        <filter id="mer-grana" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 .25  0 0 0 0 .23  0 0 0 0 .2  0 0 0 .9 -.25"/></filter>
        <filter id="mer-macchie" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .32  0 0 0 0 .22  0 0 0 1.4 -.6"/></filter>
        <filter id="mer-sfuma" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.2"/></filter>
        <clipPath id="mer-taglio"><path d="${bordo}"/></clipPath>
      </defs>
      <path class="pietra" d="${bordo}"/>
      <g clip-path="url(#mer-taglio)"><rect width="${W}" height="${H}" filter="url(#mer-macchie)"/><rect width="${W}" height="${H}" filter="url(#mer-grana)"/></g>
      <path class="orlo" d="${bordo}"/>
      <g class="giorno">
        <g class="incisioni"><path d="${arco}"/><path d="${base}"/>${raggi}</g>
        <g class="soli">${soli}</g>
        <path class="ombra" d="M${cx} ${cy}"/>
        <circle class="piolo" cx="${cx}" cy="${cy}" r="4"/>
      </g>
      <g class="notturno">
        <g class="incisioni"><path d="M${f(cx - R)} ${ncy} A${R} ${R} 0 0 0 ${f(cx + R)} ${ncy}"/><path d="M${f(cx - R - 6)} ${ncy} H${f(cx + R + 6)}"/>${raggiN}</g>
        <g class="lune">${lune}</g>
        <path class="indice" d="M${cx} ${ncy}"/>
        <circle class="piolo" cx="${cx}" cy="${ncy}" r="4"/>
      </g>
      <text class="testo" x="${cx}" y="${H + 19}"></text>
    </svg>`;
  contenitore.appendChild(el);
  const ombra = el.querySelector('.ombra'), indice = el.querySelector('.indice'), testo = el.querySelector('.testo');
  let ultima = null;
  /** ora: 0–24 (con i decimali); passo: ore di gioco per scatto (0,5 = mezz'ora). */
  function aggiorna(ora, passo = 0.5) {
    const o = Math.floor(ora / passo) * passo;
    if (o === ultima) return;
    ultima = o;
    const notte = o < 6 || o >= 21;
    el.classList.toggle('notte', notte);
    if (!notte) {
      // Lancetta giallo-arancio che indica l'ora (richiesta dell'utente: un indicatore chiaro, non un'ombra realistica).
      const [x, y] = pt(o, R - 2);
      ombra.setAttribute('d', `M${cx} ${cy} L${f(x)} ${f(y)}`);
    } else {
      // Notturnale: una lancetta argento, come quella arancio del giorno, indica l'ora della notte.
      const on = o < 6 ? o + 24 : o, [x, y] = ptN(on, R - 2);
      indice.setAttribute('d', `M${cx} ${ncy} L${f(x)} ${f(y)}`);
    }
    const h = Math.floor(o), mezza = o - h >= 0.5;
    const quando = h === 0 ? 'mezzanotte' : h === 12 ? 'mezzogiorno' : h === 1 || h === 13 ? "l'una" : `le ${h}`;
    testo.textContent = `${ORE_CANONICHE_DI(o)} · ${h === 0 || h === 12 ? '' : 'circa '}${quando}${mezza ? ' e mezza' : ''}`;
  }
  return { aggiorna, nascondi(si) { el.hidden = si; } };
}
// Ora canonica di un'ora del giorno: ogni canonica dura 3 ore da Prima (6:00).
const NOMI_CANONICHE = ['Prima', 'Terza', 'Sesta', 'Nona', 'Vespri', 'Compieta', 'Mattutino', 'Lodi'];
function ORE_CANONICHE_DI(o) { return NOMI_CANONICHE[Math.floor((((o - 6) % 24) + 24) % 24 / 3)]; }

// ─── Fogli delle notizie e scrittoio (J) ─────────────────────────────────────────────────────────────────────────
// Documento: { tipo:'voce'|'lettera'|'bando', testo, fonte?, quando?, a?, firma?, titolo?, sottotitolo?, usura? (0–1),
// sigillo? (colore), iniziale? }. La forma dice quanto fidarsi: voce = ritaglio senza sigillo (incerta), lettera =
// sigillata da chi scrive (certa), bando = pubblico e ufficiale.

/** Elemento HTML di un foglio, con il suo sfondo SVG; ritorna { el, stacca }. */
function elementoFoglio(d, seme) {
  const el = document.createElement('div');
  el.className = `foglio ${d.tipo}`;
  const s = document.createElement('div');
  s.className = 'scritto';
  if (d.tipo === 'bando') {
    s.innerHTML = `<div class="t">${_esc(d.titolo || 'Bando')}</div>${d.sottotitolo ? `<div class="st">${_esc(d.sottotitolo)}</div>` : ''}`
      + `<div class="corpo">${_esc(d.testo)}</div>${d.quando ? `<div class="quando">${_esc(d.quando)}</div>` : ''}`;
  } else if (d.tipo === 'lettera') {
    s.innerHTML = `${d.a ? `<div class="a">${_esc(d.a)}</div>` : ''}<div>${_esc(d.testo)}</div>`
      + `${d.firma ? `<div class="firma">${_esc(d.firma)}</div>` : ''}${d.quando ? `<div class="quando">${_esc(d.quando)}</div>` : ''}`;
  } else {
    s.innerHTML = `<div>${_esc(d.testo)}</div>${d.fonte ? `<div class="fonte">— ${_esc(d.fonte)}</div>` : ''}`;
  }
  annotaNomi(s);
  el.appendChild(s);
  return { el, seme, s };
}

/**
 * Scrittoio (J): i fogli ricevuti, dal più recente, divisi per sezioni (Notizie, Voci, Bandi, Consigli: le linguette del
 * riquadro degli avvisi aprono la loro); un clic su una riga apre il foglio. Mentre è aperto il gioco è fermo.
 * `elenco()` ritorna i documenti (con `id`); `sezioneDi(doc)` dice in quale sezione sta; `nonLetti(sezione)` accende il
 * pallino della linguetta; `onSezione(sezione)` quando una sezione viene mostrata (i suoi fogli diventano letti).
 * @param {{ elenco: () => object[], sezioni: [string, string][], sezioneDi: (d: object) => string,
 *   nonLetti?: (s: string) => boolean, onSezione?: (s: string) => void, onApri?: () => void, onChiudi?: () => void,
 *   onPunto?: (punto: { x: number, z: number }, d: object) => void }} opzioni   (onPunto: clic sul luogo di un foglio)
 */
export function creaScrittoio(opzioni) {
  let el = null, stacchi = [], sezione = null;
  function chiudi() {
    if (!el) return;
    stacchi.forEach((f) => f());
    stacchi = [];
    el.remove();
    el = null;
    opzioni.onChiudi?.();
  }
  function apriFoglio(d, contenitore) {
    stacchi.forEach((f) => f());
    stacchi = [];
    contenitore.innerHTML = '';
    const tipo = d.tipo === 'consiglio' || d.tipo === 'notizia' ? 'voce' : d.tipo;   // consigli e fatti: ritagli come le voci
    const { el: f } = elementoFoglio({ ...d, tipo });
    contenitore.appendChild(f);
    // Il luogo del foglio (d.punto, m del mondo): un clic sul riferimento apre la Carta centrata lì (opzioni.onPunto).
    const rif = f.querySelector('.fonte, .quando');
    if (rif && d.punto && opzioni.onPunto) {
      rif.classList.add('conPunto');
      rif.title = 'Mostra sulla Carta';
      rif.addEventListener('click', () => opzioni.onPunto(d.punto, d));
    }
    stacchi.push(sfondoSvg(f, (w, h) => foglio(w, h, semeDaTesto(d.id + d.testo), {
      tipo, usura: d.usura ?? 0.3, sigillo: d.sigillo, iniziale: d.iniziale })));
  }
  const VUOTO = {
    notizie: 'Nessuna notizia, per ora. Le lettere e i fatti del mondo finiscono qui.',
    voci: 'Nessuna voce, per ora. Chi serve in taverna ne sente parecchie.',
    bandi: 'Nessun bando, per ora.',
    consigli: 'Nessun consiglio, per ora.',
  };
  /** Apre lo scrittoio sul foglio `scelto` (id) o sulla `sezione` indicata (altrimenti quella dell'ultimo foglio). */
  function apri(scelto = null, sez = null) {
    const nuovo = !el;
    if (!el) {
      el = document.createElement('div');
      el.className = 'scrittoio';
      document.body.appendChild(el);
    }
    const tutti = opzioni.elenco();
    const doc = scelto ? tutti.find((d) => d.id === scelto) : null;
    sezione = sez ?? (doc ? opzioni.sezioneDi(doc) : null) ?? (tutti.length ? opzioni.sezioneDi(tutti[0]) : opzioni.sezioni[0][0]);
    const linguette = opzioni.sezioni.map(([id, n]) => `<button type="button" data-s="${id}" class="${id === sezione ? 'su' : ''}`
      + `${id !== sezione && opzioni.nonLetti?.(id) ? ' nuovo' : ''}">${n}</button>`).join('');
    opzioni.onSezione?.(sezione);
    const docs = tutti.filter((d) => opzioni.sezioneDi(d) === sezione);
    const nomi = { voce: 'Voce', lettera: 'Lettera', bando: 'Bando', consiglio: 'Consiglio', notizia: 'Notizia' };
    el.innerHTML = `<div class="tavolo"><div class="intestazione">Scrittoio<span>J o Esc per chiudere · il tempo è fermo</span></div>`
      + `<div class="sezioni">${linguette}</div>`
      + (docs.length
        ? `<div class="elenco">${docs.map((d, i) => `<button type="button" data-i="${i}" class="${d.tipo}">`
          + `<b>${_esc(d.chi || nomi[d.tipo] || 'Foglio')}</b><span>${_esc(d.testo.length > 70 ? d.testo.slice(0, 68) + '…' : d.testo)}</span></button>`).join('')}</div>`
          + '<div class="lettura"></div>'
        : `<div class="vuoto">${VUOTO[sezione] ?? 'Nessun foglio, per ora.'}</div>`)
      + '</div>';
    el.querySelectorAll('.sezioni button').forEach((b) => b.addEventListener('click', () => apri(null, b.dataset.s)));
    const lettura = el.querySelector('.lettura');
    el.querySelectorAll('.elenco button').forEach((b) => b.addEventListener('click', () => {
      el.querySelectorAll('.elenco button').forEach((x) => x.classList.toggle('su', x === b));
      apriFoglio(docs[+b.dataset.i], lettura);
    }));
    const i = Math.max(0, doc ? docs.indexOf(doc) : 0);
    el.querySelectorAll('.elenco button')[i]?.click();
    if (nuovo) opzioni.onApri?.();
  }
  function tasto(e) {
    if (!el) return false;
    if (e.code === 'Escape' || e.code === 'KeyJ') { chiudi(); return true; }
    return false;
  }
  return { apri, chiudi, tasto, get aperto() { return !!el; } };
}

// ─── Combattimento nel riquadro (G1 passo 4, docs/COMBAT.md §9) ─────────────────────────────────────────────────
// Riquadro a sé sopra la scena ferma, con la stessa pergamena della Carta del cronista: tre colonne (il cavaliere |
// le scelte del Round e lo Slancio | il nemico) e sotto la cronaca dei Round. È solo una vista: il motore è
// js/combat.js, l'ordine delle cose lo tiene main.js (combatti). Zona dello schermo fissata con la sessione HUD
// (1920×1080): x 300–1570, y 170–850, al massimo 1270×680; avvisi, diario, meridiana e minimappa restano liberi.
// Le figure sono sagome statiche disegnate in SVG (niente modelli, CLAUDE.md regola 6).

// ─── Sagome del riquadro di combattimento ─────────────────────────────────────────────────────────────────────
// Figure di profilo (il cavaliere guarda a destra, il nemico a sinistra) in un riquadro 240×180 con il suolo a y 166,
// colorate con tinte smorzate da miniatura e un contorno a inchiostro: si leggono sulla pergamena. Gli animali hanno il
// mantello dal dorso scuro al ventre chiaro e le zampe lontane più scure; le persone sono uno scheletro di articolazioni
// (anca, ginocchio, caviglia, spalla, gomito, mano) con arti arrotondati, vesti sopra e una posa d'attacco.
const INK = '#2b1d10', CARTA = '#e6d6ae';
const ombraTerra = (cx, rx) => `<ellipse cx="${cx}" cy="168" rx="${rx}" ry="4.5" fill="rgba(70,45,20,.28)"/>`;
let _gradiente = 0;

const FIGURE = {
  lupo: {
    ombra: [112, 82],
    lontano: 'M98 124C100 136 93 148 87 157L85 163C83 167 77 167 75 165L79 157C85 145 86 135 88 126Z'
      + 'M160 128C164 140 161 151 161 159L161 164C159 167 153 167 152 165L154 157C152 147 150 138 150 130Z',
    vicino: 'M28 97C30 92 38 90 46 88C52 84 56 80 60 78L63 63L71 79L77 65L81 82C87 86 93 88 100 90'
      + 'C122 92 150 90 172 94C182 96 188 102 192 110C200 122 206 136 204 150C200 153 196 150 194 146'
      + 'C190 136 184 126 178 119C180 128 180 136 184 146L186 161C186 166 182 167 176 166L176 163'
      + 'C178 159 178 153 172 146C166 138 160 132 154 130C138 134 122 134 110 132L106 146L104 162'
      + 'C104 166 100 167 94 166L94 162L96 146C94 136 90 128 86 122C80 116 72 112 64 110C56 108 48 106 40 104'
      + 'C34 103 29 101 28 97Z',
    dettagli: '<circle cx="51" cy="91" r="2" fill="#d8b040"/>'
      + '<path d="M30 100C36 101 42 102 48 101" stroke="' + CARTA + '" stroke-width="1.2" fill="none" opacity=".6"/>'
      + '<path d="M96 92C104 98 108 104 110 112M156 98C164 104 170 110 174 118" stroke="#4a3520" stroke-width="1.4" fill="none"/>',
  },
  cinghiale: {
    ombra: [112, 80],
    lontano: 'M100 140L98 161C98 166 92 167 88 166L90 141Z M168 140L167 161C167 166 161 167 157 166L158 141Z',
    vicino: 'M30 122L34 119C42 112 52 104 62 98L66 85L73 97C84 88 100 82 118 82C140 82 160 88 176 100'
      + 'C186 108 190 118 188 128C194 124 199 119 203 114C204 121 197 130 189 134C186 140 184 146 182 151L182 161'
      + 'C182 166 178 167 172 166L172 152C168 146 162 143 156 143C140 145 120 145 106 143L104 161C104 166 98 167 94 166'
      + 'L94 152C88 148 82 144 74 141C62 139 50 137 42 135C36 134 32 133 29 130Z',
    dettagli: '<path d="M70 92l4-9 4 7 4-10 5 8 5-11 5 9 5-11 5 9 5-10 5 9 6-9 5 8 6-7" fill="#1e140c"/>'
      + '<path d="M42 131C36 127 35 120 41 115" stroke="' + CARTA + '" stroke-width="3" stroke-linecap="round" fill="none"/>'
      + '<circle cx="58" cy="111" r="2" fill="#d8b040"/>',
  },
  orso: {
    ombra: [108, 90],
    lontano: 'M112 146L106 164C105 168 96 168 92 166L96 146Z M170 148L166 164C165 168 156 168 152 166L154 148Z',
    vicino: 'M16 124C16 117 22 112 30 110C36 101 44 94 54 92C53 84 61 80 67 86C76 83 84 79 92 75'
      + 'C108 63 132 61 152 69C174 77 190 94 196 114C200 128 198 142 192 150L192 162C192 167 184 168 174 166'
      + 'L172 152C166 148 158 146 150 148C136 152 124 152 116 150L116 162C116 167 108 168 96 166L96 150'
      + 'C90 142 84 136 76 132C66 128 56 130 48 132C38 134 26 134 20 131C16 129 15 127 16 124Z',
    dettagli: '<circle cx="42" cy="106" r="2.2" fill="#d8b040"/><circle cx="18" cy="122" r="3" fill="#120a04"/>'
      + '<path d="M97 165l-3 3M103 165l-2 3M109 165l-1 3M175 165l-3 3M181 165l-2 3M187 165l-1 3" stroke="' + INK + '" stroke-width="1.6"/>'
      + '<path d="M96 84C110 92 118 106 118 124M160 84C176 96 184 110 184 130" stroke="#4a3520" stroke-width="1.4" fill="none"/>',
  },
  mitico: {   // spettro: veste lacera, mano adunca, occhi accesi
    ombra: [112, 46],
    lontano: 'M134 70C144 84 150 98 150 112L142 112C140 98 136 86 128 76Z',
    vicino: 'M120 22C100 22 90 40 88 60C86 80 78 110 70 140L76 134L80 152L88 138L94 158L102 140L110 160L118 140'
      + 'L126 158L132 138L140 154L144 134L150 146C146 116 140 86 138 60C136 40 132 22 120 22Z'
      + 'M92 76C80 80 66 84 54 82L46 76L50 83L42 85L50 88L44 92L54 91C68 93 84 91 96 88Z',
    dettagli: '<g filter="drop-shadow(0 0 3px #ff5a1c)"><path d="M104 52l7 2-7 2z M118 52l7 2-7 2z" fill="#ff6a2a"/></g>',
  },
  // G1 passo 5: gli animali degli incontri fuori porta.
  vipera: {   // raccolta a spirale, la testa alzata verso il cavaliere; il corpo è un tratto spesso (sotto)
    ombra: [146, 48],
    lontano: '',
    sotto: (dorso, ventre) => {
      const d = 'M178 157C202 156 200 136 168 134C128 132 104 140 112 152C120 164 168 166 186 154C196 146 182 126 150 124'
        + 'C122 122 110 128 104 112C100 98 92 88 80 88';
      return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="15" stroke-linecap="round"/>`
        + `<path d="${d}" fill="none" stroke="${ventre}" stroke-width="11.5" stroke-linecap="round"/>`
        + `<path d="${d}" fill="none" stroke="${dorso}" stroke-width="5" stroke-dasharray="7 5" stroke-linecap="round"/>`;
    },
    vicino: 'M82 81C74 76 62 77 54 83C51 87 55 92 63 92C70 93 76 91 82 94Z',
    dettagli: '<circle cx="64" cy="84" r="1.6" fill="#e8c040"/><path d="M53 87L44 86M44 86L40 83M44 86L40 89" stroke="#a0281c" stroke-width="1.4" fill="none"/>',
  },
  aquila: {   // in picchiata con le ali aperte, artigli avanti
    ombra: [124, 40],
    lontano: 'M118 84C124 62 138 46 168 40L160 52L176 54L162 64C152 72 144 78 138 84Z',
    vicino: 'M70 92C80 84 100 80 126 82C150 84 170 92 186 100L202 95L198 108L184 108C160 110 120 108 96 104C84 102 74 98 70 92Z'
      + 'M104 86C108 60 120 36 150 16L148 30L162 22L156 38L172 34L160 48L174 48L158 60C148 72 138 80 130 86Z',
    dettagli: '<path d="M64 89C60 89 57 91 56 94L52 99L58 96C61 96 64 95 66 94Z" fill="#d9a62a" stroke="' + INK + '" stroke-width="1.3"/>'
      + '<circle cx="72" cy="89" r="1.8" fill="#1a1008"/>'
      + '<path d="M110 104L102 124M102 124l-5 3M102 124l-1 5M126 106L120 126M120 126l-5 3M120 126l-1 5" stroke="#d9a62a" stroke-width="3" stroke-linecap="round"/>',
  },
  cervo: {   // il palco alzato, pronto a caricare
    ombra: [124, 70],
    lontano: 'M110 120L112 162L106 163L103 120Z M176 120L172 162L166 163L168 120Z',
    vicino: 'M56 70C60 66 66 62 72 60L76 56L70 46L82 53C86 58 90 66 94 76C110 80 140 80 170 82C182 84 188 92 188 100L193 96'
      + 'L190 107C188 112 186 116 184 120L186 162C186 166 180 167 178 166L176 126C170 122 160 120 150 122C130 124 116 124 106 122'
      + 'L104 162C104 166 98 167 96 166L96 126C90 116 84 104 80 92C76 84 70 79 62 79C58 79 54 75 56 70Z',
    dettagli: '<g fill="none" stroke-linecap="round"><path d="M74 58C70 44 66 30 58 16M69 38L55 32M66 28L74 15M60 21L48 15M80 56C83 42 87 28 95 15M84 38L97 33M88 27L84 14"'
      + ' stroke="' + INK + '" stroke-width="5.4"/><path d="M74 58C70 44 66 30 58 16M69 38L55 32M66 28L74 15M60 21L48 15M80 56C83 42 87 28 95 15M84 38L97 33M88 27L84 14"'
      + ' stroke="#dccaa0" stroke-width="3"/></g><circle cx="66" cy="68" r="1.8" fill="#1a1008"/>',
  },
};
FIGURE.cani = { ...FIGURE.lupo, dettagli: '<circle cx="51" cy="91" r="2" fill="#d8b040"/>' };   // randagi: la forma del lupo, il pelo fulvo

// Mantelli degli animali: dorso, ventre, zampe lontane.
const MANTELLI = {
  lupo: ['#4f4b45', '#a29a8c', '#3b3833'],
  cinghiale: ['#3a2a1e', '#6e5640', '#2a1e15'],
  orso: ['#4a2f1c', '#7e5636', '#352113'],
  mitico: ['#1c1a1e', '#3a3540', '#121014'],
  vipera: ['#4a4234', '#9c8c66', '#3a3328'],
  aquila: ['#4a3320', '#8a6a44', '#33230f'],
  cervo: ['#6b4428', '#b08a5e', '#4a2e1a'],
  cani: ['#7a5a38', '#c0a47a', '#56402a'],
};

function figura(f, forma) {
  const [dorso, ventre, lontano] = MANTELLI[forma] ?? MANTELLI.lupo;
  const id = `kd-mantello-${++_gradiente}`;
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-color="${dorso}"/>`
    + `<stop offset="1" stop-color="${ventre}"/></linearGradient></defs>`
    + (f.lontano ? `<path d="${f.lontano}" fill="${lontano}" stroke="${INK}" stroke-width="1.2"/>` : '') + (f.sotto ? f.sotto(dorso, ventre) : '')
    + `<path d="${f.vicino}" fill="url(#${id})" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>${f.dettagli ?? ''}`;
}

// ─── Persone ───
// Pose: articolazioni [x, y] per il personaggio rivolto a destra. «attacco»: la guardia delle miniature di battaglia,
// gamba davanti piegata e gamba dietro tesa sul tallone sollevato, l'arma impugnata davanti e puntata verso
// l'avversario (richiesta dell'utente: non alzata dietro la testa), lo scudo davanti al busto.
// «pugni»: stesse gambe, i pugni alzati in guardia (chi non ha un'arma).
const POSE = {
  attacco: { testa: [119, 38], collo: [116, 54], spalle: [[108, 60], [121, 60]], anche: [[103, 100], [113, 100]],
    gambaDietro: [[103, 100], [90, 128], [78, 156]], piedeDietro: [[76, 158], [91, 165]],
    gambaAvanti: [[113, 100], [133, 122], [131, 158]], piedeAvanti: [[128, 163], [146, 164]],
    braccioDietro: [[108, 60], [128, 72], [150, 68]], braccioAvanti: [[121, 60], [129, 78], [137, 84]] },
  pugni: { testa: [119, 38], collo: [116, 54], spalle: [[108, 60], [121, 60]], anche: [[103, 100], [113, 100]],
    gambaDietro: [[103, 100], [92, 128], [82, 157]], piedeDietro: [[80, 160], [94, 165]],
    gambaAvanti: [[113, 100], [130, 124], [128, 158]], piedeAvanti: [[125, 163], [143, 164]],
    braccioDietro: [[108, 60], [118, 82], [128, 68]], braccioAvanti: [[121, 60], [135, 74], [141, 58]] },
};
const _pt = (p) => `${p[0]} ${p[1]}`;
/** Un arto: linea spezzata dalle estremità tonde, contornata (prima l'inchiostro più largo, poi il colore). */
function arto(punti, colore, largo) {
  const d = `M${punti.map(_pt).join('L')}`;
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${largo + 3}" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path d="${d}" fill="none" stroke="${colore}" stroke-width="${largo}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
/** Arto in due parti di spessore diverso (coscia e stinco, braccio e avambraccio). */
const arto2 = ([a, b, c], colore, l1, l2, colore2 = colore) => arto([a, b], colore, l1) + arto([b, c], colore2, l2);
const scuro = (hex, f = 0.72) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');

/** L'arma impugnata in `mano`, puntata verso l'avversario (davanti, un po' in alto). */
function arma(tipo, mano) {
  if (!tipo) return '';
  const [x, y] = mano;
  const dir = { spada: [40, -18], coltello: [40, -12], ascia: [18, -36] }[tipo];
  const l = Math.hypot(dir[0], dir[1]), u = [dir[0] / l, dir[1] / l], n = [-u[1], u[0]];   // n: perpendicolare
  const P = (a, b = 0) => `${(x + u[0] * a + n[0] * b).toFixed(1)} ${(y + u[1] * a + n[1] * b).toFixed(1)}`;
  const linea = (a, b, colore, largo) => `<path d="M${P(a)}L${P(b)}" stroke="${INK}" stroke-width="${largo + 2.6}" stroke-linecap="round"/>`
    + `<path d="M${P(a)}L${P(b)}" stroke="${colore}" stroke-width="${largo}" stroke-linecap="round"/>`;
  if (tipo === 'spada' || tipo === 'coltello') {
    const L = tipo === 'spada' ? 46 : 18;
    return linea(-8, 0, '#5a3a1a', 3.6)                                         // impugnatura
      + `<circle cx="${P(-9).split(' ')[0]}" cy="${P(-9).split(' ')[1]}" r="2.8" fill="#b8892e" stroke="${INK}" stroke-width="1.2"/>`
      + `<path d="M${P(4, 0)}L${P(L - 5, 1.6)}L${P(L, 0)}L${P(L - 5, -1.6)}Z" fill="#d4d8dd" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`
      + (tipo === 'spada' ? `<path d="M${P(3, -8)}L${P(3, 8)}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
        + `<path d="M${P(3, -8)}L${P(3, 8)}" stroke="#b8892e" stroke-width="2.6" stroke-linecap="round"/>` : '');
  }
  // ascia: manico che sale davanti, lama in cima rivolta verso l'avversario
  const s = n[0] > 0 ? 1 : -1;
  return linea(-10, 30, '#7a5228', 3.4)
    + `<path d="M${P(24, 0)}L${P(34, 0)}L${P(38, 14 * s)}Q${P(29, 18 * s)} ${P(20, 14 * s)}Z" fill="#8e9196" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
}

/**
 * Una persona in posa d'attacco, rivolta a destra.
 * o: { pelle, capelli, capo: 'elmo'|'cappuccio'|'capelli', elmo, cappuccio, veste, vesteLunga, maglia (cotta sugli arti),
 *   calze, stivali, cintura, arma: 'spada'|'ascia'|'coltello'|null, scudo: { campo, pezza } | null, araldo (croce sulla veste) }
 */
function persona(o) {
  const P = o.arma ? POSE.attacco : POSE.pugni;
  const gambe = o.maglia ?? o.calze, braccia = o.maglia ?? o.veste;
  const mani = o.maglia ? '#7d8086' : o.pelle;
  let g = ombraTerra(112, 40);
  // braccio dietro (con l'arma), gamba dietro
  g += arto2(P.braccioDietro, scuro(braccia, 0.8), 9, 8) + `<circle cx="${P.braccioDietro[2][0]}" cy="${P.braccioDietro[2][1]}" r="4.6" fill="${mani}" stroke="${INK}" stroke-width="1.4"/>`;
  g += arma(o.arma, P.braccioDietro[2]);
  g += arto2(P.gambaDietro, scuro(gambe, 0.8), 13, 10) + arto(P.piedeDietro, scuro(o.stivali, 0.8), 6);
  g += arto2(P.gambaAvanti, gambe, 13, 10) + arto(P.piedeAvanti, o.stivali, 6);
  // busto
  const [s1, s2] = P.spalle, [h1, h2] = P.anche;
  g += `<path d="M${s1[0] - 6} ${s1[1] - 3}C${s1[0]} ${s1[1] - 8} ${s2[0] + 2} ${s2[1] - 8} ${s2[0] + 6} ${s2[1] - 2}L${h2[0] + 6} ${h2[1] + 2}L${h1[0] - 5} ${h1[1] + 2}Z" fill="${o.maglia ?? o.veste}" stroke="${INK}" stroke-width="1.6"/>`;
  // veste: lunga (sopravveste fino alle ginocchia, aperta sul davanti) o corta (tunica)
  const [ga, gd] = [P.gambaAvanti[1], P.gambaDietro[1]];
  const fondo = o.vesteLunga ? 1 : 0.62;
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const va = lerp(P.gambaAvanti[0], ga, fondo), vd = lerp(P.gambaDietro[0], gd, fondo);
  g += `<path d="M${s1[0] - 5} ${s1[1] - 2}C${s1[0]} ${s1[1] - 6} ${s2[0] + 2} ${s2[1] - 6} ${s2[0] + 5} ${s2[1] - 1}`
    + `L${h2[0] + 6} ${h2[1] - 4}L${va[0] + 7} ${va[1] + 1}L${va[0] - 5} ${va[1] + 6}L${(h1[0] + h2[0]) / 2} ${h1[1] + 8}`
    + `L${vd[0] + 4} ${vd[1] + 6}L${vd[0] - 7} ${vd[1]}L${h1[0] - 6} ${h1[1] - 4}Z" fill="${o.veste}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
  if (o.araldo) g += `<path d="M${(s1[0] + s2[0]) / 2 + 2} ${s1[1] + 2}L${(h1[0] + h2[0]) / 2 + 1} ${h1[1] - 6}M${s1[0] - 1} ${s1[1] + 16}L${s2[0] + 4} ${s2[1] + 16}" stroke="${o.araldo}" stroke-width="3.4"/>`;
  g += `<path d="M${h1[0] - 6} ${h1[1] - 4}L${h2[0] + 6} ${h2[1] - 4}" stroke="${INK}" stroke-width="4.5"/><path d="M${h1[0] - 5} ${h1[1] - 4}L${h2[0] + 5} ${h2[1] - 4}" stroke="${o.cintura ?? '#6e4c18'}" stroke-width="2.6"/>`;
  // collo e testa (profilo rivolto a destra: naso, mento)
  const [tx, ty] = P.testa;
  g += `<path d="M${tx - 5} ${ty + 8}L${tx - 4} ${ty + 17}L${tx + 3} ${ty + 17}L${tx + 2} ${ty + 8}Z" fill="${o.pelle}" stroke="${INK}" stroke-width="1.4"/>`;
  const viso = `M${tx - 9} ${ty - 1}C${tx - 9} ${ty - 10} ${tx - 3} ${ty - 13} ${tx + 2} ${ty - 12}C${tx + 8} ${ty - 11} ${tx + 9} ${ty - 5} ${tx + 9} ${ty - 2}`
    + `L${tx + 12} ${ty + 3}L${tx + 9} ${ty + 4}C${tx + 10} ${ty + 6} ${tx + 9} ${ty + 8} ${tx + 8} ${ty + 9}C${tx + 6} ${ty + 12} ${tx + 1} ${ty + 13} ${tx - 3} ${ty + 12}`
    + `C${tx - 8} ${ty + 10} ${tx - 9} ${ty + 5} ${tx - 9} ${ty - 1}Z`;
  if (o.capo === 'elmo') {
    g += `<path d="M${tx - 11} ${ty - 6}C${tx - 11} ${ty - 15} ${tx - 4} ${ty - 18} ${tx + 2} ${ty - 18}C${tx + 9} ${ty - 18} ${tx + 12} ${ty - 13} ${tx + 12} ${ty - 6}`
      + `L${tx + 13} ${ty + 14}L${tx - 11} ${ty + 14}Z" fill="${o.elmo}" stroke="${INK}" stroke-width="1.8"/>`
      + `<path d="M${tx - 1} ${ty - 3}L${tx + 13} ${ty - 3}" stroke="${INK}" stroke-width="2.6"/>`
      + `<path d="M${tx + 5} ${ty - 16}L${tx + 5} ${ty + 13}" stroke="${scuro(o.elmo, 0.7)}" stroke-width="1.6"/>`
      + `<path d="M${tx + 8} ${ty + 4}h2M${tx + 8} ${ty + 8}h2" stroke="${INK}" stroke-width="1.6"/>`;
  } else {
    g += `<path d="${viso}" fill="${o.pelle}" stroke="${INK}" stroke-width="1.5"/><circle cx="${tx + 4}" cy="${ty - 3}" r="1.3" fill="${INK}"/>`;
    if (o.capo === 'cappuccio') g += `<path d="M${tx - 7} ${ty + 17}C${tx - 16} ${ty + 6} ${tx - 14} ${ty - 16} ${tx + 1} ${ty - 17}C${tx + 10} ${ty - 17} ${tx + 14} ${ty - 10} ${tx + 12} ${ty - 4}`
      + `C${tx + 6} ${ty - 10} ${tx - 2} ${ty - 9} ${tx - 3} ${ty - 1}C${tx - 4} ${ty + 6} ${tx} ${ty + 12} ${tx + 4} ${ty + 17}Z" fill="${o.cappuccio}" stroke="${INK}" stroke-width="1.6"/>`;
    else g += `<path d="M${tx - 10} ${ty + 2}C${tx - 12} ${ty - 10} ${tx - 4} ${ty - 15} ${tx + 3} ${ty - 14}C${tx + 9} ${ty - 13} ${tx + 11} ${ty - 8} ${tx + 10} ${ty - 5}`
      + `C${tx + 4} ${ty - 8} ${tx - 2} ${ty - 7} ${tx - 4} ${ty - 1}L${tx - 6} ${ty + 4}Z" fill="${o.capelli}" stroke="${INK}" stroke-width="1.3"/>`;
  }
  // braccio davanti, con lo scudo
  g += arto2(P.braccioAvanti, braccia, 9, 8) + `<circle cx="${P.braccioAvanti[2][0]}" cy="${P.braccioAvanti[2][1]}" r="4.6" fill="${mani}" stroke="${INK}" stroke-width="1.4"/>`;
  if (o.scudo) {
    const [x, y] = P.braccioAvanti[2];
    g += `<path d="M${x - 14} ${y - 10}L${x + 16} ${y - 10}C${x + 18} ${y + 16} ${x + 12} ${y + 34} ${x + 1} ${y + 46}C${x - 10} ${y + 34} ${x - 16} ${y + 16} ${x - 14} ${y - 10}Z"`
      + ` fill="${o.scudo.campo}" stroke="${INK}" stroke-width="2"/>`
      + `<path d="M${x - 11} ${y - 7}L${x + 13} ${y - 7}C${x + 14} ${y + 14} ${x + 9} ${y + 30} ${x + 1} ${y + 41}C${x - 7} ${y + 30} ${x - 12} ${y + 14} ${x - 11} ${y - 7}Z" fill="none" stroke="#b8892e" stroke-width="1.6"/>`
      + `<path d="M${x + 1} ${y - 6}L${x + 1} ${y + 38}M${x - 11} ${y + 8}L${x + 13} ${y + 8}" stroke="${o.scudo.pezza}" stroke-width="4"/>`;
  }
  return g;
}

// Corredi: il cavaliere (colori del giocatore), il garzone, il fuorilegge, il soldato o cavaliere di casata.
const PELLE = '#d6a27a';
const CORREDI = {
  fuorilegge: { pelle: '#c99470', capelli: '#3a2a1a', capo: 'cappuccio', cappuccio: '#4d5a2e', veste: '#6b5236', calze: '#4a3c2c',
    stivali: '#3a2a1a', cintura: '#2e2014', arma: 'ascia' },
  soldato: { pelle: PELLE, capo: 'elmo', elmo: '#8d9096', veste: '#2b2b2b', vesteLunga: true, maglia: '#7d8086', calze: '#555',
    stivali: '#2e2418', araldo: '#c9a23a', arma: 'spada', scudo: { campo: '#2b2b2b', pezza: '#c9a23a' } },
};

/** Sagoma del cavaliere, rivolto a destra: elmo, cotta e sopravveste se ha l'armatura; scudo e spada se li porta. */
export function sagomaCavaliere(eq = {}) {
  const armato = !!eq.armatura;
  const o = armato
    ? { pelle: PELLE, capo: 'elmo', elmo: '#a3a7ad', veste: '#2f4a7a', vesteLunga: true, maglia: '#8a8e95', calze: '#6a6e75',
      stivali: '#3a2a1a', araldo: '#e2c46a' }
    : { pelle: PELLE, capelli: '#7a4a22', capo: 'capelli', veste: '#9a7a4a', calze: '#5e4a36', stivali: '#4a3220' };
  o.arma = eq.arma ? (/coltel|pugnal/i.test(eq.arma) ? 'coltello' : 'spada') : null;
  o.scudo = eq.scudo ? { campo: '#7a1f12', pezza: '#e2c46a' } : null;
  return `<svg viewBox="0 0 240 180" class="sagoma">${persona(o)}</svg>`;
}

/** Sagoma del nemico, rivolto a sinistra; un gruppo o un'orda sono più figure, le lontane più piccole e più chiare. */
export function sagomaNemico(n = {}) {
  const umano = n.tipo === 'umano';
  const forma = n.tipo === 'mitico' ? 'mitico' : umano ? null : FIGURE[n.categoria] ? n.categoria : 'lupo';
  const disegna = () => (umano
    ? `<g transform="matrix(-1 0 0 1 240 0)">${persona(/soldato|cavaliere|battaglia/.test(n.categoria) ? CORREDI.soldato : CORREDI.fuorilegge)}</g>`
    : ombraTerra(FIGURE[forma].ombra[0], FIGURE[forma].ombra[1]) + figura(FIGURE[forma], forma));
  const molti = n.numerosita === 'orda' ? 3 : n.numerosita === 'gruppo' ? 2 : 1;
  // In gruppo tutto rimpicciolisce perché le figure di dietro (a destra, più in alto) restino nel riquadro.
  const base = molti === 1 ? 1 : molti === 2 ? 0.82 : 0.7;
  let g = '';
  for (let i = molti - 1; i >= 0; i--) {
    const s = base * (1 - i * 0.14), tx = i * (umano || forma === 'mitico' ? 40 : 50) + 6 + (umano ? 30 * (1 - s) : 0), ty = 166 * (1 - s) - i * 12;
    g += `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s})"${i ? ` opacity="${1 - i * 0.25}"` : ''}>${disegna()}</g>`;
  }
  return `<svg viewBox="0 0 240 180" class="sagoma">${g}</svg>`;
}

const _barra = (nome, v, cls = '') => {
  const f = v.max ? Math.max(0, Math.min(1, v.cur / v.max)) : 0;
  return `<div class="stat ${cls}"><span>${_esc(nome)}</span><i><b style="width:${(f * 100).toFixed(1)}%"></b></i>`
    + `<em>${Math.ceil(v.cur)}</em></div>`;
};

/**
 * Riquadro di combattimento. `mostra(v)` lo apre o lo rifà con la vista v; `chiudi()`; `tasto(e)` (1–9 scelgono;
 * Invio e Spazio la prima scelta: di solito «Combattere» o, a scontro finito, «Continua»).
 * @param {{ onApri?: () => void, onChiudi?: () => void }} [opzioni]
 */
export function creaCombattimento(opzioni = {}) {
  let el = null, scelte = [], stacca = null;
  function chiudi() {
    if (!el) return;
    stacca?.();
    el.remove();
    el = null;
    scelte = [];
    opzioni.onChiudi?.();
  }
  /**
   * @param {{ titolo: string, nota?: string,
   *   cavaliere: { nome: string, titolo?: string, salute: {cur:number,max:number}, forza: {cur:number,max:number},
   *     volonta: {cur:number,max:number}, equip: Object<string,string|null>, cavallo?: string|null,
 *     seguito?: [{ nome, ruolo, salute }] },
   *   nemico: { nome: string, tipo: string, categoria?: string, numerosita?: string, descr?: string, pericolo?: number },
   *   round: number, roundMax: number, minuti: number, slancio: number, soglia: number,
   *   cronaca: { testo: string, segno?: 'piu'|'meno'|'' }[],
   *   esito?: { titolo: string, testo?: string, segno?: 'piu'|'meno'|'' },
   *   opzioni: { testo: string, nota?: string, disponibile?: boolean, scegli: () => void }[] }} v
   */
  function mostra(v) {
    const nuova = !el;
    if (!el) {
      el = document.createElement('div');
      el.className = 'combattimento';
      el.innerHTML = '<div class="contenuto"></div>';
      document.body.appendChild(el);
      stacca = sfondoSvg(el, (w, h) => cornice(w, h, semeDaTesto(v.titolo), { arco: 260 }).svg);
    }
    const c = el.querySelector('.contenuto');
    const k = v.cavaliere, n = v.nemico;
    const eq = Object.entries(k.equip ?? {}).filter(([, x]) => x).map(([, x]) => x);
    if (k.cavallo) eq.push(k.cavallo);
    // Slancio come tiro alla fune: il nodo va verso chi sta vincendo (a sinistra il cavaliere). Scala fino a ±3 soglie.
    const S = Math.max(1, v.soglia), lim = S * 3;
    const pos = 50 - Math.max(-lim, Math.min(lim, v.slancio)) / lim * 50;
    const tacca = (x) => `<i class="tacca" style="left:${50 - x / lim * 50}%"></i>`;
    const dice = v.slancio >= S ? 'sei in vantaggio' : v.slancio <= -S ? 'sei in svantaggio' : v.slancio > 0 ? 'guadagni terreno'
      : v.slancio < 0 ? 'cedi terreno' : 'nessuno prevale';
    const pericolo = Math.max(1, Math.min(5, v.nemico.pericolo ?? 3));
    scelte = v.opzioni.filter((o) => o.disponibile !== false);
    let num = 0;
    c.innerHTML = `<div class="titolo">${_esc(v.titolo)}</div>`
      + (v.nota ? `<div class="nota">${_esc(v.nota)}</div>` : '')
      + '<div class="colonne">'
      + `<section class="lato cavaliere">${sagomaCavaliere(k.equip)}<div class="nome">${_esc(k.nome)}</div>`
      + `<div class="sotto">${_esc(k.titolo ?? '')}</div>`
      + _barra('Salute', k.salute, 'salute') + _barra('Forza', k.forza) + _barra('Volontà', k.volonta)
      + `<div class="equip">${eq.length ? eq.map((x) => `<span>${_esc(x)}</span>`).join('') : '<span class="vuoto">a mani nude</span>'}</div>`
      + (k.seguito?.length ? `<div class="seguito">${k.seguito.map((m) => `<span class="${m.salute <= 0 ? 'caduto' : ''}">${_esc(m.nome)} <i>${_esc(m.ruolo)} · ${Math.ceil(m.salute)}</i></span>`).join('')}</div>` : '')
      + '</section>'
      + '<section class="centro">'
      + `<div class="round">${v.round ? `Round ${v.round} di ${v.roundMax}` : `Fino a ${v.roundMax} Round`} · ${v.minuti} minuti</div>`
      + `<div class="slancio"><div class="fune">${tacca(S)}${tacca(-S)}<b style="left:${pos.toFixed(1)}%"></b></div>`
      + `<div class="ai-lati"><span>tu</span><span>Slancio ${v.slancio > 0 ? '+' : ''}${v.slancio}: ${dice}</span><span>${_esc(n.nome)}</span></div></div>`
      + (v.esito ? `<div class="esito ${v.esito.segno ?? ''}"><b>${_esc(v.esito.titolo)}</b>${v.esito.testo ? `<span>${_esc(v.esito.testo)}</span>` : ''}</div>` : '')
      + `<div class="scelte">${v.opzioni.map((o, i) => {
        const ok = o.disponibile !== false;
        return `<button type="button" data-i="${i}"${ok ? '' : ' disabled'}><span class="n">${ok ? ++num : '·'}</span>`
          + `<span>${_esc(o.testo)}${o.nota ? ` <span class="req">${_esc(o.nota)}</span>` : ''}</span></button>`;
      }).join('')}</div></section>`
      + `<section class="lato nemico">${sagomaNemico(n)}<div class="nome">${_esc(n.nome)}</div>`
      + `<div class="sotto">${'◆'.repeat(pericolo)}${'◇'.repeat(5 - pericolo)} pericolo</div>`
      + (n.descr ? `<div class="descr">${_esc(n.descr)}</div>` : '') + '</section>'
      + '</div>'
      + `<div class="cronaca">${v.cronaca.length ? v.cronaca.map((r) => `<div class="${r.segno ?? ''}">${_esc(r.testo)}</div>`).join('')
        : '<div class="vuota">Vi fronteggiate. Nessuno ha ancora colpito.</div>'}</div>`;
    c.querySelectorAll('.scelte button').forEach((b) => b.addEventListener('click', () => v.opzioni[+b.dataset.i].scegli()));
    const cr = c.querySelector('.cronaca');
    cr.scrollTop = cr.scrollHeight;
    if (nuova) opzioni.onApri?.();
  }
  /** Tasti mentre il riquadro è aperto: true se il tasto è stato usato (non si esce con Esc: lo scontro va chiuso). */
  function tasto(e) {
    if (!el) return false;
    const m = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (m) { scelte[+m[2] - 1]?.scegli(); return true; }
    if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) { e.preventDefault?.(); scelte[0]?.scegli(); return true; }
    return true;
  }
  return { mostra, chiudi, tasto, get aperto() { return !!el; } };
}

/**
 * Schermata di morte (G1 passo 4): il velo scuro su tutto e una pergamena con il racconto della fine e i pulsanti.
 * Fine partita (EARLY_GAME.md §6): `tabella` (coppie [voce, valore]: rango, giorni, casata…) e `cronaca` (le ultime righe
 * del diario) sotto il racconto.
 * @param {{ titolo: string, testo: string, tabella?: [string, string][], cronaca?: string[], righe?: string[],
 *   opzioni: { testo: string, scegli: () => void }[] }} c
 * @returns {{ chiudi: () => void }}
 */
export function mostraMorte(c) {
  document.querySelector('.schermata-morte')?.remove();
  const el = document.createElement('div');
  el.className = 'schermata-morte';
  el.innerHTML = '<div class="foglio-morte"><div class="contenuto">'
    + `<div class="croce">✠</div><div class="titolo">${_esc(c.titolo)}</div><div class="fregio"></div>`
    + `<div class="testo">${_esc(c.testo)}</div>`
    + (c.tabella?.length ? `<div class="tabella">${c.tabella.map(([n, v]) => `<div class="voce"><span>${_esc(n)}</span><span>${_esc(v)}</span></div>`).join('')}</div>` : '')
    + (c.cronaca?.length ? `<div class="cronaca"><div class="intestazione">Dalla cronaca</div>${c.cronaca.map((r) => `<div>${_esc(r)}</div>`).join('')}</div>` : '')
    + (c.righe?.length ? `<div class="righe">${c.righe.map((r) => `<div>${_esc(r)}</div>`).join('')}</div>` : '')
    + `<div class="scelte">${c.opzioni.map((o, i) => `<button type="button" data-i="${i}">${_esc(o.testo)}</button>`).join('')}</div>`
    + '</div></div>';
  document.body.appendChild(el);
  const foglio = el.querySelector('.foglio-morte');
  const stacca = sfondoSvg(foglio, (w, h) => cornice(w, h, semeDaTesto(c.titolo)).svg);
  el.querySelectorAll('.scelte button').forEach((b) => b.addEventListener('click', () => c.opzioni[+b.dataset.i].scegli()));
  return { chiudi: () => { stacca(); el.remove(); } };
}

/**
 * «Salva con nome…»: con la finestra del sistema per scegliere cartella e nome (Chrome, Edge); dove il browser non la
 * offre (Firefox, Safari) il file va nella cartella degli scaricamenti, o dove chiede il browser se è impostato così.
 */
async function salvaConNome(blob, nomeFile) {
  if (window.showSaveFilePicker) {
    try {
      const colMondo = /\.kdw$/i.test(nomeFile);        // file «col mondo» (partite sicure): non è JSON
      const h = await window.showSaveFilePicker({ suggestedName: nomeFile,
        types: [colMondo ? { description: 'Partita di Knight Dawn col suo mondo', accept: { 'application/octet-stream': ['.kdw'] } }
          : { description: 'Partita di Knight Dawn', accept: { 'application/json': ['.json'] } }] });
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;          // finestra chiusa senza salvare
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nomeFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
