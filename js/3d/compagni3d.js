// Knight Dawn — il seguito nella Scena (G5, docs/COMPANIONS.md §6): apprendista e compagni d'arme seguono il cavaliere a
// piedi, in formazione dietro di lui. Le figure sono quelle delle persone (persone3d.js): una InstancedMesh propria, quindi
// **una chiamata di disegno** per tutto il seguito (≤ 4 figure, ~1.250 triangoli l'una). Niente cavalli per i compagni
// (un cavallo costa ~12 chiamate): quando il cavaliere è in sella il seguito non si disegna (decisione del cardine,
// 4/12/2026). Niente collisioni: le figure seguono una formazione morbida e si posano sul suolo della Scena.
//
// Interfaccia per main.js: creaCompagni3d({ creaPersone, quota, contiene }) → { object, aggiorna(dt, stato) }, con
//   stato = { cavaliere: knight.stato | null, visibile: bool, membri: [{ id, nome, ruolo: 'lama'|'ombra'|'conoscitore'|'apprendista' }] }.

import * as THREE from 'three';

// Posto di ciascuno rispetto al cavaliere: [di lato (m, + a destra), dietro (m)].
const POSTI = { lama: [1.3, 2.0], ombra: [-1.4, 2.4], conoscitore: [0.2, 3.6], apprendista: [-0.4, 1.5] };
const SEGUI = { scatto: 22, raccogli: 1.6, minimo: 1.2, girata: 6 };   // m oltre cui si riposiziona; guadagno; m/s minimi; rad/s
// Vesti per ruolo (le pelli le dà il seme).
const VESTI = { lama: '#5a2a22', ombra: '#3a4a2e', conoscitore: '#2a3550', apprendista: '#8a7650' };
const PELLI = ['#e0b896', '#c99a74', '#a8795a', '#d6a884'];

/**
 * @param {{ creaPersone: () => { creaPersona: Function, finisci: () => THREE.Object3D|null },
 *   quota: (x: number, z: number) => number, contiene: (x: number, z: number) => boolean }} o
 */
export function creaCompagni3d(o) {
  const object = new THREE.Group();
  object.name = 'seguito';
  let firma = '', figure = [], comune = null, eraVisibile = false;

  function rifai(membri) {
    if (comune) {
      object.remove(comune);
      comune.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });   // il materiale è condiviso (persone3d.js)
      comune = null;
    }
    for (const f of figure) object.remove(f.p.object);
    figure = [];
    if (!membri.length) return;
    const fabbrica = o.creaPersone();
    for (const m of membri) {
      let seme = 7;
      for (let i = 0; i < m.id.length; i++) seme = (seme * 31 + m.id.charCodeAt(i)) >>> 0;
      const p = fabbrica.creaPersona({ ruolo: m.ruolo === 'lama' ? 'soldato' : 'popolano', seme: seme || 1,
        colori: { veste: VESTI[m.ruolo] ?? '#6a5a40', pelle: PELLI[seme % PELLI.length] } });
      object.add(p.object);
      figure.push({ p, ruolo: m.ruolo, x: 0, z: 0, dir: 0, posato: false });
    }
    comune = fabbrica.finisci();
    if (comune) object.add(comune);
  }

  /** Il posto di una figura nella formazione dietro il cavaliere (coordinate della Scena). */
  function posto(f, k) {
    const [lato, dietro] = POSTI[f.ruolo] ?? [0, 2.5];
    const sx = Math.sin(k.direzione), cz = Math.cos(k.direzione);    // avanti = (sin, cos); destra = (cos, −sin)
    return { x: k.x - sx * dietro + cz * lato, z: k.z - cz * dietro - sx * lato };
  }

  function aggiorna(dt, { cavaliere: k, visibile, membri }) {
    const nuova = membri.map((m) => m.id + m.ruolo).join('|');
    if (nuova !== firma) { firma = nuova; rifai(membri); }
    const vedi = !!(visibile && k && figure.length);
    object.visible = vedi;
    if (!vedi) { eraVisibile = false; return; }
    const vk = Math.max(0, k.velEffettiva ?? 0);
    for (const f of figure) {
      const t = posto(f, k);
      let dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz);
      // Al primo apparire, dopo un salto (cambio di Scena, risveglio) o se è rimasto indietro: subito al suo posto.
      if (!eraVisibile || !f.posato || d > SEGUI.scatto) { f.x = t.x; f.z = t.z; f.dir = k.direzione; f.posato = true; dx = dz = d = 0; }
      const v = d > 0.15 ? Math.min(d * SEGUI.raccogli + SEGUI.minimo, vk * 1.35 + 2.5) : 0;
      if (v > 0) { const s = Math.min(1, (v * dt) / d); f.x += dx * s; f.z += dz * s; }
      // Guarda dove va, da fermo dove guarda il cavaliere.
      const voluto = v > 0.3 ? Math.atan2(dx, dz) : k.direzione;
      let a = voluto - f.dir;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      f.dir += Math.sign(a) * Math.min(Math.abs(a), SEGUI.girata * dt);
      const y = o.contiene(f.x, f.z) ? o.quota(f.x, f.z) : (k.y ?? 0);
      f.p.object.position.set(f.x, y, f.z);
      f.p.object.rotation.y = f.dir;
      f.p.update(dt, { modo: v > 0.3 ? 'cammina' : 'fermo', velocita: v });
    }
    eraVisibile = true;
  }

  return { object, aggiorna };
}
