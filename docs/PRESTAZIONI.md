# Milestone «Prestazioni» — chiusa (novembre 2026)

> **Chiusa dall'utente il 21/11/2026.** Risultato sulla scheda di riferimento (Intel UHD 730, 1884×917): partenza standard
> da 38 a ~76 FPS; bosco fitto, il caso peggiore, 83 FPS (1% peggiori 49,8, fotogramma peggiore 20 ms), GPU 10,9 ms su
> 15,5 di budget. Da qui in avanti il documento vale come **regola**: budget (sotto), regole per i contenuti nuovi
> (passo 6) e percorso di prova per ogni PR che aggiunge cose disegnate. La sessione «M1 - grafica» resta il riferimento
> per le prestazioni. Rimasti aperti, senza urgenza: terreno 4,4 ms (budget 4,5), passi 4–5 in parte (unire il cavaliere
> per snodo prima di moltiplicare personaggi simili).

> Richiesta dell'utente (novembre 2026): «senza continuare a mettere toppe e togliere cose man mano, come possiamo avere
> una cosa più realistica da qui in avanti, se con questi elementi siamo già a 30 FPS? Con cavallo, personaggi ed
> edifici del borgo crasha tutta la scheda video». Questo documento è il riferimento per **tutte** le sessioni: chi
> aggiunge qualcosa che si disegna lo legge prima. Stile e materiali: `docs/GRAFICA_3D.md`.

## Situazione

- In pieno bosco ~30 FPS; senza vegetazione 40–45 FPS (misure dell'utente con F3). Un `CONTEXT_LOST` (crash della
  scheda) causato dalle ombre su tela 2D di ~78 000 oggetti in un solo fotogramma, ora corretto.
- **Scheda di riferimento: Intel UHD Graphics 730** (integrata, 24 unità di calcolo; Chrome su Windows via ANGLE
  Direct3D 11, driver 30.0.101.1273), schermo **1920×1080, ridimensionamento di Windows 100%** (`devicePixelRatio` 1).
  È il «PC medio» della regola 8 di `CLAUDE.md`.
- Causa di fondo [Probabile]: ogni sessione aggiunge la sua parte senza un tetto di costo e senza misure sulla scheda
  vera (in headless il rendering è software). Le singole scelte erano ragionevoli; sommate sforano.

## Cosa costa su una scheda integrata (in ordine di peso)

Memoria condivisa con la CPU, poca banda, pochi pixel al secondo. Il costo cresce soprattutto con
**pixel disegnati × lavoro per pixel**; poi le chiamate di disegno (driver Intel costosi); i triangoli pesano meno.
Nel codice di oggi [Probabile, da confermare con le misure del passo 1]:
1. **`logarithmicDepthBuffer: true`** (`main.js`): ogni frammento scrive la propria profondità, quindi si perde il test
   di profondità anticipato. Nel bosco ogni strato nascosto (foglie dietro foglie, terreno sotto gli alberi) esegue lo
   shader per intero. Serve per disegnare da 0,2 m a 130 km.
2. **`antialias: true`** (MSAA): più campioni per pixel.
3. **Risoluzione**: sulla scheda di riferimento `devicePixelRatio` è 1, quindi 1920×1080 = ~2 milioni di pixel, nessun
   raddoppio. Pesa su schermi con ridimensionamento sopra il 100% (fino a ×2,2 i pixel).
4. **Shader del suolo** a colore per pixel: decine di letture di rumore per pixel vicino (suolo, neve, lettiera,
   micro-rilievo del prato, ombre).
5. **Chiamate di disegno:** rocca 170 oggetti, cavaliere 86; il borgo, il cavallo e le persone ne aggiungerebbero
   centinaia se costruiti allo stesso modo.
6. Triangoli: vegetazione ~0,5–1,2 milioni nel bosco, orizzonte ~0,2 milioni (modalità reale ~1,26 milioni: passo di
   31,25 m fino a 12 km, `ORIZZONTE.anelliReale`, richieste dell'utente del 18/12/2026 dopo 75–80 FPS e 12–13 ms misurati
   fra le montagne con 62,5 m; costruzione 3,7–4,5 s a ogni cambio di blocco, tessere fino a 12,5 km; `?orizzonte=medio`
   62,5 m fino a 12 km, `?orizzonte=corto` gli anelli del mondo generato). Dal 19/12/2026 da 12 a 18 km passo 93,75 m
   (prima 187,5; il Cristallo da Averau): ~1,39 milioni (+10 %), costruzione +0,3–0,6 s, nessuna tessera in più (basta la
   griglia di 62,5 m); oltre i 31,25 m neve e roccia usano la pendenza del rilievo fine (solo CPU alla costruzione).
   Nell'anello vicino (fino a 6 km) della modalità reale le pareti di roccia hanno bande di 24 e 60 m calcolate per pixel
   (`PARETI_LONTANE`, terrain.js; `?venature=no` per il confronto): costo da misurare sulla scheda vera.

## Obiettivi e budget

- **60 FPS nel preset «medio»** sulla UHD 730 a 1920×1080; **mai sotto 30** in nessun preset (confermato dall'utente).
- Budget per fotogramma (16,6 ms), **ritarato sulle misure e approvato dall'utente (21/11/2026)**; vale nel caso
  peggiore (bosco fitto, `?seme=570549&prova&punto=bosco`; prima della #380 era `&centro=99937,43289`), qualità media.

| Sistema | GPU (ms) | Chiamate | Note |
|---|---|---|---|
| Terreno (blocco + orizzonte) | 4,5 | 15 | blocco cotto in texture; anelli ridotti (misurato 4,4) |
| Vegetazione | 6,5 | 35 | sagome oltre la media distanza (misurato 6,5 nel bosco fitto, 3,4 alla partenza) |
| Borgo, cavallo e persone, insieme | 3 | 120 | edifici 1,5 + personaggi 1,5 nel profilatore; regole al passo 6 |
| *Nei borghi* | — | — | edifici **2,5** e vegetazione **5,5**, stesso totale (deciso dall'utente il 04/12/2026) |
| Acqua, cielo, effetti | 1,5 | 10 | (misurato 0,3–1,0) |
| Totale | 15,5 | — | margine ~1 ms sui 16,6 dei 60 FPS |

- CPU: JavaScript per fotogramma ≤ 4 ms; nessun lavoro pesante in un solo fotogramma (a pezzi o nel Worker).
- Memoria GPU: texture ≤ 128 MB. Nessuna creazione di materiali o texture durante il gioco, solo al caricamento.

## Passi (ciascuno provato dall'utente nel browser)

1. **Misura vera.** Profilatore nel pannello F3 con i timer della scheda (`EXT_disjoint_timer_query_webgl2`): la scena
   si disegna a gruppi (terreno, vegetazione, edifici, personaggi, resto) e ogni gruppo ha i suoi millisecondi GPU,
   colorati in rosso se sforano il budget. Se la scheda non offre i timer, si ripiega su F4 (spegnere a turno).
   Mostra anche il nome della scheda (`WEBGL_debug_renderer_info`). **Percorso di prova**: un tasto fa percorrere alla
   camera un tragitto fisso di ~30 s (pianura, bosco fitto, rocca) e riporta medie e picchi: numeri confrontabili prima
   e dopo ogni modifica.
   **Stato: fatto, da provare dall'utente** (`js/3d/prestazioni.js`, agganci in `main.js`). Con `F3` aperto:
   - il pannello mostra scheda, timer GPU sì/no, profondità invertita possibile sì/no, MSAA, profondità logaritmica,
     tempi CPU (logica, invio comandi) e GPU del fotogramma (media e picco) contro il budget;
   - `F4` → «misura per gruppi»: ms GPU di terreno, vegetazione, edifici, personaggi, resto (⚠ se oltre il budget);
     l'immagine è identica a quella normale (verificato pixel per pixel);
   - `F9` (o `?prova` nell'indirizzo, parte da solo 3 s dopo la Scena): percorso di prova di ~35 s (giro dello
     sguardo dalla vista di gioco 12 s, giro dalla vista alta 5 s; due volte, normale e per gruppi; tempo di gioco
     fermo), poi un riquadro con i numeri da copiare. Prova di riferimento: `?seme=570549&prova` (partenza nel bosco).
   In headless (SwiftShader) i timer GPU non ci sono: «profondità invertita possibile: sì» c'è già lì.
2. **Fondamenta del renderer** — *prima si misura*: parametri facoltativi del percorso di prova (senza parametri il gioco
   non cambia): `&profondita=log` (predefinita) | `invertita` | `normale`, `&msaa=0`, `&centro=x,z` (partenza in un
   punto scelto, m del mondo; bosco fitto del seme 570549: `&centro=99937,43289`). [Probabile] la profondità invertita
   dà precisione solo con un buffer di profondità in virgola mobile: con quello del canvas (24 bit interi) e la scena da
   0,2 m a 130 km può far sfarfallare il lontano; le prove dicono quanto vale il guadagno prima di riscrivere il
   renderer (profondità invertita su un render target a 32 bit, o due passate lontano/vicino).
   **Deciso con l'utente (21/11/2026):** profondità **invertita** predefinita (bosco fitto 46,3 → 71,7 FPS; nessuno
   sfarfallio visto dall'utente; con la logaritmica il polygonOffset delle strade non valeva, ora sì), ripiego sulla
   logaritmica se manca `EXT_clip_control`. **MSAA resta acceso** (senza: +24 % ma bordi seghettati; candidato per un
   preset «basso»). Nel bosco fitto la vegetazione resta oltre il budget (8,8–10,3 ms): latifoglie vicine ~2.450
   triangoli l'una e 59k sagome nel blocco, alla sessione vegetazione.
   **Preset e risoluzione adattiva — fatto** (`creaQualita` in `prestazioni.js`): tasto `F2` (qualità bassa / media /
   alta, ricordata nel browser; `?qualita=` per le prove). Bassa: risoluzione ×0,75 e niente micro-rilievo di prato e
   neve; media: come prima sulla scheda di riferimento (`devicePixelRatio` fino a 1,5); alta: fino a 2. Risoluzione
   adattiva in tutti i preset: −10 % per volta (fino a ×0,6) se la GPU supera 15 ms (o i fotogrammi 18 ms senza timer),
   +5 % dopo 3 s sotto 10,5 ms (o 14 ms); ferma durante il percorso di prova e nelle prove F4. Limite noto: senza
   timer GPU, su uno schermo a 60 Hz i fotogrammi non scendono sotto 16,7 ms e la risoluzione non risale.
   Seguito: (guadagni grandi, senza toccare i contenuti):
   - togliere la profondità logaritmica: provare `reversedDepthBuffer` (presente in three r187, richiede
     `EXT_clip_control`); se la precisione non basta, due passate (lontano: orizzonte con near ~300 m; poi si azzera la
     profondità e si disegna il vicino con far ~3 km);
   - **preset di qualità** basso / medio / alto (+ «automatico» dalle misure dei primi secondi): risoluzione, MSAA,
     distanze dei livelli di dettaglio, densità della vegetazione, dettaglio dello shader del suolo;
   - **risoluzione adattiva**: scende quando il fotogramma sfora, risale quando c'è margine.
3. **Terreno.** Shader a livelli per distanza (vicino ricco, medio semplice, lontano solo colore) e materiale ridotto per
   gli anelli dell'orizzonte. Colore e dettaglio del blocco **cotti in una texture al caricamento** (es. 2048² sui 2 km,
   ~1 m per pixel, generata dal codice): una lettura invece di decine; il rumore fine resta solo entro ~50 m.
   **Stato: prima parte fatta, da misurare dall'utente** (`terrain.js`: `cuociSuolo`, modalità `SUOLO_COTTO`,
   `SUOLO_CUOCI`, `SUOLO_LONTANO`). Al caricamento della Scena, dopo la vegetazione (che aggiunge `aSuolo`), il blocco
   si disegna una volta dall'alto in una texture 2048² con mipmap (~21 MB): nel gioco una lettura per pixel; restano
   calcolati le ombre finte e il micro-rilievo di prato e neve vicino. Gli anelli dell'orizzonte (materiale senza
   `mezzo`) usano la modalità ridotta: solo rumori da 32 m in su, niente lettiera, terra nuda, bordo fine della neve.
   Rumori da 128 e 512 m da texture di 64² e 16² (periodo 8192 m invariato). Effetto visibile: le chiazze ocra e scure
   del prato, prima solo entro 60–180 m, ora sono cotte ovunque (prati un po' più variegati da lontano, nessun anello
   di comparsa). In headless (rendering software, dove le texture costano molto più che su una scheda vera): blocco
   −25/30 %, anelli −10/15 %; il micro-rilievo del prato vale ~¼ del blocco cotto. Sulla scheda vera: percorso di prova.
