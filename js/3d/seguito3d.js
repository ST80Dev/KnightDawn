// Knight Dawn — interfaccia del seguito e dei covi (G5 passo 3, docs/COMPANIONS.md). Le regole stanno in js/seguito.js
// (globale Seguito); qui solo le Carte del cronista, il controllo di ogni secondo, la sezione del diario e gli agganci di
// sonno e viaggio. main.js crea il modulo una volta con le sue dipendenze e chiama poche funzioni: niente Three.js.
//
// Dove si trova cosa:
//   - taverne e ospizi dei borghi (Lama), delle città (Ombra, Conoscitore); chiese e foresterie dei monasteri e porte
//     degli eremi (Conoscitore): «Cercare uomini d'arme», ex compagni da riprendere, arretrati e congedo;
//   - taverne e stalle di borghi e città: la stalla dell'oste (gratis nelle terre del proprio signore dopo la prova);
//   - rovine, luoghi abbandonati e grotte (tasto E vicino al luogo): il covo;
//   - accampamenti di soldati (Lama) e di mercanti (Ombra), tasto E vicino al fuoco: «Cercare uomini d'arme»;
//   - ogni secondo: Seguito.regola (paga a ogni Diario, fedeltà, custodi, locande) → avvisi, cronaca, Carte di confronto.

const TIPI_TAVERNA = new Set(['taverna', 'ospizio']);
const TIPI_STALLA = new Set(['taverna', 'stalla']);
const TIPI_CONOSCITORE = new Set(['chiesa', 'foresteria', 'biblioteca', 'infermeria']);
const SITI_COVO = new Set(['rovina', 'abbandonato', 'grotta']);
const SITI_UOMINI = new Set(['soldati', 'mercanti']);   // accampamenti dove si cercano uomini d'arme (niente porte: tasto E)
const COVO_VICINO = 30;                       // m dal centro del luogo per l'invito «E: covo»
const NOMI_STRUTTURE = { stalla: 'Stalla', deposito: 'Deposito', alloggio: 'Alloggio', volieria: 'Volieria' };
const ARCHETIPO = (t) => (typeof COMPAGNI_DATI !== 'undefined' ? COMPAGNI_DATI.archetipi[t]?.nome : t) ?? t;
const GRADO = (g) => (typeof COMPAGNI_DATI !== 'undefined' ? COMPAGNI_DATI.gradi[g] : '') ?? '';
/** Id degli agganci «la prima volta» (la sessione HUD può cambiarli qui). */
export const PRIMA_VOLTA = { compagno: 'seguito.compagno', apprendista: 'seguito.apprendista', covo: 'seguito.covo', stalla: 'seguito.stalla' };
const parole = (f) => (typeof COMPAGNI_DATI !== 'undefined' ? COMPAGNI_DATI.fedeltaParole(f) : '');

/**
 * @param {{ carta: () => object|null, casate: () => object|null, cartaCronista, ESCI, annotaCronaca: (t) => void,
 *   annotaNotizia: (doc) => void, salvaOra: () => void, giornoDiGioco: () => number, inStoria: () => boolean,
 *   signoreAttuale: () => object|null, diCasa: (c) => boolean, provaFinita: () => boolean, messaggio: (t) => void,
 *   posizione: () => { x, z }|null, bioma: () => number|null, dormiNelBorgo: (o) => string, cartaAperta: () => boolean,
 *   metaIncarico?: (sito) => boolean, primaVolta?: (id: string) => void }} d
 * `primaVolta`: aggancio per le spiegazioni «la prima volta»; senza, Guida.spiegaUnaVolta (js/data/guida.js) se c'è.
 * Chiamato con PRIMA_VOLTA.* al primo candidato compagno mostrato, all'arrivo dell'apprendista, a un luogo che si può
 * davvero riprendere come covo, alle opzioni della stalla dell'oste; il «solo la prima volta» lo decide chi lo riceve.
 */
