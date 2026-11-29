# ATTENZIONE: contiene anticipazioni — l'utente non lo legge

> Documento di progetto degli **incarichi** e degli **eventi** che il giocatore scopre giocando. L'utente gioca «al
> buio» (deciso il 28/11/2026): qui sta tutto ciò che non deve sapere prima. Nei messaggi all'utente, nelle PR e nei
> commit solo stato e numeri, mai nomi, trame, luoghi, condizioni o ricompense. I punti di prova per l'utente restano
> generici. Se segnala un difetto: la correzione, senza spiegare la meccanica.

## 1. Sistema

Motore `js/incarichi.js` (script classico, senza grafica: globale `Incarichi`), catalogo `js/data/incarichi.js`,
aggancio nel 3D in `js/3d/main.js` (blocco «Incarichi»), verifica `tools/verifica_incarichi.js`. Schema completo in
testa a `js/incarichi.js`.

- **Grafo di tappe.** Un incarico è un insieme di tappe; ogni tappa ha un posto (`dove`), eventualmente un'ora
  (`ore`), un testo e delle scelte. Una scelta porta a un'altra tappa, a una fine (`riuscito`, `fallito`) o resta
  ferma («Non ora»). Varianti di scelta: `vai` (fisso), `caso` (rami con probabilità), `combat` (scontro nel riquadro;
  ogni esito porta a una tappa: vittoria, sconfitta, fuga, resa, stallo, morte, `altrimenti`). Effetti degli eventi
  (`js/events.js`) dentro le scelte; `minuti` per il tempo.
- **Posti.** `porta` (ruolo di una porta del borgo di partenza: stalla, taverna, mercato, saladarmi, commissioni,
  cappella, guaritore, palazzo; stesso raggruppamento di `vegliaEventoPer`, vale anche dopo la Veglia); `sito` (tipi di
  `carta.siti`, il più vicino al borgo di partenza, legato all'accettazione e salvato); `fuori` (oltre `oltre` m dal
  borgo di partenza e fuori dai luoghi abitati); `qui` (segue subito la tappa precedente, senza «Non ora»).
