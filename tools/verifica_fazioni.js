#!/usr/bin/env node
// Knight Dawn — verifica delle fazioni (js/mondo/fazioni.js) sui mondi generati, in Node, senza browser.
//   node tools/verifica_fazioni.js                 30 semi (570549 e 1…29; ~6 s a seme)
//   node tools/verifica_fazioni.js 570549,777      solo quei semi
//   node tools/verifica_fazioni.js --dettagli      in più: casate, unioni e alleanze di ogni seme
// Controlli (verificaCasate): nomi e blasoni unici, almeno FAZIONI.minimoCasate casate, 2–4 unioni di almeno due casate
// senza rivali dentro, alleanze mai fra rivali, ogni casata con un territorio, la partenza nel territorio della sua
// casata; stemma e soprannome d'accordo, e lo stesso blasone da ogni fonte (generato, mondo salvato, vista viva).
// Riporta anche le quote: indipendenti, rivalità, terre di nessuno. Esce con 1 se qualcosa non va.
'use strict';
const path = require('path');
const RADICE = path.join(__dirname, '..');
const DETTAGLI = process.argv.includes('--dettagli');
const elenco = process.argv.slice(2).find((a) => /^\d/.test(a));
const SEMI = elenco ? elenco.split(',').map(Number) : [570549, ...Array.from({ length: 29 }, (_, i) => i + 1)];

