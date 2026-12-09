/* CallIt! · Mesurer le centrage sur les photos d'une annonce eBay (04/12/2026, maquette apercus/centrage-annonce-ebay).
   - Fiche d'une carte, bloc « Sur eBay » : les annonces les moins chères avec leur photo et « Mesurer ».
   - « Vérifier une annonce eBay » (#/annonce, ouverte par Partager depuis l'appli eBay) : les photos de l'annonce
     et « Mesurer le centrage ».
   - La photo choisie s'ouvre dans « Mesurer le centrage » (#/centrage) : même calage, mêmes traits, même réglage.
   Les photos viennent de l'API officielle d'eBay (cloudflare/ebay.js). Licence eBay (lue le 04/12/2026) : on peut s'en servir
   le temps de la mesure, pas les garder ni les diffuser. Donc : pas de sauvegarde sur l'appareil (redresse.js), pas d'image
   partagée, pas d'Analyse complète ni de publication dans Social avec la photo d'un vendeur ; seuls les chiffres s'affichent.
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

  // Annonces lues (numéro → réponse du serveur), le temps de la visite seulement
  const LUES = new Map();
  function lire(id, dom) {
    const k = id + '|' + (dom || '');
    if (!LUES.has(k)) LUES.set(k, fetch(api('/api/ebay/annonce?' + new URLSearchParams({ id, m: dom || (COUNTRY[S.country] || COUNTRY.FR).ebay })))
      .then(r => r.ok ? r.json() : r.json().then(e => ({ erreur: e.erreur || 'eBay' }), () => ({ erreur: 'eBay' })))
      .catch(() => ({ erreur: 'réseau' })));
    return LUES.get(k);
  }

  /* ---------- L'annonce en cours de mesure ----------
     AP.on : la photo affichée dans #/centrage est celle d'un vendeur. idx : photo choisie pour chaque face. */
  const AP = { on: false, a: null, key: '', idx: {}, img: null };
  const actif = () => AP.on && ROUTE() === 'centrage';

  async function mesurer(a, i, key) {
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
      <div class="ap-band-l">${plus ? `<div class="ap-vigns">${vign}</div>` : ''}<div class="ap-band-t"><b>${F('Photo du vendeur')}${a.prix ? ` · ${esc(moneyR(a.prix, a.devise))}` : ''}</b>${plus ? `<span class="small">${F(CTR.side === 'verso' ? 'Touche la photo du dos pour la mesurer.' : 'Touche une autre photo pour la mesurer.')}</span>` : ''}</div></div>
      ${calage ? '' : `${l ? `<div class="ap-act"><a class="btn small" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${F('Voir l’annonce sur eBay')}</a><span class="small">${esc(linkTag(l))}</span></div>` : ''}
      <div class="small">${F('Mesuré sur la photo du vendeur : une photo penchée ou recadrée fausse la mesure. Rien n’est gardé.')}</div>`}
    </div>`;
  }
  // Ce qui ne va pas avec la photo d'un vendeur : la partager, l'ajouter à sa collection, l'analyser ou la publier
  const RETIRER = ['[data-act="ctrshare"]', '[data-act="ctradd"]', '[data-act="ctrscanana"]', '[data-act="ctrcompte"]', '.ctr-graders', 'a.ctr-choix[href^="#/analyse"]', 'a.btn[href^="#/analyse"]'];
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
  function lignes(liste, devise, key) {
    if (!liste || !liste.length) return '';
    return `<div class="ap-lignes">${liste.map(x => `<div class="ap-ligne"><img src="${esc(x.image)}" alt="" loading="lazy">
      <div class="ap-l-t"><b class="num">${esc(moneyR(x.prix, devise))}</b><span class="small">${esc(x.titre)}</span></div>
      <button type="button" class="btn small" data-ap-item="${esc(x.id)}" data-ap-key="${esc(key || '')}">${F('Mesurer')}</button></div>`).join('')}</div>`;
  }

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

  window.CallItAnnonce = {
    depuisEcran,    // bulle Android (bulle.js)
    actif,          // redresse.js : pas de sauvegarde sur l'appareil pendant la mesure d'une photo de vendeur
    lignes,         // fiche (app.js, loadEbay)
    blocAnnonce,    // « Vérifier une annonce eBay » (encheres.js)
    lire, numeroDe, domaineDe,
  };
})();
