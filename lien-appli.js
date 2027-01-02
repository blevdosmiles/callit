/* CallIt! · La page partagée d'une analyse, dans l'appli du téléphone (#/partage/<code>, 01/01/2027).
   « Voir le lien » ouvrait le navigateur : on sortait de l'appli. C'est la vraie page du site (cloudflare/analyse.js), dans un cadre : ce que
   l'on voit est ce que voient les visiteurs, sans les invitations à ouvrir CallIt!. Le cadre n'a pas la mémoire de l'appli : elle lui donne à
   l'ouverture son thème et ce qui revient des écrans Défauts et Centrage, et la page demande à l'appli d'ouvrir ses liens (CallItAller).
   Le lien que l'on partage ou que l'on copie reste l'adresse publique (callitcards.com/<code>). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;
  const SITE = 'https://callitcards.com', CSP = (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || '';
  const CADRE_OK = /frame-src[^;]*https:\/\/callitcards\.com/.test(CSP);
  const code = () => (/^#\/?partage\/([a-z2-9]{5})(?=$|[/?])/.exec(ADR.hash) || [])[1] || '';
  window.CallItPartage = CADRE_OK; // sinon (très ancienne appli) le lien s'ouvre dehors, comme avant
  let root = null, cadre = null, ici = '', attente = 0;
  function quitter() { clearTimeout(attente); root = cadre = null; ici = ''; document.body.classList.remove('pl-on'); }
  // Rendu une seule fois, et seulement à la page de la même analyse
  const rendu = (k, c) => { try { const t = sessionStorage.getItem(k), o = JSON.parse(t || 'null'); if (!o || o.code !== c) return ''; sessionStorage.removeItem(k); return t; } catch (e) { return ''; } };
  function appareil() { // un seul avis par appareil, même quand le téléphone vide la mémoire du cadre
    try { let a = localStorage.getItem('callit.appareil') || ''; if (!/^[a-z0-9]{16,40}$/.test(a)) { a = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); localStorage.setItem('callit.appareil', a); } return a; } catch (e) { return ''; }
  }
  function rate() {
    clearTimeout(attente); cadre = null;
    root.querySelector('.pl-c').innerHTML = `<div class="pad"><div class="banner"><span style="flex:1">${esc(tr('Lecture impossible. Vérifie ta connexion.'))}</span><button class="btn small" data-pl="encore">${esc(tr('Réessayer'))}</button></div></div>`;
  }
  // Lien expiré (02/01/2027) : le serveur renvoyait vers l'accueil du site, montré dans le cadre, puis l'appli accusait la connexion
  function expire() {
    clearTimeout(attente); attente = 0; cadre = null;
    root.querySelector('.pl-c').innerHTML = `<div class="pad"><div class="banner"><span style="flex:1">${esc(tr('Ce lien d’analyse a expiré : il dure 7 jours.'))}</span></div></div>`;
    root.querySelector('[data-act="ctrshare"]').remove();
  }
  function monter(c) {
    quitter(); ici = c;
    app.innerHTML = `<div class="pl"><div class="top">${backBtn('#/analyses')}<h1 class="title">${esc(tr('Analyse partagée'))}</h1><button class="iconbtn" data-act="ctrshare" data-c="${c}" aria-label="${esc(tr('Partager'))}">${icon('share')}</button></div><div class="pl-c"></div></div>`;
    root = app.querySelector('.pl'); app.dataset.r = 'partage'; document.title = tr('Analyse partagée') + ' · CallIt!'; document.body.classList.add('pl-on');
    const o = { theme: document.documentElement.dataset.theme, appareil: appareil(), mien: load('liensAvis', []).some(x => x.code === c && x.cle), defauts: rendu('callit.defautsLien', c), centrage: rendu('callit.centrageLien', c) };
    const f = document.createElement('iframe'); f.title = tr('Analyse partagée'); f.allow = 'fullscreen';
    f.src = `${SITE}/${c}?l=${UI}#appli=${encodeURIComponent(JSON.stringify(o))}`; cadre = f; f.style.visibility = 'hidden'; root.querySelector('.pl-c').append(f); // montré quand la page s'annonce
    fetch(`${SITE}/api/analyse/${c}/la`, { cache: 'no-store' }).then(r => { if (r.status === 404 && cadre === f && attente) expire(); }, () => {});
    attente = setTimeout(() => { if (cadre === f) rate(); }, 20000);
    f.addEventListener('load', () => setTimeout(() => { if (cadre === f && attente) rate(); }, 1200)); // chargée sans s'annoncer : pas de réseau
  }
  // Le compte connecté, donné à la seule page de notre site : sinon elle propose « Se connecter » à quelqu'un qui l'est déjà (01/01/2027)
  async function donnerCompte(page) {
    if (!me && hadSession()) { await supa().catch(() => null); for (let i = 0; i < 50 && !me; i++) await new Promise(r => setTimeout(r, 100)); }
    page.postMessage({ type: 'callit-compte', jeton: await jetonCompte() }, SITE);
  }
  addEventListener('message', e => {
    if (!cadre || e.source !== cadre.contentWindow || e.origin !== SITE) return; const m = e.data || {};
    if (m.type === 'callit-lien-pret') { clearTimeout(attente); attente = 0; cadre.style.visibility = ''; donnerCompte(e.source); return; }
    if (m.type !== 'callit-lien-aller') return;
    let u; try { u = new URL(m.href); } catch (x) { return; }
    if (!/^https?:$/.test(u.protocol)) return;
    const h = u.origin === SITE && window.CallItEcranDuSite ? CallItEcranDuSite(u) : '';
    if (!h) { window.open(u.href, '_blank', 'noopener'); return; }
    if (/^#\/defauts\?/.test(h) && typeof m.moi === 'string' && m.moi.length < 50000) try { sessionStorage.setItem('callit.defautsMoi', m.moi); } catch (x) { /* stockage coupé */ }
    ADR.hash = h;
  });
  document.addEventListener('click', e => { if (root && e.target.closest && e.target.closest('[data-pl="encore"]')) monter(ici); });
  ecran(function () {
    const c = DB && S.face && code(); if (!c) { if (root) quitter(); return; }
    if (!NATIF) { location.replace(`/${c}?l=${UI}`); return true; }
    if (!CADRE_OK) { location.replace('#/analyses'); window.open(`${SITE}/${c}?l=${UI}`, '_blank', 'noopener'); return true; } // très ancienne appli
    if (!root || !app.contains(root) || ici !== c) monter(c);
    return true;
  });
  if (code()) render();
})();