(async () => {
  const imp = (f) => import(path.join(RADICE, 'js/mondo', f));
  const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade }, { fiumiFini }, { aggiungiSiti, completaSiti }, { aggiungiNomi },
    { generaCasate, verificaCasate, blasonaturaDi, puoGiurare, giorniDiProva, rischioTerra, stemmiDiVentura, puoAffiliarsi, gradoDi, stimaNelTempo, roccheDelleCelle,
      datiCasate, costruisciCasate, casateIniziali, casateDelGiuramento, legamiCasata, elencoNoti }, { iniziaCronaca, vistaCronaca, avanzaCronaca, CRONACA }] =
    await Promise.all(['carta.js', 'luoghi.js', 'strade.js', 'scena.js', 'siti.js', 'nomi.js', 'fazioni.js', 'cronaca.js'].map(imp));
  const { tipoDelNome } = await imp('nomi.js'), F = await imp('fazioni.js');
  // Nomi di persona (signori ed eredi, cavalieri): mai una desinenza di luogo (07/12/2026, «chi è chi»).
  const PERSONE = [...F.NOMI_SIGNORI, ...F.NOMI_SIGNORE];
  { const luogoDi = PERSONE.filter((n) => tipoDelNome(n));
    if (luogoDi.length) { console.log(`✗ nomi di persona che sembrano luoghi: ${luogoDi.join(', ')}`); falliti++; } }
  // Regole del giuramento e delle terre nemiche (G3 passo 3), su casi scritti a mano.
  let falliti = 0;
  const regole = [
    ['onorevole rifiuta Onore 0', !puoGiurare({ id: 'a', carattere: 'onorevole' }, { onore: 0 }).ok],
    ['onorevole accetta Onore +1', puoGiurare({ id: 'a', carattere: 'onorevole' }, { onore: 1 }).ok],
    ['crudele accetta Onore −5', puoGiurare({ id: 'a', carattere: 'crudele' }, { onore: -5 }).ok],
    ['la tradita non perdona senza nuove gesta', !puoGiurare({ id: 'a', carattere: 'avida' }, { onore: 5, rep: 2, sciolti: [{ id: 'a', giorno: 0, tradimento: true }] }).ok],
    ['la tradita non perdona senza onore', !puoGiurare({ id: 'a', carattere: 'avida' }, { onore: 2, rep: 4, sciolti: [{ id: 'a', giorno: 0, tradimento: true }] }).ok],
    ['la tradita perdona onore e gesta', puoGiurare({ id: 'a', carattere: 'avida' }, { onore: 3, rep: 3, sciolti: [{ id: 'a', giorno: 0, tradimento: true }] }).ok],
    ['congedo in pace: si torna', puoGiurare({ id: 'a', carattere: 'prudente' }, { onore: 0, rep: -1, sciolti: [{ id: 'a', giorno: 0 }], oggi: 10 }).ok],
    ['incostante: soglia più alta', !puoGiurare({ id: 'a', carattere: 'prudente' }, { onore: 0, sciolti: [{ id: 'b', giorno: 0 }, { id: 'c', giorno: 5 }], oggi: 10 }).ok],
    ['incostante: prova doppia', giorniDiProva([{ id: 'b', giorno: 0 }, { id: 'c', giorno: 5 }], 10) === 50],
    ['prova normale', giorniDiProva([], 10) === 25],
    ['terra nemica con insegne: porte chiuse', rischioTerra({ relazione: () => -1 }, { id: 'q' }, 's', true).porteChiuse],
    ['terra nemica senza insegne: rischio minore', rischioTerra({ relazione: () => -1 }, { id: 'q' }, 's', false).moltiplicatore < 3],
    ['di ventura nessuna terra nemica', !rischioTerra({ relazione: () => -1 }, { id: 'q' }, null, true).nemica],
    ['terre di nessuno', !rischioTerra({ relazione: () => -1 }, null, 's', true).nemica],
    ['di ventura: nemiche le rivali del committente', rischioTerra({ relazione: () => -1 }, { id: 'q' }, null, true, 0, ['k']).committente === 'k'],
    ['di ventura: porte aperte anche ai nemici del committente', !rischioTerra({ relazione: () => -1 }, { id: 'q' }, null, true, 0, ['k']).porteChiuse],
    ['ordine: rifiuta Onore −1', !puoAffiliarsi({ tipo: 'ordine' }, { onore: -1 }).ok],
    ['ordine: accetta anche i giurati', puoAffiliarsi({ tipo: 'ordine' }, { onore: 0, signore: 's' }, { cittaNemica: () => true }).ok],
    ['città nemica del signore: no', !puoAffiliarsi({ tipo: 'citta', id: 'c' }, { onore: 0, signore: 's' }, { cittaNemica: () => true }).ok],
    ['città amica: sì', puoAffiliarsi({ tipo: 'citta', id: 'c' }, { onore: 0, signore: 's' }, { cittaNemica: () => false }).ok],
    ['reputazione: nemico giurato non commercia e ha la taglia', gradoDi(-5).prezzi === null && gradoDi(-5).taglia],
    ['reputazione: sconosciuto a prezzo pieno, contratti fino al rischio 4', gradoDi(0).prezzi === 1 && gradoDi(0).contratti === 4],
    ['reputazione: campione ospite a corte, contratti fino al 5', gradoDi(5).corte === 'ospite' && gradoDi(5).contratti === 5],
    ['reputazione: prezzi che scendono con la stima', [-3, -2, -1, 0, 1, 2, 3, 4, 5].every((v, i, a) => !i || gradoDi(v).prezzi < gradoDi(a[i - 1]).prezzi)],
    ['reputazione: la stima torna verso 0 col tempo', stimaNelTempo(4, 300) === 2 && stimaNelTempo(-4, 300) === -3],
    ['reputazione: la tradita non dimentica', stimaNelTempo(-3, 3000, true) === -3],
    ['tre stemmi di ventura diversi', new Set(stemmiDiVentura('x').map((b) => b.figura)).size === 3],
  ];
  for (const [nome, ok] of regole) if (!ok) { console.log('   ✗ regola: ' + nome); falliti++; }
  console.log(`regole del giuramento: ${regole.length - regole.filter(([, ok]) => !ok).length}/${regole.length}`);
  const somma = { casate: [], unioni: [], alleanze: [], indipendenti: [], libere: [], ms: [] };
  const vocazioni = {}, disposizioni = {}, figure = new Set(), forme = {}, esempi = [], conoscenza = [];
  const formaDi = (x) => x.forma;
  for (const seme of SEMI) {
    const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(fiumiFini(generaCarta(seme))))));
    aggiungiNomi(carta);
    const t = performance.now();
    const f = generaCasate(carta);
    const ms = performance.now() - t;
    const v = verificaCasate(carta, f);
    // Il territorio per rocca (G4, il mondo che si muove) deve dare lo stesso territorio di G3.
    { const rc = roccheDelleCelle(carta), idx = new Map(f.casate.map((c, i) => [c.id, i]));
      for (let k = 0; k < rc.cella.length; k++) {
        const atteso = rc.cella[k] < 0 ? -1 : idx.get(f.perLuogo(rc.rocche[rc.cella[k]].id)?.id) ?? -1;
        if (atteso !== f.territorio[k]) { v.errori.push('territorio per rocca diverso da quello delle casate'); v.ok = false; break; }
      } }
    // Una sola fonte per lo stemma (segnalazione dell'utente, 07/12/2026): diario, Carta, vessilli, cavaliere e carrozze
    // leggono il blasone dalle casate in gioco, che vengono da una di queste: generate oggi, rilette dal mondo salvato,
    // rilette da un mondo salvato prima dei soprannomi, vista viva della cronaca. Stesso blasone, stessa chiave, stesso
    // soprannome e stesse rocche (i vessilli di una rocca sono quelli di perLuogo) in tutte. Stemma e soprannome
    // d'accordo: verificaCasate (coerenzaStemma).
    { const dati = datiCasate(carta), vecchi = structuredClone(dati);
      for (const c of vecchi.casate) { delete c.soprannome; delete c.cognome; delete c.detti; }
      const fonti = { salvato: costruisciCasate(carta, structuredClone(dati)), 'salvato prima dei soprannomi': costruisciCasate(carta, vecchi),
        'vista viva': vistaCronaca(f, iniziaCronaca(carta, f), carta) };
      const sbaglio = (t) => { v.errori.push(t); v.ok = false; };
      for (const c of f.casate) {
        const b = c.blasone, attesa = `${b.campo}-${b.pezza}-${b.figura}-${b.disposizione}${b.minore ? '-' + b.minore : ''}`;
        if (b.chiave !== attesa) sbaglio(`${c.nome}: chiave ${b.chiave}, i campi dicono ${attesa}`);
        for (const [nome, g] of Object.entries(fonti)) {
          const x = g.perId.get(c.id);
          if (JSON.stringify(x?.blasone) !== JSON.stringify(b)) sbaglio(`${c.nome}, ${nome}: blasone ${x?.blasone?.chiave} invece di ${b.chiave}`);
          if (x?.soprannome?.testo !== c.soprannome.testo) sbaglio(`${c.nome}, ${nome}: «${x?.soprannome?.testo}» invece di «${c.soprannome.testo}»`);
          for (const r of c.rocche) if (g.perLuogo(r)?.id !== c.id) sbaglio(`${nome}: i vessilli della rocca ${r} sono della ${g.perLuogo(r)?.nome}, non della ${c.nome}`);
        }
      } }
    // Nomi per tipo (richiesta dell'utente, 07/12/2026): ogni luogo con nome ha la desinenza del suo tipo, la casata si
    // chiama dalla sua sede, nessun luogo si chiama come una persona.
    { const sbaglio = (t) => { v.errori.push(t); v.ok = false; };
      const nominati = [...carta.luoghi, ...(carta.siti ?? []).filter((x) => x.nome)].filter((x) => x.nome);
      const sbagliati = nominati.filter((x) => tipoDelNome(x.nome) !== x.tipo);
      if (sbagliati.length) sbaglio(`${sbagliati.length} nomi senza la desinenza del loro tipo: ${sbagliati.slice(0, 4).map((x) => `${x.nome} (${x.tipo})`).join(', ')}`);
      const persone = new Set(PERSONE);
      const comePersona = nominati.filter((x) => persone.has(x.nome));
      if (comePersona.length) sbaglio(`luoghi col nome di una persona: ${comePersona.map((x) => x.nome).join(', ')}`);
      if (new Set(f.casate.map((c) => c.signore.nome)).size !== f.casate.length) sbaglio(`signori con lo stesso nome: ${f.casate.map((c) => c.signore.nome).join(', ')}`);
      for (const c of f.casate) {
        const sede = carta.luoghi.find((l) => l.id === c.sede);
        if (sede?.nome && c.nome !== `Casata di ${sede.nome}`) sbaglio(`${c.nome}: la sede è ${sede.nome}`);
        if (sede?.nome && (c.cognome !== sede.nome || !c.detti.startsWith(`Quelli di ${sede.nome}, detti `))) sbaglio(`${c.nome}: cognome «${c.cognome}», detti «${c.detti}»`);
      } }
    // Conoscenza progressiva (08/12/2026, ristretta il 12/12/2026). All'inizio della Storia il garzone conosce una sola
    // casata (la sua) e nessun legame: i legami della sua scheda sono voci senza nomi né numeri. Dopo l'investitura
    // (giurato alla casata di partenza) si aggiungono il sovrano e le alleate dirette, mai tutte; i legami scritti (dopo
    // 300 giorni di cronaca, con le guerre) non nominano mai una casata sconosciuta.
    { const sbaglio = (t) => { v.errori.push(t); v.ok = false; };
      const partenza = f.casate.find((c) => c.partenza);
      const iniz = casateIniziali(f, carta, partenza?.id);
      if (!partenza || iniz.size !== 1 || !iniz.has(partenza.id)) sbaglio(`all'inizio si conoscono ${iniz.size} casate (deve essere 1: la propria)`);
      const st = iniziaCronaca(carta, f);
      for (let g = CRONACA.giroMinore; g <= 300; g += CRONACA.giroMinore) avanzaCronaca(st, carta, f, g);
      const vv = vistaCronaca(f, st, carta);
      const nomiCasate = f.casate.map((c) => c.nome);
      const re = (n) => new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u');
      const testi = (L) => [L.alleate ?? '', L.rivali, ...L.guerre.map((x) => x.contro)];
      // Garzone: nessun legame noto (né nomi di casate né numeri, tranne l'unione, che porta il nome del sovrano).
      const G = legamiCasata(vv, partenza.id, (id) => iniz.has(id), { vago: true });
      for (const t of testi(G)) if (nomiCasate.some((n) => re(n).test(t)) || /\d|\b(due|tre|quattro|cinque)\b/i.test(t)) sbaglio(`il garzone sa troppo: «${t}»`);
      // Dopo l'investitura.
      const dopo = new Set([...iniz, ...casateDelGiuramento(f, partenza.id)]), nota = (id) => dopo.has(id);
      conoscenza.push([dopo.size, f.casate.length]);
      if (dopo.size >= f.casate.length) sbaglio(`dopo l'investitura si conoscono tutte le ${f.casate.length} casate`);
      const ignoti = f.casate.filter((c) => !dopo.has(c.id)).map((c) => c.nome);
      const nomina = (t) => ignoti.find((n) => re(n).test(t));
      for (const id of dopo) {
        for (const t of testi(legamiCasata(vv, id, nota))) {
          const n = nomina(t);
          if (n) { sbaglio(`la scheda della ${f.perId.get(id).nome} nomina la ${n}, che non si conosce: «${t}»`); break; }
        }
      }
      for (const u of vv.unioni) if (u.membri.some(nota) && nomina(elencoNoti(vv, u.membri, nota))) sbaglio(`l'unione ${u.nome} elenca membri sconosciuti`); }
    for (const c of f.casate) { forme[formaDi(c.soprannome)] = (forme[formaDi(c.soprannome)] ?? 0) + 1; if (esempi.length < 12 && esempi.every((e) => formaDi(e) !== formaDi(c.soprannome) || esempi.length > 6)) esempi.push({ ...c.soprannome, detti: c.detti }); }
    for (const c of f.casate) { vocazioni[c.vocazione.id] = (vocazioni[c.vocazione.id] ?? 0) + 1; disposizioni[c.blasone.disposizione] = (disposizioni[c.blasone.disposizione] ?? 0) + 1; figure.add(c.blasone.figura); }
    somma.casate.push(v.casate); somma.unioni.push(v.unioni); somma.alleanze.push(v.alleanze);
    somma.indipendenti.push(v.indipendenti / v.casate); somma.libere.push(v.terreDiNessuno); somma.ms.push(ms);
    console.log(`seme ${seme}: ${v.ok ? 'ok' : 'ERRORI'} · ${v.casate} casate (${v.indipendenti} indipendenti), ${v.unioni} unioni, `
      + `${v.alleanze} alleanze, ${v.citta} città, ${v.ordini} ordini, ${v.rivalita} rivalità, terre di nessuno ${(v.terreDiNessuno * 100).toFixed(0)}% · ${ms.toFixed(0)} ms`);
    for (const e of v.errori) console.log('   ✗ ' + e);
    if (!v.ok) falliti++;
    if (DETTAGLI) {
      for (const u of f.unioni) console.log(`   ${u.nome}: ${u.membri.map((id) => f.perId.get(id).nome).join(', ')}`);
      for (const a of f.alleanze) console.log(`   alleanza: ${(f.unione(a.a) ?? f.perId.get(a.a)).nome} + ${(f.unione(a.b) ?? f.perId.get(a.b)).nome}`);
      for (const x of [...f.citta, ...f.ordini]) console.log(`   ${x.nome}: ${blasonaturaDi(x.blasone)}${x.casata ? `, ${x.rivale ? 'rivale' : 'in buoni rapporti con'} della ${f.perId.get(x.casata).nome}` : ''}${x.monasteri ? `, ${x.monasteri.length} monasteri` : ''}`);
      for (const c of f.casate) console.log(`   ${c.detti} (${c.carattere}, forza ${c.forza}, vive di ${c.vocazione.id}): ${c.signore.titolo} ${c.signore.nome}, ${blasonaturaDi(c.blasone)}`);
    }
  }
  const forbice = (a, pct = false) => { const m = (x) => (pct ? `${(x * 100).toFixed(0)}%` : Number.isInteger(x) ? x : x.toFixed(0));
    return `${m(Math.min(...a))}–${m(Math.max(...a))}`; };
  console.log(`\n${SEMI.length} semi, ${falliti} con errori. Casate ${forbice(somma.casate)}, unioni ${forbice(somma.unioni)}, `
    + `alleanze ${forbice(somma.alleanze)}, indipendenti ${forbice(somma.indipendenti, true)}, terre di nessuno ${forbice(somma.libere, true)}, `
    + `calcolo ${forbice(somma.ms)} ms.`);
  const elenca = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
  console.log(`Stemmi: ${figure.size} figure diverse; vocazioni: ${elenca(vocazioni)}; disposizioni: ${elenca(disposizioni)}.`);
  console.log(`All'inizio 1 casata nota, nessun legame; dopo l'investitura: ${conoscenza.map(([a, b]) => `${a}/${b}`).join(' ')} casate note.`);
  console.log(`Soprannomi (unici e con la grammatica controllata in ogni seme): ${elenca(forme)}. Per esempio: ${esempi.map((e) => e.detti).join('; ')}.`);
  process.exit(falliti ? 1 : 0);
})();
