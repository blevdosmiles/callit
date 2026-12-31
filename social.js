/* CallIt! · « Salles », le côté social (bêta, 28/11/2026, fil « Ajouter un fil social avec les salles 3D »).
   Maquettes validées par Jérémie : apercus/salles-social/ (fil, visite, publier, « À grader ? », classeurs envies).
   - #/salles : le fil. Onglets Pour toi, Abonnements, À grader ?, Moi ; filtre par jeu (tous les jeux, pas que Pokémon).
   - #/salles/p/<id> : une publication, ses commentaires, le vote « À grader ? » et le suivi de la carte chez PSA, CGC…
   - #/salles/u/<id> : un collectionneur (pseudo, « Bon œil », ses publications, suivre, bloquer, signaler).
   - #/salles/g/<id> : un groupe de fans (13/12/2026, groupes.sql) ; la puce « Groupes » du fil liste mes groupes et ceux à rejoindre.
   - #/salles/moderation : les signalements (comptes de stats_admins seulement).
   Ce qu'on publie : une analyse CallIt! (photos recto/verso recadrées), des photos d'une carte ou d'un classeur (sans la 3D),
   ou sa salle 3D (salle-3d.js, #/salle?publier=1). Rien n'est public par défaut.
   Règles (validées le 28/11/2026) : 15 ans et plus ; masqué tout seul au 3e signalement ; pas d'e-mail, de téléphone ni de lien
   dans les textes (refusés aussi par la base) ; GPS et autres données des photos retirés (photo redessinée avant l'envoi).
   Base : outils/supabase/salles.sql (tables sl_*, stockage « social »). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const parts = () => location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  const isHere = () => DB && S.face && parts()[0] === 'salles';
  const PHOTO_URL = p => typeof p === 'string' && /^[0-9a-f-]{36}\/[a-z0-9-]{6,60}\.jpg$/.test(p) ? `${SUPA.url}/storage/v1/object/public/social/${p}` : '';
  const COORD = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|https?:\/\/|www\./i;
  const aCoord = t => COORD.test(t) || /\+?\d{8,}/.test(String(t).replace(/[\s.\-()/]/g, ''));
  const NOTES = [6, 7, 8, 9, 10];
  // Une question par publication (05/12/2026) ; les anciennes n'en ont pas : déduite de « À grader ? »
  const QUESTIONS = [['grader', 'À grader ?', 'Les membres votent oui ou non'], ['prix', 'Le prix', 'Estimation ou bonne affaire'], ['etat', 'Quel état ?', 'Mint, Near Mint, Excellent…'], ['histoire', 'Mon histoire', 'Raconte ta carte'], ['montrer', 'Juste montrer', 'Sans question']];
  // « Quel état ? » en mots, comme sur Cardmarket (choix de Jérémie, 05/12/2026) ; rangé dans sl_votes.note : MT = 7 … PO = 1
  const condVal = k => CONDS.length - CONDS.findIndex(c => c[0] === k), condDe = v => (CONDS[CONDS.length - Math.round(+v)] || [])[0];
  const qDe = p => p.question || (p.a_grader ? 'grader' : 'montrer');
  const SOCIETES = ['PSA', 'CGC', 'Beckett', 'PCA', 'Collect Aura', 'Autre'];
  const CERT = { PSA: n => 'https://www.psacard.com/cert/' + encodeURIComponent(n), CGC: n => 'https://www.cgccards.com/certlookup/' + encodeURIComponent(n) + '/' };
  const JEUX = () => Object.keys(GAMES || {});
  const nomJeu = k => (GAMES[k] && GAMES[k].name) || k;
  const V = Object.assign({ onglet: 'pour', jeu: '' }, load('salles', {}));
  // « Pour toi » devient le fil sans fin (11/12/2026) : montré une fois à tous, même à ceux qui étaient restés sur Découvrir
  if (!load('slPourVu', false)) { V.onglet = 'pour'; save('slPourVu', true); }
  const saveV = () => save('salles', { onglet: V.onglet, jeu: V.jeu });

  let profil; // undefined : pas encore lu ; null : pas de profil ; { pseudo }
  let fil = { cle: '', posts: [], fin: false, charge: false, err: '' };
  const filVus = new Map(); // dernier contenu lu de chaque onglet (cle → { posts, fin }), pour changer d'onglet sans clignoter
  const cache = new Map(); // publications et profils ouverts : { post, coms } / { pseudo, posts, oeil, suivi, nb }
  const quand = d => { const s = (Date.now() - new Date(d)) / 1000; return s < 3600 ? F('{0} min', Math.max(1, Math.round(s / 60))) : s < 86400 ? F('{0} h', Math.round(s / 3600)) : s < 172800 ? tr('hier') : F('{0} j', Math.round(s / 86400)); };
  const initiale = p => esc((p || '?').slice(0, 1).toUpperCase());
  const couleur = id => ['#3a6ea5', '#b04a7a', '#b07a2a', '#5b8a5a', '#7a5ab0', '#a54a3a', '#3a8a8a'][parseInt(String(id).replace(/[^0-9a-f]/g, '').slice(0, 6) || '0', 16) % 7];
  /* Image de profil (04/12/2026, Jérémie : « laisse les cartes normales ») : un morceau de l'image officielle d'une carte,
     cadré dans le rond (av_img + av_x/av_y en %, av_z = zoom). Lues par paquets (AV) pour toutes les pastilles affichées. */
  const AV = new Map(); let avAttente = null;
  // Seulement les hébergeurs des images officielles de cartes (ceux des fiches, data/cards.json et data/jeux/*.json) :
  // une image venue d'un autre site ne s'affiche jamais. À compléter quand un jeu arrive avec un nouvel hébergeur.
  const AV_HOTES = new Set(['callitcards.com', 'www.callitcards.com', 'assets.tcgdex.net', 'images.pokemontcg.io', 'img.cardcorpus.com', 'cards.scryfall.io',
    'en.onepiece-cardgame.com', 'api.lorcana.ravensburger.com', 'cmsassets.rgpub.io', 'legendstory-production-s3-public.s3.amazonaws.com']);
  // Sur notre propre site, seulement le dossier des images de cartes (img/). Même règle dans la base : sl_av_ok, outils/supabase/garde-fous.sql.
  const AV_OK = u => { if (typeof u !== 'string' || u.length > 400 || !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[A-Za-z0-9\/_.%~+-]+$/.test(u) || /(\.|%2e)(\.|%2e)/i.test(u)) return false;
    try { const l = new URL(u); return AV_HOTES.has(l.hostname) && (!l.hostname.endsWith('callitcards.com') || /^\/img\/./.test(l.pathname)); } catch (e) { return false; } };
  const avStyle = a => `background:#888 url("${a.i}") ${+a.x || 0}% ${+a.y || 0}% / ${Math.round((+a.z || 2) * 100)}% auto no-repeat`;
  const av = (id, p, cl = '') => { const a = AV.get(id);
    return a && AV_OK(a.i) ? `<span class="so-av so-av-img ${cl}" data-u="${esc(id)}" style="${esc(avStyle(a))}" aria-hidden="true"></span>`
      : `<span class="so-av ${cl}" data-u="${esc(id)}" style="background:${couleur(id)}">${initiale(p)}</span>`; };
  function lireAvatars() { // après chaque dessin : les comptes pas encore lus, en une requête
    const ids = [...new Set([...document.querySelectorAll('.so-av[data-u]')].map(e => e.dataset.u))].filter(u => !AV.has(u) && /^[0-9a-f-]{36}$/.test(u)).slice(0, 100);
    if (!ids.length || avAttente) return; ids.forEach(u => AV.set(u, null));
    avAttente = client().then(c => c.from('sl_profils').select('user_id,av_img,av_x,av_y,av_z').in('user_id', ids)).then(({ data }) => {
      let n = 0; (data || []).forEach(r => { if (AV_OK(r.av_img)) { AV.set(r.user_id, { i: r.av_img, x: r.av_x, y: r.av_y, z: r.av_z }); n++; } });
      avAttente = null; if (n) dessiner();
    }).catch(() => { avAttente = null; });
  }
  const noteTxt = n => n == null ? '' : String(n).replace('.', ',');

  /* ---------- Compte et profil ---------- */
  async function client() { const c = await supa(); if (!c) throw new Error(tr('Pas de connexion')); return c; }
  async function lireProfil() {
    if (!me) { profil = null; return null; }
    try { const c = await client(); let r = await c.from('sl_profils').select('pseudo,vend').eq('user_id', me.id).maybeSingle(); if (r.error) r = await c.from('sl_profils').select('pseudo').eq('user_id', me.id).maybeSingle(); profil = r.data || null; }
    catch (e) { profil = null; }
    return profil;
  }
  // Âge minimum sans accord des parents (RGPD, art. 8) : 16 ans dans les pays qui n'ont pas abaissé l'âge, 15 ailleurs (notre règle)
  const AGE16 = ['DE', 'NL', 'IE', 'LU', 'SK', 'HU', 'RO', 'HR', 'PL'];
  const ageMin = () => AGE16.includes(S.country) ? 16 : 15;
  // Avant toute action : un compte, puis un pseudo (avec « J'ai 15 ans ou plus », 16 dans certains pays)
  // act = ce que la personne voulait faire (voter, suivre…) : gardé pendant la création du compte, puis refait tout seul
  async function pret(act) {
    if (!me) { if (act) save('slAttente', { ...act, t: Date.now() }); feuilleCompte(act); return false; }
    if (profil === undefined) await lireProfil();
    if (profil) return true;
    return choisirPseudo(act);
  }
  /* Créer son compte, ou se connecter, sans quitter la page : l'adresse, puis le code reçu par e-mail (compteCode, app.js), dans la même feuille.
     Ouverte depuis le Social (act = ce que la personne voulait faire) ou depuis n'importe quelle page par demandeCompte (app.js, qui décrit
     pour, apres, retour et cm) */
  window.CallItSocial = Object.assign(window.CallItSocial || {}, { compte: a => feuilleCompte(a) });
  function feuilleCompte(act) {
    const o = act || {}, quoi = o.k === 'vote' ? tr('Pour que ton vote compte') : o.k === 'publier' ? tr('Pour publier tes cartes') : tr('Pour voter, publier et suivre des collectionneurs');
    const d = document.createElement('dialog'); d.className = 'sheet';
    const fermer = `<button type="button" class="linkbtn cpt-fermer" style="align-self:center">${tr('Annuler')}</button>`;
    const code = em => { d.innerHTML = `<div class="sheet-in">${compteCode(em)}${fermer}</div>`; };
    const adresse = em => {
      const cx = acctMode === 'connecter', b = (v, t, p) => `<button class="btn${p ? ' primary' : ''}" style="flex:1;min-width:max-content" value="${v}">${tr(t)}</button>`, creer = b('creer', 'Créer mon compte', !cx), conn = b('connecter', 'Me connecter', cx);
      const ici = o.pour != null, dit = ici ? esc(o.pour) : `${esc(quoi)}, ${tr('avec ton compte gratuit.')}`;
      d.innerHTML = `<form class="sheet-in"><div><b class="atouts-t">${tr(o.cm === 'connecter' ? 'Me connecter' : ici ? 'Crée ton compte gratuit' : 'Rejoins les Graders')}</b>${dit ? `<div class="small">${dit}</div>` : ''}</div>
      ${o.cm === 'connecter' ? '' : compteAtouts()}
      <p class="small" style="margin:0">${tr(ici ? 'Gratuit, sans mot de passe : un code par e‑mail suffit.' : 'Sans mot de passe. Les autres ne voient que ton pseudo, jamais ton e-mail.')}</p>
      <input class="fld" name="e" type="email" inputmode="email" autocomplete="email" placeholder="${tr('Ton adresse e-mail')}" value="${esc(em || '')}" required>
      <div class="cpt-err small" role="alert"></div>
      <div class="row" style="gap:8px">${cx ? conn + creer : creer + conn}</div>${fermer}</form>`;
      d.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault();
        const em = d.querySelector('[name=e]').value.trim(), err = d.querySelector('.cpt-err'), x = e.submitter; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { err.textContent = tr('Vérifie ton adresse e-mail.'); return; }
        if (x) { x.disabled = true; acctMode = x.value; } err.textContent = ''; save('retourConnexion', o.retour || location.hash);
        const r = await sendMagicLink(em, acctMode === 'connecter').catch(() => 'rate'); if (!d.isConnected) return;
        if (r) { if (x) x.disabled = false; err.textContent = compteErreur(r, em); return; }
        code(em); codeVise();
      });
    };
    const fini = () => { d.close(); if (o.apres) o.apres(); };
    acctMode = o.cm === 'connecter' ? 'connecter' : 'creer';
    if (codePour()) code(codePour()); else adresse('');
    d.addEventListener('click', e => {
      if (e.target.closest('.cpt-fermer')) { save('slAttente', null); d.close(); }
      else if (e.target.closest('[data-act="cptadresse"]')) { e.stopPropagation(); codeOublie(); adresse(e.target.closest('.cpt-code').dataset.em); d.querySelector('[name=e]').focus(); }
    });
    addEventListener('callit:connecte', fini);
    d.addEventListener('close', () => { removeEventListener('callit:connecte', fini); d.remove(); });
    document.body.appendChild(d); d.showModal();
  }
  // Après la connexion : refaire l'action laissée en attente (au plus 1 jour)
  let reprise = false;
  async function reprendre() {
    const a = load('slAttente', null); if (reprise || !me || !a) return;
    reprise = true; save('slAttente', null);
    try {
      if (Date.now() - (a.t || 0) > 864e5 || !(await pret())) return;
      const c = await client();
      if (a.k === 'vote') await voter(a.id, a.oui === '1', null);
      else if (a.k === 'suivre') { await c.from('sl_abonnements').insert({ suivi: a.u }); fil.posts.forEach(p => { if (p.user_id === a.u) p.suivi = true; }); dessiner(); toast(tr('C’est fait.')); }
      else if (a.k === 'aime') { await c.from('sl_aime').insert({ post_id: +a.id }); rafraichir(a.id); }
      else if (a.k === 'aimecom') { await c.from('sl_aime_com').insert({ com_id: +a.id }); if (a.p) rafraichir(a.p); }
      else if (a.k === 'publier') choisirPublier();
      else if (a.k === 'grjoin') await rejoindre(a.id);
      else if (a.k === 'grcreer') feuilleGroupe();
    } catch (e) { /* rien : la personne peut refaire l'action */ }
    finally { reprise = false; }
  }
  // Vendeur ou boutique (15/12/2026, lives des vendeurs) : demandé avec le pseudo, modifiable dans Mon profil.
  // Montré sur le profil ; seuls ceux qui vendent voient « Mes lives » et « Annoncer mon live » dans leur profil.
  const VENDS = [['', 'Non'], ['vendeur', 'Oui'], ['boutique', 'En boutique']];
  // Réseaux des vendeurs (15/12/2026) : seulement les plateformes de vente en live, même contrôle que dans la base (sl_reseaux_ok)
  const RESEAUX = [['ebay', 'eBay', /^https:\/\/([a-z0-9-]+\.)*ebay\.(com|fr|it|de|es|co\.uk|at|ch|nl|be|ie|pl|ca|com\.au)\//i, 'https://www.ebay.fr/str/…'],
    ['whatnot', 'Whatnot', /^https:\/\/([a-z0-9-]+\.)*whatnot\.com\//i, 'https://www.whatnot.com/user/…'], ['tiktok', 'TikTok', /^https:\/\/([a-z0-9-]+\.)*tiktok\.com\//i, 'https://www.tiktok.com/@…'],
    ['instagram', 'Instagram', /^https:\/\/([a-z0-9-]+\.)*instagram\.com\//i, 'https://www.instagram.com/…'], ['youtube', 'YouTube', /^https:\/\/([a-z0-9-]+\.)*(youtube\.com|youtu\.be)\//i, 'https://www.youtube.com/@…'],
    ['twitch', 'Twitch', /^https:\/\/([a-z0-9-]+\.)*twitch\.tv\//i, 'https://www.twitch.tv/…'], ['facebook', 'Facebook', /^https:\/\/([a-z0-9-]+\.)*facebook\.com\//i, 'https://www.facebook.com/…'], ['kick', 'Kick', /^https:\/\/([a-z0-9-]+\.)*kick\.com\//i, 'https://kick.com/…']];
  const reseauOk = (k, u) => { const r = RESEAUX.find(x => x[0] === k); return !!r && typeof u === 'string' && u.length <= 200 && !/[\s<>"']/.test(u) && r[2].test(u); };
  const ARR = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';
  function blocReseaux(x, moi) {
    const r = x && x.vend && x.reseaux && typeof x.reseaux === 'object' ? RESEAUX.filter(([k]) => reseauOk(k, x.reseaux[k])) : [];
    if (!r.length && !(moi && x && x.vend)) return '';
    const pills = r.map(([k, n]) => `<a class="so-res" href="${esc(x.reseaux[k])}" target="_blank" rel="noopener nofollow ugc">${esc(n)}${ARR}</a>`).join('');
    return `<div class="so-res-l">${pills}${moi ? `<button class="so-res so-res-aj" data-so="vend">${r.length ? tr('Modifier') : tr('＋ Ajouter mes réseaux')}</button>` : ''}</div>`;
  }
  const CHK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const puceVend = v => v === 'boutique' ? tr('Boutique') : v === 'vendeur' ? tr('Vendeur') : '';
  const choixVend = (v = '') => `<fieldset class="so-vend"><legend class="small">${tr('Tu vends des cartes ?')}</legend><div class="so-vend-l">${VENDS.map(([k, l]) => `<label class="so-vend-c"><input type="radio" name="vend" value="${k}"${k === v ? ' checked' : ''}><span>${tr(l)}</span></label>`).join('')}</div></fieldset>`;
  async function ecrireVend(v, res) { // colonnes absentes tant que lives.sql n'est pas lancé : on n'insiste pas
    const maj = res === undefined ? { vend: v || null } : { vend: v || null, reseaux: v ? res : null };
    if (!v) maj.reseaux = null;
    try { const c = await client(); const { error } = await c.from('sl_profils').update(maj).eq('user_id', me.id); if (error) return false;
      if (profil) Object.assign(profil, maj); const x = cache.get('u' + me.id); if (x) Object.assign(x, maj); return true; } catch (e) { return false; }
  }
  /* Boutiques (16/12/2026, son « Code les boutiques ») : nom, ville, site dans sl_boutiques (lisible par lui seul) ;
     montrés aux autres seulement une fois vérifiés par l'équipe (sl_boutiques_verifiees, outils/supabase/boutiques-profil.sql). */
  const SITE_RE = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s<>"']*)?$/i;
  function bqErreur(b) {
    if (b.nom.length < 2 || b.nom.length > 40 || /[<>"\n\r\t]/.test(b.nom)) return tr('Écris le nom de ta boutique.');
    if (b.ville.length < 2 || b.ville.length > 40 || /[<>"\n\r\t0-9@]/.test(b.ville)) return tr('Écris la ville de ta boutique.');
    if (aCoord(b.nom)) return tr('Pas d’e-mail, de téléphone ni de lien, pour ta sécurité.');
    if (b.site && (b.site.length > 100 || !SITE_RE.test(b.site))) return tr('Le site doit commencer par https://');
    return '';
  }
  async function ecrireBoutique(b) {
    try { const c = await client(); const { error } = await c.from('sl_boutiques').upsert(Object.assign({ user_id: me.id }, b), { onConflict: 'user_id' }); if (error) return false;
      const x = cache.get('u' + me.id); if (x) { const avant = x.bqMoi; x.bqMoi = b; if (x.bq && (!avant || avant.nom !== b.nom || avant.ville !== b.ville || (b.site && avant.site !== b.site))) x.bq = null; else if (x.bq) x.bq.site = b.site; } return true; } catch (e) { return false; }
  }
  function blocBoutique(x, moi) {
    const b = x && x.vend === 'boutique' ? (x.bq || (moi ? x.bqMoi : null)) : null; if (!b) return '';
    const site = b.site && SITE_RE.test(b.site) ? `<a class="so-res" href="${esc(b.site)}" target="_blank" rel="noopener nofollow ugc" data-noi18n>${esc(b.site.replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, ''))}${ARR}</a>` : '';
    return `<div class="so-bq"><div class="so-bq-t"><b data-noi18n>${esc(b.nom)}</b><span class="small" data-noi18n>${esc(b.ville)}</span>${x.bq ? '' : `<span class="small so-bq-att">${tr('En attente de vérification')}</span>`}</div>${site}</div>`;
  }
  function feuilleVend() {
    const d = document.createElement('dialog'); d.className = 'sheet';
    const v = (cache.get('u' + me.id) || {}).vend || '', bqMoi = (cache.get('u' + me.id) || {}).bqMoi;
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Tu vends des cartes ?')}</b>
      <p class="small" style="margin:0">${tr('Si tu vends, c’est écrit sur ton profil et tu peux annoncer tes lives : les membres qui cherchent tes cartes sont prévenus.')}</p>
      ${choixVend(v).replace(/<legend[^>]*>.*?<\/legend>/, '')}
      <fieldset class="so-res-f so-bq-f"${v === 'boutique' ? '' : ' hidden'}><legend class="small">${tr('Ta boutique')}</legend>
        ${[['nom', 'Nom', 40, 'text'], ['ville', 'Ville', 40, 'text'], ['site', 'Site', 100, 'url']].map(([k, n, m, t]) => `<label class="so-res-c"><span>${tr(n)}</span><input class="fld" name="b_${k}" type="${t}"${t === 'url' ? ' inputmode="url" placeholder="https://… (' + esc(tr('facultatif')) + ')"' : ''} maxlength="${m}" autocomplete="off" value="${esc((bqMoi || {})[k] || '')}"></label>`).join('')}
        <p class="so-bq-n small">${tr('La coche ✓ s’affiche une fois ta boutique vérifiée par CallIt!.')}</p></fieldset>
      <fieldset class="so-res-f"${v ? '' : ' hidden'}><legend class="small">${tr('Tes réseaux (facultatif)')}</legend>
        ${RESEAUX.map(([k, n, , ph]) => `<label class="so-res-c"><span>${esc(n)}</span><input class="fld" name="r_${k}" type="url" inputmode="url" autocomplete="off" placeholder="${esc(ph)}" value="${esc(((cache.get('u' + me.id) || {}).reseaux || {})[k] || '')}"></label>`).join('')}</fieldset>
      <div class="so-err small" role="alert"></div>
      <div class="btns"><button class="btn" value="cancel" formnovalidate>${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Enregistrer')}</button></div></form>`;
    document.body.appendChild(d);
    d.querySelector('form').addEventListener('submit', async e => {
      if (!e.submitter || e.submitter.value !== 'ok') return; e.preventDefault();
      const nv = (d.querySelector('[name=vend]:checked') || {}).value || '';
      const res = {}; let faux = '';
      if (nv) for (const [k, n] of RESEAUX) { const u = d.querySelector(`[name=r_${k}]`).value.trim(); if (!u) continue; if (!reseauOk(k, u)) { faux = n; break; } res[k] = u; }
      if (faux) { d.querySelector('.so-err').textContent = F('Le lien {0} doit être une adresse {0} qui commence par https://', faux); return; }
      let bq = null;
      if (nv === 'boutique') { bq = { nom: d.querySelector('[name=b_nom]').value.trim(), ville: d.querySelector('[name=b_ville]').value.trim(), site: d.querySelector('[name=b_site]').value.trim() || null };
        const e1 = bqErreur(bq); if (e1) { d.querySelector('.so-err').textContent = e1; return; } }
      if (await ecrireVend(nv, Object.keys(res).length ? res : null) && (nv !== 'boutique' || await ecrireBoutique(bq))) { d.close('ok'); dessiner(); } else d.querySelector('.so-err').textContent = tr('Envoi impossible. Réessaie plus tard.');
    });
    d.addEventListener('input', () => { d.querySelector('.so-err').textContent = ''; });
    d.addEventListener('change', e => { if (e.target.name !== 'vend') return; d.querySelector('.so-res-f:not(.so-bq-f)').hidden = !e.target.value; d.querySelector('.so-bq-f').hidden = e.target.value !== 'boutique'; });
    d.addEventListener('close', () => d.remove()); d.showModal();
  }
  function choisirPseudo(act) {
    return new Promise(ok => {
      const d = document.createElement('dialog'); d.className = 'sheet';
      d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Ton pseudo')}</b>
      <p class="small" style="margin:0">${tr('C’est le seul nom que les autres verront. Pas de nom de famille.')}</p>
      <input class="fld" name="p" maxlength="20" autocomplete="off" placeholder="${tr('3 à 20 lettres, chiffres, . _ -')}" pattern="[A-Za-z0-9._\\-]{3,20}" required>
      ${choixVend(act && act.k === 'live' ? 'vendeur' : '')}
      <label class="row so-check"><input type="checkbox" name="age" required><span>${F('J’ai {0} ans ou plus', ageMin())}</span></label>
      <div class="small">${F('En participant, tu acceptes les {0}.', `<a href="#/confidentialite">${tr('règles du Social')}</a>`)}</div>
      <div class="so-err small" role="alert"></div>
      <div class="btns"><button class="btn" value="cancel" formnovalidate>${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Valider')}</button></div></form>`;
      document.body.appendChild(d);
      const err = m => { d.querySelector('.so-err').textContent = m; };
      d.querySelector('form').addEventListener('submit', async e => {
        if (e.submitter && e.submitter.value !== 'ok') return;
        e.preventDefault();
        const p = d.querySelector('[name=p]').value.trim();
        if (!/^[A-Za-z0-9._-]{3,20}$/.test(p)) return err(tr('3 à 20 lettres, chiffres, . _ -'));
        if (!d.querySelector('[name=age]').checked) return err(F('Le Social est réservé aux {0} ans et plus.', ageMin()));
        try {
          const vend = (d.querySelector('[name=vend]:checked') || {}).value || null;
          const c = await client(); let { error } = await c.from('sl_profils').insert(vend ? { pseudo: p, quinze_ans: true, vend } : { pseudo: p, quinze_ans: true });
          if (error && vend && error.code !== '23505') ({ error } = await c.from('sl_profils').insert({ pseudo: p, quinze_ans: true })); // colonne vend pas encore là
          if (error) return err(error.code === '23505' ? tr('Ce pseudo est déjà pris.') : tr('Envoi impossible. Réessaie plus tard.'));
          profil = { pseudo: p, vend }; d.close('ok');
        } catch (er) { err(tr('Envoi impossible. Réessaie plus tard.')); }
      });
      d.addEventListener('close', () => { d.remove(); ok(!!profil); });
      d.showModal();
    });
  }

  /* ---------- Lecture ---------- */
  async function page(onglet, avant, qui, un, groupe) {
    const c = await client();
    // groupe : la page d'un groupe (groupes.sql) ; tous les jeux y sont montrés
    const arg = { onglet, jeu_choisi: onglet === 'profil' || un || groupe ? null : V.jeu || null, avant: avant || null, qui: qui || null, un: un || null };
    if (groupe) arg.groupe = groupe;
    const { data, error } = await c.rpc('sl_fil', arg);
    if (error) throw error;
    const l = (Array.isArray(data) ? data : []).map(propre).filter(Boolean);
    await repartition(c, l);
    await marquerAttente(c, l);
    return l;
  }
  // « Quel état ? » : combien de membres ont choisi chaque état (11/12/2026, Jérémie : « que sur chaque état il y ait le % »).
  // Les votes sont publics (règle « votes visibles ») : on les lit pour les publications de la page qui en ont.
  async function repartition(c, l) {
    const ids = l.filter(p => qDe(p) === 'etat' && p.nb_notes > 0).map(p => p.id); if (!ids.length) return;
    try {
      const { data, error } = await c.from('sl_votes').select('post_id,note').in('post_id', ids).not('note', 'is', null); if (error) return;
      const R = {}; for (const v of data || []) { const k = condDe(v.note); if (k) { const r = R[v.post_id] = R[v.post_id] || {}; r[k] = (r[k] || 0) + 1; } }
      for (const p of l) if (R[p.id]) p._rep = R[p.id];
    } catch (e) { /* sans la répartition, l'état moyen reste affiché */ }
  }
  // Mes publications encore retenues (contrôle automatique, puis l'équipe en cas de doute) : la mention « En vérification » n'est
  // montrée qu'à leur auteur (Jérémie, 11/12/2026). Une lecture en plus seulement quand la page contient mes publications.
  async function marquerAttente(c, l) {
    const miens = me ? l.filter(p => p.user_id === me.id).map(p => p.id) : []; if (!miens.length) return;
    try { const { data } = await c.from('sl_posts').select('id').in('id', miens).eq('a_valider', true); const s = new Set((data || []).map(x => x.id)); l.forEach(p => { if (s.has(p.id)) p.attente = true; }); } catch (e) { /* sans la mention plutôt que sans le fil */ }
  }
  const HORLOGE = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const ligneAttente = p => `<div class="so-att"><i>${HORLOGE}</i><span><b>${tr('En vérification')}</b> · ${tr(Date.now() - Date.parse(p.cree) < 15 * 60000 ? 'bientôt visible de tous' : 'l’équipe la regarde')}</span></div>`;
  // « carte » et « grade » sont des données libres écrites par l'auteur d'une publication : on les remet en forme dès la lecture
  // (un objet, des listes de photos et de rôles), pour qu'une publication mal formée ne casse jamais l'affichage des autres.
  const objet = v => v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  const tab = v => Array.isArray(v) ? v : [];
  function propre(p) {
    if (!objet(p)) return null;
    p.carte = objet(p.carte); p.grade = objet(p.grade);
    if (p.carte) { p.carte.photos = tab(p.carte.photos).map(x => typeof x === 'string' ? x : ''); p.carte.roles = tab(p.carte.roles); }
    return p;
  }
  async function chargerFil(plus) {
    if (V.onglet === 'decouvrir' && window.CallItDecouvrir) { fil.garde = false; dessiner(); return; }
    if (V.onglet === 'groupes' && !plus) chargerGroupes();
    const cle = V.onglet + '|' + V.jeu + '|' + (me ? me.id : '');
    if ((fil.charge && fil.cle === cle) || (plus && fil.fin)) return;
    // Changement d'onglet (13/12/2026) : le dernier contenu connu de l'onglet s'affiche tout de suite, puis il est relu sans
    // rien effacer ; sans contenu connu, l'ancien reste affiché et « Chargement… » n'apparaît que si la lecture dure plus d'une seconde.
    let attente = null;
    if (!plus || fil.cle !== cle) {
      const vu = filVus.get(cle);
      fil = { cle, posts: vu ? vu.posts.slice() : [], fin: vu ? vu.fin : false, charge: false, err: '' };
      fil.charge = true;
      if (!plus) { if (vu) dessiner(); else { fil.garde = true; attente = setTimeout(() => { if (fil.cle === cle && fil.charge) { fil.garde = false; dessiner(); } }, 1000); } }
    } else fil.charge = true;
    try {
      const avant = plus && fil.posts.length ? fil.posts[fil.posts.length - 1].id : null;
      const ici = fil;
      let l = await page(V.onglet === 'moi' ? 'moi' : V.onglet, avant);
      if (fil !== ici) return; // un autre onglet a été choisi entre-temps
      if (V.onglet === 'grader') { if (!plus) mixVu = new Set(); l = melanger(l); }
      else if (V.onglet === 'pour') l = rangPour(l);
      else if (V.onglet === 'abos') rangPour(l); // même ligne « pourquoi » qu'en « Pour toi », l'ordre reste celui des dates
      if (!plus) fil.posts = [];
      fil.posts.push(...l); fil.fin = l.length < 20; fil.err = '';
      filVus.set(cle, { posts: fil.posts.slice(), fin: fil.fin });
    } catch (e) { fil.err = tr('Le fil ne s’est pas chargé. Vérifie ta connexion.'); }
    clearTimeout(attente); fil.charge = false; fil.garde = false; dessiner();
  }

  /* ---------- Fil « À grader ? » mélangé selon mes préférés ----------
     Sur le téléphone seulement : les préférés viennent de ma collection et de mes envies (rien n'est envoyé).
     Ordre de départ : 3 cartes de mes Pokémon (ou personnages) préférés, 2 de mes illustrateurs, 1 de mes sets,
     1 « découverte » (le reste, les cartes sans vote d'abord). Ces poids bougent tout seuls : un type de carte
     sur lequel je vote ou que j'ouvre souvent monte, un type devant lequel je quitte le fil descend.
     GoatCounter compte aussi, sans nom ni identifiant, les vues, les gestes et les départs par type (social-grader/…),
     pour régler les poids de départ. */
  const MIX0 = { P: 3, I: 2, S: 1, D: 1 }, MIXK = ['P', 'I', 'S', 'D'];
  const mixCat = new Map(); // id de publication → type (P, I, S, D)
  let mixVu = new Set(), mixDernier = '';
  const sujet = c => PKM ? (c.dex ? 'd' + c.dex : '') : (cardName(c, 'en') || '').toLowerCase();
  const nomSujet = c => (PKM && UI === 'fr' && speciesFr(c)) || cardName(c);
  function prefs() {
    const k = GAME + '|' + collection.length + '|' + wish.items.length;
    if (prefs.k === k) return prefs.v;
    const P = new Map(), I = new Map(), St = new Map(), noms = new Map();
    const add = (key, w) => {
      const c = BYKEY.get(key); if (!c) return;
      const s = sujet(c); if (s) { P.set(s, (P.get(s) || 0) + w); if (!noms.has(s)) noms.set(s, nomSujet(c)); }
      const i = ill(c); if (i && !/^(none|unknown|n\/a)$/i.test(i)) I.set(i, (I.get(i) || 0) + w);
      if (c.set) St.set(c.set.id, (St.get(c.set.id) || 0) + w);
    };
    for (const x of collection) add(x.key, Math.min(x.qty || 1, 3));
    for (const x of wish.items) add(x.key, 2);
    const top = (m, n) => new Set([...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]));
    prefs.k = k; return (prefs.v = { P: top(P, 10), I: top(I, 8), S: top(St, 6), noms });
  }
  function classer(p, pr) {
    const c = p.carte && p.carte.cle && (!p.jeu || p.jeu === GAME) ? BYKEY.get(p.carte.cle) : null;
    const n = (p.oui || 0) + (p.non || 0);
    if (c) {
      const s = sujet(c), i = ill(c);
      if (s && pr.P.has(s)) return { k: 'P', ic: '★', why: F(PKM ? 'Ton Pokémon préféré : {0}' : 'Une carte que tu collectionnes : {0}', pr.noms.get(s) || nomSujet(c)) };
      if (i && pr.I.has(i)) return { k: 'I', ic: '✎', why: F('Illustrée par {0}, que tu aimes', i) };
      if (c.set && pr.S.has(c.set.id)) return { k: 'S', ic: '◆', why: F('Un set que tu collectionnes : {0}', setName(c.set)) };
    }
    return { k: 'D', ic: n ? '' : '1', why: n ? '' : tr('Personne n’a encore voté : à toi de commencer') };
  }
  function poids() {
    const st = load('slMix', {}), w = {};
    const taux = k => { const x = st[k] || {}; return ((x.c || 0) + 1) / ((x.v || 0) + (x.d || 0) * 2 + 4); };
    const vus = MIXK.reduce((a, k) => a + ((st[k] || {}).v || 0), 0);
    const moy = MIXK.reduce((a, k) => a + taux(k), 0) / MIXK.length;
    for (const k of MIXK) w[k] = vus < 20 ? MIX0[k] : Math.max(1, Math.round(MIX0[k] * Math.min(2, Math.max(0.5, taux(k) / moy))));
    return w;
  }
  function melanger(l) {
    const pr = prefs(), w = poids(), q = { P: [], I: [], S: [], D: [] }, fin = [];
    for (const p of l) {
      const x = classer(p, pr); p._why = x.why; p._ic = x.ic; mixCat.set(String(p.id), x.k);
      // déjà votée, ou la mienne : rien à juger, en bas
      if (p.mon_vote || (me && p.user_id === me.id) || !p.a_grader) fin.push(p); else q[x.k].push(p);
    }
    // découverte : les cartes avec peu de votes passent devant
    q.D.sort((a, b) => (((a.oui || 0) + (a.non || 0)) >= 3) - (((b.oui || 0) + (b.non || 0)) >= 3));
    const motif = MIXK.flatMap(k => Array(w[k]).fill(k)), out = [];
    while (MIXK.some(k => q[k].length)) for (const k of motif) if (q[k].length) out.push(q[k].shift());
    return out.concat(fin);
  }
  function compter(quoi, k) {
    if (!k) return;
    const st = load('slMix', {}); st[k] = st[k] || {}; st[k][quoi] = (st[k][quoi] || 0) + 1; save('slMix', st);
    try { if (window.goatcounter && goatcounter.count) goatcounter.count({ path: 'social-grader/' + { v: 'vu', c: 'geste', d: 'depart' }[quoi] + '/' + k, title: '', event: true }); } catch (e) { /* rien */ }
  }
  const mixGeste = id => { if (V.onglet === 'grader' && !parts()[1]) compter('c', mixCat.get(String(id))); };
  const mixDepart = () => { if (mixDernier) { compter('d', mixCat.get(mixDernier)); mixDernier = ''; } };
  /* ---------- « Pour toi » : le fil sans fin, rangé pour chacun (11/12/2026) ----------
     Jérémie : « que les gens puissent scroller des infos à l'infini selon ce qu'ils préfèrent, un algorithme sur les
     questions etc, en mettant toujours en premier les scans de la communauté ».
     1) D'abord TOUTES les publications des membres (chargées 20 par 20 en descendant), rangées par une note :
        récente (+2, baisse sur ~4 jours), question à laquelle je n'ai pas encore répondu (+3), peu de réponses (+1),
        mes préférés (Pokémon/personnage +2, illustrateur +1,5, set +1, comme « À grader ? »), quelqu'un que je suis (+1,5),
        goût appris pour cette sorte de publication (À grader ?, Le prix, Quel état ?, Histoire, Montrer, Salle : de -1 à +2),
        moins si je l'ai déjà vue (-0,8 par fois, 3 au plus), déjà répondue (-2) ou à moi (-3).
     2) Puis, sans fin, les fiches de Découvrir (erreurs, caméos, illustrateurs, sorties), dans l'ordre de ce que je regarde
        le plus : une sorte qu'on lit, touche ou partage revient plus souvent, une sorte qu'on passe vite revient moins.
     Tout est calculé et gardé sur le téléphone (rien n'est envoyé) ; GoatCounter compte seulement, sans nom, les vues,
     gestes et départs par sorte (social-pour/…) pour régler les réglages de départ. */
  const catPost = p => 'q:' + (p.kind === 'salle' ? 'salle' : qDe(p));
  const PCATS = ['q:grader', 'q:prix', 'q:etat', 'q:histoire', 'q:montrer', 'q:salle', 'd:erreur', 'd:cameo', 'd:artiste', 'd:sortie', 'd:ensemble'];
  function poidsPour() {
    const st = load('slPour', {}), w = {};
    const taux = k => { const x = st[k] || {}; return ((x.c || 0) + (x.t || 0) * 0.5 + 1) / ((x.v || 0) + (x.d || 0) * 2 + 4); };
    const vus = PCATS.reduce((a, k) => a + ((st[k] || {}).v || 0), 0), moy = PCATS.reduce((a, k) => a + taux(k), 0) / PCATS.length;
    for (const k of PCATS) w[k] = vus < 15 ? 1 : Math.min(2, Math.max(0.5, taux(k) / moy));
    return w;
  }
  function rangPour(l) {
    const pr = prefs(), w = poidsPour(), vus = load('slVusP', {}), t0 = Date.now(), BONUS = { P: 2, I: 1.5, S: 1, D: 0 };
    const note = p => {
      const q = qDe(p), moi = !!(me && p.user_id === me.id), deja = !!(p.mon_vote || p.mon_prix != null), question = q !== 'montrer' && q !== 'histoire' && p.kind !== 'salle';
      const age = (t0 - (Date.parse(p.cree) || t0)) / 864e5;
      let n = 2 * Math.exp(-Math.max(0, age) / 4);
      if (question && !moi && !deja) { n += 3; if ((p.oui || 0) + (p.non || 0) + (p.nb_notes || 0) + (p.prix_n || 0) < 3) n += 1; }
      const x = classer(p, pr); n += BONUS[x.k];
      p._why = x.k !== 'D' ? x.why : question && !moi && !deja && x.ic === '1' ? x.why : ''; p._ic = x.ic;
      if (p.suivi) n += 1.5;
      n += (w[catPost(p)] - 1) * 2;
      n -= 0.8 * Math.min(3, vus[p.id] || 0);
      if (deja) n -= 2; if (moi) n -= 3;
      return n;
    };
    return l.map(p => [note(p), p]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  }
  // Ordre des fiches Découvrir d'une « page » k : les sortes préférées d'abord ; une sorte très aimée revient 2 fois,
  // une sorte peu regardée une page sur deux (jamais supprimée : les goûts peuvent changer)
  // L'ordre d'une page déjà montrée ne change plus pendant la visite (13/12/2026) : sinon les goûts appris en faisant défiler
  // changeaient les fiches au-dessus de l'écran, qui étaient refaites (clignotement et saut du fil)
  const ordresVus = new Map();
  function ordreDecouvrir(k) {
    if (!ordresVus.has(k)) ordresVus.set(k, ordreCalcule(k));
    return ordresVus.get(k);
  }
  function ordreCalcule(k) {
    const w = poidsPour(), S = ['erreur', 'cameo', 'artiste', 'sortie'].concat(k % 2 ? [] : ['ensemble']); // cartes qui se suivent : une page sur deux (« de temps en temps »)
    const garde = S.filter(s => w['d:' + s] >= 0.8 || k % 2 === 0).sort((a, b) => w['d:' + b] - w['d:' + a] || (k % 2 ? -1 : 1));
    return garde.concat(garde.filter(s => w['d:' + s] >= 1.6).map(s => s + '+'));
  }
  function compterPour(quoi, k) {
    if (!k) return;
    const st = load('slPour', {}); st[k] = st[k] || {}; st[k][quoi] = (st[k][quoi] || 0) + 1; save('slPour', st);
    try { if (window.goatcounter && goatcounter.count) goatcounter.count({ path: 'social-pour/' + { v: 'vu', c: 'geste', t: 'lu', d: 'depart' }[quoi] + '/' + k.replace(':', '-'), title: '', event: true }); } catch (e) { /* rien */ }
  }
  const pourVu = new Set(), pourGeste = new Set(), pourEntree = new Map();
  let pourDernier = null;
  const catEl = el => el.dataset.pid ? (el._cat || '') : el.dataset.sorte ? 'd:' + el.dataset.sorte : '';
  const idEl = el => el.dataset.pid ? 'p' + el.dataset.pid : 'd' + el.dataset.dcid;
  document.addEventListener('click', e => {
    if (!isHere() || V.onglet !== 'pour' || parts()[1]) return;
    const el = e.target.closest && e.target.closest('.so-post[data-pid], .dc-fi[data-sorte]'); if (!el) return;
    if (!e.target.closest('a, button, input, select')) return;
    const id = idEl(el); if (pourGeste.has(id)) return; pourGeste.add(id); compterPour('c', catEl(el));
  }, true);
  const pourDepart = () => { if (pourDernier) { compterPour('d', catEl(pourDernier)); pourDernier = null; } };
  document.addEventListener('visibilitychange', () => { if (document.hidden && isHere() && V.onglet === 'pour') pourDepart(); });
  let pourObs = null;
  function observerPour() {
    if (pourObs) pourObs.disconnect();
    if (V.onglet !== 'pour' || parts()[1] || !('IntersectionObserver' in window)) return;
    const byId = new Map(fil.posts.map(p => [String(p.id), p]));
    pourObs = new IntersectionObserver(es => es.forEach(e => {
      const el = e.target, id = idEl(el);
      if (e.isIntersecting) {
        pourDernier = el; pourEntree.set(id, Date.now());
        if (!pourVu.has(id)) { pourVu.add(id); compterPour('v', catEl(el));
          if (el.dataset.pid) { const vus = load('slVusP', {}); vus[el.dataset.pid] = (vus[el.dataset.pid] || 0) + 1; const ks = Object.keys(vus); if (ks.length > 400) delete vus[ks[0]]; save('slVusP', vus); } }
      } else if (pourEntree.has(id)) {
        // lu = resté au moins 4 secondes à l'écran
        if (Date.now() - pourEntree.get(id) >= 4000 && !pourGeste.has(id + 't')) { pourGeste.add(id + 't'); compterPour('t', catEl(el)); }
        pourEntree.delete(id);
      }
    }), { threshold: 0.6 });
    app.querySelectorAll('.so-post[data-pid]').forEach(el => { const p = byId.get(el.dataset.pid); el._cat = p ? catPost(p) : ''; pourObs.observe(el); });
    app.querySelectorAll('.dc-fi[data-sorte]').forEach(el => pourObs.observe(el));
    // publications : on charge la suite en arrivant en bas, puis Découvrir prend le relais
    const bas = app.querySelector('.so-encore-p');
    if (bas) { const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); chargerFil(true); } }, { rootMargin: '600px 0px' }); io.observe(bas); }
  }

  let mixObs = null;
  function observer() {
    observerPour();
    if (mixObs) mixObs.disconnect();
    if (V.onglet !== 'grader' || parts()[1] || !('IntersectionObserver' in window)) return;
    mixObs = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const id = e.target.dataset.pid; mixDernier = id;
      if (!mixVu.has(id)) { mixVu.add(id); compter('v', mixCat.get(id)); }
    }), { threshold: 0.6 });
    app.querySelectorAll('.so-post[data-pid]').forEach(el => mixObs.observe(el));
  }
  document.addEventListener('click', e => { const l = e.target.closest && e.target.closest('.so-post a[href^="#/salles/p/"]'); if (l) mixGeste(l.closest('[data-pid]').dataset.pid); }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden && isHere() && V.onglet === 'grader') mixDepart(); });

  /* ---------- Dessin d'une publication ---------- */
  // Icônes au trait (pas d'emoji)
  const ICO = {
    oui: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    non: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    part: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4m0 0-4 4m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
    com: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>'
  };
  const QUOI = { salle: 'a ouvert sa salle', carte: 'a posté une carte', analyse: 'a analysé une carte', classeur: 'a posté un classeur' };
  // Jusqu'à 8 photos : recto, verso, 4 angles et 2 surface (carte, analyse) ou 8 photos d'un classeur
  const MAXPH = 8, PLACES = ['recto', 'verso', 'angle', 'angle', 'angle', 'angle', 'surface', 'surface'];
  function photosDe(p) {
    const ph = tab(p.carte && p.carte.photos), ro = tab(p.carte && p.carte.roles);
    return ph.slice(0, MAXPH).map((n, i) => ({ u: PHOTO_URL(n), r: PLACES.includes(ro[i]) ? ro[i] : '' })).filter(x => x.u);
  }
  // Nom de chaque photo : « Recto », « Angle 2 », « Surface 1 »… (ou « Photo 3 » sans rôle)
  function nomsPhotos(ph, analyse) {
    const n = {}; return ph.map((x, i) => {
      const r = x.r || (analyse ? ['recto', 'verso'][i] : '');
      if (r === 'recto') return tr('Avant'); if (r === 'verso') return tr('Arrière');
      if (r === 'angle' || r === 'surface') { n[r] = (n[r] || 0) + 1; return F(r === 'angle' ? 'Angle {0}' : 'Surface {0}', n[r]); }
      return F('Photo {0}', i + 1);
    });
  }
  // Vote en deux temps (Jérémie, 05/12/2026 : « pouvoir envoyer pour pas cliquer accidentellement ») : on choisit, puis « Envoyer »
  const ICO_ENV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  let triCom = (() => { try { return localStorage.getItem('callit.v1.slTriCom') === 'recent' ? 'recent' : 'aime'; } catch (e) { return 'aime'; } })();
  const BR = new Map(); // id → { oui, n } choisis mais pas encore envoyés
  const br = id => BR.get(String(id)) || {};
  const choix = (id, t, v, l) => `<button class="btn${br(id)[t] === v ? ' on' : ''}" data-so="choix" data-id="${id}" data-t="${t}" data-v="${v}" aria-pressed="${br(id)[t] === v}">${l}</button>`;
  // Le bouton dit ce qui part : « Envoyer · Oui, 8 », « Envoyer · Excellent »… (pas de consignes grises, Jérémie 05/12/2026)
  const envoi = (id, resume) => `<div class="so-env"><button class="btn primary" data-so="envoyer" data-id="${id}">${tr('Envoyer')}${resume ? ` <span class="so-env-r">· ${esc(resume)}</span>` : ''}</button></div>`;
  // La carte du post (Jérémie, 05/12/2026 : « pouvoir cliquer sur la carte pour aller voir la fiche et les prix, et l'ajouter à nos envies ») :
  // une ligne sous les photos : vignette officielle, nom, set, cote → fiche ; ☆ à droite = envies (même liste que la fiche)
  const ligneCarte = p => {
    const k = p.carte && p.carte.cle, c = k && (!p.jeu || p.jeu === GAME) ? BYKEY.get(k) : null; if (!c) return '';
    const cote = typeof price === 'function' ? price(c) : null, w = typeof wished === 'function' && wished(k);
    const nom = typeof cardName === 'function' ? cardName(c) : (p.carte.nom || ''), info = (typeof setName === 'function' ? setName(c.set) : '') + (typeof numLabel === 'function' ? ' · ' + numLabel(c) : '');
    return `<div class="so-carte"><a class="so-carte-l" href="#/carte/${encodeURIComponent(k)}"><span class="so-carte-i">${typeof cimg === 'function' ? cimg(c) : ''}</span><span class="grow"><b>${esc(nom)}</b><span class="small">${esc(info)}</span></span>${cote ? `<span class="so-carte-p">${esc(prixTxt(cote))}</span>` : ''}<span class="so-carte-f" aria-hidden="true">›</span></a><button class="so-carte-w${w ? ' on' : ''}" data-so="envie" data-k="${esc(k)}" aria-pressed="${!!w}" aria-label="${tr(w ? 'Retirer de mes envies' : 'Ajouter à mes envies')}">${typeof icon === 'function' ? icon('heart', 20) : (w ? '♥' : '♡')}</button></div>`;
  };
  // Analyse lancée par l'équipe sur les photos d'un membre (post Mew de Francesco, choix de Jérémie le 05/12/2026) : on l'écrit
  const parEquipe = p => p.carte && p.carte.par === 'callit' ? `<div class="so-ligne small so-par"><span class="grow">${tr('Analyse faite par l’équipe CallIt! sur ses photos')}</span></div>` : '';
  function blocVote(p) {
    if (!p.a_grader) return '';
    const a = me && p.user_id === me.id, voted = p.mon_vote, n = p.oui + p.non, recu = p.grade && p.grade.etat === 'recue';
    const avis = n ? `${p.note_moy != null ? `${tr('Avis')} <b>${noteTxt(p.note_moy)}</b> · ` : ''}${F(n > 1 ? '{0} votes' : '{0} vote', n)}` : tr('Pas encore de vote');
    // Publié sans Analyse complète (05/12, Mew de France_sco_95) : la note ne vient que du centrage, on l'écrit
    const pill = p.carte && p.carte.note ? (p.carte.ctr ? `<span class="so-pill">${tr('Centrage')} <b>${esc(noteTxt(p.carte.note))}</b></span>` : `<span class="so-pill">CallIt! <b>${esc(noteTxt(p.carte.note))}</b> ${tr('max')}</span>`) : '';
    const tete = `<div class="so-q"><b>${tr('À grader ?')}</b>${voted || a || recu ? `<span class="so-pill">${avis}</span>` : pill}</div>`;
    const t1 = tete + parEquipe(p);
    if (voted || a || recu) return t1 + (n ? `<div class="so-bar-l"><span>${tr('À grader')}</span><div class="so-bar"><i style="width:${Math.round(100 * p.oui / n)}%"></i></div><span>${F('{0} % oui', Math.round(100 * p.oui / n))}</span></div>` : '');
    const b0 = br(p.id);
    return t1 + `<div class="so-vote">${choix(p.id, 'oui', 1, ICO.oui + ' ' + tr('Oui, à grader'))}${choix(p.id, 'oui', 0, ICO.non + ' ' + tr('Non'))}</div>
${b0.oui === 1 ? `<div class="so-seg" role="group" aria-label="${tr('Ta note')}">${NOTES.map(v => choix(p.id, 'n', v, v)).join('')}</div>` : ''}${b0.oui != null ? envoi(p.id, b0.oui === 1 ? tr('Oui') + (b0.n != null ? ', ' + b0.n : '') : tr('Non')) : ''}`;
  }
  // « Combien ça vaut ? » : la cote CallIt! à côté, puis chacun donne son prix (gardé en euros, montré dans la devise de chacun)
  const prixTxt = v => typeof eur === 'function' ? eur(+v) : Math.round(+v) + ' €';
  function blocPrix(p) {
    const c = p.carte && p.carte.cle && (!p.jeu || p.jeu === GAME) ? BYKEY.get(p.carte.cle) : null, cote = c && typeof price === 'function' ? price(c) : null;
    const moi = me && p.user_id === me.id, n = p.prix_n || 0;
    const cotePill = cote ? `<span class="so-pill">${tr('Cote')} <b>${esc(prixTxt(cote))}</b></span>` : '';
    // « Bonne affaire ? » (Jérémie, 05/12/2026) : le prix qu'on lui propose, les membres votent Bonne affaire / Trop cher
    const pro = p.carte && +p.carte.propose > 0 ? +p.carte.propose : 0;
    if (pro) {
      const nv = (p.oui || 0) + (p.non || 0), vu = p.mon_vote && p.mon_vote.oui != null;
      const t0 = `<div class="so-q"><b>${tr('Bonne affaire ?')}</b><span class="so-pill"><b>${esc(prixTxt(pro))}</b>${cote ? ` · ${tr('Cote')} ${esc(prixTxt(cote))}` : ''}</span></div>`;
      if (moi || vu) return t0 + (nv ? `<div class="so-bar-l"><span>${tr('Bonne affaire')}</span><div class="so-bar"><i style="width:${Math.round(100 * p.oui / nv)}%"></i></div><span>${F('{0} % oui', Math.round(100 * p.oui / nv))}</span></div>` : `<div class="so-ligne"><span class="grow">${tr('Pas encore de vote')}</span></div>`);
      return t0 + `<div class="so-vote">${choix(p.id, 'oui', 1, ICO.oui + ' ' + tr('Bonne affaire'))}${choix(p.id, 'oui', 0, ICO.non + ' ' + tr('Trop cher'))}</div>${br(p.id).oui != null ? envoi(p.id, br(p.id).oui === 1 ? tr('Bonne affaire') : tr('Trop cher')) : ''}`;
    }
    const tete = `<div class="so-q"><b>${tr('Ton prix ?')}</b>${cotePill}</div>`;
    const res = n ? `<div class="so-ligne"><span class="grow">${F(n > 1 ? 'Les membres · {0} prix' : 'Les membres · {0} prix', n)}</span><b>${esc(n > 1 && Math.round(p.prix_bas) !== Math.round(p.prix_haut) ? prixTxt(p.prix_bas) + '–' + prixTxt(p.prix_haut) : prixTxt(p.prix_bas))}</b></div>` : '';
    if (moi || p.mon_prix != null) return tete + (res || `<div class="so-ligne"><span class="grow">${tr('Pas encore de prix')}</span></div>`) + (p.mon_prix != null ? `<div class="so-ligne small"><span class="grow">${F('Tu as dit {0}.', esc(prixTxt(p.mon_prix)))}</span></div>` : '');
    return tete + `<form class="so-prix" data-so-prix="${p.id}"><label class="so-prix-c"><input name="v" inputmode="decimal" autocomplete="off" placeholder="${tr('Ton estimation')}" aria-label="${tr('Ton prix')}"><span class="so-prix-d" aria-hidden="true">${esc(curSym())}</span></label><button class="so-prix-go" aria-label="${tr('Envoyer mon prix')}">${ICO_ENV}</button></form>`;
  }
  // « Quel état ? » : chacun touche une note ; la moyenne s'affiche après son vote
  function blocEtat(p) {
    const moi = me && p.user_id === me.id, n = p.nb_notes || 0, mien = p.mon_vote && p.mon_vote.note != null ? +p.mon_vote.note : null;
    // « Quel état ? » parle en états (11/12/2026, Jérémie : « pourquoi nous CallIt! c'est 5 alors qu'on a des états ? ») :
    // l'état de l'Analyse (MT, NM/EX, EX/GD…) en pastilles de couleur ; jamais de note
    // montré seulement après son vote (ou sur son post) : sinon l'avis de CallIt! oriente le vote (11/12, Jérémie)
    const et = (moi || mien != null) && p.carte && typeof p.carte.etat === 'string' && /^[A-Z]{2}(\/[A-Z]{2})?$/.test(p.carte.etat) ? p.carte.etat : '';
    const pill = et ? `<span class="so-pill so-pill-et" title="${esc(et.split('/').join(' / '))}" aria-label="CallIt! ${esc(et.split('/').join(' / '))}"><span class="so-pe-m">CallIt!</span>${et.split('/').map(k => `<i class="so-cdot" style="background:${COND_COL[k] || '#888'}"></i>`).join('')}</span>`
      : '';
    const tete = `<div class="so-q"><b>${tr('Quel état ?')}</b>${pill}</div>` + parEquipe(p);
    const cm = p.note_moy != null ? condDe(p.note_moy) : '', nomC = k => (CONDS.find(c => c[0] === k) || [])[1] || k;
    const res = n && cm ? `<div class="so-ligne so-ligne-et"><span class="grow">${F('Avis des membres · {0} avis', n)}</span><span class="so-cdot" style="background:${COND_COL[cm]}"></span><b>${esc(nomC(cm))}</b></div>` : '';
    const sel = br(p.id).n != null ? br(p.id).n : mien;
    // Après mon vote (ou sur ma publication) : le % des membres sous chaque état, jamais avant (pour ne pas influencer)
    const rep = (mien != null || moi) && p._rep ? p._rep : null, tot = rep ? Object.values(rep).reduce((a, b) => a + b, 0) : 0;
    const pc = k => tot ? Math.round(100 * (rep[k] || 0) / tot) : 0;
    const boutons = moi && !rep ? '' : `<div class="so-notes-e${rep ? ' pct' : ''}">${CONDS.map(([k, l]) => { const v = condVal(k); return `<button class="${sel === v ? 'on' : ''}${rep && !pc(k) ? ' zero' : ''}" ${moi ? 'disabled' : `data-so="choix" data-id="${p.id}" data-t="n" data-v="${v}"`} aria-pressed="${sel === v}" aria-label="${esc(l)}${rep ? ' ' + pc(k) + ' %' : ''}" title="${esc(l)}"${rep ? ` style="--p:${pc(k)}%"` : ''}><span class="so-et"><i class="so-cdot" style="background:${COND_COL[k]}"></i>${k}</span>${rep ? `<small>${pc(k)} %</small>` : ''}</button>`; }).join('')}</div>${br(p.id).n != null && br(p.id).n !== mien ? envoi(p.id, nomC(condDe(br(p.id).n))) : ''}`;
    return tete + boutons + (mien != null || moi ? res || `<div class="so-ligne"><span class="grow">${tr('Pas encore de note')}</span></div>` : '');
  }
  function blocQuestion(p) {
    const q = qDe(p);
    if (q === 'grader') return blocVote(p);
    if (q === 'prix') return blocPrix(p);
    if (q === 'etat') return blocEtat(p);
    return '';
  }
  function suiviGrade(p, detail) {
    const g = p.grade; if (!g || typeof g !== 'object') return '';
    if (g.etat === 'envoyee') return `<div class="so-status"><span class="so-dot"></span><span><b>${F('Envoyée chez {0}', esc(g.societe || ''))}</b> · ${quand(g.quand)}</span></div>`;
    if (g.etat === 'recue') {
      // Société et numéro sont écrits par l'auteur : le lien n'existe que pour une société de la liste et un numéro simple
      const soc = typeof g.societe === 'string' && Object.prototype.hasOwnProperty.call(CERT, g.societe) ? g.societe : '';
      const num = typeof g.cert === 'string' || typeof g.cert === 'number' ? String(g.cert).trim() : '';
      const lien = soc && /^[A-Za-z0-9][A-Za-z0-9 -]{0,19}$/.test(num) ? `<a class="btn small" href="${esc(CERT[soc](num))}" target="_blank" rel="noopener">${tr('Vérifier')}</a>` : '';
      return `<div class="so-status ok"><span class="so-dot"></span><span class="grow"><b>${esc(g.societe || '')} ${esc(noteTxt(g.note))}</b>${detail && g.cert ? ` · ${tr('certificat')} ${esc(g.cert)}` : ''}</span>${lien}</div>`;
    }
    return '';
  }
  // Une publication qui ne peut pas être dessinée est sautée : les autres s'affichent quand même
  const carteSure = (p, detail) => { try { return carte(p, detail); } catch (e) { return ''; } };
  function carte(p, detail) {
    const ph = photosDe(p), titre = p.carte ? [p.carte.nom, p.carte.info].filter(Boolean).join(' · ') : '';
    const sous = p.kind === 'salle' ? tr(QUOI.salle) : titre || tr(QUOI[p.kind] || '');
    const moi = me && p.user_id === me.id;
    const tete = `<div class="so-who">${av(p.user_id, p.pseudo)}<a class="grow so-lien" href="#/salles/u/${p.user_id}"><span class="so-name">${esc(p.pseudo)}</span><span class="small">${esc(sous)} · ${quand(p.cree)}${p.jeu && p.kind !== 'salle' ? ' · ' + esc(nomJeu(p.jeu)) : ''}</span></a>${moi || p.suivi || location.hash.startsWith('#/salles/u/' + p.user_id) ? '' : `<button class="btn small" data-so="suivre" data-u="${p.user_id}">${tr('Suivre')}</button>`}<button class="iconbtn so-plus" data-so="plus" data-id="${p.id}" aria-label="${tr('Plus')}">⋯</button></div>`;
    let corps = '';
    if (p.kind === 'salle') {
      const v = PHOTO_URL(p.vignette);
      corps = `<a class="so-salle" href="#/salle/v/${p.user_id}">${v ? `<img src="${v}" alt="" loading="lazy">` : '<span class="so-salle-vide"></span>'}<span class="btn small so-visiter">${tr('Visiter')}</span></a>`;
    } else if (ph.length) {
      // Les photos sur la nébuleuse de l'Analyse, aux couleurs de la carte, et qu'on incline au doigt (Jérémie, 06/12/2026 : « le feed manque de caractère »)
      corps = `<div class="so-scene" data-scene="${p.id}" data-src="${esc(ph[0].u)}"><div class="aa-bg" aria-hidden="true"></div><button class="so-duo n${Math.min(ph.length, 2)}" data-so="voir" data-id="${p.id}" aria-label="${tr('Voir les photos en grand')}">${ph.slice(0, 2).map(x => `<span class="so-tilt"><img src="${x.u}" alt="" loading="lazy" draggable="false"><i class="so-reflet" aria-hidden="true"></i></span>`).join('')}</button><span class="so-zoom">⤢ ${p.kind === 'analyse' && ph.length <= 2 ? tr('Avant, arrière, 4 coins') : F(ph.length > 1 ? '{0} photos' : '{0} photo', ph.length)}</span></div>`;
    }
    const txt = p.texte ? `<p class="so-txt${qDe(p) === 'histoire' ? ' so-hist' : ''}" data-noi18n>${esc(p.texte)}</p>` : '';
    const pied = `<div class="so-acts"><button class="so-act${p.j_aime ? ' on' : ''}" data-so="aime" data-id="${p.id}" aria-pressed="${!!p.j_aime}">${bi(p.j_aime, '♡', '♥')} <span class="so-nb num" style="--n:${String(p.aime + (p.j_aime ? 0 : 1)).length}">${p.aime}</span></button>${detail ? `<span class="so-act">${ICO.com} ${p.nb_com}</span>` : `<a class="so-act" href="#/salles/p/${p.id}" aria-label="${tr('Commentaires')}">${ICO.com} ${p.nb_com}</a>`}<button class="so-act so-part" data-so="partager" data-id="${p.id}" aria-label="${tr('Partager')}">${ICO.part}</button></div>`;
    const why = !detail && (V.onglet === 'grader' || V.onglet === 'pour' || V.onglet === 'abos') && p._why && !p.mon_vote ? `<div class="so-why${p._ic === '1' ? ' n' : ''}" data-noi18n><i aria-hidden="true">${p._ic}</i>${esc(p._why)}</div>` : '';
    return `<article class="so-post" data-pid="${p.id}">${tete}${grTag(p)}${moi && p.attente ? ligneAttente(p) : ''}${why}${qDe(p) === 'histoire' ? `<div class="so-q"><b>${tr('Son histoire')}</b></div>` : ''}${corps}${ligneCarte(p)}${blocQuestion(p)}${txt}${suiviGrade(p, detail)}${pied}</article>`;
  }

  // Rang « Œil de grader » d'un compte qui a un pseudo (04/12/2026, demandé par Jérémie : abonnés + rang sur le profil)
  const lireRang = uid => fetch((typeof SHARE_API === 'string' ? SHARE_API : '') + '/api/rang?u=' + encodeURIComponent(uid), { cache: 'no-store' })
    .then(r => r.ok ? r.json() : null).then(o => o && Number.isInteger(o.rang) ? o.rang : null).catch(() => null);
  const RANG_OK = r => r != null && typeof RANGS_NOMS !== 'undefined' && RANGS_NOMS[r];
  const rangTxt = r => RANG_OK(r) ? `<span class="so-rang">${typeof badgeRang === 'function' ? badgeRang(r, 28) : ''}<b>${esc(F(RANGS_NOMS[r]))}</b></span>` : '';
  /* ---------- Onglet « Moi » (04/12/2026) ----------
     Retour de Jérémie : trop de boutons et une page vide. Un seul bloc profil (tout le bloc mène au profil), puis
     « Pour bien démarrer » (5 petites choses à faire, cochées toutes seules) et « Tes cartes à montrer » (sa collection,
     de la plus chère à la moins chère ; toucher une carte ouvre la publication avec son nom). Toujours quelque chose à faire. */
  let moiInfo = null; // { cle, vote, suivi, salle } lu à l'ouverture de l'onglet
  async function chargerMoi() {
    if (!me) return; const cle = me.id; if (moiInfo && moiInfo.cle === cle && Date.now() - moiInfo.t < 60000) return;
    moiInfo = { cle, t: Date.now() };
    try {
      const c = await client(); if (profil === undefined) await lireProfil();
      const [vo, ab, sa, nb, rang, oe] = await Promise.all([
        c.from('sl_votes').select('post_id', { count: 'exact', head: true }).eq('user_id', me.id),
        c.from('sl_abonnements').select('suivi', { count: 'exact', head: true }).eq('suiveur', me.id),
        c.from('sl_salles').select('user_id').eq('user_id', me.id).maybeSingle(),
        c.from('sl_abonnements').select('suiveur', { count: 'exact', head: true }).eq('suivi', me.id), lireRang(me.id), c.rpc('sl_bon_oeil', { qui: me.id })]);
      Object.assign(moiInfo, { vote: (vo.count || 0) > 0, suivi: (ab.count || 0) > 0, salle: !!sa.data, nb: nb.count || 0, rang, oeil: oe && oe.data });
    } catch (e) { /* sans réseau : la liste reste sans coches */ }
    if (V.onglet === 'moi') dessiner();
  }
  const CHEV = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  function blocMoi() {
    if (!me) return `<div class="so-blk so-moi"><div class="so-moi-l"><span class="grow small">${tr('Connecte-toi pour voir ton profil : tes publications, tes abonnés et ton score « Bon œil ».')}</span><a class="btn small primary" href="#/reglages?compte=connecter">${tr('Me connecter')}</a></div></div>`;
    chargerMoi();
    const pseudo = profil && profil.pseudo, mi = moiInfo || {};
    const prof = pseudo ? heroProfil(me.id, { pseudo, nb: mi.nb, rang: mi.rang, oeil: mi.oeil }, { lien: true }) : `<a class="so-blk so-prof so-moi-prof" href="#/salles/moi">${av(me.id, pseudo || '?', 'g')}<span class="grow"><b>${pseudo ? esc(pseudo) : tr('Mon profil')}</b>${pseudo ? `<span class="so-prof-l">${rangTxt(mi.rang)}<span class="small">${F(mi.nb > 1 ? '{0} abonnés' : '{0} abonné', mi.nb || 0)}</span></span>` : `<span class="small">${tr('Pas encore de pseudo')}</span>`}</span>${CHEV}</a>`;
    const salleOk = window.CallItSalle && CallItSalle.dispo();
    const etapes = [
      ['monpseudo', tr('Choisir ton pseudo'), !!pseudo],
      ['publier', tr('Publier ta première carte'), fil.posts.length > 0],
      ['allervoter', tr('Voter sur une carte « À grader ? »'), !!mi.vote],
      ['allersuivre', tr('Suivre un collectionneur'), !!mi.suivi],
      ...(salleOk ? [['sallepub', tr('Publier ta salle 3D'), !!mi.salle]] : [])];
    const faites = etapes.filter(e => e[2]).length;
    const liste = faites === etapes.length ? '' : `<div class="so-blk so-moi"><div class="so-moi-h"><b class="grow">${tr('Pour bien démarrer')}</b><span class="small">${F('{0} sur {1}', faites, etapes.length)}</span></div>
      ${etapes.map(([k, l, ok]) => ok ? `<div class="so-moi-l ok"><span class="so-moi-c" aria-hidden="true">✓</span><span class="grow">${l}</span></div>` : `<button class="so-moi-l" data-so="${k}"><span class="so-moi-c" aria-hidden="true"></span><span class="grow">${l}</span>${CHEV}</button>`).join('')}</div>`;
    const items = typeof vtItems === 'function' ? vtItems().slice(0, 8) : [];
    const cartes = items.length ? `<div class="so-blk so-moi"><div class="so-moi-h"><b class="grow">${tr('Tes cartes à montrer')}</b><span class="small">${tr('Touche pour publier')}</span></div>
      <div class="so-moi-cartes">${items.map(x => `<button class="so-moi-carte" data-so="pubcarte" data-k="${esc(x.c.key)}" aria-label="${esc(F('Publier {0}', cardName(x.c)))}">${cimg(x.c, { it: x.it })}</button>`).join('')}</div></div>`
      : `<a class="so-blk so-moi so-moi-l" href="#/recherche"><span class="grow"><b>${tr('Ajoute tes cartes')}</b><span class="small" style="display:block">${tr('Elles apparaîtront ici, prêtes à être montrées.')}</span></span>${CHEV}</a>`;
    return prof + liste + cartes;
  }

  /* ---------- Choisir son image de profil (04/12/2026) ----------
     1. une carte : sa collection (les plus chères d'abord) ou la recherche ; 2. cadrer dans le rond (glisser + zoom). */
  const avCarteUrl = c => { try { const o = imgOrder(c, PKM ? prefLang(c) : 'x'); return o[0] ? new URL(imgUrl(c, o[0], 'high'), 'https://callitcards.com/').href : ''; } catch (e) { return ''; } };
  function choisirAvatar() {
    choisirCarte(tr('Choisir une carte'), (c, u) => cadrerAvatar(u, c ? cardName(c) : ''), AV.get(me.id) ? { label: tr('Retirer l’image'), fait: () => enregistrerAvatar(null) } : null);
  }
  function cadrerAvatar(url, c) {
    const a = { i: url, x: 50, y: 22, z: 2.2 }, d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Cadrer l’image')}</b>
      <div class="row" style="gap:12px"><span class="small grow">${tr('Glisse pour choisir la zone, et zoome.')}</span><span class="small">${esc(c)}</span></div>
      <div class="so-cadre"><div class="so-cadre-img"></div><div class="so-cadre-rond" aria-hidden="true"></div></div>
      <label class="so-av-zoom"><span aria-hidden="true">−</span><input type="range" name="z" min="1" max="5" step="0.05" value="${a.z}" aria-label="${tr('Zoom')}"><span aria-hidden="true">+</span></label>
      <div class="btns"><button class="btn" value="cancel">${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Enregistrer')}</button></div></form>`;
    document.body.appendChild(d);
    const im = d.querySelector('.so-cadre-img'), cadre = d.querySelector('.so-cadre');
    const maj = () => { im.style.cssText = avStyle(a); };
    maj();
    let dep = null;
    cadre.addEventListener('pointerdown', e => { dep = { px: e.clientX, py: e.clientY, x: a.x, y: a.y }; cadre.setPointerCapture(e.pointerId); });
    cadre.addEventListener('pointermove', e => { if (!dep) return; const W = cadre.clientWidth, w = W * a.z, h = w * 88 / 63;
      a.x = Math.max(0, Math.min(100, dep.x - (e.clientX - dep.px) / Math.max(1, w - W) * 100));
      a.y = Math.max(0, Math.min(100, dep.y - (e.clientY - dep.py) / Math.max(1, h - W) * 100)); maj(); });
    cadre.addEventListener('pointerup', () => { dep = null; }); cadre.addEventListener('pointercancel', () => { dep = null; });
    d.querySelector('[name=z]').addEventListener('input', e => { a.z = +e.target.value; maj(); });
    d.addEventListener('close', () => { const v = d.returnValue; d.remove(); if (v === 'ok') enregistrerAvatar(a); });
    d.showModal();
  }
  async function enregistrerAvatar(a) {
    try {
      const c = await client(), r = a ? { av_img: a.i, av_x: Math.round(a.x * 10) / 10, av_y: Math.round(a.y * 10) / 10, av_z: Math.round(a.z * 100) / 100 } : { av_img: null };
      const { error } = await c.from('sl_profils').update(r).eq('user_id', me.id); if (error) throw error;
      if (a) AV.set(me.id, { i: a.i, x: r.av_x, y: r.av_y, z: r.av_z }); else AV.set(me.id, null);
      toast(a ? tr('Image enregistrée') : tr('Image retirée')); dessiner();
    } catch (e) { toast(tr('Envoi impossible. Réessaie plus tard.')); }
  }

  /* ---------- En-tête de profil sur la nébuleuse (04/12/2026, « fais mieux », d'après la maquette validée du 29/11) ----------
     La nébuleuse prend les couleurs de l'image de profil (sinon ses teintes par défaut). */
  // Le pseudo reste sur UNE ligne (16/12/2026, Jérémie : « que le nom aille à la ligne c'est très laid ») :
  // s'il ne tient pas, il rapetisse (jusqu’à 18 px, puis « Suivre » passe dessous), puis se coupe avec « … » en dernier recours
  function ajusterNoms() {
    document.querySelectorAll('.so-hero:not(.so-gr-hero) .so-hero-nom').forEach(n => {
      const h = n.closest('.so-hero'), tasse = () => { let t = parseFloat(getComputedStyle(n).fontSize) || 28; while (n.scrollWidth > n.clientWidth + 1 && t > 18) { t -= 1; n.style.fontSize = t + 'px'; } };
      h.classList.remove('nom-long'); n.style.fontSize = ''; tasse();
      // toujours trop long : « Suivre » passe sous le pseudo pour lui laisser toute la largeur
      if (n.scrollWidth > n.clientWidth + 1 && h.querySelector('.so-hero-in > .so-hero-suivre')) { h.classList.add('nom-long'); n.style.fontSize = ''; tasse(); }
    });
  }
  window.addEventListener('resize', () => { if (document.querySelector('.so-hero-nom')) ajusterNoms(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ajusterNoms());
  function heroProfil(uid, x, o = {}) {
    const moi = me && me.id === uid, a = AV.get(uid), ob = x.oeil || { total: 0, justes: 0 }, nbP = (x.posts || []).length;
    const stat = (n, l) => `<span class="so-hero-st"><b>${n}</b><span>${l}</span></span>`;
    const rang = RANG_OK(x.rang); // badge dans la rangée des chiffres, nom du rang dessous (choix du 05/12) ; Bon œil seulement dès le 1er pronostic vérifié
    const stats = `<div class="so-hero-sts">${rang ? `<span class="so-hero-st so-hero-st-rang">${badgeRang(x.rang, 44, true)}<span>${esc(F(RANGS_NOMS[x.rang]))}</span></span>` : ''}${stat(x.nb || 0, x.nb > 1 ? tr('abonnés') : tr('abonné'))}${ob.total ? stat(`${ob.justes}/${ob.total}`, tr('Bon œil')) : ''}${o.lien ? '' : stat(nbP, nbP > 1 ? tr('publications') : tr('publication'))}</div>`;
    const avatar = moi && !o.lien ? `<button class="so-av-btn" data-so="avatar" aria-label="${tr('Changer mon image')}">${av(uid, x.pseudo, 'xl')}<span class="so-av-crayon" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></span></button>` : av(uid, x.pseudo, 'xl');
    const chev = o.lien ? `<span class="so-hero-chev" aria-hidden="true">${CHEV}</span>` : '';
    const mutuel = !moi && !o.lien && x.suivi && x.suitMoi;
    const suivre = o.lien || moi ? '' : `<button class="so-hero-suivre${x.suivi ? ' on' : ''}" data-so="${x.suivi ? 'nesuisplus' : 'suivre'}" data-u="${uid}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${x.suivi ? '<path d="M5 12.5l4.5 4.5L19 7"/>' : '<path d="M12 5v14M5 12h14"/>'}</svg>${bi(x.suivi, tr('Suivre'), tr('Abonné'))}</button>`;
    // Abonnés l'un de l'autre (13/12/2026) : « Te suit aussi » et le bouton « Écrire » à côté de « Abonné »
    const vend = puceVend(x.vend), ok = x.vend === 'boutique' && x.bq, sousNom = (vend ? `<span class="so-hero-vend${ok ? ' ok' : ''}">${ok ? CHK : ''}${vend}</span>` : '') + (!moi && !o.lien && x.suitMoi ? `<span class="so-hero-rang">${tr('Te suit aussi')}</span>` : '');
    const acts = mutuel ? `<div class="so-hero-acts">${suivre}<a class="so-hero-suivre so-hero-ecrire" href="#/salles/m/${esc(uid)}">${BULLE}${tr('Écrire')}</a></div>` : '';
    const corps = `<div class="aa-bg" aria-hidden="true"></div><div class="so-hero-in"><span class="so-hero-av">${avatar}</span><div class="so-hero-id"><b class="so-hero-nom${String(x.pseudo || '').length > 16 ? ' tres-long' : String(x.pseudo || '').length > 9 ? ' long' : ''}">${esc(x.pseudo)}</b>${sousNom}</div>${mutuel ? '' : suivre}${chev}</div>${acts}${stats}`;
    const k = uid + '|' + (a ? a.i : '');
    return o.lien ? `<a class="so-hero" href="#/salles/moi" data-neb="${esc(k)}">${corps}</a>` : `<div class="so-hero" data-neb="${esc(k)}">${corps}</div>`;
  }
  function couleursAvatar(src) { // petite copie (CORS) pour les teintes ; null si l'image refuse
    return new Promise(ok => { if (!src) return ok(null); const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const cv = document.createElement('canvas'); cv.width = 96; cv.height = 134; cv.getContext('2d').drawImage(im, 0, 0, 96, 134); ok(cv.toDataURL('image/jpeg', .8)); } catch (e) { ok(null); } };
      im.onerror = () => ok(null); im.src = src; });
  }
  function nebuleuses() { // un dessin par en-tête affiché ; la nébuleuse rend son contexte dès que l'en-tête quitte l'écran
    if (!window.CallItAttente || !CallItAttente.nebuleuse) return;
    document.querySelectorAll('.so-hero[data-neb]').forEach(h => {
      const bg = h.querySelector('.aa-bg'); if (!bg || bg._neb) return; bg._neb = true;
      // groupe (« g<id>|<image> ») : les couleurs de son image ; profil : celles de l'image de profil
      const k = h.dataset.neb.split('|'), vivant = () => bg.isConnected, a = k[0][0] === 'g' ? (AV_OK(k.slice(1).join('|')) ? { i: k.slice(1).join('|') } : null) : AV.get(k[0]);
      couleursAvatar(a && a.i).then(u => { if (vivant()) CallItAttente.nebuleuse(h, bg, u, vivant, true); });
    });
  }


  /* Nébuleuse derrière les photos du fil (06/12/2026). Le fil défile et peut montrer beaucoup de posts : seules les scènes
     visibles à l'écran (deux au plus) ont la nébuleuse animée ; les autres gardent un fond fixe aux mêmes couleurs (CSS). */
  let scIO = null; const SC_MAX = 2;
  function scenes() {
    if (!window.CallItAttente || !CallItAttente.nebuleuse || !('IntersectionObserver' in window)) return;
    if (!scIO) scIO = new IntersectionObserver(es => {
      es.forEach(e => { e.target._vu = e.isIntersecting && e.intersectionRatio > .35; });
      document.querySelectorAll('.so-scene').forEach(sc => {
        const bg = sc.querySelector('.aa-bg'); if (!bg) return;
        if (!sc._vu) { bg._neb = false; return; }
        if (bg._neb || document.querySelectorAll('.so-scene .aa-bg canvas.aa-gl').length >= SC_MAX) return; bg._neb = true;
        const vivant = () => sc.isConnected && sc._vu;
        const src = sc.dataset.src || (sc.querySelector('.so-tilt img') || {}).src; // fiche Découvrir : l'image de la carte affichée
        (src && !/^data:/.test(src) ? (window.CallItCouleursImage || couleursAvatar)(src) : Promise.resolve(null)).then(u => { if (vivant()) { CallItAttente.nebuleuse(sc, bg, u, vivant, true); sc.classList.add('neb'); } else bg._neb = false; });
      });
    }, { threshold: [0, .35, .7] });
    document.querySelectorAll('.so-scene').forEach(sc => scIO.observe(sc));
  }
  /* Incliner les cartes (06/12/2026, Jérémie : « on peut pas faire bouger les cartes ») : on les fait pencher en glissant le doigt
     (la page défile toujours de haut en bas), à la souris elles suivent le pointeur ; un reflet passe dessus. Toucher sans glisser
     ouvre les photos en grand, comme avant. */
  const calme = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function pencher(duo, rx, ry) {
    duo.querySelectorAll('.so-tilt').forEach(t => { t.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`; t.style.setProperty('--ry', ry); });
  }
  let geste = null; const TIENT = '.so-scene .so-duo, .so-scene .dc-mur'; // photos d'un post, carte d'une fiche Découvrir
  document.addEventListener('pointerdown', e => {
    const duo = e.target.closest && e.target.closest(TIENT); if (!duo || calme()) return;
    geste = { duo, x: e.clientX, y: e.clientY, m: 0 }; duo.classList.add('tient');
  });
  document.addEventListener('pointermove', e => {
    if (calme()) return;
    if (geste) { const dx = e.clientX - geste.x, dy = e.clientY - geste.y; geste.m = Math.max(geste.m, Math.abs(dx), Math.abs(dy));
      pencher(geste.duo, Math.max(-14, Math.min(14, -dy * .2)), Math.max(-22, Math.min(22, dx * .3))); return; }
    if (e.pointerType !== 'mouse') return;
    const duo = e.target.closest && e.target.closest(TIENT);
    document.querySelectorAll('.survol').forEach(d => { if (d !== duo) { d.classList.remove('survol'); pencher(d, 0, 0); } });
    if (!duo) return; duo.classList.add('survol');
    const r = duo.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
    pencher(duo, -py * 16, px * 22);
  });
  const lacher = () => { if (!geste) return; const g = geste; geste = null; g.duo.classList.remove('tient'); if (g.m > 6) g.duo._glisse = true; pencher(g.duo, 0, 0); setTimeout(() => { g.duo._glisse = false; }, 50); };
  document.addEventListener('pointerup', lacher); document.addEventListener('pointercancel', lacher);
  document.addEventListener('click', e => { const duo = e.target.closest && e.target.closest(TIENT); if (duo && duo._glisse) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  /* ---------- Écrans ---------- */
  // « Découvrir » (05/12/2026) : cartes, histoire et bonnes affaires de mes envies, sans compte (decouvrir.js)
  const ONGLETS = [['pour', 'Pour toi'], ['abos', 'Suivis'], ['groupes', 'Groupes'], ['grader', 'À grader ?'], ['prix', 'Le prix'], ['etat', 'Quel état ?'], ['histoire', 'Histoires'], ['decouvrir', 'Découvrir']];
  // « Moi » n'est plus une puce du Social (05/12/2026) : c'est l'onglet « Profil » de la barre du bas (#/salles/moi)
  if (V.onglet === 'moi') V.onglet = 'pour';
  // Un seul fil (17/12/2026, test avec 6 profils : 8 onglets et 11 filtres pour 1 publication). Les publications des membres,
  // puis les cartes à découvrir. Les onglets reviendront quand il y aura une vingtaine de publications par semaine : FIL_SEUL = false.
  const FIL_SEUL = true;
  if (FIL_SEUL) { V.onglet = 'pour'; V.jeu = ''; }
  function ecranFil() {
    const jeux = JEUX();
    const tete = `<div class="top">${`<button class="iconbtn dw-btn" data-act="vymenu" aria-label="${tr('Menu')}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>`}<h1 class="title grow">${tr('Social')}</h1><span class="so-beta">${tr('Bêta')}</span><button class="btn primary" data-so="publier">+ ${tr('Publier')}</button></div>`;
    const ch = FIL_SEUL ? '' : `<div class="chips so-chips" data-og-seul>${ONGLETS.map(([k, l]) => `<button class="chip${V.onglet === k ? ' on' : ''}" data-so="onglet" data-k="${k}" aria-pressed="${V.onglet === k}">${tr(l)}</button>`).join('')}${jeux.length > 1 && V.onglet !== 'decouvrir' ? `<select class="chip so-jeu" data-so="jeu" aria-label="${tr('Jeu')}"><option value="">${tr('Tous les jeux')}</option>${jeux.map(k => `<option value="${k}"${V.jeu === k ? ' selected' : ''}>${esc(nomJeu(k))}</option>`).join('')}</select>` : ''}</div>`;
    let liste;
    const dc = V.onglet === 'decouvrir' && window.CallItDecouvrir;
    // « Pour toi » : les publications des membres d'abord, puis Découvrir sans fin (même si le fil ne se charge pas)
    const suite = V.onglet === 'pour' && window.CallItDecouvrir && (fil.fin || fil.err) ? `<div class="so-suite">${fil.posts.length ? `<p class="so-sep small">${tr('Tu as vu toutes les publications des membres. La suite : des cartes à découvrir.')}</p>` : ''}${window.CallItDecouvrir.html(dessiner, { ordre: ordreDecouvrir })}</div>` : '';
    if (dc) liste = dc.html(dessiner);
    // Premier chargement (audit des animations, 13/12/2026) : la place du premier post est déjà là, il s'y pose sans pousser la page
    else if (V.onglet === 'pour' && !fil.posts.length && !fil.fin && !fil.err) liste = `<div class="so-post so-squelette" aria-hidden="true"><div class="sq-tete"><i></i><b></b></div><div class="sq-photo"></div><div class="sq-pied"></div></div><div class="so-encore-p small so-vide">${tr('Chargement…')}</div>` + suite;
    else if (V.onglet === 'pour') liste = fil.posts.map(p => carteSure(p)).join('') + (fil.err && !fil.posts.length ? '' : !fil.fin ? `<div class="so-encore-p small so-vide">${tr('Chargement…')}</div>` : '') + suite;
    else if (fil.err) liste = `<div class="so-vide"><p>${esc(fil.err)}</p><button class="btn" data-so="recharger">${tr('Réessayer')}</button></div>`;
    else if (!fil.posts.length && fil.charge) liste = `<div class="so-vide small">${tr('Chargement…')}</div>`;
    else if (V.onglet === 'groupes' && !fil.posts.length) liste = (GR.mes && GR.mes.length) ? `<div class="so-vide small">${fil.charge ? tr('Chargement…') : tr('Rien de nouveau dans tes groupes. Publie la première carte !')}</div>` : '';
    else if (!fil.posts.length && V.onglet === 'moi') liste = `<div class="so-vide small">${tr('Tes publications s’afficheront ici.')}</div>`;
    else if (!fil.posts.length) liste = `<div class="so-vide"><p>${V.onglet === 'abos' ? tr('Tu ne suis encore personne. Touche « Suivre » sur une publication.') : V.onglet === 'moi' ? tr('Tu n’as encore rien publié.') : tr('Rien pour l’instant. À toi d’ouvrir le bal !')}</p><button class="btn primary" data-so="publier">+ ${tr('Publier')}</button></div>`;
    else liste = fil.posts.map(p => carteSure(p)).join('') + (fil.fin ? (V.onglet === 'abos' ? `<p class="so-sep small">${tr('C’est tout pour les collectionneurs que tu suis. D’autres publications t’attendent dans « Pour toi ».')}</p>` : '') : `<button class="btn so-plus-btn" data-so="encore">${bi(fil.charge, tr('Voir plus'), tr('Chargement…'))}</button>`);
    const accueil = load('slAccueilVu', false) ? '' : `<div class="so-blk so-accueil"><div class="so-accueil-h"><b class="grow">${tr('Bienvenue dans le Social')}</b><button class="iconbtn so-plus" data-so="accueilvu" aria-label="${tr('Fermer')}">✕</button></div><div class="so-acc-l"><span><b>1</b>${tr('Vote sur une carte')}</span><span><b>2</b>${tr('Suis un collectionneur')}</span><span><b>3</b>${tr('Publie la tienne')}</span></div><button type="button" class="btn small so-acc-go" data-so="publier">+ ${tr('Publier ma première carte')}</button></div>`;
    const moiTete = V.onglet === 'moi' ? blocMoi() : V.onglet === 'groupes' ? blocGroupes() : '';
    return `<div class="so">${tete}${ch}<div class="so-feed">${V.onglet === 'moi' ? '' : accueil}${moiTete}${liste}</div></div>${tabs('salles')}`;
  }
  function ecranPost(id) {
    const x = cache.get('p' + id);
    const tete = `<div class="top">${backBtn()}<h1 class="title grow">${x && x.post && qDe(x.post) === 'grader' ? tr('À grader ?') : tr('Publication')}</h1></div>`;
    if (!x || x.charge) return `<div class="so">${tete}<div class="so-vide small">${tr('Chargement…')}</div></div>`;
    if (!x.post) return `<div class="so">${tete}<div class="so-vide"><p>${tr('Cette publication n’existe plus ou n’est pas visible.')}</p><a class="btn small primary" href="#/salles">${tr('Voir le fil')}</a></div></div>${tabs('salles')}`;
    const p = x.post, moi = me && p.user_id === me.id;
    const cmp = qDe(p) === 'grader' && (p.mon_vote || moi || (p.grade && p.grade.etat === 'recue')) ? `<div class="so-blk"><div class="so-cmp"><div><span class="small">${tr(p.carte && p.carte.ctr ? 'Centrage seul' : 'Analyse CallIt!')}</span><b>${p.carte && p.carte.note ? esc(noteTxt(p.carte.note)) : '–'}</b> <span class="small">${tr('au mieux')}</span></div><div><span class="small">${tr('Avis de la communauté')}</span><b>${p.note_moy != null ? esc(noteTxt(p.note_moy)) : '–'}</b> <span class="small">${F(p.oui + p.non > 1 ? '{0} votes' : '{0} vote', p.oui + p.non)}</span></div></div>${p.mon_vote ? `<div class="small" style="margin-top:6px">${F('Tu as voté {0}.', (p.mon_vote.oui ? tr('oui') : tr('non')) + (p.mon_vote.note != null ? ', ' + noteTxt(p.mon_vote.note) : ''))} <button class="linkbtn" data-so="voir" data-id="${p.id}">${tr('Changer')}</button></div>` : ''}</div>` : '';
    const suivi = moi && qDe(p) === 'grader' ? (!p.grade ? `<div class="so-blk row"><span class="grow small">${tr('Tu l’envoies faire grader ? Dis-le, les votants verront qui avait raison.')}</span><button class="btn small" data-so="envoyee" data-id="${p.id}">${tr('Envoyée')}</button></div>`
      : p.grade.etat === 'envoyee' ? `<div class="so-blk row"><span class="grow small">${tr('Ta carte est revenue ? Entre la note et le numéro du certificat.')}</span><button class="btn small" data-so="recue" data-id="${p.id}">${tr('Note reçue')}</button></div>` : '') : '';
    // Tri des commentaires (Jérémie, 05/12/2026) : plus aimés (par défaut) ou plus récents ; retenu sur l'appareil
    // Réponses (05/12/2026) : un seul niveau, sous leur commentaire, de la plus ancienne à la plus récente
    const tous = x.coms || [], ids = new Set(tous.map(c => c.id)), haut = tous.filter(c => !c.reponse_a || !ids.has(c.reponse_a));
    const tri = triCom === 'recent' ? [...haut].sort((a, b) => String(b.cree).localeCompare(String(a.cree))) : haut;
    const reps = id => tous.filter(c => c.reponse_a === id).sort((a, b) => String(a.cree).localeCompare(String(b.cree)));
    const triB = haut.length > 1 ? `<div class="so-tri" role="group" aria-label="${tr('Trier les commentaires')}">${[['aime', 'Plus aimés'], ['recent', 'Plus récents']].map(([v, l]) => `<button data-so="tricom" data-v="${v}" class="${triCom === v ? 'on' : ''}" aria-pressed="${triCom === v}">${tr(l)}</button>`).join('')}</div>` : '';
    const unCom = (c, r) => `<div class="so-com${r ? ' so-rep' : ''}">${av(c.user_id, c.pseudo, 'p')}<div class="grow"><a class="so-name" href="#/salles/u/${c.user_id}">${esc(c.pseudo || '?')}</a>${c.vote ? `<span class="so-vt${c.vote.oui === true ? ' oui' : c.vote.oui === false ? ' non' : ''}">${c.vote.oui == null ? esc(condDe(c.vote.note) || '') : (c.vote.oui ? tr('oui') : tr('non')) + (c.vote.note != null ? ' · ' + esc(noteTxt(c.vote.note)) : '')}</span>` : ''}<div data-noi18n>${esc(c.texte)}</div><div class="small so-com-pied"><span>${quand(c.cree)}</span><button class="so-act so-com-aime${c.j_aime ? ' on' : ''}" data-so="aimecom" data-id="${c.id}" data-p="${p.id}" aria-pressed="${!!c.j_aime}" aria-label="${tr('J’aime')}">${bi(c.j_aime, '♡', '♥')}<span class="so-nb num" style="--n:${String((c.aime || 0) + (c.j_aime ? 0 : 1)).length}">${c.aime || ''}</span></button>${p.commentaires_ok ? `<button class="so-act" data-so="repondre" data-c="${r ? c.reponse_a : c.id}" data-n="${esc(c.pseudo || '')}">${tr('Répondre')}</button>` : ''}${(me && (c.user_id === me.id || moi)) ? `<button class="so-act so-act-d" data-so="suppcom" data-c="${c.id}">${tr('Supprimer')}</button>` : me ? `<button class="so-act so-act-d" data-so="signaler" data-t="commentaire" data-c="${c.id}">${tr('Signaler')}</button>` : ''}</div></div></div>`;
    const coms = tri.map(c => unCom(c) + reps(c.id).map(r => unCom(r, true)).join('')).join('');
    const ecrire = p.commentaires_ok ? `<form class="so-ecrire" data-so-form="com" data-id="${p.id}"><div class="so-rep-a" hidden><span class="grow"></span><button type="button" class="linkbtn" data-so="repondre-x">${tr('Annuler')}</button></div><input class="fld" name="t" maxlength="500" placeholder="${tr('Écrire un commentaire…')}" autocomplete="off"><button class="so-prix-go" aria-label="${tr('Envoyer')}">${ICO_ENV}</button></form>` : `<div class="small">${tr('Commentaires fermés par l’auteur.')}</div>`;
    return `<div class="so">${tete}<div class="so-feed">${carteSure(p, true)}${lienOk(p.carte && p.carte.lien) ? `<a class="so-blk row so-lien-an" href="${esc(lienOk(p.carte.lien))}" target="_blank" rel="noopener"><span class="grow"><b>${tr('Voir l’analyse')}</b><span class="small" style="display:block">${tr('Défauts, gros plans et centrage')}</span></span><span class="btn small">${tr('Ouvrir')}</span></a>` : ''}${cmp}${suivi}<div class="so-blk"><div class="so-com-t"><b class="grow">${F(p.nb_com > 1 ? '{0} commentaires' : '{0} commentaire', p.nb_com)}</b>${triB}</div>${coms}${ecrire}</div></div></div>`;
  }
  /* Mes préférées (05/12/2026, demande de Jérémie « on peut trier nos préférées ? ») : page de classeur 2×2, 3×3 ou 4×3,
     cartes choisies et rangées à la main (« Ranger »), sinon les plus chères. Gardé sur l'appareil : prefs = { ids, fmt }. */
  const PREF_FMT = { '2x2': [2, 4], '3x3': [3, 9], '4x3': [4, 12] };
  const prefCfg = () => { const c = load('prefs', {}) || {}; return { ids: Array.isArray(c.ids) ? c.ids : [], fmt: PREF_FMT[c.fmt] ? c.fmt : '3x3' }; };
  const prefTous = () => typeof vtItems === 'function' ? vtItems() : [];
  function prefListe(cfg, tous) {
    const n = PREF_FMT[cfg.fmt][1];
    if (!cfg.ids.length) return tous.slice(0, n);
    const par = new Map(tous.map(x => [x.it.id, x]));
    return cfg.ids.map(id => par.get(id)).filter(Boolean).slice(0, n);
  }
  // Mes Pokémon préférés sur mon profil (05/12/2026, Jérémie ne les trouvait pas) : le bloc des compteurs, sinon une ligne pour en choisir
  function blocPokemon() {
    if (typeof PKM === 'undefined' || !PKM) return '';
    const b = window.CallItCompteur ? window.CallItCompteur.bloc() : '';
    return b || `<a class="so-blk row" href="#/preferes"><span class="grow"><b>${tr('Mes Pokémon préférés')}</b><span class="small" style="display:block">${tr('Choisis-les pour compter leurs cartes')}</span></span><span class="btn small">${tr('Choisir')}</span></a>`;
  }
  function blocPrefs() {
    const cfg = prefCfg(), tous = prefTous(); if (!tous.length) return '';
    const [col, n] = PREF_FMT[cfg.fmt], l = prefListe(cfg, tous);
    const vides = cfg.ids.length ? Math.max(0, Math.min(n, tous.length) - l.length) : 0;
    const seg = `<div class="so-fmt" role="group" aria-label="${tr('Format du classeur')}">${Object.keys(PREF_FMT).map(f => `<button data-so="preffmt" data-f="${f}" aria-pressed="${f === cfg.fmt}">${f.replace('x', '×')}</button>`).join('')}</div>`;
    return `<section class="so-sec"><div class="so-sec-h"><h2>${tr('Mes préférées')}</h2>${seg}<button class="btn small" data-so="ranger">${tr('Ranger')}</button></div>
      <div class="so-pref so-classeur c${col}">${l.map(y => `<a href="#/carte/${encodeURIComponent(y.c.key)}">${cimg(y.c, { it: y.it })}</a>`).join('')}${('<button class="so-poche" data-so="ranger" aria-label="' + tr('Ajouter une carte') + '"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>').repeat(vides)}</div></section>`;
  }
  function rangerPrefs() {
    const cfg = prefCfg(), tous = prefTous(), n = PREF_FMT[cfg.fmt][1];
    let ids = prefListe(cfg, tous).map(x => x.it.id);
    const par = new Map(tous.map(x => [x.it.id, x])), rang = new Map(collection.map((it, i) => [it.id, i]));
    const d = document.createElement('dialog'); d.className = 'sheet so-ranger';
    d.innerHTML = `<form class="sheet-in" method="dialog"><div class="row" style="gap:10px"><b class="grow" style="font-size:var(--t-l)">${tr('Ranger mes préférées')}</b><span class="small so-rg-nb"></span></div>
      <div class="row" style="gap:10px"><span class="small grow">${tr('Glisse pour changer l’ordre.')}</span><div class="so-fmt" role="group" aria-label="${tr('Trier')}"><button type="button" data-t="v">${tr('Plus chères')}</button><button type="button" data-t="r">${tr('Plus récentes')}</button></div></div>
      <div class="so-rg-choix"></div>
      <b>${tr('Ajouter depuis ma collection')}</b>
      <input class="fld" type="search" name="q" placeholder="${tr('Chercher dans ma collection')}" autocomplete="off">
      <div class="so-rg-reste"></div>
      <div class="btns"><button class="btn" value="cancel">${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Enregistrer')}</button></div></form>`;
    document.body.appendChild(d);
    const ch = d.querySelector('.so-rg-choix'), re = d.querySelector('.so-rg-reste'), q = d.querySelector('[name=q]');
    const X = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    const draw = () => {
      ch.innerHTML = ids.map(id => { const x = par.get(id); return `<div class="so-rg-c" data-id="${esc(id)}">${cimg(x.c, { it: x.it })}<button type="button" class="so-rg-x" data-x="${esc(id)}" aria-label="${esc(F('Retirer {0}', cardName(x.c)))}">${X}</button></div>`; }).join('') || `<p class="small" style="margin:0">${tr('Touche une carte plus bas pour l’ajouter.')}</p>`;
      d.querySelector('.so-rg-nb').textContent = ids.length + ' / ' + n;
      const t = q.value.trim().toLowerCase();
      const r = tous.filter(x => !ids.includes(x.it.id) && (!t || cardName(x.c).toLowerCase().includes(t))).slice(0, 60);
      re.innerHTML = r.map(x => `<button type="button" class="so-moi-carte" data-a="${esc(x.it.id)}" aria-label="${esc(F('Ajouter {0}', cardName(x.c)))}"${ids.length >= n ? ' disabled' : ''}>${cimg(x.c, { it: x.it })}</button>`).join('') || `<p class="small" style="margin:0">${tr('Aucune carte trouvée.')}</p>`;
    };
    draw();
    q.addEventListener('input', draw);
    d.addEventListener('click', e => {
      const t = e.target.closest('[data-t]'), x = e.target.closest('[data-x]'), a = e.target.closest('[data-a]');
      if (t) { const l = tous.slice(); if (t.dataset.t === 'r') l.sort((p, o) => (rang.get(o.it.id) || 0) - (rang.get(p.it.id) || 0)); ids = l.slice(0, n).map(y => y.it.id); draw(); }
      else if (x) { ids = ids.filter(i => i !== x.dataset.x); draw(); }
      else if (a && ids.length < n) { ids.push(a.dataset.a); draw(); }
    });
    // Glisser pour ranger : on déplace la carte dans la grille, l'ordre est relu au lâcher
    let tire = null;
    ch.addEventListener('pointerdown', e => { const c = e.target.closest('.so-rg-c'); if (!c || e.target.closest('.so-rg-x')) return; tire = c; c.classList.add('tire'); ch.setPointerCapture(e.pointerId); e.preventDefault(); });
    ch.addEventListener('pointermove', e => { if (!tire) return; const o = document.elementFromPoint(e.clientX, e.clientY), c = o && o.closest('.so-rg-c');
      if (!c || c === tire || c.parentNode !== ch) return; const l = [...ch.children]; ch.insertBefore(tire, l.indexOf(c) > l.indexOf(tire) ? c.nextSibling : c); });
    const fin = () => { if (!tire) return; tire.classList.remove('tire'); tire = null; ids = [...ch.children].map(c => c.dataset.id); };
    ch.addEventListener('pointerup', fin); ch.addEventListener('pointercancel', fin);
    d.addEventListener('close', () => { const v = d.returnValue; d.remove(); if (v === 'ok') { save('prefs', { ids, fmt: cfg.fmt }); dessiner(); } });
    d.showModal();
  }
  /* Mon profil = l'espace perso (05/12/2026, parcours repensé avec Jérémie) : tout ce qui est à moi au même endroit,
     ma collection, mes envies, mes analyses, ma salle 3D, puis mes préférés. Marche pour tous les jeux et sans compte. */
  const SVG = (d, w = 18) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MENU_BTN = `<button class="iconbtn dw-btn" data-act="vymenu" aria-label="${tr('Menu')}">${SVG('<path d="M4 7h16M4 12h16M4 17h16"/>', 22)}</button>`;
  const ROUE = `<a class="iconbtn" style="margin-left:auto" href="#/reglages" aria-label="${tr('Réglages')}">${SVG('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', 20)}</a>`;
  const teteMoi = () => `<div class="top">${MENU_BTN}<h1 class="title grow">${tr('Mon profil')}</h1>${ROUE}</div>`;
  const HEART_R = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.6A4.3 4.3 0 0 1 12 7.1a4.3 4.3 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z" fill="#b4232a"/></svg>';
  function blocMesCartes(extra = '') {
    const p = typeof portfolio === 'function' ? portfolio() : { n: 0, value: 0 };
    const nE = typeof wish !== 'undefined' && wish.items ? wish.items.length : 0;
    const nA = (load('liensAvis', []) || []).length, nouv = window.CallItAvisNouveaux ? window.CallItAvisNouveaux() : 0;
    const vign = (typeof vtItems === 'function' ? vtItems() : []).slice(0, 3).map(x => cimg(x.c, { it: x.it })).join('');
    const salleOk = window.CallItSalle && CallItSalle.dispo();
    const ligne = (h, ic, c, titre, sous, plus = '') => `<a class="so-mc-l" href="${h}"><span class="so-mc-ic" style="--c:${c}">${ic}</span><span class="grow"><b>${titre}</b><span class="small">${sous}</span></span>${plus}<span class="so-mc-chev">${CHEV}</span></a>`;
    return `<div class="so-blk so-mc">
      ${ligne('#/collection', SVG('<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M8.5 2.5v19"/>'), '#0a7a44', tr('Ma collection'), p.n ? esc(F(p.n > 1 ? '{0} cartes' : '{0} carte', p.n.toLocaleString(LOCALE))) + (p.value ? ' · ' + esc(moneyR(p.value)) : '') : tr('Ajoute ta première carte'), vign ? `<span class="so-mc-v">${vign}</span>` : '')}
      ${ligne('#/envies', HEART_R, '#b4232a', tr('Mes envies'), nE ? esc(F(nE > 1 ? '{0} cartes' : '{0} carte', nE)) : tr('Touche le cœur sur une carte'))}
      ${ligne('#/analyses', SVG('<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M9 12.5l2 2 4-4.5"/>'), '#3a6ea5', tr('Mes analyses'), nA ? esc(F(nA > 1 ? '{0} analyses' : '{0} analyse', nA)) + (nouv ? ' · ' + esc(F(nouv > 1 ? '{0} nouveaux avis' : '{0} nouvel avis', nouv)) : '') : tr('Tes analyses partagées et leurs avis'))}
      ${salleOk ? ligne('#/salle', SVG('<rect x="3" y="4" width="7" height="6" rx="1"/><rect x="13" y="3" width="8" height="10" rx="1"/><path d="M2.5 20.5h19M12 17.5h8"/>'), '#7a3a44', tr('Ma salle 3D'), tr('Bêta')) : ''}
      ${extra}
    </div>`;
  }
  // Préférés : pour Pokémon, le bloc des compteurs (blocPokemon) ; pour les autres jeux, la liste « Mes préférés » de revenus.js
  function blocPreferes() {
    if (typeof PKM !== 'undefined' && PKM) return blocPokemon();
    return `<a class="so-blk row" href="#/preferes"><span class="grow"><b>${tr('Mes préférés')}</b><span class="small" style="display:block">${tr('Univers, sets, personnages ou joueurs que tu suis')}</span></span><span class="btn small">${tr('Choisir')}</span></a>`;
  }
  function ecranProfil(uid) {
    const moiP = me && me.id === uid;
    if (moiP) return ecranMonProfil(uid);
    const x = cache.get('u' + uid), moi = me && me.id === uid;
    const tete = `<div class="top">${backBtn()}<h1 class="title grow">${moi ? tr('Mon profil') : tr('Profil')}</h1>${x && x.pseudo && !moi ? `<button class="iconbtn" data-so="plusu" data-u="${uid}" aria-label="${tr('Plus')}">⋯</button>` : ''}${moi ? `<a class="iconbtn" href="#/reglages" aria-label="${tr('Réglages')}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></a>` : ''}</div>`;
    if (!x || x.charge) return `<div class="so">${tete}<div class="so-vide small">${tr('Chargement…')}</div></div>`;
    // Son propre profil sans pseudo (04/12/2026) : proposer d'en choisir un au lieu de « n'existe plus »
    if (!x.pseudo && moi) return `<div class="so">${tete}<div class="so-vide"><p>${tr('Choisis un pseudo pour avoir ton profil : tes publications, tes abonnés et ton score « Bon œil ». Les autres ne voient que ton pseudo.')}</p><button class="btn primary" data-so="monpseudo">${tr('Choisir mon pseudo')}</button></div></div>`;
    if (x.err) return `<div class="so">${tete}<div class="so-vide">${window.CallItLent ? CallItLent() : ''}</div></div>${tabs('salles')}`;
    if (!x.pseudo) return `<div class="so">${tete}<div class="so-vide"><p>${tr('Ce profil n’existe plus ou n’est pas visible.')}</p><a class="btn small primary" href="#/salles">${tr('Voir le fil')}</a></div></div>${tabs('salles')}`;
    const prefs = moi ? blocPokemon() + blocPrefs() : blocVitrineP(x) + blocGouts(x.gouts) + blocClasseurs(x) + blocPrefAutre(x.gouts);
    const salle = x.salle ? `<a class="so-blk row" href="#/salle/v/${uid}"><span class="grow"><b>${moi ? tr('Ma salle 3D') : tr('Sa salle 3D')}</b></span><span class="btn small">${tr('Visiter')}</span></a>` : '';
    const pubs = (x.posts || []).map(p => carteSure(p)).join('');
    const lives = window.CallItLives && CallItLives.blocProfil ? CallItLives.blocProfil(uid, false) : '';
    return `<div class="so">${tete}<div class="so-feed">${heroProfil(uid, x)}${blocBoutique(x, false)}${blocReseaux(x, false)}${lives}${prefs}${salle}<section class="so-sec"><div class="so-sec-h"><h2>${moi ? tr('Mes publications') : tr('Publications')}</h2></div>${pubs || `<div class="so-vide small">${moi ? tr('Tes publications s’afficheront ici.') : tr('Rien de publié pour l’instant.')}</div>`}</section></div></div>`;
  }
  function ecranMonProfil(uid) {
    const x = cache.get('u' + uid);
    const fin = `${blocMesCartes()}${blocPreferes()}`;
    if (!x || x.charge) return `<div class="so">${teteMoi()}<div class="so-feed"><div class="so-vide small">${tr('Chargement…')}</div>${fin}</div></div>${tabs('salles/moi')}`;
    if (x.err) return `<div class="so">${teteMoi()}<div class="so-feed"><div class="so-blk">${window.CallItLent ? CallItLent() : ''}</div>${fin}</div></div>${tabs('salles/moi')}`;
    // Sans pseudo : la ligne pour en choisir un, puis tout le reste de l'espace
    if (!x.pseudo) return `<div class="so">${teteMoi()}<div class="so-feed"><div class="so-blk row" style="gap:12px"><span class="grow small">${tr('Choisis un pseudo pour avoir ton profil : tes publications, tes abonnés et ton score « Bon œil ». Les autres ne voient que ton pseudo.')}</span><button class="btn small primary" data-so="monpseudo">${tr('Choisir mon pseudo')}</button></div>${fin}</div></div>${tabs('salles/moi')}`;
    const pubs = (x.posts || []).map(p => carteSure(p)).join('');
    const lives = x.vend ? (window.CallItLives && CallItLives.blocProfil ? CallItLives.blocProfil(uid, true) : '')
      : `<div class="so-blk row so-vend-inv" style="gap:12px"><span class="grow small">${tr('Tu vends des cartes ? Dis-le sur ton profil et annonce tes lives.')}</span><button class="btn small" data-so="vend">${tr('Je vends')}</button></div>`;
    return `<div class="so">${teteMoi()}<div class="so-feed">${heroProfil(uid, x)}${blocBoutique(x, true)}${blocReseaux(x, true)}${lives}${blocMesCartes(ligneMessages())}${blocGouts(mesGouts(x.gouts), true)}${blocPreferes()}${blocClasseurs(x, true)}${blocPrefs()}<section class="so-sec"><div class="so-sec-h"><h2>${tr('Mes publications')}</h2></div>${pubs || `<div class="so-vide small">${tr('Tes publications s’afficheront ici.')}</div>`}</section></div></div>${tabs('salles/moi')}`;
  }
  // Sans compte (05/12/2026) : « Ton espace ». La collection, les envies et les préférés marchent déjà sur l'appareil ;
  // le compte ajoute le profil public et la collection sur tous les appareils.
  function ecranMoi() {
    const invite = `<div class="so-blk so-invite"><div class="so-invite-h"><span class="so-av g so-invite-av" aria-hidden="true">?</span><span class="grow"><b>${tr('Ton espace')}</b><span class="small">${tr('Avec un compte gratuit, tu retrouves ta collection partout.')}</span></span></div>
      <div class="row" style="gap:14px"><a class="btn primary" href="#/reglages?compte=creer">${tr('Créer mon compte')}</a><a class="linkbtn" href="#/reglages?compte=connecter">${tr('Me connecter')}</a></div></div>`;
    return `<div class="so">${teteMoi()}<div class="so-feed">${invite}${window.CallItDepart ? CallItDepart.bloc({ cls: 'dp-so' }) : ''}${blocMesCartes()}${blocPreferes()}</div></div>${tabs('salles/moi')}`;
  }
  function ecranModeration() {
    const x = cache.get('mod');
    const tete = `<div class="top">${backBtn()}<h1 class="title grow">${tr('Modération')}</h1></div>`;
    if (!x || x.charge) return `<div class="so">${tete}<div class="so-vide small">${tr('Chargement…')}</div></div>`;
    if (x.err) return `<div class="so">${tete}<div class="so-vide"><p>${esc(x.err)}</p></div></div>`;
    const MOTIF = { insulte: 'Insulte', choquant: 'Contenu choquant', arnaque: 'Arnaque', perso: 'Données personnelles', autre: 'Autre' };
    const l = x.liste.map(s => { const c = s.contenu || {}, ph = c.carte ? tab(c.carte.photos).map(PHOTO_URL).filter(Boolean) : c.vignette ? [PHOTO_URL(c.vignette)].filter(Boolean) : AV_OK(c.image) ? [c.image] : [];
      return `<div class="so-blk"><div class="row"><b class="grow">${s.attente ? tr('À valider') + (s.suspect ? ' · ' + tr('photo douteuse') : '') : esc(s.cible) + ' · ' + F(s.nb > 1 ? '{0} signalements' : '{0} signalement', s.nb)}</b>${c.cache ? `<span class="so-pill">${tr('masqué')}</span>` : ''}</div>
      <div class="small">${tr('Auteur')} : ${esc(c.pseudo || '?')} · ${(s.motifs || []).map(m => esc(tr(MOTIF[m.motif] || m.motif)) + (m.texte ? ' « ' + esc(m.texte) + ' »' : '')).join(' · ')}</div>
      ${c.texte ? `<p class="so-txt" data-noi18n>${esc(c.texte)}</p>` : ''}${ph.length ? `<div class="so-mod-ph">${ph.map(u => `<img src="${u}" alt="">`).join('')}</div>` : ''}
      <div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn small" data-so="moderer" data-t="${esc(s.cible)}" data-c="${esc(s.cible_id)}" data-a="garder">${s.attente ? tr('Publier') : tr('Garder')}</button><button class="btn small" data-so="moderer" data-t="${esc(s.cible)}" data-c="${esc(s.cible_id)}" data-a="retirer">${tr('Retirer')}</button><button class="btn small primary ink" data-so="moderer" data-t="${esc(s.cible)}" data-c="${esc(s.cible_id)}" data-a="suspendre">${tr('Retirer et suspendre')}</button></div></div>`; }).join('');
    const lep = (x.eps || []).map(p => `<div class="so-blk"><div class="row"><b class="grow">${tr('Photo d’erreur à valider')}</b></div>
      <div class="small">${tr('Auteur')} : ${esc(p.pseudo || '?')}${p.carte ? ' · ' + esc(p.carte) : ''}</div>${p.texte ? `<p class="so-txt small">${esc(p.texte)}</p>` : ''}
      <div class="so-mod-ph"><img src="${SUPA.url}/storage/v1/object/public/erreurs/${esc(p.chemin)}" alt=""></div>
      <div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn small" data-so="epmod" data-id="${p.id}" data-a="publier">${tr('Publier')}</button><button class="btn small" data-so="epmod" data-id="${p.id}" data-a="retirer">${tr('Retirer')}</button></div></div>`).join('');
    const lbq = (x.bqs || []).map(b => `<div class="so-blk"><div class="row"><b class="grow">${tr('Boutique à vérifier')}</b></div>
      <div class="small">${tr('Auteur')} : <a href="#/salles/u/${esc(b.user_id)}">${esc(b.pseudo || '?')}</a></div><p class="so-txt" data-noi18n><b>${esc(b.nom)}</b> · ${esc(b.ville)}${b.site ? ` · <a href="${esc(b.site)}" target="_blank" rel="noopener nofollow">${esc(b.site)}</a>` : ''}</p>
      <div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn small primary" data-so="bqmod" data-id="${esc(b.user_id)}" data-v="${esc(b.ville)}" data-a="1">${tr('Vérifiée')}</button><button class="btn small" data-so="bqmod" data-id="${esc(b.user_id)}" data-a="0">${tr('Refuser')}</button></div></div>`).join('');
    return `<div class="so">${tete}<div class="so-feed">${lbq}${lep}${l || (lep || lbq ? '' : `<div class="so-vide small">${tr('Rien à valider ni à traiter.')}</div>`)}<p class="small">${tr('Au retrait, l’auteur doit pouvoir savoir pourquoi : réponds-lui depuis request@callitcards.com s’il écrit.')}</p></div></div>`;
  }

  /* ---------- Profil enrichi (13/12/2026, Jérémie : « voir qui on suit, quels Pokémon on aime, quels sets, ce qu'on collectionne ») ----------
     Les goûts sont tirés de l'appareil du joueur (collection, préférés, illustrateurs suivis, préférées) et écrits dans sl_profils.gouts
     quand il ouvre son profil, pour que les autres les voient. « Masquer » (goutsCaches) les retire. Rien n'est demandé en plus. */
  const jeuDeCle = k => { const m = /^(mtg|ygo|op|lor|fab|rb|gun|dg|sport):/.exec(k || ''); return m ? m[1] : 'pkm'; };
  function imgCarte(c) { try { const o = imgOrder(c, PKM ? prefLang(c) : 'x'), u = o[0] && imgUrl(c, o[0], 'low'); return AV_OK(u) ? u : ''; } catch (e) { return ''; } }
  const court = (s, n) => String(s || '').slice(0, n);
  function mesGouts(avant) {
    if (load('goutsCaches', false)) return null;
    const a = objet(avant) || {}, nJ = {}, nL = {};
    collection.forEach(it => { const j = jeuDeCle(it.key); nJ[j] = (nJ[j] || 0) + 1; if (it.lang && LANG_FLAG[it.lang]) nL[it.lang] = (nL[it.lang] || 0) + 1; });
    const jeux = Object.keys(nJ).filter(j => GAMES[j]).sort((x, y) => nJ[y] - nJ[x]).slice(0, 5);
    const langues = Object.keys(nL).sort((x, y) => nL[y] - nL[x]).slice(0, 4);
    // Pokémon préférés (favs de revenus.js) : une image de carte à son effigie, seulement quand les cartes Pokémon sont chargées
    let pk = tab(a.pk);
    if (PKM && typeof CARDS !== 'undefined') { const f = load('favs', {}) || {};
      pk = tab(f.pkm).filter(x => x && x.t === 'dex').slice(0, 10).map(x => { const c = CARDS.find(y => String(y.dex) === String(x.v) && imgOrder(y, 'en').length); return { d: +x.v || 0, n: court(x.l, 40), i: c ? imgCarte(c) : '' }; }); }
    // Sets : ceux où il a le plus de cartes, pour le jeu ouvert ; ceux des autres jeux restent tels qu'écrits la dernière fois
    const nS = new Map(); collection.forEach(it => { const c = BYKEY.get(it.key); if (c && c.set) nS.set(c.set, (nS.get(c.set) || 0) + 1); });
    const sets = [...nS].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([s]) => ({ j: GAME, n: court(setName(s), 50), y: court(s.date, 4) }))
      .concat(tab(a.sets).filter(s => objet(s) && s.j !== GAME)).slice(0, 6);
    const arts = (load('follows', []) || []).filter(x => typeof x === 'string').slice(0, 10).map(x => court(x, 60));
    let pref = objet(a.pref) || null;
    try { const cfg = prefCfg(), tous = prefTous(); if (tous.length) pref = { f: cfg.fmt, c: prefListe(cfg, tous).map(y => ({ k: court(y.c.key, 80), n: court(cardName(y.c), 60), i: imgCarte(y.c) })).filter(x => x.i) }; } catch (e) { /* on garde l'ancienne */ }
    // Façon de collectionner (arrivee.js) : « Mastersets », « Belles illustrations »…
    const fa = window.CallItArrivee && CallItArrivee.resume ? CallItArrivee.resume().slice(0, 8).map(x => court(x, 40)) : tab(a.fa);
    return { jeux, langues, pk, sets, arts, pref, fa };
  }
  let goutsEnvoi = null;
  async function publierGouts() {
    const x = me && cache.get('u' + me.id); if (!x || !x.pseudo || goutsEnvoi) return;
    const g = mesGouts(x.gouts); if (JSON.stringify(g) === JSON.stringify(x.gouts || null)) return;
    goutsEnvoi = client().then(c => c.from('sl_profils').update({ gouts: g }).eq('user_id', me.id)).then(({ error }) => { if (!error) { x.gouts = g; if (isHere()) dessiner(); } })
      .catch(() => {}).finally(() => { goutsEnvoi = null; });
  }
  const PI = (h, href) => href ? `<a class="so-pi" href="${href}">${h}</a>` : `<span class="so-pi">${h}</span>`;
  const rondImg = u => AV_OK(u) ? `<i class="so-rond" style="background-image:url('${esc(u)}')"></i>` : '<i class="so-rond so-rond-vide"></i>';
  function blocGouts(g, moi) {
    g = objet(g);
    if (!g) return moi ? `<div class="so-blk row"><span class="grow small">${tr('Tes goûts sont masqués sur ton profil.')}</span><button class="btn small" data-so="gouts" data-v="1">${tr('Montrer')}</button></div>` : '';
    const L = [], ligne = (k, v) => L.push(`<div class="so-gx-l"><span class="so-gx-k">${k}</span><div class="so-gx-v">${v}</div></div>`);
    const col = tab(g.jeux).filter(j => GAMES[j]).map(j => PI(esc(GAMES[j].name)))
      .concat(tab(g.langues).filter(l => LANG_FLAG[l] && LANG[l]).map(l => PI(LANG_FLAG[l] + esc(tr(LANG[l].name)))))
      .concat(tab(g.fa).filter(x => typeof x === 'string' && x).slice(0, 8).map(x => PI(esc(court(x, 40)))));
    if (col.length) ligne(tr('Collectionne'), col.join(''));
    // Sur mon profil, mes Pokémon préférés ont déjà leur bloc avec les compteurs
    const pk = moi && PKM ? [] : tab(g.pk).filter(objet).slice(0, 10);
    if (pk.length) ligne(tr('Pokémon préférés'), pk.map(p => `<span class="so-pk">${rondImg(p.i)}<span>${esc(court(p.n, 40))}</span></span>`).join(''));
    const sets = tab(g.sets).filter(objet);
    if (sets.length) ligne(tr('Sets'), sets.map(s => PI(`${esc(court(s.n, 50))}${/^\d{4}$/.test(s.y) ? ` <small>${s.y}</small>` : ''}`)).join(''));
    const arts = tab(g.arts).filter(a => typeof a === 'string' && a);
    if (arts.length) ligne(tr('Illustrateurs suivis'), arts.map(a => PI(esc(court(a, 60)), esc(artistHref(a)))).join(''));
    const pied = moi ? `<div class="so-gx-pied"><span class="grow small">${tr('Visible par tous sur ton profil.')}</span><button class="linkbtn" data-so="gouts" data-v="0">${tr('Masquer')}</button></div>` : '';
    return L.length || pied ? `<div class="so-blk so-gx">${L.join('')}${pied}</div>` : '';
  }
  // Classeurs publiés dans le Social (PR #413) : couverture = 1re photo, vers la publication
  // Vitrine du profil (13/12/2026, revue des écrans : profil « plat ») : ses 3 cartes publiées les plus cotées, encadrées sur la nébuleuse
  function blocVitrineP(x) {
    const vu = new Set(), l = [];
    for (const p of x.posts || []) {
      const k = p.carte && p.carte.cle, c = k && (!p.jeu || p.jeu === GAME) ? BYKEY.get(k) : null;
      if (c && !vu.has(k)) { vu.add(k); l.push(c); }
    }
    if (!l.length) return '';
    l.sort((a, b) => (price(b) || 0) - (price(a) || 0));
    const cases = l.slice(0, 3).map(c => `<a class="so-vitp-c" href="#/carte/${encodeURIComponent(c.key)}"><span class="so-vitp-cadre">${cimg(c)}</span><span class="so-vitp-n">${esc(cardName(c))}</span>${price(c) ? `<span class="so-vitp-p">${eurC(price(c))}</span>` : ''}</a>`).join('');
    return `<section class="so-vitp"><h2>${tr('Ses plus belles cartes')}</h2><div class="so-vitp-l n${Math.min(3, l.length)}">${cases}</div></section>`;
  }
  function blocClasseurs(x, moi) {
    const l = (x.posts || []).filter(p => p.kind === 'classeur' && p.carte && PHOTO_URL(p.carte.photos[0])); if (!l.length) return '';
    return `<section class="so-sec"><div class="so-sec-h"><h2>${moi ? tr('Mes classeurs') : tr('Ses classeurs')}</h2><span class="so-sec-n">${l.length}</span></div>
      <div class="so-cls">${l.map(p => `<a class="so-cl" href="#/salles/p/${p.id}"><span class="so-cl-c"><img src="${PHOTO_URL(p.carte.photos[0])}" alt="" loading="lazy"></span><b>${esc(court(p.carte.nom, 40) || tr('Classeur'))}</b><span class="small">${F(p.carte.photos.length > 1 ? '{0} photos' : '{0} photo', p.carte.photos.length)}</span></a>`).join('')}</div></section>`;
  }
  // Ses préférées : la page de classeur qu'il a rangée sur son appareil, telle qu'il l'a publiée
  function blocPrefAutre(g) {
    const p = objet(g && g.pref); if (!p) return ''; const fmt = PREF_FMT[p.f] ? p.f : '3x3', l = tab(p.c).filter(y => objet(y) && AV_OK(y.i)).slice(0, PREF_FMT[fmt][1]); if (!l.length) return '';
    return `<section class="so-sec"><div class="so-sec-h"><h2>${tr('Ses préférées')}</h2></div><div class="so-pref so-classeur c${PREF_FMT[fmt][0]}">${l.map(y => {
      const im = `<div class="cimg"><img src="${esc(y.i)}" alt="${esc(court(y.n, 60))}" loading="lazy"></div>`;
      return BYKEY.has(y.k) ? `<a href="#/carte/${encodeURIComponent(y.k)}">${im}</a>` : `<span class="so-pref-c">${im}</span>`; }).join('')}</div></section>`;
  }

  /* ---------- Messages entre abonnés mutuels (13/12/2026, choix de Jérémie sur la carte du 12/12) ----------
     Seulement si les deux se suivent ; pas de numéro, d'adresse ni de lien (même règle que les commentaires, et la base le refuse aussi) ;
     signaler un message, bloquer. Conversation relue toutes les 15 s tant qu'elle est ouverte. */
  const MSG = { liste: null, conv: new Map(), nonLus: 0 };
  const BULLE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';
  async function lireNonLus() {
    if (!me) return;
    try { const c = await client(); const { count } = await c.from('sl_messages').select('id', { count: 'exact', head: true }).eq('a', me.id).is('lu', null);
      if ((count || 0) !== MSG.nonLus) { MSG.nonLus = count || 0; if (isHere() && parts()[1] === 'u') dessiner(); } } catch (e) { /* sans le chiffre */ }
  }
  const ligneMessages = () => `<a class="so-mc-l" href="#/salles/messages"><span class="so-mc-ic" style="--c:#0a7a44">${SVG('<path d="M4 5h16v11H9l-5 4z"/>')}</span><span class="grow"><b>${tr('Messages')}</b><span class="small">${MSG.nonLus ? esc(F(MSG.nonLus > 1 ? '{0} nouveaux messages' : '{0} nouveau message', MSG.nonLus)) : tr('Avec ceux qui te suivent aussi')}</span></span>${MSG.nonLus ? '<span class="so-pt" aria-hidden="true"></span>' : ''}<span class="so-mc-chev">${CHEV}</span></a>`;
  const sansCompteMsg = t => `<div class="so">${t}<div class="so-vide"><p>${tr('Connecte-toi pour écrire aux collectionneurs que tu suis.')}</p><a class="btn primary" href="#/reglages?compte=connecter">${tr('Me connecter')}</a></div></div>`;
  function ecranMessages() {
    const tete = `<div class="top">${backBtn()}<h1 class="title grow">${tr('Messages')}</h1></div>`;
    if (!me) return sansCompteMsg(tete);
    const l = MSG.liste;
    if (!l) return `<div class="so">${tete}<div class="so-vide small">${tr('Chargement…')}</div></div>`;
    if (!l.length) return `<div class="so">${tete}<div class="so-vide"><p>${tr('Pas encore de message. Dès que vous vous suivez mutuellement, le bouton « Écrire » apparaît sur le profil.')}</p><a class="btn small primary" href="#/salles">${tr('Voir le fil')}</a></div></div>${tabs('salles/moi')}`;
    return `<div class="so">${tete}<div class="so-feed"><div class="so-blk so-cv-l">${l.map(v => `<a class="so-cv${v.nl ? ' nv' : ''}" href="#/salles/m/${v.u}">${av(v.u, v.pseudo, 'g')}<span class="grow so-cv-t"><b>${esc(v.pseudo || '?')}</b><span>${v.moi ? esc(tr('Toi :')) + ' ' : ''}${esc(court(v.t, 90))}</span></span><span class="so-cv-h">${quand(v.cree)}</span>${v.nl ? '<span class="so-pt" aria-hidden="true"></span>' : ''}</a>`).join('')}</div></div></div>${tabs('salles/moi')}`;
  }
  async function chargerMessages() {
    if (!me) { dessiner(); return; }
    MSG.liste = MSG.liste || null; dessiner();
    try {
      const c = await client();
      const { data, error } = await c.from('sl_messages').select('de,a,texte,cree,lu').or(`de.eq.${me.id},a.eq.${me.id}`).order('cree', { ascending: false }).limit(400); if (error) throw error;
      const par = new Map();
      for (const m of data || []) { const u = m.de === me.id ? m.a : m.de; let v = par.get(u); if (!v) { v = { u, t: m.texte, cree: m.cree, moi: m.de === me.id, nl: 0 }; par.set(u, v); } if (m.a === me.id && !m.lu) v.nl++; }
      const ids = [...par.keys()], pr = ids.length ? (await c.from('sl_profils').select('user_id,pseudo').in('user_id', ids)).data || [] : [];
      const ps = new Map(pr.map(x => [x.user_id, x.pseudo]));
      MSG.liste = [...par.values()].filter(v => ps.has(v.u)).map(v => Object.assign(v, { pseudo: ps.get(v.u) }));
    } catch (e) { MSG.liste = []; toast(tr('Chargement impossible. Réessaie plus tard.')); }
    dessiner();
  }
  const jourDe = d => { const x = new Date(d), j = new Date(); const k = y => y.toDateString(); if (k(x) === k(j)) return tr('Aujourd’hui'); j.setDate(j.getDate() - 1); if (k(x) === k(j)) return tr('Hier'); return x.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }); };
  const heureDe = d => new Date(d).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  function ecranConv(uid) {
    const v = MSG.conv.get(uid) || {};
    const tete = `<div class="top">${backBtn()}<a class="so-cv-tete grow" href="#/salles/u/${esc(uid)}">${av(uid, v.pseudo)}<b>${esc(v.pseudo || '')}</b></a><button class="iconbtn" data-so="plusu" data-u="${esc(uid)}" data-n="${esc(v.pseudo || '')}" aria-label="${tr('Plus')}">⋯</button></div>`;
    if (!me) return sansCompteMsg(tete);
    if (!v.l) return `<div class="so">${tete}<div class="so-vide small">${tr('Chargement…')}</div></div>`;
    let jour = '';
    const fil2 = v.l.map(m => { const j = jourDe(m.cree), sep = j !== jour ? `<span class="so-m-jour">${esc(j)}</span>` : ''; jour = j; const moi = m.de === me.id;
      const ct = objet(m.carte), carte = ct && AV_OK(ct.i) ? `<span class="so-m-carte"><img src="${esc(ct.i)}" alt=""><span><b>${esc(court(ct.n, 60))}</b>${ct.s ? `<small>${esc(court(ct.s, 80))}</small>` : ''}</span></span>` : '';
      const corps = carte ? (BYKEY.has(ct.k) ? `<a href="#/carte/${encodeURIComponent(ct.k)}">${carte}</a>` : carte) : esc(m.texte);
      return `${sep}<div class="so-m ${moi ? 'moi' : 'lui'}${carte ? ' so-m-c' : ''}"${moi ? '' : ` data-so="msgplus" data-id="${m.id}"`}>${corps}</div><span class="so-m-h ${moi ? 'moi' : ''}">${heureDe(m.cree)}</span>`; }).join('');
    const refus = v.refus ? `<span class="so-m-refus">${tr('Pas envoyé : les numéros, adresses et liens ne passent pas.')}</span>` : '';
    const bas = v.mutuels ? `<form class="so-m-saisie" data-so-form="msg" data-u="${esc(uid)}"><button type="button" class="iconbtn" data-so="msgcarte" data-u="${esc(uid)}" aria-label="${tr('Montrer une carte')}">${SVG('<rect x="6" y="3" width="12" height="18" rx="2"/>', 20)}</button><textarea class="fld" name="t" rows="1" maxlength="1000" placeholder="${tr('Écris ton message…')}"></textarea><button class="btn small primary">${tr('Envoyer')}</button></form>`
      : `<div class="so-m-saisie so-m-ferme small">${tr('Pour vous écrire, suivez-vous l’un l’autre.')}</div>`;
    return `<div class="so so-conv">${tete}<div class="so-m-fil">${fil2 || `<div class="so-vide small">${F('Dis bonjour à {0} !', esc(v.pseudo || ''))}</div>`}${refus}</div>${bas}</div>`;
  }
  async function chargerConv(uid, discret) {
    if (!me || !/^[0-9a-f-]{36}$/.test(uid)) { dessiner(); return; }
    const v = MSG.conv.get(uid) || {}; MSG.conv.set(uid, v); if (!discret) dessiner();
    try {
      const c = await client();
      const [ms, pr, mu] = await Promise.all([
        c.from('sl_messages').select('id,de,a,texte,carte,cree').or(`and(de.eq.${me.id},a.eq.${uid}),and(de.eq.${uid},a.eq.${me.id})`).order('cree', { ascending: false }).limit(200),
        v.pseudo ? { data: { pseudo: v.pseudo } } : c.from('sl_profils').select('pseudo').eq('user_id', uid).maybeSingle(), c.rpc('sl_mutuels', { autre: uid })]);
      if (ms.error) throw ms.error;
      const l = (ms.data || []).reverse(), avant = (v.l || []).length;
      Object.assign(v, { l, pseudo: pr.data && pr.data.pseudo, mutuels: !!mu.data });
      if (l.some(m => m.a === me.id && m.de === uid)) c.from('sl_messages').update({ lu: new Date().toISOString() }).eq('a', me.id).eq('de', uid).is('lu', null).then(() => lireNonLus());
      if (!discret || l.length !== avant) { const bas0 = innerHeight + scrollY >= document.body.scrollHeight - 80; const f = document.querySelector('[data-so-form="msg"] [name=t]'), brouillon = f ? f.value : '';
        dessiner(); const f2 = document.querySelector('[data-so-form="msg"] [name=t]'); if (f2 && brouillon) f2.value = brouillon; if (!discret || bas0) scrollTo(0, document.body.scrollHeight); }
    } catch (e) { if (!discret) { v.l = v.l || []; dessiner(); } }
  }
  setInterval(() => { const [, a, b] = parts(); if (me && isHere() && a === 'm' && b && document.visibilityState === 'visible') chargerConv(b, true); }, 15000);
  async function envoyerMsg(uid, texte, carte) {
    const v = MSG.conv.get(uid) || {}; v.refus = false;
    // refusé sur l'appareil : le texte reste dans le champ pour être corrigé
    const garde = () => { dessiner(); const f = document.querySelector('[data-so-form="msg"] [name=t]'); if (f && !carte) { f.value = texte; f.style.height = Math.min(f.scrollHeight, 120) + 'px'; } scrollTo(0, document.body.scrollHeight); };
    if (aCoord(texte)) { v.refus = true; garde(); return false; }
    try { const c = await client(); const { error } = await c.from('sl_messages').insert(Object.assign({ a: uid, texte: court(texte, 1000) }, carte ? { carte } : {}));
      if (error) throw error; MSG.liste = null; await chargerConv(uid, true); scrollTo(0, document.body.scrollHeight); return true; }
    catch (e) { const m = String(e && e.message || '');
      if (/trop de messages/.test(m)) toast(tr('Trop de messages d’un coup, réessaie dans un moment.'));
      else if (/row-level security/.test(m)) { v.refus = !aCoord(texte) && /[@.]|\d{6,}/.test(texte); if (!v.refus) { v.mutuels = false; toast(tr('Pour vous écrire, suivez-vous l’un l’autre.')); } garde(); }
      else toast(tr('Envoi impossible. Réessaie plus tard.'));
      return false; }
  }
  // Montrer une carte de sa collection (jeu ouvert) dans la conversation
  function choisirCarteMsg(uid) {
    const items = collection.map(it => ({ it, c: BYKEY.get(it.key) })).filter(x => x.c);
    if (!items.length) { toast(tr('Ajoute d’abord des cartes à ta collection.')); return; }
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Montrer une carte')}</b><input class="fld" name="q" placeholder="${tr('Chercher dans ma collection')}" autocomplete="off"><div class="so-m-choix"></div><div class="btns"><button class="btn" value="cancel">${tr('Annuler')}</button></div></form>`;
    const zone = d.querySelector('.so-m-choix'), q = d.querySelector('[name=q]');
    const liste = () => { const t = norm(q.value || ''); zone.innerHTML = items.filter(x => !t || norm(cardName(x.c)).includes(t)).slice(0, 60).map(x => `<button type="button" class="so-m-ch" data-k="${esc(x.c.key)}">${cimg(x.c, { it: x.it })}<span>${esc(cardName(x.c))}</span></button>`).join('') || `<div class="small">${tr('Aucune carte trouvée.')}</div>`; };
    q.addEventListener('input', liste); liste();
    zone.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const c = BYKEY.get(b.dataset.k); d.close();
      if (c) envoyerMsg(uid, cardName(c), { k: court(c.key, 80), n: court(cardName(c), 60), s: court([setName(c.set), numLabel(c)].filter(Boolean).join(' · '), 80), i: imgCarte(c) }); });
    d.addEventListener('close', () => d.remove()); document.body.appendChild(d); d.showModal();
  }
  document.addEventListener('submit', async e => {
    const f = e.target.closest && e.target.closest('[data-so-form="msg"]'); if (!f) return;
    e.preventDefault(); const inp = f.querySelector('[name=t]'), t = inp.value.trim(); if (!t || f.dataset.envoi) return;
    f.dataset.envoi = '1'; if (await envoyerMsg(f.dataset.u, t)) { const i2 = document.querySelector('[data-so-form="msg"] [name=t]'); if (i2) i2.value = ''; } else delete f.dataset.envoi;
  });
  // Entrée envoie sur ordinateur ; Maj + Entrée passe à la ligne. Le champ grandit jusqu'à 4 lignes.
  document.addEventListener('keydown', e => { const t = e.target; if (!t.matches || !t.matches('[data-so-form="msg"] [name=t]')) return; if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); t.form.requestSubmit(); } });
  document.addEventListener('input', e => { const t = e.target; if (!t.matches || !t.matches('[data-so-form="msg"] [name=t]')) return; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; });

  /* ---------- Dessin sans tout refaire (13/12/2026) ----------
     Jérémie : « quand on fait défiler le fil, des images se mettent à clignoter » et « Pour toi et Suivis, au final ça fait
     un clignotement inutile ». Avant, chaque nouvelle page du fil (publications, fiches Découvrir, annonces eBay, images de
     profil) refaisait tout l'écran : toutes les images et les nébuleuses étaient recréées, d'où le clignotement.
     Maintenant on compare le nouveau dessin à l'ancien : un bloc identique reste tel quel (image, nébuleuse et inclinaison
     comprises), seuls les blocs nouveaux ou changés sont posés. On ne descend que dans les grands contenants (BLOCS). */
  const BLOCS = ['so', 'so-feed', 'so-suite', 'dc', 'so-chips'];
  const estBloc = n => n.nodeType === 1 && BLOCS.some(k => n.classList.contains(k));
  const srcDe = n => n.nodeType === 1 ? n.outerHTML : n.nodeType === 3 ? '#' + n.nodeValue : null;
  function marquer(n) { n._src = srcDe(n); if (estBloc(n)) n.childNodes.forEach(marquer); }
  // Un cœur touché ne change que lui : la fiche était refaite, sa carte et sa nébuleuse disparaissaient une fraction de seconde (25/12/2026)
  const sansCoeur = s => s.replace(/<span class="heart[^>]*>/g, '♥');
  function coeurs(o, nb) { const l = nb.querySelectorAll('.heart'); o.querySelectorAll('.heart').forEach((x, i) => { for (const at of l[i].attributes) x.setAttribute(at.name, at.value); }); }
  function fusion(a, b) {
    const vieux = [...a.childNodes], libres = new Map();
    for (const n of vieux) if (n._src != null) { if (!libres.has(n._src)) libres.set(n._src, []); libres.get(n._src).push(n); }
    const pris = new Set(), choix = [];
    for (const nb of [...b.childNodes]) {
      const src = srcDe(nb); let garde = null;
      const l = src != null && libres.get(src);
      while (l && l.length && !garde) { const o = l.shift(); if (!pris.has(o)) garde = o; }
      if (!garde && nb.nodeType === 1 && !estBloc(nb) && src.includes('class="heart')) { // la même fiche, à un cœur près
        const s = sansCoeur(src), o = vieux.find(x => !pris.has(x) && x.nodeType === 1 && x._src != null && sansCoeur(x._src) === s);
        if (o) { coeurs(o, nb); o._src = src; garde = o; }
      }
      if (!garde && estBloc(nb)) { // même contenant (même balise, mêmes classes) : on garde la boîte et on compare son contenu
        const o = vieux.find(x => !pris.has(x) && x.nodeType === 1 && x.tagName === nb.tagName && x.getAttribute('class') === nb.getAttribute('class'));
        if (o) {
          for (const at of [...o.attributes]) if (!nb.hasAttribute(at.name)) o.removeAttribute(at.name);
          for (const at of [...nb.attributes]) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
          fusion(o, nb); o._src = src; garde = o;
        }
      }
      if (!garde) { marquer(nb); garde = nb; }
      pris.add(garde); choix.push(garde);
    }
    // on retire d'abord ce qui n'est plus là, puis on pose dans l'ordre : un bloc gardé n'est jamais déplacé sans raison
    // (déplacer un élément relance ses animations et ses images)
    for (const o of vieux) if (!pris.has(o)) o.remove();
    choix.forEach((n, i) => { const ici = a.childNodes[i]; if (ici !== n) a.insertBefore(n, ici || null); });
  }
  function poser(el, html, cle) {
    if (el._soCle !== cle || !el.firstChild || el.firstChild._src == null) { el.innerHTML = html; el.childNodes.forEach(marquer); el._soCle = cle; return; }
    const t = document.createElement('template'); t.innerHTML = html; fusion(el, t.content);
  }

  // Ce qu'on regarde reste à sa place quand un bloc au-dessus change de hauteur (25/12/2026 : les annonces eBay des envies,
  // refaites après un cœur, poussaient la carte qu'on venait de toucher). Repère : la première fiche ou publication à l'écran.
  const REPERES = '.so-post[data-pid], .dc-fi', cleRepere = el => el.dataset.pid ? 'p' + el.dataset.pid : el.dataset.dcid || '';
  function repere() {
    if (scrollY < 1) return null;
    for (const el of app.querySelectorAll(REPERES)) { const r = el.getBoundingClientRect(); if (r.bottom > 80) return r.top < innerHeight ? { el, cle: cleRepere(el), y: r.top } : null; }
    return null;
  }
  function hautDe(rep, y) { // où défiler pour que le repère retrouve sa place ; y : le défilement d'avant, s'il a disparu
    if (!rep) return y;
    const el = rep.el.isConnected ? rep.el : rep.cle && [...app.querySelectorAll(REPERES)].find(x => cleRepere(x) === rep.cle);
    return el ? el.getBoundingClientRect().top + scrollY - rep.y : y;
  }
  function dessiner() {
    if (!isHere()) return;
    const [, a, b] = parts();
    if (!a && fil.garde) return; // onglet en cours de lecture : l'ancien contenu reste affiché (pas de « Chargement… » éclair)
    const y = scrollY, rep = a ? null : repere();
    // #/salles/moi (04/12/2026) : « Mon profil » du menu et des Réglages ; connecté, on passe à son profil
    if (a === 'moi' && me) { location.replace('#/salles/u/' + me.id); return; }
    const html = a === 'p' ? ecranPost(b) : a === 'u' ? ecranProfil(b) : a === 'moi' ? ecranMoi() : a === 'moderation' ? ecranModeration() : a === 'messages' ? ecranMessages() : a === 'm' ? ecranConv(b) : a === 'g' ? ecranGroupe(b) : ecranFil();
    poser(app, /class="tabs"/.test(html) ? html : html + barreOrdi(), (a || '') + '/' + (b || ''));
    if (typeof i18nApply === 'function') i18nApply(app);
    scrollTo(0, hautDe(rep, y)); lireAvatars(); nebuleuses(); scenes(); ajusterNoms();
    if (a !== 'p' && a !== 'u' && a !== 'messages' && a !== 'm' && a !== 'g') observer();
  }

  /* ---------- Chargements par écran ---------- */
  async function chargerPost(id) {
    const k = 'p' + id; cache.set(k, { charge: true }); dessiner();
    try {
      const c = await client();
      const [l, coms] = await Promise.all([page('pour', null, null, +id), c.from('sl_commentaires').select('id,user_id,texte,cree,reponse_a').eq('post_id', id).order('cree').limit(200).then(r => r.error ? c.from('sl_commentaires').select('id,user_id,texte,cree').eq('post_id', id).order('cree').limit(200) : r)]);
      const post = l[0] || null, cl = coms.data || [];
      const ids = [...new Set(cl.map(x => x.user_id))];
      const [pr, vo] = ids.length ? await Promise.all([c.from('sl_profils').select('user_id,pseudo').in('user_id', ids), c.from('sl_votes').select('user_id,oui,note').eq('post_id', id).in('user_id', ids)]) : [{ data: [] }, { data: [] }];
      const ps = new Map((pr.data || []).map(x => [x.user_id, x.pseudo])), vs = new Map((vo.data || []).map(x => [x.user_id, x]));
      // j'aime des commentaires (une ligne par j'aime) : nombre + le mien ; les plus aimés passent en haut
      const cids = cl.map(x => x.id), ai = cids.length ? ((await c.from('sl_aime_com').select('com_id,user_id').in('com_id', cids)).data || []) : [];
      cl.forEach(x => { const l = ai.filter(a => a.com_id === x.id); x.aime = l.length; x.j_aime = !!(me && l.some(a => a.user_id === me.id)); });
      cl.sort((a, b) => (b.aime - a.aime) || String(a.cree).localeCompare(String(b.cree)));
      // l'avis des autres reste caché tant que je n'ai pas voté (sauf l'auteur et une fois la carte revenue)
      const montre = post && (post.mon_vote || (me && post.user_id === me.id) || (post.grade && post.grade.etat === 'recue'));
      cache.set(k, { post, coms: cl.filter(x => ps.has(x.user_id)).map(x => ({ ...x, pseudo: ps.get(x.user_id), vote: montre ? vs.get(x.user_id) : null })) });
    } catch (e) { cache.set(k, { post: null }); }
    dessiner();
  }
  async function chargerProfil(uid) {
    const k = 'u' + uid; cache.set(k, { charge: true }); dessiner();
    try {
      const c = await client();
      const [pr0, posts, oeil, ab, sa, rang, sm] = await Promise.all([
        c.from('sl_profils').select('pseudo,gouts,vend,reseaux').eq('user_id', uid).maybeSingle().then(r => r.error ? c.from('sl_profils').select('pseudo,gouts').eq('user_id', uid).maybeSingle() : r), page('profil', null, uid), c.rpc('sl_bon_oeil', { qui: uid }),
        c.from('sl_abonnements').select('suiveur').eq('suivi', uid), c.from('sl_salles').select('user_id').eq('user_id', uid).maybeSingle(), lireRang(uid),
        me && me.id !== uid ? c.from('sl_abonnements').select('suivi').eq('suiveur', uid).eq('suivi', me.id).maybeSingle() : { data: null }]);
      // boutique vérifiée (tous) et, sur son propre profil, ce qu'il a écrit ; tables absentes tant que boutiques-profil.sql n'est pas lancé
      const [bq, bqm] = pr0.data && pr0.data.vend === 'boutique' ? await Promise.all([c.from('sl_boutiques_verifiees').select('nom,ville,site').eq('user_id', uid).maybeSingle(),
        me && me.id === uid ? c.from('sl_boutiques').select('nom,ville,site').eq('user_id', uid).maybeSingle() : { data: null }]).catch(() => [{}, {}]) : [{}, {}];
      // sans le fichier profil-messages.sql, la colonne gouts n'existe pas encore : on relit le seul pseudo
      const pr = pr0.error ? await c.from('sl_profils').select('pseudo').eq('user_id', uid).maybeSingle() : pr0;
      // Réseau coupé ou trop lent (13/12/2026) : le dire, au lieu de « Ce profil n'existe plus »
      if (pr.error && !pr.data) { cache.set(k, { err: true }); dessiner(); return; }
      const abos = ab.data || [];
      cache.set(k, { pseudo: pr.data && pr.data.pseudo, gouts: pr.data && pr.data.gouts, vend: pr.data && pr.data.vend, reseaux: pr.data && pr.data.reseaux, bq: (bq && bq.data) || null, bqMoi: (bqm && bqm.data) || null, posts, oeil: oeil.data, nb: abos.length, suivi: !!(me && abos.some(x => x.suiveur === me.id)), suitMoi: !!(sm && sm.data), salle: !!sa.data, rang });
      if (me && me.id === uid) { publierGouts(); lireNonLus(); }
    } catch (e) { cache.set(k, { err: true }); }
    dessiner();
  }
  async function chargerModeration() {
    cache.set('mod', { charge: true }); dessiner();
    try { const c = await client(); const { data, error } = await c.rpc('sl_moderation'); if (error) throw error;
      // photos en attente de validation (pas encore visibles des autres) : en tête de la liste
      const v = await c.rpc('sl_a_valider'); const att = (v.data || []).map(x => Object.assign({ nb: 0, motifs: [], attente: true }, x));
      // photos d'erreurs envoyées par les membres (« J'ai cette erreur »), avec la carte et l'erreur pour vérifier
      const ep = await c.rpc('ep_a_valider'); let E = null;
      const bqv = await c.rpc('sl_boutiques_a_verifier'); // boutiques des membres, à vérifier avant d'être montrées

      if (!ep.error && (ep.data || []).length) E = await fetch('data/erreurs.json').then(r => r.ok ? r.json() : null).catch(() => null);
      const inv = {}; if (E) for (const [kk, l] of Object.entries(E.cartes || {})) for (const i of l) if (!inv[i]) inv[i] = kk;
      const eps = (ep.error ? [] : ep.data || []).map(x => { const c2 = inv[x.erreur] && BYKEY.get(inv[x.erreur]), e2 = E && E.e[x.erreur];
        return Object.assign({ carte: c2 ? cardName(c2) + ' · ' + setName(c2.set) : '', texte: e2 ? e2[3] : '' }, x); });
      cache.set('mod', { eps, bqs: bqv.error ? [] : bqv.data || [], liste: att.concat((data || []).filter(s => !att.some(a => a.cible === s.cible && a.cible_id === s.cible_id))) }); }
    catch (e) { cache.set('mod', { err: tr('Réservé à l’équipe CallIt!.') }); }
    dessiner();
  }
  function charger() {
    const [, a, b] = parts();
    if (a === 'p' && b) chargerPost(b);
    else if (a === 'u' && b) chargerProfil(b);
    else if (a === 'moderation') chargerModeration();
    else if (a === 'messages') chargerMessages();
    else if (a === 'm' && b) chargerConv(b);
    else if (a === 'g' && b) { chargerGroupe(b); chargerGroupes(); }
    else chargerFil(false);
  }
  // Une publication a changé : on la relit partout où elle est affichée
  async function rafraichir(id) {
    try {
      const l = await page('pour', null, null, +id), p = l[0];
      fil.posts = fil.posts.map(x => x.id === +id ? p || x : x).filter(x => x.id !== +id || p);
      for (const [k, v] of cache) { if (k === 'p' + id && v) v.post = p || null; if (k[0] === 'u' && v && v.posts) v.posts = v.posts.map(x => x.id === +id ? p || x : x); }
    } catch (e) { /* on garde l'ancien */ }
    if (parts()[1] === 'p') chargerPost(id); else dessiner();
  }
  const trouve = id => fil.posts.find(x => x.id === +id) || ((cache.get('p' + id) || {}).post) || [...cache.values()].flatMap(v => v && v.posts || []).find(x => x.id === +id);

  /* ---------- Visionneuse et vote « À grader ? » ---------- */
  // Les 4 coins sont découpés sur l'appareil dans la photo du recto (22 % de la largeur), rien de plus n'est envoyé
  function coins(url) {
    return new Promise(ok => {
      const i = new Image(); i.crossOrigin = 'anonymous';
      i.onload = () => { const w = i.naturalWidth, h = i.naturalHeight, s = Math.round(w * .22), out = [];
        for (const [x, y] of [[0, 0], [w - s, 0], [0, h - s], [w - s, h - s]]) { const cv = document.createElement('canvas'); cv.width = cv.height = 360; cv.getContext('2d').drawImage(i, x, y, s, s, 0, 0, 360, 360); try { out.push(cv.toDataURL('image/jpeg', .88)); } catch (e) { return ok([]); } }
        ok(out); };
      i.onerror = () => ok([]); i.src = url;
    });
  }
  async function voir(id) {
    const p = trouve(id); if (!p) return;
    const ph = photosDe(p); if (!ph.length) return;
    const noms = nomsPhotos(ph, p.kind === 'analyse'), vues = ph.map((x, i) => ({ u: x.u, l: noms[i] }));
    let cur = 0, oui = p.mon_vote ? p.mon_vote.oui : null, note = p.mon_vote && p.mon_vote.note != null ? +p.mon_vote.note : null;
    const peutVoter = p.a_grader && !(me && p.user_id === me.id) && !(p.grade && p.grade.etat === 'recue');
    const d = document.createElement('dialog'); d.className = 'so-vue';
    const draw = () => {
      d.innerHTML = `<div class="so-vue-in"><div class="so-vue-top"><button class="iconbtn" data-v="x" aria-label="${tr('Fermer')}">✕</button><div class="grow"><b>${esc(p.carte && p.carte.nom || tr(QUOI[p.kind]))}</b><div class="small">${F('de {0}', esc(p.pseudo))}</div></div>${lienOk(p.carte && p.carte.lien) ? `<a class="btn small so-vue-lien" href="${esc(lienOk(p.carte.lien))}" target="_blank" rel="noopener">${tr('Voir l’analyse')}</a>` : ''}</div>
      <div class="so-vue-big"><img src="${vues[cur].u}" alt="" draggable="false"><span class="so-vue-aide small">${matchMedia('(pointer: fine)').matches ? tr('Molette ou double clic pour zoomer') : tr('Deux doigts ou double toucher pour zoomer')}</span></div>
      <div class="so-strip">${vues.map((v, i) => `<button class="so-t${i === cur ? ' on' : ''}" data-v="t" data-i="${i}"><img src="${v.u}" alt="">${esc(v.l)}</button>`).join('')}</div>
      ${peutVoter ? `<div class="so-dock"><div class="row"><b class="grow">${tr('Ta note')}</b><span class="small">${tr('facultatif')}</span></div><div class="so-notes">${NOTES.map(n => `<button class="${note === n ? 'on' : ''}" data-v="n" data-n="${n}" aria-pressed="${note === n}">${n}</button>`).join('')}</div>
      <div class="so-dock-b"><button class="btn lg${oui === true ? ' on' : ''}" data-v="o" data-o="1" aria-pressed="${oui === true}">${ICO.oui} ${tr('Oui')}</button><button class="btn lg${oui === false ? ' on' : ''}" data-v="o" data-o="0" aria-pressed="${oui === false}">${ICO.non} ${tr('Non')}</button><button class="btn lg primary" data-v="go"${oui == null ? ' disabled' : ''}>${tr('Voter')}</button></div></div>` : ''}</div>`;
      loupe();
    };
    // Zoom : deux doigts pour grossir (jusqu'à ×5), un doigt pour se déplacer, double toucher pour ×2,5 ou revenir ; molette sur ordinateur
    const loupe = () => {
      const big = d.querySelector('.so-vue-big img'); if (!big) return;
      let z = 1, tx = 0, ty = 0, dern = 0; const pts = new Map(); let dep = null;
      const borne = () => { const w = big.offsetWidth, h = big.offsetHeight, mx = w * (z - 1) / 2, my = h * (z - 1) / 2; tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); };
      const pose = anim => { if (z <= 1.01) { z = 1; tx = ty = 0; } borne(); big.style.transition = anim ? 'transform .2s' : 'none'; big.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`; d.querySelector('.so-vue-big').classList.toggle('zoom', z > 1); };
      // grossir autour d'un point de l'écran (x, y)
      const vers = (nz, x, y) => { nz = Math.max(1, Math.min(5, nz)); const r = big.parentNode.getBoundingClientRect(), cx = x - (r.left + r.width / 2), cy = y - (r.top + r.height / 2); tx = cx - (cx - tx) * nz / z; ty = cy - (cy - ty) * nz / z; z = nz; };
      big.addEventListener('pointerdown', e => {
        big.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 2) { const [a, b] = [...pts.values()]; dep = { dist: Math.hypot(a.x - b.x, a.y - b.y), z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; }
        else { const t = Date.now(); if (t - dern < 300) { if (z > 1) { z = 1; tx = ty = 0; } else vers(2.5, e.clientX, e.clientY); pose(true); dern = 0; } else dern = t; }
      });
      big.addEventListener('pointermove', e => {
        const old = pts.get(e.pointerId); if (!old) return; const now = { x: e.clientX, y: e.clientY }; pts.set(e.pointerId, now);
        if (pts.size >= 2 && dep) { const [a, b] = [...pts.values()]; const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; vers(dep.z * Math.hypot(a.x - b.x, a.y - b.y) / dep.dist, mx, my); tx += mx - dep.mx; ty += my - dep.my; dep.mx = mx; dep.my = my; pose(); }
        else if (z > 1) { tx += now.x - old.x; ty += now.y - old.y; pose(); }
      });
      const fin = e => { pts.delete(e.pointerId); if (pts.size < 2) dep = null; };
      big.addEventListener('pointerup', fin); big.addEventListener('pointercancel', fin);
      big.parentNode.addEventListener('wheel', e => { e.preventDefault(); vers(z * (e.deltaY < 0 ? 1.25 : 0.8), e.clientX, e.clientY); pose(); }, { passive: false });
    };
    d.addEventListener('click', async e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      const k = b.dataset.v;
      if (k === 'x') return d.close();
      if (k === 't') { cur = +b.dataset.i; return draw(); }
      if (k === 'n') { note = note === +b.dataset.n ? null : +b.dataset.n; return draw(); }
      if (k === 'o') { oui = b.dataset.o === '1'; return draw(); }
      if (k === 'go') { if (oui == null || !(await pret({ k: 'vote', id: p.id, oui: oui ? '1' : '0' }))) return; b.disabled = true; if (await voter(p.id, oui, note)) d.close(); else b.disabled = false; }
    });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d); draw(); d.showModal();
    // Analyse sans photos d'angles : les 4 coins sont découpés dans le recto
    if (p.kind === 'analyse' && ph[0] && !ph.some(x => x.r === 'angle')) { const cs = await coins(ph[0].u); if (cs.length && d.open) { vues.push(...cs.map((u, i) => ({ u, l: F('Coin {0}', i + 1) }))); draw(); } }
  }
  // Un prix donné : tapé dans la devise de la personne, rangé en euros (même taux que la cote), montré dans la devise de chacun
  document.addEventListener('submit', async e => {
    const f = e.target.closest && e.target.closest('[data-so-prix]'); if (!f) return;
    e.preventDefault();
    const id = f.dataset.soPrix, v = parseFloat(String(f.querySelector('[name=v]').value).replace(/\s/g, '').replace(',', '.'));
    if (!(v > 0 && v < 1e7)) { toast(tr('Entre un prix, par exemple 25.')); return; }
    if (!(await pret())) return;
    const cur = typeof userCur === 'function' ? userCur() : 'EUR', r = cur === 'EUR' ? 1 : typeof rate === 'function' ? rate(cur) : null;
    if (!r) { toast(tr('Envoi impossible. Réessaie plus tard.')); return; }
    const eurV = Math.round(v / r * 100) / 100;
    try {
      const c = await client();
      const { error } = await c.from('sl_prix').upsert({ post_id: +id, user_id: me.id, eur: eurV }, { onConflict: 'post_id,user_id' });
      if (error) throw error;
      const p0 = trouve(id); if (p0) p0.mon_prix = eurV;
      toast(tr('Merci pour ton prix !')); rafraichir(id);
    } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard.')); }
  });
  async function voter(id, oui, note, simple) {
    try {
      const c = await client();
      const { error } = await c.from('sl_votes').upsert({ post_id: +id, user_id: me.id, oui, note: note == null ? null : note }, { onConflict: 'post_id,user_id' });
      if (error) throw error;
      const p0 = trouve(id); if (p0) p0.mon_vote = { oui, note };
      if (oui == null || simple) { toast(tr(oui == null ? 'Merci pour ta note !' : 'Merci pour ton vote !')); rafraichir(id); return true; }
      const suiv = fil.posts.find(p => p.a_grader && !p.mon_vote && !(me && p.user_id === me.id) && String(p.id) !== String(id));
      if (suiv) toastAction(tr('Merci pour ton vote !'), tr('Carte suivante'), () => { const el = document.querySelector(`[data-pid="${suiv.id}"]`); if (el && !parts()[1]) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); else location.hash = '#/salles/p/' + suiv.id; });
      else toast(tr('Merci pour ton vote !'));
      rafraichir(id); return true;
    } catch (e) { toast(tr('Vote impossible. Réessaie plus tard.')); return false; }
  }

  /* ---------- Photos : redessinées (sans GPS ni autres données), JPEG de 600 Ko au plus, envoyées dans son dossier ---------- */
  function redessiner(src, max, ratio) {
    return new Promise((ok, ko) => {
      const i = new Image(), u = typeof src === 'string' ? src : URL.createObjectURL(src);
      i.onload = () => {
        if (typeof src !== 'string') URL.revokeObjectURL(u);
        let sw = i.naturalWidth, sh = i.naturalHeight, sx = 0, sy = 0;
        if (ratio) { if (sw / sh > ratio) { const w = sh * ratio; sx = (sw - w) / 2; sw = w; } else { const h = sw / ratio; sy = (sh - h) / 2; sh = h; } }
        const k = Math.min(1, max / Math.max(sw, sh)), cv = document.createElement('canvas'); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
        cv.getContext('2d').drawImage(i, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
        const essai = q => cv.toBlob(b => !b ? ko(new Error('image')) : b.size > 600000 && q > .5 ? essai(q - .1) : ok(b), 'image/jpeg', q);
        essai(.86);
      };
      i.onerror = () => { if (typeof src !== 'string') URL.revokeObjectURL(u); ko(new Error('image')); };
      i.src = u;
    });
  }
  // « J'ai cette erreur : envoyer ma photo » (06/12/2026, Jérémie : « demander aux gens qui l'ont de nous l'envoyer ») :
  // depuis la fiche erreur de Découvrir. La photo part dans le stockage « erreurs » (son dossier) et reste invisible des autres
  // jusqu'à ce que l'équipe la publie dans #/salles/moderation (outils/supabase/erreurs-photos.sql). 10 photos par jour au plus.
  async function photoErreur(ie, jeu) {
    if (!(ie >= 0)) return;
    if (!me || !profil) { if (!(await pret())) return; }
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
    f.onchange = async () => {
      const fi = f.files && f.files[0]; if (!fi) return;
      toast(tr('Envoi de ta photo…'));
      try {
        const c = await client(), n = await c.rpc('ep_envoyees');
        if (!n.error && n.data >= 10) { toast(tr('Tu as déjà envoyé 10 photos aujourd’hui. Réessaie demain.')); return; }
        const blob = await redessiner(fi, 1400);
        const nom = `${me.id}/e${ie}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`;
        const up = await c.storage.from('erreurs').upload(nom, blob, { contentType: 'image/jpeg', upsert: false }); if (up.error) throw up.error;
        const r = await c.from('erreurs_photos').insert({ jeu: /^[a-z]{2,4}$/.test(jeu || '') ? jeu : 'pkm', erreur: ie, chemin: nom });
        if (r.error) { await c.storage.from('erreurs').remove([nom]); throw r.error; }
        toast(tr('Merci ! Ta photo sera visible après vérification par l’équipe.'));
      } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard.')); }
    };
    f.click();
  }
  // Une carte de mes préférés (Pokémon/personnage, illustrateur ou set de ma collection et de mes envies) : pour Découvrir
  const aime = c => { if (!c) return false; const pr = prefs(), su = sujet(c), i = ill(c); return !!((su && pr.P.has(su)) || (i && pr.I.has(i)) || (c.set && pr.S.has(c.set.id))); };
  // « Mes classeurs » (classeurs.js, 12/12/2026) : publier un classeur, photos = images faites par l'appli (couverture, pages)
  async function publierClasseur(photos, nom) { if (await pret({ k: 'publier' })) feuillePublier({ kind: 'classeur', jeu: GAME, nom: String(nom || '').slice(0, 80) }, photos.slice(0, MAXPH).map(b => ({ b }))); }
  window.CallItSocial = Object.assign(window.CallItSocial || {}, { photoErreur, aime, publierClasseur, avOk: AV_OK, avStyle }); // avOk/avStyle : photo de profil ailleurs (lives.js) ; photoErreur : essais
  async function envoyerPhoto(blob) {
    const c = await client(), nom = `${me.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await c.storage.from('social').upload(nom, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw error;
    return nom;
  }

  /* ---------- Publier ---------- */
  // Depuis l'Analyse : photos recto/verso recadrées sur les bords de la carte (contours validés), note maximale espérée
  function faceAnalyse(k) {
    const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {};
    if (!f.img || !f.L || !CTR.okd.has(f.img)) return Promise.resolve(null);
    return new Promise(ok => { const i = new Image(); i.onload = () => {
      const L = f.L, nw = i.naturalWidth, nh = i.naturalHeight, x = L[0] / 100 * nw, y = L[4] / 100 * nh, w = (L[3] - L[0]) / 100 * nw, h = (L[7] - L[4]) / 100 * nh;
      const cv = document.createElement('canvas'); cv.width = 900; cv.height = 1257; cv.getContext('2d').drawImage(i, x, y, w, h, 0, 0, 900, 1257);
      const essai = q => cv.toBlob(b => !b ? ok(null) : b.size > 600000 && q > .5 ? essai(q - .1) : ok(b), 'image/jpeg', q); essai(.88);
    }; i.onerror = () => ok(null); i.src = f.img; });
  }
  // Lien court de l'analyse (même page que « Partager ma mesure », 7 jours) : les membres y voient les défauts, les gros plans et le centrage
  const lienOk = l => l && /^https:\/\/(www\.)?callitcards\.com\/[a-z0-9]{4,12}$/.test(l.u || '') && +l.e > Date.now() ? l.u : '';
  async function lienAnalyse() {
    try {
      const rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return null;
      const link = await ctrLink(rr, rv, UI); if (!link || !link.code) return null;
      if (!link.sent) { const bl = await ctrShareImage(UI, rr, rv, link).catch(() => null); if (bl) ctrLinkImage(link, bl, UI, rr, rv); }
      ctrLinkFaces(link); return link;
    } catch (e) { return null; }
  }
  async function depuisAnalyse() {
    if (!(await pret())) return;
    const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null;
    const N = typeof ctrNote === 'function' ? ctrNote() : null;
    const info = { kind: 'analyse', jeu: GAME, cle: CTR.key || '', nom: c ? cardName(c) : sc ? sc.name || '' : '', info: c ? [setName(c.set), numLabel(c)].filter(Boolean).join(' · ') : sc ? sc.sub || '' : '', note: N && N.hi ? N.hi : null, ctr: !!N && !N.rows.some(r => r[0] !== 'ctr' && r[2] != null) };
    const [r, v] = await Promise.all([faceAnalyse('recto'), faceAnalyse('verso')]);
    if (!r && !v) { toast(tr('Valide d’abord les contours de ta carte.')); return; }
    info.lienP = lienAnalyse();
    // État de l'Analyse (MT, NM/EX, EX/GD…), le même que sur l'écran Analyse : c'est lui que « Quel état ? » montre
    try { const e = typeof ctrEtat === 'function' && typeof ctrIaFaces === 'function' ? ctrEtat(ctrIaFaces().map(x => x.j)) : null; if (e && !info.ctr) info.etat = e.code; } catch (e) { /* sans état, la note reste */ }
    feuillePublier(info, [r && { b: r, r: 'recto', fixe: true }, v && { b: v, r: 'verso', fixe: true }].filter(Boolean));
  }
  // Depuis le fil : photos d'une carte ou d'un classeur (sans la 3D)
  // groupe : « Publier ici » depuis la page d'un groupe (photos d'une carte ou d'un classeur seulement)
  function choisirPublier(groupe) {
    const g = groupe && grTrouve(groupe);
    if (me && GR.mes === null) chargerGroupes(); // pour proposer « Dans un groupe » dans la feuille suivante
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in so-pub" method="dialog"><b style="font-size:var(--t-l)">${g ? F('Publier dans {0}', esc(g.nom)) : tr('Publier')}</b>
    <button class="btn full between" value="carte"><span>${tr('Photos d’une carte')}</span><span class="small">${tr('jusqu’à 8')}</span></button>
    <button class="btn full between" value="classeur"><span>${tr('Photos d’un classeur')}</span><span class="small">${tr('jusqu’à 8')}</span></button>
    ${g ? '' : `<a class="btn full between" href="#/analyse"><span>${tr('Une analyse de carte')}</span><span class="small">${tr('avant, arrière, note')}</span></a>`}
    ${!g && window.CallItSalle && CallItSalle.dispo() ? `<a class="btn full between" href="#/salle?publier=1"><span>${tr('Ma salle 3D')}</span><span class="small">${tr('les autres la visitent')}</span></a>` : ''}
    <button class="btn" value="cancel">${tr('Annuler')}</button></form>`;
    document.body.appendChild(d);
    d.addEventListener('click', e => { if (e.target.closest('a')) d.close(); });
    d.addEventListener('close', () => {
      const k = d.returnValue; d.remove(); if (k !== 'carte' && k !== 'classeur') return;
      feuillePublier({ kind: k, jeu: GAME, groupe: g ? g.id : null }, []);
    });
    d.showModal();
  }
  // Choisir des photos (elles sont redessinées : sans GPS ni autres données)
  function prendrePhotos(max) {
    return new Promise(ok => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = max > 1;
      inp.addEventListener('change', async () => {
        const fs = [...inp.files].slice(0, max); if (!fs.length) return ok([]);
        try { ok(await Promise.all(fs.map(f => redessiner(f, 1600)))); } catch (e) { toast(tr('Image illisible ou trop lourde')); ok([]); }
      });
      inp.click();
    });
  }
  function feuillePublier(info, depart) {
    // Places : recto, verso, 4 angles, 2 surface (carte, analyse) ou 8 photos libres (classeur)
    const libre = info.kind === 'classeur', places = libre ? Array(MAXPH).fill('') : PLACES.slice();
    const ph = places.map(() => null), url = b => URL.createObjectURL(b), urls = [];
    for (const x of depart) { const i = libre ? ph.indexOf(null) : places.findIndex((r, j) => r === x.r && !ph[j]); if (i >= 0) { ph[i] = { ...x, u: url(x.b) }; urls.push(ph[i].u); } }
    let question = info.kind === 'analyse' || info.kind === 'carte' ? 'grader' : 'montrer', pour = 'tous', coms = true, envoi = false;
    const qPossibles = QUESTIONS.filter(([k]) => info.kind !== 'classeur' || k === 'montrer' || k === 'histoire');
    const d = document.createElement('dialog'); d.className = 'sheet';
    const titre = info.kind === 'analyse' ? [info.nom, info.info].filter(Boolean).join(' · ') : info.kind === 'classeur' && info.nom ? info.nom : tr(info.kind === 'classeur' ? 'Photos d’un classeur' : 'Photos d’une carte');
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Partager avec la communauté')}</b>
    <div><b>${esc(titre)}</b>${info.note ? ` <span class="small"><b class="so-n">${esc(noteTxt(info.note))}</b> ${tr(info.ctr ? 'centrage seul, état pas analysé' : 'note maximale espérée')}</span>` : ''}</div>
    ${info.ctr && typeof ctrIaRun === 'function' ? `<div class="row so-offert"><span class="small grow">${tr('Coins, bords et surface pas encore analysés : l’analyse est offerte pour le Social.')}</span><button type="button" class="btn" data-offert>${tr('Analyser l’état')}</button></div>` : ''}
    <div class="so-types" role="radiogroup" aria-label="${tr('Ta question')}">${qPossibles.map(([k, l, s]) => `<button type="button" class="so-type${k === 'montrer' ? ' full' : ''}" role="radio" data-q="${k}" aria-checked="${k === question}"><b>${tr(l)}</b><span>${tr(s)}</span></button>`).join('')}</div>
    <label class="so-propose" hidden><span class="small grow">${tr('Prix qu’on te propose (facultatif)')}</span><input class="fld" name="pro" inputmode="decimal" autocomplete="off" placeholder="${esc(curSym())}"></label>
    <div class="so-places"></div>
    ${info.kind === 'carte' ? `<input class="fld" name="nom" maxlength="80" placeholder="${tr('Nom de la carte (facultatif)')}" autocomplete="off" value="${esc(info.nom || '')}">` : ''}
    <textarea class="fld" name="t" rows="2" maxlength="500" placeholder="${tr('Un mot ? (facultatif)')}"></textarea>
    <div class="so-opts">
      <div class="so-opt"><span>${tr('Qui peut voir')}</span><span class="face" role="group"><button type="button" data-pour="tous" aria-pressed="true">${tr('Tout le monde')}</button><button type="button" data-pour="abonnes" aria-pressed="false">${tr('Abonnés')}</button></span></div>
      <label class="so-opt"><span>${tr('Autoriser les commentaires')}</span><input type="checkbox" name="c" checked></label>
      ${(GR.mes || []).length ? `<label class="so-opt"><span>${tr('Dans un groupe')}</span><select class="chip so-gr-sel" name="g" aria-label="${tr('Dans un groupe')}"><option value="">${tr('Aucun')}</option>${GR.mes.map(g => `<option value="${g.id}"${+info.groupe === g.id ? ' selected' : ''}>${esc(g.nom)}</option>`).join('')}</select></label>` : ''}
    </div>
    <div class="so-err small" role="alert"></div>
    <div class="row"><span class="small grow">${tr('Pas d’adresse, de téléphone ni de nom de famille.')}</span><button class="btn" value="cancel" formnovalidate>${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Publier')}</button></div></form>`;
    document.body.appendChild(d);
    const err = m => { d.querySelector('.so-err').textContent = m; };
    const dessinePlaces = () => {
      const n = {}, noms = places.map((r, i) => { if (!r) return F('Photo {0}', i + 1); if (r === 'recto') return tr('Avant'); if (r === 'verso') return tr('Arrière'); n[r] = (n[r] || 0) + 1; return F(r === 'angle' ? 'Angle {0}' : 'Surface {0}', n[r]); });
      d.querySelector('.so-places').innerHTML = ph.map((x, i) => `<button type="button" class="so-place${x ? ' on' : ''}" data-pl="${i}"${x && x.fixe ? ' disabled' : ''} aria-label="${esc(noms[i])}">${x ? `<img src="${x.u}" alt="">${x.fixe ? '' : '<span class="so-pl-x">✕</span>'}` : '<span class="so-pl-plus">+</span>'}<span class="so-pl-l">${esc(noms[i])}</span></button>`).join('')
        + `<span class="small so-pl-n">${F('{0} sur {1}', ph.filter(Boolean).length, MAXPH)}${libre ? '' : ' · ' + tr('angles et surface facultatifs')}</span>`;
    };
    dessinePlaces();
    d.addEventListener('click', async e => {
      const b = e.target.closest('[data-pl]'); if (!b) return;
      const i = +b.dataset.pl;
      if (ph[i]) { ph[i] = null; return dessinePlaces(); }
      // Classeur : plusieurs photos d'un coup dans les places libres ; carte : une photo pour cette place
      const vides = ph.map((x, j) => x ? -1 : j).filter(j => j >= 0), cibles = libre ? vides : [i];
      const bs = await prendrePhotos(cibles.length);
      bs.forEach((bl, j) => { ph[cibles[j]] = { b: bl, r: places[cibles[j]], u: url(bl) }; urls.push(ph[cibles[j]].u); });
      err(''); dessinePlaces();
    });
    // Analyse complète offerte à ceux qui publient (Jérémie, 05/12/2026 : « autant offrir des analyses […] ça nous permet de
    // faire venir des gens ») : la feuille se ferme, l'analyse tourne, puis la publication se rouvre avec la vraie note.
    d.addEventListener('click', e => { if (!e.target.closest('[data-offert]')) return; d.close(); CTR.socialOffert = true; CTR.soumis = null; ctrIaRun({ social: true }); });
    // Choix de la question : « Mon histoire » donne plus de place au texte (1 500 signes)
    const ta = d.querySelector('[name=t]');
    const poseQ = () => { d.querySelectorAll('[data-q]').forEach(x => x.setAttribute('aria-checked', String(x.dataset.q === question))); d.querySelector('.so-propose').hidden = question !== 'prix'; const h = question === 'histoire'; ta.maxLength = h ? 1500 : 500; ta.rows = h ? 5 : 2; ta.placeholder = h ? tr('Raconte l’histoire de ta carte') : tr('Un mot ? (facultatif)'); };
    d.addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b) return; question = b.dataset.q; poseQ(); err(''); });
    d.addEventListener('click', e => { const b = e.target.closest('[data-pour]'); if (!b) return; pour = b.dataset.pour; d.querySelectorAll('[data-pour]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
    d.querySelector('form').addEventListener('submit', async e => {
      if (!e.submitter || e.submitter.value !== 'ok') return;
      e.preventDefault(); if (envoi) return;
      const pris = ph.filter(Boolean); if (!pris.length) return err(tr('Ajoute au moins une photo.'));
      const t = d.querySelector('[name=t]').value.trim(), nom = (d.querySelector('[name=nom]') || { value: '' }).value.trim();
      if (aCoord(t) || aCoord(nom) || (libre && aCoord(info.nom || ''))) return err(tr('Pas d’e-mail, de téléphone ni de lien, pour ta sécurité.')); // classeur : son nom part avec lui
      if (question === 'histoire' && t.length < 20) return err(tr('Raconte un peu plus ton histoire.'));
      // Prix proposé : tapé dans sa devise, rangé en euros comme les prix des membres
      let propose = 0; const pv = parseFloat(String(d.querySelector('[name=pro]').value).replace(/\s/g, '').replace(',', '.'));
      if (question === 'prix' && pv > 0) { const cur = typeof userCur === 'function' ? userCur() : 'EUR', r = cur === 'EUR' ? 1 : typeof rate === 'function' ? rate(cur) : null; if (!r || !(pv < 1e7)) return err(tr('Entre un prix, par exemple 25.')); propose = Math.round(pv / r * 100) / 100; }
      coms = d.querySelector('[name=c]').checked;
      envoi = true; e.submitter.disabled = true; err(tr('Envoi des photos…'));
      try {
        // contrôle sur l'appareil (carte officielle, tri d'image) : un doute n'empêche rien, la publication part en vérification
        let suspect = false;
        try { if (window.CallItControle) { const r = await CallItControle.verifier(pris.map(x => ({ b: x.b, r: x.r })), { cle: info.cle, jeu: info.jeu, libre }); suspect = !r.ok; } } catch (e) { suspect = true; }
        const noms = []; for (const x of pris) noms.push(await envoyerPhoto(x.b));
        const carteJ = { photos: noms }; if (!libre) carteJ.roles = pris.map(x => x.r); if (info.cle) carteJ.cle = info.cle; if (info.nom || nom) carteJ.nom = (info.nom || nom).slice(0, 80); if (info.info) carteJ.info = info.info.slice(0, 120); if (info.note) carteJ.note = info.note; if (info.note && info.ctr) carteJ.ctr = 1; if (info.etat && /^[A-Z]{2}(\/[A-Z]{2})?$/.test(info.etat)) carteJ.etat = info.etat;
        if (info.lienP) { const l = await Promise.race([info.lienP, new Promise(ok => setTimeout(() => ok(null), 6000))]); if (l && l.url && l.exp) carteJ.lien = { u: String(l.url).replace('://www.', '://'), e: +l.exp }; }
        const c = await client();
        if (propose) carteJ.propose = propose;
        const ligne = { kind: info.kind, jeu: info.jeu || null, carte: carteJ, texte: t || null, a_grader: question === 'grader', pour, commentaires_ok: coms, question, suspect: !!suspect };
        const gSel = d.querySelector('[name=g]'), gid = gSel ? +gSel.value : +info.groupe || 0; if (gid) ligne.groupe_id = gid;
        let { data, error } = await c.from('sl_posts').insert(ligne).select('id,a_valider').single();
        // Base pas encore à jour (salles-questions.sql pas lancé) : publiée comme avant, sans la question
        if (error && /question/.test(error.message || '')) { delete ligne.question; if (ligne.texte) ligne.texte = ligne.texte.slice(0, 500); ({ data, error } = await c.from('sl_posts').insert(ligne).select('id,a_valider').single()); }
        if (error) throw error;
        if (data.a_valider) setTimeout(() => toast(tr('Ta publication est en vérification : les autres la verront après un contrôle rapide.')), 400);
        d.close(); fil.cle = ''; if (ligne.groupe_id) { cache.delete('g' + ligne.groupe_id); GR.t = 0; } location.hash = '#/salles/p/' + data.id;
        const url = location.origin + location.pathname + '#/salles/p/' + data.id;
        if (!data.a_valider) setTimeout(() => toastAction(tr('C’est publié !'), tr('Partager le lien'), async () => { try { if (navigator.share) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); toast(tr('Lien copié')); } } catch (e) { /* partage annulé */ } }), 300);
      } catch (er) { envoi = false; e.submitter.disabled = false; err(/trop de publications/.test(er && er.message) ? tr('20 publications par jour au plus.') : /pas membre du groupe/.test(er && er.message) ? tr('Rejoins le groupe pour y publier.') : tr('Envoi impossible. Réessaie plus tard.')); }
    });
    d.addEventListener('close', () => { d.remove(); setTimeout(() => urls.forEach(x => URL.revokeObjectURL(x)), 3000); });
    d.showModal();
  }

  /* ---------- Suivi de la carte gradée ---------- */
  function feuilleGrade(id, etape) {
    const p = trouve(id); if (!p) return;
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${etape === 'envoyee' ? tr('Envoyée faire grader') : tr('Note reçue')}</b>
    <select class="fld" name="s">${SOCIETES.map(s => `<option${p.grade && p.grade.societe === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
    ${etape === 'recue' ? `<input class="fld" name="n" inputmode="decimal" placeholder="${tr('Note, par exemple 9 ou 9,5')}" required>
    <input class="fld" name="cert" inputmode="numeric" maxlength="20" placeholder="${tr('Numéro du certificat')}" required>
    <div class="small">${tr('Le numéro permet à chacun de vérifier la note sur le site de la société. Seules ces notes comptent pour « Bon œil ».')}</div>` : `<div class="small">${tr('Dans 8 semaines environ, on te demandera la note reçue.')}</div>`}
    <div class="so-err small" role="alert"></div>
    <div class="btns"><button class="btn" value="cancel" formnovalidate>${tr('Annuler')}</button><button class="btn primary" value="ok">${tr('Valider')}</button></div></form>`;
    document.body.appendChild(d);
    d.querySelector('form').addEventListener('submit', async e => {
      if (!e.submitter || e.submitter.value !== 'ok') return; e.preventDefault();
      const s = d.querySelector('[name=s]').value, g = { etat: etape, societe: s, quand: new Date().toISOString() };
      if (etape === 'recue') {
        const n = parseFloat(d.querySelector('[name=n]').value.replace(',', '.')), cert = d.querySelector('[name=cert]').value.replace(/\s/g, '');
        if (!(n >= 1 && n <= 10 && n * 2 === Math.round(n * 2))) { d.querySelector('.so-err').textContent = tr('Note de 1 à 10, par demi-point.'); return; }
        if (!/^[A-Za-z0-9-]{4,20}$/.test(cert)) { d.querySelector('.so-err').textContent = tr('Numéro du certificat invalide.'); return; }
        Object.assign(g, { note: n, cert });
      }
      try { const c = await client(); const { error } = await c.from('sl_posts').update({ grade: g }).eq('id', id); if (error) throw error; d.close(); rafraichir(id); }
      catch (er) { d.querySelector('.so-err').textContent = tr('Envoi impossible. Réessaie plus tard.'); }
    });
    d.addEventListener('close', () => d.remove());
    d.showModal();
  }
  // « Ta carte est revenue ? » : à l'ouverture de Salles, une fois par jour, pour une carte envoyée il y a 8 semaines ou plus
  async function rappel() {
    if (!me || load('sallesRappel', '') === new Date().toDateString()) return;
    save('sallesRappel', new Date().toDateString());
    try {
      const c = await client();
      const { data } = await c.from('sl_posts').select('id,carte,grade').eq('user_id', me.id).eq('a_grader', true).not('grade', 'is', null).limit(50);
      const p = (data || []).find(x => x.grade && x.grade.etat === 'envoyee' && Date.now() - new Date(x.grade.quand) > 56 * 864e5);
      if (p && typeof toastAction === 'function') toastAction(F('Ta carte est revenue de chez {0} ?', p.grade.societe || 'PSA'), tr('Note reçue'), () => { location.hash = '#/salles/p/' + p.id; setTimeout(() => feuilleGrade(p.id, 'recue'), 600); });
    } catch (e) { /* plus tard */ }
  }

  /* ---------- Signaler, bloquer, supprimer ---------- */
  function signaler(cible, cid) {
    const d = document.createElement('dialog'); d.className = 'sheet';
    const M = [['insulte', 'Insulte ou harcèlement'], ['choquant', 'Contenu choquant'], ['arnaque', 'Arnaque ou fausse carte vendue'], ['perso', 'Données personnelles'], ['autre', 'Autre']];
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Signaler')}</b>
    ${M.map(([k, l], i) => `<label class="row so-check"><input type="radio" name="m" value="${k}"${i ? '' : ' checked'}><span>${tr(l)}</span></label>`).join('')}
    <textarea class="fld" name="t" rows="2" maxlength="500" placeholder="${tr('Un détail ? (facultatif)')}"></textarea>
    <div class="small">${tr('Après 3 signalements, le contenu est masqué en attendant notre décision.')}</div>
    <div class="btns"><button class="btn" value="cancel">${tr('Annuler')}</button><button class="btn primary ink" value="ok">${tr('Signaler')}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', async () => {
      const ok = d.returnValue === 'ok', m = (d.querySelector('[name=m]:checked') || {}).value, t = d.querySelector('[name=t]').value.trim(); d.remove();
      if (!ok || !m) return;
      try { const c = await client(); const { error } = await c.from('sl_signalements').insert({ cible, cible_id: String(cid), motif: m, texte: t || null });
        if (error && error.code !== '23505') throw error; toast(tr('Merci, c’est signalé.')); }
      catch (e) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
    });
    d.showModal();
  }
  function menuPost(id) {
    const p = trouve(id); if (!p) return;
    const moi = me && p.user_id === me.id, gr = p.groupe_id && grTrouve(p.groupe_id), anim = !!(gr && me && gr.createur === me.id);
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog">${anim ? `<button class="btn" value="grret">${tr('Retirer du groupe')}</button>` : ''}${moi ? `<button class="btn" value="supp">${tr('Supprimer ma publication')}</button>` : `<button class="btn" value="sig">${tr('Signaler')}</button><button class="btn" value="bloq">${F('Bloquer {0}', esc(p.pseudo))}</button>`}<button class="btn" value="cancel">${tr('Annuler')}</button></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', async () => {
      const v = d.returnValue; d.remove();
      if (v === 'grret') retirerDuGroupe(p);
      else if (v === 'sig') { if (await pret()) signaler(p.kind === 'salle' ? 'salle' : 'post', p.kind === 'salle' ? p.user_id : p.id); }
      else if (v === 'bloq') bloquer(p.user_id, p.pseudo);
      else if (v === 'supp' && confirm(tr('Supprimer cette publication ? Ses photos, ses votes et ses commentaires disparaissent aussi.'))) {
        try {
          const c = await client();
          const { error } = await c.from('sl_posts').delete().eq('id', p.id); if (error) throw error;
          const noms = tab(p.carte && p.carte.photos).filter(x => PHOTO_URL(x)); if (noms.length) await c.storage.from('social').remove(noms);
          if (p.kind === 'salle') { await c.from('sl_salles').delete().eq('user_id', me.id); }
          fil.posts = fil.posts.filter(x => x.id !== p.id); toast(tr('Supprimé')); if (parts()[1] === 'p') location.hash = '#/salles'; else dessiner();
        } catch (e) { toast(tr('Suppression impossible. Réessaie plus tard.')); }
      }
    });
    d.showModal();
  }
  async function bloquer(uid, pseudo) {
    if (!(await pret()) || !confirm(F('Bloquer {0} ? Vous ne verrez plus vos publications, l’un comme l’autre.', pseudo || ''))) return;
    try { const c = await client(); await c.from('sl_abonnements').delete().eq('suiveur', me.id).eq('suivi', uid); const { error } = await c.from('sl_blocages').insert({ bloque: uid }); if (error && error.code !== '23505') throw error;
      fil.posts = fil.posts.filter(x => x.user_id !== uid); toast(tr('Bloqué')); if (parts()[1] === 'u') location.hash = '#/salles'; else dessiner(); }
    catch (e) { toast(tr('Envoi impossible. Réessaie plus tard.')); }
  }

  /* ---------- Groupes de fans (13/12/2026, Jérémie : « des petits groupes sur le social, entre fans de Psyduck, de Gengar,
     de Neo Genesis… ») ----------
     Maquette validée : apercus/groupes-fans/. Base : outils/supabase/groupes.sql (sl_groupes, sl_groupe_membres, sl_posts.groupe_id).
     - puce « Groupes » du fil : mes groupes (ronds), groupes à rejoindre choisis d'après mes préférés, puis les publications de mes groupes ;
     - #/salles/g/<id> : la page d'un groupe (rejoindre, publier ici, ses publications) ;
     - tout compte avec un pseudo crée jusqu'à 3 groupes, tous publics ; le nom passe le contrôle automatique (moderation.js) ;
     - le créateur sort une publication hors sujet de son groupe ; un groupe se signale (masqué au 3e signalement).
     Les suggestions sont calculées sur l'appareil (préférés, illustrateurs suivis, sets de la collection) : rien n'est envoyé. */
  const GR = { mes: null, tous: null, charge: false, err: '' };
  // Sous l'auteur d'une publication : le groupe où elle a été publiée (pas sur la page de ce groupe)
  const grTag = p => p.groupe_id && p.groupe_nom && !(parts()[1] === 'g' && +parts()[2] === p.groupe_id) ? `<a class="so-grp-tag" href="#/salles/g/${+p.groupe_id}">${GR_ICO}<span data-noi18n>${esc(p.groupe_nom)}</span></a>` : '';
  const GR_ICO = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="9" r="3.2"/><circle cx="16.5" cy="10" r="2.6"/><path d="M3.5 19c.6-3 3-4.6 5.5-4.6s4.9 1.6 5.5 4.6M14.6 15c2.6-.4 5 .9 5.9 4"/></svg>';
  const INFO_ICO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5" stroke-linecap="round"/></svg>';
  const SUJETS = () => [['pokemon', PKM ? 'Un Pokémon' : 'Un personnage'], ['set', 'Un set'], ['illustrateur', 'Un illustrateur'], ['autre', 'Autre']];
  const sujetNom = s => tr(({ pokemon: PKM ? 'Pokémon' : 'Personnage', set: 'Set', illustrateur: 'Illustrateur', autre: 'Groupe' })[s] || 'Groupe');
  const grImg = g => g && AV_OK(g.image) ? { i: g.image, x: 50, y: 24, z: 2.6 } : null;
  const grRond = (g, cl = '') => { const a = grImg(g); return a ? `<span class="so-av so-av-img ${cl}" style="${esc(avStyle(a))}" aria-hidden="true"></span>` : `<span class="so-av ${cl}" style="background:${couleur(String(g.id))}" aria-hidden="true">${initiale(g.nom)}</span>`; };
  const grMembres = n => F(n > 1 ? '{0} membres' : '{0} membre', n || 0);
  const grTrouve = id => ((cache.get('g' + id) || {}).g) || (GR.mes || []).concat(GR.tous || []).find(g => g.id === +id);
  async function chargerGroupes(force) {
    const qui = me ? me.id : '';
    if (GR.charge || (!force && GR.tous && GR.qui === qui && Date.now() - GR.t < 60e3)) return;
    GR.charge = true; GR.qui = qui;
    try {
      const c = await client();
      const [t, m] = await Promise.all([c.rpc('sl_groupes_liste', { mes: false }), me ? c.rpc('sl_groupes_liste', { mes: true }) : { data: [] }]);
      if (t.error) throw t.error;
      GR.tous = t.data || []; GR.mes = m.error ? [] : m.data || []; GR.err = ''; GR.t = Date.now();
    } catch (e) { GR.err = tr('Les groupes ne se sont pas chargés. Vérifie ta connexion.'); GR.tous = GR.tous || []; GR.mes = GR.mes || []; }
    GR.charge = false; if (isHere()) dessiner();
  }
  // Pourquoi ce groupe pour moi : un de mes Pokémon préférés, un illustrateur que je suis, un set de ma collection
  function grPourquoi(g) {
    try {
      if (g.sujet === 'pokemon' && g.cle) { const f = load('favs', {}) || {}; if (tab(f[g.jeu || 'pkm']).some(x => x && x.t === 'dex' && 'd' + x.v === g.cle)) return tr('Dans tes préférés'); }
      if (g.sujet === 'illustrateur' && g.cle && typeof illKey === 'function') { if ((load('follows', []) || []).some(x => typeof x === 'string' && illKey(x) === illKey(g.cle))) return tr('Illustrateur que tu suis'); }
      if (g.sujet === 'set' && g.cle) { let n = 0; collection.forEach(it => { const c = BYKEY.get(it.key); if (c && c.set && c.set.id === g.cle) n++; }); if (n) return F(n > 1 ? 'Tu as {0} cartes de ce set' : 'Tu as {0} carte de ce set', n); }
    } catch (e) { /* sans raison, le groupe garde sa place */ }
    return '';
  }
  function grSuggestions() {
    return (GR.tous || []).filter(g => !g.membre).map(g => ({ g, r: grPourquoi(g) }))
      .sort((a, b) => (!!b.r - !!a.r) || ((b.g.jeu === GAME) - (a.g.jeu === GAME)) || (b.g.membres - a.g.membres));
  }
  const grLigne = ({ g, r }) => `<div class="so-gr"><a class="so-gr-l" href="#/salles/g/${g.id}">${grRond(g)}<span class="so-gr-t"><b data-noi18n>${esc(g.nom)}</b><span class="small">${r ? `<i class="so-gr-pq">♥</i> ${esc(r)} · ` : ''}${grMembres(g.membres)}</span></span></a><button class="btn small" data-so="grjoin" data-id="${g.id}">${tr('Rejoindre')}</button></div>`;
  function blocGroupes() {
    if (GR.qui !== (me ? me.id : '') && !GR.charge) setTimeout(chargerGroupes, 0); // le compte est arrivé après la lecture
    if (!GR.tous) return `<div class="so-vide small">${tr('Chargement…')}</div>`;
    const mes = GR.mes || [], sug = grSuggestions().slice(0, 4);
    const ronds = `<div class="so-sec-h so-gr-h"><h2>${tr('Tes groupes')}</h2></div><div class="so-grs">${mes.map(g => `<a class="so-grs-i" href="#/salles/g/${g.id}">${grRond(g, g.semaine ? 'nv' : '')}<span data-noi18n>${esc(g.nom)}</span></a>`).join('')}<button class="so-grs-i" data-so="grcreer"><span class="so-grs-plus" aria-hidden="true">+</span><span>${tr('Créer un groupe')}</span></button></div>`;
    // Aucun groupe encore (lancement) : inviter à créer le premier
    if (!GR.tous.length && !mes.length) return `${GR.err ? `<div class="so-vide"><p>${esc(GR.err)}</p><button class="btn" data-so="grrecharger">${tr('Réessayer')}</button></div>` : ''}<div class="so-blk so-gr-vide"><b>${tr('Aucun groupe pour l’instant')}</b><div class="row" style="gap:12px"><span class="small grow">${tr('Crée le premier : les fans d’un Pokémon, d’un set ou d’un illustrateur.')}</span><button class="btn primary so-grf-ok" data-so="grcreer">${tr('Créer un groupe')}</button></div></div>`;
    const rej = sug.length ? `<div class="so-sec-h so-gr-h"><h2>${tr('À rejoindre')}</h2><button class="linkbtn" data-so="grchercher">${tr('Chercher')}</button></div><div class="so-grl">${sug.map(grLigne).join('')}</div>` : '';
    return ronds + rej + (mes.length ? `<div class="so-sec-h so-gr-h"><h2>${tr('Dans tes groupes')}</h2></div>` : '');
  }
  // Chercher un groupe par son nom (dans la base, pas seulement les 60 plus suivis)
  function chercherGroupes() {
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${tr('Chercher un groupe')}</b>
      <input class="fld" type="search" name="q" placeholder="${tr('Nom du groupe')}" autocomplete="off">
      <div class="so-grl so-gr-res"></div><button class="btn" value="cancel">${tr('Fermer')}</button></form>`;
    document.body.appendChild(d);
    const res = d.querySelector('.so-gr-res'), liste = l => l.length ? l.map(g => grLigne({ g, r: grPourquoi(g) })).join('') : `<p class="small" style="margin:0">${tr('Aucun groupe trouvé. Crée-le !')}</p>`;
    res.innerHTML = liste(grSuggestions().map(x => x.g).slice(0, 20));
    let t = 0;
    d.querySelector('[name=q]').addEventListener('input', e => { clearTimeout(t); t = setTimeout(async () => {
      const q = e.target.value.trim(); if (q.length < 2) { res.innerHTML = liste(grSuggestions().map(x => x.g).slice(0, 20)); return; }
      try { const c = await client(); const { data, error } = await c.rpc('sl_groupes_liste', { mes: false, q }); if (error) throw error; res.innerHTML = liste((data || []).filter(g => !g.membre)); }
      catch (er) { res.innerHTML = `<p class="small" style="margin:0">${tr('Recherche impossible. Réessaie plus tard.')}</p>`; } }, 300); });
    d.addEventListener('click', e => { if (e.target.closest('a')) d.close(); });
    d.addEventListener('close', () => d.remove());
    d.showModal();
  }
  // La page d'un groupe
  async function chargerGroupe(id, plus) {
    const k = 'g' + id, x0 = cache.get(k);
    if (x0 && x0.charge) return;
    if (plus && x0 && x0.fin) return;
    const x = plus && x0 ? x0 : { posts: [], fin: false };
    x.charge = true; if (!plus) cache.set(k, x); dessiner();
    try {
      const c = await client();
      const avant = plus && x.posts.length ? x.posts[x.posts.length - 1].id : null;
      const [g, l] = await Promise.all([plus && x.g ? { data: [x.g] } : c.rpc('sl_groupes_liste', { mes: false, un: +id }), page('pour', avant, null, null, +id)]);
      if (g.error) throw g.error;
      x.g = (g.data || [])[0] || null; x.posts.push(...l); x.fin = l.length < 20; x.err = '';
    } catch (e) { x.err = tr('Le groupe ne s’est pas chargé. Vérifie ta connexion.'); }
    x.charge = false; cache.set(k, x); dessiner();
  }
  function ecranGroupe(id) {
    const x = cache.get('g' + id), g = x && x.g;
    const tete = `<div class="top">${backBtn()}<h1 class="title grow">${tr('Groupe')}</h1>${g ? `<button class="iconbtn so-top-d" data-so="grplus" data-id="${g.id}" aria-label="${tr('Plus')}">⋯</button>` : ''}</div>`;
    if (!x || (x.charge && !g)) return `<div class="so">${tete}<div class="so-vide small">${tr('Chargement…')}</div></div>${tabs('salles')}`;
    if (!g) return `<div class="so">${tete}<div class="so-vide"><p>${esc(x.err || tr('Ce groupe n’existe plus ou n’est pas visible.'))}</p><a class="btn small primary" href="#/salles">${tr('Voir les groupes')}</a></div></div>${tabs('salles')}`;
    const stat = (n, l) => `<span class="so-hero-st"><b>${n}</b><span>${l}</span></span>`;
    const sous = sujetNom(g.sujet) + (g.createur_pseudo ? ' · ' + F('créé par {0}', esc(g.createur_pseudo)) : '');
    const acts = g.membre ? `<div class="so-hero-acts"><button class="so-hero-suivre on" data-so="grquitter" data-id="${g.id}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>${tr('Membre')}</button><button class="so-hero-suivre so-hero-ecrire" data-so="grpublier" data-id="${g.id}">+ ${tr('Publier ici')}</button></div>`
      : `<div class="so-hero-acts"><button class="so-hero-suivre so-hero-ecrire" data-so="grjoin" data-id="${g.id}">${tr('Rejoindre le groupe')}</button></div>`;
    const hero = `<div class="so-hero so-gr-hero" data-neb="${esc('g' + g.id + '|' + (g.image || ''))}"><div class="aa-bg" aria-hidden="true"></div><div class="so-hero-in"><span class="so-hero-av">${grRond(g, 'xl')}</span><div class="so-hero-id"><b class="so-hero-nom" data-noi18n>${esc(g.nom)}</b><span class="so-hero-rang">${sous}</span></div></div>
      ${g.texte ? `<p class="so-gr-desc" data-noi18n>${esc(g.texte)}</p>` : ''}${acts}
      <div class="so-hero-sts">${stat(g.membres, g.membres > 1 ? tr('membres') : tr('membre'))}${stat(g.publications, g.publications > 1 ? tr('publications') : tr('publication'))}${stat(g.semaine, tr('cette semaine'))}</div></div>`;
    const regle = `<div class="so-gr-regle">${INFO_ICO}<span>${tr('Pas de vente ni d’échange dans les groupes. Pour acheter : eBay ou Cardmarket.')}</span></div>`;
    const pubs = x.posts.map(p => carteSure(p)).join('');
    const vide = `<div class="so-vide"><p>${g.membre ? tr('Rien de publié pour l’instant. Montre la première carte !') : tr('Rien de publié pour l’instant.')}</p>${g.membre ? `<button class="btn primary" data-so="grpublier" data-id="${g.id}">+ ${tr('Publier ici')}</button>` : ''}</div>`;
    const plusB = x.fin || !x.posts.length ? '' : `<button class="btn so-plus-btn" data-so="grencore" data-id="${g.id}">${bi(x.charge, tr('Voir plus'), tr('Chargement…'))}</button>`;
    return `<div class="so">${tete}<div class="so-feed">${hero}${regle}${pubs || (x.charge ? `<div class="so-vide small">${tr('Chargement…')}</div>` : vide)}${plusB}</div></div>${tabs('salles')}`;
  }
  // Une carte pour l'image du groupe (et pour l'image de profil) : sa collection, ou la recherche
  function choisirCarte(titre, choisi, extra) {
    const d = document.createElement('dialog'); d.className = 'sheet';
    const mine = typeof vtItems === 'function' ? vtItems().slice(0, 24).map(x => ({ c: x.c, it: x.it })) : [];
    const grille = l => (l = l.map(x => ({ ...x, u: avCarteUrl(x.c) })).filter(x => AV_OK(x.u))).length ? l.map(x => `<button type="button" class="so-moi-carte" data-k="${esc(x.c.key)}" data-img="${esc(x.u)}" aria-label="${esc(cardName(x.c))}">${cimg(x.c, x.it ? { it: x.it } : {})}</button>`).join('') : '';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(titre)}</b>
      <input class="fld" type="search" name="q" placeholder="${tr('Chercher une carte')}" autocomplete="off">
      <div class="so-av-grille">${grille(mine) || `<p class="small" style="margin:0">${tr('Cherche une carte par son nom.')}</p>`}</div>
      <div class="btns">${extra ? `<button class="btn" value="extra">${esc(extra.label)}</button>` : ''}<button class="btn" value="cancel">${tr('Annuler')}</button></div></form>`;
    document.body.appendChild(d);
    const g = d.querySelector('.so-av-grille'); let t = 0;
    d.querySelector('[name=q]').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => {
      const q = e.target.value.trim(); if (q.length < 2) { g.innerHTML = grille(mine); return; }
      const r = (searchCards(new URLSearchParams({ q })) || []).slice(0, 60).map(c => ({ c }));
      g.innerHTML = grille(r) || `<p class="small" style="margin:0">${tr('Aucune carte trouvée.')}</p>`; }, 250); });
    g.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const c = BYKEY.get(b.dataset.k), u = b.dataset.img;
      if (!AV_OK(u)) { toast(tr('Image indisponible pour cette carte.')); return; } d.close('carte'); choisi(c, u); });
    d.addEventListener('close', () => { const v = d.returnValue; d.remove(); if (v === 'extra' && extra) extra.fait(); });
    d.showModal();
  }
  // Créer (ou modifier) un groupe : autour de quoi, la carte qui donne son image, le nom, quelques mots
  function feuilleGroupe(g0) {
    const edit = !!g0;
    let sujet = edit ? g0.sujet : 'pokemon', carte = null, image = edit ? g0.image : '', cle = edit ? g0.cle : null, touche = edit, envoi = false;
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in so-grf" method="dialog"><div class="row"><b class="grow" style="font-size:var(--t-l)">${edit ? tr('Modifier le groupe') : tr('Créer un groupe')}</b><button class="iconbtn" value="cancel" formnovalidate aria-label="${tr('Fermer')}">✕</button></div>
      <div class="so-grf-f"><span class="so-grf-l">${tr('C’est autour de quoi ?')}</span><div class="so-grf-seg" role="radiogroup" aria-label="${tr('C’est autour de quoi ?')}">${SUJETS().map(([k, l]) => `<button type="button" class="chip${k === sujet ? ' on' : ''}" role="radio" data-sj="${k}" aria-checked="${k === sujet}"${edit ? ' disabled' : ''}>${tr(l)}</button>`).join('')}</div></div>
      <div class="so-grf-f"><span class="so-grf-l so-grf-cl"></span><button type="button" class="so-grf-carte" data-grcarte></button><span class="small so-grf-aide">${tr('Son image devient celle du groupe.')}</span></div>
      <label class="so-grf-f"><span class="so-grf-l">${tr('Nom du groupe')}</span><input class="fld" name="n" maxlength="40" autocomplete="off" required value="${esc(edit ? g0.nom : '')}"></label>
      <label class="so-grf-f"><span class="so-grf-l">${tr('Quelques mots')} <span class="small">(${tr('facultatif')})</span></span><textarea class="fld" name="t" rows="2" maxlength="300">${esc(edit ? g0.texte || '' : '')}</textarea></label>
      <div class="so-err small" role="alert"></div>
      <div class="row" style="gap:12px"><span class="small grow">${edit ? '' : tr('Ouvert à tous. Tu pourras retirer les publications hors sujet.')}</span><button class="btn primary so-grf-ok" value="ok">${edit ? tr('Enregistrer') : tr('Créer le groupe')}</button></div></form>`;
    document.body.appendChild(d);
    const nomI = d.querySelector('[name=n]'), err = m => { d.querySelector('.so-err').textContent = m; };
    const libCarte = () => ({ pokemon: PKM ? tr('Pokémon') : tr('Personnage'), set: tr('Une carte du set'), illustrateur: tr('Une carte de l’illustrateur'), autre: tr('Image du groupe') })[sujet];
    const majCarte = () => {
      d.querySelector('.so-grf-cl').textContent = libCarte();
      const b = d.querySelector('[data-grcarte]'), a = AV_OK(image) ? { i: image, x: 50, y: 24, z: 2.6 } : null;
      const nom = carte ? (sujet === 'set' ? setName(carte.set) : sujet === 'illustrateur' ? ill(carte) : sujet === 'pokemon' ? nomSujet(carte) : cardName(carte)) : (edit ? '' : '');
      b.innerHTML = a ? `<span class="so-av so-av-img" style="${esc(avStyle(a))}" aria-hidden="true"></span><span class="grow" data-noi18n>${esc(nom || tr('Carte choisie'))}</span><span class="small">${tr('Changer')}</span>` : `<span class="so-grs-plus" aria-hidden="true">+</span><span class="grow">${tr('Choisir une carte')}</span>`;
    };
    // la carte choisie donne l'image, la clé du sujet (n° du Pokémon, code du set, illustrateur) et un nom proposé
    const appliquer = () => {
      if (!carte) return;
      let propose = '';
      if (sujet === 'pokemon') { cle = PKM && carte.dex ? 'd' + carte.dex : String(cardName(carte, 'en') || '').toLowerCase().slice(0, 80); propose = F('Fans de {0}', nomSujet(carte)); }
      else if (sujet === 'set') { cle = carte.set && carte.set.id ? String(carte.set.id).slice(0, 80) : null; propose = carte.set ? setName(carte.set) : ''; }
      else if (sujet === 'illustrateur') { const n = ill(carte); cle = n ? String(n).slice(0, 80) : null; propose = n || ''; }
      else cle = null;
      if (!touche && propose) nomI.value = String(propose).slice(0, 40);
    };
    majCarte();
    nomI.addEventListener('input', () => { touche = true; });
    d.addEventListener('click', e => {
      const s = e.target.closest('[data-sj]'); if (s && !edit) { sujet = s.dataset.sj; d.querySelectorAll('[data-sj]').forEach(x => { const on = x === s; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); appliquer(); majCarte(); return; }
      if (e.target.closest('[data-grcarte]')) choisirCarte(libCarte(), (c, u) => { carte = c; image = u; appliquer(); majCarte(); err(''); });
    });
    d.querySelector('form').addEventListener('submit', async e => {
      if (!e.submitter || e.submitter.value !== 'ok') return;
      e.preventDefault(); if (envoi) return;
      const nom = nomI.value.trim().replace(/\s+/g, ' '), t = d.querySelector('[name=t]').value.trim();
      if (nom.length < 3) return err(tr('Le nom doit faire au moins 3 lettres.'));
      if (aCoord(nom) || aCoord(t)) return err(tr('Pas d’e-mail, de téléphone ni de lien, pour ta sécurité.'));
      if (!AV_OK(image)) return err(tr('Choisis une carte pour l’image du groupe.'));
      envoi = true; e.submitter.disabled = true; err('');
      try {
        const c = await client();
        const r = edit ? await c.from('sl_groupes').update({ nom, texte: t || null, image }).eq('id', g0.id).select('id').single()
          : await c.from('sl_groupes').insert({ nom, texte: t || null, sujet, cle: cle || null, image, jeu: GAME || null }).select('id').single();
        if (r.error) throw r.error;
        d.close(); GR.t = 0; cache.delete('g' + r.data.id); chargerGroupes(true);
        if (edit) { toast(tr('Enregistré')); chargerGroupe(r.data.id); }
        else { location.hash = '#/salles/g/' + r.data.id; setTimeout(() => toast(tr('Ton groupe est créé. Publie la première carte !')), 300); }
      } catch (er) {
        envoi = false; e.submitter.disabled = false;
        const m = String(er && (er.message || er.code) || '');
        err(er && er.code === '23505' ? tr('Ce nom est déjà pris. Choisis-en un autre.') : /trop de groupes/.test(m) ? tr('3 groupes au plus par compte.') : tr('Envoi impossible. Réessaie plus tard.'));
      }
    });
    d.addEventListener('close', () => d.remove());
    d.showModal();
  }
  async function rejoindre(id) {
    const g = grTrouve(id);
    try {
      const c = await client(); const { error } = await c.from('sl_groupe_membres').insert({ groupe_id: +id });
      if (error && error.code !== '23505') throw error;
      if (g) { g.membre = true; g.membres = (g.membres || 0) + 1; }
      GR.t = 0; chargerGroupes(true); fil.cle = ''; toast(g ? F('Tu as rejoint {0}', g.nom) : tr('C’est fait.')); dessiner();
    } catch (e) { toast(/trop de groupes/.test(e && e.message) ? tr('100 groupes au plus.') : tr('Envoi impossible. Réessaie plus tard.')); }
  }
  async function quitter(id) {
    const g = grTrouve(id); if (!g) return;
    if (me && g.createur === me.id) { toast(tr('Tu as créé ce groupe : tu peux le fermer depuis ⋯.')); return; }
    if (!confirm(F('Quitter {0} ?', g.nom))) return;
    try { const c = await client(); const { error } = await c.from('sl_groupe_membres').delete().eq('groupe_id', g.id).eq('user_id', me.id); if (error) throw error;
      g.membre = false; g.membres = Math.max(0, (g.membres || 1) - 1); GR.t = 0; chargerGroupes(true); fil.cle = ''; dessiner(); }
    catch (e) { toast(tr('Envoi impossible. Réessaie plus tard.')); }
  }
  function menuGroupe(id) {
    const g = grTrouve(id); if (!g) return;
    const moiC = me && g.createur === me.id;
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><button class="btn" value="part">${tr('Partager le groupe')}</button>${moiC ? `<button class="btn" value="modif">${tr('Modifier le groupe')}</button><button class="btn" value="fermer">${tr('Fermer le groupe')}</button>` : `${g.membre ? `<button class="btn" value="quit">${tr('Quitter le groupe')}</button>` : ''}<button class="btn" value="sig">${tr('Signaler le groupe')}</button>`}<button class="btn" value="cancel">${tr('Annuler')}</button></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', async () => {
      const v = d.returnValue; d.remove();
      if (v === 'part') { const url = 'https://callitcards.com/#/salles/g/' + g.id;
        try { if (navigator.share) { await navigator.share({ title: g.nom + ' · CallIt!', url }); return; } } catch (er) { return; }
        try { await navigator.clipboard.writeText(url); toast(tr('Lien copié')); } catch (er) { toast(F('Copie impossible')); } }
      else if (v === 'modif') feuilleGroupe(g);
      else if (v === 'quit') quitter(g.id);
      else if (v === 'sig') { if (await pret()) signaler('groupe', g.id); }
      else if (v === 'fermer' && confirm(tr('Fermer ce groupe ? Les publications restent sur le profil de leurs auteurs.'))) {
        try { const c = await client(); const { error } = await c.from('sl_groupes').delete().eq('id', g.id); if (error) throw error;
          cache.delete('g' + g.id); GR.t = 0; chargerGroupes(true); toast(tr('Groupe fermé')); location.hash = '#/salles'; }
        catch (er) { toast(tr('Envoi impossible. Réessaie plus tard.')); }
      }
    });
    d.showModal();
  }
  // Le créateur sort une publication hors sujet de son groupe (elle reste sur le profil de son auteur)
  async function retirerDuGroupe(p) {
    if (!confirm(tr('Retirer cette publication du groupe ? Elle reste sur le profil de son auteur.'))) return;
    try { const c = await client(); const { data, error } = await c.rpc('sl_groupe_retirer', { pid: p.id }); if (error || !data) throw error || new Error('refus');
      const x = cache.get('g' + p.groupe_id); if (x && x.posts) x.posts = x.posts.filter(y => y.id !== p.id); if (x && x.g) x.g.publications = Math.max(0, x.g.publications - 1);
      p.groupe_id = null; p.groupe_nom = null; toast(tr('Retirée du groupe')); dessiner(); }
    catch (e) { toast(tr('Envoi impossible. Réessaie plus tard.')); }
  }

  /* ---------- Gestes ---------- */
  const occupe = new Set();
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-so]'); if (!b) return;
    const k = b.dataset.so, id = b.dataset.id;
    if (k === 'envie') { if (typeof toggleWish === 'function') { toggleWish(b.dataset.k); dessiner(); } return; }
    if (k === 'repondre' || k === 'repondre-x') { const f = document.querySelector('[data-so-form="com"]'); if (!f) return; const z = f.querySelector('.so-rep-a');
      if (k === 'repondre') { f.dataset.rep = b.dataset.c; z.querySelector('span').textContent = F('Réponse à {0}', b.dataset.n || '?'); z.hidden = false; const i = f.querySelector('[name=t]'); i.placeholder = tr('Ta réponse…'); i.focus(); f.scrollIntoView({ block: 'nearest' }); }
      else { delete f.dataset.rep; z.hidden = true; f.querySelector('[name=t]').placeholder = tr('Écrire un commentaire…'); } return; }
    if (k === 'tricom') { triCom = b.dataset.v === 'recent' ? 'recent' : 'aime'; try { localStorage.setItem('callit.v1.slTriCom', triCom); } catch (e) {} dessiner(); return; }
    if (['vote', 'envoyer', 'voir', 'aime', 'suivre'].includes(k)) { const art = b.closest('[data-pid]'); if (art) mixGeste(art.dataset.pid); }
    if (k === 'choix') {
      const o = Object.assign({}, br(id)), t = b.dataset.t, v = +b.dataset.v; o[t] = o[t] === v && t === 'n' ? undefined : v; BR.set(String(id), o);
      const p = trouve(id); if (p) { const art = b.closest('[data-pid]'); if (art && art.querySelector('.so-q')) { const vieux = art.querySelectorAll('.so-q, .so-vote, .so-seg, .so-notes-e, .so-env, .so-hint, .so-par'); const tmp = document.createElement('div'); tmp.innerHTML = blocQuestion(p); vieux[0].before(...tmp.childNodes); vieux.forEach(x => x.remove()); } else dessiner(); }
      return;
    }
    if (k === 'onglet') { if (V.onglet === 'grader' && b.dataset.k !== 'grader') mixDepart(); V.onglet = b.dataset.k; saveV();
      // la pastille passe tout de suite sur l'onglet choisi (elle glisse : onglets.js), le contenu suit dès qu'il est lu
      b.parentElement.querySelectorAll('[data-so="onglet"]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x._src = x.outerHTML; });
      chargerFil(false); return; }
    if (k === 'preffmt') { const c = prefCfg(); save('prefs', { ids: c.ids, fmt: b.dataset.f }); dessiner(); return; }
    if (k === 'ranger') { rangerPrefs(); return; }
    if (k === 'avatar') { if (me && await pret()) choisirAvatar(); return; }
    if (k === 'vend') { if (me && await pret()) feuilleVend(); return; }
    if (k === 'allervoter' || k === 'allersuivre') { V.onglet = k === 'allervoter' && !FIL_SEUL ? 'grader' : 'pour'; saveV(); chargerFil(false); scrollTo(0, 0); return; }
    if (k === 'sallepub') { location.hash = '#/salle?publier=1'; return; }
    if (k === 'pubcarte') { const c = BYKEY.get(b.dataset.k); if (await pret({ k: 'publier' })) feuillePublier({ kind: 'carte', jeu: GAME, nom: c ? cardName(c) : '' }, []); return; }
    if (k === 'monpseudo' && V.onglet === 'moi' && !parts()[1]) { if (me && await pret()) dessiner(); else if (!me) pret({ k: 'publier' }); return; }
    if (k === 'monpseudo') { if (me && await pret()) chargerProfil(me.id); return; }
    if (k === 'recharger') { fil.cle = ''; chargerFil(false); return; }
    if (k === 'encore') { chargerFil(true); return; }
    if (k === 'voir') { voir(id); return; }
    // Partager un post (06/12/2026, Jérémie : « pouvoir partager les éléments ») : son lien, ouvert dans le Social
    if (k === 'partager') { const url = 'https://callitcards.com/#/salles/p/' + encodeURIComponent(id);
      try { if (navigator.share) { await navigator.share({ title: 'CallIt!', url }); return; } } catch (er) { return; }
      try { await navigator.clipboard.writeText(url); toast(tr('Lien copié')); } catch (er) { toast(F('Copie impossible')); } return; }
    if (k === 'plus') { menuPost(id); return; }
    if (k === 'plusu') { const uid = b.dataset.u, x = cache.get('u' + uid) || { pseudo: b.dataset.n }; const d = document.createElement('dialog'); d.className = 'sheet';
      d.innerHTML = `<form class="sheet-in" method="dialog"><button class="btn" value="sig">${tr('Signaler ce profil')}</button><button class="btn" value="bloq">${F('Bloquer {0}', esc(x.pseudo || ''))}</button><button class="btn" value="cancel">${tr('Annuler')}</button></form>`;
      document.body.appendChild(d); d.addEventListener('close', async () => { const v = d.returnValue; d.remove(); if (v === 'sig' && await pret()) signaler('profil', uid); else if (v === 'bloq') bloquer(uid, x.pseudo); }); d.showModal(); return; }
    if (k === 'gouts') { save('goutsCaches', b.dataset.v !== '1'); const x = me && cache.get('u' + me.id); if (x) publierGouts(); dessiner(); return; }
    if (k === 'msgcarte') { choisirCarteMsg(b.dataset.u); return; }
    if (k === 'msgplus') { const d = document.createElement('dialog'); d.className = 'sheet';
      d.innerHTML = `<form class="sheet-in" method="dialog"><button class="btn" value="sig">${tr('Signaler ce message')}</button><button class="btn" value="cancel">${tr('Annuler')}</button></form>`;
      document.body.appendChild(d); d.addEventListener('close', () => { const v = d.returnValue; d.remove(); if (v === 'sig') signaler('message', id); }); d.showModal(); return; }
    // Groupes de fans (13/12/2026)
    if (k === 'grcreer') { if (await pret({ k: 'grcreer' })) feuilleGroupe(); return; }
    if (k === 'grchercher') { chercherGroupes(); return; }
    if (k === 'grplus') { menuGroupe(id); return; }
    if (k === 'grencore') { chargerGroupe(id, true); return; }
    if (k === 'grrecharger') { GR.t = 0; chargerGroupes(true); return; }
    if (k === 'grjoin') { if (await pret({ k: 'grjoin', id })) { b.disabled = true; await rejoindre(id); } return; }
    if (k === 'grquitter') { if (me) quitter(id); return; }
    if (k === 'grpublier') { if (await pret({ k: 'publier' })) choisirPublier(+id); return; }
    if (k === 'accueilvu') { save('slAccueilVu', true); dessiner(); return; }
    if (k === 'publier') { if (await pret({ k })) choisirPublier(); return; }
    if (k === 'signaler') { if (await pret()) signaler(b.dataset.t, b.dataset.c); return; }
    if (k === 'envoyee' || k === 'recue') { feuilleGrade(id, k); return; }
    if (k === 'photoerreur') { photoErreur(+b.dataset.e, b.dataset.j); return; }
    if (occupe.has(k + id + b.dataset.u)) return;
    if (!(await pret({ k, id, u: b.dataset.u, oui: b.dataset.oui, p: b.dataset.p }))) return;
    occupe.add(k + id + b.dataset.u);
    try {
      const c = await client();
      if (k === 'aime') {
        const p = trouve(id); if (!p) return;
        const avant = p.j_aime; p.j_aime = !avant; p.aime += avant ? -1 : 1; dessiner(); // tout de suite à l'écran
        const r = avant ? await c.from('sl_aime').delete().eq('post_id', p.id).eq('user_id', me.id) : await c.from('sl_aime').insert({ post_id: p.id });
        if (r.error && r.error.code !== '23505') { p.j_aime = avant; p.aime += avant ? 1 : -1; dessiner(); toast(tr('Envoi impossible. Réessaie plus tard.')); }
      } else if (k === 'aimecom') {
        const x = cache.get('p' + b.dataset.p), cm = x && (x.coms || []).find(y => String(y.id) === String(id)); if (!cm) return;
        const avant = cm.j_aime; cm.j_aime = !avant; cm.aime += avant ? -1 : 1; dessiner();
        const r = avant ? await c.from('sl_aime_com').delete().eq('com_id', cm.id).eq('user_id', me.id) : await c.from('sl_aime_com').insert({ com_id: cm.id });
        if (r.error && r.error.code !== '23505') { cm.j_aime = avant; cm.aime += avant ? 1 : -1; dessiner(); toast(tr('Envoi impossible. Réessaie plus tard.')); }
      } else if (k === 'vote') {
        await voter(id, b.dataset.oui === '1', null);
      } else if (k === 'envoyer') {
        const p = trouve(id), o = br(id), q = p ? qDe(p) : '';
        let ok = false;
        if (q === 'grader' && o.oui != null) ok = await voter(id, o.oui === 1, o.n == null ? null : o.n);
        else if (q === 'prix' && o.oui != null) ok = await voter(id, o.oui === 1, null, true);
        else if (q === 'etat' && o.n != null) ok = await voter(id, null, o.n);
        if (ok) BR.delete(String(id));
      } else if (k === 'suivre' || k === 'nesuisplus') {
        const uid = b.dataset.u;
        const r = k === 'suivre' ? await c.from('sl_abonnements').insert({ suivi: uid }) : await c.from('sl_abonnements').delete().eq('suiveur', me.id).eq('suivi', uid);
        if (r.error && r.error.code !== '23505') throw r.error;
        fil.posts.forEach(p => { if (p.user_id === uid) p.suivi = k === 'suivre'; });
        const x = cache.get('u' + uid); if (x && x.pseudo) { x.suivi = k === 'suivre'; x.nb += k === 'suivre' ? 1 : -1; }
        dessiner();
      } else if (k === 'suppcom') {
        const { error } = await c.from('sl_commentaires').delete().eq('id', b.dataset.c); if (error) throw error;
        const [, , pid] = parts(); rafraichir(pid);
      } else if (k === 'bqmod') {
        let pos = {};
        if (b.dataset.a === '1') { // centre de la ville, pour En voyage (Nominatim, comme En voyage)
          const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fr&q=' + encodeURIComponent(b.dataset.v)).then(r => r.json());
          if (!r || !r[0]) { toast(tr('Ville introuvable.')); return; }
          pos = { p_lat: +r[0].lat, p_lon: +r[0].lon };
        }
        const { error } = await c.rpc('sl_boutique_verifier', Object.assign({ uid: id, ok: b.dataset.a === '1' }, pos)); if (error) throw error;
        cache.delete('u' + id); toast(tr('C’est fait.')); chargerModeration();
      } else if (k === 'epmod') {
        const { error } = await c.rpc('ep_moderer', { pid: +id, action: b.dataset.a }); if (error) throw error;
        toast(tr('C’est fait.')); chargerModeration();
      } else if (k === 'moderer') {
        const { error } = await c.rpc('sl_moderer', { c: b.dataset.t, cid: b.dataset.c, action: b.dataset.a }); if (error) throw error;
        toast(tr('C’est fait.')); chargerModeration();
      }
    } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard.')); }
    finally { occupe.delete(k + id + b.dataset.u); }
  });
  document.addEventListener('change', e => { const s = e.target.closest && e.target.closest('[data-so="jeu"]'); if (!s) return; V.jeu = s.value; saveV(); chargerFil(false); });
  document.addEventListener('submit', async e => {
    const f = e.target.closest && e.target.closest('[data-so-form="com"]'); if (!f) return;
    e.preventDefault();
    const inp = f.querySelector('[name=t]'), t = inp.value.trim(); if (!t) return;
    if (aCoord(t)) { toast(tr('Pas d’e-mail, de téléphone ni de lien, pour ta sécurité.')); return; }
    if (!(await pret())) return;
    inp.disabled = true;
    try { const c = await client(); const { error } = await c.from('sl_commentaires').insert(Object.assign({ post_id: +f.dataset.id, texte: t }, f.dataset.rep ? { reponse_a: +f.dataset.rep } : {}));
      if (error) throw error; rafraichir(f.dataset.id); }
    catch (er) { inp.disabled = false; toast(/trop de commentaires/.test(er && er.message) ? tr('Trop de commentaires d’un coup, réessaie dans un moment.') : tr('Envoi impossible. Réessaie plus tard.')); }
  });

  /* ---------- Branchement dans l'appli ---------- */
  // Carte « Mon profil » du menu ☰ (05/12/2026) : pseudo et rond de l'image de profil du compte connecté (lus si besoin)
  const moiMenu = () => { if (!me) return null; if (profil === undefined) lireProfil().then(() => { if (window.CallItMenuMaj) CallItMenuMaj(); }); if (!AV.has(me.id)) { const id = me.id; AV.set(id, null);
      client().then(c => c.from('sl_profils').select('av_img,av_x,av_y,av_z').eq('user_id', id).maybeSingle()).then(({ data: r }) => { if (r && AV_OK(r.av_img)) { AV.set(id, { i: r.av_img, x: r.av_x, y: r.av_y, z: r.av_z }); if (window.CallItMenuMaj) CallItMenuMaj(); } }).catch(() => {}); }
    const ps = profil && profil.pseudo; return { pseudo: ps || '', av: av(me.id, ps || '?', 'g') }; };
  /* ---------- Accueil : la dernière carte « À grader ? » (05/12/2026, Jérémie : « faire voter les gens et les inciter à créer
     un compte ») : sous les tuiles, une carte à la fois, Oui / Non. Sans compte, le vote ouvre « Rejoins les Graders » et part
     tout seul après la connexion. Rien ne s'affiche s'il n'y a pas de carte à voter. Relu toutes les 5 minutes au plus. ---------- */
  const ACC = { t: 0, l: undefined, charge: false, vu: {} };
  async function accueilCharger() {
    ACC.charge = true; ACC.t = Date.now();
    try {
      const l = await page('grader', null);
      ACC.l = l.filter(p => qDe(p) === 'grader' && p.a_grader && !p.mon_vote && !(me && p.user_id === me.id) && photosDe(p).length).slice(0, 3);
      ACC.vu = {};
    } catch (e) { ACC.l = []; }
    ACC.charge = false;
    const el = document.getElementById('hsoc'); if (el) el.outerHTML = accueil();
  }
  // Une carte sur téléphone, jusqu'à trois côte à côte sur ordinateur
  function accueilCarte(p) {
    const ph = photosDe(p)[0], n = p.oui + p.non, nom = p.carte ? [p.carte.nom, p.carte.info].filter(Boolean).join(' · ') : '', v = ACC.vu[p.id];
    const bas = v ? `<div class="hsoc-fin"><span class="small"><b>${tr('Merci pour ton vote !')}</b> ${F('{0} % oui', Math.round(100 * v.o / v.n))}</span><a class="btn small" href="#/salles">${tr('Carte suivante')}</a></div>`
      : `<div class="hsoc-v"><button class="btn small primary" data-hsoc="1" data-id="${p.id}">${ICO.oui} ${tr('Oui')}</button><button class="btn small" data-hsoc="0" data-id="${p.id}">${ICO.non} ${tr('Non')}</button><span class="small">${n ? F(n > 1 ? '{0} votes' : '{0} vote', n) : tr('Personne n’a voté : à toi de lancer le vote')}</span></div>`;
    return `<div class="hsoc-c"><a class="hsoc-ph" href="#/salles/p/${p.id}" aria-label="${tr('Voir la carte')}"><img src="${ph.u}" alt="" loading="lazy"></a>
<div class="hsoc-tx"><b class="hsoc-q">${tr('À grader ?')}</b><span class="hsoc-who" data-noi18n><b>${esc(nom || p.pseudo)}</b><span class="small">${nom ? esc(p.pseudo) + ', ' : ''}${quand(p.cree)}</span></span>${bas}</div></div>`;
  }
  function accueil() {
    if (!ACC.charge && (ACC.l === undefined || (!Object.keys(ACC.vu).length && Date.now() - ACC.t > 3e5))) setTimeout(accueilCharger, 0);
    if (!ACC.l || !ACC.l.length) return '<div id="hsoc"></div>';
    return `<section id="hsoc" class="hsoc-w" aria-label="Graders"><div class="tc-h"><h2 class="h2 hsoc-t">Graders${typeof CTR_TRIB === 'string' ? `<span class="hsoc-pi" aria-hidden="true">${CTR_TRIB}</span>` : ''}</h2><a class="tc-x" href="#/salles">${tr('Voir le fil')}</a></div><div class="hsoc hsoc-g">${ACC.l.map(accueilCarte).join('')}</div></section>`;
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-hsoc]'); if (!b || !ACC.l) return;
    const p = ACC.l.find(x => String(x.id) === b.dataset.id), oui = b.dataset.hsoc === '1'; if (!p) return;
    if (!(await pret({ k: 'vote', id: p.id, oui: oui ? '1' : '0' }))) return;
    b.disabled = true;
    if (await voter(p.id, oui, null, true)) { ACC.vu[p.id] = { n: p.oui + p.non + 1, o: p.oui + (oui ? 1 : 0) }; const el = document.getElementById('hsoc'); if (el) el.outerHTML = accueil(); }
    else b.disabled = false;
  });

  window.CallItSalles = { depuisAnalyse, pret, envoyerPhoto, redessiner, client, PHOTO_URL, moiMenu, accueil, ecrireVend, aCoord, vend: () => profil ? profil.vend : undefined };
  // social.js arrive après le premier dessin de l'accueil : on y ajoute le bloc
  if (/^#?\/?$/.test(location.hash) && !document.getElementById('hsoc')) { const t = document.querySelector('.home-head .pad'); if (t) t.insertAdjacentHTML('beforeend', accueil()); }
  let derniere = '';
  const retours = new Map(); // { h, y, t } : on part du Social vers une fiche, un profil ou un post (retour au même endroit)
  document.addEventListener('click', e => { const l = e.target.closest && e.target.closest('.so-carte-l, a[href^="#/salles/u/"], a[href^="#/salles/p/"], a[href^="#/carte/"]'); if (l && isHere()) retours.set(location.hash, { h: location.hash, y: scrollY, t: Date.now() }); }, true);
  const baseRender = render;
  render = function (keepFocus) {
    if (isHere()) {
      document.title = tr('Social') + ' · CallIt!';
      const h = location.hash;
      // « Mon profil » : redessiné à chaque fois, pour suivre la connexion (le compte peut arriver après l'ouverture)
      if (parts()[1] === 'moi') { derniere = h; dessiner(); return; }
      // Retour depuis la fiche d'une carte (Jérémie, 05/12/2026 : « pouvoir faire retour ») : même fil, même endroit, sans recharger
      const rf = h !== derniere ? retours.get(h) : null; if (rf) retours.delete(h);
      if (h !== derniere && rf && rf.h === h && Date.now() - rf.t < 30 * 60e3 && (fil.posts.length || parts()[1])) { derniere = h; dessiner(); const go = () => scrollTo(0, rf.y); go(); requestAnimationFrame(go); setTimeout(go, 120); return; }
      if (h !== derniere) { derniere = h; if (me && profil === undefined) lireProfil(); charger(); if (!parts()[1]) rappel(); }
      if (me) setTimeout(reprendre, 600);
      else dessiner();
      return;
    }
    if (derniere) mixDepart();
    derniere = '';
    baseRender(keepFocus);
  };
  if (isHere()) render();
})();
