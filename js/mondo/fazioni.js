// Knight Dawn — Casate generate dal seme (anticipo di G3, docs/FACTIONS.md §1–§2, approvato dall'utente il 29/11/2026).
// Modulo ES senza grafica né DOM. Perimetro di questo anticipo: casate (nome, carattere, sede e vassalli, forza),
// relazioni fra casate vicine (rivali o amiche), territorio per distanza (con terre di nessuno). Restano a G3: unioni,
// alleanze, blasoni, colori sulla Carta, stendardi, giuramento, simulazione.
//
// Le casate si ricavano dalla Carta già generata (carta.luoghi), quindi non cambiano le Carte (nessun
// VERSIONE_GENERATORE): una per rocca di classe «maggiore» o «casata»; ogni rocca «minore» è vassalla della sede più
// vicina. Città e monasteri restano fuori (comuni e ordini arriveranno con G3).
// La casata della rocca di partenza ha il nome di `vegliaNomeCasata(seme)` (js/data/events_veglia.js): stessa lista,
// stesso indice, così il nome visto nella Veglia non cambia.

export const NOMI_CASATE = [
  'Ashford', 'Blackmoor', 'Caswold', 'Daynor', 'Dustane', 'Fossway', 'Glovern', 'Hornwold', 'Karstane', 'Mallistor',
  'Manderlane', 'Mormount', 'Redwynne', 'Ryswold', 'Swanmere', 'Tarlow', 'Westerlyn', 'Whentmoor', 'Cargill', 'Strongharrow',
  'Morthane', 'Valdris', 'Amrothe', 'Lossarn', 'Eorling', 'Durenhall', 'Sommerlane', 'Torane', 'Holmgarde', 'Vancel',
];
export const CARATTERI = ['ambiziosa', 'prudente', 'pia', 'avida', 'crudele', 'onorevole'];

export const FAZIONI = {
  // Raggio d'influenza (m) per classe della rocca: oltre, terra di nessuno (docs/FACTIONS.md §2, versione semplice:
  // distanza in linea d'aria pesata, non ancora il costo di viaggio).
  raggio: { maggiore: 24000, casata: 17000, minore: 9000 },
  vicine: 38000,       // m fra due sedi: entro, le casate hanno una relazione (rivali o amiche)
  quotaRivali: 0.5,    // frazione delle coppie vicine che sono rivali (almeno una rivale per casata, se ha vicine)
};

// Numero pseudocasuale stabile da una stringa (FNV-1a → [0, 1)).
function caso(chiave) {
  let h = 2166136261;
  for (let i = 0; i < chiave.length; i++) { h ^= chiave.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000003) / 1000003;
}

/**
 * Casate della Carta. Ritorna { casate: [{ id, nome, carattere, sede, rocche: [idLuogo], x, z, forza }],
 * relazione(a, b) → −1 rivali | 0 | +1 amiche, rivali(id) → [id], casataDi(x, z) → casata | null, perLuogo(idLuogo) }.
 */
