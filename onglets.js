/* CallIt! · Onglets qui glissent (13/12/2026, revue des écrans : « des changements qui font un peu vieux »).
   Pour toutes les rangées d'onglets à choix unique (.face, .ce-seg, .chips) : la pastille glisse de l'ancien onglet
   vers le nouveau, et le contenu change sur place : les cartes visibles se retournent, rien ne part sur le côté (24/12/2026).
   Rien ne change dans les écrans : on regarde le clic, on attend le nouvel affichage, puis on anime.
   Réglage « moins d'animations » de l'appareil : rien ne bouge. */
(() => {
  const calme = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || (typeof calmMotion === 'function' && calmMotion());
  const ROW = '.face, .ce-seg, .chips';
  const actif = el => el.classList.contains('on') || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true';
  const items = row => [...row.children].filter(x => x.matches('a, button'));
  const cle = row => row.className.trim().split(/\s+/).sort().join('.');
  // Retrouver la rangée touchée sur l'écran redessiné : celle qui commence par le même bouton, sinon celle du même rang (25/12/2026). « Vendre » a
  // quatre rangées pareilles : on animait la première, et toute la page descendait de 150 px puis remontait.
  const pareilles = k => [...document.querySelectorAll(ROW)].filter(r => cle(r) === k);
  const signe = row => { const k = cle(row), l = pareilles(k); return { k, d: premier(row), i: l.indexOf(row), n: l.length }; };
  const retrouve = s => { const l = pareilles(s.k), p = l.filter(r => premier(r) === s.d); return p.length === 1 ? p : l.length === s.n ? [l[s.i]] : p.length ? p : l; };
  // « + Dossier », ou la langue et l'état à côté d'un filtre allumé, ne sont pas des onglets : ils ouvrent une fenêtre ou une autre page.
  // On attendait qu'ils s'allument, et l'écran restait figé 0,6 s (24/12/2026)
  const chemin = a => (a.getAttribute('href') || '').split('?')[0];
  const memeSorte = (a, b, row) => a.tagName === b.tagName && a.dataset.act === b.dataset.act && (!row.matches('.chips') || chemin(a) === chemin(b));
  const DOUX = 'cubic-bezier(.2,.8,.2,1)', LENT = 'cubic-bezier(.45,.05,.25,1)';
  // Une carte qui se tourne : elle part et arrive en douceur (24/12/2026, Jérémie : « trop brusque » à 260 ms)
  const TOUR = [{ transform: 'perspective(900px) rotateY(0)', easing: 'cubic-bezier(.45,.05,.75,.7)' }, { transform: 'perspective(900px) rotateY(90deg)', offset: .5 }, { transform: 'perspective(900px) rotateY(-90deg)', offset: .5, easing: 'cubic-bezier(.25,.3,.35,1)' }, { transform: 'perspective(900px) rotateY(0)' }], TOUR_MS = 640, SUITE_MS = 45;
  /* Une rangée qui défile reste où elle est (25/12/2026) : l'écran est redessiné à chaque choix, elle repartait du début et le bouton
     touché sortait de l'écran. Sa place est notée quand elle défile, puis rendue à la rangée qui la remplace avant que rien ne soit peint.
     Rangée de cartes : seulement si c'est la même page et la même première carte. Rangée de boutons : aussi quand le choix change l'adresse. */
  const LONGS = new Map(), PASSAGERES = /^(on|enter|reveal|og-|fc-gl)/, page = h => h.split('?')[0];
  const sorte = el => el.tagName.toLowerCase() + (el.id ? '#' + CSS.escape(el.id) : [...el.classList].filter(c => !PASSAGERES.test(c)).map(c => '.' + CSS.escape(c)).join(''));
  const premier = el => (([...el.children].find(x => x.matches('a, button, label')) || el).textContent || '').replace(/[\d\s]+/g, ' ').trim().slice(0, 24);
  document.addEventListener('scroll', e => {
    const el = e.target, app = document.getElementById('app'); if (el.nodeType !== 1 || !app || el === app || !app.contains(el)) return;
    let x = LONGS.get(el);
    if (!x) {
      if (el.scrollWidth - el.clientWidth < 4) return;
      const g = sorte(el), l = [...app.querySelectorAll(g)]; x = { g, i: l.indexOf(el), n: l.length, d: premier(el), b: !el.querySelector('.cimg') }; LONGS.set(el, x);
    }
    x.x = el.scrollLeft; x.h = location.hash;
  }, { capture: true, passive: true });
  const remets = () => {
    const app = document.getElementById('app');
    for (const [el, x] of [...LONGS]) {
      if (el.isConnected) continue;
      LONGS.delete(el); const t = performance.now(); x.t = x.t || t;
      const meme = x.h === location.hash, touchee = x.c && t - x.c < 1500;
      if (!x.x || t - x.t > 1500 || !(meme || (x.b && (touchee || page(x.h) === page(location.hash))))) continue;
      const l = [...app.querySelectorAll(x.g)], p = l.filter(r => premier(r) === x.d), n = p.length === 1 ? p[0] : p.includes(l[x.i]) || (x.b && l.length === x.n) ? l[x.i] : null;
      if (!n) { LONGS.set(el, x); continue; } // l'écran arrive en deux fois : elle vient peut-être juste après
      n.scrollTo({ left: x.x, behavior: 'instant' }); LONGS.set(n, { ...x, h: location.hash, t: 0 });
    }
  };
  /* L'onglet touché reste sous le doigt (25/12/2026). Un contenu plus court (un dossier de « Mes envies »), « Mes decks » ou un autre jeu rouvraient
     la page plus haut : tout descendait de 40 à 200 px, la rangée par-dessus les lignes du dessus. On revient où l'on était. Devenue trop
     courte, la page garde sa hauteur jusqu'à ce qu'on remonte ou qu'on change d'écran. */
  let tenue = null, geste = 0; // geste : la personne fait défiler elle-même pendant que l'écran change, on ne la ramène pas
  for (const t of ['touchmove', 'wheel']) addEventListener(t, () => { geste = performance.now(); }, { passive: true, capture: true });
  const ecran = () => page(location.hash) || '#/', lache = () => { tenue = null; document.body.style.minHeight = ''; };
  function tiens(el, haut, y0, t0) {
    if (geste > t0) return;
    const y = el ? Math.min(y0, scrollY + el.getBoundingClientRect().top - haut) : 0; if (y - scrollY < 1) return;
    if (y + innerHeight > document.documentElement.scrollHeight) { tenue = ecran(); document.body.style.minHeight = y + innerHeight + 'px'; }
    scrollTo({ top: y, behavior: 'instant' });
  }
  addEventListener('scroll', () => { if (tenue && document.getElementById('app').getBoundingClientRect().bottom >= innerHeight) lache(); }, { passive: true });
  new MutationObserver(() => { if (tenue && tenue !== ecran()) lache(); if (LONGS.size) remets(); }).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  let enCours = null;
  // La pastille porte une copie des textes, dans la couleur de l'onglet choisi, qui reste en face des vrais pendant qu'elle glisse : partout où
  // elle passe le texte se lit (25/12/2026, elle restait noire et vide presque un dixième de seconde).
  const PAS = Array.from({ length: 13 }, (_, n) => 1 - (1 - n / 12) ** 4);
  function glisse(row, de, vers, ancienL, i, k, depuis) {
    const r = row.getBoundingClientRect(), b = vers.getBoundingClientRect(), cs = getComputedStyle(vers), px = (x, y, w, h) => ({ left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    if (!cs.backgroundColor || cs.backgroundColor === 'rgba(0, 0, 0, 0)') return;
    if (getComputedStyle(row).position === 'static') row.style.position = 'relative';
    const l = items(row), autre = l[de.i] && !actif(l[de.i]) ? l[de.i] : l.find(x => x !== vers), at = autre && getComputedStyle(autre);
    const X = b.left - r.left + row.scrollLeft, Y = b.top - r.top;
    const dx = de.left - b.left - (row.scrollLeft - ancienL), dy = de.top - (de.haut || r.top) - (b.top - r.top); // haut : la rangée a pu changer de place, c'est elle qui la rejoint (place)
    const g = document.createElement('span'), textes = document.createElement('span'); g.className = 'og-ghost'; textes.className = 'og-calque'; g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, px(X, Y, b.width, b.height), { borderRadius: cs.borderRadius, background: cs.backgroundColor });
    const g0 = Math.min(X, X + dx), d0 = Math.max(X + b.width, X + dx + de.width);
    for (const t of l) {
      const z = t.getBoundingClientRect(), x = z.left - r.left + row.scrollLeft; if (x > d0 || x + z.width < g0) continue;
      const c = t.cloneNode(true); c.removeAttribute('id'); c.inert = true; Object.assign(c.style, px(x, z.top - r.top, z.width, z.height), { color: cs.color }); textes.appendChild(c);
    }
    g.appendChild(textes); row.insertBefore(g, row.firstChild); row.classList.add('og-row');
    if (at) { vers.style.setProperty('--og-fond', at.backgroundColor); vers.style.setProperty('--og-texte', at.color); vers.style.setProperty('--og-bord', at.borderTopColor); vers.classList.add('og-attend'); } // l'onglet choisi s'allume quand la pastille est sur lui
    const o = { duration: 220, easing: 'linear' }, s = p => 1 + (de.width / b.width - 1) * (1 - p);
    const a = g.animate(PAS.map(p => ({ transform: `translate(${dx * (1 - p)}px, ${dy * (1 - p)}px) scaleX(${s(p)})` })), o);
    const at2 = textes.animate(PAS.map(p => ({ transform: `scaleX(${1 / s(p)}) translate(${-X - dx * (1 - p)}px, ${-Y - dy * (1 - p)}px)` })), o);
    if (depuis) a.currentTime = at2.currentTime = depuis;
    const moi = enCours = { row, de, ancienL, i, k, a };
    const fin = () => { if (enCours === moi) enCours = null; g.remove(); vers.classList.remove('og-attend'); row.classList.remove('og-row'); };
    a.onfinish = fin; a.oncancel = fin;
  }
  // Le contenu change sur place (24/12/2026, Jérémie n'aime pas le glissement) : rien ne part sur le côté. Les cartes visibles se
  // retournent à leur place, de l'ancienne vers la nouvelle, et les nouvelles lignes remontent de 14 px l'une après l'autre (même règle sur la fiche). Une image pas encore arrivée garde
  // l'ancienne carte devant elle (0,9 s au plus) : on ne voit jamais de case vide.
  const MAX = 24;
  const vues = () => { // les cartes à l'écran, dans l'ordre de lecture (pas celles d'une fenêtre ouverte) ; .t5-f : le carrousel de l'accueil
    const l = [], bas = document.querySelector('#app .tabs'), h = bas && bas.offsetParent && bas.getBoundingClientRect().top > innerHeight / 2 ? bas.getBoundingClientRect().top : innerHeight;
    for (const c of document.querySelectorAll('#app .cimg, #app .t5-f')) { const r = c.getBoundingClientRect(); if (r.width > 20 && r.bottom > 0 && r.top < h && r.right > 0 && r.left < innerWidth) { l.push(c); if (l.length >= MAX) break; } }
    return l;
  };
  // Une vignette de liste ne devient pas une grande carte : on associe les cartes d'un même genre d'emplacement
  const genre = c => !c.parentElement ? '' : (c.closest('.year-pics') ? 'an ' : '') + c.parentElement.className; // l'aperçu d'une année n'est pas une ligne de la liste
  const repere = () => document.querySelector('#app .srch-form');
  // Les lignes arrivent : dy = la hauteur d'où vient le bloc quand quelque chose est apparu ou parti au-dessus
  const monte = (l, dy = 0, rang = 0) => l.forEach((el, n) => el.animate([{ transform: `translateY(${dy + 14}px)`, easing: DOUX }, { transform: 'translateY(-1.5px)', offset: .7 }, { transform: 'none' }], { duration: 340, delay: 24 * Math.min(n + rang, 9), fill: 'backwards' }));
  const suit = (l, dy, ms = 260) => { if (Math.abs(dy) > 1) l.forEach(el => el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: ms, easing: ms > 300 ? LENT : DOUX })); };
  // Un bloc nouveau se découvre au rythme de ce qui descend pour lui laisser la place (y : là où il s'arrête, d : d'où il vient) : jamais l'un sur l'autre
  const decouvre = ({ el, r }, y, d) => el.animate(Array.from({ length: 13 }, (_, n) => ({ clipPath: `inset(-20px -20px ${Math.min(r.b - r.y, Math.max(-20, r.b - y - d * (1 - n / 12)))}px -20px)` })), { duration: 260, easing: DOUX });
  const suivants = el => { const l = []; while ((el = el.nextElementSibling)) if (!el.matches('.tabs, .barre-ordi, script, dialog')) l.push(el); return l; };
  const ecart = (avant, apres) => (Math.abs(avant - apres) < 200 ? avant - apres : 0);
  const blocDe = el => { const app = document.getElementById('app'); while (el && el.parentElement !== app) el = el.parentElement; return el; };
  /* Seul ce qui change bouge (25/12/2026, Jérémie : « un effet un peu inutile sur eBay etc »). Dans « Vendre », toucher une langue faisait
     remonter « Sur : eBay… », « Je vends en… » et « Continuer », où rien n'avait changé. On note donc avant l'appui ce que montre chaque
     morceau (textes, images, à défaut dessin) et sa place. Pareil au même endroit : il reste immobile. Pareil mais poussé par ce qui est
     apparu ou parti au-dessus : il glisse jusqu'à sa nouvelle place. Nouveau : il remonte, ou se découvre derrière ce qui lui laisse la place. */
  const DESSIN = '\u0000', NOM = '\u0001', GENRE = '\u0002', FOND = 5, PLUS_BAS = 200; // FOND : jusqu'où l'on regarde dans un bloc ; PLUS_BAS : et sous l'écran
  const DE_PASSAGE = '.og-dos, .og-texte, .og-boite, .og-face, .og-part'; // l'ancienne carte ou l'ancien texte en train de partir, quand on touche deux boutons de suite
  const dans = (el, q) => (el.childElementCount ? [...el.querySelectorAll(q)] : []);
  const lu = el => dans(el, 'select, .og-texte').reduce((t, x) => t.replace(x.textContent, x.selectedOptions && x.selectedOptions[0] ? x.selectedOptions[0].text : ''), el.textContent).replace(/\s+/g, ' ').trim(); // d'une liste à choix, seul le choix se lit
  const montre = el => (el.tagName === 'IMG' ? 'img:' + (el.dataset.key || el.getAttribute('src')) : [lu(el), ...dans(el, 'img:not(.og-dos)').map(montre)].join(' ').trim() || DESSIN + dans(el, 'path, polyline').map(p => p.getAttribute('d') || p.getAttribute('points')).join(' '));
  const morceaux = el => (el.tagName === 'svg' ? [] : [...el.children].filter(x => x.tagName !== 'svg' && !x.matches(DE_PASSAGE)));
  const boite = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, b: r.bottom, l: r.width }; };
  const etages = (row, bloc) => { const l = [row]; while (l[l.length - 1] !== bloc) l.push(l[l.length - 1].parentElement); return l; }; // la rangée, puis ce qui la contient, jusqu'au bloc posé dans l'écran
  // Une ligne d'une liste (trois du même genre ou plus) se reconnaît à la page où elle mène, à défaut à son début : « sa carte max » se lit sur chacune
  const genreDe = el => GENRE + el.tagName + el.className;
  const debut = el => { if (el.tagName === 'IMG') return montre(el); for (const x of el.childNodes) { const t = x.nodeType === 3 ? x.data.trim() : x.nodeType === 1 && x.tagName !== 'svg' ? debut(x) : ''; if (t) return t; } return ''; };
  const nomDe = el => NOM + (el.getAttribute('href') || (el.dataset.act ? Object.values(el.dataset).join('|') : genreDe(el) + debut(el)));
  const image = el => dans(el, 'img:not(.og-dos)').slice(0, 1).map(montre)[0];
  // Une phrase dont un mot change (« 695 produits », « le prix réel en italien ») change sur place : au moins la moitié des mots en commun
  const mots = h => new Set(h.replace(/<option[^]*?<\/option>|<[^>]*>/g, ' ').trim().split(/\s+/));
  const proches = (a, b) => [...a].filter(x => b.has(x)).length * 2 >= Math.max(a.size, b.size);
  const phrase = (el, r, n) => r.b - r.y < 200 && (n === FOND || (n === FOND - 1 && !dans(el, 'a, button, img, svg').length));
  function memoire(row) {
    const bloc = blocDe(row), m = Object.assign(new Map(), { phrases: [] }); if (!bloc) return null;
    const met = (k, r) => (m.get(k) || m.set(k, []).get(k)).push(r);
    const note = (el, n) => {
      const r = boite(el); if (!r.l || r.y > innerHeight + PLUS_BAS) return;
      met(montre(el), r); met(genreDe(el), r); met(nomDe(el), { ...r, i: image(el) }); if (phrase(el, r, n)) m.phrases.push({ ...r, h: el.innerHTML });
      if (n) for (const x of morceaux(el)) note(x, n - 1);
    };
    etages(row, bloc).forEach(a => suivants(a).slice(0, 12).forEach(el => note(el, FOND)));
    return m;
  }
  // Un onglet : la rangée rejoint sa place, puis ce qui la suit (dans son bloc, puis dans l'écran). Rend ce qui est resté pareil : ses cartes ne se tournent pas
  function place(row, haut, avant) {
    const bloc = blocDe(row), pareils = new Set(); if (!bloc || !avant || row.closest('[data-og-seul]')) return pareils;
    const z = boite(row), large = boite(bloc.parentElement).l * .6, dy = ecart(haut, z.y);
    const etaitLa = (el, r) => (avant.get(genreDe(el)) || []).some(a => Math.abs(a.x - r.x) < 2 && Math.abs(a.y - r.y) < 2); // un bloc du même genre, au même endroit
    // Un morceau du nouvel écran. d : de combien il a bougé (null : il n'y était pas) ; sur : on y reconnaît le bloc où il est (tout au fond
    // d'une ligne, « NM » ou « JP » au même endroit est un hasard) ; dedans : ce qu'il contient, s'il n'a changé qu'en partie ; carte : avec la même carte
    const lit = (el, n, ligne) => {
      const v = { el, r: boite(el), d: null, sur: false, dedans: [], carte: false }, r = v.r; if (!r.l || r.y >= innerHeight) return v; // sous l'écran : rien à lire
      const s = montre(el), ici = l => { let p = null; for (const a of l || []) if (Math.abs(a.x - r.x) < 2 && (!p || Math.abs(a.y - r.y) < Math.abs(v.d))) { p = a; v.d = a.y - r.y; } return p; };
      if (ici(avant.get(s))) { v.sur = s[0] !== DESSIN && (n > 2 || s.length > 7 || s.includes('img:')); v.carte = true; }
      else if (ligne) { const p = ici(avant.get(nomDe(el))); v.sur = !!p; v.carte = !!p && p.i === image(el); }
      else {
        v.dedans = n ? voisins(morceaux(el), n - 1) : [];
        const k = v.dedans.find(k => k.sur), m = !k && phrase(el, r, n) && mots(el.innerHTML), t = m && avant.phrases.find(t => Math.abs(t.x - r.x) < 2 && Math.abs(t.y - r.y) < 200 && proches(mots(t.h), m));
        // Il a bougé comme ce qu'il contient, ou il est resté là et c'est dedans que ça pousse
        if (k) v.d = etaitLa(el, r) ? 0 : k.d; else if (t) { v.d = (t.y + t.b - r.y - r.b) / 2; v.dedans = []; }
        v.sur = v.d != null;
      }
      return v;
    };
    // Des voisins, dans l'ordre. Ce qui est poussé l'est avec ce qui le suit (dans une liste, toutes les lignes ; ailleurs, au moins la moitié des
    // blocs), et rien ne se croise. Sinon la liste est rangée autrement, et c'est une ligne nouvelle
    const voisins = (els, n) => {
      const c = {}; for (const el of els) c[genreDe(el)] = (c[genreDe(el)] || 0) + 1;
      const serie = el => n < FOND && c[genreDe(el)] > 2, l = els.map(el => lit(el, n, serie(el))).filter(v => v.r.l && v.r.y < innerHeight);
      const y0 = l.filter(v => v.sur).map(v => v.r.y + v.d), croise = y0.some((y, i) => y < y0[i - 1] - 2);
      const seuls = l.filter((v, i) => {
        if (v.d == null || Math.abs(v.d) < 2) return false;
        const q = l.slice(i), la = q.filter(x => x.d != null || x.r.y + v.d > innerHeight + PLUS_BAS).length; // ou elle vient de plus bas que ce qui a été noté
        return croise || (serie(v.el) ? la < q.length : la * 2 < q.length);
      });
      for (const v of seuls) Object.assign(v, { d: null, sur: false, dedans: [] });
      return l;
    };
    // base : ce dont le bloc qui les contient les déplace déjà
    const decide = (l, base, y, tete, t) => l.forEach((v, i) => {
      const de = x => (x.sur ? ecart(x.d, base) : 0);
      const q = l.slice(0, i).reverse().find(x => de(x) > 1); // ce qui le précède vient de plus bas : il arrive avec lui
      const p = l.slice(i + 1).find(x => de(x) < -1 && x.r.y > v.r.b - 3), dessus = p && p.r.y + de(p) < v.r.b; // ce qui suit descend de là où il était, par-dessus
      const loin = v.sur && Math.abs(v.d - base) >= 200 && (q || dessus); // il vient de trop loin pour glisser, et serait déjà là quand un voisin passe à sa place
      if (v.d != null && !loin) { if (!v.sur) return; if (Math.abs(de(v)) > 1) t.glisses.push([v.el, de(v)]); if (v.carte) pareils.add(v.el); return decide(v.dedans, v.d, 0, false, t); }
      if (dessus) { t.voiles.push([v, p.r.y, de(p)]); if (loin || !etaitLa(v.el, v.r)) return pareils.add(v.el); } // tout nouveau : il se découvre avec ses cartes, sans remonter
      // Changé en partie : ses blocs nouveaux remontent s'ils prennent la largeur de l'écran. Un petit texte, un morceau d'une ligne ou d'une vignette, et ce qui touche un voisin resté là, changent sur place
      if (!tete && (v.r.l <= large || v.r.b - v.r.y < 40 || l.some(f => f.sur && f.r.y < v.r.b + 12 && f.r.b > v.r.y + 2))) return;
      t.neufs.push([v.el, q ? de(q) : y]);
    });
    const l = etages(row, bloc).map(a => { // ce qui est à côté, sur la même ligne, ne bouge pas ; la mosaïque et l'illustrateur en tête restent en place : leurs images se tournent
      const dedans = a !== bloc, t = { glisses: [], neufs: [], voiles: [], muet: dedans && a !== row };
      decide(voisins(suivants(a).filter(el => (dedans ? boite(el).y > (z.y + z.b) / 2 : !el.matches('.seal-mosa, .seal-mosa + *, .ill-hero'))).slice(0, 10), FOND), dedans ? dy : 0, dedans ? 0 : dy, true, t);
      return t;
    });
    suit([bloc], dy);
    for (const t of l) {
      t.glisses.forEach(([el, d]) => suit([el], d));
      t.voiles.forEach(([v, y, d]) => decouvre(v, y, d));
      if (!t.muet) t.neufs.slice(0, 10).forEach(([el, y], n) => monte([el], y, n));
    }
    return pareils;
  }
  // Un autre jeu est touché : les cartes à l'écran se tournent tout de suite, l'une après l'autre, face cachée. Elles montrent les nouvelles
  // quand elles sont prêtes (retourne). Si ça dure, elles ondulent un peu : on voit que ça travaille, sans rond qui tourne.
  const DOS = 'img/dos-callit.webp', dosPret = new Image(); dosPret.src = DOS;
  function tourne() {
    if (calme()) return Promise.resolve();
    const fins = []; let k = 0;
    for (const c of vues()) {
      if (c.querySelector('.og-tourne')) continue;
      const dos = new Image(); dos.decoding = 'sync'; dos.alt = ''; dos.className = 'og-dos og-tourne'; dos.src = DOS; c.appendChild(dos);
      const o = { duration: TOUR_MS, delay: SUITE_MS * Math.min(k, 10), easing: 'linear', fill: 'backwards' };
      dos.animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1, offset: .5 }, { opacity: 1 }], o);
      const a = c.animate(TOUR, o);
      c.animate([{ transform: 'perspective(700px) rotateY(0)', easing: 'ease-in-out' }, { transform: 'perspective(700px) rotateY(14deg)', offset: .25, easing: 'ease-in-out' }, { transform: 'perspective(700px) rotateY(0)', offset: .5 }, { transform: 'perspective(700px) rotateY(0)' }], { duration: 1500, delay: 1500 + 60 * k++, iterations: Infinity });
      fins.push(a.finished.catch(() => {}));
    }
    return Promise.all(fins);
  }
  const TEXTES = '#app .ex-n, #app .tdc-n, #app .tdc-pc, #app .ih-name, #app .ih-sub, #app .ih-max, #app .ih-row .num';
  const charge = im => im.complete && im.naturalWidth ? Promise.resolve() : new Promise(ok => { im.addEventListener('load', ok, { once: true }); setTimeout(ok, 900); });
  const RANGEES = ['#app .srch-ligne > .face', '#app > .set-tete > .chips'];
  const liste = () => { const y = document.querySelector('#app > .seal-year'), p = y && y.previousElementSibling; return !y ? null : p && !p.matches('.chips, .sect') ? p : y; };
  // Un nom laisse la place au suivant pendant que sa carte tourne : l'ancien s'efface en montant, le nouveau arrive derrière lui
  function relaie(avant, jeu) {
    const rang = new Map();
    document.querySelectorAll(TEXTES).forEach(el => {
      const i = rang.get(el.className) || 0; rang.set(el.className, i + 1);
      const v = avant.textes.filter(x => x.s === el.className)[i]; if (v ? v.h === el.innerHTML : !jeu) return;
      const delay = 160 + SUITE_MS * i, p = el.parentElement;
      const im = el.closest('a') && el.closest('a').querySelector('.cimg img:not(.og-dos)'), avec = a => { if (!im || im.complete) return a; a.pause(); charge(im).then(() => a.play()); return a; }; // son image n'est pas arrivée : il attend avec sa carte
      avec(el.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: delay + 200, easing: DOUX, fill: 'backwards' }));
      if (!v) return;
      if (getComputedStyle(p).position === 'static') p.style.position = 'relative';
      const g = v.el; g.classList.add('og-texte'); g.setAttribute('aria-hidden', 'true'); Object.assign(g.style, { left: v.x + 'px', top: v.y + 'px', width: v.l + 1 + 'px' }); p.appendChild(g);
      const a = avec(g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-9px)' }], { duration: 220, delay, easing: 'ease-in', fill: 'both' }));
      a.onfinish = a.oncancel = () => g.remove();
    });
  }
  // « Cartes / Scellés » et « International / Asie » n'existent que pour Pokémon : elles s'effacent ou arrivent à leur place, et la
  // liste des collections glisse jusqu'à la sienne
  function rangees(avant) {
    const l = liste(); if (l && avant.liste != null) suit([l, ...suivants(l)], ecart(avant.liste, l.getBoundingClientRect().top), 520);
    RANGEES.forEach((q, n) => {
      const el = document.querySelector(q), v = avant.rangees[n];
      if (el && !v) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 160, easing: 'ease-out', fill: 'backwards' });
      if (el || !v) return;
      const g = v.el, hote = n ? document.getElementById('app') : document.querySelector('#app .srch-ligne'); if (!hote) return;
      g.setAttribute('aria-hidden', 'true'); g.inert = true;
      if (n) { g.classList.add('og-face'); Object.assign(g.style, { left: v.r.left + 'px', top: v.r.top + 'px', width: v.r.width + 'px' }); }
      hote.appendChild(g);
      const a = g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' }); a.onfinish = a.oncancel = () => g.remove();
    });
  }
  // La place d'un texte dans ce qui le portera : sa ligne, sinon le premier bloc placé autour. Mesurés depuis ce bloc, les anciens prix des quatre
  // cartes d'un illustrateur sortaient de l'écran, et la barre du menu disparaissait 0,6 s (25/12/2026)
  const lieu = el => {
    const p = getComputedStyle(el.parentElement).display === 'contents' && el.offsetParent || el.parentElement, r = el.getBoundingClientRect(), q = p.getBoundingClientRect();
    return { x: r.left - q.left - p.clientLeft, y: r.top - q.top - p.clientTop, l: r.width };
  };
  function photo() {
    const m = new Map();
    for (const c of vues()) { const im = c.querySelector('.og-tourne') || c.querySelector('img'), g = genre(c); if (!m.has(g)) m.set(g, []); m.get(g).push(im && im.complete && im.naturalWidth ? im.currentSrc || im.src : ''); }
    const f = repere();
    const textes = [...document.querySelectorAll(TEXTES)].slice(0, 20).map(el => ({ s: el.className, el: el.cloneNode(true), h: el.innerHTML, ...lieu(el) }));
    return { m, textes, boites: boites().map(a => a.firstElementChild.cloneNode(true)), liste: f && liste() ? liste().getBoundingClientRect().top : null,
      rangees: RANGEES.map(q => { const e = f && document.querySelector(q); return e && { el: e.cloneNode(true), r: e.getBoundingClientRect() }; }), y: f ? f.getBoundingClientRect().top : null };
  }
  // Scellés : les boîtes de la mosaïque se tournent vers celles du type choisi (25/12/2026)
  const boites = () => [...document.querySelectorAll('#app .seal-mosa > a')].filter(a => { const r = a.getBoundingClientRect(); return a.firstElementChild && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; }).slice(0, 40);
  const photoDe = el => (el.matches('img') ? el : Object.assign(new Image(), { src: ((el.style.backgroundImage || '').match(/url\("?(.*?)"?\)/) || [])[1] || '' }));
  function tourneBoites(avant) {
    const l = boites(), mosa = document.querySelector('#app .seal-mosa'); if (!mosa) return;
    const pas = i => ({ duration: TOUR_MS, delay: 30 * Math.min(i, 14), easing: 'linear' });
    l.forEach((a, i) => {
      const n = a.firstElementChild, v = avant[i]; if (v && v.outerHTML === n.outerHTML) return;
      if (v) { v.classList.add('og-boite'); a.appendChild(v); }
      n.style.visibility = 'hidden';
      charge(photoDe(n)).then(() => {
        const o = pas(i), t = v ? a.animate(TOUR, o) : a.animate([{ transform: TOUR[2].transform }, { transform: 'none' }], { ...o, duration: TOUR_MS / 2, fill: 'backwards' }); // sans boîte avant elle, elle arrive de la tranche
        setTimeout(() => { n.style.visibility = ''; if (v) v.remove(); }, v ? o.delay + TOUR_MS / 2 : 0);
        t.oncancel = () => { n.style.visibility = ''; if (v) v.remove(); };
      });
    });
    avant.slice(l.length).forEach((v, i) => { const g = document.createElement('a'); g.setAttribute('aria-hidden', 'true'); g.appendChild(v); mosa.appendChild(g); const t = g.animate([TOUR[0], { transform: TOUR[1].transform }], { ...pas(l.length + i), duration: TOUR_MS / 2, fill: 'both' }); t.onfinish = t.oncancel = () => g.remove(); }); // moins de boîtes qu'avant
  }
  // Un écran redessiné en fond (courbes, cartes hors base arrivées) attend que les cartes aient fini de se retourner
  let vols = 0, file = [];
  const apres = fn => { if (vols) file.push(fn); else fn(); };
  const pose = () => { if (!vols || --vols) return; const l = file; file = []; l.forEach(f => f()); };
  // jeu : l'écran est le même avec un autre jeu ; le champ et les titres ne bougent pas, seuls les textes qui changent remontent
  function retourne(avant, jeu, pareils = new Set()) {
    if (!avant || calme()) return;
    // Si une ligne est apparue ou partie au-dessus, ce qui suit rejoint sa place d'un mouvement, au lieu de sauter
    const f = jeu && repere();
    if (f && avant.y != null) suit([f, ...suivants(f)], ecart(avant.y, f.getBoundingClientRect().top), 520);
    relaie(avant, jeu);
    if (jeu) rangees(avant);
    tourneBoites(avant.boites);
    if (jeu) monte([...document.querySelectorAll('#app .seal-coll .mid')].filter(el => el.getBoundingClientRect().top < innerHeight).slice(0, 20));
    const rang = new Map(), l = [];
    for (const c of vues()) { const g = genre(c), i = rang.get(g) || 0; rang.set(g, i + 1); if (![...pareils].some(el => el.contains(c))) l.push([c, (avant.m.get(g) || [])[i] || (jeu ? DOS : '')]); } // plus de cartes qu'avant : elles sortent aussi du dos
    releve(l);
  }
  // Chaque carte [emplacement, ancienne image] se tourne vers son image ; sans ancienne image, elle change tout de suite
  function releve(l) {
    if (calme()) return;
    let k = 0; setTimeout(() => { if (vols) { vols = 1; pose(); } }, 2800); // jamais bloqué par une image ou un écran parti
    for (const [c, old] of l) {
      const im = c.querySelector('img');
      if (!im || !old || old === im.src) continue;
      const dos = new Image(); dos.decoding = 'sync'; dos.alt = ''; dos.className = 'og-dos'; dos.src = old; c.appendChild(dos);
      const delai = SUITE_MS * Math.min(k++, 10); vols++;
      charge(im).then(() => {
        if (!c.isConnected) return pose();
        const o = { duration: TOUR_MS, delay: delai, easing: 'linear' };
        dos.animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { ...o, fill: 'forwards' });
        const a = c.animate(TOUR, o);
        a.onfinish = a.oncancel = () => { dos.remove(); pose(); };
      });
    }
  }
  // Ma collection, « Ranger par » (24/12/2026, Jérémie : « une sorte de clignotement ») : ce sont les mêmes cartes, rangées autrement.
  // Chacune glisse de son ancienne place à la nouvelle, avec son image déjà affichée (une image recréée reste vide un instant) ; les
  // titres des groupes laissent la place aux suivants. Une carte qui vient de plus loin que l'écran entre par son bord.
  const RANGE_MS = 560, corps = () => document.querySelector('#app #ce-body');
  const bas = r => r.top < innerHeight && r.bottom > 0;
  function cases() {
    const b = corps(); if (!b) return null;
    const m = new Map(), cartes = [];
    for (const el of b.querySelectorAll('.ce-grid > *, .ce-list > *')) {
      const im = el.querySelector('.cimg img'), k = el.getAttribute('href') || (im && im.dataset.key) || ''; if (!k) continue;
      const x = { el, im, r: el.getBoundingClientRect() }; cartes.push(x); (m.get(k) || m.set(k, []).get(k)).push(x);
    }
    return { m, cartes, tetes: [...b.querySelectorAll('.ce-g')].map(el => ({ el, r: el.getBoundingClientRect(), h: el.innerHTML })).filter(x => bas(x.r)) };
  }
  // Un élément de l'écran d'avant, posé où il était le temps de partir
  const fantome = (x, vers, o) => {
    const g = x.el; g.setAttribute('aria-hidden', 'true'); g.inert = true; g.classList.add('og-part');
    Object.assign(g.style, { left: x.r.left + 'px', top: x.r.top + 'px', width: x.r.width + 'px', height: x.r.height + 'px' }); corps().appendChild(g);
    const a = g.animate(vers, { fill: 'forwards', ...o }); a.onfinish = a.oncancel = () => g.remove();
  };
  function range(avant) {
    const apres = cases(); if (!apres) return;
    const reste = new Set(avant.cartes.filter(x => bas(x.r))), H = innerHeight; let n = 0;
    const l = apres.cartes.map(x => { const k = x.el.getAttribute('href') || x.im.dataset.key, f = avant.m.get(k), v = f && f.shift(); if (v) reste.delete(v); return { x, v }; });
    for (const { x, v } of l) {
      if (v && v.im && x.im && v.im.complete && v.im.naturalWidth && v.im.dataset.key === x.im.dataset.key) x.im.replaceWith(v.im);
      const ici = bas(x.r), la = v && bas(v.r); if (!ici && !la) continue;
      const dx = v ? v.r.left - x.r.left : 0;
      let dy = v ? v.r.top - x.r.top : H - x.r.top; // nouvelle à l'écran : elle monte du bas
      if (v && !la) dy = v.r.top < 0 ? -x.r.bottom : Math.min(dy, H - x.r.top); // elle vient de plus loin : du bord de l'écran
      if (Math.abs(dx) + Math.abs(dy) < 1) continue;
      const fin = ici ? 'none' : `translateY(${x.r.top > H ? Math.min(0, H - x.r.top) : -x.r.bottom}px)`;
      x.el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: fin }], { duration: RANGE_MS, delay: 10 * Math.min(n++, 12), easing: LENT, fill: 'backwards' });
    }
    for (const x of reste) fantome(x, [{ transform: 'none' }, { transform: `translateY(${H - x.r.top}px)` }], { duration: RANGE_MS, easing: LENT });
    const memes = new Set(avant.tetes.map(t => t.h + Math.round(t.r.top)));
    for (const t of apres.tetes) if (!memes.has(t.h + Math.round(t.r.top))) t.el.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: 240, easing: DOUX, fill: 'backwards' });
    const la2 = new Set(apres.tetes.map(t => t.h + Math.round(t.r.top)));
    for (const t of avant.tetes) if (!la2.has(t.h + Math.round(t.r.top))) fantome(t, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-9px)' }], { duration: 200, easing: 'ease-in' });
  }
  // L'écran est redessiné pendant que la pastille glisse (jeu déjà en mémoire) : elle continue sur la nouvelle rangée
  function reprise() {
    const p = enCours; if (!p || p.row.isConnected) return;
    const r = retrouve(p.k)[0], v = r && items(r)[p.i];
    if (v && actif(v)) glisse(r, p.de, v, p.ancienL, p.i, p.k, p.a.currentTime);
  }
  /* La ligne sous les onglets de Ma collection : le jeu, le dossier, le total (25/12/2026). L'écran est redessiné à chaque choix ; ce qui n'a pas
     changé ne bouge pas, un texte laisse la place au suivant dans son bouton, qui prend sa nouvelle largeur en poussant doucement son voisin. */
  const LIGNE_MS = 280, clefLigne = el => el.dataset.act || 'total';
  const lireLigne = () => new Map([...document.querySelectorAll('#app .ce-ligne > :not(.og-texte)')].map(el => { // sans les textes en train de partir
    const c = el.cloneNode(true); c.querySelectorAll('.og-texte').forEach(x => x.remove()); c.querySelectorAll('[style]').forEach(x => x.removeAttribute('style'));
    return [clefLigne(el), { el, c, h: c.innerHTML, og: [...el.children].map(e => [e.offsetLeft, e.offsetWidth]), r: el.getBoundingClientRect() }];
  }));
  let ligneAvant = null;
  function ligne() { // appelée pendant que le nouvel écran se prépare : l'ancien est encore là
    if (calme()) return;
    const t = performance.now(), av = lireLigne(), h = [...av.values()].map(x => x.h).join('|');
    const suite = ligneAvant && t - ligneAvant.t < LIGNE_MS && ligneAvant.h === h ? ligneAvant : null; // redessiné en plein mouvement : il continue
    if (!suite && !document.querySelector('#app .ce-seg')) return; // on arrive d'un autre écran
    const de = suite ? suite.av : av, deja = suite ? t - suite.t : 0;
    queueMicrotask(() => {
      const ap = lireLigne(); if (!ap.size) return;
      const va = (el, k, o) => { const a = el.animate(k, { duration: LIGNE_MS, easing: DOUX, fill: 'backwards', ...o }); a.currentTime = deja; return a; };
      const sort = (g, hote, x, y, l) => {
        g.classList.add('og-texte'); g.setAttribute('aria-hidden', 'true'); g.inert = true; Object.assign(g.style, { left: x + 'px', top: y + 'px', width: l + 1 + 'px', margin: 0 }); hote.appendChild(g);
        const a = va(g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-9px)' }], { duration: 130, easing: 'ease-in', fill: 'both' }); a.onfinish = a.oncancel = () => g.remove();
      };
      const entre = el => va(el, [{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 230, delay: 110 });
      const hote = document.querySelector('#app .ce-ligne'), H = hote.getBoundingClientRect(); let change = false;
      for (const [k, x] of ap) {
        const v = de.get(k); if (v && v.h === x.h) continue;
        change = true; if (!v) { entre(x.el); continue; }
        if (k === 'total') { sort(v.c.cloneNode(true), hote, v.r.left - H.left, x.r.top - H.top, v.r.width); entre(x.el); continue; }
        const l0 = [...v.c.children].filter(e => e.tagName === 'SPAN'), l1 = [...x.el.children].filter(e => e.tagName === 'SPAN');
        l1.forEach((e, i) => { const o = l0[i]; if (o && o.innerHTML === e.innerHTML) return; if (o) sort(o.cloneNode(true), x.el, v.og[i][0], e.offsetTop, v.og[i][1]); entre(e); });
        if (Math.abs(v.r.width - x.r.width) > 1) { l1[0].style.textOverflow = 'clip'; const a = va(x.el, [{ width: v.r.width + 'px' }, { width: x.r.width + 'px' }]); a.onfinish = a.oncancel = () => { l1[0].style.textOverflow = ''; }; } // pas de « Cade… » pendant qu'il s'élargit
      }
      for (const [k, v] of de) if (!ap.has(k)) { change = true; sort(v.c.cloneNode(true), hote, v.r.left - H.left, (H.height + parseFloat(getComputedStyle(hote).paddingTop) - v.r.height) / 2, v.r.width - 1); }
      ligneAvant = change ? { t: t - deja, av: de, h: [...ap.values()].map(x => x.h).join('|') } : null;
    });
  }
  // Le jeu touché s'écrit tout de suite dans son bouton, sans attendre que ses cartes soient téléchargées
  function nomme(sel, nom) {
    const b = document.querySelector(sel), t = b && b.querySelector('span'); if (!t || t.textContent === nom) return;
    ligne(); t.textContent = nom;
  }
  // Un choix fait dans une feuille (un dossier de « Mes envies ») : même règle que pour un onglet, seul ce qui change bouge
  function choix(sel, fn) {
    const row = document.querySelector(sel); if (!row || calme()) return fn();
    const avant = photo(), suite = memoire(row), haut = row.getBoundingClientRect().top, y0 = scrollY, t0 = performance.now();
    fn(); const r = document.querySelector(sel); if (!r) return;
    tiens(r, haut, y0, t0); retourne(avant, false, place(r, haut, suite));
  }
  window.CallItOnglets = { photo, tourne, retourne, releve, reprise, apres, tiens, ligne, nomme, choix };
  document.addEventListener('click', e => {
    for (const [el, x] of LONGS) if (el.contains(e.target)) x.c = performance.now(); // l'onglet touché mène peut-être à une autre page, avec la même rangée
    if (calme()) return;
    const it = e.target.closest && e.target.closest('a, button'); if (!it || it.dataset.ogRelance) return;
    const row = it.parentElement; if (!row || !row.matches(ROW)) return;
    const l = items(row), i = l.indexOf(it), olds = l.filter(actif);
    if (i < 0 || olds.length !== 1 || olds[0] === it || !memeSorte(it, olds[0], row)) return;
    const d0 = olds[0].getBoundingClientRect(), de = { i: l.indexOf(olds[0]), left: d0.left, top: d0.top, width: d0.width, haut: row.getBoundingClientRect().top }, k = signe(row), ancienL = row.scrollLeft, y0 = scrollY;
    // Un autre jeu : ses cartes arrivent plus tard, switchGame (app.js) les retourne lui-même. Une rangée data-og-seul anime son contenu.
    const seul = it.dataset.act === 'gamechip' || !!row.closest('[data-og-seul]'), rang = row.closest('.ce-grp') ? cases() : null, avant = seul || rang ? null : photo(), suite = avant && memoire(row);
    if (it.tagName === 'A' || !seul) { window.ogSansFondu = true; setTimeout(() => { window.ogSansFondu = false; }, 600); } // l'onglet mène à une autre adresse (lien, ou bouton comme « À revendre / Vendues ») : la page ne glisse pas, le contenu change sur place
    const t0 = performance.now();
    let fait = false;
    // On guette le nouvel affichage dès qu'il est posé (avant que l'écran ne soit peint), sinon on voit une image
    // du nouveau contenu en entier puis il disparaît pour revenir en glissant : le « flash ».
    const essaie = () => {
      if (fait) return true;
      const rows = row.isConnected ? [row] : retrouve(k);
      for (const r of rows) {
        const l2 = items(r), v = l2[i];
        if (v && actif(v) && l2.filter(actif).length === 1) { fait = true; obs.disconnect(); tiens(r, de.haut, y0, t0); glisse(r, de, v, ancienL, i, k); if (rang) range(rang); if (avant) retourne(avant, false, place(r, de.haut, suite)); return true; }
      }
      return false;
    };
    const obs = new MutationObserver(() => { essaie(); });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-selected'] });
    const cherche = () => { if (essaie()) return; if (performance.now() - t0 < 500) requestAnimationFrame(cherche); else obs.disconnect(); };
    requestAnimationFrame(cherche);
  }, true);
})();
