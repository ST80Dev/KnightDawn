# Grafica 3D — stile simil-realistico da codice

> Regole di stile e piani di lavoro sull'aspetto di modelli e superfici. Mondo, terreno come dati, milestone:
> `docs/ESPLORAZIONE_3D.md`. Decisione di partenza (novembre 2026): dopo la valutazione di M4, **simil-realistico,
> non iper-realistico**, spinto al massimo con il solo codice; apporti esterni da decidere dopo (vedi in fondo).

## Convenzioni (valgono per tutti i modelli nuovi o rifatti)

- **Schermo di riferimento: 1920×1080.** Il repo è pubblico, ma le scelte di misura si prendono
  sull’esperienza di gioco dell’autore su quello schermo: non si rimpicciolisce né si comprime nulla per
  formati minori. Gli schermi più piccoli devono restare **usabili** (niente parti irraggiungibili o tagliate),
  non ottimali. Attenzione: su un monitor 1080p la finestra del browser è alta circa 900–950px, non 1080.
- **Obiettivo:** proporzioni vere, materiali credibili, buona luce. Non fotorealismo. Il giudizio si dà dalla
  distanza di gioco (3–5 m dal cavaliere), non dal primo piano.
- **Forme:** solidi di rotazione (`LatheGeometry`), calotte, superfici incurvate, normali lisce. Le scatole
  restano solo dove la forma vera è squadrata (mattoni, travi, casse).
- **Materiali:** `MeshStandardMaterial` per ciò che deve sembrare metallo, pietra levigata, stoffa, cuoio
  (`metalness`, `roughness`). `MeshLambertMaterial` resta per superfici grandi e opache (terreno, vegetazione).
- **Riflessi:** per scelta dell'utente niente mappe d'ambiente: i metalli sono satinati (`MeshPhongMaterial`, luccichio
  del sole). Se un giorno servissero riflessi veri: `MeshStandardMaterial` + ambiente generato dal cielo (PMREM),
  rigenerato solo al cambio di luce e mai nello stesso fotogramma della creazione della Scena.
- **Texture:** solo generate dal codice (canvas o shader). Non sono asset esterni. Colori dalla palette.
- **Dettaglio fine nello shader:** dove la griglia è troppo rada per dare forma (terreno: un punto ogni 7,8 m),
  si inclina la normale nello shader con rumore in coordinate del blocco: solo luce, la geometria e `getHeight`
  non cambiano. Si dissolve con la distanza.
- **Colori chiari sotto il sole:** con il sole a intensità 3,4 un colore quasi bianco satura al massimo e le
  facce rivolte al sole diventano identiche. Verificare con una misura (piano illuminato a 0–60°) prima di
  usare colori sopra ~`#e0e0e0`.
- **Prestazioni:** obiettivo 60 FPS (`CLAUDE.md`). Il cavaliere ~15 000 triangoli; in headless il rendering è
  software e non fa testo: gli FPS li misura l'utente con `F3`.

## Cavaliere (`js/3d/knight3d.js`)

Attività parallela a M7, autorizzata dall'utente (deroga alla regola 4 di `CLAUDE.md`, come la vegetazione).
**Sospesa dopo il passo 1 (novembre 2026):** l'utente ha detto «il cavaliere per adesso va bene così». I passi 2–4
restano qui come piano: non riprenderli senza una sua richiesta.
Vincolo: stessi punti di snodo e misure del corpo (anca, ginocchio, caviglia, spalla, gomito, busto, testa,
mantello), così movimento, animazione, collisioni e camera non cambiano.

Limite noto [Certo]: con le sole primitive una figura umana resta un manichino ben fatto. Il cavaliere in
armatura completa con elmo chiuso è il caso più favorevole: niente volto, mani nude o capelli.

1. **Forme e metallo vero — fatto, accettato dall'utente.** Grande elmo con fessure, fori di respirazione e
   rinforzi in ottone; spallacci a lamine; cosciali, ginocchiere, schinieri, scarpe a lamine; bracciali,
   cubitiere, guanti; sopraveste con falda e cintura; scudo curvo con bordo di ferro e umbone; spada con
   guardia, pomolo a disco e fodero. ~15 000 triangoli. **Riflessi tolti** su richiesta dell'utente («omettere così
   tanto realismo nei riflessi su armatura ed elmo», novembre 2026): metalli satinati Phong con il solo luccichio
   del sole, stoffa/cuoio/legno Lambert; niente mappa d'ambiente (PMREM), quindi anche nessun ricalcolo al cambio di luce.
2. **Texture da codice.** Cotta di maglia alle giunture, trama della stoffa (sopraveste, mantello), cuoio,
   graffi e usura sull'acciaio (variazione di `roughness`), stemma disegnato su scudo e sopraveste al posto
   delle croci in rilievo.
3. **Mantello che si muove.** Telo suddiviso che ondeggia con velocità e curve; scudo che oscilla, testa che
   segue lo sguardo.
4. **Ombra vera del cavaliere** (facoltativa): ombra proiettata limitata alla zona attorno a lui al posto del
   disco finto. Si decide guardando gli FPS.

### Aspetto del cavaliere per livello, ruolo e Onore — deciso con l'utente, 28/11/2026, da fare

Oggi il modello è sempre lo stesso (grande elmo, cotta, scudo con la croce, spada, mantello rosso) anche per il
garzone con 3 oro: non è coerente. Regola: **abiti completi standard per livello**, più colori e segni per ruolo e
Onore; l'equipaggiamento comprato cambia solo i numeri, non l'aspetto (rivisto con l'utente lo stesso giorno: prima era
un pezzo 3D per ogni oggetto del catalogo). Motivo: la modellazione dei pezzi sarebbe decine di oggetti, lavoro tolto
al mondo; il cavaliere si vede sempre di spalle a 3–5 m, il mondo intorno è ciò che rende il gioco vario. Livelli,
ruoli ed Esperienza in `docs/EARLY_GAME.md` §2, Onore in `docs/GDD.md` §2, casate in `docs/FACTIONS.md`.

**1. Abito e testa per rango** (sette, uno per rango; teste decise con l'utente il 2/12/2026 su un mock approvato: dai
ranghi bassi sparisce il cappuccio con il volto in ombra, «sembrava un palombaro»). La testa conta più del corpo: in terza
persona si vede da dietro e di lato. Viso low-poly (occhi, naso, sopracciglia, orecchie, barba e baffi) dal Garzone al
Maestro.

| Rango | Testa | Corpo |
|---|---|---|
| Garzone | testa nuda, capelli e barba | tunica di lana fino al ginocchio, cintura, calze e scarpe; niente armi |
| Scudiero | cappello di ferro a tesa larga, viso scoperto | giaco imbottito, stivali, spada corta, scudo tondo di legno |
| Cavaliere Errante | camaglio di maglia aperto sul viso, cervelliera | maglia e sopravveste con lo stemma, spada, scudo, mantello, speroni |
| Cavaliere Esperto | bacinetto aperto a punta con nasale, camaglio | come l'Errante, più le gambe di piastra (primi pezzi di piastra) |
| Cavaliere Maestro | bacinetto con la visiera a becco alzata, barba brizzolata | in più braccia di piastra e spallacci |
| Cavaliere Veterano | bacinetto con la visiera a becco chiusa | armatura completa con gorgiera |
| Cavaliere Leggenda | grande elmo decorato: corona e croce dorate | armatura completa con gorgiera |

**2. Ruolo: colori, non pezzi.**
- **Via giurata:** sopravveste, scudo e gualdrappa del cavallo nei **colori della casata** (generati in G3).
  **Via della ventura:** colori e stemma propri.
- **Capitano della casata:** **stendardo quadrato** sulla lancia o al seguito (come storicamente il banneret); gli altri
  cavalieri un pennoncello triangolare, quando portano la lancia.

**3. Onore (−5…+5): segni piccoli, sempre colori o stemmi.**
- Alto: finiture d'oro sullo scudo, mantello di qualità; per strada la gente si scosta (abitanti).
- Basso: stemma coperto o scudo senza insegne, mantello scuro, il «cavaliere senza colori».
- Lo scudo capovolto come disonore resta un possibile **evento** (punizione pubblica), non una regola di aspetto.

