# Knight Dawn — Sistema di propagazione delle informazioni

> La definizione concettuale è in `docs/GDD.md` §3 *Propagazione delle informazioni*. Qui l'implementazione.
> **Stato (G4, dicembre 2026):** logica verificata in Node (`tools/verifica_notizie.js`) e collegata al gioco in Storia
> (`js/3d/main.js`, sezione «Notizie del mondo che si propagano»). I fatti li porta il ponte della cronaca. Numeri segnati [DA BILANCIARE].

## Scopo

Le notizie del mondo (fatti puntuali, voci, clima generale) raggiungono il cavaliere con ritardo, distorsione e
parzialità, in modo coerente con un'ambientazione medievale.

## API

`js/news.js` (script classico, senza grafica). L'API del 2D resta com'era:

```js
News.emit(payload, knownNow)   News.sa(tag)   News.saSu(tipo, faction?)   News.ultime(n)
News.propaga(passi)            // no-op: lo stato si legge dal Passo d'arrivo (sotto)
News.rumorAt(x, y, tag)        // no-op
News.toJSON()/fromJSON()       // ora con fatti, voci e certezze del cavaliere (i salvataggi di prima: nessun fatto)
```

Fatti che si propagano (G4):

```js
News.collega({ arrivi(f), nomeCasata(id), casate(), nomeLuogo(id), voce })   // chi gioca (main.js) o la verifica
News.fatto(f)                  // pubblica un fatto (uno per id) → il fatto o null
News.statoA(f, idLuogo, passo) // null | 'voce' | 'certa'
News.notizieA(idLuogo, passo)  // [{ fatto, certezza, testo }], le più recenti prima
News.ascolta(idLuogo, passo)   // il cavaliere impara quel che si sa lì → le notizie nuove per lui
News.sulPosto(x, z, passo)     // di persona: i fatti vicini diventano certi
News.saFatto(id)               // null | 'voce' | 'certa'
News.climaA(idLuogo, passo)    // frasi vaghe dei fatti grandi non ancora arrivati lì
News.racconta(idLuogo, passo)  // un passante o un oste: la notizia più recente del luogo che il cavaliere non sa
News.notizieDelCavaliere()     // [{ fatto, certezza, testo, corretta }] per il diario (corretta: prima voce, poi certa)
News.preparaArrivi(passo, n)   // calcola in anticipo gli arrivi di n fatti vivi
News.testoVero(f), News.testoVoce(f, idLuogo)
```

Quando il cavaliere sa un fatto per certo, nasce anche un token `fatto.<id>` (tipo `evento`): `News.sa('fatto.<id>')`
e `News.ultime()` lo trovano.

### Il fatto

Formato concordato con il «mondo che si muove» (la simulazione delle casate, `docs/FACTIONS.md`). La simulazione
ritorna i fatti di ogni giro; un ponte in `js/3d/main.js` li pubblica con
`News.emit({ tipo: 'evento', tag: 'mondo.' + f.tipo, testo: f.testo, x, y, faction, fatto: f }, false)`: il token resta
legato al fatto e il cavaliere lo sa quando il motore delle notizie glielo fa sapere. In alternativa `News.fatto(f)`.

```
{ id, tipo, giorno, luogo: { id, nome, x, z }, casate: [id…], peso, esito, dati, testo, testoEsito }
```

- `id`: unico e stabile per seme. `tipo`: `guerra.dichiarata`, `guerra.finita`, `scaramuccia`, `razzia`,
  `assedio.iniziato`, `assedio.finito`, `borgo.preso`, `battaglia`, `ribellione`, `alleanza.fatta`, `alleanza.rotta`,
  `unione.formata`, `unione.sciolta`, `matrimonio`, `morte`, `erede`, `casata.estinta`, `carestia`.
- `giorno`: come `giornoDiGioco` in main.js (il Passo è giorno × 8). In alternativa `passo`.
- `luogo`: `{ tipo, id, nome, x, z }` con l'id della Carta e `tipo` (`'villaggio'` → `carta.siti`, il resto →
  `carta.luoghi`), oppure `id` già come `luogoInfo` in main.js (`'l<id>'`, `'s<id>'`); `x, z`
  in metri: l'origine dell'onda; nel luogo del fatto si sa subito. In alternativa `x, z` e `luogo` come stringa.
- `casate`: chi agisce per primo (i suoi corvi); anche `unione.<id>`, `citta.<id>`, `ordine.<n>`.
- `peso`: 1 locale, 2 regionale, 3 grande (anche il clima vago ovunque). `esito`: codice; `dati`: per i testi.
- `testo`: la verità, frase breve. Le voci scambiano i nomi delle casate che vi compaiono e gonfiano i numeri.
  Facoltativi i segnaposto `{c0}` `{c1}`… `{luogo}` `{n:chiave}` (con `numeri`).