export function generaCasate(carta) {
  const seme = carta.seme ?? 0;
  const rocche = (carta.luoghi ?? []).filter((l) => l.tipo === 'rocca');
  const sedi = rocche.filter((l) => l.classe === 'maggiore' || l.classe === 'casata');
  const partenza = rocche.find((l) => l.partenza);
  // La sede della partenza: lei stessa, o la sede più vicina se la partenza fosse una rocca minore.
  const vicina = (l, tra) => tra.reduce((m, s) => (Math.hypot(s.x - l.x, s.z - l.z) < Math.hypot(m.x - l.x, m.z - l.z) ? s : m), tra[0]);
  const sedePartenza = partenza ? (sedi.includes(partenza) ? partenza : sedi.length ? vicina(partenza, sedi) : null) : null;
  // Nomi: la sede della partenza prende quello di vegliaNomeCasata, le altre i restanti in un ordine dal seme.
  const iPartenza = Math.abs(Math.floor(seme)) % NOMI_CASATE.length;
  const liberi = NOMI_CASATE.map((n, i) => i).filter((i) => i !== iPartenza)
    .sort((a, b) => caso(`${seme}:nome:${a}`) - caso(`${seme}:nome:${b}`));
  const casate = sedi.map((s) => ({
    id: `casata.${s.id}`,
    nome: 'Casata ' + NOMI_CASATE[s === sedePartenza ? iPartenza : liberi.shift() ?? iPartenza],
    carattere: CARATTERI[Math.floor(caso(`${seme}:carattere:${s.id}`) * CARATTERI.length)],
    sede: s.id, rocche: [s.id], x: s.x, z: s.z, classe: s.classe, partenza: s === sedePartenza,
  }));
  const diSede = new Map(casate.map((c) => [c.sede, c]));
  const perLuogo = new Map(casate.map((c) => [c.sede, c]));
  for (const r of rocche) {
    if (perLuogo.has(r.id) || !sedi.length) continue;
    const c = diSede.get(vicina(r, sedi).id);
    c.rocche.push(r.id);
    perLuogo.set(r.id, c);
  }
  for (const c of casate) c.forza = (c.classe === 'maggiore' ? 3 : 2) + c.rocche.length - 1;

  // Relazioni fra sedi vicine: una parte rivali, il resto amiche; ogni casata con vicine ne ha almeno una rivale.
  const rel = new Map();
  const chiave = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const coppie = [];
  for (let i = 0; i < casate.length; i++) for (let j = i + 1; j < casate.length; j++) {
    const a = casate[i], b = casate[j], d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < FAZIONI.vicine) coppie.push({ a, b, d, r: caso(`${seme}:rel:${a.id}:${b.id}`) });
  }
  for (const p of coppie) rel.set(chiave(p.a.id, p.b.id), p.r < FAZIONI.quotaRivali ? -1 : 1);
  for (const c of casate) {
    const mie = coppie.filter((p) => p.a === c || p.b === c);
    if (mie.length && !mie.some((p) => rel.get(chiave(p.a.id, p.b.id)) === -1)) {
      const p = mie.reduce((m, q) => (q.d < m.d ? q : m));      // la più vicina diventa rivale
      rel.set(chiave(p.a.id, p.b.id), -1);
    }
  }
  const perId = new Map(casate.map((c) => [c.id, c]));
  const relazione = (a, b) => (a === b ? 1 : rel.get(chiave(a, b)) ?? 0);
  const rivali = (id) => casate.filter((c) => relazione(id, c.id) === -1).map((c) => c.id);

  // Territorio: la rocca (sede o vassalla) con la distanza pesata minore; oltre il raggio, nessuno.
  function casataDi(x, z) {
    let best = null, bd = 1;
    for (const r of rocche) {
      const c = perLuogo.get(r.id);
      if (!c) continue;
      const d = Math.hypot(r.x - x, r.z - z) / (FAZIONI.raggio[r.classe] ?? FAZIONI.raggio.minore);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  return { casate, perId, relazione, rivali, casataDi, perLuogo: (id) => perLuogo.get(id) ?? null };
}

/** Controlli per la verifica in Node: nomi unici, la partenza ha una casata, ogni casata con vicine ha una rivale. */
export function verificaCasate(carta, f = generaCasate(carta)) {
  const errori = [];
  const nomi = new Set(f.casate.map((c) => c.nome));
  if (nomi.size !== f.casate.length) errori.push('nomi di casata ripetuti');
  if (!f.casate.some((c) => c.partenza)) errori.push('la rocca di partenza non ha una casata');
  const p = (carta.luoghi ?? []).find((l) => l.partenza);
  if (p && f.casataDi(p.x, p.z)?.partenza !== true) errori.push('il borgo di partenza non sta nel territorio della sua casata');
  return { ok: !errori.length, errori, casate: f.casate.length, rivalita: f.casate.reduce((n, c) => n + f.rivali(c.id).length, 0) / 2 };
}
