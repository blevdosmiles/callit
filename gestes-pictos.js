// Les pictos jouent quand on les touche (01/01/2027, « des animations sympa sur tout », gestes choisis un par un, 15 refaits selon ses mots).
// Un geste par picto : il part dès que le doigt se pose, reste dans la case du picto et revient au dessin de départ. Le bouton ne change jamais
// de taille, l'écran ne clignote pas. Aucun écran n'a rien à faire : le picto est reconnu à son dessin, où qu'il soit.
// Ajouter un geste : une ligne dans GESTES (le dessin découpé en morceaux, puis ce qu'il fait). Le même picto dessiné autrement : VARIANTES.
// Un picto absent d'ici reste immobile. data-sans-geste sur un bouton le coupe (il a déjà son animation).
(() => {
  const PX = 1.25; // les gestes sont réglés pour un picto de 30 px, le dessin en fait 24
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  let CASE, ANIMS = [];

  /* ---------- Le moteur : T(cible, étapes, { d durée, w attente, o origine, e courbe }). Cible '' = tout le picto, '1,3' = ses morceaux 1 et 3.
     Une étape : x/y déplacement, r rotation, s/sx/sy taille, k biais, o opacité. v: l'origine o est un point du dessin (24 × 24). ---------- */
  const etape = (t, k) => { const im = {}, tf = []; for (const [, c, v] of t.matchAll(/(sx|sy|[xyrsok])(-?[\d.]+)/g)) {
    if (c === 'o') im.opacity = +v; else tf.push(c === 'x' ? `translateX(${v / k}px)` : c === 'y' ? `translateY(${v / k}px)` : c === 'r' ? `rotate(${v}deg)` : c === 'k' ? `skewY(${v}deg)` : `scale${c.slice(1).toUpperCase()}(${v})`); }
    im.transform = tf.join(' ') || 'none'; return im; };
  const cibles = c => c.nodeType ? [c] : c === '' ? [CASE.g] : String(c).split(',').map(n => CASE.morceaux[n - 1]).filter(Boolean);
  const joue = (el, k, o) => { const a = el.animate(k, { easing: 'ease-in-out', ...o }); ANIMS.push(a); return a; };
  const F = (c, et, { d = 450, w = 0, o, v, e = 'ease-in-out', f = 'backwards' } = {}) => cibles(c).forEach(el => { if (v) el.style.transformBox = 'view-box'; if (o) el.style.transformOrigin = o; joue(el, et.map(t => ({ ...etape(t, c === '' ? PX : 1), easing: e })), { duration: d, delay: w, easing: 'linear', fill: f }); });
  // morceaux ajoutés le temps du geste (une page, une carte, un filet de peinture) : ils partent avec lui. dessous : derrière le dessin
  const PLUS = (h, dessous) => { const l = [...dessin(h).children]; for (const e of l) { e.style.transformBox = 'fill-box'; e.style.transformOrigin = 'center'; } dessous ? CASE.g.prepend(...l) : CASE.g.append(...l); return l; };
  /* Ce qui s'ouvre ou passe devant (01/01/2027 : « ce qu'on peut voir ou pas dans la perspective »). Chaque image est calculée : la pièce tourne
     autour de sa charnière, ce qui s'approche grandit, et ce qui est derrière est vraiment caché, quel que soit le fond du bouton.
     SCENE(durée, u => …) : u va de 0 à 1. CACHE(pièces, dessin) : ne montre les pièces que là où le dessin ne passe pas devant. */
  const SCENE = (d, pas) => { const a = joue(CASE.g, [{ opacity: 1 }, { opacity: 1 }], { duration: d }), c = CASE; c.pas = () => pas(Math.min(1, (a.currentTime || 0) / d)); c.pas(); };
  let NC = 0;
  const CACHE = els => { const id = 'gp-c' + ++NC, [m] = PLUS(`<mask id="${id}" maskUnits="userSpaceOnUse" x="-30" y="-30" width="84" height="84"><path d="M-30-30h84v84h-84z" fill="#fff" stroke="none"/><path fill="#000" stroke="#000"/></mask>`, true), g = dessin(''); els[0].before(g); g.append(...els); g.setAttribute('mask', `url(#${id})`); return m.lastChild; };
  const TRACE = d => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); const l = e.getTotalLength(), n = Math.ceil(l / .7); return Array.from({ length: n + 1 }, (_, i) => { const q = e.getPointAtLength(l * i / n); return [q.x, q.y]; }); };
  const LIGNE = l => 'M' + l.map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('L');
  const doux = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), ouvre = (u, a = .4, b = .62) => u < a ? doux(u / a) : u < b ? 1 : 1 - doux((u - b) / (1 - b)); // s'ouvre, reste, se referme
  // une pièce plate qui tourne de angle degrés autour de la droite qui passe par x, y avec la pente a
  const TOURNER = (l, { x, y = 12, a = 90 }, angle) => { const A = a * Math.PI / 180, t = angle * Math.PI / 180, ux = Math.cos(A), uy = Math.sin(A); return l.map(([px, py]) => { const s = (px - x) * ux + (py - y) * uy, n = -(px - x) * uy + (py - y) * ux, z = Math.abs(n) * Math.sin(t), k = 46 / (46 - z), qx = x + s * ux - n * Math.cos(t) * uy, qy = y + s * uy + n * Math.cos(t) * ux; return [12 + (qx - 12) * k, 12 + (qy - 12) * k]; }); };
  // pièce : son contour ; face : ce qui est dessiné dessus ; revers : au dos ; dedans : ce qu'on découvre dessous ; reste : les morceaux qui ne bougent pas
  const OUVRE = ({ piece, face = [], revers = [], dedans = '', reste = [], axe, angle = 150, d = 1000, glisse = 0, taille = 1, trait }) => { const g = CASE.g, garde = reste.map(n => CASE.morceaux[n - 1]), fond = [...dessin(dedans).children, ...garde]; g.replaceChildren(...fond);
    const cache = CACHE(fond), mk = n => { const e = PLUS('<path/>')[0]; if (n) e.setAttribute('stroke-width', n); return e; }, C = mk(), L = [...face.map(f => [TRACE(f), mk(), 0]), ...revers.map(f => [TRACE(f), mk(trait), 1])], P0 = TRACE(piece);
    SCENE(d, u => { const o = ouvre(u), t = angle * o, q = LIGNE(TOURNER(P0, axe, t)) + 'z'; C.setAttribute('d', q); cache.setAttribute('d', q); for (const [l, e, dos] of L) { e.style.display = (t > 90) == !!dos ? '' : 'none'; e.setAttribute('d', LIGNE(TOURNER(l, axe, t))); }
      g.setAttribute('transform', `translate(${12 + glisse * o} 12) scale(${1 - (1 - taille) * o}) translate(-12 -12)`); }); };
  const T = (c, et, o) => F(c, ['', ...et, ''], o);
  const TOUR = (c, fin, o) => F(c, ['', fin], { e: 'cubic-bezier(.3,0,.2,1)', ...o }); // finit au départ sans revenir en arrière
  const D = (c, { d = 450, w = 0 } = {}) => cibles(c).forEach(el => { el.setAttribute('pathLength', 1); joue(el, [{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: d, delay: w, fill: 'backwards', easing: 'ease-out' }); }); // le trait se redessine
  const P = (c, { d = 500, w = 0 } = {}) => cibles(c).forEach(el => joue(el, [{ fill: 'transparent' }, { fill: 'currentColor', offset: .25 }, { fill: 'currentColor', offset: .65 }, { fill: 'transparent' }], { duration: d, delay: w })); // se remplit puis se vide
  const S = (c, x, y, { d = 420, w = 0 } = {}) => cibles(c).forEach(el => joue(el, [{ transform: 'none', easing: 'ease-in' }, { transform: `translate(${x / PX}px,${y / PX}px)`, offset: .45 }, { transform: `translate(${-x / PX}px,${-y / PX}px)`, offset: .4501, easing: 'ease-out' }, { transform: 'none' }], { duration: d, delay: w })); // sort d'un côté, rentre de l'autre
  // ce qui s'ajoute au dessin (éclair, onde, photo qui sort) : sur un calque posé juste sur la case, qui coupe ce qui dépasse
  const ajoute = (css, k, o) => { const e = document.createElement('i'); e.style.cssText = 'position:absolute;pointer-events:none;' + css; calque().append(e); joue(e, k, { fill: 'both', ...o }); return e; };
  const calque = () => { if (CASE.calque) return CASE.calque; const s = CASE.svg, r = s.getBoundingClientRect(), b = CASE.case ? 0 : 6, c = document.createElement('span'); c.setAttribute('aria-hidden', 'true');
    c.style.cssText = `position:fixed;z-index:2147483000;pointer-events:none;overflow:hidden;left:${r.left - b}px;top:${r.top - b}px;width:${r.width + 2 * b}px;height:${r.height + 2 * b}px;border-radius:${CASE.case ? getComputedStyle(s).borderRadius : '9px'};color:${getComputedStyle(s).color}`;
    (CASE.hote.closest('dialog, [popover]') || document.body).append(c); return CASE.calque = c; };
  const FLASH = (x = 50, y = 50, { w = 60, d = 420 } = {}) => ajoute(`inset:0;background:radial-gradient(circle at ${x}% ${y}%,#fff 0 20%,rgba(255,255,255,.8) 42%,rgba(255,255,255,0) 85%)`, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.3)', offset: .18 }, { opacity: .85, offset: .35 }, { opacity: 0, transform: 'scale(1.6)' }], { duration: d, delay: w, easing: 'linear' });
  const ONDE = (x = 50, y = 50, { w = 0, d = 500 } = {}) => ajoute(`left:${x}%;top:${y}%;width:24px;height:24px;margin:-12px;border-radius:50%;border:1.5px solid currentColor`, [{ transform: 'scale(.15)', opacity: .9 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: d, delay: w, easing: 'ease-out' });
  const ECLATS = (n = 6, x = 50, y = 50, { w = 80, d = 420, r = 14 } = {}) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + .4; ajoute(`left:${x}%;top:${y}%;width:3px;height:3px;margin:-1.5px;border-radius:50%;background:currentColor`, [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) scale(.3)`, opacity: 0 }], { duration: d, delay: w, easing: 'ease-out' }); } };

  // l'éclair d'un appareil photo : une petite étoile blanche, discrète, avec un fin contour pour se voir aussi sur une case claire
  const ETOILE = (x, y, { w = 0, d = 300, t = 10 } = {}) => { ajoute(`left:${x}%;top:${y}%;width:${t}px;height:${t}px;margin:-${t / 2}px`, [{ transform: 'scale(0) rotate(-30deg)', opacity: .7, easing: 'cubic-bezier(.2,.9,.3,1)' }, { transform: 'scale(1) rotate(0deg)', opacity: .7, offset: .35 }, { transform: 'scale(.85) rotate(12deg)', opacity: .7, offset: .6, easing: 'ease-in' }, { transform: 'scale(0) rotate(45deg)', opacity: .7 }], { duration: d, delay: w, easing: 'linear' })
    .innerHTML = '<svg viewBox="-2 -2 28 28" width="100%" height="100%" style="display:block;overflow:visible"><path d="M12 0C12.9 7.6 16.4 11.1 24 12C16.4 12.9 12.9 16.4 12 24C11.1 16.4 7.6 12.9 0 12C7.6 11.1 11.1 7.6 12 0z" fill="#fff" stroke="' + contour() + '" stroke-width="2" stroke-linejoin="round"/></svg>'; };
  // picto foncé : contour de sa couleur ; picto clair : contour de la couleur de sa case, qui détache l'étoile de l'appareil
  const contour = plein => { const c = getComputedStyle(CASE.svg).color, clair = (c.match(/[\d.]+/g) || []).slice(0, 3).every(v => v > (c.startsWith('rgb') ? 200 : .78)); if (!clair && !plein) return c;
    for (let e = CASE.svg; e && e !== document.body; e = e.parentElement) { const f = getComputedStyle(e).backgroundColor; if (/^(rgb\(|color\([^/]*\)$)/.test(f)) return f; if (getComputedStyle(e).backgroundImage !== 'none') break; } return clair ? '#1b1a24' : '#fff'; };

  /* ---------- Les gestes ---------- */
  const GESTES = {
    // Accueil : la porte s’ouvre
    home: ['<path d="M4 11l8-7 8 7"/><path d="M4 11v9h5M20 11v9h-5"/><path d="M9 20v-6h6v6"/>', () => T('3', ['sx.15', 'sx.15'], { o: '0% 50%', d: 550 })],
    // Recherche : elle cherche
    search: ['<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', () => T('', ['x-3 y-1', 'y-4', 'x3'], { d: 600 })],
    // Social : ils se saluent
    social: ['<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.6 3.5-5.5 6.5-5.5s5.5 1.9 6.5 5.5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4"/><path d="M18 14.8c1.8.8 3 2.5 3.5 5.2"/>', () => { T('1', ['y-3'], { d: 350 }); T('3', ['y-3'], { d: 350, w: 150 }); }],
    // Menu ☰ : les traits s’écartent
    menu: ['<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>', () => { T('1', ['y-2.5'], { d: 380 }); T('3', ['y2.5'], { d: 380 }); }],
    // Retour : elle recule
    back: ['<path d="M15 18l-6-6 6-6"/>', () => T('', ['x-5', 'x1'], { d: 380 })],
    // Mon profil : il dit oui
    user: ['<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>', () => T('1', ['y2.5', 'y-1', 'y1.5'], { d: 500 })],
    // Réglages : un cran
    gear: ['<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>', () => TOUR('2', 'r45', { d: 400, e: 'cubic-bezier(.3,1.7,.5,1)' })],
    // Fermer ✕ : les traits se ferment
    close: ['<path d="M6 6l12 12"/><path d="M18 6L6 18"/>', () => { T('1', ['r45', 'r45'], { d: 500 }); T('2', ['r-45', 'r-45'], { d: 500 }); }],
    // Appareil photo : l’étoile du flash, puis la photo sort
    camera: ['<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', () => { ETOILE(64, 30); T('', ['y-3', 'y-3'], { d: 560, w: 160 }); ajoute('left:50%;top:60%;width:10px;height:8px;margin-left:-5px;background:currentColor;border-radius:1.5px', [{ transform: 'translateY(-4px)', opacity: 0 }, { transform: 'translateY(4px)', opacity: 1, offset: .5 }, { transform: 'translateY(18px)', opacity: 1 }], { duration: 560, delay: 160 }); }],
    // Galerie : il se dessine
    image: ['<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M4 17l5-5 4 4 3-3 4 4"/>', () => D('2', { d: 550 })],
    // Ajouter + : il devient ✓
    plus: ['<path d="M12 5v14"/><path d="M5 12h14"/>', () => { const s = CASE.g; T('1,2', ['r90 s0', 's0 r90', 's0 r90'], { d: 900 }); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5'); p.setAttribute('pathLength', 1); s.append(p); joue(p, [{ strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0 }, { strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 1, offset: .2 }, { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1, offset: .5 }, { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1, offset: .8 }, { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 0 }], { duration: 900, fill: 'both' }).finished.then(() => p.remove(), () => p.remove()); }],
    // Partager : elle prend son élan
    // Liste de cadeaux : le couvercle se soulève
    cadeau: ['<path d="M3 7.5h18V11H3zM12 7.5C10 7.5 7 6.5 7.5 4.4 8 2.5 11 3 12 7.5zM12 7.5c2 0 5-1 4.5-3.1C16 2.5 13 3 12 7.5z"/><path d="M4.5 11v8.5A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5V11M12 11v10"/>', () => T('1', ['y-4', 'y-4', 'y0'], { d: 500 })],
    share: ['<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>', () => { T('1', ['y3', 'y-4', 'y0'], { d: 450 }); T('2', ['sy.85'], { d: 300, o: '50% 100%' }); }],
    // Mesurer : elle se redresse
    ruler: ['<path d="M3 17L17 3l4 4L7 21z"/><path d="M7.5 12.5l2 2"/><path d="M10.5 9.5l1.5 1.5"/><path d="M13.5 6.5l2 2"/>', () => T('', ['r45', 'r45'], { d: 600 })],
    // Me prévenir : le battant tape
    bell: ['<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>', () => T('2', ['x-4', 'x4', 'x-3'], { d: 480 })],
    // C’est fait ✓ : il se trace
    check: ['<path d="M5 12.5l4.5 4.5L19 7"/>', () => D('1', { d: 380 })],
    // Télécharger : elle rebondit
    download: ['<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>', () => T('1', ['y-5', 'y2', 'y-2'], { d: 520 })],
    // Importer : elle rebondit
    upload: ['<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 19h16"/>', () => T('1', ['y4', 'y-3', 'y1'], { d: 500 })],
    // Supprimer : le couvercle s’ouvre
    bin: ['<path d="M4 7h16M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>', () => T('1', ['r-28 y-2', 'r-28 y-2'], { o: '0% 100%', d: 560 })],
    // Lien : les maillons s’accrochent
    link: ['<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4L12 18.4"/>', () => { T('1', ['x4 y-4', 'x-1 y1'], { d: 480 }); T('2', ['x-4 y4', 'x1 y-1'], { d: 480 }); }],
    // Ouvrir ailleurs ↗ : elle pousse
    out: ['<path d="M7 17L17 7"/><path d="M9 7h8v8"/>', () => T('', ['x-2 y2', 'x3 y-3'], { d: 420 })],
    // Déplier ⌄ : il plonge
    chevron: ['<path d="M6 9l6 6 6-6"/>', () => T('', ['y4', 'y-1'], { d: 380 })],
    // Ouvrir › : il avance
    next: ['<path d="M9 6l6 6-6 6"/>', () => T('', ['x5', 'x-1'], { d: 380 })],
    // Actualiser : un tour
    refresh: ['<path d="M20 11a8 8 0 0 0-14.3-4L4 9"/><path d="M4 4v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4L20 15"/><path d="M20 20v-5h-5"/>', () => TOUR('', 'r360', { d: 600 })],
    // Échanger : elles se croisent
    swap: ['<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>', () => { T('1', ['y8', 'y8'], { d: 560 }); T('2', ['y-8', 'y-8'], { d: 560 }); }],
    // Voir : il regarde autour
    eye: ['<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', () => T('2', ['x-3.5', 'x3.5'], { d: 620 })],
    // Cacher : le trait barre
    hide: ['<path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c5 0 8.5 4 9.5 7-.4 1.2-1.2 2.6-2.4 3.8M6.2 6.9C4.2 8.2 3 10.3 2.5 12c1 3 4.5 7 9.5 7a9.6 9.6 0 0 0 4.6-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/>', () => D('3', { d: 350 })],
    // Agrandir : elle s’approche
    zoomin: ['<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/><path d="M11 8v6M8 11h6"/>', () => T('', ['s1.3'], { d: 450 })],
    // Réduire : elle s’éloigne
    zoomout: ['<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/><path d="M8 11h6"/>', () => T('', ['s.7'], { d: 450 })],
    // Recadrer : les bords se resserrent
    crop: ['<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>', () => { T('1', ['x2.5 y-2.5'], { d: 480 }); T('2', ['x-2.5 y2.5'], { d: 480 }); }],
    // Tourner la photo : la carte pivote
    pivot: ['<rect x="3" y="10" width="9" height="12" rx="1.5"/><path d="M9 4h5a6 6 0 0 1 6 6v5M16.5 12l3.5 3.5 3.5-3.5"/>', () => T('1', ['r90 x-1', 'r90 x-1'], { d: 620 })],
    // Lampe du téléphone : il claque
    bolt: ['<path d="M13.5 2L5 13.5h5.5L9.5 22 19 10h-6z"/>', () => { P('1', { d: 320 }); FLASH(50, 50, { w: 0, d: 380 }); }],
    // Cadenas : il se verrouille
    lock: ['<path d="M8 11V8a4 4 0 0 1 8 0v3"/><rect x="5" y="11" width="14" height="10" rx="2"/>', () => T('1', ['y-4', 'y-4', 'y.5'], { d: 480 })],
    // Indices de prix : la courbe se trace
    chart: ['<path d="M3 19l6-6 4 3 8-9"/>', () => D('1', { d: 600 })],
    // Vérifier une annonce : il tape
    gavel: ['<path d="M14 4l6 6M11 7l6 6M12.5 5.5l-5 5 6 6 5-5M10.5 13.5L4 20"/><path d="M13 21h8"/>', () => { T('1', ['r22', 'r-14', 'r3'], { o: '0% 100%', d: 480 }); T('2', ['y1.5'], { w: 260, d: 180 }); }],
    // Illustrateurs : les couleurs sautent
    painting: ['<rect x="2.5" y="3.5" width="19" height="17" rx="3" fill="#fff" stroke="#16161a" stroke-width="1.6"/><rect x="5" y="6" width="7.5" height="6.5" rx="1.2" fill="#0a7a44" stroke="none"/><rect x="13.5" y="6" width="5.5" height="4" rx="1.2" fill="#d9a23a" stroke="none"/><rect x="13.5" y="11" width="5.5" height="7" rx="1.2" fill="#b4232a" stroke="none"/><rect x="5" y="13.5" width="7.5" height="4.5" rx="1.2" fill="#3b6fb6" stroke="none"/>', () => ['2', '3', '4', '5'].forEach((n, i) => T(n, ['s.6'], { w: i * 70, d: 280 }))],
    // Sorties : le bandeau descend
    calendar: ['<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17"/><path d="M8 3v4M16 3v4"/>', () => T('2', ['y8', 'y8'], { d: 560 })],
    // Quiz : on le lance
    quiz: ['<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5"/><path d="M10 2.5h4"/><path d="M18.5 6l1.5-1.5"/>', () => { T('3', ['y2.5'], { d: 220 }); TOUR('2', 'r360', { o: '50% 100%', d: 480, w: 140 }); }],
    // Le matériel : elle sort un peu
    sleeve: ['<path d="M5 3v16.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V3"/><rect x="8.5" y="6" width="7" height="11" rx="1"/>', () => T('2', ['y-6', 'y1'], { d: 460 })],
    // Lives : en direct
    tv: ['<path d="M8 2.5l4 3.5 4-3.5"/><rect x="3.5" y="6" width="17" height="13" rx="2.5"/><circle cx="12" cy="12.5" r="2.2" fill="currentColor" stroke="none"/>', () => { T('3', ['s1.6', 's.8'], { d: 500 }); ONDE(50, 52); }],
    // Pourquoi c’est gratuit : il s’ouvre
    gift: ['<path d="M20 12v8H4v-8M12 20v-8"/><path d="M2 7h20v5H2zM12 12V7M12 7H8a2 2 0 1 1 0-4c3 0 4 4 4 4zM12 7h4a2 2 0 1 0 0-4c-3 0-4 4-4 4z"/>', () => { T('2', ['y-4 r-9', 'y-4 r-9'], { o: '0% 100%', d: 600 }); ECLATS(7, 50, 48, { w: 140 }); }],
    // Nous écrire : elle parle
    bubble: ['<path d="M20.5 11.5a7.5 7.5 0 0 1-7.5 7.5H4l1.9-3.2A7.5 7.5 0 1 1 20.5 11.5z"/><path d="M9.5 11.5h7"/><path d="M9.5 14.5h4"/>', () => T('', ['s1.08 r-4', 's.97', 's1.06 r3'], { o: '20% 90%', d: 520 })],
    // Devenir testeur : il vibre
    phone: ['<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>', () => T('', ['r-9', 'r9', 'r-7', 'r6', 'r-3'], { d: 480 })],
    // Mes analyses : le ✓ se trace
    analyse: ['<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M9 12.5l2 2 4-4.5"/>', () => D('2', { d: 420 })],
    // Mes préférés : elle fait un tour
    star: ['<path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z"/>', () => TOUR('', 'r144', { d: 520, e: 'cubic-bezier(.3,1.3,.5,1)' })],
    // Un scellé : elle brille
    booster: ['<path d="M3 9.5l9 4 9-4v8.5l-9 4-9-4z"/><path d="M3 9.5l9-4 9 4M12 13.5V22"/><path d="M5 2.5l1 1.6M12 1.5v2M19 2.5l-1 1.6"/>', () => T('3', ['y-2 s1.25', 'y1 s.7'], { d: 520 })],
    // Thème : elle se remplit
    moon: ['<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', () => P('1', { d: 600 })],
    // Langue de l’appli : elle parle
    talk: ['<path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4z"/><path d="M8.5 10.5h7"/>', () => T('2', ['sx.3', 'sx1.2', 'sx.5'], { d: 600 })],
    // Pays et boutiques : il signale
    pin: ['<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>', () => { ONDE(50, 42); T('2', ['s1.5'], { d: 480 }); }],
    // Devise : elle roule
    coin: ['<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2a3.2 3.2 0 1 0 0 5.6M8 11h5M8 13.2h5"/>', () => TOUR('', 'r360', { d: 620 })],
    // Langues des cartes : elles changent de place
    langs: ['<path d="M10 18H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1"/><rect x="10" y="7" width="11" height="13" rx="2"/>', () => { const R = (x, y, w, h) => `M${x + 2} ${y}h${w - 4}a2 2 0 0 1 2 2v${h - 4}a2 2 0 0 1-2 2h${4 - w}a2 2 0 0 1-2-2v${4 - h}a2 2 0 0 1 2-2z`, L = [3.5, 5.7, -5.7, 3.5]; CASE.g.replaceChildren();
      const [a] = PLUS('<path/>'), [b] = PLUS('<path/>'), ca = CACHE([a]), cb = CACHE([b]); // elles s'écartent avant de changer d'ordre : aucune ne traverse l'autre
      SCENE(900, u => { const k = u < .2 ? 0 : u < .6 ? 1 : 2, v = doux((u - [0, .2, .6][k]) / [.2, .4, .4][k]), x = L[k] + (L[k + 1] - L[k]) * v, y = x * .357, A = R(6.5 - x, 5.25 - y, 11, 14), B = R(6.5 + x, 5.75 + y, 11, 13);
        a.setAttribute('d', A); b.setAttribute('d', B); ca.setAttribute('d', k === 1 ? '' : B); cb.setAttribute('d', k === 1 ? A : ''); }); }],
    // Noms des cartes : il s’écrit
    name: ['<path d="M4 20l5.5-15h1L16 20"/><path d="M6.2 14.5h7.6"/><path d="M17.5 9.5h3M19 8v3"/>', () => { D('1', { d: 420 }); D('2', { d: 200, w: 320 }); }],
    // Protection : il se dessine
    shield: ['<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>', () => { D('1', { d: 480 }); D('2', { d: 260, w: 380 }); }],
    // Plusieurs cartes : elles s’éventent
    deck: ['<path d="M8 3h10a2 2 0 0 1 2 2v13"/><rect x="3" y="6" width="12" height="15" rx="2"/>', () => { T('1', ['x1 r10'], { o: '50% 100%', d: 480 }); T('2', ['x-1 r-9'], { o: '50% 100%', d: 480 }); }],
    // Cadre, classeurs : il se balance
    frame: ['<path d="M9 4.5l3-2.5 3 2.5"/><rect x="4.5" y="4.5" width="15" height="17.5" rx="1.5"/><rect x="8" y="8" width="8" height="10.5" rx="1"/>', () => T('', ['r-11', 'r8', 'r-4'], { o: '50% 8%', d: 640 })],
    // Outils : une vague
    tools: ['<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>', () => ['1', '2', '4', '3'].forEach((n, i) => T(n, ['s.55'], { w: i * 70, d: 300 }))],
    // Centrage : le cadre se resserre
    centrage: ['<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><rect x="8" y="7.5" width="8" height="9" rx="1"/>', () => { T('1', ['s1.1']); T('2', ['s.8']); }],
    // Lampe sur le côté : elle s’allume
    lamp: ['<path d="M4 21h8"/><path d="M8 21l2.6-7.2 4.4-3.3"/><path d="M13.2 6.4l3.6-2.9 3.9 4.9-3.6 2.9z"/><path d="M19.6 12.6l1.1 1.5M17.4 13.9l.5 1.8M21.7 10.4l1.7.5"/>', () => { F('4', ['o0', 'o1 s1.3', 'o.3', 'o1'], { d: 560 }); P('3'); }],
    // Attention : il se secoue
    warn: ['<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4"/><path d="M12 17v.1"/>', () => T('', ['r-8', 'r8', 'r-5', 'r3'], { o: '50% 100%', d: 460 })],
    // ETB : elle s’ouvre
    se: ['<path d="M4 9V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2z"/><path d="M4 9h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M10 9v4h4V9"/>', () => T('1', ['y-4 r-6', 'y-4 r-6'], { o: '0% 100%', d: 600 })],
    // Coffrets : le ruban se noue
    sc: ['<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M9 6v14"/>', () => { D('2', { d: 340 }); D('3', { d: 340, w: 220 }); }],
    // Tins : le couvercle saute
    st: ['<path d="M4 10V9a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v1zM9 3h6"/><path d="M4 10h16v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/>', () => T('1', ['y-5', 'y0', 'y-2'], { d: 560 })],
    // Decks : il s’écarte
    sk: ['<path d="M4 7v11"/><path d="M20 7v11"/><rect x="6" y="4" width="12" height="16" rx="2"/>', () => { T('1', ['x-2']); T('2', ['x2']); }],
    // Commenter : elle se dessine
    comment: ['<path d="M4 5h16v11H9l-5 4z"/>', () => D('1', { d: 520 })],
    // Envoyer : il prend son élan
    send: ['<path d="M21 3L3 10.5l7 3.5 3.5 7z"/><path d="M21 3L10 14"/>', () => T('', ['x-4 y4', 'x3 y-3'], { d: 460 })],
    // Envoyer → : elle pousse
    arrow: ['<path d="M5 12h14M13 6l6 6-6 6"/>', () => T('', ['x-2', 'x4'], { d: 400 })],
    // Abonnés : ils se saluent
    friends: ['<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3 3-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><circle cx="16.5" cy="10" r="2.6"/><path d="M14.6 15c2.6-.4 5 .9 5.9 4"/>', () => { T('1', ['y-3'], { d: 340 }); T('3', ['y-3'], { d: 340, w: 150 }); }],
    // Heure : les aiguilles tournent
    clock: ['<circle cx="12" cy="12" r="9"/><path d="M12 12l3 2"/><path d="M12 7v5"/>', () => { TOUR('3', 'r360', { o: '50% 100%', d: 620 }); T('2', ['r40'], { o: '0% 0%', d: 620 }); }],
    // Lives à venir : il annonce
    horn: ['<path d="M3 10v4l11 4V6L3 10z"/><path d="M6.5 15.3V18A1.5 1.5 0 0 0 8 19.5h1a1.5 1.5 0 0 0 1.5-1.5v-1.2"/><path d="M18 9.5a4 4 0 0 1 0 5"/>', () => { T('1,2', ['r-7', 'r3'], { d: 460 }); T('3', ['x3 s1.4', 's.8'], { d: 460 }); }],
    // E-mail : elle s’ouvre
    mail: ['<path d="M3.5 7l8.5 6 8.5-6"/><rect x="3" y="5" width="18" height="14" rx="2"/>', () => OUVRE({ piece: 'M3.5 5v2l8.5 6 8.5-6V5z', reste: [2], dedans: '<path d="M7.5 8h9M9.5 10.5h5" stroke-width="1.5"/>', axe: { x: 12, y: 5, a: 0 }, angle: 165, d: 900 })],
    // Livraison : il démarre
    truck: ['<path d="M4.5 17H2V6h12v11H8.5M14 10h4.5l3.5 3.5V17h-2.5M15.5 17H14"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/>', () => S('', 32, 0, { d: 620 })],
    // Sport : il roule
    ball: ['<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l3.6 2.6-1.4 4.2H9.8l-1.4-4.2z"/><path d="M12 3.5v4M15.6 10.1l3.9-1.3M14.2 14.3l2.4 3.3M9.8 14.3l-2.4 3.3M8.4 10.1L4.5 8.8"/>', () => TOUR('', 'r360', { d: 620 })],
    // Gomme : le trait s’efface
    eraser: ['<path d="M4.5 15.5l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H7z"/><path d="M8 20h12"/>', () => { T('1', ['x5'], { d: 520 }); T('2', ['sx0'], { o: '100% 50%', d: 520 }); }],
    // Annuler : il revient
    undo: ['<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', () => T('', ['r-40', 'r6'], { d: 460 })],
    // Ma collection : le classeur s'ouvre, on voit ses pochettes
    coll: ['<path d="M8.5 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h2"/><path d="M8.5 2.5v19"/><path d="M4.5 7h2M4.5 12h2M4.5 17h2" stroke-width="1.6"/><g><path d="M8.5 2.5h9a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-9"/><rect x="11.3" y="7" width="5.4" height="7.5" rx=".8"/></g>',
      () => OUVRE({ piece: 'M6.5 2.5h11a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2', face: ['M8.5 2.5v19', 'M4.5 7h2', 'M4.5 12h2', 'M4.5 17h2', 'M11.3 7h5.4v7.5h-5.4z'], revers: ['M8 6h8v5H8z', 'M8 13.5h8v5H8z'], trait: 1.3,
        dedans: '<path d="M6.5 2.5h11a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2"/><path d="M8.2 5.4h3.6v5.2H8.2zM13.6 5.4h3.6v5.2h-3.6zM8.2 13.4h3.6v5.2H8.2zM13.6 13.4h3.6v5.2h-3.6z" stroke-width="1.2"/>', axe: { x: 4.5 }, angle: 148, glisse: 6, taille: .86 })],
    // Guides : le livre s'ouvre, on voit son texte
    book: ['<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
      () => OUVRE({ piece: 'M4 20.5V5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5', revers: ['M7.5 7.5h9', 'M7.5 11h9', 'M7.5 14.3h6'], trait: 1.3, reste: [2],
        dedans: '<path d="M4 20.5V5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5"/><path d="M8 7.2h8.5M8 10.7h8.5M8 14.2h5" stroke-width="1.3"/>', axe: { x: 4 }, angle: 148, glisse: 6, taille: .86 })],
    // Envie : il se remplit de rouge et bat. Un cœur qu'on allume reste rouge (et bat déjà, styles.css) ; un cœur qu'on éteint se tasse
    heart: ['<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', () => { const h = CASE.hote, el = CASE.morceaux[0], s = getComputedStyle(el), f = s.fill === 'none' ? 'transparent' : s.fill, bascule = h.hasAttribute('aria-pressed') || h.matches('.heart');
      if (bascule && h.matches('.on, [aria-pressed="true"]')) return T('', ['s.82'], { d: 260 });
      const R = { fill: '#e5484d', stroke: '#e5484d' }; joue(el, [{ fill: f, stroke: s.stroke }, { ...R, offset: .25 }, { ...R, offset: .75 }, bascule ? R : { fill: f, stroke: s.stroke }], { duration: 560, easing: 'linear', fill: 'forwards' });
      if (!h.matches('[data-act="heart"], [data-act="envie"]')) T('', ['s1.25', 's.95', 's1.14'], { d: 560 }); }],
    // Modifier : il écrit une ligne, de gauche à droite
    pen: ['<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>', () => { const d = 900, [l] = PLUS('<path d="M1.5 21.6c1-1.7 2-1.7 3 0s2 1.7 3 0 2-1.7 3 0 2 1.7 3.2 0" pathLength="1" stroke-width="1.6"/>', true);
      F('1,2', ['', 'x-2.5 y.6', 'x-.5 y-.8', 'x1.5 y.6', 'x3.5 y-.8', 'x5.5 y.6', 'x7.5 y-.8', 'x9.5 y.6', 'x8 y-3', ''], { d });
      joue(l, [{ strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0 }, { strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0, offset: .11 }, { strokeDasharray: '1 1', strokeDashoffset: .98, opacity: 1, offset: .13 }, { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1, offset: .78 }, { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 0 }], { duration: d, easing: 'linear', fill: 'both' }); }],
    // Information : tout le picto saute
    info: ['<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>', () => T('', ['y-6', 'sx1.07 sy.86', 'y-2.5'], { o: '50% 88%', d: 540 })],
    // Ma salle 3D : les deux cadres tournent l'un autour de l'autre et reprennent leur place
    cube: ['<rect x="9.2" y="4.4" width="3.1" height="4.2" rx=".6"/><g><rect x="15" y="3" width="6.4" height="8.6" rx=".8"/><rect x="16.9" y="5" width="2.6" height="4.6" rx=".4" fill="currentColor" fill-opacity=".5" stroke="none"/></g><path d="M2.5 20.6h19"/><path d="M12.2 17.6h7.4M13.4 17.6v3M18.4 17.6v3"/><g stroke-width="1.1"><path d="M3.4 18h2.6l-.35 2.6H3.75z"/><path d="M4.7 18v-3.6"/><path d="M4.7 16.4c-1.2-.1-1.9-.9-1.9-2.2 1.2.1 1.8.9 1.9 2.2zM4.7 15.1c.1-1.4.8-2.2 2-2.4 0 1.4-.8 2.2-2 2.4z"/></g>',
      () => { const [a, b] = CASE.morceaux, ca = CACHE([a]), cb = CACHE([b]), R = (x, y, w, h, [dx, dy]) => `M${x + dx} ${y + dy}h${w}v${h}h${-w}z`;
        SCENE(900, u => { const t = 2 * Math.PI * doux(u), m = s => [3.72 * s * (1 - Math.cos(t)), -2.5 * s * Math.sin(t)], A = m(1), B = m(-1); a.setAttribute('transform', `translate(${A})`); b.setAttribute('transform', `translate(${B})`);
          const devant = B[1] > A[1]; ca.setAttribute('d', devant ? R(15, 3, 6.4, 8.6, B) : ''); cb.setAttribute('d', devant ? '' : R(9.2, 4.4, 3.1, 4.2, A)); }); }],
    // Coins : les quatre coins de la carte s'écartent, l'un après l'autre
    coins: ['<rect x="5" y="3.5" width="14" height="17" rx="2.5" opacity=".3"/><path d="M5 8V6a2.5 2.5 0 0 1 2.5-2.5h2"/><path d="M14.5 3.5h2A2.5 2.5 0 0 1 19 6v2"/><path d="M19 16v2a2.5 2.5 0 0 1-2.5 2.5h-2"/><path d="M9.5 20.5h-2A2.5 2.5 0 0 1 5 18v-2"/>',
      () => ['x-2.4 y-2.4', 'x2.4 y-2.4', 'x2.4 y2.4', 'x-2.4 y2.4'].forEach((m, i) => T(String(i + 2), [m, m], { w: i * 90, d: 360 }))],
    // Bords : le doigt suit les quatre bords de la carte
    bords: ['<rect x="5" y="3.5" width="14" height="17" rx="2.5" opacity=".3"/><path d="M7.8 3.5h8.4"/><path d="M19 6.5v11"/><path d="M16.2 20.5H7.8"/><path d="M5 17.5v-11"/>', () => ['2', '3', '4', '5'].forEach((n, i) => D(n, { d: 200, w: i * 150 }))],
    // Surface : la lumière passe sur la carte, et seulement sur elle
    surface: ['<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8 15l4-6"/><path d="M11 16l3-4.5"/>', () => { const [, l] = PLUS('<clipPath id="gp-carte"><rect x="6" y="4.5" width="12" height="15" rx="1.6"/></clipPath><g clip-path="url(#gp-carte)"><g stroke="none"><path d="M0 2h5.5L-.5 22H-6z" fill="#fff" fill-opacity=".9"/><path d="M6.6 2h1.4L2 22H.6z" fill="currentColor" fill-opacity=".4"/></g></g>', true);
      l.style.transformBox = 'view-box'; joue(l.firstChild, [{ transform: 'translateX(-2px)' }, { transform: 'translateX(25px)' }], { duration: 700, easing: 'ease-in-out', fill: 'both' }); T('2,3', ['o.35', 'o1'], { d: 500, w: 120 }); }],
    // Plis : la carte se replie sur elle-même, de travers, puis se déplie
    plis: ['<path d="M5 13V4h14v4"/><path d="M5 13v7h14V8"/><path d="M5 13l14-5"/>', () => OUVRE({ piece: 'M5 13V4h14v4z', reste: [2, 3], axe: { x: 5, y: 13, a: -19.65 }, angle: 170, d: 950 })],
    // Boosters : on déchire le haut, une carte en sort
    sb: ['<path d="M6 6.5V2.8l1.2 1.1 1.2-1.1 1.2 1.1 1.2-1.1L12 3.9l1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1L18 2.8v3.7"/><path d="M6 6.5v14.7l1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1 1.2-1.1 1.2 1.1V6.5"/><path d="M6 6.5h12"/><path d="M12 9.3l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z"/>', () => { const d = 1000;
      const [, carte, dechire] = PLUS('<clipPath id="gp-haut"><path d="M6-14H18V6.8L16.5 5.6 15 7 13.5 5.6 12 7 10.5 5.6 9 7 7.5 5.6 6 6.8z"/></clipPath><g clip-path="url(#gp-haut)"><rect x="8" y="7.5" width="8" height="11" rx="1"/></g><path d="M6 6.8l1.5-1.2L9 7l1.5-1.4L12 7l1.5-1.4L15 7l1.5-1.4L18 6.8"/>', true);
      F('1', ['', 'r9', 'r20 x.5 y-.5', 'r38 x4 y-4', 'r70 x10 y-9 o0', 'o0', 'o0', 'o0', 'y-2 o0', ''], { d, o: '100% 100%', e: 'linear' }); F('3', ['o1', 'o0', 'o0', 'o0', 'o0', 'o0', 'o0', 'o0', 'o0', 'o1'], { d, e: 'linear' });
      F(dechire, ['o0', 'o1', 'o1', 'o1', 'o1', 'o1', 'o1', 'o1', 'o1', 'o0'], { d, e: 'linear' }); carte.style.transformBox = 'view-box'; F(carte.firstChild, ['', '', '', 'y-4', 'y-7', 'y-7.5', 'y-7', 'y-3', '', ''], { d }); }],
    // Displays : la boîte ouverte, les boosters montent l'un après l'autre
    sd: ['<path d="M3.5 11L6 3.5h12l2.5 7.5"/><path d="M3 11h18v7.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M7 11V7.2h2.6V11"/><path d="M10.7 11V6.6h2.6V11"/><path d="M14.4 11V7.2H17V11"/><path d="M9 15.8h6"/>', () => { const [lid, , ...m] = CASE.morceaux, B = [[7, 7.2, 2.6], [10.7, 6.6, 2.6], [14.4, 7.2, 2.6]], c = CACHE([lid]);
      SCENE(850, u => { const l = B.map(([x, y, w], i) => { const h = y - 5.2 * Math.sin(Math.PI * doux((u - i * .17) / .66)); return `M${x} 11V${h}h${w}V11`; }); l.forEach((d, i) => m[i].setAttribute('d', d)); c.setAttribute('d', l.join('')); }); }],
    // Blisters : la coque s'ouvre, le booster en sort
    sl: ['<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M10.3 5.7h3.4"/><rect x="7.5" y="8.5" width="9" height="10.3" rx="1.5"/><path d="M10 11h4v5.3h-4z"/>', () => { const [a, b, c, x] = CASE.morceaux, g = CASE.g, P = TRACE('M9 8.5h6a1.5 1.5 0 0 1 1.5 1.5v7.3a1.5 1.5 0 0 1-1.5 1.5H9a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 9 8.5z'); c.remove();
      const coque = PLUS('<path/>')[0], k = CACHE([a, b]), kb = CACHE([g.querySelector('g[mask]')]), B = TRACE('M10 11h4v5.3h-4z'), R = TRACE('M10 12.6h4'); x.before(coque); // la coque s'ouvre à gauche, puis le booster vient vers nous
      SCENE(1000, u => { const s = ouvre(u, .32, .7), o = ouvre((u - .2) / .62, .4, .55), v = ([px, py]) => [12 + (px - 12) * (1 + 1.1 * o), 13.6 - 2 * o + (py - 13.6) * (1 + 1.1 * o)], q = LIGNE(TOURNER(P, { x: 7.5 }, 145 * s)) + 'z', w = LIGNE(B.map(v)) + 'z';
        coque.setAttribute('d', q); k.setAttribute('d', 145 * s > 90 ? q : ''); kb.setAttribute('d', o > .02 ? w : ''); x.setAttribute('d', w + (o > .02 ? LIGNE(R.map(v)) : '')); g.setAttribute('transform', `translate(${12 + 3.5 * s} 12) scale(${1 - .1 * s}) translate(-12 -12)`); }); }],
    // Remplir : le pot penche, la peinture coule par le bec et le pot se vide
    fill: ['<path d="M10.5 3.5L3 11a1.8 1.8 0 0 0 0 2.6l5.4 5.4a1.8 1.8 0 0 0 2.6 0l7-7"/><path d="M9.2 2.2L18 11l3 .3"/><path d="M4 12.6h12.6l-5.9 5.9a1.4 1.4 0 0 1-2 0z" fill="currentColor" stroke="none"/><path d="M21 15c0 1.3 1.1 2.2 1.1 3.3a1.1 1.1 0 0 1-2.2 0c0-1.1 1.1-2 1.1-3.3z" stroke-width="1.4"/>', () => { const d = 1000;
      const [filet, flaque] = PLUS('<path d="M21.2 11.6c.5 2 .5 6 .5 10.4" pathLength="1"/><path d="M17 22.6h8.5" stroke-width="2.6"/>'); F('1,2', ['', 'r9', 'r14', 'r14', 'r12', 'r5', ''], { d, o: '19px 11px', v: 1 });
      F('3', ['', 'r9', 'r14 s.75', 'r14 s.35', 'r12 s0', 'r5 s.3', ''], { d, o: '12px 17px', v: 1 }); F('4', ['o1', 'o0', 'o0', 'o0', 'o0', 'o0', 'o1'], { d });
      const t = (o, x, p) => ({ strokeDasharray: '1 1', strokeDashoffset: x, opacity: p, offset: o }); joue(filet, [t(0, 1, 0), t(.16, 1, 1), t(.38, 0, 1), t(.62, 0, 1), t(.82, -1, 1), t(1, -1, 0)], { duration: d, easing: 'linear', fill: 'both' });
      F(flaque, ['sx0 o0', 'sx0 o0', 'sx.3 o1', 'sx.8', 'sx1', 'sx1 o.6', 'sx1 o0'], { d, e: 'linear', f: 'both' }); }]
  };
  // [picto, dessin découpé, dessin tel qu'il est écrit dans l'écran s'il n'a pas les mêmes morceaux]
  const VARIANTES = [
    ['pen', '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>'],
    ['pen', '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>'],
    ['pen', '<path d="M4 20h4L19 9l-4-4L4 16z"/>'],
    ['pen', '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>'],
    ['info', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/>'],
    ['info', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5" stroke-linecap="round"/>'],
    ['heart', '<path d="M12 20.5s-7.5-4.6-7.5-10.6A4.3 4.3 0 0 1 12 7.1a4.3 4.3 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z" fill="#b4232a"/>'],
    ['plis', '<path d="M5 13V4h14v4"/><path d="M5 13v7h14V8"/><path d="M5 13l14-5"/>', '<path d="M5 4h14v16H5z"/><path d="M5 13l14-5"/>'],
    ['coll', '<path d="M8.5 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h2"/><path d="M8.5 2.5v19"/><path d="M4.5 7h2M4.5 12h2M4.5 17h2" stroke-width="1.6"/><g><path d="M8.5 2.5h9a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-9"/><rect x="11.3" y="7" width="5.4" height="7.5" rx=".8"/></g>', '<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M8.5 2.5v19M4.5 7h2M4.5 12h2M4.5 17h2"/><rect x="11.3" y="7" width="5.4" height="7.5" rx=".8"/>'],
    ['coll', '<path d="M8.5 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h2"/><path d="M8.5 2.5v19"/><g></g><path d="M8.5 2.5h9a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-9"/>', '<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M8.5 2.5v19"/>'],
    ['coll', '<path d="M8.5 4.5H5v15h3.5"/><path d="M8.5 4.5v15"/><path d="M3.5 8h3M3.5 12h3M3.5 16h3"/><g><path d="M8.5 4.5h9A1.5 1.5 0 0 1 19 6v12a1.5 1.5 0 0 1-1.5 1.5h-9"/><path d="M11.5 8.2h4.5v6.3h-4.5z"/></g>', '<path d="M5 4.5h12.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H5z"/><path d="M8.5 4.5v15M3.5 8h3M3.5 12h3M3.5 16h3"/><path d="M11.5 8.2h4.5v6.3h-4.5z"/>'],
    ['pin', '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>'],
    ['pin', '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'],
    ['check', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'],
    ['check', '<path d="M5 12l5 5 9-10"/>'],
    ['plus', '<path d="M12 5L12 19"/><path d="M5 12L19 12"/>'],
    ['hide', '<path d="M10.600 5.100A9.800 9.800 0 0 1 12 5c5 0 8.500 4 9.500 7-.4 1.200-1.200 2.600-2.400 3.800"/><path d="M6.200 6.900C4.200 8.200 3 10.300 2.500 12c1 3 4.500 7 9.500 7 1.600 0 3-.4 4.300-1.100"/><path d="M3 3l18 18"/>'],
    ['hide', '<path d="M10.73 5.08a10.74 10.74 0 0 1 11.21 6.57 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.44 2.49M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14"/><path d="M14.08 14.16a3 3 0 0 1-4.24-4.24"/><path d="m2 2 20 20"/>'],
    ['eye', '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'],
    ['eye', '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>'],
    ['centrage', '<rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="8" y="6" width="8" height="12" rx="1" stroke-dasharray="2 2"/>'],
    ['centrage', '<rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="9" y="7" width="6" height="10" rx=".6"/>'],
    ['tools', '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'],
    ['chevron', '<path d="m6 9 6 6 6-6"/>'],
    ['out', '<path d="M7 17 17 7M9 7h8v8"/>'],
    ['link', '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'],
    ['friends', '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.5"/><path d="M14 19a4 4 0 0 1 7 0"/>'],
    ['lock', '<path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><rect x="5" y="10.5" width="14" height="10" rx="2"/>'],
    ['next', '<path d="M9 5l7 7-7 7"/>'],
    ['back', '<path d="M15 5l-7 7 7 7"/>'],
    ['bin', '<path d="M4 7h16M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>'],
    ['search', '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>'],
    ['search', '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>'],
    ['clock', '<circle cx="12" cy="12" r="9"/><path d="M12 12l3 2"/><path d="M12 7v5"/>', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
    ['share', '<path d="M12 15V4m0 0-4 4m4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'],
    ['refresh', '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/>'],
    ['next', '<path d="M9.5 6l6 6-6 6"/>'],
    ['back', '<path d="M14.5 6l-6 6 6 6"/>'],
    ['image', '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l5-5 4 4 3-3 4 4"/>'],
    ['user', '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6"/>'],
    ['analyse', '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>'],
    ['se', '<path d="M4 9V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2z"/><path d="M4 9h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M10 9v4h4V9"/>', '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9h16M10 9v4h4V9"/>'],
    ['st', '<path d="M4 10V9a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v1zM9 3h6"/><path d="M4 10h16v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/>', '<rect x="4" y="6" width="16" height="13" rx="3"/><path d="M4 10h16M9 3h6"/>'],
    ['booster', '<path d="M3 9.5l9-4 9 4v8.5l-9 4-9-4z"/><path d="M3 9.5l9 4 9-4M12 13.5V22"/><path d="M5 2.5l1 1.6M12 1.5v2M19 2.5l-1 1.6" stroke-linecap="round"/><path d="M7.5 7.5l9 4" stroke-width="2.2"/>'],
    ['gift', '<path d="M20 12v8H4v-8M12 20v-8"/><path d="M2 7h20v5H2zM12 12V7M12 7H8a2 2 0 1 1 0-4c3 0 4 4 4 4zM12 7h4a2 2 0 1 0 0-4c-3 0-4 4-4 4z"/>', '<path d="M20 12v8H4v-8M2 7h20v5H2zM12 20V7M12 7H8a2 2 0 1 1 0-4c3 0 4 4 4 4zM12 7h4a2 2 0 1 0 0-4c-3 0-4 4-4 4z"/>'],
    ['home', '<path d="M4 11l8-7 8 7"/><path d="M4 11v9h5M20 11v9h-5"/><path d="M9 20v-6h6v6"/>', '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>']
  ];

  /* ---------- Reconnaître un picto : la liste de ses traits, sans tenir compte de la façon dont ils sont groupés ---------- */
  const traits = el => { const o = []; for (const e of el.querySelectorAll('path, rect, circle, line, ellipse, polyline, polygon')) {
    if (e.tagName === 'path') o.push(...(e.getAttribute('d') || '').split(/(?=M)/).map(s => s.replace(/[\s,]+/g, ' ').trim()).filter(Boolean));
    else o.push(e.tagName + ['x', 'y', 'width', 'height', 'rx', 'cx', 'cy', 'r'].map(a => e.getAttribute(a) || '').join(':')); } return o; };
  const signe = el => traits(el).sort().join('|');
  const groupes = el => [...el.children].map(e => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'g'); s.append(e.cloneNode(true)); return signe(s); }).join('/');
  const dessin = h => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.innerHTML = h; return g; };
  let connus;
  const connait = svg => { if (svg.classList.contains('gb')) return ['world']; if (CASE?.svg === svg) finir(CASE); if (!connus) { connus = new Map(); for (const [k, v] of Object.entries(GESTES)) connus.set(signe(dessin(v[0])), [k, v[0]]); for (const [k, h, ecrit] of VARIANTES) connus.set(signe(dessin(ecrit || h)), [k, h]); } return connus.get(signe(svg)); };

  /* ---------- Jouer, puis tout remettre comme avant ---------- */
  const finir = c => { if (!c || c.fini) return; c.fini = true; c.anims.forEach(a => a.cancel()); c.calque?.remove(); if (c.svg.contains(c.g)) { c.svg.replaceChildren(...c.avant); c.svg.style.overflow = c.style[0]; c.svg.style.clipPath = c.style[1]; } if (CASE === c) CASE = null; };
  // En voyage : la petite Terre du menu (voyage.js) tourne déjà ; elle prend de la vitesse, fait un tour, puis reprend son allure
  let TERRE = 0;
  const terre = svg => { const a = svg.querySelector('.gb-t')?.getAnimations()[0]; if (!a) return null; cancelAnimationFrame(TERRE); const d = 900, n = performance.now(), tour = a.effect.getComputedTiming().duration / d;
    const va = () => { const u = (performance.now() - n) / d; a.playbackRate = u < 1 ? 1 + 2 * (tour - 1) * Math.sin(Math.PI * u) ** 2 : 1; if (u < 1 && svg.isConnected) TERRE = requestAnimationFrame(va); }; va(); return { cle: 'world', svg, hote: svg, anims: [], fini: true }; };
  function jouer(svg, hote, deja = 0) {
    const t = connait(svg); if (!t) return null; if (t[0] === 'world') return terre(svg);
    if (CASE) finir(CASE);
    const [cle, h] = t, avant = [...svg.childNodes], g = dessin(h);
    if (groupes(svg) === groupes(g)) g.replaceChildren(...[...svg.children].map(e => e.cloneNode(true))); // mêmes morceaux : on garde les siens, avec leurs couleurs
    const c = CASE = { svg, hote, cle, g, morceaux: [...g.children], avant, fini: false, anims: ANIMS = [], style: [svg.style.overflow, svg.style.clipPath], case: parseFloat(getComputedStyle(svg).paddingLeft) > 3 };
    for (const e of g.children) { e.style.transformBox = 'fill-box'; e.style.transformOrigin = 'center'; }
    g.style.transformBox = 'view-box'; g.style.transformOrigin = '50% 50%';
    svg.replaceChildren(g); svg.style.overflow = 'visible'; svg.style.clipPath = c.case ? 'inset(0 round 9px)' : 'inset(-6px)';
    GESTES[cle][1]();
    const fin = Math.max(...c.anims.map(a => a.effect.getComputedTiming().endTime)); if (deja) { c.anims.forEach(a => { a.currentTime = deja; }); c.pas?.(); }
    const debut = performance.now() - deja;
    // l'écran se redessine sous le doigt (barre du bas, menu) : le geste continue sur le même picto du nouvel écran
    const suit = () => { if (c.fini) return; c.pas?.(); const passe = performance.now() - debut; if (passe >= fin) return finir(c);
      if (!svg.isConnected) { const ici = jumeau(c); finir(c); if (ici) jouer(ici[0], ici[1], passe); return; } requestAnimationFrame(suit); };
    requestAnimationFrame(suit); return c;
  }
  const HOTES = 'button, a, summary, label, [role="button"], [role="tab"], [role="switch"]';
  const marque = h => ['id', 'href', 'data-act', 'data-so', 'data-lv', 'aria-label'].filter(a => h.getAttribute(a)).map(a => `[${a}="${CSS.escape(h.getAttribute(a))}"]`).join('');
  const jumeau = c => { const m = marque(c.hote); if (!m) return null; for (const h of document.querySelectorAll(c.hote.tagName + m)) { const s = picto(h); if (s && connait(s)?.[0] === c.cle) return [s, h]; } return null; };
  const picto = h => [...h.querySelectorAll('svg')].find(s => { const b = s.getBoundingClientRect(); return b.width > 9 && b.width < 64 && s.checkVisibility?.() !== false && connait(s); });
  const touche = cible => { if (calme.matches) return null; const h = cible.closest?.(HOTES); if (!h || h.disabled || h.closest('[data-sans-geste], .fc-ajout')) return null;
    if (h.offsetHeight > 200) return null; const s = picto(h); return s ? [s, h] : null; };

  /* Le doigt se pose : le geste part. S'il fait défiler l'écran au lieu d'appuyer, il s'arrête. */
  let pose = null, attente = 0;
  const stop = () => { clearTimeout(attente); if (pose?.c) finir(pose.c); pose = null; };
  addEventListener('pointerdown', e => { if (e.button) return; clearTimeout(attente); const t = touche(e.target); pose = { x: e.clientX, y: e.clientY, h: e.target.closest?.(HOTES), c: null }; if (!t) return;
    const p = pose, va = () => { p.c = jouer(...t); }; if (e.pointerType === 'mouse') va(); else attente = setTimeout(va, 40); }, { capture: true, passive: true }); // 40 ms : le temps de savoir si le doigt fait défiler
  addEventListener('pointermove', e => { if (pose && e.pointerType !== 'mouse' && Math.hypot(e.clientX - pose.x, e.clientY - pose.y) > 10) stop(); }, { capture: true, passive: true });
  addEventListener('pointercancel', stop, { capture: true, passive: true });
  addEventListener('click', e => { const h = e.target.closest?.(HOTES); if (pose && pose.h === h && (pose.c || !e.detail)) { pose = null; return; } clearTimeout(attente); pose = null; const t = touche(e.target); if (t) jouer(...t); }, { capture: true, passive: true }); // clavier, ou appui plus court que 40 ms
  /* ---------- La case : un picto écrit devant le texte d'un bouton (styles.css, .a-case). Posée avant que l'écran ne s'affiche. ---------- */
  const BTN = '.btn, .acp-go, .scd-go, .scn-vide .scn-b';
  const caser = b => { const n = [...b.childNodes].filter(x => x.nodeType === 1 || x.nodeType === 3 && x.data.trim()), s = n[0];
    b.classList.toggle('a-case', n.length > 1 && s.nodeName === 'svg' && s.getAttribute('viewBox') === '0 0 24 24' && !!b.textContent.trim()); };
  const voir = n => { if (n.nodeType !== 1) return; const b = n.closest(BTN); if (b) caser(b); n.querySelectorAll(BTN).forEach(caser); };
  voir(document.body); new MutationObserver(l => { for (const r of l) if (r.target.nodeName !== 'svg' && r.target.nodeName !== 'g') { if (r.target.matches?.(BTN)) caser(r.target); r.addedNodes.forEach(voir); } }).observe(document.body, { childList: true, subtree: true });
  window.CallItGestes = { jouer: (svg, h) => jouer(svg, h || svg), connait: svg => connait(svg)?.[0] };
})();
