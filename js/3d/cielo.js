// Knight Dawn — cielo: ciclo giorno/notte (sole, luna, luce emisferica, colore del cielo) e nebbia.
// Spostato da main.js (milestone «Cielo e meteo», passo 0: comportamento identico). Piano in
// docs/ESPLORAZIONE_3D.md, «Cielo e meteo». main.js chiama creaCielo una volta e poi, a ogni fotogramma,
// aggiorna(ora) e aggiornaNebbia(...).
// Unità: metri; azimut in gradi da nord, in senso orario; nord verso -Z.

import * as THREE from 'three';

// Nebbia sulla distanza vera dalla camera, non sulla profondità lungo l'asse di vista (come fa Three.js):
// con la profondità, un monte al bordo dello schermo riceveva meno nebbia e spariva girandosi verso di lui.
// L'aria (sotto) si calcola per vertice: è liscia con la distanza e il terreno, già al limite del budget, non paga nulla
// per pixel oltre a due miscele.
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
	vFogDepth = length( mvPosition.xyz );
	vAria = 0.0;
	if ( ariaColore.w > 0.0 ) {
		float ariaY = cameraPosition.y + ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).y;
		float ah0 = ( cameraPosition.y - ariaStrato.z ) * ariaStrato.y, ah1 = ( ariaY - ariaStrato.z ) * ariaStrato.y;
		float adh = ah1 - ah0;
		float astrato = abs( adh ) > 1e-3 ? ( exp( - ah0 ) - exp( - ah1 ) ) / adh : exp( - ah0 );
		vAria = min( 1.0 - exp( - ariaStrato.x * ariaColore.w * vFogDepth * min( astrato, 4.0 ) ), ariaStrato.w );
	}
#endif`;
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
	varying float vFogDepth;
	varying float vAria;
	uniform vec4 ariaColore;
	uniform vec4 ariaStrato;
#endif`;

// ─── Aria (prospettiva aerea di giorno), separata dalla nebbia ───
// Segnalato dall'utente il 13/12/2026: «anche in lontananza hanno la stessa luce». La nebbia lineare comincia a 1,5 km e
// finisce a 40–150 km, quindi a 3–8 km il terreno aveva lo stesso contrasto e colore che da vicino. L'aria è uno strato
// esponenziale con la quota (più spesso in basso: le valli si velano prima delle creste) integrato lungo la vista, che
// schiarisce e desatura verso l'azzurro chiaro del cielo, con un tetto (`massimo`) perché il terreno resti leggibile;
// oltre, la nebbia fa il resto. Più densa nei giorni di foschia (tiro del giorno) e col tempo coperto o piovoso, quasi
// assente di notte. Costo: poche operazioni per pixel nel blocco della nebbia di ogni materiale, nessuna chiamata.
// Uniformi condivise per riferimento da tutti i materiali di Three.js (oggetti semplici: cloneUniforms non li copia).
export const ARIA = {
  densita: 7.5e-5,        // 1/m a quota `base`: ~15 % a 3 km e ~35 % a 8 km nel fondovalle
  scala: 650,             // m: spessore dello strato (densità / e ogni `scala` metri di salita)
  base: 150,              // m: quota di riferimento della densità
  massimo: 0.55,          // velo massimo dell'aria
  desatura: 0.5,          // parte del velo che toglie colore (il resto schiarisce verso il colore dell'aria)
  farNorma: 65000,        // far della foschia di un giorno normale: più corta = giorno più velato
  meteo: [0.9, 1.0, 1.2, 1.45, 1.7, 1.9],   // fattore per stato del meteo
};
const _aria = { x: 0, y: 0, z: 0, w: 0 };            // colore (lineare) e forza 0–1 (0 = spenta)
// `?aria=0` la spegne, per confrontare.
const _senzaAria = (() => { try { return new URLSearchParams(globalThis.location?.search ?? '').get('aria') === '0'; } catch { return false; } })();
const _ariaStrato = { x: ARIA.densita, y: 1 / ARIA.scala, z: ARIA.base, w: ARIA.massimo };
for (const k of Object.keys(THREE.ShaderLib)) {
  const u = THREE.ShaderLib[k].uniforms;
  if (u?.fogColor) { u.ariaColore = { value: _aria }; u.ariaStrato = { value: _ariaStrato }; }
}
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('\tvarying float vFogDepth;',
  '\tvarying float vFogDepth;\n\tvarying float vAria;\n\tuniform vec4 ariaColore;');
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
	if ( ariaColore.w > 0.0 ) {
		float aluma = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( aluma ), vAria * ${ARIA.desatura.toFixed(3)} );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, ariaColore.rgb, vAria );
	}
