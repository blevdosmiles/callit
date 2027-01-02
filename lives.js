/* CallIt! · Lives annoncés par les vendeurs (14/12/2026, maquette du 06/12 : /mnt/project-files/apercus/live-vendeurs/)
   eBay Live, Whatnot et TikTok n'ont pas d'accès public à leurs lives (et leur lecture automatique est interdite) : c'est
   le vendeur qui annonce son live sur CallIt! et liste les cartes qu'il passera. Chaque membre qui a une de ces cartes dans
   ses envies reçoit « Ta carte passe en live » sur son téléphone, puis un rappel au début (cloudflare/lives.js).
   Écrans :
   - #/lives : les lives à venir du jeu choisi (ceux qui ont tes envies sont marqués), tes lives, « Annoncer mon live ».
     Dans le menu ☰, rubrique « Acheter », juste sous « Mode Live ».
   - #/lives/<id> : la fiche d'un live (ta carte, sa cote et ton prix max, « Me prévenir au début », ouvrir le live, signaler).
   - #/lives/annoncer (?id= pour modifier) : le formulaire du vendeur. Réservé à CallIt! Pro (décision du 14/12, pas de paiement
     par live). Aucun paiement n'existe encore : aujourd'hui Pro = testeurs du test fermé et admins (outils/supabase/lives.sql).
   Pas de messagerie ni d'échange entre membres (règle du 30/11). Jamais d'e-mail pour ces alertes.
   Réutilise les fonctions de app/ (render, parseHash, cimg, cardName, setName, numLabel, price, eurC,
   money, wished, supa, me, toast, ask, backBtn, tabs, videRiche, icon…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const PLATEFORMES = [['ebay', 'eBay Live'], ['whatnot', 'Whatnot'], ['tiktok', 'TikTok'], ['autre', 'Autre']];
  const NOM_P = { ebay: 'eBay Live', whatnot: 'Whatnot', tiktok: 'TikTok', autre: '' };
  // Liens acceptés (même règle que lives_lien_ok dans outils/supabase/lives.sql) : jamais un lien vers un site inconnu
  const LIEN_OK = {
    ebay: /^https:\/\/([a-z0-9-]+\.)*ebay\.(com|fr|it|de|es|co\.uk|at|ch|nl|be|ie|pl|ca|com\.au)(\/|$)/i,
    whatnot: /^https:\/\/([a-z0-9-]+\.)*whatnot\.com(\/|$)/i,
    tiktok: /^https:\/\/([a-z0-9-]+\.)*tiktok\.com(\/|$)/i,
    autre: /^https:\/\/([a-z0-9-]+\.)*(youtube\.com|youtu\.be|twitch\.tv|instagram\.com|facebook\.com|fb\.watch|kick\.com)(\/|$)/i
  };
  const lienOk = (p, l) => !!l && l.length <= 300 && !/[\s<>"']/.test(l) && !!LIEN_OK[p] && LIEN_OK[p].test(l);
  const MAX_CARTES = 40;
  const route = () => parseHash().parts;
  const ici = () => route()[0] === 'lives';
  const T = s => (typeof tr === 'function' ? tr(s) : s);
  const MARQUE = '<span class="lv-marque">Call<span>It!</span></span>';

  /* ---------- Données ---------- */
  let LISTE = null, listeJeu = '', listeT = 0, listeErr = false, enCours = false; // lives à venir du jeu
  const FICHES = new Map(); // id → live (avec pseudo), y compris les miens annulés
  const PSEUDOS = new Map(), AVS = new Map(); // user_id → pseudo ; user_id → photo de profil (sl_profils.av_*), comme dans Social
  let RAPPELS = new Set(load('livesRappels', [])), rappelsLus = false;
  const garderRappels = () => save('livesRappels', [...RAPPELS]);
  let DROIT = null, droitDe = ''; // null : pas encore lu ; true/false pour le compte connecté

  async function client() { const c = await supa(); if (!c) throw new Error('hors ligne'); return c; }
  async function lirePseudos(ids) {
    const manque = [...new Set(ids)].filter(u => !PSEUDOS.has(u)); if (!manque.length) return;
    try { const c = await client(); const { data } = await c.from('sl_profils').select('user_id,pseudo,av_img,av_x,av_y,av_z').in('user_id', manque); manque.forEach(u => PSEUDOS.set(u, ''));
      (data || []).forEach(r => { PSEUDOS.set(r.user_id, r.pseudo || ''); if (r.av_img) AVS.set(r.user_id, { i: r.av_img, x: r.av_x, y: r.av_y, z: r.av_z }); }); } catch (e) { /* sans pseudo : « un vendeur » */ }
  }
  const CHAMPS = 'id,user_id,plateforme,titre,debut,lien,jeu,cartes,rappel,annule';
  // Dernière liste vue, gardée sur l'appareil : à la visite suivante la page s'affiche tout de suite, puis se met à jour
  function depuisCache() {
    if (LISTE && listeJeu === GAME) return;
    try { const c = JSON.parse(localStorage.getItem('callit.v1.livesCache') || 'null'); if (!c || c.g !== GAME || Date.now() - c.t > 7 * 86400e3 || !Array.isArray(c.l)) return;
      (c.p || []).forEach(([u, ps, av]) => { if (!PSEUDOS.has(u)) PSEUDOS.set(u, ps); if (av && !AVS.has(u)) AVS.set(u, av); });
      LISTE = c.l.filter(x => new Date(x.debut) > Date.now() - 3 * 3600e3); LISTE.forEach(x => FICHES.set(String(x.id), x)); listeJeu = GAME; listeT = 0;
    } catch (e) { /* cache illisible */ }
  }
  function chargerListe() {
    depuisCache();
    if (enCours || (LISTE && listeJeu === GAME && Date.now() - listeT < 60000)) return;
    if (!acctReady()) { if (!LISTE) LISTE = []; return; }
    enCours = true; listeErr = false;
    client().then(c => c.from('lives').select(CHAMPS).eq('jeu', GAME).eq('annule', false).gt('debut', new Date(Date.now() - 3 * 3600e3).toISOString()).order('debut').limit(150))
      .then(async ({ data, error }) => {
        if (error) throw error;
        const l = (data || []).filter(x => !x.annule);
        await lirePseudos(l.map(x => x.user_id));
        l.forEach(x => FICHES.set(String(x.id), x));
        LISTE = l; listeJeu = GAME; listeT = Date.now();
        try { localStorage.setItem('callit.v1.livesCache', JSON.stringify({ g: GAME, t: listeT, l, p: l.map(x => [x.user_id, PSEUDOS.get(x.user_id) || '', AVS.get(x.user_id) || null]) })); } catch (e) { /* plein : tant pis */ }
      })
      .catch(() => { listeErr = true; if (!LISTE) LISTE = []; listeJeu = GAME; listeT = Date.now() - 45000; }) // réessai dans 15 s, jamais en boucle
      .finally(() => { enCours = false; if (ici()) render(); });
  }
  let miensLus = '', MIENS = [];
  function chargerMiens() {
    if (!me || miensLus === me.id) return; miensLus = me.id;
    client().then(c => c.from('lives').select(CHAMPS).eq('user_id', me.id).eq('annule', false).gt('debut', new Date(Date.now() - 3 * 3600e3).toISOString()).order('debut').limit(20))
      .then(({ data }) => { MIENS = data || []; MIENS.forEach(x => FICHES.set(String(x.id), x)); if (ici()) render(); }).catch(() => { miensLus = ''; });
  }
  function chargerFiche(id) {
    if (FICHES.has(id) || chargerFiche[id]) return; chargerFiche[id] = 1;
    client().then(c => c.from('lives').select(CHAMPS).eq('id', +id).maybeSingle()).then(async ({ data }) => {
      if (data) { await lirePseudos([data.user_id]); FICHES.set(id, data); } else FICHES.set(id, null);
    }).catch(() => { delete chargerFiche[id]; }).finally(() => { if (ici()) render(); });
  }
  function lireRappels() {
    if (rappelsLus || !me) return; rappelsLus = true;
    client().then(c => c.from('lives_rappels').select('live_id')).then(({ data, error }) => { if (error || !data) return; RAPPELS = new Set(data.map(x => String(x.live_id))); garderRappels(); if (ici()) render(); }).catch(() => { rappelsLus = false; });
  }
  function lireDroit() {
    if (!me) { DROIT = false; droitDe = ''; return; }
    if (droitDe === me.id) return; droitDe = me.id; DROIT = null;
    client().then(c => c.rpc('lives_droit')).then(({ data, error }) => { DROIT = !error && data === true; }).catch(() => { DROIT = false; }).finally(() => { if (ici()) render(); });
  }

  /* ---------- Petits morceaux ---------- */
  const carteDe = x => x && typeof x.k === 'string' ? BYKEY.get(x.k) : null;
  const cartesDe = live => (Array.isArray(live.cartes) ? live.cartes : []).map(carteDe).filter(Boolean);
  const mesEnvies = live => cartesDe(live).filter(c => wished(c.key));
  const pseudo = live => PSEUDOS.get(live.user_id) || T('un vendeur');
  // Photo de profil du vendeur (la même que dans Social), sinon ses initiales sur sa couleur
  const avatar = (live, cl = '') => { const a = AVS.get(live.user_id), so = window.CallItSocial;
    return a && so && so.avOk && so.avOk(a.i) ? `<span class="lv-av lv-av-img ${cl}" style="${esc(so.avStyle(a))}" aria-hidden="true"></span>`
      : `<span class="lv-av ${cl}" style="background:${couleur(live.user_id)}" aria-hidden="true">${initiales(pseudo(live))}</span>`; };
  const initiales = p => esc(String(p || '?').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').slice(0, 2).map(m => m[0] || '').join('').toUpperCase() || '?');
  const couleur = id => ['#3b5a4f', '#3a6ea5', '#b04a7a', '#b07a2a', '#5b8a5a', '#7a5ab0', '#a54a3a'][parseInt(String(id).replace(/[^0-9a-f]/g, '').slice(0, 6) || '0', 16) % 7];
  const jourHeure = d => { const x = new Date(d); const j = x.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }), h = x.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    return (j.charAt(0).toUpperCase() + j.slice(1)) + ' · ' + (UI === 'fr' ? h.replace(':', ' h ') : h); };
  function dans(d) {
    const s = (new Date(d) - Date.now()) / 1000;
    if (s <= 0) return s > -3 * 3600 ? { t: T('En direct'), live: true } : { t: T('Terminé') };
    if (s < 3600) return { t: F('dans {0} min', Math.max(1, Math.round(s / 60))) };
    if (s < 86400) return { t: F('dans {0} h', Math.round(s / 3600)) };
    // Au-delà, en jours du calendrier : « dans 2 j » pour un live de demain soir trompait (02/01/2027). Plus loin, la date écrite à côté suffit
    const jour = x => { const y = new Date(x); return Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) / 864e5; }, n = jour(d) - jour(Date.now());
    return { t: n === 1 ? T('demain') : n === 2 ? T('après-demain') : '' };
  }
  // La base n'accepte que les plateformes connues (lives_lien_ok) ; l'écran ne montre lui aussi qu'une adresse https
  const lienLive = live => { const l = /^https:\/\//i.test(live.lien) ? live.lien : ''; return live.plateforme === 'ebay' && window.callitPartnerLink ? callitPartnerLink(l) : { url: l, partner: false }; };
  const ouvrirTxt = p => p === 'autre' ? T('Ouvrir le live') : F('Ouvrir sur {0}', NOM_P[p]);
  const vignette = (c, extra = '') => `<a class="lv-v" href="#/carte/${encodeURIComponent(c.key)}" aria-label="${esc(cardName(c))}"${extra}>${cimg(c)}</a>`;

  /* ---------- #/lives : les lives à venir ---------- */
  function ligneLive(live) {
    const cs = cartesDe(live), env = mesEnvies(live), d = new Date(live.debut), q = dans(live.debut);
    return `<a class="lv-ligne" href="#/lives/${live.id}">
      <span class="lv-date"><b class="num">${d.getDate()}</b><span>${esc(d.toLocaleDateString(LOCALE, { month: 'short' }).replace(/\.$/, ''))}</span><span class="lv-h num">${esc(d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }))}</span></span>
      <span class="lv-mid"><b class="lv-t">${esc(live.titre)}</b><span class="small lv-qui">${avatar(live, 'p')}<span>${esc([pseudo(live), NOM_P[live.plateforme]].filter(Boolean).join(' · '))}</span>${q.live ? ` · <span class="lv-direct">${esc(q.t)}</span>` : ''}</span>
        ${cs.length ? `<span class="lv-mini">${cs.slice(0, 6).map(c => `<span class="lv-mv">${cimg(c)}</span>`).join('')}${cs.length > 6 ? `<span class="lv-plus small">+${cs.length - 6}</span>` : ''}</span>` : ''}
        ${env.length ? `<span class="lv-pastille" data-noi18n>${icon('heart', 12)} ${esc(env.length > 1 ? F('{0} de tes envies', env.length) : T('Dans tes envies'))}</span>` : ''}</span></a>`;
  }
  /* Le live à la une (le 1er de la liste : tes envies d'abord) : ses cartes arrivent et se posent en éventail.
     Jouée une seule fois par visite de #/lives ; si render() redessine pendant l'ouverture, l'animation
     reprend là où elle en était (délai négatif), sans à-coup. Transform seulement : ni fondu ni flash. */
  let uneDebut = 0;
  window.addEventListener('hashchange', () => { if (!/^#\/?lives\/?$/.test(ADR.hash)) { uneDebut = 0; NEB = null; } });
  function aLaUne(live) {
    const env = mesEnvies(live), cs = [...env, ...cartesDe(live).filter(c => !env.includes(c))].slice(0, 3);
    const d = new Date(live.debut), q = dans(live.debut);
    if (!uneDebut) uneDebut = Date.now();
    const ecoule = Date.now() - uneDebut, anime = ecoule < 2500;
    const jour = d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }), heure = d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    return `<div class="pad"><a class="panel lv-une${anime ? ' lv-anime' : ''}" href="#/lives/${live.id}"${anime ? ` style="--lvt:-${ecoule}ms"` : ''}>
      <span class="lv-neb" data-live="${live.id}"><span class="aa-bg" aria-hidden="true"></span>
        <span class="lv-eventail n${cs.length}" aria-hidden="true">${cs.map((c, i) => `<span class="lv-ev c${i + 1}">${cimg(c)}</span>`).join('')}</span></span>
      <span class="lv-une-txt"><b class="lv-t">${esc(live.titre)}</b>
        <span class="small lv-qui">${avatar(live, 'p')}<span>${esc([pseudo(live), NOM_P[live.plateforme]].filter(Boolean).join(' · '))}</span></span>
        <span class="small lv-une-q" data-noi18n>${q.live ? `<span class="lv-direct"><i class="lv-point"></i>${esc(q.t)}</span>` : `${esc(jour)} · ${esc(heure)} · ${esc(q.t)}`}</span>
        ${env.length ? `<span class="lv-pastille" data-noi18n>${icon('heart', 12)} ${esc(env.length > 1 ? F('{0} de tes envies', env.length) : T('Dans tes envies'))}</span>` : ''}</span></a></div>`;
  }
  /* Nébuleuse CallIt! derrière les cartes du live à la une, toujours aux mêmes couleurs.
     render() réécrit la page plusieurs fois (squelette, puis la liste, puis les pseudos…) : on garde la MÊME zone
     et son dessin animé d'un rendu à l'autre (seul l'éventail est remplacé). Rien ne repart de zéro, rien ne clignote. */
  // Couleurs fixes, propres à « Lives à venir » (violet, bleu, turquoise) : la même page à chaque visite, quelle que soit la carte
  const TEINTES_LIVES = [230, 270, 190];
  let NEB = null;
  function nebuleuse() {
    const zone = app.querySelector('.lv-neb'); if (!zone) return;
    if (NEB && NEB.zone !== zone && NEB.zone.querySelector('canvas')) {
      const ev = zone.querySelector('.lv-eventail'), old = NEB.zone.querySelector('.lv-eventail');
      if (ev && old) old.replaceWith(ev); else if (ev) NEB.zone.appendChild(ev); else if (old) old.remove();
      zone.replaceWith(NEB.zone);
    } else {
      if (!window.CallItAttente || !CallItAttente.nebuleuse) return;
      const dep = TEINTES_LIVES; NEB = { zone }; zone._glH = dep.slice();
      CallItAttente.nebuleuse(zone, zone.querySelector('.aa-bg'), null, () => zone.isConnected, true);
      zone._glH = dep.slice();
    }
  }
  const PORTE_VOIX = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10v4l11 4V6L3 10z"/><path d="M6.5 15.3V18A1.5 1.5 0 0 0 8 19.5h1a1.5 1.5 0 0 0 1.5-1.5v-1.2"/><path d="M18 9.5a4 4 0 0 1 0 5"/></svg>';
  function vueListe() {
    chargerListe(); chargerMiens();
    const top = `<div class="top top-start">${backBtn()}<h1 class="title">${T('Lives à venir')}</h1></div>`;
    /* 29/12/2026 (« préviens tes acheteurs, on peut le mettre à la ligne ? », « Annoncer mon live, on met un petit picto à côté ? ») :
       la question sur une ligne, la réponse dessous, et un porte-voix dans le bouton. */
    const annoncer = `<div class="pad"><div class="panel lv-annonce"><span class="grow lv-an-t"><b>${T('Tu vends en live ?')}</b><span class="small">${T('Préviens tes acheteurs.')}</span></span><a class="btn small" href="#/lives/annoncer">${PORTE_VOIX}<span class="lv-an-long">${T('Annoncer mon live')}</span><span class="lv-an-court">${T('Annoncer')}</span></a></div></div>`;
    const miens = MIENS.filter(x => !x.annule && new Date(x.debut) > Date.now() - 3 * 3600e3);
    const blocMiens = miens.length ? `<div class="sect between"><h2 class="h2">${T('Tes lives')}</h2><span class="sub" data-noi18n>${miens.length}</span></div><div class="pad"><div class="lv-liste">${miens.map(ligneLive).join('')}</div></div>` : '';
    // Pas encore de liste (1re visite) : la page a déjà sa forme finale (live à la une sur sa nébuleuse, deux lignes),
    // le contenu vient s'y poser ; jamais de bloc vide ni de « Chargement… »
    if (!LISTE) return `${top}<div class="pad"><div class="panel lv-une lv-sq" aria-busy="true"><span class="lv-neb"><span class="aa-bg" aria-hidden="true"></span></span>
      <span class="lv-une-txt"><i class="lv-barre" style="width:82%"></i><i class="lv-barre" style="width:55%"></i><i class="lv-barre" style="width:68%"></i></span></div></div>
      <div class="sect between"><h2 class="h2">${T('Ensuite')}</h2></div><div class="pad"><div class="lv-liste">${[70, 52].map(w => `<span class="lv-ligne lv-sq"><span class="lv-date"></span><span class="lv-mid"><i class="lv-barre" style="width:${w}%"></i><i class="lv-barre" style="width:${w - 18}%"></i></span></span>`).join('')}</div></div>${annoncer}${tabs('')}`;
    const autres = LISTE.filter(x => !me || x.user_id !== me.id);
    // Ceux qui ont tes envies d'abord, puis par date
    const tri = [...autres].sort((a, b) => (mesEnvies(b).length > 0) - (mesEnvies(a).length > 0) || new Date(a.debut) - new Date(b.debut));
    const reste = tri.slice(1);
    const corps = tri.length ? `${aLaUne(tri[0])}${reste.length ? `<div class="sect between"><h2 class="h2">${T('Ensuite')}</h2><span class="sub" data-noi18n>${F(reste.length > 1 ? '{0} lives' : '{0} live', reste.length)}</span></div><div class="pad"><div class="lv-liste">${reste.map(ligneLive).join('')}</div></div>` : ''}`
      : listeErr ? `<div class="pad"><div class="note">${T('Pas de connexion : réessaie dans un instant.')}</div></div>`
      : videRiche({ titre: T('Aucun live annoncé pour l’instant'), texte: T('On te prévient quand un vendeur annonce un live avec une carte de tes envies.'), actions: [['#/envies', T('Voir mes envies'), false]] });
    return `${top}${corps}${blocMiens}${annoncer}
      <div class="pad"><p class="note">${T('CallIt! ne vend rien : l’achat se fait sur le live.')}</p></div>${tabs('')}`;
  }

  /* ---------- Sur le profil (social.js) : « Ses lives à venir » / « Mes lives » ---------- */
  const PROFILS = new Map(); // user_id → lives à venir (null = en lecture)
  function lireProfil(uid) {
    PROFILS.set(uid, null);
    client().then(c => c.from('lives').select(CHAMPS).eq('user_id', uid).eq('annule', false).gt('debut', new Date(Date.now() - 3 * 3600e3).toISOString()).order('debut').limit(10))
      .then(async ({ data, error }) => { const l = error ? [] : data || []; await lirePseudos([uid]); l.forEach(x => FICHES.set(String(x.id), x)); PROFILS.set(uid, l);
        if (l.length && /^#\/?salles\/(u\/|moi)/.test(ADR.hash)) render(); })
      .catch(() => PROFILS.set(uid, []));
  }
  function blocProfil(uid, moi) {
    if (!acctReady()) return '';
    if (!PROFILS.has(uid)) lireProfil(uid);
    const l = PROFILS.get(uid) || [];
    if (!moi && !l.length) return ''; // rien d'annoncé : le profil d'un autre reste tel quel
    const lignes = l.length ? `<div class="lv-liste lv-liste-p">${l.map(ligneLive).join('')}</div>` : '';
    const pied = moi ? `<div class="lv-p-pied"><span class="grow small">${l.length ? T('Les membres qui cherchent tes cartes sont prévenus.') : T('Annonce ton prochain live : les membres qui cherchent tes cartes sont prévenus.')}</span><a class="btn small${l.length ? '' : ' primary'}" href="#/lives/annoncer">${T('Annoncer mon live')}</a></div>` : '';
    return `<section class="so-sec lv-sec-p"><div class="so-sec-h"><h2>${moi ? T('Mes lives') : T('Ses lives à venir')}</h2></div>${lignes}${pied}</section>`;
  }

  /* ---------- #/lives/<id> : la fiche d'un live ---------- */
  function vueFiche(id) {
    if (!FICHES.has(id)) chargerFiche(id);
    lireRappels();
    const live = FICHES.get(id);
    const top = t => `<div class="top top-start">${backBtn('#/lives')}<h1 class="title">${esc(t)}</h1></div>`;
    if (live === undefined) return `${top(T('Live'))}<div class="pad"><div class="note">${T('Chargement…')}</div></div>${tabs('')}`;
    if (!live || live.annule) return `${top(T('Live'))}${impasse(T('Ce live n’est plus annoncé.'), [['#/lives', 'Voir les lives à venir']])}${tabs('')}`;
    const moi = me && live.user_id === me.id, p = pseudo(live), q = dans(live.debut), cs = cartesDe(live), env = mesEnvies(live);
    const tete = `<div class="panel lv-bloc"><div class="lv-tete"><a href="#/salles/u/${esc(live.user_id)}" aria-label="${esc(p)}">${avatar(live)}</a><span class="grow"><b>${esc(live.titre)}</b><span class="small"><a class="lv-pseudo" href="#/salles/u/${esc(live.user_id)}">${esc(p)}</a>${esc(' · ' + ([NOM_P[live.plateforme], moi ? T('Ton live') : ''].filter(Boolean).join(' · ') || T('Live')))}</span></span></div>
      <div class="lv-quand"><span class="lv-j">${esc(jourHeure(live.debut))}</span><span data-noi18n class="lv-r${q.live ? ' lv-direct' : ''}">${esc(q.t)}</span></div></div>`;
    // La carte de tes envies en grand, avec sa cote et ton prix max ; les autres en dessous
    const vedette = env[0];
    let cartes = '';
    if (vedette) {
      const w = wished(vedette.key), pr = price(vedette), autres = cs.filter(c => c !== vedette);
      cartes = `<div class="panel lv-bloc"><div class="lv-envie"><a class="lv-grande" href="#/carte/${encodeURIComponent(vedette.key)}">${cimg(vedette, { big: true })}</a><span class="grow">
        <span class="lv-pastille">${icon('heart', 12)} ${T('Dans tes envies')}</span><b class="lv-nom">${esc(cardName(vedette))}</b><span class="small">${esc(setName(vedette.set) + ' · ' + numLabel(vedette))}</span>
        ${pr ? `<span class="lv-cote">${F('Cote {0}', MARQUE)} <b class="num">${esc(eurC(pr))}</b></span>` : ''}${w && w.max != null ? `<span class="small">${F('Ton prix max : {0}', `<b class="num">${esc(money(wishMax(w), undefined, wishMax(w) >= 10 && Number.isInteger(wishMax(w)) ? 0 : 2))}</b>`)}</span>` : ''}</span></div>
        ${autres.length ? `<div class="small lv-aussi">${T('Aussi dans ce live')}</div><div class="lv-grille lv-g5">${autres.map(c => vignette(c)).join('')}</div>` : ''}</div>`;
    } else if (cs.length) {
      cartes = `<div class="panel lv-bloc"><div class="row between"><h2 class="h2">${T('Cartes du live')}</h2><span class="sub" data-noi18n>${F(cs.length > 1 ? '{0} cartes' : '{0} carte', cs.length)}</span></div><div class="lv-grille lv-g5">${cs.map(c => vignette(c)).join('')}</div></div>`;
    }
    const pl = lienLive(live);
    const ouvrir = `<div class="lv-ouvrir"><a class="btn primary" href="${esc(pl.url)}" target="_blank" rel="noopener${pl.partner ? ' sponsored' : ''}">${esc(ouvrirTxt(live.plateforme))} ↗</a>${pl.partner ? `<span class="small">${T('Lien partenaire eBay')}</span>` : ''}</div>`;
    if (moi) {
      return `${top(T('Ton live'))}<div class="lv-corps">${tete}${cartes}
        <div class="panel lv-bloc row"><span class="grow small">${live.rappel ? T('Les membres qui ont une de ces cartes en envie auront un rappel au début.') : T('Pas de rappel au début pour les membres.')}</span><a class="btn small" href="#/lives/annoncer?id=${live.id}">${T('Modifier')}</a></div>
        ${ouvrir}<button class="linkbtn lv-signal" data-lv="annuler" data-id="${live.id}">${T('Annuler ce live')}</button></div>${tabs('')}`;
    }
    const on = RAPPELS.has(String(live.id));
    const rappel = q.live ? '' : `<label class="panel lv-bloc lv-rappel"><span class="grow"><b>${T('Me prévenir au début du live')}</b></span><span class="sw"><input type="checkbox" role="switch" data-lv="rappel" data-id="${live.id}"${on ? ' checked' : ''}><i></i></span></label>`;
    return `${top(F('Live de {0}', p))}<div class="lv-corps">${tete}${cartes}${rappel}${ouvrir}<button class="linkbtn lv-signal" data-lv="signaler" data-id="${live.id}">${T('Signaler ce live')}</button></div>${tabs('')}`;
  }

  /* ---------- #/lives/annoncer : le formulaire du vendeur ---------- */
  const vide = () => ({ id: null, plateforme: 'ebay', titre: '', quand: '', lien: '', cartes: [], rappel: true });
  let B = Object.assign(vide(), load('liveBrouillon', {})); // brouillon gardé sur l'appareil
  if (B.id) B = vide();
  const garderB = () => { if (!B.id) save('liveBrouillon', B); };
  let attente = null, attenteCle = '', attenteT = 0, envoi = false, scanEnCours = false;
  const localDT = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  function lireAttente() {
    const cle = B.cartes.join('|'); if (cle === attenteCle) return; attenteCle = cle; clearTimeout(attenteT);
    if (!B.cartes.length || !me || DROIT !== true) { attente = null; return; }
    attenteT = setTimeout(() => client().then(c => c.rpc('lives_attente', { cles: B.cartes })).then(({ data, error }) => { attente = error ? null : +data || 0; majAttente(); }).catch(() => {}), 400);
  }
  function majAttente() { // sans redessiner tout l'écran (le clavier resterait ouvert)
    const a = document.querySelector('.lv-attente'), p = document.querySelector('.lv-pied-txt');
    if (a) { a.hidden = !attente; a.querySelector('span').textContent = attente ? F(attente > 1 ? '{0} membres attendent une de ces cartes' : '{0} membre attend une de ces cartes', attente) : ''; }
    if (p) p.textContent = piedTxt();
  }
  const piedTxt = () => attente ? F(attente > 1 ? '{0} membres seront prévenus' : '{0} membre sera prévenu', attente) : T('Ceux qui cherchent tes cartes seront prévenus');
  function vueAnnoncer() {
    const id = parseHash().q.get('id');
    const top = `<div class="top top-start">${backBtn('#/lives')}<h1 class="title">${id ? T('Modifier mon live') : T('Annoncer mon live')}</h1></div>`;
    if (!acctReady()) return `${top}${impasse(T('Bientôt disponible.'), [['#/lives', 'Voir les lives à venir']])}${tabs('')}`;
    if (!me) return `${top}${videRiche({ titre: T('Annonce ton live'), texte: T('On prévient les membres qui cherchent une de tes cartes.'), actions: [[null, T('Créer mon compte'), true, ' data-lv="compte"']] })}${tabs('')}`;
    lireDroit(); chargerMiens();
    if (DROIT === null) return `${top}<div class="pad"><div class="note">${T('Chargement…')}</div></div>${tabs('')}`;
    if (DROIT === false) return `${top}${videRiche({ titre: F('Inclus dans {0} Pro', MARQUE), texte: T('Annoncer tes lives sera inclus dans l’abonnement Pro, sans frais par live. Il ouvre bientôt ; les testeurs y ont déjà accès.'), points: [T('Les membres qui cherchent tes cartes sont prévenus'), T('Un rappel au début du live')], actions: [['#/testeur', T('Devenir testeur'), true], ['#/lives', T('Voir les lives à venir'), false]] })}${tabs('')}`;
    if (id && B.id !== id) { // modifier un live existant : on part de ce qui est enregistré
      const l = FICHES.get(id);
      if (!l) { chargerFiche(id); return `${top}<div class="pad"><div class="note">${T('Chargement…')}</div></div>${tabs('')}`; }
      B = { id, plateforme: l.plateforme, titre: l.titre, quand: localDT(l.debut), lien: l.lien, cartes: (l.cartes || []).map(x => x.k).filter(Boolean), rappel: l.rappel };
      attenteCle = '';
    } else if (!id && B.id) { B = Object.assign(vide(), load('liveBrouillon', {}), { id: null }); attenteCle = ''; }
    lireAttente();
    const cs = B.cartes.map(k => BYKEY.get(k)).filter(Boolean);
    const miens = MIENS.filter(x => !x.annule && new Date(x.debut) > Date.now());
    const min = localDT(Date.now()), max = localDT(Date.now() + 30 * 864e5);
    return `${top}<form class="lv-corps lv-form" data-lv="form" novalidate>
      <div class="panel lv-bloc">
        <div class="lv-chips" role="radiogroup" aria-label="${T('Plateforme')}">${PLATEFORMES.map(([k, n]) => `<button type="button" class="chip${B.plateforme === k ? ' on' : ''}" role="radio" aria-checked="${B.plateforme === k}" data-lv="plat" data-p="${k}">${esc(T(n))}</button>`).join('')}</div>
        <label class="lv-champ"><span class="k">${T('Titre')}</span><input name="titre" maxlength="80" autocomplete="off" placeholder="${T('Ex. Vintage Wizards, sans prix de réserve')}" value="${esc(B.titre)}"></label>
        <label class="lv-champ"><span class="k">${T('Quand')}</span><input name="quand" type="datetime-local" min="${min}" max="${max}" value="${esc(B.quand)}"></label>
        <label class="lv-champ"><span class="k">${T('Lien')}</span><input name="lien" type="url" inputmode="url" autocomplete="off" placeholder="${esc(lienExemple(B.plateforme))}" value="${esc(B.lien)}"></label>
        <div class="so-err small lv-err" role="alert"></div>
      </div>
      <div class="panel lv-bloc">
        <div class="row between"><h2 class="h2">${T('Cartes du live')}</h2><span class="sub" data-noi18n>${cs.length ? F(cs.length > 1 ? '{0} cartes' : '{0} carte', cs.length) : ''}</span></div>
        <div class="lv-grille lv-g4">${cs.map(c => `<span class="lv-v">${cimg(c)}<button type="button" class="lv-x" data-lv="retirer" data-k="${esc(c.key)}" aria-label="${esc(F('Retirer {0}', cardName(c)))}">✕</button></span>`).join('')}
          ${scanEnCours ? `<span class="lv-v lv-lecture"><span class="small">${T('Lecture…')}</span></span>` : ''}
          ${cs.length < MAX_CARTES ? `<button type="button" class="lv-v lv-ajout" data-lv="${albumOk() ? 'album' : 'ajouter'}"><b>＋</b>${albumOk() ? T('Scanner mes cartes') : T('Scanner une carte')}</button>` : ''}</div>
        ${cs.length < MAX_CARTES && albumOk() ? `<button type="button" class="linkbtn small lv-chercher" data-lv="ajouter">${T('Ou cherche une carte par son nom')}</button>` : ''}
        <div data-noi18n class="lv-attente"${attente ? '' : ' hidden'}>${icon('heart', 14)} <span>${attente ? esc(F(attente > 1 ? '{0} membres attendent une de ces cartes' : '{0} membre attend une de ces cartes', attente)) : ''}</span></div>
      </div>
      <label class="panel lv-bloc lv-rappel"><span class="grow"><b>${T('Rappel aux membres au début')}</b></span><span class="sw"><input type="checkbox" role="switch" name="rappel"${B.rappel ? ' checked' : ''}><i></i></span></label>
      ${miens.length && !B.id ? `<a class="panel lv-bloc row lv-lien" href="#/lives"><b class="grow">${T('Mes lives à venir')}</b><span class="small">${F('{0} · voir', miens.length)}</span></a>` : ''}
      <div class="lv-pied"><span class="small grow lv-pied-txt" data-noi18n>${esc(piedTxt())}</span><button class="btn primary" type="submit"${envoi ? ' disabled' : ''}>${B.id ? T('Enregistrer') : T('Publier mon live')}</button></div>
    </form>${tabs('')}`;
  }
  // Toutes les cartes du live d'un coup : le scan d'album en rafale (scan-continu.js), Pokémon seulement
  const albumOk = () => PKM && !!(window.CallItScanAlbum && CallItScanAlbum.pourLive);
  function ajouterCartes(keys) { const n0 = B.cartes.length; (keys || []).forEach(k => ajouter(BYKEY.get(k))); return B.cartes.length - n0; }
  const lienExemple = p => ({ ebay: 'https://www.ebay.fr/…', whatnot: 'https://www.whatnot.com/live/…', tiktok: 'https://www.tiktok.com/@…', autre: 'https://www.youtube.com/…' })[p];

  // Ajouter une carte : scanner (comme partout dans l'appli) ou chercher par le nom
  const fichier = (() => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment'); i.hidden = true; document.body.appendChild(i); return i; })();
  fichier.addEventListener('change', () => { const f = fichier.files && fichier.files[0]; fichier.value = ''; if (f) scanner(f); });
  async function scanner(f) {
    if (typeof runScan !== 'function') return;
    scanEnCours = true; render();
    try { await runScan(f, { reste: true }); } catch (e) { /* le résultat (même vide) est dans scanState */ }
    // La lecture peut finir après runScan (scan lent) : on attend l'état « fini », 25 s au plus
    const t0 = Date.now();
    while (typeof scanState !== 'undefined' && scanState && scanState.status !== 'fini' && Date.now() - t0 < 25000) await new Promise(ok => setTimeout(ok, 250));
    const st = typeof scanState !== 'undefined' ? scanState : null; scanState = null; scanEnCours = false;
    const res = st && Array.isArray(st.results) ? st.results.filter(c => c && c.key) : [];
    if (st && st.sure && res[0]) { ajouter(res[0]); toast(F('Ajoutée : {0}', cardName(res[0]))); }
    else feuilleCartes(res.slice(0, 12), res.length ? T('Laquelle est-ce ?') : T('Aucune carte reconnue. Cherche-la par son nom.'));
    if (ici()) render();
  }
  function ajouter(c) { if (!c || B.cartes.includes(c.key) || B.cartes.length >= MAX_CARTES) return; B.cartes.push(c.key); garderB(); }
  function feuilleCartes(proposees, message) {
    const d = document.createElement('dialog'); d.className = 'sheet';
    const grille = l => l.map(c => `<button type="button" class="lv-v" data-k="${esc(c.key)}" aria-label="${esc(cardName(c) + ' · ' + setName(c.set))}">${cimg(c)}</button>`).join('');
    d.innerHTML = `<form class="sheet-in" method="dialog"><div class="row"><b class="grow" style="font-size:var(--t-l)">${T('Ajouter une carte')}</b><button class="iconbtn" value="cancel" aria-label="${T('Fermer')}">✕</button></div>
      ${proposees || albumOk() ? '' : `<button type="button" class="btn primary" data-scan>${icon('camera', 18)} ${T('Scanner une carte')}</button>`}
      ${message ? `<p class="small" style="margin:0">${esc(message)}</p>` : ''}
      <input class="fld" type="search" name="q" placeholder="${T('Ou cherche-la par son nom')}" autocomplete="off">
      <div class="lv-grille lv-g4 lv-choix">${proposees ? grille(proposees) : ''}</div></form>`;
    document.body.appendChild(d);
    const g = d.querySelector('.lv-choix'); let t = 0;
    d.querySelector('[name=q]').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => {
      const q = e.target.value.trim(); if (q.length < 2) { g.innerHTML = proposees ? grille(proposees) : ''; return; }
      const r = (searchCards(new URLSearchParams({ q })) || []).slice(0, 40);
      g.innerHTML = r.length ? grille(r) : `<p class="small" style="margin:0">${T('Aucune carte trouvée.')}</p>`; }, 220); });
    g.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; ajouter(BYKEY.get(b.dataset.k)); d.close('ok'); });
    const sc = d.querySelector('[data-scan]'); if (sc) sc.addEventListener('click', () => { d.close('scan'); fichier.click(); });
    d.addEventListener('close', () => { d.remove(); if (d.returnValue === 'ok' && ici()) render(); });
    d.showModal();
  }
  function lireFormulaire(f) {
    B.titre = f.titre.value.trim(); B.quand = f.quand.value; B.lien = f.lien.value.trim(); B.rappel = f.rappel.checked; garderB();
  }
  async function publier(f) {
    lireFormulaire(f);
    const err = m => { const e = f.querySelector('.lv-err'); if (e) e.textContent = m; };
    if (B.titre.length < 3) return err(T('Donne un titre à ton live.'));
    if (window.CallItSalles && CallItSalles.aCoord && CallItSalles.aCoord(B.titre)) return err(T('Pas d’e-mail, de téléphone ni de lien, pour ta sécurité.'));
    const d = new Date(B.quand);
    if (!B.quand || isNaN(d)) return err(T('Choisis le jour et l’heure du live.'));
    if (d < Date.now() - 15 * 60e3 || d > Date.now() + 30 * 864e5) return err(T('Le live doit avoir lieu dans les 30 prochains jours.'));
    if (!/^https:\/\//i.test(B.lien) && /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(B.lien)) B.lien = 'https://' + B.lien;
    if (!lienOk(B.plateforme, B.lien)) return err(B.plateforme === 'autre' ? T('Colle le lien du live (YouTube, Twitch, Instagram, Facebook ou Kick).') : F('Colle le lien de ton live {0}.', NOM_P[B.plateforme]));
    if (!B.cartes.length) return err(T('Ajoute au moins une carte : c’est elle qui prévient les membres.'));
    // Un pseudo, comme pour le Social : c'est le nom que voient les membres
    if (window.CallItSalles && !(await CallItSalles.pret({ k: 'live' }))) return;
    envoi = true; render();
    const cartes = B.cartes.map(k => BYKEY.get(k)).filter(Boolean).map(c => ({ k: c.key, n: Object.fromEntries(['fr', 'en', 'it', 'de', 'es'].map(l => [l, cardName(c, l)]).filter(([, v]) => v && v !== '?')) }));
    const ligne = { plateforme: B.plateforme, titre: B.titre.slice(0, 80), debut: d.toISOString(), lien: B.lien, cartes, rappel: B.rappel };
    try {
      const c = await client();
      const r = B.id ? await c.from('lives').update(ligne).eq('id', +B.id).select(CHAMPS).single() : await c.from('lives').insert({ ...ligne, jeu: GAME }).select(CHAMPS).single();
      if (r.error) throw r.error;
      FICHES.set(String(r.data.id), r.data); miensLus = ''; listeT = 0; PSEUDOS.delete(me.id); PROFILS.delete(me.id); await lirePseudos([me.id]); // sans lui, ma fiche disait « un vendeur » jusqu'au rechargement (02/01/2027)
      // Annoncer un live = vendre : c'est écrit sur son profil s'il ne l'avait pas déjà dit (boutique gardée)
      if (window.CallItSalles && CallItSalles.vend && !CallItSalles.vend() && CallItSalles.ecrireVend) CallItSalles.ecrireVend('vendeur');
      const modif = !!B.id; B = vide(); save('liveBrouillon', {}); envoi = false;
      toast(modif ? T('Live modifié') : T('Live publié : les membres sont prévenus'));
      ADR.hash = '#/lives/' + r.data.id;
    } catch (e) {
      envoi = false; render();
      const code = e && e.code, msg = String(e && e.message || '');
      setTimeout(() => { const f2 = document.querySelector('[data-lv="form"]'); if (f2) f2.querySelector('.lv-err').textContent =
        code === '54000' || /trop de lives/.test(msg) ? T('Tu as déjà annoncé beaucoup de lives : réessaie demain.')
        : code === '22023' || /hors limites/.test(msg) ? T('Le live doit avoir lieu dans les 30 prochains jours.')
        : code === '42501' ? T('Annoncer un live est réservé à CallIt! Pro.')
        : T('Envoi impossible. Réessaie dans un instant.'); }, 30);
    }
  }

  /* ---------- Actions ---------- */
  async function basculerRappel(id, on) {
    if (!me) { demandeCompte({ pour: T('Pour recevoir une alerte.'), apres: () => basculerRappel(id, on) }); return; }
    if (on) RAPPELS.add(id); else RAPPELS.delete(id); garderRappels();
    try {
      const c = await client();
      const r = on ? await c.from('lives_rappels').upsert({ user_id: me.id, live_id: +id }) : await c.from('lives_rappels').delete().eq('live_id', +id);
      if (r.error) throw r.error;
      toast(on ? (NATIF ? T('C’est noté : notification au début du live') : T('C’est noté : notification au début du live, dans l’appli CallIt! sur ton téléphone')) : T('Rappel retiré'));
    } catch (e) { if (on) RAPPELS.delete(id); else RAPPELS.add(id); garderRappels(); render(); toast(T('Pas de connexion : réessaie dans un instant')); }
  }
  function signaler(id) {
    if (!me) { toast(T('Connecte-toi pour signaler un live')); return; }
    const d = document.createElement('dialog'); d.className = 'sheet';
    const R = [['faux', 'Faux live ou lien trompeur'], ['hors_sujet', 'Rien à voir avec les cartes'], ['arnaque', 'Arnaque'], ['autre', 'Autre chose']];
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${T('Signaler ce live')}</b>${R.map(([k, l]) => `<button class="btn" value="${k}">${esc(T(l))}</button>`).join('')}<button class="linkbtn" style="align-self:center" value="cancel">${T('Annuler')}</button></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', async () => { const v = d.returnValue; d.remove(); if (!v || v === 'cancel') return;
      try { const c = await client(); const { error } = await c.from('lives_signalements').insert({ live_id: +id, raison: v }); if (error && error.code !== '23505') throw error; toast(T('Merci, c’est signalé.')); }
      catch (e) { toast(T('Envoi impossible. Réessaie plus tard.')); } });
    d.showModal();
  }
  function annuler(id) {
    ask(T('Annuler ce live ? Il disparaît de CallIt! et aucun rappel ne part.'), T('Annuler le live'), async () => {
      try { const c = await client(); const { error } = await c.from('lives').update({ annule: true }).eq('id', +id); if (error) throw error;
        const l = FICHES.get(id); if (l) l.annule = true; MIENS = MIENS.filter(x => String(x.id) !== id); if (LISTE) LISTE = LISTE.filter(x => String(x.id) !== id);
        toast(T('Live annulé')); ADR.hash = '#/lives'; }
      catch (e) { toast(T('Pas de connexion : réessaie dans un instant')); }
    }, '', T('Garder le live')); // « Annuler » et « Annuler le live » côte à côte faisaient hésiter (02/01/2027)
  }

  document.addEventListener('click', e => {
    if (!ici()) return;
    const b = e.target.closest('[data-lv]'); if (!b || b.tagName === 'INPUT') return;
    const a = b.dataset.lv, f = b.closest('form[data-lv="form"]');
    if (a === 'plat') { e.preventDefault(); if (f) lireFormulaire(f); B.plateforme = b.dataset.p; garderB(); render(); }
    else if (a === 'retirer') { e.preventDefault(); if (f) lireFormulaire(f); B.cartes = B.cartes.filter(k => k !== b.dataset.k); garderB(); render(); }
    else if (a === 'album') { e.preventDefault(); if (f) lireFormulaire(f); CallItScanAlbum.pourLive(); }
    else if (a === 'ajouter') { e.preventDefault(); if (f) lireFormulaire(f); feuilleCartes(null, ''); }
    else if (a === 'signaler') { e.preventDefault(); signaler(b.dataset.id); }
    else if (a === 'annuler') { e.preventDefault(); annuler(b.dataset.id); }
    else if (a === 'compte') { e.preventDefault(); demandeCompte({ pour: T('Pour annoncer ton live.'), retour: '#/lives/annoncer' }); }
  });
  document.addEventListener('change', e => {
    if (!ici()) return;
    const i = e.target;
    if (i.dataset && i.dataset.lv === 'rappel') basculerRappel(i.dataset.id, i.checked);
    else if (i.closest && i.closest('form[data-lv="form"]')) lireFormulaire(i.closest('form'));
  });
  document.addEventListener('input', e => { // le message d'erreur s'efface dès qu'on corrige (02/01/2027)
    const f = e.target.closest && e.target.closest('form[data-lv="form"]'), m = f && f.querySelector('.lv-err'); if (m) m.textContent = '';
  });
  document.addEventListener('submit', e => {
    const f = e.target; if (!f.matches || !f.matches('form[data-lv="form"]')) return;
    e.preventDefault(); if (!envoi) publier(f);
  });

  // « Annoncer mon live » reste à droite des deux lignes de texte. S'il n'y tient pas (allemand, espagnol, petit téléphone),
  // le bouton prend son nom court au lieu de passer dessous (29/12/2026 : « rester sur deux lignes seulement »).
  function annonceTient() {
    const b = document.querySelector('.lv-annonce'), t = b && b.querySelector('.lv-an-t'), a = b && b.querySelector('.btn'); if (!t || !a) return;
    const dessous = () => a.getBoundingClientRect().top >= t.getBoundingClientRect().bottom - 1;
    b.classList.remove('court'); if (!dessous()) return;
    b.classList.add('court'); if (dessous()) b.classList.remove('court'); // même court il passe dessous : autant garder le nom entier
  }
  let annonceT = 0;
  window.addEventListener('resize', () => { cancelAnimationFrame(annonceT); annonceT = requestAnimationFrame(annonceTient); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(annonceTient);

  /* ---------- Routeur ---------- */
  ecran(function () {
    const p = DB && S.face ? route() : [];
    if (p[0] === 'lives') {
      const sous = p[1] || '';
      app.innerHTML = sous === 'annoncer' ? vueAnnoncer() : sous ? vueFiche(sous) : vueListe();
      app.dataset.r = 'lives';
      nebuleuse();
      if (!sous) requestAnimationFrame(annonceTient); // après la traduction de la page, qui change la largeur des textes
      document.title = (sous === 'annoncer' ? T('Annoncer mon live') : T('Lives à venir')) + ' · CallIt!';
      return true;
    }
  });
  window.addEventListener('callit:jeu', () => { LISTE = null; listeT = 0; });
  window.CallItLives = { ajouterCartes, blocProfil, adresse: () => '#/lives/annoncer' + (B.id ? '?id=' + B.id : '') };
  // Liste lue en avance, quelques secondes après l'ouverture de l'appli (une petite requête) : en arrivant sur
  // « Lives à venir », elle est déjà là (sinon la dernière vue, sinon la page dans sa forme finale qui se remplit)
  setTimeout(() => { if (DB && S.face && !ici()) chargerListe(); }, 4000);
  if (DB && S.face && ici()) render();
})();