4. **Vegetazione.** **Impostor** per gli alberi oltre la media distanza: immagini dell'albero procedurale generate al
   caricamento in un atlante (resta tutto codice, nessun asset esterno), su due piani incrociati o rivolti alla camera.
   Densità e distanze dai preset.
5. **Oggetti composti.** Funzione comune che unisce le geometrie di un gruppo **per materiale**, rispettando gli snodi
   che si animano: rocca, cavaliere, poi ogni edificio del borgo. Livelli di dettaglio per gli edifici (lontano: volumi
   semplici).
6. **Regole per i contenuti nuovi** (M7 e dopo), da rispettare **prima** di farli. Budget complessivo di borgo, cavallo
   e persone: **3 ms GPU, ≤ 120 chiamate di disegno in più, ≤ 1,5 ms CPU** nel caso peggiore.
   - *Edifici del borgo*: ≤ 1.500 triangoli a casa vicino, ≤ 200 oltre ~150 m (volumi semplici); componenti ripetuti
     (finestre, porte, travi, tegole, comignoli) in `InstancedMesh` **condivise tra tutte le case**, così le chiamate
     del borgo intero restano ≤ 40 qualunque sia il numero di case; ≤ 8 materiali per tutto il borgo; il dettaglio dei
     muri (pietra, intonaco, mattoni) in una texture generata una volta al caricamento, non in geometria; niente interni
     finché non si entra; mura del borgo come la rocca, unite per materiale. Luci: nessuna `PointLight` oltre le 4–6
     già previste; fiaccole e finestre con materiali emissivi.
   - *Cavallo*: ≤ 6.000 triangoli, ≤ 12 oggetti (uno per snodo animato), materiali come il cavaliere (Phong per i
     metalli, Lambert il resto); animazione procedurale come il cavaliere. **Dal 22/12/2026** il corpo è una SkinnedMesh
     sola legata agli snodi: 6.002 triangoli con ombra e redini, 3 chiamate (prima 16); le persone 1.956 triangoli
     (fisionomie nello shader), sempre una chiamata. Borgo più pieno: chiamate 125 → 114 (`docs/GRAFICA_3D.md`).
   - *Persone*: ≤ 2.000 triangoli e ≤ 8 oggetti a persona (pezzi uniti per snodo); geometrie condivise tra persone
     (colori diversi per istanza dove si può); animate a piena frequenza entro ~40 m, a metà frequenza fino a ~120 m,
     ferme oltre, non disegnate (o sagome) oltre ~200 m; al più ~12 animate insieme e ~40 visibili.
     **Fatto meglio del vincolo** (`js/3d/persone3d.js`, novembre 2026): tutte le persone del blocco stanno in
     **una sola `InstancedMesh`**, quindi **1 chiamata di disegno** invece di una a persona, e 0 per chi non è
     visibile (`count` conta solo le persone visibili). L'articolazione degli arti è nel vertex shader
     (`onBeforeCompile`: per vertice il verso dell'oscillazione e la quota dello snodo, per istanza fase e
     ampiezza del passo), i colori di veste, pelle e capelli e la capigliatura sono attributi di istanza, la
     corporatura sta nella matrice di istanza; elmo e lancia delle guardie stanno nella stessa geometria e si
     chiudono in un punto per chi non li porta. 1.070 triangoli a persona (1.282 con gli attrezzi dei
     viandanti; 1.251 col corpo unico del 4/12/2026, nel borgo di prova 115 chiamate e 632 mila triangoli prima e dopo) (17.120 per 16, **+2,3 %** dei triangoli
     di scena nel borgo). La geometria si rifà per Scena, perché porta gli attributi di istanza, e `libera()` la
     pulisce col resto di `abitanti.object`; il **materiale è uno solo per tutta la partita**
     (`userData.condivisa`, PR #231), così il cambio di blocco non ricompila lo shader. Verificato in headless:
     dopo un cambio di blocco geometria nuova, stesso materiale, zero `dispose`, 16 persone prima e dopo.
     Il seguito del cavaliere (G5, `compagni3d.js`, fino a 4 figure, solo a piedi) è una InstancedMesh a parte:
     **+1 chiamata** e ~5.200 triangoli nel borgo e nel bosco (misure in `docs/COMPANIONS.md` §6).
     Ripiego per il confronto: `?persone=capsule` (il segnaposto di `abitanti3d.js`,
     una chiamata a persona). Il tetto di 8 oggetti a persona resta la regola per chi non può usare le istanze.
     Misura headless (borgo del seme 570549, `&centro=97042,80681`, 16 persone in campo): chiamate del
     fotogramma 170 senza persone → **171 con**, triangoli 565.661 → 582.781. I millisecondi in headless non
     valgono (rendering software): il gruppo «personaggi» va letto con `F3`/`F4` sulla scheda vera.
   - *Sempre*: nessun lavoro oltre ~1,5 ms in un solo fotogramma (a pezzi o nel Worker); niente materiali o texture
     creati durante il gioco, solo al caricamento; alpha test solo dove serve; il cavaliere a pezzi era fino a 84
     chiamate; dal 4/12/2026 è un corpo unico con scheletro (1–31 chiamate secondo il rango, `docs/GRAFICA_3D.md`).
   - *Ogni PR* che aggiunge cose disegnate dichiara costo e budget e passa dal percorso di prova alla partenza e nel
     caso peggiore (bosco fitto; nel borgo con `&centro=` sul borgo, quando c'è); risultati nella tabella in fondo.
7. **Verifica e regola fissa.** Percorso di prova prima e dopo ogni PR che aggiunge cose disegnate; tabella dei risultati
   in fondo a questo documento. Una PR che fa sforare il budget non entra in `main` senza una decisione dell'utente.

## Organizzazione

- **M7 è in pausa** finché questa milestone non è chiusa (decisione dell'utente, regola 4): nessuna sessione aggiunge
  cose disegnate nuove; si possono chiudere lavori già in corso solo se non aumentano il costo.
- **Sessione responsabile: «M1 - grafica»** (decisione dell'utente). Le altre la consultano prima di aggiungere cose
  costose e non cambiano renderer, preset o budget.
- I passi 2–5 toccano file di tutte le sessioni (`main.js`, `terrain.js`, `vegetazione3d.js`, `castle3d.js`,
  `knight3d.js`): si lavora un file alla volta, avvisando prima il proprietario, unendo `main` spesso.

## Dove stanno i parametri (dalle sessioni proprietarie)

- *Vegetazione* (`js/3d/vegetazione3d.js`, `js/mondo/vegetazione.js`): livelli e distanze in `creaModelli` (alberi
  60 / 300 / oltre; cespugli 35 / 160 m). **Regola delle varianti**: ogni livello di un tipo ha o tante varianti quante
  il livello vicino (una per specie, stessa forma a ogni distanza) o una sola condivisa; con numeri diversi l'oggetto
  cambia identità avvicinandosi. `controllaVarianti` lo verifica al caricamento. Aggiungere una specie costa una
  chiamata di disegno per livello, non triangoli per istanza: nel bosco fitto la vegetazione è a 32 chiamate su 35 e `VICINO` (erba 70 m, felci 70, ciottoli 50); densità in `VEGETAZIONE`; ombre
  finte in `OMBRE` (sole 1024², piede 2048²); micro-rilievo del prato in `materialeSuolo` (`wPrato`, entro 80 m).
- *Strade e fiumi* (`js/3d/acqua.js`, sessione M6): nastro delle strade (`creaNastroStrada`) alzato di 0,25 m sul terreno
  disegnato con `polygonOffset`; nastri dei fiumi a +0,03 m sul pelo. **Cambiando la profondità** (invertita o due
  passate) verificare che non spariscano né sfarfallino.
- *Anelli dell'orizzonte*: quota da `quotaFinale` (`js/mondo/scena.js`, sessione M6); un materiale ridotto per gli anelli
  non dovrebbe richiedere cambi lì, altrimenti scrivere a M6.

## Rischi e incertezze

- [Probabile] La profondità logaritmica e l'MSAA sono una parte grossa del costo nel bosco; lo dirà il passo 1.
- [Ipotesi] Con ANGLE su Direct3D 11 non è certo che ci siano `EXT_clip_control` (profondità invertita) ed
  `EXT_disjoint_timer_query_webgl2` (timer GPU): il passo 1 lo verifica e mostra nel pannello F3 cosa c'è.
- [Ipotesi] `reversedDepthBuffer` sul buffer di profondità del canvas (24 bit) potrebbe non bastare per 0,2 m–130 km:
  in quel caso le due passate, più lavoro ma soluzione classica.
- [Certo] I timer GPU possono mancare su alcuni browser o driver: il ripiego (F4, tempi CPU) è più grossolano.
- [Probabile] Gli impostor si notano da vicino se la distanza di passaggio è troppo corta; si tarano guardando.
- [Certo] Il simil-realistico nel browser su scheda integrata ha un tetto: ombre proiettate vere, luce che rimbalza,
  decine di persone dettagliate non ci staranno. Si sceglie dove spendere: dettaglio vicino al cavaliere, impressione
  d'insieme lontano.
- Costo in tempo [Ipotesi]: 2–3 sessioni di lavoro per i passi 1–5, senza contenuti nuovi.

## Decisioni prese con l'utente (novembre 2026)

1. M7 in pausa durante questa milestone.
2. Obiettivo: 60 FPS nel preset medio, mai sotto 30.
3. Sessione responsabile: «M1 - grafica».
4. Scheda: Intel UHD Graphics 730 (ANGLE, Direct3D 11), 1920×1080 al 100%.

### Novembre 2026, sera: terreno e cielo oltre il budget alla partenza

Misura dell'utente (partenza, 23:37): GPU 13,4 ms; terreno 8,0 (blocco 3,7 · orizzonte 4,3) su 4,5; acqua, cielo ed
effetti 2,1 su 1,5 (cielo 1,2). Rimedi:
- **anelli dell'orizzonte cotti** come il blocco (`cuociOrizzonteAPezzi` in `terrain.js`): una texture per anello
  (2048² fino a 6 km, 1024² oltre), con blocco e anelli interni disegnati nel foro (senza, il nero del foro sbavava nelle
  mipmap: linee scure sulle giunture). Gli anelli si disegnano dopo gli altri opachi (`renderOrder` 1): i pixel coperti
  da blocco, alberi ed edifici non si calcolano. Al caricamento un anello per passo (headless 628 ms in tutto; sulla
  scheda vera molto meno). Il cotto si legge in coordinate dell'oggetto (`vLocCotto`), non in `vMondo` che si avvolge
  ogni 8192 m;
- **cupola del cielo** disegnata per ultima con il test di profondità (sessione Cielo e meteo).

### Riaperto e lavorato: lo sforamento della vegetazione nel bosco fitto

**Stato: riaperto dall'utente il 27 novembre 2026 dopo la sua misura, lavorato nella PR «Bosco fitto».**
Era stato sospeso il 27/11 («solo se la ritiro fuori dopo prove di lentezza»).

Il piano «+7 forme» **non era in sospeso: era già unito** (PR #218, 24/11, «Livelli di dettaglio: la variante è la
specie»). Risolveva la *coerenza*, non il costo: un castagno a 200 m diventava un'altra pianta avvicinandosi, perché i
livelli avevano numeri di varianti diversi. Le chiamate della vegetazione misurate dopo sono **32 su 35**, non le
34-35 stimate.

**Misura «prima» dell'utente** (27/11, Brave, UHD 730, 1884×917, qualità media, MSAA 4×, profondità invertita,
`?seme=570549&prova&centro=99937,43289`): FPS medio 65,4 · 1 % peggiori 49,8 · fotogramma peggiore 30,0 ms · GPU
13,5 ms (picco 17,1) · 149 chiamate · 996 mila triangoli. Per gruppi: terreno blocco 3,7 · terreno orizzonte 1,3 ·
veg. sagome lontane 0,7 · veg. sagome 2,4 · veg. erba 0,1 · **veg. resto 4,6 (picco 7,8)** · cielo 0,4. Vegetazione in
tutto **7,7 su 6,5** ⚠, terreno **4,9 su 4,5** ⚠. CPU «vegetazione aggiorna» 0,42 (1 % 1,8, max 2,4).
A qualità alta i numeri sono identici: **il preset non cambia niente**, difetto da guardare a parte.

Pesa «veg. resto», cioè la geometria: nel bosco fitto le **latifoglie fra 18 e 50 m erano 119 piante per 215 512
triangoli** (~1 800 l'una), più di tutte le 71 253 sagome messe insieme (142 506).

**Fatto nella PR «Bosco fitto»** (misure headless su `main` aae06e4, stesso indirizzo):

| | prima | dopo |
|---|---|---|
| triangoli della vegetazione | 626 934 | **529 260** (−15,6 %) |
| triangoli della scena | 1 015 516 | **917 842** (−9,6 %) |
| chiamate della vegetazione | 32 | **32** (nessuna in più) |

Il taglio viene dal livello ricco delle latifoglie portato da 50 a 35 m (−113 632 triangoli); i tronchi più sottili non
cambiano il conto, i piedi dei tronchi lo rialzano di ~16 mila.

**Attenzione: il guadagno in millisecondi non è dato per scontato.** La misura del 21/11 qui sotto dice che il costo
segue i pixel coperti, non i triangoli: togliendo 187 mila triangoli la vegetazione scese solo da 7,2 a 7,0 ms, perché
«veg. resto» calò da 4,9 a 3,8 ma «veg. sagome» salì da 1,6 a 2,5. Questa volta si tolgono vertici a alberi che
coprono gli stessi pixel di prima: se «resto» è limitato dai pixel il guadagno resta piccolo. **Da rimisurare
dall'utente** con lo stesso indirizzo e `&qualita=medio`; se non basta, il passo seguente non è tagliare altri
triangoli ma lavorare su diradamento e misura delle sagome.

**Esito, misura dell'utente del 27/11 alle 23:41, dopo la #239** (stesso indirizzo e `&qualita=medio`):

| | prima (22:31) | dopo (23:41) |
|---|---|---|
| veg. resto | 4,6 ms (picco 7,8) | **3,8** (picco 8,3) |
| vegetazione in tutto | 7,7 ⚠ | **6,9** ⚠ (budget 6,5) |
| GPU totale | 13,5 (picco 17,1) | **12,7** (picco 17,0), budget 15,5 |
| FPS medio | 65,4 | **69,8** |
| triangoli | 996 mila | **885 mila** |

**Il taglio dei triangoli ha reso più del previsto: −0,8 ms, non ~0,2.** La cautela scritta sopra (il costo segue i
pixel coperti) vale per le sagome, non per questi alberi: fra 18 e 50 m ogni latifoglia costava ~1 800 triangoli ed
erano abbastanza vicine da pesare anche come geometria, non solo come pixel. Da tenere presente la prossima volta:
il limite «i triangoli non contano» non è generale, dipende da quanto l'oggetto è grande sullo schermo.

Cosa resta, in ordine di importanza:
- la vegetazione sfora ancora di **0,4 ms** (6,9 su 6,5), ma il **totale è 12,7 su 15,5**: c'è margine. Il prossimo
  guadagno non sta più nella geometria degli alberi ma nelle **sagome** (2,3 + 0,7 = 3,0 ms per 71 mila istanze
  sovrapposte): diradarle prima o rimpicciolirle;
- il **picco** di «veg. resto» è peggiorato (7,8 → 8,3) e il **fotogramma peggiore resta 30,1 ms**: non l'ha toccato
  questa PR, è lo scatto al cambio di livello o di blocco. L'1 % peggiore fermo a 49,8 FPS è l'artefatto del vsync
  spiegato più sotto (un fotogramma oltre 10 ms aspetta il giro dopo a ~100 Hz), non un peggioramento;
- il **terreno** resta a 4,9 su 4,5, +0,9 dal 21/11: non è della vegetazione, va cercato a parte;
- il **preset qualità non cambia niente** (alta e media danno numeri identici): difetto a parte.

## Risultati del percorso di prova

Scheda Intel UHD 730 (il browser Brave nasconde il nome), 1920×935, seme 570549 (`?seme=570549&prova`).

| Data | Versione | FPS medio | 1% peggiori | GPU totale | Terreno | Vegetazione | Edifici | Personaggi | Resto | Chiamate | Triangoli |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 20/11/2026 | main dopo #122–#123 (riferimento) | 38,0 | 19,9 | 24,7 | **16,7** | 4,9 | 0,1 | 0,1 | 1,8 | 301 | 859 mila |
| 20/11/2026 | main dopo #124–#125 (terreno cotto, sagome) ⚠ | 43,8 | 20,0 | 17,5 | 5,5 | **10,8** | 0,0 | 0,1 | 1,0 | 127 | 1222 mila |
| 20/11/2026 | main dopo #126 (partenza standard) | **75,7** | 49,8 | **11,4** | 5,1 | 3,4 | 0,2 | 0,1 | 1,0 | 310 | 720 mila |
| 21/11/2026 | bosco fitto (`&centro=99937,43289`), profondità logaritmica, MSAA | 46,3 | 24,9 | 16,4 | 4,9 | 10,3 | 0,0 | 0,1 | 0,9 | 127 | 1234 mila |
| 21/11/2026 | bosco fitto, **profondità invertita**, MSAA | **71,7** | 33,2 | 13,3 | 4,4 | 8,8 | 0,0 | 0,1 | 0,3 | 127 | 1253 mila |
| 21/11/2026 | bosco fitto, profondità logaritmica, senza MSAA | 57,3 | 25,0 | 13,7 | 3,3 | 9,5 | 0,0 | 0,1 | 0,6 | 127 | 1234 mila |
| 21/11/2026 | bosco fitto, main dopo #130–#132 (latifoglie leggere, vegetazione a pezzi, profondità invertita) | **83,1** | **49,8** | **10,9** | 4,4 | 6,5 | 0,0 | 0,1 | 0,3 | 131 | 1000 mila |
| 21/11/2026 | **nuova base** partenza (rocca), main dopo #135–#140 (meno mare, borgo, campi, curvatura, foschia) | 99,2 ¹ | 98,0 ¹ | 7,2 | 3,8 | 2,6 | 0,3 | 0,1 | 0,4 | 272 | 708 mila |
| 21/11/2026 | **nuova base** bosco fitto, stessa versione | 77,6 | 49,8 | 11,3 | 3,8 | **7,2** ⚠ | 0,0 | 0,1 | 0,2 | 128 | 1085 mila |
| 21/11/2026 | partenza dopo #141 (siepi) | 98,2 ¹ | **50,3** ⚠ | 6,9 | 3,9 | 2,2 | 0,3 | 0,1 | 0,4 | 272 | 660 mila |
| 21/11/2026 | **base attuale** partenza, main dopo #143 (erba vicina a fasce, latifoglie medie a 200 m) | 100,0 ¹ | **99,0** | 6,7 | 3,8 | 2,0 | 0,3 | 0,1 | 0,3 | 272 | 655 mila |
| 21/11/2026 | bosco fitto, main dopo #143 | **82,1** | 49,8 ² | 11,1 | 4,0 | 7,0 ⚠ | 0,0 | 0,1 | 0,2 | 127 | 898 mila |
| 21/11/2026 | bosco fitto, main dopo #144 (sagome diradate da 300 m) | **84,1** | 49,8 ² | 10,7 | 4,0 | 6,5 | 0,0 | 0,1 | 0,2 | 127 | 882 mila |
| 21/11/2026 | **base attuale** partenza **nuova** (#147: rocca in pendio a 97,0 / 80,6 km, quota ~1200 m), main dopo #153 (cavallo, fiumi, mura in pietra, ponti) | 97,9 ¹ | 50,0 ² | 8,4 | **5,7** ⚠ | 1,7 | 0,2 | 0,1 | 0,6 | 153 | 694 mila |
| 21/11/2026 | **base attuale** bosco fitto, stessa versione | 83,7 | 49,8 ² | 10,7 | 4,0 | 6,3 | 0,0 | 0,1 | 0,2 | 143 | 870 mila |
| 27/11/2026 | bosco fitto, main aae06e4 (prima della PR #239) ⚠ | 65,4 | 49,8 ² | 13,5 | **4,9** ⚠ | **7,7** ⚠ | 0,0 | 0,1 | 0,4 | 149 | 996 mila |
| 27/11/2026 | bosco fitto, main dopo #239 (livello ricco a 35 m, tronchi sottili e vari, piede del tronco) | **69,8** | 49,8 ² | **12,7** | **4,9** ⚠ | **6,9** ⚠ | 0,0 | 0,1 | 0,5 | 149 | 885 mila |

Dopo #147 la partenza del seme 570549 è un'altra (castello di casata in pendio, montagna attorno): non confrontabile con
le righe precedenti. Lì il terreno sfora (5,7 ms su 4,5); per sapere se pesa il blocco o l'orizzonte il percorso ora
separa «ter. blocco» e «ter. orizzonte» (somma «terreno in tutto»). Nel bosco fitto i ~4000 rami secchi di #152 non pesano.

Nuova base (21/11/2026, qualità alta = media sullo schermo di riferimento al 100 %). Le Carte sono rigenerate (#135):
la scena della partenza e il bosco non sono gli stessi di prima, quindi il confronto con le righe precedenti è solo
indicativo. ¹ Alla partenza gli FPS sono fermi alla frequenza dello schermo (~100 Hz): conta la GPU, 7,2 ms.
- Bosco fitto: vegetazione 7,2 ms, **oltre il budget di 6,5** (sagome lontane 0,6 · sagome 1,6 · erba 0,1 · resto 4,9;
  latifoglie vicine ~4400 istanze, 300 mila triangoli). Totale ancora entro il budget (11,3 su 15,5). Segnalato alla
  sessione Vegetazione.
- Partenza: CPU massimo 14,3 ms, quasi tutto «vegetazione: aggiorna» (massimo 13,5, 1% peggiori 4,4); prima il massimo
  del processore era 7,2 ms. Non perde fotogrammi (peggiore 20,2 ms) ma va riportato sotto ~8 ms prima di borgo
  abitato e personaggi. Segnalato alla sessione Vegetazione.
- Terreno 3,8 ms in entrambi i punti (era 4,4–5,1).

Dopo #141 (siepi) lo scatto del processore alla partenza era peggiorato (1% peggiori 21,1 ms di «vegetazione: aggiorna»):
era il ricalcolo dell'erba vicina, tutto in un fotogramma. Con #143 (a fasce, tetto di ~1,5 ms condiviso) alla partenza
nessun fotogramma supera 10,2 ms e «vegetazione: aggiorna» ha massimo 3,1 ms.
² Bosco fitto: l'1% peggiore a 49,8 FPS (20 ms) è il doppio del periodo dello schermo a ~100 Hz: un fotogramma che
supera 10 ms aspetta il giro successivo. GPU di picco 14,9 ms.
Bosco fitto dopo #143: le latifoglie medie a 200 m hanno tolto 187 mila triangoli, ma la vegetazione è scesa solo da 7,2 a
7,0 ms: «veg. resto» 4,9 → 3,8, «veg. sagome» 1,6 → 2,5 (38 786 istanze). Il costo segue i pixel coperti, non i triangoli
[Probabile]: le sagome con alphaTest (discard) sovrapposte disegnano più volte gli stessi pixel, e il discard toglie alla
scheda lo scarto anticipato per profondità. Sforamento 0,5 ms con il totale a 11,1 su 15,5.

Ultima riga (bosco fitto, il caso peggiore): obiettivo raggiunto (83,1 FPS, 1% peggiori 49,8, fotogramma peggiore
20,2 ms); scatti risolti (CPU massimo 7,2 ms, nessun compito lungo; prima il pannello F3 ricostruito a ogni fotogramma e la
ridistribuzione della vegetazione tutta in un fotogramma). **Budget ritarati sulle misure (proposta all'utente):**
terreno 4,5 · vegetazione 6,5 (bosco fitto) · borgo, cavallo e persone insieme 3 · resto 1,5 = ~15,5 ms su 16,6.

Terza riga (stessa partenza della prima): obiettivo di 60 FPS raggiunto con margine (GPU 11,4 ms su 13,5; CPU 3,4 ms di
media, 21,7 ms di massimo). Vegetazione: sagome lontane 1,2 · sagome nel blocco 0,4 · erba 1,3 · resto 0,5 ms. Resta da
misurare un punto difficile (bosco fitto: la seconda riga, scena a 99937, 43289, aveva vegetazione a 10,8 ms).

⚠ Seconda riga: la prova era partita dal salvataggio dell'utente (scena centrata a 99937, 43289), non dalla partenza
standard: la vegetazione non è confrontabile. Da allora `?prova` non legge né scrive salvataggi (parte sempre dalla
partenza del seme) e il riquadro separa la vegetazione (sagome lontane, sagome nel blocco, erba, resto) e riporta i
tempi del processore (media, 1% peggiori, massimo).

Lettura: la GPU è il collo di bottiglia (24,7 ms su 26,3 ms di fotogramma); il **terreno** vale due terzi. Edifici e
personaggi costano ~0,1 ms: unire le geometrie (passo 5) non è urgente. Ordine dei passi rivisto: prima terreno
(passo 3) e profondità (passo 2), poi vegetazione.

### Scatti da compilazione (30/11/2026)

Misura dell'utente (borgo con il mare, `?seme=570549&prova&centro=97114,80674`, qualità media): FPS medio 57,9, 1 %
peggiori 29,9, fotogramma peggiore 66,6 ms; «invio comandi» massimo 55,4 ms, 2 compiti lunghi oltre 50 ms.
Causa (misura headless delle chiamate GL per fotogramma): **shader compilati durante il gioco**, dentro
`renderer.render`. Una compilazione sincrona su ANGLE/Direct3D 11 costa decine di ms. Due origini:
- cavaliere e cavallo non passavano dalla precompilazione (`preparaScheda` copre solo gli oggetti del blocco);
- il **numero di luci puntiformi** entra nella chiave del programma: i materiali erano compilati con 0–1 luci (le 4
  luci vicine nascevano al primo fotogramma, ogni torre-porta di rocca o castello porta la sua), disegnati con 5. Ognuno
  si ricompilava quando entrava in vista; al cambio di blocco con un numero diverso di rocche, di nuovo.

Rimedio (`main.js`): **numero di `PointLight` fisso per tutta la partita**, 4 luci vicine + `LUCI_TORRI` (2) posti per
le torri-porta: accese le più vicine alla camera (riordinate ogni secondo), le altre nascoste, i posti vuoti tenuti da
luci a intensità 0 (`fissaLuci`). Durante la preparazione di un blocco le luci dei suoi oggetti restano spente mentre si
compila (`nascondiLuciDi`). Dopo ogni caricamento, scambio di blocco, nascita di cavaliere, cavallo o fuoco da campo:
`compileAsync` della scena intera (headless 2,5 ms, una volta). Headless, percorso di prova e tre cambi di blocco:
nessun programma nuovo nella scena di gioco (prima 4 nel percorso), sempre 6 luci puntiformi.
**Regola:** niente `PointLight` nuove durante il gioco; una sorgente in più passa dalle luci vicine (`sorgenti`).
**Programmi della cottura** (`terrain.js`, `tieniCottura`): la cottura del suolo al cambio di blocco ricompilava 12–15
programmi nei fotogrammi della preparazione (1–3 a pezzo), perché ogni materiale di cottura si liberava subito dopo il
disegno e three.js buttava il programma con lui. Ora resta vivo l'ultimo materiale di ogni variante (al più 4–5) e si
libera il precedente solo dopo il disegno con il nuovo. Headless, tre cambi di blocco: **0 programmi nuovi** (prima 15
a cambio).
### Ordine di disegno del suolo (30/11/2026)

Misura dell'utente (borgo con il mare, `centro=97114,80674`): terreno 6,2 ms (blocco 4,3, orizzonte 1,9) su 4,5.
three.js ordina gli opachi per id del materiale: il blocco del suolo, creato per primo, si disegnava **prima di
tutto**, quindi ogni pixel del suolo eseguiva lo shader intero anche dove poi lo coprivano case, alberi, erba e sagome.
Ora il blocco ha `renderOrder` 0,5 (`suoloDopoGliOpachi` in `main.js`): dopo gli altri opachi, prima degli anelli
dell'orizzonte (1) e del cielo (1000). I pixel già coperti li scarta il test di profondità. Strade, piedi delle case e
suoli dei villaggi stanno sopra con `polygonOffset`, quindi l'ordine non li cambia. Le fiamme additive sono tutte
`transparent`, quindi vengono comunque dopo. Confronto headless di un fotogramma prima e dopo nello stesso punto:
nessuna differenza nel suolo, cambiano solo le cose che si animano. **F4 (misura per gruppi)**: i gruppi si disegnano
nell'ordine del fotogramma vero (`ORDINE_GRUPPI` in `prestazioni.js`), con il blocco dopo vegetazione, edifici e
personaggi. Prima lo si misurava per primo, senza niente davanti: il suo costo era gonfiato rispetto al gioco. Per
confrontare le misure vale il **GPU totale** del giro normale.

### Edifici oltre il budget: misura divisa (30/11/2026)

Misura dell'utente nel borgo con il mare: edifici 1,9 ms (picco 2,9) su 1,5. Il piede degli edifici (fascia di terra e
sassi attorno alle case, #299; `borgo-edifici-piede` 19 mila triangoli, alphaTest, due facce) era il sospettato, ma
senza una misura non si sa quanto pesa. Il F4 ora divide il gruppo in **«edif. piede»** (mesh `…-piede`) ed **«edif.
resto»**; la famiglia «edifici» ne somma i due e si confronta con il budget di 1,5. Con la misura dell'utente si
decide se alleggerire il piede da lontano (a pezzi per zona, spento oltre ~150 m) o lavorare sul resto.

### Nebbia della Carta (01/12/2026)

Misura di G3: ridisegno della Carta intera in Storia 48 ms, in Libera 3,5. In viaggio (G2) la Carta si ridisegna fino
a 8 volte al secondo. Misura headless (canvas 2D in software, 1920×1080, Conoscenza 1200×900 celle): `disegnaNebbia`
intera 53–67 ms (7 composizioni a schermo intero), `mascheraNebbia` intera 3,7 ms, copia di una nebbia già pronta
1 ms. Rimedio (`cartaVista.js`, `nebbiaComposta`): la nebbia composta resta in un canvas della vista e si rifà tutta
solo se cambiano misure, zoom, posizione o generazione della Conoscenza; se cambia solo la Conoscenza, `mascheraNebbia`
annota le celle cambiate e si rifà solo quel rettangolo (più tre celle per lato). Confronto pixel con il disegno intero:
5 valori su 8,3 milioni diversi, al più di 2/255. Headless in Storia, vista ferma e Conoscenza che cambia: ridisegno
**39–68 → 7–16 ms**. Zoom e trascinamento rifanno ancora tutta la nebbia (come prima).

### Punti di prova (01/12/2026)

Dopo la #380 (vegetazione) il vecchio bosco fitto (`&centro=99937,43289`) cade in una radura: le misure fatte lì prima e
dopo non si confrontano. Ora i punti hanno un nome (`PUNTI_PROVA` in `main.js`, seme 570549) e si aggiornano in un
posto solo quando il generatore cambia il mondo (superato dal 02/12, vedi «Punti di prova robusti»):
- `&punto=bosco` (80000, 32000): **caso peggiore**, quello del budget. Headless, media di 8 direzioni dello sguardo:
  vegetazione 69 992 istanze, 32 chiamate, 394 mila triangoli; scena 108 chiamate, 819 mila triangoli. Nello stesso
  ramo il vecchio punto: 48 341 istanze, 20 chiamate, 285 mila triangoli; scena 99 chiamate, 702 mila;
- `&punto=borgo` (97114, 80674): borgo con il mare, per edifici e persone;
- `&punto=partenza`: la partenza del seme, come `?prova` senza punto.
`&centro=x,z` resta per i casi liberi. Le righe della tabella qui sotto prima del 01/12/2026 con «bosco fitto» sono del
vecchio punto: la nuova base va misurata con `&punto=bosco`.

### Punti di prova robusti (02/12/2026)

Con il mondo del 02/12 `&punto=bosco` (80000, 32000) partiva sotto un lago: le coordinate fisse non reggono ai cambi
del generatore. Ora i punti si scelgono a ogni caricamento dalla Carta del seme (`puntoBosco` in `main.js`):
- `&punto=bosco`: la cella di Carta con più bosco nel quadrato di 7 km attorno, con lei e le 8 vicine all'asciutto
  (niente mare, laghi, fiumi, paludi); a parità la più vicina al centro. ~5 ms su 120×90 celle;
- `&punto=partenza`: fuori dalla porta del borgo di partenza (come `?prova` senza punto);
- `&punto=borgo` (dal 05/12, prima uguale a `partenza`): dentro le mura del borgo di partenza, in piazza (o a metà
  della via principale), all'asciutto e fuori dagli edifici (`puntoNelBorgo`); vedi «Punto del borgo dentro le mura»;
- `&centro=x,z`: punto fisso a mano.
Se al punto c'è acqua profonda il cavaliere va al punto percorribile più vicino (entro 1 km) e il riquadro finale lo
avvisa. Il riquadro riporta sempre «punto del giro: x, z» (m del mondo, partenza del cavaliere) con il link
`&centro=x,z` per rifare il giro lì: si confrontano solo misure con lo stesso punto e lo stesso seme.

### Tracciato delle strade in parallelo (02/12/2026)

La generazione di una Carta in Node (seme 570549) dura ~54 s: il tracciato fine delle strade (`precalcolaStrade`) da solo
~30 s, ed è a valle di quasi tutte le altre fasi. La ricerca di un tratto (`tracciaTratti` in `strade.js`) non legge gli
altri tratti; li leggono solo gli innesti alle porte e l'indice. Quindi il lavoratore (`lavoratore.js`,
`tracciatoInParallelo`) divide i tratti fra lavoratori figli (lo stesso file; i processori meno uno, al più 4), ciascuno
con una copia della Carta, e poi fa innesti e indice in ordine (`precalcolaStrade` con i risultati). I pontili calcolati dai
figli (`pontileScena`, tenuti nella Carta) si ricalcolano sulla Carta del lavoratore. Senza Worker, o con un processore
solo, si fa tutto in sequenza come prima; un errore in un figlio fa ripiegare sulla sequenza.
- **Identica byte per byte** al calcolo in sequenza (impronta di tutta la Carta finale, dopo villaggi e griglia): semi
  570549, 12345, 825636, 42.
- Node, 3 lavoratori veri (`worker_threads`): ricerca dei tratti 25 → 9,6 s; più ~4 s di innesti e rifiniture, che
  restano in sequenza.
- Browser headless (4 processori, quindi 3 figli), Carta pronta da zero con `&rigenera`: 63,0 → 55,4 s. In headless i
  figli impiegano 12–17 s invece di ~9: la grafica software (SwiftShader) usa gli stessi processori [Probabile]; sulla
  scheda vera il guadagno dovrebbe avvicinarsi a quello di Node.

### Maglia fitta lungo le strade sui pendii (02/12/2026)

`MAGLIA_FINE` (`scena.js`): celle del blocco divise 3×3 lungo le strade dove il pendio trasversale supera 30° e la cella
grossa sbaglia oltre 0,3 m (dettagli in `docs/ESPLORAZIONE_3D.md`). Costo per la scheda video: solo triangoli in più nella
mesh del blocco (stessa chiamata, stesso materiale, stessa cottura). Misurato in Node sui due blocchi più fitti di strade
ripide di 4 semi: +0,9–36 mila triangoli su 131 mila (570549 44000,70000: +28,5 mila, confermato nel browser headless:
terreno 159 562 triangoli, scena 737 mila); `&punto=bosco` e `&punto=borgo`: nessuna cella fine, invariati. Preparazione del
blocco (Node, a pezzi nel browser): +80–100 ms nei blocchi di montagna più fitti, invariata altrove. I ms di GPU del
terreno vanno misurati sulla scheda vera (`&prova&centro=44000,70000`, F4); con 3×3 invece di 4×4 i triangoli in più si
dimezzano circa (4×4: +23–62 mila).

### Minimappa (28/11/2026)

Misura dell'utente (seme 825636, Libera, allargata, zoom tutto indietro, mondo svelato): 20 FPS girando lo sguardo, con
GPU a 10,4 ms. Causa: ogni cambio di direzione ridisegnava tutto il mondo (tutte le strade in tre passate, i fiumi, i
siti), senza scartare nulla, e calcolava il rilievo fine a passi di 768 m. Rimedio: fondo in cache, dettaglio per zoom,
stato a icona (regola in `docs/ESPLORAZIONE_3D.md`, «Minimappa»). Ms di CPU per ridisegno, in headless (rendering
software; tra parentesi il lavoro della tela compreso):

| Caso | Prima, girandosi | Dopo, girandosi | Dopo, fondo rifatto (raro) |
|---|---|---|---|
| allargata, 256 m/px (caso dell'utente) | 16,4 (161) | 0,06 (0,3) | 8,9 (9,5) |
| allargata, 32 m/px | 1,4 (14) | 0,06 (0,4) | 4,3 (4,6) |
| allargata, 4 m/px | 0,5 (6,1) | 0,03 (0,3) | 7,4 (7,7) |
| piccola, 4 m/px | 0,2 (0,7) | 0,01 (0,04) | 1,8 (1,8) |

Il fondo si rifà solo spostandosi di un quarto della vista, cambiando zoom, a nebbia cambiata (al più una volta al
secondo) o mentre il rilievo fine si calcola (al più ogni 250 ms). Ridotta a icona: nessun lavoro.

### Sagome ritagliate (02/12/2026)

Misura dell'utente nel bosco (59500, 44500, qualità media): vegetazione 9,3 ms su 6,5, di cui sagome 4,5 ms con 23 mila
istanze da due triangoli. Il costo sono i pixel (quadrati con alpha test sovrapposti, metà scartati), non i vertici.
Ora ogni sagoma è un poligono convesso di 12 vertici attorno all'albero visto di lato, uno per tessera dell'atlante
(`poligonoSagoma` in `vegetazione3d.js`: rette di appoggio in 12 direzioni, margine di 2,5 pixel, ritagliate alla
tessera); lo shader prende i vertici da una tabella per tessera, quindi resta una sola chiamata. Area del poligono
rispetto al quadrato: dal 25 % (abete slanciato) al 57 % (pino), media ~42 %. Verifica in headless leggendo l'atlante:
nessun pixel dell'albero (alfa ≥ 0,5) fuori dal poligono in nessuna tessera. Vale anche per le sagome lontane.

### Orizzonte a spicchi (02/12/2026)

Misura dell'utente nel bosco (59500, 44500): orizzonte 2,6 ms (anelli da 73 e 66 mila triangoli), terreno in tutto 4,8
su 4,5. Ogni anello era una sola mesh, disegnata anche alle spalle della camera. Ora i triangoli di ogni anello sono
ordinati in 12 spicchi attorno al centro (`ORIZZONTE.spicchi`) e ogni spicchio è una mesh con gli stessi buffer
dell'anello (attributi e indici condivisi, `drawRange` e sfera propri): three.js scarta quelli fuori dall'inquadratura.
L'anello intero resta, nascosto, per la cottura del colore (stesso materiale degli spicchi). Headless, media di 8
direzioni dello sguardo nel bosco: 755 → 660 mila triangoli, 112 → 131 chiamate.

### Diagnosi del picco e edifici per materiale (02/12/2026)

Misure dell'utente: nel bosco un picco di 50 ms nell'invio dei comandi (un solo compito lungo); nel borgo «edif. resto»
2,2 ms con pochi triangoli. Due righe in più nel riquadro del percorso, senza effetti su ciò che si vede:
- «fotogrammi più lenti per il processore»: i 3 peggiori con il secondo del giro e quanti programmi, texture e geometrie
  sono nati in quel fotogramma (programmi > 0: compilazione tardiva; texture o geometrie: caricamento sulla GPU), più il
  secondo del compito lungo più lungo;
- edifici divisi per materiale dal suffisso del nome della mesh (`edificioPerMateriale` in `prestazioni.js`): «edif.
  muri» (pietra, mattone, scuro, merli), «edif. intonaco», «edif. tetti» (tetto, paglia), «edif. legno», «edif. piede»
  e «edif. resto» (stoffa, verde, strade, effetti…).

### Geometrie caricate in anticipo (04/12/2026)

Misura dell'utente nel bosco dopo la #434: picco di 45,9 ms nell'invio dei comandi a 3,5 s del giro, con una geometria
nuova e nessun programma o texture nuovi (poi 42,2 ms a 3,8 s, 21 ms con 12 geometrie). three.js carica sulla GPU i
buffer di una mesh solo la prima volta che la disegna, cioè quando entra nell'inquadratura o diventa visibile. Headless,
registrando il primo disegno di ogni mesh: durante il giro entravano per la prima volta una fattoria (14 mesh, ~5 MB),
gli spicchi dell'orizzonte e soprattutto i livelli vicini delle latifoglie (`latifoglia-18-*`, `-35-*`: 6–11 MB
ciascuno di attributi per istanza), nascosti finché un albero di quella specie non si avvicina.
Ora (`preparaGeometrie` in `main.js`), dopo ogni `compileAsync` le mesh mai preparate, anche quelle nascoste, si
disegnano una volta in un pixel dello schermo (forbice), a lotti di ~4 MB per fotogramma, ignorando l'inquadratura, con
uno strato della camera (31) acceso anche sulle luci. Non in un bersaglio a parte: lì three.js usa altri programmi (senza
tone mapping) e li compilava, da 40 a 75 programmi. Headless: nessun programma nuovo, tutte le geometrie pronte prima del
giro, nessun primo disegno durante il giro.

### Budget dei borghi (04/12/2026)

Misura dell'utente nel borgo (60014, 73868): GPU 13,8 su 15,5, ma edifici 2,2 su 1,5 (muri 1,0) e vegetazione 3,7 su
6,5. Lo shader della pietra è leggero: semplificarlo da lontano o dividere le mura in tratti varrebbe 0,3–0,7 ms in tutto
e gli edifici resterebbero sopra 1,5. Deciso dall'utente: nei borghi il budget passa a edifici 2,5 e vegetazione 5,5, con
lo stesso totale. Nel riquadro del percorso (`budgetDelGiro` in `main.js`) vale se il giro parte entro 600 m
(`RAGGIO_BORGO`) dal centro di una rocca: con il seme 570549 `&punto=borgo` è a 149 m, `&punto=bosco` a 1 527 m.

### Sagome lontane a rettangolo e diradamento da 220 m (04/12/2026)

Misura dell'utente nel bosco dopo la #432: sagome 3,8 ms (prima 4,5), ma sagome lontane 1,4 ms (prima 1,0). Lontane e
piccole sullo schermo, pesano per i vertici: il poligono da 12 vertici costava più del quadrato. Ora le sagome lontane
usano un rettangolo stretto attorno al poligono della tessera (`rettangoloSagoma`, 4 vertici, un materiale a parte); le
vicine tengono il poligono. Le sagome del blocco si diradano da 220 m invece che da 300 (`SAGOME_DIRADA.da`, deciso dal
cardine; l'abete pieno resta fino a 60 m). Headless nel bosco, media di 8 direzioni: triangoli 995 → 836 mila (sagome
lontane 181 → 36 mila), chiamate 144 invariate; il diradamento avviene nello shader e non cambia i triangoli contati.

### Alberi vicini dal più vicino al più lontano (04/12/2026)

«veg. resto» (modelli 3D: abeti entro 60 m, abeti medi fino a 300 m, cespugli, latifoglie medie) valeva 3,6 ms nel bosco.
Le istanze di ogni mesh si scrivevano nell'ordine del generatore: un albero lontano disegnato prima di uno vicino che
lo copre pagava i suoi pixel per niente. Ora `ridistribuisci` raccoglie le istanze dei modelli 3D e le scrive dal più
vicino al più lontano (ordinamento per secchi da 1 m, lineare, array riusati per vegetazione); le sagome restano come
prima. Headless (swiftshader: i pixel li calcola il processore, quindi i pixel coperti si vedono nel tempo), bosco
59500, 44500, solo i modelli 3D della vegetazione, somma di 8 direzioni: `main` 457 e 452 ms, dopo 412 e 406 ms (−10 %).
Tutta la scena: 1 589 contro 1 592–1 675 ms, dentro il rumore.

### Cespuglio medio lontano (04/12/2026)

Il cespuglio a dettaglio medio (fino a 160 m, ~400 istanze nel bosco) ha ora un terzo livello oltre i 60 m: lo stesso
cespuglio senza le schegge del bordo, che a quella distanza non arrivano a un pixel. I numeri a caso del livello medio sono
registrati e riletti, così i ciuffi restano negli stessi posti e il passaggio a 60 m non fa saltare la forma; le altre 19
specie restano identiche al bit (verifica in Node). Triangoli per cespuglio 124/132 → 80. Headless nel bosco, media di 8
direzioni: cespugli medi 52 → 34 mila triangoli, totale 836 → 818 mila (−2 %), chiamate 144 → 146 (un livello in più).

### Erba corta e oggetti minuti della prova del suolo (05/12/2026)

Misura di main dopo #491–#502: senza `&suolo=prova` nulla cambia (chiamate e triangoli come il 04/12); con il flag la
vegetazione costa in headless +23 % nel bosco e +49 % nel borgo (erba corta #495, oggetti minuti #491). Leve decise dal
cardine, tutte solo con il flag: erba corta entro 10 m (prima 14; minimo dei 10–15 chiesti dall'utente) con il cerchio
5 m avanti lungo lo sguardo (centrato sulla camera finiva ~5 m davanti al cavaliere) e più rada da 6 m; ciuffi più stretti
(0,9–1,1 invece di 1,2–1,7); oggetti minuti entro 30 m (prima 45). Headless, flag acceso, main e branch alternati due
volte, media di 8 direzioni con l'erba vicina rifatta per ogni direzione:

| | main | branch |
|---|---|---|
| bosco: triangoli vegetazione | 599 mila | **560 mila** |
| bosco: ms erba / minuti (soli) | 16,5 / 18 | **14 / 9** |
| bosco: ms vegetazione in tutto | 207 | 218 (rumore ±7 %) |
| borgo: triangoli vegetazione | 278 mila | **241 mila** |
| borgo: ms erba / minuti (soli) | 40 / 7 | 38 / **4** |
| borgo: ms vegetazione in tutto | 112 | 110 |

I minuti si dimezzano; l'erba quasi non cala (i ciuffi vicinissimi restano) e il totale della vegetazione resta nel rumore
di swiftshader: l'obiettivo del +10 % sul senza flag non è dimostrato. Decide la misura GPU dell'utente.

### Punto del borgo dentro le mura (05/12/2026)

Segnalazione dell'utente: `&punto=borgo` partiva fuori dal borgo (era per costruzione uguale a `&punto=partenza`). Ora il
cavaliere parte dentro le mura del borgo di partenza (`puntoNelBorgo` in `main.js`): il centro della piazza o, se è
occupato, il primo punto libero su anelli fino a 0,8 del raggio; senza piazza, a metà della via principale. Libero =
dentro la cinta, percorribile e fuori da muri ed edifici di ogni rocca; se non c'è, si torna fuori dalla porta con un
avviso. Il riquadro finale lo scrive («dentro le mura del borgo di partenza, in piazza»). Con il seme 570549: punto
60089, 73832, a 5 m dal centro della piazza (raggio 9 m), 71 m dalla rocca, quindi budget del borgo (`RAGGIO_BORGO`).
Il cavaliere resta fermo per tutto il giro: la vista di gioco (camera a 4,5 m) è dentro le mura; la vista alta (camera a
120 m, 70 m d'altezza) guarda il borgo da fuori, come negli altri punti.

Nuovo riferimento del borgo (headless, media di 8 direzioni attorno al cavaliere; ms di swiftshader, solo rapporti):

| | fuori dalla porta (prima) | in piazza (ora) |
|---|---|---|
| chiamate | 152 | 159 |
| triangoli | 651 mila | 607 mila |
| edifici: chiamate / triangoli / ms | 49 / 81 mila / 19 | **66 / 124 mila / 58** |
| vegetazione: chiamate / triangoli / ms | 37 / 253 mila / 73 | 29 / 166 mila / 61 |
| terreno ms | 55 | 66 |

In piazza gli edifici pesano circa il triplo: è il caso che il budget del borgo (edifici 2,5 ms) deve coprire. La
misura GPU dell'utente con il nuovo punto diventa il riferimento.

### Ombre del sole (12/12/2026)

Richiesta dell'utente (dopo il tone mapping): ombre proiettate vere, solo vicino al cavaliere. `main.js`, `OMBRE_SOLE`:
shadow map del sole (PCF) su un quadrato di 70 m che segue il cavaliere, agganciato alla griglia dei suoi texel;
mappa da 1024 nella qualità media, 2048 nell'alta, spenta nella bassa (`PRESET_QUALITA.ombre`); si ridisegna una volta
ogni 3 fotogrammi e solo di giorno. Proiettano edifici, alberi e arbusti ai livelli fino a 40 m, cavallo,
cavaliere, carri e seguito (le persone di rocche e borghi no); ricevono terreno ed edifici. Dentro il quadrato le ombre finte della vegetazione sul terreno
sfumano via (`uOmbraVera`, terrain.js) e le ombre a disco di cavaliere e cavallo si nascondono. `&ombre=no` le spegne
per il confronto. Il profilatore per gruppi (F4, secondo giro del percorso) disegna la mappa solo con il primo gruppo:
lì il costo delle ombre non si legge, si legge nel giro normale.

Misura headless (`&visita&ora=12`, media di 8 direzioni, mappa ridisegnata a ogni disegno; ms di swiftshader, solo
rapporti; prima = main dopo #624):

| punto | chiamate | triangoli | ms prima → media (1024) → alta (2048) |
|---|---|---|---|
| bosco | 99 → 131 | 817 → 841 mila | 157 → 169 → 172 |
| borgo (piazza) | 166 → 281 | 675 → 934 mila | 126 → 176 → 210 |
| partenza | 152 → 238 | 695 → 880 mila | 132 → 150 → 155 |

Nel borgo, con la mappa ferma (solo ricevere): 144. Quindi disegno della mappa ~32 e ricezione ~18 su 126: a
fotogrammi alterni ~+27 %. La mappa costa per gli edifici (uniti per materiale su tutto il borgo: entrano interi anche
fuori dal quadrato) e per le persone (istanze di tutto il borgo). Riduzioni possibili, da decidere con la misura GPU:
persone senza ombra (−1/3 della mappa nel borgo), aggiornamento ogni 3 fotogrammi, mappa 1024 anche nell'alta.
Applicate il 13/12/2026 (cardine) le prime due: persone senza ombra e mappa ogni 3 fotogrammi. Nel borgo i triangoli
della mappa scendono da ~259 a ~182 mila (−30 %); con un disegno ogni 3 invece di 2 la mappa costa in media circa la
metà di prima per fotogramma (stima: i ms di swiftshader di questa misura oscillavano troppo). La ricezione non cambia.

Con la luce di #649 (13/12/2026), borgo alle 12, metà bassa dello schermo: con le ombre vere p25 50 → 47, mediana
83 → 80, p75 123 → 119. I pixel che cadono nell'ombra vera (~9 % dello schermo, quasi tutti all'ombra degli edifici)
hanno mediana 49 e p25 22; con `shadow.intensity` 0,75 il p25 sale solo a 25: i più scuri sono superfici già scure
anche senza l'ombra vera (legno, sottogronde). Alla partenza l'ombra vera tocca lo 0,1 % dello schermo.

**Mappa solo quando serve e ombre nette in qualità media (13/12/2026).** Misura dell'utente nel borgo (UHD 730, media):
GPU 18,1 ms su 15,5. Deciso dall'utente: (a) la mappa si ridisegna solo quando il cavaliere si allontana di 8 m dal suo
centro, quando il sole gira di 0,5° o quando compaiono cose nuove che proiettano (`OMBRE_SOLE.passo`, `gradi`); proiettano
solo edifici e alberi vicini, mentre cavaliere, cavallo, carri e seguito tornano all'ombra a disco; (b) nella qualità media
`BasicShadowMap` (una lettura per pixel, bordo netto), nell'alta resta il PCF (5 letture). Headless, borgo alle 12 (main →
ramo): ridisegni della mappa in 20 s da fermo 42 → 0, camminando 11 m 44 → 1; ricezione (fotogramma con mappa ferma) ~188
→ ~158 ms di swiftshader, contro 155 senza ombre; mappa 117 → 87 chiamate. Pixel nell'ombra vera 9,7 → 7,9 % (mancano
cavaliere, cavallo e carri). Il MSAA non si tocca.

## Registro degli scatti nel pannello F3 (13/12/2026)

Segnalato dall'utente: uno scatto ogni 3–4 s, nel borgo e fuori, a ogni ora, anche da fermo. Per trovarne la causa sulla
macchina vera, il pannello F3 mostra gli ultimi 8 fotogrammi oltre 45 ms (o con più di 25 ms di processore), con il
secondo, la distanza dal precedente, il tempo di processore e le parti più pesanti di quel fotogramma (`partiCPU`, ora
divise anche in «acqua e Carta», «cronaca», «vista lontana», «conoscenza»), più programmi, texture e geometrie nati dallo
scatto prima (programmi nuovi = compilazione della scheda, per esempio al cambio del numero di luci). Processore basso in
uno scatto = causa fuori dal codice del gioco (raccolta della memoria, scheda video). Anche in `kd.scatti`.

**Sole a passi sfumati (14/12/2026).** Dopo #661 l'utente vedeva l'ombra dei merli spostarsi a scatto ogni ~20 s (la
mappa si ridisegnava a ogni 0,5° di sole). Ora sole, cielo, riempimento e finestre seguono l'ora a passi di 15 minuti di
gioco (3 minuti col sole sotto 8°), e ogni passo sfuma in 4 s reali; durante la sfumatura la mappa si ridisegna a
fotogrammi alterni, poi resta ferma (`LUCE_PASSI` e `oraDellaLuce` in main.js; `&ora=H` resta fissa, `&dalle=H` scorre).
Headless, borgo da fermo, 1 ora di gioco ogni 60 s reali dalle 10 alle 12: main 21 ridisegni l'ora, ognuno un salto di
0,5°; ramo 4 passi l'ora, ciascuno una sfumatura di ~4° in ~7 ridisegni (29 l'ora). Al tramonto (18,3–18,8) passi di 3
minuti quasi continui: 108 ridisegni l'ora, con ombre già deboli. Differenza per pixel fra fotogrammi successivi: massimo
0,58 → 0,71 a mezza giornata, 0,58 → 0,80 al tramonto (scala 0–255; nessun salto).

**Alba e tramonto senza scatti (13/12/2026).** Segnalazione dell'utente: all'alba e a Vespri muri e piani degli edifici
«si rigenerano» con uno scatto. Non erano programmi nuovi (headless, da 5,5 a 7 e da 18 a 19,5: 0 programmi, 0
geometrie nuove). Era la direzione del sole: per le ombre la luce guarda un bersaglio vicino al cavaliere, ma quando le
ombre si fermavano (sole sotto ~1,7°) la posizione della luce tornava quella di cielo.js, a 1000 m dall'origine, e la
direzione cambiava di colpo su tutti i muri. Ora la posizione si rimette dietro al bersaglio a ogni fotogramma. In più
le ombre vere non si accendono e spengono di colpo: la loro forza sale tra 1,7° e 8° di sole (`OMBRE_SOLE.sfuma`) e con
lei sfumano al contrario le ombre finte della vegetazione (`uOmbraVera.w`) e i dischi di cavaliere e cavallo. Misura
(borgo, differenza media per pixel tra due ore vicine, 0–255): al passaggio, alle 18,62–18,625, 3,4 → 0,6 (pixel
cambiati di oltre 12: 13 % → 0,3 %); il passo normale vale 0,4–0,8. Prova: `?visita&dalle=H` comincia all'ora H con il
tempo che scorre.

Prima prova dell'utente (Brave, 64 FPS): gli 8 scatti registrati cadevano tutti fra 7 e 10 s dall'apertura, con
«geometrie +2…+20» e processore fino a 67 ms non attribuito: è `preparaGeometrie` all'avvio, non lo scatto periodico,
che quindi resta sotto i 45 ms. Soglia ora relativa: fotogramma oltre 1,7 volte il solito (media mobile, almeno 25 ms) o
processore oltre 12 ms; 12 righe; l'intestazione dice il secondo attuale (per capire se gli scatti sono vecchi). Nuove
parti misurate: «cortili», «qualità», «geometrie sulla scheda», «ombre del sole».

### Programmi ricalcolati a ogni fotogramma (13/12/2026)

Segnalazione dell'utente: uno scatto ogni 3–4 s, anche da fermo. Headless da fermo nel borgo (alle 12, 30 s): nessun
programma, geometria o texture nuova, numero di luci costante; ma three.js ricalcolava parametri e chiave del programma
(`getProgram`, senza compilare) centinaia di volte, perché uno stesso materiale passava tra mesh normali e InstancedMesh
(legno degli edifici: porte, travi e imposte a istanze; legno dei carri: casse con colore per istanza, ruote senza) e,
nella mappa d'ombra, tra caster normali e a istanze. Ogni ricalcolo alloca memoria che poi il raccoglitore deve
liberare. Rimedio: copia del legno per le istanze (`mat.legnoIstanze`, edifici3d.js), legno dei carri con e senza
tinta (`materialeLegno(tinta)`, carri3d.js), materiale di profondità proprio per le InstancedMesh che proiettano
(`profonditaIstanze`, main.js). Ricalcoli in 12 s: da 648 + 4 × 160 a 2 × 54; memoria allocata in 30 s da 92 a
74 MB (`getParameters` da 14 a 4,3 MB). Restano le allocazioni minute di persone e carri (`ingombro` in abitanti3d.js,
`viaLibera` in carri3d.js, ~10 MB in 30 s).

