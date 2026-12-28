/* Barre du haut sur ordinateur (28/12/2026). Deux choses :
   1. sur la Recherche, le vrai champ de la page se pose sur celui de la barre (sa place est mesurée ici, le reste est dans barre-haut.css) ;
   2. ailleurs, une vraie carte sort du champ de temps en temps, jamais deux fois de suite de la même façon : elle tombe du haut, elle passe
      la tête par la droite, ou elle nage comme un requin. La toucher ouvre sa fiche ; sous la souris, son nom et son prix s'affichent. */
(() => {
  const app = document.getElementById('app'), racine = document.documentElement;
  const LARGE = matchMedia('(min-width: 1001px)');
  const PREMIERE = 2500, SUIVANTE = 20000, REESSAI = 4000, H = 44;

  /* ---------- 1. La place du champ ---------- */
  let champ = null; // le champ de la barre affichée
  const mesure = () => {
    if (!champ || !champ.isConnected) return;
    const r = champ.getBoundingClientRect(); if (!r.width) return;
    racine.style.setProperty('--bh-x', r.left + 'px'); racine.style.setProperty('--bh-w', r.width + 'px'); racine.classList.add('bh-pret');
  };
  const taille = new ResizeObserver(mesure);
  // La barre est refaite à chaque affichage : on suit la nouvelle, et la carte en train de sortir continue dedans
  function suit() {
    if (champ && champ.isConnected) return;
    const n = app.querySelector('.bh-ch'); if (!n) return;
    if (scene && champ && n.dataset.t === champ.dataset.t && !document.querySelector('#app > .srch-form')) n.replaceWith(champ);
    else { arrete(); if (champ) taille.unobserve(champ); champ = n; taille.observe(n); } // la place est mesurée juste avant l'affichage, sans calcul en plus au téléphone
  }

  /* ---------- 2. Les cartes ---------- */
  const born = x => Math.max(0, Math.min(1, x)), doux = x => { x = born(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
  const ressort = (t, k, w) => (t <= 0 ? 0 : 1 - Math.exp(-k * t) * Math.cos(w * t));
  const met = (e, x, y, r, la) => { e.style.visibility = la ? '' : 'hidden'; e.style.transform = `translate(${x}px,${y}px) rotate(${r}deg)`; };

  // Chaque sortie : fin (en secondes), garde = [début, fin] du moment où la carte est bien visible (la souris dessus l'y retient), pose(t, h, w)
  // t : le temps de la sortie ; h : 0 à 1, la souris est dessus ; w : le temps qui ne s'arrête jamais (vagues, flottement)
  const SORTIES = {
    haut: s => {
      const X = Math.min(s.bord + 64, s.W - 48), pied = 2.5;
      return { fin: 2.9, garde: [1.2, 2.3], pose(t, h) {
        const c = born(t / .34), chute = c * c, q = t - .34, part = doux((t - pied) / .3);
        const y = c < 1 ? mix(-60, 20, chute) : 20 + 7 * Math.exp(-6 * q) * Math.sin(16 * q), r = c < 1 ? mix(-14, 6, chute) : 6 + 9 * Math.exp(-4 * q) * Math.sin(13 * q);
        met(s.k, X, y + (80 - y) * part - 6 * Math.sin(Math.PI * born((t - pied + .2) / .25)), mix(r, 0, h), t > 0 && part < 1);
      } };
    },
    droite: s => ({ fin: 3.4, garde: [1.4, 2.7], pose(t, h) {
      const e = ressort(t, 6, 9), part = doux((t - 3) / .35), x = mix(mix(s.W + 50, s.W - 20, e), s.W - 40, h);
      met(s.k, mix(x, s.W + 60, part), mix(24, 18, h), mix(-24 + 5 * Math.sin(t * 4.5) * Math.exp(-t * .8), 0, h), t > 0 && part < 1);
    } }),
    requin: s => {
      const fin = Math.min(s.bord + 112, s.W - 48), F1 = fin - 60, N0 = .5, N1 = 2.8, SAUT = .6, P = 5.3, C = s.couleurs;
      s.fond.innerHTML = `<path fill="${C[0]}"/>`;
      s.devant.innerHTML = `<defs><linearGradient id="bh-eau" gradientUnits="userSpaceOnUse" x1="0" y1="28" x2="0" y2="46"><stop offset="0" stop-color="${C[1]}"/><stop offset="1" stop-color="${C[2]}"/></linearGradient></defs><path fill="url(#bh-eau)" stroke="${C[3]}" stroke-width="1.25"/><g fill="${C[4]}">${'<circle r="2" display="none"/>'.repeat(9)}</g>`;
      const v0 = s.fond.firstChild, v1 = s.devant.children[1], gouttes = [...s.devant.lastChild.children];
      return { fin: 6.5, garde: [3.9, 5], pose(t, h, w) {
        const eau = doux(t / .6) * (1 - .3 * doux((t - N1 - .4) / .5)) * (1 - doux((t - P - .5) / .6)), nv = H + 4 - 15 * eau;
        const k = born((t - N0) / (N1 - N0)), fx = mix(-45, F1, k < 1 ? k * (1.12 - .12 * k) : 1), J = born((t - N1) / SAUT), nage = t > N0 && t <= N1;
        const rond = t0 => { const u = t - t0; return u <= 0 ? null : x => 5 * Math.exp(-(((x - fin) / (16 + 60 * u)) ** 2)) * Math.cos(u * 9) * Math.exp(-u * 2.2); };
        const ronds = [rond(N1 + .5), rond(P + .2)].filter(Boolean);
        const haut = (x, ph) => nv - 1.8 * eau * Math.sin(x / 17 - w * 5 + ph) - .9 * eau * Math.sin(x / 9 + w * 3.4) - (nage ? 2.4 * eau * Math.exp(-(((x - fx - 8) / 16) ** 2)) : 0) - eau * ronds.reduce((a, f) => a + f(x), 0);
        const vague = (ph, o) => { let p = `M-6 ${H + 4}`; for (let x = -6; x <= s.W + 6; x += 4) p += `L${x} ${(haut(x, ph) - o).toFixed(2)}`; return p + `L${s.W + 6} ${H + 4}Z`; };
        v0.setAttribute('d', eau > 0 ? vague(2, 3) : ''); v1.setAttribute('d', eau > 0 ? vague(0, 0) : '');
        // Les lettres flottent, et se soulèvent quand la carte passe derrière elles
        s.lettres.forEach((e, i) => { const X = s.lx[i], f = nage ? eau * Math.exp(-(((X - fx - 4) / 26) ** 2)) : 0; e.style.transform = eau > 0 ? `translateY(${-9 * f - 1.2 * eau * Math.sin(X / 17 - w * 5)}px) rotate(${(X - fx) * -.22 * f}deg)` : ''; });
        if (J > 0) { // elle jaillit, se redresse, flotte bien droite, puis plonge
          const f = t - N1 - SAUT, part = doux((t - P) / .32), calme = born(f * 2);
          const y = mix(46, 20 + (f > 0 ? 1.6 * calme * Math.sin(w * 3.2) + 5 * Math.exp(-4 * f) * Math.sin(13 * f) : 0), doux(J * 1.5)) - 13 * Math.sin(Math.PI * J), r = mix(35, 5, doux(J * 1.35)) + 3 * Math.sin(w * 2.6) * calme;
          met(s.k, mix(F1, fin, J), y + (84 - y) * part - 5 * Math.sin(Math.PI * born((t - P + .2) / .25)), mix(r, 0, h), part < 1);
        } else met(s.k, fx, 46 + 1.5 * Math.sin(w * 7), 35 + 3 * Math.sin(w * 5), nage);
        gouttes.forEach((c, i) => {
          const saut = i < 4, u = t - (saut ? N1 + .1 : P + .16), la = u > 0 && u < .62; c.setAttribute('display', la ? '' : 'none'); if (!la) return;
          c.setAttribute('cx', (saut ? F1 + 8 : fin) + (saut ? (i - 1.5) * 17 : (i - 6) * 24) * u); c.setAttribute('cy', 32 - (70 + ((i * 37) % 5) * 13) * u + 190 * u * u);
        });
      } };
    },
  };
  const ORDRE = ['haut', 'droite', 'requin'];
  let scene = null, rang = 0, minuteur = 0, montrees = [];

  function arrete() {
    if (!scene) return;
    cancelAnimationFrame(scene.raf); scene.boite.remove(); scene.nom.remove();
    if (scene.texte) { scene.texte.textContent = scene.mot; scene.texte.style.cssText = ''; }
    scene = null;
  }
  const suite = ms => { clearTimeout(minuteur); minuteur = setTimeout(essaie, ms); };
  const ecrit = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
  const possible = () => LARGE.matches && !document.hidden && !calmMotion() && PKM && champ && champ.isConnected && champ.offsetWidth > 0
    && !app.dataset.apercu && !ecrit() && !document.querySelector('#app > .srch-form, dialog[open]');

  // Les mêmes cartes que « IR et SIR à saisir » de l'accueil : de vraies cartes, à petit prix, dans les langues choisies
  function tire() {
    const l = CARDS.filter(c => !c.x && PRESETS.petitprix.test(c) && !isHidden(c) && hasImg(c)); if (l.length < 10) return null;
    const n = l.filter(c => !montrees.includes(c.key)), c = (n.length ? n : l)[Math.floor(Math.random() * (n.length || l.length))];
    montrees = [...montrees.slice(-30), c.key]; return c;
  }

  function essaie() {
    suit();
    const c = !scene && possible() && tire(); if (!c) return suite(REESSAI);
    const boite = document.createElement('span'), vide = '<svg aria-hidden="true"></svg>';
    boite.className = 'bh-sc'; boite.setAttribute('aria-hidden', 'true');
    boite.innerHTML = `${vide}<a class="bh-k" href="#/carte/${encodeURIComponent(c.key)}" tabindex="-1" draggable="false" style="visibility:hidden">${imgNue(c, ' alt="" draggable="false"').replace('loading="lazy"', 'loading="eager"')}</a>${vide}`;
    const im = boite.querySelector('img'), ici = champ; if (!im) return suite(REESSAI);
    ici.appendChild(boite);
    // Rien ne bouge avant que l'image soit prête : on ne voit jamais de carte vide
    const abandon = () => { boite.remove(); suite(REESSAI); };
    im.decode().then(() => { if (ici === champ && ici.isConnected && !scene && possible()) lance(c, boite); else abandon(); }, abandon);
  }

  // Chaque lettre dans son propre morceau, exactement où elle était : à la suite l'une de l'autre, elles perdaient les écarts réglés
  // par la police et le texte se décalait (28/12/2026, Jérémie)
  function separe(texte) {
    const n = texte.firstChild, x0 = texte.getBoundingClientRect(), g = document.createRange(), l = []; let i = 0;
    for (const c of n.data) { g.setStart(n, i); g.setEnd(n, i += c.length); l.push([c, g.getBoundingClientRect().left - x0.left]); }
    texte.style.width = x0.width + 'px'; texte.innerHTML = l.map(([c, x]) => `<i style="left:${x}px">${esc(c)}</i>`).join('');
    return [...texte.children];
  }

  function lance(c, boite) {
    const texte = champ.querySelector('.bh-lg'), mot = texte.textContent, r0 = champ.getBoundingClientRect(), W = r0.width;
    const bord = texte.getBoundingClientRect().right - r0.left; if (W - bord < 120) { boite.remove(); return suite(SUIVANTE); } // pas la place à côté du texte
    const nom = document.createElement('span'); nom.className = 'bh-nom'; nom.innerHTML = `<b>${esc(cardName(c))}</b>${eurC(price(c))}`; texte.after(nom);
    const [fond, k, devant] = boite.children, genre = ORDRE[rang++ % ORDRE.length], lettres = genre === 'requin' ? separe(texte) : []; // ailleurs, le texte ne bouge pas
    const nuit = racine.dataset.theme === 'dark';
    const s = scene = { boite, nom, texte, mot, k, fond, devant, lettres, W, bord, lx: lettres.map(e => { const r = e.getBoundingClientRect(); return r.left + r.width / 2 - r0.left; }),
      couleurs: nuit ? ['#1c4358', '#2f7fa3', '#1b4c69', '#a9dcef', '#d5eef7'] : ['#d3e8f1', '#a5d3e8', '#7dbbd8', '#ffffff', '#7dbbd8'], raf: 0 };
    const a = SORTIES[genre](s); let t = 0, w = 0, h = 0, dessus = false, avant = 0;
    k.addEventListener('pointerenter', () => { dessus = true; }); k.addEventListener('pointerleave', () => { dessus = false; });
    k.addEventListener('click', () => { dessus = false; t = Math.max(t, a.garde[1]); }); // la fiche s'ouvre, la carte replonge
    const pas = now => {
      if (scene !== s) return;
      if (!champ.isConnected) suit();
      if (scene !== s) return suite(SUIVANTE);
      if (!champ.isConnected || !LARGE.matches) { arrete(); return suite(REESSAI); }
      const dt = avant ? Math.min(.05, (now - avant) / 1000) : 0; avant = now; w += dt;
      const tenue = dessus && t >= a.garde[0] - .6 && t <= a.garde[1] || h > 0 && !dessus && t <= a.garde[1] && t >= a.garde[1] - .02;
      t = tenue ? Math.max(t, Math.min(t + dt, a.garde[1])) : t + dt;
      const vise = dessus && t <= a.garde[1] ? 1 : 0; h = vise ? Math.min(1, h + dt / .28) : Math.max(0, h - dt / .28);
      k.classList.toggle('vu', dessus && t <= a.garde[1]);
      const d = doux(h); a.pose(t, d, w);
      texte.style.transform = d ? `translateY(${-34 * d}px)` : ''; texte.style.clipPath = d ? `inset(${34 * d - 4}px -9px -9px -9px)` : '';
      nom.style.visibility = d > .02 ? 'visible' : 'hidden'; nom.style.transform = `translateY(${24 * (1 - d)}px)`; nom.style.clipPath = `inset(0 0 ${24 * (1 - d)}px 0)`;
      nom.style.maxWidth = (bord - 46 + 40) + 'px';
      if (t >= a.fin && !h) { arrete(); return suite(SUIVANTE); }
      s.raf = requestAnimationFrame(pas);
    };
    s.raf = requestAnimationFrame(pas);
  }

  new MutationObserver(suit).observe(app, { childList: true });
  document.addEventListener('focusin', () => { if (scene && ecrit()) { arrete(); suite(SUIVANTE); } });
  addEventListener('resize', () => { if (scene) { arrete(); suite(SUIVANTE); } mesure(); });
  suit(); suite(PREMIERE);
})();
