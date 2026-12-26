/* CallIt! · HP, PV, KP ou PS : la langue d'une carte Pokémon d'après le petit sigle à gauche des points de vie (26/12/2026,
   idée de Jérémie). Le lecteur de texte ne lit jamais ces deux lettres (12 points de haut) : on compare le haut droit de la carte
   à quatre petits modèles de 25 × 18 points (moyennes de photos), à plusieurs tailles. Tout se fait dans le téléphone.
   Sur 133 photos : 98 réponses, 0 fausse ; les autres (illustrations pleines, lettres blanches) restent sans réponse. */
(function () {
  'use strict';
  const L = 25, H = 18, N = L * H, SEUIL = 0.88, ECART = 0.015;
  const MODELES = {
    HP: 'UElEQD9GSVBJSElNVFNOSUtNT1NWWmNjZ009KRgXKjo+LiUnMz88LiMkKS01QlBdYmVMMQvt5wQiJgj2+BAhGP/t6ez2BiA5U15lSSbyx73mEBDkyc7xCffTuK+xvdL0G0NXZEQc47Gl1AH+y6203/vltZiRkpqrzPovTl5CGN6rm8Xr57qgq9r336yVmJ6enrjlHURbQxnZpZKrxcmolarb9t6tm6u2saKv1hE/WkIW1qKLkqCilI+q2vHcqpmqu7CirtENPFVBE9KdgYGIi4SIptru2aWUnKihmq7XEz9TPxHTn4aJkZGKjKfb7tWijIqRlJq97iVJUj4S1aKPn7CsmJKp3O7ToImMmKS23w04UlE/FtmonLzb0auYrd/y1KKVp7/X7g4yTFtUQRfer6nV/u67oLLg89empMzzFSo8UV1lXkEZ4rm45Av6yKy85vbcsbbmFz1OV2VnbWdEH/bS1fwdDeHK0/gC68fO+ipNXGNsam5rSjUWBQYhNigL+AAVHQvz+hs+WmNqbnFubVdMQzo8SlRMOzI1PkM6LTJEWGNpbnFxb21iXlpZW11gXlpWVlhZV1RZXmRoa25xcG9t',
    KP: 'TUxHSUlMTUhJRklNTEdAPT08QkhOU1FGO0c9MjAzPD0vKycwOTYqHBQSEx0tPElMQTU+JhEKEiAgCwEAER8ZAezf3N/uBR42QjwzMw/r3un8/OHU3foNA9y/r6yuvNT5Hjg4MSv+0L7H2tnCu9H3DPrMqpmXmaKz2AcsNTAm9cKrr7++rrXYBBf9yqWXnJ+dosL1IzEwJfS9oKGqqKW/7BkkAculmqiro5+56x4wMSj0u5mSlZejyP4qLgfNpZmmqKKet+odMjYr9bqWh4SLoc4HMTIJzqORmZyeo8LzJDs+Lfi9l4aBiJ7KAiwtB86gi5GYorPYCDJERi34wpuOjZGbu+0cJATNoY+brcHd/ydDTEwu+sWkm5+em6zXBhb/zaWctNTwDSdBUlZPL/3Lrq23t6mqxO4F+tGwsNL9HDVHVVxaUDED07q/zc++s7vh+ffXvsPsGjdKVVxhXlI6D+fQ2+3w387L5/0B6tvmCDNIVV5gYWBbRSkM/AQUGAz9+AkYHhEKEilEUFpfYmRkYlFALycuODozKiguNj02MjVDUVhdYWJjY2RZUktITFFTT01LTE9PTk9RU1lcX19fYWFj',
    PV: 'TlBLR0VCPkJGTU5MRUQ9RkpMSTgvJ0JSVU9GNCMgGxMVJTg9NhoRECU6QzAO/wMqQUpILw3r4NjS0+sKFgzi0dr9IicE18nUCzA+QhvquKSblput1Ovqu6Wu2gsM3K6juvsqN0MU2qGJhoaJjLDU4rmdncT4+8ednLwGMDlFF9yikZedl4eey+rMq5qz5eS1lqHLGzo8Sh7cpKCyva+LlMLt4r6VrMzLqI6v5ypEQUge3KqiucO0jpTD9fTMnaK5uJ2RuPkxRkRIHt2pmaeonYaZ0A0P5K6dqKOWm8sPPktHTCTjqo6Qj4uIpuUkKfy/mpaNj6feIkVLS08m46aFhomRoc0HPD8U1aGPg4+z8jBGSk1OKOWojZutxuAMNFBSLO+yk4OUwwQ9Sk5USSLgqZe75gojPU5aWj0JvZWBmdMVRU5TWEce3qmezwc0RldZXFtIHs+lkKrqJ0tRV1tIJOi2ruIeS1dcWV1dTC7swrDMCjxTWFlcTjEE29j+LFFaWlpaW1I/FvzxCjFMVllaWlRHLRQTK0RVW1lWV1pZUj4wLT1MVFRYV1dVU0xFRU1UVFdYVVVYW1tXUlNaWVVUV1dW',
    PS: 'aWJXTUZERkZMVWBnbG1jVkQ5OEFOXmdqXmlcPiMPBwcIFilGXGhkTTAN+/cJJ0lgZVZiTBzsycC+wM/sGkJZSR/zyLWxyfkuVmFKYEQJzqOamZuju+gaOCLwwKGWmrTnIk5aPGFFBcSXlJaZmaK/6wrzxp+UmavH9SZKUjBfRATEmJqjqJyTn8PezquOk6fG5w41TEslYEQCwZinucCmkZStxrOahJGt0/cfQ1JJIWRIBMKYpLK0noyRrcy7oIWImrbZBzZOSSNkRgTBlpmdnI+Hl8Dr3byWiYiWsuMZQEsrY0QDwZOHhIOFja/iGBPuvaCPhpS89C1HOmVEAb6QgYKLn7rpFDYpC+bFpoqGpOEmSEVlQ/68kIiZs9f4JTs/Iwjs07GQhKDeKE5QZEH8u5GWv+4bOVdSNgrny76li4ep6C9WXmE9+7uVp98aRFhmVzL0xKCYjIWTwgRDY2pgPAHJqsT+NlxnaFo2+MGbk5GZtuwpVm5sYD8M4s7qGkVfZ2lfRA7gv7K5y+8fS2NtbmFOLxgSIj9WZWlqY1Y4GwH2ABMuTGNramtjWkpFRk5cZWdpamZhVUc5OD5KWGVubmps'
  };
  // Un modèle centré et de norme 1 : la ressemblance est alors une simple somme de produits (1 = identique)
  function norme(t) {
    let m = 0; for (const x of t) m += x; m /= t.length;
    let q = 0; const o = Float32Array.from(t, x => x - m); for (const x of o) q += x * x;
    q = Math.sqrt(q) || 1; return o.map(x => x / q);
  }
  let T = null;
  function modeles() {
    if (T) return T;
    const l = L >> 1, h = H >> 1;
    T = Object.entries(MODELES).map(([sigle, b]) => {
      const t = norme(Float32Array.from(atob(b), c => (c.charCodeAt(0) << 24) >> 24)), p = new Float32Array(l * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) p[y * l + x] = (t[2 * y * L + 2 * x] + t[2 * y * L + 2 * x + 1] + t[(2 * y + 1) * L + 2 * x] + t[(2 * y + 1) * L + 2 * x + 1]) / 4;
      return { sigle, t, p: norme(p) };
    });
    return T;
  }
  // Ressemblance du modèle t (l × h) avec l'image v (largeur w) en x, y ; 0 si l'endroit est uni
  function ressemble(v, w, x, y, t, l, h) {
    let s = 0, q = 0, r = 0;
    for (let j = 0; j < h; j++) for (let i = 0, o = (y + j) * w + x, u = j * l; i < l; i++) { const a = v[o + i]; s += a; q += a * a; r += a * t[u + i]; }
    const e = q - s * s / (l * h);
    return e < 36 * l * h ? 0 : r / Math.sqrt(e);
  }
  // cv : la photo de la carte. Rend { sigle : 'HP' | 'PV' | 'KP' | 'PS' ou '', r : ressemblance }
  function lire(cv) {
    const W = cv.width, X = W * 0.5, SW = W * 0.48, SH = Math.min(cv.height, cv.height * 0.24), M = modeles(), l = L >> 1, h = H >> 1;
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), pistes = [], vues = [];
    for (let e = 0; e < 8; e++) {
      const k = (H - 4) / (W * 0.0125 * Math.pow(1.12, e)), w = Math.round(SW * k), hh = Math.round(SH * k);
      if (w < L + 4 || hh < H + 4) continue;
      c.width = w; c.height = hh; g.imageSmoothingQuality = 'high'; g.drawImage(cv, X, 0, SW, SH, 0, 0, w, hh);
      const d = g.getImageData(0, 0, w, hh).data, v = new Float32Array(w * hh);
      for (let i = 0; i < v.length; i++) v[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
      vues[e] = { v, w, h: hh };
      // d'abord en deux fois plus petit, pour ne garder que les endroits qui ressemblent
      const pw = w >> 1, ph = hh >> 1, p = new Float32Array(pw * ph);
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) p[y * pw + x] = (v[2 * y * w + 2 * x] + v[2 * y * w + 2 * x + 1] + v[(2 * y + 1) * w + 2 * x] + v[(2 * y + 1) * w + 2 * x + 1]) / 4;
      for (let y = 0; y + h <= ph; y++) for (let x = 0; x + l <= pw; x++) for (const m of M) { const r = ressemble(p, pw, x, y, m.p, l, h); if (r > 0.6) pistes.push([r, e, x, y]); }
    }
    pistes.sort((a, b) => b[0] - a[0]);
    const vu = new Set(), best = {};
    for (const [, e, x, y] of pistes.slice(0, 60)) {
      const { v, w, h: hh } = vues[e];
      for (let b = Math.max(0, 2 * y - 2); b <= Math.min(hh - H, 2 * y + 2); b++) for (let a = Math.max(0, 2 * x - 2); a <= Math.min(w - L, 2 * x + 2); a++) {
        const cle = (e * 4096 + b) * 4096 + a; if (vu.has(cle)) continue; vu.add(cle);
        for (const m of M) { const r = ressemble(v, w, a, b, m.t, L, H); if (!(best[m.sigle] >= r)) best[m.sigle] = r; }
      }
    }
    const xs = Object.entries(best).sort((a, b) => b[1] - a[1]);
    if (!xs.length) return { sigle: '', r: 0 };
    return { sigle: xs[0][1] >= SEUIL && xs[0][1] - (xs[1] ? xs[1][1] : 0) >= ECART ? xs[0][0] : '', r: xs[0][1] };
  }
  /* Les langues possibles avec ce sigle. « PV » : français, ou italien jusqu'à Noir et Blanc (2013), « PS » ensuite.
     Une langue absente du tableau (néerlandais, russe…) n'est jamais écartée. */
  const LANGUES = { en: ['HP'], ja: ['HP'], ko: ['HP'], 'zh-tw': ['HP'], 'zh-cn': ['HP'], th: ['HP'], id: ['HP'], de: ['KP'], fr: ['PV'], es: ['PS'], pt: ['PS'] };
  function possibles(langs, sigle, date) {
    if (!sigle) return langs;
    const it = (date || '') < '2013-11-07' ? ['PV', 'PS'] : ['PS'], xs = langs.filter(l => { const s = l === 'it' ? it : LANGUES[l]; return !s || s.includes(sigle); });
    return xs.length ? xs : langs;
  }
  window.CallItSigle = { lire, possibles };
})();
