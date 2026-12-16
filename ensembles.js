/* CallIt! · Cartes qui se suivent (15/12/2026, fil « Afficher les cartes qui se raccordent », « yes ok pour tout » de Jérémie).
   Cartes officielles dont les illustrations se raccordent quand on les pose côte à côte, ou racontent une histoire :
   data/ensembles.json (outils/ensembles.py, d'après Bulbapedia « Combined illustration » et « Narrative illustration »),
   chaque groupe avec ses lignes dans l'ordre de la page (ex. starters de 151 en 3×3).
   Trois endroits :
   1) la fiche d'une carte : bloc « Va avec » (mes cartes en couleur, les autres pâlies, un toucher ouvre leur fiche) ;
   2) Mes classeurs : idée « Compléter le panorama » (classeurs.js appelle CallItEnsembles.idees) ;
   3) Découvrir : une fiche « Ces cartes se suivent » de temps en temps (decouvrir.js appelle CallItEnsembles.fiche).
   Pokémon seulement. Réutilise les fonctions de app.js (BYKEY, collection, wish, cimg, cardName, setName…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  let E = null, charge = null;
  const parCle = new Map();
  function charger() {
    if (!PKM) return Promise.resolve(null);
    return charge || (charge = fetch('data/ensembles.json').then(r => r.ok ? r.json() : null).catch(() => null).then(j => {
      E = (j && j.g) || [];
      E.forEach((g, i) => { g.id = i; g.cles = g.l.flat(); for (const k of g.cles) { if (!parCle.has(k)) parCle.set(k, []); parCle.get(k).push(g); } });
      return E;
    }));
  }
  const pret = () => !!E;
  // Les groupes de cette carte, les plus grands d'abord (les cartes absentes de la base sont déjà retirées)
  const groupesDe = key => (parCle.get(key) || []).slice().sort((a, b) => b.cles.length - a.cles.length);
  const mesCles = () => new Set(collection.map(it => it.key));
  const sorte = g => tr(g.t === 'h' ? 'Ces cartes racontent une histoire' : 'Les dessins se raccordent');
  const largeur = g => Math.max(...g.l.map(r => r.length));

  function ajouterEnvie(key) {
    if (wished(key)) return false;
    const f = wish.folders.find(x => x.id === lastFolder) || wish.folders[0]; if (!f) return false;
    wish.items.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key, folder: f.id, max: null, lang: '', added: new Date().toISOString().slice(0, 10) });
    return true;
  }

  // La page du groupe : mes cartes en couleur, les autres pâlies ; la carte de la fiche entourée
  function grille(g, ici, mes) {
    return `<div class="ens-g" style="--co:${largeur(g)}">${g.l.map(r => `<div class="ens-r">${r.map(k => {
      const c = BYKEY.get(k); if (!c) return '';
      const a = mes.has(k);
      return `<a class="ens-c${a ? '' : ' pale'}${k === ici ? ' ici' : ''}" href="#/carte/${encodeURIComponent(k)}" title="${esc(cardName(c))}">${cimg(c)}</a>`;
    }).join('')}</div>`).join('')}</div>`;
  }

  /* ---------- 1) Fiche : « Va avec » ---------- */
  function bloc(c) {
    if (!PKM) return '';
    if (!E) { charger().then(() => { const el = document.querySelector(`[data-ens="${CSS.escape(c.key)}"]`); if (el) el.outerHTML = bloc(c); }); return `<div data-ens="${esc(c.key)}"></div>`; }
    const gs = groupesDe(c.key).slice(0, 2); if (!gs.length) return '';
    const mes = mesCles();
    return `<div class="sect"><h2 class="h2">${tr('Va avec')}</h2></div>` + gs.map(g => {
      const n = g.cles.length, a = g.cles.filter(k => mes.has(k)).length, manque = g.cles.filter(k => !mes.has(k) && !wished(k)).length;
      return `<div class="pad ens-w"><div class="panel ens">
        ${grille(g, c.key, mes)}
        <div class="ens-info"><span class="ens-txt"><b>${esc(sorte(g))}</b><span class="small">${esc(F('{0} sur {1} dans ta collection', a, n))}${g.a ? ' · ' + esc(g.a) : ''}</span></span>${manque ? `<button type="button" class="btn small" data-ens-env="${g.id}">${esc(tr('Ajouter à mes envies'))}</button>` : ''}</div>
      </div></div>`;
    }).join('');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-ens-env]'); if (!b || !E) return;
    const g = E[+b.dataset.ensEnv]; if (!g) return;
    const mes = mesCles(); let k = 0;
    for (const key of g.cles) if (!mes.has(key) && ajouterEnvie(key)) k++;
    if (k) { saveWish(); toast(F(k > 1 ? '{0} cartes ajoutées à tes envies' : '1 carte ajoutée à tes envies', k)); }
    render();
  });

  /* ---------- 2) Mes classeurs : « Compléter le panorama » ---------- */
  // Les groupes dont j'ai au moins une carte (dans ce classeur d'abord), qui tiennent sur une page de ce format.
  // Rend les cases de la page : [{ key, place }] (place = numéro de case sur la page, ligne par ligne).
  function idees(clesClasseur, co, ra) {
    if (!E) { charger().then(() => {}); return []; }
    const mes = mesCles(), dans = new Set(clesClasseur), vus = new Set(), out = [];
    for (const k of [...clesClasseur, ...mes]) for (const g of parCle.get(k) || []) {
      if (vus.has(g.id)) continue; vus.add(g.id);
      const lignes = g.l.length <= ra && largeur(g) <= co ? g.l : g.cles.length <= co * ra ? null : false;
      if (lignes === false) continue;
      const places = [];
      if (lignes) lignes.forEach((r, i) => { const d = Math.floor((co - r.length) / 2); r.forEach((key, j) => places.push({ key, place: i * co + d + j })); });
      else g.cles.forEach((key, i) => places.push({ key, place: i }));
      const a = g.cles.filter(x => mes.has(x)).length, ici = g.cles.filter(x => dans.has(x)).length;
      out.push({ g, places, a, n: g.cles.length, score: ici * 2 + a + (g.t === 'r' ? .5 : 0) });
    }
    return out.sort((x, y) => y.score - x.score);
  }

  /* ---------- 3) Découvrir : « Ces cartes se suivent » ---------- */
  const jour = () => { const d = new Date(); return d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); };
  function fiche(k, tirage) {
    if (!PKM) return '';
    if (!E) { charger().then(() => { if (typeof tirage === 'function') tirage(); }); return ''; }
    // groupes de 3 à 9 cartes, toutes avec image, une ligne de 4 au plus (le mur reste lisible au téléphone)
    const l = E.filter(g => g.cles.length >= 3 && g.cles.length <= 9 && largeur(g) <= 4 && g.cles.every(x => { const c = BYKEY.get(x); return c && hasImg(c) && !isHidden(c); }));
    if (!l.length) return '';
    const mes = mesCles(), aMoi = l.filter(g => g.cles.some(x => mes.has(x)));
    const src = k % 2 === 0 && aMoi.length ? aMoi : l; // une fois sur deux, un groupe dont j'ai une carte
    const g = src[(jour() * 11 + k * 17) % src.length], c0 = BYKEY.get(g.cles[0]);
    const n = g.cles.length, sets = [...new Set(g.cles.map(x => BYKEY.get(x).set))];
    const mur = `<a class="dc-mur dc-ens" href="#/carte/${encodeURIComponent(c0.key)}"><span class="dc-ens-g" style="--co:${largeur(g)}">${g.l.map(r => `<span class="ens-r">${r.map(x => cimg(BYKEY.get(x))).join('')}</span>`).join('')}</span></a>`;
    const a = g.cles.filter(x => mes.has(x)).length;
    return { c: c0, mur, n, a, g, sets };
  }

  window.CallItEnsembles = { charger, pret, groupesDe, bloc, idees, fiche, sorte, grille };
})();
