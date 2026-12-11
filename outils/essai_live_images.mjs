// CallIt! · Banc d'essai « Lire le live » (bulle Android, 10/12/2026) : de faux écrans de téléphone pendant un live
// Whatnot ou eBay Live, tels que l'appli les envoie à la page de la bulle (720 × 1560, JPEG).
// Pour chaque carte tirée au hasard (graine fixe : les mêmes à chaque essai), 3 images d'affilée, comme une carte montrée
// pendant 3 secondes : la vidéo du vendeur en plein écran (fond, carte tenue penchée, en pochette, en toploader ou en boîtier
// gradé, main sur un bord, reflet, flou de mouvement, vidéo compressée), puis par-dessus l'appli du live (barre du vendeur,
// boutons à droite, messages du chat, bouton d'enchère) et la bulle CallIt! en haut.
// Écrit <dossier>/reponses.json : [{ key, files: [3 images], tenue, main, reflet }].
// Usage : node outils/essai_live_images.mjs [--n 200] [--dossier /tmp/essai-live] [--graine 20261210]
import fs from 'node:fs';
import path from 'node:path';
const sharp = (await import('sharp')).default;
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const NB = +arg('--n', 200), DIR = arg('--dossier', '/tmp/essai-live');
const IDX = JSON.parse(fs.readFileSync('data/empreintes.json', 'utf8'));
const db = JSON.parse(fs.readFileSync('data/cards.json', 'utf8'));
const byKey = new Map(db.cards.map(c => { c.set = db.sets[c.s]; return [c.set.reg + ':' + c.set.id + ':' + c.num, c]; }));
let seed = +arg('--graine', 20261210); const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const U = (a, b) => a + (b - a) * rnd(), pick = a => a[(rnd() * a.length) | 0];
const W = 720, H = 1560;

function homography(a, b) {
  const M = [], v = [];
  for (let i = 0; i < 4; i++) { const [x, y] = a[i], [u, w] = b[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); v.push(u); M.push([0, 0, 0, x, y, 1, -w * x, -w * y]); v.push(w); }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; [v[c], v[p]] = [v[p], v[c]]; for (let r = 0; r < 8; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k < 8; k++) M[r][k] -= f * M[c][k]; v[r] -= f * v[c]; } }
  const h = v.map((x, i) => x / M[i][i]); h.push(1); return h;
}
const bil = (s, sw, sh, ch, X, Y, k) => { const x0 = Math.max(0, Math.min(sw - 2, X | 0)), y0 = Math.max(0, Math.min(sh - 2, Y | 0)), fx = Math.min(1, Math.max(0, X - x0)), fy = Math.min(1, Math.max(0, Y - y0)), i0 = (y0 * sw + x0) * ch, i1 = i0 + sw * ch; return (s[i0 + k] * (1 - fx) + s[i0 + ch + k] * fx) * (1 - fy) + (s[i1 + k] * (1 - fx) + s[i1 + ch + k] * fx) * fy; };

/* Une scène (ce qui ne bouge pas pendant les 3 images) : fond, tenue, place de la carte */
function scene() {
  const bg = pick([[U(15, 60), U(15, 60), U(20, 70)], [U(90, 160), U(60, 120), U(30, 80)], [U(150, 220), U(150, 220), U(150, 220)], [U(10, 40), U(40, 90), U(20, 60)], [U(40, 80), U(20, 50), U(60, 110)]]);
  const tenue = pick(['nue', 'nue', 'pochette', 'pochette', 'toploader', 'toploader', 'boitier']);
  // Hauteur de la carte : 22 à 50 % de l'écran (le vendeur la tient près de la caméra, ou la pose plus loin)
  const ch = H * U(0.22, 0.5);
  return {
    bg, tenue, ch, cx: W * U(0.3, 0.7), cy: H * U(0.3, 0.55), ang: U(-14, 14), persp: U(0, 0.07),
    main: rnd() < 0.6 ? pick(['bas', 'gauche', 'droite', 'bas-gauche', 'bas-droite']) : null,
    reflet: rnd() < 0.45, lampe: [U(0.85, 1.15), U(0.85, 1.12), U(0.8, 1.15)], lum: U(0.65, 1.1),
    chat: rnd() < 0.7, videoQ: Math.round(U(35, 65)), videoK: U(0.5, 0.85),
  };
}

