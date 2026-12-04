// Knight Dawn — Catalogo dei titoli emergenti (G6, docs/ARCHI.md §1). Solo dati: la logica è in js/archi.js.
// Il titolo non si sceglie: è come il mondo chiama il cavaliere, dalle sue gesta. Nessun bonus numerico.
//
// Ogni titolo: { id, famiglia, vale(g) → punteggio (0 = non lo merita), forma, senza?, luogo?, ricordo }
//   g (le gesta lette da Archi.sintesi): vittorie, sconfitte, fughe, rese, stalli, scontri, umani, bestie, mitici,
//     categorie: { [categoria]: vinti }, categoriaTop: { id, n }, parlamenti, onore, onoreMin, visitati, riusciti,
//     falliti, via, giorniServizio, sciolti, tradimenti, diariPieni, casata (nome del signore o null).
//   forma: testo con {luogo}, {casata}, {bestie}; `senza`: la forma quando il luogo non c'è.
//   luogo: chiave del registro dei luoghi (Archi.gesta.luoghi) da cui prendere il «di …» (il luogo con più gesta).
//   ricordo: come lo ricorderanno (pagina di fine partita e di epilogo).
// Punteggi tutti [DA BILANCIARE] (tools/verifica_archi.js: storie simulate).

// Bestie al plurale, con la preposizione: «il Flagello dei Lupi», «delle Vipere».
const TITOLI_BESTIE = {
  lupo: 'dei Lupi', orso: 'degli Orsi', cinghiale: 'dei Cinghiali', ragno: 'dei Ragni', vipera: 'delle Vipere',
  aquila: 'delle Aquile', cervo: 'dei Cervi', cani: 'dei Cani', gelo: 'del Gelo',
};

