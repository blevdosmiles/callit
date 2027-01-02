/* CallIt! · Compte : connexion par mail, synchronisation, notifications. */
'use strict';

// Sans compte, le bouton de l'analyse complète n'existe pas : on dit pourquoi et on propose le compte gratuit
const sessionGardee = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch (e) { return false; } };
const membre = () => !!(me || sessionGardee()); // déjà connecté, ou session gardée qui se rouvre

/* ---------- Comptes (Supabase) : connexion par lien e-mail, collection synchronisée ---------- */
// Adresse et clé publique du projet Supabase (faites pour être dans l'appli ; la sécurité vient des règles RLS)
const SUPA = { url: 'https://gumeodpxjyjtkihynnsu.supabase.co', key: 'sb_publishable_y02CYGCGjZsO-PkMXFo5-w_ApGd1ilc' };
let sb = null, me = null, syncT = null, syncing = false, lastSync = load('lastSync', null);
let deletedIds = load('deletedIds', []);
const acctReady = () => !!(SUPA.url && SUPA.key);
async function supa() {
  if (sb || !acctReady()) return sb;
  if (!window.supabase) await loadScript('vendor/supabase/supabase.js');
  sb = window.supabase.createClient(SUPA.url, SUPA.key, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true, autoRefreshToken: true } });
  let vu = ''; // la personne pour qui l'écran a été dessiné en dernier
  sb.auth.onAuthStateChange((ev, session) => {
    const was = me; me = session ? session.user : null;
    if (me && !was) { save('dejaCompte', true); syncNow(true); setTimeout(() => avisRattacher().then(sauveAttente).then(lienSuit), 1500); checkStatsAdmin(); savePushToken(); codeOublie(); setTimeout(testerSuit, 0); setTimeout(() => dispatchEvent(new Event('callit:connecte')), 0);
      const ret = document.querySelector('dialog .cpt-code') ? '' : load('retourConnexion', ''); if (ret) { save('retourConnexion', ''); if (location.hash !== ret) location.hash = ret; } }
    if (!me) { statsAdmin = false; STATS = null; }
    if (ev === 'SIGNED_OUT') me = null;
    // Personne n'est connecté, ou c'est toujours la même personne : rien n'a changé à l'écran (30/12/2026, l'accueil était redessiné deux fois pour rien)
    if (/^(#\/?)?$/.test(location.hash) && vu === (me ? me.id : '') && /^(INITIAL_SESSION|TOKEN_REFRESHED|SIGNED_IN|SIGNED_OUT)$/.test(ev)) return;
    vu = me ? me.id : ''; render();
  });
  const { data } = await sb.auth.getSession(); me = data.session ? data.session.user : null;
  if (me) { checkStatsAdmin(); setTimeout(avisAlerte, 4000); }
  if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
  return sb;
}
/* Notifications sur le téléphone : l'appli Android/iPhone (mobile/natif/natif.js) donne un jeton Firebase ;
   on le range dans le compte (table appareils) pour que le serveur puisse prévenir ce téléphone. */
async function savePushToken() {
  let jeton = null; try { jeton = localStorage.getItem('callit.push'); } catch (e) { /* stockage indisponible */ }
  if (!jeton || !me || !sb) return;
  const plateforme = (window.CallItNatif && window.CallItNatif.plateforme) === 'ios' ? 'ios' : 'android';
  try { await sb.from('appareils').upsert({ user_id: me.id, jeton, plateforme, langue: UI, types: pushTypesOn(), maj: new Date().toISOString() }); } catch (e) { /* réessayé à la prochaine connexion */ }
}
/* Types de notifications : chacun choisit les siens. Une notification coupée depuis 30 jours est
   proposée de nouveau, une seule fois par mois, en bas des Réglages et sur l'accueil. */
const PUSH_TYPES = [
  ['cartes', 'Cartes recherchées', 'Quand on trouve une carte de tes envies.'],
  ['avis', 'Avis sur mes analyses', 'Quand des visiteurs donnent leur avis sur ta carte.'],
  ['messages', 'Messages', 'Quand un membre t’écrit.'],
  ['sorties', 'Sorties Pokémon', 'Quand une nouvelle extension ou un coffret est annoncé.'],
  ['nouveautes', 'Nouveautés CallIt!', 'Rarement : une nouvelle fonction utile.']
];
const pushPrefs = () => load('pushTypes', {}); // { avis: { off: 1764423000000 } } : seules les notifications coupées y sont
const pushTypesOn = () => { const p = pushPrefs(); return PUSH_TYPES.map(t => t[0]).filter(k => !p[k]); };
function pushSetType(k, on) {
  const p = pushPrefs(); if (on) delete p[k]; else p[k] = { off: Date.now() };
  save('pushTypes', p); savePushToken();
}
const MOIS = 30 * 864e5;
function pushSuggest() { // une notification coupée depuis 30 jours, si on n'en a rien proposé ce mois-ci
  let on = false; try { on = !!localStorage.getItem('callit.push'); } catch (e) { /* stockage indisponible */ }
  if (!pushOk() || !on || Date.now() - load('pushSuggestAt', 0) < MOIS) return null;
  const p = pushPrefs(); return PUSH_TYPES.find(t => p[t[0]] && Date.now() - p[t[0]].off > MOIS) || null;
}
function pushSuggestBanner() {
  const t = pushSuggest(); if (!t) return '';
  return `<div class="pad" style="margin-top:12px"><div class="banner short"><div style="flex:1"><b>${tr('Remettre « {0} » ?').replace('{0}', tr(t[1]))}</b><div class="small">${tr(t[2])}</div></div><button class="btn small primary" data-act="pushtype1" data-k="${t[0]}">${tr('Remettre')}</button><button class="iconbtn" data-act="pushsuggestno" aria-label="${tr('Fermer')}">✕</button></div></div>`;
}
window.addEventListener('callit:push', () => { savePushToken(); });
// Réglages : n'apparaît que dans l'appli du téléphone, une fois Firebase branché (PUSH_PRET dans natif.js)
const pushOk = () => !!(window.CallItNatif && window.CallItNatif.notifications && window.CallItNatif.notifications.pret);
// Activer (Réglages, et bandeau de l'accueil dans maj.js) : le téléphone demande l'autorisation, puis on le dit
const pushActiver = () => window.CallItNatif.notifications.activer().then(r => { toast(tr(r.ok ? 'Alertes activées' : 'Les notifications sont refusées dans les réglages du téléphone.')); render(); return r.ok; });
const hadSession = () => { try { return Object.keys(localStorage).some(k => /^sb-.*-auth-token/.test(k)); } catch (e) { return false; } };
function syncSoon() { // après chaque changement de la collection, des envies ou des decks
  const L = window.CallItListeEnvies; if (L) L.arrivees();
  if (me) { clearTimeout(syncT); syncT = setTimeout(() => syncNow(false), 1500); }
  if (L) L.suivre();
}
async function syncNow(full) {
  if (!me || syncing) return; syncing = true;
  try {
    const rows = [...collection.map(it => ({ id: it.id, kind: 'card', data: it, deleted: false })), ...sealedCol.map(it => ({ id: it.id, kind: 'sealed', data: it, deleted: false })), ...wish.items.map(it => ({ id: it.id, kind: 'wish', data: it, deleted: false })), ...wish.folders.map(f => ({ id: f.id, kind: 'folder', data: f, deleted: false })), ...myDecks.map(d => ({ id: d.id, kind: 'deck', data: d, deleted: false })), ...deletedIds.map(d => ({ id: d.id, kind: d.kind, data: {}, deleted: true }))]
      .map(r => Object.assign(r, { user_id: me.id, updated_at: new Date().toISOString() }));
    if (full) {
      // À la connexion : on récupère le compte et on fusionne (rien n'est perdu d'un côté ni de l'autre)
      const { data, error } = await sb.from('collection_items').select('id,kind,data,deleted'); if (error) throw error;
      const gone = new Set(data.filter(r => r.deleted).map(r => r.id)), haveC = new Set(collection.map(x => x.id)), haveS = new Set(sealedCol.map(x => x.id));
      let added = 0;
      for (const r0 of data) { if (r0.deleted) continue; const r = Object.assign({}, r0, { data: cleanRow(r0.data, r0.kind) }); if (!r.data) continue; if (r.kind === 'card' && !haveC.has(r.id) && knownKey(r.data.key)) { collection.push(r.data); added++; } if (r.kind === 'sealed' && !haveS.has(r.id)) { sealedCol.push(r.data); added++; } if (r.kind === 'folder' && !wish.folders.some(f => f.id === r.id)) wish.folders.push(r.data); if (r.kind === 'deck' && !myDecks.some(d => d.id === r.id)) { myDecks.push(r.data); added++; } if (r.kind === 'wish' && !wish.items.some(x => x.id === r.id && x.key)) { if (!wish.items.some(x => x.key === r.data.key)) { wish.items.push(r.data); added++; } } }
      wish.items = wish.items.filter(x => !gone.has(x.id)); wish.folders = wish.folders.filter(f => f.id === 'f0' || !gone.has(f.id)); save('wish', wish);
      collection = collection.filter(x => !gone.has(x.id)); sealedCol = sealedCol.filter(x => !gone.has(x.id));
      myDecks = myDecks.filter(x => !gone.has(x.id)); save('decks', myDecks); save('collection', collection); save('sealed', sealedCol);
      if (added) toast(pl(added, 'élément récupéré', 'éléments récupérés') + ' depuis ton compte');
    }
    if (rows.length) { const { error } = await sb.from('collection_items').upsert(rows); if (error) throw error; }
    deletedIds = []; save('deletedIds', []); lastSync = new Date().toISOString(); save('lastSync', lastSync);
  } catch (e) { toast('Synchronisation impossible pour le moment'); }
  syncing = false; render();
}
const markDeleted = (id, kind) => { deletedIds.push({ id, kind }); save('deletedIds', deletedIds); };
/* Compte des examinateurs de Google et d'Apple : ils ne reçoivent pas nos e-mails, il leur faut un accès qui marche à chaque fois.
   Pour cette seule adresse, aucun e-mail ne part et le champ du code attend le mot de passe du compte, vérifié par Supabase
   (jamais écrit ici ; il est dans la Play Console et App Store Connect). Supprimer le compte dans Supabase ferme l'accès. */
const COMPTE_EXAMEN = 'verification@callitcards.com';
const estExamen = em => String(em || '').trim().toLowerCase() === COMPTE_EXAMEN;
// « Me connecter » (30/11/2026) : ne crée pas de compte. Une adresse inconnue (faute de frappe) le dit au lieu de créer un 2e compte vide.
// Rend '' quand l'e-mail est parti, sinon la raison (compteErreur) : « attends » = un code vient de partir à cette adresse, « plein » = trop d'e-mails
// ou panne chez nous, « hors » = pas de réseau, « rate » = adresse refusée
async function sendMagicLink(email, connecter) {
  if (estExamen(email)) { save('codeAttente', { e: COMPTE_EXAMEN, t: Date.now() }); acctInconnu = ''; return ''; }
  const c = await supa().catch(() => null); if (!c) return 'hors';
  const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: !connecter, emailRedirectTo: window.CallItNatif ? 'callit://auth' : location.origin + location.pathname, data: { lang: UI, ...(load('lienAttente', '') ? { garder: load('lienAttente', '') } : {}) } } });
  if (error && connecter && (error.code === 'otp_disabled' || /signups not allowed/i.test(error.message || ''))) { codeOublie(); acctInconnu = email; return 'inconnu'; }
  // Même adresse redonnée dans la minute : le code déjà reçu marche encore, on montre où le taper au lieu de bloquer (02/01/2027)
  if (error && /after \d+ sec/i.test(error.message || '') && codePour() !== email) { save('codeAttente', { e: email, t: Date.now() }); acctInconnu = ''; return 'deja'; }
  if (error) { const n = error.status || 0; return /after \d+ sec/i.test(error.message || '') ? 'attends' : !n ? 'hors' : n === 429 || n >= 500 ? 'plein' : 'rate'; }
  save('codeAttente', { e: email, t: Date.now() }); acctInconnu = ''; if (/^#\/stats/.test(location.hash)) save('retourConnexion', '#/stats'); return '';
}
/* Code reçu par e-mail (31/12/2026 : « se connecter sans quitter l'écran et valider son compte également sans ») : on le tape là où on
   l'a demandé, dans Réglages ou dans la feuille posée sur la page (feuilleCompte, social.js). Le bouton de l'e-mail marche toujours.
   L'adresse est gardée une heure, comme le code : la page peut être rechargée pendant qu'on lit ses e-mails. */