` + THREE.ShaderChunk.fog_fragment.replace('#ifdef USE_FOG', '');

const COLORE_CIELO = '#c4d4d6';           // azzurro-pergamena, uguale alla nebbia
const NEBBIA = [900, 4000];               // m: inizio e fine della nebbia lineare (foschia leggera)
// Con l'orizzonte (mondo generato) la foschia dipende dal giorno (visibilitaDelGiorno): inizio a 1,5 km, fine
// (`far`, m) tirata per giorno. Nebbia lineare addolcita (smoothstep di Three.js): con far 65 km a 20 km si perde
// ~25 % del contrasto, a 35 km ~55 %, a 50 km ~85 % (sagome dei monti alti ancora leggibili). Giornate limpide
// (dopo la pioggia, col vento) fino a far 150 km: a 80 km ~55 %, a 100 km ~75 %. Quando ci sarà il meteo, il tiro
// del giorno verrà da lì.
const NEBBIA_ORIZZONTE_INIZIO = 1500;
const VISIBILITA = [                       // [probabilità, far minimo, far massimo] (m)
  [0.15, 40000, 50000],                    // foschia densa, afa
  [0.60, 55000, 75000],                    // di norma
  [0.25, 110000, 150000],                  // limpida
];

// Ciclo del giorno (stagioni ferme in Primavera): alba alle 5:45, tramonto alle 18:45, sole al massimo a 55° verso le
// 12:15 (deciso con l'utente, 28/11/2026: Prima, ~6, è l'alba vera e Vespri, ~18, cade al tramonto; prima erano le 5 e
// le 20, e a Prima il sole era già a 11° con le luci piene).
// Di notte la "quota" del sole scende sotto l'orizzonte fino a −35°.
export const CICLO = {
  alba: 5.75, tramonto: 18.75, altezzaMax: 55, profonditaNotte: 35,
  // Luna: perenne e fissa, è l'83 % della luce che arriva su una faccia rivolta in su di notte (irradianza 0,12
  // contro 0,025 dell'emisfera), ed essendo direzionale dà rilievo dove l'emisfera appiattisce. Riportata da 0,45 a
  // 1,0 (prima del 18/11 era 1,1): lì era stata tagliata insieme all'emisfera e alla nebbia, ma «di notte si vede
  // bene solo vicino» lo fa la nebbia, che resta com'è. Misurato nel bosco fitto: suolo da 6 a 12 su 255, tronchi da
  // 14 a 23, cespugli da 19 a 30 (deciso con l'utente, 28/11/2026).
  // Luci e contrasti più forti con il tone mapping ACES (deciso dall'utente, 12/12/2026; prima soleMax 3,4 ed emisfera
  // 0,45 con colore '#dce8ec'): sole più forte e più caldo, cielo più freddo e appena più basso (le ombre le scurisce già
  // la curva: misure in docs/GRAFICA_3D.md, «Luce e tone mapping»). Il sole basso resta forte fino a `soleBasso`°.
  soleMax: 4.0, soleBasso: 10, lunaMax: 1.0,
  // Sole alto più tenue (riscontro dell'utente dopo il tone mapping, 13/12/2026: a mezzogiorno terra e campi «lucidi»,
  // troppo luminosi): da `alto.da`° a `alto.a`° il sole scende a ×`alto.fattore`, mentre il riempimento sale (sotto).
  // Mattino e sera restano forti.
  alto: { da: 25, a: 50, fattore: 0.6 },
  emisferaGiorno: 0.42, emisferaNotte: 0.16,
  // Riempimento di pieno giorno (cardine, 07/12/2026, segnalato dall'utente nel cortile alle 13: facce in ombra di
  // mura ed edifici quasi nere). Solo col sole oltre `da`° (pieno da `a`°): l'alba, il tramonto e la notte restano
  // com'erano. Più luce dal cielo (`emisfera` in più), rimbalzo dal terreno più chiaro e caldo (`terra`: tocca le
  // pareti, quasi niente il terreno, che guarda in alto), meno scurimento delle pietre girate dal sole
  // (`ombra`, al posto di OMBRA_SOLE.minimo in rocca3d.js) e luce riflessa delle pietre × `riflessa` (main.js). Il sole
  // non cambia. Il 13/12/2026 (riscontri dell'utente: prati in piano «bruciati», ombre quasi nere) `emisfera` da 0,2 a
  // 0,8 e `ombra` da 0,8 a 0,95, col sole alto a ×0,6 (`alto`): meno distacco tra luce e ombra a mezzogiorno.
  // `basso` (20/12/2026, richiesta dell'utente: «le parti in ombra soprattutto a alba e tramonto vorrei fossero un po' più
  // chiare»): luce dal cielo in più col sole basso, da −3° (piena a 4°) finché subentra il riempimento pieno; `terra`
  // schiarito (prima '#c0a276'): più rimbalzo sul lato in ombra di chiome, tronchi e pareti, quasi niente sul terreno.
  riempimento: { emisfera: 0.8, basso: 0.5, terra: new THREE.Color('#e8c898'), ombra: 0.95, riflessa: 1.3, da: 14, a: 30 },
  // Di notte si vede bene solo vicino: la nebbia (color notte) si stringe attorno a ciò che si guarda.
  // Metri oltre la distanza camera–bersaglio: nitido fino a vicinoNotte, buio pieno a lontanoNotte.
  vicinoNotte: 15, lontanoNotte: 110,
  // Nuvole (12/12/2026): parte al sole di giorno e di notte, pancia (verso cui va lo zenit), grigio del coperto, pancia rosa
  // al crepuscolo (la parte al sole prende l'arancio dell'alone).
  nuvole: { giorno: new THREE.Color('#f4f2ee'), notte: new THREE.Color('#222a3a'), ombra: new THREE.Color('#8f979f'),
    coperto: new THREE.Color('#9aa0a6'), rosa: new THREE.Color('#c98a96') },
  colori: {
    cieloGiorno: new THREE.Color('#c4d4d6'), cieloNotte: new THREE.Color('#0b1019'),
    cieloCrepuscolo: new THREE.Color('#e09a6c'),   // prima '#d9a882': alba e tramonto più accesi
    // Cupola (passo 1): lo zenit è più scuro e saturo dell'orizzonte; l'orizzonte resta il colore della nebbia.
    zenitGiorno: new THREE.Color('#6f9cc0'), zenitNotte: new THREE.Color('#03060c'),
    zenitCrepuscolo: new THREE.Color('#3f4c82'),   // prima '#4a5f86'
    alonCrepuscolo: new THREE.Color('#ff8a40'),   // fascia calda sopra l'orizzonte, dalla parte del sole (prima '#f0a060')
    discoLuna: new THREE.Color('#e4e8ee'),
    soleGiorno: new THREE.Color('#ffe8c4'), soleBasso: new THREE.Color('#ff9a52'),   // prima '#fff0d4' e '#ffb070'
    emisferaCieloGiorno: new THREE.Color('#cadcf0'),                                 // prima '#dce8ec'
    emisferaCieloNotte: new THREE.Color('#5a6c94'),
    emisferaTerraGiorno: new THREE.Color('#8a7550'), emisferaTerraNotte: new THREE.Color('#363330'),
  },
};
const _gradi = Math.PI / 180;
const smoothstep = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

// ─── Compensazione del tone mapping (main.js, TONI) ───
// Cielo, nebbia e cupola passano dal tone mapping come il resto della scena (la nebbia del terreno lontano e la cupola
// devono restare uguali, o all'orizzonte resta una riga). Per non cambiare i colori decisi con l'utente, il colore che
// si dà alla scena è quello che, dopo la curva, mostra sullo schermo il colore scritto qui (`coloreSchermo`). Stesse
// formule degli shader di Three.js r187 (tonemapping_pars_fragment).
const _m3 = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const _sat = (v) => v.map((x) => Math.min(1, Math.max(0, x)));
const ACES_IN = [0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777];
const ACES_OUT = [1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602];
function _aces(c, e) {
  const v = _m3(ACES_IN, c.map((x) => x * e / 0.6))
    .map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081));
  return _sat(_m3(ACES_OUT, v));
}
const AGX_S2R = [0.6274, 0.3293, 0.0433, 0.0691, 0.9195, 0.0113, 0.0164, 0.0880, 0.8956];
const AGX_R2S = [1.6605, -0.5876, -0.0728, -0.1246, 1.1329, -0.0083, -0.0182, -0.1006, 1.1187];
const AGX_IN = [0.856627153315983, 0.0951212405381588, 0.0482516061458583, 0.137318972929847, 0.761241990602591,
  0.101439036467562, 0.11189821299995, 0.0767994186031903, 0.811302368396859];
const AGX_OUT = [1.1271005818144368, -0.11060664309660323, -0.016493938717834573, -0.1413297634984383, 1.157823702216272,
  -0.016493938717834257, -0.14132976349843826, -0.11060664309660294, 1.2519364065950405];
function _agx(c, e) {
  let v = _m3(AGX_IN, _m3(AGX_S2R, c.map((x) => x * e)));
  v = v.map((x) => {
    const t = Math.min(1, Math.max(0, (Math.log2(Math.max(x, 1e-10)) + 12.47393) / (4.026069 + 12.47393)));
    const t2 = t * t, t4 = t2 * t2;
    return 15.5 * t4 * t2 - 40.14 * t4 * t + 31.96 * t4 - 6.868 * t2 * t + 0.4298 * t2 + 0.1191 * t - 0.00232;
  });
  return _sat(_m3(AGX_R2S, _m3(AGX_OUT, v).map((x) => Math.max(0, x) ** 2.2)));
}
function _neutro(c, e) {
  let v = c.map((x) => x * e);
  const m = Math.min(...v), off = m < 0.08 ? m - 6.25 * m * m : 0.04;
  v = v.map((x) => x - off);
  const peak = Math.max(...v);
  if (peak < 0.76) return v;
  const d = 0.24, np = 1 - d * d / (peak + d - 0.76);
  v = v.map((x) => x * np / peak);
  const g = 1 - 1 / (0.15 * (peak - np) + 1);
  return v.map((x) => x + (np - x) * g);
}
const _curve = { [THREE.ACESFilmicToneMapping]: _aces, [THREE.AgXToneMapping]: _agx, [THREE.NeutralToneMapping]: _neutro };
/** In `c` (colore lineare voluto sullo schermo) il colore da dare alla scena perché il tone mapping lo mostri così. */
function coloreSchermo(c, renderer) {
  const f = renderer && _curve[renderer.toneMapping];
  if (!f) return c;
  const e = renderer.toneMappingExposure, t = [c.r, c.g, c.b].map((x) => Math.min(x, 0.92));
  let x = t.slice();
  for (let i = 0; i < 12; i++) {                         // punto fisso moltiplicativo: la curva cresce con l'ingresso
    const y = f(x, e);
    x = x.map((xi, k) => Math.max(1e-5, xi * (t[k] + 1e-4) / (y[k] + 1e-4)));
  }
  return c.setRGB(x[0], x[1], x[2]);
}

/** Posizione del sole (gradi) per un'ora del giorno 0–24: { altezza, azimut } (azimut da nord, orario). */
export function posizioneSole(ora) {
  const { alba, tramonto, altezzaMax, profonditaNotte } = CICLO;
  if (ora >= alba && ora <= tramonto) {
    const t = (ora - alba) / (tramonto - alba);
    return { altezza: altezzaMax * Math.sin(Math.PI * t), azimut: 70 + 220 * t };
  }
  const t = ((ora - tramonto + 24) % 24) / (24 - (tramonto - alba));
  return { altezza: -profonditaNotte * Math.sin(Math.PI * t), azimut: 290 + 140 * t };
}

/** `far` della foschia (m) per il giorno `g` (intero) del seme: tiro deterministico, stesso giorno = stessa vista. */
function farDelGiorno(seme, g) {
  let h = (Math.imul(seme | 0, 0x9e3779b1) ^ Math.imul(g | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  const r = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  let soglia = 0;
  for (const [p, min, max] of VISIBILITA) {
    soglia += p;
    if (r < soglia) return min + (max - min) * ((r - soglia + p) / p);
  }
  return VISIBILITA.at(-1)[2];
}

/**
 * Visibilità del momento: interpola tra il giorno corrente e il successivo, così cambia piano e senza scatti.
 * @param {number} seme   seme della Carta (0 senza Carta)
 * @param {number} giorni giorni di gioco trascorsi, con la frazione
 */
export function visibilitaDelGiorno(seme, giorni) {
  const g = Math.floor(giorni), f = giorni - g;
  return THREE.MathUtils.lerp(farDelGiorno(seme, g), farDelGiorno(seme, g + 1), f * f * (3 - 2 * f));
}

// ─── Cupola del cielo ───
// Sfera attorno alla camera, senza nebbia, disegnata per ULTIMA tra gli opachi e con il test di profondità: lo
// shader gira solo sui pixel di cielo rimasti scoperti (misura dell'utente sulla UHD 730 con la cupola disegnata per
// prima su tutto lo schermo: 1,2 ms). Resta prima dei trasparenti (mare, acque), che la coprono. In basso (direzione orizzontale e
// sotto) ha esattamente il colore della nebbia, così il terreno lontano, che nella nebbia sfuma in quel colore,
// non lascia una riga all'orizzonte, anche dalle alture. Sopra: gradiente verso lo zenit, fascia calda dalla parte
// del sole al crepuscolo, disco e alone del sole, disco della luna. Un solo calcolo leggero per pixel di cielo.
// m: oltre il terreno disegnato (anelli dell'orizzonte e mare fino a ~110 km) e dentro il far della camera (130 km).
// Con 48×24 segmenti le facce rientrano al più di ~0,5 km.
const RAGGIO_CUPOLA = 125000;
const RAGGIO_SOLE = 0.75 * _gradi;        // più grande del vero (0,27°): si deve vedere dalla vista di gioco
const RAGGIO_LUNA = 0.6 * _gradi;

const VERTICI_CUPOLA = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * p;
    #include <logdepthbuf_vertex>
  }`;
