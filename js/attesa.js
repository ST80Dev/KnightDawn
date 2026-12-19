// Knight Dawn — «Attendi» (tasto T in Storia; idea dell'utente, regole dal cardine il 4/12/2026).
// Il cavaliere fermo (a piedi o in sella) lascia passare il tempo un Passo alla volta: calendario, fame, paghe, mondo
// che si muove, notizie e scadenze vanno avanti come camminando (main.js lascia girare i suoi controlli fra un Passo e
// l'altro). Ogni Passo: un poco di Forza (meno della notte, niente effetti del sonno), il cavallo riposa; di notte
// all'aperto, senza fuoco e nei biomi freddi, il gelo; all'aperto lo stesso rischio d'incontro per Passo del viaggio
// sulla Carta (meno accanto a un fuoco); nei luoghi sicuri nessuno. L'attesa si ferma da sola se succede qualcosa.
// Script classico, senza grafica né DOM (lo legge main.js come globale; verifica in Node: tools/verifica_attesa.js).
// Usa solo le API di Calendar (avanza, indiceNelGiorno, eNotte, CALENDAR.PASSI_PER_GIORNO): nessuna ipotesi sulla
// lunghezza della Luce.

const ATTESA = {
  forzaAperto: 4,          // Forza a Passo all'aperto [DA BILANCIARE]
  forzaRiparo: 6,          // al riparo: borgo, villaggio, monastero, capanna, covo
  geloPerPasso: 2,         // Salute a Passo di notte senza fuoco nei biomi freddi (~ il gelo di una notte all'addiaccio)
  // Incontro a Passo all'aperto: come un Passo di viaggio sulla Carta (EVENTI_VIAGGIO: tiro di giorno 10 % su strada,
  // 15 % fuori, di notte 20 %; metà incontri); accanto al fuoco come il bivacco (0,08 / 0,25 dell'addiaccio).
  incontro: { strada: 0.05, fuori: 0.075, notte: 0.10, fuoco: 0.32 },
  massimo: 8,              // al più un giorno di Passi per volta
};

const Attesa = {
  P: ATTESA,

  /** Probabilità di un incontro in un Passo d'attesa. amb: { sicuro, notte, strada, fuoco }. */
  probIncontro(amb) {
    if (amb.sicuro) return 0;
    const I = this.P.incontro;
    const p = amb.notte ? I.notte : amb.strada ? I.strada : I.fuori;
    return p * (amb.fuoco ? I.fuoco : 1);
  },

  /** Passi fino all'inizio dell'ora canonica `indice` (0 Prima … 4 Vespri): almeno 1, al più un giorno. */
  passiFinoA(indice) {
    const n = CALENDAR.PASSI_PER_GIORNO, i = Calendar.indiceNelGiorno();
    return ((indice - i) % n + n) % n || n;
  },

  /**
   * Un Passo d'attesa: il tempo, la Forza, il cavallo, la fame, il gelo e il tiro dell'incontro.
   * amb: { riparo, sicuro, fuoco, freddo, strada, incontri } · ganci: { giornata() → { testi }, rnd() }.
   * Ritorna { testi: righe da raccontare, incontro: bool }.
   */
  passo(amb, ganci = {}) {
    const P = this.P, testi = [];
    Calendar.avanza(1);
    Knight.forza.cur = Math.min(Knight.limiteForza(), Knight.forza.cur + (amb.riparo ? P.forzaRiparo : P.forzaAperto));
    // il cavallo riposa con il salto di tempo (Calendar._riposoCavallo)
    const g = ganci.giornata ? ganci.giornata() : { testi: [] };
    testi.push(...g.testi);
    const notte = Calendar.eNotte();
    if (notte && amb.freddo && !amb.fuoco && !amb.riparo) {
      Knight.salute.cur = Math.max(1, Knight.salute.cur - P.geloPerPasso);
      testi.push(`Il gelo della notte ti entra nelle ossa (Salute −${P.geloPerPasso}).`);
    }
    const rnd = ganci.rnd ?? Math.random;
    const incontro = !!amb.incontri && rnd() < this.probIncontro({ ...amb, notte });
    return { testi, incontro };
  },

  /**
   * Più Passi di fila (`passi`), fermandosi da sé: `ganci.dopo()` dopo ogni Passo ritorna un motivo per fermarsi
   * (notizia, avviso…) o null; `ganci.attendi()` (facoltativo, async) lascia girare il mondo fra un Passo e l'altro;
   * `ganci.ferma()` → true se il giocatore ha smesso. Ritorna { fatti, motivo: 'fine'|'incontro'|'smesso'|altro, testi }.
   */
  async esegui(passi, ambiente, ganci = {}) {
    const testi = [];
    let fatti = 0, motivo = 'fine';
    for (let i = 0; i < Math.min(passi, this.P.massimo); i++) {
      if (ganci.ferma?.()) { motivo = 'smesso'; break; }
      const r = this.passo(ambiente(), ganci);
      fatti++;
      testi.push(...r.testi);
      if (r.incontro) { motivo = 'incontro'; break; }
      if (ganci.attendi) await ganci.attendi();
      const m = ganci.dopo?.();
      if (m) { motivo = m; break; }
    }
    return { fatti, motivo, testi };
  },
};
