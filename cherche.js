/* CallIt! · « Je cherche cette carte » (30/11/2026)
   Depuis le bouton Partager de la fiche d'une carte : on choisit l'état minimum, les langues acceptées et, si on veut, un prix maximum.
   CallIt! fait une image à poster dans les groupes (la carte, ce qu'on cherche, la cote du jour) et un lien vers une page
   #/cherche/<clé>?e=EX&l=fr.en&m=40&c=EUR qui montre la même chose à qui l'ouvre, sans compte et sans rien enregistrer.
   Aucun contact n'est écrit dans le lien : on répond à la personne là où elle a posté. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const SITE = 'https://callitcards.com/';
  const condName = k => (CONDS.find(x => x[0] === k) || [k, k])[1];
  const langName = l => (LANG[l] ? tr(LANG[l].name) : l);
  const numIn = v => { const x = parseFloat(String(v || '').replace(/\s/g, '').replace(',', '.')); return isFinite(x) && x > 0 ? Math.round(x * 100) / 100 : null; };
  const cardLangs = c => (c.langs && c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja']);

  // Ce qui est cherché, lu dans le lien (rien de ce qui vient du lien n'est pris tel quel)
  function readWant(q) {
    const e = CONDS.some(x => x[0] === q.get('e')) ? q.get('e') : 'NM';
    const l = String(q.get('l') || '').split('.').filter(x => LANG[x]).slice(0, 12);
    const m = numIn(q.get('m')), cur = /^[A-Z]{3}$/.test(q.get('c') || '') ? q.get('c') : 'EUR';
    return { e, l, m, cur };
  }
  const wantHash = (c, w) => `#/cherche/${encodeURIComponent(c.key)}?e=${w.e}${w.l.length ? '&l=' + w.l.join('.') : ''}${w.m ? '&m=' + w.m + '&c=' + w.cur : ''}`;
  const langsTxt = (c, w) => (!w.l.length || w.l.length >= cardLangs(c).length ? F('toutes les langues') : w.l.map(langName).join(', '));
  const condTxt = w => (w.e === 'PO' ? F('tout état') : F('{0} ou mieux', `${w.e} ${condName(w.e)}`));
  // Les mêmes à l'écran, avec la pastille de l'état et les drapeaux
  const condH = w => (w.e === 'PO' ? '' : condDot(w.e)) + esc(condTxt(w)), langsH = (c, w) => { const t = langsTxt(c, w); return t === F('toutes les langues') ? esc(t) : w.l.map(l => `${langFlag(l) ? langueH(l) + ' ' : ''}${esc(langName(l))}`).join(', '); };
  const maxTxt = w => (w.m ? money(w.m, w.cur, w.m >= 10 && Number.isInteger(w.m) ? 0 : 2) : '');

  /* ---------- La fenêtre : état, langues, prix max ---------- */
  function openWant(key) {
    const c = BYKEY.get(key); if (!c) return;
    const wi = typeof wished === 'function' ? wished(key) : null, langs = cardLangs(c);
    const pre = { e: S.minCond && CONDS.some(x => x[0] === S.minCond) ? S.minCond : 'NM', l: wi && wi.lang && langs.includes(wi.lang) ? [wi.lang] : [] };
    const max0 = wi && wi.max ? String(wishMax(wi)).replace('.', ',') : '';
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in cw-sheet" method="dialog"><div class="between"><b style="font-size:var(--t-l)">${esc(F('Je cherche cette carte'))}</b><span class="sub">${esc(cardName(c))} · ${esc(numLabel(c))}</span></div>
      <div class="field"><span>${esc(F('État minimum'))}</span><div class="chips cw-chips">${CONDS.map(([k, n]) => `<button type="button" class="chip${k === pre.e ? ' on' : ''}" data-cw="e" data-v="${k}" aria-pressed="${k === pre.e}">${condDot(k)}${k} <span class="cnd-n">${esc(tr(n))}</span></button>`).join('')}</div></div>
      <div class="field"><span>${esc(F('Langues acceptées'))}</span><div class="chips cw-chips"><button type="button" class="chip${pre.l.length ? '' : ' on'}" data-cw="all" aria-pressed="${!pre.l.length}">${esc(F('Toutes'))}</button>${langs.map(l => `<button type="button" class="chip${pre.l.includes(l) ? ' on' : ''}" data-cw="l" data-v="${l}" aria-pressed="${pre.l.includes(l)}">${esc(langName(l))}</button>`).join('')}</div></div>
      <label class="field">${esc(F('Prix maximum ({0}, facultatif)', userCur()))}<input name="max" inputmode="decimal" placeholder="${price(c) ? esc(F('cote {0}', eurC(price(c)))) : 'ex. 40'}" value="${esc(max0)}"></label>
      <div class="cw-prev"><canvas width="540" height="600" aria-label="${esc(F('Aperçu de l’image'))}"></canvas></div>
      <div class="btns"><button class="btn" value="cancel">${esc(F('Fermer'))}</button><button class="btn" type="button" data-cw="link">${esc(F('Copier le lien'))}</button><button class="btn primary" type="button" data-cw="share">${icon('share', 16)} ${esc(F('Partager'))}</button></div></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'), cv = f.querySelector('canvas');
    const w = () => ({ e: (f.querySelector('[data-cw="e"].on') || { dataset: { v: 'NM' } }).dataset.v, l: [...f.querySelectorAll('[data-cw="l"].on')].map(b => b.dataset.v), m: numIn(f.max.value), cur: userCur() });
    let img = null, n = 0;
    const draw = async () => { const k = ++n; if (img === null) img = await cardImage(c); if (k === n) drawWant(cv, c, w(), img, 0.5); };
    f.addEventListener('click', e => {
      const b = e.target.closest('[data-cw]'); if (!b) return; const a = b.dataset.cw;
      const set = (el, on) => { el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); };
      if (a === 'e') { f.querySelectorAll('[data-cw="e"]').forEach(x => set(x, x === b)); draw(); }
      else if (a === 'all') { set(b, true); f.querySelectorAll('[data-cw="l"]').forEach(x => set(x, false)); draw(); }
      else if (a === 'l') { set(b, !b.classList.contains('on')); const any = f.querySelector('[data-cw="l"].on'); set(f.querySelector('[data-cw="all"]'), !any); draw(); }
      else if (a === 'link') { const u = lienLangue(SITE + wantHash(c, w())); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast(tr('Lien copié')), () => toast(F('Copie impossible'))); }
      else if (a === 'share') shareWant(c, w(), img);
    });
    f.max.addEventListener('input', draw);
    d.addEventListener('close', () => d.remove());
    d.showModal(); draw();
  }

  /* ---------- L'image à poster ---------- */
  // Image officielle de la carte (même ordre que l'appli), chargée pour pouvoir la dessiner ; false si aucune ne se charge
  async function cardImage(c) {
    const order = PKM ? imgOrder(c, prefLang(c)).filter(l => l[0] !== '@') : ['x'];
    for (const l of order.slice(0, 4)) {
      try { return await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = imgUrl(c, l, 'high'); }); } catch (e) {}
    }
    return false;
  }
  function fit(g, t, max, size, weight, fam) { let s = size; do { g.font = `${weight} ${s}px ${fam}`; s -= 2; } while (g.measureText(t).width > max && s > 14); return t; }
  // Dessin en 1080 × 1200 (k = 0,5 pour l'aperçu de la fenêtre)
  function drawWant(cv, c, w, img, k = 1) {
    const W = 1080 * k, H = 1200 * k; cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.save(); g.scale(k, k);
    const SER = 'Fraunces, Georgia, serif', SAN = 'Fraunces, system-ui, sans-serif';
    g.fillStyle = '#ebebe8'; g.fillRect(0, 0, 1080, 1200); // couleurs de l'appli, vert CallIt! en touches
    g.fillStyle = '#16161a'; g.fillRect(0, 0, 1080, 150);
    g.fillStyle = '#ffffff'; g.font = `700 64px ${SER}`; g.textBaseline = 'middle'; g.fillText(tr('Je cherche'), 64, 78);
    g.font = `700 40px ${SER}`; { const a = 'Call', b = 'It!', wb = g.measureText(b).width, wa = g.measureText(a).width; g.fillStyle = '#ffffff'; g.fillText(a, 1016 - wb - wa, 80); g.fillStyle = '#4cc98a'; g.fillText(b, 1016 - wb, 80); } // logo comme dans l'appli : « Call » clair, « It! » vert
    // la carte, à gauche, avec une ombre douce
    const cw = 480, ch = Math.round(cw * 88 / 63), cx = 64, cy = 210;
    g.save(); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = '#d9d5cc';
    g.beginPath(); g.roundRect(cx, cy, cw, ch, 22); g.fill(); g.restore();
    if (img) { g.save(); g.beginPath(); g.roundRect(cx, cy, cw, ch, 22); g.clip(); g.drawImage(img, cx, cy, cw, ch); g.restore(); }
    else { g.fillStyle = '#6b6f73'; g.font = `600 30px ${SAN}`; g.textAlign = 'center'; g.fillText(cardName(c), cx + cw / 2, cy + ch / 2); g.textAlign = 'left'; }
    // à droite : nom, set, puis ce qui est cherché
    const tx = 580, tw = 1016 - tx; let y = 240;
    g.fillStyle = '#16161a'; g.textBaseline = 'top';
    const name = cardName(c); fit(g, name, tw, 46, 700, SER); g.fillText(name, tx, y); y += 64;
    g.fillStyle = '#5d6166'; const sub = `${setName(c.set)} · ${numLabel(c)}`; fit(g, sub, tw, 28, 500, SAN); g.fillText(sub, tx, y); y += 74;
    const row = (lab, val, col) => { // col : la pastille de couleur de l'état
      const d = col ? 30 : 0;
      g.fillStyle = '#7a7e83'; g.font = `500 24px ${SAN}`; g.fillText(lab, tx, y); y += 34;
      if (col) { g.fillStyle = col; g.beginPath(); g.arc(tx + 10, y + 16, 10, 0, 7); g.fill(); }
      g.fillStyle = '#16161a'; const lines = wrap(g, val, tw - d, `600 32px ${SAN}`); lines.forEach(t => { g.fillText(t, tx + d, y); y += 42; }); y += 26;
    };
    row(tr('État'), condTxt(w), w.e === 'PO' ? '' : COND_COL[w.e]);
    row(tr('Langues'), langsTxt(c, w));
    if (w.m) row(tr('Prix maximum'), maxTxt(w));
    const p = price(c); if (p) { g.fillStyle = '#7a7e83'; g.font = `500 22px ${SAN}`; wrap(g, F('Cote {0} du jour : {1}', SRCc(c), eurC(p)), tw, `500 22px ${SAN}`).forEach(t => { g.fillText(t, tx, y); y += 30; }); }
    // bas : appel à répondre + adresse
    g.fillStyle = '#16161a'; g.font = `600 34px ${SAN}`; g.textBaseline = 'middle'; g.fillText(tr('Les offres pour cette carte :'), 64, 1060);
    g.fillStyle = '#7a7e83'; g.font = `500 24px ${SAN}`; g.fillText(tr('eBay et Cardmarket, filtrés, sur callitcards.com'), 64, 1108);
    g.fillStyle = '#0a7a44'; g.fillRect(0, 1180, 1080, 20);
    g.restore();
  }
  function wrap(g, t, max, font) {
    g.font = font; const out = []; let line = '';
    for (const word of String(t).split(' ')) { const tryL = line ? line + ' ' + word : word; if (g.measureText(tryL).width > max && line) { out.push(line); line = word; } else line = tryL; }
    if (line) out.push(line); return out.slice(0, 3);
  }
  async function shareWant(c, w, img) {
    const url = lienLangue(SITE + wantHash(c, w)), text = F('Je cherche {0} ({1}), {2}.', cardName(c), numLabel(c), condTxt(w)) + ' ' + url;
    try {
      const cv = document.createElement('canvas'); drawWant(cv, c, w, img, 1);
      const blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.9));
      const file = blob && new File([blob], 'je-cherche-' + String(cardName(c)).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.jpg', { type: 'image/jpeg' });
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      if (navigator.share) { await navigator.share({ title: tr('Je cherche cette carte'), text, url }); return; }
      if (file) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      if (navigator.clipboard) await navigator.clipboard.writeText(url);
      toast(F('Image enregistrée, lien copié'));
    } catch (e) { if (!e || e.name !== 'AbortError') toast(F('Partage impossible')); }
  }

  /* Pas d'échange entre membres (décision du 30/11/2026) : la page renvoie vers les offres eBay puis Cardmarket (filtrées état + langues) ;
     eBay (nom + numéro ; eBay ne filtre pas l'état des cartes). Lien eBay partenaire signalé comme partout. */
  function offers(c, w) {
    const cm = c.cm ? ` <a class="btn" href="${esc(cmProductUrl(c, w.l, w.e))}" target="_blank" rel="noopener">${esc(F('Offres Cardmarket'))} ↗</a>` : '';
    const ql = w.l.length === 1 ? w.l[0] : undefined;
    const eb = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(PKM ? nomVente(c, ql) + ' ' + numLabel(c) : ebayNomJeu(c))}`);
    // eBay toujours avant Cardmarket (règle du 30/11/2026)
    return `<a class="btn primary" href="${esc(eb.url)}" target="_blank" rel="noopener sponsored">${esc(F('Offres eBay'))} ↗</a>` + cm ;
  }

  /* ---------- La page du lien ---------- */
  function viewWant(key, q) {
    const c = BYKEY.get(key), top = `<div class="top top-start">${backBtn()}<h1 class="title">${esc(F('Carte recherchée'))}</h1></div>`;
    if (!c) return top + `<div class="pad" style="margin-top:16px"><div class="panel stack"><b>${esc(F('Carte introuvable'))}</b><div class="sub">${esc(F('Ce lien ne correspond à aucune carte de CallIt!.'))}</div><a class="btn small primary" style="align-self:flex-start" href="#/recherche">${esc(F('Chercher une carte'))}</a></div></div>${tabs('')}`;
    const w = readWant(q), p = price(c), wi = typeof wished === 'function' && wished(c.key);
    const line = (lab, val) => `<div class="cw-row"><span>${esc(lab)}</span><b>${val}</b></div>`;
    return top + `<div class="pad cw-page"><div class="cw-card">${cimg(c, { eager: true })}</div>
      <div class="cw-info"><div class="sub">${esc(F('Quelqu’un cherche cette carte'))}</div><h2 class="cw-name">${esc(cardName(c))}</h2><div class="sub">${esc(setName(c.set))} · ${esc(numCode(c))}</div>
      <div class="cw-rows">${line(F('État'), condH(w))}${line(F('Langues'), langsH(c, w))}${w.m ? line(F('Prix maximum'), `<span class="num">${esc(maxTxt(w))}</span>`) : ''}${p ? line(F('Cote {0} du jour', SRC()), `<span class="num">${esc(eurC(p))}</span>`) : ''}</div>
