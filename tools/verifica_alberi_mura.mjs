// Verifica in Node degli alberi dentro le mura (js/mondo/vegetazione.js, ALBERI_MURA): per ogni seme costruisce rocche e
// borghi di tutti i luoghi (rocca3d.js, borgo3d.js, con three.js di lib/ e una tela finta: nessuna grafica) e conta gli
// alberi che cadono nei passaggi di porte, rampe e accessi (vegetazione3d.js, passaggiVietati): deve essere 0.
// Uso: node tools/verifica_alberi_mura.mjs [semi…]   (senza semi: 1–30; ~70 s a seme)
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const RADICE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const THREE_URL = pathToFileURL(path.join(RADICE, 'lib/three/')).href;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: ${JSON.stringify(THREE_URL)} + 'three.module.js', shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: ${JSON.stringify(THREE_URL)} + 'addons/' + spec.slice(13), shortCircuit: true };
  return next(spec, ctx);
}`));
// Tela finta per le texture costruite al caricamento: ogni chiamata non fa nulla.
const nulla = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data'
  ? new Uint8ClampedArray(4 * 512 * 512) : k === 'width' || k === 'height' ? 512 : nulla()), apply: () => nulla(), set: () => true });
globalThis.document = { createElement: () => ({ width: 512, height: 512, style: {}, getContext: () => nulla(), addEventListener() {} }) };
globalThis.window = globalThis;
globalThis.location = { search: '' };
const avvisa = console.warn;
console.warn = (...a) => { if (!String(a[0]).includes('toNonIndexed')) avvisa(...a); };

const J = (f) => import(pathToFileURL(path.join(RADICE, 'js', f)).href);
const [{ generaCarta }, { aggiungiLuoghi }, { aggiungiStrade }, S, { aggiungiSiti, completaSiti }, V, RC, BG, V3] =
  await Promise.all(['mondo/carta.js', 'mondo/luoghi.js', 'mondo/strade.js', 'mondo/scena.js', 'mondo/siti.js',
    'mondo/vegetazione.js', '3d/rocca3d.js', '3d/borgo3d.js', '3d/vegetazione3d.js'].map(J));

const semi = process.argv.slice(2).map(Number);
if (!semi.length) for (let s = 1; s <= 30; s++) semi.push(s);
let errori = 0;
for (const seme of semi) {
  const t0 = performance.now();
  const carta = completaSiti(aggiungiStrade(aggiungiSiti(aggiungiLuoghi(S.fiumiFini(generaCarta(seme))))));
  let alberi = 0, nei = 0, luoghi = 0;
  for (const l of carta.luoghi) {
    if (!l.piani?.[0]?.poligono || l.tipo === 'monastero') continue;
    const cx = S.centroBlocco(l.x), cz = S.centroBlocco(l.z);
    const suolo = { getHeight: (x, z) => S.quotaFinale(carta, x + cx, z + cz) };
    const rocca = RC.createRocca(suolo, l, l.x - cx, l.z - cz, 'temperato', 'prato');
    const borgo = l.piani.length > 1 ? BG.createBorgo(suolo, l, l.x - cx, l.z - cz, rocca, 'temperato', 'prato') : null;
    const ogg = [rocca, borgo].filter(Boolean);
    const vietati = ogg.flatMap((o) => V3.passaggiVietati(o));
    const al = V.alberiDentroMura(ogg.map((o) => V3.fonteAlberi(o, suolo)).filter(Boolean), carta.seme, vietati);
    luoghi++;
    alberi += al.length;
    nei += al.filter((a) => vietati.some((c) => V.distanzaCapsula(a.x, a.z, c) < 0)).length;
  }
  if (nei) errori++;
  console.log(`seme ${seme}: ${luoghi} luoghi, ${alberi} alberi, nei passaggi ${nei}${nei ? '  ✗' : ''}  (${Math.round((performance.now() - t0) / 1000)} s)`);
}
console.log(errori ? `✗ ${errori} semi con alberi nei passaggi` : '✓ nessun albero nei passaggi');
process.exit(errori ? 1 : 0);
