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

### 2.4 Ritiro volontario (in prova: l'utente deve ancora confermarlo)

- In Sandbox, o ad arco compiuto o fallito, dopo l'investitura, il cavaliere può **ritirarsi**: dal diario (Cronaca,
  «Il tuo nome») o da un luogo amico (locanda, monastero, covo), con conferma.
- Si apre la pagina di fine partita in versione **epilogo**: titolo, rango, giorni, casata, incarichi, seguito, Onore,
  «come lo ricorderanno» (dal titolo o dall'Onore).
- La Storia **non si cancella** come alla morte: resta nel menu («ritirato» nella riga del salvataggio) e riaprendola si
  rilegge l'epilogo, senza più giocare né salvare.
- Isolato per poterlo togliere: `Archi.puoRitirarsi` / `ritira` / `ritirato` in `js/archi.js`; in `main.js`
  `ritiroPossibile`, `chiediRitiro`, `opzioniRitiro`, il ramo `ritiro` di `mostraEpilogo` e una riga in `init`.

## 3. Stato nel salvataggio

```js
Archi = {
  arco: 'sandbox' | 'campagna' | 'profezia',     // scelto al menu, non cambia
  capitolo: 0,                                    // indice del capitolo/atto in corso (o compiuti)
  stato: 'attesa' | 'aperto' | 'compiuto' | 'fallito',
  dal: giorno,                                    // da quando è in quello stato
  gesta: { scontri: { [esito]: n }, nemici: { [categoria]: { vinti, luoghi: { [nome]: n } } }, fughe, rese, ... },
  titolo: null | { id, testo, dal, punteggio },  storiaTitoli: [{ testo, dal, al }],
}
```

Salvataggi di prima: arco Sandbox, gesta vuote (si ricostruisce quel che si può da `Incarichi.chiusi` e dallo stato del
cavaliere; gli scontri passati no).

## 4. File (proposta)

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

## 5. Rischi

- [Probabile] **Titoli banali o sempre gli stessi**: con poche gesta vince sempre la stessa famiglia (in un mondo pieno di
  lupi, «cacciatore di lupi»). Si misura con storie simulate nella verifica e si tara il catalogo.
- [Probabile] **Capitoli che si accavallano con gli incarichi** già aperti nello stesso luogo: la macchina dei capitoli
  usa `Incarichi.conflitti` prima di aprire.
- [Certo] **Senza contenuti gli archi Campagna e Profezia sono vuoti**: la struttura si consegna con un capitolo di prova;
  il gioco vero arriva con il catalogo della sessione Missioni.
- [Ipotesi] Il luogo del titolo («di Vorn») può cadere su un luogo anonimo (un sito senza nome): in quel caso il titolo
  usa la regione della casata o la forma senza luogo.
