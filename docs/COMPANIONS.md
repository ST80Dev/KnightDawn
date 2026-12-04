# Knight Dawn — Seguito e covi (G5)

> **Stato:** design approvato (4/12/2026, PR #449); logica pura fatta (G5 passo 2, §10); interfaccia: passo 3. Base: `docs/GDD.md` §2 *Seguito* e
> §3 *Compagnia e covi* (la revisione con l'utente del 30/11/2026 in testa a quella sezione prevale sul resto del GDD).
> Tutti i numeri sono **[DA BILANCIARE]** e stanno, nel codice, in una sola tabella (`SEGUITO`). Gli eventi che danno o
> tolgono apprendista e compagni, e i loro testi, stanno in `docs/MISSIONI.md` (l'utente non lo legge): qui solo le regole.

## 0. Principi

- **Narrativo, non gestionale.** Nessuna economia di produzione, nessuna truppa, nessun ordine individuale. Il seguito è
  un'**unità integrata** col cavaliere: dà modificatori, chiede paga, ha umori; i covi sono pochi rifugi con un custode.
- **Il cavaliere è il POV**: la sua morte chiude la partita; il seguito non lo salva per sempre e non gioca da solo.
- **Tempo**: tutto si conta in **giorni** del calendario (`Calendar`) e si regola a ogni **Diario** (25 giorni), come la
  paga del giuramento (`FEDELTA.paga` in `js/mondo/fazioni.js`). Niente timer in tempo reale.
- **Tutto nel salvataggio** come JSON puro dentro `Knight` (campo `seguito`), regole senza grafica (CLAUDE.md regola 9).

## 1. Quanti per livello

| Livello (`Knight.rango`) | Apprendista | Compagni d'arme | Covi |
|---|---|---|---|
| Garzone, Scudiero (Veglia) | — | — | — |
| Cavaliere Errante | 1 | 1 | — (solo stalla in locanda) |
| Cavaliere Esperto | 1 | 2 | 1 |
| Cavaliere Maestro | 1 | 3 | 2 |
| Cavaliere Veterano, Leggenda | 1 | 3 | 3 |

Coerente con la colonna «Sblocca» di `docs/EARLY_GAME.md` §2. Un livello perso (non succede oggi) non caccia nessuno:
blocca solo nuovi ingaggi.

## 2. Apprendista

- **Slot unico.** Si ottiene **solo per evento** (catalogo in `docs/MISSIONI.md`): non si compra, non si cerca in taverna.
- **Stato**: nome, origine (dall'evento), `dal` (giorno), `crescita` 0–100, `stadio` (ragazzo → garzone d'armi → scudiero a
  crescita 35 e 70), due tratti nascosti 0–100: **lealtà** e **ambizione**, `salute` 0–100.
- **Niente paga in oro**: mangia e dorme col cavaliere (nessun pasto in più da gestire). La lealtà sale coi Diari passati
  insieme (+3), con le vittorie (+2) e con l'Onore del cavaliere ≥ +2 (+2 a Diario); scende con le sconfitte (−3), con gli
  atti disonorevoli (−5 per punto di Onore perso) e lasciandolo in un covo a lungo (−2 a Diario oltre il secondo).
- **Crescita**: +4 a Diario con il cavaliere, +2 a scontro vinto, +1 a incarico compiuto; massimo 100.
- **Effetti** (per stadio 1/2/3): in combattimento +0,25/+0,5/+0,75 al vigore dell'unità (§4); porta qualcosa: **+1/+2/+2
  posti nello zaino**; dallo stadio 2 nelle Scene tiene il cavallo (prova di aggancio per la grafica, §6).
- **Uscita per evento**: dopo almeno **4 Diari** con lui, a ogni Diario c'è una probabilità d'uscita (2 % + 1 % per
  Diario oltre il quarto + 4 % per stadio, al massimo 20 %). L'evento d'uscita si sceglie dai tratti: lealtà alta e
  ambizione alta → fonda una sua compagnia (resta come notizia e contatto); ambizione alta e lealtà bassa → reclamato da
  una casata o se ne va per la sua strada; lealtà alta → chiede la benedizione per partire; lealtà sotto 15 → se ne va di
  notte. Può anche **morire in combattimento** (§4). Dopo l'uscita lo slot si riapre: un altro arriverà solo per evento.
- **Ogni apprendista è unico**: nome e origine dall'evento, nessuna ricomparsa identica.

## 3. Compagni d'arme

### 3.1 Archetipi e ingaggio

| Archetipo | Dove si trova | Paga a Diario (novizio / provato / veterano) | Ingaggio |
|---|---|---|---|
| **Lama** | taverne dei borghi, accampamenti di soldati | 6 / 9 / 12 oro | 1 Diario anticipato |
| **Ombra** | taverne delle città, accampamenti di mercanti | 5 / 8 / 11 oro | 1 Diario anticipato |
| **Conoscitore** | città, monasteri, eremi | 7 / 10 / 13 oro | 1 Diario anticipato |

- **Uno per archetipo**, al massimo 3 insieme (e non oltre il limite del livello, §1).
- **Assoldare**: dalla Carta del cronista della taverna o del luogo, «Cercare uomini d'arme». In ogni luogo adatto c'è
  **al più un candidato per Diario**, scelto dal seme del mondo, dal luogo e dal Diario (stesso mondo, stesso giorno,
  stesso candidato), con nome, grado e indole visibili prima di pagare. Alcuni compagni arrivano invece da **eventi e
  incarichi** (catalogo in `docs/MISSIONI.md`); le loro regole sono le stesse.
- **Porte della reputazione** (`docs/FACTIONS.md` §4b): nei luoghi di una fazione con stima ≤ −2 nessuno si fa assoldare;
  con un **Onore ≤ −2** i Conoscitori rifiutano, le Ombre chiedono +2 oro a Diario.
- **Indole** (nascosta fino al primo Diario insieme, poi scritta nel diario): **leale** (60 %) o **venale** (40 %). Decide
  come finisce la fedeltà a zero (§3.3).
- **Grado**: novizio → provato a 5 scontri vinti insieme → veterano a 15. Al passaggio il compagno chiede la paga nuova
  (dal Diario dopo): rifiutare è un ritardo breve (§3.3).

### 3.2 Paga

- Si paga **a ogni Diario**, in automatico dall'oro del cavaliere, al primo cambio di Diario (stessa cadenza della paga
  del signore). Se l'oro non basta si paga chi si può, nell'ordine d'ingaggio; gli altri vanno **in ritardo**.
- **Arretrati**: si saldano in ogni momento dalla Carta del cronista (o al covo); saldare riporta il compagno a «pagato».
- **Compagno lasciato al covo** (alloggio, §5): mezza paga, nessun effetto in viaggio e in combattimento.

### 3.3 Fedeltà

Fedeltà 0–100, partenza 60. A ogni Diario: pagato +5 (fino a 90), vittorie condivise +2 ciascuna (al massimo +6), Onore
del cavaliere ≥ +2: +2 per le indoli leali. Atti disonorevoli: −5 per punto di Onore perso (solo le indoli leali).

| Stato | Quando | Effetto |
|---|---|---|
| **Pagato** | nessun arretrato | effetti pieni |
| **Ritardo breve** | 1 Diario non pagato | effetti **dimezzati**, fedeltà −10 a Diario |
| **Ritardo lungo** | 2 Diari non pagati | effetti nulli, fedeltà −20 a Diario; **evento di confronto** (catalogo in `docs/MISSIONI.md`): saldare con un Diario in più, promettere (Onore in gioco), lasciar andare |
| **Fedeltà a zero** | o 3 Diari non pagati | **leale** → se ne va in silenzio, gli arretrati restano un debito d'onore (Onore −1 se mai saldati entro 4 Diari); **venale** → **tradimento**: se ne va portando via fino a metà degli arretrati in oro, oppure vende ai nemici dove sei (stima −1 con la sua nuova fazione, la notizia corre) |

- **Recupero** (quasi sempre possibile): per 6 Diari dopo l'uscita il compagno resta «rintracciabile» nel luogo dove fu
  assoldato; lì un evento permette di riprenderlo saldando gli arretrati (× 2 dopo un tradimento) e ripartendo da fedeltà
  40. Un traditore non ripreso entro 6 Diari, di rado (10 %), torna come **nemico** in un incontro (catalogo in
  `docs/MISSIONI.md`): nessun antagonista permanente fuori dagli eventi.
- **Congedo**: con la paga in regola nessun costo e il compagno resta riassoldabile; con arretrati non saldati: Onore −1.

### 3.4 Salute e morte

- Ogni membro del seguito ha **Salute 0–100**. Guarisce come il cavaliere quando si dorme (stessa regola delle soste), il
  doppio con un Conoscitore o in un alloggio del covo.
- **Ferito** (Salute < 30): effetti dimezzati. A **0** muore.
- **La morte del seguito viene sempre prima di quella del cavaliere** (decisione del mandato): se in un Round un colpo
  porterebbe il cavaliere a Salute 0 e c'è un membro del seguito in piedi, quello **si getta davanti al colpo**: il colpo
  pieno va su di lui (il cavaliere resta a 1 di Salute). **Una sola volta per scontro**; chi intercetta è, nell'ordine, la
  Lama, poi gli altri compagni, poi l'apprendista. Senza nessuno in piedi il cavaliere muore come oggi.
- Morti e uscite si scrivono nel diario del cavaliere; la morte di un compagno abbassa di 10 la fedeltà degli altri,
  quella dell'apprendista di 5.

## 4. Il seguito in combattimento

Modificatori **sull'unità** nella formula di Round (`docs/COMBAT.md` §5, `Combat._formulaRound`), con effetti pieni
(dimezzati per ritardo breve o ferita, nulli per ritardo lungo). Nessuna scelta individuale nel riquadro: il riquadro
mostra il seguito nella colonna del cavaliere con le sue barre di Salute.

| Chi | Al vigore (Slancio) | Altro, in combattimento |
|---|---|---|
| **Lama** (nov./prov./vet.) | +0,1 / +0,125 / +0,15; nei terreni aperti (pianura, collina) +0,05 in più | prende su di sé il 10 % delle ferite del cavaliere |
| **Ombra** | +0,05 / +0,1 / +0,1 | fuga: +15 / +20 / +25 % di riuscita; contro un'imboscata il primo Round non si perde Slancio |
| **Conoscitore** | — | ferite del cavaliere −5 / −7,5 / −10 %; a fine scontro cura Salute +2 / +3 / +4; «Chiedere parlamento» anche con Onore +1 |
| **Apprendista** | +0,05 / +0,1 / +0,1 | — |

- Il seguito prende anche colpi suoi: a ogni Round in cui il cavaliere è ferito, ogni membro presente ha il 35 % di
  probabilità di prendere un colpo pieno (sulla sua Salute). Così compagni deboli e lunghi scontri costano.
- **Fatica**: il seguito non ha Forza propria; la fatica del cavaliere non cambia.
- **Taratura** (G5 passo 2, misura del 4/12/2026, `node tools/verifica_seguito.js --misura`, 2000 scontri, cavaliere con
  spada, giaco e scudo di legno, Forza e Salute piene, pianura). Il vigore è piccolo di proposito: **+0,25 di vigore vale
  circa +11 punti** di vittorie alla pari. Obiettivo verificato in automatico: seguito pieno di veterani pagati **+10…+20
  punti** contro il cavaliere avversario. (Il duello senza seguito oggi si vince il ~48 %, non il 36 % scritto in
  `docs/COMBAT.md` §5: misura di prima delle ultime modifiche al combattimento.)

| Nemico | Seguito | Vittorie senza → con | Salute persa senza → con |
|---|---|---|---|
| cavaliere avversario | 3 veterani | 50 → 65 % | 24 → 13 |
| cavaliere avversario | 3 novizi | 49 → 60 % | 24 → 17 |
| cavaliere avversario | 3 veterani + apprendista scudiero | 49 → 69 % | 24 → 12 |
| predone / soldato | 3 veterani | 88 → 93 % / 83 → 89 % | 5 → 1 / 12 → 5 |
| orso | 3 veterani | 48 → 60 % | 33 → 20 |
| **3 cavalieri di fila, senza riposo** | 3 veterani | morte **92 → 15 %** (intercettazione in 28 % delle serie) | — |

  Il seguito salva soprattutto negli scontri di fila (meno ferite e l'intercettazione): voluto, ma da riguardare giocando.

**Fuori dal combattimento** (piccoli, nessun pulsante in più):
- **Ombra**: Forza del viaggio −10 % in bosco, palude, montagna; nella Carta del cronista «Chiedi notizie» pesca una voce in
  più; di notte con l'Ombra gli incontri nel sonno all'aperto −25 %.
- **Conoscitore**: recupero di Salute nel sonno ×1,5 per tutti; reputazione: un dono o un
  incarico compiuto per una fazione +0 → +1 una volta per Diario quando il guadagno sarebbe stato 0 per arrotondamento (da
  rivedere con G4).
- **Lama**: nelle Scene i nemici deboli (ladro, cani) evitano lo scontro il 30 % delle volte.

## 5. Covi

### 5.1 Dove

- **Si riprendono luoghi già nel mondo generato** (`js/mondo/siti.js`), mai costruiti da zero:

| Luogo del mondo (tipo, variante) | Stalla | Deposito | Alloggio | Volieria (più avanti) | Ripresa |
|---|---|---|---|---|---|
| luogo abbandonato, **torre** | 1 cavallo | sì | sì | **ottima** | 40 |
| luogo abbandonato, **maniero** | 3 cavalli | sì | sì | sì | 70 |
| luogo abbandonato, **casale** | 2 cavalli | sì | sì | no | 30 |
| rovina, **torre** | 1 cavallo | sì | sì | sì | 50 |
| rovina, **castello** | 3 cavalli | sì | sì (costa il doppio) | sì | 90 |
| rovina, **chiesa** | — | sì (cripta) | sì | no | 40 |
| rovina, **villaggio** (villaggio abbandonato) | 2 cavalli | sì | sì | no | 35 |
| **grotta** | — | **sì, il più nascosto** | sì | no | 25 |

- **Terre amiche o neutrali**: il luogo dev'essere in terra di nessuno o di una fazione con stima ≥ 0 (con il giuramento:
  le terre della propria casata e dell'unione sempre). Non si riprende un luogo che è meta di un incarico aperto o sede di
  un accampamento.
- **Ripresa** = oro della colonna × fattore per covo: 1° ×1, 2° ×2, 3° ×3. Serve il livello (§1). Riprendere costa
  anche **1 giorno** (si sgombera, si sistema).
- Un luogo ripreso **esce** dai luoghi degli eventi casuali e degli incarichi (non si trovano più briganti nel proprio covo).
- Se la terra **cambia padrone** (G4, il mondo che si muove) e diventa di una fazione con stima ≤ −2, il covo resta tuo ma
  il custode chiede **paga doppia** e l'alloggio non vale come riparo sicuro finché la cosa dura. Nessuna confisca.

### 5.2 Strutture

Le strutture del covo sono quelle della colonna del luogo; ciascuna si **sistema una volta** (oro) e poi funziona finché il
custode è pagato.

| Struttura | Sistemare | Cosa fa |
|---|---|---|
| **Stalla** | 15 oro | Si **lascia il cavallo** (con le sue bisacce piene: restano con lui) e si prosegue a piedi; si riprende tornando. Senza cavallo con sé, al mercato si **compra un cavallo nuovo senza permuta**: il cavaliere può avere più cavalli, uno con sé e gli altri nelle stalle. Il cavallo in stalla recupera tutto il Vigore. |
| **Deposito** segreto | 10 oro | Oggetti particolari fuori dallo zaino: **12 posti** (grotta 18). Non si perdono in una sconfitta o in un furto. |
| **Alloggio** | 20 oro (castello in rovina 40) | Dormire «al coperto» (come la capanna, senza i guai); Salute nel sonno ×2 per tutti; si possono **lasciare compagni e apprendista** (mezza paga, nessun effetto finché restano). |
| **Volieria** | 25 oro | **Più avanti, con G4** (notizie che si propagano): le notizie della zona arrivano più in fretta; si paga il custode a distanza. Ora solo nella tabella. |

Tolte o rinviate (revisione del 30/11/2026): fucina, dispensa, archivio.

### 5.3 Custode e degrado (ammorbidito)

- Ogni covo ha un **custode pagato**: **3 oro a Diario**, più **1 a Diario per ogni cavallo in stalla** (biada). Si paga
  **in anticipo** al covo, fino a **6 Diari**; poi si scala a ogni Diario. (Con la volieria, più avanti, anche da lontano.)
- **Senza paga** (anticipo finito), un passo per Diario, sempre recuperabile:

| Diari non pagati | Cosa succede |
|---|---|
| 1 | il custode resta e aspetta; nel diario, al ritorno, una riga |
| 2–3 | **il cavallo deperisce**: −15 % di Vigore massimo a Diario (fino a −45 %); torna pieno in 2 Diari di paga regolare |
| 4 | il custode se ne va; il covo resta tuo, il cavallo è ancora lì, magro |
| 5–6 | i compagni lasciati all'alloggio se ne vanno (come ritardo lungo); il deposito resta |
| 7 e oltre | **un oggetto del deposito sparisce a Diario** (il meno prezioso prima), e dal 9° il cavallo viene preso da qualcuno |
| 12 (una Luce) | covo **rioccupato** (briganti, eremiti o la casata del luogo): perso; ciò che restava nel deposito si può riprendere solo con un evento |

- **Tornare e saldare** (al massimo 3 Diari di arretrati) riporta il custode e ferma tutto. Le strutture non si rompono:
  niente costi di ripristino.

### 5.4 Stalla delle locande

- Arriva **insieme ai covi**: nelle taverne dei **borghi e delle città**, «Lasciare il cavallo all'oste»: **1 oro ogni 3
  giorni**, pagati in anticipo per quanto si vuole (fino a 2 Diari). Il cavallo in locanda recupera tutto il Vigore;
  le bisacce restano col cavallo.
- **Gratis** nei borghi della propria casata e dell'unione, dopo la prova del giuramento (`docs/FACTIONS.md` §3).
- **Oltre l'anticipo** il debito cresce (1 oro ogni 3 giorni). Al ritorno si salda. Con **2 Diari** di debito l'oste vende
  il cavallo e tiene il ricavato (la notizia aspetta nel diario).
- Nessun deposito né alloggio in locanda: per quelli serve un covo.

## 6. Interfaccia (G5 passo 3, fatta il 4/12/2026)

Tutto in `js/3d/seguito3d.js`; in `main.js` solo gli agganci (istanza dopo `ESCI`, controllo di ogni secondo in
`aggiornaAvvisi`, opzioni delle porte in `apriCronista` e `mostraEvento`, voce `covo` di `AZIONI_TASTO` e invito in
`cercaPortaVicina`, sezione del diario, sonno in `dormiNelBorgo` e `dormiAllAperto`, Forza in `contaPercorso`, seguito
nel riquadro di combattimento).
- **Porte** (solo Storia, dopo l'investitura): taverne e ospizi dei borghi (Lama) e delle città (Ombra, Conoscitore),
  chiesa, foresteria, biblioteca e infermeria dei monasteri e porte degli eremi (Conoscitore): «Cercare uomini d'arme»
  (candidato del Diario, ex compagni da riprendere, debiti da saldare), «Parlare col tuo seguito» (arretrati, congedo).
  Taverne e stalle di borghi e città: la stalla dell'oste (5, 10 o 25 giorni; gratis nelle terre del proprio signore
  dopo la prova), riprendere il cavallo saldando il debito.
- **Covo**: tasto E entro 30 m dal centro di una rovina, di un luogo abbandonato o di una grotta: «guarda il luogo» (cosa
  si potrebbe sistemare, se si può riprendere e perché no) o «covo» (custode, strutture da sistemare, stalla, deposito,
  dormire da Vespri, compagni lasciati all'alloggio).
- **Accampamenti** di soldati (Lama) e di mercanti (Ombra): non hanno porte, quindi tasto E entro 30 m dal centro,
  «cerca uomini d'arme»: la stessa carta delle taverne. Gli accampamenti di briganti no.

- **Carta** (tasto M, Storia): i propri covi (stendardo verde col bordo d'oro) e i cavalli lasciati agli osti (ferro di
  cavallo), col nome; disegnati con il percorso del viaggio (`disegnaSegniCavaliere` in cartaVista.js).
- **Confronto**: la carta si apre da sola appena non ce n'è un'altra aperta.
- **Diario**: sezione «Seguito e covi» (8): apprendista, compagni (fedeltà a parole, indole dopo il primo Diario, Salute,
  paga, arretrati con il pulsante «Paga»), covi, cavalli dagli osti.
- **Combattimento**: chi viaggia col cavaliere compare sotto l'equipaggiamento, con ruolo e Salute; le righe del seguito
  (cure, intercettazione, caduti) nella cronaca dello scontro.
- **Compagni nella Scena** (5/12/2026, `js/3d/compagni3d.js`): apprendista e compagni seguono il cavaliere a piedi, in
  formazione dietro di lui (Lama a destra, Ombra a sinistra, Conoscitore in coda, apprendista vicino), con le figure
  delle persone (`persone3d.js`, una InstancedMesh propria) e la veste del colore dell'archetipo; la Lama con elmo e
  lancia. Niente cavalli per i compagni (un cavallo vale ~12 chiamate): **quando il cavaliere è in sella il seguito non
  si disegna** (decisione del cardine). Niente collisioni: seguono una formazione morbida e si posano sul suolo.
  Misura headless con 4 figure (seme 570549): borgo `&visita&centro=97042,80681` 120 → **121 chiamate**, 636.763 →
  641.959 triangoli; bosco `&prova&punto=bosco` 93 → **94 chiamate**, 814.239 → 819.435 triangoli (+0,6 %). Stima GPU:
  i 16 abitanti di un borgo valgono ~0,1 ms, quindi 4 figure ~0,03 ms (da confermare con F4, gruppo «resto»).

## 7. Stato nel salvataggio

```js
Knight.seguito = {
  apprendista: null | { id, nome, origine, dal, crescita, lealta, ambizione, salute, dove: 'con' | <idCovo> },
  compagni: [ { id, nome, tipo: 'lama'|'ombra'|'conoscitore', grado, vittorie, indole, fedelta, salute,
                paga, arretrati, dal, dove: 'con' | <idCovo>, luogo } ],
  ex: [ { id, nome, tipo, come: 'congedo'|'abbandono'|'tradimento'|'morte', giorno, arretrati, luogo } ],  // per il recupero
  covi: [ { id, sito, nome, dal, strutture: { stalla, deposito, alloggio, volieria }, anticipo, nonPagati,
            cavalli: [cavallo], deposito: [oggetto] } ],
  locande: [ { borgo, cavallo, pagatoFino, debito } ],
  ultimoDiario,   // Diario già regolato (paghe, fedeltà, custodi, uscite)
};
```

Regolazione **a ogni cambio di Diario**, deterministica dal seme, dal giorno e dagli id (stessa idea di `cronaca.js`):
ripreso a metà da JSON, lo stesso Diario dà lo stesso esito. Le partite vecchie leggono `seguito` assente come vuoto.

## 8. Rischi

- [Probabile] **Il seguito può rompere la taratura del combattimento**: +1 di vigore sposta molto le vittorie alla pari.
  Per questo i numeri si misurano in Node prima dell'interfaccia (obiettivo in §4) e l'intercettazione vale una volta per
  scontro: altrimenti ogni compagno diventa una vita in più.
- [Probabile] **L'economia è povera**: oggi un incarico dopo l'investitura rende 8–40 oro e il signore paga 5 oro a Diario.
  Tre veterani costano 36 oro a Diario più i custodi: si reggono solo con 2–3 incarichi a Diario. È voluto (il seguito
  pieno è da metà partita), ma va riguardato con i numeri degli incarichi di G4. **Deciso (4/12/2026): resta così per ora,
  si ribilancia con G4.**
- [Certo] **Più cavalli** cambiano un'abitudine del codice (`Knight.cavallo` unico, permuta automatica al mercato): la
  permuta resta quando il cavallo è con te; si compra senza permuta solo a piedi.
- [Probabile] **Pochi luoghi adatti**: 10–15 abbandonati, 15–20 rovine, 10–15 grotte per mondo, alcuni in terre ostili:
  basta per 3 covi, ma la scelta vicino a casa può mancare. Se serve, i casali si aggiungono fra i siti (Carte generate:
  `VERSIONE_GENERATORE`).
- [Ipotesi] I compagni visibili nella Scena possono costare più del budget nel bosco: si decide con la misura.

## 9. Decisioni (4/12/2026)

1. Intercettazione del colpo mortale: **sì, una volta per scontro** (chi intercetta prende il colpo e può morire).
2. Paga **automatica** a ogni Diario, con avviso nel riquadro avvisi e riga nel diario quando l'oro non basta.

## 10. Codice (G5 passo 2)

- `js/seguito.js` — globale `Seguito` e tabella `SEGUITO` (tutti i numeri): stato, ingaggio, paga e fedeltà a ogni Diario
  (`regola(oggi, ctx)` → `{ avvisi, cronaca, eventi }`), apprendista, covi, stalle delle locande, agganci per il
  combattimento e per l'interfaccia (`postiExtra`, `fattoreForza`, `fattoreSonno`, `fattoreIncontriSonno`, `deterrenza`,
  `dormi`). Script classico, senza grafica.
- `js/data/compagni.js` — nomi, archetipi, righe del diario e degli avvisi.
- `js/combat.js` — legge il seguito (`state.seguito`, null senza nessuno: combattimento identico a prima); `opts.imboscata`.
- `js/knight.js` — posti dello zaino con l'apprendista; il vecchio campo `compagni` non c'è più. `js/save.js` salva
  `knight.seguito`; i salvataggi di prima si caricano con il seguito vuoto. Più cavalli: quello con sé è `Knight.cavallo`
  (permuta al mercato solo per lui), gli altri stanno nelle stalle del covo e delle locande con le loro bisacce.
- `tools/verifica_seguito.js` — verifica in Node (regole, degrado, salvataggio) e misura del combattimento (`--misura`).
- Eventi (G5 passo 3, catalogo in `docs/MISSIONI.md`): arrivo e uscita dell'apprendista (`accogliApprendista`, eventi
  `apprendista.uscita`), confronto (`confronto(id, 'salda'|'prometti'|'lascia')`), voce venduta da un traditore
  (`tradimento.voce`: main.js decide la fazione), ex traditori che tornano come nemici (`ex[].nemico`).
