/* CallIt! · « Chez un même vendeur » dans Mes envies (09/12/2026, demande de Jérémie, maquette apercus/lots-vendeurs-ebay).
   Les vendeurs eBay qui ont au moins 2 cartes de la liste d'envies, pour tout prendre chez lui et payer le port une fois.
   - Les annonces viennent des recherches que Mes envies fait déjà (loadEbayEnvies, /api/ebay/annonces) : eBay donne
     le vendeur de chaque annonce (champ « vendeurs » ajouté par cloudflare/ebay.js). Aucune recherche de plus.
   - Deux choix : Non gradées (comparées à la cote CallIt!) et Gradées PSA 8/9/10 (comparées au prix moyen DEMANDÉ
     sur eBay pour la même note : ce ne sont pas des ventes).
   - Pastille : verte à 15 % et plus sous le prix de référence, rouge à plus de 10 % au-dessus, grise entre les deux.
   - Évolution de la cote sur 30 jours (evolSur, le même chiffre que la fiche) : flèche ↗ ↘ dans la pastille, pour nuancer.
   - « Mesurer le centrage » (petit bouton règle au bout de la ligne, 11/12) sur chaque carte non gradée : photos du vendeur (annonce-photos.js, rien n'est gardé).
   - Liens eBay partenaires (EPN), signalés. Aucun achat : l'appli ouvre seulement eBay.
   Fichier séparé de app.js : il réutilise ses fonctions (F, esc, eur, eurC, price, quote, cardName, setName, imgUrl…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const VERT = -0.15, ROUGE = 0.10, MONTRES = 3;
  const L = { mode: 'brut', tout: false, groupes: { brut: [], grad: [] }, devise: null };
  const lien = u => ebayLink(u);
  const enE = (v, cur) => (v == null ? null : enEur(v, cur));
  const pays = code => { if (!code) return ''; try { return new Intl.DisplayNames([LOCALE], { type: 'region' }).of(code) || code; } catch (e) { return code; } };
  const pct = (px, ref) => (px > 0 && ref > 0 ? px / ref - 1 : null);
  function pastille(p, fl) {
    if (p == null) return '';
    const d = Math.round(p * 100), k = p <= VERT ? 'ok' : p > ROUGE ? 'ko' : 'mid';
    return `<span class="lv-pil ${k}">${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)} %${fl ? ' ' + fl : ''}</span>`;
  }
  // Flèche dans la pastille quand la cote a bougé de 10 % et plus en 30 jours (le même chiffre que la fiche)
  function fleche(c) {
    const e = PKM ? evolSur(c) : null;
    return e != null && Math.abs(e) >= 0.10 ? (e > 0 ? '↗' : '↘') : '';
  }
  // L'adresse de l'image anglaise (ou japonaise) était écrite d'office : une carte Pokémon sur trois n'en a pas et restait vide (24/12/2026)
  const vignette = (c, style) => `<span class="lvd-im"${style ? ` style="${style}"` : ''}>${imgNue(c)}</span>`;

  /* Regroupe les annonces par vendeur. lues = [[carte, réponse du serveur]].
     Une carte compte une fois par vendeur : son annonce la moins chère (gradées : la meilleure affaire parmi ses notes). */
  function grouper(lues) {
    const brut = new Map(), grad = new Map();
    const ajoute = (m, v, ligne) => {
      let g = m.get(v.u);
      if (!g) m.set(v.u, g = { u: v.u, pays: v.pays, av: v.av, cartes: new Map() });
      const o = g.cartes.get(ligne.c.key);
      if (!o || (ligne.p != null && (o.p == null || ligne.p < o.p))) g.cartes.set(ligne.c.key, ligne);
    };
    for (const [c, d] of lues) {
      if (!d || !Array.isArray(d.vendeurs)) continue;
      const cote = price(c) || null;
      for (const v of d.vendeurs) {
        const px = enE(v.prix, d.devise); if (px == null) continue;
        if (!v.g) ajoute(brut, v, { c, px, ref: cote, p: pct(px, cote), url: v.url, id: v.id });
        else {
          const m = d.moyPSA && d.moyPSA[v.g], ref = m ? enE(m.moy, d.devise) : null;
          ajoute(grad, v, { c, px, ref, p: pct(px, ref), note: v.g, url: v.url });
        }
      }
    }
    const liste = m => [...m.values()].filter(g => g.cartes.size >= 2).map(g => {
      const cartes = [...g.cartes.values()].sort((a, b) => b.px - a.px);
      const tot = cartes.reduce((s, x) => s + x.px, 0), avecRef = cartes.filter(x => x.ref);
      const ref = avecRef.length === cartes.length ? avecRef.reduce((s, x) => s + x.ref, 0) : null;
      return { ...g, cartes, tot, p: ref ? pct(tot, ref) : null };
    }).sort((a, b) => b.cartes.length - a.cartes.length || (a.p == null) - (b.p == null) || (a.p || 0) - (b.p || 0));
    return { brut: liste(brut), grad: liste(grad) };
  }

  function contenu() {
    const G = L.groupes;
    if (!G.brut.length && !G.grad.length) return '';
    if (!G[L.mode].length) L.mode = L.mode === 'brut' ? 'grad' : 'brut';
    const gs = G[L.mode], vus = L.tout ? gs : gs.slice(0, MONTRES), grad = L.mode === 'grad';
    const seg = `<span class="lv-seg" role="tablist">${[['brut', 'Non gradées'], ['grad', 'Gradées']].map(([k, t]) => `<button type="button" role="tab" class="${L.mode === k ? 'on' : ''}" aria-selected="${L.mode === k}" data-lv-mode="${k}">${esc(F(t))}</button>`).join('')}</span>`;
    const lignes = vus.map((g, i) => `<button type="button" class="lv-l" data-lv-v="${i}"><span class="lv-st">${g.cartes.slice(0, 3).map((x, j) => vignette(x.c, `left:${j * 10}px;transform:rotate(${(j - 1) * 4}deg)`)).join('')}</span>
      <span class="lv-m"><b>${esc(g.u)}</b><span>${esc(F('{0} de tes cartes', g.cartes.length))}${g.pays ? ' · ' + esc(pays(g.pays)) : ''}</span></span>
      <span class="lvd-x"><b class="num">${esc(eur(g.tot))}</b><span class="lv-l2">${pastille(g.p)}</span></span><span class="lv-chev" aria-hidden="true">›</span></button>`).join('');
    const vide = gs.length ? '' : `<div class="small lv-vide">${esc(F(grad ? 'Aucun vendeur n’a plusieurs de tes cartes gradées pour le moment.' : 'Aucun vendeur n’a plusieurs de tes cartes non gradées pour le moment.'))}</div>`;
    const plus = gs.length > MONTRES ? `<button type="button" class="lvd-plus" data-lv-tout="1">${bi(L.tout, esc(F('Voir les {0} vendeurs', gs.length)), esc(F('Voir moins')))}</button>` : '';
    const lk = lien(ebayHome() + '/');
    return `<div class="lvd-h"><b>${esc(F('Chez un même vendeur'))}</b>${seg}</div>${lignes}${vide}${plus}
      <div class="lvd-pied">${esc(F(grad ? 'En vert : au moins 15 % sous le prix moyen demandé pour la même note.' : 'En vert : au moins 15 % sous la cote.'))} ${esc(F('Annonces en cours.'))}${lk.partner ? ' ' + esc(F('Liens partenaires.')) : ''}</div>`;
  }

  /* Lire les annonces prend plusieurs secondes : en arrivant, le bloc poussait toutes les cartes de 200 px, à chaque visite (25/12/2026).
     La dernière réponse est donc gardée : celle du jour est montrée dès l'ouverture ; une plus ancienne garde la place, avec les
     vendeurs mais sans ses prix (lv-hier), le temps de relire. Le bloc ne se déplie, en douceur, que la toute première fois. */
  const GARDE = load('lots', null) || {}; // { jeu : { t, lues : [[clé de la carte, réponse réduite aux vendeurs montrés]] } }
  const relu = new Set(); // jeux dont les annonces ont été relues depuis l'ouverture : une réponse d'un autre jour n'y sert plus
  let vu = ''; // ce que montre le bloc (null : les vendeurs d'un autre jour)
  function place() {
    const g = GARDE[GAME], envies = new Set(wish.items.map(x => x.key)), vieux = g && Date.now() - g.t >= 864e5, hier = vieux && !relu.has(GAME);
    L.groupes = grouper(g && (!vieux || hier) ? g.lues.map(([k, d]) => [envies.has(k) && BYKEY.get(k), d]).filter(x => x[0]) : []);
    const h = contenu(); vu = hier ? null : h;
    return `<div id="lv-box" class="panel lv-p${hier ? ' lv-hier' : ''}"${!h ? ' hidden' : hier ? ' inert' : ''}>${h}</div>`;
  }
  function bloc() {
    const box = document.getElementById('lv-box'), h = contenu(); if (!box || (h === vu && !box.hidden)) return;
    const r = box.getBoundingClientRect(), suite = box.nextElementSibling, y = suite && suite.getBoundingClientRect().top;
    vu = h; box.hidden = !h; if (h) { box.className = 'panel lv-p'; box.inert = false; box.innerHTML = h; }
    const fin = box.offsetHeight; if (fin === Math.round(r.height) || !suite) return; // même hauteur : il change sur place
    if ((h ? box.getBoundingClientRect() : r).top < 0) { scrollBy(0, suite.getBoundingClientRect().top - y); return; } // déjà plus bas dans la page : rien ne bouge à l'écran
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pli = n => ({ height: n + 'px', overflow: 'hidden', ...(n ? {} : { paddingTop: 0, paddingBottom: 0, marginTop: 0, opacity: 0 }) });
    box.hidden = false; box.animate([pli(r.height), pli(fin)], { duration: 380, easing: 'cubic-bezier(.3,.8,.3,1)' }).onfinish = () => { box.hidden = !vu; };
  }

  function fenetre(g) {
    // Fenêtre allégée (11/12/2026, « beaucoup d'information, pas très clair ») : par carte, le prix et une pastille ;
    // la tendance de la cote devient une flèche dans la pastille ; une seule phrase d'explication en bas.
    const grad = L.mode === 'grad', lk = lien(`${ebayHome()}/sch/i.html?_ssn=${encodeURIComponent(g.u)}`);
    const tot = g.cartes.reduce((s, x) => s + x.px, 0);
    const d = document.createElement('dialog'); d.className = 'sheet lv-sheet';
    const sous = [g.pays ? pays(g.pays) : '', g.av ? F('{0} % d’avis positifs sur {1}', g.av.pc.toLocaleString(LOCALE), g.av.n.toLocaleString(LOCALE)) : ''].filter(Boolean).join(' · ');
    d.innerHTML = `<div class="sheet-in"><div><div class="between lvd-tete"><b class="lvd-nom">${esc(g.u)}</b><button type="button" class="lv-x-btn" data-lv-fermer="1" aria-label="${esc(F('Fermer'))}">✕</button></div>${sous ? `<div class="small">${esc(sous)}</div>` : ''}</div>
      <div>${g.cartes.map(x => { const l = lien(x.url); return `<div class="lv-c${!grad && x.id ? ' mes' : ''}"><a class="lv-c-a" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${vignette(x.c)}
        <span class="lv-m"><b class="lv-cn"><span>${esc(cardName(x.c))}</span>${x.note ? `<span class="lv-note">PSA ${x.note}</span>` : ''}</b><span>${esc(setName(x.c.set))} · ${esc(x.c.num)}</span></span>
        <span class="lvd-x"><b class="num">${esc(eur(x.px))}</b><span class="lv-l2">${pastille(x.p, grad ? '' : fleche(x.c))}</span></span></a>
        ${!grad && x.id ? `<button type="button" class="lv-mes" data-ap-item="${esc(x.id)}" data-ap-key="${esc(x.c.key)}" title="${esc(F('Mesurer le centrage'))}" aria-label="${esc(F('Mesurer le centrage'))}">${icon('ruler', 18)}</button>` : ''}</div>`; }).join('')}
      <div class="lv-tot"><b>${esc(F('{0} cartes : {1}', g.cartes.length, eur(tot)))}</b>${pastille(g.p)}</div></div>
      <div class="lv-act"><a class="btn primary" href="${esc(lk.url)}" target="_blank" rel="noopener${lk.partner ? ' sponsored' : ''}">${esc(F('Voir ses annonces sur eBay'))} ↗</a><span class="small">${esc(linkTag(lk).replace(/^./, m => m.toUpperCase()))}</span></div>
      <div class="small">${esc(F(grad ? '% : par rapport au prix moyen demandé sur eBay pour la même note.' : '% : par rapport à la cote. ↗ ↘ : la cote monte ou baisse depuis un mois. Règle : mesurer le centrage sur les photos du vendeur.'))}</div></div>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => setTimeout(() => d.remove(), 0));
    d.addEventListener('click', e => {
      if (e.target === d || (e.target.closest && e.target.closest('[data-lv-fermer]'))) d.close();
      // « Mesurer le centrage » : la fenêtre se ferme, annonce-photos.js ouvre la photo du vendeur
      else if (e.target.closest && e.target.closest('[data-ap-item]')) d.close();
    });
    if (typeof i18nApply === 'function') i18nApply(d);
    d.showModal();
    if (window.goatcounter && goatcounter.count) try { goatcounter.count({ path: 'envies/vendeur-' + L.mode, title: 'Chez un même vendeur', event: true }); } catch (e) { /* stats facultatives */ }
  }

  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('#lv-box [data-lv-mode], #lv-box [data-lv-v], #lv-box [data-lv-tout]'); if (!t) return;
    e.preventDefault();
    if (t.dataset.lvMode) { L.mode = t.dataset.lvMode; L.tout = false; bloc(); return; }
    if (t.dataset.lvTout) { L.tout = !L.tout; bloc(); return; }
    const gs = L.groupes[L.mode], g = gs[+t.dataset.lvV]; if (g) fenetre(g);
  });

  window.CallItLots = {
    place,
    remplir(lues) {
      const G = L.groupes = grouper(lues), noms = new Set([...G.brut, ...G.grad].map(g => g.u));
      relu.add(GAME);
      if (lues.length) { // rien lu (eBay ne répond pas) : la dernière réponse reste
        GARDE[GAME] = { t: Date.now(), lues: lues.map(([c, d]) => [c.key, { devise: d.devise, moyPSA: d.moyPSA, vendeurs: (d.vendeurs || []).filter(v => noms.has(v.u)) }]).filter(x => x[1].vendeurs.length) };
        save('lots', GARDE);
      }
      bloc();
    },
    grouper, // essais
  };
})();