**Vincoli.**
- Stessi snodi e misure del corpo di oggi (vedi sopra): animazione, collisioni e camera non cambiano.
- Volto: prima coperto (cappuccio, cuffia, elmo) per non fare un manichino; dal 2/12/2026 (decisione dell'utente) viso
  low-poly scoperto con barba dal Garzone al Maestro, elmo chiuso dal Veterano.
- L'abito si cambia **solo quando cambia il livello**, colori e stemmi quando cambiano ruolo o Onore: mai per
  fotogramma; un solo modello alla volta, stesse chiamate di disegno di oggi (~15 000 triangoli al massimo).
- Modalità Libera: parte con l'abito del suo livello (Cavaliere Errante).
- Gli stessi abiti serviranno ai cavalieri non giocanti (G3–G5).

**Tranche.**
- **A — con l'investitura (G1 passo 6):** abiti Garzone, Scudiero e Cavaliere Errante. Il garzone diventa cavaliere anche a
  vedersi, ma inesperto. (Teste e abiti dei ranghi successivi: vedi sotto, 2/12/2026.)
  **Stato: fatto, da provare dall'utente.** `js/3d/knight3d.js`: `buildModel(abito)` con `ABITI` e `abitoPerRango`;
  `knight.abito(nome)` ricostruisce il modello solo quando cambia il livello (main.js lo controlla ogni secondo) e copia la
  posa, senza scatti. Il volto resta in ombra sotto cappuccio o cuffia. Misure (Node, senza la torcia): Garzone 4 092
  triangoli e 28 chiamate, Scudiero 5 408 e 42, Cavaliere Errante 8 770 e 50; il modello di prima (Veterano) 15 082 e 86.
  La Libera parte con l'abito del Cavaliere Errante.
- **B — con G3 fazioni e nomi:** colori e stemmi delle due vie, segni dell'Onore.
  **Stato: fatto, da provare dall'utente** (G3 passo 2). Giurato: sopravveste nel campo della casata, scudetto sul petto,
  stemma dipinto sullo scudo, gualdrappa del cavallo nel campo. Di ventura: lo stemma scelto all'investitura fra tre
  (`stemmiDiVentura`; per la Libera e le partite di prima il primo dei tre). Onore ≥ +3: bordo dello scudo dorato e
  mantello pregiato nel colore dello stemma; ≤ −3: «senza colori» (lana grezza, scudo di legno nudo, mantello scuro).
  `Knight.insegne === false` (passo 3) toglie i colori. Si ridipinge solo quando cambiano signore, insegne o Onore
  (`knight.livrea`, `cavallo.gualdrappa`), mai per fotogramma. Misure (Node, senza torcia): Cavaliere Errante 8 372
  triangoli e 45 chiamate (prima 8 770 e 50: la croce in rilievo e l'umbone sono diventati pittura), più 1 chiamata con
  lo scudetto sul petto.
- **Teste e sette ranghi** (2/12/2026). **Stato: fatto, da provare dall'utente.** `testaPerAbito` e `testaConViso` in
  `js/3d/knight3d.js`, `ABITI` con i sette ranghi; `&rango=<id>` fuori dalla Storia mostra l'abito di un rango (solo il
  modello). Misure (Node, senza torcia; prima → dopo): Garzone 4 092 → 4 214 triangoli e 28 → 37 chiamate, Scudiero
  5 408 → 5 770 e 42 → 54, Cavaliere Errante 8 384 → 8 762 e 46 → 57, Esperto 10 330 e 68, Maestro 14 922 e 84, Veterano
  14 284 e 73, Leggenda 14 764 e 84 (il modello di prima con il grande elmo: 14 696 e 82). Tutti sotto ~15 000 triangoli
  e sotto le 86 chiamate di riferimento (`docs/PRESTAZIONI.md`).
- **Ritocchi dopo la prova** (3/12/2026). **Stato: fatto, da provare dall'utente.** Tesa dello Scudiero stretta e
  spiovente (era «un sombrero»); testa con viso +18 % (`TESTA_VISO`), occhi e sopracciglia più marcati, apertura del
  camaglio più larga; busto più stretto in alto, spalle più vicine (`SPALLA_X` 0,255, prima 0,29), deltoide tondo sulle
  braccia di stoffa e maglia, spallacci accostati dal Maestro in su. Misure (prima → dopo): Garzone 4 214 → 4 454 e
  37 → 39, Scudiero 5 770 → 6 010 e 54 → 56, Errante 8 762 → 9 002 e 57 → 59, Esperto 10 330 → 10 570 e 68 → 70;
  Maestro, Veterano e Leggenda invariati (14 922, 14 284, 14 764).
- **Corpo unico con scheletro — prova** (4/12/2026, deciso dall'utente: «rimodellare meglio tutta la base del
  cavaliere», prima uno Scudiero di prova). `buildCorpoUnico` in `js/3d/knight3d.js`, solo con `&corpo=nuovo` e solo
  per lo Scudiero: un `SkinnedMesh` (colori nei vertici) sugli stessi snodi del modello a pezzi, ora ossa; pesi sfumati
  alle giunture (spalla, collo, anca, ginocchio, gomito). Spalle a 0,19 m (prima 0,255) con la spalla del giaco che segue il braccio (profilo continuo collo-spalla-braccio), collo corto dentro il colletto del
  giaco, testa con barba, occhi, naso e sopracciglia come masse. Scudiero: 6 010 → **4 766** triangoli, 56 → **12**
  chiamate. Se l'utente approva: gli altri sei ranghi sulla stessa base, poi le persone dei borghi.
- **Corpo unico per i sette ranghi** (4/12/2026, approvato lo Scudiero: «procedi con gli altri ranghi»). Sempre con
  `&corpo=nuovo`. Tre pelli sullo stesso scheletro, una chiamata ciascuna: stoffa, cuoio, pelle e maglia (opache);
  ferro (lucido: piastre di gambe dall'Esperto, di braccia e spallacci dal Maestro, gorgiera dal Veterano, cervelliera e
  bacinetti, paraspalle dal Maestro: cupola aderente sulla spalla e due lame sul braccio, con rivetti); sopravveste col materiale della livrea (`applicaLivrea` invariata),
  senza maniche e con spalle larghe, sopra la maglia fino al collo (Veterano e Leggenda: lunga e larga fin sotto il
  ginocchio); camaglio corto che finisce sotto la sopravveste
  (Errante, Esperto, Maestro). Viso: naso a piramide, bocca sotto i baffi, mento di profilo. Elmo del Veterano a pan di
  zucchero più piccolo; Leggenda col grande elmo del modello a pezzi. Mantello dall'Esperto: più corto per Esperto e Maestro, più lungo per la Leggenda. Mantello con pieghe a ventaglio e orlo arrotondato (anche nel modello a pezzi). Con i colori di uno stemma è nel colore
  del campo (più cupo con l'Onore medio, pregiato con l'alto) e porta ornamenti nel secondo smalto, con un motivo fisso
  per stemma (dalla sua chiave, senza toccare il generatore). Giurato (`livrea.giurata`, da `Knight.via`): lo stemma della
  casata grande sul dorso, in uno scudo filettato, e il motivo della casata fra bordura, fasce all'orlo e scaglioni; tutti
  i giurati della stessa casata hanno lo stesso mantello. Di ventura: niente stemma sul dorso, il motivo del proprio
  stemma fra cinque (anche seminato di crocette e grande croce). Una tela 256×512 per cavaliere, nessuna chiamata in più. Misure (modello a pezzi → corpo unico, triangoli e
  chiamate): Garzone 4 454/39 → 3 651/1, Scudiero 6 010/56 → 4 885/11, Errante 9 002/59 → 8 123/15, Esperto 10 570/70 →
  10 039/14, Maestro 14 922/84 → 11 893/14, Veterano 14 284/73 → 11 412/14, Leggenda 15 356/84 → 11 120/31 (col mantello nuovo).
- **Corpo unico predefinito** (4/12/2026, mandato dell'utente al cardine). `usaCorpoNuovo` è acceso salvo
  `&corpo=vecchio` (il modello a pezzi, per il confronto). Verificate in headless le pose di `createKnight` sui sette
  ranghi: camminata, scatto, sella da fermi e al galoppo, seduto al fuoco, torcia; nel gioco, senza parametri e con
  `&corpo=vecchio`, nessun errore. Correzioni: la falda segue le cosce soprattutto davanti (pesi divisi fra le due
  gambe al centro), un poco più larga ai fianchi, cosce più sottili sopra l'anca: in sella e nel passo lungo la coscia
  non la buca; il manico della torcia passa nel pugno. Svenimento e combattimento non hanno pose proprie del modello.
- **Testa e chioma** (4/12/2026, collaudo dell'utente): calotta più bassa e arrotondata, la testa non sale più
  cilindrica. Chioma media: guscio sopra il cranio, aperto sul viso, che copre orecchie e nuca fino alla mascella (il
  Garzone a capo scoperto; sotto il cappello di ferro dello Scudiero e l'elmo col nasale dell'Errante restano solo le
  ciocche alla nuca e dietro le orecchie, sotto il bordo; dai camagli in su niente). Triangoli: Garzone 3 707 → 3 879,
  Scudiero 4 941 → 5 061, Errante 8 179 → 8 299, chiamate invariate.
- **Petto, stemma, mani, mantello** (5/12/2026, collaudo dell'utente): la piega del petto un poco più in basso; lo
  stemma sul petto adagiato sulla sopravveste (ogni vertice 4 mm davanti alla stoffa: prima era dietro e se ne vedeva
  un pezzo); pugni chiusi (palmo, nocche, pollice) che reggono torcia, redini, arma e scudo; mantello attaccato più in
  basso e vicino alla schiena, che non ruota più tutto insieme ma si piega lungo la sua lunghezza (`drappeggia`: un
  quarto dell'angolo all'attacco, il resto distribuito verso l'orlo, con un'onda col passo e al galoppo; in sella il
  panno scende e si piega all'indietro sulla groppa, seduto si stende a terra). ~450 vertici ricalcolati solo quando
  l'angolo cambia. Triangoli: +~350 a rango (pugni e stemma più fitto), chiamate invariate.
- **C — quando esisteranno quei livelli (G4, S5):** stendardo del Capitano.
- **Stendardi** (`rocca3d.js`, `creaStendardi`; 5/12/2026, richiesta dell'utente: «pali tutti identici con stendardi
  quadrati in aria, tesi anche senza vento»): stoffa pesante mossa nel vertex shader (`innestoStoffa`), con fase per
  istanza e nessun lavoro CPU a fotogramma. Il vento è lento e variabile, con raffiche per asta, finché il meteo non ne
  avrà uno: circa il 30 % del tempo bonaccia, il 15 % vento teso. Con poco vento il vessillo pende lungo l'asta e fa
  pieghe; col vento si apre, il lembo cede e le onde corrono dall'asta alla coda. Forme:
  - vessillo d'arme;
  - gonfalone con tre code, appeso a una traversa (sta nella geometria dell'asta e si chiude nello shader dove non serve);
  - pennone triangolare sulle torri (`su: 'torre'`), su un'asta corta;
  - vessillo grande sul mastio;
  - i drappi sopra le porte restano appesi e quasi fermi, scostandosi appena dal muro.

  Il ritmo è rallentato il 6/12/2026 (l'utente: «vibrano troppo velocemente»), con tutti i valori nella tabella
  `STOFFA`: col vento teso un'onda ogni ~2,5 s, in bonaccia ~7 s; raffiche che cambiano in ~28 s; meno onde lungo la stoffa.
  Drappi sulle facciate con cornici (7/12/2026; l'utente: il drappo del palazzo era addossato e tagliato dai
  marcapiani): appesi a una traversa in cima a un braccio che sporge dal muro (`stacco`: 0,5 m sul palazzo, 0,35 m
  sulle case della via principale). Hanno pieghe verticali e dondolano piano (`STOFFA.staccato`); braccio e traversa
  sono istanze delle aste. I drappi delle mura e delle porte restano addossati.
  Altezze delle aste fra 0,8 e 1,2 volte. Tele 8×6 segmenti. Chiamate invariate; +~95 triangoli per vessillo
  (rocca 598 → 601 mila nel blocco).

## Persone dei borghi (`js/3d/persone3d.js`) — fatto, da provare dall'utente

Il contrasto col cavaliere è voluto: lui è il personaggio del giocatore ed è rifinito, la gente intorno no.
Livello di dettaglio deciso dall'utente (novembre 2026): «arti visibili, testa e capigliatura diverse, niente
riflessi, vestiti definiti e altri particolari che hai fatto sul cavaliere».
- **Forma** (dal 4/12/2026, sulla base del corpo unico del cavaliere): tronco, collo e testa in un solido ad anelli
  (tunica con l'orlo appena svasato, collo, mento, cranio); gambe e braccia nascono dentro il tronco e alle giunture
  l'oscillazione sfuma per vertice (`aSetPeso`: niente arti staccati né spalle a palla); l'orlo della tunica segue
  un poco le cosce, davanti più che dietro. Stessa animazione nello shader, stessi snodi, 1.251 triangoli a persona
  (prima 1.282), sempre una chiamata per tutte. Prima: tronco tornito, spalla tonda e testa staccata.
- **Volto** (4/12/2026, deciso dal cardine: solo a costo quasi nullo): la testa è un solido a 12 spicchi e il volto
  sta nei colori dei vertici: occhi scuri, sopracciglia del colore dei capelli, barba e baffi (un adulto su due circa,
  i calvi più spesso; `iRuolo.z` = guardia + 2 × barba), naso come un vertice spinto avanti. 1.299 triangoli a persona
  (+3,8 %), nessuna chiamata in più. Da vicino gli occhi sono macchie sfumate: è il limite del metodo.
- **Testa e chioma** (4/12/2026, come il cavaliere): calotta più bassa e arrotondata; chioma media che copre orecchie e
  nuca fino alla mascella (la nuca si allunga poco, mai alle spalle), calvi come prima, tonsura per i chierici (volume
  negativo: la cima del guscio rientra nel cranio). 1.347 triangoli a persona (+3,7 %), una chiamata.
- **Volti veri e capigliature chiuse** (5/12/2026, decisione del cardine: tetto +8 %): occhi (ottaedri scuri), arcata
  delle sopracciglia nel colore dei capelli, naso a piramide che sporge, bocca; la barba resta nei colori dei vertici.
  Capigliatura: volume sempre ≥ 1 (sotto entrava nella testa: macchie di cranio), sotto l'equatore il guscio rientra
  verso nuca e mascella (aderente, non staccato dietro) con le punte appena mosse; calvizie a corona pulita (pelato
  davanti e sopra, capelli dietro e ai lati), tonsura dei chierici. 1.402 triangoli a persona (+4,1 %), una chiamata. Le braccia si staccano dal corpo
  di ~12°: a piombo sui fianchi sembravano appese. Proporzioni dal cavaliere (anca 0,90 m, spalla 1,40 m,
  testa 1,60 m), adulto di ~1,72 m, bambino a ~0,65.
- **Capigliatura**: guscio sul cranio il cui bordo inferiore cambia quota secondo la direzione — attaccatura sulla
  fronte davanti, sopra l'orecchio ai lati (guancia e tempia scoperte), giù sulla nuca dietro — e **non è
  simmetrico**: da un lato il ciuffo scende di più (scriminatura). Dal seme: colore (tavola pesata di 9 toni, dal
  corvino al bianco), lunghezza sulla nuca, volume, lato della scriminatura, e qualche adulto calvo (il guscio si chiude a
  volume zero: costa vertici, zero pixel).
- **Materiale**: `MeshLambertMaterial` opaco, un solo materiale. Niente mappe d'ambiente, niente satinature.
  I colori stanno nei pesi per vertice (veste, pelle, capelli): un peso sotto 1 sulla veste scurisce senza
  aggiungere un vestito a parte, così calzoni e scarpe sono la stessa stoffa più scura.
- **Guardie**: cappello di ferro (calotta e falda che scende verso fuori) e lancia nella mano destra; sotto
  l'elmo i capelli non si vedono. Volutamente rozze: devono leggersi come guardie a 3–5 m, non assomigliare al
  cavaliere. Le due parti stanno **nella geometria condivisa da tutti** e per chi non è una guardia si chiudono
  in un punto (`iRuolo.z` a 0, prima `iDota`): triangoli degeneri, zero pixel, **zero chiamate di disegno in più**. È lo stesso
  meccanismo dei calvi ed è la via da seguire per ogni futuro attributo di ruolo (arco, grembiule, bastone).
  Fatto così per i viandanti delle strade (29/11/2026, `ATTREZZI`): zappa, bordone e cappello da pellegrino, gerla,
  ciascuno un insieme (`aSet`) mostrato da `iRuolo.w`; 1282 triangoli a persona invece di 1070.
- **Varietà**: statura e corporatura dal seme nella matrice di istanza; la tavola delle vesti è in
  `abitanti3d.js` ed è stretta (bruni e verdi), quindi ogni persona schiarisce o scurisce la sua di ±15 %.
  Le guardie prendono già il tono della casata da `abitanti3d.js`.
- **Costo**: vedi `docs/PRESTAZIONI.md`. Una sola chiamata di disegno per tutte le persone del blocco.

### Donne (21/12/2026)

Richiesta dell'utente: le popolane sembravano uomini stempiati, senza seno. Ruoli femminili: `DONNE` in persone3d.js
(`popolana`, `contadina`); mai calve, mai barbute. Nella stessa geometria e nella stessa chiamata (bit 8 di iRuolo.z,
acconciatura in iRuolo.z / 16): spalle un poco più strette e fianchi più larghi, braccia appena più vicine, mento e
mascella più fini, sopracciglia sottili e seno accennato (lo shader sposta i vertici del tronco, nessun pezzo in più);
gonna fino ai piedi con la veste lunga (popolana 90 %, contadina 80 %), a metà polpaccio senza; acconciatura dal seme
(`ACCONCIATURE`): crocchia 30 %, treccia 30 %, cuffia di lino 25 %, velo 15 %; le anziane (capelli grigi o bianchi)
sempre il velo. Triangoli per persona 1420 → 1585 (+11,6 %), chiamate invariate (borgo di prova: 132 prima e dopo).
Quote (decisione dell'utente, 21/12/2026: metà dei contadini sono contadine, nei villaggi e sulle strade): donne fra
gli adulti nei villaggi ~55 % per le vie (prima ~33 %) e 50 % negli orti e nei campi (prima 0); sulle strade ~52 % vicino
ai villaggi (prima 27 %), ~34 % vicino ai borghi (prima 18 %), ~12 % in campagna (prima 0, il resto pellegrini e
venditori). Borghi e mercato invariati (44–55 % e 25 %).

Correzione (22/12/2026, segnalazione dell'utente: una calotta bianca con macchie scure copriva il viso). La cuffia era una
calotta sferica che scendeva sotto l'equatore anche davanti; il velo un tronco di cono chiuso tutt'intorno fino agli
occhi; in più i capelli (fino a 0,138 m di lato) bucavano la cuffia (0,133). Ora la cuffia è un guscio aderente
(`copricapo`): bordo sulla fronte, viso scoperto, sopra le orecchie fino alla nuca. Il velo è la stessa cuffia più un drappo
dietro, aperto davanti e a due facce (`drappo`). Sotto cuffia e velo i capelli rientrano nel cranio (shader). Vertici di lino
davanti al viso: cuffia 6 → 0, velo 5 → 0.

**Attrezzi in mano** (22/12/2026, richiesta dell'utente: «chi porta oggetti deve impugnarli»):
- lancia e bordone stanno nella mano destra e ne seguono il braccio (stesso snodo), che oscilla del 65 % in meno;
- la zappa è in spalla, retta dalla mano destra davanti al petto: braccio fermo e un poco avanti, gomito piegato
  (`PRESA`; il gomito del braccio è nuovo nello shader e si piega solo per chi la porta);
- la gerla ha gli spallacci;
- chi tiene un attrezzo, al cenno, saluta col capo invece che col braccio.

Triangoli per persona 1.585 → 1.708 (+7,8 %), attributi e chiamate invariati.

### Gesto di saluto (17/12/2026) — fatto, da provare

Richiesta dell'utente per MISSIONI (persone importanti che si fanno notare entro 15 m): `persona.gesto('cenno')` alza il
braccio destro di lato e saluta agitandolo (~1,4 s: sale in 0,3 s, oscilla ~2,5 volte al secondo, scende negli ultimi
0,3 s) con un piccolo cenno del capo; `persona.gesto('capo')` solo il cenno del capo (~0,8 s). Restituisce false se un
gesto è già in corso; `persona.gesticola` dice se ce n'è uno. Serve che la persona riceva `update(dt)` (abitanti e
viandanti lo fanno). Abitanti: `p.modello.gesto?.('cenno')`; viandanti: `carri.gesto(id)` con l'id di `personaVicina`.
Costo: nessun attributo nuovo (il valore del gesto sta nella quarta componente di `iCapelli`, prima rgb), nessuna
chiamata né triangolo in più (misura headless nel borgo di prova: 131 chiamate e 635 mila triangoli prima e durante); il
braccio gira tutto d'un pezzo attorno alla spalla (nessun gomito: la mano aperta non si distingue a questa scala).
Prova: `&cenni` (o `&cenni=capo`) fa salutare ogni 3 s abitanti e viandanti.

### Fisionomie, corpo e cavallo (22/12/2026), dagli esempi di figure

Esempi di figure più modellate (`&esempi=figure`, PR #757) valutati dall'utente: «compromesso tendendo all'attuale»; teste
«tutte un'identica sfera»; il marrone del cavallo «un po' irreale». Gli esempi sono stati tolti; nel gioco:
- **Fisionomie** (`persone3d.js`, shader). Dal seme della persona (`iPelle.w`) e dall'età (`iVeste.w`, i grigi e bianchi
  sono vecchi) cambiano:
  - cranio (largo, lungo, alto), viso lungo o corto, mascella, mento, naso (lungo, adunco), zigomi, orecchie accennate;
  - barbe di quattro tipi (piena, pizzetto e baffi, corta, solo baffi), stempiature dei vecchi, occhiaie e pelle più
    segnata, ciocche diverse.

  Testa a 11 anelli e 14 spicchi. Le due componenti nuove stanno negli attributi esistenti (diventati vec4): nessun attributo
  in più.
- **Corpo**: cintura di cuoio appena in rilievo, pieghe della tunica verso l'orlo, tronco a 11 spicchi.

  Triangoli per persona 1.708 → 1.956 (regola ≤ 2.000), sempre una chiamata per tutte.
- **Cavallo** (`cavallo3d.js`): il corpo è una SkinnedMesh sola legata agli snodi di sempre, con giunture senza fessure, sezioni
  a superellisse e muscoli appena accennati. La grana del pelo è disegnata dal codice. Lambert, come prima.
  - Mantelli naturali e smorzati (`MANTELLI`: baio, baio scuro, sauro, sauro slavato, morello, grigio, grigio chiaro, roano),
    usati anche dai cavalli dei carri.
  - Il cavallo del cavaliere prende il mantello da cavaliere e montatura (`mantoDelCavallo` in `main.js`): sempre lo
    stesso, anche nelle partite salvate.
  - 6.002 triangoli in tutto (prima 5.912), chiamate 16 → 3 (corpo, ombra, redini).

Borgo più pieno (570549, `&centro=108610,9970`, ore 10, headless): chiamate 125 → 114, triangoli 684 mila → 690 mila.

**Forme del cavallo** (22/12/2026, l'utente: «ancora troppo semplici… la testa come un cilindro che si allarga»):
- **Testa vera** (`TESTA_N`): fronte piatta e larga, ganasce tonde e grandi sotto, canna che si stringe, muso che si
  riallarga sulle narici, labbra e mento, profilo appena convesso, gola stretta all'attacco col collo.
- **Collo arcuato**: sta fra la linea della cresta, curva, e quella della gola, quasi dritta; la base è larga e entra nel garrese e nel petto.
- **Tronco**: groppa tonda fino alla natica, ventre che risale verso i fianchi.
- **Gambe**: avambraccio e gamba più muscolosi, nodello marcato; il colore delle gambe sfuma in ~24 cm attorno al ginocchio.
- **Numeri**: il cavallo del cavaliere ha 6.282 triangoli e 3 chiamate.

**Cavalli dei carri, delle pattuglie e dei viandanti** (`carri3d.js`): stesso corpo (`geometriaCavalloSemplice`, dettaglio 0,45, senza testiera), sempre istanze e una chiamata.
- I pesi delle ossa diventano `aSnodo`: la parte decimale dice quanto il vertice segue la gamba o il collo, `aSnodo.y` quanto si piega al ginocchio. Raccordi senza fessure.
- Triangoli per animale ~750 → 1.656 (+ orecchie da mulo e collare).
- Nelle cavalcate (pattuglie) ognuno ha il suo mantello.

## Terreno

Piano generale (superficie sfumata + dettaglio nello shader, poi oggetti sparsi): `docs/ESPLORAZIONE_3D.md`,
M4 «Dopo la valutazione», e la sezione *Vegetazione e oggetti sparsi*.

### Neve (`materialeSuolo` in `js/3d/terrain.js`) — fatto, da provare dall'utente

Problema segnalato dall'utente: sulla neve, soprattutto vicino al cavaliere, non si capivano salite e discese.
- Causa misurata: con `#f1f3f6` la neve al sole usciva a `255,249,227` (rosso saturo); tra 0° e 20° di
  inclinazione la differenza era di 2 livelli su 255. La luce calda del sole la rendeva anche color crema.
- Rimedio, dentro il materiale a colore per pixel del terreno (`materialeSuolo`, che decide roccia e neve pixel
  per pixel):
  1. bianco freddo che non satura (`COLORE_NEVE` `#dde3ea`, anche per i biomi neve e ghiaccio);
  2. sui versanti la neve vira all'azzurro-grigio delle ombre (`COLORE_NEVE_VERSANTE`), secondo la pendenza
     della normale del pixel (`NEVE_VERSANTE`: da 2° a 24°);
  3. dettaglio della normale dove c'è neve: cumuli larghi (~8 m), onde del vento allungate (4×2 m) e grana fine
     (~1 m), pieno fino a 50 m dalla camera, spento a 150 m (`DETTAGLIO_NEVE`). Solo luce.
- Estensione naturale: lo stesso meccanismo (normale inclinata nello shader) per prato, terra e roccia.

### Strade (`creaNastroStrada` e `materialeStrada` in `js/3d/acqua.js`, sessione M6) — fatto, da provare dall'utente

Segnalazione dell'utente: «sembra un nastro di stoffa appoggiato sul rilievo», «era meglio di colore più chiaro».
- Bug: triangoli rivolti verso il basso e materiale a due facce → strada illuminata da sotto, quasi nera. Ora ogni
  quad ha il verso giusto (FrontSide).
- Colore più chiaro (`#a89272`); bordi a +0,08 m e centro a +0,25 m sul terreno disegnato (il bordo tocca terra).
- Seconda segnalazione: «le strade sembrano arrotondate come tubi lungo il pendio» (sezione bombata +0,08/+0,25 m e
  normali calcolate da lei). Ora la strada è piatta in larghezza (+0,12 m), con la normale media della sezione (segue
  solo la pendenza lungo la strada) e polygonOffset più deciso, che con la profondità invertita vale; scarto massimo dal
  terreno disegnato ±0,15 m.
- Shader: bordo frastagliato (fino al 22% della semilarghezza, rumore del mondo con periodo 8192 m, quindi uguale tra
  blocchi) che sfuma nell'erba calpestata; chiazze di tono; sassolini tondi entro 30 m. Costo trascurabile (pochi pixel).

## Foschia e visibilità (`aggiornaNebbia` in `js/3d/cielo.js`)

> Da sostituire con la foschia standard del meteo (`docs/ESPLORAZIONE_3D.md`, «Cielo e meteo», decisione 8).

Segnalazione dell'utente (tramite M6): da 1500 m si vedeva quasi tutta la mappa (foschia fissa 10–170 km). Ora la fine
della foschia è tirata per giorno dal seme e dal giorno del calendario: densa 40–50 km (15 %), di norma 55–75 km (60 %),
limpida 110–150 km (25 %); tra un giorno e il successivo cambia con continuità. Con 65 km: a 35 km si perde ~55 % del
contrasto, a 50 km ~85 %. Il valore del momento è nel pannello `F3` (riga «tempo»). Quando ci sarà il meteo, il tiro del
giorno verrà da lì (pioggia e vento → limpida). Curvatura ed esagerazione dei rilievi lontani: `orizzonte.js` (M6).

## Riquadri e testi (HTML sopra la scena) — approvato con l'utente, novembre 2026

Tono da manoscritto e da opera incorniciata, senza esagerare. Codice in `js/3d/interfaccia.js`, regole in `style.css`
(sezione «Stile dei riquadri»), font in `assets/fonts/` (SIL OFL, vedi il `README.md` lì).
- **Caratteri**: Cinzel (titoli, date, numeri dei tasti), EB Garamond (testo e pulsanti), UnifrakturMaguntia (solo
  iniziali miniate e sigilli: mai frasi intere), Fondamento (scrittura a mano di voci e lettere).
- **Carta del cronista**: pergamena invecchiata con bordo strappato in una cornice di legno intagliato, disegnata in
  SVG alla misura vera (`cornice`): venatura orizzontale sopra e sotto e verticale ai lati, arco in alto con bottone
  rosso, filetti e intarsi d'oro curvi, quattro fregi diversi agli angoli (voluta, giglio, nodo, rosa) con scala e
  dettagli variati. Deterministica dal titolo: la stessa porta ha sempre la stessa cornice. Il contorno esterno resta
  solido (un contorno storto sopra la scena sembrerebbe un errore). Iniziale miniata oro su rosso; testi in bruno scuro
  (la nota e le scelte non disponibili restano leggibili sulla pergamena).
- **Fogli delle notizie** (`foglio`): la forma dice quanto fidarsi. *Voce*: ritaglio di carta povera, strappato,
  scrittura frettolosa, nessun sigillo. *Lettera*: pergamena piegata in tre, scrittura a mano, destinatario e firma,
  sigillo di ceralacca con l'iniziale e i nastri, del colore di chi scrive. *Bando*: foglio affisso con i chiodi,
  intestazione incisa, iniziale miniata, sigillo. `usura` 0–1 (distanza e tempo del viaggio) scurisce, macchia e
  sgualcisce. Arrivo: avviso in alto al centro che sparisce da solo (non ferma il gioco); i fogli restano nello
  **scrittoio** (`J`).
- **Pannello di stato, messaggi, minimappa**: sobri, legno scuro con un filetto d'oro, così i numeri restano leggibili.
- **Menu d’avvio**: titolo inciso in oro e sottotitolo. È la schermata di presentazione del gioco, quindi il
  corpo è generoso: riquadro 860px, titolo 76px, titoli delle voci 21px, descrizioni 20px, «Comincia» 24px.
  EB Garamond ha l’altezza della x bassa: sotto i 16px le righe lunghe diventano illeggibili su fondo scuro.
  Il contenitore allinea in alto e il riquadro si centra con `margin: auto`: con `align-items: center` più
  `overflow-y: auto` la parte alta esce a coordinate negative e lo scorrimento non la raggiunge.
- **Tecnica**: gli id dentro gli SVG hanno un prefisso per istanza (due SVG nella stessa pagina non si rubano i
  ritagli); lo sfondo si rifà quando il riquadro cambia misura (`ResizeObserver`). Niente immagini. La Carta di
  sviluppo (M) e il pannello F3 restano come sono.

## Musica di sottofondo (`js/3d/musica.js`, `assets/audio/`) — deciso con l'utente, 28/11/2026

Ambientale, lieve, in loop, senza effetti sonori. Otto brani con licenza libera (CC0 e CC-BY 4.0, crediti in
`assets/audio/README.md` e nel menu d'avvio), MP3 a 112 kbps (~17 MB in tutto, scaricati uno alla volta quando servono).
Tre gruppi: **giorno** (4 brani), **notte** (2, quando la luce del giorno scende sotto 0,3), **borgo** (2, dentro le mura).
Un brano alla volta con dissolvenza di 3 s, i brani nati per il loop ripetuti 2–3 volte, 18 s di silenzio tra un brano
e il successivo; il gruppo cambia solo se la condizione dura 6 s. Parte al primo clic o tasto (i browser bloccano
l'audio prima), si ferma con la scheda nascosta; **U** accende e spegne (ricordato nel browser). Volume 0,32. Nessun
lavoro per fotogramma: si aggiorna una volta al secondo. Da decidere dopo l'ascolto dell'utente: quali brani tenere, volume,
un brano per il combattimento.

## Prestazioni

Budget, misure, cause note e piano della milestone «Prestazioni»: `docs/PRESTAZIONI.md` (scheda di riferimento:
integrata Intel). Già fatto qui: ottave del rumore del suolo saltate oltre la distanza di spegnimento e rumore da
texture per le scale fino a 32 m (PR #114), diagnostica `F4` nel pannello `F3`, riflessi d'ambiente del cavaliere
tolti (PR #117).

## Apporti esterni (rinviati)

Si decide solo dopo aver raggiunto il massimo con il codice. Regole già concordate: una sola fonte per
categoria (texture, vegetazione, personaggi); licenze CC0 preferite (CC-BY → file dei crediti); ogni elemento
si prova in scena accanto a quelli procedurali e si scarta se stona; materiali ricolorati sulla palette, nessuna
luce o effetto propri dei pacchetti. Richiede di cambiare la regola 6 di `CLAUDE.md`.

## Piede delle case (`js/3d/edifici3d.js`, `piede()`) — 29/11/2026, da provare dall'utente

Richiesta dell'utente su una capanna isolata. Vale per tutto il kit (capanne, case di campagna, villaggi, borghi, rocca).
- **Terra piena fino al muro** (prima la texture era capovolta: piena fuori, rada contro il muro, un anello col prato dentro):
  parte 6 cm dentro lo zoccolo, ombra di contatto nel colore dei vertici, bordo frastagliato dall'alpha dei vertici per il
  rumore della texture (alphaTest). Larghezza che cambia lungo il giro (onde periodiche), angoli arrotondati, qualche
  allargamento a caso (media ~1,6 m dal muro in campagna, villaggi e capanne, da 0,9 a 2,3; ~0,95 nel borgo e nella rocca, dove i vicoli sono stretti; chiesto dall'utente), **sagrato davanti alla porta** (campagna 1,1–1,9 m in più, borgo 0,35–0,7, rocca 0,25–0,5).
  Texture in metri: la fascia larga non stira la trama. 2 cm sopra il terreno, come i selciati (#248).
- **Sassi** (0,16–0,5 m) a caso sul giro, a volte a gruppetti, contro il muro o fino a 1,5 m; mai davanti alla porta né
  dentro altri oggetti; si attraversano (come i sassi piccoli della vegetazione). **Massi** (0,45–0,9 m, 80 facce deformate)
  solo in campagna, 0–2 per casa, contro fianchi e retro, mai a meno di 1,5 m da un ostacolo alto (niente su mulini:
  la ruota il kit non la conosce); hanno collisione, si girano attorno, i più alti si scavalcano.
- Generatore proprio per casa: il resto del kit tira gli stessi numeri di prima, le case non cambiano aspetto.
- **Tetto**: la falda si alza di 7 cm (20 sulla paglia, la cui gronda scende di più) per non farsi bucare dagli spigoli
  dei timpani; la cornice della porta è alta quanto la porta e resta sotto la falda (sulla capanna l'architrave
  spuntava sopra la paglia: il «riquadro chiaro»).
- Costo (headless, seme 570549): partenza 220 → 220 chiamate, 666.941 → 678.469 triangoli (borgo 28,7k → 35,9k visibili);
  villaggio 171 13 → 14 chiamate (+1 per i massi), 6,9k → 9,9k triangoli.
- **Chiesa** (segnalazione dell'utente, stesso giorno): il campanile stava sugli assi del luogo, storto rispetto ai muri;
  ora segue la chiesa. La croce stava a metà della facciata lunga all'altezza del colmo, cioè sospesa davanti alla
  gronda: ora è in cima al timpano dalla parte opposta al campanile.

## Borgo più pieno, piazza e mercato, case più vive — 29/11/2026, da provare dall'utente

Richiesta dell'utente: «molte più case e una vera piazza su cui si affacciano vari edifici», mercato e loggia «più
affollati di persone e di elementi distintivi», poi «fai tutto… molti più elementi».
- **Case del borgo** (`borgo3d.js`): il numero era limitato dal posto, non dal tetto per classe (il borgo di partenza ne
  aveva 26 su 30). La fascia fra la via lungo le mura e la cinta restava vuota: i lotti profondi 8,5 m urtavano le
  mura. Ora, se un lotto lungo la strada non entra, se ne prova uno più piccolo e meno profondo; poi gli **isolati si
  riempiono** (tentativi in ordine sparso ogni 2,6 m: casa arretrata a filo della via più vicina, o di fianco; qualche
  orto). Tetti per classe 36 / 80 / 150 / 260. Borgo di partenza: **26 → 68 case**.
- **Piazza**: lastricata (disco dal bordo irregolare nello stesso nastro del selciato, nessuna chiamata in più), loggia,
  chiesa e **taverna** sul bordo, poi una corona di botteghe e case rivolte al centro; raggio 9 / 15 / 19 / 24 m (anche il
  borgo minore ha la sua, piccola). Banchi su tre giri: 4 / 12 / 16 / 22.
- **Banchi** (`edifici3d.js`): tendone di un colore o a strisce, balza, merce secondo il tipo (frutta in ceste, rotoli
  di stoffa, vasi, sacchi di granaglie, pane e formaggi), stoffe appese, casse e sacchi a terra, sgabello. Colori sul
  nuovo materiale **stoffa** (bianco tinto per vertice: l'intonaco sbiadiva i colori), una chiamata in più dove c'è il
  mercato.
- **Loggia**: banco del notaio con registro e sgabelli, panca sul fondo, botti e sacchi a un capo, stendardi colorati
  appesi all'architrave.
- **Gente** (`abitanti3d.js`): a ogni banco chi vende e 0–2 compratori; sotto la loggia il notaio e 2–4 persone; in
  piazza qualcuno che gira fra i banchi (3 / 6 / 9 / 12); popolani per le strade 8 / 16 / 26 / 36. Tutte nella stessa
  `InstancedMesh` delle persone.
- **Case** (tutto il kit, `DETTAGLI_CASA`): panca contro il muro accanto alla porta, vasi con le erbe o secchio,
  legnaia con la tettoia contro un fianco (campagna), teste dei travetti sotto la gronda (non sotto la paglia), **fumo**
  dai comignoli di tre case su quattro (punti, una chiamata per kit; niente fumo nei luoghi abbandonati), fieno e un
  ceppo davanti alle capanne. Generatore proprio per casa: tetti e piani restano quelli di prima.
- Costo (headless, seme 570549, dal punto di partenza; prima = `main` del 29/11): borgo 33 → 37 chiamate, 28,7k → 89k
  triangoli visibili (kit intero 37k → 98k); case di campagna 13 → 16 chiamate; villaggio 171: 13 → 17 chiamate,
  6,9k → 11,2k triangoli. I triangoli del borgo triplicano: va guardato F4 («edifici» entro 1,5 ms).

## Piede delle mura (`creaPiedeMura` in `js/3d/edifici3d.js`, `materialeMuro` con `piede`) — 01/12/2026, da provare dall'utente

Richiesta dell'utente: fra muro pulito e prato lo stacco era netto. Vale per rocche, borghi e cinta dei monasteri.
- **Base sporca nello shader** (niente geometria): `unisci(parti, quota)` dà a ogni vertice la quota sopra il terreno
  visibile (nella rocca, oltre metà spessore dal filo esterno, il piano del cortile); nel primo ~1,5 m la pietra si
  scurisce di terra e umido e prende chiazze di muschio. Bordo a chiazze da ~0,5 a ~2,3 m (rumore sulla posizione),
  niente fascia dritta. Sulle facce in piano (rampe, lastrici) solo a ridosso del terreno e quasi senza muschio. I lati
  della rocca sono a pezzi di ≤ 4 m (senza facce interne) perché la quota del terreno segua il pendio lungo il muro.
- **Fascia di terra** larga 1–3 m a bordo irregolare (texture e alphaTest della terra delle case): parte da sotto il
  muro, oltre la scarpa e attorno alle torri, ai fianchi delle torri-porta, al pianerottolo e ai fianchi della rampa
  della rocca, ai fianchi della rampa dritta del borgo. Vicino al muro terra smossa, al bordo erba più scura. Mai davanti
  alle porte, sulle rampe, dentro borgo e rocca (vie e case); la rocca dentro il borgo solo vicino alla rampa. Ai capi
  interrotti si assottiglia.
- **Piante e sassi** sulla fascia, a gruppi e più fitti contro il muro: erba alta, ortiche, felci, sassi caduti del colore
  della pietra del luogo. Una geometria sola (una chiamata) per rocca, borgo o monastero, più una per la fascia.
- **Ambiente** (`ambienteDelLuogo` in `js/mondo/siti.js`; `?ambiente=` lo forza per le prove): `prato` (muschio verde,
  ortiche), `bosco` (muschio più fitto, felci), `monte` (sopra 1.100 m, montagna, roccia: muschio grigio-bruno, erba rada,
  più sassi), `freddo` (neve, ghiaccio, pianura settentrionale, sotto zero), `secco` (sabbia, pianura meridionale, caldo
  e asciutto: quasi niente muschio, erba secca rada). Valori in `PIEDE_MURA`.
- **Rampa della rocca**: in fondo era aperta e dove il terreno scende oltre l'arrivo si vedeva il vuoto sotto la rampa;
  ora una testata la chiude fino sotto il terreno.

## Muretti a secco (`M.muretto` in `js/3d/vegetazione3d.js`) — 02/12/2026, da provare dall'utente

Segnalazione dell'utente: il muretto si sfaldava in file di sassi tutti uguali, a punta, staccati e sospesi.
- Tre corsi di pietre squadrate e **smussate** (cubo con gli spigoli tagliati, 44 triangoli; bozza per vertice), di
  forme diverse (lunghe, medie, tozze; copertina di lastre piatte di traverso), che si toccano lungo il corso e fra un
  corso e l'altro, sfalsate e non a livello. Un'anima scura di pietrame riempie le fessure: niente buchi.
- Il corso di base scende 0,4 m sotto il piede: sul pendio il tratto non resta sospeso.
- Una variante su quattro è **diroccata**: niente copertina a tratti, le pietre cadute a terra da un lato, a mucchio.
- Livelli: smussate entro 30 m, le stesse pietre come scatole fino a 70 m, un blocco fino a 220 m.
- Triangoli per km di muretto (588 tratti): vicino 129k → ~590k, ma solo entro 30 m (prima entro 50); da 30 a 70 m ~176k
  (prima 129k); lontano 7k come prima. Chiamate: 3 → 9 dove ci sono muretti (quattro varianti per due livelli).

## Ombre leggibili di pieno giorno (`cielo.js` `CICLO.riempimento`, `rocca3d.js`, `main.js`) — 07/12/2026, da provare dall'utente

Segnalato dall'utente nel cortile di una rocca verso le 13: facce in ombra di mura ed edifici quasi nere, anche alzando
la luminosità. Stile non fotorealistico: la parte in ombra deve restare leggibile.
- Solo col sole oltre 14° (pieno da 30°): alba, tramonto e notte restano com'erano; il sole non cambia.
- Luce emisferica +0,2 (0,45 → 0,65); colore «da terra» (rimbalzo) da `#8a7550` a `#c0a276`, più chiaro e caldo: tocca
  le pareti, quasi niente il terreno, che guarda in alto.
- Pietre (`materialeMuro`): lo scurimento delle facce girate dal sole scende fino a 0,8 invece di 0,38 (uniform
  condivisa `uOmbraMinimo`, impostata da `main.js` con `impostaOmbraPietre`); luce riflessa delle pietre × 1,3.
- Misura headless (cortile di partenza, `centro=60160,73840`, ore 13, colonna di prova a 16 facce, luminanza mostrata
  0–1, main → ramo):
  - pietra: facce in ombra 0,141 → 0,231, facce al sole 0,327 → 0,355, rapporto 0,43 → 0,65;
  - legno (Lambert senza ritocchi): ombra 0,084 → 0,122, sole 0,259 → 0,273, rapporto 0,33 → 0,45.
- Costo: nessuno (stesse chiamate e programmi; una uniform in più nello shader della pietra).

## Suolo vivo dei villaggi (`villaggio3d.js`, `materialeSuoloVivo`) — 12/12/2026, da provare dall'utente

Segnalato dall'utente: la terra battuta dei villaggi sembrava un tappeto (macchie regolari e ripetute, colore uniforme).
Prima: texture di 4 m disegnata una volta e ripetuta. Ora, solo nei villaggi (frazioni, villaggi, ovili; rovine, eremi
e monasteri come prima), il colore è calcolato nello shader in coordinate del blocco, senza texture:
- macchie a cinque scale (16 m, 7 m, 3 m, 70 cm, 17 cm, ruotate fra loro: nessuno schema ripetuto), terre poco sature
  (polvere chiara, terra grigia, ocra);
- per vertice `aVivo` = (usura, fango, erba) dalla pianta: terra più scura e battuta entro 3 m da vie, piazza e dal
  passaggio porta → via più vicina di ogni casa; fango e pozzanghere entro ~5 m dal pozzo;
- dove non si passa (da 2,5 m a 9 m dai passaggi) l'erba si riprende il suolo a chiazze: la terra battuta si apre e si
  vede il terreno sotto (che ha l'erba o la neve del luogo);
- vie: due solchi di ruote a 0,75 m dal centro, gobba più asciutta in mezzo, pozzanghere nei solchi, bordo sfrangiato.
- Misura headless (Merelow, `centro=52878,72122`, main → ramo): chiamate 132 → 132, triangoli uguali, programmi
  54 → 55, nessun errore. I ms della GPU non si misurano qui (browser senza scheda video): da guardare con F3.

## Luce e tone mapping (`main.js` `TONI`, `cielo.js` `CICLO` e `coloreSchermo`) — 12/12/2026, da provare dall'utente

Richiesta dell'utente: luci e contrasti più forti, niente post-processing (bloom escluso).
- **Tone mapping ACES**, esposizione 1. Provati anche AgX (schiarisce le ombre e appiattisce: l'opposto di quanto
  chiesto) e Neutral (scurisce le ombre senza dare contrasto ai toni medi). `&tono=agx|neutro|no` e `&esposizione=x`
  per il confronto (prove; `&tono` resta anche tornando al menu).
- **Sole** 3,4 → 4,0, più caldo (`#ffe8c4`); pieno già a 10° (prima 20°): alba e tramonto con luce bassa forte e
  arancio (`#ff9a52`). **Emisfera** 0,45 → 0,42, più fredda (`#cadcf0`): la luce di forma la scava già la curva.
- **Crepuscolo** più acceso: cielo `#e09a6c`, zenit `#3f4c82`, fascia calda `#ff8a40`.
- **Notte**: luna ed emisfera come prima; la curva la scurisce da sola (mediana dimezzata, sotto). Le sorgenti di luce
  (fiamme di torce e lanterne, aloni, chiarori, fuochi, luci lontane dei borghi) non passano dalla curva
  (`toneMapped: false`): restano come prima e spiccano sul buio.
- **Cielo e nebbia** passano dalla curva come il terreno (altrimenti all'orizzonte resta una riga): i colori della
  cupola e della nebbia sono corretti con l'inversa della curva (`coloreSchermo`), così sullo schermo restano quelli
  decisi. Lo sfondo (`scene.background`) no: non passa dal tone mapping.
- `&ora=H` (con `?visita` o `?prova`): luce ferma a quell'ora, per guardare mezzogiorno, tramonto e notte.

Misura headless (borgo di partenza in piazza, `&punto=borgo`, 4 direzioni attorno al cavaliere; luminosità dei pixel
0–255, percentili; main → ramo):

| ora | p5 | p25 | mediana | p75 | p95 |
|---|---|---|---|---|---|
| 12 | 24 → 7 | 62 → 49 | 89 → 91 | 139 → 158 | 186 → 193 |
| 18,6 (tramonto) | 13 → 3 | 29 → 13 | 49 → 33 | 81 → 103 | 141 → 136 |
| 23 | 5 → 0 | 12 → 5 | 25 → 12 | 47 → 31 | 79 → 69 |

Toni medi di giorno invariati, al sole più chiari, ombre più profonde; nessun pixel bruciato (≥ 250: 0 %). Da
guardare: le facce in ombra di mezzogiorno (segnalate quasi nere il 07/12) e i muri di notte (segnalati il 12/12).

**Mezzogiorno meno abbagliante (13/12/2026).** Riscontri dell'utente: col sole terra e campi «lucidi», troppo luminosi;
le superfici in ombra quasi nere. Era sovraesposizione del sole, non riflesso. Il sole alto scende a ×0,6 tra 25° e 50°
(`CICLO.alto`; mattino e sera restano forti), il riempimento di pieno giorno sale da 0,2 a 0,8 e le pietre girate dal
sole si scuriscono meno (`riempimento.ombra` da 0,8 a 0,95); grano, seminato e fieno meno chiari e meno saturi
(`terrain.js`). L'esposizione resta 1: cambierebbe anche alba, tramonto e notte. Misura alle 12, metà bassa dello
schermo verso il suolo (main → ramo): borgo p25 43 → 50, mediana 85 → 83, p75 137 → 123; partenza p5 8 → 20, mediana
145 → 125, p75 171 → 155. Saturazione media dei pixel 58 → 55 alla partenza, 56 → 53 nel borgo. Prospettiva aerea e
occlusione dei dirupi sono di altre sessioni.

**Ombre più chiare all'alba, al tramonto e nel sottobosco (20/12/2026).** Richiesta dell'utente: le parti in ombra, soprattutto
all'alba e al tramonto e un poco anche di giorno (lato in ombra degli alberi, sottobosco), un po' più chiare; di giorno
edifici e paesaggio al sole vanno bene. Nessuna luce in più: col sole basso il cielo dà più luce (`CICLO.riempimento.basso`
0,5, da −3° a pieno a 4°, poi lascia il posto al riempimento pieno), il rimbalzo dal terreno di pieno giorno è più chiaro
(`riempimento.terra` '#e8c898', prima '#c0a276': lato in ombra di chiome, tronchi e pareti, quasi niente sul terreno) e
le ombre finte della vegetazione sul suolo sono più tenui (`OMBRE.forza` 0,5 → 0,3, vegetazione3d.js). Misura (luminanza
media 0–255; ombra = pixel dove il sole aggiunge meno del 10 %, sole = più del 40 %; main → ramo):

| punto, ora | ombra | sole |
|---|---|---|
| borgo 6 | 27 → 37 | 35 → 34 |
| borgo 9 / 13 | 59 → 63 / 59 → 63 | 82 → 82 / 82 → 84 |
| borgo 18,5 | 40 → 47 | 42 → 52 |
| bosco 6 | 7,3 → 10,2 | 6,1 → 14,8 |
| bosco 9 / 13 | 18,8 → 20,8 / 21,1 → 22,9 | 24,3 → 30,6 / 24,4 → 27,3 |
| bosco 18,5 | 4,7 → 7,7 | 9,7 → 15,6 |

Borgo alle 13 (metà bassa dello schermo): p25 46 → 50, p75 119 → 122. Nel bosco cresce anche la classe «sole» perché il
suolo sotto le chiome (ombre finte) riceve il sole attraverso di esse.

## Terra nuda sui pendii (`terrain.js`, `PENDII_NUDI`) — 12/12/2026, da provare dall'utente

Richiesta del cardine (seguito di #625, «meno erba, a macchie»): sul prato, dai 16° la terra si apre a chiazze, piena dai
30° (oltre comincia la roccia, 30–40°). Bordo graduale con rumori di 32 e 8 m; terra bruna più scura o più chiara e sassi
chiari a chiazze di 2 m; meno micro-rilievo d'erba dove è nuda; nel bosco quasi niente (la lettiera resta). Pendenza dalla
normale del pixel. Nel blocco e negli anelli finisce nel colore cotto (`cuociSuolo`): nessun costo per fotogramma, solo un
po' di cottura (F3: «suolo cotto in … ms»). Headless (570549, 60100,73600, main → ramo): chiamate 131 → 131, programmi
60 → 60, nessun errore.

**18/12/2026** (pendii verdi sotto i 2000 m, richiesta dell'utente): chiazze dai 20°, piena dai 40° (prima 16–30°);
l'erba vicina (`VEGETAZIONE.macchie.pendio`) segue la stessa soglia. Vedi ESPLORAZIONE_3D.md, «Pendii verdi».

## Da fare più avanti: spigoli smussati e irregolarità (deciso con l'utente il 13/12/2026, rinviato)

Richiesta dell'utente: togliere lo spigolo vivo «da scatola» ai pezzi del kit (`edifici3d.js` e luoghi curati).
- **Smusso** di legni, assi, travi e pietre squadrate (banchi del mercato, pale del mulino, travature): una fascia
  sottile che sotto la luce fa una linea chiara.
- **Irregolarità a caso**: assi un po' storte, travi non perfettamente dritte, bordi di pietra frastagliati, ogni
  pezzo un poco diverso dall'altro.
- **Stoffe che cadono**: tende dei banchi e teloni leggermente cadenti al centro, bordi mossi.
- Vincoli: stesse chiamate (pezzi già fusi per materiale); triangoli dei pezzi smussati ×3–4, stima +10–20 % in un
  borgo [ipotesi]; solo da vicino (~40 m, LOD), lontano i pezzi semplici di oggi. Misura prima/dopo
  (`?seme=570549&prova&punto=borgo`). Partire da legni (banchi, travi, pale) e tende.

## Ombre del rilievo (`terrain.js`, `OMBRE_RILIEVO`) — 13/12/2026, da provare dall'utente

Riscontro dell'utente: «nei dirupi non esistono ombre», a mezzogiorno pareti e prati chiari uguali. Senza ombre portate,
nel colore del blocco (per vertice, al caricamento, poi nel colore cotto: nessun costo per fotogramma):
- occlusione finta: quanto il punto sta sotto o sopra la media dei dintorni a 16 e 40 m. Fondi di valle, gole e piedi
  delle pareti fino al 32 % più scuri (da 1 a 10 m sotto la media), creste fino al 10 % più chiare;
- pareti più scure con la pendenza fine, fino al 35 % fra 25° e 55°;
- sfuma verso il bordo del blocco (gli anelli lontani non lo hanno: niente riquadro). Prende il posto dello scurimento dei
  fondovalle che c'era solo in `&suolo=prova`.
- Misura (Node, blocco del dirupo 570549, 60960,74140; fattore sul colore): piano 0,99, pendii 0,98, pareti 0,81 (fino
  a 0,45), fondi 0,74, creste 0,97. Headless main → ramo: chiamate 93 → 93, programmi 58 → 58, nessun errore.
- Si somma all'esposizione di mezzogiorno (PRESTAZIONI) e alla prospettiva aerea (ACQUE).

## Esempi di vegetazione più curata (`&esempi=vegetazione`) — 22/12/2026, giudicati: estesi al mondo (vedi sotto)

Richiesta dell'utente (via cardine): alberi, sassi e arbusti «troppo semplici come volumi»; modelli esterni esclusi.
Solo esempi, il gioco normale non cambia: con `&esempi=vegetazione` davanti al cavaliere compaiono, affiancati, la
latifoglia, l'arbusto e il masso di oggi e tre rifatti (`creaEsempiVegetazione` in `vegetazione3d.js`):
- **latifoglia**: tronco curvo con piede e costole nella stessa maglia, rami curvi, chioma di 10 ammassi mossi da un
  rumore 3D comune (si fondono in un volume solo), normali ammorbidite verso il centro della chioma, interno e parte
  bassa più scuri (occlusione dipinta), grana di foglie;
- **arbusto**: 7 ammassi sullo stesso principio, su rametti che escono dal suolo;
- **masso**: sfera suddivisa (980 triangoli) mossa dal rumore, sei fratture piane con spigolo smussato, licheni sulle
  facce in alto, umido alla base, grana di pietra con crepe.
Grane disegnate in canvas (foglie, corteccia, pietra) e proiettate in modo triplanare nel materiale (3 letture per pixel).
Misure (oggetto vicino): latifoglia 3 524 → 4 208 triangoli, 1 → 2 chiamate; arbusto 688 → 1 308, 1 → 2; masso
320 → 980, 1 → 1. Stima se esteso (bosco di latifoglie, seme 570549: 11 latifoglie entro 18 m, 39 entro 35 m, 19
cespugli entro 35 m): +8–25 mila triangoli e +3 chiamate per livello rifatto; il costo vero è nei pixel (la grana
triplanare legge 3 volte la texture sulle chiome vicine, che coprono molto schermo): [Ipotesi] +0,3–0,8 ms nel bosco
su scheda integrata, da misurare con il percorso di prova prima di estendere.

## Esempi curati: pozzo, bancarella, fienile (`&esempi=case`, `creaEsempiCase` in `edifici3d.js`) — 22/12/2026, solo esempi

Richiesta dell'utente via cardine: gli oggetti decorativi «troppo semplici come volumi». Solo esempi di confronto, non
estesi al mondo: con `&esempi=case` una fila 16 m davanti al cavaliere, per ogni tipo il modello di oggi a sinistra e il
curato a destra (si attraversano: niente collisioni).
- Pezzi smussati e irregolari (`pezzo`): scatola con lo spigolo tagliato a 45° (44 triangoli), vertici spostati a caso,
  assi che si incurvano; conci di pietra = pezzi più smussati e più storti.
- Grana dipinta in canvas (legno con venature e nodi, pietra a grana, paglia a steli, tela a trama), coordinate dalla
  posizione del pezzo: la venatura segue l'asse. Ogni pezzo un tono un poco diverso (colore per vertice).
- Pozzo: vera di conci a corsi sfalsati, copertina, acqua scura, pali con saette, rullo, fune, secchio, tettuccio.
  Bancarella: piano di assi con le fessure, tenda a strisce che cala nel mezzo con la balza a smerli, ceste di frutta,
  sacchi legati, cassa di assi con i cavoli. Fienile: pali squadrati su plinti con le saette, puntoni, tetto di assi
  sovrapposte, fieno col cimale mosso, ciuffi a terra, pagliaio a cono.
- Misure [Certo, Node]: pozzo 2 → 3 chiamate, 84 → 4 212 triangoli; bancarella 2 → 3, 491 → 3 584; fienile 2 → 3,
  300 → 5 992. Se esteso a un borgo (seme 570549, 31 rocche con borgo: 1 pozzo e in media 6,9 banchi, al più 22):
  +25 mila triangoli in media (+18 % degli edifici del luogo), +72 mila nel più pieno; +3 chiamate per luogo (i
  materiali nuovi) o 0 se la grana entra nei materiali del kit. Costo stimato [Ipotesi] +0,1–0,3 ms in piazza, fino a
  ~0,5 nel borgo più pieno, contro il budget edifici di 2,5 ms; da misurare con `&prova&punto=borgo` e da limitare
  con il dettaglio solo da vicino (LOD a ~40 m, come deciso il 13/12/2026).

**Secondo giro (22/12/2026)**, giudizio dell'utente sulla #755: «il masso e l'arbusto anche fin troppo realistici,
basterebbe un po' di meno»; per albero e arbusto il difetto è la «forma piena senza frastagliature, troppi
arrotondamenti e pochi buchi di vegetazione». Accanto a «oggi» e «#755» ora c'è «nuova»:
- chioma e arbusto a **ciuffi separati** (2–3 lobi spigolosi con punte dal rumore) in cima a rametti, con vuoti da cui
  si vedono cielo e rami; normali poco ammorbidite; colore diverso per ciuffo, più scuro dentro e sotto; grana leggera;
- masso con la forma della #755 ma 500 triangoli, sfaccettato come le rocce del gioco, colore per faccia, grana leggera.
I vuoti sono di geometria, non di trasparenza (niente alpha-test, che spegne il rifiuto anticipato dei pixel e nel bosco
moltiplicherebbe il lavoro per pixel).
Misure: latifoglia 3 524 (oggi) / 4 208 (#755) / **6 468**, chiamate 1 / 2 / 2; arbusto 688 / 1 308 / **1 832**,
1 / 2 / 2; masso 320 / 980 / **500**, 1 / 1 / 1.

**Terzo giro (22/12/2026)**, giudizio dell'utente sulla #758: albero «così sarebbe perfetto ma calano drasticamente le
prestazioni»; arbusto un po' più leggero e con fusti da punti diversi, forme e rami vari; masso con qualche triangolo in
più. Accanto a «oggi» e «#758» ora c'è «nuova» (`ESEMPI3` in `vegetazione3d.js`):
- latifoglia 6 468 → **3 988** triangoli (oggi 3 524): stessi rami e rametti; tolti i 6 ciuffi interni più scuri; 2 lobi
  per ciuffo invece di 2–3; 3 ciuffi in cima invece di 4; tronco a 10 lati × 12 anelli invece di 12 × 16; rami a 5 lati;
- arbusti in tre forme (A largo e basso, B alto e stretto, C sbilenco a ventaglio): 2–4 fusti curvi da punti diversi del
  suolo, inclinati in modo diverso, con rami laterali di lunghezza varia e ciuffi di 1–2 lobi; 1 228 / 872 / 1 160
  triangoli (#758: 1 832, oggi 688);
- masso 500 → **720** triangoli, stesso stile sfaccettato.
`&esempi=boschetto-oggi` e `&esempi=boschetto-nuovo`: 60 latifoglie e 80 arbusti dello stesso modello, istanziati come
nel gioco e tutti al livello vicino, per confrontare con F3 i ms nello stesso punto: 266 480 → 337 520 triangoli (+27 %),
2 → 4 chiamate.

## Pozzi, bancarelle e fienili curati nel gioco (`CURATI` in `edifici3d.js`) — 22/12/2026, da provare dall'utente

Dopo gli esempi (#756, «Belli così pozzo, fienile, bancarella»): i tre modelli curati sostituiscono quelli a scatole
dove compaiono, cioè pozzi (rocche, villaggi, monasteri, soste), banchi del mercato (borghi), fienili (edificio fienile
di villaggi e soste, tettoia del fienile dei casali, quindi anche i poderi). La passata degli edifici principali
resta congelata: cambiano solo questi tre.
- **A istanze, un materiale:** ogni tipo è una geometria sola (InstancedMesh nel kit), con le quattro grane in un
  mosaico 2 × 2. Entro `CURATI.vicino` (30 m ± 3, scelta dell'utente del 22/12/2026; prima 40) dal cavaliere c'è il modello curato, oltre uno leggero (~100
  triangoli) con lo stesso materiale. Al più 2 chiamate per tipo e per luogo.
- **Varianti:** la merce del banco (frutta, stoffe, vasi, sacchi, pane: la stessa scelta di prima, che usa anche il
  mercante), il colore e le strisce della tenda e il fieno sì/no sono attributi dell'istanza; le serie di pezzi non
  scelte si chiudono in un punto (vertex shader, anche nell'ombra). Le tettoie dei casali sono il fienile scalato.
- **Il resto del luogo non cambia:** il kit fa gli stessi tiri a caso di prima e toglie le geometrie a scatole (`scarta`).
  Collisioni, porte, posti delle persone come prima; la cassa del banco curato sta sempre dallo stesso lato (la sua
  collisione con lei). Vale anche per i mondi salvati (solo Scena).
- Misure [Certo, Node, seme 570549]: un oggetto curato 3 860 (pozzo), 3 658 (banco), 4 700 (fienile) triangoli, 1
  chiamata. 31 rocche con borgo, media a luogo: da lontano 67 → 68 chiamate, 143,6 → 142,2 mila triangoli; col
  cavaliere in piazza 143,6 → 166,6 mila (+16 %). Il più pieno (Wintbury, 22 banchi): 73 → 75 chiamate, 386 → 458
  mila in piazza (+19 %), 382 da lontano. 295 villaggi: 21 → 23 chiamate, 32,9 mila da lontano (uguale), 42,4 al centro
  (+29 %; il più pesante 29 → 60 mila). I ms vanno misurati con `&prova&punto=borgo` (budget edifici nei borghi 2,5).
- `&esempi=case` resta: il modello a scatole (kit con `curati: false`) accanto al curato.

**Quarto giro (22/12/2026)**, giudizio dell'utente sulla #762: «Albero, basterebbe fare la forma originaria con la
definizione del Nuovo»; arbusti «spesso partono quasi da terra senza tanta altezza di rametti»; «Sasso va bene il nuovo»
(720 triangoli, scelto).
- latifoglia: la forma della #758 (tutti i 28 ciuffi, anche gli interni, e 4 in cima) con 1–2 lobi per ciuffo invece
  di 2–3 e tronco e rami più semplici: **3 748** triangoli (oggi 3 524, #758 6 468, #762 3 988 senza i ciuffi interni);
- arbusti A/B/C: fusti più corti (0,45–0,75 / 0,7–1,05 / 0,3–0,6 m), un ciuffo quasi a terra al piede di ogni fusto,
  rami laterali che partono bassi, ciuffi bassi a un lobo: 1 228 / 872 / 1 160 triangoli;
- boschetto nuovo: 323 120 triangoli (oggi 266 480, +21 %), 4 chiamate (oggi 2).

**Quinto giro (22/12/2026)**, sul boschetto della #762: «troppo uniforme» e gli arbusti «devono anche avere altezze
differenti e quasi non vedersi i rametti, fatto così sembrano solo dei mini alberi».
- boschetto: tre varianti per specie (alberi con tronco di 4,2 / 5,2 / 3,4 m e semi diversi; gli arbusti A/B/C), scala
  0,75–1,3 per esemplare e altezza a parte (alberi ×0,8–1,25, arbusti ×0,55–1,6); il boschetto «oggi» usa le varianti
  vicine del gioco con gli stessi numeri;
- arbusti: ciuffi lungo tutto il fusto, dal suolo in su, che coprono il legno; rami laterali corti e bassi;
  1 628 / 1 352 / 1 480 triangoli;
- boschetto: oggi 260 464 triangoli e 5 chiamate, nuovo 351 828 (+35 %) e 12 chiamate (due pezzi per variante).

## Forme curate nel mondo: latifoglie, cespugli e massi (22/12/2026) — fatto, misurato, da provare

Decisione dell'utente sugli esempi #764: «latifoglia nuova, arbusti nuovi, sasso nuovo»; il boschetto «bello anche senza
troppa perdita di prestazioni». Estese a tutto il mondo in `vegetazione3d.js` (sezione «Forme curate», `FORME`); gli
esempi `&esempi=vegetazione|boschetto-*` sono tolti. Conifere, pini e le altre specie non cambiano (le forme di prima si
costruiscono e si buttano perché i numeri a caso condivisi avanzino come prima).
- Ogni forma nasce da uno **scheletro** (rami, rametti, ciuffi con tinta e seme propri) e si costruisce a più livelli dagli
  stessi punti: la stessa pianta a ogni distanza. Tre varianti come prima (al posto di quercia, faggio, castagno, con le
  loro sagome lontane rifatte dai modelli nuovi).
- Livelli (triangoli, prima → ora): latifoglia ≤18 m 3 398–3 676 → 3 908–4 068; ≤35 m 1 880–2 132 → 1 468 (ciuffi a
  icosaedro semplice); ≤200 m 64 → 64 (una massa a ottaedro per ramo, colore medio dei suoi ciuffi); oltre, sagome.
  Cespuglio (2 → 3 varianti) ≤35 m 550–688 → 1 192–1 708; ≤60 m 124–132 → 220–330; ≤160 m 80 → 16–32. Masso ≤30 m
  320–500 → 720; ≤90 m 180; oltre 20 (prima ≤60 m vicino, oltre 20).
- Grana (foglie, corteccia, pietra) solo al livello vicino, scelta per vertice dall'attributo `trama`, in una texture sola a
  tre canali; un programma in più.
- Cespugli: altezza per esemplare ×0,55–1,6 (prima ×0,85–1,15).
- Caricamento: `creaModelli` 683 → ~950 ms (una volta per partita, nella schermata di caricamento).

## Altri alberi nel mondo — 22/12/2026

Decisione dell'utente dopo gli esempi della #768 («fai passare tutti così come è stato cambiato, farò poi eventuali
rettifiche giocando»): le forme nuove valgono in tutto il mondo; gli esempi `&esempi=alberi` e `conifere-*` sono tolti.
Stesso metodo della latifoglia: ogni pianta nasce da uno scheletro fatto una volta, i livelli ne prendono più o meno
parti (la forma non cambia avvicinandosi); grana solo al livello vicino. Triangoli per pianta:
- **abete** (due forme, palchi di rami d'aghi separati): entro 25 m 656/792 con le punte d'aghi staccate in fondo ai rami
  bassi; 25–60 m 370/458 senza punte (prima 552/648 fino a 60 m); oltre, i due palchi di prima (18) e la sagoma;
- **pino domestico** (due forme, ombrello di ciuffi schiacciati): entro 60 m 1 016/1 314 (prima 1 084/1 388); fino a
  300 m una massa schiacciata per branca e una al centro, 56/72 (prima 104);
- **riva**: **pioppo** (colonna di ciuffi allungati) e **betulla** (fusto bianco a bande scure, rami che ricadono,
  chioma leggera), metà e metà: 1 894/1 598 entro 60 m (prima un pioppo solo da 4 822), 40/40 fino a 300 m (prima 88).
  La betulla è una seconda forma dello stesso tipo: il generatore non cambia; oltre i 300 m la sagoma resta quella del
  pioppo;
- **quercia, faggio, castagno**: ciascuna col suo carattere dallo stesso scheletro (quercia larga e bassa, faggio ovale
  e alto, castagno a due masse), stessi triangoli della #767.
Misure (headless, seme 570549, media di 8 direzioni, prima → dopo): bosco 59500,44500 (quasi tutto abeti) 108,1 → 110,1
chiamate (il livello in più dell'abete), 925 470 → 901 154 triangoli; bosco di latifoglie 39182,77583 94,3 → 94,3,
1 145 026 → 1 084 588; bosco misto con riva 36000,40000 84 → 86, 978 006 → 959 974. Modelli: 529 → ~640 ms al caricamento.

**Prima prova dell'utente (22/12/2026)**: «troppo poco fitti i rami con vegetazione nelle conifere»; la quercia «da
lontano è troppo semplicistica e innaturale… deve essere più piena anch'essa da vicino». Quindi:
- abete: 11 e 13 palchi (prima 8 e 10), 9 rami per palco in basso (prima 7), lobi più larghi e spessi, e da vicino un
  lobo interno fra due rami che chiude il vuoto verso il fusto; entro 25 m 1 728/2 016 triangoli, 25–60 m (senza punte
  né lobi interni, lobi ×1,3) 634/746;
- latifoglia: ciuffi ×1,1 e 12 ciuffi di riempimento (uno per ramo verso le punte, uno fra due rami vicini, numeri a
  parte: lo scheletro resta quello); 5 348–5 428 triangoli entro 18 m, 1 948 entro 35 m; nuovo livello 35–70 m con un
  ottaedro girato a caso per ciuffo e i rami principali (274); oltre, fino a 200 m, le masse per ramo girate a caso
  (non più rombi con la punta in alto), 64.
Misure (headless, prima → dopo): bosco 59500,44500 110,1 → 110,1 chiamate, 901 259 → 983 901 triangoli (+9 %);
latifoglie 39182,77583 94,3 → 97,3 chiamate (il livello nuovo), 1 084 693 → 1 141 343 (+5 %, come prima della #770).
