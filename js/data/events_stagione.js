// Knight Dawn — Catalogo eventi stagionali
// SPENTO (calendario B, 4/12/2026): niente stagioni climatiche, il mondo resta in Primavera (Calendar.stagione = 0).
// Una-tantum per Luce (oncePerLuce: true) con prereq stagione corrente.
// Target: 1–2 eventi per stagione = 4–8 totali.
// Esempi: festa del raccolto (autunno), veglia d'inverno, mercato di
// primavera, calura estiva.
//
// Schema atteso:
//   { id, kind:'stagione', oncePerLuce: true,
//     condition: ctx => Calendar.stagione === N,  // 0=Pri 1=Est 2=Aut 3=Inv
//     options:[...] }
