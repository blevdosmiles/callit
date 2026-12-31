/* CallIt! · Signaler un problème, envoyer un scan, donner son avis. */
'use strict';

/* « Nous écrire » (30/12/2026, avant : drapeau « Signaler un problème ») : une bulle qui ouvre la conversation (nous-ecrire.js).
   Au téléphone elle est entière en haut de l'accueil, des Réglages et de « Pourquoi c'est gratuit ? » ; dès qu'on défile et sur
   les autres écrans, elle se range en languette contre le bord (elle cachait les prix, 25/12/2026).
   Ce qui suit vaut toujours :
   Petit bouton « Signaler un problème » toujours en bas à droite (30/11/2026) : il ouvre la même fenêtre que Réglages.
   Caché dans la bulle Android et pendant la fenêtre elle-même. Caché aussi là où il recouvrait un réglage (07/12/2026) :
   Scanner (une carte, un album), Caler la carte, le centrage et le Live. « Signaler un problème » reste dans Réglages.
   Caché dans la salle 3D (11/12/2026) : il cachait des boutons de la salle, qui a déjà « Donner mon avis ».
   Caché sur « Annoncer mon live » (14/12/2026) : il recouvrait « Publier mon live ».
   17/12/2026 (« toujours présente, on peut la laisser être déplacée ») : elle est sur tous les écrans et se déplace
   au doigt. Lâchée, elle se range contre le bord le plus proche ; sa place est gardée sur l'appareil (callit.v1.fabPos). */
