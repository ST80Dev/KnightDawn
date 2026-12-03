# Knight Dawn — Sistema di propagazione delle informazioni

> La definizione concettuale è in `docs/GDD.md` §3 *Propagazione delle informazioni*. Qui l'implementazione.
> **Stato (G4, dicembre 2026):** logica fatta e verificata in Node (`tools/verifica_notizie.js`); **non ancora collegata
> al gioco** (niente interfaccia finché l'utente non chiude il collaudo di G3). Numeri segnati [DA BILANCIARE].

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
News.testoVero(f), News.testoVoce(f, idLuogo)
```

Quando il cavaliere sa un fatto per certo, nasce anche un token `fatto.<id>` (tipo `evento`): `News.sa('fatto.<id>')`
e `News.ultime()` lo trovano.

### Il fatto

Lo crea il «mondo che si muove» (G4, sessione delle casate) e lo pubblica con `News.fatto(f)`:

```
{ id, tipo, passo, x, z, luogo, casate: [id…], testo, numeri, esito, peso, clima }
```

- `tipo`: `battaglia`, `assedio`, `morte`, `successione`, `matrimonio`, `alleanza`, `rottura`, `tradimento`, `razzia`,
  `carestia`… (elenco aperto).
- `passo`: `Calendar.passiTotali` quando accade (se manca, quello attuale). `x, z`: metri del mondo.
- `luogo`: `'l<id>'` (rocche, città, monasteri: `carta.luoghi`) o `'s<id>'` (villaggi: `carta.siti`), come `luogoInfo`
  in `js/3d/main.js`; lì il fatto è certo subito.
- `casate`: gli attori; la prima è la protagonista (i suoi corvi).
- `testo`: la frase vera, con segnaposto `{c0}` `{c1}`… (nomi delle casate), `{luogo}`, `{n:chiave}` (da `numeri`).
- `esito`: frase a parte, facoltativa (nelle voci diventa incerta). `peso`: 1 locale, 2 regionale, 3 grande (con il
  clima vago ovunque). `clima`: frase vaga facoltativa (se manca, una per tipo).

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

## Verifica

`node tools/verifica_notizie.js` (5 semi; `--semi N`; oppure un elenco). Per seme, fatti in ogni rocca, città e
monastero e in un villaggio ogni 15: nessun arrivo più svelto della strada o della barca; tempo che cresce con la
distanza (correlazione mediana ≥ 0,8); raggiunti esattamente i luoghi della stessa rete di viaggio; senza strade
più lento, montagna più lenta del bosco e il bosco della pianura; i corvi non ritardano mai e anticipano; voce →
certezza, testi senza segnaposto e diversi dal vero, il cavaliere che ascolta e va sul posto, durata, clima,
salvataggio; ms per fatto.

## Da fare

- Collegamento al gioco (con l'interfaccia, dopo il collaudo di G3): `News.collega` in `js/3d/main.js`, `ascolta`
  entrando in borghi e villaggi, `sulPosto` camminando, le notizie nella Carta del cronista; il nome di una casata
  sentito in una notizia la fa conoscere (Conoscenza).
- Spie e informatori, sogni e reliquie (dopo). Volieria del covo (G5).
- Il cavaliere come vettore: chi viene da lontano porta notizie (dopo).
