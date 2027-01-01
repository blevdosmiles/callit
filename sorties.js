/* CallIt! · Sorties et « ce qu'on tire en moyenne » (demande du 30/11/2026)
   1. Écran #/sorties : calendrier des sorties du JCC Pokémon (data/sorties.json, rempli à la main depuis les annonces
      officielles ; la source de chaque date reste dans ce fichier, plus à l'écran depuis le 01/01/2027). Deux zones : Europe et États-Unis (même jour partout, The Pokémon Company
      International) et Japon.
   2. Fiche d'un produit scellé : ce qu'on tire en moyenne en ouvrant ses boosters = somme, pour chaque rareté, de
      (taux par booster × cote CallIt! moyenne des cartes de cette rareté) × nombre de boosters, à côté de la cote du produit.
      Taux : articles « Pull Rates » de TCGplayer (data/taux_drop.json, chaque set cite son article et ses boosters ouverts).
      On suppose, comme TCGplayer, que chaque carte d'une rareté sort aussi souvent que les autres. Seules les raretés
      mesurées comptent : communes, peu communes, rares et reverses ne sont jamais ajoutées (la moyenne est donc un plancher).
      Plus le top 3 des cartes les plus chères du set, avec leur chance par booster.
   3. Le classement (#/rendement) : les scellés qui rendent la plus grande part de leur prix en moyenne.
   Nombre de boosters : seulement les formats sûrs (annonces officielles : présentoir 36, coffret Dresseur d'élite 9,
   lot de boosters 6, Stratégies et Combats 4, blisters « N-Pack », « (N Boosters) » dans le nom) et quelques coffrets
   relevés un par un. Les autres produits (coffrets Pokémon Center, collections, tins…) n'ont pas de calcul.
   Réutilise les fonctions de app/ (DB, CARDS, SEALED, loadSealed, sealSet, sPrice, price, eur, cimg…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  let TAUX = null, SORTIES = null;
  const got = {};
  const charge = (nom, set) => got[nom] || (got[nom] = fetch('data/' + nom + '.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => { if (j) { set(j); render(); } }).catch(() => { got[nom] = 0; }));
  const taux = () => { if (!TAUX) charge('taux_drop', j => { TAUX = j; EV.clear(); }); return TAUX; };
  // Photos des produits (les mêmes que les boîtes de la salle 3D : salle3d/boites/index.json, PR #282)
  let PHOTOS = null;
  const photos = () => { if (!PHOTOS) { if (!got.ph) { got.ph = fetch(surSite('salle3d/boites/index.json')).then(r => r.ok ? r.json() : null).then(j => { if (j) { PHOTOS = j.actif && j.p ? j.p : {}; if (route() === 'rendement' || route() === 'sorties') render(); } }).catch(() => { got.ph = 0; }); } } return PHOTOS; };
  const sorties = () => { if (!SORTIES) charge('sorties', j => { SORTIES = j; }); return SORTIES; };

  const RAR = {
    'Double rare': 'Double rare', 'Ultra Rare': 'Ultra rare', 'Illustration rare': 'Illustration rare',
    'Special illustration rare': 'Illustration spéciale', 'Hyper rare': 'Hyper rare (dorée)', 'Mega Hyper Rare': 'Méga hyper rare (dorée)',
    'Mega Attack Rare': 'Méga attaque rare', 'ACE SPEC Rare': 'ACE SPEC', 'Shiny rare': 'Chromatique', 'Shiny Ultra Rare': 'Ultra rare chromatique',
    'Futuristic Rare': 'Futuriste rare', 'RGB Rare': 'Rare RVB', 'Black White Rare': 'Rare Noir et Blanc', '30th-c': 'Collection Classique'
  };
  const rarNom = k => tr(RAR[k] || k);

  /* Nombre de boosters d'un produit européen. null = on ne sait pas (pas de calcul). */
  const UN_PAR_UN = { // relevés dans l'annonce officielle du 2/11/2026 (pokemon.com)
    895577: { n: 29, plus: 'un booster spécial de 3 cartes Collection Classique' }, // Collection Ultra-Premium Mentali-ex : 30 boosters dont 1 spécial
    895578: { n: 29, plus: 'un booster spécial de 3 cartes Collection Classique' }, // … Noctali-ex
    895574: { n: 8 }, // Collection Premium Métamorph
    895575: { n: 5 }, 895576: { n: 5 } // Collections avec figurine Mewtwo et Mew
  };
  function boosters(x) {
    if (!x || x.asia || /\bID\/TH\b|Indonesian|Thai\b/i.test(x.name)) return null; // éditions d'Asie que le repérage « asia » ne voit pas
    if (UN_PAR_UN[x.id]) return UN_PAR_UN[x.id];
    const n = x.name; let m;
    if (/Fun Pack|Jumbo|\(\d+ Cards?\)|Display|Pokémon Center|Classic Collection|Stadium|Case$/i.test(n) && !/24 Sleeved Booster Case$/i.test(n)) return null;
    if (/24 Sleeved Booster Case$/i.test(n)) return { n: 24 };
    if ((m = n.match(/\((\d+) Boosters?\)/i))) return { n: +m[1] };
    if (/Booster Box$/i.test(n)) return { n: 36 };
    if (/Booster Bundle$/i.test(n)) return { n: 6 };
    if (/Elite Trainer Box$/i.test(n)) return { n: 9 };
    if (/Build & Battle Box$/i.test(n)) return { n: 4 };
    if ((m = n.match(/(\d)-Pack Blister$/i))) return { n: +m[1] };
    if (/Booster$/i.test(n)) return { n: 1 };
    return null;
  }
  // Set d'un produit : le même repérage que le logo de la fiche (sealSet), plus « 151 » (nom trop court pour lui)
  function setDe(x) {
    if (/^151\b/.test(x.name)) return 'sv03.5';
    const st = typeof sealSet === 'function' ? sealSet(x) : null; return st ? st.id : null;
  }
  const setIdx = id => DB.sets.findIndex(s => s.id === id && s.reg === 'en');

  /* Valeur moyenne des cartes tirées par booster, pour un set. Mise en cache jusqu'au prochain relevé de prix. */
  const EV = new Map();
  function ev(setId) {
    const T = taux(); if (!T || !T.sets[setId] || !PKM || !DB) return null;
    const cle = setId + '|' + (typeof priceDate === 'function' ? priceDate() : '');
    if (EV.has(cle)) return EV.get(cle);
    const S0 = T.sets[setId], si = setIdx(setId);
    const lignes = [], toutes = [];
    const cartesDe = k => { const sk = DB.sets.some(s => s.id === k) ? setIdx(k) : -1; return CARDS.filter(c => !c.x && (sk >= 0 ? c.s === sk : c.s === si && rar(c) === k)); };
    for (const [k, pct] of Object.entries(S0.r)) {
      const cs = cartesDe(k); if (!cs.length) continue;
      const cotes = cs.map(c => [c, price(c)]).filter(([, p]) => p > 0);
      if (!cotes.length) continue;
      const moy = cotes.reduce((s, [, p]) => s + p, 0) / cotes.length;
      lignes.push({ k, pct, n: cs.length, sansCote: cs.length - cotes.length, moy, v: pct / 100 * moy });
      for (const [c, p] of cotes) toutes.push({ c, p, k, chance: pct / 100 / cs.length });
    }
    for (const k of S0.inconnu || []) for (const c of cartesDe(k)) { const p = price(c); if (p > 0) toutes.push({ c, p, k, chance: null }); }
    if (!lignes.length) { EV.set(cle, null); return null; }
    toutes.sort((a, b) => b.p - a.p); lignes.sort((a, b) => b.pct - a.pct);
    const r = { S: S0, lignes, parBooster: lignes.reduce((s, l) => s + l.v, 0), top: toutes.slice(0, 3), topTaux: toutes.filter(t => t.chance).slice(0, 3), inconnu: (S0.inconnu || []).filter(k => cartesDe(k).length) };
    EV.set(cle, r); return r;
  }
  // Un produit scellé : boosters, valeur moyenne tirée, cote du produit
  function calcul(x) {
    const b = boosters(x), sid = b && setDe(x), e = sid && ev(sid), p = sPrice(x);
    if (!e) return null;
    const total = e.parBooster * b.n;
    return { b, e, total, prix: p, part: p ? total / p : null, sid };
  }

  const pct = v => (v >= 10 ? Math.round(v) : +v.toFixed(v >= 1 ? 1 : 2)).toLocaleString(LOCALE) + ' %';
  const unSur = f => { const n = Math.round(1 / f); return n.toLocaleString(LOCALE); };
  const nb = n => n.toLocaleString(LOCALE);

  /* ---------- Bloc de la fiche d'un scellé ---------- */
  function blocFiche(x) {
    const k = calcul(x); if (!k) return '';
    const { b, e, total, prix } = k, S0 = e.S;
    const gros = e.lignes.filter(l => /Special|Hyper|Futuristic|Mega Attack|Shiny Ultra|30th-c/.test(l.k)).reduce((s, l) => s + l.pct / 100, 0);
    const auMoins = gros ? 1 - Math.pow(1 - gros, b.n) : null;
    const ecart = prix ? total - prix : null;
    const top1 = e.top[0];
    const sansTop = top1 && top1.chance ? total - top1.chance * top1.p * b.n : null;
    return `<div class="sect between"><h2 class="h2">${tr('Ce qu’on tire en moyenne')}</h2><span class="sub">${F(b.n > 1 ? '{0} boosters' : '{0} booster', nb(b.n))}</span></div>
  <div class="pad"><div class="ev-box">
    <div class="ev-big"><div><div class="lab">${tr('Cartes rares tirées')}</div><div class="val num">${eur(total)}</div></div><div><div class="lab">${tr('Cote du produit')}</div><div class="val num">${prix ? eur(prix) : '—'}</div></div></div>
    <div class="ev-txt">${ecart == null ? '' : ecart < 0 ? `<div class="small">${F('En moyenne, l’ouvrir rapporte {0} que de le revendre fermé.', `<b class="loss">${F('{0} de moins', eur(-ecart))}</b>`)}</div>` : `<div class="small">${F('En moyenne, les cartes rares valent {0} de plus que le produit fermé.', `<b class="gain">${eur(ecart)}</b>`)}</div>`}
    ${auMoins != null ? `<div class="small" style="margin-top:8px">${F('Au moins une carte illustration spéciale ou plus rare : {0}', `<b style="color:var(--ink)">${pct(auMoins * 100)}</b>`)}</div><div class="ev-bar"><i style="width:${Math.max(2, Math.round(auMoins * 100))}%"></i></div>` : ''}</div>
    <div class="ev-rt"><span class="lab">${tr('Rareté')}</span><span class="lab r">${tr('1 booster sur')}</span><span class="lab r">${tr('Cote moy.')}</span>
    ${e.lignes.map(l => `<b>${esc(rarNom(l.k))}</b><span class="r num">${unSur(l.pct / 100)}</span><span class="r num">${eur(l.moy)}</span>`).join('')}</div>
  </div></div>
  ${e.top.length ? `<div class="sect between"><h2 class="h2" style="font-size:var(--t-m);font-family:var(--sans)">${tr('Les cartes les plus recherchées')}</h2><span class="sub">${tr('chance par booster')}</span></div>
  <div class="list">${e.top.map(t => `<a class="line" href="#/carte/${encodeURIComponent(t.c.key)}"><span class="thumb">${cimg(t.c)}</span><span class="mid"><b>${esc(cardName(t.c))}</b><span>${esc(rarNom(t.k))} · ${esc(t.c.num)}</span></span><span class="px"><b class="num">${eur(t.p)}</b><span>${t.chance ? F('1 sur {0}', unSur(t.chance)) : tr('pas encore mesurée')}</span></span></a>`).join('')}</div>` : ''}
  <div class="pad" style="margin-top:12px"><div class="small">${tr('Chaque ouverture est différente : c’est une moyenne sur beaucoup de boosters, pas une promesse.')}</div>
    <details class="ctr-seuils" style="margin-top:8px"><summary>${tr('Comment c’est calculé')}</summary><p class="small">${F('Taux mesurés par TCGplayer sur {0} boosters anglais ({1}).', nb(S0.n), `<a href="${esc(S0.u)}" target="_blank" rel="noopener">${tr('article du')} ${fdate(S0.d)}</a>`)} ${F('Cotes CallIt! du {0}.', fdate(priceDate()))}
    ${sansTop != null && top1.p * top1.chance * b.n > total * 0.25 ? F('La moyenne est tirée vers le haut par {0} ({1}, 1 chance sur {2} par booster) : sans elle, {3}.', esc(cardName(top1.c)), eur(top1.p), unSur(top1.chance), eur(sansTop)) : ''}
    ${tr('Communes, peu communes, rares et reverses non comptées : la vraie moyenne est un peu plus haute.')}
    ${e.inconnu.length ? F('Pas de taux fiable pour : {0} (non comptées).', esc(e.inconnu.map(rarNom).join(', '))) : ''}
    ${b.plus ? F('Le coffret contient aussi {0}, non compté.', esc(tr(b.plus))) : ''}
    ${S0.note === 'petit échantillon' ? tr('Échantillon petit : ces taux sont approximatifs.') : ''}</p></details></div>`;
  }

  /* ---------- Classement : les scellés qui rendent le plus en moyenne ---------- */
  function classement() {
    if (!SEALED) { loadSealed(); return null; }
    if (!taux()) return null;
    const out = [];
    for (const x of SEALED.vente) {
      const p = sPrice(x); if (!p || p < 3 || x.asia) continue;
      const k = calcul(x); if (k && k.part) out.push({ x, k });
    }
    return out.sort((a, b) => b.k.part - a.k.part);
  }
  /* Type de produit pour le classement (demande du 6/12/2026 : « par UPC, ETB, bundle… ») : lu dans le nom,
     comme le nombre de boosters. Displays = boîtes de 36 ou 18 boosters et caisses de 24 boosters sous blister. */
  const TYPES = [
    ['display', 'Displays', 'Displays'], ['etb', 'ETB', 'ETB'], ['bundle', 'Bundles', 'Boosters'],
    ['coffret', 'Coffrets et UPC', 'Coffrets'], ['blister', 'Blisters', 'Blisters']
  ];
  function typeDe(x) {
    const n = x.name;
    if (/Booster Box|Sleeved Booster Case$/i.test(n)) return 'display';
    if (/Elite Trainer Box$/i.test(n)) return 'etb';
    if (/Booster Bundle$/i.test(n)) return 'bundle';
    if (/Blister$/i.test(n)) return 'blister';
    if (/Booster$/i.test(n)) return 'booster';
    return 'coffret';
  }
  // Dans un groupe, le type est déjà dans le titre : « Black Bolt Elite Trainer Box » devient « Black Bolt »
  function nomCourt(x) {
    const L = typeof sealNom === 'function' ? sealNom : (y, n) => n || y.name; // nom dans la langue de l'appli (app/scelles.js)
    const ty = typeDe(x); if (ty === 'coffret' || ty === 'blister') return L(x);
    const n = x.name.replace(/\s*\(\d+ Boosters?\)/i, '');
    const v = /Enhanced/i.test(n) ? ' (Enhanced)' : /Sleeved/i.test(n) ? ' · ' + tr('sous blister') : '';
    const c = n.replace(/\s*(Enhanced Booster Box|Booster Box|24 Sleeved Booster Case|Elite Trainer Box|Booster Bundle|Sleeved Booster|Booster)$/i, '');
    return c && c !== n ? L(x, c) + v : L(x);
  }
  // Vignette photo : pour une boîte (mode « b »), l'image a la face puis le côté : on ne montre que la face (largeur = hauteur × ra)
  function vignette(x, W = 96, H = 112) {
    const P = photos(); let v = P && P[x.id];
    // Display de 18 boosters ou caisse de 24 sans photo : celle du display de 36 du même set (même visuel), choix du 6/12
    if (!v && P && typeDe(x) === 'display') { const nm = x.name.replace(/\s*\(\d+ Boosters?\)$/i, '').replace(/24 Sleeved Booster Case$/i, 'Booster Box'); const y = SEALED.items.find(z => z.name === nm && !z.asia); v = y && P[y.id]; }
    if (!Array.isArray(v) || !/^\d+[dt]?$/.test(String(v[0]))) return '';
    const ra = boiteRatio(v), w = Math.min(W, H * ra), h = w / ra, u = boiteSrc(v);
    return boiteFace(v) ? `<span class="ev-ph" style="width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;background-image:url('${u}')"></span>`
      : `<img class="ev-ph" src="${u}" alt="" loading="lazy" style="width:${w.toFixed(1)}px;height:${h.toFixed(1)}px">`;
  }
  /* Un produit du classement (01/01/2027, « on voit rien ») : sa photo avec « ×36 » et son petit booster, ce qu'on tire face à son prix sur une ligne,
     et les trois cartes les plus chères en image, comme sur les sorties. */
  function ligne({ x, k }) {
    const ph = vignette(x), part = `<b class="ev-part num${k.part >= 1 ? ' gain' : ''}">${Math.round(k.part * 100)} %</b>`;
    return `<a class="ev-l" href="#/scelle/${x.id}" title="${esc(typeof sealNom === 'function' ? sealNom(x) : x.name)}"><span class="ev-im">${ph || `<span class="thumb seal">${sealPic(x, 26)}</span>`}${fois(k.b.n)}</span><span class="ev-mid"><b class="ev-nom">${esc(nomCourt(x))}</b>
      <span class="ev-val"><span>${F('{0} tirés pour {1}', `<b class="num">${eur(k.total)}</b>`, eur(k.prix))}</span>${part}</span>
      ${k.e.top.length ? `<span class="ev-top">${k.e.top.map(t => `<span>${imgNue(t.c, ` alt="${esc(cardName(t.c))}"`)}<b class="num">${eurC(t.p)}</b></span>`).join('')}</span>` : ''}</span></a>`;
  }
  /* Liens pour acheter le produit (demande du 6/12/2026) : eBay d'abord, puis Amazon, signalés « lien partenaire ».
     eBay : la recherche de la fiche du produit, dans la langue des cartes choisie ; Amazon : du pays du lecteur (revenus.js). */
  function achat(x) {
    const e = typeof ebayLink === 'function' ? ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(x.name + ' ' + (EBAY_WORD[S.nameLang] || ''))}`) : null;
    const R = window.CallItRevenus, a = R && R.shopLink ? R.shopLink('amazon', 'Pokémon ' + x.name) : null;
    const lien = (l, nom) => `<a href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${nom} ↗</a>`;
    const L = [e && lien(e, 'eBay'), a && lien(a, 'Amazon')].filter(Boolean); if (!L.length) return '';
    const part = (e && e.partner) || (a && a.partner);
    return `<div class="ev-achat">${L.join('')}<span class="ev-ach-tag">${esc(part ? tr('liens partenaires') : tr('liens externes'))}</span></div>`;
  }
  const ligneAchat = r => `<div class="ev-item">${ligne(r)}${achat(r.x)}</div>`;
  let typeVu = 'tout';
  function vueRendement() {
    const L = classement(); photos();
    let corps = `<div class="pad"><div class="note">${tr('Chargement…')}</div></div>`, chips = '';
    if (L && !L.length) corps = `<div class="pad"><div class="note">${tr('Pas encore de calcul disponible.')}</div></div>`;
    else if (L) {
      const par = new Map(TYPES.map(([k]) => [k, []])); L.forEach(r => (par.get(typeDe(r.x)) || par.get('coffret')).push(r));
      const presents = TYPES.filter(([k]) => par.get(k).length);
      if (typeVu !== 'tout' && !par.get(typeVu).length) typeVu = 'tout';
      chips = [['tout', 'Tout'], ...presents].map(([k, n]) => `<button class="chip ${typeVu === k ? 'on' : ''}" data-ty="${k}">${esc(tr(n))}${k === 'tout' ? '' : ` <span class="ev-nb">${par.get(k).length}</span>`}</button>`).join('');
      const entete = n => `<div class="sect"><h2 class="h2">${esc(tr(n))}</h2></div>`;
      const listes = typeVu === 'tout'
        ? presents.map(([k, n]) => { const A = par.get(k); return entete(n) + `<div class="list">${A.slice(0, 4).map(ligneAchat).join('')}</div>`
          + (A.length > 3 ? `<div class="pad" style="margin-top:8px"><button class="btn small" data-ty="${k}">${F('Voir les {0}', A.length)}</button></div>` : ''); }).join('')
        : (([k, n]) => entete(n) + `<div class="list ev-tout">${par.get(k).map(ligneAchat).join('')}</div>`)(TYPES.find(([k]) => k === typeVu));
      corps = `${listes}
    <div class="pad" style="margin-top:12px"><div class="note">${tr('Valeur moyenne des cartes rares tirées, comparée au prix du produit fermé.')} ${tr('Taux de tirage : articles « Pull Rates » de TCGplayer, cités sur chaque fiche. Seuls les produits dont on connaît le nombre de boosters sont classés.')}</div></div>`;
    }
    return `<div class="top">${backBtn()}<h1 class="title">${tr('Ce qu’on tire en moyenne')}</h1></div>
    ${chips ? `<div class="pad chips scroll" style="margin-top:4px">${chips}</div>` : ''}${corps}${tabs('')}`;
  }

  /* ---------- Écran Sorties ---------- */
  let zone = null;
  const MOIS = (d, opt) => new Date(d + (d.length === 7 ? '-01' : '') + 'T12:00:00').toLocaleDateString(LOCALE, opt);
  // À venir : un jour à partir d'aujourd'hui ; un mois seulement s'il n'a pas commencé (« novembre » est déjà là en novembre)
  const estAVenir = s => { const auj = new Date().toISOString().slice(0, 10); return s.d.length === 10 ? s.d >= auj : s.d > auj.slice(0, 7); };
  function nomSortie(s) { return s.n[UI] || s.n[S.nameLang] || s.n.en || s.n.fr; }
  /* Amazon (lien partenaire du pays du lecteur, revenus.js) : recherche du nom de la sortie, à côté des précommandes Cardmarket. */
  let amazonVu = false;
  function boutonAmazon(s) {
    const R = window.CallItRevenus; if (!R || !R.shopLink) return '';
    const d = { FR: 'fr', BE: 'fr', LU: 'fr', MC: 'fr', IT: 'it' }[S.country];
    const l = R.shopLink('amazon', (PKM ? 'Pokémon ' : (GI.long || GI.name) + ' ') + (s.n[d] || s.n.en).replace(/^Mega Evolution—/, ''));
    if (l.partner) amazonVu = true;
    return `<a class="btn small soft" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}" title="${esc(linkTag(l))}">Amazon${l.partner ? '*' : ''} ↗</a>`;
  }
  /* L'étagère d'une sortie : ses produits en photo, le nom court dessous, et « ×36 » avec un petit booster
     dans le coin de la photo à la place du nombre écrit en toutes lettres (01/01/2027).
     Photos : data/sorties-images.json (sorties annoncées) ; sinon, pour une extension déjà sortie, la photo du produit
     de la base des scellés (les mêmes que « Ce qu'on tire en moyenne »).
     Un produit sans photo reste une étiquette de texte : on n'invente aucune image. */
  let SIMG = null;
  const simg = () => { if (!SIMG) charge('sorties-images', j => { SIMG = j; }); return SIMG; };
  const PROD_RE = [[/Coffret Dresseur d’élite/, /^(?!.*(Case|Pokémon Center)).*Elite Trainer Box$/i], [/Présentoir de boosters/, /Booster Box( \(\d+ Boosters\))?$/i],
    [/Boîtier Stratégies et Combats/, /Build & Battle Box$/i], [/Lot de boosters/, /Booster Bundle$/i],
    [/Collection Ultra-Premium/, /Ultra-Premium Collection$/i], [/Collection Premium Métamorph/, /Ditto Premium Collection$/i], [/Collection avec figurine/, /Figure Collection$/i]];
  function scelleDe(s, nm, n) {
    if (!s.set || !PKM || typeof SEALED === 'undefined' || !SEALED) return null;
    const re = PROD_RE.find(([a]) => a.test(nm)); if (!re) return null;
    const L = SEALED.items.filter(x => { const st = sealSet(x); return st && st.id === s.set && !x.asia && re[1].test(x.name); });
    // Le nombre de boosters annoncé départage (présentoir de 36 ou de 18) ; un produit au nombre différent n'est pas pris
    // (une annonce compte aussi le booster spécial d'un coffret : 30 annoncés = 29 + 1 spécial)
    return L.find(x => { const b = boosters(x); return n && b && (b.n === n || (b.plus && b.n + 1 === n)); }) || L.find(x => !n || !boosters(x)) || null;
  }
  function photoProduit(s, nm, n) {
    const e = (simg() || {})[s.id], u = e && e.p && e.p[nm];
    if (u) return { h: `<img src="${esc(surSite(u))}" alt="" loading="lazy">` };
    const x = scelleDe(s, nm, n), h = x && photoScelle(x);
    return h ? { x, h } : null;
  }
  function photoScelle(x, H) {
    const P = photos(), v = P && P[x.id];
    if (!Array.isArray(v) || !/^\d+[dt]?$/.test(String(v[0]))) return '';
    const ra = +v[1] || 1, src = boiteSrc(v);
    return boiteFace(v) ? `<span class="so-face" style="--ra:${ra.toFixed(3)};${H ? `--h:${H}px;` : ''}background-image:url('${src}')"></span>` : `<img src="${src}" alt="" loading="lazy"${H ? ` style="--h:${H}px"` : ''}>`;
  }
  // Vers le classement « Ce qu'on tire en moyenne » : une ligne à toucher, avec trois produits en photo (le premier ETB, display et bundle)
  function ligneMoyenne() {
    if (!PKM) return '';
    const L = classement() || [], trio = ['etb', 'display', 'bundle'].map(t => { const r = L.find(r => typeDe(r.x) === t && photoScelle(r.x, 44)); return r ? photoScelle(r.x, 44) : ''; }).filter(Boolean).join('');
    return `<div class="so-liste so-moy"><a href="#/rendement">${trio ? `<span class="so-trio">${trio}</span>` : ''}<span class="so-moy-t"><b>${tr('Ce qu’on tire en moyenne')}</b><span class="sub">${tr('Ouvrir ou garder fermé ?')}</span></span><svg class="seal-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a></div>`;
  }
  // Nom court sous la photo, celui des collectionneurs ; le nom complet reste au survol et pour les lecteurs d'écran
  const COURT = { 'Coffret Dresseur d’élite': 'ETB', 'Présentoir de boosters': 'Display', 'Boîtier Stratégies et Combats': 'Build & Battle', 'Lot de boosters': 'Bundle', 'Booster à suspendre': 'Booster',
    'Collection Ultra-Premium 30ᵉ Anniversaire': 'Ultra-Premium', 'Collection Premium Métamorph 30ᵉ Anniversaire': 'Coffret Métamorph', 'Collection avec figurine 30ᵉ Anniversaire (Mew ou Mewtwo)': 'Mew ou Mewtwo' };
  const court = nm => tr(COURT[nm] || nm);
  const fois = n => n > 1 ? `<span class="so-x" role="img" aria-label="${esc(F('{0} boosters', n))}"><span class="num">×${n}</span><svg width="10" height="15" viewBox="0 0 10 15" aria-hidden="true"><path fill-rule="evenodd" d="M.5 1.2 1.6 0l1.1 1.2L3.9 0 5 1.2 6.1 0l1.2 1.2L8.4 0l1.1 1.2v12.6L8.4 15l-1.1-1.2L6.1 15 5 13.8 3.9 15l-1.2-1.2L1.6 15 .5 13.8zM5 4.6a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z" fill="currentColor"/></svg></span>` : '';
  function etagere(s, avenir) {
    if (PKM && s.set && (typeof SEALED === 'undefined' || !SEALED) && typeof loadSealed === 'function' && !got.sc) { got.sc = 1; loadSealed().then(() => { if (route() === 'sorties') render(); }).catch(() => {}); }
    const avec = [], sans = [];
    s.p.forEach(([nm, n]) => { const ph = photoProduit(s, nm, n); (ph ? avec : sans).push({ nm, n, ph }); });
    const item = ({ nm, n, ph }) => {
      const dedans = `<span class="so-ph"><span class="so-im">${ph.h}${fois(n)}</span></span><span class="so-pn">${esc(court(nm))}</span>`, plein = ` title="${esc(tr(nm))}"`;
      return ph.x ? `<a class="so-prod" href="#/scelle/${ph.x.id}"${plein}>${dedans}</a>` : `<span class="so-prod"${plein}>${dedans}</span>`; };
    // « Booster » ou « Deck » déjà dans le nom de la sortie : pas répété en étiquette
    const tags = sans.filter(({ nm }) => !new RegExp('\\b' + nm.split(' ')[0] + '\\b', 'i').test(nomSortie(s)))
      .map(({ nm, n }) => `<span class="so-tag" title="${esc(tr(nm))}">${esc(court(nm))}${n > 1 ? ' ×' + n : ''}</span>`).join('');
    // Sans lien dedans, l'étagère qui défile doit pouvoir être atteinte au clavier (Tab puis flèches)
    return (avec.length ? `<div class="so-etagere"${avec.some(x => x.ph.x) ? '' : ' tabindex="0"'} style="--ht:${avenir ? 84 : 72}px"><div class="so-rayon">${avec.map(item).join('')}</div></div>` + phares(s, avec) : '') + (tags ? `<div class="so-tags">${tags}</div>` : '');
  }
  /* Les cartes phares de la sortie, une seule fois, à part des photos des produits (à droite sur ordinateur). Selon ce qu'on sait :
     - taux de tirage mesurés : les plus chères au taux connu et la chance d'en tirer au moins une dans chaque produit
       (taux par booster, sur tous ses boosters) ;
     - pas encore de taux : les plus chères et leur cote. Aucune chance estimée d'après d'autres sets ;
     - pas encore sortie : les images déjà montrées (champ « cartes », versions japonaises).
     Le gain moyen reste sur « Ce qu'on tire en moyenne » et sur la fiche du produit. */
  function phares(s, avec) {
    if (!PKM) return '';
    const bloc = (titre, imgs, lignes, cl = '') => `<div class="so-phares${cl}"><span class="so-ch">${imgs}</span><div class="so-ct"><b>${tr(titre)}</b>${lignes}</div></div>`;
    const ligne = (nom, v) => `<span class="so-pct"><span>${esc(nom)}</span><b class="num">${v}</b></span>`;
    const image = c => `<a href="#/carte/${encodeURIComponent(c.key)}" title="${esc(cardName(c))}">${imgNue(c, ` alt="${esc(cardName(c))}"`)}</a>`;
    if (taux()) {
      let tops = null;
      const L = avec.map(({ nm, ph }) => { const k = ph.x && calcul(ph.x), T = (k && k.e.topTaux) || []; if (!T.length) return ''; tops = tops || T;
        return ligne(court(nm), pct((1 - Math.pow(1 - Math.min(1, T.reduce((s, t) => s + t.chance, 0)), k.b.n)) * 100)); }).join('');
      if (tops) return bloc(tops.length > 1 ? 'Chance d’en tirer une' : 'Chance de la tirer', tops.map(t => image(t.c)).join(''), L);
    }
    const si = s.set ? setIdx(s.set) : -1;
    if (si >= 0) {
      const T = CARDS.filter(c => c.s === si && !c.x).map(c => ({ c, p: price(c) })).filter(t => t.p > 0).sort((a, b) => b.p - a.p).slice(0, 3);
      return T.length === 3 ? bloc('Cartes phares', T.map(t => image(t.c)).join(''), T.map(t => ligne(cardName(t.c), eur(t.p))).join('')) : '';
    }
    return (s.cartes || []).length ? bloc('Cartes phares', s.cartes.map(u => `<img src="${esc(surSite(u))}" alt="" loading="lazy">`).join(''), `<span class="so-pct">${tr('Versions japonaises')}</span>`, ' vues') : '';
  }
  function carteSortie(s) {
    const jour = s.d.length === 10, avenir = estAVenir(s), prods = etagere(s, avenir), ray = prods.startsWith('<div class="so-etagere');
    const cm = `https://www.cardmarket.com/${UI === 'it' ? 'it' : UI === 'de' ? 'de' : UI === 'es' ? 'es' : UI === 'en' ? 'en' : 'fr'}/${GI.cm || 'Pokemon'}/Products/Search?searchString=${encodeURIComponent((s.n.en || '').replace(/^Mega Evolution—/, ''))}`;
    return `<div class="so-card${avenir ? ' fut' : ''}${ray ? ' ray' : ''}"><div class="so-date">${jour ? `<div class="d">${+s.d.slice(8)}</div><div class="m">${esc(MOIS(s.d, { month: 'short' }))}</div>${s.d.slice(0, 4) !== new Date().toISOString().slice(0, 4) ? `<div class="m">${s.d.slice(0, 4)}</div>` : ''}` : `<div class="d mo">${esc(MOIS(s.d, { month: 'short' }).replace(/\.$/, ''))}</div><div class="m">${s.d.slice(0, 4)}</div>`}</div>
    <div class="so-mid"><div class="so-tete${jour && s.d.slice(0, 4) !== new Date().toISOString().slice(0, 4) ? ' an' : ''}"><b>${esc(nomSortie(s))}</b>${s.info ? `<span class="sub">${esc(tr(s.info))}</span>` : ''}</div>${prods}
    ${avenir && jour ? `<div class="so-btns">${s.zone !== 'jp' && s.n.en ? `${boutonAmazon(s)}<a class="btn small soft" href="${cm}" target="_blank" rel="noopener" title="${esc(tr('Précommandes'))}">Cardmarket ↗</a>` : ''}${boutonRappel(s)}</div>` : ''}</div></div>`;
  }
  /* « Me prévenir » : une notification sur le téléphone la veille, à 18 h (Paris), envoyée par le serveur
     (cloudflare/rappels.js) à partir de la table rappels_sorties. Il faut un compte (le serveur doit savoir à qui
     l'envoyer) ; la liste est gardée aussi sur l'appareil pour que le bouton s'affiche tout de suite. */
  const RAPPELS = new Set(load('rappelsSorties', []));
  const garder = () => save('rappelsSorties', [...RAPPELS]);
  let rappelsLus = false;
  function lireRappels() {
    if (rappelsLus || typeof supa !== 'function' || !acctReady()) return; rappelsLus = true;
    supa().then(c => c && me ? c.from('rappels_sorties').select('sortie') : null).then(r => {
      if (!r || r.error || !r.data) return;
      RAPPELS.clear(); r.data.forEach(x => RAPPELS.add(x.sortie)); garder(); redire();
    }).catch(() => { rappelsLus = false; });
  }
  // Le même rappel depuis le fil du Social (01/01/2027 : « Me prévenir » ouvrait seulement cette page) : un bouton avec son texte, mis à jour sur place
  const motRappel = id => tr(RAPPELS.has(id) ? 'Rappel mis' : 'Me prévenir');
  const grandRappel = id => { lireRappels(); return `<button type="button" class="btn ${RAPPELS.has(id) ? '' : 'primary'}" data-rappel="${esc(id)}" aria-pressed="${RAPPELS.has(id)}">${esc(motRappel(id))}</button>`; };
  function redire() {
    if (route() === 'sorties') { render(); return; }
    document.querySelectorAll('.btn[data-rappel]').forEach(b => { b.outerHTML = grandRappel(b.dataset.rappel); });
  }
  function boutonRappel(s) {
    const on = RAPPELS.has(s.id), nom = tr('Me prévenir');
    return `<button class="so-cloche${on ? ' on' : ''}" data-rappel="${esc(s.id)}" aria-pressed="${on}" aria-label="${esc(nom)}" title="${esc(on ? tr('Rappel mis') : nom)}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"${on ? ' fill="currentColor"' : ''}/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg></button>`;
  }
  async function basculer(id) {
    if (!SORTIES) { sorties(); await got.sorties; }
    const s = SORTIES && SORTIES.sorties.find(x => x.id === id); if (!s) return;
    if (!acctReady()) { toast(tr('Les rappels arrivent bientôt')); return; }
    const c = await supa().catch(() => null);
    if (!c || !me) { demandeCompte({ pour: tr('Pour recevoir une alerte.'), retour: location.hash || '#/sorties', apres: () => basculer(id) }); return; }
    const on = RAPPELS.has(id);
    if (on) RAPPELS.delete(id); else RAPPELS.add(id);
    garder(); redire();
    const r = on ? await c.from('rappels_sorties').delete().eq('sortie', id).then(x => x, () => ({ error: 1 }))
      : await c.from('rappels_sorties').upsert({ user_id: me.id, sortie: id, jour: s.d, nom: nomSortie(s).slice(0, 120), envoye: false }).then(x => x, () => ({ error: 1 }));
    if (r && r.error) { if (on) RAPPELS.add(id); else RAPPELS.delete(id); garder(); redire(); toast(tr('Pas de connexion : réessaie dans un instant')); return; }
    toast(on ? tr('Rappel retiré') : NATIF ? tr('C’est noté : notification la veille à 18 h') : tr('C’est noté : notification la veille à 18 h, dans l’appli CallIt! sur ton téléphone'));
  }

  function vueSorties() {
    lireRappels();
    const D = sorties();
    if (zone == null) zone = S.country === 'JP' ? 'jp' : 'int';
    const z = PKM ? zone : 'int';
    const chips = !PKM ? '' : [['int', 'Europe et États-Unis'], ['jp', 'Japon']].map(([k, n]) => `<button class="chip ${zone === k ? 'on' : ''}" data-sozone="${k}">${esc(tr(n))}</button>`).join('');
    let corps = `<div class="pad"><div class="note">${tr('Chargement…')}</div></div>`;
    if (D) {
      const L = D.sorties.filter(s => (s.jeu || 'pkm') === GAME && s.zone === z);
      const fut = L.filter(estAVenir).sort((a, b) => a.d.localeCompare(b.d));
      const pas = L.filter(s => !estAVenir(s)).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 8);
      const groupe = (titre, arr, vide) => `<div class="sect"><h2 class="h2">${tr(titre)}</h2></div>
        ${arr.length ? `<div class="so-liste">${arr.map(carteSortie).join('')}</div>` : `<div class="pad"><div class="note">${tr(vide)}</div></div>`}`;
      amazonVu = false; corps = groupe('À venir', fut, 'Pas encore de sortie annoncée officiellement. Les dates arrivent ici dès leur annonce.') + groupe('Déjà sorties', pas, 'Rien pour l’instant.')
        + ligneMoyenne()
        + (amazonVu ? `<p class="so-pied">* ${tr('Lien partenaire. En tant que Partenaire Amazon, CallIt! réalise un bénéfice sur les achats remplissant les conditions requises.')}</p>` : '');
    }
    return `<div class="top">${backBtn()}<h1 class="title">${tr('Sorties')}</h1></div>
    ${chips ? `<div class="pad chips scroll" style="margin-top:4px">${chips}</div>` : ''}${corps}${tabs('')}`;
  }

  const route = () => parseHash().parts[0];
  document.addEventListener('click', e => {
    // « data-sozone » et pas « data-so » : ce nom-là est celui des boutons du Social, qui demandent un compte
    const b = e.target.closest('[data-sozone]'); if (!b || route() !== 'sorties') return;
    e.preventDefault(); zone = b.dataset.sozone; render();
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ty]'); if (!b || route() !== 'rendement') return;
    e.preventDefault(); typeVu = b.dataset.ty; render(); window.scrollTo(0, 0);
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-rappel]'); if (!b) return;
    e.preventDefault(); basculer(b.dataset.rappel);
  });
  ecran(function () {
    const r = DB && S.face ? route() : null;
    if (r === 'sorties' || r === 'rendement') {
      app.innerHTML = r === 'sorties' ? vueSorties() : vueRendement();
      app.dataset.r = r;
      document.title = (r === 'sorties' ? tr('Sorties') : tr('Ce qu’on tire en moyenne')) + ' · CallIt!';
      return true;
    }
    if (r === 'scelle' || r === '') taux(); // les taux arrivent, la fiche ou l'accueil se redessine
  });
  // Dates, photos, taux et prix arrivaient l'un après l'autre : l'écran se dessinait en quatre fois et la liste descendait à chaque fois (25/12/2026)
  BESOINS.push(h => {
    const r = (h.match(/^#\/(sorties|rendement|scelle)\b/) || [])[1]; if (!r) return null;
    const la = [taux(), r === 'scelle' || photos(), r !== 'sorties' || sorties(), r !== 'sorties' || simg(), r === 'scelle' || !PKM || SEALED];
    return la.every(Boolean) ? null : Promise.all([...Object.values(got), r !== 'scelle' && PKM && loadSealed()]);
  });
  window.CallItSorties = { boosters, rappel: grandRappel, fiche: x => (PKM ? blocFiche(x) : '') };
  if (DB && S.face && ['sorties', 'rendement', 'scelle', ''].includes(route())) render();
})();