- `testoEsito`: facoltativa, la frase dell'esito, a parte: nelle voci diventa incerta. `clima`: frase vaga facoltativa
  (se manca, una per tipo).

## Propagazione

`js/mondo/notizie.js` (modulo ES senza grafica) calcola, per fatto, il Passo d'arrivo della certezza in ogni luogo
abitato (`arriviNotizia(carta, x, z, { amiche })`): un'onda sulla griglia della Carta (1 km) con le regole del
cammino di `js/mondo/viaggio.js` (bioma fuori strada, salita, guadi; mare e laghi fermano, traghetti e rotte di mare
no). Il calcolo è al bisogno, la prima volta che si legge un fatto, e non si salva: ~10 ms a fatto.

| Regola | Valore [DA BILANCIARE] |
|---|---|
| `NOTIZIE.lentezza`: tempo di una notizia rispetto a un viaggiatore a piedi | ×2 |
| `NOTIZIE.strada`: sulle strade (mercanti, corrieri) | ×0,6 del tempo |
| Velocità che ne vengono, in piano | strada ~32 km/giorno, pianura ~15, bosco ~12, montagna ~8 |
| `NOTIZIE.voce`: la voce arriva dopo questa frazione del tempo della certezza | 0,5 |
| `NOTIZIE.corvo`: corvi della casata protagonista, in linea d'aria fra le sue rocche amiche (passate con `amiche`) | 15 km/Passo, partono 1 Passo dopo che l'onda tocca la prima |
| `News.REGOLE.durata`: per quanti Passi un fatto resta notizia (peso 1/2/3) | 200 / 400 / 800 (1, 2, 4 Diari) |
| `News.REGOLE.sulPosto`: distanza per vederlo di persona | 1,5 km |
| `News.REGOLE.climaDopo`: il clima dei fatti grandi si sente ovunque dopo | 8 Passi (un giorno) |
| `News.REGOLE.gonfia`: le voci gonfiano i numeri | ×1,5…3 |

### Tre livelli

1. **Certa**: nel luogo del fatto subito; altrove quando arriva l'onda; per il cavaliere anche andando sul posto.
2. **Voce**: fra metà del tempo d'arrivo e l'arrivo. Il testo ha sempre almeno una distorsione, la stessa nello
   stesso luogo: un nome di casata sbagliato, numeri gonfiati, esito incerto. «Si dice che…».
3. **Clima**: i fatti di peso 3, in forma vaga, dove la notizia non è ancora arrivata nemmeno come voce.

## Nel gioco (`js/3d/main.js`)

- `collegaNotizie()` dopo la Carta e le casate: arrivi da `arriviNotizia` (corvi: rocche della casata protagonista e
  delle sue alleate), nomi di casate, unioni, comuni, ordini e luoghi.
- `controllaNotizie()` nel controllo di ogni secondo reale (mai per fotogramma), solo in Storia: prepara gli arrivi di un
  fatto; entrando in un borgo, un villaggio o un monastero (`luogoQui`) il cavaliere ascolta (`News.ascolta`); ogni
  150 m di cammino guarda i fatti vicini (`News.sulPosto`).
- Ogni notizia nuova: riga nella cronaca, un foglio negli avvisi (al più 2 per ingresso), i nomi di casata che vi
  compaiono diventano noti (Conoscenza, anche quelli sbagliati di una voce).
- Passanti (una battuta della loro scaletta) e osti (taverne, locande e ospizi: «Chiedere notizie all'oste»)
  raccontano la notizia più recente del luogo abitato più vicino; se l'oste non ne ha, il clima.
- Diario, sezione «Notizie»: quel che il cavaliere sa, le più recenti prima (24), con quando, dove, certa o voce; la
  voce corretta quando arriva la certezza; in fondo il clima del luogo.

## Verifica

`node tools/verifica_notizie.js` (5 semi; `--semi N`; oppure un elenco). Per seme, fatti in ogni rocca, città e
monastero e in un villaggio ogni 15: nessun arrivo più svelto della strada o della barca; tempo che cresce con la
distanza (correlazione mediana ≥ 0,8); raggiunti esattamente i luoghi della stessa rete di viaggio; senza strade
più lento, montagna più lenta del bosco e il bosco della pianura; i corvi non ritardano mai e anticipano; voce →
certezza, testi senza segnaposto e diversi dal vero, il cavaliere che ascolta e va sul posto, durata, clima,
salvataggio; ms per fatto.

## Da fare

- Ascolto durante il viaggio sulla Carta (i luoghi attraversati senza entrare nella Scena).
- Spie e informatori, sogni e reliquie (dopo). Volieria del covo (G5).
- Il cavaliere come vettore: chi viene da lontano porta notizie (dopo).
