# ATTENZIONE: contiene anticipazioni — l'utente non lo legge

> Documento di progetto degli **incarichi** e degli **eventi** che il giocatore scopre giocando. L'utente gioca «al
> buio» (deciso il 28/11/2026): qui sta tutto ciò che non deve sapere prima. Nei messaggi all'utente, nelle PR e nei
> commit solo stato e numeri, mai nomi, trame, luoghi, condizioni o ricompense. I punti di prova per l'utente restano
> generici. Se segnala un difetto: la correzione, senza spiegare la meccanica.

## 1. Sistema

Motore `js/incarichi.js` (script classico, senza grafica: globale `Incarichi`), catalogo `js/data/incarichi.js`,
aggancio nel 3D in `js/3d/main.js` (blocco «Incarichi»), casate in `js/mondo/fazioni.js`, verifica
`tools/verifica_incarichi.js`. Schema completo in testa a `js/incarichi.js`.

**Principi decisi con l'utente (29/11/2026)**: offerte contemporanee di rischio diverso, con rischio e profilo della
ricompensa visibili prima di accettare; incarichi non lineari (passi in ordine libero, fatti che un incarico lascia e un
altro usa); offerte in altri luoghi, più ricche e più rischiose lontano dal borgo di partenza; rinuncia con un costo;
committenti rivali; ricompense di tipo diverso (oro, Onore, Esperienza, oggetti, stima di una casata, rancore della sua
rivale). Casate generate dal seme (anticipo di G3, perimetro «b + c»: casate, carattere, sede e vassalli, rivalità,
territorio, reputazione; niente colori sulla Carta, stendardi, giuramento). Nella Veglia incarichi più semplici: solo nel
borgo di partenza, senza committenti di casata.

- **Tappe.** Un incarico è un insieme di tappe; più tappe possono essere aperte insieme (`inizio` lista, `vai` lista) e
  una tappa può `attendere` altre (si gioca quando sono fatte): così i passi si fanno nell'ordine che si vuole.
  `vai: 'chiusa'` fa una tappa senza aprirne altre; una tappa già fatta si può riaprire (cercare altrove). Scelte:
  `vai`, `caso` (rami con probabilità), `combat` (ogni esito porta a una tappa). Effetti degli eventi dentro le scelte;
  `minuti` per il tempo.
