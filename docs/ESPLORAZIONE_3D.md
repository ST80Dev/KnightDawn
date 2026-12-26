# Esplorazione 3D — specifiche del prototipo minimo

> Obiettivo: capire se il 3D è sostenibile da sviluppatore singolo **prima** di investirci.
> Il prototipo è riuscito se, a fine M4, camminare sul terreno reale è fluido e piacevole.
> Se ci si impantana su camera, collisioni o prestazioni, si valuta come proseguire.
> La versione 2D resta nella cronologia git (commit `2c869fa`).
>
> **Esito della valutazione (novembre 2026): il prototipo prosegue.** Il gioco diventa **Carta e
> Scene** su un **mondo inventato, generato a ogni partita** (`docs/GDD.md` §2 *Il mondo*).
> Il terreno reale di Tavullia resta come scena di prova. Questo documento copre le Scene 3D,
> il terreno e il generatore del mondo (sezione «Carta e Scene»).

## Il minimo da raggiungere

Un'area reale di **2×2 km attorno a Tavullia**, con rilievo vero, un cavaliere low-poly in terza
persona che ci cammina sopra seguendo il terreno, e un castello low-poly in cui si può entrare dalla porta.

## Stile visivo

- Low-poly, *flat shading*, colori pieni: niente texture fotografiche.
  **Direzione decisa per dopo M4: simil-realistico, non iper-realistico**, per terreno, cavaliere e
  castello, spinto **al massimo con il solo codice**. Dettagli in M4, «Dopo la valutazione».
  Convenzioni di stile, materiali e piano del cavaliere: `docs/GRAFICA_3D.md`.
- Palette ispirata alla pergamena di `js/config.js` (`PALETTE`), adattata alla luce 3D.
- Colore del terreno per vertice, in base ad altitudine e pendenza (prato → bosco → roccia).
- Luce direzionale (sole) + luce emisferica + nebbia leggera per nascondere il bordo del mondo.

## Coordinate e unità

- 1 unità Three.js = **1 metro**. Asse Y verso l'alto.
- Origine (0,0,0) = centro dell'area, a quota 0 m s.l.m. (le Y sono quote reali in metri).
- Il centro dell'area è definito in `assets/terrain/*.json` (lat/lon + coordinate UTM 33N, EPSG:32633).

## Formato heightmap

**Non usare PNG a 16 bit:** il browser decodifica i PNG a 8 bit per canale e la precisione si perde.

- `assets/terrain/<nome>.bin` — griglia `Uint16` little-endian, riga per riga da nord a sud,
  valore = quota in **decimetri** (0–6553,5 m).
- `assets/terrain/<nome>.json` — metadati:
  ```json
  { "name": "tavullia", "cols": 257, "rows": 257, "cellSize": 7.8125,
    "sizeMeters": 2000, "center": { "lat": 43.8985, "lon": 12.7517 },
    "centerUTM": { "x": 319435.68, "y": 4863056.65 },
    "crs": "EPSG:32633", "minElev": 0, "maxElev": 0, "source": "TINITALY 10m" }
  ```
- Le coordinate del centro sono **da verificare**: sul DEM il punto cade su un versante a ~141 m,
  mentre il paese è dato a ~170 m; c'è un dosso a 172 m circa 250 m più a est. L'abitato è comunque
  dentro l'area. Spostare il centro = rilanciare lo script con `--lat/--lon`.

### Generazione (`tools/dem/`)

Gli script girano sul PC dell'utente, ma anche nell'ambiente cloud, che raggiunge le fonti su AWS
(Copernicus, Terrarium); TINITALY invece no (va scaricato a mano).
- `make_heightmap.py` — input: un GeoTIFF (TINITALY 10 m dell'INGV) oppure `--copernicus`, che legge
  la tile Copernicus GLO-30 pubblica su AWS senza registrazione. Riproietta in EPSG:32633, ritaglia
  2×2 km attorno al centro, ricampiona a 257×257 (**cubica**: la bilineare, ingrandendo dati a 30 m,
  lascia pieghe a griglia visibili con il flat shading) e scrive `.bin` + `.json`.
  Dipendenze: `rasterio` e `numpy`.
- `fetch_terrarium.py` — alternativa senza registrazione: scarica le tile pubbliche AWS
  "Terrarium" (`elevation-tiles-prod`), le decodifica (`(R*256 + G + B/256) - 32768`),
  le unisce e riusa la stessa pipeline. Qualità inferiore (dati ~30 m), ma utile per partire.
- `README.md` — istruzioni passo passo in italiano per l'utente.

### Fallback

Se il `.bin` manca, il gioco genera un **terreno procedurale collinare** con la stessa griglia e
mostra un avviso nel HUD. M1 non deve restare bloccata in attesa dei dati reali.

## Milestone

Ogni milestone si chiude solo dopo test nel browser da parte dell'utente.

### M0 — Pulizia e scheletro
- Rimuovere la parte 2D non più necessaria:
  `renderer.js` `tiles.js` `sprites.js` `world.js` `travel.js` `scenes.js` `title.js` `create.js`
  `saveui.js` `game.js` `castle.js` `main.js` · `sprites_preview.html` · `assets/sprites/` ·
  `docs/GRAFICA.md` `docs/WORLD_GEN.md` `docs/UI_GUIDE.md` `docs/MOBILE.md`.
- Conservare la logica: `config` `calendar` `knight` `combat` `events` `news` `save` + `js/data/`.
  Verificare che si carichino senza errori anche senza le scene 2D (correggere solo i riferimenti rotti).
- Copiare in `lib/three/` da npm `three@0.187.0`: `build/three.module.js`, `build/three.core.js`
  (il primo importa il secondo) e solo gli addon usati. Aggiungere `lib/three/LICENSE`.
- Nuovo `index.html` con importmap (`"three": "./lib/three/three.module.js"`) e `js/3d/main.js`:
  scena vuota con cielo, render loop, resize, contatore FPS con `F3`.
- **Accettazione:** pagina servita in locale senza errori in console, cielo visibile, FPS mostrati.

### M1 — Terreno
- `js/3d/terrain.js`: carica `.bin` + `.json` (o fallback), crea la mesh, colora i vertici, luci, nebbia.
- Espone `getHeight(x, z)` e `getSlope(x, z)` (gradi): le useranno gli altri moduli.
  L'interpolazione è sul **triangolo disegnato** (diagonale NE–SO), non bilineare: così la quota
  coincide esattamente con la superficie visibile (la bilineare può scostarsi di decine di cm).
- Camera libera di debug (orbitale) attivabile per ispezionare il terreno.
- `tools/dem/` completo con README.
- **Accettazione:** il rilievo è riconoscibile (con dati reali), almeno 60 FPS, nessuna cucitura visibile.
- **Stato:** implementata con dati Copernicus GLO-30 (quote 36–230 m). Camera di debug = OrbitControls
  (`lib/three/addons/`), attiva di default finché non esiste il cavaliere. `F3` mostra anche fonte dei
  dati, quota e pendenza sotto il cursore. **Completata** (test dell'utente superato).
- Nota per M2: con questi dati la pendenza massima è ~31° (punto più ripido, a nord del centro),
  quindi il limite di 35° in pratica non scatta: per provarlo, `kd.knight.cfg.pendenzaMax = 10` in console.

### M2 — Cavaliere
- `js/3d/knight3d.js`: cavaliere costruito con primitive (busto, testa con elmo, braccia, gambe,
  scudo, spada, mantello semplice), alto circa 1,8 m.
- Animazione procedurale: arti che oscillano in proporzione alla velocità, fermo = respiro leggero.
- Movimento: `WASD` o frecce, `Shift` per correre (camminata ~1,5 m/s, corsa ~5 m/s), rotazione fluida.
- Segue il terreno con `getHeight`; non sale su pendenze oltre ~35°; non esce dai bordi dell'area.
- **Accettazione:** camminata su e giù per le colline senza compenetrazioni né scatti.
- **Stato:** completata (l'unico rilievo dell'utente riguardava la camera, risolto in M3). Spada nel fodero al fianco sinistro (non in
  mano: si esplora, non si combatte). Gambe con IK a due ossa: ogni piede cerca il terreno reale sotto
  di sé, il bacino scende quanto serve (con un limite, per non accovacciarsi) e in pendenza il passo
  si accorcia; risultato misurato: piedi entro ~1,5 cm dal suolo anche sul punto più ripido. Ombra
  finta a disco adagiata sul terreno. La fase del passo avanza con la distanza percorsa, quindi
  i piedi non scivolano e, se una pendenza blocca il cavaliere, le gambe si fermano. Contro un pendio
  troppo ripido il cavaliere prova a costeggiarlo lungo un asse.

### M3 — Camera in terza persona
- `js/3d/camera.js`: camera alle spalle con inseguimento morbido (lerp).
- ~~Trascinamento del mouse per ruotare attorno al cavaliere~~ → **deciso con l'utente:** la vista guarda
  sempre dove guarda il cavaliere, come una "quasi prima persona"; non si gira attorno a lui per
  guardargli dietro. Quindi comandi classici: `W`/`S` avanti/indietro, `A`/`D` girano il cavaliere,
  trascinamento orizzontale del mouse = gira il cavaliere, verticale = alza/abbassa lo sguardo.
  Rotella per la distanza (limiti min/max).
- La camera non entra mai sotto il terreno; la direzione di movimento coincide con quella della camera.
- **Accettazione:** nessuna vista dentro le colline, nessun movimento nauseante.
- **Stato:** completata (test dell'utente superato). Camera sopra la spalla destra (il cavaliere
  sta in basso, la vista resta libera davanti); se un dosso alle spalle copre la linea di vista, la camera
  si alza per scavalcarlo. Girando da fermo il cavaliere fa piccoli passi sul posto. Il tasto `C` passa
  ancora alla camera libera di debug (OrbitControls). Parametri provabili da console: `kd.cam.cfg`.
  Misurato in headless: camera mai a meno di 45 cm dal suolo, linea di vista mai sotto il terreno.
  Ritocchi chiesti dall'utente (nov. 2026): all'indietro la velocità segue l'andatura (camminata 1,0, corsetta 2,4,
  scatto 3,2 m/s; prima 0,9 fissi), senza busto inclinato né mantello alzato; la rotazione con A/D parte con
  accelerazione costante (4,5 rad/s², piena a 115°/s in ~0,45 s) e si spegne subito lasciando il tasto: un tocco di
  0,1–0,15 s gira di 3–5° invece di ~17° (misurato in headless).

### M4 — Castello
- `js/3d/castle3d.js`: castello procedurale (mura, 4 torri, mastio, porta), posizionato su un punto
  configurabile e con fondamenta che si adattano al terreno (base che scende fino al suolo).
- Collisioni semplici (rettangoli/cerchi sul piano XZ) contro mura e torri; la porta resta attraversabile.
- **Accettazione:** si gira attorno al castello senza attraversare i muri e si entra dalla porta.
- **Stato:** completata (test dell'utente superato). Castello in mattoni, come le rocche
  malatestiane della zona: cinta di 38 m con scarpa, 4 torri tonde, mastio addossato al lato di fondo,
  torre-porta con passaggio ad arco (saracinesca alzata, battenti aperti), merli a coda di rondine,
  beccatelli, feritoie; ~6 500 triangoli, ~60 mesh. Sta sul colle a est del punto di partenza
  (`CASTLE_CFG` in `castle3d.js`: x 225, z 8, ~173 m), porta verso ovest; il cavaliere parte rivolto
  verso la porta. Mura e torri hanno ognuna la propria base sotto il punto più basso del terreno che
  coprono; la cima di ogni lato è 9 m sopra il suo punto più alto. **Cortile in piano** (richiesta
  dell'utente): terrapieno alla quota più alta del terreno interno (173,65 m; il terreno sotto scende
  fino a 171 m), le mura fanno da muro di contenimento; fuori dalla porta una rampa di 5 m (14°) con
  muretti raccorda il piano al pendio. Su siti più scoscesi andranno terrazzamenti con scalini: non
  fatti finché non serve. **Suolo** (cambio architetturale approvato): `componiSuolo()` in
  `terrain.js` unisce terreno e superfici costruite (`quotaSuolo()` del castello); cavaliere e camera
  usano il suolo, non più il terreno nudo. Collisioni: rettangoli a pezzi di 2 m
  (la scarpa sporge di più dove il terreno è basso) e cerchi per le torri; il cavaliere viene spinto
  fuori lungo la normale e quindi scivola lungo i muri. Camera: se un muro si mette tra cavaliere e
  camera, la camera scatta davanti al muro e poi torna indietro con calma; con un muro a destra la
  spalla rientra. Le pareti hanno una piccola luce propria (luce riflessa), altrimenti i lati in ombra
  escono quasi neri; il colore "da terra" della luce emisferica è stato schiarito per lo stesso motivo
  (sul terreno quasi non si vede). Misurato in headless: nessuna compenetrazione in 72 assalti alle
  mura, ingresso solo dalla porta, camera mai coperta da un muro (49 000 fotogrammi di prova).
- **Qui si valuta il prototipo** con l'utente: se e come proseguire.
- **Dopo la valutazione — realismo del terreno (deciso con l'utente, da fare se il prototipo prosegue):**
  il terreno a facce piatte dà l'idea di "generato al computer" (stacchi netti tra triangoli da 7,8 m).
  Provato e **scartato**: solo sfumare (smooth shading + macchie di colore) → tappeto uniforme, rilievo
  meno leggibile; micro-rilievo geometrico → invisibile dalla vista di gioco e mesh 4× più pesante.
  Direzione scelta, senza texture né asset esterni:
  1. Superficie sfumata (normali per vertice) **+ dettaglio procedurale nello shader** in coordinate
     mondo, su scale 0,5–10 m: ciuffi chiari/scuri, chiazze di terra, passaggio al bosco per pendenza.
  2. **Oggetti sparsi** con primitive e *instancing*: ciuffi d'erba, sassi, cespugli, alberi.
  Cambia lo stile scritto sopra: aggiornarlo quando si fa. Ombre nette su versanti: già regolabili con
  il rapporto sole/luce emisferica; ombre proiettate solo per cavaliere/castello.
- **Dopo la valutazione — stile simil-realistico da codice (deciso con l'utente):**
  - Obiettivo: proporzioni vere, materiali credibili, buona luce. **Non** fotorealismo.
  - Tutto generato via codice: materiali fisici (`MeshStandardMaterial`: metallo, ruvidità), texture
    generate a runtime (canvas o shader: pietra, intonaco, legno, metallo, stoffa), superfici sfumate,
    ombre proiettate, luce d'ambiente. Le texture generate dal codice non sono asset esterni.
  - Cavaliere: più segmenti e forme arrotondate, armatura metallica, mantello che si muove.
    Limite noto: con le sole primitive una figura umana resta un fantoccio dettagliato.
  - Castello: mura, merli, torri e mastio con pietra procedurale; è la parte che rende di più.
  - **Apporti esterni rinviati:** si decide solo dopo aver raggiunto il massimo con il codice.
    Regole già concordate per quel momento: una sola fonte per categoria (texture, vegetazione,
    personaggi); preferire licenze CC0 (CC-BY → file dei crediti); ogni elemento si prova in scena
    accanto a quelli procedurali e si scarta se stona; materiali ricolorati sulla nostra palette, nessuna
    luce o effetto propri dei pacchetti. Richiede di cambiare la regola 6 di `CLAUDE.md`.

- **Dopo la valutazione — rocca, borgo ed edifici (deciso con l'utente, fase a sé):**
  - Edifici di `docs/EARLY_GAME.md` §3 (stalla, taverna, sala d'armi, armeria/mercato, cappella) e di
    `docs/EVENTS.md` (fabbro, guaritore). Non stanno nel cortile attuale (36×36 m, mastio compreso).
  - **Confermato: due cinte**, come i borghi fortificati della zona (Tavullia compresa): **rocca** con
    mastio, sala d'armi, armeria, cappella; **borgo murato** addossato con stalla, taverna, mercato,
    fabbro e una sua porta.
  - Da decidere più avanti: come trattare i castelli e i borghi di paesi o città molto grandi o
    importanti nel gioco (scala, numero di edifici, prestazioni).
  - Edifici generati da codice (regola 6). **Non si entra negli edifici**: avvicinandosi alla porta
    si apre la Carta del cronista. Niente interni 3D.
  - Gli edifici poggiano sul suolo composto (`componiSuolo`): ogni edificio porta la sua quota.
  - **Luci notturne** (richiesta dell'utente): finestre di case, torce di castello e porte, fuochi
    di bivacco. Di notte devono essere gli unici punti visibili da lontano: fiamme e finestre con
    materiali luminosi che ignorano la nebbia (`fog: false`); luce vera sull'intorno (`PointLight`)
    solo per poche sorgenti vicine al cavaliere, per restare nei 60 FPS. [Probabile] serve un limite
    di luci attive, scelte per distanza.
    **Prova fatta:** due torce ai lati della porta del castello (`castle3d.js`, `TORCIA`): staffa,
    manico, fiamma e alone (sprite additivo) che ignorano la nebbia, una sola `PointLight` tra le due
    (intensità 18, raggio 16 m), tremolio; si accendono al crepuscolo (`aggiornaLuci(t, buio)`). Di
    notte dal punto di partenza (225 m) si vedono come due punti luminosi.
  - **Persone con cui parlare (deciso con l'utente):** niente aloni permanenti su tutti. Tre livelli:
    da lontano nessun segno (al più indizi naturali: chi ti guarda, chi fa un cenno, chi sta in
    disparte); entro ~8–10 m chi ha qualcosa da dire mostra un **piccolo simbolo sopra la testa** in
    stile manoscritto (sigillo o pergamena, diverso per incarico, informazione, commercio); vicinissimo
    compare «E: parla» col nome, se noto. Simbolo come sprite (costo trascurabile); un contorno luminoso
    vero richiede post-elaborazione: semmai solo sul personaggio inquadrato. Le azioni costano la loro
    durata plausibile (`docs/GDD.md` §3).

- **Dopo la valutazione — movimento e viaggio (deciso con l'utente):** a scala reale anche 200 m di
  corsa sono lunghi; il terreno **non** si miniaturizza. Due scale, ognuna coerente:
  - **Locale, 1:1**: a piedi nell'area attorno a sé (castello, borgo, dintorni). Velocità a piedi
    invariate: la lentezza è voluta (il garzone parte a piedi, `docs/EARLY_GAME.md`).
  - **Cavallo**: trotto ~4 m/s, galoppo ~12–14 m/s. Milestone a sé (modello e animazione da codice).
  - **Viaggio su mappa** per i km: si sceglie la destinazione, il tragitto si risolve in tempo di gioco,
    Passi, Forza ed eventi di viaggio (logica già esistente, agganciata da M5 e dalla Carta). **Ci si può fermare
    quando si vuole**: si carica il blocco di terreno in quel punto e si esplora in 3D; poi si riparte
    dalla mappa. Anche gli eventi (imboscate, incontri) possono fermare il viaggio e portare in 3D lì.
  - **"Vai a"** dentro l'area locale (300 m–1 km): destinazione indicata, dissolvenza, il tempo avanza
    quanto servirebbe a piedi. Un moltiplicatore di velocità al massimo 2x, solo come comodità: a 4x e oltre
    animazione e camera diventano nauseanti e non basterebbe comunque per i km.
  - Tempo: sulla Carta segue la **distanza**; nelle Scene il **tempo reale compresso** (×15 di giorno,
    ×60 di notte; deciso in M5, `docs/GDD.md` §3). Le due scale non coincidono, ed è voluto.
  - **Andature — fatto** (dopo il test di M4: a passo d'uomo, senza niente da fare nel terreno, anche
    1 km di dintorni richiede troppo tempo reale): **corsetta 3,2 m/s** come andatura normale (`W` o
    freccia su), **scatto 6 m/s** con `Shift`, **camminata 1,5 m/s** con l'interruttore `Ctrl` (indicatore
    in basso a destra). Valori provvisori: si potrà tornare più bassi quando il terreno avrà contenuti
    (velocità alte riducono la scala percepita). In M5 lo scatto costerà più Forza. L'animazione dipende
    dalla velocità reale (riferimenti fissi 1,5 e 5 m/s), non dai parametri; in corsa il bacino scende
    meno (fase di volo). Rischio noto: Ctrl+W chiude la scheda del browser e la pagina non può impedirlo
    (con le frecce non succede).
  - **Pendenza e velocità — fatto** (`knight3d.js`, parametri in `kd.knight.cfg`): curva tipo Tobler
    sulla pendenza nella direzione di marcia (misurata 1 m avanti), ammorbidita per il gioco
    (`pendenzaK` 2 invece di 3,5): ×1,1 sulle discese dolci (~3°), più lento in salita e sulle discese
    ripide, **mai sotto ×0,5** (sul punto più ripido, ~30°: cammino 0,75 m/s, corsa 2,5 m/s). Di traverso
    si rallenta poco. Anche il blocco a 35° ora conta la pendenza del passo, non quella del versante:
    un pendio ripido si può tagliare di traverso. F3 mostra pendenza di marcia e fattore.
  - **Gradini, scavalcamento, pendenza a 40° — fatto** (deciso con l'utente, nov. 2026; prima ogni stacco del
    suolo, anche di pochi cm come il bordo della carreggiata o l'attacco di un ponte, valeva come una parete):
    - *Gradino automatico* fino a **0,4 m** (`cfg.gradino`): uno stacco più ripido del limite ma basso si sale
      camminando, purché oltre il bordo si stia in piedi (così un pendio ripidissimo non passa per una fila di
      gradini). Il corpo raggiunge la quota nuova in pochi decimi di secondo (`stato.yVis`), i piedi la trovano
      già da soli.
    - *Scavalcamento con `Spazio`*, contestuale, **niente salto libero** (il gioco non è un action game): ostacoli e
      stacchi tra 0,4 e **1,2 m** (`cfg.scavalcoMax`; la traversa alta dei recinti è a ~1,17 m) entro ~1 m davanti,
      profondi al più 1,5 m; atterraggio libero, non più di 1,5 m sotto. ~1 s, gambe raccolte e mano sull'ostacolo.
      L'HUD invita («Spazio: scavalca» / «sali») quando si può. Oltre 1,2 m non si passa: niente arrampicata.
    - *Collisioni con l'altezza* (cambio architetturale approvato): scatole e cerchi possono avere `cima` (quota
      assoluta della sommità); `spingiFuori(x, z, r, yPiedi, superabile)` ignora ciò che ha la cima entro
      yPiedi + superabile. Senza `cima` un ostacolo è un muro alto (tutti quelli di prima). Con la cima: parapetti
      delle rampe di rocca e Tavullia, cataste, botti, recinti (`edifici3d.js`), rocce, tronchi caduti e muretti a
      secco (`vegetazione3d.js`, sommità per tipo e per istanza). Le rocce entro 40 cm fanno anche suolo
      (`quotaOstacoli`, terzo argomento di `componiSuolo`): ci si sale sopra. Effetto collaterale voluto: una roccia
      **sotto** un ponte non ferma più chi cammina sull'impalcato. Le altezze si leggono dagli ostacoli stessi
      (`spingiFuori` con `superabile` crescente), così lo scavalcamento vale per ogni modulo senza conoscerne le forme.
      Cavallo e persone restano ostacoli pieni. I ponti non hanno parapetti scavalcabili (si cadrebbe nel fiume).
    - *Pendenza massima in salita* **40°** (era 35°), con fatica tra 35° e 40° (velocità fino a metà al limite).
      Non è un limite universale: su roccia a gradoni si sale anche di più, su ghiaione e fango meno; quando ci
      saranno i tipi di superficie andrà per tipo. Sui dati a 30 m pareti e gradoni sono appiattiti, quindi 40°
      misurati sono pendii veri più ripidi. Le pareti (48°) contano solo sul terreno naturale (`getSlopeNaturale`).
    - Scendere da uno stacco non ha ancora limiti (oltre ~1 m arriveranno i danni, con le cadute).
  - **Pendenza e fatica — fatto in M5**: il consumo di Forza cresce con la distanza, la salita e
    l'andatura. Sulla Carta la salita costerà anche tempo; nelle Scene il tempo è quello reale compresso.
  - **Cadute** (dopo M5): oltre ~30–35° in discesa o di traverso, probabilità di scivolare per metro che
    cresce con pendenza e velocità (correndo molto di più); scivolata di qualche metro, danno alla Salute,
    costo di Forza; avviso "terreno ripido" nell'HUD. È un rischio scelto, risolto come un evento:
    **non** una prova di abilità (il gioco non è un action game). Oggi la discesa non ha limiti.
  - Cavallo: stessa curva con parametri propri (sale bene i pendii moderati, scende i ripidi con molta
    cautela, rifiuta prima di un uomo, indicativamente oltre 25–30°).
  - Richiede il **terreno a blocchi** e il caricamento del blocco accanto al bordo (prima con
    dissolvenza, poi senza stacchi). Estensione del mondo, formato e provenienza dei dati sono decisi
    in «Carta e Scene», più sotto.
  - Fermarsi "nel nulla" offre qualcosa solo con vegetazione e oggetti sparsi: vanno fatti insieme.

### M5 — Aggancio alla logica esistente (ridotta, dopo la valutazione di M4)
Nel 2D 1 Passo era 1 tile; ora il **Passo è solo un'unità di tempo** (~3 ore, `docs/GDD.md` §3).
- **Tempo reale compresso (ricalibrato con l'utente dopo la prima prova):** il primo modello (tempo
  per distanza, 12 km per Passo) dava ~30 minuti di gioco ogni 10 minuti reali e un'ora canonica ogni
  ~ora reale: nelle Scene il tempo era quasi fermo. Ora `TEMPO_SCENA` in `config.js`: **×15 di giorno**
  (Prima–Vespri: un'ora canonica ogni 12 minuti reali) e **×60 di notte** (Compieta–Lodi: ogni
  3 minuti), anche da fermi. `METRI_PER_PASSO` e la regola della salita restano per la Carta.
- **`Calendar` accumula frazioni di Passo** (`avanzaTempoReale`, `avanzaMinuti`, `avanzaFinoA`).
  Veglia: il giorno si ricava dai Passi (8 Passi = 1 giorno), non più un giorno per Passo.
- **Forza per distanza:** nuova funzione in `Knight` che riceve metri, dislivello e andatura (solo
  numeri: niente Three.js, regola 9). Scala: 1 di Forza ≈ 300 m in piano per il moltiplicatore dell'andatura
  (deciso con l'utente, 28/11/2026; prima camminata ×1 e corsetta ×1,5): **camminata ×0** in piano, **corsetta ×1**
  (80 di Forza ≈ 24 km, ~1,5 h reali, ~15 h di gioco; una giornata di corsa continua di 14 km ≈ 47), **scatto ×3** (80 ≈ 8 km, ~17 min reali); un metro di salita vale ~6,7 m in piano
  e pesa almeno ×1 a qualunque andatura (600 m di salita ≈ 13 di Forza anche camminando). `TRAVEL_COST` per
  bioma resta per la Carta.
- **Forza a 0:** niente corsa né scatto, solo camminata.
- **Recupero da fermi** (deciso con l'utente): ~10 Forza per Passo di gioco trascorso da fermi
  (`VIAGGIO.FORZA_RIPOSO_PER_PASSO`, ~3,3 l'ora), con lo **stesso ritmo** in tutti i modi in cui passa
  il tempo: aspettando davvero, con `T` o con `R`. Nessuno conviene più degli altri. **Camminando** (o all'indietro, a
  piedi) si recupera un terzo del riposo (`VIAGGIO.RECUPERO_CAMMINATA`, ~+3 ogni 18 minuti reali): un cavaliere allenato
  riposa camminando (deciso con l'utente, 28/11/2026). In corsetta e di scatto non si recupera. Effetto noto: nelle Scene la Forza pesa poco (10 minuti di corsetta ≈ −10, 12 minuti
  fermi ≈ +10); conterà soprattutto sulla Carta, nei giorni di viaggio.
- **Avanza** con `T` (solo da fermi): salto atomico all'inizio della prossima ora canonica, di giorno
  o di notte. Serve a non dover aspettare davvero (il tramonto, un incontro…): i 12 minuti reali per
  ora valgono per il tempo in cui si fa qualcosa.
- **Riposa** con `R` (solo da fermi), scorciatoia per il riposo pieno: da Vespri in poi si dorme
  all'addiaccio fino a Prima (da Compieta: 9 ore, +30 Forza); di giorno una sosta di un Passo
  (~3 ore, +10 Forza). Con la Forza piena di giorno rimanda a `T`.
- **Pausa** con `P`: nulla scorre. La scheda nascosta ferma il ciclo di disegno: pausa automatica.
- **Ciclo giorno/notte:** sole che segue l'ora (alba alle 5:45, tramonto alle 18:45, massimo 55°; dal 28/11/2026, prima alle 5 e alle 20), colore
  di luce, cielo e nebbia; crepuscolo caldo; la luce propria delle mura e l'ombra del cavaliere si
  abbassano. Niente stagioni per ora. **Notte (ritoccata dopo la prova dell'utente):** buia, luna
  debole; la nebbia, del colore del cielo notturno, si stringe attorno al punto osservato (nitido
  fino a ~15 m, buio pieno a ~110 m oltre la camera): si vede bene solo vicino, il castello a 225 m
  sparisce. Parametri in `CICLO` (`cielo.js`, prima in `main.js`).
- **Luna perenne più forte** (28/11/2026, idea dell'utente). `lunaMax` da 0,45 a **1,0** (prima del 18/11
  era 1,1); emisfera notturna e nebbia non si toccano. Misurato sui pixel di una schermata notturna nel
  bosco fitto: sulle facce rivolte in su la luna dava già l'**83 %** della luce (irradianza 0,120 contro
  0,025 dell'emisfera), quindi è lì la leva — ed essendo direzionale dà rilievo dove l'emisfera appiattisce.
  Non ci sono shadow map in tutto il motore, così la luna illumina il suolo anche sotto la chioma. Suolo del
  bosco da 6 a 12 su 255, tronchi da 14 a 23, cespugli da 19 a 30, mediana del fotogramma da 4,9 a 9,9 (lo
  schermo sotto 16 su 255 dal 93 % al 76 %). «Di notte si vede bene solo vicino» resta: lo fa la nebbia.
- **Luce ambiente scollegata dal sole** (28/11/2026, richiesta dell'utente: bosco meno buio nelle ore
  scure). Il sole conserva la sua curva lunga (pieno a 20°: luce bassa, calda, ombre lunghe nella prima
  ora), l'emisfera torna a salire su `smoothstep(−5°, 8°)`. Sotto la chioma l'emisfera è l'unica luce che
  arriva, e con la curva del sole il sottobosco restava quasi nero per due ore: all'alba (5:45) l'ambiente
  passa da 0,210 a 0,256, alle 6:00 da 0,278 a **0,364**, alle 6:30 da 0,416 a 0,450; il giorno pieno e la
  notte non cambiano. Insieme: colore «da terra» dell'emisfera notturna da `#2c2a2a` a `#363330` (illumina
  le facce verticali e in basso, cioè i tronchi e il sotto delle chiome, non il suolo, che guarda in su) ed
  estremo scuro della lettiera alzato (sotto, «Shader del suolo»). Misurato nella pagina: emisfera 0,256
  alle 5:45 e alle 18:45, 0,364 alle 6:00, 0,160 di notte con terra `#363330`.
- **HUD in HTML:** data (o «Veglia · giorno N») con l'ora, Forza, Salute, Volontà, Onore.
- **Salvataggio locale** (localStorage, come da `CLAUDE.md`): posizione e direzione del cavaliere,
  terreno corrente, stato di `Knight` e `Calendar`, autosalvataggio. Supabase abbandonato (deciso
  con l'utente: lo spazio gratuito è esaurito); tolte da `save.js` anche le sezioni 2D.
- `Calendar.velocita` (secondi reali per Passo) non serve nelle Scene: resterà per la Carta.
- **Accettazione:** il tempo scorre anche da fermi, un'ora canonica ogni ~12 minuti reali di giorno
  e ~3 di notte, e si ferma con `P`; sole, cielo e luce seguono l'ora; la Forza cala con la distanza,
  di più correndo e in salita; a Forza 0 si cammina soltanto; `R` riposa di giorno e fa dormire fino a
  Prima di sera; ricaricando la pagina si riparte dal punto salvato con data e attributi salvati.
- **Stato: completata** (novembre 2026). Provati dall'utente su Pages: ritmo del tempo, giorno/notte,
  notte buia con visibilità solo vicina, torce della porta, `T`, `R`, pausa. **Verifiche dell'utente in
  sospeso** (si è deciso di passare a M6 senza aspettarle; rischio basso, già verificate in headless):
  ripresa dal salvataggio dopo il ricaricamento (posizione, ora, Forza; `F8` riparte da zero) e Forza
  a 0 (solo camminata, `R` la ricarica; per provarla: `Knight.forza.cur = 0` dalla console).
  Misurato in headless: 4 s da fermi di giorno = 0,0056 Passi (atteso 0,0057), 3 s di notte = 0,0163
  (atteso 0,0167); in pausa il tempo non cambia; dormire da Compieta porta a Prima del giorno dopo; la
  sosta di giorno dà +10 Forza e 1 Passo; da fermi 4 s di giorno danno +0,053 Forza (atteso 0,053) e
  `T` da 0,3 del Passo +7; dopo il ricaricamento posizione, tempo e attributi sono identici; F8
  ricomincia da zero.
  Rimandati, fuori da M5: le stagioni non cambiano la durata del giorno; velocità della Carta da
  allineare (GDD 3–60 s per Passo, `calendar.js` 4–30); eventi già scritti con costi in Passi interi
  da rivedere quando si agganciano alle Scene.
  **Un Passo per ogni ora canonica** (Prima, Terza, Sesta, Nona, Vespri, Compieta, Mattutino, Lodi;
  il giorno comincia a Prima, ~6:00), nel pannello di stato in alto a destra; F3 mostra Passi,
  frazione, ora, rapporto giorno/notte, altezza del sole e Forza esatte. `F8` nuova partita (con
  conferma). Salvataggio automatico ogni minuto, quando si lascia la pagina e dopo ogni riposo.

## M6 — Prototipo del generatore del mondo (Carta e Scene) — fase corrente

Design di gioco e regole di generazione in `docs/GDD.md` §2 *Il mondo* e §3 *Viaggio*. Qui la tecnica.

**Ordine proposto:** M5 (completata) → **M6, prototipo del generatore** (Carta più una Scena
generata, con passaggio Carta ↔ Scena) → rocca e borgo → vegetazione e oggetti sparsi → luoghi, fazioni e nomi
generati.

**Il rischio maggiore è la credibilità del rilievo nelle Scene.** Una Scena di 2×2 km copre circa
2×2 celle della Carta: dalla Carta riceve solo l'andamento d'insieme. Valli e crinali alla scala di
Tavullia (300–800 m) nascono dal **dettaglio della Scena**, che deve dipendere solo dalle coordinate
del mondo (niente erosione idraulica per blocco: lascerebbe giunture). L'erosione della Carta serve per
le grandi valli fluviali e per le catene. Rischio tipico del rumore: conche chiuse sparse (alcune
possono diventare stagni; troppe tradiscono il generatore).

### Piano approvato (novembre 2026): 8 passi, ciascuno provato nel browser

(Il passo 5, orizzonte, è stato inserito dopo il passo 4 su richiesta dell'utente: i passi successivi
sono slittati di uno. Nelle note dei passi 1–4 «passo 5/6/7» vanno letti come 6/7/8.)

1. **Seme e rumore deterministici; vista di sviluppo della Carta** (tasto `M`, oppure `?carta`
   nell'indirizzo): seme, rilievo ombreggiato del continente (fase 1), livello del mare per quantile,
   tempo di generazione e codice di controllo. *Prova:* semi diversi → mondi diversi; stesso seme →
   stesso codice di controllo, anche su un altro browser.
   **Stato: fatto, da provare dall'utente.** Generazione ~250–350 ms per Carta (niente Web Worker per
   ora). Stesso codice di controllo in Node e in Chromium (stesso motore V8: la prova su Firefox resta
   all'utente). Forma: fBm con dominio deformato più una scala molto grande (golfi, mari interni,
   penisole), mare per quantile al 10–22 %, inclinazione per seme (più mare da un lato). **Bordi liberi**
   come nel 2D (`docs/WORLD_GEN.md` in `2c869fa`: «niente anello d'acqua forzato»): terra o mare secondo
   il rumore, con una leggera spinta verso il mare negli ultimi 40 km; il mondo non è sempre un'isola.
   (Una prima versione forzava il mare lungo i bordi e alzava il mare al 25–38 %: scartata, violava la
   regola.) Catene lungo le linee di zero di un rumore liscio su grande scala (linee lunghe e sinuose),
   con contrafforti *ridged*, in tratti scelti da una maschera la cui soglia si cerca perché le catene
   coprano il 4,5–10 % della terra. Limiti noti: i mari chiusi sono ancora «mare» (laghi e mari si
   distinguono al passo 4); l'interno è piatto finché il passo 2 non aggiunge colline e quote in metri;
   isole al largo rare. Un bordo di terra è un **confine invalicabile** (deciso con l'utente).
   La vista colora **solo la quota**, a un tono (più alto = più scuro), con legenda: la prima scala
   verde-ocra-bianco si leggeva come biomi (prati, deserti, neve), che arrivano al passo 6.
2. **Quote in metri e massicci isolati** (fasi 2–3); al passaggio del mouse quota e coordinate della
   cella. *Prova:* pianure 0–200 m, colline 200–700 m, catene 1500–3500 m; istogramma delle quote.
   **Stato: fatto, da provare dall'utente.** Un campo «composto» (pianure + colline + catene) si
   rimappa in metri con una curva a fasce fissate per quantile sulla terra: pianura 0–200 m (~65 %),
   collina 200–700 m (17–25 %, GDD ~20 %), pedemonte 700–1500 m (5–9 %), montagna da 1500 m alla cima
   (4,5–10 %, cima 2800–3500 m per seme). Dentro le fasce la curva è lineare sul valore composto, tranne
   la montagna, mappata per rango (curva r^1,25): in lineare pochi picchi schiacciavano le catene appena
   sopra i 1500 m. Colline: zone da un campo su grande scala e dai fianchi delle catene, con rampa larga
   (salgono gradualmente dalla pianura) e rilievo interno ad alto contrasto. Catene: creste e selle
   anche sulla spina. Massicci isolati: 3–7 per seme, 1500–3000 m, raggio 9–19 km, a ≥ 25 km dalla
   costa, ≥ 50 km dalle catene e ≥ 100 km tra loro, coni irregolari (raggio variabile con la direzione,
   senza trigonometria). Fondali fino a −2500 m. Vista: quota e fascia sotto il cursore, istogramma a
   passi di 100 m, parti per fascia, massicci cerchiati. Generazione ~350–550 ms.
   **Misura del rilievo** (dislivello mediano in finestre di 5×5 km, 8 semi): pianura ~30 m, collina
   180–250 m, pedemonte 380–700 m, montagna 500–810 m (90° percentile 1000–1500 m). Riferimento:
   Tavullia ha 194 m di dislivello in 2 km. Le prime versioni avevano colline a 100–140 m e montagne a
   400–550 m: troppo dolci. Le valli fluviali (passo 4) e il dettaglio delle Scene (passo 3) aggiungono
   rilievo. Limiti noti: a 1 km per cella le colline restano «a macchie» finché il drenaggio non scava
   le valli; dove due linee di catena si incrociano può nascere un nodo montuoso a macchia.
   **Ritocco (richiesta dell'utente): massicci meno identici e meno piramidali.** Ognuno ha un tipo (cupola,
   cono a fianchi concavi, cresta allungata 1,8–2,8 volte, gruppo di 2–4 cime), un profilo misto
   cono/conca/cupola con pesi propri, un versante più ripido dell'altro, contorno a lobi, spalle e
   terrazzi a quote diverse secondo la direzione, creste ridged sui fianchi; almeno 30 km dal bordo della
   Carta. Posizione, raggio e cima restano quelli di prima (stesso generatore).
3. **Scena dalla Carta con il dettaglio**: clic sulla Carta → blocco 257×257 (interpolazione liscia +
   dettaglio su più scale in coordinate del mondo) passato a `terrain.js` nello stesso formato;
   coordinate locali; `M` riporta alla Carta. Il mondo generato diventa l'avvio predefinito, Tavullia
   si carica con `?terreno=tavullia`; il salvataggio tiene seme e posizione nel mondo. *Prova:*
   confronto con Tavullia, a occhio e con i percentili della pendenza in F3; due blocchi vicini combaciano.
   **Stato: fatto, da provare dall'utente.** `js/mondo/scena.js`: quota del mondo = Carta interpolata
   con una B-spline cubica (liscia, senza pieghe a griglia) + fBm «eroso» (alla Quílez: le ottave fini si
   smorzano dove la pendenza accumulata è forte), 6 ottave da 1400 m a ~44 m (più fini davano solo
   tremolio sotto la griglia da 7,8 m). Ampiezza dalla quota della Carta: ~8 m in pianura, cresce forte
   dalla collina (rampa 120–420 m), tetto 480 m in montagna; piena anche sulla costa. Generazione di una
   Scena 20–30 ms; giuntura tra blocchi vicini 0 m (la quota è funzione pura delle coordinate del mondo).
   `terrain.js` esporta `createTerrain` (griglia in memoria). In `main.js` un «suolo» intermedio rimanda al
   terreno attivo: si cambia Scena senza ricaricare la pagina; il castello resta solo a Tavullia
   (`?terreno=tavullia`). Mare: superficie a quota 0 se la Scena scende sotto; il cavaliere non entra
   oltre 0,6 m d'acqua; la camera non va sotto il pelo dell'acqua. Carta (tasto M): mostra il mondo della
   partita con il cavaliere; clic sulla terra = Scena centrata lì (anche da un'anteprima di un altro seme,
   che diventa il mondo della partita). Salvataggio: seme, centro della Scena e posizione. Nuova partita
   (F8) = nuovo mondo a caso; si parte in collina (250–600 m) vicino al centro della Carta. F3: pendenze
   della Scena (p50, p90, p99) e posizione nel mondo. Sulla Carta il fondale vicino alla costa è passato
   a −40 m: a −5 m l'interpolazione spostava la costa al largo e il mare quasi spariva dalle Scene.
   **Misure** (seme 48213; pendenza p50 / p90 / p99): Tavullia 8,5° / 13,1° / 19,9° (36–230 m); collina
   bassa 8,2° / 13,3° / 19,2° (173–507 m); collina 10,4° / 18,5° / 26° (331–664 m); pedemonte 16° / 29° /
   38°; montagna 21° / 37° / 48° (le prime versioni: 28° / 47° / 58°, quasi impraticabile con il limite di
   35° del cavaliere); pianura 0,6° / 1,1° / 1,7°. Limiti noti: le montagne sono «a panettone», senza
   creste nette né valli a V (attese dal drenaggio, passo 4); i colori del terreno sono quelli di Tavullia
   (relativi alla quota del blocco, a quadretti dove la pendenza passa le soglie del bosco): si rifanno con
   i biomi (passo 6); dentro una Scena la costa è un arco dolce; si esce da una Scena solo dalla Carta.
4. **Drenaggio sulla Carta**: riempimento delle conche (*priority-flood*), direzioni di flusso, flusso
   accumulato, fiumi e laghi (fase 5); valli scavate in proporzione al flusso (fase 4, versione semplice;
   se non basta, erosione fluviale *stream power*, da decidere guardando il risultato). *Prova:* verifica
   automatica che ogni fiume scenda sempre e finisca in mare o in un lago.
   **Stato: fatto, da provare dall'utente.** In `carta.js` (fasi 4–5, su una quota qualunque):
   - acque: mare (collegato al bordo o ≥ 1500 km²), lago costiero (specchio chiuso più piccolo, a quota 0),
     lago in quota; foci = mare, laghi costieri e bordi di terra (il fiume esce oltre il confine);
   - micro-rilievo delle pianure (±6 m su 12 km), poi primo drenaggio → valli: letto a quota − 8·√bacino
     (al massimo il 45 % della quota), corretto perché scenda sempre; versanti abbassati verso il letto
     con profilo a V entro 1,5–8 km, mai sotto il letto (lo scavo non crea conche);
   - secondo drenaggio: conche profonde > 3 m e ampie ≥ 4 km² → laghi (40–90 per seme); le altre colmate;
   - riempimento senza ε (priority-flood, Barnes et al. 2014); direzione verso una vicina più bassa, a caso
     (hash) tra quelle entro il 90 % della più ripida (sennò righe parallele sui pendii uniformi); zone
     piatte col gradiente combinato di Barnes, Lehman e Mulla (2014), laghi compresi; bacini in ordine
     topologico. Niente cicli per costruzione. Fiume = bacino ≥ 150 km².
   `js/mondo/verifica.js` → `verificaFiumi`: ogni cella di fiume seguita fino alla foce; il letto non sale
   (fuori dai laghi), nessun ciclo, foce in mare, lago o oltre il confine. **8 semi: superata, risalita
   massima 0,000 m.** La vista della Carta disegna fiumi (larghezza dal bacino) e laghi, e riporta sorgenti,
   foci ed esito della verifica. Carta ~0,7–0,85 s (Web Worker non ancora necessario, ma vicino).
   Tentativi scartati: scavo «quota − profondità» (creava 500 laghi); rugosità dopo lo scavo (non toglieva
   le righe parallele, che venivano dalle zone piatte); zone piatte = sole celle colmate (cicli al confine
   con i laghi). Misure: dislivello in 5 km, collina ~245 m (prima 180–250), montagna 570–760 m.
   Limiti noti: sui fondovalle piatti il fiume può fare lunghe diagonali dritte; nelle Scene le valli della
   Carta sono larghe chilometri (in 2 km se ne vede un fianco) e non c'è ancora acqua né alveo: passo 5;
   i laghi in quota nelle Scene sono conche asciutte (passo 5); la pioggia è uniforme (con l'umidità del
   passo 6 i bacini cambieranno).
   **Ritocchi (richiesta dell'utente: fiumi troppo rettilinei, angoli a 90°, laghi «a pettine»).**
   - Tracciati curvi (`tracciaFiumi` in `carta.js`, `carta.fiumi`): rete in tronchi (a ogni confluenza
     prosegue il ramo più lungo a monte), punti delle celle spostati da un campo dolce (fino a 0,42 km in
     pianura, 0,12 in montagna; stesso punto per tutti i tronchi di una cella, quindi si agganciano),
     angoli arrotondati (Chaikin), anse laterali con lunghezza d'onda 2–9 km e ampiezza fino a 0,65 km,
     grandi in pianura e collina, piccole in montagna, nulle agli estremi. Sono questi i tracciati da
     scavare nelle Scene al passo 6. La vista della Carta li disegna al posto delle catene di celle.
   - Laghi: lago = l'intera conca colmata (fino allo sfioro) se profonda oltre 3 m in qualche punto e
     ampia ≥ 4 km² (contando solo le celle profonde, i canaletti davano laghi a strisce); nelle zone
     piatte i corsi minori scavano solo il proprio canale (che apre il varco e svuota la conca; senza, i
     laghi diventavano ~500, con i versanti a V i solchi vicini si abbassavano a vicenda); le dita larghe
     una cella si tolgono (una passata). 25–53 laghi per seme; verifica dei fiumi superata su 5 semi.
   **Secondo ritocco (utente: ancora troppi rettilinei, laghi poco verosimili).**
   - Le valli dei fiumi (bacino ≥ 150 km²) si scavano lungo i tracciati curvi (anse comprese), con il letto
     interpolato che scende sempre; i rigagnoli minori lungo le celle come prima. I tracciati finali sono
     proprio quelli: ricavati di nuovo dal secondo drenaggio a celle da 1 km, le anse si perdevano
     (sinuosità mediana su finestre di 20 km: 1,22 contro 1,72). Ora 1,58 (90° percentile 2,15; i fiumi
     reali stanno in media tra 1,2 e 1,5, quelli di pianura con meandri oltre 2). Tracciati a punti
     (x, y, bacino, letto): il letto servirà alle Scene (passo 6). Dentro i laghi il tracciato si interrompe.
   - Anse ampie anche in collina (la valle le segue); spostamento dei punti fino a 1,5 km in pianura su
     9 e 30 km. I corsi che scendono dritti dalle catene restano in parte dritti (come i fiumi appenninici
     verso l'Adriatico): piegarli di più vorrebbe dire tagliare i rilievi.
   - Vista: laghi con contorni smussati (marching squares su un campo ammorbidito), non a quadretti.
   - Laghi 64–109 per seme (le valli curve lasciano qualche conca in più). Carta ~0,85–0,95 s.
   - Pulsante «Tavullia (prova)» nella vista della Carta: carica la scena di prova senza ricaricare la
     pagina; un clic sulla Carta riporta al mondo generato.
   **Revisione del rilievo (decisa con l'utente): più collina, poggi al posto dei massicci, punti panoramici.**
   - Fasce: pianura 25–35 %, collina 45–55 %, pedemonte 8–12 %, montagna 4,5–10 % (misurate dopo lo scavo:
     pianura ~35–40 %, collina ~43–48 %: lo scavo riporta in basso una parte della collina). Zone collinari
     più estese (soglia del campo più bassa).
   - Massicci isolati tolti. **Poggi**: 1400–1800 per seme, 80–300 m, larghi 2–5 km, fitti o radi secondo un
     campo su grande scala (distanza minima 4–14 km), molti piccoli e pochi grandi, allungati lungo un campo di
     direzioni dolce, il 15 % a sommità larga; messi **dopo** il drenaggio e lontani dai corsi d'acqua (prima
     del drenaggio chiudevano conche: ~150 laghetti in più).
   - Letto dei fiumi dalle sorgenti verso la foce, mai più alto a valle: il fiume taglia il bordo delle conche
     (breccia, fino a 60 m oltre lo scavo normale) e le svuota; sui fondi piatti i corsi minori non scavano
     (davano solchi paralleli). Laghi: conche > 20 m e ≥ 10 km² (75–99 per seme).
   - `verificaPanorami` (in `verifica.js`): cime locali (finestra 5×5 km); panoramica se in ≥ 25 % di 32
     direzioni qualcosa tra 20 e 30 km sporge sopra tutto ciò che sta davanti (curvatura compresa); copertura =
     terra sotto 1500 m entro 10 km da una cima panoramica. **Oggi 79–82 %: la regola (≥ 90 %) non è ancora
     rispettata.** In montagna 14–24 % (lì la regola non vale). La vista lo riporta; i punti si mostrano col
     pulsante «Punti panoramici».
   - Foschia diurna da 8 a 50 km (salire per guardare lontano è un'azione di gioco).
   - Limiti: Carta ~1,2–1,5 s (oltre la soglia prevista per il Web Worker); in pianura i poggi piccoli sulla
     Carta sembrano puntini regolari (rischio «pluriball», da giudicare in 3D); le conche restano molte perché il
     rilievo collinare viene da rumore: il rimedio vero è l'erosione fluviale (stream power), proposta all'utente.
   **Erosione fluviale, Web Worker e cache (approvati dall'utente).**
   - `erosioneFluviale` (in `carta.js`): «stream power» con lo schema implicito di Braun e Willett (2013),
     senza sollevamento: 24 passi, ogni cella si avvicina alla cella a valle con peso 0,004·√(bacino km²);
     direzioni di flusso ricalcolate ogni 3 passi (riempimento e zone piatte del drenaggio). Poi
     `mappaFasce` rimette le quote sulle fasce decise (trasformazione monotona: i fiumi scendono ancora).
     Laghi 44–67 per seme (prima 75–99); scavo semplice più leggero (k = 5). Fasce misurate: pianura 34–38 %,
     collina 46–49 % (si assegna il 5 % di collina in più perché lo scavo successivo ne abbassa una parte).
   - Tracciati: confluenza anticipata (un corso entro 1,5 km da uno più grande lo raggiunge lì; sui
     fondovalle larghi in pendenza uniforme i rigagnoli scendevano paralleli). Sinuosità mediana 1,49.
     Restano coppie di fiumi grandi paralleli a qualche km in fondovalle larghi (come nelle pianure alluvionali).
   - Poggi: raggio minimo 1,6 km (sotto erano quadratini di una cella); 12 % «belvedere» di 300–450 m.
   - Punti panoramici: osservazione anche sui versanti (un punto ogni 3 km oltre alle cime locali 3×3 km;
     contando solo le cime i fianchi delle catene risultavano scoperti), 16 direzioni. **Regola rispettata:
     97–99 % della terra sotto i 1500 m** (montagna 44–62 %). Su una pianura piatta non passa (da 2 m
     d'altezza l'orizzonte è a ~5 km).
   - **Web Worker** (`js/mondo/lavoratore.js`, lato pagina `js/mondo/generatore.js`): generazione e
     verifiche fuori dal filo della pagina, schermata «Generazione del mondo» con avanzamento per fasi;
     anteprime dalla Carta con l'avanzamento nella barra. Se il Worker non parte, si genera nella pagina.
     Misurato (Chromium headless): Carta ~3,4 s, prima apertura ~4,8 s.
   - **Cache** in IndexedDB (database «knightdawn», archivio «carte»), chiave «VERSIONE_GENERATORE|seme»,
     ultime 3 Carte: ricaricando con lo stesso seme ~1 s. `?rigenera` ignora la cache. Non è un
     salvataggio (si salva solo il seme): `VERSIONE_GENERATORE` in `carta.js` va cambiata a ogni modifica
     che cambia le Carte. Stesso codice di controllo nel Worker e in Node (seme 48213 → `39857c7c`).
   **Vista della Carta: zoom (richiesta dell'utente).** Rotella attorno al cursore fino a ×40 (una cella ~60 px),
   trascinamento per spostarsi, «Vista intera», «Centra sul cavaliere» (×12); clic senza trascinamento = Scena
   centrata nel punto esatto (al metro, non più al centro della cella); coordinate al centesimo di km sotto il
   cursore. Fiumi e segni in pixel dello schermo (laghi e fiumi precalcolati come Path2D); rilievo a celle nette
   a vista intera, sfumato da ×3.
   **Tavullia e mondo della partita.** «Tavullia (prova)» è solo la scena di prova di 2×2 km, non la modalità
   reale (milestone dopo M6). Anche a Tavullia la partita conserva il suo mondo (seme nel salvataggio e
   nell'indirizzo): la Carta riporta lì e non a un seme a caso.
   **Fiumi dritti per decine di km (segnalati dall'utente sul seme 350364).** Due cause, due rimedi:
   - le zone piatte (conche colmate) si attraversavano con la distanza a scacchiera di Barnes: rette a 45°
     fino allo sfioro, poi scavate dall'erosione. Ora percorso di costo minimo (Dijkstra) verso il bordo
     basso, con un costo che varia dolcemente (rumore su ~8 km, ±40 %): il percorso piega; ogni cella punta
     alla precedente sul percorso minimo, quindi niente cicli né celle senza uscita;
   - prima dell'erosione un'ondulazione su 12 e 30 km (12 m + 3 % della quota): sui pendii lunghi e uniformi
     il flusso devia invece di correre dritto.
   Restano tratti di ~30 km poco curvi e, sulle pianure in pendenza, affluenti paralleli «a pettine».
   `VERSIONE_GENERATORE` = `m6-erosione-3`.
5. **Orizzonte** (inserito dopo il passo 4): oltre il blocco di 2×2 km non si vedeva nulla, nemmeno una
   catena a pochi km. Terreno lontano solo da guardare, dalla Carta già in memoria (`js/3d/orizzonte.js`).
   *Prova:* dal pedemonte si vedono le montagne lontane; nessuna fessura al raccordo col blocco; FPS.
   **Stato: fatto, da provare dall'utente.** Tre anelli quadrati attorno al blocco: 1–6 km a passo 62,5 m,
   6–18 km a 187,5 m, 18–48 km a 750 m (~167 000 triangoli, costruiti in 150–270 ms al cambio di Scena).
   Una sola funzione di quota: la quota del mondo in cui ogni ottava del dettaglio si spegne alla distanza
   in cui la griglia non la rappresenta più (piene al bordo del blocco, a 18 km resta la sola Carta); una
   prima versione a due anelli, con la sola Carta oltre 6 km, mostrava montagne lontane a cupola liscia.
   Cuciture a ventaglio sui vertici più fitti dentro, con le stesse quote: niente fessure né pareti (le
   pareti laterali del blocco si nascondono). Curvatura della Terra oltre 1,5 km (raggio efficace 7/6 per
   la rifrazione: −125 m circa a 40 km); mare come griglia larga che scende con la curvatura. Camera fino a
   60 km, buffer di profondità logaritmico (niente sfarfallio tra costa e mare lontani), nebbia di giorno
   da 1,5 a 46 km (foschia azzurrina sulle cose lontane); di notte come prima, solo vicino. Solo nel mondo
   generato: Tavullia resta com'era. F3: triangoli e tempo dell'orizzonte. Limiti noti: FPS su GPU vera da
   misurare (in headless il rendering è software e non fa testo); colori come il blocco (biomi al passo 7);
   oltre il confine della Carta l'orizzonte prolunga piatto l'ultimo bordo.
   **Correzione (segnalata dall'utente): nebbia sulla distanza vera.** Three.js calcola la nebbia sulla
   profondità lungo l'asse della camera: i monti ai lati dello schermo ricevevano meno nebbia e sparivano
   girandosi verso di loro. Ora `fog_vertex` usa la distanza dalla camera (sostituzione del pezzo di
   shader da `main.js`, senza toccare `lib/three/`). Foschia di giorno da 3 a 50 km.
6. **Fiumi nella Scena**: tracciato liscio (non a celle), letto scavato sempre in discesa, superficie
   dell'acqua. *Prova:* il fiume sta in una valle, scende, prosegue senza stacchi nel blocco accanto.
   **Stato: fatto, da provare dall'utente.** Tutto in `js/mondo/scena.js` (senza grafica) più le mesh in
   `js/3d/acqua.js`; la Carta non cambia (`VERSIONE_GENERATORE` invariata).
   - *Letto:* calcolato una volta per Carta lungo i tracciati curvi (`fiumiScena`, ~350 ms alla prima Scena):
     pelo dell'acqua 0,8 m sotto la superficie liscia della Carta, letto che scende di almeno 2 cm ogni
     0,2 km, alle confluenze lo stesso letto del fiume principale e a monte mai più basso. Verificato: 0
     risalite su 421 tracciati (seme 48213).
   - *Sezione* (`scavaFiumi`, funzione del solo punto del mondo, quindi blocchi accanto e orizzonte
     combaciano): alveo a parabola largo 2·0,3·bacino^0,6 m (max 140 m; come nei fiumi veri, larghezza ∝
     portata^0,5–0,6), profondo 0,3 + 0,045·√bacino m. Il fiume cresce lungo il corso [richiesto
     dall'utente: torrenti piccoli alla sorgente, grandi alle foci e dopo gli affluenti]: ~3,5 m e ~0,5 m
     d'acqua a 20 km², ~12 m e ~0,85 m a 150 (si guada ancora), ~35 m e ~1,7 m a 1000, ~65 m e ~2,5 m a
     2500 km² (prima 8 m → 17 m → 65 m: i torrenti erano già larghi). Seme 48213: larghezze p5/p50/p95
     4/16/63 m; il fiume più lungo va da 12 a 67 m. Sponde basse di 6 m, poi versanti che risalgono
     fino al terreno sempre più ripidi entro 1 km; dove il terreno è più basso del fiume un argine che
     scende piano (il fiume non resta sospeso).
   - *Acqua:* nastro lungo il tracciato al pelo dell'acqua; laghi in quota come quadrati da ~31 m al livello
     del lago. Fuori dal blocco continuano nell'orizzonte: i tracciati sono tagliati esattamente sul bordo
     del blocco, e oltre i nastri si posano sulla superficie (più grossolana) degli anelli, ciascun punto
     finché è largo almeno ~1 pixel (fino a 18 km per i fiumi grandi); i laghi come celle degli anelli.
   - *Cavaliere:* non entra dove l'acqua supera 0,9 m (fiumi grandi e laghi; si guadano i piccoli); la camera
     non scende sotto il pelo dell'acqua. F3: pelo e profondità dell'acqua sotto il cavaliere.
   - *Tempi* (headless): Scena con fiume ~110 ms, orizzonte con valli e acqua 250–320 ms (prima 150–270).
   Limiti noti: i laghi fuori dal blocco hanno la riva a gradini di 62,5 m; il nastro dei fiumi lontani è
   posato sopra il terreno (pochi metri, invisibili da lontano); colori dell'acqua e delle rive provvisori
   (passo 7). L'acqua non scorre (nessuna animazione).
   **Aggiunta (segnalata dall'utente): rilievo fine nella Carta.** Zoomando, la Carta a celle di 1 km
   sfumata non lasciava distinguere una cima da una conca. Da zoom ×4 la parte visibile si ricalcola con
   le quote vere delle Scene (stessa funzione del terreno 3D, valli dei fiumi comprese), con
   ombreggiatura e curve di livello (equidistanza 5–50 m secondo lo zoom, una curva su cinque più scura),
   a pezzi tra un fotogramma e l'altro (200–330 ms); zoom massimo ×80 (~15 m per campione). Sotto il
   puntatore la quota nella Scena oltre a quella della cella.
   **Correzioni dopo la prova (segnalate dall'utente):**
   - *Valli troppo larghe e lisce.* I versanti si raccordavano al terreno entro 1 km per ogni fiume e
     cancellavano il dettaglio: attorno anche a un torrente c'era per km una conca liscia e uniforme. Ora la
     fascia dei versanti è proporzionale al fiume (R = 120 + 8·semilarghezza m: ~240 m per un torrente,
     ~600 m per i fiumi più grandi) e il dettaglio del rilievo vi torna man mano (pieno da 0,6·R): la valle
     segue i rilievi attorno. L'argine (dove il terreno è più basso del fiume) si raccorda entro R.
   - *Linea nera all'orizzonte e «parete».* Era la superficie di un lago in quota vista di taglio da sotto:
     la B-spline della Carta mescolava il fondo del lago (anche 200 m sotto il livello) con la soglia, la
     riva nella Scena scendeva sotto il livello e l'acqua restava sospesa. Ora la levigatura usa il livello
     per le celle di lago e toglie poi la profondità interpolata tra le celle (a riva il terreno resta quello
     dei dintorni); in più, nella fascia attorno al lago, il terreno sale fino al livello + 0,5 m. Il letto
     dei fiumi vicino ai laghi segue la stessa riva; un immissario arriva al livello del lago.
   - *Bracci di mare che nella Scena erano terra.* La B-spline non interpola: un braccio di mare largo 1–2 km
     (celle a −40 m) fra terre alte saliva sopra lo zero; nella Scena era terra percorribile, sulla Carta mare
     (non si poteva scegliere). Misurato: 44 celle di mare su 2133 (seme 48213) più che a metà terra. Comanda la
     Carta: `correggiCosta` (scena.js) abbassa i punti di controllo del mare (al centro della cella ≤ −15 m) e
     alza quelli della terra (≥ +3 m), in pochi giri, 3–5 ms. Ora 0 celle di mare a metà terra su 3 semi; terra
     a metà mare 0–8 celle (resti di riva). Fiumi, giunture e terrapieni invariati.
   - *Rilievo fine a labirinto e fiumi tra gole o su terrapieni.* Misurato: il fiume non sale rispetto alla
     Carta (1 m in mediana, 26 m all'1 % in pedemonte); è il rilievo fine della Scena, generato senza sapere
     dei fiumi, a mettere colline (66 m nel 10 % dei punti, 155 m nell'1 %) o conche sul tracciato. Prima
     correzione: l'ampiezza del rilievo fine non cresce più con la sola quota oltre 600 m (in pedemonte era
     ~415 m ovunque), cresce con il dislivello locale della Carta ed è piena sulle creste, dimezzata nei
     fondovalle (`DETTAGLIO.forma`). Pendenza p50/p90 in pedemonte da 17°/33° a 12°/25°, in montagna da
     22°/37° a 13°/27°, collina quasi invariata (6,0°/13,2° → 5,5°/12,5°); area in conche > 5 m dimezzata.
     Le montagne risultavano troppo dolci (segnalato dall'utente): fondovalle meno smorzati, più rilievo
     dove la Carta è accidentata e in montagna fino a 220 m in più sulle creste. Pendenza p50/p90: collina
     6,4°/14,2°, pedemonte 13,8°/28,3°, montagna 19,5°/34,0°.
   - **Fiumi tracciati sul terreno della Scena** (deciso con l'utente, `js/mondo/fiumi.js`). Punti fissi
     solo a sorgente, foce e confluenze (alla confluenza nel punto più basso di una griglia 7×7 a 80 m); il
     loro letto scende sempre lungo il fiume. Tra due punti fissi il percorso è quello a costo minimo su una
     griglia di 40 m (16 direzioni) in un corridoio di 800 m attorno al tracciato della Carta: costa salire
     sopra il letto atteso (al quadrato, 6 m raddoppiano il costo), poco allontanarsi dal tracciato (in
     pianura tiene le anse della Carta); poi punti ogni 20 m e media mobile su ~200 m. Letto: la successione
     non crescente più vicina al terreno incontrato (scava i dossi e colma le conche quanto basta). Il
     percorso si cerca per i tratti entro 6 km dalla Scena (e nella Carta zoomata entro una finestra di 50
     km, dove si disegnano i fiumi come nelle Scene); più lontano l'orizzonte usa il tracciato della Carta.
     Misure (seme 855588, tratti entro 20 km): terreno sopra il pelo dell'acqua sull'asse p10/p50/p90/p99
     da −19/3/28/76 m (tracciato della Carta) a −5/1/8/28 m; a 150 m dall'asse −9/3/21/38 m (versanti di
     valle, non gole). Tempi: preparazione dei punti fissi ~0,6 s alla prima Scena, percorsi 60–400 ms al
     cambio di zona, orizzonte 250–390 ms. Limiti: tratti lunghi tra due confluenze si calcolano interi; nei
     casi peggiori (1 %) restano tagli o colmate di 20–30 m.
7. **Temperatura, umidità, biomi** (fasi 6–7) e limite delle nevi nello shader; colori della Scena per
   bioma. *Prova:* livelli della Carta; neve sulle cime.
   **Stato: fatto, da provare dall'utente.**
   - *Carta* (`carta.js`, fasi 6–7, `VERSIONE_GENERATORE` = `m6-biomi-2`): temperatura media annua al livello
     del mare da latitudine (−4 °C a nord, 21 °C a sud), ±2 °C per seme e rumore su ~220 km (±3 °C); −6,5 °C
     ogni 1000 m. Umidità da vicinanza al mare, rumore su ~150 km e piogge sui rilievi, più secco o umido
     per seme. Biomi con i codici del 2D (costi di viaggio ed eventi validi): neve dove la media annua è
     sotto −5 °C; roccia sui pendii ripidi (più dolci sopra il limite degli alberi); montagna oltre 1500 m;
     palude solo in basso, vicino alla costa, umida e calda (rara: 0–0,2 %); sabbia dove è caldo e secco;
     collina dove la Carta è mossa (dislivello > 110 m nelle 3×3 celle) o oltre 700 m; pianura di tre tipi
     secondo la temperatura; boschi a grumi con soglia per quantile (copertura del seme 20–42 %). Soglie
     frastagliate da un rumore su ~7 km. Vista della Carta: livelli rilievo / temperatura / umidità / biomi
     con legenda, clima e bioma sotto il puntatore, parti dei biomi nel piede. FIUME non è un bioma di cella
     (i fiumi hanno il loro tracciato).
   - *Scene* (`terrain.js`, `coloreMondo`): colore per vertice dai biomi delle 4 celle vicine (bilineare, letti
     in un punto spostato di ±350 m da un rumore: confini irregolari), toni ampi più verdi o più secchi,
     macchia più scura sui pendii 14–28°, roccia oltre 32–44°, radure nei boschi, alpeggi sopra il limite
     degli alberi; neve sopra il limite della stagione (media stagionale < −3 °C: alla latitudine media ~1800
     m in primavera e autunno, ~3000 m d'estate, ~400 m d'inverno; ondeggia di ±90 m, non sui pendii oltre
     ~45°) e sempre sulla neve perenne. Normali lisce (niente più chiazze a triangoli né facce staccate dalla
     luce); l'orizzonte usa la stessa funzione con normali dai triangoli attorno a ogni vertice. Tavullia
     resta con i colori di prima.
   - *Roccia in montagna* (richiesta dall'utente): sopra il limite degli alberi e nel bioma roccia la roccia
     compare già dai 18–30° (altrove 32–44°), con affioramenti a chiazze sui pendii medi (più frequenti in
     alto, rari in collina), ghiaioni anche sul dolce 3–6 °C sotto il limite degli alberi, roccia chiara e
     scura; sulle pareti oltre ~30–42° la neve non tiene e affiora la roccia. Il colore usa la pendenza su
     ~60 m (come l'orizzonte vicino; con quella fine il blocco veniva più roccioso dei dintorni e si vedeva
     il riquadro); la luce del blocco passa dalle normali fini a quelle su ~60 m negli ultimi 600 m verso il
     bordo. Limite: pareti davvero verticali richiedono rilievo apposito (oggi le pendenze arrivano a ~45°).
   - **Gruppi montuosi e forcelle** (deciso con l'utente sul modello di Dolomiti e Alpi, da provare). Prima
     distese di guglie tutte uguali (ci si perdeva), poi poche muraglie lunghe (troppo poche, tutte uguali).
     Ora (`carta.js`, `massicciEForcelle`, `VERSIONE_GENERATORE` = `m6-massicci-1`): **4–12 gruppi** (uno ogni
     ~900 km² di terra oltre 1400 m), su cime alte ad almeno 16 km l'uno dall'altro (con le valli in mezzo, dove
     si cammina), ognuno con una **forma** sua — torre (cima a punta), altopiano (cima piatta), piramide,
     cresta (allungata) — e 1–4 torri: pareti invalicabili (60–70°) sopra un piede di ghiaioni percorribili
     (15–25°), contorno irregolare (speroni e canaloni), torri di 0,55–1,15 km di semiasse e 480–880 m sopra il
     terreno. Tra le torri dello stesso gruppo i ghiaioni si toccano: le **forcelle**, selle ~400 m sotto le
     vette con pendii di 3–13°. Sulla Carta: `carta.massicci` (id, forma, torri, forcelle), segno e numero di
     ogni gruppo (il nome arriverà con i luoghi), forcelle gialle da zoom ×4, gruppo e forma sotto il
     puntatore. Nelle Scene i ghiaioni e le forcelle hanno il rilievo fine smorzato, le pareti un frastaglio.
     *Cavaliere* (`knight3d.js`): oltre 48° di pendenza del terreno non si entra in nessuna direzione.
     *Verifica*: regola «valichi» (nessuna parte di terra chiusa dalle pareti) e roccia tipo di paesaggio a sé:
     20 semi su 20 rispettano tutte le regole. Limiti: le cime innevate sembrano un po' «panettoni» (manca il
     dettaglio verticale delle pareti, ~8 m di griglia); strade, pedaggi e luoghi alle forcelle con la
     milestone dei luoghi.
   - *Versanti lunghi in montagna* (segnalato dall'utente: «un mare di schiuma», saliscendi continui). Le
     ottave fini del rilievo (350, 175, 88, 44 m) salendo da 600 a 1500 m si spengono del 60–97 % (`DETTAGLIO.
     versanti`); la forma la fanno le scale di 1,4 km e 700 m, come i versanti lunghi di Alpi e Montagne
     Rocciose. Conche chiuse per km²: montagna da 3,4 a 0,8, pedemonte da 3,3 a 1,4 (Tavullia 1,6); pendenza
     p50/p90 in montagna 15°/29° (prima 20°/34°). Collina e pianura invariate.
   - *Montagne lontane per orientarsi* (richiesta dell'utente): orizzonte esteso a 110 km (quarto anello, passo
     2 km, solo Carta più i gruppi montuosi; ~187 000 triangoli, 350–400 ms), camera fino a 130 km, foschia da 10
     a 170 km (a 100 km ~55 % del contrasto perso). Per il gioco, non per il realismo: curvatura con raggio 4
     volte quello vero (a 100 km −200 m invece di −680 m) ed esagerazione verticale che cresce con la distanza
     (nessuna fino a 20 km, ×1,4 oltre 100 km; applicata anche ai laghi dell'orizzonte). Seme 855588: dalla
     pianura a 91 km la catena principale (3370 m) si vede innevata; prima non si vedeva niente.
   Limiti noti: il limite delle nevi si calcola al caricamento della Scena (cambiando stagione dentro la
   Scena si aggiorna alla Scena successiva); niente alberi né rocce come oggetti (il bosco è un colore);
   paludi rare; le regole di varietà (deserto–neve, distese monotone) si verificano al passo 8.
8. **Regole di varietà e verifica automatica** (fase 8) su N semi, con esito per regola. Con i passi 3 e
   6 chiude l'accettazione.
   **Stato: fatto, da provare dall'utente.**
   - *Verifica* (`verifica.js`, `verificaVarieta`): tipi di paesaggio = biomi raggruppati (pianura, collina,
     bosco, montagna e roccia, neve e ghiaccio, deserto, palude, acqua). Regole: (1) ogni finestra di 40×40 km
     (passo 20 km; almeno metà terra; escluse quelle per più di metà neve o deserto) ha almeno 3 tipi, ognuno
     ≥ 2 % della finestra; (2) nessuna area uniforme più larga di 15 km senza un'interruzione (altro tipo,
     fiume, lago, mare; neve e deserto esclusi): diametro = 2 × distanza dall'interruzione più vicina;
     (3) deserto ad almeno 80 km dalla neve; (4) niente paludi sopra 300 m.
   - *Correzioni* (`carta.js`, fase 8, solo copertura, mai il rilievo; `VERSIONE_GENERATORE` =
     `m6-varieta-1`): deserto troppo vicino alla neve → pianura arida; al centro delle distese troppo ampie
     un grumo organico di 8–22 km² di un paesaggio compatibile (radura nel bosco, bosco in pianura e collina,
     bosco o pascolo in montagna, affioramenti di roccia), ripetuto finché la regola vale; nelle finestre
     con meno di 3 tipi un grumo del tipo plausibile che manca (bosco, roccia, collina, pianura; in tundra
     torbiere e rocce levigate; ultima scelta affioramenti di roccia, anche in steppa). I grumi crescono solo
     dove il paesaggio è ammesso (paludi sotto 250 m, boschi sotto il limite degli alberi).
   - *Esiti*: 30 semi su 30 rispettano tutte le regole (prima delle correzioni: 6–13 % di finestre povere,
     distese uniformi di 23–38 km, deserto–neve a 55–60 km in 2 semi su 6); generazione ≤ 2,7 s. Nella Carta
     l'esito della varietà è nel piede; il pulsante «Verifica 10 semi» genera 10 semi a caso nel Worker
     (~27 s) e riporta l'esito per regola (fiumi, punti panoramici, finestre, uniforme, deserto–neve,
     paludi) e i semi non superati.
   Limiti: i grumi sono solo copertura (un «bosco» o una «roccia» senza oggetti in scena); le soglie
   (40 km, 3 tipi, 15 km, 80 km) sono quelle del GDD, da tarare giocando.

### Decisioni prese con il piano
- **File:** `js/mondo/` con moduli ES **senza Three.js né DOM** (regola 9, e pronti per un Web Worker):
  `rumore.js` (generatore pseudo-casuale e rumori), `carta.js` (generatore), poi `verifica.js` e
  `scena.js` (blocco di quote per una Scena). La vista di sviluppo della Carta è `js/3d/cartaVista.js`.
  `terrain.js` esporterà la costruzione del terreno da una griglia in memoria.
- **Fuori da M6:** luoghi (castelli, villaggi, porti, rovine), strade e porti: vanno con la milestone
  «luoghi, fazioni e nomi generati». La fase 9 qui sotto resta come traccia. Della costa sì.
- **Castello** solo nella scena di prova di Tavullia fino a «rocca e borgo» (oggi verrebbe piazzato alla
  cieca, anche su un pendio o in un fiume).
- **Le fasi dal drenaggio ai luoghi (5–9) lavorano su una quota qualunque**, senza dipendere da come è
  stata creata: generatore oppure dati reali (modalità reale, sotto). La Scena si costruisce da un oggetto
  «Carta» (griglia di quote a 1 km + metadati), non dal generatore. Le correzioni di varietà devono poter
  agire solo sulla copertura (boschi, rocce, paludi), senza toccare il rilievo.
- **Determinismo anche tra browser:** hash su interi (`Math.imul`) e, nelle parti che decidono la forma
  del mondo, solo operazioni dal risultato esatto (`+ − × ÷`, `Math.sqrt`, `Math.floor`). [Probabile]
  `Math.sin`, `Math.exp`, `Math.pow` possono differire tra i motori JS, e l'erosione amplifica lo scarto.
- **Web Worker** solo se la generazione blocca la pagina per più di ~1–2 s (da confermare: è un
  cambio architetturale).
- Il passaggio Carta ↔ Scena di M6 è uno strumento di sviluppo: non costa tempo e non usa A*
  (viaggio, fase S2). La vista della Carta non è ancora la Carta del cronista (fase G3).

**Accettazione di M6:** camminando in una Scena generata, il terreno è
credibile quanto quello reale di Tavullia. Sulla Carta le regole di varietà del GDD sono rispettate,
con una verifica automatica: tipi di paesaggio per finestra, distanza tra deserto e neve,
estensione massima delle aree uniformi.

- **Tutto nel browser, dal seme.** Niente dati scaricati e niente dipendenze esterne: la regola 5
  resta com'è e il peso del gioco non cambia.
- **Determinismo.** Stesso seme, stesso mondo. Ogni Scena si rigenera identica dal seme e dalla
  posizione: non si salva il terreno, solo il seme.
- **Carta:** ~600×450 celle da 1 km (~270 000 celle). Per ogni cella: quota in metri, bioma,
  temperatura, umidità, segni di fiume e costa (strade e porti dopo M6, con i luoghi). [Probabile] La generazione richiede
  pochi secondi in JS; se blocca la pagina, si sposta in un Web Worker.
- **Fasi del generatore** (punto di partenza: `world.js` del 2D, commit `2c869fa`):
  1. rumore fBm, forma del continente e rumore *ridged* per le catene;
  2. quote in metri con una curva di distribuzione delle altezze;
  3. massicci isolati: pochi e sparsi, a cono irregolare;
  4. erosione semplificata a scala di Carta, per valli credibili [Ipotesi: da provare, è la parte
     più incerta];
  5. fiumi dal drenaggio sulla quota (flusso accumulato), con letto sempre in discesa; laghi nei
     minimi;
  6. temperatura (latitudine, quota, rumore) e umidità;
  7. biomi;
  8. correzioni per le regole di varietà e per gli accostamenti vietati;
  9. luoghi (castelli, villaggi, porti, rovine) con i vincoli di validità (**dopo M6**).
- **Scene:** blocco di 2×2 km ricavato dalla Carta per interpolazione liscia, più dettaglio
  procedurale su più scale coerente col bioma (rocce in montagna, calanchi in collina, fossi,
  stagni). I fiumi della Carta sono scavati nel blocco. Il dettaglio dipende dalle coordinate del
  mondo, non da quelle del blocco: tra un blocco e l'altro non ci sono giunture.
- **Stesso formato del terreno di oggi** (griglia di quote più metadati), costruito in memoria:
  `terrain.js` lo usa senza sapere se viene da un file o dal generatore.
- **Coordinate:** piano in metri, nessuna proiezione geografica. Ogni Scena usa coordinate locali
  centrate sul suo blocco: a centinaia di km dall'origine i numeri a 32 bit della scheda video
  farebbero tremare la scena.
- **Neve:** limite delle nevi da temperatura e stagione, applicato al colore del terreno nello
  shader.
- **Tavullia** resta in `assets/terrain/` come scena di prova, caricabile a parte con `?terreno=tavullia`
  nell'indirizzo (dal passo 3). `tools/dem` resta per rigenerarla e per tarare il
  generatore (es. confronto delle pendenze generate con quelle reali).
- **Architettura per area culturale:** la prima è quella attuale (mattoni, rocca); le altre si
  aggiungono con le aree culturali.

### Modalità reale (dopo M6, milestone a sé)

Seconda modalità di gioco (design in `docs/GDD.md` §2 *Il mondo*): **rilievo reale** di una regione,
con copertura, fiumi mostrati, clima, luoghi, nomi e fazioni generati dalle stesse fasi 5–9.
- **Più regioni** (deciso con l'utente il 17/12/2026; seconda: Dolomiti): un solo elenco, `REGIONI` in `js/mondo/reale.js`
  (nome e riga del menu, `?mondo=`, clima, quote dei valichi), lo stesso in `tools/dem/make_regione.py` (`--regione`);
  ogni regione ha i suoi slot di salvataggio (`AUTOSAVE_REALE` in `js/save.js`: Marche 7/8, Dolomiti 9/10).
  Verifica: `node tools/verifica_mondi.js --regioni`.
- **Dolomiti** (decise con l'utente il 17/12/2026): 10,80–12,75 E × 46,03–46,85 N, 150×91 km, da Trento, Feltre e dal
  Brenta a Sappada e al Comelico, Merano e la Pusteria a nord. Dati 24 MB (228 tessere, 18,3 MB). Scelte per la regione:
  cime oltre 3000 m compresse sotto 3270 m (limite del formato a 3276,7 m; niente cime piatte); neve perenne sopra
  2100 m, sulla quota del punto nelle Scene (`neve`, carta.js e vegetazione.js); valichi fino a 2500 m; un luogo vero
  sale al più alto entro 200 m (`raggioLuoghi`: con 350 m le rocche finivano in cima alle pareti, fino a 450 m sopra il
  castello vero); fra i castelli niente forti dell'Ottocento e della Grande Guerra; laghetti solo nelle conche con acqua
  vera nella WBM (22 su 301: le altre erano avvallamenti del modello di superficie nei paesi di fondovalle e sugli
  altipiani carsici). Città vere: Trento, Bolzano, Merano, Belluno; senza pianta sul punto vero (fondovalle piatto) la
  cercano sulle alture fino a 2,5 km (`cittaPiu`: Trento e Merano a ~1,1 km). Un castello vero col borgo a meno di 6 m
  sull'acqua resta rovina (la regola della verifica dei luoghi, anticipata). Partenza: Castel Colz (Alta Badia).
  Misura (Node, seme 570549): 47 rocche, 4 città, 33 valichi (937–2310 m), 2924 siti, 1205 tratti fini tutti riusciti,
  verifiche tutte superate; ~100 s di generazione (Marche ~60 s), 770 MB di memoria.
- **Dolomiti a 10 m** (deciso con l'utente il 18/12/2026, senza voce di prova): rilievo TINITALY 1.1 (INGV, 10 m, suolo
  nudo, CC BY 4.0, servizio WCS) dove c'è (94 % dei punti), Copernicus fuori dall'Italia con raccordo di 500 m e i rialzi
  spianati solo lì; tessere a 15,625 m (513×513 punti), 61,9 MB in tutto (prima 18,3), ~270 KB l'una. Tutta la regione,
  Carta e griglia comprese: sul Sella i due rilievi differivano di oltre 10 m in un punto su quattro, e strade e
  terrapieni calcolati sul vecchio non avrebbero combaciato. Tessere in memoria al più `TESSERE_MAX` (24, le più vicine:
  ~1 MB l'una, prima si accumulavano tutte). Città: il controllo «borgo almeno 6 m sopra l'acqua» si fa a ogni tentativo
  sulle alture (Bolzano, sul fiume, sale a ~1,6 km). Misura (seme 570549): 51 rocche, 4 città, 31 valichi (920–2348 m),
  2844 siti, verifiche tutte superate; Marche: luoghi e siti identici. `VERSIONE_REALE` reale-10.
- **Dolomiti più umide** (segnalato dall'utente il 19/12/2026: prato giallo da steppa): l'umidità della Carta misura la
  distanza dal mare, e a ~100 km dalla costa le Dolomiti venivano secche (media 0,34 contro ~0,5 del mondo generato; prato
  giallo sul 90 % dei punti). `clima.umidita` della regione (`js/mondo/reale.js`) si aggiunge all'umidità di ogni cella:
  +0,27, media 0,61, prato giallo 20 % (sopra i 1400 m ~10 %). Le Marche non cambiano. `VERSIONE_REALE` reale-11.
- **Cime lontane** (segnalato dall'utente il 19/12/2026: da Averau il Pomagagnon «definito pochissimo», il Cristallo «quasi
  per niente» e tutto innevato): quote nel gioco giuste (Pomagagnon 2438 m su 2450, Cristallo 3181 su 3221), nebbia e aria
  trascurabili a 11–15 km da 2600 m. Cause: oltre 12 km l'anello era a 187,5 m, e sulle maglie larghe la pendenza addolcita
  copriva le pareti di neve. Ora da 12 a 18 km passo 93,75 m (`ORIZZONTE.anelliReale`), e sugli anelli oltre 31,25 m neve e
  roccia usano la pendenza del rilievo fine su 62,5 m se più ripida. Misura (Averau, parte del Cristallo oltre 12 km): 125 →
  528 vertici, neve 45 → 25 %, roccia 75 → 83 %; triangoli 1,26 → 1,39 M, costruzione 3,6 → 3,9–4,2 s, tessere invariate.
- **Laghi veri delle Dolomiti** (decisi con l'utente il 19/12/2026: «togli i bacini di fondovalle, nomi veri, includi anche i
  piccoli»): nomi e posizioni da Wikidata (CC0, nomi in italiano, se no in tedesco o in ladino); la riva dal rilievo TINITALY,
  che dà l'acqua come superficie piana (stessa quota, pendenza quasi nulla), con tolleranze più larghe dove la superficie è
  interpolata (Misurina, Antorno) ma al più 2,2 volte più grande del passo prima e 3 volte l'area di Wikidata (`LAGHI_VERI`,
  `tools/dem/make_regione.py`). La mappa delle acque di Copernicus non ha Braies, Misurina né Alleghe; OpenStreetMap non
  rispondeva. Laghi a 15,625 m con passo e nome propri in `laghi.elenco`; il fondo lo scava il gioco come per i laghetti.
  I bacini artificiali (`BACINI`: per nome, più i laghi artificiali di Wikidata sopra 0,05 km²) si tolgono: al posto
  dell'acqua una valle dal fiume sotto la diga (+2 m) alla quota del lago in fondo, fianchi al 45 %, diga tagliata da un cono;
  la stessa differenza sulla griglia e sulla Carta. Quelli con la riva non piana del tutto restano come prima (fondovalle
  piano): Mollaro, Coredo, Ghirlo, Fortezza, Pedesalto, Ravedis, Rio di Pusteria; Ponte Pià e Soraga non si trovano. Fedaia
  resta, con la diga al posto di uno sbarramento naturale (scarpata di detriti al 50 %). Nomi sulla Carta da zoom ×2 (i laghi
  sotto 0,05 km² da ×4). Misura (seme 570549): 98 laghi veri (17,4 km²: Santa Croce 6,6, Molveno 3,0, Braies 0,28, Misurina
  0,17 contro ~0,13 veri, Antorno 0,02), 23 bacini tolti (Santa Giustina 3,35 km²: fondo da 529 a 479 m nei dintorni),
  nessun luogo né sito in un lago, verifiche superate; 52 luoghi, 31 valichi, 2708 siti; quota 0,124 → 0,129 µs (indice dei
  laghi per quadrati di 2 km); Marche identiche. `VERSIONE_REALE` reale-12.
  Rive (segnalato dall'utente lo stesso giorno, Braies: «è venuto così!!!», lastra sospesa a gradini): il torrente che esce
  dal lago aveva il letto della Carta (1468 m, 21 m sotto lo specchio) e scavava una gola fin sotto il bordo dell'acqua; i
  quadrati d'acqua da 31 m sporgevano oltre la riva. Ora nella modalità reale vicino ai laghi fini (entro 400 m) il letto
  scende dal pelo al più dell'8 % (`EMISSARI_VERI`), l'acqua è a quadrati di una cella (7,8 m) e i vertici asciutti accanto
  all'acqua stanno 0,3 m sopra lo specchio (`LAGHI_FINI.orlo`, non sui fiumi). Misura (vertici fuori dal lago sotto
  l'acqua, con l'acqua sopra il terreno): Braies 79 → 3 (max 21,4 → 1,3 m, nel canale dell'emissario, che ora parte a
  1488,2 m), Antorno 71 → 0, Fedaia 111 → 1; alla pari ±0,3 m da 283/14/359 a 0. Luoghi e siti invariati.
- **Oltre il bordo della regione** (richiesta dell'utente, 17/12/2026: niente rilievo a specchio all'orizzonte): nei primi
  2 km resta lo specchio (le quote che il generatore legge appena fuori non cambiano), poi in 4 km si passa a un rilievo
  generico coerente (`OLTRE`, `js/mondo/scena.js`): quota media e dislivello dei dintorni del confine (8 km), mossi da
  creste; il mare al confine continua piatto, la terra resta sopra lo zero. Solo orizzonte. Misura (Marche, seme 570549):
  Carta identica; salto massimo ogni 25 m 4–19 m (Dolomiti 28–47 m); 0,30 µs a quota contro 0,26 dentro.
- **Dati scaricati quando servono** (eccezione alla regola 5 di `CLAUDE.md`, solo per questa modalità):
  tile **Terrarium** su AWS (`elevation-tiles-prod`, PNG decodificati dal browser senza librerie).
  Verificato (novembre 2026): leggibili da qualsiasi sito (`Access-Control-Allow-Origin: *`); in Italia
  la fonte è EU-DEM (~25 m), file fermi dal 2017; una tile a zoom 13 (~3,5×3,5 km) pesa ~100 KB, quindi
  100–400 KB per Scena; la Carta di 600×450 km a ~1 km richiede una decina di tile a zoom basso (~1 MB).
  Copernicus invece non è leggibile dal browser (niente intestazione CORS): resta per `tools/dem`.
- **Rischi:** servizio gratuito senza garanzie di durata (Mapzen ha chiuso nel 2018, le tile sono
  ospitate dal programma Open Data di AWS) → cache nel browser delle zone visitate e messaggio chiaro
  se il servizio non risponde; funziona solo online; attribuzione delle fonti nei crediti.
- **Proiezione:** nelle tile la scala varia con la latitudine (~10 % su 600 km nord-sud): riproiettare
  su un piano locale in metri, come fa `make_heightmap.py`.
- **Decodifica:** [Probabile] le correzioni di colore del browser alterano le quote; decodificare senza
  conversione di spazio colore e verificarlo.
- **Primo passo:** prova di fattibilità: scaricare Tavullia nel browser e confrontare quote e pendenze
  con `tavullia.bin` (Copernicus; Terrarium usa EU-DEM: dati diversi, qualità simile).
- I fiumi principali coincideranno con quelli veri: il drenaggio sulla quota reale li ritrova nelle
  valli che hanno scavato. Si sceglie quanti mostrarne, non dove.
- Copernicus e Terrarium includono edifici e alberi (modelli di superficie): i paesi veri lasciano
  piccoli rilievi dove nel gioco non ci sono.

#### Nord Marche e Romagna — decisioni con l'utente (29/11/2026)
- **Area:** **148×82 km**, da 11,78 a 13,62 E e da 43,43 a 44,16 N (prima un quadrato di 82×82 km fino a 12,80 E;
  allungata a est fino ad Ancona e al Conero su richiesta dell'utente, 29/11/2026, con bordo ovest, bordo nord e
  proiezione invariati: le coordinate del mondo non cambiano). Comprende l'entroterra dalle colline di Cesena,
  il crinale (Mandrioli, Fumaiolo, Alpe della Luna), Carpegna, Nerone e Catria, la Valtiberina e il versante
  toscano del Mandrioli (le due valli dei valichi), e a est la costa da Pesaro ad Ancona con le valli di Metauro,
  Cesano, Misa ed Esino (Fossombrone, Mondavio, Corinaldo, Arcevia, Jesi). Il nord-est è **mare** (28 %): terra
  ~8.700 km². Scala **1:1**: niente distanze accorciate. Nessuna rotta per mare: lungo una costa diritta e servita
  da strade non accorciano il viaggio (regola dei porti di `strade.js`).
- **Fonte unica: Copernicus GLO-30** (rilievo DEM e maschera delle acque WBM), preparata in anticipo da
  `tools/dem/make_regione.py` in `assets/terrain/nordmarche/`. Niente download durante il gioco. Proiezione:
  Mercatore trasverso locale centrato sulla regione (deformazione < 0,01 %). Attribuzione nei crediti.
- **File** (dati del quadrato di prima; con l'area di 148×82 km: Carta 24 KB, griglia 3,2 MB, 162 tessere per
  10,5 MB): Carta da 1 km (13 KB, media della cella), mare per cella (7 KB), griglia fine da 62,5 m
  (2,2 MB, gzip di righe in differenze, decompresso con `DecompressionStream` del browser).
  Dettaglio delle Scene (deciso con l'utente): **tessere preparate da 31,25 m** dalla stessa fonte, ~7 MB in tutto,
  1–4 tessere di ~75 KB per Scena; dettaglio procedurale solo sotto i ~30 m. Si preparano con il passo (c).
- **Mare:** dalla WBM (codice 1, collegato al bordo), non da «quota ≤ 0». Fondale stilizzato come nel mondo
  generato: 40 m al primo punto di mare, poi 3 m per km.
- **Densità dei luoghi:** la stessa del mondo generato (luoghi maggiori ogni ~18 km): con ~6.300 km² di terra,
  circa 15–20 luoghi maggiori.
- **Laghi artificiali** (Ridracoli, Mercatale, Montedoglio): prima tenuti come laghi fini, poi **tolti** (deciso con l'utente,
  30/11/2026: a Mercatale l'acqua restava sospesa sopra la valle scavata dal fiume, ~100 m più in basso). Al loro posto
  la superficie piana del modello, un fondovalle. Tolti anche i laghi inventati dietro sbarramenti (stesso difetto: il
  fiume scavava un canale attraverso lo sbarramento, 26–32 m sotto il pelo al bordo).
- **Laghetti nelle conche** (richiesta dell'utente, 30/11/2026: «qualche lago anche se non così grande in varie conche»):
  le conche chiuse della griglia fine (`CONCHE` in `make_regione.py`, riempimento dal bordo e dal mare), di 0,02–1 km²,
  profonde almeno 3 m e con al più 3 km² che vi scolano (avvallamenti, non fiumi sbarrati da ponti o dighe nel modello
  di superficie). 73 laghetti, 4,3 km² in tutto (il più grande 0,36 km²), in `regione.json` come laghi fini a 62,5 m, con il
  livello del punto di trabocco: il bordo è sul terreno (scarto massimo misurato 6 m in pochi punti, contro 26–32 m
  dei laghi dietro gli sbarramenti). Uguali in ogni partita; sulla Carta le celle allagate per più del 40 % sono lago.
- **Clima reale:** temperatura dalla quota e dalla latitudine vera, nessuna fascia compressa (niente aride).
- **Confini:** i bordi di terra non si attraversano; oltre, il rilievo si vede fino all'orizzonte [proposta].
- **Adattamenti del generatore (passo b):** fiumi che escono dal bordo (Savio, Marecchia,
  Conca, Foglia, Metauro verso nord-est, Tevere a sud); valichi veri pochi e bassi (sotto); regole di
  varietà del rilievo (deserto, neve, catene, fondovalle–crinale) come semplici letture; massicci vuoti.
- **Passi (PR):** (a) rilievo come Carta e griglia fine nella vista della Carta (`?mondo=reale&carta`);
  (b) generatore sul rilievo vero; (c) Scene a piedi; (d) voce nel menu d'avvio e salvataggi.
- **Passo (b), fatto (29/11/2026):** `generaCartaReale` (`js/mondo/reale.js`) fa la Carta sulle quote vere con le
  fasi del generatore dal drenaggio in poi; poi la stessa catena del mondo generato (fiumi fini, luoghi, siti, strade,
  griglia) nel Worker, con la chiave di cache `VERSIONE_GENERATORE|regione-VERSIONE_REALE|seme`. Il seme cambia
  luoghi, boschi e nomi, non il rilievo.
  - Quota nel mondo (`quotaMondo`): Catmull-Rom sulla griglia vera da 62,5 m (`carta.rilievoFine`), senza dettaglio
    procedurale (il dettaglio sotto i 30 m arriva con le tessere, passo c).
  - Quote della Carta: quelle vere (media della cella). Il drenaggio scava e colma su una copia (bacini, laghi,
    tracciati); sui fiumi (bacino ≥ 150 km²) il letto si abbassa dove sale: 89 celle su 6.724, al massimo 119 m nelle
    gole a sud di Cagli (la media del km comprende i fianchi della gola).
  - Clima: 14 °C al livello del mare, −0,65 °C ogni 100 m, niente fascia arida. Biomi (seme 570549): collina 48 %,
    foresta 41 %, pianura 9 %, palude 1 % (costa), roccia 1 %.
  - Densità: `carta.densita` = terra / 10.000 km² (0,63) scala i conteggi di luoghi maggiori e siti (`siti.js`,
    `luoghi.js`); il mondo generato non cambia (densità 1). Seme 570549: 21 rocche (8 di casata, 3 maggiori),
    187 villaggi, 3 monasteri, 3 città, 32 mulini; verifiche di fiumi, rocche, siti e accessi superate.
  - Valichi (deciso con l'utente): dove sono le selle vere, a qualunque quota fino a 1500 m (restano le altre
    condizioni di `luoghi.js`). Seme 570549: 6 valichi tra 607 e 1193 m (il più alto al Mandrioli). Con il minimo
    di 1000 m del mondo generato ne restava 1.
  - Laghi: Ridracoli e Mercatale sono più piccoli di una cella da 1 km e il drenaggio della Carta non li vede; con
    i dati attuali non compaiono. Servono la maschera dei laghi della WBM a 62,5 m e un lago «fine» (passo c o a sé).
- **Passo (c), Scene a piedi (29/11/2026):** con `?mondo=reale` la partita parte sulla Carta reale come il percorso di
  prova (niente menu, niente salvataggi letti né scritti, `&centro=x,z` in metri del mondo per un punto preciso); il
  clic sulla vista della Carta porta nella Scena.
  - **Tessere da 31,25 m** (`assets/terrain/nordmarche/tessere/`, 116 file da 8 km, 7,8 MB in tutto; quelle di solo
    mare non ci sono): si scaricano solo attorno al blocco (`attesaTessere`, quadrato di ±2,5 km) e si tengono con la
    Carta nella pagina. Prima di costruire un blocco `preparaMondo` le aspetta, così tutto ciò che legge la quota lì
    vede gli stessi dati; dove mancano vale la griglia da 62,5 m. Rispetto alla griglia aggiungono 0,6–1,9 m di scarto
    quadratico (p99 2–6 m, di più in montagna); al bordo fra due tessere il salto è sotto i 10 cm.
  - **Rialzi del modello di superficie** (case, filari, boschi): nelle tessere, dove il terreno è piano (pendenza della
    superficie lisciata sotto ~2,3–4,6° e meno di 30–60 m di dislivello entro ~1 km) ciò che supera di più di 1,5 m la
    mediana dei dintorni (~280 m) si abbassa, al più di 30 m. Tocca lo 0,6 % dei punti, al più 16,5 m (Cesena,
    Santarcangelo, Cattolica, il borgo di Gradara); rupi e pianori (San Leo, Maiolo) restano: senza la condizione sul
    dislivello si abbassavano di 50–70 m.
  - **Laghi fini** dalla maschera Copernicus: fatti e poi tolti (30/11/2026, vedi «Laghi artificiali» sopra).
- **Varietà fra le partite (deciso con l'utente, 29/11/2026).** Sul rilievo vero fiumi e terreno sono sempre gli stessi
  e il generatore non vi forma laghi (0 su ogni seme: niente conche chiuse). Due aggiunte, solo in modalità reale:
  - **Rocche:** `LUOGHI.caso` = 0,5 moltiplica stime e punteggi per un fattore fra 0,5 e 1,5 dal seme. Prima, cambiando
    seme, 17–20 rocche su 21–22 restavano entro 2 km; ora 8–10 su 22–23 (i punti migliori del terreno restano più
    probabili). Il mondo generato ha caso 0 (invariato).
  - **Laghi inventati** dietro sbarramenti a frana: fatti e poi tolti (30/11/2026, vedi «Laghi artificiali» sopra).
- **Passo (d), menu e salvataggi (29/11/2026):** nel menu d'avvio, «Nuova partita» ha la riga «Mondo» (mondo generato /
  Nord Marche e Romagna). Ogni mondo ha le sue partite: `Save.mondo` nel salvataggio e slot a parte (7 Libera, 8 Storia
  sul mondo reale; 0 e 6 restano del mondo generato), con «Continua», «Scarica» e il file JSON che porta il suo mondo.
  La partenza a Tavullia resta solo nel mondo generato. La vista della Carta genera le anteprime nel mondo della
  partita. Crediti del rilievo (Copernicus) nel menu. `?mondo=reale` da solo resta la scorciatoia di sviluppo senza
  salvataggi; `?mondo=reale&libera` (o `&storia`) continua o comincia la partita del mondo reale.

## M7 — Rocca e borgo — fase corrente

> Ripresa dopo la chiusura della milestone «Prestazioni» (21/11/2026): i contenuti nuovi seguono le regole di
> `docs/PRESTAZIONI.md`, passo 6 (borgo, cavallo e persone insieme ≤ 3 ms GPU e ≤ 120 chiamate; case ≤ 1.500 / 200
> triangoli; componenti ripetuti in InstancedMesh condivise, ≤ 40 chiamate per il borgo; ≤ 8 materiali; niente
> interni; nessuna PointLight oltre le 4–6 previste) e ogni PR passa dal percorso di prova (`?seme=570549&prova`,
> anche con `&centro=` sul borgo).

> **Riallineato (novembre 2026)** alla regione di 120×90 km, alla gerarchia di densità, al castello di valle,
> ai valichi tra grandi valli e al tempo ×10 (`docs/GDD.md` §2 «Dimensioni e densità», «Valichi e forcelle»;
> §3 «Ritmo del tempo nelle Scene»). Design di partenza: M4, «Dopo la valutazione — rocca, borgo ed edifici»
> e «stile simil-realistico da codice»; `docs/GDD.md` §3 *Interazione con luoghi*; `docs/EARLY_GAME.md` §1 e §3.

**Obiettivo.** Nella regione generata ci sono **2–3 rocche** con il loro borgo murato, su siti credibili e
diversi, di importanza e quindi di grandezza diversa. Il garzone parte **fuori dalla porta del borgo di un
castello di valle**: dal borgo vede la rocca sopra le mura e, alle spalle, il crinale a 3–5 km. La sessione
tipica del GDD (15–20 minuti reali) è salire dal castello al crinale per guardare oltre. Ci si cammina
attorno e dentro le due cinte; le porte degli edifici aprono la Carta del cronista (segnaposto); di notte le
finestre e le torce si vedono da lontano; qualche persona sta al suo posto. Da lontano (orizzonte) e sulla
Carta la rocca si riconosce.

**Cosa offre oggi il mondo** (M6 chiusa, più i ritocchi fatti durante M7):
- regione di **120×90 km** a celle di 1 km; oltre il confine la Carta prosegue a specchio; generazione
  0,2–0,6 s;
- quota del mondo come funzione pura delle coordinate (`quotaMondo` + `scavaFiumi` in `scena.js`), usata dal
  blocco, dall'orizzonte, dalla Carta zoomata e dalla ricerca dei percorsi dei fiumi (`fiumi.js`);
- fiumi (bacino ≥ 150 km²) e **torrenti** (≥ 20 km²) in `carta.fiumi`, laghi; nelle Scene il fiume scava una
  fascia di versanti larga R = 120 + 8·semilarghezza m (~240–600 m) dall'asse;
- catene con **zoccolo** (fondovalle che salgono addentrandosi), **valichi tra grandi valli contrapposte**
  (`carta.valichiCarta` → `carta.valichi`, 0–4 per mondo nei 30 semi di prova, 85 % con sentinella), 2–6
  gruppi montuosi con pareti e forcelle;
- siti delle rocche (`carta.luoghi`, passo 1): **la partenza è un castello di valle in 30 semi su 30**
  (quota 155–1284 m, crinale +800 m a 2,9–5 km, fiume a 1–4,2 km o nessuno entro 6, lavoro di terra 2,5–12 m
  sotto la rocca e 5–25 m sotto il borgo, pendenza del borgo 3–15°); gli altri siti sono quasi sempre di
  fiume, a volte d'altura, di valle o di valico (valico in 4 semi su 30: i valichi sono pochi);
- orizzonte in quattro anelli fino a 110 km (il quarto, a passo 2 km, usa la sola Carta); di notte la nebbia
  chiude la vista a ~110 m: restano solo le luci;
- tempo ×10 nelle Scene, la Carta costa lo stesso tempo di gioco; il calendario scorre per ciò che si fa;
- **il cavaliere non esce dal blocco di 2×2 km** della Scena: da una Scena all'altra si passa solo dalla
  Carta. Il crinale del castello di valle (3–5 km) oggi non si raggiunge di persona.

Il castello di M4 (`castle3d.js`) misura il terreno sotto di sé e si adatta; `componiSuolo` unisce terreno e
superfici costruite. Mancano: il terreno modellato sotto rocca e borgo, tutto ciò che è borgo, e l'uscita dal
blocco.

### Decisioni tecniche

**1. Siti** (fatto, passo 1; dettagli e misure nel passo). Fase 9 ridotta del generatore nel Worker
(`js/mondo/luoghi.js`), in cache con la Carta. Quattro caratteri: **valle** (≤ 5 km da un crinale 800 m più
alto: terrazzo o dosso di fondovalle, senza obbligo di cima né dominanza), **fiume**, **valico** (sotto un
valico, a 8–15 km), **altura**. 2–3 siti a ≥ 15 km (scalini 12 e 8), nelle zone a 25–80 km dal centro; la
partenza è di valle ed è un castello di casata, degli altri il migliore è la sede maggiore se sono tre.
Densità del GDD: i luoghi maggiori stanno a ~18 km e saranno 30–40 per mondo con la milestone dei luoghi,
che riuserà questo punteggio; in M7 se ne costruiscono 2–3.

**2. Terreno sotto: due livelli.**
- *Grosso, nel mondo* (terrapieni e terrazze, ~10–30 m di scala): `spianaLuoghi(carta, x, z, h)` dopo
  `scavaFiumi`, funzione **pura** delle coordinate e dei soli dati di `carta.luoghi` (quote dei piani e
  contorni calcolati una volta nel Worker). Dentro ogni contorno (rocca, terrazze del borgo) la quota è quella
  del piano; fuori si raccorda al terreno con una scarpata morbida larga in proporzione al salto (sotto ~25°)
  tranne dove c'è un muro di contenimento. Un **solo punto** per la quota finale (`quotaFinale`): oggi la
  stessa somma è ripetuta in blocco, orizzonte e Carta zoomata, e dimenticarne uno darebbe una giuntura.
  [Certo] se la modifica è pura, blocchi vicini e orizzonte combaciano come oggi. Il quarto anello
  dell'orizzonte (solo Carta) la ignora: a 18+ km un terrapieno di 100 m non si vede.
- *Fiumi:* i contorni e le loro scarpate stanno **fuori dalla fascia del fiume** (R dall'asse più 50 m), così
  `spianaLuoghi` non tocca alvei e versanti scavati e il percorso dei fiumi (calcolato sulla quota senza
  luoghi) resta valido. Nei siti di valle con il fiume vicino (fino a 350 m) il borgo si allunga sul lato
  opposto o il sito si scarta: lo decide il passo 2 nel Worker, con un controllo nella verifica dei luoghi.
- Il piano più basso sta almeno 6 m sopra il pelo dell'acqua del fiume più vicino (niente borgo
  allagabile).
- Solo operazioni esatte (`+ − × ÷`, `sqrt`, `floor`), come le altre parti che decidono la forma del mondo.
- *Fine, costruito* (cortili, passaggi, rampe, scalini, sotto il metro): `quotaSuolo` di rocca e borgo
  tramite `componiSuolo`, come in M4. La griglia del terreno (7,8 m) non fa muri né scalini: lo stacco
  verticale lo fanno i **muri di contenimento** (mesh), il terreno sotto resta appena più basso e coperto.

**3. Cinte ed edifici.**
- *Importanza e grandezza* (richiesta dell'utente): tre classi, decise per ora dal sito e più avanti dalla
  fazione con la milestone dei luoghi:

  | Classe | Rocca | Borgo | Case | Edifici |
  |---|---|---|---|---|
  | *rocca minore* | ~36×32 m, mastio, niente sala d'armi | ~80×60 m, 1–2 terrazze | 8–14 | stalla, taverna, fabbro; cappella nella rocca |
  | *castello di casata* (corte minore) | ~48×40 m | ~130×90 m, 2–3 terrazze | 20–30 | tutti quelli sotto |
  | *sede maggiore* (corte maggiore) | ~60×50 m, doppio mastio o palazzo | ~200×130 m, 3–4 terrazze, seconda piazza | 40–60 | tutti, più chiesa nel borgo e loggia grande |

  La sede maggiore si costruisce in M7 solo se il budget di prestazioni regge (passo 5). [Ipotesi] misure e
  numeri delle case da tarare a occhio. Città più grandi restano fuori.
- *Disposizione secondo il carattere del sito* (orientamento dal sito: `verso` del borgo):
  - **valle** (la partenza): rocca su un terrazzo o sperone del versante, sopra il fondovalle; borgo ai suoi
    piedi, allungato lungo la valle su 1–2 terrazze; porta del borgo verso la via di fondovalle; il crinale
    sopra la rocca è la meta della sessione;
  - **fiume** e **altura**: rocca in cima, borgo addossato più in basso sulle terrazze, porta verso valle o
    verso il fiume;
  - **valico**: rocca allo sbocco della valle, borgo lungo la valle; porta verso la strada che sale al passo.
  In tutti i casi due porte: **porta del borgo** (torre-porta) e **porta della rocca**, che si apre nel borgo;
  via principale dalla porta del borgo alla piazza del mercato e su fino alla rocca.
- *Rocca*: mastio, sala d'armi (palazzo a due piani), armeria, cappella con campaniletto, pozzo; torri
  angolari tonde come in M4. *Borgo*: stalla (lunga e bassa, vicino alla porta, con recinto), taverna (con
  insegna), mercato (piazza con banchi e loggia), fabbro (bottega con forgia), guaritore, case a schiera nei
  lotti lungo la via. Mura del borgo più basse (~7 m) con torri quadrate ogni ~35 m.
- *Codice*: rocca e borgo sono **oggetti del mondo**, costruiti da `carta.luoghi` in coordinate del mondo e
  posati nella Scena con lo spostamento del blocco, non parti del blocco: così sopravvivono al cambio di
  blocco (punto 6) e un sito tagliato dal bordo non è un caso speciale. `castle3d.js` si generalizza (piano e
  misure dal sito, non misurati), `js/3d/borgo3d.js` per borgo ed edifici (approvato). Le case nascono da
  pochi tipi variati per lotto.
- *Prestazioni* (60 FPS su PC medio): [Probabile] il limite vero sono le chiamate di disegno, non i
  triangoli. Castello di casata: ≤ 80 chiamate, ≤ 80 000 triangoli; la sede maggiore con le stesse chiamate.
  *Instancing* per merli, finestre, coppi, banchi, case dello stesso tipo; geometrie fuse per materiale
  (`BufferGeometryUtils`, approvato); collisioni in una griglia; la camera fa il raycast su sagome semplici.
  F3 mostra chiamate, triangoli e luci attive.
- *Stile*: simil-realistico da codice: mattoni per rocca e mura, intonaco chiaro e mattoni per le case,
  coppi, legno scuro; texture generate a runtime (canvas); `MeshStandardMaterial` dove rende. Un'unica area
  culturale.

**4. Porte, luci, persone.**
- *Porte*: entro ~1,5 m e rivolti verso la porta, «E: entra — Taverna»; `E` apre la **Carta del cronista
  segnaposto** (overlay in stile manoscritto: nome dell'edificio, una riga, «Esci»). Mentre è aperta il tempo
  non scorre e per ora entrare non costa tempo: le azioni con la loro durata (GDD §3, «il calendario scorre per
  ciò che si fa») arrivano con la Veglia. Niente interni 3D; le case generiche non si aprono.
- *Luci notturne*: torce alle due porte e su alcune torri, finestre accese (meno dopo Compieta), taverna e
  forgia più luminose; materiali emissivi con `fog: false`, a istanze (di notte la nebbia chiude a ~110 m: sono
  l'unica cosa visibile). `PointLight` vere solo per le **4–6 sorgenti più vicine** al cavaliere.
- *Persone segnaposto*: figure semplici ferme ai loro posti (stalliere, oste, fabbro, mercante, guaritore, due
  guardie per porta) e **alcuni popolani che camminano** su percorsi fissi (2–3 nel borgo minore, fino a 6–8
  nella sede maggiore), che girano attorno al cavaliere. Di notte restano le guardie. Simbolo sopra la testa
  entro 8–10 m, «E: parla — Oste» da vicino; stesso overlay. Collisione a cerchio.

**5. Da lontano e sulla Carta.**
- Il terrapieno è nel mondo: l'orizzonte lo mostra da sé. **Sagoma** semplificata (mastio, torri, cinta, tetti:
  < 1 000 triangoli, 2–3 chiamate) sulla superficie degli anelli fino a 6 km; fino a 18 km solo il mastio;
  oltre niente (a 18 km un mastio di 22 m è sotto il pixel). Di notte le luci come punti che ignorano la nebbia,
  fino a ~10 km.
- *Carta* (fatto al passo 1): segni per classe, partenza cerchiata, valichi, «Vai alla rocca». Con lo zoom il
  terrapieno comparirà nelle curve di livello. Niente nomi (milestone luoghi).

**6. Uscire dal blocco** (nuovo, [da decidere con l'utente]). La sessione del GDD «dal castello al crinale»
chiede di camminare 3–5 km; oggi il cavaliere si ferma al bordo del blocco di 2×2 km. Proposta: quando il
cavaliere si avvicina al bordo (~400 m), si genera nel Worker il blocco centrato su di lui e si sostituisce
quello vecchio senza stacchi (la quota è pura: blocchi e orizzonte combaciano già, giuntura 0 m; orizzonte e
acque si ricostruiscono, 250–400 ms oggi, da spostare nel Worker o da spezzare tra i fotogrammi); rocca e
borgo restano perché sono oggetti del mondo. Il castello di valle senza questo passo resta una partenza
con un crinale visibile ma irraggiungibile.

**7. Fuori da M7** (milestone «luoghi, fazioni e nomi»): altri castelli (30–40 per mondo), villaggi, città,
porti, monasteri; le **torri di sentinella dei valichi** (oggi solo un dato); strade, ponti e guadi (resta il
viottolo dalle porte); nomi e fazioni; azioni della Veglia ed eventi degli edifici; interni; cavallo;
vegetazione e oggetti sparsi (milestone successiva); altre aree culturali; nebbia della conoscenza sulla
Carta. Tavullia resta la scena di prova con il castello di M4.

### Passi (ciascuno provato nel browser)

1. **Siti sulla Carta.** Fase 9 ridotta, `carta.luoghi` con 2–3 siti e la loro classe, segni e «Vai
   alla rocca» nella vista della Carta; pulsante di sviluppo che mostra i candidati con il punteggio.
   *Prova:* su più semi i segni stanno su siti di valle, fiume, valico o altura, mai in acqua né sulle
   pareti, a ≥ 15 km tra loro; verifica su 30 semi.
   **Stato: fatto.** Qui sotto la cronologia del passo, con le modifiche al generatore fatte nel frattempo
   (valichi, zoccolo, torrenti, regione di 120×90 km, tempo): le misure più vecchie (zone a 90 km, distanza
   20 km, 600×450 km) valgono per il mondo di allora. Stato attuale riassunto in «Cosa offre oggi il mondo».
   *Prima versione* (mondo di 600×450 km): `js/mondo/luoghi.js` (`scegliLuoghi`, `aggiungiLuoghi`), chiamato
   nel Worker dopo `generaCarta` e salvato nella cache con la Carta (`VERSIONE_GENERATORE` = `m7-siti-1`).
   - *Stadio 1:* ~55 000–65 000 celle ammesse; si affinano le 260 stime migliori, 65 per ognuna delle zone
     a 90, 140, 220 e 400 km dal centro.
   - *Valichi* (`trovaValichi`, deciso con l'utente: vedi `docs/GDD.md` §2, «Valichi e forcelle»): selle
     della Carta (≥ 4 cambi di segno attorno alla cella) **tra 1000 e 2000 m** i cui due lati bassi scendono,
     seguendo il flusso, a due fiumi diversi almeno 300 m più in basso, che lungo i fiumi si raggiungono solo con un giro
     ≥ 25 km (o mai: foci diverse); ai due lati alti il crinale sale di ≥ 100 m entro 5 km; niente pareti
     dei gruppi montuosi nel raggio di 2 km (lì sono forcelle). Dei valichi entro 10 km il più basso.
     L'85 % ha una **sentinella** (`presidio`; la costruzione arriva con la milestone dei luoghi).
     30 semi: 12–57 valichi per mondo, 0–12 entro 90 km dal centro. **L'85 % sta su una catena**: le valli
     che si addentrano dai due lati lasciano una sella tra le testate. 119 delle 127 catene lunghe (crinale
     oltre 1500 m esteso più di 40 km) hanno almeno un valico. `carta.valico` resta il nome delle celle di
     forcella (legenda corretta: «forcella»).
     *Prima versione (scartata dall'utente):* senza limiti di quota e con 250 m sui fondovalle, 74–157
     valichi per mondo, il 10 % sotto i ~450 m: selle di collina, che sono semmai siti da rocca.
     *Correzione:* la prima versione del passo misurava la vicinanza alle **forcelle** (8–12 km): sono a
     2300–3400 m e la terra sotto i 900 m sta a 5–17 km, quindi in 30 semi nessun sito «di valico».
     L'utente ha fatto notare che il criterio era sbagliato in sé (le forcelle raramente si presidiano).
   - *Valichi tra grandi valli e zoccolo* (richiesta dell'utente, passata dalla sessione M5; seme 171289: le
     valli che salivano da lati opposti della catena non avevano un passo tra le testate, che invece cadeva tra
     valli indistinte). Misurato: le selle tra quelle testate stavano a 2248 e 2666 m (fuori dai 1000–2000 m
     accettati) e i fondovalle restavano 1500–1900 m sotto il crinale fin quasi ai suoi piedi. Nessun parametro
     esistente cambiava il profilo (erosione: solo più laghi; pedemonte: nullo o contrario); la causa era la
     formula dei fianchi delle catene, di soli contrafforti. Due cambi in `carta.js`
     (`VERSIONE_GENERATORE` = `m7-valichi-3`):
     1. **Zoccolo dei contrafforti** (`FORMA.catene.zoccolo` = 0,3): il piede della catena ha una base continua.
        Quota mediana dei fiumi a 0-3 / 3-6 / 6-10 / 10-20 km dalla terra sopra i 2000 m: seme 171289 da
        1687/1062/675/354 a 1928/1381/1017/381 m, seme 48213 da 1789/1336/886/560 a 1875/1389/1092/626 m; fasce
        di quota e laghi quasi invariati.
     2. **Valichi tra grandi valli contrapposte** (`valichiTraValli`, prima del drenaggio, regola nuova
        approvata dall'utente): testate dei fiumi (bacino ≥ 150 km², 250–1600 m, entro 15 km da terra oltre
        1700 m); coppie a 6–32 km di sistemi diversi (foci diverse o giro ≥ 25 km); il passo è il punto più alto
        del percorso che minimizza la quota massima in un corridoio di 3 km, almeno 400 m sopra entrambe le
        testate e al più a 3000 m. Se è sopra i 2000 m si scava un intaglio (dolce lungo il passaggio, che
        sale ai lati) fino a 2000 m, al più di 500 m: valichi alti fino a ~2500 m, senza chiusura invernale
        (deciso con l'utente). Punteggio: quota del passo, salita dalla testata più bassa, distanza tra le
        testate, grandezza delle due valli; al più un valico ogni 20 km. Drenaggio, fiumi e laghi si
        calcolano poi sul rilievo scavato. Nessun gruppo montuoso a meno di 9 km da un valico.
        `luoghi.js` (`valichiDaCarta`) li rende `carta.valichi` (con sentinella all'85 %); `trovaValichi`
        resta per le Carte senza `valichiCarta`. 12 semi: 8–21 valichi, 0–5 alti; tutte le verifiche
        (fiumi, panorami, varietà, luoghi) superate; generazione 3,2–4,3 s (prima 2,6–3,4).
        Seme 171289: un valico a 1389 m verso (327, 98), vicino alla prima coppia indicata dall'utente, e uno a
        1799 m verso (362, 104), vicino alla seconda. Con lo zoccolo il rilievo cambia, quindi le sorgenti
        indicate sullo screenshot non sono più le stesse. Limite: le testate di questi due valichi restano
        basse (265–404 m e 219–869 m), quindi la salita all'ultimo tratto è ancora ripida.
   - *Valichi come i passi dolomitici* (segnalato dall'utente: valichi in cima a cucuzzoli isolati, con la strada
     che ci sale per niente). Misurato sul rilievo delle Scene (seme 395728): due valichi su quattro erano cime
     (il terreno scendeva di oltre 150 m in 10–12 direzioni su 16). Causa: il passo era il punto più alto di un
     percorso «minimax» in un corridoio di 3 km tra due testate; se la via bassa passava fuori dal corridoio,
     il punto cadeva su un rilievo. Nuovo calcolo (`valichiTraValli`, `VERSIONE_GENERATORE` + `valichi-2`):
     ogni cella appartiene alla valle in cui scende (il ramo di fiume tra due confluenze, bacino ≥ 40 km², entro
     10 km di discesa); tra due valli confinanti il valico è il punto più basso del loro spartiacque. Condizioni:
     giro lungo i fiumi ≥ 20 km (o sistemi diversi), passo 250 m sopra le due valli, tra 900 e 3000 m, entro
     8 km da terra oltre 1700 m (una sella in collina non è un valico), cresta ai lati almeno 250 m sopra il passo
     scavato entro 4 km. Punteggio: salita dalla valle più alta, pendenza della salita più ripida, grandezza
     delle valli, strada risparmiata. Poi `luoghi.js` (`sellaFine`) cerca la sella sul rilievo delle Scene, su
     una griglia di 125 m tra due punti giù per le due discese. 10 semi: 1–5 valichi (881–2526 m), nessun
     cucuzzolo, 14 su 24 selle simmetriche (scende da due lati opposti e sale dagli altri due); gli altri sono
     colli asimmetrici sul fianco di un massiccio o varchi dove si toccano tre valli. Strade: ogni valico è
     collegato alle sue valli; regole del generatore tutte superate, tempi invariati.
   - *Canyon vicino alle sorgenti* (segnalato dall'utente: sopra una valle larga appena scavata, un taglio stretto
     e profondo con pareti verticali). Misurato (seme 395728, 60 corsi d'acqua): 46 punti con pareti di 5–21 m entro
     8 m dalla sponda, tutti su torrenti a 200–1300 m dalla sorgente. Cause: il letto sempre in discesa non risale dopo
     il punto più basso incontrato, quindi una sorgente in un avvallamento con una gobba a valle restava 20–30 m sotto il
     rilievo; e vicino alla sorgente i versanti sono attenuati (contro la conca a ferro di cavallo), quindi l'alveo era
     un taglio. Ora (`FIUMI_SCENA.secco`, `ripa`): se nei primi 1500 m il letto sta più di 4 m sotto il rilievo, la
     sorgente scende dopo l'ultimo punto così (`inizio` della polilinea; più a monte asciutto, anche nei tracciati e
     nella Carta zoomata), e il fianco vicino all'alveo sale al più di 0,6 m per metro. Punti a canyon: 46 → 0 (e 0
     sul seme 570549); fiumi rialzati (terreno di lato più di 3 m sotto il pelo) 66 → 31 e 256 → 48. `VERSIONE_GENERATORE`
     `+sorgenti-1`.
   - *Valli più alte e torrenti* (richiesta dell'utente: fondovalle a 400 m sotto montagne di 2000 m sono rari;
     le sorgenti partono quasi dalle cime). Misurato: le «sorgenti» visibili erano solo i punti dove il bacino
     arriva a 150 km² (già un fiume); i torrenti esistevano nel drenaggio ma non si disegnavano. Due cambi
     (`VERSIONE_GENERATORE` = `m7-torrenti-1`):
     1. Zoccolo dei contrafforti a 0,6: fiumi a 3-6 / 6-10 km dalla terra sopra i 2000 m a 1534/1250 m (seme
        171289; erano 1062/675 senza zoccolo) e 1523/1326 m (48213); laghi 71 e 55, fasce invariate.
     2. **Torrenti** (`tracciaTorrenti`, `DRENAGGIO.torrente` = 20 km²): corsi da 20 a 150 km² dalle sorgenti
        al fiume (o torrente) in cui confluiscono, punti delle celle spostati da un rumore (niente righe a
        griglia), ultimo punto esattamente sul corso ricevente (le Scene raccordano lì il letto). Sono in
        `carta.fiumi` dopo i fiumi (`carta.sogliaTorrente`); nelle Scene alvei più stretti (semilarghezza 1,5 +
        0,6·√bacino m: ~8 m a 20 km²); nella Carta una classe sottile. Le rocche contano solo i fiumi. In
        montagna i torrenti nascono a ~1700 m, 750–1000 m sotto la cima vicina (come nelle Alpi). Costo:
        ~2250 corsi in più, `fiumiScena` ~0,9 s alla prima Scena (prima ~0,6). Valichi: testate fino a 2100 m e
        250 m sotto il passo (con le valli più alte i 400 m ne lasciavano 2–11 per mondo): 5–18 per mondo.
   - *Fiumi diritti nella Carta zoomata* (segnalato dall'utente): in pianura il percorso a costo minimo era una
     retta che perdeva le anse della Carta. Ora il tratto tiene il tracciato della Carta se questo non sale mai
     più di 6 m sopra il livello atteso (`FIUMI_SCENA.tratti.tieni`), e altrove il richiamo verso le anse è più
     forte (`PERCORSO.attrazione` 3).
   - *Carta, il cavaliere* (richiesta dell'utente): freccia della direzione in cui guarda e cerchi a 10 e 20 km
     con il tempo di marcia sulla Carta (~15 min/km, `docs/GDD.md` §3: 2,5 e 5 h).
   - **Mondo regionale di 120×90 km** (deciso con l'utente, `docs/GDD.md` §2 «Dimensioni e densità»;
     `VERSIONE_GENERATORE` = `regione-1`). A 600×450 km tra due luoghi d'interesse c'erano ore di cammino. Si
     rimpicciolisce la scala d'insieme, non quella locale:
     - *forma*: deformazione 60 km, continente 70, scala grande 160, bordo 10; catene: linea 110 km, maschera
       140, spina e pedemonte più larghi in proporzione (0,2 / 0,5), contrafforti ogni ~7 km (`dettaglio` 7,
       erano 32: creste e valli ogni ~16 km) più alti (1,4), zoccolo 0,55; colline 40 km, poggi 30 km;
     - *clima*: latitudine completa (−4 → 21 °C) su 90 km, rumore 60 km, umidità con il mare a 25 km e il sud
       più secco (con il mare sempre vicino la zona arida c'era in 6 mondi su 30; ora in 24); boschi a grumi
       di 14 km;
     - *varietà*: finestre di 25×25 km (passo 12); deserto–neve sostituita da «sabbia e neve non si toccano»
       (≥ 4 km); distese ≤ 15 km come prima;
     - *gruppi montuosi* 2–6 (uno ogni 300 km² oltre 1400 m), *valichi* testate da 40 km² entro 10 km dai monti,
       coppie a 5–25 km, uno ogni 15 km; *rocche* zone a 25–80 km dal centro, distanza 15/12/8 km, bordo 8 km;
     - *castello di valle* (regola dell'utente): carattere `valle` per i siti a ≤ 5 km da un punto 800 m più
       alto (niente obbligo di cima né dominanza: terrazzo di fondovalle, fiume anche a 350 m); la partenza è
       di valle, e la verifica dei luoghi lo chiede quando il mondo ha montagne;
     - *bordo*: oltre il confine la Carta prosegue a specchio nelle Scene e nell'orizzonte (con l'orizzonte a
       110 km il bordo si vede quasi sempre; ripetuta, l'ultima cella dava una striscia piatta);
     - *Carta*: rilievo delle Scene e fiumi come nelle Scene già da zoom ×1 (la Carta intera è 120×90 celle).
     Misure su 30 semi: generazione 0,2–0,6 s (era 3–4,7 s); 1–7 catene; fondovalle→crinale (+800 m) in
     montagna con mediana 2,2–6,4 km; 29 su 30 rispettano tutte le verifiche (fiumi, panorami, varietà, luoghi):
     nel seme 79190 la sola catena ha i fondovalle a 5–9 km dal crinale e nessun sito di valle. Un salvataggio
     del mondo di prima fuori dalla regione riparte dalla rocca.
   - *Salita più rapida* (richiesta dell'utente: 100 m di dislivello in ~3 minuti di corsetta, crinale a 800 m in
     20–25 minuti): in salita la curva della velocità è più dolce (`pendenzaKSalita` 0,7, minimo ×0,7 invece di
     ×0,5); discese e piano invariati. Minuti di corsetta per 100 m di dislivello a 10°/15°/20°/30°: da
     4,3/3,4/3,0/2,1 a 3,4/2,4/2,0/1,5 (un escursionista vero: ~10). Crinale a 800 m in ~12–16 minuti.
   - *Tempo nelle Scene ×10* (deciso con l'utente): un solo rapporto, da fermi come in movimento, di giorno come
     di notte (prima ×15 e ×60). Dal castello al valico ~3,5 ore di gioco in ~20 minuti reali; la Carta conta già
     la salita (`VIAGGIO.METRI_PER_METRO_SALITA`). M6 chiusa dall'utente.
   - *Carta allineata alla Scena* (deciso con l'utente): `VIAGGIO.METRI_PER_PASSO` 3456 m (un Passo = 18 minuti
     reali di corsetta a ×10), ~52 minuti di gioco per km, ~10 km al giorno a piedi; a cavallo ~2× (solo regola:
     `METRI_PER_PASSO_CAVALLO`, il cavallo è una milestone futura). Forza invariata (100 ≈ 30 km camminando: una
     giornata di marcia ne consuma ~metà–tre quarti). Cerchi della Carta con ore e giorni di marcia. Tasto T
     (Avanza) solo per i test, tolto dall'aiuto a schermo: il tempo passa muovendosi, agendo o riposando.
   - *Prova: andature più veloci* (richiesta dell'utente: di persona 1 km costava ~5 minuti reali di corsetta, e
     tra un luogo e l'altro non c'è ancora nulla): corsetta 4,5 m/s (era 3,2), scatto 8 (era 6); 1 km in ~3,7 e
     ~2,1 minuti reali. Carta riallineata: `METRI_PER_PASSO` 4860 (~37 minuti di gioco per km, ~14 km al giorno).
     La cura vera resta la densità (cose della campagna ogni 0,5–1,5 km, dettagli ogni 100–300 m).
   - *Punti panoramici solo sulle alture* (segnalato dall'utente: la pianura aperta era piena di triangoli, la
     collina quasi vuota). La griglia ogni 3 km faceva passare i punti di pianura, che vedono le montagne lontane
     già da terra. Ora (`verificaPanorami`): candidati solo se almeno 40 m sopra la media dei dintorni a 2 km;
     una direzione conta solo se dall'altura si vede qualcosa tra 15 e 30 km che dal piede non si vedeva; sulla
     Carta il punto migliore ogni 10 km. Con 20–30 km la copertura scendeva a 85–89 % in 5 semi su 30 (le colline
     si coprono tra loro); con 15–30 km: 95,7–98+ %, tutti i 30 semi oltre il 90 %.
   - *Fiumi su terrapieni nel mondo regionale* (segnalato dall'utente). Misurato (seme 48213): nel 23 % dei punti
     il pelo dell'acqua stava più di 5 m sopra il terreno a lato (p99 48 m), e l'argine lo reggeva su un terrazzo
     con una scarpata. Cause: il letto dei tratti tenuti dalla Carta veniva dalla Carta levigata (più alta del fondo
     vero), la sorgente pure, e la media monotona lasciava il fiume sospeso sulle conche lungo la via. Ora il letto
     segue sempre il terreno della Scena e non sta mai sopra quello incontrato (dove serve scende, poi non risale);
     sorgente al terreno vero; il percorso preferisce il fondovalle (costo se a 80 m di lato il terreno scende);
     il tracciato della Carta si tiene solo se corre sul fondo; argine più ripido (0,4) e media mobile più corta.
     Terrapieni oltre 5 m: 23 → 10 % (48213), 21 → 8,5 % (855588); p99 48 → 24 m; risalite 0, giuntura 0 m.
   - *Stadio 2:* il punto più alto della cella (griglia di 50 m, poi 10 m) deve essere **una cima vera**:
     nulla più alto entro 150, 300 e 450 m (16 direzioni). Senza questa regola il primo sito del seme 48213
     era un dosso a 469 m ai piedi di un rilievo di 522 m a 400 m di distanza, e il borgo cadeva nella sella.
     Poi lavoro di terra su 52×52 m (rocca) e 90×130 m (borgo, nella migliore delle 8 direzioni in discesa),
     pendenza media del borgo, dominanza sull'anello a 1,5 km, distanza esatta dal segmento di fiume più
     vicino e dal valico più vicino (conta solo se il sito sta più in basso del valico: 15 km pieno, 25 km
     nullo). Vicino a un valico il sito può salire fino a 1300 m (altrimenti 900); per zona 20 posti
     riservati ai candidati vicino a un valico. Direzioni e gradi senza trigonometria (costanti scritte e
     arcotangente approssimata).
   - *Scelta:* il migliore nella zona più vicina al centro (partenza, castello di casata), poi uno di
     carattere diverso (fiume, valico, altura) e il migliore rimasto, a ≥ 20 km (scalini 15 e 10 km, zone più
     larghe se non bastano). Degli altri due, quello col punteggio più alto è la sede maggiore.
   - *Verifica* (`verificaLuoghi` in `verifica.js`, regola «rocche» anche in «Verifica 10 semi»): almeno 2
     siti su terra, non sulle pareti né vicino al bordo, ≥ 0,9 km dai fiumi, lavoro di terra e pendenza nei
     limiti, ≥ 10 km tra loro. **30 semi su 30: 3 siti, sempre allo scalino migliore** (zona 90 km,
     distanza 20 km), **in 26 su 30 almeno uno di valico** (negli altri 4 nessun valico entro ~110 km dal
     centro); 400–600 ms per Carta nel Worker, valichi compresi. `VERSIONE_GENERATORE` = `m7-valichi-2`.
     Le catene non sono una barriera fisica: fuori dalle pareti dei gruppi montuosi ci si può arrampicare
     ovunque (pendenza p90 in montagna ~34°). Che si passi dai valichi lo deciderà il costo del viaggio
     sulla Carta (pendenza, quota, neve) con le strade, nella milestone dei luoghi.
   - *Carta:* valichi come «)(» arancio, con un quadratino se hanno la sentinella; sotto il puntatore quota,
     altezza sui fondovalle, giro per le valli. Torre rossa più grande secondo la classe, partenza cerchiata, verso del borgo da zoom ×8;
     sotto il puntatore classe, carattere, quote, dominanza, lavoro di terra, pendenza, distanze; pulsanti
     «Vai alla rocca» (alla successiva, a ogni clic) e «Candidati» (siti validi non scelti, più chiari col
     punteggio più alto). Esito nel piede.
   - *Partenza:* nuova partita nella Scena centrata sulla rocca di partenza, 170 m più in basso verso il
     borgo, rivolti alla cima. Provvisorio: un'asta con bandiera (colore della classe) sulla cima di ogni
     rocca nel blocco.
   Limiti: la rocca di valico è vicina al valico e più bassa, ma non si controlla ancora che stia proprio
   nella valle che sale al passo; le partite salvate nel mondo generato riprendono dove erano (il terreno
   non cambia fino al passo 2).
2. **Terrapieno nel mondo.** `spianaLuoghi`, contorni e quote dei piani nel Worker (dentro `carta.luoghi`),
   il punto unico `quotaFinale`; contorni come rettangoli arrotondati; fascia dei fiumi rispettata e piano
   più basso ≥ 6 m sopra l'acqua (controlli nella verifica dei luoghi). *Prova:* sul castello di valle di
   partenza si vedono i piani e le scarpate; nessuna giuntura con il blocco accanto e con l'orizzonte; la
   Carta zoomata mostra il terrapieno; F3: salto e pendenza massima delle scarpate.
   **Stato: fatto, da provare dall'utente** (`VERSIONE_GENERATORE` = `m7-terrapieno-1`).
   - *Piani* (`luoghi.js`, `pianifica`, nel Worker dopo la scelta dei siti): piano della rocca (classe minore
     40×36 m, casata 52×46, maggiore 64×56) alla quota (massimo + media)/2 del terreno sotto; borgo subito
     dopo, lungo il verso (60×80, 90×130, 130×200 m) diviso in 1–2, 2–3 o 3–4 terrazze secondo il dislivello
     (una ogni ~6 m), ciascuna alla quota media del suo terreno, mai più alta della precedente; la rocca
     almeno 3 m sopra la prima terrazza. Si provano le 8 direzioni del borgo e si tiene quella col minor
     lavoro di terra (scarto medio piano–terreno; la direzione dell'affinamento ha uno sconto del 20 %).
   - *Fiumi:* prima `raffinaZona` attorno al sito (percorsi come nelle Scene, 50–150 ms per 3 siti); una
     direzione si scarta se nel piano o nella sua scarpata `scavaFiumi` cambia la quota o c'è acqua (fiumi
     **e torrenti**). Il piano più basso sta almeno 6 m sopra il pelo d'acqua più alto entro 300 m (si alza
     fino a 12 m, oltre la direzione si scarta). Se nessuna direzione va bene, il sito si scarta e la scelta
     si ripete. 30 semi: nessun sito scartato, nessun piano da alzare; scelta e piani 0,23–0,52 s.
   - *Quota* (`scena.js`): `quotaFinale` = `spianaLuoghi(scavaFiumi(quotaMondo))`, usata dal blocco e dalla
     Carta zoomata; l'orizzonte applica gli stessi due ultimi passi (ha un suo ramo «solo Carta»).
     `spianaLuoghi` è un **terrapieno a 25°**: per ogni piano la quota resta tra q − d·tan 25° e
     q + d·tan 25° (d = distanza dal contorno, rettangolo arrotondato): riporto dove il terreno è più basso,
     sterro dove è più alto; oltre la scarpata del piano (salto × 2,15 + 10 m, 15–120 m) si torna al terreno
     naturale in 30 m. Tra due piani vicini vince il più basso, che resta piatto fino al bordo; nel più alto il
     terreno scende a 25° verso il bordo comune: lì andranno pavimento costruito e muro di contenimento (passi
     3–4), e il terreno resterà sotto e dietro. *Scartati:* una scarpata a raccordo morbido (smoothstep)
     sommava la pendenza del versante: 31–44° in scena invece di 25°; un gradino netto tra le terrazze dava,
     sulla griglia di 7,8 m in diagonale, un bordo seghettato.
   - *Misure* (5 semi, blocco centrato sulla partenza): scarpate e raccordi 25° (27–28° dove il versante
     naturale è già così ripido); giuntura con il blocco accanto 0 m; dentro i piani più bassi quota esatta;
     piatto il 76–95 % dei piani del castello di casata, 42–87 % nella sede maggiore (salti fino a ~20 m tra
     rocca e borgo). Verifica dei luoghi con il terrapieno (piani presenti, sopra l'acqua, scarpate ≤ 26°):
     30 semi su 30.
   - *Partenza:* 35 m fuori dalla porta del borgo (fine dell'ultima terrazza), rivolti alla rocca. F3: piani
     con le quote, salto massimo, scarpate, lavoro medio, acqua vicina.
   Limiti: finché non ci sono muri, tra una terrazza e l'altra c'è una rampa a 25° (si sale) e sulle rampe in
   diagonale resta una lieve seghettatura della griglia; contorni rettangolari (forme irregolari con il borgo).
3. **Rocca sul mondo generato.** `castle3d.js` generalizzato, misure dalla classe, oggetto del mondo posato
   nel blocco; partenza davanti alla porta della rocca (provvisoria). *Prova:* come M4 (giro attorno, ingresso
   dalla porta, nessuna compenetrazione, camera mai coperta) su un sito di valle e uno d'altura; Tavullia
   invariata.
   **Stato: fatto, da provare dall'utente.**
   - `castle3d.js`: cinta rettangolare (`latoX` di traverso, `latoZ` lungo l'asse della porta; senza, quadrata
     come a Tavullia), quota del cortile dal piano del terrapieno (`piano`, mai sotto il terreno interno),
     `CLASSI_ROCCA`: rocca minore 34×30 m (mura 7,5 m, mastio 9 m di lato e 18 di altezza), casata 46×40 (9;
     11/22), sede maggiore 58×50 (10; 13/26), dentro i piani di 40×36, 52×46, 64×56 m.
   - `main.js` (`costruisciRocche`): una rocca per ogni luogo il cui piano tocca il blocco (o gli sta a meno di
     150 m), in coordinate del blocco (i blocchi ora stanno su una griglia, `centroBlocco`: il sito di solito
     non è al centro), porta verso il borgo (`verso`), rampa fino a 40 m. Il terreno sotto viene dal blocco e,
     fuori, da `quotaFinale`: una rocca tagliata dal bordo si costruisce intera. Collisioni, luci delle torce,
     pavimento costruito (`componiSuolo`) e raycast della camera come a Tavullia. Al posto delle aste.
   - Un salvataggio che cade dentro le mura (partite di prima) riparte fuori dalla porta del borgo.
   - *Misure* (Chromium headless, 3 semi: 12345 e 241996 di valle, 99454 di valle con salti grandi): 32
     assalti da 70 m verso il centro per seme, di corsa per 40 s: si entra nel cortile solo nell'assalto
     allineato alla porta (1 su 32), nessuna compenetrazione oltre 5 cm. Tavullia: stesso castello, cortile a
     173,65 m, nessuna rocca del mondo.
   Limiti: dove tra rocca e prima terrazza il salto è grande (seme 99454, ~12 m) la rampa è lunga e ripida e
   attraversa le terrazze: va ridisegnata con la via del borgo (passo 4). Nessuna prova della camera
   (stesso meccanismo di M4, già misurato).
4. **Borgo murato.** Contorno secondo il carattere del sito, terrazze con muri di contenimento, porta del
   borgo, via in rampa, raccordo con la rocca; ancora senza edifici; partenza fuori dalla porta del borgo.
   *Prova:* da fuori si capisce dove si è (rocca sopra le mura, crinale dietro); si entra, si sale alla
   rocca, nessun punto in cui si cade tra muro e terreno o si resta incastrati.
   **Stato: rifatto dopo la prova dell'utente, da riprovare.** Nuovo `js/3d/borgo3d.js` (approvato), agganciato in
   `main.js` accanto a ogni rocca (stessa interfaccia: collisioni, suolo costruito, camera, F3).
   - *Prima versione (scartata dall'utente):* terrazze piatte con un muro di sostegno a tutta larghezza tra l'una e
     l'altra e una rampa al centro: «troppo moderno», «dà l'idea dell'interno di un palazzo». Il borgo deve
     somigliare a un borgo vero: in pendio, con strade interne che girano per tutto il borgo e portano alle case.
   - *Terreno* (`luoghi.js`, `VERSIONE_GENERATORE` `…m7-borgo-pendio-1…`): il borgo è **un solo piano in pendio**:
     il terreno naturale campionato su una griglia di 10 m e lisciato (3 passate di media 3×3), in `piani[1].griglia`;
     `quotaPiano` (`scena.js`) lo interpola e il terrapieno a 25° parte dal suo bordo. La rocca resta in piano, almeno
     3 m sopra il borgo lungo il bordo comune. 20 semi: verifica dei luoghi superata; pendenza media del borgo 6–28 %,
     massima locale 10–55 %; dentro il borgo il terreno coincide con la griglia.
   - *Mura:* cinta **a gradoni lungo il pendio** (tratti di ~6 m, ognuno alto 6/7/8 m sopra il terreno interno secondo
     la classe; scarpa esterna; base sotto il terreno esterno), torri quadrate agli angoli e lungo i lati, torre-porta
     con arco e battenti dove arriva la strada (il passaggio segue il terreno), rampa fuori dalla porta fino al terreno.
     Uno **sperone** chiude l'angolo tra la torre anteriore della rocca e il retro del borgo (lì il cavaliere restava
     incastrato tra la torre tonda e il muro: 23 cm di compenetrazione).
   - *Strade interne* (richiesta dell'utente: devono girare per tutto il borgo, verso case ed edifici, non solo
     portare alla rocca): **via principale** dalla porta al piede della rampa della rocca, a tornanti da un lato
     all'altro se il pendio supera il 10 %; **via lungo le mura** a 10 m dalla cinta (posto per le case addossate alle
     mura), lati diritti e angoli smussati; **vicoli** lungo le curve di livello (1/2/3 secondo la classe) da un lato
     all'altro. Curve morbide e un leggero serpeggiare, bordi irregolari; **ciottolato** in una texture generata una
     volta al caricamento. Le polilinee restano nel borgo (`strade`) per il passo 5: gli isolati tra le strade.
     *Piedi sul selciato* (segnalazione dell'utente, 28/11: il cavaliere affondava nelle strade del borgo): il nastro
     stava 12–14 cm sopra il terreno, il cavaliere cammina sul terreno (`getHeight`). Ora 1–2 cm sopra il suolo su cui
     si cammina (terreno, o pavimento della porta e rampe di `quotaSuolo`), alzato solo dove il terreno spunterebbe fra
     due vertici (`appoggiaSulTerreno`, rocca3d.js, solo alla costruzione); lo sfarfallio lo toglie il polygonOffset.
     Misura (raycast verticale, seme 570549): strade del borgo da +12,6 a **+1,6 cm** di media (p90 2,4, p99 4,9),
     rampa e porta +2,6. Villaggi: terra battuta su una sotto-griglia del terreno (un terzo di cella, stessa
     diagonale) a **+1,0 cm esatti**; vie +1,6 cm di media, con picchi fino a ~12 cm lungo le pieghe del terreno.
   - *Rocca:* la rampa della sua porta scende sul pendio del borgo (fino a 40 m, 25 %); lì finisce la via principale.
   - *Prestazioni* (`docs/PRESTAZIONI.md`, passo 6): un borgo = **6 oggetti disegnati** (mura e torri, scarpe, pietra,
     legno, strade, merli in istanza), 5 materiali più quello del ciottolato, ~8.200 triangoli (casata).
   - *Misure* (Chromium headless): dal fuori della porta del borgo al cortile della rocca in **12 borghi su 12** (4
     semi, tre classi), 32 assalti alle mura per 3 semi: si entra solo dalla porta, **nessuna compenetrazione**.
   Limiti: borgo ancora vuoto (case ed edifici al passo 5, negli isolati tra le strade).
   - *Forme irregolari* (seconda prova dell'utente: rocca e borgo «troppo regolari», tutti uguali; porte «forzate
     davanti nel mezzo del muro frontale» con rampe sproporzionate). `VERSIONE_GENERATORE` `…m7-forme-5…`; nuovo file
     `js/3d/rocca3d.js` (approvato) per le rocche del mondo generato, `castle3d.js` resta per Tavullia.
     - *Contorni* (`luoghi.js`, solo operazioni esatte): **rocca** = poligono di 5–8 vertici attorno alla cima, raggio
       in ognuna delle 16 direzioni fin dove il terreno resta entro 5 m dalla cima (13–21 / 17–27 / 21–33 m secondo la
       classe), lisciato e variato per castello. **Borgo** = dai due vertici anteriori della rocca (A, B) una catena
       arrotondata e irregolare gira dall'altra parte; il contorno si chiude sui lati anteriori della rocca, le cui mura
       chiudono anche il borgo. Ogni piano ha `poligono` (mondo) e l'ingombro rettangolare che lo contiene (controlli
       veloci, griglia del pendio); `distanzaPiano` (`scena.js`) dà la distanza con segno dal poligono.
     - *Porte sul lato col minor dislivello:* quella del **borgo** sul lato della catena dove il terreno fuori è più
       vicino a quello dentro (lontano dalla rocca); quella della **rocca** sul lato anteriore col salto minore verso il
       borgo, con spazio davanti (i lati agli estremi A e B danno sull'angolo stretto tra rocca e cinta: penalizzati).
       Il borgo scende dalla rocca: una rampa in muratura dal cortile veniva lunga 26–40 m anche lungo il muro.
       Ora davanti alla porta della rocca il terreno del borgo si rialza in uno **spalto** di terra (0,5 m sotto il
       cortile, piatto per 8 m, poi al 16 %): la rampa in muratura è di **5–5,5 m**, lungo il muro o dritta (la più
       corta che arriva a terra entro il 22 %, dentro il borgo e fuori dalle torri), con pianerottolo e parapetti.
     - *Rocca 3D* (`rocca3d.js`): mura per lato con scarpa, una torre su ogni vertice (tonde o quadrate secondo il
       castello), mastio verso il retro, torre-porta con torce e una sola luce. Collisioni: scatole orientate e cerchi
       (le stesse funzioni servono il borgo). **Borgo 3D:** cinta a gradoni lungo la catena, torri quadrate sui suoi
       vertici e ogni ~32–38 m, torre-porta e rampa orientate secondo il lato; anello delle strade sul contorno
       rientrato di 10 m, via a tornanti adattati al contorno, vicoli di traverso alla via. La via arriva al piede
       della rampa della rocca da fuori e nel suo verso (prima passava di fianco sopra la rampa lungo il muro e il
       cavaliere ci urtava).
     - *Terrazzi sotto la rocca* (per distinguere i castelli): 0–3 fasce su 1–2 lati del retro, larghe 8–15 m (diverse
       da vertice a vertice), 2,5–7 m sotto il cortile secondo il terreno; scartate se toccano il borgo, un fiume o un
       versante troppo ripido. Cinta bassa (3,5 m) con torricelle sugli spigoli. Su 20 semi (60 rocche): 29 senza, 26
       con uno, 5 con due.
     - *Più rocche* (richiesta dell'utente, per provare tempi di generazione e varietà): `LUOGHI.numero` 36 secondo
       la densità del GDD (luoghi maggiori, 30–40 per mondo; per ora tutti rocche con borgo, con la milestone dei
       luoghi una parte diventerà città e monasteri). Candidati su tutta la Carta (900 celle affinate, al più 8 per
       tessera di 12 km), distanza minima a scalini 15/13/11/10 km; classi per punteggio: 15 % sedi maggiori, 35 %
       castelli di casata, il resto rocche minori (la partenza resta un castello di casata di valle).
       `VERSIONE_GENERATORE` `…m7-forme-5+luoghi-36…`. Misure (Node, 20 semi): **27–36 rocche**, verifica superata
       20/20, scelta dei luoghi ≤ 1,3 s; nel browser la pagina è pronta in ~4 s senza cache. [Certo] Con il bordo di
       8 km, il mare e le pareti, 30 e più rocche stanno a **~12,5 km dalla più vicina** (minimo 10), non ai ~18 km
       del GDD: o si accetta, o se ne fanno ~20 a 15 km. Seme 12345 (34 rocche): dalla porta del borgo al cortile
       della rocca **34 su 34**; rampe della rocca 30 lungo il muro e 4 dritte; terrazzi: 20 senza, 12 con uno, 2 con
       due; al più ~22.000 triangoli tra rocca e borgo (sede maggiore).
     - *Terza prova dell'utente* (porta del borgo, colore delle mura). La strada arriva dritta alla porta del borgo
       lungo la sua normale (ultimi 30 m, `strade.js`, `STRADE.scena.portaDritta`; prima arrivava di sbieco e finiva
       contro il muro); la rampa fuori dalla porta c'è solo se il terreno scende sotto la soglia di oltre 35 cm (prima
       i suoi fianchi uscivano comunque, come due panche di pietra). Mura meno piatte: texture dei corsi di mattoni
       generata una volta e colore per vertice secondo dove guarda la faccia (una luce del cielo fissa di traverso,
       ±15 %) più chiazze di tono di qualche metro (±8 %), su mura, torri, merli e pietra di rocca e borgo; nessun
       oggetto né materiale in più. `VERSIONE_GENERATORE` `…strade-3…`. Poi (utente: «meno mattone, più pietra»,
       niente colori terra/fango, niente aspetto levigato) **pietra grigio-bruna**: texture di conci di lunghezza e
       corsi di altezza diversi, ognuno col suo tono, macchiati, con grana; chiazze di tono su due scale e una tinta
       un poco più calda o più fredda a chiazze larghe. Tavullia resta in mattone. Poi (utente) più distanza tra grigi
       chiari e scuri, soprattutto verso lo scuro (il 15 % dei conci molto scuri, chiazze ±16 % e ±8 %), e un **tono di
       fondo diverso per ogni luogo**, a caso ma stabile (`TONO_LUOGO`: chiarezza ×0,82–1,10, calore −7…+9 %), uguale
       per rocca e borgo dello stesso luogo. Poi (utente: castelli molto scuri, tipici del fantasy) ~1 luogo su 5 in
       **pietra molto scura** e più fredda (chiarezza ×0,45–0,66); su 5 semi 25 rocche scure su 158. Il caso per luogo
       ora viene da un hash intero (il vecchio `sin(…)·43758` non era uniforme: 13 «scure» su 34 al 20 %).
       Poi (utente: «niente texture regolari ripetitive», si vedeva una griglia) texture più grande (512 px = 6,4 m),
       conci con giunti storti e qualcuno alto due corsi, tono di ogni concio da un campo a macchie larghe più una
       parte sua (chiari e scuri raggruppati, non a scacchiera; conci molto scuri rari), e **scostamento della texture
       diverso per ogni faccia** (dalla normale e dalla distanza del piano, uguale per i due triangoli della faccia):
       le ripetizioni non si allineano più da un tratto di muro all'altro.
     - *Strada e rampa alla porta del borgo* (stessa prova). Le strade di passaggio pagano ×4 sulle scarpate dei
       terrapieni (+15 m, `STRADE.scena.mura`): girano al largo delle mura invece di costeggiarle (sembravano una
       seconda strada accanto alla porta); il tratto dritto verso la porta toglie anche i punti che costeggiavano le
       mura; la quota della strada negli ultimi 30 m va a quella della soglia. Dove il terreno davanti alla porta
       scende davvero (una conca) la rampa esterna ora ha il **piano in pietra** (prima mancava: il cavaliere
       camminava sospeso sul terreno) e i fianchi in pendenza (prima a gradini); il suolo della rampa non va mai
       sotto il terreno. Anche i parapetti della rampa della rocca sono in pendenza.
     - *Ombre delle mura* (utente: «troppe poche sfumature», l'arco della porta non si distingueva, una facciata in
       ombra sembrava illuminata come le altre). Nello shader della pietra (`materialeMuro`) la luce del cielo e
       quella riflessa calano fino a ×0,38 sulle facce girate dal sole (o dalla luna: la luce direzionale più forte),
       e la luce riflessa fissa è dimezzata: le facce in ombra sono davvero scure e cambiano con l'ora. La galleria
       delle porte è scura (×0,13–0,40, più a metà); una **ghiera** di pietra chiara sporge attorno all'arco sulle due
       facce; il piede delle mura e delle torri è più scuro (×0,68, in 4 m). Corretto un errore: la gradazione per lato
       sovrascriveva quella del pezzo (piede, galleria), che quindi non c'era sulle pareti verticali.
     - *Misure* (Chromium headless): seguendo la via, dal fuori della porta del borgo al cortile della rocca in
       **24 rocche su 24** (8 semi, tre classi); 32 assalti al borgo e 32 alla rocca per 3 semi: si entra solo dalla
       porta, **nessuna compenetrazione**. Rocca 10
       oggetti disegnati (4.400–7.400 triangoli), borgo 6 (7.800–8.400). 20 semi: verifica dei luoghi superata.
5. **Edifici e case.** Edifici nominati, case per lotto secondo la classe, instancing, geometrie fuse,
   collisioni a griglia, texture da codice. *Prova:* le classi si distinguono a colpo d'occhio; FPS su PC
   medio nel borgo e nella rocca, anche nel borgo più grande; chiamate e triangoli in F3 entro il budget;
   giudizio dell'utente sullo stile.
   **Stato: fatto, da provare dall'utente.** Decisioni dell'utente: file nuovo `js/3d/edifici3d.js` (kit unico per
   borgo, rocca, campagna e poi villaggi); case in pietra con parti intonacate chiare e coppi rossi; sede maggiore
   subito; tutte le tappe insieme.
   - *Kit:* tipi di casa (a schiera, bassa, casa-torre, con bottega, rurale con fienile), edifici nominati (stalla con
     recinto, taverna con insegna, fabbro con tettoia, guaritore, loggia del mercato e banchi, chiesa con campanile e
     loggia grande nella sede maggiore; nella rocca cappella con campaniletto, pozzo, sala d'armi e armeria). Zoccolo
     di pietra fino al terreno più basso (niente terrazze), pareti, tetto a due falde (colmo lungo la via), finestre,
     porte, comignoli. Texture generate una volta: coppi (canali lungo la falda, muschio) e intonaco (macchie,
     colature, pietre a vista). Il tono della pietra segue quello del luogo.
   - *Irregolarità* (richiesta dell'utente: spigoli non tutti lineari, «l'idea delle pietre irregolari»): pareti fuori
     squadra di qualche cm; **cantonali** di pietra di misure diverse, alternati sui due lati, ma solo su ~1 spigolo
     su 3 e a tratti, con buchi (utente: spigoli tutti pieni sembravano edifici restaurati di oggi); interi solo sui
     campanili.
   - *Medievale e un po' fantasy* (utente: case «troppo curate, quasi del 1900», tetti «in mattoni»): **piani alti a
     graticcio** che sporgono di 45 cm su metà delle case del borgo (travi scure, controventi nelle campate di testa;
     taverna e guaritore sempre); **tetti** ripidi e irregolari (colmo che si incurva, gronde storte, pendenze diverse)
     in paglia, scandole, lastre di pietra o coppi secondo il contesto (borgo, campagna, rocca), con **muschio** verso
     le gronde; una sola texture per i tetti a lastre irregolari, tinta per casa, e una per la paglia. **Finestre**
     piccole e poche, non allineate, con imposte di legno aperte; edera e umido al piede di alcune case; comignoli
     di misure diverse. Attorno: **pagliai**, **cataste** di legna e **botti** (campagna, porte delle case, taverna,
     fabbro).
   - *Appoggiati sul terreno* (utente: non staccati dal suolo; muschio, polvere, imperfezioni): zoccolo bruno di terra
     e polvere verso il basso, edera e umido al piede di alcune case, **sassi** irregolari mezzi interrati lungo i muri
     (a istanze, spariscono da lontano), una sottile **ombra di contatto** di terra scura attorno alla pianta, col
     bordo che sfuma a puntini (alphaTest). Una fascia di terra larga 1–1,6 m l'ho provata e scartata: da lontano
     sembrava un marciapiede.
   - *Selciato del borgo* (utente: «sanpietrini grossi irregolari misti a terra e polvere», non a mosaico): pietre di
     15–25 cm in file approssimative di traverso, bordi storti, l'8 % mancanti (resta la terra), erba nelle fughe,
     polvere e fango a chiazze; texture di 3,2 m.
   - *Chiamate*: porte e portoni, finestre e celle campanarie sono lo stesso dettaglio con misure diverse (−8 chiamate
     nella sede maggiore).
   - *Lotti* (`borgo3d.js`): lungo le strade, facciata sulla via; prima gli edifici nominati lungo la via dalla porta
     (la stalla vicino alla porta), poi la piazza del mercato a metà della via (raggio 11 m casata, 15 m maggiore) con
     loggia, chiesa e banchi, poi le case (via: botteghe e schiere; anello: anche col retro contro le mura; vicoli)
     fino a 14 / 30 / 60 per classe. **Rivisto il 29/11/2026** (richiesta dell'utente: «molte più case e una vera
     piazza»): vedi `docs/GRAFICA_3D.md`, «Borgo più pieno, piazza e mercato». Un lotto è libero se, campionato ogni ~2 m, sta nel borgo, fuori dalle strade,
     dalle torri, dalla porta, dalla rampa della rocca e dagli altri lotti (prima i campioni erano solo angoli e
     mezzerie: il recinto della stalla, lungo 32 m, finiva sulla via in curva). Nella rocca gli edifici stanno contro
     le mura (facciata sul cortile) o liberi nel cortile; il pozzo nel punto libero più vicino al centro.
   - *Campagna:* case rurali (a volte col fienile) sui siti di `caseCampagna` della sessione Vegetazione, costruite
     con la Scena (`main.js`, `creaCaseCampagna`).
   - *Prestazioni:* volumi uniti per materiale (pietra, intonaco, tetti, paglia, legno); finestre, imposte, porte,
     comignoli, travi del graticcio, cantonali e celle campanarie a istanze in zone (al più 2 × 2 per kit) che si spengono oltre 160 m (`THREE.LOD`);
     per la camera una sagoma a scatole invisibile; una scatola di collisione per edificio. Borgo con le mura:
     casata ~30 oggetti, sede maggiore ~40 (limite 40, al bordo); triangoli ~30.000 (casata) e ~82.000 (sede maggiore)
     da vicino. Rocca con i suoi edifici ~15 oggetti; campagna ~11 oggetti per blocco.
   - *Edifici nominati con la porta* (`edifici: [{ tipo, nome, porta: { u, v, fu, fv } }]` di rocca e borgo): per il
     passo 6 (Carta del cronista).
6. **Porte → Carta del cronista.** Soglie, «E: entra», overlay segnaposto, tempo fermo. *Prova:* ogni
   edificio nominato si apre e si chiude; il tempo non scorre.
   **Stato: fatto, da provare dall'utente.** Ogni edificio nominato di rocca e borgo (e il pozzo) ha la sua porta
   nel blocco (`edifici3d.js`, `edifici[].porta`: x, z e normale). Entro 2,4 m, dalla parte giusta e rivolto verso la
   porta compare «E: entra — Taverna»; E apre la **Carta del cronista segnaposto** (nome, una riga per tipo
   d'edificio, «Esci»; Esc o E per uscire): tempo fermo e cavaliere fermo finché è aperta; entrare per ora non costa
   tempo. Il tasto è **provvisorio** (la scelta dei tasti è rinviata dall'utente). Un solo gestore di E in
   `main.js` (`AZIONI_TASTO`): agisce la prima voce pronta, in ordine persona vicina → porta → cavallo (accordo con
   la sessione Cavallo, che aggiunge la sua voce in fondo; in sella la porta non vale). Prova (headless, seme 12345): 8 porte su 8
   raggiunte a piedi, invito e apertura giusti, ora ferma con la Carta aperta.
   *Ripartizione dei passi rimasti* (utente: farli in questa sessione, o in quelle già aperte se toccano i loro file):
   passi 6 e 7 qui; le persone segnaposto proposte alla sessione M1 (modelli insieme al cavaliere unito per snodo);
   passi 8 (sagome da lontano, orizzonte) e 9 (blocco che segue il cavaliere) proposti alla sessione M6.
7. **Luci notturne e persone.** Torce, finestre, forgia, gruppo di luci vicine; figure ai loro posti e
   popolani che camminano, simbolo e «E: parla». *Prova:* di notte il borgo si vede acceso da qualche
   centinaio di metri; FPS di notte nel borgo; le persone non si attraversano.
   **Stato delle luci: fatto, da provare dall'utente.** Finestre accese di notte (`edifici3d.js`): ogni finestra ha
   una soglia per istanza e si accende se la soglia è sotto la quota dell'ora (`quotaFinestre`: 50% a sera, 30% dopo
   le 21, 8% a notte fonda; le celle campanarie mai), luce calda nello shader, nessun oggetto in più. Torce (fiamma
   a istanze e alone) ai lati della porta del borgo e alle porte di taverna, stalla, cappella e sala d'armi; forgia
   del fabbro come sorgente. Luci vere: **4 PointLight fisse** (`main.js`, `LUCI_VICINE`) assegnate alle sorgenti
   più vicine al cavaliere entro 70 m, con tremolio; numero fisso, quindi nessuna ricompilazione degli shader.
   Il buio viene da `aggiornaLuci(t, buio, quota)` di rocca, borgo e campagna (col meteo il buio lo darà il cielo).
   Prova (headless, seme 12345, ore 21): finestre e torce accese, porta del borgo illuminata; cammino 34/34.
   Da misurare sulla scheda dell'utente: FPS di notte nel borgo.
   **Stato delle persone: fatto, da provare dall'utente.** File nuovi approvati dall'utente:
   `js/3d/abitanti3d.js` (posti, percorsi, collisioni, «E: parla») e `js/3d/persone3d.js` (i modelli,
   `creaPersona({ ruolo, colori, seme }) → { object, update(dt, { modo, velocita }) }`; il segnaposto a capsula
   resta dietro `?persone=capsule`). *Posti:* accanto alla porta (non davanti) di taverna
   (oste), fabbro, stalla (stalliere), guaritore, cappella e chiesa (chierico), sala d'armi (maestro d'armi), armeria
   (armaiolo), loggia (mercante); due guardie fuori dalla porta del borgo, una fuori da quella della rocca.
   *Il posto delle guardie non è fisso:* fuori dalla porta ci sono rampa, pianerottolo e parapetti, e uno scarto
   fisso le faceva finire sul terreno accanto, sprofondate nel muretto (segnalato dall'utente). Si provano quattro
   distanze dalla porta e cinque scarti laterali (da 2,8 a 1,7 m) e si tiene il primo posto libero da mura e torri
   (`spingiFuori` di tutte le rocche) che sta sul **piano della soglia** (entro 0,45 m) e senza gradini a ridosso.
   Prova su 12 semi (36 guardie): prima 1 guardia su 3 era dentro una struttura in **8 semi su 8**; ora 0 su 36,
   con almeno 1,7 m di scostamento dall'asse della porta, quindi il varco resta libero.
   *Popolani* (3 / 6 / 10 per borgo minore / casata / maggiore, dal 29/11/2026 8 / 16 / 26 più il mercato, vedi
   `docs/GRAFICA_3D.md`; popolani, popolane, bambini) camminano a tratti lungo
   le strade del borgo, un po' fuori mezzeria. Dal 5/12/2026 (richiesta dell'utente: «sbarrano le vie, non riesco mai a
   passare») nelle vie camminano sempre, senza soste; si fermano solo in piazza, ai banchi, sulle soglie. Chi ha il
   cavaliere a meno di 2,2 m, o un passante davanti, si scosta verso il muro, fino a 0,4 m dal bordo della via (`ABITANTI.scosta`).
   Fra due passanti un ingorgo dura al più 1,2 s, poi si sfiorano scostandosi. Simulazione di una via di 120 m con 36 passanti, 20 semi, cavaliere a 2,5 m/s:
   prima bloccato (oltre 200 s), ora 48 s come a via vuota, passanti sovrapposti 0,7 %, update 0,05 ms.
   *Villaggi* (7/12/2026, richiesta dell'utente: «i villaggi sono quasi vuoti»): `villaggio3d.js` dà ad `abitanti3d.js`
   le vie e il sentiero del villaggio (`percorsi`) e qualche orto dietro le case rurali (`gente`, quantità in
   `VILLAGGI.gente`).
   - Villaggio: 8 persone che camminano, con le regole delle vie del borgo, e 3 contadini con la zappa negli orti.
   - Frazione: 4 che camminano e 2 negli orti.
   - Più chi sta alla porta degli edifici nominati.
   - Sulle strade di campagna fuori dal paese restano i viandanti di `carri3d.js`.

   Contadini nei campi attorno, fra 60 e 300 m dal centro (`VILLAGGI.campi`): lontano dalle strade, in piano e
   all'asciutto. Metà lavora con la zappa, metà va avanti e indietro su un tratto di 30 m. Ce ne sono 6 attorno a un
   villaggio, 4 attorno a una frazione, 1 attorno a un ovile.
   Villaggio del seme 570549 a `52878,72122`: da 0 a 19 persone, +1 chiamata, update 0,03 ms; scelta dei posti nei campi
   0,7 ms alla costruzione.
   Chi sta fermo si volta verso il cavaliere che arriva. Di notte restano fuori solo guardie e oste. Oltre 110 m non si
   disegnano né si muovono. Il cavaliere non le attraversa (ostacolo come mura e ponti). *«E: parla»*: entro 2,6 m e
   rivolti verso la persona (~45°) compare «E: parla — L'oste» e si apre una carta con una riga segnaposto; la
   persona ha la precedenza sulla porta. Prova (headless, seme 12345): 16 persone, i 6 popolani camminano 60 s
   senza mai scendere sotto 0,84 m tra loro; «parla» con l'oste; cammino 34/34 e porte 8/8 con le persone in scena.
   *Modelli* (`js/3d/persone3d.js`, sessione «modelli 3D delle persone»): figura con arti distinti che oscillano
   camminando (anca, spalla e ginocchio), testa staccata sul collo, capigliatura appoggiata sul cranio che lascia
   scoperti fronte, tempie e guance, asimmetrica e variata dal seme (colore, lunghezza sulla nuca, volume, lato
   della scriminatura, qualche calvo); le guardie portano cappello di ferro e lancia, nella stessa geometria,
   chiusi in un punto per chi non li porta; statura e corporatura dal seme; `MeshLambertMaterial` opaco, niente volti né
   vestiti definiti (richiesta dell'utente). Costo: **tutte le persone del blocco in una sola `InstancedMesh`,
   quindi 1 chiamata di disegno** (prima una a persona), 1.070 triangoli a persona; l'articolazione sta nel vertex
   shader (attributo di parte e quota dello snodo per vertice), colori, fase del passo, capigliatura e corporatura
   sono attributi di istanza. Dettagli in `docs/GRAFICA_3D.md` e `docs/PRESTAZIONI.md`.
   Da fare dopo: campagna (contadini), il simbolo sopra chi ha qualcosa da dire.
8. **Da lontano.** Sagoma negli anelli, luci lontane. *Prova:* dal fondovalle a 2–5 km la rocca si
   riconosce di giorno e di notte; nessuna rocca «doppia» tra modello e sagoma; FPS invariati fuori dal sito.
   **Fatto (sessione M6, da provare dall'utente):** `sagomeLuoghi` in `orizzonte.js`. Per i luoghi che la Scena non
   costruisce (stessa regola di `costruisciRocche`, quindi niente rocca doppia): entro 6 km cinte di rocca e borgo
   (altezze di `MISURE_ROCCA` e `CLASSI_BORGO`), torri agli spigoli della rocca, mastio, una massa di tetti nel borgo;
   tra 6 e 18 km solo il mastio. Di notte 4/7/11 luci per borgo (minore, casata, maggiore) sopra i tetti, punti che
   ignorano la nebbia, fino a 10 km (`luciLontane(notte)`, chiamata in `main.js` con le luci delle rocche). Una mesh
   per tutte le sagome (~250 triangoli per luogo) e un `Points` per le luci: 2 chiamate. Provato in una scena di prova
   (seme 570549, rocca di partenza a 3, 6 e 9 km): di giorno mastio e mura sulla cresta, di notte le luci del borgo.
9. **Blocco che segue il cavaliere** (se l'utente lo approva in M7, punto 6). *Prova:* dal borgo di partenza
   si sale al crinale in 15–20 minuti reali senza fermarsi al bordo e senza stacchi visibili né cali di FPS al
   cambio di blocco; rocca e borgo restano al loro posto; tornando indietro si ritrova tutto.
   **Piano (sessione M6, da approvare):**
   - *Cosa costa oggi* (caricaScena, headless, seme 570549): blocco con fiumi e strade ~0,35 s, orizzonte ~0,5–0,6 s,
     vegetazione ~0,4 s (posizionamento + costruzione), rocche, case e suolo cotto il resto: **1,3–1,6 s in un colpo
     solo**. Fatto a ogni cambio di blocco (ogni ~1 km di cammino) sarebbe uno scatto di un secondo e più.
   - *Quando*: il cavaliere a meno di ~350 m dal bordo del blocco (cioè ~650 m dal centro) → si prepara il blocco
     centrato su di lui (griglia di `centroBlocco`), lo si sostituisce quando è pronto. Il bordo vero non si raggiunge
     mai (oggi a 2 m il cavaliere si ferma).
   - *Il cambio*: tutto si sposta di (vecchio centro − nuovo centro): cavaliere, cavallo, camera, persone. Le rocche
     e le case già costruite che restano vicine si **spostano** (sono già oggetti del mondo), quelle che escono si
     liberano, quelle che entrano si costruiscono. Terreno, acque, ponti, orizzonte, vegetazione si rifanno. Salvataggi
     già in coordinate del mondo: invariati.
   - *Tappe*:
     1. **Cambio con pausa breve**: tutto come oggi, ma senza schermata di caricamento e con lo spostamento dello stato;
        si misura la pausa sulla scheda dell'utente. Serve a verificare che niente si perda o si sposti male.
     2. **Preparazione a pezzi in sottofondo**: il nuovo blocco si calcola a fette tra un fotogramma e l'altro (righe
        della griglia, un tratto di fiume o di strada, un anello dell'orizzonte, una parte della vegetazione per volta,
        entro ~4 ms per fotogramma: regola di `docs/PRESTAZIONI.md`); il cambio diventa un solo fotogramma (solo
        l'invio delle geometrie alla scheda, preparato in anticipo). Obiettivo: nessuno scatto oltre ~50 ms.
     3. *Se non basta*: posizionamento della vegetazione e quote del blocco nel Worker (moduli già senza grafica).
   - *Chi tocca cosa*: l'orchestrazione è nuova e sta quasi tutta in `main.js` (caricaScena). Proposta: un modulo nuovo
     `js/3d/blocchi.js` per la preparazione a pezzi e il cambio, così `main.js` resta leggibile e i conflitti con le
     altre sessioni restano pochi (file nuovo: serve la conferma, regola 2). Le funzioni delle altre sessioni si
     usano così come sono (`creaVegetazione`, `costruisciRocche`, `creaCaseCampagna`), chiedendo solo la versione «a
     pezzi» dove servirà (Vegetazione per il posizionamento).
   - *Prova*: dal borgo di partenza al crinale senza fermarsi; F3 con i ms del cambio; percorso di prova con un tratto
     che attraversa due bordi di blocco.
   - **Tappa 1 fatta** (approvata dall'utente con il file `js/3d/blocchi.js`): `vicinoAlBordo` e `trasla` in
     `blocchi.js`, `cambiaBlocco` in `main.js` (ricarica la Scena centrata sul cavaliere, sposta cavaliere, cavallo,
     camera e il punto della fatica; F3: numero e ms dei cambi; `kd.cambiaBlocco(x, z)` per il percorso di prova).
     Prova in headless (seme 570549): dopo il cambio il cavaliere è nello stesso punto del mondo e alla stessa quota
     (1224,29 m), nessun errore; **pausa 2,8 s** (headless). Attiva solo con `?blocchi` nell'indirizzo finché c'è la
     pausa: senza, il cavaliere si ferma al bordo come prima.
   - **Tappa 2, prima parte fatta**: `caricaScena` del mondo è diviso in `preparaMondo` (generatore: `generaScenaAPezzi`,
     `createTerrainAPezzi`, `creaOrizzonteAPezzi` con le acque lontane a pezzi, e un `yield` tra un lavoro e l'altro) e
     `applicaMondo`; il caricamento normale li usa di seguito e fa quello che faceva. Con `?blocchi`, vicino al bordo la
     preparazione avanza ~4 ms per fotogramma (`avanzaBlocco` in `main.js`, perché tocca le sue variabili); pronta, lo
     scambio dura ~10 ms (headless) e il blocco vecchio si libera un oggetto per fotogramma. Il cavaliere resta nello stesso
     punto del mondo. `kd.cambiBlocco.ultimo.lunghi` elenca i pezzi oltre 8 ms. In headless (CPU più lenta di un PC
     medio) restano lunghi, tutti atomici: posizionamento della vegetazione ~850 ms, `creaVegetazione` ~250, bosco
     lontano ~120, rocche e borghi ~90; le parti della scena, del terreno e dell'orizzonte stanno sotto ~26 ms. Mancano
     le versioni a pezzi di Vegetazione e M7 (chieste) e il caricamento sulla scheda e la compilazione degli shader
     prima dello scambio (note di M1); intanto resta con `?blocchi`. Poi aggiunti: shader compilati in parallelo
     (`compileAsync`, la preparazione aspetta senza fermare i fotogrammi) e texture caricate sulla scheda prima dello
     scambio; F3 mostra anche il disegno del fotogramma dopo lo scambio (le geometrie salgono lì).
   - **Tappa 2 fatta** (da provare nel browser): nel generatore entrano le versioni a pezzi di Vegetazione
     (`posizionaVegetazioneAPezzi`, `creaVegetazioneAPezzi`, `aggiungiLontanoAPezzi`, `preparaOmbre`) e di M7
     (`createRoccaAPezzi`, `createBorgoAPezzi`: `costruisciRocche` è un generatore), con ~2 ms per pezzo dentro i
     4 ms per fotogramma; `libera()` salta i modelli condivisi della vegetazione (`userData.condivisa`). Headless
     (seme 570549): pezzo più lungo 22–24 ms (la cottura del suolo, un render 2048² che sulla scheda vera costa
     pochi ms), gli altri ≤ 16 ms, scambio 10–12 ms; il cavaliere resta nello stesso punto del mondo. **Il blocco
     segue il cavaliere senza parametri**; `?blocchi=no` lo spegne (cavaliere fermo al bordo, per confronti).
     Ancora da fare se serve: cottura del suolo divisa (se sulla scheda dell'utente lo scatto si vede).
   - *Note della sessione M1 (prestazioni)*, da rispettare alla tappa 2: nel fotogramma del cambio non devono cadere
     la cottura del suolo (`cuociSuolo`, render 2048²), il caricamento sulla scheda di terreno, istanze della vegetazione
     e texture (ombre, piede, cotto) né compilazioni di shader: tutto nella preparazione, uno per fotogramma
     (`renderer.initTexture`, `renderer.compileAsync` o un render del gruppo nuovo in un bersaglio 1×1). Il blocco vecchio
     si libera a pezzi nei fotogrammi dopo (`dispose`), non nel cambio. Al più due blocchi e due orizzonti in memoria,
     mai un terzo in anticipo. Orizzonte: spostando il centro di ~1 km le fasce degli anelli cambiano posto; se i
     rilievi vicini «saltano» si rifà solo l'anello 1 e si spostano gli altri. La tappa 1 (pausa ~1,5 s) solo come prova,
     non a lungo in `main`. Un comando per forzare un cambio di blocco da codice (in `kd`) per il percorso di prova.
10. **Corte del signore** (richiesta dell'utente, nov. 2026: «uno degli aspetti più belli e importanti dovrebbe essere
    l'interazione con i soggetti delle casate padroni dei castelli»; manca la dimora dei signori, la rocca è piccola).
    **Piano approvato dall'utente** («intanto rocche più grandi, ben articolate almeno graficamente, così facciamo spazio
    all'eventuale interazione vera e propria con i signori»; «in M7 solo i luoghi»; «agli interni ci penseremo dopo»).
    - *Due corti nella rocca*: **corte d'armi** (quella di oggi: mastio, sala d'armi, armeria, guardie, porta della
      rocca) e **corte del signore**, oltre un muro interno basso (~5 m) con una porta ad arco, verso il retro, nel lato
      più alto e riparato. Mastio sul confine tra le due (ultimo rifugio, come nei castelli dell'epoca).
    - *Nella corte del signore*: **palazzo** (dimora: 2 piani nella rocca minore, 3 in casata e maggiore; piano nobile
      con finestre ampie bifore, scala esterna in pietra o loggia al primo piano, stemma della casata sopra la porta,
      camino grande); **giardino murato** (*hortus conclusus*: aiuole rialzate in quadri, vialetti di ghiaia, pergolato,
      vasca o fontana al centro, 2–4 alberi da frutto); **pertinenze**: cucina con forno (comignolo grande, legna),
      cantina e dispensa (porta bassa), colombaia (torretta), scuderia del signore, orto; **cappella** e **pozzo** qui
      invece che nella corte d'armi. Nella sede maggiore anche un loggiato sul giardino.
    - *Misure* (cinta della rocca; piani in `js/mondo/luoghi.js`, `CLASSI.*.rocca` +8–14 m per lato): minore 34×30 →
      ~48×40 m, casata 46×40 → ~62×52, maggiore 58×50 → ~78×66. Il borgo non cambia. Cambiano le Carte generate:
      `VERSIONE_GENERATORE`; verifica dei siti (`verifica.js`) su 30 semi; le sagome da lontano (sessione M6) leggono
      già `MISURE_ROCCA` e i piani.
    - *Fuori da M7* (decisioni dell'utente): **persone della casata e interazione** (signore, signora, castellano…,
      «chiedi udienza», il contenuto con la milestone «fazioni e nomi»): i luoghi del passo 10 lasciano loro lo spazio
      (sala grande, giardino, davanti al palazzo); **interni 3D** rinviati. Il palazzo ha la sua porta come gli altri
      edifici nominati (Carta del cronista segnaposto).
    - *Prestazioni*: palazzo e pertinenze nel kit di edifici (volumi uniti per materiale, nessun materiale nuovo salvo il
      verde del giardino); giardino a istanze (aiuole, siepi, alberi). Budget della rocca invariato: ≤ 20 chiamate di
      disegno con le pertinenze, da misurare sul percorso di prova.
    - *Passi*: (a) piani più grandi e muro interno con la porta, verifica dei siti; (b) palazzo; (c) giardino e
      pertinenze. Una PR per passo.
    - **Stato del passo (a): fatto, da provare dall'utente.** Raggi della rocca nel generatore (`luoghi.js`, `classi`):
      minore 18–27 m, casata 23–34, maggiore 28–41 (prima 13–21, 17–27, 21–33); `VERSIONE_GENERATORE` `+corte-1`.
      Muro interno (`rocca3d.js`, `CORTI`): di traverso al 46% della profondità dal retro, 5,5 m con cornice e merli
      verso le due corti, porta ad arco in linea con la porta della rocca (passaggio dritto tra le corti); mastio a metà
      del tratto più lungo del muro. Corte d'armi: sala d'armi e armeria (anche addossate al muro interno); corte del
      signore: cappella (o nella corte d'armi se non c'è posto) e pozzo. Corridoi larghi 5 m lasciati liberi
      dall'ingresso alla porta interna e oltre. `rocca.corti = { uC, v0, v1, vm, vg }`. Corretti anche, nel borgo, il
      passaggio sotto la torre-porta (pavimento in pendenza dalla soglia al terreno interno: c'era un gradino) e il
      lotto degli edifici con tettoia o recinto. Prove: siti validi su 30 semi; cammino porta del borgo → corte d'armi →
      porta interna → corte del signore 35/35 (seme 12345) e 34/34 (570549), con percorso cercato su griglia; porte 9/9.
      [Certo] La sala d'armi (16×9 m) non trova posto in ~5 rocche su 18 di casata e maggiori (corte d'armi stretta).
    - **Porta del borgo sul lato dell'arrivo dolce** (richiesta dell'utente via sessione M6, seme 395728: a R1 la porta
      dava su un versante a 30° e non si saliva). `luoghi.js` (`LUOGHI.portaArrivo`): per ogni lato candidato il profilo
      del terreno lungo la normale da 10 a 250 m (tratto più ripido su 40 m e pendenza media); oltre ~13% e 10% il lato
      costa di più, e lo stesso costo entra nella scelta dell'orientamento del borgo (prima contava solo il lavoro di
      terra: a R1 vinceva l'orientamento con la porta sul versante ripido). `VERSIONE_GENERATORE` `+porta-1`. A R1 la
      porta passa sul lato ovest-nord-ovest: tratto più ripido 5% invece del 44%. Anche: la via del borgo resta dritta
      per ~8 m dopo la porta (prima curvava già nel passaggio) e la porta del muro interno si sposta verso il centro
      se accanto al capo del muro l'altra corte è troppo stretta. Prove: siti validi 30/30; cammino fino alla corte del
      signore 35/35, 34/34, 31/31 (semi 12345, 570549, 395728).
    - **Rampa d'accesso lungo le mura** (decisione dell'utente via sessione M6: rocche su colli ripidi da ogni lato, soglia
      8–12 m sopra il terreno a 24 m). `luoghi.js`: se la discesa dritta dalla soglia supera il 28% (`RAMPA_PORTA.muro`),
      pianerottolo davanti alla porta e rampa al 18% che segue il giro delle mura a ~4 m (voltando agli spigoli della
      cinta) fino a dove incontra il terreno finale; diventano piani del luogo (tipo 'rampa': 'pianerottolo', 'tratto',
      'angolo'), così il terrapieno li segue (`scena.js`, `spianaPiani`: dentro una rampa il terreno è la rampa).
      `porta.rampaMuro` (tratti, percorso, scarto) e `porta.arrivo = { x, z, quota, nx, nz }` per le strade (sessione M6);
      `RAMPA_PORTA` esportata da `luoghi.js` (anche per `strade.js`). `borgo3d.js`: lastricato, parapetti sul lato
      esterno, suolo alla quota della rampa raccordato al terreno negli ultimi 3 m; niente rampa dritta dove c'è questa.
      Prima prova (scartata): due tratti con tornante, ma il secondo, 7 m sotto il primo, finiva sepolto nella sua
      scarpata. Rampe da 8 a 36 m su 11–16 borghi per seme, scarto all'arrivo ≤ 0,6 m. `VERSIONE_GENERATORE` `+rampa-4`.
      Prove: siti validi 30/30; cammino dall'arrivo della rampa al cortile della corte del signore 31/31, 35/35, 34/34.
    - **Muro interno tolto** (richiesta dell'utente: «puoi togliere quelle mura a metà zona della rocca con una ulteriore
      porta»): `CORTI.muro = false`. Le due corti restano come disposizione (armi davanti, signore dietro, confine
      elastico di 6 m); il mastio si appoggia alla cinta sulla linea tra le due, come torrione d'angolo.
    - **Stato del passo (b), palazzo: fatto, da provare dall'utente.** `edifici3d.js`, `palazzo()`: corpo in pietra, piano
      terra con finestrelle e portone, piano nobile con bifore e davanzali, ultimo piano con finestre medie, marcapiani,
      stemma della casata sopra il portone, scala esterna con pianerottolo e porta al piano nobile se largo ≥ 18 m; porta
      con la Carta del cronista («Palazzo del signore»). Misure (richiesta dell'utente: «ben più maestoso delle case del
      borgo», «ce ne deve sempre essere una»): minore 20×11 m a 3 piani, casata 26×13 a 3, maggiore 32×14 a 4; dove non
      ci sta si restringe a passi (−2 m di largo, −1 di fondo, un piano in meno sotto i 16 m) fino a 10×8: c'è in tutte
      le rocche (seme 12345: casata per lo più 26×13, maggiore 20–32, minore 16–20). Si piazza per primo, in tutta la
      cinta dal fondo verso l'ingresso, prima rivolto verso il centro poi in 16 direzioni, lasciando libero il passaggio.
      Prove: cammino 35/35 e 31/31; porte 10/10 (palazzo compreso). *Prova:* cammino porta del borgo →
      corte d'armi → corte del signore su tutte le rocche di due semi; porte e udienza raggiungibili; FPS sul percorso
      di prova.
    - **Stato del passo (c), giardino e pertinenze: fatto, da provare dall'utente.** Nel kit (`edifici3d.js`):
      `giardino()` (muro di cinta di 1,35 m con cornice e un varco di 2,6 m verso il palazzo, aiuole rialzate in quadri
      divise da vialetti di 1,6 m, vasca tonda di pietra con l'acqua al centro nei giardini ≥ 11 m, pergolato con la
      vite su un lato lungo, fino a 4 alberi da frutto negli angoli), `orto()` (filari e steccato di pali), `torretta()`
      (colombaia: fusto di pietra, cornice, tetto a piramide, tre file di fori per lato) e le pertinenze `cucina`
      (comignolo grande e legna), `cantina` (porta bassa e botti), `scuderia`. Misure del giardino: minore 15×11 m,
      casata 19×14, maggiore 23×17, ridotte a passi fino a 7×6. Un solo materiale nuovo (`verde`, aiuole, vite e
      chiome), dettagli della rocca in una zona sola (`zone: 1`): ≤ 18 chiamate di disegno, sotto il budget di 20.
      Nella rocca (`rocca3d.js`): il palazzo non dipende più da `corti` (senza il muro interno il riferimento è il
      centro della cinta in linea con la porta) e, senza muro, restano liberi solo il passaggio dall'ingresso al
      cortile, non più il varco e il corridoio della porta interna; ordine di posa: palazzo, cappella, sala d'armi,
      giardino, cucina, cantina, colombaia, scuderia, armeria, orto; le pertinenze si cercano ad anelli attorno al
      palazzo e, se lì non c'è posto, lungo le mura. `rocca.giardino = { x, z, largo, fondo, varco }` per le persone
      della casata (fuori da M7). Perché nel giardino si entri: il pergolato sta sempre sul lato opposto al varco, le
      aiuole lasciano libero il vialetto dal varco alla vasca, il giardino parte a 4 m dal palazzo e davanti al varco
      servono ~6 m di cortile libero, riservati come lotti, così nessuna pertinenza messa dopo lo chiude e il varco non
      finisce in fondo a un vicolo cieco. Senza queste regole il cavaliere non entrava in 14 rocche su 31 e in 1 su 35.
      [Certo] Nel seme 12345 (31 rocche): palazzo, cappella, colombaia e pozzo in tutte; cantina 30, cucina 29,
      giardino 17, armeria 15, scuderia 12, sala d'armi 11, orto 1 (il cortile è pieno). Senza il controllo dello spazio
      davanti al varco i giardini sarebbero 21 su 31, ma uno su 35 resterebbe chiuso: scelta la raggiungibilità.
      Cammino porta del borgo → cortile → dentro il giardino, su griglia di 0,5 m: 31/31 (12345) e 35/35 (570549).
      Da 16 a 18 chiamate di disegno, ≤ 17.510 triangoli. La Carta non cambia.
11. **Porte delle case in pendio** (difetto segnalato dall'utente, nov. 2026: «la porta è più in alto del terreno anche
    di un paio di metri»). Il pavimento stava sul punto più alto della pianta (`corpo`, `mx + 0,15`), quindi sul lato a
    valle la soglia restava sospesa sopra lo zoccolo. Ora il pavimento segue il terreno **davanti alla facciata** e la
    casa si interra a monte, con un limite che cresce coi piani (0,5 m a un piano, fino a 2,2 m), e quel che resta del
    dislivello lo prende la soglia, che scende comunque fino al terreno. `misure.porteAlte` conta le porte oltre 40 cm
    dal terreno (la porta del fienile è marcata `alta` e non conta). [Certo] In un borgo del seme 12345: con la regola
    vecchia 23 porte sospese, fino a 1,80 m; con quella nuova nessuna.
12. **Insegne e carattere degli edifici del borgo** (richiesta dell'utente, nov. 2026: «devo passare in rassegna
    continuamente tutte le case del borgo per capire quelle utili al gioco»). Linguaggio comune a ogni edificio
    nominato, che le case anonime non hanno: **cornice di pietra** attorno alla porta, in tinta più chiara del muro, con
    architrave e **gradino** sulla soglia. Dove c'è un mestiere, **insegna a bandiera** (`SEGNI` in `edifici3d.js`):
    piastra a muro, braccio di ferro con puntone, due catenelle, tavola dipinta 115×88 cm con cornice di legno e
    **simbolo in rilievo sulle due facce**. Regole imparate guardando le immagini dalla via, a 9 m e all'altezza degli
    occhi: tavola di colore lontano da quello del muro (una tavola grigia su pietra grigia non si vede), simbolo chiaro
    sulle tavole scure e scuro su quelle chiare, insegna appesa sotto la gronda (negli edifici a un piano il tetto la
    nascondeva) e dal lato libero da tettoie e recinti. Tinte: taverna boccale chiaro su rosso, stalla ferro di cavallo
    scuro su ocra, fabbro martello chiaro su quasi nero, guaritore mortaio scuro su verde, armeria spada scura su
    tavola chiara. Carattere proprio: pensilina di frasche, panca e tavolo alla taverna; porta del fienile con trave,
    fune e carrucola, abbeveratoio e pagliaio alla stalla; incudine su ceppo e mucchio di carbone dal fabbro; mazzi di
    erbe appesi dal guaritore; croce di ferro sul timpano di chiesa e cappella. Tutto con i materiali già in uso: i
    pezzi entrano negli stessi oggetti uniti, **nessuna chiamata di disegno in più**.
13. **Città più grandi di ogni rocca** (richiesta dell'utente, nov. 2026: «ho visto città molto più piccole di rocche
    con borghi grandi»). Fino a oggi «città» era solo `luogo.tipo`, messo da `siti.js` (M8) dopo che `luoghi.js` aveva
    già fissato le misure: una città poteva essere una rocca minore. Ora in `luoghi.js` c'è la classe **`citta`** (rocca
    96×86 m, raggio 32–45, borgo 180×270 contro 130×200 della sede maggiore) e `ripianificaLuogo(carta, luogo, classe)`,
    che rifà i piani di un luogo con un'altra classe; `siti.js` la chiama su chi diventa città e, se il terreno non
    regge il borgo più grande, **salta il candidato** e prova il successivo, così non escono città piccole
    (`classiRocche` restituisce `cittaScartate`). La classe vecchia resta in `luogo.classeOrigine`, che servirà al
    racconto delle casate. Nel 3D la classe `citta` ha mura più alte, 4 vicoli, fino a 110 case, piazza da 19 m con
    loggia grande e chiesa, palazzo maggiore, giardino più grande, 14 popolani, 16 luci da lontano e il segno più
    grande sulla Carta e sulla minimappa (senza queste voci la minimappa andava in errore a ogni fotogramma).
    [Certo] Su 10 semi: città 2–4 per mondo, raggio dei piani 287–314 m contro 231–247 m di tutte le altre rocche,
    `cittaScartate` 0, `verificaLuoghi` 10 su 10; il ricalcolo costa 35–54 ms l'uno, 0,36 s su tutta la generazione.
    `VERSIONE_GENERATORE` `+citta-1+citta-2` (il primo è della PR di M8, il secondo questo): le Carte cambiano e i
    mondi salvati si rigenerano. Restano a M8 il filtro di classe dei candidati e il tetto di quota a 1000 m.

### Accettazione

In una regione generata ci sono 2–3 rocche con borgo, di classi diverse e riconoscibili; il garzone parte
fuori dalla porta del borgo di un castello di valle e da lì capisce dove si trova; rocche e borghi stanno su
siti credibili (valle, fiume, valico o altura; mai in acqua, su una parete o nella fascia di un fiume), su
terrazze senza giunture con il terreno, le Scene vicine e l'orizzonte; si gira attorno e dentro le due cinte
senza attraversare muri né incastrarsi; ogni edificio nominato apre la sua Carta del cronista segnaposto; di
notte le luci si vedono da lontano; 60 FPS su PC medio nel borgo, di giorno e di notte; Tavullia invariata;
siti validi su 30 semi su 30 (verifica automatica). Con il passo 9: dal borgo si sale al crinale di persona.

### Rischi e incertezze

- [Certo] Il terrapieno cambia la quota del mondo: le Carte in cache si rigenerano (`VERSIONE_GENERATORE`) e
  una posizione salvata può cadere dentro un muro → se il punto salvato è dentro un solido, si riparte fuori
  dalla porta del borgo.
- [Probabile] Il castello di valle è il sito più difficile da costruire: il versante è più ripido di un
  colle (pendenza del borgo fino a 15°, 25 m di dislivello sotto il borgo) e il fiume può essere a 350 m. Il
  passo 2 dirà quanti siti di valle reggono la fascia del fiume e i 6 m sopra l'acqua; [Ipotesi] alcuni
  andranno sostituiti da un altro sito di valle.
- [Probabile] Il costo maggiore resta il borgo (passi 4–5): terrazze, muri di contenimento e lotti su un
  pendio irregolare. Ripiego: borgo su un solo piano, con il terrapieno che fa più lavoro di terra.
- [Probabile] Le prestazioni dipendono da chiamate di disegno, luci e raycast della camera più che dai
  triangoli; in headless il rendering è software e non fa testo: la misura vera è dell'utente su Pages.
- [Probabile] Il passo 9 è il più rischioso per gli FPS: oggi orizzonte e acque si ricostruiscono in
  250–400 ms, e farlo durante il cammino darebbe uno scatto; va spostato nel Worker o spezzato.
- [Ipotesi] Una scarpata larga fino a ~100 m attorno al sito può sembrare artificiale; rimedio: più muri
  di contenimento, meno terra.
- [Probabile] La sede maggiore è il caso più a rischio per i 60 FPS: è condizionata al passo 5.
- [Certo] Con le sole primitive le persone restano fantocci (limite già noto per il cavaliere).

### Decisioni prese con l'utente (novembre 2026)

1. **File nuovi approvati:** `js/mondo/luoghi.js` (siti e terrapieno, senza grafica), `js/3d/borgo3d.js`
   (borgo ed edifici), addon `BufferGeometryUtils.js` di r187 in `lib/three/addons/`; poi `js/3d/rocca3d.js`
   (rocche irregolari del mondo generato; `castle3d.js` resta per Tavullia).
2. **2–3 siti diversi** in M7, non uno solo; poi (richiesta dell'utente) **tante rocche quante ne dice il GDD**
   (30–40 luoghi maggiori), per provare tempi di generazione e varietà.
3. **Partenza fuori dalla porta del borgo**: il garzone deve rendersi conto da fuori di dove si trova.
4. **Carta del cronista segnaposto**: le azioni vere arrivano con la Veglia.
5. **Grandezza variabile secondo l'importanza** del luogo: tre classi (da confermare guardando il risultato).
6. **Persone ferme ai loro posti più alcune che camminano.**
7. **Tavullia invariata**, con il castello di M4.
8. **Valichi e forcelle distinti**; valichi tra 1000 e ~2500 m, quasi sempre con sentinella (GDD §2).
9. **Castello di valle come partenza**, a ≤ 5 km da un crinale 800 m più alto (regione di 120×90 km).

10. **Passo 9 in M7** (blocco che segue il cavaliere): approvato.
11. **Vegetazione e oggetti sparsi in parallelo a M7** (deroga alla regola 4 decisa dall'utente): altra sessione,
    sezione a sé in questo documento; esclude i terrapieni dei luoghi (`carta.luoghi[].piani`).
12. **Forme irregolari e porte sul lato col minor dislivello**, terrazzi sotto la rocca non sempre uguali (seconda
    prova del passo 4); sforzo unico con il borgo in pendio, in una sola PR.

### Da decidere

- **Torri di sentinella dei valichi**: in M7 o con la milestone dei luoghi (oggi fuori da M7)?

## M8 — Luoghi del mondo

> **Stato: piano approvato dall'utente (21 novembre 2026)** con le decisioni seguenti:
> 1. file nuovi approvati: `js/mondo/siti.js`, `js/3d/villaggio3d.js`, `js/3d/rovine3d.js`;
> 2. monasteri (4–6) e città (2–4) **ricavati da una parte delle rocche** attuali: i luoghi maggiori restano 30–40;
>    il percorso di prova va ricontrollato (la rocca del borgo di prova non deve cambiare tipo);
> 3. quantità della tabella, con un tetto rigido di **+1,5 s** sul tempo di generazione: se si sfora si riducono prima
>    i villaggi (verso 60) e le strade vanno solo ai villaggi;
> 4. ordine: M8 passo 1 subito; poi M7 passo 9 (blocco che segue il cavaliere); poi M8 passi 2 e seguenti. I passi
>    6–8 di M7 procedono in parallelo.

Decisione dell'utente (novembre 2026): M8 comincia **prima di chiudere M7** (deroga alla regola 4; M7 resta ai passi
6–9: porte e Carta del cronista, luci e persone, da lontano, blocco che segue il cavaliere). Oggi nel mondo ci sono
solo le rocche con borgo (27–36), le case di campagna, ponti e guadi: tra un castello e l'altro (~17 km) il mondo è
vuoto. Fazioni e nomi restano fuori da M8 (milestone a sé, «fazioni e nomi»).

### Quanti luoghi

[Certo] Il GDD (§2, *Dimensioni e densità*) conta tre gerarchie **separate**: luoghi maggiori 30–40 (castelli, città,
monasteri), villaggi 60–100, luoghi speciali 60–100. Quindi villaggi e luoghi speciali **si aggiungono** ai 30–40,
non ne fanno parte. Con ~10.000 km² di terra per mondo (tre semi: 9.800–10.000 km²): oggi un luogo ogni ~300 km²
(uno ogni ~17 km); con M8 ~170–220 luoghi, uno ogni ~50 km² (**uno ogni ~7 km**: da qualunque punto un luogo entro
3–4 km, ~40–60 minuti di cammino di gioco). [Probabile] È la densità giusta per non avere vuoti senza riempire il mondo
di luoghi generici.

| Tipo | Per mondo | Dove | A cosa serve (GDD, EARLY_GAME, EVENTS) |
|---|---|---|---|
| **Castelli** con borgo | ~28 (dai 30–40) | come oggi | corte, fazioni, mercato, Veglia |
| **Monasteri / abbazie** | 4–6 (dai 30–40) | collina, bosco, monte, isolati | Volontà, guarigione, lore; cripta → dungeon |
| **Città** | 2–4 (dai 30–40) | pianura, fiumi, costa (porto) | commercio, notizie, contratti (ultimo passo) |
| **Villaggi** | 250–300 (frazioni di 6–10 case, villaggi di 12–20 con pieve e locanda) | vicino all'acqua, pendii dolci, sulle strade | locanda (Forza), voci, missioni locali; la Veglia («il villaggio vicino») |
| **Rovine** (castello diroccato, torre crollata, chiesa sventrata, villaggio abbandonato) | 15–20 | ovunque, anche in alto | esplorazione, dungeon, covi |
| **Abbandonati** (torre isolata, maniero decaduto, casale) | 10–15 | margini, colline | candidati **covo** (GDD §3) |
| **Grotte** | 10–15 | monti, rocce, valli strette | dungeon, tane, covo |
| **Eremi** | 6–10 | monte, bosco | Volontà, apprendisti, lore |
| **Luoghi del fantastico** (cerchio di pietre, tumulo, albero sacro, rovine di un'altra epoca) | 8–12 | alture, brughiere, boschi | «creature, maledizioni, luoghi leggendari» (GDD §2 *Scoperta*): il tocco fantasy |
| **Accampamenti** (briganti, mercanti, soldati) | 8–12 | boschi lontani dalle rocche; lungo le strade | incontri, combattimenti, notizie |
| **Valichi**: torre di sentinella, ospizio | come i valichi (dato già pronto: sentinella all'85 %) | valichi | presidio, pedaggio, neve (GDD §2) |
| **Ovili e pastori** | 1–2 entro 2–4 km da ogni castello, poi sparsi | pascoli | la Veglia («scacciare i lupi dall'ovile») |

### Passi (ciascuno provato nel browser, una PR per passo)

1. **Siti sulla Carta.** Tutti i tipi scelti nel Worker con le regole della tabella e distanze minime per tipo; i
   villaggi diventano nodi delle strade (carrarecce); segni sulla Carta e «Vai a»; verifica automatica (30 semi).
   *Prova:* distribuzione credibile, nessun vuoto più largo di ~10 km, tempo di generazione ≤ +1,5 s.
2. **Villaggi e ovili 3D** (kit di `edifici3d.js`): case rurali attorno a uno slargo o lungo la strada, pieve,
   locanda, fabbro, pozzo, forno, mulino sul fiume, orti e palizzata a volte; ovile con recinto. Spianata leggera
   (terrapieno come i borghi, senza mura).
3. **Monasteri ed eremi:** chiesa, chiostro, foresteria, infermeria, biblioteca, muro basso, orti; eremo con cappella.
4. **Rovine e luoghi abbandonati:** mura e torri spezzate (dalla rocca, tagliate e senza tetti), macerie, edera;
   torre, maniero e casale abbandonati come candidati covo.
5. **Grotte e luoghi del fantastico:** imbocco nella roccia, cerchio di pietre, tumulo, albero sacro, rovine antiche.
6. **Accampamenti:** tende, fuoco, carri, palizzata leggera.
7. **Valichi:** torri di sentinella e ospizi.
8. **Città** (2–4, dai 30–40) e porti: borgo grande con cattedrale e piazza.

Le porte degli edifici nominati (locanda, pieve, chiostro…) avranno il punto «porta» come nel borgo, per il passo 6
di M7 (Carta del cronista).

### Passo 1 — siti sulla Carta (fatto, provato dall'utente e unito: PR #167)

Codice: `js/mondo/siti.js` (nuovo), agganci in `lavoratore.js` e `generatore.js`, villaggi nella rete in `strade.js`,
segni e «Vai a…» in `cartaVista.js`; `VERSIONE_GENERATORE` + `siti-1`.
- **Ordine nel Worker:** rocche (`aggiungiLuoghi`) → `aggiungiSiti` (monasteri e città dalle rocche, ovili vicino ai
  castelli, villaggi, sentinelle e ospizi dei valichi, rovine, grotte, eremi, luoghi del fantastico, abbandonati,
  ovili sparsi, riempimento dei vuoti) → strade → `completaSiti` (accampamenti: briganti nei boschi lontani dalle
  strade, mercanti e soldati sulle strade). Tutto in `carta.siti` = `[{ id, tipo, x, z (m), quota, pendenza,
  variante?, dimensione? }]`; monasteri e città restano in `carta.luoghi` con `tipo: 'monastero' | 'citta'` (mai
  la partenza: il percorso di prova resta sul borgo della rocca 1).
- **Scelta:** punteggio per cella secondo il tipo (tabella sopra) + un poco di caso + **copertura** (più punti alle
  celle lontane dai luoghi già scelti), distanze minime dal proprio tipo, da tutti i siti e dalle rocche; il punto
  si affina nella cella sul rilievo delle Scene (il più piano per villaggi, eremi, ovili; il più alto per rovine e
  luoghi del fantastico; il più ripido non parete per le grotte). Dove resta un vuoto, i luoghi speciali salgono
  fino al massimo della loro quantità.
- **Strade:** i villaggi prendono il posto degli «abitati provvisori» (fino a 20 come nodi della rete, i grandi per
  primi); gli altri si collegano con una carrareccia dal villaggio alla strada più vicina (Dijkstra fermato alla
  prima cella di strada; un ponte nuovo costa molto di più, così si resta dalla propria parte del fiume). Tutti i
  villaggi sono sulla rete. Seme 570549: carrarecce da 182 a 715 km, ponti da 10 a 13, rami da 68 a 204.
- **Misure** [Certo, Node, 30 semi]: 170–200 siti per mondo (villaggi 62–78, monasteri 4–6, città 2–4, rovine e
  speciali ~85, ovili ~30–40); siti ~30–130 ms, strade +0,3–0,5 s; in tutto la generazione cresce di ~0,4 s (tetto
  +1,5 s). **Vuoti:** il vuoto più largo è di 13–16 km (mediana 14), con ≤ 1 % delle celle di terra percorribile a più
  di 6 km da un luogo. L'obiettivo «nessun vuoto oltre ~10 km» **non si raggiunge** con queste quantità (un luogo ogni
  ~6,5 km in media lascia sempre qualche buco): la verifica chiede vuoto ≤ 18 km e ≤ 1 % delle celle oltre 6 km;
  29 semi su 30 la superano (55446: 1,1 %).
- **Da provare** (vista della Carta, tasto M): distribuzione credibile dei segni; «Vai a…» porta a ogni tipo (le
  Scene dei siti sono ancora vuote: il 3D arriva dal passo 2; monasteri e città mostrano ancora rocca e borgo fino
  ai passi 3 e 8); tempo di generazione nel browser.

### Passo 2 — villaggi e ovili 3D (fatto, provato dall'utente e unito: PR #199)

Codice: `js/3d/villaggio3d.js` (nuovo), agganci in `main.js` (`costruisciVillaggi` accanto a `costruisciRocche`, nel
blocco che segue il cavaliere; porte per «Entra», luci, F3), `raggioSito` in `js/mondo/siti.js` (raggio d'ingombro:
frazione 55 m, villaggio 85 m, ovile 22 m; nessun cambio alle Carte, `VERSIONE_GENERATORE` invariata).
- **Impianto** (richieste dell'utente: niente strada che muore in una piazza, sviluppo realistico):
  - **via principale** che attraversa il villaggio: dritta nel tratto d'ingresso, dove coincide con la strada della
    rete (passo 1, che arriva al centro del sito), poi serpeggia, esce dall'altra parte e continua per 35 m come
    carrareccia nei campi;
  - **vicoli** di traverso (0–1 nelle frazioni, 1–2 nei villaggi) e una **piazzetta** sulla via, con il pozzo;
  - **case** lungo via e vicoli con la porta sulla strada, poi in seconda fila rivolte alla via più vicina. Frazione 6–10
    case (rurali e basse), villaggio 12–20 con pieve sulla piazzetta (la chiesa del kit, 9 × 16 m), locanda sulla via e
    fabbro verso l'ingresso. Mai sulle strade, nell'acqua o dove il terreno sotto la casa sale più di 2,6 m.
- **Suolo:** terra battuta continua tra le case, attorno a ognuna (aia dietro le rurali) e per 3–7 m oltre il nucleo,
  con il bordo frastagliato (griglia di 2,60 m allineata al terreno, alpha per vertice e alphaTest); via e vicoli di
  terra più scura con i solchi delle ruote; piazzetta selciata nei villaggi grandi. Al più 3 chiamate.
- **La strada della rete finisce al limite del paese** (regola decisa con l'utente, 28/11: strada, piazza e terra
  battuta sovrapposte erano texture sconnesse): dentro c'è solo il suolo del paese, la strada riprende all'uscita.
  Villaggi, ovili, mulini ed eremi danno `coperto(x, z)` (copertura 0–1 di terra, vie e piazza); `ritagliaStradeNeiPaesi`
  (acqua.js) toglie i triangoli del nastro dove vale 1 e nel raccordo scende sul terreno e si sfrangia nello shader
  (`aPaese`), prima di `suoloStrade`: i piedi seguono ciò che si vede. Solo alla costruzione del blocco. I borghi non
  servono: la strada si ferma alla rampa fuori dalla porta (nessun vertice del nastro dentro le mura).
- **Ovile:** stalla con recinto e pagliaio, terra calpestata attorno.
- **Niente terrapieno** (deviazione dal piano): case sul terreno com'è con lo zoccolo del kit; i siti sono già i punti
  più piani della cella. Un piano rotondo di 0,7 × raggio tiene fuori la vegetazione.
- **Misure** [Certo, Chromium headless, seme 570549]: alla consegna un villaggio faceva 33–36 chiamate, sopra il budget
  del piano (≤ 20), perché le zone dei dettagli del kit moltiplicavano le istanze. Con l'opzione `zone: 1` del kit
  (M7, PR #200, poi unita) un villaggio sta a **14 chiamate e ~13.000 triangoli**: dentro il budget. Ovile 11 chiamate
  e ~1.700 triangoli.
- **Fuori dal passo:** persone nei villaggi, mulino, forno, orti e palizzata.

### Clima delle case sul mondo generato (fatto, da provare)

Richiesta dell'utente: case diverse secondo il clima nei villaggi, nelle case isolate e nei borghi. Gli stili sono di
M7 (`edifici3d.js`, opzione `clima`, PR #201); qui si collega il clima del luogo e si corregge la sua definizione.
- **Aggancio** (`main.js`): `climaDi(x, z)` chiamava sempre `'temperato'`; ora risponde `climaDelLuogo(carta, x, z)`
  (Tavullia non ha Carta: temperato). `?clima=freddo|temperato|caldo` continua a forzarlo ovunque per le prove.
  Rocche e borghi prendono il clima del loro luogo; le case di campagna uno per blocco (cella di clima 1 km, blocco
  2 km): sul confine fra due climi tutto il blocco prende quello del centro, in cambio di un solo kit di edifici.
- **Correzione in `siti.js`:** `climaDelLuogo` guardava solo temperatura e bioma, e un borgo *in piena foresta a
  15 °C* riceveva tetti piatti a terrazza e intonaco chiaro da zona arida (visto nella prova, seme 570549 a
  38490, 80570). Il tetto piatto vuole un clima **secco**: ora «caldo» chiede anche umidità ≤ 0,34, e foresta e
  palude non lo sono mai. Misure sui luoghi di cinque semi: sabbia U 0,22–0,31, foresta U 0,36–0,62 anche calda.
- **Misure** [Certo, Node, sei semi]: 32 % freddo, 10 % caldo, 57 % temperato (prima 30/20/50, con i falsi caldi).
  Nessun luogo caldo in foresta. `VERSIONE_GENERATORE` invariata: il clima si calcola fuori dalla cache.
- **Provato** [Certo, Chromium headless, nessun errore in console]: borgo freddo (570549, 108610, 9970) tetti ripidi
  di scandole sulla neve; villaggio arido (570549, 30900, 85100) cubi bianchi, terrazze e pergole fra le dune; rocca
  arida (33117, 103100, 81440) terrazze chiare dentro le mura; il borgo in foresta ora è temperato, a graticcio.

### Passo 3 — monasteri ed eremi (fatto, provato dall'utente e unito: PR #209 e #213)

Codice in `js/3d/villaggio3d.js` (come da piano: il file tiene villaggi, ovili, monasteri ed eremi), agganci in
`main.js`. Nessun cambio al generatore: `VERSIONE_GENERATORE` invariata.
- **Monastero** (4–6 per mondo): è una rocca che ha cambiato tipo nel generatore, quindi ha già terrapieno, poligono
  del piano e porta scelti da `luoghi.js`. `costruisciRocche` salta i luoghi `tipo === 'monastero'` e il monastero si
  costruisce in `costruisciVillaggi`, con la stessa regola di inclusione nel blocco.
  - **muro di cinta basso** (2,3 m) lungo il poligono del piano, con il varco della porta largo 3,4 m e due pilastri
    ai lati; una sola chiamata (`unisci`), nella pietra del luogo (`tonoDelLuogo`). Il varco si apre **dal lato da cui
    arriva la strada della rete** (campionata attorno al contorno), non dove il generatore aveva messo la porta della
    rocca: quella guarda il borgo, che qui non c'è, e la strada entrava scavalcando il muro (difetto visto dall'utente);
  - **chiesa** in fondo, sul lato opposto alla porta, facciata verso il chiostro (la chiesa del kit, 9,5 × 17 m). Dove
    da quella parte la cinta è corta si accorcia (come il palazzo della rocca) e, sotto i 12 m, si sposta su un altro
    lato del chiostro: senza questo, su un piano stretto restava senza chiesa;
  - **chiostro**: corte di 13 m col portico di 3 m sui quattro lati (`kit.loggia`) e il pozzo nella corte;
  - **tre ali** addossate al portico (dormitorio, biblioteca, refettorio: `kit.corpo`, 7,5 m di fondo, due piani);
  - **foresteria e infermeria** verso la porta, dove arriva il pellegrino; **sentiero** dalla porta alla facciata, che
    esce 14 m oltre la cinta; **aiuole d'orto** dove resta posto dentro la cinta;
  - **il terrazzo che sarebbe stato del borgo** (il generatore lo ha già spianato) diventa l'orto grande dell'abbazia,
    ad aiuole separate dai passaggi, con la stalla e il pagliaio in fondo: così non resta una terrazza vuota.
  - **Suolo del cortile**: dentro la cinta la terra battuta è **piena e uniforme fino al muro** (`geoPoligono`: anelli
    dal centro al bordo del poligono), non la griglia con il bordo sfumato dei villaggi, che lasciava chiazze d'erba
    in mezzo al cortile (richiesta dell'utente). Fuori resta la griglia, stretta (1,5–4 m invece di 3–7) e solo attorno
    al sentiero e alle forme che stanno fuori: il monastero non spiana il monte.
- **Eremo** (6–10 per mondo, in alto e isolati): cappella del kit (6 × 10 m), cella dell'eremita di fianco, una catasta
  davanti e un orticello dietro, con poca terra calpestata attorno.
- **Orto**: quarta textura del suolo (terra rivoltata scura con le porche), accanto a terra battuta, selciato e
  carreggiata.
- **Misure** [Certo, Chromium headless, seme 570549]: monastero 14–16 chiamate e 7–9.000 triangoli; eremo 11 chiamate e
  ~1.800 triangoli. Dentro il budget (un villaggio ne fa 14 ora che il kit ha `zone: 1`, un borgo 40).
- **Provato** [Certo, nessun errore in console]: monasteri 8 e 9 del seme 570549 (24870, 61970 e 38490, 80570), eremo
  137 (59100, 85700); villaggio 32 rifatto dopo il rifacimento della coda comune, senza differenze.
- **Edifici nominati** (fatto dopo l'unione della PR #208 di M7, che ha aggiunto le voci a `EDIFICI`): ali, foresteria
  e infermeria passano da `kit.edificio`, non più da `kit.corpo`, quindi hanno il punto «porta» da cui nascono «Entra»
  e la riga del cronista. Allargata anche la ricerca del posto (sei posizioni attorno al chiostro per le tre ali,
  due lati per foresteria e infermeria): prima refettorio e infermeria restavano spesso fuori. Ora un monastero ha
  sette edifici nominati — chiesa, dormitorio, biblioteca, refettorio, foresteria, infermeria, pozzo — a 16–17
  chiamate e ~9.600 triangoli.
- **Fuori dal passo**: monaci (abitanti3d.js di M7), campane, cimitero, chiostro a due piani.

### Passo 4 — rovine e luoghi abbandonati (fatto, provato dall'utente e unito: PR #214)

File nuovo `js/3d/rovine3d.js` (era già fra quelli approvati), agganci in `main.js`. Nessun cambio al generatore.
- **Differenza fra i due tipi**, che guida tutto il modulo: una **rovina** non ha più tetti né solai (muri spezzati,
  monconi di torre, macerie, e nessuna terra battuta: l'erba ha coperto tutto), e si costruisce con geometria propria,
  non col kit, che fa case intere; un luogo **abbandonato** sta ancora in piedi, con il suo tetto, ma è vuoto: lì il
  kit serve, e si aggiungono la cinta crollata, un corpo di fabbrica caduto di fianco e un'aia sbiadita.
- **Rovine** (15–20 per mondo): *castello* (anello di muro spezzato di 11–17 m di raggio con due o tre monconi di
  torre), *torre* (moncone con uno spigolo più alto e un pezzo di recinto), *chiesa* (i due muri lunghi, la facciata
  e l'abside a semicerchio, senza tetto), *villaggio* (quattro-otto impronte di case a muri bassi).
- **Abbandonati** (10–15): *torre* (muri interi fino a 11 m, senza tetto), *maniero* (il `corpo` del kit senza
  comignolo), *casale* (la casa rurale del kit). Tutti con la cinta crollata e il corpo caduto.
- **Muro spezzato**: tratti di 1,8 m con l'altezza da un profilo che ondeggia lungo il muro; dove scende sotto la
  soglia il tratto è crollato, e le due estremità di ogni tratto hanno quote diverse, così la cima non è mai dritta.
- **Invecchiamento**: dopo l'unione, il colore per vertice vira al verde al piede (edera) e sulle rotture in piano
  (muschio). Due tarature sbagliate prima di quella buona: con la forza all'80 % la pietra sembrava dipinta di verde,
  e misurando l'altezza da un piano unico **in pendenza tutta la parte a valle restava verde**; ora l'altezza si
  misura dal terreno sotto ogni vertice e la forza è al 38 %, con sfumatura quadratica.
- **Vegetazione**: cerchio d'esclusione più stretto che per i villaggi (0,45 invece di 0,7 del raggio): gli alberi
  stanno fuori dai muri, ma il bosco si riprende la rovina.
- **Misure** [Certo, Chromium headless, seme 570549, nessun errore]: una rovina è **una sola chiamata** (324–1.560
  triangoli), perché tutta la pietra si unisce; la torre abbandonata 2; maniero e casale 10–12, perché usano il kit.
  Il budget del piano (≤ 8 chiamate per un luogo speciale) vale per i luoghi senza kit; con il kit si arriva a 12,
  come già l'eremo del passo 3 (11).
- **Attenzione per le prove**: le coordinate dei siti **non** si possono ricavare da una pipeline ridotta in Node
  (generaCarta → aggiungiLuoghi → aggiungiSiti): saltando `fiumiFini` i punteggi cambiano e i siti si spostano. Vanno
  letti da `window.kd.carta.siti` nel browser.

### Passo 5 — grotte e luoghi del fantastico (fatto, da provare)

Nello stesso `js/3d/rovine3d.js`. Nessun cambio al generatore.
- **Materiale nuovo**: una grotta e un cerchio di pietre sono roccia viva, non muratura, e la texture a corsi di
  `materialeMuro` le farebbe sembrare costruite. Accanto alla mesh di muratura c'è quindi una seconda mesh a facce
  piatte con il colore per vertice, che tiene roccia, terra del tumulo, legno e panni. **Il buio dentro la grotta è
  lo stesso materiale col colore quasi nero: non costa una chiamata in più.**
- **Grotta** (10–15 per mondo, sul punto più ripido della cella): una fascia di roccia attraversa il pendio, con il
  vano aperto in mezzo; stipiti e architrave sono blocchi a facce piatte, così il vuoto è davvero un vuoto, e i massi
  irregolari si appoggiano dopo. Tutto su **una sola quota di riferimento**: appoggiando ogni pezzo al terreno sotto
  di sé, su un pendio ripido i pezzi di monte salivano sopra l'architrave e il vano si chiudeva a fessura.
- **Luoghi del fantastico** (8–12): *cerchio di pietre* (7–12 lastre infisse e storte, una o due cadute), *tumulo*
  (cupola d'erba, cordolo di massi, porta di tre lastre a valle col buio dietro), *albero sacro* (tronco grosso,
  chioma a grappolo di blocchi, sassi d'offerta e pali con i panni), *rovine antiche* (basamento a due gradini,
  sei-nove colonne spezzate, una o due colonne a terra in rocchi).
- **Misure** [Certo, Chromium headless, seme 570549, nessun errore]: **una chiamata per luogo**, 120–604 triangoli.
  Il più leggero di tutti i passi di M8.
- **Punto debole dichiarato**: la **grotta** è l'unica delle cinque che non convince ancora. Quattro tentativi: massi
  tondi (sembrava un mucchio di sassi), architrave da terra (tappava il vano), quote per pezzo (fessura), parete a
  blocchi (letta come un bunker). Quella consegnata ha il vano visibile e la scala giusta, ma la parete resta
  squadrata. Da rivedere con l'utente: serve una forma di roccia più ricca, o un imbocco scavato invece che costruito.

### Decisioni tecniche

- **File nuovi** (approvati, regola 2): `js/mondo/siti.js` (scelta dei siti di villaggi e luoghi speciali, senza
  grafica, nel Worker come `luoghi.js`); `js/3d/villaggio3d.js` (villaggi, ovili, monasteri, eremi);
  `js/3d/rovine3d.js` (rovine, abbandonati, grotte, luoghi del fantastico, accampamenti, sentinelle). Le città
  riusano `borgo3d.js` e `rocca3d.js`.
- **Terreno:** villaggi e monasteri con un terrapieno leggero (stesso meccanismo di `spianaLuoghi`, pezzi piccoli);
  rovine, grotte e luoghi del fantastico sul terreno com'è. `VERSIONE_GENERATORE` a ogni cambio.
- **Prestazioni** (`docs/PRESTAZIONI.md`, passo 6): un villaggio ≤ 20 chiamate e ≤ 30.000 triangoli, un luogo
  speciale ≤ 8 chiamate; si costruiscono solo i luoghi nel blocco e vicini. [Probabile] Il caso peggiore è un blocco
  con castello, due villaggi e un monastero: va misurato al percorso di prova.
- **Classi delle rocche:** i 30–40 luoghi maggiori restano tali; una parte (4–6 monasteri, 2–4 città) cambia tipo,
  scelta dal punteggio e dal carattere del sito (monasteri isolati e in alto, città in pianura o sulla costa).

### Rischi

- [Probabile] Il tempo di generazione: oggi luoghi e strade ~2 s; ~200 siti in più con le loro verifiche e le strade
  verso i villaggi possono raddoppiarlo. Rimedio: verifiche leggere per i luoghi speciali, strade solo verso i
  villaggi.
- [Ipotesi] Troppi luoghi vicini a un castello affollano la Scena: distanza minima dai castelli (~2,5 km per i
  villaggi, ~1,5 km per gli altri).

## Vegetazione e oggetti sparsi (in parallelo a M7)

> Autorizzata dall'utente in parallelo a M7 (deroga alla regola 4 di `CLAUDE.md`). Design di partenza: M4,
> «Dopo la valutazione — realismo del terreno» (punto 2, oggetti sparsi a *instancing*) e «stile
> simil-realistico da codice»; M6 passo 7 (`coloreMondo`); M7, terrapieni (passo 2) e blocco che segue il
> cavaliere (punto 6, passo 9); `docs/GDD.md` §2 («Dentro le Scene», regole di varietà, «Dimensioni e densità»).
> **Stato: piano approvato dall'utente (novembre 2026) con le decisioni in fondo; passo 1 fatto, da provare.**

**Obiettivo.** Nelle Scene del mondo generato ci sono alberi, arbusti, erba, sassi, massi e affioramenti dove il
colore del terreno già li promette: il bosco dipinto diventa bosco, la macchia sui pendii diventa cespugli, le
chiazze di roccia diventano affioramenti e i ghiaioni sassi. Tutto è coerente con bioma, quota, pendenza e clima,
deterministico dalle coordinate del mondo, e regge 60 FPS su PC medio. Fermarsi «nel nulla» deve offrire qualcosa
da guardare (M4, «movimento e viaggio»).

**Cosa c'è oggi** [Certo, dal codice]: il bosco è solo un colore (`coloreMondo` in `terrain.js`: biomi delle 4
celle vicine letti in un punto spostato di ±350 m, radure, alpeggi sopra il limite degli alberi, macchia sui pendii
14–28°, roccia oltre 32–44° o 18–30° in alto, affioramenti a chiazze, ghiaioni, neve); blocco di 2×2 km a griglia
di 7,8 m; nebbia di giorno dai **10 km** (con l'orizzonte): il bordo del blocco si vede nitido; ombre proiettate solo
per cavaliere e castello; collisioni con `ostacoli[].spingiFuori(x, z, r)` (`knight3d.js`).

### Decisioni tecniche (proposte)

**1. Due moduli** (regola 2: nomi da confermare, domanda 1).
- `js/mondo/vegetazione.js` — **posizionamento**, senza Three.js né DOM (gira in Node e in un Worker): catalogo
  dei tipi con densità per bioma, quota, pendenza e clima; funzione che, dato il blocco, restituisce per ogni tipo
  un array compatto (`Float32Array`: x, z, quota, scala, rotazione, variante) più i conteggi e i ms.
- `js/3d/vegetazione3d.js` — **mesh**: geometrie da codice per tipo e livello di dettaglio, materiali, una
  `InstancedMesh` per tipo e livello, aggiornamento delle istanze vicine mentre il cavaliere si muove, collisioni
  dei tronchi, contatori per F3.
- `main.js`: solo agganci (creazione e rimozione in `caricaScena`, `ostacoli.push`, aggiornamento in `frame`,
  righe in F3).
- **Coerenza col colore** [Probabile, la parte più delicata]: alberi e colore devono dire la stessa cosa. Oggi il
  «quanto bosco» (biomi spostati di ±350 m, radure, alpeggi) è calcolato dentro `coloreMondo`, in un modulo 3D.
  Proposta: spostare quel calcolo in una funzione pura `coperturaMondo(carta)` in `js/mondo/vegetazione.js`
  (bosco, radura, macchia, roccia, ghiaione, neve, temperatura) e farla usare **anche** da `coloreMondo`. [Certo]
  se lo spostamento è esatto i colori non cambiano (si verifica confrontando i colori di un blocco prima e dopo).
  Alternativa: copiare la formula (rischio di divergenza a ogni ritocco del colore).

**2. Posizionamento deterministico.**
- Per ogni tipo una **griglia del mondo** a passo proprio (alberi ~6 m, arbusti ~4 m, sassi ~5 m, massi ~20 m,
  affioramenti ~40 m, erba ~1 m): per la cella intera (ix, iz) `hash2(ix, iz, semeTipo)` decide se c'è un oggetto
  (confronto con la densità del punto), un secondo hash lo sposta dentro la cella, altri ne danno scala, rotazione
  e variante. Un solo albero per cella (i tipi di albero si contendono la cella per peso): niente tronchi
  compenetrati. Le celle sono del mondo, non del blocco: **due blocchi vicini producono gli stessi oggetti nella
  zona comune** [Certo, se densità ed esclusioni dipendono solo dal punto del mondo; vedi punto 3].
- Solo hash su interi e rumori esistenti (`rumore.js`); niente `Math.random`.
- **Densità** = prodotto di fattori lisci (bioma e copertura, temperatura alla quota, umidità, pendenza), così un
  bordo di bosco si dirada invece di finire a righello. Ai margini del bosco alberi più radi e più cespugli.

**3. Quota ed esclusioni.**
- **Decisione** (c'è o non c'è) da grandezze del mondo: bioma e clima dalla Carta, quota e pendenza da
  `quotaFinale`, acqua da `scavaFiumi` (pelo nell'alveo) e `livelloLago`, terrapieni da `distanzaPiano`.
- **Quota a cui si posa l'oggetto: quella della mesh del blocco** (`terrain.getHeight`, interpolazione dei
  triangoli disegnati), non `quotaFinale` diretta (domanda 2). [Certo] la mesh è `quotaFinale` campionata ogni
  7,8 m e interpolata a triangoli: ciò che si vede è la mesh, e tra un vertice e l'altro le due quote
  differiscono. [Probabile] lo scarto è di centimetri–decimetri sul rilievo fine (ottava più corta ~44 m), di più
  dove la quota piega di colpo (sponde e argini dei fiumi, bordi dei terrapieni): un tronco posato su `quotaFinale`
  resterebbe lì sospeso o sepolto. Costa anche meno (punto seguente).
- **Costo** [Probabile]: `quotaFinale` per ogni candidato (decine di migliaia, centinaia di migliaia per l'erba) è
  troppo lenta. Proposta: le esclusioni di quota, pendenza e acqua si leggono dalla **griglia del blocco** (quote,
  `fiume`, `lago` già calcolati da `generaScena`), che è `quotaFinale` campionata. Perché due blocchi diano gli stessi
  oggetti serve che la griglia del blocco stia su punti fissi del mondo (centro del blocco multiplo di 7,8125 m):
  oggi non è così (il blocco è centrato sul sito o sul punto scelto). È un dettaglio da concordare con la sessione
  di M7 per il passo 9 (domanda 8); finché il blocco non segue il cavaliere la differenza non si vede.
- **Esclusioni** (nessun oggetto, erba compresa salvo dove detto):
  - acqua: punti con pelo del fiume, del torrente o del lago, più un margine di riva di 1–2 celle (8–16 m) dove
    restano solo canne ed erba di riva;
  - pareti: pendenza oltre ~48° (dove il cavaliere non entra); alberi radi già da ~32°, nessun albero oltre ~40°;
    massi e sassi ammessi fino a 45° (ai piedi delle pareti sono i ghiaioni);
  - terrapieni: dentro un piano o la sua scarpata (`distanzaPiano(p, x, z) < p.s`) niente; nella fascia di ritorno
    (30 m) e in una **spianata** attorno alle mura (proposta 40 m, domanda 7) solo erba e sassi, niente alberi né
    cespugli (le cinte medievali tenevano sgombro il terreno attorno alle mura; e non coprono la rocca dal basso);
  - neve al suolo: niente erba né arbusti dove `coloreMondo` dipinge neve piena; conifere sì fino al limite degli
    alberi.

**4. Catalogo** (prima stesura, [Ipotesi] da tarare guardando):

| Tipo | Dove | Note |
|---|---|---|
| latifoglia (2–3 chiome) | bosco e alberi isolati in pianura e collina temperate | quercia, castagno, faggio stilizzati |
| conifera | bosco freddo e di montagna fino al limite degli alberi, nord | abete a palchi; più bassa e rada vicino al limite |
| pino | sud secco, pianura arida, collina calda | fusto alto, chioma a ombrello |
| albero di riva | lungo fiumi, torrenti e laghi | pioppo/salice |
| albero secco | palude, tundra, margine della steppa | rado |
| cespuglio | macchia sui pendii, margini del bosco, sottobosco | 2 varianti |
| arbusto d'alta quota | sopra il limite degli alberi (ginepro, mugo) | basso, scuro |
| canne | rive e palude | a ciuffi |
| erba (ciuffi) | ovunque ci sia prato, vicino al cavaliere | colore dal terreno sotto |
| fiori / felci | prati (fiori), sottobosco (felci) | punti di colore, pochi |
| sassi | dove c'è roccia o ghiaione, radi ovunque | piccoli, molti |
| massi | ai piedi delle pareti, alpeggi, erratici rari in collina | grandi, collisione |
| affioramenti | dove `coloreMondo` dipinge chiazze di roccia | lastre basse e larghe, collisione |
| tronchi caduti e ceppi | nel bosco | radi |

Deserto e steppa: arbusti secchi radi, sassi; niente piante esotiche (stile medievale europeo-mediterraneo).

**5. Mesh e stile** (regola 6).
- Geometrie da primitive deformate a codice (cilindri, coni, icosaedri schiacciati e spostati per vertice), un
  solo materiale per tipo con **colori per vertice** (tronco e chioma nella stessa geometria): una chiamata di
  disegno per tipo e livello. Variazione per istanza con `instanceColor` (tono della chioma) e scala/rotazione.
- `MeshLambertMaterial` o `MeshStandardMaterial` opaco (niente trasparenze ordinate: costano e sfarfallano);
  chiome a più lobi per non sembrare palle. Vento: leggera oscillazione nello shader per erba e chiome vicine
  (`onBeforeCompile`), costo trascurabile.
- **Livelli di dettaglio**: alberi *vicino* (~200–400 triangoli) entro ~150–200 m, *lontano* (~10–20 triangoli,
  stessa sagoma e colore medio) fino al bordo del blocco; arbusti e sassi in un solo livello con distanza propria.
  Il passaggio non deve «saltare»: gli oggetti che entrano crescono di scala nei primi metri.
- **Ombre**: nessuna ombra proiettata dalla vegetazione all'inizio; [Probabile] l'ombra dei soli alberi vicini
  (entro ~60 m) raddoppia le loro chiamate nel passaggio delle ombre e si valuta al passo 7 (domanda 6).

**6. Prestazioni.**
- **Chiamate di disegno ≤ 40** per tutta la vegetazione (il borgo di M7 ne avrà fino a 80). Conto previsto:
  alberi 5 tipi × 2 livelli = 10, arbusti 3, canne 1, erba 2, fiori/felci 1, sassi 1, massi 1, affioramenti 1,
  tronchi 1 → **~21**, margine per ombre o varianti.
- Una `InstancedMesh` grande non viene scartata per frustum (la sfera di contorno copre il blocco): la GPU elabora
  tutte le istanze. Quindi le istanze **vicine** (alberi vicini, erba, arbusti) si riscrivono quando il cavaliere
  si sposta di qualche metro, scegliendo dalla lista precalcolata solo quelle entro la distanza; le **lontane**
  restano fisse. [Probabile] riscrivere ~5 000–20 000 matrici ogni ~5–10 m di cammino costa 1–3 ms: va misurato.
- Distanze per tipo (proposte): erba 40–60 m, fiori/felci 40 m, sassi 120 m, arbusti 250 m, alberi vicini 180 m,
  alberi lontani e massi fino al bordo del blocco. Di notte (nebbia a ~110 m) gli alberi lontani si possono
  spegnere.
- Numeri attesi [Ipotesi, si misurano al passo 1]: blocco in collina boscosa ~30 000–70 000 alberi, ~10 000–40 000
  arbusti e sassi, ~10 000–30 000 ciuffi d'erba attivi; triangoli ~1–2 milioni. Costruzione < 300 ms (al cambio di
  Scena c'è già la schermata); oltre, nel Worker (cambio architetturale: si chiede allora).
- F3: istanze per tipo (attive/totali), chiamate di disegno della vegetazione e totali, triangoli, ms di
  costruzione e di aggiornamento delle istanze vicine.

**7. Collisioni e camera.**
- Tronchi degli alberi, massi e affioramenti alti: cerchi in una **griglia di 16 m** (si controllano solo le celle
  attorno al cavaliere), esposti come un ostacolo `spingiFuori` come il castello. Arbusti, erba, canne e sassi si
  attraversano (domanda 5).
- Camera: non urta la vegetazione (nel bosco salterebbe di continuo) [Probabile]; se una chioma si mette tra camera e
  cavaliere si accetta, o si rimpicciolisce l'albero più vicino alla camera (si decide guardando, passo 3).
  **Deciso con l'utente (visuale pulita):** nel bosco tronchi e chiome coprivano quasi sempre il cavaliere; ora sparisce
  solo ciò che lo copre davvero (`conVisuale` in `vegetazione3d.js`). Ogni oggetto è approssimato da volumi nel suo
  sistema (tronco + 4 fasce di chioma: cilindri verticali, scatole per le fasce allungate come i muretti) e lo shader
  controlla se i segmenti camera → piedi, busto e testa del cavaliere li attraversano (margine 0,35 m); i segmenti si
  fermano 0,4 m prima del cavaliere (il tronco contro cui cammina resta). Calcolo solo per gli oggetti vicini alla
  linea di vista. Storia delle richieste: prima spariva tutto ciò che era più vicino alla camera del cavaliere (anche
  siepi e muretti di lato: tolto); poi la dissolvenza «a retino» sembrava sfocata, non coerente con la grafica: ora
  l'oggetto **sparisce netto** (vertici fuori dallo schermo), senza trasparenze né `discard`. Infine (quarta richiesta:
  «troppi elementi spariscono nei pressi vicinissimi; cancellare solo ciò che impedisce del tutto di vedere il
  cavaliere») tre condizioni insieme, perché bastava **una** linea coperta e spariva anche un masso basso che lasciava
  vedere il cavaliere, proprio mentre gli si arrivava addosso da scavalcare:
  1. l'oggetto deve arrivare **più in alto della testa** del cavaliere (`cima` dei volumi per la scala verticale
     dell'istanza, confrontata con la quota della testa o della camera, la minore): ciò che è più basso non può coprirla,
     non sparisce mai e non costa nemmeno il calcolo;
  2. deve coprire **tutte e tre** le linee (piedi, busto, testa), non una qualsiasi;
  3. anche la più stretta delle tre coperture deve essere **larga quanto il cavaliere** vista dalla camera
     (`VISUALE.mezzaLarghezza` 0,45 m, in proporzione alla distanza): un tronco sottile addosso a lui interseca le tre
     linee ma lo lascia vedere tutt'attorno, quindi resta;
  4. l'oggetto deve essere **già superato** dal cavaliere, cioè avere il centro di qua da lui lungo l'asse
     camera→cavaliere (quinta richiesta: «mi trovo un albero alto di fronte, ci vado contro ma sparisce prima che ci
     vada a sbattere, così non capisco contro cosa sto sbattendo»). La chioma di un albero che ha ancora davanti si
     allarga fin sopra la sua testa e copriva le tre linee: bastava a far sparire tutto l'albero, tronco compreso,
     proprio mentre gli andava addosso. Ora un ostacolo non davanti sparisce mai; camminando contro il faggio più grande
     del seme 570549 il cavaliere si ferma a 0,94 m dal tronco e l'albero si vede (in `main` spariva: 34 467 pixel di
     differenza accendendo la visuale, ora 466).
  Erba e felci a ridosso della camera (1,6 m) si rimpiccioliscono. Spento con la camera libera (C). Le ombre finte a
  terra restano. Valori provabili da console: `kd.vegetazione.cfgVisuale` (margine, arretramento, raggio di erba e
  felci, mezza larghezza del cavaliere). Misure in headless (seme 570549, confronto acceso/spento nello stesso punto):
  nei punti più fitti ciò che sparisce vicino al cavaliere passa da 13 863 pixel a 139 in un caso tipico, mentre dove un
  oggetto copre davvero tutto (camera dentro una chioma) sparisce come prima (143 800 pixel, invariati). Camminando contro un masso o un
  affioramento finché blocca il cammino, l'ostacolo si vede in entrambe le versioni: sta davanti al cavaliere, non tra
  lui e la camera.
  **Comparsa con la distanza (richieste dell'utente, nov. 2026):** camminando alberi, massi e altri oggetti «apparivano
  dal nulla». Una prima versione li dissolveva a retino alle soglie di distanza (anche tra i modelli dello stesso
  oggetto, disegnati due volte nella fascia: +41 % di triangoli nel bosco fitto) e l'utente l'ha trovata sfocata e
  incoerente. Ora gli oggetti con una distanza massima (cespugli, sassi, siepi, muretti, tronchi caduti…) **crescono**
  dal suolo negli ultimi metri prima di quella distanza (12 % della distanza, 6–30 m; `CRESCITA`, `kdCresci`), solidi;
  le sagome diradate oltre 300 m crescono quando la densità supera la loro soglia (attributo `aSoglia`). Il passaggio tra
  i modelli dello stesso oggetto (vicino → medio → sagoma) è istantaneo come in origine. Il livello più lontano si
  assegna fino a 13 m oltre la sua distanza (lì misura zero); ridistribuzione ogni 12 m come prima. Misura in headless
  (seme 570549, blocco 97,00/80,64 km): ~355 mila triangoli elaborati contro ~419 mila della versione a retino, nessun
  errore. [Probabile] nessun costo GPU in più rispetto a prima delle due richieste (niente doppio disegno, niente
  `discard`): da confermare con il percorso di prova nel bosco fitto.

**8. Bordo del blocco e orizzonte.** Nell'orizzonte il bosco resta un colore (vincolo). [Probabile] con la nebbia
solo dai 10 km, dal blocco il bosco «finisce» al bordo e oltre resta il colore piatto: si vedrà, soprattutto
dall'alto. Rimedi senza toccare l'orizzonte: alberi lontani fino all'ultimo metro del blocco, più radi e più bassi
negli ultimi ~150 m; colore del terreno sotto il bosco già scuro. Se non basta, è una decisione dell'utente
(domanda 9).

**9. Tavullia, stagioni, M7.**
- Tavullia: non ha Carta né biomi (domanda 3).
- Stagioni (domanda 4): erba e latifoglie cambiano colore, d'inverno latifoglie spoglie e conifere con neve; calcolate
  al caricamento della Scena come la neve oggi.
- M7: nessuna modifica a `luoghi.js`, `castle3d.js`, `borgo3d.js`; i terrapieni si leggono da `carta.luoghi[].piani`.
  Prima della PR si fa il merge di `main` e si riprova la spianata sul borgo nuovo. Il blocco che segue il cavaliere
  (M7 passo 9) riuserà il modulo di posizionamento così com'è.

### Passi (ciascuno provato nel browser)

1. **Posizionamento e punti di controllo.** `js/mondo/vegetazione.js` con densità ed esclusioni; `coperturaMondo`
   condivisa con `coloreMondo` (colori invariati); in scena ogni oggetto è un punto colorato per tipo (una sola
   chiamata, `THREE.Points`), attivabile con un tasto di sviluppo. Script di prova in Node: due blocchi sovrapposti
   danno gli stessi oggetti nella zona comune; nessun oggetto in acqua, in alveo, oltre 48° o sui terrapieni, su
   30 semi. *Prova:* i punti verdi scuri coprono il bosco dipinto e lasciano le radure; niente punti in fiumi,
   laghi, pareti, rocca e borgo; F3 mostra conteggi per tipo e ms di costruzione; colori del terreno uguali a prima.
   **Stato: fatto, da provare dall'utente.**
   - *Copertura condivisa* (`coperturaMondo` in `js/mondo/vegetazione.js`, usata da `coloreMondo`): colori del
     terreno identici al bit a prima (1,2 milioni di punti a caso, 3 semi, primavera e inverno). `COLORI_MONDO`
     resta come altro nome di `COPERTURA`.
   - *Griglia del blocco sul mondo* (`centroBlocco` in `scena.js`, chiamato da `generaScena` e da `caricaScena`): il
     centro si sposta al più di 3,9 m su un multiplo di 7,8125 m; il cavaliere resta nello stesso punto del mondo
     (`scostamento` in `posizionaCavaliere`, anche per i salvataggi di prima). Due blocchi a 1 km hanno le stesse
     quote e lo stesso pelo dell'acqua su tutti i 33 153 vertici in comune.
   - *Posizionamento* (`posizionaVegetazione`): densità per vertice (bosco come il colore con bordi frastagliati da un
     rumore su 90 m, alberi isolati, rive, limite degli alberi, pendenza fine, roccia, ghiaioni, neve), una griglia
     del mondo per tipo (alberi 6 m con la specie per peso; cespugli e arbusti alti 4 m, sterpi 5, canne 3, sassi 5,
     massi 20, affioramenti 40, tronchi caduti 15), quota dal triangolo disegnato. 13 tipi: latifoglia, conifera,
     pino, albero di riva, albero secco, cespuglio, arbusto alto, sterpo, canne, sasso, masso, affioramento, tronco.
     Erba, fiori e felci (solo vicino al cavaliere) arrivano al passo 5.
   - *Confini netti tra biomi* [richiesto dall'utente dopo il passo 1: «i colori si sfumano nei bordi»]: in
     `coperturaMondo` i pesi bilineari delle 4 celle della Carta si accentuano (peso di ciascun bioma alla potenza
     8, passaggio largo ~140 m invece di ~1 km), lo spostamento dei confini ha 4 ottave (frastagliato fino a
     ~200 m); roccia su 6° di pendenza invece di 12°, affioramenti con soglia più stretta. Il clima resta continuo.
     Vale per colore e vegetazione insieme (bosco più netto ai margini). Effetto visibile ma modesto: la
     morbidezza che resta viene dal colore per vertice (7,8 m nel blocco, 62,5–2000 m negli anelli) e dalle
     normali lisce.
   - *Colore per pixel* [chiesto dall'utente: «più vicino più definito, più lontano meno»; fatto nella sessione
     M6]: `materialeSuolo` (terrain.js), usato dal blocco e dagli anelli dell'orizzonte. I vertici portano gli
     strati di `coloreMondo` (base, peso di roccia e neve, variazione, tono della roccia: attributi `base` e
     `strati`; `color` resta il colore completo per vertice). Nel fragment shader roccia e neve hanno una soglia
     per pixel sul peso interpolato più un rumore del mondo (scale 2–512 m): bordi netti e frastagliati, morbidi
     da lontano per anti-alias (`fwidth`); prato e roccia hanno un dettaglio di luminosità (2–128 m) che si
     spegne con la distanza (scala s tra 60·s e 200·s m). Rumore periodico su 8192 m in coordinate del mondo:
     blocchi diversi danno lo stesso disegno. `coperturaMondo` non cambia: la roccia piena dipinta sta dove il
     peso di roccia supera ~0,5 (± il rumore), dove la vegetazione mette affioramenti e sassi. Da misurare gli
     FPS su GPU vera (in headless nessun errore).
   - *Punti di controllo* (`js/3d/vegetazione3d.js`): un punto colorato per oggetto, 3 chiamate; tasto `V`.
     F3: oggetti per tipo, chiamate, ms di posizionamento (e dei campi), chiamate e triangoli totali.
   - *Misure* (Node, blocchi di 2×2 km): posizionamento 100–200 ms (campi sui vertici 55–100 ms; il blocco ne costa
     125–145); oggetti per blocco: bosco 60 000–75 000 (alberi 40 000–63 000), collina 6 000–20 000, pianura
     5 000–35 000, montagna 25 000–40 000 (soprattutto arbusti alti e sassi), sud e sabbia 7 000–25 000, palude
     ~30 000. **30 semi su 30** (blocco della partenza): nessun oggetto in acqua né sui terrapieni; il blocco spostato
     di 1 km mette gli stessi oggetti nella zona comune (oltre 40 m dai bordi). Tavullia: ~10 800 oggetti, nessuno sul
     colle del castello. In headless nessun errore.
   - *Limiti*: nei ~30 m dal bordo la pendenza «di zona» e la distanza dall'acqua non vedono oltre il blocco (lì
     blocchi vicini possono differire); il seme 48213 parte in una valle fredda (0,9 °C al mare): niente alberi, solo
     arbusti alti, coerente col clima; da vicino un punto copre mezzo schermo (sono punti di prova, non oggetti).
   - *Densità ritoccate dopo la prova dell'utente* (nel prato gli alberi isolati capitavano ogni 35–45 m: un pascolo
     alberato). Deciso con l'utente: **alberi isolati veri**, uno ogni ~100–150 m (`VEGETAZIONE.isolati`, ~4 volte
     meno), e **boschi di versante** a macchie (rumore su 350 m) sui pendii di 15–34° sotto il limite degli alberi,
     dove l'umidità supera ~0,3–0,45 (niente in sabbia, palude, neve), con la stessa densità del bosco della Carta.
     Il colore del terreno non cambia: sui versanti il bosco lo fanno gli alberi. Provato un bosco più fitto (0,9 per
     cella di 6 m, ~250 alberi per ettaro, fino a 93 000 alberi per blocco): **scartato dall'utente** per il carico;
     resta 0,62 (~170 per ettaro, 40 000–63 000 alberi nei blocchi di bosco). Misure: pianura ~1 albero ogni 125 m;
     collina umida 2 500 → 8 700 alberi, collina secca invariata. 30 semi: esclusioni e zona comune come prima;
     posizionamento 110–220 ms.
2. **Alberi.** Latifoglia e conifera, livelli vicino e lontano, aggiornamento delle istanze vicine, crescita
   all'ingresso. *Prova:* il bosco si legge come bosco da vicino e da 1 km; nessun tronco sospeso o sepolto;
   FPS in pieno bosco e da un'altura che guarda il blocco; chiamate e istanze in F3; giudizio dell'utente sullo stile.
   **Stato: fatto insieme alle mesh del passo 4 (richiesta dell'utente: tutti i punti diventano oggetti), da
   provare dall'utente.** `js/3d/vegetazione3d.js` sostituisce i punti di controllo:
   - *Modelli* da primitive deformate a codice, colori per vertice, `MeshLambertMaterial` (rocce sfaccettate):
     latifoglia (~11 m, sei lobi di chioma e due rami), conifera (~14 m, cinque palchi frastagliati), pino a
     ombrello, albero di riva (pioppo stretto e alto, verde più chiaro), albero secco (rami spogli), cespuglio, arbusto
     alto (mugo, basso e scuro), sterpo, canne, sasso, masso semisepolto, affioramento (lastra larga e bassa), tronco
     caduto. Variazione per istanza: tono, un po' di giallo, alberi più slanciati o tozzi, rocce inclinate.
   - *Livelli di dettaglio*: alberi vicini fino a 150 m (~400–600 triangoli), medi fino a 500 m (~60–100), lontani
     fino al bordo del blocco (~20–30, sagoma con fusto); cespugli e arbusti alti 70 m dettagliati e fino a 300 m
     semplici; canne 150 m, sterpi 200 m, sassi 120 m, tronchi 250 m; massi e affioramenti in tutto il blocco.
     Una `InstancedMesh` per tipo e livello (al più 22 chiamate, 14 nel blocco di partenza del seme 855588); matrici
     calcolate una volta, ridistribuite tra i livelli ogni 12 m di spostamento della camera (2–3 ms in headless).
   - *Misure* (headless, rendering software: non fa testo per gli FPS): partenza del seme 855588 ~12 500 oggetti
     disegnati, 0,4–0,8 milioni di triangoli di vegetazione (1,1 in tutto); costruzione 35–40 ms oltre al
     posizionamento. Nessun errore in console, nel mondo e a Tavullia. Le collisioni con i tronchi arrivano al passo 3.
   - *Dopo la prova dell'utente su Pages* (seme 570549: «bella la diversità tra campo aperto e bosco; chiome più
     verosimili, più varie, meno poligonali; serve sottobosco e prato, terra, fango, terreno misto»; poi sulle rocce:
     «più sassi piccoli in montagna, misure varie anche grandi massi di frana da girarci attorno, forme irregolari,
     grigi diversi»; poi «terra del sottobosco più scura e disomogenea, marrone chiaro e scuro, nero e verde»):
     - *Chiome a ciuffi*: 14–22 icosaedri piccoli sparsi su un ellissoide, con le normali dell'intera chioma (luce
       sopra, ombra sotto e dentro) e un tono per ciuffo. **Varianti** da vicino: quercia (larga), faggio (ovale e
       alto), castagno (a due masse); abete largo e slanciato (palchi a 12 lati con le punte che ricadono); pino a
       ombrello piatto e a due ripiani; due forme di cespuglio. Ogni istanza ha larghezza, altezza e una piccola
       inclinazione sue. Livello vicino ridotto a 110 m, medio a 450 m.
     - *Rocce spigolose*: icosaedro tagliato da 5–10 piani a caso (pietra spaccata) con uno scarto per vertice, grigi
       diversi per faccia, facce in alto più chiare, qualche lichene; per istanza grigi caldi e freddi, proporzioni e
       inclinazione. Tre forme di sasso, tre di masso, due di affioramento. Misure: sassi 0,2–2,2 e massi 0,4–3,4
       volte il modello (tanti piccoli, pochi enormi); **frane** a macchie ai piedi dei pendii ripidi in montagna con
       massi più fitti e fino a ~8 m; più sassi in montagna; **ciottoli** vicino al cavaliere (griglia di 1,5 m,
       raggio 40 m). Le collisioni con i massi grandi restano per il passo 3.
     - *Suolo nello shader del terreno* (`materialeSuolo` in `terrain.js`, unito al colore per pixel fatto in parallelo
       nella sessione del generatore, che dà già il dettaglio del prato): terra nuda a chiazze nei prati (anche negli
       anelli dell'orizzonte), **lettiera** sotto il bosco tra marrone chiaro,
       marrone scuro, quasi nero e muschio (tre scale di rumore), **fango** vicino all'acqua. Bosco e acqua arrivano
       per vertice dal posizionamento (`suolo`, attributo `aSuolo`); niente lettiera nella spianata di rocca e borgo;
       negli ultimi 120 m del blocco terra, lettiera e fango sfumano (l'orizzonte ha il solo colore).
       Lettiera, secondo giro (28/11/2026): alzato **solo l'estremo scuro** (0,011 → 0,018 e la chiazza più nera
       0,006 → 0,0095), il chiaro resta a 0,085. Con la luce ambiente delle ore scure quei valori finivano a 3–4 su
       255 e il sottobosco era una macchia unica; ora la chiazza nera fa 8 all'alba e 14 in pieno giorno (prima 4 e 9).
     - *Erba e felci vicine* (anticipato dal passo 5): ciuffi di 14 fili entro 32 m (griglia del mondo di 0,6 m, colore
       dal terreno sotto), felci nel sottobosco umido entro 45 m, quasi niente erba sotto gli alberi; vento nello
       shader; si rimpiccioliscono verso il limite. Ricalcolati ogni 4 m (`erbaAttorno`, deterministico).
     - *Misure* (headless): blocco di bosco (seme 570549) ~56 000 oggetti disegnati, 2,0–2,2 milioni di triangoli di
       vegetazione, 25 chiamate; partenza del seme 855588 ~16 000 oggetti, 1,2 milioni; massimo teorico 40 chiamate.
       Ridistribuzione dei livelli 3–7 ms ogni 12 m, erba vicina ~6 ms ogni 4 m: [Probabile] un piccolo scatto in
       corsa sui PC lenti; se si vede, il lavoro va spezzato tra più fotogrammi. 30 semi: esclusioni e zona comune come
       prima; posizionamento 140–220 ms.
   - *Prestazioni dopo la misura dell'utente su Pages* (seme 570549, nel bosco: **40–48 FPS senza vegetazione, 28–30
     con**, 1,9 milioni di triangoli di vegetazione). Due cause distinte: (1) la scena senza vegetazione resta sotto i
     60 FPS con soli ~380 000 triangoli: [Probabile] il costo è per pixel (terreno a colore per pixel, ~15 rumori per
     pixel; ridotti da 4 a 3 quelli della lettiera), da guardare con la sessione del generatore; (2) la vegetazione
     aggiungeva ~18 ms, soprattutto con gli alberi medi (110–450 m, ~1 milione di triangoli) e i cespugli vicini.
     Deciso con l'utente: **meno definizione a centinaia di metri, più realismo entro 50 m**. Ora alberi vicini fino a
     **60 m** e più ricchi (latifoglie 20–30 ciuffi, abeti 8–10 palchi a 16 lati), medi fino a **300 m** con 3 ciuffi o
     2 palchi semplici, lontani ridotti a un ciuffo o un cono (abete lontano senza fusto, ~5 triangoli); cespugli e
     arbusti alti dettagliati fino a 35 m e semplici fino a 160 m; sassi 100 m, canne 110, sterpi 130, massi
     dettagliati 160. Nello stesso bosco: **540 000 triangoli** di vegetazione (erano ~2,1 milioni), 22 chiamate.
   - *Età diverse* (richiesta dell'utente: «alberi troppo identici, stesse altezze»): scale da 0,4–0,45 a 1,45–1,5
     con più alberi giovani (esponente 1,4), altezza indipendente dalla larghezza (0,72–1,28).
   - *Strade* (concordato con la sessione del generatore, `distanzaStrada` in `js/mondo/strade.js`, `VEGETAZIONE.strada`):
     niente alberi, arbusti, canne e tronchi entro 2 m dal bordo della carreggiata, radi fino a 6 m; sassi e ciottoli
     non sulla carreggiata, massi e affioramenti nemmeno a 1 m; erba non sulla carreggiata, felci non entro 2 m. La
     Carta arriva a `posizionaVegetazione` (`carta`). Seme 855588, 570549, 171289, 7: nessun oggetto sulla carreggiata,
     nessun albero entro 2 m, zona comune tra blocchi identica.
   - *Terreno vario senza oggetti* (richiesta dell'utente: «meno erba e felci; colorazione varia e chiaroscuri marcati
     da vicino anche senza pendenze, senza sprecare FPS in oggetti»; poi «niente vento, non vogliamo l'iperrealismo» e
     «se l'erba è più rada allunga il raggio oltre 50 m: il bordo del cerchio si vede»). Nello shader del suolo
     (`materialeSuolo`, blocco «Vegetazione»), entro ~150 m: chiazze secche (ocra) e cupe (verde scuro) su 4–16 m e
     luminosità che oscilla di ±38 % su 4 m; **micro-rilievo finto** della normale (gobbe ~4 m, zolle ~2 m, ciuffi ~1 m)
     su prato e sottobosco: la luce del sole fa il chiaroscuro anche sul piano e cambia con l'ora (stesso schema della
     neve della sessione grafica). Lettiera con meno muschio (con il rumore a texture dominava il verde oliva). Erba
     ~4 volte più rada su una griglia di 1,1 m ma fino a **70 m** (felci 70 m, ciottoli 50 m), più chiara; fili e fronde
     con la normale che non si capovolge sul retro (prima il retro restava nero); **niente vento**.
   - *Ombre finte e piede scuro* (richiesta dell'utente: «gli oggetti sembrano staccati dal terreno, su due piani»; nel
     gioco non c'è nessuna ombra proiettata, e senza ombra l'occhio non vede il contatto). Scelta con l'utente tra tre
     strade (ombre a macchia nel terreno, piede scuro, ombre vere di Three.js entro ~40 m): le prime due, che costano
     una lettura di texture per pixel; le ombre vere restano un'opzione per dopo (secondo disegno della scena, 5–8 ms).
     In `vegetazione3d.js` (`creaOmbre`, `FORMA_OMBRA`): una texture di 1024² sul blocco (~2 m per pixel) con l'ombra di
     ogni albero, cespuglio e roccia, macchia sfumata spostata dalla parte opposta al sole e allungata col sole basso
     (fino a 4 volte l'altezza), sovrapposte con il massimo (il bosco fitto fa penombra continua); ridisegnata quando il
     sole si sposta di 5°, a pezzi di 6 000 oggetti per fotogramma su una seconda tela, poi scambiata (la prima volta
     tutta subito). Una texture di 2048² (~1 m) con il **piede**: alone scuro fisso attorno al punto di contatto. Lo
     shader del suolo (`uOmbre`, `uPiede`, `uOmbreForza` in `materialeSuolo`) scurisce il colore del massimo dei due;
     le ombre del sole si spengono di notte e con il tasto V. Più scura anche la base delle rocce e dei ciuffi d'erba.
     **Correzione (WebGL CONTEXT_LOST sul PC dell'utente, seme 570549, dopo la PR #116; segnalato dalla sessione M6):**
     le ombre erano disegnate su una tela 2D in modo «lighten», che sulla GPU copia l'immagine intera a ogni oggetto;
     con ~78 000 oggetti il fotogramma superava i 2 s e Windows resettava la GPU (in headless la tela è sul processore e
     non succedeva). Ora le ombre si calcolano in JavaScript su array di byte (ellissi sfumate, massimo), caricati come
     texture a un canale (`DataTexture` R8): nessuna operazione di tela. Il micro-rilievo del prato si ferma a 80 m
     (prima 150) e usa differenze in avanti (9 letture di texture invece di 12).
   - *Sagome degli alberi lontani e bosco oltre il blocco* (richiesta dell'utente: «uno stacco troppo netto tra la
     vegetazione della cella del cavaliere e il nulla delle celle vicine»; concordato con la sessione delle prestazioni,
     `docs/PRESTAZIONI.md` passo 4; prima misura sulla scheda dell'utente: vegetazione 4,9 ms GPU contro 4,0 di budget).
     Al caricamento si disegna dal codice un **atlante** (2048×256, 8 tessere da 256) con i modelli vicini di quercia,
     faggio, abete, pino, pioppo e albero secco; le **sagome** sono due triangoli rivolti alla camera attorno all'asse
     verticale, alpha test, luce come il terreno (`materialeSagome`). Nel blocco prendono il posto del livello lontano
     (oltre 300 m) e, negli ultimi 150 m verso il bordo, già oltre 120 m dalla camera: una sola chiamata per tutti gli
     alberi lontani (prima una per tipo). Negli **anelli dell'orizzonte** fino a 4 km (`boscoLontano` in
     `js/mondo/vegetazione.js`): stesse regole del bosco del blocco valutate su una griglia di 50 m sulla quota
     disegnata degli anelli (`quota` esposta da `creaOrizzonte`, una riga in `orizzonte.js`), cella degli alberi che
     cresce con la distanza (6 m al bordo del blocco, 12 m a 2 km: densità come 1/d²) e scala come la radice della
     cella; niente alberi in laghi e mare; una chiamata. Prima versione: seme 570549 ~137 000 sagome lontane, e la
     sessione delle prestazioni ha misurato che da sole raddoppiavano il fotogramma in headless (2190 contro 610 ms).
     **Ridotte** (obiettivo ≤ 20–30 000): raggio 3 km; oltre 1,3 km il bosco si dirada fino all'8 % a 3 km, con
     alberi più grandi a compensare (scala fino a ×2,8) perché la massa resti; cella di base 10 m. **Corretto**
     (l'utente: «gli alberi lontani sono molto grandi in proporzione»): la scala cresceva anche con la cella, ×1,3 al
     bordo e fino a ×6 a 3 km; ora le sagome lontane hanno le stesse taglie degli alberi del blocco e il bosco lontano
     si legge più rado. Seme 570549:
     ~28 000 sagome lontane (63 ms) più ~12 500 nel blocco; seme 855588: ~13 000 più ~3 400. Nessun vuoto al bordo
     del blocco. Da rimisurare (sessione delle prestazioni, poi la scheda dell'utente con `?prova`).
   - *Bosco fitto* (misura dell'utente sulla UHD 730, seme 570549 a 99937, 43289: vegetazione 10,3 ms contro 4 di
     budget; «resto» 6,2 ms, sagome del blocco 3,3 ms con 59 000 istanze): latifoglie vicine con ciuffi pieni (80
     triangoli l'uno, ~2450 ad albero) solo entro 25 m, da 25 a 60 m la stessa chioma a ciuffi semplici (20 triangoli,
     ~650 ad albero; ogni specie ha un generatore suo, quindi la forma non cambia al passaggio); sagome del blocco
     piene fino a 600 m dalla camera, poi diradate come (600/d)², la legge del bosco lontano, con cui al bordo si
     raccordano. In headless nello stesso punto: latifoglie vicine da ~333 000 a ~145 000 triangoli, sagome del
     blocco da 59 500 a 36 200, vegetazione da 792 000 a 571 000 triangoli; chiamate da 26 a 29.
   - *Scatti dopo i campi e Carta rigenerata* (misura dell'utente dopo #135–#140: «vegetazione: aggiorna» fino a
     13,5 ms alla partenza; bosco fitto 7,2 ms GPU contro 6,5): il pezzo lungo era l'erba vicina, un tipo intero in un
     fotogramma (in headless fino a 21 ms attorno alla rocca). Ora l'erba si calcola a fasce di righe (`fascia` in
     `erbaAttorno`; 32 per l'erba) e si scrive in un buffer a parte copiato alla fine; erba e ridistribuzione
     dividono un tetto unico di ~1,5 ms per fotogramma. Percorso di prova in headless: picco da 21 a ~3,2 ms. Bosco
     fitto: latifoglie medie fino a 200 m invece di 300 (poi sagome): triangoli della vegetazione da 649 000 a
     478 000, sagome +2 600; a vista uguale. Misura dell'utente dopo: partenza risolta (aggiorna al più 3,1 ms);
     bosco fitto 7,0 ms, il costo passato alle sagome (2,5 ms, 38 800, pixel sovrapposti con alpha test). Sagome del
     blocco diradate già da 300 m (prima 600) con densità (300/d)^k, k scelto perché al bordo valga il 36 % del bosco
     lontano: in headless da 38 900 a 30 800.
   - *Campi coltivati* (dopo la milestone Prestazioni; decisioni dell'utente: niente stagioni, estensione come
     proposta più «qualcosa intorno a case isolate e villaggi»): `CAMPAGNA.raggi` per tipo di luogo (rocca secondo la
     classe 0,5–2 km; dal 17/12/2026 anche villaggi 250–400 m, frazioni 180–300 m e casali 120–180 m dei siti: vedi
     «Campi del contado»). `CAMPI_COLTIVATI`: campi dove la campagna è piena, pendenza fine sotto 9–16°,
     all'asciutto, senza roccia, neve, sabbia né palude; terza componente di `aSuolo`. Lo shader del suolo (ramo che
     finisce nella cottura: nel gioco non costa) disegna strisce lungo il verso del borgo (20–55 × 70–190 m, piegate
     da un rumore su 128 m): arato con solchi, seminato, grano, fieno, maggese; orti più piccoli entro ~0,2 del raggio
     pieno; capezzagne erbose tra un appezzamento e l'altro; dove la campagna finisce si fermano appezzamenti interi.
     Nei campi niente alberi, arbusti né sassi, meno erba. Caricamento di un blocco vicino a un luogo: ~+60 ms.
     *Siepi e filari*: il disegno degli appezzamenti (`PARCELLE`) è calcolato uguale dallo shader e da
     `posizionaVegetazione`: coordinate dei campi per vertice (attributo `aCampi`, interpolato sui triangoli come la
     scheda video) e una permutazione di 256 interi (`PERM_CAMPI`, texture R8), niente rumori della scheda. Siepi sul
     40 % dei lati lunghi e sul 20 % dei corti; un quarto sono filari di alberi (pioppi, betulle o querce ogni 9 m).
     Cespugli ogni 1,7 m a 0,9 m dal confine, solo dove il campo è dipinto; lo shader dipinge sotto la siepe una
     striscia scura che da lontano, dove i cespugli non si disegnano più, la mostra. Circa 6000 cespugli in un blocco
     attorno a una rocca. *Strade* (richiesta dell'utente: i campi non tagliati a metà dalle strade, al più fino al
     margine): quarta componente di `aCampi` = lato e margine della strada; i campi finiscono 1–2 m oltre il margine
     con erba; da un lato una fascia di campi propria larga 20 m, poi riprende il disegno normale (regola che dipende
     solo dal punto: blocchi vicini uguali, verificato). Percorso di prova in headless alla partenza (una rocca):
     triangoli da 583 000 a 596–640 000, CPU della vegetazione come prima (picchi già presenti senza le siepi).
     *Muretti a secco* (`PARCELLE.muretti`): fino a 150 m oltre il limite degli orti il 60 % dei confini con la
     siepe è un muretto (tratti di 2,2 m di pietre spaccate a passo 1,7 m, alti ~1 m, diritti lungo il confine; da
     50 a 220 m un blocco semplice; oltre, una striscia di pietra nel suolo cotto), con un varco di 5 m per lato per
     passare; collisione come i tronchi caduti (tre cerchi). 300–1300 tratti in un blocco attorno a una rocca.
     *Siepi* (richieste dell'utente: «senza collegamento con il terreno, si vedono sospese»; «non attraversabili, con
     punti dove cessa e si possa passare»; «più di un punto per lato, una cosa naturale»): tipo `siepe` con un modello
     suo che scende sotto il terreno (alta ~1,8–2,2 m), collisione a cerchi da 0,75 m che si toccano (il cavaliere ci
     sbatte); aperture naturali: ogni tratto di 28 m ha col 60 % un'apertura larga 2,6–6 m in un punto a caso (anche
     nella striscia del suolo cotto). I muretti restano con un varco solo per lato. Prova: camminando verso una siepe
     il cavaliere si ferma a 0,6–1,2 m (11 su 12; il dodicesimo passa da un'apertura).
     *Fiumi* (richiesta dell'utente: «molte pietre di diverse dimensioni lungo gli argini e in mezzo al corso d'acqua,
     senza esagerare»): distanza dai soli fiumi (non laghi né mare); sulle prime due celle di riva più sassi, ciottoli
     e qualche masso (`VEGETAZIONE.fiume`); nell'alveo, dove l'acqua è fonda al più 1,2 m, pietre su una griglia di
     2,5 m (22 %, meno dove è più fonda; massi dove supera 0,45 m), alla quota scelta perché la cima affiori di
     5–40 cm (l'acqua è quasi opaca: sommerse non si vedrebbero). In un blocco con ~1,6 km di fiume: ~300 pietre
     nell'alveo e ~850 in più sulle rive. Le prove di regressione contano a parte le pietre nell'alveo.
     *Bosco ripariale* (richiesta dell'utente: «lungo i fiumi un po' più alberi, qualche tronco e rami sul bordo»):
     fascia di 4 celle (~30 m) dai fiumi con densità degli alberi fino a 0,42 (pesi 1 / 0,85 / 0,6 / 0,3 per cella),
     specie di riva (pioppi, betulle), più tronchi caduti; nuovo tipo `ramo` (rami secchi a terra, si attraversano;
     anche pochi nei boschi). Blocco arido con ~1,6 km di fiume: alberi da 482 a 809, 36 tronchi, ~600 rami.
     Bosco lontano: lungo i tracciati dei fiumi fuori dal blocco (`tracciatiFiumi`) tre file di sagome di riva per lato
     (a 4, 12, 22 m oltre la sponda, probabilità 0,85 / 0,6 / 0,3; passo che cresce con la distanza, reticolo del
     mondo): ~1700 sagome in più in un blocco con un fiume (prima 43 sagome lontane in quella zona arida).
     *Ghiaia sulle rive* (richiesta dell'utente: «un po' di ghiaia sui bordi ogni tanto», non sotto l'acqua): quarta
     componente di `aSuolo`, a chiazze su ~35 m nelle prime due celle dai fiumi, dipinta nel suolo cotto.
     *Massi erratici* (`VEGETAZIONE.erratici`): pochi massi di 4–8 m isolati nei prati (non nel bosco, nei campi,
     vicino a strade, case e terrapieni). *Alberi lungo le strade* (`stradaAlberi`): a tratti, a 2,5–5 m dal bordo,
     fuori dal bosco; poi ridotti (richiesta dell'utente: «il mondo medievale è più casuale, non un viale»): pochi
     tratti, radi, sparsi tra 2,5 e 10 m dal bordo (~50 in un blocco). Poi di nuovo aumentati (richiesta dell'utente:
     «lungo le strade attorno ai castelli non si capisce che c'è una strada; e per chilometri solo terreno e strada,
     va bene nel deserto o nella tundra, altrove aumentiamo un po', senza filari su entrambi i lati»): da 0,1 a ~3
     alberi per 100 m di strada nelle pianure nude, fino a 11 dove c'è bosco. Il tratto alberato lo decide un rumore
     su 150 m a 2 ottave con soglia sfumata (prima 260 m a 1 ottava e soglia netta: interi chilometri cadevano in un
     tratto nudo), e dentro il tratto un lato prevale (`unLato` 0,72) mentre l'altro tiene il 18 % della densità:
     la strada si legge senza sembrare piantata. Le specie si contendono la cella per peso come nel bosco (prima
     bastava `conifera > 0,6` e al freddo venivano tutte conifere). *Limite degli alberi sparsi* (`limiteSparsi`,
     −5,5…−1,5 °C attorno a `CLIMA.bosco`): il limite del bosco vale per una copertura continua, un albero solo regge
     più freddo (in Siberia i larici arrivano sotto −5 °C di media annua). Senza, nelle pianure settentrionali
     (`PIANURA_N`, media annua sotto i 5 °C) non c'era un albero pur essendoci campi di grano e un castello. Resta
     nudo sotto i ~−4 °C, vicino alla neve perenne. Nuovo campo per vertice `D.pianta`: quanto il posto regge un albero
     isolato (asciutto, in piano, niente roccia, neve, ghiaia, sabbia né tundra), usato dagli alberi delle strade.
     Oggetti: +1 % in headless. Da fare: anche con gli alberi, da 300 m la carreggiata si confonde con il grano, il
     colore del nastro della strada (`acqua.js`) è un'altra cosa da guardare.
     *Chiome e cespugli* (richiesta dell'utente: chiome «troppo arrotondate o piene, si vede che sono di un gioco»;
     arbusti «con pezzi vuoti, fatti da più elementi, non un blocco come un masso»; senza appesantire): `chiomaAMasse`,
     la chioma in 4–7 masse separate, ognuna con pochi ciuffi e un ramo dal fusto (`ramoVerso`), con vuoti da cui si
     vedono cielo e rami; stesso numero di ciuffi di prima (latifoglie, alberi di riva, livello medio con 4 masse).
     Cespugli di 4–6 ciuffi bassi su rametti, il più basso a terra. Niente foglie con alpha test (costose sulla
     scheda di riferimento). Poi, su richiesta dell'utente («rami e foglie mischiati anche più in basso, buchi che fanno
     vedere i rami anche in alto; non un disegno da bambini»): latifoglie e alberi di riva `ramificato`: fusto corto, una
     cima che prosegue, 5–6 rami principali da altezze diverse con 2 rametti l'uno; foglie in gruppi di 2 ciuffi piccoli
     lungo i rami, sulle punte e lungo la cima, a tutte le altezze. Livelli: pieni entro 18 m, ciuffi semplici fino a
     50 m, medio (3 masse) fino a 200 m, poi sagome (rifatte dai modelli nuovi). Rami (richiesta dell'utente: «troppo
     fuori dal tronco, cadrebbero; tutti lunghi uguali e con le stesse angolazioni»): 35–75° sull'orizzontale, due
     tratti con il secondo che piega in su, lunghezze 45–115 %, direzioni irregolari, 1–3 rametti, punte coperte di
     foglie; più foglie lungo i rami nel bosco («troppi buchi»). Ciuffi a *schegge* («niente marshmallow di verde,
     senza arrivare alle foglie singole»): ogni ciuffo è un grappolo di tetraedri appiattiti orientati a caso (12 da
     vicino, 5–6 più lontano e nel livello medio), luce secondo l'inviluppo dell'intera chioma; anche i cespugli.
     Correzioni successive dell'utente: con le sole schegge «sembrano alberi spogli» e poi «torna un po' alle
     rotondità»: ogni ciuffo ha un *nucleo* tondeggiante (icosaedro deformato; ottaedro nel livello medio) e poche
     schegge piccole di frangia (4 entro 18 m, 1 fino a 50 m, 2 nel medio), forme miste tetraedri/ottaedri; rami più
     corti (−30 %) e ciuffi più grandi, chiome compatte. Tronco («stuzzicadenti dritto da base a cima», «troncato in
     cima»): sopra il fusto si divide in 2–3 cime storte (quercia e castagno 3, faggio 2, riva 1) che si assottigliano
     fino a 2–3 cm e finiscono dentro l'ultimo ciuffo; ramo e rametti finiscono a 1–2 cm; nel livello medio il fusto
     sale dentro la chioma assottigliandosi. Spessore del tronco proporzionato all'altezza dell'istanza (larghezza =
     altezza ±15 %, prima indipendenti). Cespugli: ciuffi ravvicinati e uno al centro.
     Tronco e rami curvi («stuzzicadenti incastrati»): `ramoCurvo`, tubo lungo una curva Catmull-Rom che si assottiglia;
     tronco con l'asse un po' storto, cime, rami e rametti in un pezzo solo con piccole pieghe a caso (`piega`); 3–6
     tratti entro 18 m, 2–4 fino a 50 m.
     Livelli medi coerenti con i vicini («pali con ciuffi di cespuglio in cima», vista dall'alto oltre i 50 m): la
     latifoglia media (50–200 m) aveva il verde a 5,8–13,8 m contro 2,3–9,5 del modello vicino, in 3 masse staccate;
     ora 7 ottaedri che si toccano alla stessa altezza e larghezza (~64 triangoli come prima; `chioma` con `leggero` e
     senza schegge). Pioppo di riva: cima corta e 8 rami ripidi (prima una cima nuda di ~9 m), medio con il verde da
     ~3 m. Pino domestico rifatto (`pinoDomestico`): fusto storto che si apre in 2–3 branche, ombrello largo e piatto
     con un gruppo di ciuffi su ogni branca e uno al centro (~1150 triangoli vicino, ~100 medio). Bosco fitto invariato
     (763 000 contro 769 000 triangoli in headless, con le fasce di passaggio).
     Cime senza ciuffi staccati (richiesta dell'utente: in punta ai pioppi e ai faggi un ciuffo chiaro sopra un tratto
     di ramo nudo, ripetuto su ogni albero uguale): foglie lungo tutta la cima (metà del primo tratto, piega, metà del
     secondo solo entro 18 m, punta) con l'ultimo ciuffo centrato un po' sotto la punta; cime più corte (faggio 5,2 m,
     pioppo 3 m). Bosco fitto: 568 000 triangoli contro 553 000.
     Bosco fitto in headless: ~550 000 triangoli (prima delle chiome nuove 458 000): da misurare sulla scheda.
     *Bosco fitto: meno triangoli, tronchi veri* (misura dell'utente nel bosco fitto: vegetazione 7,7 ms su 6,5 di
     budget, e il peso sta in «veg. resto», cioè la geometria). Quattro cose insieme.
     **Livello ricco delle latifoglie da 50 a 35 m**: fra 18 e 50 m c'erano 119 piante per 215 512 triangoli, un terzo
     di tutta la vegetazione; a 35 m l'albero sullo schermo è un terzo di quello vicino e il livello medio regge.
     Vegetazione da 626 934 a 529 260 triangoli (−15,6 %), scena −9,6 %, nessuna chiamata di disegno in più.
     **Tronchi più sottili** (richiesta dell'utente, ribadita: «troppo grossi alla base, sproporzionati rispetto
     all'altezza»): la quercia aveva raggio di base 0,46 m, cioè 92 cm di diametro per 10–11 m d'altezza, rapporto
     1 : 12, e i rami principali erano più grossi del tronco (r0 0,5 contro 0,46); ora base 0,19–0,24 m e rami ~0,6
     della base, su tutte le specie, sui livelli medi e sui raggi di collisione (latifoglia 0,42 → 0,27: prima si
     entrava nella corteccia).
     **Taglie molto più varie** (richiesta dell'utente: «sembrano ancora quasi tutti uguali»): `TAGLIE` e
     `misureAlbero(v)`, una sola definizione per le matrici delle istanze e per le collisioni. L'altezza va da 0,52 a
     1,54 del modello (prima 0,72–1,28) con una curva che lascia molti alberi giovani e pochi grandi, e la larghezza
     cresce **più in fretta** dell'altezza (`allometria` 1,3): come in natura un albero vecchio è sproporzionatamente
     più grosso, non solo più alto. Con la scala dell'istanza un bosco va da arbusti di 3 m a querce di oltre 20.
     **Piede del tronco** (richieste dell'utente, con foto: «la base finisce lineare come uno stuzzicadenti»; poi
     «troppo poco, sembrano rinforzi meccanici»; poi «sembrano pezzi grafici aggiunti, non si può fare direttamente il
     tronco che si modifica?»). Non è un pezzo a parte ma una **deformazione del tronco già costruito**, `piedeTronco`:
     stessa maglia, nessuna giunzione. Un rigonfiamento dolce negli ultimi 1,1–1,9 m (`gonfia`, esponente `curva`) e
     4–6 *costole* che escono nell'ultima frazione (`piede`), si allungano fino a 1,5–2,3 volte e nascono interrate
     (il tronco comincia a −0,5 m). Specie diverse, piede diverso: quercia e castagno larghi, faggio e pioppo sobri.
     Una versione con creste molto più marcate (sporgenza 3,4, 16 lati) è stata provata e scartata dall'utente, «le
     basi degli alberi troppo segmentate»: il rigonfiamento porta il grosso della forma, le costole la sporcano
     quanto basta. Perché il profilo non esca come un cono dritto servono anelli fitti alla base: `ramoCurvo` ha un parametro
     `verso` che li ridistribuisce (prima un fusto di 4,7 m aveva un anello ogni 1,6 m) e `fusto` un `segmentiY` con la
     stessa curva. ~+20 mila triangoli nel bosco fitto, solo nei livelli vicini.
     *La variante è la specie* (richiesta dell'utente: «da una certa distanza vedo una forma di albero, arbusto e altro,
     poi avvicinandomi la forma si stravolge del tutto e rende incoerente quello che vedo attorno»; proposta sua di una
     figura standard per tipo a ogni distanza). Ogni istanza sceglie la variante una volta sola (`varia`) e la ritrova
     a ogni livello con `floor(varia · numero di varianti del livello)`: ma i livelli avevano numeri diversi di
     varianti (latifoglia 3 vicine, 2 medie, 2 sagome; conifera 2 e 1; pino 2 e 1; cespuglio 2 e 1; masso 3 e 1), quindi
     un castagno a 200 m era la forma generica n° 1 e avvicinandosi diventava un'altra pianta. Non era un salto di
     dettaglio ma di identità. Ora ogni livello ha una forma per specie, costruita dalle misure di quella vicina:
     `latMedio(a, b, y, corteccia, foglia)` per quercia, faggio (corteccia e foglie chiare) e castagno, `abeteMedio
     (largo, alto)` per i due abeti, `pinoDomestico(seme, 0)` per i due pini, due cespugli medi, tre massi lontani.
     Verde misurato, vicino contro medio: quercia 3,0–8,4 m r 3,2 contro 2,7–8,2 r 3,4; faggio 2,7–9,3 r 2,9 contro
     2,6–9,0 r 3,3; castagno 2,5–8,1 r 3,6 contro 2,7–8,3 r 3,7. Sagome: una tessera per specie (`SAGOME` cresce in coda
     con `latifogliaCastagno` e `coniferaSlanciata`, l'atlante usa 8 tessere su 8; `SAGOME_LATIFOGLIA` e
     `SAGOME_CONIFERA` le scelgono anche negli anelli dell'orizzonte). Un livello può avere o tante varianti quante il
     vicino, o una sola condivisa (forma più povera ma identità ferma): `controllaVarianti` lo verifica al caricamento e
     scrive un errore in console se qualcuno rompe la regola. Costo nel bosco fitto del percorso di prova (headless):
     chiamate di disegno della vegetazione 28 → 32 (budget 35; +6 nel caso peggiore, con anche conifere e pini in vista),
     triangoli 1 014 596 → 1 015 516 (+0,1 %), nessun triangolo in più per istanza.
     *Fondi, carrarecce e case collegate* (richiesta dell'utente: vista dall'alto «più organizzata», niente texture
     sovrapposte a casaccio e sfumate; confini così numerosi vogliono o una stradina o siepi e muretti; orti attorno al
     castello troppo fitti; doppia riga parallela alla strada). L'unità è il *fondo*, come nella campagna medievale:
     largo una banda (110 m) e lungo 130–220 m, diviso per il lungo in 2–4 strisce di colture diverse separate solo da
     un solco (niente erba tra le strisce); in testa una capezzagna erbosa; sul bordo di ~60 % delle bande una
     carrareccia di terra (due carreggiate con l'erba nel mezzo), la rete che arriva alle strade. Ogni fondo è campo,
     orto o incolto (`tipoFondo`, uguale in `vegetazione.js` e nello shader): orti solo in qualche fondo vicino al
     luogo (fino a ~0,5–1,4 raggi degli orti), in aiuole di ~24 × 16 m con vialetti di terra e chiusi da muretti;
     incolti (pascolo con più cespugli, alberi e sassi) 4–16 % dei fondi, anche a gruppi di 2 × 2. Dove la campagna
     finisce si fermano fondi interi: un fondo è coltivato se in 4 × 3 punti la campagna (quanta, in piano,
     all'asciutto) c'è sempre e in media supera la sua soglia; la tabella dei fondi del blocco (`pos.fondi`, 64 × 64)
     va allo shader come texture `uFondi` (il campo per vertice toglie solo acqua, rive e terrapieni). Siepi, filari e
     muretti solo sui bordi dei fondi (lato lungo dopo la carrareccia, lato in testa), muretti vicino al luogo e alle
     case: in headless le siepi oggetto sono circa la metà di prima. Strade: un solo disegno dai due lati, i campi
     finiscono al margine con erba (prima ogni lato aveva appezzamenti suoi e restava una riga parallela alla strada).
     Case isolate: ognuna si sposta di traverso accanto alla carrareccia più vicina (`CASE_CAMPAGNA.lato`, al più
     `sposta` m), che passa sul bordo dell'aia: ogni casa ha il suo accesso. Attorno: aia di terra battuta marrone a
     chiazze (fino a ~18 m), poi un orto compatto (gruppi di 2 × 2 aiuole di 12 × 9 m) a ridosso. Oggetti nei blocchi
     con campagna in headless: circa come prima di queste modifiche (+10 % rispetto a prima degli incolti).
     *Case fuori dal borgo* (richiesta dell'utente: case isolate o a gruppetti di 2–3 in mezzo o a lato dei campi):
     `CASE_CAMPAGNA` / `caseCampagna(carta)`, siti deterministici per Carta (4–9 gruppi per rocca secondo la classe,
     tra gli orti e il limite dei campi pieni, in piano, all'asciutto, lontano dai terrapieni e tra loro, orientati
     come i campi, accanto a una carrareccia); nel blocco si scartano quelli che la strada fine tocca. Attorno: aia
     libera (12–20 m), poi orto; muretti sui bordi dei fondi vicini. Gli edifici li disegna chi fa le case (M7, passo 5): `pos.case` ha posizione e verso.
     Da fare: i campi negli anelli dell'orizzonte (ora solo nel blocco).
   - *A pezzi* (passo 9 di M7, blocco che segue il cavaliere): `posizionaVegetazioneAPezzi(o, budget)`,
     `boscoLontanoAPezzi(…, budget)`, `creaVegetazioneAPezzi(pos, terrain, renderer, budget)` e, sull'oggetto,
     `aggiungiLontanoAPezzi(…, budget)` e `preparaOmbre(dir, budget)`: generatori che fanno `yield` ogni ~`budget` ms
     (2,5) e alla fine restituiscono lo stesso risultato delle versioni intere (che ora li eseguono fino in fondo;
     verificato uguale, oggetto per oggetto). Modelli, atlante delle sagome e volumi della visuale si fanno una volta
     sola e si condividono tra i blocchi (`userData.condivisa`: chi libera un blocco non ne chiama dispose). In
     headless: pezzi ≤ ~4–5 ms; costruzione 3D da ~360 a ~95 ms (modelli già fatti).
   - *Scatti*: la ridistribuzione delle istanze (ogni 12 m) si fa a pezzi, al più ~1,5 ms per fotogramma, e mai nel
     fotogramma in cui si rifà l'erba vicina; erba, felci e ciottoli si rifanno uno per fotogramma. In headless nel
     bosco fitto, camminando 200 m: costo peggiore di un fotogramma da ~11 a ~5–6 ms (resta il calcolo dell'erba).
   - *Collisioni (passo 3)*: tronchi, massi, affioramenti, tronchi caduti (tre cerchi) e sassi di scala ≥ 1,1 come
     cerchi in una griglia di 16 m, ostacolo per il cavaliere come le mura (`spingiFuori`). Prova: correndo contro un
     tronco il cavaliere si ferma a 0,6–0,8 m dal centro e ci scivola attorno.
   - *Elementi che mancavano* (proposti all'utente, primi passi): **campagna attorno a rocche e borghi** (bosco
     disboscato al 92 % entro 0,7–1,6 km dal luogo, bordo irregolare ±300 m, il triplo degli alberi isolati; anche nel
     bosco lontano; seme 570549 da 78 000 a 45 000 oggetti); **margine del bosco** con alberi più giovani e bassi
     (fino a −35 %); **legno morto** (5 % di alberi secchi anche nei boschi); **rive** con ghiaia e sassi. Da fare: campi,
     orti, siepi e muretti (shader del suolo e luoghi, con le sessioni M1, M6 e M7), alvei con ghiaia nell'acqua,
     fiori, biomi meno curati (palude, tundra, deserto); le cose della campagna con la milestone dei luoghi.
   - *Suolo della campagna* (segnalato dalla sessione delle prestazioni: macchie scure dove il bosco è stato
     diradato): il colore del terreno (`coloreMondo`) dipingeva il verde cupo del bosco dalla copertura anche dove
     gli alberi non ci sono più → nella campagna (`campagnaMondo`) il bosco passa al colore del prato (~13 ms in più
     per blocco vicino a un luogo, solo al caricamento). La lettiera (`aSuolo`) segue gli alberi davvero piantati
     (chiome sfocate su 3×3 vertici) e non solo la copertura: nel bosco fitto resta quasi uguale (media da 0,94 a
     0,91), attorno alla rocca del seme 570549 i vertici con lettiera > 0,3 scendono da 14 500 a 3 500.
3. **Collisioni.** Tronchi, massi e affioramenti come ostacoli a griglia. *Prova:* si attraversa un bosco fitto
   scivolando tra i tronchi senza incastrarsi; la camera resta usabile nel bosco.
4. **Arbusti e rocce.** Cespugli (macchia, margini, sottobosco), arbusti d'alta quota, sassi, massi, affioramenti
   e ghiaioni ai piedi delle pareti. *Prova:* in montagna e in collina sassi e massi stanno dove il terreno è
   dipinto di roccia o ghiaione; FPS invariati.
5. **Erba vicina.** Ciuffi entro 40–60 m che seguono il cavaliere, colore dal terreno sotto, vento, dissolvenza per
   scala al limite. *Prova:* camminando non si vede il bordo dell'erba che avanza; FPS invariati.
6. **Varietà per bioma e clima.** Pino e macchia del sud, steppa e deserto radi, conifere basse al limite degli
   alberi, palude (canne, alberi secchi), rive (alberi di riva, canne), alberi isolati, fiori, felci, tronchi
   caduti. *Prova:* su 3–4 semi, scene in pianura, collina, bosco, montagna, sud arido, nord freddo e lungo un
   fiume si distinguono a colpo d'occhio.
7. **Rifiniture** (stagioni rinviate, ombre dopo: decisioni 4 e 6). Vento, toni per istanza, resa delle chiome
   dopo il giudizio dell'utente al passo 2; bordo del blocco non affrontato (decisione 9). *Prova:* FPS invariati.
8. **Misure e chiusura.** Caso peggiore (bosco fitto in collina accanto alla rocca di partenza, dopo il merge di
   M7) di giorno e di notte; verifica su 30 semi delle esclusioni; aggiornare «Stile visivo» in testa al documento.
   *Prova:* 60 FPS su PC medio dell'utente su Pages; vegetazione ≤ 40 chiamate.

### Accettazione

Nelle Scene del mondo generato il bosco dipinto è un bosco vero, con radure, margini radi e sottobosco; macchia,
rocce, massi e ghiaioni stanno dove il colore li indica; erba vicina al cavaliere; tipi diversi per bioma, quota e
clima; niente oggetti in acqua, negli alvei, sulle pareti, sui terrapieni di rocca e borgo; si cammina nel bosco
senza attraversare i tronchi e senza incastrarsi; due blocchi vicini hanno gli stessi oggetti nella zona comune;
60 FPS su PC medio; vegetazione ≤ 40 chiamate di disegno; F3 mostra istanze, chiamate e tempo di costruzione;
Carta e `VERSIONE_GENERATORE` invariate.

### Rischi e incertezze

- [Probabile] Il rischio maggiore sono le **prestazioni nel bosco fitto**: decine di migliaia di alberi lontani più
  le istanze vicine, sommati al borgo di M7 (80 chiamate). In headless il rendering è software e non fa testo: la
  misura vera è dell'utente su Pages. Ripiego: alberi lontani più radi (si vede solo la sagoma del bosco) o una
  distanza più corta per il livello lontano.
- [Probabile] Lo **stacco al bordo del blocco** (punto 8) con la nebbia dai 10 km.
- [Probabile] Con le sole primitive un albero resta riconoscibile ma stilizzato; la resa vera si giudica al passo 2
  (le regole per eventuali apporti esterni sono già scritte in M4 e richiedono di cambiare la regola 6).
- [Ipotesi] Il bosco fitto rende difficile orientarsi e inquadrare il cavaliere (camera); rimedio: radure e
  sentieri naturali più frequenti, chiome trasparenti vicino alla camera.
- [Certo] Lavorando in parallelo a M7, `main.js` e `terrain.js` saranno toccati da entrambe le sessioni: conflitti
  al merge probabili ma piccoli (agganci). Si fa il merge di `main` prima di ogni PR.
- [Probabile] Se la griglia del blocco non si allinea al mondo (domanda 8), al cambio di blocco qualche oggetto
  vicino a una soglia (riva, 48°, bordo di un terrapieno) può comparire o sparire.

### Decisioni prese con l'utente (novembre 2026)

1. **File nuovi approvati:** `js/mondo/vegetazione.js` (posizionamento, senza grafica) e `js/3d/vegetazione3d.js`
   (mesh); la copertura (bosco, radure, roccia, neve) si sposta da `coloreMondo` in `coperturaMondo`, condivisa.
2. **Quota degli oggetti dalla mesh del blocco**; le decisioni sulle grandezze del mondo (campionate sui vertici
   del blocco, che stanno su punti fissi del mondo).
3. **Tavullia: profilo fisso di collina temperata** (bosco e roccia dove il suo colore li dipinge).
4. **Stagioni rinviate** (il passo 7 resta per le rifiniture).
5. **Collisioni**: tronchi, massi, affioramenti e sassi grandi; sassi piccoli, arbusti ed erba si attraversano.
6. **Ombre della vegetazione: dopo.**
7. **Spianata attorno alle mura: non fondamentale**; resta un parametro (`VEGETAZIONE.spianata`, 20 m).
8. **Griglia del blocco allineata al mondo: fatta qui** (`centroBlocco` in `scena.js`).
9. **Bordo del blocco** (stacco tra gli ultimi alberi e il colore piatto dell'orizzonte): **non affrontato**, si
   vedrà più avanti.

### Mosaico di boschi e prati (dicembre 2026)

Riferimento dell'utente: la piana del fiume Serrano (Patagonia), un mosaico di prati gialli e boschi scuri a macchie
di 0,2–1 km con bordi netti. **Prima** (diagnosi in Node su 10 finestre di 8×8 km per ciascuno dei semi 570549, 12345
e 777): bosco e prato erano masse di diversi km (il bosco del bioma della Carta, a grumi di ~14 km), con macchie di
0,2–1 km quasi assenti (8–30 ogni 640 km²), radure a buchi di ~80 m e bordi sfumati su 53–99 m.

**Ora** (`COPERTURA.mosaico` in `js/mondo/vegetazione.js`): `coperturaMondo` dà una quota di bosco voluta, liscia sul
km (0,86 nel bioma foresta, 0,12–0,42 fuori secondo l'umidità, più i versanti di collina), e una macchia netta
(`selva`) dove un rumore deformato su 500 m supera la soglia di quella quota (`SOGLIE_MOSAICO`, misurate). Il bordo
è largo ~15 m, con una frangia di cespugli (mantello, `margine`). Alberi (`forestaPunto`), colore del suolo
(`coloreMondo`), bosco lontano e Carta leggono la stessa `selva`. Oltre 150 m per campione (anelli lontani, Carta
non zoomata) si usa la quota media, per evitare l'effetto sale e pepe. Niente mosaico in palude, sabbia e neve
perenne, né sopra il limite degli alberi. La Carta generata non cambia (`VERSIONE_GENERATORE` resta uguale).

Bordo più morbido (utente, 22/12/2026: «i cambi di terreno non dovrebbero essere così netti sia nella gradazione che
nelle linee»): il confine fra le celle è spostato di ±28 m da un rumore su 110 m (`frastaglia`), così non è più a tratti
dritti; colore e alberi passano dal bosco al prato su ~52 m invece di 16 (`netto` 8 → 26), con il mantello di cespugli
fino a 46 m (`margine`, prima 22). Node, seme 570549, 100 000 punti ogni 2 m: punti di bordo 827 → 2 140, salti oltre
0,25 fra due punti vicini 62 → 59 (nessuno scalino nuovo).

Prati secchi (`COPERTURA.prati`): l'umidità del suolo dipende da clima, dossi (quota sopra la Carta liscia),
pendenza, acqua dolce vicina e rumore su 300 m. Sotto `soglia` il prato vira al giallo paglia. Con `soglia` 0,42 sono
gialli ~30 % dei prati nelle zone temperate umide, 60–75 % nei mondi secchi. Le stagioni restano ferme in primavera:
il giallo non dipende dalla stagione.

| seme | bosco in piano prima → ora | in collina | corde del bosco (mediana) | corde del prato (mediana) |
|---|---|---|---|---|
| 570549 | 31 → 28 % | 59 → 54 % | 720 → 480 m | 80 → 120 m |
| 12345 | 63 → 58 % | 50 → 49 % | 760 → 360 m | 80 → 140 m |
| 777 | 46 → 47 % | 39 → 40 % | 720 → 240 m | 80 → 180 m |

Oggetti, seme 570549 (Node: blocco e bosco lontano):
- Bosco fitto (99937,43289): alberi del blocco 64.471 → 58.887; sagome lontane 33.503 → 30.301.
- Pianura aperta (62000,62000), dove il mosaico aggiunge di più: alberi 19.601 → 42.223; sagome 9.614 → 14.382.
  Resta comunque sotto il bosco fitto.
- Altri 2 punti: alberi −2/−12 %, sagome −9/−11 %.
- Arbusti +5–18 % (mantello).
- Copertura: +13–19 ms per blocco nel lavoratore, senza scatti.

[Probabile] Chiamate di disegno invariate. Il costo della vegetazione dovrebbe scendere o restare uguale nel bosco
fitto e salire nelle pianure aperte. Va misurato con `?seme=570549&prova` e F4.

**Revisione (01/12/2026).** L'utente, sulla Carta a zoom medio: «forzare le radure piccole in mezzo ai boschi crea
troppa uniformità: meglio non generare quelle piccole e tornare un po' più verso agglomerati di boschi e radure che si
alternano». Interventi:
- **Zone ampie.** Un rumore su 4 km sposta la quota di bosco di circa ±0,23 per deviazione e la spinge verso 0 o 1.
  Risultato: boschi compatti di qualche km e zone aperte.
- **Celle.** Il mondo è diviso in celle irregolari di circa 300 m (Voronoi piegato). Ogni cella è tutta bosco o tutta
  prato, decisa dalla quota e dal rumore nel suo centro. Nessuna macchia è più piccola di una cella.
- **Quota liscia.** La quota viene solo da dati lisci della Carta: bioma bilineare senza confini spostati, pendenza
  della Carta su ±200 m, temperatura dalla quota della Carta. Prima la pendenza di zona (~60 m) e il limite degli
  alberi sulla quota fine sbriciolavano le macchie.
- **Rumore locale.** Il rumore che decide le macchie dentro le zone ora è su 800 m a 2 ottave, senza frangia fine.
- **Costo.** Lo stato delle celle è ricordato: la copertura costa ~90 ms per blocco, contro ~100 della prima versione.

Misure con lo stesso script, 10 finestre di 8×8 km per seme. Macchie interne alla finestra (√area):

| seme | bosco < 200 m | prato < 200 m | corde del bosco: mediana / pesata | corde del prato: mediana / pesata | bosco in piano / collina |
|---|---|---|---|---|---|
| 570549 | 2 (prima ~350) | 16* (prima ~1.000) | 600 m / 2,2 km | 380 m / 1,4 km | 27 % / 52 % |
| 12345 | 0 | 1 | 560 m / 2,5 km | 420 m / 1,8 km | 57 % / 51 % |
| 777 | 0 | 6* | 520 m / 2,6 km | 520 m / 2,3 km | 46 % / 37 % |

\* Sono di due tipi: schegge di 1–7 punti (20–50 m) agli incroci di tre celle, sulla griglia di misura da 20 m, e
ritagli di prato contro la costa.

Oggetti nel seme 570549, prima e dopo la revisione:
- Bosco fitto (99937,43289): alberi 56.038 → 59.035.
- Bosco compatto (80000,70000): alberi 55.954 → 63.612.
- Pianura (62000,62000): ora zona aperta, alberi 42.223 → 18.589.
- Prati e boschetti (30000,30000): invariati.

Sagome lontane: al massimo 30.558, nel bosco fitto (prima di #363 erano 33.503). Il caso peggiore degli alberi del blocco
è ora il bosco compatto con 63.612, quasi quanto il bosco fitto prima di #363 (64.471).

**Seconda revisione (01/12/2026).** Correzione dell'utente: il difetto è lo stesso mosaico bosco-radura, nella stessa
proporzione, su tutta la mappa. Servono paesaggi distinti:
- piane aperte con qualche boschetto;
- boschi grandi e compatti con poche radure vere (100–400 m), che sono anche posti per case, villaggi e luoghi.

Interventi:
- **Zone.** La tendenza della Carta più un rumore su 12 km (blob di ~3–10 km) sceglie la zona, con un passaggio
  stretto: piana (quota 0,08) o bosco grande (quota 0,9) (`COPERTURA.mosaico.zone`).
- **Celle nelle zone estreme.** Sono bosco o prato a caso: radure e boschetti isolati di una cella (~300 m), a volte
  due o tre unite. Solo sui passaggi le celle si uniscono in macchie col rumore locale.

Misure con `zone.mjs`: quadrati di 5 km con almeno il 60 % di terra, quota di bosco vista (alberi veri: con limite
degli alberi, roccia e campagna).

| seme | quadrati < 0,2 / 0,2–0,7 / ≥ 0,7, prima di #363 | ora | bosco sulla terra, prima di #363 → ora |
|---|---|---|---|
| 570549 | 204 / 80 / 110 | 193 / 93 / 109 | 34,6 → 34,7 % |
| 12345 | 302 / 44 / 56 | 286 / 61 / 54 | 18,3 → 21,1 % |
| 777 | 246 / 61 / 90 | 244 / 68 / 86 | 27,6 → 27,1 % |

- **Quadrati intermedi.** Sono soprattutto quadrati a cavallo del confine fra due zone. Con zone di 3–10 km
  (richiesta) un quadrato di 5 km su quattro circa ci cade per geometria. Con il rumore su 8 km erano ~100 per seme.
- **Radure nei boschi grandi** (12 quadrati ≥ 0,7, 300 km², seme 570549): 188, cioè 0,63 per km².
  - 4 sotto 100 m;
  - 146 tra 100 e 400 m;
  - 38 oltre 400 m (due o tre celle unite).

  Prima di #363 erano 4,6 per km² (893 sotto 100 m); con #363, 3,8 per km². Negli altri semi 0,60–0,62 per km².
- **Oggetti** (seme 570549, alberi del blocco, #363 → ora):

  | punto | #363 | ora |
  |---|---|---|
  | bosco fitto | 56.038 | 58.377 |
  | bosco compatto (80000,70000) | 55.954 | 60.013 |
  | passaggio (80000,32000) | 38.367 | 61.610 |
  | piana (62000,62000) | 42.223 | 25.994 |

  Il massimo resta sotto il bosco fitto di prima di #363 (64.471). Sagome lontane al massimo 29.646.
- **Copertura:** ~140 ms per blocco nel lavoratore.
- **Radure attorno ai siti** (deciso con la cardine): i siti restano dove sono. Attorno a ogni sito che cade nel
  bosco la vegetazione apre una radura di raggio `60 + 2,5 × raggioSito` (capanna ~95 m, villaggio ~270 m), con bordo
  irregolare e mantello (`COPERTURA.radureSiti`). Seme 570549: 502 siti nel bosco, tutti con la radura. La Carta
  generata non cambia.

**Terza revisione (01/12/2026).** Sulla Carta l'utente vedeva ancora una scacchiera fitta di macchie di 300–800 m:
«le chiazze di radura e bosco vanno ancora allargate e diminuite di numero, non di proporzione di terreno». La causa
erano le celle singole scelte a caso nelle zone estreme. Ora ogni cella segue un rumore largo (2,2 km, deformato di
500 m su 1,2 km): le macchie sono di 0,5–2 km, e nelle zone estreme passano solo i suoi picchi.

Misure (seme 570549):

| misura | prima (#370) | ora |
|---|---|---|
| macchie del mosaico interne alle finestre (10 × 64 km²) | 295 | 63 |
| radure nei boschi grandi (300 km²), compresi i siti | 0,59 per km² | 0,16 per km² |
| boschetti nelle piane (300 km², ≥ 150 m) | 0,05 per km², mediana 271 m | 0,02 per km², mediana 551 m |
| bosco sulla terra | 34,4 % | 34,5 % |

- **Radure nei boschi grandi.** Ora sono quasi tutte quelle attorno ai siti (150–300 m). Quelle del mosaico sono
  19 su 300 km², di cui 7 oltre i 500 m.
- **Corde del bosco** (mediana / pesata): da 680 m / 2,3 km a 840 m / 3,4 km.

Alberi del blocco:
- passaggio 80000,32000: 61.163 → 68.295, il nuovo massimo, il 6 % sopra il bosco fitto di prima di #363 (64.471);
- bosco compatto 80000,70000: 59.642 → 51.093;
- bosco fitto 99937,43289: 58.377 → 30.160 (ora c'è una radura: il percorso `?prova` parte lì e cambia);
- pianura 62000,62000: 25.777 → 21.553.

Sagome lontane al massimo 29.449.

### Alberi delle paludi (dicembre 2026)

Richiesta dell'utente: paludi meno spoglie. Ci vogliono gruppi di alberi palustri, canneti al bordo dell'acqua e
niente conifere. Regole (`VEGETAZIONE.palude`):
- **Alberi palustri** (sagoma di riva: salici, ontani) a gruppi su ~110 m, più fitti lungo i margini della palude.
- **Acqua bassa.** Gli alberi stanno anche nell'acqua fino a 15 cm (dossi del fondo colmato). L'acqua più fonda
  conta come acqua: lì niente alberi.
- **Canneti** nell'acqua fino a 35 cm e sulla riva delle chiazze.
- **Niente conifere né pini**; poco legno morto.
- **Pochi sassi** nel fango.

Prima le chiazze non contavano come acqua: gli alberi, quasi tutti conifere, nascevano anche dentro l'acqua.

Palude più grande del seme 570549 (blocco 35276,32104: 2,0 km² di palude, 62 % a chiazze), oggetti per km² di palude:

| oggetto | prima | ora |
|---|---|---|
| alberi | 900 (conifere 616, secchi 283) | 1.755 (salici e ontani 1.750) |
| canne | 11.179 | 18.409 |
| sassi | 2.703 | 1.130 |

Alberi dell'intero blocco: 9.175 → 14.078.
**Bordi delle paludi (dicembre 2026).** L'utente ha segnalato un bordo dritto, lungo un lato intero, fra palude e prato.
La causa era il bioma PALUDE della cella da 1 km della Carta, che entrava nel colore e nella vegetazione a quadrati.
Ora, dove ci sono le paludi fini (`carta.paludi`), la cella PALUDE vale come pianura: la palude la dice solo
`pesoPalude`, con il suo margine irregolare. Nel seme 570549, prima, il 64 % dell'area delle celle PALUDE era colorato
da palude senza esserlo; ora lo 0 %.

### Massi e pendenza (dicembre 2026)

Segnalazione dell'utente: «il pendio è molto inclinato e ci sono massi enormi che in teoria non riuscirebbero a rimanere
in pendenza e franerebbero». Causa: la regola delle frane metteva massi più grandi e più fitti proprio sui pendii di
22–38°.

Ora (`VEGETAZIONE.massiPendenza`), secondo la pendenza fine del terreno:
- tra 18° e 34° la scala dei massi cala fino a ¼ e il loro numero fino a 0,3 volte;
- oltre 40° non ci sono massi;
- restano sassi, rupi e guglie;
- i massi grandi restano in piano e ai piedi dei pendii.

Misure sul seme 570549, 5 blocchi di montagna. Massi «grandi» = scala > 3.

| pendenza | massi prima → ora | grandi prima → ora | scala massima prima → ora |
|---|---|---|---|
| 0–20° | 2.616 → 2.607 | 141 → 140 | 4,7 → 4,7 |
| 20–30° | 1.242 → 818 | 108 → 6 | 5,3 → 3,5 |
| 30–38° | 2.489 → 757 | 387 → 0 | 7,4 → 1,9 |
| oltre 38° | 7.281 → 346 | 1.140 → 2 | 7,4 → 6,8 |

I casi oltre 38° che restano dipendono dal modo di misurare (pendenza del vertice, non del triangolo). Sono oggetti
del blocco: la Carta non cambia.


**Massi al piede delle pareti.** Segnalazione dell'utente: «massi sì su terreni rocciosi e pendii ripidi, ma alla base
del rilievo improvviso, non lungo la parete verticale». Causa: sotto le rupi e le guglie 3D il terreno, campionato a
7,8 m, ha meno di 40° di pendenza, e la regola dei massi li metteva a metà parete.

Ora (`VEGETAZIONE.ghiaione`) un masso vicino a una parete (D.rupe, allargata di un vertice) che sta più di 1 m sopra il
piede scende al piede e oltre:
- a 2–15 m, più fitti vicino alla parete, spesso con un secondo masso più piccolo;
- il 15 % rotola a 15–30 m ed è più grande;
- se cade su un altro gradino riprova più vicino al piede;
- pochi restano sul pendio (precisazione dell'utente: ~10–15 %), più piccoli, su cenge e pendii sotto 38° fuori
  dalla faccia della parete;
- anche al piede e sulle cenge la scala cala con la pendenza.

Altra richiesta dell'utente: «ne servono abbastanza anche su pendii meno ripidi, a caso, una parte molto minoritaria».
Fra 18° e 34° i massi ora calano fino a 0,5 volte nel numero (prima 0,3) e a 0,4 volte nella scala (prima 0,25). Nei
5 blocchi di montagna, massi sui pendii di 20–30°: 808 → 1.076 (grandi 6 → 13); di 30–38°: 738 → 1.681 (grandi
0 → 1, scala massima 3,9).

Misure (seme 570549), massi sopra il piede di una rupe vicina:

| blocco | massi appesi prima → ora | massi al piede entro 20 m prima → ora |
|---|---|---|
| landa 34150,26450 | 66 → 5 | 109 → 119 |
| montagna 42500,53500 | 16 → 1 | 71 → 142 |

Quote dei massi delle pareti:
- landa: 169 scesi alla base, 28 sul pendio (14 %);
- montagna: 462 alla base, 20 sul pendio (4 %), perché lì le pareti sono continue e le cenge sono poche.

I 5 massi della landa che la misura conta ancora come «appesi» sono su cenge a pochi metri da una rupe: la misura usa
un raggio di ingombro largo.
## Vista meno lunga dalle alture (novembre 2026)

Segnalato dall'utente: da un'altura di 1500 m si vedeva quasi tutta la mappa (fisicamente possibile solo con aria
tersa: l'orizzonte geometrico è a ~140 km). Tre interventi decisi con l'utente:
1. **Foschia secondo il tempo** (sessione «M1 - grafica», `main.js`): di norma il paesaggio sbiadisce oltre 30–40 km,
   nelle giornate limpide si vede fino a 80–100 km.
2. **Curvatura** (`orizzonte.js`): raggio 2 volte quello vero invece di 4; a 50 km il terreno cala di ~90 m (prima
   ~45), a 100 km di ~380 m (prima ~190; vero ~680 con la rifrazione).
3. **Esagerazione lontana solo dei rilievi alti** (`orizzonte.js`, `esagera.soglia` 1000 m): si gonfia solo la parte
   oltre 1000 m, fino a +40 % a 100 km; colline e pianure lontane restano vere.

## Meno mare (novembre 2026)

Richiesto dall'utente: nel mondo di 120×90 km non c'è un «di là dal mare», il mare aperto ai bordi era spazio sprecato;
i bracci di mare interni invece danno varietà e restano. Misurato su 20 semi: mare 16 % in mediana (max 22 %), di cui
7 % oltre 5 km dalla costa. Provati due modi di tagliare solo il mare aperto (alzando le celle lontane dalla terra:
anelli e canali attorno alla terra nuova; tenendo solo una fascia lungo il bordo: strisce dritte e golfi persi):
scartati. Fatto: la parte a mare del carattere del seme scende da 10–22 % a **5–11 %** (`FORMA.mare`), niente più
spinta verso il mare ai bordi (`FORMA.bordo.profondita` 0). Il livello per quantile tiene le coste naturali e il mare
si ritira nelle parti più basse, bracci e mari interni compresi. Risultato su 20 semi: mare 8 % in mediana (5–11 %),
oltre 5 km dalla costa 2 %; verifiche su 8 semi come prima (79190 senza castello di valle, già noto).
`VERSIONE_GENERATORE` `…+mare-1`.

## Strade e sentieri (proposta, da approvare)

> Chiesto dall'utente (novembre 2026): «strade di terra battuta che colleghino gli elementi di colline e pianure,
> e sentieri di montagna; un compromesso tra il tragitto più breve e pendenze non esagerate, a cavallo e a
> piedi». Riferimenti: `docs/GDD.md` §2 («Strade, ponti e guadi», valichi e forcelle) e §3 «Viaggio».
> **Stato: passi 1–2 fatti (approvati dall'utente: «procedi con le strade passi 1-2»), da provare. Pendenze della
> tabella, file `js/mondo/strade.js`: confermati.** Passi 3–5 da fare.

**Cosa c'è oggi** [Certo, dal codice]: rocche e borghi di M7 (3 per mondo), valichi (2 per mondo), gruppi
montuosi con le forcelle, fiumi con bacino, profondità e guadabilità (fino a ~0,9 m, bacino ~150 km²). Il
viottolo dalle porte del borgo è l'unica «strada». Il GDD prevede 30–40 castelli e 60–100 villaggi: **la rete
vera ha bisogno di luoghi che ancora non ci sono** [Certo]. Con 3 rocche e 2 valichi una rete generata oggi è
rada; il generatore deve quindi prendere i nodi come dati e funzionare uguale quando i luoghi arriveranno.

### Decisioni tecniche (proposte)

**1. Due scale, come i fiumi.** Sulla Carta la **rete** (celle di 1 km, ricerca A* a 16 direzioni, pochi ms per
tutta la regione); nella Scena il **tracciato fine** di ogni tratto (griglia di ~10–20 m in un corridoio attorno
al tracciato della Carta, come `tracciaPercorso` per i fiumi), dove nascono i **tornanti**. Su celle di 1 km i
tornanti non esistono: lì la pendenza si misura sulla quota della Carta e il vincolo duro vale solo nella Scena.

**2. Costo: corto ma non ripido.** Costo di un passo = lunghezza × (1 + (p / p₀)²) + attraversamenti, con p la
pendenza lungo il passo; oltre p_max il passo è vietato (il percorso è costretto a girare: tornanti o
traversi). Per classe [Ipotesi, da tarare guardando]:

| Classe | Per chi | p₀ (comoda) | p_max | Larghezza nella Scena |
|---|---|---|---|---|
| strada maestra | carri, cavalli, a piedi | 5 % | 10 % | 4–5 m |
| carrareccia | carri leggeri, cavalli | 7 % | 14 % | 3 m |
| mulattiera | cavallo a mano, bestie da soma | 12 % | 25 % (tornanti) | 2 m |
| sentiero di montagna | a piedi | 20 % | 45 % (tornanti stretti) | 1 m |

Il quadrato fa sì che un po' di salita costi poco e molta salita molto: il tracciato allunga quanto serve, non
di più (come le strade vere). Altri costi: guado (basso, solo dove si guada), **ponte** (alto, così i ponti sono
pochi e le strade ci convergono), palude ed esposizione sulle creste (alti), bosco (lieve), neve e quota oltre il
limite degli alberi (per le classi da carro), terrapieni di rocca e borgo vietati salvo le porte.

**3. La rete.** Nodi: rocche e borghi (porte), valichi, e poi villaggi, porti e luoghi speciali quando ci
saranno. Grafo: albero di copertura minimo sui costi di viaggio, più i collegamenti in cui il giro sull'albero
supera ~1,5 volte il diretto (le reti vere hanno anelli). I tratti si tracciano dal più importante: i passi
già su una strada costano meno, così le strade **si uniscono** in tronchi comuni invece di correre parallele, e
gli incroci nascono da soli (crocevia, possibili luoghi). Gerarchia: maestre tra rocche e verso i valichi
principali, carrarecce verso borghi e villaggi, mulattiere sui valichi alti.

**4. Sentieri di montagna.** Dalle testate delle valli (e dagli alpeggi) ai valichi e alle **forcelle** dei
gruppi montuosi (per il GDD scorciatoie rischiose, non strade), con la classe «sentiero»: ripidi, a tornanti
stretti, segnati più deboli. Alcuni a vicolo cieco (a un panorama, a un alpeggio): i sentieri veri non vanno
sempre da qualche parte.

**5. Nella Scena.** Striscia spianata lungo il tracciato (in pendio taglio a monte e rilevato a valle, raccordati;
la quota resta pura funzione del punto del mondo, quindi blocchi e orizzonte combaciano), colore di **terra
battuta** come nuovo strato di `materialeSuolo` (bordi netti per pixel, solchi delle ruote vicino), niente
alberi né cespugli sulla striscia e radi ai margini (la vegetazione legge una `distanzaStrada(x, z)` come oggi
`distanzaPiano`: va concordato con la sessione della vegetazione), ponti da codice dove la strada passa un fiume
non guadabile, guadi con sassi.

**6. Carta e viaggio.** Strade disegnate per classe; il viaggio sulla Carta (A* sulle celle, GDD §3) preferisce
le strade: costo per cella ridotto su strada, tempi e Forza per classe. A piedi e a cavallo nella Scena: su
strada non si rallenta per il terreno [da decidere].

**Moduli.** Nuovo `js/mondo/strade.js` (senza Three.js né DOM: rete sulla Carta e tracciato fine, gira nel
Worker); strade nella cache della Carta (`VERSIONE_GENERATORE`); ponti in `js/3d/` (nome da decidere). Un file
nuovo: serve la conferma (regola 2).

### Passi (proposta)

1. **Rete sulla Carta** con i nodi di oggi; disegno nella vista della Carta; verifiche in Node su 30 semi
   (pendenza massima per classe sulle celle, numero di ponti, lunghezza rispetto alla linea d'aria).
2. **Tracciato fine e tornanti** nella Scena, striscia spianata. *Prova:* salire a un valico a piedi e a cavallo.
3. **Colore e vegetazione** (con la sessione della vegetazione).
4. **Ponti e guadi.**
5. **Viaggio sulla Carta** lungo le strade.

### Passo 4 — Ponti e guadi (approvato dall'utente: pietra per le maestre e luci > 20 m, legno altrimenti; presidi e pedaggi con i luoghi)

Affidato alla sessione M6 su indicazione dell'utente (novembre 2026). Oggi nell'alveo la strada si interrompe: il
fiume la taglia e il nastro resta a ±0,3 m dal terreno. Comandi e tasti restano per dopo (decisione dell'utente).

**Cosa c'è da collegare** [Certo, misurato sui tracciati delle Scene di tutta la regione]:

| Seme | Attraversamenti | Ponti (acqua > 0,9 m) | Luce dei ponti | Guadi (luce) |
|---|---|---|---|---|
| 570549 | 51 | 8 | 15–56 m | 5–20 m |
| 48213 | 61 | 14 | 15–88 m | 5–15 m |
| 855588 | 42 | 11 | 14–59 m | 5–15 m |

Quello che decide è la Scena (profondità vera nell'alveo), non la Carta: la soglia è la stessa del guado a piedi
(`PROFONDITA_GUADO` 0,9 m). Un blocco di 2×2 km ha di solito 0–2 ponti e 0–5 guadi.

**1. Dove e a che quota** (`js/mondo/strade.js`, senza grafica). Nel tracciato fine di ogni tratto si trovano le
corse di punti nell'alveo: profondità massima > 0,9 m → **ponte**, altrimenti **guado**. Per il ponte la carreggiata
passa alla quota dell'impalcato: pelo dell'acqua + luce libera (1,5 m + 3 % della luce) o la quota delle rive se più
alta, con **rampe in terra** alle testate entro la pendenza massima della classe (le fa `spianaStrade`, come la
banchina). Per il guado la strada scende nel letto con la pendenza della classe e il letto si alza a una **soglia di
ghiaia** dove l'acqua resta ≤ 0,4 m, larga quanto carreggiata e banchina (il nastro d'acqua del fiume resta sopra:
acqua bassa e chiara sopra il guado). Tutto funzione del punto del mondo: blocchi e orizzonte combaciano.

**2. Ponti** (stile di `docs/GRAFICA_3D.md`, mesh da codice, niente modelli):
- *Pietra* per le strade maestre e per luci oltre ~20 m: archi a sesto ribassato (uno ogni 10–18 m: 1 arco a 15 m,
  5 a 88 m), pile con rostri a monte, leggera schiena d'asino, parapetti bassi; `ExtrudeGeometry` sul profilo degli archi
  più blocchi, `MeshStandardMaterial` opaco (pietra) con colori per vertice dalla palette, filari di conci nello
  shader solo come luce (convenzione del terreno). ~1 500–3 000 triangoli.
- *Legno* per carrarecce, mulattiere e sentieri su luci fino a ~20 m: travi, tavolato, parapetti a croce di
  Sant'Andrea, cavalletti nel letto ogni 6–8 m. Lambert. ~600–1 200 triangoli.
- Una mesh per ponte (geometrie unite), una o due chiamate; nessuna `InstancedMesh` necessaria (ponti diversi tra loro).
- **Camminarci**: ogni ponte è un oggetto con `quotaSuolo` (impalcato) e `spingiFuori` (parapetti), come il castello;
  entra in `componiSuolo` e negli ostacoli (una riga in `main.js`, dove si raccolgono le rocche). Sotto l'impalcato si
  passa solo dove l'acqua si guada.

**3. Guadi**: soglia di ghiaia chiara (colore nel nastro della strada sotto l'acqua) e 10–30 **pietre** di guado
grosse e piatte in una sola `InstancedMesh` per blocco (una chiamata per tutti i guadi), vegetazione esclusa come sulla
strada (già lo fa `distanzaStrada`).

**4. Carta**: un segno per i ponti (arco) e per i guadi (puntini) sui rami; nella Carta zoomata quelli veri delle Scene.

**Prestazioni** (`docs/PRESTAZIONI.md`, gruppo «resto», 1,5 ms): per blocco ≤ 2 ponti (≤ 6 000 triangoli, ≤ 4 chiamate)
e 1 chiamata per le pietre di guado; atteso ≤ 0,2 ms. Percorso di prova anche con
`?seme=570549&prova&centro=39277,18877` (ponte di una strada maestra, luce ~25 m). Materiali creati al caricamento.

**Passi** (ciascuno provato nel browser):
1. Attraversamenti, quote, rampe e soglia del guado (`strade.js`); verifiche in Node su 30 semi: nessuna rampa oltre la
   pendenza della classe, giuntura tra blocchi 0, guadi ≤ 0,4 m.
2. Ponti di pietra e di legno, camminabili; percorso di prova sul ponte.
3. Guadi: pietre e ghiaia.
4. Segni sulla Carta.

**Fatto (da provare dall'utente):**
- `strade.js`: nel tracciato fine le corse nell'acqua diventano `attraversamenti` (ponte se > 0,9 m d'acqua); profilo:
  impalcato piano con rampe alla pendenza della classe, guado con soglia a 0,35 m d'acqua e discese nelle rive;
  `tipo` per punto (0 strada, 1 ponte, 2 guado) letto da `distanzaStrada`; `spianaStrade` nel letto alza la soglia del
  guado e sotto i ponti lascia il fiume. `attraversamentiBlocco` per la Scena; il nastro della strada salta i ponti.
  Misure (seme 570549 / 48213): 8 / 14 ponti (luce fino a 61 / 97 m), 43 / 47 guadi, acqua sui guadi ≤ 0,35 m,
  giuntura tra blocchi 0; vicino agli attraversamenti il 99 % del profilo entro la pendenza della classe.
- `acqua.js`, `creaPonti`: pietra (fianco con archi estruso, uno ogni ~14 m, pile 1,8 m, schiena d'asino ≤ 1,2 m,
  parapetti) o legno (tavolato, travi, cavalletti ogni ~6,5 m, parapetti a montanti); una mesh per ponte; ogni ponte è
  suolo (`quotaSuolo`) e ostacolo (`spingiFuori`, parapetti). Guadi: pietre piatte accanto alla carreggiata, una
  `InstancedMesh` per blocco. `main.js`: ponti in `componiSuolo`, negli ostacoli e negli occlusori.
- Carta: segno «)(» per i ponti della rete; nella Carta zoomata ponti e guadi (puntini blu) delle Scene.
- Prova in headless: sul ponte (`?seme=570549&prova&centro=39277,18877`) il cavaliere sta a 76,2 m sopra l'acqua a 72,8;
  al guado (`&centro=91485,11432`) è nell'acqua a 0,3 m. FPS e ms da misurare sulla scheda vera (gruppo «resto»).
- Non fatto: rostri delle pile, filari di conci nello shader, ghiaia colorata sotto l'acqua del guado.

### Fatto (passi 1–2)

- **Rete** (`aggiungiStrade`, nel Worker con i luoghi; `VERSIONE_GENERATORE` `…+strade-1`): nodi = porte dei borghi,
  valichi e le loro due valli, **16 abitati provvisori** (i siti candidati non usati per le rocche, a ≥ 12 km dagli
  altri nodi: tengono il posto dei villaggi), poi sentieri dalla rete a cime panoramiche (≤ 4, ≥ 1100 m, massimi
  locali su 6 km) e forcelle. Albero minimo sui costi + anelli dove il giro supera 1,6× il diretto (entro 25 km).
  Mosse a 24 direzioni (anche salti di 2 celle: scavalcano un fiume). Le celle dei fiumi grandi (≥ 150 km²) non si
  calpestano: si passano solo scavalcandole, cioè con un **ponte**; i torrenti si guadano.
- **Ponti** [misurato]: anche con ponti gratuiti la rete attraversa i fiumi grandi solo 4–11 volte per mondo e si
  accorcia dell'1–2 % (in 120×90 km le sorgenti sono vicine: aggirare costa poco). Costo del ponte 600 m
  equivalenti: **2–4 ponti per mondo**, 4–15 guadi. Le strade si fondono in tronchi comuni: la rete si salva
  come **rami** unici tra incroci (classe = la più importante tra le strade che li usano).
- Misure su 3 semi: 250–600 ms nel Worker; 400–600 km di strade (soprattutto carrarecce: i nodi provvisori sono
  abitati), 1–7 strade maestre, mulattiere e sentieri in quota.
- **Tracciato fine** (`raffinaStrade`, nella pagina con i fiumi della zona): tratti di ~4 km tra punti fissi (spostati
  entro 150 m sul terreno più dolce), griglia di 20 m in un corridoio di 450 m (1125 m se chiuso), 16 direzioni,
  pendenze sul terreno lisciato su ~60 m, costo oltre pmax che cresce con l'eccesso (gli strappi brevi si accettano,
  le salite lunghe si girano), **svolta** che costa fino a 60 m equivalenti (tornanti a lati lunghi, niente denti di
  sega). Su 4 semi: oltre 1,1·pmax lo 0,5–2 % della lunghezza; nessun tratto senza percorso. Scena di partenza
  +160–300 ms (una volta per tratto, poi in cache).
- **Nella Scena** (`spianaStrade` in `quotaFinale`, dopo i fiumi e prima dei terrapieni): carreggiata alla quota della
  strada (profilo lisciato su 25 m, l'acqua saltata), scarpate di taglio e di riporto al più 0,6, ritorno al terreno
  in 18 + 10 m; nell'alveo niente (il guado è il fiume; il ponte arriverà al passo 4). Giuntura tra blocchi 0 m.
- **Colore**: strato `strada` di `materialeSuolo` (scostamento con segno dall'asse, semilarghezza, distanza):
  terra battuta per pixel con bordo frastagliato, solchi delle ruote ed erba al centro sulle strade da carro; solo
  nel blocco. **Carta**: rami per classe (mulattiere e sentieri tratteggiati).
- **Correzioni dopo la prova dell'utente** (seme 570549):
  - *Strada che restava su un altopiano tutto gobbe senza scendere a fondovalle*: la quota della Carta è una per km;
    ora il costo conta anche il rilievo vero dentro la cella (`ruvidezza`: pendenza media di quotaMondo su campioni a
    200 m; fondovalle 1–3 %, altopiani aspri 20–40 %; costo × (1 + 0,5·(ruvido/p0)²), al più ×25; 170 ms nel Worker).
    Le strade seguono le valli. `VERSIONE_GENERATORE` `…+strade-2`.
  - *Sulla Carta niente tornanti*: la Carta zoomata (finestra ≤ 24 km) cerca e disegna il tracciato fine delle Scene.
  - *Strade larghe, a cunei e spigoli fuori dal castello*: il colore del terreno per vertice (7,8 m) non disegna una
    carreggiata di 1–4,5 m. Ora la strada è un **nastro** suo (`creaNastroStrada` in `js/3d/acqua.js`): 5 vertici per
    sezione (bordi, solchi, centro), un punto ogni 2 m, appoggiato sul terreno disegnato + 25 cm (con 6 cm spariva
    sotto le pieghe dei triangoli). Lo strato `strada` del suolo è tolto (anche dallo shader: meno costo per pixel).
  - *Carreggiata inclinata di traverso* («non esistono strade con pendenze diagonali così»): la carreggiata era più
    stretta di una cella del blocco (7,8 m) e il terreno disegnato la attraversava in pendio. Ora c'è una **banchina**
    piana oltre la carreggiata prima della scarpata (5 m per lato per strade maestre e carrarecce, 2,5 per le
    mulattiere, 1,2 per i sentieri). Pendenza di traverso del terreno disegnato sulla carreggiata, mediana: seme 570549
    da 18 % a 0,8 %, 855588 (molti tornanti) da 21 % a 11,5 %, 48213 da 2,1 % a 0,3 %. `generaScena` dà anche
    `acqua.quoteStrade` (quota della strada per punto) per il nastro piano in larghezza.
  - *Ancora carreggiate inclinate di traverso* (seconda segnalazione dell'utente, vicino a una rocca): misurato che
    la quota vera aveva già il ripiano, ma i triangoli del blocco (un vertice ogni 7,8 m) sotto la carreggiata
    andavano da un vertice sul ripiano a uno sulla scarpata (818 punti su 1106 oltre il 10 %, seme 570549). Ora
    `spianaSottoStrade` (`generaScena`) dà la quota della strada ai vertici delle celle che la carreggiata tocca
    (strade maestre, carrarecce e mulattiere): un ripiano di una cella sotto la strada, la scarpata accanto. Esclusi il
    bordo del blocco, l'acqua, i piani dei luoghi, la striscia della rampa fuori dalle porte e i vertici che si
    sposterebbero più di 3 m (l'altro lato di un tornante). Pendenza di traverso sotto la carreggiata, 90° percentile
    lontano dai luoghi: seme 570549 da 11 % a 2,2 %, 855588 da 6,6 % a 1,5 %, 48213 da 6,2 % a 1,3 %; vicino ai luoghi
    (entro 80 m dai piani) da 20 % a 14 %, 32 % a 28 %, 16,5 % a 14 %: lì restano i tornanti sulle scarpate dei
    terrapieni e i tratti davanti alle porte.
  - *Strade impossibili verso le rocche* (segnalato dall'utente su R1 del seme 395728: tornanti su pendii improponibili,
    rocca irraggiungibile). Profilo misurato: dalla porta 25 m di discesa in 55 m (27–32°) e un gradino di 15 m a
    33–57°; il cavaliere non sale oltre 35°. Cause e correzioni (parti a, b, c approvate dall'utente; la d, porta dal
    lato dell'arrivo dolce, è di M7 in `luoghi.js`):
    a. la ricerca guardava solo le pendenze lisciate su ~60 m (su una cima stretta il versante sembrava dolce) e non le
       scarpate dei terrapieni: ora conta anche la pendenza lisciata su ~40 m (`lisciaVera`) e il terreno con i
       terrapieni (`terrenoLuoghi`);
    b. il profilo seguiva ogni gradino: ora ha una pendenza massima (1,5 × pmax della classe) con scavi e riporti fino
       a 3 m (`profiloMax`, `taglio`), fermo agli estremi (`raccordoEstremi` 30 m: incroci e porte);
    c. il tratto dritto davanti alla porta passa da 30 a 12 m; in `quotaFinale`, fuori dai piani dei luoghi, la strada
       scava il suo ripiano anche nella scarpata del terrapieno (prima la scarpata passava sopra la strada).
    Il ripiano sotto la strada nel blocco accetta salti fino a 5 m. Tratti di strada oltre 35° sul terreno disegnato,
    nei blocchi di 10 rocche: seme 395728 da 0,09 % a 0,04 % (R1 da 55° a 33°), 570549 da 0,03 % a 0,01 %, 855588 e
    48213 da 0,02–0,03 % a 0. Restano i tornanti troppo stretti (bracci a ~8 m con 7 m di dislivello).
  - *Strade più larghe e color polvere* [deciso con l'utente, novembre 2026: ci passano due carri in senso opposto e
    una colonna deve marciare in 5–6 di fronte, altrimenti sarebbero file lunghe km]: maestra 4,5 → **7 m**
    (banchina 5 → 4 m, così il ripiano scavato resta largo ~15 m), carrareccia 3 → **4,5 m**, mulattiera 2 → **2,8 m**,
    sentieri invariati. Pendenza di traverso sotto la carreggiata quasi invariata (90° percentile 2,3 → 3,5 % sul seme
    570549, 10,7 → 10,5 % sul 395728); salite invariate.
  - *Banchina erbosa* [richiesta dell'utente: i campi arati arrivavano a ridosso della carreggiata e sembravano «pezzi
    di strada ai lati» di colore diverso]: la fascia d'erba tra la carreggiata e i campi passa da 0,6 m fissi a
    **proporzionale alla strada** (`PARCELLE.strada` = `base` 1,2 + `perSemi` 0,7 × semilarghezza; siepi, muretti e case
    `oltre` 1,5 m più in là): maestra 3,6 m per lato, carrareccia 2,8, mulattiera 2,2, sentiero 1,6. Una banchina fissa
    sarebbe stata quasi il doppio della carreggiata sulle strade strette (osservazione della sessione Vegetazione,
    approvata dall'utente). Il quarto valore di `aCampi` è ora la distanza dalla **fine** della banchina (negativa
    dentro), così lo shader non ha più bisogno della costante. Verificato che le fasce segnalate erano appezzamenti arati: lungo la maestra sotto la
    rocca di partenza (seme 570549) il terreno a 5, 8, 12 e 17 m dal centro è campo coltivato.
  - *Colore dal clima* (stessa decisione; **niente stagioni**, «i biomi le rappresentano già»): `coloreStrada` in
    `terrain.js` dà il colore della terra battuta da temperatura e umidità di `coperturaMondo` (interpolate: nessuno
    stacco tra celle), passato al nastro da `creaAcqueScena`. Misurato sul seme 570549: caldo secco `#c7b287`,
    temperato asciutto `#bca478`, temperato umido `#8a7250`, freddo `#a69575` (fango chiaro, come neve sciolta su terra).
  - *Strade leggibili sul prato* (richiesta dell'utente, 29/11/2026: «vorrei notarle da lontano», per tagliare per
    una scorciatoia o esplorare dove la Carta è ancora in nebbia; la steppa secca le nascondeva). `STRADA_CLIMA.leggibile`:
    `coloreStrada` confronta la terra battuta col colore del prato sotto di lei (`coloreMondo`, la stagione del blocco);
    se la differenza è sotto ΔE 20 (Lab) la strada si scurisce, o si schiarisce se è già più chiara, a passi, finché
    arriva a 20, al più ×0,5 o ×1,4. Un calcolo per sezione (ogni ~4 m). Il colore di base resta senza stagioni; cambia
    solo lo stacco, perché il prato cambia. Misurato (semi 259699 e 570549, ΔE mediano strada–prato): sabbia 12,6 → 22,8,
    pianura settentrionale 8,9 → 16,6 (punti sotto 10: 67 % → 36 %; il resto non è ancora spiegato: la
    misura stima la media della carreggiata col bordo d'erba, non il pixel disegnato), roccia 14,1 → 17,1; bosco, pianura, collina invariati (22–30). Nella sabbia la strada era già più scura del
    prato (67 % della luminanza): schiarirla, come pensato all'inizio, l'avrebbe nascosta di più. Costo: ~2,5 µs in più
    per vertice di strada (~25 ms per blocco con qualche chilometro di strade).
    In più, proposto dall'utente: un **bordino polveroso scuro e irregolare** poco dentro il bordo della carreggiata
    (`STRADA.bordino`: in media 16 % della semilarghezza, più largo e più scuro a tratti, fino a −38 %), nello shader
    della strada: segna il contorno su qualunque prato. Il colore «più chiaro ovunque», l'altra metà della proposta,
    non è stato fatto: nella steppa la strada era già più scura del prato (vedi sopra).
- **Vegetazione**: `distanzaStrada(carta, x, z)` è pronta; l'esclusione degli alberi dalla carreggiata è della
  sessione della vegetazione (passo 3 di questo piano).

### Da decidere

1. Passi 3–5 (colore e vegetazione con l'altra sessione, ponti e guadi, viaggio sulla Carta): quando.
2. ~~Velocità su strada~~ [deciso con l'utente: su strada e sentiero in salita si rallenta meno che fuori; fatto: `terrain.suStrada` (main.js, carreggiata + 0,5 m) e in `knight3d.js` curva di salita dimezzata (K 0,35 invece di 0,7) con minimo 0,85 invece di 0,7: al 10 % 0,97 invece di 0,93, al 25 % 0,92 invece di 0,84. In piano e in discesa nessuna differenza].
3. **Penalità fuori strada** [deciso con l'utente, novembre 2026]: si fa **con i villaggi e gli altri luoghi**, quando la
   rete sarà fitta (strada più vicina quasi sempre entro 1–2 km). Non piatta ma **secondo il terreno** (dalla copertura
   di `coperturaMondo`): prati e campi quasi come una carrareccia; bosco fitto, macchia, ghiaioni, palude e pendii
   senza tornanti più lenti e più faticosi (velocità e Forza). Con il viaggio sulla Carta lungo le strade (passo 5).

## Cavallo (milestone a sé) — piano approvato (novembre 2026)

> Richiesta dell'utente (novembre 2026): un cavallo che accompagna il cavaliere e un comando per salire in sella e
> scendere. C'è **fin dall'inizio della partita**; l'acquisto al mercato (`docs/EARLY_GAME.md` §5) resta per il gameplay
> più avanti. Si lavora in parallelo a M7 (deroga alla regola 4 concessa dall'utente). Codice in `js/3d/cavallo3d.js`;
> in `main.js` solo agganci piccoli.

### Cose da sapere prima (contrasti con i documenti e con il codice)

1. **Il garzone parte senza cavallo** (`docs/EARLY_GAME.md` §1 e §5, `knight.js`: `cavallo = null`). Proposta: la
   partita nuova dà un **ronzino** (`js/data/items.js`, vigore 20, possa 0), con un commento «provvisorio» in `knight.js`;
   il ronzino non dà bonus in battaglia, quindi il combattimento non cambia. `EARLY_GAME.md` va aggiornato con una nota.
2. **`Knight.isMounted()` oggi vuol dire «possiede un cavallo con vigore»**, non «è in sella»: lo usano lo sconto di
   Forza (×0,7) e la possa in battaglia (`combat.js`). Con il cavallo vero diventa **in sella e con vigore** (nuovo campo
   `Knight.inSella`, salvato). Senza questa correzione, avendo il cavallo dall'inizio, si avrebbe lo sconto anche a piedi.
3. **Trotto ~4 m/s è più lento della corsetta a piedi (4,5 m/s)**, alzata dopo che il documento lo fissava. Proposta:
   trotto **5 m/s**, così montare non è mai più lento che correre [deciso con l'utente].
4. **Galoppo a 13 m/s** è quasi il doppio dello scatto (8): erba vicina, ridistribuzione della vegetazione e caricamento
   del blocco al bordo sono stati tarati sulla corsa a piedi. [Probabile] serve una verifica di scatti al passo 3.
5. **Il cavaliere seduto** richiede una posa in sella in `knight3d.js` (gambe piegate, piedi nelle staffe, niente IK a
   terra): piccola modifica a un file non mio, da concordare con la sessione «M1 - Grafica».

### Decisioni (approvate dall'utente, novembre 2026: tasti E e F, ricomparsa fuori vista, passo 2,4 (era 1,8) / trotto 8 / galoppo 18 (rivisti il 28/11), ronzino provvisorio)

- **Tasti.** Occupati: W A S D, frecce, Shift, Ctrl, C, M, P, R, T, V, F2, F3, F4, F8, F9. Proposta:
  - **E** = monta in sella (entro ~3 m dal cavallo; scritta «E: monta in sella») e smonta. È lo stesso tasto previsto
    per «E: parla» (M7): un solo tasto d'azione che fa la cosa vicina. In sella, finché non c'è nessuno con cui parlare,
    E smonta; quando arriveranno le persone, la regola di precedenza si decide allora (proposta: la persona vicina vince,
    per smontare si sta lontani da chi parla).
  - **F** = fischio: richiama il cavallo.
- **Quando segue** (a piedi):
  - tiene ~4–6 m dietro e un po' di lato; adatta l'andatura alla distanza (passo, trotto, galoppo per recuperare);
  - **ripercorre le tracce** del cavaliere (un punto ogni ~1 m, gli ultimi ~80 m), invece di cercare una strada: costa
    quasi nulla e funziona nel bosco e lungo le strade. Taglia dritto solo quando la linea è libera;
  - **se il cavaliere si ferma**: si ferma a ~3–4 m, dopo qualche secondo abbassa la testa a brucare (o si gira a
    guardarlo); non si mette tra la camera e il cavaliere;
  - **bosco fitto**: dove il cavaliere passa e il cavallo no (corpo lungo ~2,4 m) resta fermo e aspetta;
  - **acqua profonda**: come il cavaliere, non ci entra (`terrain.percorribile`); guadi bassi sì;
  - **pendii**: rifiuta salite oltre ~28° e discese oltre ~30° (più prudente del cavaliere, 35°): se il cavaliere sale
    dove lui non può, resta sotto;
  - **rimasto indietro** (bloccato o oltre ~60 m): smette di seguire e aspetta; avviso nell'HUD «Il cavallo è rimasto
    indietro (F: fischia)».
  - **Ritrovarlo**: col fischio, se è entro ~250 m e la strada è libera arriva al trotto o al galoppo; altrimenti
    **ricompare fuori dall'inquadratura**, ~15 m dietro il cavaliere su un punto percorribile, e lo raggiunge (lieve
    trucco, accettabile perché non si vede). **Al cambio di Scena** (viaggio sulla Carta) viaggia con il cavaliere e
    ricompare accanto. Il cavaliere non lo attraversa: a piedi il cavallo è un ostacolo come un tronco (due cerchi).
- **In sella:**
  - andature **passo 2,4 m/s** (era 1,8; alzato il 29/11: «al passo vado più veloce a piedi») (interruttore Ctrl, come la camminata), **trotto 8** (normale), **galoppo 18** (Shift)
    [rivisto con l'utente il 28/11/2026, prima trotto 5 e galoppo 13: a cavallo le distanze devono sembrare più corte, non
    realismo]. Attenzione: a 18 m/s il blocco da 2 km cambia ogni ~2 minuti; serve il cambio di blocco senza scatto
    (M7 passo 9, orizzonte dalla griglia G7) prima del galoppo veloce. Valori da tarare provando;
    indietro 1 m/s; curve più larghe al galoppo (velocità di rotazione ridotta), niente giro sul posto al galoppo;
  - **pendenze**: stessa curva tipo Tobler del cavaliere con parametri propri: sale bene i pendii moderati (fino a ~15°
    quasi senza perdere velocità), rifiuta oltre ~28° in salita; in discesa **molta cautela**: oltre ~12° il galoppo
    diventa trotto, oltre ~20° passo e velocità fino a ×0,25, oltre ~30° non scende; su strada come il cavaliere
    (salita più dolce);
  - **camera** più alta e più lontana (perno ~2,6 m invece di 1,6; distanza ~6,5 m invece di 4,2), con transizione
    morbida montando e smontando; rotella come oggi;
  - **collisioni**: due cerchi (petto e groppa, raggio ~0,45 m) contro mura, tronchi e rocce, come oggi il cavaliere;
  - **edifici**: si entra a cavallo nei cortili della rocca e nelle vie del borgo; negli interni no (oggi non esistono:
    la regola vale quando arriveranno, con «smonta per entrare»);
  - **montare e smontare**: niente animazione elaborata; ~0,6 s di passaggio dalla staffa alla sella. Si smonta solo se
    accanto al cavallo c'è un punto percorribile (non acqua profonda, non un muro), altrimenti avviso.
- **Tempo e Forza:**
  - nelle Scene il tempo resta **×10 fisso** (`docs/GDD.md` §3): in sella non cambia nulla [Certo]. Al galoppo 1 km costa
    ~77 s reali e ~13 minuti di gioco, come scritto nel GDD;
  - Forza del cavaliere in sella: **×0,7 della camminata a ogni andatura** (regola di `EARLY_GAME.md`; la fatica
    dell'andatura la paga il cavallo). Sulla giornata (~28 km) torna come a piedi (~14 km di corsetta) [Probabile];
  - **vigore del cavallo**: segnaposto. Non cala nelle Scene; resta il campo di `Knight.cavallo`. Il calo per andatura e
    pendenza (galoppo costoso, recupero da fermo e all'abbeverata) è un passo futuro;
  - **Carta**: il viaggio in sella usa `VIAGGIO.METRI_PER_PASSO_CAVALLO` (già in `config.js`, mai usato), ~2× a piedi.
- **Salvataggio**: posizione e direzione del cavallo nella Scena, `Knight.inSella`. Salvataggi vecchi: senza cavallo →
  ronzino nuovo accanto al cavaliere, a piedi.

- **Camera che segue l'andatura** (approvata dall'utente il 28/11/2026): in sella la camera gira attorno al perno verso
  un lato invece di spostarsi di spalla, per vedere il cavallo di tre quarti, la strada in curva e sentire la velocità.
  Fermo e al passo 10° (come la spalla destra a piedi), trotto 15° e +1 m, galoppo 19° e +2 m; campo visivo +3° al
  trotto e +6° al galoppo (mai oltre). Si passa con la velocità del cavallo, smorzata (~2 s), mai a scatti. **Q**
  sceglie il lato (destra o sinistra), ricordato nel browser. A piedi la camera non cambia. `CAMERA_ANDATURA` in
  `main.js`, `cfg.angolo` e `cfg.aggiunta` in `camera.js`; nessun costo (stessi raggi contro i muri).

### Budget e stile (regole di `docs/PRESTAZIONI.md` passo 6, `docs/GRAFICA_3D.md`)

- **≤ 6.000 triangoli, ≤ 12 oggetti**, uno per snodo animato: corpo (con sella, gualdrappa, finimenti), collo, testa
  (con briglia e morso), coda, 4 gambe × 2 snodi (spalla/anca e ginocchio/garretto; lo stinco e lo zoccolo uniti al
  secondo pezzo). Pezzi uniti per snodo al caricamento.
- Modellazione come il cavaliere: `LatheGeometry` e profili deformati, normali lisce; mantello baio in `Lambert`, metalli
  (morso, staffe, fibbie) in `Phong` satinato, niente PMREM; ≤ 5 materiali creati al caricamento; ombra a disco finta.
- Animazione procedurale come il cavaliere: zoccoli con bersaglio sul terreno e IK a due ossa; passo a 4 tempi, trotto
  a diagonali, galoppo a 3 tempi con sospensione; collo che pompa al galoppo; respiro, coda e brucare da fermo. Fermo
  e lontano oltre ~120 m: animazione a metà frequenza (regola delle persone).
- Nel profilatore il cavallo è nel gruppo **«personaggi»** (`gruppoDi` in `main.js`): con il cavaliere ≤ 1,5 ms GPU.
  Compare accanto alla partenza, quindi il percorso di prova lo inquadra senza modifiche [Probabile, da verificare].

### Passi (ciascuno provato nel browser e dal percorso di prova `?seme=570549&prova`, anche `&centro=99937,43289`)

1. **Modello fermo.** Cavallo con sella accanto al cavaliere, alla partenza; respiro e coda. F3: triangoli e chiamate in
   più, gruppo «personaggi». *Prova:* guardarlo da vicino di giorno e al tramonto; numeri del percorso di prova.
   **Stato: fatto, da provare dall'utente** (`js/3d/cavallo3d.js`; in `main.js`: creazione in `posizionaCavaliere`,
   ostacolo per il cavaliere, `update`, ombra, `gruppoDi`, `kd.cavallo`). Baio con gualdrappa rossa, sella, staffe e
   finimenti; **5.368 triangoli, 12 snodi in 12 mesh** (+ ombra), **15 chiamate** (corpo e testa hanno un secondo gruppo
   Phong per staffe e morso); 2 materiali con colore nei vertici + ombra, creati al caricamento. Zoccoli appoggiati con
   IK a due ossa (garretto all'indietro), corpo inclinato col pendio (provato a 19°); coda, testa e collo si muovono
   piano, ogni tanto un colpo di coda. Posto alla partenza a sinistra del cavaliere (poi destra, dietro…) dove il
   terreno è percorribile, sotto 22° e libero da ostacoli. In headless il percorso di prova parte senza errori;
   «cavaliere e tempo» (che ora comprende il cavallo) 0,10 ms di CPU; tempi GPU solo sulla scheda vera.
   *Correzione dopo il primo sguardo dell'utente* (collo troppo largo in basso, buco tra fronte e nuca, troppo massiccio
   e segmentato): tronco in un solo tornito modellato (groppa, spalle, garrese, ventre) al posto di cinque masse
   sovrapposte, più stretto; base del collo da 0,29 a 0,215 m; collo prolungato e cranio esteso dietro la nuca, così
   testa e collo si chiudono; più segmenti su tronco, collo, testa e gambe; gambe un poco più sottili.
   *Seconda correzione* (dopo la prova su Pages: «ancora troppo giocattolo di legno, corpo tozzo, collo e testa con
   angolazione fissa a 45°»): niente più solidi torniti dritti. Ogni parte è un **tubo a sezioni ovali lungo una curva**
   (`tubo` in `cavallo3d.js`), con semilarghezza e due semialtezze diverse sopra e sotto: tronco più asciutto (largo
   ~0,45 m, ventre a ~0,77 m da terra) con garrese e groppa; **collo ad arco** (da ~36° alla base a ~63° alla nuca,
   cresta più alta della gola); **testa a ~60°** con ganasce, fronte piatta e muso; gambe con avambraccio e gamba
   muscolosi e tendini dietro lo stinco, pastorale inclinato; coda che esce indietro e poi scende. Ombreggiatura finta
   nei colori dei vertici (facce rivolte in basso più scure). 5.5 mila triangoli, stessi 12 snodi e 15 chiamate.
   *Naturalezza invece di simmetria* (richiesta dell'utente): rilievi anatomici spostando i vertici lungo la normale
   (spalla, scapola, punta della spalla, pettorali, tricipite, incavo dietro il gomito, fianco, punta dell'anca, groppa,
   natiche, costole appena accennate), con ampiezze diverse a sinistra e a destra; rumore liscio sulla superficie e
   sul colore del pelo; da fermo **posteriore destro in riposo** sulla punta dello zoccolo con l'anca che cede da quel
   lato, anteriore sinistro un poco avanti, collo più basso e testa girata e inclinata verso il cavaliere; orecchie
   diverse (una avanti, una di lato); criniera a ciocche che ricade a destra; coda che piega di lato. 5.536 triangoli.
   Limite che resta [Certo]: ogni snodo è un pezzo rigido, quindi dove la gamba entra nel corpo si vede l'attacco.
   Una pelle continua chiede una `SkinnedMesh` (ossa che deformano un'unica superficie). **Decisione dell'utente
   (novembre 2026): per ora restano i pezzi rigidi**; la pelle unica si riconsidera più avanti.
2. **Segue a piedi.** Tracce, distanza, andature animate (passo, trotto, galoppo), sosta e brucare, attesa se bloccato
   (bosco fitto, acqua, pendii), avviso «rimasto indietro», fischio con F, ostacolo per il cavaliere. *Prova:* correre e
   scattare nel bosco, guadare, salire un pendio ripido, fischiare da lontano.
   **Stato: fatto, da provare dall'utente** (tutto in `js/3d/cavallo3d.js`; in `main.js` solo agganci: `update` con lo
   stato del cavaliere, F, avviso, tracce spostate al cambio di blocco, riga F3 «cavallo: …»). Tracce: un punto per
   metro, gli ultimi 80; il cavallo va al punto più vicino più due metri. Entro 45 m, se la linea è libera (terreno,
   pendenze, ostacoli ogni 1,5 m, ricontrollata 3 volte al secondo), taglia dritto verso un posto a ~4,5 m dal
   cavaliere, fuori dal cono di ±29° alle sue spalle (la camera) e, se lui cammina, non davanti a lui (si scansa);
   preferisce la sinistra. Velocità voluta = 0,9 × quella del cavaliere + 1,1 × il distacco, fino a 13 m/s; passo,
   trotto (da 3,2 m/s, torna al passo sotto 2,9) e galoppo (da 10 m/s) con isteresi. Gambe: zoccoli che vanno indietro a terra e tornano avanti
   sollevati, con lo sfasamento di ogni andatura (passo laterale a 4 tempi, trotto a diagonali, galoppo a 3 tempi);
   gomito e grassella scorrono di ±0,2 m (spalla e anca che ruotano), il corpo scende solo per gli zoccoli a terra;
   sobbalzo, dondolo al galoppo, collo che pompa, coda alzata. Pendenze con la curva propria (`pendenzaCavallo`):
   fino a 15° quasi piena velocità, oltre 28° in salita e 30° in discesa non va, in discesa oltre 12° al più trotto e
   oltre 20° passo. Non entra in acqua profonda né su pareti (> 48°), ostacoli con due cerchi da 0,45 m; bloccato per
   2,5 s o oltre 60 m smette di seguire e compare l'avviso; riprende da sé se il cavaliere torna entro 20 m con la linea
   libera. Fermo da 5 s: a tratti bruca (6–14 s), altrimenti gira testa e collo verso il cavaliere. F: entro 12 m alza
   la testa; entro 250 m con la linea libera arriva dritto (anche oltre i 60 m); altrimenti ricompare 12–24 m dietro il
   cavaliere, su un punto libero e fuori dall'inquadratura (prima uno da cui la linea fino a lui è libera). Fermo oltre
   120 m: animato a metà frequenza. Provato in Node (piano, varco tra i tronchi, fiume, pendio a 35°, fischio) e in
   headless (pagina senza errori, segue a 5,1 m al trotto dietro un cavaliere a 4,5 m/s).
   *Correzione dopo la prova dell'utente (28/11)*: il cavallo si girava e si spostava appena il cavaliere si muoveva
   (il posto vicino lo inseguiva, e se il cavaliere gli andava incontro si scansava), così non lo si avvicinava per
   montare. Ora, arrivato, **resta fermo** (bruca, si guarda attorno) finché il cavaliere non è **oltre 10 m**; riparte
   solo allora e si riferma a ~4,5 m: la zona morta tra 4,5 e 10 m è l'isteresi. Se il cavaliere gli viene incontro
   entro 8 m si ferma e lo aspetta; niente più «si scansa». Il fischio e il «rimasto indietro» non cambiano.
   [Ipotesi] da guardare su Pages: il brucare arriva con il muso a ~0,3 m da terra (pezzi rigidi: oltre il collo si
   stacca dal petto); al galoppo gli zoccoli scivolano un poco (falcata limitata a 0,95 m).
3. **In sella.** E per montare e smontare, posa del cavaliere seduto, camera, andature con Ctrl e Shift, pendenze,
   collisioni, Forza ×0,7, `Knight.inSella` e `isMounted` corretto. *Prova:* galoppo in pianura e nel bosco (scatti?),
   discesa ripida, cortile della rocca, smontare in un punto stretto; percorso di prova con il cavaliere in sella.
   **Stato: fatto, da provare dall'utente.** `cavallo3d.js`: `guida` (andature **passo 1,8 m/s con Ctrl, trotto 8,
   galoppo 18 con Shift**, indietro 1; rotazione con accelerazione come il cavaliere, 1,6 / 1,3 / 0,8 rad/s: al
   galoppo un giro di ~22 m di raggio; il mouse gira subito), pendenze con `pendenzaCavallo` nel verso di marcia
   (in discesa l'andatura scende da sola; F3 «pendenza: al più trotto / passo / non va»), stessi due cerchi contro gli
   ostacoli (contro un muro il cavallo si ferma invece di scivolarci lungo a 18 m/s; girando, se la groppa tocca, il
   corpo viene spinto fuori di poco), `sella()` = radice del cavaliere seduto nel sistema del corpo del cavallo (segue
   sobbalzo e beccheggio). `knight3d.js`: `aggiornaSella` con gli stessi snodi (anche divaricate e piegate, piedi
   verso le staffe, mani avanti alle redini, busto in avanti al galoppo, mantello accorciato del 30 % e alzato sulla
   groppa, ombra spenta), passaggio di 0,6 s dalla staffa alla sella con un piccolo arco; nessun oggetto, materiale o
   triangolo in più. `main.js`: E monta entro 3 m («E: monta in sella»), E smonta se il cavallo è quasi fermo e accanto
   c'è un punto libero (sinistra, destra, un poco indietro: percorribile, ≤ 35°, senza ostacoli, dislivello ≤ 0,8 m),
   altrimenti avviso; in sella le porte non si aprono, la persona vicina vince su «smonta»; F e Spazio spenti. Camera:
   perno 1,6 → 2,6 m e distanza ×6,5/4,2 con transizione morbida, la rotella resta libera. Forza in sella: quella
   della camminata ×0,7 (`isMounted` = in sella e con vigore), in piano zero, la salita costa. **Vigore** (rivisto con
   l'utente il 28/11, poi di nuovo lo stesso giorno: «una sua resistenza dovrà averla» anche al passo e al trotto, così nei
   viaggi si gestisce quella del cavallo oltre alla propria): un punto ogni 2.000 m al passo, 800 al trotto, 250 al
   galoppo (il ronzino, 20, fa ~40 km al passo, ~16 al trotto, ~5 al galoppo); recupera solo da fermo, pieno in un Passo
   (18 minuti reali); senza cavaliere in sella non si stanca; a vigore 0 solo il passo e niente sconto. Il diario
   compatto mostra la barra «Cavallo» e la strada che resta all'andatura tenuta («~12 km al trotto»), sotto il 25 %
   «stanco: fallo riposare». A Forza 0 in sella si trotta ancora, ma non si galoppa. In Libera il ronzino è ora in `Knight.cavallo` (anche nei salvataggi di prima). Cambio di Scena in sella:
   il cavallo sotto il cavaliere (il salvataggio della posizione è il passo 4). `&sella` nel percorso di prova (accordo
   con M1): sale in sella e usa perno e distanza della camera in sella; il riquadro dice «cavallo: a piedi/in sella».
   Misure in headless: cavaliere 87 chiamate e 15.084 triangoli a piedi, **86 e 15.082 in sella** (l'ombra spenta),
   cavallo 15 e 5.536 come prima. Provato in Node (velocità, curve, discesa a 25°, salita a 32° rifiutata, Forza e
   vigore) e in headless (monta con E, seduto sulla sella, camera 2,6 / 6,5 m, galoppo, cambio di blocco, smonta).
   **Cambio di blocco al galoppo.** Il blocco si rifà quando il cavaliere è a 650 m dal centro: al galoppo ogni ~36 s
   (non ogni 2 minuti: dal nuovo centro mancano di nuovo 650 m), a piedi di corsa ogni ~2,4 minuti. La preparazione
   ha 350 m di margine prima del bordo, cioè ~19 s al galoppo. Misura in headless (seme 570549, in sella, CPU
   lenta, ~1,3 FPS): 1.250 pezzi in 364 fotogrammi, **pezzo più lungo 188 ms** («dopo acque», atomico; poi
   cottura dell'orizzonte 44–72, acque 56), scambio 16 ms, primo fotogramma dopo lo scambio 856 ms contro una mediana
   di 760 (in headless i fotogrammi non dicono nulla della scheda). [Probabile] sul PC dell'utente quella preparazione
   sta sotto i 10 s, quindi a 18 m/s si chiude ben prima del bordo; lo scatto è quello di sempre, ma al galoppo capita
   ~4 volte più spesso. [Ipotesi] il pezzo «dopo acque» sul PC vale 50–60 ms. Da misurare su Pages con F3 (ms del
   cambio); se si sente, la strada più semplice è spezzare quel pezzo (PR separata), non limitare il galoppo.
4. **Partita e viaggio.** Ronzino alla partita nuova, salvataggio (posizione, in sella), cambio di Scena con il cavallo
   accanto, Carta con `METRI_PER_PASSO_CAVALLO` se si parte in sella; note in `EARLY_GAME.md` e `GDD.md`. *Prova:*
   ricaricare la pagina in sella e a piedi; viaggio sulla Carta e ritorno in Scena.
   **Stato: fatto, da provare dall'utente** (via dell'utente il 28/11). Ronzino: in Libera è in `Knight.cavallo` dalla
   partita nuova (anche nei salvataggi di prima, passo 3); in Storia si compra dallo stalliere (G1 passo 3, al posto del
   «ronzino alla partita nuova» di questo piano) e da lì funziona allo stesso modo. Nel salvataggio (e quindi nei file
   JSON del menu): `Knight.cavallo` con il vigore, `Knight.inSella`, e nella Scena `cavallo: { dx, dz, direzione }`, la
   posizione del cavallo a piedi rispetto al cavaliere. Alla ripresa: in sella si riprende in sella (cavallo sotto,
   camera in sella); a piedi il cavallo torna dov'era (accanto, o rimasto indietro fino a 400 m) se il punto è libero,
   altrimenti accanto. Cambio di Scena (Carta, risveglio): accanto, o sotto se in sella; cambio di blocco: stato e
   tracce spostati con il cavaliere (passo 2). Bisacce (#272): seguono `Knight.cavallo`. Carta: i cerchi dei 10 e 20 km
   dicono anche le ore a cavallo (`METRI_PER_PASSO_CAVALLO`, ~metà); il viaggio sulla Carta con il tempo che passa non
   c'è ancora (in Libera il clic sposta e basta), quindi `METRI_PER_PASSO_CAVALLO` si userà lì. Provato in Node
   (salvataggio e ripresa: in sella, vigore, posizione del cavallo) e in headless (ricarica a piedi e in sella).

- **Correzioni dopo la prova dell'utente (29/11)**: girando (in sella o seguendo) il cavallo fa i passi mentre ruota,
  invece di girare con gli zoccoli che strisciano: la fase delle gambe avanza anche con la rotazione (0,7 m di passi per
  radiante) e la rotazione chiesta col mouse si consuma a velocità da cavallo (~2,2 rad/s da fermo, 0,8 al galoppo)
  invece che di colpo. Trotto più lento a parità di velocità: ciclo 2,6–3,7 m (a 8 m/s 2,3 passi al secondo, prima
  ~3). Galoppo a falcate più lunghe: ciclo 4,6–7,2 m (a 18 m/s 2,5 al secondo, prima ~3,5), zoccolo più alto,
  escursione a terra fino a 1,4 m (gomito e grassella scorrono fino a ±0,28 m).
- **Passo e trotto in sella rivisti (18/12, richiesta dell'utente)**: passo 2,4 → 2,8 m/s, trotto 8 → 9 (galoppo
  invariato, anche nell'animazione). Falcata = appoggio × ciclo alla velocità di sella, così lo zoccolo a terra resta
  fermo: passo ciclo fino a 2,0 m, appoggio 0,6, falcata 1,2; trotto ciclo 2,6–4,0 m, appoggio 0,3 (sospensione: tutti
  e quattro staccati due volte per ciclo), zoccoli che si staccano di scatto, corpo più basso a metà appoggio e più alto
  nella sospensione (±3,5 cm). Al passo e al trotto i posteriori appoggiano 10 cm più sotto il ventre e il corpo si
  abbassa più in fretta dove la gamba non arriva. Galoppo → trotto sotto 9,6 m/s. Misura in Node (terreno piano):
  velocità dello zoccolo a terra prima 0,46 (passo) e 1,46 m/s (trotto), ora ~0 (90° percentile 0,04 e 0,07);
  trotto con tutti gli zoccoli staccati il 40 % del tempo (prima 11 %).
- **Camera in sella (18/12, richiesta dell'utente)**: vista centrale dritta alle spalle del cavallo, oltre alle due di tre
  quarti; Q passa centro → destra → sinistra (`VISTA_SELLA` in main.js, si parte dal centro, la scelta resta in
  `kd.vistaSella`), il cambio è morbido (~0,5 s). Nella centrale la camera sta 0,6 m più in alto (`cam.cfg.sopra`):
  misura in Node con la testa del cavaliere a ~2,55 m, strada coperta fino a 6,5 m davanti invece di 8,6, testa al 38 %
  dell'altezza dello schermo e orizzonte al 70 %. Tolta la zona in cui girava solo lo sguardo del cavaliere (29/11):
  il giro di mouse e tasti va subito al cavallo a ogni andatura; da fermo e al passo il cavallo si gira di 0,3 rad in
  0,15 s invece di 1,4 s, al più 2° per fotogramma (niente scatti). A piedi non cambia nulla.
- **Galoppo (18/12, via dell'utente)**: stessa regola, velocità invariata (18 m/s): appoggio 0,3 → 0,18 e falcata
  1,4 → 1,3 (= appoggio × ciclo a 18 m/s, ciclo 7,2 m), zoccoli che si staccano di scatto; anche al galoppo i posteriori
  appoggiano più sotto il ventre e il corpo si abbassa in fretta dove la gamba non arriva. In Node: zoccolo a terra
  6,33 → ~0 m/s (90° percentile 0,05), tutti e quattro staccati il 48 % del tempo (prima 22 %).
- **Il cavallo segue sui pendii ripidi (18/12, decisione dell'utente)**: senza cavaliere in sella sale e scende quanto
  lui (`pendenzaSegue` 40°, prima 28° in salita e 30° in discesa), oltre quei limiti solo al passo e piano (×0,5 →
  ×0,3 della velocità al passo); resta indietro e recupera in piano lungo le tracce (tenute per ~200 m invece di 80).
  Dopo un pendio che lo ha rallentato segue fino a 160 m di distacco invece di fermarsi a 60. In sella i limiti
  restano 28° e 30°; acqua profonda e pareti (oltre 40° nella marcia, 48° di terreno) restano vietate; la ricomparsa
  resta solo col fischio. Prova in Node (rampa di 100 m, cavaliere alla corsetta con la sua curva di pendenza, poi 60 m
  in piano): pendii di 29–40° in salita e in discesa, il cavallo raggiunge il cavaliere da solo in 10 casi su 10 (prima
  0 su 10: restava fermo e serviva il fischio), da 6 s a ~2 min dopo che il cavaliere si è fermato; a 44° non sale.
  Più svelto (18/12, richiesta dell'utente): oltre i limiti ×1 → ×0,8 della velocità al passo (era ×0,5 → ×0,3),
  sempre al passo; nella stessa prova arriva da 1 a 24 s dopo che il cavaliere si è fermato (prima fino a ~2 min).
- **Il cavallo riposa nei salti di tempo (19/12, segnalazione dell'utente)**: un solo punto, `Calendar._riposoCavallo`,
  chiamato da `avanza`, `avanzaMinuti`, `avanzaFinoA` e `avanzaAllaProssimaOra` (pasti, lavori, soste, notti, attese,
  Avanza); il cammino e il viaggio sulla Carta (`avanzaFrazione`, `avanzaTempoReale`, `avanzaMetri`) non riposano. Tolte
  le tre chiamate a mano (notte sulla Carta, sosta del viaggio, T) per non contare due volte. Il combattimento riposa il
  cavallo solo a piedi: in sella combatte (`Calendar.cavalloInMoto`). In Node da vigore 10: pasto in taverna → 12,2
  (prima 10), 6 ore di lavoro → 50 (prima 10), sosta R → 30 (prima 10), notte 67,8 e T 70 invariati, viaggio in sella
  3 km al passo 8,5 invariato. Insieme: a piedi al passo col cavallo in Scena si recupera il terzo del riposo come senza
  cavallo (prima niente), e da fermi con la camminata inserita il riposo non si conta più due volte.
  Il cavallo senza nessuno in sella che segue al passo recupera un terzo del riposo da fermo (`RECUPERO_CAMMINATA`, come
  il cavaliere); al trotto e al galoppo, per recuperare la distanza, niente. In 1 Passo da vigore 10: fermo → 30, al
  passo → 16,7, al trotto → 10, in sella al passo → 10.
- **Sentieri di traverso su pendii ripidi (18/12, segnalazione dell'utente nelle Dolomiti: «se passo io deve passare
  anche lui»)**: col cavaliere vicino il cavallo puntava a un posto 4,5 m di lato a lui, sul pendio fuori dal sentiero;
  arrivato al bordo le pareti (oltre 48°) lo fermavano e dopo 2,5 s smetteva di seguire. Ora: il posto accanto e la
  linea dritta devono essere liberi anche da pareti, altrimenti resta dietro sulle tracce; se si blocca andando dritto
  segue le tracce per 6 s; dove sono passati i piedi del cavaliere (entro 1,2 m dalle tracce) una parete non lo ferma;
  sul posto si può voltare anche se testa e groppa sporgono sul ripido. Prova in Node (sentiero curvo largo 1,2–1,8 m
  su pendii di 50–60°, cavaliere al passo e alla corsetta): bloccato prima 10 casi su 10, ora 0; fuori dall'asse del
  sentiero al più 0,34 m. Le prove dei pendii (29–40°: 0 fischi; 44°: non sale) restano uguali.
  Testa (stessa richiesta): muso più tozzo (largo ~0,16 m invece di 0,13, più corto in punta e arrotondato) e raccordo
  con il collo più tondo: il collo non si assottiglia più in cima ma finisce largo dentro la testa, cranio e ganasce
  partono più indietro e si sovrappongono al collo, e un'ellissoide di «gola» riempie l'angolo sotto la nuca. Narici,
  occhi, guance e morso spostati sulla superficie nuova. 5.656 triangoli (prima 5.536), stesse 15 chiamate.
  Corpo e zampe (stesso giorno, «un cilindro orizzontale con le zampe a stecchino»): tronco più profondo alle spalle
  (0,38 m sotto l'asse) e alla groppa (0,36), ventre più alto in mezzo (0,31–0,32), più largo a spalle e anche; parte
  alta delle gambe (avambraccio, coscia) più grossa e larga fin sotto il ventre, dove la gamba esce dal corpo, invece di
  restare nascosta dentro; ginocchio, garretto e stinco un poco più robusti; due rilievi sotto petto e groppa raccordano
  il tronco alle gambe. Nessun triangolo in più. **Redini**: due strisce di cuoio (prismi a 3 facce, 10 tratti) dal
  morso lungo i lati del collo fino alle mani del cavaliere in sella (`knight.mani()`, dopo la sua posa) o all'arcione
  quando nessuno le tiene; una mesh in più rifatta a ogni fotogramma (120 triangoli, stesso materiale del corpo).
  Totale: 5.776 triangoli, 16 chiamate, 13 oggetti (le redini non sono uno snodo: il tetto di 12 snodi resta).
  Testa e collo, terza revisione (stesso giorno, «muso ancora cilindrico, poca differenza tra muso e testa; chinandosi
  il fondo del collo spunta dalla schiena come un pezzo di legno»). Testa: cranio e ganasce larghi 0,25 m (prima 0,21),
  canna nasale stretta a 0,12 m a metà, muso che si riallarga a 0,155 m su labbra e mento; rilievi di ganascia e arcata
  più marcati, fianchi della canna appena incavati; guance dei finimenti in 4 tratti che seguono il fianco, occhi e
  morso spostati sulla superficie nuova. Collo: la prima sezione stava sul tratto in salita dietro il perno e il suo
  bordo alto finiva ~17 cm dietro, così brucando (collo ruotato di ~1,4 rad) si alzava come una leva fino a 19 cm sopra
  la schiena; ora il collo parte sul perno (z 0,52) e sporge al massimo 4 cm (la criniera sul garrese), misurato in
  Node contro il profilo del tronco. Totale: 5.912 triangoli (testa a 18 suddivisioni), 16 chiamate.
  Testa, quarta revisione (30/11, «testa e muso ancora troppo piccoli e fini, il muso più grosso del tratto prima»):
  la canna era alta solo 0,11 m contro 0,14 del muso (strozzatura di profilo). Ora ~15 % più grande e l'altezza scende
  sempre dalle ganasce (0,27 m) alla canna (0,16) al muso (0,16); larghezze cranio 0,27, canna 0,16, muso 0,17;
  lunga 0,67 m (era 0,645). Cima del collo e gola più piene alla nuca. Brucando il muso resta a ~0,19 m da terra.
  Stessi triangoli.
  Subito dopo («effetto fiammifero»: muso più largo della canna e degli occhi): la larghezza ora cresce sempre dal
  muso (0,14 m) alla canna (0,18) agli occhi (0,24) al cranio (0,27); tolto l'incavo ai lati della canna, muso scuro
  meno gonfio.
  **Sguardo in sella** (chiesto dall'utente il 29/11): da fermo e al passo il giro (mouse o A/D) va prima alla testa del
  cavaliere, e con lei alla camera, fino a 0,6 rad (~34°: 70 % testa, 30 % busto), mentre il cavallo tiene la rotta;
  solo l'eccesso fa girare il cavallo (con i tasti, a testa girata del tutto). Girando dall'altra parte la testa torna
  prima avanti. Camminando senza girare per 1,5 s la testa torna avanti da sola (0,35 rad/s); al trotto e al galoppo
  torna subito (1,5 rad/s) e il giro va tutto al cavallo. `cavallo.stato.sguardo` → `sella().sguardo` →
  `knight.stato.sguardo` (0 a piedi) → la camera mira a `direzione − sguardo`. Valori in `CAVALLO_CFG.sella.sguardo`.

### Accordi con le altre sessioni (novembre 2026)

- **M1 - Grafica**: la posa in sella in `knight3d.js` la fa questa sessione, con gli stessi snodi e le stesse misure,
  nessun materiale nuovo, nessun oggetto o triangolo in più e il mantello piegato o accorciato in posa per non
  compenetrare la groppa. Il diff va a M1 prima del merge. `&sella` in `prestazioni.js`: il percorso senza `&sella`
  resta identico; in sella si usano perno e distanza della camera in sella. Nel riquadro va una riga
  «scena: … · cavallo: a piedi/in sella». Base sulla UHD 730: personaggi 0,1 ms, edifici 0,3 ms alla partenza.
- **Vegetazione**: `spingiFuori` non cambia. I muretti a secco attorno ai borghi (tre cerchi da 0,4 m per tratto,
  varchi di 5 m) e le siepi dei campi (cerchi da ~0,75 m ogni 1,7 m, aperture di 2,6–6 m ogni ~45 m) bloccano anche il
  cavallo: passa dalle aperture o ci gira attorno. Erba al galoppo: si rifà ogni 5 m a fasce
  (tetto ~1,5 ms per fotogramma); a 13 m/s può restare indietro rispetto al cavaliere (piena entro ~50 m). Leve, da
  decidere insieme con i numeri del passo 3: `VICINO.rifai` più grande al galoppo, o un raggio diverso.
- **M6**: `suolo.suStrada` si riusa com'è. Il viaggio sulla Carta lungo le strade è rinviato alla milestone dei
  villaggi: se il viaggio in sella sulla Carta terrà conto delle strade, ci si coordina allora.

### Rischi

- [Probabile] il galoppo a 13 m/s fa emergere scatti nello streaming della vegetazione: se succede, si coordina con la
  sessione Vegetazione (o si limita il galoppo nel bosco, che è anche realistico).
- [Ipotesi] le tracce non bastano nei punti stretti del borgo: il cavallo aspetta e si fischia; una ricerca di percorso
  vera si fa solo se serve.
- Il cavaliere è ancora 86 oggetti (`PRESTAZIONI.md` passo 5): con il cavallo le chiamate dei personaggi salgono di ~12,
  dentro le 120 del budget.

## Cielo e meteo (in parallelo a M7) — piano da approvare

> Avviata dalla sessione «M1 - Grafica» su richiesta dell'utente (novembre 2026), in parallelo a M7. Riferimenti:
> M5 «Ciclo giorno/notte» (sopra), `docs/GRAFICA_3D.md` «Foschia e visibilità», `docs/PRESTAZIONI.md` (budget
> «acqua, cielo, effetti» 1,5 ms GPU e ≤ 10 chiamate; oggi 0,3–0,6 ms). **Stato: piano approvato dall'utente (21/11/2026)** con le
> decisioni 7–10 qui sotto; passo 0 in corso.

**Decisioni già prese dall'utente.**
1. File nuovo **`js/3d/cielo.js`** (deroga alla regola 2): ci va tutto ciò che è cielo, oggi in `main.js` (`COLORE_CIELO`,
   `CICLO`, `posizioneSole`, luci sole/luna/emisfera e loro colori, `NEBBIA`, `aggiornaNebbia`, `VISIBILITA`,
   `farDelGiorno`, `visibilitaDelGiorno`). In `main.js` restano gli agganci.
2. **Meteo solo grafico:** nessun effetto su Forza, velocità, incontri. Gli effetti sul gioco verranno con la logica.
3. **Meteo a periodi** (parole dell'utente: «un meteo fisso per ogni diversa ora progressivamente… al massimo ogni 2/3
   ore canoniche… per adesso senza sfumature»): il meteo resta fisso per **2–3 ore canoniche** (36–54 minuti reali a ×10),
   deterministico da seme e tempo di gioco; al cambio di periodo può cambiare **di colpo**, anche dentro la Scena.
   Nuvole ferme, nessuna transizione per ora. Il sole continua a muoversi (un giorno ~2 h 24 min reali).
4. **Continuità:** un periodo è vicino al precedente («non si può andare da tempo caldo a neve»): passi piccoli su una
   scala di stati, legata a stagione e clima della regione.
5. **Pioggia o neve secondo il luogo:** con lo stesso stato di precipitazione, sotto la quota della neve piove, sopra
   nevica; la quota dipende da quota, latitudine e stagione. Salendo in montagna nella stessa Scena si passa dalla pioggia
   alla neve.
6. **La foschia per giorno di M1** (densa / normale / limpida) è sostituita dal meteo, con lo stesso ritmo a periodi.
7. **Periodi variabili di 2 o 3 ore canoniche** (21/11/2026).
8. **Foschia standard** (21/11/2026, «la foschia lasciala standard indipendentemente dall'ora»; scelta: «distanza fissa,
   meteo escluso»): di giorno la foschia finisce sempre alla stessa distanza (~65 km, la «normale» di M1) qualunque sia lo
   stato; si accorcia solo con la nebbia vera e le precipitazioni forti. La notte resta stretta come in M5. Niente tinta
   calda verso il sole al tramonto (non ora).
9. **Neve in pianura al Nord, ogni tanto** (21/11/2026): possibile anche a quota bassa nelle regioni settentrionali.
10. **Meteo per zona, tendenziale** (21/11/2026): non uguale in tutto il mondo, ma con tendenze secondo bioma e latitudine.
11. **Salti da 1 a 3 gradini con frequenza calante** (21/11/2026; esempi dell'utente: sereno → nuvoloso, nuvoloso → neve,
   velato → pioggia forte).

**Cosa c'è oggi** [Certo, dal codice]: `scene.background` è un colore unico uguale alla nebbia (niente sfumatura, sole,
luna, stelle, nuvole). La nebbia di giorno va da 1,5 km a 40–150 km (tiro del giorno, interpolato con continuità tra un
giorno e il successivo); di notte si stringe a ~110 m. La luna è una luce fissa alta a sud-est. Il clima del generatore è
già pronto per la neve: `temperaturaMare` e `umidita` per cella e `limiteNevi(t0, stagione)` in `js/mondo/carta.js`
(gradiente 0,0065 °C/m, scarti di stagione −9 / +8 °C), usati anche dalla vegetazione per la neve a terra. Tre cose
leggono la luce del sole e dovranno sapere quanto è «diretta»: ombre finte della vegetazione
(`vegetazione.aggiorna(…, sole.position, luceGiorno)`), ombre del suolo (`terrain.js`), ombre delle mura
(`materialeMuro` in `rocca3d.js`, che prende la direzione della luce direzionale più forte).

### Decisioni tecniche (proposte)

1. **Cupola del cielo:** una sfera attorno alla camera (raggio ~100 km, dentro il `far` di 130 km), disegnata per prima,
   senza nebbia né scrittura di profondità; uno shader solo: gradiente zenit → orizzonte, disco e alone del sole, disco
   della luna, nuvole. **Il colore all'orizzonte è il colore della nebbia** (stesso valore, calcolato in un punto): il
   terreno lontano sfuma nel cielo senza stacco, anche dalle alture dove l'orizzonte scende sotto la linea dell'occhio.
   1 chiamata.
2. **Nuvole ferme:** una texture di copertura (1024², rumore frattale da codice) **cotta sulla GPU** all'ingresso nella
   Scena e a ogni cambio di periodo, in render target creati una volta (nessuna texture nuova durante il gioco). Al cambio
   di periodo la cottura si fa a strisce in più fotogrammi in un secondo target, poi si scambia: nessun fotogramma oltre
   ~1,5 ms (regola di `docs/PRESTAZIONI.md`). Proiettata come uno strato a quota fissa (si stringe verso l'orizzonte e si
   perde nella foschia); lo shader la legge una volta per pixel e la illumina col sole del momento (bianche a mezzogiorno,
   rosate al tramonto, grigio scuro di notte). Forma per stato: cumuli sparsi, velo, coperto con chiazze più scure.
3. **Stelle:** ~2000 punti in una chiamata, solo di notte, spenti dove ci sono nuvole (leggono la stessa texture).
   Luna come disco nella cupola, nella direzione della luce lunare; fasi della luna dal giorno [facoltativo].
4. **Scala del meteo e periodi.** Il tempo di gioco si divide in periodi di 2 o 3 Passi (lunghezza tirata dal seme, confini
   sulle ore canoniche). Lo stato di un periodo è un indice su una scala:

   | Indice | Stato | Luce del sole | Visibilità (fine foschia) |
   |---|---|---|---|
   | 0 | sereno | piena | standard (~65 km) |
   | 1 | poco nuvoloso (cumuli) | piena | standard |
   | 2 | velato (sole con alone) | ×0,6 | standard |
   | 3 | coperto | ×0,2, emisfera più forte e grigia | standard |
   | 4 | precipitazioni deboli | ×0,1 | standard |
   | 5 | precipitazioni forti | ×0,05 | 8–15 km (cortina di pioggia o neve) |

   L'indice viene da un **rumore liscio sul tempo** (valore all'inizio del periodo), spostato dalle tendenze della zona:
   `umidita` della cella (umido → più nuvole e precipitazioni), bioma (sabbia e sud arido più sereni, palude più nebbia,
   montagna più nuvole), latitudine (il nord più coperto) e stagione. Tra un periodo e il successivo lo stato cambia di
   **1–3 gradini con frequenza calante** (decisione 11) [valori da tarare guardando]: di norma resta o cambia di 1; di 2
   circa una volta su 6; di 3 circa una volta su 20 (temporale d'estate velato → pioggia forte, fronte freddo al nord poco
   nuvoloso → neve). Si ottiene con il rumore liscio (passi di 0–1) più rari «salti» tirati dal seme per il periodo;
   le tendenze della zona restano, quindi niente neve dal caldo (la neve dipende comunque dalla temperatura del luogo). Niente catena da ripercorrere: lo stato di
   qualunque periodo si calcola direttamente, quindi è lo stesso caricando un salvataggio o tornando nello stesso luogo.
   **Nebbia vera** (inizio ~100 m, fine 0,6–2,5 km, luce ×0,3): non un gradino della scala ma una variante del sereno o del
   velato nei periodi di notte e del mattino, in autunno e inverno, nelle celle basse e umide [regola da tarare].
   **Regione:** la cella della Carta dove sta il cavaliere (dentro una Scena di 2 km è una sola o poche: si usa quella del
   centro della Scena, così il meteo non cambia attraversando un confine di cella).
5. **Pioggia o neve:** temperatura del luogo nel momento = `temperaturaMare` + scarto di stagione − 0,0065 · quota (le
   stesse costanti del generatore, importate da `carta.js`, non copiate), più uno **scarto del periodo** di ±4 °C (rumore
   liscio sul tempo: ondate di freddo e di caldo). Al nord la media annua al mare è ~−4 °C (`CLIMA.latitudine`): d'inverno
   lì nevica anche in pianura; in primavera e autunno solo nelle ondate di freddo; al centro solo d'inverno con un'ondata
   di freddo; al sud mai in pianura. Nevica dove è ≤ 0 °C, piove sopra +1,5 °C, in
   mezzo nevischio (una parte delle strisce diventa fiocchi). Si valuta alla quota della camera, a ogni fotogramma (costo
   nullo): salendo il versante la pioggia diventa neve. [Probabile] La neve che cade scende ~450 m sotto il limite della
   neve a terra (che usa la media della stagione sotto −3 °C): nevicate su prati ancora verdi, come accade davvero.
   Va bene all'utente: «ogni tanto deve essere possibile neve in pianura bassa se si è al Nord».
6. **Luci col meteo:** con poca luce diretta il sole cala e l'emisfera sale e si ingrigisce (luce diffusa); il cielo
   non è più azzurro. `cielo.js` espone `luceDiretta` (0–1) per chi disegna ombre finte (vegetazione, suolo, mura), che
   le attenua col cielo coperto. Le sessioni proprietarie decidono come usarlo (vedi «Accordi»).
7. **Precipitazioni attorno alla camera:** strisce sottili (pioggia) e fiocchi (neve) in una scatola di ~40 m che segue
   la camera; la caduta è animata nello shader dei vertici (nessun lavoro della CPU). 1 chiamata, poche migliaia di
   elementi (niente interni per ora, quindi nessun riparo da gestire).
8. **Per le prove:** `?meteo=0…5` o `?meteo=nebbia` forza lo stato; il pannello `F3` mostra stato, periodo (inizio e fine),
   visibilità, temperatura del luogo, `luceDiretta`. Il percorso di prova usa il sereno se non indicato (numeri
   confrontabili con la tabella di `docs/PRESTAZIONI.md`); il caso peggiore si misura con `&meteo=5`.

**Budget** [Ipotesi, da misurare sulla UHD 730]: cupola con nuvole 0,2–0,4 ms (un pixel di cielo costa una lettura di
texture), stelle < 0,05, precipitazioni 0,1–0,3; cottura delle nuvole ~2–5 ms in tutto, a strisce. Con l'acqua (0,3–0,6)
si resta sotto 1,5 ms e ≤ 10 chiamate (cupola 1, stelle 1, precipitazioni 1). Memoria: due texture di nuvole, ~8 MB.

### Passi (ciascuno provato nel browser e dal percorso di prova `?seme=570549&prova`, anche `&centro=99937,43289`)

0. **Spostamento in `cielo.js`, comportamento identico.** Solo codice spostato; in `main.js` gli agganci (crea, aggiorna
   ogni fotogramma, nebbia sul punto osservato, testo per F3). Verifica: immagini headless a 4 ore (6, 12, 19:30, 0)
   identiche pixel per pixel prima e dopo; poi prova dell'utente.
   **Stato: fatto, da provare dall'utente.** `js/3d/cielo.js`: `creaCielo(scene)` crea sfondo, nebbia e le tre luci e
   restituisce `aggiorna(ora)` (false se l'ora è quasi la stessa), `aggiornaNebbia(camera, punto, conOrizzonte, seme,
   giorni)`, `invalida()`, `luceGiorno`, `sole`, `luna`, `emisfera`; esporta anche `CICLO`, `posizioneSole`,
   `visibilitaDelGiorno(seme, giorni)` e la modifica di `fog_vertex`. In `main.js` restano gli agganci: luci proprie di
   mura e castello e ombre finte di cavaliere e cavallo (dopo `aggiorna`), nebbia sul punto osservato, riga di F3.
   Verificato in headless (seme 570549, ore 6, 12, 19:30, 0): immagini identiche pixel per pixel, stessa nebbia;
   Tavullia e pannello F3 senza errori.
1. **Cupola a gradiente, sole e luna, alba e tramonto.** Zenit più scuro e saturo, orizzonte = nebbia; al crepuscolo il
   cielo è caldo verso il sole e freddo dalla parte opposta (la nebbia resta di un colore solo).
   **Stato: fatto, da provare dall'utente** (insieme al passo 0). `creaCupola` in `cielo.js`: sfera `cielo-cupola` di 5 km
   attorno alla camera (segue qualunque camera la disegni), disegnata per prima, senza profondità né nebbia; 48×24
   segmenti, uno shader leggero (nessuna texture). Colori in `CICLO.colori` (`zenitGiorno`, `zenitNotte`,
   `zenitCrepuscolo`, `alonCrepuscolo`, `discoLuna`): all'orizzonte e sotto è il colore della nebbia (in headless nessuna
   riga tra terreno lontano e cielo, anche dalle alture); fascia calda bassa dalla parte del sole tra ~14° e −8° di
   altezza; disco del sole di 0,75° (più grande del vero, per vederlo dalla vista di gioco) con due aloni; luna di 0,6°
   nella direzione della luce lunare (fissa, alta a sud-est), solo di notte. Nel percorso di prova la cupola finisce in
   «resto» finché non entra in `main` il gruppo «cielo» di M1.
2. **Stelle di notte.** **Stato: fatto, da provare dall'utente.** `creaStelle` in `cielo.js`: 2400 punti (`cielo-stelle`,
   una chiamata di disegno, nessuna texture) su una sfera di 120 km dentro la cupola, disegnati dopo di lei e con il test
   di profondità (il terreno le copre). Luminosità con curva ripida (poche luminose, molte deboli) e colore per stella
   (bianco-azzurro → giallo-arancio); **fascia più fitta** come la Via Lattea, inclinata di 62°; sempre le stesse (sorteggio
   da un seme fisso). Si spengono verso l'orizzonte (foschia) e sotto non ci sono. Si accendono col buio
   (`uNotte` da −12° a +2° di altezza del sole, curva 1,4: prima le più luminose) e **tutto il cielo ruota** attorno alla
   polare, alta 44° a nord, un giro in 24 ore: le costellazioni sorgono e tramontano. La dimensione in pixel segue la
   risoluzione vera (`renderer.getPixelRatio()`), quindi non cambia con la qualità né con la risoluzione adattiva.
   Verificato in headless (nessun errore; giorno senza stelle, notte con stelle e cielo diverso tra le ore; mondo generato
   e Tavullia; profondità invertita e logaritmica; qualità bassa). Costo da misurare sulla UHD 730 col percorso di prova.
3. **Meteo a periodi senza nuvole disegnate:** scala, periodi, regione, foschia standard al posto di quella per giorno,
   luci, `?meteo=`, F3. Qui si provano con M7 le mura col cielo coperto e con Vegetazione le ombre finte.
4. **Nuvole ferme** per stato, illuminate dall'ora, ricotte a strisce al cambio di periodo.
   **Sostituito (richiesta dell'utente, 12/12/2026): nuvole nello shader, lente nel vento, senza texture. Stato: fatto,
   da provare dall'utente.** Un solo oggetto, `cielo-nuvole` in `cielo.js` (`creaNuvole`, costanti `NUVOLE`): un piano a
   quota 2200 m (almeno 1200 m sopra la camera), 60 × 60 km, che segue la camera in pianta; per ogni pixel di cielo un
   rumore frattale a 4 ottave (forma) e 2 ottave spostate verso il sole (ombra propria), niente texture né cottura. Il
   vento sposta il disegno (6 m/s di tempo vero × forza dello stato, direzione per periodo). Colore: la parte al sole
   prende il colore del sole e l'arancio dell'alone al crepuscolo, la pancia lo zenit verso il grigio e il rosa al
   crepuscolo, di notte appena più chiare del cielo; col coperto tutto va verso il grigio. Lontano (oltre 9 km) le nuvole
   si perdono nel colore dell'orizzonte; col coperto lo strato arriva fino al bordo. Tone mapping e spazio colore come la
   cupola (accordo con PRESTAZIONI). Stelle non ancora spente sotto le nuvole.
   **Meteo minimo** (parte del passo 3): `meteoDelPeriodo(seme, giorni)` — periodi di 2 o 3 Passi (ogni blocco di 5 Passi
   si divide 2 + 3 o 3 + 2 dal seme), stato 0–5 da un rumore liscio sul numero del periodo (fra periodi vicini quasi
   sempre ±1). Distribuzione su 5 semi × 60 giorni: sereno 26 %, cumuli 23, velato 18, coperto 17, pioggia debole 11,
   forte 5. Per ora cambia **solo le nuvole**: luce, foschia, regione e bioma, pioggia restano ai passi 3 e 5.
   `?meteo=0…5` lo forza, F3 lo mostra. Per i link di prova `?visita&ora=H` fa cominciare la visita all'ora H.
   Costo: +1 chiamata, 2 triangoli; GPU da misurare sulla scheda dell'utente (in headless non ci sono i tempi GPU). Il
   riflesso delle nuvole nell'acqua non c'è: l'acqua riflette il colore della nebbia, che il meteo non cambia ancora.
   **Misura dell'utente (13/12/2026, partenza, `&meteo=3`, 1884×917, MSAA 4×): cielo 1,4 ms (prima ~0,4), acqua, cielo
   ed effetti 1,8 su 1,5.** Rimedio: le nuvole stanno **dentro la cupola** (nessun oggetto né passata in più: ogni pixel di
   cielo si calcola una volta) e il rumore si legge da una texture 256² **generata da codice** all'avvio (`texturaRumore`,
   nessun file): 3 letture per la forma e 1 verso il sole al posto di ~24 calcoli di rumore. Lo strato è un piano
   «infinito» (raggio sulla vista per pixel), quindi col coperto arriva fino all'orizzonte. Le stelle si spengono in
   proporzione alla copertura. Da rimisurare.
7. **Aria (prospettiva aerea di giorno)** — assegnata dal cardine il 13/12/2026 dopo la segnalazione dell'utente («anche in
   lontananza hanno la stessa luce»). **Stato: fatto, da provare dall'utente.** In `cielo.js` (`ARIA`), dentro i blocchi
   della nebbia di Three.js (`fog_vertex`, `fog_fragment`): uno strato esponenziale con la quota (densità 7,5·10⁻⁵/m a
   150 m, spessore 650 m) integrato lungo la vista, quindi più spesso nelle valli e più sottile sulle creste; il punto
   schiarisce verso l'azzurro chiaro dell'orizzonte e perde metà della saturazione del velo, con un tetto del 55 %.
   Circa 15 % a 3 km e 35 % a 8 km in fondovalle. Più forte col meteo (×0,9 sereno → ×1,9 pioggia forte) e nei giorni di
   foschia (×√(65 km / far del giorno), 0,7–1,4); spenta di notte (luce del giorno²). Calcolata **per vertice** (liscia
   con la distanza): per pixel restano due miscele. Uniformi condivise da tutti i materiali di Three.js (aggiunte a
   `ShaderLib` prima della compilazione); uno ShaderMaterial con `fog: true` senza quelle uniformi la vede spenta.
   `?aria=0` la spegne per confrontare.
5. **Precipitazioni attorno alla camera** (pioggia, nevischio, neve secondo la temperatura del luogo) **e nebbia vera.**
6. **Chiusura:** percorso di prova sereno e con `&meteo=5`, righe nella tabella di `docs/PRESTAZIONI.md`, documenti
   aggiornati (`docs/GRAFICA_3D.md` «Foschia e visibilità» rimanda qui).

### Accordi con le altre sessioni (da prendere)

- **M1 - Grafica** (risposta ricevuta): spostamento della foschia in `cielo.js` e sostituzione col meteo confermati. Gruppo
  «cielo» nel profilatore pronto sul branch di M1 `claude/keen-gauss-74qlkn` (da unire con l'ok dell'utente): ci rientra
  ogni oggetto figlio diretto della scena con nome che comincia per «cielo» (`cielo-cupola`, `cielo-stelle`,
  `cielo-precipitazioni`); «acqua, cielo ed effetti» somma cielo e resto contro 1,5 ms. Per questo la cupola è una mesh e
  non `scene.background` (lo sfondo nel percorso per gruppi finirebbe in «ter. blocco»).
- **M7:** `materialeMuro` scurisce fino a ×0,38 le facce girate dalla luce più forte; col cielo coperto la luce più forte
  resta il sole indebolito e le mura avrebbero ombre nette sotto un cielo senza sole. Proposta: attenuare con `luceDiretta`.
- **Vegetazione:** ombre finte attenuate con `luceDiretta`; conferma che la neve a terra resta solo da `limiteNevi`
  (la neve che cade non imbianca il suolo: niente accumulo per ora).
- **M6:** l'orizzonte usa la nebbia di scena: nessun cambio atteso; `cielo.js` importa da `carta.js` `CLIMA` e legge
  `temperaturaMare` e `umidita` della Carta (solo lettura).

### Rischi

- [Probabile] Il punto delicato è l'orizzonte: se il colore della cupola in basso e quello della nebbia non coincidono
  esattamente si vede una riga. Si calcolano nello stesso punto.
- [Probabile] I cambi di colpo (decisi dall'utente) si notano di più col cielo coperto ↔ sereno: luce, ombre e nuvole
  cambiano nello stesso fotogramma. È il comportamento voluto per ora; le transizioni sono il seguito naturale.
- [Ipotesi] Nuvole proiettate su uno strato piatto possono sembrare «dipinte» vicino all'orizzonte; si sfumano lì.
- [Certo] Dopo lo spostamento, `main.js` e `cielo.js` si toccano da più sessioni: modifiche minime e `main` unito spesso.

### Decise con l'utente (21/11/2026)

Periodi variabili 2–3 ore canoniche; foschia calda al tramonto non ora; neve anche in pianura al Nord, ogni tanto; meteo
tendenziale per bioma e latitudine; foschia di giorno a distanza standard per ogni stato (decisioni 7–10 sopra).

## Carta: simboli, legenda, meno righe (richiesta dell'utente, novembre 2026) — da provare

- **Segni più grandi** (non le rocche, già leggibili) con un alone chiaro dietro al tratto (`conAlone`), perché ponti e
  valichi si perdevano nel disegno di altimetria e terreno: valico 4,5 → 6,5 px, ponte e guado 4 → 5,5, siti 2,4/3,2 →
  3,4/4,4, punti panoramici 3,5 → 4,2, forcelle 3 → 4 (`SEGNI`).
- **Legenda dei simboli** in un pannello a destra della Carta, disegnata con gli stessi segni (`segnoValico`,
  `segnoPonte`, `segnoGuado`, `segnoRocca`, `segnoSito`, `segnoTriangolo`): scala del livello mostrato, luoghi, siti,
  passaggi, classi di strada, rilievo. Ogni segno su un riquadro color pergamena, così i tratti scuri si leggono anche
  sul fondo scuro del pannello.
- **Meno righe**: in alto resta `seme · dimensioni · zoom · curve`; le statistiche e le verifiche del generatore (fasce,
  biomi, varietà, rocche, siti, istogramma) stanno dietro al pulsante **Dettagli**, che le mostra in fondo insieme alle
  misure della generazione.

## Minimappa (richiesta dell'utente, novembre 2026) — fatta, da provare

Richiesta: «una minimappa che segue il cavaliere dall'alto, con zoom regolabile, che si possa allargare a circa 1/3
dello schermo per capire cosa ho nei dintorni o (solo per il test) spostarmi senza tornare alla Carta con M».
`js/3d/minimappa.js`, agganci in `main.js`, stile in `style.css`.
- In basso a destra (in alto a destra c'è il pannello di stato); l'indicatore dell'andatura sale sopra di lei. Solo nel
  mondo generato (a Tavullia non c'è); nascosta con la Carta aperta e durante il percorso di prova (misure confrontabili).
- Nord in alto (come la Carta), il cavaliere al centro con la freccia della direzione; il cavallo come pallino marrone
  (sul bordo, nella sua direzione, se è fuori vista). Scala e «N».
- **Tela 2D, nessun costo per la scena 3D.** Sotto: la Carta (1 pixel per km, colori «naturali» di `cartaVista.js`).
  Sopra: il rilievo fine di una finestra attorno al cavaliere (1,6 volte la vista; 1,3 allargata) con la stessa quota
  delle Scene (`quotaFinale`), colore naturale (bosco scuro, radure, roccia, neve), ombreggiatura, laghi, fiumi e mare;
  un campione ogni 2 pixel (3 allargata). Poi fiumi e strade (tracciato fine dove le Scene l'hanno cercato), luoghi
  maggiori e siti con i segni della Carta. Si ricalcola solo cambiando zoom o dimensione o avvicinandosi al bordo della
  finestra, a pezzi: **1,5 ms per fotogramma (3 allargata)**, la parte pronta si vede subito sopra quella vecchia.
  Misure in headless: finestra piccola ~280 ms di lavoro in tutto (~2–3 s di gioco a 60 FPS), allargata ~450 ms;
  ridisegno 0,3 ms (piccola, al massimo 25 volte al secondo) e ~3 ms in rendering software (allargata, 12 volte al
  secondo; sulla scheda vera la tela 2D è accelerata). In F3 la voce «minimappa» dei tempi CPU.
- Zoom: rotella sopra la minimappa, `+` / `−` (tastiera o pulsanti), da 0,5 a 256 m per pixel (piccola: ~100 m – 54 km
  di lato). Tre stati: **ridotta a icona** (un pulsantino «Mappa»), **piccola**, **allargata** (min(70 % dell'altezza,
  45 % della larghezza), stessa scala: si vede più terreno). `N` fa il giro icona → piccola → allargata → icona; il clic
  sull'icona la apre piccola, ⤢ alterna piccola e allargata, ▾ la riduce a icona. Zoom e stato ricordati nel browser
  (`kd.minimappa`).
- **Solo per le prove:** allargata, un clic porta lì il cavaliere (con il cavallo accanto). Dentro il blocco disegnato
  (riquadro tratteggiato) lo sposta e basta; fuori carica la Scena centrata lì come un clic sulla Carta (pausa di
  caricamento). Rifiuta mare e acqua profonda. Il puntatore mostra distanza, direzione e quota. Da togliere o
  sostituire quando ci sarà il viaggio vero.
- Limiti noti: niente edifici disegnati (solo i segni di luoghi e siti), niente case di campagna; la minimappa non ruota
  con la camera.

**Regola delle prestazioni** [decisa con l'utente, novembre 2026, dopo la misura: allargata, zoom tutto indietro, mondo
svelato, 20 FPS girando lo sguardo]: la minimappa, piccola o allargata, **rappresenta** il mondo ma non lo riproduce
alla definizione della Carta a tutto schermo (`M`), che resta il riferimento completo a gioco fermo. Il dettaglio
dipende dallo zoom (`MINIMAPPA.dettaglio`, lato della vista):
- **vicino** (fino a 3 km di lato): rilievo fine ombreggiato, tutte le strade (sentieri e carrarecce compresi), siti e
  luoghi;
- **medio** (fino a 15 km): rilievo fine ombreggiato, strade senza sentieri, siti e luoghi;
- **lontano** (oltre): solo il colore dei biomi della Carta a 1 km, senza ombreggiatura, acque, strade maestre
  semplificate e luoghi principali (rocche, città, monasteri). Nessun calcolo del rilievo fine.

La minimappa non deve mai costare più di qualche decimo di ms per fotogramma, a qualunque zoom e con qualunque parte del
mondo svelata. Come: tutto ciò che non si muove col cavaliere (terreno, acque, strade, segni, nebbia della conoscenza,
riquadro del blocco) sta in un **fondo in cache** largo una volta e mezza la vista, rifatto solo quando lo spostamento
esce dal suo margine, cambia lo zoom o cambia ciò che contiene (mentre il rilievo fine si calcola, al più ogni 250 ms);
a ogni ridisegno si copia il fondo spostato e si disegnano cavallo e freccia. Le linee fuori dal fondo si scartano dal
loro riquadro (calcolato una volta per finestra) e i punti più vicini di 1,5 pixel si saltano. Ridotta a icona non fa
nessun lavoro. Misure in `docs/PRESTAZIONI.md` (tabella della minimappa).

## Mondo generato in anticipo su una griglia fine (novembre 2026) — approvato dall'utente, in corso

> Decisione dell'utente: il tempo di generazione non conta più (anche ~10 s vanno bene); tutto ciò che si può
> calcolare prima va calcolato prima. Motivo: la mappa «a due livelli» (Carta a celle di 1 km che decide fiumi,
> valichi e strade; rilievo fine aggiunto dopo, zona per zona) è la radice di quasi tutti i difetti di integrazione
> segnalati (valichi su cucuzzoli, fiumi rialzati o in canyon, strade su pendii impossibili, tracciati che dipendono
> da dove si è già passati) e dello scatto di dettaglio della Carta zoomata (2–3 s di attesa a ogni zoom).

**Misure di partenza** (Node, seme 570549): Carta di oggi 3,8 s; tracciato fine di tutti i fiumi 0,8 s; di tutte le
strade 50 s (230 tratti, ~1360 km: troppo, va rifatto sulla griglia); rilievo `quotaMondo` su una griglia di 62,5 m di
tutta la mappa (1921 × 1441, 2,8 milioni di punti) 1,6 s; riempimento delle conche + direzioni del deflusso 0,8 s;
bacino 0,05 s. Prototipo: i corsi d'acqua che ne escono seguono le valli del rilievo fine (soglie da tarare).

**Piano** (passi in ordine; ogni passo provato prima del successivo):
- **G1 — Griglia del rilievo** (62,5 m, nel Worker, in cache con la Carta: ~11 MB per seme). La Carta zoomata e la
  Carta intera si disegnano dalla griglia: niente attesa allo zoom fino a 62,5 m, nessuno scatto tra i livelli.
  **G1 fatto** (da provare): `grigliaMondo` in `scena.js` (quota finale e livello dell'acqua a 62,5 m, con i percorsi di
  tutti i fiumi già cercati), nel Worker dopo strade e siti; `leggiGriglia` (bilineare; acqua dal punto più vicino). La
  Carta zoomata legge la griglia finché un campione copre almeno ¾ del passo (sotto, come prima). Seme 570549: 5,2 s nel
  Worker (headless), 22 MB in cache (quota e acqua; l'acqua si potrà comprimere). `VERSIONE_GENERATORE` `+griglia-1`.
  Ancora lenti al primo zoom: la ricerca dei percorsi dei fiumi e delle strade nella finestra (G2 e G6).
- **G2 — Idrografia sulla griglia**: deflusso (riempimento, direzioni, bacini) sul rilievo vero; i piccoli pozzetti si
  tagliano (l'acqua esce), le conche grandi diventano laghi; fiumi e torrenti come polilinee lisciate, con larghezza dal
  bacino. `carta.acque`/`carta.fiumi` a 1 km si ricavano da qui (compatibilità: clima, biomi, luoghi, verifiche).
  **G2, prima parte fatta** (da provare): `fiumiFini` in `scena.js`, nel Worker subito dopo la Carta (prima di luoghi,
  siti e strade): deflusso su `quotaMondo` a 62,5 m (conche riempite da mare, laghi della Carta e bordo; direzioni;
  bacini), corsi d'acqua da 20 km² di bacino, rete in tronchi (dalla foce si risale il ramo col bacino maggiore; gli
  affluenti finiscono esattamente su un punto del tronco), media mobile con gli estremi fermi. Sostituisce
  `carta.fiumi` nello stesso formato (`carta.fiumiFini`): Scene, scavo, Carta e strade li usano senza altre modifiche;
  niente più ricerca del percorso (`raffina`) né spostamento delle confluenze. Seme 570549: 97 corsi (prima 101 tronchi),
  2,1 s; regole del generatore superate; punti a canyon 0 su 395728 e 570549; fiumi più alti del terreno accanto di
  oltre 3 m ~1,5 % dei punti (resta un affluente parallelo al fiume principale a 90 m, 20 m più in alto). Restano a
  1 km: laghi, `ricevente`/`bacino` della Carta (strade e luoghi), statistiche dei fiumi nella riga della Carta.
  `VERSIONE_GENERATORE` `+fiumi-fini-1`.
  **Foci corrette** (segnalato dall'utente: fiumi che arrivano al lago su un terrapieno dritto, o finiscono centinaia di
  metri prima a un'altra quota): le foci del deflusso fine erano le celle di 1 km di mare e laghi, anche dove il terreno
  fine era ancora terra alta (fiumi finiti a 20–70 m sopra il mare) o, attorno ai laghi, conche sotto il livello che si
  colmavano in piani attraversati dritti e sopraelevati (fino a 19 m). Ora la foce è dove il terreno fine arriva al livello
  dell'acqua: ≤ 0 per mare e lagune, ≤ livello del lago vicino ai laghi. Pelo finale al mare tra −9 e 0 m (prima fino a
  +70); il caso a 19 m sparito. `+foci-1`. **Clic sulla Carta**: acqua o terra dalla griglia fine (`acquaNelPunto`), non
  più dalla cella di 1 km (prima «è mare» dove la Carta zoomata mostrava terra).
  **Foce a imbuto** (deciso con l'utente): misurato che negli ultimi 10 km i fiumi si allargavano solo del 5–30 % e i
  ruscelli costieri arrivavano al mare larghi 4–6 m. Ora negli ultimi metri (40 × la larghezza, tra 400 e 3000 m) il
  letto si allarga fino a 1,8–4 volte al mare (estuario) e 1,3–1,8 volte al lago (delta basso), di più per i fiumi
  grandi, e diventa più basso (profondità / √fattore). Esempi: 46 → 185 m, 24 → 103 m, ruscelli 4 → 7–10 m. Quarto
  valore dei punti di `carta.fiumi`. `+imbuto-1`.
- **G3 — Valli e alvei scavati nella griglia**: niente più `scavaFiumi` a posteriori; nella Scena `quotaFinale` =
  griglia interpolata + solo le ottave più fini (sotto ~250 m), smorzate negli alvei.
- **G4 — Valichi** sulle selle vere della griglia (spartiacque tra i bacini).
- **G5 — Luoghi e siti** (sessioni M7 e M8) leggono la quota dalla griglia: da coordinare.
- **G6 — Strade** (fase «A»): rete e tracciato fine sulla griglia, tutte in anticipo e salvate; la Carta mostra le
  strade vere e i blocchi non le cercano più (oggi 0,3–0,5 s per blocco).
  **G6 fatto** (da provare; anticipato su G3 perché si vede subito): `precalcolaStrade` cerca nel Worker il tracciato
  fine di tutti i tratti (dopo i siti, prima della griglia) e lo salva in `carta.stradeFini`; nella pagina `stradeScena`
  lo rimette ai tratti e lo indicizza. Prima la ricerca di tutte le strade costava 48 s: metà era la distanza di ogni
  cella da tutti i 135 piani dei luoghi; ora si guardano solo quelli vicini al tratto (stesso risultato, punto per
  punto) e il totale è 8 s. Strade nel blocco: da 300–550 ms a ~40 ms. Carta zoomata: strade vere subito. Costo: la
  generazione di una mappa nuova in headless passa da ~15 a ~22 s (si può scendere leggendo il terreno dalla griglia
  nella ricerca, ~4 s, o con più Worker). `VERSIONE_GENERATORE` `+strade-fini-1`.
  **Terreno base, fatto** (novembre 2026, dopo la segnalazione di M8: con 295 villaggi il precalcolo saliva a 14,6 s).
  `terrenoBase` (scena.js) calcola una volta, subito dopo le rocche, il terreno «senza strade» di tutta la Carta sulla
  stessa griglia di 62,5 m dei fiumi fini — rilievo, alvei e terrapieni, cioè `quotaFinale` meno lo spianamento delle
  strade — più il livello dell'acqua e una mappa dei versanti ripidi. Serve a due cose:
  - la ricerca dei tracciati legge la quota dalla griglia invece di ricalcolare il rilievo cella per cella (era il 58 %
    del suo tempo). Sui versanti oltre il 12 %, dove la griglia appiattisce dossi e incisioni e la strada ci finirebbe
    dentro, la quota si ricalcola esatta: senza questo le strade oltre il 25 % di pendenza passavano da 27 a 36 km e
    compariva una maestra al 38 %; con esso la qualità è la stessa di prima (27,5 km oltre il 25 %, 3,0 km oltre il 40 %);
  - la griglia del mondo (G1) parte da lì e aggiunge solo i ripiani delle strade — identica cella per cella (scarto
    massimo 0,00 m su 2,77 milioni di celle, acqua uguale), ma da 3,2 s a 0,25 s. Le celle dentro i terrapieni, dove
    `quotaFinale` applica strade e terrapieni nell'ordine inverso, si rifanno esatte: sono poche centinaia.

  Trappola trovata verificando l'uguaglianza cella per cella (si vedeva solo con i villaggi fitti di M8): il livello
  dei **laghi** non va passato a `spianaStrade` come se fosse alveo, o la strada non scava il suo ripiano in riva —
  0,4 m nel punto peggiore. Ora un bit di `flag` distingue il lago dall'alveo; l'altro è il versante ripido. Il terreno
  base cerca anche i percorsi dei fiumi su tutta la mappa prima di partire: misurando non cambia nulla (dopo G2 alla
  vecchia raffinatura resta poco da correggere), ma è la base di tutto il resto e non deve dipendere da quel caso.

  **Nel browser, la misura che conta** (Chromium headless, tre semi, con la densità di M8 in `main`): la sola
  generazione della Carta, somma delle fasi, passa da **15,4–17,9 s a 12,3–13,9 s**. Senza il terreno base la densità
  di M8 sfondava il budget di 15 s su tutti e tre i semi; con esso ci sta su tutti e tre. L'avvio completo (fino alla
  scena giocabile, quindi comprese mesh, vegetazione e orizzonte) passa da 20,6–23,5 s a 17,5–19,7 s: lì il guadagno
  è del 12 %, perché la parte 3D non è toccata. Nel browser il precalcolo delle strade rende meno che in Node
  (8,8 s contro 7,8 sul seme 570549): [ipotesi] la griglia è 22 MB e nel Worker leggerla rende meno che ricalcolare.

  Misure (Node). Seme 570549 con 78 villaggi: precalcolo 7,1 → 5,4 s, griglia 3,2 → 0,25 s, terrenoBase 1,0 s, e nel
  browser il mondo è pronto in 20,5 s invece di 24,2. Con la densità di M8 (264–298 villaggi), **sei semi, generazione
  completa da zero**: totale **16,6–19,0 s → 11,9–13,7 s**, cioè 4,7–5,3 s in meno sempre, e anche il seme peggiore
  resta sotto i 15 s di budget. Per tratto il precalcolo scende da 20 a 14 ms. Il terreno base (25 MB) viene
  liberato dopo la griglia: non va in cache né alla pagina. `VERSIONE_GENERATORE` `+terreno-base-1` (i tracciati
  cambiano di poco: 1346 → 1341 km, stessa qualità di pendenze).
- **G7 — Orizzonte** dalla griglia (oggi ~650 ms a ogni cambio di blocco): con la sessione M1.

Budget: generazione ≤ ~15 s con l'avanzamento a schermo; `VERSIONE_GENERATORE` cambia a ogni passo che cambia le Carte.
Le mesh 3D restano per blocco (tutta la mappa a 7,8 m sarebbe centinaia di milioni di vertici).

## Densità degli insediamenti e vicinanza all'acqua (novembre 2026) — misure e piano, da approvare

> Richiesta dell'utente: «villaggi e borghi castelli si trovavano per necessità nelle vicinanze di un fiume»; e
> «il mondo è troppo spoglio: una strada ogni 5/10 km, un villaggio lo stesso, castelli a 20/30 km… manca tutto il
> corollario di case isolate, villaggi e altro». I castelli in numero vanno bene.

**Misure di partenza** (seme 570549, terra 9849 km²):

| | Quanti | Uno ogni | Distanza mediana dal più vicino |
|---|---|---|---|
| Rocche, città e monasteri | 35 | 281 km² | 6,9 km |
| Villaggi | 78 | 126 km² | 4,9 km |
| Villaggi e ovili | 107 | 92 km² | 4,1 km |
| Tutti i luoghi (anche grotte, eremi, rovine) | 232 | 42 km² | 2,7 km |

Case isolate: solo nella campagna di rocche e borghi (10 e 4 per blocco di 2×2 km con una rocca, **0** nei blocchi
senza). Distanza dall'acqua: rocche 2,9 km mediana (97 % oltre 1 km), villaggi 1,7 km (65 % oltre 1 km).

**Fatto**: `mappaAcqua` e `distanzaAcqua(carta, x, z, dolce)` in `js/mondo/scena.js`: distanza dall'acqua a 125 m su
tutta la Carta, calcolata con i fiumi fini (5,5 MB, nessun costo di tempo apprezzabile), così chi sceglie i siti la
legge senza ricalcolare. Due mappe: da qualsiasi acqua e solo da acqua dolce (fiumi, torrenti, laghi interni)
[chiesto dalla sessione M8: un villaggio a 500 m da un fiume è normale, uno a 500 m dal mare su una costa a picco no,
e un mulino sul mare non esiste]. Provato su 163 punti di costa: nell'88 % l'acqua dolce risulta oltre 500 m più
lontana del mare.

**Fatto da M8** (siti sulla Carta, `js/mondo/siti.js`; `VERSIONE_GENERATORE` + `densita-1`, le Carte si rigenerano):
villaggi **253–297** (uno ogni 33–38 km², mediana dal più vicino 2,2–2,5 km), ovili **64–81**, **mulini 36–50** (tipo
nuovo, sempre sull'acqua dolce: mediana 31 m, mai oltre 140 m). Misure su otto semi, verifica automatica 8/8.
- **Vicino all'acqua**: la distanza si misura sul punto, non sulla cella, con la mappa fine di M6. Mediana **128 m**.
  Non bastava sceglierne la cella: la cella è larga 1 km e il punto finiva lo stesso a mezzo chilometro dal fiume.
  Tre cose insieme: griglia di ricerca a 9×9 **che sconfina un poco nelle celle vicine** (se il fiume scorre in quella
  accanto), filtro sul punto scelto (la cella si scarta e se ne prova un'altra), e il divieto di stare *dentro* l'acqua.
- **Difetto trovato dalla verifica**: sconfinando, il punto finiva in mare o in un lago. Cinque semi su otto avevano un
  villaggio o un mulino «in acqua». Ora le celle d'acqua si saltano anche fuori dalla cella di partenza.
- **Montagna** (richiesta dell'utente: «in montagna non ci sarà sempre quasi nulla, non rendiamo il mondo troppo
  realistico a scapito della giocabilità»). Misurato: i villaggi stavano al 3 % sopra i 600 m, contro il 22–27 % della
  terra. Non era la quota a frenarli, ma **l'acqua**: i fiumi del generatore nascono dove il bacino è grande, cioè in
  basso, e sopra i 600 m solo 29 celle su 1875 hanno acqua dolce entro 400 m. Tre interventi: il limite dell'acqua
  **cresce con la quota** (650 m in pianura, 2.200 m sopra i 900 m: un paese di montagna vive di sorgenti, che la
  Carta non disegna), montagna e roccia diventano abitabili sopra i 600 m, e **un quarto dei villaggi è riservato alla
  terra alta e si sceglie per primo** — senza la riserva le celle di pianura vincevano comunque tutti i posti.
  Risultato: **9–20 % dei villaggi sopra i 600 m**, mediana della quota da 160 a 183–216 m, i più alti a 1.700–1.800 m.
- **Tempo**: la generazione è 6,1–8,2 s; `precalcolaStrade` passa da 8 a **15–19 s** con 295 villaggi (misura in Node),
  oltre i ~15 s accettati. Riferito a M6 con i numeri, come d'accordo: la ricerca delle strade è sua.
- **3D**: nessun aggravio per blocco. Con la distanza minima di 1,8 km non capitano due villaggi nello stesso blocco di
  2 km; il blocco più affollato del seme 570549 ne ha uno solo, a 11 chiamate, e si carica in 2,3 s.

**Da decidere con l'utente**: case isolate e cascine anche fuori dalla campagna dei borghi (1–3 per blocco in pianura
e collina coltivata, nessuna in alta montagna) — lavoro di M7/Vegetazione; e il mulino in 3D (edificio sull'acqua con
la ruota), che è un passo a sé.

## Porti e traghetti sugli specchi d'acqua interni (novembre 2026) — meccanismo scelto dall'utente, in corso

> Richiesta dell'utente: «ci vogliono villaggi che siano porti anche su specchi d'acqua interni, soprattutto dato che
> in vari semi ci sono isole grandi interne con villaggi e castelli, altrimenti non raggiungibili»; e poi «mi andrebbe
> bene che ci siano villaggi e rocche o città su grandi isole: qualche villaggio porto che permetta di sbarcare nelle
> isole dello specchio d'acqua oppure in altri villaggi porti sull'altra sponda, per magari accelerare il viaggio».

**Meccanismo scelto (dall'utente, fra tre proposti): passaggio sulla Carta.** Il traghetto è una tratta della rete di
viaggio come una strada; nella Scena 3D il molo offre «imbarcati», che riporta alla Carta e sbarca all'altro approdo.
Niente barca da guidare in tempo reale: quella scelta è stata scartata perché richiede veicolo, acqua navigabile e
caricamento dei blocchi via acqua.

**Misure di partenza** (7 semi, con la densità dei villaggi di M8):

| | valore |
|---|---|
| laghi per mondo | 10,8, di cui 3,6 da 10 km² in su; i maggiori 170–330 km² |
| villaggi già in riva a un lago | 5,7 % (≈17 per mondo), 1–8 per ciascun lago grande |
| villaggi fuori dalla rete delle strade | **0 su 2011** |
| rocche su isole interne | 1 in 7 mondi |
| isole da 2 km² in su | 0–4 per mondo; la maggiore trovata 40 km², **vuota** |

Quindi **non è la riparazione di un difetto**: oggi nessun villaggio è irraggiungibile, e le isole grandi esistono ma
sono disabitate. È una funzione nuova, e va costruita in quest'ordine, perché mettere insediamenti su un'isola prima
di saper sbarcare creerebbe il difetto che oggi non c'è.

**Pezzi e sessioni.**
1. **Approdi** (M6, `strade.js`): per ogni lago da una soglia in su, i punti di riva dove arriva una strada o sta un
   villaggio entro ~2 km. Un lago senza almeno due approdi utili non ne ha nessuno.
2. **Tratte via acqua** (M6, `strade.js`): archi di classe `traghetto` fra approdi dello stesso lago. Sempre quando
   collegano terre altrimenti separate; altrimenti quando accorciano il giro di almeno 1,6× (la regola già usata per
   gli anelli). Entrano nella rete come archi veri, così il calcolo dei percorsi li usa.
3. **Porti** (M8, `siti.js`): i villaggi scelti come approdo diventano porti; sulle isole grandi raggiunte da un
   traghetto si possono allora mettere villaggi, rocche e città, che è ciò che l'utente chiede.
4. **Viaggio** (sessione di gioco): costo in tempo (e forse denaro) della traversata sulla Carta; nella Scena il molo
   offre «imbarcati». Senza questo pezzo i traghetti restano linee sulla Carta.
5. **Grafica** (M7): molo, barche ormeggiate, magari una chiatta in movimento.

Vincoli: il traghetto non deve diventare la scorciatoia universale (una traversata è lenta e, in futuro, chiusa dal
maltempo); la generazione resta dentro il budget di ~15 s, rimisurata sui semi 570549, 8899 e 42424.

## Rotte per mare e barcaiolo (novembre 2026) — deciso dall'utente, fatto, da provare

> Dopo i traghetti di lago, una misura su **30 semi** ha mostrato che la premessa da cui eravamo partiti era
> sbagliata: isole abitate senza alcun accesso **esistono**, in circa un seme su dieci. Erano tutte sul mare aperto,
> mentre quelle su acqua chiusa i traghetti già le servivano. Decisioni dell'utente: «nessun luogo dove non si
> sbarca», rotte per mare **subito**, e il **barcaiolo** per i posti che non meritano un porto.

| seme | isola | sopra | acqua attorno | prima | ora |
|---|---|---|---|---|---|
| 6 | 181 km² | 1 rocca, 2 villaggi, 6 siti | mare aperto | nessun accesso | rotta ✓ |
| 23 | 127 km² | 1 rocca, 2 siti | mare aperto | nessun accesso | rotta ✓ |
| 999 | 3 km² | 1 rocca | mare aperto | nessun accesso | rotta ✓ |
| 19 | 52 km² | 1 rocca, 3 siti | laguna | traghetto ✓ | traghetto ✓ |
| 17 | 1 km² | 1 villaggio | laguna | traghetto ✓ | traghetto ✓ |

**Le tre tratte stanno tutte in `carta.traghetti`**, distinte da `tipo`:
- `'traghetto'` — specchi d'acqua chiusi (laghi e lagune), come prima;
- `'mare'` — porti costieri. Il mare che tocca il bordo prosegue oltre la mappa (`docs/GDD.md` §3), quindi le celle
  di bordo sono collegate fra loro lungo il perimetro esterno e due tratti di costa separati restano raggiungibili.
  **Misurato: in tutti i semi provati ogni mare tocca il bordo, e di mari interni non ce n'è nessuno.**
  Due obblighi e una comodità: ogni pezzo di terra con una rocca o un villaggio va collegato (a qualunque distanza);
  le altre rotte nascono solo se fanno risparmiare strada, al più cinque per mondo;
- `'barcaiolo'` — una barca a noleggio dal villaggio di riva più vicino verso un'isola di **soli siti speciali**
  (rovine, grotte, accampamenti): nessun molo, nessun orario, al più 14 km.

**Una trappola trovata provando**: un villaggio su un isolotto diventava il capolinea di **diciannove** traghetti,
perché ogni coppia di approdi che lo tocca conta come «unico accesso». Ora fra due rive separate si tiene **una sola**
tratta, la più corta: quel seme è passato da 31 tratte a 13.

**La regola è sorvegliata, non concordata.** `verificaAccessi` (verifica.js) gira a ogni generazione, come le
verifiche su fiumi e luoghi: controlla che ogni pezzo di terra separato con una rocca, un villaggio o anche solo una
rovina sia toccato da una tratta. **Su 30 semi: zero luoghi irraggiungibili.** Così nessuno deve rimuovere luoghi a
posteriori, e se un domani ne nascono in posti nuovi la verifica lo dice subito invece di lasciare un castello
irraggiungibile in una partita.

Il barcaiolo ha richiesto due correzioni, trovate misurando: conta la **traversata** da riva a riva (al più 14 km),
non quanto dista il villaggio — nessuno rema 18 km, ma un pescatore attraversa un braccio di mare di tre; e la riva
di partenza e il villaggio che noleggia si scelgono **insieme**, perché scegliendo prima la riva più vicina e poi chi
noleggia, un'isola restava scoperta se quella riva non aveva villaggi.

Misure su 10 semi: **83 tratte** (40 traghetti, 40 rotte di mare, 3 barcaioli), **14 ms** per mondo, nessuna rotta
fuori dall'acqua giusta e nessun approdo che non sia su terra. `VERSIONE_GENERATORE` `+mare-rotte-1`.

**Resta da fare, non mio**: il viaggio vero (costi in tempo e denaro, comando «imbarcati») è della sessione di gioco,
in G2; la regola «niente luoghi dove nessuna rotta arriva» è di M8 in `siti.js`, e va scritta **dopo** queste rotte,
non prima, o vieterebbe isole che ora sono raggiungibili.

## Città: quali rocche lo diventano (novembre 2026) — fatto, misurato, da provare

> Richiesta dell'utente a M7: «le città siano più grandi delle rocche normali». La taglia è lavoro di M7 (classe
> `citta`, borgo più largo, `ripianificaLuogo`); **qui c'è solo la scelta di quali rocche diventano città**, che sta in
> `classiRocche` (`js/mondo/siti.js`), cioè nella sessione M8.

**Due difetti misurati prima di toccare il codice** (`luoghi` per seme, città scelte):

| seme | città prima del cambio |
|---|---|
| 12345 | 2 maggiori, 2 casate, **una a 1201 m** |
| 570549 | 1 maggiore, 1 casata, **2 minori** |
| 42424 | 2 maggiori, 1 casata, **1 minore** |

1. **Città di classe minore.** Il punteggio arriva a 4,0 (quota 1,5 + acqua 1,2 + classe 1,0 + rumore 0,3): la classe
   pesa un quarto, quindi una minore in pianura sull'acqua (fino a 3,0) batte una maggiore nell'interno (1,0).
2. **Città in alta quota.** La quota entrava come rampa che si esaurisce a `SITI.citta.quota` = 500 m: sopra, il termine
   vale 0 e **non esclude**. Nessun tetto esisteva.

**Cambiato** (`SITI.citta`): `classi: ['casata', 'maggiore']` e `tetto: 1000`.

- Le classi ammesse sono due e non una: le maggiori sono 4–5 per mondo e le città devono stare a ≥ 30 km, quindi con
  «solo maggiore» ne uscirebbero spesso 2 invece di 4. Con casata + maggiore i candidati sono 13–17.
- Il tetto è a **1000 m per scelta dell'utente** («possiamo permettere anche formazione di città arroccate magari fino
  ai 1000 m»), **con ripiego**: due passate sui candidati, prima quelli sotto il tetto, poi — solo se non bastano —
  quelli sopra, nello stesso ordine di punteggio. Così il tetto non costa città. Fra 500 e 1000 m la penalità della
  quota resta, quindi lassù si va solo con una posizione davvero buona.
- `pesoClasse` ha ora anche `citta: 1`: chi ricalcola le misure di una città può scriverle `classe = 'citta'`, e un
  `undefined` lì diventerebbe un `NaN` silenzioso.

**Misure dopo il cambio, 10 semi** (570549, 12345, 8899, 42424, 101, 20314, 777777, 1234, 31337, 99):

| | |
|---|---|
| città | 36 in tutto, 3,6 per mondo (2–4, come chiede `numero`) |
| **città perse per i filtri** | **0 su 10 semi** (confronto diretto col numero chiesto da ogni seme) |
| di classe minore | **0** (prima 3 su 4 semi) |
| sopra 1000 m | **0**; la più alta è a 748 m, mediana 457 m, la più bassa 189 m |
| ripiego sopra il tetto | mai scattato: i candidati bassi bastano sempre |
| `verificaSiti` e `verificaLuoghi` | 10/10 |

**Confini col resto.** La chiamata a `ripianificaLuogo(carta, luogo, 'citta')` dentro `classiRocche` **è di M7** (loro
branch): se il terreno non regge il borgo più largo, il candidato viene saltato e si prova il successivo. Il filtro di
classe e il tetto stanno **sopra** quella riga. Da rimisurare quando le due parti si uniscono: i tre filtri si
moltiplicano (classe × terreno che regge × distanza di 30 km) e il numero di città potrebbe calare — è il caso che il
ripiego non copre, perché il salto di M7 non dipende dalla quota.

## Mulino ad acqua (novembre 2026) — fatto, misurato, da provare

Il mulino aveva il simbolo sulla Carta e **niente a terra**: 33–50 luoghi per mondo invisibili nelle Scene. Due parti.

### Dove sta il mulino (`js/mondo/siti.js`)

Il vincolo era `distanzaAcqua(..., dolce)` ≤ 140 m, misurato su una mappa a 125 m che conta anche i laghi. Misurato
su 178 mulini (4 semi): **4 stavano su un lago** senza nessun corso d'acqua entro 150 m, e il più lontano aveva la
ruota a 145 m dall'acqua corrente. Ora c'è anche `SITI.mulinoCorso = 60` m, misurato sulle polilinee di `carta.fiumi`
con una griglia a 200 m costruita una volta; `verificaSiti` misura sulla stessa cosa, non più sulla mappa grossolana.

| | prima | dopo |
|---|---|---|
| mulini per mondo | 33–50 | 33–50 (invariati: il vincolo li sposta, non li toglie) |
| distanza mediana dal corso d'acqua | 41 m | 35 m |
| 90° percentile | 96 m | 52 m |
| massima | 145 m | 60 m |
| mulini di solo lago | 4 | 0 |

### Com'è fatto (`js/3d/villaggio3d.js`, `createMulinoAPezzi`)

- **Il corpo si accosta al corso d'acqua**, non sta sul punto del sito (che è a 35 m mediani): un mulino con la ruota
  a trenta metri dall'acqua non è un mulino. La riva è la più alta delle due, perché l'altra è il greto; se il terreno
  è sotto il pelo dell'acqua, il corpo arretra finché non sta all'asciutto.
- **Ruota a spinta dal basso, dentro la corrente** (immersa 45 cm), retta da un castello di travi sul fondo, e
  **sbarramento di pietre** di traverso al corso poco a valle, che alza l'acqua sulle pale. Scelta dell'utente, ed è il
  mulino classico sul torrente. *Prima tentativo con ruota per di sopra e gora*: scartato dall'utente. Il motivo per cui
  l'avevo provata resta vero e vale la pena saperlo: sui torrenti del mondo generato **l'alveo è inciso 0,6 m** e largo
  6, quindi il pelo dell'acqua è quasi a filo di terra e **l'acqua quasi non si vede**. Non è un difetto del mulino: è
  l'incisione dell'alveo, cioè terreno della sessione del generatore.
- **L'asse della ruota è la normale alla riva**, così il piano della ruota contiene la corrente (la ruota sta per il
  lungo nel corso d'acqua). Un `+90°` di troppo l'aveva messa di traverso: trovato dall'utente guardando l'immagine.
- **La ruota gira dentro `aggiornaLuci`**, l'unico aggancio per fotogramma che i villaggi hanno. Nome improprio,
  commentato come tale; concordato con M7 che quando servirà un `aggiorna(dt, t)` vero nel kit (insegne al vento, fumo)
  la ruota ci si sposta.
- `EDIFICI` non ha la voce `mulino` e `edifici3d.js` è di M7: le misure si passano per intero a `kit.edificio`. M7 ha
  accettato di dichiarare legittimo nel kit un tipo fuori da `EDIFICI` quando arrivano `misure` complete.
- I colori di legno e pietra sono copiati da `edifici3d.js` (`COL` non è esportato): la copia sparisce quando M7
  esporterà `COL`, senza accoppiare le due PR.

**Costo**: 12 chiamate e ~1.400 triangoli per mulino (un villaggio ne usa 14). Mai due mulini nello stesso blocco di
2 km. Provato nel browser sul seme 570549 (mulino a 86.033, 4.967): nessun errore in console.

**Cura del mulino (12/12/2026, «luoghi molto curati»)**: canale di derivazione a monte della ruota (argine di pietre
dentro l'alveo e paratoia di tavole), gocce che cadono dalle pale e schiuma sullo sbarramento (punti animati, 1 chiamata),
macine ritte contro la facciata e una a terra, pila di sacchi di farina, carro coi sacchi, il mugnaio infarinato sulla
porta e un garzone al carro (`persone`, abitanti3d.js). Seme 570549, 50 mulini: chiamate 13,1 → 15,0, triangoli 1.810 →
3.185 a mulino. L'interazione alla porta resta `veglia.mulino` (MISSIONI).

**Cura dell'osteria di crocevia (12/12/2026, «luoghi molto curati»)**: pergola di vite davanti alla taverna (pali,
listelli, foglie a ciuffi, grappoli) con un secondo tavolo, brocche e boccali; il palo con la frasca vicino alla strada,
segno che si riconosce da lontano; botti coricate su due correnti contro il fianco libero; il carro coperto di un mercante
davanti alla stalla. Persone (`persone` di `createSosteAPezzi`): due avventori ai capi dei tavoli (restano di notte) e il
carrettiere al carro; l'oste e lo stalliere li mette abitanti3d.js alle porte. Corretto il tavolo della taverna, che
entrava per metà nel muro. Tutto nelle parti del kit (`curaOsteria`, villaggio3d.js). Seme 570549, 48 osterie: chiamate
13,0 → 13,8, triangoli 3.652 → 5.314 per blocco con un'osteria.

**Cura della cappella di strada (12/12/2026)**: campaniletto a vela con la campana su un timpano e la croce di ferro
sull'altro; sagrato chiuso da muretti a secco col varco in asse con la porta; croce di pietra su due gradini all'angolo
del sagrato, coi fiori ai piedi; panca di pietra contro la facciata, vasi di fiori e lumini ai lati della porta. Persone:
una donna in preghiera alla croce; il chierico alla porta (abitanti3d.js) ora c'è in ogni cappella di strada. Tutto nelle
parti del kit (`curaCappella`, villaggio3d.js). Seme 570549, 293 cappelle, misurate da sole: chiamate 9,3 → 11,3
(intonaco e verde, che nei blocchi coi casali ci sono già), triangoli 872 → 1.508.

**Cura dell'eremo (12/12/2026)**: la croce di pietra su un gradino davanti alla cappella (prima al suo posto c'era una
catasta), la campanella su un telaio di pali; davanti alla cella una panca e il focolare di pietre col treppiede e il
paiolo; di fianco le arnie di paglia su un'asse; la legna dietro. La cella ha ora una porta (edificio `eremo`, «Cella
dell'eremita»: gli eventi li scrive MISSIONI) e l'eremita davanti (`persone`, ruolo `frate`, `voce: 'eremita'` per le
battute di js/data/voci.js). Tutto nelle parti del kit (`curaEremo`, villaggio3d.js). Seme 570549, 7 eremi: chiamate
13,6 → 13,6, triangoli 2.584 → 3.202.

**Campagna abitata (17/12/2026)**: il casale senza acqua vicina (nessuna fonte, villaggio o borgo entro 300 m) ha il
suo pozzo, di fianco o davanti alla casa e ad almeno 2,4 m dai suoi pezzi (`SOSTE.pozzo`, createSosteAPezzi), con le
azioni del pozzo; le capanne col recinto passano dal 45 al 70 % (`CAPANNE.recinto`). Seme 570549: 680 pozzi su 690
casali; casale da solo 1.796 → 1.875 triangoli, capanna 849 → 918, chiamate invariate.

**Cura della torre del valico (13/12/2026)**: in cima alla torre della sentinella un ballatoio di legno sui quattro
lati (tavolato su mensole, parapetto di pali e corrente) con una guardia che sorveglia la strada (`persone` con `y`:
abitanti3d.js la posa a quella quota); sulla punta del tetto l'asta con la banderuola rossa, che si vede da lontano;
la rastrelliera con le lance contro il corpo di guardia e la legna del braciere contro la torre (`curaTorre`,
passi3d.js). Seme 570549, 4 torri: chiamate 10,8 → 11,5 (la stoffa della banderuola), triangoli 2.079 → 2.735.

## Luoghi all'asciutto, grotte, approdi e sentieri (novembre 2026) — fatto, misurato, da provare

> Segnalato dall'utente (semi 825177, 327914, 825636): villaggi in acqua; approdi «un po' nell'entroterra rispetto alla
> costa» e niente sul posto; grotte con l'imbocco sospeso su pendii irraggiungibili; sentieri che fra i tornanti «erano
> un su e giù continuo ravvicinato, a gobbe e conche»; villaggi segnati sulla Carta dove arrivati c'era solo la terra
> battuta, senza case.

**Misure su 30 semi** (825177, 327914, 825636, 570549, 8899, 42424, 1–24), in Node sul terreno delle Scene:

| | prima | dopo |
|---|---|---|
| villaggi con ≥ ¼ dell'ingombro in acqua (su 8370) | 155, in tutti i semi | 10 |
| villaggi con il centro in acqua | 69 | 0 |
| segni d'approdo oltre 300 m dall'acqua (su ~530) | 352 (53 oltre 1 km) | 0 |
| grotte con l'imbocco oltre 35° / oltre 40° (su ~400) | 161 / 80 | 0 / 0 (mediana 22°) |
| sentieri inclinati di traverso oltre 10° | 52 % della lunghezza | 0,3 % |
| gobbe lungo i sentieri (inversioni di pendenza del terreno disegnato) | 32–48 per km | 0,1 per km |
| villaggi senza case (≤ 2), 4 semi, `createVillaggio` vero in Node | 15 su 1110 | 1 |
| tempo di generazione | invariato | |

**Cause e rimedi.**
1. *Villaggi in acqua.* La scelta guardava solo la cella di 1 km della Carta; il lago delle Scene ne esce, e la mappa
   dell'acqua a 125 m non conosce né la larghezza del fiume né l'ingombro del villaggio. Ora `affinaPunto` (siti.js)
   prova i candidati dal migliore in giù e accetta solo un punto con centro e ingombro all'asciutto (`fuoriAcqua`:
   mare, alveo dei fiumi, laghi; `SITI.asciutto`). Vale per tutti i siti; il mulino guarda solo il centro (la ruota sta
   nella corrente). `verificaSiti` lo controlla.
2. *Villaggi senza case.* Non era la pendenza (sul terreno c'era posto: misurato) ma due cose: villaggi davvero nel
   lago (punto 1) e, in `villaggio3d.js`, un lotto contava «bagnato» se c'era un lago **vicino** (`livelloLago` vale in
   tutta la fascia attorno), anche 13–37 m sopra il pelo dell'acqua. Ora conta solo dove l'acqua copre il terreno. I
   ripiani a terrazze chiesti per i villaggi in pendio non servono a questi casi: si rivalutano se ne resta uno vero.
3. *Approdi.* Il segno stava al centro della cella di riva di 1 km, quindi per costruzione nell'entroterra; il barcaiolo
   poteva partire da una cella qualsiasi. Ora `suRiva` (strade.js) mette l'approdo sull'ultimo punto asciutto prima
   dell'acqua ferma (terreno base, poi bisezione esatta): `px, pz` in m e il verso dell'acqua `vx, vz`, che serviranno
   al pontile. `rx, ry` restano la cella con cui ragionano rive, terre servite e `verificaAccessi`. Il barcaiolo parte e
   arriva solo da celle di riva, del mare o di un lago.
4. *Grotte.* Si sceglieva il punto più ripido della cella fino a 45°. Ora (modo `piede`, `GROTTE`) si parte da un punto
   ripido e si scende lungo la massima pendenza fino al primo suolo dolce (≤ 24°), con il terreno che a monte sale
   almeno del 55 % entro 14 m: l'imbocco al piede del pendio, la roccia alle spalle. Grotte per mondo: 10–15 come prima.
5. *Sentieri.* Il ripiano sotto la carreggiata (`spianaSottoStrade`, scena.js) saltava le strade sotto 1 m di
   semilarghezza, cioè tutti i sentieri (0,6 m): il nastro si appoggiava al pendio. `SOTTO_STRADA.semiMinima` = 0,5.

`VERSIONE_GENERATORE` `+asciutto-1+grotte-piede-1+approdi-riva-1+sentieri-ripiano-1`.

**Pontile e barca nelle Scene** (file nuovo `js/3d/approdi3d.js`, approvato dall'utente). Su ogni capo di traghetto e
di rotta per mare: impalcato di tavole su pali, largo 2,4 m, 0,75 m sopra il pelo, dalla riva verso il largo finché
l'acqua non è profonda 1,1 m (8–22 m) e fino a 6 m dentro terra perché ci si salga senza gradino; ci si cammina sopra
(`quotaSuolo` in `componiSuolo`). Barca a remi ormeggiata di fianco alla testa, che dondola. Barcaiolo, come da regola
«nessun molo»: barca tirata in secca dal lato del villaggio, palo d'ormeggio sull'isola. Due chiamate e al più ~1300
triangoli per approdo, materiali condivisi creati una volta. Prova minima: `?seme=825636&prova&centro=74875,23981`,
145 chiamate contro 144 prima, nessun errore. Manca il comando «imbarcati» (viaggio, sessione di gioco G2).

**Approdo accessibile, barca da traghetto** (segnalato dall'utente: gradino tra la riva alta e il pontile che il cavallo
non scendeva, «uno scavo nel terrapieno che porta dolcemente al pontile»; barca senza fondo; barche troppo piccole per
cavaliere, cavallo e altre persone; alla foce di un fiume pontile in mezzo all'acqua, irraggiungibile).
- `pontileScena` (scena.js, calcolato alla prima richiesta e tenuto con la Carta, che salvata non cambia): il pontile
  parte dalla terra asciutta sopra mare, lago **e acqua dei fiumi** (alla foce il fiume allarga l'acqua oltre la riva
  della Carta; prima indietro lungo il verso dell'acqua, poi il punto asciutto più vicino entro 80 m); alla foce
  l'impalcato sta sopra il pelo del fiume.
- `scavaApprodi` (in `quotaFinale`): dietro l'impalcato una discesa larga 3,6 m con pareti a 35°, il cui profilo segue il
  terreno dove è più basso e non sale mai più di 12° (il cavallo ci trotta), al più 60 m.
- Riva bassa: dove dopo 6 m il terreno è ancora sotto l'impalcato, uno scivolo di tavole a 12° fino a terra.
- Pontile largo 3 m, lungo 12–26 m; barca del traghetto 9,5 × 3,4 m, pagliolo 15 cm sopra il pelo (prima 13 cm sotto: dentro
  si vedeva l'acqua). La barca del barcaiolo resta piccola.
- Misura (30 semi, 359 pontili): punto di partenza in acqua 113 → 10; gradino all'attacco dell'impalcato oltre 35 cm
  32 → 0; tratti oltre 22° nei 30 m dietro il pontile 58 → 1; impalcato che finisce 50 cm sopra il terreno 27 → 13
  (misura senza lo scivolo, che li raccorda).

**Strada a ogni approdo, approdo in piano, piazzale** (richiesta dell'utente: «approdi e pontili sparsi in posti
improbabili [...] ci fai sempre arrivare una strada, che parte dalla più vicina [...] spianare un po' i dintorni
dell'approdo per arrivarci con carri»; pontile ai piedi di un pendio ripido con la piana del fiume accanto).
- `suRiva` (strade.js): fra i nodi di riva entro 1,5 km il migliore per distanza dal luogo servito + `pendenza`·pendenza
  attorno (3000 m per una pendenza di 1) + `sopra`·metri di riva sopra l'acqua (40 m per metro); mai nell'acqua di un fiume.
- `collegaApprodi` (strade.js, in `aggiungiTraghetti`): come i villaggi fuori rete, un tratto dalla cella dell'approdo alla
  prima cella di strada (carrareccia, o mulattiera/sentiero in quota; sentiero per il barcaiolo), estremo sul punto di riva;
  i rami si rifanno, la strada esistente si divide all'innesto. Approdo nella cella di un nodo: ramo diretto al nodo.
- Piazzale 12 × 12 m quasi piano (3 %) dietro l'impalcato, poi la discesa a 12° larga 4,5 m; la strada arriva alla quota
  dell'impalcato (piana sul piazzale, raccordo in 30 m) e poggia sul terreno scavato (`terrenoLuoghi` con `scavaApprodi`).
  Il profilo del pontile si calcola sul terreno senza strade: non dipende dall'ordine in cui si cercano.
- Misura (30 semi): approdi raggiunti da una strada (entro 15 m) **0 → 509 su 530** (gli altri su isole senza strade);
  salto oltre 30 cm fra la fine della strada e l'impalcato 8 su 488; sui 359 pontili: punto di partenza in acqua 10 → 6,
  impalcato che finisce sopra una riva bassa (scivolo) 13 → 9, gradini 0 → 0, tratti oltre 22° dietro il pontile 1 → 0.
  Generazione ~+5 %. `VERSIONE_GENERATORE` `+approdi-strade-1`.

**Rive dei laghi senza conche sotto il pelo** (segnalato dall'utente: «un incredibile scalino enorme nel lago, sembra che
intorno alle isole ci sia terreno diverso altimetricamente dal livello del lago»; «la foce [...] ha scavato tantissimo la
costa che finisce per degradare fin sotto il reale livello del lago, si vede nella mappa un leggero scuro»). L'acqua di un
lago si disegna dove l'indicatore «lago» (interpolato fra le celle di 1 km) supera la soglia; nella fascia di riva sotto la
soglia `conRiva` alzava il terreno verso il livello solo in proporzione all'indicatore, che al bordo esterno va a zero:
lì il rilievo fine restava sotto il pelo e senz'acqua, una conca asciutta a ridosso della riva (attorno alle isole, nelle
celle di terra accanto al lago). Ora nella fascia il terreno sta almeno `riva.asciutta` (10 cm) sopra il pelo, poi si
raccorda come prima; e dopo lo scavo della valle di un fiume, fuori dall'alveo, vale lo stesso (foci). Disegnare l'acqua
anche nelle conche avrebbe allagato le valli degli emissari, più basse del lago e a valle. Il mare è un piano unico a quota
0: lì il problema non c'è. Misura (5 semi, griglia di 62,5 m): punti sotto il pelo di un lago vicino, senz'acqua, a meno di
125 m dall'acqua del lago **1185 → 50** (quelli rimasti: alvei di fiumi dentro il lago, coperti dall'acqua del lago),
profondità massima 20,9 → 10,7 m; seme 570549 82 → 0. Conche più lontane (valli, emissari) 4925 → 2910.
`VERSIONE_GENERATORE` `+rive-laghi-1`.


## Spalle dei ponti e acqua dei torrenti (novembre 2026) — fatto, misurato, da provare

> Dalla sessione cardine, deciso dall'utente: gradini alle testate dei ponti (misurati da M4) e acqua dei torrenti che
> quasi non si vede (notato da M8).

**Ponti.** Misurato su 8 ponti del seme 570549 (suolo composto come in `main.js`: ponte, strada, terreno): alle testate
scalini di **0,13–0,50 m**, mai sull'asse e sempre a 1,3 m di lato. Causa: vicino al fiume il generatore non spiana la
strada (alveo e rive restano fuori dal ripiano), che arriva inclinata di traverso fino a ~23° o si interrompe prima del
ponte, mentre l'impalcato è piano alla quota media. Rimedio (`acqua.js`, `PONTE.spalla`): a ogni testata una **spalla**
che parte dalla quota del ponte e arriva al suolo misurato al suo capo esterno, lunga quanto serve per restare entro il
15 % (1,5–6 m), con una gonna sui fianchi; è suolo come l'impalcato e sta nella stessa mesh del ponte (nessuna chiamata
in più). Il suolo si legge solo al capo: in mezzo ha scalini suoi (il nastro della strada che finisce prima del ponte,
0,25 m) che la spalla altrimenti copiava. **Dopo: scalini ≤ 0,03 m su tutti gli 8 ponti, rampe di 7–17°.** Il generatore
non cambia.

**Torrenti.** Misurato su 5 torrenti dello stesso seme (occhio a 3,2 m dal suolo, di traverso): le sponde coprono poco,
da 20 m si vede il 50–100 % dell'acqua piena, da 50 m il 29–100 %. Causa probabile, non misurabile qui: il colore, un
azzurro-grigio scuro all'86 % su terra bagnata e ghiaia scure. Rimedio (`FIUME_SCENA.torrente`): nei corsi fino a 4 m di
semilarghezza il nastro prende un azzurro più chiaro (#7aa3b3), sfumando fino a 8 m; al centro strisce di corrente più
chiare a chiazze di ~15 m, da un rumore in coordinate del mondo. Solo colori per vertice (nessun costo per fotogramma);
larghezza, bordi sfumati e rilievo invariati. L'orizzonte (oltre il blocco) resta col colore di prima.

## Strade che convergono si fondono (novembre 2026) — fatto, misurato, da provare

> Segnalato dall'utente (seme 259699, rocca 1): due strade per la stessa rocca si incrociano chilometri prima e da lì
> corrono quasi sovrapposte fino al borgo, «a tratti doppie e a tratti fuse», con un'ansa a tornante davanti al borgo.
> Regola chiesta: quando due strade convergono verso la stessa meta si **fondono** in una sola, con la classe della più
> importante, dal punto d'incontro fino alla meta. Mai due nastri paralleli.

**Causa.** Sulla Carta i due rami passavano per celle diverse (1 km), quindi non diventavano un tronco comune; nel
tracciato fine ciascuno cercava il percorso migliore verso la stessa porta e trovava lo stesso fondovalle. Alla rocca
10 dello stesso seme le due strade si intrecciavano a 5–90 m l'una dall'altra per ~1 km. `innestaAllaPorta` faceva già
la fusione, ma solo alle porte, entro 400 m e sotto ~8 m di distanza.

**Rimedio** (`fondiConvergenti` in `precalcolaStrade`, `FUSIONE`): dopo il tracciato fine di tutte le strade, due
tratti con un capo in comune (porta, incrocio, villaggio), o col capo dell'uno sul fianco dell'altro, che da lì corrono
entro 60 m (buchi fino a 150 m) per almeno 120 m sono una strada sola. Il meno importante (classe; a parità il più
corto) si taglia dove i due si separano e si innesta sull'altro con un raccordo (cercato come le strade se il tronco è a
più di 15 m); il più importante porta il tronco fino alla meta. I primi 60 m dal capo non contano: i tratti consecutivi
dello stesso ramo e le strade che arrivano di traverso restano come sono.

**Misure** (strade fini entro 25 m l'una dall'altra per più di 200 m):

| | prima | dopo |
|---|---|---|
| 30 semi (259699, 825177, 327914, 825636, 570549, 8899, 42424, 1–23) | 598 coppie, 314 km | 126 coppie, 83 km |
| seme 259699 | 20 coppie, 11,1 km | 4 coppie, 1,7 km |
| seme 259699, rocca 1 (due maestre alla porta) | 510 m affiancate | 0 (resta un innesto di 110 m con una carrareccia) |
| tracciato fine di tutte le strade | 10,7–11,0 s | 11,0–11,6 s (+3–5 %) |

Fusioni: ~81 tratti per mondo, ~25 km di doppioni tolti. Le coppie che restano sono affiancamenti discontinui (le due
strade si separano per più di 150 m e poi si riavvicinano) o paralleli senza un capo in comune. `VERSIONE_GENERATORE`
`+strade-fuse-1`.

## Incroci senza buchi (29/11/2026) — fatto, misurato, da provare

> Segnalato dall'utente (due immagini, partita Libera): agli incroci la strada secondaria non confluisce nell'altra, si
> ferma prima e lascia un cuneo di prato; sulla minimappa l'innesto sembra a posto. Regola: dove due strade si incontrano
> i nastri si raccordano senza buchi, la secondaria entra nel bordo della principale.

**Diagnosi.** Due cause, nessuna delle due nella fusione dei tronchi (#271: il caso misurato era identico prima).
1. **Fine del nastro a taglio dritto.** Ogni tratto finiva con la sezione perpendicolare: dove due o tre tratti si
   incontrano ad angolo, fra i tagli restava un triangolo scoperto. La minimappa disegna le linee con le giunzioni tonde,
   quindi lì il buco non c'era. Misura sulla geometria vera dei nastri (seme 259699, 39 blocchi, punti entro 0,8 della
   semilarghezza dall'asse dei tratti di un nodo non coperti da alcun triangolo): **27 nodi su 42** con un buco, 83 m².
2. **Innesto alla porta** (`innestaAllaPorta`): la strada che arriva a una porta già servita si tagliava all'ultimo punto
   a meno di (somma delle semilarghezze + 1,5 m) dall'altra, ma restava lì, **a fianco**: 3–8 m dall'asse dell'altra. Es.
   seme 259699, rocca 21 (`&centro=33099,8951`): la maestra finiva a 7,2 m dalla carrareccia.

**Rimedio.** (1) Testata tonda (`STRADA.testata`, `creaNastroStrada` in `js/3d/acqua.js`): dove il tratto finisce
davvero (incrocio, innesto, meta; `stradeBlocco` lo dice per ogni pezzo con `capiStrade`), mezzo cerchio di raggio la
semilarghezza a ventaglio, con il bordo sfrangiato come i lati; non al bordo del blocco né ai ponti. (2) `innestaAllaPorta`
aggiunge al capo tagliato il punto più vicino dell'altra strada: finisce sul suo asse. `VERSIONE_GENERATORE` `+innesti-1`.

**Misure** (dopo: 0 nodi con buco su 42, 0 m²); innesti di fianco (capo di un tratto a meno di 40 m dal fianco di un
altro, senza capo in comune) con più di 1 m fra la fine e il bordo dell'altro, 30 semi: **396 → 202** su ~2.750
(oltre 3 m: 315 → 175). Quelli che restano non sono alle porte: strade che finiscono a una meta accanto a un'altra
strada senza innestarvisi (da guardare caso per caso).

**Porte dei borghi** (segnalato dall'utente, seme 196631, rocca 1: una carrareccia arrivava di lato lungo il muro e
finiva contro la torre). Cause: entro 40 m dagli estremi la ricerca del percorso ammetteva la strada anche rasente alle
mura e sul terrapieno; e dopo il tratto dritto finale (12 m) si toglievano tutti i punti entro 80 m non davanti alla
porta, compresa la curva attorno al borgo: il buco si colmava con una corda rasente al muro. Rimedio
(`tracciaTrattoAPezzi`, `STRADE.scena`): a una porta l'eccezione vale solo nel cono davanti al varco (`portaCono`); entro
`portaLargo` (90 m) la fascia rasente alle mura costa ×`portaCosto` (30; vietarla faceva fallire 44 ricerche in più);
tratto dritto di 20 m (`portaDritta`), rimesso dritto dopo la media; si tolgono solo i punti che il tratto dritto
sostituisce. Misure (30 semi): strade sfalsate di oltre 1 m nei primi 15 m dalla porta **613 su 685 → 190 su 520** (più
strade si innestano prima della porta); ricerche fallite 103 → 103; generazione 17,2 → 17,6 s. I punti di strada rasenti
alle mura entro 120 m da una porta (fuori dal cono) non calano (4.046 → 4.107): la misura conta anche le strade che passano
accanto al borgo senza entrarci, che questa modifica non tocca. `VERSIONE_GENERATORE` `+porte-1`. Il selciato della porta
(borgo3d.js) non è in questa PR.

**Selciato della porta** (segnalato dall'utente: strada sfalsata, selciato che sporge fuori dalla porta, chiazze di prato
e terra davanti al varco). Due cause nel disegno: la via interna del borgo cominciava a min(rampa, 6) m **fuori** dalla
soglia (`borgo3d.js`, G0: 3–6 m di selciato all'esterno), e il nastro della strada cominciava al centro del muro
(`luogo.porta`, dentro il passaggio sotto la torre), sovrapposto al selciato. Ora il selciato finisce sulla soglia esterna
(d = `PORTA.sporgenza`) e `stradeBlocco` taglia il nastro lì (punto esatto sulla soglia, niente testata tonda); la Carta
non cambia. Misura (10 semi, 173 porte senza rampa lungo il muro): strada dentro il passaggio **165 → 0** porte; nastro
che comincia oltre 0,5 m dalla soglia 3 → 1. La rampa di pietra fuori dalla porta e la rampa lungo il muro non cambiano.

**Porte senza strada** (segnalato dall'utente: seme 176190, rocca 1, la strada si fermava contro il muro a 10 m dal
piede della rampa lungo le mura, con il prato in mezzo). Tre strade alla stessa porta: `innestaAllaPorta` innesta la
seconda e la terza sul tratto dritto della prima, poi `fondiConvergenti` scambiava il capo della prima (alla porta) per
un innesto a T sul fianco della seconda e lo tagliava a 64 m, e subito dopo tagliava la seconda sulla prima: alla porta
non arrivava più nessuna strada. Ora un capo che sta su una porta non si taglia mai come innesto a T (l'innesto lo fa
l'altra strada, che ci arriva sopra). Misura (30 semi, 973 porte con strade): porte che nessun tracciato fine raggiunge
entro 3 m **45 → 0**; tratti fusi 2472 → 2437; coppie di strade affiancate oltre 200 m 128 → 128 (83,6 → 83,8 km).

**Rampa lungo il muro senza gradini** (segnalato dall'utente: «scalini quasi inesistenti, nel borgo devono entrare carri
e cavalli», «il cavaliere ci affonda con i piedi»). La rampa è fatta di pezzi del generatore: pianerottolo davanti alla
porta, tratti in pendenza, ripiani d'angolo. I tratti partono dentro i pezzi piani (~0,5 m nel pianerottolo, fino a metà
del ripiano d'angolo), dove sono già più bassi; come suolo valeva il primo pezzo trovato, quasi sempre quello piano, e le
lastre piane coprivano il tratto in discesa. Ora (`borgo3d.js`) come suolo valgono prima i tratti, poi i pezzi piani, poi
il margine esterno dei tratti (0,6 m); le lastre piane si disegnano ritagliate attorno ai tratti; niente più raccordo in
discesa negli ultimi 3 m (il suolo scendeva sotto il lastricato). Misura (10 semi, 142 rampe, lungo il percorso ogni
25 cm): rampe con un gradino oltre 15 cm **142 → 0** (prima ~22 cm su tutte; salto massimo ora 13 cm fra due campioni);
lastricato oltre 10 cm sopra il suolo calpestabile **103 → 0** rampe (prima fino a 54 cm).

**Entrate dei borghi larghe e dolci** (segnalato dall'utente, entrata di un borgo scosceso: rampa stretta che piega a
gomito davanti alla porta, tornante vicino; vuole entrate più larghe, per carri e cavalli, senza curve a 90° né
tornanti vicino alla porta, anche a costo di più spazio). Prima (semi 570549 e 176190): rampa lungo il muro su 13 porte
per seme, larga 5 m al 18 %, sempre con un gomito di 90° davanti alla porta (partiva di lato dal pianerottolo), lunga in
mediana 11 m; la strada al piede girava in mediana di 82–92° nei primi 40 m (fino a 142°). Ora (`luoghi.js`, rampa
d'ingresso, il campo resta `rampaMuro`): se la discesa dritta dalla soglia supera il 10 %, pianerottolo di 4 m, 10 m in
asse con la porta, poi al più una curva di raggio ≥ 20 m e di nuovo dritta, al 10 % (14 % o 18 % solo se a quella non
arriva a terra), la più corta che resta fuori da cinta e rocca, a parità la più dritta e rivolta verso l'esterno. Larga
7 m (anche la rampa dritta di `borgo3d.js`, ora al 10 %, fino a 30 m); varco della porta 4,5 m (era 3,6), arco 3,4 m.
Misura: semi 570549 e 176190, rampe 22 e 21 (soglia più bassa), nessun gomito alla porta, nessun giunto oltre 60°, giro
totale mediano 29° (massimo 86°), lunghezza mediana ~50 m (massimo 132); la strada al piede gira in mediana di 37–38°
nei primi 40 m (era 82–92°), tornanti entro 70 m 1 su 43; gradini sulla rampa 0 (massimo 4 cm), nessuna porta senza
strada. Su 10 semi: 199 rampe su 315 porte, 4 al 14 %, nessuna porta ripida senza rampa (2 prima dell'ultima prova al
18 %). Il gradino e le chiazze di strada segnalati insieme non vengono dai dati del generatore (quota della strada =
fine della rampa, terreno mai sopra il nastro): da cercare nel disegno 3D sul caso segnalato. `VERSIONE_GENERATORE`
`+entrate-1`.


**Strade dirette tra villaggi vicini** (richiesta dell'utente, con una Carta delle strade mancanti: «se dovessi andare
tra due villaggi la strada più breve non sarebbe su strada ma su una scorciatoia in mezzo alla pianura [...] le strade
sono nate così, per la via più breve con compromesso che fosse anche comoda»). La rete passa da rocca a rocca e i
villaggi vi si attaccano col tratto più corto: misurato su 30 semi, su 11.945 coppie di villaggi a 1–5 km in linea
d'aria 5.443 avevano sulla rete un giro più lungo del doppio (fino a 17,9 km per 2,1 km). `collegaVillaggiVicini`
(strade.js, in `aggiungiStrade` dopo i villaggi): per le coppie a 1–5 km con il giro sulla rete oltre 1,8 volte la
distanza, il tracciato diretto con i costi delle strade, se non è più lungo di 1,5 volte la distanza (carrareccia;
mulattiera o sentiero in quota); prima le coppie che risparmiano di più, la rete si aggiorna dopo ogni strada; al più 2
strade nuove per villaggio (`STRADE.carta.traVillaggi`). Misura (30 semi): coppie con il giro oltre il doppio **5.443 →
1.554** (quelle rimaste: rilievi o acque in mezzo, o villaggi che hanno già 2 strade nuove); 2.849 strade nuove (~95 per
mondo), km di strade 48.015 → 57.132 (+19 %), generazione +8 %. `VERSIONE_GENERATORE` `+strade-villaggi-1`.


**Carta zoomata: segni di rocche e città, rotte** (segnalato dall'utente: cliccando a molti pixel dal segno della rocca
si finiva dentro il borgo, le strade finivano lontano dal segno; le rotte per mare, larghe almeno 120 m, da vicino erano
una fascia enorme accanto all'ancora). Il segno dei luoghi maggiori cresce un po' con lo zoom (1 + 0,2·log2 z, fino a
×1,8); quando il borgo vero è più grande di 1,5 volte il segno, sotto il segno si disegna la sua pianta (i poligoni dei
piani: rocca, borgo, rampa), velata nel colore del luogo con il contorno, sulla Carta e sulla minimappa. Le strade arrivano
al contorno, alla porta. Un clic sul segno porta fuori dalla porta (come «Vai a»). Le rotte sono larghe 1,6 pixel a ogni zoom.
Tutti i segni crescono con lo zoom (29/11, segnalato dall'utente: da vicino si perdevano): siti, ponti, guadi, valichi,
approdi ×(1 + 0,4·log2 z) fino a ×3, i luoghi maggiori fino a ×2,2; sulla minimappa ×(1 + 0,35·log2(8/m per pixel)) fino a ×2,2.


## Veicoli sulle strade (28/11/2026) — tipi 1–3 provati e uniti (PR #266); carro a buoi fatto, da provare

> Dalla sessione cardine, deciso dall'utente: il mondo intorno deve sembrare vivo, con veicoli in movimento sulle strade.
> Codice in `js/3d/carri3d.js` (file nuovo approvato dall'utente). Niente stile Ottocento, niente sospensioni da carrozza.

**Tipi** (tutti a passo d'uomo, solo strade maestre e carrarecce, mai mulattiere e sentieri):

| Tipo | Dove | Animali | Persone | Velocità in piano |
|---|---|---|---|---|
| **carrozza** (chariot branlant / whirlicote del Trecento): 4 ruote, cassone dipinto, copertura a botte di tela a bande | maestre (18 %; 15 % vicino ai borghi) | 2–4 cavalli in fila con le tirelle | postiglione in sella all'ultimo cavallo, cavaliere di scorta dietro (elmo e lancia, gualdrappa nella livrea) | 1,35 m/s |
| **carro** da trasporto: 4 ruote, sponde basse, sacchi, botti, una balla sotto un telo | maestre (52 %; 40 % vicino ai borghi), carrarecce (15 %) | 1–2 cavalli | carrettiere a piedi alla testa | 1,2 m/s |
| **carretto**: 2 ruote, stanghe, fascina e sacco | carrarecce (85 %), maestre (30 %; 23 % vicino ai borghi) | mulo o asino (proporzioni del cavallo: più piccolo, orecchie lunghe) | conducente a piedi alla testa | 1,05 m/s |
| **carro a buoi** (plaustro): 2 ruote piene, pianale con gli stanti carico di tronchi, timone lungo fino al giogo | solo maestre che toccano una rocca, un borgo o una città (22 %) | coppia di buoi aggiogati fianco a fianco (animale nuovo) | bovaro a piedi davanti alla coppia | 0,75 m/s |

**Regole.**
1. **Esistono solo vicino al cavaliere.** Altrove c'è un **orario**: per ogni ramo della rete (`carta.strade.rami`) partenze
   dai due capi a intervalli regolari (maestre 1800 s di Scena, carrarecce 5500; ×0,5 sui rami che toccano una rocca, un
   borgo o una città), ciascuna con tipo, velocità (±10 %), presenza ed esistenza (85 %) dal seme. Dov'è un veicolo è un
   conto (`orarioRotta`), non uno stato: nessun calcolo e nessun disegno fuori dal blocco. Entro **1100 m** dal cavaliere
   il veicolo prende vita; oltre 1200 m la lascia e resta solo il **ritardo** accumulato (fermate, salite), in memoria per la
   sessione. Durante il gioco un veicolo nasce solo oltre 650 m (fuori vista), salvo chi esce da una porta; al
   caricamento ovunque.
2. **Tempo.** Le strade si percorrono 1:1 col tempo reale (1 s reale = 1 s di Scena = 10 s di gioco): una maestra di 20 km
   richiede ~4 ore reali, quasi due giorni di gioco. Il riposo e il sonno fanno saltare l'orario: i veicoli si rimettono dove
   devono essere. Presenza per ora: piena 7–17, crepuscoli graduali (6:00 → 53 %), di notte 6 %.
3. **Movimento.** Lungo il tracciato fine dei tratti (quota e curve), sulla **corsia di sinistra** (semilarghezza della
   strada − semilarghezza del veicolo − 0,35 m: due carri si incrociano anche sulla carrareccia), ruote che girano, gambe
   al passo nello shader. In salita più lenti (×1/(1 + 6·pendenza), al più ×0,45), nelle discese oltre il 6 % prudenti. A un
   incrocio proseguono su un altro ramo (le carrozze solo sulla stessa classe); a una rocca o a un villaggio arrivano e
   spariscono. Dentro un villaggio (dove la strada è tagliata dalle case) passano non visti.
4. **Strada sbarrata.** Se il cavaliere, il cavallo o un altro veicolo nello stesso verso stanno davanti (entro 4,5 m dal
   primo animale, nella larghezza del veicolo + 0,35 m) o a ridosso dei fianchi, il veicolo frena e **aspetta**: niente
   attraversamenti, niente investimenti. Collisioni semplici: capsule su animali, cassa e persone (`spingiFuori`).
5. **Coordinate.** La posizione vera è (ramo, s, verso) sulla rete del mondo: al cambio di blocco non si sposta niente.

**Prestazioni** (regole di `docs/PRESTAZIONI.md`, passo 6). Sette `InstancedMesh` per tutti i veicoli del blocco (animali,
ruote, tirelle, una per tipo di cassa, persone di `persone3d.js`), geometrie e materiali creati una volta per partita
(materiali `userData.condivisa`): **≤ 7 chiamate in più**, qualunque sia il numero dei veicoli, e 0 triangoli per chi è oltre
**500 m** dalla camera o fuori dall'inquadratura. Animali dalle forme di `cavallo3d.js` (`FORME_CAVALLO`) con meno
suddivisioni, collare o sella e gualdrappa, orecchie da cavallo o da mulo nella stessa geometria (chiuse in un punto per
chi non le porta, come l'elmo delle guardie). Le persone sedute (postiglione, scorta) sono le persone di sempre con una
posa (`posa: [seduto, gambe aperte]` in `creaPersona`, attributo d'istanza `iRuolo`, x e y; 0 per gli abitanti: nulla cambia).
Triangoli per istanza: animale 762, ruota 134, cassa 252 (carrozza) / 432 (carro) / 256 (carretto), persona 1070,
tirella 12. Per veicolo: carretto ~2,3 mila, carro 2,8–3,6 mila, carrozza 3,5–5 mila (2–4 cavalli) più la scorta ~1,8 mila.

**Carro a buoi** (seconda PR). Il **bue** è un animale nuovo con forme proprie (`geometriaBue`, 646 triangoli): tronco
lungo e profondo (garrese ~1,45 m, ventre a 0,58), collo corto con la giogaia, testa portata bassa col muso scuro, corna a
lira, orecchie di traverso, gambe corte e grosse con gli unghioni, coda col fiocco. Mantelli: grigio chiaro delle razze da
lavoro dell'Appennino, fromentino, rosso bruno. Stessi attributi e stesso shader del cavallo, con perni e passo propri
(`INNESTI`, un programma per specie distinto da `customProgramCacheKey`); ciclo del passo 1,2 m, ampiezza 0,3. Il
**plaustro** (436 triangoli) ha l'origine sotto l'asse e il pianale inclinato in modo che la punta del timone stia sul
giogo (scarto misurato in Node: 3 cm); le ruote piene (120) girano in una `InstancedMesh` a sé. I buoi tirano col giogo:
niente tirelle. Per veicolo: 2 × 646 + 436 + 2 × 120 + 1070 ≈ **3,0 mila triangoli**; chiamate in più quando un carro a
buoi è in vista: buoi, plaustro, ruote piene (le persone sono già nella loro). In tutto al più 10 chiamate per tutti i
veicoli. Sulle maestre dei borghi, a mezzogiorno, 42 carri a buoi nell'orario del seme 570549 (su 695 veicoli).
CPU in Node: ~0,03 ms per fotogramma con 1–5 veicoli vivi.

Misure headless (seme 570549, ora di partenza 6:00; chiamate e triangoli del fotogramma, i ms li misura l'utente con `F3`):

| Punto | Prima | Dopo |
|---|---|---|
| partenza (`?seme=570549&prova`) | 210 · 661 mila | 210 · 661 mila (nessun veicolo entro 1100 m) |
| bosco fitto (`&centro=99937,43289`) | 151 · 918 mila | 151 · 918 mila (nessun veicolo entro 1100 m) |
| carrozza con 2 cavalli, postiglione e scorta (`&centro=101914,9857`) | — | **+5 chiamate, +5262 triangoli** |
| carro con un cavallo e carrettiere (`&centro=95764,9515`; dalla seconda PR quella maestra tocca un borgo e il veicolo è un carro a buoi: per il carro `&centro=54305,9475`) | — | +5 chiamate, +2824 triangoli |
| carretto con il mulo (`&centro=51484,9400`) | — | +4 chiamate, +2356 triangoli |
| carro a buoi con il bovaro (`&centro=31686,11998`; seconda PR, partenza 208 · 661 mila e bosco 149 · 918 mila come `main`) | — | +4 chiamate, +3038 triangoli |

Con più veicoli in vista le chiamate restano quelle (al più 7, 10 con il carro a buoi), crescono solo i triangoli.

**Numeri dell'orario** (Node, seme 570549, a mezzogiorno): 512 rami da carro (312 km di maestre, 1291 di carrarecce); nei
blocchi di 2 km attraversati da una maestra **1,5 veicoli** in media sulla maestra (22 % dei blocchi senza nessuno);
sulle carrarecce 0,3 per blocco.

**Per gli incarichi di scorta** (29/11/2026, chiesto dall'utente per la sessione Incarichi), in `carri` (`main.js`), coordinate
locali del blocco: `carri.vicini(x, z, raggio)` → veicoli vivi dal più vicino, `{ id, tipo, x, z, distanza, velocita,
fermo, trattenuto, verso: { x, z, meta, metri } }` (`meta` 'rocca' | 'villaggio' | null = incrocio, dove può cambiare
strada); `carri.trattieni(id, sì)` tiene in vita un veicolo (non muore per la distanza né al riposo, continua anche
lontano; false se non c'è più); `carri.esito(id)` → 'in viaggio' | 'arrivato' | 'sparito' (null se mai trattenuto).
L'arrivo a una rocca o a un villaggio lo toglie comunque: è la fine della scorta. Provato in Node: un carro trattenuto
resta vivo con il cavaliere a 7 km e dopo un riposo, e arriva dopo 2 ore di Scena.

**Carri dei villaggi** (07/12/2026, richiesta dell'utente: «le strade attorno ai villaggi sono quasi vuote»): sulle
rotte che toccano un villaggio o gli passano entro 500 m c'è un secondo orario (`CARRI.vicinoVillaggio`: una partenza
ogni 1200 s per verso; carro 35 %, carretto 40 %, buoi 25 %), i cui veicoli nascono solo entro 500 m da un villaggio e
poi vanno per la loro strada come gli altri (stesse regole: `CORSIA`, scansa, fermate). Il resto della rete non cambia.
Misure (seme 570549, Node, 8 villaggi più collegati, 20 minuti di giorno): veicoli entro 500 m in media da 0,9 a 3,8;
aggiornamento medio da 0,08 a 0,16 ms, peggiore da 2,0 a 3,2 ms. Headless vicino a `95122,29500`: da 1 a 3 veicoli vivi;
in vista uno in più = +5 chiamate, +3,2 mila triangoli.

**Parte centrale della carreggiata** (05/12/2026, richiesta dell'utente: «sembrano nell'erba»): `CORSIA` = 0,35 in
`carri3d.js`. La ruota esterna dei veicoli e i viandanti stanno entro il 35 % della larghezza dal centro, ciascuno sul suo
lato: 2,45 m sulla maestra, 1,58 sulla carrareccia (dove i carri vanno quasi al centro). Misura in Node (seme 570549,
maestra vicino al borgo): ruota esterna dal 45–47 % al 35–38 % della larghezza, viandanti dal 45 % al 31–33 %. La stessa
regola vale per le persone di borghi e villaggi (sessione Case/Edifici).
Sulle carrarecce chi incrocia un veicolo in senso opposto entro 25 m si sposta verso il bordo (fino a 0,63 m, 0,6 m/s)
finché non è passato, poi torna (prova in Node, due veicoli sulla stessa carrareccia: carrozze da −0,85 m di
sovrapposizione a +0,02 m di distanza tra le sagome, carri da −0,05 a +1,2 m).

**Corteo di un incarico** (05/12/2026, «scorta del signore», sessione Incarichi, via libera del cardine):
`carri.parti({ id, da, a, tipo, blasone })` fa partire un veicolo da un luogo a un altro scelto (`da`/`a`: id di
`carta.luoghi`, anche `'l<n>'`, o `{ x, z }` del mondo) lungo il percorso più breve sulle strade da carro (grafo delle
rotte: incroci e innesti a T nei due sensi; le carrarecce costano ×1,4). `id` è la chiave dell'incarico: con un id già
vivo non fa nulla; nuovo o dopo un caricamento, il corteo nasce sul percorso nel punto più vicino al cavaliere. È
trattenuto (non muore per la distanza né al riposo), non aspetta nessuno; la carrozza va al 90 % del passo. `blasone`
(`casate.perId.get(id).blasone`): livrea dallo smalto del campo, crini del cavallo di scorta da quello della pezza.
Restituisce l'id, o null se A e B non sono collegati. Poi `vicini` (id = chiave, `corteo: true`, `verso` = la meta finale
e la strada che manca su tutto il percorso), `esito` → 'in viaggio' | 'arrivato' | 'perduto', `carri.perdi(id)` (agguato
perso); `carri.collegati(da, a)` → sì/no senza creare veicoli (per offrire l'incarico solo dove si può). Prova fuori dalla Storia: `&corteo=A,B[,tipo]`. Misure (seme 570549, Node): percorso trovato per 34 luoghi su 35
(il 7 non ha strade da carro entro 300 m), 0,6 ms in media e 3 ms al peggio per il calcolo; un viaggio di 46 km arriva in
57 000 s di Scena; ripreso da un sistema nuovo a 17 m dal cavaliere. Costo in vista (headless, stessa inquadratura): una
carrozza a 3 cavalli e scorta **+4 chiamate, +6506 triangoli**; nessuno quando non c'è un corteo.

### Viandanti a piedi (29/11/2026) — fatto, da provare

> Dalla sessione cardine, deciso dall'utente: «vedere qualcosa di umano quasi sempre lungo le strade». Codice in
> `js/3d/carri3d.js` (sezione «Viandanti», stessa rete e stesso suolo dei veicoli), attrezzi in `persone3d.js`.

- **Chi**: contadino con la zappa in spalla, pellegrino col bordone e il cappello a tesa larga, venditore ambulante con
  la gerla, popolani e contadine, bambini (solo vicino a borghi e villaggi). Ruolo, veste e attrezzo dal seme; gli
  attrezzi stanno nella geometria comune delle persone e si chiudono in un punto per chi non li porta (insiemi `aSet`,
  `iRuolo.w`; posa, elmo della guardia e attrezzo in un solo attributo d'istanza perché gli attributi per vertice sono al
  più 16 e la persona ne usa 15): **zero chiamate in più**, ~210 triangoli degeneri in più a persona (1070 → 1282),
  anche per gli abitanti dei borghi.
- **Quanti** (dato astratto: una **densità** per km di strada, senza stato; nessun orario): di giorno in aperta campagna
  1,8 per km di maestra e 1,0 di carrareccia; entro 2,5 km da una rocca o un borgo ×4 (città ×5); entro 1 km da un
  villaggio ×3; di notte il 6 %, ai crepuscoli in proporzione. Vicino al cavaliere (900 m) si campionano le strade ogni
  50 m (rifatto ogni 150 m di cammino) e nascono persone dove la densità le vuole, durante il gioco solo oltre 350 m;
  al più 20 vive. Misurato in Node sul seme 570549: viandanti attesi **entro 250 m** (quelli che si vedono) 3,3 vicino ai
  borghi, 1,75 vicino ai villaggi, 0,7 in campagna (attesi meno di 0,5 nel 23 % dei punti di campagna).
- **Come camminano**: a sinistra, nella parte centrale (dal 05/12/2026: 0,3 m dentro il limite `CORSIA`, vedi sotto), 1,05–1,35 m/s secondo chi sono (bambini e venditori con
  la gerla più lenti), più lenti in salita.
  **Andatura** (`js/3d/persone3d.js`, la stessa degli abitanti dei borghi e di chi accompagna i veicoli): ogni gamba sta a
  terra per il 60 % del ciclo con il piede fermo mentre il corpo gli passa sopra, poi torna avanti col ginocchio piegato;
  il corpo scende a gambe aperte. Il passo si accorcia andando piano e si adatta alla statura (cadenza = velocità /
  lunghezza del ciclo in m del mondo), così il piede non scivola: ~1,7 passi/s a 1,2 m/s per un adulto, ~2,5 per un
  bambino. Prima (fino al 29/11) le gambe oscillavano come pendoli senza appoggio: piedi in aria e strisciati. Se il
  cavaliere, il cavallo o un veicolo stanno sul loro passo (da 1,2 m dietro a 2,6 m davanti) **si scansano** di 1,3 m
  sulla banchina, o verso il centro se fuori non c'è posto; senza varco si fermano e aspettano, poi tornano sul ciglio.
  Ai capi della strada entrano nel borgo o nel villaggio, proseguono oltre l'incrocio o tornano indietro. Nei villaggi
  passano non visti, come i carri.
- **«E: parla»**: il viandante più vicino davanti (3 m, ~45°) dà una riga, come gli abitanti dei borghi (`main.js`
  chiede prima a `abitanti3d.js`, poi a `carri.personaVicina`). Nessun dialogo.
- **Carri**: un po' più frequenti vicino ai borghi (intervallo sui rami dei borghi ×0,4 invece di ×0,5).
- **Costo**: si disegnano entro 250 m (gli abitanti dei borghi entro 110 m); CPU in Node 0,14 ms per fotogramma con
  ~13 viandanti vivi, massimo 1,3 ms (campionamento delle strade).
  Headless (seme 570549, ore 6:00, chiamate · triangoli, prima → dopo): partenza 208 · 660 815 → 208 · 661 239 (gli
  abitanti in vista, +212 triangoli a persona); bosco fitto 149 · 917 482 invariato; maestra vicino a un borgo
  (`&centro=94760,9958`, 7 viandanti vivi, 1 in vista) 138 · 647 782 → 139 · 649 064 (+1 chiamata: la mesh delle persone,
  che lì prima non aveva nessuno da disegnare). **Errore trovato e corretto**: con l'attributo dell'attrezzo la persona
  arrivava a 17 attributi per vertice (il limite WebGL è 16) e lo shader non si compilava: ora 15.

### Battute per strada (29/11/2026) — fatto, da provare

> Richiesta dell'utente: «Con gli abitanti lungo la strada non c'è un minimo di interazione? … dove stanno andando, quanto
> manca per…, informazioni sulle vicinanze». Proposta della sessione Mondo, seguita.

- **Con chi**: viandanti, carrettieri, bovari, postiglioni e cavalieri di scorta (`carri.personaVicina`, entro 3 m, più o
  meno di fronte; «E: parla» come per gli abitanti dei borghi). Le case di campagna oggi non hanno persone: niente lì.
- **Cosa dicono** (`parlaPerStrada` in `main.js`, testi in `BATTUTE` di `carri3d.js`), in tre parti:
  1. una battuta di **colore** per mestiere e stagione (solo la prima volta);
  2. la **meta** vera: il borgo, la rocca, la città o il villaggio più vicino al capo della strada verso cui va
     (entro 2,5 km; altrimenti «fino al crocevia»), la direzione e il tempo di cammino che manca;
  3. una **voce** sul luogo più vicino non ancora visto (siti entro 7 km; nella nebbia della Conoscenza, livello < 1),
     con direzione e tempo di cammino dal cavaliere. I luoghi curiosi (grotte, luoghi del fantastico, rovine,
     abbandonati, accampamenti, eremi) pesano meno della distanza, capanne e villaggi di più; si evita di ripetere i
     tipi appena raccontati. **Una voce su sette è falsa**: un luogo inventato a 2–5 km, dove non c'è niente.
- **Effetti**: il luogo della voce (anche quella falsa) si segna sulla Carta come «sentito dire» (Conoscenza livello 1,
  raggio 250 m, solo in Storia); la voce va nella **cronaca** del diario; quelle su grotte, rovine, luoghi del
  fantastico, abbandonati e accampamenti anche nella striscia **«dal mondo»** degli avvisi e nello scrittoio. La stessa
  persona non ripete una voce; alla seconda domanda ne dice un'altra, poi «Altro non so».
- **Incarichi**: se la sessione degli incarichi definisce `Incarichi.voceDiStrada({ x, z, chi })` → `{ testo }` | null,
  metà delle volte la voce viene da lì (aggancio facoltativo: oggi non c'è).
- **Prova dalla console**: `kd.parlaPerStrada(kd.carri.personaVicina(x, z, direzione))`.

**Non fatto.** Persone dentro la carrozza, pungolo del bovaro, frusta, lanterne di notte. Le ruote
anteriori non sterzano (la cassa segue la corda tra gli assi). I veicoli non entrano nei borghi né nei cortili.

### Cavalieri sulle strade, prima parte (07/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (dalla sessione cardinale): gruppi a cavallo con gli **stemmi veri** delle casate, coerenti con la
cronaca. Solo aspetto e movimento: le interazioni verranno con `docs/MISSIONI.md`. Tutto in `js/3d/carri3d.js`
(`CAVALIERI`, tabella facile da tarare); main.js passa `carri.fazioni(() => casate, giornoDiGioco)`.

- **Tipi** (`CAVALIERI.tipi`, densità `per` = gruppi per 10 km di strada, di giorno, × fattori dove valgono):
  pattuglia della casata delle terre (2–4, al passo; ×2,5 in guerra, ×2 entro 500 m da un confine, ×1,5 vicino ai borghi);
  messo (1, al trotto, in guerra al galoppo; ×3 in guerra; anche di notte); cavaliere errante (1, a volte con lo scudiero;
  stemma minore suo, `nuovoBlasone` diverso da quelli delle casate); squadra nemica (3–6, al trotto, solo nelle terre di
  una casata in guerra, col blasone di chi le è contro; ×3 entro 2,5 km da una rocca assediata); il signore col seguito
  (3–4: lui senza elmo, gli armati con elmo e lancia) entro 2,5 km dal suo borgo, raro e a caso (deciso dall'utente il
  07/12/2026: nessun giorno di mercato da calcolare).
- **Messi e notizie**: non legati a `notizie.js`, vanno per la loro strada a caso come gli altri (deciso dall'utente il
  07/12/2026: troppo complicato, non serve).
- **Nascita**: come i viandanti, nessun orario. Punti di strada ogni 120 m entro 1,1 km dal cavaliere (rifatti ogni 300 m
  o al cambio del giorno) con il contesto: casata (`casataDi`), guerre (`inGuerra`), confine (4 punti a 500 m), borgo
  vicino. Ogni 3 s nascono gruppi a un ritmo tale che in media ne siano vivi quanti la densità vuole; fuori vista
  (oltre 600 m) durante il gioco, ovunque al caricamento. Al più 4 gruppi.
- **Aspetto**: i cavalli e le persone in sella dei carri (istanze); sopravveste e gualdrappa nel colore del campo; scudo
  con lo stemma al fianco sinistro (una `InstancedMesh`, stemmi in un atlante 512 × 320 dipinto al caricamento con
  `dipingiStemma` di knight3d.js: una fonte sola con scudo, vessilli e Carta). Con G3: squadre nemiche col blasone del
  capo del lato opposto, mai di casate estinte; erranti diversi da casate, città, ordini e stemma del giocatore; i
  campioni si rifanno quando la vista delle casate cambia (nessun dato di una vista vecchia). Andature nel vertex shader degli animali: passo, trotto a bipedi
  diagonali, galoppo; la persona sobbalza appena al trotto e al galoppo.
- **Strada**: stessa CORSIA e stesso scarto all'incrocio dei veicoli. Un veicolo lento davanti nello stesso verso: il
  gruppo si sposta di 2 m verso il centro, lo passa e torna (`CAVALIERI.sorpasso`). Si fermano davanti al cavaliere.
- **Per MISSIONI**: `carri.cavalieri(x, z)` → `[{ id, genere, casata, stemma, n, x, z, fx, fz, distanza, velocita,
  fermo, visto }]`; `id` stabile per la sessione. Esclusi da `vicini` (scorta) e da `personaVicina` (battute: dopo).
- **Prova**: `&cavalieri=pattuglia|messo|errante|nemici|signore` fa nascere un gruppo sulla strada più vicina (con
  `nemici` in Visita la guerra è finta: la casata più vicina nella lista).

Misure. Headless, seme 570549, `&centro=60700,74300`, cavaliere a 15 m dal gruppo, prima/dopo nello stesso punto:
squadra nemica di 6 +3 chiamate e +13 mila triangoli; messo +2 e +2,2 mila;
errante +3 e +2,2 mila; signore con 3 armati +3 e +8,7 mila (le chiamate sono cavalli, persone e scudi, condivise da
tutti i gruppi e dai carri). Node, 2 h di Scena col cavaliere a 300 m dalla rocca, cronaca vera (guerra al giorno 25):
borgo in guerra 9 pattuglie e 5 messi, aggiornamento medio 0,084 → 0,104 ms (picco 4,2 → 4,4); borgo in pace
6 pattuglie, 0,056 → 0,073 ms (picco 1,6 → 5,5: un fotogramma, nascita o campionamento). Lettura della densità:
mediana 0,08 ms, al più 1,7 ms in Node, 2–6 ms la prima volta nel browser headless (al caricamento).

### Si fermano quando il cavaliere è vicino (07/12/2026) — fatto, da provare

Richiesta dell'utente: carri, viandanti e cavalieri si fermano quando il cavaliere va loro vicino (a pochi metri, o
davanti sulla loro strada) e ripartono quando si allontana. Le soste brevi a bordo strada non servono (decisione
dell'utente). Stesse soglie per tutti (precisazione dell'utente): `VIANDANTI.attesa = { vicino: 3,5, davanti: 7,
margine: 2 }`, e `CARRI.attesa` è la stessa tabella. Un veicolo (anche un gruppo di cavalieri) aspetta se il cavaliere è
entro 3,5 m da una sua sagoma o sulla sua strada fino a 7 m avanti; riparte quando è oltre di 2 m in più (niente
avvia-e-ferma al limite). I cavalieri frenano a 4 m/s² (i carri 1,6): un messo al galoppo si ferma in ~4 m. Il veicolo
di una scorta no: il cavaliere gli sta accanto apposta (resta la fermata di prima, se gli sbarra la strada). Il
viandante si ferma e si volta verso il cavaliere. Prova in Node (seme 570549, cavaliere fermo in mezzo a una maestra per
15 min): 6 fra veicoli e viandanti aspettano, chi si muove non gli passa mai a meno di 9,3 m; allontanato il
cavaliere, ripartono tutti. Headless: la pattuglia e il messo di `&cavalieri=` si fermano col cavaliere 16 m avanti e
ripartono quando lui si sposta.

### Viandanti importanti (18/12/2026) — fatto, da provare

Richiesta di MISSIONI (persone importanti che si fanno notare, #680): `carri.importante(id, true)` (id di
`personaVicina`, 'v…') rende importante un viandante delle strade: col cavaliere entro 15 m si ferma, si volta verso di
lui e gli va incontro lungo la strada fino a 2,5 m, al più 8 m da dove l'ha notato (`VIANDANTI.importante`); oltre
17 m riprende il cammino. Il gesto lo chiama MISSIONI con `carri.gesto(id, tipo)`. Il segno vale finché il viandante
vive. Prova in Node: col cavaliere 12 m avanti e 3 m di lato il viandante si ferma a 15 m, avanza di 8 m e lo guarda;
allontanato il cavaliere riparte. Prova: `&importanti` rende importanti tutti i viandanti.

### Il messaggero (18/12/2026) — fatto, da provare

Richiesta di MISSIONI (l'utente ha dato il via): `carri.messaggero({ x, z, aCavallo, nome, veste })` (x, z locali del
cavaliere) fa nascere un messaggero sulla strada, a 150–300 m di cammino dal punto di strada più vicino al cavaliere
(cercato entro 400 m, altrimenti null); restituisce l'id 'v…' (come `personaVicina`, `gesto`, `importante`). Percorre la
strada (a cavallo al trotto finché è a più di 25 m), poi va dritto dal cavaliere per i campi e si ferma a 2,5 m (3,6 in
sella) voltato verso di lui; se il cavaliere si allontana di oltre 6 m lo raggiunge. Non sparisce per distanza né per i
salti di tempo. `carri.congeda(id)`: torna al punto di strada da cui era sceso e da lì è un viandante come gli altri
(riprende la sua veste quando sparisce). Valori in `VIANDANTI.messaggero`. Prova in Node (seme 570549): a piedi arriva a
2,5 m dopo 274 s, a cavallo a 3,6 m dopo 162 s; segue il cavaliere spostato di 20 m; resta 3 min; congedato torna
viandante. Prova: `&messaggero[=cavallo]` ne manda uno 2 s dopo il caricamento.

## Viaggio di notte: torcia, fuoco del campo, zaino (28/11/2026) — prima PR fatta, da provare

Decisioni dell'utente (28/11, sessione «Piano di lavoro»): torcia comprata (una notte, `L`, in mano anche in sella),
tizzone dal fuoco, acciarino alla cintura, accampamento con `R` di notte se c'è legna, zaino ritarato con le bisacce,
legna nei biomi poveri da misurare prima dei rimedi. Regole di gioco in `docs/GDD.md` §2 «Pasti e zaino».

**Divisione in tre PR**: **(a)** zaino a 12 posti, bisacce +6, torcia e acciarino — *fatta* (#272); **(b)** fuoco
del campo e tizzone — *fatta*; **(c)** mucchietti di legna sparsa nei biomi poveri [deciso dall'utente il 28/11: niente
fascina; obiettivo da proporre, ~un mucchietto entro 150–200 m dalle strade, misurato prima e dopo]. Capanne dei
pastori in sospeso.

### (a) Zaino, bisacce, torcia, acciarino — fatta, da provare
- Logica in `js/knight.js` (`postiZaino`, `zainoPieno`, `haAcciarino`, `luceTorcia`, `torciaAccesa`, `controllaTorcia`;
  `torcia` nel salvataggio), dati in `js/data/items.js` (`ZAINO_POSTI` 12, `BISACCE_POSTI` 6, slot `cintura`,
  «Torcia» 1 oro, «Acciarino e pietra focaia» 3 oro alla loggia), incontri in `js/combat.js` (`pescaIncontro`, `luce`).
- In scena (`js/3d/knight3d.js`, `torciaInMano`): manico, stoppa e fiamma (cono additivo che tremola) nella mano
  destra; braccio alzato in avanti a piedi e in sella. **Nessuna luce in più**: la fiamma è la prima delle 4 luci
  vicine (`main.js`, `luciVicine`, `TORCIA`: 18 m, intensità 20), le altre restano a borghi e rocche.
- Libera: si parte con due torce e l'acciarino, per provare.
- **Misure** [Certo, Chromium headless, `?libera&seme=570549`, notte davanti alla porta del borgo]: chiamate
  203 → 206 con la torcia accesa, triangoli 658.711 → 658.770 (la fiamma in un solo passaggio: prima 207); nessun errore. Logica provata in Node (16 controlli:
  posti, bisacce, cavallo non vendibile con le bisacce piene, acciarino fuori dallo zaino, torcia di giorno rifiutata,
  spenta e riaccesa, consumata a Prima, niente animali timidi con la luce).

### (b) Fuoco del campo e tizzone — fatta, da provare
- `R` di notte (da Vespri) all'aperto: se c'è un fuoco acceso entro 8 m, o si può accenderne uno (acciarino, fuori
  da borghi e villaggi, `legnaEntro` del blocco), si accende davanti al cavaliere e si apre la carta del fuoco:
  dormire fino a Prima, prendere un tizzone, spegnere. Altrimenti si dorme all'addiaccio come prima (con la riga «Qui
  attorno non c'è legna» se manca solo quella). In sella: «Smonta per accamparti».
- Legna: `contaLegna` / `legnaEntro` in `js/mondo/vegetazione.js` (`LEGNA`): il blocco conta alberi e arbusti su celle
  di 10 m (201×201, ~160 KB) quando si prepara; stessa soglia della misura per bioma (provato in Node: stessa risposta
  del conteggio diretto in 40 punti su 40).
- Logica: `Knight.prendiTizzone`, `Knight.notteAllAperto` (`NOTTE_APERTO`), `Combat.INCONTRI.sonno` (addiaccio 25 %,
  fuoco 8 %; solo dove gli incontri sono attivi, fuori dai borghi). Un incontro nel sonno apre la carta dell'incontro al
  risveglio.
- In scena: `creaFuocoCampo` in `js/3d/edifici3d.js` (vicino alle torce del kit; un file a sé solo se l'utente lo
  vuole): pietre, legna, fiamme (tre coni additivi uniti), fumo (7 punti) — quattro chiamate; la luce è una delle 4
  luci vicine (`FUOCO_CAMPO`, 16 m). Spento: pietre, legna bruciata, cenere. Il cavaliere siede (`knight3d.siedi`,
  posa a terra con le ginocchia alzate), il cavallo è messo a 4,5 m. Il fuoco non è nel salvataggio: ricaricando
  sparisce (anche la cenere).
- **Misure** [Certo, Chromium headless, `?libera&seme=570549`, Scena spostata nel bosco a (94490, 24032), di notte]:
  chiamate 154 → **157** con il fuoco acceso (triangoli 648.192 → 648.605), 157 da spento con la cenere; la prima luce
  vicina va al fuoco (24). Carta del fuoco, cavaliere seduto, notte fino a Prima con la cenere, tizzone acceso fino alla
  Prima seguente; sulla neve a (66168, 5413) niente fuoco (manca la legna) e Salute −5. Nessun errore. Logica in Node
  (tizzone, notte al fuoco +10/+5, gelo −5 mai sotto 1; griglia della legna uguale al conteggio diretto).

### (c) Mucchietti di legna sparsa — fatta, da provare
Deciso con l'utente (28/11): niente fascina nello zaino; dove fa freddo o è arido e la legna manca, **mucchietti** di
rami secchi e ciocchi a terra, che valgono come alberi per il fuoco del campo. Obiettivo: legna entro ~150 m dalle strade.
- Generatore (`js/mondo/vegetazione.js`): tipo nuovo `mucchio` in `TIPI` (in fondo, gli altri semi non cambiano), griglia
  del mondo a passo 100 m, densità `D.mucchio` in `densitaVertice` con `MUCCHI` (probabilità 0,55 per cella dove serve;
  «serve» = freddo — neve, roccia, montagna, sopra o vicino al limite degli alberi — o sabbia, e la legna del posto
  sotto la soglia di `LEGNA`). Lontano dalle carreggiate come gli altri vegetali. Nessun cambio alle Carte
  (`VERSIONE_GENERATORE` resta): la vegetazione si piazza nei blocchi.
- `contaLegna` conta anche i mucchietti; per `legnaEntro` un mucchietto entro 50 m basta da solo. Se manca la legna ma
  un mucchietto è entro 150 m, R dice «poco lontano hai visto un mucchio di rami secchi: avvicinati».
- In scena (`js/3d/vegetazione3d.js`, `M.mucchio`): due strati di ciocchi incrociati e tre rami appoggiati, due varianti,
  visibili fino a 200 m; ombra finta piccola; nessuna collisione (ci si passa sopra).
- **Misura** [Certo, Node, 4 semi, 6 blocchi per bioma, stessa pipeline della misura qui sotto; % dei punti di strada
  con legna entro 50 m e con un punto con legna entro 150 m]:

| bioma · strade | entro 50 m prima → dopo | entro 150 m prima → dopo |
|---|---|---|
| neve · strade / sentieri | 0 → 34 % / 0 → 36 % | **0 → 100 %** / **0 → 100 %** |
| roccia · strade / sentieri | 64 → 72 % / 35 → 55 % | 76 → 100 % / 42 → 100 % |
| montagna · sentieri | 45 → 60 % | 55 → 100 % |
| pianura settentrionale | 65 → 74 % | 74 → 100 % |
| collina | 70 → 76 % | 85 → 100 % |
| pianura, foresta, sabbia, pianura meridionale | invariati | 100 % |

  42–62 mucchietti per blocco di 2×2 km (nei blocchi misurati, centrati su strade di ogni bioma).
- **Headless** [Certo, `?libera&seme=570549`, Scena spostata sulla neve a (66168, 5413)]: 226 mucchietti nel blocco,
  11 disegnati entro 200 m, **2 chiamate** (le due varianti) e 1.804 triangoli in più (128 → 130 chiamate). A Compieta,
  a 120 m da un mucchietto, R non accende il fuoco (addiaccio, gelo −5); accanto al mucchietto si apre la carta del
  fuoco. Nessun errore.

### (d) Evento della capanna dei pastori — fatto, da provare
Sito, 3D e porta della sessione Mondo (#276); qui l'evento `capanna.pastore`.
- Logica pura in `js/data/events_poi.js` (`Capanna`: `entra`, `notteDentro`, `ruba`, `animale`, righe del pastore;
  probabilità in `Capanna.P`), nemico nuovo `banditi.affamato` («Brigante affamato», tarato come il lupo) in
  `js/data/enemies.js`.
- In `main.js`: `apriCronista` manda le porte di tipo `capanna` ad `apriCapanna` (carta con le scelte: pane e formaggio,
  ospitalità, dormire al coperto, riposare di giorno), `dormiInCapanna` (sonno fino a Prima, ristoro, guai al risveglio:
  il furto nel racconto e nella cronaca, l'assalto apre lo scontro con Slancio −1). Chi c'è nella capanna resta uguale
  per mezza giornata (rientrando non si ritira il dado).
- **Misure** [Certo, Node, 1000 prove ciascuna]: ingresso di giorno 50 % vuota, 46 % pastore, 4 % animale; di notte
  69 / 28 / 4 %. Notti dentro: 87 % quiete, 9 % furto, 2,5 % brigante, 2 % animale. Quando il furto prende oro, 1–5
  (mai più di metà); un oggetto una volta su due. Garzone col coltello contro il brigante: vince 64 %, pari 35 %,
  perde 1 % (come contro il lupo: 63 / 36 / 1); scudiero con lancia e giaco: 89 / 11 / 0.

### Legna lungo le strade, per bioma (misura per la PR (c))
[Certo, Node, 4 semi (570549, 48213, 1234, 99001), 8 blocchi di 2×2 km per bioma centrati su strade, pipeline del
Worker e `posizionaVegetazione` vera]: per ogni punto delle strade (ogni 40 m) alberi (anche secchi) e arbusti
(cespugli, arbusti alti, sterpi, siepi) entro **50 m**. «Legna» = almeno 3 alberi o 6 arbusti.

| bioma (della cella) | punti | maestre e carrarecce con legna | mulattiere e sentieri con legna |
|---|---|---|---|
| foresta | 3.884 | 98 % | 100 % (pochi punti) |
| montagna (sotto la roccia) | 369 | 95 % | 98 % |
| sabbia (sterpi) | 1.918 | 100 % | 100 % |
| pianura meridionale | 488 | 96 % | — |
| pianura | 1.675 | 72 % | 58 % |
| collina | 4.321 | 71 % | 79 % |
| roccia | 2.296 | 68 % | **35 %** |
| pianura settentrionale | 2.322 | 66 % | — |
| neve | 1.050 | **0 %** | **0 %** |

Lettura: la legna manca davvero solo sulla neve (sempre) e in alta montagna sui sentieri (due volte su tre); nella
pianura settentrionale e in collina un terzo delle strade, cioè per lo più a tratti (campi attorno ai borghi, prati
aperti), dove basta camminare un poco. Le zone fredde sono dunque le uniche senza rimedio sul posto: lì servono la
**fascina** (portata da valle) o un **riparo**. Rimedi da scegliere con l'utente prima della PR (c).

## Capanne dei pastori e case lungo le strade (28/11/2026) — fatto, misurato, da provare

> Decisione dell'utente (dalla sessione cardine): capanne dei pastori a densità **media**, circa una ogni 2–3 km²
> (~1.500–2.000 per mondo), più fitte nei pascoli, in collina e in montagna, rade in pianura coltivata e nel bosco fitto;
> con la porta e «E: entra» che apre l'evento della capanna (lo scrive la sessione «Viaggio di notte»). In più: **alzare
> le case isolate** di campagna, così il mondo fra i luoghi è meno vuoto.

**Capanne** (`js/mondo/siti.js`, `SITI.capanne`, `aggiungiCapanne` in fondo a `completaSiti`). Un tipo di sito nuovo,
`capanna`, scelto per ultimo: non toglie posto agli altri siti, non è un nodo delle strade, non chiama un barcaiolo e
non conta nei vuoti della verifica (le capanne li nasconderebbero tutti). Ogni cella di terra (1 km) è candidata con la
probabilità del suo bioma (collina e montagna 0,9, pianura 0,6 e ×0,3 entro 2–6 km da una rocca, dove è coltivata,
roccia 0,35, sabbia 0,2, foresta 0,12; niente palude, neve, ghiaccio, pareti, sopra i 2.300 m); le celle si provano in
un ordine dal caso, con 1,05 km fra due capanne e 400 m dagli altri siti. Il punto è il più piano della cella
all'asciutto, spostato a caso di ±90 m (la griglia di ricerca è di 200 m e si vedeva il reticolo). Lineare nelle
celle: la ricerca del massimo di `scegliTipo` con ~2.000 siti costerebbe decine di milioni di confronti.
`VERSIONE_GENERATORE` `+capanne-1`.

**3D** (`createCapanneAPezzi` in `js/3d/villaggio3d.js`, `EDIFICI.capanna` in `js/3d/edifici3d.js`): un vano di
4,6 × 3,8 m alto 0,8 piani, porta bassa, niente finestre, comignolo né torcia (nessuna luce), tetto di paglia e frasche
(il clima freddo lo fa di scandole o lastre, il caldo a terrazza o coppi); pareti di pietra a secco, di tavole nella
campagna temperata sotto i 700 m (60 %). Un recinto vuoto per le pecore (6–8 m) accanto al 45 %. Tutte le capanne del
blocco in un kit solo per clima: **6 chiamate** per 1–4 capanne (604 triangoli l'una), contro le 11 di un ovile. La
porta è un edificio nominato (`tipo: 'capanna'`, `sito`), nell'elenco dei villaggi del blocco: `cercaPortaVicina` la
trova come le altre; finché l'evento non c'è, la Carta del cronista ha il nome e una riga. Sulla Carta un tetto a
capanna a solo tratto, da zoom 3 (`SEGNI.capanne`) e solo dove il cavaliere è passato; sulla minimappa solo da vicino.

**Case lungo le strade** (`CASE_CAMPAGNA.lungoStrade`, `caseLungoStrade` in `js/mondo/vegetazione.js`). Prima le case
isolate stavano solo nella campagna delle rocche: 148–271 per mondo, nessuna attorno ai villaggi né fra un luogo e
l'altro. Ora, sulle strade fini, un punto ogni 200 m ha una casa con probabilità 7 % (maestra), 6 % (carrareccia), 2,5 %
(mulattiera), ×3 entro 1,8 km da un villaggio o da una rocca; fuori dalla campagna dei luoghi, a 13 m oltre il bordo
della carreggiata con la facciata verso di lei (la strada è il suo accesso), 450 m dalle altre case della strada, a
volte (35 %) con una seconda casa accanto. Niente sopra i 1.500 m, in sabbia, neve, roccia, palude. Fuori dalla
campagna l'aia di terra battuta e l'orto si disegnano lo stesso (`aCampi` con le sole case). Le case non vanno nella
cache (si calcolano nella pagina, una volta per Carta), quindi non cambiano la versione.

**Misure** (30 semi, Node; distanze da un punto delle strade fini ogni ~500 m):

| | prima | dopo |
|---|---|---|
| capanne per mondo | — | 1.479–2.198 (media 1.824; collina una ogni ~2,7 km², pianura ~4,5, bosco ~12) |
| case isolate per mondo | 148–271 (media 213) | 671–937 (media 809), di cui 494–697 lungo le strade |
| case per km² di terra | 0,021 | 0,082 (×3,9) |
| dalla strada alla casa più vicina | 4,9 km | 1,7 km |
| dalla strada alla capanna più vicina | — | 1,1 km |
| dalla strada al primo edificio (case, villaggi, ovili, mulini, capanne, eremi, rocche) | 1,5 km | 0,6 km |
| punti di strada a più di 1 km / 2 km da ogni edificio | 60 % / 25 % | 14 % / 2 % |
| generazione della Carta (Node) | 15,5–20,2 s (media 17,8) | 16,1–21,0 s (media 18,1; i siti +0,34 s) |
| case di campagna, una volta per Carta nella pagina | 20–44 ms | 81–146 ms |

**Correzione: case verso le strade (29/11/2026).** Decisione dell'utente dopo la prima versione: a 1,7 km in media
dalla strada chi viaggia vede poche case; vuole «qualcosa di umano in vista quasi sempre, qualcosa da raggiungere ogni
1–2 minuti di corsetta», cioè lungo maestre e carrarecce una casa in vista ogni ~500 m. Le case lungo le strade
(`CASE_CAMPAGNA.lungoStrade`) ora: un punto ogni 100 m, gruppetto con probabilità 40 % (maestra), 34 % (carrareccia),
3 % (mulattiera), ×2 entro 1,8 km da un villaggio o 2,5 km oltre la campagna di un borgo, ×0,5 nella sabbia (steppa,
prima esclusa); 280 → 220 m fra due gruppetti; la prima casa a 13–48 m dal bordo della carreggiata, la seconda con
probabilità 45 %, la terza 40 %; uno su due ha l'orto con lo steccato dietro (`kit.orto`). Le case di campagna di un
blocco si disegnano in una zona di dettaglio sola (`zone: 1`): con 10 case 14 chiamate invece di 25. Le capanne vicino
a sentieri e mulattiere (entro 1 km) hanno il peso ×1,3: cambia poco (+3 per mondo), perché la distanza minima fra
capanne le limita già. `VERSIONE_GENERATORE` `+capanne-sentieri-1`.

**Misure** (30 semi, Node; strade: le maestre e le carrarecce, 1.533–1.800 km per mondo; «in vista»: entro 300 m):

| | prima | dopo |
|---|---|---|
| case isolate per mondo | 673–936 (media 810) | 4.206–5.142 (media 4.618), di cui ~4.400 lungo le strade |
| lungo la strada, una casa in vista ogni | 2.483 m | **489 m** (454–529) |
| strada con una casa entro 300 m | 20 % | 76 % |
| dalla strada alla casa più vicina | 1,3 km | 0,33 km |
| capanne per mondo | 1.479–2.198 | 1.484–2.202 |
| generazione della Carta | media 23,0 s | media 23,1 s (le case non sono nella cache) |
| case isolate, una volta per Carta nella pagina | 97–191 ms | 317–584 ms |
| blocco più pieno (seme 259699) | — | 31 case, 14 chiamate, 25.000 triangoli |
| blocchi con case: mediana / 90° percentile | — | 5 / 12 case |

**Correzione (29/11/2026, segnalata dall'utente: «nelle case manca la porta d'ingresso»; «2 km fuori dal borgo poche
case»).** (1) Porte, finestre e comignoli delle case di campagna stavano in una zona di dettaglio sola, il cui LOD era nel
baricentro di tutte le case del blocco: oltre 160 m da lì si spegnevano anche quelli della casa accanto al cavaliere.
Ora sono sempre accesi (`creaKit({ lontano: Infinity })`): stesse 14 chiamate, nessun triangolo in più nel conto del
blocco. (2) Le case lungo le strade erano escluse da tutta la campagna dei luoghi (fino a 2 km dal borgo); ora solo
dagli orti (`lungoStrade.orti`): seme 259699, case fra 0,3 e 2,5 km da una rocca 17,8 → 22,4 per rocca, in tutto
4.600 → 4.746.

La stima di partenza (~1.200 case) non bastava: con 1.650 km di maestre e carrarecce, una casa in vista ogni 500 m ne
chiede da sola ~3.300 gruppetti; ci si arriva con ~4.600 case. Il calcolo nella pagina (~0,4 s una volta, al primo
blocco) è da spostare nel Worker se su Pages si sente.

## Villaggi in pendio (30/11/2026) — fatto, misurato, da provare

Segnalato dall'utente: villaggio su un pendio irregolare con la strada che finisce sconnessa da quella del paese, vie e
terra battuta stese sul terreno senza ripiani (pendenze di traverso, strappi brevi), piazza senza nulla attorno su terreno
non piano, buco nel terreno all'angolo di una casa. Causa: la pianta nasceva in `villaggio3d.js`, dopo il terreno, e non
poteva spianare nulla. Decisioni dell'utente: la pianta passa al generatore (nuovo file `js/mondo/villaggi.js`); con una
sola strada d'accesso la via finisce sulla piazza e oltre c'è un sentiero.
- `pianteVillaggi` (dopo `precalcolaStrade`, prima della griglia) scrive `sito.pianta`: vie = le strade della rete dentro il
  paese (nessuna lo attraversa più per conto suo), piazza accanto alla via nel punto più piano entro 0,5 R alla quota della
  strada (o al capo dell'unica strada, con il sentiero che si assottiglia nell'erba), vicoli lungo le curve di livello
  (pendenza ≤ 8 %), pieve, locanda e case attorno alla piazza, case lungo vie e vicoli e in seconda fila.
- Terrazzi (`spianaVillaggi`, in `quotaFinale` prima delle strade): piazza, vicoli col ripiano, un terrazzo piano per casa
  (scavo o riporto ≤ 2,5 m), scarpate al 60 %. `villaggio3d.js` disegna la pianta (l'ovile resta com'era).
- Misura (5 semi, 200 villaggi; prima → dopo): traverso della via, mediana sui siti oltre l'8 % 4,6 % → 0,1 %, oltre il
  15 % 8,2 % → 0,1 %; dislivello nella piazza 1,5 → 0,3 m e 2,2 → 0,4 m; case con più di 1,5 m sotto 114/197 → 14/217 e
  44/60 → 7/69; vie che finiscono nei campi 192 villaggi su 200 → 3 capi isolati; strappo dei vicoli p90 ≤ 8 %.
- Costi: generazione +~3 s (+10 %), Carta +0,6 MB, `quotaFinale` nei villaggi +12 %; un villaggio 16 chiamate come
  prima, ~14 000 triangoli (14 700 prima). `VERSIONE_GENERATORE` `+villaggi-pianta-1`.
- Resta (rete delle strade, prossimo lavoro): in un villaggio su 200 due strade arrivano al centro con 7,5 m di differenza.

## Spiaggia dei laghi (30/11/2026) — fatto, misurato, da provare

Segnalato dall'utente dopo la #309 (seme 570549, 116,06 · 8,55 km, inverno): la riva scende verso il lago «a gradini
regolari, come una scalinata di celle», poi un dirupo scuro e netto fra terreno e acqua. Misura in Node (raggio 500 m):
sulla soglia dell'indicatore «lago» il terreno saltava di 22,9 m in un metro, con il fondo naturale 22,4 m sotto il pelo
dentro e la riva 0,1–0,5 m sopra fuori. Il bordo dell'acqua non è la maschera a quadrati da 31 m (12 attraversamenti
su 100 sui lati dei quadrati): è quel dirupo disegnato sui triangoli da 7,8 m. C'era già prima della #309.
- `conRiva` (scena.js): dentro il lago, vicino alla soglia, il fondo sale a `spiaggia.bordo` (0,2 m) sotto il pelo e
  scende di `spiaggia.fondo` (30 m) entro `spiaggia.fascia` (0,1) di indicatore; dove il fondo naturale è più alto resta
  quello. La riva fuori scende da 0,5 a 0,3 m sopra il pelo. Modalità reale esclusa (laghetti fini col rilievo vero).
- Misura (570549, 825177, 259699; attraversamenti della riva fra celle di lago e di terra): salti oltre 1 m 90 → 0,
  massimo 54,4 → 0,5 m; al punto segnalato 22,9 → 0,5 m, acqua fuori dal lago 6139 → 2309 punti su 976 mila. Pontili dei
  laghi (36): punta con meno di 1,1 m d'acqua 8 → 9, lunghezza media 17,5 → 18,4 m. `VERSIONE_GENERATORE`
  `+spiaggia-laghi-1`.

## Strade dirette fra le rocche (30/11/2026) — fatto, misurato, da provare

Richiesta dell'utente (immagine con le strade mancanti in giallo): la rete tenga conto anche di connessioni libere che
fanno risparmiare tempo di viaggio. Diagnosi (10 semi, coppie di rocche a 3–30 km in linea d'aria, 1153): la strada
diretta per terra possibile è 1,14–1,20× la linea d'aria, la rete 1,46–1,74× quella strada (mediana per seme); 754
coppie (65 %) oltre 1,3×. Causa: gli anelli (`anelli`, 25 000 m equivalenti, ~13 km in piano) non arrivano fra rocche,
quasi sempre più lontane: la rete restava un albero.
- `rocche` (strade.js): fra due rocche entro 35 km in linea d'aria, collegamento diretto se il giro sulla rete costa
  più di 1,3× il diretto. Carrarecce, non maestre: come maestre i km di maestra triplicavano (312 → 833 su 570549).
- Misura (10 semi, su `main` con le strade fra villaggi e le entrate): rete / strada diretta 1,33–1,59 → 1,11–1,16;
  rete / linea d'aria 1,62–1,89 → 1,33–1,45; coppie oltre 1,3× 681 → 265; km di strade +15 % (mediana 1804 → 2076),
  generazione +~6 %. Fondovalle (entro 300 m da acqua dolce, pendenza < 5 %): 13,8 % → 12,7 % dei km (le strade nuove
  passano anche le colline); salita 41 → 42 m/km.
- Fondovalle: le strade lo preferiscono già (10–13 % dei km contro il 3–5 % del territorio); dopo questa PR si rimisura
  prima di aggiungere altro. `VERSIONE_GENERATORE` `+rocche-dirette-1`.

## Gradino alla soglia delle porte (30/11/2026) — fatto, misurato, da provare

Segnalato dall'utente dopo la #305: uscendo da una rocca o un castello senza rampa (porta a raso) c'è un gradino di pochi
centimetri fra la soglia o il lastricato e la strada esterna. Causa: il cavaliere cammina sul nastro della strada, 12 cm
sopra il terreno disegnato (più lo scarto della quota della strada, ±15 cm), il selciato del passaggio sta a 1–2 cm.
- `stradeBlocco` (strade.js) segna i pezzi che cominciano o finiscono sulla soglia di una porta (`capi[2]`, `capi[3]`);
  `creaNastroStrada` (acqua.js) negli ultimi `STRADA.soglia.raccordo` (5 m) scende a `soglia.sopra` (1,5 cm) sul
  terreno, e lì la luce minima sul terreno (`sollevaSuTerreno`) scende con lei. Pendenza del raccordo 2–5 %.
- Misura (Node, 16 porte senza rampa su 570549 e 825177; nastro sopra il terreno alla soglia): 8–28,5 cm → 1,5–7,4 cm
  (14 su 16 entro 3 cm). La Carta non cambia.

## Strade che tagliano il piede di una rampa (30/11/2026) — fatto, misurato, da provare

Dopo la #316 (segnalazione dell'utente: strade e rampa sovrapposte): su 570549 una carrareccia di passaggio tagliava di
sbieco il piede della rampa della rocca 15 (42139, 51692). Il tracciato fine teneva i nodi della griglia da 20 m a 6 m dalla
rampa (`rampaMargine`), ma un passo da 28–45 m fra due nodi ci passava sopra.
- `tracciaTratto` (strade.js): vicino a una rampa (entro 40 m) anche il passo si controlla, con campioni ogni ~5 m a
  `rampaMargine / 2` dai pezzi della rampa; non il primo e l'ultimo passo (l'arrivo della rampa è un estremo del tratto).
- Misura (10 semi, 151 rampe): rampe attraversate da una strada a più di 30° 2 → 0; tratti e ricerche fallite invariati
  (783/5, 829/1, 734/10 su tre semi). `VERSIONE_GENERATORE` `+rampe-passo-1`.

## Fossa sotto l'acqua lungo la costa (30/11/2026) — fatto, misurato, da provare

Segnalato dall'utente (seme 566987, 48,78 · 61,32 km): «un'evidente fossa scavata sotto il lago, che coincide con la
smussatura fine del bordo»; sulla Carta un alone parallelo alla riva con il bordo netto. Il punto è una laguna costiera
(mare), non un lago: la #319 non c'entra (profili identici prima e dopo). Causa: in `quotaMondo` l'ampiezza del rilievo
fine sotto lo zero partiva da `base` (8 m), sopra dalla formula della terra (con il rilievo locale, molto di più); sulla
costa grossa della Carta (quota 0, la linea liscia) il rilievo fine saltava di colpo, fino a 12 m in un metro nel punto
segnalato (154 m altrove): fra quella linea e la riva vera un canale con una parete netta, poi una secca.
- Sotto lo zero l'ampiezza parte da quella della terra a quota 0 nello stesso punto e cala verso il fondale entro 60 m di
  profondità: il rilievo fine è continuo sulla costa grossa.
- Misura (566987, 570549, 825177; attraversamenti della costa grossa fra celle di mare e di terra): salto mediano 7,1–7,5 m
  → 0,11–0,12 m; salti oltre 1 m 3320 → 9 (570549: gruppi montuosi sul mare, da guardare); pontili invariati.
  `VERSIONE_GENERATORE` `+fondale-costa-1`.

## In cima alla rampa si entra nel borgo; parapetti sui due lati (30/11/2026) — fatto, misurato, da provare

Segnalato dall'utente (seme 570549, rocca 15, dopo #316, #321 e #322): in cima alla rampa il selciato sotto l'arco stava
più in basso del pianerottolo e il cavaliere restava bloccato sulla soglia; parapetto lungo solo a sinistra.
- Causa del blocco: il pavimento del passaggio sotto la torre-porta partiva dal terreno disegnato alla soglia esterna;
  la griglia del blocco (7,8 m) lì mescola la rampa con la scarpata e stava 0,7 m sotto il pianerottolo: entrando un salto
  in giù, uscendo un gradino di 0,7 m (oltre i 0,4 che si salgono). Ora con la rampa davanti il pavimento parte dalla sua
  quota (`quotaRampe`).
- Parapetti: sui due fianchi di ogni tratto (prima solo sul lato lontano dal muro, come per la vecchia rampa lungo le
  mura), non dentro il pianerottolo che ha i suoi. E le collisioni del borgo coprono tutta la rampa: prima finivano 8 m
  oltre le mura e i parapetti più in là non fermavano il cavaliere.
- Misura (Node, terreno come la griglia del blocco): porte con rampa dove il suolo salta più di 15 cm fra rampa,
  passaggio e via (assi a 0 e ±1,8 m), 10 semi: 123 su 163 → 2 (18 cm); rocca 15: 0,69 m → 0,08 m. Parapetti (570549,
  21 rampe, campioni ogni metro oltre il pianerottolo): con collisione su entrambi i lati 5 su 1468 (due semi) → 1026 su
  1026; corridoio di ±1,5 m dall'arrivo a 12 m dentro la porta libero su 21 rampe. La Carta non cambia.

## Laghi nell'orizzonte come nel blocco (30/11/2026) — fatto, misurato, da provare

Segnalato dall'utente (seme 570549, 116,06 · 8,55 km, dopo #319 e #323): da lontano il bordo del lago mostra ancora un
grande gradino angoloso, pareti piatte e scure a triangoli grossi, che sparisce avvicinandosi; più al largo una riga netta
dove l'acqua cambia colore, sul limite del blocco. Misura in Node: il terreno dell'orizzonte (griglia da 62,5 m) segue
quello esatto (scarto mediano 0,1 m, terra sopra l'acqua in 9 punti su 68 769). Il difetto è l'acqua: l'orizzonte
abbassava sotto il terreno gli angoli dei quadrati di lago fuori dalle celle di lago della Carta, mentre il blocco disegna
l'acqua dove l'indicatore supera la soglia. Lungo la riva, sopra la spiaggia (#309, #319), quei quadrati diventavano
piani d'acqua inclinati e scuri: 973 su 3678 entro 6 km dal punto.
- `creaOrizzonteAPezzi`: un angolo è nel lago se `livelloLago` lo dice (la regola del blocco); fuori, come prima, scende
  sotto il terreno. Quadrati con angoli abbassati 973 → 250 (quelli sul bordo vero, coperti dalla riva); triangoli e tempo
  dell'orizzonte invariati (7356; ~0,75 s in Node). La Carta non cambia.
- [Probabile] La riga di colore sul limite del blocco è lo stesso difetto (il primo anello comincia lì): da riguardare
  dopo l'unione.

## Landa, passo 1: il rilievo (30/11/2026) — fatto, misurato, da provare

Richiesta dell'utente (foto del Quiraing): non altopiani, ma «sentieri nella roccia mista a erba, molti affioramenti
rocciosi sia piccoli che con pareti verticali improvvise e cima raggiungibile dall'altro versante, laghetti nelle conche e
punti di valico tra due affioramenti»; zone non estese e caratteristiche varie, non tutte ripetute ogni 100 m. Prove in
Node con l'utente (prova B), poi qui.
- `rilievoLanda` (scena.js, in fondo a `quotaMondo`, solo mondo generato): poggi erbosi (forti solo in alcune zone),
  affioramenti su una griglia sparsa a gruppi (coda dolce fino alla cima, parete quasi verticale dall'altro lato, contorno
  irregolare), e pochi gruppi alti (80–150 m, 2–4 affioramenti con selle fra loro) su una griglia di 6 km come punti di
  riferimento. Pareti tutte più o meno dallo stesso lato (`LANDA.verso`).
- Dove: celle fredde (−4…9 °C) e umide (> 0,5) fra 250 e 1100 m, senza bosco, palude, neve, ghiaccio, a chiazze (rumore
  di 12 km); spenta entro 150–600 m da rocche e borghi (`terrenoBase` rifà lì la griglia fatta prima dei luoghi).
- Strade: nel tracciato fine un passo oltre il 60 % non si fa (`STRADE.scena.parete`): girano attorno alle pareti.
- Misura (570549, 825177, 259699; prima → dopo): zona 206, 52, 36 km²; nella zona pendenze oltre 35° 0,2 → 1,5 % dei
  punti (570549), oltre 60° 0 → 0,2 %; rilievo aggiunto mediano 26 m per cella, 132 m al gruppo più alto; rocche e
  verifica dei luoghi invariate (nessuna rocca nella zona); strade nella zona 72,5 → 59 km, oltre il 15 % 0,21 → 0,26 km;
  ricerche fallite 1 → 0, 7 → 10 (tratti nuovi lontani dalla landa: la rete cambia di poco), 2 → 2; generazione +4–6 %.
  `VERSIONE_GENERATORE` `+landa-1`. Prossimo passo: laghetti nelle conche della landa.

## Rupi e guglie sulle pareti (30/11/2026) — fatto, misurato, da provare

L'utente dopo la landa, passo 1: «non c'è una parete di roccia netta», «forma da vulcano», «solo chiazze di terreno
roccioso»; «servirebbe un parametro più duro». Diagnosi in Node: il generatore mette già pareti fino a 83–86° e la mesh da
7,8 m le conserva (oltre 60°: 3,25 % → 3,24 %, 1,52 → 1,53 %, 1,93 → 1,92 % nei tre punti); la durezza si perde nella forma
(cupole) e nell'ombreggiatura (normali mediate). Decisione dell'utente: rocce 3D, poi rilievo più duro solo in landa e
montagna (passo a parte); niente parametro su tutto il mondo.
- Due tipi nuovi della vegetazione, gruppo rocce (`ROCCE_PARETE`, js/mondo/vegetazione.js): **rupe** (blocco a facce
  piane, ~3,2 m a scala 1) e **guglia** (pezzi impilati che si stringono, ~4,2 m), sulle pareti (pendenza fine 40–58° e
  oltre) della landa e della roccia di montagna. Partono dal piede e arrivano all'orlo: la scala è il salto del terreno nei
  4×4 vertici attorno (rupe ×1–5,5, guglia ×1,3–3,2); dritte (niente inclinazione né altezza a caso). In fondo all'elenco
  dei tipi: gli altri oggetti non si spostano.
- Stesse regole delle rocce: niente sulle strade, nei terrapieni di rocche e borghi né nei villaggi; collisione
  (raggio 1,0 e 0,75 × scala, sommità alta: non si scavalcano); ombra al suolo; due livelli di dettaglio (vicino 350 e
  450 m), due varianti di rupe e una di guglia.
- Misura (Node, 570549, blocchi dei tre punti segnalati; prima → dopo): rupi 394–693 e guglie 34–61 per blocco; chiamate
  della vegetazione 16–17 → 21–22 (budget 35); triangoli visibili dal centro del blocco +35–56 mila; fuori dalla landa
  e dalla roccia niente (blocco di confronto: 0 rupi, chiamate e triangoli uguali). Rupi e guglie a meno di 2 m da una
  strada 0, dentro i piani di luoghi e villaggi 0, senza collisione 0 (su 1794). ms della GPU non misurati (F3).

## Luoghi di passo: valichi, sentinelle, ospizi, accampamenti (30/11/2026) — fatto, misurato, da provare

Richiesta dell'utente: i luoghi segnati sulla Carta che in scena non avevano niente. File nuovo `js/3d/passi3d.js`
(approvato dall'utente), con l'interfaccia dei villaggi; main.js lo chiama in `costruisciVillaggi`. Il generatore non
cambia: niente spianamento (zoccolo del kit fino al terreno), alberi fuori con `pianoDelPasso` (8–22 m).
- **Valico** (tutti, `carta.valichi`): cippo di pietra con la croce di ferro e un ometto di 10–15 sassi; a lato della
  strada (2,4 m dalla banchina) se la strada passa entro 20 m.
- **Sentinella** (valichi presidiati, siti `sentinella`): torre del valico (torretta del kit con feritoie e tetto di
  lastre), corpo di guardia, braciere acceso (luce vicina di notte), una sbarra alzata sulla strada se passa entro 32 m
  (si passa sotto), 2–3 guardie (`persone`, abitanti3d.js).
- **Ospizio** (siti `ospizio`): edificio del kit in pietra a due piani, tetto di scandole, campanella a vela con la croce
  sul timpano, legnaia sotto la tettoia, recinto, panca; facciata sulla strada. Il frate alla porta.
- **Accampamento** (siti `accampamento`, varianti): 3–6 tende a capanna o coniche attorno al fuoco del campo
  (creaFuocoCampo), tronchi, casse, botti, sacchi, legna; soldati: stendardo e rastrelliera di lance (elmo come le
  guardie); mercanti: carro col carico; briganti: tele scure e il bottino. 2–4 persone attorno al fuoco.
- Un kit per clima per tutti i luoghi di passo del blocco; dettagli sempre accesi (`lontano: Infinity`: luoghi sparsi
  su chilometri in una zona sola). Misure nella PR.

## Landa, passo 3: rilievo duro (30/11/2026) — fatto, misurato, da provare

Segnalato dall'utente: gli affioramenti sembravano «vulcani», senza pareti nette. Diagnosi in Node: la mesh da 7,8 m
conserva le pareti del generatore (83–86°); la durezza si perdeva nella forma a cupola e nella luce per vertice, che
arrotonda gli spigoli. Decisione dell'utente: rilievo più duro solo in landa e montagna, non un parametro globale.
- `profiloAffioramento` (scena.js): cuesta. Coda dritta a gradoni di ~6 m (`LANDA.gradone`, da 2 a 12 salti), parete larga
  il 40 % di prima, dorso piatto con fianchi ripidi (prima: coda curva, cima a cupola, sezione a parabola).
- Massicci (`DETTAGLIO.massicci.strati`, 14 m): strati orizzontali, ripiano e scalino, solo sulle pareti di roccia; non su
  ghiaioni e forcelle.
- Luce (terrain.js, `PARETI`): fra ~40° e ~50° di pendenza della faccia la normale passa da quella per vertice a quella
  della faccia (derivate della posizione). Non nella cottura del colore. Costo: qualche operazione per pixel, da misurare
  con F3 sulla scheda vera.
- Misura (prima → dopo). Tre affioramenti di 570549, pendenza oltre 60° sulla mesh da 7,8 m: 3,2 → 4,2 %, 1,5 → 4,3 %,
  1,9 → 3,8 %; massimo 82–86° → 87°. Zona di landa, oltre 35°: 1,5 → 2,6 % (570549), 1,9 → 2,3 % (825636), 0,9 → 1,4 %
  (259699). Pareti dei massicci (570549): oltre 60° 19,8 → 21,3 %, ripiani sotto 15° 21,5 → 25,9 %. Strade oltre il 15 %
  nella zona 0,26 → 0,5 km (su 70), 0,04 → 0,04, 0 → 0,07. Verifica dei luoghi ok, nessuna rocca nella zona; villaggi
  invariati nel numero. Generazione: da −2 a +8 %.
- Effetti fuori dalla landa: il rilievo fine cambia i fiumi fini e con loro la scelta delle rocche (come già con il passo
  1). 825636: rocche 31 → 30, quattro spostate; 259699: quattro spostate, ricerche di strada fallite 2 → 6, tutte fuori
  dalla landa attorno allo stesso nodo che fallisce già oggi (43,0 · 68,1 km). 570549 invariato. Provato: scegliere le
  rocche senza la landa non cambia nulla (l'effetto passa dai fiumi).
  `VERSIONE_GENERATORE` `+landa-2`.

## Landa, passo 2: laghetti nelle conche (30/11/2026) — fatto, misurato, da provare

Decisione dell'utente: laghetti solo nella landa, nessun ruscello (acqua ferma nelle conche chiuse).
- `trovaLaghetti` (scena.js, in `terrenoBase`): priority flood sulla griglia del terreno base (62,5 m) dentro la landa,
  con uscite al bordo della zona, sull'acqua e vicino al mare; conche di 0,4–25 ha e al più 6 m. Ogni laghetto ha il
  formato dei laghi fini della modalità reale (`carta.laghetti`: riquadro, livello dove la conca trabocca, d = celle dalla
  riva). `pesoLago` li guarda oltre alle celle di lago della Carta (indice per cella): acqua nel blocco e nell'orizzonte,
  riva e spiaggia (`conRiva`), strade e villaggi che li evitano, la Carta, tutto da ciò che c'era. Le celle attorno del
  terreno base si rifanno con l'acqua.
- Misura (570549, 825177): laghetti 268 e 26, da 0,8 a 3,5 ha (mediana 0,8), 306 e 26 ha in tutto; villaggi, lotti delle
  case, rocche e punti delle strade in acqua: 0. `livelloLago` (che passa da `pesoLago`) fuori dalla landa 80 → 86 ns
  per chiamata, nella landa ~130 ns; generazione: `terrenoBase` 1,4 → 2,0 s, le altre fasi invariate (entro il rumore).
  Dopo il passo 3 (rilievo duro): laghetti 285 e 24 (0,8–3,5 ha, 320 e 23 ha), sempre 0 villaggi, lotti, rocche e punti
  di strada in acqua; `livelloLago` 85 ns fuori dalla landa, 113–128 ns dentro.
  `VERSIONE_GENERATORE` `+laghetti-1`.

## Strade: stessa quota dove si incontrano (30/11/2026) — fatto, misurato, da provare

Regola dell'utente (seme 825636, gradino di 7,5 m all'incrocio di un villaggio): le estremità delle strade che si
incontrano nello stesso nodo hanno la stessa quota. Causa: ogni tratto calcola la quota da solo; un guado o un ponte
vicino al capo la sposta (lì un guado a 20 m dal centro del villaggio abbassava l'ultimo pezzo di una strada di 7 m).
- `quoteNodi` (strade.js, in `precalcolaStrade` dopo la fusione dei tratti): capi entro 3 m prendono la quota del capo più
  lontano dal terreno (il più vincolato); un capo o un nodo sul fianco di un'altra strada prende la quota di quella.
  Raccordo lineare su almeno 30 m, più lungo se serve a restare entro l'80 % della pendenza della classe, mai dentro ponti
  e guadi, mai fino all'altro capo. Capi alle porte e agli approdi fermi (`NODI`).
- Misura (825636, 570549, 259699; prima → dopo): nodi con salto oltre 10 cm 3, 1, 3 → 0 (oltre 2 m: 2 → 0); innesti a T
  oltre 10 cm 130, 135, 151 → 0 (oltre 50 cm 50, 48, 57 → 0). Km oltre il 15 % 38,1 → 38,0, 73,3 → 73,3, 32,1 → 32,0;
  ricerche fallite invariate (10, 0, 6); rocche, villaggi, lotti e piazze invariati; capi alle porte identici. Costo
  ~0,2 s nel Worker. `VERSIONE_GENERATORE` `+nodi-1`.

## Strade e laghi fini: giro attorno o traghetto (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente dopo i laghi di sbarramento (seme 570549 a 43,6 · 73,3 km): 6–8 strade dritte attraverso un lago di
~6×4 km. Causa: la rete delle strade lavora sulle celle di 1 km e vedeva solo i laghi della Carta; la ricerca fine scarta
l'acqua, e dove il lago chiudeva il corridoio falliva e restava la linea dritta della rete. Anche alcuni nodi delle valli
dei valichi (fondovalle) finivano sott'acqua.
- `LAGHI_FINI` (strade.js): frazione di ogni cella coperta da `carta.laghetti` (sbarramento e landa). Oltre il 25 %, o col
  centro nell'acqua, la cella vale acqua per la rete (`costiCarta`) e per i traghetti (`specchi`); sotto, costa di più
  in proporzione (meglio girare). I nodi della rete non stanno nell'acqua di un lago fine.
- Ricerca fine: terzo tentativo con corridoio 6 volte più largo (`giroLargo`), per i laghi che sbarrano la valle.
- Traghetti: gli specchi dei laghi fini entrano nella regola di sempre (giro a piedi molto più lungo della traversata, o
  riva isolata), da pontile a pontile.
- Misura (10 semi, main con piane alluvionali → ramo): km di strada sull'acqua di un lago fine 572 → 4,0 (tratti 372 → 15,
  di cui 12 con ricerca fallita: isole o passaggi dove il giro non si trova); traghetti 87 → 108; rocche e villaggi
  invariati; km di strade +0–4 % (giri); tempo di generazione invariato entro il rumore. `VERSIONE_GENERATORE`
  `+strade-laghi-1`.
- Poi (segnalato dall'utente: villaggio sull'isola, strada sul lago con un carro sopra): i tratti che dopo tutti i
  tentativi passano ancora sull'acqua per più di 30 m si tolgono (`togliSullAcqua`, tracciato fine vuoto); all'isola si
  arriva col traghetto. Il ramo dei carri si spezza lì. Strade sull'acqua dei laghi fini nei 10 semi: 0,14 km (4 tratti di
  27–45 m, ponti e guadi alle rive).

## Grotte che entrano nel pendio (01/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: la grotta era «un blocco liscio a forma di casetta» appoggiato al pendio. In `rovine3d.js`:
antro ad arco irregolare con la volta orizzontale che entra nel monte e il fondo che sale col terreno, colore dalla
roccia al nero; fuori un guscio di roccia dove l'antro sporge; imboccatura di rocce spigolose (quelle della
vegetazione, esportate) del colore del terreno nel punto: due massi ai lati, uno lungo sopra l'arco, un mucchio di
massi e zolle di terra smossa sopra e ai lati, ghiaione a ventaglio verso valle. Una chiamata, ~1,5–1,8k triangoli
(prima ~0,6k). Difetto corretto insieme: l'oggetto di grotte e luoghi del fantastico restava all'origine del blocco
(geometrie in coordinate del sito), quindi si disegnava spostato di quanto il sito dista dal centro del blocco.
- **Retro raccordato al pendio** (segnalazione dell'utente, 02/12: «dietro non è connessa con il pendio e le rocce stanno
  sospese»). La volta resta orizzontale mentre il monte sale, quindi da monte e di lato si vedevano il guscio grigio e i
  massi posati sopra, staccati dal terreno. Ora un cumulo di terra (`MISTERI.grotta.cumulo`) copre la volta e scende a
  scarpata fino al terreno, ai lati e verso valle: fuori dall'antro sta al massimo 2,6 m sopra il terreno e cala
  allontanandosi, così sui pendii ripidi non scende per decine di metri. Davanti all'imboccatura non c'è. Ha il colore
  del terreno nel punto. I massi e le zolle del mucchio si posano sul cumulo, affondati per un terzo, e la collisione
  copre la volta fino al fondo dell'antro. Una chiamata come prima, +0,3–0,6k triangoli.
- **Fronte pieno** (riscontro dell'utente, 02/12: da davanti si vedeva attraverso fra i massi, «come un telo»). L'anello
  fra la volta e il guscio, sul davanti, era aperto: ora è chiuso. Il cumulo si posa sul bordo del guscio lungo l'arco
  (una fila della griglia cade su d = 0), e dove finisce sopra il terreno, ai fianchi dell'imboccatura e ai margini, una
  parete vista dai due lati scende fin sotto il terreno: niente più ali sottili viste di taglio. Da fuori si vede solo
  l'antro, che sfuma nel buio.

## Strade sul ripido, passo 1: sezione continua (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: sui tornanti in roccia il terreno attorno alla strada era a gradoni, «ripiani segmentati, irreali».
Causa: `spianaStrade` seguiva solo la strada più vicina; dove due strade, o due gambe dello stesso tornante, a quote
diverse si contendevano un punto, sulla linea di mezzo il terreno saltava da una scarpata all'altra (8–22 m in 1 m).
- Ora ogni segmento vicino vuole la sua quota (piano su carreggiata e banchina, scarpata di sterro e di riporto al più
  0,6, sfumata nel terreno) e il terreno è la media pesata, con peso 1/r⁴ e r = distanza oltre la banchina + 0,4 ×
  distanza dall'asse + 0,3 m (`SEZIONE`): continua ovunque, esatta sull'asse.
- Misura (570549 e 259699, cinque strade a tornanti; main → ramo): salto massimo del terreno in 1 m 12–20 m → 4–6 m (resta
  la parete fra due gambe troppo vicine: passi successivi, piazzali e tornanti più larghi); terreno sull'asse ≠ strada 0 →
  ≤ 4 cm; celle della mesh oltre 50° 0,5–7,5 % → 0–3,7 %. Bordi della carreggiata oltre 20 cm dal piano 0,8 → 1,2 %,
  massimo 4,1 → 2,6 m. Villaggi invariati. Costo: invariato a punto (~1,2–1,4 µs presso le strade), griglia del mondo
  +0,1 s; triangoli invariati. `VERSIONE_GENERATORE` `+sezione-1`.

## Monasteri: la strada arriva alla porta, rampa in asse (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: la strada si fermava molto prima delle mura del monastero e l'ingresso restava sospeso sul pendio.
Causa: il monastero (rocca che ha cambiato tipo) sta sul piano della rocca, ma la porta del luogo, dove arriva la rete,
era quella del borgo, che nel monastero non si costruisce (il terrazzo è l'orto grande, 4–17 m più in basso).
- `portaMonastero` (siti.js, quando la rocca diventa monastero): la porta passa sul contorno del piano della rocca, sul
  lato col terreno davanti più vicino alla quota del piano e più dolce, mai verso il terrazzo del borgo
  (`luogo.portaBorgo` conserva quella di prima). Rampa d'ingresso in asse come un pezzo di piano `rampa` dei borghi
  (dalla soglia al terreno al 10 %, al più 14 %, 4–30 m); il terreno base attorno si rifà (`aggiornaTerrenoBase`).
- Strade: la rampa del monastero non è vietata alla ricerca (è la strada d'ingresso); la rampa della strada parte dalla
  soglia (`rampaPorta`). In 3D il varco della cinta si apre già dove arriva la strada.
- Misura (19 monasteri di 570549, 259699, 825636, 327914; main → ramo): fine della strada → varco 38–155 m → 0; soglia
  sopra il terreno a 3 m 0,7–3,3 → 0–0,5 m (la rampa); salto per metro lungo i primi 30 m 0,6–3,2 → 0,1–0,6 m; verifica
  dei luoghi ok. `VERSIONE_GENERATORE` `+monasteri-porta-1`.

## Strade sul ripido: biforcazioni, strade affiancate, monconi (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente sulla #375: «due strade troppo ravvicinate, gobbe in strada impraticabili» (570549, 61515,62398) e
«quella strada finisce nel nulla», con un tornante sul tratto morto (42510,64449). Tre cause, tutte in `fondiConvergenti`
e nelle quote di strade vicine:
- Innesto dopo la fusione: si prendeva il punto del tronco più vicino al taglio, anche alle spalle o molto più in alto; il
  raccordo cercato correva accanto al tronco e tornava indietro con un'inversione a U di pochi metri. Ora l'innesto sta
  davanti al taglio (cono ±70°), a dislivello raggiungibile (≤ 0,9 × pmax × distanza), e il raccordo non deve fare giri
  (≤ 1,4 × distanza + 20 m) né svolte oltre 110°; si provano fino a 4 punti, se nessuno va le strade restano separate
  (`FUSIONE`).
- Monconi: a un incrocio puro, se tutti gli altri rami si innestavano sul tronco prima del capo, il tronco proseguiva da
  solo fino all'incrocio ormai vuoto. Ora si accorcia fino al primo innesto; un capo che fa da tronco a un altro non si
  taglia più.
- Strade affiancate (`quoteAffiancate`, `AFFIANCATE`): la strada minore resta nella fascia che la scarpata permette
  rispetto alla maggiore (stessa quota finché carreggiate e banchine si toccano); lo scarto cambia al più 0,8 × pmax per
  metro lungo la strada; ponti e guadi fermi.
- Misura (main → ramo). Punto 1: gobba massima sulla carreggiata 2,4 → 0,15 m, inclinazione trasversale massima 34 → 2 %.
  Su tutte le strade (570549, 42424): bordi oltre 25 cm dal piano 2,0 → 1,8 % e 0,53 → 0,32 %, inclinazione oltre 8 %
  1,6 → 1,4 % e 0,36 → 0,22 %. Strada oltre 1,5 × pmax 0,23 → 0,27 % e 0,05 → 0,09 % della lunghezza (il prezzo delle
  quote comuni). Capi di strada nel nulla su 5 semi: 67 → 21 (i restanti sono agli approdi). Porte raggiunte invariate.
  Tempo invariato entro il rumore (+0,2 s). `VERSIONE_GENERATORE` `+strade-affiancate-1`.

## Strade sul ripido: tornanti lunghi e larghi (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: tornante con «dislivello interno eccessivo che piega l'interno strada»; poi la richiesta: gambe
lunghe lungo il pendio e meno tornanti. Causa: la ricerca su celle di 20 m faceva l'apice con raggio 2–4 m (le gambe a
±10 m dall'apice distavano 3 m) e, con un'inversione che costava solo 60 m, salite a «scala» con tornanti ogni 20–30 m.
- `STRADE.scena.svolta` 60 → 600 m equivalenti: gambe lunghe, pochi tornanti.
- `allargaTornanti` (`STRADE.scena.tornante`): dove c'è posto (niente altro pezzo della strada vicino, almeno ~60 m di
  strada fino al tornante vicino) l'apice diventa un arco di raggio 12/10/6/3 m (maestra, carrareccia, mulattiera,
  sentiero), le gambe si allargano fino a lì. L'arco è piano e anche l'interno della curva è un piazzale piano (`piazzali`
  nel tracciato, nella sezione del terreno come un disco); le gambe ripartono al più a pmax. Se l'arco non può restare
  piano (tornanti vicini con troppo dislivello) o è vicino all'acqua, curva larga senza piazzale. Se un piazzale tocca
  un'altra strada, il tratto si ricerca senza allargare quel tornante (`tornantiSuAltre`).
- Misura (main → ramo, 570549 / 825636): tornanti stretti 600 → 25 e 40 → 0; tornanti a meno di 70 m l'uno dall'altro
  126 → 6 e 18 → 0; bordi della carreggiata oltre 25 cm dal piano 1,9 → 0,41 % e 0,65 → 0,16 %; carreggiata inclinata di
  traverso oltre 8 % 1,5 → 0,29 % e 0,42 → 0,10 %; strada oltre 1,5 × pmax 0,27 → 0,16 % e 0,14 → 0,12 %; km di strade
  −2 %. Sui piazzali: interno piano (scarto 0), inclinazione trasversale sull'arco 0 in mediana. Tempo invariato.
  `VERSIONE_GENERATORE` `+tornanti-1`.

## Strade sul ripido: fianchi levigati e salite più ripide (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: lungo le strade sul pendio il terreno a fianco era «segmentato», a denti di sega con tagli lineari,
e sulla strada a monte comparivano buche verso valle. Causa: gli spigoli netti fra ripiano, scarpata e pendio (e la
chiusura del taglio in 10 m dove la scarpata non raggiungeva il pendio) non stanno sulla maglia da 7,8 m del terreno
disegnato; dove la maglia sporgeva oltre la quota della strada il nastro veniva alzato (gobbe).
- `SEZIONE.morbido` / `morbidezza`: la scarpata parte con una rampa quadratica nei primi 8 m e si raccorda al pendio con
  un minimo/massimo morbido (3 m di quota); sul ripiano la quota resta esatta. `STRADE.scena.ritorno` 10 → 25 m.
- pmax di tutte le classi +25 % (richiesta dell'utente: tratti dritti più ripidi, meno tornanti).
- Misura sui tratti in pendio (main → ramo; 570549 / 825636): nastro alzato sopra la maglia 35 → 5,5 % e 32 → 3 %;
  nastro sospeso 8 → 1,1 % e 6,5 → 0,3 %; scarto maglia/terreno vero accanto alla strada (denti) mediana 1,0 → 0,6 e
  0,9 → 0,5 m, 90° percentile 1,6 → 1,0 e 1,4 → 0,8 m; tornanti 24 → 12 (570549). Prezzo: fascia toccata più larga
  (scarto massimo dal terreno naturale entro 24 m, mediana 4,1 → 5,7 e 3,5 → 4,8 m, ma a fianchi dolci). Niente costo
  per la scheda video. `VERSIONE_GENERATORE` `+fianchi-1`. Restringere la banchina, provato, peggiora (nastro alzato
  84 %): la maglia da 7,8 m vuole il ripiano largo.

## Approdi alla foce: punto di riva sull'asciutto (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: ponte alla foce di un fiume con l'impalcato a filo dell'acqua, e la strada che oltre non prosegue.
Causa: il punto di riva dell'approdo (`suRiva`) si cercava fra i nodi asciutti della griglia e poi, per bisezione, fino al
bordo dell'acqua ferma; alla foce poteva cadere nell'acqua del fiume, e in generale stava a filo dell'acqua. Il 3D
(`pontileScena`) spostava poi il pontile sull'asciutto (fino a 43 m), ma la strada arrivava ancora al punto di prima:
con l'ultimo tratto in acqua diventava un ponte nel vuoto. Ora il punto arretra verso terra finché è almeno
`RIVA_APPRODO.asciutto` m sopra il mare, il lago o il fiume (lo stesso criterio di `pontileScena`), fino a `arretra` m.
- Misura (10 semi, main → ramo): approdi con il punto di riva non asciutto 33 → 0; pontile spostato dal 3D, massimo per
  seme, fino a 43 m → 0; strade che finiscono al capo di un ponte 1 → 0. Ponti con l'impalcato sotto il pelo: 0 prima e
  dopo. `VERSIONE_GENERATORE` `+approdi-foce-1`.

## Carta: strade fini a ogni zoom (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: a zoom basso una strada attraversava dritta un lago fino al villaggio sull'isola (570549,
65500,6189), e ingrandendo spariva. A zoom basso la Carta disegnava i rami della rete su celle da 1 km; il tracciato fine
(che gira attorno ai laghi o è tolto dove passerebbe sull'acqua, #367) solo ingrandendo. Ora `costruisciStrade`
(js/3d/cartaVista.js) usa il tracciato fine a ogni zoom, sfoltito a un punto ogni `STRADE_ZOOM.sfoltisci` m (50); i
rami solo se la Carta non ha i tracciati fini.
- Misura (10 semi): km di strada disegnata sopra un lago a zoom basso 10–16 → 0–0,04 per seme; i metri rimasti sono del
  tracciato fine stesso (strade su argine lungo la riva, sopra il pelo; un tratto di 20 m sotto un laghetto a 570549
  61912,47414, da guardare a parte). Le Carte non cambiano.

## Sentieri e mulattiere: diagonali a mezza costa, niente salite dritte (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente dopo la #397: un sentiero saliva dritto per la massima pendenza per centinaia di metri («a cavallo
in discesa è insostenibile»). Come la vuole: lungo il fondovalle sul lato, poi una diagonale lunga a mezza costa, uno o
due tornanti larghi in alto. Cause: `svolta` a 600 m per tutte le classi (#392) con pmax di mulattiere e sentieri alto
(0,25 / 0,45, poi +25 %): salire ripido costava meno che girare.
- pmax di mulattiera e sentiero 0,18; `comodo` per classe (0,08 maestra, 0,11 le altre): oltre, il costo per metro
  cresce col quadrato (`STRADE.scena.ripido` 8); `svolta` 600 / 600 / 400 / 400; banchina di mulattiera e sentiero 1 e
  0,5 m (prima 2,5 e 1,2: tagli più bassi nei traversi).
- Misura (4 semi, main → ramo): mulattiere e sentieri, rapporto lunghezza/dislivello delle salite oltre 150 m (mediana)
  6,8–9,5 → 11,4–13,6; pendenza p95 su 20 m 0,23–0,35 → 0,13–0,22; tornanti 0–0,1 → 0–0,8 per km. Maestre e carrarecce:
  rapporto 14–19 → 15–20, km +1–7 %.
- Non risolto: il dente di sega del pendio subito sopra e sotto il ripiano sui versanti oltre 30° (scarto maglia/terreno
  accanto alla strada, p90) peggiora, 0,9–3,7 → 1,2–4,7 m: ora le strette tagliano di traverso pendii ripidi. Fianchi più
  larghi o più morbidi peggiorano ancora (misurato, 570549: 2,8 m senza levigatura, 3,2 con 8 m, 3,3 con 20 m): sui
  pendii oltre 30° l'errore è l'altezza del taglio, che la maglia da 7,8 m non segue. Rimedio vero: terreno più fitto
  lungo le strade (passo 3 del piano). `VERSIONE_GENERATORE` `+sentieri-1`.

## Strade di pianura: niente rettilinei di chilometri (02/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (Carta in pianura boscosa): strade dritte per 5–15 km, «monotono da giocare in scena; a
quell'epoca avrebbero cambiato leggermente percorso». Cause: con `svolta` lineare a 600 m per inversione (#392) anche
una curva di 30° costava ~80 m e in piano vinceva sempre la linea dritta; e in piano il costo era uniforme.
- Svolta: `svolta·s²` con s = frazione d'angolo (piena per un'inversione, quasi nulla per una curva dolce).
- `STRADE.scena.serpeggia`: il costo del passo × (1 + ampiezza·rumore), rumore a bassa frequenza (~600 m, 2 ottave),
  mai sotto `minimo` (0,35): la strada devia dolcemente ogni qualche centinaio di metri.
- Misura (4 semi, main → ramo): tratto più lungo entro 10 m da una retta 6,0–7,1 km → 2,1–2,8 km; km di strada in
  rettilinei oltre 1,5 km 474–621 → 12–31 per seme; km totali +3–4 %; rocche e villaggi invariati; tornanti e salite
  delle strette come nella #405. Non risolto: strade parallele entro 600 m per oltre 1 km, 229–330 → 293–373 km per seme
  (due strade lungo lo stesso fondovalle a 150–350 m): serve unire i tratti paralleli in un tronco, passo a sé.
  `VERSIONE_GENERATORE` `+serpeggia-1`.

## Tornanti in pendenza e strade staccate dal pendio (02/12/2026) — fatto, misurato, da provare

Segnalato dall'utente dopo la #412 («siamo tornati da capo con i tornanti»): scale di tornanti fitti e terrazze
squadrate fra le gambe (570549, 42660,65320 e 45391,67150).
- Svolta e serpeggiare della #412 solo in piano: sotto `serpeggia.piano` (5–8 % di pendenza del passo) svolta
  quadratica e rumore; in pendenza svolta lineare come nella #405 (col quadrato un'inversione spezzata in più curve
  costava meno).
- La banda dei piazzali dei tornanti (#392) non sposta più la quota oltre `taglio` (3 m) dal profilo: con due tornanti
  vicini a quote molto diverse portava la strada 30–90 m sopra il pendio, e il terreno che la seguiva faceva pareti e
  terrapieni fra le gambe. Lì l'arco resta in pendenza, senza disco piano.
- Misura (570549, main → ramo): punti di sentiero oltre 30 m dal terreno naturale 333 → 0, oltre 5 m 7,1 → 2,4 %; altre
  classi già 0. Tornanti per km (inversione entro 120 m) mulattiere 1,33 → 1,17 (1,20 prima della #412). Sugli altri
  tre semi i tornanti per km restano quelli di prima della #412.
- Non risolto: la scala di 42660,65320 c'era già prima della #412 (una mulattiera, 59 inversioni in 10 km, apici a
  30–100 m). Serve una lunghezza minima delle gambe: passo a sé. `VERSIONE_GENERATORE` `+svolta-ripido-1`.

## Tornanti: gambe lunghe sui pendii ripidi (02/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (570549, 42660,65320): scala di tornanti fitti, apici a 30–100 m, già prima della #412.
- `STRADE.scena.svoltaPendenza` (4): in pendenza (oltre `serpeggia.piano`) la svolta costa 4 volte; in piano invariata.
  Il caso: mediana fra apici consecutivi 97 → 247 m, inversioni 3,8 → 2,7 per km, p95 invariata.
- Misura (4 semi, main → ramo), mulattiere e sentieri: inversioni (entro 120 m) per km −10–17 %; mediana fra apici
  82–253 → 167–352 m sui semi di montagna (570549, 42424, 327914); pendenza p95 uguale o più bassa (327914 mulattiere
  0,235 → 0,181: girare costa ma salire ripido costa ancora di più); km +1–3 %; punti oltre 5 m dal terreno invariati.
  Maestre e carrarecce quasi invariate. `VERSIONE_GENERATORE` `+gambe-lunghe-1`.

## Sentieri non percorribili: tratti troppo ripidi ritracciati (02/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (570549, 45460,67480): sentiero con tornanti fitti ma gambe e apici troppo ripidi, il cavaliere non
sale. Il tratto (579) sale 1100 m in 2,8 km in linea d'aria: nel corridoio di 450 m non c'era posto per gambe lunghe e
il tracciato saliva quasi per la massima pendenza a zig-zag di 15–20 m. Prima della #419 la quota galleggiava sopra il
pendio (le terrazze) e la pendenza vera non si vedeva.
- `STRADE.scena.troppoRipido`: un tratto con più di `metri` (40) m di pendenza su 10 m oltre `fattore`·pmax (1,25) si
  ricerca di nuovo in un corridoio `largo` (2) volte più largo; vince il meno ripido (tracciaTrattoAPezzi, metriRipidi).
- Misura (4 semi, main → ramo), metri con pendenza su 10 m oltre 25 %: sentieri 1658/290/141/44 → 235/109/42/0, mulattiere
  1469/406/1557/140 → 333/183/214/27; corse oltre pmax più lunghe di 30 m −30–60 %. Apici dei tornanti (massimo su 3 m
  entro 20 m dal mezzo), sentieri 570549: p95 66 → 27 %, oltre 1,5·pmax 45 → 4; mulattiere 327914 p95 57 → 26 %.
  km +1–9 % per sentieri e mulattiere; tempo delle strade +3–8 %.
- Non risolto: pochi apici ancora ripidi (570549 sentiero 77150,51396 71 %; 327914 mulattiera 43100,70659 52 %).
  `VERSIONE_GENERATORE` `+ritraccia-ripidi-1`.

## Raccordi corti fra strade vicine (02/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (approvata col cardine): due strade vicine in linea d'aria che sulla rete si raggiungono solo con
un giro lungo. Il tronco comune per le parallele è stato provato e lasciato (ramo strade-tronco, non unito): le
«parallele» più lunghe erano gambe lunghe di tornanti delle carrarecce, che l'utente vuole tenere.
- `STRADE.carta.raccordiCorti` (collegaRaccordiCorti, dopo le strade fra villaggi): fra due celle della rete a
  `min`–`max` km (1–2) in linea d'aria che sulla rete distano più di `rapporto`× (4) e almeno `minimo` km (4), una
  mulattiera (sentiero oltre `quotaSentiero`) se non supera `pratico`× (1,8) la linea d'aria; uno per zona (`zona` 3 km),
  prima dove si risparmia di più. In `carta.strade.info.raccordiCorti` numero, km e i primi punti.
- Misura (4 semi, main → ramo): raccordi 17/12/17/13 per seme (17–27 km sulla Carta); zone con coppie vicine ma lontane
  sulla rete 33/27/22/20 → 25/19/17/16 (le restanti: raccordo troppo lungo, fiume o crinale in mezzo); km di mulattiere
  +22–45 per seme, maestre e carrarecce invariate; tornanti e pendenza p95 per classe invariati; metri di mulattiera
  oltre 25 % su 10 m un po' in più (327914 304 → 396, 825636 31 → 90: i raccordi salgono versanti); tempo delle strade
  +1–4 %. `VERSIONE_GENERATORE` `+raccordi-corti-1`.

## Doppione sotto la rocca: innesto a T dopo un'ansa (02/12/2026) — fatto, misurato, da provare

Segnalato dall'utente («ridondante e confusionario», 570549, 63790,26300): maestra e carrareccia affiancate a 10–35 m
per ~460 m sotto la rocca. La maestra si innestava sul fianco della carrareccia, faceva un'ansa di ~200 m e poi le
correva accanto fino al suo tornante: l'ansa superava il buco ammesso dalla fusione (`FUSIONE.buco` 150 m) e le due
strade restavano separate.
- `FUSIONE.bucoInnesto` (300 m): negli innesti a T (un capo sul fianco di un'altra strada) il tratto affiancato si cerca
  anche oltre un'ansa fino a 300 m; per le mete comuni resta `buco`. Lì la maestra ora parte dal tornante della
  carrareccia (63803,26082).
- Misura (4 semi, main → ramo): parallele entro 400 m per oltre 1 km 124,2/85,7/87,9/73,7 → 124,2/85,8/88,9/71,4 km;
  fusioni quasi invariate; con `buco` 300 per tutte invece le parallele crescevano su due semi (+5–7 %). Pendenze dei
  sentieri e delle mulattiere invariate. `VERSIONE_GENERATORE` `+innesto-ansa-1`.

## Tornanti su spalle e dossi, non a metà parete (02/12/2026) — fatto, misurato, da provare

Richiesta di STRADE-TERRENO (approvata dal cardine): fra le gambe dei tornanti restavano pareti di taglio e riporto oltre
45° (anche 78–83°), soprattutto dove il tornante cade a metà di un versante ripido.
- `STRADE.scena.svoltaParete` (da 0,58 a 0,84, fattore 3): nella ricerca la svolta costa fino a 4 volte dove il versante
  (pendenza della quota «vera», media su ~40 m, nella cella della svolta) passa da 30° a 40°; solo per le svolte vere
  (oltre ~60°). I tornanti scelgono spalle, dossi e tratti meno ripidi.
- Misura (4 semi, main → ramo), metrica di STRADE-TERRENO (punti fra le gambe entro 45 m dall'apice, terreno finale):
  oltre 45° 4,1/2,9/7,7/0,3 → 2,8/2,0/2,0/0,3 %, p95 44/43/47/34 → 42/41/42/34°. Metri di sentiero oltre 25 % su 10 m
  204/98/46/33 → 158/60/45/33; mulattiere 508/207/396/90 → 440/200/287/90. Tornanti per km quasi invariati. Corse di
  mulattiera oltre pmax più lunghe di 30 m un po' in più su due semi (10 → 15, 23 → 34). Tempo delle strade in Node +7–15 %
  (più tratti ritracciati in un corridoio largo). Provato anche fattore 6: più ripido sulle mulattiere di 327914 (scartato).
  `VERSIONE_GENERATORE` `+svolta-parete-1`.

## Campi del contado (17/12/2026) — fatto, misurato, da provare

Seguito dei dettagli della campagna (cardine): attorno a villaggi e casali del contado non c'erano campi, quindi
nemmeno muretti, siepi e pagliai. `CAMPAGNA.raggi` (vegetazione.js) ha ora `villaggio` [250, 400], `frazione` [180, 300]
e `casale` [120, 180] m (pieni fino al primo, nulli oltre il secondo, stesso bordo irregolare); i centri (luoghi e siti)
stanno in una griglia di 1 km (`centriCampagna`, in cache per Carta) e `coltivatoIn` guarda una cella sola.
L'orientamento dei campi del blocco segue il centro più vicino (i siti: il loro `verso`). Muretti, siepi, orti e i
pagliai di `campagna3d.js` seguono da soli. Le case di campagna (`caseCampagna`) restano legate ai soli luoghi. Niente
Carta e niente `VERSIONE_GENERATORE`. Pozzo al casale: lo fa CASE nel suo kit.
Niente campi sopra posti naturali e rovine (`CAMPAGNA.buchi`: nulla entro 22 m, risale in 25 m; richiesta di
VEGETAZIONE): sul seme 570549 ne cadevano in un campo 47 su 3.314 in main, 97 col contado, 0 coi buchi.
Misure (Node, griglia di 50 m su tutto il mondo, semi 570549/1/2), main → ramo: campi (campagna > 0,45) 92/104/78 →
214/217/201 km²; villaggi e casali con i campi a 60 m dal centro 20/21/25 → tutti (985/912/1008); `campagnaMondo` per
punto 1,0–1,4 µs → 0,03 µs.
Percorso di prova (`&prova&lento`, headless), main → ramo: partenza 188 → 189 chiamate, 625 mila triangoli; bosco
98 → 99 chiamate, 805 → 812 mila; CPU per fotogramma invariata (i campi li dipinge lo shader, finiscono nella cottura).
*Buchi più stretti attorno ai naturali (20/12/2026)*, richiesta dell'utente via cardine: il prato senza campi attorno
ai posti naturali li tradiva. `CAMPAGNA.buchi` è ora per tipo di sito [buco, sfuma]: `naturale` 8 + 10 m (i campi
ripartono a ~13 m, fuori dalla sagoma: chioma della quercia ~11 m, spiazzo della radura 10 m), rovine e abbandonati
restano 22 + 25. Misura (Node, semi 570549/42424, ~620 naturali in campagna per seme): punti con campagna ≥ 0,45 entro
30 m dal centro 0 % → 46 %; dentro la sagoma 0 su ~100 mila punti, prima e dopo. Pagliai e covoni restano fuori
dall'ingombro dei siti (`raggioSito` + 6 m). Niente Carta e niente `VERSIONE_GENERATORE`.

## Strade d'alta quota (19/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente (Dolomiti, seme 570549): strade a 2.500–3.000 m fra pareti e nevai che non portano a nulla, con
fonti a bordo strada. Diagnosi: la rete tracciava un sentiero a ogni cima panoramica (`cime`), lungo le creste; le fonti
di `luoghiLungoStrade` non guardavano l'acqua. Scelta dell'utente: «strade solo dove portano almeno a un passo per
un'altra valle»; verso le cime «al massimo la mulattiera e poi il sentiero, ma sopra una certa altitudine […] meglio
lasciare libera l'esplorazione». In strade.js:
- vie verso le cime tracciate come prima ma tagliate al primo passo sopra `STRADE.carta.quotaCime` (2.300 m, utente:
  «2300/2400 ok»; sotto il valico più alto delle Dolomiti, 2.348 m, e al limite degli alberi 1.800–2.400); mulattiera fino a `quotaSentiero`, poi
  sentiero; in cima un nodo 'alpeggio' e una capanna (`luoghiLungoStrade`, `alpeggio: true`, pendenza fino a 0,5);
- forcelle dei massicci solo se si passano (un sentiero di qua e uno di là, attacchi a ≥ `forcellaAltrove` km) e sotto
  `forcellaQuota` (2.500 m);
- valichi raggiunti da un lato solo: si cerca la strada di là (dall'altro versante); il valico resta comunque una meta;
- `potaCiechiAlti`: archi ciechi sopra `quotaCieca` (2.000 m) senza meta (rocca, villaggio, approdo, valico, alpeggio) si
  tolgono.
In siti.js: fonte solo entro `SITI.lungo.fonte.acqua` (400 m) da un'acqua vera, sotto 2.000 m e sotto la neve della regione
(al suo posto il ripiego, cappella). `VERSIONE_GENERATORE` `+strade-quota-1`.
Misure (Node, seme 570549), main → ramo:
- Dolomiti: tratti sopra 2.300 m → 5 (9,1 km, tutti di valico); sopra 2.200 m 19 → 16, km 118,8 → 31,3 (prima 4
  sentieri alle cime e 22 km di cresta fino a 2.882 m); valichi collegati 31/31 → 31/31; fonti 1.468 → 498, lontane
  dall'acqua 1.333 → 0, sopra 2.200 m 48 → 0; 4 alpeggi (capanne a 2.135–2.254 m).
- Mondo generato: tratti sopra 2.200 m 9 → 0, km 52 → 0; valichi 5/5; fonti 449 → 101, lontane dall'acqua 420 → 0, sopra
  2.200 m 16 → 0; 1 alpeggio (2.030 m).
`verificaSiti` ok, `verifica_mondi` ok, `verifica_incarichi` ok, browser 0 errori.


## Strade doppie e incroci a raso (21/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente (Storia, a nord-est di Oakminster): «troppe strade», 3–4 strade quasi parallele a poche centinaia
di metri, ognuna coi suoi tornanti, che si intrecciano; due tornanti di strade diverse che si incrociano a X con un
gradino (due nastri sovrapposti a quote diverse). Diagnosi: sulla Carta le strade partivano in direzioni diverse o una
cella più in là, e il tracciato fine le portava nella stessa valle; fondiConvergenti le fondeva solo entro 60 m. Il
nastro di ogni strada è piano di traverso alla quota del suo asse: dove due strade in pendenza si incrociano, nella zona
comune ognuna sta alla sua quota (nel punto d'incrocio la stessa, a pochi metri fino a ~1–4 m di differenza).
In strade.js:
- `STRADE.carta.accosto` 1,5: un passo della Carta in una cella accanto a una strada, senza starci sopra, costa di più;
  la nuova strada prende quella esistente o se ne tiene lontana.
- `FUSIONE_LARGA`: secondo giro di fondiConvergenti fino a 300 m, per almeno 700 m affiancati; la minore raggiunge il
  tronco dove gli è più vicina (`stretto`: fra l'85 % e la fine del tratto affiancato), raccordo cercato lungo al più 2,5×
  la distanza + 60 m, senza inversioni.
- `incrociPiani` (`INCROCI`): dove due tratti si incrociano lontano dai capi, la minore prende la quota della maggiore
  nella zona comune (+4 m), poi torna al suo profilo restando sotto pmax; due incroci della stessa coppia a meno di 60 m
  (un tornante sopra un'altra strada) sono un tratto solo. Oltre 8 m da spostare l'incrocio resta com'è. Gira anche sui
  mondi salvati prima (stradeScena, se `strade.info.incrociPiani` manca): lì vale senza cambiare la Carta.
Misure (Node, 30 semi, main → ramo): km di strade 78.499 → 76.927; coppie di tratti paralleli entro 300 m per almeno
500 m 4.092 → 3.112 (km 3.285 → 2.315; per almeno 1 km 808 → 407); incroci lontano dai capi 3.565 → 2.360 (a X 1.150 →
852); dislivello fra i due nastri nella zona comune oltre 0,3 m 449 → 172, oltre 1 m 96 → 40 (a X 29 → 10); peggiore a X
3,73 → 2,71 m, peggiore in assoluto 4,45 m invariato (seme 13, due strade sovrapposte quasi in linea, c'era già).
Mondi salvati (8 semi generati con main, riletti col ramo): oltre 1 m 17 → 7, a X 6 → 0, peggiore a X 3,73 → 0,91 m.
Generazione delle strade 66 → 70 s per seme (Node). Restano doppioni dove il raccordo non si trova (seme 570549,
44019,70311: due strade a 178 m per 2,7 km, una più alta dell'altra sul pendio). verifica_vie: 13 viaggi senza via per
le strade su 51 (main 11 su 50), nessun errore. `VERSIONE_GENERATORE` +strade-doppie-1 (vale per i mondi nuovi; il
pareggio degli incroci anche per i salvati).

## Sentieri percorribili e doppie tolte (22/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente (seme 570549, 44019,70311, dopo #751): «ci sono punti in cui ancora i sentieri si sviluppano così e
non riesco a proseguire» (nastro che sale, si spezza, gradini e pezzi isolati sul pendio); decisione: «toglila del tutto la
strada parallela». Diagnosi: la quota del sentiero coincideva col terreno vero, ma il terreno **disegnato** (maglia da 7,8
m, celle fini solo col pendio di traverso oltre 30°) se ne scostava fino a 2,6 m fra le gambe ravvicinate dei tornanti; il
nastro resta a ±0,15 m dal terreno disegnato e il cavallo cammina su quello (lungo il sentiero fino a 43°, oltre i 28° del
cavallo in sella). In scena.js (vale anche per i mondi salvati):
- `celleFini`: celle fini anche dove la maglia grossa sulla mezzeria si scosta dalla strada più di `MAGLIA_FINE.strada`
  (0,2 m); poi, dove gli angoli veri cambiano le celle grosse accanto, si rifiniscono anche quelle (`giri` 3).
- Ripiano anche sulla maglia fine: i vertici fini entro carreggiata + banchina + ¾ di cella fine dall'asse prendono la quota
  della strada (come spianaSottoStrade sulla grossa), se non si spostano più di 5 m.
In strade.js:
- `pendenzeStrade` (`PENDENZE.massima` 24°): picchi isolati del tracciato fine (pochi per mondo) ammorbiditi; gira anche sui
  mondi salvati (stradeScena, se `strade.info.pendenze` manca).
- `togliDoppie` (`DOPPIE`): dopo la fusione larga, le coppie affiancate entro 300 m per almeno 700 m senza raccordo: si
  toglie il ramo intero della secondaria se i suoi capi restano collegati per un giro di al più 1,6× (strade da carro, solo
  su strade da carro) o 3× (mulattiere e sentieri) + 1 km e nessun'altra strada vi si innesta a metà. Il ramo resta in
  lista con `tolto` (cartelli e Carta lo saltano), i suoi passi escono dagli archi (viaggio). Solo mondi nuovi.
Misure (Node, 30 semi, i 12 blocchi più ripidi di sentieri e mulattiere per seme, ~1.400 km; terreno disegnato con
`acqua.altezza` come terrain.getHeight), main → ramo: tratti di 2 m oltre 28° sentieri 181 → 4, mulattiere 526 → 13;
punti col nastro staccato dalla quota della strada oltre 0,3 m sentieri 4.945 → 141, mulattiere 7.325 → 254, altre 1.016 →
143; celle fini 35.206 → 62.566 (+78 %, nei blocchi più ripidi), generaScena 276 → 247 ms per blocco (rumore). Quelli
rimasti: curve strette a uncino dove già il terreno vero salta di 2–3 m in 3 m (celle fini da 2 m: −20 %, triangoli
×1,8, non vale). Rami tolti: 40 su 30 semi (156,5 km); seme 570549: 5 (29,2 km), fra cui il sentiero del punto 4.
Mondo salvato (780205 generato con main, Scena del ramo): oltre 28° 1 → 0, staccati 94 → 11. verifica_vie: 15 viaggi
senza via per le strade su 49 (main 13 su 51), nessun errore; verifica_mondi ok.
`VERSIONE_GENERATORE` +doppie-tolte-1.
## Poderi (18/12/2026) — fatto, misurato, da provare

Via libera dell'utente (via cardine): case sparse vere, salvate con il mondo, 2–4 per km², solo per i mondi nuovi.
`aggiungiPoderi` (siti.js, dopo `aggiungiNaturali`; `PODERI`): per cella di 1 km la media del bioma (pianura 4, collina 3,
foresta 0,5, montagna 0,3 sotto 1.400 m (prima 1,5 e 1: troppo cari nel bosco, scelta dell'utente); il resto nessuno), fino a 4 prove per podere; fuori da strade (20 m oltre la
carreggiata), acqua, piani dei luoghi (150 m), ingombro dei siti (+80 m), case di campagna (120 m) e altri poderi (220 m);
pendenza ≤ 0,15. Facciata verso la strada più vicina entro 300 m. Non sono siti: `carta.poderi`, Float32Array
[x, z, verso, quota] (i ~60 punti del gioco che scorrono `carta.siti` non li vedono; niente nome, porta, incarichi né
segno sulla Carta). In Scena (campagna3d.js, `createPoderiAPezzi`, scelta dell'utente): oltre 250 m dal cavaliere una casa
semplice in istanze per tutti i poderi del blocco (corpo, tetto e tettoia del fienile, comignolo, pagliaio: ≤ 4
chiamate), con la sagoma del casale vero (`sagomaCasale` di villaggio3d.js, CASE #697: stesso seme del sito); entro 250 m
(isteresi 20) il casale completo di `createSosteAPezzi`, uno per podere, costruito col blocco e nascosto finché serve
(`aggiornaVicino` a ogni fotogramma, main.js). Le porte si tolgono (il pozzo resta). Campi del casale attorno
(`centriCampagna`), alberi fuori (`pianoDelSito` 0,9), dettagli di campagna3d.js lontani. Rimessi i `CAMPAGNA.buchi`
attorno a posti naturali e rovine (il commit era rimasto fuori dalla #676).
`VERSIONE_GENERATORE` `+poderi-1`.
Prima versione (densità 1,5 nel bosco, tutti i poderi nel kit delle soste): bosco 102 → 119 chiamate, CPU media 6,2 →
8,4 ms, 1 % peggiori 10,7 → 71,3: oltre 1 ms, fermata. Seconda versione (seme 570549, dopo #701): 10.931 poderi (pianura
3,5–3,8/km², collina 2,4, foresta 0,35), `carta.poderi` 175 kB, generazione +1,2–2 s in Node. Percorso di prova main →
ramo: bosco 106 → 106 chiamate, CPU media in pari (1 % 110 → 16 ms, scatto del main); borgo 207 → 205, in pari; fra i
poderi (`centro=58000,87000`) 102 → 116 chiamate (i casali completi vicini), CPU media 6,0 → 8,6 ms, 1 % 10,8 → 79,2
(uno scatto). Lo scatto, dalla ripartizione F3 «CPU per parte», era «vegetazione: aggiorna» 70,7 ms (la comparsa del
casale: «cavaliere e tempo» 1,1 ms); è lo stesso scatto intermittente della vegetazione vicina che c'è in main (borgo
main 51,6 ms). Comunque i casali vicini si preparano col blocco (visibili nel primo fotogramma in scena, poi nascosti).
Rimisura fra i poderi, due giri: 1 % peggiore 15,3 ms e 60,6 ms (questo di nuovo «vegetazione: aggiorna» 54,3 ms;
«cavaliere e tempo» 0,5 ms); bosco 1 % 11,7 ms, 106 chiamate. Lo scatto della vegetazione passa a VEGETAZIONE (cardine).

## Dettagli della campagna (17/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (via cardine, punto b dell'analisi delle densità): fra un luogo e l'altro il mondo è spoglio.
`js/3d/campagna3d.js` (file approvato il 17/12), `createDettagliAPezzi` chiamato da `costruisciVillaggi` dopo le soste;
stessa interfaccia dei villaggi (`tipo: 'dettagli'`, collisioni a scatole con `cima` dove si scavalca). Niente nella
Carta e niente `VERSIONE_GENERATORE`: tutto da hash su celle fisse del mondo (`carta.seme`), ogni oggetto nel blocco del
suo centro. Parametri in `DETTAGLI`:
- **pagliai** (col palo) e **covoni**: celle di 45 m, p 0,1, dove `campagnaMondo` > 0,55 e pendenza < 0,12;
- **croci** (70 %) ed **edicole** (30 %): ai bivi di tre o più tratti dove non si incontrano due strade da carro (quelli
  hanno già cartelli e maestà, `cartelli3d.js`), nel settore più largo fra le strade; e lungo le strade, una candidata
  per cella di 400 m (p 0,3), sul ciglio, rivolte alla strada; mai su ponti e guadi;
- **carbonaie** con la catasta: celle di 260 m, p 0,35, in FORESTA, 20–260 m da una strada;
- **fornaci** di mattoni: celle di 650 m, p 0,4, pianura e collina, 35–220 m dall'acqua, a meno di 450 m da una strada;
- **recinti** di pascolo (pali e traverse che seguono il terreno, un varco): celle di 300 m, p 0,04, 0,55 entro 450 m da
  capanne e ovili; fuori dai campi.
Tutti lontani da strade (4 m oltre la banchina), acqua, siti, piani dei luoghi (12 m) e case di campagna (22 m).
Disegno: un modello per tipo (tornio e calotte, colori per vertice, un solo `MeshLambertMaterial`), una `InstancedMesh`
per tipo: al più 9 chiamate per blocco, misurate 0–5 (≤ ~11 mila triangoli). Alberi, arbusti, sassi e tronchi si tolgono
solo nel cerchio di ogni oggetto (`liberaVegetazione`, dopo `posizionaVegetazioneAPezzi`): i piani dei luoghi avrebbero
spento anche la tinta dei campi per 20 m. Limite noto: un oggetto a cavallo del bordo libera gli alberi solo nel suo
blocco. Ponticelli sui torrenti rinviati (da accordare con ACQUE, che ha le pietre dei guadi).
Misure (Node, 570549): 1–10 ms per blocco (il primo ~0,6 s: case di campagna e tracciati, poi in cache).
Percorso di prova (`&prova&lento`, browser headless, GPU non misurabile), main → ramo: borgo 196 → 204 chiamate,
634 → 613 mila triangoli; bosco 101 → 100 chiamate, 798 → 806 mila. CPU per fotogramma invariata.

## Luoghi naturali (17/12/2026) — fatto, misurato, da provare

Piano di MISSIONI approvato dall'utente: qualcosa da trovare fuori dalle strade. `aggiungiNaturali` (siti.js,
`SITI.naturali`; dopo `luoghiLungoStrade`, nel Worker e in `generatore.js`): `tipo: 'naturale'` con `variante` fra
`albero`, `masso`, `polla`, `cascata`, `sperone`, `radura`, `alveare`, `stagno`, `tana`, `pietraIncisa` (id del contratto
con MISSIONI, js/data/naturali.js), uno ogni 3 km² di terra, a 120–1500 m dalla strada fine più vicina, a ≥ 400 m l'uno
dall'altro, almeno uno entro 2 km da ogni villaggio (prima quelli; se nessun posto va, ripiego su albero, masso o pietra
incisa anche fuori bioma), poi gli altri da punti a caso in ordine dal caso. Variante dai pesi per bioma (contratto). La
cascata solo su un tratto ripido del torrente (vedi «Cascate sul pelo della Scena» sotto; il sito sulla riva della
pozza, dove si arriva a piedi); lo sperone solo in cima a un dosso più
alto di tutto a 75 e 150 m, in collina o montagna (candidati portati in salita; `vista` verso valle). Pendenza al centro
≤ 0,22 (polla e stagno 0,15, cascata 0,35); all'asciutto; lontano dall'ingombro degli altri siti. Campi in più: `bioma`,
`strada` (m), `villaggio` (id entro 2 km). Raggio 12 m (cascata 18). Forme 3D: VEGETAZIONE (js/3d/naturali3d.js); lo
stato (esplorato, raccolto) lo tiene MISSIONI per id. Carta e minimappa: segno a stella, solo da vicino.

Misure su 10 semi (570549 e 1–9): 3.189–3.397 per mondo (3,0 km² di terra ciascuno); strada più vicina 120–1500 m
(mediana 617–686); distanza minima fra due 400 m; villaggi senza un naturale entro 2 km 0–1 su 266–295; verificaSiti ok;
0,6–1,0 s di generazione. Varianti (seme 570549): albero ~690, alveare ~490, radura ~440, tana ~400, pietra incisa ~380,
masso ~270, stagno ~245, polla ~185, sperone ~133, cascata ~38 (solo i salti veri).

**Cascate sul pelo della Scena (17/12/2026, strada B scelta dell'utente).** Difetto misurato da VEGETAZIONE: le 38
cascate del seme 570549 non avevano acqua al ciglio (il salto si cercava nell'alveo di `scavaFiumi` sulla quota della
Carta, e i «salti» erano il pendio asciutto accanto al torrente). Il pelo dell'acqua delle Scene (`quotaFinale`,
`esito.livello`) è quasi sempre una rampa liscia: in 10 m cade meno di 0,5 m nell'89 % dei campioni, 2,5 m o più solo
nell'1,5 %. Ora il generatore campiona ogni corso ogni 5 m (`SITI.naturali.cascata`) e prende le finestre di 30 m con
acqua a ogni campione e caduta ≥ 15 % (a ≥ 150 m l'una dall'altra sullo stesso corso); dati nel sito: `ciglio` (centro
della finestra), `dir`, `tratto`, `peloMonte`, `peloValle`, `salto`, `pozza` (6 m a valle). Il gradino vero lo scava la
Scena (ACQUE, `scavaFiumi`/`fiumiScena`), la forma è di VEGETAZIONE. Distanza minima dalle strade per la cascata 40 m
(`stradaCascata`). Misure (semi 570549/1/2/3): 25/48/33/30 cascate, tutte con acqua al ciglio e nella pozza, sito
all'asciutto, centro a 9–13 m dal ciglio, salto 4,5–12,6 m (mediana ~4,9); `verificaSiti` ok; `aggiungiNaturali`
~1,3 s. `VERSIONE_GENERATORE` `+cascate-scena-1`.

## Guadi dritti (12/12/2026) — fatto, misurato, da provare

Segnalazione (via ACQUE): al guado la strada di là era spostata di metri rispetto a quella di qua e la fila di pietre
andava di sbieco. `guadiDritti` (strade.js, dopo `allargaTornanti`, prima del profilo): per ogni corsa di punti nell'acqua
bassa (non un ponte) i punti da `STRADE.scena.guadoDritto` m prima a dopo l'acqua (25, poi 15, poi 10 m se la retta taglia
acqua profonda; all'ultima comunque, e se l'acqua lì è troppo fonda il profilo ci mette un ponte) si rimettono su una retta,
nello stesso numero (indici dei piazzali validi). Niente dove un tornante tocca il tratto.

Misura su 30 semi (570549 e 1–29), tracciato fine completo: scarto del capo di là dalla retta della strada di qua (ultimi
10 m prima dell'acqua, e dai due punti prima della rampa prolungati fino all'altro capo): oltre 2 m 3.082 → 131 guadi su
~7.100–7.400 (42 % → 2 %), massimo 55,4 → 33,7 m. I rimasti sono tornanti che passano lo stesso ruscello dentro la curva
(due attraversamenti in pochi metri: le strade ai capi non possono stare in retta) e strade fuse dopo (fondiConvergenti).

## Contado e luoghi lungo le strade (07/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: il mondo è troppo spoglio, dalla rocca al primo villaggio tre ore di cammino e in mezzo nulla.

**Contado** (`siti.js`, `aggiungiContado`, `SITI.contado`; prima di tutti gli altri siti): attorno a ogni rocca, città e
monastero un villaggio a 1,6–2,5 km in linea d'aria (fino a 4 se non c'è posto), scelto con le regole dei villaggi (acqua
compresa) e con una quota vicina a quella del luogo (`salto`: una rocca in cima al monte col villaggio 800 m più in basso
dava 6 km di tornanti); 1–3 casali (`casale`) a 0,8–3 km; un mulino entro 3 km se c'è un corso d'acqua (conta nel numero
dei mulini del mondo; i villaggi del contado contano nei 250–300). Il sito ha `contado` = id del luogo. Nella rete
(`strade.js`, `collegaContado`, `STRADE.carta.contado`): se il giro sulla rete fra villaggio e porta supera 1,15× la linea
d'aria (e 2 km), una strada diretta tracciata senza lo sconto del riuso (deve accorciare, non ripercorrere il giro).

**Lungo le strade** (`siti.js`, `luoghiLungoStrade`, `SITI.lungo`; dopo `precalcolaStrade`, nel Worker e in
`generatore.js`): grafo dei punti delle strade fini ogni 50 m (estremi coincidenti uniti, innesti a T legati entro 60 m),
km di strada dal luogo più vicino (rocche e siti entro 150 m dalla strada). Prima le osterie (`osteria`) ai crocevia delle
strade da carro lontani almeno 1,5 km da ogni luogo, a 7 km l'una dall'altra; poi, finché un punto di strada sta a più di
0,8 km da un luogo, al punto più lontano un luogo minore: casale, fienile, cappella o fonte (in quota e sui sentieri
capanna, fonte o cappella; se il tipo non trova posto, cappella e poi fonte). Il sito sta accanto alla strada fine: centro a
raggio + metà carreggiata + banchina + 4 m (o 12 m in più), all'asciutto anche sulla Carta, lontano dalle altre carreggiate
(tornanti), pendenza ≤ 0,2 (cappella e capanna 0,3, fonte 0,5), scorrendo lungo la strada fino a 300 m. Campi in più:
`strada: true`, `verso` (radianti, dal sito verso la strada), `distanza` (m dal centro della strada). Ripari per la notte:
`RIPARI` = fienile, capanna, grotta. Modelli 3D: CASE (villaggio3d.js); finché mancano, `costruisciVillaggi` salta i tipi.
Carta e minimappa: i luoghi minori (`SITI_MINORI`) solo da vicino, come le capanne; l'osteria sempre.

Misure su 30 semi (570549 e 1–29), strade fini (Node, `precalcolaStrade`), prima → dopo:
- rocca → primo villaggio per strada: mediana per seme 5,5–7,8 → 2,7–3,8 km (mediana delle mediane 6,5 → 3,4); p90
  11,3 → 6,3 km; massimo per seme (mediana) 15,7 → 9,3 km; rocche oltre 5 km 708 → 201 su 995. Restano lontane le rocche
  molto più in alto dei villaggi possibili (la strada deve salire). Dove nessun villaggio ha acqua dolce a portata (la
  partenza del seme 570549, fra rocce e mare: 21 km di strada dal primo villaggio) un villaggio «del pozzo» senza la regola
  dell'acqua (`pozzo: true`), scelta di giocabilità.
- punto di strada → luogo più vicino (km di strada): massimo per seme 8,8–56,8 → 0,8–4,8 (mediana 17,2 → 0,8); p95
  4,3–8,1 → 0,5–0,6; punti oltre 1 km 57–68 % → 0–0,3 %. Un luogo ogni ~1,5 km di strada.
- nuovi siti per mondo: casali 542–674 lungo le strade + 51–86 nel contado, fienili 331–427, fonti 262–448, cappelle
  217–304, capanne 16–110, osterie 42–60; siti in tutto 1957–2811 → 3770–4554. Tempo di `luoghiLungoStrade` 1–7 s.
- strade: km fini 2219–2692 → 2221–2719 (le strade del contado).

## Rete sfoltita: niente doppioni né scorciatoie inutili (06/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente: troppe strade in certe zone (seme 570549, villaggio a nord di R2 verso x 80–81,5 km, z 67–68,5
km: quattro strade ne escono, due sono doppioni). Dopo tutte le aggiunte (anelli, rocche dirette, villaggi, strade fra
villaggi, raccordi corti) un controllo finale (`sfoltisci`, `STRADE.carta.sfoltisci`) toglie un ramo della rete se la
rete senza di lui ne collega già i capi con un giro ≤ 1,25× la sua lunghezza. Il giro deve essere comodo quanto il ramo:
una maestra si toglie solo per un giro di maestre, una carrareccia solo per un giro da carro (carri e cortei restano
collegati), mulattiere e sentieri per qualunque giro. Prima i meno comodi, a parità i più lunghi: dei doppioni affiancati
resta il più comodo. Mai l'unico collegamento di un luogo (il giro deve esistere). Gli archi perdono i passi dei rami tolti;
ponti e guadi si ricontano.

Misure su 11 semi (570549, 42424, 327914, 825636, 12345, 176190, 196631, 259699, 31337, 777, 8899), rete della Carta:
- rami tolti 14–29 per seme, 34–100 km su 2140–2411 (2–4 %): carrarecce 28–81 km, mulattiere 0–30, sentieri 0–6, maestre 0;
- nessuna coppia di luoghi (rocche e villaggi) scollegata, né sulla rete né sulle sole strade da carro; il giro fra due
  luoghi si allunga al più del 9–25 % (p99 1,2–2,4 %);
- luoghi con un solo accesso: +1…+6 per seme (erano su una strada di passaggio, ora in fondo a un ramo);
- aggiunte chieste dall'utente: raccordi corti mai toccati (0 su 7–18); rocche dirette toccate in un tratto 8–20 su 38–60
  per seme (di solito il tratto che correva accanto a una strada già esistente); strade fra villaggi 1–7 su 60–115.
- Seme 570549, villaggio segnalato: da quattro strade a tre (tolti la mulattiera parallela a 300 m e la carrareccia doppia
  verso nord-est).

## Villaggi: niente vicoli vuoti né sentieri verso il nulla (02/12/2026) — fatto, misurato, da provare

Segnalato dall'utente («come tanti»): un villaggio in pendio con vie e terra battuta senza case (una via a U con lo
spiazzo vuoto), una strada più stretta oltre il villaggio che non porta da nessuna parte, e l'accesso staccato.
- I vicoli senza centri di casa entro `PIANTA.vuoto` m (14) si tolgono, con i loro terrazzi.
- Il sentiero verso i campi oltre la piazza (villaggi con una sola strada) non si fa più (`PIANTA.sentiero.campi`).
- Misura (4 semi, main → ramo): sentieri verso il nulla 103–116 → 0 per seme; vicoli senza case → 0 (le vie senza case
  rimaste, 13–22 per seme, sono tratti di strada della rete che attraversano il villaggio); case invariate. Capi di
  strada dentro un villaggio a più di 2 m da piazza e vie: 0–5 per seme già su main (il buco segnalato all'accesso è
  [probabile] nel disegno 3D, js/3d/villaggio3d.js, da vedere con la sessione delle case). `VERSIONE_GENERATORE`
  `+villaggi-vuoti-1`.

## Strade sul ripido: rampa fra le gambe dei tornanti (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: fra le due gambe di un tornante (e fra strade vicine a quote diverse) una parete di 70–80°, a volte
con la strada di sopra a sbalzo. Causa: la sezione continua (`SEZIONE`, media 1/r⁴ delle quote che ogni segmento vuole)
concentrava tutto il dislivello dove cambiava il segmento che pesava di più; il piazzale (disco piano) arrivava anche fra
le gambe, che lì salgono e scendono già.
- `spianaStrade`: per ogni coppia di gambe da parti opposte del punto (un punto per gamba, il più vicino del tracciato)
  rampa lineare fra i due bordi delle carreggiate (la banchina interna si rinuncia); le coppie pesano 1/(e₁·e₂)² e quanto
  sono opposte, così la rampa non salta dove cambia la coppia. Conta del tutto con la rampa oltre il 35 % (sotto il 15 %
  resta la sezione), sfuma con le strade lontane (bordi a 40–60 m), di sbieco, e negli ultimi 25 m prima del bordo della
  pianta di un villaggio (i terrazzi restano). Sulla carreggiata niente cambia. `RAMPA_GAMBE`.
- Piazzali: piano solo il mezzo disco dal centro verso l'apice; dal centro verso le gambe c'è la rampa.
- Misura (4 semi 570549 / 825636 / 259699 / 42424, main → ramo; tutti gli apici, 594 / 70 / 61 / 234; punti fra le gambe
  entro 45 m dall'apice): pendenza p95 68 / 66 / 67 / 66° → 46 / 39 / 38 / 47°; oltre 45° 32 / 32 / 30 / 29 % → 7,3 /
  0,5 / 0 / 8,8 %; bordi della carreggiata vicino agli apici sospesi 4,5 / 3,4 / 4,3 / 1,1 → 2,1 / 1,5 / 1,8 / 0,4 %
  (sepolti uguale). Su tutte le strade: bordi sospesi 0,19 → 0,14 % (570549), salto oltre 1 m in 1 m nei 30 m ai lati
  5,0 → 3,0 % e 0,7–1,7 → 0,3–0,9 %. Terreno cambiato a lato delle strade 0,4–2,3 % dei punti; terrazzi dei villaggi e
  piani dei luoghi invariati; km di strade invariati (il tracciato non cambia). Tempo: blocco nella zona più fitta di
  tornanti 139 → 153 ms, altrove invariato. `VERSIONE_GENERATORE` `+rampa-gambe-1`.
- Non risolto (tracciato, non terreno): dove le gambe distano meno delle due carreggiate (zig-zag stretti senza arco, 9–
  32 % dei punti misurati) o la rampa ideale fra i bordi supera i 40° (scale di tornanti a 10–25 m con 10–20 m di
  dislivello), nessun terreno sta sotto i 40°: restano massimi di 60–85°. Serve allargare quelle gambe o farle salire
  meno vicino all'apice; una curva che sale (invece del piazzale piano) aumenta il dislivello fra le gambe affacciate.
## Strade sul ripido: maglia fitta lungo le strade sui pendii (02/12/2026) — fatto, misurato, da provare

Segnalato (dente di sega rimasto dopo la #397 e i sentieri a mezza costa): dove la strada taglia di traverso un pendio oltre
i 30° lo spigolo della scarpata è più stretto della maglia del blocco (celle da 7,8 m) e si vede a dente di sega.
- `MAGLIA_FINE` (`scena.js`, `celleFini`): le celle toccate dalla fascia della strada (carreggiata, banchina e 6 m) dove il
  pendio trasversale (sulla maglia, a 15 m oltre la banchina) supera 30° si dividono 3×3 con la quota vera in ogni vertice,
  se la cella grossa sbaglia oltre 0,3 m in qualche vertice fine. Mai a 2 celle dal bordo del blocco, mai con l'acqua.
- Celle grosse accanto: ventaglio dal centro della cella (sulla diagonale) ai vertici del contorno, compresi quelli fini
  del lato comune: niente crepe, e sui lati non divisi la superficie resta quella di prima.
- Una sola quota disegnata, `quotaMaglia`: la usano `terrain.getHeight`/`getSlope`, la vegetazione (`o.fine`) e il nastro
  delle strade (`acqua.altezza`). Mesh (`terrain.js`, `magliaFine`): i vertici della griglia restano i primi, poi quelli
  fini (colori e strati interpolati, normali dalla maglia); suolo e campi della vegetazione si estendono
  (`estendiVertici`).
- Misura (Node; i due blocchi con più strada su pendio oltre 30° di 4 semi; scarto fra maglia disegnata e terreno vero
  nei punti attraverso la strada fino a 12 m oltre la banchina, main → ramo): p90 2,2 / 3,1 (570549), 2,0 / 1,6 (825636),
  1,8 / 1,9 (259699), 2,6 / 2,1 (42424) → 0,3 / 0,5, 0,2 / 0,1, 0,3 / 0,3, 0,4 / 0,2 m; mediana 0,2–0,6 → 0,02–0,09 m.
  Triangoli del blocco +0,9–36 mila su 131 mila; `&punto=bosco` e `&punto=borgo` invariati. Nessuna crepa (salto ai lati
  delle celle < 1 mm). Le Carte non cambiano.
- Scelto 3×3 invece del 4×4 proposto: 4×4 (soglia 0,5 m) dava p90 simile (0,2–1,1 m) con +23–62 mila triangoli nei blocchi
  più fitti, oltre la stima di +10–30 mila.

## Maglia fitta anche sulla scarpata fra due strade affiancate (02/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (570549, 63790,26300, sotto la rocca): fra due strade affiancate a quote diverse una fila di cunei
a dente di sega. Il terreno vero era liscio; la maglia da 7,8 m sbagliava fino a 2 m sulla scarpata ripida fra le due
strade. Le celle fini (`MAGLIA_FINE`) guardavano solo il pendio medio fra i due lati della strada (qui ~22°): ora basta
anche un solo lato oltre 35° (`MAGLIA_FINE.scarpata`).
- Misura (Node, main → ramo). Punto segnalato, entro 25 m dalle strade: scarto maglia/terreno massimo 2,3 → 1,3 m, p90
  0,44 → 0,32 m; sulla striscia fra le due strade gli scarti di −2,0 / +1,9 m spariscono. Blocchi più fitti di strade
  ripide: triangoli in più +8,8–42 mila → +9,7–47 mila; 825636 (18000,84000) p90 1,74 → 0,11 m. `&punto=bosco` invariato,
  `&punto=borgo` +1,2 mila triangoli. Nessuna crepa. Le Carte non cambiano.
- La strada doppia (carrareccia e maestra affiancate per ~460 m) è del tracciato.

## Luce liscia sul raccordo della maglia fitta (02/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (570549, 42660,65320): lungo e attorno alle strade sul versante liscio, blocchi a triangolo o a
cuneo di chiaroscuro, scuri e netti. Causa: la luce di faccia delle pareti (passo 3 della landa, `PARETI`, sopra ~40°)
scattava sui triangoli fini e del ventaglio, più piccoli e più ripidi di quelli grossi: uno prendeva la luce della faccia,
il vicino quella per vertice. Ora nel raccordo (vertici nuovi, angoli delle celle fini e dei ventagli) la normale è la
media per area delle facce che toccano il vertice e lo shader non usa la faccia (`vPareti`: normale lunga 2 nel
raccordo; sfuma a 1 sulla cella grossa accanto). Fuori dal raccordo le pareti restano come prima.
- Misura (Node, blocco di 42660,65320, main → ramo; salto della normale di luce sul lato comune fra triangoli
  adiacenti): dentro il raccordo max 40,6° → 0°, lati oltre 10° 84 → 0; fra raccordo e celle grosse lati oltre 10°
  146 → 38 (i restanti sono fra due triangoli grossi, come nel resto del terreno: max 31,9° invariato). Normale per
  vertice contro la media delle facce: max 9,5° → 0°. Triangoli invariati (147 622). Costruzione della maglia +7 ms per
  blocco. Le Carte non cambiano.

## Fuori dal prototipo (non farlo ora)

Multiplayer, server/VPS, NPC con IA, mobile/touch, modelli esterni, combattimento in 3D, ombre di
alta qualità. Il mondo più grande di 2×2 km non è più escluso: è pianificato dopo M5
(«Carta e Scene»).

## Cartelli di legno (richiesta dell'utente, 29/11/2026)

> «Mancano cartelli su legno in stile medievale che indichino le direzioni, rocca o villaggio a cui va quella strada, con
> una misura coerente con il gioco.» Decisioni con l'utente: pochi e al posto giusto, rozzi, maestà ai crocevia, scritte
> in Cinzel, miglia in numeri romani, nomi generati per il mondo inventato.

- **Dove** (`cartelliCarta` in `js/3d/cartelli3d.js`, una volta per Carta): un **palo** a ogni crocevia (capo di tre o più
  rami della rete, non una meta) dove passa almeno una carrareccia, nel varco più largo fra le strade a 6,5 m dal centro;
  un braccio per strada (non i sentieri), al più quattro, con la **meta** di quella strada: lungo la rete, senza ripassare
  dal crocevia, il luogo con il nome migliore per distanza / importanza (città 3, rocca 2,2, monastero 1,8, villaggio 1),
  entro 26 km; oltre una rocca o una città non si cerca. Una **tavola** con il nome sulle due strade più importanti che
  arrivano a città (160 m), rocche (110), monasteri (90) e villaggi grandi (150), a 5 m dalla mezzeria. Una **maestà**
  di pietra (pilastro, nicchia, tettuccio, croce) nel 45 % dei crocevia con due maestre o carrarecce. Seme 570549: mondo
  inventato 200 pali, 194 tavole, 86 maestà; reale 219, 260, 92.
- **Misura:** miglia romane (1 miglio = 1480 m) lungo la strada, in numeri romani: «MEZZO MIGLIO», «I MIGLIO», «III MIGLIA».
- **Aspetto:** palo sbozzato a sei lati, storto di qualche grado, pietre alla base; bracci a freccia (sagoma piatta) con le
  scritte su entrambe le facce; legno grigio-bruno con venature disegnate nella tela; lettere scure incise (Cinzel, ~12 cm:
  ~20 px a 6 m, ~12 px a 10 m su 1080p). Nessuna scritta da lontano: per orientarsi restano Carta e minimappa.
- **Visto da vicino** (richiesta dell'utente, al posto di «E: leggi»): entro 4,5 m dal palo, in alto al centro, il
  cartello disegnato da vicino (`disegnaPannello`, tela 760 px: stesso legno e stesse scritte), con le frecce girate a
  sinistra o a destra secondo la vista della camera e accanto «dritto», «a destra», «a sinistra», «alle spalle»; per una
  tavola, l'asse con il nome. Si ridisegna solo quando cambiano il cartello o la direzione (passi di 10°); sparisce
  allontanandosi, con la Carta del cronista aperta e nel percorso di prova.
- **Nomi:** quelli corti sul legno (`nomeCartello`: il toponimo; nei nomi veri lunghi il comune), interi con E
  (`nomeCompleto`). Mondo inventato: `js/mondo/nomi.js` (registro anglo-fantasy per area di clima, nel Worker dopo i
  siti; `VERSIONE_GENERATORE` +nomi-1).
- **Prestazioni:** per blocco due mesh (legno e pietra con il colore per vertice; scritte con un'unica tela 1024 × 128·n),
  **2 chiamate** e 40–300 triangoli; la tela si libera con il blocco.
- **Agli approdi** (richiesta dell'utente, 30/11/2026; `cartelliApprodi`): per ogni approdo (`approdiCarta`) una tavola a 7 m
  dall'attacco del pontile verso terra, «AL TRAGHETTO» e sotto «PER <luogo dall'altra parte>» (il villaggio o la rocca
  della tratta; senza nome solo la prima riga), e a 45 m un palo a un braccio che punta al pontile. «AL PORTO» per le
  rotte di mare, «AL BARCAIOLO» per barca in secca e palo d'ormeggio. Si calcolano per blocco (il pontile vuole il
  rilievo fine). Seme 570549: 17 approdi (14 pontili). Nella modalità reale oggi non ci sono traghetti.
- **Da fare:** i pali non sono ostacoli (ci si passa attraverso); niente cartelli sui sentieri (al più un ometto di pietre);
  il pannello mostra il nome corto (quello del legno): il nome completo resta sulla Carta.

## Cartelli coerenti lungo il cammino (21/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: «fai un po' più cartelli agli incroci delle strade principali e delle mulattiere […] Controlla che
siano coerenti e non che ci siano indicati a svariati km di distanza e poi non più avvicinandosi». Prima ogni braccio
sceglieva la sua meta da solo (la migliore per distanza / importanza dal crocevia): al crocevia dopo la stessa meta poteva
perdere contro un'altra e sparire, e le mulattiere indicavano mete fino a 26 km. In `cartelliCarta`:
- da ogni meta l'albero dei cammini più brevi lungo strade e mulattiere (non i sentieri), fino a `cerca` m, senza passare
  oltre un'altra rocca, città o monastero: un cartello indica una meta per quel cammino, e la distanza cala a ogni passo;
- pali a ogni crocevia di tre o più rami dove passa almeno una mulattiera (prima: una carrareccia);
- per ogni braccio si propongono la meta migliore per distanza / importanza, la più vicina e la rocca (città, monastero)
  più vicina, entro `raggio` della classe del braccio (maestra 26 km, carrareccia 14, mulattiera 6); dalla più importante,
  una meta si accetta solo se c'è posto (al più 4 bracci) e rispetta il raggio su **tutti** i pali del suo cammino, e lì
  si scrive: avvicinandosi resta fino all'arrivo. Un palo rimasto vuoto prende la meta più vicina entro 2× il raggio.
Si calcolano nella Scena dalla Carta (una volta per Carta): valgono anche per i mondi salvati.
Misure (Node, 30 semi, main → ramo): bracci 20.623 → 22.976 (per crocevia 2,16 → 2,40, per palo 2,20 → 2,47); pali
9.392 → 9.295 (35 nuovi ai crocevia di sole mulattiere, 132 crocevia senza nessuna meta raggiungibile restano senza);
mete che spariscono avvicinandosi 897 → 0; distanze che crescono avvicinandosi 113 → 0; distanza massima indicata su
strade da carro 26,0 → 26,0 km, su mulattiera 25,8 → 11,9 km.

## G2 — Viaggio sulla Carta (30/11/2026) — piano approvato dall'utente, passi 1–4 uniti (PR #341, #344, #348, #349), passo 5 fatto, da provare

La Carta di sviluppo diventa di gioco (`docs/GDD.md` §3 «Viaggio» e §5). Piano approvato: **5 passi, una PR ciascuno**;
file nuovi approvati: `js/mondo/viaggio.js` (percorso e costi, senza DOM, verificabile in Node) e `js/3d/viaggio.js`
(riquadro e viaggio nella pagina).
1. **Scelta della meta e percorso** — unito (PR #341), da provare (sotto).
2. **Viaggio animato sulla Carta**: segnalino che avanza, 15 s reali per Passo (preset 60/30/15/7,5/3, `+`/`−`), Spazio
   pausa, «Fermati qui» → Scena in quel punto; a Compieta o con Forza < 15 il viaggio si ferma: accamparsi fino a Prima
   (+30 Forza) / proseguire di notte / fermarsi qui.
3. **Eventi di viaggio**: un tiro per Passo, 10 % di giorno su strada, 15 % fuori strada, 20 % di notte; Carta del
   cronista sopra la Carta; imboscate nel riquadro di combattimento o nella Scena (eventi da concordare con la sessione
   degli incarichi).
4. **Traghetti, mare, barcaiolo** (`carta.traghetti`) negli archi del percorso: barca 2,25× a piedi; attesa traghetto
   30 min, barcaiolo 15 min (solo Prima–Vespri), nave 3 h; traghetto 1 oro, barcaiolo 2, nave 1 oro ogni 10 km (min 3),
   cavallo +1; tratta `isolata` al più 1 oro e senza soldi si paga in lavoro (+1 Passo); «imbarcati» al molo della Scena.
5. **Vista dalle alture**: linea di vista sulla quota fine, raggio 3 km + 1 km ogni 50 m sopra i dintorni (max 15 km),
   di notte nulla, con nebbia o pioggia un terzo. **Rivisto con l'utente (30/11/2026): «mistero quasi reale di
   esplorazione».** Dall'altura la nebbia si dirada solo in parte: un livello nuovo della Conoscenza, «scorto», che mostra
   il paesaggio a grandi linee (colori e forme sfumati) ma **niente strade, niente rilievo preciso e niente segni dei
   luoghi**: dove stanno villaggi e altri luoghi si sa solo arrivandoci vicino (intravisto, come oggi camminando). Lo
   «scorto» non vale per scegliere mete o punti. Misura dei ms prima dell'unione.

**Dove si viaggia dalla Carta** [deciso con l'utente, 30/11/2026]: solo dove non c'è nebbia (intravisto o percorso),
verso luoghi conosciuti o punti qualsiasi. Nelle terre ignote non si viaggia dalla Carta: ci si va di persona.

**Regole (uguali alla Scena):** a piedi `VIAGGIO.METRI_PER_PASSO` (~37 min/km), a cavallo `METRI_PER_PASSO_CAVALLO`;
la salita conta `METRI_PER_METRO_SALITA` m in più per metro; fuori strada il tempo e la Forza si moltiplicano per bioma
(`VIAGGIO_CARTA.fuoriStrada`: pianura 1,3, bosco e collina 1,6, palude e sabbia 2,2, montagna e roccia 2,5, neve 3,
ghiaccio 3,5; +2 per un fiume senza ponte); Forza come la corsetta (100 ogni 30 km equivalenti), in sella ×0,7 e vigore
del cavallo al passo.

### Passo 1 — scelta della meta e percorso (unito, PR #341, da provare)
- `js/mondo/viaggio.js`: `reteViaggio` (coppie di celle unite da strade e sentieri, dagli archi della rete percorsi a
  1/4 di cella: gli archi sono semplificati), `cercaPercorso` (A* sulle celle di 1 km, costo = tempo; mare e laghi non si
  attraversano fino al passo 4), `meteDellaCarta` (rocche, città, monasteri e siti tranne le capanne; filtro della
  Conoscenza), `arrivoPressoSito` (fuori dall'ingombro del sito + 40 m, dal lato da cui si arriva, rivolti verso il sito).
  Rocche, città e monasteri: fuori dalla porta (`partenzaDelSito`, 35 m).
- Carta (`cartaVista.js`) e minimappa grande (`minimappa.js`): la meta conosciuta più vicina entro 20 px si aggancia
  (anello luminoso, nome grande, cursore a mano); al clic il riquadro (`js/3d/viaggio.js`) dice km, km per strada,
  salita, durata, ora d'arrivo, Forza e vigore; «Parti» o «Annulla»; il percorso resta disegnato finché il riquadro è
  aperto. **Punti liberi e tappe** [richiesta dell'utente]: il clic su un punto di terra senza nebbia è una meta; Shift+clic
  aggiunge una tappa (cerchi numerati), il percorso le attraversa in ordine e i costi si sommano (`cercaPercorsoTappe`);
  «Togli l'ultima tappa»; Annulla o Esc le tolgono tutte. Sull'ignoto: «Terre ignote: di là si va di persona».
  **Arrivo** [deciso con l'utente]: villaggi e frazioni sulla strada d'accesso (fra le strade attorno, il punto a raggio
  d'ingombro + 25…70 m più dalla parte da cui si arriva: 100 % dei villaggi su 570549); rovine, grotte, ovili e gli altri
  senza strada fuori dall'ingombro + 40 m dal lato d'arrivo; nella Scena il punto più vicino fuori dall'acqua, con
  pendenza ≤ 30° (il cavaliere sale fino a 40°) e lontano da muri, case e recinti, entro 60 m (`puntoLibero`).
  In Libera si arriva subito e gratis (il riquadro c'è lo stesso); in Storia, fino al passo 2,
  tempo e Forza si pagano d'un colpo, si parte solo con la Forza che basta e la strada percorsa entra nella Conoscenza.
- Misure (Node, seme 570549 dalla rocca di partenza, tutte le 529 mete): 1 sola irraggiungibile per terra (un
  accampamento su un'isola: passo 4), 1,8 ms per percorso, percorso / linea d'aria mediana 1,27 (p90 1,46); entro 25 km
  il 66 % del percorso è su strada (prima della correzione degli archi semplificati: 17 %). Esempi: villaggio a 9,5 km
  in linea d'aria → 14,7 km (11,5 per strada), ~11 ore, Forza −59.

### Passo 2 — il cammino sulla Carta (unito, PR #344, da provare)
- In Storia «Parti» non salta più all'arrivo: la Carta resta aperta e il segnalino del cavaliere avanza lungo il percorso
  (`creaCammino` in `js/3d/viaggio.js`); davanti, il tratto che resta. In basso un riquadro dice meta, km fatti su km
  totali, ora canonica, Forza (e vigore in sella) e ha Pausa (Spazio), velocità − / + (60, 30, 15, 7,5, 3 s reali per
  ora canonica; predefinita 15, ricordata nel browser) e «Fermati qui» (Invio). La Carta non si chiude durante il viaggio.
- Il tempo e la Forza scorrono con la strada fatta, alle regole del passo 1 (`puntoAlProgresso` sui metri equivalenti
  progressivi `c` dei punti); la strada percorsa entra nella Conoscenza ogni 300 m (di notte con i raggi della notte).
- **Sera**: a Compieta il cammino si ferma: «Accàmpati qui fino a Prima» (notte all'addiaccio come R fuori dal borgo:
  recupero, pasti del giorno, freddo nei biomi freddi; racconto sopra la Carta), «Prosegui nel buio» (fino a Prima),
  «Fermati qui». **Stanchezza**: sotto 15 di Forza: «Riposa un poco» (un Passo, +10), «Stringi i denti e prosegui»
  (non a Forza 0), «Fermati qui».
- **Fermati qui**: la Scena centrata nel punto raggiunto, il cavaliere sul punto percorribile più vicino, rivolto lungo
  la strada; poi il racconto del tratto fatto. **Arrivo**: come al passo 1. Salvando durante il viaggio si riprende nella
  Scena dove era arrivato il segnalino. In Libera nulla cambia (arrivo immediato).

### Passo 3 — eventi lungo la strada (unito, PR #348, da provare)
- A ogni ora canonica scoccata in cammino (`passo` di `creaCammino`, il Calendar già avanzato): prima gli incarichi
  (`Incarichi.eventoDiViaggio({ x, z, neiLuoghi, raggio })`, raggio mezzo Passo + 300 m, accordo con la sessione
  Missioni; se c'è una tappa: niente tiro, `Incarichi.mostra` e il cammino riprende alla chiusura), poi un tiro:
  10 % di giorno su strada, 15 % fuori strada, 20 % di notte (`EVENTI_VIAGGIO` in `main.js`); mai entro i luoghi
  (`vicinoAiLuoghi`). Metà dei tiri un incontro (`Combat.pescaIncontro`: la stessa carta e lo stesso riquadro di
  combattimento di persona), metà un evento di viaggio per bioma (`Events._pick`, `js/data/events_travel.js`: 9 di
  prima + 8 nuovi di strada, con cooldown). La carta e il combattimento stanno sopra la Carta; il cammino è fermo finché
  non si chiudono. Svenimento o morte chiudono il cammino senza Scena d'arrivo (ci pensano il risveglio o la morte).
- Il bioma degli scontri sulla Carta è quello del segnalino (`biomaQui`).
- **Da tenere d'occhio**: di persona gli incontri sono più fitti (fuori strada ~0,35 al km, cioè quasi uno per Passo;
  su strada ~0,1 al km); sulla Carta, ai numeri approvati, 1 ogni 7–10 Passi: viaggiare sulla Carta è più tranquillo che
  di persona. Da ritarare dopo la prova dell'utente.

### Passo 4 — traghetti, mare, barcaiolo (unito, PR #349, da provare)
- Le tratte di `carta.traghetti` sono archi del percorso (`reteViaggio().navi`: dalla cella di terra di un capo a quella
  dell'altro, nei due versi); costo = il loro tempo (`tariffaNave`): attesa (traghetto 30 min, barcaiolo 15, nave 3 h) più
  i km alla velocità della barca (2,25× a piedi, ~11 km per Passo). Prezzi: traghetto 1 oro, barcaiolo 2, nave 1 oro ogni
  10 km (almeno 3), cavallo +1; tratta `isolata` al più 1 oro e, senza soldi, si paga lavorando (+1 Passo). Il percorso
  usa solo le tratte che ci si può permettere (le isolate sempre). In barca niente Forza né vigore; sulla Carta i tratti in
  barca sono a puntini blu, sulla rotta della tratta.
- Nel riquadro della meta: una riga per tratta (km, tempo con l'attesa, prezzo). Nel cammino, all'imbarco, il riquadro a
  lato: «Imbarcati (N oro)» o «Lavora in cambio del passaggio», «Fermati qui»; il barcaiolo non rema col buio (si aspetta
  Prima). In barca niente soste serali né eventi, e «Fermati qui» aspetta l'approdo.
- Nella Scena, entro 35 m dal capo di una tratta: «E: imbarcati — il traghetto per …» (più barche: si sceglie); apre il
  viaggio verso l'altra riva (in Libera subito).
- Misure (Node): seme 570549, 10 tratte, nessuna meta irraggiungibile (prima 1: un accampamento su un'isola), 290 mete su
  529 con una barca nel percorso migliore dalla rocca di partenza; semi 6 e 19: 7 e 4 mete raggiungibili solo in barca,
  tutte raggiunte. Nessuna tratta non isolata più lenta del suo giro a piedi (10 + 9 + 5 tratte).

### Passo 5 — vista dalle alture, livello «scorto» (fatto, da provare)
- `vistaDallAltura` e `raggioVista` in `js/mondo/viaggio.js`: linea di vista sul rilievo fine (`carta.griglia`), 180
  raggi, un campione ogni 100 m, chiome e case di 6 m che coprono ciò che sta dietro; raggio 3 km + 1 km ogni 50 m sopra
  la media dei dintorni (anello a 2 km), al più 15 km e non oltre la foschia del giorno (`visibilitaDelGiorno`); di notte
  niente. Generatore a pezzi di 30 raggi: in Node 3–5 ms per tutta la vista da una cima, nel browser (headless) ≤ 0,7 ms
  per pezzo con raggio 15 km.
- In `main.js`: ogni 200 m di persona (`aggiornaConoscenza`) e ogni km in cammino sulla Carta (`creaCammino`, `vista`),
  un lavoro alla volta, un pezzo per fotogramma (`avanzaVista`).
- `Conoscenza` (`js/news.js`): griglia a sé `scorto` a celle di 500 m (`scorgi`, `eScorto`, `chiudiScorto` a vista finita,
  `versioneScorto`), salvata con il resto; i salvataggi di prima partono senza. `livello()` non cambia: lo scorto non
  vale per le mete, i luoghi né gli annunci.
- Disegno (`immagineScorto`, `disegnaScorto` in `cartaVista.js`, usati anche dalla minimappa nel fondo): sopra la
  nebbia, dove è scorto e non già conosciuto, i colori naturali della Carta (1 km per colore) velati di pergamena,
  ingranditi e sfocati: si vedono mare, boschi, monti e deserti a grandi linee, non strade, rilievo fine né segni.
- **G2 completa con questo passo** (da provare dall'utente). Da ritarare dopo la prova: frequenza degli imprevisti sulla
  Carta (passo 3) e quanto si scorge dalle alture.

## ACQUE, passo 1: laghi di sbarramento (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: in certi mondi i fiumi scendono dritti e, invece di riempire un laghetto e ripartire, scavano canyon
nella roccia. Diagnosi (10 semi): le conche chiuse del rilievo fine (fbm di `quotaMondo`, 97–99 % dei casi; la Carta liscia
quasi mai) venivano riempite in silenzio da `fiumiFini` e il letto, che non risale mai (`lettoMonotono`), tagliava la soglia
fino al fondo: 14–53 km di fiume per mondo scavati oltre 30 m, trincee fino a 165 m, in montagna il 30–35 % del corso.
Decisione dell'utente: un lago in tutte le conche attraversate, tranne le minuscole.
- `laghiSbarramento` (scena.js, in `fiumiFini` dopo il riempimento): componenti riempite con almeno un punto di corso
  d'acqua (bacino ≥ 20 km²); livello = sfioro meno una breccia di 6 m (l'emissario incide la soglia); lago se sotto resta
  almeno 3 m d'acqua e 1 ha (sotto 3 ha almeno 5 m) (`SBARRAMENTI`). Senza breccia le conche basse e larghe delle pianure
  davano 500–600 laghi (~4 % della terra). Formato dei laghi fini in `carta.laghetti` (`fiume: true`); i laghetti della
  landa si aggiungono in `terrenoBase`. Il corso si interrompe nel lago con il delta basso (`spezzaNeiLaghi`) e riparte
  dallo sfioro. Anche `mappaAcqua` (acqua dolce vicina) e il viaggio sulla Carta (cella col centro nel lago, se non su
  strada) li vedono. Solo mondo generato.
- Misura, prima versione con soli laghi (10 semi: 570549, 48213, 855588, 171289, 395728, 350364, 825636, 259699, 566987,
  79190; prima → dopo): laghi di sbarramento 162–293 per mondo (~1,2–1,8 % della terra; il più grande 10–32 km²); scavo oltre 30 m 14–53 km → 0, oltre
  10 m 0,5–2,2 km (massimo 17 m); rocche spostate o nuove 1–13 per mondo, villaggi e mulini invariati nel numero, siti in
  acqua 0, verifiche (fiumi, luoghi, siti, accessi) come prima (79190: «nessun castello di valle», già prima);
  generazione invariata entro il rumore. `VERSIONE_GENERATORE` `+sbarramenti-1`.
- **Paludi** (decisione dell'utente con la sessione cardine: nel medioevo acqua ferma molto più di oggi, ma i viaggi non
  vanno spezzati): lago solo se la conca resta profonda più di 9 m dopo la breccia (≥ 15 m in tutto, `SBARRAMENTI.lago`);
  sotto, palude: fondo colmato quasi piano al livello di breccia (`carta.paludi`, stesso formato, `colma` in `conRiva`),
  `pesoPalude(carta, x, z)` per la copertura (la legge vegetazione.js), BIOMA.PALUDE sulle celle della Carta coperte
  ≥ 35 % (viaggio ×2,2, non acqua). Misura (10 semi): 113–223 laghi (96–171 km²) e 78–118 paludi (11–22 km²); celle di
  palude della Carta da 0–19 a 1–30; celle della Carta col centro in un lago fine 100–175 (solo laghi: 102–186); rocche
  spostate 1–12, villaggi invariati, siti in acqua 0, verifiche come main. Chiazze d'acqua bassa nelle paludi: da fare.
  `VERSIONE_GENERATORE` `+sbarramenti-2`.
- Prossimi passi approvati: piane alluvionali con piede netto, meandri (lanche), massicci bassi da una piana (A1);
  cascate animate allo sfioro e chiazze d'acqua nelle paludi.

## ACQUE, passo 2: piane alluvionali (01/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (foto del fiume Serrano): ampie piane lungo i fiumi lenti, con i rilievi che se ne alzano senza colline
di raccordo. Misurato prima (10 semi): piane larghe (≥ 60 % sotto il 2 % entro ±500 m) 336–782 km² per mondo, di cui entro 3 km
da un punto 300 m più alto ~1 %; dal bordo della piana +50 m a ~1,8 km e +300 m a ~4,1 km in tutti i semi.
- `preparaAlluvioni` (scena.js, all'inizio di `fiumiFini`, dai fiumi della Carta prima che i fiumi fini li sostituiscano): campo
  su una griglia di 250 m (`carta.alluvioni`) lungo i corsi con bacino ≥ 150 km², pendenza del letto della Carta < 1,2 % e
  quota < 900 m; fascia piatta di 0,6 + 0,05·√bacino km dall'asse (al più 4), bordo di 250 m. `alluvione` (in fondo a
  `quotaMondo`, funzione pura delle coordinate): nella fascia il terreno scende al letto + 1 m, ma solo dove sta al più 80 m
  sopra (`ALLUVIONI.taglio`); fra 80 e 120 m il pendio si fa 3 volte più ripido (il piede), più su il versante resta com'era.
- Due varianti provate in Node (`ALLUVIONI.modo`): «riempi» (alluvioni fino a un livello, h' = max(h, L)) porta le piane vicino
  ai rilievi solo al 2–3 %; «abbassa» senza limite al 13–18 % ma taglia colline intere; scelta «abbassa» con taglio 80 m.
- Misura (10 semi; prima → dopo): piane larghe 336–782 → 709–1448 km²; entro 3 km da un +300 m ~1 % → 8–16 %; dal bordo +50 m
  a 1,25–1,77 km (era ~1,8), +300 m a 3,8–4,25 km (invariato: la forma dei rilievi alla scala della Carta resta una rampa; il
  piede netto vero verrà dai massicci bassi che si alzano da una piana, passo A1). Rocche spostate o nuove 4–10 per mondo,
  villaggi e mulini invariati nel numero, siti in acqua 0, verifiche come prima; laghi di sbarramento −0…−26 e paludi
  −20…−31 per mondo (le conche dei fondovalle spariscono con lo spianamento); generazione +0–2 s su ~30–40 (Node).
  Scavi dei fiumi oltre 30 m invariati (≤ 0,6 km per mondo). `VERSIONE_GENERATORE` `+piane-1`.

## Acqua: colore uniforme, ondine e riflessi (01/12/2026) — fatto, da provare

Segnalato dall'utente (screenshot di un lago): l'acqua cambiava colore con la profondità e lasciava vedere il declivio del
fondo anche al largo, a bande. Causa: l'acqua era trasparente all'86–88 % e il fondo illuminato si vedeva attraverso.
- `materialeAcqua` (acqua.js), unico per laghi, fiumi, mare, blocco e orizzonte (anche il mare di orizzonte.js e quello di
  Tavullia): opaco, colore uniforme; solo i bordi sfumati dei fiumi nel blocco restano trasparenti (alfa per vertice). Nello
  shader (stesso programma per tutti, coordinate del mondo: nessuna riga al limite del blocco) tre onde piegano appena la
  normale e, verso l'orizzonte, l'acqua prende un poco il colore del cielo (fresnel verso il colore della nebbia, al più 25 %).
  Tempo e origine in `UNIFORMI_ACQUA`, aggiornati una volta per fotogramma (`aggiornaAcqua` in main.js). `SUPERFICIE_ACQUA`
  per ritoccare ampiezza, scale, velocità e riflesso.
- Schiaritura sulla riva: non fatta. I laghi sono quadrati da ~31 m: senza la profondità per pixel la schiaritura sarebbe una
  fascia di decine di metri, non i pochi metri chiesti.
- Prestazioni: triangoli e chiamate invariati; l'acqua opaca non mescola più il fondo (meno lavoro di fusione), lo shader
  aggiunge tre coseni e una normalizzazione per pixel d'acqua. ms della GPU da misurare sulla scheda vera (F4, «acqua, cielo ed
  effetti», budget 1,5 ms).

## Laghi giganti dopo le piane alluvionali (01/12/2026) — corretto, misurato, da provare

Trovato dalla sessione MONDO: seme 327914 un lago di 1097 km² (45×57 km, profondità mediana 151 m), seme 42424 uno di 443 km².
Causa (#364): nella fascia della piana il terreno scendeva al letto della Carta, che può stare decine di metri sotto il terreno
fine; a valle, dove la piana finisce, il fiume corre sul terreno fine più alto: una soglia, e la piana diventava una conca
chiusa colmata fino allo sfioro. Senza le piane il lago più grande era 17,5 km².
- `preparaAlluvioni`: il fondo della piana è il terreno fine lungo il corso (minimo su ±60 m), mai più alto più a valle, non
  il letto della Carta.
- `laghiSbarramento`: tetto di 20 km² (`SBARRAMENTI.massima`) per laghi e paludi; oltre, solo la parte più bassa.
- Misura (12 semi): nessun lago oltre 20 km² (327914: 17,5 km²; 42424: 9,6 km²); aree p50/p90/p99 0,20/1,58/7,74 km². Piane
  larghe entro 3 km da un +300 m 11–13 % (erano 12–14 %); scavi dei fiumi oltre 30 m ≤ 0,5 km per mondo; rocche spostate
  0–4, villaggi invariati, siti in acqua 0, verifiche come main. `VERSIONE_GENERATORE` `+laghi-tetto-1`.

- *Ritocco* (segnalato dall'utente: «troppo regolare», «squadrata»; all'alba e al tramonto «una distesa di neve»): sei onde in
  direzioni irregolari su coordinate piegate da un'ondulazione lenta, ampiezza a chiazze (calmo e increspato su ~140 m), onde
  che si spengono con la distanza (da lontano davano bande regolari); riflesso del cielo al 12 % (era 25 %) verso il 60 % del
  colore della nebbia (all'alba e al tramonto la nebbia è chiarissima). Costo: sei coseni e qualche seno per pixel d'acqua.

## ACQUE, passo A1: massicci bassi da una piana (01/12/2026) — fatto, misurato, da provare

Approvato dall'utente (foto del fiume Serrano: monti che si alzano quasi all'improvviso dalla piana). Dopo il passo 2 le piane
arrivano ai rilievi, ma la rampa alla scala della Carta restava: dal bordo della piana +300 m a ~4 km in tutti i semi.
- `massicciEForcelle` (carta.js): dopo i gruppi di montagna (invariati), con un generatore a parte, 1–2 gruppi bassi
  (`MASSICCI.bassi`, `basso: true`): stesse torri, pareti e ghiaioni, alti 300–800 m sopra il terreno, su una cella bassa e
  piana (quota ≤ 450 m, dislivello ≤ 80 m nelle 5×5) con un fiume grande (≥ 150 km²) entro 6 km e nessun corso d'acqua entro
  3 km; tutto il gruppo, ghiaioni compresi, su terra asciutta senza corsi d'acqua; raggio ≤ 4,5 km; lontano dagli altri gruppi
  (14 km) e dai valichi (9 km). Se il mondo non ha un posto così le condizioni si allargano (`gradi`): almeno un gruppo per
  mondo. `creaGruppo` è il corpo di prima, comune ai due tipi.
- Misura (10 semi): un gruppo basso in tutti (tra 302 e 773 m, quasi sempre una torre, raggio 1,5–3,4 km); dal piede a +300 m
  in 0,7–1,9 km (mediana ~1 km), contro 3,8–4,2 km dei rilievi normali. Gruppi di montagna invariati; rocche spostate 0,
  villaggi invariati, siti ±7, siti in acqua 0, verifiche come prima; tempi invariati. `VERSIONE_GENERATORE`
  `+massicci-bassi-1`.

## ACQUE, passo 3: meandri nelle piane (01/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (foto del fiume Serrano): fiumi lenti e sinuosi dove la pendenza è bassa. Misurato prima: sinuosità
1,04–1,07 a qualunque pendenza (i fiumi fini seguono la griglia di 62,5 m, lisciata).
- `meandri` (scena.js, in fondo a `fiumiFini`): sui fiumi (bacino ≥ 150 km²) dentro le piane alluvionali (passo 2) e dove il
  terreno lungo il corso scende meno dello 0,5–0,15 % su ±500 m, il tracciato segue una curva «sine-generated» (Langbein e
  Leopold): la direzione oscilla di ω·sin(2π t / λ), λ ≈ 11 × la larghezza dell'alveo (almeno 110 m), ω fino a 1,45 rad, λ e ω
  che variano piano; deriva tolta con una media mobile su due onde; raccordo all'asse a ogni confluenza, foce e capo (le chiavi
  delle confluenze non cambiano). Lo scostamento si riduce dove il terreno a lato sale più di 3 m: niente meandri nei
  versanti. `MEANDRI` per ritoccare.
- La discesa minima del letto (`FIUMI_SCENA.scendi`, 0,02 m a punto) ora conta i punti fitti dei meandri per la loro distanza
  (`passi`): a un passo per punto il letto scendeva di decine di metri sotto la piana. Per i punti della griglia fine invariata.
- Indice dei segmenti di ogni tratto a celle di 250 m, ciascun segmento allargato della sua portata vera (alveo, sponde,
  versanti) invece di 1 km: stesso risultato, meno segmenti da provare (con i meandri il blocco in piana era 3× più lento).
- Misura (10 semi; sinuosità mediana su 2 km, prima → dopo): pendenza < 0,1 % 1,04 → 1,91; 0,1–0,3 % 1,06 → 1,47; 0,3–1 %
  1,07 → 1,15; oltre 1 % invariata (1,06–1,08). Scavi oltre 30 m 0. Rocche spostate 0–3, villaggi e mulini invariati, siti in
  acqua 0, verifiche come main; generazione invariata (terreno base −0,1…−0,7 s per l'indice); blocco in piana con un fiume
  a meandri: fiumi nel terreno 87 ms (main 115). Nastri dei fiumi più lunghi dove fanno meandri (~×1,9 di triangoli lì).
  Lanche: non fatte (la griglia dei laghi fini, 62,5 m, non disegna una mezzaluna larga 10–60 m). `VERSIONE_GENERATORE`
  `+meandri-1`.

## ACQUE: cascate e rapide (01/12/2026) — fatto, da provare

Richiesta dell'utente: cascate allo sfioro dei laghi e nei salti ripidi, con un effetto simile al fumo delle case (acqua
nebulizzata sospesa nell'aria). Tutto in `js/3d/acqua.js` (`CASCATE`), il generatore non cambia.
- *Schiuma*: nel blocco, dove il pelo dell'acqua scende oltre il 12 % il nastro del fiume schiarisce verso il bianco (pieno
  al 45 %), più al centro che ai bordi. Colori per vertice: nessun costo per fotogramma.
- *Spruzzi*: alla base di ogni salto (pendenza del pelo oltre il 30 %, almeno 2 m di caduta; uno ogni 18 m nei salti lunghi,
  al più 60 per blocco) nove sbuffi di acqua nebulizzata che salgono, si allargano e svaniscono, alti e larghi secondo la
  caduta e il fiume; animati nello shader con il tempo dell'acqua (nessun lavoro per fotogramma sulla CPU); verso il colore
  della nebbia (di notte non brillano). Una chiamata per blocco (punti), solo dove ci sono salti.
- Quanti (Node, blocchi da 2 km con fiumi): su 594–687 per mondo, con schiuma 131–228, con spruzzi 39–56; sbuffi per blocco al
  più 8–27 (72–243 punti). Lo sfioro dei laghi ha spruzzi dove l'emissario scende ripido (la breccia è di 6 m).
- Prestazioni: ms della GPU da misurare sulla scheda vera (F4, «acqua, cielo ed effetti»): i punti sono trasparenti e grandi
  qualche metro, quindi il costo è di riempimento solo vicino ai salti.

## ACQUE: chiazze d'acqua nelle paludi (01/12/2026) — fatto, da provare

Approvato dall'utente: nelle paludi (conche medie attraversate dai fiumi, fondo colmato) acqua bassa a chiazze.
- `colma` (scena.js): il fondo della palude ha un micro-rilievo (`CHIAZZE`: ~22 m, da 0,45 m sotto a 0,4 m sopra il livello);
  dove resta sotto c'è acqua. `livelloPalude(carta, x, z)` (peso ≥ 0,5). Nel blocco (`generaScena`) `acqua.palude`: il livello
  dove c'è palude, NaN fuori, sui fiumi e laghi e a meno di 6 m da una strada (niente strade allagate).
- `creaAcqueScena` (acqua.js): quadrati di 2 × 2 celle (~15,6 m) al livello della palude dove tutti i vertici sono di palude,
  stesso materiale dei laghi; il fondo spunta qua e là e fa le chiazze. Solo nel blocco: sull'orizzonte le paludi restano
  terra (le chiazze sono più piccole delle celle degli anelli). Il cavaliere le guada (non conta come acqua profonda).
- Misura (seme 570549, la palude più grande, blocco 35276 · 32104): 207 ha di palude nel blocco, bagnata il 51 %,
  profondità per lo più ≤ 0,45 m (al più 1,2 m dove il fondo naturale era più basso); 15 700 triangoli d'acqua in più in quel
  blocco (una chiamata); blocco 87–207 ms (main 78–195). Pipeline completa, 10 semi: rocche, villaggi e siti identici a main,
  verifiche come main, tempi invariati. `VERSIONE_GENERATORE` `+chiazze-1`.

## ACQUE: lanche (01/12/2026) — fatto, da provare

Approvato dall'utente: i meandri abbandonati accanto ai fiumi delle piane. La griglia dei laghi fini (62,5 m) non disegna una
mezzaluna larga 10–60 m: le lanche sono laghi a nastro.
- `cercaLanche` (scena.js, dentro `meandri`): attorno a circa un'ansa ampia su tre (scostamento oltre il 60 % del massimo del
  tratto) il ramo dell'ansa specchiato dall'altra parte dell'asse, dove il fiume passava prima; solo su fondo piano (il
  terreno lungo l'arco non varia più di 1,5 m). `carta.lanche` = { x, z (m), w (semilarghezza, 0,8 × l'alveo), livello }.
  `LANCHE` per ritoccare.
- `scavaLanche` (in `conRiva`, quindi in tutte le quote finali): dentro il nastro una conca a parabola profonda 1,2 m sotto il
  livello, raccordata sulla riva in 6 m; agli estremi la lanca si chiude.
- Nel blocco `acqua.lanche` (`lancheBlocco`): nastri come i fiumi (bordi sfumati), al livello della lanca ma mai sopra il
  terreno vero delle rive (`peloLanca`): dentro la valle del fiume il terreno può stare più in basso della griglia da cui viene
  il livello, e lì la lanca resta una conca asciutta. Solo nel blocco (piccole per l'orizzonte).
- Misura (10 semi): 0–51 lanche per mondo (mediana ~5–18), lunghe ~160–240 m, semilarghe ~17–25 m; con acqua 49 su 51
  (48213), 16 su 18 (350364), 0 su 4 (570549, nella valle incisa del fiume), profondità al centro 1,2 m. Pipeline completa:
  rocche, villaggi e siti identici a main, verifiche come main, generazione +0,5–2 s. `VERSIONE_GENERATORE` `+lanche-1`.

## ACQUE: piana in pendenza e sbocchi dei fiumi (01/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente: il fiume scorreva più in alto della piana, come su un argine. Causa: la piana alluvionale era
spianata a gradini (livello piatto per tratti) mentre il letto doveva scendere di almeno 2 cm/m per punto; dove i meandri
allungano il corso il letto finiva sopra il terreno della piana.
- **Piana che scende col fiume** (`preparaAlluvioni`): per ogni tratto di fiume in piana il livello è il fondo valle
  interpolato in lineare fra l'inizio e la fine del tratto, più `ALLUVIONI.sopraFiume` (1 m); ogni punto della piana prende il
  livello del tratto più vicino (non più il massimo dei vicini).
- **Discesa minima del letto** misurata sulla lunghezza (`passi` per distanza, `FIUMI_SCENA.scendi` 0,006): i meandri non
  spingono più il letto sotto o sopra la piana.
- **Laghi di sbarramento senza fiume**: un lago `fiume:true` che nessun capo di corso tocca (dopo i meandri) diventa palude.
- Misure su 10 semi: km di fiume in piana col pelo sopra il terreno di fianco da fino a 661 (48213) a 2–10 per mondo
  (0–1 %); pelo − terreno di fianco p50 da +3,2 m a −0,8 m (fiume incassato); pendenza della piana lungo l'asse p50
  0,3–1,3 ‰; sinuosità invariata. Fiumi senza sbocco (né mare, né lago, né bordo, né confluenza): 0 su 10 semi.
- Effetti collaterali: 1–9 rocche su ~33 spostate o cambiate di tipo per seme; villaggi invariati; paludi +5–20 km² nei
  semi dove dei laghi senza fiume diventano palude; precalcolo ±10 %.
- Resta (già su `main`, invariato): alcuni emissari nascono a qualche centinaio di metri dalla riva del lago.

## ACQUE: emissari dei laghi della Carta (01/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente: laghi interni con molti immissari e nessun emissario. Causa: in `fiumiFini` i laghi della Carta
erano foci (pozzi); il corso a valle ripartiva con il solo bacino locale e compariva lontano dalla riva, o mai.
- Nel mondo generato le celle dei laghi della Carta (`inLago`) non sono più foci: il riempimento le attraversa, l'acqua esce
  dallo sfioro più basso del rilievo fine col bacino di tutti gli immissari e il corso si spezza dentro il lago
  (`spezzaNeiLaghi`, come per gli sbarramenti). Le conche di riva attaccate a un lago della Carta non fanno laghetti a parte.
  Nella modalità reale i laghi restano foci.
- Misure su 10 semi: laghi della Carta con immissari e senza emissario da 2 (48213, 79190, 825636) a 0; fiumi senza sbocco 0;
  laghi di sbarramento senza emissario 0–6 (piccoli, ai bordi o con lo sfioro accanto). Rocche spostate 0–3 per seme,
  villaggi e mulini invariati, precalcolo ±10 %.
- Resta: tra la riva e lo sfioro l'emissario risale di 0–24 m nel primo 0,5–2 km (gola d'uscita scavata dal letto).

## ACQUE: rapide dei torrenti (01/12/2026) — fatto, da provare

Segnalazione dell'utente: il torrente ripido scende liscio, senza cascate né schiuma. Le cascate (`CASCATE.salto`) nascono
solo dai salti oltre il 30 %; un torrente che scende uniforme al 10–25 % non ne aveva.
- **Schiuma animata** (`ACQUA_SCHIUMA` nello shader dell'acqua): attributo `aRapida` per vertice dalla pendenza del pelo
  (`CASCATE.vortici` 5–22 %), chiazze bianche che ruotano e scorrono, piene al centro; prendono la luce dell'acqua.
- **Sbuffi lungo le rapide**: dove il pelo scende oltre il 10 % senza salto, uno sbuffo piccolo ogni 10 m di caduta (entro
  il tetto di sbuffi per blocco).
- Solo `js/3d/acqua.js`; nessun cambio al generatore. Costo GPU da misurare (F4) sul torrente.

## ACQUE: anse proporzionate e irregolari, niente fiume doppio (01/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente: fiumi a zig-zag regolare con anse di pochi metri, e un torrente «doppio» (due nastri intrecciati).
Cause: λ = 11 × la larghezza con un minimo di 110 m e ω pieno anche sui fiumi piccoli (sinuosità ~1,9 ovunque, onda regolare);
le lanche, archi specchiati delle anse, sui fiumi stretti cadevano fra le anse vicine; le anse di un fiume attraversavano un
affluente che gli scorre accanto nella stessa piana.
- `MEANDRI`: λ = 13 × la larghezza, almeno 260 m; ω da 0,35 × (bacino 150 km²) a pieno (2500 km²); ampiezza e λ variano da
  un'ansa all'altra (`irregolare`, `varia`); le anse non passano a meno di `distacco` (30 m + larghezze) da un altro corso,
  lontano dalle confluenze.
- `LANCHE`: solo sui fiumi con semilarghezza ≥ 6 m, anse alte ≥ 35 m, e lontane 30 m da ogni punto del corso: ora rare
  (0–1 per seme contro 0–63).
- Misure su 4 semi: mezza onda p50 da 54–57 a 121–128 m, p5 da 13 a 29–32 m; punti di corso con un altro corso entro 30 m
  (lontano dalle confluenze) da 32–1197 a 0. Sbocchi e piana invariati.
- **Fiumi paralleli nelle piane** (segnalato dall'utente su tutti i mondi): la piana della #385 era un piano inclinato solo lungo
  l'asse, e il deflusso a 8 direzioni faceva scendere gli affluenti paralleli al fiume per decine di km. Ora (`ALLUVIONI`): la
  piana sale allontanandosi dal fiume (`laterale` 1,5 %, ±60 %, più un'ondulazione `mossa` di 4 m su 1,4 km lontano dall'alveo),
  alza il terreno al più `alza` 3 m (alzarlo tutto sbarrava le valli laterali), e su richiesta dell'utente è più stretta
  (`piatta` ~0,6–1,5 km per lato invece di 1,2–3; `taglio` 45 m invece di 80).
- Misure (4 semi): km paralleli (un altro corso a 80–500 m, direzione entro 18°) dal 17–23 % al 5–9 % dei km; lontano 700 m
  dalle confluenze dal 9–15 % allo 0,3–1,4 %. Km di fiume da 1562–2173 a 948–1178 (ef0433c: 1361–1680). Laghi +2–28 % di
  superficie, paludi più numerose e più piccole; rocche spostate 4–13 per seme; villaggi e mulini invariati.

## ACQUE: paludi più varie, fiumi sinuosi nelle paludi (01/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente: troppi specchi d'acqua piccoli, tutti uguali e distribuiti in modo regolare; il fiume attraversa la
palude dritto come una strada.
- **Chiazze** (`CHIAZZE`, `chiazza`): il micro-rilievo somma una scala larga (`larga` 140 m, peso `pesoLargo` 1,8: stagni
  ampi e tratti asciutti) e una fine (`scala` 32 m), su coordinate piegate (`piega` 14 m). Stessa acqua (50 % della palude);
  specchi da 8508 a 3332 (570549) e da 1369 a 534 (48213), p90 dell'area da ~2600–3600 a 1600–4600 m², i più grandi ettari.
- **Meandri nelle paludi** (`meandri`): il peso della palude conta come la piana alluvionale (solo per i corsi sopra
  `MEANDRI.bacino`: i minori restano come sono, dopo la segnalazione sullo zig-zag).
- **Margine irregolare** (`MARGINE_PALUDE`, segnalato dall'utente: un bordo dritto lungo un lato intero): in `pesoPalude` la
  distanza dalla riva (passi di 62,5 m) si sposta di un rumore di ±1,3 passi su ~110 m; l'interno (oltre 3 passi) non cambia.
  Il bordo dritto del colore del terreno viene però anche dal bioma PALUDE della cella da 1 km in `vegetazione.js` (sessione
  VEGETAZIONE).
- **Niente villaggi, ovili e mulini nelle paludi** (`SITI.palude`, `vicinoPalude`): entro 300 m da una palude il sito non è
  all'asciutto (`fuoriAcqua`) e si sposta. Su 4 semi: 9–16 villaggi e 1–6 mulini per seme spostati; numeri per tipo invariati;
  nessuna rocca e nessun ovile era entro 300 m. Un dosso rialzato dentro la palude il generatore non lo distingue.
- Sbocchi e piana invariati (0 fiumi senza sbocco; pelo sopra il terreno di fianco 1 %).

## ACQUE: deriva dell'asse e anse meno regolari (01/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente (minimappa): anse regolari a destra e sinistra attorno a una linea dritta; le vuole più ampie, a
distanze diverse, e il fiume non deve tenere la direzione rettilinea. Misurato: anse di λ ~380 m con scostamento medio di
27 m (una molla tesa), asse lisciato su 8 km quasi dritto (sinuosità p50 1,05).
- **Deriva** (`MEANDRI.deriva`): prima delle anse l'asse del segmento piega su ~11 onde con ampiezza fino a 7 onde, lungo la
  normale dell'asse lisciato su ±LD/4; nulla ai capi, ridotta (e lisciata) dove salirebbe sul versante o passerebbe vicino a un
  altro corso. Le anse si costruiscono attorno all'asse spostato (sommate dopo, sulla normale dell'asse originale, facevano
  pieghe secche dove la deriva inclinava il corso).
- **Anse**: ω pieno da 0,75× (150 km²), √ del peso della piana (a metà peso le anse erano basse), λ e ampiezza variano da
  un'ansa all'altra (`varia` 0,7, `irregolare` 1); il limite del versante tiene conto della salita laterale della piana. I
  corsi già piegati entrano fra gli «altri» da cui le anse stanno lontane.
- Misure (4 semi, main → ramo): sinuosità dell'asse su 8 km p50 1,045–1,07 → 1,10–1,14, p90 1,17–1,21 → 1,29–1,44;
  ampiezza delle anse p90 ~230 → ~250–290 m; corsi entro 30 m 0–3 punti; paralleli 5,7–9,7 % (dopo #390: 5,1–8,8 %); km di
  fiume +10–15 %; sbocchi invariati; laghi, villaggi, mulini invariati; rocche spostate 1–3.
- Limite: provato a ω più alti (1,6–1,9) e λ più lunghe: le anse si chiudono ad anello, raddoppiano i corsi vicini e le
  pieghe; il guadagno visibile viene dalla deriva.

## ACQUE: fiumi che toccano i laghi, rotte solo sull'acqua (01/12/2026) — fatto, misurato, da provare

Segnalazioni dell'utente (Carta): fiumi fra laghi che finiscono a decine o centinaia di metri dalla riva, a trattini o senza
toccare nessuno dei due specchi; una rotta di traghetto che scende per 2 km su terra da un laghetto a monte.
- **Capi nell'acqua** (`spezzaNeiLaghi`): il corso tagliato in un lago finiva all'ultimo punto fuori (a 30–50 m dall'acqua
  delle Scene) e ripartiva dal primo fuori; ora entra di due punti nel lago e riparte da tre punti dentro. I laghi della Carta
  contano come acqua solo sotto il pelo (`inLago`: 0,2 m sotto, prima fino a 0,5 m sopra).
- **Rotte sulla griglia fine** (`rottaFine` in strade.js): la rotta delle celle di 1 km passava sulla terra (20 tratte di lago
  su 35 in 4 semi, fino a 5 km); un laghetto fine che tocca in diagonale una cella del lago diventava lo stesso specchio. Ogni
  tratta di lago si ricalcola fra l'acqua davanti ai due pontili sulla griglia del terreno base (Dijkstra a 8 direzioni, niente
  diagonali a cavallo di un capo), accorciata a vista con acqua sui quattro nodi attorno; senza acqua che li unisca la tratta
  non c'è (`statistiche.traghetti.senzaAcqua`).
- Verifica in Node su 10 semi: capi di corso a più di 20 m da acqua o da un altro corso (foci, e partenze dopo un lago via
  `registraRipartenze`) da 160–223 per seme a 0; tratti di rotta su terra (oltre 30 m) da 20 tratte su 35 a 0. Tratte tolte
  0–3 per seme, nessun luogo irraggiungibile; villaggi invariati, rocche spostate 0–2.
- **Bordo esterno delle paludi** (segnalato dall'utente: contorno a gradini rettilinei di ~60 m con angoli retti, isole interne
  tonde): il margine seguiva la griglia di 62,5 m (`pesoPalude` interpolato fra celle 0/1, e il rumore del margine poteva solo
  ritirarlo) e gli specchi erano quadrati di 15,6 m tutti interi. Ora la distanza dalla riva si legge su coordinate piegate
  (`MARGINE_PALUDE.piega` 45 m), mediata su 5 punti a mezzo passo e spostata da un rumore di ±1,6 passi su 70 m, anche verso
  fuori; l'acqua di palude arriva fino a peso 0,05 (`livelloPalude`); al margine acqua.js disegna celle di 7,8 m e ai vertici
  asciutti lo specchio scende sotto il terreno (la riva è dove lo incontra). Misura sul bordo esterno delle 3 paludi più grandi
  (tratto entro 1,5 m da una retta): caso peggiore da 96 a 32 m (48213); gli altri 32 m prima e dopo (curve dolci, raggio ≥ 85 m).

## ACQUE: rapide con sbuffi invece della schiuma a ghirigori (01/12/2026) — fatto, da provare

Decisione dell'utente: la schiuma animata delle rapide (#387, texture bianca a ghirigori nello shader) compariva anche
sull'acqua calma alle confluenze (il pelo dell'affluente scende a quello del fiume in pochi metri) e non piace. Tolta
(`aRapida`, `ACQUA_SCHIUMA`). Dove il pelo scende davvero (oltre `CASCATE.torrente` 5 %, misurato su almeno 30 m) ci sono
sbuffi come alle cascate, uno ogni 10 m di caduta, più piccoli e con meno punti dove la pendenza è bassa (pieni al 30 %).
Anche la schiarita bianca delle cascate misura la pendenza su almeno 15 m (prima fra punti a 2,5 m: si accendeva sul salto
della confluenza). Solo `js/3d/acqua.js`; lo shader dell'acqua torna più leggero (niente calcolo per pixel della schiuma).
- **Riva dei fiumi** (segnalato dall'utente: «il bordo sfumato sembra aria che si spande nel sottobosco»): i vertici di bordo
  del nastro (`FIUME_SCENA.alfa` era 0 ai bordi, e `sollevaSuTerreno` li alzava sul pendio della sponda) restano al pelo,
  opachi, e finiscono sotto la sponda: la riva è dove il terreno incontra l'acqua. La larghezza dei bordi varia di ±12 % su
  9–23 m (`FIUME_SCENA.riva`) per piccole ondulazioni dove la sponda è bassa.

## ACQUE: piano B dei fiumi — spline, anse a gruppi, affluenti che confluiscono (01/12/2026) — fatto, misurato, da provare

Dopo quattro tentativi sulle anse (screenshot dell'utente alla partenza del seme 570549: anse a omega quasi chiuse in serie
sul fiume grande; affluente di 3–4 m a zig-zag di segmenti dritti con angoli vivi, parallelo al fiume a 50–100 m; «pieghe»
del terreno alla foce), approccio concordato con il cardine (piano B; la migrazione Howard–Knutson è rimandata).
- **Spline** (`splineCorso`, `SPLINE_CORSI.passo` 20 m): ogni corso è una Catmull-Rom centripeta per i suoi punti (capi e
  confluenze fissi). Prima nastro e alveo seguivano la polilinea (griglia di 62,5 m, punti d'ansa a λ/8: fino a 75° fra un
  segmento e l'altro).
- **Anse** (`MEANDRI`): ω al più 1,2 (`omegaMax`), λ mai sotto 12,5 larghezze (`minLarghezze`), anse a gruppi (`gruppi`:
  inviluppo su ~4,5 km, tratti quasi dritti fra i gruppi), punti a λ/20. I corsi sotto `MEANDRI.bacino` restano senza anse.
- **Affluenti** (`confluisci`, `CONFLUENZE`): una coda che corre entro 150 m dal ricevente, parallela, per oltre 300 m entra
  all'inizio di quel tratto (curva di Bézier fino al punto del ricevente più vicino, che diventa la confluenza).
- Misure (4 semi, main → ramo): sinuosità su 2 km dei fiumi grandi p95 2,33–2,39 → 1,52–1,62, medi p95 1,63–1,67 → 1,47–1,52,
  piccoli p50 1,07–1,08 (p95 1,19–1,30, invariata); λ/larghezza p5 8,0–8,1 → 10,8–11,3; angolo fra segmenti consecutivi dei
  corsi piccoli p99 19–20° → 5,5–6,4° (massimo 20–35°, alle giunzioni); code d'affluente parallele oltre 300 m 1–7 → 0–2 per
  seme; corsi entro 30 m 0; paralleli entro 150 m 0,0–0,3 %; capi scollegati e rotte su terra 0. Rocche, villaggi, laghi
  invariati. Costo: punti dei corsi ×3 (~80 mila per mondo); 4 blocchi 410 → 495 ms (+20 %), preparazione dei fiumi
  90 → 215 ms una volta per mondo.
- **Anse più rade** (decisione dell'utente dopo lo screenshot dei fondovalle «a riccioli fitti»): anse sinusoidali solo da
  `MEANDRI.anseDa` 1000 km² di bacino, λ almeno 600 m (e 12,5 larghezze), ω dimezzato (0,75, al più 0,6), gruppi più radi
  (soglia 0,55–0,8 su 5 km); deriva più lenta (3 onde). **Nessun ritorno** (`ritorni`, `MEANDRI.ritorno`): dove l'asse
  spostato o le anse tornerebbero a meno di 3 larghezze dal corso stesso (oltre π·3 larghezze di cammino), lì deriva e anse
  si annullano. Misure (4 semi, main → #399 prima → ora): anse per 10 km grandi 11,6–13,3 → 7,2–8,8 → 4,1–5,0, medi
  6,8–9,5 → 5,1–6,5 → 4,6–5,3 (deriva e flessi del tracciato), piccoli 2,4–2,9 (invariati); sinuosità p50/p95 grandi
  1,35–1,48/2,34–2,55 → 1,06–1,07/1,22–1,26, medi 1,15–1,21/1,67–2,10 → 1,06–1,07/1,23–1,27; corsi che tornano su sé
  stessi 9–12 per seme → 0 (10 semi); corsi entro 30 m 0.

## ACQUE: isole dei laghi fini servite, corsi che si fermano alla riva (01/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente (570549, villaggio su un'isola in un lago grande, zona innevata, 65500,6189): sulla Carta lontana
una riga sembrava collegarlo, da vicino niente strada, pontile né rotta; e un fiume corto disegnato per ~1 km sul lago.
- **Isole fini** (`isoleFini` in strade.js): le terre separate si cercavano sulle celle di 1 km, dove un lago fine è terra.
  Ora, dopo le rotte, sulla griglia del terreno base: per ogni pezzo di terra con rocche o siti (non capanne) che nessuna
  tratta tocca, una tratta dalla sua riva alla riva più vicina (per acqua) di una terra servita, con la rotta sulla griglia
  fine (`rottaFine`). Traghetto se sull'isola c'è un villaggio o una rocca, barcaiolo per i soli siti speciali.
  `verificaAccessi` conta i luoghi rimasti su isole fini scoperte (`statistiche.traghetti.isoleScoperte`).
- **Corsi alla riva** (`spezzaNeiLaghi`, `RIVA_CORSI`): il taglio nei laghi della Carta torna alla soglia di prima (fino a
  0,5 m sopra il pelo: con 0,2 m sotto, le sponde basse dentro il lago spezzavano il corso a trattini sull'acqua); il capo non
  entra più di 2–3 punti nel lago ma si ferma 15 m dopo il primo punto con il pelo sopra il terreno (cammino ogni 10 m).
- Misure su 10 semi: isole fini scoperte 0 (in 570549 2 isole servite con una tratta nuova; negli altri nessuna); accessi ok
  su 10; rotte di lago su terra 0; capi scollegati 0 su 8 semi, 1 inizio a 30 m in 2 semi. Corsi disegnati sull'acqua dei
  laghi (oltre 40 m dal capo) da 41–51 km a ~10 km per mondo (il resto è l'alveo scavato sotto il pelo di un lago accanto).
- **Pelo piano delle paludi** (segnalato dall'utente: «terra azzurra» a gradoni al margine, facce d'acqua inclinate):
  acqua.js disegna le celle di margine piane al pelo (prima i vertici asciutti scendevano sotto il terreno e facevano
  scarpate d'acqua visibili); `livelloPalude` dà il pelo anche sulla conca fuori dal margine irregolare, così dove il fondo
  resta sotto il pelo c'è acqua e la riva è dove il terreno vero sale sopra. Misure sulla palude più grande (570549, 48213,
  79190): celle inclinate visibili 1342 e 339 → 0 (0 in 79190); dislivello in una cella 3,6 e 1,6 m → 0; orli sospesi (acqua
  sopra un terreno più basso di oltre 0,15 m) 0 prima per le scarpate, ora 644 / 8 / 0: in 570549 quasi tutti (596) lungo un
  fiume che attraversa la palude 1,25 m sotto il suo pelo. Resta da fare: il fiume che attraversa una palude deve scorrere
  alla quota della palude.
- **Fiumi sulla Carta a ogni zoom**: la Carta disegna sempre i corsi fini (`carta.fiumi`), tagliati alla riva; la riga sul
  lago di 570549 era una strada (#402 di MONDO). Il fiume per km sull'acqua di un lago lungo e stretto era la deriva della #395
  che spostava il corso dentro un lago di sbarramento: corretto nella #399.
- **Mai dentro un lago** (segnalato dall'utente: un fiume che corre per km sull'acqua lungo la riva di un lago lungo e
  stretto): deriva e anse spostavano il corso di lato fin dentro un lago di sbarramento vicino (5,7 km nel seme 570549, terreno
  2,6–10 m sotto il pelo). Ora lo spostamento si riduce dove cadrebbe in un lago (`livelloLago`), come per versanti e altri corsi.
- **Cappi tagliati** (`tagliaCappi`): un corso che torna a meno di 3 larghezze da sé stesso anche senza anse (forcine del
  riempimento sulle zone piatte vicino ai laghi: 2 corsi in 48213) va dritto fra i due punti vicini, come un meandro tagliato,
  se in mezzo non c'è un capo di un altro corso. Corsi che tornano su sé stessi: 0 su 10 semi.

## ACQUE: il fiume che attraversa una palude scorre al suo pelo (01/12/2026) — fatto, misurato, da provare

Seguito della voce precedente («resta da fare»). Il letto dei tratti nella Scena (`polilinea`, e il percorso cercato di
`raffina`) seguiva il terreno colmato della palude: pelo 0,8 m sotto il fondo, 1,2–1,3 m sotto lo specchio, e i quadri
d'acqua della palude restavano sospesi sopra l'alveo lungo tutte le rive del fiume.
- `alPeloPalude`: dove `livelloPalude` c'è, il letto grezzo è «pelo della palude − profondità» (anche sui dossi delle
  chiazze, che altrimenti abbassavano il letto di ~0,2 m con `lettoMonotono`). A monte dell'ingresso, dove il margine più
  basso fermerebbe il letto (non risale), il letto grezzo sale fino al pelo della palude a valle. All'uscita il letto scende
  come prima. Punti fissi (sorgenti, confluenze, foci) e tracciati invariati.
- Misure sulla palude più grande (orli sospesi: vertice d'acqua oltre 0,15 m sopra il terreno dove la palude non c'è, con il
  fiume sotto lo specchio): 570549 195 → 0 (2 fuori conca restano), 31337 230 → 0 (17 fuori conca → 0), 12345 52 → 0
  (6 fuori conca → 0); 48213 e 79190 0 prima e dopo (nessun fiume nella palude). Restano i quadri di palude sopra l'alveo
  con il fiume allo stesso pelo (entro 0,15 m), che non si vedono. Punti fissi (posizione e letto) identici a main su
  570549, 48213, 79190. Punti rialzati a monte dell'ingresso: 37–71 per mondo; in 2–3 il terreno grezzo resta fino a 0,8 m
  sotto il pelo, e lì la sponda imposta da `scavaFiumiAlveo` fa un argine basso.

## ACQUE: nella palude il fiume è palude (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente dopo la voce precedente: con il fiume al pelo, il nastro del fiume (altro materiale e colore, a scalini
dove l'acqua della palude si interrompeva sulle celle dell'alveo) disegnava il corso dentro la palude. Scelta dell'utente: il
fiume si indovina solo dalla striscia libera da canne e isolotti.
- `generaScena`: sui vertici d'alveo con il pelo del fiume entro `FIUME_PALUDE.pelo` (0,15 m) sotto quello della palude,
  l'acqua è della palude (`palude` al suo livello, `fiume` NaN): lo specchio è continuo; niente sassi d'alveo (vegetazione.js
  li mette dove c'è `fiume`), e la vegetazione della palude resta fuori dal canale (acqua più fonda di `palude.fonda`).
- `tracciatiFiumi(…, palude = true)` (solo il blocco; orizzonte e villaggi come prima): il nastro si ferma dove la palude lo
  copre; il primo e l'ultimo punto coperti restano `FIUME_PALUDE.sotto` (0,3 m) sotto lo specchio, così il nastro entra
  sotto l'acqua della palude invece di lasciare un tratto d'alveo asciutto.
- Misure (blocco sulla palude più grande): nastro dentro la palude 570549 1119 → 57 m, 31337 1486 → 70 m, 12345 646 → 132 m
  (solo spezzoni d'ingresso e uscita di 11–18 m che scendono sotto lo specchio); vertici d'alveo sotto il pelo scoperti 0
  prima e dopo; orli sospesi 570549 197 → 11, 31337 247 → 12 (fiume allo stesso pelo, agli ingressi; 2 fuori conca).

## ACQUE: sponde del fiume sotto lo specchio della palude (01/12/2026) — fatto, misurato, da provare

Segnalato dall'utente dopo la voce precedente (31337, 4961,62875): «sembrano stati costruiti pezzi di terreno sotto il fiume».
Con il fiume portato al pelo della palude, le sponde imposte da `scavaFiumiAlveo` (fino a 0,8 m sopra il pelo) e gli argini
emergevano dallo specchio come due strisce di terra lungo il corso, e il canale coperto sembrava un nastro rialzato.
Sezione in quel punto: palude 134,69, sponde a ±8 m 135,45 → ora 134,49–134,61 (sotto lo specchio), alveo 134,10.
- `scavaFiumiAlveo`: dove il punto è in una palude con il pelo entro `FIUME_PALUDE.pelo` da quello del fiume, la sponda non
  sale sopra il terreno della palude (al più scende a metà alveo) e niente argine.
- Misure (blocco sulla palude più grande; vertici di terra sopra lo specchio entro 30 m da un alveo; prima della #406 →
  main → ora): 570549 656 → 784 → 635, 31337 643 → 838 → 656, 12345 547 → 595 → 584. Nastro nella palude e orli
  invariati rispetto alla voce precedente.

## ACQUE: senso dell'acqua — riflesso, luccichii, corrente, trasparenza (02/12/2026) — fatto, anteprima approvata, da provare

Richiesta dell'utente: il fiume «sembra a densità di materiale pieno, non acqua»; «spingere di più sul riflesso e la
trasparenza, con un azzurro meno accentuato». Anteprima (due immagini a confronto, 570549 34400,31860) approvata.
- **Tutta l'acqua** (laghi, mare, fiumi, anche sull'orizzonte; `FLUSSO_FIUMI` in acqua.js): riflesso del cielo con Fresnel
  (`riflessoMin` + `riflesso`·Fresnel^`potenza`) verso il colore della nebbia smorzato e con un tetto (all'alba la nebbia è
  chiarissima: la causa dell'acqua «neve»), e luccichii del sole (speculare stretto sulla luce direzionale). Prima il riflesso
  era al più 0,12 e senza luccichii.
- **Fiumi del blocco** (`ACQUA_TRASPARENTE`): trasparenza per vertice (0,45 alla riva, 0,76 al centro guardando dall'alto; di
  taglio torna piena), corrente (attributo `flusso`: increspature che scorrono a valle, più veloci dove il pelo scende),
  colore più scuro e verde (`FIUME_SCENA.tinta` #3d5752, torrenti #5d776f). Laghi e mare restano opachi (il fondo dava bande).

## ACQUE: i corsi nascono sulle colline, non in pianura (02/12/2026) — fatto, misurato, da provare

Segnalato dall'utente: «come fa un fiume a nascere praticamente nel piano dal nulla e non viene già dalle colline lontane
qualche km?». Causa: un corso si disegna da 20 km² di bacino (`FIUMI_FINI.bacino`); in pianura quella soglia si raggiunge km
lontano dai rilievi da cui l'acqua arriva. Proposta approvata dall'utente: risalire le teste.
- `FIUMI_FINI.testa` (3 km²): da ogni testa di un corso si risale il ramo col bacino maggiore finché il bacino supera 3 km²
  (niente rami nuovi, mai dentro mare e laghi). Larghezza dal bacino: `semilarghezza.min` 1,2 → 0,4 m (il corso cresce
  scendendo); `SORGENTI` più corte (300 m, da 0,35 della larghezza) perché il corso nasce già stretto.
- `carta.bacinoCorsi` (= 20): sotto questo bacino un punto è una testa. `luoghi.js` (indice dei fiumi delle rocche) e
  `siti.js` (corso dei mulini) non contano le teste: rocche e luoghi identici a prima (48213: 33 su 33 nello stesso punto; senza
  il filtro 9 rocche cambiavano posto), mulini solo su corsi veri.
- Misure (570549, 48213): corsi 248/326 → 263/338, km 958/1072 → 1452/1630; rilievo entro 1 km sopra la sorgente (mediana)
  53/54 → 155/131 m; sorgenti in piano (meno di 15 m) 6/9 → 0/2. Verifiche del mondo ok (79190: il KO dei crinali c'è già in
  main). Generazione +0–5 %. Siti −9/−2 (non sulle teste).

## Rocche più ampie, edifici lungo le mura, palazzo più ricco (04/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (rocca di Wilfield): edifici ammassati, un edificio addossato con il tetto che entrava nella cinta.
- **Cinta +25 %** (`LUOGHI.classi.*.raggio` in luoghi.js): minore 22–34 m, casata 29–42, maggiore 35–51, città 40–56;
  `forma.cala` 5 → 6,5 m, altrimenti sulle cime strette la cinta non cresce. Verifica dei luoghi e dei siti ok su 8 semi;
  raggio mediano della rocca ~31 → ~38 m. `VERSIONE_GENERATORE` `+rocche-ampie-1`.
- **Edifici in fila lungo le mura** (rocca3d.js, `addossa`): sala d'armi, armeria, cucina, cantina e scuderia stanno col
  lato lungo contro la cinta, a filo del muro, dai lati più lunghi, a 1,5 m l'uno dall'altro, con 1,5 m liberi davanti
  alla porta. Tetto **a una falda** (`tettoUnaFalda`, edifici3d.js): colmo contro il muro, sotto il cammino di ronda, falda
  verso il cortile, nessuno sporto dietro. Il difetto segnalato (gronda dietro più lunga dello stacco di 0,3 m dal muro:
  il tetto entrava nella cinta) non può più succedere. Chi non ci sta va libero nel cortile come prima.
- **Palazzo** contro il muro più lontano dalla porta (retro a 1,2 m), facciata verso il cortile; per ogni misura prima
  contro il muro e poi libero, così non si rimpicciolisce per stare al muro. **Cappella** libera vicino al palazzo
  (decisione dell'utente); colombaia, giardino, orto e pozzo come prima: il centro del cortile resta libero.
- **Palazzo più sfarzoso** (`palazzo` in edifici3d.js): tetto a padiglione; scalinata in asse con i gradini di fronte al
  portale del piano nobile (pianerottolo, ~15 gradini, parapetti pieni, pilastrini); loggia a pilastri su metà del piano
  terra con terrazza e parapetto; torretta tonda con tetto a cono su uno spigolo; marcapiani e cornice di gronda anche
  sui fianchi; stemma sopra il portale con il drappo della casata (`r.stemma` → `creaStendardi`).

## Case del borgo contro la cinta a una falda (04/12/2026) — fatto, misurato, da provare

Contesto: richiesta del cardine di applicare a borghi e villaggi il criterio di «spazio intorno» delle rocche.
- **Villaggi: non toccati.** Misure in Node sul seme 570549, con la catena completa del lavoratore e il tracciato fine:
  - frazioni 1/8/10 case (min/mediana/max), villaggi 12/18/23;
  - distanza dalla casa più vicina 2,7 / 5,1–5,7 / 11–14 m (p10/mediana/p90);
  - copertura del nucleo dell'8 %.

  Non sono ammassati.
- **Borghi:** fitti per scelta dentro le mura (lotti a contatto), e restano così. Il difetto era quello della rocca di
  Wilfield: i lotti stanno a 0,3 m dalla faccia interna della cinta e lo sporto del tetto (0,3–0,95 m secondo il clima,
  più 0,45 m di graticcio) entrava nel muro.
  - Ora le case e gli edifici del mestiere (non la chiesa) col retro entro `MURA_ADDOSSA` = 1,5 m dalla cinta hanno il
    tetto a una falda verso la strada, senza graticcio. Il colmo sta sotto il cammino di ronda (quota del terreno + H − 0,6).
  - `kit.casa` accetta `addossato` e `colmoMax`, come `kit.edificio`.
  - Le misure del borgo le contano in `caseMura`.
- **Misure** (headless, borgo di Wilfield, maggiore, 148 lotti):
  - prima: 30 retro entro 1,5 m dal muro, 28 entro 1 m, il più vicino a 0,31 m;
  - dopo: 26 case addossate (alcune scelte casuali cambiano dopo la prima casa a una falda);
  - triangoli del borgo da 223,6k a 212,5k, oggetti 44 invariati.
- **Resta aperto:** 26 case hanno un fianco entro 1,5 m dalla cinta, quasi tutte agli angoli dell'anello. Lì la gronda
  laterale (0,2–0,4 m) può ancora toccare il muro, ma non è stato misurato caso per caso.

## Case d'angolo del borgo: gronda laterale contro la cinta (04/12/2026) — fatto, misurato, da provare

È il seguito della sezione precedente, chiesto dal cardine: misurare caso per caso e correggere solo dove la gronda tocca.
- Per le case e gli edifici (non la chiesa) con un fianco entro `MURA_ADDOSSA` = 1,5 m dalla cinta, `controMura`
  passa al kit `fianco: { libero, cima }`:
  - `libero`: la distanza del fianco dalla faccia interna;
  - `cima`: la quota del terreno lungo quel fianco + H.
- In `tetto` e `tettoUnaFalda`, `fiancoLibero` accorcia lo sporto laterale fino a `libero` − 0,08 m (minimo 0,04 m) solo
  se la gronda arriva al muro. Non si accorcia se lo sporto passa a lato del muro, o se la gronda più bassa sta sopra
  i merli (`cima` + 1,2). Il conteggio è in `misure.fianchiMura` (vicini, corretti).
- **Misure** (headless):
  - borgo di Wilfield: 26 fianchi vicini, 3 gronde accorciate;
  - città (seme 570549, luogo 5): 38 fianchi vicini, 4 gronde accorciate;
  - Wilfield ha gli stessi triangoli di prima (212,5k) e gli stessi 44 oggetti. Le scelte casuali non cambiano, perciò
    la pianta resta identica.

## Partite sicure: il salvataggio conserva il suo mondo (04/12/2026) — passi 1, 2 e 2b fatti, da provare

Decisione dell'utente: il generatore si congela dopo G5 e una Storia lunga deve poter continuare dopo un aggiornamento
del gioco senza che il mondo le cambi sotto i piedi. Il problema, misurato in Node (seme 570549, Carta completa con tre
versioni del generatore): i salvataggi indicano i luoghi con l'id, che è la **posizione nell'elenco** (`carta.luoghi[k]`,
`carta.siti[k]`), e gli id slittano in silenzio.
- Fra due versioni consecutive (una capanna in meno): 819 siti su 2028 cambiano id e 1890 cambiano nome (i nomi si danno
  in ordine). Rocche invariate.
- Dopo due giorni di correzioni: 4 rocche si scambiano l'id (stessa posizione, quindi la cronaca le attribuisce alla
  casata sbagliata); dei 494 siti che non sono capanne solo 18 tengono l'id giusto; 120 villaggi su 295 si spostano di
  più di 200 m.
- A parità di Carta, la Scena calcolata col codice di due giorni prima cambia poco: identica in 2 punti su 4, negli
  altri lo 0,1–0,4 % dei vertici di più di 0,5 m (ritocchi locali di fiumi e paludi). La volatilità sta nella Carta.
- Carta completa: 47 MB, 24 MB in gzip (0,85 s per comprimere, 0,2 s per decomprimere); senza cache si genera in 55–70 s.

Piano approvato (un passo per PR):
1. **Firma del mondo nel salvataggio** (fatto): `firmaMondo` (`js/mondo/generatore.js`) scrive in `blob.generatore` la
   `VERSIONE_GENERATORE` (con la regione e `VERSIONE_REALE` nella modalità reale), il seme e la posizione di luoghi
   (`[id, tipo, x, z, nome, classe]`) e siti tranne le capanne (`[id, tipo, x, z]`), ~15 kB. Si riscrive la firma di
   nascita anche dopo un aggiornamento (in `ultima` la versione con cui si gioca ora). Le partite di prima prendono la
   firma del mondo in uso al primo salvataggio.
2. **La Carta si conserva in IndexedDB** (fatto): archivio «mondi» del database «knightdawn» (versione 2), chiave =
   identità della partita, `{ pacco, seme, regione, versione, creato }`. Il pacco (`impacchettaCarta` /
   `spacchettaCarta`, `js/mondo/generatore.js`) tiene la Carta così com'è: struttura in JSON con segni per array
   tipizzati, riferimenti condivisi, Map, Infinity e undefined; buffer in fondo; gzip con CompressionStream. Misure
   (Node, seme 570549): 24,2 MB; 1,5 s per impacchettare (una volta, alla nascita del mondo, nel Worker), 0,5–0,65 s per
   rileggere; Carta riletta identica (`tools/verifica_mondi.js`). Nel browser headless la ripresa di una Storia dal
   mondo salvato, con la cache vuota, è pronta in 10 s contro 62–64 s della generazione.
   Ordine nel Worker: mondo della partita → per una partita di prima, Carta della cache con la versione della sua
   firma → cache di oggi → generazione (e il mondo si conserva). Vale per Storia, Libera e mondo reale; non per
   `?prova` e `?visita`. All'avvio si tolgono i mondi delle partite che nessuno slot (né copia di riserva) usa più e si
   chiede al browser di non sfrattare i dati (`navigator.storage.persist`). Se il mondo non si può conservare (spazio)
   o la partita è nata con un altro generatore e il suo mondo non c'è più, per ora solo un avviso in console: il passo
   3 aggiunge il riaggancio e l'avviso al giocatore.
   **Passo 2b** (fatto): **casate col mondo** — `generaCasate` (`js/mondo/fazioni.js`) è diviso in `datiCasate` (casate,
   unioni, alleanze, relazioni, città, ordini, territorio: dati puri, ~35 kB) e `costruisciCasate` (indici e domande);
   il Worker mette i dati in `carta.casate` prima di conservare il mondo e il gioco li ricostruisce da lì, così un
   ritocco a `fazioni.js` non ridistribuisce le casate di una partita in corso (vale finché `costruisciCasate` legge i
   dati di prima: regola del passo 4). Verificato: stesso risultato di prima su 10 semi (tutte le domande), verifiche
   di fazioni (30 semi) e cronaca invariate. Il contesto della cronaca (`preparaContestoCronaca`) e il suo stato
   iniziale restano calcolati dal codice; lo stato si salva già col salvataggio dalla prima volta.
   **File «col mondo»** (fatto): nel menu, accanto a «Salva con nome…» (file piccolo, come prima), «Salva col mondo…»
   scrive un `.kdw` (~24 MB: 'KDP1', JSON con la riga dello slot e i dati del mondo, poi il pacco). «Carica una partita
   da file…» accetta anche il `.kdw`: il mondo entra nell'archivio sotto l'identità della partita, che riparte su quel
   mondo anche in un altro browser (headless: browser pulito, pronta in 26 s, stessa partita).
3. Riaggancio dei riferimenti (tipo e posizione, con la firma) quando il mondo manca o la versione non torna, con avviso.
4. Regola: dopo il congelamento il generatore cambia solo per i mondi nuovi; il codice deve accettare Carte vecchie
   (i campi nuovi si calcolano sulla Carta salvata senza spostare nulla), con una verifica in Node.
   Prova del 06/12/2026 (Storia sul seme 570549 col codice di prima della #532, ripresa col codice di oggi): ripresa in
   15 s senza errori, mondo conservato con la versione `…rampa-tratto-1`. Diverse solo le rampe lungo le mura: le 25 del
   mondo restano negli stessi posti, ma col disegno di prima (159 tratti e 134 ripiani d'angolo, con le lastre a ventaglio
   e i parapetti sfalsati) invece del nastro continuo della #532.

## Fascia al piede di rovine, pontili, maestà e fienili (`?suolo=prova`, 04/12/2026) — fatto, misurato, da provare

Richiesta del cardine, insieme al contatto oggetti–terreno di VEGETAZIONE. Edifici del kit, mura e villaggi la fascia ce
l'hanno già (`piede()`, `creaPiedeMura`, terra battuta). Restavano senza:
- **rovine** (`rovine3d.js`): `muroRotto` e `monconeTorre` registrano in `pezzi.linee` le due facce di ogni muro, quella
  sulla linea e quella a `spessore`. Un `creaPiedeMura` per sito, con l'ambiente del luogo. Vale anche per cinta e corpo
  crollato dei luoghi abbandonati.
- **pontili** (`approdi3d.js`): fascia attorno al capo a terra, dallo scivolo a 0,4 m oltre la riva; niente sotto il pelo
  dell'acqua.
- **maestà dei crocevia** (`cartelli3d.js`): attorno alla base, 0,5–0,9 m; un solo `creaPiedeMura` per tutte le maestà
  del blocco.
- **fienile su pali** del kit (`tettoia`): `piede()` con `consuma: false`, così i numeri del kit non cambiano.

Tutto dietro `SUOLO_PROVA` (terrain.js, riesportata da edifici3d.js; `?suolo=prova`). Senza il parametro non cambia nulla. Tavullia resta com'è
(scena di prova).

Misure headless (seme 570549, `&visita`), senza → con `&suolo=prova`, nessun errore:

| Punto | Chiamate (vista) | Triangoli (vista) |
|---|---|---|
| rovina di chiesa 75900,59900 | 65 → 67 | +3,3k |
| pontile 69651,79125 | 107 → 110 | +2,1k |
| maestà 81650,69972 | 134 → 136 | +4,4k |
| frazione con fienili 80878,71811 | 125 → 125 | +1,5k, nella mesh dei piedi che c'era già |

## Terreno vicino: variazione leggera del suolo entro 30 m (04/12/2026) — in prova con `&suolo=prova`

Segnalato dall'utente: sotto i piedi e sotto gli oggetti il terreno sembra una superficie liscia continua (colore cotto a
~1 m per pixel). Con `&suolo=prova` nell'indirizzo (senza: com'era), nel blocco cotto, solo entro 30 m (sfuma da 16 m)
e mai nella qualità bassa: variazione leggera in coordinate del mondo, rumori da 0,5 a 4 m, **nessuna forma né tessera
che si ripete** (correzione dell'utente). Terra nuda a chiazze nel prato (più sul ripido e attorno agli oggetti, da
`uPiede`), erba più folta e scura sul piano, più scuro vicino all'acqua, chiazze chiare e scure nella lettiera, terra più
scura all'orlo della roccia; la stessa variazione inclina appena la luce entro 14 m. Codice: `SUOLO_GRANA` in
`js/3d/terrain.js` (`GRANA`, `SUOLO_PROVA`). Il contatto degli oggetti e il manto d'erba vicino sono della sessione
vegetazione, con lo stesso parametro.
- Misura (headless, `?seme=570549&prova&punto=bosco`, senza → con): 380,7 → 377,0 ms per fotogramma (rendering
  software, differenza nel rumore), chiamate 101 = 101; nessun errore. I ms della GPU vanno letti sulla scheda vera (F3).
- Se nella prova non convince si toglie: è tutto dietro il parametro.

## Terreno vicino: contatto oggetti–terreno e oggetti minuti a terra (04/12/2026) — in prova con `&suolo=prova`

Richiesta dell'utente: il terreno sotto gli oggetti sembrava un piano liscio staccato da ciò che lo popola. Solo con
`&suolo=prova` (senza: com'era), nessuna chiamata di disegno in più (vegetazione3d.js `CONTATTO`, `MINUTI`; vegetazione.js
`V.minuti`; terrain.js `SUOLO_CONTATTO`):
- **Base nel colore del suolo**: sassi, massi, rupi, tronchi, cespugli, siepi, muretti, tronchi caduti, ciuffi d'erba,
  felci e ciottoli sfumano alla base verso il colore del suolo che hanno sotto (il vertex shader legge la texture cotta del
  blocco nel punto del vertice, con piede scuro e ombre finte), scurito e virato alla terra scura; fascia per tipo
  (quota dell'altezza dell'oggetto, con un massimo: tronchi ~0,6 m, metà inferiore dei ciuffi).
- **Rocce più affondate**: 0,3 dell'altezza della geometria nello shader invece di 0,15·s nella matrice (collisioni
  allineate).
- **Al suolo**: cerchio di lettiera (con muschio) ai piedi di alberi e arbusti, orlo di terra scura attorno a massi,
  affioramenti, rupi e muretti, a bordo frastagliato; texture `uContatto` del blocco (2048², RG) letta solo nella cottura.
- **Oggetti minuti** entro 45 m, istanze della mesh dei ciottoli (scala, rotazione e colore per forma): sassolini
  ovunque (di più sui sassosi e sulle strade), zolle nei prati e nei campi, rametti e foglie secche nel bosco; una cella
  ogni 0,75 m, densità a macchie di ~7 m (×0,2–1,8). Le radici accennate dei tronchi c'erano già (`piedeTronco`).
- Edifici e mura: hanno già il loro piede (edifici3d.js `piede`, `creaPiedeMura`): non si aggiunge una seconda fascia.

Misure (Node, raggio 45 m): bosco 59500,44500 2 669 minuti (sassolini 165, rametti 433, foglie 2 053), borgo
60014,73868 1 379 (zolle dei campi 898), prato 42500,53500 1 031, landa 34150,26450 1 899, pietraia 42660,65320 2 163
(sassolini); 4–15 ms di processore per il cerchio intero, a fasce come l'erba. Headless
(swiftshader, 1280×720, 8 direzioni, due giri), senza → con prova: bosco 81,9 → 81,9 chiamate, 810 → 845 mila
triangoli, 1 936 → 1 958 ms; borgo 123,8 → 123,8 chiamate, 599 → 611 mila triangoli, 1 425 → 1 550 ms (+9 %, in un
giro precedente +2 %: rumore della grafica software [Probabile]). Queste misure sono di prima della taratura finale delle
macchie: nel bosco ora ~900 minuti in più, ~20 triangoli l'uno (stima: ~+18 mila triangoli). I ms veri della GPU vanno
misurati sulla scheda (F4).

## Terreno vicino: erba corta a macchie entro 14 m (05/12/2026) — in prova con `&suolo=prova`

Punto 3 del terreno vicino: il piano del prato dove si guarda è coperto da ciuffi bassi e larghi (alti 0,28–0,45, larghi
1,2–1,7 volte un ciuffo normale), istanze in più della mesh dell'erba (vegetazione3d.js `CORTA`, vegetazione.js
`V.corta`): nessuna chiamata di disegno in più. Una cella ogni 0,5 m entro 14 m, dove c'è prato (`D.erba`), con densità a
macchie di ~4 m da piena a quasi nulla (0,06): fitta in una, rada o assente nell'altra; sfuma negli ultimi 4 m. La base
prende il colore del suolo come gli altri ciuffi (contatto).

Misure. Node, entro 14 m: prato 42500,53500 1 245 ciuffi, borgo 60014,73868 1 153, landa 34150,26450 430, bosco 59500,44500
379. Headless (swiftshader, 1280×720, 8 direzioni, due giri), main → punti 2 e 3 insieme:

| Punto | Chiamate | Triangoli | ms (swiftshader) |
|---|---|---|---|
| bosco 59500,44500 | 81,9 → 81,9 | 810 → 880 mila (+8,6 %) | 1 890 → 2 053 (+9 %) |
| borgo 60014,73868 | 123,8 → 123,8 | 599 → 661 mila (+10 %) | 1 423 → 1 742 (+22 %) |
| prato 42500,53500 | 86,5 → 86,5 | 886 → 960 mila (+8 %) | 1 736 → 2 214 (+27 %) |

Nella grafica software il costo segue i pixel: l'erba corta copre gran parte del primo piano. Sulla scheda vera va
misurato con F4 (gruppo «veg. erba»); se pesa, si riduce `CORTA.raggio` (14 → 10 m: circa metà dei ciuffi) o la densità.

## Terreno lontano: meno macchie, ombreggiatura dalla forma (05/12/2026) — in prova con `&suolo=prova`

Richiesta dell'utente (campo aperto): «stonano le texture a macchia in lontananza: nel chiaro/giallo troppe macchie più
scure e nel verde idem. Meglio diminuirle e prediligere ombreggiature coerenti col terreno, più nette». Solo con
`&suolo=prova` (`MACCHIE` in `js/3d/terrain.js`):
- macchie di colore cotte (ottave del dettaglio, terra nuda a 8–32 m, chiazze ocra e cupe a 4–16 m, luminosità a 4 m)
  al 40 % (`MACCHIE.macchie`), anche negli anelli dell'orizzonte; la variazione fine entro 30 m resta;
- esposizione: il pendio al sole schiarisce e quello in ombra scurisce rispetto al piano (`MACCHIE.esposizione`; il
  piano non cambia a nessuna ora), nel blocco e negli anelli;
- fondovalle fino al 16 % più scuri, da quanto il punto sta sotto la media dei dintorni su 40 m (calcolato al caricamento
  nel colore per vertice: nessun costo per pixel; sfuma al bordo del blocco).
- Misura (headless, rendering software, ms per fotogramma; il confronto che isola questo lavoro è `main` con
  `&suolo=prova` → ramo con `&suolo=prova`): partenza 362 → 354–370, bosco 459 → 436: nella variabilità della misura.
  Togliere ottave non fa guadagnare ms per fotogramma: il colore è cotto una volta al caricamento (blocco e anelli).
  Il rallentamento di `&suolo=prova` rispetto a senza (partenza 303 → 354–370, bosco 398 → 436) viene dalla prova del
  contatto e del manto d'erba, già in main.

## Luogo di culto garantito e rocca percorribile (05/12/2026) — fatto, misurato, da provare

Segnalazioni dell'utente: per l'investitura non trovava né la chiesa nel borgo né la cappella nella rocca. Nella rocca
gli edifici erano incastrati, alcune porte irraggiungibili e la scalinata del palazzo non si saliva. Ha chiesto anche
una cinta più ampia e il giardino solo nelle città.

- **Cappella** (`rocca3d.js`):
  - si colloca subito dopo il palazzo, prima di giardino e pertinenze;
  - si prova nell'ordine: libera vicino al palazzo, lungo le mura, contro il muro interno, libera nel cortile;
  - se non entra, più piccola (85 %, 70 %, 58 %, a un piano).
- **Chiesa del borgo** (`borgo3d.js`):
  - i borghi minori e di casata hanno una chiesetta con le misure della pieve (`CHIESETTA` = `VILLAGGI.pieve`), sulla
    piazza o lungo la via;
  - senza posto, la prima piazzola libera rivolta alla strada più vicina, anche ridotta (`CHIESETTA_RIDOTTA`).
- **Passaggi** (`PASSAGGI`):
  - 2,5 m liberi fra due edifici;
  - una fascia libera di 4 m davanti a ogni porta (lotti `fascia`, contro cui basta non toccare);
  - 8 m liberi davanti al piede della scalinata del palazzo (lunga `SCALINATA` = 6,6 m);
  - fila lungo le mura a 2,6 m.
- **Scalinata salibile** (`edifici3d.js`, palazzo): il kit restituisce `rampe` e la `quotaSuolo` della rocca segue i
  gradini (pianerottolo, poi la discesa). Collidono solo i parapetti, non più un blocco unico.
- **Cinta +22 %** (`luoghi.js`, raggi per classe; `VERSIONE_GENERATORE` `+rocche-ampie-2`); giardino solo nelle città.
- **Verifica** (Node, 30 semi, banco di prova nello scratchpad: rocche e borghi costruiti in Node con un canvas finto).
  La percorribilità usa una griglia di 0,3 m, il raggio del cavaliere di 0,4 m e le collisioni della rocca, esposte in
  `ostacoli`. La visita parte dalla porta della rocca.

| | prima | dopo |
|---|---|---|
| partenze con cappella o chiesa | 26 / 30 | 30 / 30 |
| rocche con cappella (838) | 763 | 838 |
| borghi minori e di casata con chiesa (650) | 0 | 648 (in 2 minori resta la cappella della rocca) |
| porte irraggiungibili / rocche con tutte le porte raggiungibili | 927 / 3 di 838 | 0 / 838 di 838 |
| raggio mediano della cinta: minore, casata, maggiore, città (m) | 36,0 / 42,7 / 50,7 / 57,8 | 42,6 / 51,5 / 59,0 / 68,8 |
| triangoli mediani della rocca (casata) · oggetti | 28,3k · 22 | 29,0k · 22 |
| scena a Wilfield (headless): chiamate · triangoli disegnati | 159 · 631k | 152 · 605k |

`verificaLuoghi` e `verificaSiti` sono ok sui 30 semi; il dislivello massimo delle rocche resta 10,6–12 m.

## Vessilli della casata, molti di più (05/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: molti più vessilli nei borghi (via principale, piazza, porte), nelle rocche (mura, torri,
palazzo) e fuori dalle mura (accanto alla porta, lungo l'ultimo tratto di strada), senza chiamate in più.

- **Dove**:
  - **rocca**: un'asta su una torre sì e una no; un drappo a metà di ogni tratto di mura lungo più di 14 m, sulla
    faccia esterna sopra la scarpa; un'asta sul colmo del palazzo;
  - **borgo**: un'asta su una torre sì e una no; un drappo a metà dei lati lunghi della cinta; un drappo sotto la
    gronda di una casa ogni tre lungo la via principale, di lato alla porta; 4–6 aste sul bordo della piazza; due aste
    fuori dalla porta, ai lati della rampa;
  - **strada d'arrivo** (`vessilliStrada`, rocca3d.js): aste alternate a 12, 27 e 42 m dalla porta (o dall'arrivo
    della rampa lungo le mura), sulle due strade principali.
- **Istanziati** (`creaStendardi`): un solo gruppo per rocca, borgo e strada. Contiene un'InstancedMesh per le aste,
  una per i vessilli e una per ciascuna delle due lunghezze di drappo (4,5 e 3 m).
- **Difetto trovato**: le casate si preparavano dopo la prima Scena, quindi il primo blocco (partenza, `visita`)
  nasceva senza stendardi. Ora `preparaCronaca` viene prima di `caricaScena`.
- **Misure**:
  - Node, seme 570549, 31 luoghi: vessilli per luogo da 4 a 36 di mediana (27–56), più quelli della strada;
  - headless, partenza: da 4 vessilli in 5 chiamate a 40 in 4 chiamate (59 istanze, 810 triangoli).

## Cartelli col nome vicino alla porta (05/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: la tavola col nome del borgo o della rocca va messa pochi metri prima della porta, a lato della
strada.
- `CARTELLI.ingresso`: rocca da 110 a 16 m, città da 160 a 18 m, contati dal capo della strada, cioè dalla porta del
  borgo (o dall'arrivo della rampa lungo le mura); `lato` da 5 a 4,6 m. Monasteri e villaggi non cambiano.
- Misura (seme 570549, tutte le tavole col nome di rocche e città, distanza dalla porta): mediana da 110 a 20 m,
  minimo da 72 a 10 m.

- Prova texture vere sulla pietra, 05/12/2026: scartata, resa pari al procedurale.

## ACQUE: gole meno regolari (05/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (570549, dall'alto): valle incisa dal fiume che «sembra uno scavo per un'autostrada»: larghezza
costante, pareti parallele alte uguali, fondo piatto uniforme. Cause misurate su una sezione (1992,17578): il rilievo fine
stava 65–73 m sotto la Carta levigata e il versante (`salita + dettaglio`) finiva sotto la sponda; il tetto «non sotto la
sponda» lo spianava in una lastra piatta larga fino a 160 m, con tutta la parete (40 m in 16–20 m) in fondo. E il profilo dei
versanti era lo stesso lungo tutto il corso. Ombreggiatura delle pareti (triangoli chiari/scuri): STRADE-TERRENO.
- `GOLE.fondoSale` (0,35): il fianco sale almeno del 35 % del suo profilo; il fondovalle non è più una lastra ma sale verso
  le pareti, che partono prima e più dolci.
- `GOLE` (scena.js, `parametriGole` per punto del tratto, in `conRiquadro`): larghezza della valle diversa sui due lati e
  lungo il corso (0,55–1,2 volte), pareti a gradoni a tratti (6–14 m), conoidi di detrito al piede (fino a 7 m), fondo che
  ondula di ±3 m lontano dalle sponde. Solo dove il versante entra nel terreno (il terreno vero resta il tetto).
- Misure (570549, tre gole più lunghe e profonde, sezioni ogni 30 m su 1,4 km): 1992,17578 fondo 52/67 → 39/46 m per lato,
  pendenza massima della parete 2,43 → 1,99 (più variabile: deviazione 0,77 → 1,17); 38499,78531 fondo 71/73 → 51/48 m,
  2,64 → 2,32 (deviazione 0,91 → 1,46); 104583,29348 (già stretta) fondo invariato, pendenza 1,48 → 1,79. Verifiche del mondo
  ok su 3 semi (79190: il KO dei crinali c'è già in main). Generazione di un blocco in gola +10–20 % (98–126 ms).
- Non fatto: anse più strette nelle gole (il corso in gola segue la valle del rilievo fine; cambiarlo sposterebbe le valli).

## ACQUE: pozza larga e gola d'uscita sotto le cascate (18/12/2026) — fatto, da provare

Difetto del gradino (#687), trovato con la segnalazione dei laghi chiusi: il torrente è largo 1–4 m e la pozza scavata nel
solo alveo era più stretta delle celle fini (2,6 m); il terreno disegnato la copriva fino a 4,4 m (13 cascate su 24, seme
570549) e il nastro ci si stendeva sopra a pozze. Scelta dell'utente: pozza tonda, gola d'uscita, celle fini forzate.
- `POZZA_CASCATA` (`scena.js`): pozza di `raggio` 4,5 m attorno a `sito.pozza` e gola larga 2·`gola` (3,2 m) dal ciglio a
  fine tratto, anche fuori dall'alveo: acqua al pelo della pozza, fondo `fondo` (0,6 m) sotto, più `GRADINO.fondo` al centro;
  fuori, pareti che salgono di `parete` (1,4) m per metro fino al terreno entro `fascia` (8 m). `gradinoCascate` ora vale
  anche all'asciutto nel tratto (solo per pozza e pareti). Celle fini sempre su gola e pozza (`celleFini`), nastro largo
  quanto la gola e la pozza (`tracciatiFiumi`).
- **Misure** (seme 570549, mondo dopo #701, 25 cascate): terreno disegnato sopra il pelo nei 15 m a valle del ciglio, sul
  blocco vero: prima mediana 1,1 m, max 4,4, oltre 1 m in 13; dopo, dalla prima cella fine dopo il ciglio (2,6 m) in poi,
  0 su 25 (max 0,0 m). Resta la parete del salto entro la prima cella, coperta dalla lastra di VEGETAZIONE (sporge 2 m).
  Salto al ciglio mediana 3,2 m (2,1–5,1), pozza profonda 1,8 m, acqua sopra la riva: nessuna.
- `VERSIONE_GENERATORE`: `+pozze-cascate-1`.

## ACQUE: laghi fino alla sella, emissari che escono dal lago (18/12/2026) — fatto, da provare

Segnalato dall'utente (seme 570549, 71040,69489): «la cascata finisce in un lago chiuso su tutti i lati; il fiume ricompare
più in basso, oltre un dosso» e «il lago è innaturalmente piccolo rispetto alla conca se non trova un emissario». Scelta
dell'utente: il lago sale fino alla sella (B) e l'emissario incide la soglia (A); solo per i mondi nuovi.
- **Causa.** I laghi di sbarramento stavano fino a `breccia` (6 m) sotto lo sfioro. Nella Scena l'emissario parte dalla riva
  come una sorgente: `inizioSorgente` taglia asciutto il primo tratto (fino a 1,5 km) finché il terreno sta oltre `secco`
  (4 m) sopra il letto, e sulla soglia di un lago è sempre così; `puntiFissi` e `lettoMonotono` facevano partire il letto dal
  fondo vicino alla riva, metri sotto lo specchio. Il lago verificato (71344,69719, livello 599,5): nessuna acqua per 230 m,
  dosso fino a 14 m sopra il lago.
- **A — emissario dal lago** (`scena.js`): `lagoAlCapo` (lago nel punto o entro `SORGENTI.lago` m) riconosce il capo di un
  emissario; `inizioSorgente` non lo taglia, il punto fisso di partenza sta al pelo del lago e `emissarioDaLago` porta al pelo
  del lago il letto grezzo dei punti dentro il lago: `lettoMonotono` (che non risale) tiene il letto a quella quota
  attraverso la soglia, che il fiume incide (forma delle GOLE).
- **B — lago fino alla sella** (`SBARRAMENTI`): `breccia` 6 → 0,5 m; le soglie di profondità salgono degli stessi 5,5 m
  (`bassa` 10,5, `minima` 8,5, `lago` 14,5, `palude` 6), così le conche che diventano laghi o paludi restano le stesse e cambia
  quanto si riempiono. Sulla Carta niente palude sopra 300 m (`paludiSullaCarta`, come `VARIETA.paludeQuota`).
- **Misure** (Node, laghi di sbarramento; «emissario che non parte dal lago»: nessun nastro entro 60 m dalla riva al pelo del
  lago): semi 570549/1/2/3 prima 77/107/84/164 su 96/134/115/196 laghi, dopo 2/16/12/27 su 110/147/124/206 (i rimasti sono in
  buona parte laghi grandi con l'emissario oltre i 60 m). Area dei laghi +35–50 %, laghi +10–15 %, paludi come prima
  (99–108 → 102–129). Verifiche del mondo su 570549, 1, 5: tutte ok (il KO «paludi sopra 300 m» del seme 1, già in `main`,
  sparisce). `verifica_vie`: 27 prove, nessun errore. `VERSIONE_GENERATORE`: `+laghi-sella-1`.

## ACQUE: gradino vero delle cascate (18/12/2026) — fatto, da provare

Scelta dell'utente (via cardine): nei torrenti la cascata è un salto vero, non una rampa. MONDO salva nel sito
`naturale/cascata` (#682) `ciglio`, `dir`, `tratto` (30 m centrati sul ciglio), `peloMonte`, `peloValle`, `salto`, `pozza`;
ACQUE scava il gradino in Scena (`gradinoCascate` in `scena.js`, subito dopo `scavaFiumi`, solo dove c'è acqua);
VEGETAZIONE disegna lastra, getto e spruzzi sopra (`quoteCascata(carta, sito)` le dà `labbro`, `pozza`, `salto`, `fondo`).
- **A valle** del ciglio, per mezzo tratto: pelo piano a `peloValle`, letto abbassato con lui; attorno alla pozza il fondo
  scende ancora di `GRADINO.fondo` (1,2 m, raggio 4 m). Abbassare non fa traboccare l'acqua.
- **A monte**: pelo alzato verso `peloMonte` col letto (la soglia di roccia), ma al più `sponda` (0,5 m) sotto la riva più
  bassa misurata ai lati nel mezzo tratto a monte (una volta per cascata). Dove le sponde sono basse resta la rapida.
- **Al ciglio** il pelo cade in `GRADINO.salto` (0,4 m); il nastro ha un punto ogni 0,4 m nel tratto e segue il pelo col
  gradino, ma **si interrompe sul salto** (richiesta di VEGETAZIONE: l'acqua che cade la disegna la cascata, dal labbro della
  lastra alla pozza). Per VEGETAZIONE: il pelo della pozza è `sito.peloValle`, il piede è il ciglio, il salto vero è
  `quoteCascata(...).salto` (non `sito.salto`, che è il dislivello dei 30 m). Il terreno disegnato ha celle fini di 2,6 m: lì il salto del
  letto è una parete ripida di una cella, coperta dalla lastra e dal getto di VEGETAZIONE.
- Indice delle cascate per celle di 512 m, rifatto se cambia il numero dei siti (in generazione la quota si chiede anche
  prima dei luoghi naturali). Mondi salvati senza `peloValle`: nessun gradino.
- **Misure** (Node, `gradino_misura.mjs`; salto del pelo fra 0,5 m prima e 0,5 m dopo il ciglio): semi 570549/1/2/3,
  24/47/34/31 cascate: prima mediana 0,16–0,20 m; dopo minimo 1,5–2,4, mediana 2,9–3,1, massimo 4,8–9,2 m, circa il 60 % del
  dislivello dei 30 m (il resto è la rapida a monte, dove le sponde non tengono di più). Pozza profonda 1,45–1,85 m. Acqua
  sopra la riva vicina: al più 0,07 m (come prima). Verifiche del mondo su 570549 e 5: tutte ok.
- `VERSIONE_GENERATORE`: `+cascate-gradino-1` (la griglia della Carta legge la quota col gradino).

## ACQUE: lo scavo degli approdi non taglia le strade (12/12/2026) — fatto, misurato

Segnalato da STRADE-TERRENO (dalla verifica dei ponti): seme 23, 99369,23629, terreno 3 m sotto la maestra sulla testata
di un ponte. Causa: il piazzale di un pontile (12×12 m alla quota dell'impalcato, `scavaApprodi`) cadeva sul rilevato
della strada. Ora lo scavo (discesa, piazzale e pareti) non scende sotto la carreggiata delle strade che passano, al
più la loro scarpata; la strada d'accesso al pontile (una strada fine che finisce entro 30 m dal pontile,
`ACCESSO_APPRODO`) scende con lo scavo come prima. Misura (strade entro 80 m dai pontili, campioni ogni 2 m, terreno oltre
0,5 m sotto la carreggiata): seme 23 da 22 (peggio 3,3 m) a 0; seme 570549 da 6 (0,84 m) a 1 (0,76 m).

## ACQUE: ponti con luce libera, guadi bassi (12/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (Storia, altro seme, screenshot): ponte ad arco in pianura con l'acqua sopra le sponde fino
all'impalcato, ponte «appoggiato sull'acqua», raccordo a gradino; guado dove il cavaliere finisce sott'acqua.
Misura in Node (570549, 31337, 79190): sotto 60–64 ponti su 62–72 per seme il nastro d'acqua arrivava a meno di 1,5 m
dall'impalcato; il terreno sotto la campata stava alla quota dell'impalcato in 20–29.
Cause: (1) `spianaStrade` faceva il piano della strada anche sotto la campata (segmenti di ponte, tipo 1); (2) le rampe
d'accesso asciutte spianavano fino a 6–7 m dentro la campata e la maglia da 7,8 m portava il terrapieno della testata
ancora più in là; (3) ai guadi in pianura la regola «alveo e sterro» (#573) scambiava la discesa della strada nel letto
per uno sterro e abbassava il pelo: nastro e livello dell'acqua del blocco non coincidevano più (profondità vista fino a
1,6 m, 258 punti sommersi oltre 0,9 m ma percorribili attorno a un guado).
- `spianaStrade` (strade.js, d'accordo con STRADE e STRADE-TERRENO): i segmenti di ponte non spianano; oltre la testata la
  rampa scende a 45° (`PONTE_SPALLA`): sotto la campata il terreno naturale, alle testate la spalla.
- `MAGLIA_FINE.ponte`: celle fini sempre su campata e testate (+4 m).
- `alveoStrade`: lo sterro sposta letto e pelo solo dove porta la riva sotto il pelo (`ALVEO_STRADE.sotto` 0,6 m, sfuma
  in 1 m); i guadi in pianura tornano come prima della #573. Sulla carreggiata di un guado il fondo resta alla soglia e
  l'acqua le sta al più 0,35 m sopra (dove la strada passa sotto il pelo, il pelo scende lì); lo scavo di un approdo non
  scende sulla soglia di un guado.
- La spalla vale solo per il ponte più vicino lungo la strada, dentro la sua campata (prima, dopo una curva, la testata di
  un altro ponte abbassava una rampa d'accesso).
- Acqua profonda (main.js, `livelloAcquaIn`): il cavaliere resta bloccato oltre 0,9 m come in mare e nei laghi (la scelta
  più semplice e coerente); il livello si legge dal più alto dei quattro vertici con acqua della cella, non dal più vicino
  (accanto a soglie e rive il vertice più vicino era asciutto e il cavaliere entrava fino a ~4 m nell'acqua profonda).
- `verificaPonti` (scena.js, nelle verifiche del mondo): luce di 1,5 m sotto la campata, testate a ±0,5 m dalla strada,
  al più 0,5 m d'acqua lungo la strada dei guadi.
- Misure (main → branch): nastro a meno di 1,5 m dall'impalcato 60/62, 61/65, 64/72 → 0 in tutti e tre i semi; terreno
  sotto la campata 22, 29, 20 → 0; profondità vista ai guadi fino a 1,57 → 0,43 m. Verifica su 30 semi: ponti e guadi ok
  in 28; restano un incrocio sulla testata di un ponte (seme 23, 99369,23629: la rampa fra le due gambe di spianaStrade
  porta il terreno 3 m sotto la strada, già così in main) e un guado sul confine fra due tratti di strada (seme 27,
  0,52 m).
- Strade allineate ai due capi dei guadi: le ha fatte STRADE (#606, guadi dritti); le pietre seguono i punti della strada.
- Seme 27 (STRADE, 12/12/2026): dove un tratto col ponte finisce sul primo punto di un guado il segmento più vicino era il
  ponte e la soglia del guado non si applicava (0,52 m d'acqua). Ora nell'acqua vale il segmento di guado più vicino, se
  il punto sta sulla sua carreggiata (`spianaStrade`). Il seme 23 lo ha chiuso ACQUE (#616: lo scavo dell'approdo non
  taglia più le strade; la rampa fra le gambe non c'entrava). Con i due: verificaPonti 30 semi su 30.
  `VERSIONE_GENERATORE` `+guado-confine-1`.

## ACQUE: acqua sopra le rive ai guadi in pendenza (07/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (570549, Storia): su un pendio, dove una strada attraversa un ruscello, l'acqua «sborda e forma onde
in rilievo, più alte del terreno a fianco». Misura in Node (353 attraversamenti; i 12 guadi sui torrenti più ripidi): in
tutti l'acqua stava da 1,8 a 12,5 m sopra il terreno a fianco, in un terzo-metà dei vertici del nastro entro 80 m.
Cause: (1) lo sterro della strada abbassava il pendio ai lati del torrente fino a 12 m, l'alveo restava al pelo (torrente
su un muretto); (2) al guado la soglia della strada stava fino a 5 m sopra il pelo (diga scavalcata a gobba); (3) sui
torrenti ripidi la maglia da 7,8 m sbagliava fino a 10 m e il nastro, alzato sul terreno disegnato, superava le rive.
- `alveoStrade` (scena.js, `ALVEO_STRADE`): l'alveo scende con lo sterro della strada (letto e pelo di quanto la strada
  abbassa il terreno senza fiume); dove la soglia del guado sta sopra il pelo l'acqua le scorre sopra (velo di 5 cm), a valle
  un salto. Il riporto no (un fiume accanto a una strada in rilevato salirebbe sull'argine). `esito.strada` dà lo
  spostamento del pelo; `tracciatiFiumi` lo applica al nastro con un punto ogni metro dove cambia, e davanti alla soglia una
  pozza (fino a 1,5 m) invece della risalita.
- `MAGLIA_FINE.acqua`: celle fini (3×3) lungo i corsi dove la maglia grossa si scosta dal pelo più di 1 m.
- Nastro (acqua.js, `FIUME_RIVA`): i vertici alzati sul terreno non superano la più alta delle due rive (+5 cm); a monte
  di una gobba fino a 1,5 m l'acqua ristagna e scende a gradino. Con la riva più bassa il nastro su un fondo inclinato di
  traverso finiva sotto il terreno (~600 vertici per blocco di gola): scartato.
- Misure (12 guadi più ripidi, main → branch): acqua sopra la riva più alta 1,8–12,5 m → 0,05–0,28 m in 11 guadi, nessun
  vertice oltre 0,3 m; nel più ripido (42637,54323, pendenza del pelo 158 %) 12,5 → 3,7 m, 209/340 → 35/720 vertici, e
  restano risalite fino a 6,6 m dove il torrente corre in una fessura sotto il riporto della strada (la maglia non la
  disegna). Risalite oltre 0,2 m negli altri 11: 0–1 per guado, al più 0,38 m (main 0–2, al più 0,57 m). Strade e guadi invariati (ponti 51, guadi 95, 2707 km).
  Blocco con un guado ripido: generazione +5–20 % (dove sono le celle fini e il pelo vicino alle strade).

## Pareti lisce nelle gole e roccia a strati (05/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (570549, 80505,68463, gola): sulle pareti ripide triangoli alternati chiaro/scuro, colonne
verticali a fette. Causa: la luce della faccia delle pareti (passo 3 della landa, `PARETI`) valeva anche dentro le pareti
a gradoni della maglia da 7,8 m, dove due triangoli vicini differiscono di 15–50°. Ora (`PARETI_LISCE` in
`js/3d/terrain.js`): la luce della faccia solo dove la normale per vertice è sotto ~30–40° (l'orlo, dove la parete
stacca dal ripiano), dentro la parete la luce per vertice; sul ripido la normale per vertice da ±2 celle invece di ±1; la
roccia delle pareti prende bande orizzontali irregolari con la quota (spessori 2,5 e 9 m, piegate dal rumore largo),
calcolate al momento solo dove il pendio è ripido e c'è roccia (il colore cotto, visto dall'alto, su una parete quasi
verticale si stirava in colonne). Forma della gola: sessione acque, nel generatore.
- Misura (Node, salto della normale di luce sul lato comune fra triangoli vicini con almeno uno oltre 40°, main → ramo):
  entro 250 m dal punto segnalato p50 10,6° → 0°, p90 26,6° → 0,4°, lati oltre 10° 480 → 37; blocco intero lati oltre
  10° 1759 → 257. Triangoli invariati.
- Headless (rendering software, ms per fotogramma, main → ramo): gola 361 → 356, bosco 300 → 286: nessun costo
  misurabile; chiamate invariate, nessun errore.

## Cinta della rocca +15 % invece di +22 % (05/12/2026) — fatto, misurato, da provare

Decisione dell'utente (schermata del castello di partenza: cortile enorme e vuoto): la cinta resta più ampia di prima
delle rocche ampie del 05/12, ma di +15 % sul lato invece di +22 %.
- `luoghi.js`, raggi per classe = quelli di prima × 1,15: minore [25,5, 39], casata [33,5, 48,5], maggiore [40,5, 58,5],
  città [46, 64,5]. `VERSIONE_GENERATORE` `+cinta-15-1`.
- **Verifica** (Node, 30 semi, 838 rocche, stesso banco di prova della percorribilità):

| | +22 % | +15 % |
|---|---|---|
| raggio mediano della cinta: minore, casata, maggiore, città (m) | 42,6 / 51,5 / 59,0 / 68,8 | 41,1 / 49,8 / 56,9 / 66,2 |
| porte irraggiungibili / rocche con tutte le porte raggiungibili | 0 / 838 | 0 / 838 |
| rocche con cappella | 838 | 838 |
| scuderia: casata, maggiore, minore | 261 / 100 / 360 | 243 / 98 / 356 |
| sala d'armi di casata · cucina · cantina (281) | 279 · 280 · 277 | 271 · 274 · 273 |
| triangoli mediani della rocca (casata) | 29,0k | 28,5k |

  Palazzo con la scalinata (≥ 14 m di facciata e 3 piani): casata 263 / 264, maggiore 90 / 90, città 84 / 84, minore
  332 / 342 (28 semi); sui 5 semi del primo gruppo uguale a +22 %. `verificaLuoghi` e `verificaSiti` ok sui 30 semi.
  Le regole di passaggio reggono in tutte le classi; il prezzo è qualche pertinenza in meno nei castelli di casata
  (scuderia −18 su 281, sala d'armi −8).
## Cortile vivo della rocca (05/12/2026) — fatto, misurato, da provare

Decisione dell'utente (schermata del castello di partenza: cortile enorme e vuoto, terra battuta uniforme). Elementi
che non sono edifici, dopo palazzo, cappella, pertinenze, orto e pozzo (`rocca3d.js`, `CORTILE`). Tutti si collocano
con `libero` e restano in `lotti`, quindi rispettano corridoi di 2,5 m, fasce davanti alle porte (4 m) e alla
scalinata (8 m) e corridoi d'ingresso. Se un elemento non trova posto si saltano prima le misure piene, poi lui.
- **Recinto dei cavalli** davanti alla scuderia (senza scuderia: vicino al centro).
  - Staccionata con un varco di 2,6 m e una fascia libera davanti; dentro un abbeveratoio, una mangiatoia col fieno
    e balle di fieno in un angolo.
  - 2–4 cavalli fermi: `cavalliFermi` in `carri3d.js`, una InstancedMesh con la geometria e il materiale dei cavalli
    dei carri (stesso programma), sella e gualdrappa.
  - Misure (largo × fondo, cavalli): minore 8 × 6 m, 2; casata 10 × 7 m, 3; maggiore 11 × 8 m, 4; città 12 × 8 m, 4.
    Senza posto scende fino a 6 × 5 m.
- **Campo d'armi** davanti alla sala d'armi o all'armeria: quintana col braccio, scudo e sacco, due bersagli di
  paglia su cavalletto, due manichini (uno con lo scudo), rastrelliera con sei lance.
- **Grande albero** (tronco, quattro rami, chioma a grappoli) con due panche, nel cortile aperto davanti al palazzo.
  Senza posto la chioma è più piccola; sotto si cammina.
- **Percorsi lastricati** di 2,4 m dalla porta al piede della scalinata del palazzo, alla cappella e al pozzo.
  - Il percorso è il più corto su una griglia di 1 m fra gli edifici, poi tirato in pochi tratti dritti.
  - Vengono dopo recinto, campo e albero, che aggirano, e prima delle cose alle mura, che li lasciano liberi.
  - Pietra del kit, un po' più scura.
- **Terra battuta variata**: chiazze di qualche metro e grana di decimetri, col rumore nello shader della terra
  (nessuna geometria in più).
- **A ridosso delle mura**: cataste di legna, botti, pagliaio, carro in sosta con le stanghe a terra, gabbie dei polli
  con le galline, tettoia col forno, tettoia con la forgia. A turno sui lati, lato della porta escluso; quanti: minore
  4, casata 6, maggiore 7, città 8.
- Il kit accetta `quota` facoltativa su panca, abbeveratoio, incudine, pagliaio, catasta, botte, forno e tettoia (nel
  cortile il terreno vero sta sotto il piano) e la esporta; tutto si unisce ai pezzi per materiale del kit.
- **Misure** (Node, 30 semi, 838 rocche):
  - porte irraggiungibili 0 e cappella 838 / 838, come prima;
  - recinto in 772, campo d'armi in 745, percorsi in 838;
  - oggetti mediani della rocca da 22 a 25; triangoli mediani: casata 28,5k → 30,9k, città 35,1k → 38,8k.
- **Misure headless** dentro la rocca di partenza (`centro=60160,73840`): chiamate 134 → 139, triangoli 568k → 574k,
  programmi 53 → 54 (terra), nessun errore.

## Rampe lungo le mura: niente terreno sopra il lastricato (06/12/2026) — fatto, misurato, da provare

Segnalato dall'utente (Wilfield, 570549, 79000,72520): a metà salita della rampa d'accesso il terreno spuntava sopra il
lastricato. Due cause, misurate in Node su tutte le 21 rampe lungo le mura del seme (`luoghi.js`, piani `rampa`):
- dove un tratto in discesa entra in un pezzo piano (pianerottolo, ripiano d'angolo) il terreno prendeva la quota del
  primo pezzo trovato, quasi sempre quello piano, più alto del tratto; il lastricato (`borgo3d.js`, `quotaIn`) segue il
  tratto. Ora `spianaPiani` dà la precedenza al tratto e, fra due pezzi piani sovrapposti, al più alto (il suo lastricato
  copre l'altro). Cambia le Carte: `VERSIONE_GENERATORE` `rampa-tratto-1`;
- la maglia da 7,8 m tagliava fra quote lontane: sotto le rampe (impronta + `MAGLIA_FINE.rampa` = 3 m) ora sempre celle
  fini, con la quota vera.
- Misura (punti ogni 0,5 m sul lastricato, terreno disegnato sopra la sua quota, main → ramo): oltre 2 cm 13,2 % →
  3,4 %, oltre 10 cm 7,2 % → 1,5 %, oltre 20 cm 0,2 % sul ramo; Wilfield 32,6 % → 6,1 %. Celle fini nei blocchi con rampa
  in media 22 → 48 (circa 500 triangoli in più su 131 mila); tempo del blocco invariato. Headless a Wilfield: nessun errore.

**Seguito: rampa a nastro continuo** (segnalato dall'utente dopo l'unione, punti di prova 1–3: cunei di terreno nel
lastricato, lastre a ventaglio con fessure e gradini, parapetto spezzato in pezzi sfalsati, tutto nella curva). Causa:
la curva era fatta di rettangoli (tratti) più un ripiano piano a ogni giunto; dentro la curva si sovrapponevano, fuori
lasciavano cunei vuoti dove si vedeva il terrapieno, e ogni tratto aveva i suoi parapetti.
- `luoghi.js`: dopo il pianerottolo un solo pezzo `parte: 'nastro'` con i punti dell'asse ogni metro `[x, z, quota]`,
  `lastricato` (mezza larghezza, come il pianerottolo) e `mezza` = lastricato + `RAMPA_PORTA.muro.fascia` (1,5 m).
  `rampaMuro.tratti` e `percorso` restano (statistiche, strade).
- `scena.js`: `vicinoNastro` (punto più vicino dell'asse, quota interpolata) per `quotaPiano` e `distanzaPiano`;
  in `spianaPiani` il nastro vale come un tratto; celle fini lungo tutto il nastro.
- `borgo3d.js`: lastricato a strisce trasversali di 1 m fra i fianchi raccordati a ogni giunto sulla bisettrice (niente
  facce fra una striscia e l'altra); parapetti continui sui due fianchi a B + 0,25 m con gli stessi giunti, collisioni a
  pezzi di 2 m; il nastro come suolo vale come un tratto.
- Misura (Node, 21 rampe del seme 570549, main → ramo), stessa geometria del disegno:
  - lastricato non coperto (punti ogni 25 cm lungo l'asse e di traverso): 6,7 % → 0;
  - punti con due lastre a quote diverse oltre 5 cm (gradini): 45,0 % → 0;
  - giunti del parapetto con un salto oltre 5 cm in pianta o in quota: 270 su 286 → 0 su 1 830;
  - terreno sopra il lastricato oltre 2 cm: 3,4 % → 0 (massimo 2 cm al pianerottolo di Thornstane).
- Headless a Wilfield (`centro=78793,72492`, main → ramo): triangoli 603k → 598k, chiamate 128 → 126, nessun errore.
- `VERSIONE_GENERATORE` `rampa-nastro-1`.

## Ambienti della rocca (06/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: a Wilfield, anche col cortile vivo, restava spazio e quasi tutto stava contro le mura.
- **Tipi nuovi nel kit** (`EDIFICI`, `edifici3d.js`):
  - **granaio** (10 × 6,5 m, 2 piani): sacchi davanti;
  - **alloggio della guarnigione** (`caserma`, 14 × 7 m, 2 piani): torcia, panca e rastrelliera con le lance;
  - **falconiera** (6 × 4,5 m): due posatoi a T col falco;
  - **canile della muta** (7 × 4,5 m, porta bassa): recinto di 5 m accanto;
  - **segrete** (`prigione`, 6 × 5 m, basso, porta bassa, senza finestre): finestrella a filo terra con la grata;
  - **magazzino delle vettovaglie** (10 × 6 m): botti e sacchi davanti;
  - **lavatoio** (`lavatoio()`): vasca con l'acqua e lastre per battere i panni, sotto una tettoia su pali;
  - **cisterna** (`cisterna()`): vasca murata col coperchio di lastre, vera, pali e trave.
- Il recinto del kit prende la `quota` dell'edificio quando c'è: nel cortile sta sul piano, non sul terreno sotto.
- **Collocazione** (`rocca3d.js`, `AMBIENTI`), dopo pozzo e orto, prima del cortile vivo, per classe in ordine
  d'importanza:
  - minore: magazzino, granaio, segrete, cisterna;
  - casata: caserma, granaio, magazzino, segrete, canile, lavatoio, cisterna;
  - maggiore e città: le stesse più la falconiera.
- **Dove vanno**:
  - i primi 1 (minore), 2 (casata) o 3 (maggiore, città) stanno liberi nel cortile, in fila con la facciata verso il
    centro: un lato di piazza d'armi, con 2,7 m fra l'uno e l'altro;
  - gli altri vanno lungo le mura dove c'è posto (`addossa`; il lotto comprende il recinto del canile); chi non entra si
    salta. Valgono `PASSAGGI` e le fasce davanti alle porte.
- **Misure** (Node, 30 semi, 838 rocche):
  - porte da 6 721 a 10 109, irraggiungibili 0, cappella 838 / 838;
  - oggetti mediani 25 → 25 (tutto nei pezzi per materiale del kit);
  - triangoli mediani: minore 26,9k → 28,6k, casata 31,3k → 34,1k, maggiore 34,6k → 39,7k, città 38,8k → 45,6k.
  - Presenze dopo:

| | minore (369) | casata (281) | maggiore (100) | città (88) |
|---|---|---|---|---|
| caserma · granaio · magazzino | – · 217 · 262 | 160 · 153 · 130 | 83 · 77 · 62 | 87 · 85 · 82 |
| segrete · cisterna · lavatoio | 306 · 327 · – | 217 · 230 · 119 | 85 · 87 · 56 | 87 · 87 · 80 |
| canile · falconiera | – | 45 · – | 37 · 75 | 68 · 84 |
| recinto · campo d'armi · albero (prima → dopo) | 339 → 280 · 326 → 249 · 307 → 210 | 248 → 207 · 241 → 193 · 242 → 198 | 97 → 77 · 90 → 65 · 90 → 80 | 88 → 85 · 88 → 81 · 88 → 85 |

- **Headless**, Wilfield (`centro=79000,72520`): chiamate 170 → 170, triangoli 643k → 649k, nessun errore.
- Le porte nuove per ora non hanno eventi (`VEGLIA_EDIFICI`): segnalate per MISSIONI.

## Palazzo come complesso: L e U (06/12/2026) — fatto, misurato, da provare (prima parte)

Richiesta dell'utente: i cortili restavano spogli, ma niente altri elementi piccoli. Dove c'è spazio il palazzo dei
signori diventa un complesso, «a volte un vero castello con archi e diversi edifici collegati» (piano approvato dal
cardine).
- **Castello di casata, palazzo a L** (`PALAZZO_COMPLESSO.L`, `edifici3d.js`, `complesso`). Al corpo di oggi
  (26 × 13 m, scalinata) si aggiungono:
  - un'ala di 7 m che sporge 16 m in avanti da un capo, a 2 piani;
  - una torre quadra in testa all'ala, un piano più del palazzo, tetto a padiglione;
  - un portico ad archi profondo 2,6 m lungo il lato interno dell'ala e della torre.
  - La torretta tonda del palazzo semplice non c'è; la loggia a terra resta sull'altro lato.
- **Rocca maggiore e città, palazzo a U** (`PALAZZO_COMPLESSO.U`): corpo 32 × 14 m con due ali di 7,5 m che sporgono
  18 m (3 piani). Fra le ali:
  - un cortile d'onore di 17 × 18 m lastricato, con una fontana a vasca ottagonale, colonnina e tazza;
  - ai lati della scalinata, larga 5 m, arcate sovrapposte: un portico a terra e una loggia al piano nobile.
  - Il complesso dimostrativo della città (corte chiusa e galleria) arriva nella seconda parte.
- **Archi**: la funzione `arcata`, la stessa della loggia del palazzo, nei pezzi del kit. Nessuna chiamata in più.
- **Collocazione** (`rocca3d.js`):
  - prima del palazzo semplice, solo contro le mura sul lato più lontano dalla porta;
  - casata prova la L; maggiore e città provano la U, poi la L;
  - lotti separati per corpo e ali; il cortile d'onore e la striscia di 4 m davanti sono fasce libere;
  - si tiene solo se dopo resta posto per la cappella (`cappellaCiSta`), altrimenti si scende di livello. La
    cappella resta garantita.
- **Misure** (Node, 30 semi, 838 rocche):
  - porte irraggiungibili 0, anche dentro il cortile d'onore; cappella 838 / 838;
  - complessi: L in 131 castelli di casata su 281; U in 38 rocche maggiori su 100 (L in 1) e in 72 città su 88
    (L in 2);
  - triangoli mediani: casata 34,1k → 34,7k, maggiore 39,7k → 40,7k, città 45,6k → 48,8k; oggetti 25 → 25;
  - edifici persi:
    - casata: caserma 160 → 146, magazzino 130 → 122, granaio 153 → 149, cisterna 230 → 225, scuderia e sala
      d'armi −2, orto 212 → 204, recinto 207 → 203, campo d'armi 193 → 190, albero 198 → 190;
    - maggiore: −1…−4 per tipo;
    - città: giardino 88 → 69, gli altri ±3.
- **Headless**:
  - partenza (`centro=60160,73840`): chiamate 143 → 144, triangoli 580k → 583k;
  - Wilfield: chiamate 168 → 167, triangoli 649k → 653k; nessun errore.

## Spazio per gli alberi dentro le mura: `liberoAlberi` (06/12/2026) — fatto

Per la vegetazione (alberi nel borgo e nella rocca, posati da vegetazione3d.js dopo rocche e borghi) rocca e borgo
espongono `liberoAlberi(x, z)`, in coordinate del blocco e di sola lettura. Restituisce i metri dall'ingombro più
vicino, ≤ 0 fuori dalla cinta. Distanze con `distanzaLotto`, `distanzaScatola` e `distanzaSegmento` (rocca3d.js).
- **Rocca**: faccia interna delle mura, torri (+1 m), corridoi d'ingresso (−2,5 m), collisioni, e tutti i lotti del
  cortile con le fasce di `PASSAGGI`: edifici, complesso del palazzo e cortile d'onore, ambienti, lastrici, recinto,
  campo d'armi, grande albero, orto, giardino.
- **Borgo**: faccia interna delle mura, lotti di case, edifici e orti, collisioni (banchi, logge, botti…), carreggiate
  (metà larghezza di via, via delle mura e vicolo), piazza, passaggio della porta.
- **Seme 570549**, punti di una griglia di 2 m sopra le soglie proposte (rocca ≥ 4 m, borgo ≥ 6 m):
  - castello di partenza: 5 nella rocca e 0 nel borgo;
  - rocche maggiori: 4–132 nella rocca e 57–122 nel borgo;
  - città: 26–97 nella rocca e 463–948 nel borgo.

## Alberi dentro le mura di borghi e rocche (06/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: dentro la cinta dei borghi restavano grandi spazi d'erba vuoti. Ora (vegetazione.js `ALBERI_MURA`,
`alberiDentroMura`, `aggiungiAlberi`; vegetazione3d.js `fonteAlberi`; una riga in main.js dopo il posizionamento) si
aggiungono latifoglie alle istanze del blocco: nessuna chiamata di disegno in più. Lo spazio libero lo dà
`liberoAlberi(x, z)` di rocca e borgo (sessione EDIFICI, #535: metri dall'ingombro più vicino tra case e lotti, vie,
piazza, mercato, orti, porte e passaggi, mura; ≤ 0 fuori).
- **Borgo**: alberi da frutto (latifoglie piccole, scala 0,42–0,56) a gruppetti (macchie di rumore di ~22 m) dove ci sono
  ≥ 3,5 m liberi, almeno 4,5 m l'uno dall'altro, al più uno ogni 45 m² di spazio libero; 0–2 grandi alberi isolati
  (scala 1,0–1,3) dove ci sono ≥ 8 m liberi, a 11 m dagli altri. La soglia di 6 m chiesta all'inizio lasciava quasi tutti i
  borghi senza alberi (pochi punti oltre 6 m dalle case).
- **Rocca**: 1–3 alberi (scala 0,75–1,05) a ≥ 4,5 m dagli ingombri (il grande albero del cortile conta con il tronco: il
  mezzo metro in più è il margine della chioma), preferendo i posti vicini a palazzo e mura (≤ 8 m liberi), a 10 m l'uno
  dall'altro.

Classifica dei borghi del seme 570549 (griglia 2 m, area con ≥ 8 m liberi; alberi messi in borgo e rocca): città 104650,71140
2 860 m², 75 + 2; città 99490,41280 1 896 m², 85 + 3; città 108610,9970 1 568 m², 56 + 3; rocca maggiore 63290,25890
260 m², 12 + 0; rocca maggiore 79000,72520 20 m², 12 + 1; città 37160,27360 4 m², 28 + 2; borghi di casata e di prova
(60014,73868) 0–3 alberi: sono pieni di case.

Misura headless (swiftshader, 8 direzioni), main → ramo: città 104650,71140 latifoglie +77, chiamate 136,8 → 137,8,
triangoli 938 → 947 mila; città 99490,41280 +88, 134,9 → 136,9, 1 105 → 1 115 mila; borgo di prova 60014,73868 nessun
albero, invariato. Le chiamate in più non sono mesh nuove: livelli o varianti delle latifoglie che in quelle direzioni
erano vuoti (quindi non disegnati) ora hanno istanze. ms entro il rumore.

## Palazzo come complesso: corte chiusa e galleria delle città (06/12/2026) — fatto, misurato, da provare (seconda parte)

- **Corte chiusa** (`PALAZZO_COMPLESSO.C`, solo città). Il palazzo a U chiude il quarto lato:
  - le ali arrivano a 24 m dalla facciata;
  - davanti c'è un'ala di 8 m a 2 piani, divisa dall'**androne**, un passaggio libero di 4,4 m che porta nel cortile
    d'onore;
  - sopra l'androne, un ponte murato con l'arco a tutto sesto alto 5 m sulle due facce, stipiti e tetto a due falde
    (`androne()` nel kit);
  - il cortile d'onore (16 m di profondità) ha lastrico, fontana, portico e loggia come nella U.
- **Galleria su archi** (`GALLERIA`, rocca3d.js): passaggio coperto sopraelevato dal complesso al mastio o, se non si
  può, alla cappella, lungo 5–30 m.
  - Fatta: piano di calpestio a 4,5 m, larga 3 m; muri con finestrini e tetto a due falde; pilastri ogni ≤ 4,5 m; archi
    a tutto sesto sulle due facce. Sotto resta una luce di ≥ 4 m.
  - Solo se sotto non attraversa edifici e i pilastri cadono in posti liberi: niente fasce, corridoi o lotti (vincolo del
    cardine).
- **Collocazione**: città C → U → L → palazzo semplice, sempre col controllo della cappella; lotti separati per l'ala
  davanti, androne e cortile come fasce. La galleria entra nei lotti come fascia, i pilastri come ostacoli.
- **Misure** (Node, 30 semi):
  - città: corte chiusa 69 su 88, galleria 48, U 3, L 2;
  - porte irraggiungibili 0, cappella 838 su 838; minori, casata e maggiori identiche a prima;
  - triangoli mediani delle città 48,8k → 51,6k, oggetti 25 → 25;
  - città, ambienti persi: lavatoio −3, orto −5, albero −6, altri ≤ 2.
- **Headless**, città con corte e galleria (`centro=37160,27360`): chiamate 137 → 131, triangoli 592k → 594k, nessun
  errore.

## Posa sicura di cavaliere e cavallo (06/12/2026) — fatto, misurato, da provare

Difetto segnalato dall'utente: il cavallo compariva dentro il parapetto di una rampa. Niente griglia di punti sicuri
su tutto il mondo (enorme, e gli interni di rocche e borghi si costruiscono al momento): una ricerca a Scena caricata.

- **Cavaliere**: ogni spostamento passa da `posizionaCavaliere`, che corregge il punto chiesto con `posaSicura`: a
  spirale (0,5 m fino a 10 m, poi 1 m fino a 40 m) il primo punto con le collisioni del movimento: dentro il blocco,
  niente acqua profonda, pendenza naturale ≤ 35°, nessun ostacolo più alto di un gradino (0,4 m) entro 0,5 m.
  Vale per avvio, caricamento, arrivo dalla Carta, uscita dai luoghi, F8, ritorno dopo lo scontro, anni di quiete.
- **Cavallo**: `postoLibero` prova groppa, ventre, petto e testa (~2,6 m) con quota e gradino del movimento. Causa del
  difetto: alcuni moduli (borgo) rendono il punto anche quando non lo spostano, e `postoLibero` lo contava come
  ostacolo: vicino a un borgo nessun posto andava e il cavallo finiva nel ripiego «dietro il cavaliere», senza
  controllo. Ora `posizionaAccanto` vuole un posto libero e raggiungibile (linea libera fino al cavaliere); se i posti
  vicini non vanno, cerca a spirale con otto orientamenti. In sella il cavaliere si posa dove c'è posto per il cavallo.
- **Controllo dopo la posa** (`controllaPosa`): se qualcosa resta incastrato, ricerca da capo; i conti in `kd.pose`.

**Passaggi (07/12/2026).** Segnalato dall'utente a Wilfield (78793,72492): un albero del borgo davanti alla porta della
rocca. Il borgo non conosce il passaggio della porta della rocca (lì il suo `liberoAlberi` dava 4,5 m liberi). Ora nessun
albero entra nelle capsule attorno a porte (±16 m lungo la normale, raggio 6 m), rampe e accessi (raggio 5 m) di tutti i
luoghi del blocco (vegetazione3d.js `passaggiVietati`). Verifica in Node su 30 semi (`tools/verifica_alberi_mura.mjs`, rocche
e borghi costruiti con una tela finta, ~70 s a seme): alberi nei passaggi 244 → 0, alberi in tutto 9 127 → 8 737.

## Pianta del luogo nella minimappa (07/12/2026) — fatto, da provare

Deciso dall'utente (mockup approvato dal cardine): fra le mura di un borgo, di una rocca, di una città o di un
monastero la minimappa passa da sola alla pianta del luogo e torna al mondo, con lo zoom di prima, appena si esce.
Villaggi no.

- **Cosa mostra**: cinte (borgo e rocca contigui insieme; rocca e cortile in grigio), torri (vertici della rocca,
  `torri` esportate da `borgo3d.js`), porte (varco e arco rosso verso fuori), vie principali e anello (niente vicoli né
  case), piazza, rampa d'accesso tratteggiata; gli edifici nominati come segni del vocabolario unico
  (`SEGNI` e `segnoDiEdificio` di `interfaccia.js`, in un dischetto; «porta» per quelli senza segno proprio) solo
  se scoperti; la meta dell'incarico attivo (rombo dorato, anche non scoperta); cavaliere e cavallo. Allargata: ogni
  segno con la sua etichetta (nome dell'edificio, «Meta dell'incarico» se non è scoperto), niente legenda (decisione
  dell'utente, 07/12/2026). Etichette senza sovrapposizioni (`etichette` in `minimappa.js`): attorno al segno si prova
  destra, sinistra, sopra, sotto e le diagonali, poi su anelli più larghi con un filo verso il segno; vale il primo posto
  che non tocca segni, etichette già messe e bordo; senza posto libero l'etichetta si salta. Prima le mete. Rocca di
  Ashley (seme 570549) con 21 edifici scoperti: 21 etichette, nessuna sovrapposta. Titolo «Borgo/Rocca/Città/Monastero di …».
- **Scoperta**: passando entro 25 m dalla porta dell'edificio. Si salva con la partita in `Conoscenza.edifici`
  (`{ id del luogo: ['tipo@x,z'] }`); in Libera vale per la sessione.
- **Zoom**: nella pianta + e − ingrandiscono l'inquadratura intera (×1, ×2, ×3 attorno al cavaliere), senza toccare lo
  zoom del mondo. Il clic nella pianta allargata non porta in viaggio.
- **Costo**: il controllo «dentro le mura» e le scoperte ogni 3 m di cammino (o dopo un salto); la pianta si disegna in
  una tela in cache solo all'ingresso, a una scoperta, al cambio di meta o di zoom (1–2 ms); a ogni ridisegno solo il
  blocco della tela e la freccia (3–7 ms headless, ~1 FPS).
- Monasteri: cinta e porta dal piano della Carta (`villaggio3d.js` non espone il poligono).

## Edifici incastrati e porte murate nei borghi (07/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente a Wilfield (`?seme=570549&visita&centro=78793,72492`, nel borgo a ~200 m dal centro della
rocca): edifici che si compenetrano (tetti sovrapposti, il graticcio che sporge dentro la casa accanto) e case senza
porta visibile. Nella rocca le piante non si sovrappongono (0 su 838 rocche, prima e dopo): il difetto era del borgo.

- **Cause.** (1) I lotti del borgo hanno la sola pianta del piano terra; i piani alti a graticcio sporgono 0,45 m
  davanti e dietro (in clima freddo i tronchi 0,22 m tutt'attorno), e le case si possono toccare: lo sporto entrava
  nella vicina. (2) Un lotto poteva posarsi col retro a pochi cm dalla facciata di un'altra casa (porta murata) o
  chiudere un cortile su cui dava una porta.
- **Kit** (`edifici3d.js`): registra le piante dei volumi (`piante`: corpi con lo sporto, tettoie, logge, torrette,
  il punto davanti alla porta degli edifici nominati), ognuna con l'edificio a cui appartiene (`conId` avvolge `casa`
  ed `edificio`). Lo sporto dei piani alti si fa solo dove non entra nei volumi di altri edifici (intero, metà o
  niente). `kit.piante` è esposto; `misure.piante` in rocca e borgo per la verifica.
- **Borgo** (`borgo3d.js`): `libero()` controlla anche `kit.piante` e vuole per ogni porta un **passaggio libero**
  (`FRONTE`: largo 2 m) dal centro della facciata fino a una strada, alla piazza o al passaggio di un'altra porta, al
  più a 26 m: dritto, oppure un tratto davanti alla porta e poi di lato lungo la facciata (case di seconda fila). Il
  passaggio entra fra i lotti (niente case, banchi o alberi sopra). Gli orti non ne hanno.
- **Edifici della Veglia nel borgo** (verifica degli Incarichi: guaritore e taverna mancavano in 150631, 483452,
  692921; porta della stalla chiusa in 514002, 961168): gli edifici nominati che non entrano lungo le strade vanno
  dove c'è posto nel borgo, rivolti alla strada più vicina, come già la chiesa. Sui 5 semi: tutti presenti, porte
  raggiungibili.
- **Oggetti e mura**: cataste, botti, panche, pagliai e forni delle case non si posano sui passaggi (`kit.riserva`); i
  passaggi non corrono rasenti alle mura. Indice a celle per lotti e volumi: la posa resta nei tempi di prima.
- **Verifica** (`node tools/verifica_edifici.js`, 30 semi, 838 luoghi; griglia 0,5 m, visita dalla porta della cinta, raggio del cavaliere 0,4 m):
  borghi: compenetrazioni fra edifici 3310 (in 667 borghi) → 0; porte non raggiungibili 3460 (652 borghi) → 1 (passaggio
  in diagonale: con griglia 0,25 m si raggiunge); edifici senza porta 0 → 0; case ed edifici 68 906 → 65 007 (−5,7 %).
  Rocche: 0 compenetrazioni e 0 porte chiuse, prima e dopo. Edifici della Veglia nei borghi di casata: mancanti 71 → 0;
  nei minori la stalla manca ancora in 289 su 369 (prima 350: il lotto con il recinto è largo 32 m; la rocca ha la sua).
  Posa del borgo in Node: Wilfield ~1,1 s come prima, Wintholm (città) 1,3 → 1,5 s.

## Spazio per gli alberi nei villaggi e davanti alla rocca (07/12/2026) — fatto, per VEGETAZIONE

- **Villaggi** (`villaggio3d.js`): `liberoAlberi(x, z)` in coordinate del blocco, come rocca e borgo: metri dall'ingombro
  più vicino (lotti di case ed edifici, l'aia davanti agli edifici, collisioni di pozzo, recinti, pagliai e cataste,
  carreggiate delle vie, piazzetta). L'aia dietro le case rurali, dove sta l'orto, è permessa. `centro: { x, z }` nel
  blocco (il raggio c'era già). ~8 µs a punto (villaggio grande, 9216 punti in ~75 ms).
- **Borgo**: `liberoAlberi` conosce anche l'approccio alla rocca (dalla porta al pianerottolo, ±4 m, e la rampa, ±3 m):
  un albero stava davanti alla porta della rocca di Wilfield.

**Villaggi (07/12/2026).** Richiesta dell'utente: alberi anche nei villaggi, fra le case, negli orti e accanto alle vie
interne. Stessa regola del borgo, con lo spazio libero di villaggio3d.js (`liberoAlberi`, `centro`, #559): candidati entro il
raggio del paese e **entro 11 m da un ingombro** (case, vie, recinti: senza questo limite ~250 alberi a villaggio, quasi
tutti nel prato attorno), densità 0,3, al più uno ogni 60 m²; ovili al più 3. Il caricamento li calcola un luogo alla volta
(~25 ms per un villaggio grande). Node, seme 570549: 360 villaggi e ovili, 9 760 alberi (villaggi grandi 59–66, mediana
bassa: i piccoli 0–3). Headless nel villaggio 38344,11500 (main → ramo): latifoglie 28 → 91, chiamate 107,6 → 113,6,
triangoli 467 → 500 mila: in un blocco quasi senza bosco le latifoglie erano poche e alcuni loro livelli vuoti; ora si
disegnano (stesse mesh, nessuna nuova).

## Fabbro e taverna in ogni borgo (07/12/2026) — fatto, misurato, da provare

Decisione dell'utente: fabbro e taverna ci devono essere sempre, anche nei borghi minori (prima mancavano il fabbro in
192 borghi minori su 369 e la taverna in 41). Se non entrano lungo le strade né dove c'è posto con le misure intere,
si provano misure ridotte (`RIDOTTI` in `borgo3d.js`): il fabbro senza tettoia, poi 7,5×6 e 6×5; la taverna 9×8,
7,5×7, 6,5×6. Si posano subito dopo la chiesa, prima degli altri edifici nominati. Il passaggio davanti alle porte è
ora largo 2,4 m (con 2 m due porte restavano chiuse fra lotti che si toccano). `VERSIONE_GENERATORE` +`borghi-veglia-1`.

Verifica (`node tools/verifica_edifici.js`, 30 semi, 838 luoghi): fabbro e taverna mancanti 0 (prima 192 e 41);
sovrapposizioni 0, edifici senza porta 0, porte chiuse 0; edifici nei borghi 64 643 (prima 64 996, −0,5 %). Luoghi senza
posto per i cavalli (né stalla nel borgo né scuderia nella rocca): 6 su 838 (prima 1: fabbro e taverna prendono il posto
per primi). Headless: Wilfield parte senza errori (135 chiamate).

## Viaggio sulla Carta lungo le strade vere (07/12/2026) — fatto, da provare

Segnalato dall'utente: sulla Carta il cavaliere andava quasi in linea retta, lasciando le strade a maglia fine. Causa:
il percorso (G2, `cercaPercorso`) è un A* sulle celle di 1 km e la linea passava per i centri delle celle. Ora, trovata
la via sulle celle (costi invariati nel modello), ogni tratto su strada si ridisegna sul tracciato che la Carta mostra
(`percorsiStrade`: fine dove c'è, altrimenti la rete): grafo dei tracciati una volta per Carta (un punto ogni ~20 m,
vertici uniti entro 2 m), A* fra i vertici più vicini all'inizio e alla fine del tratto. Linea, animazione del cavaliere
e metri (quindi tempo e Forza) seguono la strada. Il centro di cella da cui si sale sulla strada si salta. Se la via sulle
strade non c'è o è oltre il doppio del tratto + 1 km, il tratto resta com'era. `opzioni.soloCelle` dà il percorso di
prima (per confronto).

- Node, seme 570549, 5 viaggi fra luoghi: scarto medio dei tratti «su strada» dalla strada disegnata 150–170 m → 0–30 m;
  lunghezze −9 %…+8 %, tempo −6 %…+7 %; 3–20 ms a viaggio.
- Browser, stesso seme, con le strade a maglia fine (789 tracciati): 0→3 108→130 km (passi 31,3→38,7), 0→8 26→31 km,
  4→7 51→48 km. Le strade fini serpeggiano, quindi i viaggi lunghi si allungano fino a ~20 %. La prima ricerca costruisce
  il grafo in ~210 ms; poi 3–8 ms a viaggio.

## Un posto per i cavalli in ogni luogo (07/12/2026) — fatto, misurato, da provare

Richiesta del cardine (la Veglia deve trovare dove lasciare il cavallo): dove il luogo non ha né stalla né scuderia nella
rocca, la stalla del borgo si posa fra i garantiti (con fabbro e taverna, dopo la chiesa) e, se non entra, senza recinto,
poi 10×6, 8×5 e infine un ricovero 6×4,5. `VERSIONE_GENERATORE` +`borghi-stalla-1`. `tools/verifica_edifici.js` esce con 1
anche se manca un edificio della Veglia.

Verifica (30 semi, 838 luoghi): luoghi senza posto per i cavalli 6 → 0; fabbro, taverna e guaritore mancanti 0;
sovrapposizioni, edifici senza porta e porte chiuse 0; edifici nei borghi 64 637 (prima 64 643).

## Tre segnalazioni della Veglia: loggia, edifici affondati, stoffe (07/12/2026) — fatto, misurato, da provare

- **Loggia calpestabile**: il pavimento rialzato della loggia (`loggia()` del kit) entra fra le `rampe` del kit e
  `quotaSuolo` del borgo lo legge (come la scalinata del palazzo nella rocca): il cavaliere cammina sul pavimento. Sul
  pendio il lato a valle resta un gradone (a Wilfield 2 m): si entra dal lato a monte.
- **Edifici affondati nella rocca**: due cause. (1) Case del borgo dentro la cinta della rocca, sotto il piano del
  cortile (il borgo escludeva solo i vertici della rocca, cioè le torri): ora `lontanoDa` esclude l'interno della rocca e
  una fascia di spessore + 2 m oltre la sua cinta (anche per i passaggi e `liberoAlberi`). (2) Con la quota data (rocca)
  la soglia della porta seguiva il terreno naturale davanti, sotto il terrapieno: ora sta sul piano.
- **Verifica**: `tools/verifica_edifici.js` conta anche le soglie sotto il suolo calpestabile (rocca, borgo, terreno,
  oltre 0,1 m): Wilfield 16 → 0; sui 30 semi 0. Con `ELENCO=1` stampa i casi.
- **Stoffe**: un solo parametro, `VENTO_STOFFA` (0,5 rad/s, ~1 onda ogni 12 s), per vessilli, pennoni, gonfaloni, drappi
  alle mura e drappi del borgo; la forza del vento cambia in minuti, raffiche più lente e deboli.
- `VERSIONE_GENERATORE` +`veglia-pavimenti-1`. Edifici nei borghi 64 637 → 63 011 (−2,5 %: le case che stavano dentro
  la rocca).

## Passaggio del fiume negli eventi (07/12/2026) — fatto, da provare

Segnalato dall'utente: accettato il passaggio più a monte (2 ore) il tempo passava, ma il cavaliere restava sulla stessa
riva. Nuovo effetto `{ type: 'attraversa' }` (`js/events.js`, descritto in `docs/EVENTS.md`), messo alle scelte che
passano l'acqua. In `js/3d/main.js`, `attraversaAcqua` cerca su 32 raggi fino a 80 m il primo tratto bagnato (fiume o
palude, largo al più 120 m; mare e laghi no) e il primo punto asciutto e libero da 3 a 18 m oltre la riva. Vince l'acqua
più vicina, poi la più stretta e la più vicina alla direzione del cavaliere; poi `posizionaCavaliere` (posa sicura, cavallo).
- Browser, seme 570549, fiume a 53250,72750: 6 prove su 6 dall'altra parte (12–27 m, 3,5–16 m d'acqua in mezzo), arrivo
  asciutto e libero. Nessun errore.
- Resta: la tappa del guado si apre ovunque fuori dai luoghi (`dove: { fuori: true }`), anche lontano dall'acqua; lì
  il passaggio resta solo racconto.

## Villaggi con servizi e porte che rispondono; luoghi lungo le strade (07/12/2026) — fatto, da provare

Richiesta dell'utente («il mondo è troppo spoglio»; il villaggio accanto alla rocca non aveva interazioni):
- **Servizi** (`js/mondo/villaggi.js`, `SERVIZI`): osteria in ogni paese (nelle frazioni un'osteria più piccola; nelle
  frazioni in forte pendio si scava fino a `terrazzo.ripiego` m), fabbro sempre nei villaggi e in circa una frazione su
  due, guaritore e merciaio (bottega nuova del kit) per grandezza. Pozzo sempre. Almeno due case anche nelle frazioni strette.
- **Porte**: ogni casa del paese risponde (`veglia.casa`: lavoro nei campi, un sorso d'acqua); fonte e lavatoio
  (`veglia.fonte`); osteria, fabbro, guaritore e merciaio come nei borghi. Il fienile per la notte è di MISSIONI.
- **Lotti prenotati** (`kit.prenota`): tettoie e pagliai di una casa non entrano nel lotto di un'altra né davanti
  alla sua facciata.
- **Luoghi lungo le strade** (`createSosteAPezzi`, un kit per blocco): casale, fienile, cappella, fonte, osteria di
  crocevia, con le capanne. Compaiono quando entrano i siti di STRADE-rete (`luoghiLungoStrade`).
- `VERSIONE_GENERATORE` +`paesi-servizi-2`. `tools/verifica_edifici.js --paesi` conta paesi senza osteria, con meno di
  due porte oltre l'osteria, porte senza risposta, sovrapposizioni e porte murate: 0 sui semi provati (9 dei 30;
  per scelta dell'utente niente giro completo).

## Vista da lontano rifatta (12/12/2026) — fatto, da provare

Segnalato dall'utente: dopo qualche km di strada la Carta mostrava solo una striscia stretta, mentre di persona si
vedevano la pianura e le montagne. Causa: nella linea di vista (`vistaDallAltura`, `js/mondo/viaggio.js`) ogni campione
copriva col rilievo più 6 m di chiome, anche in pianura. Dall'occhio a 1,8 m l'orizzonte si chiudeva dopo poche centinaia di metri.
- Due livelli, come chiesto: «scorto» (visto da lontano: solo il terreno, sfumato, senza luoghi né strade; disegno di
  G2 passo 5, invariato) e «conosciuto» (entro 250 m dal percorso, notizie, incarichi; invariato).
- Vista nuova: copre solo il rilievo; il punto guardato conta con 6 m di chiome o case; raggio 4 km + 1 km ogni 50 m
  sopra i dintorni (al più 15 km e la foschia del giorno); oltre il raggio si vedono i rilievi che si alzano abbastanza
  sopra l'occhio (1 km in più ogni 20 m), così le montagne alte da più lontano. Le creste coprono ciò che sta dietro.
- Coda delle viste (al più 64 punti): in cammino sulla Carta nessuna vista si perde perché un'altra è in corso.
- Storie già iniziate: `Conoscenza.vista` (salvata) dice con quale versione della vista è fatto lo scorto; se è vecchia
  (`VISTA.VERSIONE`), lo scorto si rifà dalle celle percorse, un punto ogni 1,5 km (al più 400), a fotogrammi.
- Misure. Node, seme 570549, rilievo fine, da cinque punti di pianura: 11–165 km² scorti per vista (prima 6–14). Dalla
  partenza (altopiano a 1070 m) 48 km²: il bordo del pianoro copre il fondovalle, il resto si scopre affacciandosi.
  Browser: un cammino di 12 km rifatto da una Storia vecchia → 9 viste, 306 km² scorti (6 km² percorsi), 19 s di
  sottofondo headless; 3–9 ms per vista in Node, divisi in 6 fotogrammi.
- Non fatto: grandi fiumi e laghi disegnati a sé nello scorto (oggi solo i colori del paesaggio per km).

## Cortili dei villaggi: oggetti, erba alta, animali (12/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (villaggi rustici): `js/3d/cortili3d.js`, chiamato da villaggio3d.js prima di chiudere il kit.
- **Oggetti** nel kit degli edifici (fusi nelle sue mesh per materiale: nessuna chiamata, una in più per la stoffa):
  lungo i muri cataste, botti, sacchi, ceppo con l'ascia e i ciocchi, panche, panni stesi; nei cortili pollaio (uno per
  cortile), carretto, letamaio, abbeveratoio, e fuori dai cortili recintati anche pagliaio e tettoia degli attrezzi.
  Abbeveratoi e letamai entrano nei `pozzi` del suolo vivo (fango attorno, #596).
- **Erba alta e ortiche** (coni sottili nel materiale 'verde' del kit) al piede dei muri e nei cantoni.
- **Animali**: galline attorno ai pollai (3–7), maiali e capre nei cortili, a volte un cane; una InstancedMesh per specie e
  per villaggio (≤ 4 chiamate), mostrate entro 150 m; movimento minimo nello shader (testa che becca o si abbassa, coda
  del cane), con il tempo da `aggiornaCortili` nel loop di main.js.
- **Punti**: dentro i cortili recintati di EDIFICI (#597: lungo i lati chiusi, i 4 cantoni, il mezzo), per le case senza
  cortile lungo retro e fianchi (`postiDaiLotti`). Ogni oggetto controlla lo spazio libero (case, aie, vie, piazza) e gli
  altri oggetti già messi.
- **Alberi da frutto nei cortili**: già da `alberiDentroMura` (i cortili sono spazio libero per `liberoAlberi`).

Misure. Node (seme 570549, 4 villaggi): mesh per villaggio 20–21 → 23–26, triangoli +4–15 mila (13–36 mila → 18–51
mila), animali 11–30. Headless (swiftshader, 8 direzioni), main → ramo: villaggio 99967,37811 chiamate 128,9 → 132,0,
triangoli 744 → 758 mila; partenza 146,6 → 146,9 e 618 → 620 mila; programmi +1 (animali) +1 (stoffa nei villaggi).

## Due vie a scelta nel viaggio sulla Carta (12/12/2026) — fatto, da provare

Richiesta dell'utente: anche da una strada verso un punto vicino a una strada, il percorso a volte tagliava dritto.
Ora, scelta la meta, si calcolano e si disegnano due vie (`cercaPercorso`, `opzioni.modo`; costanti in `VIE`):
- **Per le strade**: sul grafo dei tracciati delle strade (`grafoStrade`) dal vertice più vicino alla partenza a quello
  più vicino alla meta; i due tratti d'accesso per i campi. Se la via non c'è o supera 2× la distanza + 1 km, si ripiega
  sul percorso misto di prima (A* sulle celle, con le tratte in barca).
- **Per i campi**: A* su una griglia fine (125 m, più larga nei viaggi lunghi: al più 500.000 nodi) attorno a partenza
  e meta. Costo = lunghezza × bioma (campi aperti e strade pari; paludi ×1,6, boschi ×1,3) × (1 + (pendenza/0,25)²) +
  salita. Oltre pendenza 0,6 non si passa, né fra due nodi né nel posto (ripidità a ±25 m); sulle strade sì. Acqua
  più profonda di 0,9 m solo dove passa una strada (ponti); i guadi costano 400 m in più; il mare no. Poi la linea si
  raddrizza dove il tratto dritto non costa più del 3 % in più. Senza via (isole) ripiega sul misto.
- Tempo, km e Forza di ognuna con le regole di prima (`costiDelPercorso`); la salita dalla griglia fine.
- Riquadro: le due vie con ore, km e Forza; un clic sceglie (● / ○) e la linea segue quella scelta, l'altra resta
  disegnata sottile, grigio-blu a tratti lunghi (Carta e minimappa). La scelta resta per i viaggi dopo
  (`localStorage` `kd.viaViaggio`). Se le due vie quasi coincidono (in media a meno di 80 m l'una dall'altra e tempi entro
  il 6 %) se ne mostra una sola, con la nota «La via più comoda è la strada».
- Grafo delle strade corretto: i punti in comune fra più tracciati (incroci a T) si tengono sempre; prima cadevano fra
  due punti tenuti (uno ogni 20 m) e le strade che ci arrivavano restavano staccate (vale anche per il tracciato del
  percorso misto).
- Verifica in Node (semi 570549, 12345, 777; 27 coppie: luoghi a 4–20 km e punti di strada a 2–8 km): «per le strade»
  scarto medio dal tracciato delle strade 0,1–0,4 m (massimo per viaggio 1–9 m), 2 ripieghi su 27 (giro oltre 2× + 1 km);
  «per i campi» pendenza massima 0,49 sulla griglia del percorso e 0,59 campionando ogni 25 m (soglia 0,6). Tempi: per le
  strade 1–45 ms, per i campi 8–106 ms; il grafo delle strade ≈1 s una volta per Carta, fatto al caricamento
  (`preparaVie`). Browser: riquadro con le due vie, clic sull'altra via → linea, dettagli e scelta salvata cambiano;
  nessun errore.
### Le due vie ridefinite: il giro per le strade e la scorciatoia per i campi (18/12/2026) — fatto, da provare
Segnalato dall'utente (Dolomiti, meta a ~2 km fuori dalle strade): «per le strade» era una retta su una parete di ~500 m.
Causa: senza una via sul grafo (o con il giro oltre 2× + 1 km) `cercaPercorso` ripiegava sul percorso misto, che va per
le celle della Carta (1 km nella modalità reale) e non guarda la griglia fine: 2–4 punti in retta, pendenze fino a 0,94
(Node, Dolomiti: 53 coppie su 60 a 1–3,5 km). Con l'utente le due vie sono state ridefinite:
- **Per le strade**, il giro largo che si tiene alle strade il più possibile (anche per un passo): un solo A* sul grafo,
  dove salire sulla strada dalla partenza e scenderne verso la meta costano `VIE.fuori` (3)× la distanza, fra i vertici
  entro max(2 km, 40 % della distanza) da partenza e meta: si sale sulla strada più vicina verso la meta e la si lascia
  dove conviene. Tetto al giro (chiesto dall'utente dopo la prima versione, senza): 3× la distanza + 2 km (`VIE.giro`,
  `giroPiu`); oltre, la riga resta spenta con «troppo lunga (N km)» e «la strada c'è, ma gira troppo». I tratti fuori strada per i campi (dritti fino a 150 m se non ripidi); un accesso
  impraticabile esclude quel vertice e si riprova (fino a 4 volte). Senza strade attorno: la riga resta nel riquadro,
  spenta («nessuna strada utile», `disponibile: false`, deciso con l'utente), con i campi già scelti e la nota «Non ci
  sono strade qui attorno: si va per i campi». Mai più il ripiego sul misto.
- **Per i campi**, la scorciatoia che azzarda salite e forcelle: penalità della pendenza più leggera (`pendenzaScala`
  0,25 → 0,4), limite 0,6 invariato, strade usabili. La partenza e il nodo d'arrivo possono stare su un pendio; ogni
  passo fra due nodi e ogni retta del raddrizzamento si campionano ogni 25 m (prima solo i capi: le diagonali di 177 m
  scavalcavano pareti). Senza via ripiega sul misto solo se prende una barca, altrimenti «Non c'è una via praticabile
  fin là: l'acqua o le pareti sbarrano il passo».
- Verifica (`tools/verifica_vie.js`, ora con `--reale`, coppie di punti qualsiasi a 1–3,5 km `--fuori`, vie diverse,
  pendenze fuori strada di entrambe; tolleranza +0,1 sulla soglia perché campiona su punti diversi dal percorso):
  - mondo generato (570549, 12345, 777; 49 coppie): nessun errore; vie diverse 38 su 43; per le strade spenta 6 volte
    (tutte fra punti fuori strada); pendenza fuori strada 0,52 per le strade, 0,59 per i campi; giro fino a 5,2×.
  - Dolomiti (570549, 12345; 40 coppie): vie diverse 29 su 34; spenta 6 volte (punti fuori strada); pendenza fuori strada
    0,69 per le strade, 0,66 per i campi; giro fino a 6,7×. Un errore vecchio: un tratto di strada del grafo di ~100 m a
    38 m dal tracciato (da guardare a parte).
  - Valichi delle Dolomiti (le due valli di ognuno, seme 570549): per esempio da 17500,50500 a 20500,31500 per le strade
    54,7 km per le valli (al più 1669 m), per i campi 23,6 km per la forcella a 1790 m.
  - Tempi: per le strade 15–100 ms (la prima volta per Carta ~1–2 s: il grafo, fatto al caricamento con `preparaVie`),
    per i campi 8–240 ms.
  - Con il tetto (`verifica_vie.js`, stesse coppie): generato, 1 spenta per il tetto su 49 (25,9 km per 4,9 km in linea
    d'aria), giro massimo rimasto 2,9×; Dolomiti, 2 su 40 (13,5 km per 2,0; 34,6 per 7,8), giro massimo 3,4×; valichi
    delle Dolomiti, 2 su 27 (32,0 km per 9,8; 67,4 per 17,0). La catena montuosa (19,2 km in linea d'aria, 54,7 per le
    strade) resta sotto il tetto (59,6 km).

### Al Pelmo: strade cercate fino alla distanza del viaggio, e i tempi fuori strada (19/12/2026) — in parte fatto
Segnalato dall'utente (Dolomiti, attorno al Pelmo): «nessuna strada qui attorno» con strade a 2–3 km, e 9,5 ore per 6,4 km.
- Strade: si sale sulla strada fra i vertici entro max(2 km, 40 % della distanza) dalla partenza (`partenzaFrazione`) e
  se ne scende fra quelli entro max(2 km, la distanza intera) dalla meta (`arrivoFrazione`); scendere costa 6× la
  distanza (`fuoriArrivo`; salire 3×), così si lascia la strada nel punto più vicino alla meta e non si taglia per i
  campi (con 3× la catena montuosa diventava 20,8 km con 5 fuori strada; con 6× torna 54 km quasi tutti su strada).
  Verifica: generato 49 coppie, nessun errore, vie diverse 40 su 44, 5 senza strade; Dolomiti 38 coppie, nessun errore,
  vie diverse 25 su 26, 12 senza strade (2 per il tetto). Al Pelmo (100638,50738 → 105138,47238): per le strade 8 km
  (4,8 su strada), per i campi 7,5 km.
- I km mostrati sono la linea disegnata (8,29 km; 8,45 col rilievo).
- Tempi [da decidere con l'utente]: le 9,5 ore vengono dalla scala del tempo (`METRI_PER_PASSO` 4860 = 1,62 km/h anche su
  strada, allineata alla corsetta della Scena) per i fattori fuori strada (bosco 1,6, roccia 2,5, neve 3) più la salita
  (6,7 m per metro). Opzioni misurate al Pelmo (per i campi, 7,5 km +629 m): com'è 9,4 h Forza 51; fattori più leggeri
  9 → 8,2 h Forza 45; fattori più leggeri e Carta a 4 km/h (`METRI_PER_PASSO` 12000) 3,3 h Forza 45, ma la Carta non
  sarebbe più allineata alla Scena.

### Per i campi come un sentiero (19/12/2026) — fatto, da provare
Segnalato dall'utente (schermo della Carta): «per i campi» faceva lunghi rettilinei in diagonale sui pendii e correva
accanto alle strade senza prenderle; deve fare a grandi linee quello che farebbe un sentiero, seguire una strada
incontrata e lasciarla per una scorciatoia. I tempi del viaggio restano com'erano (scelta dell'utente: cambiarli
toccherebbe economia e meccanismi).
- La scelta della via usa gli stessi fattori del tempo e della Forza (`fattoreFuori`: strada 1, pianura 1,3, bosco 1,6,
  roccia 2,5, neve 3; prima pianura e strada pari, e in più `piu` per bosco e palude): una strada vicina conviene e si segue.
- Raddrizzamento solo fino a `drittoMax` (300 m) e al più l'1 % di costo in più (prima 3 %, senza limite di lunghezza).
- Angoli smussati fuori strada (Chaikin, 2 giri), tranne dove l'angolo tagliato salirebbe oltre 0,6; i tratti su strada
  rifatti sul tracciato vero (`sulleStrade`).
- Penalità della pendenza più leggera (`pendenzaScala` 0,4 → 0,6), il resto la fa il limite di 0,6 fra i nodi.
- Il riquadro propone una sola via («La via più comoda è la strada») anche quando per i campi non si risparmia né tempo
  né Forza.
- Verifica (`verifica_vie.js`, ora con il rettilineo fuori strada più lungo, la parte su strada e i casi «peggio delle
  strade»): generato 50 coppie, nessun errore, rettilineo più lungo 7,5 km → 360 m, su strada il 42 → 62 % dei metri,
  vie diverse 23 su 39, peggio delle strade 6; Dolomiti 44 coppie, nessun errore, 7,4 km → 302 m, 53 → 72 %, vie
  diverse 24 su 35, peggio delle strade 11. Catena montuosa (17500,50500 → 20500,31500): per i campi 25 km di cui 16,6
  su strada. Per i campi 8–160 ms.

### Carta in Storia centrata sul cavaliere (21/12/2026) — fatto, da provare
Richiesta dell'utente: aprendo la Carta (M) all'inizio la rocca di partenza stava a N/S/E/W del centro della vista, e si
capiva subito in che parte del mondo si è. In Storia (in Libera nulla cambia):
- a ogni apertura la vista è centrata sul cavaliere (o sul segnalino in viaggio), allo zoom dell'ultima volta (la prima
  volta ×12, come «Centra sul cavaliere», che resta per tornarci dopo aver trascinato);
- la vista non si ferma al confine: si trascina fino a un mondo intero oltre, dove c'è solo la nebbia uguale all'ignoto
  (già disegnata così, nessun confine visibile); niente pulsante «Vista intera»; la riga in alto dice solo lo zoom (non
  più le misure del mondo). Al cursore oltre il confine «terre ignote», come nell'ignoto.
- La minimappa in Storia mette la nebbia anche oltre il confine e segue il cavaliere: non rivela il bordo.
- Misura (headless, seme 570549): centro della vista e cavaliere coincidono (scarto 0,000 km) alla partenza, al luogo
  più a nord, a quello più a sud e a quello più vicino al centro; nessun errore.

### Minimappa trascinabile (21/12/2026) — fatto, da provare
Richiesta dell'utente: anche la minimappa si sposta trascinando col mouse (prima era bloccata sul cavaliere e un clic
proponeva il viaggio). Trascinando oltre 5 px (`MINIMAPPA.trascina.sogliaPx`) la vista si sposta (al più 5 km o 4 viste
dal cavaliere); un clic senza trascinare resta com'era (piccola: si allarga; allargata: viaggio o meta). La vista torna
sul cavaliere da sola dopo 5 s senza trascinare (`ritornoMs`). Il cavaliere fuori vista resta sul bordo, verso dov'è.
In Storia oltre il confine c'è la stessa nebbia dell'ignoto (già così). Nella pianta del luogo niente trascinamento.
Prova headless (seme 570549, Storia): trascinata di 60×40 px a 4 m/px → scostamento 240×160 m, stato invariato; dopo
7 s di nuovo 0; un clic allarga la piccola; nessun errore.

### Per i campi segue il terreno (21/12/2026) — fatto, da provare
Segnalato dall'utente dopo «Per i campi come un sentiero»: una via per i campi saliva per km in linea perfettamente dritta
attraverso colline. Non era un ripiego: la griglia della ricerca va in 8 direzioni e il raddrizzamento metteva in fila
pezzi da 300 m con la stessa direzione (la misura di prima guardava il pezzo singolo, non la fila: 360 m; la fila era
fino a 4,4 km). Ora, solo per la via per i campi (e per gli accessi alle strade, che la usano):
- terreno «ruvido» che la Carta non mostra: il costo dei campi varia di ±35 % con un rumore fisso per mondo (onde di
  900 m, `ruvido`, `ruvidoOnda`), così la via piega attorno a macchie e gobbe;
- pendenza più pesante nella scelta (`pendenzaScala` 0,6 → 0,3): segue il pendio invece di tagliarlo;
- serpeggiare: fuori strada ogni corsa si ricampiona ogni 100 m e ogni punto si scosta di lato fino a 90 m (rumore fisso,
  onde di 700 m; meno ai capi), solo se i pezzi restano sotto la pendenza 0,6 e fuori dall'acqua profonda;
- pulizia finale: un pezzo troppo ripido perde un punto se il pezzo che resta è sotto la soglia.
Il percorso si calcola quando si sceglie la meta, quindi vale anche per i mondi salvati (il rumore usa il seme del mondo).
Verifica (`verifica_vie.js`, ora il rettilineo è la fila di pezzi che piegano meno di 5°, e «su rilievo» se la quota
lungo la fila varia oltre 60 m; il primo e l'ultimo pezzo corti, che toccano cavaliere e meta, non contano per la
pendenza): 30 semi del mondo generato, 501 coppie (luoghi, punti di strada, punti qualsiasi a 1–3,5 km): rettilineo fuori
strada più lungo 1,5 km (prima, su 3 semi, 4,4 km), su rilievo 1,5 km; vie diverse 271 su 381; per i campi peggio delle
strade 102 volte (il riquadro allora propone solo le strade). Dolomiti (2 semi, 37 coppie): rettilineo 843 m (prima 2,7
km), su rilievo 641 m. Restano: per i campi un pezzo a 0,98 (generato) e due a 0,72–0,73 (Dolomiti) dove il terreno
stesso è ripido fra due nodi; per le strade 0,78 e 0,71 negli accessi (come prima).

## Vista dalle vette (12/12/2026, seconda segnalazione) — fatto, da provare

Segnalato dall'utente: in cima a una montagna innevata vedeva nella Scena pianura, fiumi e lago a molti km, ma la Carta
li lasciava in nebbia. Cause e correzioni:
- **La vista nella Scena non partiva mai**: la prima volta l'ultima vista valeva NaN e `hypot(NaN) >= 200` è falso; lo
  scorto veniva solo dal cammino sulla Carta e dal ricalcolo dal percorso. Ora la prima vista parte subito, poi ogni
  200 m, salendo di 25 m, o fermandosi 1,5 s a 20 m dall'ultima (`aggiornaConoscenza`); di notte si riprova dopo.
- **Raggio**: al più 30 km (prima 15), 1 km ogni 25 m sopra i dintorni (prima 50), misurati su tre anelli (2, 5 e 10 km:
  una vetta domina anche la pianura lontana, non solo i suoi pendii). La foschia del giorno (40–150 km) non limitava.
- **Raggi più fitti** nelle viste lunghe (uno ogni 400 m al bordo: 472 raggi a 30 km), senza spicchi vuoti.
- `VISTA.VERSIONE` 3: le Storie già iniziate rifanno lo scorto dal percorso salvato.
- Misure: Node, seme 570549, vetta a 79500,52500 (4148 m, 3300 m sopra i dintorni, mare e laghi entro 20 km): scorti 500 →
  1980 km², acqua 57 → 301 km², pianura sotto i 500 m 346 → 1610 km²; 32 ms per vista, divisi in 16 fotogrammi. Browser:
  cavaliere fermo sulla vetta → la vista parte da sola, 1980 km², nessun errore.

## Massi e sassi più ricchi (12/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: i massi sparsi erano troppo semplici, con poche facce grandi e piatte. Ora `rocciaRicca`
(vegetazione3d.js): icosaedro più suddiviso (massi vicini 320 facce, sassi vicini 80), rumore liscio sui vertici in due
ottave (gobbe e scaglie), 4–7 piani di frattura che lasciano facce piane, base spianata sotto il suolo; colore per faccia
con toni diversi, licheni a chiazze (grigio-verdi o gialli) sulle facce in alto e macchie scure d'umido.
- **LOD senza chiamate in più**: masso 3 varianti ricche fino a 60 m e, oltre, le 3 forme semplici di prima (dettaglio 0,
  stesse proporzioni); sasso 2 varianti ricche fino a 30 m e una semplice condivisa fino a 100 m (prima 3 varianti in un
  livello: stesse 3 chiamate).
- Le altre geometrie della vegetazione restano identiche al bit (verifica in Node: 56 su 56): le forme di prima si
  costruiscono lo stesso perché il generatore casuale avanzi uguale.
- Il primo tentativo dava ai massi lontani le forme medie di prima (80–100 triangoli): nella pietraia +180 mila triangoli
  (+22 %). Con le forme lontane semplici:

Headless (swiftshader, 8 direzioni), main → ramo: bosco 59500,44500 chiamate 82,6 → 80,6, triangoli 810,0 → 810,4 mila;
partenza 147,1 → 144,1, 620,0 → 619,8 mila; pietraia 42660,65320 95,3 → 95,3, 801,2 → 803,5 mila.

## Strade sospese sul terreno (12/12/2026) — fatto, misurato, da provare

Richiesta del cardine (dopo il caso del seme 23): dove il terreno sta più di 0,5 m sotto la carreggiata la strada resta
sospesa e si vede. Classificati in Node i casi del seme 570549 (campioni ogni 4 m su asse e bordi, fuori dall'acqua,
approdi già corretti da ACQUE in #616): 319, di cui ~240 in un solo nodo (42991,54213), 5 sul piano di un luogo,
3 a un approdo o alveo, il resto sparso. Due cause nel nodo, tutte e due di STRADE:
- **Piazzale di un tornante sopra un'altra strada**: il mezzo disco piano alla quota della curva (mulattiera, 760,7 m)
  copriva la carreggiata di una carrareccia 3,5 m più su e la tirava giù. Ora il piazzale cede alla carreggiata e alla
  banchina di un'altra strada a quota diversa (oltre 0,5 m, `PIAZZALE_CEDE`, `stradeVicine`).
- **Doppioni non fusi**: carrareccia e mulattiera con lo stesso capo correvano appaiate entro 1,3 m per ~1,5 km, a quote
  diverse fino a ±4 m. `fondiConvergenti` le aveva viste ma scartate: nessun punto d'innesto valido dall'ultimo punto
  affiancato. Ora, se l'innesto non riesce, si taglia all'ultimo punto (verso fuori) in cui le due strade si toccano già
  (entro `FUSIONE.tocca` 3 m e `toccaQuota` 0,5 m di quota): un passo basta.
- Seme 570549 (campionamento fitto): 319 → 80 casi; il peggiore fuori dai luoghi 3,4 → 0,97 m.
- **Verifica del mondo** `verificaStrade` (scena.js, `VERIFICA_STRADE`, nelle verifiche del Worker e della pagina):
  ogni 4 punti del tracciato fine (20 m), asse e bordi a 0,8 della semilarghezza, fuori da acqua, ponti e guadi; errore se i
  punti col terreno oltre 0,5 m sotto la strada superano lo 0,05 % o se uno sta oltre 3 m sotto. ~1 s per mondo.
- Misura sui 30 semi (570549 e 1–29, generazione come il gioco), main → ramo: punti sotto 643 → 604 su ~4 milioni;
  semi con un caso oltre 2 m 9 → 6; 570549 36 → 19. Frazione massima 0,027 % (soglia 0,05 %).
- Restano: seme 22, 38276,27551, una carrareccia e una maestra che si incrociano 7 m l'una sopra l'altra senza ponte
  (difetto del tracciato, anche in main: la verifica lo segnala); seme 570549, 105315,20339, 2,5 m sul piano di un luogo
  (la strada arriva più alta del terrapieno); il resto sotto i 3 m, sparso (incroci a quote diverse).
  `VERSIONE_GENERATORE` `+piazzali-cedono-1+fusioni-tocca-1`.
- Seguito (12/12/2026): il caso del monastero (570549, 105315,20339, 2,5 m) era un falso allarme della verifica: sull'asse,
  alla porta e lungo la rampa, strada e terreno coincidono; il campione sul bordo della carreggiata cadeva sul muro, dove
  comincia il terrazzo più basso accanto. `verificaStrade` ora salta i primi e gli ultimi punti di ogni tratto (porte,
  incroci). L'incrocio del seme 22 (38276,27551) resta: una carrareccia attraversa la gamba bassa di un tornante della
  maestra e, dopo oltre 300 m lontana, ne sfiora la gamba alta 6 m più su; nessuna quota soddisfa i due contatti. Provati
  e scartati (30 semi, nessun guadagno netto o peggioramenti in altri semi, fino a +2 s per mondo): quota comune agli
  incroci a X, raccordi delle fusioni che non passano sul tronco, ripiego della fusione a 4 m. Serve rifare il tracciato
  (la fusione guarda solo il tratto affiancato dal capo).

## Erba a macchie (12/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (dal cardine): i ciuffi isolati sul terreno aperto erano pochi e non rendevano l'idea; meno erba
sparsa, concentrata in macchie fitte dove ha senso, e terra nuda e sassi su pendii e sentieri. In `erbaAttorno`
(`js/mondo/vegetazione.js`, costanti `VEGETAZIONE.macchie`), sopra la densità di prima (`D.erba`):
- **prato aperto**: resta un decimo dei ciuffi (`sparsa`);
- **macchie fitte**: 2,4 volte, dove un rumore su ~9 m supera la soglia (circa un quinto del prato);
- **fasce fitte** (2,2 volte): bordo delle strade da 0,2 a 1,6 m oltre la carreggiata (niente oltre 3,2 m), piede dei
  terrapieni di rocche, borghi e villaggi (0–1,5 m oltre la scarpata), rive (entro ~6–14 m dall'acqua), margini del bosco
  e radure (bosco attorno 0,12–0,75), anello sotto gli alberi isolati (da 0,8 a 3,2 m dal tronco per la scala
  dell'albero, dove il bosco attorno è sotto 0,3);
- **pendii** 16–30°: erba fino a −75 %, ciottoli fino a +150 %; ciottoli +120 % sul bordo delle strade (0–1,6 m).
Il conto si ferma appena il ciuffo è deciso; la distanza dalla strada si legge prima al vertice più vicino (una volta
per vertice), gli alberi da una griglia di 8 m: in Node il cerchio intero di 70 m costa 1–11 ms (prima 5–8), diviso in
32 fasce. Stessi ciuffi tornando nello stesso punto (hash e rumore del mondo).

Misure. Node (seme 570549, cerchio di 70 m), ciuffi main → ramo: bosco 59500,44500 558 → 156, partenza 2986 → 1127,
prato 42500,53500 4997 → 1472, villaggio 99967,37811 4792 → 2365; ciottoli in pietraia 42660,65320 1444 → 2816.
Headless (swiftshader, 8 direzioni), main → ramo: bosco chiamate 80,6 → 80,6, triangoli 810 → 794 mila; partenza
144,1 → 144,1, 619 → 572 mila; prato 93,6 → 93,6, 891 → 767 mila. Programmi uguali; nessun errore.
Non fatto: piede dei muri dentro i luoghi (lo fanno i cortili e gli edifici); terra nuda sui pendii nello shader del suolo.

## Grotta curata (13/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (dal cardine, luoghi curati, il primo dei tre: grotta, rovina, tumulo). In `createMisteroAPezzi`
(rovine3d.js, `MISTERI.grotta`):
- **Antro più fondo**: fasce fino a 9,8 m (prima 6,4), buio graduale (nero pieno da ~6 m, prima da 2,7 m): l'ingresso
  ha profondità invece di un fondo nero subito dietro l'arco.
- **Roccia a strati** sul fronte: corsi di lastre orizzontali (spessore 0,32–0,55 m) ai lati dell'arco e sopra, ogni
  corso con il suo tono e un'uscita diversa (cengie), che seguono la curva dell'arco senza chiuderlo.
- **Muschio** sulle facce in alto delle rocce (stipiti, massi del mucchio, cengie, detriti della soglia).
- **Detriti** sulla soglia e nel primo tratto dell'antro, **radici** che pendono dal ciglio, **ciuffi** sulle cengie.
- **Una traccia**: fuoco spento sotto la volta (cenere, cerchio di sassi, tizzoni; 60 %) o ossa con un giaciglio di
  terra raspata.
- **LOD**: `THREE.LOD` alla quota del luogo; entro 70 m (`vicino`) la forma intera, oltre quella di prima (senza strati,
  detriti, radici, ciuffi, traccia). Stessa chiamata e stesso materiale; per la camera (occlusori) la forma semplice.
Seguito di #629 (STRADE-TERRENO, terra nuda sui pendii): niente ciuffi d'erba dai 30° (`macchie.pendioErba` 1).

Misure. Node (seme 570549, 11 grotte): triangoli medi 1750 → vicino 3600, lontano 1730; 16 → 23 ms a grotta.
`verifica_edifici.js --grotte` su 3 semi: 37 grotte, imboccature tutte aperte. Headless (8 direzioni), main → ramo:
grotta 102079,81050 chiamate 77,75 → 78,25, triangoli 551 → 552 mila; partenza invariata (145,1; 572 mila). Nessun errore.

## Rovina curata (13/12/2026) — fatto, misurato, da provare

Richiesta dell'utente (dal cardine, luoghi curati, il secondo). In `createRovinaAPezzi` (rovine3d.js, costanti in `ROVINE`):
- **Muri crollati a strati**: ogni tratto di `muroRotto` è fatto di pezzi di 0,6 m con la cima a un numero intero di corsi
  (0,36 m), uniti quando hanno la stessa cima: il muro si sgretola a gradini, non con una cima obliqua.
- **Archi a conci** su pilastri (`arco`): portale nella facciata della chiesa e, a volte, l'arco trionfale davanti
  all'abside; porta del castello sul primo lato della cinta; porta ad arco nel muro più alto della torre, chiusa sopra
  dal muro; porta di una casa nel villaggio. A volte mancano 2–3 conci da una parte, caduti lì sotto.
- **Conci caduti** al piede dove il muro è crollato o scende di più corsi, dalle due parti.
- **Edera** a colonne sulle facce dei muri più alti di 1 m (il 30 % dei pezzi).
- **Il bosco se la riprende**: 7–8 alberi giovani fra i muri e nelle case senza tetto (`ALBERI_MURA.rovina`, a ≥ 1,6 m
  dai muri, entro 7 m; mai sotto gli archi), con le latifoglie della vegetazione (nessuna chiamata in più per gli alberi).
- **Un dettaglio per tipo**: chiesa, altare con la mensa nell'abside e campana di bronzo a terra fuori dalla facciata;
  castello, pozzo nel cortile; torre, scala a gradini contro il muro di fronte alla porta; villaggio, pozzo fuori dalle
  case e macina appoggiata a un muro (una casa su tre).
- **LOD** (`THREE.LOD` alla quota del sito): entro 80 m pietra con i conci caduti e i pezzi colorati (edera, bronzo,
  bocche dei pozzi: una chiamata in più solo da vicino); oltre, la sola pietra dei muri e degli archi.
- **Difetto corretto**: i pezzi in pietra delle rovine (e dei muri rotti dei luoghi abbandonati) restavano attorno
  all'origine del blocco, cioè si disegnavano al centro del blocco e non sul sito (le collisioni erano giuste); ora sono
  sul sito, come era stato corretto per grotte e luoghi del fantastico.

Misure. Node (seme 570549), triangoli medi per variante, prima → vicino / lontano: chiesa 639 → 2676 / 1182, villaggio
1650 → 4036 / 2085, castello 1026 → 3496 / 1704, torre 420 → 879 / 747. Headless (8 direzioni), main → ramo (in main la
rovina non era al suo posto, quindi non si vedeva): chiesa 75900,59900 chiamate 52,1 → 59,4, triangoli 1467 → 1498 mila
(la maggior parte: gli 8 alberi, che accendono le latifoglie dove prima non ce n'erano); castello 70700,47100
68,4 → 72,1, 631 → 655 mila; partenza invariata. Programmi +1 (pezzi colorati). Nessun errore.

## Rovine: su terreno percorribile, pezzi colorati al loro posto (13/12/2026) — fatto, da provare

Segnalato dall'utente dopo #639: rovine su pendii non percorribili (una chiesa sul 166 %); «pezzi verde chiaro sospesi»
e la bocca nera del pozzo «altrove, a 1 m da terra».
- **Posto** (`js/mondo/siti.js`, `PENDIO_ROVINE`): per rovine e luoghi abbandonati il modo 'alto' guarda anche il
  dislivello nell'ingombro (8 direzioni a 12 m) e scarta il punto oltre 0,22; fra i buoni vince il più alto, con un poco
  di preferenza per il più piano. Su 5 semi (171 siti, stesso numero): pendenza nell'ingombro oltre 0,25 da 86 a 0.
  `VERSIONE_GENERATORE` +`rovine-piane-1` (vale per i mondi nuovi).
- **Pezzi colorati** (edera, campana, bocche dei pozzi): erano spostati di quanto il sito dista dal centro del blocco
  (la traslazione per il LOD toglieva ox, oz a pezzi che non li avevano). Ora al loro posto.
- **Edera** più scura (colori lineari 0,035–0,09): prima sembrava lastre verde chiaro.

- 13/12/2026 (segnalato dall'utente: «Parti» non si riconosceva fra le scelte): le due vie in cima (un clic sceglie e
  basta), sotto un pulsante pieno rosso «Parti per le strade» / «Parti per i campi» (o «Parti» con una sola via);
  Invio lo sceglie (`primaria` nelle scelte della Carta del cronista, `interfaccia.js`).

## Fiumi nel terreno visto da lontano (13/12/2026) — fatto, da provare

Richiesta dell'utente: da un'altura, ciò che si vede oltre i 15 km (laghi, mare, fiumi, montagne) deve uscire dalla nebbia
della Carta, anche non preciso. Mare, laghi e rilievo c'erano già nei colori dello scorto (celle da 1 km) e la vista arriva
a 30 km (#608). Mancavano i fiumi: ora quelli con bacino da 150 km² in su (`SCORTO.fiume` × soglia) si disegnano nelle
celle scorte e non ancora conosciute (500 m, azzurro `SCORTO.coloreFiume`), poi la sfumatura li ammorbidisce. Vale per Carta
e minimappa (stessa immagine, `immagineScorto`).
- Browser, seme 570549, vetta a 79500,52500 (di giorno): 7916 celle scorte (1979 km²), 221 celle di fiume (55 km²); immagine
  rifatta in 15 ms, una volta per vista. Nessun errore.

## Minimappa aperta all'avvio, tutte le strade nella pianta del borgo (13/12/2026) — fatto, da provare

Decisioni e segnalazioni dell'utente:
- **All'avvio la minimappa è sempre aperta, piccola** (lo stato salvato non si riprende più; lo zoom sì). Allargata, non
  sale oltre il diario in alto a destra, nastro compreso (`MINIMAPPA.nastro`, 26 px), e si riadatta quando il diario
  cambia altezza (controllo ogni 0,5 s in `aggiorna`).
- **Pianta del borgo con tutte le strade** («se ne vedono solo alcune»): prima i vicoli erano esclusi. Ora via, anello e
  vicoli (più sottili), più i tratti delle strade del mondo dentro le cinte (fino alla porta e oltre).
- Browser, seme 570549, Borgo di Ashtor: minimappa piccola all'avvio con lo stato salvato «icona»; pianta con 3 vie
  (via, anello, strada del mondo) e 2 vicoli = tutte le strade del borgo; allargata a 1920×1080, bordo alto a 375 px
  sotto il diario (337 px + nastro). Nessun errore.

## Posti naturali singolari, forme 3D (17/12/2026) — prima parte fatta, da provare

Lavoro approvato dall'utente (dal cardine): le forme del sito `naturale` (generatore di MONDO, testi e logica in
`js/data/naturali.js` di MISSIONI), nel modulo nuovo `js/3d/naturali3d.js`. Contratto: sito `{ id, tipo: 'naturale',
variante, x, z, ... }`; varianti `albero`, `masso`, `polla`, `cascata`, `sperone`, `radura`, `alveare`, `stagno`,
`tana`, `pietraIncisa`; il centro è il punto dove si preme E (MISSIONI: entro 6 m), senza collisioni entro 3 m (la forma
sta a monte, a 4–8 m); ogni forma si nota da 100–200 m. Le forme seguono i testi già scritti (MISSIONI, #664).
- **Una chiamata per posto**: facce piatte e colore per vertice, un materiale solo per tutti i posti (creato al primo
  uso). `THREE.LOD` alla quota del sito: entro 90 m la forma intera, oltre una semplice. Main: nel giro dei siti come le
  grotte; vegetazione fuori da un cerchio per variante (`PIANO_NATURALI`: la quercia isolata, 24 m).
- **Albero**: quercia enorme e isolata; tronco di 2,7–3,5 m di diametro a solchi, piede scuro con chiazze di muschio,
  radici a contrafforte muschiose, cavità buia verso il centro, 4–6 rami grossi, chioma a lobi larga ~25 m, alta ~18 m.
- **Masso**: grande come una casa (largo 6–7 m, alto ~5), granito chiaro a cuscino con muschio e licheni, un foro
  passante al piede (luce ~0,7–0,9 m) girato verso il centro; sassi caduti attorno. La forma estrusa è suddivisa
  (`suddividi`: lati ≤ 0,8 m da vicino, 1,7 da lontano) perché la rugosità abbia vertici su cui lavorare.
- **Sperone**: ripiano di roccia piano in cima che sporge verso valle a prua per 7–10 m (`sito.vista` o la discesa),
  ci si sale (`quotaSuolo`, passato a `componiSuolo`); rocce sotto, ometto di sassi in punta, pino piegato alla radice.
- **Pietra incisa**: lastra ritta alta quanto un uomo (1,85–2,1 m), sola nell'erba, un poco storta; sulla faccia verso
  il centro una mano aperta incisa (~0,45 m) e segni generici (un cerchio, coppelle, tratti).
- **Tana** (di lupo): albero caduto con la ceppaia rivoltata in piedi (si vede da lontano), sotto una buca larga
  ~1 m sotto il cumulo di terra, ventaglio di terra smossa, ossa.
- **Prova**: `?seme=570549&visita&centro=x,z&naturali=prova` mette le varianti fatte in due file attorno al punto (a
  32 m a nord e a sud, 42 m l'una dall'altra).

Misure. Node (seme 570549, due punti): triangoli vicino / lontano: albero 4442 / 1606, masso 4546 / 1300, sperone
690 / 582, pietra 296 / 176, tana 563 / 269; 4–54 ms a posto (a pezzi). Centro libero: 0 urti entro 3 m in 16
direzioni × 7 raggi. Headless (60014,73868, con e senza `&naturali=prova`, prima versione): chiamate 153,4 → 153,6,
triangoli invariati (la vegetazione tolta dai cerchi compensa), programmi uguali, nessun errore.
Terza parte: radura e alveare (sotto).

**Seconda parte: le acque (17/12/2026).** Polla, cascata e stagno: una seconda mesh per posto, d'acqua
(`MeshPhongMaterial` trasparente, colore e alfa per vertice, un materiale per tutti i posti); la corrente della cascata è
schiuma che scorre nello shader (`aFlusso`, `aScorre`, tempo da `aggiornaNaturali` in main.js). Le varianti non ancora
fatte restano vuote (con la sola #665 finivano nel ramo della tana).
- **Polla** (testi: acqua limpida e fredda in una conca fra i sassi, niente vapore): fondo di ciottoli e sabbia visto
  attraverso l'acqua chiara, corona di sassi muschiosi più grossi a valle, masso della sorgente a monte con il filo
  d'acqua, rivolo a valle fra fango e crescione verde vivo, felci.
- **Cascata** (testi: l'acqua salta da una lastra di roccia in una pozza verde): dal `ciglio` e `dir` del generatore
  (#666), lastra sporgente, gradino di massi sotto, pareti di massi muschiosi ai lati, getto a parabola largo 2–2,6 m,
  velo d'acqua sopra il labbro, pozza verde con la schiuma dove il getto la tocca. Il centro sta sulla riva della pozza
  (6 m a valle del piede, 6–11 m di fianco). Se il terreno non scende di 2,6 m la lastra si alza (pagina di prova).
- **Stagno** (testi: acqua scura e ferma, orlata di canne): specchio irregolare di 5–6,5 m a livello del terreno al
  centro (dove il terreno sale la riva è naturale, dove scende un argine di fango), canneti alti 1,4–2,3 m a ciuffi con
  le pannocchie scure, ninfee.
Misure. Node: triangoli vicino / lontano (acqua compresa): polla 709 / 249, cascata 1459 / 1304, stagno 844 / 272; 2
chiamate per posto d'acqua. Headless (60014,73868, senza → con le 8 forme di prova): chiamate 153,4 → 152,5 (la
vegetazione tolta dai cerchi compensa), triangoli 599 → 569 mila, programmi 60 → 62 (acqua), nessun errore.

**Terza parte: radura e alveare (17/12/2026).** Con queste le dieci varianti hanno tutte una forma.
- **Radura** (testi: in mezzo al bosco, rovi carichi di more e funghi, insieme): 4–6 macchie di rovi a 5–8,5 m dal
  centro (lobi schiacciati scuri, more nere e qualcuna rossa), un ceppo con i porcini attorno, un cerchio di funghi
  chiari nell'erba, fiori sparsi; il bosco resta fuori per ~20 m (`PIANO_NATURALI.radura` 1,7).
- **Alveare** (testi: tronco cavo con una spaccatura e le api, un filo di miele): vecchio tronco morto grigio chiaro
  (si nota fra il verde) alto 6–8,5 m, spezzato in cima a punte, cavo; la spaccatura scura verso il centro con i favi
  dorati, il miele che cola, funghi a mensola, un ramo spezzato; 26 api che volano attorno alla fessura (tetraedri,
  volo nello shader con il tempo di `aggiornaNaturali`; una chiamata in più, solo entro 90 m).
Misure. Node: triangoli vicino / lontano: radura 5122 / 1670, alveare 327 / 151 (+ 104 delle api). Centro libero: 0
urti su 2 punti × 10 varianti. Headless (60014,73868, senza → con le 10 forme di prova): chiamate 153,6 → 155,5,
triangoli 599 → 594 mila, programmi 60 → 63 (acqua, api), nessun errore.

**Quarta parte: correzioni dopo la prova dell'utente (17/12/2026).** Punto di prova nuovo, aperto e un po' mosso
(collina senza bosco, pendenza media 5°, 19 m di dislivello su 280 × 160 m, a 650 m dai siti):
`?seme=570549&visita&centro=85564,11765&naturali=prova` (il vecchio 60014,73868 stava a ridosso delle mura di una rocca).
Le forme di prova sono 11, su due file di sei a 40 m: il masso nelle due forme.
- **Stagno** (l'acqua spariva nel pendio, le canne spuntavano dal prato asciutto, l'argine era una vasca marrone):
  `specchio` in naturali3d.js, usato anche da pozza e polla. Il livello sta 12 cm sopra il terreno al centro; raggio per
  raggio l'acqua arriva fin dove il terreno sale sopra il livello (la riva segue il terreno) o al raggio nominale. Attorno
  c'è una striscia di fango bagnato di 0,5 m; dove il terreno sta sotto il livello, un argine col colore dell'erba del
  posto (`coloreMondo` a 4°), largo 1,5 m o 3,5 volte il dislivello, che scende al prato. Le canne stanno nell'acqua bassa
  (60–95% del raggio dell'acqua) o al più 40 cm sulla riva bagnata; le ninfee stanno dentro la riva.
- **Albero monumentale** (tre chiome staccate e sospese): la chioma è una massa sola, un ellissoide deformato che passa
  per le punte dei rami grossi (raggio 0,92 volte il ramo più lungo, alto 3,4–4,2 m, sotto più piatto). I lobi sopra la
  gonfiano, i rami minori escono appena fuori; 4–6 nodi scuri sul tronco.
- **Masso**: `sito.forma`. 'erratico': un blocco unico di granito chiaro largo 7–8,6 m, alto ~5,5 m, sfera deformata e
  spaccata da 3–5 piani di frattura, sotto piatto e affondato, la faccia lunga verso il centro. 'forato': quello di prima.
  Il generatore (siti.js, `SITI.naturali.forati` 0,25, VERSIONE_GENERATORE `masso-forme-1`) ne fa forato 1 su 4: sul
  seme 570549 sono 60 su 274. I mondi salvati prima non hanno `forma` e restano forati. Testo dell'erratico e
  indicazioni («il grande masso»): MISSIONI, #675. L'«ometto» di sassi della prova
  è quello in punta allo sperone.
- **Cascata** (pezzi disallineati, la schiuma saliva, niente spruzzi): un blocco unico di roccia (`blocco`), piano in
  cima, col labbro 25 cm sopra la pozza e almeno 2,6 m più in alto della pozza, che risale a monte finché incontra il
  terreno (2,6–7 m). L'acqua ci scorre sopra e il getto parte esattamente dal labbro; le pareti di massi toccano il
  blocco; la faccia sotto il labbro è più scura (bagnata). `v` (aScorre) cresce sempre verso valle, prima decresceva: la
  schiuma ora scende. Al piede, 8 bolle di nebbia quasi trasparenti (alfa 0,13) e la schiuma. Misura sulle cascate vere
  (Node, seme 570549, 6 su 40): al ciglio il terreno non ha un salto, è un pendio di 1–3 m su 8 m (in un caso il gradino
  sta 6 m più a valle); il centro sta a 17–19 m dal ciglio; in 5 su 6 la Scena non ha acqua del torrente lì attorno.
  Segnalato a MONDO (cardine).
- **Polla** («intendevi pozza?»): resa da sorgente. Due rocce muschiose a monte con la fessura fra loro, da cui esce a
  0,5 m un getto schiumoso che cade nella conca. Dal fondo l'acqua ribolle: anelli chiari che si allargano (schiuma
  radiale dello shader). La conca ha la corona di sassi e se ne va in un rivolo lungo 6–9 m che corre verso valle, con
  sassolini sui bordi, fango, crescione e felci.
Misure della quarta parte. Node, punto di prova, triangoli vicino / lontano prima → dopo: albero 4442 / 1606 → 5440 /
2100, masso forato invariato (4184), erratico nuovo 1320 / 540, polla 709 → 974, cascata 1459 → 1947, stagno 844 → 864.
Sui siti veri del seme (6 per variante) 0 urti entro 3 m. Headless (85564,11765, con le forme di prova, main → ramo):
chiamate 109,1 → 108,9, triangoli 468 → 471 mila, programmi 55 → 55, nessun errore; senza le forme di prova invariato.

**Quinta parte: seconda prova dell'utente (17/12/2026).** Regola dell'utente per tutte le acque dei posti: gli stessi
materiali ed effetti di fiumi e torrenti, niente acqua nuova.
- **Acque** (stagno, pozza della cascata, sorgente):
  - il materiale dei fiumi del blocco (`materialeAcqua(FIUME_SCENA.tinta, true)` di acqua.js, creato una volta: stesso
    programma 'acqua-fiume'), con riflesso del cielo, luccichii, trasparenza per vertice;
  - l'alfa come la sezione dei fiumi (`FIUME_SCENA.alfa`: 0,76 al centro, 0,45 alla riva), l'attributo `flusso` (corrente)
    e i colori per vertice di creaNastro: verso `torrente.colore` per l'acqua che corre, verso `CASCATE.schiuma` per la
    schiuma;
  - acqua ferma: flusso 0. Il getto della cascata e della sorgente e la schiuma ai piedi: corrente veloce e schiuma; dove
    l'acqua sale dal fondo, corrente radiale;
  - la nebbia al piede della cascata (e un poco alla sorgente) sono gli sbuffi dei salti dei fiumi: `creaSbuffi`, staccato
    da `creaSpruzzi` in acqua.js ed esportato, stesso aspetto e stessa animazione. Il vecchio shader dell'acqua dei posti è
    tolto (le api restano col loro).
- **Stagno**: la riva bagnata è l'erba del posto più scura (non fango marrone), larga 35 cm; il livello è 8 cm sopra il
  terreno al centro (prima 12): argine più basso.
- **Cascata**: la pozza parte dal labbro (centro a 0,75 del raggio dal labbro) e il livello sta sopra il terreno anche al
  piede del getto: l'acqua copre il punto di caduta. Colore dei fiumi (prima verde).
- **«Albero»** (tronco sottile con tre dischi piatti): era il pino piegato dello sperone, con la chioma a cilindri piatti.
  Ora la chioma sono quattro masse schiacciate e irregolari che si toccano, piegate verso valle, coi rami.
- **Tana**:
  - una scarpata di terra erbosa (5–6,5 × 4,5–5,5 m, alta ~2 m) con la faccia ripida verso il centro;
  - nella faccia l'imbocco scuro ad arco (raggio 0,5–0,6 m), l'orlo di terra, le radici che pendono, l'ombra sul suolo;
  - davanti la terra smossa a ventaglio, le impronte e le ossa;
  - di fianco un tronco caduto, con la corteccia e i capi chiari del legno.
- **Alveare**: niente più il pannello scuro di 2 m. Una fessura stretta (60 cm) e sotto, fuori dal tronco, un grappolo di
  sei favi a lente appesi in parallelo (~50 cm), il miele che cola e le api attorno.
- **Radura**:
  - un anello di 11–14 alberi a 12–14,5 m (il margine, anche fuori dal bosco), con un varco verso valle;
  - i rovi carichi di more davanti agli alberi;
  - erba alta a ciuffi (60–80) fra il centro e il margine;
  - al centro il cerchio di funghi chiari, il ceppo coi porcini a 5 m, fiori;
  - la vegetazione del mondo resta fuori da 13 m (`PIANO_NATURALI.radura` 1,1).
- **Cascata col gradino vero** (scelta dell'utente: MONDO salva il gradino, ACQUE lo scava nella Scena, #687): la forma
  legge `quoteCascata(carta, sito)` di scena.js ({ labbro, pozza, salto, fondo }, quote assolute; import a spazio di nomi:
  senza la funzione, o con null nei mondi vecchi e nella prova, vale il comportamento di prima). Il labbro è il pelo sopra
  il ciglio, la pozza è l'acqua del torrente (il posto non la disegna: solo schiuma e sbuffi); la lastra sporge 2 m oltre
  il ciglio (`NATURALI.cascata.sporge`: copre la parete del letto, larga una cella del terreno), il blocco è corto (1,2 m
  a monte: il torrente arriva da sé), le pareti di massi scendono fino al pelo della pozza (salti fino a 9 m). I campi
  provvisori `sito.salto` / `peloPozza` / `piede` non si leggono più (`sito.salto` di MONDO è il dislivello su 30 m).
  Node sul ramo di #687 con questa forma, 8 cascate: salto 2,7–5 m, la forma va da 0,6 m sotto il terreno al ciglio a
  ~1 m sopra il labbro; 0 urti entro 3 m.
Misure della quinta parte:
- Node, punto di prova, triangoli vicino / lontano: radura 8114 / 2810 (prima 5058 / 1830), tana 830 / 544 (563 / 269),
  alveare 775 / 147 (327 / 151, con i favi), sperone 918 / 570 (650 / 542, il pino), cascata 1287 / 1172, polla 974,
  stagno 923.
- Siti veri del seme, 6 per variante: 0 urti entro 3 m.
- Headless (85564,11765, forme di prova, main → ramo): chiamate 109,6 → 110,4 (gli sbuffi), triangoli 470 → 478 mila,
  programmi 55 → 56 (gli sbuffi: lo stesso programma dei fiumi, qui prima non in vista), nessun errore.

## Fascia alberata dei fiumi da lontano: niente filari attaccati (18/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente (seme 570549, a valle di 71040,69489): «filari di alberi irreali tutti uguali attaccati e in
linea geometricamente» lungo un ruscello in un prato. Causa: la fascia alberata dei fiumi oltre il blocco
(`boscoLontano`, `BOSCO_LONTANO.fiumi`). Il passo lungo il fiume si contava da capo a ogni tratto del tracciato (tratti
lunghi 1–3 m), quindi c'era una sagoma per tratto, su due–tre file per lato a distanza fissa dalla sponda, senza
spostamenti di traverso: muri di sagome identiche.
Correzione:
- il cammino lungo il fiume è continuo da un tratto all'altro;
- al più un albero per cella del reticolo (12 m), fila e lato;
- spostamento a caso lungo (±0,4 passo) e di traverso (±2 m più un quarto della distanza della fila);
- un quarto delle celle di 70 m senza alberi;
- sui corsi stretti (semilarghezza < 3 m) una fila sola per lato, più rada;
- taglie un poco più varie.
Vale anche per le partite già salvate: la vegetazione si calcola a ogni Scena, dalla Carta, e non è nel mondo salvato.
Misure, Node, blocco di 71040,69489:
- sagome della fascia: 1018 → 95;
- distanza alla più vicina: prima < 1 m (sagome sovrapposte); dopo minimo 5,7 m, mediana 14 m;
- sagome lontane in tutto: 29 964 → 29 041; con una vicina sotto i 2 m entro 2 km: 615 → 146;
- tempo di boscoLontano: 332 → 242 ms.

## Pietra incisa più visibile da lontano (18/12/2026) — fatto, da provare

Decisione dell'utente. La lastra resta alta quanto un uomo e sola nell'erba (testi di MISSIONI). Cambiano due cose:
- il colore: calcare pallido (`menhir` #cbc3b0) con chiazze di lichene giallo-arancio, poco muschio solo in cima;
  prima era un grigio scuro che si confondeva col prato;
- attorno al piede un cerchio irregolare di erba calpestata, più chiara del prato (raggio 1,9–2,4 m, `incisa.calpesto`),
  che si vede anche nella forma lontana; da vicino quattro sassi piatti affondati.
Misure: Node, triangoli 296 → 392 da vicino, 176 → 192 da lontano; 0 urti entro 3 m sui siti veri. Headless sul punto di
prova: parte, nessun errore, chiamate 110,4 e triangoli 478 mila, come prima.

## Scatti di «vegetazione: aggiorna» (18/12/2026) — fatto, misurato, da provare

Segnalazione di MONDO (`&prova`, seme 570549): «vegetazione: aggiorna» 52–71 ms nell'1% peggiore, nel borgo e a
58000,87000. Timer per passo dentro `aggiorna` (browser headless). Sopra gli 8 ms per fotogramma solo tre cose:
- **Ombre finte del sole** (`creaOmbre`, `passo`): a ogni giro di 5° del sole si ristampavano 8000 oggetti per
  fotogramma, 10–19 ms nel bosco; la prima volta tutti insieme, 35–46 ms. Ora sempre a tempo: `OMBRE.ms` 2 ms per
  fotogramma (controllo ogni 64 oggetti). Nel caricamento restano `preparaOmbre` a pezzi.
- **Griglia degli alberi per l'erba sotto le chiome** (`vicinoAlbero`, vegetazione.js): si costruiva alla prima
  richiesta d'erba, tutta in un fotogramma (62 ms a 58000,87000). Ora si costruisce in `posizionaVegetazioneAPezzi`, a
  pezzi, nel caricamento.
- **Primo `aggiorna` dopo lo scambio di blocco**: tutto subito, erba vicina e livelli degli alberi (30–60 ms più le
  ombre). Ora `veg.prepara(x, z, budget)` nel caricamento (main.js, dopo `preparaOmbre`), a pezzi, nel punto dove
  arriva il cavaliere (`desc`); dopo lo scambio `aggiorna` rifà solo se la camera si è spostata, a pezzi.
- Inoltre: fasce dell'erba vicina più strette (`VICINO_FASCE` erba 48, felci 10, ciottoli 16): nel borgo una fascia
  arrivava a 8–9 ms.
Misure: sotto, «Misure degli scatti».
Misure degli scatti. Browser headless, un giro di `&prova` per punto prima e dopo (~40–60 fotogrammi a ~2–3 FPS:
l'«1% peggiore» qui è il massimo del giro). Timer per passo su tutti i fotogrammi, caricamento compreso.
- Riquadro del giro, «vegetazione: aggiorna» (1% peggiore):
  - bosco: 19,0 → 3,8 ms;
  - borgo: 4,4 → 5,1 ms (dentro il rumore);
  - 58000,87000: 2,1 → 2,0 ms.
- Fotogrammi sopra 8 ms per la vegetazione, caricamento compreso:
  - bosco: 8 → 0 (prima: il primo aggiorna 75 ms, ombre 17–19 ms);
  - borgo: 1 → 0 (prima: il primo aggiorna 55 ms);
  - 58000,87000: 1 → 2 (prima: il primo aggiorna 93 ms; dopo: un passo d'erba di 53 ms fuori dal giro e un'ombra di 8,2 ms).
- Il passo da 53 ms in Node non si ripete: lì ogni fascia d'erba costa al più 3 ms. Ipotesi: raccolta della memoria o
  compilazione del browser, da tenere d'occhio.
- «cielo e luci» non passa dalla vegetazione: nel borgo prima 34,7 ms e dopo 37,7 ms, in un fotogramma solo.

## Posti naturali integrati nella natura: niente radure larghe (18/12/2026) — fatto, misurato, da provare

Richiesta dell'utente: le radure attorno ai posti naturali erano troppo grandi e spesso non servono; i posti vanno
integrati nella natura e un po' difficili da trovare.
- Causa: il cerchio di `PIANO_NATURALI` passato come piano (pianoDelSito: raggio più 4 m di scarpata), più la spianata
  dei terrapieni (`VEGETAZIONE.spianata`, 20 m senza alberi né arbusti). Per la quercia fino a ~48 m, per gli altri
  30–40 m. `CAMPAGNA.buchi` non c'entra: toglie i campi, e lì torna il bosco.
- Ora i posti naturali non passano piani. La forma espone `liberi` (`[x, z, r, cosa]` del blocco), che
  `liberaVegetazione` (campagna3d.js) applica:
  - le scatole delle collisioni, con 0,6 m di margine;
  - la chioma della quercia (raggio dei rami + 1,5 m);
  - l'acqua di stagno, sorgente e pozza della cascata ('tutto': anche niente erba, felci e ciottoli, tramite
    `pos.liberaErba`), con l'argine dello stagno;
  - il ripiano dello sperone e il cerchio d'erba calpestata della pietra incisa;
  - lo spiazzo della radura: un cerchio di 8,5–10 m e tre lobi, che col suo anello di alberi a 12–14,5 m dà un bordo
    irregolare.
  Fuori dai `liberi` il sottobosco, l'erba e il bosco arrivano fino alla forma. `CAMPAGNA.buchi` resta: tiene i campi
  lontani dalle forme.
- Vale anche per le partite già salvate: la vegetazione si calcola a ogni Scena.
Misure (Node, seme 570549, 157 posti di tutte le varianti, un blocco ciascuno, vegetazione del blocco):
- tronchi dentro la sagoma di un posto (scatole delle collisioni): 0 prima e 0 dopo;
- alberi entro 30 m dal centro, in media: 0,0 → 0,6 (molti posti stanno nei prati);
- cascata (dentro il bosco del torrente): 23 alberi entro 30 m.
Headless (85564,11765, forme di prova): parte, nessun errore; chiamate 115, triangoli 486 mila.

## Pendii verdi sotto i 2000 m, roccia in alta quota (18/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente: in montagna, con una certa pendenza, il suolo diventava tutto roccia e la vegetazione quasi
spariva anche sotto i 2000 m. Regola nuova (`COPERTURA` in `js/mondo/vegetazione.js`, condivisa col colore del terreno):
- roccia per pendenza (scala 62,5 m) sotto il limite degli alberi: 42–50° (bosco 46–54°; prima 35–41 e 41–47);
- biomi di roccia e montagna della Carta, sotto il limite: 37–45° (prima 21–27° a ogni quota: era la causa principale);
- alta quota: 21–27°, raggiunta lungo `quotaAlta` (+1 → −3 °C attorno al limite degli alberi: nelle Dolomiti ~1800 → ~2400 m);
- alberi fino a 38–50° di pendenza fine (prima 30–40), arbusti 42–54° (prima 36–46);
- terra nuda sul prato (`PENDII_NUDI`, terrain.js) e meno erba: 20–40° (prima 16–30).
Le bande di roccia (#710) restano dove c'è roccia. La Carta non cambia (niente `VERSIONE_GENERATORE`): vale anche per i
mondi salvati.

Misure (Node, seme 570549; % di pendii con roccia piena, sotto i 1900 m):
- Dolomiti, pendii 35–40°: 27–44 % → 0 %; 40–45°: 68–86 % → 12–17 %; 45–55°: 100 → 55–85 %; oltre 55°: 100 %.
  Sopra i 2200 m invariato (100 % dai 25°); 1900–2200 m graduale.
- Mondo generato, pendii 30–35°: 91–100 % → 0–20 %; oltre 45°: 100 % (invariato).
- Passo Staulanza (98500,47500), blocco: roccia piena sotto i 1900 m 5,3 → 0,4 % dei pendii oltre 15°.
Costo (alberi del blocco): bosco di prova 58197 → 58300; montagna generata a 958 m 19307 → 31549, a 1561 m 1545 → 3408;
Staulanza 31319 → 34299; Val di Zoldo 10080 → 10845. Tutti sotto il bosco di prova (caso peggiore); chiamate invariate
(alberi istanziati per specie).

## Pendii verdi, seconda passata: più bosco in quota, meno terra nuda (19/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente dopo #713 (Staulanza, Monte Crot): monte ancora spoglio, vicinanze «quasi una steppa», verde
solo a chiazze più in alto. Cause misurate (Node, blocco di Staulanza): il bosco si diradava già da T = CLIMA.bosco + 2 °C
(Dolomiti ~1600 m, mezzo bosco a 1700 m); la terra nuda dello shader (pendenza del pixel, molto più ripida di quella a
62,5 m) copriva i fianchi bassi; la roccia vera sotto i 1900 m era solo il 2–8 %.
- `COPERTURA.limiteBosco` −2…+0,5 °C (prima −0,5…+2; alpeggi +1…−1): bosco pieno fino a ~1850 m, finito a ~2230 m nelle
  Dolomiti (limite vero 2000–2200 m). Usato da `limiteAlberi`, alpeggi e mosaico.
- roccia 45–53° (bosco 48–56°, montagna 41–49°); `quotaAlta` −0,5…−3,5 °C (Dolomiti ~2000 → ~2460 m).
- alberi fino a 40–52° di pendenza fine, arbusti 44–56°; terra nuda ed erba dei pendii 26–46° (`PENDII_NUDI`).
Misure (seme 570549): attorno a Staulanza (r 2,5 km), roccia piena a 2000 m 54 → 26 %, a 2100 m 66 → 36 %; selva a
1900 m 0,39 → 0,73, a 2000 m 0,10 → 0,46. Alberi del blocco: Staulanza 34299 → 63024; Val di Zoldo 10845 → 10923;
bosco di prova 58300 → 64587 (+11 %, stima +0,25 ms di sagome); montagne generate 31549 → 38546 e 3408 → 8223.
Resta: prato giallo da steppa nelle Dolomiti, perché l'umidità della Carta lì è bassa (media 0,34 contro 0,51 del
mondo generato: lontane dal mare). È della Carta (clima di `reale.js`/`carta.js`), non della vegetazione: da decidere.

## Posti naturali senza radura attorno (19/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente via cardine, dopo #706: «troppa radura intorno agli elementi naturali speciali». Diagnosi per
strati (Node, seme 570549, 14 posti di 10 varianti nel bosco, densità per 1000 m² negli anelli 0–10/10–25/25–50/50–100 m):
il vuoto lo faceva la **radura dei siti** di coperturaMondo (`COPERTURA.radureSiti`), pensata per capanne e villaggi:
per un posto naturale 60 + 2,5 × 12 = 90 m (cascata 105 m), con bosco e colore del bosco a zero entro 50 m. Arbusti e
sassi erano già normali; i campi (`CAMPAGNA.buchi`, 22 + 25 m) toccano solo i posti nella campagna e non fanno vuoto nel
bosco.
- Ora i posti naturali non hanno radura (`radureSiti.naturali`); solo la radura naturale ne tiene una sua di 12 m, poco
  oltre il suo cerchio di alberi. I tronchi dentro la forma li toglie già liberaVegetazione (`liberi`, #706).
- alberi 0,45/0,52/0,44/5,50 → 9,3/13,5/13,5/12,5; bosco del colore (selva) 0/0/0/0,31 → 0,71/0,84/0,86/0,86;
  arbusti 0,9/1,1/1,5/3,6 → 1,8/3,1/4,2/3,8; sassi invariati.
- 164 posti: tronchi dentro la sagoma 0 → 0; alberi entro 30 m in media 0,6 → 21,5.
Restano il cerchio calpestato della pietra incisa (2,4 m, #695, voluto per vederla da lontano) e il buco dei campi.

## Radure dei siti irregolari (21/12/2026) — fatto, misurato, da provare

Richiesta dell'utente via cardine (seme 780205, a nord-est di Oakminster): «troppe zone a cerchio di radura innaturali,
falle irregolari». Le radure che i siti aprono nel bosco (`COPERTURA.radureSiti`) erano quasi cerchi: bordo mosso di
±25 % su 120 m e sfumato sul 15 % esterno; scarto del raggio 6–11 %. Ora:
- raggio 30 m + 3 × raggioSito (prima 60 + 2,5: fonte 75 → 48 m, cappella 80 → 54, fienile 85 → 60, capanna 95 → 72,
  casale 105 → 84, villaggio 272 → 285), per sito fra 0,85 e 1,25 volte;
- allungata 1,1–1,9 volte lungo la strada (`verso` del sito) o in una direzione a caso, con la stessa area;
- bordo mosso di ±55 % del raggio da lobi ampi (rumore su 0,8 raggi) più un rumore fine su 30 m; sfumata sul 45 %
  esterno: alberi più radi verso il bosco, non un taglio.
Le radure senza niente al centro: nel quadrato misurato una sola è grande (11 ha), ed è una cella del mosaico dei
prati, già irregolare; le altre «vuote» viste dall'utente erano attorno a siti piccoli (fonte, cappella, fienile), con
80–85 m di radura per un oggetto di pochi metri: ora 48–60 m e irregolari.
Misure (Node, seme 780205, 7 × 7 km a nord-est di Oakminster, selva < 0,5): 15 km² di bosco; radure chiuse 13 → 16
(alcune ora si staccano dal prato); raggio medio 84 → 56 m; scarto del raggio 0,09 → 0,18; rapporto max/min dei raggi 1,4 → 2,3.
Alberi: blocco di Oakminster 26654 ↔ 26318 (±1 %), bosco di prova 570549 61969 → 62346; chiamate invariate.
Vale nella Scena e sulla Carta ravvicinata (stessa copertura); la Carta non cambia: vale anche per i mondi salvati.

## Monastero: cortile in piano, cinta sul terreno, porta raggiungibile (21/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente via cardine: «i monasteri non si adattano bene tra il terreno e le mura» e «non riesco nemmeno ad
andare avanti da qui» (un cumulo giallo dentro la porta, il cavaliere non entra nel cortile). Cause:
- **Muri invisibili:** le scatole di collisione del monastero sono nel suo riferimento ruotato, ma `spintaDaScatole`
  le leggeva come non ruotate: chiesa, ali e loggia «stavano» altrove. Ora si ruotano nel riferimento del blocco.
- **Edifici sull'asse:** foresteria o infermeria potevano cadere fra la porta e il chiostro. Ora un corridoio di 4 m
  (`MONASTERI.corridoio`) resta libero dalla porta al chiostro; le ali dal lato della porta si scostano di fianco,
  foresteria e infermeria, se non stanno verso la porta, si mettono di fianco al corridoio con la facciata verso di lui.
- **Cortile in pendio:** il monastero eredita i piani della rocca (borgo, terrazzo, rampa); fra piani vicini vince il
  più basso, quindi dentro la cinta il terreno scendeva a 25° verso il muro (salti fino a 8,9 m). Ora dentro la cinta
  il suolo è il piano del monastero (`quotaSuolo`, che `main.js` passa a `componiSuolo` anche per i monasteri).
- **Maglia grossa:** con celle di 7,8 m il terreno sotto la cinta non seguiva il muro. Ora una fascia da 6 m dentro a
  8 m fuori del contorno è a maglia fine (`MAGLIA_FINE.cinta`, `celleFini`); il piede del muro scende 0,8 m sotto il
  terreno di fuori misurato ogni 0,5 m.
- **Porta:** dove il terreno davanti alla porta è più basso del piano, una rampa di pietra fuori (18 %, al più 16 m);
  dove è più alto, una rampa dentro, con il suo lotto riservato.
Tutto nella Scena (villaggio3d, scena.js `celleFini`, main.js): niente `VERSIONE_GENERATORE`, vale anche per i mondi salvati.
Misure [Certo, Node, 30 semi, 143 monasteri]: salto fra cortile vicino al muro e piano media 4,95 / peggiore 8,86 m →
0; terreno sopra il cortile ≤ 0,01 m; piede del muro sopra il terreno di fuori peggiore 1,42 → 0; pendenza della rampa
alla porta media 18 %, peggiore 40 % (135623, rampa di 6,4 m tagliata a 16 m). `verifica_edifici.js --monasteri`: dalla
porta al chiostro, a piedi (pendenza ≤ 40°, nessuna spinta dei solidi) chiusi 0 su 143, pendenza massima 32°.
Chiamate invariate (20–21 a monastero, seme 570549), triangoli ±3 %; i blocchi dei monasteri hanno ~+1.400 triangoli di
terreno fine. Resta, già prima: 26 monasteri su 143 senza uno degli edifici (cinta piccola; su 6 semi main 16 → ramo 9),
solo segnalato dalla verifica.

## Monasteri piccoli: tutti gli edifici dentro la cinta (21/12/2026) — fatto, misurato, da provare

Richiesta dell'utente via cardine, dopo #750: «sì sistema anche i monasteri piccoli» (26 monasteri su 143 restavano senza
un edificio: di solito l'infermeria, a volte foresteria, refettorio o chiesa).
- `mettiDove` (villaggio3d): un edificio che non trova il suo posto di regola si cerca in tutta la cinta (passo 1,25 m,
  quattro orientamenti), con la facciata verso il chiostro e il più vicino a lui, fuori da chiostro e corridoio della
  porta; se non ci sta, più piccolo, fino a 0,7. Ordine: chiesa, ali, poi foresteria e infermeria.
- Il portico del chiostro non ha più gli arredi della loggia del mercato (banco del notaio, panca, botti): chiudevano le
  porte delle ali (`loggia(…, { arredi: false })`).
- `verifica_edifici.js --monasteri` controlla anche le porte degli edifici dentro la cinta, raggiungibili dalla porta
  come nelle rocche; ora monasteri incompleti e porte chiuse fanno fallire la verifica.
Misure [Certo, Node, 30 semi, 143 monasteri]: senza tutti gli edifici 26 → 0; porte d'edificio chiuse 0; porta →
chiostro chiusi 0; pendenza massima del passaggio 32°. Edifici messi col ripiego 35 (infermeria 21, foresteria 8,
chiesa 4, refettorio 2); rimpiccioliti solo 2 (chiese a 0,9). Seme 570549: chiamate 20–21 → 19–20, triangoli −11 %
(gli arredi tolti). Solo Scena: vale anche per i mondi salvati.

## Monasteri: il cortile chiaro resta dentro le mura, senza creste (26/12/2026) — fatto, misurato, da provare

Segnalazione dell'utente via cardine (seme 780205, due schermate): dall'alto il suolo chiaro del cortile usciva oltre le
mura a punte, con una lingua lungo la strada; di lato creste di terra chiara alte 2–3 m fra le case e lungo il muro, e
il chiaro scendeva fuori sul prato. Due cause, tutte e due nella Scena:
- **Cortile girato:** i pezzi di suolo (geoPoligono, geoTerra, geoNastri, geoRettangoli) mettono i punti in
  (ox + u, oz + v), senza la rotazione `verso` del monastero (come le collisioni prima della #750): cortile, sentiero,
  orti e fascia fuori stavano girati rispetto alla cinta. Ora si danno ai pezzi punti e quote già girati.
- **Creste:** il cortile si appoggia alla sua quota (appoggiaSulTerreno campiona anche i punti del bordo), che al bordo
  diventava quella del terreno di fuori: sul lato a monte alzava i triangoli di bordo, e con loro l'interno, di 4–7 m.
  Ora per il cortile solo il piano e la rampa della porta; dentro la cinta, dove il terreno disegnato sta appena più su
  fra i vertici della maglia, il terreno fino a 30 cm (`quotaCortile`, anche per il suolo calpestabile), e una maglia del
  cortile più fitta (~2,5 m fra gli anelli).
- `verifica_edifici.js --monasteri` misura sul terreno disegnato dal blocco (`generaScena`, maglia e celle fini, come nel
  gioco) e controlla: punti del cortile fuori dalle mura, cortile alzato sopra il piano, terreno sopra il cortile oltre
  0,4 m dal muro.
Misure [Certo, Node, seme 780205, 6 monasteri; main → ramo]: punti del cortile oltre le mura 33–42 → 0; cortile
alzato sopra il piano fino a 4,1–7,6 m → 0,01 (lo spessore del suolo); terreno sopra il cortile 0 → 0. Su 30 semi
(143 monasteri): cortili fuori dalle mura o con creste 143 → 0, scarto massimo 8,96 → 0,20 m (la piega della rampa
della porta); passaggio dalla porta al chiostro, porte ed edifici invariati (0 chiusi, 0 mancanti). Solo Scena: vale
anche per i mondi salvati.
