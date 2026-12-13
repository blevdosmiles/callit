/* CallIt! · Couverture de classeur en pixel art (12/12/2026, idée de Jérémie : « le joueur choisit la grille, la palette,
   et après il peut zoomer dedans »).
   - Grille 16×20, 24×30, 32×40, 48×60 ou 64×80 (la forme de la couverture) ; changer de grille garde le dessin (agrandi ou réduit).
   - Palettes au choix (Classique, Énergies, Pastel, Rétro, Néon) + une couleur à soi. Outils simplifiés (son retour du 12/12) :
     « Dessiner / Gommer / Remplir » écrits en toutes lettres (ce que fait le doigt) ; toucher une couleur revient à Dessiner ;
     Remplir sert une fois puis revient à Dessiner. Zoom : boutons posés sur le dessin.
   - Partir d'une image (une carte de sa collection ou une photo) : pixelisée dans la grille et la palette choisies, avec une
     palette « De l'image » (16 couleurs tirées de l'image). Tant qu'on n'a pas retouché, changer de grille ou de palette refait les cases.
   - Zoom : deux doigts (pincer, glisser), molette ou boutons − / + ; un doigt dessine.
   - Une case vide laisse voir la couleur du classeur.
   Le dessin est gardé sur l'appareil, à part des classeurs (la salle 3D réécrit la liste des classeurs sans connaître
   ce champ) : clé callit-classeurs-dessins[-jeu], { <id du classeur>: { w, h, cols: [couleurs], p: 'cases' } },
   chaque case = un caractère (0 = vide, 1-9a-z = n° de couleur dans cols).
   13/12/2026 (Jérémie : « on avait dit qu'on laissait aussi la possibilité de rajouter une photo ») : une photo telle quelle
   peut faire la couverture, champ photo (JPEG 480×600 recadré au centre) ; le pixel art se dessine par-dessus (case vide = la photo). */
