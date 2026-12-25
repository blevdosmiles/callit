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
      const cote0 = price(c) || null;
      for (const v of d.vendeurs) {
        const px = enE(v.prix, d.devise); if (px == null) continue;
        const cote = cote0 && !v.g ? cote0 * (OWN_COND_K[v.e] || 1) : null; // la cote de cet état (même table que Ma collection) ; état pas écrit : la cote
        if (!v.g) ajoute(brut, v, { c, px, ref: cote, p: pct(px, cote), url: v.url, id: v.id, e: v.e });
        else {
          const m = d.moyPSA && d.moyPSA[v.g], ref = m ? enE(m.moy, d.devise) : null;
          ajoute(grad, v, { c, px, ref, p: pct(px, ref), note: v.g, url: v.url });
        }
      }
    }
    const seule = g => { const n = new Map(); for (const [k, x] of g.cartes) { const o = x.id && n.get(x.id); if (o && (o.ref || 1e9) <= (x.ref || 1e9)) g.cartes.delete(k); else { if (o) g.cartes.delete(o.c.key); if (x.id) n.set(x.id, x); } } return g; }; // une annonce trouvée pour deux cartes (Psykokwak 151 anglais et japonais, même numéro) ne compte qu'une fois
    const liste = m => [...m.values()].map(seule).filter(g => g.cartes.size >= 2).map(g => {
      const cartes = [...g.cartes.values()].sort((a, b) => b.px - a.px);
      const tot = cartes.reduce((s, x) => s + x.px, 0), avecRef = cartes.filter(x => x.ref);
      const ref = avecRef.length === cartes.length ? avecRef.reduce((s, x) => s + x.ref, 0) : null;
      return { ...g, cartes, tot, p: ref ? pct(tot, ref) : null };
    }).sort((a, b) => b.cartes.length - a.cartes.length || (a.p == null) - (b.p == null) || (a.p || 0) - (b.p || 0));
    return { brut: liste(brut), grad: liste(grad) };
  }

  /* Selon les goûts (maquette, 25/12/2026, demande de Jérémie) : le même bloc pour un Pokémon préféré ou un illustrateur suivi, avec un budget.
     Le budget prend d'abord les cartes les mieux placées par rapport à la cote, tant que le total tient dedans. Une carte
     à plus de 50 % au-dessus de la cote n'est jamais cochée d'office : elle reste proposée dans la fenêtre du vendeur. */
  const CUR_SIGNE = () => prixEn(20, userCur()).replace(/[\d\s\u00a0\u202f.,]/g, '');
  const BUDGETS = [0, 20, 50, 100, 200];
  let ESSAI = null;
  const G2 = { quoi: 'envies', budget: 0, etat: '' };
  // État minimum : une carte moins bonne n'est jamais cochée. Un état pas écrit reste proposé, avec « État ? »
  const ETATS_MIN = ['NM', 'EX', 'GD', 'LP'];
  const assez = x => x.note || !G2.etat || !x.e || COND_RANK[x.e] <= COND_RANK[G2.etat];
  const nomEtat = k => (k === 'grad' ? F('Gradées') : k === '' ? F('Tous états') : k === 'NM' ? 'NM' : F('{0} et mieux', k));
  const etatPil = x => (x.note ? '' : `<span class="lv-etat${x.e ? '' : ' sans'}"${x.e ? ` style="--c:${COND_COL[x.e]}"` : ''}>${x.e || esc(F('État ?'))}</span>`);
  function sujets() {
    const f = load('favs', {}), l = [['envies', F('Mes envies')]];
    for (const x of (Array.isArray(f.pkm) ? f.pkm : [])) if (x && x.t === 'dex') l.push(['dex:' + x.v, speciesName(String(x.v))]);
    for (const n of follows) l.push(['art:' + n, n]);
    return l;
  }
  const nomSujet = () => (sujets().find(x => x[0] === G2.quoi) || sujets()[0])[1];
  const nomBudget = b => (b ? F('{0} max', prixEn(b, userCur())) : F('Budget'));
  function choisies(g) { // les cartes que le budget permet
    const l = g.cartes.slice().sort((a, b) => (a.p == null) - (b.p == null) || (a.p || 0) - (b.p || 0)), ok = new Set(); let t = 0;
    for (const x of l) if (assez(x) && !(x.p > 0.5) && (!G2.budget || toUser(t + x.px) <= G2.budget)) { ok.add(x); t += x.px; }
    return ok;
  }
  const bilan = xs => { const l = [...xs], tot = l.reduce((s, x) => s + x.px, 0), ref = l.length && l.every(x => x.ref) ? l.reduce((s, x) => s + x.ref, 0) : null; return { n: l.length, tot, p: ref ? pct(tot, ref) : null }; };
  function rangs(gs) {
    return gs.map(g => { const ok = choisies(g); return { g, ok, ...bilan(ok) }; }).filter(x => x.n >= 2)
      .sort((a, b) => (a.p > ROUGE) - (b.p > ROUGE) || b.n - a.n || (a.p == null) - (b.p == null) || (a.p || 0) - (b.p || 0));
  }
  function contenu() {
    const G = L.groupes;
    if (!G.brut.length && !G.grad.length && G2.quoi === 'envies') return '';
    if (!G[L.mode].length && G[L.mode === 'brut' ? 'grad' : 'brut'].length) L.mode = L.mode === 'brut' ? 'grad' : 'brut';
    const gs = rangs(G[L.mode]), vus = L.tout ? gs : gs.slice(0, MONTRES), grad = L.mode === 'grad';
    const etat = grad ? 'grad' : G2.etat, seg = `<button type="button" class="btn small ce-menu" data-act="lvetat" aria-haspopup="dialog">${COND_COL[etat] ? condDot(etat) : ''}<span>${esc(nomEtat(etat))}</span>${chevBas}</button>`;
    const lignes = vus.map(({ g, ok, n, tot, p }, i) => `<button type="button" class="lv-l" data-lv-v="${i}"><span class="lv-st">${[...ok].slice(0, 3).map((x, j) => vignette(x.c, `left:${j * 10}px;transform:rotate(${(j - 1) * 4}deg)`)).join('')}</span>
      <span class="lv-m"><b>${esc(g.u)}</b><span>${esc(F('{0} cartes', n))}${g.pays ? ' · ' + esc(pays(g.pays)) : ''}</span></span>
      <span class="lvd-x"><b class="num">${esc(eur(tot))}</b><span class="lv-l2">${pastille(p)}</span></span><span class="lv-chev" aria-hidden="true">›</span></button>`).join('');
    const vide = gs.length ? '' : `<div class="small lv-vide">${esc(F(grad ? 'Aucun vendeur n’a plusieurs de tes cartes gradées pour le moment.' : 'Aucun vendeur n’a plusieurs de tes cartes non gradées pour le moment.'))}</div>`;
    const plus = gs.length > MONTRES ? `<button type="button" class="lvd-plus" data-lv-tout="1">${bi(L.tout, esc(F('Voir les {0} vendeurs', gs.length)), esc(F('Voir moins')))}</button>` : '';
    const lk = lien(ebayHome() + '/');
    return `<div class="lvd-h"><div class="ce-ligne lv-titre"><b>${esc(F('Chez un même vendeur'))}</b>${seg}</div><div class="ce-ligne lv-choix"><button type="button" class="btn small ce-menu" data-act="lvquoi" aria-haspopup="dialog"><span>${esc(nomSujet())}</span>${chevBas}</button><button type="button" class="btn small ce-menu" data-act="lvbudget" aria-haspopup="dialog"><span>${esc(nomBudget(G2.budget))}</span>${chevBas}</button></div></div>${lignes}${vide}${plus}
      <div class="lvd-pied">${esc(F(grad ? 'En vert : au moins 15 % sous le prix moyen demandé pour la même note.' : 'En vert : au moins 15 % sous la cote pour cet état.'))} ${esc(F('Annonces en cours.'))}${lk.partner ? ' ' + esc(F('Liens partenaires.')) : ''}</div>`;
  }

  /* Lire les annonces prend plusieurs secondes : en arrivant, le bloc poussait toutes les cartes de 200 px, à chaque visite (25/12/2026).
     La dernière réponse est donc gardée : celle du jour est montrée dès l'ouverture ; une plus ancienne garde la place, avec les
     vendeurs mais sans ses prix (lv-hier), le temps de relire. Le bloc ne se déplie, en douceur, que la toute première fois. */
  const GARDE = load('lots', null) || {}; // { jeu : { t, lues : [[clé de la carte, réponse réduite aux vendeurs montrés]] } }
  const relu = new Set(); // jeux dont les annonces ont été relues depuis l'ouverture : une réponse d'un autre jour n'y sert plus
  let vu = ''; // ce que montre le bloc (null : les vendeurs d'un autre jour)
  function place() {
    const g = GARDE[GAME], envies = new Set(wish.items.map(x => x.key)), vieux = g && Date.now() - g.t >= 864e5, hier = vieux && !relu.has(GAME);
    if (G2.quoi === 'envies' && !ESSAI) L.groupes = grouper(g && (!vieux || hier) ? g.lues.map(([k, d]) => [envies.has(k) && BYKEY.get(k), d]).filter(x => x[0]) : []);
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
        const ok = choisies(g), d = document.createElement('dialog'); d.className = 'sheet lv-sheet';
    const COCHE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', cartes = g.cartes.slice().sort((a, b) => ok.has(b) - ok.has(a) || assez(b) - assez(a) || (a.p == null) - (b.p == null) || (a.p || 0) - (b.p || 0));
    const total = () => { const b = bilan(ok); return `<b>${esc(F(b.n > 1 ? '{0} cartes : {1}' : '{0} carte : {1}', b.n, eur(b.tot)))}${G2.budget ? ` <span class="lv-sur">/ ${esc(prixEn(G2.budget, userCur()))}</span>` : ''}</b>${pastille(b.p)}`; };
    const sous = [g.pays ? pays(g.pays) : '', g.av ? F('{0} % d’avis positifs sur {1}', g.av.pc.toLocaleString(LOCALE), g.av.n.toLocaleString(LOCALE)) : ''].filter(Boolean).join(' · ');
    d.innerHTML = `<div class="sheet-in"><div><div class="between lvd-tete"><b class="lvd-nom">${esc(g.u)}</b><button type="button" class="lv-x-btn" data-lv-fermer="1" aria-label="${esc(F('Fermer'))}">✕</button></div>${sous ? `<div class="small">${esc(sous)}</div>` : ''}</div>
      <div>${cartes.map((x, i) => { const l = lien(x.url); return `<div class="lv-c${!grad && x.id ? ' mes' : ''}${ok.has(x) ? '' : ' non'}"><button type="button" class="lv-ck" role="checkbox" aria-checked="${ok.has(x)}" data-lv-ck="${i}" aria-label="${esc(cardName(x.c))}">${COCHE}</button><a class="lv-c-a" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${vignette(x.c)}
        <span class="lv-m"><b class="lv-cn"><span>${esc(cardName(x.c))}</span>${x.note ? `<span class="lv-note">PSA ${x.note}</span>` : ''}</b><span>${etatPil(x)}${esc(setName(x.c.set))} · ${esc(x.c.num)}</span></span>
        <span class="lvd-x"><b class="num">${esc(eur(x.px))}</b><span class="lv-l2">${pastille(x.p, grad ? '' : fleche(x.c))}</span></span></a>
        ${!grad && x.id ? `<button type="button" class="lv-mes" data-ap-item="${esc(x.id)}" data-ap-key="${esc(x.c.key)}" title="${esc(F('Mesurer le centrage'))}" aria-label="${esc(F('Mesurer le centrage'))}">${icon('ruler', 18)}</button>` : ''}</div>`; }).join('')}
      <div class="lv-tot">${total()}</div></div>
      <div class="lv-act"><a class="btn primary" href="${esc(lk.url)}" target="_blank" rel="noopener${lk.partner ? ' sponsored' : ''}">${esc(F('Voir ses annonces sur eBay'))} ↗</a><span class="small">${esc(linkTag(lk).replace(/^./, m => m.toUpperCase()))}</span></div>
      <div class="small">${esc(F(grad ? '% : par rapport au prix moyen demandé sur eBay pour la même note.' : '% : par rapport à la cote pour cet état. ↗ ↘ : la cote monte ou baisse depuis un mois. Règle : mesurer le centrage sur les photos du vendeur.'))}</div></div>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => setTimeout(() => d.remove(), 0));
    d.addEventListener('click', e => {
      const ck = e.target.closest && e.target.closest('[data-lv-ck]');
      if (ck) { const x = cartes[+ck.dataset.lvCk], on = !ok.has(x); on ? ok.add(x) : ok.delete(x); ck.setAttribute('aria-checked', on); ck.parentNode.classList.toggle('non', !on); d.querySelector('.lv-tot').innerHTML = total(); return; }
      if (e.target === d || (e.target.closest && e.target.closest('[data-lv-fermer]'))) d.close();
      // « Mesurer le centrage » : la fenêtre se ferme, annonce-photos.js ouvre la photo du vendeur
      else if (e.target.closest && e.target.closest('[data-ap-item]')) d.close();
    });
    if (typeof i18nApply === 'function') i18nApply(d);
    d.showModal();
    if (window.goatcounter && goatcounter.count) try { goatcounter.count({ path: 'envies/vendeur-' + L.mode, title: 'Chez un même vendeur', event: true }); } catch (e) { /* stats facultatives */ }
  }

  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('#lv-box [data-lv-mode], #lv-box [data-lv-v], #lv-box [data-lv-tout], #lv-box [data-act]'); if (!t) return;
    e.preventDefault();
    if (t.dataset.act === 'lvquoi') { menuBouton(t, F('Quoi chercher'), sujets().map(x => [...x, '']), G2.quoi, v => { G2.quoi = v; L.tout = false; lire(); }); return; }
    if (t.dataset.act === 'lvetat') {
      const cur = L.mode === 'grad' ? 'grad' : G2.etat;
      menuBouton(t, F('État minimum'), ['', ...ETATS_MIN, 'grad'].map(k => [k, nomEtat(k), '']), cur, v => { L.mode = v === 'grad' ? 'grad' : 'brut'; if (v !== 'grad') G2.etat = v; L.tout = false; bloc(); });
      document.querySelectorAll('.ce-pop .ch-opt').forEach(o => { const s = o.querySelector('span'); s.insertAdjacentHTML('beforebegin', COND_COL[o.dataset.v] ? condDot(o.dataset.v) : '<i class="cnd-d" style="--c:transparent"></i>'); });
      return;
    }
    if (t.dataset.act === 'lvbudget') { menuBouton(t, F('Budget'), [...new Set([...BUDGETS, G2.budget])].sort((a, b) => a - b).map(b => [String(b), b ? nomBudget(b) : F('Sans limite'), '']), String(G2.budget), v => { G2.budget = +v; bloc(); });
      // Son propre montant : en tête de la liste, pour rester au-dessus du clavier
      const d = document.querySelector('dialog.ce-pop'), f = document.createElement('form'); f.className = 'lv-libre';
      f.innerHTML = `<input name="b" inputmode="decimal" autocomplete="off" placeholder="${esc(F('Ton montant'))}" aria-label="${esc(F('Ton montant'))}" value="${G2.budget && !BUDGETS.includes(G2.budget) ? G2.budget : ''}"><span>${esc(CUR_SIGNE())}</span><button type="submit" class="btn small primary">OK</button>`;
      d.querySelector('.ce-pop-l').prepend(f);
      f.onsubmit = e => { e.preventDefault(); const n = parseFloat(f.b.value.replace(/\s/g, '').replace(',', '.')); if (!(n > 0)) { f.b.focus(); return; } G2.budget = n; t.querySelector('span').textContent = nomBudget(n); d.dispatchEvent(new Event('cancel', { cancelable: true })); setTimeout(bloc, calmMotion() ? 0 : 300); };
      return; }
    if (t.dataset.lvMode) { L.mode = t.dataset.lvMode; L.tout = false; bloc(); return; }
    if (t.dataset.lvTout) { L.tout = !L.tout; bloc(); return; }
    const x = rangs(L.groupes[L.mode])[+t.dataset.lvV]; if (x) fenetre(x.g);
  });

  // MAQUETTE : annonces relevées à la main dans lv-essai.json ; en ligne, le serveur les lira (une recherche par goût, puis une par vendeur)
  async function lire() {
    if (!ESSAI) ESSAI = await (await fetch('lv-essai.json')).json();
    const have = new Set(collection.map(it => it.key));
    L.groupes = grouper((ESSAI[G2.quoi] || []).map(([k, d]) => [!have.has(k) && BYKEY.get(k), d]).filter(x => x[0])); bloc();
  }
  window.CallItLots = {
    essai(q, b, e = '') { G2.quoi = q; G2.budget = b; G2.etat = e; return lire(); },
    place,
    remplir(lues) {
      if (ESSAI) return; // maquette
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
