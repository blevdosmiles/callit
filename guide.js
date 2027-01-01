/* CallIt! · Guides et « Le matériel » dans l'appli du téléphone (#/guide/fr/guides/….html, 01/01/2027).
   Ce sont des pages du site : leurs liens faisaient sortir de l'appli et ouvraient le navigateur, qui proposait d'« ouvrir dans l'application ».
   Ici la page du site est lue, puis affichée sous l'en-tête de l'appli, dans un cadre à elle (ses styles ne touchent pas l'appli). Un seul
   texte à tenir à jour : un guide changé sur le site l'est aussi dans l'appli, sans nouvelle version.
   - Retiré de la page, l'appli l'a déjà : l'en-tête, le fil d'Ariane, la ligne de liens du bas, l'invitation à ouvrir CallIt!. Un titre court
     (« Le matériel ») monte dans l'en-tête de l'écran.
   - Un lien vers un guide ou un écran reste dans l'appli (ecranDuSite) ; eBay, Amazon… s'ouvrent dehors comme partout (mobile/natif/natif.js).
   - Sur le site, les liens mènent toujours à la vraie page : guideHref() dans app/morceaux.js. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;
  const SITE = 'https://callitcards.com', DOSSIER = /^(fr\/guides|it\/guide|en\/guides|de\/ratgeber|es\/guias)(\/[a-z0-9-]+\.html)?\/?$/;
  const isHere = () => DB && S.face && /^#\/?guide(?=$|[/?])/.test(location.hash);
  const chemin = () => { const p = location.hash.replace(/^#\/?guide\/?/, '').split('?')[0].replace(/\/$/, ''); return DOSSIER.test(p) ? p : GUIDES_DIR[UI] || 'fr/guides'; };
  const adresse = p => '/' + p + (/\.html$/.test(p) ? '' : '/');

  // Page du site → écran de l'appli ; '' : l'appli n'a pas cette page, elle s'ouvre dehors
  function ecranDuSite(u) {
    const p = u.pathname.slice(1), fin = p.replace(/^(fr|it|en|de|es)\//, '');
    if (/^#\/./.test(u.hash) && (!p || p === 'index.html')) return u.hash;
    if (DOSSIER.test(p)) return '#/guide/' + p.replace(/\/$/, '');
    if (!fin || /^(fr|it|en|de|es|index\.html)$/.test(fin)) return '#/';
    if (/^confidentialite(-..)?\.html$/.test(fin)) return '#/confidentialite';
    if (/^[a-z2-9]{5}$/.test(p) && window.CallItPartage) return '#/partage/' + p; // la page partagée d'une analyse (lien-appli.js)
    if (fin === p) return '';
    const m = /^set\/([a-z0-9.-]+)\.html$/i.exec(fin), k = /^pokemon\/(\d+)-/.exec(fin);
    if (m) return '#/recherche?set=' + encodeURIComponent(m[1]);
    if (k) return '#/recherche?dex=' + k[1];
    if (/^set\/?$/.test(fin)) return '#/recherche?t=sets';
    if (/^pokemon\/?$/.test(fin)) return '#/recherche';
    if (/^(illustrateur|illustrator|illustratore|ilustrador)\/?$/.test(fin)) return '#/illustrateurs';
    if (/scanner|escaner/.test(fin)) return '#/scanner';
    if (/centr|zentr/.test(fin)) return '#/centrage';
    return '';
  }

  window.CallItEcranDuSite = ecranDuSite; // aussi pour la page partagée (lien-appli.js)

  /* ---------- Lecture ---------- */
  const PAGES = new Map(), hauteurs = new Map(); // page lue → prête à afficher ; sa hauteur, pour retrouver sa place au retour
  const texte = u => fetch(u, { signal: AbortSignal.timeout(15000) }).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.text(); });
  const abs = t => t.replace(/url\((["']?)\/(?!\/)/g, 'url($1' + SITE + '/');
  async function lire(p) {
    const d = new DOMParser().parseFromString(await texte(SITE + adresse(p)), 'text/html');
    if (!d.querySelector('main')) throw new Error('page inattendue');
    for (const a of ['src', 'href']) d.querySelectorAll(`[${a}^="/"]`).forEach(x => x.setAttribute(a, new URL(x.getAttribute(a), SITE).href));
    // Les styles sont posés dans la page : elle s'affiche d'un coup, et suit le thème de l'appli, pas seulement celui du téléphone
    const css = await Promise.all([...d.querySelectorAll('link[rel="stylesheet"]')].map(l => texte(l.href)));
    const scripts = [...d.querySelectorAll('script[src]')].map(s => s.src).filter(s => s.startsWith(SITE + '/') && !/\/(invitation|count)\.js/.test(s));
    const h1 = d.querySelector('main h1'), court = h1 && h1.textContent.trim().length <= 24, titre = court ? h1.textContent.trim() : '';
    if (court) h1.remove();
    d.querySelectorAll('script, link, header, nav.bc, .inv').forEach(x => x.remove());
    d.querySelectorAll('footer p').forEach(x => { if (x.querySelector('a[href*="/confidentialite"]')) x.remove(); });
    d.querySelectorAll('[style*="url("]').forEach(x => x.setAttribute('style', abs(x.getAttribute('style'))));
    return { titre, scripts, css: abs(css.join('\n')), lg: d.documentElement.lang, corps: d.body.innerHTML, classe: d.body.className };
  }

  /* ---------- L'image touchée grandit ---------- */
  // Le navigateur ne sait pas faire voler une image prise dans un cadre : sa copie, posée par-dessus dans l'appli, voyage d'un écran à l'autre, puis s'en va
  let vol = null; // { im, petit, grand, p, aller } entre l'écran quitté et l'écran ouvert
  const bouge = () => document.startViewTransition && !calmMotion();
  const sePose = (im, r, haut) => { im.className = 'gd-vol' + (haut ? ' haut' : ''); Object.assign(im.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); };
  const place = x => { const c = cadre.getBoundingClientRect(), r = x.getBoundingClientRect(); return { left: c.left + scrollX + r.left, top: c.top + scrollY + r.top, width: r.width, height: r.height }; };
  const visible = (r, y) => r.top >= y + 48 && r.top + r.height <= y + innerHeight - 72; // ni sous l'en-tête, ni sous la barre du bas
  const range = () => { if (vol) { vol.im.remove(); vol = null; } };
  function decolle(x, petit, grand, p, aller) {
    range(); const im = new Image(); im.alt = ''; im.src = x.currentSrc || x.src; sePose(im, place(x), !aller); document.body.appendChild(im); [x, x.parentNode.querySelector('video')].forEach(e => { if (e) e.style.visibility = 'hidden'; });
    document.documentElement.dataset.gdSens = aller ? 'd' : 'g';
    const moi = vol = { im, petit, grand, p, aller }; setTimeout(() => { if (vol === moi) range(); }, 1500);
  }
  function atterrit(p) { // l'écran ouvert est posé : la copie prend la place de son image, ou s'en va
    if (!vol) return; const d = cadre && cadre.contentDocument, { im, petit, grand, aller } = vol;
    const x = d && (aller ? p === vol.p && d.querySelector('.tetea > img') : [...d.querySelectorAll('.gl img')].find(i => i.src === petit));
    const y = aller ? 0 : navHaut.get(location.hash) || 0, r = x && place(x);
    if (!r || !r.width || (!aller && !visible(r, y))) return range();
    const g = new Image(); g.src = aller ? grand : petit; if (g.complete) im.src = g.src;
    sePose(im, r, aller); vol = null; x.style.visibility = 'hidden';
    const fini = () => { x.style.visibility = ''; im.remove(); }, pret = x.decode ? x.decode().catch(() => {}) : Promise.resolve();
    Promise.all([new Promise(f => setTimeout(f, 450)), Promise.race([pret, new Promise(f => setTimeout(f, 3000))])]).then(fini);
  }
  // Le doigt se pose sur un guide : sa page et sa grande image se chargent déjà
  const avance = e => { const a = e.target.closest && e.target.closest('.gl a[href]'), i = a && a.querySelector('img'); if (!i) return;
    const p = new URL(a.href, SITE).pathname.slice(1); if (DOSSIER.test(p)) preparer(p); new Image().src = i.src.replace(/\.webp$/, '-l.webp'); };
  const enRoute = new Map(), preparer = p => { if (PAGES.has(p)) return Promise.resolve(); let q = enRoute.get(p); if (!q) { q = lire(p).then(x => { PAGES.set(p, x); }).finally(() => enRoute.delete(p)); q.catch(() => {}); enRoute.set(p, q); } return q; };
  // Retour à la liste : la grande image, si elle est encore à l'écran, redescend sur sa ligne
  addEventListener('hashchange', () => {
    if (!root || !cadre || !isHere() || !bouge() || vol) return; const q = chemin(), x = cadre.contentDocument.querySelector('.tetea > img');
    if (x && q !== page && !/\.html$/.test(q) && PAGES.has(q) && visible(place(x), scrollY)) decolle(x, x.src.replace('-l.webp', '.webp'), x.src, page, false);
  }, true);

  /* ---------- Écran ---------- */
  let root = null, page = '', cadre = null, oeil = null;
  function quitter() { if (oeil) oeil.disconnect(); root = cadre = oeil = null; page = ''; }
  const titrer = t => { const h = t || tr('Guides'); document.title = h + ' · CallIt!'; root.querySelector('.title').textContent = h; };
  function monter(p) {
    quitter(); page = p;
    app.innerHTML = `<div class="gd"><div class="top">${backBtn()}<h1 class="title" data-noi18n></h1></div><div class="gd-c"></div></div>${tabs('')}`;
    root = app.querySelector('.gd'); app.dataset.r = 'guide';
    const x = PAGES.get(p); if (x) { afficher(x); atterrit(p); return; }
    range(); titrer(''); charger(p);
  }
  function charger(p) {
    const moi = root; moi.querySelector('.gd-c').innerHTML = `<div class="pad small">${esc(tr('Chargement…'))}</div>`;
    preparer(p).then(() => { if (root === moi) afficher(PAGES.get(p)); }, e => {
      console.error(e);
      if (root === moi) moi.querySelector('.gd-c').innerHTML = `<div class="pad"><div class="banner"><span style="flex:1">${esc(tr('Lecture impossible. Vérifie ta connexion.'))}</span><button class="btn small" data-gd="encore">${esc(tr('Réessayer'))}</button></div></div>`;
    });
  }
  function afficher(x) {
    const p = page; titrer(x.titre);
    root.querySelector('.gd-c').innerHTML = `<iframe title="${esc(x.titre || tr('Guides'))}" scrolling="no" style="height:${hauteurs.get(p) || 600}px"></iframe>`;
    cadre = root.querySelector('iframe');
    const w = cadre.contentWindow, d = cadre.contentDocument, sombre = document.documentElement.dataset.theme === 'dark';
    const css = x.css.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/g, (_, t) => (t === 'dark') === sombre ? '(min-width: 0px)' : '(max-width: 0px)');
    d.open(); d.write(`<!doctype html><html lang="${esc(x.lg)}"><head><meta charset="utf-8"><style>${css.replace(/<\//g, '<\\/')}\nhtml { overflow: hidden; } @font-face { font-family: Geist; font-weight: 400 700; font-display: swap; src: url(${surSite('polices/geist-latin.woff2')}) format("woff2"); } body { background: none; font-family: Geist, system-ui, sans-serif; } h1, h2 { font-family: Fraunces, Georgia, serif; font-weight: 700; } .mat h2 { font-size: 20px; } .mat .haut select { max-width: 70%; }</style></head><body class="${esc(x.classe)}">${x.corps}</body></html>`); d.close();
    const mesurer = () => { if (cadre && cadre.contentDocument === d && d.body) { const h = Math.ceil(d.body.getBoundingClientRect().height); if (h) { hauteurs.set(p, h); cadre.style.height = h + 'px'; } } };
    oeil = new ResizeObserver(mesurer); oeil.observe(d.body); mesurer();
    d.addEventListener('click', toucher); d.addEventListener('pointerdown', avance, { passive: true });
    // Les scripts de la page (pays des liens eBay et Amazon, annonces eBay) demandent « /api/… » : au site, pas au téléphone
    const lireW = w.fetch.bind(w); w.fetch = (u, o) => lireW(typeof u === 'string' && /^\/(?!\/)/.test(u) ? SITE + u : u, o);
    x.scripts.forEach(s => { const e = d.createElement('script'); e.async = false; e.src = s; d.body.appendChild(e); });
  }
  function toucher(e) {
    const a = e.target.closest && e.target.closest('a[href]'); if (!a || e.defaultPrevented) return;
    const brut = a.getAttribute('href'); let u; e.preventDefault();
    if (brut[0] === '#') { const c = cadre.contentDocument.getElementById(brut.slice(1)); if (c) c.scrollIntoView(); return; }
    try { u = new URL(brut, SITE); } catch (x) { return; }
    if (!/^https?:$/.test(u.protocol)) { location.href = u.href; return; } // mailto:
    const ici = u.origin === SITE ? ecranDuSite(u) : '';
    const im = a.querySelector('img'), p = u.pathname.slice(1);
    if (ici && im && a.closest('.gl') && bouge()) { // la page arrive en général avant 0,4 s ; sinon l'écran s'ouvre sans attendre
      const moi = root; Promise.race([preparer(p).catch(() => {}), new Promise(f => setTimeout(f, 400))]).then(() => { if (root !== moi) return; if (PAGES.has(p)) decolle(im, im.src, im.src.replace(/\.webp$/, '-l.webp'), p, true); location.hash = ici; }); return;
    }
    if (ici) { location.hash = ici; return; }
    const part = /\bsponsored\b/.test(a.rel) && /(ebay|amazon)\./.exec(u.hostname);
    if (part && window.CallItEtape) CallItEtape('sortie-partenaire/' + part[1] + '/guide'); // même compteur que stats.js
    window.open(u.href, '_blank', 'noopener');
  }
  document.addEventListener('click', e => { if (root && e.target.closest && e.target.closest('[data-gd="encore"]')) charger(page); });

  // Dans l'appli, aucun lien vers notre site ne fait sortir s'il a son écran ici (Jérémie, 01/01/2027) : « Voir l'analyse » dans Social, ou un
  // lien ajouté plus tard sans y penser. Écouté avant mobile/natif/natif.js. L'écran déjà ouvert qui propose le site (vieille appli) garde son lien
  if (NATIF) addEventListener('click', e => {
    const a = !e.defaultPrevented && !e.button && e.target.closest && e.target.closest('a[href^="http"]'); if (!a || a.hasAttribute('download')) return;
    let u; try { u = new URL(a.href); } catch (x) { return; }
    const h = /^(www\.)?callitcards\.com$/.test(u.hostname) ? ecranDuSite(u) : '', nu = x => x.split('?')[0].replace(/\/$/, '');
    if (!h || nu(h) === nu(location.hash)) return;
    e.preventDefault(); e.stopPropagation(); const d = a.closest('dialog[open]'); if (d) d.close(); location.hash = h;
  }, true);

  ecran(function () {
    if (!isHere()) { if (root) quitter(); return; }
    const p = chemin();
    if (!NATIF) { location.replace(adresse(p)); return true; }
    if (!root || !app.contains(root) || page !== p) monter(p);
    return true;
  });
  if (isHere()) render();
})();