(function signalerFlottant() {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fb-fab'; b.dataset.act = 'feedback';
  const lab = () => tr('Nous écrire');
  const entiere = () => b.classList.toggle('entiere', /^#?\/?$|^#\/?(reglages|gratuit)\b/.test(location.hash.split('?')[0]) && scrollY < 40);
  const maj = () => { b.hidden = /^#\/?(bulle|signaler|messages|liste\/)/.test(location.hash); b.setAttribute('aria-label', window.CallItEcrire && CallItEcrire.neuf() ? lab() + ' · ' + tr('Nouvelle réponse') : lab()); b.title = lab(); b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a7.5 7.5 0 0 1-7.5 7.5H4l1.9-3.2A7.5 7.5 0 1 1 20.5 11.5z"/><path d="M9.5 11.5h7M9.5 14.5h4"/></svg><span>' + esc(lab()) + '</span>'; entiere(); placer(); };
  // Place : côté (g ou d) et hauteur en part de l'écran ; rien d'enregistré = la place d'origine (CSS)
  let pos = load('fabPos', null);
  const marge = () => innerWidth >= 700 ? 20 : 12, bord = () => innerWidth >= 1070 ? 20 : 0; // du haut et du bas ; du côté (la marge des pages, styles.css)
  function placer() {
    if (!pos || b.hidden) { if (!pos) { b.style.left = b.style.top = b.style.right = b.style.bottom = ''; } return; }
    const h = b.offsetHeight || 38, y = Math.max(marge() + 56, Math.min(innerHeight - h - marge(), pos.y * innerHeight)), g = pos.c === 'g';
    b.style.bottom = 'auto'; b.style.top = y + 'px'; b.classList.toggle('g', g);
    b.style.left = g ? bord() + 'px' : ''; b.style.right = g ? 'auto' : ''; // à droite : la place de styles.css, qui tient compte de la barre de défilement
  }
  let d = null, bouge = false;
  b.addEventListener('pointerdown', e => { if (e.button) return; const r = b.getBoundingClientRect(); d = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height }; bouge = false; try { b.setPointerCapture(e.pointerId); } catch (x) {} });
  b.addEventListener('pointermove', e => {
    if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!bouge && Math.hypot(dx, dy) < 8) return;
    if (!bouge) { bouge = true; b.classList.add('glisse'); }
    b.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const fin = e => {
    if (!d) return; const dd = d; d = null; if (!bouge) return;
    const dx = e.clientX - dd.x, dy = e.clientY - dd.y, cx = dd.l + dx + dd.w / 2, top = Math.max(marge() + 56, Math.min(innerHeight - dd.h - marge(), dd.t + dy));
    const avant = { l: dd.l + dx, t: dd.t + dy };
    pos = { c: cx < innerWidth / 2 ? 'g' : 'd', y: top / innerHeight }; save('fabPos', pos);
    b.classList.remove('glisse'); b.style.transform = ''; placer();
    // Elle glisse jusqu'au bord depuis l'endroit où on l'a lâchée
    const r = b.getBoundingClientRect();
    if (b.animate && !calmMotion()) b.animate([{ transform: `translate(${avant.l - r.left}px, ${avant.t - r.top}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
  };
  // Geste repris par le téléphone (le retour d'Android part aussi du bord) : elle revient à sa place, rien n'est gardé
  const rendu = () => { if (!d) return; d = null; bouge = false; b.classList.remove('glisse'); b.style.transform = ''; };
  b.addEventListener('pointerup', fin); b.addEventListener('pointercancel', rendu);
  // Après un déplacement, le toucher n'ouvre pas la fenêtre
  b.addEventListener('click', e => { if (bouge) { bouge = false; e.preventDefault(); e.stopPropagation(); } }, true);
  const pose = () => { if (!document.body.contains(b)) document.body.appendChild(b); maj(); };
  if (document.body) pose(); else document.addEventListener('DOMContentLoaded', pose);
  window.addEventListener('hashchange', maj); window.addEventListener('resize', placer);
  window.addEventListener('scroll', () => { const e = b.classList.contains('entiere'); entiere(); if (e !== b.classList.contains('entiere')) placer(); }, { passive: true });
})();
/* Capture d'écran réduite avant l'envoi (nous-ecrire.js, scan pas reconnu, avis) */
// Une photo de l'écran (« data: ») redevient un fichier. La règle de sécurité de la page interdit à fetch de la lire : « Lancer
// l'analyse » sur une photo reprise d'un lien et « Mesurer le centrage précisément » du Mode Live ne faisaient rien (31/12/2026)
function photoEnFile(src) {
  const [, type, donnees] = /^data:([^;,]+);base64,(.+)$/.exec(src);
  return new File([Uint8Array.from(atob(donnees), x => x.charCodeAt(0))], 'carte.jpg', { type });
}
function shrinkShot(file) {
  return new Promise((ok, ko) => {
    const txt = typeof file === 'string', im = new Image(), u = txt ? file : URL.createObjectURL(file); // file : un fichier, ou l'adresse d'une photo de l'écran (« data: », « blob: »)
    im.onload = () => {
      if (!txt) URL.revokeObjectURL(u);
      let out = '';
      try {
        for (const [max, q] of [[1400, .75], [1000, .65], [700, .6]]) {
          const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
          const cv = document.createElement('canvas'); cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          out = cv.toDataURL('image/jpeg', q); if (out.length < 450000) break;
        }
      } catch (e) { return ko(e); } // photo d'un autre site, illisible : l'avis part sans elle au lieu d'attendre sans fin
      ok(out.length < 580000 ? out : '');
    };
    im.onerror = () => { if (!txt) URL.revokeObjectURL(u); ko(new Error('image')); };
    im.src = u;
  });
}
/* La photo jointe à un avis (Analyse, Analyse poussée, salle 3D) : on la voit avant d'envoyer, et on peut la retirer.
   31/12/2026 : dans les deux Analyses elle ne partait jamais (fetch n'a pas le droit de relire une photo de l'écran) et rien
   ne disait qu'elle était prévue. */
const joindreH = (img, phrase, carte) => `<label class="row joindre${carte ? ' carte' : ''}"><input type="checkbox" name="photo" checked><img src="${esc(img)}" alt=""><span>${esc(tr(phrase))}</span></label>`;
/* « Envoyer ce scan à CallIt! » (30/11/2026, demandé) : quand le scan ne reconnaît pas la carte (ou pas la bonne),
   la personne peut, si elle le veut, nous envoyer la photo du recto et ce que le scanner a lu, pour qu'on corrige la
   reconnaissance. Rien ne part sans son geste. Table « retours » (kind « bug », texte commençant par « Scan pas reconnu »). */
const itVert = t => esc(t).replace(/CallIt!/g, '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>'); // « It! » toujours en vert
const scanEnvoiBtn = () => `<button type="button" class="linkbtn small scan-envoi" data-act="scanenvoi">${itVert(tr('Carte pas reconnue ? Aide-nous à comprendre pourquoi : envoie ce scan à CallIt!'))}</button>`;
function openEnvoiScan() {
  const st = scanState; if (!st) return;
  const photo = st.photo || (CTR.side === 'recto' ? CTR.img : (CTR.faces.recto || {}).img) || '';
  const choisie = st.reste && CTR.key && BYKEY.get(CTR.key);
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(tr('Aide-nous à comprendre pourquoi'))}</b>
    ${photo ? `<img src="${esc(photo)}" alt="" class="fb-shot">` : ''}
    <div class="small">${esc(tr('On regardera pourquoi la carte n’a pas été reconnue, pour corriger le scanner. On reçoit la photo et ce que l’appli a lu (et ton compte, si tu en utilises un), jamais ta collection.'))}</div>
    <label class="stack" style="gap:6px"><b style="font-size:var(--t-m)">${esc(tr('C’est quelle carte ? (facultatif)'))}</b><input name="t" class="fld" maxlength="200" placeholder="${esc(tr('Nom, set, numéro…'))}" value="${choisie ? esc(cardName(choisie) + ' · ' + setName(choisie.set) + ' · ' + numLabel(choisie)) : ''}"></label>
    <div class="btns"><button class="btn" value="cancel" formnovalidate>${esc(tr('Annuler'))}</button><button class="btn primary" value="ok">${esc(tr('Envoyer à CallIt!'))}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', async () => {
    const t = (d.querySelector('input[name=t]').value || '').trim(); d.remove();
    if (d.returnValue !== 'ok') return;
    let shot = '';
    try { if (photo) shot = await shrinkShot(photo); } catch (er) { shot = ''; }
    const keys = (st.results || []).slice(0, 8).map(c => c.key).join(', ');
    const texte = ['Scan pas reconnu', 'Résultat : ' + (st.status === 'erreur' ? 'erreur' : st.sure ? 'reconnue' : (st.results || []).length ? 'pas sûre' : 'rien'), 'Lecture : ' + (st.via || 'texte'),
      keys ? 'Proposées : ' + keys : '', choisie ? 'Choisie : ' + choisie.key : '', t ? 'Selon la personne : ' + t : '', st.iaNone ? 'IA : ' + st.iaNone : '', st.iaErr ? 'Erreur IA : ' + st.iaErr : '',
      'Texte lu : ' + (st.text || '—')].filter(Boolean).join('\n');
    try {
      const c = await supa(); if (!c) throw new Error('hors ligne');
      const { error } = await c.from('retours').insert({ kind: 'bug', texte: texte.slice(0, 3000), capture: shot || null, page: location.hash.slice(0, 200), langue: UI, appareil: navigator.userAgent.slice(0, 300) });
      if (error) throw error;
      scanReleve('envoye', [], st.via);
      toast(tr('Merci, c’est bien reçu !'));
    } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
  });
  d.showModal();
}
/* Donner mon avis sur l'Analyse complète (idée du 28/11/2026) : juste, trop sévère ou pas assez, et ce que l'IA
   n'a pas vu alors que ça se voit sur la photo. Envoyé dans « retours » (kind « bug », texte commençant par « Avis analyse »),
   avec la photo de la face affichée et le résultat, pour corriger l'IA. */
function ctrAvis() {
  const d = document.createElement('dialog'), img = CTR.img; d.className = 'sheet';
  let juge = '';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Ton avis sur l’analyse')}</b>
    <div class="face" role="group" style="align-self:flex-start;flex-wrap:wrap">${[['juste', 'Juste'], ['severe', 'Trop sévère'], ['gentille', 'Pas assez sévère']].map(([k, l]) => `<button type="button" data-av="${k}" aria-pressed="false">${tr(l)}</button>`).join('')}</div>
    <label class="stack" style="gap:6px"><b style="font-size:var(--t-m)">${tr('Ce que l’analyse n’a pas vu')}</b><textarea name="t" class="fld" rows="4" maxlength="2000" placeholder="${esc(tr('Un pli, un point blanc, une tache… et où sur la carte'))}"></textarea></label>
    ${img ? joindreH(ctrSrc(img), 'Joindre cette photo de la carte', true) : ''}
    <div class="btns"><button class="btn" value="cancel" formnovalidate>${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Envoyer')}</button></div></form>`;
  document.body.appendChild(d);
  const f = d.querySelector('form');
  d.addEventListener('click', e => { const b = e.target.closest('button[data-av]'); if (!b) return; juge = juge === b.dataset.av ? '' : b.dataset.av; f.querySelectorAll('button[data-av]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.av === juge))); });
  // rien d'écrit ni de choisi : on reste sur la feuille
  d.addEventListener('submit', e => { if (e.submitter && e.submitter.value === 'ok' && !f.t.value.trim() && !juge) { e.preventDefault(); f.t.focus(); } });
  d.addEventListener('close', async () => {
    const t = f.t.value.trim(), joint = f.photo && f.photo.checked; d.remove();
    if (d.returnValue !== 'ok' || (!t && !juge)) return;
    const N = ctrNote(), c0 = CTR.key && BYKEY.get(CTR.key);
    const res = [`Avis analyse : ${{ juste: 'juste', severe: 'trop sévère', gentille: 'pas assez sévère' }[juge] || '-'}`, t,
      `Carte : ${c0 ? `${cardName(c0, 'fr')} (${CTR.key})` : CTR.key || '?'}${CTR.link ? ' · ' + CTR.link.url : ''}`,
      `Résultat : PSA ${N.lo}-${N.hi}, ${N.cond || '?'}, ${N.rows.map(r => `${r[1]} ${r[2] ?? '-'}`).join(', ')}${N.corr ? ` · corrigée par la personne, appli : PSA ${N.corr.lo}-${N.corr.hi}` : ''}`].filter(Boolean).join('\n');
    let shot = '';
    try { if (joint) shot = await shrinkShot(img); } catch (er) { shot = ''; }
    try {
      const c = await supa(); if (!c) throw new Error('hors ligne');
      const { error } = await c.from('retours').insert({ kind: 'bug', texte: res.slice(0, 3000), capture: shot || null, page: '#/centrage avis', langue: UI, appareil: navigator.userAgent.slice(0, 300) });
      if (error) throw error;
      toast(tr('Merci, c’est bien reçu !'));
    } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
  });
  d.showModal();
}
