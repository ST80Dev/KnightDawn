// Knight Dawn — motore 3D: renderer, scena, luci, render loop, contatore FPS (F3).
// M4: cavaliere sul terreno reale con camera alle spalle (camera.js) e castello (castle3d.js).
// M5: il tempo di gioco scorre col tempo reale compresso (TEMPO_SCENA), la distanza consuma la
// Forza di Knight; ciclo giorno/notte; pausa (P); HUD di stato; salvataggio in localStorage
// (Save, slot 0). La logica sta negli script classici in js/.
// Il tasto C passa alla camera libera di debug (OrbitControls) per ispezionare il terreno.
// M6: il tasto M (o ?carta nell'indirizzo) apre la vista di sviluppo della Carta (cartaVista.js).
// Il mondo generato è l'avvio predefinito (?seme=… lo sceglie): la Scena è un blocco di 2×2 km ricavato
// dalla Carta (js/mondo/scena.js); un clic sulla Carta porta in un'altra Scena. Tavullia, scena di
// prova con il castello, si carica con ?terreno=tavullia.
// Unità: 1 unità Three.js = 1 metro, asse Y verso l'alto, nord verso -Z.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadTerrain, componiSuolo, createTerrainAPezzi, coloreMondo, coloreStrada, cuociSuolo, cuociOrizzonteAPezzi } from './terrain.js';
import { createKnight, abitoPerRango, usaCorpoNuovo } from './knight3d.js';
import { createCavallo } from './cavallo3d.js';
import { createFollowCamera } from './camera.js';
import { createCastle } from './castle3d.js';
import { createRoccaAPezzi, creaStendardi, vessilliStrada, impostaOmbraPietre } from './rocca3d.js';
import { creaCaseCampagna, quotaFinestre, creaFuocoCampo, FUOCO_CAMPO, creaEsempiCase, vistaCurati } from './edifici3d.js';
import { createBorgoAPezzi } from './borgo3d.js';
import { createDettagliAPezzi, liberaVegetazione, createPoderiAPezzi } from './campagna3d.js';
import { createVillaggioAPezzi, createMonasteroAPezzi, createEremoAPezzi, createMulinoAPezzi, createSosteAPezzi, TIPI_SOSTA, pianoDelSito } from './villaggio3d.js';
import { createPassiAPezzi, luoghiDiPasso, pianoDelPasso, raggioPasso } from './passi3d.js';
import { createRovinaAPezzi, createMisteroAPezzi } from './rovine3d.js';
import { createNaturaleAPezzi, sitiDiProva, aggiornaNaturali } from './naturali3d.js';
import { approdiDelBlocco, creaApprodo } from './approdi3d.js';
import { raggioSito, climaDelLuogo, ambienteDelLuogo } from '../mondo/siti.js';
import { casateIniziali, casateDelGiuramento, legamiCasata, elencoNoti } from '../mondo/fazioni.js';
import { generaCasate, costruisciCasate, blasoneSVG, blasonaturaDi, stemmiDiVentura, SMALTI, GIURAMENTO, puoGiurare, giorniDiProva, incostanza,
  rischioTerra, puoAffiliarsi, gradoDi, REPUTAZIONE, stimaNelTempo } from '../mondo/fazioni.js';
import { iniziaCronaca, avanzaCronaca, vistaCronaca, CRONACA, preparaCronaca as preparaContestoCronaca, aiutaInGuerra as aiutoCronaca } from '../mondo/cronaca.js';
import { nomeCompleto } from '../mondo/nomi.js';
import { descriviMeta } from '../mondo/indicazioni.js';
import { NOMI_BIOMI, BIOMA } from '../mondo/carta.js';
import { createCartaVista, CLASSI_ROCCA } from './cartaVista.js';
import { mostraMenuAvvio, chiavePartita, creaCartaCronista, creaScrittoio, nomeCasuale, creaMeridiana, creaCombattimento, mostraMorte, segnoDiEdificio, impostaNomi, famigliaLavoro, durataLavoro, ritrattoDiEdificio } from './interfaccia.js';
import { creaAvvisi, SEZIONI, sezioneDi } from './avvisi.js';
import { creaDiario } from './diario.js';
import { creaMinimappa } from './minimappa.js';
import { creaViaggio, creaCammino } from './viaggio.js';
import { meteDellaCarta, nomeCapo, vistaDallAltura, raggioVista, componenteViaggio, VISTA, preparaVie } from '../mondo/viaggio.js';
import { creaOrizzonteAPezzi, raggioTessere } from './orizzonte.js';
import { creaAcqueScena, creaPonti, suoloStrade, ritagliaStradeNeiPaesi, materialeAcqua, aggiornaAcqua } from './acqua.js';
import { vicinoAlBordo, trasla } from './blocchi.js';
import { generaCartaAsincrona, verificaSemi, firmaMondo, tieniMondi, fileColMondo, eFileColMondo, leggiFileColMondo }
  from '../mondo/generatore.js';
import { generaScenaAPezzi, centroBlocco, quotaFinale, distanzaAcqua } from '../mondo/scena.js';
import { attesaTessere, regioneDaUrl, REGIONI } from '../mondo/reale.js';
import { arriviNotizia, NOTIZIE } from '../mondo/notizie.js';
import { creaCartelli, disegnaPannello } from './cartelli3d.js';
import { distanzaStrada, percorsiStrade, attraversamentiBlocco } from '../mondo/strade.js';
import { posizionaVegetazione, posizionaVegetazioneAPezzi, coperturaMondo, coperturaTavullia, contaLegna, legnaEntro, alberiDentroMura, aggiungiAlberi } from '../mondo/vegetazione.js';
import { aggiornaCortili } from './cortili3d.js';
import { creaVegetazione, creaVegetazioneAPezzi, fonteAlberi, passaggiVietati, creaEsempiVegetazione, creaBoschettoEsempio } from './vegetazione3d.js';
import { creaAbitanti, ABITANTI } from './abitanti3d.js';
import { creaCarri, BATTUTE } from './carri3d.js';
import { creaPersone } from './persone3d.js';
import { semeDaTesto, completa } from '../mondo/rumore.js';
import { creaCielo, posizioneSole, visibilitaDelGiorno, CICLO } from './cielo.js';
import { creaMusica } from './musica.js';
import { creaSeguito3d } from './seguito3d.js';
import { creaCompagni3d } from './compagni3d.js';
import { creaProfilatore, creaPercorso, GRUPPI, FAMIGLIE, BUDGET_GPU, BUDGET_GPU_BORGO, RAGGIO_BORGO, budgetDi, creaQualita, edificioPerMateriale } from './prestazioni.js';

const LONTANO = 130000;                   // m: distanza massima disegnata dalla camera
const PARAMETRI = new URL(window.location.href).searchParams;
// Tavullia (scena di prova): dal menu d'avvio (partita Libera), dal salvataggio o con ?terreno=tavullia (vedi init).
let TAVULLIA = PARAMETRI.get('terreno') === 'tavullia';
// Clima delle case (freddo | temperato | caldo). `?clima=` lo forza ovunque, per provare gli stili; senza, il clima
// del luogo dal bioma e dalla temperatura della Carta (climaDelLuogo, M8). Tavullia non ha Carta: temperato.
// x, z sono in metri del mondo. Le case di campagna ne chiedono uno per blocco (una cella di clima è 1 km, il blocco
// 2 km): sul confine fra due climi tutto il blocco prende quello del centro, in cambio di un solo kit di edifici.
const CLIMA_FORZATO = ['freddo', 'temperato', 'caldo'].includes(PARAMETRI.get('clima')) ? PARAMETRI.get('clima') : null;
const climaDi = (x, z) => CLIMA_FORZATO ?? (carta ? climaDelLuogo(carta, x, z) : 'temperato');
// Ambiente del piede delle mura (prato | bosco | monte | freddo | secco): `?ambiente=` lo forza, per provarli.
const AMBIENTE_FORZATO = ['prato', 'bosco', 'monte', 'freddo', 'secco'].includes(PARAMETRI.get('ambiente')) ? PARAMETRI.get('ambiente') : null;
const PROVA_PRESTAZIONI = PARAMETRI.has('prova');             // percorso di prova: niente salvataggi (vedi init)
// ?visita: come ?prova (niente menu né salvataggi, &centro=x,z) ma senza il giro automatico delle prestazioni: per guardare
// un punto (link di prova delle PR). Segnalato dall'utente il 30/11: ?prova faceva partire 35 s di misure a ogni controllo.
const VISITA = PARAMETRI.has('visita');
// `&rango=<id>` (garzone, scudiero, errante, esperto, maestro, veterano, leggenda): solo per guardare l'abito di quel
// rango fuori dalla Storia; cambia il modello, non lo stato del cavaliere.
const RANGO_URL = PARAMETRI.get('rango');
// Corpo unico con scheletro (knight3d.js, buildCorpoUnico) per tutti i ranghi; &corpo=vecchio: il modello a pezzi.
usaCorpoNuovo(PARAMETRI.get('corpo') !== 'vecchio');
const rangoDaVedere = () => (RANGO_URL && !inStoria() ? RANGO_URL : Knight.rango);
// Modalità reale: la Carta e le Scene sul rilievo vero di Nord Marche e Romagna. Si sceglie nel menu d'avvio («Mondo»), con
// partite a parte (Save.mondo). ?mondo=reale da solo è la scorciatoia di sviluppo: parte come il percorso di prova (niente
// menu, niente salvataggi letti né scritti; &centro=x,z); con ?storia o ?libera usa invece le partite del mondo reale.
const REGIONE_URL = regioneDaUrl(PARAMETRI.get('mondo'));   // ?mondo=reale: Nord Marche (js/mondo/reale.js, REGIONI)
const SENZA_SALVATAGGI = PROVA_PRESTAZIONI || VISITA || (!!REGIONE_URL && !PARAMETRI.has('storia') && !PARAMETRI.has('libera'));
// &ora=H (0–24, con ?visita o ?prova): luce del cielo e finestre ferme a quell'ora, per guardare e misurare mezzogiorno,
// tramonto e notte (il tempo del gioco scorre lo stesso).
const ORA_LUCE = (() => { const h = Number(PARAMETRI.get('ora')); return SENZA_SALVATAGGI && PARAMETRI.has('ora') && h >= 0 && h <= 24 ? h % 24 : null; })();
// Luce a passi (richiesta dell'utente, 14/12/2026: l'ombra dei merli si spostava a scatti ogni ~20 s; vuole la luce
// tipica dell'ora, non un sole che segue i minuti): sole, cielo e luci seguono l'ora del gioco a passi di `passo` ore
// (15 minuti), e ogni passo sfuma in `sfuma` s reali. Col sole entro `basso`° dall'orizzonte i passi sono di
// `passoBasso` ore (3 minuti): alba e tramonto restano graduali, a passi di colore piccoli (sotto 8° le ombre vere
// sfumano già, #657). Un salto di oltre `salto` ore (sonno, attesa lunga) arriva subito. Durante la sfumatura la mappa
// d'ombra si ridisegna a fotogrammi alterni (luceInMoto), poi resta ferma fino al passo dopo.
const LUCE_PASSI = { passo: 0.25, passoBasso: 1 / 20, basso: 8, sfuma: 4, salto: 1 };
const _luce = { da: null, a: null, t0: 0, mostrata: null };
/** Differenza fra due ore sul quadrante di 24, in (−12, 12]. */
const _dOra = (b, a) => { let d = (b - a) % 24; if (d > 12) d -= 24; if (d <= -12) d += 24; return d; };
function oraDellaLuce() {
  if (ORA_LUCE !== null) return ORA_LUCE;
  const h = Calendar.oraDelGiorno(), now = performance.now(), L = LUCE_PASSI;
  const passo = Math.abs(posizioneSole(h).altezza) < L.basso ? L.passoBasso : L.passo;
  const q = Math.floor(h / passo + 1e-6) * passo;
  if (_luce.a === null || Math.abs(_dOra(q, _luce.a)) > L.salto) {          // primo fotogramma o salto lungo: subito
    _luce.da = _luce.a = _luce.mostrata = q; _luce.t0 = -Infinity;
  } else if (_dOra(q, _luce.a) > 1e-6) {                                     // passo nuovo (mai indietro)
    _luce.da = _luce.mostrata; _luce.a = q; _luce.t0 = now;
  }
  const t = Math.min(1, (now - _luce.t0) / (L.sfuma * 1000));
  _luce.mostrata = ((_luce.da + _dOra(_luce.a, _luce.da) * THREE.MathUtils.smoothstep(t, 0, 1)) % 24 + 24) % 24;
  return _luce.mostrata;
}
/** La luce sta sfumando verso il passo nuovo (le ombre vere si ridisegnano più spesso). */
const luceInMoto = () => ORA_LUCE === null && performance.now() - _luce.t0 < LUCE_PASSI.sfuma * 1000 + 100;
let regione = REGIONE_URL;                // regione della partita in corso (null: mondo generato), da init
// ?persone=capsule: torna al segnaposto a capsula di abitanti3d.js, per confrontarlo coi modelli (persone3d.js).
const PERSONE_CAPSULE = PARAMETRI.get('persone') === 'capsule';
// Punti con nome per le prove (docs/PRESTAZIONI.md, «Punti di prova»), scelti a ogni caricamento dalla Carta del seme, così
// restano validi quando il generatore cambia il mondo: &punto=bosco (il blocco più fitto di bosco sulla terraferma:
// caso peggiore della vegetazione), &punto=borgo (dentro il borgo di partenza: in piazza, o a metà della via principale)
// e &punto=partenza (fuori dalla porta del borgo di partenza).
// ?centro=x,z (m del mondo) fissa un punto a mano. Il riquadro finale riporta le coordinate effettive del giro.
const PUNTO_PROVA = PARAMETRI.get('punto');
const CENTRO_PROVA = (() => {                                   // ?centro=x,z (m del mondo) per il percorso di prova
  const v = (PARAMETRI.get('centro') || '').split(',').map(Number);
  return v.length === 2 && v.every(Number.isFinite) ? v : null;
})();
let avvisoPuntoProva = '';                // riga d'avviso del riquadro finale (punto finito in acqua, spostato)
// Il blocco più boscoso della Carta: cella con più bosco nel quadrato di 7 km attorno, con la cella e le 8 vicine
// all'asciutto (niente mare, laghi, fiumi, paludi). A parità, la più vicina al centro della Carta. ~50 mila celle: pochi ms.
function puntoBosco(c) {
  const { cols, rows } = c, R = 3;
  const asciutta = (i) => !c.mare[i] && (!c.acque || c.acque[i] === 0) && c.bioma[i] !== BIOMA.ACQUA
    && c.bioma[i] !== BIOMA.FIUME && c.bioma[i] !== BIOMA.PALUDE;
  let best = null, bv = -1, bd = Infinity;
  for (let r = R; r < rows - R; r++) {
    for (let x = R; x < cols - R; x++) {
      if (c.bioma[r * cols + x] !== BIOMA.FORESTA) continue;
      let ok = true;
      for (let dr = -1; dr <= 1 && ok; dr++) for (let dx = -1; dx <= 1; dx++) if (!asciutta((r + dr) * cols + x + dx)) { ok = false; break; }
      if (!ok) continue;
      let v = 0;
      for (let dr = -R; dr <= R; dr++) for (let dx = -R; dx <= R; dx++) if (c.bioma[(r + dr) * cols + x + dx] === BIOMA.FORESTA) v++;
      const d = (x - cols / 2) ** 2 + (r - rows / 2) ** 2;
      if (v > bv || (v === bv && d < bd)) { bv = v; bd = d; best = { cx: (x + 0.5) * c.cella, cz: (r + 0.5) * c.cella }; }
    }
  }
  return best;
}
// Il cavaliere al centro del blocco: se lì è acqua profonda, il punto percorribile più vicino (fino a 1 km) e un avviso.
// x0, z0: m locali della Scena.
function cavaliereAllAsciutto(x0 = 0, z0 = 0) {
  if (suolo.percorribile(x0, z0)) { posizionaCavaliere(x0, z0, Math.PI); return; }
  for (let d = 20; d <= 1000; d += 20) {
    const n = Math.ceil(2 * Math.PI * d / 20);
    for (let k = 0; k < n; k++) {
      const a = k / n * 2 * Math.PI, x = x0 + d * Math.sin(a), z = z0 + d * Math.cos(a);
      if (suolo.contains(x, z) && suolo.percorribile(x, z)) {
        posizionaCavaliere(x, z, Math.PI);
        avvisoPuntoProva = `⚠ il centro del blocco era in acqua: cavaliere spostato di ${d} m`;
        return;
      }
    }
  }
  posizionaCavaliere(x0, z0, Math.PI);
  avvisoPuntoProva = '⚠ il cavaliere è in acqua: misure non confrontabili, scegli un altro punto';
}
// &punto=borgo: un punto libero dentro le mura del borgo del sito, in piazza (centro, poi anelli verso il bordo) o, senza
// piazza, a metà della via principale. Libero = percorribile e fuori da muri ed edifici di ogni rocca. null se non c'è.
function puntoNelBorgo(sito) {
  const B = rocche.find((r) => r.tipo === 'borgo' && r.luogo && r.luogo.id === sito.id);
  if (!B) return null;
  const libero = (x, z) => B.dentro(x, z) && suolo.percorribile(x, z)
    && !rocche.some((r) => { const q = r.spingiFuori(x, z, 0.6); return q && Math.hypot(q.x - x, q.z - z) > 0.05; });
  const candidati = [];
  if (B.piazza) {
    const { x, z, r } = B.piazza;
    candidati.push([x, z, 'in piazza']);
    for (let f = 0.15; f <= 0.8; f += 0.15) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2;
      candidati.push([x + Math.cos(a) * r * f, z + Math.sin(a) * r * f, 'in piazza']);
    }
  }
  const via = B.strade?.find((s) => s.tipo === 'via')?.punti;
  if (via?.length) {
    for (let d = 0; d <= Math.floor(via.length / 2); d++) for (const i of [Math.floor(via.length / 2) - d, Math.floor(via.length / 2) + d]) {
      if (via[i]) candidati.push([...B.inBlocco(via[i][0], via[i][1]), 'sulla via principale']);
    }
  }
  for (const [x, z, dove] of candidati) if (libero(x, z)) return { x, z, dove };
  return null;
}
const COLORE_ACQUA = '#4d7282';
const PROFONDITA_GUADO = 0.9;             // m d'acqua oltre i quali il cavaliere non entra (fiumi piccoli: si guadano)

// ─── Renderer, scena, camera ────────────────────────────────────────────
const canvas = document.getElementById('scena');
// Buffer di profondità logaritmico: dal cavaliere a pochi metri fino all'orizzonte a ~110 km senza che le
// superfici lontane (costa e mare, versanti vicini) si contendano i pixel.
// Profondità (docs/PRESTAZIONI.md, passo 2). Predefinita: **invertita** (EXT_clip_control). Misura sulla scheda di
// riferimento, bosco fitto: 46,3 → 71,7 FPS rispetto alla logaritmica, che scrive la profondità in ogni pixel e impedisce
// alla scheda di scartare in anticipo i pixel nascosti; nessuno sfarfallio visto dall'utente. Se il browser non ha
// EXT_clip_control si ripiega sulla logaritmica (con la normale, da 0,2 m a 130 km, il lontano sfarfallerebbe).
// Per le prove: ?profondita=log | invertita | normale e ?msaa=0 (senza MSAA: +24 % FPS nel bosco fitto, ma bordi
// seghettati: candidato per un preset «basso»).
const PROFONDITA = (() => {
  const scelta = PARAMETRI.get('profondita');
  if (['log', 'invertita', 'normale'].includes(scelta)) return scelta;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ok = !!gl && (gl.getSupportedExtensions() || []).includes('EXT_clip_control');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return ok ? 'invertita' : 'log';
  } catch {
    return 'log';
  }
})();
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: PARAMETRI.get('msaa') !== '0',
  logarithmicDepthBuffer: PROFONDITA === 'log', reversedDepthBuffer: PROFONDITA === 'invertita',
});
// Tone mapping (luci e contrasti più forti, deciso dall'utente il 12/12/2026; docs/GRAFICA_3D.md, «Luce e tone mapping»):
// ACES (esposizione 1: toni medi appena più chiari di prima, ombre più profonde, chiari che non bruciano), così il
// sole può essere più forte. &tono=agx|neutro|no per il confronto (provato: AgX schiarisce le ombre e appiattisce,
// l'opposto di quanto chiesto; neutro scurisce le ombre senza dare contrasto ai toni medi). Le sorgenti di luce (fiamme, aloni, chiarori, luci lontane) restano fuori
// (toneMapped: false); cielo e nebbia compensano la curva (cielo.js, coloreSchermo).
const TONI = {
  aces: [THREE.ACESFilmicToneMapping, 1.0], agx: [THREE.AgXToneMapping, 1.05],
  neutro: [THREE.NeutralToneMapping, 1.0], no: [THREE.NoToneMapping, 1.0],
};
[renderer.toneMapping, renderer.toneMappingExposure] = TONI[PARAMETRI.get('tono')] || TONI.aces;
if (Number(PARAMETRI.get('esposizione')) > 0) renderer.toneMappingExposure = Number(PARAMETRI.get('esposizione'));   // prove
const profilatore = creaProfilatore(renderer);   // tempi GPU/CPU (docs/PRESTAZIONI.md, passo 1)
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
// Cielo: luci del giorno e della notte, colore del cielo, nebbia (cielo.js).
const cieloScena = creaCielo(scene, renderer);
const { sole } = cieloScena;

// Qualità (F2, ?qualita=basso|medio|alto, ricordata nel browser) e risoluzione adattiva: prestazioni.js.
/** Micro-rilievo di prato e neve nello shader del suolo: spento nella qualità bassa. */
function applicaRilievo(acceso, radice = scene) {
  radice.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || m?.customProgramCacheKey?.() !== 'suolo-mondo') return;
    const d = { ...(m.defines || {}) };
    if (acceso) delete d.SENZA_RILIEVO; else d.SENZA_RILIEVO = '';
    m.defines = d;
    m.needsUpdate = true;
  });
}
// ─── Ombre vere del sole vicino al cavaliere (docs/PRESTAZIONI.md, «Ombre del sole») ───
// Una shadow map del sole su un quadrato di `lato` m che segue il cavaliere, agganciata alla griglia dei suoi texel (niente
// sfarfallio camminando). Proiettano: edifici, alberi e arbusti fino a `vegetazioneFino` m (livelli vicini), persone,
// cavallo, cavaliere, carri, seguito; ricevono il terreno e gli edifici. Fuori dal quadrato restano le ombre finte di
// prima (quelle della vegetazione sul terreno sfumano via dentro: uOmbraVera in terrain.js). Lato della mappa per
// qualità (PRESET_QUALITA.ombre: alta 2048, media 1024, bassa spente). La mappa si ridisegna una volta per fotogramma
// (non a ogni render del profilatore) e solo di giorno. &ombre=no le spegne per il confronto.
// `ogni`: la mappa si ridisegna un fotogramma ogni `ogni` (a 60 FPS le ombre di chi si muove a 30 al secondo; il
// quadrato si sposta solo insieme alla mappa, così ombra e oggetti restano allineati).
// Mappa ridisegnata solo quando serve (deciso dall'utente il 13/12/2026, misura nel borgo GPU 18,1 su 15,5): proiettano
// solo cose ferme (edifici e alberi vicini); cavaliere, cavallo, carri e seguito hanno l'ombra a disco. La mappa si
// ridisegna quando il cavaliere si allontana di `passo` m dal centro della mappa, quando il sole gira di `gradi`° o
// quando compaiono cose nuove che proiettano (cambio di blocco, qualità).
const OMBRE_SOLE = { lato: 70, distanza: 300, vegetazioneFino: 40, bias: -0.0004, normalBias: 0.06, passo: 8, gradi: 0.5,
  sfuma: [0.03, 0.14] };   // y del sole (≈ 1,7° → 8°): le ombre vere da 0 a piene (dissolvenza all'alba e al tramonto)
const _ombraCentro = new THREE.Vector3(), _ombraDir = new THREE.Vector3();
let _ombraDaRifare = true, _fotoLuce = 0, _luceMuoveva = false;
const OMBRE_VIETATE = PARAMETRI.get('ombre') === 'no';
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
{
  const C = sole.shadow.camera, m = OMBRE_SOLE.lato / 2;
  C.left = -m; C.right = m; C.top = m; C.bottom = -m;
  C.near = 1; C.far = OMBRE_SOLE.distanza * 2;
  sole.shadow.bias = OMBRE_SOLE.bias;
  sole.shadow.normalBias = OMBRE_SOLE.normalBias;
  scene.add(sole.target);
}
/** Lato (px) della mappa: 0 spegne. Cambiare acceso/spento ricompila i materiali (una volta). */
function applicaOmbre(lato, morbide = true) {
  const accese = lato > 0 && !OMBRE_VIETATE, tipo = morbide ? THREE.PCFShadowMap : THREE.BasicShadowMap;
  if (renderer.shadowMap.enabled !== accese || (accese && renderer.shadowMap.type !== tipo)) {
    renderer.shadowMap.enabled = accese;
    renderer.shadowMap.type = tipo;
    sole.castShadow = accese;
    scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) m.needsUpdate = true; });
  }
  _ombraDaRifare = true;
  if (accese && sole.shadow.mapSize.x !== lato) {
    sole.shadow.mapSize.set(lato, lato);
    sole.shadow.map?.dispose();
    sole.shadow.map = null;
  }
}
const qualita = creaQualita(renderer, profilatore, PARAMETRI.get('qualita') || (() => {
  try { return localStorage.getItem('kd-qualita'); } catch { return null; }
})() || 'medio', applicaRilievo, applicaOmbre);
qualita.imposta(qualita.chiave);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.2, LONTANO);

// Le pareti del castello hanno una piccola luce propria (luce riflessa): di notte va abbassata,
// altrimenti brillano. Si raccolgono una volta i materiali con emissive e la loro intensità di base.
let emissivi = [];
function raccogliEmissivi(radice) {
  radice.traverse((o) => {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.emissive && !emissivi.some((e) => e.m === m)) emissivi.push({ m, base: m.emissive.clone() });
    }
  });
}

/** Cielo e luci dell'ora; poi le luci proprie di mura e castello e le ombre finte di cavaliere e cavallo. */
// Copia di cieloScena.luceGiorno (0 notte → 1 giorno) con il nome di prima del passo 0: altre sessioni la usano
// già nei loro branch (luci lontane, luci di rocche e borghi), così le loro unioni restano valide.
let _luceGiorno = 1;
const musica = creaMusica();             // musica di sottofondo (musica.js, assets/audio/)
function aggiornaCielo() {
  const cambiato = cieloScena.aggiorna(oraDellaLuce());
  _luceGiorno = cieloScena.luceGiorno;
  if (!cambiato) return;
  const giorno = _luceGiorno;
  const luceRiflessa = (0.2 + 0.8 * giorno) * (1 + (CICLO.riempimento.riflessa - 1) * cieloScena.pienoGiorno);
  impostaOmbraPietre(cieloScena.pienoGiorno, CICLO.riempimento.ombra);
  for (const e of emissivi) e.m.emissive.copy(e.base).multiplyScalar(luceRiflessa);
  const ombra = knight && knight.object.getObjectByName('ombra-cavaliere');
  if (ombra) ombra.material.opacity = 0.35 + 0.65 * giorno;
  const ombraCavallo = cavallo && cavallo.object.getObjectByName('ombra-cavallo');
  if (ombraCavallo) ombraCavallo.material.opacity = 0.35 + 0.65 * giorno;
}

// ─── HUD ────────────────────────────────────────────────────────────────
const hud = document.getElementById('hud');
function avvisoHud(testo, classe = 'avviso') {
  const el = document.createElement('div');
  el.className = classe;
  el.textContent = testo;
  hud.appendChild(el);
  return el;
}

// Messaggio temporaneo al centro in alto (uno alla volta).
let _messaggio = null;
let _messaggioTimer = 0;
function messaggio(testo, ms = 4500) {
  if (!_messaggio) _messaggio = avvisoHud('', 'messaggio');
  _messaggio.textContent = testo;
  _messaggio.hidden = false;
  clearTimeout(_messaggioTimer);
  _messaggioTimer = setTimeout(() => { _messaggio.hidden = true; }, ms);
}

// ─── Schermata di caricamento (generazione del mondo nel Web Worker) ───
const caricamento = document.createElement('div');
caricamento.id = 'caricamento';
caricamento.hidden = true;
caricamento.innerHTML = '<div class="riquadro"><div class="titolo">Generazione del mondo</div>'
  + '<div class="fase">…</div><div class="barra"><i></i></div><div class="tempo"><span class="pct">0 %</span><span class="sec"></span></div></div>';
document.body.appendChild(caricamento);
const elFase = caricamento.querySelector('.fase'), elBarra = caricamento.querySelector('.barra i');
const elPct = caricamento.querySelector('.pct'), elSec = caricamento.querySelector('.sec');
// Percentuale vera (pesi per fase nel Worker, js/mondo/lavoratore.js) e secondi trascorsi, aggiornati ogni secondo.
let _t0Caricamento = 0, _orologioCaricamento = 0;
const secondiCaricamento = () => { elSec.textContent = `${Math.floor((performance.now() - _t0Caricamento) / 1000)} s`; };
function mostraCaricamento(testo, frazione) {
  if (caricamento.hidden || !_orologioCaricamento) {
    _t0Caricamento = performance.now();
    clearInterval(_orologioCaricamento);
    _orologioCaricamento = setInterval(secondiCaricamento, 1000);
    secondiCaricamento();
  }
  caricamento.hidden = false;
  elFase.textContent = testo ? testo[0].toUpperCase() + testo.slice(1) : '';
  const p = Math.round(Math.min(1, Math.max(0, frazione)) * 100);
  elBarra.style.width = `${p}%`;
  elPct.textContent = `${p} %`;
}
function chiudiCaricamento() {
  clearInterval(_orologioCaricamento);
  _orologioCaricamento = 0;
  caricamento.hidden = true;
}

/** Carta del mondo per un seme, dal Worker (con cache; ?rigenera la ignora), con la schermata di caricamento. */
async function cartaDelMondo(seme) {
  mostraCaricamento('Generazione del mondo', 0);
  try {
    // Partite sicure: una partita che si salva ha il suo mondo nell'archivio «mondi» (js/mondo/lavoratore.js).
    const partita = SENZA_SALVATAGGI || nonSalvare ? null : Save.partita;
    const c = await generaCartaAsincrona(seme, {
      avanzamento: mostraCaricamento, cache: !PARAMETRI.has('rigenera'), regione,
      partita, versioneNata: partita ? Save.firmaSalvata?.versione : null,
    });
    if (partita && !c.mondoConservato) console.warn('[mondi] il mondo di questa partita non è conservato nel browser');
    if (partita && Save.firmaSalvata && c.versioneMondo && c.versioneMondo !== Save.firmaSalvata.versione) {
      console.warn('[mondi] la partita è nata con un altro generatore: il mondo è stato rifatto con quello di oggi');
    }
    return c;
  } finally {
    chiudiCaricamento();
  }
}

const _cacheHud = new Map();               // tocca il DOM solo quando un valore cambia
function imposta(chiave, applica, valore) {
  if (_cacheHud.get(chiave) === valore) return;
  _cacheHud.set(chiave, valore);
  applica(valore);
}

// ─── Terreno, cavaliere, camera ─────────────────────────────────────────
let terrain = null;                       // terreno della Scena attuale
let knight = null;
let castle = null;                        // solo a Tavullia (fino a «rocca e borgo»)
let rocche = [];                          // M7, passo 3: rocche del mondo generato nel blocco (o vicine)
let ponti = [], gruppoPonti = null;       // strade, passo 4: ponti del blocco (suolo e ostacoli, js/3d/acqua.js)
let acqua = null;                         // superficie del mare a quota 0, se la Scena ne ha
let orizzonte = null;                     // terreno lontano attorno alla Scena (solo mondo generato)
let cartelli = null;                      // cartelli di legno ai crocevia e all'arrivo nei luoghi (cartelli3d.js)
let cartelloVicino = null;                // il cartello vicino (cartelli3d.js, voci), mostrato da vicino nel pannello in alto

// Cartello visto da vicino (richiesta dell'utente): avvicinandosi, in alto compare il cartello come lo si vedrebbe di
// persona, con le frecce girate secondo la vista. Si ridisegna solo se cambiano il cartello o la direzione (10°).
const PANNELLO_CARTELLO = { distanza: 4.5 };
let _pannelloCartello = null, _pannelloChiave = '';
const _avantiCamera = new THREE.Vector3();
function aggiornaPannelloCartello() {
  if (!_pannelloCartello) {
    const el = document.createElement('div');
    el.id = 'cartello-vicino';
    el.style.cssText = 'position:fixed;top:96px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:6;'
      + 'filter:drop-shadow(0 6px 10px rgba(0,0,0,0.55));transition:opacity .25s;opacity:0';
    el.appendChild(document.createElement('canvas'));
    document.body.appendChild(el);
    _pannelloCartello = el;
  }
  const v = cronista || percorso ? null : cartelloVicino;
  if (!v) { _pannelloCartello.style.opacity = '0'; _pannelloChiave = ''; return; }
  camera.getWorldDirection(_avantiCamera);
  const l = Math.hypot(_avantiCamera.x, _avantiCamera.z) || 1, fx = _avantiCamera.x / l, fz = _avantiCamera.z / l;
  const chiave = `${v.x},${v.z},${Math.round(Math.atan2(fz, fx) * 18 / Math.PI)}`;
  if (chiave !== _pannelloChiave) { disegnaPannello(_pannelloCartello.firstChild, v, fx, fz); _pannelloChiave = chiave; }
  _pannelloCartello.style.opacity = '1';
}
let acqueScena = null;                    // fiumi e laghi in quota della Scena (mesh)
let livelliAcqua = null;                  // { fiume, lago, cols, cell, half }: pelo dell'acqua per vertice
let carta = null;                         // Carta del mondo generato (null a Tavullia)
let casate = null;                        // casate generate dalla Carta (js/mondo/fazioni.js, anticipo di G3), o null
let scenaAttuale = null;                  // { tipo: 'tavullia' } | { tipo: 'mondo', cx, cz } (centro, m del mondo)
let statPendenze = '';                    // percentili della pendenza della Scena (F3)
let vegetazione = null;                   // alberi, arbusti, rocce della Scena (vegetazione3d.js)
let legnaBlocco = null;                   // conteggio della legna del blocco (contaLegna), coordinate della Scena
let villaggi = [];                        // M8: villaggi, ovili, monasteri ed eremi del blocco (villaggio3d.js)
let campagna = null;                      // M7, passo 5: case di campagna del blocco (edifici3d.js)
let abitanti = null;                      // M7, passo 7: persone di rocche e borghi (abitanti3d.js)
let carri = null;                         // veicoli sulle strade (carri3d.js): uno per Carta, resta ai cambi di blocco
// &esempi=figure (figure3d.js, 22/12/2026): popolano e cavallo modellati accanto a quelli del gioco, per confrontarli.
// Senza il parametro il modulo non si carica nemmeno.
let _esempi = PARAMETRI.get('esempi') === 'figure' ? null : undefined;
function aggiornaEsempiFigure(dt) {
  if (_esempi === null && knight && scenaAttuale && suolo) {
    _esempi = 'carico';
    import('./figure3d.js').then((m) => {
      _esempi = m.creaEsempiFigure(scene, suolo, knight.stato);
      window.kdEsempi = _esempi;
      console.info('Esempi di figure:', JSON.stringify(_esempi.conta()));
    }).catch((e) => { console.error('Esempi di figure:', e); _esempi = 'errore'; });
  } else if (_esempi?.update) _esempi.update(dt);
}
let vegetazioneVisibile = true;           // tasto V
// Il blocco del mondo si centra sulla griglia fissa del mondo (centroBlocco): le coordinate locali chieste per la
// Scena (rispetto al centro richiesto) si spostano di tanto in posizionaCavaliere.
let scostamento = { x: 0, z: 0 };

// Suolo calpestabile della Scena attuale: terreno + superfici costruite (cortile, rampa). Cavaliere e
// camera ricevono questi oggetti una volta sola; cambiando Scena cambia solo ciò a cui rimandano.
let _suolo = null;
const _sullaStrada = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' };
const suolo = {
  getHeight: (x, z) => _suolo.getHeight(x, z),
  getSlope: (x, z) => _suolo.getSlope(x, z),
  contains: (x, z) => _suolo.contains(x, z),
  percorribile: (x, z) => {
    const h = _suolo.getHeight(x, z);
    if (h <= -PROFONDITA_GUADO) return false;                    // mare
    const l = livelloAcquaIn(x, z);
    return Number.isNaN(l) || l - h <= PROFONDITA_GUADO;          // fiumi profondi e laghi
  },
  // Sulla carreggiata di una strada o di un sentiero (js/mondo/strade.js): in salita si rallenta meno.
  suStrada: (x, z) => {
    const m = _suolo?.meta?.centroMondo, c = carta;
    if (!m || !c) return false;
    distanzaStrada(c, m.x + x, m.z + z, _sullaStrada);
    return _sullaStrada.d <= _sullaStrada.semi + 0.5;
  },
  get half() { return _suolo.half; },
  get size() { return _suolo.size; },
  get minElev() { return _suolo.minElev; },
  get maxElev() { return _suolo.maxElev; },
  get meta() { return _suolo.meta; },
};
/**
 * Pelo dell'acqua di fiumi, laghi in quota e paludi nel punto, o NaN: il più alto fra i quattro vertici della cella del
 * blocco che hanno acqua. Prima era il vertice più vicino (segnalato dall'utente: cavaliere sommerso a pochi metri dal
 * guado): con la maglia da 7,8 m, accanto a una soglia o a una riva il vertice più vicino era asciutto e il cavaliere
 * entrava nell'acqua profonda fino a ~4 m dentro.
 */
function livelloAcquaIn(x, z) {
  const L = livelliAcqua;
  if (!L) return NaN;
  const fx = (x + L.half) / L.cell, fz = (z + L.half) / L.cell;
  const c0 = Math.floor(fx), r0 = Math.floor(fz);
  let l = NaN;
  for (let dr = 0; dr <= 1; dr++) for (let dc = 0; dc <= 1; dc++) {
    const c = c0 + dc, r = r0 + dr;
    if (c < 0 || r < 0 || c >= L.cols || r >= L.cols) continue;
    const i = r * L.cols + c, a = L.fiume[i], b = L.lago[i];
    // Paludi: nel canale del fiume coperto dalla palude (js/mondo/scena.js, FIUME_PALUDE) la camera restava sul fondo.
    const p = L.palude ? L.palude[i] : NaN;
    for (const v of [a, b, p]) if (!Number.isNaN(v) && !(v <= l)) l = v;
  }
  return l;
}
// La camera non scende sotto il pelo dell'acqua (mare, fiumi, laghi).
const suoloCamera = {
  getHeight: (x, z) => {
    let h = _suolo.getHeight(x, z);
    if (acqua && h < 0) h = 0;
    const l = livelloAcquaIn(x, z);
    return Number.isNaN(l) || l < h ? h : l;
  },
  getSlope: (x, z) => _suolo.getSlope(x, z),
  contains: (x, z) => _suolo.contains(x, z),
  get half() { return _suolo.half; },
};
const ostacoli = [];                      // spingono fuori il cavaliere (mura del castello)
const occlusori = [];                     // bloccano la vista della camera
let cam = null;                           // camera alle spalle del cavaliere
let cavallo = null;                       // il cavallo del cavaliere (js/3d/cavallo3d.js)
let controls = null;                      // camera libera di debug (tasto C)
let modoCamera = 'segui';                 // 'segui' | 'libera'
const ALTEZZA_MIN_LIBERA = 3;             // m sopra il terreno, camera libera

// ─── Partita: modalità, nuova o ripresa dal salvataggio automatico ─────
// G1 (docs/EARLY_GAME.md §7): Storia (dalla Veglia) o Libera (senza storia, strumenti di sviluppo), scelte nel menu
// d'avvio prima della generazione del mondo; ognuna ha il suo autosave (Save.slotAutosave).
let modalita = 'libera';
const inStoria = () => modalita === 'storia';
let nonSalvare = false;                   // true mentre si torna al menu dopo aver salvato, o nel percorso di prova

/** Stato di una partita nuova. Storia: il garzone della Veglia. Libera: Cavaliere Errante già armato, fuori Veglia. */
function nuovaPartitaDati(m, nome, usanze = m === 'storia', arco = 'sandbox') {
  Save.partita = Save.nuovaIdentita();
  Save.firmaSalvata = null;                              // partite sicure: il mondo nuovo si firma al primo salvataggio
  Save.ripresaDiProva = false;
  Knight.init(nome || nomeCasuale());
  Calendar.init();
  // ?visita&ora=H (prove): la visita comincia all'ora H del primo giorno invece che a Prima (e la luce resta ferma lì).
  // ?visita&dalle=H: comincia all'ora H e il tempo scorre (per guardare l'alba e il tramonto che passano).
  const oraVisita = VISITA ? Number(PARAMETRI.get('ora') ?? PARAMETRI.get('dalle')) : NaN;
  if (Number.isFinite(oraVisita)) {
    Calendar.avanzaFrazione(((oraVisita - CALENDAR.ORA_INIZIO_GIORNO) % 24 + 24) % 24 * CALENDAR.PASSI_PER_GIORNO / 24);
  }
  if (typeof Events !== 'undefined' && Events.reset) Events.reset();
  if (typeof News !== 'undefined' && News.reset) News.reset();
  if (typeof Incarichi !== 'undefined') Incarichi.reset();
  if (typeof Conoscenza !== 'undefined') Conoscenza.reset();
  Guida.reset(usanze);                                   // usanze del regno: Storia accese, Libera spente (menu)
  if (typeof Archi !== 'undefined') Archi.reset(m === 'storia' ? arco : 'sandbox');   // G6: l'arco si sceglie solo in Storia
  if (typeof Libro !== 'undefined') Libro.reset();     // G6: il libro comincia a fine Veglia (libroControlla)
  if (m === 'libera') {
    Knight.promuovi('errante');
    Object.assign(Knight.equip, { arma: 'Spada da arme', armatura: 'Cotta di maglia', scudo: 'Scudo di legno' });
    Knight.oro = 60;
    Knight.zaino = ['Pane e formaggio', 'Pane e formaggio', 'Carne secca e mele', 'Bende di lino', 'Torcia', 'Torcia'];
    Knight.equip.cintura = 'Acciarino e pietra focaia';
    Knight.addestramento = typeof VEGLIA_SOGLIA_ADDESTRAMENTO !== 'undefined' ? VEGLIA_SOGLIA_ADDESTRAMENTO : 5;
    Calendar.fineVeglia();
    Knight.via = 'ventura';
    Knight.cavallo = Items.makeMount('ronzino');   // isMounted conta solo in sella (Knight.inSella)
  }
}

function salvaOra() {
  if (knight && !nonSalvare) Save.save(Save.slotAutosave(modalita));
}

/** F8: salva e torna al menu d'avvio (lì si continua, si cambia modalità o si comincia una partita nuova). */
// F8: al menu dall'indirizzo base. Restano solo le preferenze di disegno (elenco esplicito); ogni parametro di avvio o di
// prova (seme, storia, visita, prova, punto, centro, corteo, rango…) si toglie, altrimenti la pagina ripartirebbe uguale.
const PARAMETRI_DA_TENERE = ['qualita', 'msaa', 'profondita', 'tono'];
function indirizzoDelMenu() {
  const url = new URL(window.location.href), tenuti = new URLSearchParams();
  for (const k of PARAMETRI_DA_TENERE) if (url.searchParams.has(k)) tenuti.set(k, url.searchParams.get(k));
  url.search = tenuti.toString();
  url.hash = '';
  return url.href;
}
function tornaAlMenu() {
  salvaOra();
  nonSalvare = true;
  Save.stopAutosave();
  window.location.replace(indirizzoDelMenu());
}

/** In Storia gli strumenti di sviluppo sono spenti: avvisa e dice di no. */
function soloInLibera(cosa) {
  if (!inStoria()) return true;
  messaggio(`${cosa}: solo nella modalità Libera (F8 torna al menu).`);
  return false;
}

// Recupero da fermi: ~10 Forza per Passo di gioco (VIAGGIO.FORZA_RIPOSO_PER_PASSO), con lo stesso
// ritmo in tutti i modi in cui passa il tempo (aspettando davvero, con T o con R): nessuno conviene.
let _camminoPronto = false;               // viaggio sulla Carta (G2): biomaQui può servire prima che il cammino esista
const FERMO = 0.05;                        // m/s: sotto questa velocità il cavaliere è fermo
const _ore = (passi) => {
  const minuti = Math.round(passi * CALENDAR.SECONDI_PER_PASSO / 60);
  return minuti >= 60 ? `circa ${String(Math.round(minuti / 6) / 10).replace('.', ',')} ore` : `${minuti} minuti`;
};
const _guadagno = (prima) => {
  const g = Math.round(Knight.forza.cur - prima);
  return g > 0 ? `: Forza +${g}.` : '.';
};

// Avanza (T, solo per i test: niente salti di tempo senza motivo, docs/GDD.md §3): salto atomico
// all'inizio della prossima ora canonica. Da fermi si recupera come aspettando.
function avanza() {
  if (!knight || inPausa) return;
  if (!soloInLibera('Avanza (T)')) return;      // GDD §3: Avanza resta solo per i test
  if (knight.stato.velEffettiva > 0.1) { messaggio('Fermati prima di far passare il tempo.'); return; }
  const prima = Knight.forza.cur;
  const passi = Calendar.avanzaAllaProssimaOra();
  Knight.riposaPassi(passi);
  messaggio(`Lasci passare il tempo fino a ${Calendar.oraCanonica()} (${_ore(passi)})${_guadagno(prima)}`);
  salvaOra();
}

// Riposo (R): scorciatoia per il riposo pieno (docs/GDD.md §3). Da Vespri in poi si dorme all'aperto
// fino a Prima (la notte passa d'un colpo); di giorno una sosta di un Passo (~3 ore).
function riposa() {
  if (!knight || inPausa || cronista) return;
  if (knight.stato.velEffettiva > 0.1) { messaggio('Fermati prima di riposare.'); return; }
  const prima = Knight.forza.cur, stato = istantanea();
  const sera = Calendar.eNotte() || Calendar.indiceNelGiorno() === CALENDAR.INDICE_NOTTE - 1;
  let titolo, frasi;
  if (sera) {
    // Fuoco del campo: con l'acciarino, all'aperto e con legna vicino (o accanto a un fuoco che arde già).
    const k = knight.stato, f = fuocoCampo?.f.acceso ? fuocoCampo : null;
    const alFuoco = f && Math.hypot(f.lx - k.x, f.lz - k.z) < FUOCO.vicino;
    // Vicino a un fienile o a una grotta: il riparo (gratis, al coperto) prima del fuoco all'aperto.
    const o = _origine(), rip = !alFuoco && nelMondo() ? riparoQui(o.cx + k.x, o.cz + k.z) : null;
    if (rip) { if (rip.tipo === 'grotta') apriGrotta(rip); else apriRiparo(rip); return; }
    if (alFuoco || puoAccendere().ok) { apriFuoco(!alFuoco); return; }
    dormiAllAperto(false, puoAccendere().perche);
    return;
  } else {
    if (Knight.forza.cur >= Knight.forza.max) {
      messaggio('Sei riposato: la Forza è piena.');
      return;
    }
    Calendar.avanza(VIAGGIO.PASSI_SOSTA);
    Knight.riposaPassi(VIAGGIO.PASSI_SOSTA);
    messaggio(`Ti fermi a riposare (${_ore(VIAGGIO.PASSI_SOSTA)})${_guadagno(prima)}`);
    titolo = 'Una sosta';
    frasi = ['Ti siedi all\'ombra e lasci riposare le gambe.', 'Il tempo scorre lento; il fiato torna.'];
  }
  salvaOra();
  // Racconto della sosta (la meridiana segue le ore); poi la pergamena si chiude.
  raccontaAzione({ titolo, frasi, prima: stato, dopo: istantanea() }).then((fatto) => { if (fatto) cartaCronista.chiudi(); });
}

// ─── Attendi (T in Storia; js/attesa.js, regole dal cardine il 4/12/2026) ─────────────────────────────────────────────
// Fermi, a piedi o in sella, fuori dal combattimento e dalle Carte: una pressione di T = un Passo che scorre davvero
// (calendario, fame, paghe, mondo che si muove, notizie, scadenze: fra un Passo e l'altro i controlli di ogni secondo
// girano come camminando). T tenuto o premuto due volte: il menu (fino a Vespri, fino all'alba, più Passi). L'attesa
// si ferma da sola a un incontro, a una notizia nuova, a una carta che si apre; T la interrompe. Alla fine il riassunto
// nel riquadro degli avvisi e nella cronaca. In Libera T resta Avanza (strumento di sviluppo).
const ATTESA_GIOCO = { msPerPasso: 1100, doppio: 350, riparo: 60, strada: 40 };
let _attesa = null;                       // { smetti } durante un'attesa
let _tT = null;                           // attesa di una seconda pressione (o del tasto tenuto)
function tastoAttesa() {
  if (_attesa) { _attesa.smetti = true; return; }
  if (_tT) { clearTimeout(_tT); _tT = null; menuAttesa(); return; }
  _tT = setTimeout(() => { _tT = null; if (tasti.has('KeyT')) menuAttesa(); else attendi(1); }, ATTESA_GIOCO.doppio);
}
/** Perché ora non si può attendere ('' se si può). */
function nonSiAttende() {
  if (!knight || inPausa || cronista || cartaVista.aperta || riquadroCombattimento.aperto || morteAperta || camminoCarta.attivo) return '-';
  if (sella.passaggio || knight.stato.scavalco) return '-';
  if (Knight.inSella && cavallo && cavallo.stato.velEffettiva > 0.1) return 'Ferma il cavallo prima di far passare il tempo.';
  if (knight.stato.velEffettiva > 0.1) return 'Fermati prima di far passare il tempo.';
  return '';
}
/** Dove si attende: riparo, sicurezza, fuoco, freddo, strada (m del mondo dal cavaliere). */
function ambienteAttesa() {
  const k = knight.stato, o = _origine(), x = o.cx + k.x, z = o.cz + k.z;
  if (!nelMondo()) return { riparo: true, sicuro: true, fuoco: false, freddo: false, strada: false, incontri: false };
  const luogo = vicinoAiLuoghi(x, z), R = ATTESA_GIOCO.riparo;
  const capanna = (carta.siti ?? []).some((s) => s.tipo === 'capanna' && Math.hypot(s.x - x, s.z - z) < R);
  const covo = typeof Seguito !== 'undefined' && (Seguito.covi ?? []).some((c) => !c.ostile && c.sito && Math.hypot(c.sito.x - x, c.sito.z - z) < R);
  const fuoco = !!(fuocoCampo?.f.acceso && Math.hypot(fuocoCampo.lx - k.x, fuocoCampo.lz - k.z) < FUOCO.vicino);
  distanzaStrada(carta, x, z, _sullaStradaInc);
  return { riparo: luogo || capanna || covo || !!riparoQui(x, z), sicuro: luogo || covo, fuoco, freddo: FUOCO.freddi.has(biomaQui()),
    strada: _sullaStradaInc.d < ATTESA_GIOCO.strada, incontri: incontriAttivi(), x, z };
}
/** T tenuto o premuto due volte: quanto attendere. */
function menuAttesa() {
  const no = nonSiAttende();
  if (no) { if (no !== '-') messaggio(no); return; }
  const vai = (n) => () => { cartaCronista.chiudi(); setTimeout(() => attendi(n), 0); };
  const vespri = Calendar.indiceNelGiorno() < 4 ? Attesa.passiFinoA(4) : 0;
  const amb = ambienteAttesa();
  cartaCronista.mostra({
    titolo: 'Attendere',
    testo: amb.riparo ? 'Ti metti comodo al riparo e lasci passare il tempo.' : 'Ti fermi dove sei e lasci passare il tempo, con un occhio alla strada.',
    nota: `${Calendar.oraCanonica()} · Forza ${Math.ceil(Knight.forza.cur)} · Salute ${Math.ceil(Knight.salute.cur)} · T durante l'attesa per smettere`,
    opzioni: [
      { testo: 'Un Passo (circa tre ore)', scegli: vai(1) },
      { testo: `Fino a Vespri (${vespri} Passi)`, disponibile: vespri > 0, etichetta: 'È già sera', scegli: vai(vespri) },
      { testo: `Fino all'alba (${Attesa.passiFinoA(0)} Passi)`, scegli: vai(Attesa.passiFinoA(0)) },
      { testo: 'Due Passi', scegli: vai(2) },
      { testo: 'Quattro Passi', scegli: vai(4) },
    ],
  });
}
async function attendi(passi) {
  const no = nonSiAttende();
  if (no) { if (no !== '-') messaggio(no); return; }
  Guida.spiegaUnaVolta('attesa');
  const forza0 = Knight.forza.cur, salute0 = Knight.salute.cur, ora0 = Calendar.oraCanonica();
  const nonLetti = () => fogliNotizie().filter((d) => !d.letto).length;
  const letti0 = nonLetti();
  _attesa = { smetti: false };
  tasti.clear();
  let nemico = null, amb = null;
  const r = await Attesa.esegui(passi, () => (amb = ambienteAttesa()), {
    giornata: () => controllaGiornata(),
    attendi: () => {
      messaggio(`Attendi… ${Calendar.oraCanonica()} (T per smettere)`, ATTESA_GIOCO.msPerPasso + 400);
      return new Promise((ok) => setTimeout(ok, ATTESA_GIOCO.msPerPasso));
    },
    ferma: () => _attesa.smetti || !!cronista || cartaVista.aperta || riquadroCombattimento.aperto || morteAperta || inPausa,
    dopo: () => {
      const fine = Knight.controllaTorcia(adessoPassi());
      if (fine) annotaCronaca(fine);
      if (morteAperta) return 'morte';
      if (nonLetti() > letti0) return 'notizia';
      // Terra nemica: come un Passo di viaggio (passoDiViaggio), fuori dai luoghi abitati
      if (inStoria() && amb && !amb.sicuro && nelMondo()) {
        const fz = fazioneIn(amb.x, amb.z);
        if (fz?.terraNemica && Math.random() < EVENTI_NEMICI.perKm * VIAGGIO.METRI_PER_PASSO / 1000 * fz.moltiplicatoreOstili) {
          const ev = eventoNemico(fz);
          if (ev) { nemico = { ev, fz }; return 'nemici'; }
        }
      }
      return null;
    },
  });
  _attesa = null;
  aggiornaTorcia();
  const forza = Math.round(Knight.forza.cur - forza0), salute = Math.round(Knight.salute.cur - salute0);
  const MOTIVI = { incontro: 'Qualcosa si avvicina: l\'attesa finisce.', notizia: 'Arriva una notizia: l\'attesa finisce.',
    nemici: 'Gente armata in vista: l\'attesa finisce.', smesso: 'Smetti di attendere.', morte: '' };
  const riassunto = [`Attendi da ${ora0} a ${Calendar.oraCanonica()} (${r.fatti} ${r.fatti === 1 ? 'Passo' : 'Passi'}).`,
    forza ? `Forza ${forza > 0 ? '+' : ''}${forza}.` : '', salute ? `Salute ${salute}.` : '', ...r.testi, MOTIVI[r.motivo] ?? '']
    .filter(Boolean).join(' ');
  if (r.fatti) {
    annotaCronaca(riassunto);                         // un fatto del cavaliere: nel diario, non fra le notizie (12/12/2026)
  }
  messaggio(riassunto, 7000);
  salvaOra();
  if (r.motivo === 'incontro') {
    const e = Combat.pescaIncontro({ bioma: biomaQui(), momento: Combat.momento(Calendar.indiceNelGiorno()),
      veglia: Calendar.inVeglia, primaSangue: Knight.primaSangue, luce: torciaAccesa() || !!amb?.fuoco });
    if (e) apriIncontro(e);
  } else if (r.motivo === 'nemici' && nemico) mostraEventoNemico(nemico.ev, nemico.fz, () => cartaCronista.chiudi(), amb.x, amb.z);
}

// ─── Fuoco del campo (R di notte all'aperto, docs/GDD.md §2 «Pasti e zaino») ─────────────────────────────────
// Con l'acciarino alla cintura e legna vicino (alberi o arbusti, legnaEntro) R accende il fuoco: cerchio di pietre,
// legna, fiamme, fumo (edifici3d.js, creaFuocoCampo), luce fra le luci vicine; il cavaliere siede accanto e il cavallo
// sta legato lì vicino. Dormire al fuoco ristora di più (Knight.notteAllAperto) e porta meno incontri nel sonno
// (Combat.INCONTRI.sonno); senza fuoco, nei biomi freddi, il gelo toglie Salute. Dal fuoco si prende un tizzone, che
// vale una torcia fino a Prima. A Prima il fuoco si spegne: resta la cenere. Un fuoco alla volta.
const FUOCO = { davanti: 1.7, vicino: 8, cavallo: 4.5, mucchioVisto: 150, freddi: new Set([4, 7, 8, 10, 11]) };   // biomi freddi: montagna, neve, ghiaccio, roccia, pianura settentrionale
let fuocoCampo = null;                     // { f (creaFuocoCampo), wx, wz (m del mondo), lx, lz (della Scena), finoA }
const _origine = () => (scenaAttuale?.tipo === 'mondo' ? scenaAttuale : { cx: 0, cz: 0 });
/** Si può accendere un fuoco qui? { ok, perche } (perche: la riga da dire quando no, o ''). */
function puoAccendere() {
  if (!knight) return { ok: false, perche: '' };
  if (!Knight.haAcciarino()) return { ok: false, perche: '' };
  const k = knight.stato, o = _origine();
  if (scenaAttuale?.tipo === 'mondo' && vicinoAiLuoghi(o.cx + k.x, o.cz + k.z)) return { ok: false, perche: '' };
  if (!legnaEntro(legnaBlocco, k.x, k.z).basta) {
    // Un mucchietto di legna poco più in là (vegetazione.js, MUCCHI): lo si dice, così si sa dove andare.
    const vicino = legnaEntro(legnaBlocco, k.x, k.z, FUOCO.mucchioVisto).mucchi > 0;
    return { ok: false, perche: vicino ? 'Qui non c\'è legna, ma poco lontano hai visto un mucchio di rami secchi: avvicinati.'
      : 'Qui attorno non c\'è legna per un fuoco.' };
  }
  return { ok: true, perche: '' };
}
function accendiFuoco() {
  if (fuocoCampo) { scene.remove(fuocoCampo.f.object); fuocoCampo.f.libera(); }
  const k = knight.stato, o = _origine();
  const lx = k.x + Math.sin(k.direzione) * FUOCO.davanti, lz = k.z + Math.cos(k.direzione) * FUOCO.davanti;
  const f = creaFuocoCampo(Math.floor(Calendar.passiTotali * 31 + lx * 7 + lz * 13));
  scene.add(f.object);
  precompilaScena();
  fuocoCampo = { f, wx: o.cx + lx, wz: o.cz + lz, lx, lz, finoA: primaSeguente(), cx: NaN };
  aggiornaFuocoCampo(0);
  annotaCronaca('Accendi un fuoco per la notte.');
}
// Esempi di confronto (&esempi=case, richiesta dell'utente del 22/12/2026): pozzo, bancarella e fienile di oggi e
// curati, affiancati in fila 16 m davanti al cavaliere (edifici3d.js, creaEsempiCase). Solo con il parametro; seguono i
// cambi di blocco come il fuoco. Si attraversano (niente collisioni): sono da guardare.
const ESEMPI_CASE = PARAMETRI.get('esempi') === 'case';
let esempi = null;                         // { r (creaEsempiCase), wx, wz, ry, cx, cz }
function creaEsempi() {
  const k = knight.stato, o = _origine(), d = k.direzione, ry = d + Math.PI;
  const gx = k.x + Math.sin(d) * 16, gz = k.z + Math.cos(d) * 16, h0 = suolo.getHeight(gx, gz);
  const terreno = (u, v) => suolo.getHeight(gx + u * Math.cos(ry) + v * Math.sin(ry), gz - u * Math.sin(ry) + v * Math.cos(ry)) - h0;
  const r = creaEsempiCase({ terreno, seme: 7 });
  r.object.rotation.y = ry;
  scene.add(r.object);
  esempi = { r, wx: o.cx + gx, wz: o.cz + gz, cx: NaN, cz: NaN };
  aggiornaEsempi();
  precompilaScena();
  console.log('Esempi (vecchio → nuovo):', r.misure.map((m) => `${m.tipo}: ${m.vecchio.chiamate} → ${m.nuovo.chiamate} chiamate, ${m.vecchio.triangoli} → ${m.nuovo.triangoli} triangoli`).join('; '));
  window.kdEsempi = r.misure;
}
function aggiornaEsempi() {
  if (!esempi) return;
  const E = esempi, o = _origine();
  if (E.cx === o.cx && E.cz === o.cz) return;
  E.cx = o.cx; E.cz = o.cz;
  const lx = E.wx - o.cx, lz = E.wz - o.cz, dentro = Math.abs(lx) < suolo.half - 2 && Math.abs(lz) < suolo.half - 2;
  E.r.object.visible = dentro;
  if (dentro) E.r.object.position.set(lx, suolo.getHeight(lx, lz), lz);
}
/** Ogni fotogramma: il fuoco segue i cambi di blocco, tremola, e a Prima si spegne (resta la cenere). */
function aggiornaFuocoCampo(t) {
  if (!fuocoCampo) return;
  const F = fuocoCampo, o = _origine();
  if (F.cx !== o.cx || F.cz !== o.cz) {
    F.cx = o.cx; F.cz = o.cz;
    F.lx = F.wx - o.cx; F.lz = F.wz - o.cz;
    const dentro = Math.abs(F.lx) < suolo.half - 2 && Math.abs(F.lz) < suolo.half - 2;
    F.f.object.visible = dentro;
    if (dentro) F.f.object.position.set(F.lx, suolo.getHeight(F.lx, F.lz), F.lz);
  }
  if (F.f.acceso && adessoPassi() >= F.finoA) F.f.spegni();
  F.f.aggiorna(t);
  // In piedi quando la carta del fuoco è chiusa e non si dorme.
  if (knight.stato.seduto && !cronista) knight.siedi(false);
}
/** Il cavaliere siede accanto al fuoco, rivolto alle fiamme; il cavallo legato poco più in là. */
function siediAlFuoco() {
  const F = fuocoCampo, k = knight.stato;
  let dx = k.x - F.lx, dz = k.z - F.lz;
  const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  k.x = F.lx + dx * 1.3; k.z = F.lz + dz * 1.3; k.y = suolo.getHeight(k.x, k.z);
  knight.siedi(true, Math.atan2(-dx, -dz));
  if (cavallo && !Knight.inSella) {
    const cx = F.lx - dz * FUOCO.cavallo, cz = F.lz + dx * FUOCO.cavallo;
    cavallo.posiziona(cx, cz, Math.atan2(F.lx - cx, F.lz - cz) + Math.PI / 2);
  }
}
/** R di notte con un fuoco possibile: la carta del fuoco (dormire, tizzone, spegnere). */
function apriFuoco(accendere) {
  if (Knight.inSella) { messaggio('Smonta (E) per accamparti.'); return; }
  if (accendere) accendiFuoco();
  siediAlFuoco();
  const conLuce = !!Knight.torcia;
  cartaCronista.mostra({
    titolo: 'Il fuoco del campo',
    testo: accendere ? 'Raccogli rami secchi e sterpi, li ammucchi dentro un cerchio di pietre e batti l\'acciarino finché la stoppa non prende. Il fuoco scoppietta.'
      : 'Il fuoco arde ancora. Ti siedi accanto e tendi le mani alle fiamme.',
    nota: `${Calendar.oraCanonica()} · ${NOMI_BIOMI[biomaQui()] ?? ''} · Forza ${Math.ceil(Knight.forza.cur)} · Salute ${Math.ceil(Knight.salute.cur)}`,
    opzioni: [
      { testo: `Dormire accanto al fuoco fino a Prima (${testoSonno({ dopo: true, fuoco: true })})`, scegli: () => dormiAllAperto(true) },
      { testo: 'Prendere un tizzone e rimetterti in cammino', disponibile: !conLuce, etichetta: 'Hai già una luce in mano',
        scegli: () => {
          const r = Knight.prendiTizzone(adessoPassi(), fuocoCampo.finoA);
          messaggio(r.testo); annotaCronaca(r.testo); aggiornaTorcia(); salvaOra();
          cartaCronista.chiudi();
        } },
      { testo: 'Spegnere il fuoco e ripartire', scegli: () => { fuocoCampo.f.spegni(); cartaCronista.chiudi(); } },
    ],
  });
}
/** Notte all'aperto fino a Prima, accanto al fuoco o all'addiaccio; poi forse un incontro nel sonno. */
// ─── Capanna dei pastori (evento 'capanna.pastore', logica in js/data/events_poi.js: Capanna) ─────────────────────
// Entrando, a caso: vuota, il pastore o un animale rifugiato dentro (Capanna.entra), deciso una volta per capanna e
// per mezza giornata (rientrando non cambia). Dormire dentro vale come al coperto: niente gelo, ristoro buono, niente
// incontri del sonno all'aperto; di rado un furto o un assalto (Capanna.notteDentro), detti al risveglio dal racconto.
const _capanne = new Map();                // id del sito → { quando, chi, ospite }
function chiInCapanna(e) {
  const id = e.sito?.id ?? `${Math.round(e.porta?.x ?? 0)},${Math.round(e.porta?.z ?? 0)}`;
  const quando = `${giornoDiGioco()}:${seraONotte() ? 'n' : 'g'}`;
  let c = _capanne.get(id);
  if (!c || c.quando !== quando) { c = { quando, chi: Capanna.entra(seraONotte()), ospite: null }; _capanne.set(id, c); }
  return c;
}
function apriCapanna(e, righe = []) {
  const c = chiInCapanna(e), sera = seraONotte();
  if (c.chi === 'animale') {
    c.chi = 'vuota';                                       // affrontato o messo in fuga, la capanna resta libera
    const b = Enemies.get(Capanna.animale());
    apriIncontro({ ...b, incontro: `Spingi l'uscio: nel buio della capanna qualcosa si muove e ringhia. ${b.nome}, rifugiato qui dentro.` });
    return;
  }
  const pastore = c.chi === 'pastore';
  const opzioni = [];
  if (pastore) {                                           // il pastore sa di chi sono i pascoli (conoscenza politica)
    const q = sappiDaChiCiVive();
    if (q?.nuovo) righe = [...righe, q.casata ? `Il pastore: «Questi pascoli? Sono della ${q.casata.nome}.»` : '«Qui? Terra di nessuno: nessun signore, nessuna decima.»'];
  }
  if (pastore) {
    opzioni.push({ testo: `Comprare pane e formaggio (${Capanna.P.prezzoPasto} oro)`,
      disponibile: Knight.oro >= Capanna.P.prezzoPasto && !Knight.zainoPieno(),
      etichetta: Knight.zainoPieno() ? 'Zaino pieno' : `Servono ${Capanna.P.prezzoPasto} oro`,
      scegli: () => {
        Knight.oro -= Capanna.P.prezzoPasto; Knight.zaino.push('Pane e formaggio'); Calendar.avanzaMinuti(10);
        const t = `Il pastore ti dà pane e formaggio (−${Capanna.P.prezzoPasto} oro).`;
        annotaCronaca(t); salvaOra(); apriCapanna(e, [t]);
      } });
    if (sera && c.ospite !== false) {
      const R = Capanna.P.ristoro;
      opzioni.push({ testo: c.ospite ? `Dormire qui, ospite del pastore, fino a Prima (${testoSonno({ forza: R.forza, salute: R.salute, dopo: true, pasto: true })})`
        : 'Chiedere ospitalità per la notte', scegli: () => {
        if (c.ospite === null) c.ospite = Math.random() < Capanna.P.ospitalita;
        if (c.ospite) dormiInCapanna(true);
        else { annotaCronaca('Il pastore non ti tiene per la notte.'); apriCapanna(e, ['Il pastore scuote la testa: «Qui c\'è posto appena per me e per il cane.»']); }
      } });
    }
  } else if (sera) {
    const R = Capanna.P.ristoro;
    opzioni.push({ testo: `Dormire qui al coperto fino a Prima (${testoSonno({ forza: R.forza, salute: R.salute, dopo: true })})`, scegli: () => dormiInCapanna(false) });
  } else {
    opzioni.push({ testo: 'Riposare un poco al riparo', disponibile: Knight.forza.cur < Knight.forza.max, etichetta: 'Sei riposato',
      scegli: () => {
        const stato = istantanea();
        Calendar.avanza(VIAGGIO.PASSI_SOSTA); Knight.riposaPassi(VIAGGIO.PASSI_SOSTA); salvaOra();
        raccontaAzione({ titolo: 'Una sosta nella capanna', frasi: ['Ti siedi sulla paglia, al riparo dal vento.', 'Il tempo passa lento; il fiato torna.'],
          prima: stato, dopo: istantanea() }).then(() => cartaCronista.chiudi());
      } });
  }
  opzioni.push(ESCI);
  cartaCronista.mostra({
    titolo: e.nome ?? 'Capanna di pastori',
    testo: pastore ? Capanna.riga() : RIGHE_CRONISTA.capanna + ' Non c\'è nessuno.',
    nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro · zaino ${Knight.zaino.length}/${Knight.postiZaino()}`,
    righe, opzioni,
  });
}
// ─── Ripari lungo le strade: fienile e grotta (logica e testi in js/data/events_poi.js: Riparo) ─────────────────
// E alla porta del fienile (edificio di CASE) o R di sera vicino a un fienile o a una grotta: la carta del riparo, con
// «Dormire qui fino a Prima» (da Vespri; di giorno in elenco con l'avviso, come le porte del borgo) e la sosta.
const RIPARI_SONNO = ['fienile', 'grotta'];
/** Il riparo (sito fienile o grotta) entro ATTESA_GIOCO.riparo m dal punto del mondo, o null. */
function riparoQui(x, z) {
  if (typeof Riparo === 'undefined' || !carta?.siti) return null;
  let meglio = null, dm = ATTESA_GIOCO.riparo;
  for (const s of carta.siti) if (RIPARI_SONNO.includes(s.tipo)) { const d = Math.hypot(s.x - x, s.z - z); if (d < dm) { dm = d; meglio = s; } }
  return meglio;
}
function apriRiparo(sito, righe = []) {
  const T = Riparo.TIPI[sito.tipo], sera = seraONotte();
  cartaCronista.mostra({
    titolo: nomeCompleto(sito) ? `${T.nome}, presso ${nomeCompleto(sito)}` : T.nome,
    testo: T.testo,
    nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro · Forza ${Math.ceil(Knight.forza.cur)} · Salute ${Math.ceil(Knight.salute.cur)}`,
    righe,
    opzioni: [
      opzioneDormireRiparo(sito.tipo, sera),
      opzioneSostaRiparo(sera),
      ESCI,
    ],
  });
}
/** «Dormire qui fino a Prima (+N Forza, +M Salute)» in un riparo (fienile, grotta): da Vespri. */
function opzioneDormireRiparo(tipo, sera, testo = 'Dormire qui fino a Prima') {
  const R = Riparo.TIPI[tipo].ristoro;
  return { testo: sera ? `${testo} (${testoSonno({ forza: R.forza, salute: R.salute, dopo: true })})` : testo,
    disponibile: sera, etichetta: '(da Vespri)', scegli: () => dormiNelRiparo(tipo) };
}
/** Di giorno, una sosta di un Passo al riparo. */
function opzioneSostaRiparo(sera) {
  return { testo: 'Riposare un poco al riparo', disponibile: !sera && Knight.forza.cur < Knight.forza.max, etichetta: sera ? 'È sera: meglio dormire' : 'Sei riposato',
    scegli: () => {
      const stato = istantanea();
      Calendar.avanza(VIAGGIO.PASSI_SOSTA); Knight.riposaPassi(VIAGGIO.PASSI_SOSTA); salvaOra();
      raccontaAzione({ titolo: 'Una sosta al riparo', frasi: ['Ti siedi all\'asciutto, la schiena contro la parete.', 'Il tempo passa lento; il fiato torna.'],
        prima: stato, dopo: istantanea() }).then(() => cartaCronista.chiudi());
    } };
}

// ─── Grotte (logica e testi in js/data/events_poi.js: Grotta) ───────────────────────────────────────────────────────
// All'imboccatura (E: la grotta è un edificio di rovine3d.js; o R di sera vicino) la carta: Esplorare, Ripararsi per la
// notte, Andarsene. Le grotte frugate nel registro dei ristori (Events.ristori), gli spunti in Incarichi: si salvano.
function apriGrotta(sito, righe = []) {
  const sera = seraONotte(), G = Grotta.P;
  const frugata = Events.ristoroUsato(`grotta|${sito.id}`, G.attesa, adessoPassi());
  const nome = nomeCompleto(sito);
  cartaCronista.mostra({
    titolo: nome ? `La grotta, presso ${nome}` : 'La grotta',
    testo: frugata ? 'L\'imboccatura della grotta che hai già frugato: dentro non c\'è più niente per te, per ora. Resta un riparo asciutto.'
      : Riparo.TIPI.grotta.testo,
    nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro · Forza ${Math.ceil(Knight.forza.cur)} · Salute ${Math.ceil(Knight.salute.cur)}`,
    righe,
    opzioni: [
      { testo: `Esplorare la grotta (circa ${G.minuti / 60} ore, −${G.forza} Forza)`, disponibile: !frugata && Knight.forza.cur >= G.forza,
        etichetta: frugata ? 'L\'hai già frugata' : 'Sei troppo stanco', scegli: () => esploraGrotta(sito) },
      opzioneDormireRiparo('grotta', sera, 'Ripararsi per la notte, fino a Prima'),
      opzioneSostaRiparo(sera),
      { ...ESCI, testo: 'Andarsene' },
    ],
  });
}
/** Esplorare la grotta: tempo e fiato; il racconto, poi l'esito (monete, una cosa, un animale, una caduta). */
function esploraGrotta(sito) {
  const G = Grotta.P, stato = istantanea();
  const spunto = Incarichi.spuntoDi(sito.id, 'grotta.voce', true);
  const r = Grotta.esplora({ spunto: !!spunto });
  Events.segnaRistoro(`grotta|${sito.id}`, adessoPassi());
  Calendar.avanzaMinuti(G.minuti);
  Knight.forza.cur = Math.max(0, Knight.forza.cur - G.forza);
  const frasi = [Grotta.ENTRA[Math.floor(Math.random() * Grotta.ENTRA.length)], r.testo];
  if (r.oro) Knight.oro += r.oro;
  if (r.salute) Knight.salute.cur = Math.max(1, Knight.salute.cur + r.salute);
  if (r.oggetto) { if (Knight.zainoPieno()) frasi.push(Grotta.TESTI.pieno); else { Knight.zaino.push(r.oggetto); frasi.push(`Metti nello zaino: ${r.oggetto}.`); } }
  salvaOra();
  const bestia = r.animale ? Enemies.get(r.animale) : null;
  raccontaAzione({ titolo: 'Nella grotta', frasi, prima: stato, dopo: istantanea() }).then(() => {
    if (bestia) combattiIncontro({ ...bestia, incontro: `Dal buio della grotta ti viene addosso ${bestia.nome.toLowerCase()}.` }, -1);
    else apriGrotta(sito, frasi.slice(1));
  });
}
// ─── Quanto ristora una notte (richiesta del cardine, 12/12/2026: ogni scelta per dormire dice il recupero) ─────────
// Stima di una notte fino a Prima da adesso, con gli stessi conti di chi fa dormire: il riposo dei Passi, il bonus del
// posto (`forza`, `salute`), il digiuno se oggi non si è mangiato e nello zaino non c'è un pasto (a stomaco vuoto il
// sonno non ristora), il fuoco o il gelo all'aperto. `dopo`: il bonus arriva dopo il controllo dei pasti (ripari,
// capanna, all'aperto: resta anche digiuni); senza, prima (letti del borgo: il digiuno lo cancella). `pasto`: si cena lì.
function stimaSonno({ forza = 0, salute = 0, dopo = false, pasto = false, fuoco = false, freddo = false } = {}) {
  const K = Knight, f0 = K.forza.cur, s0 = K.salute.cur;
  const passi = Attesa.passiFinoA(0) - Calendar.frazione;
  let f = Math.min(K.limiteForza(), f0 + VIAGGIO.FORZA_RIPOSO_PER_PASSO * passi), s = s0;
  const bonus = () => { f = Math.min(K.forza.max, f + forza); s = Math.min(K.salute.max, s + salute); };
  if (!dopo) bonus();
  const oggi = giornoDiGioco();
  const digiuno = inStoria() && !pasto && K.ultimoPasto < oggi && !K.zaino.some((n) => Items.catalog[n]?.pasto);
  if (digiuno) { f = f0; s = Math.max(0, s - K.fameDanno(K.digiunoGiorni + 1)); }
  if (dopo) bonus();
  if (fuoco) { f = Math.min(K.forza.max, f + K.NOTTE_APERTO.fuocoForza); s = Math.min(K.salute.max, s + K.NOTTE_APERTO.fuocoSalute); }
  else if (freddo) s = Math.max(1, s - K.NOTTE_APERTO.gelo);
  return { forza: Math.round(f) - Math.round(f0), salute: Math.round(s) - Math.round(s0), digiuno };
}
/** «+34 Forza, +5 Salute» (con «a stomaco vuoto» se il digiuno toglie il riposo). */
function testoSonno(o = {}) {
  const st = stimaSonno(o), segno = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '+0');
  const parti = [`${segno(st.forza)} Forza`, ...(st.salute ? [`${segno(st.salute)} Salute`] : [])];
  return `${st.digiuno ? 'a stomaco vuoto: ' : ''}${parti.join(', ')}`;
}
/** Notte nel riparo fino a Prima: gratis, al coperto (niente gelo né incontri all'aperto), ristoro poco; di rado guai. */
function dormiNelRiparo(tipo) {
  const T = Riparo.TIPI[tipo], prima = Knight.forza.cur, primaSalute = Knight.salute.cur, stato = istantanea();
  const passi = Calendar.avanzaFinoA(0);
  Knight.riposaPassi(passi);
  const p = controllaGiornata();
  if (p.digiuno) { Knight.forza.cur = prima; p.testi.push(SONNO_DIGIUNO); }   // a stomaco vuoto il sonno non ristora
  Knight.forza.cur = Math.min(Knight.forza.max, Knight.forza.cur + T.ristoro.forza);
  Knight.salute.cur = Math.min(Knight.salute.max, Knight.salute.cur + T.ristoro.salute);
  const finita = Knight.controllaTorcia(adessoPassi());
  if (finita) p.testi.push(finita);
  seguito3d.dopoSonno(primaSalute);                       // G5: il seguito dorme con te
  const guaio = Riparo.notte(tipo), frasi = [...T.sera, ...p.testi];
  let bestia = null;
  if (guaio === 'furto') frasi.push(Capanna.ruba(Knight));
  else if (guaio === 'brigante' || guaio === 'animale') {
    const b = Enemies.get(guaio === 'brigante' ? 'banditi.affamato' : Riparo.animale(tipo));
    bestia = { ...b, incontro: guaio === 'brigante' ? b.incontro : `Nel cuore della notte un rumore ti sveglia: ${b.nome.toLowerCase()} ha trovato il tuo riparo.` };
    frasi.push('Nel cuore della notte un rumore ti sveglia di colpo.');
  } else frasi.push(T.bene);
  messaggio(`Dormi ${T.dove} fino a Prima (${_ore(passi)})${_guadagno(prima)}`);
  salvaOra();
  raccontaAzione({ titolo: `Una notte ${T.dove}`, frasi, prima: stato, dopo: istantanea() })
    .then(() => { if (bestia) combattiIncontro(bestia, -1); else cartaCronista.chiudi(); });
}
/** Notte nella capanna fino a Prima: al coperto (niente gelo), ristoro buono; da ospite anche un pasto. Di rado guai. */
function dormiInCapanna(ospite) {
  const prima = Knight.forza.cur, stato = istantanea(), R = Capanna.P.ristoro;
  if (ospite) Knight.ultimoPasto = Math.max(Knight.ultimoPasto, giornoDiGioco());   // il pastore divide la cena
  const passi = Calendar.avanzaFinoA(0);
  Knight.riposaPassi(passi);
  const p = controllaGiornata();
  if (p.digiuno) { Knight.forza.cur = prima; p.testi.push(SONNO_DIGIUNO); }   // a stomaco vuoto il sonno non ristora
  Knight.forza.cur = Math.min(Knight.forza.max, Knight.forza.cur + R.forza);
  Knight.salute.cur = Math.min(Knight.salute.max, Knight.salute.cur + R.salute);
  const finita = Knight.controllaTorcia(adessoPassi());
  if (finita) p.testi.push(finita);
  const guaio = Capanna.notteDentro();
  const frasi = ospite
    ? ['Il pastore divide con te la zuppa e ti cede un angolo di paglia accanto al fuoco.']
    : ['Chiudi l\'uscio e ti stendi sulla paglia. Fuori il vento, dentro l\'odore di fumo e di pecora.'];
  frasi.push(...p.testi);
  let bestia = null;
  if (guaio === 'furto') frasi.push(Capanna.ruba(Knight));
  else if (guaio === 'brigante' || guaio === 'animale') {
    const b = Enemies.get(guaio === 'brigante' ? 'banditi.affamato' : Capanna.animale());
    bestia = { ...b, incontro: guaio === 'brigante' ? b.incontro : `Nel cuore della notte un rumore ti sveglia: ${b.nome.toLowerCase()} ha trovato l'uscio socchiuso.` };
    frasi.push('Nel cuore della notte un rumore ti sveglia di colpo.');
  } else frasi.push('All\'alba ti svegli riposato: la notte al coperto è passata tranquilla.');
  messaggio(`Dormi nella capanna fino a Prima (${_ore(passi)})${_guadagno(prima)}`);
  salvaOra();
  raccontaAzione({ titolo: ospite ? 'Una notte ospite del pastore' : 'Una notte nella capanna', frasi, prima: stato, dopo: istantanea() })
    .then(() => { if (bestia) combattiIncontro(bestia, -1); else cartaCronista.chiudi(); });
}

function dormiAllAperto(fuoco, perche = '') {
  const prima = Knight.forza.cur, stato = istantanea(), primaSalute = Knight.salute.cur;
  const freddo = scenaAttuale?.tipo === 'mondo' && FUOCO.freddi.has(biomaQui());
  const passi = Calendar.avanzaFinoA(0);
  Knight.riposaPassi(passi);
  const p = controllaGiornata();
  if (p.digiuno) { Knight.forza.cur = prima; p.testi.push(SONNO_DIGIUNO); }   // a stomaco vuoto il sonno non ristora
  const notte = Knight.notteAllAperto({ fuoco, freddo });
  const finita = Knight.controllaTorcia(adessoPassi());   // a Prima la torcia è consumata
  if (finita) p.testi.push(finita);
  if (fuoco && fuocoCampo) fuocoCampo.f.spegni();         // al risveglio resta la cenere
  seguito3d.dopoSonno(primaSalute);                       // G5: il seguito dorme con te
  messaggio(`Dormi ${fuoco ? 'accanto al fuoco' : 'all\'addiaccio'} fino a Prima (${_ore(passi)})${_guadagno(prima)}${p.testi.length ? ' ' + p.testi.join(' ') : ''}`);
  const titolo = fuoco ? 'La notte accanto al fuoco' : 'La notte all\'addiaccio';
  const frasi = fuoco
    ? ['Ti stendi accanto alle braci, con il mantello sotto la testa.', 'Ogni tanto ti svegli e ci butti un ramo; le fiamme tengono lontani il freddo e le bestie.',
      ...notte, ...p.testi, 'All\'alba del fuoco resta solo la cenere.']
    : [...(perche ? [perche] : []), 'Ti avvolgi nel mantello e cerchi un riparo dal vento.', 'La notte passa lenta, fra versi lontani e il freddo che sale dalla terra.',
      ...notte, ...p.testi, 'All\'alba ti rialzi, intirizzito.'];
  salvaOra();
  // Un incontro nel sonno (solo dove gli incontri sono attivi, fuori dai borghi): meno spesso al fuoco, e niente timidi.
  const k = knight.stato, o = _origine();
  const S = Combat.INCONTRI.sonno;
  const bestia = incontriAttivi() && nelMondo() && !vicinoAiLuoghi(o.cx + k.x, o.cz + k.z) && Math.random() < (fuoco ? S.fuoco : S.addiaccio) * Seguito.fattoreIncontriSonno()
    ? Combat.pescaIncontro({ bioma: biomaQui(), momento: 'notte', veglia: inStoria() && Calendar.inVeglia, primaSangue: Knight.primaSangue, luce: fuoco })
    : null;
  raccontaAzione({ titolo, frasi, prima: stato, dopo: istantanea() }).then((fatto) => {
    if (bestia) apriIncontro(bestia);
    else cartaCronista.chiudi();                           // anche la carta del fuoco, se il racconto è spento
  });
}

// ─── Torcia (L): viaggio di notte (docs/GDD.md §2 «Pasti e zaino») ───────────────────────────────────────────
// Si accende da Vespri a Lodi e fa luce fino a Prima, poi è consumata (Knight.luceTorcia). Accesa: in mano al
// cavaliere (anche in sella), una delle luci vicine (luciVicine), più strada scoperta nella nebbia della conoscenza,
// e gli animali timidi non si fanno incontrare (Combat.pescaIncontro).
const TORCIA = { colore: '#ffa04a', intensita: 20, distanza: 18, percorsoNotte: 180, intravistoNotte: 320 };
const adessoPassi = () => Calendar.passiTotali + Calendar.frazione;
/** Passi assoluti della prossima Prima (il giorno di gioco comincia a Prima). */
const primaSeguente = () => Calendar.passiTotali + (CALENDAR.PASSI_PER_GIORNO - Calendar.indiceNelGiorno());
const seraONotte = () => Calendar.eNotte() || Calendar.indiceNelGiorno() === CALENDAR.INDICE_NOTTE - 1;
const torciaAccesa = () => Knight.torciaAccesa(adessoPassi());
function luceTorcia(dalDiario = false) {
  if (!knight || inPausa || (cronista && !dalDiario)) return;
  const nuova = !Knight.torcia;
  const r = Knight.luceTorcia(adessoPassi(), primaSeguente(), seraONotte());
  messaggio(r.testo);
  if (r.ok) {
    if (nuova) annotaCronaca(r.testo);
    salvaOra();
  }
  aggiornaTorcia();
}
/** Ogni fotogramma: a Prima la torcia si consuma; la torcia in mano segue lo stato. */
function aggiornaTorcia() {
  if (!knight) return;
  const fine = Knight.controllaTorcia(adessoPassi());
  if (fine) { messaggio(fine); annotaCronaca(fine); }
  knight.torcia(torciaAccesa());
}

// Pausa (P): nulla scorre, né il tempo di gioco né il cavaliere. La scheda nascosta ferma comunque
// il ciclo di disegno, quindi è già una pausa automatica.
let inPausa = false;
let _avvisoPausa = null;
function cambiaPausa() {
  if (!knight) return;
  inPausa = !inPausa;
  if (!_avvisoPausa) _avvisoPausa = avvisoHud('In pausa · P per riprendere', 'pausa');
  _avvisoPausa.hidden = !inPausa;
  tasti.clear();
}

// ─── Porte degli edifici → Carta del cronista (M7, passo 6) ─────────────
// Vicino alla porta di un edificio nominato (taverna, stalla, cappella…), a piedi e rivolto verso di essa, compare
// «E: entra — Taverna»; E apre la Carta del cronista (più sotto). Entrare non costa tempo; costano le azioni scelte,
// con la loro durata (GDD §3). Niente interni 3D. Il tasto è provvisorio: la scelta dei tasti è rinviata dall'utente.
const PORTA = { distanza: 2.4, rivolto: 0.35, tasto: 'KeyE', nomeTasto: 'E' };
const RIGHE_CRONISTA = {
  stalla: 'Odore di fieno e di cavalli; lo stalliere alza appena gli occhi dal lavoro.',
  taverna: "Fumo, voci e boccali: chi ha sete, chi ha notizie, chi cerca guai.",
  fabbro: "Il martello batte sull'incudine; la forgia arrossa le pareti annerite.",
  guaritore: 'Erbe appese ad asciugare, ampolle e un odore amaro di decotti.',
  merciaio: 'Stoffe, corde, candele e sale: il merciaio ha un po\' di tutto, e un prezzo per tutto.',
  loggia: 'Sotto la loggia i mercanti contrattano a voce alta.',
  loggiaGrande: 'Sotto la loggia grande si tratta, si giudica, si annunciano bandi.',
  chiesa: 'Penombra, cera e pietra fredda; un canto lontano dal coro.',
  cappella: 'Una cappella piccola e spoglia: una lampada accesa davanti all\'altare.',
  salaArmi: "Rastrelliere di lance e scudi; un maestro d'armi osserva chi entra.",
  armeria: 'Lame, maglie e corazze in fila: tutto ha un prezzo.',
  palazzetto: "Una casa-forte di pietra: il signore vive qui, tra le carte e le armi di famiglia.",
  palazzoMinore: "Un servo vi ferma sulla soglia: il signore riceve solo chi è annunciato.",
  palazzo: "Arazzi, un camino acceso e un lungo tavolo: la sala grande della casata.",
  palazzoMaggiore: "Scale di pietra, stemmi alle pareti e un brusio di cortigiani: qui si decide la sorte della regione.",
  pozzo: "L'acqua è fredda e profonda; la corda è consumata dalle mani.",
  // Corte del signore (M7, passo 10c) e monastero (M8, passo 3).
  cucina: 'Il fuoco è sempre acceso; pentole di rame e un odore di pane e brodo.',
  cantina: "Botti in fila nel fresco; il cellerario conta gli orci a mente.",
  colombaia: 'Un battito d\'ali nel buio: i colombi tornano al loro fusto di pietra.',
  scuderia: 'Selle lucide e cavalli da battaglia: nessuno li monta senza permesso.',
  foresteria: 'Letti per i pellegrini, una brocca d\'acqua e nessuna domanda.',
  // Luoghi di passo (passi3d.js): le stesse righe stanno anche sulle porte (e.riga).
  ospizio: 'Un frate vi apre senza domande: pane, una zuppa calda e un pagliericcio per chi attraversa il passo.',
  sentinella: 'Una scala di legno, una branda e una finestra sulla strada: di qui si vede chi sale dal passo.',
  corpoGuardia: 'Un fuoco basso, lance appoggiate al muro e un registro di chi è passato e quanto ha pagato.',
  infermeria: 'Pochi letti, erbe e silenzio: qui si guarisce o si prega.',
  dormitorio: 'File di giacigli sotto le travi; di giorno non c\'è nessuno.',
  biblioteca: 'Banchi da copista, inchiostro e pergamene legate con cura.',
  refettorio: 'Tavole lunghe e un leggio: si mangia mentre uno legge.',
  capanna: 'Un vano basso e fumoso: un giaciglio di paglia, un paiolo annerito, odore di pecora e di cenere.',
};
let cronista = null;                       // la Carta del cronista aperta (elemento), o null
let personaVicina = null;                  // abitante a portata di «E: parla» (abitanti3d.js)

// Un solo gestore del tasto d'azione (E): la prima voce disponibile, in ordine di priorità, agisce. Le altre
// sessioni aggiungono qui la loro voce invece di un proprio keydown (persona vicina in testa, cavallo in fondo).
const AZIONI_TASTO = [
  { nome: 'parla', pronta: () => personaVicina,
    // Chi sta alla porta di un edificio importante (oste, fabbro, chierico…: abitanti3d.js, `edificio`) apre la stessa carta
    // della porta, con le stesse scelte (decisione dell'utente, 21/12/2026); le persone delle tappe e il messo prima di tutto.
    esegui: () => (abitanti?.parlato?.(personaVicina), carri?.parlato?.(personaVicina.id), personaVicina.tappa ? parlaAllaTappa(personaVicina) : parlaAlMesso(personaVicina) ? null : personaVicina.mercato && _haMercato() ? parlaAlMercato(personaVicina)
      : personaVicina.edificio?.porta && !personaVicina.viaggio && !Knight.inSella ? apriCronista(personaVicina.edificio, personaVicina.luogoPorta)
      : apriCronista({ nome: personaVicina.nome, ruolo: personaVicina.ruolo,
      riga: personaVicina.viaggio ? rigaDelViandante(personaVicina) ?? rigaIndizio(personaVicina) ?? parlaPerStrada(personaVicina)
        : rigaDelPassante(personaVicina) ?? rigaIndizio(personaVicina) ?? rigaNaturaleDelLuogo(personaVicina) ?? vocePersona(personaVicina) ?? personaVicina.riga ?? abitanti.riga(personaVicina) })) },
  { nome: 'porta', pronta: () => portaVicina, esegui: () => apriCronista(portaVicina, portaLuogo) },
  { nome: 'imbarca', pronta: () => approdoVicino, esegui: () => imbarcati(approdoVicino) },
  { nome: 'covo', pronta: () => covoVicino, esegui: () => seguito3d.apriCovo(covoVicino) },   // G5: rovine, abbandonati, grotte
  { nome: 'naturale', pronta: () => naturaleVicino, esegui: () => apriNaturale(naturaleVicino) },
  { nome: 'sella', pronta: () => cavallo && !sella.passaggio && (Knight.inSella || cavalloVicino()), esegui: () => montaOSmonta() },
];
// ─── «Imbarcati» al molo (G2, passo 4) ────────────────────────────────────────────────────────────────────────────
// Vicino al capo di una tratta (carta.traghetti: traghetto, nave, barcaiolo) il tasto d'azione propone il passaggio:
// il viaggio verso l'altra riva sulla Carta (riquadro con il costo, poi il cammino; in Libera subito).
const APPRODO_VICINO = 35;                 // m dal punto di riva del capo
let approdoVicino = null;                  // [{ t, capo, altro }] delle tratte che partono da qui, o null
function cercaApprodo() {
  if (!nelMondo() || !carta.traghetti?.length) return null;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z, out = [];
  for (const t of carta.traghetti) {
    for (const [capo, altro] of [[t.a, t.b], [t.b, t.a]]) {
      if (capo.px != null && Math.hypot(x - capo.px, z - capo.pz) < APPRODO_VICINO) out.push({ t, capo, altro });
    }
  }
  return out.length ? out : null;
}
const NOMI_PASSAGGIO = { traghetto: 'il traghetto', mare: 'la nave', barcaiolo: 'il barcaiolo' };
/** La meta dall'altra parte: qualche metro dentro terra dal molo d'arrivo, col nome del luogo se c'è. */
const metaNave = (e) => ({ x: e.altro.px - (e.altro.vx ?? 0) * 25, z: e.altro.pz - (e.altro.vz ?? 0) * 25,
  nome: nomeCapo(carta, e.altro) ?? 'l\'altra riva' });
function imbarcati(lista) {
  if (lista.length === 1) { viaggio.proponi(metaNave(lista[0])); return; }
  cartaViaggio.mostra({ titolo: 'Al molo', testo: 'Di qui partono più barche. Per dove?',
    opzioni: [...lista.map((e) => ({ testo: `${NOMI_PASSAGGIO[e.t.tipo]} per ${metaNave(e).nome}`, scegli: () => viaggio.proponi(metaNave(e)) })),
      { testo: 'Annulla', scegli: () => cartaViaggio.chiudi() }] });
}
let portaVicina = null;                    // { nome, tipo, porta } dell'edificio vicino, o null
let covoVicino = null;                     // G5: il luogo da covo vicino (seguito3d.js), o null
let naturaleVicino = null;                 // il posto naturale singolare a portata di E (js/data/naturali.js), o null
let portaLuogo = null;                     // il luogo (carta.luoghi, o { sito } per un villaggio) dell'edificio vicino
let _invitoPorta = null;
function cercaPortaVicina() {
  portaVicina = null;
  personaVicina = null;
  approdoVicino = null;
  covoVicino = null;
  if (!knight || cronista || percorso || sella.passaggio) {
    if (_invitoPorta) _invitoPorta.hidden = true;
    cartelloVicino = null; aggiornaPannelloCartello();
    return;
  }
  const st = knight.stato, dx0 = Math.sin(st.direzione), dz0 = Math.cos(st.direzione);
  personaVicina = figureTappe?.personaVicina(st.x, st.z, st.direzione) ?? abitanti?.personaVicina(st.x, st.z, st.direzione) ?? null;
  // Viandanti sulle strade (carri3d.js): portano già il nome e la riga
  if (!personaVicina && carri && scenaAttuale?.tipo === 'mondo') personaVicina = carri.personaVicina(st.x, st.z, st.direzione);
  // Il messo a cavallo si ferma a 3,6 m (oltre i 3 m della persona vicina): con la lettera in mano si parla fino a 5 m.
  if (!personaVicina && _messo?.salutato) {
    const v = carri?.viandantiVicini?.(st.x, st.z, MESSO.arrivato)?.find((q) => q.id === _messo.id);
    if (v) personaVicina = { id: _messo.id, nome: 'Il messo', viandante: true };
  }
  let migliore = PORTA.distanza;
  // In sella le porte non si aprono (negli interni non si entra a cavallo: si smonta); la persona vicina sì
  for (const r of Knight.inSella ? [] : [...rocche, ...villaggi]) {
    for (const e of r.edifici ?? []) {
      const p = e.porta;
      if (p.x === undefined) continue;
      // Pozzo, cisterna, lavatoio (porta.tondo, edifici3d.js): da ogni lato, a meno di 1,6 m dal bordo e rivolti al centro.
      if (p.cx !== undefined) {
        const cx = st.x - p.cx, cz = st.z - p.cz, dc = Math.hypot(cx, cz), d = Math.max(0, dc - p.raggio);
        if (d > 1.6 || d > migliore || (dc > 0.01 && -(dx0 * cx + dz0 * cz) / dc < PORTA.rivolto)) continue;
        migliore = d;
        portaVicina = e;
        portaLuogo = r.luogo ?? (e.sito ? { sito: e.sito } : r.sito ? { sito: r.sito } : null);
        continue;
      }
      const ex = st.x - p.x, ez = st.z - p.z, d = Math.hypot(ex, ez);
      if (d > migliore) continue;
      if (ex * p.nx + ez * p.nz < -0.3) continue;                      // dalla parte giusta della porta
      if (-(dx0 * p.nx + dz0 * p.nz) < PORTA.rivolto) continue;        // rivolto verso la porta
      migliore = d;
      portaVicina = e;
      portaLuogo = r.luogo ?? (e.sito ? { sito: e.sito } : r.sito ? { sito: r.sito } : null);
    }
  }
  if (!_invitoPorta) _invitoPorta = avvisoHud('', 'messaggio');
  const monta = !Knight.inSella && cavallo && cavalloVicino();
  cartelloVicino = cartelli?.vicino(st.x, st.z, PANNELLO_CARTELLO.distanza) ?? null;
  aggiornaPannelloCartello();
  approdoVicino = !personaVicina && !portaVicina ? cercaApprodo() : null;
  covoVicino = !personaVicina && !portaVicina && !approdoVicino && nelMondo()
    ? seguito3d.sitoVicino(scenaAttuale.cx + st.x, scenaAttuale.cz + st.z) : null;
  naturaleVicino = !personaVicina && !portaVicina && !approdoVicino && !covoVicino && nelMondo()
    ? naturaleQui(scenaAttuale.cx + st.x, scenaAttuale.cz + st.z) : null;
  _invitoPorta.hidden = !portaVicina && !personaVicina && !monta && !approdoVicino && !covoVicino && !naturaleVicino;
  if (personaVicina) _invitoPorta.textContent = `${PORTA.nomeTasto}: parla — ${personaVicina.nome}`;
  else if (portaVicina) _invitoPorta.textContent = `${PORTA.nomeTasto}: entra — ${portaVicina.nome}`;
  else if (approdoVicino) _invitoPorta.textContent = `${PORTA.nomeTasto}: imbarcati — ${approdoVicino.length === 1
    ? `${NOMI_PASSAGGIO[approdoVicino[0].t.tipo]} per ${metaNave(approdoVicino[0]).nome}` : 'scegli la barca'}`;
  else if (covoVicino) _invitoPorta.textContent = `${PORTA.nomeTasto}: ${seguito3d.invito(covoVicino)}`;
  else if (naturaleVicino) _invitoPorta.textContent = `${PORTA.nomeTasto}: esamina — ${Naturali.di(naturaleVicino).nome}`;
  else if (monta) _invitoPorta.textContent = `${PORTA.nomeTasto}: monta in sella`;
}

// Scavalcamento (Spazio, contestuale; niente salto libero): l'invito compare quando davanti, entro un metro, c'è
// un ostacolo o uno stacco che si può superare (knight3d.js, cercaScavalco). Cercato ogni ~0,2 s.
let scavalcaRichiesto = false, _invitoScavalco = null, _tScavalco = 0;
function cercaScavalcoVicino(dt) {
  if ((_tScavalco += dt) < 0.2) return;
  _tScavalco = 0;
  const p = knight && !cronista && !percorso && !inPausa && !knight.stato.scavalco && !Knight.inSella && !sella.passaggio
    ? knight.cercaScavalco() : null;
  if (!_invitoScavalco) { _invitoScavalco = avvisoHud('', 'messaggio'); _invitoScavalco.style.top = '80px'; }
  _invitoScavalco.hidden = !p || portaVicina || personaVicina;
  if (p) _invitoScavalco.textContent = `Spazio: ${p.tipo === 'sali' ? 'sali' : 'scavalca'}`;
}
// Carta del cronista (G1, passo 2, interfaccia.js): mentre è aperta il tempo non scorre e il cavaliere non si muove.
// Nel borgo di partenza, durante la Veglia, le porte aprono gli eventi `veglia.*` (js/data/events_veglia.js) con le
// azioni che costano la loro durata in minuti; altrove (e in Libera) la carta ha il nome e una riga.
const cartaCronista = creaCartaCronista({
  onApri: () => { cronista = true; tasti.clear(); if (_invitoPorta) _invitoPorta.hidden = true; },
  onChiudi: () => { cronista = null; tasti.clear(); salvaOra(); setTimeout(fineCartaIncarico, 0); setTimeout(controllaChiusuraViaggio, 0);
    setTimeout(() => { if (!cartaCronista.aperta && !_sceltaViaggio) _fazioneEvento = null; }, 0); },   // evento in terra nemica chiuso con Esc
});
const ESCI = { tipo: 'andarsene', testo: 'Esci', scegli: () => cartaCronista.chiudi() };
// G5: seguito e covi (js/3d/seguito3d.js; regole in js/seguito.js). Funzioni sue, qui solo gli agganci.
const seguito3d = creaSeguito3d({ carta: () => carta, casate: () => casate, cartaCronista, ESCI, opzioniRitiro: () => opzioniRitiro('covo'),
  annotaCronaca: (t) => annotaCronaca(t), annotaNotizia: (doc) => annotaNotizia(doc), salvaOra: () => salvaOra(), giornoDiGioco: () => giornoDiGioco(),
  inStoria: () => inStoria(), signoreAttuale: () => signoreAttuale(), diCasa: (c) => diCasa(c), provaFinita: () => provaFinita(),
  messaggio: (t) => messaggio(t), cartaAperta: () => !!cronista || cartaCronista.aperta,
  posizione: () => (nelMondo() ? { x: scenaAttuale.cx + knight.stato.x, z: scenaAttuale.cz + knight.stato.z } : null),
  bioma: () => (nelMondo() ? biomaQui() : null), dormiNelBorgo: (o) => dormiNelBorgo(o), stimaSonno: (o) => testoSonno(o), riapriDiario: () => diario.apri('seguito') });
const membriInScena = () => (typeof Seguito === 'undefined' ? [] : Seguito.conTe().map(({ chi, ref }) => ({ id: ref.id, ruolo: chi })));
// G5: il seguito che cammina dietro il cavaliere (compagni3d.js; una chiamata di disegno, solo a piedi).
const compagni3d = creaCompagni3d({ creaPersone, quota: (x, z) => suolo.getHeight(x, z), contiene: (x, z) => !!_suolo && suolo.contains(x, z) });
scene.add(compagni3d.object);

/** Nome della casata della rocca di partenza (dal seme; G3 lo riprenderà). */
const nomeCasata = () => casataPartenza()?.nome ?? (typeof vegliaNomeCasata === 'function' ? vegliaNomeCasata(carta?.seme ?? 0) : 'la casata');
const casataPartenza = () => { const c = casate?.casate.find((x) => x.partenza); return c ? { id: c.id, nome: c.nome } : null; };

/** Dormire fino a Prima in un luogo del borgo (stalla, taverna): come R di sera, più i bonus del letto. */
function dormiNelBorgo({ dove, forza = 0, salute = 0, alloggio = false }) {
  const prima = Knight.forza.cur, primaSalute = Knight.salute.cur;
  const passi = Calendar.avanzaFinoA(0);
  Knight.riposaPassi(passi);
  Knight.forza.cur = Math.min(Knight.forza.max, Knight.forza.cur + forza);
  Knight.salute.cur = Math.min(Knight.salute.max, Knight.salute.cur + salute);
  if (typeof Events !== 'undefined') Events.tickDeadlines();
  const p = controllaGiornata();
  if (p.digiuno) { Knight.forza.cur = prima; p.testi.push(SONNO_DIGIUNO); }   // a stomaco vuoto il sonno non ristora
  const finita = Knight.controllaTorcia(adessoPassi());
  if (finita) p.testi.push(finita);
  seguito3d.dopoSonno(primaSalute, { alloggio });       // G5: il seguito dorme con te
  tiraSonnoCasuale(dove);
  return `Dormi ${dove} fino a Prima (${_ore(passi)})${_guadagno(prima)}${p.testi.length ? ' ' + p.testi.join(' ') : ''}`;
}

// ─── Riposo notturno: prezzi per qualità e classe del luogo (con la carestia), e il consiglio verso sera ─────────────
const NOTTE = {
  prezzi: { letto: { villaggio: 1, minore: 2, casata: 2, maggiore: 3, citta: 4 }, fienile: 1, frati: 1, casa: 1 },
  carestia: 1.5,                                           // con una carestia vicina che si sa, tutto costa di più
  consiglio: 3,                                            // da Nona si cerca un tetto
};
/** Prezzo di una notte (q: letto, fienile, frati, casa) nel luogo `info` (luogoInfo). Nella Veglia restano quelli noti. */
function prezzoNotte(q, info) {
  if (Calendar.inVeglia && q === 'letto' && typeof VEGLIA_PREZZO_STANZA !== 'undefined') return VEGLIA_PREZZO_STANZA;
  const P = NOTTE.prezzi[q];
  const classe = info?.sito ? 'villaggio' : (carta?.luoghi ?? []).find((l) => 'l' + l.id === info?.id)?.classe ?? 'casata';
  let p = typeof P === 'object' ? P[classe] ?? P.casata : P ?? 1;
  if (info && typeof carestiaVicina === 'function' && carestiaVicina(info)) p = Math.ceil(p * NOTTE.carestia);
  return p;
}
/** Dove si dorme nel luogo in cui si è: il posto migliore che c'è, per il consiglio della sera. → { testo } o null. */
function consiglioNotte() {
  if (!inStoria() || !knight || !nelMondo() || Calendar.indiceNelGiorno() < NOTTE.consiglio) return null;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  const info = luogoQui(x, z);
  if (!info) return null;
  const tipi = new Set();
  for (const r of [...rocche, ...villaggi]) {
    const qui = info.sito ? r.sito && 's' + r.sito.id === info.id : r.luogo && 'l' + r.luogo.id === info.id;
    if (qui) for (const e of r.edifici ?? []) tipi.add(e.tipo);
  }
  const scelte = [['taverna', 'Un letto alla taverna'], ['foresteria', 'Ospitalità alla foresteria dei frati'], ['ospizio', 'Un pagliericcio all\'ospizio'],
    ['dormitorio', 'Ospitalità dai frati'], ['stalla', 'Il fienile della stalla, per poco'], ['chiesa', info.sito ? 'Il prete della pieve trova un tetto a chi lo chiede' : null],
    ['cappella', info.sito ? 'Il prete trova un tetto a chi lo chiede' : null]];
  const s = scelte.find(([t, frase]) => frase && tipi.has(t));
  return s ? { peso: 75, chi: 'Si fa sera', testo: Voci.fissaComposta(VOCI.notte[fasciaVoci()], { posto: s[1], borgo: info.sito ? null : valoriVoci(x, z).borgo },
    'notte', info.id, giornoDiGioco()) } : null;
}

// ─── Racconto delle azioni e meridiana (richiesta dell'utente, novembre 2026) ─────
// Quando una scelta fa passare almeno mezz'ora o cambia qualcosa (oro, Forza, Salute, Volontà, rango, zaino,
// equipaggiamento, cavallo), la pergamena racconta prima dell'esito: frasi, ore che avanzano (la meridiana segue),
// registro dei cambiamenti calcolato confrontando lo stato prima e dopo. Durata scelta nel menu d'avvio (preferenza
// del browser `kd.racconto`: completo, che resta aperto fino a «Continua»; breve, che si chiude da solo; spento). La durata
// la danno le ore del lavoro (durataLavoro). Gli effetti sono già applicati alla conferma.
const preferenzaRacconto = () => { try { return localStorage.getItem('kd.racconto') || 'completo'; } catch { return 'completo'; } };
const meridiana = creaMeridiana(document.body);
let oraForzata = null;                     // ora mostrata dalla meridiana durante il racconto (null: quella vera)
function istantanea() {
  return { oro: Knight.oro, forza: Knight.forza.cur, salute: Knight.salute.cur, volonta: Knight.volonta.cur, titolo: Knight.titolo,
    zaino: [...Knight.zaino], equip: { ...Knight.equip }, cavallo: Knight.cavallo?.nome ?? null,
    t: Calendar.passiTotali + Calendar.frazione, ora: Calendar.oraDelGiorno(), canonica: Calendar.oraCanonica() };
}
/** Righe del registro: ciò che è cambiato fra due istantanee. */
function registroDi(a, b) {
  const out = [];
  const num = (nome, d) => { if (Math.abs(d) >= 0.5) out.push({ testo: `${nome} ${d > 0 ? '+' : '−'}${Math.round(Math.abs(d))}`, segno: d > 0 ? 'piu' : 'meno' }); };
  num('Oro', b.oro - a.oro); num('Forza', b.forza - a.forza); num('Salute', b.salute - a.salute); num('Volontà', b.volonta - a.volonta);
  if (b.titolo !== a.titolo) out.push({ testo: `Ora sei ${b.titolo}`, segno: 'piu' });
  for (const slot of Object.keys(b.equip)) {
    if (b.equip[slot] === a.equip[slot]) continue;
    if (a.equip[slot]) out.push({ testo: `Lasci: ${a.equip[slot]}`, segno: 'meno' });
    if (b.equip[slot]) out.push({ testo: `Porti: ${b.equip[slot]}`, segno: 'piu' });
  }
  const conta = (l) => l.reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map());
  const za = conta(a.zaino), zb = conta(b.zaino);
  for (const n of new Set([...za.keys(), ...zb.keys()])) {
    const d = (zb.get(n) ?? 0) - (za.get(n) ?? 0);
    if (d) out.push({ testo: `Zaino: ${d > 0 ? '+' : '−'} ${n}${Math.abs(d) > 1 ? ` ×${Math.abs(d)}` : ''}`, segno: d > 0 ? 'piu' : 'meno' });
  }
  if (b.cavallo !== a.cavallo) out.push(b.cavallo ? { testo: `Cavallo: ${b.cavallo}`, segno: 'piu' } : { testo: `Lasci il ${a.cavallo}`, segno: 'meno' });
  return out;
}
const _hh = (o) => `${Math.floor(o)}:${o % 1 >= 0.5 ? '30' : '00'}`;
/** Racconta un'azione già avvenuta (ritorna false se non c'è nulla da raccontare o il racconto è spento). */
// Rallentato il 21/12/2026 (decisione dell'utente): la vignetta del lavoro (famigliaLavoro: dalla famiglia data, dalle
// parole, dall'edificio) e la durata secondo le ore del lavoro (durataLavoro); «breve» si chiude da solo dopo l'esito.
async function raccontaAzione({ titolo, frasi, prima, dopo, famiglia = null, edificio = null, scelta = '', variante = null }) {
  const pref = preferenzaRacconto();
  const registro = registroDi(prima, dopo), passi = dopo.t - prima.t;
  if (registro.length || passi >= 1 / 6 - 1e-6) annotaCronaca(`${titolo}${registro.length ? ': ' + registro.map((r) => r.testo).join(', ') : '.'}`);
  if (pref === 'spento' || (passi < 1 / 6 - 1e-6 && !registro.length)) return false;
  const oreLavoro = Math.max(0, passi * 24 / CALENDAR.PASSI_PER_GIORNO);
  const durata = durataLavoro(oreLavoro);
  const ore = passi >= 1 / 6 - 1e-6 ? { da: `${prima.canonica} · ${_hh(prima.ora)}`, a: `${dopo.canonica} · ${_hh(dopo.ora)}` } : null;
  const fam = famigliaLavoro({ famiglia, scelta, titolo, frasi, edificio, ore: oreLavoro });
  await cartaCronista.racconta({ titolo, frasi, ore, registro, durata, chiudeDaSolo: pref === 'breve',
    famiglia: fam, variante: variante ?? (fam === 'strada' && /sost|ripos/i.test(titolo) ? 'sosta' : null),
    tempo: { da: prima.ora, ore: oreLavoro },
    alTempo: (f) => { oraForzata = (prima.ora + f * passi * 24 / CALENDAR.PASSI_PER_GIORNO) % 24; } });
  oraForzata = null;
  return true;
}

// ─── Pasti, mercato e zaino (G1 passo 3) ─────────────────────────────────
// Un pasto al giorno (docs/GDD.md §2 «Pasti e zaino»): il giorno comincia a Prima. Per ogni giorno finito senza
// pasto il cavaliere mangia da sé dallo zaino; se non ha nulla salta il pasto (−3 Salute) e il sonno non ristora.
// Solo in Storia. Logica in Knight (js/knight.js), prezzi e botteghe in Items (js/data/items.js).
// Il risveglio dopo un giorno senza pasto lo dice in chiaro (decisione dell'utente, 12/12/2026).
const SONNO_DIGIUNO = 'Senza il pasto del giorno il sonno non ti ha ristorato: la Forza è rimasta quella della sera.';
const giornoDiGioco = () => Math.floor((Calendar.passiTotali + Calendar.frazione) / CALENDAR.PASSI_PER_GIORNO);
function controllaGiornata() {
  const oggi = giornoDiGioco();
  if (!inStoria()) { Knight.giornoControllato = oggi; return { testi: [], digiuno: false }; }
  return Knight.controllaPasti(oggi);
}
/** Il pasto del giorno mangiato sul posto (taverna, lavori che danno da mangiare): `forza` in più. */
function mangiaSulPosto(forza = 0) {
  Knight.ultimoPasto = Math.max(Knight.ultimoPasto, giornoDiGioco());
  Knight.digiunoGiorni = 0;
  Knight.forza.cur = Math.min(Knight.forza.max, Knight.forza.cur + forza);
  return `${TESTO_PASTO}${forza ? ` Forza +${forza}.` : ''}`;
}
const MINUTI_AFFARE = 15;                  // ogni acquisto o vendita: un po' di contrattazione (GDD §3)
/** Il cavallo 3D segue Knight.cavallo in Storia (comprato: compare accanto; venduto: se ne va). */
function aggiornaCavallo3D() {
  if (!knight) return;
  if (Knight.cavallo && !cavallo) {
    cavallo = createCavallo(suolo, ostacoli);
    scene.add(cavallo.object);
    aggiornaLivrea(true);
    precompilaScena();
    cavallo.posizionaAccanto(knight.stato);
    if (!ostacoli.includes(cavallo)) ostacoli.push(cavallo);
  } else if (!Knight.cavallo && cavallo && inStoria()) {
    scene.remove(cavallo.object);
    libera(cavallo.object);
    const i = ostacoli.indexOf(cavallo);
    if (i >= 0) ostacoli.splice(i, 1);
    cavallo = null;
  }
}

/** Bottega di un edificio (Items.NEGOZI[tipo]): compra e vendi in tabella. `indietro`: torna all'evento. */
function mostraMercato(tipo, indietro, righe = [], luogo = null) {
  const info = luogo && typeof luogo.id === 'string' ? luogo : luogoInfo(luogo);
  const N = negozioDi(tipo, info);
  // G4: i prezzi secondo la stima della fazione del luogo (REPUTAZIONE.prezzi); a −4 e −5 non ti vendono nulla.
  const fz = inStoria() ? fazioneDelLuogo(luogo) : null, gr = fz ? gradoDi(Knight.repDi(fz.id)) : null;
  if (gr && gr.prezzi == null) {
    cartaCronista.mostra({ titolo: N.nome, testo: `«Per te non c'è niente, qui.» Nelle terre della ${fz.nome} nessuno vuole fare affari con te.`,
      nota: `Stima: ${gr.nome}`, opzioni: [{ testo: 'Tornare indietro', scegli: indietro }] });
    return;
  }
  Knight.fattorePrezzi = gr?.prezzi ?? 1;
  Knight.fattoriSlot = fattoriMercato(info);               // carestia, guerra, fiera (js/data/mercato.js)
  const P = (n, slot) => Knight.prezzo(n, slot);
  if (!righe.length) righe = righeMercato(info);
  const affare = (r) => {
    if (r.ok) { Calendar.avanzaMinuti(MINUTI_AFFARE); aggiornaCavallo3D(); annotaCronaca(`${N.nome}: ${r.testo}`); salvaOra(); }
    mostraMercato(tipo, indietro, [r.testo], luogo);
  };
  const compra = [], vendi = [];
  if (N.vende.includes('cavalli')) {
    const permuta = Knight.cavallo ? Items.mountResale(Knight.cavallo.id) : 0;
    for (const m of Items.mountList()) {
      const tuo = Knight.cavallo?.id === m.id, ok = !tuo && Knight.oro + permuta >= P(m.prezzo, 'cavalli');
      compra.push({ nome: m.nome, info: `viaggio ${m.vigoreMax} · battaglia ${m.possa}${tuo ? ' · è il tuo' : ''}`, prezzo: `${P(m.prezzo, 'cavalli')} oro`,
        azione: Knight.cavallo ? 'Permuta' : 'Compra', disponibile: ok, etichetta: tuo ? 'Lo hai già' : `Servono ${P(m.prezzo, 'cavalli')} oro`,
        scegli: () => affare(Knight.compraCavallo(m.id)) });
    }
    if (Knight.cavallo) vendi.push({ nome: Knight.cavallo.nome, prezzo: `+${Knight.ricavo(Items.mountResale(Knight.cavallo.id), 'cavalli')} oro`, azione: 'Vendi',
      scegli: () => affare(Knight.vendiCavallo()) });
  }
  for (const it of Items.inVendita(N.vende).filter((x) => !N.voci || N.voci.includes(x.nome))) {
    const zaino = it.slot === 'provviste', vecchio = zaino ? null : Knight.equip[it.slot];
    const permuta = vecchio ? Items.rivendita(vecchio) : 0;
    const pieno = zaino && Knight.zainoPieno(), tuo = vecchio === it.nome;
    const info = zaino ? (it.pasto ? `pasto${it.forza ? `, Forza +${it.forza}` : ''}` : it.salute ? `cura, Salute +${it.salute}`
      : it.luce ? 'luce per una notte (L)' : 'provvista')
      : `${it.fuoco ? 'alla cintura, per il fuoco' : it.slot}${vecchio && !tuo ? ` · al posto di ${vecchio}` : ''}${tuo ? ' · lo porti già' : ''}`;
    compra.push({ nome: it.nome, info, prezzo: `${P(it.prezzo, it.slot)} oro`, azione: vecchio && !tuo ? 'Permuta' : 'Compra',
      disponibile: !tuo && !pieno && Knight.oro + permuta >= P(it.prezzo, it.slot),
      etichetta: tuo ? 'Lo porti già' : pieno ? 'Zaino pieno' : `Servono ${P(it.prezzo, it.slot)} oro`,
      scegli: () => affare(Knight.compra(it.nome)) });
  }
  for (const slot of Items.SLOT_ORDER) {
    const nome = Knight.equip[slot];
    if (nome && N.vende.includes(slot) && Items.catalog[nome]) {
      vendi.push({ nome, info: slot, prezzo: `+${Knight.ricavo(Items.rivendita(nome), slot)} oro`, azione: 'Vendi', scegli: () => affare(Knight.vendi(slot)) });
    }
  }
  if (N.vende.includes('provviste')) {
    Knight.zaino.forEach((nome, i) => {
      if (Items.catalog[nome]) vendi.push({ nome, info: 'nello zaino', prezzo: `+${Knight.ricavo(Items.rivendita(nome), 'provviste')} oro`, azione: 'Vendi', scegli: () => affare(Knight.vendi('zaino', i)) });
    });
  }
  cartaCronista.mostra({
    titolo: N.nome,
    nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro · zaino ${Knight.zaino.length}/${Knight.postiZaino()}`,
    righe,
    tabelle: [{ titolo: 'In vendita', righe: compra }, { titolo: 'Puoi vendere', vuota: 'Niente che qui si compri.', righe: vendi }],
    opzioni: [{ testo: 'Indietro', scegli: indietro }, ESCI],
  });
}

// ─── Mercato vivo (js/data/mercato.js): chi sta ai banchi, chi compra, spunti, prezzi del luogo, giorno di fiera ─────
// Richiesta dell'utente, 07/12/2026: frasi varie e non inutili (mai la stessa due volte di fila nello stesso luogo), una
// su quattro uno spunto vero, il mercante del banco con la sua merce e a volte una richiesta, un motivo per tornarci.
const _frasiMercato = new Map();          // id del luogo → ultime frasi dette lì (MERCATO.memoria)
const _richiesteBanco = new Set();        // banco|giorno: la richiesta del mercante si tira una volta al giorno
const _haMercato = () => typeof MERCATO !== 'undefined';
/** La bottega di un tipo: un edificio (Items.NEGOZI) o un banco del mercato ('banco.<merce>'), con le merci rare di fiera. */
function negozioDi(tipo, info) {
  if (_haMercato() && typeof tipo === 'string' && tipo.startsWith('banco.')) {
    const merce = tipo.slice(6), B = MERCATO.banchi[merce] ?? MERCATO.banchi.frutta;
    const voci = [...B.voci, ...(giornoDiFiera(info) ? MERCATO.fiera.rare[merce] ?? [] : [])];
    return { nome: B.nome, vende: [...new Set(voci.map((n) => Items.slotOf(n)).filter(Boolean))], voci };
  }
  return Items.NEGOZI[tipo] ?? Items.NEGOZI.loggia;
}
/** Giorno di fiera del luogo (info: luogoInfo): uno ogni MERCATO.fiera.ogni, sfasato col nome del luogo. */
function giornoDiFiera(info, giorno = giornoDiGioco()) {
  if (!_haMercato() || !info || info.tipo !== 'borgo') return false;
  const h = [...String(info.id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (giorno + h) % MERCATO.fiera.ogni === 0;
}
/** Una carestia vicina che si sa nel luogo (fatto 'carestia' della cronaca, certo o voce). */
function carestiaVicina(info) {
  if (!_haMercato() || !info) return false;
  const C = MERCATO.carestia, ora = passoDiGioco(), PG = CALENDAR.PASSI_PER_GIORNO;
  return notizieDelLuogo(info.id).some(({ fatto: f }) => f && f.tipo === 'carestia' && ora - f.passo <= C.giorni * PG
    && Math.hypot(f.x - info.x, f.z - info.z) <= C.entro);
}
/** La guerra di oggi della casata del luogo → { id, contro } o null. */
const guerraDelLuogo = (info) => { const fz = info && casate ? fazioneDelLuogo(info) : null; return fz ? guerraDiCasata(fz.id) : null; };
/** Fattori dei prezzi per categoria nel luogo: carestia, guerra, fiera (Knight.fattoriSlot). */
function fattoriMercato(info) {
  const f = {};
  if (!_haMercato() || !info || !inStoria()) return f;
  const per = (o) => { for (const [k, v] of Object.entries(o)) f[k] = (f[k] ?? 1) * v; };
  if (carestiaVicina(info)) per(MERCATO.carestia.fattori);
  if (guerraDelLuogo(info)) per(MERCATO.guerra.fattori);
  if (giornoDiFiera(info)) for (const k of ['arma', 'armatura', 'scudo', 'viaggio', 'cintura', 'provviste', 'cavalli']) f[k] = (f[k] ?? 1) * MERCATO.fiera.sconto;
  return f;
}
/** Righe in cima alla bottega: perché i prezzi sono quelli che sono. */
function righeMercato(info) {
  if (!_haMercato() || !info || !inStoria()) return [];
  const r = [];
  if (giornoDiFiera(info)) r.push('Giorno di fiera: prezzi più bassi, e merce che di solito non si trova.');
  if (carestiaVicina(info)) r.push('Con la carestia, le provviste costano care, e si vendono bene.');
  if (guerraDelLuogo(info)) r.push('Con la guerra, armi, armature e cavalli costano di più.');
  return r;
}
// ─── Varietà di voci, consigli e bandi (js/data/voci.js; segnalazione dell'utente, 12/12/2026) ────────────────────────
// Il pescaggio dipende dal seme del mondo e dalla partita (due Storie sullo stesso mondo non sentono le stesse frasi) e
// si salva con la partita (Save: voci). I valori dei modelli sono i nomi veri dei dintorni.
function assicuraVoci() {
  if (typeof Voci === 'undefined') return;
  const chi = `${carta?.seme ?? 0}:${Save.partita ?? ''}`;
  if (Voci.chi === chi) return;                        // già pronto, o lo stato caricato col salvataggio
  Voci.reset([...chi].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0);
  Voci.chi = chi;
}
/** La fascia del giorno per le frasi che dicono un momento come presente (FASCE_ORA, js/data/events_veglia.js). */
const fasciaVoci = () => { const i = Calendar.indiceNelGiorno(); return i <= 3 ? 'pomeriggio' : i <= 5 ? 'sera' : 'notte'; };
const VOCI_SITI = ['rovina', 'grotta', 'eremo', 'fantastico', 'accampamento', 'abbandonato', 'monastero', 'ospizio', 'mulino'];
/**
 * I valori per i modelli intorno al punto (di solito il cavaliere): borgo (il luogo più vicino), luogo (un altro borgo,
 * col nome intero), villaggio (un villaggio vicino col nome), sito, dove, quanto (un luogo curioso vicino), casata,
 * signore e rivale (chi comanda qui e il suo primo rivale). Vicini e siti si pescano: non sempre gli stessi.
 */
function valoriVoci(x, z) {
  assicuraVoci();
  if (!carta) return {};
  if (x == null || z == null) { if (!knight || !scenaAttuale) return {}; x = scenaAttuale.cx + knight.stato.x; z = scenaAttuale.cz + knight.stato.z; }
  const dirDa = (tx, tz) => DIREZIONI[Math.round(((Math.atan2(tx - x, -(tz - z)) / (Math.PI * 2)) * 8 + 8)) % 8];
  const vicini = (lista, entro, min = 0) => lista.map((q) => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter((c) => c.d < entro && c.d >= min).sort((a, b) => a.d - b.d);
  const zona = `${Math.round(x / 4000)},${Math.round(z / 4000)}`;
  const v = {};
  const luoghi = vicini(carta.luoghi ?? [], Infinity);
  if (luoghi[0]) v.borgo = luoghi[0].q.nome;
  const altro = Voci.pesca('vicino.luogo.' + zona, luoghi.slice(1, 5));
  if (altro) v.luogo = nomeCompleto(altro.q);
  const villaggio = Voci.pesca('vicino.villaggio.' + zona, vicini((carta.siti ?? []).filter((q) => q.tipo === 'villaggio' && q.nome), 9000, 300).slice(0, 5));
  if (villaggio) v.villaggio = villaggio.q.nome;
  const sito = Voci.pesca('vicino.sito.' + zona, vicini((carta.siti ?? []).filter((q) => VOCI_SITI.includes(q.tipo)), 9000, 500).slice(0, 6));
  // Una grotta vicina per le voci di taverna che promettono (VOCI.taverna, {grotta}; lo spunto lo registra vegliaVoceTaverna).
  const grotta = Voci.pesca('vicino.grotta.' + zona, vicini((carta.siti ?? []).filter((q) => q.tipo === 'grotta'), 9000, 500).slice(0, 3));
  // Dopo l'investitura le voci di taverna non sono sempre giuste (voceSulPosto: vaghe o sbagliate).
  if (grotta) { const w = voceSulPosto(x, z, grotta.q); v.grotta = `grotta ${w.dove}, ${w.quanto}`; v._grotta = grotta.q; v._giorno = giornoDiGioco(); }
  if (sito) {
    const modi = VOCI.siti[sito.q.tipo] ?? ['un posto'];
    v.sito = Voci.componi(Voci.fissa(modi.filter((t) => sito.q.nome || !t.includes('{nome}')), 'sito', sito.q.id), { nome: sito.q.nome });
    const w = voceSulPosto(x, z, sito.q);
    v.dove = w.dove; v.quanto = w.quanto;
  }
  const c = casate?.casataDi?.(x, z);
  if (c) {
    v.casata = c.nome; v.signore = c.signore?.nome;
    const r = casate.rivali?.(c.id)?.[0];
    if (r != null) v.rivale = casate.perId.get(r)?.nome;
  }
  return v;
}

/**
 * Chi ha battute sue nei luoghi curati (persona con `voce`: mugnaio, oste, eremita…; VOCI.persone in js/data/voci.js):
 * una battuta pescata dal seme senza ripetere, con i nomi dei dintorni; chi «sente tutto» (`notizie` nel catalogo)
 * una volta su tre racconta un fatto del mondo, se ce n'è uno. → testo o null (allora la riga generica).
 */
function vocePersona(p) {
  const V = p?.voce && typeof VOCI !== 'undefined' ? VOCI.persone?.[p.voce] : null;
  if (!V || !knight || !scenaAttuale) return null;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  if (V.notizie && Voci.caso() < 1 / 3) {
    const t = raccontaNotizia(x, z, p.nome.charAt(0).toLowerCase() + p.nome.slice(1));
    if (t) return Voci.componi(Voci.pesca(`persona.${p.voce}.notizia`, V.notizie), { notizia: t });
  }
  const v = valoriVoci(x, z), lista = V.battute.filter((t) => Voci.puo(t, v));
  const t = Voci.pesca(`persona.${p.voce}.${lista.length}`, lista), testo = Voci.componi(t, v);
  // Una battuta che dice un posto (dove, a quanto, un sito o una grotta dei dintorni) resta fra le voci dello Scrittoio.
  if (/\{(sito|dove|Dove|grotta|quanto)\}/.test(t ?? '')) ricordaVoce({ tag: 'persona.' + p.voce, chi: p.nome, testo, x, z });
  return testo;
}

/**
 * Una frase per chi sta al mercato (js/data/mercato.js): dal seme della partita, senza ripetere finché la lista non è
 * finita (Voci.pesca, una borsa per luogo e ruolo), composta con i nomi veri del luogo (valoriVoci).
 */
function fraseMercato(p, info) {
  const F = MERCATO.frasi, ora = Calendar.indiceNelGiorno(), v = valoriVoci(info?.x, info?.z);
  const lista = [...(p.mercato === 'banco' ? F.banco[p.merce] ?? F.banco.frutta : p.mercato === 'cliente' ? F.cliente
    : p.mercato === 'loggia' ? [...F.loggia, ...F.giro] : F.giro)];
  lista.push(...(ora <= 1 ? F.ora.mattina : ora <= 3 ? F.ora.mezzogiorno : F.ora.sera), ...(F.parte[Calendar.parte] ?? []));
  const g = guerraDelLuogo(info);
  if (g) { v.nemico = casate?.perId.get(g.contro)?.nome ?? 'nemica'; lista.push(...F.guerra); }
  if (carestiaVicina(info)) lista.push(...F.carestia, ...F.carestia);
  if (giornoDiFiera(info)) lista.push(...F.fiera, ...F.fiera);
  const buone = lista.filter((t) => Voci.puo(t, v));
  const chiave = `mercato.${info?.id ?? ''}.${p.mercato}.${p.merce ?? ''}.${buone.length}`;
  return Voci.di(chiave, buone, v);
}
/** Uno spunto vero, se ce n'è uno da dare qui: notizia, incarico, luogo, covo, compagno, fiera o prezzi altrove. → testo o null. */
function spuntoMercato(p, info) {
  if (!inStoria() || !carta || !knight) return null;
  const S = MERCATO.spunti, x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  const dirDa = (tx, tz) => DIREZIONI[Math.round(((Math.atan2(tx - x, -(tz - z)) / (Math.PI * 2)) * 8 + 8)) % 8];
  const riempi = (t, v) => Voci.componi(t, v);
  const aCaso = (a) => Voci.pesca('spunto.' + a.length + '.' + a[0].length, a);
  const chi = `al mercato, ${p.nome.charAt(0).toLowerCase() + p.nome.slice(1)}`;
  const borghi = (carta.luoghi ?? []).filter((l) => 'l' + l.id !== info?.id).map((l) => ({ l, info: luogoInfo(l), d: Math.hypot(l.x - x, l.z - z) }))
    .filter((c) => c.d > 1500 && c.d < 15000).sort((a, b) => a.d - b.d);
  const prove = [
    () => { const t = raccontaNotizia(x, z, chi); return t ? riempi(aCaso(S.notizia), { notizia: t }) : null; },
    () => { const v = Incarichi?.voceDiStrada?.({ x, z, chi: p.ruolo }); return v?.testo ?? null; },
    () => {                                          // un luogo da visitare, non ancora noto
      const ignoto = (s) => (s.tipo === 'naturale' ? naturaleDaRaccontare(s)
        : !(typeof Conoscenza !== 'undefined' && Conoscenza.attiva) || Conoscenza.livello(s.x, s.z) < 1);
      const s = (carta.siti ?? []).filter((q) => vociDelSito(q).voci.length && !_vociMondo.has(q) && ignoto(q))
        .map((q) => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter((c) => c.d > 800 && c.d < 9000)
        .sort((a, b) => a.d * (VOCI_STRADA.peso[a.q.tipo] ?? 1) - b.d * (VOCI_STRADA.peso[b.q.tipo] ?? 1))[0]?.q;
      if (!s) return null;
      _vociMondo.add(s);
      const w = voceSulPosto(x, z, s);
      segnaVoce(w);
      const V = vociDelSito(s), promesse = V.promesse, t = aCaso([...V.voci, ...promesse]);
      if (promesse.includes(t) && typeof Incarichi !== 'undefined') Incarichi.spunto(s, V.spunto, giornoDiGioco());   // la promessa: lo spunto
      return '«' + riempi(t, { dove: w.dove, quanto: w.quanto, nome: s.nome }).replace(/^«|»$/g, '') + '»';
    },
    () => {                                          // un covo possibile (seguito, G5)
      if (typeof Seguito === 'undefined' || !Seguito.limiti?.().covi) return null;
      const s = (carta.siti ?? []).filter((q) => q.tipo === 'abbandonato' && !_vociMondo.has(q))
        .map((q) => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter((c) => c.d < 12000).sort((a, b) => a.d - b.d)[0]?.q;
      if (!s) return null;
      _vociMondo.add(s);
      segnaZonaDi(s);
      return riempi(aCaso(S.covo), { dove: dirDa(s.x, s.z), quanto: cammino(Math.hypot(s.x - x, s.z - z)) });
    },
    () => (typeof Seguito !== 'undefined' && Seguito.limiti?.().compagni && info?.tipo === 'borgo' ? aCaso(S.compagno) : null),
    () => {                                          // la fiera di un altro borgo, nei prossimi giorni
      for (const c of borghi) {
        for (let g = 1; g < MERCATO.fiera.ogni; g++) if (giornoDiFiera(c.info, giornoDiGioco() + g)) {
          return riempi(aCaso(S.fiera), { luogo: nomeCompleto(c.l) ?? 'un borgo vicino', dove: dirDa(c.l.x, c.l.z),
            giorni: g === 1 ? 'un giorno' : `${g} giorni`, merce: aCaso(MERCATO.merciFiera) });
        }
      }
      return null;
    },
    () => {                                          // prezzi migliori altrove, se qui c'è carestia o guerra
      const qui = carestiaVicina(info) ? 'carestia' : guerraDelLuogo(info) ? 'guerra' : null;
      if (!qui) return null;
      const c = borghi.find((b) => (qui === 'carestia' ? !carestiaVicina(b.info) : !guerraDelLuogo(b.info)));
      return c ? riempi(S.prezzo[qui === 'carestia' ? 0 : 1], { luogo: nomeCompleto(c.l) ?? 'un borgo vicino', dove: dirDa(c.l.x, c.l.z) }) : null;
    },
  ];
  for (let i = prove.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [prove[i], prove[k]] = [prove[k], prove[i]]; }
  for (const f of prove) {
    const t = f();
    if (t) { annotaCronaca(`Al mercato, ${p.nome.charAt(0).toLowerCase() + p.nome.slice(1)}: ${t}`); return t; }
  }
  return null;
}
/** «E: parla» con chi sta al mercato: una frase (o uno spunto); al banco anche la merce e, a volte, una richiesta. */
function parlaAlMercato(p) {
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  const info = luogoQui(x, z);
  const fiera = giornoDiFiera(info);
  const indizio = rigaIndizio(p);                 // un incarico in corso qui: la gente del mercato mette sulla strada
  if (indizio) { apriCronista({ nome: p.nome, riga: indizio }); return; }
  const spunto = Math.random() < (fiera ? MERCATO.fiera.spunto : MERCATO.spunto) && spuntoMercato(p, info);
  if (spunto) ricordaVoce({ tag: 'mercato.spunto', chi: p.nome, testo: spunto, x, z });   // uno spunto vero resta fra le voci
  const riga = spunto || fraseMercato(p, info);
  if (p.mercato !== 'banco') { apriCronista({ nome: p.nome, riga }); return; }
  const B = MERCATO.banchi[p.merce] ?? MERCATO.banchi.frutta;
  luogoAperto = info; edificioAperto = null;
  const k = `${info?.id ?? ''}|${p.banco}|${giornoDiGioco()}`;
  let richiesta = null;
  if (inStoria() && !Calendar.inVeglia && !_richiesteBanco.has(k)) {
    _richiesteBanco.add(k);
    if (Math.random() < MERCATO.richiesta) {
      richiesta = Events._pick((e) => e.kind === 'porta' && e.where.porte.some((r) => r === 'banco' || r === 'banco.' + p.merce), contestoEventi());
    }
  }
  const torna = () => parlaAlMercatoDiNuovo(p, info, B, null);
  const opzioni = [{ testo: 'Guardare la merce', scegli: () => mostraMercato('banco.' + p.merce, torna, [], info) }];
  if (richiesta) opzioni.push({ testo: 'Chiedere che cosa gli serve', scegli: () => mostraEventoCasuale(richiesta, torna) });
  opzioni.push(ESCI);
  cartaCronista.mostra({ titolo: B.nome, testo: riga, nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro${fiera ? ' · giorno di fiera' : ''}`,
    righe: righeMercato(info), opzioni });
}
function parlaAlMercatoDiNuovo(p, info, B) {
  cartaCronista.mostra({ titolo: B.nome, testo: '«Altro, cavaliere?»', nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro`,
    opzioni: [{ testo: 'Guardare la merce', scegli: () => mostraMercato('banco.' + p.merce, () => parlaAlMercatoDiNuovo(p, info, B), [], info) }, ESCI] });
}

// ─── Diario del cavaliere (js/3d/diario.js): compatto in alto a destra, libro al centro (I, o clic) ──────
// Sostituisce il pannello di stato e lo zaino nella Carta del cronista. Le sezioni le prepara diarioSezione().
const quandoOra = () => `${Calendar.inVeglia ? `G${Calendar.giornoVeglia}` : Calendar.formatCompatto()} · ${Calendar.oraCanonica()}`;
/** Una riga nella cronaca del diario. */
const annotaCronaca = (testo) => Knight.annota(testo, quandoOra());
let _rigaZaino = null;                     // esito dell'ultima azione nello zaino (Mangia, Usa), mostrato in cima
const diario = creaDiario({
  stato: () => ({
    nome: Knight.nome, titolo: Knight.titolo, oro: Knight.oro, onore: Knight.onore,
    data: `${Calendar.inVeglia ? Calendar.formatEsteso() : Calendar.formatCompatto()} · ${Calendar.oraCanonica()}`,
    sottotitolo: `${Knight.titolo}${typeof Archi !== 'undefined' && Archi.nome() ? `, ${Archi.nome()}` : ''}${typeof Archi !== 'undefined' && inStoria() ? `, ${Archi.anni(giornoDiGioco())} anni` : ''} · ${inStoria() && Calendar.inVeglia ? `al servizio della ${nomeCasata()}`
      : Knight.via === 'giurata' ? `al servizio della ${casate?.perId.get(Knight.signore)?.nome ?? nomeCasata()}`
      : Knight.via === 'ventura' ? 'di ventura' : 'senza signore'}${Knight.statoFame() === 'affamato' ? ' · affamato'
      : Knight.statoFame() === 'stremato' ? ' · stremato dalla fame' : ''}`,
    attr: { forza: [Knight.forza.cur, Knight.forza.max], salute: [Knight.salute.cur, Knight.salute.max],
      volonta: [Knight.volonta.cur, Knight.volonta.max] },
    cavallo: Knight.cavallo ? { vigore: [Knight.cavallo.vigore, Knight.cavallo.vigoreMax] } : null,
    andatura: rigaAndatura(),
    zaino: [Knight.zaino.length, Knight.postiZaino()],
    // Il pasto di oggi (gli stessi dati di controllaPasti e mangiaSulPosto): solo in Storia.
    pasto: inStoria() ? { mangiato: Knight.ultimoPasto >= giornoDiGioco(), zaino: Knight.zaino.some((n) => Items.catalog[n]?.pasto),
      indice: Calendar.indiceNelGiorno(), fame: Knight.statoFame() } : null,
  }),
  sezione: (id) => diarioSezione(id),
  sinistra: () => diarioSinistra(),
  onApri: () => { cronista = true; tasti.clear(); if (_invitoPorta) _invitoPorta.hidden = true; },
  onChiudi: () => { cronista = null; tasti.clear(); _rigaZaino = null; },
});
/** Riga del diario compatto: andatura tenuta e, col cavallo, quanta strada gli resta a quell'andatura o se va fatto riposare. */
function rigaAndatura() {
  if (!knight) return '';
  const k = knight.stato, c = Knight.cavallo;
  const stanco = c && c.vigore < c.vigoreMax * 0.25 ? (c.vigore <= 0 ? 'sfiancato: fallo riposare' : 'stanco: fallo riposare') : '';
  if (Knight.inSella && cavallo) {
    const fermo = cavallo.stato.velEffettiva < FERMO, an = fermo ? 'trotto' : cavallo.stato.andatura;
    const resta = `~${fmt(Knight.metriCavallo(an) / 1000, 1)} km ${{ passo: 'al passo', trotto: 'al trotto', galoppo: 'al galoppo' }[an]}`;
    return `In sella · ${fermo ? 'fermo (riposa)' : an} · ${stanco || resta}`;
  }
  const a = k.velEffettiva < FERMO ? 'fermo' : k.velocita < 0 ? 'indietro' : k.andatura;
  const dove = !cavallo ? '' : cavallo.indietro ? ' · cavallo rimasto indietro' : stanco ? ` · cavallo ${stanco}` : '';
  return `A piedi · ${a}${dove}`;
}
const DUE = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
/** Tempo di cammino a piedi (~4,5 km/h), detto come lo direbbe un viandante. */
// Precisione delle voci (decisione dell'utente, 17/12/2026; cardine: con la PR 5): dopo l'investitura chi racconta di un
// posto non sempre lo sa bene. Precisa: verso e cammino giusti. Vaga: il cammino a spanne. Sbagliata: il verso è quello
// accanto e il cammino sballato. Nella Veglia le voci sono sempre precise. Sulla Carta (richiesta dell'utente, 21/12/2026:
// «i cerchi non devono avere il centro sul posto») ogni voce lascia solo una zona tratteggiata, mai la nebbia scoperta né
// il segno del posto: precisa, Naturali.zona (600 m, centro spostato del 45–85 %); vaga, la stessa più larga (zonaVaga);
// sbagliata, attorno al punto detto, dove non c'è niente.
const PRECISIONE_VOCI = { vaga: 0.35, sbagliata: 0.15, zonaVaga: 900 };
/** Come una voce dice il posto `s` visto da (x, z): { dove, quanto, segno: { x, z, r } }. */
function voceSulPosto(x, z, s) {
  // I posti naturali (cardine, 20/12/2026): ogni voce, anche nella Veglia, dice solo la zona (Naturali.zona) e la Carta
  // segna quella, non il posto; verso e cammino sono quelli del centro della zona. Mai sbagliate: nessun posto si perde.
  if (s.tipo === 'naturale' && s.id != null && typeof Naturali !== 'undefined') {
    const Z = Naturali.zona(s), dz = Math.hypot(Z.x - x, Z.z - z);
    const kz = Math.round(((Math.atan2(Z.x - x, -(Z.z - z)) / (Math.PI * 2)) * 8 + 8)) % 8;
    return { dove: DIREZIONI[kz], quanto: dz < 900 ? 'qui intorno' : cammino(dz), segno: { x: Z.x, z: Z.z, r: Z.r }, naturale: s };
  }
  const d = Math.hypot(s.x - x, s.z - z), k = Math.round(((Math.atan2(s.x - x, -(s.z - z)) / (Math.PI * 2)) * 8 + 8)) % 8;
  const r = Calendar.inVeglia || !inStoria() ? 1 : Math.random(), P = PRECISIONE_VOCI;
  if (r < P.sbagliata) {                             // sbagliata: il verso accanto, il cammino di un terzo in più o in meno
    const k2 = (k + (Math.random() < 0.5 ? 1 : 7)) % 8, d2 = d * (Math.random() < 0.5 ? 0.65 : 1.4), a = (k2 / 8) * Math.PI * 2;
    return { dove: DIREZIONI[k2], quanto: cammino(d2), segno: { x: x + Math.sin(a) * d2, z: z - Math.cos(a) * d2, r: Naturali.S.zona.raggio }, tipo: s.tipo };
  }
  if (r < P.sbagliata + P.vaga) {                    // vaga: il verso, il cammino a spanne, una zona più larga sulla Carta
    const quanto = d < 2500 ? 'non lontano da qui' : d < 6000 ? 'a qualche ora di cammino' : 'lontano da qui, chissà quanto';
    return { dove: DIREZIONI[k], quanto, segno: Naturali.zona(s, P.zonaVaga), sito: s };
  }
  return { dove: DIREZIONI[k], quanto: cammino(d), segno: Naturali.zona(s), sito: s };
}
/** Quel che una voce (voceSulPosto) lascia sulla Carta: una zona (dei posti naturali, o Conoscenza.zoneVoci), mai la nebbia. */
function segnaVoce(w) {
  if (typeof Conoscenza === 'undefined' || !Conoscenza.attiva || !w?.segno) return;
  if (w.naturale) Conoscenza.zonaNaturale(w.naturale.id);
  else Conoscenza.zonaVoce({ ...w.segno, id: w.sito?.id ?? null, tipo: w.sito?.tipo ?? w.tipo ?? null });
}
/** La zona di un posto detto con precisione (il covo del mercato, la pietra incisa): come una voce precisa. */
const segnaZonaDi = (s) => segnaVoce({ segno: Naturali.zona(s), sito: s });
function cammino(m) {
  const min = m / 75;
  if (min < 20) return 'a due passi';
  if (min < 45) return "a mezz'ora di cammino";
  if (min < 80) return "a un'ora di cammino";
  const ore = Math.round(min / 30) / 2, intere = Math.floor(ore), mezza = ore > intere ? ' e mezza' : '';
  if (ore <= 9) return intere === 1 ? `a un'ora${mezza} di cammino` : `a ${intere} ore${mezza} di cammino`;
  return `a ${DUE(Math.round(ore / 9), 'giornata', 'giornate')} di cammino`;
}
function diarioSezione(id) {
  const oggi = giornoDiGioco();
  if (id === 'libro') return libroSezione();
  if (id === 'chi') return diarioChiEChi();
  if (id === 'zaino') {
    const addosso = Items.SLOT_ORDER.filter((s) => Knight.equip[s])
      .map((s) => ({ nome: Knight.equip[s], info: Items.catalog[Knight.equip[s]]?.fuoco ? 'alla cintura: accende il fuoco' : s }));
    if (Knight.torcia) {
      addosso.push({ nome: Knight.torcia.nome === 'Torcia' ? 'Torcia in mano' : 'Tizzone in mano',
        info: `${torciaAccesa() ? 'accesa' : 'spenta'}: si consuma a Prima`, azione: torciaAccesa() ? 'Spegni' : 'Riaccendi',
        scegli: () => { luceTorcia(true); _rigaZaino = null; diario.apri('zaino'); } });
    }
    const torciaNuova = !Knight.torcia && seraONotte();
    const porti = Knight.zaino.map((nome, i) => {
      const it = Items.catalog[nome] ?? {};
      if (it.luce) {
        return { nome, info: 'luce fino a Prima (L)', azione: 'Accendi', disponibile: torciaNuova,
          etichetta: Knight.torcia ? 'Hai già una torcia in mano' : 'Di giorno non serve',
          scegli: () => { luceTorcia(true); _rigaZaino = null; diario.apri('zaino'); } };
      }
      const azione = it.pasto ? 'Mangia' : it.salute || it.forza ? 'Usa' : null;
      const per = !Items.catalog[nome] && typeof Incarichi !== 'undefined' ? Incarichi.oggettoDi(nome) : null;   // fagotti, lettere…
      if (per) return { nome, info: `per l'incarico «${per.titolo}»`, azione: null };
      return { nome, info: it.pasto ? `pasto${it.forza ? `, Forza +${it.forza}` : ''}` : it.salute ? `Salute +${it.salute}` : '',
        azione, disponibile: !(it.salute && !it.pasto && Knight.salute.cur >= Knight.salute.max), etichetta: 'Non sei ferito',
        scegli: () => {
          const r = Knight.usa(i, giornoDiGioco());
          if (r.ok) { Calendar.avanzaMinuti(it.pasto ? 20 : 10); annotaCronaca(r.testo); salvaOra(); }
          _rigaZaino = r.testo;
          diario.apri('zaino');
        } };
    });
    return {
      sottotitolo: `${Knight.ultimoPasto >= oggi ? 'oggi hai mangiato' : 'oggi non hai ancora mangiato'} · ${Knight.zaino.length} posti occupati su ${Knight.postiZaino()}`,
      blocchi: [
        ...(_rigaZaino ? [{ testo: _rigaZaino }] : []),
        { titolo: 'Addosso', vuota: 'Niente: solo i panni del garzone.', righe: [...addosso, ...rigaInsegne()] },
        { titolo: `${Knight.cavallo ? 'Nello zaino e nelle bisacce' : 'Nello zaino'} · ${Knight.zaino.length}/${Knight.postiZaino()}`,
          testo: Knight.cavallo ? `${Items.ZAINO_POSTI} posti nello zaino e ${Items.BISACCE_POSTI} nelle bisacce del cavallo.`
            : `${Items.ZAINO_POSTI} posti; con un cavallo, ${Items.BISACCE_POSTI} in più nelle bisacce.`, vuota: 'Vuoto.', righe: porti },
      ],
    };
  }
  if (id === 'cavallo') {
    const c = Knight.cavallo, m = c && Items.MOUNTS?.[c.id];
    if (!c) {
      return { sottotitolo: 'a piedi', blocchi: [{ testo: Calendar.inVeglia
        ? 'Vai a piedi, come ogni garzone. Lo stalliere del borgo vende ronzini a chi ha moneta: un cavallo fa la strada più corta e la Forza dura di più.'
        : inStoria() ? 'Vai a piedi. Nelle stalle dei borghi si comprano cavalli.'
          : 'Il cavallo che ti segue nella modalità Libera è di prova: vigore e sella arriveranno con la milestone Cavallo.' }] };
    }
    return {
      sottotitolo: Knight.inSella ? 'in sella' : 'ti segue accanto',
      blocchi: [{ righe: [
        { nome: c.nome, info: m ? `${m.possa ? `in battaglia +${m.possa}` : 'cavallo da viaggio, non da battaglia'}` : '' },
        { nome: 'Vigore', info: 'per il viaggio: cala camminando, torna con il riposo', destra: `${Math.ceil(c.vigore ?? c.vigoreMax)} / ${c.vigoreMax}` },
      ] }],
    };
  }
  if (id === 'propositi') {
    if (!(inStoria() && Calendar.inVeglia)) {
      const arco = typeof Archi !== 'undefined' ? Archi.propositi() : [];   // G6: la parte «Arco»
      const inc = [...(arco.length ? [{ titolo: `Arco: ${Archi.ARCO(Archi.arco).nome}`, voci: arco }] : []), ...blocchiIncarichi()];
      if (inc.length) return { sottotitolo: 'le imprese del cavaliere', blocchi: inc };
      return { sottotitolo: 'le imprese del cavaliere', blocchi: [{ testo: inStoria()
        ? 'La Veglia è finita e il mondo è aperto. Le imprese che ti verranno affidate saranno scritte qui, con il tempo che resta e la strada da fare.'
        : 'Nella modalità Libera non ci sono propositi: il mondo è tuo da percorrere.' }] };
    }
    const lez = Knight.addestramento || 0, sogliaL = typeof VEGLIA_SOGLIA_ADDESTRAMENTO !== 'undefined' ? VEGLIA_SOGLIA_ADDESTRAMENTO : 3;
    const sogliaO = typeof VEGLIA_SOGLIA_INVESTITURA !== 'undefined' ? VEGLIA_SOGLIA_INVESTITURA : 10;
    const sogliaC = typeof VEGLIA_SOGLIA_CONTADO !== 'undefined' ? VEGLIA_SOGLIA_CONTADO : 3, contado = Knight.contado.length;
    const scudiero = Knight.rango !== 'garzone';
    return {
      sottotitolo: 'ciò che un garzone deve fare per meritare gli speroni',
      blocchi: [{ voci: [
        { segno: scudiero ? 'fatto' : lez ? 'mezzo' : 'da fare', nome: 'Imparare a reggere la lama',
          info: scudiero ? 'Il maestro d\'armi ti ha riconosciuto scudiero.' : 'Il maestro d\'armi riconosce chi torna da lui con costanza.',
          destra: scudiero ? 'fatto' : `${lez} lezioni su ${sogliaL}` },
        { segno: Knight.primaSangue ? 'fatto' : 'da fare', nome: 'Affrontare la prima battaglia',
          info: 'Fuori porta, dove le bestie non hanno padrone.', destra: Knight.primaSangue ? 'fatto' : 'da fare' },
        { segno: contado >= sogliaC ? 'fatto' : contado ? 'mezzo' : 'da fare', nome: 'Farti conoscere nel contado',
          info: (() => { const l = contado < sogliaC && typeof vegliaLavoroDove === 'function' ? lavoroNelContado()[0] : null;   // solo un posto vero
            return l ? `Lavora a giornata fuori dalle mura: ${vegliaLavoroDove(l)}, per esempio.` : 'Lavora a giornata fuori dalle mura, dove cercano braccia: un nome si fa fuori dalle mura.'; })(),
          destra: contado >= sogliaC ? 'fatto' : `${contado} luoghi su ${sogliaC}` },
        { segno: Knight.oro >= sogliaO ? 'fatto' : Knight.oro > 0 ? 'mezzo' : 'da fare', nome: 'Mettere da parte il prezzo dell\'investitura',
          info: 'La veglia d\'armi si paga in cera e in monete.', destra: `${Math.min(Knight.oro, sogliaO)} oro su ${sogliaO}` },
        typeof vegliaMancaInvestitura === 'function' && !vegliaMancaInvestitura(Knight).length
          ? { segno: 'mezzo', nome: 'Presentarti alla cappella del borgo', info: 'Hai tutto ciò che serve: il cappellano ti aspetta.', destra: 'pronto' }
          : { segno: 'ignoto', nome: '…', info: 'Il resto lo dirà la cappella, quando sarai pronto.' },
      ] }, ...blocchiIncarichi()],
    };
  }
  if (id === 'cronaca') {
    return { sottotitolo: 'le ultime pagine, dalla più recente',
      blocchi: [...blocchiDelNome(), { cronaca: Knight.cronaca.slice(-18).reverse(), vuota: 'Ancora nessuna pagina: la cronaca comincia con la prima fatica.' }] };
  }
  if (id === 'casate') return diarioCasate();
  if (id === 'seguito') return seguito3d.sezioneDiario();
  if (id === 'notizie') return diarioNotizie();
  if (id === 'usanze') return diarioUsanze();
  // Luoghi conosciuti: rocche e siti già visti (in Storia, nebbia della conoscenza), dal più vicino.
  if (!carta || !knight || scenaAttuale?.tipo !== 'mondo') return { blocchi: [{ testo: 'Qui il mondo non ha nomi da segnare.' }] };
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  const k = typeof Conoscenza !== 'undefined' && Conoscenza.attiva ? Conoscenza : null;
  const tutti = [...(carta.luoghi ?? []).map((l) => ({ l, nome: l.partenza && inStoria() ? 'Il borgo della Veglia' : CLASSI_ROCCA[l.classe]?.[0] ?? 'una rocca' })),
    ...(carta.siti ?? []).filter((s) => NOMI_SITI[s.tipo]).map((s) => ({ l: s, nome: NOMI_SITI[s.tipo] }))]
    .filter(({ l }) => !k || k.livello(l.x, l.z) >= 1)
    .map((t) => ({ ...t, d: Math.hypot(t.l.x - x, t.l.z - z) })).sort((a, b) => a.d - b.d).slice(0, 14);
  const dir = (l) => DIREZIONI[Math.round(((Math.atan2(l.x - x, -(l.z - z)) / (Math.PI * 2)) * 8 + 8)) % 8];
  return {
    sottotitolo: k ? 'ciò che hai visto con i tuoi occhi, dal più vicino' : 'i più vicini',
    blocchi: [{ righe: tutti.map(({ l, nome, d }) => ({ nome: nome[0].toUpperCase() + nome.slice(1),
      info: d < 300 ? 'qui' : `${dir(l)}, ${cammino(d)}` })), vuota: 'Ancora nessun luogo: cammina, e la Carta si riempirà.' }],
  };
}

// Casate e alleanze (G3 passo 1, docs/FACTIONS.md §1): dove sei, il tuo signore, le unioni con le loro casate, le
// indipendenti e le alleanze; «Leggi» apre la scheda di una casata in cima alla pagina. In G3 il mondo è fermo e ciò che
// si sa è esatto (le notizie in ritardo sono G4).
let _casataAperta = null;
// G4: la stima si legge per gradi (REPUTAZIONE.gradi): «per lei sei amico», «ostile»… (0: niente da dire).
const stimaDi = (v) => (Math.round(v) === 0 ? '' : `ti considera ${gradoDi(v).nome}`);
/** Che cosa vuol dire la stima di una fazione, in breve (scheda della casata). */
function effettiStima(v) {
  const g = gradoDi(v), parti = [];
  parti.push(g.prezzi == null ? 'non ti vende nulla' : g.prezzi === 1 ? 'prezzi pieni' : `prezzi ${g.prezzi < 1 ? '−' : '+'}${Math.round(Math.abs(g.prezzi - 1) * 100)}%`);
  parti.push({ chiusa: 'a corte non entri', anticamera: 'a corte solo in anticamera', udienza: 'a corte ti ricevono', ospite: 'a corte sei ospite' }[g.corte]);
  parti.push({ arrestano: 'le guardie ti arrestano', cacciano: 'le guardie ti cacciano', sorvegliano: 'le guardie ti tengono d\'occhio', normali: '', salutano: 'le guardie ti salutano' }[g.guardie]);
  parti.push(g.contratti ? `contratti fino al rischio ${g.contratti}` : 'nessun contratto');
  if (g.taglia) parti.push(`una taglia di ${REPUTAZIONE.taglia.oro} oro sulla tua testa`);
  return parti.filter(Boolean).join(' · ');
}
const signoreDi = (c) => `${c.signore.titolo} ${c.signore.nome}`;
/** Sezione «Usanze del regno» (js/data/guida.js): aprirla segna lette le note nuove; si accendono e spengono da qui. */
function diarioUsanze() {
  const s = Guida.sezioneDiario({ nome: 'Spiegazioni della prima volta', info: 'una volta sola, quando qualcosa è nuovo',
    destra: Guida.attiva ? 'accese' : 'spente', azione: Guida.attiva ? 'Spegni' : 'Accendi',
    scegli: () => { Guida.accendi(!Guida.attiva); salvaOra(); diario.apri('usanze'); } });
  if (Guida.nonLette.length) { Guida.segnaLette(); salvaOra(); avvisi?.aggiorna(); }
  return s;
}
function diarioCasate() {
  if (!casate || !casate.casate.length) return { blocchi: [{ testo: 'Qui nessuna casata ha messo radici.' }] };
  const nomeSede = (c) => (c.nomeSede ? (/^[AEIOU]/i.test(c.nomeSede) ? `ad ${c.nomeSede}` : `a ${c.nomeSede}`) : '');
  const riga = (c) => ({ stemma: blasoneSVG(c.blasone, 26), nome: c.nome,
    info: c.viva === false ? 'non c\'è più' : [c.soprannome ? `detti ${c.soprannome.testo}` : '', signoreDi(c), c.carattere, nomeSede(c), (casate.inGuerra?.(c.id) ?? []).length ? 'in guerra' : ''].filter(Boolean).join(' · '),
    destra: [Knight.via === 'giurata' && Knight.signore === c.id ? 'il tuo signore' : '',
      Knight.via === 'giurata' && Knight.signore && Knight.signore !== c.id ? casate.rapporto(Knight.signore, c.id) ?? '' : '',
      stimaDi(Knight.repDi(c.id))].filter(Boolean).join(' · '),
    // La scheda si apre sul posto, sotto la sua riga, come una fisarmonica (richiesta dell'utente, 12/12/2026); il secondo clic chiude.
    azione: _casataAperta === c.id ? 'Chiudi' : 'Leggi', dettaglio: _casataAperta === c.id ? schedaCasata(c) : null,
    scegli: () => { _casataAperta = _casataAperta === c.id ? null : c.id; diario.apri('casate'); } });
  const blocchi = [];
  let qui = null, quiNoto = true;
  if (scenaAttuale?.tipo === 'mondo' && knight) {
    const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
    qui = casate.casataDi(x, z);
    quiNoto = !politicaAttiva() || Conoscenza.politicaNota(x, z);
  }
  const parti = [];
  if (scenaAttuale?.tipo === 'mondo') {
    parti.push(!quiNoto ? 'Non sai di chi siano queste terre: chiedilo a chi ci vive.'
      : qui ? `Sei nelle terre della ${qui.nome}.` : 'Sei in una terra di nessuno: qui non comanda alcuna casata.');
  }
  if (Knight.via === 'giurata' && casate.perId.get(Knight.signore)) {
    const sv = Knight.servizio, oggi = giornoDiGioco();
    parti.push(`Servi la ${casate.perId.get(Knight.signore).nome}${sv && oggi < sv.prova ? `: in prova ancora ${sv.prova - oggi} giorni` : ''}.`);
  }
  const fq = contestoFazione();
  if (fq?.terraNemica && quiNoto && fq.committente) parti.push(`Queste sono terre nemiche della ${casate.perId.get(fq.committente)?.nome ?? 'casata'} per cui lavori: qualcuno potrebbe riconoscerti.`);
  else if (fq?.terraNemica && quiNoto) parti.push(fq.insegne ? 'Queste sono terre nemiche, e porti i colori: le porte dei borghi restano chiuse.' : 'Queste sono terre nemiche: senza insegne, ma qualcuno potrebbe riconoscerti.');
  else if (Knight.via === 'ventura') parti.push('Sei di ventura: nessun signore, nessun obbligo.');
  if (parti.length) blocchi.push({ testo: parti.join(' ') });
  // Conoscenza politica: solo le casate (città, ordini) di cui il cavaliere ha notizia; un'unione se ne conosce un membro.
  const note = casate.casate.filter(casataNota);
  const unioniNote = casate.unioni.filter(unioneNota);
  for (const u of unioniNote) {
    const capo = casate.perId.get(u.capo);
    blocchi.push({ titolo: u.nome, stemma: blasoneSVG(capo.blasone, 22),
      testo: `${u.tipo === 'lega' ? 'Una lega di casate' : u.tipo === 'regno' ? 'Un regno' : 'Un ducato'} sotto ${idNoto(u.capo) ? `la ${capo.nome}` : 'un sovrano che conosci solo di nome'}: chi tocca un membro, li chiama tutti alle armi.`,
      righe: u.membri.map((id) => casate.perId.get(id)).filter(casataNota).map(riga) });
  }
  const indip = note.filter((c) => !c.unione || !unioniNote.some((u) => u.id === c.unione));
  if (indip.length) blocchi.push({ titolo: 'Casate indipendenti', righe: indip.map(riga) });
  // Città libere e ordini (passo 4): senza territorio, con stemma, stima e affiliazione.
  const rigaAltra = (x) => ({ stemma: blasoneSVG(x.blasone, 26), nome: x.nome,
    info: x.tipo === 'ordine' ? `${x.monasteri.length} monasteri${x.nomiMonasteri.length ? `: ${x.nomiMonasteri.join(', ')}` : ''}`
      : x.casata ? `${x.rivale ? 'in lite con' : 'in pace con'} ${elencoNoti(casate, [x.casata], idNoto)}` : 'nelle terre di nessuno',
    destra: [Knight.affiliazioni.includes(x.id) ? (x.tipo === 'ordine' ? 'confratello' : 'cittadino') : '',
      Knight.via === 'giurata' && casate.cittaNemica(x.id, Knight.signore) ? 'nemica del tuo signore' : '', stimaDi(Knight.repDi(x.id))].filter(Boolean).join(' · ') });
  const citta = casate.citta.filter(casataNota), ordini = casate.ordini.filter(casataNota);
  if (citta.length) blocchi.push({ titolo: 'Città libere', testo: 'Comuni di mercanti e artigiani: nessun signore, solo il consiglio. Ci si fa cittadini al loro palazzo.', righe: citta.map(rigaAltra) });
  if (ordini.length) blocchi.push({ titolo: 'Ordini religiosi', testo: 'Monaci e frati: curano, ospitano e ricordano. Ci si fa confratelli nella chiesa di un loro monastero.', righe: ordini.map(rigaAltra) });
  const parteNota = (id) => { const u = casate.unione(id); return u ? unioniNote.includes(u) : casataNota(casate.perId.get(id)); };
  const nomeParte = (id) => (casate.unione(id) ?? casate.perId.get(id))?.nome ?? id;
  const alleanze = casate.alleanze.filter((a) => parteNota(a.a) && parteNota(a.b));
  if (alleanze.length) {
    blocchi.push({ titolo: 'Alleanze', righe: alleanze.map((a) => ({ nome: `${nomeParte(a.a)} e ${nomeParte(a.b)}`, info: 'patto di aiuto' })) });
  }
  const ignote = casate.casate.length - note.length;
  if (ignote > 0) blocchi.push({ testo: 'Di altre casate non sai ancora nulla: lo saprai entrando nelle loro terre e parlando con chi ci vive.' });
  return { sottotitolo: `${note.length} casate${ignote > 0 ? ' conosciute' : ''}, ${unioniNote.length} unioni, ${alleanze.length} alleanze, ${citta.length} città, ${ordini.length} ordini`, blocchi };
}
/** La scheda di una casata: blasone, signore, carattere, rocche, unione, alleati, rivali e la tua stima. */
function schedaCasata(c) {
  const nomiLuoghi = c.rocche.map((id) => carta?.luoghi?.find((l) => l.id === id)?.nome).filter(Boolean);
  // Solo i nomi noti (08/12/2026); il garzone, prima dell'investitura, ne sa solo voci (12/12/2026).
  const L = legamiCasata(casate, c.id, idNoto, { vago: inStoria() && Calendar.inVeglia });
  const forza = c.forza >= 6 ? 'potente' : c.forza >= 4 ? 'forte' : c.forza >= 3 ? 'di media forza' : 'debole';
  if (c.viva === false) return { titolo: c.nome, stemma: blasoneSVG(c.blasone, 44),
    testo: `${c.detti ? `${c.detti}. ` : ''}Arme: ${blasonaturaDi(c.blasone)}. La casata non c'è più: le sue terre sono passate ad altri.`,
    righe: [{ nome: 'La tua stima', info: 'non conta più', destra: '' },
      { nome: 'Chiudi la scheda', azione: 'Chiudi', scegli: () => { _casataAperta = null; diario.apri('casate'); } }] };
  return { titolo: c.nome, stemma: blasoneSVG(c.blasone, 44),
    testo: `${c.detti ? `${c.detti}. ` : ''}Arme: ${blasonaturaDi(c.blasone)}. Comanda ${c.signore.donna ? 'la' : 'il'} ${signoreDi(c)}; una casata ${c.carattere}, ${forza}${c.vocazione ? `, che vive di ${c.vocazione.testo}` : ''}.`,
    righe: [
      { nome: 'Rocche', info: nomiLuoghi.length ? nomiLuoghi.join(', ') : `${c.rocche.length}`, destra: `${c.rocche.length}` },
      { nome: 'Unione', info: L.unione },
      ...(L.alleate ? [{ nome: 'Alleate', info: L.alleate }] : []),
      { nome: 'Rivali', info: L.rivali },
      ...guerreDi(c),
      { nome: 'La tua stima', info: `${gradoDi(Knight.repDi(c.id)).nome}: ${effettiStima(Knight.repDi(c.id))}`, destra: `${Knight.repDi(c.id) > 0 ? '+' : ''}${Knight.repDi(c.id)}` },
      { nome: 'Chiudi la scheda', azione: 'Chiudi', scegli: () => { _casataAperta = null; diario.apri('casate'); } },
    ] };
}

// ─── Chi è chi (richiesta dell'utente, 07/12/2026) ──────────────────────────────────────────────────────────────
// I nomi che il gioco conosce, per i testi (interfaccia.js annotaNomi: colore del legame, stemmino, scheda di una riga)
// e per la pagina «Chi è chi» del diario. Casate, unioni, comuni e ordini; signori (titolo e nome), il seguito; i luoghi
// con un nome. Legame: la stima di fazioni.js (REPUTAZIONE), e per chi ha giurato il signore e le sue rivali.
const LEGAMI = { alleato: 'amica', neutrale: 'neutrale', ostile: 'ostile' };
function legameDi(id) {
  if (!casate || id == null) return 'neutrale';
  const u = casate.unione?.(id);
  if (u) return legameDi(u.capo);
  const r = Math.round(Knight.repDi(id) ?? 0);
  const sig = Knight.via === 'giurata' ? Knight.signore : null;
  const rel = sig && casate.perId.get(id) ? casate.relazione(sig, id) : 0;
  if (sig === id) return 'alleato';
  if (r <= -1 || rel === -1) return 'ostile';
  if (r >= 1 || rel === 1) return 'alleato';
  return 'neutrale';
}
const stemmino = (b) => (b ? blasoneSVG(b, 14) : '');
const conosciFazione = (id) => { if (politicaAttiva() && id != null && !Conoscenza.conosciuta(id)) Conoscenza.conosci(id); };
const nomeSedeDi = (c) => c.nomeSede ?? carta?.luoghi?.find((l) => l.id === c.sede)?.nome ?? null;
/** Una riga su una casata (comune, ordine, unione): sede, alleanze, come ti considera. */
function schedaFazione(x) {
  const parti = [];
  const u = casate.unione?.(x.id);
  if (u) {
    const capo = casate.perId.get(u.capo);
    parti.push(`${u.tipo === 'lega' ? 'lega' : u.tipo === 'regno' ? 'regno' : 'ducato'} sotto ${idNoto(u.capo) ? `la ${capo?.nome}` : 'un sovrano che conosci solo di nome'}`);
    parti.push(`membri: ${elencoNoti(casate, u.membri, idNoto) || '—'}`);
    return parti.join(' · ');
  }
  if (x.tipo === 'citta') parti.push(`comune${x.casata ? `, ${x.rivale ? 'in lite con' : 'in pace con'} ${elencoNoti(casate, [x.casata], idNoto, { ignota: 'una casata di cui non sai nulla' })}` : ''}`);
  else if (x.tipo === 'ordine') parti.push(`ordine religioso, ${x.monasteri.length} monasteri`);
  else if (x.viva === false) return 'la casata non c\'è più';
  else {
    const sede = nomeSedeDi(x);
    if (sede) parti.push(`sede ${/^[AEIOU]/i.test(sede) ? 'ad' : 'a'} ${sede}`);
    const un = casate.unioneDi(x.id);
    const alleate = casate.alleati(x.id).filter((id) => !un?.membri.includes(id)).map((id) => casate.perId.get(id)).filter((c) => c && casataNota(c));
    const al = [un && casataNota(casate.perId.get(un.capo)) ? un.nome : '', ...alleate.map((c) => c.nome)].filter(Boolean);
    parti.push(al.length ? `alleanze: ${al.join(', ')}` : 'nessuna alleanza nota');
  }
  if (Knight.via === 'giurata' && Knight.signore === x.id) parti.push('il tuo signore');
  else if (Knight.via === 'giurata' && Knight.signore && casate.perId.get(x.id) && casate.relazione(Knight.signore, x.id) === -1) parti.push('rivale del tuo signore');
  const g = gradoDi(Knight.repDi(x.id));
  parti.push(g.stima === 0 ? 'per lei sei uno sconosciuto' : `ti considera ${g.nome}`);
  return parti.join(' · ');
}
const tipoDiLuogo = (l) => (l.sito ? (NOMI_SITI[l.tipo] ?? l.tipo).replace(/^(un|una|delle|dei|degli|uno) /, '')
  : l.partenza && inStoria() ? 'il borgo della Veglia' : l.tipo === 'monastero' ? 'monastero' : l.tipo === 'citta' ? 'città'
    : CLASSI_ROCCA[l.classe]?.[0] ?? 'rocca');
function schedaLuogo(l) {
  const fz = fazioneDelLuogo(l);
  const noto = !politicaAttiva() || Conoscenza.politicaNota(l.x, l.z) || (fz && fz.tipo && fz.tipo !== 'casata' && casataNota(fz));
  return [tipoDiLuogo(l), !noto ? 'di chi sia non lo sai' : fz ? `della ${fz.nome}` : 'terra di nessuno'].join(' · ');
}
/** Tutti i nomi per i testi: [{ chiave, nome, tipo, legame, stemma, scheda, sentito }]. */
function vociNomi() {
  const out = [];
  if (casate) {
    for (const c of [...casate.casate, ...(casate.citta ?? []), ...(casate.ordini ?? [])]) {
      // Un nome non ancora conosciuto non ha scheda (08/12/2026): `noto()` lo dice; sentirlo in un testo lo fa conoscere.
      const noto = () => casataNota(c);
      out.push({ chiave: `f:${c.id}`, nome: c.nome, tipo: 'casata', legame: legameDi(c.id), stemma: stemmino(c.blasone), noto,
        scheda: () => (noto() ? schedaFazione(c) : null), sentito: () => conosciFazione(c.id) });
      if (c.signore?.nome && c.viva !== false) {
        out.push({ chiave: `p:${c.id}`, nome: `${c.signore.titolo} ${c.signore.nome}`, tipo: 'persona', legame: legameDi(c.id), stemma: stemmino(c.blasone), noto,
          scheda: () => (noto() ? `${c.signore.titolo} della ${c.nome}` : null), sentito: () => conosciFazione(c.id) });
      }
    }
    for (const u of casate.unioni ?? []) {
      const capo = casate.perId.get(u.capo);
      const noto = () => unioneNota(u);
      out.push({ chiave: `f:${u.id}`, nome: u.nome, tipo: 'casata', legame: legameDi(u.capo), stemma: stemmino(capo?.blasone), noto,
        scheda: () => (noto() ? schedaFazione(u) : null), sentito: () => conosciFazione(u.capo) });
    }
  }
  if (typeof Seguito !== 'undefined') {
    const arch = (t) => Seguito._dati?.()?.archetipi?.[t]?.nome?.toLowerCase() ?? 'compagno';
    for (const c of Seguito.compagni ?? []) out.push({ chiave: `s:${c.id}`, nome: c.nome, tipo: 'persona', legame: 'alleato',
      scheda: () => `${arch(c.tipo)} del tuo seguito${c.dove && c.dove !== 'con' ? ', lontano da te' : ''}` });
    const a = Seguito.apprendista;
    if (a) out.push({ chiave: `s:${a.id}`, nome: a.nome, tipo: 'persona', legame: 'alleato', scheda: () => 'il tuo apprendista' });
    for (const c of Seguito.ex ?? []) out.push({ chiave: `s:${c.id}`, nome: c.nome, tipo: 'persona', legame: c.nemico ? 'ostile' : 'neutrale',
      scheda: () => `${arch(c.tipo)}, un tempo nel tuo seguito${c.nemico ? ', ora ti è nemico' : ''}` });
  }
  if (carta) {
    const luogo = (l, sito) => {
      const v = { chiave: `${sito ? 's' : 'l'}${l.id}`, tipo: 'luogo', scheda: () => schedaLuogo(sito ? { ...l, sito: true } : l) };
      out.push({ ...v, nome: l.nome });
      const lungo = nomeCompleto(l);
      if (lungo && lungo !== l.nome) out.push({ ...v, nome: lungo });
    };
    for (const l of carta.luoghi ?? []) if (l.nome) luogo(l, false);
    for (const s of carta.siti ?? []) if (s.nome) luogo(s, true);
  }
  return out;
}
impostaNomi(vociNomi);

/** Pagina «Chi è chi»: per casata, chi comanda e i luoghi noti che tiene; poi comuni e ordini, il seguito, gli altri luoghi. */
function diarioChiEChi() {
  if (!casate) return { blocchi: [{ testo: 'Qui nessuno ha un nome da ricordare.' }] };
  const k = typeof Conoscenza !== 'undefined' && Conoscenza.attiva ? Conoscenza : null;
  const luoghiNoti = [...(carta?.luoghi ?? []).filter((l) => l.nome), ...(carta?.siti ?? []).filter((s) => s.nome).map((s) => ({ ...s, sito: true }))]
    .filter((l) => !k || k.livello(l.x, l.z) >= 1);
  const perFazione = new Map(), senza = [];
  for (const l of luoghiNoti) {
    const fz = fazioneDelLuogo(l);
    const noto = !politicaAttiva() || Conoscenza.politicaNota(l.x, l.z) || (fz && fz.tipo && fz.tipo !== 'casata' && casataNota(fz));
    if (fz && noto) { if (!perFazione.has(fz.id)) perFazione.set(fz.id, []); perFazione.get(fz.id).push(l); } else senza.push(l);
  }
  const rigaLuogo = (l) => ({ nome: l.nome, info: tipoDiLuogo(l) });
  const legameTesto = (id) => { const g = gradoDi(Knight.repDi(id)); return g.stima === 0 ? 'sconosciuto' : g.nome; };
  const blocchi = [{ testo: 'Chi hai incontrato e di chi hai sentito parlare. Il colore del nome dice il legame: verde amico, rosso ostile, '
    + 'inchiostro neutrale. Passa il mouse su un nome, qui e nei testi, per una riga su chi è.' }];
  const note = casate.casate.filter(casataNota).sort((a, b) => (Knight.signore === b.id) - (Knight.signore === a.id) || a.nome.localeCompare(b.nome));
  for (const c of note) {
    const righe = [];
    if (c.signore?.nome && c.viva !== false) righe.push({ nome: `${c.signore.titolo} ${c.signore.nome}`, info: 'comanda la casata' });
    righe.push(...(perFazione.get(c.id) ?? []).sort((a, b) => !!a.sito - !!b.sito || a.nome.localeCompare(b.nome)).map(rigaLuogo));
    blocchi.push({ titolo: c.nome, stemma: blasoneSVG(c.blasone, 22),
      testo: `${LEGAMI[legameDi(c.id)][0].toUpperCase()}${LEGAMI[legameDi(c.id)].slice(1)}: ${schedaFazione(c)}.`, righe });
  }
  const altre = [...(casate.citta ?? []), ...(casate.ordini ?? [])].filter(casataNota);
  for (const x of altre) {
    blocchi.push({ titolo: x.nome, stemma: blasoneSVG(x.blasone, 22), testo: `${schedaFazione(x)}.`,
      righe: (perFazione.get(x.id) ?? []).map(rigaLuogo) });
  }
  if (typeof Seguito !== 'undefined') {
    const arch = (t) => Seguito._dati?.()?.archetipi?.[t]?.nome ?? 'Compagno';
    const righe = [...(Seguito.compagni ?? []).map((c) => ({ nome: c.nome, info: arch(c.tipo) })),
      ...(Seguito.apprendista ? [{ nome: Seguito.apprendista.nome, info: 'apprendista' }] : []),
      ...(Seguito.ex ?? []).map((c) => ({ nome: c.nome, info: `${arch(c.tipo)}, non più con te`, destra: c.nemico ? 'nemico' : '' }))];
    if (righe.length) blocchi.push({ titolo: 'Il tuo seguito', righe });
  }
  if (senza.length) {
    blocchi.push({ titolo: 'Altri luoghi', testo: 'Luoghi di cui non sai chi comandi, o terre di nessuno.',
      righe: senza.sort((a, b) => a.nome.localeCompare(b.nome)).map(rigaLuogo) });
  }
  const ignote = casate.casate.length - note.length;
  if (ignote > 0) blocchi.push({ testo: 'Di altre casate non sai ancora nulla.' });
  return { sottotitolo: `${note.length} casate, ${luoghiNoti.length} luoghi con un nome`, blocchi };
}

// ─── Battute per strada (carri3d.js: viandanti e chi guida i carri; richiesta dell'utente, 29/11/2026) ───────────
// Tre parti: una battuta di colore per mestiere e stagione (solo la prima volta), la meta vera del viaggio con il tempo di
// cammino, una voce sul luogo più vicino non ancora visto (direzione e distanza dal cavaliere). Il luogo della voce si
// segna sulla Carta come «sentito dire» (Conoscenza, livello 1) e va nella cronaca del diario; grotte, rovine, luoghi
// del fantastico e accampamenti anche nella striscia «dal mondo». Una voce su sette è falsa: lì non c'è niente.
// La stessa persona non ripete una voce; si preferiscono i luoghi di cui nessuno ha ancora parlato.
const VOCI_STRADA = { raggio: 7000, minimo: 400, falsa: 0.15, importanti: ['grotta', 'rovina', 'fantastico', 'accampamento', 'abbandonato'],
  // Peso della distanza per tipo: i luoghi curiosi si raccontano da più lontano (capanne e villaggi sono dappertutto)
  peso: { grotta: 0.4, fantastico: 0.4, rovina: 0.5, abbandonato: 0.5, accampamento: 0.6, eremo: 0.6, monastero: 0.7, ospizio: 0.8,
    mulino: 1.5, villaggio: 3, capanna: 4, naturale: 1.5 } };
/** Le voci su un sito: { voci, promesse, spunto } (i posti naturali per variante, BATTUTE.vociNaturali; MISSIONI, PR 5). */
function vociDelSito(s) {
  if (s.tipo === 'naturale') {
    const k = typeof Naturali !== 'undefined' ? Naturali.chiave(s) : s.variante;
    return { voci: BATTUTE.vociNaturali?.[k] ?? [], promesse: BATTUTE.promesseNaturali?.[k] ?? [], spunto: 'naturale.voce' };
  }
  return { voci: BATTUTE.voci[s.tipo] ?? [], promesse: BATTUTE.promesse[s.tipo] ?? [], spunto: 'grotta.voce' };
}
const _tipiRaccontati = [];              // gli ultimi tipi raccontati: meglio non ripeterli subito
const _vociPersona = new Map();          // id della persona → { volte, dette: Set }
const _vociMondo = new Set();            // luoghi già raccontati da qualcuno
const aCaso = (a) => a[Math.floor(Math.random() * a.length)];
const META_ROCCA = { minore: 'alla rocca', casata: 'al castello', maggiore: 'alla sede della casata', citta: 'in città' };
function parlaPerStrada(p) {
  if (!carta || !knight || scenaAttuale?.tipo !== 'mondo') return p.riga;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  const dirDa = (tx, tz) => DIREZIONI[Math.round(((Math.atan2(tx - x, -(tz - z)) / (Math.PI * 2)) * 8 + 8)) % 8];
  // Varietà (js/data/voci.js): ogni lista si pesca dal seme della partita senza ripetere finché non è finita, e i modelli
  // si compongono con i nomi veri dei dintorni (valoriVoci) e le loro scelte {a|b}.
  const intorno = valoriVoci(x, z);
  const riempi = (t, v) => Voci.componi(t, { ...intorno, ...v });
  const pesca = (chiave, lista) => Voci.pesca(`strada.${chiave}.${lista.length}`, lista.filter((t) => Voci.puo(t, intorno) || /\{(dove|quanto|meta|nome)\}/i.test(t))) ?? lista[0];
  // Battute in ordine casuale (richieste dell'utente, 30/11: una per volta, non sempre nello stesso ordine, e non si deve
  // capire quando smettere): a ogni persona una scaletta mescolata di colore, meta, 1–2 voci e 2–5 chiacchiere senza
  // informazioni; a ogni «E: parla» la prossima. Finita la scaletta: una voce nuova se c'è, altrimenti «non so altro».
  let stato = _vociPersona.get(p.id);
  if (!stato) {
    const tipiChiacchiere = Object.keys(BATTUTE.chiacchiere);
    // I bambini non portano voci sui luoghi: al loro posto domande al cavaliere.
    const voce = p.chi === 'bambino' ? 'ch:domande' : 'voce';
    const scaletta = ['meta', voce, ...(Math.random() < 0.5 ? [voce] : []), ...(p.chi === 'bambino' ? [] : ['terre', 'notizia'])];
    if (BATTUTE.colore[p.chi]) scaletta.push('colore');
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) scaletta.push('ch:' + aCaso(tipiChiacchiere));
    for (let i = scaletta.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [scaletta[i], scaletta[k]] = [scaletta[k], scaletta[i]]; }
    stato = { volte: 0, dette: new Set(), scaletta, chiacchiere: new Set() };
    _vociPersona.set(p.id, stato);
  }
  stato.volte++;
  const passo = stato.scaletta.shift() ?? 'voce';
  if (passo === 'colore') {
    const C = BATTUTE.colore[p.chi];
    return riempi(pesca('colore.' + p.chi, [...C.tutte, ...(C[Calendar.stagione] ?? [])]), {});
  }
  if (passo.startsWith('ch:')) {
    const tutte = BATTUTE.chiacchiere[passo.slice(3)];
    if (tutte.some((t) => !stato.chiacchiere.has(t))) {
      let t = pesca('ch.' + passo.slice(3), tutte);
      for (let i = 0; i < tutte.length && stato.chiacchiere.has(t); i++) t = pesca('ch.' + passo.slice(3), tutte);
      stato.chiacchiere.add(t);
      return riempi(t, {});
    }
  }
  if (passo === 'terre') {                               // di chi sono queste terre (conoscenza politica)
    if (politicaAttiva() && !Conoscenza.politicaNota(x, z)) {
      const q = sappiDiQui(x, z, POLITICA.voce);
      annotaCronaca(frasePolitica(q.casata));
      const t = q.casata ? `«Sei nelle terre della ${q.casata.nome}, non lo sapevi?»` : '«Qui non comanda nessuno, cavaliere: terra di nessuno.»';
      ricordaVoce({ tag: 'strada.terre', chi: p.nome, testo: t, x, z });
      return t;
    }
    return parlaPerStrada(p);
  }
  if (passo === 'notizia') {                             // G4: un fatto del mondo, come si sa dalle sue parti
    const t = raccontaNotizia(x, z, 'per strada, ' + p.nome.charAt(0).toLowerCase() + p.nome.slice(1));
    return t ? `«${t}»` : parlaPerStrada(p);
  }
  if (passo === 'meta') {
    const parti = [];
    // Con il nome del posto una volta su due (chi viaggia non sempre lo dice): «a Fontebassa», «alla rocca di Karstane».
    const aNome = (n) => (/^[AaÀà]/.test(n) ? 'ad ' : 'a ') + n, colNome = (generico, n) => (n && Voci.caso() < 0.5 ? n : generico);
    const V = p.viaggio, mete = [...(carta.luoghi ?? []).map((l) => ({ l, nome: l.partenza && inStoria() ? 'al borgo della Veglia'
        : colNome(META_ROCCA[l.classe] ?? 'alla rocca', l.nome && (l.classe === 'citta' ? aNome(l.nome) : `${META_ROCCA[l.classe] ?? 'alla rocca'} di ${l.nome}`)) })),
      ...(carta.siti ?? []).filter((s) => s.tipo === 'villaggio').map((s) => ({ l: s, nome: s.dimensione === 'villaggio' ? colNome('al villaggio', s.nome && aNome(s.nome)) : 'alla frazione' }))];
    let meta = null, dm = 2500;
    for (const m of mete) { const d = Math.hypot(m.l.x - V.x, m.l.z - V.z); if (d < dm) { dm = d; meta = m; } }
    const valori = { meta: meta?.nome ?? '', dove: dirDa(meta?.l.x ?? V.x, meta?.l.z ?? V.z), quanto: cammino(V.metri) };
    if (p.chi === 'bambino') parti.push(riempi(pesca('bambinoMeta', BATTUTE.bambinoMeta), valori));
    else parti.push(riempi(meta ? pesca('meta', BATTUTE.meta) : pesca('metaIncerta', BATTUTE.metaIncerta), valori));
    return parti.join(' ');
  }
  const parti = [];
  // 3. Una voce: prima quelle degli incarichi, se la sessione degli incarichi ne dà (Incarichi.voceDiStrada, facoltativa)
  let voce = null;
  if (typeof Incarichi !== 'undefined' && typeof Incarichi.voceDiStrada === 'function' && Math.random() < 0.5) {
    const v = Incarichi.voceDiStrada({ x, z, chi: p.chi });
    if (v?.testo && !stato.dette.has('incarico:' + v.testo)) { stato.dette.add('incarico:' + v.testo); voce = { testo: v.testo, tipo: 'incarico' }; }
  }
  if (!voce && p.chi !== 'bambino') {
    const ignoto = (l) => (l.tipo === 'naturale' ? naturaleDaRaccontare(l)
      : !(typeof Conoscenza !== 'undefined' && Conoscenza.attiva) || Conoscenza.livello(l.x, l.z) < 1);
    let scelto = null, migliore = Infinity;
    for (const s of carta.siti ?? []) {
      if (!vociDelSito(s).voci.length || stato.dette.has(s)) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < VOCI_STRADA.minimo || d > VOCI_STRADA.raggio || !ignoto(s)) continue;
      const peso = d * (VOCI_STRADA.peso[s.tipo] ?? 1) + (_vociMondo.has(s) ? 5000 : 0)
        + (_tipiRaccontati.includes(s.tipo) ? 3000 : 0);
      if (peso < migliore) { migliore = peso; scelto = s; }
    }
    if (Math.random() < VOCI_STRADA.falsa) {      // voce falsa: un posto dove non c'è niente
      const a = Math.random() * Math.PI * 2, d = 2000 + Math.random() * 3000;
      scelto = { tipo: aCaso(['rovina', 'grotta', 'fantastico', 'accampamento']), x: x + Math.sin(a) * d, z: z - Math.cos(a) * d, falsa: true };
    }
    if (scelto) {
      stato.dette.add(scelto); _vociMondo.add(scelto);
      _tipiRaccontati.push(scelto.tipo); if (_tipiRaccontati.length > 3) _tipiRaccontati.shift();
      // Una voce falsa resta vaga: nessun posto preciso, niente segno sulla Carta (segnalazione dell'utente, 12/12/2026:
      // una voce mandava in un posto dove non c'era niente da fare).
      if (scelto.falsa) voce = { tipo: 'diceria', testo: '«' + riempi(pesca('vaga', BATTUTE.vociVaghe), {}) + '»' };
      else {
        const V = vociDelSito(scelto), promesse = V.promesse;
        const t = pesca('voce.' + scelto.tipo, [...V.voci, ...promesse].filter((q) => scelto.nome || !/\{nome\}/i.test(q.replace(/\{[^{}]*\|[^{}]*\}/g, ''))));
        // Una voce che promette qualcosa su un posto vero lascia lo spunto lì: frugandolo si trova quel che prometteva.
        if (promesse.includes(t) && typeof Incarichi !== 'undefined') Incarichi.spunto(scelto, V.spunto, giornoDiGioco());
        const w = voceSulPosto(x, z, scelto);
        voce = { tipo: scelto.tipo, luogo: w,
          testo: '«' + riempi(t, { dove: w.dove, quanto: w.quanto, nome: scelto.nome ?? '' }) + '»' };
      }
    }
  }
  if (voce) {
    parti.push(voce.testo);
    if (voce.luogo) segnaVoce(voce.luogo);
    annotaCronaca(`Per strada, ${p.nome.charAt(0).toLowerCase() + p.nome.slice(1)}: ${voce.testo}`);
    // Ogni voce resta nello Scrittoio, con dove e quando (richiesta dell'utente, 21/12/2026: ricordaVoce).
    ricordaVoce({ tag: 'strada.' + voce.tipo, chi: p.nome, testo: voce.testo, x, z });
  } else if (stato.scaletta.length) return parlaPerStrada(p);   // nessuna voce nuova qui: la battuta dopo, non «finito»
  else parti.push(riempi(pesca('finito', BATTUTE.finito), {}));
  return parti.join(' ');
}

// Voci ricordate (richiesta dell'utente, 21/12/2026: «quello che ho sentito deve rimanere tra le voci»): ogni voce detta a
// voce da popolani, viandanti, gente del mercato e persone dei luoghi (non saluti e chiacchiere) diventa un foglio della
// sezione Voci dello Scrittoio, con chi la dice, dove (il luogo, o «nei pressi di» quello più vicino: le direzioni
// sono da lì) e quando. La stessa frase non si scrive due volte.
const VOCI_RICORDATE = { presso: 4000 };
const _normaVoce = (t) => String(t ?? '').replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Dove il cavaliere stava: in viaggio sulla Carta il segnalino, di persona il cavaliere; o null. */
function puntoDelCavaliere() {
  try { const c = camminoCarta?.posizione; if (c) return { x: c.x, z: c.z }; } catch { /* prima che il viaggio sia pronto */ }
  return scenaAttuale?.tipo === 'mondo' && knight ? { x: scenaAttuale.cx + knight.stato.x, z: scenaAttuale.cz + knight.stato.z } : null;
}
/** Dove si è sentita una voce in (x, z): «a Fontebassa», «nei pressi di Karstane», «lontano dai luoghi abitati». */
function doveSentita(x, z) {
  if (!carta || x == null) return null;
  const qui = luogoQui(x, z), nome = qui ? nomeDiLuogoNotizie(qui.id) : null;
  if (nome) return `a ${nome}`;
  let meglio = null, dm = VOCI_RICORDATE.presso;
  for (const l of [...(carta.luoghi ?? []), ...(carta.siti ?? []).filter((q) => q.tipo === 'villaggio' && q.nome)]) {
    const d = Math.hypot(l.x - x, l.z - z); if (d < dm) { dm = d; meglio = l; }
  }
  const n = meglio ? nomeCompleto(meglio) : null;
  return n ? `nei pressi di ${n}` : 'lontano dai luoghi abitati';
}
/** Una voce sentita: un foglio nella sezione Voci (una volta per testo). `x`, `z`: dove (m del mondo). */
function ricordaVoce({ tag, chi, testo, x, z }) {
  const n = _normaVoce(testo);
  if (n.length < 12) return;
  // Già scritta: la stessa voce, o un foglio (una notizia) che questa frase racconta per intero.
  if (fogliNotizie().some((d) => { const m = _normaVoce(d.testo); return (d.tipo === 'voce' && m === n) || (m.length >= 24 && n.includes(m)); })) return;
  annotaNotizia({ tipo: 'voce', tag, chi, fonte: `${String(chi ?? '').charAt(0).toLowerCase()}${String(chi ?? '').slice(1)}`, testo, x, z });
}
/** Una notizia diventa un foglio nello scrittoio (J) e compare negli avvisi (pallino sul suo segnalibro). */
function annotaNotizia(doc) {
  if (doc.tipo === 'lettera' && !doc.consegnata && mandaMessaggero(doc)) return;   // la porta un messo (consegnaLettere)
  const quando = `${Calendar.oraCanonica()} del ${Calendar.inVeglia ? `giorno ${Calendar.giornoVeglia}` : `Diario ${Calendar.diario}`}`;
  // Dove (richiesta dell'utente, 21/12/2026): ogni foglio dice in piccolo dove lo si è sentito o ricevuto, per ritrovare la
  // zona sulla Carta (doveSentita: il luogo, o il luogo abitato più vicino). Voci e notizie nella fonte, lettere e bandi
  // accanto alla data. `punto`: m del mondo. I fogli dei salvataggi di prima non l'hanno.
  const punto = doc.x != null && doc.z != null ? { x: doc.x, z: doc.z } : puntoDelCavaliere();
  const dove = doc.dove ?? (punto ? doveSentita(punto.x, punto.z) : null);
  const fonte = doc.fonte === 'per strada' && /^per strada/.test(dove ?? '') ? null : doc.fonte;
  const scritto = doc.tipo === 'lettera' || doc.tipo === 'bando';
  const d = { ...doc, dove, punto,
    fonte: !scritto && (fonte || dove) ? [fonte, dove, `a ${quando}`].filter(Boolean).join(', ') : null,
    quando: scritto && dove ? `${quando} · ${dove}` : quando, letto: false };
  if (d.tipo === 'voce') conosciNomiSentiti(d.testo);  // una voce che nomina una casata: ora se ne ha notizia
  News.emit({ tipo: d.tipo === 'voce' ? 'rumor' : 'evento', tag: d.tag || d.tipo, testo: d.testo, doc: d }, true);
  avvisi?.aggiorna();
}

// ─── Notizie del mondo che si propagano (G4, docs/NEWS_SYSTEM.md; js/news.js, js/mondo/notizie.js) ────────────────
// I fatti del mondo che si muove arrivano in News dal ponte della cronaca (funzioni a parte). Qui solo il loro viaggio
// verso il cavaliere: il calcolo degli arrivi per fatto (al bisogno, uno al secondo in anticipo), l'ascolto entrando
// in borghi e villaggi, i fatti visti di persona, i nomi delle casate sentiti (Conoscenza), la sezione «Notizie» del
// diario, passanti e osti che raccontano. Niente lavoro per fotogramma: tutto dal controllo di ogni secondo.
const NOTIZIE_GIOCO = { fogliPerIngresso: 2, sulPostoOgni: 150 };   // [DA BILANCIARE] fogli negli avvisi a ogni ingresso; m fra due controlli sul posto
let _luogoNotizie = null;                  // id del luogo abitato in cui il cavaliere è entrato per ultimo (luogoQui)
const _ultimoSulPosto = { x: NaN, z: NaN };
const passoDiGioco = () => Calendar.passiTotali + Calendar.frazione;
/** Nome di una casata, di un'unione, di un comune o di un ordine, per i testi delle notizie. */
function nomeDiFazione(id) {
  if (!casate || id == null) return null;
  return casate.perId.get(id)?.nome ?? casate.unione(id)?.nome ?? casate.altra(id)?.nome ?? null;
}
function nomeDiLuogoNotizie(id) {
  const n = /^([ls])(\d+)$/.exec(String(id));
  if (!n || !carta) return null;
  const l = n[1] === 'l' ? carta.luoghi?.find((q) => q.id === +n[2]) : carta.siti?.find((q) => q.id === +n[2]);
  return nomeCompleto(l);
}
/** Le rocche della casata protagonista e delle sue alleate: lì volano i suoi corvi. */
function roccheAmiche(id) {
  const c = casate?.perId.get(id);
  if (!c) return [];
  return [c, ...casate.alleati(id).map((a) => casate.perId.get(a)).filter(Boolean)].flatMap((q) => q.rocche);
}
/** Dopo la Carta e le casate: News sa come calcolare gli arrivi e come chiamare casate e luoghi. */
function collegaNotizie() {
  if (typeof News === 'undefined' || !News.collega) return;
  if (!carta || !casate) { News.collega(null); return; }
  _luogoNotizie = null;
  News.collega({
    arrivi: (f) => arriviNotizia(carta, f.x, f.z, { amiche: roccheAmiche(f.casate[0]) }),
    nomeCasata: nomeDiFazione,
    casate: () => casate.casate.map((c) => c.id),
    nomeLuogo: nomeDiLuogoNotizie,
    voce: NOTIZIE.voce,
  });
}
/** I nomi di casate (unioni, comuni, ordini) che compaiono in un testo sentito: ora il cavaliere ne ha notizia. */
function conosciNomiSentiti(testo) {
  if (!politicaAttiva() || !testo) return;
  const tutte = [...casate.casate, ...(casate.unioni ?? []), ...(casate.citta ?? []), ...(casate.ordini ?? [])];
  for (const c of tutte) if (c.nome && testo.includes(c.nome)) Conoscenza.conosci(c.id);
}
/** Una notizia appena saputa: nomi conosciuti, riga nella cronaca e (le prime) un foglio negli avvisi. */
function riceviNotizia(n, fonte, foglio) {
  conosciNomiSentiti(n.testo);
  Guida.dopoNotizia(n.fatto?.tipo);
  if (n.certezza === 'certa') sappiFatto(n.fatto);   // G4: un borgo passato di mano, saputo per certo: ora sai di chi è
  libroNotizia(n);                                    // G6: il Libro delle Cronache
  annotaCronaca(`${fonte.charAt(0).toUpperCase() + fonte.slice(1)}: ${n.testo}`);
  if (foglio) annotaNotizia({ tipo: n.certezza === 'certa' ? 'notizia' : 'voce', tag: 'udito.' + n.fatto.id, chi: 'Notizie',
    fonte, testo: n.testo });
}
/** Entrando in un borgo, un villaggio o un monastero: il cavaliere sente quel che vi si sa. */
function ascoltaNotizie(luogo) {
  if (!luogo || !News.fatti?.length) return;
  const nuove = News.ascolta(luogo.id, passoDiGioco());
  if (!nuove.length) return;
  const dove = nomeDiLuogoNotizie(luogo.id);
  nuove.forEach((n, i) => riceviNotizia(n, dove ? `a ${dove}` : 'in paese', i < NOTIZIE_GIOCO.fogliPerIngresso));
  salvaOra();
}
/** Ogni secondo reale (aggiornaAvvisi): un fatto in anticipo, l'ingresso nei luoghi, i fatti visti di persona. */
function controllaNotizie() {
  if (!inStoria() || typeof News === 'undefined' || !News._collegamento || !nelMondo() || !News.fatti?.length) return;
  const passo = passoDiGioco();
  News.preparaArrivi(passo, 1);
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  const qui = luogoQui(x, z);
  if ((qui?.id ?? null) !== _luogoNotizie) { _luogoNotizie = qui?.id ?? null; ascoltaNotizie(qui); }
  if (Math.hypot(x - _ultimoSulPosto.x, z - _ultimoSulPosto.z) < NOTIZIE_GIOCO.sulPostoOgni) return;
  _ultimoSulPosto.x = x; _ultimoSulPosto.z = z;
  const viste = News.sulPosto(x, z, passo);
  for (const n of viste) riceviNotizia(n, 'visto con i tuoi occhi', true);
  if (viste.length) salvaOra();
}
/** Il luogo abitato più vicino a (x, z), come id delle notizie: lì si sa quel che racconta chi ne viene. */
function luogoNotizieVicino(x, z) {
  let best = null, bd = Infinity;
  for (const l of carta?.luoghi ?? []) { const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = 'l' + l.id; } }
  for (const s of carta?.siti ?? []) {
    if (s.tipo !== 'villaggio') continue;
    const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = 's' + s.id; }
  }
  return best;
}
/** Un passante o un oste racconta la notizia più recente che si sa dalle sue parti. → il testo, o null. */
function raccontaNotizia(x, z, chi) {
  if (!inStoria() || typeof News === 'undefined' || !News._collegamento || !News.fatti?.length) return null;
  const n = News.racconta(luogoNotizieVicino(x, z), passoDiGioco());
  if (!n) return null;
  riceviNotizia(n, chi, true);
  return n.testo;
}
/** G4, per gli incarichi legati ai fatti del mondo: che cosa si sa nel luogo `id` adesso ([{ fatto, certezza }]). */
function notizieDelLuogo(id) {
  if (!inStoria() || typeof News === 'undefined' || !News._collegamento || !News.fatti?.length || !id) return [];
  return News.notizieA(id, passoDiGioco());
}
/** G4, per gli incarichi della guerra: la guerra di oggi della casata `id` → { id, contro (il primo nemico) } o null. */
function guerraDiCasata(id) {
  const w = casate?.inGuerra ? casate.inGuerra(id)[0] ?? null : null;
  return w ? { id: w.id, contro: (w.a.includes(id) ? w.b : w.a)[0] } : null;
}
/** Quando: «oggi», «ieri», «N giorni fa». */
function quantoFa(passo) {
  const g = Math.floor(passoDiGioco() / CALENDAR.PASSI_PER_GIORNO) - Math.floor(passo / CALENDAR.PASSI_PER_GIORNO);
  return g <= 0 ? 'oggi' : g === 1 ? 'ieri' : `${g} giorni fa`;
}
/** Sezione «Notizie» del diario: ciò che il cavaliere sa dei fatti del mondo, certi e voci, con quando e dove. */
function diarioNotizie() {
  const tutte = typeof News !== 'undefined' && News.notizieDelCavaliere ? News.notizieDelCavaliere().slice(0, 24) : [];
  const righe = tutte.map((n) => {
    const dove = n.fatto.nomeLuogo ?? (n.fatto.luogo ? nomeDiLuogoNotizie(n.fatto.luogo) : null);
    const segno = n.certezza === 'certa' ? (n.corretta ? 'certa (la voce era un\'altra)' : 'certa') : 'voce';
    return { quando: `${quantoFa(n.fatto.passo)}${dove ? ' · ' + dove : ''} · ${segno}`, testo: n.testo };
  });
  const clima = luogoQui(scenaAttuale?.cx + (knight?.stato.x ?? 0), scenaAttuale?.cz + (knight?.stato.z ?? 0));
  const vaghe = typeof News !== 'undefined' && News.climaA ? News.climaA(clima?.id ?? null, passoDiGioco()) : [];
  return { sottotitolo: 'fatti del mondo: certi e voci, dal più recente',
    blocchi: [{ cronaca: righe, vuota: 'Nessuna notizia: le notizie si sentono nei borghi, nei villaggi e per strada.' },
      ...(vaghe.length ? [{ testo: vaghe.join(' ') }] : [])] };
}

// ─── Avvisi a sinistra, pagina di libro (js/3d/avvisi.js) ────────────────
// Notizie, voci e bandi: i fogli delle notizie (News con `doc`). Consigli: vegliaConsigli dallo stato del garzone,
// ricalcolati solo quando cambia qualcosa che conta (controllo ogni secondo reale). Usanze: js/data/guida.js.
let avvisi = null;
const fogliNotizie = () => (typeof News === 'undefined' ? [] : News.ultime(400).filter((t) => t.doc).map((t) => { t.doc.id ??= t.id; return t.doc; }));
function preparaAvvisi() {
  avvisi ??= creaAvvisi({ notizie: fogliNotizie, usanze: () => Guida.lette(), usanzeLette: () => { Guida.segnaLette(); salvaOra(); },
    onApri: (s) => { if (!cronista) { if (s === 'usanze') diario.apri('usanze'); else scrittoio.apri(null, s); } } });
  Guida.onNuova = () => { avvisi?.aggiorna(); salvaOra(); };   // usanze del regno: la nota della prima volta
  _firmaConsigli = null;
  for (const d of fogliNotizie()) d.letto ??= true;          // fogli dei salvataggi di prima: già letti
  _luoghiVisti = null;
  if (typeof Conoscenza !== 'undefined' && Conoscenza.attiva) annunciaLuoghi(0, 0);   // quelli già noti non si annunciano
  aggiornaAvvisi(Infinity);
}
// Gli edifici del luogo di partenza (rocca e borgo): Map tipo → 'borgo' | 'rocca'. Si leggono quando la Scena li ha
// costruiti e si tengono (fuori dal blocco restano quelli visti): bando e consigli della Veglia nominano solo questi.
let _presentiPartenza = null;
/** Ci si arriva davanti, a piedi? (la porta di una stalla chiusa fra altri edifici non conta: non si nomina). */
function portaRaggiungibile(e) {
  const q = e.porta;
  if (!q || q.x === undefined) return false;
  if (q.cx !== undefined) {
    for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2; if (liberoPerCavaliere(q.cx + Math.cos(t) * (q.raggio + 0.8), q.cz + Math.sin(t) * (q.raggio + 0.8))) return true; }
    return false;
  }
  return [0.6, 1, 1.5].some((d) => liberoPerCavaliere(q.x + q.nx * d, q.z + q.nz * d));
}
function presentiPartenza() {
  const m = new Map();
  for (const r of [...rocche, ...villaggi]) {
    if (!r.luogo?.partenza) continue;
    for (const e of r.edifici ?? []) if (!m.has(e.tipo) && portaRaggiungibile(e)) m.set(e.tipo, r.tipo === 'borgo' ? 'borgo' : 'rocca');
  }
  if (m.size) _presentiPartenza = m;
  return _presentiPartenza;
}
let _firmaConsigli = null, _tAvvisi = 0;
const DIREZIONI = ['a nord', 'a nord-est', 'a est', 'a sud-est', 'a sud', 'a sud-ovest', 'a ovest', 'a nord-ovest'];
/** Ogni secondo reale: consigli se lo stato è cambiato; in Veglia, il mercato del giorno nella striscia «dal mondo». */
function aggiornaAvvisi(dt) {
  if (!avvisi || (_tAvvisi += dt) < 1) return;
  _tAvvisi = 0;
  assicuraVoci();                                // varietà: il pescaggio col seme di questa partita (prima di bandi e consigli)
  knight?.abito(abitoPerRango(rangoDaVedere()));   // l'abito cambia solo quando cambia il livello
  aggiornaLivrea();                              // colori e stemma: solo quando cambiano signore, insegne o Onore
  iniziaPolitica();                              // G3: ciò che il garzone sa di chi comanda dove (una volta)
  controllaServizio();                           // G3 passo 3: prova, paga del signore
  seguito3d.controlla();                         // G5: paghe del seguito, custodi dei covi, stalle degli osti
  controllaArchi();                              // G6: gesta, titolo, capitoli dell'arco (js/archi.js)
  libroControlla();                              // G6: il Libro delle Cronache (js/libro.js)
  controllaBorghiNemici();                       // G3 passo 3: porte chiuse ai colori nemici, riconoscimento
  controllaIncarichi();
  avvisi.incarichi(riassuntoIncarichi());          // il segnalibro «Incarichi» (ridisegna solo se cambia qualcosa)
  controllaNotizie();                            // G4: notizie che arrivano nei luoghi e fatti visti di persona
  controllaNemici();                             // lotto 6: incontri in terra nemica
  avvisaGuerra();                                // G4: terre in guerra (una volta per guerra e per casata)
  stimeNelTempo();                               // G4: le stime tornano piano verso 0
  controllaFame();
  controllaUsanze();                             // usanze del regno: luoghi nuovi da cavaliere, la prima notte fuori
  if (inStoria() && Calendar.inVeglia && typeof vegliaMancaInvestitura === 'function' && !vegliaMancaInvestitura(Knight).length
    && !News.sa('veglia.pronto')) {
    const dove = typeof vegliaDove === 'function' ? vegliaDove(presentiPartenza(), vegliaPresente(presentiPartenza(), ['cappella', 'chiesa'])) : 'alla cappella';
    annotaNotizia({ tipo: 'bando', tag: 'veglia.pronto', chi: 'Il cappellano', titolo: 'Sei pronto', sottotitolo: 'dalla cappella',
      testo: Voci.fissaComposta(VOCI.pronto, { ...valoriVoci(), dove }, 'pronto') });
  }
  // Il bando d'inizio della Veglia, appena si sa che cosa c'è nel luogo di partenza (vegliaBando, events_veglia.js).
  const presenti = inStoria() && Calendar.inVeglia ? presentiPartenza() : null;
  if (presenti && !News.sa('veglia.bando.inizio') && typeof vegliaBando === 'function') {
    annotaNotizia({ tipo: 'bando', tag: 'veglia.bando.inizio', chi: 'Bando alla porta', titolo: 'Bando',
      sottotitolo: 'del castellano', testo: vegliaBando(presenti, { borgo: partenzaLuogo()?.nome }).testo });
  }
  const oggi = giornoDiGioco(), ora = Calendar.indiceNelGiorno();
  const pasto = Knight.zaino.some((n) => Items.catalog[n]?.pasto);
  const firma = [ora, oggi, Knight.oro, Knight.rango, Knight.addestramento, Knight.primaSangue, Knight.forza.cur < 25,
    Knight.salute.cur < Knight.salute.max * 0.3, Knight.ultimoPasto >= oggi, pasto, inStoria(), consigliIncarichi().map((c) => c.testo),
    Knight.digiunoGiorni, Knight.contado.length, presenti ? [...presenti.keys()] : 0, consiglioNotte()?.testo ?? ''].join();
  if (firma !== _firmaConsigli) {
    _firmaConsigli = firma;
    const fame = inStoria() ? Knight.statoFame() : null;
    const intorno = valoriVoci();
    avvisi.consigli([...(fame ? [{ peso: 95, chi: 'Il tuo stomaco', testo: Voci.fissaComposta(VOCI.fame[fame === 'stremato' ? 'stremato'
      : fame === 'affamato' ? 'affamato' : 'digiuno'], intorno, 'fame', fame, oggi) }] : []), ...consigliIncarichi(), ...[consiglioNotte()].filter(Boolean), ...(inStoria() && typeof vegliaConsigli === 'function'
      ? vegliaConsigli({ knight: Knight, ora, mangiato: Knight.ultimoPasto >= oggi, pastoNelloZaino: pasto, presenti, giorno: oggi, signore: intorno.signore,
        lavoro: Calendar.inVeglia ? lavoroNelContado() : [] }) : [])]);
  }
  if (inStoria() && ora <= 3) avvisaPrezzi();
}
/**
 * I prezzi del mercato del borgo in cui si è (segnalazione dell'utente, 12/12/2026: «ogni mattina lo stesso avviso dei
 * prezzi»): un avviso solo quando qualcosa cambia (fiera, carestia, guerra, stima), dicendo che cosa; i prezzi di base si
 * leggono al mercato. La prima volta nel borgo si segna in silenzio da dove si parte (un token senza foglio). L'ultimo
 * stato di ogni borgo si ritrova fra i token delle notizie (tag «prezzi.<luogo>.<firma>»): niente stato in più.
 */
function avvisaPrezzi() {
  if (!knight || !nelMondo() || !_haMercato()) return;
  const info = luogoQui(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z);
  if (!info || info.tipo !== 'borgo') return;
  const fz = fazioneDelLuogo(info), gr = fz ? gradoDi(Knight.repDi(fz.id)) : null;
  if (gr && gr.prezzi == null) return;                     // qui non ti vendono niente: niente listino
  const f = fattoriMercato(info), fp = gr?.prezzi ?? 1;
  const prezzo = (n) => { const it = Items.catalog[n]; return it ? Math.max(1, Math.round(it.prezzo * fp * (f[it.slot] ?? 1))) : null; };
  const motivi = [giornoDiFiera(info) && 'fiera', carestiaVicina(info) && 'carestia', guerraDelLuogo(info) && 'guerra'].filter(Boolean);
  const v = { borgo: (carta.luoghi ?? []).find((l) => 'l' + l.id === info.id)?.nome, pane: prezzo('Pane e formaggio'), bende: prezzo('Bende di lino') };
  const firma = [...motivi, v.pane, v.bende].join('-');
  const radice = `prezzi.${info.id}.`;
  const ultimo = [...News.tokens].reverse().find((t) => t.tag?.startsWith(radice) && News.noteAlCavaliere.has(t.id));
  const prima = ultimo ? ultimo.tag.slice(radice.length).split('-').filter((x) => /^[a-z]/.test(x)) : null;
  if (ultimo?.tag === radice + firma) return;
  let testo;
  if (!prima) { News.emit({ tipo: 'evento', tag: radice + firma, testo: '' }, true); return; }   // si parte da qui, in silenzio
  {
    const parti = [...motivi.filter((m) => !prima.includes(m)).map((m) => VOCI.prezzi[m]),
      ...prima.filter((m) => !motivi.includes(m)).map((m) => VOCI.prezzi[m + 'Finita'])].filter(Boolean);
    testo = parti.length ? parti.map((l) => Voci.fissaComposta(l, v, 'prezzi', info.id, giornoDiGioco())).join(' ')
      : Voci.fissaComposta(VOCI.prezzi.cambiati, v, 'prezzi', info.id, giornoDiGioco());
  }
  annotaNotizia({ tipo: 'notizia', tag: radice + firma, chi: 'Dal mercato', fonte: 'il banditore del mercato', testo });
}
/**
 * Veglia, «farsi conoscere nel contado»: i due siti più vicini al borgo di partenza dove si lavora davvero (una porta di
 * lavoro nella loro pianta: vegliaLavoriVicini, events_veglia.js), col nome e la strada. Rifatto quando cambia il contado.
 */
let _lavoroContado = null;
function lavoroNelContado() {
  const p = partenzaLuogo();
  if (!carta || !p || typeof vegliaLavoriVicini !== 'function') return [];
  const k = Knight.contado.join();
  if (_lavoroContado?.k === k && _lavoroContado.carta === carta) return _lavoroContado.v;
  // Prima entro 2 ore di cammino (Incarichi.PRIMI.entro); se lì non ce ne sono due, anche più lontano (la strada è detta).
  const va = (s) => raggiungibile(p, s), vicini = vegliaLavoriVicini(carta.siti, p, Knight.contado, va, 2, Incarichi.PRIMI?.entro ?? 8000);
  const v = (vicini.length >= 2 ? vicini : vegliaLavoriVicini(carta.siti, p, Knight.contado, va, 2, 20000))
    .map((l) => ({ ...l, nome: nomeCompleto(l.sito) ?? null,
      dove: `${DIREZIONI[Math.round(((Math.atan2(l.x - p.x, -(l.z - p.z)) / (Math.PI * 2)) * 8 + 8)) % 8]} del borgo, ${cammino(l.d)}` }));
  _lavoroContado = { k, carta, v };
  return v;
}
/** Usanze del regno (js/data/guida.js): il primo borgo, città, villaggio e monastero da cavaliere; la prima sera fuori. */
function controllaUsanze() {
  if (!Guida.attiva || Calendar.inVeglia || !nelMondo() || cronista) return;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z, r = Combat.INCONTRI.borgo;
  const l = (carta.luoghi ?? []).find((q) => Math.hypot(q.x - x, q.z - z) < r);
  const s = l ? null : (carta.siti ?? []).find((q) => USANZE_SITI[q.tipo] && Math.hypot(q.x - x, q.z - z) < r * 0.6);
  if (l) Guida.spiegaUnaVolta(l.tipo === 'monastero' ? 'luogo.monastero' : l.classe === 'citta' ? 'luogo.citta' : 'luogo.borgo');
  else if (s) Guida.spiegaUnaVolta(USANZE_SITI[s.tipo]);
  else if (seraONotte()) Guida.spiegaUnaVolta('notte');
}
const USANZE_SITI = { villaggio: 'luogo.villaggio', monastero: 'luogo.monastero', eremo: 'luogo.monastero' };
/** Luoghi appena intravisti (nebbia della conoscenza): un fatto nella striscia «dal mondo». */
const NOMI_SITI = { villaggio: 'un villaggio', monastero: 'un monastero', eremo: 'un eremo', mulino: 'un mulino', ospizio: 'un ospizio di valico',
  rovina: 'delle rovine', citta: 'una città' };
let _luoghiVisti = null;
function annunciaLuoghi(x, z) {
  if (!carta || !avvisi) return;
  const tutti = [...(carta.luoghi ?? []).map((l) => ({ l, nome: `una rocca (${CLASSI_ROCCA[l.classe]?.[0] ?? 'rocca'})` })),
    ...(carta.siti ?? []).filter((s) => NOMI_SITI[s.tipo]).map((s) => ({ l: s, nome: NOMI_SITI[s.tipo] }))];
  const noto = (l) => Conoscenza.livello(l.x, l.z) >= 1;
  if (!_luoghiVisti) { _luoghiVisti = new Set(tutti.filter((t) => noto(t.l)).map((t) => t.l)); return; }
  for (const { l, nome } of tutti) {
    if (_luoghiVisti.has(l) || Math.abs(l.x - x) > CONOSCENZA.intravisto || Math.abs(l.z - z) > CONOSCENZA.intravisto || !noto(l)) continue;
    _luoghiVisti.add(l);
    const dir = DIREZIONI[Math.round(((Math.atan2(l.x - x, -(l.z - z)) / (Math.PI * 2)) * 8 + 8)) % 8];
    annotaCronaca(`Più avanti, ${dir}, si scorge ${nome}.`);   // un fatto del cavaliere: nel diario, non fra le notizie (13/12/2026)
  }
}
/** I luoghi (rocche) di una casata come luoghi degli incarichi: [{ id: 'l<n>', x, z }]. */
function luoghiDiCasata(id) {
  const ids = casate?.perId.get(id)?.rocche ?? [];
  return ids.map((n) => (carta?.luoghi ?? []).find((q) => q.id === n)).filter(Boolean).map((l) => ({ id: 'l' + l.id, x: l.x, z: l.z }));
}
/** La sede di una casata come luogo degli incarichi ({ id: 'l<n>', x, z }), o null. */
function sedeDiCasata(id) {
  const sede = casate?.perId.get(id)?.sede;
  const l = sede != null ? (carta?.luoghi ?? []).find((q) => q.id === sede) : null;
  return l ? { id: 'l' + l.id, x: l.x, z: l.z } : null;
}
const contestoEventi = () => ({ casata: nomeCasata(), luogo: luogoAperto, edificio: edificioAperto, dormi: dormiNelBorgo, stimaSonno: testoSonno, notizia: annotaNotizia, mangia: mangiaSulPosto,
  valoriVoci: () => valoriVoci(),                       // voci di taverna con i luoghi veri (js/data/voci.js)
  trovaSito, storia: inStoria(), casataPartenza: casataPartenza(), casataDi, rivaleDi, rivaliDi: (id) => casate?.rivali(id) ?? [],
  nomeCasata: (id) => casate?.perId.get(id)?.nome ?? id, fazione: _fazioneEvento ?? contestoFazione(),
  contratti: (id) => (inStoria() ? gradoDi(Knight.repDi(id)).contratti : 5),
  aiutaInGuerra: (id, punti) => aiutaInGuerra(id, punti),
  attraversa: () => attraversaAcqua(),   // effetto 'attraversa': sulla sponda opposta del fiume vicino   // G4: effetto 'guerra.aiuto' degli incarichi (Incarichi lo applica)
  alleatiDi: (id) => casate?.alleati(id) ?? [], sedeDi: sedeDiCasata, trovaApprodo,
  // Lotto 8: il corteo del signore (carri3d.js, carri.collegati / parti): i luoghi della casata e il loro nome.
  luoghiDi: luoghiDiCasata, nomeLuogo: nomeDiLuogoNotizie,
  corteoPossibile: (a, b) => !!(carri && typeof carri.collegati === 'function' && carri.collegati(a.id, b.id)),   // lotto 8: alleati (offerta.alleato) e approdi
  prezzoNotte: (q) => prezzoNotte(q, luogoAperto),          // riposo notturno (events_veglia.js)
  traditore: _traditoreEvento, guerraDi: guerraDiCasata,
  raccontaNotizia: (chi) => (luogoAperto ? raccontaNotizia(luogoAperto.x, luogoAperto.z, chi) : null),   // il lavatoio, la caserma
  notizie: notizieDelLuogo, saNotizia: (id) => { const f = News.sappi?.(id); if (f) conosciNomiSentiti(News.testoVero(f)); } });

// Scrittoio (J): i fogli delle notizie che il cavaliere ha ricevuto, dal più recente. Mentre è aperto il gioco è fermo.
const scrittoio = creaScrittoio({
  elenco: () => [...fogliNotizie(), ...(avvisi?.consigliAttuali() ?? []).map((k, i) => ({ id: 'consiglio' + i, tipo: 'consiglio', chi: k.chi,
    testo: k.testo, ...luogoDelConsiglio(k) }))],
  sezioni: SEZIONI, sezioneDi, nonLetti: (s) => !!avvisi?.nonLetti(s), onSezione: (s) => avvisi?.segnaLetti(s),
  onApri: () => { cronista = true; tasti.clear(); if (_invitoPorta) _invitoPorta.hidden = true; },
  onChiudi: () => { cronista = null; tasti.clear(); },
  // Clic sul luogo di un foglio: lo scrittoio si chiude e la Carta si apre centrata lì (con un cerchio sul punto).
  onPunto: (punto) => { scrittoio.chiudi(); if (cartaVista.aperta) cartaVista.chiudi(); cartaVista.apri(punto); },
});
/** I consigli si rifanno a ogni apertura: il luogo e l'ora sono quelli della prima volta che quel consiglio si è visto. */
const _consigliVisti = new Map();
function luogoDelConsiglio(k) {
  let v = _consigliVisti.get(k.testo);
  if (!v) {
    const punto = puntoDelCavaliere(), dove = punto ? doveSentita(punto.x, punto.z) : null;
    const quando = `${Calendar.oraCanonica()} del ${Calendar.inVeglia ? `giorno ${Calendar.giornoVeglia}` : `Diario ${Calendar.diario}`}`;
    v = { punto, fonte: [k.chi, dove, `a ${quando}`].filter(Boolean).join(', ') };
    _consigliVisti.set(k.testo, v);
  }
  return v;
}

/** Id dell'evento della Veglia per la porta di un edificio del borgo di partenza (anche dopo la Veglia), o null. */
function idDellaPorta(e, luogo) {
  if (!luogo || typeof vegliaEventoPer !== 'function') return null;
  // Fuori dal borgo di partenza ogni porta ha il suo ruolo, senza i ripieghi del maestro d'armi della Veglia.
  if (!luogo.partenza) return (typeof VEGLIA_EDIFICI !== 'undefined' && VEGLIA_EDIFICI[e.tipo]) || null;
  const presenti = new Set();
  const stesso = (r) => (luogo.sito ? r.sito === luogo.sito : r.luogo && r.luogo.id === luogo.id);
  for (const r of [...rocche, ...villaggi]) if (stesso(r)) for (const ed of r.edifici ?? []) presenti.add(ed.tipo);
  return vegliaEventoPer(e.tipo, presenti);
}
/**
 * Evento della porta di un edificio, o null: nel borgo di partenza durante la Veglia quelli del garzone; ovunque e
 * sempre lavori a giornata e servizi (events_veglia.js, vegliaEventoDaMostrare). Va chiamato con luogoAperto già impostato.
 */
function eventoDellaPorta(e, luogo) {
  if (!luogo || typeof vegliaEventoDaMostrare !== 'function') return null;
  return vegliaEventoDaMostrare(idDellaPorta(e, luogo), e.tipo, Events._ctx(contestoEventi()));
}
const testoDi = (v, ctx) => (typeof v === 'function' ? v(ctx) : v);
/**
 * Le frasi del racconto di una scelta, lette dopo gli effetti (il tempo è già passato): racconto e reply possono essere
 * funzioni del contesto, e così le singole frasi (testi che dicono l'ora: le fasce di _alOra, events_veglia.js).
 */
function frasiDi(o, ctx) {
  const r = testoDi(o.racconto, ctx);
  if (r) return r.map((f) => testoDi(f, ctx));
  const rep = testoDi(o.reply, ctx);
  return rep ? rep.split(/(?<=[.!?…»])\s+/) : [testoDi(o.text, ctx)];
}

/**
 * Ristori gratuiti (Events.tipoRistoro, decisione dell'utente del 12/12/2026): una volta per ora canonica in tutto il
 * luogo, l'ospitalità una volta al giorno per casa. → { chiave, periodo, usato } o null.
 */
function limiteRistoro(o) {
  const periodo = Events.tipoRistoro(o);
  if (!periodo) return null;
  const qui = luogoAperto?.id ?? 'fuori';
  const chiave = periodo === 'giorno' ? `ospitalita|${qui}|${portaAperta ?? edificioAperto}` : `ristoro|${qui}`;
  return { chiave, periodo, usato: Events.ristoroUsato(chiave, periodo, adessoPassi()) };
}
/** La scelta di un evento alla porta, col limite dei ristori gratuiti. */
function opzioneDiPorta(ev, o, luogo, ctx) {
  const lim = limiteRistoro(o);
  return {
    testo: testoDi(o.text, ctx),
    etichetta: lim?.usato ? Events.ETICHETTE_RISTORO[lim.periodo] : typeof o.prereqLabel === 'function' ? o.prereqLabel(ctx) : o.prereqLabel,
    disponibile: (!o.prereq || !!o.prereq(ctx)) && !lim?.usato, tipo: o.tipo, effetti: o.effects,
    scegli: () => { if (lim) Events.segnaRistoro(lim.chiave, adessoPassi()); scegliOpzione(ev, o, luogo); },
  };
}
function mostraEvento(ev, luogo) {
  const ctx = Events._ctx(contestoEventi());
  const titolo = testoDi(ev.title, ctx);
  const opzioneEvento = (o) => opzioneDiPorta(ev, o, luogo, ctx);
  if (ev.aperto && !ev.aperto(ctx)) {
    // Anche a porta chiusa chi aspetta per un incarico c'è (la rissa in taverna dopo Vespri, per esempio), e il letto per
    // la notte si trova (opzioni con anchiChiuso: l'oste apre la porta di servizio a chi dorme).
    const notte = ev.options.filter((o) => o.anchiChiuso && (!o.mostra || o.mostra(ctx))).map(opzioneEvento);
    cartaCronista.mostra({ titolo, testo: ev.chiuso ?? 'Chiuso.', opzioni: [...opzioniIncarichi(ruoloAperto), ...notte, ESCI] });
    return;
  }
  cartaCronista.mostra({
    titolo,
    testo: testoDi(ev.text, ctx),
    nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro · Forza ${Math.ceil(Knight.forza.cur)}`,
    opzioni: [...opzioniIncarichi(ruoloAperto), ...opzioniCasata(edificioAperto, luogo), ...seguito3d.opzioniPorta(edificioAperto, luogo),
      ...opzioniStrada(edificioAperto, luogo), ...ev.options.filter((o) => !o.mostra || o.mostra(ctx)).map(opzioneEvento)],
  });
}

async function scegliOpzione(ev, o, luogo) {
  if (o.apre === 'investitura') { apriInvestitura(ev, luogo); return; }
  if (o.apre === 'mercato') {
    const tipo = ev.id === 'veglia.stalla' ? 'stalla' : ev.id === 'veglia.taverna' ? 'taverna' : edificioAperto;
    mostraMercato(tipo, () => mostraEvento(ev, luogo), [], luogo);
    return;
  }
  if (!o.effects?.length && !o.reply) { cartaCronista.chiudi(); return; }
  const prima = istantanea();
  // Un effetto combat apre il riquadro di combattimento e applica il ramo dell'esito al ritorno (G1 passo 4).
  const { righe, combattuto, finita } = await applicaConCombattimenti(o.effects);
  Events.markSeen(ev);
  salvaOra();
  if (finita) { _sonnoCasuale = null; return; }   // svenimento o morte hanno preso la scena
  // Racconto tra la scelta e l'esito: le frasi dell'opzione (o il suo esito spezzato in frasi), le ore, il registro.
  // Dopo uno scontro no: il riquadro ha già raccontato i Round.
  const ctx = Events._ctx(contestoEventi()), titolo = testoDi(ev.title, ctx);
  const frasi = frasiDi(o, ctx);
  if (!combattuto) {
    await raccontaAzione({ titolo, frasi, prima, dopo: istantanea(), edificio: edificioAperto, scelta: testoDi(o.text, ctx) });
    if (!cartaCronista.aperta) { _sonnoCasuale = null; return; }
  }
  // «Indietro» torna alla carta della porta (lavori e servizi restano anche dopo l'investitura).
  // Dopo una notte nel borgo può esserci un evento del risveglio (sonnoCasuale).
  const sonno = _sonnoCasuale; _sonnoCasuale = null;
  cartaCronista.mostra({ titolo, testo: testoDi(o.reply, ctx) ?? '', righe, opzioni: sonno
    ? [{ testo: 'Continua', scegli: () => mostraEventoCasuale(sonno, () => mostraEvento(ev, luogo)) }]
    : [{ testo: 'Indietro', scegli: () => mostraEvento(ev, luogo) }, ESCI] });
}

// ─── Eventi casuali alle porte e al risveglio (dopo l'investitura, solo Storia) ──────────────────────────────────────
// Catalogo in js/data/events_loc.js (kind 'porta' e 'sonno'). Alla porta: un tiro per luogo, porta e giorno (riaprendo
// la stessa porta lo stesso giorno non si ritira); l'evento viene prima della carta della porta. Nel sonno: un tiro per
// notte in taverna o nel fienile, l'evento al risveglio.
const EVENTI_CASUALI = { porta: 0.2, sonno: 0.15 };
const _porteTirate = new Set();
const casualiAttivi = () => inStoria() && !Calendar.inVeglia && typeof Events !== 'undefined';
function eventoCasualeAllaPorta(ruolo, luogo) {
  if (!casualiAttivi() || !ruolo || !luogo) return null;
  const k = `${luogo.id}|${ruolo}|${giornoDiGioco()}`;
  if (_porteTirate.has(k)) return null;
  _porteTirate.add(k);
  if (Math.random() >= EVENTI_CASUALI.porta) return null;
  // Secondo giro: where.siti (mulino, ovile: luogoInfo.sito); la stima della casata la guarda la condition dell'evento.
  const ev = Events._pick((x) => x.kind === 'porta' && x.where.porte.includes(ruolo)
    && (!x.where.luoghi || x.where.luoghi.includes(luogo.tipo)) && (!x.where.siti || x.where.siti.includes(luogo.sito)), contestoEventi());
  if (ev?.where?.stima && typeof Guida !== 'undefined') Guida.spiegaUnaVolta('stima.genti');   // la gente ricorda la stima
  if (ev?.guida && typeof Guida !== 'undefined') Guida.spiegaUnaVolta(ev.guida);   // un'usanza nuova (caccia, riscatto)
  return ev;
}
let _sonnoCasuale = null;
function tiraSonnoCasuale(dove) {
  _sonnoCasuale = null;
  if (!casualiAttivi() || Math.random() >= EVENTI_CASUALI.sonno) return;
  const d = /taverna/.test(dove) ? 'taverna' : /fienile|stalla/.test(dove) ? 'fienile' : null;
  if (d) _sonnoCasuale = Events._pick((x) => x.kind === 'sonno' && x.where.dove.includes(d), contestoEventi());
}
/** Un evento casuale nella Carta del cronista; `dopo` alla fine (la carta della porta, di solito). */
function mostraEventoCasuale(ev, dopo) {
  const ctx = Events._ctx(contestoEventi());
  const titolo = testoDi(ev.title, ctx);
  Events.markSeen(ev);
  cartaCronista.mostra({
    titolo, testo: testoDi(ev.text, ctx),
    nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro · Forza ${Math.ceil(Knight.forza.cur)}`,
    opzioni: ev.options.filter((o) => !o.mostra || o.mostra(ctx)).map((o) => ({
      testo: testoDi(o.text, ctx), etichetta: typeof o.prereqLabel === 'function' ? o.prereqLabel(ctx) : o.prereqLabel,
      disponibile: !o.prereq || !!o.prereq(ctx), tipo: o.tipo, effetti: o.effects,
      scegli: () => scegliEventoCasuale(ev, o, titolo, dopo),
    })),
  });
}
async function scegliEventoCasuale(ev, o, titolo, dopo) {
  _sceltaViaggio++;                                      // sulla Carta: il cammino aspetta la fine della scelta
  try { await _scegliEventoCasuale(ev, o, titolo, dopo); } finally { _sceltaViaggio--; setTimeout(controllaChiusuraViaggio, 0); }
}
async function _scegliEventoCasuale(ev, o, titolo, dopo) {
  const prima = istantanea();
  const { righe, combattuto, finita } = await applicaConCombattimenti(o.effects ?? []);
  salvaOra();
  if (finita) return;
  const ctx = Events._ctx(contestoEventi());
  const frasi = frasiDi(o, ctx);
  if (!combattuto) {
    await raccontaAzione({ titolo, frasi, prima, dopo: istantanea(), scelta: testoDi(o.text, ctx) });
    if (!cartaCronista.aperta) return;
  }
  cartaCronista.mostra({ titolo, testo: testoDi(o.reply, ctx) ?? '', righe, opzioni: [{ testo: 'Continua', scegli: dopo }] });
}

// ─── Incontri in terra nemica (lotto 6; contesto di G3 passo 3: ctx.fazione, rischioTerra) ────────────────────────────
// Eventi kind 'nemica' (js/data/events_loc.js) dove il cavaliere è in territorio di una rivale del signore: per strada
// nella Scena (un tiro ogni EVENTI_NEMICI.tratto m fuori dai luoghi) e a ogni Passo sulla Carta (passoDiViaggio).
// Probabilità per km × moltiplicatoreOstili (1,5 senza insegne, 3 con); il riconoscimento sceglie fra gli eventi.
const EVENTI_NEMICI = { perKm: 0.012, tratto: 500 };
let _fazioneEvento = null, _nemiciUltimo = null, _nemiciMetri = 0;
function eventoNemico(f) {
  if (!casualiAttivi() || !f?.terraNemica) return null;
  const ric = Math.random() < f.riconoscimento;
  _fazioneEvento = f;
  const ev = Events._pick((x) => x.kind === 'nemica' && (x.where?.riconosciuto == null || x.where.riconosciuto === ric)
    && (x.where?.insegne == null || x.where.insegne === f.insegne), contestoEventi());
  _fazioneEvento = null;
  return ev;
}
/** L'evento, con la fazione del punto in cui succede (anche sulla Carta, lontano dalla Scena). */
function mostraEventoNemico(ev, f, dopo, x = null, z = null) {
  _fazioneEvento = f;
  if (x != null && politicaAttiva()) sappiDiQui(x, z, POLITICA.assalto);   // un assalto dice di chi sono le terre
  mostraEventoCasuale(ev, () => { _fazioneEvento = null; dopo(); });
}
// G5: il compagno che ha tradito e torna nemico (Seguito.traditoreNemico): lo si incontra camminando fuori dai luoghi,
// ovunque, una volta sola (gli eventi 'traditore' in events_loc.js chiudono l'incontro con Seguito.traditoreAffrontato).
const INCONTRO_TRADITORE = { perTratto: 0.04 };   // [DA BILANCIARE] per tratto di EVENTI_NEMICI.tratto m: ~1 ogni 12 km
let _traditoreEvento = null;
function incontraTraditore() {
  if (!inStoria() || typeof Seguito === 'undefined' || !Seguito.traditoreNemico) return false;
  const t = Seguito.traditoreNemico(giornoDiGioco());
  if (!t || Math.random() >= INCONTRO_TRADITORE.perTratto) return false;
  _traditoreEvento = t;
  const ev = Events._pick((x) => x.kind === 'traditore', contestoEventi());
  if (!ev) { _traditoreEvento = null; return false; }
  mostraEventoCasuale(ev, () => { _traditoreEvento = null; cartaCronista.chiudi(); salvaOra(); });
  return true;
}
/** Ogni secondo: il cammino a piedi o in sella fuori dai luoghi, in terra nemica. */
function controllaNemici() {
  if (!nelMondo() || !casualiAttivi() || cartaCronista.aperta || riquadroCombattimento.aperto || inPausa || morteAperta) { _nemiciUltimo = null; return; }
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  const u = _nemiciUltimo; _nemiciUltimo = { x, z };
  if (!u || vicinoAiLuoghi(x, z)) return;
  const d = Math.hypot(x - u.x, z - u.z);
  if (d > 200) return;                                   // un salto (teletrasporto, cambio di Scena): non è cammino
  if ((_nemiciMetri += d) < EVENTI_NEMICI.tratto) return;
  _nemiciMetri = 0;
  if (incontraTraditore()) return;
  const f = contestoFazione();
  if (!f?.terraNemica || Math.random() >= EVENTI_NEMICI.perKm * EVENTI_NEMICI.tratto / 1000 * f.moltiplicatoreOstili) return;
  const ev = eventoNemico(f);
  if (ev) mostraEventoNemico(ev, f, () => cartaCronista.chiudi(), x, z);
}

// ─── Investitura (G1 passo 6, docs/EARLY_GAME.md §7): tre riquadri nella Carta del cronista ─────────────────────────
// «L'investitura» (costo, che cosa cambia, la morte vera), «Il giuramento» (le due vie, docs/FACTIONS.md §3: si esce solo
// scegliendo), «Cavaliere Errante» (riepilogo). La cerimonia è all'alba: la notte passa, poi il calendario ufficiale
// comincia da Passo 1 (Prima). Gli effetti sono in vegliaInvestitura (js/data/events_veglia.js).
function apriInvestitura(ev, luogo) {
  const casata = nomeCasata();
  cartaCronista.mostra({
    segno: 'prete',
    titolo: 'L\'investitura',
    testo: `Il cappellano ti squadra a lungo, poi annuisce. «Il signore della ${casata} ti armerà cavaliere all'alba. Stanotte la passerai qui, davanti all'altare.»`,
    righe: [
      `Costo: ${VEGLIA_SOGLIA_INVESTITURA} oro.`,
      'La cerimonia è all\'alba di domani: la notte la passi in cappella.',
      'La Veglia finisce per sempre e comincia il calendario dei cronisti.',
      'Diventi Cavaliere Errante. Finiscono le lezioni del maestro; lavori a giornata, botteghe e taverne restano.',
      'ATTENZIONE: da cavaliere la morte è vera. A Salute 0 la partita Storia finisce e il suo salvataggio si cancella.',
      'Se vuoi una copia: F8 porta al menu, dove puoi scaricare la partita in un file.',
    ],
    opzioni: [
      { testo: 'Farti armare cavaliere', scegli: () => {
        const passi = Calendar.avanzaFinoA(0);         // la notte in cappella, fino a Prima
        if (typeof Events !== 'undefined') Events.tickDeadlines();
        const p = controllaGiornata();
        mostraGiuramento(passi, p.testi);
      } },
      { testo: 'Non ancora', scegli: () => mostraEvento(ev, luogo) },
    ],
  });
}
/** Lo stemma del cavaliere di ventura: tre proposte diverse da quelle delle casate; la scelta resta per sempre. */
function scegliStemma(poi) {
  const usati = new Set((casate?.casate ?? []).map((c) => c.blasone.chiave));
  const proposte = stemmiDiVentura(`${carta?.seme ?? 0}:${Knight.nome}`, usati);
  cartaCronista.mostra({
    titolo: 'I tuoi colori',
    testo: 'Chi non porta i colori di un signore porta i propri. L\'araldo del castello ti mostra tre scudi dipinti: quello che sceglierai sarà sulla tua sopravveste, sul tuo scudo e sulla gualdrappa del cavallo.',
    nota: 'Lo stemma non si cambia: la gente impara a riconoscerlo.',
    obbligata: true,
    opzioni: proposte.map((b) => ({ testo: blasonaturaDi(b)[0].toUpperCase() + blasonaturaDi(b).slice(1), stemma: blasoneSVG(b, 34),
      scegli: () => { Knight.stemma = { ...b }; poi(); } })),
  });
}
function mostraGiuramento(passi, testi) {
  const casata = nomeCasata();
  // Di ventura: prima lo stemma proprio, fra tre proposte (G3 passo 2, deciso dall'utente il 30/11/2026).
  const sceglie = (via) => () => (via === 'ventura' && !Knight.stemma ? scegliStemma(() => giura(via)) : giura(via));
  const giura = (via) => {
    vegliaInvestitura(Events._ctx(contestoEventi()), via);
    conosciAlGiuramento(casataDiPartenza()?.id);   // cavaliere: ora sai chi sono gli amici della tua casata (12/12/2026)
    // Al signore che ti ha cresciuto non serve la prova (G3 passo 3).
    if (Knight.via === 'giurata') { const oggi = giornoDiGioco(); Knight.servizio = { dal: oggi, prova: oggi, paga: oggi }; }
    aggiornaLivrea();
    const comeServe = via === 'giurata' ? `al servizio della ${casata}` : 'di ventura';
    annotaCronaca(`Investitura all'alba: Cavaliere Errante, ${comeServe}.`);
    Guida.spiegaUnaVolta('cavaliere'); Guida.spiegaUnaVolta('via.' + Knight.via);
    salvaOra();
    cartaCronista.mostra({
      titolo: 'Cavaliere Errante',
      testo: `${Knight.nome}, Cavaliere Errante, ${comeServe}. Il castello non è più la tua casa: il mondo lo è.`,
      righe: [
        `Oggi: ${Calendar.formatEsteso()} · ${Calendar.oraCanonica()}.`,
        'Gli incarichi si trovano alle porte dei borghi e dei villaggi: lontano sono più ricchi e più rischiosi.',
        'Dove servono braccia puoi ancora lavorare a giornata.',
        'Hai la spada, il giaco e il mantello: il resto lo comprerai o lo conquisterai.',
      ],
      opzioni: [{ testo: 'Partire', scegli: () => cartaCronista.chiudi() }],
    });
  };
  cartaCronista.mostra({
    segno: 'signore',
    titolo: 'Il giuramento',
    testo: `All'alba il signore della ${casata} entra con la spada nuda. La lama piatta ti tocca le spalle, una e poi l'altra. «Alzati, cavaliere. Ora scegli: servirai sotto i miei colori, o cercherai fortuna per conto tuo?»`,
    righe: [`La notte in cappella: ${Math.round(passi * 3)} ore.`, ...testi],
    tabelle: [
      { titolo: `Giurare fedeltà alla ${casata}`, righe: [
        { nome: 'Lavoro', info: 'incarichi della casata e dei suoi alleati' },
        { nome: 'Paga', info: 'modesta e regolare; un giorno, un feudo' },
        { nome: 'Castelli della casata', info: 'alloggio e cure gratis' },
        { nome: 'Obblighi', info: 'chiamata alle armi quando la casata è in guerra' },
        { nome: 'Nemici', info: 'i nemici della casata sono i tuoi' },
      ] },
      { titolo: 'Partire libero, cavaliere di ventura', righe: [
        { nome: 'Lavoro', info: 'contratti con chiunque, a termine' },
        { nome: 'Paga', info: 'più alta, ma solo a contratto' },
        { nome: 'Castelli', info: 'si paga; le corti ricevono solo chi ha un nome' },
        { nome: 'Obblighi', info: 'nessuno oltre il contratto in corso' },
        { nome: 'Nemici', info: 'quelli del committente, finché dura il contratto' },
      ] },
    ],
    nota: 'La via si potrà cambiare più avanti, al palazzo di un signore, ma mai senza conseguenze.',
    obbligata: true,
    opzioni: [
      { testo: `Giurare fedeltà alla ${casata}`, scegli: sceglie('giurata') },
      { testo: 'Partire libero', scegli: sceglie('ventura') },
    ],
  });
}

/**
 * Fame (Knight.statoFame): la Forza resta sotto il limite; a Salute 0 per fame, nella Veglia si sviene (risveglio nel
 * borgo, rifocillati), dopo l'investitura si muore. Ogni secondo reale, a carte chiuse.
 */
async function controllaFame() {
  if (!inStoria()) return;
  if (Knight.digiunoGiorni) Knight.rispettaFame();
  if (Knight.salute.cur > 0 || morteAperta || cronista) return;
  const fame = Knight.digiunoGiorni > 0;
  if (!Calendar.inVeglia) { mostraLaMorte({ causa: fame ? 'fame' : 'ferite' }); return; }
  Calendar.avanzaMinuti(360);
  Knight.digiunoGiorni = 0;
  Knight.ultimoPasto = giornoDiGioco();
  Knight.giornoControllato = Math.max(Knight.giornoControllato, giornoDiGioco());
  Knight.salute.cur = 30;
  await risvegliaNelBorgo();
  annotaCronaca(fame ? 'Svenuto per la fame: raccolto e rifocillato al borgo.' : 'Svenuto per le ferite: raccolto e curato al borgo.');
  salvaOra();
  cartaCronista.mostra({
    titolo: 'Il risveglio',
    testo: fame ? 'La fame ti ha piegato le gambe. Qualcuno ti ha trovato e riportato al borgo; ti risvegli con una scodella di brodo caldo fra le mani.'
      : 'Le ferite ti hanno piegato le gambe. Qualcuno ti ha trovato e riportato al borgo; ti risvegli fasciato, con una scodella di brodo caldo fra le mani.',
    righe: ['Sono passate circa 6 ore.', 'Salute 30. Il pasto di oggi è fatto.'],
    opzioni: [ESCI],
  });
}

let edificioAperto = null;                 // tipo dell'edificio della carta aperta (per la bottega)
let portaAperta = null;                    // la porta aperta, «x,z» in m del mondo (ospitalità una volta al giorno per casa)
let ruoloAperto = null;                    // ruolo della porta aperta per gli incarichi (stalla, taverna, mercato…), o null
let luogoAperto = null;                    // il luogo della porta aperta, per gli incarichi (luogoInfo), o null
function apriCronista(e, luogo = null) {
  edificioAperto = e.tipo ?? null;
  portaAperta = e.porta?.x !== undefined && scenaAttuale ? `${Math.round(scenaAttuale.cx + e.porta.x)},${Math.round(scenaAttuale.cz + e.porta.z)}` : null;
  // Il segno della porta nell'intestazione e il ritratto di chi ti riceve (lo stesso dalla porta e dalla persona).
  if (!cartaCronista.aperta) cartaCronista.segna(segnoDiEdificio(e.tipo), ritrattoDiEdificio(e.tipo) ?? e.ruolo ?? null);
  // Lo stato del giorno dei piccoli luoghi (kind 'sosta'): chi c'è oggi, una volta al giorno per sito, prima della porta.
  const sit = situazioneDelGiorno(e.sito ?? luogo?.sito ?? null);
  if (sit) { mostraEventoCasuale(sit, () => apriCronista(e, luogo)); return; }
  if (e.tipo === 'capanna' && typeof Capanna !== 'undefined') { apriCapanna(e); return; }
  if (e.tipo === 'grotta' && e.sito) { apriGrotta(e.sito); return; }   // l'imboccatura della grotta (rovine3d.js)
  // La porta del fienile lungo la strada (edificio 'fienile' di un sito 'fienile'): la carta del riparo.
  if (typeof Riparo !== 'undefined' && (e.sito?.tipo === 'fienile' || e.tipo === 'fienile' && !luogo)) {
    const sito = e.sito ?? riparoQui(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z);
    if (sito && Riparo.TIPI[sito.tipo]) { apriRiparo(sito); return; }
  }
  // Conoscenza politica: a ogni porta di villaggio, borgo o monastero si sa di chi sono le terre.
  if (politicaAttiva()) {
    sappiDaChiCiVive();
    const fx = luogo && casate.fazioneDiLuogo(luogo.id);
    if (fx) Conoscenza.conosci(fx.id);
  }
  if (cortaChiusa(e, luogo)) return;
  // Le porte della rocca (#530: caserma, canile, segrete…) hanno come ruolo il loro tipo (events_loc.js, PORTE_ROCCA).
  ruoloAperto = e.porta ? idDellaPorta(e, luogo)?.slice('veglia.'.length)
    ?? (typeof PORTE_ROCCA !== 'undefined' && PORTE_ROCCA.includes(e.tipo) ? e.tipo : null) : null;
  luogoAperto = luogoInfo(luogo);
  const ev = eventoDellaPorta(e, luogo);
  // Un evento casuale solo a porta aperta (la taverna chiusa di notte non ha avventori).
  const chiusa = ev?.aperto && !ev.aperto(Events._ctx(contestoEventi()));
  const caso = chiusa ? null : eventoCasualeAllaPorta(ruoloAperto, luogoAperto);
  if (caso) { mostraEventoCasuale(caso, () => apriCronista(e, luogo)); return; }
  if (ev) { mostraEvento(ev, luogo); return; }
  const inc = [...opzioniIncarichi(ruoloAperto), ...opzioniCasata(e.tipo, luogo), ...opzioniOste(e, luogo), ...opzioniStrada(e.tipo, luogo), ...seguito3d.opzioniPorta(e.tipo, luogo), ...opzioniRitiro(e.tipo, luogo)];
  const nota = inc.length ? null : Calendar.inVeglia && e.porta
    ? 'Qui nessuno ha lavoro per un garzone che non conosce.'
    : e.nota ?? (e.porta ? 'Le azioni di questo luogo arriveranno con le missioni.' : null);
  cartaCronista.mostra({
    titolo: e.nome,
    testo: e.riga ?? RIGHE_CRONISTA[e.tipo] ?? 'Qui finisce la strada e comincia il racconto.',
    nota, opzioni: [...inc, ESCI],
  });
}

/** G4: all'osteria (taverna, locanda, ospizio) l'oste racconta le notizie che si sanno lì. */
const TIPI_OSTE = new Set(['taverna', 'ospizio']);
function opzioniOste(e, luogo) {
  if (!TIPI_OSTE.has(e.tipo) || !inStoria() || Calendar.inVeglia || !luogo || typeof News === 'undefined' || !News._collegamento) return [];
  const L = luogoInfo(luogo);
  return [{ testo: "Chiedere notizie all'oste", scegli: () => {
    const t = raccontaNotizia(L.x, L.z, "dall'oste");
    const vaghe = t ? [] : News.climaA(L.id, passoDiGioco());
    cartaCronista.mostra({ titolo: e.nome, testo: t ? `L'oste abbassa la voce: «${t}»`
      : vaghe.length ? `L'oste scrolla le spalle: «Di sicuro niente. ${vaghe[0]}»` : "L'oste scrolla le spalle: «Qui non si sa niente di nuovo, cavaliere.»",
      opzioni: [{ testo: 'Torna al banco', scegli: () => apriCronista(e, luogo) }, ESCI] });
  } }];
}

// ─── Incarichi (js/incarichi.js, catalogo js/data/incarichi.js) ─────────────────────────────────────────────────
// Solo in Storia. Nella Veglia si ricevono alle porte del borgo di partenza; dopo l'investitura anche nei borghi e nei
// villaggi del mondo, diverse da luogo a luogo e da una finestra di giorni all'altra (Incarichi.offerteAllaPorta), con
// rischio e profilo della ricompensa scritti sulla carta. Si annunciano negli avvisi, si seguono nei Propositi del
// diario (da lì si può rinunciare), le tappe si aprono alle porte, arrivando ai siti o camminando fuori dai luoghi
// (controllo ogni secondo reale, controllaIncarichi). Le scelte passano dagli effetti degli eventi, scontri compresi.
const incarichiAttivi = () => inStoria() && typeof Incarichi !== 'undefined';
const partenzaLuogo = () => carta?.luoghi?.find((l) => l.partenza) ?? null;
// Persone importanti (decisione dell'utente, 17/12/2026): chi sta alla porta di una tappa di un incarico in corso, o ha
// un lavoro da offrire, si fa notare quando il cavaliere passa entro ~15 m (abitanti3d.js, ABITANTI.importante): si
// ferma a guardarlo, gli viene incontro, lo segue, gli si mette davanti. Solo nella Scena e solo da vicino, mai sulla
// mappa; nessuna differenza fra chi è indispensabile e chi è solo interessante. Una riga sobria negli avvisi.
const PORTA_DI_RUOLO = { oste: 'taverna', guaritore: 'guaritore', chierico: 'cappella', stalliere: 'stalla', mercante: 'mercato',
  maestroArmi: 'saladarmi' };
const RIGHE_OSSERVA = ['Qualcuno ti osserva.', 'Ti senti addosso uno sguardo.', 'Qualcuno ha alzato gli occhi al tuo passaggio.',
  'Una persona ti guarda con attenzione.'];
const IMPORTANTI = { ogni: 1000, riga: 60000 };
let _importanti = { t: -Infinity, riga: -Infinity, luoghi: new Map() };
// Passanti importanti (cardine, 17/12/2026): in un borgo o villaggio uno dei passanti che camminano sa di un lavoro offerto
// in un luogo vicino (entro VOCI_PASSANTI.entro m) che il cavaliere non ha ancora sentito: si fa notare come gli altri e,
// parlandoci, lo racconta (la voce dell'incarico, poi annunciata: non si ripete arrivando là). Uno per luogo e giorno.
const VOCI_PASSANTI = { entro: 8000, luoghi: 6, ruoli: ['popolano', 'popolana', 'contadino', 'contadina'] };
let _passante = { chiave: null, voce: null, p: null };
const _passantiSentiti = new Set();                // «luogo|giorno»: in quel luogo il passante ha già parlato oggi
/** Il lavoro offerto vicino a `qui` di cui un passante può sapere: { d, l } o null (una volta per luogo e giorno). */
function voceDaPassante(qui) {
  // Le offerte cambiano con l'ora, la fase (investitura) e gli incarichi presi: si rifà quando cambia una di queste.
  const k = `${qui.id}|${giornoDiGioco()}|${Calendar.indiceNelGiorno()}|${Calendar.inVeglia}|${Incarichi.attivi.length}`;
  if (_passante.chiave === k) return _passante.voce;
  const vicini = [...(carta.luoghi ?? []).map((l) => luogoInfo(l)),
    ...(carta.siti ?? []).filter((s) => s.tipo === 'villaggio').map((s) => luogoInfo({ sito: s }))]
    .filter((l) => l && l.id !== qui.id && Math.hypot(l.x - qui.x, l.z - qui.z) < VOCI_PASSANTI.entro)
    .sort((a, b) => Math.hypot(a.x - qui.x, a.z - qui.z) - Math.hypot(b.x - qui.x, b.z - qui.z)).slice(0, VOCI_PASSANTI.luoghi);
  let voce = null;
  for (const l of vicini) {
    const ctx = ctxIncarichi(l);
    const d = Object.values(Incarichi.catalogo).find((d) => !d.arco && d.offerta?.voce && !Incarichi.annunciati.includes(`${d.id}@${l.id}`)
      && Incarichi.offribile(d, ctx));
    if (d) { voce = { d, l }; break; }
  }
  _passante = { chiave: k, voce, p: voce && _passante.voce?.d === voce.d && _passante.voce?.l?.id === voce.l.id ? _passante.p : null };
  return voce;
}
/** Chi, fra i passanti di questo luogo, sa del lavoro (scelto dal giorno e dal luogo); o null. */
function passanteCheSa() {
  if (!abitanti || !scenaAttuale || !knight) return null;
  const qui = luogoQui(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z);
  if (!qui || _passantiSentiti.has(`${qui.id}|${giornoDiGioco()}`) || !voceDaPassante(qui)) { if (qui) _passante.p = null; return null; }
  if (_passante.p && abitanti.persone.includes(_passante.p)) return _passante.p;
  const cand = abitanti.persone.filter((p) => !p.fisso && VOCI_PASSANTI.ruoli.includes(p.ruolo)
    && Math.hypot(scenaAttuale.cx + p.x - qui.x, scenaAttuale.cz + p.z - qui.z) < Combat.INCONTRI.borgo);
  if (!cand.length) return null;
  let h = 0; for (const c of `${qui.id}|${giornoDiGioco()}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  _passante.p = cand[h % cand.length];
  return _passante.p;
}
/** Parlando al passante che sa: la voce del lavoro, poi annunciata (non si ripete). → testo o null. */
function rigaDelPassante(p) {
  if (!incarichiAttivi() || !p || p !== _passante.p || !_passante.voce) return null;
  const { d, l } = _passante.voce, nome = nomeDiLuogoNotizie(l.id);
  const testo = voceIncarico(d, valoriVoci(l.x, l.z));
  if (!Incarichi.annunciati.includes(`${d.id}@${l.id}`)) Incarichi.annunciati.push(`${d.id}@${l.id}`);
  annotaNotizia({ tipo: 'voce', tag: 'incarico.' + d.id, chi: p.nome, fonte: 'per strada', testo: nome ? `A ${nome}: ${testo}` : testo });
  const qui = luogoQui(scenaAttuale.cx + p.x, scenaAttuale.cz + p.z);
  if (qui) _passantiSentiti.add(`${qui.id}|${giornoDiGioco()}`);
  _passante = { chiave: null, voce: null, p: null };
  _importanti.t = -Infinity;
  return `«${nome ? `Vengo da ${nome}. ` : ''}${testo.replace(/^«|»$/g, '')}»`;
}
// Viandanti importanti (cardine, 18/12/2026): sulle strade, fuori dai luoghi, uno dei viandanti che passano sa di un lavoro
// offerto in un luogo vicino (come i passanti, voceDaPassante): entro ~15 m saluta col braccio (carri.gesto, VEICOLI
// #684) e, parlandoci, lo racconta. Uno ogni tanto: per zona di 4 km e giorno, il primo viandante «giusto» che passa.
const _viandante = { id: null, voce: null, zona: null, salutato: false };
const _viandantiSentiti = new Set();
function viandantiImportanti() {
  if (!carri?.viandantiVicini || !scenaAttuale || !knight || !incarichiAttivi()) return [];
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  if (luogoQui(x, z)) { if (_viandante.id) carri.importante?.(_viandante.id, false); _viandante.id = null; return []; }   // nei luoghi ci sono i passanti
  const zona = `strada.${Math.round(x / 4000)},${Math.round(z / 4000)}`, oggi = `${zona}|${giornoDiGioco()}`;
  const vicini = carri.viandantiVicini(knight.stato.x, knight.stato.z, ABITANTI.importante.vicino);
  if (_viandante.id && _viandante.zona === zona) return vicini.filter((v) => v.id === _viandante.id);
  if (_viandantiSentiti.has(oggi)) return [];
  const voce = voceDaPassante({ id: zona, x, z });
  if (!voce) return [];
  let h = 0; for (const c of oggi) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const w = vicini.find((v) => { let k = h; for (const c of v.id) k = (k * 31 + c.charCodeAt(0)) >>> 0; return k % 3 === 0; });
  if (!w) return [];
  Object.assign(_viandante, { id: w.id, voce, zona, salutato: false });
  carri.importante?.(w.id, true);                    // si ferma, si volta e viene incontro sulla strada (VEICOLI #688)
  return [w];
}
/** Parlando al viandante che sa: la voce del lavoro (come rigaDelPassante). → testo o null. */
function rigaDelViandante(pv) {
  if (!incarichiAttivi() || !pv?.id || pv.id !== _viandante.id || !_viandante.voce) return null;
  const { d, l } = _viandante.voce, nome = nomeDiLuogoNotizie(l.id);
  const testo = voceIncarico(d, valoriVoci(l.x, l.z));
  if (!Incarichi.annunciati.includes(`${d.id}@${l.id}`)) Incarichi.annunciati.push(`${d.id}@${l.id}`);
  annotaNotizia({ tipo: 'voce', tag: 'incarico.' + d.id, chi: pv.nome, fonte: 'per strada', testo: nome ? `A ${nome}: ${testo}` : testo });
  _viandantiSentiti.add(`${_viandante.zona}|${giornoDiGioco()}`);
  carri.importante?.(_viandante.id, false);
  Object.assign(_viandante, { id: null, voce: null });
  _passante.chiave = null;
  return `«${nome ? `Vengo da ${nome}. ` : ''}${testo.replace(/^«|»$/g, '')}»`;
}
/** La persona `p` (abitanti3d) ha a che fare con un incarico: una tappa alla sua porta, o un lavoro da offrire. */
function importanza(p) {
  if (!p.fisso) return p === _passante.p && !!_passante.voce;
  const porta = p.voce === 'mugnaio' ? 'mulino' : PORTA_DI_RUOLO[p.ruolo];
  if (!porta || !scenaAttuale) return false;
  const luogo = luogoQui(scenaAttuale.cx + p.x, scenaAttuale.cz + p.z);
  if (!luogo) return false;
  const k = `${luogo.id}|${porta}`;
  if (!_importanti.luoghi.has(k)) _importanti.luoghi.set(k, Incarichi.tappeAllaPorta(porta, luogo).length > 0
    || Incarichi.offerteAllaPorta(porta, ctxIncarichi(luogo)).length > 0);
  return _importanti.luoghi.get(k);
}
/** Una volta al secondo: chi è importante adesso; la riga quando qualcuno di loro si accorge del cavaliere. */
function personeImportanti() {
  const ora = performance.now();
  if (ora - _importanti.t < IMPORTANTI.ogni) return;
  _importanti.t = ora; _importanti.luoghi = new Map();
  // kd.provaImportanti(true): per le prove dalla console, tutti quelli che stanno a una porta.
  if (incarichiAttivi() || _importanti.prova) passanteCheSa();
  const vale = _importanti.prova ? (p) => !!PORTA_DI_RUOLO[p.ruolo] || p === _passante.p : incarichiAttivi() ? importanza : () => false;
  const nuove = abitanti ? abitanti.segnaImportanti(vale, knight.stato) : [];
  aggiornaFigureTappe();
  controllaMesso();
  if (figureTappe) nuove.push(...figureTappe.segnaImportanti(() => true, knight.stato));
  // I viandanti sulle strade: il saluto una volta, quando il viandante che sa è vicino.
  for (const v of viandantiImportanti()) if (!_viandante.salutato && carri.gesto(v.id, 'cenno')) { _viandante.salutato = true; nuove.push(v); }
  if (nuove.length && ora - _importanti.riga > IMPORTANTI.riga) {
    _importanti.riga = ora;
    messaggio(RIGHE_OSSERVA[Math.floor(Math.random() * RIGHE_OSSERVA.length)], 4000);
  }
}
// La persona della tappa (decisione dell'utente, 18/12/2026): alla meta di alcune tappe c'è qualcuno che aspetta
// (Incarichi, tappa.persona). Nella Scena, entro Incarichi.PERSONA_VICINO m dalla meta, la persona compare vicino al
// centro del sito, si fa notare come le altre persone importanti (abitanti3d.js: si volta, saluta, viene incontro) e
// la tappa si apre parlandole (E). Un gruppo di abitanti a parte (creaAbitanti), rifatto quando cambia chi c'è.
const FIGURE_TAPPE = { scarto: 6, raggio: 0.4 };   // m dal centro del sito verso il cavaliere, al più `raggio` del sito
let figureTappe = null, _figureChiave = '';
/** Una volta al secondo: le persone delle tappe vicine (le crea o le toglie quando cambiano). */
function aggiornaFigureTappe() {
  const pos = posCavaliere();
  const lista = incarichiAttivi() && pos && scenaAttuale?.tipo === 'mondo' ? Incarichi.personeTappe(pos) : [];
  const chiave = lista.length ? `${scenaAttuale.cx},${scenaAttuale.cz}|${lista.map((f) => f.chiave).join(';')}` : '';
  if (chiave === _figureChiave) return;
  _figureChiave = chiave;
  if (figureTappe) { scene.remove(figureTappe.object); libera(figureTappe.object); figureTappe = null; }
  if (!lista.length) return;
  const persone = lista.map((f) => {
    // Il posto: dal centro del sito verso il cavaliere, qualche metro (non dentro la casa, non nell'acqua della fonte).
    const dx = pos.x - f.x, dz = pos.z - f.z, d = Math.hypot(dx, dz) || 1;
    const scarto = Math.min(FIGURE_TAPPE.scarto + (f.raggio || 0) * FIGURE_TAPPE.raggio, d);
    const lx = f.x + dx / d * scarto - scenaAttuale.cx, lz = f.z + dz / d * scarto - scenaAttuale.cz;
    return { ruolo: f.persona.ruolo, nome: f.persona.nome, veste: f.persona.veste, x: lx, z: lz, dir: Math.atan2(dx, dz), notturno: true };
  });
  const P = PERSONE_CAPSULE ? null : creaPersone();
  figureTappe = creaAbitanti({ rocche: [{ persone }], quota: (x, z) => suolo.getHeight(x, z), seme: carta.seme, creaPersona: P?.creaPersona });
  const comune = P?.finisci();
  if (comune) figureTappe.object.add(comune);
  figureTappe.persone.forEach((p, i) => { p.tappa = lista[i]; p.comportamento = p.comportamento === 'segue' ? 'incontro' : p.comportamento; });
  scene.add(figureTappe.object);
}
/** Parlando alla persona della tappa: la tappa si apre (come arrivando, per le tappe senza persona). */
function parlaAllaTappa(p) {
  const { ist, tid } = p.tappa;
  if (!Incarichi.attivi.includes(ist) || !Incarichi.tappeAttive(ist).includes(tid)) { _figureChiave = '#'; return; }
  ist.dentro[tid] = true;
  mostraTappa(ist, tid);
  _figureChiave = '#';                                // dopo la carta si rifà l'elenco (la tappa può essere fatta)
}
// Il messaggero (decisione dell'utente, 18/12/2026): una lettera per il cavaliere (tipo 'lettera' di annotaNotizia) non
// compare più da sola negli avvisi quando il cavaliere è nella Scena fuori dai luoghi: un messo a cavallo arriva dalla
// strada più vicina (carri.messaggero, VEICOLI #693), si ferma accanto a lui e saluta; parlandogli (E) si legge la
// lettera. Altrimenti (sulla Carta, nei luoghi, nessuna strada vicina) arriva come prima. Se il messo non arriva in
// MESSO.attesa ms, o il cavaliere lascia la Scena, la lettera si consegna comunque (nessuna lettera persa).
const MESSO = { attesa: 8 * 60 * 1000, arrivato: 5, nome: 'Un messo' };
let _messo = null;                                  // { id, docs: [doc], t0, salutato }
/** Manda un messo con la lettera `doc`: true se è partito (o ne porta già una), false se la lettera va consegnata subito. */
function mandaMessaggero(doc) {
  if (_messo) { _messo.docs.push(doc); return true; }
  if (!inStoria() || !knight || !carri?.messaggero || scenaAttuale?.tipo !== 'mondo' || cronista || percorso) return false;
  const pos = posCavaliere();
  if (!pos || luogoQui(pos.x, pos.z)) return false;
  const id = carri.messaggero({ x: knight.stato.x, z: knight.stato.z, aCavallo: true, nome: MESSO.nome });
  if (!id) return false;
  _messo = { id, docs: [doc], t0: performance.now(), salutato: false };
  messaggio('Un messo a cavallo ti cerca sulla strada.', 5000);
  return true;
}
/** Le lettere del messo negli avvisi (consegnate), e il messo congedato. */
function consegnaLettere() {
  if (!_messo) return;
  const { id, docs } = _messo;
  _messo = null;
  carri?.congeda?.(id);
  for (const d of docs) annotaNotizia({ ...d, consegnata: true });
}
/** Una volta al secondo: il saluto quando il messo è arrivato; la consegna d'ufficio se tarda o la Scena cambia. */
function controllaMesso() {
  if (!_messo) return;
  if (!carri || scenaAttuale?.tipo !== 'mondo' || performance.now() - _messo.t0 > MESSO.attesa) { consegnaLettere(); return; }
  const v = carri.viandantiVicini?.(knight.stato.x, knight.stato.z, 30)?.find((q) => q.id === _messo.id);
  if (v && v.distanza < MESSO.arrivato && !_messo.salutato && carri.gesto(_messo.id, 'cenno')) {
    _messo.salutato = true;
    messaggio('Il messo ti tende una lettera sigillata.', 4000);
  }
}
/** Parlando al messo: le lettere, una carta per tutte, poi negli avvisi come sempre. → true se era il messo. */
function parlaAlMesso(pv) {
  if (!_messo || pv?.id !== _messo.id) return false;
  const docs = _messo.docs;
  consegnaLettere();
  cartaCronista.mostra({ titolo: docs.length > 1 ? 'Lettere' : (docs[0].titolo ?? 'Una lettera'),
    testo: `Il messo ti porge ${docs.length > 1 ? 'le lettere' : 'la lettera'} e aspetta che tu rompa il sigillo.\n\n`
      + docs.map((d) => (docs.length > 1 && d.titolo ? `${d.titolo}. ` : '') + (d.testo ?? '')).join('\n\n'),
    opzioni: [ESCI] });
  return true;
}
/** Il sito più vicino a `da` (predefinito: il borgo di partenza) fra i tipi dati (Incarichi.sitoVicino). */
function trovaSito(tipi, entro = null, da = null, filtro = null) {
  const da_ = da ?? partenzaLuogo();
  const s = typeof Incarichi === 'undefined' ? null : Incarichi.sitoVicino(carta?.siti, tipi, entro, da_, (q) => raggiungibile(da_, q) && (!filtro || filtro(q)));
  return s && { ...s, raggio: raggioSito(s) };           // il raggio del luogo: la tappa si apre entrando
}
/** Lotto 8: il capo d'approdo (carta.traghetti) più vicino e raggiungibile, per le tappe degli incarichi; o null. */
function trovaApprodo(entro = null, da = null) {
  const da_ = da ?? partenzaLuogo();
  return typeof Incarichi === 'undefined' ? null : Incarichi.approdoVicino(carta?.traghetti, entro, da_, (p) => raggiungibile(da_, p));
}
/** I due punti (m) si raggiungono sulla rete di viaggio della Carta (strade, fuori strada, traghetti e barcaioli)? */
function raggiungibile(a, b) {
  if (!carta?.strade || !a || !b) return true;              // Tavullia o Carta senza rete: niente da controllare
  const ca = componenteViaggio(carta, a.x, a.z), cb = componenteViaggio(carta, b.x, b.z);
  return ca >= 0 && ca === cb;
}
/** Casata del territorio in (x, z), o null (terre di nessuno). */
function casataDi(x, z) { const c = casate?.casataDi(x, z); return c ? { id: c.id, nome: c.nome } : null; }
/** La rivale più vicina di una casata, o null. */
function rivaleDi(id) {
  const c = casate?.perId.get(id);
  if (!c) return null;
  const r = casate.rivali(id).map((x) => casate.perId.get(x)).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
  return r ? { id: r.id, nome: r.nome } : null;
}
/** Il luogo di una porta, come lo vuole il motore degli incarichi: { id, x, z, tipo, partenza, dalPartenza }. */
function luogoInfo(luogo) {
  if (!luogo) return null;
  // `sito`: tipo del sito (villaggio, ovile, mulino, eremo…) per gli eventi delle porte; `tipo` resta quello degli
  // incarichi (ogni sito conta come villaggio).
  // `servizi`: le porte che il sito ha davvero (Incarichi.serviziSito): offerte e voci solo per quelle.
  const l = luogo.sito ? { id: 's' + luogo.sito.id, x: luogo.sito.x, z: luogo.sito.z, tipo: 'villaggio', partenza: false, sito: luogo.sito.tipo,
    servizi: typeof Incarichi !== 'undefined' ? Incarichi.serviziSito(luogo.sito) : null }
    : { id: 'l' + luogo.id, x: luogo.x, z: luogo.z, tipo: luogo.tipo === 'monastero' ? 'monastero' : 'borgo', partenza: !!luogo.partenza, sito: null };
  const p = partenzaLuogo();
  l.dalPartenza = p ? Math.hypot(p.x - l.x, p.z - l.z) : 0;
  return l;
}
/** Il luogo abitato in cui si trova il cavaliere (entro 350 m dal centro), per gli annunci; o null. */
function luogoQui(x, z) {
  if (!carta) return null;
  const r = Combat.INCONTRI.borgo;
  const l = (carta.luoghi ?? []).find((q) => Math.hypot(q.x - x, q.z - z) < r);
  if (l) return luogoInfo(l);
  const s = (carta.siti ?? []).find((q) => q.tipo === 'villaggio' && Math.hypot(q.x - x, q.z - z) < r * 0.6);
  return s ? luogoInfo({ sito: s }) : null;
}
// seme: il paniere della Veglia di questa partita (Incarichi.nelPaniere, semeDelPaniere: suo, o del mondo nei salvataggi di prima).
const ctxIncarichi = (luogo = luogoAperto) => Events._ctx({ ...contestoEventi(), luogo, raggiungibile,
  partenza: luogoInfo(partenzaLuogo()), seme: carta ? Incarichi.semeDelPaniere(carta.seme) : null });
// Robustezza (1/12/2026): un incarico non blocca mai la partita. Al caricamento si annullano senza costi quelli i cui
// posti non esistono più (mondo cambiato); ogni tanto, quelli la cui meta non si raggiunge più dalla posizione del
// cavaliere (Incarichi.annulla, nota nella cronaca e nel diario).
function postoEsiste(p) {
  if (!carta || p.id == null || p.tipo === 'notizia') return true;   // il luogo di un fatto: un punto del mondo, c'è sempre
  const vicino = (q) => q && Math.hypot(q.x - p.x, q.z - p.z) < 60;
  if (p.tipo === 'origine' || p.tipo === 'porta') {
    const id = String(p.id), n = +id.slice(1);
    return id[0] === 'l' ? vicino((carta.luoghi ?? []).find((l) => l.id === n)) : vicino((carta.siti ?? []).find((s) => s.id === n));
  }
  if (p.tipo === 'approdo') {                                   // lotto 8: '<tratta>.<a|b>' di carta.traghetti
    const [i, k] = String(p.id).split('.'), capo = carta.traghetti?.[+i]?.[k];
    return !!capo && capo.px != null && Math.hypot(capo.px - p.x, capo.pz - p.z) < 60;
  }
  const s = (carta.siti ?? []).find((q) => q.id === p.id);
  return !!s && s.tipo === p.tipo && vicino(s);
}
function controllaIncarichiAlCaricamento() {
  if (!incarichiAttivi() || !carta) return;
  for (const d of Incarichi.controllaMondo(postoEsiste)) annotaCronaca(`Incarico annullato: ${d.titolo}. Il mondo non è più quello di prima.`);
}
let _tImpraticabili = 0;
function controllaMeteImpraticabili() {
  if ((_tImpraticabili += 1) < 15) return;                   // ogni 15 s
  _tImpraticabili = 0;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  if (componenteViaggio(carta, x, z) < 0) return;            // sull'acqua (in barca): si controlla a terra
  // G6: un incarico del covo con il covo perso si chiude senza costi.
  for (const d of Incarichi.coviPersi()) { annotaCronaca(`Incarico chiuso senza colpa: ${d.titolo}. Il covo non è più tuo.`); salvaOra(); }
  const partenza = luogoInfo(partenzaLuogo());
  for (const ist of [...Incarichi.attivi]) {
    if (Incarichi.mete(ist, partenza).every((m) => raggiungibile({ x, z }, m))) continue;
    Incarichi.annulla(ist, 'impraticabile');
    annotaCronaca(`Incarico lasciato senza colpa: ${Incarichi.def(ist.id).titolo}. La strada si è rivelata impraticabile.`);
    salvaOra();
  }
}
/** Scelte degli incarichi alla porta di questo ruolo: le tappe in corso, poi le richieste di oggi. */
function opzioniIncarichi(ruolo) {
  if (!incarichiAttivi() || !ruolo || !luogoAperto) return [];
  const ctx = ctxIncarichi();
  return [
    ...Incarichi.tappeAllaPorta(ruolo, luogoAperto).map(({ ist, tid }) => ({ tipo: 'incarico', testo: Incarichi.def(ist.id).titolo, scegli: () => mostraTappa(ist, tid) })),
    ...Incarichi.offerteAllaPorta(ruolo, ctx).map((d) => ({ tipo: 'incarico', testo: `${d.offerta.chi} ha una richiesta`, scegli: () => mostraOfferta(d) })),
  ];
}
const _durata = (min) => {
  if (min >= 1440) { const g = Math.round(min / 720) / 2; return g === 1 ? 'un giorno' : g === 1.5 ? 'un giorno e mezzo' : `${String(g).replace('.5', ' giorni e mezzo')}${g % 1 ? '' : ' giorni'}`; }
  const h = Math.max(1, Math.round(min / 60));
  return h === 1 ? 'un\'ora' : `${h} ore`;
};
function mostraOfferta(d) {
  const ctx = ctxIncarichi(), chi = Incarichi.chiPer(d, ctx);
  const conflitti = Incarichi.conflitti(d, ctx);
  const nota = [Incarichi.profilo(d, chi), d.scadenza ? `tempo: circa ${_durata(d.scadenza)}` : null].filter(Boolean).join(' · ');
  const avviso = conflitti.length ? `Lavori già per la ${conflitti[0].committente.nome}: se accetti, lo verrà a sapere.` : null;
  cartaCronista.mostra({
    titolo: d.titolo, testo: Incarichi.testo(d.offerta.testo, chi) + (avviso ? `\n\n${avviso}` : ''), nota,
    opzioni: [
      { tipo: 'incarico', testo: d.offerta.accetta || 'Accettare', scegli: () => {
        const righe = [];
        const ist = Incarichi.accetta(d.id, Events._ctx({ ...contestoEventi(), luogo: luogoAperto, log: (m) => righe.push(m) }));
        if (!ist) { cartaCronista.mostra({ titolo: d.titolo, testo: 'Non è più il momento.', opzioni: [ESCI] }); return; }
        annotaCronaca(`Incarico accettato: ${d.titolo}.`);
        Guida.spiegaUnaVolta('incarichi');
        salvaOra();
        // Le mete senza nome (indicazioni descrittive): chi ti dà l'incarico ti dice dove, a parole.
        const dove = meteDaCercare().filter(({ r }) => r.ist === ist).map(({ mc }) => mc.nome);
        const comeArrivare = dove.length ? `\n\nTi spiegano dove: ${dove.join('; ')}.` : '';
        cartaCronista.mostra({ titolo: d.titolo, testo: `Lo segni nel diario, fra i propositi.${comeArrivare}`, righe, opzioni: [ESCI] });
      } },
      { testo: d.offerta.rifiuta || 'Non ora', scegli: () => cartaCronista.chiudi() },
    ],
  });
}
function mostraTappa(ist, tid) {
  const def = Incarichi.def(ist.id), t = Incarichi.tappa(ist, tid);
  if (!t) return;
  const ctx = ctxIncarichi();
  cartaCronista.mostra({
    titolo: Incarichi.testo(t.titolo ?? def.titolo, ist), testo: Incarichi.testo(t.testo, ist),
    nota: `${def.titolo} · ${Calendar.oraCanonica()} · ${Knight.oro} oro · Forza ${Math.ceil(Knight.forza.cur)}`,
    opzioni: Incarichi.scelte(ist, tid, ctx).map(({ scelta, disponibile, etichetta }) => ({
      testo: Incarichi.testo(scelta.text, ist), etichetta, disponibile, scegli: () => scegliTappa(ist, tid, scelta) })),
  });
}
// Incarichi.mostra(ist, tid, alChiudere) per il viaggio sulla Carta (G2): alChiudere quando la carta è chiusa e la
// scelta (con i suoi scontri) è finita.
let _alChiudereIncarico = null, _sceltaIncarico = 0;
function fineCartaIncarico() {
  if (!_alChiudereIncarico || cartaCronista.aperta || _sceltaIncarico) return;
  const f = _alChiudereIncarico; _alChiudereIncarico = null; f();
}
if (typeof Incarichi !== 'undefined') Incarichi.mostra = (ist, tid, alChiudere) => {
  _alChiudereIncarico = typeof alChiudere === 'function' ? alChiudere : null;
  mostraTappa(ist, tid);
  if (!cartaCronista.aperta) setTimeout(fineCartaIncarico, 0);
};
async function scegliTappa(ist, tid, s) {
  _sceltaIncarico++;
  try { await _scegliTappa(ist, tid, s); } finally { _sceltaIncarico--; setTimeout(fineCartaIncarico, 0); }
}
async function _scegliTappa(ist, tid, s) {
  const def = Incarichi.def(ist.id);
  if (Incarichi.ferma(s)) { cartaCronista.chiudi(); return; }   // «Non ora»
  const prima = istantanea();
  const { righe, combattuto, finita } = await applicaConCombattimenti(Incarichi.effettiDi(ist, tid, s));
  salvaOra();
  if (finita) return;
  const reply = Incarichi.testo(s.reply ?? '', ist);
  const frasi = s.racconto ?? (reply ? reply.split(/(?<=[.!?…»])\s+/) : [Incarichi.testo(s.text, ist)]);
  if (!combattuto) {
    await raccontaAzione({ titolo: def.titolo, frasi, prima, dopo: istantanea(), scelta: Incarichi.testo(s.text ?? '', ist) });
    if (!cartaCronista.aperta) return;
  }
  const chiuso = !Incarichi.attivi.includes(ist);
  const esito = chiuso ? Incarichi.chiusi.at(-1).esito : null;
  if (chiuso) { annotaCronaca(`${esito === 'riuscito' ? 'Incarico compiuto' : 'Incarico fallito'}: ${def.titolo}.`); salvaOra(); }
  const segue = Incarichi.segueSubito(ist);
  cartaCronista.mostra({ titolo: def.titolo, testo: reply, righe,
    nota: chiuso ? (esito === 'riuscito' ? 'Incarico compiuto' : 'Incarico fallito') : null,
    opzioni: segue ? [{ testo: 'Continua', scegli: () => mostraTappa(ist, segue) }] : [ESCI] });
}
/** Ogni secondo reale: scadenze, richieste nuove negli avvisi, tappe che si aprono per posizione. */
function controllaIncarichi() {
  if (!incarichiAttivi() || !nelMondo()) return;
  if (carta?.strade) controllaMeteImpraticabili();
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  const ctx = ctxIncarichi(luogoQui(x, z));
  for (const d of Incarichi.tick(ctx)) {
    annotaCronaca(`Incarico fallito: ${d.titolo}, il tempo è passato.`);   // nel diario, non fra le notizie (12/12/2026)
    salvaOra();
  }
  if (ctx.luogo) for (const d of Incarichi.daAnnunciare(ctx)) {
    annotaNotizia({ tipo: 'voce', tag: 'incarico.' + d.id, chi: d.offerta.voce.chi, fonte: 'sentito qui attorno', testo: voceIncarico(d, valoriVoci(ctx.luogo.x, ctx.luogo.z)) });
  }
  controllaScorte(ctx);
  if (cronista || percorso || sella.passaggio) return;
  const carriQui = carri ? carri.vicini(knight.stato.x, knight.stato.z, SCORTA.cerca) : [];   // tappaQui sceglie per `entro`
  const t = Incarichi.tappaQui({ x, z, neiLuoghi: vicinoAiLuoghi(x, z), carri: carriQui, fiume: (mete) => guadoQui(mete), persone: true });
  if (t) { mostraTappa(t.ist, t.tid); return; }
  avvisaArrivo(x, z);
}
// Arrivati alla meta di una tappa (segnalazione dell'utente, 12/12/2026: «arrivato in paese non compare nulla e non capisco
// se è il villaggio giusto»): un avviso «Sei a X: …» con quel che resta da fare, una volta per tappa e per giorno, anche
// quando la tappa non scatta subito (l'ora non è quella, un passo da fare prima, una porta in cui entrare).
const ARRIVO = { sito: 350, porta: 400 };
const _arrivi = new Set();
const ORE_TAPPA = { giorno: 'di giorno, fra Prima e Nona', mezzogiorno: 'a mezzogiorno, fra Sesta e Nona', sera: 'di sera, da Vespri',
  notte: 'di notte, da Compieta' };
function avvisaArrivo(x, z) {
  for (const r of Incarichi.propositi()) for (const m of r.mete) {
    const t = Incarichi.tappa(r.ist, m.tid), mc = metaConNome(r.ist, m.tid);
    if (!t || !mc || t.dove.fuori || t.dove.qui) continue;
    if (Math.hypot(mc.x - x, mc.z - z) > (t.dove.porta ? ARRIVO.porta : ARRIVO.sito)) continue;
    const k = `${r.id}|${m.tid}|${giornoDiGioco()}`;
    if (_arrivi.has(k)) continue;
    _arrivi.add(k);
    const prima = (t.attende || []).find((a) => !r.ist.fatte.includes(a));
    let cosa;
    if (prima) cosa = `prima c'è un'altra cosa da fare: ${(Incarichi.tappa(r.ist, prima)?.proposito ?? '').replace(/\.$/, '').toLowerCase() || 'un altro passo'}.`;
    else if (!Incarichi.oraVa(t.ore)) cosa = `${m.proposito.replace(/\.$/, '')}: torna qui ${ORE_TAPPA[t.ore] ?? 'più tardi'}.`;
    else if (t.dove.porta) cosa = `${m.proposito.replace(/\.$/, '')}: entra ${PORTE_NOMI[t.dove.porta]?.replace(/^(la|il|le) /, (a) => ({ 'la ': 'nella ', 'il ': 'nel ', 'le ': 'nelle ' })[a]) ?? 'alla porta'} (E).`;
    else cosa = `${m.proposito.replace(/\.$/, '')}: avvicinati, è qui.`;
    const nome = mc.luogo ? nomeCompleto(mc.luogo) : null, altro = !nome && mc.luogo ? senzaNome(mc.luogo) : null;
    const testo = `${nome ? `Sei a ${nome}` : altro ? `Sei arrivato (${altro})` : 'Sei arrivato'}: ${cosa.charAt(0).toLowerCase()}${cosa.slice(1)}`;
    messaggio(`${r.titolo}. ${testo}`, 7000);
    annotaCronaca(`${r.titolo}: ${testo}`);
    return;
  }
}
// Scorta ai carri (carri3d.js: vicini, trattieni, esito). Il carro legato a un incarico resta in vita finché dura la
// scorta (trattieni); gli esiti (arrivato, sparito, cavaliere troppo lontano, agguato a metà strada) li decide
// Incarichi.scortaTick. Un carro non più legato a una scorta torna normale.
const SCORTA = { vicino: 80, cerca: 5000 };
const _carriTrattenuti = new Set();
function controllaScorte(ctx) {
  if (!carri) return;
  const legati = new Set();
  // Lotto 8: i cortei degli incarichi chiusi male spariscono; quelli in corso partono (o rinascono dopo un caricamento).
  for (const k of Incarichi.corteiPerduti.splice(0)) carri.perdi?.(k);
  for (const ist of [...Incarichi.attivi]) {
    if (!ist.corteo || !Incarichi.scortaDi(ist) || carri.esito(ist.carro) != null) continue;
    const r = typeof carri.parti === 'function' ? carri.parti({ id: ist.carro, da: ist.corteo.da.id, a: ist.corteo.a.id, tipo: 'carrozza',
      blasone: casate?.perId.get(ist.corteo.casata)?.blasone ?? null }) : null;
    if (r == null) {
      Incarichi.annulla(ist, 'impraticabile');
      annotaCronaca(`Incarico lasciato senza colpa: ${Incarichi.def(ist.id).titolo}. Il corteo non è potuto partire.`);
      salvaOra();
    }
  }
  for (const ist of [...Incarichi.attivi]) {
    if (!Incarichi.scortaDi(ist)) continue;
    if (ist.carro != null && !ist.trattenuto && !ist.corteo) ist.trattenuto = carri.trattieni(ist.carro, true);   // il corteo è già trattenuto
    const c = ist.carro != null ? carri.vicini(knight.stato.x, knight.stato.z, SCORTA.cerca).find((v) => v.id === ist.carro) : null;
    const nome = Incarichi.scortaTick(ist, { esito: ist.carro != null ? carri.esito(ist.carro) : null,
      metri: c ? c.verso.metri : Infinity, distanza: c ? c.distanza : Infinity }, ctx);
    if (nome) salvaOra();
    if (ist.carro != null && Incarichi.attivi.includes(ist)) legati.add(ist.carro);
  }
  for (const a of Incarichi.attivi) if (a.carro != null && a.trattenuto) legati.add(a.carro);
  for (const id of _carriTrattenuti) if (!legati.has(id)) carri.trattieni(id, false);
  _carriTrattenuti.clear();
  for (const id of legati) _carriTrattenuti.add(id);
}
// Voci di strada (carri3d.js, battute dei viandanti): metà delle volte una voce su un incarico offerto in un luogo vicino
// (fra 1 e 8 km), col nome del luogo se ce l'ha. Ogni voce una volta sola per luogo e incarico.
if (typeof Incarichi !== 'undefined') Incarichi.voceDiStrada = ({ x, z }) => {
  if (!incarichiAttivi() || !carta) return null;
  const cand = [...(carta.luoghi ?? []).map((l) => ({ l, info: luogoInfo(l) })),
    ...(carta.siti ?? []).filter((s) => s.tipo === 'villaggio').map((s) => ({ l: s, info: luogoInfo({ sito: s }) }))]
    .map((c) => ({ ...c, d: Math.hypot(c.l.x - x, c.l.z - z) })).filter((c) => c.d > 1000 && c.d < 8000).sort((a, b) => a.d - b.d);
  for (const { l, info, d } of cand) {
    const ctx = ctxIncarichi(info);
    for (const def of Object.values(Incarichi.catalogo)) {
      const k = 'strada:' + def.id + '@' + info.id;
      if (def.arco || !def.offerta?.voce || Incarichi.annunciati.includes(k) || !Incarichi.offribile(def, ctx)) continue;
      if (info.tipo === 'villaggio' && def.offerta.dove.luogo !== 'villaggio') continue;   // nei villaggi non ci sono tutte le porte
      Incarichi.annunciati.push(k);
      const dir = DIREZIONI[Math.round(((Math.atan2(l.x - x, -(l.z - z)) / (Math.PI * 2)) * 8 + 8)) % 8];
      const dove = nomeCompleto(l) ? `a ${nomeCompleto(l)}` : 'laggiù';
      return { testo: `«${voceIncarico(def, {}).replace(/\.$/, '')}: ${dove}, ${dir}, ${cammino(d)}.»` };   // senza nomi: il luogo lo dice la coda
    }
  }
  return null;
};
/**
 * La voce di un incarico offerto (segnalazione di G5/G6, 12/12/2026: uguale in ogni seme e in ogni Storia): il testo o una
 * delle sue varianti (offerta.voce.varianti, modelli di js/data/voci.js con {a|b} e i nomi dei dintorni), pescata dal
 * seme della partita senza ripetere (Voci.pesca), fra quelle che si possono dire con i valori `v` (Voci.puo).
 */
function voceIncarico(def, v) {
  const V = def.offerta.voce;
  if (typeof Voci === 'undefined') return V.testo;
  const modelli = [V.testo, ...(V.varianti ?? [])].filter((t) => Voci.puo(t, v));
  return Voci.componi(Voci.pesca('voce.incarico.' + def.id, modelli) ?? V.testo, v);
}
/** Consigli negli avvisi: un incarico aperto il cui tempo sta per finire (meno di mezza giornata). */
function consigliIncarichi() {
  if (!incarichiAttivi()) return [];
  return Incarichi.propositi().filter((r) => r.resta != null && r.resta < 720)
    .map((r) => ({ peso: 85, chi: 'Il diario', testo: `${r.titolo}: ${r.resta < 60 ? 'il tempo stringe' : `restano ${_durata(r.resta)}`}.` }));
}
let _rinunciaChiesta = null;               // incarico di cui si è chiesta la rinuncia (il secondo clic conferma)
/** Blocchi dei Propositi del diario: gli incarichi aperti (con la rinuncia), gli ultimi chiusi, la stima delle casate. */
/** Dove si trova il cavaliere nel mondo (metri), o null fuori dal mondo generato. */
const posCavaliere = () => (nelMondo() ? { x: scenaAttuale.cx + knight.stato.x, z: scenaAttuale.cz + knight.stato.z } : null);
/** Direzione e cammino da `pos` alla meta `m`: «qui» o «a nord-est, mezza giornata a piedi». */
function versoMeta(pos, m) {
  const d = Math.hypot(m.x - pos.x, m.z - pos.z);
  return d < 300 ? 'qui' : `${DIREZIONI[Math.round(((Math.atan2(m.x - pos.x, -(m.z - pos.z)) / (Math.PI * 2)) * 8 + 8)) % 8]}, ${cammino(d)}`;
}
const quantoResta = (r) => (r.resta == null ? '' : r.resta < 60 ? 'il tempo stringe' : `restano ${_durata(r.resta)}`);
// Segnalazione dell'utente (12/12/2026): arrivato al villaggio non capiva se era quello giusto. Ogni meta col suo nome.
const PORTE_NOMI = { cappella: 'la cappella', taverna: 'la taverna', stalla: 'la stalla', mercato: 'il mercato', palazzo: 'il palazzo',
  guaritore: 'il guaritore', saladarmi: 'la sala d\'armi', commissioni: 'il cortile', mulino: 'il mulino', casa: 'le case' };
/** Il luogo (della Carta) di un id di luogoInfo: 'l<n>' un luogo, 's<n>' un sito; o null. */
function luogoDaId(id) {
  if (typeof id !== 'string' || !carta) return null;
  const n = Number(id.slice(1));
  return id[0] === 'l' ? (carta.luoghi ?? []).find((l) => l.id === n) ?? null : id[0] === 's' ? (carta.siti ?? []).find((q) => q.id === n) ?? null : null;
}
/**
 * La meta di una tappa (ist, tid), col nome: { x, z, nome } («la pieve di Fontebassa», «Fontebassa», «la cappella di
 * Roccalba»), o null. La porta del borgo di partenza (dove: { porta, luogo: 'partenza' }) è il borgo di partenza.
 */
function metaConNome(ist, tid) {
  const t = Incarichi.tappa(ist, tid);
  if (!t) return null;
  let m = Incarichi.metaDi(ist, tid);
  if (!m && t.dove.porta && t.dove.luogo === 'partenza') { const p = partenzaLuogo(); m = p && { x: p.x, z: p.z, tipo: 'porta', id: 'l' + p.id }; }
  if (!m) return null;
  const luogo = t.dove.porta ? luogoDaId(m.id) : typeof m.id === 'number' ? (carta?.siti ?? []).find((q) => q.id === m.id) ?? null : luogoDaId(m.id);
  const nome = luogo ? nomeCompleto(luogo) ?? senzaNome(luogo) : null;
  let testo;
  if (t.dove.porta) testo = `${PORTE_NOMI[t.dove.porta] ?? t.dove.porta}${nome ? ' di ' + nome : ''}`;
  else if (t.dove.servizio) testo = `${PORTE_NOMI[t.dove.servizio] === 'la cappella' ? 'la pieve' : PORTE_NOMI[t.dove.servizio] ?? ''}${nome ? ' di ' + nome : ''}`;
  else {
    const d = luogo && !t.dove.porta && !t.dove.servizio ? metaDescritta(ist, tid, luogo) : null;
    if (d) return { x: m.x, z: m.z, nome: d.testo, luogo, descritta: true };
    testo = nome ?? (NOMI_SITI[m.tipo] ?? null);
  }
  return { x: m.x, z: m.z, nome: testo, luogo };
}
// Indicazioni descrittive (decisione dell'utente, 17/12/2026): dopo l'investitura una meta senza nome (un fienile, una
// capanna, un posto naturale…) si dice a parole come la direbbe chi la conosce (js/mondo/indicazioni.js) e non si segna
// sulla minimappa né sulla Carta finché non ci si arriva vicino (INDIC.vicino) o non si chiede la strada (all'oste, a
// pagamento). Nella Veglia resta il segno. Se la descrizione non basta a dire un solo posto, il segno resta.
const INDIC = { vicino: 300, chiedi: 20000, prezzo: 1 };
const _descrizioni = new WeakMap();
/** La descrizione della meta `sito` se si dice a parole e non si segna (ist, tid: la tappa), o null. */
function metaDescritta(ist, tid, sito) {
  if (Calendar.inVeglia || !carta || !sito || sito.x == null || nomeCompleto(sito) || ist.indicate?.includes(tid)) return null;
  let d = _descrizioni.get(sito);
  if (!d) { d = descriviMeta(carta, sito); _descrizioni.set(sito, d); }
  return d.unico ? d : null;
}
/** La meta (ist, tid) ora si sa dov'è: si segna sulla minimappa e sulla Carta (salvato con l'incarico). */
function segnaIndicata(ist, tid) { if (!(ist.indicate ??= []).includes(tid)) ist.indicate.push(tid); }
/** Le mete descritte e non ancora segnate degli incarichi in corso: [{ r, m, mc }]. */
function meteDaCercare() {
  if (!incarichiAttivi()) return [];
  const v = [];
  for (const r of Incarichi.propositi()) for (const m of r.mete) { const mc = metaConNome(r.ist, m.tid); if (mc?.descritta) v.push({ r, m, mc }); }
  return v;
}
/** All'oste (taverna dei borghi e osteria di crocevia), dopo l'investitura: chiedere la strada per le mete descritte. */
function opzioniStrada(tipo, luogo) {
  if (tipo !== 'taverna' || Calendar.inVeglia || !inStoria()) return [];
  const qui = luogo ? luogoInfo(luogo) : posCavaliere();
  const cerca = meteDaCercare();
  if (!cerca.length || !qui) return [];
  return [{ testo: `Chiedere la strada all'oste`, etichetta: `${INDIC.prezzo} oro`, disponibile: Knight.oro >= INDIC.prezzo, scegli: () => {
    const note = cerca.filter(({ mc }) => Math.hypot(mc.x - qui.x, mc.z - qui.z) < INDIC.chiedi);
    let testo;
    if (!note.length) testo = "L'oste ci pensa, poi scuote la testa: «Quel posto non lo conosco, cavaliere. Troppo lontano da qui.» Non vuole la moneta.";
    else {
      Knight.oro -= INDIC.prezzo;
      for (const { r, m } of note) segnaIndicata(r.ist, m.tid);
      _meteMappa.t = -Infinity;
      testo = `L'oste intasca la moneta e ti spiega la strada, con le mani sul banco: ${note.map(({ mc }) => mc.nome).join('; ')}. Ora la segni sulla tua mappa.`;
      annotaCronaca(`L'oste ti ha spiegato la strada: ${note.map(({ mc }) => mc.nome).join('; ')}.`);
      salvaOra();
    }
    cartaCronista.mostra({ titolo: "Chiedere la strada", testo, opzioni: [ESCI] });
  } }];
}
/** Le mete degli incarichi in corso per la minimappa ({ x, z, nome }), rifatte al più una volta al secondo. */
let _meteMappa = { t: -Infinity, v: [] };
function meteIncarichiMappa() {
  if (!incarichiAttivi()) return [];
  const ora = performance.now();
  if (ora - _meteMappa.t < 1000) return _meteMappa.v;
  const v = [];
  const pos = posCavaliere();
  for (const r of Incarichi.propositi()) for (const m of r.mete) {
    let mc = metaConNome(r.ist, m.tid);
    // Una meta descritta si segna quando ci si arriva vicino (e da allora resta segnata).
    if (mc?.descritta && pos && Math.hypot(mc.x - pos.x, mc.z - pos.z) < INDIC.vicino) { segnaIndicata(r.ist, m.tid); mc = metaConNome(r.ist, m.tid); }
    if (mc && !mc.descritta) v.push({ x: mc.x, z: mc.z, nome: mc.nome ?? r.titolo });
  }
  _meteMappa = { t: ora, v };
  return v;
}
/**
 * Un sito senza nome (frazioni, mulini, ovili…) detto rispetto al luogo con nome più vicino: «la frazione a nord-ovest di
 * Goldtor». Così la meta di un incarico ha sempre un nome da leggere sulla Carta, sulla minimappa e nei Propositi.
 */
const SITI_SENZA_NOME = { villaggio: 'la frazione', ovile: 'l\'ovile', mulino: 'il mulino', eremo: 'l\'eremo', rovina: 'le rovine', grotta: 'la grotta',
  ospizio: 'l\'ospizio', abbandonato: 'il villaggio abbandonato', sentinella: 'la torre', fantastico: 'il luogo strano', capanna: 'la capanna' };
function senzaNome(s) {
  if (!carta || s.x == null) return null;
  let meglio = null, dm = Infinity;
  for (const q of [...(carta.luoghi ?? []), ...(carta.siti ?? []).filter((v) => v.nome)]) {
    const n = nomeCompleto(q), d = Math.hypot(q.x - s.x, q.z - s.z);
    if (n && q !== s && d < dm) { dm = d; meglio = { n, q }; }
  }
  if (!meglio) return null;
  const dir = DIREZIONI[Math.round(((Math.atan2(s.x - meglio.q.x, -(s.z - meglio.q.z)) / (Math.PI * 2)) * 8 + 8)) % 8];
  return `${SITI_SENZA_NOME[s.tipo] ?? 'il posto'} ${dir} di ${meglio.n}`;
}
/** «la pieve di Fontebassa, a nord-est, a un'ora di cammino». */
function doveMeta(pos, mc) {
  if (!mc) return '';
  if (mc.descritta) return mc.nome;                  // a parole: niente verso dal cavaliere (lo direbbe il segno)
  const v = pos ? versoMeta(pos, mc) : '';
  return [mc.nome, v].filter(Boolean).join(', ');
}
/** Gli incarichi in corso in breve (avvisi e pagina sinistra del diario): titolo, la prima cosa da fare, dove, quanto resta. */
function riassuntoIncarichi() {
  if (!incarichiAttivi()) return [];
  const pos = posCavaliere();
  return Incarichi.propositi().map((r) => {
    const m = r.mete.find((x) => metaConNome(r.ist, x.tid)) ?? r.mete[0] ?? {};
    return { titolo: r.titolo, cosa: m.proposito ?? '', dove: m.tid ? doveMeta(pos, metaConNome(r.ist, m.tid)) : '', scadenza: quantoResta(r) };
  });
}
/** La pagina sinistra del diario, sotto la scheda: dove sei e gli incarichi in corso in breve. */
function diarioSinistra() {
  const pos = posCavaliere(), blocchi = [];
  if (pos) {
    const qui = luogoQui(pos.x, pos.z), nome = qui ? nomeDiLuogoNotizie(qui.id) : null, bioma = NOMI_BIOMI[biomaQui()];
    blocchi.push({ titolo: 'Dove sei', testo: nome ? `A ${nome}.` : bioma ? `Fuori dai luoghi abitati: ${bioma.toLowerCase()}.` : 'Fuori dai luoghi abitati.' });
  }
  const inc = riassuntoIncarichi();
  blocchi.push({ titolo: 'Incarichi in corso', voci: inc.map((r) => ({ segno: 'mezzo', nome: r.titolo, info: r.cosa,
    destra: [r.dove, r.scadenza].filter(Boolean).join(' · ') })), ...(inc.length ? {} : { testo: 'Nessuno, per ora.' }) });
  return blocchi;
}
function blocchiIncarichi() {
  if (!incarichiAttivi()) return [];
  const pos = posCavaliere();
  const blocchi = [];
  const aperti = Incarichi.propositi();
  if (aperti.length) {
    blocchi.push({ titolo: 'Incarichi', voci: aperti.flatMap((r) => r.mete.map((m, k) => ({
      segno: 'mezzo', nome: k ? '' : r.titolo, info: m.proposito,
      destra: [doveMeta(pos, metaConNome(r.ist, m.tid)) || null, m.ore === 'notte' ? 'di notte' : m.ore === 'giorno' ? 'di giorno' : m.ore === 'mezzogiorno' ? 'a mezzogiorno' : m.ore === 'sera' ? 'di sera' : null,
        !k ? quantoResta(r) : null].filter(Boolean).join(' · '),
    }))) });
    blocchi.push({ righe: aperti.filter((r) => !Incarichi.def(r.id)?.arco).map((r) => ({   // i capitoli d'arco non si rinunciano
      nome: r.titolo, info: _rinunciaChiesta === r.ist ? `Sicuro? Rinunciare ${r.rinuncia}.` : `Rinunciare ${r.rinuncia}`,
      azione: _rinunciaChiesta === r.ist ? 'Conferma' : 'Rinuncia',
      scegli: () => {
        if (_rinunciaChiesta !== r.ist) { _rinunciaChiesta = r.ist; diario.apri('propositi'); return; }
        _rinunciaChiesta = null;
        Incarichi.rinuncia(r.ist, ctxIncarichi(null));
        annotaCronaca(`Incarico lasciato: ${r.titolo}.`);
        salvaOra();
        diario.apri('propositi');
      },
    })) });
  }
  const chiusi = Incarichi.chiusi.slice(-3).reverse().map((c) => ({ c, d: Incarichi.def(c.id) })).filter((x) => x.d);
  if (chiusi.length) blocchi.push({ voci: chiusi.map(({ c, d }) => ({ segno: c.esito === 'riuscito' ? 'fatto' : 'ignoto', nome: d.titolo,
    destra: { riuscito: 'compiuto', rinunciato: 'lasciato', scaduto: 'tempo scaduto',
      annullato: c.motivo === 'cambiato' ? 'il mondo è cambiato' : 'strada impraticabile' }[c.esito] ?? 'fallito' })) });
  const stima = Knight.reputazione.filter((r) => r.id.startsWith('casata.') && r.val !== 0);
  if (stima.length) blocchi.push({ titolo: 'Le casate', righe: stima.map((r) => ({ nome: r.nome,
    destra: r.val >= 3 ? 'ti stima molto' : r.val > 0 ? 'ti stima' : r.val <= -3 ? 'ti è nemica' : 'diffida di te' })) });
  return blocchi;
}
function chiudiCronista() { cartaCronista.chiudi(); }

// ─── Combattimento nel riquadro (G1 passo 4, docs/COMBAT.md §9, interfaccia.js creaCombattimento) ─────────────────
// Mentre il riquadro è aperto la scena è ferma (come con la Carta del cronista); ogni Round confermato avanza il
// calendario dei suoi minuti (js/combat.js, minutiRound). Un effetto { type:'combat' } di un evento sospende l'evento:
// si gioca lo scontro e il ramo dell'esito (onWin, onFlee, …) si applica al ritorno. Nella Veglia a Salute 0 si sviene
// (Combat.svieni: ci si risveglia fuori dalla porta del borgo di partenza, curati, ore perse, senza l'oro); dopo
// l'investitura la morte è vera: schermata di morte, la partita Storia si cancella, si torna al menu. In Libera la
// schermata di morte permette anche di rialzarsi (è la modalità delle prove) e K apre una prova con un nemico a scelta.
const riquadroCombattimento = creaCombattimento({
  onApri: () => { cronista = true; tasti.clear(); if (_invitoPorta) _invitoPorta.hidden = true; },
  onChiudi: () => { cronista = null; tasti.clear(); salvaOra(); setTimeout(fineCartaIncarico, 0); setTimeout(controllaChiusuraViaggio, 0); },
});
let morteAperta = false;
const SCELTE_COMBATTIMENTO = {
  continua: { testo: 'Combattere', nota: 'un altro Round' },
  fuga: { testo: 'Tentare la fuga', nota: 'se fallisce, Slancio −2' },
  resa: { testo: 'Arrenderti' },
  parlamento: { testo: 'Chiedere parlamento', nota: 'una volta sola' },
  colpoDisperato: { testo: 'Colpo disperato', nota: 'Salute −8, Slancio +3' },
};
const ESITI_COMBATTIMENTO = {
  vittoria: { titolo: 'Vittoria', testo: 'L\'avversario cede il campo.', segno: 'piu' },
  sconfitta: { titolo: 'Sconfitta', testo: 'Sei battuto, ma vivo.', segno: 'meno' },
  stallo: { titolo: 'Nessuno prevale', testo: 'Vi separate senza un vincitore.' },
  fuga: { titolo: 'In salvo', testo: 'Hai trovato un varco e ti sei messo in salvo.' },
  resa: { titolo: 'Resa', testo: 'Hai gettato le armi.', segno: 'meno' },
  svenuto: { titolo: 'Svieni', testo: 'Le gambe cedono e il mondo si fa buio.', segno: 'meno' },
  morte: { titolo: 'Cadi', testo: 'Le forze ti abbandonano.', segno: 'meno' },
};
const pericoloDi = (sfida) => (sfida <= 9 ? 1 : sfida <= 11 ? 2 : sfida <= 13 ? 3 : sfida <= 15 ? 4 : 5);

/** Bioma della Carta sotto il cavaliere (codici World.BIOME: le affinità di terreno dei nemici); pianura altrove. */
function biomaQui() {
  if (!nelMondo() || !carta.bioma) return 1;
  const c0 = _camminoPronto ? camminoCarta.posizione : null;   // in viaggio sulla Carta: dove sta il segnalino
  if (c0) return biomaIn(c0.x, c0.z);
  const c = Math.floor((scenaAttuale.cx + knight.stato.x) / carta.cella), r = Math.floor((scenaAttuale.cz + knight.stato.z) / carta.cella);
  if (c < 0 || r < 0 || c >= carta.cols || r >= carta.rows) return 1;
  return carta.bioma[r * carta.cols + c] ?? 1;
}

/**
 * Gioca uno scontro nel riquadro. Ritorna { esito, round, minuti }: l'esito di Combat ('vittoria', 'sconfitta',
 * 'stallo', 'fuga', 'resa', 'morte') o 'svenuto' (Salute 0 con la regola della Veglia). Le conseguenze di svenimento e
 * morte le applica dopoLoScontro.
 */
function combatti({ enemy, terrain = null, veglia = Calendar.inVeglia, slancio = 0 }) {
  return new Promise((risolvi) => {
    if (cartaCronista.aperta) cartaCronista.chiudi();
    const st = Combat.start({ enemy, terrain: terrain ?? biomaQui(), knight: Knight });
    // un incontro a cui non si è sfuggiti comincia in svantaggio; anche chi è stremato dalla fame
    st.slancio = slancio + (Knight.statoFame() === 'stremato' ? -1 : 0);
    const cronaca = [];
    const e = st.enemy;
    const ridisegna = (fine = null) => riquadroCombattimento.mostra({
      titolo: `Scontro: ${e.nome}`,
      nota: `${Calendar.oraCanonica()} · ${NOMI_BIOMI[st.terrain] ?? 'terre ignote'} · ${st.minutiRound} minuti per Round`,
      cavaliere: { nome: Knight.nome, titolo: Knight.titolo, salute: Knight.salute, forza: Knight.forza, volonta: Knight.volonta,
        equip: Knight.equip, cavallo: Knight.isMounted() ? Knight.cavallo?.nome : null, seguito: Seguito.vista() },
      nemico: { nome: e.nome, tipo: e.tipo, categoria: e.categoria, numerosita: e.numerosita, descr: e.descr, pericolo: pericoloDi(e.sfida ?? 10) },
      round: st.round, roundMax: st.roundMax, minuti: st.round * st.minutiRound, slancio: st.slancio, soglia: Combat.SLANCIO_VITTORIA,
      cronaca,
      esito: fine ? ESITI_COMBATTIMENTO[fine] : null,
      opzioni: fine
        ? [{ testo: 'Continua', scegli: () => { riquadroCombattimento.chiudi(); risolvi(conclusione(fine)); } }]
        : Combat.scelteDisponibili(st).map((id) => {
          const s = SCELTE_COMBATTIMENTO[id] ?? { testo: id };
          const nota = id === 'resa' && e.accettaResa === false ? (e.tipo === 'umano' ? 'non concede quartiere' : 'una bestia non ha pietà') : s.nota;
          return { testo: s.testo, nota, scegli: () => scegli(id) };
        }),
    });
    // Dopo: il veleno e la prima battaglia (Knight.primaSangue, G1 passo 5: il primo scontro combattuto e sopravvissuto).
    // La riga nella cronaca del diario la scrive applicaConCombattimenti, dopo il ramo dell'esito (bottino compreso).
    const conclusione = (fine) => {
      const righe = Combat.dopoScontro(st, fine);
      let prima = false;
      if (!Knight.primaSangue && Combat.valeBattaglia(st, fine)) {
        Knight.primaSangue = prima = true;
        righe.push(inStoria() && Calendar.inVeglia ? 'È la tua prima battaglia: ne porterai il segno, e la cappella potrà accoglierti.'
          : 'È la tua prima battaglia.');
      }
      return { esito: fine, round: st.round, minuti: st.round * st.minutiRound, righe, messoInFuga: !!st.messoInFuga, nemico: e.nome, prima };
    };
    const scegli = (id) => {
      if (st.finito) return;
      const n0 = st.cronaca.length;
      Combat.step(st, id);
      const u = st.ultimo, nuove = st.cronaca.slice(n0);
      nuove.forEach((t, i) => cronaca.push({
        testo: t + (i === nuove.length - 1 && u.danno ? ` Salute −${u.danno}.` : ''),
        segno: u.delta > 0 ? 'piu' : u.delta < 0 ? 'meno' : '',
      }));
      ridisegna(st.finito ? Combat.esitoFinale(st.esito, { veglia }) : null);
    };
    ridisegna();
  });
}

/** Dopo uno scontro: svenimento (Veglia) o morte. true se hanno preso la scena (l'evento non prosegue). */
async function dopoLoScontro(esito, nemico = null) {
  if (esito === 'svenuto') {
    const r = Combat.svieni(Knight);
    annotaCronaca(`Ti risvegli nel borgo dopo ${Math.round(r.minuti / 60)} ore${r.oroPerso ? `, con ${r.oroPerso} oro in meno` : ''}.`);
    await risvegliaNelBorgo();
    const p = controllaGiornata();
    salvaOra();
    cartaCronista.mostra({
      titolo: 'Il risveglio',
      testo: 'Qualcuno ti ha trovato riverso a terra e ti ha riportato al borgo. Ti risvegli sulla paglia, con le ferite fasciate e la testa che pulsa.',
      righe: [`Sono passate circa ${Math.round(r.minuti / 60)} ore.`,
        r.oroPerso ? `La borsa è più leggera: ${r.oroPerso} oro perduti mentre giacevi.` : 'Non avevi oro addosso: almeno quello non l\'hai perso.',
        `Salute ${Math.round(Knight.salute.cur)}.`, ...p.testi],
      opzioni: [ESCI],
    });
    return true;
  }
  if (esito === 'morte') { mostraLaMorte({ causa: 'scontro', nemico }); return true; }
  return false;
}

/** Svenimento: il cavaliere torna fuori dalla porta del borgo di partenza (cambiando Scena se è lontano). */
async function risvegliaNelBorgo() {
  const sito = carta?.luoghi?.find((l) => l.partenza);
  if (!sito || !nelMondo()) return;
  const p = partenzaDelSito(sito), half = terrain.size / 2;
  let lx = sito.x + p.x - scenaAttuale.cx, lz = sito.z + p.z - scenaAttuale.cz;
  if (Math.max(Math.abs(lx), Math.abs(lz)) >= half - 5) {
    await caricaScena({ tipo: 'mondo', cx: sito.x, cz: sito.z });
    lx = p.x; lz = p.z;
  }
  posizionaCavaliere(lx - scostamento.x, lz - scostamento.z, p.direzione);
}

/**
 * Fine partita (EARLY_GAME.md §6). Dopo l'investitura, in Storia, la morte chiude la partita: la pagina dice come, dove e
 * quando, il rango, i giorni vissuti, la casata servita e qualche riga della cronaca; il salvataggio si cancella e
 * l'identità della partita entra nel cimitero (Save.chiudiPartita), così nemmeno un file scaricato prima la riapre.
 * Nella Veglia non si arriva qui (si sviene); in Libera la stessa pagina permette di rialzarsi.
 * `anteprima`: ?morte= fuori dalla Storia, per vedere la pagina della Storia senza toccare alcun salvataggio.
 */
const CAUSE_MORTE = {
  scontro: (n) => n ? `cade per mano di ${n.charAt(0).toLowerCase() + n.slice(1)}` : 'cade in combattimento',
  fame: () => 'muore di stenti, vinto dalla fame',
  ferite: () => 'muore delle sue ferite',
};
function dettagliMorte() {
  const giorni = 1 + Math.floor(Calendar.passiTotali / CALENDAR.PASSI_PER_GIORNO);
  let dove = null;
  if (carta && knight && scenaAttuale?.tipo === 'mondo') {
    const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
    const vicini = [...(carta.luoghi ?? []), ...(carta.siti ?? [])].filter((q) => q.nome)
      .map((q) => ({ q, d: Math.hypot(q.x - x, q.z - z) })).sort((a, b) => a.d - b.d);
    const v = vicini[0];
    const a = (n) => (/^[aeiouAEIOU]/.test(n) ? 'ad ' : 'a ') + n;
    if (v && v.d < 400) dove = a(v.q.nome);
    else if (v && v.d < 3000) dove = `nei pressi di ${v.q.nome}`;
    const c = casataDi(x, z);
    if (c) dove = `${dove ? dove + ', ' : ''}nelle terre della ${c.nome}`;
    if (!dove) dove = `in ${(NOMI_BIOMI[biomaQui()] ?? 'aperta campagna').toLowerCase()}`;
  } else if (TAVULLIA) dove = 'a Tavullia';
  const casata = Knight.via === 'giurata' ? casate?.perId.get(Knight.signore)?.nome ?? null : null;
  const notevoli = /^(Prima battaglia|Incarico compiuto|Investitura|Giuri fedeltà|La .* ti riconosce)/;
  const tutte = Knight.cronaca.map((c) => c.testo ?? String(c));
  const imprese = tutte.filter((t) => notevoli.test(t));
  const scelte = [...new Set([...imprese.slice(-4), ...tutte.slice(-3)])].slice(-6);
  const compiuti = (Incarichi?.chiusi ?? []).filter((c) => c.esito === 'riuscito').length;
  return { giorni, dove, casata, cronaca: scelte, compiuti };
}
function mostraLaMorte({ causa = 'scontro', nemico = null, anteprima = false } = {}) {
  const storia = inStoria() || anteprima;
  if (inStoria() && !anteprima) scriviAlbo('morte');   // G6: fama finale nell'albo dei cavalieri
  if (inStoria()) { nonSalvare = true; Save.chiudiPartita(); }
  if (storia && !anteprima) libroFine('La morte', `Qui finisce la cronaca: ${Knight.nome} ${(CAUSE_MORTE[causa] ?? CAUSE_MORTE.scontro)(nemico)}.`);
  morteAperta = true; cronista = true; tasti.clear();
  const d = dettagliMorte();
  const quando = Calendar.inVeglia ? `nel giorno ${Calendar.giornoVeglia} della Veglia` : `al ${Calendar.formatEsteso()}`;
  const come = (CAUSE_MORTE[causa] ?? CAUSE_MORTE.scontro)(nemico);
  const s = mostraMorte({
    titolo: 'Qui finisce la cronaca',
    testo: `${Knight.titolo} ${Knight.nome} ${come}${d.dove ? ` ${d.dove}` : ''}, all'ora di ${Calendar.oraCanonica()}, ${quando}. `
      + 'Il vento copre le sue ultime parole; i cronisti ne scriveranno poche righe.',
    tabella: [
      ['Rango raggiunto', Knight.rangoNome()],
      ['Giorni vissuti', `${d.giorni}`],
      ...(typeof Archi !== 'undefined' && storia ? [['Età', `${Archi.anni(giornoDiGioco())} anni`]] : []),
      ['Casata servita', d.casata ?? (Knight.via === 'ventura' ? 'nessuna: cavaliere di ventura' : 'nessuna')],
      ['Incarichi compiuti', `${d.compiuti}`],
      ['Onore', `${Math.round(Knight.onore ?? 0)}`],
    ],
    cronaca: anteprima && !d.cronaca.length ? ['(esempio) Prima battaglia: lupo, vittoria, Salute −12.', '(esempio) Una riga dal diario del cavaliere.'] : d.cronaca,
    righe: [...righeDelNome(), ...righeDellaFama(), ...anteprima ? ['Anteprima (?morte): nessun salvataggio è stato toccato.']
      : storia && Save.infoRiserva(Save.mondo) ? ['La storia è chiusa. Fase di prova: puoi riprenderla una volta sola dall\'ultimo salvataggio («Riprendi (prova)», anche dal menu).']
      : storia ? ['La storia è chiusa: il salvataggio è cancellato e questo cavaliere non si riprende, nemmeno da un file scaricato prima.']
        : ['Modalità Libera: puoi rialzarti e continuare le prove.']],
    opzioni: [
      ...(storia ? [] : [{ testo: 'Rialzarti (Libera)', scegli: () => {
        Knight.salute.cur = Math.max(Knight.salute.cur, Math.round(Knight.salute.max / 2));
        s.chiudi(); morteAperta = false; cronista = null; salvaOra();
      } }]),
      ...(storia && !anteprima && Save.infoRiserva(Save.mondo) ? [{ testo: 'Riprendi (prova)', scegli: () => riprendiDiProva() }] : []),
      ...(anteprima && Save.RISERVA_DI_PROVA ? [{ testo: 'Riprendi (prova)', scegli: () => messaggio('Anteprima: nessuna copia di riserva da riprendere.') }] : []),
      ...(storia && !anteprima && typeof Libro !== 'undefined' && Libro.capitoli.length ? [{ testo: 'Leggi il libro', scegli: () => mostraLibro() }] : []),
      ...(storia ? [{ testo: 'Nuova storia', scegli: () => nuovaStoria() }] : []),
      { testo: 'Torna al menu', scegli: () => tornaAlMenu() },
    ],
  });
}

/** «Riprendi (prova)»: la copia di riserva, una volta sola, dichiarata come ripresa di prova (Save.RISERVA_DI_PROVA). */
function riprendiDiProva() {
  if (!window.confirm('Ripresa di prova: la Storia riparte dall\'ultimo salvataggio prima della morte. Si può fare una volta sola: '
    + 'se il cavaliere muore di nuovo, la storia si chiude per sempre. Continuare?')) return;
  if (!Save.riprendiRiserva(Save.mondo)) { messaggio('La copia di riserva non c\'è più.'); return; }
  const url = new URL(window.location.href);
  for (const k of ['seme', 'terreno', 'libera', 'carta', 'centro', 'visita', 'morte', 'rango']) url.searchParams.delete(k);
  url.searchParams.set('storia', '');
  window.location.replace(url);
}

/** «Nuova storia» dalla fine partita: una partita Storia nuova (seme e nome a caso), senza passare dal menu. */
function nuovaStoria() {
  nonSalvare = true;
  Save.stopAutosave();
  const url = new URL(window.location.href);
  for (const k of ['seme', 'terreno', 'libera', 'carta', 'mondo', 'centro', 'visita', 'morte', 'rango']) url.searchParams.delete(k);
  // In anteprima (?morte) una Storia salvata c'è ancora: si va al menu, che non la riprende senza chiederlo.
  if (Save.infoPartita('storia')) { tornaAlMenu(); return; }
  url.searchParams.set('storia', '');
  window.location.replace(url);
}

// ─── G6: archi narrativi e titoli emergenti (js/archi.js, docs/ARCHI.md) ─────────────────────────────────────────
// Qui solo i ponti col mondo: il luogo delle gesta, il contesto del controllo di ogni secondo, le pagine di epilogo.
// Il RITIRO volontario (confermato dall'utente il 4/12/2026) e la fine naturale dell'età (dai 55 anni) chiudono la Storia
// con l'epilogo: resta nel menu in sola lettura. Fama finale nell'albo dei cavalieri (localStorage 'knightdawn.albo').
/** Il luogo delle gesta: il borgo, il villaggio o il sito con nome più vicino entro 3 km, o null. */
function luogoDelleGesta() {
  if (TAVULLIA && scenaAttuale?.tipo !== 'mondo') return 'Tavullia';
  if (!carta || !knight || scenaAttuale?.tipo !== 'mondo') return null;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  let meglio = null, dMin = 3000;
  for (const q of [...(carta.luoghi ?? []), ...(carta.siti ?? [])]) {
    if (!q.nome) continue;
    const d = Math.hypot(q.x - x, q.z - z);
    if (d < dMin) { dMin = d; meglio = q.nome; }
  }
  return meglio;
}
if (typeof Archi !== 'undefined') Archi.dove = luogoDelleGesta;
/** Un luogo per l'origine di un capitolo: 'partenza' | 'signore' | 'l<n>' | 's<n>' (formato di luogoInfo), o null. */
function luogoDellArco(spec) {
  if (!carta) return null;
  if (spec === 'partenza') return luogoInfo(partenzaLuogo());
  if (spec === 'signore') {
    const sede = Knight.via === 'giurata' ? casate?.perId.get(Knight.signore)?.sede : null;
    const l = sede != null ? (carta.luoghi ?? []).find((q) => q.id === sede) : null;
    return l ? luogoInfo(l) : null;
  }
  const n = /^([ls])(\d+)$/.exec(String(spec));
  if (!n) return null;
  const q = n[1] === 'l' ? (carta.luoghi ?? []).find((l) => l.id === +n[2]) : (carta.siti ?? []).find((s) => s.id === +n[2]);
  return q ? luogoInfo(n[1] === 'l' ? q : { sito: q }) : null;
}
function contestoArchi() {
  const nelM = carta && knight && scenaAttuale?.tipo === 'mondo';
  const x = nelM ? scenaAttuale.cx + knight.stato.x : 0, z = nelM ? scenaAttuale.cz + knight.stato.z : 0;
  return {
    oggi: giornoDiGioco(), knight: Knight, luogoQui: nelM ? luogoQui(x, z) : null, storia: inStoria(),
    seguito: typeof Seguito !== 'undefined' ? Seguito.conTe().length : 0,
    nomeLuogo: (id) => nomeDiLuogoNotizie(id), nomeCasata: (id) => nomeDiFazione(id),
    stima: (c) => { const id = c === 'signore' ? Knight.signore : casataPartenza()?.id; return id ? Knight.repDi(id) : null; },
    risolviLuogo: (spec) => luogoDellArco(spec),
    luogoVicino: () => {
      if (!nelM) return luogoInfo(partenzaLuogo());
      const l = [...(carta.luoghi ?? [])].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
      return l ? luogoInfo(l) : null;
    },
    ctxIncarichi: (origine) => ctxIncarichi(origine),
  };
}
/** Ogni secondo: gesta, titolo, capitoli dell'arco. */
function controllaArchi() {
  if (typeof Archi === 'undefined' || !knight || morteAperta) return;
  const r = Archi.controlla(contestoArchi());
  for (const t of r.cronaca) annotaCronaca(t);
  for (const t of r.avvisi) { annotaCronaca(t); annotaNotizia({ tipo: 'voce', tag: 'titolo', chi: 'Nelle taverne', testo: t }); }
  for (const a of r.annunci) annotaNotizia({ tipo: 'lettera', tag: 'arco', chi: a.titolo, titolo: a.titolo, testo: a.testo });
  if (r.cronaca.length || r.avvisi.length || r.annunci.length || r.epilogo) salvaOra();
  if (r.fine && inStoria()) {                          // l'età: la vita d'armi finisce (epilogo come il ritiro)
    diario.chiudi?.(); cartaCronista.chiudi?.();
    Archi.ritira(giornoDiGioco(), 'vecchiaia');
    annotaCronaca(`A ${r.fine.anni} anni ${Knight.nome} appende la spada al chiodo: il braccio non è più quello di una volta.`);
    salvaOra();
    mostraEpilogo({ ritiro: true });
  } else if (r.epilogo) mostraEpilogo(r.epilogo);
}
// ─── G6 · Il Libro delle Cronache (js/libro.js, js/data/libro.js, docs/ARCHI.md §7) ─────────────────────────────────
// Il libro raccoglie gli appunti mentre si gioca e scrive un capitolo a ogni fine Tempo. Qui solo i collegamenti: i fatti
// del mondo quando il cavaliere li viene a sapere (riceviNotizia, anni di quiete), e ogni secondo i cambiamenti della sua
// vita (giuramenti, titoli, incarichi importanti, seguito, covi, stima, svolte), letti per differenza da `Libro.oss`.
// Solo in Storia, dopo la Veglia. Le imprese minori non entrano (decisione dell'utente, 6/12/2026).
const libroAttivo = () => typeof Libro !== 'undefined' && inStoria() && cronacaAttiva() && !!casate && !!casateBase && !Calendar.inVeglia;
/** Il Tempo per il libro: giorno di gioco, indice del Tempo dall'inizio del conto, Luce ed Era. */
function tempoLibro() {
  const n = Math.max(0, Calendar.passiTotali - Calendar.inizio);
  return { giorno: giornoDiGioco(), ti: Math.floor(n / CALENDAR.PASSI_PER_PARTE), lu: Calendar.luce, er: Calendar.era };
}
/** Il giorno di gioco di un fatto della cronaca (come lo tiene News: passo; o giorno della cronaca). */
const giornoDelFatto = (f) => Math.floor((Number.isFinite(f.passo) ? f.passo : cronacaPasso0 + (f.giorno ?? 0) * CALENDAR.PASSI_PER_GIORNO) / CALENDAR.PASSI_PER_GIORNO);
/** Il nome del luogo abitato più vicino al cavaliere (per gli appunti), o null. */
function luogoDelLibro() {
  if (!nelMondo() || !knight) return null;
  return nomeDiLuogoNotizie(luogoNotizieVicino(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z)) ?? null;
}
/** Una notizia saputa (certa o voce) → appunto del libro. `certa`: forza la certezza (anni di quiete). */
function libroNotizia(n, certa = false) {
  if (!libroAttivo() || !n?.fatto || !Libro.capitoli.length) return;
  const f = n.fatto, g = giornoDelFatto(f);
  const unione = f.tipo === 'unione.sciolta' ? nomeDiFazione(f.dati?.unione) : null;
  Libro.annota(Libro.daFatto(f, { voce: !certa && n.certezza !== 'certa', tardi: g < (Libro.aperto?.da ?? 0), unione, g }));
}
/** Lo stato del regno per il capitolo d'apertura (o per «Prima di queste pagine»). */
function libroFotografia() {
  const vive = casate.casate.filter((c) => c.viva !== false && c.classe !== 'citta');
  const id = (x) => (String(x).startsWith('unione') ? casate.unione?.(x)?.capo ?? null : x);
  const sig = Knight.via === 'giurata' ? Knight.signore : null;
  return {
    casate: vive.map((c) => ({ id: c.id, r: c.rocche?.length ?? 0, l: c.nomeSede, s: c.signore?.nome, tit: c.signore?.titolo })),
    guerre: (casate.guerre ?? []).map((w) => [w.a?.[0], w.b?.[0]]).filter(([a, b]) => a && b),
    alleanze: (casate.alleanze ?? []).map((a) => [id(a.a), id(a.b)]).filter(([a, b]) => a && b && a !== b && Libro.casate[a] && Libro.casate[b]),
    nemici: [], unioni: (casate.unioni ?? []).map((u) => u.nome).filter(Boolean),
    cav: { eta: Archi.anni(giornoDiGioco()), l: partenzaLuogo()?.nome ?? casataPartenzaSede(), a: casataPartenza()?.id ?? null, via: Knight.via, sig },
  };
}
const casataPartenzaSede = () => casate?.casate.find((x) => x.partenza)?.nomeSede ?? null;
const LIBRO_STIMA = { 'nemico giurato': 'un nemico giurato', ostile: 'un nemico', diffidente: 'uno di cui diffidare', stimato: 'un uomo stimato',
  amico: 'un amico', campione: 'il loro campione' };
const LIBRO_FAMA = [[85, 'ben oltre i confini della regione'], [65, 'in tutti i borghi della regione'], [40, 'in mezza regione'], [20, 'nei villaggi d\'attorno']];
/** Ciò che il libro ha già visto della vita del cavaliere (per annotare solo i cambiamenti). */
function libroOsserva() {
  const g = Archi.gesta ?? Archi.vuote(), vinti = Object.values(g.tipi ?? {}).reduce((s, t) => s + (t.vinti ?? 0), 0);
  const cat = (c) => g.categorie?.[c] ?? { vinti: 0, persi: 0 };
  return {
    via: Knight.via, sig: Knight.signore ?? null, tit: Archi.titolo?.testo ?? null, anni: Archi.anni(giornoDiGioco()),
    chiusi: Incarichi.chiusi.length, ex: (Seguito.ex ?? []).map((e) => `${e.id}|${e.giorno}|${e.come}`),
    comp: Seguito.compagni.map((c) => c.id), covi: Seguito.covi.map((c) => c.id),
    stima: Object.fromEntries(Knight.reputazione.map((r) => [r.id, gradoDi(r.val).nome])),
    vinti, mitici: g.tipi?.mitico?.vinti ?? 0, campoV: cat('battaglia').vinti ?? 0, campoP: cat('battaglia').persi ?? 0,
    ferito: Knight.salute.cur < Knight.salute.max * 0.15, cav: !!Knight.cavallo,
    scontri: Object.values(g.esiti ?? {}).reduce((x, y) => x + y, 0),
  };
}
/** Il proemio: la prima pagina del libro, solo nelle Storie nuove, all'inizio della Veglia; si apre da sola una volta. */
function libroProemio() {
  if (typeof Libro === 'undefined' || !inStoria() || !Calendar.inVeglia || Libro.capitoli.length || Libro.daConvertire
    || !casateBase || !knight || morteAperta || cronista) return;
  Libro.reset(carta?.seme ?? 0, Knight.nome);
  for (const c of casateBase.casate) Libro.registraCasata(c.id, c.cognome, c.soprannome?.testo);
  const ord = ['Prima', 'Seconda', 'Terza', 'Quarta', 'Quinta', 'Sesta', 'Settima', 'Ottava', 'Nona', 'Decima'];
  Libro.proemio({ nome: Knight.nome, eta: Archi.anni(giornoDiGioco()), borgo: partenzaLuogo()?.nome ?? casataPartenzaSede(),
    a: casataPartenza()?.id ?? null, tempo: Calendar.nomeParte(), luce: Calendar.nomeLuce(), era: ord[Calendar.era - 1] ?? `${Calendar.era}ª`,
    giorno: Calendar.giornoVeglia }, { giorno: giornoDiGioco(), ti: 0, lu: Calendar.luce, er: Calendar.era });
  salvaOra();
  mostraLibro(0);
}
/** Ogni secondo (con gli archi): avvia il libro, annota i cambiamenti, chiude i capitoli a fine Tempo. */
function libroControlla() {
  libroProemio();
  if (!libroAttivo() || morteAperta) return;
  const T = tempoLibro();
  if (!Libro.capitoli.some((c) => c.tipo === 'apertura' || c.tipo === 'prima')) {
    const prima = Libro.daConvertire && T.giorno - Math.floor(Calendar.inizio / CALENDAR.PASSI_PER_GIORNO) > 2;
    if (!Libro.capitoli.length) Libro.reset(carta?.seme ?? 0, Knight.nome);   // il proemio, se c'è, resta
    Libro.nome = Knight.nome;
    for (const c of casateBase.casate) Libro.registraCasata(c.id, c.cognome, c.soprannome?.testo);
    if (prima) {                                         // salvataggio di prima del Libro: ciò che si sapeva già
      for (const x of News.notizieDelCavaliere?.().reverse() ?? []) libroNotizia({ fatto: x.fatto, certezza: x.certezza });
      if (Knight.via === 'giurata' && Knight.signore) Libro.annota({ t: 'giura', g: T.giorno, a: Knight.signore });
      if (Archi.titolo?.testo) Libro.annota({ t: 'titolo', g: T.giorno, n: Archi.titolo.testo });
    }
    Libro.apri(libroFotografia(), T, prima ? 'prima' : 'apertura');
    Libro.ti = T.ti; Libro.oss = libroOsserva();
    salvaOra();
    return;
  }
  const o = Libro.oss ?? libroOsserva(), ora = libroOsserva(), g = T.giorno, l = luogoDelLibro();
  if (ora.via === 'giurata' && ora.sig && ora.sig !== o.sig) Libro.annota({ t: 'giura', g, a: ora.sig, l });
  if (o.sig && (ora.sig !== o.sig || ora.via !== 'giurata') && o.via === 'giurata') Libro.annota({ t: 'scioglie', g, a: o.sig });
  if (ora.tit && ora.tit !== o.tit) Libro.annota({ t: 'titolo', g, n: ora.tit, l });
  if (ora.anni > o.anni) Libro.annota({ t: 'eta', g, n: ora.anni });
  for (const c of Incarichi.chiusi.slice(o.chiusi)) {
    const def = Incarichi.def(c.id);
    if (!def || !/^(riuscito|fallito)$/.test(c.esito)) continue;
    if (def.arco) { Libro.annota({ t: 'arco', g, n: def.titolo, e: c.esito }); continue; }
    Libro.annota({ t: 'incarico', g, i: def.id, n: def.titolo, e: c.esito, l: nomeDiLuogoNotizie(c.luogo) ?? l,
      w: Libro.pesoIncarico(def), ...(c.committente ? { a: c.committente } : {}) });
  }
  for (const c of Seguito.compagni.filter((x) => !o.comp.includes(x.id)))
    Libro.annota({ t: 'compagno', g, e: 'entra', n: c.nome, m: c.tipo, l });
  for (const e of (Seguito.ex ?? []).filter((x) => !o.ex.includes(`${x.id}|${x.giorno}|${x.come}`)))
    if (e.come !== 'quiete') Libro.annota({ t: 'compagno', g, e: e.come === 'morte' ? 'muore' : 'esce', n: e.nome, l });
  for (const c of Seguito.covi.filter((x) => !o.covi.includes(x.id))) Libro.annota({ t: 'covo', g, e: 'preso', l: c.nome || l });
  for (const id of o.covi.filter((x) => !ora.covi.includes(x))) Libro.annota({ t: 'covo', g, e: 'perso', l });
  for (const [id, grado] of Object.entries(ora.stima)) {
    const prima = o.stima[id] ?? 'sconosciuto';
    if (grado === prima || !LIBRO_STIMA[grado] || !Libro.casate[id]) continue;
    const ordine = REPUTAZIONE.gradi.map(([, n]) => n);
    Libro.annota({ t: 'stima', g, a: id, v: ordine.indexOf(grado) > ordine.indexOf(prima) ? 1 : -1, n: LIBRO_STIMA[grado] });
  }
  // Le svolte: la prima vittoria da cavaliere, una creatura di leggenda, una ferita grave, il cavallo perduto, il campo.
  const ultimo = Archi.gesta?.ultimo ?? null;
  if (o.vinti === 0 && ora.vinti > 0) Libro.annota({ t: 'svolta', g, e: 'prima', k: ultimo, l });
  if (ora.mitici > o.mitici) Libro.annota({ t: 'svolta', g, e: 'mitico', k: ultimo, l });
  ora.gs = ora.scontri > (o.scontri ?? 0) ? g : o.gs ?? null;      // il giorno dell'ultimo scontro: la ferita viene da lì, non dalla fame
  if (ora.ferito && !o.ferito && ora.gs === g) Libro.annota({ t: 'svolta', g, e: 'ferita', k: ultimo, l });
  if (o.cav && !ora.cav && !Seguito.covi.some((c) => c.cavallo)) Libro.annota({ t: 'svolta', g, e: 'cavallo', l });
  if (ora.campoV > o.campoV || ora.campoP > o.campoP) {
    const mia = (Knight.via === 'giurata' && Knight.signore) || casataPartenza()?.id;
    const w = (casate.guerre ?? []).find((x) => x.a.includes(mia) || x.b.includes(mia));
    if (w) Libro.annota({ t: 'campo', g, e: w.assedio ? 'assedio' : 'battaglia', a: mia, b: w.a.includes(mia) ? w.b[0] : w.a[0], l, v: ora.campoV > o.campoV ? 1 : 0 });
  }
  Libro.oss = ora;
  // Fine di un Tempo: la fama (una riga se è salita di grado), poi il capitolo.
  if (T.ti > Libro.ti) {
    const fama = Archi.scalaFama(Archi.puntiFama(contestoArchi()));
    const grado = LIBRO_FAMA.find(([s]) => fama >= s);
    if (grado && grado[1] !== Libro.oss.fama) { Libro.annota({ t: 'fama', g, n: grado[1] }); Libro.oss.fama = grado[1]; }
    let cap = null;
    for (let ti = Libro.ti; ti < T.ti && ti < Libro.ti + 8; ti++) cap = Libro.fineTempo({ ...T, ti }) ?? cap;
    Libro.ti = T.ti;
    if (cap) annotaCronaca('Il cronista ha scritto un nuovo capitolo nel Libro delle Cronache (diario, alla voce Libro).');
    salvaOra();
  }
}
/** Gli anni di quiete: un capitolo solo. */
function libroQuiete(anni) {
  if (!libroAttivo() || !Libro.capitoli.length) return;
  const T = tempoLibro();
  Libro.annota({ t: 'quiete', g: T.giorno, n: Math.max(1, Math.round(anni)) });
  Libro.chiudi('quiete', T);
  Libro.ti = T.ti; Libro.oss = libroOsserva();
}
/** La fine della Storia (ritiro, vecchiaia, morte): l'ultimo capitolo. */
function libroFine(titolo, testo) {
  if (!libroAttivo() || !Libro.capitoli.length || Libro.capitoli.at(-1)?.tipo === 'fine') return;
  Libro.chiudi('fine', tempoLibro(), { titolo, testo });
}
/** La sezione «Libro» del diario: il frontespizio, poi i capitoli dal più recente. */
function libroSezione() {
  const fr = typeof Libro !== 'undefined' ? Libro.frontespizio() : { titolo: 'Il Libro delle Cronache', sotto: '' };
  if (typeof Libro === 'undefined' || !Libro.capitoli.length)
    return { titolo: fr.titolo, blocchi: [{ testo: inStoria() ? 'Il cronista comincerà a scrivere quando finirà la Veglia.' : 'Il libro si scrive solo in Storia.' }] };
  const blocchi = [];
  for (let i = Libro.capitoli.length - 1; i >= 0; i--) {
    const t = Libro.testo(i);
    blocchi.push({ titolo: t.titolo, nota: [t.sottotitolo, t.rubrica].filter(Boolean).join(' — '), paragrafi: t.paragrafi });
  }
  return { titolo: fr.titolo, sottotitolo: `${fr.sotto} · dal capitolo più recente`, blocchi };
}
/** Il libro intero in una pagina (dall'epilogo e dalla morte), o un capitolo solo (`solo`: il proemio, a inizio Storia,
 *  con il gioco fermo finché non si chiude). */
function mostraLibro(solo = null) {
  if (typeof Libro === 'undefined' || !Libro.capitoli.length) return;
  const capitoli = solo == null ? Libro.capitoli.map((c, i) => i) : [solo];
  const fermo = solo != null && !cronista;
  if (fermo) { cronista = true; tasti.clear(); }
  const fr = Libro.frontespizio(), esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = document.createElement('div');
  el.className = 'libro-cronache';
  el.innerHTML = `<div class="foglio"><h1>${esc(fr.titolo)}</h1><div class="sotto">${esc(fr.sotto)}</div>`
    + capitoli.map((i) => { const t = Libro.testo(i); return `<h2>${esc(t.titolo)}</h2><div class="nota">${esc(t.sottotitolo)}${t.rubrica ? `<br><i>${esc(t.rubrica)}</i>` : ''}</div>`
      + t.paragrafi.map((p) => `<p>${esc(p)}</p>`).join(''); }).join('')
    + '<button type="button">Chiudi il libro</button></div>';
  const chiudi = () => { el.remove(); window.removeEventListener('keydown', tasto, true); if (fermo) { cronista = null; tasti.clear(); } };
  const tasto = (e) => { if (e.code === 'Escape' || e.code === 'Enter') { e.preventDefault(); e.stopPropagation(); chiudi(); } };
  el.querySelector('button').addEventListener('click', chiudi);
  window.addEventListener('keydown', tasto, true);
  document.body.appendChild(el);
}
/** L'albo dei cavalieri (in questo browser): la fama finale di ogni Storia chiusa, confrontabile fra partite. */
function scriviAlbo(causa) {
  if (!inStoria() || typeof Archi === 'undefined') return;
  try {
    const albo = Archi.convertiAlbo(JSON.parse(localStorage.getItem('knightdawn.albo') || '[]')).filter((v) => v.partita !== Save.partita);
    albo.push({ ...Archi.voceAlbo({ knight: Knight, oggi: giornoDiGioco(), data: new Date().toISOString(),
      nomeCasata: (id) => nomeDiFazione(id) }, causa), partita: Save.partita });
    localStorage.setItem('knightdawn.albo', JSON.stringify(albo.slice(-30)));
  } catch { /* senza localStorage l'albo non c'è */ }
}
/** Righe di età e fama per le pagine finali. */
function righeDellaFama() {
  if (typeof Archi === 'undefined' || !inStoria()) return [];
  const f = Archi.fama({ knight: Knight, oggi: giornoDiGioco(), nomeCasata: (id) => nomeDiFazione(id) });
  return [`Il giudizio dei cronisti: ${f.parole} (fama ${f.voto} su 100).`];
}
/** Righe del titolo per le pagine di fine partita ed epilogo: «Lo chiamavano …», «prima ancora: …», l'arco. */
function righeDelNome() {
  if (typeof Archi === 'undefined') return [];
  const out = [], n = Archi.nome(), prima = Archi.storiaTitoli.map((t) => t.testo).filter((t) => t !== n);
  if (n) out.push(`Lo chiamavano ${n}${prima.length ? `; prima ancora, ${prima.slice(-2).join(', poi ')}` : ''}.`);
  const a = Archi.arcoTesto();
  if (a) out.push(`${a}.`);
  return out;
}
/** Il ritiro si può chiedere adesso? Storia, dopo l'investitura, in Sandbox o ad arco finito. */
function ritiroPossibile() {
  return inStoria() && !Calendar.inVeglia && typeof Archi !== 'undefined' && Archi.puoRitirarsi(Knight) && !morteAperta;
}
/** Ritirarsi (dal diario o da un luogo amico): con conferma, la Storia si chiude e resta da rileggere. */
function chiediRitiro() {
  if (!ritiroPossibile()) return;
  if (!window.confirm(`Ritirare ${Knight.nome} dalla vita d'armi? La Storia si chiude con il suo epilogo: resta nel menu da rileggere, `
    + 'ma non si gioca più.')) return;
  diario.chiudi?.();
  cartaCronista.chiudi?.();
  Archi.ritira(giornoDiGioco());
  annotaCronaca(`${Knight.nome} appende la spada al chiodo.`);
  salvaOra();
  mostraEpilogo({ ritiro: true });
}
/**
 * Pagina di epilogo (come la fine partita): arco compiuto o fallito (con «Continua»), o ritiro (la Storia si chiude:
 * niente più salvataggi; `rilettura` quando la si riapre dal menu).
 */
function mostraEpilogo({ ritiro = false, rilettura = false, esito = 'compiuto', titolo = '', testo = '' } = {}) {
  morteAperta = true; cronista = true; tasti.clear();
  if (ritiro) { nonSalvare = true; Save.stopAutosave(); }
  const d = dettagliMorte();
  const rango = Knight.rangoNome(), vecchiaia = Archi.ritirato?.causa === 'vecchiaia';
  if (ritiro && !rilettura) scriviAlbo(vecchiaia ? 'vecchiaia' : 'ritiro');
  if (ritiro && !rilettura) libroFine(vecchiaia ? 'La vecchiaia' : 'Il ritiro', `Qui finisce la cronaca: ${Knight.nome} appese la spada al chiodo, a ${Archi.anni(giornoDiGioco())} anni.`);
  const s = mostraMorte({
    titolo: ritiro ? 'Qui si chiude la cronaca' : titolo || (esito === 'fallito' ? 'L\'arco è finito' : 'Epilogo'),
    testo: ritiro
      ? `${rango} ${Knight.nome} appende la spada al chiodo${d.dove ? ` ${d.dove}` : ''}, al ${Calendar.formatEsteso()}, `
        + `a ${Archi.anni(giornoDiGioco())} anni${vecchiaia ? ': il braccio non regge più la lama come una volta' : ''}. `
        + 'Le strade del regno continueranno senza di lui; la sua cronaca, i cronisti la ricopieranno a lungo.'
      : testo || 'Il cavaliere è ancora in sella: il mondo aperto lo aspetta.',
    tabella: [
      ['Rango', rango],
      ['Età', `${Archi.anni(giornoDiGioco())} anni`],
      ['Giorni vissuti', `${d.giorni}`],
      ['Casata servita', d.casata ?? (Knight.via === 'ventura' ? 'nessuna: cavaliere di ventura' : 'nessuna')],
      ['Incarichi compiuti', `${d.compiuti}`],
      ['Seguito', typeof Seguito !== 'undefined' ? `${Seguito.conTe().length}` : '0'],
      ['Onore', `${Math.round(Knight.onore ?? 0)}`],
    ],
    cronaca: d.cronaca,
    righe: [...righeDelNome(), Archi.ricordo(Knight), ...righeDellaFama(),
      ritiro ? 'La Storia è chiusa: resta nel menu da rileggere, ma non si gioca più.' : 'La cronaca continua nel mondo aperto.'],
    opzioni: ritiro
      ? [...(typeof Libro !== 'undefined' && Libro.capitoli.length ? [{ testo: 'Leggi il libro', scegli: () => mostraLibro() }] : []),
        { testo: 'Nuova storia', scegli: () => nuovaStoria() }, { testo: 'Torna al menu', scegli: () => { nonSalvare = true; tornaAlMenuSenzaSalvare(); } }]
      : [{ testo: 'Continua', scegli: () => { s.chiudi(); morteAperta = false; cronista = null; } }],
  });
  if (rilettura) messaggio('Storia chiusa col ritiro: sola lettura.');
}
/** Diario, Cronaca: come ti chiamano, i titoli di prima e (in prova) il ritiro. */
function blocchiDelNome() {
  if (typeof Archi === 'undefined') return [];
  const n = Archi.nome(), righe = [];
  if (inStoria()) righe.push({ nome: `${Archi.anni(giornoDiGioco())} anni`, info: Archi.STAGIONI_VITA[Archi.stagione(giornoDiGioco())], destra: 'età' });
  if (n) righe.push({ nome: n, info: 'come ti chiamano nelle taverne', destra: 'oggi' });
  if (inStoria() && Knight.via) {
    const f = Archi.fama({ knight: Knight, oggi: giornoDiGioco(), nomeCasata: (id) => nomeDiFazione(id) });
    righe.push({ nome: `Fama ${f.voto} su 100`, info: f.parole, destra: 'oggi' });
  }
  for (const t of [...Archi.storiaTitoli].reverse()) righe.push({ nome: t.testo, info: 'come ti chiamavano', destra: 'prima' });
  const arco = Archi.arcoTesto();
  if (arco) righe.push({ nome: arco, info: 'l\'arco della tua storia' });
  if (ritiroPossibile()) righe.push({ nome: 'Ritirarti dalla vita d\'armi', info: 'la Storia si chiude con il suo epilogo', azione: 'Ritirati', scegli: () => chiediRitiro() });
  return righe.length ? [{ titolo: 'Il tuo nome', righe }] : [];
}
/** Alla porta: anni di quiete (covo, monastero, rocca del signore) e ritiro (locanda, monastero, covo), se si può. */
function opzioniRitiro(tipo, luogo) {
  const out = quietePossibile(tipo, luogo) ? [{ testo: 'Lasciar passare gli anni', scegli: () => chiediQuiete() }] : [];
  if (!ritiroPossibile()) return out;
  const amico = tipo === 'covo' || TIPI_OSTE.has(tipo) || luogo?.tipo === 'monastero';
  return amico ? [...out, { testo: 'Ritirarti dalla vita d\'armi', scegli: () => chiediRitiro() }] : out;
}
// ─── Anni di quiete (G6, docs/ARCHI.md §3.4; approvati dall'utente il 4/12/2026) ─────────────────────────────────────
// Al covo, al monastero o nella rocca del proprio signore, fra un capitolo e l'altro: il cavaliere lascia passare 1–5 anni.
// Il mondo li vive davvero (la cronaca recupera i giri in un colpo, ~30 ms per 5 anni), ma i fatti non passano dalle
// notizie: si riassumono in una pagina e si danno per saputi. Il seguito resta se pagato in anticipo, gli incarichi aperti
// si chiudono senza costo, le stime tornano piano verso 0 (stimeNelTempo), covi e custodi restano fermi.
/** La quiete si può chiedere qui? Covo, monastero, rocca del signore; Storia, dopo l'investitura, nessun capitolo aperto. */
function quietePossibile(tipo, luogo) {
  if (!inStoria() || Calendar.inVeglia || typeof Archi === 'undefined' || !Archi.puoQuiete(Knight) || morteAperta) return false;
  if (tipo === 'covo' || luogo?.tipo === 'monastero') return true;
  const sede = Knight.via === 'giurata' ? casate?.perId.get(Knight.signore)?.sede : null;
  return sede != null && luogo && !luogo.sito && luogo.id === sede;
}
function chiediQuiete() {
  const anni = Archi.anni(giornoDiGioco());
  cartaCronista.mostra({
    titolo: 'Anni di quiete',
    testo: `Hai ${anni} anni. Puoi appendere la spada per un po' e lasciare che il mondo vada avanti senza di te: poi la riprenderai.`,
    righe: ['Gli incarichi aperti si chiudono senza colpa; il seguito resta solo se lo paghi in anticipo; le stime delle casate tornano piano a niente.',
      'Quello che accade nel regno lo saprai tutto insieme, al ritorno.'],
    opzioni: [...Archi.QUIETE.anni.map((n) => ({ testo: n === 0.5 ? 'Un Diario' : n === 1 ? 'Un anno (una Luce)' : `${n} anni`, scegli: () => quieteSeguito(n) })), ESCI],
  });
}
/** Con un seguito: pagarlo in anticipo o lasciarlo andare. */
function quieteSeguito(anni) {
  const giorni = anni * Archi.ETA.giorniAnno, oggi = giornoDiGioco();
  if (!Seguito.compagni.length) { eseguiQuiete(anni, false); return; }
  const costo = Seguito.costoQuiete(oggi, giorni);
  cartaCronista.mostra({
    titolo: 'Il tuo seguito', testo: `${Seguito.compagni.map((c) => c.nome).join(', ')}: per ${anni === 0.5 ? 'un Diario' : anni === 1 ? 'un anno' : `${anni} anni`} di quiete vogliono la paga in anticipo.`,
    opzioni: [
      { testo: `Pagarli in anticipo (${costo} oro)`, disponibile: Knight.oro >= costo, etichetta: `(servono ${costo} oro)`, scegli: () => eseguiQuiete(anni, true) },
      { testo: 'Lasciarli andare per la loro strada', scegli: () => eseguiQuiete(anni, false) },
      ESCI,
    ],
  });
}
/** Il salto: tempo, seguito, incarichi, cavaliere, cronaca del mondo; poi la pagina del riassunto (o l'epilogo). */
function eseguiQuiete(anni, pagaSeguito) {
  const da = giornoDiGioco();
  let giorni = anni * Archi.ETA.giorniAnno;
  const fine = Archi.fineDurante(da, da + giorni);
  if (fine != null) giorni = Math.max(1, fine - da);
  const righe = [];
  for (const ist of [...Incarichi.attivi]) { Incarichi.annulla(ist, 'quiete'); righe.push(`Incarico lasciato senza colpa: ${Incarichi.def(ist.id)?.titolo ?? ist.id}.`); }
  righe.push(...Seguito.quiete(da, giorni, { paga: pagaSeguito }));
  if (libroAttivo()) Libro.primaDellaQuiete(tempoLibro());   // G6: ciò che era successo prima resta nel suo capitolo
  Calendar.avanza(giorni * CALENDAR.PASSI_PER_GIORNO);
  const oggi = giornoDiGioco();
  Knight.ultimoPasto = oggi; Knight.giornoControllato = oggi; Knight.digiunoGiorni = 0;
  Knight.forza.cur = Knight.forza.max; Knight.salute.cur = Knight.salute.max; Knight.volonta.cur = Knight.volonta.max;
  if (Knight.cavallo) Knight.cavallo.vigore = Knight.cavallo.vigoreMax;
  if (Knight.servizio) Knight.servizio.paga = oggi;            // nessun arretrato di paga per gli anni di quiete
  const mondo = quieteCronaca();
  libroQuiete(giorni / Archi.ETA.giorniAnno);         // G6: gli anni quieti, un capitolo del libro
  const passati = Math.round(giorni / Archi.ETA.giorniAnno * 10) / 10;
  const durata = giorni <= 25 ? 'un Diario' : passati === 1 ? 'un anno' : `${String(passati).replace('.', ',')} anni`;
  annotaCronaca(`Passa${giorni <= 25 || passati === 1 ? '' : 'no'} ${durata} di quiete. Ora hai ${Archi.anni(oggi)} anni.`);
  salvaOra();
  const chiudi = () => {
    if (fine == null) { cartaCronista.chiudi(); return; }
    cartaCronista.chiudi();
    Archi.ritira(oggi, 'vecchiaia');
    annotaCronaca(`A ${Archi.anni(oggi)} anni ${Knight.nome} non riprende più la spada.`);
    salvaOra();
    mostraEpilogo({ ritiro: true });
  };
  cartaCronista.mostra({
    titolo: fine == null ? 'Gli anni passano' : 'Gli anni passano, e non tornano',
    testo: `È il ${Calendar.formatEsteso()}. Hai ${Archi.anni(oggi)} anni.${fine != null ? ' Quando provi a riprendere la spada, il braccio non risponde più come una volta.' : ''}`,
    righe: [...righe, ...mondo],
    opzioni: [{ testo: fine == null ? 'Riprendere la strada' : 'Così finisce', scegli: chiudi }],
  });
}
/** La cronaca del mondo recupera i giri della quiete in un colpo; i fatti si danno per saputi (niente notizie). → righe. */
function quieteCronaca() {
  if (!cronacaAttiva() || !cronacaStato) return [];
  const fatti = [];
  for (let guardia = 0; guardia < 2000; guardia++) {
    const prossimo = (cronacaStato.giri + 1) * CRONACA.giroMinore;
    if (giornoCronaca() < prossimo) break;
    fatti.push(...avanzaCronaca(cronacaStato, carta, casateBase, prossimo));
  }
  _vistaDaRifare = false;
  cambiaVista();
  for (const fx of fatti) { sappiFatto(fx); libroNotizia({ fatto: fx }, true); for (const id of fx.casate ?? []) Conoscenza.conosci(id); }
  const conta = (t) => fatti.filter((x) => x.tipo === t).length;
  const righe = [`Nel regno: ${conta('guerra.dichiarata')} guerre dichiarate, ${conta('guerra.finita')} finite, ${conta('borgo.preso')} borghi presi, `
    + `${conta('morte')} signori morti, ${conta('casata.estinta')} casate estinte.`];
  const grandi = fatti.filter((x) => /^(casata\.estinta|borgo\.preso|morte)$/.test(x.tipo) || (x.tipo === 'guerra.dichiarata' && x.peso >= 3));
  righe.push(...grandi.slice(-6).map((x) => x.testo));
  return righe;
}
/** Al menu senza salvare (Storia chiusa col ritiro: il salvataggio resta com'era). */
function tornaAlMenuSenzaSalvare() {
  Save.stopAutosave();
  window.location.replace(indirizzoDelMenu());
}

/**
 * Applica gli effetti di una scelta; ogni effetto combat si gioca nel riquadro e il suo ramo si applica al ritorno.
 * Ritorna { righe, combattuto, finita }: finita se svenimento o morte hanno preso la scena.
 */
async function applicaConCombattimenti(effetti, { veglia = Calendar.inVeglia, extra = null } = {}) {
  const coda = [];
  const righe = Events.applyEffects(effetti, { ...contestoEventi(), ...extra, combatti: (eff, terrain) => coda.push({ eff, terrain }) });
  for (const { eff, terrain } of coda) {
    const prima = istantanea();
    const r = await combatti({ enemy: eff.enemy, terrain, veglia, slancio: eff.slancio ?? 0 });
    const E = ESITI_COMBATTIMENTO[r.esito];
    righe.push(`Scontro: ${E?.titolo ?? r.esito} (${r.round} Round, ${r.minuti} minuti).`, ...r.righe);
    ultimoScontro = r;
    if (r.esito !== 'morte') {
      const ramo = Events.ramoCombattimento(eff, r.esito === 'svenuto' ? 'sconfitta' : r.esito);
      if (ramo) righe.push(...Events.applyEffects(ramo, { ...contestoEventi(), ...extra }));
      annotaScontro(r, prima, istantanea());
    }
    if (await dopoLoScontro(r.esito, r.nemico)) return { righe, combattuto: true, finita: true };
  }
  return { righe, combattuto: coda.length > 0, finita: false };
}

let ultimoScontro = null;                 // l'ultimo esito di combatti (per la carta che chiude un incontro)

/** Una riga nella cronaca del diario per uno scontro: nemico, esito, ferite e bottino (oro e cose prese). */
const ESITI_CRONACA = { vittoria: 'vittoria', sconfitta: 'sconfitta', stallo: 'nessuno prevale', fuga: 'fuga', resa: 'resa',
  svenuto: 'svieni' };
function annotaScontro(r, prima, dopo) {
  const parti = [`${r.prima ? 'Prima battaglia: ' : ''}${r.nemico ?? 'scontro'}, ${ESITI_CRONACA[r.esito] ?? r.esito}`];
  const ferite = Math.round(prima.salute - dopo.salute);
  if (ferite >= 1) parti.push(`Salute −${ferite}`);
  const bottino = [];
  if (dopo.oro > prima.oro) bottino.push(`${dopo.oro - prima.oro} oro`);
  const resta = [...prima.zaino];
  for (const n of dopo.zaino) { const i = resta.indexOf(n); if (i >= 0) resta.splice(i, 1); else bottino.push(n.toLowerCase()); }
  if (bottino.length) parti.push(`bottino: ${bottino.join(', ')}`);
  annotaCronaca(parti.join(', ') + '.');
}

// Prova di combattimento (K, solo Libera): un nemico a scelta, passando dallo stesso effetto combat degli eventi.
const PROVA_COMBATTIMENTO = { ferito: false, veglia: false, incontri: false };
function mostraProvaCombattimento(righe = []) {
  if (!soloInLibera('La prova di combattimento (K)')) return;
  const P = PROVA_COMBATTIMENTO;
  const nemici = Enemies.all().filter((e) => e.categoria !== 'battaglia');   // battaglie e assedi: decine di Round
  cartaCronista.mostra({
    titolo: 'Prova di combattimento',
    testo: 'Solo nella modalità Libera. Scegli un avversario: lo scontro passa dall\'effetto combat degli eventi, con i suoi rami d\'esito.',
    righe,
    nota: `${Calendar.oraCanonica()} · Salute ${Math.ceil(Knight.salute.cur)} · ${Knight.oro} oro · terreno: ${NOMI_BIOMI[biomaQui()] ?? '—'}`,
    tabelle: [{ titolo: 'Avversari', righe: nemici.map((e) => ({
      nome: e.nome, info: `${e.tipo} · ${e.roundMin}–${e.roundMax} Round · ${Combat.minutiRound(e)} min per Round`,
      prezzo: `sfida ${e.sfida}`, azione: 'Affronta', scegli: () => provaCombattimento(e.id),
    })) }],
    opzioni: [
      { testo: `Entrare già ferito (Salute 10): ${P.ferito ? 'sì' : 'no'}`, scegli: () => { P.ferito = !P.ferito; mostraProvaCombattimento(); } },
      { testo: `A Salute 0: ${P.veglia ? 'si sviene (regola della Veglia)' : 'si muore'}`, scegli: () => { P.veglia = !P.veglia; mostraProvaCombattimento(); } },
      { testo: `Incontri casuali camminando (come in Storia): ${P.incontri ? 'sì' : 'no'}`, scegli: () => { P.incontri = !P.incontri; mostraProvaCombattimento(); } },
      { testo: 'Un incontro qui, adesso (bioma e ora di questo punto)', scegli: () => {
        const e = pescaQui();
        if (e) apriIncontro(e); else mostraProvaCombattimento(['Qui non vive nessun animale degli incontri.']);
      } },
      ESCI,
    ],
  });
}
async function provaCombattimento(id) {
  if (PROVA_COMBATTIMENTO.ferito) Knight.salute.cur = Math.min(Knight.salute.cur, 10);
  const ramo = (nome) => [{ type: 'log', text: `Ramo ${nome} dell'evento applicato.` }];
  const eff = { type: 'combat', enemy: id, onWin: ramo('onWin'), onFlee: ramo('onFlee'), onSurrender: ramo('onSurrender'),
    onDefeat: ramo('onDefeat'), onDeath: ramo('onDeath'), onStallo: ramo('onStallo') };
  const r = await applicaConCombattimenti([eff], { veglia: PROVA_COMBATTIMENTO.veglia });
  salvaOra();
  if (!r.finita) mostraProvaCombattimento(r.righe);
}

// ─── Incontri fuori porta con gli animali (G1 passo 5, docs/EARLY_GAME.md §7) ──────────────────────────────────
// Camminando o cavalcando fuori dai borghi, ogni INCONTRO.ogni metri si tira la probabilità di un incontro
// (Combat.probIncontro: più spesso lontano dalle strade, di sera e di notte; in sella un po' meno) e l'animale si
// pesca per bioma e ora (Combat.pescaIncontro; nella Veglia, prima della prima battaglia, niente orsi né branchi).
// L'incontro ferma il gioco con una carta: affrontarlo, o provare a sottrarsi (Combat.probSottrarsi: i veloci
// raggiungono; in sella al galoppo si scappa quasi sempre). Niente animali in 3D: tutto nel riquadro. In Storia sempre,
// in Libera solo se attivati nella prova (K). Dopo un incontro, INCONTRI.pausa metri di quiete.
const INCONTRO = { ogni: 25 };
let _incMetri = 0, _incQuiete = 0;
const _sullaStradaInc = { d: Infinity, lato: 0, semi: 0, h: 0, classe: '' };
const incontriAttivi = () => inStoria() || PROVA_COMBATTIMENTO.incontri;
/** Il punto (x, z) del mondo è in un borgo, in una rocca o in un villaggio (entro INCONTRI.borgo dal centro)? */
function vicinoAiLuoghi(x, z) {
  const r = Combat.INCONTRI.borgo;
  for (const l of carta.luoghi ?? []) if (Math.hypot(l.x - x, l.z - z) < r) return true;
  for (const l of carta.siti ?? []) if (l.tipo !== 'capanna' && Math.hypot(l.x - x, l.z - z) < r * 0.6) return true;   // alla capanna i lupi vengono
  return false;
}
function pescaQui() {
  return Combat.pescaIncontro({ bioma: biomaQui(), momento: Combat.momento(Calendar.indiceNelGiorno()),
    veglia: inStoria() && Calendar.inVeglia, primaSangue: Knight.primaSangue, luce: torciaAccesa() });
}
/** Da contaPercorso: `d` metri appena fatti. */
function cercaIncontro(d) {
  if (!incontriAttivi() || !nelMondo() || cronista || percorso) return;
  if (_incQuiete > 0) { _incQuiete -= d; return; }
  if ((_incMetri += d) < INCONTRO.ogni) return;
  const metri = _incMetri;
  _incMetri = 0;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  if (vicinoAiLuoghi(x, z)) return;
  distanzaStrada(carta, x, z, _sullaStradaInc);
  const p = Combat.probIncontro(metri, { momento: Combat.momento(Calendar.indiceNelGiorno()),
    suStrada: _sullaStradaInc.d < 40, inSella: Knight.inSella });
  if (Math.random() >= p) return;
  const e = pescaQui();
  if (e) apriIncontro(e);
}

// Eventi a piedi o in sella fuori dai luoghi (kind 'scena', testi in js/data/events_loc.js). Un tiro ogni EVENTI_SCENA.ogni
// metri di cammino, da contaPercorso: nessun costo per fotogramma. Probabilità per momento del giorno; dopo un evento
// pausaMetri di cammino e pausaPassi di tempo (1/3 di Passo = un'ora); tra evento e incontro dopoIncontro metri di quiete,
// nei due sensi. Stesse condizioni degli incontri (Storia, o Libera con gli incontri della prova), mai a riquadro aperto.
// ctx.scena = { bioma, momento, vicinoStrada, strada: { d, classe }, inSella, x, z } per prereq, mostra ed effetti.
// 07/12/2026 («il mondo è troppo spoglio»): più incontri di giorno e di sera (prima 0,12 e 0,15), stesse pause.
const EVENTI_SCENA = { ogni: 500, prob: { giorno: 0.2, sera: 0.2, notte: 0.08 }, pausaMetri: 1500, pausaPassi: 1 / 3, dopoIncontro: 400 };
let _evMetri = 0, _evQuiete = 0, _evUltimo = -Infinity;
const tempoInPassi = () => Calendar.passiTotali + Calendar.frazione;
/** Da contaPercorso, dopo cercaIncontro: `d` metri appena fatti. */
function cercaEventoScena(d) {
  if (!incontriAttivi() || !nelMondo() || cronista || percorso || cartaCronista.aperta || riquadroCombattimento.aperto) return;
  if (_evQuiete > 0) { _evQuiete -= d; return; }
  if ((_evMetri += d) < EVENTI_SCENA.ogni) return;
  _evMetri = 0;
  const dt = tempoInPassi() - _evUltimo;
  if (dt >= 0 && dt < EVENTI_SCENA.pausaPassi) return;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z;
  if (vicinoAiLuoghi(x, z)) return;
  const momento = Combat.momento(Calendar.indiceNelGiorno());
  if (Math.random() >= EVENTI_SCENA.prob[momento]) return;
  apriEventoScena(x, z, momento);
}
// Piccoli luoghi lungo le strade (js/mondo/siti.js, luoghiLungoStrade) e capanne: gli imprevisti `where.vicino` li
// guardano entro VICINO_MINORE m; lo stato del giorno (kind 'sosta') si apre alle loro porte.
const SITI_MINORI = new Set(['casale', 'fienile', 'cappella', 'fonte', 'capanna', 'osteria']);
const VICINO_MINORE = 150;
/** Il piccolo luogo più vicino a (x, z) entro VICINO_MINORE m, o null. */
function sitoMinoreVicino(x, z) {
  let meglio = null, dm = VICINO_MINORE;
  for (const s of carta?.siti ?? []) if (SITI_MINORI.has(s.tipo)) { const d = Math.hypot(s.x - x, s.z - z); if (d < dm) { dm = d; meglio = s; } }
  return meglio;
}
// Stato del giorno (cardine, 14/12/2026): un giorno su tre circa (SOSTA.prob, dal seme, dal sito e dal giorno: lo
// stesso per tutto il giorno, anche ricaricando) alla porta di un piccolo luogo c'è qualcuno o qualcosa: un evento
// 'sosta' per il suo tipo, entro il tetto dell'oro di oggi. Visto (o quieto), il sito non ritira fino a domani.
const SOSTA = { prob: 0.35 };
function hashGiorno(a, b, c) {
  let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
function situazioneDelGiorno(s) {
  if (!s || !SITI_MINORI.has(s.tipo) || typeof Events === 'undefined') return null;
  const oggi = giornoDiGioco(), chiave = `sosta|${s.id}`, adesso = adessoPassi();
  if (Events.ristoroUsato(chiave, 'giorno', adesso)) return null;
  Events.segnaRistoro(chiave, adesso);
  if (hashGiorno(carta?.seme ?? 1, s.id, oggi) >= SOSTA.prob) return null;
  const tetto = tettoVagare();
  const ev = Events._pick((x) => x.kind === 'sosta' && x.where?.siti?.includes(s.tipo) && Events.puoTrovare(x, oggi, tetto), contestoEventi());
  if (ev) Events.segnaBottino(ev, oggi);
  return ev;
}
// ─── Posti naturali singolari (js/data/naturali.js; siti 'naturale' del generatore, forme in naturali3d.js) ──────────
// E entro Naturali.P.vicino m dal centro: la carta del posto con le sue scelte; un posto si sfrutta una volta ogni
// P.attesa giorni (registro dei ristori), l'oro nel tetto di oggi. Nessun segno sulla minimappa (decisione dell'utente,
// 18/12/2026): si trovano guardando.
let _naturali = { carta: null, v: [] };
/** I siti naturali della Carta (in cache per Carta). */
function sitiNaturali() {
  if (_naturali.carta !== carta) _naturali = { carta, v: (carta?.siti ?? []).filter((s) => s.tipo === 'naturale' && typeof Naturali !== 'undefined' && Naturali.di(s)) };
  return _naturali.v;
}
// Trovati e sentiti (cardine, 20/12/2026, con la precisazione dell'utente): in Storia la Carta, la minimappa, il puntatore e
// le mete del viaggio segnano un posto naturale solo dopo averlo trovato (entro Naturali.S.visto m, o esaminato:
// Conoscenza.naturali in js/news.js); prima, una voce ne segna solo la zona (voceSulPosto, segnaVoce). Perché nessun posto
// si perda battendo i boschi a caso, ne sa la gente del luogo abitato più vicino (Naturali.perLuogo): parlando con chi
// passa per le sue vie, al più Naturali.S.perGiorno voci al giorno per luogo, dal posto più vicino al luogo.
let _naturaliLuogo = { carta: null, m: new Map() };
/** I posti naturali di cui sa la gente del luogo `id` ('l3', 's12': luogoInfo), dal più vicino. */
function naturaliDelLuogo(id) {
  if (_naturaliLuogo.carta !== carta) _naturaliLuogo = { carta, m: carta && typeof Naturali !== 'undefined' ? Naturali.perLuogo(carta) : new Map() };
  return _naturaliLuogo.m.get(id) ?? [];
}
const conoscenzaAttiva = () => typeof Conoscenza !== 'undefined' && Conoscenza.attiva && !!Conoscenza.dati;
/** Un posto naturale di cui si può ancora raccontare: non trovato e senza zona (fuori dalla Storia sempre). */
function naturaleDaRaccontare(s) {
  return !conoscenzaAttiva() || (!Conoscenza.naturaleVisto(s.id) && !Conoscenza.naturaleInZona(s.id));
}
/** I posti naturali entro Naturali.S.visto m da (x, z) si segnano come trovati (aggiornaConoscenza). */
function vediNaturaliVicini(x, z) {
  if (!conoscenzaAttiva() || typeof Naturali === 'undefined') return;
  const r = Naturali.S.visto;
  for (const s of sitiNaturali()) if (Math.abs(s.x - x) < r && Math.abs(s.z - z) < r && Math.hypot(s.x - x, s.z - z) < r) Conoscenza.vediNaturale(s.id);
}
/** Salvataggi di prima (Conoscenza.naturaliDaRicostruire): trovati i posti dei ristori, una zona per quelli delle celle percorse. */
function ricostruisciNaturali() {
  Conoscenza.naturaliDaRicostruire = false;
  let visti = 0, zone = 0;
  for (const s of sitiNaturali()) {
    if (Events.ristori?.[`naturale|${s.id}`] != null) { Conoscenza.vediNaturale(s.id); visti++; }
    else if (Conoscenza.livello(s.x, s.z) >= 2 && Conoscenza.zonaNaturale(s.id)) zone++;
  }
  console.info(`[naturali] registro ricostruito: ${visti} trovati, ${zone} zone`);
}
/** Le zone dei posti di cui si è sentito dire e non ancora trovati: [{ x, z, r, sito }] (Carta, mete del viaggio). */
function zoneNaturali() {
  if (!conoscenzaAttiva() || typeof Naturali === 'undefined') return [];
  const nat = Conoscenza.naturali.zone.size ? sitiNaturali().filter((s) => Conoscenza.naturaleInZona(s.id))
    .map((s) => ({ ...Naturali.zona(s), sito: s, nome: `${Naturali.di(s).nome}, a quanto si dice` })) : [];
  // Le zone delle altre voci: finché il posto non si vede (livello della Conoscenza); le sbagliate finché non ci si passa.
  const altre = (Conoscenza.zoneVoci ?? []).filter((q) => q.id == null || !siteNoto(q))
    .map((q) => ({ x: q.x, z: q.z, r: q.r, nome: `${ZONA_NOMI[q.tipo] ?? 'Un posto'}, a quanto si dice` }));
  return [...nat, ...altre];
}
const ZONA_NOMI = { grotta: 'Una grotta', rovina: 'Delle rovine', eremo: 'Un eremo', fantastico: 'Un posto strano', accampamento: 'Un accampamento',
  abbandonato: 'Un posto abbandonato', monastero: 'Un monastero', ospizio: 'Un ospizio', mulino: 'Un mulino', capanna: 'Una capanna di pastori',
  villaggio: 'Un villaggio', ovile: 'Un ovile', sentinella: 'Una torre di guardia' };
/** Il sito della zona `q` si vede già sulla Carta (la sua cella è nota)? */
function siteNoto(q) {
  const s = carta?.siti?.[q.id]?.id === q.id ? carta.siti[q.id] : carta?.siti?.find((x) => x.id === q.id);
  return !s || Conoscenza.livello(s.x, s.z) >= 1;
}
const _naturaliDetti = { giorno: -1, luoghi: new Map() }, _naturaliPersone = new WeakSet();
/** Chi passa per le vie di un luogo abitato (popolani, contadini) racconta, la prima volta, di un posto naturale che
 *  la sua gente conosce e il cavaliere no; al più Naturali.S.perGiorno per luogo e giorno. → testo o null. */
function rigaNaturaleDelLuogo(p) {
  if (!inStoria() || !carta || !knight || !scenaAttuale || typeof Naturali === 'undefined') return null;
  if (!p || p.fisso || p.viaggio || p.tappa || !VOCI_PASSANTI.ruoli.includes(p.ruolo) || _naturaliPersone.has(p)) return null;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z, qui = luogoQui(x, z);
  if (!qui) return null;
  const oggi = giornoDiGioco();
  if (_naturaliDetti.giorno !== oggi) { _naturaliDetti.giorno = oggi; _naturaliDetti.luoghi.clear(); }
  const n = _naturaliDetti.luoghi.get(qui.id) ?? 0;
  if (n >= Naturali.S.perGiorno) return null;
  const s = naturaliDelLuogo(qui.id).find((q) => naturaleDaRaccontare(q) && !_vociMondo.has(q));
  if (!s) return null;
  _naturaliPersone.add(p); _naturaliDetti.luoghi.set(qui.id, n + 1); _vociMondo.add(s);
  const intorno = valoriVoci(x, z), V = vociDelSito(s), w = voceSulPosto(x, z, s);
  const t = Voci.pesca(`voce.naturale.${Naturali.chiave(s)}`, [...V.voci, ...V.promesse]) ?? V.voci[0];
  if (!t) return null;
  if (V.promesse.includes(t) && typeof Incarichi !== 'undefined') Incarichi.spunto(s, V.spunto, giornoDiGioco());
  segnaVoce(w);
  const testo = '«' + Voci.componi(t, { ...intorno, dove: w.dove, quanto: w.quanto, nome: '' }) + '»';
  annotaCronaca(`A ${nomeDiLuogoNotizie(qui.id) ?? 'un villaggio'}, ${p.nome.charAt(0).toLowerCase() + p.nome.slice(1)}: ${testo}`);
  ricordaVoce({ tag: 'luogo.naturale', chi: p.nome, testo, x, z });
  return testo;
}
// Indizi dei passanti (richiesta dell'utente, 21/12/2026: «chiedendo ai passanti o alla gente del mercato devo capire come
// fare», senza dire dove nel diario né sulla minimappa). Con un incarico in corso che ha una tappa a una porta di questo
// luogo, la prima volta che si parla con un popolano, un contadino o qualcuno del mercato, una persona su due rimanda a
// chi sta a quella porta, con una frase sua; se è l'ora sbagliata lo dice. Fuori dai luoghi e nei paesi (seconda richiesta,
// stesso giorno) viandanti e paesani dicono anche la meta di una tappa (un mulino, una grotta…) entro INDIZI.entro m: il
// verso e il cammino a spanne, mai il punto. Mai chi è stato, né come finisce.
const INDIZI = {
  ogni: 0.5, entro: 9000,
  meta: ['Cerchi {posto}? Ho sentito dire {dove}, {quanto}.', '{Posto}? Prova {dove}, {quanto}.', 'Se cerchi {posto}, va\' {dove}: {quanto}.'],
  porta: {
    stalla: ['Hai sentito lo stalliere? Dalla stalla si vede chi entra e chi esce dal borgo.', 'Chiedi alla stalla: lo stalliere conta i cavalli e anche le facce.'],
    taverna: ['All\'oste non sfugge niente: chi beve parla.', 'Prova alla taverna. L\'oste sa sempre tutto, anche quello che non dovrebbe.'],
    cappella: ['Il cappellano sa più cose di quante ne dica. Chiedi a lui.', 'Il cappellano ascolta tutti, in confessione e fuori. Chiedi a lui.'],
    mercato: ['Al mercato ti cercavano, mi pare. Un mercante chiedeva di te.', 'Torna fra i banchi: c\'è chi aspetta una tua risposta.'],
    saladarmi: ['Il maestro d\'armi chiedeva di te.', 'Passa dalla sala d\'armi: ti aspettano.'],
    guaritore: ['Il guaritore chiedeva di te.'], palazzo: ['Al palazzo ti aspettano, dicono.'], commissioni: ['Chi dà le commissioni chiedeva di te.'],
    mulino: ['Al mulino ti cercavano.'],
  },
  // Come lo dice la gente (con l'articolo); i posti senza voce qui non si suggeriscono.
  posti: { villaggio: 'un villaggio', rovina: 'delle rovine', abbandonato: 'un posto abbandonato', grotta: 'una grotta', eremo: 'un eremo',
    fantastico: 'un posto strano', ovile: 'un ovile', accampamento: 'un accampamento', sentinella: 'una torre di guardia', ospizio: 'un ospizio',
    mulino: 'un mulino', capanna: 'una capanna di pastori', casale: 'un casale', fienile: 'un fienile', cappella: 'una cappella',
    fonte: 'una fonte', osteria: 'un\'osteria', naturale: 'un posto fuori mano' },
  ore: { giorno: 'Ma di giorno: adesso non ti risponde nessuno.', mezzogiorno: 'Ma verso mezzogiorno.', sera: 'Ma la sera, quando c\'è gente.', notte: 'Ma di notte.' },
};
const _indiziPersone = new WeakSet(), _indiziDati = new Map();
/** Un indizio per le tappe a una porta di questo luogo (Incarichi), o null. Una volta per persona, una persona su due. */
function rigaIndizio(p) {
  if (!inStoria() || !p || p.fisso && !p.mercato || p.tappa || typeof Incarichi === 'undefined' || !knight || !scenaAttuale) return null;
  if (!p.mercato && !p.viaggio && !VOCI_PASSANTI.ruoli.includes(p.ruolo)) return null;
  if (p.chi === 'bambino' || _indiziPersone.has(p)) return null;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z, qui = luogoQui(x, z);
  const cand = [];
  for (const a of Incarichi.attivi) for (const tid of Incarichi.tappeAttive(a)) {
    const t = Incarichi.tappa(a, tid), r = t?.dove?.porta, m = a.legami?.[tid];
    if (!t || (t.attende || []).some((q) => !a.fatte.includes(q))) continue;
    if (r && INDIZI.porta[r] && qui) {                // una porta di questo luogo
      const luogoGiusto = t.dove.luogo === 'partenza' ? qui.partenza
        : t.dove.luogo === 'alleato' || t.dove.luogo === 'corteo' ? m?.id === qui.id : a.origine?.id === qui.id;
      if (luogoGiusto) cand.push({ chiave: `${a.id}|${tid}`, r, ore: t.ore });
    } else if (t.dove.sito && m && INDIZI.posti[m.tipo]) {   // la meta di una tappa: verso e cammino a spanne
      const d = Math.hypot(m.x - x, m.z - z);
      if (d > 250 && d < INDIZI.entro) cand.push({ chiave: `${a.id}|${tid}`, m, d, ore: t.ore });
    }
  }
  if (!cand.length) return null;
  _indiziPersone.add(p);
  if (Math.random() >= INDIZI.ogni) return null;
  cand.sort((x, y) => (_indiziDati.get(x.chiave) ?? 0) - (_indiziDati.get(y.chiave) ?? 0));   // la tappa meno suggerita
  const c = cand[0];
  _indiziDati.set(c.chiave, (_indiziDati.get(c.chiave) ?? 0) + 1);
  const ora = c.ore && !Incarichi.oraVa(c.ore) ? ' ' + (INDIZI.ore[c.ore] ?? '') : '';
  if (c.r) return `«${aCaso(INDIZI.porta[c.r])}${ora}»`;
  const k = Math.round(((Math.atan2(c.m.x - x, -(c.m.z - z)) / (Math.PI * 2)) * 8 + 8)) % 8;
  const quanto = c.d < 1500 ? 'non lontano da qui' : c.d < 4500 ? 'a un\'ora o due di cammino' : 'a qualche ora di cammino';
  const posto = INDIZI.posti[c.m.tipo];
  return '«' + Voci.componi(aCaso(INDIZI.meta), { posto, dove: DIREZIONI[k], quanto }) + ora + '»';
}
/** Il posto naturale entro P.vicino m da (x, z), o null. */
function naturaleQui(x, z) {
  if (typeof Naturali === 'undefined') return null;
  let meglio = null, dm = Naturali.P.vicino;
  for (const s of sitiNaturali()) { const d = Math.hypot(s.x - x, s.z - z); if (d < dm) { dm = d; meglio = s; } }
  return meglio;
}
function apriNaturale(sito, righe = []) {
  const V = Naturali.di(sito), chiave = `naturale|${sito.id}`;
  if (conoscenzaAttiva() && sito.id >= 0) Conoscenza.vediNaturale(sito.id);   // esaminato: trovato
  const visto = Events.ristoroUsato(chiave, Naturali.P.attesa, adessoPassi());
  cartaCronista.mostra({
    titolo: V.nome,
    testo: visto ? `${V.testo} Ci sei stato da poco: per ora non c'è altro da cercare.` : V.testo,
    nota: `${Calendar.oraCanonica()} · ${Knight.oro} oro · Forza ${Math.ceil(Knight.forza.cur)} · Salute ${Math.ceil(Knight.salute.cur)}`,
    righe,
    opzioni: [
      ...opzionePromessa(sito),
      ...V.scelte.map((s) => {
        const no = visto ? '(ci sei stato da poco)' : Naturali.perche(s, Knight, Knight.inSella);
        return { testo: `${s.testo} (${s.minuti >= 60 ? `${s.minuti / 60} ${s.minuti === 60 ? 'ora' : 'ore'}` : `${s.minuti} minuti`})`,
          disponibile: !no, etichetta: no, scegli: () => sceltaNaturale(sito, s) };
      }),
      { ...ESCI, testo: 'Andarsene' },
    ],
  });
}
/** La promessa di una voce su questo posto (Incarichi.spunto 'naturale.voce', Naturali.PROMESSE): una volta sola. */
function opzionePromessa(sito) {
  const P = typeof Incarichi !== 'undefined' && Incarichi.spuntoDi(sito.id, 'naturale.voce') ? Naturali.promessa(sito) : null;
  if (!P) return [];
  const no = P.forza && Knight.forza.cur < -P.forza ? '(sei troppo stanco)' : '';
  return [{ testo: `${P.scelta} (${P.minuti} minuti)`, disponibile: !no, etichetta: no, scegli: () => {
    const stato = istantanea();
    Incarichi.spuntoDi(sito.id, 'naturale.voce', true);
    Calendar.avanzaMinuti(P.minuti);
    if (P.forza) Knight.forza.cur = Math.max(0, Knight.forza.cur + P.forza);
    const oro = P.oro[0] + Math.floor(Math.random() * (P.oro[1] - P.oro[0] + 1));
    Knight.oro += oro;
    salvaOra();
    raccontaAzione({ titolo: Naturali.di(sito).nome, frasi: [P.testo], prima: stato, dopo: istantanea() }).then(() => apriNaturale(sito, [P.testo]));
  } }];
}
/** Una scelta al posto naturale: tempo e fatica, poi l'esito (entro il tetto dell'oro di oggi). */
function sceltaNaturale(sito, s) {
  const oggi = giornoDiGioco(), stato = istantanea();
  const usato = Events.bottino.giorno === oggi ? Events.bottino.oro : 0;
  const e = Naturali.esito(Naturali.chiave(sito), s.id, { oroMax: Math.max(0, tettoVagare() - usato) });
  Events.segnaRistoro(`naturale|${sito.id}`, adessoPassi());
  Calendar.avanzaMinuti(s.minuti);
  const K = Knight, frasi = [e.testo];
  if (s.forza) K.forza.cur = Math.max(0, K.forza.cur + s.forza);
  if (e.forza) K.forza.cur = Math.max(0, Math.min(K.forza.max, K.forza.cur + e.forza));
  if (e.salute) K.salute.cur = Math.max(1, Math.min(K.salute.max, K.salute.cur + e.salute));
  if (e.volonta) K.volonta.cur = Math.max(0, Math.min(K.volonta.max, K.volonta.cur + e.volonta));
  if (e.oro) { K.oro += e.oro; if (Events.bottino.giorno !== oggi) Events.bottino = { giorno: oggi, oro: 0 }; Events.bottino.oro += e.oro; }
  if (e.pasto) { K.ultimoPasto = Math.max(K.ultimoPasto, oggi); K.digiunoGiorni = 0; }
  if (e.rivela && typeof Conoscenza !== 'undefined' && Conoscenza.attiva) Conoscenza.rivela(sito.x, sito.z, e.rivela, 2);
  if (e.traccia) frasi.push(tracciaDaPietra(sito));
  salvaOra();
  const bestia = e.nemico ? Enemies.get(e.nemico) : null;
  raccontaAzione({ titolo: Naturali.di(sito).nome, frasi, prima: stato, dopo: istantanea() }).then(() => {
    if (bestia) combattiIncontro({ ...bestia, incontro: `${e.testo}` }, -1);
    else apriNaturale(sito, frasi);
  });
}
/** La pietra incisa indica il posto nascosto più vicino (grotta, rovina, luogo strano) entro P.traccia m: direzione e
 * distanza, e la Carta lo segna come «sentito dire». */
function tracciaDaPietra(sito) {
  let meglio = null, dm = Naturali.P.traccia;
  for (const s of carta?.siti ?? []) if (['grotta', 'rovina', 'fantastico'].includes(s.tipo)) { const d = Math.hypot(s.x - sito.x, s.z - sito.z); if (d < dm) { dm = d; meglio = s; } }
  if (!meglio) return 'Ma qualunque cosa indicassero, il tempo l\'ha cancellata.';
  const dir = DIREZIONI[Math.round(((Math.atan2(meglio.x - sito.x, -(meglio.z - sito.z)) / (Math.PI * 2)) * 8 + 8)) % 8];
  segnaZonaDi(meglio);
  const cosa = { grotta: 'una grotta', rovina: 'delle rovine', fantastico: 'un luogo strano' }[meglio.tipo];
  return `La mano indica ${dir}: laggiù, a ${cammino(dm)}, dev'esserci ${cosa}. Lo segni sulla Carta.`;
}
/** Tetto dell'oro trovato vagando, oggi (Events.TETTO_VAGARE): più basso nella Veglia. */
const tettoVagare = () => (Calendar.inVeglia ? Events.TETTO_VAGARE.veglia : Events.TETTO_VAGARE.dopo);
/** Pesca e mostra un evento 'scena' nel punto (x, z) del mondo; `ev` forza un evento (prove dalla console). */
function apriEventoScena(x, z, momento = Combat.momento(Calendar.indiceNelGiorno()), ev = null) {
  const bioma = biomaIn(x, z);
  distanzaStrada(carta, x, z, _sullaStradaInc);
  const vicino = sitoMinoreVicino(x, z);
  const scena = { bioma, momento, vicinoStrada: _sullaStradaInc.d < 40, strada: { d: _sullaStradaInc.d, classe: _sullaStradaInc.classe },
    inSella: !!Knight.inSella, x, z, vicino: vicino?.tipo ?? null };
  const oggi = giornoDiGioco(), tetto = tettoVagare();
  ev ??= Events._pick((e) => e.kind === 'scena' && (!e.where?.biomes || e.where.biomes.includes(bioma)) && !(scena.inSella && e.inSella === false)
    && (!e.where?.vicino || e.where.vicino.includes(scena.vicino)) && Events.puoTrovare(e, oggi, tetto),
    { ...contestoEventi(), scena });
  if (!ev) return false;
  Events.segnaBottino(ev, oggi);
  _evUltimo = tempoInPassi();
  _evQuiete = EVENTI_SCENA.pausaMetri;
  _incQuiete = Math.max(_incQuiete, EVENTI_SCENA.dopoIncontro);
  tasti.clear();
  // Chi si incontra per strada racconta le notizie di qui (eventi 'scena' con ctx.raccontaNotizia: contadini, viandanti).
  mostraEventoViaggio(ev, bioma, { scena, raccontaNotizia: (chi) => raccontaNotizia(x, z, chi), fiumeVicino: fiumeQui });
  return true;
}

/** La carta dell'incontro: chi è, e le due scelte. Il gioco è fermo. */
function apriIncontro(e) {
  _incQuiete = Combat.INCONTRI.pausa;
  _incMetri = 0;
  _evQuiete = Math.max(_evQuiete, EVENTI_SCENA.dopoIncontro);
  tasti.clear();
  const galoppo = Knight.isMounted() && !Knight.isHorseTired() && !sfinito();
  const p = Combat.probSottrarsi(e, { inSella: Knight.isMounted(), galoppo });
  const fuga = Knight.isMounted()
    ? (galoppo ? 'Spronare il cavallo al galoppo' : 'Allontanarti col cavallo (stanco: niente galoppo)')
    : 'Allontanarti piano, senza voltargli le spalle';
  cartaCronista.mostra({
    titolo: `Un incontro: ${e.nome}`,
    testo: e.incontro ?? e.descr,
    nota: `${Calendar.oraCanonica()} · ${NOMI_BIOMI[biomaQui()] ?? ''} · Salute ${Math.ceil(Knight.salute.cur)} · Forza ${Math.ceil(Knight.forza.cur)}`,
    righe: [e.descr],
    opzioni: [
      { testo: 'Affrontarlo', scegli: () => combattiIncontro(e, 0) },
      { testo: `${fuga} (${p >= 1 ? 'sicuro' : p >= 0.7 ? 'probabile' : p >= 0.4 ? 'incerto' : 'difficile'})`, scegli: () => {
        if (Math.random() < p) {
          Calendar.avanzaMinuti(5);
          cartaCronista.mostra({ titolo: e.nome, testo: Knight.isMounted() ? 'Il cavallo scarta e parte: in pochi istanti l\'animale è lontano, dietro di te.'
            : 'Arretri passo dopo passo, senza movimenti bruschi. L\'animale ti segue con lo sguardo, poi perde interesse.', opzioni: [ESCI] });
        } else combattiIncontro(e, -1, true);
      } },
    ],
  });
}

/** Lo scontro di un incontro, con la carta che lo chiude. `raggiunto`: si è provato a sottrarsi senza riuscirci. */
async function combattiIncontro(e, slancio, raggiunto = false) {
  const r = await applicaConCombattimenti([{ type: 'combat', enemy: e.id, slancio }]);
  salvaOra();
  if (r.finita) return;
  const s = ultimoScontro;
  const bestia = e.tipo === 'bestia';
  const testo = {
    vittoria: s?.messoInFuga ? `${e.nome}: guaisce, volta le spalle e sparisce.` : bestia ? `${e.nome} resta a terra. Ti tremano le mani, ma sei in piedi.` : 'L\'avversario cede il campo.',
    stallo: bestia ? 'Ti gira attorno un\'ultima volta, poi si allontana senza fretta. Nessuno dei due ha vinto.' : 'Vi separate senza un vincitore.',
    sconfitta: bestia ? 'Ti lascia a terra, sanguinante, e se ne va. Sei vivo: per oggi basta.' : 'Sei battuto, ma vivo.',
    fuga: 'Trovi un varco e corri finché il cuore non scoppia. Nessuno ti segue.',
    resa: 'Getti l\'arma.',
  }[s?.esito] ?? '';
  cartaCronista.mostra({ titolo: e.nome, testo: (raggiunto ? 'Non ti lascia andare. ' : '') + testo, righe: r.righe, opzioni: [ESCI] });
}

// ─── Luci vicine (M7, passo 7) ──────────────────────────────────────────
// Le sorgenti di borghi, rocche e campagna (torce, forge) sono molte; PointLight vere solo per le LUCI_VICINE più
// vicine al cavaliere, sempre le stesse (un numero fisso di luci: niente ricompilazione degli shader). Le altre
// restano fiamme e aloni. Con la luce della torre-porta di ogni rocca si resta nelle 4–6 previste.
// Dissolvenza (segnalazione dell'utente, 13/12/2026: «lampioni che si accendono quando passo»): ogni luce vera è piena
// entro `piena` m e scende a zero, con curva morbida, al limite del gruppo (la prima sorgente rimasta fuori); una luce
// resta nel gruppo finché una candidata non è più vicina di `tiene` (fattore e metri); l'intensità segue l'obiettivo con
// la costante `segui` (1/s). `forza`: quanto la luce vera aggiunge al chiarore finto di lanterne e torce (edifici3d.js).
const LUCI_VICINE = { quante: 4, raggio: 70, piena: 8, tiene: [0.8, 3], segui: 5, forza: 0.7 };
const _luciVicine = [];
const _sgFuoco = { x: 0, y: 0, z: 0, colore: FUOCO_CAMPO.colore, intensita: FUOCO_CAMPO.intensita, distanza: FUOCO_CAMPO.distanza };
const _vTorcia = new THREE.Vector3(), _sgTorcia = { x: 0, y: 0, z: 0, colore: TORCIA.colore, intensita: TORCIA.intensita, distanza: TORCIA.distanza };
// Scatti (docs/PRESTAZIONI.md, «Scatti da compilazione»): il numero di luci puntiformi entra nella chiave dei programmi
// degli shader. Se cambia (luci vicine create al primo fotogramma, una luce per ogni torre-porta di rocca o castello),
// ogni materiale si ricompila nel fotogramma in cui entra in vista: sulla scheda vera decine di ms l'una. Quindi il
// numero resta fisso per tutta la partita: le luci vicine nascono subito e le torri-porta hanno LUCI_TORRI posti (le più
// vicine alla camera accese, le altre nascoste; i posti vuoti li tengono luci a intensità 0).
const LUCI_TORRI = 2;
const _riserveTorri = [];
for (let i = 0; i < LUCI_VICINE.quante; i++) {
  const l = new THREE.PointLight('#ff9a40', 0, 14, 1.7);
  l.name = 'luce-vicina';
  scene.add(l);
  _luciVicine.push(l);
}
for (let i = 0; i < LUCI_TORRI; i++) {
  const l = new THREE.PointLight('#ff9a40', 0, 1, 2);
  l.name = 'luce-riserva';
  l.position.set(0, -1e5, 0);
  scene.add(l);
  _riserveTorri.push(l);
}
const _vLuce = new THREE.Vector3();
let _torri = [], _tTorri = 0;
/**
 * Tiene visibili esattamente LUCI_TORRI luci delle torri-porta (le più vicine alla camera) più le riserve che mancano.
 * `rileggi`: cerca di nuovo le luci nella scena (dopo un caricamento); senza, riordina quelle già trovate (ogni secondo).
 */
function fissaLuci(rileggi = true) {
  if (rileggi) {
    _torri = [];
    scene.traverse((o) => { if (o.isPointLight && o.name !== 'luce-vicina' && o.name !== 'luce-riserva') _torri.push(o); });
  }
  const inScena = (o) => { while (o.parent) o = o.parent; return o === scene; };
  const torri = _torri.filter(inScena);
  for (const l of torri) l.userData.d2 = l.getWorldPosition(_vLuce).distanceToSquared(camera.position);
  torri.sort((a, b) => a.userData.d2 - b.userData.d2);
  torri.forEach((l, i) => { l.visible = i < LUCI_TORRI; });
  _riserveTorri.forEach((l, i) => { l.visible = i < LUCI_TORRI - torri.length; });
}
/** Luci puntiformi dentro `o` (oggetto non ancora in scena) spente durante la compilazione: contano quelle della scena. */
function nascondiLuciDi(o) {
  const luci = [];
  o.traverse((x) => { if (x.isPointLight && x.visible) { x.visible = false; luci.push(x); } });
  return () => { for (const l of luci) l.visible = true; };
}
/** Compila in parallelo i materiali non ancora compilati della scena (cavaliere, cavallo, persone…); niente attese. */
function precompilaScena() {
  fissaLuci();
  renderer.compileAsync(scene, camera).then(accodaGeometrie).catch((e) => console.warn('[precompila]', e));
}

// Geometrie caricate prima del primo disegno (docs/PRESTAZIONI.md, «Geometrie caricate in anticipo»). three.js carica
// sulla GPU i buffer di una mesh solo la prima volta che entra nell'inquadratura: nel giro del bosco un fotogramma da
// 45 ms con una geometria nuova (alberi vicini con i loro attributi per istanza, una fattoria che entra in vista…).
// Dopo la compilazione dei programmi, le mesh mai preparate si disegnano una volta, a lotti
// di PREPARA.byte per fotogramma (in un pixel dello schermo), ignorando l'inquadratura: buffer e stati di disegno
// sono pronti prima che servano.
// Si usa uno strato della camera (anche sulle luci, così i programmi restano quelli già compilati).
const PREPARA = { byte: 4 << 20, strato: 31 };
const _preparate = new WeakSet();         // geometrie già passate da qui
let _codaPrepara = [];
const _vistaPrepara = new THREE.Vector4(), _forbicePrepara = new THREE.Vector4();
function accodaGeometrie() {
  scene.traverse((o) => {
    if (o.isLight) { o.layers.enable(PREPARA.strato); return; }
    if (!(o.isMesh || o.isLine || o.isPoints) || !o.geometry || _preparate.has(o.geometry)) return;
    _preparate.add(o.geometry);
    _codaPrepara.push(o);
  });
}
const byteGeometria = (o) => {
  const g = o.geometry;
  let b = g.index ? g.index.array.byteLength : 0;
  for (const k in g.attributes) b += g.attributes[k].array?.byteLength || 0;
  return b + (o.instanceMatrix ? o.instanceMatrix.array.byteLength : 0);
};
function preparaGeometrie(budget = PREPARA.byte) {
  if (!_codaPrepara.length) return;
  const lotto = [];
  for (let b = 0; _codaPrepara.length && (b < budget || !lotto.length);) {
    const o = _codaPrepara.pop();
    if (!o.parent) continue;                // tolta dalla scena intanto
    // Anche le mesh nascoste (livelli della vegetazione senza istanze, che compaiono quando un albero si avvicina):
    // three.js carica i buffer di una mesh visibile anche se ha 0 istanze da disegnare.
    lotto.push({ o, culled: o.frustumCulled, visibile: o.visible });
    o.layers.enable(PREPARA.strato);
    o.frustumCulled = false;
    o.visible = true;
    b += byteGeometria(o);
  }
  if (!lotto.length) return;
  // Sullo schermo, in un solo pixel (forbice), non in un bersaglio a parte: con un bersaglio three.js userebbe altri
  // programmi (niente tone mapping, altro spazio colore), da compilare. Il fotogramma che segue ridisegna tutto.
  const strati = camera.layers.mask, forbice = renderer.getScissorTest();
  renderer.getViewport(_vistaPrepara); renderer.getScissor(_forbicePrepara);
  camera.layers.set(PREPARA.strato);
  renderer.setViewport(0, 0, 1, 1); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
  renderer.render(scene, camera);
  renderer.setScissorTest(forbice); renderer.setScissor(_forbicePrepara); renderer.setViewport(_vistaPrepara);
  camera.layers.mask = strati;
  for (const { o, culled, visibile } of lotto) { o.layers.disable(PREPARA.strato); o.frustumCulled = culled; o.visible = visibile; }
}

let _tLuci = null;
function luciVicine(t, buio) {
  const f = Math.min(1, Math.max(0, (buio - 0.15) / 0.5));
  const st = knight?.stato, L = LUCI_VICINE;
  const tutte = [];
  if (f > 0 && st) {
    // La torcia in mano prende sempre una delle luci vicine: è quella che illumina dove si va.
    if (torciaAccesa()) {
      knight.puntoTorcia(_vTorcia);
      Object.assign(_sgTorcia, { x: _vTorcia.x, y: _vTorcia.y + 0.15, z: _vTorcia.z });
      tutte.push({ sg: _sgTorcia, d: -1, k: 1 });
    }
    if (fuocoCampo?.f.acceso && fuocoCampo.f.object.visible) {
      const F = fuocoCampo, d = Math.hypot(F.lx - st.x, F.lz - st.z);
      if (d < L.raggio) {
        Object.assign(_sgFuoco, { x: F.lx, y: F.f.object.position.y + 0.6, z: F.lz });
        tutte.push({ sg: _sgFuoco, d, k: 1 });
      }
    }
    for (const r of [...rocche, ...villaggi, campagna]) for (const sg of r?.sorgenti ?? []) {
      const d = Math.hypot(sg.x - st.x, sg.z - st.z);
      if (d < L.raggio) tutte.push({ sg, d, k: L.forza });
    }
  }
  // Scelta con isteresi: chi è già nel gruppo vale come se fosse più vicino.
  const nel = new Set(_luciVicine.map((l) => l.userData.sg).filter(Boolean));
  for (const v of tutte) v.chiave = nel.has(v.sg) ? v.d * L.tiene[0] - L.tiene[1] : v.d;
  tutte.sort((a, b) => a.chiave - b.chiave);
  const scelte = tutte.slice(0, L.quante), fuori = tutte.slice(L.quante);
  const limite = Math.max(L.piena + 2, fuori.length ? Math.min(...fuori.map((v) => v.d)) : L.raggio);
  // Le scelte che erano già in una luce restano lì; le nuove prendono le luci libere, partendo da spente.
  const posto = new Map();
  _luciVicine.forEach((l, i) => { const v = scelte.find((q) => q.sg === l.userData.sg); if (v) posto.set(v, i); });
  const libere = _luciVicine.map((_, i) => i).filter((i) => ![...posto.values()].includes(i));
  for (const v of scelte) if (!posto.has(v)) { const i = libere.shift(); posto.set(v, i); _luciVicine[i].userData.livello = 0; }
  const dt = _tLuci === null ? 0 : Math.min(0.2, Math.max(0, t - _tLuci)); _tLuci = t;
  const a = 1 - Math.exp(-dt * L.segui);
  _luciVicine.forEach((l, i) => {
    let v = null;
    for (const [q, k] of posto) if (k === i) v = q;
    let obiettivo = 0;
    if (v) {
      if (l.userData.sg !== v.sg) {
        l.userData.sg = v.sg;
        l.position.set(v.sg.x, v.sg.y, v.sg.z);
        l.color.set(v.sg.colore);
        l.distance = v.sg.distanza;
      } else l.position.set(v.sg.x, v.sg.y, v.sg.z);
      const x = v.d < 0 ? 0 : Math.min(1, Math.max(0, (v.d - L.piena) / (limite - L.piena)));
      obiettivo = v.sg.intensita * v.k * f * (1 - x * x * (3 - 2 * x));
    } else l.userData.sg = null;
    l.userData.livello = (l.userData.livello ?? 0) + (obiettivo - (l.userData.livello ?? 0)) * (dt ? a : 1);
    const tremolio = 0.85 + 0.1 * Math.sin(t * 13.1 + i * 1.7) + 0.05 * Math.sin(t * 23.7 + i);
    l.intensity = l.userData.livello * tremolio;
  });
}

// Fatica per distanza: ogni fotogramma la strada fatta dal cavaliere consuma Forza (il tempo invece
// segue il tempo reale, vedi frame()).
const _prec = { x: 0, y: 0, z: 0 };
function contaPercorso() {
  const k = knight.stato;
  const d = Math.hypot(k.x - _prec.x, k.z - _prec.z);
  const salita = Math.max(0, k.y - _prec.y);
  _prec.x = k.x; _prec.y = k.y; _prec.z = k.z;
  if (d < 1e-6) return;
  // In sella: Forza della camminata (×0,7 con isMounted), la fatica dell'andatura la paga il cavallo (vigore)
  const andatura = k.velocita < 0 || Knight.inSella ? 'camminata' : k.andatura;   // all'indietro si va al passo
  const f0 = Knight.forza.cur;
  Knight.consumaForzaMetri(d, salita, andatura);
  if (seguito3d.fattoreForza < 1) Knight.forza.cur += (f0 - Knight.forza.cur) * (1 - seguito3d.fattoreForza);   // G5: l'Ombra trova la via
  if (Knight.inSella && cavallo) Knight.consumaVigoreMetri(d, cavallo.stato.andatura);
  if (d < 30) { cercaIncontro(d); cercaEventoScena(d); }   // un salto (cambio di Scena, risveglio) non è cammino
  aggiornaPianta();                        // pianta del luogo nella minimappa: scoperte degli edifici (ogni 3 m)
}

// ─── Scene: Tavullia o un blocco del mondo generato ────────────────────

function libera(oggetto) {
  oggetto.traverse((o) => {
    // Geometrie e materiali condivisi tra i blocchi (userData.condivisa): li usa già il blocco nuovo. Disporli
    // qui non libera niente (restano referenziati) e costringe a ricompilare lo shader al cambio di blocco.
    if (!o.geometry?.userData.condivisa) o.geometry?.dispose();
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      if (m.userData.mappaPropria) m.map?.dispose();      // texture fatta per quel solo oggetto (scritte dei cartelli)
      if (!m.userData.condivisa) m.dispose();
    }
  });
}

/** Percentili della pendenza della Scena (gradi), per il confronto con Tavullia (F3). */
function misuraPendenze(t) {
  const n = 128, passo = t.size / n, v = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) v.push(t.getSlope(-t.half + (c + 0.5) * passo, -t.half + (r + 0.5) * passo));
  }
  v.sort((a, b) => a - b);
  const p = (f) => fmt(v[Math.floor(f * (v.length - 1))]);
  return `pendenza p50 ${p(0.5)}° · p90 ${p(0.9)}° · p99 ${p(0.99)}°`;
}

// ─── Giuramento, congedo, tradimento e terre nemiche (G3 passo 3, docs/FACTIONS.md §3) ─────────────────────────────
// Al palazzo di una rocca si giura alla sua casata (se ti accetta: puoGiurare) o ci si congeda; passare a una rivale
// del proprio signore è tradimento. Dopo la prova (un Diario, doppio per chi è incostante) i castelli della casata e
// della sua unione danno alloggio e cure gratis e il signore paga a ogni Diario. Le insegne si tolgono dal diario
// (Zaino): con i colori addosso i borghi delle casate rivali chiudono le porte; senza, si entra ma si può essere
// riconosciuti. Il rischio negli incontri (`ctx.fazione`, rischioTerra) lo usano gli eventi e gli incarichi.
const TIPI_PALAZZO = new Set(['palazzo', 'palazzoMinore', 'palazzoMaggiore', 'palazzetto']);
const TIPI_CURA = new Set(['guaritore', 'infermeria']);
const signoreAttuale = () => (Knight.via === 'giurata' ? casate?.perId.get(Knight.signore) ?? null : null);
const provaFinita = () => !!Knight.servizio && giornoDiGioco() >= Knight.servizio.prova;
/** La casata del signore o una della sua unione: lì i castelli ricevono il cavaliere come uno di casa. */
function diCasa(c) {
  const s = signoreAttuale();
  if (!s || !c) return false;
  return c.id === s.id || (!!s.unione && s.unione === c.unione);
}
function contestoFazione() {
  if (!casate || !knight || scenaAttuale?.tipo !== 'mondo') return null;
  return fazioneIn(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z);
}
/** Come contestoFazione, in un punto qualunque del mondo (m): per il cammino sulla Carta. */
function fazioneIn(x, z) {
  if (!casate) return null;
  const qui = casate.casataDi(x, z);
  const r = rischioTerra(casate, qui, signoreAttuale()?.id ?? null, Knight.insegne !== false, qui ? Knight.repDi(qui.id) : 0, committentiAperti());
  // G4: terre in guerra, più pattuglie (contro chi è nemico); la taglia (stima −5) vale anche senza insegne.
  const w = qui && casate.inGuerra ? casate.inGuerra(qui.id)[0] ?? null : null;
  const guerra = w ? { id: w.id, contro: (w.a.includes(qui.id) ? w.b : w.a)[0] } : null;
  const taglia = !!qui && gradoDi(Knight.repDi(qui.id)).taglia;
  return { casata: qui ? { id: qui.id, nome: qui.nome } : null, signore: signoreAttuale()?.id ?? null, insegne: Knight.insegne !== false,
    terraNemica: r.nemica || taglia, moltiplicatoreOstili: r.moltiplicatore * (r.nemica && guerra ? GUERRA_VISIBILE.pattuglie : 1),
    riconoscimento: taglia ? Math.max(r.riconoscimento, GUERRA_VISIBILE.tagliaRiconosce) : r.riconoscimento, porteChiuse: r.porteChiuse,
    committente: r.committente, guerra, taglia };
}
/** Di ventura: le casate committenti degli incarichi aperti (le loro rivali sono nemiche finché dura il contratto). */
function committentiAperti() {
  if (Knight.via !== 'ventura' || typeof Incarichi === 'undefined') return [];
  return [...new Set((Incarichi.attivi ?? []).map((a) => a.committente?.id).filter(Boolean))];
}
// ─── Conoscenza politica (G3, deciso dall'utente dopo il collaudo di G3) ─────────────────────────────────────────────────
// Di chi sono le terre non si vede da lontano (la nebbia fisica resta quella di G2): lo si sa della casata da cui si
// parte (tutto il suo territorio), entrando in un borgo o in una rocca, da chi ci vive (passanti, pastori, porte di
// villaggi e borghi) e da un assalto. Di una casata si ha notizia se è quella di terre note, la propria (il garzone non
// sa altro: 12/12/2026), il signore, il suo sovrano e le sue alleate dal giuramento, se ti conosce (stima ≠ 0) o se l'hai
// sentita nominare (notizie, voci, incarichi, Libro). I testi del diario nominano solo casate note (fazioni.js legamiCasata, elencoNoti). Gli assalti in terra nemica arrivano
// anche se non sai di esserci. In Libera si sa tutto (Conoscenza.attiva false).
const POLITICA = { luogo: 4000, voce: 2500, assalto: 1500, inizio: 3000 };
const politicaAttiva = () => typeof Conoscenza !== 'undefined' && Conoscenza.attiva && !!Conoscenza.politica && !!casate;
/** Si ha notizia della casata (comune, ordine) con questo id? */
const idNoto = (id) => { const x = casate?.perId.get(id) ?? casate?.altra?.(id); return !!x && casataNota(x); };
/** Un'unione si conosce (di nome) se se ne conosce un membro. */
const unioneNota = (u) => !!u && u.membri.some(idNoto);
/** La casata della rocca di partenza (quella che ha cresciuto il garzone). */
function casataDiPartenza() {
  const sito = carta?.luoghi?.find((l) => l.partenza);
  return sito && casate ? casate.perLuogo(sito.id) ?? casate.casataDi(sito.x, sito.z) : null;
}
/** Al giuramento (o all'investitura) si sanno il signore, il suo sovrano e le sue alleate dirette (12/12/2026). */
function conosciAlGiuramento(id) { if (politicaAttiva() && id) Conoscenza.conosci(...casateDelGiuramento(casate, id)); }
/** Ciò che il garzone sa all'inizio (e, per le partite di prima, ciò che il cavaliere sa già): una volta per partita. */
function iniziaPolitica() {
  if (!politicaAttiva()) return;
  // Storie di prima della regola del 12/12/2026: sapevano più di quanto avessero guadagnato. Si torna alla regola nuova
  // (le stime e le affiliazioni restano; le terre viste si tengono, tranne per il garzone ancora nella Veglia).
  if (Conoscenza.politicaIniziata && (Conoscenza.regolaCasate ?? 1) < Conoscenza.REGOLA_CASATE) {
    Conoscenza.casate = new Set();
    if (Calendar.inVeglia) Conoscenza.politica.fill(0);
    Conoscenza.politicaIniziata = false;
    Conoscenza.versionePolitica++;
  }
  Conoscenza.regolaCasate = Conoscenza.REGOLA_CASATE;
  if (Conoscenza.politicaIniziata) return;
  Conoscenza.politicaIniziata = true;
  const T = casate.territorio, sito = carta.luoghi?.find((l) => l.partenza);
  const c = casataDiPartenza();
  const i = c ? casate.casate.indexOf(c) : -1;
  // Il garzone sa le terre della sua casata (anche attorno al borgo, ma non quelle dei vicini) e il suo nome; il nome del
  // sovrano dall'unione. Alleate, rivali e confinanti si scoprono (voci, viaggi, incarichi). 12/12/2026.
  if (c) Conoscenza.notaCelle((k) => T[k] === i);
  if (sito) Conoscenza.notaPolitica(sito.x, sito.z, POLITICA.inizio, (k) => T[k] === i || T[k] < 0);
  Conoscenza.conosci(...casateIniziali(casate, carta, c?.id ?? null));
  // Dopo l'investitura (partite di prima): le alleate della propria casata e il signore.
  if (!Calendar.inVeglia) { conosciAlGiuramento(c?.id); conosciAlGiuramento(signoreAttuale()?.id); }
  for (const x of [...casate.casate, ...casate.citta, ...casate.ordini]) {
    if (Knight.repDi(x.id) !== 0 || Knight.affiliazioni.includes(x.id)) Conoscenza.conosci(x.id);
  }
}
/** Si viene a sapere di chi sono le terre entro `raggio` m da (x, z). → { casata (o null), nuovo }. */
function sappiDiQui(x, z, raggio) {
  const c = casate?.casataDi(x, z) ?? null;
  if (!politicaAttiva()) return { casata: c, nuovo: false };
  const prima = Conoscenza.politicaNota(x, z);
  Conoscenza.notaPolitica(x, z, raggio);
  const nome = c ? Conoscenza.conosci(c.id) : false;
  return { casata: c, nuovo: !prima || nome };
}
const frasePolitica = (c) => (c ? `Queste sono terre della ${c.nome}.` : 'Queste sono terre di nessuno: qui non comanda alcuna casata.');
/** Chi ci vive te lo dice: nella cronaca (e in un messaggio) solo se è una cosa che non sapevi. */
function sappiDaChiCiVive(raggio = POLITICA.voce) {
  if (!politicaAttiva() || !knight || scenaAttuale?.tipo !== 'mondo') return null;
  const r = sappiDiQui(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z, raggio);
  if (r.nuovo) { annotaCronaca(frasePolitica(r.casata)); messaggio(frasePolitica(r.casata)); }
  return r;
}
/** Di una casata si ha notizia? (In Libera sempre.) Anche se se ne conoscono le terre senza averne sentito il nome. */
let _casateDelleTerre = null, _verTerre = -1;
function casataNota(c) {
  if (!politicaAttiva()) return true;
  if (Conoscenza.conosciuta(c.id) || Knight.repDi(c.id) !== 0 || Knight.affiliazioni.includes(c.id)
    || (Knight.via === 'giurata' && Knight.signore === c.id)) return true;
  if (c.tipo === 'citta' || c.tipo === 'ordine') return false;
  if (_verTerre !== Conoscenza.versionePolitica) {
    _verTerre = Conoscenza.versionePolitica;
    _casateDelleTerre = new Set();
    const T = casate.territorio;
    for (let k = 0; k < T.length; k++) if (T[k] >= 0 && Conoscenza.politica[k]) _casateDelleTerre.add(casate.casate[T[k]].id);
  }
  return _casateDelleTerre.has(c.id);
}
// ─── Il mondo che si muove (G4, docs/FACTIONS.md §4): il ponte fra la cronaca e il gioco ──────────────────────────────
// La cronaca (js/mondo/cronaca.js) comincia con il calendario ufficiale (dopo la Veglia; in Libera subito) e va avanti un
// giro (5 giorni) alla volta, al massimo uno per fotogramma, e la vista delle casate si rifà nel fotogramma dopo: niente
// scatti anche dopo un lungo viaggio. `casate` è la vista viva (stessa interfaccia di G3); `casateBase` le casate generate.
// Ogni fatto va a News.fatto (formato concordato, docs/NEWS_SYSTEM.md): le notizie nei luoghi le legge la parte di Missioni.
// Una rocca che cambia padrone: le sue terre tornano «di cui non sai» finché non lo vieni a sapere (sappiFatto, o di persona).
let casateBase = null, cronacaStato = null, cronacaPasso0 = 0, _vistaDaRifare = false;
const cronacaAttiva = () => !!casateBase && !!carta && !PROVA_PRESTAZIONI && !VISITA;
/** Dopo il caricamento della Carta: le casate di G3 e, se c'è, la cronaca salvata della stessa Carta. */
function preparaCronaca(salvata) {
  // Partite sicure: le casate di base salvate col mondo della partita (carta.casate, js/mondo/lavoratore.js), se ci sono.
  casateBase = carta ? (carta.casate ? costruisciCasate(carta, carta.casate) : generaCasate(carta)) : null;
  cronacaStato = null; _vistaDaRifare = false;
  if (casateBase && salvata && salvata.seme === carta.seme && salvata.stato?.v === CRONACA.versione) {
    cronacaStato = salvata.stato; cronacaPasso0 = salvata.passo0 | 0;
  }
  if (casateBase && cronacaAttiva()) preparaContestoCronaca(carta, casateBase);   // al caricamento, non al primo giro
  casate = cronacaStato ? vistaCronaca(casateBase, cronacaStato, carta) : casateBase;
}
/** Giorni della cronaca (dal suo inizio). */
const giornoCronaca = () => Math.floor((Calendar.passiTotali - cronacaPasso0) / CALENDAR.PASSI_PER_GIORNO);
/** Ogni fotogramma: costa un confronto, tranne il fotogramma di un giro (≤ qualche ms) e quello dopo (la vista). */
function aggiornaCronaca() {
  if (!cronacaAttiva() || Calendar.inVeglia) return;
  if (!cronacaStato) { cronacaStato = iniziaCronaca(carta, casateBase); cronacaPasso0 = Calendar.passiTotali; return; }
  if (_vistaDaRifare) { _vistaDaRifare = false; cambiaVista(); return; }
  const prossimo = (cronacaStato.giri + 1) * CRONACA.giroMinore;
  if (giornoCronaca() < prossimo) return;
  const fatti = avanzaCronaca(cronacaStato, carta, casateBase, prossimo);
  for (const fx of fatti) pubblicaFatto(fx);
  _vistaDaRifare = true;
}
/** La vista nuova: le terre passate di mano tornano ignote (in Storia), le cache che dipendono dalle casate si rifanno. */
function cambiaVista() {
  const prima = casate;
  casate = vistaCronaca(casateBase, cronacaStato, carta);
  _verTerre = -1;
  if (!politicaAttiva() || !prima?.territorio) return;
  const A = prima.territorio, B = casate.territorio, P = Conoscenza.politica;
  if (P.length !== B.length) return;
  const qui = scenaAttuale?.tipo === 'mondo' && knight ? { x: scenaAttuale.cx + knight.stato.x, z: scenaAttuale.cz + knight.stato.z } : null;
  let cambiate = 0;
  for (let k = 0; k < B.length; k++) if (A[k] !== B[k] && P[k]) { P[k] = 0; cambiate++; }
  if (!cambiate) return;
  Conoscenza.versionePolitica++;
  if (qui) Conoscenza.notaPolitica(qui.x, qui.z, POLITICA.voce);      // dove sei lo vedi da te
}
/** Un borgo che ha cambiato signore, visto la prima volta: entrandoci (controllaBorghiNemici) dopo il passaggio. */
function borgoCambiato(l) {
  const p = cronacaStato?.presi?.[l.id], o = cronacaStato?.origine?.[l.id];
  if (p || (o && cronacaStato.proprietari[l.id] !== o)) primaVoltaCronaca('cronaca.signore');
}
/** Un fatto della cronaca alle notizie: il Passo è quello del calendario di gioco (la cronaca conta da cronacaPasso0). */
function pubblicaFatto(fx) {
  if (typeof News === 'undefined' || !News.fatto) return;
  News.fatto({ ...fx, passo: cronacaPasso0 + fx.giorno * CALENDAR.PASSI_PER_GIORNO });
}
/**
 * Punto di aggancio per le notizie (Missioni): il cavaliere ha saputo per certo di un fatto. Se è un passaggio di mano
 * (borgo preso, ribellione, casata estinta), ora sa di chi sono quelle terre: le celle della rocca tornano note.
 */
function sappiFatto(f) {
  if (!politicaAttiva() || !f) return;
  const T = casate.territorio, base = carta.cella, L = f.luogo && typeof f.luogo === 'object' ? f.luogo : null;
  const x = Number.isFinite(f.x) ? f.x : L?.x, z = Number.isFinite(f.z) ? f.z : L?.z;
  if (!/^(borgo\.preso|ribellione|casata\.estinta)$/.test(f.tipo) || !Number.isFinite(x)) return;
  const k0 = Math.floor(z / base) * carta.cols + Math.floor(x / base), i = T[k0];
  if (i == null || i < 0) return;
  // Le celle della stessa casata entro il raggio di una rocca grande attorno al fatto.
  Conoscenza.notaPolitica(x, z, POLITICA.luogo, (k) => T[k] === i);
  for (const id of f.casate ?? []) Conoscenza.conosci(id);
}
// ─── Effetti visibili della cronaca e della stima (G4) ──────────────────────────────────────────────────────────────
// Terre in guerra: più pattuglie per chi vi è nemico (moltiplicatore degli eventi in terra nemica) e un avviso entrando.
// Assedio: il borgo assediato chiude le porte a tutti; fuori dalle mura, verso chi assedia, l'accampamento (le tende dei
// luoghi di passo, passi3d.js: nessun modello nuovo), costruito con il blocco. Stima: guardie, prezzi, corte (gradoDi).
const GUERRA_VISIBILE = { pattuglie: 1.5, tagliaRiconosce: 0.5, campi: 2, distanza: 70, apertura: 0.6 };
/** La fazione che comanda in un luogo: la città o l'ordine che ci sta, o la casata della rocca, o quella delle terre. */
function fazioneDelLuogo(l) {
  if (!casate || !l) return null;
  if (l.sito || l.id == null) return casate.casataDi(l.x, l.z);
  return casate.fazioneDiLuogo(l.id) ?? casate.perLuogo(l.id) ?? casate.casataDi(l.x, l.z);
}
/** Righe della scheda di una casata: le sue guerre e i suoi assedi di oggi. */
function guerreDi(c) {
  if (!casate.inGuerra) return [];
  return casate.inGuerra(c.id).map((w) => {
    const contro = inStoria() && Calendar.inVeglia ? 'una casata lontana, dicono' : elencoNoti(casate, w.a.includes(c.id) ? w.b : w.a, idNoto,
      { ignota: 'una casata d\'oltre confine', ignote: (n) => `${n} casate d'oltre confine` });
    const as = w.assedio, rocca = as ? casate.luogoRocca(as.rocca)?.nome : null;
    const aiuto = w.aiuto && casate.giorno - w.aiuto.giorno <= CRONACA.cavaliere.durata
      ? (w.aiuto.per === c.id || (w.a.includes(c.id) ? w.a : w.b).includes(w.aiuto.per) ? ' · hai combattuto per lei' : ' · hai combattuto contro di lei') : '';
    return { nome: 'In guerra', info: `contro ${contro}${as && rocca ? ` · ${as.da === c.id ? 'assedia' : 'è assediata a'} ${rocca}` : ''}${aiuto}`,
      destra: `da ${Math.max(1, casate.giorno - w.dal)} giorni` };
  });
}
/** Ogni secondo: entrando nelle terre di una casata in guerra lo si viene a sapere (una volta per guerra). */
const _guerreViste = new Set();
function avvisaGuerra() {
  if (!nelMondo() || !casate?.inGuerra || cartaCronista.aperta) return;
  const f = contestoFazione();
  if (!f?.guerra) return;
  const k = `${f.guerra.id}:${f.casata.id}`;
  if (_guerreViste.has(k)) return;
  _guerreViste.add(k);
  const contro = casate.perId.get(f.guerra.contro);
  const t = `Queste terre sono in guerra: la ${f.casata.nome} combatte contro la ${contro?.nome ?? 'casata vicina'}. Sulle strade girano più armati.`;
  if (politicaAttiva()) { Conoscenza.conosci(f.casata.id, f.guerra.contro); sappiDiQui(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z, POLITICA.voce); }
  annotaCronaca(t); messaggio(t);
  primaVoltaCronaca('cronaca.guerra');
}
/** Alla porta di un borgo assediato (solo in Storia; in Libera niente vincoli). */
function respingiAssedio(l, as) {
  respingiSenzaCarta(l);
  const da = casate.perId.get(as.da)?.nome ?? 'una casata nemica', di = casate.perId.get(as.contro)?.nome ?? 'la casata';
  annotaCronaca(`${l.nome ?? 'Il borgo'} è assediato dalla ${da}: le porte restano chiuse.`);
  cartaCronista.mostra({ titolo: 'Le porte sbarrate',
    testo: `${l.nome ?? 'Il borgo'} è sotto assedio: la ${da} stringe le mura della ${di}. Dal camminamento ti gridano di andartene: nessuno apre, finché dura.`,
    opzioni: [ESCI] });
  primaVoltaCronaca('cronaca.assedio');
}
/** Gli accampamenti degli assedianti (luoghi di passo finti, tipo 'accampamento', variante 'soldati'), per vista. */
let _campiVista = null, _campi = [];
function accampamentiAssedio() {
  if (!casate?.guerre || !carta) return [];
  if (_campiVista === casate) return _campi;
  _campiVista = casate; _campi = [];
  for (const w of casate.guerre) {
    const as = w.assedio, l = as && carta.luoghi?.find((x) => x.id === Number(as.rocca));
    if (!l) continue;
    // Verso la rocca più vicina di chi assedia (o a caso, dal seme).
    const sue = (casate.perId.get(as.da)?.rocche ?? []).map((id) => carta.luoghi.find((x) => x.id === id)).filter(Boolean);
    const verso = sue.sort((a, b) => Math.hypot(a.x - l.x, a.z - l.z) - Math.hypot(b.x - l.x, b.z - l.z))[0];
    const a0 = verso ? Math.atan2(verso.z - l.z, verso.x - l.x) : (l.id * 2.4) % 6.283;
    const d = (l.raggioPiani ?? 300) + GUERRA_VISIBILE.distanza;
    let messi = 0;
    for (const k of [0.5, -0.5, 1.5, -1.5, 2.5, -2.5]) {
      if (messi >= GUERRA_VISIBILE.campi) break;
      const a = a0 + k * GUERRA_VISIBILE.apertura;
      const x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d;
      if (!(quotaFinale(carta, x, z) > 2)) continue;                       // non in mare
      _campi.push({ tipo: 'accampamento', variante: 'soldati', id: `assedio.${l.id}.${messi}`, x, z, assedio: as });
      messi++;
    }
  }
  return _campi;
}
/** Alla porta del palazzo di una casata che non ti vuole (stima −3 o meno): non si entra. → true se respinto. */
function cortaChiusa(e, luogo) {
  if (!inStoria() || Calendar.inVeglia || !TIPI_PALAZZO.has(e.tipo) || luogo?.tipo !== 'rocca' || !casate) return false;
  const c = casate.perLuogo(luogo.id);
  if (!c || signoreAttuale()?.id === c.id || gradoDi(Knight.repDi(c.id)).corte !== 'chiusa') return false;
  cartaCronista.mostra({ titolo: e.nome, testo: `Un servo socchiude la porta e la richiude subito: alla corte della ${c.nome} il tuo nome non è gradito.`,
    nota: `Stima: ${gradoDi(Knight.repDi(c.id)).nome}`, opzioni: [ESCI] });
  return true;
}
/**
 * Aggancio per le spiegazioni «la prima volta» (sessione HUD): il giocatore vede per la prima volta una guerra
 * ('cronaca.guerra'), un assedio ('cronaca.assedio') o un borgo che ha cambiato signore ('cronaca.signore'). Guida
 * (js/data/guida.js) decide se spiegarlo: solo la prima volta, solo in Storia, non nella Veglia.
 */
function primaVoltaCronaca(chiave) { if (typeof Guida !== 'undefined') Guida.spiegaUnaVolta(chiave); }
/**
 * Il cavaliere ha combattuto per `idCasata` in una sua guerra (battaglia, assedio, villaggio difeso): punto d'aggancio
 * per gli incarichi delle fasi della guerra (Missioni). Pesa sugli esiti di battaglie e assedi per un Diario
 * (CRONACA.cavaliere, modesto); la casata ti stima di più (REPUTAZIONE.azioni.difesa), il capo dell'altra parte meno
 * (azioni.soldati). `punti`: 1 per uno scontro, 2 per un'impresa grande. → { guerra, contro } o null se non è in guerra.
 */
function aiutaInGuerra(idCasata, punti = 1) {
  if (!cronacaStato || !casate) return null;
  const r = aiutoCronaca(cronacaStato, idCasata, punti);
  if (!r) return null;
  const c = casate.perId.get(idCasata), x = casate.perId.get(r.contro);
  Knight.cambiaRep(idCasata, REPUTAZIONE.azioni.difesa, c?.nome);
  if (x) Knight.cambiaRep(x.id, REPUTAZIONE.azioni.soldati, x.nome);
  annotaCronaca(`Hai combattuto per la ${c?.nome ?? 'casata'} nella sua guerra contro la ${x?.nome ?? 'casata nemica'}.`);
  _vistaDaRifare = true;                                   // la scheda della guerra mostra l'aiuto
  return r;
}
/**
 * Ogni secondo (in Storia): le stime tornano piano verso 0 senza fatti con la fazione (stimaNelTempo, REPUTAZIONE.ritorno);
 * la casata tradita non dimentica. Ogni voce ricorda da quando e da che valore (Knight.cambiaRep).
 */
function stimeNelTempo() {
  if (!inStoria() || Calendar.inVeglia) return;
  const oggi = giornoDiGioco();
  for (const r of Knight.reputazione) {
    if (!Number.isFinite(r.giorno)) { r.giorno = oggi; r.base = r.val; continue; }   // partite di prima: da oggi
    const tradita = Knight.sciolti.some((x) => x.id === r.id && x.tradimento);
    const v = stimaNelTempo(r.base ?? r.val, oggi - r.giorno, tradita);
    if (v !== r.val) r.val = v;
  }
}
/** Lo stato della cronaca per il salvataggio (Save.statoCronaca). */
const statoCronaca = () => (cronacaStato && carta ? { seme: carta.seme, passo0: cronacaPasso0, stato: cronacaStato } : null);

/** Ogni secondo: servizio creato per le partite di prima, fine della prova, paga a ogni Diario. */
function controllaServizio() {
  if (!inStoria() || Calendar.inVeglia) return;
  const s = signoreAttuale(), oggi = giornoDiGioco();
  if (!s) return;
  if (!Knight.servizio) Knight.servizio = { dal: oggi, prova: oggi, paga: oggi };
  const sv = Knight.servizio;
  if (!sv.provaAnnunciata && oggi >= sv.prova) {
    sv.provaAnnunciata = true;
    if (sv.prova > sv.dal) {
      annotaCronaca(`La ${s.nome} ti riconosce come suo: finita la prova, alloggio e cure gratis nei castelli della casata e della sua unione, e la paga a ogni Diario.`);
    }
  }
  if (oggi >= sv.prova && oggi - sv.paga >= GIURAMENTO.pagaOgni) {
    const volte = Math.floor((oggi - sv.paga) / GIURAMENTO.pagaOgni);
    sv.paga += volte * GIURAMENTO.pagaOgni;
    Knight.oro += volte * GIURAMENTO.paga;
    annotaCronaca(`Paga della ${s.nome}: ${volte * GIURAMENTO.paga} oro.`);
    salvaOra();
  }
}
/** Le scelte della casata alla porta di un edificio di rocca (palazzo: giurare, congedarsi, alloggio; guaritore: cure). */
function opzioniCasata(tipo, luogo) {
  if (!inStoria() || Calendar.inVeglia || !casate || !luogo || luogo.sito) return [];
  if (luogo.tipo !== 'rocca') return opzioniAltre(tipo, luogo);
  const c = casate.perLuogo(luogo.id);
  if (!c) return [];
  const out = [], s = signoreAttuale(), oggi = giornoDiGioco();
  const diQui = diCasa(c) && provaFinita();
  if (TIPI_PALAZZO.has(tipo)) {
    // G4: la corte secondo la stima (REPUTAZIONE.corte): in anticamera non si giura; da ospite il letto è gratis.
    const corte = s?.id === c.id ? 'ospite' : gradoDi(Knight.repDi(c.id)).corte;
    if (s?.id === c.id) out.push({ testo: 'Congedarti dal servizio', scegli: () => confermaCongedo(c) });
    else {
      const v = corte === 'anticamera' ? { ok: false, perche: 'ti ricevono solo in anticamera' }
        : puoGiurare(c, { onore: Knight.onore, rep: Knight.repDi(c.id), sciolti: Knight.sciolti, oggi });
      out.push({ testo: `Giurare fedeltà alla ${c.nome}`, disponibile: v.ok, etichetta: v.ok ? '' : `(${v.perche})`,
        scegli: () => confermaGiuramento(c) });
    }
    if (!(diQui || corte === 'ospite')) {
      // Visibile anche senza diritto: il giocatore impara che al castello si dorme con la stima o il giuramento.
      out.push({ testo: 'Chiedere un letto al castello', disponibile: false, etichetta: '(solo per chi ha giurato alla casata o ne è ospite)' });
    }
    if (diQui || corte === 'ospite') {
      const sera = Calendar.indiceNelGiorno() >= 4;
      out.push({ testo: `Chiedere un letto al castello (gratis${sera ? `; ${testoSonno({ forza: 15, salute: 10 })}` : ''})`, disponibile: sera, etichetta: '(da Vespri)', scegli: () => {
        const testo = dormiNelBorgo({ dove: 'al castello', forza: 15, salute: 10 });
        annotaCronaca(testo); salvaOra();
        cartaCronista.mostra({ titolo: 'Al castello', testo: 'Un servo ti accompagna a un letto nella torre: sei uno di casa.', righe: [testo], opzioni: [ESCI] });
      } });
    }
  }
  if (TIPI_CURA.has(tipo) && diQui) {
    const ferito = Knight.salute.cur < Knight.salute.max;
    out.push({ testo: 'Farti curare dal cerusico della casata (gratis)', disponibile: ferito, etichetta: '(non sei ferito)', scegli: () => {
      Calendar.avanzaMinuti(90);
      Knight.salute.cur = Math.min(Knight.salute.max, Knight.salute.cur + 30);
      annotaCronaca(`Curato dal cerusico della ${c.nome}.`); salvaOra();
      cartaCronista.mostra({ titolo: 'Il cerusico', testo: 'Per un uomo della casata non si chiede compenso. Bende pulite, un decotto, un\'ora e mezza di pazienza.', opzioni: [ESCI] });
    } });
  }
  return out;
}
// Città libere e ordini (G3 passo 4): affiliarsi al palazzo della città o nella chiesa del monastero; da affiliati,
// letto (palazzo della città, foresteria del monastero; da Vespri) e cure (guaritore, infermeria) gratis.
const LUOGO_AFFILIAZIONE = { citta: TIPI_PALAZZO, ordine: new Set(['chiesa']) };
const LETTO_AFFILIATI = { citta: TIPI_PALAZZO, ordine: new Set(['foresteria']) };
// Articoli dei nomi di città e ordini: «l'Ordine», «la Confraternita», «i Fratelli», «il Comune».
const art = (n) => (/^Ordine/.test(n) ? 'l\'' : /^Confraternita/.test(n) ? 'la ' : /^Fratelli/.test(n) ? 'i ' : 'il ');
const di = (n) => (/^Ordine/.test(n) ? 'dell\'' : /^Confraternita/.test(n) ? 'della ' : /^Fratelli/.test(n) ? 'dei ' : 'del ');
function opzioniAltre(tipo, luogo) {
  const x = casate.fazioneDiLuogo(luogo.id);
  if (!x) return [];
  const out = [], dentro = Knight.affiliazioni.includes(x.id);
  const chi = x.tipo === 'ordine' ? 'confraternita' : 'cittadinanza';
  if (LUOGO_AFFILIAZIONE[x.tipo]?.has(tipo)) {
    if (dentro) out.push({ testo: x.tipo === 'ordine' ? `Lasciare ${art(x.nome)}${x.nome}` : `Rinunciare alla cittadinanza ${di(x.nome)}${x.nome}`, scegli: () => {
      Knight.affiliazioni = Knight.affiliazioni.filter((id) => id !== x.id);
      annotaCronaca(`Lasci la ${chi} ${di(x.nome)}${x.nome}.`); salvaOra();
      cartaCronista.mostra({ titolo: x.nome, testo: 'Il tuo nome si cancella dal registro, senza rancore.', opzioni: [ESCI] });
    } });
    else {
      const v = puoAffiliarsi(x, { onore: Knight.onore, rep: Knight.repDi(x.id), signore: signoreAttuale()?.id ?? null }, casate);
      out.push({ testo: x.tipo === 'ordine' ? `Entrare fra i confratelli laici ${di(x.nome)}${x.nome}` : `Chiedere la cittadinanza ${di(x.nome)}${x.nome}`,
        disponibile: v.ok, etichetta: v.ok ? '' : `(${v.perche})`, scegli: () => {
          Knight.affiliazioni.push(x.id);
          Knight.cambiaRep(x.id, 1, x.nome);
          annotaCronaca(x.tipo === 'ordine' ? `Entri fra i confratelli laici ${di(x.nome)}${x.nome}.` : `Diventi cittadino ${di(x.nome)}${x.nome}.`);
          salvaOra();
          cartaCronista.mostra({ titolo: x.nome, testo: x.tipo === 'ordine'
            ? 'Il priore scrive il tuo nome nel libro dei confratelli. Nei monasteri dell\'ordine troverai un letto e le cure dei frati, senza pagare.'
            : 'Il notaio del comune scrive il tuo nome nel registro dei cittadini. Qui avrai un letto e le cure senza pagare.',
          righe: [x.tipo === 'ordine' ? 'L\'ordine non chiede di lasciare il tuo signore.' : 'Se un giorno servirai un nemico della città, ti cancellerà dal registro.'],
          opzioni: [ESCI] });
        } });
    }
  }
  if (dentro && LETTO_AFFILIATI[x.tipo]?.has(tipo)) {
    const sera = Calendar.indiceNelGiorno() >= 4;
    const st = sera ? `; ${testoSonno({ forza: 15, salute: 10 })}` : '';
    out.push({ testo: x.tipo === 'ordine' ? `Chiedere un letto ai frati (gratis${st})` : `Chiedere un letto al palazzo del comune (gratis${st})`,
      disponibile: sera, etichetta: '(da Vespri)', scegli: () => {
        const testo = dormiNelBorgo({ dove: x.tipo === 'ordine' ? 'in foresteria' : 'al palazzo del comune', forza: 15, salute: 10 });
        annotaCronaca(testo); salvaOra();
        cartaCronista.mostra({ titolo: x.nome, testo: x.tipo === 'ordine' ? 'Una cella pulita, una coperta di lana e il canto di compieta.' : 'Una stanza sopra la sala del consiglio, per chi è dei loro.', righe: [testo], opzioni: [ESCI] });
      } });
  }
  if (dentro && TIPI_CURA.has(tipo)) {
    const ferito = Knight.salute.cur < Knight.salute.max;
    out.push({ testo: x.tipo === 'ordine' ? 'Farti curare dai frati (gratis)' : 'Farti curare dal medico del comune (gratis)',
      disponibile: ferito, etichetta: '(non sei ferito)', scegli: () => {
        Calendar.avanzaMinuti(90);
        Knight.salute.cur = Math.min(Knight.salute.max, Knight.salute.cur + 30);
        annotaCronaca(`Curato ${x.tipo === 'ordine' ? 'dai frati' : 'dal medico'} ${di(x.nome)}${x.nome}.`); salvaOra();
        cartaCronista.mostra({ titolo: x.nome, testo: 'Bende pulite, un decotto, un\'ora e mezza di pazienza. Nessuno ti chiede una moneta.', opzioni: [ESCI] });
      } });
  }
  return out;
}
function confermaGiuramento(c) {
  const s = signoreAttuale(), oggi = giornoDiGioco();
  const tradimento = !!s && casate.relazione(s.id, c.id) === -1;
  const prova = giorniDiProva(Knight.sciolti, oggi);
  const righe = [
    s ? (tradimento ? `Lasci la ${s.nome}, rivale di questa casata: è tradimento. Onore ${GIURAMENTO.tradimento.onore}, la ${s.nome} e i suoi alleati ti saranno nemici e non ti riprenderanno.`
      : `Lasci il servizio della ${s.nome}: la stima di quella casata cala un poco.`) : 'Lasci la ventura: da qui servi un signore.',
    `Prova: ${prova} giorni di servizio prima di alloggio e cure gratis nei castelli e della paga (${GIURAMENTO.paga} oro a ogni Diario).`,
    'Obblighi: i nemici della casata sono i tuoi; nei loro borghi, con i suoi colori addosso, le porte restano chiuse.',
  ];
  if (incostanza(Knight.sciolti, oggi) >= 1) righe.push('Si comincia a dire che cambi signore spesso: le casate d\'onore se ne ricordano.');
  cartaCronista.mostra({
    segno: 'signore',
    titolo: `Il giuramento alla ${c.nome}`,
    testo: `${c.signore.donna ? 'La' : 'Il'} ${c.signore.titolo} ${c.signore.nome} ti ascolta dal suo seggio. «Mi offri la tua spada. Sai che cosa chiedo in cambio.»`,
    righe,
    opzioni: [
      { testo: 'Inginocchiarti e giurare', scegli: () => { giuraA(c, tradimento); } },
      { testo: 'Non ora', scegli: () => cartaCronista.chiudi() },
    ],
  });
}
function giuraA(c, tradimento) {
  const s = signoreAttuale(), oggi = giornoDiGioco();
  const prova = giorniDiProva(Knight.sciolti, oggi);
  if (s) sciogli(s, tradimento);
  Knight.via = 'giurata';
  Knight.signore = c.id;
  conosciAlGiuramento(c.id);
  Knight.servizio = { dal: oggi, prova: oggi + prova, paga: oggi + prova };
  Knight.cambiaRep(c.id, 1, c.nome);
  // Le città nemiche del nuovo signore non ti tengono fra i loro (G3 passo 4).
  for (const id of [...Knight.affiliazioni]) {
    if (!casate.cittaNemica(id, c.id)) continue;
    Knight.affiliazioni = Knight.affiliazioni.filter((x) => x !== id);
    annotaCronaca(`Il ${casate.altra(id)?.nome ?? 'comune'} ti cancella dai suoi registri: servi un suo nemico.`);
  }
  annotaCronaca(`Giuri fedeltà alla ${c.nome}${tradimento && s ? `, tradendo la ${s.nome}` : ''}: ${prova} giorni di prova.`);   // nel diario, non fra le notizie
  aggiornaLivrea(); salvaOra();
  cartaCronista.mostra({ titolo: 'Al servizio', testo: `Ora porti i colori della ${c.nome}.`, opzioni: [ESCI] });
}
/** Scioglie il giuramento in corso: congedo in pace o tradimento (Onore, stima della casata, dei suoi alleati e unione). */
function sciogli(s, tradimento) {
  const oggi = giornoDiGioco(), T = GIURAMENTO.tradimento;
  Knight.sciolti.push({ id: s.id, giorno: oggi, tradimento: !!tradimento });
  if (tradimento) {
    Knight.modificaOnore(T.onore);
    Knight.cambiaRep(s.id, T.repTradita, s.nome);
    const amici = new Set([...casate.alleati(s.id), ...(casate.unioneDi(s.id)?.membri ?? [])]);
    amici.delete(s.id);
    for (const id of amici) Knight.cambiaRep(id, T.repAlleati, casate.perId.get(id)?.nome);
    annotaCronaca(`Hai tradito la ${s.nome}: la voce corre, e i suoi alleati non lo dimenticano.`);   // nel diario, non fra le notizie
  } else Knight.cambiaRep(s.id, GIURAMENTO.congedo.rep, s.nome);
  Knight.via = 'ventura';
  Knight.signore = null;
  Knight.servizio = null;
}
function confermaCongedo(c) {
  cartaCronista.mostra({
    titolo: 'Il congedo',
    testo: `Chiedi licenza ${c.signore.donna ? 'alla' : 'al'} ${c.signore.titolo} ${c.signore.nome} di lasciare il servizio.`,
    righe: ['In pace, con il permesso del signore: l\'Onore non cambia, la stima della casata cala un poco.',
      'Torni di ventura, con i tuoi colori. Una casata lasciata in pace può riprenderti.',
      ...(incostanza(Knight.sciolti, giornoDiGioco()) >= 1 ? ['Un altro giuramento sciolto: si comincia a dire che sei incostante.'] : [])],
    opzioni: [
      { testo: 'Congedarti', scegli: () => {
        sciogli(c, false);
        annotaCronaca(`Congedo dalla ${c.nome}: torni di ventura.`);
        const fine = () => { aggiornaLivrea(); salvaOra(); cartaCronista.mostra({ titolo: 'Di ventura', testo: 'Riponi i colori del signore. La strada è di nuovo tua.', opzioni: [ESCI] }); };
        if (!Knight.stemma) scegliStemma(fine); else fine();
      } },
      { testo: 'Restare al servizio', scegli: () => cartaCronista.chiudi() },
    ],
  });
}
/** Riga delle insegne nello Zaino del diario (dopo l'investitura): portarle o toglierle. */
function rigaInsegne() {
  if (!Knight.via) return [];
  const s = signoreAttuale(), su = Knight.insegne !== false;
  return [{ nome: su ? 'Insegne addosso' : 'Senza insegne',
    info: su ? (s ? `i colori della ${s.nome}: chi li vede sa chi servi` : 'i tuoi colori di ventura') : 'nessuno sa chi servi; ti si può ancora riconoscere',
    azione: su ? 'Togli' : 'Rimetti', scegli: () => { cambiaInsegne(); _rigaZaino = null; diario.apri('zaino'); } }];
}
/** Togliere o rimettere le insegne (dal diario): dieci minuti per cambiarsi la sopravveste. */
function cambiaInsegne() {
  Knight.insegne = Knight.insegne === false;
  Calendar.avanzaMinuti(10);
  annotaCronaca(Knight.insegne ? 'Rimetti le tue insegne.' : 'Togli le insegne: nessuno, a vederti, sa chi servi.');
  aggiornaLivrea(); salvaOra();
}
// Borghi e rocche delle casate rivali del signore: una volta per ingresso (si riazzera uscendo).
const _ingressiNemici = new Set();
function controllaBorghiNemici() {
  if (!casate || !knight || !inStoria() || cronista || scenaAttuale?.tipo !== 'mondo') { return; }
  const s = signoreAttuale();
  const x = knight.stato.x, z = knight.stato.z;
  for (const r of rocche) {
    if (!r.dentro || !r.luogo) continue;
    const k = `${r.tipo}:${r.luogo.id}`;
    if (!r.dentro(x, z)) { _ingressiNemici.delete(k); continue; }
    if (_ingressiNemici.has(k)) continue;
    _ingressiNemici.add(k);
    // Conoscenza politica: entrando si sa di chi è il borgo (e la città o l'ordine che ci sta).
    if (politicaAttiva()) {
      const qui = sappiDiQui(r.luogo.x, r.luogo.z, POLITICA.luogo);
      const fx = casate.fazioneDiLuogo(r.luogo.id);
      if (fx) Conoscenza.conosci(fx.id);
      if (qui.nuovo) annotaCronaca(frasePolitica(qui.casata));
    }
    // G4: un borgo assediato tiene chiuse le porte a tutti; la stima bassa chiama le guardie anche senza nemici.
    if (r.luogo.tipo === 'rocca') borgoCambiato(r.luogo);
    const as = casate.assedioDi?.(r.luogo.id);
    if (as) { respingiAssedio(r.luogo, as); return; }
    const cg = r.luogo.tipo === 'rocca' ? casate.perLuogo(r.luogo.id) : null;
    const gr = cg ? gradoDi(Knight.repDi(cg.id)) : null;
    if (gr?.guardie === 'arrestano') { riconosciutoAllaPorta(r.luogo, cg, [], gr.taglia ? 'taglia' : 'odio'); return; }
    if (gr?.guardie === 'cacciano') { respingi(r.luogo, cg, 'stima'); return; }
    if (gr?.guardie === 'salutano' || gr?.guardie === 'sorvegliano') messaggio(gr.guardie === 'salutano'
      ? `Le guardie della ${cg.nome} ti riconoscono e ti salutano.` : `Le guardie della ${cg.nome} ti tengono d'occhio mentre passi la porta.`);
    const committenti = committentiAperti();
    if (!s && !committenti.length) continue;
    const c = cg;
    if (!c) continue;
    const ri = rischioTerra(casate, c, s?.id ?? null, Knight.insegne !== false, Knight.repDi(c.id), committenti);
    if (!ri.nemica) continue;
    Guida.spiegaUnaVolta('terre.nemiche');
    if (ri.porteChiuse) { respingi(r.luogo, c, 'colori'); return; }
    if (Math.random() < ri.riconoscimento) { riconosciutoAllaPorta(r.luogo, c); return; }
  }
}
function respingi(l, c, perche) {
  respingiSenzaCarta(l);
  if (perche === 'riconosciuto') Knight.cambiaRep(c.id, -1, c.nome);
  annotaCronaca(perche === 'colori' ? `Le guardie della ${c.nome} non lasciano entrare chi porta i colori nemici.`
    : perche === 'stima' ? `Le guardie della ${c.nome} non ti vogliono nel borgo: ti rimandano indietro.`
    : `Riconosciuto dalle guardie della ${c.nome}: ti cacciano dalla porta.`);
  salvaOra();
  cartaCronista.mostra({
    segno: 'guardia',
    titolo: perche === 'colori' ? 'Le porte chiuse' : perche === 'stima' ? 'Non sei gradito' : 'Riconosciuto',
    testo: perche === 'colori'
      ? `Le guardie vedono i colori della ${signoreAttuale()?.nome ?? 'tua casata'} e incrociano le aste. «Non qui. Non con quelle insegne.» Ti accompagnano fuori dalla porta.`
      : perche === 'stima' ? `«Sappiamo chi sei.» Le aste si incrociano davanti a te: la ${c.nome} non vuole saperne di te, e le guardie te lo dicono senza giri di parole.`
      : 'Un soldato ti guarda due volte, poi chiama gli altri. «Lo conosco: serve i nemici della casata.» Ti trascinano fuori dalla porta, e ti va bene così.',
    nota: perche === 'colori' ? 'Senza insegne (diario, Zaino) si entra, a tuo rischio.' : null,
    opzioni: [ESCI],
  });
}

/**
 * Riconosciuto senza insegne alla porta di un borgo nemico (deciso dall'utente dopo il collaudo di G3): le guardie ti fermano e
 * scegli. Combattere: vinto, le guardie si ritirano e resti dentro (la casata ti stimerà meno: −2); perso, fuggito o
 * arreso, fuori dalla porta (−1). Fuggire: GUARDIE.fuga di riuscirci (con fatica), altrimenti ti prendono e si combatte.
 * Arrendersi: fuori, −1 e una multa.
 */
const GUARDIE = { fuga: 0.55, fatica: -10, multa: 5, repVinto: -2, repCacciato: -1 };
function riconosciutoAllaPorta(l, c, righe = [], perche = 'nemico') {
  const fuori = (testo) => {
    respingiSenzaCarta(l);
    Knight.cambiaRep(c.id, GUARDIE.repCacciato, c.nome);
    annotaCronaca(testo); salvaOra();
  };
  const combatti = async (prima = []) => {
    cartaCronista.chiudi();
    const r = await applicaConCombattimenti([{ type: 'combat', enemy: 'casata.soldato' }]);
    if (r.finita) return;
    const vinto = ultimoScontro?.esito === 'vittoria';
    if (vinto) {
      Knight.cambiaRep(c.id, GUARDIE.repVinto, c.nome);
      annotaCronaca(`Alla porta, le guardie della ${c.nome} ti riconoscono: combatti, e si ritirano.`); salvaOra();
    } else fuori(`Alla porta, le guardie della ${c.nome} ti riconoscono: perso lo scontro, ti gettano fuori.`);
    cartaCronista.mostra({ titolo: vinto ? 'Le guardie si ritirano' : 'Fuori dalla porta',
      testo: vinto ? 'Il soldato a terra, gli altri arretrano verso il corpo di guardia gridando aiuto. Per ora nessuno ti ferma: ma la casata se ne ricorderà.'
        : 'Ti trascinano fuori dalla porta e la richiudono. Dal camminamento qualcuno ride.',
      righe: [...prima, ...r.righe], opzioni: [ESCI] });
  };
  cartaCronista.mostra({
    titolo: 'Riconosciuto',
    testo: perche === 'taglia' ? `Un soldato ti guarda due volte, poi grida: «È lui! C'è una taglia sulla sua testa!» Le aste si abbassano verso di te.`
      : perche === 'odio' ? `«Fermo. La ${c.nome} ha dato ordine di prenderti.» Le aste si abbassano verso di te.`
      : `Un soldato ti guarda due volte, poi chiama gli altri. «Lo conosco: serve i nemici della ${c.nome}.» Le aste si abbassano verso di te.`,
    righe,
    opzioni: [
      { testo: 'Combattere le guardie', scegli: () => combatti() },
      { testo: 'Fuggire dalla porta', scegli: () => {
        Events.applyEffects([{ type: 'forza', delta: GUARDIE.fatica }], contestoEventi());
        if (Math.random() < GUARDIE.fuga) {
          respingiSenzaCarta(l);
          annotaCronaca(`Riconosciuto alla porta della ${c.nome}: fuggi prima che ti prendano.`); salvaOra();
          cartaCronista.mostra({ titolo: 'Fuga', testo: 'Ti butti fra i carri e corri fuori dalla porta. Le grida ti seguono fino al fossato, poi si perdono.', opzioni: [ESCI] });
        } else combatti(['Provi a scappare, ma ti sbarrano la strada.']);
      } },
      { testo: `Arrenderti (fuori dal borgo, multa ${GUARDIE.multa} oro)`, scegli: () => {
        const n = Math.min(Knight.oro, GUARDIE.multa);
        Knight.oro -= n;
        fuori(`Riconosciuto alla porta della ${c.nome}: ti arrendi, paghi ${n} oro e ti cacciano.`);
        cartaCronista.mostra({ titolo: 'Cacciato', testo: `Getti la spada a terra. Ti prendono ${n ? `${n} oro «per il disturbo»` : 'quel poco che hai'} e ti spingono fuori dalla porta.`, opzioni: [ESCI] });
      } },
    ],
  });
}
/** Fuori dalla porta del luogo `l`, dove si arriva dalla strada. */
function respingiSenzaCarta(l) {
  const p = partenzaDelSito(l);
  const lx = l.x + p.x - scenaAttuale.cx, lz = l.z + p.z - scenaAttuale.cz;
  posizionaCavaliere(lx - scostamento.x, lz - scostamento.z, p.direzione);
}

// ─── Livrea del cavaliere e stendardi (G3 passo 2, docs/GRAFICA_3D.md tranche B, docs/FACTIONS.md) ─────────────────
// Giurato: i colori e lo stemma della casata; di ventura: lo stemma scelto all'investitura (o il primo dei tre proposti,
// per le partite di prima e la Libera); nella Veglia nessuno. Onore ≥ 3 alto, ≤ −3 basso. `Knight.insegne === false`
// (passo 3: togliersi i colori) toglie stemma e colori.
const ONORE_LIVREA = { alto: 3, basso: -3 };
function stemmaDiVentura() {
  if (Knight.stemma) return Knight.stemma;
  const usati = new Set((casate?.casate ?? []).map((c) => c.blasone.chiave));
  return stemmiDiVentura(`${carta?.seme ?? 0}:${Knight.nome}`, usati)[0] ?? null;
}
function livreaCavaliere() {
  const blasone = Knight.via === 'giurata' ? casate?.perId.get(Knight.signore)?.blasone ?? null
    : Knight.via === 'ventura' ? stemmaDiVentura() : null;
  const onore = Knight.onore >= ONORE_LIVREA.alto ? 'alto' : Knight.onore <= ONORE_LIVREA.basso ? 'basso' : 'medio';
  return { blasone, onore, insegne: Knight.insegne !== false, giurata: Knight.via === 'giurata' };
}
let _firmaLivrea = null;
/** Ridipinge cavaliere e gualdrappa se la livrea è cambiata (o sempre, con `forza`: modelli appena creati). */
function aggiornaLivrea(forza = false) {
  if (!knight) return;
  const l = livreaCavaliere();
  const firma = `${l.blasone?.chiave ?? '-'}|${l.onore}|${l.insegne}|${l.giurata}|${!!cavallo}`;
  if (!forza && firma === _firmaLivrea) return;
  _firmaLivrea = firma;
  knight.livrea(l);
  const colori = l.insegne && l.onore !== 'basso' && l.blasone;
  cavallo?.gualdrappa(colori ? SMALTI[l.blasone.campo] : null);
}

/**
 * M7, passo 3: le rocche dei luoghi il cui piano tocca il blocco (o gli sta a meno di 150 m), costruite in
 * coordinate del blocco. Il terreno sotto viene dal blocco e, fuori, dalla stessa quota del mondo (quotaFinale):
 * una rocca tagliata dal bordo del blocco si costruisce intera.
 */
function* costruisciRocche(cx, cz, ter) {
  const half = ter.size / 2, out = [];
  const suoloMondo = {
    getHeight: (x, z) => (Math.abs(x) <= half && Math.abs(z) <= half ? ter.getHeight(x, z) : quotaFinale(carta, x + cx, z + cz)),
  };
  for (const l of carta?.luoghi ?? []) {
    if (!l.piani) continue;
    if (l.tipo === 'monastero') continue;        // M8, passo 3: qui si costruisce il monastero (costruisciVillaggi)
    const x = l.x - cx, z = l.z - cz, m = (l.raggioPiani ?? 300) + 50;
    if (Math.abs(x) > half + m || Math.abs(z) > half + m) continue;
    // Carte di prima delle forme irregolari (senza poligoni): niente rocca (la cache si rigenera con la versione).
    if (!l.piani[0].poligono) continue;
    const clima = climaDi(l.x, l.z);
    const ambiente = AMBIENTE_FORZATO ?? ambienteDelLuogo(carta, l.x, l.z, l.piani[0].q);   // piede delle mura
    const rocca = yield* createRoccaAPezzi(suoloMondo, l, x, z, clima, ambiente);         // cinta poligonale, porta verso il borgo (M7)
    out.push(rocca);
    // M7, passo 4: il borgo murato in pendio, addossato alla rocca.
    const borgo = l.piani.length > 1 ? yield* createBorgoAPezzi(suoloMondo, l, x, z, rocca, clima, ambiente) : null;
    if (borgo) out.push(borgo);
    // G3 passo 2: stendardi della casata sul mastio e sulle porte.
    const casata = casate?.perLuogo(l.id);
    // G3 passo 4: le città con lo stemma del comune.
    const insegna = l.tipo === 'rocca' ? casata?.blasone : l.tipo === 'citta' ? casate?.fazioneDiLuogo(l.id)?.blasone : null;
    if (insegna) {
      // Un solo gruppo istanziato per rocca, borgo e strada d'arrivo (creaStendardi): quanti più vessilli, stesse chiamate.
      const strada = borgo ? vessilliStrada(carta, l, cx, cz, suoloMondo.getHeight) : [];
      rocca.object.add(creaStendardi([...rocca.stendardi, ...(borgo?.stendardi ?? []), ...strada], insegna));
    }
  }
  return out;
}

/**
 * M8, passi 2 e 3: villaggi, ovili ed eremi (carta.siti) e monasteri (carta.luoghi) il cui ingombro tocca il blocco o
 * gli sta a meno di 50 m, costruiti interi in coordinate del blocco (fuori dal blocco il terreno viene da quotaFinale,
 * come per le rocche).
 * I siti (villaggi, rovine, mulini…) fuori dal blocco poggiano invece sulla superficie disegnata dell'orizzonte
 * (`quotaOrizzonte`, coordinate del blocco): segnalato dall'utente, una rovina a cavallo del bordo restava sospesa, perché
 * l'anello vicino (un vertice ogni 62,5 m) sulle creste sta fino a ~17 m sotto il rilievo vero (misura in Node, reale).
 */
/** Poderi della Carta (Float32Array [x, z, verso, quota]) entro `r` m (per lato) dal centro del blocco, come siti finti. */
function poderiVicini(carta, cx, cz, r) {
  const P = carta?.poderi, out = [];
  if (!P) return out;
  for (let k = 0; k < P.length; k += 4) {
    if (Math.abs(P[k] - cx) > r || Math.abs(P[k + 1] - cz) > r) continue;
    out.push({ tipo: 'casale', podere: true, x: P[k], z: P[k + 1], verso: P[k + 2], quota: P[k + 3] });
  }
  return out;
}

function* costruisciVillaggi(cx, cz, ter, quotaOrizzonte = null) {
  const half = ter.size / 2, out = [];
  const dentro = (x, z) => Math.abs(x) <= half && Math.abs(z) <= half;
  const suoloMondo = {
    getHeight: (x, z) => (dentro(x, z) ? ter.getHeight(x, z) : quotaFinale(carta, x + cx, z + cz)),
  };
  const suoloSiti = !quotaOrizzonte ? suoloMondo : {
    getHeight: (x, z) => {
      if (dentro(x, z)) return ter.getHeight(x, z);
      const h = quotaOrizzonte(x, z);
      return Number.isFinite(h) ? h : quotaFinale(carta, x + cx, z + cz);
    },
  };
  // Capanne dei pastori, casali, fienili, cappelle, fonti, osterie del blocco: un oggetto solo (createSosteAPezzi).
  const soste = [];
  for (const s of carta?.siti ?? []) {
    if (s.tipo === 'capanna' || TIPI_SOSTA.has(s.tipo)) {
      if (Math.abs(s.x - cx) <= half + raggioSito(s) + 50 && Math.abs(s.z - cz) <= half + raggioSito(s) + 50) soste.push(s);
      continue;
    }
    const eremo = s.tipo === 'eremo', rovina = s.tipo === 'rovina' || s.tipo === 'abbandonato';
    const mistero = s.tipo === 'grotta' || s.tipo === 'fantastico', mulino = s.tipo === 'mulino', naturale = s.tipo === 'naturale';
    if (s.tipo !== 'villaggio' && s.tipo !== 'ovile' && !eremo && !rovina && !mistero && !mulino && !naturale) continue;
    const x = s.x - cx, z = s.z - cz, m = raggioSito(s) + 50;
    if (Math.abs(x) > half + m || Math.abs(z) > half + m) continue;
    if (naturale) out.push(yield* createNaturaleAPezzi(suoloSiti, s, x, z, carta));     // posti naturali singolari (naturali3d.js)
    else if (mistero) out.push(yield* createMisteroAPezzi(suoloSiti, s, x, z, carta));   // M8, passo 5
    else if (rovina) out.push(yield* createRovinaAPezzi(suoloSiti, s, x, z, carta));     // M8, passo 4
    else if (mulino) out.push(yield* createMulinoAPezzi(suoloSiti, s, x, z, carta));     // M8: mulino ad acqua
    else out.push(eremo ? yield* createEremoAPezzi(suoloSiti, s, x, z, carta)
      : yield* createVillaggioAPezzi(suoloSiti, s, x, z, carta, cx, cz));
  }
  if (soste.length) out.push(yield* createSosteAPezzi(suoloSiti, soste, cx, cz, carta));
  // Poderi (siti.js, aggiungiPoderi): case sparse salvate con il mondo. Da lontano una casa semplice in istanze, da vicino
  // il casale completo (campagna3d.js, createPoderiAPezzi; aggiornaVicino a ogni fotogramma). Non sono siti: niente porta.
  const poderi = poderiVicini(carta, cx, cz, half + raggioSito({ tipo: 'casale' }) + 50);
  if (poderi.length) out.push(yield* createPoderiAPezzi(suoloSiti, poderi, cx, cz, carta));
  // Dettagli della campagna fra un luogo e l'altro (campagna3d.js): pagliai, croci, carbonaie, fornaci, recinti.
  if (carta?.strade) out.push(yield* createDettagliAPezzi(suoloSiti, carta, cx, cz, half));
  // Luoghi di passo (passi3d.js): segno dei valichi, posti di guardia, ospizi, accampamenti; un oggetto solo per blocco.
  const passi = [...luoghiDiPasso(carta), ...accampamentiAssedio()].filter((l) => Math.abs(l.x - cx) <= half + raggioPasso(l) + 50 && Math.abs(l.z - cz) <= half + raggioPasso(l) + 50);
  if (passi.length) out.push(yield* createPassiAPezzi(suoloMondo, passi, cx, cz, carta));
  // M8, passo 3: i monasteri sono rocche che hanno cambiato tipo, quindi hanno già il terrapieno e il poligono del
  // piano; `costruisciRocche` li salta e li costruiamo qui, con la stessa regola di inclusione delle rocche.
  for (const l of carta?.luoghi ?? []) {
    if (l.tipo !== 'monastero' || !l.piani?.[0]?.poligono) continue;
    const x = l.x - cx, z = l.z - cz, m = (l.raggioPiani ?? 300) + 50;
    if (Math.abs(x) > half + m || Math.abs(z) > half + m) continue;
    const mon = yield* createMonasteroAPezzi(suoloMondo, l, x, z, carta);
    const ordine = casate?.fazioneDiLuogo(l.id);                          // G3: lo stendardo dell'ordine alla porta
    if (ordine?.blasone && mon.stendardi) mon.object.add(creaStendardi(mon.stendardi, ordine.blasone));
    out.push(mon);
  }
  // Approdi (pontile e barca, js/3d/approdi3d.js): stessa interfaccia dei villaggi; l'impalcato è suolo (applicaMondo).
  for (const ap of approdiDelBlocco(carta, cx, cz, half)) { out.push(creaApprodo(suoloMondo, ap, cx, cz, carta)); yield; }
  return out;
}

/** Toglie dalla scena gli oggetti della Scena attuale; se `subito` li libera ora, altrimenti a pezzi (M7, passo 9). */
function togliScenaAttuale(subito = true) {
  for (const o of [terrain?.mesh, acqua, castle?.object, orizzonte?.oggetto, acqueScena, vegetazione?.oggetto,
    ...rocche.map((r) => r.object), ...villaggi.map((r) => r.object), gruppoPonti, campagna?.object, abitanti?.object, cartelli?.oggetto]) {
    if (!o) continue;
    scene.remove(o);
    if (subito) libera(o); else daLiberare.push(o);
  }
  rocche = [];
  villaggi = [];
  campagna = null;
  cartelli = null; cartelloVicino = null;
  abitanti = null;
  ponti = []; gruppoPonti = null;
  vegetazione = null;
  castle = null;
  acqua = null;
  orizzonte = null;
  acqueScena = null;
  livelliAcqua = null;
  emissivi = [];
  ostacoli.length = 0;
  occlusori.length = 0;
}
const daLiberare = [];                    // oggetti del blocco vecchio da liberare uno per fotogramma (passo 9)

/**
 * Scena del mondo centrata in (desc.cx, desc.cz), preparata a pezzi senza toccare quella attuale (M7, passo 9): un
 * generatore che fa yield tra un lavoro e l'altro e restituisce gli oggetti pronti per applicaMondo.
 */
function* preparaMondo(desc) {
  const cx = centroBlocco(desc.cx), cz = centroBlocco(desc.cz);
  // Modalità reale: prima le tessere del dettaglio attorno al blocco (caricaScena le ha già aspettate).
  const tessere = attesaTessere(carta, cx, cz, raggioTessere(carta));
  if (tessere) yield tessere;
  const { meta, heights, acqua: dati } = yield* generaScenaAPezzi(carta, cx, cz);
  const ter = yield* createTerrainAPezzi(meta, heights, false, coloreMondo(carta, Calendar.stagione));
  yield 'terreno';
  const acque = creaAcqueScena(dati, meta, COLORE_ACQUA, meta.centroMondo, coloreStrada(carta, Calendar.stagione));
  yield 'acque';
  // Orizzonte prima dei siti: quelli a cavallo del bordo poggiano sulla sua superficie disegnata (costruisciVillaggi).
  const oriz = yield* creaOrizzonteAPezzi(carta, cx, cz, ter, COLORE_ACQUA, Calendar.stagione);
  yield 'orizzonte';
  const roc = yield* costruisciRocche(cx, cz, ter);
  yield 'rocche';
  const vil = yield* costruisciVillaggi(cx, cz, ter, oriz.quota);
  yield 'villaggi';
  // La strada della rete finisce al limite dei paesi e riprende all'uscita (acqua.js), prima del suolo delle carreggiate.
  const paesi = vil.filter((v) => v.coperto);
  if (paesi.length) {
    ritagliaStradeNeiPaesi(acque, (x, z) => {
      let c = 0;
      for (const v of paesi) { c = Math.max(c, v.coperto(x, z)); if (c >= 1) break; }
      return c;
    }, (x, z) => ter.getHeight(x, z));
  }
  // Suolo delle carreggiate: serve ai ponti (testate alla quota della strada, non del terreno: niente gradino) e poi
  // al suolo composto della Scena.
  const strade = suoloStrade(acque, (x, z) => ter.getHeight(x, z));   // con la rampa dal prato sul bordo (#181)
  const pp = creaPonti(dati.attraversamenti, dati.altezza, strade.quotaSuolo);
  yield 'acque e ponti';
  const posVeg = yield* posizionaVegetazioneAPezzi({
    heights, fine: meta.fine, cols: meta.cols, cell: meta.cellSize, cx, cz, acqua: dati,
    copertura: coperturaMondo(carta, Calendar.stagione), seme: carta.seme, carta,
    piani: [...(carta.luoghi || []).flatMap((l) => l.piani || []),
      ...(carta.siti || []).filter((s) => s.tipo === 'villaggio' || s.tipo === 'ovile' || s.tipo === 'eremo').map((s) => pianoDelSito(s)),
      ...(carta.siti || []).filter((s) => s.tipo === 'mulino').map((s) => pianoDelSito(s, 0.5)),
      ...(carta.siti || []).filter((s) => s.tipo === 'capanna').map((s) => pianoDelSito(s, 0.9)),
      ...poderiVicini(carta, cx, cz, ter.size / 2 + 60).map((s) => pianoDelSito(s, 0.9)),
      // Rovine e abbandonati: cerchio più stretto, gli alberi stanno fuori dai muri ma il bosco se li riprende.
      ...(carta.siti || []).filter((s) => s.tipo === 'rovina' || s.tipo === 'abbandonato').map((s) => pianoDelSito(s, 0.45)),
      // Grotte e luoghi del fantastico: cerchio ancora più stretto, stanno dentro il paesaggio che li circonda.
      ...(carta.siti || []).filter((s) => s.tipo === 'grotta' || s.tipo === 'fantastico').map((s) => pianoDelSito(s, 0.4)),
      // Posti naturali singolari: nessun piano (la spianata dei terrapieni apriva radure di 30–48 m); il loro ingombro
      // lo toglie dopo liberaVegetazione con i `liberi` della forma (naturali3d.js, INGOMBRO_NATURALI).
      ...[...luoghiDiPasso(carta), ...accampamentiAssedio()].map((l) => pianoDelPasso(l))], mare: true,
  }, MS_PEZZO);
  // Alberi dentro le mura di borghi e rocche e nei villaggi (vegetazione.js, ALBERI_MURA): latifoglie in più, stesse mesh.
  // Un luogo alla volta (un villaggio grande costa ~25 ms): fra l'uno e l'altro si cede il fotogramma.
  {
    const vietati = roc.flatMap((o) => passaggiVietati(o)), alberi = [];
    for (const o of [...roc, ...vil]) {
      const f = fonteAlberi(o, ter);
      if (!f) continue;
      alberi.push(...alberiDentroMura([f], carta.seme, vietati));
      yield;
    }
    aggiungiAlberi(posVeg, alberi);
  }
  liberaVegetazione(posVeg, vil.flatMap((v) => v.liberi ?? []));     // niente alberi addosso ai dettagli (campagna3d.js)
  const legna = contaLegna(posVeg, meta.cellSize * (meta.cols - 1) / 2);   // per il fuoco del campo
  yield 'posizione vegetazione';
  const veg = yield* creaVegetazioneAPezzi(posVeg, ter, renderer, MS_PEZZO);   // il terreno nuovo, mai quello in scena
  yield 'vegetazione';
  // Case di campagna (passo 5) sui siti della vegetazione (aia e orto già liberi attorno).
  let camp = null;
  if (posVeg.case?.length) {
    const half = ter.size / 2;
    const suoloC = { getHeight: (x, z) => {
      if (Math.abs(x) <= half && Math.abs(z) <= half) return ter.getHeight(x, z);
      const h = oriz.quota(x, z);                         // a cavallo del bordo: sulla superficie disegnata (come i siti)
      return Number.isFinite(h) ? h : quotaFinale(carta, x + cx, z + cz);
    } };
    camp = creaCaseCampagna(suoloC, posVeg.case, cx, cz, carta.seme, climaDi(cx, cz));
    yield 'case';
  }
  // Cartelli di legno ai crocevia e all'arrivo nei luoghi (cartelli3d.js): due mesh per blocco.
  const cart = creaCartelli(carta, cx, cz, ter.size / 2, (x, z) => ter.getHeight(x, z));
  yield 'cartelli';
  // Colore del blocco in una texture (docs/PRESTAZIONI.md, passo 3): dopo la vegetazione, che aggiunge al terreno
  // l'attributo aSuolo (lettiera sotto il bosco, fango vicino all'acqua) letto dalla cottura.
  const msCot = cuociSuolo(renderer, ter);
  // I materiali nuovi nascono con il rilievo; il terreno qui non è ancora nella scena, si cerca in lui.
  if (qualita.chiave === 'basso') applicaRilievo(false, ter.mesh);
  yield 'cottura';
  // Orizzonte: terreno lontano fino a ~110 km. Le pareti laterali del blocco si vedrebbero dall'esterno.
  const msCotOriz = yield* cuociOrizzonteAPezzi(renderer, oriz, ter);   // colore degli anelli in texture (prestazioni)
  // Bosco lontano: sagome degli alberi negli anelli fino a ~4 km (niente stacco al bordo del blocco).
  yield 'orizzonte: luoghi';
  yield* veg.aggiungiLontanoAPezzi(carta, cx, cz, oriz.quota, Calendar.stagione, MS_PEZZO);
  yield 'bosco lontano';
  // Prima ombra del sole sulla vegetazione: senza, il primo aggiorna() dopo lo scambio la calcola tutta.
  yield* veg.preparaOmbre(cieloScena.direzioneSole, MS_PEZZO);
  yield 'ombre';
  // Erba vicina e livelli degli alberi dove arriva il cavaliere (desc: il suo punto nel mondo), a pezzi: il primo
  // aggiorna() dopo lo scambio non li rifà tutti in un fotogramma (scatti di «vegetazione: aggiorna», 18/12/2026).
  yield* veg.prepara(desc.cx - cx, desc.cz - cz, MS_PEZZO);
  yield 'vegetazione vicina';
  // Shader e texture pronti prima dello scambio (note di M1): niente compilazioni né caricamenti nel suo fotogramma.
  yield* preparaScheda([ter.mesh, acque, pp.gruppo, ...roc.map((r) => r.object), ...vil.map((r) => r.object), veg.oggetto, camp?.object,
    cart.oggetto, oriz.oggetto, oriz.acqua]);
  return { desc: { ...desc, cx, cz }, scostamento: { x: desc.cx - cx, z: desc.cz - cz }, meta, dati, ter, acque, strade, pp, roc, vil,
    veg, camp, cart, msCot, msCotOriz, oriz, legna };
}

/**
 * Compila in parallelo i materiali degli oggetti non ancora in scena, con le luci della scena (compileAsync: fa yield
 * della promessa e avanzaBlocco aspetta senza fermare i fotogrammi), poi carica sulla scheda le loro texture, una per pezzo.
 * Le geometrie salgono al primo disegno.
 */
function* preparaScheda(oggetti) {
  const texture = new Set();
  const raccogli = (v) => { if (v?.isTexture) texture.add(v); };
  fissaLuci();
  for (const o of oggetti) {
    if (!o) continue;
    const riaccendi = nascondiLuciDi(o);   // le luci delle torri-porta dell'oggetto: le conta fissaLuci dopo lo scambio
    const pronto = renderer.compileAsync(o, camera, scene);
    riaccendi();
    yield pronto;
    o.traverse((m) => {
      for (const mat of [m.material].flat()) {
        if (!mat) continue;
        for (const v of Object.values(mat)) raccogli(v);
        for (const u of Object.values(mat.uniforms || {})) raccogli(u?.value);
      }
    });
  }
  for (const t of texture) {
    renderer.initTexture(t);
    yield 'texture';
  }
}

/** Mette in scena una Scena del mondo preparata da preparaMondo (la scena attuale è già stata tolta). */
function applicaMondo(p, scambio = false) {
  scostamento = p.scostamento;
  terrain = p.ter;
  acqueScena = p.acque;
  if (acqueScena) scene.add(acqueScena);
  ({ gruppo: gruppoPonti, ponti } = p.pp);
  scene.add(gruppoPonti);
  ostacoli.push(...ponti);
  occlusori.push(...ponti.flatMap((q) => q.solidi));
  const { meta, dati } = p;
  livelliAcqua = { fiume: dati.fiume, lago: dati.lago, palude: dati.palude, cols: meta.cols, cell: meta.cellSize, half: meta.sizeMeters / 2 };
  rocche = p.roc;
  for (const r of rocche) {
    scene.add(r.object);
    raccogliEmissivi(r.object);
    ostacoli.push(r);
    occlusori.push(...r.solidi);
  }
  villaggi = p.vil ?? [];
  for (const r of villaggi) {
    scene.add(r.object);
    raccogliEmissivi(r.object);
    ostacoli.push(r);
    occlusori.push(...r.solidi);
  }
  vegetazione = p.veg;
  legnaBlocco = p.legna;
  cartelli = p.cart;
  if (cartelli) scene.add(cartelli.oggetto);
  campagna = p.camp;
  if (campagna) {
    scene.add(campagna.object);
    raccogliEmissivi(campagna.object);
    ostacoli.push(campagna);
    occlusori.push(...campagna.solidi);
  }
  msCottura = p.msCot;
  msCotturaOrizzonte = p.msCotOriz;
  vegetazione.oggetto.visible = vegetazioneVisibile;
  scene.add(vegetazione.oggetto);
  ostacoli.push(vegetazione);              // tronchi, massi, affioramenti e sassi grandi
  scene.add(terrain.mesh);
  suoloDopoGliOpachi(terrain.mesh);
  orizzonte = p.oriz;
  scene.add(orizzonte.oggetto);
  const pareti = terrain.mesh.getObjectByName('terreno-bordo');
  if (pareti) pareti.visible = false;
  acqua = orizzonte.acqua;
  if (acqua) scene.add(acqua);
  // Le strade per ultime: sotto un ponte la carreggiata nell'alveo non deve vincere sull'impalcato.
  // Le rocce basse (fino a 40 cm) fanno suolo: ci si sale sopra come su un gradino (knight3d.js).
  _suolo = componiSuolo(terrain, [...rocche, ...ponti, ...villaggi.filter((v) => v.tipo === 'approdo' || v.tipo === 'naturale' || v.tipo === 'monastero'),
    p.strade ?? suoloStrade(acqueScena, (x, z) => terrain.getHeight(x, z))],
    vegetazione?.quotaOstacoli ? [vegetazione] : []);
  // Persone ai loro posti e per le strade (passo 7), sul suolo composto. Al cambio di blocco (scambiaBlocco) si rifanno
  // con rocche e borghi, già nelle coordinate del blocco nuovo: non serve spostarle (abitanti.sposta resta per altri usi).
  // Con rocche e borghi anche i luoghi che portano le loro persone (passi3d.js: guardie dei valichi, accampamenti).
  const conPersone = [...rocche, ...villaggi.filter((v) => v.persone?.length || v.gente || v.edifici?.some((e) => e.tipo === 'ospizio'))];
  if (conPersone.length) {
    // I modelli stanno in persone3d.js: tutte le persone del blocco in una sola InstancedMesh, agganciata dentro
    // `abitanti.object` così il profilatore la conta tra i «personaggi» e `libera()` la pulisce col resto.
    const persone = PERSONE_CAPSULE ? null : creaPersone();
    abitanti = creaAbitanti({ rocche: conPersone, quota: (x, z) => suolo.getHeight(x, z), seme: carta.seme,
      creaPersona: persone?.creaPersona });
    const comune = persone?.finisci();
    if (comune) abitanti.object.add(comune);
    scene.add(abitanti.object);
    ostacoli.push(abitanti);
  }
  // Veicoli sulle strade (carri3d.js): si crea una volta per Carta; la posizione dei veicoli è sulla rete del mondo,
  // quindi al cambio di blocco non c'è niente da spostare, solo il suolo nuovo. Fuori dal blocco: quota della strada.
  if (!carri || carri.carta !== carta) {
    if (carri) { scene.remove(carri.object); libera(carri.object); }
    carri = creaCarri(carta);
    carri.fazioni(() => casate, giornoDiGioco);   // cavalieri sulle strade: casate di oggi e giorno (mercati)
    scene.add(carri.object);
  }
  carri.object.visible = true;
  const paesiCarri = villaggi.filter((v) => v.coperto);
  carri.blocco({
    altezza: (x, z) => {
      const m = terrain.meta.centroMondo, lx = x - m.x, lz = z - m.z;
      return suolo.contains(lx, lz) ? suolo.getHeight(lx, lz) : NaN;
    },
    coperto: paesiCarri.length ? (x, z) => {
      let c = 0;
      for (const v of paesiCarri) { c = Math.max(c, v.coperto(x, z)); if (c >= 1) break; }
      return c;
    } : null,
    iniziale: !scambio,                    // al caricamento la Scena non si vede ancora: possono nascere anche vicino
  });
  ostacoli.push(carri);
  // Prova dei cavalieri sulle strade: &cavalieri=pattuglia|messo|errante|nemici|signore fa nascere un gruppo di quel
  // genere sulla strada più vicina al cavaliere (con &centro=x,z), coi colori di chi tiene le terre.
  if (PARAMETRI.has('cavalieri') && !carri.cavalieri().length) carri.provaCavalieri(PARAMETRI.get('cavalieri'));
  // Prova dei viandanti importanti (carri.importante): &importanti li rende tutti importanti (ogni 3 s, chi nasce dopo);
  // nei borghi e nei villaggi anche chi sta a una porta e un passante (come kd.provaImportanti(true)).
  if (PARAMETRI.has('importanti') && !window._provaImportanti) {
    _importanti.prova = true; _importanti.t = -Infinity;
    window._provaImportanti = setInterval(() => {
      for (const w of carri?.viandanti ?? []) if (!w.importante) carri.importante('v' + w.persona.object.id, true);
    }, 3000);
  }
  // Prova del messaggero (carri.messaggero): &messaggero[=cavallo] ne manda uno al cavaliere 2 s dopo il caricamento.
  if (PARAMETRI.has('messaggero') && !window._provaMessaggero) {
    window._provaMessaggero = setTimeout(() => {
      window._provaMessaggero = carri.messaggero({ x: knight.stato.x, z: knight.stato.z,
        aCavallo: PARAMETRI.get('messaggero') === 'cavallo', nome: 'Un messaggero', veste: '#7a1c1c' }) ?? 'nessuna strada';
      console.log('Messaggero:', window._provaMessaggero);
    }, 2000);
  }
  // Prova dei gesti (persone3d.js, persona.gesto): &cenni[=capo] fa salutare ogni 3 s abitanti e viandanti in vista.
  if (PARAMETRI.has('cenni') && !window._provaCenni) {
    const tipo = PARAMETRI.get('cenni') || 'cenno';
    window._provaCenni = setInterval(() => {
      for (const p of abitanti?.persone ?? []) p.modello.gesto?.(tipo);
      for (const w of carri?.viandanti ?? []) w.persona.gesto(tipo);
    }, 3000);
  }
  // Prova del corteo di un incarico fuori dalla Storia: &corteo=A,B[,tipo] (id di carta.luoghi) fa partire un corteo da
  // A a B con la livrea della casata di A; nasce sul percorso nel punto più vicino al cavaliere (con &centro=x,z).
  if (PARAMETRI.has('corteo') && !carri.cortei.length) {
    const [da, a, tipo] = PARAMETRI.get('corteo').split(',');
    const r = carri.parti({ id: 'prova', da: Number(da), a: Number(a), tipo: tipo || 'carrozza',
      blasone: casateBase?.perLuogo?.(Number(da))?.blasone ?? null });
    console.info(r ? `corteo di prova da ${da} a ${a}` : `corteo di prova: nessuna strada da carro da ${da} a ${a}`);
  }
  scenaAttuale = p.desc;
  statPendenze = misuraPendenze(terrain);
  cieloScena.invalida();                   // ricalcola le luci
  precompilaScena();                       // persone e veicoli nuovi, e luci delle torri-porta nei loro posti
}

/**
 * Prestazioni (docs/PRESTAZIONI.md, «Ordine di disegno del suolo»): three.js ordina gli opachi per id del materiale e il
 * suolo, creato per primo, si disegnava prima di tutto: ogni suo pixel eseguiva lo shader intero anche dove poi lo
 * coprivano case, alberi, erba e sagome. Disegnato dopo gli altri opachi (e prima degli anelli dell'orizzonte, 1), i
 * pixel già coperti li scarta il test di profondità. Strade, piedi delle case e suoli dei villaggi stanno sopra con
 * polygonOffset: l'ordine non li cambia.
 */
function suoloDopoGliOpachi(radice) {
  radice.traverse((o) => { if (o.isMesh) o.renderOrder = 0.5; });
}

/**
 * Carica una Scena al posto di quella attuale.
 * @param {{tipo:'tavullia'} | {tipo:'mondo', cx:number, cz:number}} desc
 */
async function caricaScena(desc) {
  chiudiCronista();
  preparazione = null;                    // un cambio di blocco in corso non vale più
  togliScenaAttuale(true);
  scostamento = { x: 0, z: 0 };
  if (desc.tipo === 'mondo') {
    await attesaTessere(carta, centroBlocco(desc.cx), centroBlocco(desc.cz), raggioTessere(carta));
    applicaMondo(completa(preparaMondo(desc)));
    return;
  }
  if (desc.tipo === 'tavullia') {
    if (carri) carri.object.visible = false;
    terrain = await loadTerrain('tavullia');
    if (terrain.isFallback) avvisoHud('Dati del terreno reale non trovati: terreno procedurale di prova.');
    castle = createCastle(terrain);
    scene.add(castle.object);
    raccogliEmissivi(castle.object);
    ostacoli.push(castle);
    occlusori.push(...castle.solidi);
  }
  if (desc.tipo === 'tavullia') {
    // Profilo fisso di collina temperata; niente vegetazione sul colle del castello e sulla rampa.
    const m = terrain.meta, C = castle.cfg;
    const pos = posizionaVegetazione({
      heights: terrain.heights, cols: m.cols, cell: m.cellSize, cx: 0, cz: 0, acqua: null,
      copertura: coperturaTavullia(), seme: 7,
      piani: [{ cx: C.x, cz: C.z, ux: 1, uz: 0, a: C.lato / 2 + 9, b: C.lato / 2 + 9, r: 4, s: 10 }],
      mare: terrain.minElev < 0,
    });
    vegetazione = creaVegetazione(pos, terrain, renderer);
    legnaBlocco = contaLegna(pos, m.cellSize * (m.cols - 1) / 2);
  }
  vegetazione.oggetto.visible = vegetazioneVisibile;
  scene.add(vegetazione.oggetto);
  ostacoli.push(vegetazione);              // tronchi, massi, affioramenti e sassi grandi
  scene.add(terrain.mesh);
  suoloDopoGliOpachi(terrain.mesh);

  if (terrain.minElev < 0) {
    acqua = new THREE.Mesh(
      new THREE.PlaneGeometry(terrain.size, terrain.size).rotateX(-Math.PI / 2),
      materialeAcqua(COLORE_ACQUA));
    acqua.name = 'acqua';
    scene.add(acqua);
  }
  _suolo = componiSuolo(terrain, castle ? [castle] : [...rocche, ...ponti], vegetazione?.quotaOstacoli ? [vegetazione] : []);
  scenaAttuale = desc;
  statPendenze = misuraPendenze(terrain);
  cieloScena.invalida();                   // ricalcola le luci (anche quelle proprie del castello)
  precompilaScena();
}

/**
 * Ripresa (milestone Cavallo, passo 4): il cavallo a piedi torna dove era rispetto al cavaliere (accanto, o rimasto
 * indietro), se il punto è nel blocco e libero; altrimenti resta accanto (posizionaCavaliere). In sella non serve.
 */
function ripristinaCavallo(sc) {
  const c = sc?.cavallo;
  if (!cavallo || Knight.inSella || !c || !Number.isFinite(c.dx) || !Number.isFinite(c.dz)) return;
  if (Math.hypot(c.dx, c.dz) > 400) return;
  cavallo.posizionaSeLibero(knight.stato.x + c.dx, knight.stato.z + c.dz, c.direzione);
}

// Posa sicura (difetto segnalato dall'utente: cavallo nato dentro il parapetto di una rampa). Ogni spostamento del
// cavaliere passa da posizionaCavaliere: lì il punto chiesto si corregge con posaSicura, a spirale (0,5 m fino a 10 m,
// poi 1 m fino a POSA.raggio), con le stesse collisioni del movimento: acqua profonda, pareti, ostacoli più alti di un
// gradino. Il cavallo: in sella con la sua impronta (≈2,6 × 0,9 m, otto orientamenti); a piedi accanto e raggiungibile
// (cavallo3d.posizionaAccanto). Dopo la posa un controllo: se resta incastrato, ricerca da capo e conta in kd.pose.
const POSA = { raggio: 40, pendenza: 35, raggioCavaliere: 0.5, gradino: 0.4 };
const pose = { quante: 0, spostate: 0, incastrate: 0, cavalloSenzaPosto: 0 };
/** Il cavaliere può stare in (x, z) (coordinate del suolo)? */
function liberoPerCavaliere(x, z) {
  if (Math.max(Math.abs(x), Math.abs(z)) > suolo.half - 5) return false;
  if (suolo.percorribile && !suolo.percorribile(x, z)) return false;
  if ((suolo.getSlopeNaturale ?? suolo.getSlope)(x, z) > POSA.pendenza) return false;
  const y = suolo.getHeight(x, z);
  for (const o of ostacoli) {
    if (o === cavallo) continue;
    const q = o.spingiFuori(x, z, POSA.raggioCavaliere, y, POSA.gradino);
    if (q && Math.hypot(q.x - x, q.z - z) > 1e-3) return false;
  }
  return true;
}
/** Il primo punto (x, z) dove `ok`, a spirale attorno al punto chiesto; null se non c'è entro POSA.raggio. */
function cercaASpirale(x, z, ok) {
  if (ok(x, z)) return { x, z };
  for (let r = 0.5; r <= POSA.raggio; r += r < 10 ? 0.5 : 1) {
    const n = Math.max(8, Math.ceil(2 * Math.PI * r / (r < 10 ? 0.5 : 1)));
    for (let i = 0; i < n; i++) {
      const t = i / n * 2 * Math.PI, px = x + Math.sin(t) * r, pz = z + Math.cos(t) * r;
      if (ok(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}
/** Dove posare il cavaliere (in sella: anche il cavallo, orientato) vicino a (x, z) del suolo. */
function posaSicura(x, z, direzione, inSella) {
  let dir = direzione;
  const ok = !inSella ? liberoPerCavaliere : (a, b) => {
    if (!liberoPerCavaliere(a, b)) return false;
    for (const i of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const d = direzione + i * Math.PI / 4;
      if (cavallo.postoLibero(a, b, d)) { dir = d; return true; }
    }
    return false;
  };
  const p = cercaASpirale(x, z, ok) ?? (inSella ? cercaASpirale(x, z, liberoPerCavaliere) : null);
  return p ? { ...p, direzione: dir } : { x, z, direzione };
}

// Attraversare un corso d'acqua (difetto segnalato dall'utente, 07/12/2026: accettato il passaggio più a monte, il tempo
// passava ma il cavaliere restava sulla stessa riva). L'effetto { type: 'attraversa' } di eventi e tappe (js/events.js)
// porta il cavaliere sulla sponda opposta del fiume più vicino, di fronte a dove era: raggi in `direzioni` direzioni fino
// a `cerca` m; su ognuno il primo tratto bagnato (fiume o palude, non mare né lago, largo al più `largoMax` m) e il primo
// punto asciutto e libero oltre la riva (da `oltre` m, per `riva` m). Vince il raggio con l'acqua più vicina, a parità
// quello più stretto e più nella direzione del cavaliere. Senza acqua vicina (o sulla Carta) non fa nulla.
const ATTRAVERSA = { cerca: 80, largoMax: 120, direzioni: 32, oltre: 3, riva: 15, versoDove: 30 };
/** Nel punto (coordinate del suolo): 0 asciutto, 1 fiume o palude, 2 mare o lago (da non attraversare). */
function acquaDaGuadare(x, z) {
  const h = _suolo.getHeight(x, z);
  if (acqua && h < 0) return 2;
  const L = livelliAcqua;
  if (!L) return 0;
  const c = Math.round((x + L.half) / L.cell), r = Math.round((z + L.half) / L.cell);
  if (c < 0 || r < 0 || c >= L.cols || r >= L.cols) return 0;
  const i = r * L.cols + c;
  if (!Number.isNaN(L.lago[i]) && L.lago[i] - h > 0.05) return 2;
  const l = livelloAcquaIn(x, z);
  return !Number.isNaN(l) && l - h > 0.05 ? 1 : 0;
}
/** Il punto sulla sponda opposta (coordinate del suolo, con la direzione per proseguire), o null. */
function sponda(x, z, direzione) {
  const A = ATTRAVERSA;
  let meglio = null;
  for (let k = 0; k < A.direzioni; k++) {
    const t = k / A.direzioni * 2 * Math.PI, dx = Math.sin(t), dz = Math.cos(t);
    let inizio = -1, fine = -1, no = false;
    for (let d = 0; d <= A.cerca + A.largoMax && !no; d++) {
      const w = acquaDaGuadare(x + dx * d, z + dz * d);
      if (w === 2) no = true;
      else if (w === 1 && inizio < 0) { if (d > A.cerca) break; inizio = d; }
      else if (w === 0 && inizio >= 0) { fine = d; break; }
      if (inizio >= 0 && d - inizio > A.largoMax) no = true;
    }
    if (no || inizio < 0 || fine < 0) continue;
    let arrivo = null;
    for (let d = fine + A.oltre; d <= fine + A.oltre + A.riva; d++) {
      const px = x + dx * d, pz = z + dz * d;
      if (acquaDaGuadare(px, pz) === 0 && liberoPerCavaliere(px, pz)) { arrivo = { x: px, z: pz }; break; }
    }
    if (!arrivo) continue;
    const costo = inizio + 0.5 * (fine - inizio) + A.versoDove * (1 - Math.cos(t - direzione)) / 2;
    if (!meglio || costo < meglio.costo) meglio = { ...arrivo, direzione: t, costo };
  }
  return meglio;
}
/**
 * Un fiume (o palude) da guadare entro ATTRAVERSA.cerca m dal cavaliere, nella Scena (sponda: c'è l'altra riva)? Per le
 * tappe e gli eventi che lo chiedono (dove.fiume, ctx.fiumeVicino): il guado si gioca solo dove l'acqua c'è. Rifatto
 * solo dopo 10 m di cammino (32 raggi × 200 m di letture del suolo).
 */
let _fiumeQui = null;
function fiumeQui() {
  if (!nelMondo() || camminoCarta?.attivo || !knight) return false;
  const s = knight.stato;
  if (_fiumeQui && Math.hypot(_fiumeQui.x - s.x, _fiumeQui.z - s.z) < 10) return _fiumeQui.si;
  _fiumeQui = { x: s.x, z: s.z, si: !!sponda(s.x, s.z, s.direzione) };
  return _fiumeQui.si;
}
/**
 * Il guado davanti al cavaliere sulla strada, verso una delle `mete` (Incarichi.guadoDavanti), o null. Gli attraversamenti
 * delle strade vicine (strade.js attraversamentiBlocco, attorno al cavaliere) si rileggono ogni 20 m di cammino.
 */
let _guadiQui = null;
function guadoQui(mete) {
  if (!nelMondo() || camminoCarta?.attivo || !knight || !carta?.strade) return null;
  const o = _origine(), s = knight.stato, x = o.cx + s.x, z = o.cz + s.z;
  if (!_guadiQui || Math.hypot(_guadiQui.x - x, _guadiQui.z - z) > 20) _guadiQui = { x, z, lista: attraversamentiBlocco(carta, x, z, 120) };
  const dx = _guadiQui.x - x, dz = _guadiQui.z - z;           // la lista è relativa al punto in cui è stata letta
  const lista = _guadiQui.lista.map((a) => ({ ...a, x0: a.x0 + dx, z0: a.z0 + dz, x1: a.x1 + dx, z1: a.z1 + dz }));
  const vel = Knight.inSella && cavallo ? cavallo.stato.velEffettiva : s.velEffettiva;
  return Incarichi.guadoDavanti({ x, z }, s.direzione, vel, lista, mete);
}
/** Sulla Carta: acqua dolce (fiumi, torrenti, laghi interni) entro 150 m dal punto del mondo (mappa a 125 m, carta.acquaVicina). */
function fiumeSullaCarta(x, z) {
  if (!carta?.acquaVicina) return true;              // Tavullia o Carte senza la mappa: non si sa, si lascia fare
  return distanzaAcqua(carta, x, z, true) < 150;
}
/** Effetto 'attraversa': nella Scena, il cavaliere (e il cavallo) sulla sponda opposta. true se l'ha spostato. */
function attraversaAcqua() {
  if (!nelMondo() || camminoCarta?.attivo) return false;
  const s = knight.stato, p = sponda(s.x, s.z, s.direzione);
  if (!p) return false;
  posizionaCavaliere(p.x - scostamento.x, p.z - scostamento.z, p.direzione);
  scriviIndirizzo();
  return true;
}

/** Mette il cavaliere in (x, z) locali della Scena attuale; lo crea la prima volta. */
function posizionaCavaliere(x, z, direzione) {
  x += scostamento.x; z += scostamento.z;
  {
    const inSella = !!(Knight.inSella && cavallo);
    const p = posaSicura(x, z, direzione, inSella);
    pose.quante++;
    if (Math.hypot(p.x - x, p.z - z) > 1e-3) pose.spostate++;
    ({ x, z } = p);
    if (inSella) direzione = p.direzione;
  }
  if (!knight) {
    knight = createKnight(suolo, { x, z, direzione }, ostacoli, abitoPerRango(rangoDaVedere()));
    scene.add(knight.object);
  } else {
    Object.assign(knight.stato, { x, z, direzione, velocita: 0, velAngolare: 0, velEffettiva: 0 });
    knight.update(0, { avanti: 0, gira: 0, giroMouse: 0, corsa: false, camminata: false });
  }
  _prec.x = knight.stato.x; _prec.y = knight.stato.y; _prec.z = knight.stato.z;   // niente fatica per il salto
  // Cavallo accanto al cavaliere; è anche un ostacolo per lui (la lista si rifà a ogni Scena). In Storia il garzone
  // parte a piedi: il cavallo arriva comprandolo (G1, passo 3).
  if (!cavallo && (!inStoria() || Knight.cavallo)) {   // in Storia solo se comprato (aggiornaCavallo3D)
    cavallo = createCavallo(suolo, ostacoli);
    scene.add(cavallo.object);
  }
  aggiornaLivrea(true);
  if (!cavallo) Knight.inSella = false;
  if (cavallo && !inStoria() && !Knight.cavallo) Knight.cavallo = Items.makeMount('ronzino');   // Libera di prima
  sella.passaggio = null;
  if (cavallo) {
    if (Knight.inSella) {                  // in sella si arriva in sella: il cavallo dove sta il cavaliere
      cavallo.posiziona(knight.stato.x, knight.stato.z, knight.stato.direzione);
      knight.aggiornaSella(0, cavallo.sella());
    } else if (!cavallo.posizionaAccanto(knight.stato)) pose.cavalloSenzaPosto++;
    if (!ostacoli.includes(cavallo)) ostacoli.push(cavallo);
  }
  controllaPosa();
  if (cam) {
    if (modoCamera === 'libera') cambiaModoCamera();
    cam.riattiva();
  }
  precompilaScena();                       // cavaliere e cavallo (nati qui) compilati prima del primo disegno
}

/** Dopo la posa: cavaliere (e cavallo) non incastrati; altrimenti una seconda ricerca, e il conto in kd.pose. */
function controllaPosa() {
  const k = knight.stato;
  const cavOk = !cavallo || Knight.inSella || cavallo.postoLibero(cavallo.stato.x, cavallo.stato.z, cavallo.stato.direzione);
  if (liberoPerCavaliere(k.x, k.z) && cavOk) return;
  pose.incastrate++;
  if (!liberoPerCavaliere(k.x, k.z)) {
    const p = cercaASpirale(k.x, k.z, liberoPerCavaliere);
    if (p) { Object.assign(k, { x: p.x, z: p.z }); knight.update(0, { avanti: 0, gira: 0, giroMouse: 0, corsa: false, camminata: false }); }
    _prec.x = k.x; _prec.y = k.y; _prec.z = k.z;
  }
  if (cavallo && !Knight.inSella) cavallo.posizionaAccanto(k);
}

const NOMI_CLASSI = { minore: 'rocca minore', casata: 'castello di casata', maggiore: 'sede maggiore', citta: 'città' };
const PARTENZA_DAL_SITO = 170;   // m dalla rocca verso il borgo, se il sito non ha ancora la porta (Carte di prima)
const FUORI_DALLA_PORTA = 35;    // m fuori dalla porta del borgo (M7, passo 2: fine del terrapieno del borgo)

/** Punto di partenza (locale alla Scena centrata sul sito) e direzione: fuori dalla porta del borgo, verso la rocca. */
function partenzaDelSito(sito) {
  const d = FUORI_DALLA_PORTA, P = sito.porta;
  // La porta guarda fuori lungo la sua normale (forme irregolari: non più per forza lungo il verso).
  const v = P && P.nx !== undefined ? { x: P.nx, z: P.nz } : sito.verso;
  const p = P ? { x: P.x - sito.x + v.x * d, z: P.z - sito.z + v.z * d }
    : { x: v.x * PARTENZA_DAL_SITO, z: v.z * PARTENZA_DAL_SITO };
  return { ...p, direzione: Math.atan2(-v.x, -v.z) };
}

/** Centro della prima Scena se la Carta non ha rocche: collina (250–600 m) la più vicina al centro della Carta. */
function puntoPartenza(c) {
  for (const [a, b] of [[250, 600], [100, Infinity], [1, Infinity]]) {
    let best = null, bd = Infinity;
    for (let r = 0; r < c.rows; r++) {
      for (let x = 0; x < c.cols; x++) {
        const i = r * c.cols + x, q = c.quota[i];
        if (c.mare[i] || q < a || q > b) continue;
        const d = (x - c.cols / 2) ** 2 + (r - c.rows / 2) ** 2;
        if (d < bd) { bd = d; best = { cx: (x + 0.5) * c.cella, cz: (r + 0.5) * c.cella }; }
      }
    }
    if (best) return best;
  }
  return { cx: c.cols * c.cella / 2, cz: c.rows * c.cella / 2 };
}

/**
 * Il seme del mondo va nell'indirizzo: ricaricando o condividendo il link si ritrova lo stesso mondo.
 * `?terreno=tavullia` resta solo se la Scena attuale è Tavullia.
 */
function scriviIndirizzo() {
  const url = new URL(window.location.href);
  if (carta) {
    const testo = url.searchParams.get('seme');
    if (testo === null || semeDaTesto(testo) !== carta.seme) url.searchParams.set('seme', String(carta.seme));
  }
  if (scenaAttuale?.tipo === 'tavullia') url.searchParams.set('terreno', 'tavullia');
  else url.searchParams.delete('terreno');
  window.history.replaceState(null, '', url);
}

/** Dalla Carta: entra nella Scena centrata nel punto (x, y) in km della Carta indicata (al metro). */
async function entraDallaCarta(cartaScelta, x, y) {
  carta = cartaScelta;
  await caricaScena({ tipo: 'mondo', cx: Math.round(x * carta.cella), cz: Math.round(y * carta.cella) });
  posizionaCavaliere(0, 0, Math.PI);
  scriviIndirizzo();
  cartaVista.chiudi();
  messaggio(`Scena a ${fmt(x, 2)}, ${fmt(y, 2)} km dall'angolo nord-ovest (seme ${carta.seme}).`);
  salvaOra();
}

/** Dalla Carta: la Scena centrata su una rocca (M7), con il cavaliere fuori dalla porta del borgo. */
async function entraNelSito(cartaScelta, sito) {
  carta = cartaScelta;
  await caricaScena({ tipo: 'mondo', cx: sito.x, cz: sito.z });
  const p = partenzaDelSito(sito);
  posizionaCavaliere(p.x, p.z, p.direzione);
  scriviIndirizzo();
  cartaVista.chiudi();
  messaggio(`Rocca ${sito.id + 1} (${NOMI_CLASSI[sito.classe]}), seme ${carta.seme}.`);
  salvaOra();
}

/** Dalla Carta: la scena di prova di Tavullia (terreno reale, castello). La Carta resta quella del mondo. */
async function entraTavullia() {
  await caricaScena({ tipo: 'tavullia' });
  const porta = castle.davantiPorta();
  posizionaCavaliere(0, 0, Math.atan2(porta.x, porta.z));
  scriviIndirizzo();
  cartaVista.chiudi();
  messaggio('Tavullia: terreno reale, scena di prova. Dalla Carta (M) si torna al mondo generato.');
  salvaOra();
}

/**
 * Scelta d'avvio (G1, passo 1): menu prima della generazione del mondo, con le partite salvate, i file JSON da
 * scaricare o caricare e la partita nuova (seme casuale se non scritto). ?storia o ?libera lo saltano (continua la
 * partita di quella modalità, o ne comincia una se non c'è, sul ?seme= dell'indirizzo se c'è).
 */
async function sceltaDiAvvio() {
  const partite = {};
  for (const mo of ['generato', ...Object.keys(REGIONI)]) {
    for (const m of ['storia', 'libera']) partite[chiavePartita(m, mo)] = Save.infoPartita(m, mo);
  }
  const diretta = PARAMETRI.has('storia') ? 'storia' : PARAMETRI.has('libera') ? 'libera' : null;
  if (diretta) {
    const mondo = REGIONE_URL ?? 'generato';
    return { modalita: diretta, mondo, nuova: !partite[chiavePartita(diretta, mondo)], seme: PARAMETRI.get('seme') ?? '',
      luogo: TAVULLIA && mondo === 'generato' ? 'tavullia' : 'partenza' };
  }
  return mostraMenuAvvio({
    partite,
    esporta: (m, mondo) => Save.esporta(m, mondo),
    riserve: Object.fromEntries(['generato', ...Object.keys(REGIONI)].map((mo) => [mo, Save.infoRiserva(mo)]).filter(([, v]) => v)),
    leggiFile: (testo) => Save.leggiFile(testo),
    archi: typeof Archi !== 'undefined' ? Archi.scelte() : null,
    albo: (() => { try { return Archi.convertiAlbo(JSON.parse(localStorage.getItem('knightdawn.albo') || '[]')); } catch { return []; } })(),
    // Partite sicure, passo 2b: file «col mondo» (js/mondo/generatore.js).
    nomeFile: (m, mondo) => Save.nomeFile(m, mondo),
    esportaMondo: (m, mondo) => { const t = Save.esporta(m, mondo); return t ? fileColMondo(t, JSON.parse(t).data?.partita) : null; },
    leggiFileMondo: (bytes) => {
      if (!eFileColMondo(bytes)) return null;
      const f = leggiFileColMondo(bytes);
      return { ...Save.leggiFile(f.testo), conserva: f.conserva };
    },
  });
}

async function init() {
  // Percorso di prova (?prova): niente menu e niente salvataggio letto né scritto, così parte sempre dalla partenza
  // standard del seme (misure confrontabili) e non tocca le partite dell'utente. Come una partita Libera nuova.
  if (SENZA_SALVATAGGI) nonSalvare = true;
  const scelta = SENZA_SALVATAGGI
    ? { modalita: 'libera', mondo: REGIONE_URL ?? 'generato', nuova: true, seme: PARAMETRI.get('seme') ?? '',
      luogo: TAVULLIA && !REGIONE_URL ? 'tavullia' : 'partenza' }
    : await sceltaDiAvvio();
  modalita = scelta.modalita;
  Save.mondo = scelta.mondo ?? 'generato';
  regione = Save.mondo === 'generato' ? null : Save.mondo;
  const slot = Save.slotAutosave(modalita, Save.mondo);
  // Partita da file: entra nello slot della sua modalità e del suo mondo (se localStorage lo permette) e si riprende da lì.
  if (scelta.importa) Save.importa(modalita, scelta.importa, Save.mondo);
  if (scelta.riserva) Save.riprendiRiserva(Save.mondo);   // ripresa di prova: la copia torna nello slot della Storia
  const ripresa = scelta.importa ? Save.applyBlob(scelta.importa.data) : !scelta.nuova && await Save.load(slot);
  if (!ripresa) {
    if (!SENZA_SALVATAGGI) await Save.delete(slot);
    nuovaPartitaDati(modalita, scelta.nome, scelta.usanze, scelta.arco);
  }
  Save.modalita = modalita;
  Save.mondo = regione ?? 'generato';      // applyBlob lo rilegge dal salvataggio: resta quello scelto
  if (!SENZA_SALVATAGGI) {                 // partite sicure: via i mondi delle partite che nessuno slot usa più
    const salvate = Save.partiteSalvate();
    if (salvate) tieniMondi([...salvate, Save.partita]).catch(() => {});
    navigator.storage?.persist?.().catch(() => {});
  }
  const sc = ripresa ? Save.scenaSalvata : null;
  const finiti = (...v) => v.every(Number.isFinite);
  TAVULLIA = !regione && (ripresa ? sc?.terreno === 'tavullia' : scelta.luogo === 'tavullia');

  // Seme del mondo: ripresa → quello salvato (anche se la partita è a Tavullia); nuova → quello scritto, o a caso.
  const seme = (sc && Number.isFinite(sc.seme)) ? sc.seme
    : scelta.seme ? semeDaTesto(scelta.seme)
      : Math.floor(Math.random() * 1e6);

  if (TAVULLIA) {
    // Tavullia: anche qui la partita ha il suo mondo (la Carta, M, riporta lì e non a un seme a caso).
    carta = await cartaDelMondo(seme);
    // Dal punto salvato se riguarda questa scena, altrimenti al centro rivolti alla porta.
    await caricaScena({ tipo: 'tavullia' });
    const porta = castle.davantiPorta();
    if (sc && sc.terreno === 'tavullia' && finiti(sc.x, sc.z)) {
      posizionaCavaliere(sc.x, sc.z, Number.isFinite(sc.direzione) ? sc.direzione : 0);
    } else {
      posizionaCavaliere(0, 0, Math.atan2(porta.x, porta.z));
    }
    scriviIndirizzo();
  } else {
    carta = await cartaDelMondo(seme);
    // Prova dei posti naturali singolari (`?visita&centro=x,z&naturali=prova`): tutte le varianti attorno al punto.
    if (VISITA && CENTRO_PROVA && PARAMETRI.get('naturali') === 'prova') {
      carta.siti = [...(carta.siti || []).filter((s) => !s.prova), ...sitiDiProva(CENTRO_PROVA[0], CENTRO_PROVA[1])];
    }
    // Le casate prima della prima Scena: senza, il primo blocco nasceva senza stendardi (si vedevano solo dal blocco dopo).
    preparaCronaca(ripresa ? Save.cronacaSalvata : null);
    // Un salvataggio del mondo di prima (600×450 km) può stare fuori dalla regione di oggi: si riparte.
    const dentro = (x, z) => x >= 0 && z >= 0 && x <= carta.cols * carta.cella && z <= carta.rows * carta.cella;
    if (sc && sc.terreno === 'mondo' && sc.seme === seme && finiti(sc.cx, sc.cz, sc.x, sc.z) && dentro(sc.cx, sc.cz)) {
      await caricaScena({ tipo: 'mondo', cx: sc.cx, cz: sc.cz });
      posizionaCavaliere(sc.x, sc.z, Number.isFinite(sc.direzione) ? sc.direzione : Math.PI);
      // Un salvataggio di prima delle rocche può cadere dentro un muro: si riparte fuori dalla porta del borgo.
      const k = knight.stato, sito = carta.luoghi?.find((l) => l.partenza);
      const murato = rocche.some((r) => { const p = r.spingiFuori(k.x, k.z, 0.45); return p && Math.hypot(p.x - k.x, p.z - k.z) > 0.05; });
      if (murato && sito) {
        await caricaScena({ tipo: 'mondo', cx: sito.x, cz: sito.z });
        const p = partenzaDelSito(sito);
        posizionaCavaliere(p.x, p.z, p.direzione);
        messaggio('Il punto salvato era dentro le mura di una rocca: si riparte fuori dalla porta del borgo.');
      }
    } else if (SENZA_SALVATAGGI && (CENTRO_PROVA || PUNTO_PROVA === 'bosco')) {
      // Percorso di prova in un punto scelto (?centro=x,z in metri del mondo, o &punto=bosco): cavaliere al centro del
      // blocco, all'asciutto. &punto=borgo e &punto=partenza seguono la partenza normale qui sotto.
      const p = CENTRO_PROVA ? { cx: CENTRO_PROVA[0], cz: CENTRO_PROVA[1] }
        : (carta.bioma && puntoBosco(carta)) || puntoPartenza(carta);
      await caricaScena({ tipo: 'mondo', ...p });
      const m = terrain.meta.centroMondo;                       // il blocco può non essere centrato al metro sul punto
      cavaliereAllAsciutto(p.cx - m.x, p.cz - m.z);
    } else if (SENZA_SALVATAGGI && PUNTO_PROVA === 'borgo' && carta.luoghi?.some((l) => l.partenza)) {
      // &punto=borgo (docs/PRESTAZIONI.md, «Punti di prova»): dentro le mura del borgo di partenza, all'asciutto e fuori
      // dagli edifici; il riquadro finale lo dice. Se non si trova un posto libero, fuori dalla porta e un avviso.
      const sito = carta.luoghi.find((l) => l.partenza);
      await caricaScena({ tipo: 'mondo', cx: sito.x, cz: sito.z });
      const p = puntoNelBorgo(sito);
      if (p) {
        posizionaCavaliere(p.x, p.z, Math.PI);
        avvisoPuntoProva = `dentro le mura del borgo di partenza, ${p.dove}`;
      } else {
        const q = partenzaDelSito(sito);
        posizionaCavaliere(q.x, q.z, q.direzione);
        avvisoPuntoProva = '⚠ nessun posto libero dentro il borgo: giro fuori dalla porta, non confrontabile con il borgo';
      }
    } else {
      const sito = carta.luoghi?.find((l) => l.partenza);
      if (sito) {
        // M7: Scena centrata sulla rocca di partenza; il garzone sta fuori dalla porta del borgo (fine del
        // terrapieno), rivolto verso la rocca.
        await caricaScena({ tipo: 'mondo', cx: sito.x, cz: sito.z });
        const p = partenzaDelSito(sito);
        posizionaCavaliere(p.x, p.z, p.direzione);
        messaggio(`Rocca di partenza${sito.nome ? ` — ${sito.nome}` : ""} (${NOMI_CLASSI[sito.classe]}): fuori dalla porta del borgo. Vicino alle porte degli edifici, ${PORTA.nomeTasto}: entra.`);
      } else {
        await caricaScena({ tipo: 'mondo', ...puntoPartenza(carta) });
        posizionaCavaliere(0, 0, Math.PI);
      }
    }
    scriviIndirizzo();
  }
  // Esempi di confronto della vegetazione (`&esempi=vegetazione`): albero, arbusto e masso di oggi e rifatti, affiancati
  // davanti al cavaliere (vegetazione3d.js, creaEsempiVegetazione). Senza il parametro non si costruisce nulla.
  if (PARAMETRI.get('esempi') === 'vegetazione' && knight) {
    const k = knight.stato;
    scene.add(creaEsempiVegetazione(suolo, k.x, k.z, k.direzione).gruppo);
  }
  // `&esempi=boschetto-oggi` / `&esempi=boschetto-nuovo`: 60 alberi e 80 arbusti dello stesso modello, per misurare con F3.
  if (/^boschetto-(oggi|nuovo)$/.test(PARAMETRI.get('esempi') || '') && knight) {
    const k = knight.stato;
    scene.add(creaBoschettoEsempio(suolo, k.x, k.z, k.direzione, PARAMETRI.get('esempi').slice(10)).gruppo);
  }
  if (ESEMPI_CASE && knight && !esempi) creaEsempi();   // &esempi=case: pozzo, bancarella e fienile (creaEsempi)

  // Casate generate dalla Carta (anticipo di G3): la casata di partenza ha lo stesso nome di vegliaNomeCasata.
  if (TAVULLIA) preparaCronaca(ripresa ? Save.cronacaSalvata : null);   // G4: le casate come sono oggi (nel mondo: sopra, prima della Scena)
  Knight.giornoRep = () => giornoDiGioco();                 // G4: da quando ogni stima torna verso 0
  Save.statoCronaca = statoCronaca;
  Save.statoMondo = () => (carta ? firmaMondo(carta, Save.mondo !== 'generato' ? Save.mondo : null) : null);   // partite sicure
  collegaNotizie();
  controllaIncarichiAlCaricamento();
  preparaConoscenza();
  if (carta) preparaVie(carta);           // grafo delle strade per le due vie del viaggio (una volta, ≈1 s, al caricamento)

  // Cavallo a piedi: dove sta rispetto al cavaliere (in sella sta sotto di lui, lo dice Knight.inSella).
  const statoCavallo = () => (cavallo && !Knight.inSella && !sella.passaggio
    ? { dx: cavallo.stato.x - knight.stato.x, dz: cavallo.stato.z - knight.stato.z, direzione: cavallo.stato.direzione } : null);
  Save.statoScena = () => {
    const c = camminoCarta.posizione;           // in viaggio sulla Carta: si riprende dove è arrivato il segnalino
    if (c) return { terreno: 'mondo', seme: carta.seme, cx: Math.round(c.x), cz: Math.round(c.z), x: 0, z: 0, direzione: c.direzione, cavallo: null };
    const k = knight.stato;
    return scenaAttuale.tipo === 'tavullia'
      ? { terreno: 'tavullia', seme: carta?.seme, x: k.x, z: k.z, direzione: k.direzione, cavallo: statoCavallo() }
      : { terreno: 'mondo', seme: carta.seme, cx: scenaAttuale.cx, cz: scenaAttuale.cz, x: k.x, z: k.z, direzione: k.direzione,
        cavallo: statoCavallo() };
  };
  if (ripresa) ripristinaCavallo(sc);
  if (!SENZA_SALVATAGGI) Save.startAutosave();
  window.addEventListener('pagehide', salvaOra);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') salvaOra();
  });
  diario.mostra(true);
  preparaAvvisi();
  if (ripresa) messaggio(`Partita ${inStoria() ? 'Storia' : 'Libera'} ripresa dall'ultimo salvataggio.`);
  if (ripresa && typeof Archi !== 'undefined' && Archi.ritirato) mostraEpilogo({ ritiro: true, rilettura: true });   // G6: sola lettura
  if (Calendar.riformato) {                   // calendario B (4/12/2026): una Storia di prima, convertita al caricamento
    Calendar.riformato = false;
    annotaCronaca(`Il calendario del regno è stato riformato: ora la Luce dura cinquanta giorni, un anno. Oggi è il ${Calendar.formatEsteso()}.`);
  }

  cam = createFollowCamera(camera, suoloCamera, knight, renderer.domElement, occlusori);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enabled = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = false;    // il trascinamento col tasto destro scorre sul piano orizzontale
  controls.minDistance = 5;
  controls.maxDistance = 8000;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(88);

  // Per ispezione dalla console del browser (Knight, Calendar, Save sono comunque globali)
  window.kd = {
    scene, camera, cam, controls, suolo, Knight, Calendar, Save, renderer, qualita,
    get terrain() { return terrain; }, get knight() { return knight; }, get castle() { return castle; },
    get carta() { return carta; }, get scena() { return scenaAttuale; }, get orizzonte() { return orizzonte; },
    get rocche() { return rocche; }, get villaggi() { return villaggi; }, get campagna() { return campagna; }, get abitanti() { return abitanti; },
    get carri() { return carri; }, get cartelli() { return cartelli; },
    cartaVista,                              // la Carta (M): kd.cartaVista.vista nelle prove
    quiete: (anni, paga = false) => eseguiQuiete(anni, paga),   // G6: anni di quiete dalla console (prove)
    /** Battute per strada (prove dalla console): la risposta di una persona data da carri.personaVicina. */
    parlaPerStrada: (p) => parlaPerStrada(p),
    get vegetazione() { return vegetazione; }, get cavallo() { return cavallo; }, get ponti() { return ponti; },
    get legnaBlocco() { return legnaBlocco; }, get fuocoCampo() { return fuocoCampo; },
    compagni3d,                              // G5: il seguito nella Scena (misure dalla console)
    caricaScena, posizionaCavaliere, minimappa, pose, liberoPerCavaliere, scatti, attraversaAcqua, acquaDaGuadare, rifaiVistaDalPercorso,
    /** Viaggio sulla Carta (G2): kd.viaggio.proponi(kd.mete()[i]) dalla console. */
    get viaggio() { return viaggio; }, get cammino() { return camminoCarta; }, eventiViaggio: EVENTI_VIAGGIO,
    /** Eventi a piedi o in sella (kind 'scena'): kd.eventoScena() ne pesca uno qui, kd.eventoScena('id') lo forza. */
    eventoScena: (id) => apriEventoScena(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z, undefined,
      id ? Events.getById(id) : null), eventiScena: EVENTI_SCENA,
    /** Posti naturali (js/data/naturali.js): kd.naturale('albero') apre la carta di un posto finto dove sta il cavaliere. */
    /** Posti naturali trovati e sentiti: le zone sulla Carta e la voce di un passante del luogo (prove dalla console). */
    naturali: { zone: () => zoneNaturali(), riga: (p) => rigaNaturaleDelLuogo(p), delLuogo: (id) => naturaliDelLuogo(id) },
    /** Indizi dei passanti per le tappe a una porta (prove dalla console): la riga di questa persona, o null. */
    indizio: (p) => rigaIndizio(p),
    naturale: (variante = 'albero') => apriNaturale({ id: -1, tipo: 'naturale', variante, x: scenaAttuale.cx + knight.stato.x, z: scenaAttuale.cz + knight.stato.z }), vista: (x, z) => avviaVista(x, z), get vistaInCorso() { return !!_vista || _codaVista.length > 0; }, vistaRifatta, mete: () => meteNote(),
    /** M7, passo 9: ricentra il blocco (su { x, z } del mondo, o sul cavaliere) — per il percorso di prova. */
    cambiaBlocco: (x, z) => cambiaBlocco(Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null),
    get cambiBlocco() { return { quanti: cambiBlocco, ms: msCambioBlocco, totale: msTotaleBlocco, inCorso: !!preparazione, ultimo: ultimoCambio }; },
    /** G4: il mondo che si muove (prove dalla console): vista viva, stato, accampamenti, e il punto d'aggancio delle notizie. */
    get casate() { return casate; }, get cronaca() { return cronacaStato; }, accampamenti: () => accampamentiAssedio(), sappiFatto: (f) => sappiFatto(f),
    aiutaInGuerra: (id, punti) => aiutaInGuerra(id, punti),
    /** Indicazioni descrittive (prove): kd.descrivi(sito) a parole; kd.indicazioni() le mete da cercare e quelle segnate. */
    descrivi: (s, precisione) => descriviMeta(carta, s, { precisione }),
    indicazioni: () => ({ cercare: meteDaCercare().map(({ mc }) => mc.nome), segnate: meteIncarichiMappa() }),
    /** Persone importanti (prove): kd.provaImportanti(true) le fa tutte importanti, chi sta a una porta. */
    provaImportanti: (si = true) => { _importanti.prova = si; _importanti.t = -Infinity; },
    /** Il passante che sa di un lavoro vicino, e il lavoro: { p, d, l } (o null). */
    get passante() {
      const qui = scenaAttuale && knight ? luogoQui(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z) : null;
      return { qui: qui?.id ?? null, p: _passante.p, d: _passante.voce?.d?.id ?? null, l: _passante.voce?.l?.id ?? null };
    },
    rigaDelPassante: (p) => rigaDelPassante(p),
    /** Persona della tappa (prove): accetta l'incarico `id` qui, senza offerta. → { ist, mete: [{ tid, x, z }] } (mondo). */
    provaIncarico: (id) => {
      const pos = posCavaliere(), luogo = (pos && luogoQui(pos.x, pos.z)) ?? luogoInfo(partenzaLuogo());
      const ist = Incarichi._istanza(Incarichi.def(id), ctxIncarichi(luogo), luogo);
      if (ist) _figureChiave = '#';
      return ist && { ist, mete: Incarichi.tappeAttive(ist).map((tid) => ({ tid, ...Incarichi.metaDi(ist, tid) })) };
    },
    get figureTappe() { return figureTappe; },
    /** Il messaggero (prove): una lettera finta; kd.messo dice chi la porta. */
    provaMessaggero: () => annotaNotizia({ tipo: 'lettera', tag: 'prova', chi: 'Prova', titolo: 'Lettera di prova', testo: 'Una lettera di prova.' }),
    get messo() { return _messo && { id: _messo.id, lettere: _messo.docs.length, salutato: _messo.salutato }; },
    get viandante() { return { ..._viandante, voce: _viandante.voce ? `${_viandante.voce.d.id}@${_viandante.voce.l.id}` : null }; },
    rigaDelViandante: (pv) => rigaDelViandante(pv),
  };

  creaLegenda();
}

function cambiaModoCamera() {
  if (modoCamera === 'segui') {
    modoCamera = 'libera';
    cam.disattiva();
    controls.target.copy(knight.puntoMira());
    controls.enabled = true;
    controls.update();
  } else {
    modoCamera = 'segui';
    controls.enabled = false;
    cam.riattiva();
  }
}

// Camera libera: il punto osservato resta dentro l'area e appoggiato al terreno, la camera sopra la superficie.
function vincolaCameraLibera() {
  const t = controls.target;
  const h = terrain.half;
  t.x = THREE.MathUtils.clamp(t.x, -h, h);
  t.z = THREE.MathUtils.clamp(t.z, -h, h);
  const dy = terrain.getHeight(t.x, t.z) - t.y;
  t.y += dy;
  camera.position.y += dy;                 // sposta insieme camera e bersaglio: niente scatti
  const minY = terrain.getHeight(camera.position.x, camera.position.z) + ALTEZZA_MIN_LIBERA;
  if (camera.position.y < minY) camera.position.y = minY;
}

/** Nebbia attorno al punto osservato (cielo.js); con l'orizzonte la foschia dipende dal giorno. */
function aggiornaNebbia(puntoOsservato) {
  cieloScena.aggiornaNebbia(camera, puntoOsservato, !!orizzonte, carta?.seme ?? 0, giorniDiGioco());
}

/** Giorni di gioco trascorsi, con la frazione. */
function giorniDiGioco() {
  return (Calendar.passiTotali + Calendar.frazione) / CALENDAR.PASSI_PER_GIORNO;
}

// ─── Tastiera ───────────────────────────────────────────────────────────
const tasti = new Set();

// Vista di sviluppo della Carta (M): mentre è aperta il gioco è fermo e la scena 3D non si disegna.
const cartaVista = createCartaVista(document.body, {
  // In Storia la Carta di gioco: nebbia della conoscenza, solo mappa e legenda (richiesta dell'utente).
  conoscenza: () => (inStoria() && typeof Conoscenza !== 'undefined' && Conoscenza.attiva ? Conoscenza : null),
  onCambio: (aperta) => { tasti.clear(); minimappa?.nascondi(!!aperta); },
  cartaAttuale: () => carta,
  fazioni: () => casate,                   // G3 passo 5: Carta politica (casate, unioni, città e ordini)
  segni: () => [...seguito3d.segniCarta(), ...meteIncarichiMappa().map((m) => ({ ...m, tipo: 'incarico' }))],   // G5: covi e cavalli; le mete degli incarichi
  // Conoscenza politica (G3, dopo il collaudo): celle e casate di cui il cavaliere sa; in Libera tutto.
  politicaAttiva: () => politicaAttiva(),
  politicaNota: (k) => !politicaAttiva() || Conoscenza.politicaNotaCella(k),
  versionePolitica: () => (politicaAttiva() ? Conoscenza.versionePolitica : -1),
  casataNota: (c) => casataNota(c),
  regione: () => regione,                  // mondo della partita: le anteprime della vista restano nello stesso mondo
  generaCarta: (seme, avanzamento, regione) => generaCartaAsincrona(seme, { avanzamento, cache: !PARAMETRI.has('rigenera'), regione }),
  verificaSemi,
  posizione: () => {
    const c = camminoCarta.posizione;                                    // in viaggio: il segnalino sul percorso
    if (c) return { x: c.x / carta.cella, y: c.z / carta.cella, direzione: c.direzione };
    return scenaAttuale?.tipo === 'mondo' && knight
      ? { x: (scenaAttuale.cx + knight.stato.x) / carta.cella, y: (scenaAttuale.cz + knight.stato.z) / carta.cella,
        direzione: knight.stato.direzione }
      : null;
  },
  // Viaggio (G2): le mete conosciute si agganciano col puntatore; il clic apre il riquadro con il costo.
  mete: () => meteNote(),
  zone: () => zoneNaturali(),              // posti naturali sentiti dire: la zona, non il posto
  onMeta: (c, meta, tappa) => { if (nelMondo() && c === carta && !camminoCarta.attivo) viaggio.proponi(meta, tappa); },
  onPunto: (c, x, z, tappa) => {
    if (!nelMondo() || c !== carta || camminoCarta.attivo) return false;
    viaggio.proponi(puntoScelto(x, z), tappa);
    return true;
  },
  percorso: () => camminoCarta.restante ?? viaggio.percorso,
  percorsoAlt: () => (camminoCarta.attivo ? null : viaggio.percorsoAlt),
  tappe: () => (camminoCarta.attivo ? null : viaggio.tappe),
  onScegli: (c, x, y) => {
    if (!soloInLibera('Il clic sulla Carta che porta lì')) return;
    entraDallaCarta(c, x, y).catch((err) => { console.error('[scena]', err); messaggio(`Errore: ${err.message}`); });
  },
  onRocca: (c, sito) => {
    if (!soloInLibera('«Vai a» sulla Carta')) return;
    entraNelSito(c, sito).catch((err) => { console.error('[scena]', err); messaggio(`Errore: ${err.message}`); });
  },
  onTavullia: () => {
    if (!soloInLibera('Tavullia')) return;
    entraTavullia().catch((err) => { console.error('[scena]', err); messaggio(`Errore: ${err.message}`); });
  },
});
// ─── Nebbia della conoscenza (versione base, G1; Conoscenza in js/news.js) ─────────────────────────────
// In Storia il cavaliere conosce all'inizio la sua valle (il borgo e ~1,5 km attorno, la strada fino al villaggio più
// vicino) e scopre camminando: percorso entro ~250 m, intravisto entro ~700 m (di notte molto meno). La minimappa copre
// l'ignoto e nasconde i luoghi mai visti. In Libera si vede tutto. Con G2: linea di vista dalle alture e voci.
const CONOSCENZA = { percorso: 250, intravisto: 700, percorsoNotte: 120, intravistoNotte: 200, ogni: 0.5, passo: 25,
  inizio: { valle: 1500, intorno: 2200, villaggio: 400, corridoio: 1200, strada: 150, lungoStrada: 450 } };

function preparaConoscenza() {
  if (typeof Conoscenza === 'undefined') return;
  Conoscenza.attiva = inStoria() && !!carta;
  if (!Conoscenza.attiva) return;
  const W = carta.cols * carta.cella, H = carta.rows * carta.cella;
  if (!(Conoscenza.dati && Conoscenza.w === Math.ceil(W / Conoscenza.CELLA) && Conoscenza.h === Math.ceil(H / Conoscenza.CELLA))) {
    Conoscenza.init(W, H);
    rivelaInizio();
  }
  if (Conoscenza.naturaliDaRicostruire) ricostruisciNaturali();   // salvataggi di prima del registro dei posti naturali
  rifaiVistaDalPercorso();                 // vista nuova (o Storia nuova): lo scorto dalle celle percorse
}

/** Ciò che il garzone sa all'inizio della Storia: la sua valle e la strada fino al villaggio più vicino. */
function rivelaInizio() {
  const I = CONOSCENZA.inizio, k = Conoscenza;
  const sito = carta.luoghi?.find((l) => l.partenza);
  if (sito) {
    k.rivela(sito.x, sito.z, I.valle, 2);
    k.rivela(sito.x, sito.z, I.intorno, 1);
    let v = null, dv = Infinity;
    for (const s of carta.siti ?? []) {
      if (s.tipo !== 'villaggio') continue;
      const d = Math.hypot(s.x - sito.x, s.z - sito.z);
      if (d < dv) { dv = d; v = s; }
    }
    if (v) {
      k.rivela(v.x, v.z, I.villaggio, 2);
      // Strade nel corridoio tra la rocca e il villaggio: un punto ogni ~80 m, se vicino al segmento rocca–villaggio.
      const ax = sito.x, az = sito.z, bx = v.x - ax, bz = v.z - az, L2 = bx * bx + bz * bz || 1, m = I.corridoio;
      const strade = percorsiStrade(carta, Math.min(ax, v.x) - m, Math.min(az, v.z) - m, Math.max(ax, v.x) + m, Math.max(az, v.z) + m);
      for (const f of strade) {
        let lx = NaN, lz = NaN;
        for (let i = 0; i < f.x.length; i++) {
          const x = f.x[i], z = f.z[i];
          if (Math.hypot(x - lx, z - lz) < 80) continue;
          const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L2));
          if (Math.hypot(x - ax - t * bx, z - az - t * bz) > m) continue;
          k.rivela(x, z, I.strada, 2);
          k.rivela(x, z, I.lungoStrada, 1);
          lx = x; lz = z;
        }
      }
    }
  }
  // Partita ripresa senza conoscenza (salvataggi di prima): anche il punto dove si trova.
  if (knight && scenaAttuale?.tipo === 'mondo') {
    k.rivela(scenaAttuale.cx + knight.stato.x, scenaAttuale.cz + knight.stato.z, CONOSCENZA.intravisto, 1);
  }
}

let _tPasti = 0;
/** Ogni ~2 s: se è cominciato un giorno nuovo, il pasto di quello finito (vedi controllaGiornata). */
function aggiornaPasti(dt) {
  if (!knight || cronista || (_tPasti += dt) < 2) return;
  _tPasti = 0;
  const p = controllaGiornata();
  if (p.testi.length) messaggio(p.testi.join(' '));
}

let _tConoscenza = 0;
const _ultimaRivelazione = { x: NaN, z: NaN };
/** Ogni ~0,5 s, se il cavaliere si è spostato: percorso attorno e intravisto più in là (di notte poco). */
function aggiornaConoscenza(dt) {
  if (typeof Conoscenza === 'undefined' || !Conoscenza.attiva || !Conoscenza.dati) return;
  if (!knight || scenaAttuale?.tipo !== 'mondo' || inPausa || cronista) return;
  if ((_tConoscenza += dt) < CONOSCENZA.ogni) return;
  _tConoscenza = 0;
  const x = scenaAttuale.cx + knight.stato.x, z = scenaAttuale.cz + knight.stato.z, y = knight.stato.y;
  // Vista dalle alture: ogni VISTA_OGNI m, salendo di VISTA_SALITA m, o fermandosi (VISTA_FERMO s) a VISTA_FERMO_METRI
  // m dall'ultima. La prima subito (prima `_ultimaVista` era NaN e il confronto falso: nella Scena non partiva mai).
  const fermo = Math.hypot(x - _ultimaRivelazione.x, z - _ultimaRivelazione.z) < CONOSCENZA.passo;
  _tFermo = fermo ? _tFermo + CONOSCENZA.ogni : 0;
  const dV = Number.isNaN(_ultimaVista.x) ? Infinity : Math.hypot(x - _ultimaVista.x, z - _ultimaVista.z);
  if (dV >= VISTA_OGNI || Math.abs(y - _ultimaVista.y) >= VISTA_SALITA || (_tFermo >= VISTA_FERMO && dV >= VISTA_FERMO_METRI)) {
    if (avviaVista(x, z)) { _ultimaVista.x = x; _ultimaVista.z = z; _ultimaVista.y = y; }   // di notte no: si riprova
  }
  if (fermo) return;
  _ultimaRivelazione.x = x; _ultimaRivelazione.z = z;
  const notte = Calendar.eNotte(), luce = notte && torciaAccesa();   // con la torcia di notte si vede più strada
  Conoscenza.rivela(x, z, luce ? TORCIA.percorsoNotte : notte ? CONOSCENZA.percorsoNotte : CONOSCENZA.percorso, 2);
  Conoscenza.rivela(x, z, luce ? TORCIA.intravistoNotte : notte ? CONOSCENZA.intravistoNotte : CONOSCENZA.intravisto, 1);
  vediNaturaliVicini(x, z);                // i posti naturali si segnano solo trovandoli (Naturali.S.visto)
  // Zone delle voci: via quando il posto ormai si vede; le sbagliate quando si passa nel mezzo (lì non c'era niente).
  if (Conoscenza.zoneVoci?.length) Conoscenza.togliZoneVoci((q) => (q.id == null ? Math.hypot(q.x - x, q.z - z) < q.r * 0.5 : siteNoto(q)));
  annunciaLuoghi(x, z);
}

// ─── Vista dalle alture (G2, passo 5; js/mondo/viaggio.js, vistaDallAltura) ─────────────────────────────────────────
// Ogni VISTA_OGNI m di persona, salendo, fermandosi (e ogni km in cammino sulla Carta), di giorno: la linea di vista sul
// rilievo fine fino a 4 km + 1 km ogni 25 m sopra i dintorni (al più 30 km, non oltre la foschia; i rilievi alti anche oltre)
// segna lo «scorto» nella Conoscenza. Un lavoro alla volta, a pezzi di 30 raggi per fotogramma (~1 ms); i punti in
// attesa in una coda (al più VISTA_CODA, i più vecchi si lasciano), così in cammino sulla Carta nessuna vista si perde.
// Storie già iniziate (12/12/2026): se la vista è cambiata (VISTA.VERSIONE), si rifà lo scorto dalle celle percorse,
// un punto ogni VISTA_RIFAI m (al più VISTA_RIFAI_MAX), a fotogrammi.
const VISTA_OGNI = 200, VISTA_CODA = 64, VISTA_VICINI = 300, VISTA_RIFAI = 1500, VISTA_RIFAI_MAX = 400;
const VISTA_SALITA = 25, VISTA_FERMO = 1.5, VISTA_FERMO_METRI = 20;
const _ultimaVista = { x: NaN, z: NaN, y: NaN };
let _tFermo = 0;
let _vista = null;                         // il lavoro in corso (generatore), o null
const _codaVista = [];                     // punti { x, z } in attesa
/** Mette in coda una vista da (x, z); false se non si può (fuori dalla Storia, di notte). */
function avviaVista(x, z) {
  if (typeof Conoscenza === 'undefined' || !Conoscenza.attiva || !Conoscenza.scorto || !carta?.griglia) return false;
  if (Calendar.eNotte()) return false;     // di notte non si vede lontano
  const u = _codaVista.at(-1);
  if (u && Math.hypot(u.x - x, u.z - z) < VISTA_VICINI) { u.x = x; u.z = z; return true; }   // in attesa lì vicino: il punto nuovo
  _codaVista.push({ x, z });
  if (_codaVista.length > VISTA_CODA) _codaVista.shift();
  return true;
}
function iniziaVista({ x, z }) {
  const foschia = visibilitaDelGiorno(carta.seme, giorniDiGioco());
  const r = raggioVista(carta, x, z, foschia);
  _vista = vistaDallAltura(carta, x, z, r, (px, pz) => Conoscenza.scorgi(px, pz), 30, Math.min(VISTA.massimo, foschia));
}
function avanzaVista() {
  if (!_vista && _codaVista.length && Conoscenza.scorto && carta?.griglia) iniziaVista(_codaVista.shift());
  if (_vista && _vista.next().done) { _vista = null; Conoscenza.chiudiScorto(); }
}
/** Storie già iniziate: se la vista è cambiata, lo scorto si rifà dalle celle percorse (in coda, a fotogrammi). */
function rifaiVistaDalPercorso() {
  const k = Conoscenza;
  if (!k.attiva || !k.dati || k.vista === VISTA.VERSIONE) return;
  k.vista = VISTA.VERSIONE;
  const n = Math.max(1, Math.round(VISTA_RIFAI / k.CELLA)), punti = [];
  for (let bj = 0; bj < k.h; bj += n) for (let bi = 0; bi < k.w; bi += n) {
    let trovato = null;
    for (let j = bj; j < Math.min(k.h, bj + n) && !trovato; j++) for (let i = bi; i < Math.min(k.w, bi + n); i++) {
      if (k.dati[j * k.w + i] === 2) { trovato = { x: (i + 0.5) * k.CELLA, z: (j + 0.5) * k.CELLA }; break; }
    }
    if (trovato) punti.push(trovato);
  }
  if (punti.length > VISTA_RIFAI_MAX) punti.splice(0, punti.length, ...punti.filter((_, i) => i % Math.ceil(punti.length / VISTA_RIFAI_MAX) === 0));
  _codaVista.length = 0;
  _codaVista.push(...punti);
  vistaRifatta.punti = punti.length;
}
const vistaRifatta = { punti: 0 };

// Pianta del luogo nella minimappa (deciso dall'utente, 07/12/2026; disegno in minimappa.js): fra le mura di un borgo,
// di una rocca o di un monastero la minimappa mostra la pianta del luogo (borgo e rocca insieme). Gli edifici con cui
// si parla compaiono dopo averli scoperti, passando entro PIANTA_LUOGO.scopre m dalla porta (Conoscenza.edifici, salvato
// con la partita; in Libera vale solo per la sessione). Il controllo si fa ogni PIANTA_LUOGO.ogni m di cammino o dopo
// un salto, mai per fotogramma da fermi.
const PIANTA_LUOGO = { ogni: 3, scopre: 25 };
let _piante = null;                          // { rocche, scena, per: Map(id → [rocche e borghi del luogo]), fatte: Map }
let _piantaQui = null, _piantaVersione = 0;
const _piantaUltimo = { x: NaN, z: NaN };
const _edificiLibera = new Set();            // Libera: edifici scoperti nella sessione
const edificioNotoQui = (id, chiave) => (Conoscenza.attiva ? Conoscenza.edificioNoto(id, chiave) : _edificiLibera.has(id + '|' + chiave));
const scopriEdificioQui = (id, chiave) => {
  if (Conoscenza.attiva) return Conoscenza.scopriEdificio(id, chiave);
  if (_edificiLibera.has(id + '|' + chiave)) return false;
  _edificiLibera.add(id + '|' + chiave); return true;
};
function pianteScena() {
  if (_piante?.rocche === rocche && _piante.villaggi === villaggi && _piante.scena === scenaAttuale) return _piante;
  const per = new Map();
  const aggiungi = (r) => { if (!per.has(r.luogo.id)) per.set(r.luogo.id, []); per.get(r.luogo.id).push(r); };
  for (const r of rocche) if (r.luogo && r.poligono?.length && r.dentro && r.inBlocco) aggiungi(r);
  // Monasteri (villaggio3d.js): la cinta è il poligono del piano della Carta, in m del mondo, e la porta quella del luogo.
  for (const v of villaggi) if (v.tipo === 'monastero' && v.luogo?.piani?.[0]?.poligono?.length) aggiungi(v);
  _piante = { rocche, villaggi, scena: scenaAttuale, per, fatte: new Map() };
  _piantaQui = null;
  return _piante;
}
/** Gli edifici nominati di un pezzo (porta in coordinate del blocco) nella pianta, in m del mondo. */
function aggiungiEdifici(out, r, cx, cz) {
  for (const e of r.edifici ?? []) {
    if (e.porta?.x === undefined) continue;
    const x = cx + e.porta.x, z = cz + e.porta.z;
    out.edifici.push({ chiave: `${e.tipo}@${Math.round(x)},${Math.round(z)}`, tipo: e.tipo, nome: e.nome, x, z, e, noto: false, meta: false });
  }
}
/** Il punto (x, z) del mondo è dentro il poligono P ([[x, z]…])? */
function dentroPoligonoMondo(P, x, z) {
  let d = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d;
  }
  return d;
}
/** La pianta di un luogo (m del mondo) dai suoi pezzi 3D: cinte, torri, porte, vie, rampe, piazza, edifici nominati. */
function costruisciPianta(id, pezzi) {
  const cx = scenaAttuale.cx, cz = scenaAttuale.cz, luogo = pezzi[0].luogo;
  const out = { chiave: `${carta.seme}:${id}`, id, luogo, cinte: [], torri: [], porte: [], vie: [], vicoli: [], rampe: [], piazza: null, edifici: [] };
  for (const r of pezzi) {
    if (r.tipo === 'monastero') {                 // muro di cinta basso, senza torri; dentro, gli edifici
      const P = r.luogo.piani[0].poligono, Pt = r.luogo.porta;
      out.cinte.push({ rocca: false, punti: P.map(([x, z]) => [x, z]) });
      if (Pt) out.porte.push({ x: Pt.x, z: Pt.z, nx: Pt.nx, nz: Pt.nz, rocca: false });
    }
    const L = (u, v) => { const [x, z] = r.inBlocco(u, v); return [cx + x, cz + z]; };
    const rocca = r.tipo === 'rocca';
    if (r.tipo === 'monastero') { aggiungiEdifici(out, r, cx, cz); continue; }
    out.cinte.push({ rocca, punti: r.poligono.map(([u, v]) => L(u, v)) });
    for (const [u, v] of rocca ? r.poligono : (r.torri ?? r.poligono)) { const [x, z] = L(u, v); out.torri.push({ x, z, rocca, tonda: rocca && !!r.tonde }); }
    if (r.porta) {
      const [x, z] = L(r.porta.u, r.porta.v), [x2, z2] = L(r.porta.u + r.porta.nu, r.porta.v + r.porta.nv);
      out.porte.push({ x, z, nx: x2 - x, nz: z2 - z, rocca });
    }
    // Tutte le strade del borgo (segnalato dall'utente, 13/12/2026: se ne vedevano solo alcune): via, anello e vicoli
    // (questi più sottili).
    for (const st of r.strade ?? []) if (st.punti?.length > 1) (st.tipo === 'vicolo' ? out.vicoli : out.vie).push(st.punti.map(([u, v]) => L(u, v)));
    if (r.accesso?.length > 1) out.rampe.push(r.accesso.map(([u, v]) => L(u, v)));
    if (r.piazza) out.piazza = { x: cx + r.piazza.x, z: cz + r.piazza.z, r: r.piazza.r };
    aggiungiEdifici(out, r, cx, cz);
  }
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const c of out.cinte) for (const [x, z] of c.punti) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  // Le strade del mondo che passano dentro le mura (fino alla porta e oltre): i tratti dentro una cinta, come vie.
  if (carta.strade && Number.isFinite(x0)) {
    const dentro = (x, z) => out.cinte.some((c) => dentroPoligonoMondo(c.punti, x, z));
    for (const f of percorsiStrade(carta, x0, z0, x1, z1)) {
      let tratto = null;
      for (let i = 0; i < f.x.length; i++) {
        if (dentro(f.x[i], f.z[i])) { (tratto ??= i > 0 ? [[f.x[i - 1], f.z[i - 1]]] : []).push([f.x[i], f.z[i]]); continue; }
        if (tratto) { tratto.push([f.x[i], f.z[i]]); if (tratto.length > 1) out.vie.push(tratto); tratto = null; }
      }
      if (tratto?.length > 1) out.vie.push(tratto);
    }
  }
  for (const r of out.rampe) for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  out.bbox = { x0, z0, x1, z1 };
  return out;
}
/** Edifici scoperti e meta dell'incarico della pianta; true se qualcosa è cambiato. */
function aggiornaSegniPianta(pt, kx, kz) {
  let cambiato = false;
  const info = luogoInfo(pt.luogo);
  for (const ed of pt.edifici) {
    if (!ed.noto && Math.hypot(ed.x - kx, ed.z - kz) <= PIANTA_LUOGO.scopre) scopriEdificioQui(pt.id, ed.chiave);
    const noto = edificioNotoQui(pt.id, ed.chiave);
    const ruolo = idDellaPorta(ed.e, pt.luogo)?.slice('veglia.'.length)
      ?? (typeof PORTE_ROCCA !== 'undefined' && PORTE_ROCCA.includes(ed.tipo) ? ed.tipo : null);
    const meta = !!ruolo && typeof Incarichi !== 'undefined' && Incarichi.tappeAllaPorta(ruolo, info).length > 0;
    if (noto !== ed.noto || meta !== ed.meta) { ed.noto = noto; ed.meta = meta; cambiato = true; }
  }
  return cambiato;
}
/** Dentro le mura di un luogo? Ogni PIANTA_LUOGO.ogni m (o dopo un salto): pianta attiva, scoperte, meta. */
function aggiornaPianta() {
  if (!nelMondo()) { _piantaQui = null; return; }
  const P = pianteScena();
  const kx = scenaAttuale.cx + knight.stato.x, kz = scenaAttuale.cz + knight.stato.z;
  if (_piantaUltimo.p === P && Math.hypot(kx - _piantaUltimo.x, kz - _piantaUltimo.z) < PIANTA_LUOGO.ogni) return;
  _piantaUltimo.x = kx; _piantaUltimo.z = kz; _piantaUltimo.p = P;
  let qui = null, pezzo = null;
  for (const [id, pezzi] of P.per) {
    const r = pezzi.find((q) => (q.tipo === 'monastero' ? dentroPoligonoMondo(q.luogo.piani[0].poligono, kx, kz)
      : q.dentro(knight.stato.x, knight.stato.z)));
    if (r) { qui = id; pezzo = r; break; }
  }
  if (qui === null) { _piantaQui = null; return; }
  let pt = P.fatte.get(qui);
  if (!pt) { pt = costruisciPianta(qui, P.per.get(qui)); P.fatte.set(qui, pt); }
  const l = pt.luogo, nome = l.nome ?? '';
  const titolo = l.tipo === 'monastero' ? `Monastero${nome ? ' di ' + nome : ''}` : l.tipo === 'citta' ? `Città${nome ? ' di ' + nome : ''}`
    : `${pezzo.tipo === 'rocca' ? 'Rocca' : 'Borgo'}${nome ? ' di ' + nome : ''}`;
  const cambiato = aggiornaSegniPianta(pt, kx, kz);
  if (cambiato || pt.versione === undefined || pt.titolo !== titolo) { pt.titolo = titolo; pt.versione = ++_piantaVersione; }
  _piantaQui = pt;
}
/** Per la minimappa: la pianta del luogo in cui si trova il cavaliere, o null. */
function piantaQui() {
  aggiornaPianta();
  return _piantaQui;
}

// Minimappa (js/3d/minimappa.js): in basso a destra durante il gioco di persona, solo nel mondo generato.
const nelMondo = () => scenaAttuale?.tipo === 'mondo' && knight && carta;
const minimappa = creaMinimappa(document.body, {
  carta: () => carta,
  posizione: () => (nelMondo() ? { x: scenaAttuale.cx + knight.stato.x, z: scenaAttuale.cz + knight.stato.z,
    direzione: knight.stato.direzione } : null),
  cavallo: () => (nelMondo() && cavallo ? { x: scenaAttuale.cx + cavallo.stato.x, z: scenaAttuale.cz + cavallo.stato.z } : null),
  blocco: () => (nelMondo() ? { x: scenaAttuale.cx, z: scenaAttuale.cz, half: terrain.size / 2 } : null),
  conoscenza: () => (typeof Conoscenza !== 'undefined' && Conoscenza.attiva ? Conoscenza : null),
  prove: () => !inStoria(),
  mete: () => meteNote().filter((m) => !m.zona),   // le zone dei posti naturali solo sulla Carta
  onMeta: (meta, tappa) => viaggio.proponi(meta, tappa),
  onPunto: (x, z, tappa) => { if (!nelMondo()) return false; viaggio.proponi(puntoScelto(x, z), tappa); return true; },
  percorso: () => viaggio.percorso,
  percorsoAlt: () => viaggio.percorsoAlt,
  tappe: () => viaggio.tappe,
  incarichi: () => meteIncarichiMappa(),
  pianta: () => piantaQui(),
  onVai: (x, z) => {
    if (!soloInLibera('Il clic sulla minimappa che porta lì')) return;
    vaiA(x, z).catch((err) => { console.error('[minimappa]', err); messaggio(`Errore: ${err.message}`); });
  },
});

// ─── Viaggio sulla Carta (G2; js/3d/viaggio.js, percorso e costi in js/mondo/viaggio.js) ──────────────────────────
// Si sceglie una meta conosciuta sulla Carta o sulla minimappa grande; il riquadro dice il costo; «Parti» porta lì.
// In Libera subito e gratis; in Storia (passo 2) il cammino si vede sulla Carta (creaCammino): ore e Forza scorrono,
// la sera e la stanchezza chiedono che fare, «Fermati qui» porta nella Scena in quel punto.
const cartaViaggio = creaCartaCronista({
  classe: 'di-lato',
  onApri: () => { cronista = true; tasti.clear(); if (_invitoPorta) _invitoPorta.hidden = true; },
  onChiudi: () => { cronista = null; tasti.clear(); viaggio.annulla(); },
});
let _mete = null;                          // { carta, versione, generazione, mete }: si rifanno quando cambia la nebbia
function meteNote() {
  if (!carta) return [];
  const k = typeof Conoscenza !== 'undefined' && Conoscenza.attiva && Conoscenza.dati ? Conoscenza : null;
  const v = k ? `${k.versione}|${k.versioneNaturali}` : -1, g = k ? k.generazione : -1;
  if (!_mete || _mete.carta !== carta || _mete.versione !== v || _mete.generazione !== g) {
    // I posti naturali: solo se trovati; di quelli sentiti, il centro della zona come punto («viaggia verso la zona»).
    const mete = meteDellaCarta(carta, k ? (x, z, s) => (s?.tipo === 'naturale' ? k.naturaleVisto(s.id) : k.livello(x, z) >= 1) : null);
    for (const zn of k ? zoneNaturali() : []) {
      mete.push({ x: zn.x, z: zn.z, tipo: 'zona', punto: true, zona: true, nome: zn.nome });
    }
    _mete = { carta, versione: v, generazione: g, mete };
  }
  return _mete.mete;
}
const viaggio = creaViaggio({
  carta: () => carta,
  posizione: () => (nelMondo() ? { x: scenaAttuale.cx + knight.stato.x, z: scenaAttuale.cz + knight.stato.z } : null),
  inStoria,
  inSella: () => !!(Knight.inSella && cavallo),
  arrivoLuogo: (l) => { const p = partenzaDelSito(l); return { x: l.x + p.x, z: l.z + p.z, direzione: p.direzione }; },
  cronista: cartaViaggio,
  messaggio,
  onCambio: () => cartaVista.aggiorna(),
  onParti: (v) => viaggiaFinoA(v).catch((err) => { console.error('[viaggio]', err); messaggio(`Errore: ${err.message}`); }),
});
/** Un punto libero scelto sulla Carta o sulla minimappa, come meta o tappa (nome per il riquadro). */
const puntoScelto = (x, z) => ({ x, z, punto: true, nome: 'un punto della Carta' });
const FRASI_VIAGGIO = [
  ['Ti metti in cammino.', 'La strada scorre sotto i piedi, un miglio dopo l\'altro.'],
  ['Parti di buon passo.', 'Campi, boschi e guadi si succedono lungo il cammino.'],
  ['Riprendi la via.', 'Il paesaggio cambia piano piano attorno a te.'],
];
const FRASI_BARCA = [
  ['Sali a bordo.', 'La riva si allontana; l\'acqua batte piano contro lo scafo.'],
  ['Ti siedi a prua.', 'I remi affondano e risalgono, lenti e regolari, fino all\'altra sponda.'],
];
const FRASI_FUORI_STRADA = [
  ['Lasci la strada.', 'Ti apri il passo fra erba alta e sterpi.'],
  ['Tagli per i campi.', 'Scegli il passo dove il terreno regge.'],
];
/** Il viaggio scelto: in Libera subito nella Scena d'arrivo; in Storia il cammino sulla Carta. */
async function viaggiaFinoA(v) {
  if (!nelMondo()) return;
  if (v.gratis) {
    cartaVista.chiudi();
    await entraNellArrivo(v);
    messaggio(`${v.meta.punto ? 'Sei arrivato' : `Sei presso ${v.meta.nome}`} (Libera: viaggio immediato).`, 3500);
    return;
  }
  _primaDelViaggio = istantanea();
  if (!cartaVista.aperta) cartaVista.apri();
  camminoCarta.avvia(v);
}
let _primaDelViaggio = null, _tCarta = 0;
/** La Scena all'arrivo: rocche, città e monasteri centrate sul luogo (come «Vai a»), gli altri sull'arrivo. */
async function entraNellArrivo(v) {
  const centro = v.meta.luogo ? { cx: Math.round(v.meta.luogo.x), cz: Math.round(v.meta.luogo.z) }
    : { cx: Math.round(v.arrivo.x), cz: Math.round(v.arrivo.z) };
  await caricaScena({ tipo: 'mondo', ...centro });
  const p = puntoLibero(v.arrivo.x - centro.cx, v.arrivo.z - centro.cz);
  posizionaCavaliere(p.x, p.z, v.arrivo.direzione);
  scriviIndirizzo();
  salvaOra();
}
const camminoCarta = creaCammino({
  carta: () => carta,
  cronista: cartaViaggio,
  inSella: () => !!(Knight.inSella && cavallo),
  conoscenza: () => (typeof Conoscenza !== 'undefined' && Conoscenza.attiva ? Conoscenza : null),
  raggi: () => (Calendar.eNotte() ? { percorso: CONOSCENZA.percorsoNotte, intravisto: CONOSCENZA.intravistoNotte }
    : { percorso: CONOSCENZA.percorso, intravisto: CONOSCENZA.intravisto }),
  accampa: (p) => accampaSullaCarta(p),
  vista: (p) => avviaVista(p.x, p.z),
  passo: (p) => passoDiViaggio(p),
  onAnnulla: () => { _primaDelViaggio = null; cartaVista.chiudi(); },
  onAvanza: () => {                         // la Carta si ridisegna al più ~8 volte al secondo
    const t = performance.now();
    if (t - _tCarta > 120 || !camminoCarta.attivo) { _tCarta = t; cartaVista.aggiorna(); }
  },
  onFine: (e) => fineCammino(e).catch((err) => { console.error('[viaggio]', err); messaggio(`Errore: ${err.message}`); }),
});
_camminoPronto = true;
// ─── Eventi lungo la strada (G2, passo 3) ─────────────────────────────────────────────────────────────────────────
// A ogni ora canonica scoccata in cammino: prima gli incarichi (Incarichi.eventoDiViaggio, sessione Missioni), poi
// un tiro: di giorno su strada 10 %, fuori strada 15 %, di notte 20 % [proposta approvata dall'utente, 30/11/2026].
// Metà dei tiri un incontro (Combat.pescaIncontro: bestie e briganti, come di persona), metà un evento di viaggio
// (js/data/events_travel.js, per bioma). Mai dentro borghi, villaggi e monasteri (vicinoAiLuoghi).
const EVENTI_VIAGGIO = { strada: 0.10, fuori: 0.15, notte: 0.20, incontro: 0.5 };
let _attesaChiusura = null, _sceltaViaggio = 0;
/** Chiude l'attesa di un evento quando carta e riquadro di combattimento sono chiusi e nessuna scelta è in corso. */
function controllaChiusuraViaggio() {
  if (!_attesaChiusura || cartaCronista.aperta || riquadroCombattimento.aperto || _sceltaViaggio) return;
  const f = _attesaChiusura; _attesaChiusura = null; f();
}
/** Apre un riquadro (apri()) e aspetta che tutto si chiuda. */
function finoAllaChiusura(apri) {
  return new Promise((risolvi) => { _attesaChiusura = risolvi; apri(); setTimeout(controllaChiusuraViaggio, 0); });
}
async function passoDiViaggio(p) {
  const neiLuoghi = vicinoAiLuoghi(p.x, p.z);
  const prima = { scena: scenaAttuale, x: knight.stato.x, z: knight.stato.z };
  // Svenimento o morte hanno spostato il cavaliere (o finito la partita): il cammino si chiude senza Scena d'arrivo.
  const esito = () => (morteAperta || scenaAttuale !== prima.scena || Math.hypot(knight.stato.x - prima.x, knight.stato.z - prima.z) > 1
    ? 'annulla' : undefined);
  if (typeof Incarichi !== 'undefined' && Incarichi.eventoDiViaggio) {
    const r = Incarichi.eventoDiViaggio({ x: p.x, z: p.z, neiLuoghi, raggio: VIAGGIO.METRI_PER_PASSO / 2 + 300, fiume: () => fiumeSullaCarta(p.x, p.z) });
    if (r) {
      await new Promise((risolvi) => Incarichi.mostra(r.ist, r.tid, risolvi));
      return esito();
    }
  }
  if (neiLuoghi || !inStoria()) return undefined;
  // Terra nemica (lotto 6): prima del tiro degli eventi di viaggio; se succede, niente altro in questo Passo.
  const fz = fazioneIn(p.x, p.z);
  if (fz?.terraNemica && Math.random() < EVENTI_NEMICI.perKm * (Knight.isMounted() ? VIAGGIO.METRI_PER_PASSO_CAVALLO : VIAGGIO.METRI_PER_PASSO) / 1000 * fz.moltiplicatoreOstili) {
    const ev = eventoNemico(fz);
    if (ev) { await finoAllaChiusura(() => mostraEventoNemico(ev, fz, () => cartaCronista.chiudi(), p.x, p.z)); return esito(); }
  }
  const E = EVENTI_VIAGGIO;
  if (Math.random() >= (Calendar.eNotte() ? E.notte : p.strada ? E.strada : E.fuori)) return undefined;
  const bioma = biomaIn(p.x, p.z);
  if (incontriAttivi() && Math.random() < E.incontro) {
    const e = Combat.pescaIncontro({ bioma, momento: Combat.momento(Calendar.indiceNelGiorno()),
      veglia: Calendar.inVeglia, primaSangue: Knight.primaSangue, luce: torciaAccesa() });
    if (e) { await finoAllaChiusura(() => apriIncontro(e)); return esito(); }
  }
  const fiumeVicino = () => fiumeSullaCarta(p.x, p.z);   // il ponticello crollato, il guado: solo vicino a un fiume
  const ev = Events._pick((x) => x.kind === 'travel' && (!x.where?.biomes || x.where.biomes.includes(bioma)), { ...contestoEventi(), fiumeVicino });
  if (!ev) return undefined;
  await finoAllaChiusura(() => mostraEventoViaggio(ev, bioma, { fiumeVicino }));
  return esito();
}
/** Un evento di viaggio nella Carta del cronista, sopra la Carta: scelta, effetti (scontri nel riquadro), racconto. */
function mostraEventoViaggio(ev, bioma, extra = null) {
  const ctx = Events._ctx({ ...contestoEventi(), ...extra });
  const titolo = testoDi(ev.title, ctx);
  cartaCronista.mostra({
    titolo,
    testo: testoDi(ev.text, ctx),
    nota: `${Calendar.oraCanonica()} · ${NOMI_BIOMI[bioma] ?? ''} · ${Knight.oro} oro · Forza ${Math.ceil(Knight.forza.cur)}`,
    opzioni: ev.options.filter((o) => !o.mostra || o.mostra(ctx)).map((o) => ({
      testo: testoDi(o.text, ctx), etichetta: typeof o.prereqLabel === 'function' ? o.prereqLabel(ctx) : o.prereqLabel,
      disponibile: !o.prereq || !!o.prereq(ctx),
      scegli: () => scegliEventoViaggio(ev, o, titolo, extra),
    })),
  });
}
async function scegliEventoViaggio(ev, o, titolo, extra = null) {
  _sceltaViaggio++;
  try {
    const prima = istantanea();
    const { righe, combattuto, finita } = await applicaConCombattimenti(o.effects ?? [], { extra });
    Events.markSeen(ev);
    salvaOra();
    if (finita) return;
    const ctx = Events._ctx({ ...contestoEventi(), ...extra });
    const frasi = frasiDi(o, ctx);
    if (!combattuto) await raccontaAzione({ titolo, frasi, prima, dopo: istantanea() });
    cartaCronista.mostra({ titolo, testo: testoDi(o.reply, ctx) ?? '', righe, opzioni: [{ testo: 'Riprendi il cammino', scegli: () => cartaCronista.chiudi() }] });
  } finally {
    _sceltaViaggio--;
    setTimeout(controllaChiusuraViaggio, 0);
  }
}
/** Bioma della cella del punto (m del mondo). */
const biomaIn = (x, z) => carta?.bioma?.[Math.min(carta.rows - 1, Math.max(0, Math.floor(z / carta.cella))) * carta.cols
  + Math.min(carta.cols - 1, Math.max(0, Math.floor(x / carta.cella)))] ?? 1;
/** Notte all'addiaccio durante il cammino: fino a Prima, pasti del giorno, freddo; racconto sopra la Carta. */
async function accampaSullaCarta(p) {
  const prima = istantanea(), forza0 = Knight.forza.cur;
  const passi = Calendar.avanzaFinoA(0);
  Knight.riposaPassi(passi);                    // il cavallo riposa con il salto di tempo (Calendar._riposoCavallo)
  const g = controllaGiornata();
  if (g.digiuno) { Knight.forza.cur = forza0; g.testi.push(SONNO_DIGIUNO); }   // a stomaco vuoto il sonno non ristora
  const notte = Knight.notteAllAperto({ fuoco: false, freddo: FUOCO.freddi.has(biomaIn(p.x, p.z)) });
  salvaOra();
  const frasi = ['Lasci la strada per un riparo: un fosso, una macchia, un muretto a secco.', 'Ti avvolgi nel mantello e la notte passa lenta.',
    ...notte, ...g.testi, 'All\'alba riprendi il cammino.'];
  const fatto = await raccontaAzione({ titolo: 'La notte per strada', frasi, prima, dopo: istantanea() });
  if (fatto) cartaCronista.chiudi();
}
/** Fine del cammino: all'arrivo o dove ci si ferma, la Scena in quel punto; poi il racconto del viaggio. */
async function fineCammino({ tipo, v, pos }) {
  const prima = _primaDelViaggio ?? istantanea();
  _primaDelViaggio = null;
  cartaVista.chiudi();
  if (tipo === 'arrivo') await entraNellArrivo(v);
  else {
    const centro = { cx: Math.round(pos.x), cz: Math.round(pos.z) };
    await caricaScena({ tipo: 'mondo', ...centro });
    const p = puntoLibero(0, 0);
    posizionaCavaliere(p.x, p.z, pos.direzione);
    scriviIndirizzo();
    salvaOra();
  }
  const dove = v.meta.punto ? null : v.meta.nome;
  const elenco = v.percorso.navi?.length ? FRASI_BARCA : v.percorso.metriStrada >= v.percorso.metri / 2 ? FRASI_VIAGGIO : FRASI_FUORI_STRADA;
  const frasi = elenco[(Math.random() * elenco.length) | 0].concat(tipo !== 'arrivo' ? 'Ti fermi lungo il cammino.'
    : dove ? `Arrivi presso ${dove}.` : 'Arrivi dove volevi.');
  raccontaAzione({ titolo: tipo !== 'arrivo' ? 'Una sosta per strada' : dove ? `Fino a ${dove}` : 'In viaggio', frasi, prima, dopo: istantanea() })
    .then((f) => { if (f) cartaCronista.chiudi(); });
}
/**
 * Il punto più vicino a (x, z) della Scena dove si può stare: fuori dall'acqua, pendenza da camminare (≤ 30°, sotto il
 * limite di 40° del cavaliere), lontano da muri, case e recinti (ostacoli); entro ~60 m.
 */
function puntoLibero(x, z) {
  const libero = (a, b) => {
    const y = suolo.getHeight(a, b);
    return !ostacoli.some((o) => o !== cavallo && (() => { const q = o.spingiFuori(a, b, 0.8, y, 0.8); return q && Math.hypot(q.x - a, q.z - b) > 1e-3; })());
  };
  const ok = (a, b) => Math.max(Math.abs(a), Math.abs(b)) < suolo.half - 5 && suolo.percorribile(a, b) && suolo.getSlope(a, b) <= 30
    && libero(a, b);
  if (ok(x, z)) return { x, z };
  for (let r = 4; r <= 60; r += 4) {
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (ok(px, pz)) return { x: px, z: pz };
    }
  }
  return { x, z };
}

/**
 * SOLO per le prove (clic sulla minimappa allargata): porta il cavaliere nel punto (x, z) del mondo. Dentro il blocco
 * disegnato lo sposta e basta; fuori carica la Scena centrata lì, come un clic sulla Carta.
 */
async function vaiA(x, z) {
  if (!nelMondo() || percorso) return;
  const lx = x - scenaAttuale.cx, lz = z - scenaAttuale.cz, half = terrain.size / 2;
  if (Math.max(Math.abs(lx), Math.abs(lz)) < half - 5) {
    if (!suolo.percorribile(lx, lz)) { messaggio('Lì c\'è acqua troppo profonda.', 2500); return; }
    posizionaCavaliere(lx - scostamento.x, lz - scostamento.z, knight.stato.direzione);
    salvaOra();
    return;
  }
  if (quotaFinale(carta, x, z) < -PROFONDITA_GUADO) { messaggio('Lì c\'è il mare.', 2500); return; }
  await entraDallaCarta(carta, x / carta.cella, z / carta.cella);
}

const TASTI_MOVIMENTO = {
  avanti:   ['KeyW', 'ArrowUp'],
  indietro: ['KeyS', 'ArrowDown'],
  sinistra: ['KeyA', 'ArrowLeft'],
  destra:   ['KeyD', 'ArrowRight'],
  corsa:    ['ShiftLeft', 'ShiftRight'],
};
// Interruttore della camminata: Ctrl (premi e rilascia). Attenzione: Ctrl+W chiude la scheda del browser
// e la pagina non può impedirlo; chi usa WASD deve premere Ctrl da solo.
const TASTI_CAMMINATA = ['ControlLeft', 'ControlRight'];
let camminata = false;
const indicatoreAndatura = document.createElement('div');
indicatoreAndatura.className = 'andatura';
indicatoreAndatura.hidden = true;
document.getElementById('hud').appendChild(indicatoreAndatura);
const sfinito = () => Knight.forza.cur <= 0;   // a Forza 0 niente corsa né scatto

function aggiornaIndicatoreAndatura() {
  const testo = Knight.inSella ? (camminata ? 'Passo (Ctrl per il trotto)' : '')
    : sfinito() ? 'Sfinito: solo camminata (R per accamparti)'
    : camminata ? 'Camminata (Ctrl per la corsetta)' : '';
  imposta('andatura', (v) => {
    indicatoreAndatura.textContent = v;
    indicatoreAndatura.hidden = !v;
    indicatoreAndatura.classList.toggle('sfinito', sfinito());
  }, testo);
}
// Legenda dei comandi in basso a sinistra: a gruppi, tasto e azione (H la riduce a una riga e la riapre).
const LEGENDA = () => [
  ['A piedi', [['W A S D', 'muovi'], ['Shift', 'scatto'], ['Ctrl', 'camminata sì/no'], ['Spazio', 'scavalca'], ['R', 'riposa · dormi']]],
  ['In sella', [['E', 'monta · smonta'], ['W', 'trotto'], ['Shift', 'galoppo'], ['Ctrl', 'passo sì/no'], ['F', 'fischia il cavallo'], ['Q', 'lato della camera']]],
  ['Azioni', [['E', 'parla · entra'], ['L', 'torcia'], ...(inStoria() ? [['T', 'attendi']] : []), ['I', 'diario'], ['J', 'scrittoio'], ['M', 'Carta'], ['P', 'pausa']]],
  ['Vista', [['mouse', 'trascina: gira'], ['rotella', 'distanza'], ['C', 'camera libera'], ['N', 'minimappa'], ['+ −', 'zoom minimappa']]],
  ['Sistema', [['U', 'musica'], ['F2', 'qualità'], ['F3', 'info'], ['F8', 'menu'],
    ...(inStoria() ? [] : [['T', 'avanza'], ['K', 'combattimento']])]],
];
let _legenda = null;
function creaLegenda() {
  _legenda = avvisoHud('', 'aiuto');
  _legenda.innerHTML = `<div class="gruppi">${LEGENDA().map(([g, righe]) => `<div class="gruppo"><div class="tg">${g}</div>`
    + righe.map(([t, a]) => `<div class="r"><kbd>${t}</kbd><span>${a}</span></div>`).join('') + '</div>').join('')}</div>`
    + `<div class="piede"><span class="chiudi">▾ nascondi (H)</span> · modalità ${inStoria() ? 'Storia' : 'Libera'}</div>`
    + '<div class="ridotta">▸ Comandi (H)</div>';
  // Si apre e si chiude anche col clic (sulla riga ridotta o su «nascondi»)
  _legenda.addEventListener('click', (e) => {
    if (e.target.closest('.chiudi, .ridotta')) impostaLegenda(!_legenda.classList.contains('chiusa'));
  });
  let ridotta = false;
  try { ridotta = localStorage.getItem('kd.legendaRidotta') === '1'; } catch { /* niente memoria: aperta */ }
  impostaLegenda(ridotta);
}
function impostaLegenda(ridotta) {
  if (!_legenda) return;
  _legenda.classList.toggle('chiusa', ridotta);
  try { localStorage.setItem('kd.legendaRidotta', ridotta ? '1' : '0'); } catch { /* pazienza */ }
  // la meridiana sta sopra la legenda
  document.documentElement.style.setProperty('--legenda', `${_legenda.offsetHeight + 16}px`);
}
window.addEventListener('resize', () => impostaLegenda(_legenda?.classList.contains('chiusa')));

// Cavallo (milestone Cavallo, passo 2): F fischia; se è rimasto indietro (bloccato o oltre ~60 m) un avviso lo dice.
const _frustum = new THREE.Frustum(), _mVista = new THREE.Matrix4(), _sfera = new THREE.Sphere();
function inVista(x, y, z) {
  camera.updateMatrixWorld();
  _mVista.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_mVista);
  _sfera.center.set(x, y + 1.1, z);
  _sfera.radius = 1.6;
  return _frustum.intersectsSphere(_sfera);
}
const FISCHIO = {
  qui: 'Fischi: il cavallo alza la testa.',
  arriva: 'Fischi: il cavallo arriva.',
  ricompare: 'Fischi: poco dopo senti gli zoccoli alle tue spalle.',
  nessunPosto: 'Fischi, ma il cavallo non può arrivare fin qui.',
};
function fischia() {
  if (!cavallo) { messaggio('Non hai un cavallo.', 2500); return; }
  if (cronista || inPausa || percorso || Knight.inSella || sella.passaggio) return;
  messaggio(FISCHIO[cavallo.fischia(knight.stato, inVista)], 3000);
}
// In sella (milestone Cavallo, passo 3): E monta (entro ~3 m dal cavallo) e smonta (quasi fermi, con un punto libero
// accanto); ~0,6 s di passaggio dalla staffa alla sella. Camera più alta e più lontana, con una transizione morbida.
// Andature: Ctrl passo, normale trotto, Shift galoppo; ogni andatura consuma il vigore del cavallo (Knight.consumaVigoreMetri).
const SELLA = { distanza: 3, durata: 0.6, perno: 2.6, lontano: 6.5 / 4.2 };
const sella = { passaggio: null, scalaCam: 1, base: null, tAvviso: 0 };   // passaggio: { t, verso: 1 monta | -1 smonta, terra }
const SELLA_FERMO = { avanti: 0, gira: 0, giroMouse: 0, corsa: false, camminata: false };
function cavalloVicino() {
  const k = knight.stato, c = cavallo.stato;
  return Math.hypot(k.x - c.x, k.z - c.z) < SELLA.distanza;
}
function montaOSmonta() {
  if (Knight.inSella) smonta();
  else {
    sella.passaggio = { t: 0, verso: 1, terra: { x: knight.stato.x, z: knight.stato.z } };
    Object.assign(cavallo.stato, { velocita: 0, modo: 'segue', richiamato: false });
    Knight.inSella = true;
  }
}
function smonta() {
  if (Math.abs(cavallo.stato.velocita) > 0.6) { messaggio('Fermati per smontare.', 2500); return; }
  const terra = postoPerSmontare();
  if (!terra) { messaggio('Qui non c\'è posto per smontare: spostati un poco.', 3000); return; }
  sella.passaggio = { t: 1, verso: -1, terra };
}
/** Punto libero accanto al cavallo per mettere piede a terra (a sinistra, a destra, un poco indietro…), o null. */
function postoPerSmontare() {
  const c = cavallo.stato, sd = Math.sin(c.direzione), cd = Math.cos(c.direzione);
  for (const [lx, lz] of [[1.05, 0], [-1.05, 0], [1.05, -0.6], [-1.05, -0.6], [1.5, 0], [-1.5, 0], [0, -1.9]]) {
    const x = c.x + lx * cd + lz * sd, z = c.z - lx * sd + lz * cd, y = suolo.getHeight(x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) > suolo.half - 3 || !suolo.percorribile(x, z) || suolo.getSlope(x, z) > 35) continue;
    if (Math.abs(y - suolo.getHeight(c.x, c.z)) > 0.8) continue;
    if (ostacoli.some((o) => { const q = o.spingiFuori(x, z, 0.4, y, 0.4); return q && Math.hypot(q.x - x, q.z - z) > 1e-3; })) continue;
    return { x, z };
  }
  return null;
}
/** Un fotogramma in sella (o nel passaggio): il cavallo guidato porta il cavaliere. */
function guidaInSella(dt) {
  const P = sella.passaggio;
  const input = leggiInput();
  if (P) {                                   // durante il passaggio i comandi aspettano
    P.t = THREE.MathUtils.clamp(P.t + P.verso * dt / SELLA.durata, 0, 1);
    cavallo.update(dt, null, SELLA_FERMO);
    knight.aggiornaSella(dt, cavallo.sella(), P.t, P.terra);
    cavallo.aggiornaRedini(P.t >= 1 ? knight.mani(_mani) : null);
    if (P.verso > 0 && P.t >= 1) sella.passaggio = null;
    if (P.verso < 0 && P.t <= 0) {
      sella.passaggio = null;
      Knight.inSella = false;
      knight.update(0, SELLA_FERMO);
      _prec.x = knight.stato.x; _prec.y = knight.stato.y; _prec.z = knight.stato.z;
    }
    return;
  }
  // In sella a Forza 0 si va ancora al trotto (la fatica la fa il cavallo), ma niente galoppo
  input.camminata = camminata;
  input.corsa = premuto('corsa');
  // Cavallo sfiancato (vigore 0): solo il passo; il cavaliere sfinito: niente galoppo
  const sfiancato = Knight.isHorseTired();
  if (sfiancato) input.camminata = true;
  input.senzaGaloppo = sfiancato || sfinito();
  if (input.avanti > 0 && (sfiancato ? !camminata || input.corsa : input.corsa && input.senzaGaloppo) && performance.now() > sella.tAvviso) {
    messaggio(sfiancato ? 'Il cavallo è sfiancato: solo al passo finché non riposa (fermati).' : 'Sei sfinito: niente galoppo.', 3000);
    sella.tAvviso = performance.now() + 8000;
  }
  cavallo.update(dt, null, input);
  knight.aggiornaSella(dt, cavallo.sella());
  cavallo.aggiornaRedini(knight.mani(_mani));    // le redini vanno alle mani, appena posate
}
const _mani = [new THREE.Vector3(), new THREE.Vector3()];
/** Camera: perno più alto e distanza più lunga in sella; la rotella resta libera (si scala la sua distanza). */
// Camera che segue l'andatura (approvato dall'utente il 28/11): in sella gira attorno al perno verso un lato (o resta
// dritta alle spalle, vista centrale; Q la cambia), più al trotto e al galoppo, e al galoppo si allontana e allarga un poco il campo visivo. Valori per
// [fermo e passo, trotto, galoppo]; si passa dall'uno all'altro con la velocità del cavallo, smorzata.
const CAMERA_ANDATURA = { angolo: [10, 15, 19], aggiunta: [0, 1, 2], fov: [0, 3, 6] };   // gradi, m, gradi
// Vista centrale (richiesta dell'utente, 18/12/2026): dritta alle spalle del cavallo, la camera più alta di `sopra` m
// perché il cavaliere non copra la strada davanti. Q: centro → destra → sinistra; si parte dal centro (VISTA_SELLA.prima).
const VISTA_SELLA = { prima: 'centro', sopra: 0.6, giro: ['centro', 'destra', 'sinistra'],
  lato: { centro: 0, destra: 1, sinistra: -1 }, nome: { centro: 'centrale', destra: 'a destra', sinistra: 'a sinistra' } };
const vistaSalvata = () => {
  try { const v = localStorage.getItem('kd.vistaSella'); return VISTA_SELLA.giro.includes(v) ? v : VISTA_SELLA.prima; }
  catch { return VISTA_SELLA.prima; }
};
const camAnda = { vista: vistaSalvata(), latoS: null, centroS: null, sella: 0, k: 0, fov: null, spalla: null };
function cambiaLatoCamera() {
  const g = VISTA_SELLA.giro;
  camAnda.vista = g[(g.indexOf(camAnda.vista) + 1) % g.length];
  try { localStorage.setItem('kd.vistaSella', camAnda.vista); } catch { /* resta per questa partita */ }
  messaggio(`Camera in sella: ${VISTA_SELLA.nome[camAnda.vista]} (Q per cambiarla).`, 2500);
}
function cameraAndatura(dt, su) {
  if (camAnda.fov === null) { camAnda.fov = camera.fov; camAnda.spalla = cam.cfg.spalla; }
  const v = su && cavallo ? cavallo.stato.velEffettiva : 0;
  const S = cavallo?.cfg.sella.vel ?? { passo: 2.8, trotto: 9, galoppo: 18 };
  const obiettivo = THREE.MathUtils.clamp((v - S.passo) / (S.trotto - S.passo), 0, 1)
    + THREE.MathUtils.clamp((v - S.trotto) / (S.galoppo - S.trotto), 0, 1);
  camAnda.sella += ((su ? 1 : 0) - camAnda.sella) * (1 - Math.exp(-3.5 * dt));
  camAnda.k += (obiettivo - camAnda.k) * (1 - Math.exp(-1.2 * dt));   // ~2 s per cambiare inquadratura
  const val = (a) => (camAnda.k < 1 ? a[0] + (a[1] - a[0]) * camAnda.k : a[1] + (a[2] - a[1]) * (camAnda.k - 1));
  const s = camAnda.sella;
  // Cambio di vista morbido (~0,5 s): lato da −1 a 1, quanto è centrale da 0 a 1
  const lato = VISTA_SELLA.lato[camAnda.vista], centro = lato === 0 ? 1 : 0, rv = 1 - Math.exp(-6 * dt);
  camAnda.latoS = camAnda.latoS === null ? lato : camAnda.latoS + (lato - camAnda.latoS) * rv;
  camAnda.centroS = camAnda.centroS === null ? centro : camAnda.centroS + (centro - camAnda.centroS) * rv;
  cam.cfg.angolo = s * camAnda.latoS * val(CAMERA_ANDATURA.angolo) * Math.PI / 180;
  cam.cfg.sopra = s * camAnda.centroS * VISTA_SELLA.sopra;
  cam.cfg.spalla = camAnda.spalla * (1 - s);           // in sella il lato lo dà l'angolo, non la spalla
  cam.cfg.aggiunta = s * val(CAMERA_ANDATURA.aggiunta);
  const fov = camAnda.fov + s * val(CAMERA_ANDATURA.fov);
  if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
function aggiornaCameraSella(dt) {
  if (!cam) return;
  if (!sella.base) sella.base = { perno: cam.cfg.altezzaPerno, max: cam.cfg.distanzaMax };
  const su = Knight.inSella && !(sella.passaggio && sella.passaggio.verso < 0);
  cameraAndatura(dt, su);
  const obiettivo = su ? SELLA.lontano : 1;
  if (Math.abs(obiettivo - sella.scalaCam) < 1e-4) return;
  const nuova = sella.scalaCam + (obiettivo - sella.scalaCam) * (1 - Math.exp(-3.5 * dt));
  const w = (nuova - 1) / (SELLA.lontano - 1);
  cam.cfg.distanzaMax = sella.base.max * nuova;
  cam.cfg.distanza = Math.min(cam.cfg.distanza * nuova / sella.scalaCam, cam.cfg.distanzaMax);
  cam.cfg.altezzaPerno = sella.base.perno + (SELLA.perno - sella.base.perno) * w;
  sella.scalaCam = Math.abs(obiettivo - nuova) < 1e-3 ? obiettivo : nuova;
}
let _avvisoCavallo = null;
function avvisoCavallo() {
  const mostra = !!(cavallo && cavallo.indietro && cavallo.stato.distanza > 15 && !percorso && !cronista);
  if (!mostra && !_avvisoCavallo) return;
  if (!_avvisoCavallo) { _avvisoCavallo = avvisoHud('Il cavallo è rimasto indietro (F: fischia)', 'messaggio'); _avvisoCavallo.style.top = '116px'; }
  _avvisoCavallo.hidden = !mostra;
}
const premuto = (azione) => TASTI_MOVIMENTO[azione].some((k) => tasti.has(k));

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;      // si sta scrivendo (es. il seme della Carta)
  if (riquadroCombattimento.aperto) { if (!e.repeat) riquadroCombattimento.tasto(e); return; }   // scontro in corso
  if (morteAperta) return;
  // M: la Carta. In Storia in modalità di gioco (nebbia della conoscenza, solo mappa e legenda, niente clic che
  // sposta); in Libera la Carta di sviluppo. Mentre è aperta il gioco è fermo; M o Esc la chiudono.
  // In viaggio sulla Carta (G2, passo 2): la Carta resta aperta; scelte nel riquadro, racconti, Spazio/+/−/Invio.
  if (camminoCarta.attivo) {
    if (cartaViaggio.aperta) { if (!e.repeat) cartaViaggio.tasto(e); }
    else if (cartaCronista.aperta) { if (!e.repeat) cartaCronista.tasto(e); }
    else camminoCarta.tasto(e);
    return;
  }
  if (e.code === 'KeyM' && !e.repeat) { if (!cronista) cartaVista.alterna(); return; }
  if (cartaViaggio.aperta) { if (!e.repeat) cartaViaggio.tasto(e); return; }   // riquadro del viaggio (anche sopra la Carta)
  if (cartaVista.aperta && e.code === 'Escape') { cartaVista.chiudi(); return; }
  if (cartaVista.aperta && e.code === 'KeyP' && !e.repeat) { cartaVista.politica(); return; }   // G3: Carta politica
  if (cartaVista.aperta) return;
  if (cronista) {                                        // Carta del cronista aperta: scelte con 1–9, Esc o E per uscire
    if (e.repeat) return;
    if (scrittoio.aperto) { scrittoio.tasto(e); return; }
    if (diario.aperto) { diario.tasto(e); return; }
    if (!cartaCronista.tasto(e) && e.code === PORTA.tasto) chiudiCronista();
    return;
  }
  if (e.code === 'KeyJ' && !e.repeat && knight) { scrittoio.apri(); return; }
  if (e.code === 'KeyI' && !e.repeat && knight) { diario.apri('zaino'); return; }
  if (e.code === 'KeyK' && !e.repeat && knight) { mostraProvaCombattimento(); return; }   // G1 passo 4: solo Libera
  if (e.code === 'KeyU' && !e.repeat) { messaggio(musica.alterna() ? 'Musica accesa (U per spegnerla).' : 'Musica spenta (U per riaccenderla).'); return; }
  if (e.code === 'KeyF' && !e.repeat && knight) { fischia(); return; }
  if (e.code === 'KeyH' && !e.repeat) { impostaLegenda(!_legenda?.classList.contains('chiusa')); return; }
  if (e.code === 'KeyQ' && !e.repeat && knight) { cambiaLatoCamera(); return; }
  if (e.code === PORTA.tasto && !e.repeat) {
    const azione = AZIONI_TASTO.find((a) => a.pronta());
    if (azione) { azione.esegui(); return; }
  }
  if (e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) scavalcaRichiesto = true; }
  tasti.add(e.code);
  if (e.code === 'KeyC' && !e.repeat && knight) cambiaModoCamera();
  if (e.code === 'KeyN' && !e.repeat) minimappa.alterna();
  // Zoom della minimappa: per carattere (sulla tastiera italiana + e − non hanno i codici di quella americana).
  if ((e.key === '+' || e.code === 'NumpadAdd') && !e.repeat) minimappa.zoom(-1);
  if ((e.key === '-' || e.code === 'NumpadSubtract') && !e.repeat) minimappa.zoom(1);
  if (TASTI_CAMMINATA.includes(e.code) && !e.repeat) camminata = !camminata;
  if (e.code === 'KeyR' && !e.repeat) riposa();
  if (e.code === 'KeyL' && !e.repeat) luceTorcia();
  if (e.code === 'KeyT' && !e.repeat) { if (inStoria()) tastoAttesa(); else avanza(); }   // Storia: Attendi; Libera: Avanza (sviluppo)
  if (e.code === 'KeyP' && !e.repeat) cambiaPausa();
  if (e.code === 'KeyV' && !e.repeat && vegetazione) {
    vegetazioneVisibile = !vegetazioneVisibile;
    vegetazione.oggetto.visible = vegetazioneVisibile;
    if (!vegetazioneVisibile) vegetazione.nascondiOmbre();
  }
  if (e.code === 'F8' && !e.repeat) {
    e.preventDefault();
    tornaAlMenu();
  }
});
window.addEventListener('keyup', (e) => tasti.delete(e.code));
window.addEventListener('blur', () => tasti.clear());   // niente tasti "incollati" cambiando finestra

const _input = { avanti: 0, gira: 0, giroMouse: 0, corsa: false, camminata: false, scavalca: false };
function leggiInput() {
  _input.avanti = (premuto('avanti') ? 1 : 0) - (premuto('indietro') ? 1 : 0);
  _input.gira = (premuto('destra') ? 1 : 0) - (premuto('sinistra') ? 1 : 0);
  _input.giroMouse = cam.prendiGiroMouse();
  _input.corsa = premuto('corsa') && !sfinito();
  _input.camminata = camminata || sfinito();
  _input.scavalca = scavalcaRichiesto;
  scavalcaRichiesto = false;
  return _input;
}

// ─── Resize ─────────────────────────────────────────────────────────────
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

// ─── Pannello F3: FPS + quota e pendenza sotto il cursore ───────────────
const fpsEl = document.getElementById('fps');
const FPS_INTERVALLO_MS = 500;             // ogni quanto aggiornare il valore mostrato
let fpsFrame = 0;
let fpsT0 = performance.now();
let rigaFps = '… FPS';
fpsEl.textContent = rigaFps;

window.addEventListener('keydown', (e) => {
  if (e.code === 'F3') {
    e.preventDefault();                    // in alcuni browser F3 apre la ricerca
    fpsEl.hidden = !fpsEl.hidden;
  } else if (e.code === 'F4' && !fpsEl.hidden) {
    e.preventDefault();
    applicaProva((provaPrestazioni + 1) % PROVE_PRESTAZIONI.length);
  } else if (e.code === 'F2') {
    e.preventDefault();
    qualita.successiva();
    messaggio(`Qualità ${qualita.nome} (F2 per cambiare)`);
  } else if (e.code === 'F9' && !fpsEl.hidden) {
    e.preventDefault();
    avviaPercorso();
  }
});

// ─── Prova prestazioni (F4 con il pannello F3 aperto) ───────────────────
// Spegne un pezzo alla volta per vedere, sulla scheda video vera, dove si perdono gli FPS (in headless il rendering
// è software e non fa testo). Solo diagnostica: non cambia nulla finché non si preme F4.
const PROVE_PRESTAZIONI = ['normale', 'misura per gruppi', 'suolo semplice (senza colore per pixel)',
  'senza vegetazione', 'senza orizzonte', 'senza rocche', 'risoluzione ×0,6'];
let provaPrestazioni = 0;
const _materialiSuolo = new Map();
function applicaProva(n) {
  for (const [m, mat] of _materialiSuolo) { m.material.dispose(); m.material = mat; }
  _materialiSuolo.clear();
  const rocchePresenti = [castle, ...rocche].filter(Boolean).map((r) => r.object);
  for (const o of [vegetazione?.oggetto, orizzonte?.oggetto, ...rocchePresenti]) if (o) o.visible = true;
  qualita.azzeraAdattiva();
  provaPrestazioni = n;
  switch (n) {
    case 1: break;                         // «misura per gruppi»: cambia solo il modo di disegno (frame)
    case 2:
      scene.traverse((c) => {
        if (c.isMesh && c.material?.customProgramCacheKey?.() === 'suolo-mondo') {
          _materialiSuolo.set(c, c.material);
          c.material = new THREE.MeshLambertMaterial({ vertexColors: true });
        }
      });
      break;
    case 3: if (vegetazione) vegetazione.oggetto.visible = false; break;
    case 4: if (orizzonte) orizzonte.oggetto.visible = false; break;
    case 5: for (const o of rocchePresenti) o.visible = false; break;
    case 6: renderer.setPixelRatio(qualita.scala * 0.6); break;
  }
}

/**
 * Gruppo di un oggetto disegnabile per il profilatore (null = «resto»). La vegetazione si divide per tipo di mesh
 * (sagome lontane, sagome nel blocco, erba, resto) dal nome, ovunque sia appesa.
 */
const _sguardoVeg = new THREE.Vector3();   // direzione dello sguardo per l'erba corta (vegetazione.aggiorna)
// Ombre vere: chi proietta e chi riceve. Si guarda ogni secondo (le Scene e i blocchi arrivano a pezzi); ogni mesh una
// volta sola. Niente ombre da materiali senza luce (fiamme, aloni) né trasparenti, né dalle ombre finte («ombra-…»).
const _segnatiOmbra = new WeakSet();
let _tSegnaOmbre = 0;
// Mappa d'ombra: three.js disegna tutti gli oggetti con un solo materiale di profondità; passando da una mesh normale a
// una InstancedMesh (con o senza colore per istanza) ne ricalcola il programma a ogni passaggio, con memoria da
// liberare. Le InstancedMesh hanno il loro (docs/PRESTAZIONI.md, «Programmi ricalcolati»).
const _profIstanze = [new THREE.MeshDepthMaterial(), new THREE.MeshDepthMaterial()];
function profonditaIstanze(o) {
  if (o.isInstancedMesh && !o.customDepthMaterial) o.customDepthMaterial = _profIstanze[o.instanceColor ? 1 : 0];
}
function segnaOmbre(now) {
  if (!renderer.shadowMap.enabled || now - _tSegnaOmbre < 1000) return;
  _tSegnaOmbre = now;
  const segna = (radice, riceve) => radice?.traverse((o) => {
    if (!o.isMesh || _segnatiOmbra.has(o)) return;
    _segnatiOmbra.add(o);
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if ((o.name || '').startsWith('ombra') || ms.some((m) => !m || m.isMeshBasicMaterial || m.transparent || m.toneMapped === false)) return;
    o.castShadow = true;
    profonditaIstanze(o);
    _ombraDaRifare = true;
    if (riceve) o.receiveShadow = true;
  });
  for (const r of rocche) segna(r.object, true);
  for (const v of villaggi) segna(v.object, true);
  segna(campagna?.object, true); segna(castle?.object, true); segna(esempi?.r.object, true);
  // Le cose che si muovono non proiettano (persone dal 13/12/2026, poi cavaliere, cavallo, carri e seguito, che hanno
  // l'ombra a disco): la mappa si ridisegna solo quando serve (OMBRE_SOLE).
  vegetazione?.oggetto?.traverse((o) => {
    if (!o.isMesh || _segnatiOmbra.has(o)) return;
    _segnatiOmbra.add(o);
    const m = (o.name || '').match(/^vegetazione-(.+)-(\d+)-\d+$/);
    if (m && +m[2] <= OMBRE_SOLE.vegetazioneFino && !/sagome|erba|felce|ciottolo/.test(m[1])) { o.castShadow = true; profonditaIstanze(o); _ombraDaRifare = true; }
  });
  if (terrain?.mesh && !_segnatiOmbra.has(terrain.mesh)) { _segnatiOmbra.add(terrain.mesh); terrain.mesh.receiveShadow = true; }
}
const _ombraT = new THREE.Vector3(), _ombraX = new THREE.Vector3(), _ombraY = new THREE.Vector3(), _ombraZ = new THREE.Vector3();
/** Prima del disegno: forza delle ombre per l'ora e, se serve, quadrato dell'ombra sul cavaliere e mappa da ridisegnare. */
function aggiornaOmbreSole(now) {
  const uni = terrain?.mesh?.material?.userData?.uniformi?.uOmbraVera;
  const d = cieloScena.direzioneSole, giorno = sole.intensity > 0.02 && d.y > OMBRE_SOLE.sfuma[0];
  // Forza delle ombre vere: sale e scende col sole basso (OMBRE_SOLE.sfuma), così all'alba e al tramonto non scattano
  // tutte insieme; con lei sfumano al contrario le ombre finte della vegetazione.
  const forza = renderer.shadowMap.enabled && knight && giorno ? smoothstepOmbre(d.y) : 0;
  sole.shadow.intensity = forza;
  if (uni) uni.value.w = forza;
  // La luce guarda il suo bersaglio (il centro della mappa): la sua posizione va rimessa dietro al bersaglio a ogni
  // fotogramma. cielo.js la mette a 1000 m dall'origine: con il bersaglio lontano dall'origine la direzione del sole
  // cambiava di colpo quando le ombre si fermavano (segnalato dall'utente il 13/12/2026: muri e piani degli edifici che
  // «si rigenerano» all'alba e a Vespri).
  sole.position.copy(sole.target.position).addScaledVector(d, OMBRE_SOLE.distanza);
  sole.updateMatrixWorld();
  if (forza <= 0) { _ombraDaRifare = true; return; }
  segnaOmbre(now);
  const k = knight.stato;
  const lontano = Math.hypot(k.x - _ombraCentro.x, k.z - _ombraCentro.z) > OMBRE_SOLE.passo;
  const girato = _ombraDir.angleTo(d) > OMBRE_SOLE.gradi * Math.PI / 180;
  // Mentre la luce sfuma al passo nuovo (oraDellaLuce) la mappa segue il sole a fotogrammi alterni, poi una volta alla fine.
  const muove = luceInMoto() && (++_fotoLuce & 1) === 0;
  if (muove || _luceMuoveva) _ombraDaRifare = _ombraDaRifare || muove || !luceInMoto();
  _luceMuoveva = luceInMoto();
  if (!_ombraDaRifare && !lontano && !girato) return;
  _ombraDaRifare = false;
  _ombraDir.copy(d);
  _ombraCentro.set(k.x, k.y, k.z);
  const texel = OMBRE_SOLE.lato / sole.shadow.mapSize.x;
  // Base della luce: Z verso il sole, X e Y sul piano della mappa; il centro si arrotonda ai texel su X e Y.
  _ombraZ.copy(d);
  _ombraX.set(0, 1, 0).cross(_ombraZ).normalize();
  _ombraY.copy(_ombraZ).cross(_ombraX);
  _ombraT.set(k.x, k.y, k.z);
  const x = Math.round(_ombraT.dot(_ombraX) / texel) * texel, y = Math.round(_ombraT.dot(_ombraY) / texel) * texel, z = _ombraT.dot(_ombraZ);
  _ombraT.copy(_ombraX).multiplyScalar(x).addScaledVector(_ombraY, y).addScaledVector(_ombraZ, z);
  sole.target.position.copy(_ombraT);
  sole.position.copy(_ombraT).addScaledVector(d, OMBRE_SOLE.distanza);
  sole.target.updateMatrixWorld();
  sole.updateMatrixWorld();
  renderer.shadowMap.needsUpdate = true;
  if (uni) uni.value.set(k.x, k.z, OMBRE_SOLE.lato * 0.45, forza);
}
/** 0 → 1 con l'altezza del sole (componente y della direzione) tra OMBRE_SOLE.sfuma[0] e [1]. */
function smoothstepOmbre(y) { return THREE.MathUtils.smoothstep(y, OMBRE_SOLE.sfuma[0], OMBRE_SOLE.sfuma[1]); }

function gruppoDi(o) {
  const nome = o.name || '';
  if (nome.startsWith('vegetazione')) {
    if (nome.includes('sagome-lontane')) return 'veg. sagome lontane';
    if (nome.includes('sagome')) return 'veg. sagome';
    if (nome.includes('erba')) return 'veg. erba';
    return 'veg. resto';
  }
  let top = o;
  while (top.parent && top.parent !== scene) top = top.parent;
  if ((top.name || '').startsWith('cielo')) return 'cielo';
  if (terrain && top === terrain.mesh) return 'ter. blocco';
  if (orizzonte && top === orizzonte.oggetto) return 'ter. orizzonte';
  if (vegetazione && top === vegetazione.oggetto) return 'veg. resto';
  if ((castle && top === castle.object) || rocche.some((r) => r.object === top) || villaggi.some((r) => r.object === top) || (campagna && top === campagna.object)) return edificioPerMateriale(nome);
  if ((knight && top === knight.object) || (cavallo && top === cavallo.object) || (abitanti && top === abitanti.object)
    || (carri && top === carri.object)) return 'personaggi';
  return null;
}

// ─── Percorso di prova (F9 con F3 aperto, o ?prova nell'indirizzo) ───────
let msCottura = null;                    // ms della cottura del colore del blocco (F3)
let msCotturaOrizzonte = null;           // ms della cottura degli anelli dell'orizzonte (F3)
let msCambioBlocco = null, cambiBlocco = 0;   // M7, passo 9: fotogramma più lungo dell'ultimo cambio di blocco e quanti (F3)
let msTotaleBlocco = null;                // ms dall'inizio della preparazione allo scambio (F3)
let ultimoCambio = null;                  // dettagli dell'ultimo cambio (kd.cambiBlocco)
let tScambio = null;                      // quando è avvenuto lo scambio: il fotogramma dopo misura il disegno che segue
let preparazione = null;                  // { gen, t0, picco } preparazione del blocco nuovo in sottofondo
// Il blocco segue il cavaliere (tappa 2: tutto a pezzi, nessun fotogramma oltre ~25 ms in headless). Con ?blocchi=no
// nell'indirizzo si torna al cavaliere che si ferma al bordo (per confronti).
const SEGUI_BLOCCO = PARAMETRI.get('blocchi') !== 'no';
const MS_PREPARAZIONE = 4;                // ms per fotogramma dati alla preparazione del blocco nuovo
const MS_PEZZO = 2;                       // ms per pezzo chiesti ai generatori a pezzi (vegetazione: ~2 dentro i 4)

/** Mette in scena il blocco preparato: cavaliere, cavallo e camera restano nello stesso punto del mondo. */
function scambiaBlocco(p) {
  const c0 = terrain.meta.centroMondo, k = knight.stato;
  togliScenaAttuale(false);               // il blocco vecchio si libera a pezzi nei fotogrammi seguenti
  applicaMondo(p, true);
  const c1 = terrain.meta.centroMondo;
  scostamento = { x: 0, z: 0 };
  trasla(c0.x - c1.x, c0.z - c1.z, [k, ...(cavallo?.puntiDaTraslare() ?? []), _prec], [camera.position]);
  if (cavallo && !ostacoli.includes(cavallo)) ostacoli.push(cavallo);
  cam?.riattiva();
  cambiBlocco++;
}

/**
 * M7, passo 9 (js/3d/blocchi.js): il blocco si ricentra sul cavaliere quando si avvicina al bordo. Il blocco nuovo si
 * prepara in sottofondo, pochi ms per fotogramma (avanzaBlocco), mentre si continua a giocare su quello attuale; pronto,
 * si scambia. `dove` (facoltativo): punto del mondo { x, z } su cui centrare, subito e tutto in una volta (comando
 * kd.cambiaBlocco per il percorso di prova).
 */
function cambiaBlocco(dove = null) {
  if (!knight || scenaAttuale?.tipo !== 'mondo') return;
  const c0 = terrain.meta.centroMondo, k = knight.stato;
  if (dove) {
    preparazione = null;
    const t0 = performance.now();
    scambiaBlocco(completa(preparaMondo({ tipo: 'mondo', cx: dove.x, cz: dove.z })));
    msCambioBlocco = performance.now() - t0;
    return;
  }
  if (preparazione) return;
  preparazione = { gen: preparaMondo({ tipo: 'mondo', cx: c0.x + k.x, cz: c0.z + k.z }), t0: performance.now(), picco: 0, n: 0, lunghi: [] };
}

/** Un fotogramma di lavoro sul cambio di blocco: un oggetto vecchio da liberare, qualche ms di preparazione. */
function avanzaBlocco() {
  const vecchio = daLiberare.pop();
  if (vecchio) libera(vecchio);
  if (!preparazione) return;
  const t0 = performance.now(), fine = t0 + MS_PREPARAZIONE;
  const P = preparazione;
  if (P.attesa) return;                   // compilazione in parallelo non ancora finita
  let r, t = t0;
  do {
    r = P.gen.next();
    if (typeof r.value?.then === 'function') {
      P.attesa = true;
      r.value.then(() => { P.attesa = false; }, () => { P.attesa = false; });
      r.value = 'compilazione';
    }
    const t1 = performance.now();
    // I pezzi più lunghi, per capire dove spezzare ancora (kd.cambiBlocco.ultimo.lunghi).
    const nome = typeof r.value === 'string' ? r.value : `dopo ${P.ultimo ?? 'inizio'}`;
    if (typeof r.value === 'string') P.ultimo = r.value;
    if (t1 - t > 8) P.lunghi.push(`${nome} ${Math.round(t1 - t)}`);
    P.n++;
    t = t1;
  } while (!r.done && !P.attesa && t < fine);
  if (r.done) {
    scambiaBlocco(r.value);
    P.scambio = performance.now() - t;
  }
  P.picco = Math.max(P.picco, performance.now() - t0);
  if (r.done) {
    msCambioBlocco = P.picco;
    msTotaleBlocco = performance.now() - P.t0;
    ultimoCambio = { picco: P.picco, totale: msTotaleBlocco, pezzi: P.n, lunghi: P.lunghi, scambio: P.scambio };
    tScambio = performance.now();
    preparazione = null;
  }
}
let percorso = null;
let percorsoNormale = null;               // istantanea alla fine del giro normale
let partenzaGiro = null;                  // m del mondo: dove parte il cavaliere (riquadro finale)
let provaAutomatica = PROVA_PRESTAZIONI;
let attesaProva = 0;
function avviaPercorso() {
  if (!knight || percorso) return;
  qualita.azzeraAdattiva();               // misure confrontabili: risoluzione piena del preset, ferma durante il giro
  if (modoCamera === 'libera') cambiaModoCamera();
  const vuoleSella = PARAMETRI.has('sella') && cavallo;
  if (vuoleSella && !Knight.inSella) {       // &sella: in sella subito, sul posto del cavallo
    Knight.inSella = true;
    sella.passaggio = null;
    knight.aggiornaSella(0, cavallo.sella());
  }
  const k = knight.stato, m = terrain?.meta?.centroMondo;
  partenzaGiro = m ? { x: Math.round(m.x + k.x), z: Math.round(m.z + k.z) } : null;
  percorso = creaPercorso({ x: k.x, y: k.y, z: k.z, direzione: k.direzione },
    { maxFotogramma: PARAMETRI.has('lento') ? Infinity : undefined, sella: Knight.inSella });
  percorsoNormale = null;
  profilatore.azzera();
  fpsEl.hidden = false;
  messaggio('Percorso di prova: circa 35 secondi, non toccare nulla.', 6000);
}
const fmtMs = (m) => (m ? `${fmt(m.media, 1)} ms (picco ${fmt(m.max, 1)})` : 'n/d');
// Coordinate effettive del giro (m del mondo, partenza del cavaliere): le misure si confrontano solo a parità di punto.
function puntoDelGiro() {
  if (scenaAttuale?.tipo !== 'mondo' || !partenzaGiro) return [];
  const { x, z } = partenzaGiro;
  return [`punto del giro: ${x}, ${z}${PUNTO_PROVA ? ` (&punto=${PUNTO_PROVA})` : ''} · per rifarlo qui: ?seme=${carta?.seme}&prova&centro=${x},${z}`,
    avvisoPuntoProva];
}
// Budget del giro: quello dei borghi se il giro parte entro RAGGIO_BORGO dal centro di una rocca (docs/PRESTAZIONI.md).
function budgetDelGiro() {
  if (!partenzaGiro || !carta?.luoghi) return BUDGET_GPU;
  const { x, z } = partenzaGiro;
  return rocche.some((r) => r.luogo && Math.hypot(r.luogo.x - x, r.luogo.z - z) < RAGGIO_BORGO) ? BUDGET_GPU_BORGO : BUDGET_GPU;
}
function fineDelPercorso() {
  const st = percorso.statistiche();
  if (percorso.interrotto || !st) {
    const s = percorso.interrotto;
    percorso = null;
    messaggio(`Percorso di prova interrotto${s ? `: il browser si è fermato per ${fmt(s, 0)} s` : ''} (finestra nascosta`
      + ' o ridotta a icona?). Rifallo con F9 lasciando la finestra in primo piano.', 10000);
    return;
  }
  const P = profilatore.info, buf = renderer.getDrawingBufferSize(_dimBuffer);
  const B = budgetDelGiro();
  const righe = [
    `Knight Dawn — percorso di prova (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`,
    `scheda: ${P.scheda}`,
    `timer GPU: ${P.timerGPU ? 'sì' : 'no'} · profondità invertita possibile: ${P.clipControl ? 'sì' : 'no'}`
      + ` · MSAA ${P.campioniMSAA}× · profondità: ${P.profonditaLog ? 'logaritmica' : P.profonditaInvertita ? 'invertita' : 'normale'}`
      + ` · ${buf.x}×${buf.y} pixel`,
    `qualità: ${qualita.nome} · risoluzione ×${fmt(qualita.scala, 2)}`,
    ...puntoDelGiro(),
    `scena: ${scenaAttuale?.tipo === 'mondo' ? `seme ${carta?.seme}, centro ${scenaAttuale.cx}, ${scenaAttuale.cz}` : scenaAttuale?.tipo}`
      + ` · cavallo: ${!cavallo ? 'nessuno' : Knight.inSella ? 'in sella' : 'a piedi'}`
      + ` · vegetazione ${vegetazioneVisibile ? 'accesa' : 'spenta'}`,
    st ? `FPS medio ${fmt(st.fps, 1)} (${fmt(st.msMedio, 1)} ms) · 1% peggiori ${fmt(st.fps1, 1)} FPS`
      + ` · fotogramma peggiore ${fmt(st.msPeggiore, 1)} ms · ${st.fotogrammi} fotogrammi` : 'FPS: n/d',
    st && Number.isFinite(st.cpuMedia) ? `CPU per fotogramma (logica + invio): media ${fmt(st.cpuMedia, 1)} ms · 1% peggiori`
      + ` ${fmt(st.cpu99, 1)} ms · massimo ${fmt(st.cpuMax, 1)} ms` : 'CPU: n/d',
    ...(st?.parti?.length ? ['CPU per parte (media · 1% peggiori · massimo, ms):',
      ...st.parti.map((p) => `  ${p.nome}: ${fmt(p.media, 2)} · ${fmt(p.p99, 1)} · ${fmt(p.max, 1)}`)] : []),
    st?.lunghi ? `compiti lunghi fuori dal fotogramma (> 50 ms): ${st.lunghi.n} · il più lungo ${fmt(st.lunghi.max)} ms`
      + (st.lunghi.n ? ` a ${fmt(st.lunghi.t, 1)} s` : '') : '',
    ...(st?.picchi?.length ? ['fotogrammi più lenti per il processore (secondo del giro · ms · nuovi in quel fotogramma):',
      ...st.picchi.map((p) => `  ${fmt(p.t, 1)} s · ${fmt(p.ms, 1)} ms · ` + (p.d ? `programmi ${p.d.programmi}, texture`
        + ` ${p.d.texture}, geometrie ${p.d.geometrie}` : 'n/d'))] : []),
    `GPU totale: ${fmtMs(percorsoNormale?.totale)} · budget ${fmt(BUDGET_GPU.totale, 1)} ms`,
    `chiamate ${percorsoNormale?.calls ?? 'n/d'} · ${fmt((percorsoNormale?.triangles ?? 0) / 1000)} mila triangoli`,
    'GPU per gruppo (ripartizione):',
    ...GRUPPI.map((g) => {
      const m = profilatore.media(g), b = budgetDi(g);
      return `  ${g}: ${fmtMs(m)}${b != null ? ` · budget ${fmt(b, 1)}${m && m.media > b ? '  ⚠ oltre il budget' : ''}` : ''}`;
    }),
    ...(B === BUDGET_GPU_BORGO ? [`  (giro nel borgo: budget del borgo, edifici ${fmt(B.edifici, 1)} e vegetazione ${fmt(B.vegetazione, 1)})`] : []),
    ...Object.entries(FAMIGLIE).map(([chiave, gruppi]) => {
      const v = gruppi.reduce((s, g) => s + (profilatore.media(g)?.media || 0), 0);
      return `  ${chiave === 'resto' ? 'acqua, cielo ed effetti' : chiave} in tutto: ${fmt(v, 1)} ms · budget ${fmt(B[chiave], 1)}`
        + (v > B[chiave] + 0.05 ? '  ⚠ oltre il budget' : '');
    }),
  ];
  // Gli oggetti più pesanti (triangoli disegnati, istanze comprese): per capire se qualcosa si duplica.
  const pesi = [];
  scene.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position?.count || 0) / 3;
    pesi.push({ nome: o.name || o.parent?.name || '(senza nome)', ist: o.isInstancedMesh ? o.count : 1, tri: n * (o.isInstancedMesh ? o.count : 1) });
  });
  pesi.sort((a, b) => b.tri - a.tri);
  righe.push(`oggetti visibili: ${pesi.length} (chiamate ≈ oggetti nel campo visivo) · i più pesanti:`);
  for (const p of pesi.slice(0, 12)) righe.push(`  ${p.nome}: ${fmt(p.tri / 1000)} mila triangoli${p.ist > 1 ? ` · ${p.ist} istanze` : ''}`);
  percorso = null;
  mostraRisultati(righe.filter((r) => r !== '').join('\n'));
}
function mostraRisultati(testo) {
  console.log(testo);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:50;'
    + 'background:rgba(26,14,4,0.95);border:1px solid #8a6030;padding:14px;color:#d8c8a0;font:13px Georgia,serif;'
    + 'max-width:92vw';
  box.innerHTML = '<div style="margin-bottom:8px">Risultati del percorso di prova — copiali e mandali in chat</div>';
  const area = document.createElement('textarea');
  area.readOnly = true;
  area.value = testo;
  area.style.cssText = 'width:min(760px,88vw);height:260px;font:12px ui-monospace,Consolas,monospace;'
    + 'background:#120c04;color:#d8c8a0;border:1px solid #5a3a18';
  const copia = document.createElement('button');
  copia.textContent = 'Copia';
  copia.onclick = () => { area.select(); navigator.clipboard?.writeText(testo).catch(() => document.execCommand('copy')); copia.textContent = 'Copiato'; };
  const chiudi = document.createElement('button');
  chiudi.textContent = 'Chiudi';
  chiudi.onclick = () => box.remove();
  for (const b of [copia, chiudi]) b.style.cssText = 'margin:8px 8px 0 0;padding:4px 12px';
  box.append(area, document.createElement('br'), copia, chiudi);
  document.body.appendChild(box);
}

const mouse = new THREE.Vector2();
let mouseDentro = false;
renderer.domElement.addEventListener('pointermove', (e) => {
  mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  mouseDentro = true;
});
renderer.domElement.addEventListener('pointerleave', () => { mouseDentro = false; });

// Punto del terreno sotto il cursore: avanza lungo il raggio finché scende sotto la superficie,
// poi raffina per bisezione. Usa solo getHeight (nessun raycast sui 130 000 triangoli).
const raycaster = new THREE.Raycaster();
const _p = new THREE.Vector3();
function puntoSottoCursore() {
  raycaster.setFromCamera(mouse, camera);
  const { origin, direction } = raycaster.ray;
  const PASSO = 2, MAX = 4000;
  let prev = 0;
  for (let s = PASSO; s <= MAX; s += PASSO) {
    _p.copy(direction).multiplyScalar(s).add(origin);
    if (!terrain.contains(_p.x, _p.z) && s > 50 && _p.y < terrain.minElev) return null;
    if (_p.y <= terrain.getHeight(_p.x, _p.z)) {
      let lo = prev, hi = s;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        _p.copy(direction).multiplyScalar(mid).add(origin);
        if (_p.y <= terrain.getHeight(_p.x, _p.z)) hi = mid; else lo = mid;
      }
      _p.copy(direction).multiplyScalar(hi).add(origin);
      return terrain.contains(_p.x, _p.z) ? _p : null;
    }
    prev = s;
  }
  return null;
}

const fmt = (n, d = 0) => n.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });

const _dimBuffer = new THREE.Vector2();
const PANNELLO_INTERVALLO_MS = 200;
let _pannelloT = -Infinity;
const infoFrame = { calls: 0, triangles: 0, msInvio: 0, msLogica: 0 };
function aggiornaPannello(now) {
  fpsFrame++;
  const dt = now - fpsT0;
  if (dt >= FPS_INTERVALLO_MS) {
    rigaFps = `${Math.round((fpsFrame * 1000) / dt)} FPS · ${(dt / fpsFrame).toFixed(1)} ms`;
    fpsFrame = 0;
    fpsT0 = now;
  }
  if (fpsEl.hidden) return;
  // Il testo si ricostruisce 5 volte al secondo, non a ogni fotogramma: il percorso di prova misurava fino a 23 ms
  // di picco per il pannello (statistiche, raggio sotto il cursore, DOM), cioè scatti causati dalla misura stessa.
  if (now - _pannelloT < PANNELLO_INTERVALLO_MS) return;
  _pannelloT = now;
  let testo = rigaFps;
  const ri = infoFrame, buf = renderer.getDrawingBufferSize(_dimBuffer);
  testo += `\nprestazioni (F4 cambia, F9 percorso di prova): ${percorso ? 'PERCORSO DI PROVA in corso' : PROVE_PRESTAZIONI[provaPrestazioni]}`
    + ` · ${ri.calls} chiamate · ${fmt(ri.triangles / 1000)} mila triangoli · ${buf.x}×${buf.y} pixel`;
  const P = profilatore.info;
  testo += `\nscheda: ${P.scheda}\n  timer GPU: ${P.timerGPU ? 'sì' : 'no'} · profondità invertita possibile: ${P.clipControl ? 'sì' : 'no'}`
    + ` · MSAA ${P.campioniMSAA}× · profondità: ${P.profonditaLog ? 'logaritmica' : P.profonditaInvertita ? 'invertita' : 'normale'}`;
  testo += `\nqualità: ${qualita.nome} (F2) · risoluzione ×${fmt(qualita.scala, 2)}`
    + (qualita.adatta < 1 ? ` (adattiva ×${fmt(qualita.adatta, 2)})` : '');
  testo += `\nCPU: logica ${fmt(ri.msLogica, 1)} ms · invio comandi ${fmt(ri.msInvio, 1)} ms`;
  if (msCottura != null) testo += ` · suolo cotto in ${fmt(msCottura)} ms`;
  if (msCotturaOrizzonte != null) testo += ` · orizzonte cotto in ${fmt(msCotturaOrizzonte)} ms`;
  if (msCambioBlocco != null) testo += ` · cambi di blocco ${cambiBlocco} (l'ultimo: fotogramma più lungo ${fmt(msCambioBlocco)} ms`
    + (ultimoCambio?.disegno != null ? `, disegno dopo lo scambio ${fmt(ultimoCambio.disegno)} ms` : '')
    + (msTotaleBlocco != null ? `, in tutto ${fmt(msTotaleBlocco / 1000, 1)} s)` : ')');
  testo += righeScatti();
  if (!P.timerGPU) testo += '\nGPU: timer non disponibili su questa scheda o browser (usare F4)';
  else if ((percorso ? percorso.modo : provaPrestazioni === 1 ? 'gruppi' : 'normale') === 'gruppi') {
    testo += '\nGPU per gruppo: ' + GRUPPI.map((g) => {
      const m = profilatore.media(g);
      const b = budgetDi(g);
      return `${g} ${m ? fmt(m.media, 1) : '…'}${m && b != null && m.media > b ? '⚠' : ''}`;
    }).join(' · ') + ' ms';
  } else testo += `\nGPU: ${fmtMs(profilatore.media('totale'))} · budget ${fmt(BUDGET_GPU.totale, 1)} ms`;
  if (knight) {
    const k = knight.stato;
    testo += `\ncavaliere: x ${fmt(k.x)} · z ${fmt(k.z)} · quota ${fmt(k.y, 1)} m`
      + ` · pendenza ${fmt(suolo.getSlope(k.x, k.z))}° · ${fmt(k.velEffettiva, 1)} m/s`
      + (k.bloccato ? ' · bloccato' : '')
      + `\nmarcia: ${k.pendenzaMarcia >= 0 ? 'salita' : 'discesa'} ${fmt(Math.abs(Math.atan(k.pendenzaMarcia)) * 180 / Math.PI)}°`
      + ` · velocità ×${fmt(k.fattorePendenza, 2)} · andatura: ${k.andatura}`;
    if (cavallo) {
      const h = cavallo.stato;
      const vig = Knight.cavallo ? ` · vigore ${fmt(Knight.cavallo.vigore, 1)}/${Knight.cavallo.vigoreMax}` : '';
      testo += Knight.inSella
        ? `\ncavallo: in sella · ${h.andatura} ${fmt(h.velEffettiva, 1)} m/s${vig}`
          + (h.limitePendenza ? ` · pendenza: ${h.limitePendenza === 'rifiuta' ? 'non va' : 'al più ' + h.limitePendenza}` : '')
        : `\ncavallo: a piedi · ${h.modo === 'aspetta' ? 'aspetta' : 'segue'} a ${fmt(h.distanza, 1)} m`
          + ` · ${h.andatura} ${fmt(h.velEffettiva, 1)} m/s${h.bruca > 0.5 ? ' · bruca' : ''}${vig}`;
    }
    const ora = Calendar.oraDelGiorno();
    testo += `\ntempo: Passi ${Calendar.passiTotali} + ${fmt(Calendar.frazione, 3)}`
      + ` · ore ${String(Math.floor(ora)).padStart(2, '0')}:${String(Math.floor((ora % 1) * 60)).padStart(2, '0')}`
      + ` · ${Calendar.eNotte() ? 'notte 1:' + TEMPO_SCENA.RAPPORTO_NOTTE : 'giorno 1:' + TEMPO_SCENA.RAPPORTO_GIORNO}`
      + (inPausa ? ' · in pausa' : '')
      + ` · sole ${fmt(posizioneSole(ora).altezza)}° · Forza ${fmt(Knight.forza.cur, 2)}`
      + (orizzonte ? ` · foschia fino a ${fmt(visibilitaDelGiorno(carta?.seme ?? 0, giorniDiGioco()) / 1000)} km` : '')
      + ` · meteo ${['sereno', 'cumuli', 'velato', 'coperto', 'pioggia debole', 'pioggia forte'][cieloScena.meteo.stato]}`
      + `${cieloScena.meteo.forzato ? ' (forzato)' : ''}`;
    const pelo = livelloAcquaIn(k.x, k.z);
    if (!Number.isNaN(pelo)) testo += `\nacqua: pelo a ${fmt(pelo, 1)} m · profondità ${fmt(Math.max(0, pelo - k.y), 1)} m`;
    testo += `\ncamera: ${modoCamera === 'segui' ? 'alle spalle' : 'libera (C per tornare)'}`;
    if (carri && scenaAttuale?.tipo === 'mondo') {
      const c = carri.info();
      testo += `\nveicoli: ${c.vivi} sulle strade vicine, ${c.disegnati} disegnati (${c.animali} animali, ${c.persone} persone)`
        + `${c.fermi ? `, ${c.fermi} fermi` : ''}${c.tipi.length ? ' · ' + c.tipi.join(', ') : ''}`
        + `\nviandanti: ${c.viandanti} a piedi (attesi ${fmt(c.attesi, 1)}), ${c.viandantiVisti} disegnati`;
    }
    if (scenaAttuale?.tipo === 'mondo' && carta?.luoghi) {
      // M7, passo 2: terrapieno della rocca più vicina (entro 1,5 km).
      const X = scenaAttuale.cx + k.x, Z = scenaAttuale.cz + k.z;
      for (const l of carta.luoghi) {
        const d = Math.hypot(l.x - X, l.z - Z);
        if (d > 1500 || !l.terrapieno) continue;
        const t = l.terrapieno;
        testo += `\nrocca ${l.id + 1} (${NOMI_CLASSI[l.classe]}, ${l.carattere}) a ${fmt(d)} m: ${l.piani.length} piani`
          + ` (rocca ${fmt(l.piani[0].q, 1)} m, borgo in pendio, media ${fmt(l.piani[1]?.q ?? NaN, 1)} m),`
          + ` salto massimo ${fmt(t.salto, 1)} m, scarpate ≤ ${fmt(t.pendenza)}°, lavoro medio ${fmt(t.lavoro, 1)} m`
          + (t.pelo !== null ? `, acqua vicina a ${fmt(t.pelo, 1)} m` : '');
      }
      for (const r of rocche) {
        if (!r.dentro(k.x, k.z)) continue;
        testo += r.tipo === 'borgo' ? `\nnel borgo ${r.luogo.id + 1}` : `\nnel cortile della rocca ${r.luogo.id + 1}`;
      }
      for (const r of rocche) {
        if (r.tipo === 'borgo') testo += `\nborgo ${r.luogo.id + 1}: ${r.poligono.length} vertici, ${r.misure.strade} strade,`
          + ` ${r.misure.torri} torri, ${r.misure.case} case e ${r.misure.edifici} edifici, porta con rampa di ${fmt(r.porta.rampa, 1)} m,`
          + ` ${r.misure.oggetti} oggetti, ${fmt(r.misure.triangoli)} triangoli`;
        else testo += `\nrocca ${r.luogo.id + 1}: ${r.poligono.length} torri ${r.tonde ? 'tonde' : 'quadrate'}, ${r.terrazzi} terrazzi, rampa`
          + ` ${r.rampa.lato ? 'lungo il muro' : 'dritta'} di ${fmt(r.rampa.lunghezza, 1)} m al ${fmt(100 * r.rampa.pendenza)} %,`
          + ` ${r.misure.edifici} edifici, ${r.misure.oggetti} oggetti, ${fmt(r.misure.triangoli)} triangoli`;
      }
      for (const r of villaggi) {
        if (r.tipo === 'soste') {
          testo += `\ncapanne e luoghi lungo le strade: ${r.misure.soste}, ${r.misure.chiamate} chiamate, ${fmt(r.misure.triangoli)} triangoli`;
          continue;
        }
        if (r.tipo === 'poderi') {
          testo += `\npoderi: ${r.misure.poderi} (lontani ${r.misure.chiamateLontane} chiamate; tutti vicini ${r.misure.chiamate}), ${fmt(r.misure.triangoli)} triangoli`;
          continue;
        }
        if (r.tipo === 'dettagli') {
          testo += `\ndettagli della campagna: ${r.misure.oggetti} oggetti, ${r.misure.chiamate} chiamate, ${fmt(r.misure.triangoli)} triangoli`;
          continue;
        }
        const o = r.sito ?? r.luogo;
        const d = Math.hypot(o.x - (scenaAttuale.cx + k.x), o.z - (scenaAttuale.cz + k.z));
        const nome = r.tipo === 'villaggio' ? (r.sito.dimensione === 'villaggio' ? 'villaggio' : 'frazione') : r.tipo;
        testo += `\n${nome} ${o.id + 1} a ${fmt(d)} m:`
          + ` ${r.misure.case} case, ${r.misure.edifici} edifici, ${r.misure.chiamate} chiamate, ${fmt(r.misure.triangoli)} triangoli`;
      }
      if (campagna) testo += `\ncase di campagna: ${campagna.misure.case}, ${campagna.misure.chiamate} oggetti, ${fmt(campagna.misure.triangoli)} triangoli`;
      if (cartelli) testo += `\ncartelli: ${cartelli.misure.pali} pali, ${cartelli.misure.tavole} tavole, ${cartelli.misure.maesta} maestà, ${cartelli.misure.chiamate} chiamate, ${fmt(cartelli.misure.triangoli)} triangoli`;
    }
    if (castle) {
      testo += castle.dentro(k.x, k.z) ? '\ncastello: nel cortile'
        : `\ncastello: a ${fmt(Math.hypot(k.x - castle.cfg.x, k.z - castle.cfg.z))} m dal centro`;
    }
  }
  if (terrain) {
    testo += `\nterreno: ${terrain.meta.source} · ${fmt(terrain.minElev)}–${fmt(terrain.maxElev)} m · ${statPendenze}`;
    if (vegetazione) {
      const v = vegetazione;
      const st = v.statistiche();
      testo += `\nvegetazione (V): ${fmt(v.totale)} oggetti, ${fmt(st.istanze)} disegnati · ${st.chiamate} chiamate`
        + ` · ${fmt(st.triangoli)} triangoli · posizionamento ${fmt(v.msPosiziona)} ms (campi ${fmt(v.msCampi)})`
        + ` · costruzione ${fmt(v.msCostruzione)} ms · livelli ${fmt(st.msAggiorna, 1)} ms${vegetazioneVisibile ? '' : ' · nascosta'}`
        + `\n  vicino: erba ${fmt(st.erba)} ciuffi · felci ${fmt(st.felci)} · ciottoli ${fmt(st.ciottoli)} · ${fmt(st.msVicino, 1)} ms`
        + ` · ombre di ${fmt(st.ombre)} oggetti · ${fmt(st.msOmbre, 1)} ms`
        + (v.lontano ? ` · bosco lontano ${fmt(v.lontano.n)} sagome · ${fmt(v.lontano.ms)} ms` : '')
        + `\n  ${Object.entries(v.conteggi).filter(([, n]) => n).map(([k, n]) => `${k} ${fmt(n)}`).join(' · ')}`
        + `\ndisegno: ${fmt(renderer.info.render.calls)} chiamate · ${fmt(renderer.info.render.triangles)} triangoli`;
    }
    if (orizzonte) testo += `\norizzonte: fino a ${fmt(110)} km · ${fmt(orizzonte.triangoli)} triangoli · ${fmt(orizzonte.ms)} ms`;
    if (scenaAttuale?.tipo === 'mondo' && knight) {
      testo += `\nmondo: cavaliere a ${fmt((scenaAttuale.cx + knight.stato.x) / 1000, 2)},`
        + ` ${fmt((scenaAttuale.cz + knight.stato.z) / 1000, 2)} km`;
    }
    const p = mouseDentro ? puntoSottoCursore() : null;
    testo += p
      ? `\ncursore: x ${fmt(p.x)} · z ${fmt(p.z)} · quota ${fmt(terrain.getHeight(p.x, p.z), 1)} m`
        + ` · pendenza ${fmt(terrain.getSlope(p.x, p.z))}°`
      : '\ncursore: —';
  }
  fpsEl.textContent = testo;
}

// ─── Render loop ────────────────────────────────────────────────────────
const DT_MAX = 0.1;                        // s: dopo una pausa (scheda in background) niente salti
let tPrec = performance.now();
// Tempo di processore per parte del fotogramma (percorso di prova: per trovare gli scatti).
const partiCPU = {};
// Registro degli scatti (segnalato dall'utente, 13/12/2026: uno scatto ogni 3–4 s, anche da fermo): ogni fotogramma
// oltre SCATTI.intervallo ms dal precedente, o con più di SCATTI.cpu ms di processore, con le parti più pesanti di
// questo fotogramma (partiCPU). Gli ultimi SCATTI.quanti nel pannello F3 e in kd.scatti. Se il processore è basso, lo
// scatto è fuori dal codice del gioco (raccolta della memoria, scheda video, il browser).
// Soglia relativa: un fotogramma lungo almeno «volte» il solito (media mobile) e oltre «minimo» ms, o processore oltre «cpu».
const SCATTI = { volte: 1.7, minimo: 25, cpu: 12, quanti: 12, media: 0.05 };
let _dtSolito = 16.7;
const scatti = [];
let _ultimoScatto = null;
function registraScatto(now, dtReale, t0) {
  const cpu = performance.now() - t0, intervallo = dtReale * 1000;
  const soglia = Math.max(SCATTI.minimo, SCATTI.volte * _dtSolito);
  // La media impara poco dagli scatti (così un ritmo stabile più lento, es. 30 FPS, diventa «il solito» in qualche secondo)
  _dtSolito += (Math.min(intervallo, 200) - _dtSolito) * (intervallo < soglia ? SCATTI.media : SCATTI.media / 10);
  if (intervallo < soglia && cpu < SCATTI.cpu) return;
  if (!knight || caricamento && !caricamento.hidden) return;   // il caricamento non conta
  const parti = Object.entries(partiCPU).filter(([, ms]) => ms >= 1).sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([k, ms]) => `${k} ${ms.toFixed(0)}`);
  const programmi = renderer.info.programs?.length ?? 0, texture = renderer.info.memory.textures, geometrie = renderer.info.memory.geometries;
  // Che cosa è cresciuto dall'ultimo scatto: programmi nuovi = compilazione (es. cambia il numero di luci accese).
  const u = _ultimoScatto;
  if (u) {
    if (programmi !== u.programmi) parti.push(`programmi ${programmi - u.programmi > 0 ? '+' : ''}${programmi - u.programmi}`);
    if (texture !== u.texture) parti.push(`texture ${texture - u.texture > 0 ? '+' : ''}${texture - u.texture}`);
    if (geometrie !== u.geometrie) parti.push(`geometrie ${geometrie - u.geometrie > 0 ? '+' : ''}${geometrie - u.geometrie}`);
  }
  _ultimoScatto = { programmi, texture, geometrie };
  scatti.push({ t: now / 1000, intervallo, cpu, parti, solito: _dtSolito });
  if (scatti.length > SCATTI.quanti) scatti.shift();
}
function righeScatti() {
  const adesso = (performance.now() / 1000).toFixed(0), soglia = Math.max(SCATTI.minimo, SCATTI.volte * _dtSolito).toFixed(0);
  if (!scatti.length) return `\nscatti: nessuno (adesso ${adesso} s, soglia ${soglia} ms)`;
  return `\nscatti (adesso ${adesso} s; fotogramma oltre ${soglia} ms, il solito ${_dtSolito.toFixed(0)}, o processore oltre ${SCATTI.cpu} ms),`
    + ' secondo · intervallo · processore · parti:'
    + scatti.map((s, i) => `\n  ${s.t.toFixed(1)} s${i ? ` (+${(s.t - scatti[i - 1].t).toFixed(1)})` : ''} · ${s.intervallo.toFixed(0)} ms`
      + ` · ${s.cpu.toFixed(0)} ms · ${s.parti.join(', ') || '—'}`).join('');
}
function segna(nome, t) {
  const n = performance.now();
  partiCPU[nome] = (partiCPU[nome] || 0) + (n - t);
  return n;
}

function frame(now) {
  requestAnimationFrame(frame);
  const t0 = performance.now();
  for (const k in partiCPU) partiCPU[k] = 0;
  let tt = t0;
  const dtReale = Math.max(0, (now - tPrec) / 1000);
  const dt = THREE.MathUtils.clamp(dtReale, 0, DT_MAX);
  tPrec = now;
  { const o = _origine(); aggiornaAcqua(now / 1000, o.cx, o.cz); }   // onde dell'acqua (acqua.js)
  if (tScambio != null && ultimoCambio) {
    // Dallo scambio all'inizio di questo fotogramma: il disegno del blocco nuovo (geometrie sulla scheda) compreso.
    ultimoCambio.disegno = t0 - tScambio;
    tScambio = null;
  }
  if (camminoCarta.attivo && !cartaViaggio.aperta && !cartaCronista.aperta) camminoCarta.aggiorna(dtReale);   // viaggio sulla Carta (G2)
  tt = segna('acqua e Carta', tt);
  aggiornaCronaca();                       // G4: il mondo che si muove (un giro al più per fotogramma)
  tt = segna('cronaca', tt);
  avanzaVista();                           // vista dalle alture (G2, passo 5): un pezzo per fotogramma
  tt = segna('vista lontana', tt);
  if (cartaVista.aperta) { registraScatto(now, dtReale, t0); return; }           // la Carta copre tutto: niente tempo di gioco, niente disegno
  if (provaAutomatica && knight && caricamento.hidden && (attesaProva += dt) > 3) { provaAutomatica = false; avviaPercorso(); }
  if (knight) {
    if (percorso) {
      // Percorso di prova: tempo di gioco fermo, la camera segue il giro fisso.
    } else if (!inPausa && !cronista && !_attesa) {
      if (cavallo && (Knight.inSella || sella.passaggio)) guidaInSella(dt);
      else knight.update(dt, leggiInput());
      if (SEGUI_BLOCCO && scenaAttuale?.tipo === 'mondo' && vicinoAlBordo(knight.stato.x, knight.stato.z, terrain.size / 2)) cambiaBlocco();
      avanzaBlocco();
      contaPercorso();
      const passi = Calendar.avanzaTempoReale(dt);
      // Da fermi si recupera; al passo (o all'indietro) un terzo del riposo, mentre la salita costa (contaPercorso).
      const k = knight.stato;
      // Il recupero del cavaliere e quello del cavallo sono separati: a piedi al passo si recupera anche col cavallo in Scena.
      const aPiedi = !Knight.inSella && !sella.passaggio;
      if (k.velEffettiva < FERMO) Knight.riposaPassi(passi);
      else if (aPiedi && (k.velocita < 0 || k.andatura === 'camminata')) Knight.riposaPassi(passi * VIAGGIO.RECUPERO_CAMMINATA);
      // Il cavallo: da fermo riposa; senza nessuno in sella, mentre segue al passo, un terzo (come il cavaliere che cammina,
      // richiesta dell'utente 19/12/2026); al trotto e al galoppo, per recuperare la distanza, niente.
      if (cavallo) {
        const c = cavallo.stato;
        if (c.velEffettiva < FERMO) Knight.riposaCavallo(passi, true);
        else if (aPiedi && c.andatura === 'passo') Knight.riposaCavallo(passi * VIAGGIO.RECUPERO_CAMMINATA, true);
      }
    } else {
      cam.prendiGiroMouse();               // in pausa il mouse non gira il cavaliere
    }
    if (cavallo && !inPausa && !cronista && !Knight.inSella && !sella.passaggio) cavallo.update(dt, percorso ? null : knight.stato);
    avvisoCavallo();
    if (abitanti && !inPausa && !cronista && !percorso) abitanti.update(dt, knight.stato, 1 - _luceGiorno);
    if (figureTappe && !inPausa && !cronista && !percorso) figureTappe.update(dt, knight.stato, 1 - _luceGiorno);
    if (_esempi !== undefined) aggiornaEsempiFigure(inPausa || cronista ? 0 : dt);
    if (!inPausa && !cronista && !percorso && knight) personeImportanti();
    if (!inPausa && !cronista) compagni3d.aggiorna(dt, { cavaliere: knight?.stato ?? null, membri: membriInScena(),   // G5
      visibile: inStoria() && !Calendar.inVeglia && !Knight.inSella && !sella.passaggio && scenaAttuale?.tipo === 'mondo' });
    if (carri && scenaAttuale?.tipo === 'mondo') {
      // Fermi in pausa e nel percorso di prova (misure confrontabili); tempo in s di Scena (1 s reale = 1 s di Scena)
      carri.update(inPausa || cronista || percorso ? 0 : dt, { camera, centro: terrain.meta.centroMondo,
        tempo: (Calendar.passiTotali + Calendar.frazione) * CALENDAR.SECONDI_PER_PASSO / TEMPO_SCENA.RAPPORTO_GIORNO,
        ora: Calendar.oraDelGiorno(), cavaliere: knight.stato, cavallo: cavallo?.stato ?? null });
    }
    cercaPortaVicina();
    cercaScavalcoVicino(dt);
    tt = segna('cavaliere e tempo', tt);
    aggiornaCielo();
    castle?.aggiornaLuci(now / 1000, 1 - _luceGiorno);
    {
      const quota = quotaFinestre(oraDellaLuce());
      if (knight) vistaCurati(knight.stato.x, knight.stato.z);   // pozzi, banchi e fienili curati da vicino (edifici3d.js)
      for (const r of rocche) r.aggiornaLuci(now / 1000, 1 - _luceGiorno, quota);
      campagna?.aggiornaLuci(now / 1000, 1 - _luceGiorno, quota);
      for (const r of villaggi) r.aggiornaLuci(now / 1000, 1 - _luceGiorno, quota);
      if (knight) for (const r of villaggi) r.aggiornaVicino?.(knight.stato.x, knight.stato.z);   // poderi: casale completo da vicino
      aggiornaTorcia();
      aggiornaFuocoCampo(now / 1000);
      aggiornaEsempi();
      luciVicine(now / 1000, 1 - _luceGiorno);
      if (now - _tTorri > 1000) { _tTorri = now; fissaLuci(false); }   // torri-porta accese: le più vicine
    }
    orizzonte?.luciLontane?.(1 - _luceGiorno);   // M7, passo 8: luci dei borghi lontani (orizzonte.js)
    if (!percorso) {                     // musica: notte con il buio, borgo dentro le mura (lavora una volta al secondo)
      const k = knight.stato;
      musica.aggiorna(now, { notte: _luceGiorno < 0.3, borgo: rocche.some((r) => r.dentro?.(k.x, k.z)) });
    }
    tt = segna('cielo e luci', tt);
    diario.aggiorna();
    aggiornaIndicatoreAndatura();
    tt = segna('interfaccia', tt);
    minimappa.nascondi(!!percorso);        // percorso di prova: misure confrontabili con quelle di prima
    aggiornaConoscenza(dtReale);
    tt = segna('conoscenza', tt);
    meridiana.nascondi(!!percorso);
    avvisi?.nascondi(!!percorso);
    aggiornaAvvisi(dtReale);
    meridiana.aggiorna(oraForzata ?? Calendar.oraDelGiorno(), oraForzata != null ? 0.25 : 0.5);
    aggiornaPasti(dtReale);
    minimappa.aggiorna(now);
    tt = segna('minimappa', tt);
    if (percorso) {
      const r = percorso.aggiorna(dtReale, camera, (x, z) => suolo.getHeight(x, z));
      if (r.azzera) {
        if (percorso.modo === 'gruppi') {
          percorsoNormale = { totale: profilatore.media('totale'), calls: infoFrame.calls, triangles: infoFrame.triangles };
        }
        profilatore.azzera();
      }
      if (r.mira) aggiornaNebbia(r.mira);
      if (percorso.finito) fineDelPercorso();
    } else if (modoCamera === 'segui') {
      aggiornaCameraSella(dt);
      cam.update(dt);
      aggiornaNebbia(cam.mira);
    } else {
      controls.update();
      vincolaCameraLibera();
      aggiornaNebbia(controls.target);
    }
    tt = segna('camera', tt);
  }
  aggiornaCortili(performance.now() / 1000, camera);   // animali dei villaggi: tempo del movimento, vista entro 150 m
  aggiornaNaturali(performance.now() / 1000);          // corrente delle cascate dei posti naturali
  tt = segna('cortili', tt);
  if (vegetazione && vegetazioneVisibile) {
    vegetazione.aggiorna(camera.position.x, camera.position.z, cieloScena.direzioneSole, _luceGiorno, camera.getWorldDirection(_sguardoVeg));
    tt = segna('vegetazione: aggiorna', tt);
    // Visuale pulita: ciò che sta tra camera e cavaliere si dirada (solo con la camera alle spalle)
    if (knight && modoCamera === 'segui' && !percorso) vegetazione.visuale(knight.stato.x, knight.stato.y, knight.stato.z);
    else vegetazione.visuale(null);
    tt = segna('vegetazione: visuale', tt);
  }
  aggiornaPannello(now);
  tt = segna('pannello F3', tt);
  qualita.aggiorna(dtReale, !!percorso || provaPrestazioni !== 0);
  infoFrame.msLogica = performance.now() - t0;
  const modoDisegno = percorso ? percorso.modo : provaPrestazioni === 1 ? 'gruppi' : 'normale';
  tt = segna('qualità', tt);
  preparaGeometrie();
  tt = segna('geometrie sulla scheda', tt);
  aggiornaOmbreSole(now);
  tt = segna('ombre del sole', tt);
  const r = profilatore.disegna(scene, camera, modoDisegno, gruppoDi);
  infoFrame.calls = r.calls;
  infoFrame.triangles = r.triangles;
  infoFrame.msInvio = r.msInvio;
  partiCPU['invio comandi'] = r.msInvio;
  registraScatto(now, dtReale, t0);
  if (percorso) {
    const inf = renderer.info;
    percorso.registraCPU(infoFrame.msLogica + r.msInvio,
      { programmi: inf.programs?.length ?? 0, texture: inf.memory.textures, geometrie: inf.memory.geometries });
    percorso.registraParti(partiCPU);
  }
}

camera.position.set(0, 300, 900);          // vista provvisoria mentre il terreno si carica
init().then(() => {
  if (PARAMETRI.has('carta') && !inStoria()) cartaVista.apri();
  // ?morte=scontro|fame|ferite (fuori dalla Storia): anteprima della pagina di fine partita, senza toccare i salvataggi.
  if (PARAMETRI.has('morte') && !inStoria()) {
    nonSalvare = true;
    mostraLaMorte({ causa: PARAMETRI.get('morte') || 'scontro', nemico: 'Un brigante di strada', anteprima: true });
  }
}).catch((err) => {
  console.error('[init]', err);
  avvisoHud(`Errore di avvio: ${err.message}`);
});
requestAnimationFrame(frame);