const codePour = () => { const a = me ? null : load('codeAttente', null); return a && Date.now() - a.t < 36e5 ? a.e : ''; };
const codeOublie = () => { codeTape = ''; if (load('codeAttente', null)) save('codeAttente', null); };
let codeTape = ''; // chiffres déjà tapés : gardés si l'écran est redessiné
const CODE_LONG = 8; // chiffres du code (Supabase, « Email OTP length ») : tapé ou collé en entier, il part sans toucher le bouton
document.addEventListener('input', e => {
  const f = e.target.name === 'code' && e.target.closest('.cpt-code'); if (!f) return;
  if (estExamen(f.dataset.em)) return;
  codeTape = e.target.value; if (codeTape.replace(/\D/g, '').length === CODE_LONG && !f.querySelector('.btn.primary').disabled) compteValider(f);
});
const codeVise = () => { const x = document.querySelector('dialog[open] .cpt-code input') || document.querySelector('.cpt-code input'); if (x) x.focus(); };
const codeDit = t => { const x = document.querySelector('dialog[open] .cpt-err') || document.querySelector('.cpt-err'); if (x) x.textContent = t; };
const compteErreur = (r, em) => F({ inconnu: 'Aucun compte avec {0}. Vérifie l’adresse, ou touche « Créer mon compte ».', attends: 'Un code vient de partir. Attends une minute avant d’en demander un autre.', deja: 'Un code est déjà parti : tape-le ici.', plein: 'Envoi impossible. Réessaie plus tard.', hors: 'Pas envoyé : vérifie ta connexion et réessaie.' }[r] || 'Envoi impossible : vérifie l’adresse', em);
function compteCode(em) {
  if (estExamen(em)) return `<form class="stack cpt-code" data-form="cptcode" data-em="${esc(em)}" style="gap:12px"><b class="atouts-t">${F('Ton code')}</b>
    <div class="row" style="gap:8px"><input class="fld" type="password" name="code" autocomplete="off" placeholder="${F('Ton code')}" aria-label="${F('Ton code')}" required><button class="btn primary" style="flex:none">${F('Valider le code')}</button></div>
    <div class="cpt-err small" role="status"></div>
    <button type="button" class="linkbtn" data-act="cptadresse">${F('Changer d’adresse')}</button></form>`;
  return `<form class="stack cpt-code" data-form="cptcode" data-em="${esc(em)}" style="gap:12px"><div><b class="atouts-t">${F('Regarde tes e-mails')}</b><div class="small">${F('Code envoyé à {0}.', `<b data-noi18n>${esc(em)}</b>`)} ${F('Pense à regarder dans les indésirables.')}</div></div>
    <div class="row" style="gap:8px"><input class="fld num" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="14" value="${esc(codeTape)}" placeholder="${F('Ton code')}" aria-label="${F('Ton code')}" required><button class="btn primary" style="flex:none">${F('Valider le code')}</button></div>
    <div class="cpt-err small" role="status"></div>
    <div class="row" style="gap:8px 24px;flex-wrap:wrap"><button type="button" class="linkbtn" data-act="cptrenvoi">${F('Renvoyer un code')}</button><button type="button" class="linkbtn" data-act="cptadresse">${F('Changer d’adresse')}</button></div></form>`;
}
async function compteValider(f) {
  const examen = estExamen(f.dataset.em), code = examen ? f.code.value.trim() : f.code.value.replace(/\D/g, ''), b = f.querySelector('.btn.primary');
  if (code.length < 6) { codeDit(F('Tape les chiffres reçus par e-mail.')); f.code.focus(); return; }
  // Dans une feuille : la page dessous reste, on n'ira nulle part une fois connecté
  const ret = load('retourConnexion', ''), ici = !!f.closest('dialog'); if (ici) save('retourConnexion', '');
  b.disabled = true; codeDit('');
  const c = await supa().catch(() => null), r = c ? await (examen ? c.auth.signInWithPassword({ email: COMPTE_EXAMEN, password: code }) : c.auth.verifyOtp({ email: f.dataset.em, token: code, type: 'email' })).catch(e => ({ error: e })) : { error: {} };
  if (!r.error) return; // la suite part de onAuthStateChange : la feuille se ferme, ou Réglages montre le compte
  if (ici) save('retourConnexion', ret);
  const n = r.error.status || 0; b.disabled = false; if (f.isConnected) f.code.select();
  codeDit(F(n === 429 ? 'Trop d’essais. Attends quelques minutes.' : n >= 400 && n < 500 ? 'Ce code ne marche pas. Vérifie-le, ou demande un nouveau code.' : 'Pas de connexion. Réessaie.'));
}
/* Demander un compte sans quitter la page (31/12/2026 : « c'est génial je valide ») : une feuille par-dessus, puis la suite repart d'elle-même.
   o : pour = la raison en une ligne, apres = la suite, retour = la page rouverte par le bouton de l'e-mail, cm = « connecter » si c'est ce bouton.
   La feuille est dans social.js ; pas encore chargée : Réglages, comme avant */
