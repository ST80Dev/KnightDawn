# Knight Dawn — Archi narrativi e titoli emergenti (G6, parte 1)

> **Stato:** approvato dal cardine (4/12/2026); codice della parte 1 fatto (struttura, titoli, menu, ritiro in prova). Base: `docs/GDD.md` §2 *Inizio partita —
> Scelta dell'arco* e *Il cavaliere* (titolo emergente), §5 fase S8. Numeri tutti **[DA BILANCIARE]**, nel codice in una
> sola tabella. I **contenuti** delle trame (capitoli, profezia, testi, nomi, condizioni, premi) stanno in
> `docs/MISSIONI.md` e li scrive la sessione Missioni: qui solo la struttura e le regole.

## 1. Titoli emergenti

Il cronista osserva ciò che il cavaliere fa e gli **attribuisce un titolo** («Il Macellaro di Vorn», «L'Ombra del Cervo»,
«Il Pellegrino Silenzioso»). Non si sceglie, non si compra: è come lo chiama il mondo.

### 1.1 Cosa si osserva (registro delle gesta)

Un registro di contatori nel salvataggio, aggiornato dai sistemi che già esistono (nessuna gestione a mano):

| Gesta | Da dove | Con |
|---|---|---|
| scontri per esito (vittoria, fuga, resa, sconfitta, stallo) | fine di ogni scontro (`Combat._chiudi`) | tipo e categoria del nemico (umano, bestia, mitico; lupo, orso, cavaliere…), luogo |
| incarichi per esito e per tipo | `Incarichi.chiusi` (letto, non duplicato) | committente (casata, città, ordine), rischio |
| fedeltà | `Knight.sciolti`, `Knight.via`, `Knight.signore` | giuramenti sciolti, tradimenti, casate servite |
| luoghi | conoscenza dei luoghi (Storia) | quanti ne ha visti, quanto lontano dal borgo di partenza |
| Onore | `Knight.onore` | valore e il più basso toccato |
| seguito | `Seguito` (G5) | compagni avuti, caduti, apprendisti cresciuti |
| giorni | calendario | giorni vissuti dall'investitura |

Il **luogo** di uno scontro è il nome del borgo, del villaggio o del sito più vicino (entro 3 km), altrimenti la regione
della casata. Serve per il «di Vorn».

### 1.2 Come nasce un titolo

- Un **catalogo di titoli** (dati, ~15–20 all'inizio): ognuno ha una **condizione** (soglie sul registro), un **punteggio**
  (quanto il cavaliere lo «merita») e una **forma** con un posto facoltativo per un luogo, una casata o una bestia:
  «il Macellaro di {luogo}», «la Spada della {casata}», «il Flagello dei {bestie}».
- **Famiglie** (esempi di regole, i nomi definitivi nel catalogo): mano pesante (molti umani uccisi, Onore basso),
  cacciatore (molte bestie dello stesso tipo), ammazzamostri (creature mitiche), fuggiasco/ombra (molte fughe riuscite),
  misericordioso (rese accettate, parlamenti, Onore alto), pellegrino (molti luoghi, pochi scontri), fedele (lungo
  servizio a una casata), spergiuro (2 o più giuramenti sciolti, o un tradimento), mercenario (molti contratti di
  ventura), capitano (seguito pieno a lungo), sopravvissuto (molte sconfitte da vivo).
- **Al più un titolo attivo.** Si ricalcola a ogni Diario e dopo i fatti grossi (tradimento, scontro con un mitico,
  promozione). Il nuovo vince se il suo punteggio supera quello attuale di almeno il **25 %** (niente titoli che
  cambiano ogni settimana); un titolo resta comunque almeno **2 Diari**.
- Il **luogo** del titolo è quello dove sono avvenute più gesta della sua famiglia.
- **Nessun titolo** prima dell'investitura, né prima di un minimo di gesta (es. 5 scontri o 3 incarichi chiusi): il garzone
  è solo il garzone.
- Quando il titolo nasce o cambia: una riga nella cronaca e un avviso («Nelle taverne ormai ti chiamano …»).
- **Effetti**: nessun bonus numerico. Il titolo è colore: si legge nel diario, sulla pagina di fine partita, e (più avanti,
  con un aggancio) nelle battute di osti e passanti. Eventuali effetti di reputazione li decide un evento, non il titolo.

### 1.3 Dove si vede

- **Diario**: sotto il nome, «Rodrick, Cavaliere Esperto — *il Macellaro di Vorn*»; nella sezione Cronaca, i titoli avuti.
- **Fine partita**: «Lo chiamavano *il Macellaro di Vorn*» e, se ne ha avuti altri, «prima ancora: …».
- **Avvisi**: quando cambia.

## 2. Scelta dell'arco

### 2.1 I tre archi

All'avvio di una **nuova Storia** (menu d'avvio) si sceglie l'arco; **Sandbox è predefinito**. La scelta resta per tutta la
partita (nel salvataggio). La sandbox è sempre sotto: incarichi, notizie, casate, seguito restano identici negli altri
due archi, che aggiungono struttura sopra.

