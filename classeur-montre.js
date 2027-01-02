/* CallIt! · Montrer un classeur par QR code (02/01/2027, aperçu). L'écriture des cartes en chiffres est dans classeur-qr.js, le dessin du
   QR code dans qrcode.js.
   - Le classeur ouvert, « Partager », « Montrer en QR code » : la feuille, qui marche sans réseau. Rien n'est envoyé ni publié.
   - #/montre/<chiffres> (#/show/…) : ce que voit celui qui scanne. Ses prix, dans sa monnaie, pas ceux de celui qui montre.
   Un classeur trop gros pour un QR code facile à scanner se montre en plusieurs (« 1 sur 2 »). */
(function () {
  'use strict';
  if (typeof render !== 'function' || !window.CallItQR) return;
  const ADRESSE = (SHARE_API ? 'https://callitcards.com' : location.origin) + '/#/show/'; // copie de test : sa propre adresse
  const CHIFFRES_MAX = 1630; // version 18 du QR code (89 points de côté) : environ 0,6 mm par point sur un téléphone
  const COULEURS = ['#1b1c20', '#24406e', '#8e2b2b', '#1f4a3a', '#42306a', '#a4456b', '#575a61']; // celles de classeurs.js, dans le même ordre
  const nb = n => F(n > 1 ? '{0} cartes' : '{0} carte', n);

  // Seulement ce que le vendeur doit voir : ni prix payé, ni estimation personnelle, ni note, ni prénom
  const fiche = it => ({ k: it.key, l: it.lang || '', e: it.grader ? '' : it.cond || '', rev: !!it.rev, g: it.grader || '', n: it.grader ? String(it.grade || '') : '', q: it.qty || 1 });
  function codes(cl, items) {
    const l = items.map(fiche), un = c => CallItQR.ecrire({ nom: cl.nom || '', couleur: Math.max(0, COULEURS.indexOf(cl.couleur)), jeu: GAME, cartes: c });
    for (let n = 1; ; n++) { const t = Math.ceil(l.length / n), r = Array.from({ length: Math.ceil(l.length / t) }, (_, i) => un(l.slice(i * t, i * t + t))); if (t <= 1 || r.every(x => x.length <= CHIFFRES_MAX)) return r; }
  }
  function dessin(chiffres) {
    const q = qrcode(0, 'L'); q.addData(ADRESSE, 'Byte'); q.addData(chiffres, 'Numeric'); q.make();
    const n = q.getModuleCount(), m = 4; let d = ''; // m : la marge claire dont le lecteur a besoin
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (!q.isDark(y, x)) continue; let l = 1; while (x + l < n && q.isDark(y, x + l)) l++; d += `M${x + m} ${y + m}h${l}v1h-${l}z`; x += l; }
    return `<svg viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="${esc(tr('QR code du classeur'))}"><path d="${d}" fill="#101210"/></svg>`;
  }
  function montrer(cl, items) {
    const l = codes(cl, items); let i = 0;
    const d = document.createElement('dialog'); d.className = 'sheet qr-sheet'; d.tabIndex = -1;
    d.innerHTML = `<form class="sheet-in" method="dialog"><div class="row"><b class="grow fa-t" data-noi18n>${esc(cl.nom || tr('Mon classeur'))}</b><button class="iconbtn" value="cancel" aria-label="${esc(tr('Fermer'))}">✕</button></div>
      <div class="mc-classeur" style="--cl:${esc(cl.couleur)}"><div class="qr-page"></div></div>
      <div class="qr-bas"><span>${esc(nb(items.length))}</span>${l.length > 1 ? `<span class="mc-nav"><button type="button" class="iconbtn" data-qr="-1" aria-label="${esc(tr('QR code précédent'))}">‹</button><span class="qr-n"></span><button type="button" class="iconbtn" data-qr="1" aria-label="${esc(tr('QR code suivant'))}">›</button></span>` : ''}</div>
      <p class="small">${esc(tr('Tu n’as pas besoin de réseau. Le téléphone qui scanne, oui.'))}</p></form>`;
    const pose = () => { d.querySelector('.qr-page').innerHTML = dessin(l[i]); const n = d.querySelector('.qr-n'); if (n) { n.textContent = F('{0} sur {1}', i + 1, l.length); d.querySelector('[data-qr="-1"]').disabled = !i; d.querySelector('[data-qr="1"]').disabled = i === l.length - 1; } };
    let eveil = null; if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (d.isConnected) eveil = w; else w.release(); }).catch(() => {}); // l'écran ne s'éteint pas pendant qu'on le montre
    d.addEventListener('click', e => { if (e.target === d) return d.close('cancel'); const b = e.target.closest('[data-qr]'); if (b) { i = Math.min(l.length - 1, Math.max(0, i + +b.dataset.qr)); pose(); } });
    d.addEventListener('close', () => { if (eveil) eveil.release().catch(() => {}); d.remove(); });
    pose(); document.body.appendChild(d); d.showModal(); d.focus({ preventScroll: true });
  }

  /* ---------- Celui qui scanne ---------- */
  const ici = () => (/^#\/?montre\/([^/?]*)/.exec(ADR.hash) || [])[1];
  // Trier (02/01/2027 : « j'ai bien les cartes mais je ne peux pas les trier ») : mêmes mots que la page d'un set. Sans cote : à la fin.
  const TRIS = [['', 'ordre du classeur'], ['prix-', 'prix décroissant'], ['prix+', 'prix croissant'], ['rar', 'par rareté'], ['nom', 'par nom'], ['set', 'par collection']];
  let tri = '', mini = 0, pour = null; // mini : rareté la plus basse montrée ; pour : le classeur à qui ces choix appartiennent
  /* « cette rareté et plus » (02/01/2027) : les raretés rangées de la plus courante à la plus rare, toutes époques ensemble. Une rareté absente
     d'ici (promo, jeton…) n'a pas de rang : elle reste dans « Toutes ». [signe, nom, raretés de la base] */
  const ET = (...l) => rsEtoiles(...l), ECH = {
    pkm: [[RS_BASES.Common, 'Commune', 'Common'], [RS_BASES.Uncommon, 'Peu commune', 'Uncommon'], [RS_BASES.Rare, 'Rare', 'Rare'],
      [RS_HOLO, 'Rare holo', 'Rare Holo', 'Holo Rare', 'ACE SPEC Rare', 'Radiant Rare', 'Prism Rare', 'Amazing Rare', 'Classic Collection', 'Pikachu Rare'],
      [ET('n', 'n'), 'Double rare', 'Double rare', 'Triple Rare', 'Holo Rare V', 'Holo Rare VMAX', 'Holo Rare VSTAR'],
      [ET('o'), 'Illustration rare', 'Illustration rare', 'Character Rare', 'Shiny rare'],
      [ET('a', 'a'), 'Ultra rare', 'Ultra Rare', 'Full Art Trainer', 'Character Super Rare', 'Shiny Ultra Rare', 'Shiny rare V', 'Shiny rare VMAX', 'Rare Holo LV.X', 'Rare PRIME', 'LEGEND', 'Mega Attack Rare'],
      [ET('o', 'o'), 'Illustration spéciale rare', 'Special illustration rare'],
      [ET('o', 'o', 'o'), 'Hyper rare', 'Hyper rare', 'Secret Rare', 'Mega Hyper Rare', 'Black White Rare'],
      [ET('fv'), 'Futuriste rare', 'Futuristic Rare'], [RS_SYMB['RGB Rare'], 'RGB', 'RGB Rare']], // les Mew et Mewtwo du 30e : leur signe à eux, pas trois étoiles
    mtg: ['Commune', 'Peu commune', 'Rare', 'Mythique'],
    op: ['Commune', 'Peu commune', 'Rare', 'Super rare', 'Rare secrète'],
    dg: ['Commune', 'Peu commune', 'Rare', 'Super rare', 'Ultra rare', 'Rare secrète'],
    lor: ['Commune', 'Peu commune', 'Rare', 'Super rare', 'Légendaire', 'Épique', 'Enchantée', 'Iconique'],
    rb: ['Commune', 'Peu commune', 'Rare', 'Épique', 'Vitrine'],
    fab: ['Commune', 'Rare', 'Super rare', 'Majestique', 'Légendaire', 'Fabuleuse', 'Marvel'],
    gun: ['Commune', 'Peu commune', 'Rare', 'Légendaire rare'],
    ygo: [['', 'Commune', 'Common', 'Short Print', 'Super Short Print'], ['', 'Rare', 'Rare'], ['', 'Super Rare', 'Super Rare'], ['', 'Ultra Rare', 'Ultra Rare', 'Gold Rare', 'Premium Gold Rare', "Ultra Rare (Pharaoh's Rare)"],
      ['', 'Secret Rare', 'Secret Rare', 'Prismatic Secret Rare', 'Platinum Secret Rare', 'PLatinum Secret Rare', 'Gold Secret Rare', 'Extra Secret Rare', 'Ultra Secret Rare'],
      ['', 'Ultimate Rare', 'Ultimate Rare', "Collector's Rare", 'Quarter Century Secret Rare', 'Starlight Rare', 'Ghost Rare', 'Ghost/Gold Rare', 'Grand Master Rare']],
  };
  const echelle = () => (ECH[GAME] || []).map(e => (Array.isArray(e) ? e : ['', e, e]));
  // Rang de 1 (la plus courante) à n ; 0 : sans rang
  const rang = c => { if (estPromoEtoile(c)) return 0; const n = rar(c).replace(/ \(parallèle.*\)$/, ''); return echelle().findIndex(e => e.indexOf(n, 2) > 0) + 1; };
  function puces(l) {
    const e = echelle(), rs = l.map(y => y.r), la = [...new Set(rs)].filter(Boolean).sort((a, b) => a - b), haut = la[la.length - 1];
    const ch = la.map(k => [k, rs.filter(x => x >= k).length]).filter(([, n]) => n < l.length); if (!ch.length) return '';
    // Le signe imprimé sur les cartes de ce rang quand elles ont toutes le même, sinon celui du rang
    const signe = k => { const c = l.filter(y => y.r === k).map(y => y.c), un = f => { const t = new Set(c.map(f)); return t.size === 1 ? [...t][0] : ''; }; return [un(rarLogo) || e[k - 1][0], un(c => RAR_FR[rar(c)] || '') || e[k - 1][1]]; };
    const puce = (k, n) => { const [sym, nom] = k ? signe(k) : ['', 'Toutes'], t = tr(RAR_FR[nom] || nom), dit = k && k < haut ? F('{0} et plus', t) : t, plus = k && k < haut ? ' +' : '';
      return `<button type="button" class="chip${mini === k ? ' on' : ''}" data-qr-r="${k}" aria-pressed="${mini === k}"${k ? ` aria-label="${esc(dit + ' : ' + n)}" title="${esc(dit)}"` : ''}>${sym ? `<span class="rs-s" aria-hidden="true">${sym}</span>` : esc(t)}${plus}${n ? `<span class="st-n">${n}</span>` : ''}</button>`; };
    return `<div class="pad chips scroll st-rar" role="group" aria-label="${esc(tr('Rareté'))}">${[[0, 0], ...ch].map(a => puce(...a)).join('')}</div>`;
  }
  function trier(l) {
    if (!tri) return l;
    const nom = (a, b) => cardName(a.c).localeCompare(cardName(b.c), LOCALE), set = (a, b) => (b.c.set.date || '').localeCompare(a.c.set.date || '') || a.c.s - b.c.s || cmpNum(a.c, b.c);
    const prix = (a, b) => (a.v == null) - (b.v == null) || (tri === 'prix+' ? a.v - b.v : b.v - a.v);
    if (tri === 'rar') return l.slice().sort((a, b) => b.r - a.r || (a.v == null) - (b.v == null) || b.v - a.v);
    return l.slice().sort(tri === 'nom' ? (a, b) => nom(a, b) || set(a, b) : tri === 'set' ? set : prix);
  }
  function vue(x) {
    const tete = t => `<div class="top">${backBtn('#/')}<h1 class="title" data-noi18n>${esc(t)}</h1></div>`;
    if (!x) return tete(tr('Classeur')) + impasse(esc(tr('QR code incomplet. Scanne-le encore une fois.')), [['#/', 'Accueil']]) + tabs('');
    const l = x.cartes.map(y => ({ c: BYKEY.get(y.k), it: { key: y.k, lang: y.l, cond: y.e, rev: y.rev, grader: y.g, grade: y.n, qty: y.q } })).filter(y => y.c).map(y => { const v = ownValue(y.it, y.c); return { ...y, v: v ? v.u : null, r: rang(y.c) }; }), vues = l.filter(y => y.r >= mini);
    const tuile = ({ c, it, v }) => { const ligne = [exH(it), it.qty > 1 ? '×' + it.qty : ''].filter(Boolean).join(' ');
      return tile(c, { it, lang: it.lang, ligne: `<span>${ligne}</span>`, cote: `<span><b>${v != null ? esc(ownMoney(v)) : '—'}</b></span><span>${esc(numImprime(c))}</span>` }); };
    const choix = l.length > 1 ? `<select data-qr-tri aria-label="${esc(tr('Trier'))}">${TRIS.map(([k, t]) => `<option value="${k}"${k === tri ? ' selected' : ''}>${esc(tr(t))}</option>`).join('')}</select>` : '';
    return tete(x.nom || tr('Classeur')) + puces(l) + `<div class="pad qr-vu"><span>${esc(nb(vues.length))}</span>${choix}</div><div id="ce-body"><div class="grid ce-grid">${trier(vues).map(tuile).join('')}</div></div><p class="pad small qr-cote">${esc(tr('Cote Cardmarket, selon l’état et la langue'))}</p>` + tabs('');
  }
  ecran(function () {
    const t = ici(); if (t == null || !DB || !S.face) return;
    const x = CallItQR.lire(t); if (x && ouvreJeu(x.jeu)) return true;
    if (pour !== t) { pour = t; tri = ''; mini = 0; }
    app.innerHTML = vue(x); app.dataset.r = 'montre'; document.title = (x && x.nom || tr('Classeur')) + ' · CallIt!';
    return true;
  });
  function refaire() { // seules les cartes bougent : la rangée des raretés et le menu restent en place
    const x = CallItQR.lire(ici()); if (!x) return;
    const t = document.createElement('div'); t.innerHTML = vue(x);
    app.querySelector('.qr-vu > span').textContent = t.querySelector('.qr-vu > span').textContent;
    app.querySelectorAll('[data-qr-r]').forEach(b => { const on = +b.dataset.qrR === mini; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const pose = () => { app.querySelector('#ce-body').innerHTML = t.querySelector('#ce-body').innerHTML; };
    window.CallItOnglets && CallItOnglets.ranger ? CallItOnglets.ranger(pose) : pose();
  }
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches('[data-qr-tri]') && ici() != null) { tri = e.target.value; refaire(); } });
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-qr-r]'); if (b && ici() != null) { mini = +b.dataset.qrR; refaire(); } });
  window.CallItMontre = { montrer };
  if (DB && S.face && ici() != null) render();
})();
