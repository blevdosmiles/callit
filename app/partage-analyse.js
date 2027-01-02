/* CallIt! · Partager une analyse : la fenêtre et l'image (présentation v25, verrouillée). */
'use strict';

// L'image de la langue choisie devient l'image du lien ; puis les autres langues, une à la fois en arrière-plan,
// pour que la page du lien montre l'image dans la langue de chaque visiteur.
// Photo douteuse (tri d'image sur l'appareil) : jamais envoyée sur le lien public. Tri indisponible : on laisse faire,
// le signalement des visiteurs masque l'image (cloudflare/analyse.js).
/* Un envoi vers le lien. Le serveur refuse au-delà d'un certain nombre par minute (429) : on attend puis on renvoie, deux fois
   au plus (revue du 23/12/2026 : un refus laissait la page du lien sans carte à retourner ou sans image dans une langue,
   sans rien dire et sans nouvel essai). */
async function ctrEnvoi(url, corps) {
  for (let n = 0; n < 3; n++) {
    const r = await fetch(url, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: corps }).catch(() => null);
    if (r && r.ok) return true;
    if (!r || r.status !== 429 || n === 2) return false;
    await new Promise(f => setTimeout(f, 22000));
  }
  return false;
}
const ctrPhotoSure = async b => { try { const r = window.CallItControle && await CallItControle.verifier([{ b, r: 'libre' }], { libre: true }); return !(r && r.raison === 'image'); } catch (e) { return true; } };
function ctrLinkImage(link, blob, lang, rr, rv) {
  if (!link) return; if (window.ctrImageLien) ctrImageLien(link); // l'image à l'écran prend le lien à son tour
  const put = async (b, l, main) => !(await ctrPhotoSure(b)) ? false : ctrEnvoi(`${SHARE_API}/api/analyse/${link.code}/image?cle=${encodeURIComponent(link.cle)}&lang=${l}${main ? '' : '&main=0'}`, b);
  if (link.sent !== lang) { link.sent = lang; put(blob, lang, true).then(ok => { if (!ok) link.sent = ''; else (link.langs = link.langs || new Set()).add(lang); }); }
  if (link.tous) return; link.tous = true;
  const img0 = CTR.img;
  (async () => {
    for (const l of SHARE_LANGS) {
      if (CTR.img !== img0) { link.tous = false; return; } // la carte a changé entre-temps : on s'arrête
      if (l === lang || (link.langs && link.langs.has(l))) continue;
      const b = await ctrShareImage(l, rr, rv, link).catch(() => null);
      if (b && await put(b, l, false)) (link.langs = link.langs || new Set()).add(l);
    }
  })();
}
// Petite vignette de sa carte (bords coupés) à côté de « Demander l'avis des visiteurs »
function ctrShareMini(k) {
  const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (!f.img || !f.L) return '';
  const L = f.L, w = L[3] - L[0], h = L[7] - L[4]; if (!(w > 5 && h > 5)) return '';
  const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 132; c.height = 184; c.getContext('2d').drawImage(i, L[0] / 100 * i.naturalWidth, L[4] / 100 * i.naturalHeight, w / 100 * i.naturalWidth, h / 100 * i.naturalHeight, 0, 0, 132, 184);
    const v = document.querySelector('.ctr-sh-mini img'); if (v) v.src = c.toDataURL('image/jpeg', .85); }; i.src = f.img;
  return 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
}
/* deja : un lien déjà partagé, repris depuis ses avis (01/01/2027 : « il faudrait faire comme pour partager l'analyse »). Même fenêtre,
   avec les images déjà en ligne ; les réglages du lien (avis, photo originale) ne se changent pas ici. */