function demandeCompte(o) {
  if (window.CallItSocial && CallItSocial.compte) return CallItSocial.compte({ pour: '', ...o });
  save('retourConnexion', o.retour || location.hash); acctMode = o.cm || 'creer'; acctVoir = true; acctInconnu = ''; location.hash = '#/reglages';
}
let acctOuvert = false; // Réglages : bloc du compte déplié (06/12/2026)
let acctAdresse = '', acctInconnu = '', acctMode = 'creer', acctVoir = false, lienCompteVu = false; // lienCompteVu : ancien lien partagé vers #/reglages, compte montré une fois
// Liens « Créer mon compte » / « Me connecter » partout dans l'appli : la même feuille (demandeCompte), avec ce choix en vert ; data-pour = la raison.
// Sur Réglages, le bloc du compte s'ouvre sur place. (data-cm sert aussi d'identifiant Cardmarket sur #hist : seules les valeurs creer / connecter comptent ici)
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-cm="creer"],[data-cm="connecter"],a[href^="#/reglages?compte="]'); if (!el) return;
  const cm = el.dataset.cm || el.getAttribute('href').split('=')[1];
  if (!me && el.matches('a[href^="#/reglages"]') && !location.hash.startsWith('#/reglages')) { e.preventDefault(); e.stopPropagation(); demandeCompte({ cm, pour: tr(el.dataset.pour || ''), retour: el.dataset.retour }); return; }
  acctMode = cm; acctVoir = true; acctInconnu = '';
}, true);
// Case « Tester aussi l'appli » sous l'adresse du compte (01/12/2026) : pas dans l'appli téléphone (déjà installée), ni si cette adresse est
// déjà inscrite. Sur ordinateur, on ne sait pas quel téléphone a la personne : elle le choisit sur la même ligne (02/01/2027).
function testerCase() {
  const os = testerOsAppareil();
  if (window.CallItNatif || (os ? testerDoneFor(os) : testerDoneFor('android') || testerDoneFor('ios'))) return '';
  const pq = '<span class="small tst-pq">L’appli sans passer par le navigateur, et elle sort plus vite grâce à toi.</span>';
  if (!os) return `<div class="tst-case tst-ordi"><label><input type="checkbox" name="testeur"><span>Tester aussi l’appli</span></label><span class="tst-os" role="radiogroup" aria-label="Ton téléphone">${[['android', 'Android (Gmail)'], ['ios', 'iPhone']].map(([k, n], i) => `<label><input type="radio" name="testeurOs" value="${k}"${i ? '' : ' checked'}><span data-noi18n>${n}</span></label>`).join('')}</span>${pq}</div>`;
  return `<label class="tst-case"><input type="checkbox" name="testeur"><span>${os === 'ios' ? (TESTFLIGHT_LIEN ? 'Recevoir aussi le lien du test iPhone' : 'M’inscrire aussi sur la liste d’attente de l’appli iPhone') : `Tester aussi l’appli Android <span class="small">(adresse Gmail)</span>`}${pq}</span></label>`;
}
// Choisir son téléphone, c'est vouloir tester : la case se coche
document.addEventListener('change', e => { if (e.target.name === 'testeurOs') e.target.form.testeur.checked = true; });
/* L'inscription au test ne part qu'une fois l'adresse prouvée, par le code ou par le bouton de l'e-mail (02/01/2027) : avant, une adresse
   mal tapée était inscrite quand même. Gardée sur l'appareil entre-temps, un jour au plus, comme la page peut être rechargée. */
