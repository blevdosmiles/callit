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
  // Une carte qui se tourne : elle part et arrive en douceur (24/12/2026 : « trop brusque » à 260 ms)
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
  // Le contenu change sur place (24/12/2026, plus de glissement) : rien ne part sur le côté. Les cartes visibles se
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
  /* Seul ce qui change bouge (25/12/2026 : « un effet un peu inutile sur eBay etc »). Dans « Vendre », toucher une langue faisait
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
  const DOS = surSite('img/dos-callit.webp'), dosPret = new Image(); dosPret.src = DOS;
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
  const TEXTES = '#app .ex-n, #app .tdc-n, #app .tdc-pc, #app .ih-name, #app .ih-sub, #app .ih-max, #app .ih-row .num, #app .ih-n, #app .ih-s';
  const charge = im => im.complete && im.naturalWidth ? Promise.resolve() : new Promise(ok => { im.addEventListener('load', ok, { once: true }); setTimeout(ok, 900); });
  const RANGEES = ['#app .srch-ligne > .face', '#app > .set-tete > .chips'];
  const liste = () => { const y = document.querySelector('#app > :is(.seal-year, .set-an)'), p = y && y.previousElementSibling; return !y ? null : p && !p.matches('.chips, .sect') ? p : y; };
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
    if (jeu) monte([...document.querySelectorAll('#app :is(.seal-coll .mid, .set-nom)')].filter(el => el.getBoundingClientRect().top < innerHeight).slice(0, 20));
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
  // Ma collection, « Ranger par » (24/12/2026 : « une sorte de clignotement ») : ce sont les mêmes cartes, rangées autrement.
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
  function ranger(fn) { const avant = calme() ? null : cases(); fn(); if (avant) range(avant); }
  // L'écran est redessiné pendant que la pastille glisse (jeu déjà en mémoire) : elle continue sur la nouvelle rangée
  function reprise() {
    const p = enCours; if (!p || p.row.isConnected) return;
    const r = retrouve(p.k)[0], v = r && items(r)[p.i];
    if (v && actif(v)) glisse(r, p.de, v, p.ancienL, p.i, p.k, p.a.currentTime);
  }
  /* Ma collection (25/12/2026) : la valeur, puis la ligne du jeu, du dossier et du total. L'écran est redessiné à chaque choix ; ce qui n'a pas
     changé ne bouge pas. Un texte tourne comme un compteur : le nouveau pousse l'ancien, sans fondu (« un peu clignotant »). */
  /* Une seule durée et une seule courbe pour tout ce qui bouge ensemble (26/12/2026 : « des petits à-coups », « un petit ralenti ») : avec des
     durées de 340, 400, 480 et 560 ms, chaque morceau s'arrêtait à son tour, et la longue fin de courbe se voyait comme un ralenti. */
  const PASSE_MS = 480, FLUIDE = 'cubic-bezier(.4,0,.5,1)', FLUIDE_INV = 'cubic-bezier(.5,0,.6,1)';
  const LIGNE_MS = PASSE_MS, LIGNE = '#app .pad.ce-ligne' /* la ligne de l'écran, pas celles du bloc « Chez un même vendeur », dont les boutons traversaient la rangée en quittant Mes envies (29/12/2026) */, VALEURS = ['#app .ce-big', '#app #ce-chg', '#app #ce-pv'];
  const net = el => { const c = el.cloneNode(true); c.querySelectorAll('.og-rg').forEach(x => x.remove()); c.querySelectorAll('.og-r').forEach(x => x.replaceWith(...x.childNodes)); c.querySelectorAll('[style]').forEach(x => x.removeAttribute('style')); return c; };
  // Le « rideau » (choix du 25/12/2026, parmi quatre) : un même bord passe de gauche à droite, le nouveau texte derrière lui, l'ancien devant
  const TEXTE_MS = PASSE_MS;
  function rideau(n, g) {
    const a = n.getBoundingClientRect(), b = g.getBoundingClientRect(), L = Math.min(a.left, b.left), R = Math.max(a.right, b.right), o = { duration: TEXTE_MS, easing: FLUIDE, fill: 'both' };
    const neuf = x => `inset(-4px ${a.right - x}px -4px -400px)`, vieux = x => `inset(-4px -400px -4px ${x - b.left}px)`;
    return [n.animate([{ clipPath: neuf(L) }, { clipPath: neuf(R) }], o), g.animate([{ clipPath: vieux(L) }, { clipPath: vieux(R) }], o)];
  }
  // de : le texte d'avant ; o.l : sa largeur, si l'élément doit passer en douceur de l'une à l'autre ; o.droite : aligné à droite ; o.deja : temps déjà passé
  function roule(el, de, o = {}) {
    if (!el || calme()) return;
    const l1 = el.getBoundingClientRect().width, n = document.createElement('span'), g = document.createElement('span');
    n.className = 'og-r'; g.className = 'og-r og-rg'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = de; if (o.st) g.style.cssText = o.st; n.append(...el.childNodes); el.append(n, g);
    el.classList.add('og-roule'); if (o.droite) el.classList.add('og-droite');
    if (o.r) { const b = g.getBoundingClientRect(), d = o.r.top + o.r.height / 2 - b.top - b.height / 2; if (Math.abs(d) < 9) g.style.top = d + 'px'; } // il part d'où il était, au pixel près
    const t = { duration: TEXTE_MS, easing: FLUIDE }, l = rideau(n, g);
    if (o.l && Math.abs(o.l - l1) > 1) l.push(el.animate([{ width: o.l + 'px' }, { width: l1 + 'px' }], t)); // les voisins suivent
    if (o.deja) l.forEach(x => { x.currentTime = o.deja; });
    Promise.all(l.map(x => x.finished.catch(() => {}))).then(() => { g.remove(); if (n.parentNode) n.replaceWith(...n.childNodes); el.classList.remove('og-roule', 'og-droite'); if (o.fin) o.fin(); });
  }
  // Un bloc qui arrive ou qui part se déroule derrière un bord fixe (dy : vers le bas, dx : de la gauche), sans fondu. Rend le mouvement
  function deroule(el, r, hote, { sort, dx, deja, ms, pos = 'fixed' }) {
    const c = document.createElement('div'), g = sort ? el : el.cloneNode(true); c.className = 'og-volet'; c.setAttribute('aria-hidden', 'true'); c.inert = true;
    c.append(g); Object.assign(g.style, { margin: 0, width: r.w + 'px', height: r.h + 'px', visibility: 'visible' }); Object.assign(c.style, { position: pos, left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    hote.append(c); if (!sort) el.style.visibility = 'hidden';
    let x0 = r.x; if (dx) { // il passe entièrement derrière son voisin de gauche, dans une fenêtre qui commence au milieu de celui-ci : il ne ressort pas de l'autre côté
      const H = hote.getBoundingClientRect(), p = [...hote.children].filter(e => e !== c && !e.matches('.og-volet, .og-depart, .ce-total, #ce-count')).map(e => e.getBoundingClientRect()).filter(q => q.right - H.left <= r.x + 1).pop();
      if (p) x0 = p.left - H.left + p.width / 2; Object.assign(c.style, { left: x0 + 'px', width: r.x + r.w - x0 + 'px' }); Object.assign(g.style, { position: 'absolute', left: r.x - x0 + 'px', top: 0 });
    }
    const f = dx ? 'translateX' : 'translateY', d = dx ? r.w + 30 : r.h, o = { duration: ms || LIGNE_MS, easing: dx ? FLUIDE : LENT, fill: 'both', direction: sort ? 'normal' : 'reverse' };
    if (!sort) o.easing = dx ? FLUIDE_INV : 'cubic-bezier(.75,0,.55,.95)'; // la même courbe, à l'envers
    const a = (dx ? g : c).animate([{ transform: 'none' }, { transform: `${f}(${-d}px)` }], o), b = dx ? null : g.animate([{ transform: 'none' }, { transform: `${f}(${d}px)` }], o);
    if (deja) { a.currentTime = deja; if (b) b.currentTime = deja; }
    a.onfinish = a.oncancel = () => { c.remove(); if (!sort) el.style.visibility = ''; };
  }
  const clefLigne = el => el.dataset.act || el.dataset.og || 'total'; // data-og : la recherche et « Filtres » de Mes cartes (29/12/2026)
  const lireLigne = () => new Map([...document.querySelectorAll(LIGNE + ' > :not(.og-volet, .og-depart)')].map(el => { const c = net(el); const s = getComputedStyle(el); return [clefLigne(el), { el, c, st: `color:${s.color};font-size:${s.fontSize}`, h: c.innerHTML, l: [...el.children].map(e => e.getBoundingClientRect().width), r: el.getBoundingClientRect() }]; }));
  let ligneAvant = null;
  function ligne() { // appelée pendant que le nouvel écran se prépare : l'ancien est encore là
    if (calme()) return;
    const t = performance.now(), av = lireLigne(), h = [...av.values()].map(x => x.h).join('|');
    const suite = ligneAvant && t - ligneAvant.t < LIGNE_MS && ligneAvant.h === h ? ligneAvant : null; // redessiné en plein mouvement : il continue
    if (!suite && !document.querySelector('#app .ce-seg')) return; // on arrive d'un autre écran
    const de = suite ? suite.av : av, deja = suite ? t - suite.t : 0, vals = suite ? suite.vals : VALEURS.map(q => { const e = document.querySelector(q); return e && { h: net(e).innerHTML, l: e.getBoundingClientRect().width }; });
    queueMicrotask(() => {
      const ap = lireLigne(), hote = document.querySelector(LIGNE); if (!hote) return;
      const H = hote.getBoundingClientRect(), haut = parseFloat(getComputedStyle(hote).paddingTop), dans = (r, y) => ({ x: r.left - H.left, y: y == null ? r.top - H.top : y, w: r.width, h: r.height }); let change = false;
      const attend = !!document.querySelector(VALEURS[1] + ' .ce-wait'), connu = () => !!(window.CallItCollection && window.CallItCollection.change && window.CallItCollection.change()); // la pastille du titre (#ce-pv) attend avec son mouvement
      VALEURS.forEach((q, i) => { const e = document.querySelector(q); if (!e || !vals[i] || net(e).innerHTML === vals[i].h) return; change = true;
        const w = i === 2 ? attend : e.querySelector('.ce-wait'), h = e.innerHTML; if (!w) return roule(e, vals[i].h, { deja, l: i ? 0 : vals[i].l });
        e.innerHTML = vals[i].h; setTimeout(() => { if (e.isConnected && net(e).innerHTML === vals[i].h && !(i === 2 && connu())) { e.innerHTML = h; roule(e, vals[i].h); } }, 700); // son évolution se calcule : l'ancienne attend la nouvelle (callit:curve)
      });
      for (const [k, x] of ap) {
        const v = de.get(k); if (v && v.h === x.h) continue;
        change = true;
        if (k === 'total') { roule(x.el, v ? v.c.innerHTML : '', { deja, droite: true, st: v && v.st, r: v && v.r }); continue; }
        if (!v) { deroule(x.el, dans(x.r), hote, { dx: true, deja, pos: 'absolute' }); continue; }
        const s = c => [...c.children].filter(e => e.tagName === 'SPAN'), l0 = s(v.c);
        s(x.el).forEach((e, i) => { if (l0[i] && l0[i].innerHTML !== e.innerHTML) roule(e, l0[i].innerHTML, { deja, l: v.l[i] }); });
      }
      for (const [k, v] of de) if (!ap.has(k)) {
        change = true; const y = haut + (H.height - haut - v.r.height) / 2;
        if (k !== 'total') { deroule(v.c, dans(v.r, y), hote, { sort: true, dx: true, deja, pos: 'absolute' }); continue; }
        const e = document.createElement('span'); e.className = v.c.className + ' og-depart'; e.style.top = y + 'px'; hote.append(e); roule(e, v.c.innerHTML, { deja, droite: true, st: v.st, r: v.r, fin: () => e.remove() });
      }
      ligneAvant = change ? { t: t - deja, av: de, vals, h: [...ap.values()].map(x => x.h).join('|') } : null;
    });
  }
  // Le jeu touché s'écrit tout de suite dans son bouton, sans attendre que ses cartes soient téléchargées
  function nomme(sel, nom) {
    const b = document.querySelector(sel), t = b && b.querySelector('span'); if (!t || net(t).textContent === nom) return;
    ligne(); t.textContent = nom;
  }
  /* « Mes envies », un autre dossier ou un autre jeu : les cartes gardées glissent à leur nouvelle place, les autres partent ou arrivent en se
     tournant, et « Chez un même vendeur » se replie ou se déplie pendant que la suite l'accompagne. Avant, tout sautait d'un coup. */
  const ENV_MS = 460, tranche = 'perspective(900px) rotateY(90deg)';
  const cartesEnvies = () => [...document.querySelectorAll('#app > .grid > .tile')].map(el => ({ el, k: el.getAttribute('href'), im: el.querySelector('.cimg img'), r: el.getBoundingClientRect() }));
  const vendeur = () => { const e = document.querySelector('#app #lv-box'); return e && !e.hidden && e.offsetHeight ? { el: e, r: e.getBoundingClientRect() } : null; };
  const suiteEnvies = () => { const v = document.querySelector('#app #lv-box') || document.querySelector(LIGNE); return v ? suivants(v) : []; };
  const resteEnvies = () => suiteEnvies().filter(el => !el.matches('.grid, .og-part, .og-volet'));
  const envies = () => (calme() || document.getElementById('app').dataset.r !== 'envies' ? null : { c: cartesEnvies(), v: vendeur(), s: resteEnvies().map(el => ({ el, r: el.getBoundingClientRect() })) });
  // Sous une carte qui change, son texte tourne avec elle : l'ancien jusqu'à la tranche, puis le nouveau
  function texteTourne(x, v, i) {
    const dit = el => [...el.children].filter(e => !e.matches('.cimg, .heart, button')), ap = dit(x.el), av = dit(v.el).map(net); if (!ap.length || !av.length) return;
    const cache = e => { e.style.display = 'none'; }, o = { duration: TOUR_MS, delay: SUITE_MS * Math.min(i, 10), easing: 'linear' };
    ap.forEach(cache); av.forEach(e => x.el.append(e));
    charge(x.im || new Image()).then(() => {
      av.forEach(e => e.animate(TOUR, o));
      setTimeout(() => {
        const s = resteEnvies(), y = s.map(el => el.offsetTop);
        av.forEach(e => e.remove()); ap.forEach(e => { e.style.display = ''; const a = e.animate(TOUR, { ...o, delay: 0 }); a.currentTime = TOUR_MS / 2; });
        s.forEach((el, n) => { const d = y[n] - el.offsetTop; if (d) el.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 260, easing: DOUX, composite: 'add' }); });
      }, o.delay + TOUR_MS / 2);
    });
  }
  function bouge(av, jeu) { // rend les cartes dont l'image ne doit pas se tourner une deuxième fois
    const app = document.getElementById('app'), ap = envies(), faites = new Set(); if (!av || !ap) return faites;
    const vu = r => r.top < innerHeight && r.bottom > 0, o = { duration: ENV_MS, easing: LENT, fill: 'backwards' }, fx = r => ({ x: r.left, y: r.top, w: r.width, h: r.height });
    if (av.v && !ap.v) deroule(net(av.v.el), fx(av.v.r), app, { sort: true, ms: ENV_MS }); else if (ap.v && !av.v) deroule(ap.v.el, fx(ap.v.r), app, { ms: ENV_MS });
    const reste = [...av.c];
    for (const [i, x] of ap.c.entries()) {
      const j = jeu ? (av.c[i] ? 0 : -1) : reste.findIndex(v => v.k === x.k), v = j < 0 ? null : jeu ? av.c[i] : reste.splice(j, 1)[0];
      if (!v) { faites.add(x.el); if (vu(x.r)) x.el.animate([{ transform: tranche }, { transform: 'perspective(900px) rotateY(0)' }], { ...o, duration: 320, delay: 120 + SUITE_MS * Math.min(i, 8) }); continue; }
      if (!jeu) { faites.add(x.el); if (v.im && x.im && v.im.complete && v.im.naturalWidth && v.im.dataset.key === x.im.dataset.key) x.im.replaceWith(v.im); }
      const dx = v.r.left - x.r.left, dy = v.r.top - x.r.top; if ((vu(v.r) || vu(x.r)) && Math.abs(dx) + Math.abs(dy) > 1) x.el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], o);
      if (jeu && vu(x.r)) texteTourne(x, v, i);
    }
    (jeu ? av.c.slice(ap.c.length) : reste).filter(v => vu(v.r)).forEach((v, i) => { // elles partent de là où elles étaient
      const c = document.createElement('div'); c.className = 'og-part grid og-seule'; c.setAttribute('aria-hidden', 'true'); c.inert = true; Object.assign(c.style, { left: v.r.left + 'px', top: v.r.top + 'px', width: v.r.width + 'px' }); c.append(v.el); app.append(c);
      const a = v.el.animate([{ transform: 'perspective(900px) rotateY(0)' }, { transform: tranche }], { duration: 240, delay: 30 * Math.min(i, 8), easing: 'ease-in', fill: 'both' }); a.onfinish = a.oncancel = () => c.remove();
    });
    // « Scellés » : le bloc suit les cartes ; s'il n'y était pas, il monte du bas de l'écran, et il y redescend quand il part
    const n = ap.s.length === av.s.length, loin = r => Math.max(0, innerHeight - r.top) + 'px';
    if (n) ap.s.forEach((x, i) => { const d = av.s[i].r.top - x.r.top; if (Math.abs(d) > 1 && (vu(x.r) || vu(av.s[i].r))) x.el.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], o); });
    else {
      const h = l => (l[0] ? loin(l[0].r) : 0);
      ap.s.filter(x => vu(x.r)).forEach(x => x.el.animate([{ transform: `translateY(${h(ap.s)})` }, { transform: 'none' }], o));
      if (!ap.s.length) av.s.filter(x => vu(x.r)).forEach(x => { const g = net(x.el); g.classList.add('og-part'); g.setAttribute('aria-hidden', 'true'); g.inert = true; Object.assign(g.style, { left: x.r.left + 'px', top: x.r.top + 'px', width: x.r.width + 'px' }); app.append(g); const a = g.animate([{ transform: 'none' }, { transform: `translateY(${h(av.s)})` }], { ...o, fill: 'both' }); a.onfinish = a.oncancel = () => g.remove(); });
    }
    return faites;
  }
  /* D'un onglet de Ma collection à l'autre (25/12/2026). Règles : la vague est pour une valeur qui change, jamais pour un écran entier ;
     quand l'affichage change, les éléments se réorganisent. Chaque bloc a une place avant et une place après : ce qui reste glisse, ce qui part se
     replie, ce qui arrive s'ouvre, tous ensemble et sans jamais se recouvrir. Une image qu'on suit ne devient pas une autre en route : la même carte
     voyage, les autres se tournent à leur place. Vers « Mes classeurs », le classeur s'ouvre, les cartes s'y posent, il se referme. */
  const bord = () => { const l = document.querySelector(LIGNE), s = document.querySelector('#app .ce-seg'); return l || (s && s.closest('#app > *')); };
  // cœur, langue, nombre : ils voyagent avec leur carte (copiés avec leur style, qui dépend de l'endroit)
  const PORTE = ['display', 'width', 'height', 'padding', 'color', 'backgroundColor', 'border', 'borderRadius', 'font', 'letterSpacing', 'boxShadow', 'alignItems', 'justifyContent', 'zIndex', 'boxSizing'];
  const autour = c => [...c.querySelectorAll('.badge'), ...[...(c.closest('.tile, .ce-t') || c).children].filter(e => e.matches('.heart, .ce-qty, .badge'))].map(e => { const s = getComputedStyle(e); return { e, r: e.getBoundingClientRect(), s: Object.fromEntries(PORTE.map(p => [p, s[p]])) }; }).filter(b => b.r.width);
  const cible = () => [...document.querySelectorAll('#app .cimg')].filter(c => !c.closest('#lv-box, .og-vol')).map(c => ({ c, k: c.closest('.mc-cover'), r: (c.closest('.mc-cover') || c).getBoundingClientRect(), im: c.querySelector('img'), m: (s => [parseFloat(s.paddingTop) || 0, (parseFloat(s.borderTopLeftRadius) || 0) * (/^[\d.]+%/.test(s.borderTopLeftRadius) ? c.offsetWidth / 100 : 1), s.backgroundColor])(getComputedStyle(c)) })).filter(x => x.r.width > 20 && x.r.bottom > 0 && x.r.top < innerHeight - 40).slice(0, 12).map(x => ({ ...x, a: x.k ? [] : autour(x.c) }));
  // les blocs visibles, de haut en bas : on descend dans ce qui est haut, jusqu'à une rangée, une ligne ou un cadre
  const blocs = l => {
    const out = [], met = (els, top) => out.push({ els, y: Math.min(...els.map(e => e.getBoundingClientRect().top)), b: Math.max(...els.map(e => e.getBoundingClientRect().bottom)), hauts: [top], g: els.some(e => [...e.querySelectorAll('.cimg')].some(c => !c.closest('.thumb, .mc-cover, #lv-box'))) });
    const va = (el, top) => {
      const q = el.getBoundingClientRect(); if (!q.height || q.top >= innerHeight) return;
      const s = getComputedStyle(el), cadre = s.backgroundColor !== 'rgba(0, 0, 0, 0)', rangs = []; let bas = -1e9;
      if (!cadre && q.height > 90) for (const k of [...el.children]) { const z = k.getBoundingClientRect(); if (!z.height || /absolute|fixed/.test(getComputedStyle(k).position)) continue; if (z.top >= bas - 2) rangs.push([k]); else rangs[rangs.length - 1].push(k); bas = Math.max(bas, z.bottom); }
      if (rangs.length > 1 || (rangs.length && rangs[0].length === 1)) rangs.forEach(g => g.length === 1 ? va(g[0], top) : g[0].getBoundingClientRect().top < innerHeight && met(g, top)); else met([el], top);
    };
    l.forEach(x => va(x.el, x));
    const titre = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let t = w.nextNode(); while (t && !t.data.trim()) t = w.nextNode(); return t && parseFloat(getComputedStyle(t.parentNode).fontSize) >= 17; }; out.forEach(o => { o.titre = titre(o.els[0]); }); // un titre ouvre un bloc
    return out.map(o => ({ ...o, cle: cleDe(o.els) }));
  };
  const cleDe = els => els.map(e => { const c = e.cloneNode(true); c.querySelectorAll('.cimg').forEach(i => i.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); }).join('|'); // sans le nom écrit derrière une image, retiré une fois l'image arrivée
  // peu de blocs, mais entiers : ce qui se touche bouge ensemble (un titre et ses lignes, une liste) ; une rangée de cartes reste seule, et ce qui est pareil des deux côtés aussi (il ne bouge pas)
  const groupe = (l, autres) => {
    const gros = []; for (const x of l) { const o = { ...x, els: [...x.els], hauts: [...x.hauts], pareil: x.cle.length > 8 && autres.some(z => z.cle === x.cle) }, p = gros[gros.length - 1]; if (p && !p.g && !o.g && !p.pareil && !o.pareil && !o.titre && o.y - p.b < 30) { p.els.push(...o.els); p.y = Math.min(p.y, o.y); p.b = Math.max(p.b, o.b); if (!p.hauts.includes(o.hauts[0])) p.hauts.push(...o.hauts); p.cle += '|' + o.cle; } else gros.push(o); }
    return gros;
  };
  const hauts = l => l.map(el => ({ el, r: el.getBoundingClientRect(), t: el.firstElementChild && el.firstElementChild.getBoundingClientRect().top, bas: sous(el) })).filter(x => x.r.height && x.r.top < innerHeight);
  const sous = (el, n = 0) => n > 4 ? [] : [...el.children].flatMap(k => { const q = k.getBoundingClientRect(); return q.top > innerHeight + 40 ? [k] : q.bottom > innerHeight ? sous(k, n + 1) : []; }); // hors de l'écran : pas la peine de le copier
  const avantPassage = () => {
    const b = bord(); if (!b) return null; const li = document.querySelector(LIGNE), h = hauts(suivants(b)), hl = li ? hauts([li]) : [];
    return { l: !!li, h, hl, b: blocs(h), bl: blocs(hl), c: cible() };
  };
  // posés hors de #app : l'écran peut être refait pendant le passage (la liste des decks qui arrive) ; un autre écran les retire
  const balaie = () => document.querySelectorAll('.og-scene, .og-vol').forEach(x => x.remove());
  let pour = ''; addEventListener('hashchange', () => { if (location.hash !== pour) balaie(); }); // il arrive après le passage
  // ce qui voyage : la même carte des deux côtés, ou les cartes qui entrent dans le classeur ou en sortent (pas les vignettes des decks)
  const partants = (o, n, cl, cl0) => {
    const l = x => x.filter(e => !e.k), grand = x => l(x).filter(e => !e.c.closest('.thumb'));
    if (cl && cl0) return [[], []]; if (cl) return [grand(o), []]; if (cl0) return [[], grand(n)];
    const O = [], N = [], reste = l(o); for (const x of l(n)) { const i = reste.findIndex(e => e.im && x.im && e.im.src === x.im.src); if (i >= 0) { O.push(reste.splice(i, 1)[0]); N.push(x); } }
    return [O, N];
  };
  function passage(av) {
    const b = bord(); if (!av || !b) return;
    const li = document.querySelector(LIGNE), deux = av.l && !!li, y = deux ? b.getBoundingClientRect().bottom : document.querySelector('#app .ce-seg').getBoundingClientRect().bottom + 4, H = innerHeight - y; if (H < 40) return;
    const N0 = cible(), O0 = av.c, cl = N0.find(x => x.k), cl0 = O0.find(x => x.k), [O, N] = partants(O0, N0, cl, cl0);
    const h1 = hauts(suivants(b)), a0 = deux ? av.b : [...av.bl, ...av.b], a1 = [...(!deux && li ? blocs(hauts([li])) : []), ...blocs(h1)], avant = groupe(a0, a1), apres = groupe(a1, a0);
    const ms = { duration: PASSE_MS, easing: FLUIDE, fill: 'both' };
    // l'ordre commun : ce qui est pareil des deux côtés sert de repère, le reste s'intercale un à un
    const L = []; { let i = 0; const met = (o, n) => { for (let k = 0; k < Math.max(o.length, n.length); k++) { if (n[k]) L.push({ n: n[k] }); if (o[k]) L.push({ o: o[k] }); } };
      let i0 = 0; apres.forEach((n, j) => { const k = avant.findIndex((o, q) => q >= i0 && n.pareil && o.cle === n.cle); if (k < 0) return; met(avant.slice(i0, k), apres.slice(i, j)); L.push({ o: avant[k], n }); i0 = k + 1; i = j + 1; }); met(avant.slice(i0), apres.slice(i)); }
    const fin = (l, d) => l.length ? Math.max(...l.map(x => x.b)) + 12 : d, f0 = Math.max(y, fin(avant, y)), f1 = Math.max(y, fin(apres, y));
    { let s0 = f0, s1 = f1; for (const x of [...L].reverse()) { x.y0 = x.o ? Math.min(s0, x.o.y) : s0; x.y1 = x.n ? Math.min(s1, x.n.y) : s1; x.h0 = s0 - x.y0; x.h1 = s1 - x.y1; s0 = x.y0; s1 = x.y1; } }
    const placeDe = (c, s) => L.find(x => x[s] && x[s].els.some(e => e.contains(c)));
    // les cartes : la même voyage, les autres se tournent là où elles sont ; dans les blocs, leur place reste vide pendant ce temps
    const seules = (l, pris) => l.filter(x => !x.k && !pris.includes(x) && !x.c.closest('.thumb')), partent = seules(O0, O), arrivent = seules(N0, N), cache = [...O, ...N, ...partent, ...arrivent].flatMap(x => [x.c, ...x.a.map(b => b.e)]);
    if (cl && O.length) cache.push(cl.k); if (cl0 && N.length) cache.push(cl0.k);
    cache.forEach(e => { e.style.visibility = 'hidden'; });
    const scene = document.createElement('div'); scene.className = 'og-scene'; scene.setAttribute('aria-hidden', 'true'); scene.inert = true; scene.style.cssText = `top:${y}px;height:${H}px;background-position:0 ${-y}px`;
    // une fenêtre sur un bloc : son haut va de y0 à y1, sa hauteur de h0 à h1
    const fenetre = (x, dedans, cote, z) => {
      const h = Math.max(x.h0, x.h1), w = document.createElement('div'), d = document.createElement('div'); w.className = 'og-fen'; w.style.cssText = `height:${h}px;z-index:${z || 0}`; d.append(dedans); w.append(d); scene.append(w);
      const p = (Y, k) => Y - y - (h - k), T = v => ({ transform: `translateY(${v}px)` }); w.animate([T(p(x.y0, x.h0)), T(p(x.y1, x.h1))], ms); d.animate([T(h - x.h0), T(h - x.h1)], ms); return w;
    };
    const cales = [];
    for (const x of L) {
      const s = x.n || x.o, tout = document.createElement('div'); if (Math.min(x.y0, x.y1) >= innerHeight) continue;
      for (const t of s.hauts) {
        const c = t.el.cloneNode(true), bas = t.bas.map(e => { const p = []; for (let k = e; k !== t.el; k = k.parentNode) p.unshift([...k.parentNode.children].indexOf(k)); return p.reduce((n, i) => n.children[i], c); }); bas.forEach(e => e.remove());
        Object.assign(c.style, { position: 'absolute', margin: 0, left: t.r.left + 'px', top: t.r.top - s.y + 'px', width: t.r.width + 'px' }); c.querySelectorAll('img').forEach(im => { im.decoding = 'sync'; im.loading = 'eager'; });
        tout.append(c); if (t.t) cales.push([c, t.t - t.r.top]);
      }
      fenetre(x, tout);
    }
    balaie(); pour = location.hash; document.body.append(scene);
    cales.map(([c, d]) => [c, c.firstElementChild ? c.firstElementChild.getBoundingClientRect().top - c.getBoundingClientRect().top - d : 0]).forEach(([c, e]) => { if (Math.abs(e) > .5) c.style.top = parseFloat(c.style.top) - e + 'px'; }); // une marge qui débordait du bloc
    const FIN = PASSE_MS; const apresScene = [], vu = { l: !!li, h: h1, hl: [], b: blocs(h1), bl: [], c: N0 };
    const leve = () => {
      if (!scene.isConnected) return; scene.remove(); apresScene.splice(0).forEach(f => f());
      const b2 = bord(); if (!b2 || location.hash !== pour || h1.every(x => x.el.isConnected)) return; // l'écran a été refait pendant ce temps (les decks du moment sont arrivés) : même mouvement
      if (blocs(hauts(suivants(b2))).map(x => x.cle).join() !== vu.b.map(x => x.cle).join()) passage(vu);
    }, posee = f => scene.isConnected ? apresScene.push(f) : f(); if (!(cl && O.length)) setTimeout(leve, FIN + 20);
    const vol = document.createElement('div'); vol.className = 'og-vol'; vol.setAttribute('aria-hidden', 'true'); document.body.append(vol); setTimeout(() => vol.remove(), 1400);
    const C = r => [r.left + r.width / 2, r.top + r.height / 2], bon = im => im && im.complete && im.naturalWidth ? im.currentSrc || im.src : '';
    // de, vers : { r, src, k } ; k : un classeur, la carte s'y pose ou en sort
    const faceDe = (x, r, t) => { // la carte et ce qu'elle porte, à l'échelle
        const e = r.width / x.r.width, f = document.createElement('div'), im = new Image(); f.className = 'og-face'; f.style.cssText = `width:${x.r.width}px;height:${x.r.height}px;transform:scale(${e})`; im.decoding = 'sync'; im.src = x.src || DOS; im.style.cssText = `padding:${x.m[0]}px;border-radius:${x.m[1]}px;background:${x.m[2]}`; f.append(im);
        for (const b of x.a || []) { const c = b.e.cloneNode(true); c.removeAttribute('id'); Object.assign(c.style, b.s); c.style.cssText += `;visibility:visible;transition:none;animation:none;margin:0;right:auto;bottom:auto;left:${b.r.left - x.r.left}px;top:${b.r.top - x.r.top}px`; f.append(c); }
        t.append(f); return f;
    };
    // une carte qui part ou qui arrive : elle suit sa rangée et se tourne sur la tranche, à sa place
    const tourneA = (x, i, sort) => {
      const l = placeDe(x.c, sort ? 'o' : 'n'), dy = l ? (sort ? l.y1 - l.y0 : l.y0 - l.y1) : 0, r = x.r, g = document.createElement('div'), t = document.createElement('div'); g.className = 'og-vc'; g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; g.append(t); vol.append(g); const p0 = P(x), fc = faceDe(p0, r, t); let dos = !p0.src;
      const Y = `translateY(${dy}px)`; g.animate(sort ? [{ transform: 'none' }, { transform: Y }] : [{ transform: Y }, { transform: 'none' }], ms);
      const R = n => ({ transform: `perspective(700px) rotateY(${n}deg)` }), s = (sort ? 8 : 16) * Math.min(i, 6);
      const an = t.animate(sort ? [R(0), R(90)] : [R(-90), R(0)], sort ? { duration: 160, delay: s, easing: 'cubic-bezier(.45,0,.8,.6)', fill: 'both' } : { duration: PASSE_MS - 170 - s, delay: 170 + s, easing: 'cubic-bezier(.2,.5,.3,1)', fill: 'both' });
      if (sort) an.onfinish = () => g.remove(); else {
        if (dos && x.im) charge(x.im).then(() => { if (bon(x.im) && an.currentTime < 170 + s) { fc.firstChild.src = bon(x.im); dos = false; } }); // arrivée avant qu'elle se montre : pas de dos
        const f = arrive(x); an.onfinish = an.oncancel = () => posee(() => { f(dos); g.remove(); });
      }
    };
    const vole = (de, vers, i, fin) => {
      const r = vers.k ? de.r : vers.r, g = document.createElement('div'), t = document.createElement('div'), [x0, y0] = C(de.r), [x1, y1] = C(vers.r), [cx, cy] = C(r);
      g.className = 'og-vc'; g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:${30 - i}`; g.append(t); vol.append(g);
      const face = x => faceDe(x, r, t);
      const kk = de.k || vers.k, dl = kk ? 14 * Math.min(i, 6) : 0, o = { duration: PASSE_MS - dl, delay: dl, // elles partent l'une après l'autre et arrivent avec la page
        easing: 'linear', fill: 'both' }, petit = k => k.r.width * .62 / r.width;
      const s0 = de.k ? petit(de) : de.r.width / r.width, s1 = vers.k ? petit(vers) : 1, pose = (x, yy, s) => `translate(${x - cx}px, ${yy - cy}px) scale(${s})`;
      const an = g.animate([{ transform: pose(x0 + (de.k ? 2 : 0), y0, s0), easing: FLUIDE }, { transform: pose(x1 + (vers.k ? 2 : 0), y1, s1) }], o);
      const f = face(de.k ? vers : de);
      if (!kk) { // la même carte des deux côtés : son cadre et ses pastilles passent peu à peu de l'un à l'autre
        const p = de.r.width / vers.r.width, h = face(vers), im = f.firstChild; h.firstChild.remove();
        im.animate([{ padding: de.m[0] + 'px', borderRadius: de.m[1] + 'px', background: de.m[2] }, { padding: vers.m[0] * p + 'px', borderRadius: vers.m[1] * p + 'px', background: vers.m[2] }], { ...o, easing: FLUIDE });
        [...f.children].slice(1).forEach(b => b.animate([{ scale: 1 }, { scale: 0 }], { duration: 200, easing: LENT, fill: 'both' }));
        [...h.children].forEach(b => b.animate([{ scale: 0 }, { scale: 1 }], { duration: 260, delay: o.delay + o.duration - 260, easing: DOUX, fill: 'both' }));
      }
      an.onfinish = an.oncancel = () => { if (vers.k) return; posee(() => { if (fin) fin(!(de.k ? vers : de).src); g.remove(); }); }; // dans le classeur, elle reste posée jusqu'à ce qu'il se referme
    };
    const P = x => ({ r: x.r, k: x.k, src: bon(x.im), im: x.im, m: x.m, a: x.a });
    const arrive = x => { x.c.style.visibility = 'hidden'; x.a.forEach(b => { b.e.style.visibility = 'hidden'; }); return dos => { x.c.style.visibility = ''; x.a.forEach(b => { b.e.style.visibility = ''; }); if (dos) releve([[x.c, DOS]]); }; };
    // le classeur s'ouvre : son dos sous les cartes, sa couverture au-dessus. Il se découvre ou se couvre avec le même bord que la page
    const couche = (x, sort, z) => {
      const l = placeDe(x.k, sort ? 'o' : 'n') || { y0: x.r.top - 8, y1: x.r.top - 8, h0: x.r.height + 16, h1: x.r.height + 16 }, k = document.createElement('div'); k.className = 'og-cl'; k.style.cssText = `left:${x.r.left}px;top:${x.r.top - (sort ? l.y0 : l.y1)}px;width:${x.r.width}px;height:${x.r.height}px`; const w = fenetre(l, k, 0, z);
      if (z > 1) { const s2 = scene2(); s2.append(w); } return k;
    };
    let devantS = null; const scene2 = () => { if (!devantS) { devantS = scene.cloneNode(false); devantS.classList.add('og-devant'); document.body.append(devantS); } return devantS; }; // la couverture passe au-dessus des cartes
    const classeur = (x, sort, fin) => {
      const dos = couche(x, sort, 1), dev = couche(x, sort, 2), c = x.k.cloneNode(true), p = document.createElement('div'); p.className = 'og-page'; p.style.background = x.k.style.getPropertyValue('--cl'); dos.append(p); dev.append(c); c.style.cssText += ';position:absolute;inset:0;margin:0;visibility:visible';
      const F = 'perspective(260px) rotateY(0deg)', V = 'perspective(260px) rotateY(-128deg)'; x.k.style.visibility = 'hidden';
      if (sort) c.animate([{ transform: F }, { transform: V }], { duration: 250, easing: 'cubic-bezier(.3,0,.4,1)', fill: 'both' });
      else { // il se referme dans le même élan que les cartes qui se posent
        const d = PASSE_MS + 130, fe = c.animate([{ transform: F, easing: 'ease-in-out' }, { transform: V, offset: 260 / d }, { transform: V, offset: (PASSE_MS - 130) / d, easing: 'ease-in-out' }, { transform: F }], { duration: d, fill: 'both' }); fe.onfinish = fe.oncancel = fin;
      }
    };
    partent.forEach((x, i) => tourneA(x, i, true)); arrivent.forEach((x, i) => tourneA(x, i, false));
    if (cl && O.length) { const x1 = P(cl); classeur(cl, false, () => { cl.k.style.visibility = ''; balaie(); }); O.forEach((x, i) => vole(P(x), x1, i)); }
    else if (cl0 && N.length) { classeur(cl0, true); N.forEach((x, i) => vole(P(cl0), P(x), i, arrive(x))); setTimeout(() => document.querySelectorAll('.og-devant').forEach(w => w.remove()), FIN + 20); }
    else N.forEach((x, i) => vole(P(O[i]), P(x), i, arrive(x)));
  }
  // « Cartes / Scellés » : « Langue » reste là, le bouton d'à côté se retourne, « État » d'un côté, « Type » de l'autre (01/01/2027)
  const DEUXIEME = '#app .srch-filt > :is([data-act="cond"], [data-act="typemenu"])';
  const avantVolte = () => { const el = document.querySelector(DEUXIEME); return el && { c: el.cloneNode(true), x: el.offsetLeft, y: el.offsetTop, l: el.offsetWidth }; };
  function volte(v) {
    const el = document.querySelector(DEUXIEME); if (!v || !el || el.dataset.act === v.c.dataset.act) return;
    const g = v.c, o = { duration: 190, fill: 'both' }; g.inert = true; g.setAttribute('aria-hidden', 'true'); g.removeAttribute('data-act');
    Object.assign(g.style, { position: 'absolute', left: v.x + 'px', top: v.y + 'px', width: v.l + 'px', zIndex: 1, pointerEvents: 'none' }); el.parentElement.appendChild(g);
    const a = g.animate([{ transform: 'perspective(400px) rotateX(0)' }, { transform: 'perspective(400px) rotateX(-90deg)' }], { ...o, easing: 'cubic-bezier(.5,0,.8,.6)' }); a.onfinish = a.oncancel = () => g.remove();
    el.animate([{ transform: 'perspective(400px) rotateX(90deg)' }, { transform: 'none' }], { ...o, fill: 'backwards', delay: 190, easing: 'cubic-bezier(.2,.4,.3,1)' });
  }
  // Un choix fait dans une feuille (un dossier de « Mes envies ») : même règle que pour un onglet, seul ce qui change bouge
  function choix(sel, fn) {
    const row = document.querySelector(sel); if (!row || calme()) return fn();
    const av = envies(), haut = row.getBoundingClientRect().top, y0 = scrollY, t0 = performance.now();
    fn(); const r = document.querySelector(sel); if (!r) return;
    tiens(r, haut, y0, t0); bouge(av, false);
  }
  window.CallItOnglets = { photo, tourne, retourne, releve, reprise, apres, tiens, ligne, nomme, choix, ranger, roule, net, envies, bouge };
  document.addEventListener('click', e => {
    for (const [el, x] of LONGS) if (el.contains(e.target)) x.c = performance.now(); // l'onglet touché mène peut-être à une autre page, avec la même rangée
    if (calme()) return;
    const it = e.target.closest && e.target.closest('a, button'); if (!it || it.dataset.ogRelance) return;
    const row = it.parentElement; if (!row || !row.matches(ROW) || row.matches('[data-og-non]')) return; // data-og-non : ces boutons ouvrent un autre écran
    const l = items(row), i = l.indexOf(it), olds = l.filter(actif);
    if (i < 0 || olds.length !== 1 || olds[0] === it || !memeSorte(it, olds[0], row)) return;
    const d0 = olds[0].getBoundingClientRect(), de = { i: l.indexOf(olds[0]), left: d0.left, top: d0.top, width: d0.width, haut: row.getBoundingClientRect().top }, k = signe(row), ancienL = row.scrollLeft, y0 = scrollY;
    // Un autre jeu : ses cartes arrivent plus tard, switchGame (app/jeux.js) les retourne lui-même. Une rangée data-og-seul anime son contenu.
    // « Cartes / Scellés » : tout le contenu change, il se fond (app/transitions.js) ; ici, seulement la rangée
    const seul = it.dataset.act === 'gamechip' || !!row.closest('[data-og-seul]'), colle = row.matches('.ce-seg'), fondu = !!document.startViewTransition && row.matches('.srch-ligne > .face'), avant = seul || colle || fondu ? null : photo(), suite = avant && memoire(row), passe = colle && avantPassage(), dos = row.matches('.srch-ligne > .face') ? avantVolte() : null;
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
        if (v && actif(v) && l2.filter(actif).length === 1) { fait = true; obs.disconnect(); tiens(r, de.haut, y0, t0); glisse(r, de, v, ancienL, i, k); if (passe) passage(passe); volte(dos); if (avant) retourne(avant, false, place(r, de.haut, suite)); return true; }
      }
      return false;
    };
    const obs = new MutationObserver(() => { essaie(); });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-selected'] });
    const cherche = () => { if (essaie()) return; if (performance.now() - t0 < 500) requestAnimationFrame(cherche); else obs.disconnect(); };
    requestAnimationFrame(cherche);
  }, true);
})();