| Arco | Struttura | Fine |
|---|---|---|
| **Sandbox** | come oggi, nessun obiettivo imposto | solo la morte (o la Leggenda) |
| **Campagna a episodi** | **capitoli** autonomi in sequenza (5–7), ciascuno con un obiettivo breve; tra un capitolo e l'altro la sandbox | ultimo capitolo compiuto: epilogo, poi si continua in sandbox |
| **Missione / Profezia** | **3 atti** con **rivelazioni**; un obiettivo finale preciso; il mondo genera eventi legati alla profezia | atto III compiuto (epilogo, vittoria) o fallito (la profezia si compie senza di te); poi sandbox |

### 2.2 Capitoli e atti (struttura comune)

- Ogni capitolo o atto è un **incarico del motore che esiste già** (`js/incarichi.js`): tappe in ordine libero, obiettivi
  parziali, scontri, premi. Differenze: non si offre alle porte, **arriva da sé** quando le condizioni lo permettono, non
  scade e non si rinuncia (si può lasciare in sospeso quanto si vuole).
- **Condizioni di apertura** (per capitolo): giorni dall'investitura o dal capitolo precedente, livello del cavaliere, un
  fatto noto, eventualmente il luogo. Un capitolo si annuncia con una notizia (foglio negli avvisi) e una voce nei
  Propositi del diario, nella parte «Arco».
- **Intreccio con la sandbox**: i capitoli usano luoghi, casate e fatti del mondo generato (come gli incarichi legati alle
  notizie, G4); un capitolo può chiedere un livello minimo, così la sandbox serve a crescere fra uno e l'altro.
- **Profezia**: in più, le **rivelazioni**: fogli e fatti che arrivano fra un atto e l'altro (dalle notizie, a tempo o dopo
  un'azione), e **segni del mondo** (eventi della cronaca del mondo spinti dalla profezia: per esempio una casata che
  si muove). Un **conto alla rovescia** largo (in Luci) per l'atto finale: se scade, la profezia si compie senza il
  cavaliere (fine dell'arco, non della partita).
- **Accordo col motore degli incarichi** (sessione Missioni, 4/12/2026): un capitolo si avvia con
  `Incarichi.avvia(id, ctx, origine)` (nessun controllo d'offerta; siti legati da `origine`), che la macchina degli archi
  chiama quando si aprono le condizioni. `origine` = `apre.luogo` ('partenza' | 'signore' | 'l<n>' | 's<n>', risolto in
  `{ id, x, z, tipo }`), altrimenti il luogo abitato più vicino al cavaliere. Nel catalogo i capitoli hanno
  `arco: 'campagna'|'profezia'` al posto di `offerta`: niente probabilità, rinuncia o scadenza; esito letto da
  `Incarichi.chiusi` (riuscito / fallito, il fallimento lo decide il capitolo). Requisiti `apre`: giorni, livello, fatto,
  luogo e `stima: { casata: 'signore'|'partenza', min }`. Annunci ed epiloghi scritti dalla sessione Missioni in
  `js/data/archi.js`.
- **Contenuti** (quali capitoli, quali atti, testi, nemici, premi): catalogo in `js/data/archi.js` (dati, come
  `js/data/incarichi.js`), scritto dalla sessione Missioni e descritto in `docs/MISSIONI.md`. Finché il catalogo di un
  arco è vuoto, nel menu quell'arco si vede ma non si sceglie («in preparazione»).

### 2.3 Fine dell'arco e fine partita

- Arco compiuto: una pagina di **epilogo** (come la fine partita, ma con «Continua»): il cavaliere resta vivo e si
  prosegue in sandbox; il compimento resta nella cronaca e sulla pagina di fine partita.
- La morte chiude la partita in ogni arco; la pagina di fine partita dice l'arco e fin dove era arrivato («al terzo
  capitolo di sei»).

### 2.4 Ritiro volontario (confermato dall'utente, 4/12/2026)

- In Sandbox, o ad arco compiuto o fallito, dopo l'investitura, il cavaliere può **ritirarsi**: dal diario (Cronaca,
  «Il tuo nome») o da un luogo amico (locanda, monastero, covo), con conferma.
