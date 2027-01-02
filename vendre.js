/* CallIt! · Vendre sur eBay : une annonce prête à copier pour une carte.
   Titre (80 signes max, comme eBay), description, état, langue, prix conseillés d'après la cote et les frais,
   et, si la carte a été mesurée dans « Centrage », ses photos et les mesures (en texte dans la description).
   L'utilisateur colle lui-même le tout dans le formulaire de vente d'eBay : rien n'est publié par CallIt!.
   Plus tard (accès à l'API de vente d'eBay) : publication directe, toujours après validation de chaque annonce.
   Versions Facebook (groupes, Marketplace), Vinted, sites d'annonces du pays (Leboncoin, Subito, Kleinanzeigen…) et « autre site » (texte complet à copier). Livraison : envoi et/ou remise en main propre (villes).
   Version Facebook (groupes, Marketplace) : texte à coller et photos avec les mesures et une petite mention CallIt!.
   Réutilise les fonctions de app/ (BYKEY, cardName, numLabel, setName, price, eur, CTR, agFace…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const isHere = () => DB && S.face && route() === 'vendre';
  const keyOf = () => decodeURIComponent((location.hash.split('/')[2] || '').split('?')[0]);
  const ebayDom = () => (COUNTRY[S.country] || COUNTRY.FR).ebay;

  // Décote par état : règle générale du marché (la cote Cardmarket est surtout faite de cartes NM), affichée comme estimation
  const COND_DEF = {
    MT: 'Parfaite, comme sortie du booster : aucun défaut, même de près.',
    NM: 'Presque parfaite : au plus un ou deux défauts minuscules, comme un petit point blanc sur un bord.',
    EX: 'Petits défauts visibles : bords ou coins un peu blanchis, légères rayures. Aucun pli.',
    GD: 'Usure nette : coins et bords blanchis, rayures sur la surface. Aucun pli.',
    LP: 'Bien jouée : forte usure, petit pli ou marque possibles.',
    PL: 'Très jouée : plis, marques, salissures. La carte reste entière.',
    PO: 'Abîmée : gros pli, déchirure, trace d’eau ou écriture.'
  };
  const COND_K = OWN_COND_K; // règle commune de app/ma-collection.js (collection, Live, fiche)
  const LANG_TAG = { en: 'ENG', fr: 'FRA', it: 'ITA', de: 'GER', es: 'ESP', pt: 'POR', ja: 'JPN', ko: 'KOR', 'zh-tw': 'CHN', 'zh-cn': 'CHN', th: 'THA', id: 'IND' };
  // Frais eBay : particuliers sans frais de vente dans plusieurs pays européens (France, Italie, Allemagne, Royaume-Uni…),
  // professionnels environ 13 % + 0,35 €. Ordres de grandeur, à vérifier sur la page des frais d'eBay du pays.
  const FEES = { part: { k: 0, fix: 0, label: 'Particulier' }, pro: { k: 0.13, fix: 0.35, label: 'Professionnel' } };
  const V = Object.assign({ cond: 'NM', lang: null, seller: 'part', ship: null, cur: null, where: 'ebay', fmt: 'fixe', post: true, hand: false, cities: '', mention: false }, load('vendre', {}));
  if (V.ship === 2 && !V.cur) V.ship = null; // 2 : le montant de départ, enregistré avec les autres choix avant le 24/12/2026
  // Frais de port dans la monnaie affichée : ceux que la personne a tapés, sinon environ 2 € (« Envoi 2 Ft » en forints, 24/12/2026)
  const port = () => (V.ship == null ? 2 * echDevise() : saisi(+V.ship || 0, V.cur));
  let step = 1, lastKey = null, anim = false; // anim : l'étape vient de s'ouvrir (l'animation ne rejoue pas à chaque choix) // étape ouverte (1 la carte, 2 livraison, 3 prix, 4 annonce) ; les autres sont repliées
  const ASK = new Map(); // prix choisi par l'utilisateur, par carte : { fixe, start }. CallIt! conseille, il décide.
  const marked = new Map(); // images Facebook avec mesures et petite mention CallIt!, créées sur l'appareil
  const saveV = () => save('vendre', { cond: V.cond, seller: V.seller, ship: V.ship, cur: V.cur, where: V.where, fmt: V.fmt, post: V.post, hand: V.hand, cities: V.cities, mention: V.mention });

  // Vinted : un site par pays (pas de site pour la Suisse ni la Norvège : on propose la France par défaut)
  const VINTED = { FR: 'fr', BE: 'be', LU: 'lu', MC: 'fr', IT: 'it', DE: 'de', AT: 'at', ES: 'es', PT: 'pt', NL: 'nl', IE: 'ie', GB: 'co.uk', PL: 'pl', CZ: 'cz', SK: 'sk',
    LT: 'lt', LV: 'lv', EE: 'ee', FI: 'fi', SE: 'se', DK: 'dk', HU: 'hu', RO: 'ro', HR: 'hr', GR: 'gr', SI: 'si', US: 'com' };
  const vintedDom = () => VINTED[S.country] || 'fr';
  // Sites de petites annonces selon le pays (30/11/2026). Aucun ne laisse une appli publier à la place du vendeur :
  // CallIt! prépare le texte à copier et ouvre le site. Adresse de dépôt quand elle a été vérifiée, sinon l'accueil du site.
  const PA_SITES = {
    lbc: ['Leboncoin', 'https://www.leboncoin.fr/deposer-une-annonce'],
    '2m': ['2ememain', 'https://www.2ememain.be/'],
    '2h': ['2dehands', 'https://www.2dehands.be/'],
    subito: ['Subito', 'https://www.subito.it/vendere/'],
    ka: ['Kleinanzeigen', 'https://www.kleinanzeigen.de/anzeige-aufgeben'],
    wh: ['willhaben', 'https://www.willhaben.at/'],
    ricardo: ['Ricardo', 'https://www.ricardo.ch/'],
    anibis: ['anibis', 'https://www.anibis.ch/'],
    wallapop: ['Wallapop', 'https://es.wallapop.com/'],
    milan: ['Milanuncios', 'https://www.milanuncios.com/'],
    olxpt: ['OLX', 'https://www.olx.pt/'],
    mp: ['Marktplaats', 'https://www.marktplaats.nl/'],
    dd: ['DoneDeal', 'https://www.donedeal.ie/'],
    gumtree: ['Gumtree', 'https://www.gumtree.com/'],
    olxpl: ['OLX', 'https://www.olx.pl/'],
    allegro: ['Allegro Lokalnie', 'https://allegrolokalnie.pl/'],
    bazoscz: ['Bazoš', 'https://www.bazos.cz/'],
    bazossk: ['Bazoš', 'https://www.bazos.sk/'],
    blocket: ['Blocket', 'https://www.blocket.se/'],
    dba: ['DBA', 'https://www.dba.dk/'],
    finn: ['FINN', 'https://www.finn.no/'],
    tori: ['Tori', 'https://www.tori.fi/'],
    jofogas: ['Jófogás', 'https://www.jofogas.hu/'],
    olxro: ['OLX', 'https://www.olx.ro/'],
    olxbg: ['OLX', 'https://www.olx.bg/'],
    njuskalo: ['Njuškalo', 'https://www.njuskalo.hr/'],
    bolha: ['Bolha', 'https://www.bolha.com/'],
    kijiji: ['Kijiji', 'https://www.kijiji.ca/'],
    gumau: ['Gumtree', 'https://www.gumtree.com.au/']
  };
  const PA_PAYS = { FR: ['lbc'], MC: ['lbc'], LU: ['lbc', '2m'], BE: ['2m', '2h'], IT: ['subito'], DE: ['ka'], AT: ['wh', 'ka'], CH: ['ricardo', 'anibis'],
    ES: ['wallapop', 'milan'], PT: ['olxpt'], NL: ['mp'], IE: ['dd'], GB: ['gumtree'], PL: ['olxpl', 'allegro'], CZ: ['bazoscz'], SK: ['bazossk'],
    SE: ['blocket'], DK: ['dba'], NO: ['finn'], FI: ['tori'], HU: ['jofogas'], RO: ['olxro'], BG: ['olxbg'], HR: ['njuskalo'], SI: ['bolha'],
    CA: ['kijiji'], AU: ['gumau'] };
  const paList = () => PA_PAYS[S.country] || [];
  // 29/12/2026 (« est-ce qu'on met les logos des entreprises, pour que ça parle mieux et que ça tienne sur moins long ? ») : eBay,
  // Facebook et Vinted se reconnaissent à leur logo ; le site d'annonces du pays (Leboncoin, Subito, Kleinanzeigen…) et « Autre site » sont
  // dans un menu, pour que la ligne « Sur » tienne sur une seule rangée. Tracés de Facebook et Vinted : Simple Icons (CC0), couleurs des marques.
  const LOGO_FB = '<svg class="vd-lg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff"/><path fill="#0866FF" d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/></svg>';
  const LOGO_VINTED = '<svg class="vd-lg" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#007782"/><path fill="#fff" transform="translate(4.2 4.2) scale(.65)" d="M19.316 0c-.258 0-.571.217-1.415.953-.3.108-.627.027-1.008.613-2.15 3.09-3.825 14.648-5.255 17.984-.286-1.444-.885-10.837-1.116-13.41-.028-.477.027-1.076.027-1.43 0-2.368-.516-3.567-2.886-3.567-1.198 0-2.382.436-3.008 1.226-.299.408-.409.708-.409 1.443 0 4.915 1.171 12.973 2.478 18.228C7.132 23.688 8.603 24 9.99 24c.654 0 1.307-.081 2.233-.544 3.212-1.567 4.07-5.84 4.9-9.993.15-.749.899-4.37 1.253-6.275.476-2.6 1.02-5.54 1.347-6.617C19.833.245 19.63 0 19.317 0z"/></svg>';
  const LOGOS = { ebay: () => (typeof ebayMarque === 'function' ? ebayMarque() : 'eBay'), fb: () => LOGO_FB, vinted: () => LOGO_VINTED };
  // Nom du site choisi (eBay, Facebook, Vinted, un site d'annonces du pays, ou « un autre site »)
  const siteName = w => ({ ebay: 'eBay', fb: 'Facebook', vinted: 'Vinted', autre: F('un autre site') })[w] || (PA_SITES[w] || [w])[0];
  function measures(c) {
    if (typeof CTR === 'undefined' || CTR.key !== c.key || typeof agFace !== 'function') return null;
    const rr = agFace('recto'), rv = agFace('verso');
    return rr || rv ? { rr, rv } : null;
  }
  /* L'exemplaire vendu quand il est gradé (02/01/2027), sinon null. Il n'a ni état à choisir, ni cote (elle vaut pour une carte non gradée), ni
     mesure de centrage. Sans exemplaire touché : ma carte gradée, si je n'en ai pas d'autre et que je ne viens pas d'en mesurer une. */
  let GR = null;
  function gradee(c, ex) {
    const l = collection.filter(x => x.key === c.key), it = l.find(x => x.id === ex) || (!l.some(x => !x.grader) && !measures(c) ? l[0] : null);
    return it && it.grader ? it : null;
  }
  const noteTxt = () => [GR.grader === 'Autre' ? F('Gradée') : GR.grader, GR.grade].filter(Boolean).join(' ');
  function titleOf(c) {
    const lang = V.lang || (c.langs && c.langs[0]) || 'en';
    const parts = [cardName(c, lang) || cardName(c), numLabel(c), setName(c.set), LANG_TAG[lang] || lang.toUpperCase(), GR ? noteTxt() : V.cond, GI.name];
    let t = parts.filter(Boolean).join(' ');
    if (t.length > 80) t = parts.filter((p, i) => i !== 2).filter(Boolean).join(' ');
    return t.slice(0, 80);
  }
  function descOf(c, m) {
    const lang = V.lang || (c.langs && c.langs[0]);
    const cond = (CONDS.find(x => x[0] === V.cond) || ['', V.cond])[1];
    const lines = [
      `${cardName(c, lang || undefined) || cardName(c)} · ${numLabel(c)} · ${setName(c.set)}${year(c.set) ? ' (' + year(c.set) + ')' : ''}`,
      `${F('Langue')} : ${lang ? (LANG[lang] || { name: lang }).name : '—'}`,
      GR ? `${F('Gradation')} : ${noteTxt()}` : `${F('État')} : ${cond} (${V.cond})`
    ];
    if (m) {
      lines.push('', F('Centrage mesuré sur photo :'));
      if (m.rr) lines.push(`${F('Avant')} : ${m.rr.labs[0]} ${m.rr.lr}/${100 - m.rr.lr} · ${m.rr.labs[1]} ${m.rr.tb}/${100 - m.rr.tb}`);
      if (m.rv) lines.push(`${F('Arrière')} : ${m.rv.labs[0]} ${m.rv.lr}/${100 - m.rv.lr} · ${m.rv.labs[1]} ${m.rv.tb}/${100 - m.rv.tb}`);
      lines.push(F('Mesure indicative, faite sur photo : la note finale dépend aussi des coins, des bords et de la surface.'));
    }
    lines.push('');
    if (V.post) lines.push(F(GR ? 'Envoi soigné (boîtier bien protégé){0}.' : 'Envoi soigné (sleeve, toploader, enveloppe à bulles){0}.', port() > 0 ? ' : ' + money(port(), userCur()) : ''));
    if (V.hand) lines.push(V.cities.trim() ? F('Remise en main propre possible : {0}.', V.cities.trim()) : F('Remise en main propre possible.'));
    lines.push(F('Photos de la carte réelle.'));
    return lines.join('\n').split(' : ').join(DEUXP);
  }
  // Repères de prix : la cote (toutes langues, surtout des cartes NM) et des conseils. Le prix final, c'est le vendeur qui le choisit.
  // Écart selon la langue : règle commune de app/ma-collection.js (ownLangK, plus forte sur les cartes anciennes). Estimation,
  // en attendant un calcul sur les annonces eBay de chaque langue et de chaque pays.
  function suggest(c, r) {
    if (GR) { const e = ownValue(GR, c); return e && e.how === 'moi' ? { v: e.u, kc: 1, kl: 1 } : null; } // gradée : mon estimation, si j'en ai noté une
    if (!r) return null;
    const lang = V.lang || (c.langs && c.langs[0]), kc = COND_K[V.cond] || 1, kl = ownLangK(c, lang);
    return { v: prixAff(r.v * kc * kl), kc, kl }; // dans la monnaie affichée : « Utiliser » le met tel quel dans la case (24/12/2026, avant : des euros)
  }
  function refOf(c) {
    const v = price(c); if (!v || GR) return null;
    const q = PKM && typeof quote === 'function' ? quote(c) : null;
    return { v, lo: q ? q.lo : null, hi: q ? q.hi : null };
  }
  function advice(c) {
    if (GR) return [];
    const out = [], lang = V.lang || (c.langs && c.langs[0]);
    const lname = lang && typeof LANG_OF !== 'undefined' && LANG_OF[lang] ? LANG_OF[lang] : null;
    if (COND_K[V.cond] < 1) out.push(F('État {0} : environ −{1} %, une carte moins belle part en général sous la cote.', etatH(V.cond), Math.round((1 - COND_K[V.cond]) * 100)));
    const kl = ownLangK(c, lang);
    if (kl < 1 && lname) out.push(F('Version {0} : environ −{1} %, elle se vend souvent moins cher que la cote, qui mélange toutes les langues.', lname, Math.round((1 - kl) * 100)));
    else if (kl > 1 && lname) out.push(F('Version {0} : environ +{1} %, la plus recherchée.', lname, Math.round((kl - 1) * 100)));
    return out;
  }
  const cleAsk = c => c.key + '|' + (GR ? GR.id : ''); // la même carte, gradée ou non : deux prix
  const ask = c => ASK.get(cleAsk(c)) || {};
  const askNum = (c, k) => { const v = parseFloat(String(ask(c)[k] || '').replace(',', '.')); return v > 0 ? v : null; };
  const net = v => { const f = FEES[V.seller]; return v - (v + port()) * f.k - toUser(f.fix); };

  /* ---------- Photos ----------
     Règlement photos d'eBay : pas de bordure, de texte ni de filigrane ajoutés. On propose donc les photos telles quelles
     (celles de la mesure du centrage, sur l'appareil) ; les mesures vont dans la description, en texte. */
  function photoOf(side) {
    const f = side === CTR.side ? { img: CTR.img } : CTR.faces[side] || {};
    return f.img || null;
  }

  // Facebook (groupes, Marketplace) : on peut y ajouter les traits de mesure et une petite mention CallIt!.
  // Jamais pour eBay (règlement photos). Tout est dessiné sur l'appareil, rien n'est envoyé.
  function annotate(side, r) {
    const f = side === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[side] || {};
    if (!f.img || !f.L) return Promise.resolve(null);
    return new Promise(ok => {
      const im = new Image();
      im.onload = () => {
        const w = im.naturalWidth, h = im.naturalHeight, band = Math.round(Math.max(48, h * 0.07)), L = f.L;
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h + band;
        const g = cv.getContext('2d'); g.drawImage(im, 0, 0); g.lineWidth = Math.max(2, Math.round(w / 300));
        const line = (i, col, vert) => { g.strokeStyle = col; g.beginPath(); if (vert) { const x = L[i] / 100 * w; g.moveTo(x, 0); g.lineTo(x, h); } else { const y = L[i] / 100 * h; g.moveTo(0, y); g.lineTo(w, y); } g.stroke(); };
        [0, 3].forEach(i => line(i, '#0a7a44', true)); [1, 2].forEach(i => line(i, '#d9a23a', true));
        [4, 7].forEach(i => line(i, '#0a7a44', false)); [5, 6].forEach(i => line(i, '#d9a23a', false));
        g.fillStyle = '#16161a'; g.fillRect(0, h, w, band); g.textBaseline = 'middle';
        g.fillStyle = '#fff'; g.font = `600 ${Math.round(band * 0.36)}px system-ui, sans-serif`;
        g.fillText(`${side === 'recto' ? F('Avant') : F('Arrière')} · ${r.labs[0]} ${r.lr}/${100 - r.lr} · ${r.labs[1]} ${r.tb}/${100 - r.tb}`, band * 0.3, h + band * 0.38);
        g.fillStyle = '#c9c9c2'; g.font = `${Math.round(band * 0.24)}px system-ui, sans-serif`;
        g.fillText(F('Centrage mesuré avec CallIt! · callitcards.com'), band * 0.3, h + band * 0.75);
        ok(cv.toDataURL('image/jpeg', 0.9));
      };
      im.onerror = () => ok(null); im.src = f.img;
    });
  }
  async function makeMarked(c, m) {
    for (const [side, r] of [['recto', m.rr], ['verso', m.rv]]) if (r && !marked.has(c.key + side)) marked.set(c.key + side, await annotate(side, r));
    if (isHere()) render();
  }
  // Texte complet à coller d'un seul coup (sites d'annonces, groupes, messages)
  function fullText(c, m) {
    const v = askNum(c, 'fixe');
    return [titleOf(c), ...(v ? [F('Prix : {0}', money(v, userCur()))] : []), '', descOf(c, m)].join('\n');
  }
  function fbText(c, m) {
    const v = askNum(c, 'fixe');
    return [titleOf(c), ...(v ? [F('Prix : {0}', money(v, userCur()))] : []), '', descOf(c, m), ...(V.mention ? ['', F('Mesuré avec CallIt!')] : [])].join('\n');
  }
  const noMeasure = () => GR ? `<div class="small">${F('Photographie les deux faces du boîtier, avec l’étiquette et son numéro bien lisibles.')}</div>` : `<div class="small">${F('Mesure le centrage de ta carte : tu pourras joindre la photo avec les mesures, un vrai plus pour les acheteurs.')}</div><a class="btn small" href="#/centrage" data-vd="ctr" style="align-self:flex-start">${F('Mesurer le centrage')}</a>`;
  function fbBlock(c, m) {
    if (m && ['recto', 'verso'].some(sd => m[sd === 'recto' ? 'rr' : 'rv'] && !marked.has(c.key + sd))) setTimeout(() => makeMarked(c, m));
    const pics = ['recto', 'verso'].map(sd => marked.get(c.key + sd) ? `<a class="vd-shot" href="${marked.get(c.key + sd)}" download="${esc(c.key)}-${sd}-centrage.jpg"><img src="${marked.get(c.key + sd)}" alt="${F(sd === 'recto' ? 'Avant' : 'Arrière')}"><span class="small">${F('Enregistrer')}</span></a>` : '').join('');
    return `<div class="vd-part stack" style="gap:8px"><b>${F('Texte à coller')}</b><div class="vd-copy" id="vd-fb" style="white-space:pre-wrap">${esc(fbText(c, m))}</div><label class="row small" style="gap:8px"><input type="checkbox" data-vd-chk="mention" ${V.mention ? 'checked' : ''}>${F('Ajouter « Mesuré avec CallIt! » à la fin du texte (la mention est déjà sur la photo)')}</label><button class="btn small" type="button" data-vd="copy" data-v="vd-fb" style="align-self:flex-start">${F('Copier le texte')}</button></div>
      <div class="vd-part stack" style="gap:8px"><b>${F('Photos')}</b>
        ${m ? (pics ? `<div class="small">${F('Photos avec les mesures et une petite mention CallIt! : enregistre-les, puis ajoute-les avec des photos nettes des coins et du dos.')}</div><div class="row vd-shots">${pics}</div>` : `<div class="small">${F('Préparation des photos avec les mesures…')}</div>`) : noMeasure()}</div>
      ${navigator.share ? `<button class="btn go" type="button" data-vd="share">${F('Partager vers Facebook')}</button><div class="small">${F('Le texte est copié, puis le menu de partage s’ouvre avec les photos : choisis Facebook (ou Messenger, WhatsApp…) et colle le texte dans ta publication. Facebook ne laisse pas une appli remplir le texte à ta place.')}</div>` : ''}
      <a class="btn${navigator.share ? '' : ' go'}" href="https://www.facebook.com/marketplace/create/item" target="_blank" rel="noopener">${F('Ouvrir Facebook Marketplace')}</a>
      <div class="small">${F('Tu peux aussi coller le texte dans un groupe de vente de cartes : chaque groupe a ses propres règles (format, prix obligatoire, mentions autorisées), lis-les avant de publier. Sur Marketplace, les photos doivent montrer la vraie carte que tu vends. C’est toi qui publies : CallIt! ne se connecte jamais à ton compte Facebook.')}</div>`;
  }

  // Partage (téléphone surtout) : copie le texte, puis ouvre le menu de partage du système avec les photos
  async function share(c) {
    if (!c || !navigator.share) return;
    const el = document.getElementById('vd-fb'), text = el ? el.textContent : titleOf(c);
    try { if (navigator.clipboard) await navigator.clipboard.writeText(text); } catch (e) {}
    const files = [];
    for (const sd of ['recto', 'verso']) {
      const u = marked.get(c.key + sd); if (!u) continue;
      try { const bin = atob(u.split(',')[1]), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); const b = new Blob([arr], { type: 'image/jpeg' }); files.push(new File([b], c.key.replace(/[^a-z0-9-]/gi, '_') + '-' + sd + '.jpg', { type: 'image/jpeg' })); } catch (e) {}
    }
    const data = files.length && navigator.canShare && navigator.canShare({ files }) ? { files, text } : { text, url: 'https://callitcards.com/' };
    try { await navigator.share(data); } catch (e) { if (e && e.name !== 'AbortError') toast(F('Partage impossible : enregistre les photos et colle le texte.')); }
  }

  /* ---------- Vue ---------- */
  const B = (on, k, v, label) => `<button type="button" class="chip${on ? ' on' : ''}" data-vd="${k}" data-v="${esc(v)}" aria-pressed="${!!on}">${label}</button>`;
  function vintedBlock(c, t, d, m, pics) {
    const dom = vintedDom();
    return `<div class="vd-part stack" style="gap:8px"><b>${F('Titre')}</b><div class="vd-copy" id="vd-t">${esc(t)}</div><button class="btn small" type="button" data-vd="copy" data-v="vd-t" style="align-self:flex-start">${F('Copier le titre')}</button></div>
      <div class="vd-part stack" style="gap:8px"><b>${F('Description')}</b><div class="vd-copy" id="vd-d" style="white-space:pre-wrap">${esc(d)}</div><button class="btn small" type="button" data-vd="copy" data-v="vd-d" style="align-self:flex-start">${F('Copier la description')}</button></div>
      <div class="vd-part stack" style="gap:8px"><b>${F('Photos')}</b>
        ${m ? `<div class="small">${F('Tes photos telles quelles, sans ajout : enregistre-les et ajoute-les avec des photos nettes des coins et du dos. Les mesures sont dans la description.')}</div><div class="row vd-shots">${pics}</div>` : noMeasure()}</div>
      <a class="btn go" href="https://www.vinted.${dom}/items/new" target="_blank" rel="noopener">${F('Ouvrir Vinted pour vendre')}</a>
      <div class="small">${F('Sur Vinted, choisis la catégorie des cartes à collectionner, colle le titre et la description, ajoute tes photos et ton prix. Les frais d’envoi se règlent dans Vinted ; la remise en main propre n’existe pas dans tous les pays. C’est toi qui publies : CallIt! ne se connecte jamais à ton compte Vinted.')}</div>
`;
  }
  function paBlock(c, t, d, m, pics) {
    const w = V.where, site = PA_SITES[w];
    return `<div class="vd-part stack" style="gap:8px"><b>${F('Texte complet')}</b><div class="small">${F('Titre, prix et description en un seul texte : à coller dans une annonce, un groupe ou un message.')}</div><div class="vd-copy" id="vd-all" style="white-space:pre-wrap">${esc(fullText(c, m))}</div><button class="btn small go" type="button" data-vd="copy" data-v="vd-all" style="align-self:flex-start">${F('Tout copier')}</button></div>
      <div class="vd-part stack" style="gap:8px"><b>${F('Titre')}</b><div class="vd-copy" id="vd-t">${esc(t)}</div><button class="btn small" type="button" data-vd="copy" data-v="vd-t" style="align-self:flex-start">${F('Copier le titre')}</button></div>
      <div class="vd-part stack" style="gap:8px"><b>${F('Description')}</b><div class="vd-copy" id="vd-d" style="white-space:pre-wrap">${esc(d)}</div><button class="btn small" type="button" data-vd="copy" data-v="vd-d" style="align-self:flex-start">${F('Copier la description')}</button></div>
      <div class="vd-part stack" style="gap:8px"><b>${F('Photos')}</b>
        ${m ? `<div class="small">${F('Tes photos telles quelles : enregistre-les et ajoute-les avec des photos nettes des coins et du dos. Les mesures sont dans la description.')}</div><div class="row vd-shots">${pics}</div>` : noMeasure()}</div>
      ${site ? `<a class="btn go" href="${site[1]}" target="_blank" rel="noopener">${F('Ouvrir {0} pour vendre', site[0])}</a>
      <div class="small">${F('{0} ne laisse pas une appli publier à ta place : colle le titre, la description et le prix dans son formulaire, puis ajoute tes photos. C’est toi qui publies : CallIt! ne se connecte jamais à ton compte.', site[0])}</div>`
        : `<div class="small">${F('Colle le texte complet sur le site de ton choix, puis ajoute tes photos. C’est toi qui publies.')}</div>`}
`;
  }
  function ebayBlock(c, t, d, m, pics, dom) {
    return `<div class="vd-part stack" style="gap:8px"><div class="between"><b>${F('Titre')}</b><span class="small">${t.length}/80</span></div><div class="vd-copy" id="vd-t">${esc(t)}</div><button class="btn small" type="button" data-vd="copy" data-v="vd-t" style="align-self:flex-start">${F('Copier le titre')}</button></div>
      <div class="vd-part stack" style="gap:8px"><b>${F('Description')}</b><div class="vd-copy" id="vd-d" style="white-space:pre-wrap">${esc(d)}</div><button class="btn small" type="button" data-vd="copy" data-v="vd-d" style="align-self:flex-start">${F('Copier la description')}</button></div>
      <div class="vd-part stack" style="gap:8px"><b>${F('Photos')}</b>
        ${m ? `<div class="small">${F('Tes photos de la mesure du centrage : enregistre-les et ajoute-les à l’annonce, avec des photos nettes des coins et du dos. Les mesures sont dans la description : eBay interdit d’ajouter du texte, un cadre ou un logo sur les photos.')}</div><div class="row vd-shots">${pics}</div>`
          : noMeasure()}</div>
      <a class="btn go" href="https://www.ebay.${dom}/sl/sell" target="_blank" rel="noopener">${F('Ouvrir le formulaire de vente eBay')}</a>
      <div class="small">${F('Colle le titre et la description, ajoute tes photos et ton prix. C’est toi qui publies l’annonce : CallIt! ne se connecte jamais à ton compte eBay.')}</div>
`;
  }
  // Une étape repliable : numéro vert, titre, résumé du choix quand elle est fermée
  function stepBox(n, title, summary, body, next) {
    const open = step === n;
    return `<section class="vd-step${open ? ' open' : ''}${step > n ? ' done' : ''}">
      <button type="button" class="vd-head" data-vd="step" data-v="${n}" aria-expanded="${open}"><span class="vd-n">${step > n ? '✓' : n}</span><span class="stack" style="gap:2px;flex:1;min-width:0"><b>${title}</b>${!open && summary ? `<span class="small vd-sum">${summary}</span>` : ''}</span><span class="vd-chev" aria-hidden="true"></span></button>
      ${open ? `<div class="vd-body stack${anim ? ' anim' : ''}">${body}${next ? `<button type="button" class="btn go" data-vd="step" data-v="${n + 1}" style="align-self:flex-end">${F('Continuer')}</button>` : ''}</div>` : ''}
    </section>`;
  }
  /* ---------- Quelle carte ? ----------
     02/01/2027 (« c'est pas intuitif, il faut rendre ça naturel ») : les cartes de la collection sont ici, en toucher une ouvre son annonce.
     Avant, « Choisir dans ma collection » menait à Ma collection, sans dire la suite : cinq touchers jusqu'à l'annonce.
     Une carte gradée aussi : son annonce part de la société et de la note, pas d'un état ni de la cote (GR, plus bas). */
  const CH = { q: '', n: 48 };
  const miennes = () => (window.CallItColScreen ? CallItColScreen.cartes() : []);
  function choixListe() {
    const C = window.CallItColScreen, toutes = miennes(), m = C && C.cherche(CH.q);
    const l = (m ? toutes.filter(m) : toutes.slice()).sort((a, b) => !!b.it.sell - !!a.it.sell || (b.e ? b.e.u : 0) - (a.e ? a.e.u : 0)); // « À revendre » d'abord, puis les plus chères
    // Une carte pas encore rangée dans la collection se trouve avec la même recherche
    const deja = new Set(l.map(r => r.c.key)), autres = CH.q.trim().length > 1 ? (searchCards(new URLSearchParams({ q: CH.q })) || []).filter(c => !deja.has(c.key)).slice(0, 12) : [];
    const bloc = (t, h) => `<section class="ce-s"><h2 class="h2 vd-h">${esc(t)}</h2><div class="grid ce-grid">${h}</div></section>`, suite = l.length - CH.n;
    const h = (l.length ? bloc(F('Quelle carte ?'), l.slice(0, CH.n).map(r => C.tuile(r, `#/vendre/${encodeURIComponent(r.c.key)}?ex=${encodeURIComponent(r.it.id)}`)).join('')) : '')
      + (suite > 0 ? `<div class="ce-more"><button type="button" class="btn small" data-vd="suite">${esc(F(suite > 1 ? 'Voir les {0} cartes suivantes' : 'Voir la carte suivante', suite.toLocaleString(LOCALE)))}</button></div>` : '')
      + (autres.length ? bloc(F(toutes.length ? 'Pas dans ma collection' : 'Quelle carte ?'), autres.map(c => `<a class="tile ce-t" href="#/vendre/${encodeURIComponent(c.key)}">${cimg(c)}<span class="nm">${esc(cardName(c))}</span><span class="ce-l"><b class="ce-v num">${price(c) > 0 ? eurC(price(c)) : '—'}</b><span>${esc(numCode(c))}</span></span></a>`).join('')) : '');
    if (h) return h;
    return CH.q.trim() ? `<div class="pad"><div class="panel"><b>${esc(F('Aucune carte ne correspond'))}</b></div></div>`
      : videRiche({ demo: 'vendre', titre: F('Vends ta carte au bon prix'), texte: F('On prépare le prix conseillé, le texte de l’annonce et les sites où la vendre.') });
  }
  function choixCarte() {
    const nom = esc(F('Chercher une carte'));
    return colLigne(collection.map(it => [gameOf(it.key), it.qty || 1]), `<label class="ce-q"><span class="sr">${nom}</span>${icon('search', 18)}<input id="vd-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${nom}" value="${esc(CH.q)}"><button type="button" class="ce-clear" data-vd="efface" aria-label="${esc(F('Effacer'))}"${CH.q ? '' : ' hidden'}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></label>`)
      + `<div id="vd-choix">${choixListe()}</div>`;
  }
  // Seule la liste est refaite : le champ garde le clavier
  function choixRefait() {
    const b = document.getElementById('vd-choix'), x = app.querySelector('[data-vd="efface"]');
    if (b) b.innerHTML = choixListe(); if (x) x.hidden = !CH.q;
  }
  let frappe = 0;
  document.addEventListener('input', ev => { if (ev.target.id !== 'vd-q') return; CH.q = ev.target.value; CH.n = 48; clearTimeout(frappe); frappe = setTimeout(choixRefait, 120); });
  document.addEventListener('keydown', ev => { if (ev.target.id === 'vd-q' && ev.key === 'Enter') ev.target.blur(); });
  function view(c) {
    const top = `<div class="top">${backBtn()}<h1 class="title">${F('Vendre ma carte')}</h1></div>`;

    if (!c) return top + choixCarte();
    if (!V.lang || !(c.langs || []).includes(V.lang)) V.lang = (c.langs && c.langs[0]) || null;
    if (!['ebay', 'fb', 'vinted', 'autre'].includes(V.where) && !paList().includes(V.where)) V.where = 'ebay';
    if (V.where !== 'ebay') V.fmt = 'fixe';
    const m = GR ? null : measures(c), r = refOf(c), t = titleOf(c), d = descOf(c, m), dom = ebayDom(), cur = userCur();
    const pics = m ? ['recto', 'verso'].map(s => photoOf(s) ? `<a class="vd-shot" href="${photoOf(s)}" download="${esc(c.key)}-${s}.jpg"><img src="${photoOf(s)}" alt="${F(s === 'recto' ? 'Avant' : 'Arrière')}"><span class="small">${F('Enregistrer')}</span></a>` : '').join('') : '';
    const site = siteName(V.where), ailleurs = !['ebay', 'fb', 'vinted'].includes(V.where);
    const lab = txt => `<span class="small" style="font-weight:600;align-self:center">${txt}</span>`;
    const auction = V.where === 'ebay' && V.fmt === 'enchere', k = auction ? 'start' : 'fixe', mine = askNum(c, k);

    // État : un seul menu, avec sa pastille de couleur (choix.js), au lieu de 7 boutons qui sortaient de l'écran (29/12/2026)
    const s1 = `${GR ? '' : `<div class="chips vd-etat">${lab(F('État'))}<select class="vd-sel" data-vd-in="cond" aria-label="${F('État')}">${CONDS.map(([k2, n]) => `<option value="${k2}"${V.cond === k2 ? ' selected' : ''}>${esc(tr(n))}</option>`).join('')}</select></div>
        <div class="vd-def">${CONDS.map(([k2]) => `<div${k2 === V.cond ? '' : ' class="bi-x" aria-hidden="true"'}>${F(COND_DEF[k2] || '')} <b>${F('À peu près {0}.', psaDe(k2))}</b></div>`).join('')}</div>`}
        ${c.langs && c.langs.length > 1 ? `<div class="chips">${lab(F('Langue'))}${c.langs.map(l => B(V.lang === l, 'lang', l, langueH(l))).join('')}</div>` : ''}
        <div class="chips vd-sur${ailleurs ? ' vd-sur-a' : ''}"><span class="small vd-sur-l">${F('Sur')}</span><span class="vd-sur-b">${['ebay', 'fb', 'vinted'].map(k2 => `<button type="button" class="chip vd-site${V.where === k2 ? ' on' : ''}" data-vd="where" data-v="${k2}" aria-pressed="${V.where === k2}" aria-label="${esc(siteName(k2))}">${LOGOS[k2]()}</button>`).join('')}${paList().length ? boutonMenu('vdsite', PA_SITES[V.where] ? PA_SITES[V.where][0] : F('Autre'), ailleurs, F('Autre site')) : `<button type="button" class="chip${V.where === 'autre' ? ' on' : ''}" data-vd="where" data-v="autre" aria-pressed="${V.where === 'autre'}" aria-label="${esc(F('Autre site'))}">${F('Autre')}</button>`}</span></div>
        <div class="chips"${V.where === 'ebay' ? '' : ' style="visibility:hidden" aria-hidden="true"'}>${lab(F('Je vends en'))}${Object.entries(FEES).map(([k2, f]) => B(V.seller === k2, 'seller', k2, F(f.label))).join('')}</div>`; // hors eBay, la ligne garde sa place : « Continuer » ne bouge pas
    const sum1 = [(V.lang ? langueH(V.lang) + ' ' : '') + (GR ? esc(noteTxt()) : etatH(V.cond)), esc(site)].filter(Boolean).join(' · ');

    const s2 = `<label class="row" style="gap:8px;align-items:center"><input type="checkbox" data-vd-chk="post" ${V.post ? 'checked' : ''}><span>${F('Envoi par la poste')}</span>${V.post ? `<input class="fld" data-vd-in="ship" inputmode="decimal" value="${esc(String(port()).replace('.', ','))}" style="width:90px;margin-left:auto" aria-label="${F('Frais de port')}"><span class="small">${esc(cur)}</span>` : ''}</label>
        <label class="row" style="gap:8px;align-items:center"><input type="checkbox" data-vd-chk="hand" ${V.hand ? 'checked' : ''}><span>${F('Remise en main propre')}</span></label>
        ${V.hand ? `<input class="fld" data-vd-in="cities" placeholder="${F('Villes ou lieux, ex. Rome, Florence, salon de Milan')}" value="${esc(V.cities)}">` : ''}`;
    const sum2 = [V.post ? F('Envoi {0}', port() > 0 ? money(port(), cur) : F('offert')) : '', V.hand ? (V.cities.trim() ? F('Main propre : {0}', V.cities.trim()) : F('Main propre')) : ''].filter(Boolean).join(' · ') || F('À choisir');

    const tips = advice(c), sg = suggest(c, r);
    // Les frais ne sont dits que là où le vendeur en paie (01/01/2027)
    const fees = V.where !== 'ebay' || V.seller === 'part' ? '' : mine ? F('Il te resterait environ {0} après les frais eBay.', money(net(mine), cur)) : F('Compte environ 13 % + 0,35 € de frais eBay.');
    const s3 = `${r ? `<div class="vd-ref"><span class="small">${F('Cote de référence · toutes langues')}</span><b class="num">${typeof eurC === 'function' ? eurC(r.v) : eur(r.v)}</b>${r.lo && r.hi ? `<span class="small">${F('La plupart des ventes : {0} à {1}', eurR(r.lo), eurR(r.hi))}</span>` : ''}</div>`
          : GR ? (sg ? `<div class="vd-ref"><span class="small">${F('Ton estimation')}</span><b class="num">${money(sg.v, cur, sg.v >= 10 ? 0 : 2)}</b></div>` : '')
          : `<div class="note">${F('Pas encore de cote pour cette carte : regarde les ventes terminées avant de fixer ton prix.')}</div>`}
        ${sg && (sg.kc !== 1 || sg.kl !== 1) ? `<div class="vd-sug between"><span class="stack" style="gap:2px"><span style="font-weight:600">${F('Prix suggéré')}</span>${tips.length ? '' : `<span class="small">${F('Selon l’état et la langue')}</span>`}</span><span class="row" style="gap:10px;align-items:center"><b class="num">${money(sg.v, cur, sg.v >= 10 ? 0 : 2)}</b><button type="button" class="btn small go" data-vd="usesug" data-v="${sg.v}" data-k="${k}">${F('Utiliser')}</button></span></div>` : ''}
        ${tips.length ? `<ul class="vd-tips">${tips.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
        ${V.where === 'ebay' ? `<div class="chips">${lab(F('Format'))}${B(V.fmt === 'fixe', 'fmt', 'fixe', F('Prix fixe'))}${B(V.fmt === 'enchere', 'fmt', 'enchere', F('Enchères'))}</div>` : ''}
        <label class="stack" style="gap:6px"><span style="font-weight:600">${auction ? F('Ton prix de départ') : F('Ton prix')}</span>
          <span class="row" style="gap:8px;align-items:center"><input class="fld" data-vd-in="ask" data-k="${k}" inputmode="decimal" placeholder="${sg ? esc(String(sg.v).replace('.', ',')) : ''}" value="${esc(ask(c)[k] || '')}" style="width:130px"><span class="small">${esc(cur)}</span></span></label>
        ${auction && !GR ? `<div class="small">${F('La carte peut partir sous la cote.')}</div>` : ''}${fees ? `<div class="small">${fees}</div>` : ''}
        <div class="small">${CallItVentes.texte(c, GR ? { lang: V.lang, note: GR.grader === 'Autre' ? GR.grade || ' ' : noteTxt() } : { lang: V.lang, cond: V.cond })}</div>`;
    const sum3 = mine ? (auction ? F('Enchères dès {0}', money(mine, cur)) : money(mine, cur)) : r ? F('Cote {0}', eurC(r.v)) : F('À fixer');

    const s4 = (V.where === 'fb' ? fbBlock(c, m) : V.where === 'vinted' ? vintedBlock(c, t, d, m, pics) : V.where === 'ebay' ? ebayBlock(c, t, d, m, pics, dom) : paBlock(c, t, d, m, pics))
      + (typeof guideLinks === 'function' ? guideLinks([['vendre', 'Bien vendre ses cartes']]) : '');
    return `${top}<div class="pad stack" style="gap:12px">
      <div class="panel row vd-card" style="gap:14px;align-items:center"><span class="ag-thumb">${cimg(c, { lang: V.lang || undefined })}</span><span class="stack" style="gap:4px"><b style="font-size:var(--t-l)">${esc(cardName(c, V.lang || undefined) || cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</span>${GR ? `<span class="vd-pill">${esc(noteTxt())}</span>` : r ? `<span class="vd-pill">${F('Cote')} ${eurC(r.v)}</span>` : ''}</span></div>
      ${stepBox(1, F('La carte'), sum1, s1, true)}
      ${stepBox(2, F('Livraison'), sum2, s2, true)}
      ${stepBox(3, F('Ton prix'), sum3, s3, true)}
      ${stepBox(4, V.where === 'autre' ? F('Ton annonce') : F('Ton annonce {0}', site), F('Titre, description, photos'), s4, false)}
    </div>`;
  }

  // Autre monnaie choisie dans les réglages : les montants déjà tapés suivent
  window.addEventListener('callit:monnaie', ev => {
    const av = ev.detail.avant;
    if (V.ship != null && !V.cur) { V.cur = av; saveV(); }
    for (const a of ASK.values()) for (const k in a) { const v = parseFloat(String(a[k]).replace(',', '.')); if (v > 0) a[k] = String(saisi(v, av)).replace('.', ','); }
  });
  document.addEventListener('change', ev => {
    const t = ev.target; if (!isHere() || !t.dataset) return;
    if (t.dataset.vdChk) { V[t.dataset.vdChk] = t.checked; saveV(); render(); }
    else if (t.dataset.vdIn === 'ship') { const v = parseFloat(String(t.value).replace(',', '.')); V.ship = isNaN(v) || v < 0 ? 0 : v; V.cur = userCur(); saveV(); render(); }
    else if (t.dataset.vdIn === 'ask') { const c = BYKEY.get(keyOf()); if (c) { ASK.set(cleAsk(c), Object.assign({}, ask(c), { [t.dataset.k]: t.value.replace(/[^0-9.,]/g, '').slice(0, 10) })); render(); } }
    else if (t.dataset.vdIn === 'cities') { V.cities = t.value.slice(0, 120); saveV(); render(); }
    else if (t.dataset.vdIn === 'cond') { if (CONDS.some(x => x[0] === t.value)) { V.cond = t.value; saveV(); render(); } }
  });
  // Un prix tapé puis « Continuer » : quitter le champ redessinait l'écran pendant l'appui, et le premier toucher était perdu (02/01/2027)
  document.addEventListener('mousedown', ev => { const a = document.activeElement; if (isHere() && a && a.dataset && a.dataset.vdIn && a.tagName === 'INPUT' && ev.target.closest && ev.target.closest('button[data-vd]')) ev.preventDefault(); });
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-vd]'); if (!b || !isHere()) return;
    const k = b.dataset.vd, v = b.dataset.v, champ = document.activeElement;
    if (champ && champ.dataset && champ.dataset.vdIn && champ.tagName === 'INPUT') champ.blur(); // le prix tapé est pris avant de changer d'étape
    if (k === 'suite') { CH.n += 48; choixRefait(); }
    else if (k === 'efface') { ev.preventDefault(); CH.q = ''; const q = document.getElementById('vd-q'); if (q) { q.value = ''; q.focus(); } choixRefait(); }
    else if (k === 'cond') { V.cond = v; saveV(); render(); }
    else if (k === 'where') { V.where = v; saveV(); render(); }
    else if (k === 'lang') { V.lang = v; render(); }
    else if (k === 'seller') { V.seller = v; saveV(); render(); }
    else if (k === 'usesug') { const c = BYKEY.get(keyOf()); if (c) { ASK.set(cleAsk(c), Object.assign({}, ask(c), { [b.dataset.k]: String(v).replace('.', ',') })); render(); } }
    else if (k === 'fmt') { V.fmt = v; saveV(); render(); }
    else if (k === 'step') { const n = +v; step = step === n ? 0 : n; anim = true; render(); anim = false; const el = app.querySelector('.vd-step.open'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    else if (k === 'share') share(BYKEY.get(keyOf()));
    else if (k === 'copy') { const el = document.getElementById(v); if (el && navigator.clipboard) navigator.clipboard.writeText(el.textContent).then(() => toast(F('Copié')), () => toast(F('Copie impossible : sélectionne le texte'))); }
    else if (k === 'ctr') { const c = BYKEY.get(keyOf()); if (c && typeof CTR !== 'undefined') CTR.key = c.key; }
  });

  // « Autre » : le site d'annonces du pays et « Autre site », dans la liste qui sort du bouton
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-act="vdsite"]'); if (!b || !isHere()) return;
    menuBouton(b, F('Autre site'), [...paList().map(k => [k, PA_SITES[k][0], null]), ['autre', F('Autre site'), null]], V.where, v => { V.where = v; saveV(); render(); });
  });

  /* ---------- Branchement dans l'appli ---------- */
  // Onglet Vendre de la fiche : les sites du pays ; #/vendre/<carte>?sur=<site> ouvre l'annonce sur ce site
  window.CallItVendre = { sites: () => ['ebay', ...paList(), 'vinted', 'fb'].slice(0, 4).map(k => [k, siteName(k)]) };
  let surVu = '';
  ecran(function () {
    if (isHere()) {
      const c = BYKEY.get(keyOf());
      const P = new URLSearchParams(location.hash.split('?')[1] || ''), sur = P.get('sur'), ex = P.get('ex') || ''; // ex : l'exemplaire touché dans « Quelle carte ? »
      if (sur && surVu !== location.hash) { V.where = sur; saveV(); } // un site inconnu est remis sur eBay dans view()
      surVu = location.hash;
      GR = c ? gradee(c, ex) : null;
      if (c && c.key + '|' + ex !== lastKey) {
        lastKey = c.key + '|' + ex; step = 1;
        // l'annonce part de MON exemplaire : sa langue et son état (celui marqué « À revendre » d'abord)
        const mien = GR || collection.filter(x => x.key === c.key && !x.grader).sort((a, b) => (b.id === ex) - (a.id === ex) || !!b.sell - !!a.sell)[0];
        if (mien) { if ((c.langs || []).includes(mien.lang)) V.lang = mien.lang; if (COND_DEF[mien.cond]) V.cond = mien.cond; }
      }
      const tape = document.activeElement && document.activeElement.id === 'vd-q';
      app.innerHTML = view(c) + tabs('collection'); if (tape) { const q = document.getElementById('vd-q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } } document.title = tr('Vendre ma carte') + ' · CallIt!';
      return true;
    }
    return () => { // une fois l'écran dessiné
      const r = route(); CH.q = ''; CH.n = 48;
      // Fiche carte : un bouton « Vendre sur eBay » sous « Ajouter à ma collection »
      if (DB && S.face && r === 'carte') {
        const key = decodeURIComponent((location.hash.split('/')[2] || '').split('?')[0]), btns = app.querySelector('.pad.btns');
        if (BYKEY.get(key) && btns && !app.querySelector('.vd-entry')) btns.insertAdjacentHTML('afterend', `<div class="pad vd-entry" style="margin-top:8px"><a class="linkbtn" href="#/vendre/${encodeURIComponent(key)}">${F('Vendre cette carte (eBay, Vinted, {0})', paList().length ? PA_SITES[paList()[0]][0] : 'Facebook')}</a></div>`);
      }
      // « À grader ? » : créer l'annonce avec les mesures
      if (DB && S.face && r === 'a-grader' && typeof CTR !== 'undefined' && CTR.key && BYKEY.get(CTR.key)) {
        const v = app.querySelector('[data-pli="agwhere"]') || app.querySelector('.ag-verdict');
        if (v && !app.querySelector('.vd-entry')) v.insertAdjacentHTML('afterend', `<a class="ag-suite vd-entry" href="#/vendre/${encodeURIComponent(CTR.key)}"><b>${F('Créer une annonce avec ces mesures')}</b><i aria-hidden="true">›</i></a>`);
      }
    };
  });
  if (isHere()) render();
})();
