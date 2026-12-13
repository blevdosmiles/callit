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

  /* jouer({ el, src, w, h, q, ratio, pendant }) : el = le cadre noir de la photo (rd-view), q = 4 coins de 0 à 1 dans la photo.
     pendant() est lancé quand la carte est posée (la vraie remise à plat, qui fige l'écran un instant, se fait alors sans saccade).
     Renvoie une promesse tenue quand l'animation est finie et retirée. */
  function jouer(o) {
    return new Promise(fin => {
      const R = o.el && o.el.getBoundingClientRect();
      if (!R || !R.width || reduit()) { if (o.pendant) o.pendant(); fin(); return; }
      const W = R.width, H = R.height, w = o.w, h = o.h, ratio = o.ratio || 88 / 63;
      const Q = o.q.map(([x, y]) => [x * w, y * h]);
      // Départ : la photo entière, comme elle a été prise, au centre du cadre
      const s0 = Math.min(W / w, H / h), ox = (W - w * s0) / 2, oy = (H - h * s0) / 2;
      const S0 = Q.map(([x, y]) => [ox + x * s0, oy + y * s0]);
      // Arrivée : la carte droite, au format d'une carte, avec de l'air autour
      const ch = Math.min(H * 0.8, W * 0.74 * ratio), cw = ch / ratio, tx = (W - cw) / 2, ty = (H - ch) / 2 - H * 0.03;
      const S1 = [[tx, ty], [tx + cw, ty], [tx + cw, ty + ch], [tx, ty + ch]];
      const A = decompose(S0), B = decompose(S1);
      const st = document.createElement('div'); st.className = 'rda';
      st.style.cssText = `left:${R.left}px;top:${R.top}px;width:${W}px;height:${H}px`;
      const img = (cls) => { const i = new Image(); i.className = cls; i.alt = ''; i.src = o.src; i.style.width = w + 'px'; i.style.height = h + 'px'; return i; };
      const fond = img('rda-fond'), carte = img('rda-carte');
      carte.style.clipPath = `polygon(${Q.map(([x, y]) => `${x}px ${y}px`).join(',')})`;
      const ombre = document.createElement('div'); ombre.className = 'rda-ombre';
      ombre.style.cssText = `left:${tx}px;top:${ty}px;width:${cw}px;height:${ch}px;border-radius:${cw * 0.045}px`;
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'rda-svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const fantome = document.createElementNS(NS, 'path'); fantome.setAttribute('class', 'rda-fantome'); fantome.setAttribute('d', path(S0));
      const trait = document.createElementNS(NS, 'path'); trait.setAttribute('class', 'rda-trait'); trait.setAttribute('d', path(S0));
      svg.append(fantome, trait);
      const pts = S0.map(() => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', '4.5'); c.setAttribute('class', 'rda-pt'); svg.append(c); return c; });
      const pastille = document.createElement('div'); pastille.className = 'rda-pastille'; pastille.textContent = '✓ ' + T('Carte remise à plat');
      pastille.style.top = (ty + ch + 12) + 'px';
      st.append(fond, ombre, carte, svg, pastille); document.body.append(st);
      document.documentElement.classList.add('rda-on');

      const per = S0.reduce((s, p, i) => s + Math.hypot(S0[(i + 1) % 4][0] - p[0], S0[(i + 1) % 4][1] - p[1]), 0);
      trait.style.strokeDasharray = per; trait.style.strokeDashoffset = per;
      const D = { entree: 220, tour: 650, pause: 180, vol: 1150 }; // ms
      const t0 = performance.now(), tVol = D.entree + D.tour + D.pause;
      let fini = false, pose = false, raf = 0;
      const poser = (P) => { const m = m3d(homog(Q, P)); fond.style.transform = m; carte.style.transform = m; };
      poser(S0);
      const finir = () => {
        if (fini) return; fini = true; cancelAnimationFrame(raf);
        const sortir = () => { st.classList.add('out'); document.documentElement.classList.remove('rda-on'); setTimeout(() => { st.remove(); fin(); }, 260); };
        if (!pose) { pose = true; poser(S1); st.classList.add('pose'); requestAnimationFrame(() => { if (o.pendant) o.pendant(); sortir(); }); return; }
        sortir();
      };
      st.addEventListener('pointerdown', e => { e.preventDefault(); finir(); });
      const tick = now => {
        if (fini) return;
        const t = now - t0;
        st.style.opacity = Math.min(1, t / D.entree);
        // 1. le contour vert fait le tour de la carte, les coins s'allument
        const k = Math.min(1, Math.max(0, (t - D.entree) / D.tour));
        trait.style.strokeDashoffset = per * (1 - ease(k));
        pts.forEach((c, i) => c.style.opacity = k > i / 4 ? 1 : 0);
        // 2. la carte se décolle : le fond s'assombrit puis s'efface, la carte tourne et se met à plat
        const v = Math.min(1, Math.max(0, (t - tVol) / D.vol)), e = ease(v);
        fond.style.opacity = t < tVol ? 1 - 0.45 * Math.min(1, (t - D.entree - D.tour) / D.pause || 0) : 0.55 * (1 - e);
        if (v > 0) {
          const P = mix(A, B, e); poser(P);
          trait.setAttribute('d', path(P)); pts.forEach((c, i) => { c.setAttribute('cx', P[i][0]); c.setAttribute('cy', P[i][1]); });
          trait.style.opacity = 1 - e; pts.forEach(c => c.style.opacity = 1 - e);
          fantome.style.opacity = Math.sin(Math.PI * Math.min(1, v * 1.15)) * 0.9;
        } else pts.forEach((c, i) => { c.setAttribute('cx', S0[i][0]); c.setAttribute('cy', S0[i][1]); });
        if (v >= 1 && !pose) {
          // 3. la carte est posée : ombre douce, petite pastille ; la vraie remise à plat se fait pendant ce temps
          pose = true; st.classList.add('pose');
          setTimeout(() => { if (fini) return; fini = true; if (o.pendant) o.pendant(); st.classList.add('out'); document.documentElement.classList.remove('rda-on'); setTimeout(() => { st.remove(); fin(); }, 300); }, 1000);
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
  }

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
  // Les bords que l'appli voit (contours forts de la photo, filtre de Sobel), en petits points verts sur un calque
  function points(img, W, H, s0, ox, oy) {
    const k = Math.min(1, 260 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(2, Math.round(img.naturalWidth * k)), h = Math.max(2, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h), M = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    const vals = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x;
      const gx = L[i - w + 1] + 2 * L[i + 1] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - 1] - L[i + w - 1], gy = L[i + w - 1] + 2 * L[i + w] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - w] - L[i - w + 1];
      M[i] = Math.hypot(gx, gy); vals.push(M[i]); }
    vals.sort((a, b) => a - b); const seuil = Math.max(50, vals[Math.floor(vals.length * 0.86)] || 0);
    const r = window.devicePixelRatio || 1, cv = document.createElement('canvas'); cv.width = Math.round(W * r); cv.height = Math.round(H * r);
    const cg = cv.getContext('2d'); cg.scale(r, r); cg.fillStyle = '#4cc98a';
    const f = s0 / k, t = Math.max(1.6, f * 0.8);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const v = M[y * w + x]; if (v < seuil) continue;
      cg.globalAlpha = Math.min(1, 0.6 + (v - seuil) / (seuil * 1.5)); cg.fillRect(ox + x * f - t / 2, oy + y * f - t / 2, t, t); }
    return cv;
  }

  /* reperer({ el, img, src, w, h, q, ok, soucis }) : à l'arrivée de la photo, dans le cadre noir du calage. Une ligne balaie la
     photo et laisse derrière elle les bords que l'appli voit vraiment, puis le contour retenu se dessine coin par coin.
     Carte pas trouvée ou photo difficile : le souci mesuré s'affiche (reflet, lumière, flou, bords peu visibles). */
  function reperer(o) {
    return new Promise(fin => {
      const R = o.el && o.el.getBoundingClientRect();
      if (!R || !R.width || reduit() || !o.img) { fin(); return; }
      const W = R.width, H = R.height, w = o.w, h = o.h, s0 = Math.min(W / w, H / h), ox = (W - w * s0) / 2, oy = (H - h * s0) / 2;
      const S0 = o.q.map(([x, y]) => [ox + x * w * s0, oy + y * h * s0]);
      const st = document.createElement('div'); st.className = 'rda rdr';
      const photo = new Image(); photo.className = 'rdr-photo'; photo.alt = ''; photo.src = o.src;
      photo.style.cssText = `left:${ox}px;top:${oy}px;width:${w * s0}px;height:${h * s0}px`;
      let cal; try { cal = points(o.img, W, H, s0, ox, oy); } catch (e) { cal = null; }
      const cv = document.createElement('canvas'), r = window.devicePixelRatio || 1; cv.className = 'rdr-cv'; cv.width = Math.round(W * r); cv.height = Math.round(H * r);
      const ligne = document.createElement('div'); ligne.className = 'rdr-ligne';
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'rda-svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const trait = document.createElementNS(NS, 'path'); trait.setAttribute('class', 'rda-trait' + (o.ok ? '' : ' doute')); trait.setAttribute('d', path(S0)); svg.append(trait);
      const pts = S0.map(p => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', '5'); c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('class', 'rda-pt'); svg.append(c); return c; });
      const etat = document.createElement('div'); etat.className = 'rdr-etat' + (o.ok && !(o.soucis || []).length ? '' : ' doute');
      etat.innerHTML = o.ok ? `<b>✓ ${T('Bords trouvés')}</b>` : `<b>${T('Coins pas trouvés')}</b>`;
      (o.soucis || []).slice(0, 2).forEach(t => { const sp = document.createElement('span'); sp.textContent = T(t.l); etat.append(sp); });
      const vu = document.createElement('div'); vu.className = 'rdr-vu'; vu.textContent = T('Repérage des bords…');
      st.append(photo, cv, ligne, svg, vu, etat); o.el.append(st);
      const per = S0.reduce((s, p, i) => s + Math.hypot(S0[(i + 1) % 4][0] - p[0], S0[(i + 1) % 4][1] - p[1]), 0);
      trait.style.strokeDasharray = per; trait.style.strokeDashoffset = per;
      const D = { entree: 180, balaye: 900, tour: 600, lire: (o.soucis || []).length ? 1700 : 650 };
      const g = cv.getContext('2d'); g.scale(r, r);
      const t0 = performance.now(); let fini = false, raf = 0;
      const sortir = () => { if (fini) return; fini = true; cancelAnimationFrame(raf); st.classList.add('out'); setTimeout(() => { st.remove(); fin(); }, 280); };
      st.addEventListener('pointerdown', e => { e.preventDefault(); sortir(); });
      const tick = now => {
        if (fini) return; const t = now - t0;
        st.style.opacity = Math.min(1, t / D.entree);
        // 1. la ligne balaie la photo de haut en bas ; derrière elle, les bords vus
        const b = Math.min(1, Math.max(0, (t - D.entree) / D.balaye)), y = oy + h * s0 * ease(b);
        ligne.style.transform = `translateY(${y}px)`; ligne.style.opacity = b > 0 && b < 1 ? 1 : 0;
        if (cal) { g.clearRect(0, 0, W, H); g.globalAlpha = b < 1 ? 1 : Math.max(0.3, 1 - (t - D.entree - D.balaye) / 500); g.drawImage(cal, 0, 0, cal.width, Math.max(1, y * r), 0, 0, W, Math.max(1 / r, y)); }
        photo.style.opacity = 0.5 - 0.15 * b;
        if (b > 0) vu.style.opacity = b < 1 ? 1 : 0;
        // 2. le contour retenu se dessine, les coins s'allument
        const k = Math.min(1, Math.max(0, (t - D.entree - D.balaye) / D.tour));
        trait.style.strokeDashoffset = per * (1 - ease(k)); pts.forEach((c, i) => c.style.opacity = k > i / 4 ? 1 : 0);
        if (k >= 1 && !st.classList.contains('pose')) { st.classList.add('pose'); setTimeout(sortir, D.lire); }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
  }
  window.CallItRedresseAnim = { jouer, reperer, soucis };
})();