export function creaSeguito3d(d) {
  const attivo = () => typeof Seguito !== 'undefined' && d.inStoria() && !Calendar.inVeglia;
  const oggi = () => d.giornoDiGioco();
  const seme = () => d.carta()?.seme ?? 0;
  const C = () => d.cartaCronista;
  const coda = [];                             // Carte di confronto in attesa di una carta libera
  let fattoreForza = 1;

  // Senza un aggancio passato da main.js, il catalogo delle «Usanze del regno» (js/data/guida.js, globale Guida), se c'è.
  const primaVolta = (k) => {
    try {
      if (d.primaVolta) d.primaVolta(PRIMA_VOLTA[k]);
      else if (typeof Guida !== 'undefined') Guida.spiegaUnaVolta(PRIMA_VOLTA[k]);
    } catch (e) { console.error('[seguito] prima volta', e); }
  };
  const avvisa = (testo) => d.annotaNotizia({ tipo: 'notizia', tag: 'seguito', chi: 'Il seguito', testo });
  const fatto = (r, poi) => { if (r.ok) d.annotaCronaca(r.testo); else d.messaggio(r.testo); d.salvaOra(); poi?.(r); };

  // ─── Luoghi ─────────────────────────────────────────────────────────────────────────────────────────────────────
  /** Tipo di luogo per i candidati: borgo, citta, monastero, eremo; null altrove. */
  function tipoLuogo(luogo) {
    if (!luogo) return null;
    if (luogo.sito) {
      if (luogo.sito.tipo === 'eremo') return 'eremo';
      if (luogo.sito.tipo === 'accampamento' && SITI_UOMINI.has(luogo.sito.variante)) return luogo.sito.variante;   // soldati, mercanti
      return null;
    }
    if (luogo.tipo === 'monastero') return 'monastero';
    return d.casate()?.fazioneDiLuogo(luogo.id)?.tipo === 'citta' ? 'citta' : 'borgo';
  }
  const idLuogo = (luogo) => (luogo.sito ? 's' + luogo.sito.id : 'l' + luogo.id);
  /** Stima della fazione che tiene il luogo (null: nessuna). */
  function stimaLuogo(luogo) {
    const cs = d.casate();
    if (!cs || luogo.sito) return null;
    const f = cs.fazioneDiLuogo(luogo.id) ?? cs.perLuogo(luogo.id);
    return f ? Knight.repDi(f.id) : null;
  }
  /** Stalla gratis: nei borghi della casata del proprio signore (e della sua unione), dopo la prova. */
  function stallaGratis(luogo) {
    const c = !luogo.sito && d.casate()?.perLuogo(luogo.id);
    return !!c && d.diCasa(c) && d.provaFinita();
  }

  // ─── Controllo di ogni secondo ───────────────────────────────────────────────────────────────────────────────────
  function controlla() {
    if (!attivo()) return;
    const cs = d.casate();
    const r = Seguito.regola(oggi(), { seme: seme(), ostile: (covo) => {
      const c = cs?.casataDi(covo.sito.x, covo.sito.z);
      return !!c && !d.diCasa(c) && Knight.repDi(c.id) <= -2;
    } });
    for (const t of r.cronaca) d.annotaCronaca(t);
    for (const t of r.avvisi) { d.annotaCronaca(t); avvisa(t); }
    for (const e of r.eventi) {
      if (e.tipo === 'confronto') coda.push(e.id);
      if (e.tipo === 'tradimento.voce') {
        // Vende ai nemici dove sei: la casata delle terre in cui si trova il cavaliere ti stima meno.
        const p = d.posizione(), c = p && cs?.casataDi(p.x, p.z);
        if (c && !d.diCasa(c)) Knight.cambiaRep(c.id, -1, c.nome);
      }
    }
    if (r.avvisi.length || r.cronaca.length || r.eventi.length) d.salvaOra();
    if (coda.length && !d.cartaAperta()) mostraConfronto(coda.shift());
    fattoreForza = Seguito.fattoreForza(d.bioma() ?? -1);
  }

  function mostraConfronto(id) {
    const c = Seguito.compagno(id);
    if (!c) return;
    const costo = c.debito + c.paga;
    C().mostra({
      titolo: `${c.nome} vuole parlarti`,
      testo: `«Sono due Diari che non vedo una moneta, cavaliere. Ti ho seguito per la paga, non per la gloria.» ${c.nome} aspetta una risposta, e non sorride.`,
      righe: [`Arretrati: ${c.debito} oro. Saldando gli dai anche il prossimo Diario (${c.paga}).`],
      opzioni: [
        { testo: `Pagarlo, con un Diario in più (${costo} oro)`, disponibile: Knight.oro >= costo, etichetta: `(servono ${costo} oro)`,
          scegli: () => fatto(Seguito.confronto(id, 'salda', oggi()), () => C().chiudi()) },
        { testo: 'Promettergli la paga entro il prossimo Diario', scegli: () => fatto(Seguito.confronto(id, 'prometti', oggi()), () => C().mostra({
          titolo: c.nome, testo: '«Ti credo, per ora. Ma la parola di un cavaliere pesa più della sua spada: non farmela rimpiangere.»',
          righe: ['Se al prossimo Diario non sarà pagato, se ne andrà e il tuo nome ne soffrirà (Onore −1).'], opzioni: [d.ESCI] })) },
        { testo: 'Lasciarlo andare', scegli: () => fatto(Seguito.confronto(id, 'lascia', oggi()), () => C().chiudi()) },
      ],
    });
  }

  // ─── Porte: taverne, stalle, monasteri, eremi ────────────────────────────────────────────────────────────────────
  /** Opzioni del seguito alla porta di un edificio (da aggiungere a quelle della carta). */
  function opzioniPorta(tipo, luogo) {
    if (!attivo() || !luogo) return [];
    const out = [], tl = tipoLuogo(luogo);
    const doveCercare = tl === 'eremo' || (TIPI_TAVERNA.has(tipo) && (tl === 'borgo' || tl === 'citta'))
      || (tl === 'monastero' && TIPI_CONOSCITORE.has(tipo));
    if (doveCercare && Seguito.limiti().compagni) out.push({ testo: 'Cercare uomini d\'arme', scegli: () => cartaUomini(tipo, luogo) });
    if (doveCercare && Seguito.compagni.length) out.push({ testo: 'Parlare col tuo seguito', scegli: () => cartaSeguito(() => C().chiudi()) });
    const ragazzo = doveCercare && TIPI_TAVERNA.has(tipo) && apprendistaQui(luogo);
    if (ragazzo) out.push({ testo: 'Un ragazzo ti fissa da un angolo della sala', scegli: () => cartaApprendista(luogo, ragazzo) });
    if (TIPI_STALLA.has(tipo) && !luogo.sito && (tl === 'borgo' || tl === 'citta')) out.push(...opzioniLocanda(luogo));
    return out;
  }

  function cartaUomini(tipo, luogo) {
    const cand = Seguito.candidato({ id: idLuogo(luogo), tipo: tipoLuogo(luogo) }, oggi(),
      { seme: seme(), onore: Knight.onore, stima: stimaLuogo(luogo) });
    const ex = Seguito.recuperabili(idLuogo(luogo), oggi());
    const opzioni = [], righe = [];
    let testo;
    if (!cand) testo = 'Chiedi in giro, offri da bere: nessuno qui cerca un padrone, per ora. Forse al prossimo Diario.';
    else if (cand.rifiuta) testo = cand.rifiuta;
    else {
      primaVolta('compagno');
      const a = typeof COMPAGNI_DATI !== 'undefined' ? COMPAGNI_DATI.archetipi[cand.tipo] : null;
      testo = `${cand.nome} si fa avanti: ${a?.descr ?? ''}`;
      righe.push(`${ARCHETIPO(cand.tipo)}, ${GRADO(cand.grado)}. Chiede ${cand.paga} oro a Diario, il primo subito.`);
      const no = Seguito.limiti().compagni <= Seguito.compagni.length ? 'il tuo rango non regge altri compagni'
        : Seguito.compagni.some((c) => c.tipo === cand.tipo) ? `hai già una ${ARCHETIPO(cand.tipo)}` : null;
      opzioni.push({ testo: `Assoldare ${cand.nome} (${cand.paga} oro)`, disponibile: !no && Knight.oro >= cand.paga,
        etichetta: no ? `(${no})` : `(servono ${cand.paga} oro)`,
        scegli: () => fatto(Seguito.assolda(cand, oggi()), (r) => C().mostra({ titolo: cand.nome, testo: r.ok
          ? '«Dove si va, cavaliere?» Una stretta di mano, e da oggi siete in due a guardarvi le spalle.' : r.testo, opzioni: [d.ESCI] })) });
    }
    for (const e of ex) {
      const costo = Seguito.costoRipresa(e);
      righe.push(`${e.nome} (${ARCHETIPO(e.tipo)}) è ancora da queste parti.`);
      opzioni.push({ testo: `Riprendere ${e.nome} (${costo} oro)`, disponibile: Knight.oro >= costo, etichetta: `(servono ${costo} oro)`,
        scegli: () => fatto(Seguito.riprendiEx(e.id, oggi()), (r) => C().mostra({ titolo: e.nome, testo: r.ok
          ? (e.come === 'tradimento' ? 'Conta le monete due volte, senza guardarti. Poi riprende il suo posto dietro di te.' : '«Sapevo che saresti tornato.»') : r.testo,
        opzioni: [d.ESCI] })) });
      if (!e.saldato && e.come === 'abbandono') opzioni.push({ testo: `Saldare il debito con ${e.nome} (${e.debito} oro)`,
        disponibile: Knight.oro >= e.debito, etichetta: `(servono ${e.debito} oro)`, scegli: () => fatto(Seguito.saldaEx(e.id), () => cartaUomini(tipo, luogo)) });
    }
    C().mostra({ titolo: 'Uomini d\'arme', testo, righe, opzioni: [...opzioni, d.ESCI] });
  }

  /** Il seguito: arretrati, congedo. */
  function cartaSeguito(poi) {
    const righe = [], opzioni = [];
    for (const c of Seguito.compagni) {
      righe.push(`${c.nome}: ${ARCHETIPO(c.tipo)}, ${GRADO(c.grado)}, ${parole(c.fedelta)}; ${c.paga} oro a Diario`
        + `${c.debito ? `, arretrati ${c.debito}` : ''}${c.dove !== 'con' ? ' (al covo)' : ''}.`);
      if (c.debito) opzioni.push({ testo: `Pagare gli arretrati a ${c.nome} (${c.debito} oro)`, disponibile: Knight.oro >= c.debito,
        etichetta: `(servono ${c.debito} oro)`, scegli: () => fatto(Seguito.salda(c.id), () => cartaSeguito(poi)) });
      opzioni.push({ testo: `Congedare ${c.nome}${c.debito ? ' (senza pagarlo: Onore −1)' : ''}`,
        scegli: () => fatto(Seguito.congeda(c.id, oggi()), () => cartaSeguito(poi)) });
    }
    if (!Seguito.compagni.length) righe.push('Nessun compagno d\'arme ti segue.');
    C().mostra({ titolo: 'Il tuo seguito', testo: 'Li raduni a un tavolo in disparte.', righe, opzioni: [...opzioni, d.ESCI] });
  }

  // ─── Apprendista (evento, docs/MISSIONI.md) ──────────────────────────────────────────────────────────────────────
  // In una taverna di borgo o di città, una volta per Diario per luogo e con una probabilità, un ragazzo chiede di seguirti.
  const APPRENDISTA = { probabilita: 0.12 };
  function apprendistaQui(luogo) {
    if (!Seguito.limiti().apprendista || Seguito.apprendista) return null;
    const dd = Seguito.diarioDi(oggi()), id = idLuogo(luogo);
    if (Seguito.presi.includes(`app|${id}|${dd}`)) return null;
    if (Seguito._caso(seme(), id, dd, 'apprendista') >= APPRENDISTA.probabilita) return null;
    const origini = ['orfano', 'fuggito', 'figlio'];
    return { origine: origini[Math.floor(Seguito._caso(seme(), id, dd, 'origine') * origini.length)], chiave: `app|${id}|${dd}` };
  }
  const RACCONTI = {
    orfano: 'È rimasto senza nessuno dopo l\'ultima febbre. Dorme nella stalla dell\'oste in cambio di lavoro.',
    fuggito: 'Viene da un villaggio lontano: non dice da cosa sia scappato, ma ha le mani di chi ha già tenuto un bastone.',
    figlio: 'È il figlio dell\'oste, e l\'oste non lo trattiene: «Meglio con un cavaliere che a lavare boccali.»',
  };
  function cartaApprendista(luogo, r) {
    C().mostra({
      titolo: 'Un ragazzo', testo: `Si avvicina quando ti vede da solo. «Prendetemi con voi, messere. Porto le vostre cose, striglio il cavallo, imparo.» ${RACCONTI[r.origine]}`,
      righe: ['Un apprendista non chiede paga: mangia con te, cresce con te, e un giorno se ne andrà per la sua strada.'],
      opzioni: [
        { testo: 'Prenderlo con te', scegli: () => {
          Seguito.presi.push(r.chiave);
          fatto(Seguito.accogliApprendista({ origine: r.origine }, oggi(), seme()), (x) => (x.ok && primaVolta('apprendista'), C().mostra({ titolo: Seguito.apprendista?.nome ?? 'Il ragazzo',
            testo: x.ok ? 'Raccoglie un fagotto e ti segue, senza voltarsi.' : x.testo, opzioni: [d.ESCI] })));
        } },
        { testo: 'Mandarlo via', scegli: () => { Seguito.presi.push(r.chiave); d.salvaOra(); C().chiudi(); } },
      ],
    });
  }

  // ─── Stalla dell'oste ────────────────────────────────────────────────────────────────────────────────────────────
  function opzioniLocanda(luogo) {
    const out = [], id = idLuogo(luogo), gratis = stallaGratis(luogo);
    if (Knight.cavallo || Seguito.inLocanda(id).length) primaVolta('stalla');
    if (Knight.cavallo) {
      if (gratis) out.push({ testo: `Lasciare il ${Knight.cavallo.nome} nella stalla della casata (gratis)`,
        scegli: () => fatto(Seguito.lasciaInLocanda({ id, nome: luogo.nome ?? 'il borgo', x: luogo.x, z: luogo.z }, 1, oggi(), true), () => C().chiudi()) });
      else for (const g of [5, 10, 25]) {
        const costo = Seguito.costoLocanda(g);
        out.push({ testo: `Lasciare il ${Knight.cavallo.nome} all'oste per ${g} giorni (${costo} oro)`, disponibile: Knight.oro >= costo,
          etichetta: `(servono ${costo} oro)`, scegli: () => fatto(Seguito.lasciaInLocanda({ id, nome: luogo.nome ?? 'il borgo', x: luogo.x, z: luogo.z }, g, oggi()), () => C().chiudi()) });
      }
    }
    Seguito.inLocanda(id).forEach((l, i) => {
      const deb = Seguito.debitoLocanda(l, oggi());
      out.push({ testo: `Riprendere il ${l.cavallo.nome}${deb ? ` (l'oste vuole ${deb} oro)` : ''}`,
        disponibile: !Knight.cavallo && Knight.oro >= deb, etichetta: Knight.cavallo ? '(hai già un cavallo con te)' : `(servono ${deb} oro)`,
        scegli: () => fatto(Seguito.riprendiDaLocanda(id, i, oggi()), () => C().chiudi()) });
    });
    return out;
  }

  // ─── Covi ────────────────────────────────────────────────────────────────────────────────────────────────────────
  /** Il luogo da covo vicino al cavaliere (rovina, abbandonato, grotta entro 30 m), o null. */
  function sitoVicino(x, z) {
    if (!attivo()) return null;
    const carta = d.carta();
    if (!carta?.siti) return null;
    let best = null, bd = COVO_VICINO;
    for (const s of carta.siti) {
      const campo = s.tipo === 'accampamento' && SITI_UOMINI.has(s.variante) && Seguito.limiti().compagni > 0;
      if ((!SITI_COVO.has(s.tipo) && !campo) || Math.abs(s.x - x) > bd || Math.abs(s.z - z) > bd) continue;
      const dd = Math.hypot(s.x - x, s.z - z);
      if (dd < bd && (campo || Seguito.profilo(s))) { bd = dd; best = s; }
    }
    return best;
  }
  const nomeSito = (s) => s.nome ?? (s.tipo === 'grotta' ? 'la grotta' : s.tipo === 'rovina' ? `le rovine (${s.variante})` : `il ${s.variante} abbandonato`);
  const invito = (s) => (s.tipo === 'accampamento' ? `cerca uomini d'arme — accampamento ${s.variante === 'soldati' ? 'di soldati' : 'di mercanti'}`
    : Seguito.covo(s.id) ? `covo — ${nomeSito(s)}` : `guarda ${nomeSito(s)}`);

  function contestoRipresa(s) {
    const cs = d.casate(), c = cs?.casataDi(s.x, s.z);
    return { stima: c ? Knight.repDi(c.id) : null, diCasa: !!c && d.diCasa(c), meta: !!d.metaIncarico?.(s) };
  }
  function apriCovo(s) {
    if (s.tipo === 'accampamento') return cartaUomini('accampamento', { sito: s });
    const covo = Seguito.covo(s.id);
    if (!covo) return cartaRipresa(s);
    const P = Seguito.profilo(s), righe = [], opzioni = [];
    const diari = Seguito.diariPagati(covo), costo = Seguito.costoCustode(covo);
    righe.push(covo.custode ? `Il custode è pagato per ${diari} Diar${diari === 1 ? 'io' : 'i'} (${costo} oro a Diario${covo.ostile ? ', doppio: terre ostili' : ''}).`
      : 'Il custode se n\'è andato: il covo è incustodito.');
    if (covo.nonPagati) righe.push(`Arretrati del custode: ${covo.nonPagati} Diar${covo.nonPagati === 1 ? 'io' : 'i'}.`);
    const sist = Object.keys(NOMI_STRUTTURE).filter((k) => covo.strutture[k]).map((k) => NOMI_STRUTTURE[k]);
    righe.push(sist.length ? `Sistemati: ${sist.join(', ')}.` : 'Nulla è ancora sistemato.');
    for (const k of Object.keys(NOMI_STRUTTURE)) {
      if (covo.strutture[k]) continue;
      const c = Seguito.costoStruttura(covo, k);
      if (c != null) opzioni.push({ testo: `Sistemare ${k === 'stalla' ? `la stalla (${P.stalla} cavall${P.stalla === 1 ? 'o' : 'i'})` : k === 'deposito' ? `il deposito (${P.deposito} posti)` : k === 'alloggio' ? 'l\'alloggio' : 'la volieria'} (${c} oro)`,
        disponibile: Knight.oro >= c, etichetta: `(servono ${c} oro)`, scegli: () => fatto(Seguito.sistema(s.id, k), () => apriCovo(s)) });
    }
    for (const n of [1, 3, 6]) {
      const tot = Math.min(n * costo, Math.max(0, 6 * costo - covo.cassa)) + Math.min(covo.nonPagati, 3) * costo;
      if (tot > 0) opzioni.push({ testo: `Pagare il custode${covo.nonPagati ? ' (arretrati compresi)' : ''} per ${n} Diar${n === 1 ? 'io' : 'i'} (${tot} oro)`,
        disponibile: Knight.oro >= tot, etichetta: `(servono ${tot} oro)`, scegli: () => fatto(Seguito.pagaCustode(s.id, n), () => apriCovo(s)) });
    }
    if (covo.strutture.stalla) {
      if (Knight.cavallo && covo.cavalli.length < P.stalla) opzioni.push({ testo: `Lasciare il ${Knight.cavallo.nome} nella stalla`, scegli: () => fatto(Seguito.lasciaCavallo(s.id), () => apriCovo(s)) });
      covo.cavalli.forEach((h, i) => opzioni.push({ testo: `Prendere il ${h.nome}${Knight.cavallo ? ` (lasci il ${Knight.cavallo.nome})` : ''}`
        + (h.deperito ? ' — è dimagrito' : ''), scegli: () => fatto(Seguito.riprendiCavallo(s.id, i), () => apriCovo(s)) }));
    }
    if (covo.strutture.deposito) opzioni.push({ testo: `Il deposito (${covo.deposito.length}/${Seguito.postiDeposito(covo)})`, scegli: () => cartaDeposito(s) });
    if (covo.strutture.alloggio) {
      const sera = Calendar.indiceNelGiorno() >= 4;
      opzioni.push({ testo: sera && d.stimaSonno ? `Dormire qui (${d.stimaSonno({ forza: 15, salute: 10 })})` : 'Dormire qui', disponibile: sera, etichetta: '(da Vespri)', scegli: () => {
        const t = d.dormiNelBorgo({ dove: 'al covo', forza: 15, salute: 10, alloggio: true });
        d.annotaCronaca(t); d.salvaOra();
        C().mostra({ titolo: nomeSito(s), testo: 'Un fuoco nel camino, una porta che si chiude da dentro: si dorme come a casa.', righe: [t], opzioni: [d.ESCI] });
      } });
      for (const m of [...Seguito.compagni, Seguito.apprendista].filter(Boolean)) {
        const id = m === Seguito.apprendista ? 'apprendista' : m.id;
        if (m.dove === 'con') opzioni.push({ testo: `Lasciare ${m.nome} all'alloggio`, scegli: () => fatto(Seguito.lasciaAlCovo(s.id, id, oggi()), () => apriCovo(s)) });
        else if (m.dove === s.id) opzioni.push({ testo: `Riprendere ${m.nome} con te`, scegli: () => fatto(Seguito.riprendiDalCovo(s.id, id), () => apriCovo(s)) });
      }
    }
    if (covo) opzioni.push(...(d.opzioniRitiro?.() ?? []));   // G6: ritiro volontario (in prova)
    C().mostra({ titolo: `Il covo: ${nomeSito(s)}`, testo: 'Il tuo rifugio. Qui nessuno ti chiede chi sei.', righe, opzioni: [...opzioni, d.ESCI] });
  }
  function cartaRipresa(s) {
    const P = Seguito.profilo(s), v = Seguito.puoRiprendere(s, contestoRipresa(s));
    if (v.ok) primaVolta('covo');
    const righe = [`Si potrebbe sistemare: ${P.stalla ? `una stalla per ${P.stalla} cavall${P.stalla === 1 ? 'o' : 'i'}, ` : ''}un deposito da ${P.deposito} posti`
      + `${P.alloggio != null ? ', un alloggio' : ''}.`, 'Un custode lo terrà per te, se lo paghi.'];
    const opzioni = [];
    if (v.ok) opzioni.push({ testo: `Farne il tuo covo (${v.costo} oro, un giorno di lavoro)`, disponibile: Knight.oro >= v.costo, etichetta: `(servono ${v.costo} oro)`,
      scegli: () => {
        const r = Seguito.riprendi(s, oggi(), contestoRipresa(s));
        if (r.ok) Calendar.avanzaMinuti(24 * 60 * (r.giorni ?? 1));
        fatto(r, () => (r.ok ? apriCovo(s) : null));
      } });
    else righe.push(v.perche);
    C().mostra({ titolo: nomeSito(s), testo: 'Muri ancora in piedi, un tetto da rifare, nessuno che lo reclami: un luogo dove mettere radici.',
      righe, opzioni: [...opzioni, d.ESCI] });
  }
  function cartaDeposito(s) {
    const covo = Seguito.covo(s.id), opzioni = [];
    Knight.zaino.forEach((n, i) => opzioni.push({ testo: `Mettere al sicuro: ${n}`, disponibile: covo.deposito.length < Seguito.postiDeposito(covo),
      etichetta: '(il deposito è pieno)', scegli: () => fatto(Seguito.deposita(s.id, i), () => cartaDeposito(s)) }));
    covo.deposito.forEach((n, j) => opzioni.push({ testo: `Prendere: ${n}`, disponibile: !Knight.zainoPieno(), etichetta: '(lo zaino è pieno)',
      scegli: () => fatto(Seguito.preleva(s.id, j), () => cartaDeposito(s)) }));
    C().mostra({ titolo: 'Il deposito', testo: 'Una cassa sotto le assi, che conosci solo tu.',
      righe: [covo.deposito.length ? `Dentro: ${covo.deposito.join(', ')}.` : 'È vuoto.'],
      opzioni: [...opzioni, { testo: 'Torna al covo', scegli: () => apriCovo(s) }, d.ESCI] });
  }

  // ─── Sonno ───────────────────────────────────────────────────────────────────────────────────────────────────────
  /** Dopo una notte: il Conoscitore fa recuperare di più al cavaliere, il seguito guarisce con lui. */
  function dopoSonno(primaSalute, { alloggio = false } = {}) {
    if (typeof Seguito === 'undefined') return;
    const g = Math.max(0, Knight.salute.cur - primaSalute), f = Seguito.fattoreSonno();
    if (f > 1 && g > 0) Knight.salute.cur = Math.min(Knight.salute.max, Knight.salute.cur + Math.round(g * (f - 1)));
    Seguito.dormi(Math.max(10, g), { alloggio });
  }

  // ─── Diario ──────────────────────────────────────────────────────────────────────────────────────────────────────
  function sezioneDiario() {
    if (typeof Seguito === 'undefined') return { blocchi: [] };
    const L = Seguito.limiti(), blocchi = [];
    const a = Seguito.apprendista;
    blocchi.push({ titolo: 'Apprendista', vuota: L.apprendista ? 'Nessun ragazzo ti segue.' : 'Un garzone non prende apprendisti.',
      righe: a ? [{ nome: a.nome, info: `${COMPAGNI_DATI.stadiApprendista[a.stadio]}${a.dove !== 'con' ? ', al covo' : ''}`, destra: `Salute ${Math.ceil(a.salute)}` }] : [] });
    blocchi.push({ titolo: `Compagni d'arme (${Seguito.compagni.length}/${L.compagni})`,
      vuota: L.compagni ? 'Nessuno. Gli uomini d\'arme si cercano nelle taverne, nelle città e nei monasteri.' : 'Dopo l\'investitura.',
      righe: Seguito.compagni.map((c) => ({ nome: c.nome,
        info: `${ARCHETIPO(c.tipo)}, ${GRADO(c.grado)}, ${parole(c.fedelta)}${c.indoleNota ? (c.indole === 'venale' ? ', bada ai soldi' : ', di parola') : ''}${c.dove !== 'con' ? ', al covo' : ''}`,
        destra: `Salute ${Math.ceil(c.salute)} · ${c.paga} oro${c.debito ? ` · arretrati ${c.debito}` : ''}`,
        ...(c.debito ? { azione: 'Paga', disponibile: Knight.oro >= c.debito, etichetta: `servono ${c.debito} oro`,
          scegli: () => { fatto(Seguito.salda(c.id)); d.riapriDiario?.(); } } : {}) })) });
    blocchi.push({ titolo: `Covi (${Seguito.covi.length}/${L.covi})`, vuota: L.covi ? 'Nessuno. Rovine, luoghi abbandonati e grotte si possono fare propri.' : 'Da Cavaliere Esperto.',
      righe: Seguito.covi.map((c) => {
        const sist = Object.keys(NOMI_STRUTTURE).filter((k) => c.strutture[k]).map((k) => NOMI_STRUTTURE[k].toLowerCase());
        return { nome: nomeSito(c.sito), info: `${sist.length ? sist.join(', ') : 'nulla sistemato'}${c.cavalli.length ? `; ${c.cavalli.map((h) => h.nome).join(', ')}` : ''}`
          + `${c.deposito.length ? `; deposito ${c.deposito.length}` : ''}`,
        destra: !c.custode ? 'custode andato' : c.nonPagati ? `custode in arretrato (${c.nonPagati})` : `custode pagato ${Seguito.diariPagati(c)} Diari` };
      }) });
    if (Seguito.locande.length) blocchi.push({ titolo: 'Cavalli dagli osti', righe: Seguito.locande.map((l) => ({ nome: l.cavallo.nome, info: l.nome,
      destra: l.gratis ? 'stalla della casata' : l.pagatoFino >= oggi() ? `pagato ancora ${l.pagatoFino - oggi()} giorni` : `debito ${Seguito.debitoLocanda(l, oggi())} oro` })) });
    return { titolo: 'Seguito e covi', sottotitolo: Seguito.compagni.length ? `Paga a Diario: ${Seguito.compagni.reduce((s, c) => s + (c.dove === 'con' ? c.paga : Math.ceil(c.paga / 2)), 0)} oro` : '', blocchi };
  }

  /** Segni del cavaliere sulla Carta (cartaVista.js, disegnaSegniCavaliere): i covi e i cavalli lasciati agli osti. */
  function segniCarta() {
    if (typeof Seguito === 'undefined' || !d.inStoria()) return [];
    const out = Seguito.covi.map((c) => ({ x: c.sito.x, z: c.sito.z, tipo: 'covo', nome: `Covo: ${nomeSito(c.sito)}` }));
    const luoghi = d.carta()?.luoghi ?? [];
    for (const l of Seguito.locande) {
      // Salvataggi di prima senza coordinate: il borgo dall'id ('l' + id del luogo).
      const b = l.x != null ? l : luoghi.find((q) => 'l' + q.id === l.borgo);
      if (b) out.push({ x: b.x, z: b.z, tipo: 'stalla', nome: `${l.cavallo.nome} dall'oste` });
    }
    return out;
  }

  return {
    controlla, segniCarta, opzioniPorta, sitoVicino, invito, apriCovo, dopoSonno, sezioneDiario,
    /** Moltiplicatore della Forza spesa camminando (Ombra in bosco, palude, montagna), aggiornato ogni secondo. */
    get fattoreForza() { return fattoreForza; },
  };
}
