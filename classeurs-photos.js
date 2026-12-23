/* CallIt! · Photos de la couverture d'un classeur (23/12/2026, demande de Jérémie : « donner plus de liberté », « retailler
   la photo », « en mettre plusieurs côte à côte »).
   Une photo = { src (JPEG, 720 px au plus), iw, ih (sa taille), x, y, w, h (sa place, en parts de la couverture),
   cx, cy, cw, ch (la partie gardée, en parts de la photo) }. La couverture fait 4 de large pour 5 de haut.
   La photo entière est gardée : on peut toujours changer le cadrage. */
(function () {
  'use strict';
  const MAX = 6, COUV = 4 / 5, T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s), e = s => (typeof esc === 'function' ? esc(s) : String(s));
  const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  const borne = (v, a, b) => Math.max(a, Math.min(b, v));
  const nb = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
  const bonne = p => p && typeof p.src === 'string' && p.src.length < 400000 && JPEG.test(p.src) && nb(p.iw, 1, 4000) && nb(p.ih, 1, 4000)
    && nb(p.x, -3, 3) && nb(p.y, -3, 3) && nb(p.w, .02, 4) && nb(p.h, .02, 4) && nb(p.cx, 0, 1) && nb(p.cy, 0, 1) && nb(p.cw, .01, 1) && nb(p.ch, .01, 1);
  const valide = l => Array.isArray(l) && l.length <= MAX && l.every(bonne);
  const entiere = (src, iw, ih) => ({ src, iw, ih, x: 0, y: 0, w: 1, h: 1, cx: 0, cy: 0, cw: 1, ch: 1 });
  // les photos d'un dessin gardé ; avant le 23/12, une seule photo 480×600 qui prenait toute la couverture
  const de = d => (!d ? [] : Array.isArray(d.photos) ? d.photos : d.photo ? [entiere(d.photo, 480, 600)] : []);

  /* ---------- Cadrage et places ---------- */
  // la plus grande partie de la photo qui a la forme de sa place
  function plusGrand(p) { const a = p.w * COUV / p.h * p.ih / p.iw; return a > 1 ? { cw: 1, ch: 1 / a } : { cw: a, ch: 1 }; }
  // garder le cadrage choisi (centre et zoom) quand la place change de forme
  function ajuster(p) {
    const m = plusGrand(p), z = borne(Math.max(p.cw / m.cw, p.ch / m.ch), .05, 1), X = p.cx + p.cw / 2, Y = p.cy + p.ch / 2;
    p.cw = m.cw * z; p.ch = m.ch * z; p.cx = borne(X - p.cw / 2, 0, 1 - p.cw); p.cy = borne(Y - p.ch / 2, 0, 1 - p.ch); return p;
  }
  const G = .012, V = G * COUV; // l'espace entre deux photos, le même en largeur et en hauteur
  const rangee = (n, y, h) => Array.from({ length: n }, (_, i) => { const w = (1 - G * (n - 1)) / n; return [i * (w + G), y, w, h]; });
  const H2 = (1 - V) / 2, H3 = (1 - 2 * V) / 3, L2 = (1 - G) / 2;
  const DISPOS = {
    1: [rangee(1, 0, 1)],
    2: [rangee(2, 0, 1), [...rangee(1, 0, H2), ...rangee(1, H2 + V, H2)]],
    3: [[...rangee(1, 0, H2), ...rangee(2, H2 + V, H2)], [...rangee(2, 0, H2), ...rangee(1, H2 + V, H2)], [[0, 0, L2, 1], [L2 + G, 0, L2, H2], [L2 + G, H2 + V, L2, H2]]],
    4: [[...rangee(2, 0, H2), ...rangee(2, H2 + V, H2)], [...rangee(1, 0, H2), ...rangee(3, H2 + V, H2)]],
    5: [[...rangee(2, 0, H2), ...rangee(3, H2 + V, H2)], [...rangee(3, 0, H2), ...rangee(2, H2 + V, H2)]],
    6: [[0, 1, 2].flatMap(i => rangee(2, i * (H3 + V), H3)), [0, 1].flatMap(i => rangee(3, i * (H2 + V), H2))]
  };
  function ranger(l, disp) { const s = (DISPOS[l.length] || [])[disp]; if (s) l.forEach((p, i) => { [p.x, p.y, p.w, p.h] = s[i]; ajuster(p); }); return l; }

  /* ---------- Montrer ---------- */
  const pc = v => (v * 100).toFixed(3) + '%';
  const html = l => l.map(p => `<span class="mc-cover-p" style="left:${pc(p.x)};top:${pc(p.y)};width:${pc(p.w)};height:${pc(p.h)}"><img src="${p.src}" alt="" style="width:${pc(1 / p.cw)};height:${pc(1 / p.ch)};left:${pc(-p.cx / p.cw)};top:${pc(-p.cy / p.ch)}"></span>`).join('');
  const lire = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  const ouvertes = new Map(); // photo → image prête à dessiner
  async function charger(l) { for (const p of l) if (!ouvertes.has(p.src)) { const im = await lire(p.src); if (im) ouvertes.set(p.src, im); } }
  function peindre(x, l, X, Y, W, H) {
    x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    for (const p of l) { const im = ouvertes.get(p.src); if (im) x.drawImage(im, p.cx * im.naturalWidth, p.cy * im.naturalHeight, p.cw * im.naturalWidth, p.ch * im.naturalHeight, X + p.x * W, Y + p.y * H, p.w * W, p.h * H); }
    x.restore();
  }

  /* ---------- Lire un fichier : JPEG de 720 px au plus, assez léger pour rester sur l'appareil ---------- */
  const COTE = 720;
  function enJpeg(im, quart) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, r = Math.min(1, COTE / Math.max(iw, ih)), w = Math.max(1, Math.round(iw * r)), h = Math.max(1, Math.round(ih * r));
    const c = document.createElement('canvas'); c.width = quart ? h : w; c.height = quart ? w : h; const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    if (quart) { x.translate(h, 0); x.rotate(Math.PI / 2); } x.drawImage(im, 0, 0, w, h);
    return entiere(c.toDataURL('image/jpeg', .78), c.width, c.height);
  }
  async function fichier(f) {
    const u = URL.createObjectURL(f), im = await lire(u); let p = null;
    try { if (im && im.naturalWidth) p = enJpeg(im); } catch (er) { p = null; }
    URL.revokeObjectURL(u);
    if (!p) { if (typeof toast === 'function') toast(T('Cette image ne s’ouvre pas. Essaie une autre.')); return null; }
    await charger([p]); return p;
  }

  /* ---------- Recadrer ---------- */
  // libre : le cadre prend la forme qu'on veut ; sinon il garde la forme de la place. → { cx, cy, cw, ch, src, iw, ih } ou null
  function recadrer(boite, photo, libre) {
    return new Promise(fin => {
      let p = Object.assign({}, photo); const f = document.createElement('div'); f.className = 'px-feuille pr-recadre';
      f.innerHTML = `<div class="px-feuille-in"><div class="px-tete"><button type="button" class="btn small" data-pr="non">${e(T('Annuler'))}</button><b>${e(T('Recadrer'))}</b><button type="button" class="btn small primary" data-pr="ok">${e(T('Valider'))}</button></div>
        <div class="pr-zone"><div class="pr-im"><img alt="" draggable="false"><div class="pr-cadre"><i data-c="0"></i><i data-c="1"></i><i data-c="2"></i><i data-c="3"></i></div></div></div>
        <div class="px-bas"><div class="px-ligne"><label class="px-lab" for="pr-zoom">${e(T('Zoom'))}</label><input type="range" id="pr-zoom" min="0" max="100" step="1"></div><div class="px-ligne"><button type="button" class="btn small" data-pr="tourner">${e(T('Tourner'))}</button><button type="button" class="btn small" data-pr="toute">${e(T('Toute la photo'))}</button></div></div></div>`;
      boite.appendChild(f);
      const zone = f.querySelector('.pr-zone'), boiteIm = f.querySelector('.pr-im'), im = f.querySelector('img'), cadre = f.querySelector('.pr-cadre'), zoom = f.querySelector('#pr-zoom');
      const forme = () => p.w * COUV / p.h * p.ih / p.iw; // cw / ch quand la forme est imposée
      const grand = () => { const a = libre ? p.cw / p.ch : forme(); return a > 1 ? { cw: 1, ch: 1 / a } : { cw: a, ch: 1 }; };
      const MIN = .12;
      const poser = () => { Object.assign(cadre.style, { left: pc(p.cx), top: pc(p.cy), width: pc(p.cw), height: pc(p.ch) }); if (document.activeElement !== zoom) zoom.value = Math.round((1 - p.cw / grand().cw) / (1 - MIN) * 100); };
      function taille() { const r = zone.getBoundingClientRect(), k = Math.min((r.width - 32) / p.iw, (r.height - 32) / p.ih); boiteIm.style.width = p.iw * k + 'px'; boiteIm.style.height = p.ih * k + 'px'; poser(); }
      im.src = p.src;
      let g = null;
      cadre.addEventListener('pointerdown', ev => { ev.preventDefault(); cadre.setPointerCapture(ev.pointerId); const c = ev.target.dataset.c; g = { x: ev.clientX, y: ev.clientY, c: c === undefined ? -1 : +c, o: Object.assign({}, p), r: boiteIm.getBoundingClientRect() }; zoom.blur(); });
      cadre.addEventListener('pointermove', ev => {
        if (!g) return; const dx = (ev.clientX - g.x) / g.r.width, dy = (ev.clientY - g.y) / g.r.height, o = g.o;
        if (g.c < 0) { p.cx = borne(o.cx + dx, 0, 1 - o.cw); p.cy = borne(o.cy + dy, 0, 1 - o.ch); return poser(); }
        const gauche = g.c % 2 === 0, haut = g.c < 2, dX = gauche ? o.cx + o.cw : 1 - o.cx, dY = haut ? o.cy + o.ch : 1 - o.cy; // la place disponible depuis le coin opposé
        let w = borne(o.cw + (gauche ? -dx : dx), MIN * .8, dX), h = borne(o.ch + (haut ? -dy : dy), MIN * .8, dY);
        if (!libre) { const a = forme(); w = Math.max(w, h * a); if (w > dX) w = dX; if (w / a > dY) w = dY * a; h = w / a; }
        p.cw = w; p.ch = h; if (gauche) p.cx = o.cx + o.cw - w; if (haut) p.cy = o.cy + o.ch - h; poser();
      });
      const lache = () => { g = null; }; cadre.addEventListener('pointerup', lache); cadre.addEventListener('pointercancel', lache);
      zoom.addEventListener('input', () => { const m = grand(), z = 1 - zoom.value / 100 * (1 - MIN), X = p.cx + p.cw / 2, Y = p.cy + p.ch / 2; p.cw = m.cw * z; p.ch = m.ch * z; p.cx = borne(X - p.cw / 2, 0, 1 - p.cw); p.cy = borne(Y - p.ch / 2, 0, 1 - p.ch); poser(); });
      const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(taille) : null; if (ro) ro.observe(zone); taille();
      const fermer = v => { if (ro) ro.disconnect(); f.remove(); fin(v); };
      f.fermer = () => fermer(null);
      f.addEventListener('click', async ev => {
        ev.stopPropagation(); const b = ev.target.closest('[data-pr]'); if (!b) return; const a = b.dataset.pr;
        if (a === 'non') return fermer(null);
        if (a === 'ok') { await charger([p]); return fermer({ src: p.src, iw: p.iw, ih: p.ih, cx: p.cx, cy: p.cy, cw: p.cw, ch: p.ch }); }
        if (a === 'toute') { Object.assign(p, libre ? { cw: 1, ch: 1 } : grand()); p.cx = (1 - p.cw) / 2; p.cy = (1 - p.ch) / 2; return poser(); }
        if (a === 'tourner' && !b.disabled) { // le cadrage tourne avec la photo
          b.disabled = true; const i = await lire(p.src);
          if (i) { const n = enJpeg(i, true), o = p; p = Object.assign({}, o, { src: n.src, iw: n.iw, ih: n.ih, cx: 1 - o.cy - o.ch, cy: o.cx, cw: o.ch, ch: o.cw }); if (!libre) ajuster(p); im.src = p.src; taille(); }
          b.disabled = false;
        }
      });
    });
  }

  window.CallItPhotos = { MAX, COUV, DISPOS, valide, de, ajuster, ranger, html, charger, peindre, fichier, recadrer, borne };
})();
