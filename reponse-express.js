/* CallIt! · Réponse express pour les groupes Facebook (13/12/2026, idée de Jérémie : « je suis toujours en retard sur les
   images, d'autres répondent "Centering 50/50" avant nous »). Maquette validée : apercus/partage-centrage-groupes/.
   Parcours : capture d'écran du post → « Partager » → CallIt! → la carte est calée et mesurée toute seule → fenêtre
   « Réponse pour le groupe » : la phrase neutre avec le lien court (« Hello ! D'après CallIt! : https://… » + une phrase),
   dans la langue du post, et « Copier la réponse ». Il n'y a plus qu'à la coller sous le post.
   - Toute photo reçue par « Partager → CallIt! » passe par ici (site installé : sw.js → #/centrage?partage=1 ; applis :
     natif.js → window.CallItCentrage). Le Mode Live garde ses captures (live.js passe avant).
   - Coins pas trouvés : « Caler la carte » s'ouvre comme d'habitude ; la fenêtre vient dès que le calage est validé.
   - Les traits sont validés pour la mesure ; « Ajuster les traits » les rend modifiables et ferme la fenêtre.
   - Le lien est préparé dès l'ouverture (le copier reste un geste direct, que le navigateur accepte), puis l'image de
     partage est envoyée au lien (aperçu Facebook et page du lien), comme « Partager ma mesure ». */