- Si apre la pagina di fine partita in versione **epilogo**: titolo, rango, giorni, casata, incarichi, seguito, Onore,
  «come lo ricorderanno» (dal titolo o dall'Onore).
- La Storia **non si cancella** come alla morte: resta nel menu («ritirato» nella riga del salvataggio) e riaprendola si
  rilegge l'epilogo, senza più giocare né salvare.
- Codice: `Archi.puoRitirarsi` / `ritira` / `ritirato` in `js/archi.js`; in `main.js` `ritiroPossibile`, `chiediRitiro`,
  `opzioniRitiro`, il ramo `ritiro` di `mostraEpilogo` e una riga in `init`.

### 2.5 Più trame (deciso dall'utente, 4/12/2026)

- Non una Campagna e una Profezia, ma **più trame** per tipo: in `js/data/archi.js` ogni chiave oltre a `sandbox` è una
  trama con `tipo: 'campagna' | 'profezia'`. Nel menu ogni trama pronta è una voce («Campagna: I lupi del nord»); un tipo
  senza trame pronte si vede una volta, grigio, «in preparazione».
- Finita una trama (compiuta o fallita) si continua in **sandbox**, con l'età che corre (§3): la carriera finisce comunque
  con la morte, il ritiro o la fine naturale.

## 3. Età del cavaliere e fama (approvate dall'utente, 4/12/2026)

### 3.1 Scala del tempo

- **Calendario B** (deciso dall'utente, 4/12/2026; `docs/GDD.md` §3): **1 Luce = 50 giorni = 1 anno di vita**, per il
  cavaliere (`Archi.ETA.giorniAnno`) e per i signori della cronaca del mondo (`CRONACA.anno`). Prima la Luce durava 300
  giorni e una carriera intera (15→55) chiedeva 300–600 ore di gioco tipico.
- Con 50 giorni l'anno la carriera è 40 × 50 = 2.000 giorni = 16.000 Passi: [Probabile] ~100 ore di gioco misto (~165 Passi
  per ora reale), ~30 ore per chi viaggia sulla Carta veloce, ~300 per chi gioca tutto di persona. Gli **anni di quiete** facoltativi (§3.4) la accorciano a piacere: con ~8 quieti da 3–5 anni la carriera sta in ~40 ore.
- La Profezia ha una scadenza in giorni fissata all'inizio della trama (`Archi.scadeIl`), così un cambio dei dati non
  tocca le Storie già cominciate.

### 3.2 Età e stagioni della vita

- 14 anni il primo giorno della Veglia; l'età cresce col calendario. Nessun calo di abilità.
- **Giovinezza** < 25, **maturità** 25–40, **età dell'esperienza** > 40: un avviso quando cambia, una riga di cronaca a
  ogni compleanno; l'età si legge nel diario (sotto il nome e in Cronaca → «Il tuo nome») e sulle pagine finali.
- Le stagioni pesano gli **incarichi offerti** per genere (`azione`, `consiglio`, `mediazione`, `addestramento`, `covo`;
  campo `genere` del catalogo, sessione Missioni): `Archi.pesoIncarico(genere)` → moltiplicatore della probabilità
  d'offerta. Giovinezza: azione 1, consiglio e mediazione 0,3, addestramento 0,2, covo 0,6; maturità 1 / 0,8 / 0,8 / 0,6 / 1;
  esperienza 0,45 / 1,3 / 1,3 / 1,4 / 1,2 [DA BILANCIARE].
- **Fine naturale**: dai 55 anni, a ogni Diario (mezza Luce), una probabilità (12 % l'anno a 55, +6 % per anno; certa a 62),
  deterministica da un seme della vita salvato con la partita (niente salvataggi da rigiocare). Avvisi a 50 e 54 anni.
  Verifica: mediana ~58 anni, 10 % entro 55,5, 90 % entro 61. Si chiude come il ritiro: epilogo, Storia in sola lettura.
- Solo in Storia: in Libera l'età non scrive nulla.

### 3.4 Anni di quiete (approvati dall'utente, 4/12/2026)

- **Dove**: al covo, al monastero (ogni porta), nella rocca del proprio signore (via giurata); «Lasciar passare gli anni»
  fra le scelte della porta. **Quando**: dopo l'investitura, in Storia, mai con un capitolo di una trama aperto.
- **Quanto**: un Diario (25 giorni), 1, 2, 3 o 5 anni (1 anno = una Luce = 50 giorni); le attese brevi, a ore, sono
  «Attendi» (tasto T, sessione Investitura, `js/attesa.js`).
- **Regole** (approvate dal cardine): il seguito resta solo se pagato in anticipo (chi è al covo a mezza paga), altrimenti
  se ne va senza colpa; l'apprendista cresce (+12 di crescita l'anno); covi, custodi e paghe restano fermi; gli incarichi
  aperti si chiudono senza costo; le stime tornano verso 0 col tempo (come sempre); niente paga arretrata del signore;
  Forza, Salute, Volontà e cavallo tornano pieni, nessuna fame.
- **Il mondo**: la cronaca recupera i giri in un colpo (~30 ms per 5 anni, misura del 4/12/2026). I fatti non entrano
  nelle notizie: una pagina li riassume (guerre, borghi presi, signori morti, casate estinte e gli ultimi fatti grandi) e
  si danno per saputi (terre e casate note).
- **La fine naturale** si tira per ogni Diario della quiete: se arriva, la quiete finisce quel giorno e la Storia si chiude
  con l'epilogo («il braccio non risponde più»).
- Codice: `Archi.puoQuiete` / `fineDurante` / `QUIETE`, `Seguito.costoQuiete` / `quiete`; in `main.js` `quietePossibile`,
  `chiediQuiete`, `eseguiQuiete`, `quieteCronaca` (e `kd.quiete(anni)` dalla console, per le prove).

### 3.3 Fama finale

- A ogni fine (morte, ritiro, fine naturale) un **giudizio** a parole e con un **intero da 0 a 100** (richiesta
  dell'utente, 4/12/2026: deve distinguere fini simili), dallo stesso calcolo per tutte le partite. Punti da rango,
  incarichi riusciti, vittorie, mitici vinti, trama compiuta, titolo, Onore, Diari col seguito pieno (`Archi.puntiFama`);
  fama = ⌊100 · x² / (1 + x²)⌋ con x = punti / 68 (`Archi.scalaFama`): lenta all'inizio, quasi lineare in mezzo, lenta in
  cima; 100 servirebbe ~14 volte 68 punti, cioè mai.
- Storie simulate (`tools/verifica_archi.js --storie`, 200 vite per carriera; 10° · mediana · 90°): appena investito
  3 · 4 · 6; buona carriera 32 · 42 · 52; veterano con molte gesta 68 · 73 · 78; leggenda 87 · 89 · 90 (max 91).
- Bande delle parole: ≥ 85 leggenda, ≥ 65 celebrato dai cantori, ≥ 40 un nome che il regno conosce, ≥ 20 ricordato nel
  contado, sotto presto dimenticato; chi ha tradito o ha l'Onore basso è «temuto più che amato».
- Si legge anche durante la partita (diario → Cronaca → «Il tuo nome»).
- **Albo dei cavalieri** nel menu d'avvio: le Storie chiuse in questo browser (nome, titolo, rango, età, fama, come è
  finita), dalla fama più alta. Le voci salvate con la scala di prima (1–10) valgono ×10 e si mostrano con «~».

## 4. Stato nel salvataggio

```js
Archi = {
  arco: 'sandbox' | id della trama,               // scelto al menu, non cambia (tipo nella trama)
  capitolo: 0,                                    // indice del capitolo/atto in corso (o compiuti)
  stato: 'attesa' | 'aperto' | 'compiuto' | 'fallito',
  dal: giorno,                                    // da quando è in quello stato
  gesta: { scontri: { [esito]: n }, nemici: { [categoria]: { vinti, luoghi: { [nome]: n } } }, fughe, rese, ... },
  titolo: null | { id, testo, dal, punteggio },  storiaTitoli: [{ testo, dal, al }],
  ritirato: null | { giorno, causa: 'scelta' | 'vecchiaia' },  semeVita,   // fine naturale deterministica
}
```

Salvataggi di prima: arco Sandbox, gesta vuote (si ricostruisce quel che si può da `Incarichi.chiusi` e dallo stato del
cavaliere; gli scontri passati no).

## 5. File

- `docs/ARCHI.md` — questo documento (approvato).
- `js/archi.js` — logica pura (script classico, globale `Archi`): registro delle gesta, calcolo e cambio del titolo,
  macchina dei capitoli/atti sopra `Incarichi`. Senza grafica.
- `js/data/titoli.js` — catalogo dei titoli (dati: condizioni, punteggi, forme). Lo scrivo io: i titoli sono visibili e non
  rivelano trame.
- `js/data/archi.js` — catalogo dei capitoli e degli atti: **della sessione Missioni** (il file ha la forma dei dati e
  gli archi vuoti; il catalogo di prova sta in `tools/verifica_archi.js`, così nel gioco non c'è nulla di finto).
- `tools/verifica_archi.js` — verifica in Node: titoli su storie simulate (che nascano, che non cambino troppo, che il
  luogo sia giusto), macchina dei capitoli con un catalogo di prova, salvataggio.
- Agganci: `combat.js` (una riga in `_chiudi`, come il seguito), `save.js`, `index.html`; `main.js` poche righe (controllo
  di ogni secondo, nome del luogo per le gesta); `diario.js`/`interfaccia.js` per diario, fine partita, epilogo e menu.

## 6. Rischi

- [Probabile] **Titoli banali o sempre gli stessi**: con poche gesta vince sempre la stessa famiglia (in un mondo pieno di
  lupi, «cacciatore di lupi»). Si misura con storie simulate nella verifica e si tara il catalogo.
- [Probabile] **Capitoli che si accavallano con gli incarichi** già aperti nello stesso luogo: la macchina dei capitoli
  usa `Incarichi.conflitti` prima di aprire.
- [Certo] **Senza contenuti gli archi Campagna e Profezia sono vuoti**: la struttura si consegna con un capitolo di prova;
  il gioco vero arriva con il catalogo della sessione Missioni.
- [Ipotesi] Il luogo del titolo («di Vorn») può cadere su un luogo anonimo (un sito senza nome): in quel caso il titolo
  usa la regione della casata o la forma senza luogo.

## 7. Il Libro delle Cronache (chiesto dall'utente, 6/12/2026)

Una storia scritta di ciò che è successo, da rileggere quando si riprende la partita: non un elenco, un libro.
`js/libro.js` (motore, globale `Libro`), `js/data/libro.js` (frasi), `tools/verifica_libro.js` (storie simulate, misure).

- **Capitoli**: uno a ogni fine Tempo (Ghiaccio, Fiore, Sole, Foglia); un Tempo povero di fatti si fonde col successivo
  (al più una Luce). In più: il capitolo d'apertura a fine Veglia (casate, signori, guerre, alleanze, il cavaliere e la sua
  origine), «Gli anni quieti» (un capitolo per tutta la quiete), l'ultimo capitolo alla fine (ritiro, vecchiaia, morte).
  Salvataggi di prima del libro: «Prima di queste pagine», ricostruito da ciò che il cavaliere sa.
- **Che cosa entra** (decisione dell'utente, 6/12/2026): i fatti del mondo **quando il cavaliere li sa** (le voci come
  voci, le notizie arrivate tardi come tali); della sua vita solo ciò che conta: incarichi importanti (peso ≥ 4:
  `libro.peso` del catalogo, o rischio + 2 se il committente è una casata + 1 per consiglio e mediazione), raccontati in
  2–3 frasi col nesso col mondo (la casata committente, la sua guerra, il luogo) e un riassunto del catalogo
  (`libro.riuscito` / `libro.fallito`, sessione Missioni; senza, una frase generica); battaglie e assedi; giuramenti e
  scioglimenti; titoli; trame (titolo del capitolo ed esito, niente contenuti); seguito che entra, se ne va o muore; covi;
  cambi di grado della stima; la fama quando sale di grado; i compleanni. **Non entrano** gli scontri quotidiani (bestie,
  briganti), i lavori e le piccole commissioni; degli scontri solo le svolte: la prima vittoria da cavaliere, una
  creatura di leggenda, una ferita grave, il cavallo perduto.
- **Prosa**: paragrafi per temi (le contese, le casate, il cavaliere, il seguito), i fatti più pesanti per capitolo,
  connettivi e rimandi al prima («assediata due Tempi prima»), casate col soprannome alla prima comparsa. Varianti
  scelte col seme, evitando quelle usate negli ultimi 3 capitoli (32 per le frasi di cornice).
- **Respiro** (chiesto dall'utente, 6/12/2026): i fatti importanti portano una conseguenza (chi guadagna, chi perde);
  le guerre che durano hanno un bilancio («la bilancia pendeva dalla parte…») e, se tacciono, una riga («non giunsero
  notizie»); a fine capitolo la situazione (guerre aperte, rocche passate di mano); il cronista nota quando il cavaliere
  serve due casate in guerra fra loro. Un capitolo si chiude se il Tempo ha peso ≥ 9, altrimenti si fonde col successivo.
  Lunghezza misurata: ~180 parole in media nei capitoli con fatti, fino a ~300 nei più ricchi (la cronaca produce
  pochi fatti grandi per Tempo, soprattutto razzie: più lunghi vorrebbe dire riempire).
- **Proemio** (chiesto dall'utente, 7/12/2026): la prima pagina, solo nelle Storie nuove, scritta all'inizio della
  Veglia e aperta da sola (gioco fermo finché non si chiude); poi resta nel libro, prima di «Come stavano le cose». Nomi
  veri della partita (cavaliere, età, borgo, casata col soprannome, Tempo), ~280 parole in sei paragrafi a due varianti:
  il regno, la Carta e la strada, la gente, forza e riposo e oro, il tempo che scorre. Nessuna istruzione esplicita.
  I capitoli si numerano dal primo racconto: proemio, apertura e «Prima di queste pagine» non hanno numero.
- **Salvataggio**: solo gli appunti (al più 24 per capitolo) e le varianti usate; la prosa si riscrive uguale a ogni
  lettura. Misurato: 2–4 KB per Luce.
- **Dove si legge**: diario, sezione «Libro» (tasto 0), dal capitolo più recente; «Leggi il libro» nell'epilogo e alla
  morte. Una riga in cronaca quando si chiude un capitolo.
- **Soglie della verifica**: frasi identiche ≤ 3 %; trigrammi già visti nei 3 capitoli prima ≤ 30 %; varianti riusate
  entro 3 capitoli ≤ 10 %; ≤ 6 KB per Luce; ≤ 15 ms per capitolo.