/* Une image du live (la carte bouge un peu d'une image à l'autre) */
async function image(card, cw, chh, S, t) {
  const px = new Uint8ClampedArray(W * H * 3);
  const ang = (S.ang + U(-2.5, 2.5)) * Math.PI / 180, cx = S.cx + U(-12, 12), cy = S.cy + U(-12, 12), ch = S.ch * U(0.96, 1.04), cwid = ch * cw / chh;
  const base = [[-cwid / 2, -ch / 2], [cwid / 2, -ch / 2], [cwid / 2, ch / 2], [-cwid / 2, ch / 2]];
  const P = base.map(([x, y], i) => { const p = S.persp * (i < 2 ? 1 : -1) * (rnd() < 0.5 ? 1 : 1); x *= 1 + (i % 3 === 0 ? -p : p) * 0.5; x += U(-0.02, 0.02) * cwid; y += U(-0.02, 0.02) * ch; return [cx + x * Math.cos(ang) - y * Math.sin(ang), cy + x * Math.sin(ang) + y * Math.cos(ang)]; });
  const h = homography(P, [[0, 0], [cw, 0], [cw, chh], [0, chh]]);
  // Plastique autour : toploader (bord 6 %) ou boîtier gradé (bord 9 % et étiquette au-dessus)
  const pl = S.tenue === 'toploader' ? 0.06 : S.tenue === 'boitier' ? 0.09 : S.tenue === 'pochette' ? 0.015 : 0;
  const lab = S.tenue === 'boitier' ? 0.2 : 0;
  const rad = 0.045 * cw, glare = S.reflet ? { x: U(0.1, 0.9), y: U(0.1, 0.9), r: U(0.1, 0.3), a: U(0.3, 0.8) } : null;
  const gx = U(-0.4, 0.4), gy = U(-0.4, 0.4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3, nx = x / W - 0.5, ny = y / H - 0.5;
    const sh = 1 + gx * nx + gy * ny + (rnd() - 0.5) * 0.05;
    let r = S.bg[0] * sh, g = S.bg[1] * sh, b = S.bg[2] * sh;
    const z = h[6] * x + h[7] * y + 1, X = (h[0] * x + h[1] * y + h[2]) / z, Y = (h[3] * x + h[4] * y + h[5]) / z;
    const u = X / cw, v = Y / chh;
    if (pl && u > -pl && u < 1 + pl && v > -pl * 0.72 - lab && v < 1 + pl * 0.72) {
      // plastique : un peu plus clair, bords nets ; étiquette du boîtier en haut
      if (lab && v < -pl * 0.72 + 0.02 && v > -pl * 0.72 - lab) { r = 235; g = 232; b = 225; if (((x + y) >> 3) % 5 === 0 && v > -pl * 0.72 - lab * 0.8 && v < -pl * 0.72 - lab * 0.2) { r = g = b = 40; } }
      else { r = r * 0.8 + 50; g = g * 0.8 + 50; b = b * 0.8 + 55; }
    }
    if (X >= 0 && Y >= 0 && X < cw && Y < chh) {
      const dx = Math.max(0, rad - X, X - (cw - rad)), dy = Math.max(0, rad - Y, Y - (chh - rad));
      if (!(dx && dy) || Math.hypot(dx, dy) <= rad) {
        const al = bil(card, cw, chh, 4, X, Y, 3) / 255;
        let cr = bil(card, cw, chh, 4, X, Y, 0), cg = bil(card, cw, chh, 4, X, Y, 1), cb = bil(card, cw, chh, 4, X, Y, 2);
        cr = cr * al + 128 * (1 - al); cg = cg * al + 128 * (1 - al); cb = cb * al + 128 * (1 - al);
        r = cr * S.lum; g = cg * S.lum; b = cb * S.lum;
        if (pl) { r = r * 0.93 + 18; g = g * 0.93 + 18; b = b * 0.93 + 20; }
        if (glare) { const d = Math.hypot((u - glare.x) * 0.72, v - glare.y) / glare.r, k = glare.a * Math.exp(-d * d * 2); r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
      }
    }
    px[o] = r * S.lampe[0]; px[o + 1] = g * S.lampe[1]; px[o + 2] = b * S.lampe[2];
  }
  // La main du vendeur sur un bord ou un coin de la carte (ellipse couleur peau, floue)
  const over = [];
  if (S.main) {
    const sx = { bas: 0.5, gauche: -0.05, droite: 1.05, 'bas-gauche': 0.05, 'bas-droite': 0.95 }[S.main], sy = { bas: 1.08, gauche: 0.6, droite: 0.6, 'bas-gauche': 1.02, 'bas-droite': 1.02 }[S.main];
    const hx = P[0][0] + (P[1][0] - P[0][0]) * sx + (P[3][0] - P[0][0]) * sy, hy = P[0][1] + (P[1][1] - P[0][1]) * sx + (P[3][1] - P[0][1]) * sy;
    const skin = pick(['#e0ac8a', '#c68863', '#8d5524', '#f1c27d', '#ffdbac']);
    over.push(`<ellipse cx="${hx}" cy="${hy}" rx="${cwid * U(0.18, 0.3)}" ry="${ch * U(0.12, 0.2)}" fill="${skin}" transform="rotate(${U(-30, 30)} ${hx} ${hy})"/>`);
  }
  let vid = sharp(Buffer.from(px.buffer), { raw: { width: W, height: H, channels: 3 } });
  if (over.length) vid = sharp(await vid.composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g filter="url(#f)"><defs><filter id="f"><feGaussianBlur stdDeviation="3"/></filter></defs>${over.join('')}</g></svg>`) }]).png().toBuffer());
  // Vidéo du live : flou de mouvement, image réduite puis agrandie, forte compression
  const bl = U(0.4, 2.2);
  const small = await vid.blur(bl).resize(Math.round(W * S.videoK)).jpeg({ quality: S.videoQ }).toBuffer();
  let frame = await sharp(small).resize(W, H).toBuffer();
  // L'appli du live par-dessus : barre du vendeur, boutons, chat, enchère ; puis la bulle CallIt! en haut (bandeau sombre)
  const chat = S.chat ? ['super carte', 'GG', 'combien ?', 'je prends', 'giveaway à 100', 'trop belle', '5 €'].map((m, i) => `<text x="74" y="${1040 + i * 44}" font-size="24" fill="#fff" font-family="sans-serif"><tspan font-weight="700">membre${i + 1}</tspan> ${m}</text><circle cx="44" cy="${1032 + i * 44}" r="16" fill="#${['c66', '6c6', '66c', 'cc6', 'c6c', '6cc', '999'][i]}"/>`).join('') : '';
  const ui = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect x="0" y="0" width="${W}" height="${0.035 * H}" fill="#000" opacity=".5"/>
    <rect x="${0.04 * W}" y="${0.035 * H}" width="${0.92 * W}" height="${0.095 * H}" rx="22" fill="#18181b"/>
    <text x="${0.06 * W}" y="${0.075 * H}" font-size="26" fill="#fff" font-family="sans-serif">Pikachu · 12 €</text>
    <circle cx="44" cy="${0.16 * H}" r="24" fill="#888"/><text x="80" y="${0.165 * H}" font-size="24" fill="#fff" font-family="sans-serif" font-weight="700">vendeur_cartes</text>
    <text x="${W - 130}" y="${0.165 * H}" font-size="22" fill="#fff" font-family="sans-serif">👁 1,2 k</text>
    ${[0, 1, 2, 3, 4].map(i => `<circle cx="${W - 46}" cy="${880 + i * 90}" r="28" fill="#000" opacity=".45"/>`).join('')}
    ${chat}
    <rect x="20" y="${H - 220}" width="${W - 40}" height="90" rx="16" fill="#000" opacity=".55"/>
    <text x="40" y="${H - 180}" font-size="26" fill="#fff" font-family="sans-serif" font-weight="700">Enchère #${(rnd() * 300) | 0}</text>
    <text x="${W - 140}" y="${H - 180}" font-size="30" fill="#fff" font-family="sans-serif" font-weight="700">${(rnd() * 40 + 1) | 0} €</text>
    <rect x="${W * 0.35}" y="${H - 110}" width="${W * 0.6}" height="70" rx="35" fill="#f5d90a"/>
    <text x="${W * 0.5}" y="${H - 65}" font-size="28" font-family="sans-serif" font-weight="700">Enchérir</text>
  </svg>`;
  frame = await sharp(frame).composite([{ input: Buffer.from(ui) }]).jpeg({ quality: 85 }).toBuffer();
  return { buf: frame, q: P.map(([x, y]) => [+(x / W).toFixed(4), +(y / H).toFixed(4)]) };
}

const bigUrl = key => {
  const c = byKey.get(key); if (!c) return [];
  const L = c.set.reg === 'en' ? ['en', 'fr', 'es', 'it', 'pt', 'de'] : ['ja', 'zh-tw', 'th', 'id', 'ko', 'zh-cn'];
  return L.map(l => db.imageBase.replace('{lang}', l).replace('{serie}', encodeURIComponent(c.set.serie)).replace('{set}', encodeURIComponent(c.set.id)).replace('{num}', encodeURIComponent(c.num)));
};

fs.mkdirSync(DIR, { recursive: true });
const nk = IDX.k.length, picks = [], vu = new Set();
while (picks.length < NB * 3 && vu.size < nk) { const i = (rnd() * nk) | 0; if (!vu.has(i)) { vu.add(i); picks.push(i); } }
const meta = []; let k = 0;
for (const ki of picks) {
  if (meta.length >= NB) break;
  const key = IDX.k[ki]; let img = process.env.CARTE_LOCALE ? fs.readFileSync(process.env.CARTE_LOCALE) : null; // essai hors ligne de la mise en scène
  if (!img) for (const u of bigUrl(key)) { try { const r = await fetch(u, { headers: { 'User-Agent': 'CallIt/1.0' }, signal: AbortSignal.timeout(30000) }); if (r.ok) { img = Buffer.from(await r.arrayBuffer()); break; } } catch (e) {} }
  if (!img) continue;
  const { data, info } = await sharp(img).ensureAlpha().resize({ width: 600 }).raw().toBuffer({ resolveWithObject: true });
  const S = scene(), files = [], quads = [];
  for (let t = 0; t < 3; t++) { const f = `l${String(k).padStart(3, '0')}-${t}.jpg`; const im = await image(data, info.width, info.height, S, t); fs.writeFileSync(path.join(DIR, f), im.buf); files.push(f); quads.push(im.q); }
  k++;
  meta.push({ key, files, quads, tenue: S.tenue, main: S.main, reflet: S.reflet, taille: Math.round(100 * S.ch / H) });
  if (k % 20 === 0) console.log(k, 'cartes');
}
fs.writeFileSync(path.join(DIR, 'reponses.json'), JSON.stringify(meta, null, 1));
console.log(meta.length, 'cartes,', meta.length * 3, 'images dans', DIR);