const FRAMMENTI_CUPOLA = /* glsl */ `
  uniform vec3 uOrizzonte, uZenit, uAlone, uColoreSole, uColoreLuna;
  uniform vec3 uDirSole, uDirLuna;
  uniform float uCrepuscolo, uSole, uLuna, uCosSole, uCosLuna;
  // Nuvole (strato a quota uAltezza sopra la camera, vedi NUVOLE)
  uniform sampler2D uRumore;
  uniform vec3 uLuce, uOmbra;
  uniform vec2 uPosNuvole;
  uniform float uCopertura, uMorbido, uScuro, uRaggio, uSfuma, uAltezza, uScalaRumore;
  varying vec3 vDir;
  #include <logdepthbuf_pars_fragment>
  float fbmN(vec2 p) {
    return (texture2D(uRumore, p).r * 0.5714 + texture2D(uRumore, p * mat2(1.6, 1.2, -1.2, 1.6) + 0.37).r * 0.2857
      + texture2D(uRumore, p * mat2(-0.56, 3.92, -3.92, -0.56) + 0.71).r * 0.1429);
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec3 d = normalize(vDir);
    float h = d.y;
    // Gradiente: nullo sotto e all'orizzonte (colore della nebbia), pieno verso lo zenit.
    float t = smoothstep(0.0, 1.0, pow(clamp(h, 0.0, 1.0), 0.55));
    vec3 col = mix(uOrizzonte, uZenit, t);
    // Crepuscolo: fascia calda bassa dalla parte del sole, che si allarga attorno a lui.
    vec3 sOriz = normalize(vec3(uDirSole.x, 0.0, uDirSole.z) + 1e-5);
    float verso = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), sOriz), 0.0);
    float fascia = smoothstep(0.0, 0.03, h) * (1.0 - smoothstep(0.02, 0.35, h));
    col = mix(col, uAlone, uCrepuscolo * fascia * (0.25 + 0.75 * verso * verso));
    // Sole: alone largo, alone stretto, disco. Solo sopra l'orizzonte (sotto c'è il terreno o il mare).
    float s = dot(d, uDirSole);
    float sopra = smoothstep(-0.01, 0.01, h);
    col += uColoreSole * uSole * sopra * (0.10 * pow(max(s, 0.0), 12.0) + 0.35 * pow(max(s, 0.0), 300.0));
    col = mix(col, uColoreSole * 1.6, uSole * sopra * smoothstep(uCosSole - 0.00004, uCosSole + 0.00004, s));
    // Luna: disco pallido e alone appena accennato.
    float l = dot(d, uDirLuna);
    col += uColoreLuna * uLuna * sopra * (0.03 * pow(max(l, 0.0), 40.0) + 0.10 * pow(max(l, 0.0), 2000.0));
    col = mix(col, uColoreLuna, uLuna * sopra * smoothstep(uCosLuna - 0.00004, uCosLuna + 0.00004, l));
    // Nuvole: punto dello strato visto in questa direzione; il rumore si legge lì (posizione + vento, in celle del rumore).
    if (uCopertura > 0.01 && h > 0.002) {
      float k = uAltezza / h;
      float dist = k * length(d.xz);
      vec2 p = uPosNuvole + d.xz * (k / uScalaRumore);
      float n = fbmN(p);
      float soglia = 1.0 - uCopertura;
      float a = smoothstep(soglia - 0.02, soglia + uMorbido, n);
      float lontano = 1.0 - smoothstep(uSfuma * uRaggio, uRaggio, dist);
      a *= mix(lontano, 1.0, smoothstep(0.75, 0.95, uCopertura));
      if (a > 0.004) {
        float spessore = smoothstep(soglia, soglia + 0.35, n);
        float versoSole = texture2D(uRumore, p + normalize(uDirSole.xz + 1e-4) * 0.008).r;
        float ombra = clamp(spessore * uScuro + max(versoSole - n, 0.0) * 1.5, 0.0, 1.0);
        vec3 nc = mix(mix(uLuce, uOmbra, ombra), uOrizzonte, 1.0 - lontano);
        col = mix(col, nc, a);
      }
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function creaCupola() {
  const materiale = new THREE.ShaderMaterial({
    uniforms: {
      uOrizzonte: { value: new THREE.Color() }, uZenit: { value: new THREE.Color() },
      uAlone: { value: new THREE.Color() }, uColoreSole: { value: new THREE.Color() },
      uColoreLuna: { value: CICLO.colori.discoLuna.clone() },
      uDirSole: { value: new THREE.Vector3(0, 1, 0) }, uDirLuna: { value: new THREE.Vector3(0, 1, 0) },
      uCrepuscolo: { value: 0 }, uSole: { value: 0 }, uLuna: { value: 0 },
      uCosSole: { value: Math.cos(RAGGIO_SOLE) }, uCosLuna: { value: Math.cos(RAGGIO_LUNA) },
      uRumore: { value: null }, uLuce: { value: new THREE.Color(1, 1, 1) }, uOmbra: { value: new THREE.Color() },
      uPosNuvole: { value: new THREE.Vector2() }, uCopertura: { value: 0 }, uMorbido: { value: 0.1 }, uScuro: { value: 0.2 },
      uRaggio: { value: 1 }, uSfuma: { value: 0.3 }, uAltezza: { value: 1000 }, uScalaRumore: { value: 1 },
    },
    vertexShader: VERTICI_CUPOLA, fragmentShader: FRAMMENTI_CUPOLA,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  });
  const cupola = new THREE.Mesh(new THREE.SphereGeometry(RAGGIO_CUPOLA, 48, 24), materiale);
  cupola.name = 'cielo-cupola';
  cupola.renderOrder = 1000;               // ultima tra gli opachi (i trasparenti vengono comunque dopo)
  cupola.frustumCulled = false;
  // Segue la camera (qualunque camera la disegni: anche quella del percorso di prova).
  cupola.onBeforeRender = (_r, _s, cam) => {
    cupola.position.copy(cam.position); cupola.updateMatrixWorld();
    cupola.userData.nuvole?.(cam);
  };
  return cupola;
}

// ─── Meteo a periodi (passo 3 del piano, ridotto alle nuvole) e nuvole ───
// Richiesta dell'utente (12/12/2026): nuvole nel cielo, cumuli col bel tempo, velature, coperto col maltempo, colorate dal
// sole e lente nel vento. Il meteo è fisso per periodi di 2 o 3 Passi (6–9 ore di gioco, decisioni 3 e 7 del piano) e si
// calcola direttamente da seme e tempo (stesso periodo = stesso cielo, anche ricaricando); di periodo in periodo lo stato
// cambia poco (rumore liscio sul numero del periodo). Per ora tocca solo le nuvole: luce, foschia e pioggia sono i passi
// seguenti del piano. `?meteo=0…5` lo forza (prove). Stati come nella tabella del piano: 0 sereno, 1 cumuli, 2 velato,
// 3 coperto, 4 pioggia debole, 5 pioggia forte.
export const NUVOLE = {
  quota: 2200,            // m: quota minima dello strato
  sopra: 1200,            // m: almeno così sopra la camera (in montagna lo strato sale con lei)
  raggio: 30000,          // m: distanza sullo strato oltre la quale le nuvole sono perse (da `sfuma` × raggio sfumano nell'orizzonte)
  sfuma: 0.3,
  scala: 1700,            // m: grandezza tipica di un cumulo
  vento: 6,               // m/s (tempo vero): lente
  // copertura (parte di cielo coperta), morbido (bordo: basso = cumuli netti, alto = velo), scuro (pancia grigia)
  stati: [
    { copertura: 0.06, morbido: 0.10, scuro: 0.10 },
    { copertura: 0.36, morbido: 0.16, scuro: 0.25 },
    { copertura: 0.62, morbido: 0.55, scuro: 0.15 },
    { copertura: 0.93, morbido: 0.35, scuro: 0.50 },
    { copertura: 1.00, morbido: 0.30, scuro: 0.68 },
    { copertura: 1.00, morbido: 0.25, scuro: 0.80 },
  ],
};
const _hash = (a, b) => {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const _forzato = (() => {
  try { const v = new URLSearchParams(globalThis.location?.search ?? '').get('meteo'); return v != null && /^[0-5]$/.test(v) ? Number(v) : null; } catch { return null; }
})();
/**
 * Meteo del momento: { stato (0–5), periodo, inizio, fine } (inizio e fine in Passi). Periodi di 2 o 3 Passi: ogni blocco di
 * 5 Passi si divide in 2 + 3 o 3 + 2 (tiro del seme); lo stato è un rumore liscio sul numero del periodo.
 * @param {number} seme   seme della Carta
 * @param {number} giorni giorni di gioco trascorsi, con la frazione
 * @param {number} passiGiorno Passi in un giorno (8)
 */
export function meteoDelPeriodo(seme, giorni, passiGiorno = 8) {
  const passi = giorni * passiGiorno, b = Math.floor(passi / 5), primo = _hash(seme, b) < 0.5 ? 2 : 3;
  const dentro = passi - 5 * b, secondo = dentro >= primo;
  const periodo = 2 * b + (secondo ? 1 : 0), inizio = 5 * b + (secondo ? primo : 0), fine = secondo ? 5 * b + 5 : 5 * b + primo;
  if (_forzato != null) return { stato: _forzato, periodo, inizio, fine, forzato: true };
  // Rumore liscio (valori a ogni 3 periodi, interpolati): passi di 0–1 stato fra periodi vicini.
  const t = periodo / 3, k = Math.floor(t), f = t - k, u = f * f * (3 - 2 * f);
  const v = _hash(seme ^ 0x51a7, k) * (1 - u) + _hash(seme ^ 0x51a7, k + 1) * u;
  const stato = Math.min(5, Math.floor(Math.pow(v, 1.35) * 6));
  return { stato, periodo, inizio, fine, forzato: false };
}

// Rumore delle nuvole: una texture 256² generata da codice all'avvio (rumore a valori liscio, ripetibile, 16 celle per
// lato), letta 4 volte per pixel (3 ottave per la forma, 1 verso il sole per l'ombra). Prima (#628) il rumore si calcolava
// tutto nello shader su un piano a parte: misura dell'utente col coperto, cielo 1,4 ms contro ~0,4 (13/12/2026).
function texturaRumore() {
  const L = 256, C = 16, P = L / C, v = new Float32Array(C * C), dati = new Uint8Array(L * L * 4);
  let h = 0x2545f491;
  for (let i = 0; i < v.length; i++) { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; v[i] = ((h >>> 8) & 0xffff) / 65535; }
  const val = (x, y) => v[((y % C + C) % C) * C + ((x % C + C) % C)];
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    const gx = Math.floor(x / P), gy = Math.floor(y / P);
    let fx = x / P - gx, fy = y / P - gy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = val(gx, gy) * (1 - fx) + val(gx + 1, gy) * fx, b = val(gx, gy + 1) * (1 - fx) + val(gx + 1, gy + 1) * fx;
    const k = (y * L + x) * 4, n = Math.round((a * (1 - fy) + b * fy) * 255);
    dati[k] = dati[k + 1] = dati[k + 2] = n; dati[k + 3] = 255;
  }
  const t = new THREE.DataTexture(dati, L, L, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

// ─── Stelle ───
// ~2000 punti su una sfera dentro la cupola, disegnati dopo di lei e con il test di profondità (il terreno le copre).
// Luminosità e colore per stella, fascia più fitta come la Via Lattea, cielo che si svuota verso l'orizzonte
// (foschia). Sorgono e tramontano col tempo: tutto il cielo ruota attorno alla stella polare, come quello vero.
// Niente texture, una sola chiamata di disegno.
const STELLE = {
  numero: 2400,
  raggio: 120000,                          // m: dentro la cupola (125 km)
  dimensione: 2.3,                         // px (a risoluzione piena) della stella più luminosa
  latitudine: 44,                          // gradi: altezza della polare sull'orizzonte (come l'Italia centrale)
  viaLattea: 0.45,                         // quota di stelle addensate nella fascia
};

const VERTICI_STELLE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float uScala, uNotte;
  attribute float aLum;
  varying vec3 vCol;
  varying float vFuoco;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * p;
    // Verso l'orizzonte la foschia le spegne; sotto l'orizzonte non ci sono.
    vec3 d = normalize(position);
    float basse = smoothstep(0.015, 0.22, d.y);
    vFuoco = uNotte * basse * aLum;
    vCol = color;
    gl_PointSize = uScala * (0.55 + 0.75 * aLum);
    #include <logdepthbuf_vertex>
  }`;
