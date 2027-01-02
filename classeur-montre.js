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
  function vue(x) {
    const tete = t => `<div class="top">${backBtn('#/')}<h1 class="title" data-noi18n>${esc(t)}</h1></div>`;
    if (!x) return tete(tr('Classeur')) + impasse(esc(tr('QR code incomplet. Scanne-le encore une fois.')), [['#/', 'Accueil']]) + tabs('');
    const l = x.cartes.map(y => ({ c: BYKEY.get(y.k), it: { key: y.k, lang: y.l, cond: y.e, rev: y.rev, grader: y.g, grade: y.n, qty: y.q } })).filter(y => y.c);
    const tuile = ({ c, it }) => { const v = ownValue(it, c), ligne = [exH(it), it.qty > 1 ? '×' + it.qty : ''].filter(Boolean).join(' ');
      return tile(c, { it, lang: it.lang, ligne: `<span>${ligne}</span>`, cote: `<span><b>${v ? esc(ownMoney(v.u)) : '—'}</b></span><span>${esc(numImprime(c))}</span>` }); };
    return tete(x.nom || tr('Classeur')) + `<div class="pad qr-vu"><span>${esc(nb(l.length))}</span><span class="small">${esc(tr('Cote Cardmarket, selon l’état et la langue'))}</span></div><div class="grid">${l.map(tuile).join('')}</div>` + tabs('');
  }
  ecran(function () {
    const t = ici(); if (t == null || !DB || !S.face) return;
    const x = CallItQR.lire(t); if (x && ouvreJeu(x.jeu)) return true;
    app.innerHTML = vue(x); app.dataset.r = 'montre'; document.title = (x && x.nom || tr('Classeur')) + ' · CallIt!';
    return true;
  });
  window.CallItMontre = { montrer };
  if (DB && S.face && ici() != null) render();
})();
