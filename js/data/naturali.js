// Knight Dawn — posti naturali singolari fuori strada (cardine, 14/12/2026, approvato dall'utente il 17/12: «essere
// incentivati a vagare»). Solo dati e logica, senza grafica né DOM: lo legge main.js (apriNaturale) e la verifica
// (tools/verifica_incarichi.js). I siti li posa il generatore (js/mondo/siti.js, sessione MONDO): carta.siti con
// { id, tipo: 'naturale', variante, x, z }, uno ogni ~3 km², fra 120 e 1500 m dalle strade; le forme sono in
// js/3d/naturali3d.js (sessione VEGETAZIONE). Anticipazioni: i dettagli stanno in docs/MISSIONI.md (l'utente non li legge).
//
// Ogni variante: nome, testo (com'è il posto), scelte. Una scelta: testo, minuti, costo di Forza (`forza`, negativo),
// `serve` (facoltativo: 'acciarino' | 'aPiedi'), esiti [{ p, testo, forza, salute, volonta, oro, pasto, rivela, traccia,
// nemico }]: le p di una scelta fanno 1. `rivela`: m di Carta scoperta attorno (Conoscenza); `traccia`: il posto
// nascosto più vicino (grotta, rovina, luogo strano) si fa sapere; `pasto`: conta come il pasto del giorno; `nemico`:
// uno scontro (Enemies). Un posto si sfrutta una volta ogni P.attesa giorni (registro dei ristori, Events). L'oro sta nel
// tetto dell'oro trovato vagando (Events.TETTO_VAGARE): gli esiti con più oro del rimasto oggi non si pescano.
// [Valori decisi da Claude, DA TARARE.]
const Naturali = {
  P: { attesa: 7, vicino: 6, traccia: 8000 },
  // Trovati e sentiti (cardine, 20/12/2026): un posto si segna sulla Carta passandoci entro `visto` m (o esaminandolo);
  // prima, una voce ne segna solo una zona di `zona.raggio` m, col centro spostato dal posto di `zona.scarto` × raggio
  // (sempre dentro). Chi ne sa: la gente del luogo abitato più vicino (perLuogo); in un luogo, al più `perGiorno` voci
  // così al giorno. [Valori decisi da Claude, DA TARARE: misure in tools/verifica_incarichi.js.]
  // Zona (21/12/2026, l'utente: i cerchi sembravano centrati sul posto): raggio 600 m, centro spostato del 45–85 %.
  S: { visto: 40, zona: { raggio: 600, scarto: [0.45, 0.85] }, perGiorno: 3 },
  VARIANTI: {
    albero: {
      nome: 'Il grande albero',
      testo: 'Una quercia enorme, sola, più vecchia di qualsiasi casata. Il tronco non lo abbracciano tre uomini; fra le radici, il muschio è soffice come un letto.',
      scelte: [
        { id: 'ombra', testo: 'Riposare all\'ombra', minuti: 60, esiti: [
          { p: 1, testo: 'Dormi un\'ora fra le radici, col vento che passa fra le foglie. Ti svegli leggero.', forza: 8, volonta: 2 }] },
        { id: 'cima', testo: 'Arrampicarti fino ai rami alti', minuti: 30, forza: -4, esiti: [
          { p: 0.5, testo: 'Dalla forcella più alta la campagna si apre tutta: strade, tetti, il luccichio di un fiume.', rivela: 1200, volonta: 3 },
          { p: 0.3, testo: 'Un nido vuoto, una piuma azzurra, e il cielo fra le foglie. Niente di più, ma basta.', volonta: 4 },
          { p: 0.2, testo: 'Un ramo secco cede sotto il piede. Scendi più in fretta di come sei salito.', salute: -6 }] },
      ],
    },
    masso: {
      nome: 'Il masso',
      testo: 'Un masso grande come una casa, solo in mezzo al pendio, come se lo avesse lasciato cadere un gigante. In basso, la roccia ha un foro passante.',
      scelte: [
        { id: 'sotto', testo: 'Frugare sotto il masso', minuti: 20, esiti: [
          { p: 0.35, testo: 'In una fessura, dietro un sasso messo lì apposta, qualche moneta annerita: un gruzzolo dimenticato.', oro: 2 },
          { p: 0.35, testo: 'Terra, radici, una lumaca. Niente.' },
          { p: 0.3, testo: 'Una vipera dormiva al fresco, e non le è piaciuto essere svegliata.', salute: -5 }] },
        { id: 'foro', testo: 'Passare attraverso la pietra forata', minuti: 10, esiti: [
          { p: 1, testo: 'Dicono che porti fortuna, a chi ci passa una volta e non si volta. Non ti volti.', volonta: 6 }] },
      ],
    },
    // Il masso senza foro (cardine, 17/12/2026: sito.forma 'erratico', il 75% dei massi; senza forma = 'forato', il masso
    // qui sopra). Non è una variante del generatore: ci si arriva da Naturali.chiave(sito).
    erratico: {
      nome: 'Il grande masso',
      testo: 'Un masso grande come una casa, tondo e chiaro, solo in mezzo all\'erba: una pietra che non somiglia a nessun\'altra di questi posti, come se l\'avesse lasciata cadere un gigante.',
      scelte: [
        { id: 'sotto', testo: 'Frugare sotto il masso', minuti: 20, esiti: [
          { p: 0.35, testo: 'In una fessura, dietro un sasso messo lì apposta, qualche moneta annerita: un gruzzolo dimenticato.', oro: 2 },
          { p: 0.35, testo: 'Terra, radici, una lumaca. Niente.' },
          { p: 0.3, testo: 'Una vipera dormiva al fresco, e non le è piaciuto essere svegliata.', salute: -5 }] },
        { id: 'cima', testo: 'Salire in cima al masso', minuti: 20, forza: -3, serve: 'aPiedi', esiti: [
          { p: 0.55, testo: 'Dalla cima liscia il prato si allarga tutto attorno: sentieri, un tetto lontano, il fumo di un focolare.', rivela: 800, volonta: 2 },
          { p: 0.3, testo: 'In cima qualcuno ha scavato una piccola conca, piena d\'acqua piovana. Ti siedi lì, col vento in faccia.', volonta: 4 },
          { p: 0.15, testo: 'La pietra è liscia come il vetro. Scivoli giù e ti sbucci le mani.', salute: -4 }] },
      ],
    },
    polla: {
      nome: 'La sorgente',
      testo: 'Fra i sassi sgorga un\'acqua limpida e fredda che fa una piccola conca prima di perdersi nell\'erba. Sul fondo, la sabbia si muove come se respirasse.',
      scelte: [
        { id: 'bere', testo: 'Bere e lavarti le ferite', minuti: 30, esiti: [
          { p: 1, testo: 'L\'acqua è così fredda che fa male ai denti. Le ferite smettono di bruciare.', forza: 4, salute: 6 }] },
        { id: 'fondo', testo: 'Guardare sul fondo', minuti: 10, esiti: [
          { p: 0.4, testo: 'Fra la sabbia brilla una moneta. Qualcuno ci ha espresso un desiderio, tanto tempo fa.', oro: 1 },
          { p: 0.6, testo: 'Solo sabbia che si muove, e la tua faccia che trema nell\'acqua.', volonta: 3 }] },
      ],
    },
    cascata: {
      nome: 'La cascata',
      testo: 'Il torrente salta da una lastra di roccia e cade in una pozza verde, schiumando. Il rumore copre tutto; l\'aria è piena di goccioline.',
      scelte: [
        { id: 'getto', testo: 'Lavarti sotto il getto', minuti: 30, esiti: [
          { p: 0.8, testo: 'L\'acqua gelata ti toglie il fiato, poi la stanchezza. Esci ridendo da solo.', forza: 6, volonta: 4 },
          { p: 0.2, testo: 'Troppo fredda: esci battendo i denti, e il freddo non ti lascia per un\'ora.', salute: -3 }] },
        { id: 'dietro', testo: 'Cercare un passaggio dietro la cascata', minuti: 40, forza: -4, esiti: [
          { p: 0.3, testo: 'Dietro il velo d\'acqua, una nicchia asciutta. Qualcuno ci teneva le sue cose: restano due monete in un coccio.', oro: 2 },
          { p: 0.4, testo: 'Roccia bagnata e muschio. Niente, ma è bello stare lì dietro, col mondo che cade davanti.', volonta: 4 },
          { p: 0.3, testo: 'La roccia è viscida. Scivoli e sbatti il ginocchio contro uno spigolo.', salute: -6 }] },
      ],
    },
    sperone: {
      nome: 'Lo sperone',
      testo: 'Uno sperone di roccia sporge sopra la valle come la prua di una nave. Da lassù si deve vedere lontano.',
      scelte: [
        { id: 'guardare', testo: 'Salire in cima e guardare', minuti: 40, forza: -6, esiti: [
          { p: 1, testo: 'La valle intera ai tuoi piedi: le strade come fili, i villaggi come briciole, i boschi come macchie scure. Ti stampi tutto in testa.', rivela: 2500, volonta: 4 }] },
        { id: 'vento', testo: 'Sederti al vento', minuti: 30, esiti: [
          { p: 1, testo: 'Il vento ti pulisce la testa. Per un po\' non pensi a niente.', forza: 4, volonta: 3 }] },
      ],
    },
    radura: {
      nome: 'La radura',
      testo: 'Nel fitto, all\'improvviso, una radura piena di sole. Rovi carichi di more, funghi ai piedi dei faggi, l\'erba alta fino al ginocchio.',
      scelte: [
        { id: 'raccogliere', testo: 'Raccogliere more e funghi, e mangiare', minuti: 60, esiti: [
          { p: 0.65, testo: 'More dolci, funghi arrostiti su un sasso caldo. Un pasto da re, senza re.', forza: 8, pasto: true },
          { p: 0.2, testo: 'Qualche fungo non era quello giusto. Passi un\'ora piegato in due.', salute: -6 },
          { p: 0.15, testo: 'Qualcuno è passato prima di te: rovi spogli, funghi calpestati.' }] },
        { id: 'dormire', testo: 'Dormire un poco nell\'erba', minuti: 90, esiti: [
          { p: 0.8, testo: 'Dormi al sole come un gatto. Ti svegli col segno dell\'erba sulla guancia.', forza: 12 },
          { p: 0.2, testo: 'Ti svegli pieno di zecche. Ci metti un\'ora a togliertele tutte.', salute: -3 }] },
      ],
    },
    alveare: {
      nome: 'L\'alveare',
      testo: 'Da un tronco cavo esce un ronzio profondo, continuo. Api selvatiche entrano ed escono da una spaccatura; dalla corteccia cola un filo d\'oro.',
      scelte: [
        { id: 'fumo', testo: 'Stordirle col fumo e prendere il miele', minuti: 40, serve: 'acciarino', esiti: [
          { p: 0.7, testo: 'Il fumo le fa lente. Il favo cola fra le dita: miele scuro, di castagno.', forza: 10, volonta: 2, pasto: true },
          { p: 0.3, testo: 'Il fumo non basta. Le api ti trovano il collo, le mani, le orecchie.', salute: -5 }] },
        { id: 'mani', testo: 'Prenderlo a mani nude, in fretta', minuti: 15, esiti: [
          { p: 0.35, testo: 'Un favo strappato e via di corsa. Qualche puntura, ma il miele vale la pena.', forza: 8 },
          { p: 0.65, testo: 'Le api escono a nuvola. Scappi, ma non abbastanza in fretta.', salute: -10 }] },
      ],
    },
    stagno: {
      nome: 'Lo stagno',
      testo: 'Uno stagno di acqua scura e ferma, orlato di canne. Rane che si tuffano, un odore di marcio dolciastro. Sull\'altra riva, il sentiero continua.',
      scelte: [
        { id: 'guadare', testo: 'Guadarlo per accorciare', minuti: 20, serve: 'aPiedi', esiti: [
          { p: 0.5, testo: 'Fango fino alle cosce, ma passi. Risparmi un bel giro.' },
          { p: 0.5, testo: 'Dall\'altra parte ti accorgi delle sanguisughe. Le stacchi una a una, con disgusto.', salute: -4 }] },
        { id: 'canne', testo: 'Guardare fra le canne', minuti: 20, esiti: [
          { p: 0.2, testo: 'Una barchetta marcita, incagliata. Sotto la panca, una borsa con due monete.', oro: 2 },
          { p: 0.5, testo: 'Un airone si alza, lento, e se ne va. Nient\'altro.', volonta: 2 },
          { p: 0.3, testo: 'Le zanzare ti trovano prima che tu trovi qualcosa.', salute: -2 }] },
      ],
    },
    tana: {
      nome: 'La tana',
      testo: 'Sotto le radici di un albero caduto, una buca larga e scura. Terra smossa di fresco, ossa rosicchiate, un odore forte di selvatico.',
      scelte: [
        { id: 'bastone', testo: 'Frugare nella tana col bastone', minuti: 10, esiti: [
          { p: 0.5, testo: 'Dal buio esce un ringhio, poi il padrone di casa.', nemico: 'bestie.lupo' },
          { p: 0.5, testo: 'La tana è vuota. Solo ossa e pelo: chi ci abita è a caccia.' }] },
        { id: 'aspettare', testo: 'Appostarti e aspettare', minuti: 90, esiti: [
          { p: 0.5, testo: 'Al tramonto esce una volpe, poi tre cuccioli che giocano nella terra. Non ti hanno visto.', volonta: 6 },
          { p: 0.5, testo: 'Aspetti a lungo. Non esce niente, e ti si addormenta una gamba.' }] },
      ],
    },
    pietraIncisa: {
      nome: 'La pietra incisa',
      testo: 'Una lastra di pietra ritta nell\'erba, alta quanto un uomo. Sulla faccia rivolta al sole, segni incisi: linee, cerchi, una mano aperta.',
      scelte: [
        { id: 'studiare', testo: 'Studiare i segni', minuti: 20, esiti: [
          { p: 1, testo: 'I segni non sono a caso: una linea, una tacca, una mano che indica.', traccia: true }] },
        { id: 'toccare', testo: 'Posare la mano sulla mano incisa', minuti: 5, esiti: [
          { p: 0.5, testo: 'La pietra è calda, anche dove non batte il sole. Ti senti più saldo.', volonta: 5 },
          { p: 0.5, testo: 'Un brivido ti sale per il braccio. Ritiri la mano più in fretta di quanto vorresti.', volonta: -3 }] },
      ],
    },
  },

  /** Il posto di questa variante, o null. */
  // Le promesse delle voci (Incarichi.spunto, chiave 'naturale.voce'): chi ci va trova quel che la voce diceva, una volta
  // sola (le voci in js/3d/carri3d.js, BATTUTE.promesseNaturali). oro: [min, max], fuori dal tetto del vagare come la grotta.
  PROMESSE: {
    albero: { scelta: 'Scavare fra le radici, come diceva la voce', minuti: 30, testo: 'Fra le radici, sotto il muschio, un borsellino di cuoio marcio. Dentro, monete verdi di muffa: la voce era vera.', oro: [3, 5] },
    masso: { scelta: 'Cercare la fessura sotto il masso, come diceva la voce', minuti: 20, testo: 'Nella fessura, dietro un sasso, un sacchetto annodato. Il mulattiere non è più tornato a prenderlo.', oro: [3, 5] },
    erratico: { scelta: 'Cercare sotto il masso, come diceva la voce', minuti: 20, testo: 'Dove la pietra tocca terra, una buca coperta di zolle. Dentro, un sacchetto: la parte del ladro.', oro: [3, 5] },
    pietraIncisa: { scelta: 'Sollevare la lastra ai piedi della pietra', minuti: 30, forza: -3, testo: 'Sotto la lastra, una buca asciutta e un coccio con dentro monete antiche, col volto di un re che nessuno ricorda.', oro: [3, 5] },
  },
  /** La promessa che si può trovare in un sito (o null). */
  promessa(sito) { return this.PROMESSE[this.chiave(sito)] || null; },
  /** La chiave del posto per un sito: il masso senza foro (forma 'erratico') ha la sua; senza forma è il masso forato. */
  chiave(sito) { return sito && sito.variante === 'masso' && sito.forma === 'erratico' ? 'erratico' : sito && sito.variante; },
  /** Il posto di una variante (o di un sito, con la sua forma). */
  di(v) { return this.VARIANTI[typeof v === 'object' ? this.chiave(v) : v] || null; },
  /** Si può fare la scelta `s` adesso? → '' se sì, altrimenti l'etichetta del perché no. k = Knight, inSella. */
  perche(s, k, inSella) {
    if (s.serve === 'acciarino' && !(k && k.haAcciarino && k.haAcciarino())) return '(serve l\'acciarino)';
    if (s.serve === 'aPiedi' && inSella) return '(non in sella)';
    if (s.forza && k && k.forza.cur < -s.forza) return '(sei troppo stanco)';
    return '';
  },
  /** L'esito di una scelta: si pesca fra quelli che non superano `oroMax` (il tetto rimasto oggi). → esito o null. */
  esito(variante, sceltaId, { oroMax = Infinity, rnd = Math.random } = {}) {
    const v = this.di(variante), s = v && v.scelte.find(x => x.id === sceltaId);
    if (!s) return null;
    const ok = s.esiti.filter(e => !(e.oro > oroMax));
    const tot = ok.reduce((a, e) => a + e.p, 0);
    let r = rnd() * tot;
    for (const e of ok) { if (r < e.p) return e; r -= e.p; }
    return ok[ok.length - 1] || null;
  },
  /** La zona di una voce sul posto (anche non naturale): { x, z, r } (m del mondo), sempre la stessa per lo stesso posto;
   *  `raggio` facoltativo (voci vaghe: più larga). */
  zona(sito, raggio = this.S.zona.raggio) {
    let h = 2166136261;
    for (const c of `${sito.id}|${Math.round(sito.x)}|${Math.round(sito.z)}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    const Z = this.S.zona, a = (h % 3600) / 3600 * Math.PI * 2, f = Z.scarto[0] + ((h >>> 12) % 1000) / 1000 * (Z.scarto[1] - Z.scarto[0]);
    return { x: sito.x + Math.sin(a) * f * raggio, z: sito.z + Math.cos(a) * f * raggio, r: raggio };
  },
  /**
   * Chi sa dei posti naturali: ognuno al luogo abitato più vicino (rocche, borghi, città, monasteri: 'l' + id; villaggi e
   * frazioni: 's' + id, come luogoInfo), a qualunque distanza. → Map(id del luogo → siti, dal più vicino).
   */
  perLuogo(carta) {
    const luoghi = [...(carta.luoghi || []).map(l => ({ id: 'l' + l.id, x: l.x, z: l.z })),
      ...(carta.siti || []).filter(s => s.tipo === 'villaggio').map(s => ({ id: 's' + s.id, x: s.x, z: s.z }))];
    const out = new Map();
    for (const s of carta.siti || []) {
      if (s.tipo !== 'naturale' || !this.di(s)) continue;
      let meglio = null, dm = Infinity;
      for (const l of luoghi) { const d = (l.x - s.x) ** 2 + (l.z - s.z) ** 2; if (d < dm) { dm = d; meglio = l; } }
      if (!meglio) continue;
      let a = out.get(meglio.id); if (!a) out.set(meglio.id, (a = []));
      a.push({ s, d: Math.sqrt(dm) });
    }
    for (const [k, a] of out) out.set(k, a.sort((p, q) => p.d - q.d).map(c => c.s));
    return out;
  },
  /** Il massimo d'oro di un posto (per il bottino del giorno). */
  oroMassimo(variante) {
    const v = this.di(variante);
    return v ? Math.max(0, ...v.scelte.flatMap(s => s.esiti.map(e => e.oro || 0))) : 0;
  },
};