function testerNote(f, em) {
  const os = f.testeur && f.testeur.checked ? testerOsAppareil() || f.testeurOs.value : '';
  if (os || load('testeurAttente', null)) save('testeurAttente', os ? { e: em.toLowerCase(), os, t: Date.now() } : null);
}
function testerSuit() {
  const a = load('testeurAttente', null); if (!a || !me) return;
  save('testeurAttente', null);
  if (Date.now() - a.t < 864e5 && a.e === String(me.email || '').toLowerCase()) inscrireTesteur(a.e, a.os);
}
function accountPanel() {
  if (!acctReady()) return `<div class="pad"><div class="note">Les comptes gratuits arrivent très bientôt : ta collection sera sauvegardée et retrouvée sur tous tes appareils.</div></div>`;
  if (me) return `<div class="pad"><div class="panel stack" style="gap:10px"><div class="between"><b style="font-size:var(--t-m)">Mon compte</b><span class="lg" style="font-size:var(--t-s);padding:2px 8px">gratuit</span></div>
    <div class="sub">Connecté : <b>${esc(me.email || '')}</b></div>
    <div class="small">${syncing ? 'Synchronisation…' : lastSync ? 'Collection sauvegardée · ' + new Date(lastSync).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }) : 'Pas encore synchronisée'}</div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small" data-act="syncnow">Synchroniser</button><button class="btn small" data-act="logout">Se déconnecter</button></div>
    <div class="small"><a href="#/confidentialite">Données personnelles</a> · <a href="#" data-act="delacct">Supprimer mon compte</a></div>
    ${statsAdmin ? `<a class="btn small" href="#/stats" style="align-self:flex-start">${icon('chart', 14)} Statistiques de CallIt!</a><a class="btn small" href="#/messages" style="align-self:flex-start">Messages reçus</a><a class="btn small" href="#/salles/moderation" style="align-self:flex-start">Signalements</a>` : ''}</div></div>`;
  // Deux choix visibles (30/11/2026, demandé) : « Créer mon compte » et « Me connecter », sous la même adresse.
  // Le bouton vert est celui qu'on est venu chercher (« Me connecter » touché ailleurs dans l'appli = vert ici).
  const cx = acctMode === 'connecter';
  const bC = `<button class="btn${cx ? '' : ' primary'}" style="height:44px" value="creer">Créer mon compte</button>`, bX = `<button class="btn${cx ? ' primary' : ''}" style="height:44px" value="connecter">Me connecter</button>`;
  // Réglages (06/12/2026) : replié en une ligne tant qu'on ne l'a pas demandé, pour voir tout de suite les réglages
  const plie = location.hash.startsWith('#/reglages') && !acctOuvert && !acctVoir && !codePour() && !acctInconnu;
  // Cet appareil a déjà eu un compte (déconnecté depuis) : la ligne propose de se connecter, pas d'en créer un autre (02/01/2027)
  const deja = load('dejaCompte', false);
  if (plie) return `<div class="pad" id="compte"><button class="panel rg-compte" data-act="acctouvrir" aria-expanded="false"><span class="rg-ic" style="--c:#0a7a44" aria-hidden="true">${icon('user', 18)}</span><span class="rg-t"><b>${deja ? 'Ton compte gratuit' : 'Crée ton compte gratuit'}</b><span class="small">${deja ? 'Ta collection t’attend' : 'Ta collection partout, l’Analyse complète, le Social'}</span></span><span class="btn small primary" aria-hidden="true">${deja ? 'Me connecter' : 'Créer'}</span></button></div>`;
  const em = codePour();
  if (em) return `<div class="pad" id="compte"><div class="panel stack" style="gap:12px">${compteCode(em)}<div class="small"><a href="#/confidentialite">Données personnelles</a></div></div></div>`;
  return `<div class="pad" id="compte"><div class="panel stack" style="gap:10px"><b style="font-size:var(--t-m)">Ton compte gratuit</b>
    ${compteAtouts()}<div class="small">Sans mot de passe : un code par e‑mail suffit.</div>
    ${acctInconnu ? `<div class="note">Aucun compte avec <b>${esc(acctInconnu)}</b>. Vérifie l’adresse, ou touche « Créer mon compte ».</div>` : ''}
    <form class="stack" style="gap:8px" data-act="magic"><input class="fld" style="height:44px;max-width:440px" type="email" name="email" required autocomplete="email" placeholder="ton@email.fr" value="${esc(acctInconnu || acctAdresse || '')}">${testerCase()}<div class="row" style="gap:8px;flex-wrap:wrap">${cx ? bX + bC : bC + bX}</div></form>
    <div class="small"><a href="#/confidentialite">Données personnelles</a></div></div></div>`;

}
// Ce que le compte gratuit débloque (05/12/2026 : « un truc aguicheur sur tout ce que ça permet de faire ») :
// dans Réglages › Compte et dans la fenêtre « Rejoins les Graders » du Social. Seulement des choses vraies aujourd'hui.
function compteAtouts() {
  const l = [['#0a7a44', 'coll', 'Ta collection sur tous tes appareils'], ['#3a6ea5', 'search', 'L’Analyse complète : coins, bords, surface'],
    ['#7a3a44', 'social', 'Voter, publier tes cartes, monter en rang'], ['#c58a12', 'share', 'Tes analyses gardées, avec les avis des autres']];
  return `<ul class="atouts">${l.map(([c, i, t]) => `<li><span class="atouts-ic" style="--c:${c}" aria-hidden="true">${icon(i, 16)}</span><span>${tr(t)}</span></li>`).join('')}</ul>`;
}
// Lien d'analyse expiré (callitcards.com/zu42g après 48 h) : l'accueil, avec l'invitation à analyser sa carte, au lieu d'une erreur
let LIEN_EXPIRE = /[?&]lien=expire\b/.test(location.search);
if (LIEN_EXPIRE) history.replaceState(null, '', location.pathname + location.hash);
// Adresse inconnue du site (cloudflare/worker.js) : l'accueil, et une petite phrase (02/01/2027, avant : une ligne de texte sans lien)
if (/[?&]page=introuvable\b/.test(location.search)) { history.replaceState(null, '', location.pathname + location.hash); addEventListener('load', () => setTimeout(() => toast(tr('Page introuvable')), 1200)); }
function expiredBanner() {
  if (!LIEN_EXPIRE) return '';
  return `<div class="pad" style="padding-top:max(14px, var(--safe-area-inset-top, env(safe-area-inset-top, 0px)))"><div class="banner"><div style="flex:1"><b>${F('Analyse ta carte gratuitement')}</b><div class="small">${F('Ce lien d’analyse a expiré : il dure 7 jours. Une photo suffit pour mesurer la tienne.')}</div></div><a class="btn small primary" href="#/centrage" data-act="expclose">${F('Analyser')}</a><button class="iconbtn" data-act="expclose" aria-label="${F('Fermer')}" style="width:32px;height:32px">✕</button></div></div>`;
}
// Bandeau : après la 1re carte, puis de nouveau à partir de 5 si on l'a fermé
function acctBanner() {
  if (!acctReady() || me) return '';
  const n = collection.length + sealedCol.length, closedAt = load('bannerClosedAt', 0);
  if (n < 5 || (closedAt && closedAt >= 5 && n < 20)) return '';
  // Bandeau compte (11/12/2026) : à gauche le titre et « Déjà un compte ? Me connecter » en petit, titre en haut, puis le bouton vert « Créer un compte » avec « Me connecter » juste à côté ; croix discrète dans le coin
  const x = `<button class="acct-x" data-act="bannerclose" aria-label="Fermer"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  const deja = `<a class="acct-lien" href="#/reglages" data-cm="connecter">Me connecter</a>`;
  return `<div class="pad" style="margin-top:12px"><div class="banner acct-b">${x}
<div class="acct-t"><b>Garde ta collection en sécurité</b><span class="small">Ton adresse e-mail et 3 clics, c’est tout.</span></div><div class="acct-pied"><a class="btn small primary" href="#/reglages" data-cm="creer">Créer un compte</a>${deja}</div></div></div>`;
}
