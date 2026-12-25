'use strict';
/* Les cartes d'un set, et le passage scellé ↔ cartes (25/12/2026, demande de Jérémie : « regarder tous les singles comme sur Cardmarket
   et pouvoir trier selon le prix », « naviguer d'un scellé à une carte facilement »).
   Page d'un set (#/recherche?set=…) : ses cartes dès le premier écran, les plus chères d'abord, à trier et à filtrer par rareté (&r=…).
   « Cartes / Scellés » y garde le set ; la fiche d'un scellé et la liste des Scellés mènent aux cartes de son set. */
(() => {
  const TRIS = [['prix-', 'prix décroissant'], ['prix+', 'prix croissant'], ['num', 'par numéro'], ['nom', 'par nom'], ['hausse', 'plus fortes hausses']];
  let tri = load('setTri', 'prix-'); if (!TRIS.some(t => t[0] === tri)) tri = 'prix-';
  const enSet = params => { const s = params.get('set'); return s != null && !!DB.sets[+s] && !params.get('cameo'); };
  const cartes = si => CARDS.filter(c => c.s === si);
  const cote = c => { const p = price(c); return p == null ? -1 : p; };

  /* Raretés du set, les plus rares d'abord : hors des communes, peu communes et rares, l'ordre des numéros suit celui des raretés.
     Autres jeux : le numéro n'en dit rien, la cote du milieu de chaque rareté fait l'ordre */
  const nomRar = c => { const r = rar(c); return !r || r === 'None' ? tr('Autres') : rarFr(c) || tr('Autres'); };
  const cle = c => { const r = rar(c); return !r || r === 'None' || !rarFr(c) ? '-' : rarFr(c); };
  const BASE = { Common: 0, Uncommon: 1, Rare: 2, 'Rare Holo': 3, 'Holo Rare': 3 };
  let memo = null;
  function raretes(si) {
    if (memo && memo.si === si && memo.cards === CARDS && memo.nb === CARDS.length) return memo.l;
    const by = new Map();
    cartes(si).sort(cmpNum).forEach((c, i) => { const k = cle(c), g = by.get(k) || { k, nom: nomRar(c), n: 0, pos: 0, base: BASE[rar(c)], prix: [] }; g.n++; g.pos += i; g.prix.push(Math.max(0, cote(c))); by.set(k, g); });
    const rang = g => (g.k === '-' ? -1 : !PKM ? g.prix.sort((a, b) => a - b)[g.n >> 1] : g.base != null ? g.base : 10 + g.pos / g.n);
    memo = { si, cards: CARDS, nb: CARDS.length, l: [...by.values()].sort((a, b) => rang(b) - rang(a)) };
    return memo.l;
  }

  // Les cartes trouvées dans le set, filtrées et triées
  function ranger(res, params) {
    const r = params.get('r'), l = r ? res.filter(c => cle(c) === r) : res.slice();
    if (tri === 'hausse') { const v = new Map(l.map(c => [c, evolSur(c)])), h = c => (v.get(c) == null ? -9 : v.get(c)); return l.sort((a, b) => h(b) - h(a) || cote(b) - cote(a)); }
    if (tri === 'num') return l.sort(cmpNum);
    if (tri === 'nom') { const n = new Map(l.map(c => [c, cardName(c)])); return l.sort((a, b) => n.get(a).localeCompare(n.get(b), LOCALE) || cmpNum(a, b)); }
    if (tri === 'prix+') return l.sort((a, b) => (cote(a) < 0) - (cote(b) < 0) || cote(a) - cote(b) || cmpNum(a, b));
    return l.sort((a, b) => cote(b) - cote(a) || cmpNum(a, b));
  }

  /* Au-dessus des cartes : la valeur du set, ses raretés, puis le nombre de cartes et le tri */
  function haut(params) {
    const si = +params.get('set'), ix = setIndex(si), cocher = !DB.sets[si].x && window.CallItCollection, l = raretes(si), r = params.get('r');
    const v = ix.full.n >= 3 ? `<span>${F('Set complet ≈ {0}', `<b class="num">${eur(ix.full.v)}</b>`)}</span>` : '<span></span>';
    return `<div class="pad between st-haut">${v}${cocher ? `<a class="linkbtn small" href="#/set/${si}">${tr('Cocher les cartes que j’ai')}</a>` : ''}</div>
    ${l.length > 1 ? `<div class="pad chips scroll st-rar" role="group" aria-label="${esc(tr('Rareté'))}">${[{ k: '', nom: tr('Toutes') }, ...l].map(g => `<button type="button" class="chip${(r || '') === g.k ? ' on' : ''}" data-st-r="${esc(g.k)}" aria-pressed="${(r || '') === g.k}">${esc(g.nom)}${g.n ? `<span class="st-n">${g.n}</span>` : ''}</button>`).join('')}</div>` : ''}`;
  }
  const choix = () => `<select data-st-tri style="border:0;background:transparent;font-weight:600">${TRIS.filter(([k]) => k !== 'hausse' || EVOL || k === tri).map(([k, t]) => `<option value="${k}" ${k === tri ? 'selected' : ''}>${tr(t)}</option>`).join('')}</select>`;
  // Dans un set, son nom ne se répète pas sous chaque carte : le numéro et la rareté à la place, et la cote qui sert au tri
  const sous = c => numLabel(c) + (cle(c) === '-' ? '' : ' · ' + tr(rarFr(c)));
  const prix = c => { const p = price(c), h = tri === 'hausse' ? evolSur(c) : null; return p > 0 ? `<b>${eur(p)}</b>${h != null ? ' ' + pct(h) : ''}` : tr('pas de cote'); };

  /* Une collection cherchée par son nom : elle est proposée au-dessus des cartes */
  function trouves(q, res) {
    const n = norm((q || '').trim()), mots = n.split(/\s+/).filter(Boolean); if (n.length < 3) return '';
    const debut = (t, m) => (' ' + t.replace(/[^\p{L}\p{N}]+/gu, ' ')).includes(' ' + m);
    const tops = setTops(), carte = res.slice(0, 20).some(c => mots.every(m => Object.values(c.n || {}).some(x => typeof x === 'string' && norm(x).includes(m))));
    const l = [];
    DB.sets.forEach((st, i) => {
      if (st.x || !tops.has(i)) return;
      const noms = [...new Set([setName(st), ...Object.values(st.name || {})])].filter(x => typeof x === 'string').map(norm).filter(x => mots.every(m => debut(x, m)));
      if (!noms.length) return;
      const part = Math.max(...noms.map(x => n.length / x.length));
      if (part >= 0.6 || !carte) l.push([part, i]);
    });
    l.sort((a, b) => b[0] - a[0] || (DB.sets[b[1]].date || '').localeCompare(DB.sets[a[1]].date || ''));
    return l.length ? `<div class="pad st-trouves">${l.slice(0, 3).map(([, i]) => ligne(i)).join('')}</div>` : '';
  }
  const chev = '<svg class="st-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  function ligne(i) {
    const st = DB.sets[i], t = setTops().get(i);
    return `<a class="seal-coll" href="#/recherche?set=${i}"><span class="thumb set-chase">${cimg(t.ci)}</span><span class="mid"><b data-noi18n>${esc(setName(st))}</b><span>${F(t.n > 1 ? '{0} cartes' : '{0} carte', t.n)}${t.p ? ' · ' + F('jusqu’à {0}', eur(t.p)) : ''}</span></span>${chev}</a>`;
  }

  /* Depuis un scellé */
  const rang = st => (st ? DB.sets.indexOf(st) : -1);
  // Liste des Scellés : sous le nom du set déplié
  function lien(st) {
    const i = rang(st), t = i < 0 ? null : setTops().get(i);
    return t ? `<a class="st-lien" href="#/recherche?set=${i}">${icon('search', 16)}<span>${F('Voir les {0} cartes du set', t.n)}</span>${chev}</a>` : '';
  }
  // Fiche d'un scellé : les cartes les plus chères de son set, puis le lien vers toutes
  function bande(x) {
    const i = rang(sealSet(x)); if (i < 0) return '';
    const l = cartes(i).filter(c => !isHidden(c) && hasImg(c) && cote(c) > 0).sort((a, b) => cote(b) - cote(a)); if (l.length < 3) return '';
    return `<div class="sect between"><h2 class="h2">${tr('Les cartes du set')}</h2><a class="sub" href="#/recherche?set=${i}">${F('Voir les {0}', setTops().get(i).n)}</a></div>
    <div class="hrow st-bande">${l.slice(0, 12).map(c => tile(c, { meta: sous(c), cote: `<b>${eur(price(c))}</b>` })).join('')}</div>`;
  }

  // Même écran redessiné : la rangée des raretés reste là où le doigt l'a laissée
  const refaire = q => {
    const place = () => document.querySelector('.st-rar'), x = (place() || {}).scrollLeft || 0;
    history.replaceState(null, '', '#/recherche?' + q); shown = 60; render();
    if (place()) place().scrollLeft = x;
  };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-st-r]'); if (!b) return;
    const { q } = parseHash(); b.dataset.stR ? q.set('r', b.dataset.stR) : q.delete('r');
    refaire(q);
  });
  document.addEventListener('change', e => {
    if (!e.target.matches || !e.target.matches('[data-st-tri]')) return;
    tri = e.target.value; save('setTri', tri); refaire(parseHash().q);
  });

  window.CallItSet = { enSet, ranger, haut, choix, sous, prix, trouves, lien, bande, rang };
})();
