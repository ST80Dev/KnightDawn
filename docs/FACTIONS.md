# Knight Dawn — Fazioni, territori e fedeltà

> **Stato: approvato dall'utente** (novembre 2026; i numeri restano da tarare giocando), dallo spunto dell'utente: scegliere quando si vuole
> se giurare fedeltà a una casata o restare libero e mercenario, con conseguenze sull'Onore; casate con
> territorio attorno al castello, terre di nessuno in mezzo, unioni di casate («stile Trono di spade») e
> alleanze, visibili sulla Carta a colori; un mondo che si muove da solo a periodi medi, legato a notizie,
> scaramucce e guerre. Visione generale in `docs/GDD.md` §3 *Fazioni e reputazione*; ordine delle
> milestone in `docs/GDD.md` §5 (G3 statico, G4 dinamico).

> **Anticipo di G3 (29/11/2026, approvato dall'utente insieme agli incarichi)**: `js/mondo/fazioni.js` genera dalla Carta
> le casate (una per rocca maggiore o «casata», vassalli le minori), con carattere, rivalità fra vicine e territorio per
> distanza pesata (terre di nessuno comprese); reputazione per casata in `Knight.reputazione`. Non cambia le Carte.
> Restano a G3: unioni, alleanze, blasoni, colori sulla Carta, stendardi, giuramento, città e ordini.

## G3 — piano in 5 passi (approvato dall'utente il 30/11/2026)

1. **Casate, unioni, alleanze e blasoni** (dati in `js/mondo/fazioni.js`, sezione «Casate» del diario). **Fatto, da
   provare.** Almeno 10 casate (sotto, le rocche minori più isolate diventano sedi); 2–4 unioni (regno, ducati, leghe) di
   2–4 casate, circa metà o un terzo delle casate indipendenti; 2–4 alleanze fra unioni e casate indipendenti, mai fra
   rivali; nella stessa unione nessuna rivalità. Blasoni [rifatti su richiesta dell'utente dopo il collaudo]: un metallo
   e un colore (regola araldica), una di 40 figure con dettagli interni (animali, mare, forgia, commerci, campi, boschi,
   armi, chiesa, corone, teschi…) e una disposizione (sola, bordura, capo con tre figure piccole, partito, troncato,
   inquartato, trinciato «dell'uno nell'altro», tre figure, fascia o scaglione fra tre figure). Le figure vengono dalla
   **vocazione** della casata (di che cosa vive: mare, miniere e forge, commerci, campi, boschi, guerra; dal paesaggio
   attorno alla sede, dalle città vicine e dalle rivalità, si legge nella scheda) e dal suo carattere; i comuni hanno
   figure di mercato e di mura, gli ordini quelle del loro nome o della fede. Diversi per casata, campo diverso fra vicine. Signori con nome e titolo
   (re, duca, signore). Territorio per **costo di viaggio** (stessi costi del viaggio sulla Carta, `js/mondo/viaggio.js`)
   fino a un raggio per classe (`FAZIONI.raggio`). Diario: dove sei, il tuo signore, unioni, indipendenti, alleanze,
   scheda di ogni casata (arme, signore, carattere, rocche, unione, alleate, rivali, stima). Verifica: `node
   tools/verifica_fazioni.js` (30 semi).
2. **Colori, stemmi e stendardi** (tranche B di `docs/GRAFICA_3D.md`). Lo stemma di ventura si sceglie all'investitura
   fra 3 proposte [deciso dall'utente, 30/11/2026]. **Fatto, da provare.** Colori del cavaliere e del cavallo (dettagli in
   `docs/GRAFICA_3D.md`, tranche B). Stendardi (`rocca3d.js`, `creaStendardi`): vessillo quadrato su un'asta sul mastio
   di ogni rocca e drappo con coda di rondine sopra le porte di rocca e borgo, nei colori della casata padrona; tele e
   materiali uno per casata. Stoffa morbida (5/12/2026, vedi `docs/GRAFICA_3D.md`, «Stendardi»). Città: con il passo 4; monasteri: vessillo dell'ordine su un'asta accanto
   alla porta (dopo il collaudo).
3. **Effetti del giuramento** (§3). Rischio in terra nemica [deciso dall'utente, 30/11/2026]: con le insegne del proprio
   signore nelle terre di una casata rivale, incontri ostili più frequenti (pattuglie, cavalieri che sfidano o
   attaccano, per strada e nella Scena) e porte dei borghi chiuse; senza insegne si entra e il rischio cala, ma si può
   essere riconosciuti (più facile con reputazione molto bassa o molto alta presso quella casata, o dopo averla
   combattuta): scontro o fuga. Di ventura: ostili solo i nemici del committente, finché dura il contratto. Terre di
   nessuno: i rischi di sempre. G3 fissa frequenze e contesto; i contenuti degli incontri li scrive la sessione Missioni.
   **Fatto, da provare.** Al palazzo di ogni rocca: giurare alla sua casata (se accetta: `puoGiurare`, soglia d'Onore
   per carattere, stima ≥ −1, mai chi l'ha tradita; incostante = 2+ giuramenti sciolti in 300 giorni (una Luce del calendario di prima): soglia +1 per
   ognuno oltre il primo, prova doppia) o congedarsi (stima −1, si torna di ventura scegliendo lo stemma); passare a
   una rivale del signore è tradimento (Onore −3, stima −3 con la tradita e −2 con la sua unione e i suoi alleati).
   Prova di un Diario (nessuna per il giuramento dell'investitura); poi letto al castello (da Vespri) e cerusico
   gratis nelle rocche della casata e della sua unione, paga di 5 oro a ogni Diario (`GIURAMENTO`). La stalla resta a
   pagamento (deciso dall'utente: con i covi, G5). Insegne: si tolgono e rimettono dal diario (Zaino, 10 minuti).
   Borghi delle casate rivali del signore: con le insegne le guardie respingono fuori dalla porta; senza, a ogni
   ingresso una probabilità di essere riconosciuti (`RISCHIO`: 12% + 6% per punto di stima, in più o in meno, fino al
   60%). Riconosciuti [deciso dall'utente dopo il collaudo]: le guardie ti fermano e scegli: combattere (un soldato di
   casata; vinto, resti dentro e la casata ti stima −2; perso, fuori e −1), fuggire (55%, con fatica; altrimenti
   ti prendono e si combatte) o arrenderti (fuori, −1, multa di 5 oro). Di ventura (dopo il collaudo): ostili le
   rivali dei committenti degli incarichi aperti, finché l'incarico è aperto; porte aperte, rischio come senza insegne
   (`rischioTerra(…, committenti)`, `ctx.fazione.committente`). Perdono del tradimento [deciso dall'utente dopo il
   collaudo]: la tradita riprende solo chi ha Onore ≥ +3 e stima presso di lei ≥ +3, riguadagnata con nuove gesta in
   suo favore (`GIURAMENTO.perdono`). Contesto per eventi e incarichi in `ctx.fazione` (`casata`,
   `signore`, `insegne`, `terraNemica`, `moltiplicatoreOstili` ×3 con le insegne e ×1,5 senza, `riconoscimento`,
   `porteChiuse`): gli incontri ostili li scrive la sessione Missioni. Verifica delle regole in
   `tools/verifica_fazioni.js`.
4. **Città libere e ordini religiosi** (fazioni senza territorio). Affiliazione insieme al giuramento [deciso
   dall'utente, 30/11/2026]: a un ordine sempre; a una città libera solo se non è nemica del proprio signore.
   **Fatto, da provare.** Ogni città (2–4) è un comune con stemma e stima (`citta.<id>`), in lite o in pace (metà e
   metà) con la casata nelle cui terre sta: è nemica del signore se è in lite con lui o con la sua unione. I monasteri
   (4–6) formano 1 ordine (fino a 4 monasteri) o 2 (divisi lungo l'asse più lungo della Carta), con stemma e stima
   (`ordine.<n>`). Ci si affilia al palazzo della città o nella chiesa di un monastero (`puoAffiliarsi`: ordine con
   Onore ≥ 0, città non nemica del signore, stima ≥ −1); affiliati: letto da Vespri (palazzo della città, foresteria) e
   cure gratis (guaritore, infermeria); ci si può ritirare senza conseguenze; giurando a un nemico di una città, la città
   ti cancella. Diario Casate: «Città libere» e «Ordini religiosi». Stendardi del comune sulle città.
5. **Carta politica** (tinte, bordi delle unioni, legenda), dopo la fine di G2. **Fatto, da provare.** Pulsante «Carta
   politica» e tasto P sulla Carta (anche in Storia): tinta leggera di ogni casata (il colore, non il metallo, del suo
   stemma), filo scuro fra casate, bordo rosso scuro attorno alle unioni, terre di nessuno senza colore; sotto la
   nebbia, quindi in Storia si vede solo ciò che il cavaliere conosce. Legenda: casate con tinta e stemma, unioni,
   alleanze, città e ordini. Costo (headless, 1920×1080, vista intera): ridisegno 3,2–3,8 ms senza e 3,4–3,6 ms con
   (Libera), 48 ms in entrambi i casi in Storia (lo domina la nebbia); immagine e tracciati si fanno una volta per
   Carta. La minimappa resta senza colori politici [confermato dall'utente dopo il collaudo].

**Conoscenza politica** [deciso dall'utente dopo il collaudo]. Di chi sono le terre non si scopre «a vista»: la vista
dalle alture toglie la nebbia fisica (rilievo, biomi), non quella politica. Si sa all'inizio tutto il territorio della
casata da cui si parte; poi lo si viene a sapere entrando in un borgo o in una rocca (4 km attorno), dalle persone per
strada (una battuta: «sei nelle terre della…»), dal pastore nella capanna, a ogni porta di villaggio, borgo o monastero
(2,5 km), e da un assalto (1,5 km). Gli assalti in terra nemica arrivano anche se non sai di esserci. Delle casate si
conosce il nome se se ne conoscono le terre, se è il signore, una rivale o alleata della casata di partenza o del
signore, o se ti conosce (stima diversa da 0); città e ordini quando ci si entra o ti conoscono. Diario e legenda della
Carta politica mostrano solo ciò che si sa; sulla Carta politica le terre di cui non sai sono velate di grigio. Dati in
`Conoscenza` (`js/news.js`: griglia a celle della Carta e nomi noti, nel salvataggio); in Libera si sa tutto. Nessuna
affiliazione ai briganti per ora: restano a sé [deciso dall'utente].

## 1. Chi c'è nel mondo

- **Casate** — una per castello maggiore o per gruppo di castelli: la sede (castello di classe più alta)
  e 0–2 castelli vassalli. Proposta: **10–16 casate** sui ~28 castelli di un mondo. Ogni casata ha nome,
  blasone (due colori e una figura, generati), signore, carattere (ambiziosa, prudente, pia, avida,
  crudele…) e una **forza** astratta (uomini d'arme) e **ricchezza**.
- **Unioni** — 2–4 per mondo: più casate sotto una casata capo (regno, ducato, lega). Danno influenza su
  un territorio largo e obblighi tra i membri (una guerra a un membro chiama gli altri). Alcune casate
  restano **indipendenti**.
- **Alleanze** — patti tra casate o unioni, anche di unioni diverse; si fanno e si rompono.
- **Altre fazioni**, senza territorio a colori ma con reputazione: ordini religiosi (monasteri), città
  libere (comuni, mercanti), briganti (accampamenti). Nomi secondo le aree culturali del GDD §2.

## 2. Territori sulla Carta

- **Influenza per distanza di viaggio**, non a cerchi: da ogni castello si espande lungo il costo di
  viaggio (strade veloci, creste e fiumi senza ponte lenti), fino a un raggio che cresce con la classe
  del castello e la forza della casata. Una cella va alla casata con influenza maggiore.
- **Terre di nessuno**: dove nessuna influenza supera la soglia (lontano dai castelli, dietro le creste,
  paludi, alte valli) la cella resta libera. Lì briganti, eremiti, rovine; nessuna legge, nessun pedaggio.
- **Confini naturali**: un valico o un ponte presidiato appartiene a chi ha la torre di sentinella.
- **Sulla Carta**: tinta leggera del colore della casata, bordo più marcato per l'unione, terre di nessuno
  senza colore; legenda con casate, unioni e alleanze. Calcolo leggero (~10.800 celle, una ricerca a più
  sorgenti): si rifà a ogni cambio di confine.
- **Ciò che si sa**: la Carta politica mostra la **versione che conosce il cavaliere**, aggiornata dalle
  notizie (`docs/NEWS_SYSTEM.md`): un castello caduto lontano resta del vecchio colore finché la voce non
  arriva. (G4; in G3 la Carta politica è esatta.)
- Nelle Scene: stendardi del colore della casata su rocca e porta del borgo.

### Conoscenza progressiva delle casate [segnalazione dell'utente, 08/12/2026]

All'inizio della Storia il garzone conosce solo la casata della rocca di partenza (ristretto il 12/12/2026): del
sovrano sa il nome dall'unione («Regno di …», «sotto un sovrano che conosci solo di nome»), dei legami solo voci senza
nomi né numeri («si dice che abbia amici oltre i monti»). All'investitura, e a ogni giuramento, si aggiungono il signore,
il suo sovrano e le sue alleate dirette (`casateIniziali`, `casateDelGiuramento` in `fazioni.js`). Le altre si vengono a sapere: terre visitate, persone incontrate,
notizie e voci che le nominano, incarichi, il Libro (`Conoscenza.conosci`, salvata con la partita). Nel diario, nella
pagina «Chi è chi» e nelle schede al passaggio del mouse compaiono solo le casate note; un legame verso una casata
ignota si scrive senza nome («in guerra contro una casata d'oltre confine», «legata a un'unione di cui non sai nulla»,
«e 2 casate di cui non sai nulla»: `legamiCasata`, `elencoNoti`). Le voci dei nomi (`vociNomi` in `main.js`) hanno
`noto()`: un nome ignoto non ha scheda. Le Storie salvate con la regola di prima (`Conoscenza.regolaCasate` < 2) tornano a questa al caricamento: restano stime
e affiliazioni e le terre viste, tranne per il garzone ancora nella Veglia, che riparte da ciò che sa il primo giorno.
`verifica_fazioni.js` (30 semi): all'inizio 1 casata nota e nessun legame; dopo l'investitura mai tutte; i legami
scritti dopo 300 giorni di cronaca non nominano casate ignote.

### Soprannomi delle casate [richiesta dell'utente, 04/12/2026]

Ogni casata si chiama dalla sua sede (07/12/2026: «Casata di Elmkeep»; i mondi di prima tengono il nome di famiglia,
«Mallistor») e riceve un soprannome italiano: «Quelli di Elmkeep, detti della Borsa Verde» («Mallistor, detti del Cervo Bianco»)
(`assegnaSoprannomi` in `fazioni.js`, lessico `LESSICO` e `AGGETTIVI`).
- **Forme**:
  - figura + colore dello smalto della figura («del Cervo Bianco», «del Grifone Vermiglio»);
  - figura + metallo («della Bilancia d'Oro»);
  - figura + numero, solo «Tre» e solo se lo stemma ne mostra tre («delle Tre Querce»);
  - figura + epiteto («del Leone Rampante», «dell'Aquila dalle Ali Spiegate»);
  - cielo per stella, sole e luna, verso il punto della Carta dove sta la sede («della Stella del Nord»);
  - terra, dalla vocazione («dell'Alta Valle», «della Via del Sale»): niente cose contate né oggetti, che si
    leggerebbero come figure.
- **La figura è quella che si vede** (segnalazione dell'utente, 07/12/2026; `figuraMostrata`): con fascia e scaglione
  le tre figure minori (la figura principale lì non è disegnata), con «tre» la figura al plurale; sui partiti la figura
  è divisa fra due smalti e il soprannome non ne dice il colore. Controllo indipendente `coerenzaStemma`: lo stemma
  disegna la figura nominata, il soprannome non nomina figure che non ci sono, il numero e lo smalto tornano.
- **Una sola fonte**: diario, legenda della Carta, vessilli e stendardi delle Scene, sopravveste, scudo e gualdrappa del
  cavaliere, carrozze leggono il blasone delle casate in gioco (`stratiBlasone` per tutti i disegni). `verifica_fazioni.js`
  controlla su 30 semi che casate generate, rilette da un mondo salvato (anche di prima dei soprannomi) e vista viva
  della cronaca abbiano per ogni casata lo stesso blasone, la stessa chiave, lo stesso soprannome e le stesse rocche.
- La forma si sceglie a caso, pesata, fra quelle che la casata può avere. Il soprannome è univoco nel mondo e
  deterministico dal seme: i salvataggi di prima lo ricalcolano uguale. Città e ordini restano come sono.
- **Grammatica**: la preposizione articolata segue la prima parola (del, dello, dell', della, dei, degli, delle);
  gli aggettivi si accordano in genere e numero. `verifica_fazioni.js` lo controlla su 30 semi con un controllo scritto
  a parte (`grammaticaSoprannome`), insieme all'unicità.
- **Dove si vede**: legenda della Carta politica («Casata del Cervo Bianco»), elenco e scheda delle casate nel diario
  («Mallistor, detti del Cervo Bianco»).

## 3. Fedeltà o ventura

La scelta si fa **quando si vuole e quante volte si vuole** [deciso con l'utente, novembre 2026]. La prima
occasione è l'investitura: il signore che arma il garzone chiede il giuramento, che si può accettare o
rifiutare (si parte libero). Poi, in qualunque momento della partita e senza limite di volte: giurare a una
casata che ti accetti, sciogliersi, tornare di ventura, giurare a un'altra. Il ritorno a una casata lasciata
in pace è possibile; a una casata tradita solo dopo una grande impresa.

Cambiare non è mai gratis, ma non è mai vietato [proposta]:
- **Prova del nuovo signore**: dopo un giuramento i vantaggi pieni (alloggio gratis, incarichi di fiducia,
  promozioni) arrivano dopo un periodo di servizio (~un Diario) o subito con un'impresa per la casata.
- **Fama di incostante**: ogni giuramento sciolto conta. Con 2–3 cambi in poco tempo (300 giorni) le casate
  d'onore alzano la soglia per accettarti e la prova si allunga; la fama cala col tempo passato fedeli.
- Il **rango della via del vessillo** si conserva cambiando casata (sei Capitano, ma non della nuova casata
  finché non te lo riconosce); la reputazione resta per casata.
- **Una sola casata alla volta**. Le fazioni senza territorio (ordini, città libere, briganti) hanno
  reputazione propria; se ci si possa anche affiliare, e con quali incompatibilità, è da decidere.

| | **Giurato** (vassallo di una casata) | **Di ventura** (libero, mercenario) |
|---|---|---|
| Lavoro | incarichi della casata e dei suoi alleati | contratti con chiunque, a termine |
| Paga | modesta e regolare, poi un feudo minore (covo) | più alta, solo per contratto |
| Castelli | alloggio, cure e stalla gratis nei castelli della casata e dell'unione | si paga; le corti ricevono solo con reputazione |
| Strade | niente pedaggi nel territorio, protezione | pedaggi ovunque |
| Obblighi | **chiamata alle armi** quando la casata è in guerra; non si serve un nemico | nessuno oltre il contratto in corso |
| Nemici | i nemici della casata sono i tuoi | il nemico del committente, finché dura il contratto |
| Ruolo | al servizio → della casata → **Capitano della casata** → Campione della casata | di ventura → **Capitano di ventura** → Condottiero → Campione |
| Onore | si guadagna rispettando gli obblighi | il contratto è affare: rispettarlo non dà Onore, romperlo lo toglie |

**Onore** (−5…+5, `Knight.onore`) [numeri DA BILANCIARE]:
- rispondere a una chiamata alle armi: +1 (una volta per guerra); rifiutarla: −1 e reputazione −;
- **congedarsi** in pace, con il permesso del signore: 0 (piccolo calo di reputazione con la casata);
- **sciogliersi da un signore fellone** (la casata ha commesso un atto infame, notizia nota): 0 o +1;
- **tradire** (lasciare durante una guerra, passare al nemico, consegnare un castello): **−3**; la casata
  tradita e i suoi alleati diventano ostili a lungo (si recupera solo con una grande impresa); il nuovo
  signore premia (oro, rango, feudo); la notizia si propaga e cambia l'accoglienza dove arriva;
- rompere un contratto di ventura a metà: −1; cambiare committente tra un contratto e l'altro: 0.
- Le casate con Onore alto non accettano il giuramento di chi ha Onore basso (soglia per casata secondo il
  carattere); le casate crudeli o avide sì, e pagano bene il lavoro sporco.

### Da escogitare in G3: entrare nei borghi nemici [idea dell'utente, 30/11/2026]

L'Onore e la reputazione presso una casata possono chiudere le porte dei borghi nemici; e chi appartiene a una fazione
non entra in un borgo nemico **con i colori che lo fanno riconoscere** (sopravveste, scudo, gualdrappa). Togliendoli
(senza insegne, vestito da lavoratore) potrebbe entrare comunque, e lavorare a giornata o raccogliere voci. Meccanica da
definire con G3 (colori e stemmi, tranche B degli abiti in `docs/GRAFICA_3D.md`): chi riconosce chi, rischio di essere
scoperti, conseguenze. I lavori a giornata ci sono già per tutti i livelli, senza calo di stima (`docs/EARLY_GAME.md`
§7, passo 5b).

## 4. Il mondo si muove da solo

**G4, prima parte (dicembre 2026): logica in `js/mondo/cronaca.js`, verificata in Node, senza interfaccia** finché
l'utente non chiude il collaudo di G3. Numeri tutti in `CRONACA` e tutti **[DA BILANCIARE]**.

- **Simulazione astratta**, senza eserciti che camminano: per casata forza (le rocche per classe, per la ricchezza, meno
  la stanchezza), ricchezza, stanchezza di guerra, ambizione (dal carattere), signore con età, erede, matrimonio;
  relazioni −100…+100 fra casate (di partenza da G3: rivali −60, amiche +40, stessa unione +75) che tornano piano verso
  la loro natura. Gli scontri si risolvono a tiri pesati sulla forza delle due parti (con unione e alleati).
- **Deterministica** dal seme e dal calendario (giorno 0 = inizio del calendario ufficiale): lo stesso mondo allo
  stesso giorno ha la stessa storia; lo stato è JSON (si salva così com'è; ripreso a metà, la storia non cambia).
- **Due cadenze**: giro minore ogni 5 giorni (razzie e battaglie nelle guerre, scaramucce fra chi si odia, morti,
  nascite, matrimoni) e giro maggiore a ogni Diario (relazioni, guerre dichiarate e concluse, assedi, alleanze fatte e
  rotte, ribellioni, carestie). I borghi che cambiano casata spostano il territorio: ogni cella segue la sua rocca
  (`roccheDelleCelle` in `fazioni.js`, stessa regola di G3).
- **Guerre a fasi**: dichiarazione (a una confinante odiata, se la forza lo permette), razzie, assedio di una rocca di
  confine (fino a 3 Diari: presa o respinto), battaglie; fine per stanchezza (resa) o per scelta dopo almeno 4 Diari
  (pace); poi tregua di 200 giorni. Gli alleati entrano in guerra se vogliono, l'unione sempre.
- **Famiglie**: i signori invecchiano e muoiono (malattia, battaglia); succede il figlio (o un reggente, se bambino) o
  un cugino; senza nessuno la casata finisce e le sue rocche vanno alle vicine (per legami, forza e distanza). Un'unione
  senza capo si scioglie.
- **Freni** (§5): stanchezza di guerra, tregue, ribellioni nei borghi presi da poco (più facili per chi si è allargato
  troppo), coalizione dei vicini contro chi ha 1,6 volte e 2 in più le rocche di partenza (che smette anche di
  attaccare), l'ultima rocca di una casata che cade solo a chi è 4 volte più forte (e non già troppo grande) e finché restano molte casate;
  chi è già troppo grande non eredita le rocche di una casata estinta.
- **Fatti**: ogni giro ritorna i fatti nuovi, che diventano notizie. Formato concordato con la sessione delle notizie:
  `{ id, tipo, giorno, luogo: { tipo, id, nome, x, z }, casate: [chi agisce, …], peso: 1 locale | 2 regionale | 3
  grande, esito, dati, testo }`. Tipi: `guerra.dichiarata`, `guerra.finita`, `razzia`, `scaramuccia`, `battaglia`,
  `assedio.iniziato`, `assedio.finito`, `borgo.preso`, `ribellione`, `alleanza.fatta`, `alleanza.rotta`,
  `unione.sciolta`, `matrimonio`, `erede` (nascita o successione), `morte`, `casata.estinta`, `carestia`.
- **Verifica**: `node tools/verifica_cronaca.js` (30 semi × 10 periodi di 300 giorni): casate vive almeno 60%, nessuna
  oltre il 40% delle terre né oltre 2,3 volte la quota della più grande all'inizio (almeno 25%), né oltre 3 volte le rocche
  di partenza (almeno 5), guerre che finiscono (mai oltre 900 giorni), mappa che cambia (almeno 3% in 10 periodi) ma non
  oltre il 25% in un periodo, al massimo 25 fatti per Diario, storia identica dopo la ripresa da JSON.
- **Calendario B** (4/12/2026, `docs/GDD.md` §3): la Luce dura 50 giorni ed è un anno di vita anche per i signori
  (`CRONACA.anno` 300 → 50): a parità di giorni muoiono ~5 volte più spesso. Ritarati per tenere il mondo stabile:
  matrimonio 0,25 → 0,12, cugino 0,6 → 0,8, disgelo dopo un signore nuovo 10 → 3, crisi di successione 0,3 → 0,1; soglie
  della verifica come sopra (prima: doppio della quota, almeno 4 rocche). Su 30 semi: estinzioni 72 (prima 50), morti di
  signori 888 (180), eredi 1.479 (293); guerre, assedi, borghi presi e ribellioni come prima. Le guerre, le tregue, le
  ribellioni e la fama di incostante restano in giorni (300 giorni = sei Luci).
- **Nel gioco (G4, parte visibile, dicembre 2026)**: il ponte è in `main.js` (sezione «Il mondo che si muove»).
  - La cronaca comincia con il calendario ufficiale (Storia: alla fine della Veglia; Libera: subito, senza vincoli di
    porte, prezzi e guardie); va avanti un giro alla volta, al massimo uno per fotogramma, e la vista si rifà nel
    fotogramma dopo (giro ≤ 2 ms, vista ≤ 1 ms in Node; nessun costo negli altri fotogrammi). Stato nel salvataggio
    (`Save.statoCronaca`, `blob.cronaca`).
  - `vistaCronaca(f, stato, carta)` in `cronaca.js`: le casate come sono oggi, con la stessa interfaccia di
    `generaCasate` (rocche, territorio, signori, unioni, alleanze; rivali da guerre e relazioni sotto −40, amiche sopra
    +25) più `guerre`, `inGuerra`, `assedioDi`, `vive`. Al giorno 0 è identica a G3 (verificato). Stendardi, Carta
    politica, porte e rischio la leggono senza cambiare: gli stendardi cambiano al blocco successivo.
  - Ogni fatto va a `News.fatto` con il Passo del calendario di gioco; la lettura nei luoghi è della parte delle notizie.
    In Storia le terre di una rocca che cambia padrone tornano «di cui non sai» finché non lo si viene a sapere di persona
    o per notizia certa (`sappiFatto`, punto d'aggancio per le notizie).
  - Guerre: nelle terre in guerra, per chi vi è nemico, gli eventi in terra nemica ×1,5; entrando, un avviso una volta
    per guerra. Assedio: porte chiuse a tutti (Storia); fuori dalle mura, verso chi assedia, due accampamenti di soldati
    (le tende dei luoghi di passo, nessun modello nuovo), costruiti con il blocco.
  - Il cavaliere pesa: `aiutaInGuerra(stato, casata, punti)` in `cronaca.js` (in `main.js` lo stesso nome, con la stima)
    ricorda per un Diario che il cavaliere ha combattuto per una parte; ogni punto vale +10% di forza a quel lato in
    battaglie e assedi, fino a +35% [DA BILANCIARE]. La casata aiutata +2 di stima, il capo dell'altra parte −1. Verifica:
    aiutando sempre una parte, le battaglie che vince salgono di pochi punti (controllo in `verifica_cronaca.js`, al
    massimo +15). Lo chiamano gli incarichi delle fasi della guerra (parte delle notizie e degli incarichi).
  - La stima torna verso 0 col tempo (`stimaNelTempo`): ogni voce ricorda giorno e valore dell'ultimo cambio; la casata
    tradita non dimentica.
  - Da fare: incarichi dalle fasi della guerra (Missioni), messaggi consegnati e tradimenti che pesano sugli esiti.
- Rinviato: la magia resta fuori per ora [deciso dall'utente].

## 4b. Reputazione

**G4, prima parte: regole in `js/mondo/fazioni.js` (`REPUTAZIONE`, `gradoDi`, `stimaNelTempo`), numeri [DA
BILANCIARE].** La reputazione è la stima di G3 (`Knight.repDi`, −5…+5, una per casata, città e ordine): nessuna seconda
scala. Gradi e porte:

| Stima | Grado | Prezzi | Contratti (rischio max) | Corte | Guardie |
|---|---|---|---|---|---|
| −5 | nemico giurato (taglia di 40 oro) | non vende | nessuno | chiusa | arrestano |
| −4 | nemico giurato | non vende | nessuno | chiusa | arrestano |
| −3 | ostile | ×1,4 | 3 | chiusa | cacciano |
| −2 | ostile | ×1,25 | 3 | anticamera | sorvegliano |
| −1 | diffidente | ×1,1 | 3 | anticamera | sorvegliano |
| 0 | sconosciuto | ×1 | 4 | udienza | normali |
| +1, +2 | stimato | ×0,95, ×0,9 | 4 | udienza | normali |
| +3, +4 | amico | ×0,85, ×0,8 | 5 | ospite | salutano |
| +5 | campione | ×0,75 | 5 | ospite | salutano |

- Quanto muove la stima (riferimento per incarichi ed eventi): incarico compiuto +1 (rischio 4–5: +2), fallito o
  abbandonato −1; combattere per la fazione in una sua guerra +2; battere i suoi soldati −1 (−2 alla porta); lavorare
  per una sua rivale −1 quando lo viene a sapere; tradimento −3 (e −2 ai suoi alleati); un dono di 30 oro +1 (una volta
  per Diario); tradire il committente (vendere il suo messaggio alla rivale) −3, come un tradimento. La sessione degli
  incarichi allinea i suoi premi a questa scala dopo l'approvazione dei gradi. Con +1 a incarico la risalita dopo un
  tradimento (−3 → +3) chiede circa 6 incarichi per la casata tradita, meno con le guerre combattute per lei (+2).
- Nel gioco (G4, parte visibile): il grado e le sue porte nella scheda della casata (diario); prezzi di botteghe e stalle
  secondo la fazione del luogo (a −4 e −5 non vendono; si vende al contrario: chi ti stima paga di più); corte del palazzo
  (chiusa: non si entra; anticamera: non si giura; ospite: letto gratis); guardie alla porta delle rocche (salutano,
  sorvegliano, cacciano, arrestano: combattere, fuggire o arrendersi); a −5 la taglia, riconosciuti anche senza insegne.
  I contratti per grado li applica la parte degli incarichi (`Incarichi.offribile`, `ctx.contratti`). Tabella dei
  contratti decisa il 04/12/2026: chi comincia ha quasi tutto; dopo un tradimento solo lavori fino al rischio 3, e la
  risalita (verificata in `tools/verifica_incarichi.js`) passa anche per doni e guerre.
- Col tempo, senza fatti con la fazione, la stima torna verso 0: un punto ogni 150 giorni, l'odio ogni 300; la casata
  tradita non dimentica (sotto 0 non risale da sola). La risalita dopo un tradimento è lenta così com'è: solo nuove
  gesta per quella casata fino a +3, con Onore +3, riaprono il giuramento [approvato dall'utente].

## 5. Cosa rischia questo sistema

- [Certo] Una simulazione che il giocatore non vede è lavoro sprecato: tutto deve arrivare come notizia,
  incarico, colore sulla Carta o stendardo nella Scena.
- [Probabile] Mondi che degenerano: una casata che conquista tutto, o pace eterna. Servono freni
  (stanchezza di guerra, ribellioni nei castelli appena presi, carestie) e una verifica automatica sui
  30 semi che simuli 2–3 Luci senza giocatore.
- [Probabile] Il ritardo delle notizie sulla Carta politica è il pezzo più costoso: si fa in G4, dopo che
  quello esatto di G3 è provato.

## 6. Ordine di lavoro proposto

- **G3 — Casate e territori statici**: generazione per seme di casate, unioni, alleanze, nomi e blasoni;
  territori e terre di nessuno sulla Carta; stendardi; reputazione per casata; giuramento all'investitura
  e più tardi, congedo e tradimento con i loro effetti sull'Onore.
- **G4 — Mondo che si muove**: i due giri, guerre a fasi, notizie che si propagano, Carta politica
  conosciuta (in ritardo), incarichi e contratti generati dalle guerre e dai luoghi.

## Da decidere

- ~~Numero di casate e unioni per mondo~~: almeno 10 casate, 2–4 unioni (deciso il 30/11/2026, G3 passo 1).
- Nomi dei ranghi nelle due vie dopo Cavaliere Errante (`docs/EARLY_GAME.md` §2).
- ~~Se un tradimento possa mai essere perdonato~~: sì, con Onore e stima alti da nuove gesta per quella casata.
- ~~Affiliazione a ordini e città insieme al giuramento~~: deciso il 30/11/2026 (G3 passo 4); briganti: nessuna affiliazione per ora.
- Durata della prova e soglie della fama di incostante.
- File nuovo per la generazione e la simulazione (proposta: `js/mondo/fazioni.js`, senza grafica né DOM).