function ctrShare(deja = null) {
  const rr = deja ? null : agFace('recto'), rv = deja ? null : agFace('verso'); if (!rr && !rv && !deja) return;
  let lang = SHARE_LANGS.includes(S.shareLang) ? S.shareLang : UI, blob = null, url = '', tok = 0, link = deja;
  const d = document.createElement('dialog'); d.className = 'sheet ctr-share';
  /* Mise en page du 22/12/2026 (« pas folle », la demande d'avis « ressemble à rien ») : l'image en grand, puis un seul bloc
     (le lien et « Copier », l'avis des visiteurs, les Graders), et les deux façons de partager toujours visibles en bas.
     L'écran se dessine une fois ; maj() change seulement ce qui bouge : rien ne saute quand on change de langue ou d'avis. */
  const mini = deja ? '' : ctrShareMini(rr ? 'recto' : 'verso'), origs = deja ? {} : ctrOriginales();
  d.innerHTML = `<form class="sheet-in ctr-sh" method="dialog">
    <div class="ctr-sh-tete"><b>${tr('Partager')}</b><div class="ctr-sh-lg" role="group" aria-label="${esc(F('Langue de l’image'))}" data-noi18n>${SHARE_LANGS.map(l => `<button type="button" data-shl="${l}" aria-pressed="${l === lang}" aria-label="${UI_LANGS[l]}" title="${UI_LANGS[l]}">${langFlag(l)}</button>`).join('')}</div><button class="ch-fermer" value="cancel" aria-label="${esc(tr('Fermer'))}">✕</button></div>
    <div class="ctr-sh-img"></div>
    <div class="ctr-sh-bloc">
      <div class="ctr-sh-l"><span class="ctr-sh-t"><b data-noi18n data-sh="url"></b><span class="small" data-sh="duree"></span></span><button class="btn small" type="button" data-sl="copier">${F('Copier')}</button></div>
      <label class="ctr-sh-l ctr-sh-avis">${mini ? `<span class="ctr-sh-mini" aria-hidden="true"><img src="${mini}" alt=""><i></i><i></i></span>` : ''}<span class="ctr-sh-t"><b>${F('Demander l’avis des visiteurs')}</b><span class="small">${F('Ils pointent les défauts et votent.')}</span></span><input type="checkbox" class="sw" data-sl="pub"${S.avisPub !== false ? ' checked' : ''}></label>
      ${Object.keys(origs).length ? `<label class="ctr-sh-l ctr-sh-orig"><span class="ctr-sh-t"><b>${F('Montrer la photo originale')}</b><span class="small">${F('Avec tout ce qu’il y a autour de la carte.')}</span></span><input type="checkbox" class="sw" data-sl="orig"></label>` : ''}
      <div class="ctr-sh-l ctr-sh-origx" hidden><span class="small" data-sh="origx"></span><button class="linkbtn small" type="button" data-sl="origx">${F('Retirer')}</button></div>
      <div class="ctr-sh-l ctr-sh-compte"><button class="linkbtn small" type="button" data-sl="compte">${F('Créer un compte pour suivre les avis')}</button></div>
      ${!deja && window.CallItSalles ? `<button class="ctr-sh-l ctr-sh-gr" type="button" data-sl="salles"><b>${tr('Soumettre aux Graders')}</b><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>` : ''}
    </div>
    <div class="btns ctr-sh-pied"><button class="btn" type="button" data-sl="lien">${tr('Partager le lien')}</button><button class="btn primary" type="button" data-sl="go">${icon('share', 16)} ${tr('Partager l’image')}</button></div></form>`;
  const el = q => d.querySelector(q);
  // attente : le lien ou l'image se prépare ; sans lien une fois prêt = pas de réseau, on partage l'image seule
  const maj = (attente, garde) => {
    const im = el('.ctr-sh-img'), i = im.querySelector('img:last-of-type');
    if (url && (!i || i.dataset.u !== url)) {
      // La nouvelle image apparaît par-dessus l'ancienne, qui reste entière dessous : rien ne clignote (22/12/2026)
      const n = new Image(); n.alt = ''; n.dataset.u = url; n.src = url; im.querySelectorAll('.ctr-sh-vide').forEach(x => x.remove());
      im.dataset.u = url; n.decode().catch(() => {}).then(() => { if (!im.isConnected || im.dataset.u !== url) return; im.append(n);
        const fin = () => im.querySelectorAll('img').forEach(x => { if (x !== n && n.isConnected && im.dataset.u === n.dataset.u) x.remove(); });
        if (!i || calmMotion() || !n.animate) fin(); else n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }).finished.then(fin, fin); });
    } else if (!url && !i) im.innerHTML = `<div class="ctr-sh-vide small">${tr('Préparation de l’image…')}</div>`;
    d.querySelectorAll('[data-shl]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.shl === lang)));
    el('[data-sh="url"]').textContent = link ? link.url.replace('https://', '') : attente ? 'callitcards.com/…' : F('Pas de lien sans connexion');
    el('[data-sh="duree"]').textContent = !link && !attente ? F('L’image peut quand même être partagée.') : link && link.garde ? F('Gardé dans « Mes analyses »') : deja && deja.exp ? F('jusqu’au {0}', mesaDate(deja.exp)).replace(/^./, x => x.toUpperCase()) : F('En ligne 7 jours');
    el('[data-sl="copier"]').disabled = el('[data-sl="lien"]').disabled = !link;
    if (!garde) el('[data-sl="go"]').disabled = !blob;
    el('.ctr-sh-avis').hidden = !!deja || (!link && !attente);
    if (el('.ctr-sh-orig')) el('.ctr-sh-orig').hidden = !link && !attente;
    el('.ctr-sh-compte').hidden = !!deja || !!me || S.avisPub === false || (!link && !attente);
    // Photo originale restée sur d'autres liens (un partage d'avant, l'appli fermée entre-temps) : on le dit, et on peut la retirer
    const ox = deja ? 0 : [...ctrOrigListe().values()].filter(l => lienVivant(l) && l.orig !== false && (!link || l.code !== link.code)).length;
    el('.ctr-sh-origx').hidden = !ox; el('[data-sh="origx"]').textContent = ox > 1 ? F('Ta photo originale est aussi sur {0} autres liens.', ox) : F('Ta photo originale est aussi sur un autre lien.');
  };
  // Photo originale : la case part toujours décochée, sauf si ce lien montre déjà la photo
  let origTouche = false;
  const origRate = () => { toast(F('Envoi impossible, réessaie.')); };
  const origMaj = () => { const c = el('[data-sl="orig"]'); if (!c || !link) return; if (!origTouche && link.orig) c.checked = true; if (c.checked) ctrOrigEnvoyer(link, origs).then(ok => { if (!ok) origRate(); }); };
  const pretes = new Map(); // images déjà faites pour ce lien, par langue : revenir à une langue est immédiat
  const make = async () => {
    const t = ++tok, langue = lang; blob = null;
    // Même lien, autre langue : l'image se refait en un instant, les boutons ne passent pas par « indisponible »
    if (!link) { pretes.clear(); maj(true); } else maj(false, true);
    if (!me && hadSession()) await supa().catch(() => null);
    if (t !== tok || !d.open) return;
    if (!link) { const l = await ctrLink(rr, rv, langue); if (t !== tok || !d.open) return; link = l; maj(true); origMaj(); }
    const enLigne = f => fetch(`${SHARE_API}/a/${link.code}${f}.jpg?f=1`).then(r => r.ok ? r.blob() : null).catch(() => null);
    const bl = pretes.get(langue) || (deja ? await enLigne('-' + langue) || await enLigne('') : await ctrShareImage(langue, rr, rv, link).catch(() => null));
    if (t !== tok || !d.open) return;
    if (!bl) { maj(false); toast(tr('Image illisible ou trop lourde')); return; }
    pretes.set(langue, bl); const avant = url; blob = bl; url = URL.createObjectURL(bl); maj(false); if (avant) setTimeout(() => URL.revokeObjectURL(avant), 1500);
    if (!deja) { ctrLinkImage(link, bl, langue, rr, rv); ctrLinkFaces(link); }
  };
  d.addEventListener('click', async e => {
    if (e.target === d) { d.close(); return; } // toucher le fond ferme
    const lg = e.target.closest('[data-shl]'); if (lg) { if (lg.dataset.shl !== lang) { lang = lg.dataset.shl; S.shareLang = lang; saveS(); make(); } return; }
    const b = e.target.closest('[data-sl]'); if (!b) return;
    // « Salles » (social.js) : la publication avec recto, verso et note, et la question « À grader ? »
    if (b.dataset.sl === 'compte') { demandeCompte({ pour: F('Pour suivre les avis sur tes analyses.'), apres: () => maj(!link && !blob) }); return; }
    if (b.dataset.sl === 'pub') { S.avisPub = b.checked; saveS(); if (!link) { make(); return; }
      b.disabled = true; const ok = await ctrLinkPub(link, b.checked); if (!d.isConnected) return; b.disabled = false; // même lien, même image (02/01/2027)
      if (!ok) { b.checked = !b.checked; S.avisPub = b.checked; saveS(); toast(F('Envoi impossible, réessaie.')); } maj(!blob, true); return; }
    if (b.dataset.sl === 'orig') { origTouche = true; if (b.checked) origMaj(); else ctrOrigRetirer(link && link.code).then(ok => { if (!ok) { b.checked = true; origRate(); } }); return; }
    if (b.dataset.sl === 'origx') { b.disabled = true; const moi = link && link.code, autres = [...ctrOrigListe().values()].filter(l => l.code !== moi).map(l => l.code); let ok = true;
      for (const c of autres) ok = await ctrOrigRetirer(c) && ok;
      b.disabled = false; if (d.isConnected) maj(!link && !blob); toast(F(ok ? 'Photo originale retirée' : 'Envoi impossible, réessaie.')); return; }
    if (b.dataset.sl === 'salles') { d.close(); window.CallItSalles.depuisAnalyse(); return; }
    // Le lien seul (beaucoup d'applis gardent l'image et jettent le texte quand on partage les deux) : menu de partage, sinon copié
    // Le même lien que sur l'image : le code d'invitation du membre est rangé avec l'analyse (ctrLink), plus dans l'adresse
    const lienP = link && link.url;
    // 21/12/2026 (« on peut pas avoir le lien déjà écrit et juste le copier avec la petite touche à côté ? »)
    if (b.dataset.sl === 'copier') { if (!link) return; try { await navigator.clipboard.writeText(lienP); copieFaite(b); if (window.CallItEtape) CallItEtape('partage/analyse/lien-copie'); } catch (er) { prompt('', lienP); } return; }
    if (b.dataset.sl === 'lien') { if (!link) return; try { if (navigator.share) { window.__ciPartage = 'lien'; await navigator.share({ url: lienP }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(lienP); toast(tr('Lien copié')); if (window.CallItEtape) CallItEtape('partage/analyse/lien-copie'); } catch (er) { prompt('', lienP); } return; }
    if (b.dataset.sl !== 'go' || !blob) return;
    const D = await shareDict(lang), file = new File([blob], 'callit-centrage.jpg', { type: 'image/jpeg' });
    const dit = (deja ? !deja.seul : ctrIaFaces().length) ? 'Mon analyse avec CallIt!' : 'Mon centrage mesuré avec CallIt!'; // 02/01/2027
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { window.__ciPartage = 'image'; await navigator.share({ files: [file], text: (D[dit] || dit) + ' · ' + (link ? lienP : 'https://callitcards.com') }); return; }
    } catch (er) { if (er && er.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = url; a.download = 'callit-centrage.jpg'; document.body.appendChild(a); a.click(); a.remove();
    if (window.CallItEtape) CallItEtape('partage/analyse/image-enregistree');
  });
  d.addEventListener('close', () => { tok++; if (url) setTimeout(() => URL.revokeObjectURL(url), 4000); d.remove(); });
  // Retour du navigateur (ou changement d'écran) : la fenêtre ne reste pas par-dessus la page suivante
  const quitte = () => { if (d.open) d.close(); }; addEventListener('hashchange', quitte); d.addEventListener('close', () => removeEventListener('hashchange', quitte), { once: true });
  d.tabIndex = -1; document.body.appendChild(d); d.showModal(); d.focus({ preventScroll: true }); make();
}
// Logo d'un set pour l'image partagée, ou null. Jamais un logo anglais quand le set a son nom dans la langue de l'image : le nom est alors écrit.
// Adresse à part (?c) pour que le navigateur ne rende pas sa copie sans autorisation, qui bloquerait l'image
const ctrLogoSet = async (st, lang) => {
  const pareil = lang === 'en' || !st.name[lang] || st.name[lang] === st.name.en;
  for (const u of setLogoAdresses(st, lang).filter(u => pareil || u.includes(`.net/${lang}/`))) { const im = await Promise.race([new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i.naturalWidth ? i : null); i.onerror = () => ok(null); i.src = u + '?c'; }), new Promise(ok => setTimeout(() => ok(null), 4000))]); if (im) return im; }
  return null;
};
async function ctrShareImage(lang, rr, rv, link) {
  // Centrage seul, sans analyse : son image à lui (centrage-image.js, 29/12/2026)
  if (window.ctrImageCentrage && !ctrIaFaces().length) return ctrImageCentrage(lang, rr, rv, link);
  const D = await shareDict(lang), T = (k, ...a) => (D[k] || k).replace(/\{(\d)\}/g, (m, i) => a[+i] == null ? '' : a[+i]);
  const faces = [['recto', rr], ['verso', rv]].filter(f => f[1]);
  const src = k => k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {};
  const pics = await Promise.all(faces.map(([k]) => { const f = src(k); return new Promise(ok => { const i = new Image(); i.onload = () => ok({ i, L: f.L, img: f.img }); i.onerror = () => ok(null); i.src = f.img; }); }));
  if (pics.some(x => !x)) return null;
  try { await document.fonts.ready; } catch (e) {}
  const W = 1080, H = 1350, P = 56, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), ink = '#16161a', muted = '#6b6b64', green = '#0a7a44', amber = '#b86e00', brick = '#b4472f', serif = 'Fraunces, Georgia, serif', sans = 'Fraunces, system-ui, sans-serif';
  const rr2 = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  const fit = (t, max) => { t = String(t || ''); if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
  g.fillStyle = '#ebebe8'; g.fillRect(0, 0, W, H);

  // En-tête : logo à gauche, carte au centre, lien à droite
  const ico = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'icons/icon-192.png'; });
  if (ico) { g.save(); g.beginPath(); g.roundRect(P, 51, 44, 44, 10); g.clip(); g.drawImage(ico, P, 51, 44, 44); g.restore(); }
  g.font = `700 40px ${serif}`; g.textAlign = 'left'; g.fillStyle = ink; const lx = P + (ico ? 54 : 0); g.fillText('Call', lx, 88); g.fillStyle = green; g.fillText('It!', lx + g.measureText('Call').width, 88);
  // Centrage seul (aucune face analysée) : le lien n'annonce pas une « Analyse complète » (21/12/2026)
  const l1 = link ? T(ctrIaFaces().length ? 'Analyse complète' : 'Détail du centrage') : T('Analyse ta carte'), l2 = link ? link.url.replace('https://', '') : 'callitcards.com';
  g.font = `700 20px ${sans}`; const w1 = g.measureText(l1).width; g.font = `600 21px ${sans}`; const w2 = g.measureText(l2).width;
  const bw = Math.max(w1, w2) + 32, bx = W - P - bw, by = 42;
  g.lineWidth = 2; g.strokeStyle = green; rr2(bx, by, bw, 70, 14); g.stroke();
  g.textAlign = 'right'; g.fillStyle = green; g.font = `700 20px ${sans}`; g.fillText(l1, bx + bw - 16, by + 30); g.fillStyle = ink; g.font = `600 21px ${sans}`; g.fillText(l2, bx + bw - 16, by + 57);
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null;
  const nm = c ? nomPartage(c, lang) : sc ? sc.name || '' : '';
  const info = c ? [setPartage(c.set, lang), numLabel(c), CTR.first && (c.f & 2) ? T('1re édition') : '', ctrRev(c) ? T('Reverse') : '', CTR.lang && !langFlag(CTR.lang) ? T((LANG[CTR.lang] || {}).name || CTR.lang) : ''].filter(Boolean).join(' · ') : sc ? sc.sub || '' : '';
  const cw = 2 * (W / 2 - Math.max(bx > W / 2 ? W - bx : 0, lx + 140) - 16);
  g.textAlign = 'center'; g.fillStyle = ink;
  // La langue de la carte : son drapeau, plus son nom (01/01/2027 : « italien je mettrais le drapeau »)
  const drap = c && info && langFlag(CTR.lang) ? await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'data:image/svg+xml,' + encodeURIComponent(langFlag(CTR.lang).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60" ')); }) : null;
  // Le logo du set à gauche du nom, le numéro centré sous le nom (01/01/2027, son choix parmi trois) ; sans logo, le nom du set est écrit
  const logoS = c && nm ? await ctrLogoSet(c.set, lang) : null;
  const dessus = (t, x, y) => { g.fillText(t, x, y); if (drap) { const fx = x + g.measureText(t).width / 2 + 10; g.save(); rr2(fx, y - 15, 24, 16, 3); g.clip(); g.drawImage(drap, fx, y - 15, 24, 16); g.restore(); } };
  if (logoS) {
    g.font = `700 40px ${serif}`; const G = lx + g.measureText('CallIt!').width + 28, D = bx - 28, rap = logoS.naturalWidth / logoS.naturalHeight, lw = Math.min(150, 66 * rap), lh = lw / rap, tw = D - G - lw - 16;
    const num = [numLabel(c), CTR.first && (c.f & 2) ? T('1re édition') : '', ctrRev(c) ? T('Reverse') : ''].filter(Boolean).join(' · '), d = drap ? 34 : 0;
    let f = 38; do g.font = `700 ${f}px ${serif}`; while (g.measureText(nm).width > tw && --f >= 20);
    const n = fit(nm, tw), nw = g.measureText(n).width; g.font = `500 20px ${sans}`; const bloc = Math.max(nw, g.measureText(num).width + d), x = G + (D - G - lw - 16 - bloc) / 2, mx = x + lw + 16 + bloc / 2;
    g.drawImage(logoS, x, 77 - lh / 2, lw, lh); g.fillStyle = muted; dessus(num, mx - d / 2, 112); g.fillStyle = ink; g.font = `700 ${Math.max(f, 20)}px ${serif}`; g.fillText(n, mx, 82);
  } else {
    if (nm) { g.font = `700 38px ${serif}`; g.fillText(fit(nm, cw), W / 2, info ? 82 : 92); }
    if (info) { const d = drap ? 34 : 0; g.fillStyle = muted; g.font = `500 20px ${sans}`; dessus(fit(info, cw - d), W / 2 - d / 2, nm ? 112 : 92); }
  }
  if (!nm && !info) { g.font = `700 38px ${serif}`; g.fillText(fit(T('Centrage mesuré'), cw), W / 2, 92); }

  // Recto et verso, avec les traits en pointillés et les mesures colorées selon les seuils
  // Derrière les cartes, la nébuleuse de l'Analyse à leurs couleurs (demande du 23/12/2026) ; sans WebGL, le fond uni
  const f0 = pics[0], neb = window.CallItAttente && CallItAttente.nebImage ? await CallItAttente.nebImage(W - 2 * P, 594, f0.img, f0.L) : null;
  if (neb) { g.save(); rr2(P, 130, W - 2 * P, 594, 18); g.clip(); g.drawImage(neb, P, 130); g.restore(); }
  const top = 146, slotW = 396, slotH = 561, gap = 24, x0 = (W - (faces.length * slotW + (faces.length - 1) * gap)) / 2;
  const colOf = (k, w) => k === 'recto' ? (w <= 50 ? 'pill' : w <= 55 ? green : w <= 60 ? amber : brick) : (w <= 55 ? 'pill' : w <= 75 ? green : w <= 90 ? amber : brick);
  const geo = [];
  faces.forEach(([k, r], n) => {
    const { i, L } = pics[n], nw = i.naturalWidth, nh = i.naturalHeight;
    const cx0 = L[0] / 100 * nw, cx1 = L[3] / 100 * nw, cy0 = L[4] / 100 * nh, cy1 = L[7] / 100 * nh, m = (cx1 - cx0) * 0.026;
    const sx0 = Math.max(0, cx0 - m), sx1 = Math.min(nw, cx1 + m), sy0 = Math.max(0, cy0 - m), sy1 = Math.min(nh, cy1 + m);
    const k2 = Math.min(slotW / (sx1 - sx0), slotH / (sy1 - sy0)), dw = (sx1 - sx0) * k2, dh = (sy1 - sy0) * k2;
    const left = x0 + n * (slotW + gap), dx = left + (slotW - dw) / 2, dy = top + (slotH - dh) / 2;
    geo[n] = { i, nw, nh, sx0, sy0, k2, dx, dy, dw, dh };
    g.save(); g.shadowColor = 'rgba(20,20,10,.45)'; g.shadowBlur = 36; g.shadowOffsetY = 18; g.fillStyle = '#ebebe8'; rr2(dx, dy, dw, dh, 12); g.fill(); g.restore();
    g.save(); rr2(dx, dy, dw, dh, 12); g.clip(); g.drawImage(i, sx0, sy0, sx1 - sx0, sy1 - sy0, dx, dy, dw, dh);
    // Ce qui sort de la carte (fond, doigt, pochette, au-delà des traits bleus) est estompé dans la couleur de l'image
    // (demande du 29/11/2026) : l'œil va sur la carte, et on voit quand même que les bords ont été trouvés.
    { const bx0 = dx + (cx0 - sx0) * k2, bx1 = dx + (cx1 - sx0) * k2, by0 = dy + (cy0 - sy0) * k2, by1 = dy + (cy1 - sy0) * k2, rc = (bx1 - bx0) * 0.045;
      g.save(); g.beginPath(); g.rect(dx, dy, dw, dh); g.roundRect ? g.roundRect(bx0, by0, bx1 - bx0, by1 - by0, rc) : g.rect(bx0, by0, bx1 - bx0, by1 - by0);
      g.fillStyle = neb ? 'rgba(12,11,20,.78)' : 'rgba(235,235,232,.82)'; g.fill('evenodd'); g.restore(); }
    g.lineWidth = 2; g.setLineDash([7, 5]);
    L.forEach((v, j) => {
      g.strokeStyle = [0, 3, 4, 7].includes(j) ? '#6fb0ff' : '#47e08f'; g.beginPath();
      if (j < 4) { const x = dx + (v / 100 * nw - sx0) * k2; g.moveTo(x, dy); g.lineTo(x, dy + dh); } else { const y = dy + (v / 100 * nh - sy0) * k2; g.moveTo(dx, y); g.lineTo(dx + dw, y); }
      g.stroke();
    });
    g.restore();
    // Photo redressée toute seule par l'appli (coins trouvés, redresse.js → CTR.redr) : 4 équerres autour de la photo et une
    // mention verticale sur le côté extérieur (demande du 29/11/2026). Calée à la main : rien n'est écrit.
    if ((CTR.redr || {})[pics[n].img] === 'auto') {
      const e = 9, a = 22; g.save(); g.strokeStyle = neb ? '#6fe0a5' : green; g.lineWidth = 2.5; g.lineCap = 'round';
      [[dx - e, dy - e, 1, 1], [dx + dw + e, dy - e, -1, 1], [dx + dw + e, dy + dh + e, -1, -1], [dx - e, dy + dh + e, 1, -1]].forEach(([x, y, sx, sy]) => { g.beginPath(); g.moveTo(x, y + sy * a); g.lineTo(x, y); g.lineTo(x + sx * a, y); g.stroke(); });
      const gauche = n === 0, tx = gauche ? dx - e - 22 : dx + dw + e + 22, t = T('Photo redressée automatiquement');
      g.translate(tx, dy + dh / 2); g.rotate(gauche ? -Math.PI / 2 : Math.PI / 2); g.font = `500 17px ${sans}`; g.fillStyle = neb ? 'rgba(255,255,255,.86)' : muted; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(fit(t, dh - 2 * a - 20), 0, 0); g.restore();
    }
    // « Recto  ↔ 49/51  ↕ 56/44 » : 16 px sous le bloc des photos (30/12/2026 : « un peu proche du bloc »)
    let x = left + 2; const y = top + slotH + 57; g.textAlign = 'left';
    g.fillStyle = ink; g.font = `700 25px ${serif}`; const lab = T(k === 'recto' ? 'Avant' : 'Arrière'); g.fillText(lab, x, y); x += g.measureText(lab).width + 18;
    // Avant à 50/50 dans les deux sens : fond noir, comme sur l'image du centrage seul (01/01/2027) ; aucun mot, le centrage ne suffit pas pour un Black Label
    const noir = k === 'recto' && Math.max(r.lr, 100 - r.lr, r.tb, 100 - r.tb) <= 50;
    [['↔', r.lr], ['↕', r.tb]].forEach(([ar, v]) => {
      g.fillStyle = muted; g.font = `600 26px ${sans}`; g.fillText(ar, x, y); x += g.measureText(ar).width + 6;
      const t = `${v}/${100 - v}`, col = colOf(k, Math.max(v, 100 - v)); g.font = `700 23px ${sans}`; const tw = g.measureText(t).width;
      if (col === 'pill') { // le fond est posé autour des chiffres tels qu'ils sont dessinés, pas de leur ligne (01/01/2027 : « pas très bien centré »)
        const m = g.measureText(t), h0 = g.measureText('0').actualBoundingBoxAscent, tx = x + 6; g.fillStyle = noir ? '#141416' : green; rr2(tx - m.actualBoundingBoxLeft - 8, y - h0 / 2 - 16, m.actualBoundingBoxLeft + m.actualBoundingBoxRight + 16, 32, 8); g.fill(); g.fillStyle = '#fff'; g.fillText(t, tx, y); x += tw + 14; }
      else { g.fillStyle = col; g.fillText(t, x, y); x += tw; }
      x += 14;
    });
  });

  // Ce que disent les couleurs, à l'avant comme à l'arrière : trois points, sans chiffres ni phrase (01/01/2027 : « c'est très lourd ce texte en gris »)
  {
    const segs = [[green, 'PSA 10'], [amber, 'PSA 9'], [brick, T('PSA 8 ou moins')]], y = top + slotH + 90; g.font = `500 18px ${sans}`; g.textAlign = 'left';
    const larg = segs.map(x => g.measureText(x[1]).width + 16), ec = 28; let x = (W - larg.reduce((a, v) => a + v, ec * (segs.length - 1))) / 2;
    segs.forEach(([col, t], n) => { g.fillStyle = col; g.beginPath(); g.arc(x + 5, y - 6, 5, 0, 7); g.fill(); g.fillStyle = muted; g.fillText(t, x + 16, y); x += larg[n] + ec; });
  }

  /* Le compte rendu de l'écran (30/12/2026 : l'image avait gardé la présentation d'avant) : la note CallIt! et l'état, les quatre
     cases, puis les gros plans des défauts. Notes, mots et couleurs viennent de CallItAnnonceEtat, comme à l'écran, dans la langue de l'image. */
  const AE = CallItAnnonceEtat, ias = ctrIaFaces(), N = ctrNote(), partout = ias.some(x => x.j.raye_partout), faceZ = ctrFacesZ(ias);
  const TON = { ok: green, mid: amber, loss: brick, pv: muted }, virg = n => n.toLocaleString(lang);
  const n4 = Object.fromEntries(N.rows.map(x => [x[0], x[2]])), zs = Object.fromEntries(['coins', 'bords', 'surface'].map(k => [k, AE.zones(faceZ, k, lang, T)]));
  const nC0 = AE.finale({ centrage: n4.ctr, coins: n4.coins, bords: n4.bords, surface: n4.surface }), nC = nC0 == null ? null : Math.min(nC0, N.une ? CTR_UNE_FACE : 10);
  const ctrM = [['recto', rr], ['verso', rv]].filter(([, r]) => r).map(([face, r]) => ({ face, lr: r.lr, tb: r.tb, ec: r.ecard }));
  const cases = ['ctr', 'coins', 'bords', 'surface'].map(k => { const n = n4[k], l = zs[k] || [], lab = T({ ctr: 'Centrage', coins: 'Coins', bords: 'Bords', surface: 'Surface' }[k]);
    if (n == null) return { k, lab, n: null, ton: 'pv', mot: T(k !== 'ctr' ? 'À vérifier' : 'Non compté') };
    return { k, lab, n, ton: AE.teinte(n), mot: k === 'ctr' ? AE.centre(ctrM, T).mot : n >= 9 && !l.length && !(k === 'surface' && partout) ? T('Rien de visible') : AE.mot(k, n, l, partout, T) }; });
  /* Tous les défauts, avec les numéros de l'écran, sur la carte et en petites photos sous leur note (30/12/2026 : « y a écrit
     13 défauts et 4 visibles », puis « plein de petites photos avec tous les défauts » dans des colonnes plus grandes). */
  const montres = ['coins', 'bords', 'surface'].filter(k => n4[k] != null).flatMap(k => zs[k]).filter(z => pics.some(p => p.img === z.img)), nbZ = montres.length, suivi = montres.every(z => z.n != null);
  const badge = (x, y, n, rad) => { g.beginPath(); g.arc(x, y, rad, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.beginPath(); g.arc(x, y, rad - 3, 0, 7); g.fillStyle = brick; g.fill(); g.fillStyle = '#fff'; g.font = `700 ${Math.round(rad * 1.05)}px ${sans}`; g.textAlign = 'center'; g.fillText(String(n), x, y + rad * 0.37); };
  const marks = montres.map((z, i) => { const f = pics.findIndex(p => p.img === z.img), o = geo[f]; return { z, o, n: suivi ? z.n : i + 1, x: z.x / 100 * o.nw, y: z.y / 100 * o.nh, r: Math.max(4, z.t) / 100 * o.nw }; });
  /* Un défaut vu des deux côtés (01/01/2027 : « c'est écrit 2, 2, 3, 3 ») : un seul numéro, la photo de l'avant collée à celle de
     l'arrière. range : les défauts mis en rangées de 4 photos au plus, à la plus grande taille possible. */
  const ZL = (W - 2 * P - 224 - 36) / 3 - 24, ZH = (N.corr && N.corr.reel ? 1262 : 1283) - (top + slotH + 212) - 192, EC = 8, EP = 2;
  const range = (G, max) => { let best = null; for (let c = 1; c <= 4; c++) { const R = [[]]; let u = 0; G.forEach(x => { if (u && u + x.length > c) { R.push([]); u = 0; } R[R.length - 1].push(x); u += x.length; });
    if (R.length > max) continue; const v = Math.floor(Math.min(150, (ZH - (R.length - 1) * EC) / R.length, ...R.map(r => (ZL - (r.length - 1) * EC - r.reduce((q, x) => q + x.length - 1, 0) * EP) / r.reduce((q, x) => q + x.length, 0))));
    if (!best || v - 4 * R.length > best.v - 4 * best.R.length) best = { v, R }; } return best; };
  /* Carte très abîmée (30/12/2026 : « admettons 30 défauts ») : ce qui ne tient pas est compté dans une case « +N » ;
     la carte ne porte que les numéros montrés, sinon on ne la voit plus. Les « à vérifier » laissent leur place les premiers. */
  const LIG = nbZ > 16 ? 2 : 3, RANG = Object.fromEntries(['coins', 'bords', 'surface'].map(k => { const G = ctrParNum(marks.filter(m => m.z.k === k)); let r = range(G, LIG), plus = 0;
    if (!r) { // Un vrai défaut avant un « à vérifier », puis l'avant, l'arrière et les deux à tour de rôle
      const par = new Map(), rang = new Map(); G.forEach(x => { const c = x.every(m => m.z.type === 'doute') ? 200 : 0, cle = x.map(m => m.z.face).join() + c, i = par.get(cle) || 0; par.set(cle, i + 1); rang.set(x, c + i); });
      const vus = []; G.slice().sort((x, y) => rang.get(x) - rang.get(y)).every(x => { const l = [...vus, x].sort((p, q) => p[0].n - q[0].n), e = range([...l, [null]], LIG); if (e) { vus.push(x); r = e; } return !!e; }); plus = G.length - vus.length; }
    return [k, { ...r, plus, reste: plus ? G.find(x => !r.R.some(l => l.includes(x))) : null }]; }));
  const vusDe = Object.fromEntries(Object.entries(RANG).map(([k, r]) => [k, r.R.flat(2).filter(Boolean)]));
  Object.values(vusDe).flat().reverse().forEach(({ o, n, ...m }) => badge(Math.min(o.dx + o.dw - 16, Math.max(o.dx + 16, o.dx + (m.x - o.sx0) * o.k2)), Math.min(o.dy + o.dh - 16, Math.max(o.dy + 16, o.dy + (m.y - o.sy0) * o.k2)), n, nbZ > 6 ? 14 : 17));

  const bas = N.corr && N.corr.reel ? 1262 : 1283, h1 = 90, sy = top + slotH + 110, yk = sy + h1 + 12, h2 = bas - yk;
  const bloc = (x, y, w, h) => { g.fillStyle = '#ffffff'; rr2(x, y, w, h, 18); g.fill(); };
  /* La note CallIt! à gauche, l'état et le nombre de défauts au milieu, la valeur dans cet état à droite (30/12/2026 : « un peu vide »).
     La cote de partout, ajustée à l'état comme dans Ma collection, donc « estimée » (31/12/2026 : Cardmarket ne donne pas de prix par état) ; datée, car l'image reste. Prix gradé pas mis : ce sont des prix demandés. */
  const carteC = CTR.key && BYKEY.get(CTR.key), q0 = N.etat && ctrCote(carteC), enEtat = k => arrondi(q0.u * (OWN_COND_K[k] || 1));
  const cote = q0 ? '≈ ' + [...new Set([N.etat.k2, N.etat.k].map(k => ownMoney(enEtat(k))))].join(' – ') : '';
  const X2 = cote ? P + 344 : W / 2 + 12, X3 = cote ? P + 688 : W - P;
  bloc(P, sy, W - 2 * P, h1); g.textAlign = 'left';
  // Un état s'écrit avec sa pastille, comme à l'écran (etatsH) : « ● PL », « ● NM/● EX ». Sans x : la largeur seulement
  const etatL = e => [...new Set([e.k, e.k2])].flatMap((k, i) => [...(i ? ['/'] : []), { k }, k]);
  const suite = (l, fs, x, y) => l.reduce((q, s) => { if (!s.k) { if (x != null) g.fillText(s, q, y); return q + g.measureText(s).width; }
    if (x != null) { const c = g.fillStyle; g.fillStyle = COND_COL[s.k]; g.beginPath(); g.arc(q + fs * .3, y - fs * .35, fs * .3, 0, 7); g.fill(); g.fillStyle = c; } return q + fs * .88; }, x || 0) - (x || 0);
  { let x = P + 28; const G = N.hi, cm = sy + h1 / 2;
    g.fillStyle = ink; g.font = `700 72px ${serif}`; const tn = virg(nC == null ? G : nC); g.fillText(tn, x, cm + 25); x += g.measureText(tn).width + 20;
    const [av, ap] = T('Note {0}', '\u0001').split('\u0001'); let xx = x; g.font = `700 26px ${sans}`;
    if (nC == null) g.fillText('PSA', xx, cm - 6); else { g.fillText(av, xx, cm - 6); xx += g.measureText(av).width; g.font = `700 27px ${serif}`; g.fillText('Call', xx, cm - 6); xx += g.measureText('Call').width; g.fillStyle = green; g.fillText('It!', xx, cm - 6); if (ap) { xx += g.measureText('It!').width; g.fillStyle = ink; g.font = `700 26px ${sans}`; g.fillText(ap, xx, cm - 6); } }
    g.fillStyle = muted; { const tm = N.bl ? T('Black Label possible chez Beckett (BGS)') : T('PSA {0} au mieux', G); let fs = 22; do g.font = `500 ${fs}px ${sans}`; while (g.measureText(tm).width > X2 - 12 - x && fs-- > 17); g.fillText(fit(tm, X2 - 12 - x), x, cm + 26); }
    const nbD = suivi ? new Set(montres.map(z => z.n)).size : nbZ; let sous = [nbD > 1 ? T('{0} défauts', nbD) : '', N.une ? T('une seule face vue') : ''].filter(Boolean).join(' · '); const xd = X2 + 24, wd = X3 - 16 - xd; g.fillStyle = '#e6e6e2'; g.fillRect(X2, sy + 22, 1, h1 - 44); if (cote) g.fillRect(X3, sy + 22, 1, h1 - 44);
    if (N.etat) { const e = N.etat, col = ['MT', 'NM'].includes(e.k2) ? green : ['EX', 'GD'].includes(e.k2) ? amber : brick; const deux = e.k !== e.k2; let y = sous || deux ? cm - 6 : cm + 8, q = xd;
      g.fillStyle = muted; g.font = `500 22px ${sans}`; g.fillText(T('État'), q, y); q += g.measureText(T('État')).width + 10;
      g.fillStyle = col; g.font = `700 26px ${serif}`; q += suite(etatL(e), 26, q, y) + 10; g.fillStyle = ink; let ne = ctrEtatNom(e, lang, T), fs = 22; const tient = (t, l) => { fs = 22; do g.font = `600 ${fs}px ${sans}`; while (g.measureText(t).width > l && fs-- > 17); return fs >= 17; }, l1 = xd + wd - q;
      // Trop long (« Quasi nuova (Near Mint) ») : le code dit déjà l'état en anglais. Entre deux états, les noms passent dessous, s'ils tiennent avec les défauts
      if (!deux && !tient(ne, l1)) ne = ne.replace(/ \([^)]*\)$/, '');
      if (!deux) { tient(ne, l1); g.fillText(fit(ne, l1), q, y); }
      else { const bas2 = [ne, sous].filter(Boolean).join(' · '); if (tient(bas2, wd)) sous = bas2; else if (!sous) sous = ne; } }
    if (sous) { let fs = 22; do g.font = `500 ${fs}px ${sans}`; while (g.measureText(sous).width > wd && fs-- > 16); g.fillStyle = muted; g.fillText(fit(sous, wd), xd, cm + 26); }
    if (cote) { const xc = X3 + 24, wc = W - P - 20 - xc; let y = cm - 6, q = xc; g.fillStyle = muted; g.font = `500 22px ${sans}`; g.fillText(T('Estimée'), q, y); q += g.measureText(T('Estimée')).width + 10;
      g.fillStyle = ink; let fs = 26; do g.font = `700 ${fs}px ${serif}`; while (g.measureText(cote).width > xc + wc - q && fs-- > 16); g.fillText(cote, q, y);
      const [av, ap] = T('en état {0}, le {1}', '\u0001', new Date().toLocaleDateString(lang, { day: '2-digit', month: '2-digit', year: '2-digit' })).split('\u0001'), quand = [av, ...etatL(N.etat), ap]; fs = 22; do g.font = `500 ${fs}px ${sans}`; while (suite(quand, fs) > wc && fs-- > 16); g.fillStyle = muted; suite(quand, fs, xc, cm + 26); }
  }
  const css = getComputedStyle(document.documentElement), coul = z => css.getPropertyValue((z.face === 'verso' ? '--dos-' : '--def-') + z.type).trim() || '#fff';
  // Un petit picto par type de défaut (30/12/2026 : « un petit picto qui indique mieux les pb »)
  const pictoDef = (ty, x, y, r) => { g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = '#16161a'; g.fill(); g.scale(r / 12, r / 12); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 2; g.lineCap = g.lineJoin = 'round';
    if (ty === 'usure') [[-3.5, -2.5, 2.2], [3, -3.500, 1.6], [1, 3, 2.6], [-4.500, 4, 1.3]].forEach(([a, b, c]) => { g.beginPath(); g.arc(a, b, c, 0, 7); g.fill(); });
    else if (ty === 'doute') { g.font = `700 16px ${sans}`; g.textAlign = 'center'; g.fillText('?', 0, 5.8); }
    else if (ty === 'tache') { g.beginPath(); g.arc(0, 1.5, 4.5, 0, 7); g.moveTo(-4, 0); g.lineTo(0, -6.5); g.lineTo(4, 0); g.fill(); }
    else g.stroke(new Path2D({ ray: 'M-5 4L3-6M-1 6L6-2', pli: 'M-6 3L-2-3L2 3L6-3', degat: 'M0-6V1M0 5V5.1' }[ty]));
    g.restore(); };
  // Les quatre colonnes : la note, le mot, puis les défauts en petites photos ; celle du centrage, plus étroite, dessine les deux faces
  { const ec = 12, w0 = 224, w3 = (W - 2 * P - w0 - 3 * ec) / 3, yv = yk + 148, hv = h2 - 148 - 14; let x = P;
    cases.forEach(c => { const w = c.k === 'ctr' ? w0 : w3, cx = x + w / 2; bloc(x, yk, w, h2);
      g.font = `600 22px ${sans}`; const wl = g.measureText(c.lab).width, x0 = cx - (wl + 34) / 2; ctrPictoDraw(g, c.k, x0, yk + 13, 26, ink); g.textAlign = 'left'; g.fillStyle = ink; g.fillText(c.lab, x0 + 34, yk + 34);
      g.textAlign = 'center'; g.fillStyle = TON[c.ton]; g.font = `700 54px ${serif}`; g.fillText(c.n == null ? '–' : virg(c.n), cx, yk + 90);
      let fs = 21; do g.font = `600 ${fs}px ${sans}`; while (g.measureText(c.mot).width > w - 24 && fs-- > 16); g.fillText(fit(c.mot, w - 24), cx, yk + 122);
      const l = marks.filter(m => m.z.k === c.k);
      if (c.k === 'ctr' && ctrM.length) { /* Une petite carte par face, la part de chaque bord écrite à sa place (31/12/2026 : les flèches et le « = »
          ne se comprenaient pas, « on comprend pas que c'est haut bas et droite gauche »). Le côté le plus large est épais et coloré selon les seuils.
          Dessin seulement : l'épaisseur ne suit pas la mesure. */
        const nb = ctrM.length, pas = (w - 12) / nb, hc = nb > 1 ? 64 : 84, wc = Math.round(hc * 63 / 88), b = Math.round(yv + 20 + (hv - 20 - hc) / 2), f = 4, F2 = 10;
        ctrM.forEach((m, q) => { const xm = x + 6 + pas * (q + .5), a = Math.round(xm - wc / 2);
          g.textAlign = 'center'; g.fillStyle = ink; let ff = 18; do g.font = `600 ${ff}px ${sans}`; while (g.measureText(T(m.face === 'recto' ? 'Avant' : 'Arrière')).width > pas - 6 && ff-- > 14); g.fillText(T(m.face === 'recto' ? 'Avant' : 'Arrière'), xm, b - 42);
          // e-Card : le haut se compare à la droite, la gauche au bas
          const V = m.ec ? { h: m.lr, d: 100 - m.lr, g: m.tb, b: 100 - m.tb } : { g: m.lr, d: 100 - m.lr, h: m.tb, b: 100 - m.tb }, ep = k => V[k] > 50 ? F2 : f;
          const ton = v => { const cl = colOf(m.face, Math.max(v, 100 - v)); return cl === 'pill' ? green : cl; };
          g.save(); rr2(a, b, wc, hc, 5); g.fillStyle = '#e6e6e2'; g.fill(); g.clip();
          Object.entries({ g: [a, b, F2, hc], d: [a + wc - F2, b, F2, hc], h: [a, b, wc, F2], b: [a, b + hc - F2, wc, F2] }).forEach(([k, r]) => { if (V[k] > 50) { g.fillStyle = ton(V[k]); g.fillRect(...r); } });
          g.restore(); g.fillStyle = '#ffffff'; rr2(a + ep('g'), b + ep('h'), wc - ep('g') - ep('d'), hc - ep('h') - ep('b'), 2); g.fill();
          g.strokeStyle = ink; g.lineWidth = 2; rr2(a, b, wc, hc, 5); g.stroke();
          const police = k => { g.fillStyle = V[k] >= 50 ? ton(V[k]) : muted; g.font = `${V[k] >= 50 ? 700 : 500} 17px ${sans}`; };
          g.textAlign = 'right'; police('g'); g.fillText(String(V.g), a - 4, b + hc / 2 + 6); g.textAlign = 'left'; police('d'); g.fillText(String(V.d), a + wc + 4, b + hc / 2 + 6);
          g.textAlign = 'center'; police('h'); g.fillText(String(V.h), xm, b - 8); police('b'); g.fillText(String(V.b), xm, b + hc + 20); });
      } else if (l.length) {
        const { v, R, plus, reste } = RANG[c.k], vus = vusDe[c.k];
        const photo = (m, a, b) => { const z = m.z, half = m.r * (z.cas ? 1 : .72), ty = ctrTypeDef(z), mx = a + v / 2, my = b + v / 2;
          g.save(); g.beginPath(); g.rect(a, b, v, v); g.clip(); g.fillStyle = '#2a2a2e'; g.fillRect(a, b, v, v); g.imageSmoothingQuality = 'high'; g.drawImage(m.o.i, m.x - half, m.y - half, half * 2, half * 2, a, b, v, v);
          // Le défaut entouré comme à l'écran (ctrRond) : cercle, ou ovale le long du bord, de la couleur de son type
          if (ty) { const h = z.large && ctrLong(z), trace = () => { g.beginPath(); if (h) { const p = v * (h === 'v' ? .52 : .84), q = v * (h === 'v' ? .84 : .52); g.roundRect ? g.roundRect(mx - p / 2, my - q / 2, p, q, Math.min(p, q) / 2) : g.rect(mx - p / 2, my - q / 2, p, q); } else g.arc(mx, my, v * (z.cas ? .4 : .34), 0, 7); };
            trace(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 4.5; g.stroke(); trace(); g.strokeStyle = coul(z); g.lineWidth = 2.5; g.stroke(); }
          g.restore(); };
        R.forEach((r, y) => { const larg = r.reduce((q, x) => q + x.length * v + (x.length - 1) * EP, 0) + (r.length - 1) * EC, b = yv + y * (v + EC); let a = cx - larg / 2;
          r.forEach(x => { const lx = x.length * v + (x.length - 1) * EP; g.save(); rr2(a, b, lx, v, 8); g.clip();
            if (x[0]) x.forEach((m, i) => photo(m, a + i * (v + EP), b));
            else { const m = reste[0], half = m.r * .72; g.drawImage(m.o.i, m.x - half, m.y - half, half * 2, half * 2, a, b, v, v); g.fillStyle = 'rgba(16,16,20,.6)'; g.fillRect(a, b, v, v); } // le défaut suivant, assombri, avec le nombre qui reste
            g.restore();
            if (x[0]) { badge(a + 8, b + 8, x[0].n, 13); x.forEach((m, i) => { const ty = ctrTypeDef(m.z); if (ty && !(x[i + 1] && ctrTypeDef(x[i + 1].z) === ty)) pictoDef(ty, a + (i + 1) * v + i * EP - 12, b + v - 12, 11); }); } // même défaut des deux côtés : un seul picto
            else { g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = `700 24px ${sans}`; g.fillText('+' + plus, a + v / 2, b + v / 2 + 9); }
            a += lx + EC; }); });
        // Sous les photos : ce que veut dire chaque picto
        const tys = [...new Set(vus.map(m => ctrTypeDef(m.z)).filter(Boolean))].slice(0, 3).map(t => [t, T(CTR_TYPES_DEF[t])]); let ft = 17; const larg = () => { g.font = `500 ${ft}px ${sans}`; return tys.reduce((a, [, t]) => a + 24 + g.measureText(t).width + 12, -12); };
        while (larg() > w - 24 && (ft > 14 || tys.length > 1)) { if (ft > 14) ft--; else tys.pop(); } let q = cx - larg() / 2; const yl = yk + h2 - 14; g.textAlign = 'left';
        tys.forEach(([t, d]) => { pictoDef(t, q + 9, yl - 6, 9); g.textAlign = 'left'; g.font = `500 ${ft}px ${sans}`; g.fillStyle = muted; g.fillText(d, q + 24, yl); q += 24 + g.measureText(d).width + 12; });
      } else if (c.k !== 'ctr') ctrPictoDraw(g, c.k, cx - 45, yv + hv / 2 - 52, 90, '#dededa');
      x += w + ec; }); }
  const by2 = bas - 74, bh = 74; // le bas des blocs, pour la mention

  // Mention du bas
  g.textAlign = 'center'; g.fillStyle = muted; g.font = `500 19px ${sans}`;
  // Corrigée par le propriétaire (defauts.js) : toujours dit, avec la note de l'appli (règle : jamais une correction présentée comme le résultat de l'appli)
  const NC0 = ctrNote().corr, NC = NC0 && NC0.reel ? NC0 : null;
  const fine = [CTR.type === 'full' && rr ? T('Carte sans bordure : simple indication.') : '', rr && window.CallItOr && CallItOr.deduit() ? T(CallItOr.deduit()) : '', !rv ? T('L’arrière n’est pas mesuré.') : !rr ? T('L’avant n’est pas mesuré.') : '', T('Avis sur photo, à 1 ou 2 points près.'), ias.length ? T('Pré-analyse approximative générée par IA.') : ''].filter(Boolean).join(' ');
  const yf = Math.min(H - 26, by2 + bh + (NC ? 72 : 44));
  if (NC) { g.font = `600 20px ${sans}`; g.fillStyle = amber; g.fillText(fit('✎ ' + T('Corrigée par le propriétaire, note de l’appli : {0}', NC.lo < NC.hi ? `${NC.hi} (${T('plutôt {0} à {1}', NC.lo, NC.hi)})` : NC.hi), W - 2 * P), W / 2, yf - 30); g.font = `500 19px ${sans}`; g.fillStyle = muted; }
  g.fillText(fit(fine, W - 2 * P), W / 2, yf);
  return await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .9));
}
// Petits pictos noirs devant chaque critère (dessin des maquettes v13 à v25)
function ctrPictoDraw(g, k, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s / 24, s / 24); g.strokeStyle = col; g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  const rr = (a, b, w, h, r, dash) => { g.setLineDash(dash || []); g.beginPath(); g.roundRect ? g.roundRect(a, b, w, h, r) : g.rect(a, b, w, h); g.stroke(); g.setLineDash([]); };
  if (k === 'ctr') { rr(5, 2.5, 14, 19, 2); rr(8, 6, 8, 12, 1, [2, 2]); }
  else if (k === 'coins') g.stroke(new Path2D('M4 12V7a3 3 0 0 1 3-3h5M20 12v5a3 3 0 0 1-3 3h-5'));
  else if (k === 'bords') { g.globalAlpha = .35; rr(5, 2.5, 14, 19, 2); g.globalAlpha = 1; g.lineWidth = 3; g.stroke(new Path2D('M5 6v12')); }
  else g.stroke(new Path2D('M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z'));
  g.restore();
}
