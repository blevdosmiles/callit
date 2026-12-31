/* CallIt! · Mesurer le centrage sur les photos d'une annonce eBay (04/12/2026, maquette apercus/centrage-annonce-ebay).
   - Fiche d'une carte, bloc « Sur eBay » : les annonces les moins chères avec leur photo et « Mesurer ».
   - « Vérifier une annonce eBay » (#/annonce, ouverte par Partager depuis l'appli eBay) : les photos de l'annonce
     et « Mesurer le centrage ».
   - La photo choisie s'ouvre dans « Mesurer le centrage » (#/centrage) : même calage, mêmes traits, même réglage.
   Les photos viennent de l'API officielle d'eBay (cloudflare/ebay.js). Licence eBay (lue le 04/12/2026) : on peut s'en servir
   le temps de la mesure, pas les garder ni les diffuser. Donc : pas de sauvegarde sur l'appareil (redresse.js), pas d'image
   partagée ni de publication dans Social avec la photo d'un vendeur ; seuls les chiffres s'affichent. Les défauts se lisent dans
   « Vérifier une annonce », sans rien garder non plus (annonce-etat.js, 23/12/2026).
   Fichier séparé de app.js : il réutilise ses fonctions (render, F, esc, money, ctrLoad, ctrRepart…). */
