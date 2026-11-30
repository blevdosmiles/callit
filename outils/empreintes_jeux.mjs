// CallIt! · Index des empreintes d'images des cartes Magic, Yu-Gi-Oh! et One Piece (data/empreintes-<jeu>.json), pour le
// scan gratuit (empreinte.js), comme data/empreintes.json pour Pokémon (outils/empreintes.mjs).
// Images : Yu-Gi-Oh! et One Piece dans le dépôt (img/ygo, img/op) ; Magic sur Scryfall (taille « small »).
// Une image partagée par plusieurs cartes (Yu-Gi-Oh! : la même illustration dans plusieurs sets) n'est lue qu'une fois :
// ces cartes ont la même empreinte, et c'est le texte lu (code du set, ex. LOB-EN001) qui les départage.
// Les empreintes déjà calculées sont gardées dans un cache (adresse de l'image → empreinte) : seules les nouvelles sont lues.
// Usage : node outils/empreintes_jeux.mjs --jeu ygo|op|mtg|lor|fab|rb [--cache dossier] [--limite N] [--sortie fichier]
// Il faut sharp (npm install sharp) pour lire les images.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../empreinte.js');
const sharp = (await import('sharp')).default;

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const G = arg('--jeu', '');
if (!G || G === 'sport' || G === 'pkm' || !fs.existsSync(`data/jeux/${G}.json`)) { console.log('--jeu ygo, op, mtg, lor, fab, rb… (un fichier data/jeux/<jeu>.json)'); process.exit(1); }
const CACHE_DIR = arg('--cache', 'cache-empreintes'), LIMIT = +arg('--limite', 0) || Infinity, OUT = arg('--sortie', `data/empreintes-${G}.json`);
const db = JSON.parse(fs.readFileSync(`data/jeux/${G}.json`, 'utf8'));

// Même adresse d'image que l'appli (imageBase du jeu) ; les images du dépôt sont lues sur le disque
// Empreintes calculées sur les GRANDES images (30/11/2026) : seules les empreintes (24 octets par carte) vont dans l'appli,
// pas les images, donc l'appli ne grossit pas. Magic : Scryfall « normal » (488 px) au lieu de « small » (146 px) ;
// Yu-Gi-Oh! : grande image YGOPRODeck (calcul seulement, rien n'est gardé) ; One Piece : grande image du site officiel.
const GRANDE = { mtg: im => db.imageBase.replace('{size}', 'normal').replace('{im}', im), ygo: im => 'https://images.ygoprodeck.com/images/cards/' + im + '.jpg', op: im => db.fullImage ? db.fullImage.replace('{im}', im) : null };
// Lorcana, Flesh and Blood, Riftbound… : la grande image officielle (fullImage) de la base du jeu, sinon la miniature
const grande = im => (GRANDE[G] || (x => db.fullImage ? db.fullImage.replace('{im}', x) : null))(im);
const PETITE = c => db.imageBase.replace('{size}', 'small').replace('{im}', String(c.im));
const src = c => c.im == null ? null : (process.argv.includes('--petites') ? PETITE(c) : (grande(String(c.im)) || PETITE(c)));

fs.mkdirSync(CACHE_DIR, { recursive: true });
const CF = path.join(CACHE_DIR, `empreintes-${G}.json`);
const cache = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF, 'utf8')) : {};
const ver = E.BANDES[G] ? 'v1-bande' + E.BANDES[G].join('-') : 'v1'; // à changer si empreinte.js change de calcul : tout le cache est refait

async function hashOf(u) {
  const local = !/^https?:/.test(u);
  const k = ver + ' ' + u + (local ? ' ' + Math.round(fs.statSync(u, { throwIfNoEntry: false })?.mtimeMs || 0) : '');
  if (cache[k] !== undefined) return cache[k];
  for (let t = 0; t < 3; t++) {
    try {
      let buf;
      if (local) { if (!fs.existsSync(u)) { cache[k] = null; return null; } buf = fs.readFileSync(u); }
      else {
        if (G === 'ygo') await new Promise(s => setTimeout(s, 400)); // YGOPRODeck : pas plus de 20 demandes par seconde (8 en parallèle)
        const r = await fetch(u, { headers: { 'User-Agent': 'CallIt/1.0', Accept: 'image/*' }, signal: AbortSignal.timeout(30000) });
        if (r.status === 404) { cache[k] = null; return null; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        buf = Buffer.from(await r.arrayBuffer());
      }
      const { data, info } = await sharp(buf).flatten({ background: '#808080' }).resize({ width: 240 }).raw().toBuffer({ resolveWithObject: true });
      const h = E.describe(data, info.width, info.height, info.channels, false, null, E.BANDES[G] || null);
      cache[k] = Array.from(h, x => x.toString(16).padStart(8, '0')).join('');
      return cache[k];
    } catch (e) { if (t === 2) { console.log('échec', u, e.message); return undefined; } await new Promise(s => setTimeout(s, 2000 * (t + 1))); }
  }
}

// Une seule lecture par image
const byImg = new Map();
for (let i = 0; i < db.cards.length; i++) { const u = src(db.cards[i]); if (!u) continue; if (!byImg.has(u)) { if (byImg.size >= LIMIT) continue; byImg.set(u, []); } byImg.get(u).push(i); }
const todo = [...byImg.keys()];
console.log(G, ':', todo.length, 'images pour', db.cards.length, 'cartes');
const res = new Map(); let done = 0, fails = 0, next = 0; const t0 = Date.now();
async function worker() {
  while (next < todo.length) {
    const u = todo[next++], h = await hashOf(u);
    if (h) res.set(u, h); else if (h === undefined) fails++;
    if (++done % 2000 === 0) { console.log(done, '/', todo.length, Math.round((Date.now() - t0) / 1000) + ' s'); fs.writeFileSync(CF, JSON.stringify(cache)); }
  }
}
await Promise.all(Array.from({ length: G === 'mtg' ? 16 : 8 }, worker));
fs.writeFileSync(CF, JSON.stringify(cache));

// Une empreinte par image différente (u) et, pour chaque carte (clé de l'appli : <jeu>:<set>:<numéro>, dans l'ordre de la
// base), le rang de son empreinte (m). Les cartes à la même image (même illustration dans plusieurs sets) partagent la leur.
const ids = []; for (const [u, list] of byImg) if (res.has(u)) for (const i of list) ids.push([i, res.get(u)]);
ids.sort((a, b) => a[0] - b[0]);
const uniq = new Map(); for (const [, h] of ids) if (!uniq.has(h)) uniq.set(h, uniq.size);
const words = new Uint32Array(uniq.size * 6);
for (const [h, n] of uniq) for (let w = 0; w < 6; w++) words[n * 6 + w] = parseInt(h.slice(w * 8, w * 8 + 8), 16);
const keys = ids.map(([i]) => { const c = db.cards[i]; return G + ':' + db.sets[c.s].id + ':' + c.num; });
fs.writeFileSync(OUT, JSON.stringify({ v: 2, jeu: G, cards: db.generated, n: uniq.size, k: keys, m: ids.map(([, h]) => uniq.get(h)), h: E.encode(words) }));
console.log('Index', G, ':', ids.length, 'cartes,', uniq.size, 'images,', (fs.statSync(OUT).size / 1e6).toFixed(2), 'Mo ; images en échec :', fails);
if (res.size < todo.length * 0.9 && LIMIT === Infinity) { console.log('ERREUR : trop d’images manquantes'); process.exit(1); }
