/* Logo animé de chargement (idée du 13/12/2026, version B choisie) :
   C! s'ouvre en CallIt!, les lettres se mélangent en « act lil! » puis « act ill! »,
   le t, le i et le l filent écrire « until you… », puis tout reforme CallIt! et se referme en C!.
   Le mouvement est calculé une fois puis confié au navigateur (element.animate, transform + opacity) :
   il continue même quand la page calcule (Indices), sans rien coûter à chaque image.
   Utilisation : <span class="cl-mix" style="font-size:30px"></span>, puis CallItLogoAnime.scan(). */
(function () {
  const L = ['C', 'a', 'l', 'l', 'I', 't', '!'], VERT = [0, 0, 0, 0, 1, 1, 1], AV = 'until you…';
  const T = 7600, FERME = 6800, PAS = 1000 / 30; // 30 relevés par seconde, le navigateur lisse entre eux
  const CACHE = {}; // images calculées, par taille de logo
  const REUSE = { 5: 2, 4: 3, 2: 4 }; // t, i, l de « act ill! » vont dans « until »
  const cl = v => Math.max(0, Math.min(1, v)), seg = (t, a, d) => cl((t - a) / d);
  const io = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const back = t => { const c = 1.25; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function monter(el, depart) {
    el.dataset.ok = '1';
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'CallIt!');
    el.innerHTML = `<span class="ligne"><span class="av" aria-hidden="true"></span><span class="mot" aria-hidden="true">${L.map((c, i) => `<span class="${VERT[i] ? 'vert' : ''}">${c}</span>`).join('')}</span></span>`;
    const ligne = el.firstChild, av = ligne.firstChild, mot = ligne.children[1], ref = [...mot.children];
    if (calme()) { mot.style.visibility = 'visible'; return; }
    // positions réelles (le vrai mot a son crénage)
    const r0 = ligne.getBoundingClientRect(), rr = ref.map(s => s.getBoundingClientRect());
    if (!r0.width) { mot.style.visibility = 'visible'; delete el.dataset.ok; return; } // pas affiché : on réessaiera
    const x = rr.map(r => r.left - r0.left), w = rr.map(r => r.width), W = mot.getBoundingClientRect().width, cx = x.map((v, i) => v + w[i] / 2);
    const fs = parseFloat(getComputedStyle(el).fontSize);
    const largeur = (c, vert) => { const s = document.createElement('span'); if (vert) s.className = 'vert'; s.textContent = c; mot.appendChild(s); const v = s.getBoundingClientRect().width; s.remove(); return v; };
    const WCH = {}; const wch = (i, c) => c === L[i] ? w[i] : (WCH[i + c] ??= largeur(c, VERT[i]));
    // « until you… » : même ligne, lettres mesurées pour de vrai
    const avL = [...AV].map(c => { const s = document.createElement('span'); s.className = 'avl'; s.textContent = c === ' ' ? ' ' : c; av.appendChild(s); return s; });
    const avW = av.getBoundingClientRect().width, avLeft = W / 2 - avW / 2;
    av.style.left = avLeft + 'px'; av.style.transform = 'none';
    const avCen = (() => { const r1 = ligne.getBoundingClientRect(); avL.forEach(s => { s.style.transform = 'none'; }); const v = avL.map(s => { const r = s.getBoundingClientRect(); return r.left - r1.left + r.width / 2; }); avL.forEach(s => { s.style.transform = ''; }); return v; })();
    const arr = (ordre, alt = {}, gap = {}) => {
      const air = ordre.join() === '0,1,2,3,4,5,6' ? 0 : .06 * fs, ch = L.map((c, i) => alt[i] || c);
      const tot = ordre.reduce((s, i) => s + wch(i, ch[i]) + (gap[i] || 0) * fs, 0) + air * 6;
      let cur = (W - tot) / 2; const cen = new Array(7);
      ordre.forEach((i, k) => { cur += (gap[i] || 0) * fs + (k ? air : 0); cen[i] = cur + wch(i, ch[i]) / 2; cur += wch(i, ch[i]); });
      return { cen: air ? cen : cx.slice(), ch };
    };
    const CALLIT = arr([0, 1, 2, 3, 4, 5, 6]);
    const LIL = arr([1, 0, 5, 2, 4, 3, 6], { 0: 'c', 4: 'i' }, { 2: .24 }); // act lil!
    const ILL = arr([1, 0, 5, 4, 2, 3, 6], { 0: 'c', 4: 'i' }, { 4: .24 }); // act ill!
    const ETAPES = [[1150, 760, CALLIT, LIL], [2650, 620, LIL, ILL], [4700, 1, ILL, CALLIT]];
    const croit = (i, t) => i === 0 || i === 6 ? 1 : Math.max(0, back(seg(t, 120 + (i - 1) * 75, 560)) * (1 - io(seg(t, FERME + (5 - i) * 60, 420))));
    const WSUM = w.reduce((a, b) => a + b, 0), CORR = (() => { let c = (W - WSUM) / 2; return w.map((v, i) => { const r = cx[i] - (c + v / 2); c += v; return r; }); })();
    // état de chaque lettre à l'instant t : centre, hauteur, angle, échelles, forme (c/C), couleur
    function poses(t) {
      const g = L.map((_, i) => croit(i, t)), eff = w.map((v, i) => v * g[i]), tot = eff.reduce((a, b) => a + b, 0);
      let cur = (W - tot) / 2;
      const ouv = cl((tot - w[0] - w[6]) / (WSUM - w[0] - w[6]));
      return L.map((_, i) => {
        let C = cur + eff[i] / 2 + CORR[i] * ouv; cur += eff[i];
        let Y = 0, R = 0, sx = 1, c = L[i];
        for (const [a, d, A, B] of ETAPES) {
          const p = io(seg(t, a + i * 35, d)); if (p <= 0) continue;
          const dc = B.cen[i] - A.cen[i], sens = dc > 0 ? -1 : 1, h = .32 * fs * Math.min(1, Math.abs(dc) / (W / 3) + .2);
          C += dc * p; Y += sens * h * Math.sin(Math.PI * p); R += -sens * 9 * Math.sin(Math.PI * p);
          c = p < .5 ? A.ch[i] : B.ch[i];
          if (A.ch[i] !== B.ch[i] && p < 1) sx = Math.max(.06, Math.abs(Math.cos(Math.PI * p)));
        }
        let k = t < 5000 ? 1 - io(seg(t, 3900 + i * 40, 380)) : Math.max(0, back(seg(t, 5650 + i * 60, 520)));
        let encre = false;
        if (REUSE[i] != null && t >= 3900 && t < 5650) { // la lettre file vers sa place dans « until »
          const p = io(seg(t, 3950 + (6 - i) * 40, 650)), dc = avCen[REUSE[i]] - ILL.cen[i], sens = dc > 0 ? -1 : 1;
          C = ILL.cen[i] + dc * p; Y = sens * .3 * fs * Math.sin(Math.PI * p); R = -sens * 8 * Math.sin(Math.PI * p);
          if (VERT[i]) { sx = Math.max(.06, Math.abs(Math.cos(Math.PI * p))); encre = p >= .5; }
          k = t < 5300 ? 1 : 1 - io(seg(t, 5300, 330)); c = ILL.ch[i];
        }
        return { C, Y, R, sx: g[i] * sx * k, sy: g[i] * k, c, vert: !!VERT[i] && !encre };
      });
    }
    // un calque par forme de lettre (C/c, I/i, vert/encre) : on passe de l'un à l'autre par l'opacité
    const N = Math.round(T / PAS), cle = fs + ':' + W.toFixed(1);
    const images = CACHE[cle] ??= Array.from({ length: N + 1 }, (_, n) => poses(Math.min(n * PAS, T - 1)));
    const anims = [], opt = { duration: T, iterations: Infinity };
    L.forEach((_, i) => {
      const formes = [...new Set(images.map(f => f[i].c + (f[i].vert ? '1' : '0')))];
      formes.forEach(fo => {
        const c = fo.slice(0, -1), vert = fo.slice(-1) === '1';
        const s = document.createElement('span'); s.className = 'lt' + (vert ? ' vert' : ''); s.textContent = c; s.style.left = x[i] + 'px';
        ligne.appendChild(s);
        const kf = images.map((f, n) => {
          const p = f[i], on = p.c === c && p.vert === vert;
          return { offset: n / N, opacity: on ? 1 : 0, transform: `translate(${(p.C - x[i] - wch(i, c) / 2).toFixed(2)}px,${p.Y.toFixed(2)}px) rotate(${p.R.toFixed(2)}deg) scale(${p.sx.toFixed(3)},${p.sy.toFixed(3)})` };
        });
        anims.push(s.animate(kf, opt));
      });
    });
    avL.forEach((s, k) => {
      if (Object.values(REUSE).includes(k)) return; // ces places sont prises par les lettres qui arrivent
      const kf = [];
      for (let n = 0; n <= N; n++) {
        const t = n * PAS, v = Math.max(0, back(seg(t, 4450 + k * 45, 500)) * (1 - io(seg(t, 5300 + k * 30, 350))));
        kf.push({ offset: n / N, transform: `scale(${v.toFixed(3)})` });
      }
      anims.push(s.animate(kf, opt));
    });
    const t0 = depart || 0; anims.forEach(a => { a.currentTime = t0; });
  }

  const POLICE = window.CALLIT_POLICE || 'Fraunces'; // appli du téléphone : sa propre copie (mobile/natif/theme-ouverture.js)
  const fontePrete = () => { try { return document.fonts.check('700 30px ' + POLICE); } catch (e) { return true; } };
  let attente = null;
  function scan(racine) {
    const els = [...(racine || document).querySelectorAll('.cl-mix:not([data-ok])')];
    if (!els.length) return;
    if (fontePrete()) { els.forEach(el => monter(el, +el.dataset.depart || 0)); return; }
    // la police doit être chargée avant de mesurer les lettres (sinon on mesure la police de secours)
    attente ??= Promise.race([document.fonts.load('700 30px ' + POLICE), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
    attente.then(() => { attente = null; scan(racine); });
  }
  window.CallItLogoAnime = { scan };
  scan();
})();