- **Posti.** `porta` (ruolo della porta, nel luogo dell'offerta o in quello di partenza); `sito` (il più vicino al luogo
  dell'offerta fra i tipi, legato all'accettazione; `entro` preferenza, `max` limite oltre il quale l'incarico lì non
  si offre); `fuori` (oltre `oltre` m dal luogo dell'offerta, fuori dai luoghi abitati; dopo «Non ora» si ripropone
  dopo 500 m); `qui` (subito dopo la scelta che la apre; se la carta si chiude con Esc si ripropone).
  `carro` (`min`/`max` m dalla meta del carro: il primo carro vicino, non già trattenuto, si lega all'incarico);
  `scorta` (nessuna carta: `Incarichi.scortaTick` guarda il carro legato e segue `esiti` — arrivato, sparito,
  abbandonato oltre `lontano` m, agguato una volta con probabilità `agguato`, ricomincia se il carro non c'è più). Il 3D
  trattiene il carro (`carri.trattieni`) mentre si gioca una carta dell'incarico.
  `carro.entro` (m, predefinito 80) allarga la ricerca del carro; `scorta` con `insegui: true` è un inseguimento:
  esito `raggiunto` entro `vicino` m (30), nessun agguato.
- **Viaggio sulla Carta (G2).** A ogni Passo, prima del tiro degli eventi di viaggio, G2 chiama
  `Incarichi.eventoDiViaggio({ x, z, neiLuoghi, raggio })` (= `tappaQui` senza carri; `raggio` sostituisce i 70 m di
  arrivo ai siti); se ritorna una tappa, la mostra con `Incarichi.mostra(ist, tid, alChiudere)` (registrata da main.js)
  e riprende il viaggio in `alChiudere`. Partire sulla Carta con una scorta la fa perdere.
- **Offerte.** Alle porte di tutti i borghi, villaggi e monasteri caricati nella Scena (`offerta.dove.luogo`:
  partenza, borgo, villaggio, ovunque; `oltre`/`entro` dal borgo di partenza). Ogni offerta c'è con probabilità `prob`
  per finestra di `durata` giorni e per luogo (stabile nella finestra: riaprendo la porta non cambia); al più 3 per
  luogo. Una volta per partita o, con `perLuogo`, una volta per luogo. `esclude` impedisce incarichi incompatibili.
  La prima volta che un'offerta c'è nel luogo dove si trova il cavaliere esce una voce negli avvisi.
- **Carta dell'offerta.** Testo con {casata} e {rivale}; nota con rischio (●●○○○), paga (nessuna, magra, onesta, ricca:
  rispetto al rischio), onore, «stima della …», «rancore della …», tempo. Se il cavaliere lavora già per la rivale di
  chi offre, la carta lo dice; accettando, il primo committente perde 1 di stima.
- **Diario, Propositi.** Ogni incarico aperto con le sue tappe giocabili (cosa, mai come), direzione e cammino verso il
  sito o il luogo della tappa, «di giorno»/«di notte», tempo che resta; una riga «Rinuncia» col costo (secondo clic
  conferma); gli ultimi tre chiusi; la stima delle casate (ti stima, ti stima molto, diffida, ti è nemica).
- **Fine.** Riuscito, fallito, scaduto, rinunciato. Ricompense e conseguenze: oro, Onore, Esperienza, oggetto, `rep`
  (committente, rivale), `fatto`. Rinuncia predefinita: stima del committente −1, e Onore −1 dal rischio 3.
- **Scala della stima** (`docs/FACTIONS.md` §4b, verificata da `scalaStima`): compiuto +1, dal rischio 4 +2; fallito o
  abbandonato −1; una scelta che tradisce il committente fino a −3.
- **Fatti del mondo** (`Incarichi.fatti`, salvati): una scelta con `fatto` lo lascia; una scelta con `serveFatto` compare
  solo se è noto. La verifica controlla che ogni fatto richiesto sia lasciato da qualcuno.
- **Casate** (`js/mondo/fazioni.js`): una per rocca «maggiore» o «casata» (10–13 per mondo), le «minori» vassalle della
  sede più vicina; carattere; rivali o amiche fra sedi entro 38 km (metà rivali, almeno una rivale ciascuna); territorio
  per distanza pesata dalla classe (terre di nessuno 16–35 %). La casata di partenza ha il nome della Veglia. Reputazione
  in `Knight.reputazione` (`Knight.cambiaRep`), la voce «vorn» dei salvataggi di prima diventa quella della casata di
  partenza; l'investitura dà +1 a quella.
- **Esperienza.** Le ricompense portano già i punti; finché `Knight.aggiungiEsperienza` non esiste vanno in
  `Incarichi.espInAttesa` (salvato), con la chiave `incarico.<id>` per il calo per ripetizione.
- **Limiti per incarico intero** (`Incarichi.LIMITI`): Veglia oro +8 (era +5; dall'08/12/2026 gli incarichi della Veglia pagano 4–8), Onore ±1, Esperienza 10, stima ±1; dopo
  l'investitura oro 8 × rischio, Onore ±2, Esperienza 6 × rischio, stima ±3. Solo Storia.

- **Mete raggiungibili (1/12/2026, richiesta dell'utente).** Un incarico non blocca mai la partita. All'offerta i siti
  si scelgono solo fra quelli raggiungibili dal luogo dell'offerta sulla rete di viaggio della Carta (strade, fuori
  strada, traghetti e barcaioli anche a pagamento: `componenteViaggio` in `js/mondo/viaggio.js`, `raggiungibile` in
  main.js, filtro `va` di `Incarichi.sitoVicino`); un incarico con la porta del borgo di partenza non si offre se il
  borgo non si raggiunge. Durante l'incarico (ogni 15 s, `controllaMeteImpraticabili`): se una meta aperta
  (`Incarichi.mete`) non si raggiunge più dalla posizione del cavaliere, l'incarico si annulla senza costi
  (`Incarichi.annulla`, esito `annullato`, motivo `impraticabile`; diario «strada impraticabile», cronaca). Al
  caricamento (`Incarichi.controllaMondo` con `postoEsiste`): un luogo d'origine o un sito legato che non esiste più
  (id fuori dall'elenco, tipo diverso, spostato di oltre 60 m) annulla l'incarico senza costi (motivo `cambiato`). Un
  incarico annullato si può offrire di nuovo.

- **Grotte, recupero della notte, spunti (12/12/2026, richiesta del cardine).** La grotta si apre come un edificio:
  l'imboccatura (rovine3d.js, edificio `grotta` rivolto a valle; E, o R di sera vicino) apre la carta con Esplorare
  (2 ore, −8 Forza: vuota 36 %, monete 1–3 22 %, resti di un viandante 2–5 oro 12 %, un oggetto modesto 10 %, la tana di
  un animale 12 % → scontro, caduta −4…−8 Salute 8 %), Ripararsi per la notte (come il riparo: Riparo.TIPI.grotta) e
  Andarsene. Una grotta frugata non rende per 10 giorni (registro dei ristori, `Events.ristori`). Valori in `Grotta` (events_poi.js), DA
  TARARE. Ogni scelta per dormire dice il recupero calcolato con gli stessi conti del sonno (main.js `stimaSonno`,
  `testoSonno`; negli eventi `ctx.stimaSonno`): «Dormire qui fino a Prima (+34 Forza, +5 Salute)», «a stomaco vuoto»
  se il digiuno toglie il riposo. **Spunti**: `Incarichi.spunto(sito, chiave, giorno)` lega una promessa di una voce a un
  sito (uno per sito e chiave; `SPUNTI_CHIAVI` dice quali tipi di sito la risolvono), `spuntoDi(id, chiave, risolvi)` la
  trova e la toglie; si salvano con gli incarichi. Oggi: `grotta.voce`, lasciato da una voce di strada vera su una grotta
  (parlaPerStrada); frugando quella grotta il ritrovamento è quello promesso (4–8 oro), una volta sola. Le voci false
  (15 %) non lasciano spunti: lì non c'è niente. Le altre promesse delle voci (sessione G5/G6) sono state riscritte come
  dicerie senza promessa, tranne quelle che il posto mantiene già (mulino, capanna dei pastori, case abbandonate).
- **Luoghi curati da CASE (13/12/2026).** Mulino: alla porta il pane per il viaggio (prezzo del mercato) e `errante.farina`.
  Osteria di crocevia (#627, porte taverna e stalla, `serviziSito`): `errante.mulo`. Cappella di strada (#630): porta
  'cappella'. Ai siti lungo le strade (mulino, osteria, cappella, eremo) si offrono solo gli incarichi che li nominano
  (`offerta.dove.sito`). Eremo (#631): la cella dell'eremita (`veglia.eremo`, VEGLIA_EDIFICI.eremo) cura +20 Salute in
  1 ora e mezza, gratis, una volta al giorno (`ristoro: 'giorno'`); si può sedere a parlare (Volontà +3). La cappella
  dell'eremo è senza chierico (`veglia.eremo.cappella`: pregare, un'offerta per il lume). Ora la voce «un eremita che
  cura» è vera. Torre del valico (#634, porte 'sentinella' e 'corpoGuardia' → `veglia.valico`): notizie della strada e, da
  Vespri, una branda per 1 oro (Forza +6, Salute +3 oltre al riposo).
- **Vagare, PR 4 (14/12/2026, cardine).** (1) Imprevisti di Scena nuovi (10), alcuni accanto ai piccoli luoghi:
  `where.vicino` = tipi di sito entro 150 m (main.js `sitoMinoreVicino`; casale, fienile, cappella, fonte, capanna,
  osteria). (2) Stato del giorno dei piccoli luoghi: kind `sosta`, `where.siti` (16 eventi). Alla porta del sito, un
  giorno su tre (SOSTA.prob 0,35, dal seme, dall'id e dal giorno), una volta al giorno per sito (registro dei ristori
  `sosta|id`). (3) Tetto dell'oro trovato vagando (`Events.TETTO_VAGARE`: 2 nella Veglia, 6 dopo): scena e sosta si
  pescano solo se `Events.oroMassimo(ev)` sta nel bottino di oggi (`Events.bottino`, si salva). Lo stato del giorno dà al
  più 2 oro. simula_economia, profilo `vagabondo` (misto + il tetto pieno ogni giorno, senza il tempo perso): investitura
  al giorno mediano 6 (p10–p90 5–7), come «misto» (6, 5–8).
- **Vagare, PR 2: posti naturali singolari (17/12/2026, approvati dall'utente).** `js/data/naturali.js` (Naturali): 10
  varianti (albero, masso, polla — nei testi «la sorgente», decisione dell'utente del 17/12 —, cascata, sperone, radura, alveare, stagno, tana, pietraIncisa), 2 scelte ciascuna,
  esiti con bonus e malus (malus nel ~21 % degli esiti), oro al più 2 per esito e solo dentro il tetto del giorno
  (Naturali.esito con oroMax). Siti `{ tipo: 'naturale', variante }` dal generatore (MONDO: uno ogni ~3 km², 120–1500 m
  dalle strade, ≥400 m fra loro, almeno uno entro 2 km da ogni villaggio, '+naturali-1'); forme in js/3d/naturali3d.js
  (VEGETAZIONE). Il masso ha due forme (cardine, 17/12): `sito.forma` 'forato' (25 %: il foro, «passare attraverso») o
  'erratico' (75 %: senza foro; testo e scelte propri, chiave 'erratico' con Naturali.chiave(sito), «salire in cima»
  rivela 800 m); senza forma (mondi vecchi) è il forato. Nelle indicazioni: «il masso forato» / «il grande masso».
  main.js: «E: esamina» entro 6 m (naturaleQui), carta apriNaturale, una volta ogni 7 giorni per posto
  (registro dei ristori `naturale|id`); nessun segno sulla minimappa (tolto il 18/12, decisione dell'utente: si trovano guardando). Sperone: Carta rivelata per 2,5 km;
  albero (in cima): 1,2 km; pietra incisa: indica la grotta, rovina o luogo strano più vicino entro 8 km e lo segna come
  sentito dire; radura e alveare contano come pasto; tana: un lupo. Console: `kd.naturale('variante')`.
- **Vagare, PR 5: i posti naturali come mete e come promesse (17/12/2026).** Tappe con `dove: { sito: ['naturale'],
  variante: [...] }` (Incarichi._sito filtra con Naturali.chiave: il masso erratico è 'erratico'). `errante.sorgente`
  «L'acqua della sorgente» (guaritore, ovunque, rischio 1): fiasca alla sorgente entro 9 km, un pastore col gregge nella
  conca (aspettare 90 min; chiedere: 70 % si sposta, 30 % lite → 1 oro o 150 min e Forza −4), ritorno al guaritore;
  3 oro, Esp. 4, scade in 2 giorni. `errante.tana` «La tana del lupo» (taverna di villaggio, un pastore, rischio 2): alla
  tana entro 9 km, aspettare sottovento (60 % esce) o il fumo (75 %), sennò la seconda bocca e le orme (60 %); lo scontro
  col lupo; ritorno in taverna (lasciare la paga: Onore +1, `pastore.amico`); 4 oro, Esp. 6. Voci di strada sui posti
  naturali per variante (js/3d/carri3d.js, `BATTUTE.vociNaturali`, peso 1,5 come i mulini) e promesse
  (`BATTUTE.promesseNaturali`: albero, masso forato, masso erratico, pietra incisa) che lasciano lo spunto
  `naturale.voce`; al posto, «…come diceva la voce» trova 3–5 oro una volta sola (Naturali.PROMESSE, fuori dal tetto
  del vagare come la grotta). Le voci si possono arricchire (sessione G5/G6).
- **Zone per tutte le voci (21/12/2026, l'utente: «i cerchi non devono avere il centro sul posto»).** Una voce su
  qualunque posto (grotte, rovine, eremi, covi, la pietra incisa…) non scopre più la nebbia né mostra il segno: lascia una
  zona tratteggiata (Conoscenza.zoneVoci, salvata). Precisa: Naturali.zona (600 m, centro al 45–85 % del raggio, sempre
  uguale per il posto); vaga: la stessa a 900 m; sbagliata: attorno al punto detto, dove non c'è niente (sparisce passandoci
  nel mezzo). La zona di un posto sparisce quando il posto si vede (cella nota). Meta «‹tipo›, a quanto si dice» al centro,
  solo sulla Carta. Salvataggi di prima: le macchie già scoperte restano.
- **Indizi dei passanti (21/12/2026, richiesta dell'utente: «chiedendo ai passanti o alla gente del mercato devo capire
  come fare», senza indicazioni precise nel diario né sulla minimappa).** main.js `rigaIndizio` (INDIZI): con un incarico
  in corso, la prima volta che si parla con un popolano, un contadino, qualcuno del mercato o un viandante, una persona su
  due mette sulla strada. Se c'è una tappa a una porta del luogo in cui si è, rimanda a chi sta a quella porta (frase per
  ruolo, generica, con l'ora se è quella sbagliata). Se c'è una tappa con un sito entro 9 km, dice che tipo di posto è, il
  verso e il cammino a spanne (mai il punto). Mai chi è stato, né come finisce. Console: `kd.indizio(persona)`.
- **Posti naturali trovati e sentiti (20/12/2026, cardine con la precisazione dell'utente).** In Storia Carta, minimappa,
  puntatore e mete del viaggio segnano un posto naturale solo dopo averlo trovato: passandoci entro 40 m o esaminandolo
  (registro `Conoscenza.naturali.visti`, js/news.js, salvato con la partita). La nebbia (intravisto, sperone, albero) non
  li rivela più. Ogni voce su un posto naturale, anche nella Veglia, segna solo una **zona** (Naturali.zona: raggio 450 m, dal 21/12 600 m con centro al 45–85 %,
  centro spostato del 30–70 % del raggio, sempre uguale per lo stesso posto; mai sbagliata): cerchio tratteggiato verde
  sulla Carta, sopra la nebbia, e una meta «<nome>, a quanto si dice» al centro (punto libero, solo sulla Carta); resta
  finché il posto non si trova. Garanzia: ogni posto lo sa la gente del luogo abitato più vicino (Naturali.perLuogo, a
  qualunque distanza); in quel luogo il primo «parla» con un popolano, una popolana o un contadino che passa racconta il
  posto più vicino non ancora trovato né sentito, al più 3 per luogo e giorno (Naturali.S.perGiorno). Le voci di strada
  e del mercato restano e non ripetono i posti già con zona. Salvataggi di prima: trovati i posti dei ristori
  (`naturale|id`), una zona per quelli nelle celle percorse. Misura in `tools/verifica_incarichi.js --semi` (riga
  «posti naturali»).
- **Persone importanti (17/12/2026, decisione dell'utente).** Chi sta alla porta di una tappa di un incarico in corso o
  ha un lavoro da offrire (oste, guaritore, chierico, stalliere, mercante, maestro d'armi, mugnaio: main.js `importanza`,
  Incarichi.tappeAllaPorta e offerteAllaPorta) si fa notare entro 15 m, solo nella Scena: un comportamento per persona
  dal seme (abitanti3d.js, ABITANTI.importante: guarda, cenno, viene incontro a 2,4 m, segue a ~3 m, si mette 3 m
  davanti), al guinzaglio di 7 m dal suo posto, dove torna. Voltato verso il cavaliere, una volta per incontro, il gesto (persone3d.js, VEICOLI #684): saluto col braccio per «cenno» e «incontro», cenno del capo per gli altri. Nessuna differenza fra indispensabili e interessanti. Riga
  negli avvisi («Qualcuno ti osserva» e varianti) al più una volta al minuto. Console: `kd.provaImportanti(true)`.
  Rivisto il 21/12/2026 (richiesta dell'utente: chi segue sembrava minaccioso, e si trovavano troppo facilmente fra la
  folla): quote sguardo 35 % (si volta a guardarlo e fa un cenno del capo, **solo entro 5 m**), cenno col braccio 25 %,
  guarda 15 %, incontro 15 %, segue 5 %, davanti 5 % (gli altri entro 15 m). Dopo almeno una battuta scambiata (E),
  per il resto dell'ora canonica (il Passo) nessun comportamento e nessuna riga: torna alle sue faccende
  (abitanti.parlato). Prova: `&importanti` fa importanti anche le persone a una porta e il passante.
  Passanti (cardine, 17/12): in un borgo o villaggio uno dei popolani che camminano (popolano, popolana, contadino; scelto
  dal luogo e dal giorno) sa di un lavoro offerto in un luogo vicino (entro 8 km, i 6 più vicini) non ancora sentito: si
  fa notare come gli altri e, parlandoci, racconta la voce dell'incarico («Vengo da X. …», poi annunciata: non si ripete
  arrivando là). Uno per luogo e giorno; di notte i passanti non ci sono. Viandanti (18/12): fuori dai luoghi, per zona di
  4 km e giorno, il primo viandante «giusto» (dall'id e dal giorno, uno su tre) entro 15 m sa di un lavoro vicino come i
  passanti: si ferma e viene incontro sulla strada (carri.importante, VEICOLI #688), saluta col braccio (carri.gesto) e
  lo racconta parlandoci; poi torna normale. `carri.viandantiVicini(x, z, raggio)` (sola lettura) per trovarli. Non ancora: messaggeri e persona di una tappa.
- **Persona della tappa (18/12/2026, decisione dell'utente).** `tappa.persona: { ruolo, nome, veste? }` (solo con
  dove.sito): nella Scena la tappa non si apre più arrivando (tappaQui con `pos.persone` la salta); entro
  `Incarichi.PERSONA_VICINO` (220 m) dalla meta compare la persona (main.js `aggiornaFigureTappe`: un gruppo di abitanti a
  parte, 6 m dal centro del sito verso il cavaliere), importante come le altre (si volta, saluta, viene incontro; mai
  «segue») e la tappa si apre parlandole (E). Sulla Carta (viaggio) si apre arrivando, come prima. Tappe con persona:
  errante.sorgente/sorgente (un pastore), errante.farina/consegna (una donna infarinata), errante.tributo/villaggio (il
  capovilla), campagna.3/villaggio (un vecchio), lupi.1/villaggio (un vecchio), moneta.1/villaggio (una contadina),
  febbre.1/villaggio (un bambino), febbre.4/cordone (il sergente), lupobianco.1/capanna (la vecchia), profezia.1/grotta
  (una donna cieca). Console: `kd.provaIncarico(id)`.
- **Messaggero (18/12/2026, decisione dell'utente).** Le lettere per il cavaliere (annotaNotizia tipo 'lettera': oggi gli
  annunci dei capitoli d'arco) nella Scena, fuori dai luoghi, le porta un messo a cavallo (main.js `mandaMessaggero`,
  `carri.messaggero` di VEICOLI #693): arriva dalla strada, si ferma accanto, saluta; con E (fino a 5 m) la carta con la
  lettera, poi negli avvisi come sempre e il messo congedato. Più lettere insieme: le porta lo stesso messo. Altrimenti
  (Carta, luoghi, nessuna strada entro 400 m) la lettera arriva subito come prima; se il messo non è letto in 8 minuti
  reali o la Scena cambia, la lettera si consegna d'ufficio. Console: `kd.provaMessaggero()`, `kd.messo`.
- **Ristori gratuiti limitati (12/12/2026, decisione dell'utente).** Registro unico `Events.ristori` (si salva): una
  scelta gratuita che ridà Forza o Salute (fonte, sorso d'acqua alle case…) si usa una volta per ora canonica in tutto il
  luogo; l'ospitalità con pasto o letto in casa (`ristoro: 'giorno'`) una volta al giorno per casa; la grotta frugata
  aspetta 10 giorni. Usata: la scelta resta, disattivata, con «(già fatto in quest'ora)» / «(già fatto oggi)». Le scelte
  si riconoscono da sole (`Events.tipoRistoro`: effetti scritti con Forza o Salute in più, senza oro speso né `ore`);
  `ristoro: 'ora' | 'giorno' | false` le dichiara. La verifica gioca ogni scelta delle porte e segnala quelle gratuite che
  ridanno Forza o Salute senza limite (anche con effetti-funzione).

## 2. Verifica automatica (la prova principale)

`node tools/verifica_incarichi.js` (`--dettagli`: scontri; `--mondi 570549,777`: mondi generati, ~6 s a seme). Esce con 1
se qualcosa non va.

1. **Struttura**: posti, ore, nemici, destinazioni, attese, fatti richiesti e lasciati; probabilità che sommano a 1;
   nessuna tappa «qui» con «Non ora»; Veglia solo nel borgo di partenza e senza casate; siti con `entro` o `max`
   (`max` ≤ 15 km).
2. **Tutti gli stati col motore vero**: ricerca a grafo dall'accettazione, ogni tappa giocabile in qualunque ordine,
   ogni scelta, ogni ramo, ogni esito di scontro forzato; nei due stati della Veglia (garzone, scudiero) o col cavaliere;
   senza fatti e con tutti i fatti noti. Nessuno stato senza uscita, ogni tappa si gioca, riuscita e fallimento si
   raggiungono, oro, Onore, Esperienza e stima nei limiti.
3. **Scadenza e rinuncia**: chiudono come devono; la rinuncia non dà Onore e costa entro i limiti.
4. **Simulazione** (400 partite a caso col combattimento vero) e **rischio misurato**: 1, +1 se ci sono scontri, +1 da
   10 % di sconfitte o 15 di Salute persa in media, +1 da 30 % di sconfitte, +1 se a caso si fallisce almeno metà delle
   volte. Errore se il rischio dichiarato si scosta di più di 1.
5. **Offerte**: la finestra a caso rispetta `prob` (±12 %); lavorare per la rivale viene notato e costa stima.
6. **Salvataggio**: un incarico aperto sopravvive a `toJSON`/`fromJSON`.
7. **Mondi veri** (`--mondi`): casate coerenti (nomi unici, la partenza ha la sua casata e ci sta dentro); ogni incarico si
   offre in almeno un luogo, con i siti alla distanza riportata. Ogni grotta prende lo spunto della voce, che dopo il
   salvataggio si risolve una volta sola col ritrovamento promesso. Le grotte (esiti, frequenze, oggetti e nemici veri,
   attesa fra due esplorazioni) e il recupero scritto nelle scelte per dormire (uguale a quello del letto) si provano
   sempre. L'imboccatura di ogni grotta (c'è, vicino al centro, libera dai massi): `node tools/verifica_edifici.js --grotte`.

## 3. Catalogo

### Lotto 1 (sistema + 5 di prova, 29/11/2026)

| id | fase | rischio (misurato) | offerto | posti | tempo | stati (fini riuscite / fallite) |
|---|---|---|---|---|---|---|
| `veglia.fagotto` | Veglia | 2 (3) | taverna di partenza, di giorno | fuori (600 m) → villaggio | 2 giorni | 24 (4 / 8) |
| `veglia.ovile` | Veglia, da scudiero | 2 (2) | stalla di partenza, di giorno | ovile o capanna dei pastori (dal 21/12/2026: sul 570549 l'ovile è a 16 km), di notte | 36 ore | 22 (8 / 2) |
| `errante.debito` | dopo | 2 (2) | mercato ovunque entro 30 km, 60 % | mulino (entro 9 km) o villaggio, di giorno → mercato | 3 giorni | 33 (8 / 5) |
| `errante.erbe` | dopo | 2 (2) | guaritore ovunque, 50 %, una volta per luogo | tre passi in ordine libero: fuori di giorno, fuori di notte, mulino entro 12 km → guaritore | 4 giorni | 102 (4 / 2) |
| `errante.razzia` | dopo | 4 (4) | palazzo di un borgo oltre 8 km, 50 %, casata | villaggio o ovile entro 9 km → palazzo | 2 giorni | 37 (7 / 2) |

Sui mondi 570549, 777, 12345: Veglia nel solo borgo di partenza, siti a 1,9–3,6 km; il debito si offre in 76–94 luoghi
(siti fino a 9 km), le erbe in 288–326, la razzia in 22–30 (siti fino a 9 km).

**Il fagotto della vedova** (consegna, scelta morale). L'oste affida un fagotto per la vedova del villaggio più vicino.
Appena fuori dal borgo un ladruncolo lo pretende: affrontarlo (vittoria, fuga o stallo: si prosegue; sconfitta o resa:
fallito), scappare (55 % si prosegue) o cederlo (fallito). Alla vedova: consegnare (3 oro) o sbirciare: dentro un
borsellino; richiudere e consegnare (3 oro) o tenerlo (+4 oro, Onore −1, fallito, fatto `vedova.derubata`).

**Una notte all'ovile** (protezione, guai notturni). Solo da scudiero. Vegliare il gregge all'ovile più vicino, di
notte: vegliare (65 % arriva il lupo), fuoco e ronda (40 %, Forza −8), dormire sotto il carro (50 % agnello perso).
Lupo: vittoria o stallo → alba; fuga o resa → agnello perso; sconfitta → fallito; tizzone 50/50. All'alba: paga (3 oro)
o rifiutarla (Onore +1, fatto `pastore.amico`). Agnello perso: verità (1 oro) o falso giuramento (3 oro, Onore −1).

**Il debito del mugnaio** (riscossione, scelta morale). Un mercante chiede 12 monete da un mugnaio col figlio malato;
5 al cavaliere. Pretendere (70 % paga, 30 % i figli coi forconi: predone), l'acconto (5 monete, «il resto dopo il
raccolto»: al mercante consegnarle e farsi garante, riuscito con 2 oro ed Esp. 6, o tenerle, +5, Onore −1, fallito),
lasciarlo stare e tornare senza il denaro (fatto `mugnaio.grato`, «non me lo scorderò»). Con le monete: consegnarle
(5 oro) o tenerle (+12, Onore −1, fallito); lasciargliele (fatto `mugnaio.grato`). Senza: saldare di tasca propria
(−12, Onore +1) o chiedere pietà (40 % riuscito con Onore +1; 60 % fallito ma con Onore +1 ed Esp. 2). Fallito o scaduto:
«il mercante si tiene il suo credito» (prima «non ti affiderà altro»: in realtà blocca solo questo incarico, ovunque,
come ogni incarico finito senza `perLuogo`). Segnalazione dell'utente del 20/12/2026: le scelte dicono cosa fa il
cavaliere senza dirne gli effetti; con lo stesso criterio «Lasciar perdere la caccia» (prima «per oggi») e «lasciare la
sorgente ai lupi» (prima «tornare un altro giorno»), che chiudono l'incarico.

**Tre erbe per il guaritore** (raccolta, passi in ordine libero). Radice di giorno fuori (25 % cinghiale), fiore di notte
fuori (40 % lupo, o aspettare un'ora), muschio a un mulino entro 12 km (con `mugnaio.grato`: il mugnaio aiuta, Salute
+10). Consegna: 6 oro e bende, oppure cure per chi non può pagare (Onore +1).

**La razzia** (combattimento, committente e rivale). Il castellano di un borgo lontano chiede di cacciare i razziatori
della casata rivale da un villaggio vicino. Attaccare (soldato), intimare (45 % se ne vanno, 55 % si fa avanti il loro
capo: cavaliere avversario, il pezzo duro), aiutare gli abitanti a fuggire (riuscito minore: 4 oro, Onore +1, stima +1).
Bottino: rendere tutto (fatto `razzia.villaggio.grato`) o tenere la cassetta (+8, Onore −1). Paga 16 oro, stima +2 del
committente, −2 della rivale; fallire costa stima −1. Spesso la rivale è la casata di partenza: dilemma voluto.

**Scontri misurati** (500 per stato, pianura): ladruncolo, garzone a mani nude vince 54 %; lupo, scudiero col coltello
87 %; predone, cavaliere (spada e giaco) 69 %; soldato 51 % (perde 6 %); cavaliere avversario 10 % (perde 50 %, Salute
−17). Prima di questo lotto i nemici umani avevano la sfida della scala vecchia (9–13); ritarati sulla scala delle bestie.

### Lotto 2 (Veglia, 5 incarichi, 29/11/2026)

| id | rischio (misurato) | offerto | posti | tempo | stati (fini riuscite / fallite) |
|---|---|---|---|---|---|
| `veglia.capra` | 2 (3) | mercato, di giorno | fuori (500 m) di giorno → mercato | 36 ore | 108 (16 / 12) |
| `veglia.lettera` | 1 (1) | cappella, di giorno | fuori (900 m) → ospizio o villaggio (max 8 km) → cappella | 2 giorni | 28 (10 / 0, fallisce solo per scadenza) |
| `veglia.rissa` | 2 (2) | taverna, da Vespri | taverna, di sera | 8 ore | 36 (12 / 4) |
| `veglia.borsellino` | 2 (3) | mercato, di giorno | stalla, taverna, cappella in ordine libero → mercato → cappella | 1 giorno | 76 (10 / 8) |
| `veglia.fuochi` | 3 (3) | sala d'armi, di giorno, da scudiero | fuori (1,5 km) di notte → sala d'armi di giorno | 2 giorni | 32 (5 / 2) |

**La capra scappata** (bestia smarrita). Tracce fuori porta: 55 % trovata, 30 % sulla cengia (arrampicarsi: Salute −6,
Forza −8, 70 % presa, 30 % caduta e si ricomincia; oppure attirarla col pane dello zaino), 15 % lupo (vittoria o stallo:
presa; fuga o resa: si ricomincia; sconfitta: fallito; o lasciarla). Con la capra: riportarla (2 oro e un pane e
formaggio, o niente: Onore +1) o venderla a un pastore (+3 oro, Onore −1, fallito, fatto `capra.venduta`).

**La lettera del cappellano** (messaggio). Fosso in piena appena fuori: guadare (Forza −10) o risalire (2 ore).
All'ospizio, o al villaggio se l'ospizio è oltre 6 km: attendere la risposta (1 ora); sigillo che cede: leggerla (fatto
`lettera.letta`: un debito della casata col monastero, aggancio per lotti futuri) o no. Al cappellano: 4 oro; se l'ha
letta può confessarlo (2 oro, Onore +1).

**Una sera agitata** (guai di sera). Due carrettieri ubriachi (nemico nuovo `popolo.avventori`: sfida 3,5, timidi, colpi
leggeri): mettersi in mezzo (scontro), parlare (50 % calma, 50 % scontro) o offrire da bere (−2 oro). Calma: 3 oro, o
1 oro e il pagliericcio buono per la notte. La taverna chiusa dopo Vespri mostra comunque la tappa.

**Il borsellino sparito** (ricerca fra le porte). Tre testimoni in qualunque ordine: lo stalliere (un uomo col mantello
grigio da pellegrino), l'oste (il garzone di stalla è innocente), il cappellano (un pellegrino dorme in cappella). Poi
l'accusa al mercante: il garzone (fallito, Onore −1), il pellegrino (giusto), non lo so (fallito). In cappella:
pretendere (65 % lo rende, 35 % fugge: ladro) o chiedere perché (figlia malata): riportarlo intero o lasciargliene un
po' (fatto `pellegrino.aiutato`, poi clemenza col mercante: 1 oro, Onore +1). Paga 3 oro.

**Fuochi sulla collina** (guai di notte). Da scudiero. Di notte fuori: avvicinarsi (50 % briganti, 50 % carbonai) o
guardare da lontano. Briganti: colpire per primo (predone: lo scudiero col coltello vince il 13 %, perde il 25 %) o
ritirarsi (30 % inseguito). Carbonai: mangiare con loro (Forza +10, fatto `carbonai.amici`). Al maestro: 2 oro; dopo
una vittoria 4 oro, Onore +1, Esperienza 8. Il maestro avverte di non fare l'eroe: il rischio 3 è onesto.

**Nella Veglia ci sono ora 7 incarichi**; al più 3 offerte per volta nel borgo (le stesse finché uno non si chiude), due
solo da scudiero. **Difetto trovato e corretto nel lotto**: una costante col nome di una degli eventi della Veglia
faceva fallire il caricamento del catalogo nel browser; la verifica ora carica tutti gli script di `index.html`.

### Lotto Veglia 2: il paniere (13 incarichi, 21/12/2026, cardine su richiesta dell'utente)

«Nella Veglia sono sempre gli stessi.» Ora 20 incarichi di fase 'veglia' (taverna 4, stalla 4, mercato 5, cappella 4,
sala d'armi 3). **Paniere**: a ogni Storia, dal seme del paniere (Incarichi.semePaniere: a caso alla nascita della
partita, salvato con lei; nei salvataggi di prima il seme del mondo; ctx.seme = semeDelPaniere), per porta 1
incarico o 2 (PANIERE_DUE 25 % delle porte con più di 2); poi, se servono, altri senza `scudiero` fino a
PANIERE_GARZONE (3) per il garzone. Gli altri non si offrono in quella partita (nemmeno come voci). Su 30 semi: 5–8 per
partita (media 6,4), in comune fra due partite in media il 32 % su 30 mondi e il 30 % su 30 partite dello stesso mondo
(tools/verifica_incarichi.js, «Paniere della Veglia»).
`scudiero: true` segna quelli da scudiero (ovile, fuochi, morello, pellegrino, ronda). Senza seme (verifica delle
strade, prove dalla console senza Carta) si offrono tutti.

| id | tipo | rischio (misurato) | offerto | posti | tempo | stati (fini riuscite / fallite) |
|---|---|---|---|---|---|---|
| `veglia.bilancia` | mistero | 1 (1) | mercato, di giorno | mercato | 2 giorni | 48 (16 / 4) |
| `veglia.mele` | consegna (oggetto Cesto di mele) | 1 (1) | mercato, di giorno | fuori (400 m) → casale o villaggio (4 km), di giorno | 1 giorno | 20 (6 / 4) |
| `veglia.loggia` | guai notturni | 2 (2) | mercato, di giorno | mercato di notte (ladro) | 1 giorno | 40 (4 / 4) |
| `veglia.forestiero` | mistero | 1 (1) | taverna, da Vespri | taverna di sera → cappella | 2 giorni | 44 (8 / 8) |
| `veglia.botte` | lavoro | 1 (1) | taverna, di giorno | casale o villaggio (4 km), di giorno → taverna | 2 giorni | 32 (8 / 4) |
| `veglia.ferro` | lavoro | 1 (1) | stalla, di giorno | mercato (fabbro) → stalla | 1 giorno | 28 (8 / 4) |
| `veglia.puledro` | ricerca | 2 (1) | stalla, di giorno | capanna o ovile (5 km), di giorno → stalla | 1 giorno | 24 (4 / 4) |
| `veglia.morello` | consegna, da scudiero | 2 (2) | stalla, di giorno | fuori (700 m) → villaggio (6 km) | 2 giorni | 14 (2 / 4) |
| `veglia.campana` | mistero notturno | 1 (1) | cappella, di giorno | cappella di notte | 2 giorni | 24 (8 / 4) |
| `veglia.vecchia` | carità | 1 (1) | cappella, di giorno | casale, capanna o villaggio (4 km) → cappella | 2 giorni | 20 (6 / 4) |
| `veglia.pellegrino` | protezione, da scudiero | 2 (2) | cappella, di giorno | fuori (600 m) → cappella di strada o villaggio (6 km) | 2 giorni | 12 (4 / 2) |
| `veglia.ronda` | guai notturni, da scudiero | 2 (2) | sala d'armi, di giorno | sala d'armi di notte | 1 giorno | 16 (4 / 2) |
| `veglia.fantoccio` | lavoro | 1 (1) | sala d'armi, di giorno | casale o villaggio (4 km) → sala d'armi | 2 giorni | 28 (8 / 8) |

In breve. **Bilancia**: un garzone trucca la bilancia del venditore di sale con la cera; guardarlo (70 %) o pesare dal
fabbro (−1 oro); accusare il vicino senza prove fallisce; farsi restituire il dovuto: 5 oro. **Mele**: ragazzini sulla
strada (dargliene una: fatto `ragazzi.mele`; rincorrerli: 40 % il cesto sparisce). **Loggia**: vegliare (50 % ladro:
`banditi.ladro`), nascondersi (60 % sorpresa: 75 % lo atterri), dormire (50 % fallito). **Forestiero**: uno
scalpellino muto; offrirgli da bere o frugargli la bisaccia (tenere la tavoletta: Onore −1, fallito); il cappellano
legge. **Botte**: rotolarla (Forza −12, 20 % doga crepata) o pagare il contadino. **Ferro**: il mantice del fabbro (2 ore,
Forza −10) o ferrare da soli (40 % zoppo: −1 oro dal fabbro, o fallito). **Puledro**: nel fosso dei rovi; a forza
(40 % calcio, Salute −6) o la rampa (2 ore). **Morello**: un compratore (vendere: +8, Onore −1, fallito; chiedergli chi è:
50 % agguato, `banditi.affamato`). **Campana**: il figlio del sagrestano che dorme nel campanile (dire tutto: Onore +1) o un
barbagianni. **Vecchia**: consegnare, o spaccare la legna (fatto `vecchia.casale`). **Pellegrino**: due affamati al
crocicchio (scontro, o il pane dello zaino). **Ronda**: il corno (sempre buono), o guardare giù: un innamorato (tirarlo su
in silenzio: 4 oro) o un ladro di grano (`banditi.ladro`). **Fantoccio**: paglia in cambio di lavoro, comprata o presa (40 %
scoperti); farlo in fretta: 50 % crolla.

### Lotto 3 (dopo l'investitura, 5 incarichi, 29/11/2026)

Profili di ricompensa diversi apposta: onore senza paga, paga ricca con tentazione, duello per la stima della casata, paga
magra e onore in un villaggio, stima contro tradimento.

| id | rischio (misurato) | offerto | posti | tempo | profilo |
|---|---|---|---|---|---|
| `errante.pellegrino` | 3 (2) | cappella ovunque, 50 % | fuori (2 km) → eremo o ospizio (max 14 km) | 3 giorni | nessuna paga, onore |
| `errante.reliquia` | 3 (2) | cappella di un borgo oltre 5 km, 40 % | rovina (max 14 km) di notte → cappella | 3 giorni | paga onesta; venderla: ricca, Onore −2 |
| `errante.sfida` | 5 (4) | taverna di un borgo oltre 4 km, 35 %, casata | fuori (300 m) di giorno | 30 ore | stima della casata, rancore della rivale, onore |
| `errante.lupi` | 2 (2) | cappella di un villaggio, 40 %, una volta per villaggio | fuori di giorno (tana), poi fuori di notte → cappella | 4 giorni | paga magra, onore |
| `errante.dispaccio` | 3 (3) | palazzo ovunque, 40 %, casata | fuori (2,5 km) → sentinella o ospizio (max 14 km) → palazzo | 2 giorni | stima +1; venderlo: stima della rivale +2, committente −3, Onore −2 |

**Il pellegrino cieco.** Nella forra due predoni: affrontarli, pagare 5 oro, o (con `carbonai.amici` del lotto 2) il
sentiero dei carbonai. All'eremo: lasciarlo (Onore +1) o dargli 3 oro (Onore +2). Lascia `pellegrino.benedizione`.

**La reliquia sepolta.** Di notte alle rovine, tombaroli in cripta (banda): attaccare, o aspettare 3 ore (50 % se ne vanno
a mani vuote, 50 % col sacco: inseguirli). Fuggendo si torna un'altra notte, con una vedetta. Al monaco: 12 oro; al
mercante 24 (Onore −2, fatto `reliquia.venduta`); con `lettera.letta` (lotto 2) dirgli del debito: 12 oro, Onore +1.

**Il guanto della sfida.** Un cavaliere della rivale sfida il cavaliere in taverna, per conto della casata del luogo.
All'alba fuori porta: fino alla resa (cavaliere avversario: si vince il 12 %, si perde il 39 %, Salute −39; **si può
morire**) o proporre il primo sangue (60 % accetta: soldato; 40 % insiste: resa o ritirarsi, Onore −1). Vittoria:
risparmiarlo (8 oro, Onore +2, stima +2, rancore −1) o prendergli cavallo e borsa (22 oro, Onore +1, stima +2, rancore −2);
primo sangue 6 oro, Onore +1, stima +1; pari: Onore +1, stima +1. Non presentarsi: Onore −1, stima −1.

**Il branco del bosco nero.** Due passi: le tracce di giorno (trovare la tana), poi la notte alla tana (branco, o fuoco
fino all'alba: Forza −15, 60 %). Paga: 4 oro, Onore +1, carne secca; o niente (Onore +2, pane, fatto
`villaggio.lupi.grato`).

**Il dispaccio sigillato.** Sulla strada un emissario della rivale offre una borsa: rifiutare (60 % passa, 40 % agguato:
soldato), vendere (20 oro, Onore −2, stima −3 del committente, +2 della rivale, fatto `dispaccio.venduto`), o colpirlo.
Alla torre, poi al castellano: 10 oro, stima +1, rancore −1. Fallire: stima −1.

### Lotto 4 (carri e voci di strada, 30/11/2026)

| id | fase | rischio (dichiarato / misurato) | dove | paga |
|---|---|---|---|---|
| `errante.scorta` | errante | 3 / 2 | mercato di ogni luogo, di giorno, 50 % | 14 oro, Esp. 12 (o 9 oro, Onore +1) |

**Il carro del mercante.** Il mercante chiede di scortare il primo carro che esce sulla strada. Tappa `incontro`
(`dove.carro`: un carro entro 80 m dal cavaliere, a 1,2–9 km dalla sua meta o dal prossimo incrocio). Poi `viaggio`
(`dove.scorta`): il carro va da sé; se il cavaliere si allontana oltre 600 m il carro è perso; una sola volta, dopo
aver fatto il 40 % della strada, agguato col 60 % (banditi; pagare 8 oro; lasciare: Onore −1). All'arrivo la paga, o
lasciarne una parte al carrettiere (Onore +1). Se il carro sparisce (fuori dalla Scena), fallito; se manca del tutto
(ricaricata la pagina), si torna a `incontro`.

**Voci di strada.** I viandanti a piedi (sessione Veicoli, `Incarichi.voceDiStrada({ x, z })`) parlano di un incarico
offribile in un borgo o villaggio a 1–8 km: «a <nome del luogo>, laggiù, <direzione>, <cammino>». Una sola volta per
incarico e luogo (`annunciati`: `strada:<id>@<luogo>`); nei villaggi solo gli incarichi da villaggio.

### Lotto 5 (4 incarichi dopo l'investitura, 30/11/2026)

| id | rischio (misurato) | offerta | tappe | tempo | paga |
|---|---|---|---|---|---|
| `errante.carroRubato` | 3 (3) | mercato ovunque oltre 3 km, 35 % | carro entro 500 m → inseguimento → ladri → mercato | 30 ore | onesta; tenersi un sacco: Onore −1 |
| `errante.capitano` | 3 (2) | taverna di un borgo oltre 2 km, 35 % | eremo o ospizio (max 15 km), di giorno → grotta, rovina o casa abbandonata (max 14 km) → taverna | 4 giorni | onesta, onore; tenere tutto: Onore −1 |
| `errante.confine` | 3 (3) | palazzo di un borgo oltre 3 km, 35 %, casata | fuori (2,5 km) di notte → palazzo | 3 giorni | stima +1, rancore −1 |
| `errante.chiusa` | 2 (1) | cappella di un villaggio, 35 %, una volta per villaggio | mulino (max 6 km) di notte, anche due notti | 3 giorni | magra; fatto `mulino.valle` |
| `errante.farina` | 1 (1) | porta del mulino, 50 %, una volta per mulino, di giorno | un villaggio (entro 5 km, max 10) | 1 giorno | 4 oro; sacco bagnato: 2 oro e Onore +1 (CASE, 13/12/2026: un motivo per fermarsi al mulino; lì anche il pane per il viaggio) |
| `errante.mulo` | 1 (1) | taverna di un'osteria di crocevia, 50 %, una volta per osteria, di giorno | fuori (600 m) di giorno → taverna dell'osteria | 1 giorno | 4 oro; rinunciare alla paga: Onore +1 (CASE, #627: il mercante col carro fermo) |

**Il carro rubato.** Inseguire un carro (motore: `dove.carro.entro` lega un carro fino a 500 m; `dove.insegui` con esito
`raggiunto` entro 30 m, scappato se arriva, sparisce o è oltre 2,5 km). Raggiunto: ordinare (40 % scendono, 60 % uno
combatte), combattere due ladri, lasciarli. Al mercato: 14 oro, o un sacco di sale (20 oro, Onore −1).

**La paga del capitano** (voce che porta a un'altra voce). L'eremita sa dove: 3 oro, o due ore all'orto (Forza −10), o
con `reliquia.venduta` tradire chi l'ha venduta (Onore −1). Il nascondiglio: un lupo, o la carne secca per ammansirlo. La
cassetta: tenere tutto (22 oro, Onore −1), o tornare dal soldato: a metà (13 oro, Onore +1) o lasciargli tutto (Onore +2).
Lascia il fatto `capitano.grotta`.

**La pietra di confine.** Di notte, guardie della rivale: spostarla in silenzio (Forza −15, 60 %; 40 % scoperto),
combattere (soldato), pagare 6 oro. Fallire: stima −1.

**La chiusa del mulino.** Aspettare e prenderlo (60 %, altrimenti fugge e si torna un'altra notte), o spaventarlo (si
torna). Il ragazzo: portarlo dal mugnaio (6 oro) o lasciarlo e dire chi lo manda (4 oro, Onore +1, fatto `mulino.valle`).

### Lotto 7 (3 incarichi, 2/12/2026)

Nuovi campi del motore: `serveFatti` (l'incarico si offre solo se il cavaliere sa quei fatti: seguiti) e `giurata`
(solo per chi ha giurato alla casata del luogo: il committente `casata` deve essere `Knight.signore`). La verifica impara i
fatti e fa giurare il cavaliere prima delle prove; sui mondi veri lo fa giurare alla casata del luogo. Nuovo controllo: una
tappa non può chiamarsi `chiusa`, `riuscito` o `fallito` se qualcuno ci va con `vai`.

| id | rischio (misurato) | offerta | tappe | paga |
|---|---|---|---|---|
| `errante.tributo` | 2 (2) | palazzo di un borgo, 50 %, giurato alla casata del luogo | villaggio (max 12 km) di giorno → palazzo | 6 oro, stima +1 |
| `errante.compagnia` | 1 (1) | cappella ovunque, 50 %, serve `capitano.grotta` | eremo o ospizio (max 15 km) → cappella | Onore +1 (+2 con la messa) |
| `errante.mulini` | 2 (1) | cappella di villaggio, 50 %, una volta per villaggio, serve `mulino.valle` | mulino (max 8 km) e fuori (1,5 km), in ordine libero → cappella | 4 oro, Onore +1 |

**Il tributo.** Il villaggio non può pagare: pretendere (70 % pagano, 30 % forconi: avventori), metà e la tua parola
(Onore +1, 2 oro), pagare tu 10 oro. Fallire: stima −1.

**I nomi della compagnia.** Una vedova chiede se il nome del marito era nella lista; l'eremita lo conferma (con una
messa per 2 oro, Onore +2 al ritorno).

**La lite dei mulini.** Mettere d'accordo i due mugnai: turni o minaccia (Onore −1) col mugnaio di sopra; scuse o 3 oro per
la ruota con quello di valle; poi il prete.

### Lotto 6: incontri in terra nemica (1/12/2026, con G3 passo 3)

Solo Storia, dopo la Veglia (`ctx.fazione.terraNemica`: territorio di una rivale del signore; di ventura, dal 3/12/2026,
di una rivale della casata committente di un incarico aperto, `ctx.fazione.committente`). Catalogo in `js/data/events_loc.js` (kind `nemica`, `where.riconosciuto`, `where.insegne`), aggancio in
`js/3d/main.js`: `controllaNemici` (ogni secondo nella Scena, un tiro ogni 500 m di cammino fuori dai luoghi) e
`passoDiViaggio` (un tiro per Passo sulla Carta, prima degli eventi di viaggio, con la fazione del punto del Passo:
`fazioneIn`). Probabilità `EVENTI_NEMICI.perKm` 1,2 % al km × `moltiplicatoreOstili` (1,5 senza insegne, 3 con): a
piedi con i colori ~17 % a Passo, ~9 % ogni 3 km… senza colori la metà. Il tiro del riconoscimento
(`ctx.fazione.riconoscimento`: 1 con le insegne, 12 % + 6 % per punto di stima senza) sceglie fra gli eventi
«riconosciuto» e «non riconosciuto». Gli effetti di stima vanno alla casata del territorio (nemica) e al signore o, di
ventura, al committente (`signore ?? committente`; «giurato» nella tabella vuol dire: con un signore o un committente; i
testi dicono «tuo signore» o «tuo committente»). Il nome della casata del territorio si legge solo se il cavaliere ne ha
notizia (`Conoscenza.conosciuta`), se no «di una casata che non conosci»; di solito la conosce già, perché l'assalto
dice di chi sono le terre prima del testo (`sappiDiQui`). Verifica: sezione 8 (con e senza insegne, con signore, con
committente, senza nessuno; stima al più ±2 per evento e solo alle casate in gioco; nome solo se noto) e sezione 9
(risalita della stima: chi ha tradito, a −3, deve poter tornare a +3 con gli incarichi della casata tradita, offerti
anche a −3; oggi 4 incarichi, fino a +8 per luogo).

| id | quando | esiti |
|---|---|---|
| `nemica.pattuglia` | riconosciuto | soldato (vittoria: stima nemica −1, signore +1); fuga Forza −12; pedaggio 6 oro |
| `nemica.cavaliere` | riconosciuto, con insegne, giurato | cavaliere (vittoria: Onore +1, signore +1, nemica −1; fuga o resa Onore −1); rifiutare Onore −1 |
| `nemica.domande` | non riconosciuto | mentire: 65 % passa, 35 % stima nemica −1 e fino a 5 oro; pagare 3 oro; dire il vero: nemica −1, un'ora |
| `nemica.disertore` | non riconosciuto, giurato | 4 oro → signore +1; consegnarlo: Onore −1, nemica +1, +3 oro |
| `nemica.vedetta` | riconosciuto senza insegne | rincorrerlo (Forza −8): 50 % tace (−1 oro), 50 % nemica −1; lasciarlo: un'ora, nemica −1 |
| `nemica.saccheggio` | sempre, giurato | cassetta: Onore −1, 70 % +8 oro, 30 % nemica −1; bruciare: Onore −1, signore +1, nemica −1 |

### Eventi casuali alle porte e al risveglio (30/11/2026)

Solo Storia, dopo l'investitura. Catalogo in fondo a `js/data/events_loc.js` (kind `porta`: `where.porte` ruoli della
porta, `where.luoghi` facoltativo; kind `sonno`: `where.dove` taverna o fienile), aggancio in `js/3d/main.js`
(`eventoCasualeAllaPorta` in `apriCronista`, prima della carta della porta; `tiraSonnoCasuale` in `dormiNelBorgo`,
l'evento al risveglio dopo il racconto della notte). Probabilità `EVENTI_CASUALI`: porta 20 % per luogo, porta e giorno
(riaprendo la stessa porta lo stesso giorno non si ritira); sonno 15 % a notte. `cooldown` in Passi (salvato con gli
eventi). Verifica: sezione 8 di `tools/verifica_incarichi.js` (288 stati del cavaliere × ogni scelta × 25 tiri).
Limiti: oro ±12, Onore ±1, Salute −16 e Forza −15 fuori dagli scontri.

| id | dove | quando | esiti |
|---|---|---|---|
| `porta.borsaiolo` | taverna, mercato | oro ≥ 4 | afferrarlo 60 % salvo; gridare 45 % salvo (15 min); lasciarlo: −⅓ della borsa (2–8) |
| `porta.dadi` | taverna | sera, oro ≥ 3 | 3 oro al 45 %; 10 oro al 38 %; guardare le mani (Volontà 30): 50 % baro scoperto, Onore +1 |
| `porta.attaccabrighe` | taverna | sera | avventori (vittoria Onore +1, fuga Volontà −5); da bere 2 oro; uscire Volontà −5 |
| `porta.carro` | mercato | giorno | aiutare: Forza −8, 40 min, 50 % +2 oro o Onore +1 |
| `porta.affare` | mercato | oro ≥ 1, posto nello zaino | carne secca a 1 oro, 30 % marcia; guardare prima: compra solo se buona |
| `porta.mendicante` | cappella | sempre | 1 oro: Volontà +5, 30 % Onore +1; il pane: Volontà +8, Onore +1 |
| `porta.febbre` | cappella, guaritore | sempre | assisterlo: 2 ore, Volontà +10, Onore +1, 25 % Salute −10; le bende: Onore +1 |
| `porta.ferro` | stalla | col cavallo | ferrare 3 oro (vigore pieno); lasciare: 40 % vigore dimezzato |
| `porta.braccio` | sala d'armi, taverna | oro ≥ 3 | ±3 oro, vince con 25 % + 50 % × Forza/Forza max; Forza −5 |
| `porta.gabella` | palazzo, mercato (borghi) | oro ≥ 2 | 2 oro; discutere: 60 % niente, 40 % −4; tornare indietro Volontà −3 |
| `sonno.furto` | taverna, fienile | oro ≥ 3 | −⅓ della borsa; cercare il ladro: 30 min, 35 % +2 |
| `sonno.cena` | taverna | sempre | restare a letto 2 ore, Salute −3; alzarsi: Salute −6, Forza −10 |

Non fatti qui (sono di G2): eventi di viaggio sulla Carta (`events_travel.js`, `passoDiViaggio`), notte all'addiaccio e
nella capanna.

### Seguito (G5, 4/12/2026)

Regole in `js/seguito.js`, carte in `js/3d/seguito3d.js`, verifica `tools/verifica_seguito.js` (sezione 8: ogni carta e
ogni scelta senza errori). Qui solo ciò che il giocatore scopre.

| evento | dove | quando | esiti |
|---|---|---|---|
| ragazzo che chiede di seguirti | taverne e ospizi di borghi e città | da Errante, senza apprendista; 12 % per luogo e per Diario (dal seme) | prenderlo: apprendista (origine orfano, fuggito o figlio dell'oste; lealtà 40–70, ambizione 20–80); mandarlo via: non torna in quel Diario |
| confronto per la paga | ovunque, appena una carta è libera | compagno con 2 Diari di arretrati | pagare con un Diario in più (fedeltà +10); promettere (al Diario dopo, se non pagato: se ne va e Onore −1); lasciarlo andare (Onore −1 se ha arretrati) |
| uscita dell'apprendista | avviso e cronaca | dopo 4 Diari, 2 % + 1 %/Diario + 4 %/stadio (max 20 %); lealtà < 15 subito | compagnia (lealtà e ambizione ≥ 60), reclamato o per la sua strada (ambizione ≥ 60), benedizione (lealtà ≥ 60), di notte (lealtà < 15) |
| tradimento di un compagno venale | avviso | 3 Diari senza paga o fedeltà 0 | porta via fino a metà degli arretrati; senza oro da prendere vende la tua posizione: stima −1 con la casata delle terre dove sei |
| ex compagno ritrovato | stessa porta dove fu assoldato | entro 6 Diari | riprenderlo: arretrati (×2 se ha tradito) + un Diario; saldare il debito di chi se n'è andato in silenzio evita il debito d'onore |
| traditore che torna nemico | incontro (sessione Missioni) | 10 % dei traditori non ripresi (`ex[].nemico`), dopo i 6 Diari del recupero | aggancio: `Seguito.traditoreNemico(giorno)` → `{ id, nome, tipo, grado, giorno }` o null; dopo l'incontro `Seguito.traditoreAffrontato(id, esito)` (non torna più). L'incontro lo scrive Missioni |

Accampamenti di soldati (Lama) e di mercanti (Ombra): tasto E vicino all'accampamento, stessa carta delle taverne
(5/12/2026). Non ancora: recupero del deposito di un covo perso.

### Lotto G4: incarichi legati ai fatti del mondo

Motore (`js/incarichi.js`): `offerta.notizia = { tipi, entro, eta, casata: 'qui', voce }`: l'offerta c'è solo se nel
luogo si sa per certo (`ctx.notizie`, cioè `News.notizieA` in main.js) un fatto recente di quei tipi, entro `entro` m,
accaduto da al più `eta` Passi, raggiungibile; con `casata: 'qui'` la casata del luogo dev'essere fra i protagonisti. Il
fatto si lega all'istanza (`ist.notizia`); la tappa `dove: { notizia: true }` porta dove è accaduto (come un sito);
`{luogoNotizia}` nei testi è il suo nome. Accettando, il cavaliere sa il fatto per certo (`News.sappi`). Nuovi luoghi
d'offerta: `monastero`, `abitato` (borghi, villaggi e monasteri fuori dal borgo di partenza). Verifica: tipi di fatto
noti, `entro` ed `eta`, `{luogoNotizia}` solo con una notizia; nei mondi un fatto nel luogo abitato più vicino.

| Incarico | Rischio | Offerta | Notizia | Tappe | Ricompensa |
|---|---|---|---|---|---|
| `errante.razziati` | 2 | locanda di un villaggio, 60 % | razzia entro 10 km, ultimi 10 giorni | case bruciate (giorno) → sciacallo (ladro) o fienile → locanda | 4 oro, Onore +1; aiutare col tetto: Onore +2 |
| `errante.carestia` | 2 | cappella di un monastero, 60 % | carestia entro 15 km, ultimi 30 giorni | mulino (max 12 km) → affamati per strada → il paese | 3 oro, Onore +2; all'uomo del signore 6 oro; venderlo 12 oro, Onore −2 |
| `errante.assedio` | 4 | palazzo di un borgo, 50 %, casata | assedio iniziato entro 30 km, ultimi 20 giorni, casata del luogo coinvolta | fra i fuochi di notte (strisciare o soldato) → sentinella → capitano → palazzo | 20 oro, stima +2, rancore −1 |
| `errante.battaglia` | 3 | taverna ovunque fuori dal borgo di partenza, 50 % | battaglia entro 12 km, ultimi 6 giorni | il campo (Volontà −10) → spogliatori (banda o 5 oro) → il figlio → taverna | 6 oro, Onore +1; solo l'anello: Onore −1 |

Trame: dopo la razzia un contadino ferito manda a cercare la sorella (sciacalli fra le macerie, un tetto da rifare);
i frati mandano grano al paese della carestia (affamati sulla strada, l'uomo del signore che vuole «custodirlo», la
tentazione di venderlo); il castellano manda una lettera al capitano oltre le linee dell'assedio; una madre manda a
cercare il figlio sul campo della battaglia (spogliatori di cadaveri, il ragazzo vivo sotto un carro).

### Lotto G4: incarichi delle fasi della guerra

Motore: `offerta.guerra: true`: la casata del luogo dev'essere in guerra oggi (`ctx.guerraDi(id)` → `{ id, contro }`,
da `casate.inGuerra` in main.js); `{rivale}` è il nemico di quella guerra. `ricompensa.guerra = punti` (1 uno scontro,
2 un'impresa): chiama `ctx.aiutaInGuerra(casata, punti)` della sessione delle casate (forza in battaglia e stima +2 al
committente, −1 al nemico); senza, +2 di stima (`Incarichi.STIMA_GUERRA`). Con `guerra` niente `rep.committente`
(verificato). Per la guerra finita si usa una notizia (`guerra.finita`).

| Incarico | Rischio | Offerta | Condizione | Tappe | Ricompensa |
|---|---|---|---|---|---|
| `errante.leva` | 4 | palazzo di un borgo, 60 %, casata | la casata è in guerra | villaggio di confine (max 12 km, giorno): soldato del nemico, o portare via la gente (Forza −15) → palazzo | 18 oro, guerra 1 (stima +2); gente salvata: 8 oro, Onore +1; fallire: stima −1 |
| `errante.reduci` | 3 | locanda di un villaggio, 60 % | guerra finita entro 20 km, ultimi 25 giorni | mulino (max 10 km): predoni, parlare (50 % se ne vanno, 50 % rissa), pagare 6 oro → locanda | 8 oro, Onore +1 |

Trame: il capitano della guarnigione manda a difendere un villaggio di confine dai razziatori del nemico; finita la
guerra, soldati senza paga si prendono un mulino.
### G5: il compagno traditore che torna nemico

Aggancio: `Seguito.traditoreNemico(giornoDiGioco)` (traditori marcati nemico, non ripresi, oltre i Diari del recupero) →
in main.js `incontraTraditore()`, nel controllo del cammino fuori dai luoghi (`controllaNemici`), ovunque, prima della
terra nemica: `INCONTRO_TRADITORE.perTratto` 4 % ogni 500 m (~1 ogni 12 km). `ctx.traditore = { id, nome, tipo, grado }`.
Eventi `kind: 'traditore'` in `js/data/events_loc.js`, uno per mestiere; ogni scelta chiude l'incontro
(`Seguito.traditoreAffrontato(id, esito)`), anche fuga, resa e sconfitta. Il nemico dipende da mestiere e grado (novizio,
provato, veterano): lama predone → soldato → cavaliere; ombra ladro → banda della boscaglia → predone; conoscitore banda →
predoni → soldato.

| Evento | Mestiere | Scelte |
|---|---|---|
| `traditore.lama` | lama | battersi (secondo il grado; vittoria Onore +1, resa −5 oro); ricordargli il passato (Volontà −5, se ne va) |
| `traditore.ombra` | ombra | combattere (secondo il grado); pagare 8 oro (Volontà −8); scappare (Forza −12, 30 min) |
| `traditore.conoscitore` | conoscitore | combattere (secondo il grado); dividere la strada come una volta (1 ora, ti lasciano passare) |

### G6: capitoli d'arco (motore)

Un capitolo della Campagna o della Profezia è un incarico del catalogo con `arco: 'campagna'|'profezia'` al posto di
`offerta` (catalogo degli archi in `js/data/archi.js`, macchina in `docs/ARCHI.md`). Non si offre né si annuncia alle
porte, non scade, non si rinuncia (dal diario non compare «Rinunciare»). Lo apre la macchina degli archi con
`Incarichi.avvia(id, ctx, origine)`: l'istanza nasce in `origine` (le tappe «porta» tornano lì), i siti si legano da lì;
null se è già aperto o se un sito non si trova. L'esito si legge da `Incarichi.chiusi`. Verifica: un capitolo di prova
(sezione 10) e, per i capitoli veri, le stesse prove degli altri incarichi avviati con `avvia`.

### G6: Campagna «Il sigillo spezzato» e Profezia «La stella di cenere»

Annunci, condizioni ed epiloghi in `js/data/archi.js`; capitoli in `js/data/incarichi.js` (`campagna.1…5`, `profezia.1…3`).

**Campagna** (5 capitoli, se fallisce si riapre): una casata estinta che qualcuno vuole far tornare.

| Capitolo | Rischio | Apre | Tappe | Premio |
|---|---|---|---|---|
| `campagna.1` L'eremita e la lettera | 2 | 3 giorni dall'investitura, al borgo di partenza | eremo (o rovina): l'eremita ferito; tracce → ladri (ladro, o 5 oro) → cappella | 6 oro, fatto `campagna.lettera` |
| `campagna.2` Le pietre del giuramento | 3 | 6 giorni dopo | rovine (o abbandonato): predoni, o nascondersi (50 % scoperto) → lastra: romperla o lasciarla (Onore +1) | 8 oro, `campagna.lastra` |
| `campagna.3` Il nome sulla pietra | 3 | 6 giorni dopo, borgo di partenza | villaggio: il vecchio, l'anello, o la notte (soldato, o Salute −15) → cappella | 8 oro, Onore +1, `campagna.anello` |
| `campagna.4` Il cavaliere senza stemma | 4 | 8 giorni dopo | fuori, di sera: il cavaliere (cavaliere avversario); risparmiarlo (Onore +2) o consegnarlo; dargli l'anello: fallito | 18 oro, `campagna.cavaliere` |
| `campagna.5` La rocca dimenticata | 5 | 10 giorni dopo | abbandonato (o rovina), di notte: porta (soldato) o mura (60 %); sala: duello col padre, parlare agli uomini (45 %), o bruciare lo stendardo se hai battuto il figlio | 30 oro, Onore +2, `campagna.compiuta` |

**Profezia** (3 atti, se un atto fallisce l'arco finisce; scadenza 150 giorni = tre Luci dall'inizio dell'arco):

| Atto | Rischio | Apre | Tappe | Premio |
|---|---|---|---|---|
| `profezia.1` La veggente della grotta | 3 | 5 giorni dall'investitura | grotta (o eremo): la veggente (offerta 3 oro facoltativa) → prova: orso, o restare immobili (60 %) | 4 oro, `profezia.atto1` |
| `profezia.2` La cenere della stella | 4 | 10 giorni dopo | fantastico (o rovina): soldati di una casata, o aspettare la notte (50 % lo spettro) → la pietra | 10 oro, `profezia.atto2` |
| `profezia.3` La corona di cenere | 5 | 10 giorni dopo | eremo, rovina o fantastico, di notte: il signore (cavaliere avversario), o spezzare la corona (Salute −20); lasciarla (Onore +2) o prenderla (40 oro, Onore −2) | 30 oro, `profezia.compiuta` |

### G6: altre trame — Campagna «I lupi del passo» e Profezia «Il re sotto la collina»

Nel menu ogni trama è una voce «Campagna: …» / «Profezia: …» (`nome` della trama). Le prime due si chiamano ora «Il sigillo
spezzato» e «La stella di cenere» (chiavi `campagna` e `profezia` invariate, per i salvataggi). Onore al più ±2 per scelta.

**Campagna `lupi`** (4 capitoli, se fallisce si riapre): soldati congedati senza paga che taglieggiano i villaggi sotto un passo.

| Capitolo | Rischio | Apre | Tappe | Premio |
|---|---|---|---|---|
| `lupi.1` Il villaggio taglieggiato | 2 | 3 giorni dall'investitura | villaggio (ovile, mulino): aspettarli (predone) o pagare 6 oro e seguirli (30 % si combatte) → il campo | 6 oro, fatto `lupi.campo` |
| `lupi.2` Le insegne strappate | 3 | 6 giorni dopo | fuori, di giorno: lupo o giro per le rocce (Forza −18) → grotta/rovina/abbandonato di notte: sentinella (boscaglia) o strisciare (55 %) → la lettera di congedo; prendere l'oro (12, Onore −1) = fallito | 6 oro, `lupi.lettera` |
| `lupi.3` Il capitano | 4 | 7 giorni dopo | fuori, di sera: il capitano (cavaliere avversario); con la lettera un patto (Onore +2, `lupi.patto`); ascoltarlo e promettere (Volontà −10, Onore +1, `lupi.patto`); vinto: risparmiarlo (Onore +1) o consegnarlo | 14 oro, `lupi.capitano` |
| `lupi.4` La neve sul passo | 5 | 10 giorni dopo | abbandonato/rovina/grotta: salvare le donne (60 %, se no pattuglia: soldato o parlare 50 %) → fra due schiere: lettera al comandante (con `lupi.patto`: tregua, Onore +2), combattere coi Lupi (soldato), o sfidare il capitano (con `lupi.capitano`) | 25 oro, Onore +2, `lupi.compiuta` |

**Profezia `collina`** (3 atti, se un atto fallisce l'arco finisce; scadenza 150 giorni = tre Luci):

Calendario B (4/12/2026: Luce = 50 giorni = un anno): le due Profezie scadono in tre Luci (150 giorni; aperture 25–26 giorni
più il tempo per gli atti). I testi non parlano di stagioni che passano (il mondo resta in Primavera) né di «fine della Luce».

| Atto | Rischio | Apre | Tappe | Premio |
|---|---|---|---|---|
| `collina.1` Le campane | 3 | 4 giorni dall'investitura, borgo di partenza | cappella: la pergamena → colle (fantastico/rovina/grotta) di notte: branco, o restare immobile (Volontà −15, 60 %) → ascoltare | 4 oro, `collina.atto1` |
| `collina.2` Il guardiano di pietra | 4 | 10 giorni dopo | grotta/rovina/fantastico: troll, o la domanda: «il sonno» passa, «la spada» 40 %, «l'oro» 15 oro e fallito → la sala: prendere la campana (`collina.campana`) o uscire (Onore +1) | `collina.campana` |
| `collina.3` Il risveglio | 5 | 12 giorni dopo | di notte: con la campana il re torna a dormire (seppellirla Onore +2); rispondergli (Volontà −15, 50 %: patto, Salute −15, Onore +2) o duello (cavaliere nero); vinto: lasciare la corona (Onore +2) o prenderla (40 oro, Onore −2) | 25 oro, Onore +1, `collina.compiuta` |

### G6: terzo e quarto giro di trame (5/12/2026)

Due Campagne e due Profezie in più: quattro trame per tipo. Esiti misurati con scelte a caso
(verifica_incarichi, 400 prove per capitolo; un giocatore vero sceglie meglio):

| Trama | Tipo | Riuscita per capitolo | Esito |
|---|---|---|---|
| `campagna` | Campagna | 100 · 84 · 99 · 50 · 29 % | 8,6 tentativi attesi per 5 capitoli |
| `lupi` | Campagna | 100 · 34 · 60 · 33 % | 8,6 per 4 |
| `moneta` | Campagna | 44 · 84 · 55 · 34 % | 8,2 per 4 |
| `febbre` | Campagna | 64 · 56 · 80 · 42 % | 7,0 per 4 |
| `profezia` | Profezia | 67 · 72 · 84 % | compiuta 40 % |
| `collina` | Profezia | 82 · 22 · 24 % | compiuta 5 % |
| `lupobianco` | Profezia | 80 · 31 · 30 % | compiuta 7 % |
| `eclisse` | Profezia | 80 · 76 · 38 % | compiuta 24 % |

Campagne allineate a 7–9 tentativi attesi (richiesta del cardine, 5/12: con più trame il paragone fra partite deve reggere).
Profezie: in `collina` e `lupobianco` gli atti 2 e 3 sono soprattutto scontri con creature mitiche (troll, cavaliere nero;
licantropo) e la via senza scontro si apre solo con un fatto dell'atto prima, che a caso si manca spesso; `eclisse` ha
nell'atto 2 nemici umani e nell'atto 3 una via senza scontro al 50 %; `profezia` ha quasi solo nemici umani.

**Campagna `moneta` «La moneta leggera»** (4 capitoli, se fallisce si riapre): monete false, un siniscalco, un maestro falsario.

| Capitolo | Rischio | Apre | Tappe | Premio |
|---|---|---|---|---|
| `moneta.1` Le monete leggere | 2 | 3 giorni, borgo di partenza | mercato → villaggio: aspettare il compratore (50 %, se no le ruote, Forza −12, 60 %) → predone, o comprargli una moneta (2 oro, 55 %) | 6 oro, `moneta.segno` |
| `moneta.2` Il conio nel mulino | 3 | 6 giorni dopo | mulino (abbandonato, rovina) di notte: boscaglia, o bloccare la ruota (Forza −15, 40 %; se no boscaglia) → lo stampo e la lettera; spaccarlo Onore +1 | 8 oro, `moneta.stampo` |
| `moneta.3` L'uomo del siniscalco | 3 | 6 giorni dopo, partenza | palazzo: accusarlo (Volontà −12, 30 %: Onore +2) o seguirlo di notte (fuori: soldato, o ascoltare 45 %) → la prova | 8 oro, Onore +1, `moneta.siniscalco` |
| `moneta.4` La fucina nella rocca | 4 | 8 giorni dopo | abbandonato/rovina di notte: cavaliere avversario, o la cantina (Forza −18, 40 %; se no soldato) → il maestro: arrestarlo, distruggere tutto (Onore +2) o l'affare (30 oro, Onore −2) | 20 oro, Onore +1, `moneta.compiuta` |

**Campagna `febbre` «La febbre dei pozzi»** (4 capitoli, se fallisce si riapre): una febbre dall'acqua, avvelenata apposta.

| Capitolo | Rischio | Apre | Tappe | Premio |
|---|---|---|---|---|
| `febbre.1` La febbre | 1 | 2 giorni, partenza | guaritore → villaggio: curare casa per casa (Forza −20, Onore +1), lasciare le radici, o andarsene (Onore −1, fallito) | 2 oro, `febbre.pozzo` |
| `febbre.2` La sorgente | 2 | 5 giorni dopo | grotta/rovina/eremo: branco, o il fuoco (25 %, se no il capobranco: branco o ritirarsi) → la carcassa e i sacchi di calce (Forza −15, 75 %) | 5 oro, `febbre.sacchi` |
| `febbre.3` Le erbe dell'eremita | 2 | 5 giorni dopo | eremo/ospizio → rovina/fantastico/grotta: vipera, o coglierla piano (Volontà −10, 40 %); morso: Salute −15, 35 % | 4 oro, `febbre.erba` |
| `febbre.4` Il cordone | 3 | 5 giorni dopo, partenza | palazzo: con `febbre.sacchi` l'ordine del signore → villaggio; o il cordone: soldato, o convincere il sergente (Volontà −12, 35 %) → la cura | 10 oro, Onore +2, `febbre.compiuta` |

**Profezia `lupobianco` «Il lupo bianco»** (3 atti, scadenza 150 giorni): il figlio del signore è il lupo.

| Atto | Rischio | Apre | Tappe | Premio |
|---|---|---|---|---|
| `lupobianco.1` La vecchia del bosco | 3 | 4 giorni | eremo/capanna/rovina di sera: chiederle (fatto `lupobianco.parole`) → la radura: branco, o immobile (Volontà −15, 60 %) | 4 oro, `lupobianco.atto1` |
| `lupobianco.2` La terza notte | 4 | 8 giorni dopo | fuori, di notte: con le parole guardarlo negli occhi (Onore +1, `lupobianco.figlio`); seguirlo (55 %) o attaccarlo (licantropo) → la tana | 8 oro, `lupobianco.tana` |
| `lupobianco.3` Il figlio del signore | 5 | 10 giorni dopo | grotta/rovina/fantastico di notte: con `lupobianco.figlio` le catene (Forza −25); parlargli (Volontà −20, 45 %; se no il lupo: licantropo, o resistere Salute −25, 50 %); o combattere | 25 oro (salvato: 20 oro, Onore +2), `lupobianco.compiuta` |

**Profezia `eclisse` «Il giorno senza sole»** (3 atti, scadenza 150 giorni): un culto aspetta l'eclissi.

| Atto | Rischio | Apre | Tappe | Premio |
|---|---|---|---|---|
| `eclisse.1` Il calendario delle stelle | 3 | 5 giorni, partenza | cappella → ospizio/eremo/villaggio: boscaglia, o seguirlo (60 %) | 4 oro, `eclisse.atto1` |
| `eclisse.2` Il cerchio nero | 4 | 10 giorni dopo | rovina/fantastico/grotta di notte: predone, o la pietra (Forza −20, 50 %; se no spettro) → i pellegrini | 8 oro, `eclisse.atto2` |
| `eclisse.3` Il giorno senza sole | 5 | 12 giorni dopo | fantastico/rovina/abbandonato di giorno: cavaliere nero, o aspettare la luce (Volontà −20, 50 %; se no il buio: Salute −20, 50 %) → rompere l'altare (Onore +2) o l'armatura (40 oro, Onore −2) | 25 oro, Onore +1, `eclisse.compiuta` |

### G6: età del cavaliere e incarichi non d'azione

`def.genere`: 'azione' (predefinito) | 'consiglio' | 'mediazione' | 'addestramento' | 'covo' (`Incarichi.GENERI`). La
probabilità d'offerta si moltiplica per `Archi.pesoIncarico(genere)` (sessione G5/G6: giovinezza, maturità, esperienza;
pesi in js/archi.js), al massimo 1; senza Archi il peso è 1. Verifica: prob con peso 1 e con peso 0,5.

| Incarico | Genere | Rischio | Offerta | Trama | Ricompensa |
|---|---|---|---|---|---|
| `errante.consiglio` | consiglio | 1 | palazzo di un borgo, 30 %, casata | decime e raccolto cattivo: aspettare (Onore +1), dimezzare, la forza (Onore −1) | 5 oro, stima +1 |
| `errante.pozzi` | mediazione | 1 | locanda di un villaggio, 35 %, per luogo | due famiglie e un pozzo: ascoltarle entrambe → turni, scavare un secondo pozzo (Forza −25, Onore +2) o dare ragione a uno (fallito) | 3 oro, Onore +1 |
| `errante.testimone` | consiglio | 1 | palazzo di un borgo, 30 % | il mercante e l'orfano: leggere le carte (fatto `testimone.letto`) → la cifra raschiata (Onore +2), ingiusto, o «niente prove» (Onore −1) | 3 oro, Onore +1 |

**Addestramento e covi** (agganci di `js/seguito.js`, G5). Motore: `serveApprendista` (solo con un apprendista vivo, con
il cavaliere o al covo); tappa `dove: { covo: true, entro }` = il covo del cavaliere più vicino (`Seguito.coviLista`; senza
covi entro `entro` l'incarico non si offre; legame col tipo vero del sito, così `controllaMondo` lo riconosce);
`ricompensa.insegna` = punti di crescita (`Seguito.insegna`, 1–15), `ricompensa.covo` = `{ struttura?, cassa? }`
(`Seguito.donaAlCovo` sul covo della tappa; struttura gratis se il covo la ammette). Verifica: sezione 11 (senza
apprendista / senza covi / covo lontano non si offre; la ricompensa arriva). Covo perso con l'incarico aperto
(`Seguito.covo(id)` → null): `Incarichi.coviPersi` lo annulla senza costi (main.js, ogni 15 s, con una riga di cronaca).

| Incarico | Genere | Rischio | Offerta | Trama | Ricompensa |
|---|---|---|---|---|---|
| `errante.lezione` | addestramento | 1 | sala d'armi di un borgo, 40 % | il maestro d'armi: la lezione fino a sera (Forza −15) o pagare 4 oro (insegna 6) | insegna 10 |
| `errante.caccia` | addestramento | 2 | locanda di un villaggio, 35 %, per luogo | il cinghiale: lui guida (60 %; se no la pista persa) o guidi tu (insegna 5) → cinghiale | 4 oro, insegna 12 (fallito: 3) |
| `errante.covolupi` | covo | 2 | locanda di un luogo abitato, 35 %, covo entro 15 km | di notte al covo: branco, o recinto e fuochi (Forza −20) → 5 oro al custode (stalla, cassa 5) o niente | Onore +1, stalla |
| `errante.covotetto` | covo | 1 | locanda di un luogo abitato, 35 %, covo entro 15 km | travi al mulino (4 oro o Forza −25) → al covo: lavorare (Forza −15) o pagare un aiuto (3 oro) | alloggio, 2 oro al custode |

### Lotto 8: incarichi fra alleati

Motore: `offerta.alleato = { entro }` (committente 'casata'): si offre solo se la casata del luogo ha un'alleata con la sede
raggiungibile entro `entro` m (la più vicina; `ctx.alleatiDi(id)`, `ctx.sedeDi(id)` in main.js, `sedeDiCasata`); tappa
`dove: { porta, luogo: 'alleato' }` = quella porta della sede dell'alleata (legame `tipo: 'porta'`, id 'l<n>': meta sulla
Carta e `controllaMondo`); testo `{alleato}`. Verifica: sezione 12 (senza alleate / sede irraggiungibile non si offre; la
tappa si apre alla sede dell'alleata e non a casa del committente). Alleate entro 40 km: 1–9 luoghi per mondo su 5 semi.

| Incarico | Genere | Rischio | Offerta | Trama | Ricompensa |
|---|---|---|---|---|---|
| `errante.lettera` | azione | 2 | palazzo di un borgo, 35 %, casata con alleata entro 40 km | lettera sigillata per l'alleata: un inseguitore (soldato, o spronare: 60 %, se no raggiunto: combattere o cedere la lettera, Onore −1) → palazzo dell'alleata | 8 oro, stima +1 (fallito: −1) |
| `errante.parola` | mediazione | 1 | palazzo di un borgo, 30 %, casata con alleata entro 40 km | il pedaggio al ponte: dall'alleata proporre l'accordo (fatto `parola.patto`) o difendere le ragioni (Volontà −10, 50 %) → riferire al palazzo del committente | 6 oro, stima +1 |

### Lotto 8: incarichi all'approdo

Motore: tappa `dove: { approdo: true, entro }` = il capo di una tratta d'acqua più vicino (`carta.traghetti`, capi con
`px, pz` sulla riva; `Incarichi.approdoVicino`, `ctx.trovaApprodo` in main.js; raggiungibile); `dove: { approdo: 'altra' }`
= l'altra riva della stessa tratta, a cui si arriva con «Imbarcati» (G2, nessun aggancio nuovo). Legame `tipo: 'approdo'`,
id '<tratta>.<a|b>' (`postoEsiste` in main.js lo riconosce). Senza approdi entro `entro` l'incarico non si offre. Verifica:
sezione 13. Approdi entro 6 km: 15–42 luoghi per mondo su 3 semi (l'altra riva fino a ~27 km, per mare).

| Incarico | Genere | Rischio | Offerta | Trama | Ricompensa |
|---|---|---|---|---|---|
| `errante.passaggio` | azione | 1 | locanda ovunque, 30 %, per luogo, approdo entro 6 km | la vecchia da portare all'altra riva: il barcaiolo chiede il doppio (3 oro, o Volontà −8) → l'altra riva | 2 oro, Onore +1 |
| `errante.barcaiolo` | azione | 2 | locanda ovunque, 30 %, per luogo, approdo entro 6 km | il barcaiolo sparito: orme (70 %, se no il canneto, Forza −12) → contrabbandieri: predone o 6 oro | 5 oro, Onore +1 |

### Lotto 8: la scorta del signore

Motore: `offerta.corteo = { entro }` (committente 'casata'): si offre solo se la casata del luogo ha un altro castello
entro `entro` m collegato da strade da carro (`ctx.luoghiDi(id)`, `ctx.corteoPossibile(a, b)` = `carri.collegati` della
sessione Veicoli; il più vicino); `{metaCorteo}` = il nome della meta. Tappa `dove: { scorta: true, corteo: true, lontano }`:
il motore 3D fa partire il corteo con `carri.parti({ id: ist.carro, da, a, tipo: 'carrozza', blasone })` (anche dopo un
caricamento: rinasce vicino al cavaliere), poi vicini / esito come la scorta; niente «ricomincia»; 'perduto' = sparito;
`tratto` (m) sulla tappa di scorta: dopo quei metri di strada esito 'tratto' (le strade fra castelli sono di 17–46 km:
si scorta il tratto più esposto, poi `dove: { porta, luogo: 'corteo' }` = il palazzo della meta, sulla Carta);
chiuso male (fallito, rinunciato, annullato) → `Incarichi.corteiPerduti` → `carri.perdi`. Se il corteo non parte,
l'incarico si annulla senza costi. Verifica: sezione 14; nei mondi la strada da carro è stimata con la rete di viaggio
(21–24 luoghi per mondo su 3 semi, meta fino a ~25 km).

| Incarico | Genere | Rischio | Offerta | Trama | Ricompensa |
|---|---|---|---|---|---|
| `errante.corteo` | azione | 3 | palazzo di un borgo, 30 %, di giorno, casata con un altro castello entro 30 km | scortare la carrozza della signora per 3 km di strada (agguato 60 % a metà: soldati, o il loro capo con Volontà −10, cavaliere) → la signora congeda (il resto sulla Carta) → palazzo della meta: inchinarsi, o rifiutare la borsa (Onore +1, niente oro); se il corteo arriva prima, l'arrivo | 16 oro, stima +1 (fallito: −1) |

### Eventi casuali, secondo giro: mulini, ovili, stima della casata (5/12/2026)

Alle porte (kind 'porta', `js/data/events_loc.js`; tiro e probabilità come gli altri, main.js `eventoCasualeAllaPorta`).
`where.siti`: solo in quel sito (`ctx.luogo.sito`: mulino, ovile). `where.stima = [min, max]`: solo con la stima della casata
del luogo (`ctx.fazione.casata`, `Knight.repDi`) in quell'intervallo (condition `_ecStima`); il primo di questi eventi fa
uscire l'usanza `stima.genti` (guida.js). Verifica: sezione 8, con i siti e con la stima da −5 a +5.

| Evento | Dove | Quando | Scelte |
|---|---|---|---|
| `porta.mulino.sacchi` | mulino (porta del mulino) | di giorno | caricare i sacchi (Forza −10, 3 oro, o pane e formaggio); no |
| `porta.mulino.ruota` | mulino | — | nell'acqua (Forza −10, Salute −4; 50 % 4 oro, se no Onore +1); col cavallo (70 % 2 oro); no |
| `porta.mulino.gesso` | mulino | — | dirglielo (Onore +1, Volontà −5); tacere; farina per tacere (Onore −1, pane e formaggio) |
| `porta.ovile.agnello` | ovile (stalla) | di giorno | calarsi (Forza −8; 75 % formaggio, se no Salute −6 e Onore +1); col cavallo (1 oro); no |
| `porta.ovile.lupi` | ovile | di sera | la guardia (lupo, vittoria 4 oro); i fuochi (Forza −6, 1 oro); no |
| `porta.ovile.tosatura` | ovile | di giorno | tenere le pecore (Forza −8, 2 oro); la coperta (3 oro, Volontà +8); no |
| `porta.stima.ospite` | taverna | stima +3…+5 | accettare (Forza +12); pagare lo stesso (2 oro, Onore +1) |
| `porta.stima.supplica` | mercato, cappella | stima +3…+5 | parlare al castellano (60 % Onore +1); 4 oro (Onore +1); no (Volontà −4) |
| `porta.stima.malvisto` | taverna, mercato | stima −2…−1 | sopportare (Volontà −6); da bere (3 oro, 40 % stima +1); la rissa (avventori) |
| `porta.stima.guardie` | taverna, mercato di un borgo | stima −5…−3 | la multa (8 oro); la spada (soldato, vittoria stima −1); scappare (Forza −12, 60 %, se no la borsa) |
| `porta.stima.rimedio` | palazzo, cappella | stima −2…−1 | un dono (6 oro, stima +1); un giorno al muro (Forza −14, stima +1); no |

### Eventi casuali, secondo giro: a piedi nella Scena (kind 'scena', 5/12/2026)

Il tiro è di G2 in main.js (sui metri percorsi fuori dai luoghi: ogni 500 m, 12 % di giorno, 15 % di sera, 8 % di notte;
pause con gli incontri), la carta come per gli eventi di viaggio. `ctx.scena = { bioma, momento, vicinoStrada, strada,
inSella, x, z }`; `where.biomes`; `ev.inSella === false` = non in sella. Senza l'aggancio di G2 non escono mai.
Verifica: sezione 8, con strada sì/no, a piedi e in sella, a ogni ora.

| Evento | Dove | Quando | Scelte |
|---|---|---|---|
| `scena.ferito` | vicino alla strada | giorno, sera | bende (Onore +1); accompagnarlo (Forza −8; 2 oro o Onore +1); no |
| `scena.pozzo` | foresta, collina, lontano dalla strada | giorno, sera | calarsi (Forza −10; 55 % 4 oro, se no Salute −6); una moneta (Volontà +8); no |
| `scena.cervo` | foresta, collina, pianure | giorno | inseguirlo in sella (40 % carne secca); guardarlo (Volontà +6) |
| `scena.croce` | vicino alla strada | sempre | pregare (Volontà +8); il pane dell'offerta (Onore −1); no |
| `scena.impiccato` | vicino alla strada | sera, notte | seppellirlo (Forza −10, Onore +1); gli stivali (2 oro, Onore −1); no (Volontà −4) |
| `scena.fuochi` | palude, non in sella | notte | seguirle (35 % 5 oro, se no Salute −8, Forza −10); no |
| `scena.pentito` | vicino alla strada | sera | lasciarlo col pane (Onore +1); alla giustizia (3 oro); disarmarlo (brigante affamato) |
| `scena.frana` | montagna, roccia | giorno, sera | arrampicarsi a piedi (Forza −12, 20 % Salute −8); il giro (2 ore); col cavallo a mano |
| `scena.carbonaio` | foresta | giorno | spalare (Forza −10; 70 % 2 oro, se no Salute −5); no |
| `scena.cane` | ovunque | sempre | il pane (Volontà +8); cercare il padrone (50 % 1 oro e Onore +1); no |

### Lotti successivi (proposta)

- **Eventi casuali, secondo giro, resto**: a piedi nella Scena fuori dai luoghi (con G2: aggancio nella Scena).

### Libro delle Cronache: frasi degli incarichi (6/12/2026)

Campo facoltativo `libro: { riuscito, fallito, peso? }` nel catalogo; il Libro di G6 (js/libro.js) lo legge con
`Incarichi.def(id).libro`. Una frase per esito, al passato remoto, solo ciò che il cavaliere ha visto; segnaposti {K}, {L},
{A} (anche {A:di}, {A:a}…). Entra nel Libro chi ha peso ≥ 4: rischio + 2 se committente casata + 1 per consiglio e
mediazione, oppure `peso` forzato. Le trame non passano da qui. Verifica: sezione 1 (segnaposti, {K}, peso ≥ 4).

| Peso | Incarichi con le frasi |
|---|---|
| calcolato (committente casata) | errante.razzia, sfida, dispaccio, confine, tributo, leva, consiglio, lettera, parola, corteo, assedio |
| forzato a 4 | errante.pellegrino, capitano, compagnia, mulini, pozzi, testimone, battaglia, razziati, carestia |

Restano fuori, come lavori e piccole commissioni: tutti i veglia.*, errante.debito, erbe, lupi, scorta, carroRubato, reliquia,
chiusa, reduci, lezione, caccia, covolupi, covotetto, passaggio, barcaiolo.

### Eventi alle porte della rocca (dopo #530, 6/12/2026)

kind 'porta', `where.porte` = tipo dell'edificio (`PORTE_ROCCA` in events_loc.js: main.js dà alla porta il suo tipo come
ruolo). `ev.guida` = usanza spiegata la prima volta (guida.js: `rocca.caccia`, `rocca.riscatto`). `ctx.raccontaNotizia(chi)`
(main.js): una notizia vera che si sa nel luogo, o null (allora una riga di colore). Verifica: sezione 8, con e senza
guerra della casata e notizia.

| Evento | Porta | Quando | Scelte |
|---|---|---|---|
| `porta.canile.caccia` | canile | giorno | battuta (serve cavallo; tempo 5 h, Forza −12; 50 % stima +1); no. Usanza `rocca.caccia` |
| `porta.canile.cucciolo` | canile | — | addestrarlo (4 h, Forza −10, 2 oro); carezza (Volontà +4) |
| `porta.canile.perduto` | canile | — | cercarlo (4 h, Forza −10; 60 % 3 oro e Onore +1, se no Salute −4); no |
| `porta.falconiera.falco` | falconiera | giorno | seguirlo (3 h, Forza −8; 50 % 3 oro e stima +1); no. Usanza `rocca.caccia` |
| `porta.falconiera.guanto` | falconiera | — | il guanto (75 % Volontà +8, se no Salute −3); guardare (Volontà +3) |
| `porta.caserma.reclute` | caserma | giorno | fino a sera (6 h, Forza −14, 4 oro, stima +1); un'ora (Forza −5, 1 oro); no |
| `porta.caserma.sfida` | caserma | — | posta 3 oro (Forza −8; 55 % +3 oro e Volontà +6, se no −3 oro, Salute −3); rifiutare (Volontà −2) |
| `porta.caserma.fronte` | caserma | casata del luogo in guerra | ascoltare (notizia); da bere (2 oro, notizia, Volontà +5); no |
| `porta.prigione.grata` | prigione | — | avvisare la moglie (Onore +1; 25 % stima −1); la guardia (1 oro, Onore −1); no (Volontà −3) |
| `porta.prigione.riscatto` | prigione | — | 8 oro (Onore +1); intercedere (40 % Onore +1); no. Usanza `rocca.riscatto` |
| `porta.prigione.pane` | prigione | — | pane dallo zaino (Onore +1); pasto (2 oro, Onore +1); no |
| `porta.lavatoio.voci` | lavatoio | giorno | ascoltare (notizia); strizzare (Forza −4, notizia); no |
| `porta.lavatoio.di.te` | lavatoio | — | inchino (Volontà +5); niente (Volontà −3) |
| `porta.granaio.carro` | granaio | giorno | scaricare (2 h, Forza −10, 2 oro); no |
| `porta.granaio.gatti` | granaio | — | riposare (Forza +4); uscire |
| `porta.magazzino.conti` | magazzino | — | contare (Volontà −4, 2 oro); no |
| `porta.cisterna.acqua` | cisterna | — | bere (Forza +5, Volontà +2); proseguire |

### Oggetti degli incarichi nello zaino (7/12/2026)

`def.oggetto` entra nello zaino all'accettazione; `tappa.prende` (nome o null) arrivando alla tappa; `oggetto` su una
scelta o un ramo di `caso` lo sostituisce. Esce sempre alla chiusura (riuscito, fallito, rinuncia, annullato). Non è nel
catalogo: non si vende né si usa; il diario lo segna «per l'incarico …» (`Incarichi.oggettoDi`). Verifica: sezione 2.

| Incarico | Oggetto |
|---|---|
| veglia.fagotto | Fagotto della vedova (all'accettazione) |
| veglia.lettera | Lettera del cappellano → Risposta per il cappellano (tappa risposta) |
| veglia.borsellino | Borsellino del mercante (tappa restituito) |
| errante.dispaccio | Dispaccio sigillato; consegnato alla torre o venduto |
| errante.lettera | Lettera sigillata; consegnata all'alleata |
| errante.reliquia | Reliquiario d'argento (tappa scelta) |
| errante.capitano | Cassetta del capitano (tappa cassa) |
| errante.battaglia | Anello col giglio (tappa trovato) |
| errante.carestia | Sacchi di grano dei frati (tappa strada) |
| errante.debito | Dodici monete del mugnaio (tappa consegna) |
| errante.tributo | Tributo del villaggio (tappe riscosso, meta) |
| errante.erbe | Erbe per il guaritore (alla prima erba raccolta, non dopo uno scontro) |

### Primi incarichi vicini, servizi veri, incontri e ripari (7/12/2026)

Richieste dell'utente: «il primo incarico mandava a 3 ore di cammino», «il mondo è troppo spoglio», «mi mandavano al
villaggio vicino e lì non c'era nulla».
- **Primi incarichi** (`Incarichi.PRIMI = { errante: 3, entro: 8000 }`): nella Veglia e per i primi tre incarichi dopo
  l'investitura ogni meta (sito, covo, approdo, sede dell'alleata, meta del corteo, luogo della notizia, porta di
  partenza) sta entro 8 km in linea d'aria dal luogo dell'offerta (≈ «2 ore di cammino»); senza, l'incarico non si
  offre. L'istanza segna `vicino`: un carro da seguire non va oltre 8 km di strada. Misura su 30 mondi: 6–7 incarichi
  della Veglia e 1–5 dopo l'investitura nel borgo di partenza, meta più lontana 7,8 km.
- **Servizi veri** (`Incarichi.serviziSito`): un villaggio ha le porte della sua pianta (`sito.pianta.lotti[].tipo`
  tradotti con `VEGLIA_EDIFICI`), l'ovile la stalla, il mulino il mulino. Offerte, voci di strada e annunci solo per
  porte che ci sono. Il consiglio del contado nella Veglia nomina i due luoghi veri più vicini con un lavoro a
  giornata (`vegliaLavoriVicini`, `VEGLIA_PORTE_LAVORO`), con nome, direzione e cammino. Verifica su 30 mondi (`--semi`).
- **Guado**: la tappa del fosso della lettera chiede `dove.fiume` (un fiume da guadare entro 80 m, `pos.fiume` da
  main.js); `travel.ponte_rotto` chiede `ctx.fiumeVicino` (acqua dolce entro 150 m sulla Carta).
- **Incontri lungo il cammino** (kind 'scena', terzo giro): `scena.campi` (contadini; il lavoro cambia con la parte
  della Luce), `scena.pastore`, `scena.gregge`, `scena.viandante.strada`, `scena.viandante.fame`,
  `scena.viandante.compagnia` (a volte un ladro), `scena.ambulante`, `scena.carretto`. Chi si incontra racconta notizie
  vere (`ctx.raccontaNotizia`). Probabilità per 500 m: giorno e sera 0,2 (prima 0,12 e 0,15).
- **Ripari** (`Riparo`, events_poi.js): fienile (siti di STRADE-rete, porta di CASE) e grotta, gratis, ristoro sotto la
  capanna, guai ~11 % (furto, brigante, animale del riparo).

### Mete chiare e la lettera del cappellano (12/12/2026)

Segnalazione dell'utente: preso l'incarico della lettera, andato al villaggio, non succedeva nulla.
- Cause: dopo #576 il guado (primo passo obbligato) si apriva solo vicino a un fiume, e senza fiumi sulla strada la
  consegna non si apriva mai; la meta era una sola (l'ospizio entro 6 km, se c'era) anche se il testo lasciava la pieve.
- Ora `veglia.lettera` apre insieme `guado` (nascosto nei Propositi, un ostacolo che può capitare), `ospizio`
  (facoltativa: solo se c'è entro 8 km) e `pieve` (il villaggio più vicino con la pieve, `servizio: 'cappella'`);
  consegnare a uno chiude l'altro e il guado (`tappa.chiude`).
- Motore: `dove.servizio` (solo siti con quella porta), `dove.facoltativa` (la tappa si apre solo se la meta c'è),
  `tappa.chiude`, `tappa.nascosta`.
- Propositi: ogni meta col nome («la pieve di …», «la cappella di …»), direzione e cammino; rombo dorato sulla
  minimappa del mondo (col nome sulla minimappa grande); all'arrivo (entro 350–400 m) un avviso «Sei a X: …» con
  quel che resta da fare (l'ora giusta, un passo prima, la porta in cui entrare).
- Verifica (`--semi`): per ogni incarico offerto, accettato al primo luogo, ogni tappa con un sito ha la meta,
  raggiungibile, con la porta chiesta, e arrivandoci la tappa si apre.