(function () {
  'use strict';
  if (typeof render !== 'function' || typeof ctrLoad !== 'function') return;

  const api = p => SHARE_API + p;
  const ROUTE = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const domaineDe = u => { const m = /^https?:\/\/(?:[a-z0-9-]+\.)*ebay\.([a-z.]+?)(?:\/|$)/i.exec(u || ''); return m ? m[1].toLowerCase() : null; };
  const numeroDe = u => { const m = /\/itm\/(?:[^/?#]+\/)?(\d{9,15})(?:[/?#]|$)/.exec(u || ''); return m ? m[1] : null; };
  const lien = u => (window.callitPartnerLink ? window.callitPartnerLink(u) : { url: u, partner: false });
  const petite = u => String(u || '').replace(/\/s-l\d+\./, '/s-l225.');

  const moyenne = u => String(u || '').replace(/\/s-l\d+\./, '/s-l800.'); // assez nette pour redresser la carte à l'écran

  // Annonces lues (numéro → réponse du serveur), le temps de la visite seulement
  const LUES = new Map();
  function lire(id, dom, frais) { // frais : relue pour le prix d'une enchère suivie
    const k = id + '|' + (dom || '');
    if (frais || !LUES.has(k)) LUES.set(k, fetch(api('/api/ebay/annonce?' + new URLSearchParams({ id, m: dom || (COUNTRY[S.country] || COUNTRY.FR).ebay })))
      .then(r => r.ok ? r.json() : r.json().then(e => ({ erreur: e.erreur || 'eBay' }), () => ({ erreur: 'eBay' })))
      .catch(() => ({ erreur: 'réseau' })));
    return LUES.get(k);
  }

  /* ---------- L'annonce en cours de mesure ----------
     AP.on : la photo affichée dans #/centrage est celle d'un vendeur. idx : photo choisie pour chaque face. */
  const AP = { on: false, a: null, key: '', idx: {}, img: null };
  const actif = () => AP.on && ROUTE() === 'centrage';

  async function mesurer(a, i, key, side) {
    const u = a && a.photos && a.photos[i]; if (!u) return;
    toast(F('Ouverture de la photo du vendeur…'));
    let b;
    try { const r = await fetch(api('/api/ebay/photo?u=' + encodeURIComponent(u))); if (!r.ok) throw 0; b = await r.blob(); } catch (e) { toast(F('Cette photo ne s’ouvre pas. Essaie une autre photo de l’annonce.')); return; }
    const neuf = !AP.on || !AP.a || AP.a.id !== a.id;
    if (neuf) {
      if (typeof ctrRepart === 'function') ctrRepart();
      Object.assign(AP, { on: true, a, key: key || '', idx: {} });
      const h = '#/centrage' + (key ? '?carte=' + encodeURIComponent(key) : '');
      if (location.hash !== h) location.hash = h; else render();
    }
    if (side === 'recto' || side === 'verso') CTR.side = side; // « Ajuster les traits » du dos depuis « Vérifier une annonce »
    AP.idx[CTR.side] = i;
    setTimeout(() => ctrLoad(new File([b], 'annonce.jpg', { type: b.type || 'image/jpeg' })), neuf ? 60 : 0);
    if (window.goatcounter && goatcounter.count) try { goatcounter.count({ path: 'centrage/annonce-ebay', title: 'Mesurer une annonce eBay', event: true }); } catch (e) { /* stats facultatives */ }
  }

  // Bandeau en haut de « Mesurer le centrage » : d'où vient la photo, les autres photos, le lien vers l'annonce
  function bandeau() {
    if (AP.a && AP.a.ecran) return `<div class="panel ap-band"><div class="ap-band-t"><b>${F('Image de ton écran')}</b><span class="small">${F(CTR.side === 'verso' && !CTR.img ? 'Affiche la photo du dos dans eBay, puis touche « Remesurer ».' : 'Une image prise quand tu as touché « Mesurer ». Rien n’est gardé.')}</span></div>
      <div class="ap-act"><button type="button" class="btn small primary" data-ap-ecran="1">${F('Remesurer')}</button><a class="btn small" href="#/bulle">${F('Revenir à la bulle')}</a></div></div>`;
    const a = AP.a, cur = AP.idx[CTR.side], l = a.url ? lien(a.url) : null, plus = a.photos.length > 1;
    const vign = a.photos.map((u, i) => `<button type="button" class="ap-vign${i === cur ? ' on' : ''}" data-ap-photo="${i}" aria-label="${esc(F('Photo {0} de l’annonce', i + 1))}"><img src="${esc(petite(u))}" alt="" loading="lazy"></button>`).join('');
    // Pendant le calage : une ligne seulement, la photo à caler reste dans le premier écran
    const calage = window.CallItRedresse ? CallItRedresse.ouvert() : !(CTR.img && CTR.L);
    return `<div class="panel ap-band">
      <div class="ap-band-l">${plus ? `<div class="ap-vigns">${vign}</div>` : ''}<div class="ap-band-t"><b>${F('Photo du vendeur')}${a.prix ? ` · ${esc(prixEn(a.prix, a.devise))}` : ''}</b>${plus ? `<span class="small">${F(CTR.side === 'verso' ? 'Touche la photo du dos pour la mesurer.' : 'Touche une autre photo pour la mesurer.')}</span>` : ''}</div></div>
      ${calage ? '' : `${l ? `<div class="ap-act"><a class="btn small" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${F('Voir l’annonce sur eBay')}</a><span class="small">${esc(linkTag(l))}</span></div>` : ''}
      <div class="small">${F('Mesuré sur la photo du vendeur : une photo penchée ou recadrée fausse la mesure. Rien n’est gardé.')}</div>`}
    </div>`;
  }
  // Ce qui ne va pas avec la photo d'un vendeur : la partager, l'ajouter à sa collection, l'analyser ou la publier
  const RETIRER = ['[data-act="ctrshare"]', '[data-act="ctrsauve"]', '[data-act="ctradd"]', '[data-act="ctrscanana"]', '[data-act="ctrcompte"]', '.ctr-graders', 'a.ctr-choix[href^="#/analyse"]', 'a.btn[href^="#/analyse"]'];
  function decorer() {
    const root = document.getElementById('app'), top = root && root.querySelector('.top'); if (!top) return;
    root.querySelectorAll(RETIRER.join(',')).forEach(n => { const p = n.closest('.ctr-fin-l, .stack'); (p && p !== root && !p.classList.contains('pad') && p.children.length <= 2 ? p : n).remove(); });
    // Les boutons photo de l'appareil restent cachés : la photo vient de l'annonce
    // (seulement le bouton photo : la même ligne peut porter « Valider » du calage, vu le 05/12/2026)
    root.querySelectorAll('#ctrfile, #ctrfile2').forEach(i => {
      const l = i.closest('label') || i; l.style.display = 'none';
      const r = l.closest('.row'); if (r && ![...r.children].some(c => c.style.display !== 'none')) r.style.display = 'none';
    });
    if (!root.querySelector('.ap-band')) top.insertAdjacentHTML('afterend', `<div class="pad">${bandeau()}</div>`);
  }
  const render0 = render;
  render = function () { const r = render0.apply(this, arguments); if (actif()) decorer(); return r; };

  // Une photo prise ou choisie sur l'appareil, ou un autre écran : on n'est plus sur l'annonce
  document.addEventListener('change', e => { if (AP.on && e.target && (e.target.id === 'ctrfile' || e.target.id === 'ctrfile2')) AP.on = false; }, true);
  window.addEventListener('hashchange', () => { if (AP.on && ROUTE() !== 'centrage') AP.on = false; });

  /* ---------- Fiche : les annonces avec photo, sous les prix du bloc « Sur eBay » ---------- */
  /* Top 5 raw centré (13/12/2026) : les annonces non gradées les moins chères, centrage du recto mesuré
     tout seul sur la photo du vendeur (mêmes outils que « Vérifier une annonce »), sur l'appareil, rien de gardé. */
  const TC = { tri: 'prix', res: new Map() };
  const grande = u => String(u || '').replace(/\/s-l\d+\./, '/s-l1600.');
  const rCls = w => w <= 55 ? 'ok' : w <= 65 ? 'mid' : 'loss';
  function ligneTC(x, devise, key, fa) {
    const r = TC.res.get(x.id), l = lien(x.url), fini = r && r.ok, c = key && typeof BYKEY !== 'undefined' && BYKEY.get(key);
    const ec = fini ? r.ec : !!(c && typeof finitionCarte === 'function' && (finitionCarte(c) || {}).ecard), [u, v] = ec ? F('haut/droite · gauche/bas').split(' · ') : ['↔', '↕'];
    const pastille = (s, n) => `<span class="av-pill ${rCls(Math.max(n, 100 - n))}">${s} ${n}/${100 - n}</span>`;
    // La place du résultat (le plus long, PSA 10) est gardée dès le départ : la ligne ne grandit pas quand le centrage arrive (25/12/2026)
    const note = (lr, tb, psa) => pastille(u, lr) + pastille(v, tb) + `<span class="small tc-av"><span>${F('PSA {0} max', psa)}</span><span class="bi-x" aria-hidden="true">${F('PSA {0} max', 10)}</span></span>`;
    const rat = fini ? note(r.lr, r.tb, r.psa) : `<span class="small tc-mot">${r ? F('Photo pas mesurable') : F('Mesure du centrage…')}</span><span class="tc-garde" aria-hidden="true">${note(50, 50, 10)}</span>`;
    return `<div class="ap-ligne tc-l"><img src="${esc(x.image)}" alt="" loading="lazy">
      <div class="ap-l-t"><div class="tc-h"><b class="num">${esc(prixEn(x.prix, devise))}</b><a class="linkbtn small" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${F('Voir l’annonce')} ↗</a></div>
      <span class="small tc-titre">${esc(x.titre)}</span>
      <div class="tc-rat">${rat}<button type="button" class="linkbtn small tc-adj" data-ap-item="${esc(x.id)}" data-ap-key="${esc(key || '')}">${bi(r && r.ok, F('Mesurer'), F('Ajuster'))}</button></div></div></div>`;
  }
  function lignes(liste0, devise, key, med) {
    const liste = (liste0 || []).filter(x => !(med && x.prix < med / 4)).slice(0, 5);
    if (!liste.length) return '';
    const c = key && typeof BYKEY !== 'undefined' && BYKEY.get(key), rr = c && typeof rar === 'function' ? rar(c) || '' : '';
    const fa = /illustration|full|secret|hyper|ultra|alt/i.test(rr);
    const id = 'tc' + Math.random().toString(36).slice(2, 7);
    setTimeout(() => mesurerTC(id, liste, devise, key, fa), 0); // après l'ajout du bloc à la page
    return `<div class="tc" id="${id}">${corpsTC(liste, devise, key, fa)}</div>`;
  }
  function corpsTC(liste, devise, key, fa) {
    const l = TC.tri === 'centre' ? liste.slice().sort((a, b) => { const ra = TC.res.get(a.id), rb = TC.res.get(b.id); return (ra && ra.ok ? ra.worst : 999) - (rb && rb.ok ? rb.worst : 999) || a.prix - b.prix; }) : liste;
    return `<div class="between tc-top"><span class="tc-tt"><b>${F('Non gradées')}</b><span class="sub tc-sub">${F('les moins chères')}</span></span>
      <div class="tc-tri" role="group"><button type="button" class="${TC.tri === 'prix' ? 'on' : ''}" data-tc-tri="prix">${F('Prix')}</button><button type="button" class="${TC.tri === 'centre' ? 'on' : ''}" data-tc-tri="centre">${F('Centrage')}</button></div></div>
      ${l.map(x => ligneTC(x, devise, key, fa)).join('')}
      <div class="small tc-pied">${F(fa ? 'Centrage du recto, mesuré sur la photo du vendeur : à vérifier, surtout sur une carte full art.' : 'Centrage du recto, mesuré sur la photo du vendeur : à vérifier.')} ${F('Liens partenaires eBay.')}</div>`;
  }
  // Les photos (1 600 px) ne se téléchargent que quand le bloc arrive à l'écran, une à la fois
  function mesurerTC(id, liste, devise, key, fa) {
    const box = () => document.getElementById(id);
    const maj = () => { const b = box(); if (b) { b._tc = [liste, devise, key, fa]; b.innerHTML = corpsTC(liste, devise, key, fa); } };
    const b0 = box(); if (!b0) return; b0._tc = [liste, devise, key, fa];
    const go = async () => {
      for (const x of liste) {
        if (!box()) return;
        if (!TC.res.has(x.id)) TC.res.set(x.id, await mesureFace(grande(x.image), 'recto', key));
        maj();
      }
    };
    if (liste.every(x => TC.res.has(x.id))) return maj();
    if (!('IntersectionObserver' in window)) return go();
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '200px' });
    io.observe(b0);
  }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-tc-tri]'); if (!t) return;
    TC.tri = t.dataset.tcTri; const b = t.closest('.tc'); if (b && b._tc) b.innerHTML = corpsTC(...b._tc);
  });

  /* ---------- « Vérifier une annonce eBay » : les photos de l'annonce ---------- */
  const SEL = new Map(); // numéro d'annonce → photo choisie
  function blocAnnonce(url, key) {
    const id = numeroDe(url); if (!id) return '';
    return `<div class="panel ap-photos" data-ap-id="${id}" data-ap-dom="${esc(domaineDe(url) || '')}" data-ap-key="${esc(key || '')}"><div class="small">${F('Photos de l’annonce…')}</div></div>`;
  }
  async function remplir(box) {
    if (box.dataset.ok) return; box.dataset.ok = '1';
    const a = await lire(box.dataset.apId, box.dataset.apDom);
    if (!document.body.contains(box)) return;
    if (!a || a.erreur || !a.photos || !a.photos.length) {
      box.innerHTML = `<div class="small">${F(a && a.erreur === 'variantes' ? 'Annonce à plusieurs modèles : ses photos ne se lisent pas ici. Ouvre l’annonce et mesure une capture d’écran.' : 'Les photos de cette annonce ne sont pas disponibles pour le moment.')}</div>`;
      return;
    }
    const s = SEL.get(a.id) || 0;
    box.innerHTML = `<div class="between"><b>${F('Photos de l’annonce')}</b><span class="sub">${esc(F(a.photos.length > 1 ? '{0} photos' : '{0} photo', a.photos.length))}</span></div>
      <div class="ap-vigns grand">${a.photos.map((u, i) => `<button type="button" class="ap-vign${i === s ? ' on' : ''}" data-ap-pick="${i}" aria-label="${esc(F('Photo {0} de l’annonce', i + 1))}"><img src="${esc(petite(u))}" alt="" loading="lazy"></button>`).join('')}</div>
      <div class="ap-act"><button type="button" class="btn primary" data-ap-go="1">${F('Mesurer le centrage')}</button><span class="small">${F('Sur la photo du vendeur. Rien n’est gardé.')}</span></div>`;
  }
  // Après chaque rendu de #/annonce, les blocs photos se remplissent
  const render1 = render;
  render = function () { const r = render1.apply(this, arguments); document.querySelectorAll('.ap-photos').forEach(remplir); return r; };

  document.addEventListener('click', async e => {
    const t = e.target.closest && e.target.closest('[data-ap-photo], [data-ap-item], [data-ap-pick], [data-ap-go]'); if (!t) return;
    e.preventDefault();
    if (t.dataset.apPhoto != null) { if (AP.a) mesurer(AP.a, +t.dataset.apPhoto, AP.key); return; }
    if (t.dataset.apItem) {
      t.disabled = true; const a = await lire(t.dataset.apItem); t.disabled = false;
      if (!a || a.erreur || !a.photos || !a.photos.length) { toast(F('Les photos de cette annonce ne sont pas disponibles pour le moment.')); return; }
      mesurer(a, 0, t.dataset.apKey); return;
    }
    const box = t.closest('.ap-photos'); if (!box) return;
    const a = await lire(box.dataset.apId, box.dataset.apDom); if (!a || !a.photos) return;
    if (t.dataset.apPick != null) { SEL.set(a.id, +t.dataset.apPick); box.querySelectorAll('[data-ap-pick]').forEach(b => b.classList.toggle('on', b === t)); return; }
    mesurer(a, SEL.get(a.id) || 0, box.dataset.apKey);
  });

  /* ---------- Bulle Android : image de l'écran (annonce dans l'appli eBay) ----------
     garder : on reste sur la même mesure (autre face, ou on remesure la même) */
  function depuisEcran(file) {
    const garder = AP.on && AP.a && AP.a.ecran && ROUTE() === 'centrage';
    if (!garder) {
      if (typeof ctrRepart === 'function') ctrRepart();
      Object.assign(AP, { on: true, a: { id: 'ecran', ecran: true, photos: [] }, key: '', idx: {} });
      if (location.hash.split('?')[0] !== '#/centrage') location.hash = '#/centrage'; else render();
    }
    setTimeout(() => ctrLoad(file), garder ? 0 : 60);
  }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-ap-ecran]'); if (!t) return;
    e.preventDefault(); try { window.CallItBulleNatif.capturer(); } catch (er) { toast(F('La bulle n’est pas ouverte.')); }
  });


  /* ---------- « Vérifier une annonce eBay » : traits posés tout seuls sur les photos du vendeur (12/12/2026) ----------
     Recto = 1re photo ; dos = 1re autre photo où le bleu franc domine (dos des cartes Pokémon). Chaque photo est calée
     (coins), redressée puis mesurée par les mêmes outils que « Mesurer le centrage » (redresse.js, ctrDetect), sur
     l'appareil et sans rien garder (licence eBay) : seuls les chiffres et l'image le temps de la visite.
     Coins pas trouvés : { ok: false } et l'écran propose « Caler la carte », sur la page même. */
  const CENTRE = new Map(); // numéro d'annonce → promesse { recto, verso }
  // Les dernières photos lues restent en mémoire le temps de la visite (jamais sur l'appareil) : la mesure puis l'analyse les demandent
  const PHOTOS = new Map();
  function blobDe(u) {
    if (!PHOTOS.has(u)) {
      const p = fetch(api('/api/ebay/photo?u=' + encodeURIComponent(u))).then(r => { if (!r.ok) throw 0; return r.blob(); });
      PHOTOS.set(u, p); p.catch(() => PHOTOS.delete(u)); if (PHOTOS.size > 24) PHOTOS.delete(PHOTOS.keys().next().value);
    }
    return PHOTOS.get(u);
  }
  const imgDe = src => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = src; });
  async function bleu(u) {
    try {
      const im = await imgDe(URL.createObjectURL(await blobDe(petite(u)))), cv = document.createElement('canvas'); cv.width = 40; cv.height = 40;
      // Part de bleu franc dans toute la photo : 13 à 26 % pour le dos d'une carte Pokémon, 1 à 2 % pour un recto (Dracaufeu-ex 199/165, 12/12/2026)
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 40, 40);
      const d = g.getImageData(0, 0, 40, 40).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > d[i] + 40 && d[i + 2] > d[i + 1] + 15) n++;
      URL.revokeObjectURL(im.src); return n / 1600 >= 0.12;
    } catch (e) { return false; }
  }
  // Une pause avant chaque étape de la mesure (24/12/2026) : enchaînées, elles bloquaient la fiche et le défilement par à-coups.
  // L'étape suivante attend que l'écran soit tranquille (0,6 s au plus).
  // Pendant l'analyse, la nébuleuse anime l'écran sans arrêt : les temps morts n'arrivent plus (comme dans app.js), une courte pause suffit
  const souffle = () => new Promise(ok => window.requestIdleCallback && !(window.CallItAttente && CallItAttente.ouvert()) ? requestIdleCallback(ok, { timeout: 600 }) : setTimeout(ok, 24));
  // q0 : coins déjà connus (hg, hd, bd, bg en part de la photo), quand le contour n'est pas trouvé tout seul (annonce-etat.js)
  async function mesureFace(u, side, key, q0) {
    const R = window.CallItRedresse; if (!R || typeof ctrDetect !== 'function') return { ok: false };
    let src;
    try {
      const b = await blobDe(u); src = URL.createObjectURL(b); const img = await imgDe(src); await souffle();
      const det = q0 ? { q: q0, ok: true } : R.detectCorners(img); let q = det.q, ok = det.ok;
      const cov = q0 ? 1 : ok ? R.frameCover(img, q) : 0;
      if (cov < 0.6) { await souffle(); const f = R.findCard(img); if (f && f.score > Math.max(cov, 0.75)) { q = f.q; ok = true; } }
      if (!ok || q.some(([x, y]) => x < -0.005 || x > 1.005 || y < -0.005 || y > 1.005)) return { ok: false, asp: img.naturalWidth / img.naturalHeight };
      /* Carte couchée sur la photo ? Le dessin le dit (empreinte.js), et dans quel sens. 31/12/2026, revue des parcours : le bas d'un Dracaufeu
         debout, pris pour une carte couchée, donnait 14/86 et « Note possible PSA 3 ». Pas reconnue couchée : contour faux, l'écran propose de caler la carte. */
      const E = window.CallItEmpreinte;
      if (!q0 && side === 'recto' && Math.abs((q[1][1] - q[0][1]) * img.naturalHeight) > Math.abs((q[1][0] - q[0][0]) * img.naturalWidth) && E && E.on() && E.montre) {
        const envers = [q[2], q[3], q[0], q[1]], lue = z => E.montre(b, z).catch(() => false);
        if (!await lue(q)) { if (await lue(envers)) q = envers; else if (!await E.redresser(b, q)) return { ok: false, asp: img.naturalWidth / img.naturalHeight }; }
      }
      const cote = (p, r) => Math.hypot((p[0] - r[0]) * img.naturalWidth, (p[1] - r[1]) * img.naturalHeight), px = Math.round(Math.min(cote(q[0], q[1]), cote(q[1], q[2]))); // largeur de la carte sur la photo
      await souffle();
      const M = 0.06, RATIO = typeof GAME !== 'undefined' && GAME === 'ygo' ? 86 / 59 : 88 / 63, url = R.warp(img, q, M, 1600), im2 = await imgDe(url);
      const c = key && typeof BYKEY !== 'undefined' && BYKEY.get(key), fin = side === 'recto' && typeof finitionCarte === 'function' ? finitionCarte(c) : null;
      const ec = !!(fin && fin.ecard), w = im2.naturalWidth, h = im2.naturalHeight; // e-Card (Expedition…) : le haut se compare à la droite, la gauche au bas
      await souffle();
      const mx = M / (1 + 2 * M) * 100, my = M / (RATIO + 2 * M) * 100; let L = ctrDetect(im2, { x: mx, y: my }, ec ? 'ecard' : fin && fin.rgb ? 'rgb' : 'cls'), c2 = L && chiffres(L, side, ec, w / h), sur = !!c2;
      // Carte dorée : bordure lue d'après l'image officielle ; pas retrouvée pour de bon, la mesure n'est pas sûre (centrage-or.js)
      if (L && side === 'recto' && window.CallItOr && CallItOr.est(c)) { const r = await CallItOr.pour(im2, [L[0], L[3], L[4], L[7]], c), n2 = r && chiffres(r.L, side, ec, w / h); if (n2) { L = r.L; c2 = n2; } sur = !!(n2 && r.sur); }
      // Coins donnés par la personne : la face est toujours mesurable, elle règle les traits si le cadre n'est pas trouvé
      if (!c2 && q0) { L = [mx, mx + 5, 95 - mx, 100 - mx, my, my + 4, 96 - my, 100 - my]; c2 = chiffres(L, side, ec, w / h); }
      if (!c2) return { ok: false, q, asp: img.naturalWidth / img.naturalHeight };
      return Object.assign({ ok: true, url, px, net: nettete(im2, L), L, w, h, ec, q, sur, asp: img.naturalWidth / img.naturalHeight }, c2);
    } catch (e) { return { ok: false }; } finally { if (src) URL.revokeObjectURL(src); }
  }
  // Les deux rapports et la note PSA de centrage de 8 traits (mêmes calculs que ctrResult, app.js) ; asp : largeur / hauteur de la photo redressée
  function chiffres(L, side, ec, asp) {
    const l = (L[1] - L[0]) * asp, r = (L[3] - L[2]) * asp, t = L[5] - L[4], b = L[7] - L[6]; if (!(l > 0 && r > 0 && t > 0 && b > 0)) return null;
    const lr = Math.round(ec ? t / (t + r) * 100 : l / (l + r) * 100), tb = Math.round(ec ? l / (l + b) * 100 : t / (t + b) * 100), worst = Math.max(lr, 100 - lr, tb, 100 - tb);
    return { lr, tb, worst, psa: (PSA_CTR.find(([, f, v]) => worst <= (side === 'verso' ? v : f)) || [1])[0] };
  }
  /* Netteté de la carte redressée (23/12/2026, dos du Tortank flou choisi avant le net) : force des contrastes les plus fins, la carte
     ramenée à 640 px de large. Sert à comparer deux photos de la même face : 28 pour le dos flou, 77 pour le net. */
  function nettete(im, L) {
    try {
      const W = im.naturalWidth, H = im.naturalHeight, x = L[0] / 100 * W, y = L[4] / 100 * H, w = (L[3] - L[0]) / 100 * W, h = (L[7] - L[4]) / 100 * H, cw = 640, ch = Math.round(640 * h / w);
      const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, x, y, w, h, 0, 0, cw, ch);
      const d = g.getImageData(0, 0, cw, ch).data, a = new Int16Array(cw * ch), hist = new Uint32Array(1021);
      for (let i = 0; i < a.length; i++) a[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
      let n = 0; for (let r = 1; r < ch - 1; r++) for (let c = 1; c < cw - 1; c++) { const i = r * cw + c; hist[Math.abs(4 * a[i] - a[i - 1] - a[i + 1] - a[i - cw] - a[i + cw])]++; n++; }
      let v = 1020, s = 0; while (v > 0 && (s += hist[v]) < n * 0.01) v--; return v;
    } catch (e) { return 0; }
  }
  function centreAuto(a, key) {
    if (!a || !a.photos || !a.photos.length) return Promise.resolve(null);
    const k = a.id + '|' + (key || '');
    if (!CENTRE.has(k)) CENTRE.set(k, (async () => {
      const res = { recto: Object.assign({ i: 0 }, await mesureFace(a.photos[0], 'recto', key)) };
      if (typeof PKM === 'undefined' || PKM) for (let i = 1; i < Math.min(a.photos.length, 6); i++) if (await bleu(a.photos[i])) { res.verso = Object.assign({ i }, await mesureFace(a.photos[i], 'verso', key)); break; }
      return res;
    })());
    return CENTRE.get(k);
  }

  window.CallItAnnonce = {
    depuisEcran,    // bulle Android (bulle.js)
    actif,          // redresse.js : pas de sauvegarde sur l'appareil pendant la mesure d'une photo de vendeur
    lignes,         // fiche (app.js, loadEbay)
    blocAnnonce,    // « Vérifier une annonce eBay » (encheres.js)
    lire, numeroDe, domaineDe, petite, moyenne,
    mesureFace, blobDe, // annonce-etat.js : les autres photos de l'annonce
    centreAuto, chiffres, // « Vérifier une annonce eBay » : traits posés tout seuls, réglés sur la page même (annonce-page.js)
  };
})();
