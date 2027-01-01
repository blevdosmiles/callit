/* CallIt! · Les gros plans de l'Analyse, découpés dans la photo d'origine (31/12/2026 : « si quelqu'un nous envoie en qualité,
   autant l'utiliser, zoomer »).
   Avant, ils étaient découpés dans la carte à plat de l'écran, 1 600 px de large au plus : une photo en 4K, de 12 ou de 50 Mpx y
   perdait ses rayures les plus fines avant d'être lue. Ici la carte est remise à plat une seule fois, depuis la photo d'origine
   (redresse.js finesse), directement à la taille des gros plans, puis découpée sans être redessinée. Un gros plan fait 1 568 px
   de côté au plus : l'IA lit jusqu'à 2 576 px, rien n'est réduit après. L'écran, les traits et les sauvegardes ne changent pas.
   Les zooms ajoutés par la personne sont posés sur la carte de la même façon, depuis leur propre photo (leur place : zooms.js).
   Le calcul tourne à côté de la page (Worker) : l'écran d'attente reste fluide. Sans Worker (vieux Safari), la même fonction
   tourne dans la page, par petits morceaux. Essais : outils/essai_gros_plans.mjs. */
(function () {
  'use strict';
  const COTE = 1568, PIXELS = 16e6, SIGNES = 5500000; // côté d'un gros plan ; pixels lus au plus dans une photo (l'iPhone refuse un canvas plus grand) ; une demande entière (relais : 6 Mo)

  /* L'atelier. Il se suffit à lui-même : son texte est envoyé tel quel au Worker. MOI : le Worker, ou la page.
     Partout, m est la matrice (3 × 3) qui mène du milieu d'un pixel rendu au milieu d'un pixel de la photo. */
  function atelier(MOI) {
    const page = !!MOI.document;
    const toile = (w, h) => { const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h)); if (!page) return new OffscreenCanvas(W, H); const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    const dessin = c => { const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return g; };
    const jpeg = async (c, q) => page ? c.toDataURL('image/jpeg', q) : new FileReaderSync().readAsDataURL(await c.convertToBlob({ type: 'image/jpeg', quality: q }));
    let depuis = 0; // dans la page : la main est rendue à l'écran toutes les 12 ms environ
    const souffle = async () => { if (page && performance.now() - depuis > 12) { await new Promise(r => setTimeout(r)); depuis = performance.now(); } };
    // Les pixels d'une photo : un canvas dans la page ; ici, une image déjà ouverte, ou { photo, … } (region), à ouvrir : c'est le plus long
    async function pixels(im) {
      if (page) return im.getContext('2d').getImageData(0, 0, im.width, im.height);
      const c = toile(im.width, im.height), g = dessin(c); let b = im, r = [0, 0, c.width, c.height];
      if (im.photo) {
        let f = im.photo; if (typeof f === 'string') { const t = atob(f.slice(f.indexOf(',') + 1)), u = new Uint8Array(t.length); for (let i = 0; i < u.length; i++) u[i] = t.charCodeAt(i); f = new Blob([u], { type: /^data:([^;,]*)/.exec(im.photo)[1] }); }
        b = await createImageBitmap(f); if (b.width !== im.taille[0] || b.height !== im.taille[1]) throw new Error('photo tournée'); r = im.zone; // vieux navigateur : il ne redresse pas la photo ici
      }
      g.drawImage(b, ...r, 0, 0, c.width, c.height); b.close(); const d = g.getImageData(0, 0, c.width, c.height); c.width = c.height = 1; return d;
    }
    // Poids du bicubique (Catmull-Rom), par 1/256 de pixel : un trait fin garde son contraste, l'interpolation simple l'efface à moitié
    const N = 256, [A0, A1, A2, A3] = [0, 1, 2, 3].map(() => new Float32Array(N + 1));
    for (let k = 0; k <= N; k++) { const t = k / N, u = t * t, v = u * t; A0[k] = (2 * u - t - v) / 2; A1[k] = 1 + (3 * v - 5 * u) / 2; A2[k] = (t + 4 * u - 3 * v) / 2; A3[k] = (v - u) / 2; }
    // Les lignes y0 à y1 d'une image de W de large. Hors de la photo : noir ; avec « bord » (distance au bord de la photo, en pixels de la photo) : transparent
    function lignes(S, m, W, y0, y1, o, bord) {
      const d = S.data, w = S.width, h = S.height, s4 = w * 4, mx = m[0], my = m[3], mz = m[6]; let j = y0 * W * 4;
      for (let y = y0; y < y1; y++) {
        let nx = m[1] * y + m[2], ny = m[4] * y + m[5], nz = m[7] * y + m[8];
        for (let x = 0; x < W; x++, j += 4, nx += mx, ny += my, nz += mz) {
          const X = nx / nz, Y = ny / nz;
          if (X >= 1 && Y >= 1 && X < w - 2 && Y < h - 2) {
            const a = X | 0, b = Y | 0, u = ((X - a) * N + 0.5) | 0, v = ((Y - b) * N + 0.5) | 0, u0 = A0[u], u1 = A1[u], u2 = A2[u], u3 = A3[u], v0 = A0[v], v1 = A1[v], v2 = A2[v], v3 = A3[v];
            const p = (b - 1) * s4 + (a - 1) * 4, q = p + s4, r = q + s4, s = r + s4;
            o[j] = (d[p] * u0 + d[p + 4] * u1 + d[p + 8] * u2 + d[p + 12] * u3) * v0 + (d[q] * u0 + d[q + 4] * u1 + d[q + 8] * u2 + d[q + 12] * u3) * v1 + (d[r] * u0 + d[r + 4] * u1 + d[r + 8] * u2 + d[r + 12] * u3) * v2 + (d[s] * u0 + d[s + 4] * u1 + d[s + 8] * u2 + d[s + 12] * u3) * v3;
            o[j + 1] = (d[p + 1] * u0 + d[p + 5] * u1 + d[p + 9] * u2 + d[p + 13] * u3) * v0 + (d[q + 1] * u0 + d[q + 5] * u1 + d[q + 9] * u2 + d[q + 13] * u3) * v1 + (d[r + 1] * u0 + d[r + 5] * u1 + d[r + 9] * u2 + d[r + 13] * u3) * v2 + (d[s + 1] * u0 + d[s + 5] * u1 + d[s + 9] * u2 + d[s + 13] * u3) * v3;
            o[j + 2] = (d[p + 2] * u0 + d[p + 6] * u1 + d[p + 10] * u2 + d[p + 14] * u3) * v0 + (d[q + 2] * u0 + d[q + 6] * u1 + d[q + 10] * u2 + d[q + 14] * u3) * v1 + (d[r + 2] * u0 + d[r + 6] * u1 + d[r + 10] * u2 + d[r + 14] * u3) * v2 + (d[s + 2] * u0 + d[s + 6] * u1 + d[s + 10] * u2 + d[s + 14] * u3) * v3;
          } else if (X >= -0.5 && Y >= -0.5 && X < w - 0.5 && Y < h - 0.5) {
            const p = Math.round(Y) * s4 + Math.round(X) * 4; o[j] = d[p]; o[j + 1] = d[p + 1]; o[j + 2] = d[p + 2];
          } else { if (!bord) o[j + 3] = 255; continue; }
          o[j + 3] = 255; if (bord) bord[j >> 2] = Math.min(X, Y, w - 1 - X, h - 1 - Y);
        }
      }
    }
    async function rendre(S, m, W, H, bord) {
      const o = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y += 16) { lignes(S, m, W, y, Math.min(H, y + 16), o, bord); await souffle(); }
      return o;
    }
    /* Les zooms posés à leur place sur la carte (base), du moins fin au plus fin : là où deux se recouvrent, le plus fin gagne. La
       lumière générale du zoom est ramenée à celle de la carte et son bord est fondu : sans cela, la limite d'un zoom ressemble à un
       pli. larg : largeur de la carte. Un zoom : { im, m, zone (rectangle rendu), ech (pixels lus pour 1 pixel rendu) }. */
    async function poser(base, W, H, larg, zooms) {
      const o = base.slice(), pas = Math.max(4, Math.round(larg * 0.03)), fondu = Math.max(3, larg * 0.025); // une grille grossière (une case = 3 % de la carte) compare la lumière des deux photos
      for (const z of zooms) {
        const gx = Math.max(0, Math.floor(z.zone[0] / pas) - 1), gy = Math.max(0, Math.floor(z.zone[1] / pas) - 1), gw = Math.min(Math.ceil(W / pas), Math.ceil(z.zone[2] / pas) + 1) - gx, gh = Math.min(Math.ceil(H / pas), Math.ceil(z.zone[3] / pas) + 1) - gy, S = await pixels(z.im);
        if (gw < 1 || gh < 1) continue;
        const x0 = gx * pas, y0 = gy * pas, w = Math.min(W - x0, gw * pas), h = Math.min(H - y0, gh * pas), m = z.m.slice(), F = new Float32Array(w * h); for (const i of [0, 3, 6]) m[i + 2] += m[i] * x0 + m[i + 1] * y0;
        const V = await rendre(S, m, w, h, F), n = gw * gh, sn = new Float64Array(n), sa = new Float64Array(n * 3), sb = new Float64Array(n * 3);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const j = y * w + x; if (!V[j * 4 + 3]) continue; const r = Math.floor(y / pas) * gw + Math.floor(x / pas), b = ((y + y0) * W + x + x0) * 4; sn[r]++;
            for (let c = 0; c < 3; c++) { sa[r * 3 + c] += base[b + c]; sb[r * 3 + c] += V[j * 4 + c]; }
          }
          if (!(y & 31)) await souffle();
        }
        /* Écart de lumière, ajouté point par point : les détails fins du zoom restent intacts. La clarté est lissée (milieu de 7 × 7
           cases). La teinte générale (case par case) reste celle de la photo de départ : sinon un reflet coloré de l'holo déteint sur
           la bordure et ressemble à une tache. */
        const E = new Float32Array(n * 3), ec = (r, c) => sn[r] ? (sa[r * 3 + c] - sb[r * 3 + c]) / sn[r] : 0, cl = r => (ec(r, 0) + ec(r, 1) + ec(r, 2)) / 3, libre = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && sn[y * gw + x];
        for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
          const l = [], t = [0, 0, 0], r = y * gw + x; let q = 0;
          for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (libre(x + i, y + j)) l.push(cl(r + j * gw + i));
          const mi = l.length ? l.sort((a, b) => a - b)[l.length >> 1] : 0;
          // case hors du zoom : la teinte de ses voisines, pour ne pas laisser de liseré
          for (const [i, j] of sn[r] ? [[0, 0]] : [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) if (libre(x + i, y + j)) { const v = r + j * gw + i, c = cl(v); q++; for (let k = 0; k < 3; k++) t[k] += ec(v, k) - c; }
          for (let k = 0; k < 3; k++) E[r * 3 + k] = mi + (q ? t[k] / q : 0);
        }
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const j = y * w + x, f = Math.min(1, F[j] / z.ech / fondu); if (!(f > 0)) continue;
            const X = Math.max(0, Math.min(gw - 1.001, x / pas - 0.5)), Y = Math.max(0, Math.min(gh - 1.001, y / pas - 0.5)), a = Math.floor(X), b = Math.floor(Y), u = X - a, v = Y - b, r = (b * gw + a) * 3, r2 = Math.min(gh - 1, b + 1) * gw * 3 + a * 3, dx = a + 1 < gw ? 3 : 0, d = ((y + y0) * W + x + x0) * 4;
            for (let c = 0; c < 3; c++) o[d + c] = o[d + c] * (1 - f) + (V[j * 4 + c] + (E[r + c] * (1 - u) + E[r + dx + c] * u) * (1 - v) + (E[r2 + c] * (1 - u) + E[r2 + dx + c] * u) * v) * f;
          }
          if (!(y & 31)) await souffle();
        }
      }
      return o;
    }
    const image = (px, W, H) => { const c = toile(W, H); dessin(c).putImageData(new ImageData(px, W, H), 0, 0); return c; };
    /* La carte rendue est-elle bien celle de l'écran ? Les deux en tout petit, sans le tour (le fond peut changer) : écart moyen des
       couleurs. Mesuré sur 23 vraies photos (31/12/2026) : 2,6 à 7,6 avec la bonne photo, 17 et plus à l'envers ou avec une autre
       carte, 10,5 et plus si la carte est décalée de 2 %. */
    const SEUIL = 10;
    function memeCarte(c, temoin) {
      const w = temoin.width, h = temoin.height, p = toile(w, h), g = dessin(p); g.drawImage(c, 0, 0, w, h); const a = g.getImageData(0, 0, w, h).data, b = temoin.data; let s = 0, n = 0;
      for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) for (let i = (y * w + x) * 4, k = 0; k < 3; k++, n++) s += Math.abs(a[i + k] - b[i + k]); return s / n;
    }
    /* Les bords à part (1/1/2027) : 30 cases numérotées, posées sur deux planches. cases : [matrice, largeur, hauteur], couchées, le
       fond en haut. Renvoie { images, lampe } ; lampe : les cases dont la bordure est délavée par une lumière, mesurée ici sur la bande
       de 0,6 à 1,5 mm à l'intérieur de la carte (bien plus claire que les autres cases, ou bien moins colorée). Photo très sombre : les
       cases sont éclaircies. Tailles, seuils et numéros sont ceux des images mesurées (live.js, BORDS30_PROMPT) : ne pas les changer
       sans relire des cartes. */
    async function planchesBords(S, cases) {
      const milieu = l => l.slice().sort((a, b) => a - b)[l.length >> 1], C = [];
      for (const [m, w, h] of cases) {
        const px = await rendre(S, m, w, h), bande = [0, 1, 2].map(c => { // couleur médiane de la bordure
          const n = new Uint32Array(256); let t = 0; for (let y = 99; y < 158; y++) for (let x = 4; x < w - 4; x++, t++) n[px[(y * w + x) * 4 + c]]++;
          let v = 0; for (let s = n[0]; s * 2 < t; s += n[v]) v++; return v;
        });
        C.push({ px, w, h, clair: 0.299 * bande[0] + 0.587 * bande[1] + 0.114 * bande[2], teinte: 1 - Math.min(...bande) / Math.max(1, ...bande) });
      }
      const clair = milieu(C.map(c => c.clair)), teinte = milieu(C.map(c => c.teinte)), gain = clair < 20 ? Math.min(3, 30 / Math.max(1, clair)) : 1, images = [];
      for (const [a, b] of [[0, 20], [20, 30]]) { // les deux grands côtés, puis le haut et le bas : 5 cases par colonne
        const { w, h } = C[a], c = toile((b - a) / 5 * (w + 56) + 12, 10 + 5 * (h + 12)), g = dessin(c); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.font = 'bold 28px sans-serif'; g.textAlign = 'right';
        for (let i = a; i < b; i++) {
          const x = 56 + Math.floor((i - a) / 5) * (w + 56), y = 10 + (i - a) % 5 * (h + 12), d = C[i].px; if (gain > 1) for (let k = 0; k < d.length; k++) if ((k & 3) < 3) d[k] *= gain;
          g.fillText(String(i + 1), x - 10, y + h / 2 + 10); g.putImageData(new ImageData(d, w, h), x, y);
        }
        images.push(await jpeg(c, 0.92)); await souffle();
      }
      return { images, lampe: C.flatMap((c, i) => c.teinte < 0.8 * teinte || c.clair > 1.4 * clair ? [i + 1] : []) };
    }
    /* Toutes les images d'une demande : la carte entière, les planches (coins, bords debout, bords couchés), puis les blocs de la surface.
       o : { im, m, W, H (taille rendue), larg, cote, cols, vue (taille de la carte entière), temoin, zooms, signes, bords (30 cases, ou rien) } */
    async function planches(o) {
      const { W, H, cote, cols } = o; let S = await pixels(o.im); const base = await rendre(S, o.m, W, H); let carte = image(base, W, H);
      const ecart = o.temoin ? memeCarte(carte, o.temoin) : 0; if (ecart > SEUIL) return { ecart };
      const bords = o.bords ? await planchesBords(S, o.bords) : null; S = null; // la photo ouverte est rendue tout de suite
      if (o.zooms.length) carte = image(await poser(base, W, H, o.larg, o.zooms), W, H);
      // Une planche : des morceaux de la carte, tous de la même taille, chacun avec son nom au-dessus, dessinés d'un coup à leur taille finale
      const planche = (l, n) => {
        const gap = 14, band = 44, cw = l[0].w, ch = l[0].h + band, w = n * cw + (n + 1) * gap, h = Math.ceil(l.length / n) * (ch + gap) + gap, k = Math.min(1, cote / Math.max(w, h)), c = toile(w * k, h * k), g = dessin(c);
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(c.width / w, c.height / h); g.fillStyle = '#000';
        l.forEach((p, i) => { const x = gap + i % n * (cw + gap), y = gap + Math.floor(i / n) * (ch + gap); g.font = 'bold 28px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(p.t, x, y + 32); p.d(g, x, y + band); });
        return c;
      };
      const s = W * 0.22, t = W * 0.12, G = 14, chiffre = (g, px, q, x, y) => { g.font = `bold ${px}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(q + 1), x, y); };
      const coin = (nom, x, y) => ({ t: nom, w: 640, h: 640, d: (g, X, Y) => g.drawImage(carte, x, y, s, s, X, Y, 640, 640) });
      // Un morceau de bord coupé en 5 cases séparées par un blanc, le numéro à côté (à gauche pour un bord debout, au-dessus pour un bord couché)
      const hd = Math.round(H / 2 * 300 / t), hc = Math.round(t * 1400 / W);
      const debout = (nom, x, y) => ({ t: nom, w: 360, h: hd + 4 * G, d: (g, X, Y) => { for (let q = 0; q < 5; q++) { const a = hd / 5, yy = Y + q * (a + G); g.drawImage(carte, x, y + q * H / 10, t, H / 10, X + 60, yy, 300, a); chiffre(g, 40, q, X + 30, yy + a / 2); } } });
      const couche = (nom, y) => ({ t: nom, w: 1400 + 4 * G, h: 44 + hc, d: (g, X, Y) => { for (let q = 0; q < 5; q++) { const xx = X + q * (280 + G); g.drawImage(carte, q * W / 5, y, W / 5, t, xx, Y + 44, 280, hc); chiffre(g, 36, q, xx + 140, Y + 22); } } });
      const L = [toile(o.vue[0], o.vue[1])]; dessin(L[0]).drawImage(carte, 0, 0, L[0].width, L[0].height); await souffle();
      L.push(planche([coin('COIN HAUT GAUCHE', 0, 0), coin('COIN HAUT DROIT', W - s, 0), coin('COIN BAS GAUCHE', 0, H - s), coin('COIN BAS DROIT', W - s, H - s)], 2)); await souffle();
      L.push(planche([debout('GAUCHE, haut', 0, 0), debout('GAUCHE, bas', 0, H / 2), debout('DROIT, haut', W - t, 0), debout('DROIT, bas', W - t, H / 2)], 4)); await souffle();
      L.push(planche([couche('BORD DU HAUT', 0), couche('BORD DU BAS', H - t)], 1)); await souffle();
      // Les blocs de la surface : copiés tels quels, au pixel près
      const w = cols > 1 ? Math.min(cote, Math.round(W * 0.55)) : W, h = Math.min(cote, Math.round(H * 0.55)), blocs = [];
      for (const y of [0, H - h]) for (let c = 0; c < cols; c++) {
        const x = c ? W - w : 0, b = toile(w, h); dessin(b).drawImage(carte, -x, -y); L.push(b); blocs.push([x / W * 100, y / H * 100, w / W * 100, h / H * 100]); await souffle();
      }
      let images; for (const q of [0.92, 0.8, 0.7, 0.55, 0.4]) { images = []; for (const c of L) { images.push(await jpeg(c, q)); await souffle(); } if (images.reduce((a, u) => a + u.length, 0) <= o.signes) break; } // photo très bruitée : un peu plus compressée
      return { images, blocs, taille: [w, h], ecart, bords };
    }
    // La carte à plat, seule
    async function plat(o) {
      const c = image(await rendre(await pixels(o.im), o.m, o.W, o.H), o.W, o.H), ecart = memeCarte(c, o.temoin);
      return ecart > SEUIL ? { ecart } : { image: page ? c : c.transferToImageBitmap(), ecart };
    }
    const faire = o => (o.zooms ? planches : plat)(o);
    if (!page) MOI.onmessage = e => faire(e.data).then(r => MOI.postMessage({ r }, r.image ? [r.image] : []), x => MOI.postMessage({ err: String(x && x.message || x) }));
    return faire;
  }

  /* ---------- Dans la page : lire la photo, puis confier le calcul ---------- */
  const taille = i => [i.naturalWidth || i.width, i.naturalHeight || i.height], lg = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const fois = (A, B) => [0, 3, 6].flatMap(i => [0, 1, 2].map(j => A[i] * B[j] + A[i + 1] * B[j + 3] + A[i + 2] * B[j + 6])), ech = (a, b, x = 0, y = 0) => [a, 0, x, 0, b, y, 0, 0, 1];
  const appl = (m, x, y) => { const z = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / z, (m[3] * x + m[4] * y + m[5]) / z]; };
  const charge = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const okL = L => Array.isArray(L) && L.length === 8 && L.every(v => isFinite(v)) && L[3] - L[0] > 20 && L[7] - L[4] > 20;

  /* Deux images calculées en même temps si le téléphone dit avoir au moins 4 Go de mémoire (une grande photo ouverte en prend 100 à
     200 Mo), sinon l'une après l'autre. Chaque file a son Worker, arrêté dès qu'elle est vide : la mémoire est rendue. */
  const FILES = Array.from({ length: navigator.deviceMemory >= 4 ? 2 : 1 }, () => ({ w: null, n: 0, p: Promise.resolve() }));
  let sans = !window.Worker || !window.OffscreenCanvas || !OffscreenCanvas.prototype.convertToBlob; // pas de Worker qui dessine ici : tout se fait dans la page
  function arreter(F) { if (F.w) { F.w.terminate(); URL.revokeObjectURL(F.w.adresse); } F.w = null; }
  function aSonTour(f) {
    const F = FILES.reduce((a, b) => b.n < a.n ? b : a), p = F.p.then(() => f(F)); F.n++;
    F.p = p.then(() => 0, () => 0).then(() => { if (!--F.n) arreter(F); }); return p;
  }
  function confier(F, o, l) {
    if (!F.w) { const u = URL.createObjectURL(new Blob(['(' + atelier + ')(self)'], { type: 'text/javascript' })); F.w = new Worker(u); F.w.adresse = u; } const w = F.w;
    return new Promise((ok, ko) => {
      const casse = m => { sans = true; fin(ko, new Error(m)); }, t = setTimeout(() => casse('délai'), 45000), fin = (f, v) => { clearTimeout(t); f(v); };
      w.onmessage = e => e.data.r ? fin(ok, e.data.r) : fin(ko, new Error(e.data.err)); w.onerror = e => casse(e.message || 'travail'); w.postMessage(o, l);
    });
  }

  /* Ce qu'il faut d'une photo, et rien de plus : le rectangle autour des coins E (en pixels de la photo), réduit si la photo est bien plus
     fine que le rendu. g : pixels rendus pour 1 pixel de la photo. m : de la photo (bord des pixels) à ce rectangle (milieu des pixels).
     de : le fichier de la photo (ou son adresse « data: ») : c'est alors le Worker qui l'ouvre, la page ne fait rien. */
  async function region(im, de, E, g, aCote) {
    const [Wp, Hp] = taille(im), dans = (v, n) => Math.max(0, Math.min(n, v)), xs = E.map(p => p[0]), ys = E.map(p => p[1]);
    const x = dans(Math.floor(Math.min(...xs)) - 3, Wp - 1), y = dans(Math.floor(Math.min(...ys)) - 3, Hp - 1), w = Math.max(1, dans(Math.ceil(Math.max(...xs)) + 3, Wp) - x), h = Math.max(1, dans(Math.ceil(Math.max(...ys)) + 3, Hp) - y);
    const k = Math.min(1, 1.25 * g, Math.sqrt(PIXELS / (w * h))), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k)), m = ech(cw / w, ch / h, -x * cw / w - 0.5, -y * ch / h - 0.5);
    if (aCote && de && (typeof de !== 'string' || /^data:[^,]*;base64,/.test(de))) return { im: { photo: de, taille: [Wp, Hp], zone: [x, y, w, h], width: cw, height: ch }, m, k: cw / w };
    if (im.decode) await im.decode().catch(() => {}); // l'image s'ouvre avant le dessin
    const c = aCote ? new OffscreenCanvas(cw, ch) : document.createElement('canvas'); c.width = cw; c.height = ch;
    const d = c.getContext('2d', { willReadFrequently: true }); d.imageSmoothingQuality = 'high'; d.drawImage(im, x, y, w, h, 0, 0, cw, ch);
    return { im: aCote ? c.transferToImageBitmap() : c, m, k: cw / w };
  }
  // De la carte à plat (en pixels) à la photo d'où elle vient ; e : pixels de la photo pour 1 pixel à plat
  function versPhoto(im, F, url) {
    if (!F) return { im, de: url, M: ech(1, 1), e: 1 };
    const [W0, H0] = taille(im), [Wp, Hp] = taille(F.im), [a, b, c, d] = F.r, P = F.q.map(([x, y]) => [x * Wp, y * Hp]);
    return { im: F.im, de: F.de, M: CallItRedresse.homographie([[a, b], [c, b], [c, d], [a, d]].map(([x, y]) => [x * W0, y * H0]), P), e: (lg(P[0], P[1]) + lg(P[3], P[2])) / 2 / ((c - a) * W0) };
  }
  const origine = url => url && window.CallItRedresse && CallItRedresse.finesse ? CallItRedresse.finesse(url) : null;
  // Le cadre rendu (C, en pixels à plat) dans la photo S, à la taille W × H ; cases : des bouts de bord à rendre en plus (casesBords)
  async function vue(S, C, w, h, aCote, cases) {
    const coins = (m, w, h) => [[0, 0], [w, 0], [w, h], [0, h]].map(p => appl(fois(S.M, m), ...p)), A = ech(C.w / w, C.h / h, C.x, C.y), E = coins(A, w, h), g = Math.max(w / lg(E[0], E[1]), w / lg(E[3], E[2]), h / lg(E[0], E[3]), h / lg(E[1], E[2]));
    const R = await region(S.im, S.de, E.concat(...(cases || []).map(c => coins(c.m, c.w, c.h))), g, aCote), rendu = m => fois(R.m, fois(S.M, fois(m, ech(1, 1, 0.5, 0.5))));
    return { im: R.im, m: rendu(A), ...(cases ? { bords: cases.map(c => [rendu(c.m), c.w, c.h]) } : {}) };
  }
  /* Les 30 cases du bord, dans l'ordre de leurs numéros : gauche en haut puis en bas, droite en haut puis en bas, haut, bas ; 5 cases
     chacun, à partir de 3,5 mm du coin (l'arrondi n'est pas dedans). Une case montre 0,9 mm de fond et 1,7 mm de carte, à 66 pixels
     par mm. m : d'un pixel de la case à la carte à plat ; x, y : 1 mm à l'intérieur de la carte, au milieu de la case. */
  function casesBords(X0, wc, Y0, hc) {
    const E = 66, a = wc / 63 / E, b = hc / 88 / E, F = 0.9 * E; // a, b : pixels à plat pour un pixel rendu, en largeur et en hauteur
    return [['g', 3.5, 8.1], ['g', 44, 8.1], ['d', 3.5, 8.1], ['d', 44, 8.1], ['h', 3.5, 11.2], ['b', 3.5, 11.2]].flatMap(([k, de, mm]) => [0, 1, 2, 3, 4].map(q => {
      const t = (de + q * mm) * E, w = Math.round(mm * E), m = { g: [0, a, X0 - F * a, b, 0, Y0 + t * b], d: [0, -a, X0 + wc + F * a, b, 0, Y0 + t * b], h: [a, 0, X0 + t * a, 0, b, Y0 - F * b], b: [a, 0, X0 + t * a, 0, -b, Y0 + hc + F * b] }[k].concat(0, 0, 1);
      const [x, y] = appl(m, w / 2, F + E); return { m, w, h: Math.round(2.6 * E), x, y };
    }));
  }
  // La même vue en tout petit, prise sur la carte à plat : l'atelier vérifie qu'il a rendu la même carte
  function temoin(im, C) { const c = document.createElement('canvas'); c.width = 32; c.height = 45; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, C.x, C.y, C.w, C.h, 0, 0, 32, 45); return g.getImageData(0, 0, 32, 45); }
  /* Le calcul à côté de la page, sinon dedans. prepare(aCote) lit les photos et rend l'ordre de travail : refait si le Worker échoue (ses
     images lui ont été données). */
  async function calcul(F, prepare) {
    if (!sans) try { const o = await prepare(true); return await confier(F, o, [o.im, ...(o.zooms || []).map(z => z.im)].filter(i => !i.photo)); } catch (e) { arreter(F); console.warn('CallIt! gros plans : calcul dans la page', e.message); }
    return atelier(window)(await prepare(false));
  }
  // Photo d'origine, puis la carte à plat elle-même si elle manque ou ne montre pas la même carte
  async function avec(url, im, f) {
    const F = await origine(url), r = await f(versPhoto(im, F, url), !!F); if (r.images || r.image) return r;
    console.warn('CallIt! gros plans : photo d’origine écartée', r.ecart); return f(versPhoto(im, null, url), false);
  }

  /* im : la carte à plat (image ou canvas), L : ses contours. o.url : son adresse, pour retrouver la photo d'origine ; o.zooms :
     [{ url, h, box }], des zooms à poser dessus (zooms.js) ; o.bords : aussi les bords à part. Renvoie { images, box (le cadre, en % de
     l'image à plat), cols, blocs, taille }, et bords : { images, lampe, places (le milieu de chaque case, en % du cadre) }. */
  function planches(im, L, o = {}) {
    return aSonTour(async F => {
      const [W0, H0] = taille(im), C = { x: 0, y: 0, w: W0, h: H0 };
      if (okL(L)) { C.x = Math.max(0, (L[0] / 100 - 0.012) * W0); C.y = Math.max(0, (L[4] / 100 - 0.012) * H0); C.w = Math.min(W0, (L[3] / 100 + 0.012) * W0) - C.x; C.h = Math.min(H0, (L[7] / 100 + 0.012) * H0) - C.y; } // 1,2 % de fond autour
      const [X0, wc, Y0, hc] = okL(L) ? [L[0] / 100 * W0, (L[3] - L[0]) / 100 * W0, L[4] / 100 * H0, (L[7] - L[4]) / 100 * H0] : [0, W0, 0, H0]; // la carte
      const B = o.bords && okL(L) ? casesBords(X0, wc, Y0, hc) : null;
      const Z = await Promise.all((o.zooms || []).map(async z => {
        const i0 = await charge(z.url), O = await origine(z.url), i = O ? O.im : i0, [a, b] = taille(i0), [c, d] = taille(i), M = fois(ech(c / a, d / b), fois(z.h, ech(1, 1, -X0, -Y0)));
        const x = X0 + (z.box[0] + z.box[2] / 2) / 100 * wc, y = Y0 + (z.box[1] + z.box[3] / 2) / 100 * hc; return { im: i, de: O ? O.de : z.url, M, box: z.box, e: lg(appl(M, x - 5, y), appl(M, x + 5, y)) / 10 };
      })); Z.sort((a, b) => a.e - b.e);
      return avec(o.url, im, async (S, autre) => {
        /* La surface. Photo d'environ 1 000 px de large : 2 moitiés agrandies montrent déjà chaque pixel. Photo plus grande
           (15/12/2026 : « il me semblait qu'avant c'était découpé en plein de petits blocs ») : 4 blocs au-delà de 1 100 px de large.
           Pas plus : essayée en 6 blocs (31/12/2026, photo de 12 Mpx), la carte perdait un vrai petit pli, lu 0 fois sur 5 au lieu de
           12 sur 19 avec 4 blocs. */
        const e = Math.max(1, S.e, ...Z.map(z => z.e)), cols = C.w * e > 1100 ? 2 : 1;
        const k = Math.min(2 * e, COTE / Math.max(C.w * (cols > 1 ? 0.55 : 1), C.h * 0.55)), w = Math.round(C.w * k), h = Math.round(C.h * k), v = Math.min(e, COTE / Math.max(C.w, C.h)); // k, v : pixels rendus pour 1 pixel à plat
        const r = await calcul(F, async aCote => {
          const zooms = []; for (const z of Z) {
            const m = fois(z.M, ech(C.w / w, C.h / h, C.x + C.w / w / 2, C.y + C.h / h / 2)), [a, b] = taille(z.im), R = await region(z.im, z.de, [[0, 0], [a, b]], k / z.e, aCote), px = p => (X0 - C.x + p / 100 * wc) * w / C.w, py = p => (Y0 - C.y + p / 100 * hc) * h / C.h, [x, y, l, n] = z.box;
            zooms.push({ im: R.im, m: fois(R.m, m), ech: z.e * R.k / k, zone: [px(x - 2), py(y - 2), px(x + l + 2), py(y + n + 2)] });
          }
          return { ...await vue(S, C, w, h, aCote, B), W: w, H: h, larg: wc * w / C.w, cote: COTE, cols, vue: [C.w * v, C.h * v], temoin: autre ? temoin(im, C) : null, zooms, signes: SIGNES };
        });
        return { ...r, cols, box: [C.x / W0 * 100, C.y / H0 * 100, C.w / W0 * 100, C.h / H0 * 100], ...(r.bords ? { bords: { ...r.bords, places: B.map(c => [(c.x - C.x) / C.w * 100, (c.y - C.y) / C.h * 100]) } } : {}) };
      });
    });
  }
  // La carte à plat aussi fine que sa photo d'origine (2 800 px de large au plus), même cadre que im ; im si elle n'y gagne rien
  function entiere(im, url) {
    return aSonTour(async F => {
      const [W0, H0] = taille(im), C = { x: 0, y: 0, w: W0, h: H0 };
      return (await avec(url, im, async (S, autre) => { const k = Math.min(S.e, 2800 * 1.12 / W0); if (!autre || k < 1.05) return { image: im }; const w = Math.round(W0 * k), h = Math.round(H0 * k); return calcul(F, async aCote => ({ ...await vue(S, C, w, h, aCote), W: w, H: h, temoin: temoin(im, C) })); })).image;
    });
  }
  window.CallItGrosPlans = { planches, entiere };
})();