(function () {
  'use strict';
  const GRILLES = [[16, 20], [24, 30], [32, 40], [48, 60], [64, 80]];
  const PALETTES = [
    ['Classique', ['#000000', '#ffffff', '#7f7f7f', '#c3c3c3', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#3949ab', '#8e24aa', '#ec407a', '#6d4c41', '#ffccbc', '#80deea', '#c5e1a5']],
    ['Énergies', ['#a8a77a', '#ee8130', '#6390f0', '#7ac74c', '#f7d02c', '#96d9d6', '#c22e28', '#a33ea1', '#e2bf65', '#a98ff3', '#f95587', '#a6b91a', '#b6a136', '#735797', '#6f35fc', '#705746', '#b7b7ce', '#d685ad', '#111111', '#ffffff']],
    ['Pastel', ['#ffd1dc', '#ffb7b2', '#ffdac1', '#fff1a8', '#e2f0cb', '#b5ead7', '#c7ceea', '#a0c4ff', '#bdb2ff', '#ffc6ff', '#fffffc', '#9a8c98']],
    ['Rétro', ['#0f380f', '#306230', '#8bac0f', '#9bbc0f', '#e0f8d0', '#081820']],
    ['Néon', ['#ff2a8a', '#ff6b00', '#ffe600', '#39ff14', '#00f0ff', '#2d7bff', '#b026ff', '#ffffff', '#0b0b12']]
  ];
  const CH = '0123456789abcdefghijklmnopqrstuvwxyz';
  const cleD = () => 'callit-classeurs-dessins' + (typeof GAME === 'string' && GAME !== 'pkm' ? '-' + GAME : '');
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s);
  const e = s => (typeof esc === 'function' ? esc(s) : String(s));

  /* ---------- Garder et montrer ---------- */
  const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  const valide = d => d && (d.photo === undefined || (typeof d.photo === 'string' && d.photo.length < 400000 && PHOTO.test(d.photo))) && Number.isInteger(d.w) && Number.isInteger(d.h) && GRILLES.some(([w, h]) => w === d.w && h === d.h)
    && Array.isArray(d.cols) && d.cols.length <= 35 && d.cols.every(c => /^#[0-9a-f]{6}$/i.test(c)) && typeof d.p === 'string' && d.p.length === d.w * d.h;
  function tous() { try { const o = JSON.parse(localStorage.getItem(cleD()) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (er) { return {}; } }
  const lire = id => { const d = tous()[id]; return valide(d) ? d : null; };
  function garder(id, d) {
    const o = tous(); if (d && valide(d) && (d.photo || /[1-9a-z]/.test(d.p))) o[id] = d; else delete o[id];
    try { localStorage.setItem(cleD(), JSON.stringify(o)); return true; } catch (er) { if (typeof toast === 'function') toast(T('Plus de place sur cet appareil pour la photo de couverture.')); return false; }
  }
  const cache = new Map();
  function image(d) { // les cases seulement (la photo, s'il y en a une, se pose dessous : d.photo)
    if (!valide(d) || !/[1-9a-z]/.test(d.p)) return '';
    const k = d.w + 'x' + d.h + d.cols.join('') + d.p; if (cache.has(k)) return cache.get(k);
    const c = document.createElement('canvas'); c.width = d.w; c.height = d.h;
    const x = c.getContext('2d');
    for (let i = 0; i < d.p.length; i++) { const n = CH.indexOf(d.p[i]); if (n > 0 && d.cols[n - 1]) { x.fillStyle = d.cols[n - 1]; x.fillRect(i % d.w, (i / d.w) | 0, 1, 1); } }
    const u = c.toDataURL('image/png'); if (cache.size > 60) cache.clear(); cache.set(k, u); return u;
  }

  // une photo du téléphone → JPEG 480×600 recadré au centre (la forme de la couverture), assez léger pour rester sur l'appareil
  async function photo(fichier) {
    const u = URL.createObjectURL(fichier);
    try {
      const im = await lireUne(u), c = document.createElement('canvas'); c.width = 480; c.height = 600;
      const r = Math.max(480 / im.naturalWidth, 600 / im.naturalHeight), w = im.naturalWidth * r, h = im.naturalHeight * r;
      const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 480, 600); x.drawImage(im, (480 - w) / 2, (600 - h) / 2, w, h);
      return c.toDataURL('image/jpeg', 0.8);
    } catch (er) { if (typeof toast === 'function') toast(T('Cette image ne s’ouvre pas. Essaie une autre.')); return null; }
    finally { setTimeout(() => URL.revokeObjectURL(u), 2000); }
  }
  // poser une photo sous le dessin (ou seule) ; null retire la photo
  function avecPhoto(d, ph) {
    const base = d && valide(d) ? Object.assign({}, d) : { w: GRILLES[1][0], h: GRILLES[1][1], cols: [], p: '0'.repeat(GRILLES[1][0] * GRILLES[1][1]) };
    if (ph) base.photo = ph; else delete base.photo;
    return base.photo || /[1-9a-z]/.test(base.p) ? base : null;
  }

  /* ---------- L'atelier ---------- */
  // ouvrir(dessin ou null, couleur du classeur) → Promise : le dessin, null (tout effacé) ou undefined (annulé)
  function ouvrir(dessin, fond) {
    return new Promise(fin => {
      let [W, H] = dessin && valide(dessin) ? [dessin.w, dessin.h] : GRILLES[1];
      const fondPhoto = dessin && valide(dessin) && dessin.photo ? dessin.photo : null; let imFond = null;
      if (fondPhoto) { imFond = new Image(); imFond.onload = () => dessiner(); imFond.src = fondPhoto; }
      // en mémoire : une couleur par case ('' = vide)
      let px = new Array(W * H).fill('');
      if (dessin && valide(dessin)) for (let i = 0; i < px.length; i++) { const n = CH.indexOf(dessin.p[i]); px[i] = n > 0 ? dessin.cols[n - 1] || '' : ''; }
      let pal = 0, couleur = PALETTES[0][1][0], outil = 'crayon', perso = '';
      // partir d'une image : la source est gardée tant qu'on n'a pas retouché, pour refaire les cases si on change de grille ou de palette
      let source = null, cadre = null, retouche = false, palImg = null, illus = true;
      const listePal = () => (palImg ? [['De l’image', palImg]] : []).concat(PALETTES);
      const pile = []; // pour « Annuler » : l'état d'avant chaque geste
      const box = document.createElement('div'); box.className = 'px-atelier'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', T('Dessiner la couverture'));
      const ico = {
        crayon: '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>',
        gomme: '<path d="M8 20h12"/><path d="M4.5 15.5l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H7z"/>',
        remplir: '<path d="M5 12l7-7 7 7-7 7z"/><path d="M19 15c0 1.5 1 2.5 1 3.5a1 1 0 0 1-2 0c0-1 1-2 1-3.5z"/>',
        annuler: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
        vider: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
        moins: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/>',
        plus: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M20 20l-4-4"/>'
      };
      const svg = k => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ico[k]}</svg>`;
      const outilBtn = (k, l) => `<button type="button" class="px-outil" data-px="${k}" aria-label="${e(T(l))}" title="${e(T(l))}" aria-pressed="${outil === k}">${svg(k)}</button>`;
      box.innerHTML = `<div class="px-tete"><button type="button" class="btn small" data-px="annuler-tout">${e(T('Annuler'))}</button><b>${e(T('Couverture'))}</b><button type="button" class="btn small primary" data-px="ok">${e(T('Valider'))}</button></div>
        <div class="px-zone"><canvas></canvas><div class="px-zoom"><button type="button" class="px-outil" data-px="moins" aria-label="${e(T('Dézoomer'))}">${svg('moins')}</button><button type="button" class="px-outil" data-px="plus" aria-label="${e(T('Zoomer'))}">${svg('plus')}</button></div></div>
        <div class="px-bas">
          <div class="px-outils"><div class="face px-modes" role="group" aria-label="${e(T('Ce que fait le doigt'))}"><button type="button" data-pxm="crayon" aria-pressed="true">${e(T('Dessiner'))}</button><button type="button" data-pxm="gomme" aria-pressed="false">${e(T('Gommer'))}</button><button type="button" data-pxm="remplir" aria-pressed="false">${e(T('Remplir'))}</button></div><span class="px-sep"></span><button type="button" class="px-outil" data-px="annuler" aria-label="${e(T('Annuler le dernier trait'))}" title="${e(T('Annuler le dernier trait'))}">${svg('annuler')}</button><button type="button" class="px-outil" data-px="vider" aria-label="${e(T('Tout effacer'))}" title="${e(T('Tout effacer'))}">${svg('vider')}</button></div>
          <div class="px-ligne px-import"><span class="px-lab">${e(T('Partir d’une image'))}</span><button type="button" class="btn small" data-px="carte">${e(T('Une carte'))}</button><label class="btn small px-photo">${e(T('Une photo'))}<input type="file" accept="image/*" data-px-fichier></label></div>
          <div class="px-pals" role="group" aria-label="${e(T('Palette'))}"></div>
          <div class="px-couleurs"></div>
          <div class="px-ligne"><span class="px-lab">${e(T('Grille'))}</span><div class="face px-grilles" role="group">${GRILLES.map(([w, h]) => `<button type="button" data-pxg="${w}" aria-pressed="${w === W}" aria-label="${w}×${h}" title="${w}×${h}">${w}</button>`).join('')}</div></div>
        </div>`;
      document.body.appendChild(box); document.documentElement.classList.add('px-ouvert');
      const zone = box.querySelector('.px-zone'), cv = box.querySelector('canvas'), ctx = cv.getContext('2d');
      let dpr = 1, vw = 0, vh = 0, s = 1, ox = 0, oy = 0, base = 1;

      function couleurs() {
        box.querySelector('.px-pals').innerHTML = listePal().map(([n], i) => `<button type="button" data-pxpal="${i}" aria-pressed="${i === pal}">${e(T(n))}</button>`).join('');
        const l = listePal()[pal][1];
                box.querySelector('.px-couleurs').innerHTML = l.map(c => `<button type="button" class="px-c" data-pxc="${c}" style="--c:${c}" aria-label="${c}" aria-pressed="${c === couleur && outil !== 'gomme'}"></button>`).join('')
          + `<label class="px-c px-perso" style="--c:${perso || 'transparent'}" title="${e(T('Ma couleur'))}" aria-pressed="${!!perso && couleur === perso && !l.includes(perso)}"><span aria-hidden="true">+</span><input type="color" value="${perso || '#ff8800'}" aria-label="${e(T('Ma couleur'))}"></label>`;
      }
      function ajuster() {
        const r = zone.getBoundingClientRect(); dpr = Math.min(3, devicePixelRatio || 1); vw = r.width; vh = r.height;
        cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
        base = Math.min((vw - 24) / W, (vh - 24) / H); s = base; ox = (vw - W * s) / 2; oy = (vh - H * s) / 2; dessiner();
      }
      function borner() {
        s = Math.min(Math.max(base * 3, 64), Math.max(base, s));
        const lw = W * s, lh = H * s;
        ox = lw <= vw ? (vw - lw) / 2 : Math.min(12, Math.max(vw - lw - 12, ox));
        oy = lh <= vh ? (vh - lh) / 2 : Math.min(12, Math.max(vh - lh - 12, oy));
      }
      function dessiner() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, vw, vh);
        ctx.fillStyle = fond || '#1b1c20'; ctx.fillRect(ox, oy, W * s, H * s);
        if (imFond && imFond.complete && imFond.naturalWidth) ctx.drawImage(imFond, ox, oy, W * s, H * s);
        for (let i = 0; i < px.length; i++) if (px[i]) { ctx.fillStyle = px[i]; ctx.fillRect(ox + (i % W) * s, oy + ((i / W) | 0) * s, Math.ceil(s), Math.ceil(s)); }
        if (s >= 7) { // la grille, seulement quand les cases sont assez grandes
          ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1; ctx.beginPath();
          for (let x = 0; x <= W; x++) { const X = Math.round(ox + x * s) + .5; ctx.moveTo(X, oy); ctx.lineTo(X, oy + H * s); }
          for (let y = 0; y <= H; y++) { const Y = Math.round(oy + y * s) + .5; ctx.moveTo(ox, Y); ctx.lineTo(ox + W * s, Y); }
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.strokeRect(ox - .5, oy - .5, W * s + 1, H * s + 1);
      }
      let rq = 0; const planifier = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; dessiner(); }); };
      const caseSous = (x, y) => { const c = Math.floor((x - ox) / s), r = Math.floor((y - oy) / s); return c >= 0 && r >= 0 && c < W && r < H ? r * W + c : -1; };
      const poser = i => { if (i >= 0) px[i] = outil === 'gomme' ? '' : couleur; };
      function remplir(i) {
        if (i < 0) return; const de = px[i], vers = couleur; if (de === vers) return;
        const f = [i]; while (f.length) { const k = f.pop(); if (px[k] !== de) continue; px[k] = vers; const c = k % W;
          if (c > 0) f.push(k - 1); if (c < W - 1) f.push(k + 1); if (k >= W) f.push(k - W); if (k < W * (H - 1)) f.push(k + W); }
      }
      function trait(a, b) { // de la case a à la case b, sans trou quand le doigt va vite
        let x0 = a % W, y0 = (a / W) | 0; const x1 = b % W, y1 = (b / W) | 0, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let er = dx + dy;
        for (;;) { poser(y0 * W + x0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * er; if (e2 >= dy) { er += dy; x0 += sx; } if (e2 <= dx) { er += dx; y0 += sy; } }
      }

      // gestes : un doigt dessine ; deux doigts zooment et déplacent (le trait commencé est alors annulé)
      const pts = new Map(); let geste = null, der = -1, pinch = null;
      const pos = ev => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
      cv.addEventListener('pointerdown', ev => {
        cv.setPointerCapture(ev.pointerId); pts.set(ev.pointerId, pos(ev));
        if (pts.size === 1) {
          const [x, y] = pos(ev), i = caseSous(x, y); pile.push(px.slice()); if (pile.length > 40) pile.shift();
          geste = 'dessin'; retouche = true;
          if (outil === 'remplir') { remplir(i); geste = null; outil = 'crayon'; majOutils(); } else { poser(i); der = i; }
          dessiner();
        } else if (pts.size === 2) {
          if (geste === 'dessin') { px = pile.pop() || px; } geste = 'zoom';
          const [[ax, ay], [bx, by]] = [...pts.values()]; pinch = { d: Math.hypot(bx - ax, by - ay) || 1, cx: (ax + bx) / 2, cy: (ay + by) / 2, s, ox, oy }; dessiner();
        }
        ev.preventDefault();
      });
      cv.addEventListener('pointermove', ev => {
        if (!pts.has(ev.pointerId)) return; pts.set(ev.pointerId, pos(ev));
        if (geste === 'dessin') { const [x, y] = pos(ev), i = caseSous(x, y); if (i >= 0 && i !== der) { if (der >= 0) trait(der, i); else poser(i); der = i; planifier(); } }
        else if (geste === 'zoom' && pts.size >= 2 && pinch) {
          const [[ax, ay], [bx, by]] = [...pts.values()], d = Math.hypot(bx - ax, by - ay) || 1, cx = (ax + bx) / 2, cy = (ay + by) / 2;
          s = pinch.s * d / pinch.d; const k = s / pinch.s; ox = cx - (pinch.cx - pinch.ox) * k; oy = cy - (pinch.cy - pinch.oy) * k;
          borner(); planifier();
        }
      });
      const lacher = ev => { pts.delete(ev.pointerId); if (!pts.size) { geste = null; der = -1; pinch = null; } };
      cv.addEventListener('pointerup', lacher); cv.addEventListener('pointercancel', lacher);
      cv.addEventListener('wheel', ev => { ev.preventDefault(); const [x, y] = pos(ev), k = ev.deltaY < 0 ? 1.15 : 1 / 1.15, s0 = s; s *= k; borner(); const r = s / s0; ox = x - (x - ox) * r; oy = y - (y - oy) * r; borner(); dessiner(); }, { passive: false });
      const zoomer = k => { const s0 = s; s *= k; borner(); const r = s / s0; ox = vw / 2 - (vw / 2 - ox) * r; oy = vh / 2 - (vh / 2 - oy) * r; borner(); dessiner(); };

      /* ---------- Partir d'une image ---------- */
      const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const hex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
      const ecart = (a, b) => { const rm = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; };
      // la moyenne de chaque case (image recadrée à la forme de la couverture, par le centre)
      function moyennes(img, w, h) {
        const k = 4, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d', { willReadFrequently: true });
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, r = w / h;
        // cadre : la partie de l'image à garder (l'illustration d'une carte), en fractions [x, y, l, h]
        const [fx, fy, fw, fh] = img === source && cadre ? cadre : [0, 0, 1, 1], bx = iw * fx, by = ih * fy, bw = iw * fw, bh = ih * fh;
        let sw = bw, sh = bw / r; if (sh > bh) { sh = bh; sw = bh * r; }
        x.imageSmoothingQuality = 'high'; x.drawImage(img, bx + (bw - sw) / 2, by + (bh - sh) / 2, sw, sh, 0, 0, w * k, h * k);
        const d = x.getImageData(0, 0, w * k, h * k).data, out = [];
        for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { let R = 0, G = 0, B = 0, A = 0;
          for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = ((y * k + j) * w * k + X * k + i) * 4, a = d[o + 3] / 255; R += d[o] * a; G += d[o + 1] * a; B += d[o + 2] * a; A += a; }
          out.push(A < k * k * .3 ? null : [R / A, G / A, B / A]); }
        return out;
      }
      // 16 couleurs tirées de l'image (k-moyennes sur les cases) : la palette « De l'image »
      function paletteImage(m) {
        const pts = m.filter(Boolean); if (!pts.length) return null;
        let c = Array.from({ length: Math.min(16, pts.length) }, (_, i) => pts[Math.floor(i * pts.length / Math.min(16, pts.length))].slice());
        for (let it = 0; it < 8; it++) {
          const som = c.map(() => [0, 0, 0, 0]);
          for (const p of pts) { let b = 0, bd = Infinity; c.forEach((q, i) => { const dd = ecart(p, q); if (dd < bd) { bd = dd; b = i; } }); som[b][0] += p[0]; som[b][1] += p[1]; som[b][2] += p[2]; som[b][3]++; }
          c = som.map((x, i) => x[3] ? [x[0] / x[3], x[1] / x[3], x[2] / x[3]] : c[i]);
        }
        return [...new Set(c.map(hex))];
      }
      function pixeliser() {
        if (!source) return;
        const m = moyennes(source, W, H), l = listePal()[pal][1].map(h => [h, rgb(h)]);
        px = m.map(p => { if (!p) return ''; let b = '', bd = Infinity; for (const [h, q] of l) { const dd = ecart(p, q); if (dd < bd) { bd = dd; b = h; } } return b; });
      }
      async function charger(url, zone) {
        const lire = u => new Promise((ok, ko) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = ko; im.src = u; });
        let im = null;
        try { im = await lire(url); moyennes(im, 2, 2); } catch (er) { im = null; } // une image d'un autre site sans permission ne se lit pas : on passe par callitcards.com
        if (!im && /^https:/.test(url)) { const site = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? 'https://callitcards.com' : ''; try { im = await lire(site + '/api/image?u=' + encodeURIComponent(url)); moyennes(im, 2, 2); } catch (er) { im = null; } }
        if (!im) { if (typeof toast === 'function') toast(T('Cette image ne s’ouvre pas. Essaie une autre.')); return; }
        pile.push(px.slice()); source = im; cadre = zone || null; retouche = false;
        palImg = paletteImage(moyennes(im, Math.min(W, 32), Math.min(H, 40)));
        pal = 0; couleur = palImg ? palImg[0] : couleur; // la palette « De l'image » d'abord : le rendu le plus proche
        pixeliser(); couleurs(); dessiner();
      }
      function choisirCarte() {
        const items = typeof vtItems === 'function' ? vtItems() : [];
        const f = document.createElement('div'); f.className = 'px-feuille';
        const liste = q => { const n = typeof norm === 'function' ? norm : (x => String(x).toLowerCase()); const qq = n(q.trim());
          const l = items.filter(x => !qq || n(cardName(x.c) + ' ' + setName(x.c.set)).includes(qq)).slice(0, 120);
          return l.length ? l.map((x, i) => `<button type="button" class="px-carte" data-pxi="${items.indexOf(x)}">${cimg(x.c, { it: x.it })}<span>${e(cardName(x.c))}</span></button>`).join('') : `<p class="small">${e(T(items.length ? 'Aucune carte de ta collection ne correspond.' : 'Ajoute des cartes à ta collection pour faire tes classeurs.'))}</p>`; };
        f.innerHTML = `<div class="px-feuille-in"><div class="px-tete"><button type="button" class="btn small" data-pxf="fermer">${e(T('Annuler'))}</button><b>${e(T('Une carte'))}</b><span style="width:72px"></span></div><div class="pad px-f-haut"><input class="fld" type="search" placeholder="${e(T('Chercher…'))}" data-pxf-q><div class="face" role="group"><button type="button" data-pxill="1" aria-pressed="${illus}">${e(T('L’illustration'))}</button><button type="button" data-pxill="0" aria-pressed="${!illus}">${e(T('Toute la carte'))}</button></div></div><div class="px-cartes">${liste('')}</div></div>`;
        box.appendChild(f);
        f.addEventListener('input', ev => { if (ev.target.matches('[data-pxf-q]')) f.querySelector('.px-cartes').innerHTML = liste(ev.target.value); });
        f.addEventListener('click', ev => {
          if (ev.target.closest('[data-pxf="fermer"]')) { f.remove(); return; }
          const t = ev.target.closest('[data-pxill]'); if (t) { illus = t.dataset.pxill === '1'; f.querySelectorAll('[data-pxill]').forEach(x => x.setAttribute('aria-pressed', String(x === t))); return; }
          const b = ev.target.closest('[data-pxi]'); if (!b) return;
          const x = items[+b.dataset.pxi]; f.remove();
          const l = (typeof imgOrder === 'function' ? imgOrder(x.c, x.it.lang || prefLang(x.c)) : [])[0];
          const u = l && imgUrl(x.c, l, 'high'); if (u) charger(u, illus ? [.1, .12, .8, .38] : null); // l'illustration : la fenêtre du haut de la carte
        });
      }
      function regrille(w) {
        const g = GRILLES.find(x => x[0] === w); if (!g || g[0] === W) return;
        pile.push(px.slice()); const [nw, nh] = g, n = new Array(nw * nh).fill('');
        for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) n[y * nw + x] = px[Math.floor(y * H / nh) * W + Math.floor(x * W / nw)];
        // annuler après un changement de grille : on revient à l'ancienne grille aussi
        pile[pile.length - 1] = { W, H, px: pile[pile.length - 1] };
        W = nw; H = nh; px = n; if (source && !retouche) pixeliser(); ajuster();
        box.querySelectorAll('[data-pxg]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pxg === W)));
      }
      function annuler() {
        const p = pile.pop(); if (!p) return;
        if (Array.isArray(p)) px = p; else { W = p.W; H = p.H; px = p.px; ajuster(); box.querySelectorAll('[data-pxg]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pxg === W))); }
        dessiner();
      }
      function resultat() {
        if (!px.some(Boolean)) return fondPhoto ? { w: W, h: H, cols: [], p: '0'.repeat(W * H), photo: fondPhoto } : null;
        const cols = [...new Set(px.filter(Boolean))].slice(0, 35);
        const d = { w: W, h: H, cols, p: px.map(c => { const n = cols.indexOf(c); return n < 0 ? '0' : CH[n + 1]; }).join('') };
        if (fondPhoto) d.photo = fondPhoto; return d;
      }
      function fermer(v) { if (ro) ro.disconnect(); removeEventListener('resize', ajuster); removeEventListener('keydown', clavier, true); document.documentElement.classList.remove('px-ouvert'); box.remove(); fin(v); }
      const clavier = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fermer(undefined); } else if ((ev.ctrlKey || ev.metaKey) && ev.key === 'z') { ev.preventDefault(); annuler(); } };
      const majOutils = () => box.querySelectorAll('[data-pxm]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pxm === outil)));
      box.addEventListener('click', ev => {
        const b = ev.target.closest('button'); if (!b) return;
        const a = b.dataset.px;
        if (a === 'ok') return fermer(resultat());
        if (a === 'annuler-tout') return fermer(undefined);
        if (b.dataset.pxm) { outil = b.dataset.pxm; majOutils(); couleurs(); return; }
        if (a === 'carte') { choisirCarte(); return; }
        if (a === 'annuler') return annuler();
        if (a === 'moins') return zoomer(1 / 1.5);
        if (a === 'plus') return zoomer(1.5);
        if (a === 'vider') { pile.push(px.slice()); px = px.map(() => ''); dessiner(); return; }
        if (b.dataset.pxpal) { pal = +b.dataset.pxpal; couleur = listePal()[pal][1][0]; if (source && !retouche) { pile.push(px.slice()); pixeliser(); dessiner(); } couleurs(); return; }
        if (b.dataset.pxc) { couleur = b.dataset.pxc; if (outil === 'gomme') { outil = 'crayon'; majOutils(); } couleurs(); return; }
        if (b.dataset.pxg) regrille(+b.dataset.pxg);
      });
      box.addEventListener('change', ev => { if (ev.target.matches('[data-px-fichier]') && ev.target.files[0]) { const f = ev.target.files[0]; ev.target.value = ''; const u = URL.createObjectURL(f); charger(u).finally(() => setTimeout(() => URL.revokeObjectURL(u), 2000)); } });
      box.addEventListener('input', ev => { if (ev.target.type === 'color') { perso = couleur = ev.target.value; if (outil === 'gomme') { outil = 'crayon'; majOutils(); } const l = ev.target.closest('.px-perso'); if (l) l.style.setProperty('--c', perso); box.querySelectorAll('.px-c').forEach(x => x.setAttribute('aria-pressed', String(x === l))); } });
      const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => ajuster()) : null; if (ro) ro.observe(zone); else addEventListener('resize', ajuster);
      addEventListener('keydown', clavier, true);
      couleurs(); requestAnimationFrame(ajuster);
    });
  }

  // lire une image pour la dessiner dans un canvas : directement, sinon par callitcards.com (images d'autres sites)
  const lireUne = u => new Promise((ok, ko) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = ko; im.src = u; });
  const lisible = im => { try { const c = document.createElement('canvas'); c.width = c.height = 2; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 2, 2); x.getImageData(0, 0, 1, 1); return true; } catch (er) { return false; } };
  async function lireImage(url) {
    try { const im = await lireUne(url); if (lisible(im)) return im; } catch (er) {}
    if (!/^https:/.test(url)) return null;
    const site = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? 'https://callitcards.com' : '';
    try { const im = await lireUne(site + '/api/image?u=' + encodeURIComponent(url)); if (lisible(im)) return im; } catch (er) {}
    return null;
  }

  /* ---------- Partager : une image 1080×1350 (couverture en grand, son nom, CallIt!) ---------- */
  async function imagePartage(d, nom, fond) {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    x.fillStyle = '#18181b'; x.fillRect(0, 0, 1080, 1350);
    try { await document.fonts.load('600 64px Fraunces'); await document.fonts.load('500 30px Geist'); } catch (er) {}
    // la couverture : couleur du classeur, tranche plus sombre, dessin net (pas de flou entre les cases)
    const ch = 960, cw = Math.round(ch * d.w / d.h), cx = (1080 - cw) / 2, cy = 90;
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(cx + 14, cy + 18, cw, ch);
    x.fillStyle = fond || '#1b1c20'; x.fillRect(cx, cy, cw, ch);
    if (d.photo) { const ph = new Image(); ph.src = d.photo; if (await ph.decode().then(() => true, () => false)) x.drawImage(ph, cx, cy, cw, ch); }
    const u = image(d);
    if (u) { const im = new Image(); im.src = u; await im.decode().catch(() => null); x.imageSmoothingEnabled = false; x.drawImage(im, cx, cy, cw, ch); x.imageSmoothingEnabled = true; }
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(cx, cy, 26, ch);
    x.textAlign = 'center'; x.fillStyle = '#ececea'; x.font = '600 60px Fraunces, Georgia, serif';
    x.fillText(nom || T('Mon classeur'), 540, cy + ch + 100, 980);
    x.font = '600 40px Fraunces, Georgia, serif'; const a = 'Call', b = 'It!', wa = x.measureText(a).width, wb = x.measureText(b).width, l = 540 - (wa + wb) / 2;
    x.textAlign = 'left'; x.fillStyle = '#ececea'; x.fillText(a, l, 1300); x.fillStyle = '#4cc98a'; x.fillText(b, l + wa, 1300);
    return new Promise(r => c.toBlob(r, 'image/png'));
  }
  async function partager(d, nom, fond) {
    if (!valide(d)) return;
    const blob = await imagePartage(d, nom, fond); if (!blob) return;
    const file = new File([blob], 'callit-classeur.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: T('Mon classeur fait avec CallIt!') + ' · https://callitcards.com' }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = 'callit-classeur.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  window.CallItDessin = { ouvrir, image, lire, garder, valide, partager, imagePartage, lireImage, photo, avecPhoto };
})();