(function () {
  'use strict';
  if (typeof ctrLoad !== 'function' || typeof render !== 'function') return;
  const R = () => window.CallItRedresse;
  let attente = false; // une photo partagée attend sa mesure pour ouvrir la fenêtre

  const surCentrage = () => /^#\/centrage(\?|$)/.test(location.hash) || /^#\/analyse(\?|$)/.test(location.hash) || location.hash === '#/analysis';

  function recevoir(blob) {
    if (!blob) return;
    const file = blob instanceof File ? blob : new File([blob], 'photo.jpg', { type: blob.type || 'image/jpeg' });
    if (!R() || !R().chargerDroit) { ctrLoad(file); return; } // calage indisponible : l'écran du centrage habituel
    if (location.hash.split('?')[0] !== '#/centrage') location.hash = '#/centrage';
    if (typeof ctrRepart === 'function') ctrRepart(); // une autre carte : pas le verso ni la carte d'avant
    CTR.key = ''; CTR.link = null;
    attente = false; // pas avant la fin du calage automatique : son affichage passe déjà par render()
    if (window.CallItEtape) CallItEtape('partage/express/photo');
    setTimeout(() => R().chargerDroit(file).then(x => x.res).then(r => {
      if (!r || r.err) return;
      attente = true;
      if (r.aCaler && R().recaler()) { render(); window.scrollTo(0, 0); return; } // calage à la main, la fenêtre viendra après
      verifier();
    }), 60);
  }
  window.CallItExpress = recevoir;

  // Après chaque affichage : la photo partagée est mesurée et le calage fermé → la fenêtre s'ouvre
  const baseRender = render;
  render = function () { const r = baseRender.apply(this, arguments); verifier(); return r; };
  function verifier() {
    if (!attente || !surCentrage() || (R() && R().ouvert()) || !CTR.img || !CTR.L) return;
    attente = false;
    setTimeout(ouvrir, 0);
  }

  const majeur = v => { const a = Math.round(v); return Math.max(a, 100 - a) + '/' + Math.min(a, 100 - a); };
  const ratios = r => majeur(r.lr) + ' · ' + majeur(r.tb);

  function ouvrir() {
    if (document.querySelector('dialog.rx')) return;
    CTR.side = 'recto';
    CTR.okd.add(CTR.img);
    const rr = agFace('recto');
    if (!rr) { CTR.okd.delete(CTR.img); render(); toast(F('Mesure impossible sur cette photo : ajuste les traits.')); return; }
    if (window.CallItDepart) CallItDepart.marque('mesure');
    render();
    const psa = ctrGrades(rr, null).psa;
    let lang = SHARE_LANGS.includes(S.shareLang) ? S.shareLang : (SHARE_LANGS.includes(UI) ? UI : 'fr'), link = null, D = {}, tok = 0, prete = false;
    const T = (k, ...a) => (D[k] || k).replace(/\{(\d)\}/g, (m, i) => a[+i] == null ? '' : a[+i]);
    const texte = () => T('Hello ! D’après CallIt! : {0}', link ? link.url : 'https://callitcards.com') + '\n' + T('Centrage {0} à l’avant : PSA {1} au mieux pour le centrage.', ratios(rr), psa);
    const html = () => esc(texte()).replace(/CallIt!/, 'Call<i class="it">It!</i>').replace(/(https:\/\/\S+)/, '<span class="rx-url">$1</span>').replace('\n', '<br>');
    const d = document.createElement('dialog'); d.className = 'sheet rx';
    const draw = () => {
      d.innerHTML = `<form class="sheet-in" method="dialog">
      <div class="rx-hd"><b class="rx-t">${F('Réponse pour le groupe')}</b><button class="rx-x" value="cancel" aria-label="${F('Fermer')}">✕</button></div>
      <div class="row rx-langs"><div class="chips" data-noi18n>${SHARE_LANGS.map(l => `<button type="button" class="chip${l === lang ? ' on' : ''}" data-rx="${l}" aria-pressed="${l === lang}">${l.toUpperCase()}</button>`).join('')}</div></div>
      <div class="rx-vd"><div><div class="small">${F('Centrage de l’avant')}</div><b class="num">${ratios(rr)}</b></div><span class="rx-pas">${F('PSA {0} au mieux', psa)}</span></div>
      <div class="rx-txt" data-noi18n>${prete ? html() : `<span class="small">${F('Préparation du lien…')}</span>`}</div>
      <div class="row rx-go"><button class="btn primary" type="button" data-rx="copier"${prete ? '' : ' disabled'}>${F('Copier la réponse')}</button><span class="small">${F('Puis colle-la sous le post.')}</span></div>
      <div class="rx-sep"></div>
      <div class="row rx-plus"><button class="btn" type="button" data-rx="image">${F('Partager l’image')}</button><button class="btn" type="button" data-rx="traits">${F('Ajuster les traits')}</button></div>
      </form>`;
    };
    let blob = null;
    const preparer = async () => {
      const t = ++tok; prete = false; blob = null; draw();
      D = await shareDict(lang);
      if (!me && typeof hadSession === 'function' && hadSession()) await supa().catch(() => null);
      if (!link) link = await ctrLink(rr, null, lang);
      if (t !== tok || !d.open) return;
      prete = true; draw();
      // Image de partage pour la page du lien et l'aperçu Facebook (envoyée pendant que la personne colle sa réponse)
      const b = await ctrShareImage(lang, rr, null, link).catch(() => null);
      if (t !== tok || !d.open || !b) return;
      blob = b; if (link) { ctrLinkImage(link, b, lang, rr, null); ctrLinkFaces(link); }
    };
    d.addEventListener('click', async e => {
      const b = e.target.closest('[data-rx]'); if (!b) return;
      const a = b.dataset.rx;
      if (SHARE_LANGS.includes(a)) { if (a !== lang) { lang = a; S.shareLang = a; saveS(); preparer(); } return; }
      if (a === 'copier') {
        if (!prete) return;
        const txt = texte();
        try { await navigator.clipboard.writeText(txt); toast(F('Réponse copiée : colle-la sous le post.')); }
        catch (er) { prompt('', txt); }
        if (window.CallItEtape) CallItEtape('partage/express/copie');
        return;
      }
      if (a === 'traits') { CTR.okd.delete(CTR.img); d.close(); render(); return; }
      if (a === 'image') {
        const bl = blob || await ctrShareImage(lang, rr, null, link).catch(() => null);
        if (!bl) { toast(F('Image pas encore prête, réessaie dans un instant.')); return; }
        const file = new File([bl], 'callit-centrage.jpg', { type: 'image/jpeg' });
        try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
        const u = URL.createObjectURL(bl), l = document.createElement('a'); l.href = u; l.download = 'callit-centrage.jpg'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      }
    });
    d.addEventListener('close', () => { tok++; d.remove(); });
    draw(); document.body.appendChild(d); d.showModal(); preparer();
  }
})();