- **Come si ricevono.** Alle porte del borgo di partenza la carta ha una scelta in più («L'oste ha una richiesta»); la
  prima volta che un incarico diventa disponibile esce una voce negli avvisi (`offerta.voce`). Requisiti in
  `requisiti(ctx)`; un incarico con un sito che il mondo non ha non si offre.
- **Come si seguono.** Diario, Propositi: titolo, proposito della tappa corrente (cosa, mai come), direzione e cammino
  verso il sito della tappa (per una tappa «fuori», verso il sito che viene dopo), «di notte» se la tappa ha l'ora,
  tempo che resta; gli ultimi tre chiusi con «compiuto» o «fallito». Negli avvisi un consiglio quando restano meno di
  12 ore. Cronaca: accettato, compiuto, fallito.
- **Come si chiudono.** Riuscito (ricompensa dell'incarico o della scelta), fallito (conseguenze di `fallimento`),
  scaduto (come fallito, controllato ogni secondo reale). Ricompense: oro, Onore, un oggetto (zaino o slot vuoto),
  Esperienza.
- **Esperienza.** Ogni ricompensa porta già i suoi punti. Finché `Knight.aggiungiEsperienza(punti, chiave)` non esiste,
  il motore li accumula in `Incarichi.espInAttesa` (salvato): al suo arrivo si accreditano. La chiave
  (`incarico.<id>`) serve al calo per ripetizione (docs/EARLY_GAME.md §2).
- **Limiti per incarico intero, su qualunque strada** (`Incarichi.LIMITI`): Veglia oro +5, Onore ±1, Esperienza 10;
  dopo l'investitura oro +30, Onore ±2, Esperienza 25. Riferimento: l'investitura costa 10 oro, una giornata di lavori
  nel borgo ne rende 6–7.
- **Solo Storia.** In Libera niente incarichi.

## 2. Verifica automatica (la prova principale)

`node tools/verifica_incarichi.js` (con `--dettagli` anche le probabilità degli scontri). Esce con 1 se qualcosa non va.

1. **Struttura**: tappe e destinazioni esistono; ogni tappa si raggiunge; da ogni tappa si arriva a una fine anche
   senza scelte con requisiti (niente vicoli ciechi); la riuscita si raggiunge; il fallimento pure (strada o scadenza);
   ogni scontro ha una tappa per ogni esito; tipi di posto, ore, nemici noti; probabilità che sommano a 1; nessuna
   tappa «qui» con «Non ora».
2. **Tutte le strade col motore vero**: ogni scelta, ogni ramo a caso, ogni esito di scontro forzato, negli stati
   garzone e scudiero (Veglia) o cavaliere (dopo): ogni strada finisce in meno di 30 tappe senza eccezioni; oro, Onore
   ed Esperienza restano nei limiti.
3. **Scadenza**: accettato e lasciato lì, non scade prima del tempo e scade dopo, come «scaduto».
4. **Simulazione**: 400 partite a scelte casuali col combattimento vero: ognuno riesce almeno una volta.
5. **Salvataggio**: un incarico aperto sopravvive a `toJSON`/`fromJSON` con i luoghi legati.
6. **Scontri** (informativo): vittorie su 500 scontri per stato; sotto il 15 % un avviso.

## 3. Catalogo

### Lotto 1 (sistema + 3 di prova, 29/11/2026)

| id | fase | offerto | posti | tempo | strade (riescono / falliscono) |
|---|---|---|---|---|---|
| `veglia.fagotto` | Veglia | taverna, di giorno | fuori (600 m) → villaggio | 2 giorni | 34 (16 / 18) |
| `veglia.ovile` | Veglia, da scudiero | stalla, di giorno | ovile, di notte | 36 ore | 36 (32 / 4) |
| `errante.debito` | dopo l'investitura | mercato, di giorno | mulino (entro 9 km) o villaggio, di giorno → mercato | 3 giorni | 25 (14 / 11) |

**Il fagotto della vedova** (consegna, scelta morale). L'oste affida un fagotto per la vedova del villaggio più vicino.
Appena fuori dal borgo un ladruncolo lo pretende: affrontarlo (vittoria, fuga o stallo: si prosegue; sconfitta o resa:
fallito), scappare (55 % si prosegue) o cederlo (fallito). Alla vedova: consegnare (3 oro) o sbirciare: dentro un
borsellino; richiudere e consegnare (3 oro) o tenerlo (+4 oro, Onore −1, fallito). Esperienza 4 (1 se fallisce).

**Una notte all'ovile** (protezione, guai notturni). Solo da scudiero. Lo stalliere chiede di vegliare il gregge del
cugino all'ovile più vicino. Di notte, all'ovile: vegliare (65 % arriva la bestia), fuoco e ronda (40 %, Forza −8),
dormire sotto il carro (50 % agnello perso). La bestia (lupo): vittoria o stallo → alba; fuga o resa → agnello perso;
sconfitta (svenimento nella Veglia) → fallito; gridare col tizzone 50/50. All'alba: paga (3 oro) o rifiutarla (Onore
+1). Agnello perso: dire la verità (1 oro) o giurare il falso (3 oro, Onore −1). Esperienza 5 (3 con l'agnello perso).
Lo scontro col lupo vale come prima battaglia.

**Il debito del mugnaio** (riscossione, scelta morale). Dopo l'investitura il mercante chiede di riscuotere 12 monete
da un mugnaio (il mulino più vicino entro 9 km, altrimenti il villaggio più vicino); 5 sono del cavaliere. Il mugnaio ha
un figlio malato. Pretendere (70 % paga, 30 % escono i figli coi forconi: predone; vittoria → paga, fuga o stallo →
ritorno, sconfitta o resa → fallito), concedere tempo (ritorno). Con le monete: consegnarle (5 oro) o tenerle (+12 oro,
Onore −1, fallito). Senza: saldare di tasca propria (−12 oro, Onore +1) o chiedere pietà (40 % riuscito con Onore +1,
60 % fallito). Esperienza 8 (6 o 2).

**Scontri misurati** (500 per stato, pianura): ladruncolo — garzone a mani nude vince 56 %, scudiero col coltello 71 %;
lupo — garzone 61 %, scudiero 84 %; predone — cavaliere con spada e giaco 67 %. Prima di questo lotto i nemici umani
avevano la sfida della scala vecchia (9–13): nemmeno il cavaliere ne batteva uno; ritarati sulla scala delle bestie
(`js/data/enemies.js`: ladro 4 e timido, predone 7, banda 8 in branco, soldato 8, cavaliere avversario 9).

### Lotti successivi (proposta)

- **Lotto 2, Veglia** (4–5): bestia smarrita da ritrovare (sito o fuori, di sera), messaggio per la sentinella o
  l'ospizio di valico, erbe per il guaritore (fuori, di giorno, bosco), una rissa in taverna (scelta morale), un furto
  nel borgo (ricerca fra le porte).
- **Lotto 3, dopo l'investitura** (5–6): scorta di un carro sulla strada (aggancio coi veicoli), pellegrino all'eremo o
  al monastero, rovine di notte, approdo e barca, voce che porta a un'altra voce (incarichi intrecciati).
- **Eventi casuali** (8–12): di viaggio (fuori dai luoghi, come gli incontri: pioggia improvvisa, ponte rotto, viandante
  ferito, borsa trovata, scorciatoia sbagliata), di luogo (alle porte dopo la Veglia), alcuni negativi (furto nel sonno,
  cibo guasto, cavallo azzoppato), coi controlli della stessa verifica.
