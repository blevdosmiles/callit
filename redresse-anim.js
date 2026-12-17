/* CallIt! · « La carte se remet à plat » (13/12/2026, demande de Jérémie : qu'on voie la photo se redresser).
   Après « Valider » dans « Caler la carte », la photo telle qu'elle a été prise réapparaît dans le cadre noir, le contour vert
   fait le tour de la carte, puis la carte se décolle de la photo et se pose bien droite, à plat, pendant que le fond s'efface.
   Ce n'est qu'une animation : la carte qu'on voit à la fin suit les mêmes 4 coins que la vraie remise à plat (redresse.js, warp),
   rien n'est inventé. Toucher l'animation la passe ; « réduire les animations » du téléphone la saute. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s);
  // Homographie qui envoie les 4 points a sur les 4 points b (8 inconnues, pivot de Gauss)
  function homog(a, b) {
    const M = [], v = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = a[i], [X, Y] = b[i];
      M.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); v.push(X);
      M.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); v.push(Y);
    }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]]; [v[c], v[p]] = [v[p], v[c]];
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k < 8; k++) M[r][k] -= f * M[c][k]; v[r] -= f * v[c]; }
    }
    return v.map((x, i) => x / M[i][i]).concat(1);
  }
  const m3d = h => `matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,${h[8]})`;
  // Un quadrilatère = centre + angle + forme : on fait tourner et glisser la carte au lieu de tirer ses coins en ligne droite
  function decompose(P) {
    const c = [P.reduce((s, p) => s + p[0], 0) / 4, P.reduce((s, p) => s + p[1], 0) / 4];
    const vx = (P[1][0] - P[0][0]) + (P[2][0] - P[3][0]), vy = (P[1][1] - P[0][1]) + (P[2][1] - P[3][1]), a = Math.atan2(vy, vx);
    const ca = Math.cos(-a), sa = Math.sin(-a);
    return { c, a, L: P.map(([x, y]) => { const dx = x - c[0], dy = y - c[1]; return [ca * dx - sa * dy, sa * dx + ca * dy]; }) };
  }
  function mix(A, B, t) {
    let da = B.a - A.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const a = A.a + da * t, c = [A.c[0] + (B.c[0] - A.c[0]) * t, A.c[1] + (B.c[1] - A.c[1]) * t], ca = Math.cos(a), sa = Math.sin(a);
    return A.L.map((p, i) => { const x = p[0] + (B.L[i][0] - p[0]) * t, y = p[1] + (B.L[i][1] - p[1]) * t; return [c[0] + ca * x - sa * y, c[1] + sa * x + ca * y]; });
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const path = P => 'M' + P.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
  const reduit = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  /* jouer({ el, src, w, h, q, S0, ratio, pendant, cible }) : el = le cadre noir du calage, q = 4 coins de 0 à 1 dans la photo,
     S0 = ces 4 coins tels qu'ils sont à l'écran à cet instant (le départ est exactement ce que l'on voit).
     1. le fond autour de la carte s'éteint ; 2. pendant() fait la vraie remise à plat et ouvre l'écran suivant ;
     3. la carte quitte le calage, se met à plat et va se poser à sa place sur l'écran suivant (cible() donne ce rectangle).
     Une seule image continue d'un écran à l'autre (13/12/2026, Jérémie : « un effet waouh, mais une continuité »). */
  // enVol : la carte bouge (du départ du vol à sa pose). Avant le vol, l'écran est immobile : c'est là que les
  // calculs lourds se font (remise à plat, puis « carte courbée ? »), jamais entre la pose de la carte et le tracé des traits
  // (16/12/2026, Jérémie : « quand on arrive au centrage il y a un petit à-coup », 200 à 350 ms mesurés).
  let enVol = false;
  // Attend que l'écran du centrage ne soit plus reconstruit (150 ms sans nouveau #ctrwrap, 1,5 s au plus)
  function stable(f) {
    let wr = document.getElementById('ctrwrap'), t = 0, fait = false; const t0 = performance.now();
    const go = () => { if (fait) return; fait = true; mo.disconnect(); f(); };
    const mo = new MutationObserver(() => { const w = document.getElementById('ctrwrap'); if (w !== wr) { wr = w; clearTimeout(t); t = setTimeout(pret, 150); } });
    mo.observe(document.body, { childList: true, subtree: true });
    const calcul = () => typeof CTR !== 'undefined' && CTR && CTR.courbeEnCours;
    const pret = () => { if (calcul() && performance.now() - t0 < 1500) { t = setTimeout(pret, 60); return; } go(); };
    // Les calculs sont finis avant le vol (16/12/2026) : les traits partent presque aussitôt la carte posée
    t = setTimeout(pret, 40); setTimeout(go, 1500);
  }
  function jouer(o) {
    return new Promise(fin0 => {
      const fin = () => { enVol = false; fin0(); };
      const R = o.el && o.el.getBoundingClientRect();
      if (!R || !R.width || reduit() || !o.S0) { if (o.pendant) o.pendant(); fin(); return; }
      const w = o.w, h = o.h, Q = o.q.map(([x, y]) => [x * w, y * h]);
      const S0 = o.S0.map(([x, y]) => [x + R.left, y + R.top]);
      const root = document.createElement('div'); root.className = 'rda';
      const scene = document.createElement('div'); scene.className = 'rda-scene';
      scene.style.cssText = `left:${R.left}px;top:${R.top}px;width:${R.width}px;height:${R.height}px`;
      const photo = cls => { const i = new Image(); i.className = cls; i.alt = ''; i.src = o.src; i.style.width = w + 'px'; i.style.height = h + 'px'; return i; };
      const fond = photo('rda-fond'), carte0 = photo('rda-carte');
      carte0.style.clipPath = `polygon(${Q.map(([x, y]) => `${x}px ${y}px`).join(',')})`;
      fond.style.transform = m3d(homog(Q, o.S0)); carte0.style.transform = m3d(homog(Q, S0));
      // Le contour vert du calage reste un instant puis s'efface : rien ne disparaît d'un coup au toucher de « Valider »
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'rda-svg');
      const trait = document.createElementNS(NS, 'path'); trait.setAttribute('class', 'rda-trait'); trait.setAttribute('d', path(S0)); svg.append(trait);
      scene.append(fond); root.append(scene, carte0, svg); document.body.append(root);
      document.documentElement.classList.add('rda-on');
      let fini = false;
      const finir = () => { if (fini) return; fini = true; fondre(); root.classList.add('out'); document.documentElement.classList.remove('rda-on'); traits('in'); setTimeout(() => { root.remove(); fin(); }, 200); };
      root.addEventListener('pointerdown', e => { e.preventDefault(); finir(); });
      // Traits du centrage : cachés pendant le vol, puis ils se tracent une fois la carte posée
      // 13/12/2026 (audit des animations) : l'état est posé sur <html> et plus sur #ctrwrap, que l'écran recrée pendant le vol ;
      // les traits ne se tracent qu'une fois l'écran stable (plus de traits qui s'affichent, disparaissent puis se redessinent).
      const traits = k => {
        const H = document.documentElement;
        if (k === 'attente') { H.classList.remove('rda-traits-in'); H.classList.add('rda-traits-attente'); return; }
        stable(() => { H.classList.remove('rda-traits-attente'); H.classList.add('rda-traits-in'); setTimeout(() => H.classList.remove('rda-traits-in'), 1100); });
      };
      // 1. l'écran autour s'efface en douceur, il ne reste que la carte (rien ne bouge pendant la vraie remise à plat)
      // (16/12/2026, « le mot d'ordre est fluidité ») : ce fondu est confié au navigateur (il continue pendant les calculs), et la
      // vraie remise à plat part tout de suite, dessous : le fondu ne s'arrête plus avant le vol, la carte s'envole à sa suite.
      const t0 = performance.now(), D0 = 200, fonduOpt = { duration: 700, easing: 'ease-out', fill: 'forwards' };
      const fonduOk = !!fond.animate;
      if (fonduOk) { fond.animate([{ opacity: 1 }, { opacity: 0.2 }], fonduOpt); svg.animate([{ opacity: 1 }, { opacity: 0 }], fonduOpt); }
      // 16/12/2026 (Jérémie : « un petit flash blanc avant de passer au centrage ») : plus aucun voile sur l'écran. L'ancien écran
      // est gardé en image par-dessus le nouveau et les deux se croisent en fondu : à aucun moment l'écran n'est vide.
      const croise = () => {
        const app = document.getElementById('app'); let avant = null;
        if (fonduOk && app) {
          const r = app.getBoundingClientRect(); avant = app.cloneNode(true); avant.removeAttribute('id');
          avant.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
          avant.querySelectorAll('input, button, a, label').forEach(e => e.setAttribute('tabindex', '-1'));
          avant.setAttribute('aria-hidden', 'true'); avant.classList.add('rda-avant');
          avant.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;padding:${getComputedStyle(app).padding}`;
          root.insertBefore(avant, scene);
        }
        if (o.pendant) o.pendant();
        if (!avant) return;
        // 17/12/2026 (Jérémie : « l'image reste et le décor change derrière ») : le nouvel écran se dessine dessous, mais les deux
        // écrans ne se croisent qu'au départ de la carte (fondre, dans voler) ; avant, ils se croisaient tout de suite et la carte
        // restait immobile sur le nouvel écran pendant les calculs (jusqu'à une seconde).
        if (app) app.style.opacity = '0';
        fondre = () => {
          fondre = () => {}; const opt = { duration: 380, easing: 'ease', fill: 'both' };
          avant.animate([{ opacity: 1 }, { opacity: 0 }], opt).onfinish = () => avant.remove();
          if (app) { app.style.opacity = ''; app.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease' }); }
        };
      };
      let fondre = () => {};
      setTimeout(() => { if (fini) return; traits('attente'); croise(); attendre(performance.now()); }, 110);
      const attendre = ta => {
        const go = () => {
          if (fini) return;
          let T = o.cible && o.cible(); const src = o.plat && o.plat();
          // La carte doit se poser là où on la voit : si elle tombe hors de l'écran (on avait défilé jusqu'à « Valider »),
          // la page remonte tout de suite, pendant le fondu des deux écrans
          if (T && (T.top < 8 || T.top + T.height > innerHeight - 8)) { window.scrollBy(0, T.top - Math.max(8, (innerHeight - T.height) / 3)); T = o.cible(); }
          const calcul = typeof CTR !== 'undefined' && CTR && CTR.courbeEnCours && performance.now() - ta < 2000;
          if (T && src && !calcul && performance.now() - t0 >= D0) return preparer(T, src);
          if (performance.now() - ta > 2500) return finir();
          requestAnimationFrame(go);
        };
        go();
      };
      // La carte remise à plat (sans la marge), réduite à la taille de l'écran : légère à déplacer, donc fluide
      const preparer = (T, src) => {
        traits('attente');
        const im = new Image();
        im.onload = () => {
          if (fini) return;
          const mx = Math.round(im.naturalWidth * (o.marge || 0) / (1 + 2 * (o.marge || 0))), cw = im.naturalWidth - 2 * mx, ch = Math.round(im.naturalHeight - 2 * mx);
          const r = window.devicePixelRatio || 1, k = Math.min(1, (T.width * r * 1.25) / cw), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(cw * k)); c.height = Math.max(1, Math.round(ch * k));
          c.getContext('2d').drawImage(im, mx, mx, cw, ch, 0, 0, c.width, c.height);
          c.className = 'rda-plat'; const cr = [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]];
          c.style.transform = m3d(homog(cr, S0)); root.append(c); carte0.remove();
          voler(T, c, cr);
        };
        im.onerror = finir; im.src = src;
      };
      // 3. la carte se redresse en glissant jusqu'à sa place ; l'écran du centrage apparaît autour d'elle
      const voler = (T, c, cr) => {
        const S1 = [[T.left, T.top], [T.left + T.width, T.top], [T.left + T.width, T.top + T.height], [T.left, T.top + T.height]];
        const A = decompose(S0), D = 680; let t1 = 0, B = decompose(S1); enVol = true;
        fondre();
        // La photo d'arrivée est préparée pendant le vol : elle s'affiche à l'instant où la carte se pose (sinon un quart de seconde figé)
        const dest = document.querySelector('#ctrwrap img'); if (dest && dest.decode) dest.decode().catch(() => {});
        const tick = now => {
          if (fini) return; if (!t1) t1 = now;
          const v = Math.min(1, (now - t1) / D), e = glisse(v);
          // L'écran d'arrivée peut encore bouger pendant le vol : on vise sa place à chaque image, la carte tombe pile dessus
          const T2 = o.cible && o.cible(); if (T2) B = decompose([[T2.left, T2.top], [T2.left + T2.width, T2.top], [T2.left + T2.width, T2.top + T2.height], [T2.left, T2.top + T2.height]]);
          c.style.transform = m3d(homog(cr, mix(A, B, e)));
          scene.style.opacity = 1 - Math.min(1, v / 0.35);
          if (v < 1) requestAnimationFrame(tick);
          else { fini = true; document.documentElement.classList.remove('rda-on'); traits('in'); root.remove(); fin(); }
        };
        requestAnimationFrame(tick);
      };
    });
  }
  // Courbes de vitesse : départ franc et arrivée très douce (comme les applis du téléphone), sans à-coup
  const lisse = t => t * t * (3 - 2 * t);
  const bezier = (x1, y1, x2, y2) => t => { // courbe CSS cubic-bezier, résolue par dichotomie
    const f = (a, b, u) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
    let lo = 0, hi = 1, u = t; for (let i = 0; i < 22; i++) { u = (lo + hi) / 2; if (f(x1, x2, u) < t) lo = u; else hi = u; } return f(y1, y2, u); };
  const glisse = bezier(0.3, 0.7, 0.2, 1);
  /* ---------- Ce que l'appli voit sur la photo (13/12/2026) ----------
     Mesures faites sur la photo elle-même, jamais inventées : luminosité moyenne de la carte, tache de reflet (pixels blancs
     brûlés d'un seul tenant ; un holo pailleté fait des points, pas une tache), netteté (variance du laplacien). Seuils réglés
     sur les photos du projet (Torchic, Gengar, Mew, Noctali, Lugia, Méga-Dracaufeu) : aucune n'est signalée à tort. */
  function mesurer(img, q) {
    const W0 = img.naturalWidth, H0 = img.naturalHeight, k = Math.min(1, 480 / Math.max(W0, H0)), w = Math.round(W0 * k), h = Math.round(H0 * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    const P = q.map(([x, y]) => [x * w, y * h]), C = [P.reduce((s, p) => s + p[0], 0) / 4, P.reduce((s, p) => s + p[1], 0) / 4];
    const Qi = P.map(([x, y]) => [C[0] + (x - C[0]) * 0.92, C[1] + (y - C[1]) * 0.92]);
    const dedans = (x, y) => { let sg = 0; for (let i = 0; i < 4; i++) { const a = Qi[i], b = Qi[(i + 1) % 4], cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (!cr) continue; if (!sg) sg = Math.sign(cr); else if (Math.sign(cr) !== sg) return false; } return true; };
    const GM = new Uint8Array(w * h); let n = 0, sum = 0, lap = 0;
    const xs = Math.max(1, Math.floor(Math.min(...Qi.map(p => p[0])))), xe = Math.min(w - 2, Math.ceil(Math.max(...Qi.map(p => p[0]))));
    const ys = Math.max(1, Math.floor(Math.min(...Qi.map(p => p[1])))), ye = Math.min(h - 2, Math.ceil(Math.max(...Qi.map(p => p[1]))));
    for (let y = ys; y <= ye; y++) for (let x = xs; x <= xe; x++) {
      if (!dedans(x, y)) continue; const i = y * w + x, j = i * 4;
      n++; sum += L[i]; if (Math.min(d[j], d[j + 1], d[j + 2]) >= 250) GM[i] = 1;
      const lp = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w]; lap += lp * lp;
    }
    if (!n) return null;
    let tache = 0; const st = [];
    for (let i0 = 0; i0 < w * h; i0++) { if (GM[i0] !== 1) continue; let a = 0; GM[i0] = 2; st.push(i0);
      while (st.length) { const i = st.pop(); a++; const x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (j < 0 || j >= w * h || GM[j] !== 1) continue; GM[j] = 2; st.push(j); } }
      if (a > tache) tache = a; }
    return { lum: sum / n, tache: tache / n * 100, nettete: lap / n };
  }
  // Les soucis à dire, du plus gênant au moins gênant (textes courts, sans rien de technique)
  function soucis(img, q, trouvee) {
    let m = null; try { m = mesurer(img, q); } catch (e) { m = null; }
    const out = [];
    if (m) {
      if (m.tache > 0.6) out.push({ c: 'Reflet sur la carte', l: 'Reflet sur la carte : incline-la un peu' });
      if (m.lum < 65) out.push({ c: 'Photo sombre', l: 'Photo sombre : ajoute de la lumière' });
      else if (m.lum > 210) out.push({ c: 'Photo trop claire', l: 'Photo trop claire : moins de lumière' });
      if (m.nettete < 120) out.push({ c: 'Photo floue', l: 'Photo floue : tiens le téléphone bien stable' });
    }
    if (!trouvee && !out.length) out.push({ c: 'Carte pas repérée', l: 'Carte pas repérée : pose-la sur un fond uni, sans motif' });
    return out;
  }
  window.CallItRedresseAnim = { jouer, soucis, enVol: () => enVol };
})();
