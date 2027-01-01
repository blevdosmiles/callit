/* CallIt! · Pages « Gratuit » et « Données personnelles ». */
'use strict';

/* « Pourquoi c'est gratuit ? » (#/gratuit, demande du 13/12/2026) : d'où vient l'argent, en 4 points, menu ☰ > Aide.
   Pas de prix du Pro tant qu'il n'est pas en vente ; rien sur des « stats anonymes » tant que rien n'existe. */
function viewGratuit() {
  const M = '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>';
  const ic = p => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const rows = [
    ['green', ic('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'), 'Les liens partenaires', 'Quand tu achètes sur eBay ou Amazon par un lien marqué « lien partenaire », le site nous reverse une petite commission. Tu paies exactement le même prix.'],
    ['calme:#0a5a7a', ic('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M14 19a4 4 0 0 1 7 0"/>'), 'Tout le monde est montré', 'On affiche tous les sites et toutes les boutiques, qu’ils nous paient ou non.'],
    ['calme:#6b4fa3', ic('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'), 'Tes données restent à toi', 'On ne vend jamais tes données, ta collection ni tes envies. Pas de publicité ciblée. <a href="#/confidentialite">Données personnelles</a>'],
    ['calme:#b07a0c', ic('<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="4"/>'), 'Les analyses de carte', 'Chaque analyse nous coûte un peu. Des crédits sont offerts chaque mois à tous les comptes ; une formule Pro, facultative, viendra plus tard pour ceux qui en font beaucoup.'],
  ];
  const sw = c => /^calme:/.test(c) ? `<span class="hl-sw sw-calme" style="--c:${c.slice(6)}">` : `<span class="hl-sw sw-${c}">`;
  return `<div class="top">${backBtn()}<h1 class="title">Pourquoi c’est gratuit ?</h1></div>
  <div class="pad gr-wrap">
    <div class="gr-lead"><p class="gr-big">Fait par un collectionneur,<br>pour les collectionneurs.</p>
    <p class="gr-sub">${F('{0} est gratuit et le restera pour l’essentiel : cote, collection, centrage, recherche.', M)}<br>${F('Voici d’où vient l’argent qui le fait tourner.')}</p></div>
    <div class="gr-list">${rows.map(([c, i, t, d]) => `<div class="gr-row">${sw(c)}${i}</span><div><b>${t}</b><p>${d}</p></div></div>`).join('')}</div>
    <p class="gr-foot">Une question ? <a href="mailto:request@callitcards.com">request@callitcards.com</a></p>
  </div>${tabs('')}`;
}
/* Données personnelles (#/confidentialite, #/confidentialite/<partie>) : le texte de la page publique du site, dans la langue de l'appli
   (outils/confidentialite.py). Un seul texte à tenir à jour, l'appli n'a pas le sien ; l'appli des stores le lit sur le site. */
const CONFID = { lg: '', html: '', rate: false, vu: false }; // vu : arrivé sur la partie demandée, on ne la fait plus défiler
function confidLire() {
  const lg = CONFID.lg = UI; CONFID.html = ''; CONFID.rate = false;
  fetch(surSite('confidentialite' + (lg === 'fr' ? '' : '-' + lg) + '.html')).then(r => r.ok ? r.text() : Promise.reject(new Error(r.status))).then(t => {
    if (CONFID.lg === lg) CONFID.html = new DOMParser().parseFromString(t, 'text/html').querySelector('[data-texte]').innerHTML.replace(/href="#/g, 'data-act="confid" href="#/confidentialite/');
  }).catch(() => { if (CONFID.lg === lg) CONFID.rate = true; }).then(() => { if (CONFID.lg === lg && parseHash().parts[0] === 'confidentialite') render(true); });
}
function viewPrivacy() {
  if (CONFID.lg !== UI) confidLire();
  return `<div class="top">${backBtn()}<h1 class="title">Données personnelles</h1></div>
  ${CONFID.html ? `<div class="pad legal" data-noi18n>${CONFID.html}</div>`
    : CONFID.rate ? '<div class="pad"><div class="banner"><span style="flex:1">Lecture impossible. Vérifie ta connexion.</span><button class="btn small" data-act="confidlire">Réessayer</button></div></div>'
    : '<div class="pad small">Chargement…</div>'}${tabs('')}`;
}
function confidVers(id, doux) {
  const p = id && app.querySelector('.legal section#' + CSS.escape(id));
  if (p) p.scrollIntoView({ behavior: doux && !calmMotion() ? 'smooth' : 'auto', block: 'start' });
}
