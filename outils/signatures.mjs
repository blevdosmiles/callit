// CallIt! · La signature des nouvelles cartes Pokémon (data/signatures.bin), pour les reconnaître à leur image (signature.js).
// Ajoute seulement les cartes qui ont une empreinte (data/empreintes.json, à lancer avant) et pas encore de signature, avec le même
// modèle que l'appli (vendor/signature/carte-1.onnx). Besoin de : npm install sharp.
// node outils/signatures.mjs [--tout] [--limite 100] [--sortie data/signatures.bin]      --tout : refait toutes les signatures (si le modèle change)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), sharp = (await import('sharp')).default, ort = require('../vendor/ort/ort.wasm.min.js');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const F = 'data/signatures.bin', OUT = arg('--sortie', F), LIMITE = +arg('--limite', 0) || Infinity, L = 160, H = 224, D = 64;
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = path.resolve('vendor/ort') + '/';
const modele = await ort.InferenceSession.create(fs.readFileSync('vendor/signature/carte-1.onnx'), { executionProviders: ['wasm'] });

// Une clé peut avoir plusieurs signatures (une carte dont l'image officielle ne ressemble pas à la vraie carte)
const sig = []; // [clé, Int8Array]
if (!process.argv.includes('--tout')) {
  const b = fs.readFileSync(F), n = b.readUInt32LE(0), j = JSON.parse(b.subarray(4, 4 + n)); let p = 4 + n;
  for (const [set, nums] of j.k) for (const x of nums.split('|')) { sig.push([set + ':' + x, new Int8Array(b.buffer, b.byteOffset + p, D).slice()]); p += D; }
}
const db = JSON.parse(fs.readFileSync('data/cards.json', 'utf8')), IM = JSON.parse(fs.readFileSync('data/images.json', 'utf8'));
if (IM.cards !== db.generated) { console.log('data/images.json ne correspond pas à data/cards.json : rien de fait.'); process.exit(0); }
const B36 = '0123456789abcdefghijklmnopqrstuvwxyz', BASE = { en: ['en', 'fr', 'es', 'it', 'pt', 'de'], ja: ['ja', 'zh-tw', 'th', 'id', 'ko', 'zh-cn'] };
function urls(i, suite) { // même ordre que outils/empreintes.mjs
  const c = db.cards[i], s = db.sets[c.s], m = B36.indexOf(IM.mask[i * 2]) * 36 + B36.indexOf(IM.mask[i * 2 + 1]), e = encodeURIComponent;
  const out = (BASE[s.reg] || BASE.en).filter((l, k) => m & (1 << k)).map(l => db.imageBase.replace('{serie}', e(s.serie)).replace('{set}', e(s.id)).replace('{num}', e(c.num)).replace('high.webp', 'low.webp').replace('{lang}', l));
  if (IM.ptcg[i]) out.push('https://images.pokemontcg.io/' + IM.ptcg[i] + '.png');
  if (!out.length && IM.cc && IM.cc[i]) out.push('https://img.cardcorpus.com/s1/240/' + IM.cc[i] + '.avif');
  if (!out.length && IM.alt[i] != null && !suite) out.push(...urls(IM.alt[i], true));
  return out;
}
async function image(url) {
  for (let t = 0; t < 3; t++) try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status);
    return await sharp(Buffer.from(await r.arrayBuffer())).flatten({ background: '#808080' }).toColourspace('srgb').resize(L, H, { fit: 'fill' }).raw().toBuffer();
  } catch (e) { if (t === 2) console.log('échec', url, e.message); else await new Promise(s => setTimeout(s, 2000 * (t + 1))); }
  return null;
}
async function signature(d) {
  const n = L * H, f = new Float32Array(3 * n); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c * n + i] = (d[i * 3 + c] - 127) / 128;
  return Int8Array.from((await modele.run({ x: new ort.Tensor('float32', f, [1, 3, H, L]) })).y.data, v => Math.max(-127, Math.min(127, Math.round(v * 127))));
}
const a = new Set(sig.map(x => x[0])), voulues = new Set(JSON.parse(fs.readFileSync('data/empreintes.json', 'utf8')).k), todo = [];
db.cards.forEach((c, i) => { const s = db.sets[c.s], k = s.reg + ':' + s.id + ':' + c.num; if (voulues.has(k) && !a.has(k) && todo.length < LIMITE) todo.push([k, urls(i)]); });
console.log(todo.length, 'cartes à ajouter à', sig.length);
let suivant = 0, n = 0;
await Promise.all(Array.from({ length: 12 }, async () => { while (suivant < todo.length) {
  const [k, u] = todo[suivant++]; let d = null; for (const x of u) if ((d = await image(x))) break;
  if (d) { sig.push([k, await signature(d)]); n++; }
} }));
if (!n) { console.log('Rien de nouveau.'); process.exit(0); }
const set = k => k.slice(0, k.indexOf(':', k.indexOf(':') + 1)), groupes = new Map();
for (const x of sig) { const s = set(x[0]); if (!groupes.has(s)) groupes.set(s, []); groupes.get(s).push(x); }
const k = [...groupes].map(([s, l]) => [s, l.map(x => x[0].slice(s.length + 1)).join('|')]), tete = Buffer.from(JSON.stringify({ v: 1, d: D, n: sig.length, k })), t4 = Buffer.alloc(4); t4.writeUInt32LE(tete.length);
fs.writeFileSync(OUT, Buffer.concat([t4, tete, ...[...groupes.values()].flat().map(x => Buffer.from(x[1].buffer, x[1].byteOffset, D))]));
console.log(n, 'signatures ajoutées,', sig.length, 'en tout,', (fs.statSync(OUT).size / 1e6).toFixed(2), 'Mo');
