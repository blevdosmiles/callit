'use strict';
/* « Ça monte en ce moment » dans la Recherche, et le compte anonyme de ce qui y est cherché (24/12/2026, choix de Jérémie).
   Le bloc : de vraies hausses de cote sur 30 jours. Pokémon : ceux dont les cartes valent en moyenne 10 € et plus (classement des
   Indices) ; autres jeux : les cartes en hausse (movers). Un jeu qui a moins de 5 hausses fiables garde « Essaie par exemple ».
   Le compte : le jour où il sera assez grand, il donnera un vrai « Très recherché ». */
(() => {
  const N = 5, DOS = 'img/dos-callit.webp';
  let memo = { cle: null, l: [] };
  function liste() {
    const cle = PKM ? PIDX : movers();
    if (memo.cle === cle && memo.n === CARDS.length) return memo.l;
    let l;
    if (PKM) l = cle.mo.map(x => ({ nom: x.name, ch: x.ch, cartes: x.cards.filter(hasImg).slice(0, 3) }));
    else {
      const vus = new Set();
      l = cle.up.filter(([c]) => !isHidden(c) && !vus.has(cardName(c)) && vus.add(cardName(c))).slice(0, N).map(([c, ch]) => ({ nom: cardName(c), ch, cartes: [c] }));
    }
    l = l.filter(x => x.cartes.length);
    // Un autre jeu : la première carte est entourée des plus cotées du même nom, sinon d'un dos ; l'éventail garde sa forme dans tous les jeux
    if (!PKM && l.length) {
      const a = l[0], c0 = a.cartes[0], vues = new Set([c0.im || c0.key]);
      const m = CARDS.filter(c => c !== c0 && c.n.en === c0.n.en && hasImg(c) && !isHidden(c)).sort((x, y) => price(y) - price(x)).filter(c => { const k = c.im || c.key; return !vues.has(k) && vues.add(k); });
      a.cartes = [c0, m[0] || 0, m[1] || 0];
    }
    memo = { cle, n: CARDS.length, l: l.length < N ? [] : l };
    return memo.l;
  }
  // Prêt à afficher ? Le classement des Pokémon se calcule par tranches de ms millisecondes
  const pret = ms => !!IMGS && (PKM ? !!PIDX || pokeEtape(ms) : !!movers());
  const image = (c, g) => `<i class="tdc-c${g}">${c ? cimg(c, { eager: true }) : `<div class="cimg"><img src="${DOS}" alt=""></div>`}</i>`;
  const lien = x => x.nom ? `href="#/recherche?q=${encodeURIComponent(x.nom)}"` : 'aria-hidden="true"';
  const texte = x => `<span class="tdc-b"><b class="tdc-n" data-noi18n>${x.nom ? esc(x.nom).replace(/\.(?=[^.\s]{4})/g, '.<wbr>') : '&nbsp;'}</b><span class="tdc-pc num">${x.nom ? '+' + Math.round(x.ch * 100) + ' %' : '&nbsp;'}</span></span>`;
  function bloc(l, attend) {
    const [a, ...r] = l;
    return `<section class="tdc"${attend ? ' data-attend aria-busy="true"' : ''}><div class="tdc-h"><h2>Ça monte en ce moment</h2><span>${F('sur {0} j', moversJours())}</span></div>
      <a class="tdc-un" ${lien(a)}><span class="tdc-ev">${[0, 1, 2].map(i => a.cartes[i] || 0).map((c, i) => image(c, i ? ' tdc-c2' : '')).join('')}</span><span class="tdc-tx">${texte(a)}</span></a>
      <div class="tdc-l">${r.map(x => `<a ${lien(x)}>${image(x.cartes[0], ' tdc-c3')}${texte(x)}</a>`).join('')}</div></section>`;
  }
  // En attendant le classement (une fois par jour, moins d'une seconde) : le même bloc, cartes face cachée, qui se retournent ensuite
  const attente = () => bloc([{ cartes: [0, 0, 0] }, ...Array(N - 1).fill({ cartes: [0] })], true);
  let route = 0;
  function calcule() {
    if (route) return;
    const pas = () => {
      route = 0;
      if (!document.querySelector('.tdc[data-attend]')) return; // écran quitté
      if (!pret(8)) { route = setTimeout(pas, 16); return; }
      const O = window.CallItOnglets, pose = () => {
        const el = document.querySelector('.tdc[data-attend]'); if (!el) return;
        const avant = O && O.photo();
        if (liste().length) el.outerHTML = bloc(liste()); else render(true);
        if (O) O.retourne(avant);
      };
      O ? O.apres(pose) : pose();
    };
    route = setTimeout(pas, 60);
  }
  // Le bloc, ou '' quand ce jeu n'a pas assez de hausses (l'écran montre alors les exemples)
  function html() {
    if (IMGS && (!PKM || PIDX || pokeDuCache())) return liste().length ? bloc(liste()) : '';
    calcule(); return attente();
  }
  const images = () => pret(0) ? liste().flatMap(x => x.cartes).filter(Boolean) : [];

  /* Ce qui est cherché : un événement GoatCounter recherche/<jeu>/<nom>, sans compte ni cookie. Jamais le texte tapé : seulement le nom
     anglais du Pokémon ou de la carte trouvé, une fois par visite, quand la recherche est posée (2,5 s) ou qu'une carte est ouverte.
     Un nom touché dans le bloc ou dans les exemples ne compte pas : il fausserait le classement. */
  const faits = new Set(); let attendu = null, minuteur = 0, touche = '';
  const nomAnglais = c => {
    if (!PKM || !c.dex) return c.n.en || '';
    const seul = CARDS.filter(x => x.dex === c.dex && x.n.en).map(x => x.n.en); // « Charizard ex », « Dark Charizard » → « Charizard »
    return seul.reduce((a, b) => b.length < a.length ? b : a, c.n.en || seul[0] || '');
  };
  function envoie() {
    clearTimeout(minuteur); const a = attendu; attendu = null;
    if (!a || a.jeu !== GAME || !window.goatcounter || !window.goatcounter.count) return;
    const nom = norm(nomAnglais(a.c)).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60), p = 'recherche/' + a.jeu + '/' + nom;
    if (!nom || faits.has(p)) return;
    faits.add(p);
    try { window.goatcounter.count({ path: p, title: '', event: true }); } catch (e) { /* stats facultatives */ }
  }
  // q : ce qui est cherché ; c : la première carte trouvée. On ne compte que si la recherche contient vraiment son nom.
  function cherche(q, c) {
    clearTimeout(minuteur); attendu = null;
    const m = nameTight(norm(q || '').trim()); if (!c || m.length < 2 || q === touche) return;
    const noms = [...Object.values(c.n || {}), PKM && c.dex ? speciesName(c.dex) : ''].filter(n => typeof n === 'string' && n).map(n => nameTight(norm(n)));
    if (!noms.some(n => n.length > 1 && (m.includes(n) || n === m || (PKM && c.dex && m.length > 3 && n.includes(m))))) return;
    attendu = { jeu: GAME, c }; minuteur = setTimeout(envoie, 2500);
  }
  window.addEventListener('hashchange', () => { if (/^#\/carte\//.test(location.hash)) envoie(); else if (!/^#\/recherche/.test(location.hash)) { clearTimeout(minuteur); attendu = null; } });
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('.tdc a[href], .ex-tile'); if (a) touche = new URLSearchParams(a.getAttribute('href').split('?')[1] || '').get('q') || ''; }, true);
  document.addEventListener('input', e => { if (e.target.id === 'q') touche = ''; }, true);

  window.CallItTendances = { html, pret, images, cherche };
  // La Recherche a pu s'afficher avant l'arrivée de ce fichier, avec les exemples à la place du bloc
  if (typeof DB !== 'undefined' && DB && document.querySelector('#app .ex-tile') && /^#\/recherche/.test(location.hash)) render(true);
})();
