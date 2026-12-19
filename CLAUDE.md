# Knight Dawn — Claude Code Briefing

Gioco di avventura medievale-fantasy in 3D, terza persona, su un **mondo inventato generato a ogni
partita** (il terreno reale di Tavullia resta come scena di prova). Due livelli: **Carta** (viaggio a
tempo compresso) e **Scene 3D** (di persona, 1:1). Cavaliere errante, fazioni, combattimento a turni.
Il movimento di esplorazione è in tempo reale; il combattimento **resta a turni**.
**NON** è costruzione/civiltà, **NON** è un action game, **NON** è realismo fotografico.

## Stack
Vanilla JS (ES modules) / HTML / CSS + **Three.js r187 copiato in `lib/three/`**.
Nessun bundler, nessun npm in produzione, nessun CDN: Three.js si carica via `importmap` da file locali.
Deploy GitHub Pages. Single-player, localStorage. UI in italiano. Target: desktop a 1920×1080, mouse + tastiera (schermo di riferimento: `docs/GRAFICA_3D.md`).
Test: l'utente prova su GitHub Pages dopo il merge in `main` (Ctrl+F5, cache ~10 min): aspetto, sensazione di gioco, ms
della GPU. Il browser headless qui gira a ~1 FPS e un caricamento costa minuti: usarlo poco, solo per la prova minima prima
di ogni merge (pagina che parte, nessun errore), per i numeri (triangoli, chiamate, misure) e mai per giudicare un aspetto
(immagini di interfaccia: HTML sopra una schermata già fatta). Verifica proporzionata al rischio: ritocchi una prova mirata,
difetti una misura sul caso segnalato, prestazioni misura prima/dopo. Ogni PR porta 3–5 punti di prova con l'indirizzo esatto.
Link per guardare un punto: `?seme=570549&visita&centro=x,z` (niente misure); `?seme=570549&prova&punto=bosco|borgo|partenza` solo per le prestazioni (35 s di giro automatico; bosco = caso peggiore, scelto dalla Carta; il riquadro finale dà il punto). Generatore: verifiche in Node, senza browser. Locale: `python -m http.server` (no doppio clic sull'HTML).

## Struttura
- `index.html` + `style.css` — canvas WebGL + overlay HUD in HTML/CSS + importmap
- `js/3d/` — moduli ES del motore 3D: `main.js` (renderer, luci, loop, input, F3), `prestazioni.js` (profilatore F3/F4/F9,
  qualità), `terrain.js`, `orizzonte.js`, `acqua.js`, `blocchi.js` (blocco che segue il cavaliere), `cielo.js` (giorno/notte,
  nebbia, meteo), `camera.js`, `knight3d.js`, `cavallo3d.js`, `abitanti3d.js` (persone di rocche e borghi), `castle3d.js`
  (Tavullia), `rocca3d.js`, `borgo3d.js`, `edifici3d.js` (kit unico degli edifici), `villaggio3d.js` (villaggi, ovili, mulini),
  `rovine3d.js`, `approdi3d.js` (pontili e barche), `carri3d.js` (veicoli sulle strade), `cartelli3d.js` (cartelli e maestà ai crocevia), `vegetazione3d.js`, `cortili3d.js` (oggetti, erba alta e animali nei cortili dei villaggi), `naturali3d.js` (posti naturali singolari), `minimappa.js`, `cartaVista.js`, `viaggio.js` (viaggio sulla Carta), `interfaccia.js` (menu d'avvio, Carta del cronista, combattimento), `seguito3d.js` (carte di seguito e covi), `compagni3d.js` (il seguito nella Scena), `avvisi.js` (riquadro avvisi), `diario.js` (diario del cavaliere), `musica.js` (sottofondo)
- `js/mondo/` — generatore del mondo, moduli ES senza grafica né DOM (`rumore.js`, `carta.js`, `verifica.js`,
  `scena.js`, `fiumi.js`, `luoghi.js`, `strade.js`, `siti.js`, `vegetazione.js`, `fazioni.js` (casate e reputazione), `cronaca.js` (il mondo che si muove), `villaggi.js` (pianta e terrazzi dei villaggi), `viaggio.js` (percorso e costi del viaggio), `notizie.js` (tempi d'arrivo delle notizie), `nomi.js` (nomi dei luoghi), `indicazioni.js` (mete descritte a parole), `reale.js` (modalità reale); `lavoratore.js` = Web Worker con cache IndexedDB, `generatore.js` = lato pagina); la vista di
  sviluppo della Carta è `js/3d/cartaVista.js`. Cambiando le Carte generate: aggiornare `VERSIONE_GENERATORE`
- `js/` — logica di gioco ereditata, script classici senza grafica (`config` `calendar` `knight`
  `combat` `attesa` (T in Storia) `events` `news` `save` `incarichi` `seguito` (seguito e covi) `archi` (archi narrativi e titoli) `libro` (Libro delle Cronache) + `data/`, con `data/compagni.js`, `data/titoli.js`, `data/archi.js`, `data/libro.js` (frasi del Libro), `data/mercato.js` (mercato vivo: frasi, spunti, banchi, fiera), `data/naturali.js` (posti naturali singolari), `data/voci.js` (varietà: pescaggio dal seme e modelli di voci, consigli e bandi) e `data/guida.js` (usanze del regno: le spiegazioni della prima volta)). I moduli 3D li leggono come globali.
- `assets/terrain/` — heightmap reali (`.bin` + `.json`); `assets/fonts/` — font dell'interfaccia (SIL OFL, `README.md`); `assets/audio/` — musica (licenze nel `README.md`)
- `tools/dem/` — script Python per generare le heightmap (istruzioni nel suo `README.md`); `tools/verifica_incarichi.js` — verifica in Node di incarichi ed eventi; `tools/verifica_fazioni.js` — casate, unioni, alleanze su 30 semi; `tools/verifica_cronaca.js` — il mondo che si muove su 30 semi × 10 Luci; `tools/verifica_notizie.js` — propagazione delle notizie; `tools/verifica_seguito.js` — seguito e covi (`--misura`: combattimento); `tools/verifica_attesa.js` — Attendi; `tools/verifica_archi.js` — titoli e archi (`--storie`: storie simulate); `tools/verifica_libro.js` — Libro delle Cronache (`--stampa`: il libro di una storia simulata); `tools/verifica_voci.js` — varietà di notizie, voci, consigli e bandi (30 semi, 10 giorni; `--comuni`); `tools/verifica_edifici.js` — edifici di rocche e borghi: sovrapposizioni, porte raggiungibili, Veglia (30 semi); `tools/verifica_mondi.js` — il mondo salvato con la partita (e le sue casate) si rilegge identico; `tools/verifica_vie.js` — le due vie del viaggio sulla Carta (per le strade: scarto dal tracciato; pendenze fuori strada; `--semi`, `--reale dolomiti`); `tools/simula_economia.js` — economia della Veglia per profili di giocatore (`--leve`: le leve a confronto)
- `lib/three/` — Three.js r187 vendorizzato (`three.module.js` + `three.core.js` + `LICENSE`, addon usati
  in `addons/`, importati come `three/addons/...`): NON modificare

## Documenti di design — leggi SEMPRE quello rilevante prima di lavorare su un sistema

| Sistema | Documento |
|---|---|
| Scene 3D, terreno, generatore del mondo, milestone attuali | `docs/ESPLORAZIONE_3D.md` ⭐ |
| Stile grafico 3D, materiali, cavaliere | `docs/GRAFICA_3D.md` |
| Prestazioni: budget, misure, regole per ciò che si disegna | `docs/PRESTAZIONI.md` |
| Visione, mondo e regole di generazione, tempo, meccaniche | `docs/GDD.md` |
| Combattimento | `docs/COMBAT.md` |
| Eventi | `docs/EVENTS.md` |
| Incarichi ed eventi da scoprire (anticipazioni: **l'utente non lo legge**, niente contenuti nei messaggi) | `docs/MISSIONI.md` |
| Inizio gioco, ranghi, mercato | `docs/EARLY_GAME.md` |

## Regole operative

1. Comunicazione in italiano; codice/variabili possono essere in inglese
   **Messaggi all'utente (deciso il 30/11/2026):** solo la sintesi: cosa è fatto, cosa deve provare (link), cosa deve
   decidere. Niente spiegazione dei meccanismi o del codice. Domande solo se serve davvero una sua decisione, in fondo e numerate.
2. Mai toccare la struttura dei file senza conferma esplicita
3. Conferma prima di cambiamenti architetturali
4. Una milestone alla volta — non iniziare la successiva prima di completare e far testare quella corrente
5. Unica dipendenza ammessa: Three.js in `lib/three/`. Niente CDN, niente altre librerie senza conferma.
   Unica eccezione (solo **modalità reale**, dopo M6): scaricare dati di terreno da fonti che lo
   permettono dal browser, con cache e avviso se non rispondono. Il mondo generato non scarica nulla
6. Grafica procedurale: mesh costruite via codice con primitive Three.js, niente modelli `.glb` esterni
   (per ora). Unici asset ammessi: dati di terreno, i font di `assets/fonts/` (OFL) e la musica di `assets/audio/`
   (CC0 e CC-BY, crediti nel suo `README.md` e nel menu; approvata il 28/11/2026)
7. Test incrementale: ogni milestone deve essere provata nel browser (anche su Pages) prima di passare avanti
8. Prestazioni: obiettivo 60 FPS su PC medio; contatore FPS sempre attivabile con il tasto `F3`
9. La logica di gioco (`js/*.js` senza grafica) non deve dipendere da Three.js
10. **Branch — REGOLA OBBLIGATORIA:** eseguire prima di ogni modifica:
    ```
    git log origin/main..HEAD --oneline
    ```
    - **Vuoto** → branch già mergiato: creare nuovo branch descrittivo da `main` aggiornato
    - **Con commit** → continuare sullo stesso branch

## Mantenimento di questo file

Deve restare **breve e non ridondante** (massimo ~60 righe). Niente descrizioni di design o
architettura: quelle stanno in `docs/`. Aggiornare la fase corrente a ogni cambio di focus.

## Fase corrente

**G1–G6 fatte** (Veglia, viaggio, casate, mondo che si muove e notizie, seguito e covi, archi, titoli, età e fine carriera,
calendario B, anni di quiete, Libro delle Cronache), unite senza collaudo per scelta dell'utente: il collaudo complessivo è da fare.
**Partite sicure** unite (06/12/2026): la Storia conserva il suo mondo (IndexedDB, export `.kdw`); i cambi del generatore valgono
per i mondi nuovi. In corso: rifiniture grafiche di rocche, borghi e terreno; prove del suolo dietro `&suolo=prova`; prestazioni
nel budget di `docs/PRESTAZIONI.md`. Rinviata: magia (ultima implementazione possibile).