const TITOLI = [
  // ─── Mano pesante ───
  { id: 'macellaro', famiglia: 'mano pesante', forma: 'il Macellaro di {luogo}', senza: 'il Macellaro', luogo: 'umano',
    vale: (g) => g.umani >= 6 && g.onoreMin <= -3 ? g.umani * 2 - g.onoreMin : 0,
    ricordo: 'Nei villaggi il suo nome si usa ancora per spaventare i bambini.' },
  { id: 'lamanera', famiglia: 'mano pesante', forma: 'la Lama Nera', luogo: null,
    vale: (g) => g.umani >= 12 && g.onore <= 0 ? g.umani * 1.7 : 0,
    ricordo: 'Pochi lo piansero; molti tirarono il fiato.' },
  // ─── Cacciatori ───
  { id: 'flagello', famiglia: 'cacciatore', forma: 'il Flagello {bestie}', luogo: null,
    vale: (g) => g.categoriaTop.n >= 5 && TITOLI_BESTIE[g.categoriaTop.id] && g.categoriaTop.n >= g.bestie * 0.5 ? g.categoriaTop.n * 2.2 : 0,
    ricordo: 'I pastori lo benedicono ancora, quando le greggi tornano intere.' },
  { id: 'cacciatore', famiglia: 'cacciatore', forma: 'il Cacciatore di {luogo}', senza: 'il Cacciatore', luogo: 'bestia',
    vale: (g) => g.bestie >= 8 && Object.keys(g.categorie).filter((c) => TITOLI_BESTIE[c]).length >= 3 ? g.bestie * 1.6 : 0,
    ricordo: 'Le sue pelli si vedono ancora appese nelle taverne del contado.' },
  { id: 'ammazzamostri', famiglia: 'ammazzamostri', forma: 'l\'Ammazzamostri di {luogo}', senza: 'l\'Ammazzamostri', luogo: 'mitico',
    vale: (g) => g.mitici >= 1 ? 14 + g.mitici * 10 : 0,
    ricordo: 'I cantastorie giurano che le creature delle rovine ne temono ancora il nome.' },
  // ─── Chi scappa ───
  { id: 'ombra', famiglia: 'fuggiasco', forma: 'l\'Ombra di {luogo}', senza: 'l\'Ombra', luogo: 'fuga',
    vale: (g) => g.fughe >= 5 && g.fughe * 2 >= g.vittorie ? g.fughe * 2 : 0,
    ricordo: 'Nessuno lo vide mai cadere: c\'era sempre, un attimo prima, e poi non c\'era più.' },
  { id: 'lepre', famiglia: 'fuggiasco', forma: 'la Lepre di {luogo}', senza: 'la Lepre', luogo: 'fuga',
    vale: (g) => g.fughe >= 8 && g.fughe > g.vittorie * 1.5 ? g.fughe * 2.6 : 0,
    ricordo: 'Ne ridevano nelle osterie; ma era vivo, e loro bevevano.' },
  // ─── Misericordia e giustizia ───
  { id: 'misericordioso', famiglia: 'misericordioso', forma: 'il Misericordioso', luogo: null,
    vale: (g) => g.parlamenti >= 2 && g.onore >= 5 ? g.parlamenti * 5 + g.onore : 0,
    ricordo: 'Molti uomini vivono ancora perché lui scelse le parole invece della lama.' },
  { id: 'giusto', famiglia: 'misericordioso', forma: 'il Giusto', luogo: null,
    vale: (g) => g.onore >= 10 && g.onoreMin >= 0 && g.scontri >= 4 ? g.onore * 1.6 : 0,
    ricordo: 'Quando qualcuno giura davanti al borgo, giura ancora «sul nome del Giusto».' },
  // ─── Strade ───
  { id: 'pellegrino', famiglia: 'pellegrino', forma: 'il Pellegrino Silenzioso', luogo: null,
    vale: (g) => g.visitati >= 12 && g.scontri * 2 <= g.visitati ? g.visitati * 1.3 : 0,
    ricordo: 'Ogni locanda del regno ha una storia su di lui, e nessuna è uguale all\'altra.' },
  { id: 'viandante', famiglia: 'pellegrino', forma: 'il Viandante', luogo: null,
    vale: (g) => g.visitati >= 25 ? g.visitati * 0.9 : 0,
    ricordo: 'Dicono che non ci sia strada del regno su cui non abbia lasciato un\'orma.' },
  // ─── Fedeltà ───
  { id: 'fedele', famiglia: 'fedele', forma: 'la Spada della {casata}', senza: 'il Fedele', luogo: null,
    vale: (g) => g.via === 'giurata' && g.giorniServizio >= 75 && !g.sciolti ? g.giorniServizio / 4 + g.riusciti * 2 : 0,
    ricordo: 'Il suo signore fece scolpire il suo nome sulla porta della rocca.' },
  { id: 'spergiuro', famiglia: 'spergiuro', forma: 'lo Spergiuro', luogo: null,
    vale: (g) => g.tradimenti || g.sciolti >= 2 ? 22 + g.sciolti * 8 + g.tradimenti * 12 : 0,
    ricordo: 'Le casate ne ricordano il nome, e non per onorarlo.' },
  { id: 'mercenario', famiglia: 'mercenario', forma: 'la Lama a Pagamento', luogo: null,
    vale: (g) => g.via === 'ventura' && g.riusciti >= 5 ? g.riusciti * 2.6 : 0,
    ricordo: 'Servì chi pagava, e pagare conveniva: il lavoro era sempre fatto.' },
  { id: 'fidato', famiglia: 'mercenario', forma: 'il Fidato di {luogo}', senza: 'il Fidato', luogo: 'incarichi',
    vale: (g) => g.riusciti >= 6 && g.riusciti >= g.falliti * 3 ? g.riusciti * 2 : 0,
    ricordo: 'Chi aveva un lavoro difficile, lo chiedeva a lui per primo.' },
  // ─── Seguito e pellaccia ───
  { id: 'capitano', famiglia: 'capitano', forma: 'il Capitano', luogo: null,
    vale: (g) => g.diariPieni >= 2 ? g.diariPieni * 8 : 0,
    ricordo: 'Chi lo seguì ne parlò per tutta la vita, attorno a molti fuochi.' },
  { id: 'duro', famiglia: 'sopravvissuto', forma: 'il Duro a Morire', luogo: null,
    vale: (g) => g.sconfitte >= 4 ? g.sconfitte * 2.6 : 0,
    ricordo: 'Lo diedero per morto tante volte che, quando morì davvero, nessuno ci volle credere.' },
];
