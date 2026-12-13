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
  window.CallItRedresseAnim = { jouer };
})();
