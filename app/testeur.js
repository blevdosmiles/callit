/* CallIt! · Devenir testeur : l'inscription et la ligne de l'accueil. */
'use strict';

/* Devenir testeur de l'appli téléphone : une adresse e-mail, enregistrée dans la table « testeurs » (écriture seule).
   On ajoute ensuite l'adresse à la liste de test Google Play (ou TestFlight pour l'iPhone, plus tard).
   Pas de lien Google Play sur l'écran : il ne marche qu'une fois l'adresse ajoutée à la liste du test, sinon Play affiche une erreur
   et le testeur croit que son inscription a raté (29/11). Le lien part par e-mail, avec l'ajout.
   L'inscription est gardée sur l'appareil : en revenant sur la page, on voit « Tu es inscrit » et non un formulaire vide. */
// Pays (29/11 : savoir d'où viennent les testeurs) : depuis le 01/12, plus de question, on envoie le pays déjà
// choisi dans l'appli (Réglages), un champ de moins à remplir.
// iPhone : lien public du test TestFlight (groupe « Testeurs CallIt », ouvert à tous), le même dans cloudflare/invitations.js.
// Vide (test fermé ou version expirée) : l'écran repasse à la liste d'attente avec l'adresse.
const TESTFLIGHT_LIEN = 'https://testflight.apple.com/join/TZBhsryK';
// Une adresse par langue, pour l'aperçu du lien (cloudflare/apercu-testeur.js)
const TESTEUR_LIEN = 'https://callitcards.com/' + (UI === 'fr' ? 'testeur' : UI === 'en' ? 'tester' : 'tester-' + UI);
let testerOs = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : 'android', testerBusy = false;
// Fonctions (et non const) : l'accueil peut s'afficher avant que cette partie du fichier soit lue
function testerDoneFor(os) { return (load('testeurInscrit', {}) || {})[os] || ''; }
// Le bandeau vert en haut de l'accueil (30/12/2026 : une simple ligne « donne pas trop envie » ; une phrase, sur deux lignes au téléphone) : pas dans l'appli téléphone (déjà installée), ni une fois inscrit sur cet appareil
function testerLigne() {
  if (window.CallItNatif || Object.values(load('testeurInscrit', {}) || {}).some(Boolean)) return '';
  return `<a class="tst-acc" href="#/testeur"><img class="nb" src="${surSite('accueil/neb-testeur.webp')}" alt="" decoding="async"><b>${tr('Fais partie des premiers testeurs et rejoins-nous !')}</b><i>${tr('Tester l’appli')}</i><img src="${surSite('accueil/testeur-' + (UI === 'fr' ? 'fr' : 'en') + '.webp')}" class="ph" width="260" height="320" alt="" decoding="async"></a>`;
}
function phoneIc() { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>'; }
// Les étapes en petites scènes, comme « Comment prendre ma photo » du Scanner (aide-photo.js les joue) ; 01/01/2027 : « les gens ne
// trouvent pas l'appli dans le store ». Un jeu de scènes par téléphone. Les mouvements sont dans aide-photo.css.
const TESTFLIGHT_APP = 'https://apps.apple.com/app/testflight/id899247664';
function testerScenes(os) {
  const tel = h => `<span class="tt-tel"><span class="tt-ecr">${h}</span></span>`, doigt = '<i class="tt-doigt a"></i>';
  const ok = `<span class="pho-ok a"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>`;
  const logo = '<b class="tt-logo" data-noi18n>Call<u>It!</u></b>', callit = '<img src="icons/icon.svg" alt="">';
  const avion = '<em><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3L3 10.5l7 3.5 3.5 7z"/><path d="M21 3L10 14"/></svg></em>';
  const installe = (ic, nom) => tel(`<span class="tt-app">${ic}<b data-noi18n>${nom}</b></span><span class="tt-bt tt-inst"><span class="a">${tr('Installer')}</span><i class="a"></i>${doigt}</span>`) + ok;
  const mail = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>';
  return os === 'ios' ? { cle: 'tt-ios', titre: 'Devenir testeur', style: testerFond(),
    textes: ['Installe TestFlight, l’appli gratuite d’Apple', 'Touche « Rejoindre le test iPhone »', 'Installe CallIt! depuis TestFlight'],
    scenes: [installe(avion, 'TestFlight'), tel(`${logo}<span class="tt-bt tt-vert">${tr('Rejoindre le test iPhone')}${doigt}</span>`) + ok, installe(callit, 'CallIt!')] }
  : { cle: 'tt-android', titre: 'Devenir testeur', style: testerFond(),
    textes: ['Laisse le Gmail de ton Play Store', 'Ouvre le lien reçu par e-mail, sous 48 h', 'Installe CallIt! depuis le Play Store'],
    scenes: [tel(`${logo}<span class="tt-champ"><span data-noi18n>nom@gmail.com</span><i class="a"></i></span><span class="tt-bt tt-vert">${tr('M’inscrire')}${doigt}</span>`) + ok,
      tel(`<span class="tt-mail a">${mail}<span><b data-noi18n>CallIt!</b><i></i></span></span><span class="tt-bt tt-vert tt-apres a">${tr('Devenir testeur')}${doigt}</span>`) + ok, installe(callit, 'CallIt!')] };
}
const testerFond = () => `background-image:url(${surSite('accueil/neb-testeur.webp')})`;
function viewTester() {
  const ios = testerOs === 'ios', mail = (typeof me !== 'undefined' && me && me.email) || '';
  const doneMail = testerDoneFor(testerOs), done = !!doneMail, tf = ios && TESTFLIGHT_LIEN;
  // Les 3 étapes, pour savoir tout de suite ce qui va se passer (01/12 : « plus simple »)
  // iPhone sans TestFlight (01/12) : on dit clairement qu'on s'inscrit sur une liste d'attente (lignes « ios » de la table testeurs)
  const steps = ios ? (tf ? ['Installe TestFlight, l’appli gratuite d’Apple.', 'Touche « Rejoindre le test iPhone ».', 'Installe CallIt! depuis TestFlight.']
    : ['Tu t’inscris sur la liste d’attente iPhone.', 'Dès que le test est ouvert, tu reçois un e-mail.', 'Tu installes CallIt! avec TestFlight, l’appli gratuite d’Apple.'])
    : ['Tu laisses ton adresse Gmail.', 'Sous 48 h, tu reçois un e-mail avec le lien.', 'Tu installes CallIt! depuis le Play Store.'];
  const invite = `<button type="button" class="linkbtn" data-act="testinvite">Inviter un ami</button>`;
  return `<div class="top">${backBtn()}<h1 class="title">Devenir testeur</h1></div>
  <div class="pad stack tst">
  <p class="tst-p">L’appli est encore en test : elle n’apparaît pas quand tu la cherches dans le store. Installe-la ici.</p>
  <div class="face" role="group" aria-label="Ton téléphone">${[['android', 'Android'], ['ios', 'iPhone']].map(([k, l]) => `<button type="button" data-act="testos" data-v="${k}" aria-pressed="${testerOs === k}">${l}</button>`).join('')}</div>
  ${tf || !done ? (tf || !ios) && window.CallItAidePhoto ? CallItAidePhoto.bloc(testerScenes(testerOs)) : `<ol class="tst-steps">${steps.map(t => `<li>${t}</li>`).join('')}</ol>` : ''}
  ${tf ? `<div class="panel stack" style="gap:12px"><div class="tst-row"><a class="btn primary" data-act="testflight" href="${esc(TESTFLIGHT_LIEN)}" target="_blank" rel="noopener">Rejoindre le test iPhone</a><span class="small" style="flex-basis:90px">Sans inscription.</span></div>
    <div class="tst-row"><a class="linkbtn" href="${TESTFLIGHT_APP}" target="_blank" rel="noopener">Installer TestFlight</a><span class="small">Si tu ne l’as pas encore.</span></div></div>`
  : done ? `<div class="panel stack" style="gap:10px"><b style="font-size:var(--t-l)">C’est noté, merci !</b>
    ${ios ? `<p style="font-size:var(--t-m);margin:0">Tu es sur la liste d’attente de l’appli iPhone avec l’adresse <b data-noi18n>${esc(doneMail)}</b>. <span>Tu n’as rien d’autre à faire pour l’instant.</span></p>
    <p style="font-size:var(--t-m);margin:0">On t’écrit dès que le test iPhone est ouvert.</p>`
    : `<p style="font-size:var(--t-m);margin:0">Ton inscription est bien enregistrée avec l’adresse <b data-noi18n>${esc(doneMail)}</b>. <span>Tu n’as rien d’autre à faire pour l’instant.</span></p>`}
    ${ios ? ''
    : `<p style="font-size:var(--t-m);margin:0">Dès que ton accès au test est ouvert, on t’envoie un e-mail avec le lien pour installer CallIt! depuis le Play Store.</p>`}
    <div class="tst-row">${invite}<button type="button" class="linkbtn" data-act="testautre">Inscrire une autre adresse</button></div></div>`
  : `<form class="panel stack" data-act="testeur" style="gap:10px">
    <label class="stack" style="gap:6px"><span class="tst-lbl"><b style="font-size:var(--t-m)">${ios ? 'Ton adresse e-mail' : 'Ton adresse Gmail'}</b>${ios ? '' : '<span class="small">celle du Play Store</span>'}</span>
    <input class="fld" type="email" name="email" required maxlength="254" autocomplete="email" value="${esc(mail)}" placeholder="${ios ? 'nom@exemple.com' : 'nom@gmail.com'}"></label>
    <div class="tst-row"><button class="btn primary"${testerBusy ? ' disabled' : ''}>${ios ? 'M’inscrire sur la liste' : 'M’inscrire'}</button><span class="small">${ios ? 'L’appli iPhone arrive bientôt.' : 'Gratuit, sans engagement.'}</span></div></form>`}
  ${ios ? '' : `<div class="note"><b>Bonus testeur :</b> 4 000 crédits de scan par mois pendant les tests (environ 400 analyses), avec la même adresse.</div>`}
  ${done && !tf ? '' : `<div class="tst-row">${invite}<span class="small">Plus on est de testeurs, plus vite l’appli sort.</span></div>`}
  ${tf ? '' : `<p class="small" style="margin:0">Ton adresse sert seulement au test de l’appli. Elle n’est ni vendue ni utilisée pour de la publicité. <a href="#/confidentialite/testeur">Données personnelles</a></p>`}
  </div>${tabs('')}`;
}
async function testerInvite() {
  const text = tr('Essaie l’appli CallIt! avant sa sortie, c’est gratuit :');
  try { if (navigator.share) { await navigator.share({ title: 'CallIt!', text, url: TESTEUR_LIEN }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(TESTEUR_LIEN); toast(tr('Lien copié')); } catch (er) { toast(TESTEUR_LIEN); }
}
async function sendTester(f) {
  const email = (f.email.value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) { toast(tr('Adresse e-mail invalide')); return; }
  testerBusy = true; render();
  try { await inscrireTesteur(email, testerOs, true); } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
  testerBusy = false; render();
}
// Enregistre une demande testeur (table « testeurs », écriture seule). Aussi appelée depuis la création de compte (case à cocher), une fois
// le code accepté (testerSuit, app/compte.js) : là, une erreur ne bloque pas le compte, elle est seulement dite.
async function inscrireTesteur(email, os, lever) {
  const pays = /^[A-Z]{2}$/.test(S.country || '') ? S.country : null;
  try {
    const c = await supa(); if (!c) throw new Error('hors ligne');
    const { error } = await c.from('testeurs').insert({ email, plateforme: os, langue: UI, pays });
    if (error && error.code !== '23505') throw error; // 23505 : déjà inscrit, c'est bon aussi
    const m = load('testeurInscrit', {}) || {}; m[os] = email; save('testeurInscrit', m);
    if (!lever) { render(); toast(tr(os === 'ios' ? (TESTFLIGHT_LIEN ? 'Ton inscription au test est faite : le lien iPhone arrive par e-mail.' : 'Tu es aussi sur la liste d’attente de l’appli iPhone.') : 'Ton inscription au test est faite : le lien arrive par e-mail sous 48 h.')); } // depuis le compte
    if (!error) fetch(SHARE_API + '/api/alerte', { method: 'POST', keepalive: true }).catch(() => {}); // prévient l'équipe sur son téléphone
  } catch (er) { if (lever) throw er; toast(tr('Inscription au test impossible pour le moment. Réessaie depuis « Devenir testeur ».')); }
}
// Vide sur ordinateur : rien n'y dit quel téléphone a la personne
function testerOsAppareil() { return /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : ''; }