const FRAMMENTI_STELLE = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vCol;
  varying float vFuoco;
  void main() {
    #include <logdepthbuf_fragment>
    if (vFuoco <= 0.002) discard;
    // Disco morbido: piena al centro, spenta al bordo del punto (niente texture).
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float a = vFuoco * (1.0 - smoothstep(0.35, 1.0, r));
    gl_FragColor = vec4(vCol * a, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Numeri casuali ripetibili: le stelle sono le stesse ogni notte e in ogni partita. */
function _rng(seme) {
  let a = seme >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function creaStelle() {
  const n = STELLE.numero;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), lum = new Float32Array(n);
  const r = _rng(20261122);
  const _v = new THREE.Vector3();
  // Colore per temperatura: la maggior parte bianco-azzurre, poche giallo-arancio.
  const caldo = new THREE.Color('#ffd0a0'), freddo = new THREE.Color('#cfe0ff'), _c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    // Direzione in coordinate del cielo: distribuzione uniforme sulla sfera, più una fascia densa (Via Lattea).
    let x, y, z;
    if (r() < STELLE.viaLattea) {
      const t = r() * Math.PI * 2;
      // Fascia stretta attorno a un piano inclinato: somma di due sorteggi = addensamento al centro.
      const b = (r() + r() - 1) * 0.30;
      x = Math.cos(t); y = b; z = Math.sin(t);
      const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
      // Inclinazione della fascia rispetto all'equatore celeste.
      const inc = 62 * _gradi, ci = Math.cos(inc), si = Math.sin(inc);
      const y2 = y * ci - z * si, z2 = y * si + z * ci;
      y = y2; z = z2;
    } else {
      const u = r() * 2 - 1, t = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      x = s * Math.cos(t); y = u; z = s * Math.sin(t);
    }
    _v.set(x, y, z).multiplyScalar(STELLE.raggio);
    pos[i * 3] = _v.x; pos[i * 3 + 1] = _v.y; pos[i * 3 + 2] = _v.z;
    // Poche stelle luminose, molte deboli (curva ripida come le magnitudini vere).
    lum[i] = Math.pow(r(), 2.6);
    _c.copy(freddo).lerp(caldo, Math.pow(r(), 2));
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aLum', new THREE.BufferAttribute(lum, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), STELLE.raggio * 1.01);
  const materiale = new THREE.ShaderMaterial({
    uniforms: { uScala: { value: STELLE.dimensione }, uNotte: { value: 0 } },
    vertexShader: VERTICI_STELLE, fragmentShader: FRAMMENTI_STELLE,
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, depthTest: true, fog: false,
  });
  const stelle = new THREE.Points(geo, materiale);
  stelle.name = 'cielo-stelle';
  stelle.renderOrder = 1001;               // dopo la cupola (nessuna delle due scrive la profondità)
  stelle.frustumCulled = false;
  // L'asse del cielo punta alla polare: alto sull'orizzonte verso nord (-Z), inclinato come la latitudine.
  stelle.rotation.order = 'YXZ';
  stelle.rotation.x = (90 - STELLE.latitudine) * _gradi;
  stelle.onBeforeRender = (_r, _s, cam) => { stelle.position.copy(cam.position); stelle.updateMatrixWorld(); };
  return stelle;
}

/**
 * Crea luci, sfondo e nebbia della scena.
 * @returns {{ sole: THREE.DirectionalLight, luna: THREE.DirectionalLight, emisfera: THREE.HemisphereLight,
 *   readonly luceGiorno: number, readonly pienoGiorno: number, aggiorna(ora: number): boolean, invalida(): void,
 *   aggiornaNebbia(camera: THREE.Camera, punto: THREE.Vector3, conOrizzonte: boolean, seme: number, giorni: number): void }}
 */
export function creaCielo(scene, renderer = null) {
  scene.background = new THREE.Color(COLORE_CIELO);
  scene.fog = new THREE.Fog(COLORE_CIELO, NEBBIA[0], NEBBIA[1]);

  // ─── Luci: sole che segue l'ora del giorno, luna, luce emisferica cielo/terra ───
  // Di giorno sole forte e luce ambiente contenuta: il rilievo collinare si legge dal chiaroscuro.
  // Il colore "da terra" è la luce riflessa dal suolo: schiarisce le pareti verticali in ombra (mura,
  // cavaliere) e quasi non tocca il terreno, le cui facce guardano in alto.
  // Di notte una luna fredda e fissa (alta a sud-est) lascia il paesaggio scuro ma leggibile: niente shadow map in
  // tutto il motore, quindi la sua luce arriva al suolo anche sotto la chioma del bosco.
  const emisfera = new THREE.HemisphereLight('#dce8ec', '#8a7550', 0.45);
  scene.add(emisfera);
  const sole = new THREE.DirectionalLight('#fff0d4', 3.4);
  sole.position.set(-700, 420, 500);
  scene.add(sole);
  const luna = new THREE.DirectionalLight('#9fb4dc', 0);
  luna.position.set(600, 700, 750);
  scene.add(luna);
  const cupola = creaCupola();
  scene.add(cupola);
  const U = cupola.material.uniforms;
  U.uDirLuna.value.copy(luna.position).normalize();
  const stelle = creaStelle();
  scene.add(stelle);
  const S = stelle.material.uniforms;
  // Nuvole dentro la cupola (un solo oggetto): strato a quota NUVOLE.quota, almeno NUVOLE.sopra sopra la camera.
  const N = U, NV = NUVOLE, scalaRumore = NV.scala * 16, t0 = performance.now(), _vento = { x: 0.8, z: 0.6 };
  U.uRumore.value = texturaRumore();
  U.uRaggio.value = NV.raggio; U.uSfuma.value = NV.sfuma; U.uScalaRumore.value = scalaRumore;
  cupola.userData.nuvole = (cam) => {
    if (U.uCopertura.value <= 0.01) return;
    U.uAltezza.value = Math.max(NV.quota - cam.position.y, NV.sopra);
    const t = (performance.now() - t0) / 1000 * NV.vento;
    U.uPosNuvole.value.set((cam.position.x - _vento.x * t) / scalaRumore, (cam.position.z - _vento.z * t) / scalaRumore);
  };
  let _meteo = { stato: 0, periodo: -1 }, _stelleCoperte = 1;
  const _luce = new THREE.Color(), _grigio = new THREE.Color(), _colAria = new THREE.Color();

  const _col = new THREE.Color();
  const _dirSole = new THREE.Vector3(0, 1, 0);
  let _oraCielo = -1;
  let _luceGiorno = 1;                     // 0 notte → 1 giorno: la usa anche la nebbia
  let _pienoGiorno = 1;                    // 0 → 1 col sole da riempimento.da a riempimento.a gradi

  /** Luci e colori per l'ora del giorno. Restituisce false se l'ora è quasi la stessa dell'ultima volta. */
  function aggiorna(ora) {
    if (Math.abs(ora - _oraCielo) < 0.002) return false;  // ~7 s di gioco: niente da ridisegnare
    _oraCielo = ora;
    const { altezza, azimut } = posizioneSole(ora);
    const C = CICLO.colori;
    // 0 notte → 1 pieno giorno. La luce sale piano (pieno giorno a 14°, il sole pieno a 20°): la prima ora dopo
    // l'alba ha luce bassa e calda e ombre lunghe (deciso con l'utente, 28/11/2026; prima 8° e 10°).
    const giorno = smoothstep(-5, 14, altezza);
    _luceGiorno = giorno;
    // La luce ambiente (emisfera) sale prima del sole: sotto la chioma del bosco è l'unica luce che arriva, e con la
    // curva del sole il sottobosco restava quasi nero per due ore (deciso con l'utente, 28/11/2026). Il sole mantiene
    // la sua curva lunga: ombre lunghe e luce calda all'alba restano.
    const ambiente = smoothstep(-5, 8, altezza);
    const crepuscolo = Math.max(0, 1 - Math.abs(altezza - 1) / 9) * smoothstep(-8, -2, altezza);

    const a = altezza * _gradi, z = azimut * _gradi;
    // Direzione verso il sole (unitaria): la posizione della luce la sposta main.js per l'ombra vera (OMBRE_SOLE).
    _dirSole.set(Math.sin(z) * Math.cos(a), Math.max(Math.sin(a), 0.02), -Math.cos(z) * Math.cos(a)).normalize();
    sole.position.copy(_dirSole).multiplyScalar(1000);
    sole.intensity = CICLO.soleMax * smoothstep(-2, CICLO.soleBasso, altezza)   // prima pieno a 20°
      * THREE.MathUtils.lerp(1, CICLO.alto.fattore, smoothstep(CICLO.alto.da, CICLO.alto.a, altezza));
    sole.color.copy(C.soleGiorno).lerp(C.soleBasso, 1 - smoothstep(4, 26, altezza));
    luna.intensity = CICLO.lunaMax * (1 - giorno);

    emisfera.intensity = THREE.MathUtils.lerp(CICLO.emisferaNotte, CICLO.emisferaGiorno, ambiente);
    emisfera.color.copy(C.emisferaCieloNotte).lerp(C.emisferaCieloGiorno, ambiente);
    emisfera.groundColor.copy(C.emisferaTerraNotte).lerp(C.emisferaTerraGiorno, ambiente);
    const R = CICLO.riempimento, pieno = smoothstep(R.da, R.a, altezza);
    _pienoGiorno = pieno;
    emisfera.intensity += R.emisfera * pieno + R.basso * smoothstep(-3, 4, altezza) * (1 - pieno);
    emisfera.groundColor.lerp(R.terra, pieno);

    _col.copy(C.cieloNotte).lerp(C.cieloGiorno, giorno).lerp(C.cieloCrepuscolo, crepuscolo * 0.75);
    scene.background.copy(_col);                         // colore di fondo: non passa dal tone mapping
    coloreSchermo(_col, renderer);
    scene.fog.color.copy(_col);

    U.uOrizzonte.value.copy(_col);
    coloreSchermo(U.uZenit.value.copy(C.zenitNotte).lerp(C.zenitGiorno, giorno).lerp(C.zenitCrepuscolo, crepuscolo * 0.6), renderer);
    coloreSchermo(U.uAlone.value.copy(C.alonCrepuscolo), renderer);
    U.uCrepuscolo.value = Math.max(crepuscolo, 1 - smoothstep(2, 14, Math.abs(altezza))) * smoothstep(-8, -1, altezza);
    // Direzione vera del sole (anche sotto l'orizzonte: il disco scende dietro i monti).
    U.uDirSole.value.set(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a));
    U.uColoreSole.value.copy(sole.color);
    U.uSole.value = smoothstep(-3, 2, altezza);
    U.uLuna.value = 1 - giorno;

    // Stelle: si accendono col buio (prima le più luminose: la scala non è lineare) e girano con l'ora.
    S.uNotte.value = Math.pow(1 - smoothstep(-12, 2, altezza), 1.4) * _stelleCoperte;
    S.uScala.value = STELLE.dimensione * (renderer ? renderer.getPixelRatio() : 1);
    // Un giro completo in 24 ore, verso ovest (orario visto da sotto la polare).
    stelle.rotation.y = -ora / 24 * Math.PI * 2;

    // Nuvole: la parte al sole prende il colore del sole (rosa e arancio al crepuscolo, sull'alone), la pancia quello del
    // cielo verso il grigio; di notte restano appena più chiare del cielo (luna). Col coperto la luce si spegne nel grigio.
    const NC = CICLO.nuvole, coperto = smoothstep(2.5, 4, _meteo.stato);
    _luce.copy(NC.notte).lerp(NC.giorno, giorno).lerp(sole.color, 0.35 * (1 - giorno * 0.6) * smoothstep(-5, 2, altezza))
      .lerp(C.alonCrepuscolo, crepuscolo * 0.55);
    _grigio.copy(NC.coperto).multiplyScalar(0.15 + 0.85 * ambiente);
    N.uLuce.value.copy(_luce).lerp(_grigio, coperto * 0.8);
    N.uOmbra.value.copy(U.uZenit.value).lerp(NC.ombra, 0.6).multiplyScalar(0.12 + 0.88 * ambiente)
      .lerp(NC.rosa, crepuscolo * 0.45 * (1 - coperto));
    // Aria: il colore dell'orizzonte, appena verso lo zenit (azzurro chiaro); al crepuscolo prende il caldo dell'orizzonte.
    _colAria.copy(_col).lerp(U.uZenit.value, 0.15);
    _aria.x = _colAria.r; _aria.y = _colAria.g; _aria.z = _colAria.b;
    return true;
  }

  /** Meteo del momento: cambia le nuvole a ogni nuovo periodo (o con `?meteo=`). */
  function aggiornaMeteo(seme, giorni) {
    const m = meteoDelPeriodo(seme, giorni);
    if (m.periodo === _meteo.periodo && m.stato === _meteo.stato) return;
    const cambiaStato = m.stato !== _meteo.stato;
    _meteo = m;
    const st = NUVOLE.stati[m.stato];
    N.uCopertura.value = st.copertura; N.uMorbido.value = st.morbido; N.uScuro.value = st.scuro;
    // Le stelle si spengono con le nuvole (non si sa dove: tutte, in proporzione alla copertura).
    _stelleCoperte = 1 - 0.95 * st.copertura;
    // Vento: direzione per periodo (di solito da ovest), più forte col maltempo.
    const dir = (_hash(seme ^ 0x7e17, m.periodo) - 0.5) * 1.6 + Math.PI * 0.1, forza = 0.7 + 0.25 * m.stato;
    _vento.x = Math.cos(dir) * forza; _vento.z = Math.sin(dir) * forza;
    if (cambiaStato) _oraCielo = -1;      // ricolora le nuvole al prossimo aggiorna
  }

  // Nebbia: da vicino nasconde il bordo del mondo; allontanandosi si ritira per la vista d'insieme.
  // Di notte la nebbia, del colore del cielo notturno, si stringe: si vede bene solo attorno al punto
  // osservato. Le luci di case, castello e fuochi (future) dovranno ignorarla per restare visibili da lontano.
  function aggiornaNebbia(camera, puntoOsservato, conOrizzonte, seme, giorni) {
    aggiornaMeteo(seme, giorni);
    const dist = camera.position.distanceTo(puntoOsservato);
    const nebbia = conOrizzonte ? [NEBBIA_ORIZZONTE_INIZIO, visibilitaDelGiorno(seme, giorni)] : NEBBIA;
    // Aria: forza per luce (solo di giorno), meteo e foschia del giorno (giorno più velato = aria più densa).
    const velato = conOrizzonte ? THREE.MathUtils.clamp(Math.sqrt(ARIA.farNorma / nebbia[1]), 0.7, 1.4) : 1;
    _aria.w = _senzaAria ? 0 : _luceGiorno * _luceGiorno * ARIA.meteo[_meteo.stato] * velato;
    const nearGiorno = Math.max(nebbia[0], dist * 0.9);
    const farGiorno = Math.max(nebbia[1], nearGiorno + 3000);
    const g = _luceGiorno * _luceGiorno;   // la vista si allunga solo quando la luce è davvero tornata
    scene.fog.near = THREE.MathUtils.lerp(dist + CICLO.vicinoNotte, nearGiorno, g);
    scene.fog.far = THREE.MathUtils.lerp(dist + CICLO.lontanoNotte, farGiorno, g);
  }

  return {
    sole, luna, emisfera, cupola, stelle,
    get meteo() { return _meteo; },
    get luceGiorno() { return _luceGiorno; },
    get pienoGiorno() { return _pienoGiorno; },
    /** Direzione (unitaria) verso il sole: usarla al posto di sole.position, che segue il cavaliere con l'ombra vera. */
    get direzioneSole() { return _dirSole; },
    aggiorna,
    /** Forza il ricalcolo al prossimo aggiorna (nuova Scena: luci proprie di castello e mura). */
    invalida() { _oraCielo = -1; },
    aggiornaNebbia,
  };
}
