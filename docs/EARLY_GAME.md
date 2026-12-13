# Knight Dawn — Inizio gioco, ranghi e mercato

> Documento di design dell'**apertura** (Età della Veglia) e dei sistemi che la
> sorreggono: ranghi del cavaliere, azioni/missioni iniziali, mercato/economia.
> Vincolato alle scelte già prese nel `GDD.md` (§2 *Il cavaliere*, §3 *Tempo e
> calendario → Età della Veglia*, §3 *Interazione con luoghi*).
> Le sezioni marcate [DA BILANCIARE] contengono numeri provvisori.

---

## 1. Da dove si parte: il garzone di stalla

Il cavaliere **non nasce cavaliere**. La partita inizia nell'**Età della Veglia**
(prologo "fuori dalla storia", GDD §3): il protagonista è un **giovane garzone
di stalla** al servizio di un castello di fazione, **senza equipaggiamento, senza
cavallo, con pochi spiccioli**.

- Vive e lavora *dentro* il castello: è il suo hub iniziale (Carta del cronista).
- Con piccole azioni guadagna i primi oro → compra un ronzino e l'attrezzatura
  povera → si fa notare → si qualifica all'**investitura**.
- L'investitura è l'**evento di soglia** che chiude la Veglia: da quel Passo parte
  il conteggio ufficiale (*Prima Era · Prima Luce · Primavera · Diario 1 · Passo 1*)
  e il cavaliere diventa **Errante**, libero sulla mappa.

Questo riconcilia le scelte del GDD: la Veglia *era* descritta come "ambientamento
e addestramento, non registrato dai cronisti" — la fase del garzone **è** quel
contenuto, e funge anche da tutorial (viaggio, dialogo, primo combattimento).

### Stato iniziale del cavaliere (obiettivo per `Knight.init`)

Quando si costruirà la Veglia, lo stato di partenza dovrà essere:

