/* CallIt! · Dos de la carte reconnu sur la photo, sans IA et sur l'appareil (17/12/2026).
   Idée de Jérémie : comparer la photo à de vrais dos de référence. Deux dos Pokémon : celui des cartes d'Europe et des
   États-Unis, et le dos japonais (bord jaune). La photo, réduite à 140 px, est parcourue par des cadres au format d'une
   carte (de 35 % à 100 % de sa hauteur) ; chaque cadre (photo droite ou tournée d'un quart de tour) est résumé en 10 × 14 cases de couleur, comparées au dos (à l'endroit
   et tête en bas). Mesuré sur 219 photos d'annonces eBay (tous jeux) : 42 dos Pokémon sur 44 reconnus, aucune autre
   photo prise pour un dos (les 2 ratés : dos coupé au bord de la photo, photo très sombre). Seuil 0,62 : les autres
   photos montent au plus à 0,59 (un recto Magic), les rectos Pokémon à 0,55.
   Seulement pour Pokémon : les autres jeux n'ont pas encore de dos de référence. On ne fait que reconnaître un dos (jamais
   « c'est un recto » : un dos mal pris descend à 0,5, comme certains rectos). */
(function () {
  'use strict';
  const NX = 10, NY = 14, LONG = 140, PAS = 3, SEUIL = 0.62;
  // Dos de référence, en cases déjà normalisées (× 20), images de Bulbapedia (Cardback.jpg, TCG_Card_Back_Japanese.jpg)
  const REF = {"en":[-38,-29,-3,-23,-18,2,-15,-12,5,-2,1,13,5,9,18,-1,2,9,5,9,17,4,8,16,6,10,18,9,15,23,-24,-26,-18,12,7,-30,-3,-4,-4,0,-2,-15,4,1,-16,-1,-3,-12,12,8,-24,-3,-2,2,4,4,-4,13,17,14,-33,-32,-11,15,7,-35,8,3,-27,19,11,-37,9,2,-30,2,-4,-22,16,8,-35,16,9,-34,21,12,-41,11,11,-2,-33,-32,-11,-5,-9,-12,-4,-4,4,8,11,15,7,12,22,-4,-2,11,-19,-16,3,-26,-27,-9,-11,-16,-21,-10,-8,7,-33,-32,-11,-18,-10,9,19,27,30,28,30,28,19,-9,-9,23,-15,-15,7,-5,2,-31,-15,10,-38,-26,0,-37,-30,-6,-17,-12,4,3,9,19,33,40,35,14,-21,-25,5,-10,-14,17,-34,-38,33,-33,-37,14,4,9,-33,-18,7,-38,-28,-2,-12,-9,5,19,27,29,26,32,26,6,9,5,-17,-23,-23,23,30,22,26,22,14,19,3,1,1,6,16,-35,-33,-11,-34,-33,-11,-1,4,14,33,43,37,21,28,21,11,15,9,27,37,28,36,48,37,17,22,19,24,33,33,-13,-10,4,-38,-36,-13,-32,-28,-6,13,20,23,12,15,11,10,13,7,23,30,23,29,38,30,21,28,26,13,19,24,-14,-11,4,-36,-30,-7,-38,-29,-4,-35,-33,-11,-8,-3,9,4,5,8,12,16,16,19,26,26,26,35,34,-17,-17,-2,-33,-30,-8,-13,-9,7,-18,-20,-17,-33,-30,-7,-29,-22,1,-19,-15,3,10,16,24,12,16,21,-4,-4,6,-8,-12,-12,-36,-30,-6,11,13,5,23,13,-42,14,7,-32,10,2,-31,2,-3,-20,7,0,-27,18,10,-37,10,4,-28,14,6,-34,-36,-31,-8,18,22,15,7,7,-6,2,3,0,16,11,-30,-2,-4,-12,5,3,-18,2,-1,-19,-1,-2,-3,16,9,-35,-22,-24,-17,19,27,31,17,25,31,15,23,29,14,22,28,3,7,11,8,14,23,-2,2,15,-18,-16,1,-26,-25,-7,-38,-33,-10],"jp":[-1,10,-2,-22,-7,5,-38,-30,-5,-34,-30,-4,-31,-26,-5,-11,-15,-10,-2,-8,-5,-12,-25,-15,-8,-17,-8,14,19,7,-9,3,5,-7,0,-15,-30,-25,-3,-10,-10,-7,-6,-7,-8,-3,-4,-9,6,1,-18,-18,-24,-4,-19,-16,-5,-16,-10,1,-20,-19,-10,16,9,-39,2,-2,-24,17,11,-39,8,3,-30,0,-3,-21,26,19,-48,6,1,-30,19,13,-40,-19,-18,-16,-28,-27,-9,-7,-16,-25,0,-11,-13,10,1,-6,15,14,5,17,14,9,1,-5,0,-4,-11,-7,2,-5,-28,-30,-27,-9,-21,-20,-3,-9,-13,7,21,6,17,28,-1,-7,20,-15,-26,23,-5,-17,23,11,0,-1,9,19,-21,-17,8,-25,-26,-5,-5,-11,2,8,4,18,20,13,21,6,-11,-14,3,-3,-3,5,2,1,13,1,-4,9,25,25,2,15,25,-10,-15,2,-1,-13,3,22,10,18,28,30,35,31,42,37,31,40,34,32,45,37,21,29,26,12,30,32,14,30,36,-8,-5,11,0,-13,0,28,22,22,25,23,29,32,44,38,32,45,38,31,40,35,19,21,22,14,20,28,20,26,34,-12,-11,5,-14,-16,1,-9,-12,3,8,21,9,16,38,17,30,47,36,38,48,39,32,16,22,23,10,21,7,2,20,-17,-17,4,-31,-29,-12,-36,-31,-8,-23,-1,0,2,28,12,21,41,30,41,50,39,37,7,13,27,-2,11,-14,-17,11,-29,-23,5,-31,-31,-17,-8,-10,-23,-24,-18,-2,-13,-3,6,6,16,16,15,16,15,12,-2,-1,2,-15,-12,-12,-14,-17,-36,-32,-10,-25,-21,-12,21,14,-44,13,7,-34,19,14,-40,-1,-5,-23,9,5,-28,17,11,-39,2,-2,-27,15,10,-36,-26,-21,-6,-25,-14,-3,-23,-15,-5,-36,-24,5,4,-1,-25,-4,-11,-13,1,-4,-7,-2,-3,-9,-30,-22,1,-2,-1,-25,-12,-7,-5,0,18,21,-23,2,20,-33,-13,6,-13,-17,-5,0,-19,-8,-16,-17,5,-33,-24,3,-41,-28,0,-25,-20,-1,16,14,8]};
  const refs = [], KEYS = Object.keys(REF);
  for (const k of Object.keys(REF)) {
    const a = Float32Array.from(REF[k], x => x / 20), b = new Float32Array(a.length);
    // tête en bas : la case (y, x) devient (NY-1-y, NX-1-x), mêmes 3 couleurs
    for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) for (let c = 0; c < 3; c++) b[((NY - 1 - y) * NX + (NX - 1 - x)) * 3 + c] = a[(y * NX + x) * 3 + c];
    refs.push(a, b);
  }
  const jeu = () => (typeof GAME !== 'undefined' && GAME) || 'pkm';
  const charge = src => new Promise((ok, ko) => {
    if (src && src.naturalWidth) return ok(src);
    const im = new Image(), url = typeof src === 'string' ? src : URL.createObjectURL(src);
    im.onload = () => { if (typeof src !== 'string') URL.revokeObjectURL(url); ok(im); }; im.onerror = ko; im.src = url;
  });
  // Ressemblance (de -1 à 1) entre la photo et le dos le plus proche
  // Photo prise en largeur (carte couchée, boîtier gradé du Gengar de Jérémie) : on la lit aussi tournée d'un quart de tour.
  function score(im) { return Math.max(score1(im, false), score1(im, true)); }
  // Ressemblance avec chaque dos de référence : { en, ja } (contrefaçons, 17/12/2026 : dos japonais sur une carte d'Europe, ou l'inverse)
  function parDos(im) {
    const a = score1(im, false, true), b = score1(im, true, true), o = {};
    KEYS.forEach((k, i) => { o[k] = Math.max(a[i], b[i]); });
    return o;
  }
  function score1(im, tourne, detail) {
    const w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height, k = LONG / Math.max(w0, h0);
    const w1 = Math.max(1, Math.floor(w0 * k)), h1 = Math.max(1, Math.floor(h0 * k)), W = tourne ? h1 : w1, H = tourne ? w1 : h1;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    if (tourne) { g.translate(W, 0); g.rotate(Math.PI / 2); }
    g.drawImage(im, 0, 0, w1, h1);
    const px = g.getImageData(0, 0, W, H).data, L = (W + 1) * 3, S = new Float64Array((W + 1) * (H + 1) * 3);
    for (let y = 0; y < H; y++) { let r = 0, v = 0, b = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; r += px[i]; v += px[i + 1]; b += px[i + 2]; const o = (y + 1) * L + (x + 1) * 3; S[o] = S[o - L] + r; S[o + 1] = S[o - L + 1] + v; S[o + 2] = S[o - L + 2] + b; } }
    const n = NX * NY, c = new Float32Array(n * 3), xs = new Int32Array(NX + 1), ys = new Int32Array(NY + 1);
    let best = -9; const parRef = refs.map(() => -9);
    for (let fr = 0.35; fr <= 1.0001; fr += 0.1) {
      const hh = H * fr * 0.92, ww = hh / 0.92 * 63 / 88 * 0.9;
      if (ww > W - 1) continue;
      for (let y0 = 0; y0 < Math.floor(H - hh - 1); y0 += PAS) for (let x0 = 0; x0 < Math.floor(W - ww - 1); x0 += PAS) {
        for (let i = 0; i <= NX; i++) xs[i] = x0 + Math.round(i * ww / NX);
        for (let j = 0; j <= NY; j++) ys[j] = y0 + Math.round(j * hh / NY);
        const m = [0, 0, 0], q = [0, 0, 0];
        for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
          const A = ys[j] * L + xs[i] * 3, B = ys[j] * L + xs[i + 1] * 3, C = ys[j + 1] * L + xs[i] * 3, D = ys[j + 1] * L + xs[i + 1] * 3, o = (j * NX + i) * 3;
          for (let t = 0; t < 3; t++) { const s = S[D + t] - S[B + t] - S[C + t] + S[A + t]; c[o + t] = s; m[t] += s; q[t] += s * s; }
        }
        // chaque couleur ramenée à moyenne 0 et écart 1 (+ 8 : un cadre presque uni ne ressemble à rien)
        const sd = [0, 1, 2].map(t => { m[t] /= n; return Math.sqrt(Math.max(0, q[t] / n - m[t] * m[t])) + 8; });
        refs.forEach((r, ri) => { let d = 0; for (let o = 0; o < n * 3; o += 3) d += (c[o] - m[0]) / sd[0] * r[o] + (c[o + 1] - m[1]) / sd[1] * r[o + 1] + (c[o + 2] - m[2]) / sd[2] * r[o + 2]; d /= n * 3; if (d > best) best = d; if (d > parRef[ri]) parRef[ri] = d; });
      }
    }
    if (detail) return KEYS.map((k, i) => Math.max(parRef[2 * i], parRef[2 * i + 1])); // à l'endroit et tête en bas
    return best;
  }
  // 'verso' si la photo montre un dos, sinon null (on ne sait pas, ou ce n'est pas un jeu reconnu)
  async function face(src) {
    if (jeu() !== 'pkm' || !src) return null;
    try { const s = score(await charge(src)); return s >= SEUIL ? 'verso' : null; } catch (e) { return null; }
  }
  // Même chose, tout de suite, sur une image déjà chargée (photo du centrage)
  function estDos(im) { if (jeu() !== 'pkm' || !im) return false; try { return score(im) >= SEUIL; } catch (e) { return false; } }
  window.CallItDos = { face, estDos, score, parDos, SEUIL };
})();