</div></div>
      <div class="pad"><div class="small cw-note">${esc(F('Les offres qui correspondent à cette recherche'))} <span class="cw-tag">(eBay : ${esc(linkTag(ebayLink('https://www.ebay.fr/')))})</span></div>
      <div class="row" style="gap:8px;flex-wrap:wrap">${offers(c, w)}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><a class="btn small soft" href="#/carte/${encodeURIComponent(c.key)}">${esc(F('Voir la fiche'))}</a>${wi ? '' : `<button class="btn small soft" data-act="heart" data-key="${esc(c.key)}">${icon('heart', 16)} ${esc(F('Ajouter à mes envies'))}</button>`}</div></div>${tabs('')}`;
  }

  /* ---------- Branchement ---------- */
  window.CallItCherche = { open: openWant, image: async (key, w) => { const c = BYKEY.get(key), cv = document.createElement('canvas'); drawWant(cv, c, w, await cardImage(c), 1); return cv.toDataURL('image/jpeg', 0.9); } }; // image : pour les essais
  ecran(function () {
    const h = parseHash();
    if (DB && h.parts[0] === 'cherche') // sans visage choisi aussi : la personne qui ouvre le lien ne connaît pas encore CallIt!
      { if (ouvreJeu(jeuDeCle(h.parts[1]))) return true; app.innerHTML = viewWant(h.parts[1] || '', h.q); document.title = tr('Carte recherchée') + ' · CallIt!'; return true; }
  });
  if (DB && /^#\/cherche\//.test(location.hash)) render();
})();