- **Titolo:** `Garzone` (non più `Cavaliere Errante`).
- **Equipaggiamento:** nessuno (o al più un attrezzo da stalla improvvisato).
- **Cavallo:** nessuno (a piedi: viaggio lento, raggio d'azione ridotto).
- **Oro:** pochissimo [DA BILANCIARE, es. 2–3].
- **Attributi:** Forza/Volontà/Salute pieni; Onore 0. Nessuna classe (GDD §2).

> Il nome è scelto in creazione (editabile + casuale). Il **titolo** non si sceglie
> mai: parte da `Garzone`, sale di rango e più avanti diventa emergente (GDD §2).

---

## 2. Ranghi del cavaliere

I "livelli" sono **ranghi sociali**, non livelli RPG con punti-stat (coerente col
GDD §2: *"nessuna classe, nessun albero abilità"*). Un rango fa avanzare soprattutto
**accesso e opportunità**; i bonus passivi sono **modesti** (l'ascesa è sociale,
non power-creep). Riempie il `[TBD] Sistema di progressione` del GDD §2.

**Livello e ruolo** [deciso con l'utente, 28/11/2026: nomi comprensibili, «Bannerale» tolto perché in italiano non si
capisce]. Due cose distinte: il **livello** dice quanto il cavaliere ha vissuto e viene dall'**Esperienza**; il **ruolo**
dice a chi serve e viene dalla via scelta all'investitura (`docs/FACTIONS.md` §3). Nel gioco si leggono insieme:
«Rodrick, Cavaliere Maestro, Capitano della casata Corvin»; «Rodrick, Cavaliere Esperto, Capitano di ventura».
[Nomi dei livelli rivisti con l'utente il 2/12/2026: sette ranghi, `RANGHI` in `js/knight.js`; i salvataggi di prima
leggono «ventura» come Cavaliere Esperto e «campione» come Cavaliere Veterano.]

| Livello (Esperienza) | Fase | Ruolo, via giurata | Ruolo, via della ventura | Sblocca |
|---|---|---|---|---|
| **Garzone** | Veglia | — | — | lavori umili, mercato base, primo ronzino |
| **Scudiero** | Veglia | — | — | maestro d'armi, prime armi vere, piccole missioni fuori porta |
| **Cavaliere Errante** | investitura | Cavaliere al servizio di una casata | Cavaliere di ventura | libertà sulla mappa, contratti, 1° compagno |
| **Cavaliere Esperto** | inizio | Cavaliere della casata | Capitano di ventura | corti minori, 1° covo |
| **Cavaliere Maestro** | metà | Capitano della casata (stendardo, comanda uomini) | Condottiero | più compagni, contratti grandi |
| **Cavaliere Veterano** | avanzata | Campione della casata | Campione | corti maggiori, contratti d'élite |
| **Cavaliere Leggenda** | fine | Leggenda | Leggenda | i racconti precedono il cavaliere (S8) |

Il ruolo sale con la reputazione presso chi si serve e con le nomine (evento narrativo), ma non supera il livello di una
colonna: un Cavaliere Errante non diventa Capitano. Cambiando via si cambia colonna allo stesso gradino, se la nuova
casata o il nuovo committente lo riconoscono.

**Esperienza** [deciso con l'utente, 28/11/2026]: caratteristica che cresce facendo cose e fa avanzare il livello.
- Si guadagna con **cose diverse**: combattimenti, incarichi, eventi, luoghi scoperti, imprese. **La stessa azione rende
  sempre meno** (il decimo lavoro in stalla quasi niente, il primo orso molto): niente grinding.
- **Cala raramente**, solo per fatti gravi (sconfitta disonorevole, giuramento rotto).
- **Non basta da sola**: ogni livello chiede una soglia di Esperienza **e** un evento (impresa, riconoscimento, nomina).
- **Non dà punti da spendere**: i bonus di livello restano quelli modesti qui sotto.
- Numeri [DA BILANCIARE] con G4 (incarichi): soglie, valori per tipo di azione, calo per ripetizione.

### Come si sale

Avanzamento per **Esperienza + imprese + reputazione**, mai per grinding puro.
La promozione è un **evento narrativo** (riconoscimento, investitura, nomina),
non un pulsante "sali di livello".

### Bonus per rango [DA BILANCIARE]

Volutamente piccoli, per non trasformare i ranghi in power-creep:

- piccolo aumento dei *cap* di attributo (es. +5 a un cap a ogni promozione);
- un **floor di reputazione** con la fazione che ti promuove;
- soprattutto: **porte che si aprono** (vedi colonna "Sblocca").

I ranghi si legano ai sistemi futuri: **Seguito** (S7 — quanti compagni puoi
assoldare), **Covi** (S7 — quando puoi fondarne), **Fazioni** (S5 — quali corti
ti ricevono).

---

## 3. Azioni e missioni del garzone (Veglia)

La Veglia si gioca **di persona nel borgo 3D della rocca di partenza** [rivisto con l'utente,
novembre 2026: la vista top-down del 2D, `js/castle.js`, non c'è più]. Il garzone cammina fino
alla porta di un edificio (stalla, taverna, armeria o fabbro, loggia del mercato, cappella,
palazzo del signore, porta del borgo) o fino a una persona; lì si apre la sua **Carta del
cronista** con il compito. **Ogni azione costa la sua durata in minuti di gioco** (GDD §3, tabella
«Azioni di persona») e rende **pochi oro**. Piano di attuazione in §7.

### Lavori al castello — oro sicuro, basso

- **Accudire i cavalli** — strigliare, dar fieno, pulire le stalle. Oltre alla paga,
  *impari a valutare i cavalli*: sblocca l'acquisto di un buon destriero più avanti.
- **Commissioni** — scaricare carri, portare messaggi, attingere acqua.
- **Servire alla taverna / origliare** — paga minima + **notizie** (aggancio col
  sistema News, S6): scopri lavori migliori o pericoli vicini.

### Piccole missioni fuori porta — primo assaggio di viaggio/combattimento

Raggiungibili **a piedi** (lente: rimarcano il bisogno di un cavallo). Nemici
facili per imparare il combattimento (S4):

- scacciare i lupi dall'ovile;
- ritrovare una bestia smarrita;
- consegnare un pacco al villaggio vicino (un ladruncolo lungo la strada).

### Investire ciò che guadagni

- **Maestro d'armi** — spendi oro + tempo per migliorare attributi base e
  **qualificarti all'investitura** (gate dell'evento di soglia).
- **Mercato/armaiolo** — dal coltello da contadino alla lancia, dal cuoio
  borchiato al **ronzino** (vedi §4).

**Arco tipico:** lavori umili → primi oro → ronzino + arma povera → prima missione
fuori porta → riconoscimento → **investitura** (fine Veglia).

---

## 4. Mercato / negozio nei castelli

Ogni **castello principale** ha un mercato, presentato come **scelta nella Carta
del cronista** (pulsante *Mercato* / *Armaiolo*) — non una scena navigabile.
Permette di **comprare e rivendere** equipaggiamento usato.

### Economia — volutamente semplice

Per scelta di design l'economia resta minimale:

- **Prezzi uguali in tutti i castelli.** Nessuna variazione regionale.
- **Niente stagionalità.** I prezzi non cambiano con Stagioni o clima economico.
- **Nessun (o quasi) livello di usura.** Gli oggetti **non** hanno gradi di
  condizione/età: un pezzo ha un **prezzo base unico**.
- **Rivendita a valore fisso.** Rivendendo un oggetto si ottiene una **frazione
  fissa X del prezzo base** — *perché è usato*, non in base a usura o età.
  X è uguale per tutti gli oggetti [DA BILANCIARE, es. ~50%].

In pratica:

```
prezzo_acquisto(oggetto) = oggetto.prezzoBase
prezzo_vendita(oggetto)  = round(X * oggetto.prezzoBase)   // X fisso, es. 0.5
```

### Inventario del negozio

Pescato dal **tipo di castello** e dalla **fazione** (modello a "pescaggi pesati"
del GDD §3). Categorie iniziali: armi, armature, scudi, cavalli, oggetti da viaggio.

### Distinzione dalla fucina del covo

Il mercato **commercia** (compra/vendi). La **fucina** del covo (GDD §3 *Covi*) fa
solo **manutenzione e lieve potenziamento**, non compravendita. Sistemi separati.

---

## 5. Cavallo (montatura)

Il cavallo riguarda **solo il cavaliere POV**. La compagnia (Seguito, GDD §2)
viaggia con lui in astratto: nessun cavallo né logistica per i compagni, che
contribuiscono solo in battaglia o con bonus speciali.

Ogni cavallo ha **due caratteristiche su assi diversi**:

- **Vigore** — riserva di **viaggio**. Cala tile per tile cavalcando (doppio sui
  terreni duri: montagna, palude, neve, ghiaccio). A 0 il cavallo è **stremato**:
  si prosegue a piedi finché non recupera. Si ricarica **abbeverandosi a un fiume**
  (attraversare un tile fiume) o con una **sosta** (accampa → Vigore pieno).
- **Possa** — forza in **battaglia**: bonus al combattimento quando si è in sella
  (dimezzato su terreni chiusi: foresta/palude/montagna; nullo se stremato).

A cavallo (con Vigore) il cavaliere **spende meno Forza** per tile (×0,7): è il
vantaggio di viaggio. A piedi o a cavallo stremato, la Forza si consuma come al
solito.

I **tier sono specializzati**, non una scala lineare — si sceglie tra cavallo da
viaggio e cavallo da guerra [DA BILANCIARE]:

| Cavallo | Prezzo | Vigore | Possa | Vocazione |
|---|---|---|---|---|
| **Ronzino**   | 14 | 20 | 0 | da garzone, povero in tutto |
| **Corsiero**  | 38 | 40 | 1 | gran viaggiatore, poca battaglia |
| **Destriero** | 60 | 28 | 3 | cavallo da guerra, autonomia media |
| **Palafreno** | 46 | 52 | 0 | comodo e di lungo raggio, nullo in mischia |

Si compra/vende al **mercato** (categoria cavalli); comprarne uno nuovo **permuta**
in automatico il precedente. Il garzone si compra il primo ronzino in Veglia
lavorando.

> [TBD] Il cavallo può essere **ferito o perso** in battaglia/eventi (per ora è al
> sicuro). [TBD] La cura dei cavalli in Veglia potrebbe sbloccare l'accesso a
> cavalli migliori.

---

## 6. Aperti / da definire

- [DA BILANCIARE] Valore dell'oro, prezzi base, paghe dei lavori, costo del ronzino.
- [DA BILANCIARE] Frazione di rivendita X.
- [DA BILANCIARE] Bonus esatti per rango e soglie di promozione.
- L'evento di soglia (investitura) è implementato: richiede **rango scudiero**
  (3 sessioni col maestro d'armi), **prima battaglia** (un incarico fuori porta
  vinto/sopravvissuto) e **oro** per armarsi. Numeri [DA BILANCIARE].
- **Fine partita** (3/12/2026, fatto, da provare). Dopo l'investitura, in Storia, a Salute 0 (scontro, fame o
  ferite fuori dallo scontro) compare la pagina «Qui finisce la cronaca»: come, dove (luogo vicino e casata delle
  terre) e quando (data del calendario), rango raggiunto, giorni vissuti, casata servita, incarichi compiuti, Onore e
  qualche riga della cronaca del diario (imprese e ultime righe). Pulsanti «Nuova storia» (seme e nome a caso) e
  «Torna al menu». Nella Veglia si sviene (fame o ferite); in Libera la stessa pagina permette di rialzarsi.
  Prova: `?visita&morte=scontro|fame|ferite` mostra la pagina senza toccare i salvataggi.
  - **Salvataggio e file scaricati:** la partita Storia si cancella e la sua identità (scritta nel salvataggio da
    oggi) entra in un registro del browser (`knightdawn.cimitero`): un file scaricato prima della morte **non si
    ricarica** («è morto: la sua storia è chiusa»). Limiti: i file scaricati prima di questa versione non hanno
    l'identità e si caricano ancora; il registro sta nel browser, quindi un altro browser o la cancellazione dei dati
    del sito lo svuotano. I file restano dell'utente: il gioco non li tocca. Le partite Libere non hanno fine.
  - **Copia di riserva in fase di prova** (decisa il 4/12/2026). Alla morte, prima di chiudere la Storia, si conserva
    l'ultimo salvataggio; dalla pagina di fine partita («Riprendi (prova)») o dal menu d'avvio («Riprendi in prova»)
    si riprende **una volta sola**, dichiarandolo. La partita ripresa riparte con almeno 30 di Salute ed è segnata:
    alla morte successiva nessuna copia. Dopo l'uso la copia sparisce. Gioco definitivo: `RISERVA_DI_PROVA = false`
    in `js/save.js` e la copia non si fa più.
- [TBD] Catalogo oggetti iniziali (armi/armature/cavalli) con prezzo base.
- [TBD] Scelta dell'arco (Missione/Sandbox/Campagna, GDD §2): per ora default
  Sandbox; si aggancia qui quando si affronta S8.

---

## 7. Milestone G1 — Veglia giocabile e menu d'avvio

> Prima milestone di **gioco** (non di grafica), decisa con l'utente a novembre 2026: oggi nel 3D sono
> collegati solo `Knight`, `Calendar` e `Save`; `Events`, `Combat`, `News`, `Items` ed `Enemies` sono
> caricati ma nessuno li usa, e la Carta del cronista è un segnaposto (`main.js`, `apriCronista`).
> Ordine dei sistemi dopo G1 in `docs/GDD.md` §5. I passi aperti di grafica (M7 7–8, M8 5–8) proseguono
> solo quando un passo di gioco li richiede.

**Decisioni dell'utente (novembre 2026):**
1. Un Round di combattimento costa **minuti di gioco**, non un Passo (`docs/COMBAT.md` §2).
2. Il combattimento si gioca in un **riquadro a sé sopra la scena ferma** (`docs/COMBAT.md` §9).
3. Si comincia dalla Veglia, ma resta sempre una **modalità libera** senza storia, per provare la grafica
   e il resto senza ripassare dall'inizio.
4. La **scelta del tipo di partita viene prima della generazione del mondo** (menu d'avvio).
5. **Stagioni ferme**: il mondo resta in Primavera e la data non nomina la stagione (`docs/GDD.md` §2
   *Scoperta*, stagioni).
6. **Salvataggi in file JSON** che il giocatore scarica e ricarica dal menu d'avvio, prima della generazione del
   mondo; il seme di una partita nuova è casuale se non lo si scrive.

**Obiettivo.** Da una partita nuova in modalità Storia si gioca la Veglia dall'inizio all'investitura:
lavori nel borgo per i primi oro, mercato, maestro d'armi, un incarico fuori porta con il primo
combattimento, l'investitura. La modalità Libera parte invece da un cavaliere già fatto, con gli
strumenti di sviluppo.

**Durata della Veglia** [**bersaglio 4–7 giorni di gioco giocando in modo misto, deciso dall'utente l'08/12/2026**: nelle
prime prove l'oro restava fermo per giorni. Misurata con `tools/simula_economia.js` (Node: 5 semi, 100 partite per
profilo, 15 giorni). Le modifiche: paga di ogni lavoro a giornata +1 oro, **3 lezioni** invece di 5, incarichi della
Veglia a 4–8 oro invece di 2–4, svenendo si perde **metà** dell'oro addosso invece di tutto. Risultato: misto al giorno 6
in mediana e 92 % entro il settimo; prudente (letto e pasti in taverna) 7 giorni; risparmiatore (fienile e lavori) 6;
avventuroso (soprattutto incarichi) 9; nessuno prima del quinto. In mezzo: rivista con l'utente il 30/11/2026 a ~2 ore
reali e 10–12 giorni, con più lavori anche fuori dal castello e requisiti più alti (passo 5b). All'origine ~60 minuti;
il testo qui sotto è di allora]: è il tempo reale che il prologo richiede prima che il
garzone diventi Cavaliere Errante e il mondo si apra. Decide quanti lavori servono, quanto pagano e
quanto costano ronzino e armi. Proposta: **~60 minuti reali** (forbice 45–90), cioè ~15–20 azioni e
~5–8 giorni di gioco (le azioni e il sonno fanno saltare il tempo d'un colpo; camminare nel borgo costa
poco). Più corta, il prologo diventa una formalità; più lunga, chi rigioca un mondo nuovo si annoia
(in quel caso c'è la modalità Libera).

### Passi (ciascuno provato nel browser e dal percorso di prova `?seme=570549&prova`)

1. **Menu d'avvio, prima della generazione.** Una schermata HTML all'apertura, prima che il Worker
   generi la Carta:
   - *Continua* (per ogni salvataggio presente): modalità, seme, data di gioco;
   - *Nuova partita — Storia*: Veglia, garzone fuori dalla porta del borgo, a piedi, 2–3 oro;
   - *Nuova partita — Libera*: Cavaliere Errante armato, con oro e cavallo; partenza standard del seme,
     Tavullia o coordinate (`centro`); strumenti di sviluppo attivi (Carta con il clic che porta lì, `T`
     Avanza); nessun evento di storia obbligato;
   - **seme**: casuale (predefinito) o scritto;
   - **due salvataggi automatici separati**, uno per modalità: provare in Libera non cancella la Storia;
   - `F8` riporta al menu invece di ricominciare su un seme a caso;
   - `?prova` salta il menu come oggi (il percorso di prova resta automatico); `?libera` e `?storia`
     saltano il menu e continuano (o cominciano) quella modalità; `?seme=` precompila il seme.
   - In Storia `T` (Avanza) è spento (GDD §3: «solo per i test») e la Carta di sviluppo si guarda senza
     il clic che teletrasporta, finché non arriva la Carta di gioco (G2).
   *Prova:* aprire, scegliere, ricaricare (si torna al menu con *Continua*), passare da una modalità
   all'altra senza perdere l'altra partita.
   **Stato: fatto, da provare dall'utente** (`js/3d/interfaccia.js`, `mostraMenuAvvio`; `save.js`: slot 0 Libera,
   slot 6 Storia, `modalita` nel salvataggio; `main.js`: `sceltaDiAvvio`, `nuovaPartitaDati(modalita)`, `tornaAlMenu`,
   `soloInLibera`). In Storia niente cavallo, `T` e i clic di Carta e minimappa che teletrasportano rispondono
   «solo nella modalità Libera». In Libera: Cavaliere Errante fuori dalla Veglia, spada, cotta e scudo, 60 oro, cavallo
   3D accanto (`Knight.cavallo` resta vuoto finché la milestone Cavallo non corregge `isMounted`, che oggi darebbe lo
   sconto di Forza anche a piedi). Provato in headless: menu, Storia nuova su seme scritto, `T` rifiutato, F8 al menu
   con *Continua*, Libera nuova su seme casuale, ricarica con due *Continua*, ripresa della Storia, `?prova` senza menu;
   nessun errore.
   *Seconda parte (dopo la prima lettura dell'utente):* **file JSON**. Nel menu ogni partita salvata ha «Scarica»
   (file `knightdawn-<modalità>-seme<N>-<data>.json`, la riga del salvataggio così com'è) e «Carica una partita da
   file…» riprende una partita da un file: entra nello slot della sua modalità (con conferma se ce n'è già una) e si
   gioca da lì, anche se il browser non permette localStorage. Un file che non è un salvataggio, o di un'altra versione,
   dà un messaggio e non tocca nulla. In gioco: F8 salva e porta al menu, da lì si scarica. Il campo del seme parte
   vuoto (casuale). Provato in headless: scarica, file non valido rifiutato, caricamento in un browser pulito con
   oro, data e seme identici.
1b. **Nebbia della conoscenza, versione base** [anticipata da G2 su richiesta dell'utente, novembre 2026: a inizio
   Storia minimappa e Carta mostravano tutto il mondo]. **Stato: fatto, da provare dall'utente.** `Conoscenza` in
   `js/news.js` (griglia del mondo a celle di 100 m: ignoto, intravisto, percorso; nel salvataggio e nei file JSON
   come corse di valori, ~1–3 KB); in `main.js` `preparaConoscenza`, `rivelaInizio`, `aggiornaConoscenza` (costanti in
   `CONOSCENZA`); nella minimappa uno strato di pergamena che copre l'ignoto e sbiadisce l'intravisto, sopra rilievo,
   fiumi e strade, e i luoghi mai visti non compaiono. All'inizio il garzone conosce il borgo e ~1,5 km attorno
   (intravisto fino a 2,2 km) e la strada fino al villaggio più vicino; camminando scopre ~250 m attorno (intravisto
   ~700 m; di notte 120 e 200 m). In Storia `M` apre la minimappa grande (la Carta di sviluppo resta della Libera);
   in Libera si vede tutto. Provato in headless (seme 570549): 0,16 % del mondo noto all'inizio, cresce camminando,
   resta uguale dopo salvataggio e ripresa; Libera senza nebbia; nessun errore. Con G2: linea di vista dalle alture,
   notte e meteo, luoghi sentiti dire.
   *Correzioni dopo la prova dell'utente:* oltre il confine del mondo minimappa e Carta non disegnano più il terreno
   «a specchio» (in Storia una tinta più scura della nebbia, in Libera fondo scuro; una linea sul confine), così si
   capisce la forma del mondo e dove si è. In Storia `M` apre la **Carta del mondo**: la stessa Carta della Libera in
   modalità di gioco (`opzioni.conoscenza` di `cartaVista.js`): solo mappa, legenda, «Vista intera» e «Centra sul
   cavaliere»; nebbia della conoscenza; luoghi, approdi, ponti, valichi e gruppi montuosi solo se conosciuti; sul
   cursore solo bioma, quota arrotondata e luogo conosciuto («terre ignote» altrove); niente clic che sposta; il
   gioco è fermo; `M` o `Esc` la chiudono. `N` resta la minimappa piccola/grande.
   *Seconda correzione (novembre 2026, richiesta dell'utente):* la nebbia non fa più capire dove finisce il mondo:
   in Storia continua uguale oltre il confine (niente tinta più scura né linea), nella minimappa e nella Carta; il
   cursore oltre il confine dice «terre ignote». Aspetto di pergamena antica, più scura, a macchie e toni variabili
   (`NEBBIA`, `mascheraNebbia`, `disegnaNebbia` in `cartaVista.js`): una tessera di rumore periodico generata una
   volta, a tre scale ancorate al mondo; bordi della parte nota sfumati dall'interpolazione delle celle; l'intravisto
   resta più chiaro dell'ignoto. Nella minimappa sta nel fondo in cache e, quando cambia solo la nebbia, si rifà il
   solo rettangolo scoperto. In Libera il confine resta com'era (fondo scuro e linea).
2. **Carta del cronista vera.** Riquadro con titolo, testo, pulsanti tematici, prerequisiti visibili
   («Richiede…») ed esito; usa il motore di `js/events.js` così com'è. Effetto di tempo nuovo
   `{ type:'tempo', minuti:N }` accanto a `passi` (`Calendar.avanzaMinuti`); i costi della Veglia passano
   in minuti. Le porte degli edifici del borgo di partenza aprono gli eventi `veglia.*`: stalla → stalla
   o scuderia, taverna → taverna, mercato → loggia del mercato o armeria, sala d'armi → cortile della
   rocca, portale → porta del borgo, cappella → cappella o chiesa. Mentre è aperta il tempo è fermo.
   Pannello di stato con oro, rango ed equipaggiamento.
   **Orari** [deciso]: mercato, fabbro e lavori da Prima a Vespri; taverna fino a Compieta; di notte le porte
   sono chiuse. **Sonno** [deciso]: in stalla gratis (recupero di oggi), in taverna a pagamento (più Forza);
   `R` all'aperto resta, fuori dal borgo più rischioso. **Cure** [deciso]: la Salute torna piano dormendo, più in
   fretta pagando il guaritore o l'infermeria. **Con chi si parla** [deciso]: maestro d'armi, stalliere, oste e
   mercante alle porte dei loro edifici; le persone che camminano danno una riga e qualche voce.
   **Nome del garzone** nel menu (solo Storia, con «casuale») e **nome generato della casata di partenza** al posto
   della «Casata Vorn» scritta a mano: G3 lo riprenderà [deciso].
   **Stato: fatto, da provare dall'utente.** `js/3d/interfaccia.js` (`creaCartaCronista`: pergamena con titolo, testo,
   righe di cronaca e pulsanti; quelli non disponibili restano visibili, spenti, con il requisito; tasti 1–9, Esc o E
   per uscire), `js/events.js` (`{ type:'tempo', minuti }`; campi `aperto`/`chiuso` e `text` come funzione),
   `js/data/events_veglia.js` riscritto, `main.js` (porte → eventi, `dormiNelBorgo`, nome e oro nel pannello).
   Edifici → eventi nel borgo di partenza: stalla (lavoro 3 ore, +2 oro, −12 Forza; dormire nel fienile da Vespri,
   gratis, +5 Salute), pozzo, cucina e cantina (commissioni 2 ore, +1 oro), taverna (servire 3 ore, +1 oro e a volte
   una mancia, una voce; pagliericcio da Vespri 2 oro, +15 Forza e +10 Salute oltre al sonno), sala d'armi (lezione
   3 ore, 2 oro, −15 Forza, +4 Volontà; tre lezioni: Scudiero) — se la rocca non ha la sala d'armi il maestro sta
   all'armeria, se manca anche quella nel palazzo —, armeria, fabbro e loggia (mercato: pulsante spento fino al
   passo 3), guaritore e infermeria (cura 90 minuti, 2 oro, +30 Salute), palazzo del signore (la guardia non fa
   entrare un garzone), cappella e chiesa (investitura con i requisiti di prima; pregare 30 minuti, +3 Volontà).
   Orari: lavori, maestro, mercato e guaritore Prima–Nona; taverna e cappella fino a Vespri; poi la carta dice che
   è chiuso. Fuori dal borgo di partenza o in Libera la carta ha il nome e una riga. Menu: «Nome del cavaliere» con
   «Casuale» (solo Storia; 30 nomi anglo-fantasy, `docs/GDD.md` §2 «Culture e nomi»). Casata di partenza: `vegliaNomeCasata(seme)` (30 nomi anglo-fantasy, provvisorio fino a G3).
   Provato in headless (seme 570549): stalla, esito con «Indietro», taverna, maestro all'armeria (la rocca non ha la
   sala d'armi), palazzo con il nome della casata, taverna chiusa a Compieta, sonno nel fienile fino a Prima del
   giorno 2, guaritore; in Libera la taverna dà solo la riga; nessun errore. Numeri [DA BILANCIARE]: oggi una
   giornata di lavoro rende ~6–7 oro.
3. **Mercato, equipaggiamento, zaino e pasti.** Compra e vendi dal catalogo `js/data/items.js` (rivendita al
   50 %), equipaggiamento indossato; **zaino** con pochi posti e **pasti** (uno al giorno, `docs/GDD.md` §2
   «Pasti e zaino»); il ronzino comprato compare accanto al cavaliere (milestone Cavallo,
   `docs/ESPLORAZIONE_3D.md`). In Storia si parte a piedi, in Libera con il cavallo.
   **Stato: fatto, da provare dall'utente.** Botteghe nelle porte del borgo di partenza (`Items.NEGOZI`): fabbro
   (armi, scudi), armeria (armi, armature, scudi), loggia del mercato (provviste, cose da viaggio), oste (provviste),
   stalliere (cavalli, «Comprare o vendere un cavallo» nella stalla). Riquadro a tabella nella Carta del cronista:
   «In vendita» e «Puoi vendere», con prezzo e pulsante; comprare ciò che va indossato **permuta** quello che c'era
   (rivendita al 50 %), le provviste vanno nello zaino; ogni affare costa 15 minuti. **Zaino** (`I`): ciò che si porta
   addosso e fino a 8 provviste [ritarato il 28/11: 12 posti più 6 nelle bisacce del cavallo, torcia e acciarino; `docs/ESPLORAZIONE_3D.md` «Viaggio di notte»] (pane e formaggio 1 oro, carne secca e mele 2 oro e Forza +12 [13/12/2026, segnalato dall'utente: a +8 rendeva quanto il pane che costa la metà], bende di lino 2 oro e
   Salute +15); «Mangia» e «Usa». **Pasti**: il giorno comincia a Prima; per ogni giorno finito senza pasto il cavaliere
   mangia da sé dallo zaino, altrimenti Salute −3 e il sonno di quella notte non ridà Forza (solo in Storia). In
   taverna «Mangiare un pasto caldo» (1 oro, mezz'ora, Forza +15; il pane dello zaino e il pasto offerto da
   ovile, campi e pieve Forza +8, la carne secca +12: decisione dell'utente del 12/12/2026, «rendere il pasto più utile», erano +5 e 0). Il
   testo del pasto dice la regola («Il pasto del giorno è fatto: stanotte il sonno ti ristorerà») e il risveglio dopo
   un giorno senza pasto dice che il sonno non ha ristorato. Simulazione (`tools/simula_economia.js`): misto ancora al
   6° giorno (92 % entro il 7°), prudente dal 7° al 6°, Forza della sera più alta di 10–15. Il garzone parte con un pane; in Libera con 4
   provviste. **Cavallo**: il ronzino comprato compare accanto (venduto, se ne va); `Knight.inSella` (falso finché la
   milestone Cavallo non fa montare) corregge `isMounted`, che dava lo sconto di Forza anche a piedi. Requisiti
   mancanti scritti senza ripetere il prezzo (`prereqLabel` funzione). Logica in `js/knight.js` (`compra`, `vendi`,
   `compraCavallo`, `usa`, `controllaPasti`), dati in `js/data/items.js`, salvataggio in `js/save.js`.
   Limite: le botteghe esistono solo nella Veglia, nel borgo di partenza; dopo l'investitura e negli altri borghi
   arriveranno con le missioni (G4). Provato in headless a 1920×1080 (seme 570549): coltello dal fabbro, ronzino dallo
   stalliere (compare in 3D, non dà lo sconto a piedi), pasto in taverna, zaino, tre giorni con un solo pane (mangiato
   da solo il secondo giorno, il terzo Salute −3); `?prova` e Libera senza errori.
3b. **Racconto delle azioni e meridiana** [richiesta dell'utente, novembre 2026]. **Stato: fatto, da provare
   dall'utente.** Quando una scelta fa passare almeno mezz'ora o cambia qualcosa, la pergamena racconta prima
   dell'esito (`racconta` in `js/3d/interfaccia.js`, `raccontaAzione` in `main.js`): frasi scritte parola per parola in
   scrittura a mano (campo `racconto` dell'opzione, altrimenti il testo d'esito spezzato), le ore che avanzano («Prima ·
   6:00 → Terza · 9:00», con la meridiana che segue), il **registro** dei cambiamenti calcolato confrontando lo stato
   prima e dopo (oro, Forza, Salute, Volontà, rango, equipaggiamento, zaino, cavallo). Dura circa 11 secondi (8 di
   animazione e una sosta per leggere), poi passa da solo all'esito; un clic, Spazio o Invio completa, il secondo va
   avanti. Anche il riposo con `R` (sosta o notte all'addiaccio) ha il suo racconto. Nel menu d'avvio «Racconto delle
   azioni»: completo, breve (~4 s) o spento (preferenza del browser `kd.racconto`). Gli acquisti al mercato no: lì
   la riga d'esito nella tabella basta. **Meridiana** in alto a sinistra (`creaMeridiana`) [rivista due volte con l'utente: non un
   quadrante preciso «da tachimetro», ma nemmeno sbilenca come un graffito]: tavoletta di pietra dal bordo scheggiato e
   dalla superficie granulosa, con il disegno dritto e leggibile delle meridiane canoniche medievali: base orizzontale,
   semicerchio regolare, raggi incisi (più marcati sulle ore canoniche), un piolo la cui ombra indica l'ora. Al posto dei
   numeri, **soli stilizzati** fuori dal semicerchio: piccoli e rossicci all'alba e al tramonto, grandi e dorati a
   mezzogiorno. Sotto, in orizzontale, «Terza · circa le 10 e mezza». Avanza a scatti di mezz'ora di gioco (3 minuti
   reali), non di continuo. Al posto dell'ombra realistica una **lancetta giallo-arancio** che indica l'ora
   (richiesta dell'utente). **Di notte il notturnale**: il semicerchio si ribalta verso il basso, da Compieta (21, a
   sinistra) a Prima (6, a destra) passando per Mattutino; tacche ogni ora e mezza; **lune** al posto dei soli (falce
   crescente a Compieta, piena a mezzanotte, calante a Lodi) e una lancetta argento.
   Corretto anche `Calendar.fineVeglia`: all'investitura l'ora del giorno ripartiva da Prima.
3c. **Avvisi in alto a sinistra** [richiesta dell'utente, novembre 2026]. **Stato: fatto, da provare dall'utente.**
   `js/3d/avvisi.js` (file nuovo approvato): linguette Notizie · Voci · Bandi · Consigli (pallino se c'è qualcosa di non
   letto; il clic apre quella sezione dello scrittoio, `J`) e due strisce di carta da piccione viaggiatore. Striscia «dal
   mondo»: gli ultimi 3 fogli (voci di taverna, bandi, il mercato del giorno, i luoghi appena intravisti). Striscia
   «consiglio»: `vegliaConsigli` in `js/data/events_veglia.js`, suggerimenti scritti dentro il mondo calcolati dallo stato
   del garzone (oro, lezioni, Forza, Salute, pasto, ora). Ogni striscia cambia ogni ~25 s fra i messaggi recenti; un
   messaggio nuovo resta fermo col sigillo finché non lo si legge (mouse sopra o clic); ferma col mouse sopra. Il DOM cambia
   solo all'arrivo di un messaggio o allo scatto del ciclo. Sostituisce l'avviso d'arrivo dei fogli; lo scrittoio è diviso
   nelle stesse sezioni; il pannello F3 scende sotto gli avvisi. Zona libera per i riquadri al centro (combattimento):
   ~1270×680, x 300–1570, y 170–850 a 1920×1080. A regime gli avvisi ricorderanno anche le missioni (G4).
3d. **Diario del cavaliere in alto a destra** [richiesta dell'utente, novembre 2026]. **Stato: fatto, da provare dall'utente.**
   `js/3d/diario.js` (file nuovo): al posto del pannello di stato un diario compatto (nome, rango, oro, giorno e ora
   canonica, Forza, Salute, Volontà, linguette). Un clic o `I` lo apre come libro al centro, a gioco fermo: a sinistra
   stato, Onore e indice, a destra la sezione (nastri per cambiarla, tasti 1–5): **Zaino ed equipaggiamento** (con
   «Mangia» e «Usa»: sostituisce lo zaino nella Carta del cronista), **Cavallo**, **Propositi** (Veglia: lezioni,
   prima battaglia, oro dell'investitura, il resto taciuto), **Cronaca** (`Knight.cronaca`, nel salvataggio: ogni azione
   raccontata e ogni affare, con giorno e ora) e **Luoghi conosciuti** (rocche e siti già visti, dal più vicino, con
   direzione e tempo di cammino). Voci, bandi e lettere restano nello scrittoio (`J`). Il compatto tocca il DOM solo
   quando un valore cambia. A regime i Propositi terranno le missioni (scadenza, distanza, strada).
4. **Combattimento nel riquadro.** Tre colonne (cavaliere, scelte e Slancio, nemico) e cronaca dei Round;
   la scena dietro è ferma. Ogni Round confermato avanza il calendario dei suoi minuti; i rami di esito
   tornano all'evento. In Veglia a Salute 0 si sviene; dopo l'investitura **schermata di morte** con
   ritorno al menu. In Libera un comando di prova apre un
   combattimento con un nemico a scelta.
   **Stato: fatto, da provare dall'utente.** Riquadro in `js/3d/interfaccia.js` (`creaCombattimento`, `mostraMorte`;
   stile in `style.css`, blocco «Combattimento nel riquadro»): pergamena nella zona fissata con la sessione HUD
   (1920×1080: x 300–1570, y 170–850), a sinistra il cavaliere (sagoma con elmo, scudo e arma solo se li porta;
   Salute, Forza, Volontà; equipaggiamento), al centro Round, minuti, **Slancio** come fune con il nodo che va verso chi
   vince (tacche alle soglie ±3) e le scelte del motore (Combattere, Tentare la fuga, Arrenderti, Colpo disperato,
   Parlamento) con tasti 1–9, Invio la prima; a destra il nemico (sagoma per tipo, più figure se in gruppo o in branco,
   pericolo da 1 a 5, descrizione); sotto la cronaca dei Round con la Salute persa. Esc non chiude: lo scontro va finito.
   Motore `js/combat.js` com'era, tranne il tempo: ogni Round avanza i suoi **minuti** (`Combat.minutiRound`: dal
   nemico o dalla durata, 2–5 minuti; scaramuccia 10, battaglia 60, assedio 180), non più un Passo. Eventi
   (`js/events.js`): l'effetto `combat` con `combatti` nel contesto si ferma e il motore 3D (`applicaConCombattimenti`
   in `main.js`) gioca lo scontro e applica il ramo dell'esito al ritorno (`Events.ramoCombattimento`); senza, in Node,
   risolve in automatico come prima. **Svenimento** (Veglia, `Combat.svieni`): 6 ore perse con il recupero di Forza da
   fermi, Salute almeno 40, oro azzerato, risveglio fuori dalla porta del borgo di partenza, con una carta che lo
   racconta; si applica il ramo `onDefeat`. **Morte** dopo l'investitura: schermata di morte, salvataggio Storia
   cancellato (`Save.cancella`), «Torna al menu»; in Libera anche «Rialzarti». **Prova** (`K`, solo Libera): tabella
   degli avversari del catalogo (non battaglie e assedi), passando dallo stesso effetto `combat` degli eventi;
   «Entrare già ferito» (Salute 10) e «A Salute 0: si sviene / si muore» per provare svenimento e morte.
   Provato in Node (minuti per Round, fuga, esiti, svenimento, rami) e in headless (K, scontro aperto e chiuso, morte in
   Libera, nessun errore).
   **Da sapere [Certo, misurato in Node, 2000 scontri]:** con la formula di oggi il garzone a mani nude non vince mai
   contro una bestia (lupo: 88 % sconfitte, 12 % stallo), e anche armato l'esito dipende quasi solo
   dall'equipaggiamento; la Salute a 0 è rara (danno solo su un Round pessimo). La taratura è del passo 5.
5. **Incontri fuori porta con gli animali** [rivisto con l'utente, novembre 2026: non i lupi sempre e solo
   all'ovile]. Camminando fuori dal borgo, soprattutto lontano dalle strade, di sera e di notte, può capitare un
   incontro casuale con un animale **scelto per bioma** (lupi e cinghiali nei boschi e in collina, orsi in
   montagna, vipere e rapaci sulle rocce, branchi in pianura aperta…), ognuno con **caratteristiche di
   combattimento proprie** (veloce: fuga difficile; in branco: più Round; carica; veleno: Salute persa dopo;
   timido: fugge se lo Slancio gira). Si gioca **solo nel riquadro di combattimento**: niente animali in 3D per
   ora. Serve ampliare il catalogo `js/data/enemies.js` (oggi 4 bestie). Il primo scontro sopravvissuto vale come
   «prima battaglia» per l'investitura. Gli incarichi del borgo (bestia smarrita, pacco al villaggio, guardia
   all'ovile) restano possibili, con l'animale pescato allo stesso modo.
   **Stato: fatto, da provare dall'utente.** Otto bestie in `js/data/enemies.js` (lupo, branco di lupi, cinghiale, orso,
   vipera, aquila reale, cani inselvatichiti, cervo in amore) con `habitat` (peso per bioma), `ore` (giorno, sera,
   notte), `tratti`, `danno` e il testo della carta d'incontro. **Tratti** (`js/combat.js`): *veloce* (fuga −30 %, e
   sottrarsi all'incontro è difficile), *branco* (a ogni Round un morso in più può arrivare da un fianco), *carica*
   (primo Round: se non la reggi ti travolge, se la schivi Slancio +1), *veleno* (dopo lo scontro, se ha morso, Salute
   −12, mai fino a 0), *timido* (scappa quando lo Slancio arriva a +3: vittoria). **Formula ritoccata** (prima
   l'equipaggiamento decideva quasi da solo): l'arma spinge lo Slancio (`colpo` in `js/data/items.js`: coltello 1,
   lancia 2, spada 3, spada bastarda 4), armatura e scudo riducono soprattutto le ferite (`difesa`, 15 % per punto),
   il caso pesa di più (due dadi, ±4); ferite anche nei Round pari o vinti di poco. **Incontri** (`main.js`,
   `cercaIncontro`): ogni 25 m di cammino fuori dai luoghi (350 m dal centro di una rocca), probabilità
   `Combat.probIncontro` (0,35 per km fuori strada di giorno; su strada ×0,3; a Vespri ×1,6; di notte ×2,2; in sella
   ×0,6), animale `Combat.pescaIncontro` per bioma e ora; nella Veglia, prima della prima battaglia, niente orso né
   branco. Dopo un incontro 400 m di quiete. **Carta d'incontro**: «Affrontarlo» o sottrarsi
   (`Combat.probSottrarsi`: a piedi 20 % con i veloci, 85 % con i timidi, 50 % gli altri; se non riesce, lo scontro
   comincia con Slancio −1). **In sella** [approvato dall'utente, 28/11]: al galoppo si scappa sempre, tranne ai veloci
   (lupi, aquila) una volta su due; senza galoppo (cavallo sfiancato o Forza 0) 80 %, i veloci 30 %. **Prima
   battaglia**: il primo scontro in cui si è combattuto davvero (almeno un Round o un colpo disperato) e da cui si
   esce in piedi imposta `Knight.primaSangue`; il diario (Propositi) lo segna, la cronaca del diario ha una riga per
   ogni scontro. In Libera gli incontri sono spenti, tranne se attivati nella prova (`K`), che ha anche «Un incontro
   qui, adesso».
   **Numeri (Node, 1000 scontri ciascuno, Forza piena)**: garzone col coltello contro il lupo nel bosco vince 29 %,
   pareggia 61 % (il lupo se ne va), perde 10 %, Salute −6 in media; a mani nude 7 / 61 / 33 %; col coltello, giaco e
   scudo 47 / 49 / 4 %. Cinghiale col coltello 53 / 43 / 4 %. Orso e branco: il garzone perde quasi sempre (il branco
   anche lo scudiero), il cavaliere della Libera regge il branco e perde con l'orso più della metà delle volte. Primo
   incontro a corsetta fuori strada: ~11 minuti reali di giorno, ~7 a Vespri, ~5 di notte; sulle strade di giorno ~36.
   *Costi dello scontro* (29/11/2026, richiesta dell'utente): fatica e ferite anche vincendo; numeri nuovi in
   `docs/COMBAT.md` §5 (quelli qui sopra sono di prima).
   *Nemici umani ritarati* (novembre 2026, con il sistema degli incarichi): avevano ancora la sfida della scala vecchia
   (9–13) e nemmeno il cavaliere della Libera ne batteva uno; ora ladro 4 (timido), predone 7, banda 8 (branco), soldato 8,
   cavaliere avversario 9 (`js/data/enemies.js`). Cavaliere con spada, giaco e scudo, 1000 scontri in pianura: predone
   82 % vittorie, soldato 72 %, cavaliere avversario 29 % (25 % sconfitte); scudiero con lancia e giaco: predone 39 %.
5b. **Veglia più lunga: lavori nel contado** [deciso con l'utente, 30/11/2026: «altrimenti è troppo semplice»].
   **Stato: fatto, da provare dall'utente.** Requisiti dell'investitura [DA BILANCIARE]: Scudiero dopo **3 lezioni** (erano
   3, poi 5; di nuovo 3 dall'08/12/2026, bersaglio 4–7 giorni), prima battaglia, **farsi conoscere nel contado** (aver lavorato in **3 luoghi diversi** fuori dal borgo di
   partenza) e **30 oro** (erano 10); la cappella dice che cosa manca, i Propositi del diario mostrano tutto.
   **Lavori a giornata** (`vegliaLavoro` in `js/data/events_veglia.js`): ogni lavoro si fa **una volta al giorno per
   luogo** (`Knight.lavoroFatto`/`segnaLavoro`, nel salvataggio con `Knight.contado`): per guadagnare bisogna girare.
   Paghe +1 oro dall'08/12/2026 (bersaglio 4–7 giorni). Borgo: stalla (3 ore, 3 oro), commissioni (2 ore, 2 oro),
   taverna (3 ore, 2 oro e a volte una mancia). Fuori: **ovile** (badare al gregge, 4 ore, 3 oro, a volte il pasto),
   **mulino** (sacchi, 3 ore, 4 oro, molta fatica), **villaggio**
   (campi della pieve alla chiesa, 4 ore, 3 oro e il pasto; mantice dal fabbro, 3 ore, 3 oro; taverna come nel borgo);
   campi delle case (3 ore, 2 oro).
   **Servizi ovunque e anche dopo l'investitura** (borghi, villaggi, ovili, mulini; anche in Libera): botteghe, taverna
   (pasto, provviste, letto), guaritore e infermeria, cappella e chiesa (pregare), fienile (gratis nel borgo di partenza,
   1 oro altrove). Solo nella Veglia e nel borgo di partenza: lezioni del maestro d'armi (dove l'armeria fa da sala
   d'armi, dopo torna bottega), palazzo, investitura. I lavori a giornata restano anche al cavaliere, **senza calo di
   stima** né d'Onore (deciso con l'utente). Stima [Probabile, a tavolino]: nel borgo ~4,5 oro al giorno meno il pasto;
   servono ~40 oro (lezioni e investitura) più cure e cibo: ~9–12 giorni con le uscite nel contado e gli incarichi della
   Veglia. Da tarare dopo la prova.
6. **Investitura e fine della Veglia.** [Rivisto con l'utente il 30/11/2026: niente cerimonia raccontata; solo riquadri
   nella Carta del cronista, che danno peso alle descrizioni, alle scelte e alle informazioni per decidere: un avviso
   quando i requisiti sono pronti; «L'investitura» (costo, cosa cambia, in evidenza che da lì la morte è vera);
   «Il giuramento» (confronto delle due vie da `docs/FACTIONS.md` §3, in G1 solo registrata); «Cavaliere Errante»
   (riepilogo). Decise il 30/11: la cerimonia è **all'alba** (la notte passa in cappella, il calendario parte da Passo 1,
   Prima); la **fame** a Salute 0 fa svenire nella Veglia e morire dopo (regole in `docs/GDD.md` §2 «Pasti e zaino»).
   **Stato: fatto, da provare dall'utente.** Requisiti del passo 5b; avviso «Sei pronto» (foglio del cappellano e riga
   nei Propositi); cappella → «L'investitura» (costo, cosa cambia, morte vera, come scaricare la partita) → «Farti armare»
   passa la notte → «Il giuramento» (le due vie a confronto; Esc ed E non chiudono) → «Cavaliere Errante». La via si
   registra in `Knight.via` ('giurata'/'ventura') e `Knight.signore` (nel salvataggio); il diario la mostra; la Libera
   parte «di ventura». Effetti in `vegliaInvestitura` (`js/data/events_veglia.js`), riquadri in `apriInvestitura`
   (`main.js`). Morte vera dopo l'investitura: già collegata al combattimento (passo 4), ora anche alla fame.
   Il cavaliere appena investito è **inesperto**: abito di mezzo fra scudiero e cavaliere (`docs/GRAFICA_3D.md`).] Requisiti come oggi (rango scudiero, prima battaglia, oro);
   cerimonia nella Carta del cronista, con la prima scelta tra **giurare fedeltà** alla casata del
   castello o **partire libero** (`docs/FACTIONS.md` §3; in G1 è solo la scelta registrata, gli effetti
   arrivano con G3); parte il calendario ufficiale (*Prima Era · Prima Luce · Primavera ·
   Diario 1 · Passo 1*); il garzone diventa Cavaliere Errante. Da qui la Storia prosegue a piedi o a
   cavallo; il viaggio vero sulla Carta arriva con G2.

### Accettazione

Una partita Storia nuova si gioca dall'apertura all'investitura senza console e senza `T`, in un tempo
vicino a quello deciso; morire porta alla schermata di morte; la modalità Libera parte in pochi secondi
dal menu e conserva la sua partita a parte; il percorso di prova funziona come prima; 60 FPS invariati
(il riquadro è HTML, la scena è ferma).

### Rischi

- [Certo] I salvataggi di oggi non hanno la modalità: alla prima apertura dopo G1 l'unico salvataggio
  diventa una partita Libera (è quella usata finora per provare).
- [Probabile] I 32 eventi scritti bastano per la Veglia, non per il resto del gioco: dopo G1 servono
  modelli di evento per tipo di luogo, riempiti con nomi e fazioni generati.
- [Probabile] Non tutti i borghi hanno tutti gli edifici della Veglia; per la rocca di partenza va
  garantito il gruppo minimo (stalla, taverna, mercato o armeria, cappella).
- [Ipotesi] La formula dello Slancio (`js/combat.js`) non è mai stata provata con un giocatore: il
  bilanciamento del primo combattimento chiederà qualche giro.

### Decise con l'utente (novembre 2026)

- Durata della Veglia: ~60 minuti reali; rivista il 30/11/2026: ~2 ore reali, 10–12 giorni di gioco (passo 5b);
  **dall'08/12/2026 4–7 giorni giocando in modo misto** (§7, «Durata della Veglia»; `tools/simula_economia.js`).
- **Durante la Veglia non si muore**: a Salute 0 il garzone sviene e si risveglia nel borgo, curato, con
  qualche ora persa e con metà dell'oro che aveva addosso (dall'08/12/2026; prima tutto). **Dopo l'investitura la morte è vera**: la
  partita Storia finisce e il suo salvataggio si cancella (confermato; un file JSON scaricato prima resta
  del giocatore).
- File nuovo approvato: `js/3d/interfaccia.js` (menu d'avvio, Carta del cronista, riquadro di
  combattimento).
- Orari, sonno, cure, nome del garzone, casata di partenza generata, interlocutori alle porte (passo 2), pasti e
  zaino (passo 3), incontri casuali con animali per bioma solo nel riquadro (passo 5); numeri proposti da Claude e
  tarati dopo la prova.

### Riposo notturno (7/12/2026, richiesta dell'utente: «non ho mai trovato dove dormire»)

In ogni luogo c'è dove dormire, e la scelta è in elenco anche di giorno con «(da Vespri)» e anche a porta chiusa (opzioni
`anchiChiuso`, main.js `mostraEvento`). Da Nona un consiglio («Si fa sera») indica il posto migliore del luogo.

| Dove | Scelta | Prezzo | Effetto oltre al sonno |
|---|---|---|---|
| Taverna (borgo, città, villaggio) | Un letto per la notte | villaggio 1, minore/casata 2, maggiore 3, città 4 (Veglia 2) | Forza +15, Salute +10 |
| Foresteria, dormitorio, ospizio | Ospitalità dei frati | offerta di 1 | Forza +12, Salute +8 |
| Pieve di un villaggio | Un tetto per la notte dal prete | 1 | Forza +8, Salute +5 |
| Stalla | Il fienile | 1 (gratis nella partenza) | Salute +5 |
| Palazzo della rocca | Un letto al castello | gratis, solo giurati o ospiti; altrimenti la scelta è spenta con la condizione | Forza +15, Salute +10 |
| Capanna dei pastori | E alla porta: dormire al coperto (ospite del pastore, a volte) | gratis | Forza +5, Salute +3; ~12 % di guai nella notte |
| Fienile lungo la strada | E alla porta, o R di sera vicino: dormire nel fienile | gratis | Forza +4, Salute +2; ~11 % di guai (furto, brigante, cani) |
| Grotta | R di sera vicino: dormire nella grotta | gratis | Forza +2, Salute +1; ~11 % di guai (soprattutto bestie) |
| Fuori | R di notte: all'aperto (col fuoco meglio) | — | come prima |

Con una carestia vicina i prezzi salgono di metà (arrotondati in su).
